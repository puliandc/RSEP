import { ClassSystem } from './ClassSystem.js';
import { GameConfig } from './GameConfig.js';

export class TurnSystem {
    constructor(gameState) {
        this.state = gameState;
        this.classSystem = new ClassSystem(gameState);
    }

    updateMonsterIntents() {
        const p = this.state.player;
        if (p.hp <= 0) return;

        for (const m of this.state.monsters) {
            if (m.hp <= 0) {
                m.intent = null;
                continue;
            }

            const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
            const hasLOS = this.hasLineOfSight(m.x, m.y, p.x, p.y);

            // Simple AI Logic Mirror
            if (dist <= m.range && hasLOS) {
                // Will Attack
                // Calculate estimated damage? 
                // Logic: damage = floor(attack / defense). Defense is determined by allocated dice.
                // Intent should show Raw Attack or Net Damage? 
                // Usually Raw Attack is safer as Def changes.
                m.intent = { type: 'attack', value: m.attack };
            } else {
                // Will Move
                m.intent = { type: 'move' };
            }
        }
    }

    log(text, type = 'info') {
        if (!this.state.combatLog) this.state.combatLog = [];
        this.state.combatLog.push({ text, type, turn: this.state.levelIndex });
        if (this.state.combatLog.length > 50) this.state.combatLog.shift();
    }

    startTurn() {
        this.log(`--- 回合开始 ---`, 'info');
        this.rollEnergyDice();
        this.state.phase = 'rolling'; // Start with rolling animation
        this.state.rollEndTime = Date.now() + 600; // 600ms roll

        this.state.selectedTile = null;
        this.state.turn.footworkTotal = this.state.player.baseSpeed;
        this.state.turn.footworkRemaining = this.state.player.baseSpeed;
        this.state.turn.subjugationTotal = this.state.player.baseAttack;
        this.state.turn.subjugationRemaining = this.state.player.baseAttack;
        this.state.turn.goldenBellTotal = this.state.player.baseDefense;
        this.state.turn.range = this.state.player.baseRange;

        this.state.dice.speed = 0;
        this.state.dice.attack = 0;
        this.state.dice.defense = 0;

        // Reset turn flags
        this.state.turn.skillUsed = this.state.turn.skillUsed || false;

        // Calculate initial intents
        this.updateMonsterIntents();

        console.log('Turn Started (Rolling)...');
    }

    update() {
        if (this.state.phase === 'rolling') {
            if (Date.now() >= this.state.rollEndTime) {
                this.state.phase = 'energy';
                console.log('Dice Settled:', this.state.energyDice.map(d => d.value));
            }
        }
    }

    rollEnergyDice() {
        // Check for saved die (Paladin skill)
        let dice = [];
        if (this.state.savedDie) {
            dice.push({ ...this.state.savedDie, isSaved: true });
            this.state.savedDie = null;

            if (this.state.toastManager) {
                this.state.toastManager.show("【苦行僧】保留骰子生效", 'special');
            }

            // Roll 2 more
            dice.push({ id: 'd2', value: Math.floor(Math.random() * 6) + 1, assignedTo: null });
            dice.push({ id: 'd3', value: Math.floor(Math.random() * 6) + 1, assignedTo: null });
            // re-id them to be safe?
            dice[0].id = 'd1';
        } else {
            dice = [
                { id: 'd1', value: Math.floor(Math.random() * 6) + 1, assignedTo: null },
                { id: 'd2', value: Math.floor(Math.random() * 6) + 1, assignedTo: null },
                { id: 'd3', value: Math.floor(Math.random() * 6) + 1, assignedTo: null }
            ];
        }

        // Apply Class Mods (Barbarian Reroll)
        if (this.state.player.class === 'barbarian' && this.state.player.hp === 1) {
            console.log("Barbarian Desperate Outbreak! Rerolling...");
            if (this.state.toastManager) this.state.toastManager.show("【赤鬼】绝境爆发！", 'special');
            dice = dice.map(d => ({ ...d, value: Math.floor(Math.random() * 6) + 1 }));
            // TODO: Visual feedback
        }

        this.state.energyDice = dice;
        this.log(`投掷点数: [${dice.map(d => d.value).join(', ')}]`, 'info');
    }

