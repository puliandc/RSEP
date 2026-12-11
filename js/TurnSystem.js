import { ClassSystem } from './ClassSystem.js';
import { GameConfig } from './GameConfig.js';

const MONSTER_MOVE_DURATION = 220;
const ATTACK_ORDER = ['subjugation', 'footwork', 'goldenBell'];
const GUARD_ORDER = ['goldenBell', 'subjugation', 'footwork'];
const MOVE_ORDER = ['footwork', 'subjugation', 'goldenBell'];

export class TurnSystem {
    constructor(gameState, eventBus = null) {
        this.state = gameState;
        this.eventBus = eventBus;
        this.classSystem = new ClassSystem(gameState, eventBus);
        this.allocationMoves = [];
        this.plannedLanding = null;
        this.diceComparison = null;
    }

    log(text, type = 'info') {
        if (!this.state.combatLog) this.state.combatLog = [];
        this.state.combatLog.push({ text, type, turn: this.state.levelIndex });
        if (this.state.combatLog.length > 50) this.state.combatLog.shift();
    }

    startTurn() {
        if (this.state.stats) {
            this.state.stats.turnsTaken = (this.state.stats.turnsTaken || 0) + 1;
        }
        this.log(`--- 第 ${this.state.stats ? this.state.stats.turnsTaken : 1} 回合 ---`, 'info');
        this.rollEnergyDice();
        this.state.phase = 'rolling';
        this.state.rollEndTime = Date.now() + 600;

        this.state.selectedTile = null;
        if (this.state.ui) {
            this.state.ui.selectedDiceId = null;
        }

        this.state.turn.footworkTotal = this.state.player.baseSpeed;
        this.state.turn.footworkRemaining = this.state.player.baseSpeed;
        this.state.turn.subjugationTotal = this.state.player.baseAttack;
        this.state.turn.subjugationRemaining = this.state.player.baseAttack;
        this.state.turn.goldenBellTotal = this.state.player.baseDefense;
        this.state.turn.range = this.state.player.baseRange;
        this.state.turn.rerollUsed = false;
        this.state.turn.skillUsed = false;

        this.state.dice.speed = 0;
        this.state.dice.attack = 0;
        this.state.dice.defense = 0;
        this.state.dice.range = 0;

        if (this.eventBus) {
            this.eventBus.emit('AUDIO_SFX', { name: 'dice_roll' });
        }

        this.updateMonsterIntents();
    }

    update() {
        if (this.state.phase === 'rolling') {
            if (Date.now() >= this.state.rollEndTime) {
                this.state.phase = 'energy';
                this.updateMonsterIntents();
            }
        }
    }

    rollEnergyDice() {
        this.diceComparison = null;
        let dice = [];
        if (this.state.savedDie) {
            dice.push({ ...this.state.savedDie, id: 'd1', assignedTo: null, isSaved: true });
            this.state.savedDie = null;

            if (this.eventBus) {
                this.eventBus.emit('TOAST_SHOW', { message: '【御剑术】上回合金骰现世！', type: 'special' });
            }

            dice.push({ id: 'd2', value: Math.floor(Math.random() * 6) + 1, assignedTo: null });
            dice.push({ id: 'd3', value: Math.floor(Math.random() * 6) + 1, assignedTo: null });
        } else {
            dice = [
                { id: 'd1', value: Math.floor(Math.random() * 6) + 1, assignedTo: null },
                { id: 'd2', value: Math.floor(Math.random() * 6) + 1, assignedTo: null },
                { id: 'd3', value: Math.floor(Math.random() * 6) + 1, assignedTo: null }
            ];
        }

        dice = this.classSystem.onRollDice(dice);

        this.state.energyDice = dice;
        if (this.state.stats) {
            this.state.stats.diceRolled = (this.state.stats.diceRolled || 0) + 3;
        }
        this.log(`掷出气运骰: [${dice.map(d => d.value).join(', ')}]`, 'info');
    }

