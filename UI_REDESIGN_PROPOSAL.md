# UI 界面重新设计方案
**基于**：《画中诡事录》游戏美术风格定义 v1.0
**风格**：Crisp HD-2D Tactics Pixel Art
**原则**：Function-First + AI-Corrupted + Touch-Friendly

---

## 1. 当前 UI 问题分析

### 1.1 与美术风格定义的冲突

| 问题类别 | 当前实现 | 美术要求 | 违反点 |
|---------|---------|---------|--------|
| **边框样式** | 圆滑矢量边框 | 必须使用像素阶梯边框 | ❌ 严重违规 |
| **字体** | Arial 等系统字体 | 必须使用点阵字体 | ❌ 严重违规 |
| **颜色** | 渐变、阴影 | 必须使用纯平涂 | ❌ 中度违规 |
| **装饰** | 现代化矢量 UI | 必须呈现为"画出来的像素框体" | ❌ 中度违规 |
| **伤害数字** | 可能使用粒子特效 | 必须清晰可读，无需特效 | ⚠️ 待确认 |

### 1.2 紧急修复优先级

**P0 - 必须立即修复**（功能可用性）：
1. ❌ **字体替换**：Arial → 点阵字体（Bitmap Font）
2. ❌ **边框重构**：圆滑矢量 → 像素阶梯边框

**P1 - 高优先级**（视觉一致性）：
1. ⚠️ **去除渐变**：所有渐变色改为纯平涂
2. ⚠️ **去除动态阴影**：canvas.shadowBlur 改为固定阴影

**P2 - 中优先级**（视觉优化）：
1. ⚠️ **装饰简化**：去除不必要的装饰性元素
2. ⚠️ **检查伤害数字**：确保使用像素字体

---

## 2. UI 组件重新设计规范

### 2.1 全局像素绘制规则

#### 2.1.1 像素阶梯边框（Pixel Stepped Edges）

**规则**：
- ✅ 所有边框、分隔线、圆角使用像素阶梯
- ✅ 禁止平滑矢量圆角（arc(), quadraticCurveTo()）
- ✅ 禁止 1px 无限细线
- ✅ 阶梯高度：2-4px

**实现示例**：
```javascript
// ❌ 错误：圆滑矢量边框
ctx.arc(x, y, r, 0, Math.PI * 2);
ctx.stroke();

// ✅ 正确：像素阶梯边框
function drawPixelSteppedRect(ctx, x, y, w, h, borderWidth = 2) {
    ctx.fillRect(x, y, w, h);  // 填充

    // 绘制像素阶梯边框（四角）
    const stepSize = 3;
    const stepColor = lighterColor(fillColor, 1);  // 比填充色浅一级

    // 左上角
    ctx.fillStyle = stepColor;
    ctx.fillRect(x, y, stepSize, stepSize);
    ctx.fillRect(x, y + stepSize, stepSize, borderWidth, h - stepSize * 2);
    ctx.fillRect(x + stepSize, y, w - stepSize * 2, stepSize, borderWidth);

    // 右下角（深色阶梯）
    ctx.fillStyle = darkerColor(fillColor, 2);  // 比填充色深两级
    ctx.fillRect(x + w - stepSize, y, stepSize, h - stepSize * 2);
    ctx.fillRect(x + w - stepSize * 2, y + h - stepSize, stepSize, stepSize);
}
```

#### 2.1.2 点阵字体规范

**规则**：
- ✅ 必须使用点阵字体（Bitmap Font）或像素友好的矢量字体
- ✅ 禁止使用系统默认字体（Arial / 黑体 / 苹方等）
- ✅ 禁止使用抗锯齿的平滑字体
- ✅ 字体渲染必须清晰、高对比
- ✅ 文本像素对齐（避免 sub-pixel blur）

**推荐字体方案**：
1. **位图字体**（最佳）：
   - 优点：完美像素对齐、风格统一、专业感强
   - 缺点：需要字体文件、增加项目体积
   - 实现：使用 `bitmapFont` 库或自定义加载

2. **像素友好矢量字体**（次优）：
   - 推荐：Zpix、Unscii、VCR OSD Mono
   - 优点：无需字体文件、加载简单
   - 缺点：渲染质量略低于位图字体
   - 实现：CSS `@font-face` 加载，Canvas `ctx.font` 使用

