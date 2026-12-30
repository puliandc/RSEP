import { getRiddle } from './levels/Riddles.js';
import { CASE_COUNT, CASES_PER_REGION, GROUP_SIZE, RIDDLE_COUNT, RIDDLES_PER_REGION, STANDARD_COUNT } from './levels/CaseIndex.js';
import { matchesSave, observedSave, readSave, writeSave } from './Platform.js';
import { validateFloor } from './FloorCheckpoint.js';
import { taleStage } from './levels/Tales.js';
import { CaseStories } from './levels/CaseStories.js';
import { alternateFate } from './levels/CasePicks.js';
import { winningReading } from './levels/LanternFates.js';
import { ClassData } from './ClassSystem.js';

export * from './levels/CaseIndex.js';

const BOOK_KEY = 'rsep_case_book_v1';

export function caseStory(id) {
    const index = id - 1;
    return CaseStories[Math.floor(index / CASES_PER_REGION)]?.cases[index % CASES_PER_REGION];
}

// 旧残局 1–384 的编号和本机记录保持不动。守灯按案卷顺序接在后面。
export function riddleLocation(id) {
    const i = (id - 1) % STANDARD_COUNT;
    return {
        mode: id > STANDARD_COUNT ? 'trials' : 'riddles',
        region: Math.floor(i / RIDDLES_PER_REGION),
        group: Math.floor(i % RIDDLES_PER_REGION / GROUP_SIZE)
    };
}

export function firstOnPage({ mode, region, group }) {
    return (mode === 'trials' ? STANDARD_COUNT : 0) + region * RIDDLES_PER_REGION + group * GROUP_SIZE + 1;
}

export function emptyBook() {
    return { version: 1, cases: {}, solved: {}, lastCase: 1, lastRiddle: 1, mode: 'cases' };
}

function integer(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
    return Number.isSafeInteger(value) && value >= min && value <= max;
}

function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validId(key, limit) {
    return integer(Number(key), 1, limit) && String(Number(key)) === key;
}

function rememberReading(book, id, bits) {
    if (!book.readings) book.readings = {};
    book.readings[id] = (book.readings[id] || 0) | bits;
}

function readCase(data, maxHp, protect) {
    const floor = validateFloor(data.floor, maxHp);
    if (data.floor != null && !floor) protect(data.floor.version > 1 ? 'newer' : 'invalid');
    const read = integer(data.read, 0, 3) ? data.read : 0;
    if (data.read != null && data.read !== read) protect();
    const item = { read: Math.max(read, Math.floor(((floor?.levelIndex || 1) - 1) / 4)) };
    if (floor) item.floor = floor;
    if (integer(data.evidence, 1, 7)) item.evidence = data.evidence;
    else if (data.evidence != null && data.evidence !== 0) protect();
    if (integer(data.best, 1)) {
        item.best = data.best;
        item.classes = Object.keys(ClassData).filter(key => Array.isArray(data.classes) && data.classes.includes(key));
        if (data.classes != null && (!Array.isArray(data.classes)
            || data.classes.some(key => !item.classes.includes(key)))) protect();
        item.read = 3;
        item.ms = integer(data.ms) ? data.ms : 0;
        if (data.ms != null && data.ms !== item.ms) protect();
    } else if (data.best != null) protect();
    return item;
}

export function loadBook(maxHp, state) {
    const book = readSave(BOOK_KEY, state, 'bookReadError', (raw, protect) => readBook(raw, maxHp, protect));
    if (state) state.bookAbsent = book === null && !state.bookReadError;
    return book || emptyBook();
}