    assignDieToSlot(dieId, slotKey) {
        const die = this.state.energyDice.find(d => d.id === dieId);
        if (!die) return false;

        if (!this.classSystem.canAssignTo(slotKey)) {
            if (slotKey === 'range' && this.eventBus) {
                const msg = this.state.player.class === 'maoshanDaoist'
                    ? '本层【符箓】已使用，射程槽已封锁'
                    : '唯【茅山道士】可引符入【射程】槽';
                this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                this.eventBus.emit('TOAST_SHOW', { message: msg, type: 'warning' });
            }
            return false;
        }

        const existingDie = this.state.energyDice.find(d => d.assignedTo === slotKey && d.id !== dieId);
        if (existingDie) {
            if (this.eventBus) {
                this.eventBus.emit('TOAST_SHOW', { message: '每个属性框只能放一颗骰子！', type: 'warning' });
            }
            return false;
        }

        const prevVal = this.state.turn[slotKey === 'range' ? 'range' : (slotKey + 'Total')];

        die.assignedTo = slotKey;
        this.recomputeAllocations();
        this.updateMonsterIntents();

        const newVal = this.state.turn[slotKey === 'range' ? 'range' : (slotKey + 'Total')];

        if (this.eventBus) {
            this.eventBus.emit('AUDIO_SFX', { name: 'dice_assign', value: die.value });
            if (this.state.ui && this.state.ui.layout && this.state.ui.layout.slots) {
                const diff = newVal - prevVal;
                const rect = this.state.ui.layout.slots[slotKey];
                if (diff > 0 && rect) {
                    const cx = rect.x + rect.w / 2;
                    const cy = rect.y + 34;
                    this.eventBus.emit('FX_ADD', {
                        type: 'text',
                        x: cx,
                        y: cy,
                        text: `+${diff}`,
                        color: GameConfig.COLORS.SUCCESS,
                        velocity: { y: -0.85 },
                        duration: 480
                    });
                }
            }
        }

        return true;
    }

    assignOrSwapDie(dieId, slotKey) {
        const die = this.state.energyDice.find(d => d.id === dieId);
        if (!die) return false;

        if (!this.classSystem.canAssignTo(slotKey)) {
            return this.assignDieToSlot(dieId, slotKey);
        }

        const occupant = this.state.energyDice.find(d => d.assignedTo === slotKey && d.id !== dieId);
        if (!occupant) {
            return this.assignDieToSlot(dieId, slotKey);
        }

        const previousSlot = die.assignedTo || null;
        occupant.assignedTo = previousSlot;
        die.assignedTo = slotKey;
        this.recomputeAllocations();
        this.updateMonsterIntents();

        if (this.eventBus) {
            this.eventBus.emit('AUDIO_SFX', { name: 'dice_swap' });
        }
        return true;
    }

    createDiceComparison() {
        // 射程骰保留原位。剩两骰时，被空出的常规槽加成为零。
        const dice = this.state.energyDice.filter(d => d.assignedTo !== 'range')
            .sort((a, b) => b.value - a.value);
        const rawThreat = this.calculateThreatPreview(0).totalAttack;
        const inRange = this.getMonstersInRange().length > 0;
        const recommended = rawThreat >= 6 ? GUARD_ORDER : (inRange ? ATTACK_ORDER : MOVE_ORDER);
        const comparison = { dice, recommended, alternate: null, gain: null, showingAlternate: false };
        if (!this.state.monsters.some(monster => monster.hp > 0)) return comparison;

        // 原地有目标先试攻击，无目标先试赶路，只提供槽值确实增加的备选。
        const priorities = inRange ? [ATTACK_ORDER, GUARD_ORDER, MOVE_ORDER] : [MOVE_ORDER, GUARD_ORDER, ATTACK_ORDER];
        const bonus = (order, slot) => dice[order.indexOf(slot)]?.value || 0;
        for (const order of priorities) {
            const gain = order.find(slot => bonus(order, slot) > bonus(recommended, slot));
            if (gain) {
                comparison.alternate = order;
                comparison.gain = gain;
                break;
            }
        }
        return comparison;
    }

    autoAssignDice() {
        if (this.state.phase !== 'energy') return false;

        let comparison = this.diceComparison;
        if (comparison) {
            if (!comparison.alternate) return true;
            comparison.showingAlternate = !comparison.showingAlternate;
        } else {
            this.recomputeAllocations();
            comparison = this.createDiceComparison();
        }
        const order = comparison.showingAlternate ? comparison.alternate : comparison.recommended;
        comparison.dice.forEach((die, i) => { die.assignedTo = order[i]; });

        this.recomputeAllocations();
        this.diceComparison = comparison;
        this.updateMonsterIntents();
        if (this.eventBus) {
            this.eventBus.emit('AUDIO_SFX', { name: 'dice_assign', value: comparison.dice[0]?.value || 5 });
        }
        return true;
    }