**当前 GameConfig 需要修改**：
```javascript
// ❌ 错误：当前使用系统字体
TEXT = {
    HP: '道行',
    FOOTWORK: '轻功',
    // ...
}
ctx.font = `bold 32px "Songti SC"`;  // 系统字体，抗锯齿

// ✅ 正确：使用点阵字体
TEXT = {
    HP: '道行',
    FOOTWORK: '轻功',
    // ...
}
// 方案 1：位图字体
ctx.font = `bold 32px "PressStart2P"`;  // 点阵字体

// 方案 2：像素友好矢量
ctx.font = `bold 32px "Zpix"`;  // 像素友好的矢量
```

#### 2.1.3 纯平涂色（Flat Color）

**规则**：
- ✅ 禁止渐变（createLinearGradient(), createRadialGradient()）
- ✅ 禁止动态光照（实时阴影、Bloom）
- ✅ 使用固定色阶（3-4 个色阶）
- ✅ 墙体顶面亮度差固定（顶面浅 1 级，正面深 1 级）

**色彩方案**：
```javascript
// ❌ 错误：使用渐变
const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
gradient.addColorStop(0, '#1a1a2e');
gradient.addColorStop(1, '#16213e');
ctx.fillStyle = gradient;

// ✅ 正确：纯平涂色
ctx.fillStyle = '#1a1a2e';  // 纯色填充

// ✅ 墙体光照模拟（固定色阶）
const topFaceColor = '#2c3e50';    // 顶面（浅一级）
const sideFaceColor = '#1a1a2e';   // 侧面（基准色）
const bottomFaceColor = '#0f0f1c';  // 底面（深一级）

// 墙体顶面
ctx.fillStyle = topFaceColor;
ctx.fillRect(x, y, w, h);

// 墙体正面（深色阶梯）
ctx.fillStyle = darkerColor(sideFaceColor, 1);
ctx.fillRect(x, y + h, w, 6);  // 底部深色阶梯

// 角色脚下的阴影（固定小圆形）
ctx.fillStyle = darkerColor(sideFaceColor, 2);
ctx.beginPath();
ctx.ellipse(x + w / 2, y + h + 4, 6, 3);
ctx.fill();
```

---

## 3. 各组件重新设计

### 3.1 头部面板（HeaderPanel）

#### 3.1.1 设计目标
- 显示等级、生命值、阶段指示器
- **风格**：功能性强、信息清晰、像素边框
- **布局**：顶部固定，不干扰游戏区域

#### 3.1.2 当前实现问题
```javascript
// 当前代码问题：
- 使用圆滑边框（quadraticCurveTo）
- 使用阴影效果（shadowBlur）
- 可能使用系统字体
```

#### 3.1.3 重新设计规范

**尺寸规格**：
- 宽度：设计稿 750px 宽度
- 高度：80px（固定顶部栏）
- 边距：左右各 20px

**像素边框设计**：
- 外框：2px 阶梯像素（#d4af37 金色）
- 内框：1px 实线（#f0f0f0 白色）
- 背景色：#16213e 深蓝色

**阶段指示器设计**：
- 3 个图标：骰子、剑、恶魔
- 图标尺寸：24×24px（像素清晰）
- 图标颜色：#d4af37 金色
- 激活状态：固定阴影（非动态光晕）
- 连接线：1px 实线（#d4af37）

**生命值显示**：
- 字体：点阵字体（32px）
- 颜色：#f0f0f0 白色
- 低血警告：低于 30% 时显示红色（#e74c3c）
- 背景面板：半透明黑色（alpha: 0.6）

**布局示意**：
```
┌─────────────────────────────────────────────────────────────────────┐
│ 道行 5 / 10    [🎲]───[⚔️]───[👿]    │
└─────────────────────────────────────────────────────────────────────┘
    (HP 显示)         (当前阶段高亮)
```

#### 3.1.4 实现代码规范

