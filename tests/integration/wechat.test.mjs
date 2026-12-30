// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import Main from '../../js/main.js';
import { AudioManager } from '../../js/AudioManager.js';
import { GameConfig } from '../../js/GameConfig.js';
import { spriteManifest, tileManifest } from '../../js/AssetManifests.js';
import { createImage, isWeChatGame, readValue, writeValue } from '../../js/Platform.js';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const noop = () => {};
const mockGame = api => vi.stubGlobal('wx', { createCanvas: noop, ...api });

afterEach(() => vi.unstubAllGlobals());

it('小游戏配置与仓库内的资源清单一致', () => {
    const template = json('project.config.example.json');
    expect(template.compileType).toBe('game');
    expect(template).not.toHaveProperty('appid');
    const packages = json('game.json').subpackages;
    expect(Object.fromEntries(packages.map(pkg => [pkg.name, pkg.root]))).toMatchObject({
        tiles: 'assets/tiles', tales: 'assets/tales', portraits: 'assets/ui/portraits', banners: 'assets/ui/banners'
    });
    for (const pkg of packages) expect(existsSync(pkg.root + '/game.js')).toBe(true);

    for (const type of ['adventurer', 'monster']) {
        for (const dir of readdirSync('assets/sprites/' + type, { withFileTypes: true })) {
            if (!dir.isDirectory()) continue;
            const { animations, basePath } = spriteManifest(type, dir.name);
            expect(animations).toEqual(json(basePath + '/sprite-manifest.json').animations);
        }
    }
    for (const dir of ['dungeon_tiles', 'obstacles']) {
        const { basePath, tiles } = tileManifest(dir);
        expect(tiles).toEqual(json(basePath + '/tile-manifest.json').tiles.map(({ id, file }) => ({ id, file })));
    }
});

it('微信网页 SDK 不改变浏览器的图片与存储接口', () => {
    const storage = new Map([['rsep_audio_muted', '1']]);
    vi.stubGlobal('wx', {});
    vi.stubGlobal('Image', class BrowserImage {});
    vi.stubGlobal('localStorage', {
        getItem: key => storage.get(key),
        setItem: (key, value) => storage.set(key, value)
    });

    expect(isWeChatGame()).toBe(false);
    expect(createImage()).toBeInstanceOf(Image);
    expect(readValue('rsep_audio_muted')).toBe('1');
    writeValue('rsep_audio_muted', '0');
    expect(storage.get('rsep_audio_muted')).toBe('0');
});

it('画面和坐标映射使用同一块安全区', () => {
    for (const [width, height, dpr, top, bottom] of [
        [375, 667, 2, 55, 667], [390, 844, 3, 93, 810],
        [320, 568, 2, 47, 568], [768, 1024, 2, 46, 1004]
    ]) {
        mockGame({
            getWindowInfo: () => ({
                windowWidth: width, windowHeight: height, pixelRatio: dpr,
                safeArea: { top: 20, bottom, left: 0, right: width }
            }),
            getMenuButtonBoundingClientRect: () => ({ bottom: top })
        });
        const game = Object.create(Main.prototype);
        game.canvas = {};
        game.syncWeChatCanvasSize();
        game.updateViewport();
        const { scale, offsetX, offsetY } = game.viewport;
        expect(offsetY).toBeGreaterThan(top);
        expect(offsetY + scale * GameConfig.DESIGN_HEIGHT).toBeLessThanOrEqual(bottom + 0.51);
        expect(offsetX).toBeGreaterThanOrEqual(0);
        expect(offsetX + scale * GameConfig.DESIGN_WIDTH).toBeLessThanOrEqual(width + 0.51);
        expect(game.canvas).toMatchObject({ width: width * dpr, height: height * dpr });
        const point = game.transformToVirtual(offsetX + scale * 581, offsetY + scale * 67);
        expect(point.x).toBeCloseTo(581);
        expect(point.y).toBeCloseTo(67);
    }
});

