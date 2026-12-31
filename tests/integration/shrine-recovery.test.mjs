// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { EventBus } from '../../js/core/EventBus.js';
import { AnimationManager } from '../../js/AnimationManager.js';
import { InputManager } from '../../js/InputManager.js';
import { reviveButton } from '../../js/Interaction.js';
import { captureFloor, loadFloor, saveFloor } from '../../js/FloorCheckpoint.js';
import { loadBook, saveBook } from '../../js/CaseBook.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { setEnergyDice } from '../utils/test-helpers.mjs';

const beforeShrine = { class: 'swordMaster', hp: 1, baseSpeed: 1, baseAttack: 1, baseDefense: 2, baseRange: 3 };

beforeEach(() => {
    const storage = new Map();
    vi.stubGlobal('localStorage', {
        getItem: key => storage.get(key),
        setItem: vi.fn((key, value) => storage.set(key, value)),
        removeItem: key => storage.delete(key)
    });
});

afterEach(() => vi.unstubAllGlobals());

function setup(caseId = null) {
    const game = Object.create(Main.prototype);
    const state = new GameState();
    game.gameState = state;
    game.turnSystem = state.turnSystem = new TurnSystem(state);
    game.rewardedVideo = { show: vi.fn() };
    state.rewardVideoAvailable = true;
    Object.assign(state.player, beforeShrine);
    Object.assign(state.stats, { turnsTaken: 24, diceRolled: 72, monstersSlain: 6, skillsUsed: 3 });
    state.levelIndex = 4;
    state.phase = 'between_levels';
    state.checkpoint = captureFloor(state, 4);
    if (caseId) {
        state.caseId = caseId;
        state.archive = { mode: 'cases', page: 1 };
        state.book = loadBook(6, state);
        state.book.cases[caseId] ??= { read: 1 };
    }
    return { game, state };
}

// 三骰全六时，同时取得本层最高轻功、降伏和护体。无事件总线时由回合系统同步结算。
function maxRollOnFloorFive() {
    const { game, state } = setup();
    state.player.baseSpeed++;
    game.loadLevel(LevelData[4]);
    state.phase = 'energy';
    setEnergyDice(state, [6, 6, 6]);
    game.turnSystem.autoAssignDice();
    expect(game.turnSystem.beginAdventurerPhase()).toBe(true);
    return { game, state };
}

it('五毒窟以 1 道行入层，即使三骰全六，原地和所有可达落点都至少面对 8 点合击', () => {
    const { game, state } = maxRollOnFloorFive();
    expect(state.turn).toMatchObject({ footworkTotal: 8, subjugationTotal: 7, goldenBellTotal: 8, range: 3 });
    const positions = [LevelData[4].playerStart, ...game.turnSystem.getReachableTiles()];
    const attacks = [];
    for (const { x, y } of positions) {
        const { game: run, state: battle } = maxRollOnFloorFive();
        if (x !== battle.player.x || y !== battle.player.y) expect(run.tryMoveTo(x, y)).toBe(true);
        // 降伏最多只够一击。即使中途先打再走，也不能提前消灭任何一只蝎子。
        for (const enemy of battle.monsters) expect(enemy.hp * enemy.defense).toBeGreaterThan(7);
        const enemy = run.turnSystem.getMonstersInRange()[0];
        if (enemy) expect(run.turnSystem.attackMonster(enemy.id)).toBe(true);
        const preview = battle.threatPreview;
        run.turnSystem.executeEndTurn();
        expect(battle.phase, `落点 (${x}, ${y})`).toBe('game_over');
        expect(battle.lastHit).toMatchObject({ attack: preview.totalAttack, damage: preview.predictedDamage });
        attacks.push(battle.lastHit.attack);
    }
    expect(new Set(positions.map(p => p.x + ',' + p.y)).size).toBe(15);
    expect(Math.min(...attacks)).toBe(8);
});

const caseFive = getCaseBoard(1, 5);
function caseFloor() {
    expect(loadFloor(6)).toBeNull();
    return loadBook(6).cases[1].floor;
}

