import { GameState } from '../js/GameState.js';
import { TurnSystem } from '../js/TurnSystem.js';
import { Level1 } from '../js/levels/level1.js';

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
if (state.dice.speed < 1 || state.dice.speed > 6) {
    throw new Error("Dice Roll Failed: Speed out of range");
}
console.log(`Dice Rolled: Spd:${state.dice.speed} Atk:${state.dice.attack} Def:${state.dice.defense}`);

// 4. Test Oracle Prediction
console.log("Testing Oracle...");
// Prediction at specific tile
const targetX = 3, targetY = 3;
const damage = turnSystem.predictDamage(targetX, targetY);
console.log(`Predicted Damage at (${targetX}, ${targetY}): ${damage}`);

if (typeof damage !== 'number') {
    throw new Error("Prediction returned non-number");
}

console.log("Verification Passed!");
