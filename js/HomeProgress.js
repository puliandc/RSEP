import { LevelData } from './levels/LevelData.js';
import { floorCurrent, loadFloor, observedFloor, saveFloor } from './FloorCheckpoint.js';
import { recordCurrent, retryRecord, retryLabel, writeRecord } from './RunRecord.js';

export function homeIssue(state) {
    if (state.debug) return null;
    if (state.floorReadError) return 'floor';
    if (state.recordReadError || state.recordSaveError) return 'record';
    return state.checkpointSaved === false ? 'floor' : null;
}

// 只在本机末层可能已结算时先核对战绩。未写入的新局仍可继续。
export function needsVictoryCheck(state) {
    return Boolean(state.checkpoint && state.checkpointSaved && (state.bestRecord?.pendingClear
        || (state.recordReadError && state.checkpoint.levelIndex === LevelData.length)));
}

// 在确认替换并且本机确实写入新局后，才撤掉原来那一局的清档标记。
export function saveMainFloor(state) {
    const saved = saveFloor(state.checkpoint, state);
    if (saved && state.checkpoint && state.bestRecord?.pendingClear) {
        delete state.bestRecord.pendingClear;
        writeRecord(state);
    }
    return saved;
}

export function homeRetryLabel(state) {
    const issue = homeIssue(state);
    if (issue === 'record') return retryLabel(state.recordReadError, '战绩');
    if (!issue) return null;
    if (state.bestRecord?.pendingClear && !state.checkpoint && !state.floorReadError) return '末层待清理 · 点此重试';
    return retryLabel(state.floorReadError, '主卷');
}

// 胜利先写战绩，附上本局最后一次成功落盘的主卷原文。
// 若两次存储操作间进程被回收，重启只补清这一份，不再发放一次通关。
export function reconcileVictory(state) {
    const record = state.bestRecord;
    if (!record?.pendingClear || state.floorReadError) return;
    if (record.pendingClear !== observedFloor(state)) {
        delete record.pendingClear;
        return;
    }
    // 旧局清档失败后，玩家可能已在同一进程中另开新局，且新局也未能落盘。
    if (state.recordReadError || state.recordSaveError || (state.checkpoint && !state.checkpointSaved)) return;
    state.checkpoint = null;
    state.checkpointSaved = saveFloor(null, state);
    if (state.checkpointSaved) {
        delete record.pendingClear;
        writeRecord(state);
    }
}

export function rememberVictory(state, record) {
    const text = observedFloor(state);
    if (text && !state.floorReadError) record.pendingClear = text;
    else delete record.pendingClear;
}

// 胜利页在后台补存时仍先确认旧局和战绩都属于本页。复用已结算的次数，绝不再计一胜。
export function retryVictorySave(state) {
    if (state.phase !== 'victory' || state.archive || state.practice || state.debug || state.checkpoint
        || state.floorReadError || state.recordReadError || (!state.recordSaveError && state.checkpointSaved !== false)) {
        return false;
    }
    const pending = state.bestRecord?.pendingClear;
    if (!pending || pending !== observedFloor(state)) return false;
    if (floorCurrent(state) && (state.recordSaveError ? writeRecord(state) : recordCurrent(state))) {
        reconcileVictory(state);
    }
    return true;
}

export function recoverHome(state) {
    const issue = homeIssue(state);
    if (issue === 'record') {
        const changed = state.recordReadError === 'changed';
        if (!retryRecord(state)) return '战绩仍未恢复';
        // 其他页面可能已经通关清档，或又另开了一局。不可复用刚结算的旧末层。
        if (changed && !state.checkpoint) {
            state.checkpoint = loadFloor(state.player.maxHp, state);
            state.checkpointSaved = !state.floorReadError;
        }
        reconcileVictory(state);
        return homeIssue(state) ? '战绩已恢复，主卷尚待核对' : '战绩已恢复';
    }
    if (state.floorReadError) {
        const changed = state.floorReadError === 'changed';
        const saved = loadFloor(state.player.maxHp, state);
        if (state.floorReadError) return '重读失败，保留当前主卷';
        if (!saved && state.checkpoint && !changed) {
            state.checkpointSaved = false;
            return '本机还没有主卷，可点重存';
        }
        state.checkpoint = saved;
        state.checkpointSaved = true;
        reconcileVictory(state);
        return '已重读本机主卷';
    }
    if (!state.checkpoint && state.bestRecord?.pendingClear) reconcileVictory(state);
    else state.checkpointSaved = saveMainFloor(state);
    return state.checkpointSaved ? '主卷进度已恢复' : '保存未成功，请稍后重试';
}