it('战绩与静音设置不覆盖旧存档', () => {
    const store = new Map([['rsep_best_record_v1', 'old'], ['rsep_audio_muted', '1'], ['save', 'existing']]);
    mockGame({
        getStorageSync: key => store.get(key),
        setStorageSync: (key, value) => store.set(key, value)
    });
    const game = Object.create(Main.prototype);
    const record = { ...game.loadBestRecord(), bestFloor: 7 };
    game.gameState = { bestRecord: record };
    game.saveBestRecord();
    expect(game.loadBestRecord()).toEqual(record);

    const audio = new AudioManager();
    expect(audio.muted).toBe(false);
    audio.toggleMute();
    expect(new AudioManager().muted).toBe(true);
    expect(store.get('save')).toBe('existing');
    expect(store.get('rsep_best_record_v1')).toBe('old');
    expect(store.get('rsep_audio_muted')).toBe('1');
    expect(store.size).toBe(5);
});

it('精简音频接口支持同步暂停、恢复与静音', () => {
    const start = vi.fn();
    const context = {
        state: 'suspended', currentTime: 0, sampleRate: 22050, destination: {},
        resume() { this.state = 'running'; },
        suspend() { this.state = 'suspended'; },
        createGain: () => ({ gain: { value: 0 }, connect: noop }),
        createBuffer: (_, length) => ({ getChannelData: () => new Float32Array(length) }),
        createBufferSource: () => ({ connect: noop, start })
    };
    mockGame({ createWebAudioContext: () => context, getStorageSync: () => '', setStorageSync: noop });
    const audio = new AudioManager();
    audio.play('click');
    expect(context.state).toBe('running');
    audio.setHidden(true);
    audio.play('click');
    expect(context.state).toBe('suspended');
    expect(start).toHaveBeenCalledTimes(1);
    audio.setHidden(false);
    audio.play('click');
    expect(start).toHaveBeenCalledTimes(2);
    audio.toggleMute();
    expect(audio.masterGain.gain.value).toBe(0);
});

it('无 DOM 和离屏画布时只创建一个主画布，封面与按需阶段总共加载全部图片', async () => {
    const images = new Set();
    const labels = [];
    let firstDraw;
    const context = {
        save: noop, restore: noop, setTransform: noop, translate: noop, scale: noop,
        rotate: noop, fillRect: noop, strokeRect: noop, beginPath: noop, closePath: noop,
        moveTo: noop, lineTo: noop, stroke: noop, fill: noop, drawImage: noop, clearRect: noop,
        fillText: text => {
            if (!firstDraw) firstDraw = [...images];
            labels.push(text);
        },
        measureText: text => ({ width: text.length * 16 })
    };
    const createCanvas = vi.fn(() => ({ getContext: () => context, requestAnimationFrame: noop }));
    const loadSubpackage = vi.fn(({ success }) => success({}));
    mockGame({
        createCanvas, loadSubpackage,
        getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 667, pixelRatio: 2 }),
        getStorageSync: () => '', setStorageSync: noop,
        onTouchStart: noop, onTouchMove: noop, onTouchEnd: noop, onTouchCancel: noop,
        createImage: () => ({
            set src(path) {
                images.add(path);
                this.onload();
            }
        })
    });

    const game = new Main();
    await new Promise(done => setImmediate(done));
    expect(game.gameState.phase).toBe('title');
    expect(labels).toContain('画 中 诡 事 录');
    expect(createCanvas).toHaveBeenCalledTimes(1);
    expect(firstDraw).toEqual(['assets/ui/title_scroll.jpg']);
    expect([...images]).toEqual(['assets/ui/title_scroll.jpg', 'assets/ui/scroll-title.png']);
    expect(loadSubpackage).not.toHaveBeenCalled();
    game.renderer.render = noop;
    game.openMenu('class_selection');
    game.loop();
    await new Promise(done => setImmediate(done));
    expect(images.size).toBe(54);
    expect([...images].some(path => path.includes('/monster/') || path.includes('/hit_'))).toBe(false);
    expect([...images].filter(path => path.includes('/ui/portraits/'))).toHaveLength(4);
    expect(loadSubpackage.mock.calls.map(([pkg]) => pkg.name)).toEqual(['portraits']);
    game.verifyAndSelectClass('swordMaster');
    game.loop();
    await new Promise(done => setImmediate(done));
    expect(images.size).toBe(78);
    expect([...images].filter(path => path.includes('/giant-scorpion/'))).toHaveLength(16);
    expect([...images].filter(path => path.includes('/sword-master/'))).toHaveLength(16);
    expect(loadSubpackage).toHaveBeenCalledWith(expect.objectContaining({ name: 'tiles' }));
    for (const phase of ['between_levels', 'game_over', 'victory', 'title', 'between_levels']) {
        game.gameState.phase = phase;
        game.loop();
        await new Promise(done => setImmediate(done));
    }
    expect(loadSubpackage.mock.calls.map(([pkg]) => pkg.name)).toEqual(['portraits', 'tiles', 'banners']);
    expect(images.size).toBe(81);
    expect([...images].filter(path => path.includes('/ui/banners/'))).toHaveLength(3);
    expect([...images].filter(path => path.includes('/tiles/')).sort()).toEqual([
        'assets/tiles/horizon-1.jpg', 'assets/tiles/moon-court.jpg', 'assets/tiles/stone-wards.png',
        'assets/tiles/tray-sword-master.jpg'
    ]);
    expect([...images].filter(path => !existsSync(path))).toEqual([]);
    expect(game.imageLoader.getSingleImage('moonCourt')).toBeTruthy();
    expect(game.imageLoader.getSingleImage('stoneWards')).toBeTruthy();
    expect(game.spriteAnimationManager.spriteCache.size).toBe(5);
});