    assignDieToSlot(dieId, slotKey) {
        const die = this.state.energyDice.find(d => d.id === dieId);
        if (!die) return false;

        let allowed = slotKey === 'footwork' || slotKey === 'subjugation' || slotKey === 'goldenBell';

        // Ranger check
        if (slotKey === 'range' && this.state.player.class === 'ranger') {
            allowed = true;
        }

        if (!allowed) return false;

        // Rule: Each slot can only have one die
        const existingDie = this.state.energyDice.find(d => d.assignedTo === slotKey && d.id !== dieId);
        if (existingDie) {
            if (this.state.toastManager) {
                this.state.toastManager.show("每个属性框只能放一颗骰子！", "warning");
            }
            return false;
        }

        // Capture previous values for animation
        const prevVal = this.state.turn[slotKey === 'range' ? 'range' : (slotKey + 'Total')];

        die.assignedTo = slotKey;
        this.recomputeAllocations();

        // Capture new values
        const newVal = this.state.turn[slotKey === 'range' ? 'range' : (slotKey + 'Total')];

        // Trigger Animation
        if (this.state.animationManager && this.state.ui && this.state.ui.layout) {
            const diff = newVal - prevVal;
            if (diff > 0) {
                // Find slot rect
                const rect = this.state.ui.layout.slots[slotKey];
                if (rect) {
                    const cx = rect.x + rect.w / 2;
                    const cy = rect.y; // Spawn at top of slot
                    this.state.animationManager.add('text', cx, cy, {
                        text: `+${diff}`,
                        color: '#2ecc71',
                        velocity: { y: -2 }, // Float up
                        duration: 800
                    });
                }
            }
        }

        return true;
    }

    clearDieAssignment(dieId) {
        const die = this.state.energyDice.find(d => d.id === dieId);
        if (!die) return false;
        die.assignedTo = null;
        this.recomputeAllocations();
        return true;
    }

    recomputeAllocations() {
        let footwork = this.state.player.baseSpeed;
        let subjugation = this.state.player.baseAttack;
        let goldenBell = this.state.player.baseDefense;
        let range = this.state.player.baseRange;

        for (const die of this.state.energyDice) {
            if (die.assignedTo === 'footwork') footwork += die.value;
            if (die.assignedTo === 'subjugation') subjugation += die.value;
            if (die.assignedTo === 'goldenBell') goldenBell += die.value;
            if (die.assignedTo === 'range') range += die.value;
        }

        this.state.dice.speed = footwork - this.state.player.baseSpeed;
        this.state.dice.attack = subjugation - this.state.player.baseAttack;
        this.state.dice.defense = goldenBell - this.state.player.baseDefense;

        this.state.turn.footworkTotal = footwork;
        this.state.turn.subjugationTotal = subjugation;
        this.state.turn.goldenBellTotal = goldenBell;

        if (this.state.phase === 'adventurer') {
            this.state.turn.footworkRemaining = Math.min(this.state.turn.footworkRemaining, footwork);
            this.state.turn.subjugationRemaining = Math.min(this.state.turn.subjugationRemaining, subjugation);
        } else {
            this.state.turn.footworkRemaining = footwork;
            this.state.turn.subjugationRemaining = subjugation;
        }
    }

    beginAdventurerPhase() {
        // Rule: Must assign all dice to different slots
        const hasFootwork = this.state.energyDice.some(d => d.assignedTo === 'footwork');
        const hasSubjugation = this.state.energyDice.some(d => d.assignedTo === 'subjugation');
        const hasGoldenBell = this.state.energyDice.some(d => d.assignedTo === 'goldenBell');
        const allAssigned = this.state.energyDice.every(d => d.assignedTo);

        if (!allAssigned) {
            if (this.state.toastManager) {
                this.state.toastManager.show("请先分配所有骰子！", "warning");
            }
            return false;
        }

        if (!hasFootwork || !hasSubjugation || !hasGoldenBell) {
            if (this.state.toastManager) {
                this.state.toastManager.show("每个属性框必须放一颗骰子！", "warning");
            }
            return false;
        }

        this.state.phase = 'adventurer';
        this.state.turn.footworkRemaining = this.state.turn.footworkTotal;
        this.state.turn.subjugationRemaining = this.state.turn.subjugationTotal;
        return true;
    }

    spendFootwork(cost) {
        if (this.state.phase !== 'adventurer') return false;
        if (this.state.turn.footworkRemaining < cost) return false;
        this.state.turn.footworkRemaining -= cost;
        return true;
    }

