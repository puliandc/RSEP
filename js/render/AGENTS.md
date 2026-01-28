# RENDERING & UI KNOWLEDGE BASE

**Generated:** 2025-01-28
**Scope:** Canvas rendering system and component-based UI

## OVERVIEW
Progressive refactoring from monolithic rendering (js/Renderer.js) to component-based architecture (js/render/). Includes layered rendering, viewport management, and reusable UI components.

## STRUCTURE
```
js/render/
├── Renderer.js          # Component-based renderer (978 lines)
├── Component.js         # UI component base class (195 lines)
├── utils.js             # Shared drawing utilities (90 lines)
└── ui/                 # UI components
    ├── ButtonComponent.js   # Clickable buttons (240 lines)
    ├── SlotComponent.js     # Attribute slots (321 lines)
    ├── DieComponent.js      # Dice visualization (227 lines)
    ├── HeaderPanel.js     # Status header (260 lines)
    └── PanelComponent.js    # Generic panels
```

## WHERE TO LOOK

| Task | Location | Notes |
|-------|-----------|--------|
| Main rendering | js/render/Renderer.js (lines 464-1039) | drawMonsters, drawUI, drawPlayer, drawGrid |
| Component base | js/render/Component.js | Position, hit testing, event handling |
| Drawing utilities | js/render/utils.js | drawRoundedRect, drawPanel |
| Buttons | js/render/ui/ButtonComponent.js | Primary/secondary styles, enabled states |
| Slots | js/render/ui/SlotComponent.js | Footwork/Attack/Defense types, dice assignment |
| Dice | js/render/ui/DieComponent.js | Chinese-style pips, saved die effect |
| Header | js/render/ui/HeaderPanel.js | Phase indicator, HP warning |

## CONVENTIONS

### Component Architecture
**Base Class Pattern** (Component.js):
```javascript
class Component {
    constructor({ x, y, width, height }) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.visible = true;
        this.enabled = true;
    }

    draw(ctx) {
        throw new Error('Component.draw() must be implemented by subclass');
    }

    handlePointerDown(x, y) { return false; }
    handlePointerMove(x, y) { return false; }
    handlePointerUp(x, y) { return false; }
}
```

### Layered Rendering System
```
1. Static Layer (cached canvas)
   - Background fill
   - Grid lines
   - Walls
   - Exit

2. Dynamic Layer (redrawn each frame)
   - Player
   - Monsters
   - Reachable tiles (adventurer phase)
   - UI components
   - Animations
   - Toasts
   - Transitions
```

### Coordinate Rounding
**Mandatory**: All canvas coordinates use `Math.round()` before drawing:
```javascript
const x = Math.round(this.x);
const y = Math.round(this.y);
const w = Math.round(this.width);
ctx.fillRect(x, y, w, h);
```

### Viewport Transform
```javascript
ctx.save();
ctx.translate(viewport.offsetX, viewport.offsetY);
ctx.scale(viewport.scale, viewport.scale);
// Draw world-space elements
ctx.restore();
// Draw screen-space elements (no transform)
```

### Color Centralization
All colors from `GameConfig.COLORS`:
- PRIMARY: #d4af37 (gold)
- FOOTWORK: #1abc9c (cyan)
- ATTACK: #e74c3c (red)
- DEFENSE: #3498db (blue)
- TEXT: #f0f0f0 (white)
- DISABLED: #7f8c8d (gray)
- UI_PANEL: #16213e (dark blue)
- UI_BORDER: #d4af37 (gold)

## ANTI-PATTERNS (THIS PROJECT)

### Code Duplication
- **❌ Two Renderer files**: js/Renderer.js and js/render/Renderer.js share duplicate code
- **❌ Draw method proliferation**: ~20 draw methods, many similar

### Component Caching
Renderer caches UI components to avoid GC:
```javascript
if (!this.uiComponents.headerPanel) {
    this.uiComponents.headerPanel = new HeaderPanel(...);
} else {
    // Update properties without recreating
    this.uiComponents.headerPanel.levelIndex = this.state.levelIndex;
}
```

## UNIQUE STYLES

### Chinese Dice Style
DieComponent implements traditional Chinese dice:
- Values 1 and 4 are red (#c0392b)
- Other values use ink color
- Value 1 has large central dot (16px vs 8px for others)
- Saved die has visual effect (isSaved flag, glow)

### Panel Styling
**Double-border pattern** (drawPanel in utils.js):
- Dark background fill (#16213e)
- 4px gold outer border (#d4af37)
- 1px light inner border (#d7ccc8', 5px inset)
- Optional title centered at top

### Button Styles
Two button types in ButtonComponent:
- **Primary**: Gold background (#d4af37), dark text, used for main actions
- **Secondary**: Deep blue background (#0f3460), light text, used for secondary actions
- **Disabled**: Gray background (#7f8c8d)
- Rounded corners (10px radius), 3px border

### Slot Color Coding
SlotComponent uses color-coded attribute types:
- **Footwork**: Cyan tint (#1abc9c)
- **Attack**: Red tint (#e74c3c)
- **Defense**: Blue tint (#3498db)
- Semi-transparent background (alpha: 0.2)
- Border thickens when dice assigned (3px → 4px)

## NOTES

### Rendering Order (Renderer.js draw())
```javascript
// Drawing sequence (bottom to top for proper layering)
1. drawStaticLayer() - Copy cached canvas
2. drawTransitions() - Between-level modals, victory/game over
3. drawReachableTiles() - Green tint in adventurer phase
4. drawPlayer() - Player position and HP
5. drawMonsters() - Monster sprites, HP bars, attributes
6. drawUI() - All UI components
7. drawAnimations() - FX_ADD events
8. drawToasts() - TOAST_SHOW events
```

### Component Event Handling
UI components follow hit test pattern:
```javascript
handlePointerDown(x, y) {
    if (this.contains(x, y)) {
        // Component clicked
        return true;
    }
    return false;
}
```

### Performance Optimizations
- **Static layer caching**: Grid, walls, exit drawn once and cached to offscreen canvas
- **Component instance reuse**: Renderer caches components to avoid GC
- **Viewport transform**: Applied once per frame, not per-element

### Phase-Dependent Rendering
UI components show different states based on game phase:
- SlotComponent: Shows current/max values only in specific phases
- Monster damage preview: Only in 'adventurer' phase
- Reachable tiles: Only in 'adventurer' phase
