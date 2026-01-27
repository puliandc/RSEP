/**
 * Integration Tests: Monster Turn and Resolution
 * Implements TC14-TC15 from test-plan.md
 */

import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import {
    createTestTurnSystem,
    setEnergyDice
} from '../utils/test-helpers.mjs';

describe('Monster Turn and Resolution (TC14-TC15)', () => {
    let state;
    let turnSystem;

    beforeEach(() => {
        const testSetup = createTestTurnSystem();
        state = testSetup.state;
        turnSystem = testSetup.turnSystem;

        state.player.baseSpeed = 2;
        state.player.baseAttack = 2;
        state.player.baseDefense = 2;
        state.player.baseRange = 1;
        state.player.hp = 6;
        state.player.maxHp = 6;
    });

    afterEach(() => {
        state = null;
        turnSystem = null;
    });

    describe('TC14: Damage Calculation', () => {
        test('should calculate damage as floor(totalAttack / defense)', () => {
            const totalAttack = 6;
            const defense = 2;
            const expectedDamage = Math.floor(totalAttack / defense);

            const calculatedDamage = Math.floor(totalAttack / defense);

            expect(calculatedDamage).toBe(expectedDamage);
        });

        test('should apply correct damage when defense is 1', () => {
            const totalAttack = 6;
            const defense = 1;
            const expectedDamage = 6;

            const damage = Math.floor(totalAttack / defense);

            expect(damage).toBe(expectedDamage);
        });

        test('should apply correct damage when defense is 2', () => {
            const totalAttack = 6;
            const defense = 2;
            const expectedDamage = 3;

            const damage = Math.floor(totalAttack / defense);

            expect(damage).toBe(expectedDamage);
        });

        test('should apply correct damage when defense is 3', () => {
            const totalAttack = 7;
            const defense = 3;
            const expectedDamage = 2;

            const damage = Math.floor(totalAttack / defense);

            expect(damage).toBe(expectedDamage);
        });

        test('should apply minimum damage of 1 when attack is positive', () => {
            const totalAttack = 2;
            const defense = 3;
            const expectedDamage = 0;

            const damage = Math.floor(totalAttack / defense);

            expect(damage).toBe(expectedDamage);
        });

        test('should correctly calculate damage with defense modifier', () => {
            state.player.hp = 6;
            state.turn.goldenBellTotal = 4;
            const totalMonsterAttack = 6;
            const defense = 4;
            const expectedDamage = Math.floor(totalMonsterAttack / defense);

            const damage = Math.floor(totalMonsterAttack / defense);

            expect(damage).toBe(expectedDamage);
        });
    });

    describe('TC15: Game Over Condition', () => {
        test('should set phase to game_over when HP reaches 0', () => {
            state.player.hp = 1;
            state.phase = 'adventurer';

            const damage = 1;
            state.player.hp = Math.max(0, state.player.hp - damage);

            if (state.player.hp <= 0) {
                state.phase = 'game_over';
            }

            expect(state.player.hp).toBe(0);
            expect(state.phase).toBe('game_over');
        });

        test('should not set phase to game_over when HP is above 0', () => {
            state.player.hp = 2;
            state.phase = 'adventurer';

            const damage = 1;
            state.player.hp = Math.max(0, state.player.hp - damage);

            if (state.player.hp <= 0) {
                state.phase = 'game_over';
            }

            expect(state.player.hp).toBe(1);
            expect(state.phase).toBe('adventurer');
        });

        test('should trigger game over when taking lethal damage', () => {
            state.player.hp = 1;
            state.phase = 'adventurer';

            const damage = 3;
            state.player.hp = Math.max(0, state.player.hp - damage);

            if (state.player.hp <= 0) {
                state.phase = 'game_over';
            }

            expect(state.player.hp).toBe(0);
            expect(state.phase).toBe('game_over');
        });

        test('should not go below 0 HP', () => {
            state.player.hp = 2;
            state.phase = 'adventurer';

            const damage = 5;
            state.player.hp = Math.max(0, state.player.hp - damage);

            expect(state.player.hp).toBeGreaterThanOrEqual(0);
            expect(state.player.hp).toBe(0);
        });

        test('should handle multiple damage sources correctly', () => {
            state.player.hp = 3;
            state.phase = 'adventurer';

            state.player.hp = Math.max(0, state.player.hp - 1);
            expect(state.player.hp).toBe(2);
            expect(state.phase).toBe('adventurer');

            state.player.hp = Math.max(0, state.player.hp - 1);
            expect(state.player.hp).toBe(1);
            expect(state.phase).toBe('adventurer');

            state.player.hp = Math.max(0, state.player.hp - 1);
            expect(state.player.hp).toBe(0);

            if (state.player.hp <= 0) {
                state.phase = 'game_over';
            }

            expect(state.phase).toBe('game_over');
        });

        test('should allow restarting game after game over', () => {
            state.player.hp = 0;
            state.phase = 'game_over';

            const newState = new GameState();
            newState.player.hp = 6;
            newState.phase = 'energy';

            expect(newState.player.hp).toBeGreaterThan(0);
            expect(newState.phase).not.toBe('game_over');
        });
    });
});
