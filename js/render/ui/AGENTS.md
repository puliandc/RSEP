# UI COMPONENTS KNOWLEDGE BASE

**Generated:** 2025-01-28
**Scope:** Reusable UI component system

## OVERVIEW
Component-based UI system with base class providing position management, hit testing, and event handling. All components extend `Component` and implement their own `draw()` method.

## STRUCTURE
```
js/render/ui/
├── ButtonComponent.js   # Clickable buttons (240 lines)
├── SlotComponent.js     # Attribute slots (321 lines)
├── DieComponent.js      # Dice visualization (227 lines)
├── HeaderPanel.js     # Status header (260 lines)
└── PanelComponent.js    # Generic panels
```

## WHERE TO LOOK

| Component | Features | Notes |
|-----------|-----------|--------|
| ButtonComponent | Primary/secondary styles, enabled/disabled, click callbacks | 10px border radius, 3px border width |
| SlotComponent | Three types (footwork/attack/defense), dice assignment visualization | Semi-transparent tint, border thickens on assignment |
| DieComponent | Chinese-style pips, saved die effect, dragging scale | Values 1&4 are red (#c0392b) |
| HeaderPanel | Phase indicator, HP warning, icons (dice/sword/demon) | Low HP glow when ratio < 0.3 |
| PanelComponent | Double-border style, optional title | Gold outer, light inner border |

## CONVENTIONS

### Component Base Pattern
All components extend `Component` class:
```javascript
import Component from '../Component.js';

class XXXComponent extends Component {
    constructor({ x, y, width, height }, componentParams) {
        super({ x, y, width, height }); // Position from base
        // Component-specific state
    }

    draw(ctx) {
        // 1. Round coordinates (Math.round)
        // 2. Draw visuals using GameConfig colors
        // 3. Use utils functions (drawRoundedRect, drawPanel)
    }
}
```

### Color Usage
All colors from `GameConfig.COLORS` - no hardcoded hex values:
```javascript
GameConfig.COLORS.PRIMARY      // #d4af37 (gold)
GameConfig.COLORS.FOOTWORK     // #1abc9c (cyan)
GameConfig.COLORS.ATTACK       // #e74c3c (red)
GameConfig.COLORS.DEFENSE      // #3498db (blue)
GameConfig.COLORS.DISABLED     // #7f8c8d (gray)
```

### Hit Testing Pattern
```javascript
contains(x, y) {
    return x >= this.x && x <= this.x + this.w &&
           y >= this.y && y <= this.y + this.h;
}
```

### Event Handling Pattern
```javascript
handlePointerDown(x, y) {
    if (this.enabled && this.contains(x, y)) {
        if (this.onClick) {
            this.onClick();
        }
        return true;
    }
    return false;
}
```

## ANTI-PATTERNS (THIS PROJECT)

### Touch-Only Constraints
- **❌ NO hover states** - Component has no hover/mouseover handlers (WeChat Mini Game limitation)
- **❌ NO hover-revealed info** - All information always visible, no tooltips

## UNIQUE STYLES

### ButtonComponent
**Two Styles:**
- **Primary**: Gold background (#d4af37), dark text (#1a1a2e), used for main actions
- **Secondary**: Deep blue background (#0f3460), light text (#f0f0f0), used for secondary actions

**States:**
- **Enabled**: Clickable with full opacity
- **Disabled**: Gray background (#7f8c8d), dim text, not clickable

**Properties:**
- Border radius: 10px
- Border width: 3px
- Font size: 32px, bold
- Font: "Songti SC" for Chinese text

### SlotComponent
**Three Types:**
1. **Footwork** - Cyan tint (#1abc9c, alpha: 0.2)
2. **Attack** - Red tint (#e74c3c, alpha: 0.2)
3. **Defense** - Blue tint (#3498db, alpha: 0.2)

**Visual Feedback:**
- Border thickness increases when dice assigned (3px → 4px)
- Shows `current/max` values based on game phase
- Assigned count badge in corner

### DieComponent
**Chinese Dice Rendering:**
- Values 1 and 4 are red (#c0392b)
- Other values use ink color
- Value 1 has large central dot (16px vs 8px for others)
- Pip positions: Standard dice layout (corners + center)

**States:**
- **Normal**: Standard rendering
- **Selected**: Glow effect with shadowBlur
- **Dragging**: Scale up to 1.2x for visual feedback
- **Saved**: Visual indicator (border highlight) for Paladin skill

**Saved Die Effect**:
```javascript
if (this.isSaved) {
    ctx.shadowColor = GameConfig.COLORS.PRIMARY;
    ctx.shadowBlur = 15;
    ctx.fillStyle = GameConfig.COLORS.SAVED_DIE_BG;
}
```

### HeaderPanel
**Phase Indicator:**
- Three icons connected with horizontal line
- Icons: Dice (rolling), Sword (adventurer), Demon (monster)
- Active phase shows glow effect (shadowBlur: 10)
- Icons use primary color (#d4af37)

**HP Warning:**
- Triggers when HP ratio < 0.3
- Shows red warning text
- Glow effect on HP text

**Layout:**
- Displays level index (画境 X)
- Shows HP (道行 X / Y)
- Phase icons with connecting line

### PanelComponent
**Double-Border Style:**
- Dark background fill (#16213e)
- 4px gold outer border (#d4af37)
- 1px light inner border (#d7ccc8', 5px inset from outer)
- Optional title centered at top

**Font:**
- Bold 16px "Songti SC"
- Title color: TEXT (#f0f0f0)
- Title position: x + w/2, y + 20

## NOTES

### Component Reuse Pattern
Renderer caches components to avoid recreation:
```javascript
if (!this.uiComponents.d1) {
    this.uiComponents.d1 = new DieComponent(...);
} else {
    // Update properties without recreating
    this.uiComponents.d1.value = newValue;
}
```

### Drawing Utilities
Components use `drawRoundedRect()` and `drawPanel()` from `utils.js`:
```javascript
import { drawRoundedRect, drawPanel } from '../utils.js';

// In draw(ctx):
drawRoundedRect(ctx, x, y, w, h, r);
drawPanel(ctx, x, y, w, h, title, innerBorderColor);
```

### State-Driven Rendering
Components receive state externally (no internal state management):
```javascript
// Example: SlotComponent
constructor({ x, y, width, height }, { current, max, assignedCount, phase }) {
    super({ x, y, width, height });
    this.current = current;  // Received from external
    this.phase = phase;     // Used to determine display mode
}
```

### Coordinate Rounding
All coordinates rounded before drawing:
```javascript
const x = Math.round(this.x);
const y = Math.round(this.y);
const w = Math.round(this.width);
ctx.fillRect(x, y, w, h);
```
