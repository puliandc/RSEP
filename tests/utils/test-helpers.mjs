/**
 * Test Helpers Library
 * Common utility functions for testing the game
 */

import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { MockRNG } from '../mocks/MockRNG.js';

/**
 * Creates a fresh test game state
 * @param {Object} overrides - Override default state values
 * @returns {GameState} A new GameState instance
 */
export function createTestGameState(overrides = {}) {
    const state = new GameState();

    // Apply overrides
    return {
        ...state,
        ...overrides,
        player: {
            ...state.player,
            ...(overrides.player || {})
        },
        turn: {
            ...state.turn,
            ...(overrides.turn || {})
        },
        ui: {
            ...state.ui,
            ...(overrides.ui || {})
        }
    };
}

/**
 * Creates a test TurnSystem instance
 * @param {GameState} gameState - The game state to use (optional, creates fresh if not provided)
 * @param {Object} eventBus - Optional event bus
 * @returns {Object} Object containing state and turnSystem
 */
export function createTestTurnSystem(gameState = null, eventBus = null) {
    const state = gameState || createTestGameState();
    const turnSystem = new TurnSystem(state, eventBus);
    return { state, turnSystem };
}

/**
 * Sets up a level on the game state
 * @param {GameState} state - The game state
 * @param {number} levelIndex - Level index (1-based)
 * @param {TurnSystem} turnSystem - Optional turn system for initial turn setup
 * @returns {GameState} The updated state
 */
export function setupLevel(state, levelIndex, turnSystem = null) {
    const level = LevelData[levelIndex - 1];
    if (!level) {
        throw new Error(`Level ${levelIndex} not found in LevelData`);
    }

    state.grid = level.gridSize;
    state.player.x = level.playerStart.x;
    state.player.y = level.playerStart.y;
    state.monsters = level.monsters.map(m => ({ ...m }));
    state.walls = level.walls || [];
    state.exit = level.exit || { x: -1, y: -1 };

    // Optionally start the first turn
    if (turnSystem) {
        turnSystem.startTurn();
        // Skip rolling phase for tests
        state.phase = 'energy';
        state.rollEndTime = Date.now() - 1000;
        turnSystem.update();
    }

    return state;
}

/**
 * Creates a mock energy dice set
 * @param {Array<number>} values - Array of 3 dice values (1-6)
 * @returns {Array} Mock energy dice
 */
export function createMockEnergyDice(values = [3, 3, 3]) {
    if (values.length !== 3) {
        throw new Error('Energy dice must have exactly 3 values');
    }

    return [
        { id: 'd1', value: values[0], assignedTo: null },
        { id: 'd2', value: values[1], assignedTo: null },
        { id: 'd3', value: values[2], assignedTo: null }
    ];
}

/**
 * Sets energy dice on game state
 * @param {GameState} state - The game state
 * @param {Array<number>} values - Dice values
 */
export function setEnergyDice(state, values = [3, 3, 3]) {
    state.energyDice = createMockEnergyDice(values);
}

/**
 * Creates a mock monster
 * @param {Object} config - Monster configuration
 * @returns {Object} Mock monster
 */
export function createMockMonster(config = {}) {
    return {
        id: `monster-${Date.now()}`,
        hp: 3,
        maxHp: 3,
        attack: 1,
        defense: 1,
        x: 2,
        y: 2,
        type: 'slime',
        ...config
    };
}

/**
 * Adds a monster to the game state
 * @param {GameState} state - The game state
 * @param {Object} monsterConfig - Monster configuration
 * @returns {Object} The created monster
 */
export function addMonster(state, monsterConfig = {}) {
    const monster = createMockMonster(monsterConfig);
    state.monsters.push(monster);
    return monster;
}

/**
 * Adds a wall to the game state
 * @param {GameState} state - The game state
 * @param {number} x - Wall X position
 * @param {number} y - Wall Y position
 */
export function addWall(state, x, y) {
    if (!state.walls.some(w => w.x === x && w.y === y)) {
        state.walls.push({ x, y });
    }
}

/**
 * Clears all dice assignments
 * @param {GameState} state - The game state
 */
export function clearDiceAssignments(state) {
    state.energyDice.forEach(die => {
        die.assignedTo = null;
    });
    state.turn.footworkTotal = state.player.baseSpeed;
    state.turn.subjugationTotal = state.player.baseAttack;
    state.turn.goldenBellTotal = state.player.baseDefense;
    state.turn.range = state.player.baseRange;
}

/**
 * Waits for rolling phase to complete
 * @param {TurnSystem} turnSystem - The turn system
 * @param {GameState} state - The game state
 * @returns {Promise<void>}
 */
