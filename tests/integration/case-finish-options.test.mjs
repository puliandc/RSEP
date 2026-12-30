// @vitest-environment node
import { describe, expect, it } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { CASE_COUNT, bookSummary, emptyBook } from '../../js/CaseBook.js';
import { casePicks } from '../../js/levels/CasePicks.js';
import { targetAt } from '../../js/Interaction.js';
import { drawArchive } from '../../js/render/Archive.js';
import { drawEndGameModal } from '../../js/render/Results.js';

function fixture(book = emptyBook()) {
    const state = new GameState();
    state.phase = 'title';
    state.player.class = 'swordMaster';
    state.book = book;
    const game = Object.assign(Object.create(Main.prototype), {
        gameState: state, turnSystem: {}, audioManager: { play() {} }
    });
    game.journeys.images.open = () => {};
    game.journeys.open();
    const lines = [];
    const ctx = new Proxy({
        fillText(text, x, y, width) {
            lines.push({ text, x, y, width, size: Number(this.font.match(/(\d+)px/)[1]) });
        }
    }, { get: (obj, key) => obj[key] ?? (() => {}) });
    function draw() {
        lines.length = 0;
        if (state.phase === 'victory') drawEndGameModal({ ctx, state }, state.ui.layout.endGame, true);
        else drawArchive({ ctx, state }, state.ui.layout.archive);
        return lines.map(line => line.text);
    }
    const target = rect => targetAt(state, rect.x + rect.w / 2, rect.y + rect.h / 2);
    return { state, game, draw, lines, target };
}

describe('结案页直达本案七局', () => {
    it.each([[1, 0], [13, 3], [CASE_COUNT, 7]])('第 %i 案已破 %i 局，原委托与下案各有独立入口', (id, done) => {
        const book = emptyBook();
        const ids = casePicks(id);
        book.cases[id] = { best: 53, read: 3, classes: ['swordMaster'] };
        for (const n of ids.slice(0, done)) book.solved[n] = 0;
        const { state, game, draw, target, lines } = fixture(book);
        game.journeys.showCase(id);
        state.phase = 'victory';
        const before = JSON.stringify(book);
        const { retryBtn, menuBtn, recoverBtn, lowerReviveBtn } = state.ui.layout.endGame;
        const text = '本案七局 ' + done + '/7';
        expect(draw()).toEqual(expect.arrayContaining([text, done === 7 ? '重读守灯余话' : '接下守灯委托']));
        expect(target(retryBtn)).toBe(id < CASE_COUNT ? 'case:' + (id + 1) : 'retry');
        expect(target(menuBtn)).toBe('shelf');
        expect(target(recoverBtn)).toBe('letter:' + id);
        expect(target(lowerReviveBtn)).toBe('picks');
        const button = lines.find(line => line.text === text);
        expect(targetAt(state, button.x, button.y)).toBe('picks');
        for (const line of lines.filter(item => item.y >= lowerReviveBtn.y)) {
            expect(line.size * line.text.length).toBeLessThanOrEqual(line.width);
            expect(line.y + line.size / 2).toBeLessThan(lowerReviveBtn.y + lowerReviveBtn.h);
        }
        expect(lowerReviveBtn.y).toBeGreaterThan(recoverBtn.y + recoverBtn.h);
        expect(lowerReviveBtn.y + lowerReviveBtn.h).toBeLessThan(1334 * 0.95);
        expect(targetAt(state, 375, lowerReviveBtn.y - 5)).toBeNull();
        expect(game.journeys.keyTarget('P')).toBe('picks');
        expect(game.journeys.keyTarget('l')).toBe('letter:' + id);
        game.journeys.handle('picks');
        expect(state.phase).toBe('story');
        expect(state.archive.picks).toMatchObject({ caseId: id, ids, done, next: ids[done] ?? null });
        expect(JSON.stringify(book)).toBe(before);
    });

    it('主卷通关、案内战败均不会跳去七局，也不抢原复活位置', () => {
        const { state, game, draw, target } = fixture();
        game.journeys.close();
        state.phase = 'victory';
        expect(draw().join('')).not.toContain('本案七局');
        expect(target(state.ui.layout.endGame.recoverBtn)).toBe('archive');
        expect(target(state.ui.layout.endGame.lowerReviveBtn)).toBeNull();
        game.journeys.handle('picks');
        expect(state.phase).toBe('victory');
        game.journeys.open();
        game.journeys.showCase(1);
        Object.assign(state, { phase: 'game_over', checkpoint: { upgraded: 'baseAttack', hp: 2 }, rewardVideoAvailable: true });
        expect(target(state.ui.layout.endGame.lowerReviveBtn)).toBe('revive');
        expect(game.journeys.keyTarget('p')).toBeNull();
        game.journeys.handle('picks');
        expect(state.phase).toBe('game_over');
    });
});

describe('首通操作时长的计时覆盖', () => {
    it('无计时旧档只算完成。主卷多次通关也只加一次首通', () => {
        const book = emptyBook();
        book.cases = { 1: { best: 45 }, 2: { best: 70, ms: 60000 }, 3: { read: 1 } };
        book.solved = { 1: 0, 2: 10000, 385: 0 };
        const { state, draw } = fixture(book);
        expect(bookSummary(book)).toMatchObject({ casesTimed: 1, riddlesTimed: 1, trialsTimed: 0, ms: 70000 });
        state.archive.overview = true;
        expect(draw().join('')).toContain('有计时 2/5 项');
        state.bestRecord = { victories: 9 };
        expect(draw().join('')).toContain('有计时 2/6 项');
        expect(draw().join('')).toContain('主卷 未计时');
        state.bestRecord.firstMs = 55000;
        expect(draw().join('')).toContain('首通操作约 2分 · 有计时 3/6 项');
        state.recordReadError = 'changed';
        expect(draw().join('')).toContain('有计时 2/5 项');
        expect(draw().join('')).toContain('主卷 待重读');
    });

    it('未通关不显示零时长或零分母，已完成但没计时可辨认', () => {
        const { state, draw } = fixture();
        state.archive.overview = true;
        expect(draw().join('')).toContain('尚无首通');
        expect(draw().join('')).not.toMatch(/0\/0|首通操作约 0/);
        state.book.solved[1] = 0;
        state.archive.summary = bookSummary(state.book);
        expect(draw().join('')).toContain('有计时 0/1 项');
        state.archive.overview = false;
        state.archive.mode = 'riddles';
        expect(draw().join('')).toContain('首通未计时');
    });

    it('全通只记一卷、48 案、768 题。七局、双途和多门派都不重复，五行说明避开选卷区', () => {
        const book = emptyBook();
        for (let id = 1; id <= CASE_COUNT; id++) book.cases[id] = { best: 45, ms: 900000 };
        for (let id = 1; id <= 768; id++) book.solved[id] = 30000;
        book.readings = { 386: 3 };
        const { state, draw, lines } = fixture(book);
        state.archive.overview = true;
        state.bestRecord = { victories: 4, firstMs: 3600000 };
        expect(draw()).toContain('首通操作约 19时24分 · 有计时 817/817 项');
        const last = state.ui.layout.archive.regions.at(-1);
        let bottom = last.y + last.h;
        const footer = lines.filter(line => line.y > bottom);
        expect(footer).toHaveLength(5);
        for (const line of footer) {
            expect(line.y - line.size / 2).toBeGreaterThan(bottom);
            bottom = line.y + line.size / 2;
            expect(bottom).toBeLessThan(1334);
        }
    });
});