```javascript
class HeaderPanel extends Component {
    draw(ctx) {
        // ✅ 使用像素阶梯边框
        const x = Math.round(this.x);
        const y = Math.round(this.y);
        const w = Math.round(this.width);
        const h = Math.round(this.height);

        // 背景填充（纯平涂，无渐变）
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(x, y, w, h);

        // 绘制像素阶梯边框（外框）
        this.drawPixelSteppedBorder(ctx, x, y, w, h, '#d4af37', 2);

        // 绘制内框（1px 实线）
        ctx.strokeStyle = '#f0f0f0';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);

        // ✅ 使用点阵字体显示 HP
        const hpText = `${this.hp} / ${this.maxHp}`;
        const hpColor = this.hp < this.maxHp * 0.3 ? '#e74c3c' : '#f0f0f0';

        ctx.font = `bold 32px "Zpix"`;  // 点阵字体
        ctx.fillStyle = hpColor;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(hpText, x + w - 10, y + h / 2);

        // ✅ 阶段指示器图标（固定阴影，无光晕）
        this.drawPhaseIcons(ctx, x, y, w, h);
    }

    drawPixelSteppedBorder(ctx, x, y, w, h, color, stepHeight) {
        // 实现像素阶梯边框逻辑（见 2.1.1）
        // ...
    }

    drawPhaseIcons(ctx, x, y, w, h) {
        // ✅ 绘制 3 个图标（无动态光晕）
        // 当前激活图标显示固定阴影
        // ...
    }
}
```

---

### 3.2 骰子组件（DieComponent）

#### 3.2.1 设计目标
- 显示 3 颗能量骰子
- **风格**：像素清晰、可拖拽、状态区分明确
- **约束**：手指触摸精度、拖拽视觉反馈

#### 3.2.2 当前实现问题
```javascript
// 当前代码问题：
- 圆滑边框（quadraticCurveTo）
- 阴影效果（shadowBlur）
- 中文骰子点数可能使用系统字体
```

#### 3.2.3 重新设计规范

**尺寸规格**：
- 骰子尺寸：64×64px（高清输出）
- 点数尺寸：64×64px（与骰子同大）
- 点子尺寸：16×16px（可缩放至 20×20px）
- 骰子间距：12px（触摸友好的最小间距）

**中文骰子点数规则**：
- **1 和 4**：红色 #c0392b
- **其他数值**：墨色 #1a1a2e
- **点 1**：中央大点（16px，其他 8px）
- **点位置**：传统骰子布局（四角 + 中心）

**骰子状态设计**：
- **正常**：白色背景（#f0f0f0），黑色点数
- **选中**：金色边框（#d4af37），轻微发光（固定阴影）
- **拖拽中**：放大 1.2 倍，半透明（alpha: 0.7）
- **保留**：金色高亮边框（#d4af37），脉冲动画

**像素边框规范**：
- 正常状态：2px 阶梯像素（#1a1a2e）
- 选中状态：3px 阶梯像素（#d4af37）
- 内部：无边框

**布局示意**：
```
┌──────┐ ┌──────┐ ┌──────┐
│ ·    │ │  ··  │ │      │
│      │ │  ··  │ │   ·  │
│   ·· │ │   ·· │ │   ·· │
│      │ │      │ │      │
└──────┘ └──────┘ └──────┘
  (d1)     (d2)     (d3)
```

#### 3.2.4 实现代码规范

```javascript
class DieComponent extends Component {
    draw(ctx) {
        const x = Math.round(this.x);
        const y = Math.round(this.y);
        const size = Math.round(this.width);  // 64×64

        // ✅ 背景填充（纯平涂）
        const bgColor = this.isDragging ? 'rgba(242, 232, 219, 0.7)' :
                           this.isSaved   ? 'rgba(242, 199, 58, 0.9)' :
                           '#f0f0f0';
        ctx.fillStyle = bgColor;
        ctx.fillRect(x, y, size, size);

        // ✅ 像素阶梯边框
        const borderColor = this.isSaved ? '#d4af37' : '#1a1a2e';
        const borderWidth = this.isSaved ? 3 : 2;
        this.drawPixelSteppedBorder(ctx, x, y, size, size, borderColor, borderWidth);

        // ✅ 绘制点数（点阵字体）
        ctx.font = `bold ${size}px "Zpix"`;  // 点阵字体

        const pipColor = (this.value === 1 || this.value === 4) ? '#c0392b' : '#1a1a2e';
        const textColor = '#1a1a2e';

        // 绘制点子
        this.drawPips(ctx, x, y, size, this.value, pipColor);

        // 绘制点数（居中）
        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.value.toString(), x + size / 2, y + size / 2);
    }

    drawPips(ctx, x, y, size, value, pipColor) {
        // ✅ 像素点数绘制（传统布局）
        const positions = this.getPipPositions(value);
        const pipSize = (value === 1) ? 16 : 8;  // 1 点大，其他小

        ctx.fillStyle = pipColor;
        for (const [px, py] of positions) {
            ctx.fillRect(x + px, y + py, pipSize, pipSize);
        }
    }

    drawPixelSteppedBorder(ctx, x, y, w, h, color, stepHeight) {
        // 实现像素阶梯边框
        // ...
    }
}
```

