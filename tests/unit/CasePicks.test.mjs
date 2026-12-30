// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { CASE_COUNT, GROUP_SIZE, RIDDLE_COUNT, STANDARD_COUNT } from '../../js/CaseBook.js';
import { alternateFate, casePicks, pickProgress } from '../../js/levels/CasePicks.js';
import { lanternEpilogue } from '../../js/levels/LanternEpilogues.js';
import { getRiddle } from '../../js/levels/Riddles.js';

it('七局沿用已选题序，改动返回数组不影响后续查询', () => {
    casePicks(1).reverse();
    expect(casePicks(1)).toEqual([1, 389, 3, 388, 8, 391, 386]);
    expect(casePicks(13)).toEqual([97, 484, 101, 485, 104, 488, 481]);
    expect(casePicks(48)).toEqual([379, 761, 381, 764, 383, 763, 768]);
    for (const bad of [0, 49, 1.1, '1', NaN]) expect(() => casePicks(bad)).toThrow(RangeError);
});

it('每案三道同地普通、四道本案守灯，两类守灯交替，以对应的余话收尾', () => {
    const seen = new Set();
    const turns = [0, 0];
    for (let id = 1; id <= CASE_COUNT; id++) {
        const ids = casePicks(id);
        assert.equal(ids.length, 7);
        assert.equal(ids[6], lanternEpilogue(id).id);
        const guards = [];
        for (const [i, number] of ids.entries()) {
            assert.ok(!seen.has(number));
            seen.add(number);
            const trial = number > STANDARD_COUNT;
            assert.equal(trial, i % 2 === 1 || i === 6);
            assert.equal(Math.floor(((number - 1) % STANDARD_COUNT) / GROUP_SIZE), id - 1);
            const puzzle = getRiddle(number);
            if (trial) guards.push(puzzle.kind);
            turns[Number(trial)] += puzzle.rolls.length;
        }
        assert.deepEqual(new Set(guards), new Set(['escort', 'spare']));
        assert.ok(guards.slice(1).every((kind, i) => kind !== guards[i]));
    }
    expect(seen.size).toBe(336);
    expect(turns).toEqual([323, 766]);
});

it('任意跳选后从最早缺题继续，时间只来自七局内的非零首通值，兼容无计时旧档', () => {
    const ids = casePicks(1);
    expect(pickProgress(null, 1)).toEqual({ ids, done: 0, next: 1, ms: 0, timed: 0 });
    const solved = Object.freeze({ 1: 0, 3: 3500, 386: 4200, 392: 40000, 388: -1, 8: null });
    expect(pickProgress({ solved }, 1)).toEqual({ ids, done: 3, next: 389, ms: 7700, timed: 2 });
    const complete = Object.fromEntries(ids.map(id => [id, 0]));
    expect(pickProgress({ solved: complete }, 1)).toEqual({ ids, done: 7, next: null, ms: 0, timed: 0 });
});

it('分支以第三妖可斩且可留为准，仅能伤到的第 416 题不显示', () => {
    const ids = new Set();
    for (let id = 1; id <= RIDDLE_COUNT; id++) {
        if (!alternateFate(id)) continue;
        assert.equal(getRiddle(id).kind, 'escort');
        ids.add(id);
    }
    expect(ids.size).toBe(49);
    expect(alternateFate(386)).toBe(true);
    expect(alternateFate(392)).toBe(true);
    for (const bad of [0, 385, 388, 416, 769, '386']) expect(alternateFate(bad)).toBe(false);
    const picked = Array.from({ length: CASE_COUNT }, (_, i) => casePicks(i + 1)).flat();
    expect(picked.filter(alternateFate)).toHaveLength(32);
});
