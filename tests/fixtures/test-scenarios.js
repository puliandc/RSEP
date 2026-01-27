/**
 * Test Fixtures: Test Scenarios
 * Pre-defined test scenarios for comprehensive testing
 */

import { createTestGameState } from '../utils/test-helpers.mjs';

export const scenarios = {
    simpleMovement: () => {
        const state = createTestGameState({
            player: {
                x: 0,
                y: 0,
                baseSpeed: 3
            }
        });

        state.grid = { rows: 5, cols: 5 };
        state.walls = [];
        state.monsters = [];
        state.exit = { x: 4, y: 4 };

        return state;
    },

    movementWithWalls: () => {
        const state = createTestGameState({
            player: {
                x: 0,
                y: 0,
                baseSpeed: 3
            }
        });

        state.grid = { rows: 5, cols: 5 };
        state.walls = [
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 2, y: 2 }
        ];
        state.monsters = [];
        state.exit = { x: 4, y: 4 };

        return state;
    },

    combatAtRange: () => {
        const state = createTestGameState({
            player: {
                x: 0,
                y: 0,
                baseSpeed: 2,
                baseAttack: 3,
                baseRange: 2
            }
        });

        state.grid = { rows: 6, cols: 6 };
        state.walls = [];
        state.monsters = [
            { id: 'm1', hp: 3, maxHp: 3, attack: 1, defense: 1, x: 2, y: 0, type: 'slime' },
            { id: 'm2', hp: 2, maxHp: 2, attack: 1, defense: 0, x: 0, y: 2, type: 'bat' }
        ];
        state.exit = { x: 5, y: 5 };

        return state;
    },

    blockedLineOfSight: () => {
        const state = createTestGameState({
            player: {
                x: 0,
                y: 0,
                baseSpeed: 2,
                baseAttack: 2,
                baseRange: 3
            }
        });

        state.grid = { rows: 5, cols: 5 };
        state.walls = [
            { x: 1, y: 1 }
        ];
        state.monsters = [
            { id: 'm1', hp: 3, maxHp: 3, attack: 1, defense: 1, x: 2, y: 2, type: 'slime' }
        ];
        state.exit = { x: 4, y: 4 };

        return state;
    },

    monsterSurround: () => {
        const state = createTestGameState({
            player: {
                x: 2,
                y: 2,
                baseSpeed: 2,
                baseAttack: 2,
                baseDefense: 2
            }
        });

        state.grid = { rows: 5, cols: 5 };
        state.walls = [];
        state.monsters = [
            { id: 'm1', hp: 2, maxHp: 2, attack: 1, defense: 0, x: 1, y: 2, type: 'bat' },
            { id: 'm2', hp: 2, maxHp: 2, attack: 1, defense: 0, x: 2, y: 1, type: 'bat' },
            { id: 'm3', hp: 2, maxHp: 2, attack: 1, defense: 0, x: 3, y: 2, type: 'bat' },
            { id: 'm4', hp: 2, maxHp: 2, attack: 1, defense: 0, x: 2, y: 3, type: 'bat' }
        ];
        state.exit = { x: 4, y: 4 };

        return state;
    },

    exitReachable: () => {
        const state = createTestGameState({
            player: {
                x: 0,
                y: 0,
                baseSpeed: 4
            }
        });

        state.grid = { rows: 4, cols: 4 };
        state.walls = [];
        state.monsters = [];
        state.exit = { x: 3, y: 3 };

        return state;
    },

    exitBlocked: () => {
        const state = createTestGameState({
            player: {
                x: 0,
                y: 0,
                baseSpeed: 4
            }
        });

        state.grid = { rows: 4, cols: 4 };
        state.walls = [];
        state.monsters = [
            { id: 'm1', hp: 3, maxHp: 3, attack: 1, defense: 1, x: 2, y: 3, type: 'slime' },
            { id: 'm2', hp: 2, maxHp: 2, attack: 1, defense: 0, x: 3, y: 2, type: 'bat' }
        ];
        state.exit = { x: 3, y: 3 };

        return state;
    },

    paladinSavedDie: () => {
        const state = createTestGameState({
            player: {
                x: 0,
                y: 0,
                baseSpeed: 2,
                baseAttack: 2,
                baseDefense: 2,
                class: 'paladin'
            }
        });

        state.savedDie = { id: 'saved', value: 6 };
        state.grid = { rows: 5, cols: 5 };
        state.walls = [];
        state.monsters = [];
        state.exit = { x: 4, y: 4 };

        return state;
    },

    barbarianNearDeathReroll: () => {
        const state = createTestGameState({
            player: {
                hp: 1,
                maxHp: 6,
                x: 0,
                y: 0,
                baseSpeed: 2,
                baseAttack: 3,
                baseDefense: 1,
                class: 'barbarian'
            }
        });

        state.energyDice = [
            { id: 'd1', value: 1, assignedTo: 'footwork' },
            { id: 'd2', value: 1, assignedTo: 'subjugation' },
            { id: 'd3', value: 1, assignedTo: 'goldenBell' }
        ];
        state.grid = { rows: 5, cols: 5 };
        state.walls = [];
        state.monsters = [];
        state.exit = { x: 4, y: 4 };

        return state;
    },

    rangerExtendedRange: () => {
        const state = createTestGameState({
            player: {
                x: 0,
                y: 0,
                baseSpeed: 2,
                baseAttack: 2,
                baseDefense: 1,
                baseRange: 2,
                class: 'ranger'
            }
        });

        state.grid = { rows: 6, cols: 6 };
        state.walls = [];
        state.monsters = [
            { id: 'm1', hp: 3, maxHp: 3, attack: 1, defense: 1, x: 2, y: 0, type: 'slime' },
            { id: 'm2', hp: 2, maxHp: 2, attack: 1, defense: 0, x: 0, y: 2, type: 'bat' }
        ];
        state.exit = { x: 5, y: 5 };

        return state;
    }
};
