// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadLanternPortrait, openAlbumPage } from '../../js/ChapterAlbum.js';
import Main from '../../js/main.js';

class Scene extends Main {
    loop() {}
}

const tick = ms => vi.advanceTimersByTimeAsync(ms);
const board = ['moonCourt', 'stoneWards', 'diceTray', 'horizon'];
const ready = (game, keys = board) => keys.filter(key => game.imageLoader.getSingleImage(key));

async function start(options = {}) {
    const reads = [];
    const packages = [];
    const pending = [];
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: () => '',
        getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
        loadSubpackage({ name, success, fail }) {
            packages.push(name);
            if (options.offline) pending.push({ name, success, fail });
            else success();
        },
        createImage: () => ({
            width: 100, height: 100,
            set src(path) {
                reads.push(path);
                if (options.stall?.(path)) pending.push({ path, success: this.onload, fail: this.onerror });
                else if (options.broken?.(path)) this.onerror();
                else this.onload();
            }
        })
    });
    const game = new Scene();
    if (options.archive) {
        game.journeys.open();
        game.journeys.playRiddle(386);
    } else if (!options.menu) game.startPractice();
    game.prepareImages();
    await tick(100);
    return { game, reads, packages, pending };
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it.each([true, false])('新建游戏首帧先读卷首图，切到异闻后不再补读和报错，跨后台 %s', async background => {
    const title = 'assets/ui/title_scroll.jpg';
    const { game, reads, pending } = await start({ archive: true, stall: path => path === title });
    expect(reads[0]).toBe(title);
    if (background) game.setHidden(true);
    pending[0].fail();
    await tick(1);
    if (background) game.setHidden(false);
    await tick(1);
    expect(reads.filter(path => path === title)).toHaveLength(1);
    expect(console.warn).not.toHaveBeenCalledWith('[RSEP] 界面图片未就绪', 'title_scroll');
});

it('仍在卷首时保留真实缺图警告', async () => {
    const title = 'assets/ui/title_scroll.jpg';
    const { reads } = await start({ menu: true, broken: path => path === title });
    expect(reads.filter(path => path === title)).toHaveLength(3);
    expect(console.warn).toHaveBeenCalledWith('[RSEP] 界面图片未就绪', 'title_scroll');
});

it('首局解码跨过低内存和长后台，不在后台启动余帧或 33 张地砖，仅补中断图', async () => {
    const options = { stall: path => !path.includes('/ui/') && !path.endsWith('stone-wards.png') };
    const { game, reads, pending } = await start(options);
    const first = reads.slice();
    game.setHidden(true);
    game.releaseInactiveImages();
    await tick(25000);
    expect(reads).toEqual(first);
    options.stall = null;
    game.setHidden(false);
    game.prepareImages();
    await tick(1);
    expect(ready(game)).toEqual(board);
    expect(game.spriteAnimationManager.spriteCache.size).toBe(2);
    expect(game.imageLoader.pending.size).toBe(0);
    expect(reads.filter(path => path.endsWith('stone-wards.png'))).toHaveLength(1);
    expect(reads.some(path => path.includes('dungeon_tiles'))).toBe(false);
    const total = reads.length;
    for (const { fail } of pending) fail();
    game.setHidden(true);
    game.setHidden(false);
    game.prepareImages();
    await tick(10000);
    expect(reads.length).toBe(total);
});

it('首批解码在后台成功则直接复用，后续动作等到前台再读', async () => {
    const options = { stall: path => path.endsWith('idle_0.png') };
    const { game, reads, pending } = await start(options);
    const first = reads.length;
    game.setHidden(true);
    for (const item of pending) item.success();
    await tick(1000);
    expect(reads.length).toBe(first);
    game.setHidden(false);
    game.prepareImages();
    await tick(1);
    expect(game.spriteAnimationManager.spriteCache.size).toBe(2);
    expect(reads.filter(path => path.includes('/sprites/'))).toHaveLength(32);
    expect(new Set(reads).size).toBe(reads.length);
});

