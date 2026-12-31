import { matchesSave, observedSave, readSave, writeSave } from './Platform.js';
import { LevelData } from './levels/LevelData.js';
import { ClassData } from './ClassSystem.js';

const storageKey = 'rsep_floor_v1';
const attributes = ['baseSpeed', 'baseAttack', 'baseDefense', 'baseRange'];
const counters = ['turnsTaken', 'monstersSlain', 'totalDamageDealt', 'totalDamageBlocked', 'diceRolled', 'skillsUsed'];

// 古祠选择已经生效，首回合尚未掷骰。敌人、地图和技能由正常入层流程重建。
export function captureFloor(state, levelIndex) {
    const { player } = state;
    return {
        version: 1,
        levelIndex,
        classId: player.class,
        hp: player.hp,
        baseSpeed: player.baseSpeed,
        baseAttack: player.baseAttack,
        baseDefense: player.baseDefense,
        baseRange: player.baseRange,
        stats: { ...state.stats },
        // 两个次数独立于战斗统计，重试不返还。换层只刷新重投。
        reviveUsed: state.checkpoint?.reviveUsed ?? false,
        rerollUsed: false
    };
}

// 层末只记已经完成的战斗和剩余道行。未确认的强化留给下次决定。
export function captureShrine(state) {
    const floor = captureFloor(state, state.levelIndex);
    floor.atShrine = true;
    floor.rerollUsed = !!state.checkpoint?.rerollUsed;
    return floor;
}

export function loadFloor(maxHp, state) {
    return readSave(storageKey, state, 'floorReadError', data => validateFloor(data, maxHp));
}

export function floorCurrent(state) {
    return matchesSave(storageKey, state, 'floorReadError');
}

export function observedFloor(state) {
    return observedSave(state, storageKey);
}

export function readStats(source) {
    const stats = {};
    for (const key of counters) {
        const value = source?.[key];
        if (!Number.isSafeInteger(value) || value < 0) return null;
        stats[key] = value;
    }
    if (Number.isSafeInteger(source.activeMs) && source.activeMs > 0) stats.activeMs = source.activeMs;
    return stats;
}

export function validateFloor(data, maxHp) {
    try {
        if (data?.version !== 1 || !Number.isInteger(data.levelIndex)
            || !LevelData[data.levelIndex - 1] || typeof data.classId !== 'string'
            || !Object.prototype.hasOwnProperty.call(ClassData, data.classId)
            || !Number.isInteger(data.hp) || data.hp < 1 || data.hp > maxHp
            || typeof data.reviveUsed !== 'boolean' || typeof data.rerollUsed !== 'boolean') return null;

        if (data.atShrine !== undefined && (data.atShrine !== true || data.levelIndex === LevelData.length
            || data.rewardTurn !== undefined || data.upgraded !== undefined)) return null;
        if (data.battle !== undefined && (data.atShrine
            || !['dead', 'paid', 'energy', 'adventurer', 'monster_move'].includes(data.battle?.kind))) return null;
        const base = ClassData[data.classId].stats;
        const initial = [base.speed, base.attack, base.defense, base.range];
        let upgrades = 0;
        for (const [i, key] of attributes.entries()) {
            if (!Number.isInteger(data[key]) || data[key] < initial[i]) return null;
            upgrades += data[key] - initial[i];
        }
        if (upgrades >= data.levelIndex) return null;
        // 只信任能从本层实际属性中退掉的一点。老存档照常可读，不猜上次选择。
        const index = attributes.indexOf(data.upgraded);
        if (index < 0 || data[data.upgraded] <= initial[index]) delete data.upgraded;
        const stats = readStats(data.stats);
        return stats ? { ...data, stats } : null;
    } catch {
        return null;
    }
}

export function saveFloor(checkpoint, state) {
    return writeSave(storageKey, state, 'floorReadError', checkpoint ? JSON.stringify(checkpoint) : null);
}

export function restoreFloor(state, checkpoint) {
    state.checkpoint = checkpoint;
    state.player.class = checkpoint.classId;
    state.player.hp = checkpoint.hp;
    for (const key of attributes) state.player[key] = checkpoint[key];
    state.stats = { ...checkpoint.stats };
    state.savedDie = null;
    state.combatLog = [];
    state.selectedTile = null;
    state.lastHit = null;
}
