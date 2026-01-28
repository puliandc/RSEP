# TEST INFRASTRUCTURE KNOWLEDGE BASE

**Generated:** 2025-01-28
**Scope:** Vitest test suite with 80% coverage targets

## OVERVIEW
Comprehensive test infrastructure using Vitest with jsdom environment. Follows AAA pattern (Arrange-Act-Assert) with reusable fixtures, mock RNG, and test helpers.

## STRUCTURE
```
tests/
├── integration/        # Feature-based integration tests (4 files)
│   ├── turn-flow.test.mjs           # Turn & Dice logic (389 lines)
│   ├── movement-combat.test.mjs      # Movement & combat tests
│   ├── monster-turn.test.mjs          # Monster AI & damage
│   └── verification.test.mjs          # Cross-system verification
├── unit/              # Unit tests (1 file)
│   └── ClassSystem.test.mjs          # 16 class system tests
├── fixtures/          # Reusable test data (3 files)
│   ├── game-states.js                # Pre-defined game states (10 scenarios)
│   ├── test-scenarios.js             # Test scenarios (11 scenarios)
│   └── monster-data.js              # Monster types (5 types)
├── utils/             # Test helpers (1 file)
│   └── test-helpers.mjs            # 336 lines of utility functions
├── mocks/             # Test mocks (1 file)
│   └── MockRNG.js                   # Deterministic RNG (LCG algorithm)
├── verification_test.mjs    # Legacy manual verification (non-standard)
├── class_selection_test.mjs # Legacy class selection test (non-standard)
└── test-plan.md        # 15 test cases (TC01-TC15)
```

## WHERE TO LOOK

| Task | Location | Notes |
|-------|-----------|--------|
| Test config | vitest.config.js | 80% coverage, jsdom environment |
| Test scripts | package.json | test, test:run, test:coverage, test:ui |
| Test helpers | tests/utils/test-helpers.mjs | createTestGameState(), setupLevel(), etc. |
| Mocks | tests/mocks/MockRNG.js | Deterministic RNG for tests |
| Fixtures | tests/fixtures/ | Pre-defined states, scenarios, monsters |
| Unit tests | tests/unit/ClassSystem.test.mjs | Class selection system |
| Integration tests | tests/integration/*.test.mjs | Turn flow, movement, combat, monster AI |

## CONVENTIONS

### File Naming
- **Integration tests**: `[feature-name].test.mjs` (e.g., `turn-flow.test.mjs`)
- **Unit tests**: `[ModuleName].test.mjs` (e.g., `ClassSystem.test.mjs`)
- **Fixtures**: `[data-type].js` (e.g., `game-states.js`)
- All test files use `.mjs` extension (ES modules)

### AAA Pattern
```javascript
describe('[Feature Name]', () => {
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
        vi.restoreAllMocks();
    });

    describe('[Specific Sub-feature]', () => {
        beforeEach(() => {
            // Additional setup specific to sub-feature
            setEnergyDice(state, [4, 5, 3]);
        });

        test('[description] - [scenario]', () => {
            // Arrange
            const expected = ...;

            // Act
            const result = turnSystem.method(...);

            // Assert
            expect(result).toBe(expected);
        });
    });
});
```

### Test Case Numbering
Tests reference test plan IDs (test-plan.md):
- TC01-TC07: Turn & Dice Logic
- TC08-TC13: Movement & Combat
- TC14-TC15: Monster AI & Resolution

### Test Helpers Pattern
```javascript
// State creation
const state = createTestGameState(overrides);
const { state, turnSystem } = createTestTurnSystem();

// Level setup
setupLevel(state, levelIndex, turnSystem);

// Dice manipulation
setEnergyDice(state, [4, 5, 3]);
clearDiceAssignments(state);
```

## ANTI-PATTERNS (THIS PROJECT)

### Legacy Tests
- **❌ verification_test.mjs** - Manual verification, non-Vitest format
- **❌ class_selection_test.mjs** - Manual class selection test, non-Vitest format
- These need refactoring to standard Vitest format

### Empty Directories
- **tests/e2e/**** - Empty (end-to-end tests planned but not implemented)
- **tests/core/**** - Empty (unit tests for core modules planned)

## UNIQUE STYLES

### MockRNG Implementation
Deterministic Linear Congruential Generator (LCG) with glibc constants:
- **Seed-based**: `new MockRNG(seed)` for reproducible tests
- **Fixed values**: `new MockRNG([values])` for predictable dice
- **Reset capability**: `reset()` for test isolation
- Methods: `nextFloat()`, `nextInt(max)`, `nextInt(min, max)`

### Fixture Organization

**game-states.js (10 states):**
- `emptyState` - Minimal configuration
- `midGameState` - Player with progress (level 3)
- `nearDeathState` - Player at 1 HP
- `fullPowerState` - Max HP, good stats
- `gameOverState` - Player HP = 0
- `savedDieState` - For Paladin skill testing
- `allocatedDiceState` - All dice assigned to slots
- `withMonstersState` - State with 2 monsters
- `wizardSkillState`, `rogueSkillState` - Skill testing states

**test-scenarios.js (11 scenarios):**
- `simpleMovement` - Open grid movement
- `movementWithWalls` - Movement with obstacles
- `combatAtRange` - Attack monsters at range
- `blockedLineOfSight` - LOS testing
- `monsterSurround` - Player surrounded by 4 bats
- `exitReachable`, `exitBlocked` - Exit scenarios
- `paladinSavedDie`, `barbarianNearDeathReroll` - Skill scenarios
- `rangerExtendedRange` - Extended range testing

### Spy Pattern
```javascript
const spy = createSpy();
spy.callCount();           // Returns number of calls
spy.calledWith(args...);   // Checks if called with specific args
spy.returns(value);        // Sets return value
spy.reset();               // Clears call history
```

### Coverage Configuration
- **Include**: `js/**/*.js` (excludes libs/, base/)
- **Exclude**: `tests/**`, `node_modules/**`
- **Thresholds**: 80% (statements, branches, functions, lines)
- **Reporters**: text, html, json, lcov

## NOTES

### Test Execution Commands
```bash
npm test              # Watch mode
npm run test:run      # Single run
npm run test:coverage # Generate coverage report
npm run test:ui       # Interactive test UI
```

### Current Test Status
- **Unit Tests**: 16 tests (ClassSystem)
- **Integration Tests**: 38+ tests (turn-flow, movement-combat, monster-turn, verification)
- **Total**: 54+ passing tests
- **Coverage**: 80% target enforced

### Async Helpers
`waitForRollingComplete()` handles timing-dependent tests:
```javascript
await waitForRollingComplete(state, turnSystem);
// Waits for dice rolling animation (600ms)
```

### Distance Utilities
```javascript
manhattanDistance(x1, y1, x2, y2)  // For orthogonal movement
chebyshevDistance(x1, y1, x2, y2)  // For diagonal movement
```