it.each([9700, 15000])('切后台 %i ms，分包在回前台前后超时都只补一次，庭院骰盘远景一起恢复', async delay => {
    const options = { offline: true };
    const { game, packages, pending } = await start(options);
    game.setHidden(true);
    await tick(delay);
    expect(packages).toEqual(['tiles']);
    options.offline = false;
    game.setHidden(false);
    game.prepareImages();
    await tick(300);
    expect(packages).toEqual(['tiles', 'tiles']);
    expect(ready(game)).toEqual(board);
    pending[0].success();
    await tick(1);
    expect(packages).toHaveLength(2);
});

it('分包一直断线，重复回前台与回合切换都不会用掉第三次请求', async () => {
    const { game, packages } = await start({ offline: true });
    game.setHidden(true);
    await tick(9700);
    game.setHidden(false);
    game.prepareImages();
    await tick(300);
    expect(packages).toEqual(['tiles', 'tiles']);
    for (const phase of ['energy', 'adventurer', 'monster_move']) {
        game.gameState.phase = phase;
        game.setHidden(true);
        await tick(11000);
        game.setHidden(false);
        game.prepareImages();
        await tick(1);
    }
    expect(packages).toHaveLength(2);
    expect(game.imageLoader.pending.size).toBe(0);
});

it('异闻分包在后台中断，回前台只补当前地域和棋盘', async () => {
    const options = { archive: true, offline: true };
    const { game, packages } = await start(options);
    game.setHidden(true);
    await tick(12000);
    options.offline = false;
    game.setHidden(false);
    game.prepareImages();
    await tick(1);
    const expected = ['ground', 'view', 'spirits', 'moonCourt', 'stoneWards', 'diceTray'];
    expect(ready(game, expected)).toEqual(expected);
    expect(packages.sort()).toEqual(['atlas', 'atlas', 'tiles', 'tiles']);
});

it('离开旧战场且低内存回收后不为迟到的分包重启读图', async () => {
    const options = { offline: true };
    const { game, packages, reads } = await start(options);
    game.exitPractice();
    game.prepareImages();
    game.setHidden(true);
    game.releaseInactiveImages();
    await tick(12000);
    options.offline = false;
    game.setHidden(false);
    game.prepareImages();
    await tick(1);
    expect(packages).toEqual(['tiles']);
    expect(reads.some(path => path.includes('/tiles/'))).toBe(false);
});

it.each([true, false])('退出战场时放弃搁置的庭院、骰盘、远景和角色解码，内存告警 %s', async lowMemory => {
    const options = { stall: path => !path.includes('/ui/') };
    const { game, reads } = await start(options);
    game.exitPractice();
    game.prepareImages();
    game.setHidden(true);
    if (lowMemory) game.releaseInactiveImages();
    const before = reads.filter(path => !path.includes('/ui/'));
    await tick(12000);
    options.stall = null;
    game.setHidden(false);
    game.prepareImages();
    await tick(1);
    expect(reads.filter(path => !path.includes('/ui/'))).toEqual(before);
    expect(ready(game)).toEqual([]);
    game.startPractice();
    game.prepareImages();
    await tick(1);
    expect(ready(game)).toEqual(board);
});

it('解码跨过两次中断只补一次，仍失败时恢复前台地砖兜底', async () => {
    const court = 'assets/tiles/moon-court.jpg';
    const { game, reads } = await start({ stall: path => path === court });
    for (let times = 0; times < 3; times++) {
        game.setHidden(true);
        await tick(6000);
        game.setHidden(false);
        game.prepareImages();
        await tick(1);
    }
    expect(reads.filter(path => path === court)).toHaveLength(2);
    expect(game.gameState.tileSetSizes).toEqual({ floor: 16, obstacle: 16 });
    expect(game.imageLoader.getSingleImage('exit')).toBeTruthy();
    expect(game.imageLoader.pending.size).toBe(0);
});

