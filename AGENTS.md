# AGENTS.md - 项目知识库 & Agent 操作指南

**项目名称**：画中诡事录 (Records of Strange Events in the Painting)  
**题材**：东方志怪  
**原型**：PNP 桌游 One Card Dungeon  
**技术栈**：JavaScript (ES Modules) + Vitest + Canvas  
**平台**：Web Browser + WeChat Mini Game (微信小游戏)  
**更新日期**：2025-01-30

---

## 项目概述

回合制策略游戏，基于骰子分配机制。玩家将 3 颗能量骰子分配到属性（轻功/速度、攻击/降伏、防御/金钟罩、射程），在网格地图上移动、攻击怪物，通关 12 层画卷关卡。

---

## 目录结构

```
RSEP/
├── js/                    # 游戏引擎主代码
│   ├── core/              # 事件系统 & 类型定义
│   ├── render/            # 渲染 & UI 组件 ⭐ 推荐
│   │   ├── Renderer.js    # 核心渲染类（组件化架构）
│   │   └── ui/            # Button, Slot, Die, Panel 组件
│   ├── libs/              # WeChat adapter, symbol polyfill
│   ├── levels/            # 关卡数据定义
│   └── monsters/          # 怪物类型定义
├── tests/                 # 测试套件
│   ├── integration/       # 功能集成测试
│   ├── fixtures/          # 测试数据 & 场景
│   ├── unit/              # 单元测试
│   ├── mocks/             # MockRNG, test spies
│   └── utils/             # 测试辅助工具
├── scripts/               # 构建脚本
│   └── split-tiles.js     # 地块图片切分工具
├── assets/                # 游戏资源
│   ├── tiles/             # 地块图片
│   └── sprites/           # 精灵图
├── coverage/              # Vitest 覆盖率报告
├── index.html             # Web 浏览器入口
├── game.js                # 微信小游戏入口
├── package.json           # Vitest 依赖配置
├── vitest.config.js       # 测试配置 (80% 覆盖率, jsdom)
└── AGENTS.md              # 本文件
```

---

## 快速定位

| 任务 | 文件位置 | 备注 |
|------|----------|------|
| 游戏主循环 & 阶段 | js/main.js | loop(), update(), render() |
| 回合逻辑 & AI | js/TurnSystem.js | 寻路、战斗、怪物移动 |
| 渲染 | js/render/Renderer.js | ⭐ 组件化渲染（推荐使用） |
| UI 组件 | js/render/ui/ | Button, Slot, Die, Panel |
| 状态结构 | js/GameState.js | 单一 GameState 对象 |
| 配置常量 | js/GameConfig.js | 颜色、文本、尺寸 |
| 事件系统 | js/core/EventBus.js | 发布-订阅模式 |
| 职业系统 | js/ClassSystem.js | 角色职业 & 技能钩子 |
| 地块加载 | js/ImageLoader.js | 预加载 & 缓存地块图片 |
| 测试 | tests/integration/, tests/unit/ | AAA 模式 |

---

## 运行与验证

### 微信开发者工具（主要运行时）

1. 打开微信开发者工具
2. 导入项目文件夹（使用 `project.config.json`）
3. 启动模拟器/预览
4. 确认 `game.js` 运行并创建游戏实例

**快速检查**：
- 应看到 `js/main.js` 的日志，首帧不应为黑屏
- 如果只有初始化日志但无画面，请参阅下方"黑屏调试"章节

### Node 测试（逻辑验证）

```bash
# 运行测试
npm test              # 监听模式
npm run test:run      # 单次运行
npm run test:coverage # 生成覆盖率报告

# 验证脚本
node tests/verification_test.mjs
```

测试内容：
- 初始化 `GameState` 和 `TurnSystem`
- 加载 `Level1`
- 投骰并验证范围
- 运行 `predictDamage` 并验证返回数值

---

## 代码规范

### 模块与导入
- 全部使用 ES Modules (`import` / `export`)
- 相对导入需显式 `.js` 扩展名
- 按领域分组导入：state, config, systems, levels

### 命名
- **类**：PascalCase (`Renderer`, `TurnSystem`, `Component`)
- **文件**：与导出类名一致 (`ClassSystem.js`)
- **方法/变量**：camelCase (`handlePointerDown`, `footworkTotal`)
- **常量**：SCREAMING_SNAKE_CASE（仅在 `GameConfig.js` 中）

### 格式
- 4 空格缩进（非 Tab）
- 必须使用分号
- 函数保持简短（建议 < 50 行）

---

## 设计规范 & 安全区

