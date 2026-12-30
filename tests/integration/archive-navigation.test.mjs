// @vitest-environment node
import assert from 'node:assert/strict';
import { describe, it, expect, vi } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { tales } from '../../js/levels/Tales.js';
import { duels } from '../../js/levels/Duels.js';
import { studyLayout } from '../../js/StudyBook.js';
import { taleDirectory } from '../../js/TaleBook.js';
import { drawArchive } from '../../js/render/Archive.js';
import { lanternEpilogue } from '../../js/levels/LanternEpilogues.js';
import { caseEvidence } from '../../js/levels/CaseEvidence.js';
import { alternateFate, casePicks, extraRiddle } from '../../js/levels/CasePicks.js';
import {
    CASE_COUNT, STANDARD_COUNT, RIDDLE_COUNT, bookSummary, caseStory, durationLabel,
    emptyBook, firstOnPage, markSolved, notePlay, riddleLocation
} from '../../js/CaseBook.js';

function create() {
    const state = new GameState();
    state.phase = 'title';
    state.debug = true;
    state.checkpoint = { classId: 'geomancer', levelIndex: 7 };
    state.book = emptyBook();
    const game = Object.assign(Object.create(Main.prototype), {
        gameState: state, turnSystem: {}, audioManager: { play() {}, unlock() {} }
    });
    game.journeys.images.open = vi.fn();
    game.journeys.images.letter = vi.fn();
    game.updateUiLayout();
    const entries = [];
    const ctx = new Proxy({
        fillText(text, x, y, width = 750) {
            assert.ok(Number.isInteger(x) && Number.isInteger(y), `${text} 坐标 ${x},${y}`);
            assert.ok(!/undefined|NaN/.test(text), text);
            assert.ok(x > 18 && x < 732 && y > 16 && y < 1318 && width > 0, text);
            entries.push({ text, x, y });
        }
    }, { get: (target, key) => target[key] ?? (() => {}) });
    function draw(showShortcuts = false) {
        entries.length = 0;
        drawArchive({ state, ctx, showShortcuts }, state.ui.layout.archive);
        return entries.map(row => row.text);
    }
    function target(rect) {
        return game.getTouchTarget(rect.x + rect.w / 2, rect.y + rect.h / 2);
    }
    function targetText(text) {
        const label = entries.find(entry => entry.text === text);
        assert.ok(label, text);
        return game.getTouchTarget(label.x, label.y);
    }
    return { state, game, draw, target, targetText };
}

