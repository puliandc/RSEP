# TurnSystem 核心规则测试计划 (Top 15 Test Cases)

本测试计划旨在覆盖 `TurnSystem` 的核心逻辑，包括回合初始化、骰子分配、移动规则、攻击逻辑及怪物 AI 基础。

## 1. 回合管理与骰子逻辑 (Turn & Dice)

### TC01: 回合开始重置 (Turn Start Reset)
- **描述**: 验证 `startTurn` 是否正确重置玩家回合状态。
- **输入**: `gameState` 中包含非零的 `footworkRemaining`, `subjugationRemaining`, 以及已分配的骰子。
- **预期输出**: `phase` 变为 'rolling', `footworkRemaining` 等于 `baseSpeed`, `dice` 属性值重置为 0。
- **优先级**: 高
- **标注**: 立即可测 (Immediate)

### TC02: 随机投骰 (Energy Dice Roll - Normal)
- **描述**: 验证在无保留骰子时，`rollEnergyDice` 生成 3 颗 1-6 的随机骰子。
- **输入**: `gameState.savedDie = null`。
- **预期输出**: `energyDice.length === 3`, 所有骰子 `value` 在 [1, 6] 区间。
- **优先级**: 高
- **标注**: 需要 MockRNG (Needs MockRNG)

### TC03: 保留骰子生效 (Energy Dice Roll - Saved Die)
- **描述**: 验证 `rollEnergyDice` 在有 `savedDie` 时正确应用它。
- **输入**: `gameState.savedDie = { id: 'd0', value: 5 }`。
- **预期输出**: `energyDice` 包含该 5 点骰子，并额外生成 2 颗新骰子。
- **优先级**: 中
- **标注**: 需要 MockRNG (Needs MockRNG)

### TC04: 属性槽分配 - 成功 (Dice Allocation - Success)
- **描述**: 验证将骰子分配到属性槽后，对应的 Total 值正确增加。
- **输入**: 将一颗 4 点骰子分配到 'footwork' 槽。
- **预期输出**: `state.turn.footworkTotal` 增加 4，`assignDieToSlot` 返回 `true`。
- **优先级**: 高
- **标注**: 立即可测 (Immediate)

### TC05: 属性槽分配 - 冲突 (Dice Allocation - Slot Conflict)
- **描述**: 验证每个属性槽只能分配一颗骰子。
- **输入**: 先分配一颗骰子到 'subjugation'，再尝试分配另一颗到同一槽位。
- **预期输出**: 第二次分配返回 `false`，对应 Total 值不累加。
- **优先级**: 中
- **标注**: 立即可测 (Immediate)

### TC06: 取消分配 (Clear Dice Assignment)
- **描述**: 验证 `clearDieAssignment` 是否能正确恢复属性值。
- **输入**: 分配一颗骰子后调用 `clearDieAssignment`。
- **预期输出**: 对应 Total 值恢复到 `base` 水平。
- **优先级**: 中
- **标注**: 立即可测 (Immediate)

### TC07: 阶段转换检查 (Phase Transition Validation)
- **描述**: 验证 `beginAdventurerPhase` 是否强制要求分配所有核心属性骰子。
- **输入**: 仅分配 1-2 颗骰子即调用 `beginAdventurerPhase`。
- **预期输出**: 返回 `false`，`phase` 不改变。
- **优先级**: 高
- **标注**: 立即可测 (Immediate)

## 2. 移动与障碍逻辑 (Movement & Obstacles)

### TC08: 移动消耗计算 (Move Cost Calculation)
- **描述**: 验证 `getMoveCost` 对直线和斜向移动的消耗计算。
- **输入**: 从 (0,0) 移动到 (1,0) [直线] 和 (1,1) [斜向]。
- **预期输出**: 直线返回 2，斜向返回 3。
- **优先级**: 高
- **标注**: 立即可测 (Immediate)

### TC09: 墙壁阻挡检查 (Blocked by Wall)
- **描述**: 验证墙壁瓦片正确阻挡移动。
- **输入**: 在 (1,1) 设置墙壁，调用 `isBlocked(1, 1)`。
- **预期输出**: 返回 `true`。
- **优先级**: 高
- **标注**: 立即可测 (Immediate)

### TC10: 怪物阻挡检查 (Blocked by Monster)
- **描述**: 验证存活怪物阻挡玩家移动。
- **输入**: 在 (1,1) 放置 HP > 0 的怪物，调用 `isBlocked(1, 1)`。
- **预期输出**: 返回 `true`。
- **优先级**: 高
- **标注**: 立即可测 (Immediate)

## 3. 战斗规则 (Combat Rules)

### TC11: 攻击命中逻辑 (Attack Success)
- **描述**: 验证攻击范围内怪物会扣除 HP，且扣除对应的攻击点数。
- **输入**: 射程 1，攻击防御为 1 的怪物，玩家有足够 Subjugation。
- **预期输出**: 怪物 HP -1，玩家 `subjugationRemaining` 减少 1。
- **优先级**: 高
- **标注**: 立即可测 (Immediate)

### TC12: 射程限制 (Attack Out of Range)
- **描述**: 验证超出射程时无法攻击。
- **输入**: 玩家射程 1，目标距离 2。
- **预期输出**: `attackMonster` 返回 `false`，怪物 HP 不变。
- **优先级**: 高
- **标注**: 立即可测 (Immediate)

### TC13: 视线阻挡 (Line of Sight)
- **描述**: 验证墙壁是否阻挡视线（LOS）。
- **输入**: 玩家 (0,0)，目标 (2,2)，(1,1) 有墙壁。
- **预期输出**: `hasLineOfSight` 返回 `false`。
- **优先级**: 中
- **标注**: 立即可测 (Immediate)

## 4. 怪物 AI 与结算 (Monster Turn & Resolution)

### TC14: 伤害计算规则 (Damage Calculation)
- **描述**: 验证怪物攻击伤害计算公式：`floor(totalAttack / defense)`。
- **输入**: 总怪物攻击 6，玩家金钟罩 (defense) 为 2。
- **预期输出**: 玩家扣除 3 点 HP。
- **优先级**: 高
- **标注**: 立即可测 (Immediate)

### TC15: 游戏结束判定 (Game Over Condition)
- **描述**: 验证玩家 HP 归零时触发游戏结束。
- **输入**: 玩家剩余 1 HP，受到 1 点或更多伤害。
- **预期输出**: `state.phase` 变为 'game_over'。
- **优先级**: 高
- **标注**: 立即可测 (Immediate)