it('已回菜单后不再恢复搁置的备用地砖队列', async () => {
    const options = {
        broken: path => path.endsWith('moon-court.jpg'),
        stall: path => /dungeon_tiles|obstacles|exit.png/.test(path)
    };
    const { game, reads } = await start(options);
    expect(reads.filter(options.stall)).toHaveLength(9);
    game.exitPractice();
    game.prepareImages();
    game.setHidden(true);
    await tick(12000);
    game.setHidden(false);
    game.prepareImages();
    await tick(1);
    expect(reads.filter(options.stall)).toHaveLength(9);
    expect(game.imageLoader.pending.size).toBe(0);
});

it('合卷后不补读旧页，双途录翻回同种妖物可接手在途请求', async () => {
    const options = { menu: true, stall: path => /chapter-|fate-/.test(path) };
    const { game, reads } = await start(options);
    const { ui } = game.gameState;
    game.gameState.bestRecord = { victories: 1 };
    const read = [openAlbumPage(game, 1)];
    await tick(1);
    for (let n = 0; n < 2; n++) {
        ui.dialog = { kind: 'readings' };
        read.push(loadLanternPortrait(game, ui.dialog, 'fox'));
        await tick(1);
    }
    const paths = reads.filter(options.stall);
    expect(paths).toHaveLength(2);
    game.setHidden(true);
    await tick(6000);
    options.stall = null;
    game.setHidden(false);
    await tick(1);
    await Promise.all(read);
    expect(reads.filter(path => path === paths[0])).toHaveLength(1);
    expect(reads.filter(path => path === paths[1])).toHaveLength(2);
    expect(ui.dialog.image).toBeTruthy();
});

it('已关闭的画册分包超时后不重新下载', async () => {
    const options = { menu: true, offline: true };
    const { game, packages } = await start(options);
    game.gameState.bestRecord = { victories: 1 };
    const read = openAlbumPage(game, 1);
    await tick(1);
    game.gameState.ui.dialog = null;
    game.setHidden(true);
    await tick(12000);
    options.offline = false;
    game.setHidden(false);
    await tick(1);
    await read;
    expect(packages).toEqual(['chapters']);
});

it('区域和余话换页时不恢复过期插画，回同区同案复用在途图', async () => {
    const options = { menu: true, stall: path => /atlas|art-/.test(path) };
    const { game, reads } = await start(options);
    const book = game.journeys.images;
    const read = [];
    for (const region of [0, 1, 0]) {
        const caseId = region * 4 + 1;
        Object.assign(game.gameState, { caseId, archive: { region, letter: { solved: true } } });
        read.push(book.open(region), book.letter(caseId));
        await tick(1);
    }
    const paths = reads.filter(options.stall);
    expect(paths).toHaveLength(7);
    game.setHidden(true);
    await tick(6000);
    options.stall = null;
    game.setHidden(false);
    await tick(1);
    await Promise.all(read);
    const old = /art-5|view-2|ground-2/;
    expect(reads.filter(path => old.test(path))).toHaveLength(3);
    expect(ready(game, ['view', 'ground', 'spirits', 'letter'])).toHaveLength(4);
    expect(game.imageLoader.getSingleImage('letter').caseId).toBe(1);
    expect(game.imageLoader.getSingleImage('ground').region).toBe(0);
    expect(console.warn).not.toHaveBeenCalled();
});

it('同路径的新场景负责判断恢复是否有效，不中断已合并的请求', async () => {
    const path = 'assets/tiles/stone-wards.png';
    const options = { menu: true, stall: file => file === path };
    const { game, reads } = await start(options);
    let first = true;
    const original = game.imageLoader.loadImage(path, 1, () => first);
    first = false;
    const second = game.imageLoader.loadImage(path, 1, () => true);
    expect(second).toBe(original);
    game.setHidden(true);
    await tick(6000);
    options.stall = null;
    game.setHidden(false);
    await expect(second).resolves.toBeTruthy();
    expect(reads.filter(file => file === path)).toHaveLength(2);
});
