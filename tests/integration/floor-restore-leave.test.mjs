// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { homeIssue } from '../../js/HomeProgress.js';
import { captureRewardTurn } from '../../js/RewardTurn.js';

const floorKey = 'rsep:v1:rsep_floor_v1';
let storage, busy, attempts;

class Offline extends Main {
    loop() {}
    loadUiImage() {}
}

beforeEach(() => {
    storage = new Map();
    attempts = 0;
    busy = false;
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: key => storage.get(key),
        setStorageSync(key, value) {
            if (key === floorKey) {
                attempts++;
                if (busy) throw Error('busy');
            }
            storage.set(key, value);
        },
        removeStorageSync: key => storage.delete(key)
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function leave(game) {
    game.showDialog('leave');
    game.confirmDialog();
    expect(game.gameState.phase).toBe('title');
}

function shrine(game) {
    const state = game.gameState;
    state.rollEndTime = 0;
    game.turnSystem.update();
    state.player.hp = 4;
    for (const monster of state.monsters) monster.hp = 0;
    Object.assign(state.player, state.exit);
    expect(game._checkExitTileArrival()).toBe(true);
    expect(state.phase).toBe('between_levels');
}

it('首局未写入，确认暂离时只补一次入层档，未切后台直接冷启也可接回', () => {
    const game = new Offline();
    busy = true;
    game.verifyAndSelectClass('swordMaster');
    const state = game.gameState;
    expect(state.checkpointSaved).toBe(false);
    busy = false;
    game.showDialog('leave');
    game.closeDialog();
    expect(attempts).toBe(1);
    state.player.hp = 2;
    leave(game);
    expect(homeIssue(state)).toBeNull();
    expect(new Offline().gameState.checkpoint).toMatchObject({ levelIndex: 1, hp: 6, classId: 'swordMaster' });
    game.setHidden(true);
    game.setHidden(false);
    expect(attempts).toBe(2);
});

it('从旧档进首祠，未选的强化可延后，已选的强化暂离后不回退也不重复', () => {
    const first = new Offline();
    first.verifyAndSelectClass('swordMaster');
    busy = true;
    shrine(first);
    busy = false;
    first.restAtShrine();
    const game = new Offline();
    const state = game.gameState;
    expect(state.checkpoint).toMatchObject({ levelIndex: 1, atShrine: true, hp: 4 });
    game.enterFloor(state.checkpoint);
    busy = true;
    expect(game.applyBetweenLevelChoice('upg_attack')).toBe(true);
    expect(state.checkpointSaved).toBe(false);
    busy = false;
    const before = attempts;
    leave(game);
    const cold = new Offline();
    const next = cold.gameState.checkpoint;
    expect(next).toMatchObject({ levelIndex: 2, hp: 4, upgraded: 'baseAttack', baseAttack: 2 });
    cold.enterFloor(next);
    expect(cold.gameState.player.baseAttack).toBe(2);
    leave(cold);
    expect(attempts).toBe(before + 1);
});

it('持续写失败只补一次，封面保留手动重存', () => {
    const game = new Offline();
    busy = true;
    game.verifyAndSelectClass('swordMaster');
    leave(game);
    game.setHidden(true);
    game.setHidden(false);
    expect(attempts).toBe(2);
    expect(homeIssue(game.gameState)).toBe('floor');
    busy = false;
    game.retryHome();
    expect(new Offline().gameState.checkpoint).toEqual(game.gameState.checkpoint);
});

it('确认弹框停留期间已由切后台补存，回前台再暂离不重写', () => {
    const game = new Offline();
    busy = true;
    game.verifyAndSelectClass('swordMaster');
    game.showDialog('leave');
    busy = false;
    game.setHidden(true);
    expect(game.gameState.checkpointSaved).toBe(true);
    game.setHidden(false);
    game.confirmDialog();
    expect(attempts).toBe(2);
});

it('已消耗奖励回合且清除待补存，暂离不抢写，保留原前后台补存路径', () => {
    const game = new Offline();
    game.verifyAndSelectClass('swordMaster');
    const floor = game.gameState.checkpoint;
    floor.rerollUsed = true;
    floor.rewardTurn = captureRewardTurn(game.gameState, 'reroll');
    game.storeCheckpoint(floor);
    busy = true;
    game.consumeRewardTurn();
    expect(game.gameState.checkpointSaved).toBe(false);
    busy = false;
    const before = attempts;
    leave(game);
    expect(attempts).toBe(before);
    expect(JSON.parse(storage.get(floorKey)).rewardTurn.kind).toBe('reroll');
    game.setHidden(true);
    expect(attempts).toBe(before + 1);
    const next = new Offline().gameState.checkpoint;
    expect(next.rerollUsed).toBe(true);
    expect(next.rewardTurn).toBeUndefined();
});

it('暂离之前另一页已经另开一局，不覆盖新主卷', () => {
    const first = new Offline();
    busy = true;
    first.verifyAndSelectClass('swordMaster');
    busy = false;
    new Offline().verifyAndSelectClass('geomancer');
    const other = storage.get(floorKey);
    leave(first);
    expect(first.gameState.floorReadError).toBe('changed');
    expect(storage.get(floorKey)).toBe(other);
    expect(attempts).toBe(2);
});

it('首次读取未成功，临时开局再暂离不自动覆盖旧档', () => {
    storage.set(floorKey, '{');
    const game = new Offline();
    expect(game.gameState.floorReadError).toBe('invalid');
    game.verifyAndSelectClass('swordMaster');
    leave(game);
    expect(storage.get(floorKey)).toBe('{');
    expect(attempts).toBe(0);
});
