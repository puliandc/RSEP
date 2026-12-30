// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { schoolLayout, openSchoolBook } from '../../js/SchoolBook.js';
import { schoolPairs } from '../../js/levels/SchoolPairs.js';
import { drawPracticeEnd } from '../../js/render/PracticeOverlay.js';
import { shortcutRows } from '../../js/web/Shortcuts.js';
import { GameConfig } from '../../js/GameConfig.js';
import { captureFloor } from '../../js/FloorCheckpoint.js';

class SchoolGame extends Main {
    loop() {}
    loadUiImage() {}
    loadSprites() {}
    loadTiles() {}
    loadHorizon() {}
    loadDiceTray() {}
}

const key = 'rsep:v1:rsep_pairs_v1';

function gameBook(saved = {}) {
    const lines = [];
    const ctx = new Proxy({
        fillText: (text, x, y) => lines.push({ text, x, y }),
        createLinearGradient: () => ({ addColorStop() {} })
    }, { get: (o, k) => o[k] ?? (() => {}) });
    const writes = [];
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ctx }),
        getStorageSync: name => saved[name] ?? '',
        setStorageSync(name, str) {
            writes.push(name);
            saved[name] = str;
        }
    });
    const game = new SchoolGame();
    const state = game.gameState;
    game.journeys.images.open = vi.fn();
    const tap = ({ x, y, w, h }) => game.onPointerDown(x + w / 2, y + h / 2);
    const press = key => game.handleKeyDown({ key, preventDefault() {} });
    const words = () => {
        lines.length = 0;
        if (state.school) drawPracticeEnd(game.renderer);
        else game.renderer.render();
        expect(lines.every(s => typeof s.text === 'string' && Number.isInteger(s.x) && Number.isInteger(s.y))).toBe(true);
        return lines.map(s => s.text);
    };
    const finish = won => {
        game.turnSystem.finishSchool(won);
        state.school.finishedAt -= GameConfig.UI.TRAINING_RESULT_MS;
    };
    return { game, state, tap, press, writes, words, finish, lines };
}

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it('逐页看两册 24 局、两派角色与独立卡面，首次不显破局应答，书页吞掉底下的继续和静音键', () => {
    const { game, state, press, tap, writes, words } = gameBook();
    expect(shortcutRows(state)).toContainEqual(['p', '同局异解']);
    tap(state.ui.layout.titleScreen.schoolBtn);
    expect(state.ui.dialog.page).toBe(1);
    const muted = state.audioMuted;
    press('m');
    expect(state.audioMuted).toBe(muted);
    press('Enter');
    for (const pair of schoolPairs) {
        const { dialog } = state.ui;
        expect(dialog.page).toBe(pair.id);
        expect(dialog.classes).toEqual(Object.keys(pair.routes));
        const text = words();
        expect(text).toEqual(expect.arrayContaining([pair.question, '入局  ›']));
        for (const route of Object.values(pair.routes)) expect(text).not.toContain(route.voice);
        tap(schoolLayout.next);
    }
    expect(state.ui.dialog.page).toBe(24);
    press('n');
    expect(state.ui.dialog.page).toBe(1);
    game.onPointerDown(321, 374, true);
    game.onPointerUp(190, 390, false);
    expect(state.ui.dialog.page).toBe(2);
    press('Escape');
    expect(state.ui.dialog).toBeNull();
    expect(state.phase).toBe('title');
    press('p');
    expect(state.ui.dialog.page).toBe(2);
    expect(writes).toEqual([]);
});

