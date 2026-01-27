/**
 * Integration Tests: Turn Flow and Dice Logic
 * Implements TC01-TC07 from test-plan.md
 */

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { MockRNG } from '../mocks/MockRNG.js';
import {
    createTestTurnSystem,
    setEnergyDice,
    clearDiceAssignments
} from '../utils/test-helpers.mjs';

describe('Turn Management and Dice Logic (TC01-TC07)', () => {
    let state;
    let turnSystem;

    beforeEach(() => {
        const testSetup = createTestTurnSystem();
        state = testSetup.state;
        turnSystem = testSetup.turnSystem;

        state.player.baseSpeed = 3;
        state.player.baseAttack = 3;
        state.player.baseDefense = 3;
        state.player.baseRange = 1;
    });

    afterEach(() => {
        state = null;
        turnSystem = null;
        vi.restoreAllMocks();
    });

    describe('TC01: Turn Start Reset', () => {
        test('should reset phase to rolling', () => {
            state.phase = 'adventurer';
            state.turn.footworkRemaining = 5;
            state.turn.subjugationRemaining = 5;
            state.dice.speed = 4;
            state.dice.attack = 5;
            state.dice.defense = 3;

            turnSystem.startTurn();

            expect(state.phase).toBe('rolling');
        });

        test('should reset footworkRemaining to baseSpeed', () => {
            state.turn.footworkRemaining = 5;

            turnSystem.startTurn();

            expect(state.turn.footworkRemaining).toBe(state.player.baseSpeed);
        });

        test('should reset subjugationRemaining to baseAttack', () => {
            state.turn.subjugationRemaining = 5;

            turnSystem.startTurn();

            expect(state.turn.subjugationRemaining).toBe(state.player.baseAttack);
        });

        test('should reset goldenBellTotal to baseDefense', () => {
            state.turn.goldenBellTotal = 5;

            turnSystem.startTurn();

            expect(state.turn.goldenBellTotal).toBe(state.player.baseDefense);
        });

        test('should reset range to baseRange', () => {
            state.turn.range = 3;

            turnSystem.startTurn();

            expect(state.turn.range).toBe(state.player.baseRange);
        });

        test('should reset all dice values to 0', () => {
            state.dice.speed = 4;
            state.dice.attack = 5;
            state.dice.defense = 3;

            turnSystem.startTurn();

            expect(state.dice.speed).toBe(0);
            expect(state.dice.attack).toBe(0);
            expect(state.dice.defense).toBe(0);
        });

        test('should set rollEndTime', () => {
            const beforeStart = Date.now();

            turnSystem.startTurn();

            expect(state.rollEndTime).toBeGreaterThan(beforeStart);
            expect(state.rollEndTime).toBeGreaterThanOrEqual(beforeStart + 600);
            expect(state.rollEndTime).toBeLessThan(beforeStart + 700);
        });

        test('should clear selectedTile', () => {
            state.selectedTile = { x: 2, y: 2 };

            turnSystem.startTurn();

            expect(state.selectedTile).toBeNull();
        });
    });

    describe('TC02: Energy Dice Roll - Normal', () => {
        test('should generate exactly 3 energy dice', () => {
            turnSystem.startTurn();

            expect(state.energyDice).toHaveLength(3);
        });

        test('should assign correct IDs to dice', () => {
            turnSystem.startTurn();

            const ids = state.energyDice.map(d => d.id);
            expect(ids).toContain('d1');
            expect(ids).toContain('d2');
            expect(ids).toContain('d3');
        });

        test('all dice values should be between 1 and 6', () => {
            turnSystem.startTurn();

            state.energyDice.forEach(die => {
                expect(die.value).toBeGreaterThanOrEqual(1);
                expect(die.value).toBeLessThanOrEqual(6);
            });
        });

        test('should start with all dice unassigned', () => {
            turnSystem.startTurn();

            state.energyDice.forEach(die => {
                expect(die.assignedTo).toBeNull();
            });
        });

        test('should not apply saved die when savedDie is null', () => {
            state.savedDie = null;

            turnSystem.startTurn();

            state.energyDice.forEach(die => {
                expect(die.isSaved).toBeUndefined();
            });
        });
    });

    describe('TC03: Energy Dice Roll - Saved Die', () => {
        test('should apply saved die to first die position', () => {
            state.savedDie = { id: 'saved', value: 5 };

            turnSystem.startTurn();

            expect(state.energyDice[0].value).toBe(5);
            expect(state.energyDice[0].isSaved).toBe(true);
        });

        test('should clear savedDie after applying', () => {
            state.savedDie = { id: 'saved', value: 6 };

            turnSystem.startTurn();

            expect(state.savedDie).toBeNull();
        });

        test('should roll 2 additional dice when saved die exists', () => {
            state.savedDie = { id: 'saved', value: 5 };

            turnSystem.startTurn();

            const newDice = state.energyDice.slice(1);
            newDice.forEach(die => {
                expect(die.value).toBeGreaterThanOrEqual(1);
                expect(die.value).toBeLessThanOrEqual(6);
                expect(die.isSaved).toBeUndefined();
            });
        });

        test('should generate exactly 3 dice total with saved die', () => {
            state.savedDie = { id: 'saved', value: 5 };

            turnSystem.startTurn();

            expect(state.energyDice).toHaveLength(3);
        });
    });

    describe('TC04: Dice Allocation - Success', () => {
        beforeEach(() => {
            turnSystem.startTurn();
            setEnergyDice(state, [4, 5, 3]);
        });

        test('should allocate die to footwork slot', () => {
            const success = turnSystem.assignDieToSlot('d1', 'footwork');

            expect(success).toBe(true);
            expect(state.energyDice.find(d => d.id === 'd1').assignedTo).toBe('footwork');
            expect(state.turn.footworkTotal).toBe(state.player.baseSpeed + 4);
        });

        test('should allocate die to subjugation slot', () => {
            const success = turnSystem.assignDieToSlot('d2', 'subjugation');

            expect(success).toBe(true);
            expect(state.energyDice.find(d => d.id === 'd2').assignedTo).toBe('subjugation');
            expect(state.turn.subjugationTotal).toBe(state.player.baseAttack + 5);
        });

        test('should allocate die to goldenBell slot', () => {
            const success = turnSystem.assignDieToSlot('d3', 'goldenBell');

            expect(success).toBe(true);
            expect(state.energyDice.find(d => d.id === 'd3').assignedTo).toBe('goldenBell');
            expect(state.turn.goldenBellTotal).toBe(state.player.baseDefense + 3);
        });

        test('should correctly add die value to footworkTotal', () => {
            const initialTotal = state.turn.footworkTotal;
            const dieValue = 4;

            turnSystem.assignDieToSlot('d1', 'footwork');

            expect(state.turn.footworkTotal).toBe(initialTotal + dieValue);
        });

        test('should correctly add die value to subjugationTotal', () => {
            const initialTotal = state.turn.subjugationTotal;
            const dieValue = 5;

            turnSystem.assignDieToSlot('d2', 'subjugation');

            expect(state.turn.subjugationTotal).toBe(initialTotal + dieValue);
        });

        test('should correctly add die value to goldenBellTotal', () => {
            const initialTotal = state.turn.goldenBellTotal;
            const dieValue = 3;

            turnSystem.assignDieToSlot('d3', 'goldenBell');

            expect(state.turn.goldenBellTotal).toBe(initialTotal + dieValue);
        });
    });

    describe('TC05: Dice Allocation - Slot Conflict', () => {
        beforeEach(() => {
            turnSystem.startTurn();
            setEnergyDice(state, [4, 5, 3]);
        });

        test('should not allow second die in same slot', () => {
            turnSystem.assignDieToSlot('d1', 'subjugation');
            const success = turnSystem.assignDieToSlot('d2', 'subjugation');

            expect(success).toBe(false);
        });

        test('should not increment subjugationTotal on conflict', () => {
            const initialTotal = state.turn.subjugationTotal;

            turnSystem.assignDieToSlot('d1', 'subjugation');
            turnSystem.assignDieToSlot('d2', 'subjugation');

            expect(state.turn.subjugationTotal).toBe(initialTotal + 4);
        });

        test('should not change assignedTo on conflicting die', () => {
            turnSystem.assignDieToSlot('d1', 'subjugation');
            turnSystem.assignDieToSlot('d2', 'subjugation');

            expect(state.energyDice.find(d => d.id === 'd2').assignedTo).toBeNull();
        });

        test('should allow assigning to different slot', () => {
            turnSystem.assignDieToSlot('d1', 'footwork');
            const success = turnSystem.assignDieToSlot('d2', 'subjugation');

            expect(success).toBe(true);
            expect(state.energyDice.find(d => d.id === 'd2').assignedTo).toBe('subjugation');
        });
    });

    describe('TC06: Clear Dice Assignment', () => {
        beforeEach(() => {
            setEnergyDice(state, [4, 5, 3]);
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.assignDieToSlot('d2', 'subjugation');
            turnSystem.assignDieToSlot('d3', 'goldenBell');
        });

        test('should clear die assignment', () => {
            turnSystem.clearDieAssignment('d1');

            expect(state.energyDice.find(d => d.id === 'd1').assignedTo).toBeNull();
        });

        test('should restore footworkTotal to base value', () => {
            turnSystem.clearDieAssignment('d1');

            expect(state.turn.footworkTotal).toBe(state.player.baseSpeed);
        });

        test('should restore subjugationTotal to base value', () => {
            turnSystem.clearDieAssignment('d2');

            expect(state.turn.subjugationTotal).toBe(state.player.baseAttack);
        });

        test('should restore goldenBellTotal to base value', () => {
            turnSystem.clearDieAssignment('d3');

            expect(state.turn.goldenBellTotal).toBe(state.player.baseDefense);
        });

        test('should clear all assignments when called on assigned dice', () => {
            clearDiceAssignments(state);

            state.energyDice.forEach(die => {
                expect(die.assignedTo).toBeNull();
            });
        });
    });

    describe('TC07: Phase Transition Validation', () => {
        beforeEach(() => {
            setEnergyDice(state, [4, 5, 3]);
        });

        test('should require all core slots to be assigned', () => {
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.assignDieToSlot('d2', 'subjugation');

            const success = turnSystem.beginAdventurerPhase();

            expect(success).toBe(false);
            expect(state.phase).not.toBe('adventurer');
        });

        test('should transition to adventurer phase with all core dice assigned', () => {
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.assignDieToSlot('d2', 'subjugation');
            turnSystem.assignDieToSlot('d3', 'goldenBell');

            const success = turnSystem.beginAdventurerPhase();

            expect(success).toBe(true);
            expect(state.phase).toBe('adventurer');
        });

        test('should not transition phase when only 2 dice assigned', () => {
            const originalPhase = state.phase;
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.assignDieToSlot('d2', 'subjugation');

            turnSystem.beginAdventurerPhase();

            expect(state.phase).toBe(originalPhase);
        });

        test('should not transition phase when only 1 die assigned', () => {
            const originalPhase = state.phase;
            turnSystem.assignDieToSlot('d1', 'footwork');

            turnSystem.beginAdventurerPhase();

            expect(state.phase).toBe(originalPhase);
        });

        test('should not transition phase when no dice assigned', () => {
            const originalPhase = state.phase;

            turnSystem.beginAdventurerPhase();

            expect(state.phase).toBe(originalPhase);
        });
    });
});
