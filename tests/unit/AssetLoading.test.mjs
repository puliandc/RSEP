import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../js/core/EventBus.js';
import { spriteManifest } from '../../js/AssetManifests.js';
import { ImageLoader } from '../../js/ImageLoader.js';
import { SpriteAnimationManager } from '../../js/SpriteAnimationManager.js';

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('微信资源加载与降级', () => {
    it('H5 中只有 wx.createImage 时仍使用浏览器 Image', async () => {
        vi.stubGlobal('wx', { createImage: vi.fn() });
        vi.stubGlobal('Image', class BrowserImage {
            set src(path) { this.onload(); }
        });
        const loader = new ImageLoader();
        await expect(loader.loadImage('title.jpg')).resolves.toBeInstanceOf(Image);
        expect(wx.createImage).not.toHaveBeenCalled();
    });

    it('默认单图超时 5 秒，分包可继续等到 10 秒', async () => {
        vi.useFakeTimers();
        vi.stubGlobal('wx', {
            createCanvas: vi.fn(), createImage: () => ({}), loadSubpackage: vi.fn()
        });
        const loader = new ImageLoader();
        const image = loader.loadImage('title.jpg');
        const tiles = loader.loadSubpackage('tiles');
        const imageTimeout = expect(image).rejects.toThrow('Timed out loading title.jpg');
        const packageTimeout = expect(tiles).rejects.toThrow('Timed out loading package:tiles');

        await vi.advanceTimersByTimeAsync(4999);
        expect(loader.loadImage('title.jpg')).toBe(image);
        await vi.advanceTimersByTimeAsync(1);
        await imageTimeout;
        await vi.advanceTimersByTimeAsync(4999);
        expect(loader.loadSubpackage('tiles')).toBe(tiles);
        await vi.advanceTimersByTimeAsync(1);
        await packageTimeout;
        expect(vi.getTimerCount()).toBe(0);
    });

    it('合并并发分包请求，超时后忽略迟到的回调并允许重新请求', async () => {
        vi.useFakeTimers();
        const loadSubpackage = vi.fn();
        vi.stubGlobal('wx', { createCanvas: vi.fn(), loadSubpackage });
        const loader = new ImageLoader(null, 30);

        const first = loader.loadSubpackage('tiles');
        expect(loader.loadSubpackage('tiles')).toBe(first);
        const timeout = expect(first).rejects.toThrow('Timed out');
        await vi.advanceTimersByTimeAsync(30);
        await timeout;

        const retry = loader.loadSubpackage('tiles');
        loadSubpackage.mock.calls[0][0].success('late');
        loadSubpackage.mock.calls[1][0].success('ready');
        await expect(retry).resolves.toBe('ready');
        expect(loadSubpackage).toHaveBeenCalledTimes(2);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('无分包接口可直接读资源，微信缺少图片能力时不调用 DOM', async () => {
        vi.stubGlobal('wx', { createCanvas: vi.fn() });
        vi.stubGlobal('Image', vi.fn());
        const loader = new ImageLoader();
        await loader.loadSubpackage('tiles');
        await expect(loader.loadImage('tile.jpg')).rejects.toThrow('wx.createImage');
        expect(Image).not.toHaveBeenCalled();
    });

    it('图片没有回调时结束等待，迟到的错误不会发起重试', async () => {
        vi.useFakeTimers();
        const image = {};
        const loader = new ImageLoader(null, 40);
        const create = vi.spyOn(loader, 'createImage').mockReturnValue(image);

        const request = loader.loadImage('idle.png');
        const lateError = image.onerror;
        expect(loader.loadImage('idle.png')).toBe(request);
        const timeout = expect(request).rejects.toThrow('Timed out');
        await vi.advanceTimersByTimeAsync(40);
        await timeout;
        lateError();
        expect(image.onload).toBeNull();
        expect(create).toHaveBeenCalledOnce();
    });

    it('收到 onload 但宽度为零的图片不算加载成功', async () => {
        const image = { width: 0, height: 100 };
        const loader = new ImageLoader();
        vi.spyOn(loader, 'createImage').mockReturnValue(image);

        const request = loader.loadImage('broken.png', 0);
        image.onload();
        await expect(request).rejects.toThrow('Failed to load broken.png');
    });

    it('只返回可用地砖编号，失败也计入进度，重试成功后清除失败标记', async () => {
        const bus = new EventBus();
        const progress = vi.fn();
        const complete = vi.fn();
        bus.on('TILE_LOADING_PROGRESS', progress);
        bus.on('TILE_LOADING_COMPLETE', complete);
        const loader = new ImageLoader(bus);
        const manifest = { tiles: [{ id: 2, file: 'a.jpg' }, { id: 7, file: 'b.jpg' }] };
        const options = { cacheKey: 'floor', concurrency: 2 };
        vi.spyOn(loader, 'loadImage').mockRejectedValueOnce(new Error('missing')).mockResolvedValue({});

        const result = await loader.preloadTiles(manifest, options);
        expect(result).toEqual({ set: 'floor', loaded: 1, failed: 1, total: 2, ids: [7] });
        expect(progress.mock.calls.map(([data]) => data.current)).toEqual([1, 2]);
        expect(complete).toHaveBeenCalledWith(result);
        expect(loader.getImage(2, 'floor')).toBeNull();

        const retry = await loader.preloadTiles(manifest, options);
        expect(retry.ids).toEqual([2, 7]);
        expect(loader.getTileCache('floor').failed.size).toBe(0);
    });

    it('优先按角色顺序加载待机动作，限流时一张慢图不阻塞其余角色', async () => {
        vi.useFakeTimers();
        const manager = new SpriteAnimationManager();
        const manifests = Array.from({ length: 8 }, (_, i) => spriteManifest('test', 'role' + i));
        const { idle, ...actions } = manifests[0].animations;
        manifests[0].animations = { ...actions, idle };
        const requested = [];
        let active = 0;
        let peak = 0;
        vi.spyOn(manager, 'loadFrameImage').mockImplementation(async path => {
            requested.push(path);
            peak = Math.max(peak, ++active);
            const slow = path.endsWith('role0/idle_0.png');
            await new Promise(resolve => setTimeout(resolve, slow ? 50 : 1));
            active--;
            if (slow) throw new Error('timeout');
            return { path };
        });

        const loading = manager.loadSpriteManifest(manifests);
        const idlePaths = manifests.flatMap(sprite => idle.map(file => sprite.basePath + '/' + file));
        expect(requested).toEqual(idlePaths.slice(0, 12));
        await vi.advanceTimersByTimeAsync(1);
        expect(manager.playAnimation('hero', 'role1', 'idle')).toBe(true);
        await vi.advanceTimersByTimeAsync(39);
        expect(requested.slice(0, 32)).toEqual(idlePaths);
        for (const { name } of manifests.slice(1)) expect(manager.spriteCache.get(name).size).toBe(4);
        expect(active).toBe(1);

        await vi.runAllTimersAsync();
        expect(await loading).toEqual({ total: 8, loaded: 7, partial: 1, failed: 0 });
        expect(manager.spriteCache.get('role0').get('idle')).toHaveLength(3);
        expect(requested).toHaveLength(128);
        expect(peak).toBe(12);
    });

    it('分批统计完整、缺帧和不可用精灵，保留可显示的帧', async () => {
        const bus = new EventBus();
        const complete = vi.fn();
        const loaded = vi.fn();
        bus.on('SPRITE_LOADING_COMPLETE', complete);
        bus.on('SPRITE_LOADED', loaded);
        const manager = new SpriteAnimationManager(bus);
        vi.spyOn(manager, 'loadFrameImage').mockImplementation(async path => {
            if (path === 'bad.png') throw new Error('decode');
            return { path };
        });
        await manager.loadSpriteManifest({ name: 'earlier', animations: { idle: ['ok.png'] } });
        complete.mockClear();
        loaded.mockClear();

        const result = await manager.loadSpriteManifest([
            { name: 'hero', animations: { idle: ['ok.png'] } },
            { name: 'enemy', animations: { idle: ['bad.png', 'ok.png'] } },
            { name: 'boss', animations: { idle: ['bad.png'], move: ['move.png'] } },
            { name: 'missing', animations: { idle: ['bad.png'] } }
        ]);

        expect(result).toEqual({ loaded: 1, partial: 2, failed: 1, total: 4 });
        expect(complete).toHaveBeenCalledOnce();
        expect(loaded).toHaveBeenCalledOnce();
        expect(manager.spriteCache.has('missing')).toBe(false);
        expect(manager.playAnimation(1, 'enemy', 'idle')).toBe(true);
        expect(manager.getCurrentFrame(1, 0, 0)).toEqual({ path: 'ok.png' });
        expect(manager.playAnimation(2, 'boss', 'idle')).toBe(true);
        expect(manager.getCurrentFrame(2, 0, 0)).toEqual({ path: 'move.png' });
    });

    it('离屏处理不可用时直接保留原图，不另建主画布', async () => {
        const createCanvas = vi.fn();
        vi.stubGlobal('wx', {
            createCanvas,
            createOffscreenCanvas: () => { throw new Error('unsupported'); }
        });
        const image = { width: 100, height: 100 };
        const manager = new SpriteAnimationManager();
        vi.spyOn(manager.imageLoader, 'loadImage').mockResolvedValue(image);
        await expect(manager.loadFrameImage('frame.jpg')).resolves.toBe(image);
        expect(createCanvas).not.toHaveBeenCalled();
    });
});
