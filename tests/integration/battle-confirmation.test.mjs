// @vitest-environment node
import { afterEach, describe, it, expect, vi } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { AnimationManager } from '../../js/AnimationManager.js';
import { setupLevel, setEnergyDice } from '../utils/test-helpers.mjs';

function battle(playerClass = 'swordMaster', hp = 1) {
    const game = Object.create(Main.prototype);
    const state = game.gameState = new GameState();
    setupLevel(state, 1);
    Object.assign(state.player, { class: playerClass, hp, baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2 });
    state.animationManager = new AnimationManager();
    game.spriteAnimationManager = {};
    game.audioManager = { play: vi.fn(), unlock: vi.fn() };
    const system = game.turnSystem = state.turnSystem = new TurnSystem(state);
    setEnergyDice(state, [6, 4, 1]);
    system.autoAssignDice();
    game.updateUiLayout();
    const tap = rect => game.onPointerDown(rect.x + rect.w / 2, rect.y + rect.h / 2);
    const key = (key, repeat = false) => game.handleKeyDown({ key, repeat, preventDefault() {} });
    const { primaryButton, skillButton, dialog } = state.ui.layout;
    function lock() {
        game.beginAction();
        expect(state.phase).toBe('adventurer');
    }
    return { game, state, system, tap, key, lock, primaryButton, skillButton, dialog };
}

afterEach(() => vi.restoreAllMocks());

describe('保护不可撤销的战斗操作', () => {
    it('预演免伤但还站在危险原地，收剑先确认，取消能保留原落点', () => {
        const { state, system, tap, lock, primaryButton, dialog } = battle();
        system.setLandingPreview({ x: 0, y: 4 });
        lock();
        expect(state.selectedTile.threat.predictedDamage).toBe(0);
        expect(state.threatPreview.predictedDamage).toBe(1);
        tap(primaryButton);
        expect(state.ui.dialog?.kind).toBe('lethal');
        tap(dialog.cancel);
        expect(state.phase).toBe('adventurer');
        expect(state.player.hp).toBe(1);
        expect(state.selectedTile).toMatchObject({ x: 0, y: 4 });
        expect(state.turn.footworkRemaining).toBe(2);
    });

    it('确认致命收剑只结算一次，按住回车不会跳过确认', () => {
        const { game, system, state, lock, key } = battle();
        lock();
        const end = vi.spyOn(system, 'executeEndTurn');
        key('Enter');
        key('Enter', true);
        expect(end).not.toHaveBeenCalled();
        key('Enter');
        game.confirmDialog();
        expect(state.phase).toBe('game_over');
        expect(end).toHaveBeenCalledTimes(1);
        expect(state.ui.dialog).toBeNull();
    });

    it('不会倒下时单击结束回合，连按不会跳过下一轮，也不代走推荐格', () => {
        const { state, tap, primaryButton } = battle('swordMaster', 2);
        tap(primaryButton);
        tap(primaryButton);
        expect(state.phase).toBe('rolling');
        expect(state.player).toMatchObject({ x: 0, y: 5, hp: 1 });
        expect(state.ui.dialog).toBeFalsy();
    });

    it('尚未行动时取消致命确认，可以继续配骰', () => {
        const { state, tap, primaryButton, dialog, system } = battle();
        tap(primaryButton);
        expect(state.ui.dialog?.kind).toBe('lethal');
        tap(dialog.cancel);
        expect(state.phase).toBe('energy');
        expect(system.clearDieAssignment('d2')).toBe(true);
    });

    it('技能键和点击同样保护燃血，取消和重复确认均不多扣道行', () => {
        const { state, tap, key, skillButton, dialog, game } = battle('xingtianWarrior', 3);
        const dice = state.energyDice;
        tap(skillButton);
        expect(state.ui.dialog?.kind).toBe('blood');
        tap(dialog.cancel);
        expect(state.player.hp).toBe(3);
        expect(state.energyDice).toBe(dice);
        expect(state.levelSkillUsed).toBe(false);
        key('f');
        expect(state.ui.dialog?.kind).toBe('blood');
        tap(dialog.confirm);
        game.confirmDialog();
        expect(state.player.hp).toBe(2);
        expect(state.energyDice).not.toBe(dice);
        expect(state.levelSkillUsed).toBe(true);
        expect(state.stats.skillsUsed).toBe(1);
    });

    it('绝境免费重投无需确认', () => {
        const { state, tap, skillButton } = battle('xingtianWarrior');
        tap(skillButton);
        expect(state.ui.dialog).toBeFalsy();
        expect(state.turn.rerollUsed).toBe(true);
        expect(state.player.hp).toBe(1);
    });
});

