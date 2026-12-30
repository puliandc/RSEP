// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { studyLayout } from '../../js/StudyBook.js';
import { riddleResultButtons } from '../../js/ArchiveLayout.js';
import { lanternPage } from '../../js/LanternAlbum.js';
import { readingLayout, openReading } from '../../js/LanternPages.js';
import { emptyBook } from '../../js/CaseBook.js';
import { pickProgress } from '../../js/levels/CasePicks.js';
import { drawLanternPages } from '../../js/render/LanternPages.js';

const flush = () => new Promise(done => setImmediate(done));
class Reader extends Main {
    loop() {}
    loadSprites() {}
    loadUiImage() {}
    loadTiles() {}
}

function reader(readings = {}) {
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: () => '', setStorageSync: vi.fn()
    });
    const game = new Reader();
    const state = game.gameState;
    state.book = { ...emptyBook(), mode: 'trials', lastRiddle: 386, readings };
    for (const id of Object.keys(readings)) state.book.solved[id] = 52700;
    game.journeys.images.open = vi.fn();
    vi.spyOn(game.imageLoader, 'loadSubpackage').mockResolvedValue();
    vi.spyOn(game.imageLoader, 'loadImage').mockImplementation(async src => ({ src }));
    game.journeys.open();
    game.updateUiLayout();
    const press = key => game.handleKeyDown({ key, preventDefault() {} });
    const target = rect => game.getTouchTarget(rect.x + rect.w / 2, rect.y + rect.h / 2);
    const tap = rect => game.onPointerDown(rect.x + rect.w / 2, rect.y + rect.h / 2);
    return { game, state, ui: state.ui, tap, press, target };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

function labels(state) {
    const labels = [];
    const ctx = new Proxy({ fillText(value, x, y) {
        expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
        labels.push(value);
    } }, { get: (target, key) => target[key] ?? (() => {}) });
    drawLanternPages({ ctx, state });
    return labels.join('|');
}

it('固定场景、案卷和总览不会误入双途录，未见过的留斩只给线索', async () => {
    const { state, game, ui, tap, target, press } = reader();
    const { picks, storyTab, trialTab, riddleTab } = ui.layout.archive;
    for (const tab of [storyTab, riddleTab]) {
        tap(tab);
        expect(target(picks)).toBe('tales');
        expect(target(ui.layout.archive.scene)).toBe('slide:district');
        press('y');
        expect(ui.dialog).toBeFalsy();
    }
    tap(trialTab);
    press('g');
    await openReading(game, 386);
    expect(ui.dialog).toBeFalsy();
    press('Escape');
    expect(target(picks)).toBe('tales');
    expect(target(studyLayout.middle)).toBe('readings');
    tap(studyLayout.middle);
    await flush();
    expect(ui.dialog.image.src).toBe('assets/letters/fate-veil.jpg');
    expect(labels(state)).toContain('留下白狐');
    expect(labels(state)).not.toContain('芦花客');
    expect(target(readingLayout.spread)).toBe('slide:readings');
    expect(target(storyTab)).toBe('slide:readings');
    tap(readingLayout.back);
    expect(state.archive.mode).toBe('trials');
    expect(ui.dialog).toBeNull();
    expect(ui.lanternPortrait).toBeUndefined();
});

it.each([1, 2, 3])('只展示实收分支 %s，翻页、后台返回和合卷不改题册进度', async mask => {
    const { game, state, ui, press, tap } = reader(mask === 3 ? { 386: mask } : { 386: mask, 392: 1 });
    const before = JSON.stringify(state.book);
    press('Y');
    await flush();
    expect(ui.dialog.image.src).toContain('fate-fox.jpg');
    const text = labels(state);
    expect(text.includes('白狐垂下尾巴')).toBe(!!(mask & 1));
    expect(text.includes('狐尾化烟')).toBe(!!(mask & 2));
    game.setHidden(true);
    game.setHidden(false);
    game.releaseInactiveImages();
    expect(ui.lanternPortrait).toBeUndefined();
    expect(ui.dialog.image.src).toContain('fate-fox');
    tap(readingLayout.missing);
    expect(ui.dialog.page).toBe(392);
    press('ArrowLeft');
    expect(ui.dialog.page).toBe(386);
    game.onPointerDown(612, 315);
    game.onPointerUp(94, 290, false);
    expect(ui.dialog.page).toBe(392);
    expect(state.archive.region).toBe(0);
    press('Escape');
    expect(ui.dialog).toBeNull();
    await flush();
    expect(ui.lanternPortrait).toBeUndefined();
    expect(JSON.stringify(state.book)).toBe(before);
    expect(state.archive.overview).toBe(false);
});

it('画面暂缺可原位重试，合卷不把返回按键传给异闻', async () => {
    const { game, state, ui, press } = reader({ 386: 1 });
    game.imageLoader.loadImage.mockRejectedValueOnce(new Error('offline'));
    press('y');
    await flush();
    expect(labels(state)).toContain('轻点重试');
    game.onPointerDown(301, 321);
    game.onPointerUp(301, 321, true);
    await flush();
    expect(ui.dialog.image.src).toContain('fate-fox');
    press('y');
    expect(state.phase).toBe('archive');
    expect(ui.dialog).toBeNull();
});