    clearDieAssignment(dieId) {
        const die = this.state.energyDice.find(d => d.id === dieId);
        if (!die) return false;
        const wasAssigned = Boolean(die.assignedTo);
        die.assignedTo = null;
        this.recomputeAllocations();
        this.updateMonsterIntents();
        if (wasAssigned && this.eventBus) {
            this.eventBus.emit('AUDIO_SFX', { name: 'dice_clear' });
        }
        return true;
    }

    recomputeAllocations() {
        this.diceComparison = null;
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
        this.state.dice.range = range - this.state.player.baseRange;

        this.state.turn.footworkTotal = footwork;
        this.state.turn.subjugationTotal = subjugation;
        this.state.turn.goldenBellTotal = goldenBell;
        this.state.turn.range = range;

        if (this.state.phase === 'adventurer') {
            this.state.turn.footworkRemaining = Math.min(this.state.turn.footworkRemaining, footwork);
            this.state.turn.subjugationRemaining = Math.min(this.state.turn.subjugationRemaining, subjugation);
        } else {
            this.state.turn.footworkRemaining = footwork;
            this.state.turn.subjugationRemaining = subjugation;
        }
    }

    beginAdventurerPhase() {
        const allAssigned = this.state.energyDice.length > 0 && this.state.energyDice.every(d => d.assignedTo);
        if (!allAssigned) {
            if (this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                this.eventBus.emit('TOAST_SHOW', { message: '请先分配全部三颗气运骰！', type: 'warning' });
            }
            return false;
        }

        const assignedSlots = new Set(this.state.energyDice.map(d => d.assignedTo));
        const hasRange = assignedSlots.has('range');
        const hasFootwork = assignedSlots.has('footwork');
        const hasSubjugation = assignedSlots.has('subjugation');
        const hasGoldenBell = assignedSlots.has('goldenBell');

        if (hasRange) {
            if (this.state.player.class !== 'maoshanDaoist' || this.state.levelSkillUsed || assignedSlots.size < 3) {
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                    this.eventBus.emit('TOAST_SHOW', { message: '射程分配无效！', type: 'warning' });
                }
                return false;
            }
            this.state.levelSkillUsed = true;
            this.state.stats.skillsUsed = (this.state.stats.skillsUsed || 0) + 1;
        } else if (!hasFootwork || !hasSubjugation || !hasGoldenBell) {
            if (this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                this.eventBus.emit('TOAST_SHOW', { message: '每个属性槽必须各放一颗骰子！', type: 'warning' });
            }
            return false;
        }

        this.recomputeAllocations();
        this.state.phase = 'adventurer';
        this.state.turn.footworkRemaining = this.state.turn.footworkTotal;
        this.state.turn.subjugationRemaining = this.state.turn.subjugationTotal;
        if (this.state.ui) {
            this.state.ui.selectedDiceId = null;
        }

        this.updateMonsterIntents();
        if (this.eventBus) {
            this.eventBus.emit('AUDIO_SFX', { name: 'turn_begin' });
        }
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
        if (dx > 1 || dy > 1) return Infinity;

        if ((dx === 1 && dy === 0) || (dx === 0 && dy === 1)) return 2;
        if (dx === 1 && dy === 1) return 3;