describe('守灯末轮的防误触', () => {
    it('还能踏灯时提前收剑先确认，取消后可正常走到灯上', () => {
        const { game, state, lock, tap, primaryButton, dialog } = battle('swordMaster', 6);
        lock();
        state.stats.turnsTaken = 3;
        state.riddle = { kind: 'escort', rolls: [[], [], []], lamp: { x: 0, y: 4 } };
        state.monsters[0].hp = 0;
        state.turnSystem.updateMonsterIntents();
        const end = vi.spyOn(game.turnSystem, 'executeEndTurn');
        tap(primaryButton);
        expect(state.ui.dialog?.kind).toBe('missLamp');
        expect(end).not.toHaveBeenCalled();
        tap(dialog.cancel);
        expect(state.phase).toBe('adventurer');
        expect(state.turnSystem.findPathTo(0, 4)?.cost).toBe(2);
        tap(primaryButton);
        tap(dialog.confirm);
        expect(end).toHaveBeenCalledOnce();
    });
});

describe('符箓先选再配，不擅自拿走护体', () => {
    function tower() {
        const scene = battle('maoshanDaoist', 6);
        setupLevel(scene.state, 2);
        scene.system.updateMonsterIntents();
        expect(scene.state.threatPreview.predictedDamage).toBe(1);
        return scene;
    }

    it('原地预伤会从 1 变 10，先展示风险，点返回不动骰，选轻功后可一键还原', () => {
        const { state, tap, skillButton, dialog, game } = tower();
        const before = state.energyDice.map(d => ({ ...d }));
        tap(skillButton);
        expect(state.energyDice).toEqual(before);
        expect(state.ui.dialog.kind).toBe('talisman');
        expect(state.ui.dialog.choices.map(c => c.damage)).toEqual([10, 1, 1]);
        expect(state.ui.dialog.choices.map(c => c.reach)).toEqual([5, 5, 3]);
        expect(game.getTouchTarget(374, 412)).toBeNull();
        tap(dialog.talisman.cancel);
        expect(state.ui.dialog).toBeNull();
        expect(state.energyDice).toEqual(before);
        tap(skillButton);
        tap(dialog.talisman.rows[2]);
        expect(state.ui.dialog).toBeNull();
        expect(state.turn.range).toBe(3);
        expect(state.threatPreview.predictedDamage).toBe(1);
        expect(state.levelSkillUsed).toBe(false);
        tap(skillButton);
        expect(state.energyDice).toEqual(before);
        expect(state.stats.skillsUsed).toBe(0);
    });

    it('键盘选骰和手选闲骰都明确生效，实际行动才扣次数', () => {
        const { state, tap, key, skillButton, primaryButton, game } = tower();
        tap(skillButton);
        key('Enter');
        expect(state.ui.dialog?.kind).toBe('talisman');
        key('3');
        expect(state.energyDice[2].assignedTo).toBe('range');
        tap(skillButton);
        game.turnSystem.clearDieAssignment('d2');
        state.ui.selectedDiceId = 'd2';
        tap(skillButton);
        expect(state.energyDice[1].assignedTo).toBe('range');
        expect(state.ui.dialog).toBeNull();
        expect(state.ui.selectedDiceId).toBeNull();
        expect(state.levelSkillUsed).toBe(false);
        tap(primaryButton);
        expect(state.stats.skillsUsed).toBe(1);
        expect(state.levelSkillUsed).toBe(true);
    });

    it('空射程槽也能直接选符骰，后改配不覆盖已填回的槽', () => {
        const { state, system, tap, skillButton, dialog } = tower();
        tap(state.ui.layout.slots.range);
        expect(state.ui.dialog?.kind).toBe('talisman');
        tap(dialog.talisman.rows[0]);
        expect(state.threatPreview.predictedDamage).toBe(10);
        system.assignOrSwapDie('d3', 'goldenBell');
        tap(skillButton);
        expect(state.energyDice.map(d => d.assignedTo)).toEqual([null, 'subjugation', 'goldenBell']);
    });

    it('脱离界面使用底层技能也不会自动挪走已配骰', () => {
        const { state, system } = tower();
        expect(system.useActiveSkill()).toBe(false);
        expect(state.turn.goldenBellTotal).toBe(7);
        expect(state.turn.range).toBe(2);
    });
});
