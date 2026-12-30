// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { completeSchoolPair, loadSchoolProgress, retrySchoolProgress } from '../../js/SchoolProgress.js';
import { schoolPairs } from '../../js/levels/SchoolPairs.js';

const webKey = 'rsep_pairs_v1';
const key = 'rsep:v1:' + webKey;
const sword = 'swordMaster';
const talisman = 'maoshanDaoist';
const wind = 'geomancer';
const blood = 'xingtianWarrior';
const raw = solved => JSON.stringify({ version: 1, solved });
let storage, read, write;

function fail() {
    throw Error('busy');
}

beforeEach(() => {
    storage = new Map();
    read = vi.fn(name => storage.get(name));
    write = vi.fn((name, value) => storage.set(name, value));
    vi.stubGlobal('wx', { createCanvas: vi.fn(), getStorageSync: read, setStorageSync: write });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

it('旧版没有独立键时只读一次，首次通关才写，重复过关不动主卷、战绩或案册', () => {
    const old = ['floor', 'best_record', 'case_book'].map(name => 'rsep:v1:rsep_' + name + '_v1');
    for (const name of old) storage.set(name, '原文');
    const state = { checkpointSaved: false, bookReadError: 'changed', recordSaveError: true };
    const progress = loadSchoolProgress(state);
    expect(progress).toEqual({ version: 1, solved: {} });
    expect(loadSchoolProgress(state)).toBe(progress);
    expect(read).toHaveBeenCalledTimes(1);
    expect(write).not.toHaveBeenCalled();
    expect(completeSchoolPair(state, 1, sword)).toBe(true);
    expect(completeSchoolPair(state, 1, sword)).toBe(true);
    expect(retrySchoolProgress(state)).toBe(false);
    expect(write.mock.calls).toEqual([[key, raw({ 1: [sword] })]]);
    expect(loadSchoolProgress({}).solved).toEqual({ 1: [sword] });
    expect(read.mock.calls.every(([name]) => name === key)).toBe(true);
    expect(state).toMatchObject({ checkpointSaved: false, bookReadError: 'changed', recordSaveError: true });
});

it('逐题校验门派，旧版只通一派的成绩可继续累加，全部通过也只保存题号和门派', () => {
    storage.set(key, raw({ 1: [sword] }));
    const state = {};
    for (const [id, hero] of [[0, sword], ['1', sword], [1, wind], [2, talisman], [1, '__proto__'],
        [1, 'constructor'], [schoolPairs.length + 1, sword], [1, [sword]]]) {
        expect(completeSchoolPair(state, id, hero)).toBe(false);
    }
    expect(write).not.toHaveBeenCalled();
    const expected = {};
    for (const { id, routes } of schoolPairs) {
        expected[id] = Object.keys(routes);
        for (const hero of expected[id]) expect(completeSchoolPair(state, id, hero)).toBe(true);
    }
    expect(storage.get(key)).toBe(raw(expected));
    expect(loadSchoolProgress({}).solved).toEqual(expected);
});

it('写失败留在本页，再通一派能一并补写，同一派不重复计数', () => {
    const state = {};
    write.mockImplementationOnce(fail).mockImplementationOnce(fail);
    expect(completeSchoolPair(state, 1, sword)).toBe(false);
    expect(completeSchoolPair(state, 1, sword)).toBe(false);
    expect(state.schoolSaveError).toBe(true);
    expect(state.schoolProgress.solved[1]).toEqual([sword]);
    expect(storage.has(key)).toBe(false);
    expect(completeSchoolPair(state, 2, wind)).toBe(true);
    expect(write).toHaveBeenCalledTimes(3);
    expect(state.schoolSaveError).toBe(false);
    expect(loadSchoolProgress({}).solved).toEqual({ 1: [sword], 2: [wind] });
});

it('旧档暂时读不到时不写，明确重读后保留旧题和待存成果，补写失败可重试', () => {
    const state = {};
    storage.set(key, raw({ 2: [wind] }));
    read.mockImplementationOnce(fail).mockImplementationOnce(fail);
    expect(completeSchoolPair(state, 1, sword)).toBe(false);
    expect(state.schoolReadError).toBe('unavailable');
    expect(write).not.toHaveBeenCalled();
    write.mockImplementationOnce(fail);
    expect(retrySchoolProgress(state)).toBe(false);
    expect(state.schoolReadError).toBeNull();
    expect(state.schoolSaveError).toBe(true);
    expect(storage.get(key)).toBe(raw({ 2: [wind] }));
    expect(retrySchoolProgress(state)).toBe(true);
    expect(loadSchoolProgress({}).solved).toEqual({ 1: [sword], 2: [wind] });
});

it.each([
    ['{', 'invalid'], ['{}', 'invalid'], [raw([]), 'invalid'], [raw(null), 'invalid'],
    [raw({ 1: sword }), 'invalid'], [raw({ 1: [sword, sword] }), 'invalid'],
    [raw({ '01': [sword] }), 'invalid'], [raw({ ['__proto__']: [sword] }), 'invalid'],
    ['{"version":2,"solved":{}}', 'newer'], ['{"version":1,"solved":{},"other":1}', 'invalid']
])('损坏或未知格式保护原文 %s', (original, reason) => {
    storage.set(key, original);
    const state = {};
    expect(completeSchoolPair(state, 2, wind)).toBe(false);
    expect(state.schoolReadError).toBe(reason);
    expect(retrySchoolProgress(state)).toBe(false);
    expect(state.schoolProgress.solved[2]).toEqual([wind]);
    expect(write).not.toHaveBeenCalled();
    expect(storage.get(key)).toBe(original);
});

it('局部缺损仍显示有效记录，重读成功只补本页新增的通关', () => {
    const state = {};
    storage.set(key, raw({ 1: [sword, wind], 2: [blood, null] }));
    const progress = loadSchoolProgress(state);
    expect(progress.solved).toEqual({ 1: [sword], 2: [blood] });
    expect(completeSchoolPair(state, 2, wind)).toBe(false);
    expect(write).not.toHaveBeenCalled();
    storage.set(key, raw({ 1: [talisman] }));
    expect(retrySchoolProgress(state)).toBe(true);
    expect(progress.solved).toEqual({ 1: [talisman], 2: [wind] });
    expect(storage.get(key)).toBe(raw(progress.solved));
});

it('异页换档先保护，手动重读与写入之间再次换档仍不覆盖', () => {
    const state = {};
    storage.set(key, raw({ 1: [sword] }));
    loadSchoolProgress(state);
    storage.set(key, raw({ 1: [talisman] }));
    expect(completeSchoolPair(state, 2, wind)).toBe(false);
    expect(state.schoolReadError).toBe('changed');
    read.mockImplementationOnce(name => {
        const prev = storage.get(name);
        storage.set(name, raw({ 2: [blood] }));
        return prev;
    });
    expect(retrySchoolProgress(state)).toBe(false);
    expect(write).not.toHaveBeenCalled();
    expect(storage.get(key)).toBe(raw({ 2: [blood] }));
    expect(retrySchoolProgress(state)).toBe(true);
    expect(storage.get(key)).toBe(raw({ 2: [blood, wind] }));
});

it('两页同时通过同一派，重读确认已有成果后不再写入', () => {
    const first = {};
    loadSchoolProgress(first);
    expect(completeSchoolPair({}, 1, sword)).toBe(true);
    expect(completeSchoolPair(first, 1, sword)).toBe(false);
    expect(retrySchoolProgress(first)).toBe(true);
    expect(first.schoolSaveError).toBe(false);
    expect(first.schoolReadError).toBeNull();
    expect(write).toHaveBeenCalledTimes(1);
});

it('新实例即使带着旧的界面副本，写入前仍按本机最新记录合并', () => {
    const state = {};
    loadSchoolProgress(state);
    storage.set(key, raw({ 1: [talisman] }));
    expect(completeSchoolPair({ ...state }, 2, wind)).toBe(true);
    expect(storage.get(key)).toBe(raw({ 1: [talisman], 2: [wind] }));
    expect(state.schoolProgress.solved).toEqual({});
});

it('调试局只在内存变化，网页版在微信浏览器中仍用独立网页键', () => {
    const state = { debug: true };
    completeSchoolPair(state, 2, blood);
    expect(state.schoolProgress.solved).toEqual({ 2: [blood] });
    expect(state.schoolSaveError).toBe(false);
    expect(retrySchoolProgress(state)).toBe(false);
    expect(read).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    vi.stubGlobal('wx', { getStorageSync: fail });
    vi.stubGlobal('localStorage', { getItem: read, setItem: write });
    expect(completeSchoolPair({}, 2, wind)).toBe(true);
    expect(write.mock.calls).toEqual([[webKey, raw({ 2: [wind] })]]);
    expect(loadSchoolProgress({}).solved).toEqual({ 2: [wind] });
});
