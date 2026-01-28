# JS MODULE KNOWLEDGE BASE

**Generated:** 2025-01-28
**Scope:** Main game engine domain

## OVERVIEW
Core game systems including turn logic, state management, rendering, input handling, class system, and configuration. Dual-target architecture supports both Web Browser (HTML5 Canvas) and WeChat Mini Game (微信小游戏).

## STRUCTURE
```
js/
├── main.js              # Application coordinator (974 lines)
├── GameState.js         # Centralized state container
├── GameConfig.js        # Global configuration constants
├── TurnSystem.js        # Turn logic, pathfinding, combat, AI (729 lines)
├── Renderer.js           # Monolithic renderer (1131 lines)
├── ClassSystem.js        # Character classes with skill hooks
├── InputManager.js      # Touch/pointer input handling
├── AnimationManager.js   # Effect animations
├── ToastManager.js      # Message notifications
├── Home.js              # Menu/home screen
├── core/                # Event infrastructure
│   ├── EventBus.js      # Pub-sub system
│   └── EventTypes.js    # Event constants
├── render/               # Component-based rendering (refactor target)
│   ├── Renderer.js      # Alternate renderer (978 lines)
│   ├── Component.js     # UI component base class
│   ├── utils.js         # Drawing utilities
│   └── ui/             # UI components
│       ├── ButtonComponent.js
│       ├── SlotComponent.js
│       ├── DieComponent.js
│       ├── HeaderPanel.js
│       └── PanelComponent.js
├── libs/                 # External libraries
│   ├── weapp-adapter.js
│   └── symbol.js
├── levels/               # Level data
│   └── LevelData.js
├── monsters/             # Monster definitions
│   └── MonsterData.js
└── base/                # Reserved but unused
```

## WHERE TO LOOK

| Task | Location | Notes |
|-------|-----------|--------|
| Game loop | js/main.js (lines 167-220) | Coordinator: loop(), update(), render() |
| Turn logic & AI | js/TurnSystem.js | Pathfinding, combat, monster movement |
| Main rendering | js/Renderer.js | Monolithic renderer, 20+ draw methods |
| Component rendering | js/render/Renderer.js | Component-based UI pattern |
| Input handling | js/InputManager.js | Coordinate transformation for touch/mouse |
| State management | js/GameState.js | Single GameState object |
| Events | js/core/EventBus.js, js/core/EventTypes.js | Decoupled communication |
| Classes | js/ClassSystem.js | 4 character classes with skills |

## CONVENTIONS

### ES Modules
- All files use `import` / `export`
- Relative imports with explicit `.js` extensions
- No CommonJS (`require`/`module.exports`)

### Naming
- **Classes**: PascalCase (`Main`, `TurnSystem`, `GameState`)
- **Files**: Match class name (`TurnSystem.js`)
- **Methods/variables**: camelCase (`handlePointerDown`, `footworkTotal`)
- **Constants**: SCREAMING_SNAKE_CASE in `GameConfig.js`

### Phase Strings
- `'class_selection'` → `'rolling'` → `'energy'` → `'adventurer'` → `'monster_move'` → `'monster_attack'` → `'rolling'` (loop) or `'game_over'`
- Turn transition: `'adventurer'` → `'monster_move'` → `'monster_attack'`

### Coordinate System
- **Virtual coordinates**: 1280×720 (design dimensions)
- **Viewport transform**: `ctx.save()` → `translate()` → `scale()` → draw → `ctx.restore()`
- **Math.round() mandatory**: All canvas coordinates rounded (prevents sub-pixel blur)

### Event-Driven Communication
```javascript
// Defensive emission pattern
if (this.eventBus) {
    this.eventBus.emit('EVENT_TYPE', { data });
}

// Subscription pattern
constructor(eventBus) {
    if (eventBus) {
        eventBus.on('EVENT_TYPE', callback);
    }
}
```

## ANTI-PATTERNS (THIS PROJECT)

### Architecture
- **❌ No bundler/build pipeline** - Direct ES module loading
- **❌ No type system** - Pure JavaScript (no TypeScript, minimal JSDoc)
- **❌ Config scattered** - GameConfig.js + project.config.json + vitest.config.js

### Code Quality
- **❌ No ESLint/Prettier** - Manual code style enforcement
- **❌ Inline callbacks** - Makes testing difficult (e.g., initializeUiComponents())
- **❌ Magic numbers** - Hardcoded throughout (speed: 4, duration: 150ms)

### Large File Issues
- **main.js**: 974 lines - Monolithic coordinator with heavy UI layout (updateUiLayout: 114 lines)
- **TurnSystem.js**: 729 lines - Game logic with pathfinding, combat, AI
- **Renderer.js (both)** - 978-1131 lines - Extensive drawing methods

## UNIQUE STYLES

### Dual-Target Support
**Platform Detection** (main.js constructor):
```javascript
if (typeof wx !== 'undefined') {
    // WeChat Mini Game path
    this.canvas = wx.createCanvas();
} else {
    // Web Browser path
    this.canvas = document.createElement('canvas');
}
```

### Component-Based UI Transition
- **Old**: js/Renderer.js (monolithic drawing)
- **New**: js/render/Renderer.js (component composition)
- **Current**: Both exist - refactoring in progress

### Game Loop Pattern
```javascript
loop() {
    this.turnSystem.update();  // Logic
    this.animationManager.update(this.ctx);  // Animations
    this.renderer.render(this.ctx);  // Drawing
    requestAnimationFrame(loop);
}
```

### Phase-Dependent Logic
TurnSystem executes different methods based on phase:
- `'rolling'` → `update()` checks for roll end time
- `'energy'` → `assignDieToSlot()`, `clearDieAssignment()`
- `'adventurer'` → `spendFootwork()`, `spendSubjugation()`, `attackMonster()`
- `'monster_move'` → `startMonsterMovement()`, `processNextMonsterMove()`
- `'monster_attack'` → `executeMonsterAttack()`

## NOTES

### Refactoring In Progress
Two Renderer files exist simultaneously:
- `js/Renderer.js` (old, monolithic)
- `js/render/Renderer.js` (new, component-based)

This suggests active refactoring to component-based UI pattern.

### Dependency Injection Pattern
Systems receive dependencies via constructor:
```javascript
// Main (composition root)
this.gameState = new GameState();
this.eventBus = new EventBus();
this.turnSystem = new TurnSystem(this.gameState, this.eventBus);
this.classSystem = new ClassSystem(this.gameState, this.eventBus);
this.renderer = new Renderer(this.canvas, this.gameState, dpr, logicalWidth, logicalHeight);
this.gameState.toastManager = new ToastManager(this.eventBus);
this.gameState.animationManager = new AnimationManager(this.eventBus);
```

### WeChat Mini Game Specifics
- **Touch-only**: No mouse hover, no cursor interactions
- **Canvas ownership**: Single wx.createCanvas() call (let main.js own it)
- **No DOM APIs**: getBoundingClientRect() may not exist → provide fallback {left: 0, top: 0}

### Testing Coverage
Vitest configured with 80% coverage targets for statements, branches, functions, lines.
