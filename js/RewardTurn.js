import { readStats } from './FloorCheckpoint.js';
import { previousFarSigil } from './levels/CaseBoards.js';
import { evidenceFloors } from './levels/RevisitDice.js';

// 只为完整观看后、玩家还未开始行动的这一轮保留战场。与次数一起写入同一份入层存档。
export function captureRewardTurn(state, kind) {
    const { x, y, hp } = state.player;
    const data = {
        kind, caseId: state.caseId, levelIndex: state.levelIndex, x, y, hp,
        enemies: state.monsters.map(({ id, type, x, y, hp }) => ({ id, type, x, y, hp })),
        dice: state.energyDice.map(die => die.value),
        gold: Boolean(state.energyDice[0].isSaved),
        turnBonus: state.turnBonus && { ...state.turnBonus },
        levelSkillUsed: state.levelSkillUsed,
        swordMasterArmed: state.swordMasterArmed,
        rerollUsed: state.turn.rerollUsed,
        skillUsed: state.turn.skillUsed,
        taken: Boolean(state.evidence?.taken),
        stats: { ...state.stats }
    };
    // 只给移过印的新棋局加标记。旧图续战后再次复活或重投，仍按场上的印位保存。
    const former = previousFarSigil(state.caseId, state.levelIndex);
    const far = state.sigils?.[1];
    if (former && far && (far.x !== former.x || far.y !== former.y)) data.movedFarSigil = true;
    return data;
}

function within(value, min, max) {
    return Number.isInteger(value) && value >= min && value <= max;
}

export function validBattle(state, data, allowCleared = false) {
    if (!Array.isArray(data.enemies) || data.enemies.length !== state.monsters.length) return false;
    const occupied = new Set(state.walls.map(({ x, y }) => y * state.grid.cols + x));
    function place({ x, y, hp }) {
        if (!within(x, 0, state.grid.cols - 1) || !within(y, 0, state.grid.rows - 1)) return false;
        if (hp === 0) return true;
        const key = y * state.grid.cols + x;
        if (occupied.has(key)) return false;
        occupied.add(key);
        return true;
    }
    if (!within(data.hp, 1, state.player.maxHp) || !place(data)) return false;
    return state.monsters.every(({ id, type, maxHp }, i) => {
        const m = data.enemies[i];
        return m?.id === id && m.type === type && within(m.hp, 0, maxHp) && place(m);
    }) && (allowCleared || data.enemies.some(m => m.hp > 0));
}

// 已领回合暂存期间可能先重访补证。入册后地图不再放证格，只认本案本层的那一位。
function hasEvidence({ caseId, levelIndex, evidence, book }) {
    const index = evidenceFloors.indexOf(levelIndex);
    if (!caseId || index < 0) return false;
    if (evidence) return evidence.index === index;
    return Boolean(book?.cases?.[caseId]?.evidence & (1 << index));
}

function validReward(state, data) {
    if (!data || data.caseId !== state.caseId || data.levelIndex !== state.levelIndex) return false;
    const { reviveUsed, rerollUsed } = state.checkpoint;
    if (data.afterSkill !== undefined && data.afterSkill !== true) return false;
    const blood = data.afterSkill && state.player.class === 'xingtianWarrior';
    if (data.afterSkill) {
        if (blood) {
            if (!data.levelSkillUsed && !(data.hp === 1 && data.rerollUsed)) return false;
        } else if (state.player.class !== 'geomancer' || !data.levelSkillUsed || !data.skillUsed) return false;
        if (!(data.stats?.skillsUsed > state.checkpoint.stats.skillsUsed)) return false;
    }
    // 复起后只有刑天燃血能在拔剑前改变道行，而且每层只能减一点。
    const reviveHp = state.reviveHp - (blood ? 1 : 0);
    if (data.kind === 'revive' ? !reviveUsed || data.hp !== reviveHp
        : data.kind !== 'reroll' || !rerollUsed) return false;
    if (!Array.isArray(data.dice) || data.dice.length !== 3 || !data.dice.every(n => within(n, 1, 6))) return false;
    if (![data.gold, data.levelSkillUsed, data.swordMasterArmed, data.rerollUsed, data.skillUsed, data.taken]
        .every(flag => typeof flag === 'boolean')) return false;
    if ((data.swordMasterArmed || data.gold) && state.player.class !== 'swordMaster') return false;
    if (data.taken && !hasEvidence(state)) return false;
    if (data.turnBonus !== null) {
        const { speed, range, attack } = data.turnBonus || {};
        if (!state.sigils || !within(speed, 0, 2) || !within(attack, 0, 2) || !within(range, 0, 1)
            || [speed, range, attack].filter(Boolean).length !== 1) return false;
    }
    return validBattle(state, data);
}

function restorePosition(actor, { x, y, hp }) {
    Object.assign(actor, { x, y, visualX: x, visualY: y, hp });
}

// 在地图生成后校验，全部通过才改状态。坏记录退回层初，不返还已用次数。
export function restoreRewardTurn(state) {
    const data = state.checkpoint.rewardTurn;
    if (!validReward(state, data)) return false;
    const stats = readStats(data.stats);
    if (!stats || Object.keys(state.checkpoint.stats).some(key => !(stats[key] >= state.checkpoint.stats[key]))) return false;
    const former = previousFarSigil(state.caseId, state.levelIndex);
    if (former && state.sigils && data.movedFarSigil !== true) state.sigils = [state.sigils[0], former];
    return restoreBattlePieces(state, data, stats);
}

export function restoreBattlePieces(state, data, stats) {
    state.stats = stats;
    restorePosition(state.player, data);
    state.monsters.forEach((m, i) => restorePosition(m, data.enemies[i]));
    state.levelSkillUsed = data.levelSkillUsed;
    state.swordMasterArmed = data.swordMasterArmed;
    state.turn.rerollUsed = data.rerollUsed;
    state.turn.skillUsed = data.skillUsed;
    state.energyDice = data.dice.map((value, i) => ({ id: 'd' + (i + 1), value, assignedTo: null }));
    if (data.gold) state.energyDice[0].isSaved = true;
    if (data.turnBonus) {
        const { speed, range, attack } = data.turnBonus;
        state.turnBonus = { speed, range, attack };
    }
    if (data.taken && state.evidence) state.evidence.taken = true;
    return true;
}
