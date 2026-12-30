// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { emptyBook } from '../../js/CaseBook.js';
import { captureFloor } from '../../js/FloorCheckpoint.js';
import { drawRiddleResult } from '../../js/render/RiddleUI.js';

const bookKey = 'rsep:v1:rsep_case_book_v1';
const floorKey = 'rsep:v1:rsep_floor_v1';
const recordKey = 'rsep:v1:rsep_best_record_v1';
let storage, blocked, writes;

class Offline extends Main {
    loop() {}
    loadUiImage() {}
}

function boot() {
    const game = new Offline();
    game.journeys.images.open = () => {};
    return game;
}

beforeEach(() => {
    storage = new Map();
    writes = [];
    blocked = new Set();
    function change(key, value) {
        writes.push(key);
        if (blocked.has(key)) throw Error('busy');
        if (value == null) storage.delete(key);
        else storage.set(key, value);
    }
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: key => storage.get(key),
        setStorageSync: change,
        removeStorageSync: key => change(key, null)
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function labels(state) {
    const lines = [];
    const ctx = new Proxy({
        fillText: line => lines.push(line),
        measureText: line => ({ width: line.length * 22 })
    }, { get: (object, key) => object[key] ?? (() => {}) });
    drawRiddleResult({ ctx, state }, state.ui.layout.endGame);
    return lines.join(' ');
}

// 从最后一次妖袭已结算的局面触发真实胜负判定和存档事件。
function solve(game, id) {
    game.journeys.open();
    game.journeys.playRiddle(id);
    const state = game.gameState;
    for (const monster of state.monsters) {
        if (id === 1 || monster.id === 'm1') monster.hp = 0;
    }
    Object.assign(state.player, state.riddle.lamp);
    blocked.add(bookKey);
    game.turnSystem.checkRiddleEnd();
    expect(state.phase).toBe('riddle_win');
    expect(state.bookSaveError).toBe(true);
    writes.length = 0;
    return state;
}

function finish(game, level, failure) {
    game.verifyAndSelectClass('swordMaster');
    const state = game.gameState;
    state.stats.turnsTaken = 55;
    game.enterFloor(captureFloor(state, level));
    state.rollEndTime = 0;
    game.turnSystem.update();
    for (const monster of state.monsters) monster.hp = 0;
    Object.assign(state.player, state.exit);
    blocked.add(failure);
    expect(game._checkExitTileArrival()).toBe(true);
    writes.length = 0;
    return state;
}

it.each([1, 386])('第 %i 题写失败明确提醒，真实切后台补一次，冷启保留首破和双途', id => {
    const game = boot();
    const state = solve(game, id);
    expect(labels(state)).toContain('暂未保存，回案册重试');
    blocked.clear();
    game.setHidden(false);
    expect(writes).toEqual([]);
    game.setHidden(true);
    game.setHidden(true);
    game.setHidden(false);
    expect(writes).toEqual([bookKey]);
    expect(labels(state)).not.toContain('暂未保存');
    const cold = boot();
    cold.journeys.open();
    expect(cold.gameState.book.solved[id]).toBe(0);
    if (id === 386) expect(cold.gameState.book.readings[id]).toBe(1);
});

it('后台仍写不进时保留提醒，回前台只补一次，并允许首次创建空案册', () => {
    const game = boot();
    blocked.add(bookKey);
    const state = solve(game, 1);
    game.setHidden(true);
    game.setHidden(true);
    expect(writes).toEqual([bookKey]);
    expect(state.bookSaveError).toBe(true);
    blocked.clear();
    game.setHidden(false);
    expect(writes).toEqual([bookKey, bookKey]);
    expect(JSON.parse(storage.get(bookKey)).solved[1]).toBe(0);
});

it.each(['换案', '损坏', '异页'])('案册%s时不补写，保留手动重试入口', reason => {
    if (reason === '损坏') storage.set(bookKey, '{');
    const game = boot();
    const state = solve(game, 1);
    if (reason === '异页') storage.set(bookKey, JSON.stringify({ ...state.book, solved: { 2: 42 } }));
    if (reason === '换案') {
        game.journeys.shelf();
        game.journeys.showCase(2);
    }
    const original = storage.get(bookKey);
    blocked.clear();
    game.setHidden(true);
    game.setHidden(false);
    expect(writes).toEqual([]);
    expect(storage.get(bookKey)).toBe(original);
    expect(state.bookSaveError).toBe(true);
    if (reason === '异页') expect(state.bookReadError).toBe('changed');
    game.journeys.shelf();
    expect(game.journeys.keyTarget('r')).toBe('retryBook');
});

it.each([4, 12])('异闻第 %i 层揭页写失败，后台补存当前案，主卷不变', level => {
    const game = boot();
    game.verifyAndSelectClass('geomancer');
    const home = storage.get(floorKey);
    game.openMenu('title');
    game.journeys.open();
    game.journeys.showCase(1);
    const state = finish(game, level, bookKey);
    expect(state.phase).toBe('story');
    expect(state.checkpointSaved).toBe(false);
    blocked.clear();
    game.setHidden(true);
    game.setHidden(false);
    expect(writes).toEqual([bookKey]);
    expect(state.checkpointSaved).toBe(true);
    expect(storage.get(floorKey)).toBe(home);
    const cold = boot();
    cold.journeys.open();
    const entry = cold.gameState.book.cases[1];
    expect(entry.read).toBe(level / 4);
    if (level === 4) expect(entry.floor).toMatchObject({ levelIndex: 4, atShrine: true });
    else {
        expect(entry.floor).toBeUndefined();
        expect(entry.best).toBe(56);
    }
});

it.each([false, true])('重访线索补存不改原有案卷检查点，已返回旁证页 %s', returned => {
    const game = boot();
    game.verifyAndSelectClass('geomancer');
    const floor = captureFloor(game.gameState, 3);
    const book = emptyBook();
    book.cases[1] = { read: 3, best: 61, classes: ['geomancer'], evidence: 2, floor };
    storage.set(bookKey, JSON.stringify(book));
    game.openMenu('title');
    game.journeys.open();
    game.journeys.showCase(1);
    game.journeys.handle('clues');
    game.journeys.startRevisit(0);
    const state = game.gameState;
    state.evidence.taken = true;
    for (const monster of state.monsters) monster.hp = 0;
    blocked.add(bookKey);
    expect(game.journeys.collectEvidence()).toBe(true);
    if (returned) game.journeys.finishRevisit();
    blocked.clear();
    writes.length = 0;
    game.setHidden(true);
    game.setHidden(false);
    expect(writes).toEqual([bookKey]);
    expect(JSON.parse(storage.get(bookKey)).cases[1]).toMatchObject({ evidence: 3, floor, best: 61 });
});

it.each([recordKey, floorKey])('通关首写 %s 失败，先保住已结算战绩再清本局，不重复计胜', key => {
    const game = boot();
    const state = finish(game, 12, key);
    expect(state.phase).toBe('victory');
    expect(storage.has(floorKey)).toBe(true);
    blocked.clear();
    game.setHidden(true);
    game.setHidden(false);
    expect(writes).toEqual(key === recordKey ? [recordKey, floorKey, recordKey] : [floorKey, recordKey]);
    expect(state.bestRecord.pendingClear).toBeUndefined();
    const cold = boot();
    expect(cold.gameState.bestRecord.victories).toBe(1);
    expect(cold.gameState.checkpoint).toBeNull();
});

it('写战绩恢复后清档仍失败，回前台只清原局，成功后重复切换不再访问存储', () => {
    const game = boot();
    const state = finish(game, 12, recordKey);
    blocked.clear();
    blocked.add(floorKey);
    game.setHidden(true);
    expect(writes).toEqual([recordKey, floorKey]);
    expect(state.bestRecord.pendingClear).toBe(storage.get(floorKey));
    blocked.clear();
    game.setHidden(false);
    expect(writes).toEqual([recordKey, floorKey, floorKey, recordKey]);
    expect(state.bestRecord.victories).toBe(1);
    const reads = vi.spyOn(wx, 'getStorageSync');
    writes.length = 0;
    game.setHidden(true);
    game.setHidden(false);
    expect(writes).toEqual([]);
    expect(reads).not.toHaveBeenCalled();
});

it('离开未保存的胜利页后不代替玩家重读，另开新局只补新门派的入层档', () => {
    const game = boot();
    finish(game, 12, recordKey);
    game.openMenu('title');
    blocked.clear();
    game.setHidden(true);
    game.setHidden(false);
    expect(writes).toEqual([]);
    blocked.add(floorKey);
    game.verifyAndSelectClass('geomancer');
    blocked.clear();
    writes.length = 0;
    game.setHidden(true);
    expect(writes).toEqual([floorKey, recordKey]);
    expect(boot().gameState.checkpoint).toMatchObject({ levelIndex: 1, classId: 'geomancer' });
});

it.each([recordKey, floorKey])('末层补写前另一页改了 %s，保留双方进度等待确认', key => {
    const game = boot();
    const state = finish(game, 12, key === recordKey ? floorKey : recordKey);
    blocked.clear();
    const other = JSON.parse(storage.get(key));
    if (key === recordKey) other.victories++;
    else other.hp = 3;
    storage.set(key, JSON.stringify(other));
    const before = new Map(storage);
    game.setHidden(true);
    game.setHidden(false);
    expect(writes).toEqual([]);
    expect(storage).toEqual(before);
    expect(state.bestRecord.victories).toBe(1);
    expect(key === recordKey ? state.recordReadError : state.floorReadError).toBe('changed');
});
