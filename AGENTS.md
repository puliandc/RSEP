# PROJECT KNOWLEDGE BASE

**Generated:** 2025-01-28
**Tech Stack:** JavaScript (ES Modules) + Vitest + Canvas
**Platform:** Web Browser + WeChat Mini Game (微信小游戏)

## OVERVIEW
Turn-based strategy game "画中诡事录" (Records of Strange Events in the Painting) with dice-based mechanics, class selection system, and monster AI. Players allocate 3 energy dice to attributes (footwork/speed, attack/subjugation, defense/golden bell, range), move on grid, attack monsters, and advance through 12 painting levels.

## STRUCTURE
```
RSEP/
├── js/                    # Main game engine (9 files, 5 subdirs)
│   ├── core/             # Event system & types
│   ├── render/            # Rendering & UI components
│   │   └── ui/         # Button, Slot, Die, Panel components
│   ├── libs/              # WeChat adapter, symbol polyfill
│   ├── levels/            # Level data definitions
│   └── monsters/          # Monster type definitions
├── tests/                 # Test suite (13 files, 6 subdirs)
│   ├── integration/        # Feature-based tests
│   ├── fixtures/          # Test data & scenarios
│   ├── unit/              # Unit tests (ClassSystem)
│   ├── mocks/             # MockRNG, test spies
│   └── utils/             # Test helpers
├── coverage/              # Vitest coverage reports
├── index.html             # Web browser entry point
├── game.js               # WeChat Mini Game entry
├── package.json           # Vitest devDependencies only
├── vitest.config.js       # Test config (80% coverage, jsdom)
└── Agent.md              # WeChat platform rules & anti-patterns
```

## WHERE TO LOOK

| Task | Location | Notes |
|-------|-----------|--------|
| Game loop & phases | js/main.js (lines 167-220) | Coordinator: loop(), update(), render() |
| Turn logic & AI | js/TurnSystem.js (729 lines) | Pathfinding, combat, monster movement |
| Rendering | js/Renderer.js or js/render/Renderer.js | Choose one - duplicates in refactor |
| UI components | js/render/ui/ | Component-based: Button, Slot, Die, Panel |
| State structure | js/GameState.js | Single GameState object with nested props |
| Configuration | js/GameConfig.js | Colors, text, dimensions, constants |
| Events | js/core/EventBus.js, js/core/EventTypes.js | Pub-sub pattern for decoupled comms |
| Class system | js/ClassSystem.js | Character classes & skill hooks |
| Tests | tests/integration/, tests/unit/ | AAA pattern with test helpers |
| Test data | tests/fixtures/ | Reusable states, scenarios, monster types |
| Tile image loading | js/ImageLoader.js | Preload & cache tile images from manifest |
| Tile splitting tool | scripts/split-tiles.js | Convert 2048×2048 to 16 tiles |

## CODE MAP

| Symbol | Type | Location | Refs | Role |
|--------|------|----------|-------|------|
| Main | Class | js/main.js | 6 | Application coordinator & composition root |
| GameState | Class | js/GameState.js | 4 | Centralized state container |
| TurnSystem | Class | js/TurnSystem.js | 3 | Game logic, pathfinding, monster AI |
| Renderer | Class | js/Renderer.js | 4 | Canvas rendering (monolithic) |
| Renderer | Class | js/render/Renderer.js | 3 | Component-based rendering (refactor target) |
| Component | Class | js/render/Component.js | 5 | UI component base class |
| EventBus | Class | js/core/EventBus.js | 8 | Event-driven communication |
| EventTypes | Const | js/core/EventTypes.js | 12 | Event type constants |
| ClassSystem | Class | js/ClassSystem.js | 2 | Character classes & skills |
| GameConfig | Const | js/GameConfig.js | 15 | Global configuration |
| ImageLoader | Class | js/ImageLoader.js | 2 | Load and cache tile images |

## CONVENTIONS

### Language & Modules
- **ES Modules** everywhere: `import` / `export` (no CommonJS)
- **Explicit .js extensions** for relative imports
- **Group imports** by domain: state, config, systems, levels

### Naming
- **Classes**: PascalCase (`Renderer`, `TurnSystem`, `Component`)
- **Files**: Match class name for exports (`ClassSystem.js`)
- **Methods/variables**: camelCase (`handlePointerDown`, `footworkTotal`)
- **Constants**: SCREAMING_SNAKE_CASE in `GameConfig.js`