export async function waitForRollingComplete(turnSystem, state) {
    if (state.phase === 'rolling') {
        await new Promise(resolve => setTimeout(resolve, 700));
        turnSystem.update();
    }
}

/**
 * Advances the game to adventurer phase
 * @param {TurnSystem} turnSystem - The turn system
 * @param {GameState} state - The game state
 * @returns {boolean} Success status
 */
export function beginAdventurerPhase(turnSystem, state) {
    // Ensure all core dice are assigned
    const footworkDie = state.energyDice.find(d => d.assignedTo === 'footwork');
    const subjugationDie = state.energyDice.find(d => d.assignedTo === 'subjugation');
    const goldenBellDie = state.energyDice.find(d => d.assignedTo === 'goldenBell');

    if (!footworkDie || !subjugationDie || !goldenBellDie) {
        // Assign default dice if not assigned
        if (!footworkDie) turnSystem.assignDieToSlot('d1', 'footwork');
        if (!subjugationDie) turnSystem.assignDieToSlot('d2', 'subjugation');
        if (!goldenBellDie) turnSystem.assignDieToSlot('d3', 'goldenBell');
    }

    return turnSystem.beginAdventurerPhase();
}

/**
 * Creates a test event bus for testing
 * @returns {Object} Mock event bus with spy methods
 */
export function createMockEventBus() {
    const events = [];
    const handlers = {};

    return {
        emit(event, data) {
            events.push({ event, data });
            if (handlers[event]) {
                handlers[event].forEach(handler => {
                    handler(data);
                });
            }
        },

        on(event, handler) {
            if (!handlers[event]) {
                handlers[event] = [];
            }
            handlers[event].push(handler);
        },

        off(event, handler) {
            if (handlers[event]) {
                handlers[event] = handlers[event].filter(h => h !== handler);
            }
        },

        getEvents(eventFilter = null) {
            if (eventFilter) {
                return events.filter(e => e.event === eventFilter);
            }
            return [...events];
        },

        clear() {
            events.length = 0;
        }
    };
}

/**
 * Asserts that game state matches expected values
 * @param {GameState} actual - Actual game state
 * @param {Object} expected - Expected values
 * @throws {Error} If values don't match
 */
export function assertGameState(actual, expected) {
    const errors = [];

    if (expected.player) {
        Object.entries(expected.player).forEach(([key, value]) => {
            if (actual.player[key] !== value) {
                errors.push(`player.${key}: expected ${value}, got ${actual.player[key]}`);
            }
        });
    }

    if (expected.turn) {
        Object.entries(expected.turn).forEach(([key, value]) => {
            if (actual.turn[key] !== value) {
                errors.push(`turn.${key}: expected ${value}, got ${actual.turn[key]}`);
            }
        });
    }

    if (expected.phase && actual.phase !== expected.phase) {
        errors.push(`phase: expected ${expected.phase}, got ${actual.phase}`);
    }

    if (expected.monsters !== undefined) {
        const actualCount = actual.monsters.length;
        const expectedCount = expected.monsters;
        if (actualCount !== expectedCount) {
            errors.push(`monsters.length: expected ${expectedCount}, got ${actualCount}`);
        }
    }

    if (errors.length > 0) {
        throw new Error(`GameState assertion failed:\n  ${errors.join('\n  ')}`);
    }
}

/**
 * Calculates Manhattan distance between two points
 * @param {number} x1 - Point 1 X
 * @param {number} y1 - Point 1 Y
 * @param {number} x2 - Point 2 X
 * @param {number} y2 - Point 2 Y
 * @returns {number} Manhattan distance
 */
export function manhattanDistance(x1, y1, x2, y2) {
    return Math.abs(x2 - x1) + Math.abs(y2 - y1);
}

/**
 * Calculates Chebyshev distance between two points (for diagonal movement)
 * @param {number} x1 - Point 1 X
 * @param {number} y1 - Point 1 Y
 * @param {number} x2 - Point 2 X
 * @param {number} y2 - Point 2 Y
 * @returns {number} Chebyshev distance
 */
export function chebyshevDistance(x1, y1, x2, y2) {
    return Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
}

/**
 * Creates a spy function to track calls
 * @returns {Object} Spy object
 */
export function createSpy() {
    const calls = [];

    const fn = (...args) => {
        calls.push(args);
        return fn.returnValue;
    };

    fn.calls = calls;
    fn.callCount = () => calls.length;
    fn.calledWith = (...args) => {
        return calls.some(call =>
            call.length === args.length &&
            call.every((arg, i) => arg === args[i])
        );
    };
    fn.returnValue = undefined;
    fn.returns = (value) => { fn.returnValue = value; };
    fn.reset = () => { calls.length = 0; };

    return fn;
}
