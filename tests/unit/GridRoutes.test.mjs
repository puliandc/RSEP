// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { TurnSystem } from '../../js/TurnSystem.js';
import { stepCost } from '../../js/GridRoutes.js';

function board(cols = 4, rows = 3) {
    return new TurnSystem({
        player: { x: 0, y: 1 }, grid: { cols, rows }, walls: [], monsters: []
    });
}

describe('走格、妖物选位和回程共用轻功规则', () => {
    it('原地零耗，直二斜三，不能跨格或停在格缝里', () => {
        expect(stepCost(0, 0)).toBe(0);
        for (const d of [1, -1]) {
            expect(stepCost(0, d)).toBe(2);
            expect(stepCost(d, 0)).toBe(2);
            expect(stepCost(d, -1)).toBe(3);
            expect(stepCost(-1, d)).toBe(3);
        }
        expect(stepCost(2, 0)).toBe(Infinity);
        expect(stepCost(0.5, 1)).toBe(Infinity);
    });

    it('相同消耗先走直路，遇壁绕路时保留最早发现的路线，不重复记格', () => {
        const rules = board();
        const direct = rules.findReachableTiles(5).find(t => t.x === 2 && t.y === 2);
        expect(direct.path).toEqual([{ x: 1, y: 1, stepCost: 2 }, { x: 2, y: 2, stepCost: 3 }]);
        rules.state.walls.push({ x: 1, y: 1 });
        const all = rules.findReachableTiles(Infinity);
        expect(all).toHaveLength(10);
        expect(new Set(all.map(t => t.y * 4 + t.x)).size).toBe(all.length);
        expect(all.find(t => t.x === 2 && t.y === 1)).toEqual({
            x: 2, y: 1, cost: 6, path: [{ x: 1, y: 2, stepCost: 3 }, { x: 2, y: 1, stepCost: 3 }]
        });
    });

    it('巷道里玩家不能穿活妖，斩杀后能原路退回。妖物可借道但不得穿过预演格', () => {
        const rules = board(5, 1);
        const enemy = { x: 1, y: 0, hp: 1 };
        Object.assign(rules.state.player, { x: 0, y: 0 });
        rules.state.monsters.push(enemy);
        expect(rules.findReachableTiles(8)).toEqual([]);
        const steps = rules.getReachablePositions(0, 0, 8, true, 3, 0, true);
        expect(steps.map(t => t.x)).toEqual([1, 2]);
        expect(steps[1].previous).toBe(steps[0]);
        enemy.hp = 0;
        const out = rules.findReachableTiles(4).at(-1);
        const back = rules.findReachableTiles(4, out).find(t => t.x === 0);
        expect(back.cost).toBe(4);
        expect(back.path.at(-1)).toEqual({ x: 0, y: 0, stepCost: 2 });
    });

    it('妖物优先在射程边缘停步，后行者避让，预演与实际行动同落点', () => {
        const rules = board(6, 1);
        rules.state.player.y = 0;
        rules.state.monsters = [1, 4].map(x => ({ x, y: 0, hp: 2, speed: 6, range: 3 }));
        const moves = rules._computeSimulatedMonsterPositions(0, 0, true);
        expect(moves.map(m => m.toX)).toEqual([3, 2]);
        expect(moves[0].lastStep.previous.x).toBe(2);
        expect(moves[1].lastStep.previous.x).toBe(3);
        expect(rules.state.monsters.map(m => m.x)).toEqual([1, 4]);
        rules.executeMonsterMovement();
        expect(rules.state.monsters.map(m => m.x)).toEqual([3, 2]);
    });
});
