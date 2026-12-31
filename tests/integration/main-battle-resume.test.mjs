// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { captureFloor } from '../../js/FloorCheckpoint.js';
import { DEFEAT_MS, defeatPlaying } from '../../js/Defeat.js';
import { targetAt } from '../../js/Interaction.js';
import { LevelData } from '../../js/levels/LevelData.js';

const key = 'rsep:v1:rsep_floor_v1';
let storage, close, ad;
const saved = () => JSON.parse(storage.get(key));

class Game extends Main {
    loop() {}
    loadUiImage() {}
    loadSprites() {}
    loadTiles() {}
}

beforeEach(() => {
    storage = new Map();
    ad = {
        onClose(fn) { close = fn; }, onError() {}, load() {},
        show: vi.fn(() => close({ isEnded: true })), destroy: vi.fn()
    };
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: k => storage.get(k), setStorageSync: (k, value) => storage.set(k, value),
        removeStorageSync: k => storage.delete(k), createRewardedVideoAd: () => ad
    });
    vi.useFakeTimers({ toFake: ['Date'] });
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

function boot() {
    return new Game({ rewardedVideoAdUnitId: 'local-test' });
}

function resume() {
    const game = boot();
    game.enterFloor(game.gameState.checkpoint);
    game.turnSystem.update();
    return game;
}

function advance(game) {
    vi.setSystemTime(Date.now() + 1000);
    game.gameState.animationManager.update();
}

function settle(game) {
    for (let i = 0; i < 12 && game.gameState.phase === 'monster_move'; i++) advance(game);
    expect(game.gameState.phase).not.toBe('monster_move');
}

function board(hero = 'swordMaster') {
    const game = boot();
    const state = game.gameState;
    game.verifyAndSelectClass(hero);
    state.player.hp = 3;
    state.player.baseAttack++;
    game.enterFloor({ ...captureFloor(state, 2), upgraded: 'baseAttack' });
    Object.assign(state.player, { x: 2, y: 5, visualX: 2, visualY: 5, hp: 1 });
    Object.assign(state.monsters[0], { x: 0, y: 5 });
    Object.assign(state.monsters[1], { x: 4, y: 5 });
    state.rollEndTime = 0;
    game.turnSystem.update();
    game.turnSystem.rollEnergyDice(false, [6, 5, 1]);
    ['footwork', 'subjugation', 'goldenBell'].forEach((slot, i) => game.turnSystem.assignDieToSlot('d' + (i + 1), slot));
    return game;
}

function fatal() {
    const game = board();
    game.endTurn();
    expect(game.gameState.ui.dialog.kind).toBe('lethal');
    game.confirmDialog();
    settle(game);
    expect(game.gameState.phase).toBe('game_over');
    return game;
}

function watch(game) {
    game.requestRestart();
    const dialog = game.gameState.ui.dialog;
    expect(dialog.kind).toBe('restart');
    return game.watchRewardVideo(dialog);
}

