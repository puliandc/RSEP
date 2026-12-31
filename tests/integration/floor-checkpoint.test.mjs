// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { AnimationManager } from '../../js/AnimationManager.js';
import { EventBus } from '../../js/core/EventBus.js';
import { captureFloor, loadFloor, saveFloor } from '../../js/FloorCheckpoint.js';
import { LevelData } from '../../js/levels/LevelData.js';

function setup() {
    const game = Object.create(Main.prototype);
    const state = new GameState();
    game.gameState = state;
    game.eventBus = new EventBus();
    game.turnSystem = new TurnSystem(state, game.eventBus);
    state.animationManager = new AnimationManager(game.eventBus);
    state.toastManager = { clear: vi.fn() };
    game.uiComponents = {};
    game.updateUiLayout = vi.fn();
    state.rewardVideoAvailable = true;
    Object.assign(state.player, {
        class: 'swordMaster', hp: 3, baseSpeed: 1, baseAttack: 2, baseDefense: 1, baseRange: 2
    });
    state.stats.turnsTaken = 8;
    state.stats.monstersSlain = 2;
    return { game, state };
}

beforeEach(() => {
    const storage = new Map();
    vi.stubGlobal('localStorage', {
        getItem: key => storage.get(key),
        setItem: (key, value) => storage.set(key, value),
        removeItem: key => storage.delete(key)
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('层初存档', () => {
    it('古祠选择只计一次，战败完整看广告后重开，冷启动保留新骰', async () => {
        const { game, state } = setup();
        state.phase = 'between_levels';
        state.player.baseAttack = 1;
        game.applyBetweenLevelChoice('upg_attack');
        expect(loadFloor(6)).toMatchObject({ hp: 3, levelIndex: 2, baseAttack: 2, stats: { turnsTaken: 8 } });

        state.monsters[0].hp = 0;
        state.stats.monstersSlain++;
        state.stats.turnsTaken++;
        state.player.hp = 0;
        state.savedDie = { value: 6 };
        state.levelSkillUsed = true;
        state.phase = 'game_over';
        state.checkpoint.battle = { kind: 'dead' };
        game.storeCheckpoint(state.checkpoint);
        game.inputManager = { cancelTouch() {} };
        game.spriteAnimationManager = { clearAllAnimations() {}, spriteCache: new Map() };
        game.audioManager = { setHidden() {}, play() {} };
        game.rewardedVideo = { show: vi.fn().mockResolvedValue('completed') };
        game.restartCurrentClass();
        expect(state.ui.dialog.kind).toBe('restart');
        expect(state.player.hp).toBe(0);
        await game.watchRewardVideo(state.ui.dialog);
        const cold = setup();
        cold.game.enterFloor(loadFloor(6));

        expect(cold.state.energyDice).toEqual(state.energyDice);
        for (const current of [state, cold.state]) {
            expect(current.phase).toBe('rolling');
            expect(current.levelIndex).toBe(2);
            expect(current.player).toMatchObject({ ...LevelData[1].playerStart, hp: 3, baseAttack: 2 });
            expect(current.monsters[0].hp).toBe(LevelData[1].monsters[0].hp);
            expect(current.stats).toMatchObject({ turnsTaken: 9, monstersSlain: 2 });
            expect(current.checkpoint.stats.turnsTaken).toBe(8);
            expect(current.energyDice.some(die => die.isSaved)).toBe(false);
            expect(current.levelSkillUsed).toBe(false);
        }
    });

    it('无效存档安全回退，不覆盖其他记录', () => {
        const { state } = setup();
        const valid = captureFloor(state, 2);
        localStorage.setItem('rsep_best_record_v1', 'record');
        localStorage.setItem('rsep_floor_v1', '{');
        expect(loadFloor(6)).toBeNull();
        for (const invalid of [{ version: 2 }, { classId: 'toString' }, { levelIndex: 13 },
            { hp: 0 }, { baseAttack: 3 }, { stats: {} }, { reviveUsed: 1 }]) {
            saveFloor({ ...valid, ...invalid });
            expect(loadFloor(6)).toBeNull();
        }
        saveFloor(valid);
        expect(loadFloor(6)).toEqual(valid);
        saveFloor(null);
        expect(loadFloor(6)).toBeNull();
        expect(localStorage.getItem('rsep_best_record_v1')).toBe('record');
    });

    it('微信存档与网页存档隔离，通关只清理当前平台的进度', () => {
        const { game, state } = setup();
        saveFloor(captureFloor(state, 2));
        const storage = new Map([['save', 'existing']]);
        vi.stubGlobal('wx', {
            createCanvas: vi.fn(),
            getStorageSync: key => storage.get(key),
            setStorageSync: (key, value) => storage.set(key, value),
            removeStorageSync: key => storage.delete(key)
        });
        expect(loadFloor(6)).toBeNull();
        game.enterFloor(captureFloor(state, 12));
        expect(loadFloor(6).levelIndex).toBe(12);
        state.phase = 'adventurer';
        game._handleLevelExitReached();
        game._handleLevelExitReached();
        expect(state.bestRecord.victories).toBe(1);
        expect(loadFloor(6)).toBeNull();
        expect(storage.get('save')).toBe('existing');
        vi.stubGlobal('wx', undefined);
        expect(loadFloor(6).levelIndex).toBe(2);
    });

    it('调试局不更改真实存档和战绩', () => {
        const { game, state } = setup();
        const saved = captureFloor(state, 2);
        saveFloor(saved);
        state.debug = true;
        game.enterFloor(captureFloor(state, 12));
        state.phase = 'adventurer';
        game._handleLevelExitReached();
        expect(loadFloor(6)).toEqual(saved);
        expect(localStorage.getItem('rsep_best_record_v1')).toBeUndefined();
    });
});

describe('回合与奖励边界', () => {
    it.each([true, false])('广告关闭先于前台恢复为 %s 时，掷骰时长只补偿新回合的后台时间', async closeFirst => {
        const { game, state } = setup();
        let now = 1000;
        vi.spyOn(Date, 'now').mockImplementation(() => now);
        game.enterFloor(captureFloor(state, 2));
        game.inputManager = { cancelTouch: vi.fn() };
        game.audioManager = { setHidden: vi.fn() };
        game.spriteAnimationManager = { lastUpdateTime: 0 };
        state.phase = 'energy';
        const dialog = { kind: 'reroll' };
        state.ui.dialog = dialog;
        game.syncPause();
        game.setHidden(true);
        now += 30000;
        game.rewardedVideo = { show: vi.fn().mockResolvedValue('completed') };
        if (!closeFirst) game.setHidden(false);
        await game.watchRewardVideo(dialog);
        const rollLength = state.rollEndTime - now;
        if (closeFirst) {
            now += 200;
            game.setHidden(false);
        }
        expect(state.rollEndTime - now).toBe(rollLength);
        expect(state.phase).toBe('rolling');
        expect(state.ui.dialog).toBeNull();
        expect(loadFloor(6).rerollUsed).toBe(true);
        expect(game.inputManager.cancelTouch).toHaveBeenCalled();
    });

    it('移动时不能提前收剑、蓄出金骰或对落点附近的敌人出招', () => {
        const { game, state } = setup();
        state.phase = 'adventurer';
        state.player.isMoving = true;
        state.swordMasterArmed = true;
        state.turn.subjugationRemaining = 6;
        state.monsters = [{ id: 'm1', hp: 1, defense: 1, x: 1, y: 0 }];
        expect(game.turnSystem.attackMonster('m1')).toBe(false);
        expect(game.turnSystem.executeEndTurn()).toBe(false);
        expect(state.phase).toBe('adventurer');
        expect(state.savedDie).toBeNull();
    });

    it('清空旧局时撤销妖物移动，即使旧回调晚到也不能结算新局', () => {
        const { game, state } = setup();
        state.phase = 'monster_move';
        const monster = { hp: 1, x: 1, y: 1 };
        game.turnSystem.monsterMoveQueue = [{ monster, fromX: 1, fromY: 1, toX: 1, toY: 2 }];
        game.turnSystem.processNextMonsterMove();
        const late = state.animationManager.animations[0].onComplete;
        game.clearBattleEffects();
        expect(state.animationManager.animations).toHaveLength(0);
        late();
        expect(monster.y).toBe(1);
        expect(state.phase).toBe('monster_move');
    });

    it('重投保留金骰，不刷新技能或增加回合，重试仍扣次，换层才刷新', () => {
        const { game, state } = setup();
        game.enterFloor(captureFloor(state, 2));
        state.phase = 'energy';
        state.levelSkillUsed = true;
        Object.assign(state.energyDice[0], { value: 6, assignedTo: 'footwork', isSaved: true });
        expect(game.turnSystem.applyVideoReward('reroll')).toBe(true);
        expect(state.stats.turnsTaken).toBe(9);
        expect(state.energyDice[0]).toMatchObject({ value: 6, assignedTo: null, isSaved: true });
        expect(state.levelSkillUsed).toBe(true);
        game.enterFloor(state.checkpoint);
        state.phase = 'energy';
        expect(game.turnSystem.applyVideoReward('reroll')).toBe(false);
        expect(captureFloor(state, 3).rerollUsed).toBe(false);
    });

    it('主卷不再允许半血复活，异闻仍保留原地复活和本局次数限制', () => {
        const { game, state } = setup();
        game.enterFloor(captureFloor(state, 2));
        state.monsters[0].hp = 1;
        state.player.hp = 0;
        state.levelSkillUsed = true;
        state.phase = 'game_over';
        expect(game.turnSystem.applyVideoReward('revive')).toBe(false);
        expect(state.player.hp).toBe(0);
        state.caseId = 1;
        expect(game.turnSystem.applyVideoReward('revive')).toBe(true);
        expect(state.player.hp).toBe(3);
        expect(state.monsters[0].hp).toBe(1);
        expect(state.stats.turnsTaken).toBe(10);
        expect(state.levelSkillUsed).toBe(true);
        state.checkpoint = captureFloor(state, 3);
        state.phase = 'game_over';
        state.player.hp = 0;
        expect(game.turnSystem.applyVideoReward('revive')).toBe(false);
    });
});
