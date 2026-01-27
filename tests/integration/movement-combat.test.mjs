/**
 * Integration Tests: Movement and Combat
 * Implements TC08-TC13 from test-plan.md
 */

import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import {
    createTestTurnSystem,
    setupLevel,
    setEnergyDice,
    addMonster,
    addWall
} from '../utils/test-helpers.mjs';

describe('Movement and Combat (TC08-TC13)', () => {
    let state;
    let turnSystem;

    beforeEach(() => {
        const testSetup = createTestTurnSystem();
        state = testSetup.state;
        turnSystem = testSetup.turnSystem;

        state.player.baseSpeed = 3;
        state.player.baseAttack = 3;
        state.player.baseDefense = 2;
        state.player.baseRange = 1;
        state.player.x = 0;
        state.player.y = 0;
    });

    afterEach(() => {
        state = null;
        turnSystem = null;
    });

    describe('TC08: Move Cost Calculation', () => {
        beforeEach(() => {
            setEnergyDice(state, [4, 5, 3]);
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.assignDieToSlot('d2', 'subjugation');
            turnSystem.assignDieToSlot('d3', 'goldenBell');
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

        test('same tile should cost 0', () => {
            const cost = turnSystem.getMoveCost(0, 0, 0, 0);

            expect(cost).toBe(0);
        });

        test('non-adjacent movement should cost Infinity', () => {
            const cost = turnSystem.getMoveCost(0, 0, 3, 0);

            expect(cost).toBe(Infinity);
        });
    });

    describe('TC09: Blocked by Wall', () => {
        beforeEach(() => {
            state.grid = { rows: 5, cols: 5 };
            addWall(state, 1, 1);
        });

        test('wall should block movement', () => {
            const isBlocked = turnSystem.isBlocked(1, 1);

            expect(isBlocked).toBe(true);
        });

        test('non-wall tile should not be blocked', () => {
            const isBlocked = turnSystem.isBlocked(2, 2);

            expect(isBlocked).toBe(false);
        });

        test('should check wall in walls array', () => {
            addWall(state, 3, 3);

            const isBlocked1 = turnSystem.isBlocked(1, 1);
            const isBlocked2 = turnSystem.isBlocked(3, 3);
            const isBlocked3 = turnSystem.isBlocked(2, 2);

            expect(isBlocked1).toBe(true);
            expect(isBlocked2).toBe(true);
            expect(isBlocked3).toBe(false);
        });
    });

    describe('TC10: Blocked by Monster', () => {
        beforeEach(() => {
            state.grid = { rows: 5, cols: 5 };
            addMonster(state, { x: 2, y: 2, hp: 3 });
        });

        test('alive monster should block movement', () => {
            const isBlocked = turnSystem.isBlocked(2, 2);

            expect(isBlocked).toBe(true);
        });

        test('dead monster should not block movement', () => {
            const monster = addMonster(state, { x: 3, y: 3, hp: 0 });

            const isBlocked = turnSystem.isBlocked(3, 3);

            expect(isBlocked).toBe(false);
        });

        test('empty tile should not be blocked', () => {
            const isBlocked = turnSystem.isBlocked(1, 1);

            expect(isBlocked).toBe(false);
        });

        test('monster with positive HP should block', () => {
            addMonster(state, { x: 4, y: 4, hp: 1 });

            const isBlocked = turnSystem.isBlocked(4, 4);

            expect(isBlocked).toBe(true);
        });
    });

    describe('TC11: Attack Success', () => {
        beforeEach(() => {
            state.grid = { rows: 5, cols: 5 };
            addMonster(state, { x: 1, y: 0, hp: 3, defense: 1 });
            setEnergyDice(state, [4, 5, 3]);
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.assignDieToSlot('d2', 'subjugation');
            turnSystem.assignDieToSlot('d3', 'goldenBell');
            turnSystem.beginAdventurerPhase();
        });

        test('should deal 1 damage to monster', () => {
            const initialHp = state.monsters[0].hp;

            turnSystem.attackMonster(state.monsters[0].id);

            expect(state.monsters[0].hp).toBe(initialHp - 1);
        });

        test('should reduce subjugationRemaining by monster defense cost', () => {
            const initialRemaining = state.turn.subjugationRemaining;
            const defense = state.monsters[0].defense;

            turnSystem.attackMonster(state.monsters[0].id);

            expect(state.turn.subjugationRemaining).toBe(initialRemaining - defense);
        });

        test('should attack correctly when monster is at range 1', () => {
            const initialHp = state.monsters[0].hp;

            turnSystem.attackMonster(state.monsters[0].id);

            expect(state.monsters[0].hp).toBe(initialHp - 1);
        });

        test('should kill monster when HP reaches 0', () => {
            const monster = state.monsters[0];
            monster.hp = 1;

            turnSystem.attackMonster(monster.id);

            expect(monster.hp).toBe(0);
        });

        test('should not kill monster when HP is above 1', () => {
            const monster = state.monsters[0];
            const initialHp = monster.hp;

            turnSystem.attackMonster(monster.id);

            expect(monster.hp).toBe(initialHp - 1);
            expect(monster.hp).toBeGreaterThan(0);
        });
    });

    describe('TC12: Attack Out of Range', () => {
        beforeEach(() => {
            state.grid = { rows: 5, cols: 5 };
            addMonster(state, { x: 3, y: 0, hp: 3, defense: 1 });
            setEnergyDice(state, [4, 5, 3]);
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.assignDieToSlot('d2', 'subjugation');
            turnSystem.assignDieToSlot('d3', 'goldenBell');
            turnSystem.beginAdventurerPhase();
        });

        test('should not attack when target out of range', () => {
            const monster = state.monsters[0];
            const initialHp = monster.hp;

            const success = turnSystem.attackMonster(monster);

            expect(success).toBe(false);
            expect(monster.hp).toBe(initialHp);
        });

        test('should return false for out of range attack', () => {
            const monster = state.monsters[0];

            const success = turnSystem.attackMonster(monster);

            expect(success).toBe(false);
        });

        test('should not reduce subjugationRemaining on out of range', () => {
            const monster = state.monsters[0];
            const initialRemaining = state.turn.subjugationRemaining;

            turnSystem.attackMonster(monster);

            expect(state.turn.subjugationRemaining).toBe(initialRemaining);
        });
    });

    describe('TC13: Line of Sight', () => {
        beforeEach(() => {
            state.grid = { rows: 6, cols: 6 };
            setEnergyDice(state, [4, 5, 3]);
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.assignDieToSlot('d2', 'subjugation');
            turnSystem.assignDieToSlot('d3', 'goldenBell');
            turnSystem.beginAdventurerPhase();
        });

        test('should have LOS on axis-aligned path with no obstacles', () => {
            const hasLos = turnSystem.hasLineOfSight(0, 0, 0, 5);

            expect(hasLos).toBe(true);
        });

        test('should have LOS on diagonal path in open space', () => {
            const hasLos = turnSystem.hasLineOfSight(0, 0, 1, 1);

            expect(hasLos).toBe(true);
        });

        test('should be blocked by wall', () => {
            addWall(state, 1, 1);

            const hasLos = turnSystem.hasLineOfSight(0, 0, 2, 2);

            expect(hasLos).toBe(false);
        });

        test('should not be blocked by monster in line of sight', () => {
            addMonster(state, { x: 1, y: 1, hp: 3 });

            const hasLos = turnSystem.hasLineOfSight(0, 0, 2, 2);

            expect(hasLos).toBe(true);
        });

        test('should not be blocked if obstacle is not on path', () => {
            addWall(state, 2, 0);

            const hasLos = turnSystem.hasLineOfSight(0, 0, 0, 5);

            expect(hasLos).toBe(true);
        });
    });
});
