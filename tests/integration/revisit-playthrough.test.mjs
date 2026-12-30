// @vitest-environment node
import assert from 'node:assert/strict';
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { CASE_COUNT, emptyBook, loadBook } from '../../js/CaseBook.js';
import { GameState } from '../../js/GameState.js';
import { captureFloor } from '../../js/FloorCheckpoint.js';
import { revisitDice } from '../../js/levels/RevisitDice.js';
import { revisitRoutes } from '../../scripts/check-revisits.mjs';

const bookKey = 'rsep:v1:rsep_case_book_v1';
const floorKey = 'rsep:v1:rsep_floor_v1';
const slots = ['footwork', 'subjugation', 'goldenBell'];
const floors = [5, 9, 11];

// 保留主循环、移动动画完成回调、正式战斗与微信本机存档逻辑。不绘图、不发起资源请求。
vi.mock('../../js/render/Renderer.js', () => ({ Renderer: class { render() {} } }));

function openBook() {
    vi.useFakeTimers();
    const old = new GameState();
    Object.assign(old.player, { class: 'geomancer', hp: 3, baseSpeed: 2, baseAttack: 1, baseDefense: 1, baseRange: 2 });
    const home = { ...captureFloor(old, 3), reviveUsed: true };
    const book = emptyBook();
    for (let id = 1; id <= CASE_COUNT; id++) {
        book.cases[id] = { read: 3, best: 50 + id, classes: ['geomancer'], ms: 123456 + id };
    }
    // 已结案后另开的同案进度也应保留，补证不消费这次重投或替换角色。
    book.cases[1].floor = { ...captureFloor(old, 7), rerollUsed: true };
    book.solved = { 2: 4500, 768: 9000 };
    const values = new Map([[bookKey, JSON.stringify(book)], [floorKey, JSON.stringify(home)]]);
    vi.stubGlobal('wx', {
        createCanvas: () => ({ requestAnimationFrame() {} }),
        getStorageSync: key => values.get(key),
        setStorageSync: vi.fn((key, raw) => values.set(key, raw)),
        removeStorageSync: vi.fn(key => values.delete(key)),
        createRewardedVideoAd: vi.fn()
    });
    vi.spyOn(Main.prototype, 'loadUiImage').mockResolvedValue();
    vi.spyOn(Main.prototype, 'prepareImages').mockImplementation(() => {});
    const game = new Main({ rewardedVideoAdUnitId: 'mock' });
    game.journeys.images.open = () => {};
    game.journeys.open();
    return { game, state: game.gameState, book, home };
}

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function tick(game) {
    vi.advanceTimersByTime(1000);
    game.loop();
}

function enter(game, id, floor) {
    const state = game.gameState;
    const index = floors.indexOf(floor);
    game.journeys.showCase(id);
    game.journeys.handle('clues');
    assert.ok(state.phase === 'story' && state.archive.clues && !state.archive.after);
    game.journeys.handle('revisit', String(index));
    assert.equal(state.phase, 'rolling', id + '/' + floor + ' 补证入口');
    assert.equal(state.revisit.index, index);
    assert.equal(state.caseId, id);
    assert.equal(state.levelIndex, floor);
    assert.equal(state.evidence.index, index);
    assert.equal(state.evidence.taken, false);
    expect(state.player).toMatchObject({
        class: 'swordMaster', hp: 6, maxHp: 6, baseSpeed: 1, baseAttack: 2, baseDefense: 2, baseRange: 2
    });
}

it('已结案的补证入口直接开局，有本机视频能力仍不能重投或动用门派技能', async () => {
    const { game, state } = openBook();
    enter(game, 1, 5);
    tick(game);
    expect(state.phase).toBe('energy');
    expect(state.rewardVideoAvailable).toBe(true);
    expect(state.canReroll).toBe(false);
    await game.watchRewardVideo({ kind: 'reroll' });
    expect(game.turnSystem.applyVideoReward('reroll')).toBe(false);
    expect(wx.createRewardedVideoAd).not.toHaveBeenCalled();
    expect(game.turnSystem.classSystem.isSkillAvailable()).toBe(false);
    expect(game.turnSystem.useActiveSkill()).toBe(false);
    expect(state.swordMasterArmed).toBe(false);
    expect(state.energyDice.map(d => d.value)).toEqual(revisitDice(1, 5, 1));
});

it('只从已结案的线索页进入缺失旁证，揭页途中也不能插入补证', () => {
    const { game, state } = openBook();
    const { journeys } = game;
    function blocked() {
        journeys.handle('revisit', '0');
        expect(state.phase).toBe('story');
        expect(state.revisit).toBeNull();
    }
    journeys.showCase(1);
    blocked();
    journeys.handle('clues');
    state.archive.after = 'between_levels';
    blocked();
    state.book.cases[2] = { read: 3 };
    journeys.showCase(2);
    journeys.handle('clues');
    blocked();
    state.book.cases[3].evidence = 1;
    journeys.showCase(3);
    journeys.handle('clues');
    blocked();
    expect(wx.setStorageSync).not.toHaveBeenCalled();
});

