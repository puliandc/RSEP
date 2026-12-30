import { beforeEach, describe, expect, test } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';

describe('approaching a cleared exit', () => {
    let state;
    let system;
    const approach = { approachOpenExit: true };

    beforeEach(() => {
        const floor = LevelData[3];
        state = new GameState();
        state.grid = floor.gridSize;
        state.walls = floor.walls;
        state.exit = floor.exitPosition;
        Object.assign(state.player, { x: 5, y: 0 });
        state.phase = 'adventurer';
        state.turn.footworkRemaining = 6;
        system = new TurnSystem(state);
    });

    test('walks away from the stairs to round the long wall at full legal cost', () => {
        expect(system.findPathTo(0, 0, approach)).toMatchObject({ x: 5, y: 3, cost: 6 });
        expect(system.findPathTo(0, 0)).toBeNull();
    });

    test('rejects an ordinary distant tile and a distant sealed exit', () => {
        expect(system.findPathTo(0, 1, approach)).toBeNull();
        state.monsters = [{ x: 1, y: 0, hp: 1 }];
        expect(system.findPathTo(0, 0, approach)).toBeNull();
    });

    test('uses the shortest route when payable and otherwise only takes a step that strictly reduces the remaining cost', () => {
        Object.assign(state.player, { x: 1, y: 1 });
        state.turn.footworkRemaining = 2;
        expect(system.findPathTo(0, 0)).toBeNull();
        expect(system.findPathTo(0, 0, approach)).toMatchObject({ cost: 2, x: 0, y: 1 });
        state.turn.footworkRemaining = 3;
        expect(system.findPathTo(0, 0, approach)).toEqual(system.findPathTo(0, 0));
        state.turn.footworkRemaining = 2;
        state.walls = [{ x: 0, y: 1 }, { x: 1, y: 0 }];
        expect(system.getReachableTiles().length).toBeGreaterThan(0);
        expect(system.findPathTo(0, 0, approach)).toBeNull();
    });
});
