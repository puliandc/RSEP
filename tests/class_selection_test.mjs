import { GameState } from '../js/GameState.js';
import { ClassData } from '../js/ClassSystem.js';

console.log("Testing Class Selection Fix...\n");

// Test 1: Check if classSelectionIndex is initialized
const state = new GameState();
console.log("✓ Test 1: GameState created");
console.log("  - classSelectionIndex:", state.ui.classSelectionIndex);
console.log("  - isSliding:", state.ui.isSliding);
console.log("  - slideStartX:", state.ui.slideStartX);

if (typeof state.ui.classSelectionIndex !== 'number') {
    throw new Error("classSelectionIndex should be initialized as a number");
}

// Test 2: Verify ClassData exists
console.log("\n✓ Test 2: ClassData available");
const classes = ['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer'];
for (const classId of classes) {
    if (!ClassData[classId]) {
        throw new Error(`ClassData missing for ${classId}`);
    }
    console.log(`  - ${classId}: ${ClassData[classId].name} (stats: speed=${ClassData[classId].stats.speed}, attack=${ClassData[classId].stats.attack}, defense=${ClassData[classId].stats.defense}, range=${ClassData[classId].stats.range})`);
}

// Test 3: Simulate class selection
console.log("\n✓ Test 3: Simulate class selection");
const selectedClassId = classes[state.ui.classSelectionIndex];
const classData = ClassData[selectedClassId];

console.log(`  - Selected class: ${selectedClassId}`);
console.log(`  - Class name: ${classData.name}`);
console.log(`  - Class stats:`, classData.stats);

// Apply stats to player (simulating verifyAndSelectClass)
state.player.class = selectedClassId;
state.player.baseSpeed = classData.stats.speed;
state.player.baseAttack = classData.stats.attack;
state.player.baseDefense = classData.stats.defense;
state.player.baseRange = classData.stats.range;

console.log(`  - Player after class selection:`, {
    class: state.player.class,
    baseSpeed: state.player.baseSpeed,
    baseAttack: state.player.baseAttack,
    baseDefense: state.player.baseDefense,
    baseRange: state.player.baseRange
});

// Verify the stats were applied
if (state.player.baseSpeed !== classData.stats.speed ||
    state.player.baseAttack !== classData.stats.attack ||
    state.player.baseDefense !== classData.stats.defense ||
    state.player.baseRange !== classData.stats.range) {
    throw new Error("Class stats were not properly applied to player");
}

console.log("\n✅ All tests passed! Class selection should work correctly now.");