it.each(['moon-court.jpg', 'stone-wards.png'])('月庭 %s 加载失败，两张图都不使用，完整回退到原地砖', async file => {
    const game = Object.create(Main.prototype);
    game.gameState = {};
    game.renderer = { gridDirty: false };
    game.randomizeTileMaps = vi.fn();
    const exit = {};
    const single = vi.fn();
    game.imageLoader = {
        loadSubpackage: vi.fn(),
        loadImage: async path => {
            if (path.endsWith(file)) throw new Error('invalid image');
            return path.endsWith('exit.png') ? exit : {};
        },
        setSingleImage: single,
        preloadTiles: async ({ tiles }) => ({ ids: tiles.map(t => t.id), loaded: tiles.length })
    };
    await game.loadTiles();
    expect(game.renderer.gridDirty).toBe(true);
    expect(game.randomizeTileMaps).toHaveBeenCalledOnce();
    expect(single).toHaveBeenCalledOnce();
    expect(single).toHaveBeenCalledWith('exit', exit);
    expect(game.gameState.tileSetSizes).toEqual({ floor: 16, obstacle: 16 });
});

it('微信地砖分包超时保留棋盘，回到前台或进层只补一次，不并发重试', async () => {
    const game = Object.create(Main.prototype);
    game.isWeChatGame = true;
    game.gameState = { ui: {}, animationManager: { animations: [] } };
    game.spriteAnimationManager = {};
    game.audioManager = { setHidden: noop };
    game.inputManager = { cancelTouch: noop };
    const loadSubpackage = vi.fn().mockRejectedValue(new Error('network'));
    game.imageLoader = { loadSubpackage };
    const warn = vi.spyOn(console, 'warn').mockImplementation(noop);
    try {
        await game.loadTiles();
        expect(warn).toHaveBeenCalledOnce();
        expect(loadSubpackage).toHaveBeenCalledOnce();
        game.setHidden(true);
        game.setHidden(false);
        game.setHidden(false);
        await new Promise(done => setImmediate(done));
        game.setHidden(true);
        game.setHidden(false);
        expect(loadSubpackage).toHaveBeenCalledTimes(2);
    } finally {
        warn.mockRestore();
    }
});

it.each(['practice', 'riddle', 'bestiary'])('跳过选派直达 %s 也会按需准备画面，只加载一次', page => {
    class TestGame extends Main {
        loadUiImage() {}
        loadSprites() { this.sprites = (this.sprites || 0) + 1; }
        loadTiles() { this.tiles = (this.tiles || 0) + 1; }
    }
    const ctx = new Proxy({}, { get: (o, key) => o[key] ?? noop });
    mockGame({
        createCanvas: () => ({ getContext: () => ctx, requestAnimationFrame: noop }),
        getStorageSync: () => '', setStorageSync: noop
    });
    const game = new TestGame();
    game.renderer.render = noop;
    game.journeys.images.open = noop;
    expect(game.sprites).toBeUndefined();
    if (page === 'practice') game.startPractice();
    else if (page === 'riddle') {
        game.journeys.open();
        game.loop();
        expect(game.sprites).toBeUndefined();
        game.journeys.playRiddle(386);
    } else {
        game.setHelp(true);
        game.loop();
        expect(game.sprites).toBeUndefined();
        game.gameState.ui.helpTab = 'bestiary';
    }
    game.loop();
    game.loop();
    expect(game.sprites).toBe(1);
    expect(game.tiles).toBe(page === 'bestiary' ? undefined : 1);
});