function shrineChoice(choice, hp = 1, caseId = 1) {
    const { game, state } = setup(caseId);
    game.eventBus = new EventBus();
    state.player.hp = hp;
    game.selectShrineOption(choice);
    expect(game.applyBetweenLevelChoice(choice)).toBe(true);
    return { game, state };
}

function lose(state) {
    state.phase = 'game_over';
    state.player.hp = 0;
}

function prepareDialogs(game, state) {
    state.animationManager = new AnimationManager(game.eventBus);
    state.toastManager = { clear: vi.fn() };
    game.spriteAnimationManager = { spriteCache: new Map(), clearAllAnimations: vi.fn() };
    game.audioManager = { play: vi.fn(), unlock: vi.fn(), setHidden: vi.fn() };
    game.inputManager = new InputManager({}, game);
}

function firstDefeat() {
    const { game, state } = shrineChoice('upg_speed');
    expect(state.levelName).toBe(caseFive.name);
    expect(state.sigils).toEqual(caseFive.sigils);
    state.phase = 'energy';
    setEnergyDice(state, [1, 1, 1]);
    game.turnSystem.autoAssignDice();
    game.turnSystem.beginAdventurerPhase();
    game.turnSystem.executeEndTurn();
    expect(state.phase).toBe('game_over');
    prepareDialogs(game, state);
    game.playArea = { left: 0, top: 97, width: 390, height: 713 };
    game.updateViewport();
    function tap(rect) {
        const { offsetX, offsetY, scale } = game.viewport;
        const x = Math.round(offsetX + (rect.x + rect.w / 2) * scale);
        const y = Math.round(offsetY + (rect.y + rect.h / 2) * scale);
        const changedTouches = [{ identifier: 0, x, y }];
        game.inputManager.handleTouch({ changedTouches }, 'touchstart');
        game.inputManager.handleTouch({ changedTouches }, 'touchend');
    }
    return { game, state, tap };
}

