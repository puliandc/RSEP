// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { albumEntry, albumLayout, collectedChapters, openAlbumPage } from '../../js/ChapterAlbum.js';
import { chapters } from '../../js/levels/Chapters.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { captureFloor } from '../../js/FloorCheckpoint.js';
import { drawChapterAlbum } from '../../js/render/ChapterAlbum.js';

const flush = () => new Promise(done => setImmediate(done));
const recordKey = 'rsep:v1:rsep_best_record_v1';
let storage;
class Reader extends Main {
    loop() {}
    loadSprites() {}
    loadUiImage() {}
    loadTiles() {}
}

beforeEach(() => {
    storage = new Map();
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: key => storage.get(key),
        setStorageSync: (key, value) => storage.set(key, value),
        removeStorageSync: key => storage.delete(key)
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function boot() {
    const game = new Reader();
    vi.spyOn(game.imageLoader, 'loadSubpackage').mockResolvedValue();
    vi.spyOn(game.imageLoader, 'loadImage').mockImplementation(async src => ({ src }));
    return game;
}

function tap(game, rect) {
    game.onPointerDown(rect.x + rect.w / 2, rect.y + rect.h / 2);
}

function key(game, key) {
    game.handleKeyDown({ key, preventDefault() {} });
}

function clear(game, level = 1) {
    const state = game.gameState;
    game.verifyAndSelectClass('swordMaster');
    if (level > 1) game.enterFloor(captureFloor(state, level));
    state.rollEndTime = 0;
    game.turnSystem.update();
    for (const monster of state.monsters) monster.hp = 0;
    Object.assign(state.player, state.exit);
    expect(game._checkExitTileArrival()).toBe(true);
}

function canvas() {
    const lines = [];
    const ctx = new Proxy({ fillText: str => lines.push(str) }, {
        get: (target, key) => target[key] ?? (() => {})
    });
    return { ctx, lines };
}

it('未过首层不增加封面按钮，古祠选项、奖励和存档在展开合上后不动', async () => {
    const game = boot();
    const state = game.gameState;
    expect(albumEntry(state)).toBeNull();
    key(game, 'j');
    expect(state.ui.dialog).toBeFalsy();
    clear(game);
    expect(game.imageLoader.loadSubpackage).not.toHaveBeenCalled();
    game.selectShrineOption('upg_speed');
    const before = Array.from(storage);
    tap(game, albumEntry(state));
    expect(state.ui.dialog).toMatchObject({ kind: 'album', page: 1, total: 1 });
    expect(game.imageLoader.loadSubpackage).toHaveBeenCalledWith('chapters', { needed: expect.any(Function) });
    await flush();
    expect(game.imageLoader.loadImage).toHaveBeenCalledWith('assets/ui/chapters/chapter-1.jpg', 1, expect.any(Function));
    tap(game, albumLayout.pages[1]);
    key(game, 'ArrowRight');
    expect(state.ui.dialog.page).toBe(1);
    expect(game.getTouchTarget(613, 697)).toBe('slide:album');
    tap(game, albumLayout.close);
    expect(state.ui.dialog).toBeNull();
    expect(state.ui.shrineChoice).toBe('upg_speed');
    expect(Array.from(storage)).toEqual(before);
    expect(state.phase).toBe('between_levels');
    expect(game.applyBetweenLevelChoice('upg_speed')).toBe(true);
});

it('保存到第三层古祠后另开新局仍收三幅，旧档抵达末层只推导十一幅', () => {
    const game = boot();
    clear(game, 3);
    game.restAtShrine();
    const cold = boot();
    expect(collectedChapters(cold.gameState)).toBe(3);
    cold.verifyAndSelectClass('geomancer');
    expect(collectedChapters(boot().gameState)).toBe(3);
    storage.set(recordKey, JSON.stringify({ bestFloor: 12, victories: 0, clearedClasses: [] }));
    const old = boot();
    expect(collectedChapters(old.gameState)).toBe(11);
    key(old, 'j');
    expect(old.gameState.ui.dialog.page).toBe(11);
    tap(old, albumLayout.pages[11]);
    expect(old.gameState.ui.dialog.page).toBe(11);
    key(old, 'Escape');
    old.gameState.archive = {};
    expect(albumEntry(old.gameState)).toBeNull();
});

it('末层过关后十二幅可选，触屏与键盘翻页一致，滑动不穿透到结局按钮', async () => {
    const game = boot();
    const state = game.gameState;
    clear(game, 12);
    expect(collectedChapters(boot().gameState)).toBe(12);
    tap(game, albumEntry(state));
    expect(state.ui.dialog.page).toBe(12);
    game.onPointerDown(150, 360, true);
    game.onPointerUp(440, 367, false);
    expect(state.ui.dialog.page).toBe(11);
    tap(game, albumLayout.pages[4]);
    expect(state.ui.dialog.page).toBe(5);
    tap(game, albumLayout.next);
    expect(state.ui.dialog.page).toBe(6);
    key(game, 'Home');
    expect(state.ui.dialog.page).toBe(1);
    key(game, 'ArrowRight');
    expect(state.ui.dialog.page).toBe(2);
    key(game, 'End');
    expect(state.ui.dialog.page).toBe(12);
    key(game, 'Enter');
    expect(state.ui.dialog).toBeNull();
    expect(state.phase).toBe('victory');
    await flush();
    expect(game.imageLoader.loadImage).not.toHaveBeenCalled();
});

it('迟到和失败的图片不会盖掉新页，失败后文字可读，原地轻点可重取', async () => {
    const game = boot();
    const state = game.gameState;
    clear(game, 5);
    let done;
    game.imageLoader.loadImage.mockImplementationOnce(() => new Promise(resolve => { done = resolve; }));
    const late = openAlbumPage(game);
    await flush();
    await openAlbumPage(game, 3);
    done({ src: 'old' });
    await late;
    expect(state.ui.dialog.image.src).toContain('chapter-3');
    game.imageLoader.loadSubpackage.mockRejectedValueOnce(new Error('offline'));
    await openAlbumPage(game, 4);
    expect(state.ui.dialog.failed).toBe(true);
    const { ctx, lines } = canvas();
    drawChapterAlbum({ ctx, state });
    expect(lines).toContain(chapters[3].lines[2]);
    expect(lines).toContain('画面暂缺 · 轻点重试');
    game.onPointerDown(300, 410, true);
    game.onPointerUp(300, 410, true);
    await flush();
    expect(state.ui.dialog.image.src).toContain('chapter-4');
});

it('十二幅只用主卷地名，五行短句、独立的 JPEG 横画和分包入口均有效', async () => {
    expect(chapters).toHaveLength(LevelData.length);
    const { subpackages } = JSON.parse(await readFile('game.json', 'utf8'));
    const { root } = subpackages.find(s => s.name === 'chapters');
    expect(root).toBe('assets/ui/chapters');
    await readFile(root + '/game.js');
    for (const [i, chapter] of chapters.entries()) {
        expect(chapter.lines).toHaveLength(5);
        expect(Math.max(...chapter.lines.map(l => l.length))).toBeLessThanOrEqual(17);
        const { ctx, lines } = canvas();
        const state = { ui: { dialog: { page: i + 1, total: 12 } } };
        drawChapterAlbum({ ctx, state });
        expect(lines.join(' ')).toContain(LevelData[i].name);
        expect(lines).toContain(chapter.title);
        const data = await readFile(`${root}/chapter-${i + 1}.jpg`);
        expect(data.readUInt16BE()).toBe(0xffd8);
    }
});