// 一处坏档不遮住其他卷。整本案册共用一个键，不能把过滤后的临时目录写回原处。
function readBook(raw, maxHp, protect) {
    const book = emptyBook();
    if (raw.version !== book.version) return null;
    if (integer(raw.lastCase, 1, CASE_COUNT)) book.lastCase = raw.lastCase;
    else if (raw.lastCase != null) protect();
    if (integer(raw.lastRiddle, 1, RIDDLE_COUNT)) book.lastRiddle = raw.lastRiddle;
    else if (raw.lastRiddle != null) protect();
    if (raw.mode === 'riddles' || raw.mode === 'trials') book.mode = riddleLocation(book.lastRiddle).mode;
    else if (raw.mode != null && raw.mode !== 'cases') protect();

    const cases = isRecord(raw.cases) ? raw.cases : null;
    const solved = isRecord(raw.solved) ? raw.solved : null;
    if (!cases || !solved) protect();
    for (const [id, data] of Object.entries(cases || {})) {
        if (validId(id, CASE_COUNT) && isRecord(data)) book.cases[id] = readCase(data, maxHp, protect);
        else protect();
    }
    for (const [id, time] of Object.entries(solved || {})) {
        if (validId(id, RIDDLE_COUNT) && integer(time)) book.solved[id] = time;
        else protect();
    }
    // 旧案册只有首破时间，不推断第三妖的去留。允许 0 毫秒的旧首破补记结局。
    const readings = isRecord(raw.readings) ? raw.readings : null;
    if (raw.readings !== undefined && !readings) protect();
    for (const [id, bits] of Object.entries(readings || {})) {
        if (validId(id, RIDDLE_COUNT) && alternateFate(Number(id))
            && book.solved[id] != null && integer(bits, 1, 3)) rememberReading(book, id, bits);
        else protect();
    }
    // 首破用时不说明余血。旧档没有这一项，沿用原成绩，等再破局时补记。
    const bestHp = isRecord(raw.bestHp) ? raw.bestHp : null;
    if (raw.bestHp !== undefined && !bestHp) protect();
    for (const [id, hp] of Object.entries(bestHp || {})) {
        if (validId(id, RIDDLE_COUNT) && taleStage(Number(id)) && book.solved[id] != null && integer(hp, 1, getRiddle(Number(id)).hp)) {
            recordHealth(book, id, hp);
        } else protect();
    }
    return book;
}

function recordHealth(book, id, hp) {
    if (!book.bestHp) book.bestHp = {};
    book.bestHp[id] = Math.max(book.bestHp[id] || 0, hp);
}

export function bookCurrent(state) {
    return matchesSave(BOOK_KEY, state, 'bookReadError');
}

export function saveBook(state) {
    if (state.debug || state.practice || !state.book) return false;
    const ok = writeSave(BOOK_KEY, state, 'bookReadError', JSON.stringify(state.book));
    if (ok) state.bookAbsent = false;
    state.bookSaveError = !ok;
    return ok;
}

// 结算可能已经没有楼层检查点。只补当前成果，不在翻页、换案后替玩家重读或合并案册。
export function retryBookSave(state) {
    const { archive, book, caseId, riddle, revisit, phase } = state;
    if (!state.bookSaveError || state.bookReadError || !archive || !book || state.debug || state.practice) return false;
    if (!state.bookAbsent && !observedSave(state, BOOK_KEY)) return false;
    if (riddle) {
        if (phase !== 'riddle_win' || book.lastRiddle !== riddle.id || book.solved[riddle.id] == null) return false;
    } else {
        const entry = book.cases[caseId];
        if (!entry) return false;
        const found = revisit?.wonAt != null ? revisit.index : phase === 'story' && archive.clues ? archive.found : null;
        const evidence = found != null && (entry.evidence & (1 << found));
        const ending = phase === 'victory' || (phase === 'story' && archive.after);
        if (!evidence && !(ending && caseId === book.lastCase && (entry.floor ?? null) === state.checkpoint)) return false;
    }
    const saved = saveBook(state);
    if (caseId && !revisit) state.checkpointSaved = saved;
    return true;
}

export function storeCase(state, floor) {
    const { caseId, book } = state;
    const item = book.cases[caseId] || { read: 0 };
    if (floor) item.floor = floor;
    else delete item.floor;
    book.cases[caseId] = item;
    book.lastCase = caseId;
    book.mode = 'cases';
    return saveBook(state);
}

