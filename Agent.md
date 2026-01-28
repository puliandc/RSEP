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

---

## Canvas Text Sharpness (清晰度规范)

为确保渲染清晰度（特别是文本），所有 Canvas 绘制坐标**必须**取整：

- **规则**: 在将坐标传递给 `ctx` 或绘制工具前，对 `x`, `y`, `width`, `height` 使用 `Math.round()`。
- **原因**: 小数坐标会导致次像素渲染 (Sub-pixel rendering)，造成严重的视觉模糊。

#### High-DPI (Retina) 高分屏支持

项目已在 Main 类中实现自动缩放，开发者需遵循以下规范：

- **引擎处理**: `Main` 类会自动根据 `devicePixelRatio` 设置 Canvas 物理像素并应用 `ctx.scale()`。
- **逻辑像素**: 在编写代码时，**统一使用逻辑像素**（设计稿尺寸 750×1334）。禁止手动乘以 DPR。
- **依然取整**: 高分屏缩放后，`Math.round()` 依然是必须的。即使在 DPR=2 的屏幕上，(10.5, 10.5) 的逻辑坐标在物理上是 (21, 21)，但 Canvas 内部的插值依然会因为逻辑坐标的小数位产生模糊。

**示例**:
```javascript
// ❌ 错误：未取整
const cx = ox + p.x * ts + ts / 2;
ctx.fillText("Text", cx, cy);

// ✅ 正确：所有坐标取整
const cx = Math.round(ox + p.x * ts + ts / 2);
const cy = Math.round(oy + p.y * ts + ts / 2);
ctx.fillText("Text", cx, cy);
```

---

## Rendering Architecture Guidelines

### Current Architecture Pattern
RSEP 使用**直接 Canvas 绘制**模式，而非组件化渲染。所有 UI 和游戏元素通过 Renderer 类的 draw() 方法直接绘制到 Canvas 上。

#### Key Files
- **js/Renderer.js** (1131 行): 核心渲染类，包含所有绘制逻辑
- **js/AnimationManager.js**: 动画效果渲染（覆盖层）
- **js/ToastManager.js**: 消息提示渲染
- **js/main.js**: 主循环，协调渲染与逻辑更新

#### Rendering Layers
1. **Static Layer** (缓存): 背景、网格、墙壁、出口
2. **Dynamic Layer** (每帧): 玩家、怪物、可移动提示
3. **UI Layer**: 头部信息、槽位、骰子、按钮、面板
4. **Overlay Layer**: 动画、提示、转场效果

### Adding New UI Elements (Current Pattern)

当前架构下新增 UI 元素需要遵循 3 步流程：

```javascript
// 1. 在 Main.updateUiLayout() 中定义位置
this.gameState.ui.layout.newButton = {
    x: 100, y: 200, w: 120, h: 40
};

// 2. 在 Main.onPointerDown() 中添加命中测试
if (this.hitTestRect(x, y, this.gameState.ui.layout.newButton)) {
    // 处理点击
}

// 3. 在 Renderer 中添加绘制代码
drawNewButton(rect) {
    this.ctx.fillStyle = '#FF0000';
    this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
}
```

### Progressive Refactoring Guide

对于现有的 Renderer 类（已超过 1000 行），采用渐进式策略：

1. **新功能**：必须提取为可复用的绘制函数或组件
2. **Bug 修复**：仅修复问题，不做架构改动
3. **需求变更**：如果重写某个 UI 区域，顺便提取相关绘制代码为独立函数

**建议优先提取**：
- 按钮绘制代码（多处重复）
- 面板绘制代码
- 圆角矩形绘制函数
- 文本包装和居中工具函数

---

## ⚠️ Verification Principles (CRITICAL)

### ❌ Prohibited: Over-Automated Verification

**Guidelines**:
- All verification should be performed manually by the user
- Do NOT attempt various methods to automatically verify
- Do NOT over-verify completed work

**Prohibited Behaviors**:
1. ❌ Do NOT try to control WeChat DevTools GUI via scripts
2. ❌ Do NOT write automation scripts to simulate user operations
3. ❌ Do NOT repeatedly run multiple verification commands to confirm the same thing
4. ❌ Do NOT try to search and install third-party CLI tools for automated verification

**Correct Approach**:
- ✅ Complete code modifications and file operations
- ✅ Run basic verification commands (ls, file, grep) to confirm files exist and paths are correct
- ✅ Provide clear manual verification guides
- ✅ Tell the user what manual steps are needed in WeChat DevTools
- ✅ Wait for user feedback before continuing (do not rush or retry excessively)

**Reason**:
- WeChat DevTools is a GUI application that cannot be controlled via command line
- The project requires manual-only verification strategy
- Over-verification wastes time, consumes resources, and the user has explicitly requested manual verification

### Manual Verification Steps

Before marking work as complete, provide the user with:

1. **File Verification**:
   ```bash
   # Confirm files exist
   ls -la js/YourNewFile.js
   ```

2. **Manual Test Steps**:
   - Open WeChat DevTools
   - Click "Compile" or wait for auto-compile
   - Verify specific visual elements appear
   - Test the specific interaction (tap, drag, etc.)

3. **What to Check**:
   - Visual correctness (colors, positions, text)
   - Touch responsiveness (can buttons be tapped?)
   - Game logic flow (does it behave as expected?)

4. **Expected Issues**:
   - If black screen occurs, check Canvas setup in Agent.md "Black Screen" section
   - If touch doesn't work, check InputManager coordinate transformation
   - If elements misaligned, check viewport transform logic
