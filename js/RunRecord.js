import { matchesSave, readSave, writeSave } from './Platform.js';
import { ClassData } from './ClassSystem.js';
import { LevelData } from './levels/LevelData.js';

const recordKey = 'rsep_best_record_v1';

function validRecord(data) {
    const { bestFloor, victories, fastestTurns, clearedClasses, firstMs, pendingClear } = data;
    if (data.version !== undefined && data.version !== 1) return null;
    if (!Number.isInteger(bestFloor) || bestFloor < 1 || bestFloor > LevelData.length
        || !Number.isSafeInteger(victories) || victories < 0
        || !Array.isArray(clearedClasses) || clearedClasses.some(c => !Object.keys(ClassData).includes(c))
        || (fastestTurns != null && (!Number.isSafeInteger(fastestTurns) || fastestTurns < 1))
        || (firstMs != null && (!Number.isSafeInteger(firstMs) || firstMs < 1))
        || (pendingClear !== undefined && (typeof pendingClear !== 'string' || !pendingClear.trim()))) return null;
    const record = { bestFloor, victories, clearedClasses, fastestTurns: fastestTurns ?? null };
    if (data.clearedFloor != null) {
        if (!Number.isInteger(data.clearedFloor) || data.clearedFloor < 1 || data.clearedFloor > bestFloor) return null;
        record.clearedFloor = data.clearedFloor;
    }
    if (firstMs) record.firstMs = firstMs;
    if (pendingClear) record.pendingClear = pendingClear;
    return record;
}

export function readRecord(state) {
    return readSave(recordKey, state, 'recordReadError', validRecord)
        || { bestFloor: 1, victories: 0, clearedClasses: [], fastestTurns: null };
}

export function recordCurrent(state) {
    return matchesSave(recordKey, state, 'recordReadError');
}

export function writeRecord(state) {
    if (!state?.bestRecord || state.debug || state.recordReadError) return false;
    const ok = writeSave(recordKey, state, 'recordReadError', JSON.stringify(state.bestRecord));
    state.recordSaveError = !ok;
    return ok;
}

// 旧版可能只保存了古祠，或上一局只成功写了入层存档。以此为据保住读过的画页。
// 进入练习、异闻、还没确认替换时，均不碰主卷战绩。
export function keepChapterProgress(state) {
    const { checkpoint, bestRecord: record } = state;
    if (!checkpoint || !record || record.victories || state.debug || state.practice || state.archive) return true;
    const { levelIndex, atShrine } = checkpoint;
    const cleared = levelIndex - (atShrine ? 0 : 1);
    if (cleared < 1 || record.bestFloor > levelIndex) return true;
    if (record.bestFloor < levelIndex || (atShrine && record.clearedFloor !== levelIndex)) {
        record.bestFloor = levelIndex;
        if (atShrine) record.clearedFloor = levelIndex;
        return writeRecord(state);
    }
    if (state.recordReadError) return false;
    return !state.recordSaveError || writeRecord(state);
}

// 只有读取失败后才从零累积临时战绩。写失败时内存里已经包含历史，只重写，不再累加。
export function retryRecord(state) {
    if (!state || state.debug) return false;
    if (state.recordReadError) {
        const changed = state.recordReadError === 'changed';
        const old = readRecord(state);
        if (state.recordReadError) return false;
        const current = state.bestRecord;
        state.bestRecord = old;
        state.recordSaveError = false;
        if (changed || !current) return true;
        // 战绩已写而清档失败时，重启又恰好读不到战绩，可能重打了同一个末层。
        const duplicate = old.pendingClear && old.pendingClear === current.pendingClear;
        const victories = duplicate ? Math.max(0, current.victories - 1) : current.victories;
        const morePages = (current.clearedFloor || 0) > (old.clearedFloor || 0);
        if (!victories && current.bestFloor <= old.bestFloor && !morePages) return true;
        if (morePages) old.clearedFloor = current.clearedFloor;
        if (current.pendingClear) old.pendingClear = current.pendingClear;
        if (!old.victories && current.firstMs) old.firstMs = current.firstMs;
        old.bestFloor = Math.max(old.bestFloor, current.bestFloor);
        old.victories += victories;
        old.clearedClasses = [...new Set([...old.clearedClasses, ...current.clearedClasses])];
        if (current.fastestTurns && (!old.fastestTurns || current.fastestTurns < old.fastestTurns)) {
            old.fastestTurns = current.fastestTurns;
        }
    }
    return writeRecord(state);
}

export function retryLabel(error, name) {
    if (!error) return name + '未保存 · 点此重存';
    if (error === 'changed') return name + '已变更 · 点此重读';
    const reason = error === 'newer' ? '版本较新' : error === 'invalid' ? '内容异常' : '读取失败';
    return name + reason + ' · 点此重读';
}