describe('对照局及故人篇', () => {
    it('目录、热区和按键都能回到同一组，未过完不提前透露两局解法', () => {
        const { game, state, draw, target, targetText } = create();
        const { journeys } = game;
        journeys.open();
        expect(draw()).toContain('对照局');
        expect(targetText('对照局')).toBe('study');
        expect(journeys.keyTarget('D')).toBe('study');
        for (const [i, group] of duels.entries()) {
            journeys.handle('study', i);
            const first = draw();
            expect(first).toContain(group.question);
            expect(first).not.toContain(group.notes[0]);
            expect(target(studyLayout.banner)).toBe('slide:study');
            expect(journeys.keyTarget('Enter')).toBe('studyPlay:' + group.ids[0]);
            for (const row of state.archive.study.rows) {
                expect(targetText(row.name)).toBe('studyPlay:' + row.id);
                state.book.solved[row.id] = 0;
            }
            journeys.handle('studyIndex');
            expect(draw()).toContain(group.title);
            expect(target(studyLayout.directory[i])).toBe('study:' + i);
            journeys.handle('study', i);
            expect(draw()).toEqual(expect.arrayContaining(group.notes));
        }
        journeys.shelf();
        expect(state.archive.studied).toBe(duels.length);
    });

    it('八篇可跨折读，未达标的旧首破不点亮尾声，键盘和绘制的区域一致', () => {
        const { game, state, draw, target, targetText } = create();
        const { journeys } = game;
        journeys.open();
        expect(draw()).toContain('故人篇');
        expect(targetText('故人篇')).toBe('tales');
        expect(journeys.keyTarget('K')).toBe('tales');
        state.book.bestHp = {};
        for (const [i, story] of tales.entries()) {
            journeys.handle('tales', i);
            journeys.handle('studyIndex');
            expect(draw()).toContain(story.question);
            expect(target(taleDirectory[i])).toBe('study:' + i);
            journeys.handle('study', i);
            for (const [j, stage] of story.stages.entries()) {
                state.book.solved[stage.id] = 0;
                const page = state.archive.study;
                expect(target(page.tabs[j].rect)).toBe('taleSection:' + j);
                expect(journeys.keyTarget(String(j + 1))).toBe('taleSection:' + j);
                journeys.handle('taleSection', j);
                expect(draw()).toContain('原题已破');
                expect(targetText('入局')).toBe('studyPlay:' + stage.id);
                expect(targetText('尾声')).toBeNull();
                state.book.bestHp[stage.id] = stage.target;
            }
            journeys.handle('study', i);
            expect(draw()).toContain('终');
            expect(state.archive.study.next).toBeUndefined();
        }
        expect(target(studyLayout.proceed)).toBe('homecoming');
        journeys.handle('homecoming');
        expect(draw()).toContain('南埠又开市了');
        expect(targetText('再访故人')).toBe('studyIndex');
        expect(journeys.keyTarget('Escape')).toBe('study');
        journeys.shelf();
        expect(state.archive.talesDone).toBe(8);
    });

    it('从守灯进入借影一夜后续读，选卷、对照和故人三个触点不随栏目移动', () => {
        const { state, game, target, draw, targetText } = create();
        Object.assign(state.book, { lastRiddle: 4, mode: 'riddles', solved: { 4: 0 }, bestHp: { 4: 2 } });
        const { journeys } = game;
        journeys.open();
        const { picks, scene } = state.ui.layout.archive;
        for (const mode of ['trials', 'riddles', 'cases']) {
            journeys.handle('collection', mode);
            expect(draw()).toContain('续第4篇');
            expect(target(picks)).toBe('tales');
            expect(targetText('续第4篇')).toBe('tales');
            expect(target(studyLayout.entry)).toBe('study');
            expect(target(studyLayout.middle)).toBe(mode === 'trials' ? 'readings' : 'slide:district');
            expect(target(scene)).toBe('slide:district');
        }
        journeys.handle(target(picks));
        expect(state.archive.study).toMatchObject({ page: 3, section: 1, lead: 'studyPlay:56' });
        expect(draw()).toContain('保3点');
    });

    it('守灯续玩也能直接进故人篇，双途录和横画选卷各自保留', () => {
        const { game, state, draw, target, targetText } = create();
        state.book.mode = 'trials';
        state.book.lastRiddle = 638;
        game.journeys.open();
        expect(draw()).toContain('故人篇');
        expect(targetText('故人篇')).toBe('tales');
        expect(targetText('双途录')).toBe('readings');
        expect(target(state.ui.layout.archive.scene)).toBe('slide:district');
        game.journeys.handle('tales');
        expect(state.archive.study.group.title).toBe('老顾开口');
    });

    it('读档受保护时明确标明只在临时案册里玩', () => {
        const { game, state, draw } = create();
        game.journeys.open();
        state.bookReadError = 'unavailable';
        for (const action of ['study', 'tales']) {
            game.journeys.handle(action);
            expect(draw()).toContain('临时案册，回案册重读');
            game.journeys.shelf();
        }
    });
});

