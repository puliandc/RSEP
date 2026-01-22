# Agent.md - Agent Operating Guide (WeChat Mini Game)

This repo is a WeChat Mini Game (compileType: `game`). The runtime entry is `game.js`, which instantiates `Main` from `js/main.js`.
Brief note (中文): 这些规则用于防止黑屏与回退，请严格遵守。

This file is for agentic coding agents (AI + humans) working in this repository.

## What Exists (and What Does Not)
- Exists:
  - WeChat Mini Game configs: `project.config.json`, `project.private.config.json`, `game.json`
  - Game runtime entry: `game.js`, `js/main.js`
  - Core systems: `js/Renderer.js`, `js/InputManager.js`, `js/GameState.js`, `js/TurnSystem.js`, `js/GameConfig.js`
  - Level data: `js/levels/level1.js`
  - Node verification test: `tests/verification_test.mjs`
  - Optional WeChat shim/adapter: `js/libs/weapp-adapter.js`
  - Optional canvas smoke test: `js/Home.js` (used for debugging)
- Not found (do not invent commands for these):
  - No `package.json`, no npm/pnpm/yarn scripts, no lockfiles
  - No ESLint/Prettier config, no `.editorconfig`
  - No CI workflows
  - No Cursor rules (`.cursor/rules/`, `.cursorrules`) and no Copilot rules (`.github/copilot-instructions.md`)

## How To Run (Build / Test / Verify)

### WeChat DevTools (primary runtime)
1. Open WeChat DevTools
2. Import this folder as a Mini Game project (uses `project.config.json`)
3. Start the simulator / preview
4. Confirm that `game.js` runs and creates the game instance

Quick runtime checks:
- You should see logs from `js/main.js` and the first frame should not be black.
- If you see only init logs but no visuals, follow the "Black Screen" section.

### Node verification test (logic-only)
Run the single verification script:
```bash
node tests/verification_test.mjs
```

What it covers:
- Initializes `GameState` and `TurnSystem`
- Loads `Level1`
- Rolls dice and validates ranges
- Runs `predictDamage` and validates it returns a number

If this fails, fix logic first (do not debug rendering until logic passes).

## Key Files
- `game.js`: WeChat entry; should stay minimal (bootstraps `Main`)
- `js/main.js`: orchestration; canvas selection/sizing; game loop
- `js/Renderer.js`: all drawing
- `js/InputManager.js`: maps touch/mouse coordinates to grid/UI actions
- `tests/verification_test.mjs`: Node-based verification template

## Code Style Guidelines (Tailored to This Repo)

### Modules and imports
- Use ES modules everywhere (`import` / `export`) as in `js/main.js`.
- Prefer relative imports with explicit `.js` extensions inside `js/`.
- Group imports by domain (state/config/systems/levels) and keep them stable.

### Naming
- Classes: PascalCase (`Renderer`, `InputManager`, `TurnSystem`).
- Files exporting a single class: match class name (`Renderer.js`).
- Methods and variables: camelCase.
- Constants: keep in `js/GameConfig.js` and use SCREAMING_SNAKE_CASE only for true constants.

### Formatting
- Follow existing style: 4-space indentation, semicolons, single quotes.
- Keep functions short; avoid deeply nested conditionals.

### Types
- Do not introduce TypeScript unless explicitly requested.
- Use small JSDoc blocks only when API shape is ambiguous (canvas metadata, event shape).

### Error handling and logging
- Prefer explicit early returns for invalid state.
- Use `console.log` for lifecycle milestones (init, level load, turn transitions).
- Use `console.warn` / `console.error` for exceptional conditions.
- Never log per-frame inside `Renderer.render()`.

## WeChat Mini Game Rules (Non-Negotiable)

### 1) Canvas ownership: single source of truth
- The game must render to exactly one canvas object.
- Do not call `wx.createCanvas()` in multiple places for the main renderer.
- If an adapter creates a canvas (like `js/libs/weapp-adapter.js`), the game must reuse that same canvas.

Recommended policy for this repo:
- Let `js/main.js` own the canvas.
- Avoid importing `js/libs/weapp-adapter.js` unless you also refactor the game to reuse `GameGlobal.canvas`.

### 2) DPR-aware sizing (logical vs device pixels)
- Store these on the canvas:
  - `canvas.logicalWidth`
  - `canvas.logicalHeight`
  - `canvas.devicePixelRatio`
- Size rules:
  - `canvas.width  = Math.floor(logicalWidth  * dpr)`
  - `canvas.height = Math.floor(logicalHeight * dpr)`
- Rendering rules:
  - Renderer draws in logical coordinates.
  - Context scaling happens once (avoid double-scaling).