        return Infinity;
    }

    isBlockedByWall(x, y, walls = null, grid = null) {
        const g = grid || this.state.grid;
        const wList = walls || this.state.walls;
        if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) return true;
        if (wList.some(w => w.x === x && w.y === y)) return true;
        return false;
    }

    isBlocked(x, y) {
        if (this.isBlockedByWall(x, y)) return true;
        if (this.state.monsters.some(m => m.hp > 0 && m.x === x && m.y === y)) return true;
        if (this.state.player.x === x && this.state.player.y === y) return true;
        return false;
    }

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

            if (x !== x0 || y !== y0) {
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
            const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
            if (dist > range) return false;
            return this.hasLineOfSight(p.x, p.y, m.x, m.y);
        });
    }

    attackMonster(monsterIdOrObj) {
        if (this.state.phase !== 'adventurer') return false;

        const targetId = (monsterIdOrObj && typeof monsterIdOrObj === 'object') ? monsterIdOrObj.id : monsterIdOrObj;
        const monster = this.state.monsters.find(m => m.id === targetId);
        if (!monster || monster.hp <= 0) return false;

        const p = this.state.player;
        const dist = Math.max(Math.abs(monster.x - p.x), Math.abs(monster.y - p.y));
        if (dist > this.state.turn.range) {
            if (this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                this.eventBus.emit('TOAST_SHOW', { message: `超出射程（当前射程 ${this.state.turn.range}）！`, type: 'warning' });
            }
            return false;
        }
        if (!this.hasLineOfSight(p.x, p.y, monster.x, monster.y)) {
            if (this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                this.eventBus.emit('TOAST_SHOW', { message: '石壁阻挡视线，无法锁定！', type: 'error' });
            }
            return false;
        }

        const cost = Math.max(0, monster.defense);
        if (this.state.turn.subjugationRemaining < cost) {
            if (this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                this.eventBus.emit('TOAST_SHOW', { message: `破防不足（需 ${cost} 点降伏，当前剩 ${this.state.turn.subjugationRemaining}）`, type: 'error' });
            }
            return false;
        }

        this.spendSubjugation(cost);
        monster.hp = Math.max(0, monster.hp - 1);
        const killed = monster.hp === 0;

        if (this.state.stats) {
            this.state.stats.totalDamageDealt = (this.state.stats.totalDamageDealt || 0) + 1;
            if (killed) {
                this.state.stats.monstersSlain = (this.state.stats.monstersSlain || 0) + 1;
            }
        }

        if (this.state.spriteAnimationManager && this.state.player.spriteId) {
            this.state.spriteAnimationManager.playAnimation('player', this.state.player.spriteId, 'attack');
        }
        if (this.state.spriteAnimationManager && monster.spriteId && !killed) {
            this.state.spriteAnimationManager.playAnimation(monster.id, monster.spriteId, 'hit');
        }

        const mName = monster.name || '妖物';
        this.log(killed ? `斩灭 ${mName}！` : `重创 ${mName} (-1 血)`, 'attack');

        if (this.eventBus) {
            const attackSfxMap = {
                swordMaster: 'attack_sword',
                xingtianWarrior: 'attack_axe',
                maoshanDaoist: 'attack_talisman',
                geomancer: 'attack_compass'
            };
            this.eventBus.emit('AUDIO_SFX', { name: attackSfxMap[p.class] || 'attack_sword' });
            setTimeout(() => {
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: killed ? 'monster_kill' : 'monster_hit' });
                }
            }, 90);

            const ts = GameConfig.TILE_SIZE;
            const px = GameConfig.GRID_OFFSET_X + p.x * ts + ts / 2;
            const py = GameConfig.GRID_OFFSET_Y + p.y * ts + ts / 2;
            const mx = GameConfig.GRID_OFFSET_X + monster.x * ts + ts / 2;
            const my = GameConfig.GRID_OFFSET_Y + monster.y * ts + ts / 2;

            if (dist > 1) {
                this.eventBus.emit('FX_ADD', {
                    type: 'projectile',
                    x: px,
                    y: py,
                    targetX: mx,
                    targetY: my,
                    classId: p.class || 'swordMaster',
                    duration: 180
                });
            }

            this.eventBus.emit('FX_ADD', {
                type: 'slash',
                x: mx,
                y: my,
                classId: p.class || 'swordMaster',
                angle: Math.atan2(my - py, mx - px),
                size: killed ? 62 : 46,
                duration: 360
            });

            this.eventBus.emit('FX_ADD', {
                type: 'burst',
                x: mx,
                y: my,
                color: killed ? GameConfig.COLORS.PRIMARY : GameConfig.COLORS.ATTACK,
                count: killed ? 14 : 8,
                duration: killed ? 520 : 340
            });

            this.eventBus.emit('FX_ADD', {
                type: 'text',
                x: mx,
                y: my - 14,
                text: killed ? '斩灭！' : '-1',
                color: killed ? '#ffe066' : '#ffffff',
                duration: 920
            });

            if (killed) {
                this.eventBus.emit('FX_ADD', {
                    type: 'ink_dissolve',
                    x: mx,
                    y: my,
                    duration: 560
                });
                const remainingAlive = this.state.monsters.filter(m => m.hp > 0).length;
                if (remainingAlive === 0) {
                    this.eventBus.emit('TOAST_SHOW', { message: '群妖尽诛！画卷出口封印已解！', type: 'success' });
                } else {
                    this.eventBus.emit('TOAST_SHOW', { message: `斩灭 ${mName}！`, type: 'success' });
                }
            }

            if (this.state.ui) {
                this.state.ui.screenShakeUntil = Date.now() + (killed ? 220 : 120);
                this.state.ui.screenShakeMag = killed ? 6 : 3;
                if (killed && this.state.ui.inspectedMonsterId === monster.id) {
                    this.state.ui.inspectedMonsterId = null;
                }
            }
        }

        this.updateMonsterIntents();
        return true;
    }

    executeEndTurn() {
        if (this.state.phase !== 'adventurer') return false;

        this.classSystem.onTurnEnd();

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

        if (this.eventBus) {
            this.monsterMoveQueue = [];
            this.generateMonsterMovePaths();
            this.processNextMonsterMove();
        } else {
            this.executeMonsterMovement();
            this.executeMonsterAttack();
        }
    }

    _computeSimulatedMonsterPositions(playerX, playerY) {
        const occupiedTiles = new Set();
        this.state.monsters.forEach(m => {
            if (m.hp > 0) occupiedTiles.add(`${m.x},${m.y}`);
        });
        occupiedTiles.add(`${playerX},${playerY}`);

        const results = [];

        for (const monster of this.state.monsters) {
            if (monster.hp <= 0) continue;

            occupiedTiles.delete(`${monster.x},${monster.y}`);

            const speed = monster.speed || 4;
            const reachablePositions = this.getReachablePositions(monster.x, monster.y, speed, true, playerX, playerY);
            const availablePositions = reachablePositions.filter(pos => !occupiedTiles.has(`${pos.x},${pos.y}`));
            availablePositions.push({ x: monster.x, y: monster.y, cost: 0 });

            let bestMove = null;
            const maxRange = monster.range;

            const firstPriority = availablePositions.filter(pos => {
                const dist = Math.max(Math.abs(pos.x - playerX), Math.abs(pos.y - playerY));
                return dist === maxRange && this.hasLineOfSight(pos.x, pos.y, playerX, playerY);
            });

            if (firstPriority.length > 0) {
                bestMove = firstPriority.reduce((prev, curr) => curr.cost < prev.cost ? curr : prev);
            }

            if (!bestMove) {
                const secondPriority = availablePositions.filter(pos => {
                    const dist = Math.max(Math.abs(pos.x - playerX), Math.abs(pos.y - playerY));
                    return dist <= maxRange && this.hasLineOfSight(pos.x, pos.y, playerX, playerY);
                });

                if (secondPriority.length > 0) {
                    bestMove = secondPriority.reduce((prev, curr) => curr.cost < prev.cost ? curr : prev);
                }
            }

            if (!bestMove && availablePositions.length > 0) {
                bestMove = availablePositions.reduce((best, current) => {
                    const dist = Math.max(Math.abs(current.x - playerX), Math.abs(current.y - playerY));
                    const bestDist = Math.max(Math.abs(best.x - playerX), Math.abs(best.y - playerY));

                    if (dist < bestDist) return current;
                    if (dist === bestDist) return current.cost < best.cost ? current : best;
                    return best;
                });
            }

            const finalX = bestMove ? bestMove.x : monster.x;
            const finalY = bestMove ? bestMove.y : monster.y;
            occupiedTiles.add(`${finalX},${finalY}`);

            results.push({
                monster,
                fromX: monster.x,
                fromY: monster.y,
                toX: finalX,
                toY: finalY
            });
        }

        return results;
    }

    generateMonsterMovePaths() {
        const moves = this._computeSimulatedMonsterPositions(this.state.player.x, this.state.player.y);
        this.monsterMoveQueue = moves.filter(m => m.toX !== m.fromX || m.toY !== m.fromY);
    }

    processNextMonsterMove() {
        if (this.monsterMoveQueue.length === 0) {
            this.executeMonsterAttack();
            return;
        }

        const move = this.monsterMoveQueue.shift();
        const duration = MONSTER_MOVE_DURATION;

        if (this.eventBus) {
            this.eventBus.emit('AUDIO_SFX', { name: 'step' });
            if (this.state.spriteAnimationManager && move.monster.spriteId) {
                const perFrame = Math.max(45, Math.floor(MONSTER_MOVE_DURATION / 4));
                this.state.spriteAnimationManager.playAnimation(move.monster.id, move.monster.spriteId, 'move', { duration: perFrame });
            }
            this.eventBus.emit('FX_ADD', {
                type: 'monster_move_step',
                x: 0,
                y: 0,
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
        } else {
            move.monster.x = move.toX;
            move.monster.y = move.toY;
            move.monster.visualX = move.toX;
            move.monster.visualY = move.toY;
            this.processNextMonsterMove();
        }
    }

    executeMonsterMovement() {
        const moves = this._computeSimulatedMonsterPositions(this.state.player.x, this.state.player.y);
        for (const m of moves) {
            m.monster.x = m.toX;
            m.monster.y = m.toY;
            m.monster.visualX = m.toX;
            m.monster.visualY = m.toY;
        }
    }

    getReachablePositions(startX, startY, maxSpeed, canPassMonsters = false, playerX = null, playerY = null) {
        const px = playerX !== null ? playerX : this.state.player.x;
        const py = playerY !== null ? playerY : this.state.player.y;
        const bestCosts = new Map();
        const bestMap = new Map();
        const queue = [{ x: startX, y: startY, cost: 0 }];

        bestCosts.set(`${startX},${startY}`, 0);

        const directions = [
            { dx: 1, dy: 0, cost: 2 },
            { dx: -1, dy: 0, cost: 2 },
            { dx: 0, dy: 1, cost: 2 },
            { dx: 0, dy: -1, cost: 2 },
            { dx: 1, dy: 1, cost: 3 },
            { dx: 1, dy: -1, cost: 3 },
            { dx: -1, dy: 1, cost: 3 },
            { dx: -1, dy: -1, cost: 3 }
        ];

        while (queue.length > 0) {
            queue.sort((a, b) => a.cost - b.cost);
            const current = queue.shift();

            const curKey = `${current.x},${current.y}`;
            if (current.cost > (bestCosts.get(curKey) ?? Infinity)) continue;

            for (const dir of directions) {
                const newX = current.x + dir.dx;
                const newY = current.y + dir.dy;
                const newCost = current.cost + dir.cost;

                if (newCost > maxSpeed) continue;
                if (this.isBlockedByWall(newX, newY)) continue;
                if (!canPassMonsters && this.isBlocked(newX, newY)) continue;
                if (px === newX && py === newY) continue;

                const key = `${newX},${newY}`;
                const prevBest = bestCosts.get(key);
                if (prevBest === undefined || newCost < prevBest) {
                    bestCosts.set(key, newCost);
                    const entry = { x: newX, y: newY, cost: newCost };
                    bestMap.set(key, entry);
                    queue.push(entry);
                }
            }
        }

        return Array.from(bestMap.values());
    }

    executeMonsterAttack() {
        const player = this.state.player;
        let totalAttack = 0;
        const attackingMonsters = [];

        for (const monster of this.state.monsters) {
            if (monster.hp <= 0) continue;

            const dist = Math.max(Math.abs(monster.x - player.x), Math.abs(monster.y - player.y));
            if (dist > monster.range) continue;
            if (!this.hasLineOfSight(monster.x, monster.y, player.x, player.y)) continue;

            totalAttack += monster.attack;
            attackingMonsters.push(monster);
        }

        if (totalAttack > 0) {
            const def = Math.max(1, this.state.turn.goldenBellTotal);
            const damage = Math.floor(totalAttack / def);
            const blocked = Math.max(0, totalAttack - damage * def);
            if (this.state.stats) {
                this.state.stats.totalDamageBlocked = (this.state.stats.totalDamageBlocked || 0) + (damage === 0 ? totalAttack : blocked);
            }

            if (this.state.spriteAnimationManager) {
                for (const monster of attackingMonsters) {
                    if (monster.spriteId) {
                        this.state.spriteAnimationManager.playAnimation(monster.id, monster.spriteId, 'attack');
                    }
                }
                if (player.spriteId && damage > 0) {
                    this.state.spriteAnimationManager.playAnimation('player', player.spriteId, 'hit');
                }
            }

            if (this.state.player.hp > 0) {
                if (damage > 0) {
                    this.state.player.hp = Math.max(0, this.state.player.hp - damage);
                    this.log(`群妖合击 ${totalAttack} ÷ 护体 ${def} → 损道行 ${damage} 点`, 'damage');
                } else {
                    this.log(`群妖合击 ${totalAttack} ÷ 护体 ${def} → 金钟无伤！`, 'info');
                }

                if (this.eventBus) {
                    const ts = GameConfig.TILE_SIZE;
                    const px = GameConfig.GRID_OFFSET_X + player.x * ts + ts / 2;
                    const py = GameConfig.GRID_OFFSET_Y + player.y * ts + ts / 2;

                    for (const m of attackingMonsters) {
                        const mx = GameConfig.GRID_OFFSET_X + m.x * ts + ts / 2;
                        const my = GameConfig.GRID_OFFSET_Y + m.y * ts + ts / 2;
                        this.eventBus.emit('FX_ADD', {
                            type: 'monster_beam',
                            x: mx,
                            y: my,
                            targetX: px,
                            targetY: py,
                            duration: 380
                        });
                    }

                    if (damage > 0) {
                        this.eventBus.emit('AUDIO_SFX', { name: 'player_hit' });
                        this.eventBus.emit('FX_ADD', {
                            type: 'text',
                            x: px,
                            y: py - 12,
                            text: `-${damage} 道行`,
                            color: GameConfig.COLORS.DANGER,
                            duration: 1250
                        });
                        this.eventBus.emit('FX_ADD', { type: 'burst', x: px, y: py, color: GameConfig.COLORS.DANGER, count: 12 });
                        this.eventBus.emit('TOAST_SHOW', { message: `受 ${totalAttack} 点合击（护体 ${def}），损 ${damage} 点道行！`, type: 'error' });
                        if (this.state.ui) {
                            this.state.ui.screenShakeUntil = Date.now() + 260;
                            this.state.ui.screenShakeMag = 8;
                        }
                    } else {
                        this.eventBus.emit('AUDIO_SFX', { name: 'player_block' });
                        this.eventBus.emit('FX_ADD', {
                            type: 'shield_ring',
                            x: px,
                            y: py,
                            duration: 550
                        });
                        this.eventBus.emit('FX_ADD', {
                            type: 'text',
                            x: px,
                            y: py - 12,
                            text: '金钟免伤！',
                            color: GameConfig.COLORS.INFO,
                            duration: 1100
                        });
                        this.eventBus.emit('TOAST_SHOW', { message: `护体 ${def} 完美化解 ${totalAttack} 点妖袭！`, type: 'info' });
                    }
                }
            }
        }

        if (this.state.player.hp <= 0) {
            this.state.phase = 'game_over';
            if (this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'gameover' });
                this.eventBus.emit('GAME_OVER', {});
            }
        } else {
            this.startTurn();
        }
    }

    useActiveSkill() {
        const ok = this.classSystem.useActiveSkill(
            () => this.rollEnergyDice(),
            () => this.recomputeAllocations()
        );
        this.updateMonsterIntents();
        return ok;
    }

    getReachableTiles() {
        if (this.state.phase !== 'adventurer') return [];
        return this.findReachableTiles(this.state.turn.footworkRemaining);
    }

    findReachableTiles(maxFootwork) {
        if (maxFootwork < 2) return [];

        const startX = this.state.player.x;
        const startY = this.state.player.y;

        const bestCosts = new Map();
        const results = new Map();
        const queue = [{ x: startX, y: startY, cost: 0, path: [] }];
        bestCosts.set(`${startX},${startY}`, 0);

        const offsets = [
            { dx: 1, dy: 0, c: 2 }, { dx: -1, dy: 0, c: 2 },
            { dx: 0, dy: 1, c: 2 }, { dx: 0, dy: -1, c: 2 },
            { dx: 1, dy: 1, c: 3 }, { dx: 1, dy: -1, c: 3 },
            { dx: -1, dy: 1, c: 3 }, { dx: -1, dy: -1, c: 3 }
        ];

        while (queue.length > 0) {
            queue.sort((a, b) => a.cost - b.cost);
            const cur = queue.shift();
            const curKey = `${cur.x},${cur.y}`;
            if (cur.cost > (bestCosts.get(curKey) ?? Infinity)) continue;

            for (const o of offsets) {
                const nx = cur.x + o.dx;
                const ny = cur.y + o.dy;
                const nextCost = cur.cost + o.c;

                if (nextCost > maxFootwork) continue;
                if (this.isBlocked(nx, ny)) continue;

                const nKey = `${nx},${ny}`;
                const prev = bestCosts.get(nKey);
                if (prev === undefined || nextCost < prev) {
                    bestCosts.set(nKey, nextCost);
                    const nextPath = [...cur.path, { x: nx, y: ny, stepCost: o.c }];
                    const node = { x: nx, y: ny, cost: nextCost, path: nextPath };
                    results.set(nKey, node);
                    queue.push(node);
                }
            }
        }

        return Array.from(results.values());
    }

    findPathTo(targetX, targetY, { approachOpenExit = false } = {}) {
        const tiles = this.getReachableTiles();
        const target = tiles.find(t => t.x === targetX && t.y === targetY);
        if (target || !approachOpenExit || tiles.length === 0) return target || null;
        if (targetX !== this.state.exit.x || targetY !== this.state.exit.y) return null;
        if (this.state.monsters.some(m => m.hp > 0)) return null;

        // On a cleared floor only walls block passage. Measure the remaining
        // cost from every tile by exploring outward from the stairs.
        const positions = this.getReachablePositions(targetX, targetY, Infinity, true, targetX, targetY);
        const distance = new Map(positions.map(pos => [`${pos.x},${pos.y}`, pos.cost]));
        const player = this.state.player;
        const totalCost = distance.get(`${player.x},${player.y}`);
        let approach = null;
        for (const tile of tiles) {
            const remaining = distance.get(`${tile.x},${tile.y}`);
            if (tile.cost + remaining === totalCost && (!approach || tile.cost > approach.cost)) {
                approach = tile;
            }
        }
        return approach;
    }

    calculateThreatPreview(overrideDefense = null, position = this.state.player) {
        const { x: px, y: py } = position;
        const simulated = this._computeSimulatedMonsterPositions(px, py);

        let totalAttack = 0;
        const attackers = [];

        for (const sim of simulated) {
            const m = sim.monster;
            const dist = Math.max(Math.abs(sim.toX - px), Math.abs(sim.toY - py));
            if (dist <= m.range && this.hasLineOfSight(sim.toX, sim.toY, px, py)) {
                totalAttack += m.attack;
                attackers.push({
                    id: m.id,
                    name: m.name,
                    attack: m.attack,
                    fromX: sim.fromX,
                    fromY: sim.fromY,
                    toX: sim.toX,
                    toY: sim.toY
                });
            }
        }

        const def = Math.max(1, overrideDefense !== null ? overrideDefense : (this.state.turn.goldenBellTotal || this.state.player.baseDefense || 1));
        const predictedDamage = Math.floor(totalAttack / def);
        const nextBreakpoint = predictedDamage > 0 ? (Math.floor(totalAttack / predictedDamage) + 1) : def;

        return {
            totalAttack,
            defense: def,
            predictedDamage,
            nextBreakpoint,
            attackers
        };
    }

    setLandingPreview(position) {
        const tile = position && this.allocationMoves.find(t => t.x === position.x && t.y === position.y);
        this.plannedLanding = tile
            ? { x: tile.x, y: tile.y, threat: this.calculateThreatPreview(null, tile) }
            : null;
    }

    updateMonsterIntents() {
        this.allocationMoves = this.state.phase === 'energy'
            ? this.findReachableTiles(this.state.turn.footworkTotal)
            : [];
        if (this.plannedLanding) this.setLandingPreview(this.plannedLanding);
        this.state.threatPreview = this.calculateThreatPreview();
        return this.state.threatPreview;
    }
}
