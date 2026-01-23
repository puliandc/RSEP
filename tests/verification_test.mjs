import { GameState } from '../js/GameState.js';
import { TurnSystem } from '../js/TurnSystem.js';
import { LevelData } from '../js/levels/LevelData.js';

const Level1 = LevelData[0];

console.log("Starting Verification...");

// 1. Init
const state = new GameState();
const turnSystem = new TurnSystem(state);

// 2. Load Level
console.log("Loading Level...");
state.grid = Level1.gridSize;
state.player.x = Level1.playerStart.x;
state.player.y = Level1.playerStart.y;
state.monsters = Level1.monsters.map(m => ({ ...m }));
console.log(`Player at (${state.player.x}, ${state.player.y})`);

// 3. Start Turn (Roll Dice)
console.log("Starting Turn...");
turnSystem.startTurn();

// Wait for Rolling Phase
if (state.phase === 'rolling') {
    console.log("Waiting for dice roll...");
    await new Promise(resolve => setTimeout(resolve, 700));
    turnSystem.update();
}

console.log("Turn Started. Energy Dice:", state.energyDice.map(d => d.value));
if (!Array.isArray(state.energyDice) || state.energyDice.length !== 3) {
    throw new Error("Energy dice roll failed: expected 3 dice");
}

const values = state.energyDice.map(d => d.value);
for (const v of values) {
    if (v < 1 || v > 6) throw new Error("Energy dice out of range");
}

// 4. Allocation
console.log("Testing Allocation...");
turnSystem.assignDieToSlot('d1', 'footwork');
turnSystem.assignDieToSlot('d2', 'subjugation');
turnSystem.assignDieToSlot('d3', 'goldenBell');

if (state.energyDice.some(d => !d.assignedTo)) {
    throw new Error("Allocation failed: not all dice assigned");
}

const beginOk = turnSystem.beginAdventurerPhase();
if (!beginOk || state.phase !== 'adventurer') {
    throw new Error("Begin adventurer phase failed");
}

// 5. Movement cost
console.log("Testing Move Cost...");
const c1 = turnSystem.getMoveCost(0, 0, 1, 0);
const c2 = turnSystem.getMoveCost(0, 0, 1, 1);
if (c1 !== 2) throw new Error("Move cost orthogonal should be 2");
if (c2 !== 3) throw new Error("Move cost diagonal should be 3");

// 6. Line of sight (axis-aligned only)
console.log("Testing Line of Sight...");
const losAxis = turnSystem.hasLineOfSight(0, 0, 0, 5);
const losDiag = turnSystem.hasLineOfSight(0, 0, 1, 1);
if (losAxis !== true) throw new Error("LOS axis-aligned should be true in empty path");
if (losDiag !== true) throw new Error("LOS diagonal should be true in open space (Brensenham)");

// 7. End Turn & Phase Cycle
console.log("Testing End Turn...");
turnSystem.executeEndTurn();
if (state.phase !== 'rolling' && state.phase !== 'game_over') {
    throw new Error(`Phase Cycle failed: Expected 'rolling' (next turn) but got ${state.phase}`);
}

console.log("Verification Passed!");