it('两派相继破局，只写新记录。重试与换派不动主卷原档、广告次数或奖励快照', () => {
    const saved = {};
    const { game, state, tap, finish, writes, words, press } = gameBook(saved);
    Object.assign(state.player, { class: 'swordMaster', hp: 4, baseSpeed: 1, baseAttack: 2, baseDefense: 2, baseRange: 2 });
    state.checkpoint = captureFloor(state, 4);
    Object.assign(state.checkpoint, { reviveUsed: true, rerollUsed: true, rewardTurn: { sample: 1 } });
    state.checkpointSaved = false;
    const original = JSON.stringify(state.checkpoint);
    openSchoolBook(game, 1);
    tap(schoolLayout.roles[0]);
    expect(state.school).toMatchObject({ pairId: 1, classId: 'swordMaster', guide: false });
    expect(state.canRevive || state.canReroll).toBe(false);
    expect(game.turnSystem.autoAssignDice()).toBe(false);
    game.toggleSchoolGuide();
    game.startSchool();
    expect(state.school.guide).toBe(true);
    finish(false);
    expect(writes).toEqual([]);
    tap(state.ui.layout.practiceEnd.retryBtn);
    expect(state.school.guide).toBe(true);
    finish(true);
    expect(writes).toEqual([key]);
    expect(words()).toContain('换茅山道士破局');
    expect(shortcutRows(state)).toContainEqual(['Enter', '换茅山道士']);
    tap(state.ui.layout.practiceEnd.continueBtn);
    expect(state.school).toMatchObject({ pairId: 1, classId: 'maoshanDaoist', guide: false });
    finish(true);
    expect(writes).toEqual([key, key]);
    expect(JSON.parse(saved[key]).solved).toEqual({ 1: ['swordMaster', 'maoshanDaoist'] });
    press('Enter');
    expect(state.ui.dialog.page).toBe(1);
    expect(state.checkpointSaved).toBe(false);
    expect(JSON.stringify(state.checkpoint)).toBe(original);
    const notes = Object.values(schoolPairs[0].routes).map(r => r.voice);
    expect(words()).toEqual(expect.arrayContaining(notes));
    press('n');
    expect(state.ui.dialog.page).toBe(2);
    tap(schoolLayout.close);
    expect(state.phase).toBe('title');
    const other = gameBook(saved);
    other.press('p');
    expect(other.state.ui.dialog.page).toBe(2);
    other.press('Home');
    expect(other.words()).toEqual(expect.arrayContaining(notes));
});

it('存储失败后保留新成绩，回题册能主动重试，不显示虚假保存成功', () => {
    const saved = {};
    const { state, game, press, finish, tap, words } = gameBook(saved);
    const write = wx.setStorageSync;
    wx.setStorageSync = () => { throw new Error('storage full'); };
    press('p');
    press('2');
    game.turnSystem.finishSchool(true);
    expect(state.schoolSaveError).toBe(true);
    expect(words().join('')).toContain('未写入');
    const role = state.school.classId;
    finish(true);
    press('Escape');
    expect(words()).toContain('重试记录');
    wx.setStorageSync = write;
    tap(schoolLayout.retry);
    expect(state.schoolSaveError).toBe(false);
    expect(JSON.parse(saved[key]).solved[1]).toEqual([role]);
    expect(words()).not.toContain('重试记录');
});

it('下册入局后仍显示全册题号，不会与择派试招混淆', () => {
    const { game, press, lines } = gameBook();
    openSchoolBook(game, 24);
    press('2');
    game.renderer.render();
    expect(lines.map(l => l.text)).toContain('第 24 局 · 收信人');
});

it('末剑后短点不直接换派，Esc 离开会回到同一题，原四试招仍回择派', () => {
    const { game, state, press, tap } = gameBook();
    openSchoolBook(game, 7);
    press('1');
    const trial = state.school;
    game.turnSystem.finishSchool(true);
    tap(state.ui.layout.practiceEnd.continueBtn);
    press('Enter');
    expect(state.school).toBe(trial);
    trial.finishedAt -= GameConfig.UI.TRAINING_RESULT_MS;
    press('Escape');
    expect(state.ui.dialog.page).toBe(7);
    press('Escape');
    press('n');
    press('t');
    expect(state.school.pairId).toBeUndefined();
    expect(state.school.guide).toBe(true);
    game.exitSchool();
    expect(state.phase).toBe('class_selection');
});

