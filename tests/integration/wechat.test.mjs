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
    const [tiles] = json('game.json').subpackages;
    expect(tiles.name).toBe('tiles');
    expect(existsSync(tiles.root + '/game.js')).toBe(true);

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

it('无 DOM 和离屏画布时只创建一个主画布，加载全部图片与分包', async () => {
    const images = new Set();
    const labels = [];
    const context = {
        save: noop, restore: noop, setTransform: noop, translate: noop, scale: noop,
        rotate: noop, fillRect: noop, strokeRect: noop, beginPath: noop, closePath: noop,
        moveTo: noop, lineTo: noop, stroke: noop, fill: noop, drawImage: noop, clearRect: noop,
        fillText: text => labels.push(text), measureText: text => ({ width: text.length * 16 })
    };
    const createCanvas = vi.fn(() => ({ getContext: () => context, requestAnimationFrame: noop }));
    const loadSubpackage = vi.fn(({ success }) => success({}));
    mockGame({
        createCanvas, loadSubpackage,
        getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 667, pixelRatio: 2 }),
        getStorageSync: () => '',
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
    expect(loadSubpackage).toHaveBeenCalledWith(expect.objectContaining({ name: 'tiles' }));
    expect(images.size).toBe(169);
    expect([...images].filter(path => !existsSync(path))).toEqual([]);
    expect(game.gameState.tileSetSizes).toEqual({ floor: 16, obstacle: 16 });
    expect(game.spriteAnimationManager.spriteCache.size).toBe(8);
});
