// @vitest-environment node
import { expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';

it.each([
    [0, 0, undefined, undefined],
    [0, 0, 0.5, 1],
    [0, 1.2, 0, 1],
    [NaN, 2, 1, 0],
    [-1, 0, 2, 1],
    [4, 0, 6, 2],
    [1, 6, 0, 1],
    [1, 0, 3, 6]
])('非法视线端点 (%s,%s) 至 (%s,%s) 直接判不可见', (x0, y0, x1, y1) => {
    const turns = new TurnSystem(new GameState());
    expect(turns.hasLineOfSight(x0, y0, x1, y1)).toBe(false);
});

it('棋盘内的整点仍可看见对角，石障会挡住双向视线', () => {
    const state = new GameState();
    const turns = new TurnSystem(state);
    expect(turns.hasLineOfSight(0, 5, 5, 0)).toBe(true);
    state.walls.push({ x: 2, y: 3 });
    expect(turns.hasLineOfSight(0, 5, 5, 0)).toBe(false);
    expect(turns.hasLineOfSight(5, 0, 0, 5)).toBe(false);
});