export function revealPage(state, page) {
    const entry = state.book.cases[state.caseId];
    entry.read = Math.max(entry.read, page);
    if (page === 3) {
        if (!entry.best) entry.ms = state.stats.activeMs || 0;
        entry.best = Math.min(state.stats.turnsTaken, entry.best || Infinity);
        entry.classes = [...new Set([...(entry.classes || []), state.player.class])];
    }
}

export function markSolved(state) {
    const { book, riddle } = state;
    if (book.solved[riddle.id] == null) book.solved[riddle.id] = state.stats.activeMs || 0;
    if (taleStage(riddle.id) && integer(state.player?.hp, 1, riddle.hp)) recordHealth(book, riddle.id, state.player.hp);
    const bit = winningReading(state);
    if (bit) rememberReading(book, riddle.id, bit);
    book.mode = riddleLocation(riddle.id).mode;
    book.lastRiddle = riddle.id;
    saveBook(state);
}

export function evidenceCount(entry) {
    const mask = entry?.evidence || 0;
    return (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
}

export function bookSummary(book) {
    const summary = {
        cases: 0, riddles: 0, trials: 0, evidence: 0,
        casesMs: 0, riddlesMs: 0, trialsMs: 0, casesTimed: 0, riddlesTimed: 0, trialsTimed: 0
    };
    const regions = CaseStories.map(() => ({ cases: 0, riddles: 0, trials: 0, evidence: 0 }));
    // 老档缺少计时或以 0 占位。完成数量照计，用时只汇总有记录的首通。
    function finished(mode, region, time) {
        region[mode]++;
        summary[mode]++;
        if (!integer(time, 1)) return;
        summary[mode + 'Timed']++;
        summary[mode + 'Ms'] += time;
    }
    for (const [id, entry] of Object.entries(book.cases)) {
        const region = regions[Math.floor((Number(id) - 1) / CASES_PER_REGION)];
        const found = evidenceCount(entry);
        region.evidence += found;
        summary.evidence += found;
        if (entry.best) finished('cases', region, entry.ms);
    }
    for (const [id, time] of Object.entries(book.solved)) {
        const { mode, region } = riddleLocation(Number(id));
        finished(mode, regions[region], time);
    }
    const ms = summary.casesMs + summary.riddlesMs + summary.trialsMs;
    return { ...summary, regions, ms };
}

// 主卷仅记录整卷的第一次通关。门派数、通关次数和案内七局都不能重复计入。
export function firstClearTiming(summary, record) {
    const mainDone = integer(record?.victories, 1);
    const mainMs = mainDone && integer(record.firstMs, 1) ? record.firstMs : 0;
    return {
        mainDone, mainMs, ms: summary.ms + mainMs,
        done: summary.cases + summary.riddles + summary.trials + Number(mainDone),
        timed: summary.casesTimed + summary.riddlesTimed + summary.trialsTimed + Number(mainMs > 0)
    };
}

export function durationLabel(ms) {
    if (!ms) return '—';
    if (ms < 60000) return Math.max(1, Math.floor(ms / 1000)) + '秒';
    const minutes = Math.floor(ms / 60000);
    return minutes < 60 ? minutes + '分' : Math.floor(minutes / 60) + '时' + minutes % 60 + '分';
}

// 只在有效操作之间计时，进层、弹窗、离开和重新开始都断开计时。
// 玩家停留超过 45 秒的间隔整段舍弃。统计为本机估计，不能替代真人试玩。
export function notePlay(state, now = Date.now()) {
    if (state.practice || state.ui.dialog || state.ui.showHelpModal
        || !['energy', 'adventurer', 'between_levels'].includes(state.phase)) return;
    const delta = Number.isFinite(state.lastDecisionAt) ? now - state.lastDecisionAt : 0;
    if (delta > 0 && delta <= 45000) state.stats.activeMs = (state.stats.activeMs || 0) + delta;
    state.lastDecisionAt = now;
}
