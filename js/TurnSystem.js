import { reachable, stepCost } from './GridRoutes.js';
import { strikeBarrier } from './StrikeBarrier.js';
import { ClassSystem } from './ClassSystem.js';
import { GameConfig } from './GameConfig.js';
import { playAttackPose, playStrike, showMonsterStep, playPlacement } from './BattleFeedback.js';
import { diceAdvice } from './DiceAdvice.js';
import { talismanAdvice, withRangeDie } from './TalismanAdvice.js';
import { keepWitness } from './Revisit.js';
import { hitLimit } from './StrikePreview.js';
import { practiceAllows } from './Practice.js';
import { revisitDice } from './levels/RevisitDice.js';
import { isGuide, riddleGoal } from './RiddleGoal.js';
import { sigilEffect } from './CaseSigils.js';

const MONSTER_MOVE_DURATION = 220;
const ROLL_AFTER_HIT_MS = 160;

function cellSnapshot({ x, y, hp }) {
    return { x, y, hp };
}

function sameCells(cells, snapshot) {
    if (cells.length !== snapshot.length) return false;
    for (let i = 0; i < cells.length; i++) {
        const { x, y, hp } = cells[i];
        if (x !== snapshot[i].x || y !== snapshot[i].y || hp !== snapshot[i].hp) return false;
    }
    return true;
}

// 原地出剑只受石壁遮挡。每剑减一血，先算防御低的目标就能得到总剑数上限。
function stationaryHits(trial, limits, power) {
    const targets = trial.getMonstersInRange();
    // 仅排序射程内的临时数组，不改变实盘的目标和妖物行动顺序。
    if (targets.length > 1) targets.sort((a, b) => a.defense - b.defense);
    let hits = 0;
    for (const target of targets) {
        const cost = target.defense;
        if (cost > power) break;
        const limit = limits.get(target);
        if (!limit) continue;
        const count = cost > 0 ? Math.min(limit, Math.floor(power / cost)) : limit;
        hits += count;
        power -= count * cost;
    }
    // 多妖时逐只都可斩，未取证前合起来仍须给全场留一血。
    const { revisit, evidence, monsters } = trial.state;
    if (hits && revisit && !evidence?.taken) {
        const hp = monsters.reduce((sum, m) => sum + m.hp, 0);
        return Math.min(hits, hp - 1);
    }
    return hits;
}

export class TurnSystem {
    constructor(gameState, eventBus = null) {
        this.state = gameState;
        this.eventBus = eventBus;
        this.classSystem = new ClassSystem(gameState, eventBus);
        this.allocationMoves = [];
        this.moveCache = null;
        this.plannedLanding = null;
        this.diceComparison = null;
        this.monsterMoveQueue = [];
    }

    log(text, type = 'info') {
        if (!this.state.combatLog) this.state.combatLog = [];
        this.state.combatLog.push({ text, type, turn: this.state.levelIndex });
        if (this.state.combatLog.length > 50) this.state.combatLog.shift();
    }

    startTurn(afterAttack = false) {
        if (this.state.school?.finishedAt != null) return;
        if (this.state.stats) {
            this.state.stats.turnsTaken = (this.state.stats.turnsTaken || 0) + 1;
        }
        this.log(`--- 第 ${this.state.stats ? this.state.stats.turnsTaken : 1} 回合 ---`, 'info');
        const { school, practice, riddle, revisit, caseId, levelIndex, stats } = this.state;
        const preview = this.state.debug && !caseId && !this.state.savedDie
            && levelIndex === this.state.debugOpening?.level ? this.state.debugOpening : null;
        const fixed = revisit ? revisitDice(caseId, levelIndex, stats.turnsTaken)
            : (school || practice || riddle || preview)?.rolls?.[stats?.turnsTaken - 1];
        this.rollEnergyDice(false, fixed);
        this.state.turnBonus = this.state.sigilAtEnd?.next || null;
        this.state.sigilAtEnd = null;
        this.state.phase = 'rolling';
        this.state.rollEndTime = Date.now() + (this.state.travelling ? 280 : 600);

        this.state.selectedTile = null;
        this.state.turnOrigin = null;
        this.state.turn.barrier = null;
        this.state.turn.rerollUsed = false;
        this.state.turn.skillUsed = false;
        this.recomputeAllocations();

        // 合击声先落，下一手仍按原时钟揭骰。暂停补时或换了一手就放弃这次音效。
        this.rollCue = afterAttack && this.eventBus ? {
            at: Date.now() + ROLL_AFTER_HIT_MS, end: this.state.rollEndTime, dice: this.state.energyDice
        } : null;
        if (!this.rollCue) this.eventBus?.emit('AUDIO_SFX', { name: 'dice_roll' });

        this.updateMonsterIntents();
        this.eventBus?.emit('TURN_READY', {});
    }

