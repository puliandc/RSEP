// @vitest-environment node
import { expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { Journeys } from '../../js/Journeys.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { bookSummary, emptyBook, riddleLocation } from '../../js/CaseBook.js';
import { contains, targetAt } from '../../js/Interaction.js';
import { alternateFate, pickProgress } from '../../js/levels/CasePicks.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { drawArchive } from '../../js/render/Archive.js';
import { drawRiddleHint, drawRiddleResult } from '../../js/render/RiddleUI.js';
import { analyseTrial, traceTrial } from '../../scripts/check-lantern-trials.mjs';

// 只检查绘制文字与命中规则。使用内存案册，略过图片、声音和设备输入。
function view(state = new GameState()) {
    state.debug = true;
    state.book = emptyBook();
    const game = Object.assign(Object.create(Main.prototype), {
        gameState: state, turnSystem: new TurnSystem(state)
    });
    game.journeys.images.open = vi.fn();
    game.updateUiLayout();
    const lines = [];
    const ctx = new Proxy({
        fillText(text, x, y) {
            lines.push({ text, x, y });
        }
    }, { get: (object, key) => object[key] ?? (() => {}) });
    const render = (draw, layout) => {
        lines.length = 0;
        draw({ state, ctx }, layout);
        return lines.map(row => row.text);
    };
    function target(text) {
        const row = lines.find(r => r.text === text);
        expect(row, text).toBeDefined();
        return targetAt(state, row.x, row.y);
    }
    return { state, game, lines, render, target };
}

it('目录与本案七局只在已验双途的题号旁标双结局，已破和委托状态仍可见', () => {
    const { state, lines, render } = view();
    const layout = state.ui.layout.archive;
    state.book.solved[386] = 12000;
    for (const caseId of [1, 4, 41, 48]) {
        const picks = { caseId, ...pickProgress(state.book, caseId) };
        const first = 385 + (caseId - 1) * 8;
        state.phase = 'archive';
        state.archive = { ...riddleLocation(first), summary: bookSummary(state.book) };
        const shelf = render(drawArchive, layout);
        if (caseId === 1) expect(shelf.join('')).toContain('读余话');
        function check(rows, ids) {
            rows.forEach((row, i) => {
                const tagged = lines.some(r => r.text === '双结局' && contains(row, r.x, r.y));
                expect(tagged, String(ids[i])).toBe(alternateFate(ids[i]));
            });
        }
        check(layout.riddles, layout.riddles.map((_, i) => first + i));
        state.phase = 'story';
        state.archive.picks = picks;
        const seven = render(drawArchive, layout);
        if (caseId === 1) expect(seven.join('')).toContain('已收信');
        check(layout.pickRows, picks.ids);
    }
});

it.each([false, true])('护送委托可从任一结局重开，保留首破时间、七局与读信入口，斩第三妖 %s', kill => {
    const riddle = getRiddle(386);
    const other = analyseTrial({ ...riddle, kind: 'spare' })[0].route;
    const solution = kill ? other : riddle.solution;
    const { state, game, render, target } = view(traceTrial({ ...riddle, solution }).state);
    const picks = { caseId: 1, ...pickProgress(state.book, 1) };
    state.archive = { ...riddleLocation(386), picks };
    state.stats.activeMs = 34000;
    game.journeys.riddleFinish(true);
    const end = state.ui.layout.endGame;
    const labels = render(drawRiddleResult, end);
    expect(labels.join('')).toContain(kill ? '留下白狐' : '斩白狐');
    expect(target('读余话')).toBe('letter:1');
    expect(target('回七局')).toBe('picks');
    expect(target('看解法')).toBe('hint');
    expect(targetAt(state, 375, end.recoverBtn.y + 50)).toBeNull();
    const action = target('另试一途');
    expect(action).toBe('riddle:386');
    game.journeys.handle(...action.split(':'));
    expect(state.phase).toBe('rolling');
    expect(state.riddle).toEqual(riddle);
    expect(state.archive.picks).toBe(picks);
    expect(state.monsters[2].hp).toBe(riddle.monsters[2].hp);
    expect(state.energyDice.map(d => d.value)).toEqual(riddle.rolls[0]);
    state.ui.dialog = { kind: 'riddleHint', page: 0 };
    const clue = render(drawRiddleHint).join('');
    expect(clue).toContain('白狐去留决定结局');
    expect(clue).toContain('引路人也会合击');
    const second = traceTrial({ ...state.riddle, solution: kill ? state.riddle.solution : other }).state;
    expect(second.phase).toBe('riddle_win');
    Object.assign(second, { debug: true, book: state.book, archive: state.archive });
    second.stats.activeMs = 1000;
    new Journeys({ gameState: second }).riddleFinish(true);
    expect(state.book.solved[386]).toBe(34000);
    expect(picks.done).toBe(1);
    expect(picks.ms).toBe(34000);
});

it('非委托双途仍能前往下一题，单结局或战败沿用整行看解法', () => {
    for (const [id, won] of [[392, true], [416, true], [392, false]]) {
        const { state, render, target } = view(traceTrial(getRiddle(id)).state);
        state.archive = riddleLocation(id);
        if (!won) state.phase = 'riddle_lost';
        const end = state.ui.layout.endGame;
        const labels = render(drawRiddleResult, end);
        expect(target('回目录')).toBe('shelf');
        expect(target('看解法')).toBe('hint');
        if (won) expect(target('下一题')).toBe('riddle:' + (id + 1));
        if (id === 392 && won) expect(target('另试一途')).toBe('riddle:392');
        else {
            expect(labels).not.toContain('另试一途');
            expect(targetAt(state, end.recoverBtn.x + 10, end.recoverBtn.y + 10)).toBe('hint');
        }
    }
});
