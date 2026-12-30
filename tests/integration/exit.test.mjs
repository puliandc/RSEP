import { beforeEach, describe, expect, test, vi } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';

describe('tapping the exit underfoot', () => {
    let game;
    let state;

    beforeEach(() => {
        game = Object.create(Main.prototype);
        state = new GameState();
        game.gameState = state;
        state.phase = 'adventurer';
        state.exit = LevelData[0].exitPosition;
        Object.assign(state.player, state.exit);
        state.monsters = [{ id: 'm1', hp: 0 }];
        game.eventBus = { emit: vi.fn() };
        game.turnSystem = new TurnSystem(state, game.eventBus);
    });

    test('lets the player enter the shrine with no footwork after the final kill', () => {
        game.handleTileClick(state.exit.x, state.exit.y);

        expect(state.phase).toBe('between_levels');
        expect(state.turn.footworkRemaining).toBe(0);
    });

    test('awards a final-floor victory only once', () => {
        const lastLevel = LevelData[LevelData.length - 1];
        state.levelIndex = lastLevel.id;
        state.exit = lastLevel.exitPosition;
        Object.assign(state.player, state.exit);
        game.recordRunEnd = vi.fn();

        game.handleTileClick(state.exit.x, state.exit.y);
        game.handleTileClick(state.exit.x, state.exit.y);

        expect(state.phase).toBe('victory');
        expect(game.recordRunEnd).toHaveBeenCalledTimes(1);
        expect(game.recordRunEnd).toHaveBeenCalledWith(true);
    });

    test('leaves a sealed exit and an ordinary occupied tile alone', () => {
        state.monsters[0].hp = 1;
        game.handleTileClick(state.exit.x, state.exit.y);
        expect(state.phase).toBe('adventurer');
        expect(game.eventBus.emit).not.toHaveBeenCalled();

        state.monsters[0].hp = 0;
        state.player.x = 0;
        game.handleTileClick(state.player.x, state.player.y);
        expect(state.phase).toBe('adventurer');
    });

    test('waits for arrival and ignores exit taps during allocation', () => {
        state.player.isMoving = true;
        game.handleTileClick(state.exit.x, state.exit.y);
        expect(state.phase).toBe('adventurer');

        state.player.isMoving = false;
        state.phase = 'energy';
        game.handleTileClick(state.exit.x, state.exit.y);
        expect(state.phase).toBe('energy');
        expect(game.turnSystem.plannedLanding).toBeNull();
    });
});

test('清场点斜邻阶梯，剩 2 点可以先走直线靠近，不会原地浪费', () => {
    const state = new GameState();
    state.phase = 'adventurer';
    state.exit = LevelData[0].exitPosition;
    state.walls = LevelData[0].walls;
    Object.assign(state.player, { x: 4, y: 1 });
    state.turn.footworkRemaining = 2;
    const system = new TurnSystem(state);
    expect(system.findPathTo(5, 0)).toBeNull();
    const approach = system.findPathTo(5, 0, { approachOpenExit: true });
    expect(approach?.cost).toBe(2);
    expect(Math.abs(5 - approach.x) + Math.abs(approach.y)).toBe(1);
});