### 分辨率 & 视口
- **目标分辨率**：750 × 1334（纵向 9:16）
- **视口策略**：
  - **游戏区域**：`SHOW_ALL`（等比缩放，确保完整可见，可能有黑边）
  - **背景层**：填充全屏（允许裁切/溢出）
  - **安全边距**：内容距边缘 ≥ 5%（约 60-120px 垂直，30-60px 水平）

### UI 布局
- **安全区**：所有交互元素（按钮、输入、骰子）和关键信息（HP、关卡）必须在安全区内
- **顶部**：极简信息（关卡/HP/阶段），避免水平溢出
- **底部**：控制区域（骰子池、槽位、动作），多行排列以最大化触控区域
- **层级**：拖拽元素（骰子）必须有最高 Z-index，不被其他 UI 遮挡

---

## 微信小游戏规则（非协商条款）

### 1) Canvas 所有权：单一来源
- 游戏必须渲染到唯一一个 Canvas 对象
- 不要在多处调用 `wx.createCanvas()` 创建主渲染器
- 如果 adapter 创建了 Canvas（如 `js/libs/weapp-adapter.js`），游戏必须复用该 Canvas

**推荐策略**：
- 由 `js/main.js` 拥有 Canvas
- 除非重构游戏以复用 `GameGlobal.canvas`，否则避免导入 adapter

### 2) DPR 感知尺寸（逻辑 vs 设备像素）
- Canvas 上存储：
  - `canvas.logicalWidth`
  - `canvas.logicalHeight`
  - `canvas.devicePixelRatio`
- 尺寸规则：
  - `canvas.width  = Math.floor(logicalWidth  * dpr)`
  - `canvas.height = Math.floor(logicalHeight * dpr)`
- 渲染规则：
  - Renderer 使用逻辑坐标绘制
  - Context 缩放只做一次（避免重复缩放）

### 3) 输入不得依赖 DOM API
- 微信没有 DOM。`getBoundingClientRect()` 可能不存在
- 始终提供回退偏移 `{left: 0, top: 0}`
- 触摸坐标可能是 `clientX/clientY` 或 `x/y`；两者都要支持
- 如果 `canvas.addEventListener` 不存在，回退到 `wx.onTouchStart`

### 4) requestAnimationFrame
- 浏览器中优先使用 `window.requestAnimationFrame`
- 微信中优先使用 `canvas.requestAnimationFrame`（或单一明确的 polyfill）
- 确保 RAF 调度的 Canvas 与绘制的是同一个

---

## Canvas 文字清晰度规范

为确保渲染清晰度（特别是文本），所有 Canvas 绘制坐标**必须**取整：

- **规则**：在将坐标传递给 `ctx` 前，对 `x`, `y`, `width`, `height` 使用 `Math.round()`
- **原因**：小数坐标导致次像素渲染，造成严重模糊

### High-DPI (Retina) 高分屏支持

- **引擎处理**：`Main` 类根据 `devicePixelRatio` 自动设置 Canvas 物理像素并应用 `ctx.scale()`
- **逻辑像素**：编码时统一使用逻辑像素（设计稿尺寸 750×1334），**禁止手动乘以 DPR**
- **依然取整**：高分屏缩放后，`Math.round()` 依然必须

**示例**：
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

## 微信小游戏输入限制

### 仅限触摸交互（无鼠标/悬停）

- **平台**：微信小游戏仅在移动设备运行
- **限制**：
  - ❌ 无鼠标悬停状态
  - ❌ 无基于光标的"预览"交互
  - ❌ 无右键菜单
  - ✅ 仅支持点击、双击、长按、滑动手势

### 设计影响：
- **视觉反馈**：
  - 无法显示网格/按钮的"悬停高亮"
  - 必须使用**点击选择 + 持久高亮**替代
  - 考虑"选中格子发光"或"描边"显示当前选择

- **替代方案**：
  - **单击格子**：显示移动范围（绿色覆盖层）
  - **再次点击**：执行移动
  - **长按**：显示详细属性/信息
  - **滑动职业卡**：切换职业选项

- **无悬停提示**：
  - 用**点击展开信息面板**替代悬停提示
  - 或使用**浮动信息按钮**（ⓘ 图标）显示详情

### 实现检查清单：
- [ ] 不实现任何 `onhover` / `mouseover` 事件处理器
- [ ] 不设计需要悬停才能显示信息的 UI
- [ ] 提供清晰的点击引导（按钮、卡片应看起来可点击）
- [ ] 使用点击选择 + 确认模式

---

## 黑屏问题（根因 + 预防）

### 现象
- 模拟器显示黑屏，但初始化日志出现且逻辑运行

### 根因（微信小游戏常见）
- 多次 `wx.createCanvas()` 调用创建多个 Canvas；渲染发生在未显示的 Canvas 上
- Adapter 创建了第一个（可见）Canvas，游戏渲染到第二个（离屏）Canvas
- DPR 不匹配：绘制坐标与 Canvas 后备尺寸偏离，导致输出看似消失

