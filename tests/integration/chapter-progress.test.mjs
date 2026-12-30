// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { collectedChapters } from '../../js/ChapterAlbum.js';
import { captureFloor, captureShrine } from '../../js/FloorCheckpoint.js';
import { GameState } from '../../js/GameState.js';

const floorKey = 'rsep:v1:rsep_floor_v1';
const recordKey = 'rsep:v1:rsep_best_record_v1';
const storage = new Map();
class Game extends Main {
    loop() {}
    loadSprites() {}
    loadUiImage() {}
    loadTiles() {}
}

beforeEach(() => {
    storage.clear();
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: key => storage.get(key),
        setStorageSync: (key, value) => storage.set(key, value),
        removeStorageSync: key => storage.delete(key)
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function oldSave(level, atShrine, bestFloor) {
    const state = new GameState();
    state.levelIndex = level;
    Object.assign(state.player, {
        class: 'swordMaster', hp: 5, baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2
    });
    state.stats.turnsTaken = 50;
    storage.set(floorKey, JSON.stringify(atShrine ? captureShrine(state) : captureFloor(state, level)));
    storage.set(recordKey, JSON.stringify({ bestFloor, victories: 0, clearedClasses: [] }));
}

function replace(game) {
    game.openMenu('class_selection');
    game.selectClass();
    expect(game.gameState.ui.dialog.kind).toBe('replace');
    game.confirmDialog();
}

it.each([[1, true, 1, 1], [3, true, 3, 3], [6, false, 1, 5], [4, true, 7, 6]])(
    '旧档抵达第 %i 层，古祠 %s，战绩 %i，另开主卷后仍有 %i 幅', (level, shrine, best, count) => {
        oldSave(level, shrine, best);
        const before = [...storage];
        const game = new Game();
        expect(collectedChapters(game.gameState)).toBe(count);
        game.startPractice();
        game.exitPractice();
        game.journeys.open();
        game.journeys.close();
        expect(storage.get(floorKey)).toBe(before[0][1]);
        expect(storage.get(recordKey)).toBe(before[1][1]);
        replace(game);
        const cold = new Game();
        expect(cold.gameState.checkpoint.levelIndex).toBe(1);
        expect(collectedChapters(cold.gameState)).toBe(count);
        expect(cold.gameState.bestRecord.victories).toBe(0);
    }
);

it('单独保存战绩失败，旧古祠不会被新局覆盖，重存成功后可重新选择', () => {
    oldSave(3, true, 3);
    const original = storage.get(floorKey);
    const game = new Game();
    const write = wx.setStorageSync;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    wx.setStorageSync = (key, data) => {
        if (key === recordKey) throw Error('full');
        write(key, data);
    };
    replace(game);
    expect(storage.get(floorKey)).toBe(original);
    expect(game.gameState.phase).toBe('title');
    expect(game.gameState.recordSaveError).toBe(true);
    replace(game);
    expect(storage.get(floorKey)).toBe(original);
    wx.setStorageSync = write;
    game.retryHome();
    expect(game.gameState.recordSaveError).toBe(false);
    replace(game);
    expect(collectedChapters(new Game().gameState)).toBe(3);
});
