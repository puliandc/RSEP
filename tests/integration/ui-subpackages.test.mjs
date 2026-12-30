// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { ImageLoader } from '../../js/ImageLoader.js';
import { drawAsset } from '../../js/render/drawAsset.js';

const flush = () => new Promise(done => setImmediate(done));

function setup(loadSubpackage = vi.fn(({ success }) => success({})), web = false) {
    const wx = { loadSubpackage };
    if (!web) wx.createCanvas = vi.fn();
    vi.stubGlobal('wx', wx);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const loader = new ImageLoader();
    const read = vi.spyOn(loader, 'loadImage').mockImplementation(async path => ({ path }));
    const game = Object.assign(Object.create(Main.prototype), {
        gameState: { ui: { classSelectionIndex: 2 }, player: {}, monsters: [] },
        isWeChatGame: !web,
        imageLoader: loader, audioManager: {}, renderer: {}, loadSprites: vi.fn(),
        spriteAnimationManager: { releaseInactiveSprites: vi.fn() }
    });
    loader.setSingleImage('title_scroll', {});
    loader.setSingleImage('scroll_title', {});
    function show(phase) {
        game.gameState.phase = phase;
        game.prepareImages();
    }
    return { game, show, read, loader, loadSubpackage };
}

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it('微信网页 SDK 不触发小游戏分包，选派先读当前头像，结算只读当前横幅', async () => {
    const { show, read, loadSubpackage } = setup(vi.fn(), true);
    show('class_selection');
    await flush();
    expect(read.mock.calls[0][0]).toBe('assets/ui/portraits/portrait_maoshanDaoist.jpg');
    expect(read).toHaveBeenCalledTimes(4);
    show('victory');
    await flush();
    expect(read.mock.calls.filter(([src]) => src.includes('/banners/')).map(([src]) => src))
        .toEqual(['assets/ui/banners/banner_victory.jpg']);
    expect(loadSubpackage).not.toHaveBeenCalled();
});

it('分包未就绪不解码，同页不重试，重入可继续，损坏的单图只补一张', async () => {
    const { show, read, loader, loadSubpackage } = setup();
    loadSubpackage.mockImplementationOnce(({ fail }) => fail(new Error('offline')));
    show('class_selection');
    await flush();
    show('class_selection');
    expect(loadSubpackage).toHaveBeenCalledOnce();
    expect(read).not.toHaveBeenCalled();
    show('title');
    read.mockRejectedValueOnce(new Error('decode'));
    show('class_selection');
    await flush();
    expect(read).toHaveBeenCalledTimes(4);
    expect(loader.getSingleImage('portrait_maoshanDaoist')).toBeNull();
    show('title');
    show('class_selection');
    await flush();
    expect(read).toHaveBeenCalledTimes(5);
    const image = loader.getSingleImage('portrait_maoshanDaoist');
    expect(image).toBeTruthy();
    drawAsset({ drawImage() { throw new Error('invalid'); } }, image);
    show('title');
    show('class_selection');
    await flush();
    expect(loader.getSingleImage('portrait_maoshanDaoist')).not.toBe(image);
    expect(read).toHaveBeenCalledTimes(6);
    expect(loadSubpackage).toHaveBeenCalledTimes(2);
});

it('两个结算页共用一次分包，切页后只解码仍需的横幅', async () => {
    const { show, read, loader, loadSubpackage, game } = setup();
    game.loadTiles = vi.fn();
    let finish;
    loadSubpackage.mockImplementationOnce(({ success }) => { finish = success; });
    show('game_over');
    show('between_levels');
    expect(read).not.toHaveBeenCalled();
    expect(loadSubpackage).toHaveBeenCalledOnce();
    finish({});
    await flush();
    expect(read).toHaveBeenCalledOnce();
    expect(loader.getSingleImage('banner_shrine')).toBeTruthy();
    expect(loader.getSingleImage('banner_gameover')).toBeNull();
});

it('告警后晚到的四张头像不重新留存，再进选派复用已下载的分包', async () => {
    const { game, show, loader, read, loadSubpackage } = setup();
    const late = [];
    read.mockImplementation(() => new Promise(done => late.push(done)));
    show('class_selection');
    await flush();
    expect(late).toHaveLength(4);
    show('title');
    game.releaseInactiveImages();
    for (const done of late) done({});
    await flush();
    expect([...loader.singleImages.keys()]).toEqual(['title_scroll', 'scroll_title']);
    read.mockResolvedValue({});
    show('class_selection');
    await flush();
    expect(loader.singleImages.size).toBe(6);
    expect(loadSubpackage).toHaveBeenCalledOnce();
});

