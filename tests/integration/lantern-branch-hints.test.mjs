// @vitest-environment node
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { it } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { RIDDLE_COUNT, emptyBook } from '../../js/CaseBook.js';
import { alternateFate } from '../../js/levels/CasePicks.js';
import { slainSolution } from '../../js/levels/LanternTrials.js';
import { riddleCue } from '../../js/render/RiddleCue.js';
import { drawRiddleHint, drawRiddleStrip, hintLayout } from '../../js/render/RiddleUI.js';
import { traceTrial } from '../../scripts/check-lantern-trials.mjs';

// 用内存案册和正式的开题、提示、命中、翻页方法。只记录 Canvas 绘制指令。
function fixture() {
    const state = new GameState();
    state.debug = true;
    state.book = emptyBook();
    state.archive = { home: {} };
    state.animationManager = { animations: [], clear() {} };
    const game = Object.assign(Object.create(Main.prototype), {
        gameState: state, turnSystem: new TurnSystem(state),
        audioManager: { play() {}, unlock() {} },
        spriteAnimationManager: { spriteCache: new Map(), playAnimation() {}, clearAllAnimations() {} }
    });
    game.journeys.images.open = () => {};
    function open(id) {
        game.journeys.playRiddle(id);
        state.rollEndTime = 0;
        game.turnSystem.update();
        assert.equal(state.phase, 'energy');
    }
    const lines = [];
    const ctx = new Proxy({
        fillText(text, x, y, width) {
            const size = parseInt(this.font.match(/\d+px/)[0], 10);
            lines.push({ text, x, y, size, width });
        }
    }, { get: (target, key) => target[key] ?? (() => {}) });
    function draw(showShortcuts = false) {
        lines.length = 0;
        drawRiddleHint({ state, ctx, showShortcuts });
        return lines.map(row => row.text);
    }
    function press(text, target) {
        const row = lines.find(r => r.text === text);
        assert.ok(row, text);
        assert.equal(game.getTouchTarget(row.x, row.y), target, text);
        game.onPointerDown(row.x, row.y);
    }
    function key(key) {
        game.handleKeyDown({ key, preventDefault() {} });
    }
    function strip() {
        lines.length = 0;
        drawRiddleStrip({ ctx, state }, state.ui.layout, riddleCue(state));
        return lines.map(row => row.text);
    }
    return { game, state, open, draw, strip, lines, press, key };
}

const position = point => (point.x + 1) + '列' + (point.y + 1) + '行';

function checkClue(lines, trial, turn) {
    const { steps, dice, power } = turn;
    const { stats } = trial;
    const [first] = steps;
    const strike = steps.find(step => step.attack);
    const enemy = trial.monsters.find(m => m.id === strike?.attack);
    const clue = lines.filter(row => row.y >= 780 && row.y < 896);
    assert.equal(clue.length, 2);
    for (const { text, size, width } of clue) {
        assert.ok(size >= 28 && text.length * size <= width, trial.id + ' ' + text);
    }
    const [opening, reason] = clue.map(row => row.text);
    if (first.attack) {
        assert.ok(opening.includes(enemy.name + '防' + enemy.defense));
        assert.ok(opening.includes(steps.some(s => !s.attack) ? '先攻再走' : '原地出剑'));
    } else {
        assert.ok(opening.includes('先到' + position(first)));
        assert.ok(opening.includes('备' + (stats.speed + dice[0]) + '点轻功'));
    }
    if (reason.includes('防')) assert.ok(reason.includes(enemy.name + '防' + enemy.defense));
    if (reason.includes('两剑')) {
        assert.equal(steps.filter(s => s.attack === enemy.id).length, 2);
        assert.ok(reason.includes('两剑要' + (enemy.defense * 2) + '点降伏'));
    }
    if (reason.includes('避开合击')) {
        assert.equal(power, 0);
        if (reason.includes('出剑后再移步')) {
            assert.ok(steps.slice(steps.indexOf(strike) + 1).some(s => !s.attack), trial.id + ' ' + reason);
        }
    }
    if (reason.includes('若合击')) {
        const guard = stats.defense + dice[2];
        const loss = Math.floor(power / guard);
        assert.ok(reason.includes('若合击' + power + '，'));
        assert.ok(reason.includes(loss ? '损' + loss : '免伤'));
        if (reason.includes('护体配')) {
            const lower = Math.max(...dice.filter(n => n < dice[2]));
            assert.ok(reason.includes('护体配' + dice[2]));
            assert.ok(reason.endsWith('配' + lower + '损' + Math.floor(power / (stats.defense + lower))));
        } else assert.ok(reason.includes(loss ? '护体' + guard : '护体达到' + (power + 1)));
    }
}