---

### 3.3 属性槽位（SlotComponent）

#### 3.3.1 设计目标
- 显示 4 个属性：轻功、降魔、金钟罩、射程
- **风格**：信息清晰、可交互、状态区分明确
- **约束**：拖拽目标、骰子分配反馈

#### 3.3.2 重新设计规范

**尺寸规格**：
- 槽位尺寸：80×80px
- 槽位间距：16px
- 边框厚度：3px（未分配）/ 4px（已分配）

**属性颜色编码**：
- **轻功**：青色 #1abc9c（alpha: 0.2）
- **降魔**：红色 #e74c3c（alpha: 0.2）
- **金钟罩**：蓝色 #3498db（alpha: 0.2）
- **射程**：紫色 #9b59b6（alpha: 0.2）

**槽位状态设计**：
- **空槽**：半透明背景（alpha: 0.1）
- **已分配**：边框加粗（3px → 4px）
- **拖拽悬停**：边框亮色（提亮 1 级）

**布局示意**：
```
┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐
│ 轻功 │ │ 降魔 │ │金钟罩 │ │ 射程 │
│  2   │ │  5   │ │  3   │ │  4   │
└──────┘ └──────┘ └──────┘ └──────┘
 (footwork) (subjugation) (goldenBell)   (range)
```

#### 3.3.3 实现代码规范

```javascript
class SlotComponent extends Component {
    draw(ctx) {
        const x = Math.round(this.x);
        const y = Math.round(this.y);
        const w = Math.round(this.width);  // 80×80
        const h = Math.round(this.height);

        // ✅ 背景填充（半透明平涂）
        const colors = {
            footwork: 'rgba(26, 187, 156, 0.2)',    // 青色
            subjugation: 'rgba(231, 76, 60, 0.2)',   // 红色
            goldenBell: 'rgba(52, 152, 219, 0.2)',  // 蓝色
            range: 'rgba(155, 89, 182, 0.2)'        // 紫色
        };

        ctx.fillStyle = colors[this.type];
        ctx.fillRect(x, y, w, h);

        // ✅ 像素阶梯边框（根据状态调整）
        const borderColor = '#d4af37';
        const borderWidth = this.hasDie ? 4 : 3;

        // 外框
        this.drawPixelSteppedBorder(ctx, x, y, w, h, borderColor, 2);

        // 如果已分配，加粗内框
        if (this.hasDie) {
            ctx.strokeStyle = borderColor;
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
        }

        // ✅ 属性标签（点阵字体）
        const labels = {
            footwork: '轻功',
            subjugation: '降魔',
            goldenBell: '金钟罩',
            range: '射程'
        };

        ctx.font = `bold 24px "Zpix"`;  // 点阵字体
        ctx.fillStyle = '#f0f0f0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labels[this.type], x + w / 2, y + h / 2);

        // ✅ 已分配骰子值（点阵字体）
        if (this.hasDie) {
            ctx.fillStyle = '#f0f0f0';
            ctx.font = `bold 20px "Zpix"`;
            ctx.fillText(this.current.toString(), x + w / 2, y + h / 2);
        }
    }
}
```

---

### 3.4 按钮组件（ButtonComponent）

#### 3.4.1 设计目标
- 主要/次要操作按钮
- **风格**：像素边框、点阵字体、状态清晰
- **约束**：触摸友好的最小点击区域（44×44px）

#### 3.4.2 重新设计规范

**尺寸规格**：
- 主按钮：120×44px
- 次要按钮：100×36px
- 最小点击区域：44×44px（触摸友好）
- 边距：按钮间距 12px

**按钮样式**：
- **主按钮**：金色背景（#d4af37），深色文字（#1a1a2e）
- **次要按钮**：深蓝背景（#0f3460），浅色文字（#f0f0f0）
- **禁用状态**：灰色背景（#7f8c8d），灰色文字（#999999）

**像素边框规范**：
- 正常状态：3px 阶梯像素（#d4af37）
- 禁用状态：2px 阶梯像素（#7f8c8d）
- **按下状态**：按下时内缩 1px（模拟 3D 效果）

**布局示意**：
```
┌──────────┐  ┌──────────┐
│  开始     │  │  放弃     │
│  (主按钮) │  │  (次要按钮) │
└──────────┘  └──────────┘
```

#### 3.4.3 实现代码规范