describe('第一案战败改选古祠回春', () => {
    it('首次战败可取消或确认免费回春，再次战败时复活按钮上移，原位置不响应', () => {
        const { game, state, tap } = firstDefeat();
        const { endGame, dialog } = state.ui.layout;
        const lower = reviveButton(state);
        expect(lower.y).toBeGreaterThanOrEqual(endGame.recoverBtn.y + endGame.recoverBtn.h);
        tap(endGame.recoverBtn);
        expect(state.ui.dialog?.kind).toBe('recover');
        tap(dialog.cancel);
        expect(state.ui.dialog).toBeNull();
        expect(caseFloor()).toMatchObject({ hp: 1, upgraded: 'baseSpeed' });
        tap(endGame.recoverBtn);
        tap(dialog.confirm);
        expect(state.phase).toBe('rolling');
        expect(caseFloor()).toMatchObject({ hp: 6, baseSpeed: 1, reviveUsed: false });
        lose(state);
        expect(reviveButton(state).y).toBeLessThan(lower.y);
        tap(lower);
        expect(state.ui.dialog).toBeNull();
        tap(reviveButton(state));
        expect(state.ui.dialog?.kind).toBe('revive');
        expect(game.rewardedVideo.show).not.toHaveBeenCalled();
    });

    it('首次战败点下方广告复活先确认，仅完整播放后恢复原战场，保留入层强化', async () => {
        const { game, state, tap } = firstDefeat();
        const { dialog } = state.ui.layout;
        const enemies = state.monsters;
        const watch = vi.spyOn(game, 'watchRewardVideo');
        game.rewardedVideo.show.mockResolvedValue('completed');
        tap(reviveButton(state));
        expect(state.ui.dialog?.kind).toBe('revive');
        tap(dialog.cancel);
        expect(state.phase).toBe('game_over');
        expect(game.rewardedVideo.show).not.toHaveBeenCalled();
        tap(reviveButton(state));
        tap(dialog.confirm);
        expect(state.ui.dialog?.pending).toBe(true);
        expect(state.player.hp).toBe(0);
        await watch.mock.results[0].value;
        expect(game.rewardedVideo.show).toHaveBeenCalledTimes(1);
        expect(state.phase).toBe('rolling');
        expect(state.player).toMatchObject({ hp: state.reviveHp, baseSpeed: 2 });
        expect(state.monsters).toBe(enemies);
        expect(caseFloor()).toMatchObject({ hp: 1, baseSpeed: 2, upgraded: 'baseSpeed', reviveUsed: true });
    });

    it.each([
        ['upg_speed', 'baseSpeed'], ['upg_attack', 'baseAttack'],
        ['upg_defense', 'baseDefense'], ['upg_range', 'baseRange']
    ])('%s 仅撤回刚选的那一点，之前强化保留，满血重开本层', (choice, attribute) => {
        const { game, state } = shrineChoice(choice);
        const saved = caseFloor();
        expect(saved).toMatchObject({ levelIndex: 5, hp: 1, upgraded: attribute, [attribute]: beforeShrine[attribute] + 1 });
        expect(state.canRecoverAtShrine).toBe(false);
        game.recoverAtShrine();
        expect(caseFloor()).toEqual(saved);
        lose(state);
        expect(state.canRecoverAtShrine).toBe(true);
        game.recoverAtShrine();
        expect(state.phase).toBe('rolling');
        expect(state.levelIndex).toBe(5);
        expect(state.player).toMatchObject({ ...beforeShrine, hp: 6, ...caseFive.playerStart });
        expect(state.checkpoint.upgraded).toBeFalsy();
        expect(caseFloor()).toEqual(state.checkpoint);
        expect(game.rewardedVideo.show).not.toHaveBeenCalled();
    });

    it('冷启和免费重试保留撤回机会，回春只重置本层战斗，不返还广告或重复计入战绩', () => {
        const { state } = shrineChoice('upg_speed');
        const stats = { ...state.checkpoint.stats };
        state.checkpoint.rerollUsed = state.checkpoint.reviveUsed = true;
        expect(saveBook(state)).toBe(true);

        const cold = setup(1);
        cold.game.enterFloor(caseFloor());
        lose(cold.state);
        cold.game.restartCurrentClass();
        expect(cold.state.player).toMatchObject({ hp: 1, baseSpeed: 2 });
        cold.state.stats.turnsTaken += 5;
        cold.state.stats.monstersSlain++;
        cold.state.monsters[0].hp = 0;
        cold.state.levelSkillUsed = true;
        lose(cold.state);
        expect(cold.state.canRecoverAtShrine).toBe(true);
        cold.game.recoverAtShrine();
        expect(cold.state.monsters[0].hp).toBe(caseFive.monsters[0].hp);
        expect(cold.state.levelSkillUsed).toBe(false);
        expect(cold.state.stats).toEqual({ ...stats, turnsTaken: stats.turnsTaken + 1, diceRolled: stats.diceRolled + 3 });
        const saved = caseFloor();
        expect(saved).toMatchObject({ stats, hp: 6, baseSpeed: 1, rerollUsed: true, reviveUsed: true });
        expect(saved.upgraded).toBeFalsy();

        const next = setup(1);
        next.game.enterFloor(saved);
        next.state.phase = 'energy';
        expect(next.state.canReroll).toBe(false);
        lose(next.state);
        expect(next.state.canRevive).toBe(false);
        expect(next.state.canRecoverAtShrine).toBe(false);
        next.game.recoverAtShrine();
        expect(next.state.phase).toBe('game_over');
        expect(caseFloor()).toEqual(saved);
    });

    it.each([['heal', 1], ['upg_attack', 6]])('入层已满血时不能再次改选回春（%s）', (choice, hp) => {
        const { game, state } = shrineChoice(choice, hp);
        const saved = caseFloor();
        lose(state);
        expect(state.canRecoverAtShrine).toBe(false);
        game.recoverAtShrine();
        expect(state.phase).toBe('game_over');
        expect(caseFloor()).toEqual(saved);
    });

});

