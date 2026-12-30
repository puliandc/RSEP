// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { captureFloor } from '../../js/FloorCheckpoint.js';
import { homeIssue } from '../../js/HomeProgress.js';

const floorKey = 'rsep:v1:rsep_floor_v1';
const recordKey = 'rsep:v1:rsep_best_record_v1';
let values;

class StorageGame extends Main {
    loop() {}
    loadUiImage() {}
    loadSprites() {}
    loadTiles() {}
}

function boot() {
    return new StorageGame({ rewardedVideoAdUnitId: 'mock' });
}

beforeEach(() => {
    values = new Map();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: key => values.get(key),
        setStorageSync: (key, value) => values.set(key, value),
        removeStorageSync: key => values.delete(key),
        createRewardedVideoAd: vi.fn()
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function atFinal() {
    const game = boot();
    game.verifyAndSelectClass('swordMaster');
    game.gameState.stats.turnsTaken = 70;
    game.enterFloor(captureFloor(game.gameState, 12));
    return game;
}

function clearFloor(game) {
    const state = game.gameState;
    state.rollEndTime = 0;
    game.turnSystem.update();
    for (const monster of state.monsters) monster.hp = 0;
    Object.assign(state.player, state.exit);
    expect(game._checkExitTileArrival()).toBe(true);
}

function newRun(game) {
    const state = game.gameState;
    const title = state.ui.layout.titleScreen;
    tap(game, state.checkpoint ? title.newBtn : title.startBtn);
    state.ui.classSelectionIndex = 3;
    game.selectClass();
    if (state.ui.dialog?.kind === 'replace') game.confirmDialog();
    clearFloor(game);
    expect(game.applyBetweenLevelChoice('upg_speed')).toBe(true);
    expect(state.checkpoint).toMatchObject({ levelIndex: 2, classId: 'geomancer', upgraded: 'baseSpeed' });
}

function tap(game, rect) {
    game.onPointerDown(rect.x + rect.w / 2, rect.y + rect.h / 2);
}

function key(game, key) {
    game.handleKeyDown({ key, preventDefault() {} });
}

function unavailable() {
    throw new Error('storage busy');
}

describe('通关后核对战绩、旧局与新局的归属', () => {
    it('胜利页重读另一页的新局后，按回车不能未经确认覆盖它', () => {
        const old = atFinal();
        newRun(boot());
        const newer = values.get(floorKey);
        clearFloor(old);
        const state = old.gameState;
        expect(state.phase).toBe('victory');
        expect(values.get(floorKey)).toBe(newer);
        tap(old, state.ui.layout.endGame.retryBtn);
        if (state.ui.dialog?.kind === 'retryFloor') old.confirmDialog();
        expect(state.checkpoint).toEqual(JSON.parse(newer));
        key(old, 'Enter');
        expect(values.get(floorKey)).toBe(newer);
        expect(boot().gameState.checkpoint).toEqual(JSON.parse(newer));
    });

    it('旧局清档失败，另开新局也未落盘时，封面重试保留刚得到的古祠强化', () => {
        const game = atFinal();
        const state = game.gameState;
        const { removeStorageSync, setStorageSync } = wx;
        wx.removeStorageSync = unavailable;
        clearFloor(game);
        expect(JSON.parse(values.get(recordKey))).toMatchObject({ victories: 1, pendingClear: values.get(floorKey) });
        tap(game, state.ui.layout.endGame.menuBtn);
        wx.setStorageSync = (key, value) => key === floorKey ? unavailable() : setStorageSync(key, value);
        newRun(game);
        game.showDialog('leave');
        game.confirmDialog();
        const latest = state.checkpoint;
        expect(state.checkpointSaved).toBe(false);
        Object.assign(wx, { removeStorageSync, setStorageSync });
        tap(game, state.ui.layout.titleScreen.retry);
        expect(state.checkpoint).toEqual(latest);
        const cold = boot().gameState;
        expect(cold.checkpoint).toEqual(latest);
        expect(cold.bestRecord.victories).toBe(1);
    });

    it('两页从同一末层通关，第二页确认重读后不得再从已清理的旧末层计胜', () => {
        const first = atFinal();
        const second = boot();
        const state = second.gameState;
        second.enterFloor(state.checkpoint);
        clearFloor(first);
        clearFloor(second);
        expect(values.has(floorKey)).toBe(false);
        tap(second, state.ui.layout.endGame.retryBtn);
        if (state.ui.dialog?.kind === 'retryRecord') second.confirmDialog();
        if (homeIssue(state) === 'floor') second.retryHome(true);
        expect(state.bestRecord.victories).toBe(1);
        expect(state.checkpoint).toBeNull();
        expect(boot().gameState.bestRecord.victories).toBe(1);
    });

    it('清档失败后冷启动又读不到战绩，不允许通过末层重投改写待清原文', () => {
        const game = atFinal();
        const { getStorageSync, removeStorageSync } = wx;
        wx.removeStorageSync = unavailable;
        clearFloor(game);
        const original = values.get(floorKey);
        wx.removeStorageSync = removeStorageSync;
        wx.getStorageSync = key => key === recordKey ? unavailable() : getStorageSync(key);
        const cold = boot();
        const state = cold.gameState;
        expect(state.recordReadError).toBe('unavailable');
        const title = state.ui.layout.titleScreen;
        tap(cold, title.continueBtn);
        if (state.phase === 'rolling') {
            state.rollEndTime = 0;
            cold.turnSystem.update();
        }
        expect(state.canReroll).toBe(false);
        expect(values.get(floorKey)).toBe(original);
        expect(wx.createRewardedVideoAd).not.toHaveBeenCalled();
        wx.getStorageSync = getStorageSync;
        const restored = boot().gameState;
        expect(restored.bestRecord.victories).toBe(1);
        expect(restored.checkpoint).toBeNull();
    });
});

it('主卷胜利可直接进入异闻，合卷后不再保留已通关战局', () => {
    const game = atFinal();
    game.journeys.images.open = () => {};
    clearFloor(game);
    const state = game.gameState;
    expect(state.phase).toBe('victory');
    const stats = values.get(recordKey);
    tap(game, state.ui.layout.endGame.recoverBtn);
    expect(state.phase).toBe('archive');
    game.journeys.close();
    expect(state.phase).toBe('title');
    expect(state.checkpoint).toBeNull();
    expect(values.get(recordKey)).toBe(stats);
});

it('主卷胜利待处理存档冲突时，不从隐藏入口绕过恢复', () => {
    const game = atFinal();
    newRun(boot());
    clearFloor(game);
    const state = game.gameState;
    expect(homeIssue(state)).toBeTruthy();
    tap(game, state.ui.layout.endGame.recoverBtn);
    key(game, 'l');
    expect(state.phase).toBe('victory');
    expect(state.archive).toBeFalsy();
});