it('微信内存告警优先释放非当前画面，返回对应场景才重新载入', () => {
    let warning;
    const ctx = new Proxy({}, { get: (o, key) => o[key] ?? noop });
    mockGame({
        createCanvas: () => ({ getContext: () => ctx, requestAnimationFrame: noop }),
        getStorageSync: () => '', setStorageSync: noop,
        onMemoryWarning(fn) { warning = fn; }
    });
    class CacheGame extends Main {
        loadUiImage(key) { this.imageLoader.setSingleImage(key, {}); }
        loadSprites() {}
        loadTiles() {
            this.imageLoader.setSingleImage('moonCourt', {});
            this.imageLoader.setSingleImage('stoneWards', {});
        }
    }
    const game = new CacheGame();
    game.renderer.render = noop;
    game.audioManager.releaseCache = vi.fn();
    const state = game.gameState;
    const images = game.imageLoader.singleImages;
    game.openMenu('class_selection');
    game.loop();
    expect(images.has('portrait_swordMaster')).toBe(true);
    warning();
    expect(images.has('portrait_swordMaster')).toBe(true);
    game.verifyAndSelectClass('swordMaster');
    game.loop();
    const board = game.renderer.staticCanvas = {};
    images.set('ground', {});
    images.set('letter', {});
    const saved = state.checkpoint;
    warning();
    expect(state.checkpoint).toBe(saved);
    expect(game.renderer.staticCanvas).toBe(board);
    expect([...images.keys()]).toEqual(['moonCourt', 'stoneWards']);
    game.openMenu('title');
    game.loop();
    warning();
    expect([...images.keys()]).toEqual(['title_scroll', 'scroll_title']);
    expect(game.renderer.staticCanvas).toBeNull();
    expect(game.audioManager.releaseCache).toHaveBeenCalledTimes(3);
    game.enterFloor(saved);
    game.loop();
    expect(images.has('moonCourt')).toBe(true);
    expect(images.has('stoneWards')).toBe(true);
});

it('地砖两次断线后仅换战场再试，帮助、回合和单次前后台切换不额外下载', async () => {
    const game = Object.create(Main.prototype);
    const failed = () => Promise.reject(new Error('offline'));
    const loadSubpackage = vi.fn().mockImplementationOnce(failed).mockImplementationOnce(failed).mockResolvedValue();
    const images = new Map();
    const state = { phase: 'energy', monsters: [], player: {}, ui: {}, animationManager: { animations: [] } };
    Object.assign(game, {
        gameState: state, renderer: {}, spriteAnimationManager: {}, isWeChatGame: true,
        imageLoader: {
            loadSubpackage, loadImage: async path => path,
            setSingleImage: (key, image) => images.set(key, image)
        },
        audioManager: { setHidden: noop }, inputManager: { cancelTouch: noop },
        loadSprites: noop, loadHorizon: noop, loadUiImage: noop
    });
    const flush = () => new Promise(done => setImmediate(done));
    const warn = vi.spyOn(console, 'warn').mockImplementation(noop);
    try {
        game.prepareImages();
        await flush();
        game.setHidden(true);
        game.setHidden(false);
        await flush();
        state.phase = 'adventurer';
        game.prepareImages();
        state.ui.showHelpModal = true;
        state.ui.helpTab = 'bestiary';
        game.prepareImages();
        state.ui.showHelpModal = false;
        game.prepareImages();
        game.setHidden(true);
        game.setHidden(false);
        expect(loadSubpackage).toHaveBeenCalledTimes(2);
        expect(images.size).toBe(0);
        state.phase = 'archive';
        game.prepareImages();
        state.phase = 'energy';
        game.prepareImages();
        await flush();
        expect(images.get('moonCourt')).toContain('moon-court');
        expect(images.get('stoneWards')).toContain('stone-wards');
        game.imagePage = game.spritePage = null;
        game.prepareImages();
        expect(loadSubpackage).toHaveBeenCalledTimes(3);
        expect(game.renderer.gridDirty).toBe(true);
    } finally {
        warn.mockRestore();
    }
});
