// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { drawAsset, drawSprite } from '../../js/render/drawAsset.js';
import { battleVista } from '../../js/render/SkyFrame.js';

const flush = () => new Promise(done => setImmediate(done));
const lost = { drawImage() { throw new Error('evicted'); } };
const valid = { drawImage() {} };

class Scene extends Main {
    loop() {}
}

async function board({ blocked = new Set(), archive = false } = {}) {
    const reads = [];
    const storage = new Map();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: key => storage.get(key),
        setStorageSync: (key, value) => storage.set(key, value),
        removeStorageSync: key => storage.delete(key),
        loadSubpackage: ({ success }) => success(),
        createImage: () => ({
            width: 100, height: 100,
            set src(path) {
                reads.push(path);
                this.path = path;
                if (blocked.has(path)) this.onerror();
                else this.onload();
            }
        })
    });
    const game = new Scene();
    await flush();
    if (archive) {
        game.journeys.open();
        game.journeys.showCase(1);
    }
    game.openMenu('class_selection');
    game.prepareImages();
    await flush();
    game.verifyAndSelectClass('swordMaster');
    game.prepareImages();
    await flush();
    const get = key => game.imageLoader.getSingleImage(key);
    return { game, reads, get };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

it('回前台后才发现的战场损坏会在下一帧只补失效图，保留正在播放的角色动作', async () => {
    const { game, reads, get } = await board();
    const manager = game.spriteAnimationManager;
    const active = manager.animations.get('player');
    const old = [get('moonCourt'), get('stoneWards'), battleVista(game.gameState), ...active.frames];
    reads.length = 0;
    game.setHidden(true);
    game.releaseInactiveImages();
    game.setHidden(false);
    game.prepareImages();
    await flush();
    expect(reads).toEqual([]);
    for (const image of old.slice(0, 3)) expect(drawAsset(lost, image)).toBe(false);
    expect(drawSprite(lost, manager, 'player', 0, 0, 100)).toBe(false);
    game.prepareImages();
    game.prepareImages();
    await flush();
    expect(reads.slice().sort()).toEqual(old.map(image => image.path).sort());
    expect(drawSprite(valid, manager, 'player', 0, 0, 100)).toBe(true);
    expect(manager.animations.get('player')).toBe(active);
    expect(drawAsset(valid, get('moonCourt'))).toBe(true);
    expect(drawAsset(valid, get('stoneWards'))).toBe(true);
    expect(battleVista(game.gameState)).toBeTruthy();
    expect(game.renderer.gridDirty).toBe(true);
});

it('仅石障损坏时不重读庭心，持续失败不按帧或按回合重试，真正切回前台才再补一次', async () => {
    const { game, reads, get } = await board();
    const court = get('moonCourt');
    const path = get('stoneWards').path;
    reads.length = 0;
    for (const phase of ['rolling', 'energy', 'adventurer', 'monster_move', 'rolling']) {
        drawAsset(lost, get('stoneWards'));
        game.gameState.phase = phase;
        game.prepareImages();
        await flush();
    }
    game.setHidden(false);
    game.prepareImages();
    await flush();
    expect(reads).toEqual([path]);
    game.setHidden(true);
    game.setHidden(false);
    game.setHidden(false);
    game.prepareImages();
    await flush();
    expect(reads).toEqual([path, path]);
    expect(get('moonCourt')).toBe(court);
    expect(drawAsset(valid, get('stoneWards'))).toBe(true);
});

it('回前台检查尺寸归零的活动贴图，其他实例和已离开的选派图片不触发补读', async () => {
    const first = await board();
    const { game, reads, get } = await board();
    reads.length = 0;
    drawAsset(lost, first.get('moonCourt'));
    expect(game.imageLoader.drawLoss.pending).toBe(false);
    drawAsset(lost, get('portrait_swordMaster'));
    game.prepareImages();
    await flush();
    expect(reads).toEqual([]);
    game.setHidden(true);
    const vista = get('horizon').image;
    vista.width = 0;
    game.setHidden(false);
    game.prepareImages();
    await flush();
    expect(reads).toEqual([vista.path]);
    expect(battleVista(game.gameState)).not.toBe(vista);
});

it('异闻战场只补当前地域图和妖图，保留未损坏的远景与备用月庭', async () => {
    const { game, reads, get } = await board({ archive: true });
    const old = [get('ground').image, get('spirits')];
    const view = get('view');
    reads.length = 0;
    for (const image of old) drawAsset(lost, image);
    game.renderer.gridDirty = false;
    game.prepareImages();
    await flush();
    expect(reads.slice().sort()).toEqual(old.map(image => image.path).sort());
    expect(get('view')).toBe(view);
    expect(drawAsset(valid, get('ground').image)).toBe(true);
    expect(drawAsset(valid, get('spirits'))).toBe(true);
    expect(game.renderer.gridDirty).toBe(true);
});

it('低内存保留正在用的两组地砖与出口，庭心和石障都就绪后才释放', async () => {
    const blocked = new Set(['assets/tiles/moon-court.jpg']);
    const { game, get } = await board({ blocked });
    const loader = game.imageLoader;
    game.releaseInactiveImages();
    expect(loader.cacheSets.get('floor').size).toBe(16);
    expect(loader.cacheSets.get('obstacle').size).toBe(16);
    expect(get('exit')).toBeTruthy();
    expect(game.gameState.tileImageMap.size).toBeGreaterThan(0);
    blocked.clear();
    game.enterFloor(game.gameState.checkpoint);
    game.prepareImages();
    await flush();
    expect(get('moonCourt')).toBeTruthy();
    expect(get('stoneWards')).toBeTruthy();
    expect(get('exit')).toBeNull();
    expect(loader.cacheSets.size).toBe(0);
    expect(loader.failedSets.size).toBe(0);
    expect(game.tileIds).toBeNull();
    expect(game.gameState.tileImageMap.size + game.gameState.wallImageMap.size).toBe(0);
});

it('持续降级重入战场时只补失效的备用地砖，完整的格子与出口复用原图', async () => {
    const { game, get, reads } = await board({ blocked: new Set(['assets/tiles/moon-court.jpg']) });
    const loader = game.imageLoader;
    const old = loader.getImage(0, 'floor');
    const exit = get('exit');
    drawAsset(lost, old);
    reads.length = 0;
    game.enterFloor(game.gameState.checkpoint);
    game.prepareImages();
    await flush();
    // 月庭和石障仍按同一套主图重新请求，检查独立的备用图组。
    expect(reads.filter(path => /dungeon_tiles|obstacles|exit\.png/.test(path))).toEqual([old.path]);
    expect(loader.getImage(0, 'floor')).not.toBe(old);
    expect(get('exit')).toBe(exit);
});

it('骰盘只读当前职业。回合切换复用，绘制失效补读一次，卷首告警可释放', async () => {
    const { game, reads, get } = await board();
    const path = 'assets/tiles/tray-sword-master.jpg';
    expect(reads.filter(src => src.includes('tray-'))).toEqual([path]);
    reads.length = 0;
    game.gameState.phase = 'energy';
    game.prepareImages();
    expect(get('diceTray').classId).toBe('swordMaster');
    drawAsset(lost, get('diceTray').image);
    game.prepareImages();
    await flush();
    expect(reads).toEqual([path]);
    expect(drawAsset(valid, get('diceTray').image)).toBe(true);
    game.openMenu('title');
    game.releaseInactiveImages();
    expect(get('diceTray')).toBeNull();
});
