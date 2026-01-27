# 测试基础设施重组计划

## 当前问题

### 1. 测试文件不符合标准
- `tests/verification_test.mjs` 和 `tests/class_selection_test.mjs` 是手动验证脚本，不是标准的 Vitest 测试
- 没有使用 `describe`, `test`, `expect` 等标准 API
- 无法集成到测试运行器中

### 2. 测试用例未实现
- `tests/test-plan.md` 定义了 15 个详细的测试用例
- 但没有对应的自动化测试实现
- 依赖手动执行验证脚本

### 3. 目录结构混乱
- 测试文件与源代码缺乏对应关系
- 所有测试文件都放在 `tests/` 根目录下
- 缺乏清晰的分类和层级

### 4. 缺乏测试基础设施
- 仅有 `MockRNG` 一个 Mock 对象
- 没有通用的测试辅助函数
- 缺少测试 fixtures

---

## 新的目录结构

```
tests/
├── unit/                          # 单元测试
│   ├── core/
│   │   ├── EventBus.test.mjs
│   │   └── EventTypes.test.mjs
│   ├── GameState.test.mjs
│   ├── TurnSystem.test.mjs
│   ├── ClassSystem.test.mjs
│   ├── Renderer.test.mjs
│   └── ...
├── integration/                   # 集成测试
│   ├── turn-flow.test.mjs
│   ├── dice-allocation.test.mjs
│   ├── movement.test.mjs
│   └── combat.test.mjs
├── e2e/                          # 端到端测试
│   └── gameplay.test.mjs
├── fixtures/                     # 测试固件
│   ├── game-states.js
│   ├── level-data.js
│   ├── monster-data.js
│   └── test-scenarios.js
├── utils/                        # 测试工具
│   ├── test-helpers.mjs
│   └── setup.js
├── mocks/                        # Mock 对象（已存在）
│   └── MockRNG.js
├── test-plan.md                  # 测试计划文档
└── README.md                     # 测试文档
```

---

## 文件命名规范

### 单元测试
- 格式：`[ModuleName].test.mjs`
- 示例：`TurnSystem.test.mjs`

### 集成测试
- 格式：`[feature-name].test.mjs`
- 示例：`turn-flow.test.mjs`

### Test Fixtures
- 格式：`[data-type].js`
- 示例：`game-states.js`

---

## 测试文件内容规范

### 标准测试文件结构

```javascript
import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { [ModuleUnderTest] } from '../../js/[ModuleUnderTest].js';
import { createTestGameState } from '../utils/test-helpers.mjs';

describe('[ModuleName]', () => {
    let state;
    let moduleUnderTest;

    beforeEach(() => {
        // 每个测试前的准备工作
        state = createTestGameState();
        moduleUnderTest = new [ModuleUnderTest](state);
    });

    afterEach(() => {
        // 清理工作
    });

    describe('测试套件1', () => {
        test('测试用例1 - 描述', () => {
            // Arrange
            const input = ...;

            // Act
            const result = moduleUnderTest.method(input);

            // Assert
            expect(result).toBe(expected);
        });
    });
});
```

---

## 测试辅助工具（test-helpers.mjs）

### 预期功能

1. **createTestGameState()** - 创建标准测试用游戏状态
2. **createTestTurnSystem(gameState)** - 创建测试用 TurnSystem
3. **assertGameState(state, expected)** - 断言游戏状态
4. **setupLevel(levelData, gameState)** - 设置关卡
5. **createMonster(config)** - 创建测试用怪物
6. **clearAllDice(gameState)** - 清除所有骰子分配

---

## 测试 Fixtures

### game-states.js
预定义的游戏状态：
- `emptyState` - 空状态
- `midGame` - 游戏中途状态
- `nearDeath` - 濒死状态
- `fullPower` - 满状态

### level-data.js
关卡数据：
- Level 1-12 的完整配置

### monster-data.js
怪物数据：
- 各类怪物的配置

### test-scenarios.js
测试场景：
- 简单移动场景
- 复杂战斗场景
- 特殊技能场景

---

## 执行计划

### 阶段 1：基础设施准备
- [x] 分析当前测试基础设施
- [x] 设计新的目录结构
- [ ] 创建测试辅助工具库
- [ ] 创建测试 fixtures

### 阶段 2：重构现有测试
- [ ] 重构 verification_test.mjs
- [ ] 重构 class_selection_test.mjs
- [ ] 迁移现有 Mock 对象

### 阶段 3：实现测试计划
- [ ] TC01-TC07：回合管理与骰子逻辑
- [ ] TC08-TC13：移动与障碍逻辑、战斗规则
- [ ] TC14-TC15：怪物 AI 与结算

### 阶段 4：配置与优化
- [ ] 更新 vitest.config.js
- [ ] 创建测试运行脚本
- [ ] 配置覆盖率报告

### 阶段 5：验证与文档
- [ ] 运行所有测试
- [ ] 生成覆盖率报告
- [ ] 更新测试文档

---

## 预期成果

### 1. 完整的测试覆盖
- 所有核心功能都有对应的测试
- 测试覆盖率达到 80% 以上

### 2. 清晰的测试结构
- 单元测试、集成测试、端到端测试分类清晰
- 测试文件命名一致

### 3. 可维护的测试代码
- 使用测试辅助工具减少重复代码
- Fixtures 提供可复用的测试数据

### 4. 持续集成准备
- 所有测试可以通过单个命令运行
- 覆盖率报告自动生成