    update() {
        if (this.state.phase !== 'rolling') {
            this.rollCue = null;
            return;
        }
        const now = Date.now();
        const cue = this.rollCue;
        if (cue && now >= cue.at) {
            this.rollCue = null;
            if (cue.end === this.state.rollEndTime && cue.dice === this.state.energyDice && now < cue.end) {
                this.eventBus.emit('AUDIO_SFX', { name: 'dice_roll' });
            }
        }
        if (now >= this.state.rollEndTime) {
            this.state.phase = 'energy';
            this.updateMonsterIntents();
            this.state.turn.barrier = strikeBarrier(this);
        }
    }

    rollEnergyDice(keepGold = false, fixedRoll = null) {
        this.diceComparison = null;
        if (this.state.ui) this.state.ui.selectedDiceId = null;
        const gold = keepGold ? this.state.energyDice.find(die => die.isSaved) : this.state.savedDie;
        const fixed = Array.isArray(fixedRoll) && fixedRoll.length === 3
            && fixedRoll.every(n => Number.isInteger(n) && n >= 1 && n <= 6);
        // 只有试招允许金骰替换题面首骰。其余固定局保留完整三骰。
        const useGold = gold && (!fixed || Boolean(this.state.school));
        const rolled = [0, 1, 2].map(i => {
            if (i === 0 && useGold) return { ...gold, id: 'd1', assignedTo: null, isSaved: true };
            const value = fixed ? fixedRoll[i] : Math.floor(Math.random() * 6) + 1;
            return { id: `d${i + 1}`, value, assignedTo: null };
        });
        this.state.savedDie = null;
        if (useGold && !keepGold) {
            this.eventBus?.emit('TOAST_SHOW', { message: '【御剑术】上回合金骰现世！', type: 'special' });
        }

        const dice = this.classSystem.onRollDice(rolled);

        this.state.energyDice = dice;
        if (this.state.stats) {
            this.state.stats.diceRolled = (this.state.stats.diceRolled || 0) + 3;
        }
        this.log(`掷出气运骰: [${dice.map(d => d.value).join(', ')}]`, 'info');
    }

    // 广告奖励不占用门派次数，不触发新回合，也不消耗御剑师的金骰。
    applyVideoReward(kind) {
        const state = this.state;
        if (state.fixedBattle) return false;
        if (kind === 'revive' && state.canRevive) {
            state.checkpoint.reviveUsed = true;
            state.player.hp = state.reviveHp;
            state.turn.waitRounds = 0;
            state.lastHit = null;
            this.startTurn();
            return true;
        }
        if (kind !== 'reroll' || !state.canReroll) return false;
        state.checkpoint.rerollUsed = true;
        this.plannedLanding = null;
        this.rollEnergyDice(true);
        this.recomputeAllocations();
        state.phase = 'rolling';
        state.rollEndTime = Date.now() + 450;
        this.updateMonsterIntents();
        if (this.eventBus) this.eventBus.emit('AUDIO_SFX', { name: 'dice_roll' });
        return true;
    }

    canAssignTo(slotKey) {
        if (this.state.practice && slotKey === 'range') return false;
        return this.classSystem.canAssignTo(slotKey);
    }

    // 借用只读的棋盘和 GameState 的访问器，配骰涉及的可写对象独立。
    previewTurn() {
        return new TurnSystem(Object.assign(Object.create(this.state), {
            energyDice: this.state.energyDice.map(d => ({ ...d })),
            ui: null, turn: {}, dice: {}
        }));
    }

    // 只比较已落骰不再改动的所有补法。妖物行动与配槽无关，同一落点只预演一次。
    guardRange(position, threat) {
        const { energyDice, sigils } = this.state;
        const placed = energyDice.filter(d => d.assignedTo).map(d => d.assignedTo);
        let defense = threat.defense;
        let highest = defense;
        if (placed.length < energyDice.length && (!placed.includes('goldenBell')
            || sigils?.some(t => t.x === position.x && t.y === position.y))) {
            const trial = this.previewTurn();
            const pending = trial.state.energyDice.filter(d => !d.assignedTo);
            const open = Object.values(GameConfig.SLOT_KEYS).filter(k => !placed.includes(k) && this.canAssignTo(k));
            const guards = [];
            function finish(index) {
                if (index === pending.length) {
                    trial.recomputeAllocations();
                    const seal = sigilEffect(trial.state, position, position.cost || 0);
                    guards.push(trial.state.turn.goldenBellTotal + (seal?.guard || 0));
                    return;
                }
                for (const key of open) {
                    if (pending.some(d => d.assignedTo === key)) continue;
                    pending[index].assignedTo = key;
                    finish(index + 1);
                    pending[index].assignedTo = null;
                }
            }
            finish(0);
            if (guards.length) {
                defense = Math.max(1, Math.min(...guards));
                highest = Math.max(1, ...guards);
            }
        }
        return {
            defense, highest,
            bestLoss: Math.floor(threat.totalAttack / highest),
            loss: Math.floor(threat.totalAttack / defense)
        };
    }