```javascript
class ButtonComponent extends Component {
    draw(ctx) {
        const x = Math.round(this.x);
        const y = Math.round(this.y);
        const w = Math.round(this.width);
        const h = Math.round(this.height);

        // ✅ 背景填充（纯平涂）
        const bgColor = this.enabled ?
                           (this.primary ? '#d4af37' : '#0f3460') :
                           '#7f8c8d';
        ctx.fillStyle = bgColor;
        ctx.fillRect(x, y, w, h);

        // ✅ 像素阶梯边框
        const borderColor = this.enabled ? '#d4af37' : '#7f8c8d';
        const borderWidth = this.enabled ? 3 : 2;

        // 外框
        this.drawPixelSteppedBorder(ctx, x, y, w, h, borderColor, borderWidth);

        // 按下时内缩 1px
        if (this.pressed) {
            ctx.strokeStyle = darkerColor(bgColor, 2);
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
        }

        // ✅ 按钮文字（点阵字体）
        const textColor = this.enabled ? '#1a1a2e' : '#999999';
        ctx.font = `bold ${this.fontSize}px "Zpix"`;  // 点阵字体
        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.label, x + w / 2, y + h / 2);
    }
}
```

---

### 3.5 伤害数字（Damage Numbers）

#### 3.5.1 设计目标
- 战斗反馈显示
- **风格**：清晰可读、瞬间显示、无需粒子特效
- **约束**：高对比度、像素对齐

#### 3.5.2 重新设计规范

**尺寸规格**：
- 字体大小：24px（可缩放至 28px）
- 动画持续时间：600ms（消失）
- 动画方式：上浮（y -= 2px/帧）

**颜色编码规则**（强制）：
- **玩家受击伤害**：红色（#e74c3c）
- **怪物受击伤害**：黄色（#f1c40f）或白色（#f0f0f0）
- **治疗/增益**：绿色（#2ecc71）
- **伤害数字前缀**：显示 "+" 或 "-"

**实现示例**：
```javascript
// ✅ 正确：清晰像素字体伤害数字
function showDamageNumber(ctx, x, y, value, isPlayerDamage) {
    const color = isPlayerDamage ? '#e74c3c' : '#f1c40f';
    const prefix = value < 0 ? '-' : '+';
    const text = `${prefix}${Math.abs(value)}`;

    ctx.font = `bold 24px "Zpix"`;  // 点阵字体
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 轻微上浮动画（无需粒子特效）
    let offsetY = 0;
    const duration = 20;
    const frameTime = 30;

    for (let i = 0; i < duration; i++) {
        ctx.fillText(text, x, y - offsetY);
        offsetY -= 2;  // 上浮 2px/帧
    }

    // ❌ 错误：使用粒子特效、Bloom
    // ctx.shadowBlur = 10;
    // ctx.shadowColor = color;
    // createParticles(x, y, color);
}
```

---

### 3.6 Toast 消息提示

#### 3.6.1 设计目标
- 游戏通知显示
- **风格**：功能性强、信息清晰、像素边框
- **约束**：不遮挡游戏区域、自动消失

#### 3.6.2 重新设计规范

**尺寸规格**：
- 背景尺寸：设计稿宽度 - 40px
- 高度：自适应内容（最小 40px）
- 边距：左右各 20px，底部 10px

**消息类型颜色**：
- **info**：灰色背景（#16213e），白色文字
- **success**：绿色背景（#2ecc71），白色文字
- **warning**：橙色背景（#f39c12），白色文字
- **error**：红色背景（#e74c3c），白色文字
- **special**：紫色背景（#9b59b6），金色文字

**像素边框规范**：
- 外框：2px 阶梯像素（根据消息类型调整）
- 消息图标：24×24px（可选）
- 动画：上浮 + 淡出（800ms）

**布局示意**：
```
┌──────────────────────────────────────────────────────────┐
│ [i] 无法瞄准目标！                                  │
│  (警告消息，像素阶梯边框)                      │
└──────────────────────────────────────────────────────────┘
```

#### 3.6.3 实现代码规范

