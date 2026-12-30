// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { captureFloor } from '../../js/FloorCheckpoint.js';
import { resultTarget } from '../../js/Interaction.js';

const key = 'rsep:v1:rsep_case_book_v1';
const mainKey = 'rsep:v1:rsep_floor_v1';
let storage, failures, attempts;

class Offline extends Main {
    loop() {}
    loadUiImage() {}
}

beforeEach(() => {
    storage = new Map();
    attempts = 0;
    failures = 0;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: k => storage.get(k),
        setStorageSync(k, value) {
            if (k === key) {
                attempts++;
                if (failures > 0) {
                    failures--;
                    throw Error('busy');
                }
            }
            storage.set(k, value);
        }
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

function open() {
    const game = new Offline();
    game.journeys.images.open = () => {};
    game.journeys.images.letter = () => {};
    game.journeys.open();
    return game;
}

function solveLetter() {
    const game = open();
    const state = game.gameState;
    game.journeys.playRiddle(386);
    state.monsters[0].hp = 0;
    Object.assign(state.player, state.riddle.lamp);
    state.stats.activeMs = 21011;
    failures = 1;
    game.turnSystem.checkRiddleEnd();
    expect(state.phase).toBe('riddle_win');
    expect(state.bookSaveError).toBe(true);
    expect(resultTarget(state, true)).toBe('letter:1');
    attempts = 0;
    return game;
}

function finishCase(level) {
    const game = open();
    const state = game.gameState;
    game.journeys.showCase(1);
    game.verifyAndSelectClass('swordMaster');
    state.stats.turnsTaken = 55;
    game.enterFloor(captureFloor(state, level));
    state.rollEndTime = 0;
    game.turnSystem.update();
    for (const m of state.monsters) m.hp = 0;
    Object.assign(state.player, state.exit);
    if (level === 12) failures = 1;
    expect(game._checkExitTileArrival()).toBe(true);
    if (level === 12) game.journeys.proceed();
    attempts = 0;
    return game;
}

it.each(['读信', '另试一途', '下一题'])('首破失败后直接%s，立刻冷启仍能读到首破时间和双途，只写一次', action => {
    const game = solveLetter();
    if (action === '读信') game.journeys.showLetter(1);
    else game.journeys.playRiddle(action === '下一题' ? 387 : 386);
    const book = open().gameState.book;
    expect(book.solved[386]).toBe(21011);
    expect(book.readings[386]).toBe(1);
    expect(attempts).toBe(1);
    expect(game.gameState.bookSaveError).toBe(false);
    expect(storage.has(mainKey)).toBe(false);
});

it.each(['七局', '下一案', '读信', '案册'])('结案首写失败，直达%s前补存本案，不把第十二层当成未通关', action => {
    const game = finishCase(12);
    expect(game.gameState.phase).toBe('victory');
    expect(game.gameState.bookSaveError).toBe(true);
    if (action === '七局') game.journeys.showPicks();
    if (action === '下一案') game.journeys.showCase(2);
    if (action === '读信') game.journeys.showLetter(1);
    if (action === '案册') game.journeys.shelf();
    game.setHidden(true);
    game.setHidden(false);
    expect(attempts).toBe(1);
    const item = open().gameState.book.cases[1];
    expect(item.best).toBe(56);
    expect(item.floor).toBeUndefined();
    expect(storage.has(mainKey)).toBe(false);
});

it('案内强化首写失败，确认暂离才补存新层，不混入本层受伤或改动主卷', () => {
    const game = finishCase(2);
    failures = 1;
    expect(game.applyBetweenLevelChoice('upg_attack')).toBe(true);
    game.gameState.player.hp = 1;
    game.showDialog('leave');
    game.closeDialog();
    expect(attempts).toBe(1);
    game.showDialog('leave');
    game.confirmDialog();
    expect(game.gameState.phase).toBe('archive');
    expect(open().gameState.book.cases[1].floor).toMatchObject({
        levelIndex: 3, hp: 6, upgraded: 'baseAttack', baseAttack: 2
    });
    expect(attempts).toBe(2);
    expect(storage.has(mainKey)).toBe(false);
});

it('同题回信前若已有另一份本机案册，保住新档并保留手动重读', () => {
    const game = solveLetter();
    const other = JSON.stringify({ ...game.gameState.book, solved: { 386: 11 }, readings: { 386: 2 } });
    storage.set(key, other);
    game.journeys.showLetter(1);
    expect(game.gameState.bookReadError).toBe('changed');
    expect(game.gameState.book.solved[386]).toBe(21011);
    expect(storage.get(key)).toBe(other);
    expect(attempts).toBe(0);
    game.journeys.shelf();
    expect(game.journeys.keyTarget('r')).toBe('retryBook');
});

it('读信前仍写失败只补一次，返回案册可手动重存', () => {
    const game = solveLetter();
    failures = 1;
    game.journeys.showLetter(1);
    game.journeys.shelf();
    game.setHidden(true);
    game.setHidden(false);
    expect(attempts).toBe(1);
    expect(game.gameState.bookSaveError).toBe(true);
    game.journeys.retryBook();
    expect(attempts).toBe(2);
    expect(open().gameState.book.readings[386]).toBe(1);
});
