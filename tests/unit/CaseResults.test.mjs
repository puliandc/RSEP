// @vitest-environment node
import assert from 'node:assert/strict';
import { describe, it, expect } from 'vitest';
import { CASE_COUNT, caseStory, emptyBook } from '../../js/CaseBook.js';
import { ClassData } from '../../js/ClassSystem.js';
import { shrineLayout } from '../../js/Shrine.js';
import { GameState } from '../../js/GameState.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { drawClassSelectionScreen } from '../../js/render/ClassSelection.js';
import { drawBetweenLevelsModal, drawEndGameModal } from '../../js/render/Results.js';

const rect = (x, y, w, h) => ({ x, y, w, h });
const selection = {
    title: rect(0, 36, 750, 60), backBtn: rect(44, 26, 128, 86), helpBtn: rect(590, 26, 116, 86),
    showcase: rect(44, 134, 662, 794), showcaseStage: rect(390, 238, 288, 186),
    icons: Object.fromEntries(Object.keys(ClassData).map((key, i) => [key, rect(44 + 169 * i, 950, 154, 122)])),
    confirmBtn: rect(115, 1114, 520, 98)
};
const shrine = shrineLayout();
const endGame = {
    panel: rect(45, 198, 660, 820), retryBtn: rect(65, 862, 300, 104), menuBtn: rect(385, 862, 300, 104),
    recoverBtn: rect(65, 990, 620, 96), reviveBtn: rect(65, 990, 620, 96), lowerReviveBtn: rect(65, 1104, 620, 96)
};

function makeView(caseId = 1) {
    const state = new GameState();
    state.player.class = 'swordMaster';
    state.player.baseAttack = 1;
    state.player.baseDefense = 1;
    state.caseId = caseId;
    state.book = emptyBook();
    state.bestRecord = { clearedClasses: ['swordMaster'], fastestTurns: 12, victories: 3 };
    state.ui.layout = { endGame };
    const lines = [];
    const ctx = {
        save() {}, restore() {}, beginPath() {}, closePath() {}, fill() {}, stroke() {},
        fillRect() {}, strokeRect() {}, moveTo() {}, lineTo() {},
        fillText(text, x, y, width) {
            assert.ok(Number.isInteger(x) && Number.isInteger(y));
            lines.push({ text, x, y, width, size: Number(this.font.match(/(\d+)px/)[1]) });
        }
    };
    return { state, ctx, lines, drawShowcaseAnimation() {}, words: () => lines.map(line => line.text) };
}

describe('入案择派', () => {
    it('各案标题和首关提示使用本案数据，通关印独立于主卷', () => {
        for (let id = 1; id <= CASE_COUNT; id++) {
            const view = makeView(id);
            drawClassSelectionScreen(view, selection);
            const name = view.lines.find(t => t.text === caseStory(id).title);
            assert.ok(name && name.size * name.text.length <= name.width);
            assert.ok(view.words().includes('回本案'));
            assert.ok(view.words().includes('首关 · ' + getCaseBoard(id, 1).subtitle));
            assert.ok(!view.words().includes('通'));
        }
        const view = makeView();
        view.state.book.cases[1] = { classes: ['swordMaster'] };
        drawClassSelectionScreen(view, selection);
        expect(view.words()).toEqual(expect.arrayContaining(['通', '以御剑师入案']));
    });
});