### Formatting
- **4-space indentation** (no tabs)
- **Semicolons**: Required
- **Short functions**: Prefer <50 lines (many violations in large files)

### Phases
- **String-based state machine**: `'class_selection' → 'rolling' → 'energy' → 'adventurer' → 'monster_move' → 'monster_attack' → 'rolling'`
- **Phase constants** defined but not centralized in one file

### Coordinate System
- **Virtual coordinates**: 1280×720 (design dimensions)
- **Viewport transform**: Canvas offset + scale applied in Renderer
- **Math.round() mandatory** for all canvas coordinates (prevents sub-pixel blur)

## IMAGE ASSETS AND TILE SYSTEM

### Tile Splitting Workflow

使用 `scripts/split-tiles.js` 切分 2048×2048 图片为 16 张地块图片。

**输入要求**：
- 图片尺寸：2048×2048 像素
- 输出格式：4×4 网格（16 张地块）

**切分流程**：
```bash
cd scripts
npm install
npm run split-tiles --input <path/to/source.png> --output ../assets/tiles/
```

**输出结构**：
```
assets/tiles/
├── tile_00.png      (或 .jpg)
├── tile_01.png
├── ...
├── tile_15.png
└── tile-manifest.json
```

**tile-manifest.json 格式**：
```json
{
  "tiles": [
    {
      "id": 0,
      "file": "tile_00.png",
      "width": 100,
      "height": 100,
      "format": "png",
      "sizeBytes": 12345,
      "transparent": true
    }
  ],
  "totalSizeBytes": 234567,
  "generatedAt": "2025-01-29T00:00:00Z"
}
```

### Compression Guidelines

根据地块图片的透明度选择压缩格式：

**PNG 格式（透明地块）**：
- 调色板：8-16 色（适合像素艺术）
- 质量：80
- 目标文件大小：50-150KB/地块

**JPEG 格式（不透明地块）**：
- 质量：85
- 目标文件大小：30-100KB/地块

**总大小目标**：
- 16 张地块总大小：2-3MB

### WeChat Subpackage Strategy

**分包配置**（project.config.json）：
```json
{
  "subpackages": [
    {
      "name": "tiles",
      "root": "assets/tiles/"
    }
  ]
}
```

**分包加载**（main.js）：
```javascript
wx.loadSubpackage({
  name: 'tiles',
  success: () => {
    console.log('Tiles subpackage loaded');
    // 开始预加载地块图片
    this.imageLoader.preloadTiles(manifest);
  },
  fail: (res) => {
    console.error('Failed to load tiles subpackage:', res);
  }
});
```

**回退机制**：
- 如果分包加载失败：游戏继续运行，使用矢量渲染（仅显示网格线）
- 如果单张地块加载失败：跳过该地块，显示网格线

### Integration Points

**GameState.tileImageMap**：
- 键：`"x,y"`，值：`tileIndex`（0-15）
- 方法：`setTileImage(x, y, index)`, `getTileImage(x, y)`, `clearTileImageMap()`
- 随机化时机：每次 `loadLevel()` 调用时重新生成

**Renderer.drawGrid()**：
- 先绘制地块图片（从 ImageLoader.getImage() 获取）
- 叠加网格线（使用 GameConfig.COLORS.GRID_LINE）
- 回退机制：图片为 null 时仅绘制网格线

**静态层缓存**：
- 地块图片在静态层中绘制一次
- 每帧从 staticCanvas 复制到主画布

### Testing Commands

```bash
# 切分地块图片
cd scripts && npm run split-tiles --input ../path/to/image.png --output ../assets/tiles/

# 验证输出
ls assets/tiles/
cat assets/tiles/tile-manifest.json

# 运行单元测试
npm run test:run tests/unit/split-tiles.test.js
npm run test:run tests/unit/ImageLoader.test.js
```

## ANTI-PATTERNS (THIS PROJECT)

### Critical (WeChat Mini Game)
- **❌ NO hover/mouseover handlers** - Touch-only platform (see Agent.md lines 195-196)
- **❌ NO hover-revealed UI** - Use tap-to-select instead

### Image Assets
- **❌ 不要使用 Web Image API** - 仅使用 wx.createImage()
- **❌ 不要创建多个 wx.createCanvas() 实例** - 画布所有权规则
- **❌ 不要更改 TILE_SIZE** - 必须保持 100×100
- **❌ 不要使用子像素坐标** - 始终使用 Math.round()
- **❌ 不要更改网格线颜色/透明度** - 未经测试可见性