describe('主卷古祠强化在战败后锁定', () => {
    it.each([
        ['upg_speed', 'baseSpeed'], ['upg_attack', 'baseAttack'],
        ['upg_defense', 'baseDefense'], ['upg_range', 'baseRange']
    ])('%s 不能改选、原地复活或免费重开，完整观看后按入关道行与强化重建战场', async (choice, stat) => {
        const { game, state } = shrineChoice(choice, 1, null);
        // 从死亡已落盘的存档边界开始，验证继续游戏时的限制也适用于旧古祠强化标记。
        const entry = loadFloor(6);
        expect(entry).toMatchObject({ levelIndex: 5, hp: 1, upgraded: stat, [stat]: beforeShrine[stat] + 1 });
        const dead = { ...entry, battle: { kind: 'dead' } };
        expect(saveFloor(dead, state)).toBe(true);
        game.enterFloor(loadFloor(6, state));
        expect(state.phase).toBe('game_over');
        expect(state.player.hp).toBe(0);
        expect(state.canRecoverAtShrine).toBe(false);
        expect(state.canRevive).toBe(false);
        expect(game.recoverAtShrine()).toBe(false);
        expect(game.turnSystem.applyVideoReward('revive')).toBe(false);
        prepareDialogs(game, state);
        game.restartCurrentClass();
        expect(state.ui.dialog?.kind).toBe('restart');
        expect(game.rewardedVideo.show).not.toHaveBeenCalled();
        expect(state.phase).toBe('game_over');
        expect(loadFloor(6)).toEqual(dead);
        game.rewardedVideo.show.mockResolvedValueOnce('cancelled').mockResolvedValueOnce('completed');
        await game.watchRewardVideo(state.ui.dialog);
        expect(state.phase).toBe('game_over');
        expect(state.player.hp).toBe(0);
        expect(loadFloor(6)).toEqual(dead);
        const defeated = state.monsters;
        game.restartCurrentClass();
        await game.watchRewardVideo(state.ui.dialog);
        expect(game.rewardedVideo.show).toHaveBeenCalledTimes(2);
        expect(state.phase).toBe('rolling');
        expect(state.player).toMatchObject({ ...beforeShrine, ...LevelData[4].playerStart, [stat]: entry[stat] });
        expect(state.monsters).not.toBe(defeated);
        expect(state.monsters).toMatchObject(LevelData[4].monsters);
        expect(state.energyDice).toHaveLength(3);
        expect(loadFloor(6)).toMatchObject({ hp: 1, [stat]: entry[stat], battle: { kind: 'energy' } });
        expect(loadBook(6).cases).toEqual({});
    });

    it.each([[undefined], ['baseAttack'], ['hp'], ['constructor'], [['baseDefense']]])(
        '旧进度没有有效强化记录时照常读档，忽略标记 %j', upgraded => {
            const { game, state } = setup();
            const legacy = captureFloor(state, 5);
            saveFloor({ ...legacy, upgraded });
            const saved = loadFloor(6);
            expect(saved).toMatchObject(legacy);
            expect(saved.upgraded).toBeFalsy();
            game.enterFloor(saved);
            lose(state);
            expect(state.canRecoverAtShrine).toBe(false);
            game.recoverAtShrine();
            expect(state.phase).toBe('game_over');
            expect(loadFloor(6)).toEqual(saved);
        }
    );
});