describe('异闻目录、手记和旁证的命中区', () => {
    it('续七局按所在卷和组号定位，普通和守灯两页都可续同一案，不挤占选卷和八道题', () => {
        const { game, state, draw, target } = create();
        const { journeys } = game;
        journeys.open();
        const ui = state.ui.layout.archive;
        assert.ok(ui.resumePicks.y > Math.max(...ui.riddles.map(rect => rect.y + rect.h)));
        for (let caseId = 1; caseId <= CASE_COUNT; caseId++) {
            const ids = casePicks(caseId);
            state.book.solved[ids[2]] = 0;
            state.book.solved[ids[5]] = 2000;
            for (const id of ids.slice(0, 2)) {
                Object.assign(state.archive, riddleLocation(id));
                const lines = draw();
                assert.ok(lines.includes('续七局 2/7'));
                assert.ok(lines.includes(caseStory(caseId).title));
                assert.equal(target(ui.resumePicks), 'picks');
                assert.equal(journeys.keyTarget('P'), 'picks');
                assert.equal(target(ui.scene), 'slide:district');
                assert.equal(target(ui.previous), 'district:-1');
                assert.equal(target(ui.next), 'district:1');
                for (const [index, rect] of ui.riddles.entries()) {
                    assert.equal(target(rect), 'riddle:' + (firstOnPage(state.archive) + index));
                }
                journeys.handle('picks');
                assert.equal(state.archive.picks.caseId, caseId);
                assert.equal(target(ui.proceed), 'pick:' + ids[0]);
                journeys.shelf();
            }
        }
    });

    it('当前组无进度、已全破、选卷和存档异常不出现续七局；警告可点且不被快捷键绕过', () => {
        const { game, state, draw, target } = create();
        const { journeys } = game;
        journeys.open();
        const ui = state.ui.layout.archive;
        const hidden = () => {
            expect(draw().some(line => line.includes('续七局'))).toBe(false);
            expect(journeys.keyTarget('p')).toBeNull();
            expect(target(ui.resumePicks)).not.toBe('picks');
        };
        journeys.browse('collection', 'riddles');
        hidden();
        state.book.solved[2] = 0; // 同一组普通题，但不在七局内。
        hidden();
        state.book.solved[1] = 0;
        expect(draw(true)).toContain(caseStory(1).title + ' · P');
        journeys.browse('group', '1');
        hidden();
        journeys.browse('group', '0');
        journeys.browse('overview');
        hidden();
        journeys.browse('overview');
        for (const field of ['bookReadError', 'bookSaveError']) {
            state[field] = true;
            hidden();
            expect(target(ui.resumePicks)).toBe('retryBook');
            expect(journeys.keyTarget('r')).toBe('retryBook');
            journeys.handle('picks');
            expect(state.phase).toBe('archive');
            state[field] = false;
        }
        for (const id of casePicks(1).slice(1, -1)) state.book.solved[id] = 0;
        expect(draw()).toContain('续七局 6/7');
        state.book.solved[386] = 0;
        hidden();
    });

    it('卷首带存档，点画跳卷、滑画、跨组进守灯都不覆盖主卷', () => {
        const { game, state, draw, target } = create();
        const home = state.checkpoint;
        expect(target(state.ui.layout.titleScreen.archiveBtn)).toBe('archive');
        game.journeys.open();
        const ui = state.ui.layout.archive;
        expect(target(ui.scene)).toBe('slide:district');
        game.onPointerDown(375, 252, true);
        game.onPointerUp(375, 252, true);
        expect(draw()).toContain('十二画卷');
        expect(target(ui.regions[11])).toBe('region:11');
        expect(game.journeys.keyTarget('ArrowLeft')).toBe('focusRegion:11');
        game.journeys.handle('focusRegion', '11');
        expect(game.journeys.keyTarget('ArrowUp')).toBe('focusRegion:9');
        expect(game.journeys.keyTarget('Enter')).toBe('region:11');
        game.journeys.handle('region', '11');
        expect(draw()).toContain('白墙画院');
        game.onPointerDown(470, 290, true);
        game.onPointerUp(275, 305, false);
        expect(draw()).toContain('白芦渡口');
        expect(target(ui.trialTab)).toBe('collection:trials');
        game.journeys.handle('collection', 'trials');
        game.journeys.handle('group', '3');
        expect(draw()).toContain('往上流的信');
        expect(target(ui.riddles[7])).toBe('riddle:416');
        expect(game.journeys.keyTarget('8')).toBe('riddle:416');
        game.journeys.close();
        expect(state.checkpoint).toBe(home);
    });

    it('案卷、每页题号和键盘选择一致，未取得的旁证不泄露案情', () => {
        const { game, state, draw, target } = create();
        game.journeys.open();
        for (let id = 1; id <= RIDDLE_COUNT; id++) {
            const page = riddleLocation(id);
            const n = (id - 1) % 8;
            assert.equal(firstOnPage(page) + n, id);
            Object.assign(state.archive, page);
            if (n === 0) draw();
            assert.equal(target(state.ui.layout.archive.riddles[n]), 'riddle:' + id);
            assert.equal(game.journeys.keyTarget(String(n + 1)), 'riddle:' + id);
        }
        for (let id = 1; id <= CASE_COUNT; id++) {
            const { clues, rumor } = caseEvidence(id);
            game.journeys.showCase(id);
            const ui = state.ui.layout.archive;
            assert.ok(draw().includes(caseStory(id).title));
            assert.equal(target(ui.pages[2]), null);
            game.journeys.handle('clues');
            const locked = draw();
            assert.equal(locked.filter(line => line === '尚未取得').length, 3);
            assert.ok(locked.join('').includes(rumor));
            for (const clue of clues) assert.ok(!locked.includes(clue.title));
            state.book.cases[id] = { read: 3, evidence: 7 };
            const open = draw();
            for (const clue of clues) assert.ok(open.includes(clue.title));
            assert.equal(target(ui.proceed), 'letter:' + id);
            game.journeys.handle('letter', String(id));
            assert.equal(target(ui.clues), 'related');
            game.journeys.related();
            assert.equal(state.archive.mode, 'trials');
            assert.equal(firstOnPage(state.archive), STANDARD_COUNT + (id - 1) * 8 + 1);
        }
    });

    it('四十八封信只从解题记录解锁，跨卷、重读、回手记和本案八题保持同一案号', () => {
        const { game, state, draw, target } = create();
        const home = state.checkpoint;
        const journeys = game.journeys;
        journeys.open();
        for (let i = 1; i <= CASE_COUNT; i++) {
            const data = lanternEpilogue(i);
            journeys.showCase(i);
            const ui = state.ui.layout.archive;
            assert.equal(target(ui.alternative), 'letter:' + i);
            journeys.handle('letter', String(i));
            const closed = draw().join('');
            assert.ok(closed.includes(data.request));
            assert.ok(!closed.includes(data.ending));
            assert.ok(closed.includes('赴约守灯'));
            assert.equal(journeys.images.letter.mock.calls.length, i - 1);
            assert.equal(target(ui.next), journeys.keyTarget('ArrowRight'));
            assert.equal(target(ui.previous), journeys.keyTarget('ArrowLeft'));
            assert.equal(target(ui.proceed), 'riddle:' + data.id);
            assert.equal(target(ui.proceed), journeys.keyTarget('Enter'));
            assert.equal(target(ui.back), 'case:' + i);
            assert.equal(target(ui.back), journeys.keyTarget('Escape'));
            journeys.related();
            const shelf = draw().join('');
            assert.ok(shelf.includes('有委托'));
            state.book.solved[data.id] = i % 2 ? 0 : 50;
            assert.ok(draw().join('').includes('读余话'));
            journeys.handle('riddle', String(data.id));
            const open = draw().join('');
            assert.ok(open.includes(data.ending));
            assert.ok(open.includes('重温守灯局'));
            assert.ok(open.includes(`已收 ${i} / 48 封`));
            assert.deepEqual(journeys.images.letter.mock.lastCall, [i]);
            assert.equal(state.riddle, null);
            assert.equal(target(ui.clues), 'related');
            assert.equal(target(ui.alternative), 'shelf');
            journeys.handle('case', String(i));
            assert.equal(state.archive.letter, null);
        }
        journeys.close();
        expect(state.checkpoint).toBe(home);
    });

    it('结案衔接本案守灯，最后一区末题可回目录', () => {
        const { state, game, target } = create();
        game.journeys.open();
        game.journeys.showCase(48);
        state.phase = 'victory';
        expect(target(state.ui.layout.endGame.recoverBtn)).toBe('letter:48');
        game.journeys.handle('letter', '48');
        expect(target(state.ui.layout.archive.next)).toBe('letter:1');
        game.journeys.handle('related');
        expect(firstOnPage(state.archive)).toBe(761);
        state.phase = 'riddle_win';
        state.riddle = { id: 768 };
        expect(target(state.ui.layout.endGame.retryBtn)).toBe('letter:48');
        expect(target(state.ui.layout.endGame.menuBtn)).toBe('shelf');
    });
});

