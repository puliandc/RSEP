// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { captureFloor, loadFloor, observedFloor, saveFloor } from '../../js/FloorCheckpoint.js';
import { emptyBook, loadBook, markSolved, saveBook, storeCase } from '../../js/CaseBook.js';
import { observedSave, readSave, readValue } from '../../js/Platform.js';
import { readRecord, retryLabel, retryRecord, writeRecord } from '../../js/RunRecord.js';

const floorKey = 'rsep_floor_v1';
const bookKey = 'rsep_case_book_v1';
const recordKey = 'rsep_best_record_v1';

function floor(level) {
    const state = new GameState();
    Object.assign(state.player, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2
    });
    return captureFloor(state, level);
}

function storage(platform) {
    const prefix = platform === '微信' ? 'rsep:v1:' : '';
    const values = new Map();
    const read = vi.fn(key => values.get(key));
    const write = vi.fn((key, value) => values.set(key, value));
    const remove = vi.fn(key => values.delete(key));
    if (prefix) {
        vi.stubGlobal('wx', {
            createCanvas() {}, getStorageSync: read, setStorageSync: write, removeStorageSync: remove
        });
    } else {
        vi.stubGlobal('localStorage', { getItem: read, setItem: write, removeItem: remove });
    }
    const book = emptyBook();
    book.cases[8] = { read: 3, best: 31, classes: ['swordMaster'], ms: 500 };
    book.solved[500] = 7200;
    values.set(prefix + floorKey, JSON.stringify(floor(11)));
    values.set(prefix + bookKey, JSON.stringify(book));
    return {
        read, write, remove,
        put: (key, value) => values.set(prefix + key, value),
        get: key => values.get(prefix + key)
    };
}