    spendSubjugation(cost) {
        if (this.state.phase !== 'adventurer') return false;
        if (this.state.turn.subjugationRemaining < cost) return false;
        this.state.turn.subjugationRemaining -= cost;
        return true;
    }

    getMoveCost(fromX, fromY, toX, toY) {
        const dx = Math.abs(toX - fromX);
        const dy = Math.abs(toY - fromY);
        if (dx === 0 && dy === 0) return 0;
        if (dx > 1 || dy > 1) return Infinity; // Only adjacent moves allowed for one step

        // Orthogonal = 2, Diagonal = 3
        if ((dx === 1 && dy === 0) || (dx === 0 && dy === 1)) return 2;
        if (dx === 1 && dy === 1) return 3;

        return Infinity;
    }

    isBlockedByWall(x, y) {
        if (x < 0 || y < 0 || x >= this.state.grid.cols || y >= this.state.grid.rows) return true;
        if (this.state.walls.some(w => w.x === x && w.y === y)) return true;
        return false;
    }

    isBlocked(x, y) {
        if (this.isBlockedByWall(x, y)) return true;
        if (this.state.monsters.some(m => m.hp > 0 && m.x === x && m.y === y)) return true;
        // Player also blocks movement
        if (this.state.player.x === x && this.state.player.y === y) return true;
        return false;
    }