it('同一题破两式才能掀画角，未全破不透出落款，回题册后仍是原题', () => {
    const solved = { 1: ['swordMaster'], 2: Object.keys(schoolPairs[1].routes) };
    const { state, game, press, words, tap, writes } = gameBook({ [key]: JSON.stringify({ version: 1, solved }) });
    openSchoolBook(game, 1);
    press('Enter');
    tap(schoolLayout.retry);
    expect(state.ui.dialog.reader).toBeFalsy();
    press('ArrowRight');
    expect(words()).toContain('画角有声');
    tap(schoolLayout.retry);
    expect(state.ui.dialog.reader).toBe(1);
    const { underleaf } = schoolPairs[1];
    expect(words()).toContain(underleaf[0]);
    expect(words()).not.toContain(underleaf[1]);
    press('2');
    press('n');
    press('ArrowRight');
    expect(state.school).toBeNull();
    expect(state.ui.dialog.page).toBe(2);
    tap(schoolLayout.picture);
    expect(words()).toContain(underleaf[1]);
    expect(words()).not.toContain('读十二局落款');
    press('Enter');
    expect(state.ui.dialog.reader).toBeFalsy();
    expect(state.ui.dialog.page).toBe(2);
    expect(writes).not.toContain(key);
});

it('选局目录一次看清两册，返回原页。点选门派不会穿过目录', () => {
    const { game, state, press, tap, words, writes } = gameBook();
    openSchoolBook(game, 12);
    expect(words()).toContain('翻下册');
    tap(schoolLayout.index);
    expect(state.ui.dialog.directory).toBe(true);
    const catalog = words();
    expect(catalog).toEqual(expect.arrayContaining(['纸背来客', '纸船来信', '找未破']));
    for (const pair of schoolPairs) {
        const { x, y, w, h } = schoolLayout.pages[pair.id - 1];
        expect(game.getTouchTarget(x + w / 2, y + h / 2)).toBe('schoolBook:' + pair.id);
        expect(catalog).toContain(pair.name);
        expect(h * 568 / 1334).toBeGreaterThanOrEqual(41);
        expect(x + w).toBeLessThanOrEqual(710);
    }
    press('1');
    expect(state.school).toBeNull();
    press('Escape');
    expect(state.ui.dialog.page).toBe(12);
    press('d');
    tap(schoolLayout.pages[12]);
    expect(state.ui.dialog.page).toBe(13);
    expect(words()).toContain('回上册');
    press('d');
    press('End');
    press('Enter');
    expect(state.ui.dialog.page).toBe(24);
    expect(state.school).toBeNull();
    expect(writes).toEqual([]);
});

it.each([0, 1])('只集齐第 %i 册也能读本册落款，两册各算 24 式，旧档不被重写', which => {
    const pairs = schoolPairs.slice(which * 12, (which + 1) * 12);
    const solved = Object.fromEntries(pairs.map(p => [p.id, Object.keys(p.routes)]));
    const { game, state, press, tap, words, writes } = gameBook({ [key]: JSON.stringify({ version: 1, solved }) });
    expect(pairs).toHaveLength(12);
    press('p');
    expect(state.ui.dialog.page).toBe(which === 0 ? 13 : 1);
    for (const pair of pairs) {
        openSchoolBook(game, pair.id);
        expect(shortcutRows(state)).toContainEqual(['Enter', '画角有声']);
        press('Enter');
        expect(words()).toContain('掀开画角');
        tap(schoolLayout.read);
        expect(words()).toContain(pair.underleaf[1]);
        expect(words()).toContain(which ? '读纸船落款' : '读十二局落款');
        press('Enter');
        expect(words()).toContain(which ? '最底下，还摁着一片金鳞。' : '「别吹，纸背还有人看呢。」');
        press('Escape');
        expect(state.ui.dialog.page).toBe(pair.id);
    }
    expect(writes).not.toContain(key);
});