### 3) Input must not rely on DOM-only APIs
- WeChat has no DOM. `getBoundingClientRect()` may not exist.
- Always provide a fallback offset `{left: 0, top: 0}`.
- Touch coordinates may be `clientX/clientY` or `x/y`; support both.
- If `canvas.addEventListener` is missing, fall back to `wx.onTouchStart`.

### 4) requestAnimationFrame
- Prefer `window.requestAnimationFrame` in browser.
- In WeChat, prefer `canvas.requestAnimationFrame` (or a single well-defined polyfill).
- Ensure the RAF scheduling canvas is the same canvas you draw into.

## Lessons Learned: Black Screen (Root Cause + Prevention)

Observed issue:
- Simulator showed a black screen even though init logs appeared and logic ran.

Root causes (common in WeChat Mini Game):
- Multiple `wx.createCanvas()` calls create multiple canvases; rendering happens on a canvas not displayed.
- An adapter created the first (visible) canvas and the game rendered to a second (offscreen) canvas.
- DPR mismatch: drawing coordinates and canvas backing size diverged, making output appear missing.

Prevention checklist (use before merging rendering-related changes):
- Canvas:
  - Search the repo for `wx.createCanvas()` and confirm there is one authoritative creation path.
  - Confirm `Renderer` and RAF use the same canvas object.
- Sizing:
  - Confirm `logicalWidth/logicalHeight/devicePixelRatio` are set.
  - Confirm `canvas.width/height` equals logical size * DPR.
  - Confirm the renderer clears/fills using logical width/height.
- Input:
  - Confirm touch works without DOM APIs.
- Smoke test:
  - Ensure one visible background fill is drawn each frame.
- Logic:
  - `node tests/verification_test.mjs` passes.

## Quick Debug Playbook (Rendering)
- If screen is blank:
  1. Confirm which canvas is drawn to (add a single init log in `js/main.js`).
  2. Log `canvas.width/height`, `logicalWidth/logicalHeight`, and `devicePixelRatio` once.
  3. Ensure `Renderer.render()` draws a background fill using logical dimensions.
  4. Confirm RAF is non-null and bound to the expected runtime.

## Design Specifications & Safe Area Rules

### Resolution & Viewport
- **Target Resolution**: 750 × 1334 (Portrait/Vertical)
- **Viewport Strategy**: 
  - **Gameplay Area**: `SHOW_ALL` (Uniform scaling, ensure full visibility, may have black bars)
  - **Background Layer**: Fill entire screen (Allow cropping/bleeding)
  - **Safe Margins**: Keep content ≥ 5% away from edges (approx 60-120px vertically, 30-60px horizontally in logical pixels)

### UI Layout Guidelines
- **Safe Area**: All interactive elements (Buttons, Inputs, Dice) and Critical Info (HP, Level) MUST be within the Safe Area.
- **Top Header**: Minimalist info (Level/HP/Phase), avoid horizontal overflow.
- **Bottom Area**:
  - Utilizing the bottom half for controls (Dice Pool, Slots, Actions).
  - Arrange in multiple rows to maximize touch targets.
  - **Z-Index / Layering**:
    - Dragging elements (Dice) MUST have the highest Z-index/draw order.
    - They should never be occluded by slots, inputs, or other UI panels.

## WeChat Mini Game Input Constraints

### Touch-Only Interaction (No Mouse/Hover)
- **Platform**: WeChat Mini Game runs on mobile devices ONLY.
- **Constraints**:
  - ❌ NO mouse hover states
  - ❌ NO cursor-based "preview" interactions
  - ❌ NO right-click context menus
  - ✅ Only tap, double-tap, long-press, and swipe gestures

### Design Implications:
- **Visual Feedback**:
  - Cannot show "hover highlights" for grid tiles or buttons
  - Must use **tap-to-select** + persistent highlight instead
  - Consider "selected tile glow" or "outline" to show current selection
  
- **Alternative Solutions**:
  - **Tap tile once**: Show movement range (green overlay)
  - **Tap tile again**: Execute move
  - **Long-press**: Show detailed stats/info
  - **Swipe on class cards**: Navigate between class options

- **No Tooltip Hover**:
  - Replace hover tooltips with **tap-to-expand info panels**
  - Or use **floating info buttons** (ⓘ icon) for details

### Implementation Checklist:
- [ ] DO NOT implement any `onhover` / `mouseover` event handlers
- [ ] DO NOT design UI that requires hover to reveal information
- [ ] DO provide clear tap affordances (buttons, cards should look tappable)
- [ ] DO use tap-based selection + confirmation patterns