describe('读完守灯回信后接续案情', () => {
    it('先收信只回本案手记，已结后接下一案，翻信跨卷不串进度，末案不绕回开头', () => {
        const { state, game, draw, target, targetText } = create();
        const { journeys } = game;
        const home = state.checkpoint;
        journeys.open();
        const ui = state.ui.layout.archive;
        state.book.solved[386] = 0;
        journeys.showLetter(1);
        expect(draw()).toContain('查看本案手记');
        expect(target(ui.proceed)).toBe('case:1');
        expect(journeys.keyTarget('Enter')).toBe('case:1');
        expect(targetText('重温守灯局')).toBe('riddle:386');
        expect(journeys.keyTarget('R')).toBe('riddle:386');
        expect(targetText('更多守灯')).toBe(journeys.keyTarget('L'));
        expect(targetText('回案册')).toBe('shelf');

        for (let id = 1; id <= CASE_COUNT; id++) {
            state.book.cases[id] = { read: 3, best: 50 };
            state.book.solved[lanternEpilogue(id).id] = 0;
            journeys.showLetter(id);
            const next = id < CASE_COUNT ? id + 1 : id;
            const lines = draw();
            const action = target(ui.proceed);
            expect(action).toBe('case:' + next);
            expect(journeys.keyTarget(' ')).toBe(action);
            if (id < CASE_COUNT) {
                const story = caseStory(next);
                expect(lines).toContain('下一案《' + story.title + '》');
                const teaser = lines.find(s => s.length && story.pages[0].startsWith(s.replace(/…$/, '')));
                expect(teaser?.length).toBeLessThanOrEqual(24);
                if (id === 1) expect(lines).toContain('岸上陶嫂的馄饨摊也响了三下。');
            } else expect(lines).toContain('重读本案手记');
            const book = JSON.stringify(state.book);
            journeys.handle(...action.split(':'));
            expect(state.phase).toBe('story');
            expect(state.caseId).toBe(next);
            expect(state.archive.letter).toBeNull();
            expect(state.archive.region).toBe(Math.floor((next - 1) / 4));
            expect(JSON.stringify(state.book)).toBe(book);
            if (id === 4) {
                expect(state.archive.page).toBe(0);
                expect(draw()).toContain('纸帘打鼾');
            }
        }
        journeys.close();
        expect(state.checkpoint).toBe(home);
    });

    it.each([
        [false, {}, '重入第 7 层'],
        [true, { atShrine: true }, '回古祠选强化'],
        [true, { rewardTurn: { kind: 'reroll' } }, '继续已领回合']
    ])('本案在玩时优先续案，已结 %s，回信状态不带入战斗 %j', (done, extra, text) => {
        const { state, game, draw, target } = create();
        const { journeys } = game;
        const floor = { levelIndex: 7, classId: 'geomancer', ...extra };
        state.book.cases[5] = { floor, read: done ? 3 : 1, best: done ? 62 : undefined };
        state.book.solved[lanternEpilogue(5).id] = 2400;
        game.enterFloor = vi.fn();
        journeys.open();
        journeys.showLetter(4);
        journeys.handle(...journeys.keyTarget('ArrowRight').split(':'));
        expect(draw()).toContain(text);
        expect(target(state.ui.layout.archive.proceed)).toBe(journeys.keyTarget('Enter'));
        journeys.handle(...journeys.keyTarget('Enter').split(':'));
        expect(game.enterFloor).toHaveBeenCalledWith(floor);
        expect(state.archive.letter).toBeNull();
        expect(state.archive.picks).toBeNull();
        expect(state.caseId).toBe(5);
    });

    it('七局已解的第七行读信，再战后保留七局，翻去别案不带原题组', () => {
        const { state, game, draw, target, targetText } = create();
        const { journeys } = game;
        game.turnSystem = new TurnSystem(state);
        state.book.solved = { 386: 0, 397: 5700 };
        journeys.open();
        journeys.showCase(1);
        journeys.showPicks();
        const { pickRows } = state.ui.layout.archive;
        const read = target(pickRows[6]);
        expect(read).toBe(journeys.keyTarget('7'));
        journeys.handle(...read.split(':'));
        expect(draw()).toContain('守灯余话');
        journeys.handle(...targetText('重温守灯局').split(':'));
        expect(state.riddle.id).toBe(386);
        expect(state.archive.picks).toMatchObject({ caseId: 1, done: 1, next: 1 });
        expect(state.book.solved[386]).toBe(0);
        state.phase = 'riddle_win';
        expect(target(state.ui.layout.endGame.menuBtn)).toBe('picks');
        journeys.handle('picks');
        journeys.handle(...journeys.keyTarget('7').split(':'));
        journeys.handle(...journeys.keyTarget('ArrowRight').split(':'));
        journeys.handle(...journeys.keyTarget('r').split(':'));
        expect(state.riddle.id).toBe(397);
        expect(state.archive.picks).toBeNull();
    });
});