// 同格连续出剑会让标记挪开十几像素。按格子核对，不要求文字必须压在格心。
function checkTurn(view, trial, turn, texts) {
    const mark = ({ id }) => ({ m1: '首', m2: '留', m3: '妖' })[id];
    const expected = [['我', turn.player], ...turn.monsters.map(m => [mark(m), m])];
    const captions = [];
    turn.steps.forEach((step, index) => {
        const number = String(index + 1);
        const target = step.attack ? turn.monsters.find(m => m.id === step.attack) : step;
        expected.push([number, target]);
        const name = trial.monsters.find(m => m.id === step.attack)?.name;
        const action = name ? '攻击' + position(target) + '的' + name : '移到' + position(step);
        captions.push(number + '　' + action);
    });
    const tokens = view.lines.filter(({ text, x, y }) => x >= 121 && x <= 503 && y >= 281 && y <= 663
        && /^[我首留妖1-5]$/.test(text));
    const marks = tokens.map(({ text, x, y }) => [text, Math.floor((x - 120) / 64), Math.floor((y - 280) / 64)]);
    assert.deepEqual(marks.sort(), expected.map(([text, p]) => [text, p.x, p.y]).sort());
    assert.deepEqual(texts.filter(text => /^\d　/.test(text)), captions);
    assert.equal(texts.includes('本回合不动，直接收剑'), !turn.steps.length);
    const [walk, strike, defend] = turn.dice;
    assert.ok(texts.includes('轻功配 ' + walk) && texts.includes('降伏配 ' + strike) && texts.includes('护体配 ' + defend));
    const guard = trial.stats.defense + defend;
    const loss = Math.floor(turn.power / guard);
    assert.ok(texts.includes('收剑 · 合击 ' + turn.power + ' ÷ 护体 ' + guard + '，损 ' + loss + ' 道行'));
}

it('49 题的两条提示与真实战斗逐回合一致，切换不跳页，首处分路以配骰或步骤为准', () => {
    const view = fixture();
    const { state, game, open, draw, press, lines } = view;
    let checked = 0;
    for (let id = 1; id <= RIDDLE_COUNT; id++) {
        if (!alternateFate(id)) continue;
        open(id);
        const trial = state.riddle;
        const keep = traceTrial(trial).solution;
        const slay = traceTrial({ ...trial, solution: slainSolution(trial) }).solution;
        const fork = slay.findIndex(({ dice, steps }, i) =>
            !isDeepStrictEqual(dice, keep[i].dice) || !isDeepStrictEqual(steps, keep[i].steps)) + 1;
        const name = trial.monsters[2].name;
        assert.ok(fork >= 1 && fork <= keep.length);
        game.journeys.handle('hint');
        assert.equal(state.ui.dialog.fork, fork);
        assert.equal(state.ui.dialog.branch, 'keep');
        for (let page = 0; page <= keep.length; page++) {
            const heading = page === fork ? '从这里分路' : '第 ' + fork + ' 回合分路';
            for (const turns of [keep, slay]) {
                const texts = draw();
                assert.equal(state.ui.dialog.page, page);
                assert.equal(state.ui.dialog.branch, turns === keep ? 'keep' : 'slay');
                assert.ok(texts.some(text => text.includes(heading)));
                if (page) checkTurn(view, trial, turns[page - 1], texts);
                else checkClue(lines, trial, turns[0]);
                if (turns === keep) press('斩' + name, 'hintBranch:slay');
                else press('留' + name, 'hintBranch:keep');
            }
            if (page < keep.length) press(page ? '下一回合' : '看解法', 'hintPage:1');
        }
        press('收起', 'cancel');
        assert.equal(state.phase, 'energy');
        assert.equal(state.stats.turnsTaken, 1);
        assert.equal(state.player.hp, trial.hp);
        assert.deepEqual(state.book.solved, {});
        checked++;
    }
    assert.equal(checked, 49);
});