function unavailable() {
    throw new Error('storage unavailable');
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe.each(['微信', '网页'])('%s 存档读保护', platform => {
    it('旧档没有保留道行数，保留零毫秒首破且不虚构额外成绩', () => {
        const api = storage(platform);
        const raw = JSON.parse(api.get(bookKey));
        raw.solved[475] = 0;
        api.put(bookKey, JSON.stringify(raw));
        const state = new GameState();
        state.book = loadBook(6, state);
        expect(state.book.bestHp).toBeUndefined();
        state.riddle = { id: 475, hp: 5 };
        state.player.hp = 3;
        markSolved(state);
        expect(loadBook(6)).toMatchObject({ solved: { 475: 0 }, bestHp: { 475: 3 } });
    });

    it.each([null, [], { 475: 0 }, { 475: 7 }, { 475: 1.5 }, { 500: 1 }, { 99: 1 }])(
        '故人篇异常余血 %j 不写回，正常首破仍可读', bestHp => {
            const api = storage(platform);
            const raw = JSON.parse(api.get(bookKey));
            raw.solved[475] = 0;
            raw.bestHp = bestHp;
            api.put(bookKey, JSON.stringify(raw));
            const state = new GameState();
            state.book = loadBook(6, state);
            expect(state.book.solved).toEqual({ 475: 0, 500: 7200 });
            expect(state.bookReadError).toBeTruthy();
            expect(saveBook(state)).toBe(false);
            expect(api.get(bookKey)).toBe(JSON.stringify(raw));
        }
    );

    it('校验故人余血时以这道题的初始道行为上限', () => {
        const api = storage(platform);
        const raw = JSON.parse(api.get(bookKey));
        raw.solved[4] = 4000;
        raw.bestHp = { 4: 6 };
        api.put(bookKey, JSON.stringify(raw));
        const state = new GameState();
        state.book = loadBook(6, state);
        expect(state.book.solved[4]).toBe(4000);
        expect(state.book.bestHp).toBeUndefined();
        expect(state.bookReadError).toBeTruthy();
        expect(saveBook(state)).toBe(false);
    });

    it('一次读异常立即重试，仍能取回旧层与旧案，没有自动写回', () => {
        const api = storage(platform);
        const state = new GameState();
        api.read.mockImplementationOnce(unavailable);
        expect(loadFloor(6, state)).toEqual(floor(11));
        api.read.mockImplementationOnce(unavailable);
        expect(loadBook(6, state).solved[500]).toBe(7200);
        expect(api.read).toHaveBeenCalledTimes(4);
        expect(state).toMatchObject({ floorReadError: null, bookReadError: null });
        expect(api.write).not.toHaveBeenCalled();
    });

    it('主卷读失败后禁止替换和删除，不影响案册或别的实例，重读成功才能恢复写入', () => {
        const api = storage(platform);
        const state = new GameState();
        api.read.mockImplementationOnce(unavailable).mockImplementationOnce(unavailable);
        expect(loadFloor(6, state)).toBeNull();
        expect(state.floorReadError).toBe('unavailable');
        expect(saveFloor(floor(1), state)).toBe(false);
        expect(saveFloor(null, state)).toBe(false);
        expect(api.write).not.toHaveBeenCalled();
        expect(api.remove).not.toHaveBeenCalled();
        state.book = loadBook(6, state);
        expect(saveBook(state)).toBe(true);
        const other = new GameState();
        expect(loadFloor(6, other)).toEqual(floor(11));
        expect(saveFloor(floor(12), other)).toBe(true);
        expect(saveFloor(null, state)).toBe(false);
        expect(loadFloor(6, state)).toEqual(floor(12));
        expect(state.floorReadError).toBeNull();
        expect(saveFloor(null, state)).toBe(true);
        expect(loadFloor(6)).toBeNull();
    });

    it('临时案册记解题、换案或清关不覆写旧案册，主卷独立可写，重读后恢复旧记录', () => {
        const api = storage(platform);
        const state = new GameState();
        const original = api.get(bookKey);
        api.read.mockImplementationOnce(unavailable).mockImplementationOnce(unavailable);
        state.book = loadBook(6, state);
        expect(state.bookReadError).toBe('unavailable');
        state.riddle = { id: 1 };
        markSolved(state);
        expect(state.book.solved[1]).toBe(0);
        expect(state.bookSaveError).toBe(true);
        state.riddle = null;
        state.caseId = 8;
        expect(storeCase(state, floor(1))).toBe(false);
        expect(storeCase(state, null)).toBe(false);
        expect(api.get(bookKey)).toBe(original);
        expect(saveFloor(floor(12), state)).toBe(true);
        state.book = loadBook(6, state);
        expect(state.bookReadError).toBeNull();
        expect(state.book.solved).toEqual({ 500: 7200 });
        expect(state.book.cases[8].best).toBe(31);
        expect(saveBook(state)).toBe(true);
        expect(state.bookSaveError).toBe(false);
    });

    it.each([
        ['{', 'invalid'], ['null', 'invalid'], ['false', 'invalid'], ['[]', 'invalid'],
        ['{"version":1}', 'invalid'], ['{"version":2}', 'newer']
    ])('识别异常原值 %s，写或删均不触碰原文', (raw, issue) => {
        const api = storage(platform);
        const state = new GameState();
        api.put(floorKey, raw);
        api.put(bookKey, raw);
        expect(loadFloor(6, state)).toBeNull();
        state.book = loadBook(6, state);
        expect(state.book).toEqual(emptyBook());
        expect(state).toMatchObject({ floorReadError: issue, bookReadError: issue });
        expect(saveFloor(floor(1), state)).toBe(false);
        expect(saveFloor(null, state)).toBe(false);
        expect(saveBook(state)).toBe(false);
        expect(api.get(floorKey)).toBe(raw);
        expect(api.get(bookKey)).toBe(raw);
    });

    it.each([
        [{ hp: 0 }, 'invalid'], [{ stats: {} }, 'invalid'], [{ version: 2 }, 'newer']
    ])('坏单案 %o 不遮住其他可读内容，保存时不丢原始条目', (patch, issue) => {
        const api = storage(platform);
        const state = new GameState();
        const raw = JSON.parse(api.get(bookKey));
        raw.cases[9] = { floor: { ...floor(7), ...patch }, read: 1 };
        api.put(bookKey, JSON.stringify(raw));
        state.book = loadBook(6, state);
        expect(state.book.cases[8].best).toBe(31);
        expect(state.book.cases[9]).toEqual({ read: 1 });
        expect(state.book.solved[500]).toBe(7200);
        expect(state.bookReadError).toBe(issue);
        expect(saveBook(state)).toBe(false);
        expect(api.get(bookKey)).toBe(JSON.stringify(raw));
    });

    it('某道残局时间损坏，其他解题仍可读取，避免整本覆盖', () => {
        const api = storage(platform);
        const state = new GameState();
        const raw = JSON.parse(api.get(bookKey));
        raw.solved[5] = -1;
        api.put(bookKey, JSON.stringify(raw));
        state.book = loadBook(6, state);
        expect(state.book.solved).toEqual({ 500: 7200 });
        expect(state.bookReadError).toBe('invalid');
        expect(saveBook(state)).toBe(false);
    });

    it('案册目录结构损坏不清空可读残局，较高版本优先报出', () => {
        const api = storage(platform);
        const state = new GameState();
        const raw = JSON.parse(api.get(bookKey));
        raw.cases = [];
        api.put(bookKey, JSON.stringify(raw));
        expect(loadBook(6, state).solved).toEqual({ 500: 7200 });
        expect(state.bookReadError).toBe('invalid');
        raw.cases = { 1: { floor: { version: 2 } } };
        raw.solved[2] = -1;
        api.put(bookKey, JSON.stringify(raw));
        state.book = loadBook(6, state);
        expect(state.bookReadError).toBe('newer');
        expect(saveBook(state)).toBe(false);
    });

    it('空键、精简接口的清档空串和未版本化战绩仍正常读取', () => {
        const api = storage(platform);
        const state = new GameState();
        api.put(floorKey, '');
        api.put(bookKey, undefined);
        expect(loadFloor(6, state)).toBeNull();
        state.book = loadBook(6, state);
        expect(state).toMatchObject({ floorReadError: null, bookReadError: null });
        expect(saveFloor(floor(1), state)).toBe(true);
        expect(saveBook(state)).toBe(true);
        const key = 'rsep_best_record_v1';
        api.put(key, '{"bestFloor":11}');
        const best = value => Number.isInteger(value.bestFloor) ? value : null;
        expect(readSave(key, state, 'recordReadError', best)).toEqual({ bestFloor: 11 });
        api.put(key, '{}');
        expect(readSave(key, state, 'recordReadError', best)).toBeNull();
        expect(state.recordReadError).toBe('invalid');
        api.read.mockImplementationOnce(unavailable);
        expect(readValue(key)).toBeNull();
    });
});

describe.each(['微信', '网页'])('%s 跨页存档保护', platform => {
    it('旧实例拒绝写入、删除另一页的主卷，已读原文和临时进度均保留', () => {
        const api = storage(platform);
        const a = new GameState();
        const b = new GameState();
        const original = api.get(floorKey);
        a.checkpoint = loadFloor(6, a);
        b.checkpoint = loadFloor(6, b);
        expect(saveFloor(floor(12), b)).toBe(true);
        a.checkpoint = floor(1);
        expect(saveFloor(a.checkpoint, a)).toBe(false);
        expect(saveFloor(null, a)).toBe(false);
        expect(a.floorReadError).toBe('changed');
        expect(a.checkpoint.levelIndex).toBe(1);
        expect(observedFloor(a)).toBe(original);
        expect(observedFloor(b)).toBe(api.get(floorKey));
        expect(api.remove).not.toHaveBeenCalled();
        api.read.mockImplementationOnce(unavailable).mockImplementationOnce(unavailable);
        expect(loadFloor(6, a)).toBeNull();
        expect(a.floorReadError).toBe('changed');
        expect(observedFloor(a)).toBe(original);
        expect(loadFloor(6, a)).toEqual(floor(12));
        expect(saveFloor(null, a)).toBe(true);
        expect(observedFloor(a)).toBeNull();
        expect(saveFloor(floor(2), b)).toBe(false);
        expect(api.get(floorKey)).toBeUndefined();
    });

    it('原文空白变化也需确认，不误删其他实例更新的末层', () => {
        const api = storage(platform);
        const state = new GameState();
        const raw = JSON.stringify(floor(12), null, 2);
        api.put(floorKey, raw);
        loadFloor(6, state);
        api.put(floorKey, raw + '\n');
        expect(saveFloor(null, state)).toBe(false);
        expect(observedFloor(state)).toBe(raw);
        expect(state.floorReadError).toBe('changed');
        expect(api.remove).not.toHaveBeenCalled();
    });

    it('读取到空案册时才置空档标记，另一页新建或升级后不能覆盖', () => {
        const api = storage(platform);
        const state = new GameState();
        api.put(bookKey, '');
        state.book = loadBook(6, state);
        expect(state.bookAbsent).toBe(true);
        state.book.solved[3] = 30;
        api.put(bookKey, '{"version":2}');
        expect(saveBook(state)).toBe(false);
        expect(state).toMatchObject({ bookReadError: 'changed', bookSaveError: true });
        expect(state.book.solved[3]).toBe(30);
        expect(api.get(bookKey)).toBe('{"version":2}');
        loadBook(6, state);
        expect(state).toMatchObject({ bookAbsent: false, bookReadError: 'changed' });
        api.put(bookKey, undefined);
        loadBook(6, state);
        expect(state.bookAbsent).toBe(true);
        api.read.mockImplementationOnce(unavailable).mockImplementationOnce(unavailable);
        loadBook(6, state);
        expect(state).toMatchObject({ bookAbsent: false, bookReadError: 'unavailable' });
        loadBook(6, state);
        expect(saveBook(state)).toBe(true);
        expect(state.bookAbsent).toBe(false);
        expect(observedSave(state, bookKey)).toBe(api.get(bookKey));
    });

    it('局部坏档仍能展示其他案卷，但不能替换最后一次成功读取的原文', () => {
        const api = storage(platform);
        const state = new GameState();
        state.book = loadBook(6, state);
        const original = api.get(bookKey);
        const partial = JSON.parse(original);
        partial.cases[1] = { floor: { version: 2 } };
        api.put(bookKey, JSON.stringify(partial));
        expect(loadBook(6, state).solved[500]).toBe(7200);
        expect(state.bookReadError).toBe('newer');
        expect(observedSave(state, bookKey)).toBe(original);
        expect(saveBook(state)).toBe(false);
        expect(api.write).not.toHaveBeenCalled();
    });

    it('写前校验暂不可用或清档失败时保留原文，可重试写入最新值', () => {
        const api = storage(platform);
        const state = new GameState();
        loadFloor(6, state);
        api.read.mockImplementationOnce(unavailable).mockImplementationOnce(unavailable);
        expect(saveFloor(floor(1), state)).toBe(false);
        expect(state.floorReadError).toBeNull();
        api.remove.mockImplementationOnce(unavailable);
        expect(saveFloor(null, state)).toBe(false);
        expect(api.write).not.toHaveBeenCalled();
        expect(observedFloor(state)).toBe(api.get(floorKey));
        expect(saveFloor(floor(4), state)).toBe(true);
        expect(loadFloor(6)).toEqual(floor(4));
        if (platform === '微信') delete wx.removeStorageSync;
        else delete localStorage.removeItem;
        expect(saveFloor(null, state)).toBe(true);
        expect(api.get(floorKey)).toBe('');
        expect(observedFloor(state)).toBeNull();
        expect(saveFloor(floor(5), state)).toBe(true);
    });

    it('旧页面战绩遇冲突，只在确认后重读，重读暂时失败不把历史当增量', () => {
        const api = storage(platform);
        const state = new GameState();
        const other = new GameState();
        api.put(recordKey, JSON.stringify({
            bestFloor: 12, victories: 3, fastestTurns: 41, clearedClasses: ['swordMaster']
        }));
        state.bestRecord = readRecord(state);
        other.bestRecord = readRecord(other);
        other.bestRecord.victories++;
        writeRecord(other);
        const updated = api.get(recordKey);
        state.bestRecord.victories += 2;
        expect(writeRecord(state)).toBe(false);
        expect(state.recordReadError).toBe('changed');
        expect(retryLabel('changed', '战绩')).toContain('变更');
        api.read.mockImplementationOnce(unavailable).mockImplementationOnce(unavailable);
        expect(retryRecord(state)).toBe(false);
        expect(state.recordReadError).toBe('changed');
        expect(state.bestRecord.victories).toBe(5);
        expect(retryRecord(state)).toBe(true);
        expect(state).toMatchObject({ recordReadError: null, recordSaveError: false });
        expect(state.bestRecord).toEqual(other.bestRecord);
        expect(api.get(recordKey)).toBe(updated);
        expect(api.write).toHaveBeenCalledTimes(1);
    });

    it('首读失败仅合并临时战绩一次，保留待清检查点，写失败后重存最新战绩', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const api = storage(platform);
        const state = new GameState();
        const old = { bestFloor: 12, victories: 3, fastestTurns: 41, clearedClasses: ['swordMaster'] };
        api.put(recordKey, JSON.stringify(old));
        api.read.mockImplementationOnce(unavailable).mockImplementationOnce(unavailable);
        state.bestRecord = readRecord(state);
        Object.assign(state.bestRecord, {
            victories: 1, fastestTurns: 35, clearedClasses: ['geomancer'], pendingClear: JSON.stringify(floor(12))
        });
        expect(writeRecord(state)).toBe(false);
        api.write.mockImplementationOnce(unavailable);
        expect(retryRecord(state)).toBe(false);
        expect(state.recordSaveError).toBe(true);
        expect(state.bestRecord.victories).toBe(4);
        expect(observedSave(state, recordKey)).toBe(JSON.stringify(old));
        state.bestRecord.fastestTurns = 30;
        expect(retryRecord(state)).toBe(true);
        expect(readRecord(new GameState())).toEqual({
            ...old, victories: 4, fastestTurns: 30, clearedClasses: ['swordMaster', 'geomancer'],
            pendingClear: JSON.stringify(floor(12))
        });
        expect(state.recordSaveError).toBe(false);
    });

    it('战绩暂时不可读时重打同一个待清末层，恢复后不能重复结算', () => {
        const api = storage(platform);
        const state = new GameState();
        const old = {
            bestFloor: 12, victories: 3, fastestTurns: 41, clearedClasses: ['swordMaster'],
            pendingClear: JSON.stringify(floor(12))
        };
        api.put(recordKey, JSON.stringify(old));
        api.read.mockImplementationOnce(unavailable).mockImplementationOnce(unavailable);
        state.bestRecord = readRecord(state);
        Object.assign(state.bestRecord, { ...old, victories: 1, fastestTurns: 22 });
        expect(retryRecord(state)).toBe(true);
        expect(state.bestRecord).toEqual(old);
        expect(api.write).not.toHaveBeenCalled();
    });

    it('拒绝坏待清标记，调试战绩不能保存或重读', () => {
        const api = storage(platform);
        const state = new GameState();
        for (const pendingClear of ['', false, null, {}]) {
            api.put(recordKey, JSON.stringify({ bestFloor: 1, victories: 0, clearedClasses: [], pendingClear }));
            state.bestRecord = readRecord(state);
            expect(state.recordReadError).toBe('invalid');
        }
        state.debug = true;
        api.read.mockClear();
        expect(writeRecord(state)).toBe(false);
        expect(retryRecord(state)).toBe(false);
        expect(api.read).not.toHaveBeenCalled();
        expect(api.write).not.toHaveBeenCalled();
    });
});