    get pendingGuard() {
        const { phase, sigils, energyDice, player, threatPreview } = this.state;
        if (phase !== 'energy' || !sigils?.length || !energyDice.some(d => !d.assignedTo)
            || !energyDice.some(d => d.assignedTo === 'goldenBell')) return null;
        const tile = this.plannedLanding;
        if (!sigils.some(t => (t.x === player.x && t.y === player.y)
            || (t.x === tile?.x && t.y === tile.y))) return null;
        if (this.pendingPreview?.threat !== threatPreview || this.pendingPreview.tile !== tile) {
            const origin = this.guardRange(player, threatPreview);
            this.pendingPreview = {
                threat: threatPreview, tile, origin,
                target: tile ? this.guardRange(tile, tile.threat) : origin
            };
        }
        return this.pendingPreview;
    }

    // 一次拿骰只算一遍所有合法去处。试放不触碰当前骰池、试配路线、技能或事件总线。
    get diePreview() {
        const { phase, ui, energyDice } = this.state;
        const id = ui?.draggingDiceId || ui?.selectedDiceId;
        if (phase !== 'energy' || !id || ui.dialog || ui.showHelpModal) return null;
        const die = energyDice.find(item => item.id === id);
        if (!die) return null;
        if (this.heldPreview?.die === die && this.heldPreview.guide === ui.riddleGuide) return this.heldPreview;
        const slots = {};
        const limits = new Map();
        let threshold = Infinity;
        for (const monster of this.state.monsters) {
            const hits = hitLimit(this.state, monster);
            if (!hits) continue;
            limits.set(monster, hits);
            threshold = Math.min(threshold, monster.defense);
        }
        for (const key of Object.values(GameConfig.SLOT_KEYS)) {
            if (key === die.assignedTo || !this.canAssignTo(key)) continue;
            const returned = energyDice.find(item => item.assignedTo === key)?.value || 0;
            const trial = this.previewTurn();
            trial.assignOrSwapDie(id, key);
            const { turn, threatPreview } = trial.state;
            const total = key === 'range' ? turn.range : turn[key + 'Total'];
            const slot = { total, returned, ...trial.guardRange(this.state.player, threatPreview) };
            if (key === 'footwork') {
                // 首回合配齐三骰才放开原阵的两个落点。其余两轮只计练习允许的格子。
                slot.moves = this.state.practice && this.state.stats.turnsTaken > 1
                    ? trial.allocationMoves.filter(t => practiceAllows(this.state, `tile:${t.x},${t.y}`)).length
                    : trial.allocationMoves.length;
            }
            if (key === 'range') slot.targets = trial.getMonstersInRange().filter(m => limits.has(m)).length;
            if (key === 'subjugation') {
                slot.threshold = limits.size ? threshold : 0;
                slot.hits = total >= threshold ? stationaryHits(trial, limits, total) : 0;
            }
            slots[key] = slot;
        }
        this.heldPreview = { die, slots, guide: ui.riddleGuide };
        return this.heldPreview;
    }

