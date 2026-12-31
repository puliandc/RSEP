import { mainRun } from './Defeat.js';
import { readStats } from './FloorCheckpoint.js';
import { captureRewardTurn, restoreBattlePieces, validBattle } from './RewardTurn.js';

// 入层快照始终是本关初始值。仅 battle 随玩家的行动变化。
export function captureBattle(state, system, committed) {
    const { checkpoint, phase, player, turn, energyDice, turnOrigin } = state;
    if (!mainRun(state) || !checkpoint || checkpoint.atShrine || checkpoint.classId !== player.class
        || checkpoint.levelIndex !== state.levelIndex || energyDice.length !== 3) return null;
    if (committed ? phase !== 'monster_move' : !['rolling', 'energy', 'adventurer'].includes(phase)) return null;
    const kind = phase === 'rolling' ? 'energy' : phase;
    const source = system.classSystem?.rangeOrigin;
    return {
        ...captureRewardTurn(state, kind),
        slots: energyDice.map(d => d.assignedTo ?? null),
        facingLeft: Boolean(player.isMoving ? player.arrivalFacingLeft ?? player.facingLeft : player.facingLeft),
        waitRounds: turn.waitRounds,
        footwork: turn.footworkRemaining,
        attack: turn.subjugationRemaining,
        origin: turnOrigin ? { ...turnOrigin } : null,
        savedDie: state.savedDie?.value ?? null,
        rangeSlot: source?.slot ?? null
    };
}

function between(n, min, max) {
    return Number.isSafeInteger(n) && n >= min && n <= max;
}

function validTurn(state, data) {
    const { slots, dice, origin, kind, footwork, attack, rangeSlot, savedDie } = data;
    if (data.levelIndex !== state.levelIndex || data.caseId || data.turnBonus || data.taken
        || !['adventurer', 'energy', 'monster_move'].includes(kind) || !validBattle(state, data, true)) return false;
    if (![data.facingLeft, data.gold, data.levelSkillUsed, data.swordMasterArmed, data.rerollUsed, data.skillUsed]
        .every(flag => typeof flag === 'boolean') || !between(data.waitRounds, 0, data.stats.turnsTaken)) return false;
    if (!Array.isArray(dice) || dice.length !== 3 || !dice.every(n => between(n, 1, 6))
        || !Array.isArray(slots) || slots.length !== 3) return false;
    const { player } = state;
    if (savedDie !== null && (kind !== 'monster_move' || !between(savedDie, 1, 6))) return false;
    if ((savedDie || data.gold || data.swordMasterArmed) && player.class !== 'swordMaster') return false;
    const normal = ['footwork', 'subjugation', 'goldenBell'];
    const used = slots.filter(s => s !== null);
    if (new Set(used).size !== used.length || (kind !== 'energy' && used.length !== 3)
        || used.some(s => !normal.includes(s) && !(s === 'range' && player.class === 'maoshanDaoist'))) return false;
    if (rangeSlot !== null && (!normal.includes(rangeSlot) || !used.includes('range') || used.includes(rangeSlot))) return false;
    const speed = player.baseSpeed + (dice[slots.indexOf('footwork')] || 0);
    const power = player.baseAttack + (dice[slots.indexOf('subjugation')] || 0);
    if (!between(footwork, 0, speed) || !between(attack, 0, power)) return false;
    if (kind !== 'adventurer') return !origin;
    return origin && typeof origin.locked === 'boolean' && (origin.locked || attack === power)
        && between(origin.footworkRemaining, footwork, speed)
        && validBattle(state, { ...data, x: origin.x, y: origin.y }, true);
}

// 先完整校验再还原。妖物行动从玩家确认后的同一盘面重算，绝不再扣技能、再执行结束回合。
export function restoreBattle(state, system) {
    const data = state.checkpoint.battle;
    const stats = readStats(data.stats);
    if (!stats || Object.keys(state.checkpoint.stats).some(k => !(stats[k] >= state.checkpoint.stats[k]))
        || !validTurn(state, data)) return false;
    restoreBattlePieces(state, data, stats);
    state.player.facingLeft = data.facingLeft;
    state.energyDice.forEach((die, i) => { die.assignedTo = data.slots[i]; });
    const die = state.energyDice.find(d => d.assignedTo === 'range');
    if (data.rangeSlot) system.classSystem.rangeOrigin = { die, slot: data.rangeSlot };
    if (data.savedDie) state.savedDie = { id: 'saved', value: data.savedDie, assignedTo: null };
    state.phase = 'rolling';
    system.recomputeAllocations();
    state.turn.waitRounds = data.waitRounds;
    if (data.kind === 'energy') {
        state.rollEndTime = Date.now();
    } else {
        state.phase = data.kind;
        state.turnOrigin = data.origin ? { ...data.origin } : null;
        state.turn.footworkRemaining = data.footwork;
        state.turn.subjugationRemaining = data.attack;
    }
    system.updateMonsterIntents();
    if (state.phase === 'monster_move') system.startMonsterMovement();
    return true;
}
