/**
 * Integration Tests: Verification Test
 * Refactored from verification_test.mjs to standard Vitest format
 */

import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import {
    createTestGameState,
    createTestTurnSystem,
    setupLevel,
    waitForRollingComplete
} from '../utils/test-helpers.mjs';

describe('Verification Test', () => {
    let state;
    let turnSystem;

    beforeEach(() => {
        const testSetup = createTestTurnSystem();
        state = testSetup.state;
        turnSystem = testSetup.turnSystem;
    });

    afterEach(() => {
        state = null;
        turnSystem = null;
    });

    describe('Initialization', () => {
        test('should create GameState', () => {
            expect(state).toBeDefined();
            expect(state.player).toBeDefined();
            expect(state.phase).toBe('energy');
        });

        test('should create TurnSystem', () => {
            expect(turnSystem).toBeDefined();
            expect(turnSystem.state).toBe(state);
        });
    });

    describe('Level Loading', () => {
        beforeEach(() => {
            setupLevel(state, 1, turnSystem);
        });

        test('should load Level 1 configuration', () => {
            const level = LevelData[0];
            expect(state.grid).toEqual(level.gridSize);
            expect(state.player.x).toBe(level.playerStart.x);
            expect(state.player.y).toBe(level.playerStart.y);
            expect(state.monsters).toEqual(level.monsters.map(m => ({ ...m })));
        });

        test('should start turn after level loading', () => {
            expect(state.phase).toBe('energy');
        });
    });

    describe('Dice Rolling', () => {
        beforeEach(() => {
            setupLevel(state, 1);
            turnSystem.startTurn();
        });

        test('should roll exactly 3 energy dice', () => {
            expect(state.energyDice).toBeInstanceOf(Array);
            expect(state.energyDice).toHaveLength(3);
        });

        test('all dice values should be between 1 and 6', () => {
            const values = state.energyDice.map(d => d.value);
            values.forEach(v => {
                expect(v).toBeGreaterThanOrEqual(1);
                expect(v).toBeLessThanOrEqual(6);
            });
        });
    });

    describe('Dice Allocation', () => {
        beforeEach(() => {
            setupLevel(state, 1);
            turnSystem.startTurn();
        });

        test('should allocate dice to slots', () => {
            const success1 = turnSystem.assignDieToSlot('d1', 'footwork');
            const success2 = turnSystem.assignDieToSlot('d2', 'subjugation');
            const success3 = turnSystem.assignDieToSlot('d3', 'goldenBell');

            expect(success1).toBe(true);
            expect(success2).toBe(true);
            expect(success3).toBe(true);

            expect(state.energyDice.some(d => d.assignedTo === 'footwork')).toBe(true);
            expect(state.energyDice.some(d => d.assignedTo === 'subjugation')).toBe(true);
            expect(state.energyDice.some(d => d.assignedTo === 'goldenBell')).toBe(true);
        });

        test('should not allow assigning multiple dice to same slot', () => {
            turnSystem.assignDieToSlot('d1', 'subjugation');
            const success = turnSystem.assignDieToSlot('d2', 'subjugation');

            expect(success).toBe(false);
        });
    });

    describe('Phase Transition', () => {
        beforeEach(() => {
            setupLevel(state, 1, turnSystem);
        });

        test('should transition to adventurer phase with all dice assigned', () => {
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.assignDieToSlot('d2', 'subjugation');
            turnSystem.assignDieToSlot('d3', 'goldenBell');

            const success = turnSystem.beginAdventurerPhase();

            expect(success).toBe(true);
            expect(state.phase).toBe('adventurer');
        });

        test('should not transition without all core dice assigned', () => {
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.assignDieToSlot('d2', 'subjugation');

            const success = turnSystem.beginAdventurerPhase();

            expect(success).toBe(false);
            expect(state.phase).not.toBe('adventurer');
        });
    });

    describe('Movement Cost', () => {
        beforeEach(() => {
            setupLevel(state, 1, turnSystem);
            turnSystem.beginAdventurerPhase();
        });

        test('orthogonal movement should cost 2', () => {
            const cost = turnSystem.getMoveCost(0, 0, 1, 0);
            expect(cost).toBe(2);
        });

        test('diagonal movement should cost 3', () => {
            const cost = turnSystem.getMoveCost(0, 0, 1, 1);
            expect(cost).toBe(3);
        });
    });

    describe('Line of Sight', () => {
        beforeEach(() => {
            setupLevel(state, 1, turnSystem);
            turnSystem.beginAdventurerPhase();
        });

        test('axis-aligned path should have line of sight', () => {
            const hasLos = turnSystem.hasLineOfSight(0, 0, 0, 5);
            expect(hasLos).toBe(true);
        });

        test('diagonal path in open space should have line of sight', () => {
            const hasLos = turnSystem.hasLineOfSight(0, 0, 1, 1);
            expect(hasLos).toBe(true);
        });
    });

    describe('Turn Cycle', () => {
        beforeEach(() => {
            setupLevel(state, 1, turnSystem);
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.assignDieToSlot('d2', 'subjugation');
            turnSystem.assignDieToSlot('d3', 'goldenBell');
            turnSystem.beginAdventurerPhase();
        });

        test('should cycle back to rolling (or game_over if lethal roll) after end turn', () => {
            turnSystem.executeEndTurn();
            expect(['rolling', 'game_over']).toContain(state.phase);
        });
    });
});