describe('本机首通时间估算', () => {
    it('每项只记第一次，分钟和小时边界能辨认', () => {
        const { state } = create();
        state.book.cases[1] = { ms: 3600000, best: 31, evidence: 5 };
        state.book.cases[48] = { evidence: 7 };
        state.stats.activeMs = 39001;
        state.riddle = { id: 1 };
        markSolved(state);
        state.stats.activeMs = 65999;
        markSolved(state);
        state.riddle.id = 768;
        markSolved(state);
        const summary = bookSummary(state.book);
        expect(summary).toMatchObject({ cases: 1, casesMs: 3600000, riddles: 1, riddlesMs: 39001,
            trials: 1, trialsMs: 65999, evidence: 5, ms: 3705000 });
        expect(summary.regions[11]).toMatchObject({ cases: 0, evidence: 3, trials: 1 });
        expect([0, 999, 39001, 60000, summary.ms].map(durationLabel)).toEqual(['—', '1秒', '39秒', '1分', '1时1分']);
    });

    it('不从空时钟、后台、长间隔和练习累加，主卷也能计时', () => {
        const { state } = create();
        state.phase = 'energy';
        state.lastDecisionAt = null;
        notePlay(state, 2500);
        notePlay(state, 3000);
        notePlay(state, 50000);
        notePlay(state, 52500);
        state.practice = {};
        notePlay(state, 59000);
        expect(state.stats.activeMs).toBe(3000);
    });
});