    assignDieToSlot(dieId, slotKey) {
        if (this.state.phase === 'adventurer') return false;
        const die = this.state.energyDice.find(d => d.id === dieId);
        if (!die) return false;

        if (!this.canAssignTo(slotKey)) {
            if (this.state.practice) return false;
            if (slotKey === 'range' && this.eventBus) {
                const msg = this.state.riddle ? '残局射程固定，不能放骰'
                    : this.state.player.class !== 'maoshanDaoist' ? '唯【茅山道士】可引符入【射程】槽'
                    : this.state.levelSkillUsed ? '本层【符箓】已使用，射程槽已封锁' : '射程已覆盖全图，无需符箓';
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

        const moved = die.assignedTo !== slotKey;
        die.assignedTo = slotKey;
        this.recomputeAllocations();
        this.updateMonsterIntents();

        if (this.eventBus) {
            this.eventBus.emit('AUDIO_SFX', { name: 'dice_assign', value: die.value });
            if (moved) playPlacement(this, slotKey);
        }

        return true;
    }

    assignOrSwapDie(dieId, slotKey) {
        if (this.state.phase === 'adventurer') return false;
        const die = this.state.energyDice.find(d => d.id === dieId);
        if (!die) return false;

        if (!this.canAssignTo(slotKey)) {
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
            playPlacement(this, slotKey);
            if (previousSlot) playPlacement(this, previousSlot);
        }
        return true;
    }

    autoAssignDice() {
        if (this.state.riddle || this.state.school || this.state.phase !== 'energy') return false;

        let comparison = this.diceComparison;
        if (comparison) {
            if (!comparison.alternate) {
                this.clearInspection();
                return true;
            }
            comparison.showingAlternate = !comparison.showingAlternate;
        } else {
            this.recomputeAllocations();
            comparison = diceAdvice(this);
        }
        const order = comparison.showingAlternate ? comparison.alternate : comparison.recommended;
        comparison.dice.forEach((die, i) => {
            if (die.assignedTo !== order[i] && this.eventBus) playPlacement(this, order[i]);
            die.assignedTo = order[i];
        });

        this.recomputeAllocations();
        this.diceComparison = comparison;
        this.updateMonsterIntents();
        if (comparison.primaryIntent) {
            this.setLandingPreview(comparison.showingAlternate ? comparison.alternateLanding : comparison.primaryLanding);
            if (this.state.player.class === 'maoshanDaoist') comparison.talisman = talismanAdvice(this);
        }
        if (this.eventBus) {
            this.eventBus.emit('AUDIO_SFX', { name: 'dice_assign', value: comparison.dice[0]?.value || 5 });
        }
        return true;
    }

    clearDieAssignment(dieId) {
        if (this.state.phase === 'adventurer') return false;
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

    clearInspection() {
        if (!this.state.ui) return;
        this.state.ui.inspectedMonsterId = null;
        this.state.ui.inspectionUntil = 0;
    }

    recomputeAllocations() {
        this.heldPreview = null;
        this.clearInspection();
        this.diceComparison = null;
        this.strikeCue = null;
        this.holdStrike = false;
        const source = this.classSystem.rangeOrigin;
        if (source && (source.die.assignedTo !== 'range' || !this.state.energyDice.includes(source.die)
            || this.state.energyDice.some(d => d.assignedTo === source.slot))) this.classSystem.rangeOrigin = null;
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

        // 地印只在承接的这一回合生效。重配、互换和重投都从基础值重算。
        const bonus = this.state.turnBonus;
        if (bonus) {
            footwork += bonus.speed;
            subjugation += bonus.attack;
            range += bonus.range;
        }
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

    // 切换试配时重算。手选别的落点后不推荐原路线，也不替玩家启用技能。
    get suggestedTalisman() {
        const plan = this.diceComparison;
        if (!plan?.talisman) return null;
        const expected = plan.showingAlternate ? plan.alternateLanding : plan.primaryLanding;
        const tile = this.plannedLanding;
        return tile?.x === expected?.x && tile?.y === expected?.y ? plan.talisman : null;
    }

    // 试配只承诺金框落点。手选别处、换目标或多走一步时，撤下旧方案。
    get shownStrike() {
        if (this.state.phase === 'adventurer') return this.strikeCue;
        if (this.state.phase !== 'energy') return null;
        const plan = this.diceComparison;
        const strike = plan?.showingAlternate ? plan.strike : plan?.primaryStrike || this.strikeCue;
        if (!strike) return null;
        const tile = this.plannedLanding || this.state.player;
        return tile.x === strike.tile.x && tile.y === strike.tile.y ? strike : null;
    }

    get allocationIssue() {
        const dice = this.state.energyDice;
        if (dice.length !== 3 || dice.some(d => !d.assignedTo)) return '请先分配全部三颗气运骰！';
        const slots = new Set(dice.map(die => die.assignedTo));
        if (slots.has('range') && (!this.canAssignTo('range') || slots.size !== 3)) return '射程分配无效！';
        if (slots.size !== 3 || dice.some(d => !this.canAssignTo(d.assignedTo))) return '每个属性槽必须各放一颗骰子！';
        return null;
    }

    // 移动只暂时固定配骰。每次有效出剑都把返回点推进到当前格，旧位置和攻击结果不可撤销。
    markTurnOrigin(locked) {
        const { player, turn, evidence } = this.state;
        this.state.turnOrigin = {
            x: player.x, y: player.y, footworkRemaining: turn.footworkRemaining, locked,
            evidenceTaken: Boolean(evidence?.taken)
        };
    }

    get canReturnToOrigin() {
        const { phase, turnOrigin, turn, player, travelling, practice, school, revisit } = this.state;
        return phase === 'adventurer' && !player.isMoving && !travelling && practice?.finishedAt == null
            && school?.finishedAt == null && revisit?.wonAt == null && Boolean(turnOrigin)
            && turn.footworkRemaining < turnOrigin.footworkRemaining;
    }

    returnToOrigin() {
        if (!this.canReturnToOrigin) return false;
        const { player, turn, turnOrigin: origin, evidence, stats, ui } = this.state;
        Object.assign(player, { x: origin.x, y: origin.y, visualX: origin.x, visualY: origin.y });
        if (evidence) evidence.taken = origin.evidenceTaken;
        turn.footworkRemaining = origin.footworkRemaining;
        this.state.selectedTile = null;
        this.clearInspection();
        if (ui) ui.strikeOnArrival = null;
        this.holdStrike = false;
        this.strikeCue = null;
        if (!origin.locked) {
            // 只退还本次行动暂扣的符箓。重投、耗血、奖励次数都保留。
            if (this.state.energyDice.some(d => d.assignedTo === 'range')) {
                this.state.levelSkillUsed = false;
                stats.skillsUsed--;
            }
            this.state.phase = 'energy';
            this.state.turnOrigin = null;
            this.recomputeAllocations();
        }
        this.updateMonsterIntents();
        return true;
    }

    beginAdventurerPhase() {
        if (this.state.school?.finishedAt != null || this.state.phase === 'adventurer') return false;
        const issue = this.allocationIssue;
        if (issue) {
            this.eventBus?.emit('AUDIO_SFX', { name: 'error' });
            this.eventBus?.emit('TOAST_SHOW', { message: issue, type: 'warning' });
            return false;
        }
        if (this.state.energyDice.some(d => d.assignedTo === 'range')) {
            this.state.levelSkillUsed = true;
            this.state.stats.skillsUsed = (this.state.stats.skillsUsed || 0) + 1;
        }

        const strike = this.shownStrike;
        this.recomputeAllocations();
        if (strike) this.strikeCue = { ...strike };
        this.state.phase = 'adventurer';
        this.state.turn.footworkRemaining = this.state.turn.footworkTotal;
        this.state.turn.subjugationRemaining = this.state.turn.subjugationTotal;
        this.markTurnOrigin(false);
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
        this.holdStrike = false;
        return true;
    }

    spendSubjugation(cost) {
        if (this.state.phase !== 'adventurer') return false;
        if (this.state.turn.subjugationRemaining < cost) return false;
        this.state.turn.subjugationRemaining -= cost;
        return true;
    }

    getMoveCost(fromX, fromY, toX, toY) {
        return stepCost(toX - fromX, toY - fromY);
    }

    isBlockedByWall(x, y, walls = null, grid = null) {
        const g = grid || this.state.grid;
        const wList = walls || this.state.walls;
        if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) return true;
        if (wList.some(w => w.x === x && w.y === y)) return true;
        return false;
    }

    isBlocked(x, y, origin = this.state.player) {
        if (this.isBlockedByWall(x, y)) return true;
        if (this.state.monsters.some(m => m.hp > 0 && m.x === x && m.y === y)) return true;
        if (origin.x === x && origin.y === y) return true;
        return false;
    }

    hasLineOfSight(x0, y0, x1, y1) {
        return this.firstBlockingWall(x0, y0, x1, y1) === null;
    }

    // 返回首面石障，畅通返回 null。非法端点返回 undefined，不可出剑也不标记石障。
    firstBlockingWall(x0, y0, x1, y1) {
        // 视线每次走一整格。缺失或带小数的终点永远不可能到达。
        const grid = this.state.grid;
        if (!grid || !Number.isInteger(x0) || !Number.isInteger(y0) || !Number.isInteger(x1) || !Number.isInteger(y1)
            || x0 < 0 || x0 >= grid.cols || x1 < 0 || x1 >= grid.cols
            || y0 < 0 || y0 >= grid.rows || y1 < 0 || y1 >= grid.rows) return undefined;
        const dx = Math.abs(x1 - x0);
        const dy = Math.abs(y1 - y0);
        const sx = (x0 < x1) ? 1 : -1;
        const sy = (y0 < y1) ? 1 : -1;
        let err = dx - dy;

        let x = x0;
        let y = y0;

        while (true) {
            if (x === x1 && y === y1) break;

            if (x !== x0 || y !== y0) {
                const wall = this.state.walls.find(w => w.x === x && w.y === y);
                if (wall) return wall;
            }

            let e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x += sx; }
            if (e2 < dx) { err += dx; y += sy; }
        }
        return null;
    }

    getMonstersInRange(p = this.state.player) {
        const range = this.state.turn.range;

        return this.state.monsters.filter(m => {
            if (m.hp <= 0) return false;
            const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
            if (dist > range) return false;
            return this.hasLineOfSight(p.x, p.y, m.x, m.y);
        });
    }

    // 配骰时也可先检查目标。误点超出射程、被墙挡住或无法破防的妖物不会锁住配骰。
    canAttack(monster) {
        if (!monster || monster.hp <= 0 || this.state.player.isMoving) return false;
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

        if (monster.hp === 1 && keepWitness(this.state, monster)) {
            this.eventBus?.emit('TOAST_SHOW', { message: '先经过「证」字格，再斩最后一妖', type: 'info' });
            return false;
        }
        return true;
    }

    attackMonster(monsterIdOrObj) {
        if (this.state.phase !== 'adventurer') return false;
        const id = typeof monsterIdOrObj === 'object' ? monsterIdOrObj?.id : monsterIdOrObj;
        const monster = this.state.monsters.find(m => m.id === id);
        if (!this.canAttack(monster)) return false;
        const p = this.state.player;
        const dist = Math.max(Math.abs(monster.x - p.x), Math.abs(monster.y - p.y));
        const cost = Math.max(0, monster.defense);
        this.spendSubjugation(cost);
        this.markTurnOrigin(true);
        const cue = this.strikeCue;
        const matched = cue && cue.monster === monster
            && (cue.beforeMove || (cue.tile.x === p.x && cue.tile.y === p.y));
        if (matched) cue.hits--;
        this.holdStrike = Boolean(matched && cue.stop && cue.hits === 0);
        if (!matched || !cue.hits) this.strikeCue = null;
        monster.hp = Math.max(0, monster.hp - 1);
        const killed = monster.hp === 0;

        if (this.state.stats) {
            this.state.stats.totalDamageDealt = (this.state.stats.totalDamageDealt || 0) + 1;
            if (killed) {
                this.state.stats.monstersSlain = (this.state.stats.monstersSlain || 0) + 1;
            }
        }

        playAttackPose(this.state, this.state.player, monster, dist > 1);
        const mName = monster.name || '妖物';
        this.log(killed ? `斩灭 ${mName}！` : `重创 ${mName} (-1 血)`, 'attack');

        if (this.eventBus) {
            playStrike(this.state, this.eventBus, monster, killed, dist > 1);
            if (killed && this.state.ui?.inspectedMonsterId === monster.id) this.state.ui.inspectedMonsterId = null;
            if (killed && !this.state.fixedBattle && !this.state.monsters.some(m => m.hp > 0)) {
                this.eventBus.emit('TOAST_SHOW', { message: this.state.onStairs ? '封印已解，点脚下或下方过层' : '封印已解，点下方前往阶梯', type: 'success' });
            }
        }

        // 进退两步分别消耗轻功。最后一剑后才引导撤步，地印按实际余点重算。
        const retreat = matched && !cue.hits && (cue.beforeMove ? cue.tile : cue.retreat);
        this.state.selectedTile = retreat
            ? { ...retreat, withdraw: true, threat: this.calculateThreatPreview(null, retreat, true) }
            : null;
        if (killed && this.state.school && !this.state.monsters.some(m => m.hp > 0)) this.finishSchool(true);
        else if (killed && isGuide(this.state.riddle, monster)) this.checkRiddleEnd();
        else {
            this.updateMonsterIntents();
            if (!matched) this.suggestWithdrawal();
        }
        return true;
    }

    // 手动出剑也能找退路。仍有降伏可攻时保留连斩机会，不替玩家决定收剑。
    suggestWithdrawal() {
        const { turn, monsters, fixedBattle, threatPreview } = this.state;
        if (fixedBattle || !threatPreview.predictedDamage || turn.footworkRemaining < 2
            || monsters.some(m => m.hp > 0 && m.defense <= turn.subjugationRemaining)) return;
        for (const { x, y, cost } of this.getReachableTiles()) {
            const threat = this.calculateThreatPreview(null, { x, y, cost }, true);
            if (threat.predictedDamage > 0) continue;
            this.state.selectedTile = { x, y, cost, withdraw: true, threat };
            return;
        }
    }

    // 末轮漏出最后几剑时，按妖物移动前的站位解释这次失手。
    missedSchoolFinish() {
        const { monsters, turn } = this.state;
        const alive = monsters.filter(m => m.hp > 0);
        if (alive.length !== 1) return null;
        const enemy = alive[0];
        if (enemy.hp * enemy.defense > turn.subjugationRemaining) return null;
        let cost = 0;
        if (!this.getMonstersInRange().includes(enemy)) {
            cost = Infinity;
            for (const tile of this.getReachableTiles()) {
                if (tile.cost < cost && this.getMonstersInRange(tile).includes(enemy)) cost = tile.cost;
            }
            if (!Number.isFinite(cost)) return null;
        }
        return { name: enemy.name, hits: enemy.hp, cost };
    }

    executeEndTurn() {
        if (this.state.phase !== 'adventurer' || this.state.player.isMoving) return false;

        // 只认收剑时盘面的实际行动。试配、换配、重投均不计一次等待。
        const { turn, threatPreview } = this.state;
        const waited = threatPreview.stationary && turn.footworkRemaining === turn.footworkTotal
            && turn.subjugationRemaining === turn.subjugationTotal;
        turn.waitRounds = waited ? (turn.waitRounds || 0) + 1 : 0;
        if (this.state.school?.pairId && this.state.lastSchoolTurn) {
            this.state.school.missed = this.missedSchoolFinish();
        }
        this.state.sigilAtEnd = sigilEffect(this.state);
        if (!this.state.skillsLocked) this.classSystem.onTurnEnd();

        this.state.phase = 'monster_move';
        this.state.turnOrigin = null;
        this.eventBus?.emit('TURN_COMMITTED', {});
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

    // 射程边缘优先，再选射程内；均不可攻时靠近玩家。同类选耗步最少、最先发现的格。
    chooseMonsterStep(monster, playerX, playerY, occupied, trace) {
        const { x, y, range, speed } = monster;
        const { cols } = this.state.grid;
        const choices = this.getReachablePositions(x, y, speed || 4, true, playerX, playerY, trace);
        const stay = { x, y, cost: 0 };
        choices.push(stay);
        let edge = null;
        let inner = null;
        let closest = stay;
        let distance = Infinity;
        for (const tile of choices) {
            if (occupied.has(tile.y * cols + tile.x)) continue;
            const d = Math.max(Math.abs(tile.x - playerX), Math.abs(tile.y - playerY));
            if (d < distance || (d === distance && tile.cost < closest.cost)) {
                closest = tile;
                distance = d;
            }
            if (d === range) {
                if ((!edge || tile.cost < edge.cost) && this.hasLineOfSight(tile.x, tile.y, playerX, playerY)) edge = tile;
            } else if (!edge && d < range && (!inner || tile.cost < inner.cost)
                && this.hasLineOfSight(tile.x, tile.y, playerX, playerY)) inner = tile;
        }
        return edge || inner || closest;
    }

    _computeSimulatedMonsterPositions(playerX, playerY, trace = false) {
        const { grid: { cols }, monsters } = this.state;
        const occupied = new Set([playerY * cols + playerX]);
        for (const m of monsters) {
            if (m.hp > 0) occupied.add(m.y * cols + m.x);
        }
        const results = [];
        for (const monster of monsters) {
            if (monster.hp <= 0) continue;
            occupied.delete(monster.y * cols + monster.x);
            const step = this.chooseMonsterStep(monster, playerX, playerY, occupied, trace);
            occupied.add(step.y * cols + step.x);
            const move = { monster, fromX: monster.x, fromY: monster.y, toX: step.x, toY: step.y };
            if (trace) move.lastStep = step;
            results.push(move);
        }
        return results;
    }

    generateMonsterMovePaths() {
        const moves = this._computeSimulatedMonsterPositions(this.state.player.x, this.state.player.y, true);
        this.monsterMoveQueue = moves.filter(m => m.toX !== m.fromX || m.toY !== m.fromY);
    }

    processNextMonsterMove() {
        if (this.state.phase !== 'monster_move') return;
        if (this.monsterMoveQueue.length === 0) {
            this.executeMonsterAttack();
            return;
        }

        const queue = this.monsterMoveQueue;
        const move = queue.shift();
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
                updateCallback: progress => showMonsterStep(move, progress),
                onComplete: () => {
                    if (queue !== this.monsterMoveQueue || this.state.phase !== 'monster_move') return;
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

    getReachablePositions(startX, startY, maxSpeed, canPassMonsters = false, playerX = null, playerY = null, trace = false) {
        const player = this.state.player;
        const avoid = { x: playerX ?? player.x, y: playerY ?? player.y };
        return reachable(this.state, { x: startX, y: startY }, maxSpeed, { pass: canPassMonsters, avoid, trace });
    }

    executeMonsterAttack() {
        if (this.state.school?.finishedAt != null) return;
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
            const def = Math.max(1, this.state.turn.goldenBellTotal + (this.state.sigilAtEnd?.guard || 0));
            const damage = Math.floor(totalAttack / def);
            const blocked = Math.max(0, totalAttack - damage * def);
            if (this.state.stats) {
                this.state.stats.totalDamageBlocked = (this.state.stats.totalDamageBlocked || 0) + (damage === 0 ? totalAttack : blocked);
            }

            if (this.state.spriteAnimationManager) {
                for (const monster of attackingMonsters) playAttackPose(this.state, monster, player);
                if (player.spriteId && damage > 0) {
                    this.state.spriteAnimationManager.playAnimation('player', player.spriteId, 'hit');
                }
            }

            if (this.state.player.hp > 0) {
                if (damage > 0) {
                    this.state.lastHit = { attack: totalAttack, defense: def, damage, hp: player.hp };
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
                            monsterType: m.type,
                            blocked: damage === 0,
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

        const { school, stats } = this.state;
        if (school && (player.hp <= 0 || stats.turnsTaken >= school.rolls.length)) {
            this.finishSchool(false);
            return;
        }
        if (this.state.riddle && this.checkRiddleEnd()) return;
        if (this.state.player.hp <= 0) {
            this.state.phase = 'game_over';
            if (this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'gameover' });
                this.eventBus.emit('GAME_OVER', {});
            }
        } else {
            this.startTurn(totalAttack > 0);
        }
    }

    // 试招斩尽即胜，未斩尽则等反击落定。两者都不发布正式局结算事件。
    finishSchool(won) {
        const { school } = this.state;
        if (!school || school.finishedAt != null) return;
        school.finishedAt = Date.now();
        this.state.phase = won ? 'school_win' : 'school_lost';
        if (won && school.pairId) {
            this.eventBus?.emit('SCHOOL_PAIR_WON', { pairId: school.pairId, classId: school.classId });
        }
        this.eventBus?.emit('AUDIO_SFX', { name: won ? 'level_clear' : 'gameover' });
    }

    // 灯下残局最终一轮也要先结算反击。未站到灯上时，清场仍可继续赶路。
    checkRiddleEnd() {
        const { ready, last, lostGuide } = riddleGoal(this.state);
        const alive = this.state.player.hp > 0;
        if (alive && !ready && !last && !lostGuide) return false;
        const won = alive && ready;
        this.state.phase = won ? 'riddle_win' : 'riddle_lost';
        this.eventBus?.emit('RIDDLE_FINISH', { won });
        return true;
    }

    // 只在打开选骰页时推演。照常结算秤印等依赖配骰的地印，不覆盖当前金框或试配。
    talismanChoices() {
        const state = this.state;
        const advice = this.suggestedTalisman;
        return state.energyDice.map(die => {
            const system = withRangeDie(this, die);
            const { turn, energyDice } = system.state;
            return {
                id: die.id, value: die.value, slot: die.assignedTo,
                advice: advice?.id === die.id ? advice : null,
                reach: Math.min(state.maxUsefulRange, turn.range),
                remaining: energyDice.filter(d => !d.assignedTo).length,
                damage: system.calculateThreatPreview().predictedDamage
            };
        });
    }

    useActiveSkill() {
        if (this.state.skillsLocked) return false;
        const plan = this.diceComparison;
        const option = this.suggestedTalisman;
        const usePlan = option && option.id === this.state.ui?.selectedDiceId;
        const restore = this.shownStrike?.fromTalisman;
        const ok = this.classSystem.useActiveSkill(
            () => this.rollEnergyDice(false, this.state.school?.rerolls?.[this.state.stats.turnsTaken - 1]),
            () => this.recomputeAllocations()
        );
        this.updateMonsterIntents();
        if (ok && usePlan) {
            // 只复用玩家点中的那一行。行动阶段沿用普通出剑提示和撤销检查。
            const { tile, hits, startLoss, afterLoss } = option;
            const monster = this.state.monsters.find(m => m.id === option.monster.id);
            this.setLandingPreview(tile.cost ? tile : null);
            this.strikeCue = {
                tile, monster, hits, loss: this.plannedLanding?.threat.predictedDamage ?? startLoss, afterLoss,
                tier: hits >= monster.hp ? 2 : 1, fromTalisman: plan
            };
        } else if (ok && restore) {
            this.diceComparison = restore;
            this.setLandingPreview(restore.showingAlternate ? restore.alternateLanding : restore.primaryLanding);
        }
        return ok;
    }

    getReachableTiles() {
        if (this.state.phase !== 'adventurer') return [];
        const { player, turn, grid, monsters, walls } = this.state;
        const budget = turn.footworkRemaining;
        if (budget < 2) return [];

        // 绘制和移动共用同一份路径。妖物移动或阵亡后，原数组的引用不会改变。
        const cache = this.moveCache;
        if (cache && cache.budget === budget && cache.x === player.x && cache.y === player.y
            && cache.rows === grid.rows && cache.cols === grid.cols
            && sameCells(monsters, cache.monsters) && sameCells(walls, cache.walls)) {
            return cache.tiles;
        }
        const tiles = this.findReachableTiles(budget);
        this.moveCache = {
            x: player.x, y: player.y, rows: grid.rows, cols: grid.cols, budget,
            monsters: monsters.map(cellSnapshot), walls: walls.map(cellSnapshot), tiles
        };
        return tiles;
    }

    findReachableTiles(maxFootwork, origin = this.state.player) {
        return reachable(this.state, origin, maxFootwork, { path: true });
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
        let closer = null;
        let bestDistance = totalCost;
        for (const tile of tiles) {
            const remaining = distance.get(`${tile.x},${tile.y}`);
            if (tile.cost + remaining === totalCost && (!approach || tile.cost > approach.cost)) {
                approach = tile;
            }
            // 只够走直线时，斜向最短路可能一步都走不了。保底只选确实缩短余程的格子。
            if (remaining < bestDistance) {
                closer = tile;
                bestDistance = remaining;
            }
        }
        return approach || closer;
    }

    // 只有准备上屏的预演需要留住寻位路径。试配、重投和检视仍只计算落点与伤害。
    calculateThreatPreview(overrideDefense = null, position = this.state.player, trace = false) {
        const { x: px, y: py } = position;
        const simulated = this._computeSimulatedMonsterPositions(px, py, trace);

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
                    toY: sim.toY,
                    ...(trace ? { lastStep: sim.lastStep } : {})
                });
            }
        }

        const sigil = sigilEffect(this.state, position, position.cost || 0);
        const defense = this.state.turn.goldenBellTotal || this.state.player.baseDefense || 1;
        const def = Math.max(1, overrideDefense !== null ? overrideDefense : defense + (sigil?.guard || 0));
        const predictedDamage = Math.floor(totalAttack / def);
        const nextBreakpoint = predictedDamage > 0 ? (Math.floor(totalAttack / predictedDamage) + 1) : def;

        return {
            totalAttack,
            stationary: simulated.every(m => m.toX === m.fromX && m.toY === m.fromY),
            defense: def,
            predictedDamage,
            nextBreakpoint,
            ...(sigil ? { sigil: sigil.text } : {}),
            attackers
        };
    }

    setLandingPreview(position) {
        const tile = position && this.allocationMoves.find(t => t.x === position.x && t.y === position.y);
        this.plannedLanding = tile
            ? { x: tile.x, y: tile.y, cost: tile.cost, threat: this.calculateThreatPreview(null, tile, true) }
            : null;
        // 开始行动后只把与当前金框匹配的路线说明带到行动阶段。
        const plan = this.diceComparison;
        if (tile && plan && !plan.showingAlternate
            && tile.x === plan.primaryLanding?.x && tile.y === plan.primaryLanding?.y) {
            if (plan.detour) this.plannedLanding.detour = plan.detour;
            if (plan.pursuit) this.plannedLanding.pursuit = plan.pursuit;
            if (plan.escapeDie) this.plannedLanding.escapeDie = plan.escapeDie;
        }
    }

    updateMonsterIntents() {
        this.heldPreview = null;
        this.allocationMoves = this.state.phase === 'energy'
            ? this.findReachableTiles(this.state.turn.footworkTotal)
            : [];
        if (this.plannedLanding) this.setLandingPreview(this.plannedLanding);
        this.state.threatPreview = this.calculateThreatPreview(null, this.state.player, true);
        return this.state.threatPreview;
    }
}
