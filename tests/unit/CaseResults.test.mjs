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

describe('异闻古祠', () => {
    it('只在茅山道士将升满射程时预告本局符箓停用，不挤掉目标和回春提醒', () => {
        const view = makeView(null);
        const { state, lines } = view;
        state.levelIndex = 3;
        state.ui.shrineChoice = 'upg_range';
        state.player.hp = 4;
        for (const [role, range] of [['maoshanDaoist', 3], ['maoshanDaoist', 4], ['maoshanDaoist', 5], ['swordMaster', 4]]) {
            state.player.class = role;
            state.player.baseRange = range;
            lines.length = 0;
            drawBetweenLevelsModal(view, shrine);
            const warnings = lines.filter(line => line.text.includes('符箓'));
            expect(warnings).toHaveLength(role === 'maoshanDaoist' && range === 4 ? 1 : 0);
            if (warnings.length) {
                const [warning] = warnings;
                expect(warning.text).toBe('升满后本局符箓停用');
                expect(warning.text.length * warning.size).toBeLessThanOrEqual(warning.width);
                expect(view.words().join('')).toMatch(/起点可多瞄准神龙，需降伏5.*战败可改选回春/);
            }
            if (range === 5) {
                expect(view.words()).toContain('最远相距 5 格');
                expect(view.words().filter(text => text.includes('射程已满'))).toHaveLength(1);
                expect(view.words().join('')).not.toMatch(/射程\s*5 → 6|隔6格/);
            }
        }
    });

    it('按全队最高防计算当前及强化后的降伏门槛', () => {
        const view = makeView();
        view.state.nextLevel = getCaseBoard(1, 2);
        view.state.ui.shrineChoice = 'upg_attack';
        drawBetweenLevelsModal(view, shrine);
        expect(view.words()).toEqual(expect.arrayContaining(['灯魅、巨型蝎子', '最高防4 · 现需3点骰', '降伏配 2 可破防']));
        view.state.player.baseAttack = 4;
        drawBetweenLevelsModal(view, shrine);
        expect(view.words()).toContain('最高防4 · 基础可破防');
    });

    it('48 案每次过层只报实际怪种、数量和首领，标题与门槛的宽度不相交', () => {
        for (let id = 1; id <= CASE_COUNT; id++) {
            const view = makeView(id);
            for (let floor = 2; floor <= 12; floor++) {
                const next = getCaseBoard(id, floor);
                view.state.levelIndex = floor - 1;
                view.state.nextLevel = next;
                view.lines.length = 0;
                drawBetweenLevelsModal(view, shrine);
                const [title, threshold] = view.lines.filter(line => line.y === shrine.panel.y + 294);
                assert.ok(title.text.includes(next.name) && title.x + title.width < threshold.x - threshold.width);
                assert.ok(threshold.text.includes('最高防' + Math.max(...next.monsters.map(m => m.defense))));
                const group = view.lines.find(line => line.y === shrine.panel.y + 339);
                assert.ok(group.size >= 26 && group.text.length * group.size <= group.width);
                assert.equal(group.text.includes('首领'), next.isBoss);
                const names = next.monsters.map(m => m.name);
                for (const name of new Set(names)) {
                    const count = names.filter(n => n === name).length;
                    assert.ok(group.text.includes(count > 1 ? name + '×' + count : name));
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