describe('画境古祠', () => {
    it('主卷只报一次层名，默认展开敌情，改选和收起时都不重复攻略或战败承诺', () => {
        const view = makeView(null);
        const { state, lines } = view;
        state.phase = 'between_levels';
        state.checkpoint = { atShrine: true };
        Object.assign(state.player, { baseSpeed: 1, hp: 3, baseRange: 2 });
        drawBetweenLevelsModal(view, shrine);
        expect(view.words()).toEqual(expect.arrayContaining([
            '稍后再选', '道行 3 / 6', '第二层 · 枯骨林', '轻功', '降伏', '护体', '射程', '2 → 3',
            '回春', '道行 3 → 6', '下层敌情', '收起', '飞头蛮兵 × 2', '血 3  攻 5  防 3  射程 4', '请先选择'
        ]));
        expect(view.words().filter(s => s === '1 → 2')).toHaveLength(3);
        for (const [choice, effect] of [['upg_defense', '护体 +1'], ['heal', '回满道行']]) {
            state.ui.shrineChoice = choice;
            state.ui.shrineEnemyHidden = true;
            lines.length = 0;
            drawBetweenLevelsModal(view, shrine);
            expect(view.words()).toContain(`${effect} · 确认出发`);
            expect(view.words()).toContain('展开');
            expect(view.words().filter(s => s.includes('枯骨林'))).toEqual(['第二层 · 枯骨林']);
            expect(view.words().join('')).not.toMatch(/飞头蛮兵|战败|改选回春|破防|隔墙|返回古祠|入第/);
        }
    });

    it('茅山升满射程时保留停用提示和存档警告，满值时不再展示虚假的强化结果', () => {
        const view = makeView(null);
        const { state, lines } = view;
        state.levelIndex = 3;
        state.ui.shrineChoice = 'upg_range';
        state.checkpointSaved = false;
        for (const [role, range] of [['maoshanDaoist', 3], ['maoshanDaoist', 4], ['maoshanDaoist', 5], ['swordMaster', 4]]) {
            state.player.class = role;
            state.player.baseRange = range;
            lines.length = 0;
            drawBetweenLevelsModal(view, shrine);
            const warnings = lines.filter(line => line.text.includes('符箓'));
            expect(warnings).toHaveLength(role === 'maoshanDaoist' && range === 4 ? 1 : 0);
            const save = lines.find(line => line.text === '进度尚未保存，请勿关闭游戏');
            expect(save.y + save.size / 2).toBeLessThan(shrine.confirm.y);
            if (warnings.length) {
                const [warning] = warnings;
                expect(warning.text).toBe('升满后本局符箓停用');
                expect(warning.y + warning.size).toBeLessThan(save.y);
            }
            if (range === 5) {
                expect(view.words()).toEqual(expect.arrayContaining(['5 · 已满', '道行已满', '请先选择']));
                expect(view.words().join('')).not.toMatch(/5 → 6|射程 \+1/);
            }
        }
        state.debug = true;
        lines.length = 0;
        drawBetweenLevelsModal(view, shrine);
        expect(view.words().join('')).not.toMatch(/尚未保存/);
    });

    it('48 案每次过层展示真实怪种、数量与首领，混编按各属性报最高值', () => {
        for (let id = 1; id <= CASE_COUNT; id++) {
            const view = makeView(id);
            for (let floor = 2; floor <= 12; floor++) {
                const next = getCaseBoard(id, floor);
                view.state.levelIndex = floor - 1;
                view.state.nextLevel = next;
                view.lines.length = 0;
                drawBetweenLevelsModal(view, shrine);
                const title = view.lines.find(line => line.text.includes(next.name));
                assert.ok(title.y < shrine.upgradeOptions.speed.y && title.text.length * title.size <= title.width);
                const [group, stats] = view.lines.filter(line => line.y > shrine.enemy.y + shrine.enemy.h);
                assert.ok(group.size >= 26 && group.text.length * group.size <= group.width);
                assert.equal(group.text.includes('首领'), next.isBoss);
                const names = next.monsters.map(m => m.name);
                for (const name of new Set(names)) {
                    const count = names.filter(n => n === name).length;
                    assert.ok(group.text.replaceAll(' ', '').includes(count > 1 ? name + '×' + count : name));
                }
                if (new Set(names).size > 1) {
                    assert.ok(stats.text.includes('最高攻 ' + Math.max(...next.monsters.map(m => m.attack))));
                    assert.ok(stats.text.includes('最高防 ' + Math.max(...next.monsters.map(m => m.defense))));
                    assert.ok(stats.text.includes('最远射程 ' + Math.max(...next.monsters.map(m => m.range))));
                }
            }
        }
    });
});

describe('结案和败北', () => {
    it('案内记录只取当前案，下一案显示真实案名，末案可再战', () => {
        for (const id of [1, CASE_COUNT]) {
            const view = makeView(id);
            view.state.levelIndex = 12;
            view.state.book.cases[id] = { best: 34, classes: ['swordMaster', 'geomancer'], ms: 93100 };
            drawEndGameModal(view, endGame, true);
            expect(view.words()).toEqual(expect.arrayContaining([
                '此案已结', '本案最快 34 回合 · 通关门派 2 / 4', '首通操作用时约 1 分 33 秒',
                id === CASE_COUNT ? '再战本案' : '下一案', '回案册'
            ]));
            expect(view.words().includes('下一案')).toBe(id !== CASE_COUNT);
            expect(view.words().join('')).not.toMatch(/累计通关|另择门派|广告|undefined/);
            if (id < CASE_COUNT) expect(view.words()).toContain('《' + caseStory(id + 1).title + '》');
        }
    });

    it('案册保存失败时提示风险，调试局不误报保存失败', () => {
        const view = makeView();
        view.state.bookSaveError = true;
        drawEndGameModal(view, endGame, true);
        expect(view.words().join('')).toContain('案册保存失败');
        view.lines.length = 0;
        view.state.debug = true;
        drawEndGameModal(view, endGame, true);
        expect(view.words()).toContain('调试局不写入案册');
        expect(view.words().join('')).not.toContain('保存失败');
    });

    it('败北保留免费重试与回春，广告可用时下移，护体提示计入收剑时地印', () => {
        const view = makeView();
        Object.assign(view.state, {
            phase: 'game_over', checkpoint: { upgraded: 'attack', hp: 2 }, rewardVideoAvailable: true,
            lastHit: { hp: 1, attack: 7, defense: 4, damage: 1 }, sigilAtEnd: { guard: 1 }
        });
        drawEndGameModal(view, endGame);
        expect(view.words()).toEqual(expect.arrayContaining(['免费重试本层', '回案册', '改选回春 · 免费重试']));
        expect(view.words().join('')).toContain('护体达到 8 就能撑住');
        expect(view.lines.find(t => t.text === '看广告 · 原地复活').y).toBeGreaterThan(endGame.lowerReviveBtn.y);
        view.lines.length = 0;
        view.state.checkpoint.reviveUsed = true;
        drawEndGameModal(view, endGame);
        expect(view.words()).not.toContain('看广告 · 原地复活');
        expect(view.words()).toContain('免费重试本层');
    });

    it('主卷保留择派、单种敌群属性和原有战绩', () => {
        const view = makeView(null);
        drawClassSelectionScreen(view, selection);
        drawBetweenLevelsModal(view, shrine);
        drawEndGameModal(view, endGame, true);
        expect(view.words()).toEqual(expect.arrayContaining([
            '卷首', '通', '以御剑师入画', '飞头蛮兵 × 2', '血 3  攻 5  防 3  射程 4',
            '累计通关 3 次 · 最快 12 回合', '同门再战', '另择门派'
        ]));
        expect(view.words().join('')).not.toMatch(/案册|首关|下一案/);
    });
});