describe('本地临时古祠', () => {
    function preview() {
        const { game, state } = setup();
        state.phase = 'title';
        state.debug = true;
        game.eventBus = new EventBus();
        return { game, state };
    }

    function talismanOpening() {
        const { game, state } = preview();
        expect(game.debugShrine(2, true)).toBe(true);
        expect(game.applyBetweenLevelChoice('upg_defense')).toBe(true);
        expect(state.player).toMatchObject({ class: 'maoshanDaoist', baseAttack: 2, baseDefense: 2, baseRange: 2 });
        expect(state.energyDice.map(d => d.value)).toEqual([5, 5, 2]);
        state.rollEndTime = 0;
        game.turnSystem.update();
        game.turnSystem.autoAssignDice();
        game.audioManager = { play: vi.fn() };
        game.spriteAnimationManager = { animations: new Map(), playAnimation: vi.fn() };
        state.animationManager = new AnimationManager(game.eventBus);
        return { game, state, rules: game.turnSystem };
    }

    it('调试局可从第二祠试茅山道士，升护体后试配不自动用符', () => {
        const { game, state } = talismanOpening();
        expect(state.stats.skillsUsed).toBe(0);
        expect(game.turnSystem.shownStrike).toBeNull();
        expect(game.turnSystem.suggestedTalisman).toMatchObject({
            slot: 'goldenBell', value: 2, hits: 1, tile: { x: 1, y: 5 }
        });
        expect(localStorage.setItem).not.toHaveBeenCalled();
    });

    it('选符时保留原配可退出，按金框选骰可撤回，再选后拔剑才消耗技能', () => {
        const { game, state, rules } = talismanOpening();
        const option = rules.suggestedTalisman;
        const slots = () => state.energyDice.map(d => d.assignedTo);
        const original = slots();
        game.useSkill();
        const { choices } = state.ui.dialog;
        expect(choices.filter(c => c.advice).map(c => c.id)).toEqual([option.id]);
        const row = choices.findIndex(c => c.advice);
        game.closeDialog();
        expect(slots()).toEqual(original);
        for (let i = 0; i < 2; i++) {
            game.useSkill();
            game.chooseTalisman(row);
            expect(state.ui.dialog).toBeNull();
            expect(rules.shownStrike.monster).toBe(state.monsters[0]);
            expect(rules.plannedLanding).toMatchObject(option.tile);
            expect(state.levelSkillUsed).toBe(false);
            expect(state.stats.skillsUsed).toBe(0);
            if (!i) {
                game.useSkill();
                expect(slots()).toEqual(original);
                expect(rules.suggestedTalisman).toBe(option);
                expect(rules.plannedLanding).toBeNull();
            }
        }
        game.beginAction();
        expect(state.levelSkillUsed).toBe(true);
        expect(state.stats.skillsUsed).toBe(1);
        expect(state.selectedTile).toMatchObject(option.tile);
        expect(state.player.x).toBe(0);
        expect(game.tryMoveTo(1, 5)).toBe(true);
        state.animationManager.animations.find(a => a.type === 'player_move_step').onComplete();
        expect(rules.shownStrike.hits).toBe(1);
        expect(rules.attackMonster(option.monster.id)).toBe(true);
        expect(rules.shownStrike).toBeNull();
        expect(state.threatPreview.predictedDamage).toBe(0);
        expect(localStorage.setItem).not.toHaveBeenCalled();
    });

    it('手改落点或点另一行符骰，不留下原配的出剑引导', () => {
        const { game, state, rules } = talismanOpening();
        rules.setLandingPreview({ x: 1, y: 5 });
        expect(rules.suggestedTalisman).toBeNull();
        rules.setLandingPreview(null);
        game.useSkill();
        game.chooseTalisman(state.ui.dialog.choices.findIndex(c => !c.advice));
        expect(rules.shownStrike).toBeNull();
        expect(rules.suggestedTalisman).toBeNull();
        expect(state.levelSkillUsed).toBe(false);
    });

    it('第十祠选降伏后复现两手，转入正常局时清除示范骰，不写入存储', () => {
        const { game, state } = preview();
        expect(game.debugShrine(10)).toBe(true);
        expect(state.checkpoint).toMatchObject({ atShrine: true, levelIndex: 10, hp: 3 });
        expect(state.phase).toBe('between_levels');
        expect(state.nextLevel.id).toBe(11);
        expect(game.applyBetweenLevelChoice('upg_attack')).toBe(true);
        expect(state.player).toMatchObject({ baseAttack: 3, baseDefense: 2 });
        expect(state.energyDice.map(d => d.value)).toEqual([2, 4, 6]);
        state.turnSystem.startTurn();
        expect(state.energyDice.map(d => d.value)).toEqual([3, 4, 1]);
        state.resetForNewRun();
        expect(state.debugOpening).toBeNull();
        expect(localStorage.setItem).not.toHaveBeenCalled();
    });

    it('保留御剑术金骰，正常局和错误层不能跳祠', () => {
        const { game, state } = preview();
        for (const level of [0, 2.5, 12, NaN]) expect(game.debugShrine(level)).toBe(false);
        state.debug = false;
        expect(game.debugShrine(10)).toBe(false);
        game.debugSkipLevel();
        expect(game._debugClickCount).toBeUndefined();
        state.debug = true;
        game.debugShrine(10);
        game.applyBetweenLevelChoice('heal');
        state.savedDie = { value: 6 };
        state.turnSystem.startTurn();
        expect(state.energyDice[0]).toMatchObject({ value: 6, isSaved: true });
        expect(game.debugShrine(2)).toBe(false);
    });
});