it('胜局初见仍可重试，双解后可回看，同题沿用七局，跨案重玩时退出原七局', () => {
    const { state, game, ui, target, tap, press } = reader({ 386: 1 });
    game.journeys.playRiddle(386);
    state.archive.picks = { ...pickProgress(state.book, 1), caseId: 1 };
    const end = () => {
        state.phase = 'riddle_win';
        game.updateUiLayout();
        return riddleResultButtons(state, ui.layout.endGame).alternate;
    };
    const button = end();
    expect(target(button)).toBe('riddle:386');
    press('y');
    expect(ui.dialog).toBeFalsy();
    state.book.readings[386] = 3;
    expect(target(button)).toBe('readings');
    tap(button);
    expect(ui.dialog.page).toBe(386);
    tap(readingLayout.play);
    expect(state.archive.picks.caseId).toBe(1);
    expect(state.riddle.id).toBe(386);
    end();
    press('Y');
    press('ArrowLeft');
    const id = ui.dialog.entry.id;
    expect(state.archive.picks.ids).not.toContain(id);
    press('Enter');
    expect(ui.dialog).toBeFalsy();
    expect(state.riddle.id).toBe(id);
    expect(state.archive.picks).toBeNull();
    expect(state.book.solved[386]).toBe(52700);
});

it('每一题都可从图录开局，完整收集后不再引导找缺页，八幅分包图都可读取', async () => {
    const { game, ui, state, target } = reader();
    const types = new Set(['veil']);
    const ids = [];
    let id = 386;
    do {
        state.book.solved[id] = 2500;
        state.book.readings[id] = 3;
        ids.push(id);
        id = lanternPage(state.book, id).next;
    } while (id !== 386 && ids.length < 50);
    expect(ids.length).toBe(49);
    for (const page of ids) {
        await openReading(game, page);
        const { entry, image } = ui.dialog;
        expect(entry.mask).toBe(3);
        expect(entry.missing).toBeNull();
        expect(target(readingLayout.missing)).toBeNull();
        expect(target(readingLayout.play)).toBe('readPlay');
        expect(image.src).toContain('fate-' + entry.hero.type + '.jpg');
        types.add(entry.hero.type);
        expect(labels(state)).toContain('98/98');
    }
    expect(types.size).toBe(8);
    for (const type of types) {
        const jpg = readFileSync('assets/letters/fate-' + type + '.jpg');
        expect(jpg.readUInt16BE(0)).toBe(0xffd8);
        expect(jpg.readUInt16BE(jpg.length - 2)).toBe(0xffd9);
    }
});

it('双途录点目录选地后可直达任一页。列出 49 题但不读未解图、不覆盖原案卷', async () => {
    const { game, state, ui, tap, target, press } = reader({ 386: 3, 392: 2, 768: 1 });
    const before = JSON.stringify(state.book);
    press('y');
    await flush();
    const { regions, rows, index, back } = readingLayout;
    expect(target(index)).toBe('readIndex');
    const page = ui.dialog;
    tap(index);
    expect(ui.dialog.directory.region).toBe(0);
    expect(labels(state)).toContain('白芦渡口');
    expect(labels(state)).toContain('3/10');
    expect(labels(state)).toContain('芦花渡');
    expect(labels(state)).not.toContain('白狐垂下尾巴');
    const seen = new Set();
    for (let i = 0; i < regions.length; i++) {
        tap(regions[i]);
        expect(ui.dialog.directory.region).toBe(i);
        const { pages } = ui.dialog.directory;
        expect(pages.length).toBeGreaterThan(0);
        expect(pages.length).toBeLessThanOrEqual(rows.length);
        const body = labels(state);
        rows.forEach((rect, row) => {
            if (!pages[row]) return expect(target(rect)).toBeNull();
            const { id, name, mask } = pages[row];
            expect(target(rect)).toBe('readings:' + id);
            expect(body).toContain(name);
            expect(mask).toBe(state.book.readings[id] || 0);
            seen.add(id);
        });
    }
    expect(seen.size).toBe(49);
    expect(game.imageLoader.loadImage).toHaveBeenCalledOnce();
    tap(back);
    expect(ui.dialog).toBe(page);
    expect(ui.dialog.directory).toBeFalsy();
    expect(ui.dialog.entry.id).toBe(392); // 只有斩解的页优先于翻完的 386。
    tap(index);
    tap(regions[11]);
    tap(rows[6]);
    await flush();
    expect(ui.dialog.entry.id).toBe(768);
    expect(labels(state)).toContain('还碗之约');
    expect(state.archive.region).toBe(0);
    expect(JSON.stringify(state.book)).toBe(before);
});

it('目录内方向键选区，数字选题，回车不误开战，返回键保留本页', async () => {
    const { ui, press, state } = reader();
    press('y');
    press('G');
    press('Enter');
    expect(state.phase).toBe('archive');
    press('ArrowDown');
    expect(ui.dialog.directory.region).toBe(4);
    press('ArrowLeft');
    expect(ui.dialog.directory.region).toBe(3);
    press('7');
    expect(ui.dialog.directory.region).toBe(3);
    press('2');
    expect(ui.dialog.entry.id).toBe(494);
    press('g');
    expect(ui.dialog.directory.region).toBe(3);
    press('Escape');
    expect(ui.dialog.directory).toBeFalsy();
    expect(ui.dialog.entry.id).toBe(494);
    press('Escape');
    expect(ui.dialog).toBeNull();
});