it('只收一途时默认展示另一途，0 毫秒旧档不推断。切换和收起保留页码，重开本题或换题清空', () => {
    const { game, state, open, draw, key, press } = fixture();
    state.book.solved = { 632: 0, 386: 0, 392: 0 };
    state.book.readings = { 632: 1, 386: 2 };
    open(632);
    const hint = state.ui.layout.skillButton;
    game.onPointerDown(hint.x + 20, hint.y + 20);
    assert.equal(state.ui.dialog.branch, 'slay');
    const texts = draw(true);
    assert.ok(texts.includes('已收 · 1') && texts.includes('待解 · 2'));
    for (let i = 0; i < 3; i++) key('ArrowRight');
    assert.ok(draw().includes('本回合不动，直接收剑'));
    key('1');
    assert.equal(state.ui.dialog.branch, 'keep');
    assert.equal(state.ui.dialog.page, 3);
    assert.ok(!draw().includes('本回合不动，直接收剑'));
    key('2');
    assert.ok(draw().includes('本回合不动，直接收剑'));
    press('收起', 'cancel');
    key('f');
    assert.equal(state.ui.dialog.page, 3);
    assert.ok(draw().includes('本回合不动，直接收剑'));
    press('上一回合', 'hintPage:-1');
    key('1');
    key('Escape');
    game.journeys.handle('riddle', '632');
    state.rollEndTime = 0;
    game.turnSystem.update();
    key('f');
    assert.equal(state.ui.dialog.page, 0);
    assert.equal(state.ui.dialog.branch, 'slay');
    key('ArrowRight');
    key('Escape');
    open(386);
    key('f');
    assert.equal(state.ui.dialog.page, 0);
    assert.equal(state.ui.dialog.branch, 'keep');
    assert.equal(state.ui.dialog.fork, 3);
    key('Escape');
    open(392);
    key('f');
    assert.equal(state.ui.dialog.branch, 'keep');
    assert.equal(draw().filter(text => text === '待解').length, 2);
    assert.deepEqual(state.book.readings, { 632: 1, 386: 2 });
});

it('其余 719 题沿用单解提示，两个分支按钮和快捷键均不可用', () => {
    const { game, state, draw, key, open } = fixture();
    let count = 0;
    for (let id = 1; id <= RIDDLE_COUNT; id++) {
        if (alternateFate(id)) continue;
        open(id);
        game.journeys.handle('hint');
        const texts = draw(true);
        assert.ok(texts.includes('破局思路'));
        assert.ok(!texts.some(text => /分路|已收|待解/.test(text)));
        for (const rect of [hintLayout.keep, hintLayout.slay]) {
            assert.equal(game.getTouchTarget(rect.x + 20, rect.y + 20), null);
        }
        key('1');
        key('2');
        assert.equal(state.ui.dialog.branch, undefined);
        assert.equal(state.ui.dialog.slay, undefined);
        key('ArrowRight');
        assert.ok(draw().includes('参考解法'));
        key('Escape');
        count++;
    }
    assert.equal(count, 719);
});

it('逐步指引只标记不替玩家行动，切换斩留由玩家决定，重开保留而换题清除', () => {
    const { game, state, open, draw, strip, lines, key, press } = fixture();
    open(386);
    assert.ok(!state.ui.riddleGuide);
    key('f');
    draw();
    press('斩白狐', 'hintBranch:slay');
    draw();
    press('跟着走', 'hintGuide');
    assert.equal(state.ui.dialog, null);
    assert.equal(state.ui.riddleGuide.branch, 'slay');
    assert.ok(strip().includes('斩白狐'));
    assert.ok(lines.some(row => row.text.includes('选1点骰配轻功')));
    assert.ok(state.energyDice.every(d => !d.assignedTo));
    const dice = state.energyDice;
    const initial = riddleCue(state);
    assert.equal(initial.target, 'drag:' + dice.find(d => d.value === 1).id);
    // 先拖护体骰也应正确识别，松手前不改变配骰。
    state.ui.draggingDiceId = dice.find(d => d.value === 5).id;
    assert.equal(riddleCue(state).target, 'slot:goldenBell');
    state.ui.draggingDiceId = null;
    game.turnSystem.assignDieToSlot(dice.find(d => d.value === 1).id, 'subjugation');
    assert.ok(riddleCue(state).body.includes('取回'));
    assert.equal(riddleCue(state).target, initial.target);
    game.journeys.handle('riddle', 386);
    state.rollEndTime = 0;
    game.turnSystem.update();
    assert.equal(state.ui.riddleGuide.branch, 'slay');
    strip();
    press('停指引', 'stopGuide');
    assert.equal(riddleCue(state), null);
    key('f');
    key('1');
    key('g');
    assert.equal(state.ui.riddleGuide.branch, 'keep');
    assert.equal(state.stats.turnsTaken, 1);
    assert.equal(state.book.readings, undefined);
    open(414);
    assert.equal(state.ui.riddleGuide, null);
});

it('结算页明确提示重来，不改通关记录，也不会把上一途带进新题', () => {
    const { state, open, draw, key, press } = fixture();
    open(1);
    state.phase = 'riddle_lost';
    key('f');
    assert.ok(draw().includes('跟着重来'));
    press('跟着重来', 'hintGuide');
    assert.equal(state.stats.turnsTaken, 1);
    assert.equal(state.ui.riddleGuide.id, 1);
    assert.equal(state.ui.dialog, null);
    assert.deepEqual(state.book.solved, {});
    state.phase = 'riddle_win';
    open(1);
    assert.equal(state.ui.riddleGuide, null);
});
