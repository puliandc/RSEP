// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { RIDDLE_COUNT, bookSummary, emptyBook, loadBook, markSolved, riddleLocation, saveBook } from '../../js/CaseBook.js';
import { alternateFate, pickProgress } from '../../js/levels/CasePicks.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { drawArchive } from '../../js/render/Archive.js';
import { drawRiddleHint, drawRiddleResult } from '../../js/render/RiddleUI.js';
import { analyseTrial, traceTrial } from '../../scripts/check-lantern-trials.mjs';

const key = 'rsep_case_book_v1';

function storage(original = emptyBook()) {
    const data = new Map([[key, JSON.stringify(original)]]);
    const setItem = vi.fn((k, value) => data.set(k, value));
    vi.stubGlobal('localStorage', { getItem: k => data.get(k), setItem });
    return { setItem, saved: () => JSON.parse(data.get(key)) };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

function finished(id, kill = false) {
    const trial = getRiddle(id);
    const solution = kill ? analyseTrial({ ...trial, kind: 'spare' })[0].route : trial.solution;
    const { state } = traceTrial({ ...trial, solution });
    expect(state.phase).toBe('riddle_win');
    state.book = loadBook(6, state);
    state.archive = { ...riddleLocation(id), home: {} };
    state.stats.activeMs = 23000;
    const game = Object.assign(Object.create(Main.prototype), { gameState: state, turnSystem: new TurnSystem(state) });
    game.journeys.images.open = vi.fn();
    game.updateUiLayout();
    const finish = () => game.journeys.riddleFinish(true);
    return { state, finish, game };
}

function lines(state, draw, layout) {
    const labels = [];
    const ctx = new Proxy({
        fillText(text, x, y, width) {
            if (['已留', '已斩', '两途齐'].includes(text)) {
                expect(width).toBeGreaterThanOrEqual(24 * text.length);
                expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
            }
            if (String(text).startsWith('本次')) expect(width).toBeGreaterThanOrEqual(27 * text.length);
            labels.push(text);
        }
    }, { get: (target, name) => target[name] ?? (() => {}) });
    draw({ state, ctx }, layout);
    return labels.join('|');
}

it.each([false, true])('结局与首破同一笔写入，同途不重复，跨次启动能补齐另一途，先斩 %s', kill => {
    const { setItem, saved } = storage();
    const one = finished(386, kill);
    one.finish();
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(saved().readings).toEqual({ 386: kill ? 2 : 1 });
    expect(saved().solved[386]).toBe(23000);
    one.state.stats.activeMs = 900;
    one.finish();
    expect(saved().readings).toEqual({ 386: kill ? 2 : 1 });
    const next = finished(386, !kill);
    next.state.stats.activeMs = 100;
    next.finish();
    const book = loadBook(6);
    expect(book.readings).toEqual({ 386: 3 });
    expect(bookSummary(book)).toMatchObject({ trials: 1, trialsMs: 23000 });
    expect(pickProgress(book, 1)).toMatchObject({ done: 1, timed: 1, ms: 23000 });
    const labels = lines(next.state, drawRiddleResult, next.state.ui.layout.endGame);
    expect(labels).toContain('两种结局均已读');
    expect(labels).toContain('回看两途');
    expect(labels).toContain('读余话');
    expect(labels).not.toContain('下次试试');
});

it('案册只在真实破局后写入对应题的去留，49 题完整留痕可随首破一起重读', () => {
    const { saved } = storage();
    const book = loadBook(6);
    for (let id = 1; id <= RIDDLE_COUNT; id++) {
        if (!alternateFate(id)) continue;
        const { state } = traceTrial(getRiddle(id));
        state.book = book;
        markSolved(state);
        expect(book.readings[id]).toBe(state.monsters.find(m => m.id === 'm3').hp ? 1 : 2);
    }
    expect(Object.keys(saved().readings)).toHaveLength(49);
    expect(loadBook(6).readings).toEqual(book.readings);
});

it('零毫秒旧档不推断去留，单结局、失败或错过结算时机都不补记', () => {
    const { saved } = storage({ ...emptyBook(), solved: { 386: 0 } });
    const { state, finish, game } = finished(386);
    expect(state.book.readings).toBeUndefined();
    game.journeys.riddleFinish(false);
    expect(saved().readings).toBeUndefined();
    state.phase = 'rolling';
    markSolved(state);
    expect(saved().readings).toBeUndefined();
    state.phase = 'riddle_win';
    const third = state.monsters.pop();
    finish();
    expect(saved().readings).toBeUndefined();
    state.monsters.push(third);
    finish();
    finished(416).finish();
    expect(saved().readings).toEqual({ 386: 1 });
    expect(saved().solved[386]).toBe(0);
});

it('按结算时的存活情况记录，伤而未杀仍为留，倒下或误斩引路人不计', () => {
    const { saved } = storage();
    const { state, finish } = finished(488);
    const guide = state.monsters.find(m => m.id === 'm2');
    const third = state.monsters.find(m => m.id === 'm3');
    third.hp = 1;
    const hp = state.player.hp;
    state.player.hp = 0;
    finish();
    expect(saved().readings).toBeUndefined();
    state.player.hp = hp;
    guide.hp = 0;
    finish();
    expect(saved().readings).toBeUndefined();
    guide.hp = 1;
    finish();
    expect(saved().readings).toEqual({ 488: 1 });
});

it.each([['已留', 1, '可试斩白狐'], ['已斩', 2, '可试留下白狐'], ['两途齐', 3, '两种结局均已读']])(
    '目录、七局、解题提示从当前案册显示 %s，不影响原题号和信件', (badge, mask, hint) => {
        storage({ ...emptyBook(), solved: { 386: 0 }, readings: { 386: mask } });
        const { state } = finished(386);
        const ui = state.ui.layout.archive;
        state.ui.dialog = { kind: 'riddleHint', page: 0 };
        expect(lines(state, drawRiddleHint)).toContain(hint);
        state.ui.dialog = null;
        state.phase = 'archive';
        state.archive.summary = bookSummary(state.book);
        const shelf = lines(state, drawArchive, ui);
        expect(shelf).toContain(badge);
        expect(shelf).toContain('386');
        expect(shelf).toContain('读余话');
        state.phase = 'story';
        state.archive.picks = { caseId: 1, ...pickProgress(state.book, 1) };
        const picks = lines(state, drawArchive, ui);
        expect(picks).toContain(badge);
        expect(picks).toContain(hint);
        expect(picks).toContain('已收信');
    });

it('本机写失败后保留本轮结果，原键重存不重复累计', () => {
    const { saved, setItem } = storage();
    const { state, game, finish } = finished(386);
    setItem.mockImplementationOnce(() => { throw new Error('quota'); });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    finish();
    expect(state.bookSaveError).toBe(true);
    expect(saved().readings).toBeUndefined();
    expect(state.book.readings).toEqual({ 386: 1 });
    expect(lines(state, drawRiddleResult, state.ui.layout.endGame)).toContain('暂未保存');
    state.phase = 'archive';
    game.journeys.retryBook();
    expect(saved().readings).toEqual({ 386: 1 });
    expect(state.bookSaveError).toBe(false);
});

it('两个窗口先后获胜保护新档，确定重读后不会合并过期局面', () => {
    const { saved } = storage();
    const a = finished(386);
    const b = finished(386, true);
    a.finish();
    b.finish();
    expect(saved().readings).toEqual({ 386: 1 });
    expect(b.state.book.readings).toEqual({ 386: 2 });
    expect(b.state.bookReadError).toBe('changed');
    b.state.phase = 'archive';
    b.game.journeys.retryBook(true);
    expect(b.state.book.readings).toEqual({ 386: 1 });
    expect(b.state.bookSaveError).toBe(false);
});

it.each([[null], [[]], [{ 386: 4 }], [{ 386: '1' }], [{ 416: 1 }], [{ 392: 2 }], [{ '0386': 1 }]])(
    '异常、非双结局或未首破的留痕不覆盖原案册 %j', readings => {
        const { setItem } = storage({ ...emptyBook(), solved: { 386: 0, 416: 1 }, readings });
        const state = {};
        state.book = loadBook(6, state);
        expect(state.bookReadError).toBe('invalid');
        expect(state.book.solved[386]).toBe(0);
        expect(state.book.readings).toBeUndefined();
        expect(saveBook(state)).toBe(false);
        expect(setItem).not.toHaveBeenCalled();
    });