function begin(game, row, turn, label) {
    const { gameState: state, turnSystem: rules } = game;
    tick(game);
    assert.equal(state.phase, 'energy', label);
    assert.equal(state.stats.turnsTaken, turn, label);
    assert.deepEqual(state.energyDice.map(d => d.value), revisitDice(state.caseId, state.levelIndex, turn), label);
    assert.equal(state.canReroll, false, label);
    for (const [i, slot] of slots.entries()) {
        const die = state.energyDice.find(d => !d.assignedTo && d.value === +row[i]);
        assert.ok(die && rules.assignDieToSlot(die.id, slot), label);
    }
    game.beginAction();
    assert.equal(state.phase, 'adventurer', label);
    assert.equal(rules.classSystem.isSkillAvailable(), false, label);
}

function move(game, key, label) {
    const { player } = game.gameState;
    const index = parseInt(key, 36);
    if (player.y * 6 + player.x === index) return;
    assert.ok(game.tryMoveTo(index % 6, Math.floor(index / 6)), label + ' 移动 ' + key);
    tick(game);
    assert.equal(player.isMoving, false, label);
    assert.equal(player.y * 6 + player.x, index, label);
}

function settle(game, label) {
    const state = game.gameState;
    tick(game);
    const hp = state.player.hp - state.threatPreview.predictedDamage;
    game.endTurn();
    // 每次移动完成，才会开始下一只妖物的移动，直到本轮妖袭结算。
    for (let i = 0; i < state.monsters.length && state.phase === 'monster_move'; i++) tick(game);
    assert.equal(state.phase, 'rolling', label);
    assert.equal(state.player.hp, hp, label);
}

function play(game, { id, floor, code, found, hp }) {
    const state = game.gameState;
    const turns = code.split('.');
    const previous = wx.getStorageSync(bookKey);
    const bit = 1 << state.revisit.index;
    for (const [i, row] of turns.entries()) {
        const label = [id, floor, i + 1].join('/');
        begin(game, row, i + 1, label);
        for (let j = 3; j < row.length - 1; j += 2) {
            move(game, row[j], label);
            const target = 'm' + ('ABCD'.indexOf(row[j + 1]) + 1);
            const monster = state.monsters.find(m => m.id === target && m.hp > 0);
            assert.ok(monster, label + ' 目标 ' + target);
            const before = monster.hp;
            const final = i === turns.length - 1 && j === row.length - 3;
            if (final) assert.equal(state.evidence.taken, true, label + ' 最后一剑前已取证');
            assert.ok(!state.revisit.wonAt && !(state.book.cases[id].evidence & bit), label + ' 提前入册');
            assert.equal(wx.getStorageSync(bookKey), previous, label + ' 提前保存');
            game.handleTileClick(monster.x, monster.y);
            assert.equal(monster.hp, before - 1, label + ' 出剑 ' + target);
        }
        // 最后一击直接清场，不走凭据中的末轮收剑占位格。
        if (i === turns.length - 1) break;
        move(game, row.at(-1), label);
        assert.equal(state.evidence.taken, i + 1 >= found, label + ' 取证时点');
        assert.ok(state.monsters.some(m => m.hp > 0), label);
        settle(game, label);
    }
    const label = id + '/' + floor;
    assert.ok(state.monsters.every(m => !m.hp), label);
    assert.equal(state.player.hp, hp, label);
    assert.equal(state.stats.skillsUsed, 0, label);
    assert.equal(state.revisit.wonAt, Date.now(), label);
    assert.equal(state.canTravel, false, label);
    assert.equal(state.nextLevel, null, label);
}

it('144 层按参考走法经过证格，最后一击落盘，返回原案线索并保留旧档', () => {
    const { game, state, book, home } = openBook();
    const routes = revisitRoutes();
    const seen = new Set();
    for (const route of routes) {
        const { id, floor } = route;
        const label = id + '/' + floor;
        enter(game, id, floor);
        play(game, route);
        const entry = book.cases[id];
        const index = floors.indexOf(floor);
        entry.evidence = (entry.evidence || 0) | (1 << index);
        assert.deepEqual(state.book.cases[id], entry, label);
        assert.deepEqual(loadBook(6).cases[id], entry, label + ' 尚未返回线索时的冷读');
        game.journeys.finishRevisit();
        assert.equal(state.phase, 'story', label);
        assert.equal(state.caseId, id, label);
        assert.ok(state.archive.clues && !state.archive.after, label);
        assert.equal(state.archive.found, index, label);
        assert.equal(state.revisit, null, label);
        assert.deepEqual(state.checkpoint, entry.floor || null, label);
        seen.add(label);
    }
    expect(seen.size).toBe(144);
    const saved = loadBook(6);
    expect(saved.cases).toEqual(book.cases);
    expect(saved.solved).toEqual(book.solved);
    game.journeys.shelf();
    expect(state.archive.summary.evidence).toBe(144);
    game.journeys.close();
    expect(state.checkpoint).toEqual(home);
    expect(wx.createRewardedVideoAd).not.toHaveBeenCalled();
    expect(new Set(wx.setStorageSync.mock.calls.map(([key]) => key))).toEqual(new Set([bookKey]));
    expect(wx.removeStorageSync).not.toHaveBeenCalled();
}, 20000);