### Rendering
- **❌ Multiple wx.createCanvas() calls** - Single canvas ownership required
- **❌ DPR mismatch** - Ensure canvas.width/height = logical × devicePixelRatio
- **❌ Integer coordinates** - Always Math.round() before drawing

### Architecture (Deviations from Standard)
- **❌ No bundler/build pipeline** - Direct ES module loading (uncommon for production)
- **❌ No type system** - Pure JavaScript (no TypeScript, minimal JSDoc)
- **❌ Config fragmentation** - GameConfig.js + project.config.json + vitest.config.js scattered

### Code Quality
- **❌ No ESLint/Prettier** - Manual code style enforcement
- **❌ Inline callbacks** - Makes testing difficult (e.g., in initializeUiComponents())
- **❌ Magic numbers** - Hardcoded throughout (speed: 4, duration: 150ms, etc.)

## UNIQUE STYLES

### Dual-Target Architecture
- **WeChat Mini Game**: game.js entry, project.config.json, wx.createCanvas()
- **Web Browser**: index.html entry, HTML5 Canvas
- **Platform detection**: `main.js` constructor checks `typeof wx !== 'undefined'`

### Component-Based UI (Progressive Refactor)
- **Old pattern**: Inline rendering in js/Renderer.js (1131 lines)
- **New pattern**: Component classes in js/render/ui/ (Button, Slot, Die, Panel)
- **Transition**: Both Renderer files exist simultaneously - refactoring in progress

### Chinese Localization
- **All UI text in GameConfig.TEXT**: Songti SC font family
- **Dice pips**: Chinese style (1 and 4 are red #c0392b, large central dot)

### Phase-Based State Machine
- **Turn management**: TurnSystem controls phase transitions
- **UI updates**: Main.js updates UI layout on phase changes
- **Event emission**: PHASE_CHANGED event (currently unused in EventTypes)

### EventBus Communication
- **Decoupled systems**: ToastManager, AnimationManager subscribe to events
- **Defensive emission**: `if (this.eventBus) { this.eventBus.emit(...) }`
- **No centralization**: Events scattered (turn logic emits, UI emits, etc.)

## COMMANDS

```bash
# Run tests
npm test              # Watch mode
npm run test:run      # Single run
npm run test:coverage # Generate coverage report
npm run test:ui       # Interactive test UI

# Image Assets
# 切分地块图片
cd scripts && npm run split-tiles --input <path> --output <path>
# 验证输出结构
ls assets/tiles/
cat assets/tiles/tile-manifest.json

# Manual verification (WeChat DevTools)
# Open in WeChat DevTools → Import project → Start simulator
# See Agent.md "Black Screen" section for debugging
```

## NOTES

### File Structure Inconsistencies
- **Two Renderer files**: js/Renderer.js (old, monolithic) vs js/render/Renderer.js (new, component-based) - Likely refactoring in progress
- **Empty directories**: js/base/ (reserved but unused), tests/e2e/ (planned but empty)

### Complexity Hotspots
- **js/main.js**: 974 lines - Monolithic with heavy UI layout (updateUiLayout: 114 lines, initializeUiComponents: 227 lines)
- **js/TurnSystem.js**: 729 lines - Game logic with pathfinding (BFS), LOS (Bresenham), monster AI (priority-based)
- **js/Renderer.js**: 1131 lines - Extensive drawing methods (drawMonsters: 167 lines, drawUI: 179 lines)

### Test Infrastructure
- **80% coverage target** (statements, branches, functions, lines)
- **MockRNG.js**: Deterministic LCG for reproducible tests
- **test-helpers.mjs**: 336 lines - createTestGameState(), setupLevel(), createMockEventBus(), etc.
- **AAA pattern**: Arrange-Act-Assert in all tests

### WeChat Mini Game Constraints
- **Touch-only**: No mouse hover, no cursor interactions
- **Canvas ownership**: Single wx.createCanvas() call (let main.js own it)
- **No DOM APIs**: getBoundingClientRect() may not exist → provide fallback {left: 0, top: 0}

### Performance Optimizations
- **Static layer caching**: Grid, walls, exit drawn once to offscreen canvas
- **Component caching**: Renderer caches UI component instances to avoid GC
- **Viewport transform**: Applied once per frame, not per-element

### Development Workflow
- **No CI/CD**: No GitHub Actions or GitLab CI
- **Manual testing**: WeChat DevTools required for runtime verification
- **Minimal tooling**: Vitest only (no bundler, no linter, no formatter)