    // Brensenham-like line check for Grid
    hasLineOfSight(x0, y0, x1, y1) {
        let dx = Math.abs(x1 - x0);
        let dy = Math.abs(y1 - y0);
        let sx = (x0 < x1) ? 1 : -1;
        let sy = (y0 < y1) ? 1 : -1;
        let err = dx - dy;

        let x = x0;
        let y = y0;

        while (true) {
            if (x === x1 && y === y1) break;

            // Check blockage (ignoring start/end for simplicity, but walls block)
            // But detailed wall check: if we hit a wall mid-path, it's blocked.
            // Note: Start tile is trivially clear (player is there).

            if (x !== x0 || y !== y0) { // Don't check start
                if (this.state.walls.some(w => w.x === x && w.y === y)) return false;
            }

            let e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x += sx; }
            if (e2 < dx) { err += dx; y += sy; }
        }
        return true;
    }

    getMonstersInRange() {
        const p = this.state.player;
        const range = this.state.turn.range;

        return this.state.monsters.filter(m => {
            if (m.hp <= 0) return false;
            // Chebyshev distance for grid range usually, or Manhattan? 
            // GDD says "Range" usually implies radius. In grids often Chebyshev (King's move).
            // Let's stick to Chebyshev (max(dx, dy)) for "Range 1" meaning adjacent including diagonal?
            // "Straight or Diagonal" movement implies Chebyshev connectivity.
            // BUT "One Card Dungeon" uses Manhattan for movement range usually? No, it uses energy.
            // Let's assume Range represents "number of tiles away in any direction", so Chebyshev.
            const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
            if (dist > range) return false;
            return this.hasLineOfSight(p.x, p.y, m.x, m.y);
        });
    }

    attackMonster(monsterId) {
        if (this.state.phase !== 'adventurer') return false;

        const monster = this.state.monsters.find(m => m.id === monsterId);
        if (!monster || monster.hp <= 0) return false;

        // Verify Range & LOS
        const p = this.state.player;
        const dist = Math.max(Math.abs(monster.x - p.x), Math.abs(monster.y - p.y));
        if (dist > this.state.turn.range) {
            if (this.state.toastManager) this.state.toastManager.show("敌人不在射程内！", 'warning');
            return false;
        }
        if (!this.hasLineOfSight(p.x, p.y, monster.x, monster.y)) {
            if (this.state.toastManager) this.state.toastManager.show("无法瞄准目标！", 'error');
            return false;
        }

        // Cost = Monster Defense
        const cost = Math.max(0, monster.defense);
        // If monster has 0 defense, cost is 0? Usually min 1? 
        // GDD says "Spend points equal to defense". If Def 0, it's free? 
        // Let's assume standard is spend whatever Def is. If Def is 0, weak monsters die easily.
        // But usually "Attack" stat is spent.

        if (this.state.turn.subjugationRemaining < cost) {
            console.log("Not enough Attack points");
            if (this.state.toastManager) this.state.toastManager.show("攻击点数不足！", 'error');
            return false;
        }

        // 攻击点数足够 - 执行攻击
        this.spendSubjugation(cost);
        monster.hp = Math.max(0, monster.hp - 1);

        const mName = monster.name || '怪物';
        this.log(`攻击 ${mName}，造成 1 点伤害`, 'attack');
        if (this.state.toastManager) this.state.toastManager.show(`击中 ${mName}！`, 'success');

        // Monster Hit Animation
        if (this.state.animationManager) {
            const ts = GameConfig.TILE_SIZE;
            const mx = GameConfig.GRID_OFFSET_X + monster.x * ts + ts / 2;
            const my = GameConfig.GRID_OFFSET_Y + monster.y * ts + ts / 2;
            this.state.animationManager.add('text', mx, my, {
                text: "-1",
                color: GameConfig.COLORS.ATTACK,
                velocity: { y: -2 },
                duration: 1000
            });
            this.state.animationManager.add('burst', mx, my, { color: GameConfig.COLORS.ATTACK });
        }

        console.log(`Attacked monster ${monster.name}, HP left: ${monster.hp}`);
        return true;
    }

    executeEndTurn() {
        if (this.state.phase !== 'adventurer') return false;

        // Paladin Skill: Save Unused Die
        if (this.state.player.class === 'paladin') {
            // "If there are unused dice, retain one to next turn"
            // Find max value unused die (not assigned)??
            // Actually, in this flow, ALL dice are assigned to slots to generate points.
            // "Unused" likely implies "Points remaining" which is converted back to die?
            // OR the player explicitly chooses NOT to use a die?
            // User requirement: "System automatically retains max value die".
            // Since all dice are "rolled" into points, we need to see what *dice* are left?
            // The dice objects themselves are assigned.
            // If I assigned a 6 to Attack, and didn't attack, I have Attack Points.
            // I don't have the "Die" anymore in a tangible sense?
            // Interpretation: If I have enough points remaining to reconstitute a die?
            // E.g. Remaining Attack = 5. Save a 5-value die?
            // Yes, let's do that. Max(Remaining Footwork, Remaining Attack, Remaining Def).
            // Cap at 6.

            const maxRem = Math.max(
                this.state.turn.footworkRemaining,
                this.state.turn.subjugationRemaining,
                this.state.turn.goldenBellTotal // Def is not "remaining" usually, but "total"?
            );

            if (maxRem > 0) {
                const val = Math.min(6, maxRem);
                this.state.savedDie = { id: 'saved', value: val, assignedTo: null };
                console.log("Paladin stored die:", val);
                if (this.state.toastManager) {
                    this.state.toastManager.show(`保留了点数为 ${val} 的骰子`, 'info');
                }
            }
        }

        // Initialize monster movement animation
        this.state.phase = 'monster_move';
        this.startMonsterMovement();
        return true;
    }

    startMonsterMovement() {
        for (const monster of this.state.monsters) {
            if (monster.hp <= 0) continue;
            if (monster.visualX === undefined) monster.visualX = monster.x;
            if (monster.visualY === undefined) monster.visualY = monster.y;
        }

        if (this.state.animationManager) {
            this.monsterMoveQueue = [];
            this.generateMonsterMovePaths();
            this.processNextMonsterMove();
        } else {
            this.executeMonsterMovement();
            this.executeMonsterAttack();
        }
    }

    generateMonsterMovePaths() {
        const player = this.state.player;

        // Track tiles that will be occupied at the end of the movement phase
        // Initial state: all alive monsters are at their current positions
        const occupiedTiles = new Set();
        this.state.monsters.forEach(m => {
            if (m.hp > 0) occupiedTiles.add(`${m.x},${m.y}`);
        });
        // Player always occupies their tile
        occupiedTiles.add(`${player.x},${player.y}`);

        for (const monster of this.state.monsters) {
            if (monster.hp <= 0) continue;

            // Remove current monster from occupied to allow it to "stay" in place if needed
            occupiedTiles.delete(`${monster.x},${monster.y}`);

            const speed = monster.speed || 4;
            // Get all reachable positions, passing through other monsters (but not walls)
            const reachablePositions = this.getReachablePositions(monster.x, monster.y, speed, true);

            // Filter out positions currently occupied by OTHER monsters (or soon-to-be-occupied)
            const availablePositions = reachablePositions.filter(pos => !occupiedTiles.has(`${pos.x},${pos.y}`));
            // Add current position as an option
            availablePositions.push({ x: monster.x, y: monster.y, cost: 0 });

            let bestMove = null;
            const maxRange = monster.range;

            // 1. First priority: Max range with LOS
            const firstPriority = availablePositions.filter(pos => {
                const dist = Math.max(Math.abs(pos.x - player.x), Math.abs(pos.y - player.y));
                return dist === maxRange && this.hasLineOfSight(pos.x, pos.y, player.x, player.y);
            });

            if (firstPriority.length > 0) {
                bestMove = firstPriority.reduce((prev, curr) => curr.cost < prev.cost ? curr : prev);
            }

            // 2. Second priority: Any range <= maxRange with LOS
            if (!bestMove) {
                const secondPriority = availablePositions.filter(pos => {
                    const dist = Math.max(Math.abs(pos.x - player.x), Math.abs(pos.y - player.y));
                    return dist <= maxRange && this.hasLineOfSight(pos.x, pos.y, player.x, player.y);
                });

                if (secondPriority.length > 0) {
                    bestMove = secondPriority.reduce((prev, curr) => curr.cost < prev.cost ? curr : prev);
                }
            }

            // 3. Third priority: Move closer to player
            if (!bestMove && availablePositions.length > 0) {
                bestMove = availablePositions.reduce((best, current) => {
                    const dist = Math.max(Math.abs(current.x - player.x), Math.abs(current.y - player.y));
                    const bestDist = Math.max(Math.abs(best.x - player.x), Math.abs(best.y - player.y));

                    if (dist < bestDist) return current;
                    if (dist === bestDist) return current.cost < best.cost ? current : best;
                    return best;
                });
            }

            if (bestMove) {
                // Book this tile
                occupiedTiles.add(`${bestMove.x},${bestMove.y}`);

                if (bestMove.x !== monster.x || bestMove.y !== monster.y) {
                    this.monsterMoveQueue.push({
                        monster: monster,
                        fromX: monster.x,
                        fromY: monster.y,
                        toX: bestMove.x,
                        toY: bestMove.y
                    });
                }
            } else {
                // If it can't move, it stays and re-books its original tile
                occupiedTiles.add(`${monster.x},${monster.y}`);
            }
        }
    }

    processNextMonsterMove() {
        if (this.monsterMoveQueue.length === 0) {
            this.executeMonsterAttack();
            return;
        }

        const move = this.monsterMoveQueue.shift();
        const duration = 150;

        this.state.animationManager.add('monster_move_step', 0, 0, {
            duration: duration,
            updateCallback: (progress) => {
                move.monster.visualX = move.fromX + (move.toX - move.fromX) * progress;
                move.monster.visualY = move.fromY + (move.toY - move.fromY) * progress;
            },
            onComplete: () => {
                move.monster.x = move.toX;
                move.monster.y = move.toY;
                move.monster.visualX = move.toX;
                move.monster.visualY = move.toY;
                this.processNextMonsterMove();
            }
        });
    }

    executeMonsterMovement() {
        const player = this.state.player;
        const occupiedTiles = new Set();
        this.state.monsters.forEach(m => {
            if (m.hp > 0) occupiedTiles.add(`${m.x},${m.y}`);
        });
        occupiedTiles.add(`${player.x},${player.y}`);

        for (const monster of this.state.monsters) {
            if (monster.hp <= 0) continue;

            occupiedTiles.delete(`${monster.x},${monster.y}`);

            const speed = monster.speed || 4;
            const reachablePositions = this.getReachablePositions(monster.x, monster.y, speed, true);
            const availablePositions = reachablePositions.filter(pos => !occupiedTiles.has(`${pos.x},${pos.y}`));
            availablePositions.push({ x: monster.x, y: monster.y, cost: 0 });

            let bestMove = null;
            const maxRange = monster.range;

            const firstPriority = availablePositions.filter(pos => {
                const dist = Math.max(Math.abs(pos.x - player.x), Math.abs(pos.y - player.y));
                return dist === maxRange && this.hasLineOfSight(pos.x, pos.y, player.x, player.y);
            });

            if (firstPriority.length > 0) {
                bestMove = firstPriority.reduce((prev, curr) => curr.cost < prev.cost ? curr : prev);
            }

            if (!bestMove) {
                const secondPriority = availablePositions.filter(pos => {
                    const dist = Math.max(Math.abs(pos.x - player.x), Math.abs(pos.y - player.y));
                    return dist <= maxRange && this.hasLineOfSight(pos.x, pos.y, player.x, player.y);
                });
                if (secondPriority.length > 0) {
                    bestMove = secondPriority.reduce((prev, curr) => curr.cost < prev.cost ? curr : prev);
                }
            }

            if (!bestMove && availablePositions.length > 0) {
                bestMove = availablePositions.reduce((best, current) => {
                    const dist = Math.max(Math.abs(current.x - player.x), Math.abs(current.y - player.y));
                    const bestDist = Math.max(Math.abs(best.x - player.x), Math.abs(best.y - player.y));
                    if (dist < bestDist) return current;
                    if (dist === bestDist) return current.cost < best.cost ? current : best;
                    return best;
                });
            }

            if (bestMove) {
                occupiedTiles.add(`${bestMove.x},${bestMove.y}`);
                monster.x = bestMove.x;
                monster.y = bestMove.y;
                monster.visualX = monster.x;
                monster.visualY = monster.y;
            } else {
                occupiedTiles.add(`${monster.x},${monster.y}`);
            }
        }
    }

    // 计算从起点开始，在速度限制内的所有可达位置
    getReachablePositions(startX, startY, maxSpeed, canPassMonsters = false) {
        const positions = [];
        const visited = new Set();
        const queue = [{ x: startX, y: startY, cost: 0 }];

        visited.add(`${startX},${startY}`);

        while (queue.length > 0) {
            const current = queue.shift();

            // 生成所有可能的相邻位置
            const directions = [
                { dx: 1, dy: 0, cost: 2 },   // 右
                { dx: -1, dy: 0, cost: 2 },  // 左
                { dx: 0, dy: 1, cost: 2 },   // 下
                { dx: 0, dy: -1, cost: 2 },  // 上
                { dx: 1, dy: 1, cost: 3 },   // 右下
                { dx: 1, dy: -1, cost: 3 },  // 右上
                { dx: -1, dy: 1, cost: 3 },  // 左下
                { dx: -1, dy: -1, cost: 3 }  // 左上
            ];

            for (const dir of directions) {
                const newX = current.x + dir.dx;
                const newY = current.y + dir.dy;
                const newCost = current.cost + dir.cost;

                if (this.isBlockedByWall(newX, newY)) continue;

                // If not allowed to pass monsters, check isBlocked
                if (!canPassMonsters && this.isBlocked(newX, newY)) continue;

                // Even if passMonsters is true, we still can't pass THROUGH the player
                if (this.state.player.x === newX && this.state.player.y === newY) continue;

                if (newCost > maxSpeed) continue;

                const key = `${newX},${newY}`;
                if (!visited.has(key)) {
                    visited.add(key);
                    const newPos = { x: newX, y: newY, cost: newCost };
                    queue.push(newPos);
                    positions.push(newPos);
                }
            }
        }

        return positions;
    }

    executeMonsterAttack() {
        // ... existing code ...
        const player = this.state.player;
        let totalAttack = 0;

        for (const monster of this.state.monsters) {
            if (monster.hp <= 0) continue;

            const dist = Math.max(Math.abs(monster.x - player.x), Math.abs(monster.y - player.y));
            if (dist > monster.range) continue;
            if (!this.hasLineOfSight(monster.x, monster.y, player.x, player.y)) continue;

            totalAttack += monster.attack;
        }

        if (totalAttack > 0) {
            const def = Math.max(1, this.state.turn.goldenBellTotal);
            const damage = Math.floor(totalAttack / def);
            console.log(`Monster Attack! Total: ${totalAttack}, Def: ${def}, Dmg: ${damage}`);

            // 无论是否造成伤害，都显示攻击提示
            if (this.state.player.hp > 0) {
                if (damage > 0) {
                    this.state.player.hp = Math.max(0, this.state.player.hp - damage);
                    this.log(`受到攻击，失去 ${damage} 点体力`, 'damage');
                } else {
                    this.log(`受到攻击，未失去体力`, 'info');
                }

                // Player Hit Animation
                if (this.state.animationManager) {
                    const ts = GameConfig.TILE_SIZE;
                    const px = GameConfig.GRID_OFFSET_X + player.x * ts + ts / 2;
                    const py = GameConfig.GRID_OFFSET_Y + player.y * ts + ts / 2;
                    this.state.animationManager.add('text', px, py, {
                        text: `-${damage}`,
                        color: GameConfig.COLORS.PLAYER_HP,
                        velocity: { y: -2 },
                        duration: 1500
                    });
                    this.state.animationManager.add('burst', px, py, { color: GameConfig.COLORS.DANGER });
                }

                // 显示toast提示
                if (this.state.toastManager) {
                    if (damage > 0) {
                        this.state.toastManager.show(`受到 ${totalAttack} 点攻击，失去 ${damage} 点体力`, 'error');
                    } else {
                        this.state.toastManager.show(`受到 ${totalAttack} 点攻击，未失去体力`, 'info');
                    }
                }
            }
        }

        if (this.state.player.hp <= 0) {
            console.log("Player Died!");
            this.state.phase = 'game_over';
        } else {
            this.startTurn();
        }
    }

    useActiveSkill() {
        const pClass = this.state.player.class;

        // Active Skills are per level for Wizard/Rogue
        if (this.state.levelSkillUsed) {
            console.log("Skill already used this level.");
            if (this.state.toastManager) this.state.toastManager.show("技能本层已使用！", 'error');
            return;
        }

        if (pClass === 'wizard') {
            // Reroll all dice
            console.log("Wizard Skill: Reroll All");
            // Only allowed in Energy phase?
            // Or any phase? Usually Energy phase.
            if (this.state.phase !== 'energy') {
                console.log("Can only use during Energy Phase");
                if (this.state.toastManager) this.state.toastManager.show("仅在投掷阶段可用！", 'warning');
                return;
            }
            if (this.state.toastManager) this.state.toastManager.show("【阴阳师】逆转乾坤！", 'special');

            // Flash Animation
            if (this.state.animationManager) {
                this.state.animationManager.add('flash', GameConfig.DESIGN_WIDTH / 2, GameConfig.DESIGN_HEIGHT / 2, {
                    color: '#d4af37',
                    radius: 300,
                    duration: 500
                });
            }

            this.rollEnergyDice();
            this.state.levelSkillUsed = true;
            this.state.turn.skillUsed = true; // For UI update
        } else if (pClass === 'rogue') {
            // Start of turn +1 to all dice
            console.log("Rogue Skill: +1 to All");
            if (this.state.phase !== 'energy') {
                console.log("Can only use during Energy Phase");
                if (this.state.toastManager) this.state.toastManager.show("仅在投掷阶段可用！", 'warning');
                return;
            }
            if (this.state.toastManager) this.state.toastManager.show("【影忍】暗影强化！", 'special');

            // Flash Animation (Darker)
            if (this.state.animationManager) {
                this.state.animationManager.add('flash', GameConfig.DESIGN_WIDTH / 2, GameConfig.DESIGN_HEIGHT / 2, {
                    color: '#8e44ad',
                    radius: 300,
                    duration: 500
                });
            }

            this.state.energyDice.forEach(d => {
                if (d.value < 6) d.value++;
            });
            // Recompute allocations just in case (though not assigned yet usually)
            this.recomputeAllocations();
            this.state.levelSkillUsed = true;
            this.state.turn.skillUsed = true;
        }
    }

    getReachableTiles() {
        if (this.state.phase !== 'adventurer') return [];

        const startX = this.state.player.x;
        const startY = this.state.player.y;
        const reachable = [];

        // Generate neighbors (only immediate adjacent tiles)
        // Offsets for 8 directions
        const offsets = [
            { dx: 1, dy: 0, c: 2 }, { dx: -1, dy: 0, c: 2 },
            { dx: 0, dy: 1, c: 2 }, { dx: 0, dy: -1, c: 2 },
            { dx: 1, dy: 1, c: 3 }, { dx: 1, dy: -1, c: 3 },
            { dx: -1, dy: 1, c: 3 }, { dx: -1, dy: -1, c: 3 }
        ];

        for (const o of offsets) {
            const nx = startX + o.dx;
            const ny = startY + o.dy;
            const nCost = o.c;

            // Check bounds and cost
            if (nCost <= this.state.turn.footworkRemaining && !this.isBlocked(nx, ny)) {
                reachable.push({ x: nx, y: ny, cost: nCost });
            }
        }
        return reachable;
    }
}