describe('主卷每剑存档', () => {
    it('首剑、走位、次剑和之后的移动均可独立冷启，返回只退最后一段轻功', () => {
        const first = board();
        first.handleTileClick(0, 5);
        expect(saved().battle).toMatchObject({
            kind: 'adventurer', facingLeft: true, attack: 4,
            origin: { x: 2, y: 5, locked: true, footworkRemaining: 7 }
        });
        const second = resume();
        expect(second.gameState.player.facingLeft).toBe(true);
        expect(second.gameState.monsters[0].hp).toBe(2);
        expect(second.turnSystem.canReturnToOrigin).toBe(false);
        second.handleTileClick(2, 4);
        advance(second);
        second.handleTileClick(4, 5);
        expect(saved().battle.origin).toMatchObject({ x: 2, y: 4, locked: true, footworkRemaining: 5 });
        expect(saved().battle.facingLeft).toBe(false);
        const third = resume();
        expect(third.turnSystem.canReturnToOrigin).toBe(false);
        third.handleTileClick(2, 3);
        const fourth = resume();
        expect(fourth.gameState.player).toMatchObject({ x: 2, y: 3 });
        expect(fourth.returnToOrigin()).toBe(true);
        const { gameState: state, turnSystem } = resume();
        expect(state.player).toMatchObject({ x: 2, y: 4, hp: 1 });
        expect(state.monsters.map(m => m.hp)).toEqual([2, 2]);
        expect(state.turn).toMatchObject({ footworkRemaining: 5, subjugationRemaining: 1 });
        expect(state.energyDice).toEqual(first.gameState.energyDice);
        expect(turnSystem.clearDieAssignment('d1')).toBe(false);
        expect(state.stats.totalDamageDealt).toBe(2);
        expect(state.checkpoint).toMatchObject({ hp: 3, baseAttack: 2 });
    });

    it('暂离保留配骰与技能，未出剑的多段走位冷启后仍能一次返回并重新配骰', () => {
        const first = board();
        first.useSkill();
        first.setHidden(true);
        const next = resume();
        expect(next.gameState.swordMasterArmed).toBe(true);
        expect(next.gameState.energyDice).toEqual(first.gameState.energyDice);
        next.handleTileClick(2, 4);
        advance(next);
        next.handleTileClick(2, 3);
        next.showDialog('leave');
        next.confirmDialog();
        const cold = resume();
        expect(cold.returnToOrigin()).toBe(true);
        expect(cold.gameState.player).toMatchObject({ x: 2, y: 5 });
        expect(cold.gameState.turn.footworkRemaining).toBe(7);
        expect(cold.turnSystem.clearDieAssignment('d1')).toBe(true);
        expect(cold.gameState.swordMasterArmed).toBe(true);
    });

    it('妖物行动时中断，重新计算同一次反击，不多扣一次道行或再用一次蓄势', () => {
        const game = board();
        const state = game.gameState;
        state.player.hp = 3;
        state.monsters[0].y = 0;
        game.turnSystem.assignOrSwapDie('d1', 'goldenBell');
        game.useSkill();
        game.endTurn();
        expect(saved().battle).toMatchObject({ kind: 'monster_move', savedDie: 6, hp: 3 });
        game.setHidden(true);
        const cold = resume();
        settle(cold);
        expect(cold.gameState.player.hp).toBe(2);
        expect(cold.gameState.energyDice[0]).toMatchObject({ value: 6, isSaved: true });
        expect(cold.gameState.stats.skillsUsed).toBe(1);
        const again = resume();
        expect(again.gameState.player.hp).toBe(2);
        expect(again.gameState.energyDice).toEqual(cold.gameState.energyDice);
        expect(again.gameState.stats).toEqual(cold.gameState.stats);
    });

    it('茅山符骰在出剑前随撤回返还，出剑后续玩保留本层消耗', () => {
        const game = board('maoshanDaoist');
        game.gameState.ui.selectedDiceId = 'd3';
        game.useSkill();
        expect(game.gameState.energyDice[2].assignedTo).toBe('range');
        game.handleTileClick(2, 4);
        const back = resume();
        expect(back.returnToOrigin()).toBe(true);
        expect(back.gameState.stats.skillsUsed).toBe(0);
        back.useSkill();
        expect(back.gameState.energyDice[2].assignedTo).toBe('goldenBell');
        back.gameState.ui.selectedDiceId = 'd3';
        back.useSkill();
        back.handleTileClick(0, 5);
        const cold = resume();
        expect(cold.gameState.levelSkillUsed).toBe(true);
        expect(cold.gameState.stats.skillsUsed).toBe(1);
        expect(cold.gameState.turnOrigin.locked).toBe(true);
        expect(cold.gameState.energyDice[2].assignedTo).toBe('range');
    });

    it('坏的出剑位置不能回退层初或覆盖原始存档', () => {
        board().handleTileClick(0, 5);
        const floor = saved();
        floor.battle.origin.x = -2;
        const raw = JSON.stringify(floor);
        storage.set(key, raw);
        const state = resume().gameState;
        expect(state.phase).toBe('title');
        expect(state.floorReadError).toBe('invalid');
        expect(storage.get(key)).toBe(raw);
    });
});