### 预防检查清单（渲染相关变更合并前使用）
- **Canvas**：
  - 搜索 `wx.createCanvas()` 确认只有一个权威创建路径
  - 确认 `Renderer` 和 RAF 使用同一个 Canvas 对象
- **尺寸**：
  - 确认 `logicalWidth/logicalHeight/devicePixelRatio` 已设置
  - 确认 `canvas.width/height` 等于逻辑尺寸 × DPR
  - 确认渲染器使用逻辑宽高清除/填充
- **输入**：
  - 确认触摸无需 DOM API 即可工作
- **冒烟测试**：
  - 确保每帧绘制一个可见的背景填充
- **逻辑**：
  - `node tests/verification_test.mjs` 通过

### 快速调试流程（渲染）
如果屏幕空白：
1. 确认绘制到哪个 Canvas（在 `js/main.js` 添加一次性初始化日志）
2. 记录 `canvas.width/height`、`logicalWidth/logicalHeight`、`devicePixelRatio`
3. 确保 `Renderer.render()` 使用逻辑尺寸绘制背景填充
4. 确认 RAF 非空且绑定到预期运行时

---

## 渲染架构指南

### 当前架构模式
RSEP 使用**直接 Canvas 绘制**模式。所有 UI 和游戏元素通过 Renderer 类的 draw() 方法直接绘制到 Canvas 上。

#### 关键文件
- **js/render/Renderer.js**: ⭐ 核心渲染类（组件化架构，**推荐使用**）
- **js/AnimationManager.js**: 动画效果渲染（覆盖层）
- **js/ToastManager.js**: 消息提示渲染
- **js/main.js**: 主循环，协调渲染与逻辑更新

#### 渲染层级
1. **静态层**（缓存）：背景、网格、墙壁、出口
2. **动态层**（每帧）：玩家、怪物、可移动提示
3. **UI 层**：头部信息、槽位、骰子、按钮、面板
4. **覆盖层**：动画、提示、转场效果

### 新增 UI 元素流程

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

### 渐进式重构指南

对于现有 Renderer 类，采用渐进式策略：

1. **新功能**：必须提取为可复用的绘制函数或组件
2. **Bug 修复**：仅修复问题，不做架构改动
3. **需求变更**：如果重写某个 UI 区域，顺便提取相关绘制代码为独立函数

**建议优先提取**：
- 按钮绘制代码（多处重复）
- 面板绘制代码
- 圆角矩形绘制函数
- 文本包装和居中工具函数

---

## 地块系统 & 资源

### 地块切分工作流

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

### 压缩指南

根据地块图片的透明度选择压缩格式：

**PNG 格式（透明地块）**：
- 调色板：8-16 色（适合像素艺术）
- 质量：80
- 目标文件大小：50-150KB/地块

**JPEG 格式（不透明地块）**：
- 质量：85
- 目标文件大小：30-100KB/地块

**总大小目标**：16 张地块总大小 2-3MB

### 微信分包策略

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

### 集成点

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

---

## ⚠️ 验证原则（关键）

### ❌ 禁止：过度自动化验证

**指导原则**：
- 所有验证应由用户手动执行
- 不要尝试各种方法自动验证
- 不要对已完成工作过度验证

**禁止行为**：
1. ❌ 不要尝试通过脚本控制微信开发者工具 GUI
2. ❌ 不要编写自动化脚本模拟用户操作
3. ❌ 不要重复运行多个验证命令确认同一件事
4. ❌ 不要尝试搜索和安装第三方 CLI 工具进行自动化验证

**正确做法**：
- ✅ 完成代码修改和文件操作
- ✅ 运行基础验证命令（ls, file, grep）确认文件存在和路径正确
- ✅ 提供清晰的手动验证指南
- ✅ 告知用户在微信开发者工具中需要哪些手动步骤
- ✅ 等待用户反馈后再继续（不要急躁或过度重试）

**原因**：
- 微信开发者工具是 GUI 应用，无法通过命令行控制
- 项目要求仅限手动验证策略
- 过度验证浪费时间、消耗资源，用户已明确要求手动验证

### 手动验证步骤

在标记工作完成前，向用户提供：

1. **文件验证**：
   ```bash
   # 确认文件存在
   ls -la js/YourNewFile.js
   ```

2. **手动测试步骤**：
   - 打开微信开发者工具
   - 点击"编译"或等待自动编译
   - 验证特定视觉元素出现
   - 测试特定交互（点击、拖拽等）

3. **检查内容**：
   - 视觉正确性（颜色、位置、文本）
   - 触摸响应性（按钮能否点击？）
   - 游戏逻辑流程（行为是否符合预期？）