```javascript
showToast(ctx, message, type) {
    const x = Math.round(this.x);
    const y = Math.round(this.y);

    // ✅ 背景填充（纯平涂）
    const colors = {
        info: '#16213e',
        success: '#2ecc71',
        warning: '#f39c12',
        error: '#e74c3c',
        special: '#9b59b6'
    };

    const bgColor = colors[type] || '#16213e';
    ctx.fillStyle = bgColor;
    ctx.fillRect(x, y, this.width, this.height);

    // ✅ 像素阶梯边框
    const borderColor = lighterColor(bgColor, 2);
    this.drawPixelSteppedBorder(ctx, x, y, this.width, this.height, borderColor, 2);

    // ✅ 消息文字（点阵字体）
    ctx.font = `bold 24px "Zpix"`;  // 点阵字体
    ctx.fillStyle = '#f0f0f0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(message, x + this.width / 2, y + this.height / 2);

    // ✅ 图标（可选，无光晕）
    if (type === 'warning' || type === 'error') {
        this.drawWarningIcon(ctx, x + 10, y + 10);
    }
}
```

---

### 3.7 面板组件（PanelComponent）

#### 3.7.1 设计目标
- 通用面板容器
- **风格**：像素边框、双线设计、无渐变

#### 3.7.2 重新设计规范

**尺寸规格**：
- 外边框：4px 金色边框（#d4af37）
- 内边框：1px 浅色边框（#d7ccc8'）
- 内边距：5px
- 标题高度：32px

**像素边框规范**：
- 外框：4px 实线（金色）
- 内框：1px 实线（浅棕色）
- 标题分隔线：1px 实线

**布局示意**：
```
┌─────────────────────────────────────────┐
│ 属性分配                           │
├─────────────────────────────────────────┤
│ [标题区域]                        │
│                                  │
│                                  │
└─────────────────────────────────────────┘
  (双线像素边框)
```

#### 3.7.3 实现代码规范

```javascript
class PanelComponent extends Component {
    draw(ctx, x, y, w, h, title) {
        const x = Math.round(this.x);
        const y = Math.round(this.y);

        // ✅ 背景填充（纯平涂）
        ctx.fillStyle = '#16213e';
        ctx.fillRect(x, y, w, h);

        // ✅ 外框：4px 像素阶梯边框（金色）
        this.drawPixelSteppedBorder(ctx, x, y, w, h, '#d4af37', 4);

        // ✅ 内框：1px 实线（浅棕色）
        ctx.strokeStyle = '#d7ccc8';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);

        // ✅ 标题分隔线（1px 实线）
        if (title) {
            ctx.beginPath();
            ctx.moveTo(x + 5, y + 40);
            ctx.lineTo(x + w - 5, y + 40);
            ctx.stroke();
        }

        // ✅ 标题（点阵字体）
        ctx.font = `bold 16px "Zpix"`;  // 点阵字体
        ctx.fillStyle = '#f0f0f0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, x + w / 2, y + 28);
    }
}
```

---

## 4. GameConfig 修改清单

### 4.1 字体配置更新

**当前（需要移除）**：
```javascript
TEXT = {
    HP: '道行',
    FOOTWORK: '轻功',
    SUBJUGATION: '降魔',
    GOLDEN_BELL: '金钟罩',
    RANGE: '射程',
    // ...
}
```

**更新后（推荐）**：
```javascript
// ✅ 正确：使用点阵字体配置
FONTS = {
    PRIMARY: 'Zpix',          // 点阵字体
    UI: 'Zpix 16',         // UI 小号
    DAMAGE: 'Zpix 24'        // 伤害数字
    LARGE: 'Zpix 32'         // 标题
};

TEXT = {
    HP: '道行',
    FOOTWORK: '轻功',
    SUBJUGATION: '降魔',
    GOLDEN_BELL: '金钟罩',
    RANGE: '射程',
    // ...
};
```

### 4.2 颜色配置优化

**移除渐变相关颜色**：
```javascript
// ❌ 错误：定义渐变色
COLORS = {
    PRIMARY_GRADIENT_START: '#d4af37',
    PRIMARY_GRADIENT_END: '#f1c40f',
    // ...
}

// ✅ 正确：使用纯平涂色
COLORS = {
    PRIMARY: '#d4af37',      // 金色（纯平涂）
    FOOTWORK: '#1abc9c',     // 青色（纯平涂）
    ATTACK: '#e74c3c',      // 红色（纯平涂）
    DEFENSE: '#3498db',     // 蓝色（纯平涂）
    RANGE: '#9b59b6',      // 紫色（纯平涂）
    UI_PANEL: '#16213e',     // 深蓝（纯平涂）
    TEXT: '#f0f0f0',       // 白色（纯平涂）
    // ...
};
```

### 4.3 墙体渲染颜色配置

