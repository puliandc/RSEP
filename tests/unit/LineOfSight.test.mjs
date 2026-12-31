// @vitest-environment node
import { expect, it } from 'vitest';
import { LevelData } from '../../js/levels/LevelData.js';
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

it.each([[1, 1], [1, 2]])('枯骨林斜线经过边界时，任一侧石壁 (%i,%i) 都遮挡双向视线', (x, y) => {
    const state = new GameState();
    const turns = new TurnSystem(state);
    const wall = { x, y };
    state.walls = [wall];
    expect(turns.firstBlockingWall(2, 2, 0, 1)).toBe(wall);
    expect(turns.firstBlockingWall(0, 1, 2, 2)).toBe(wall);
    expect(turns.firstBlockingWall(2, 2, 1, 1)).toBeNull();
});

it('六乘六棋盘任意两格之间放置单面石壁，视线与方向无关', () => {
    const state = new GameState();
    const turns = new TurnSystem(state);
    const cells = Array.from({ length: 36 }, (_, i) => [i % 6, Math.floor(i / 6)]);
    for (const [x, y] of cells) {
        state.walls = [{ x, y }];
        for (const a of cells) {
            for (const b of cells) {
                const forward = turns.hasLineOfSight(...a, ...b);
                const reverse = turns.hasLineOfSight(...b, ...a);
                if (forward !== reverse) throw new Error(`视线不对称 ${a} ↔ ${b}，墙在 ${x},${y}`);
            }
        }
    }
});

it('飞头在墙后没有足够步数绕行时，预演和收剑结算都不会隔墙扣血', () => {
    const state = new GameState();
    const floor = LevelData[1];
    state.walls = floor.walls;
    state.monsters = [{ ...floor.monsters[0], x: 0, y: 1, speed: 1 }];
    Object.assign(state.player, { x: 2, y: 2, hp: 1 });
    state.phase = 'adventurer';
    state.turn.goldenBellTotal = 5;
    const turns = new TurnSystem(state);
    turns.updateMonsterIntents();
    expect(state.threatPreview).toMatchObject({ stationary: true, attackers: [], predictedDamage: 0 });
    expect(turns.executeEndTurn()).toBe(true);
    expect(state.monsters[0]).toMatchObject({ x: 0, y: 1 });
    expect(state.player.hp).toBe(1);
});
