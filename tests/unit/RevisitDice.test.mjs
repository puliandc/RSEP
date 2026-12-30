// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it, vi } from 'vitest';
import { revisitDice } from '../../js/levels/RevisitDice.js';
import { revisitRoutes } from '../../scripts/check-revisits.mjs';

it('用原始候选公式逐骰生成，乱序取回合仍与连续掷骰相同', () => {
    for (const [id, floor, n] of [[1, 5, 9], [1, 9, 7], [1, 11, 12], [37, 11, 2121], [48, 11, 6]]) {
        let seed = (id * 1949 + floor * 65537 + n * 2654435761) >>> 0;
        const rolls = Array.from({ length: 101 }, () => Array.from({ length: 3 }, () => {
            seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
            return 1 + Math.floor(seed / 4294967296 * 6);
        }));
        for (let turn = rolls.length; turn >= 1; turn--) {
            assert.deepEqual(revisitDice(id, floor, turn), rolls[turn - 1]);
        }
    }
    expect(revisitDice(37, 11, 2 ** 32 + 1)).toEqual([6, 6, 5]);
});

it('重试不会继承旧骰子的改动，也不消耗整案随机数', () => {
    const random = vi.spyOn(Math, 'random');
    try {
        revisitDice(1, 5, 1).fill(6);
        const other = revisitDice(48, 11, 1);
        const again = revisitDice(1, 5, 1);
        expect(random).not.toHaveBeenCalled();
        expect(other).toEqual([1, 2, 3]);
        expect(again).toEqual([2, 3, 4]);
    } finally {
        random.mockRestore();
    }
});

it('144 层凭据中的每轮配法都能由当轮三骰组成，每层都有不同的两种以上首配', () => {
    const routes = revisitRoutes();
    const seen = new Set();
    for (const { id, floor, code, choices } of routes) {
        const key = id + '/' + floor;
        seen.add(key);
        assert.ok(new Set(choices).size >= 2, key);
        const orders = code.split('.').map(row => row.slice(0, 3));
        assert.ok(choices.includes(orders[0]), key);
        for (const [i, order] of orders.entries()) {
            const dice = revisitDice(id, floor, i + 1).sort().join('');
            assert.match(dice, /^[1-6]{3}$/, key);
            for (const allocation of i === 0 ? choices : [order]) {
                assert.equal([...allocation].sort().join(''), dice, key);
            }
        }
    }
    expect(seen.size).toBe(144);
});

it('拒绝越界、非旁证楼层和非法回合，防止误用相邻案的骰序', () => {
    for (const id of [0, 49, 1.1, '1', NaN]) {
        expect(() => revisitDice(id, 5, 1)).toThrow(RangeError);
    }
    for (const floor of [1, 4, 6, 8, 10, 12, '5', null]) {
        expect(() => revisitDice(1, floor, 1)).toThrow(RangeError);
    }
    for (const turn of [0, -1, 1.5, '1', NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
        expect(() => revisitDice(1, 5, turn)).toThrow(RangeError);
    }
});