it('退回卷首且内存告警时，晚到的月庭图不会回填或触发回退地砖', async () => {
    const { game, show, loader, read } = setup();
    const late = [];
    read.mockImplementation(() => new Promise(done => late.push(done)));
    show('energy');
    await flush();
    expect(late).toHaveLength(2);
    show('title');
    game.releaseInactiveImages();
    for (const done of late) done({});
    await flush();
    expect(loader.getSingleImage('moonCourt')).toBeNull();
    expect(loader.getSingleImage('stoneWards')).toBeNull();
    expect(read).toHaveBeenCalledTimes(2);
});

it('旧地砖队列在告警后停止，重入战斗仍能加载月庭', async () => {
    const { game, show, loader, read, loadSubpackage } = setup();
    const late = [];
    game.randomizeTileMaps = vi.fn();
    read.mockRejectedValueOnce(new Error('broken court')).mockResolvedValueOnce({})
        .mockImplementation(() => new Promise(done => late.push(done)));
    show('energy');
    await flush();
    // 两组各四张在解码，另有一张出口。
    expect(late).toHaveLength(9);
    show('title');
    game.releaseInactiveImages();
    for (const done of late) done({});
    await flush();
    expect(late).toHaveLength(9);
    expect(game.randomizeTileMaps).not.toHaveBeenCalled();
    expect(loader.getSingleImage('exit')).toBeNull();
    expect(loader.cacheSets.size).toBe(0);
    read.mockResolvedValue({});
    show('energy');
    await flush();
    expect(loader.getSingleImage('moonCourt')).toBeTruthy();
    expect(loadSubpackage).toHaveBeenCalledOnce();
});

it('同卷复用远景，换卷晚到的旧图不顶替新图，切到异闻后可回收', async () => {
    const { game, show, read, loader, loadSubpackage } = setup();
    game.loadTiles = vi.fn();
    const enter = level => {
        game.imagePage = game.spritePage = null;
        game.gameState.levelIndex = level;
        show('rolling');
    };
    let old;
    read.mockImplementationOnce(() => new Promise(done => { old = done; }));
    enter(1);
    await flush();
    expect(read).toHaveBeenCalledWith('assets/tiles/horizon-1.jpg', 1, expect.any(Function));
    enter(4);
    await flush();
    old({ width: 768, height: 188 });
    await flush();
    expect(loader.getSingleImage('horizon').image.path).toBe('assets/tiles/horizon-2.jpg');
    enter(6);
    expect(read).toHaveBeenCalledTimes(2);
    expect(loadSubpackage).toHaveBeenCalledOnce();
    game.gameState.archive = { region: 3 };
    enter(7);
    game.releaseInactiveImages();
    await flush();
    expect(loader.getSingleImage('horizon')).toBeNull();
    expect(read).toHaveBeenCalledTimes(2);
});

it('远景加载失败不阻止月庭，内存告警后回菜单不回填迟到的图', async () => {
    const { game, show, read, loader } = setup();
    game.gameState.levelIndex = 10;
    let late;
    read.mockImplementation(async path => {
        if (path.includes('horizon-')) {
            if (!game.retry) throw new Error('decorative');
            return new Promise(resolve => { late = resolve; });
        }
        return { path };
    });
    show('energy');
    await flush();
    expect(loader.getSingleImage('horizon')).toBeNull();
    expect(loader.getSingleImage('moonCourt')).toBeTruthy();
    game.retry = true;
    game.spritePage = null;
    show('rolling');
    await flush();
    show('title');
    game.releaseInactiveImages();
    late({ width: 768, height: 188 });
    await flush();
    expect(loader.getSingleImage('horizon')).toBeNull();
});

function enterFloor({ game, show }, level, archive = null) {
    game.imagePage = game.spritePage = null;
    game.gameState.levelIndex = level;
    game.gameState.archive = archive;
    show('energy');
    return flush();
}

it.each([false, true])('主卷随卷换庭，石障只解码一次，异闻保持月庭备用（网页 %s）', async web => {
    const scene = setup(undefined, web);
    const { loader, read, game } = scene;
    const expected = ['moon-court', 'court-jade', 'court-lotus', 'court-stars', 'court-dragon'];
    for (const [index, floor] of [1, 4, 7, 10, 12].entries()) {
        await enterFloor(scene, floor);
        const ground = loader.getSingleImage('moonCourt');
        expect(ground.path).toBe(`assets/tiles/${expected[index]}.jpg`);
        await enterFloor(scene, floor === 12 ? 12 : floor + 1);
        expect(loader.getSingleImage('moonCourt')).toBe(ground);
    }
    await enterFloor(scene, 12, { region: 3 });
    expect(loader.getSingleImage('moonCourt').path).toBe('assets/tiles/moon-court.jpg');
    expect(read.mock.calls.filter(([p]) => p.includes('stone-wards'))).toHaveLength(1);
    expect(read.mock.calls.filter(([p]) => p.includes('court'))).toHaveLength(6);
    expect(game.renderer.gridDirty).toBe(true);
});