describe('主卷战败和激励重开', () => {
    it('确认致命回合后立即退出，续玩仍会被同一次合击击败', () => {
        const game = board();
        game.gameState.monsters[0].y = 0;
        game.endTurn(true);
        expect(saved().battle.kind).toBe('monster_move');
        game.showDialog('leave');
        game.confirmDialog();
        const cold = resume();
        settle(cold);
        expect(saved().battle.kind).toBe('dead');
        expect(resume().gameState.phase).toBe('game_over');
    });

    it('先持久化战败再播演出，暂停不跳过，演出内不响应按键。冷启只回战败页', () => {
        const game = fatal();
        const state = game.gameState;
        expect(saved().battle).toEqual({ kind: 'dead' });
        expect(defeatPlaying(state)).toBe(true);
        const { retryBtn } = state.ui.layout.endGame;
        expect(targetAt(state, retryBtn.x + 10, retryBtn.y + 10)).toBeNull();
        game.handleKeyDown({ key: 'Escape', preventDefault() {} });
        expect(state.phase).toBe('game_over');
        game.setHidden(true);
        vi.setSystemTime(Date.now() + DEFEAT_MS);
        game.setHidden(false);
        expect(defeatPlaying(state)).toBe(true);
        const cold = resume();
        expect(cold.gameState.phase).toBe('game_over');
        expect(defeatPlaying(cold.gameState)).toBe(false);
        expect(cold.gameState.player.hp).toBe(0);
        expect(cold.gameState.canRecoverAtShrine).toBe(false);
        expect(cold.gameState.canRevive).toBe(false);
        expect(targetAt(cold.gameState, retryBtn.x + 10, retryBtn.y + 10)).toBe('retry');
    });

    it('取消、未看完、无填充都不能重开。完整观看仅一次回到原道行、原强化和初始站位', async () => {
        fatal();
        const game = resume();
        game.requestRestart();
        game.closeDialog();
        expect(ad.show).not.toHaveBeenCalled();
        ad.show.mockImplementationOnce(() => close({ isEnded: false }));
        await watch(game);
        expect(saved().battle.kind).toBe('dead');
        game.gameState.rewardVideoAvailable = false;
        game.requestRestart();
        expect(game.gameState.ui.dialog.kind).toBe('unavailable');
        game.closeDialog();
        game.gameState.rewardVideoAvailable = true;
        await watch(game);
        expect(game.gameState.player).toMatchObject({ ...LevelData[1].playerStart, hp: 3, baseAttack: 2 });
        expect(game.gameState.monsters.map(m => m.hp)).toEqual([3, 3]);
        expect(saved().battle.kind).toBe('energy');
        expect(saved().battle.slots).toEqual([null, null, null]);
        const fresh = storage.get(key);
        close({ isEnded: true });
        expect(storage.get(key)).toBe(fresh);
        expect(resume().gameState.energyDice).toEqual(game.gameState.energyDice);
        expect(ad.show).toHaveBeenCalledTimes(2);
        game.gameState.phase = 'game_over';
        game.gameState.player.hp = 0;
        game.eventBus.emit('GAME_OVER', {});
        expect(saved().battle.kind).toBe('dead');
        await watch(resume());
        expect(ad.show).toHaveBeenCalledTimes(3);
    });

    it('看完之后新局写失败，冷启消耗已经持久化的资格，不再看广告', async () => {
        fatal();
        const game = resume();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const write = vi.spyOn(wx, 'setStorageSync').mockImplementation((k, value) => {
            if (k === key && JSON.parse(value).battle.kind === 'energy') throw Error('busy');
            storage.set(k, value);
        });
        await watch(game);
        expect(saved().battle.kind).toBe('paid');
        expect(game.gameState.phase).toBe('game_over');
        write.mockRestore();
        const cold = resume();
        expect(cold.gameState.phase).toBe('rolling');
        expect(saved().battle.kind).toBe('energy');
        expect(ad.show).toHaveBeenCalledOnce();
    });

    it('重开资格暂时写不进去时保留内存资格，再点重开只补存', async () => {
        fatal();
        const game = resume();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const write = vi.spyOn(wx, 'setStorageSync').mockImplementation(() => { throw Error('busy'); });
        await watch(game);
        expect(saved().battle.kind).toBe('dead');
        expect(game.gameState.ui.dialog.storage).toBe(true);
        write.mockRestore();
        game.closeDialog();
        game.requestRestart();
        expect(game.gameState.phase).toBe('rolling');
        expect(saved().battle.kind).toBe('energy');
        expect(ad.show).toHaveBeenCalledOnce();
    });

    it('回到游戏开始只移除本局，保留最高层和其他存储', () => {
        fatal();
        const cold = resume();
        const before = new Map(storage);
        before.delete(key);
        cold.abandonRun();
        expect(cold.gameState.phase).toBe('title');
        expect(storage).toEqual(before);
        const fresh = boot();
        expect(fresh.gameState.checkpoint).toBeNull();
        expect(fresh.gameState.bestRecord.bestFloor).toBe(2);
        fresh.verifyAndSelectClass('geomancer');
        expect(fresh.gameState.levelIndex).toBe(1);
    });
});