it('手记和委托通往同一组七局，触控与按键一一对应，不能打断过层揭页', () => {
    const { game, state, draw, target } = create();
    game.journeys.open();
    const ui = state.ui.layout.archive;
    for (let id = 1; id <= CASE_COUNT; id++) {
        game.journeys.showCase(id);
        assert.ok(draw().includes('本案七局'));
        assert.equal(target(ui.picks), 'picks');
        assert.equal(game.journeys.keyTarget('p'), 'picks');
        state.archive.after = 'between_levels';
        assert.equal(target(ui.picks), null);
        assert.equal(game.journeys.keyTarget('p'), null);
        state.archive.after = null;
        game.journeys.showLetter(id);
        assert.equal(target(ui.letterPicks), 'picks');
        game.journeys.handle('picks');
        const { ids } = state.archive.picks;
        const words = draw();
        assert.ok(words.includes('本案七局'));
        assert.equal(target(ui.proceed), 'pick:' + ids[0]);
        assert.equal(target(ui.back), 'case:' + id);
        assert.equal(target(ui.alternative), 'letter:' + id);
        for (const [i, rect] of ui.pickRows.entries()) {
            assert.equal(target(rect), 'pick:' + ids[i]);
            assert.equal(game.journeys.keyTarget(String(i + 1)), target(rect));
        }
        assert.equal(game.journeys.keyTarget('8'), null);
        assert.equal(game.journeys.keyTarget('Escape'), target(ui.back));
        assert.equal(game.journeys.keyTarget('Enter'), target(ui.proceed));
    }
});