**固定色阶定义**：
```javascript
WALL_COLORS = {
    TOP_FACE: '#2c3e50',      // 顶面（浅一级）
    SIDE_FACE: '#1a1a2e',    // 侧面（基准色）
    BOTTOM_FACE: '#0f0f1c',  // 底面（深一级）
    SHADOW: '#0f141c'          // 角色阴影（固定深两色）
};

// 使用方法
ctx.fillStyle = WALL_COLORS.TOP_FACE;
ctx.fillRect(x, y, w, h - 6);  // 顶面

ctx.fillStyle = darkerColor(WALL_COLORS.SIDE_FACE, 1);
ctx.fillRect(x, y + h - 6, w, 6);  // 底部深色阶梯

// 角色阴影（固定小圆形）
ctx.fillStyle = WALL_COLORS.SHADOW;
ctx.beginPath();
ctx.ellipse(x + w / 2, y + h + 4, 6, 3);
ctx.fill();
```

---

## 5. 实施优先级与时间表

### 5.1 第一阶段（P0 - 紧急修复）

**目标**：确保功能可用性和视觉一致性

| 任务 | 优先级 | 预计工时 | 依赖 |
|------|--------|----------|------|
| ✅ 创建像素边框工具函数 | P0 | 2 小时 | 无 |
| ✅ 引入点阵字体（Zpix） | P0 | 4 小时 | 字体文件 |
| ✅ 修改 GameConfig | P0 | 1 小时 | 配置更新 |
| ✅ 重构 HeaderPanel | P0 | 3 小时 | 像素边框 |
| ✅ 重构 DieComponent | P0 | 4 小时 | 像素边框 + 点阵字体 |

**总计**：14 小时

### 5.2 第二阶段（P1 - 高优先级）

**目标**：视觉一致性提升

| 任务 | 优先级 | 预计工时 | 依赖 |
|------|--------|----------|------|
| ⚠️ 重构 SlotComponent | P1 | 2 小时 | 第一阶段完成 |
| ⚠️ 重构 ButtonComponent | P1 | 2 小时 | 第一阶段完成 |
| ⚠️ 重构 PanelComponent | P1 | 1 小时 | 第一阶段完成 |
| ⚠️ 重构 ToastManager | P1 | 2 小时 | 第一阶段完成 |
| ⚠️ 更新伤害数字显示 | P1 | 1 小时 | 第一阶段完成 |
| ⚠️ 移除所有渐变 | P1 | 3 小时 | 逐文件检查 |

**总计**：11 小时

### 5.3 第三阶段（P2 - 中优先级）

**目标**：视觉优化和细节完善

| 任务 | 优先级 | 预计工时 | 依赖 |
|------|--------|----------|------|
| 📐 装饰像素细节（墙体阴影） | P2 | 3 小时 | 第一阶段完成 |
| 📐 添加 UI 动画（上浮、淡出） | P2 | 2 小时 | 第一阶段完成 |
| 📐 移除动态光效（shadowBlur） | P2 | 2 小时 | 第一阶段完成 |
| 📐 颜色统一性检查 | P2 | 1 小时 | 视觉评审 |

**总计**：8 小时

---

## 6. 总结与验收标准

### 6.1 成功标准

✅ **像素风格合规性**：
- [ ] 所有边框使用像素阶梯（无圆滑矢量）
- [ ] 所有文本使用点阵字体（无系统默认字体）
- [ ] 所有颜色使用纯平涂（无渐变）
- [ ] 所有坐标取整（Math.round()）
- [ ] 无动态阴影/光效（无 shadowBlur）

✅ **功能可用性**：
- [ ] 文字清晰可读（高对比度）
- [ ] 伤害数字瞬间显示（无延迟）
- [ ] 触摸区域足够大（最小 44×44px）
- [ ] 状态区分明确（选中/禁用/拖拽）

✅ **美术风格一致性**：
- [ ] 遵循 Crisp HD-2D 风格
- [ ] 墙体顶面/侧面/阴影符合规范
- [ ] 骰子遵循传统中文样式
- [ ] 角色/怪物夸张比例

### 6.2 关键检查点

**代码提交前必须检查**：
1. ✅ `ctx.font` 使用点阵字体（Zpix 或 PressStart2P）
2. ✅ 无 `ctx.shadowBlur` 调用
3. ✅ 无 `ctx.createLinearGradient()` 或 `ctx.createRadialGradient()`
4. ✅ 所有 `arc()` 调用替换为像素阶梯矩形
5. ✅ 所有 `quadraticCurveTo()` 替换为直线+像素阶梯
6. ✅ 所有坐标使用 `Math.round()`

