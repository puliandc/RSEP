/**
 * Test Fixtures: Game States
 * Pre-defined game states for testing different scenarios
 */

import { GameState } from '../../js/GameState.js';

/**
 * Empty game state - minimal configuration
 */
export const emptyState = new GameState();

/**
 * Mid-game state - player with some progress
 */
export const midGameState = () => {
    const state = new GameState();

    state.player = {
        hp: 5,
        maxHp: 6,
        x: 2,
        y: 2,
        baseSpeed: 2,
        baseAttack: 2,
        baseDefense: 2,
        baseRange: 1,
        class: 'paladin'
    };

    state.levelIndex = 3;
    state.grid = { rows: 8, cols: 8 };

    state.walls = [
        { x: 1, y: 1 },
        { x: 1, y: 3 },
        { x: 3, y: 1 }
    ];

    state.exit = { x: 7, y: 7 };

    return state;
};

/**
 * Near-death state - player with 1 HP
 */
export const nearDeathState = () => {
    const state = new GameState();

    state.player = {
        hp: 1,
        maxHp: 6,
        x: 1,
        y: 1,
        baseSpeed: 2,
        baseAttack: 2,
        baseDefense: 1,
        baseRange: 1,
        class: 'barbarian'
    };

    state.levelIndex = 2;
    state.grid = { rows: 6, cols: 6 };
    state.walls = [];
    state.exit = { x: 5, y: 5 };

    return state;
};

/**
 * Full power state - max HP, good stats
 */
export const fullPowerState = () => {
    const state = new GameState();

    state.player = {
        hp: 6,
        maxHp: 6,
        x: 0,
        y: 0,
        baseSpeed: 3,
        baseAttack: 3,
        baseDefense: 2,
        baseRange: 2,
        class: 'ranger'
    };

    state.levelIndex = 1;
    state.grid = { rows: 6, cols: 6 };
    state.walls = [];
    state.exit = { x: 5, y: 5 };

    return state;
};

/**
 * Game over state - player HP is 0
 */
export const gameOverState = () => {
    const state = new GameState();

    state.player = {
        hp: 0,
        maxHp: 6,
        x: 2,
        y: 2,
        baseSpeed: 2,
        baseAttack: 2,
        baseDefense: 1,
        baseRange: 1,
        class: 'wizard'
    };

    state.phase = 'game_over';

    return state;
};

/**
 * State with saved die (for Paladin skill testing)
 */
export const savedDieState = () => {
    const state = new GameState();

    state.player = {
        hp: 4,
        maxHp: 6,
        x: 1,
        y: 1,
        baseSpeed: 2,
        baseAttack: 2,
        baseDefense: 2,
        baseRange: 1,
        class: 'paladin'
    };

    state.savedDie = { id: 'saved', value: 6 };

    return state;
};

/**
 * State with all dice allocated
 */
export const allocatedDiceState = () => {
    const state = new GameState();

    state.player = {
        hp: 6,
        maxHp: 6,
        x: 0,
        y: 0,
        baseSpeed: 2,
        baseAttack: 2,
        baseDefense: 2,
        baseRange: 1
    };

    state.energyDice = [
        { id: 'd1', value: 4, assignedTo: 'footwork' },
        { id: 'd2', value: 5, assignedTo: 'subjugation' },
        { id: 'd3', value: 3, assignedTo: 'goldenBell' }
    ];

    state.turn = {
        footworkTotal: 6,
        footworkRemaining: 6,
        subjugationTotal: 7,
        subjugationRemaining: 7,
        goldenBellTotal: 5,
        range: 1
    };

    state.dice = {
        speed: 4,
        attack: 5,
        defense: 3
    };

    return state;
};

/**
 * State with some monsters
 */
export const withMonstersState = () => {
    const state = new GameState();

    state.player = {
        hp: 6,
        maxHp: 6,
        x: 0,
        y: 0,
        baseSpeed: 2,
        baseAttack: 2,
        baseDefense: 1,
        baseRange: 1
    };

    state.grid = { rows: 6, cols: 6 };

    state.monsters = [
        { id: 'm1', hp: 3, maxHp: 3, attack: 1, defense: 1, x: 2, y: 2, type: 'slime' },
        { id: 'm2', hp: 2, maxHp: 2, attack: 1, defense: 0, x: 4, y: 4, type: 'bat' }
    ];

    state.walls = [
        { x: 1, y: 1 },
        { x: 3, y: 3 }
    ];

    return state;
};

/**
 * Wizard skill state - one level, one skill use remaining
 */
export const wizardSkillState = () => {
    const state = new GameState();

    state.player = {
        hp: 5,
        maxHp: 6,
        x: 1,
        y: 1,
        baseSpeed: 2,
        baseAttack: 2,
        baseDefense: 1,
        baseRange: 1,
        class: 'wizard'
    };

    state.levelIndex = 2;
    state.turn.skillUsed = false;

    return state;
};

/**
 * Rogue skill state - one level, one skill use remaining
 */
export const rogueSkillState = () => {
    const state = new GameState();

    state.player = {
        hp: 5,
        maxHp: 6,
        x: 1,
        y: 1,
        baseSpeed: 3,
        baseAttack: 2,
        baseDefense: 1,
        baseRange: 1,
        class: 'rogue'
    };

    state.levelIndex = 3;
    state.turn.skillUsed = false;

    return state;
};

/**
 * Barbarian near-death state - for testing barbarian's re-roll skill
 */
export const barbarianNearDeathState = () => {
    const state = new GameState();

    state.player = {
        hp: 1,
        maxHp: 6,
        x: 2,
        y: 2,
        baseSpeed: 2,
        baseAttack: 3,
        baseDefense: 1,
        baseRange: 1,
        class: 'barbarian'
    };

    state.energyDice = [
        { id: 'd1', value: 1, assignedTo: 'footwork' },
        { id: 'd2', value: 1, assignedTo: 'subjugation' },
        { id: 'd3', value: 1, assignedTo: 'goldenBell' }
    ];

    return state;
};