describe('七灯齐明后的一问', () => {
    it('每案从本案余题中推荐不同的一局，七题和回信仍可重读', () => {
        const { state, game, draw, target, targetText } = create();
        const { journeys } = game;
        journeys.open();
        const ids = new Set();
        const questions = new Set();
        let paired = 0;
        for (let id = 1; id <= CASE_COUNT; id++) {
            const seven = casePicks(id);
            const extra = extraRiddle(id);
            const page = riddleLocation(extra.id);
            expect(page.region * 4 + page.group + 1).toBe(id);
            expect(seven).not.toContain(extra.id);
            expect(extra.question.length).toBeLessThanOrEqual(12);
            expect(extra.question).toMatch(/？$/);
            questions.add(extra.question);
            ids.add(extra.id);
            if (alternateFate(extra.id)) paired++;
            for (const riddle of seven) state.book.solved[riddle] = 0;
            journeys.showCase(id);
            journeys.showPicks();
            const ui = state.ui.layout.archive;
            expect(draw()).toContain(extra.question);
            expect(target(ui.proceed)).toBe('letter:' + id);
            expect(targetText(extra.question)).toBe('pick:' + extra.id);
            expect(target(ui.alternative)).toBe(journeys.keyTarget('x'));
            expect(target(ui.pickRows[0])).toBe('pick:' + seven[0]);
            journeys.showLetter(id);
            expect(draw().some(row => row.includes('另有一问'))).toBe(true);
        }
        expect(ids.size).toBe(CASE_COUNT);
        expect(questions.size).toBe(CASE_COUNT);
        expect(paired).toBe(16);
        for (const id of [0, 1.5, CASE_COUNT + 1, null]) expect(extraRiddle(id)).toBeNull();
    });

    it('只在第七盏点亮后提供同案一局。首破只记原题，胜负都可回七局', () => {
        const { state, game, draw, target } = create();
        const { journeys } = game;
        game.turnSystem = new TurnSystem(state);
        const seven = casePicks(4);
        const { id, question } = extraRiddle(4);
        journeys.open();
        for (const riddle of seven.slice(0, 6)) state.book.solved[riddle] = 100;
        journeys.showCase(4);
        journeys.showPicks();
        expect(draw()).not.toContain(question);
        expect(journeys.keyTarget('x')).toBeNull();
        journeys.playPick(id);
        expect(state.riddle).toBeNull();
        state.book.solved[seven[6]] = 0;
        journeys.showPicks();
        journeys.playPick(extraRiddle(5).id);
        expect(state.riddle).toBeNull();
        journeys.playPick(id);
        expect(state.riddle.id).toBe(id);
        state.phase = 'riddle_lost';
        expect(target(state.ui.layout.endGame.menuBtn)).toBe('picks');
        expect(target(state.ui.layout.endGame.retryBtn)).toBe('riddle:' + id);
        const sound = vi.spyOn(game.audioManager, 'play');
        state.stats.activeMs = 7630;
        state.phase = 'riddle_win';
        journeys.riddleFinish(true);
        expect(sound).toHaveBeenCalledWith('level_clear');
        expect(state.book.solved[id]).toBe(7630);
        expect(state.archive.picks).toMatchObject({ done: 7, ids: seven, ms: 600, next: null });
        expect(target(state.ui.layout.endGame.menuBtn)).toBe('picks');
        expect(target(state.ui.layout.endGame.retryBtn)).toBe('letter:4');
        journeys.showPicks();
        expect(draw()).toContain('重玩第一局');
        expect(target(state.ui.layout.archive.alternative)).toBe('pick:' + seven[0]);
    });

    it('旧档和两途齐全的额外一局不再催促，只看过其一才可再试', () => {
        const { game, state, draw } = create();
        game.journeys.open();
        const { id } = extraRiddle(1);
        for (const r of [...casePicks(1), id]) state.book.solved[r] = 0;
        game.journeys.showCase(1);
        game.journeys.showPicks();
        expect(draw()).toContain('重玩第一局');
        for (const bits of [1, 2]) {
            state.book.readings = { [id]: bits };
            expect(draw().some(s => s.includes('另试一途'))).toBe(true);
            expect(game.journeys.keyTarget('X')).toBe('pick:' + id);
        }
        state.book.readings[id] = 3;
        expect(draw()).toContain('重玩第一局');
    });
});