**禁止提交**：
- ❌ 系统默认字体（Arial）
- ❌ 圆滑边框
- ❌ 渐变背景
- ❌ 动态阴影

---

## 7. 附录：像素阶梯边框参考实现

### 7.1 标准阶梯边框函数

```javascript
/**
 * 绘制像素阶梯边框（Pixel Stepped Border）
 * 符合《画中诡事录》美术风格定义
 *
 * @param {CanvasRenderingContext2D} ctx - Canvas 上下文
 * @param {number} x - 左上角 X 坐标
 * @param {number} y - 左上角 Y 坐标
 * @param {number} w - 宽度
 * @param {number} h - 高度
 * @param {string} borderColor - 边框颜色
 * @param {number} borderWidth - 边框厚度（通常 2-4px）
 */
function drawPixelSteppedBorder(ctx, x, y, w, h, borderColor, borderWidth = 2) {
    // 背景已填充，直接绘制边框

    const stepSize = 3;
    const darkerColor = (c, amount) => {
        const num = parseInt(c.slice(1), 16);
        const r = Math.max(0, ((num >> 8) & 0xFF) - amount);
        const g = Math.max(0, ((num >> 16) & 0xFF) - amount);
        const b = Math.max(0, (num & 0xFF) - amount);
        return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    };
    const lighterColor = (c, amount) => {
        const num = parseInt(c.slice(1), 16);
        const r = Math.min(255, ((num >> 8) & 0xFF) + amount);
        const g = Math.min(255, ((num >> 16) & 0xFF) + amount);
        const b = Math.min(255, (num & 0xFF) + amount);
        return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    };

    ctx.fillStyle = borderColor;
    ctx.fillRect(x, y, w, borderWidth);  // 上边框
    ctx.fillRect(x, y, w, h, borderWidth);   // 左边框
    ctx.fillRect(x, y + h - borderWidth, w, borderWidth);  // 下边框
    ctx.fillRect(x, y, w, borderWidth, h);     // 右边框

    // 四角像素阶梯（浅色阶梯）
    const lightColor = lighterColor(borderColor, 1);
    ctx.fillStyle = lightColor;
    ctx.fillRect(x, y, stepSize, stepSize);                    // 左上角
    ctx.fillRect(x + w - stepSize, y, stepSize, stepSize);  // 右上角
    ctx.fillRect(x, y + h - stepSize, stepSize, stepSize);  // 左下角
    ctx.fillRect(x + w - stepSize, y + h - stepSize, stepSize);  // 右下角
}
```

### 7.2 色彩辅助函数

```javascript
/**
 * 调亮颜色（用于阴影/高亮）
 */
function lighterColor(hex, amount = 1) {
    const num = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((num >> 8) & 0xFF) + amount);
    const g = Math.min(255, ((num >> 16) & 0xFF) + amount);
    const b = Math.min(255, (num & 0xFF) + amount);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * 调暗颜色（用于阴影/深色阶梯）
 */
function darkerColor(hex, amount = 1) {
    const num = parseInt(hex.slice(1), 16);
    const r = Math.max(0, ((num >> 8) & 0xFF) - amount);
    const g = Math.max(0, ((num >> 16) & 0xFF) - amount);
    const b = Math.max(0, (num & 0xFF) - amount);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
```

---

## 8. 后续行动

### 8.1 字体资源获取

**推荐点阵字体**：
1. **Press Start 2P**（推荐，完整支持）
   - 下载：http://www.fontsquirrel.com/fonts/list/press_start_2p
   - 包含：拉丁字符 + 基本中文
   - 风格：复古像素，非常符合美术风格

2. **Zpix**（次优）
   - 下载：https://fontlibrary.github.io/Zpix/
   - 特点：开源、像素清晰
   - 适合：UI 文字、数字显示

3. **Unscii**（备选）
   - 下载：https://unscii.co/
   - 特点：可定制、风格统一

### 8.2 美术评审流程

**每次 UI 更新后**：
1. 使用本规范对照检查
2. 提交截图对比（当前 vs 目标风格）
3. 确保像素对齐（使用像素网格检查）
4. 验证颜色一致性（无意外渐变/阴影）

### 8.3 文档维护

**版本记录**：
- v1.0：初始版本（本文档）
- 后续版本：基于实际实现优化调整

**更新时机**：
- 新 UI 组件完成后
- 美术评审发现问题后
- 游戏体验优化需求时

---

**文档状态**：✅ 已完成
**下一步**：等待开发团队评审与实施
