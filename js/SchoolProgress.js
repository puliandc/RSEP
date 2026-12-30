import { readSave, writeSave } from './Platform.js';
import { schoolPairs } from './levels/SchoolPairs.js';

const key = 'rsep_pairs_v1';
// 只记录本页尚未写成的新通关。异页换档时，不把旧档已经删去的成绩带回来。
const pending = new WeakMap();

function emptyProgress() {
    return { version: 1, solved: {} };
}

function add(solved, id, classId) {
    const classes = solved[id] || (solved[id] = []);
    if (classes.includes(classId)) return false;
    classes.push(classId);
    return true;
}

function validate(data, protect) {
    const { solved } = data;
    if (data.version !== 1 || !solved || typeof solved !== 'object' || Array.isArray(solved)) return null;
    if (Object.keys(data).some(field => field !== 'version' && field !== 'solved')) protect();
    const progress = emptyProgress();
    for (const [id, classes] of Object.entries(solved)) {
        const pair = schoolPairs.find(item => String(item.id) === id);
        if (!pair || !Array.isArray(classes)) {
            protect();
            continue;
        }
        const routes = Object.keys(pair.routes);
        for (const classId of classes) {
            if (!routes.includes(classId) || !add(progress.solved, id, classId)) protect();
        }
    }
    return progress;
}

function readProgress(state) {
    return readSave(key, state, 'schoolReadError', validate) || emptyProgress();
}

export function loadSchoolProgress(state) {
    // 复制来的界面数据不能代替本实例对本机原文的读取。
    if (!pending.has(state)) {
        state.schoolReadError = null;
        state.schoolSaveError = false;
        state.schoolProgress = state.debug ? emptyProgress() : readProgress(state);
        pending.set(state, []);
    }
    return state.schoolProgress;
}

function savePending(state) {
    const unsaved = pending.get(state);
    const { version, solved } = state.schoolProgress;
    const saved = !unsaved.length || writeSave(key, state, 'schoolReadError', JSON.stringify({ version, solved }));
    if (saved) unsaved.length = 0;
    state.schoolSaveError = !saved;
    return saved;
}

export function completeSchoolPair(state, id, classId) {
    const pair = schoolPairs.find(item => item.id === id);
    if (!pair || !Object.keys(pair.routes).includes(classId)) return false;
    const { solved } = loadSchoolProgress(state);
    if (add(solved, id, classId) && !state.debug) pending.get(state).push([id, classId]);
    return !state.debug && savePending(state);
}

// 遇到换档或读取失败，只由显式重试重新核对原文。并入新成绩后，写前仍校验一次。
export function retrySchoolProgress(state) {
    if (state.debug || !pending.has(state) || (!state.schoolReadError && !state.schoolSaveError)) return false;
    if (state.schoolReadError) {
        const fresh = readProgress(state);
        if (state.schoolReadError) return false;
        const unsaved = pending.get(state);
        pending.set(state, unsaved.filter(([id, classId]) => add(fresh.solved, id, classId)));
        state.schoolProgress.solved = fresh.solved;
    }
    return savePending(state);
}