it('跨卷时旧庭迟到不覆盖新图，迟到的错误也不触发备用图', async () => {
    const scene = setup();
    const { loader, read } = scene;
    let resolveOld, rejectOld;
    read.mockImplementation(async path => {
        if (path.includes('jade')) return new Promise(resolve => { resolveOld = resolve; });
        if (path.includes('lotus')) return new Promise((_, reject) => { rejectOld = reject; });
        return { path };
    });
    await enterFloor(scene, 4);
    await enterFloor(scene, 7);
    await enterFloor(scene, 10);
    resolveOld({});
    rejectOld(new Error('interrupted'));
    await flush();
    expect(loader.getSingleImage('moonCourt').path).toContain('court-stars');
    expect(read.mock.calls.some(([p]) => p.includes('moon-court'))).toBe(false);
});

it('缺分卷画时退回月庭，不在切换回合时重复请求，换层再试', async () => {
    const scene = setup();
    const { loader, read, show } = scene;
    read.mockRejectedValueOnce(new Error('lost'));
    await enterFloor(scene, 4);
    expect(loader.getSingleImage('moonCourt').path).toContain('moon-court');
    show('player_action');
    await flush();
    expect(read.mock.calls.filter(([p]) => p.includes('court-jade'))).toHaveLength(1);
    await enterFloor(scene, 5);
    expect(loader.getSingleImage('moonCourt').path).toContain('court-jade');
    expect(read.mock.calls.filter(([p]) => p.includes('stone-wards'))).toHaveLength(1);
});

it('留在卷首切到前后台后只补失效图片，重复 onShow 和同页每帧不触发重读', async () => {
    const { game, show, read, loader } = setup();
    game.gameState.animationManager = { animations: [] };
    game.inputManager = { cancelTouch: vi.fn() };
    game.audioManager.setHidden = vi.fn();
    show('title');
    const old = loader.getSingleImage('title_scroll');
    const good = loader.getSingleImage('scroll_title');
    drawAsset({ drawImage() { throw new Error('invalid'); } }, old);
    game.setHidden(false);
    show('title');
    expect(read).not.toHaveBeenCalled();
    game.setHidden(true);
    game.setHidden(false);
    show('title');
    await flush();
    expect(loader.getSingleImage('title_scroll')).not.toBe(old);
    expect(loader.getSingleImage('scroll_title')).toBe(good);
    show('title');
    expect(read).toHaveBeenCalledOnce();
});

it('四门骰盘与地砖同包。异闻换门派只换一幅，迟到的旧图不能顶替', async () => {
    const { game, show, read, loader, loadSubpackage } = setup();
    game.loadTiles = vi.fn();
    game.gameState.archive = { region: 2 };
    const enter = id => {
        game.imagePage = game.spritePage = null;
        game.gameState.player.class = id;
        show('rolling');
    };
    let finish;
    read.mockImplementationOnce(() => new Promise(done => { finish = done; }));
    enter('swordMaster');
    await flush();
    enter('maoshanDaoist');
    await flush();
    finish({ path: 'old' });
    await flush();
    const tray = () => loader.getSingleImage('diceTray');
    expect(tray().image.path).toBe('assets/tiles/tray-maoshan-daoist.jpg');
    enter('maoshanDaoist');
    enter('xingtianWarrior');
    await flush();
    expect(tray().image.path).toBe('assets/tiles/tray-xingtian-warrior.jpg');
    enter('geomancer');
    await flush();
    expect(tray().image.path).toBe('assets/tiles/tray-geomancer.jpg');
    expect(loadSubpackage).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledTimes(4);
});

it.each([[1, 'paperReader'], [13, 'paperBoat']])('第 %i 局仅在翻画角时解码，快速揭开不重复读，回到目录即释放', async (page, image) => {
    const { game, show, read, loader, loadSubpackage } = setup();
    const ui = game.gameState.ui;
    const book = { kind: 'schoolBook', page, classes: ['swordMaster', 'maoshanDaoist'] };
    ui.dialog = book;
    show('title');
    await flush();
    expect(read).toHaveBeenCalledTimes(2);
    ui.dialog = { ...book, reader: 1 };
    show('title');
    ui.dialog.reader = 2;
    show('title');
    await flush();
    expect(loadSubpackage).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledTimes(3);
    const key = 'portrait_' + image;
    expect(loader.getSingleImage(key).path).toBe('assets/ui/portraits/' + key + '.jpg');
    ui.dialog = { ...book, directory: true };
    show('title');
    await flush();
    expect(read).toHaveBeenCalledTimes(3);
    expect(loader.getSingleImage(key)).toBeNull();
});