4. **预期问题**：
   - 如果黑屏，检查"黑屏问题"章节
   - 如果触摸不工作，检查 InputManager 坐标转换
   - 如果元素错位，检查视口变换逻辑

---

## 反模式（本项目禁止）

### 关键（微信小游戏）
- **❌ 无 hover/mouseover 处理器** - 仅限触摸平台
- **❌ 无需悬停才显示的 UI** - 使用点击选择替代

### 图片资源
- **❌ 不要使用 Web Image API** - 仅使用 wx.createImage()
- **❌ 不要创建多个 wx.createCanvas() 实例** - 画布所有权规则
- **❌ 不要更改 TILE_SIZE** - 必须保持 100×100
- **❌ 不要使用子像素坐标** - 始终使用 Math.round()

### 渲染
- **❌ 多次 wx.createCanvas() 调用** - 需要单一画布所有权
- **❌ DPR 不匹配** - 确保 canvas.width/height = 逻辑尺寸 × devicePixelRatio
- **❌ 整数坐标** - 绘制前始终 Math.round()

### 架构
- **❌ 无打包器/构建流水线** - 直接 ES 模块加载
- **❌ 无类型系统** - 纯 JavaScript（无 TypeScript，最少 JSDoc）
- **❌ 配置分散** - GameConfig.js + project.config.json + vitest.config.js 分散

### 代码质量
- **❌ 无 ESLint/Prettier** - 手动代码风格强制
- **❌ 内联回调** - 使测试困难（如 initializeUiComponents()）
- **❌ 魔法数字** - 到处硬编码（speed: 4, duration: 150ms 等）

---

## 独特风格

### 双目标架构
- **微信小游戏**：game.js 入口, project.config.json, wx.createCanvas()
- **Web 浏览器**：index.html 入口, HTML5 Canvas
- **平台检测**：`main.js` 构造函数检查 `typeof wx !== 'undefined'`

### 组件化 UI（渐进重构）
- **推荐模式**：js/render/Renderer.js + js/render/ui/ 组件
- **过渡状态**：持续重构中，新代码应使用组件化架构

### 中文本地化
- **所有 UI 文本在 GameConfig.TEXT**：宋体 SC 字体
- **骰子点数**：中式风格（1 和 4 为红色 #c0392b，大居中点）

### 阶段状态机
- **回合管理**：TurnSystem 控制阶段过渡
- **UI 更新**：Main.js 在阶段变化时更新 UI 布局
- **事件发射**：PHASE_CHANGED 事件（目前在 EventTypes 中未使用）

### EventBus 通信
- **解耦系统**：ToastManager, AnimationManager 订阅事件
- **防御性发射**：`if (this.eventBus) { this.eventBus.emit(...) }`
- **无集中化**：事件分散（回合逻辑发射，UI 发射等）

### Git 提交规范
- **语言**：必须使用**中文**编写提交信息 (Commit Message)。
- **推送**：每次 `git commit` 后，必须紧接着执行 `git push` 将变更推送到远程仓库。
- **流程**：`git add .` → `git commit -m "..."` → `git push`

---

## 常用命令

```bash
# 运行测试
npm test              # 监听模式
npm run test:run      # 单次运行
npm run test:coverage # 生成覆盖率报告
npm run test:ui       # 交互式测试 UI

# 图片资源
# 切分地块图片
cd scripts && npm run split-tiles --input <path> --output <path>
# 验证输出结构
ls assets/tiles/
cat assets/tiles/tile-manifest.json

# 手动验证（微信开发者工具）
# 打开微信开发者工具 → 导入项目 → 启动模拟器
# 黑屏调试请参阅"黑屏问题"章节
```

---

## 备注

### 复杂度热点
- **js/main.js**: ~974 行 - 单体，包含大量 UI 布局代码
- **js/TurnSystem.js**: ~729 行 - 游戏逻辑、寻路 (BFS)、视线 (Bresenham)、怪物 AI
- **js/render/Renderer.js**: 组件化渲染器

### 测试基础设施
- **80% 覆盖率目标**（语句、分支、函数、行）
- **MockRNG.js**: 确定性 LCG 用于可重现测试
- **test-helpers.mjs**: 测试辅助函数
- **AAA 模式**: 所有测试采用 Arrange-Act-Assert

### 性能优化
- **静态层缓存**: 网格、墙壁、出口绘制一次到离屏画布
- **组件缓存**: Renderer 缓存 UI 组件实例以避免 GC
- **视口变换**: 每帧应用一次，非每元素

### 开发工作流
- **无 CI/CD**: 无 GitHub Actions 或 GitLab CI
- **手动测试**: 需要微信开发者工具进行运行时验证
- **最少工具**: 仅 Vitest（无打包器、无 linter、无格式化器）
