import { afterEach, describe, expect, it, vi } from 'vitest';
import { SpriteAnimationManager } from '../../js/SpriteAnimationManager.js';
import { CLASS_SPRITE_MAP, MONSTER_SPRITE_MAP, spriteManifest } from '../../js/AssetManifests.js';
import { EventBus } from '../../js/core/EventBus.js';
import { drawAsset } from '../../js/render/drawAsset.js';

const heroes = Object.values(CLASS_SPRITE_MAP);
const enemies = Object.values(MONSTER_SPRITE_MAP);
const first = { player: heroes[0], monsters: [enemies[0], enemies[0]] };
const last = { player: heroes[3], monsters: [enemies[3]] };
const image = path => ({ path, width: 100, height: 100 });

function setup(load = async path => image(path)) {
    const bus = new EventBus();
    const manager = new SpriteAnimationManager(bus);
    const request = vi.spyOn(manager, 'loadFrameImage').mockImplementation(load);
    return { manager, request, bus };
}

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('精灵随画面准备', () => {
    it('选派四门派优先当前门派，首战只补所选受击和一套蝎子，重开不重读', async () => {
        const { manager, request } = setup();
        await manager.prepareSprites({ selected: heroes[3] });
        expect(request).toHaveBeenCalledTimes(48);
        expect(request.mock.calls[0][0]).toContain('/geomancer/idle_0.png');
        for (const hero of heroes) {
            expect([...manager.spriteCache.get(hero).keys()]).toEqual(['idle', 'move', 'attack']);
        }
        const idle = manager.spriteCache.get(first.player).get('idle');
        expect(await manager.prepareSprites(first)).toEqual({ total: 2, loaded: 2, partial: 0, failed: 0 });
        expect(manager.spriteCache.get(first.player).get('idle')).toBe(idle);
        expect(manager.playAnimation('player', first.player, 'hit')).toBe(true);
        await manager.prepareSprites(first);
        expect(request).toHaveBeenCalledTimes(68);
        expect(new Set(request.mock.calls.map(([path]) => path)).size).toBe(68);
        expect(request.mock.calls.every(([, needed]) => typeof needed === 'function')).toBe(true);
    });

    it('图鉴只预取四种怪物待机，覆盖战场时仍保留本层动作，回标题收到告警才清空', async () => {
        const { manager, request } = setup();
        await manager.prepareSprites({ bestiary: true });
        expect(request).toHaveBeenCalledTimes(16);
        for (const id of enemies) expect([...manager.spriteCache.get(id).keys()]).toEqual(['idle']);
        await manager.prepareSprites({ ...first, bestiary: true });
        expect(request).toHaveBeenCalledTimes(44);
        manager.playAnimation('player', first.player, 'move');
        manager.releaseInactiveSprites();
        expect(manager.getCurrentFrame('player', 0, 0).path).toContain('move_0');
        await manager.prepareSprites(first);
        manager.releaseInactiveSprites();
        expect(manager.spriteCache.size).toBe(2);
        await manager.prepareSprites();
        expect(manager.spriteCache.size).toBe(2);
        manager.releaseInactiveSprites();
        expect(manager.spriteCache.size).toBe(0);
        expect(manager.animations.size).toBe(0);
        await manager.prepareSprites(first);
        expect(request).toHaveBeenCalledTimes(76);
    });

    it('续末层首批就请求风水师与龙，忽略无动画的异闻精怪，怪物待机不重复加载', async () => {
        const { manager, request } = setup();
        const pending = manager.prepareSprites({ ...last, monsters: [null, 'spirit', ...last.monsters] });
        expect(request.mock.calls.map(([path]) => path.split('/')[3])).toEqual([
            ...Array(4).fill('geomancer'), ...Array(4).fill('dragon')
        ]);
        await pending;
        expect(request).toHaveBeenCalledTimes(32);
        await manager.prepareSprites({ ...last, bestiary: true });
        await manager.prepareSprites(last);
        expect(request).toHaveBeenCalledTimes(44);
    });

    it('一张慢图不妨碍其余待机图先出现，补齐后原位恢复清单帧序', async () => {
        vi.useFakeTimers();
        const { manager, bus } = setup(async path => {
            if (path.endsWith('/idle_0.png')) await new Promise(done => setTimeout(done, 100));
            return image(path);
        });
        bus.on('SPRITE_ANIMATION_PARTIAL', ({ spriteId, animationName }) => {
            if (animationName === 'idle') manager.playAnimation('player', spriteId, 'idle');
        });
        const pending = manager.prepareSprites({ player: first.player });
        await vi.advanceTimersByTimeAsync(1);
        const early = manager.animations.get('player');
        expect(manager.getCurrentFrame('player', 0, 0).path).toContain('idle_1');
        await vi.advanceTimersByTimeAsync(99);
        await pending;
        expect(manager.animations.get('player')).toBe(early);
        expect(early.frames.map(im => im.path.split('/').pop())).toEqual([
            'idle_0.png', 'idle_1.png', 'idle_2.png', 'idle_3.png'
        ]);
        expect(early.frames).toBe(manager.spriteCache.get(first.player).get('idle'));
    });

    it('加载失败或绘制失效只在下一次准备时补缺帧，不打断播放', async () => {
        let broken = true;
        const { manager, request } = setup(async path => {
            if (broken && path.endsWith('idle_2.png')) throw new Error('decode');
            return image(path);
        });
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const scene = { player: first.player };
        expect(await manager.prepareSprites(scene)).toMatchObject({ partial: 1, failed: 0 });
        manager.playAnimation('player', first.player, 'idle');
        const playing = manager.animations.get('player');
        const frames = playing.frames;
        expect(frames).toHaveLength(3);
        const stale = frames[0];
        drawAsset({ drawImage() { throw new Error('discarded'); } }, stale, 0, 0);
        frames[1].width = 0;
        broken = false;
        request.mockClear();
        await manager.prepareSprites(scene);
        expect(request.mock.calls.map(([path]) => path.split('/').pop())).toEqual(['idle_0.png', 'idle_1.png', 'idle_2.png']);
        expect(manager.animations.get('player')).toBe(playing);
        expect(playing.frames).toBe(frames);
        expect(frames[0]).not.toBe(stale);
        expect(frames).toHaveLength(4);
    });

    it('待机全失败后先显示动作首帧，退回标题重进只补待机', async () => {
        let broken = true;
        const { manager, request, bus } = setup(async path => {
            if (broken && path.includes('/idle_')) throw new Error('missing');
            return image(path);
        });
        bus.on('SPRITE_ANIMATION_PARTIAL', ({ spriteId, animationName }) => {
            if (animationName === 'idle') manager.playAnimation('player', spriteId, 'idle');
        });
        const scene = { player: first.player };
        expect(await manager.prepareSprites(scene)).toMatchObject({ partial: 1 });
        expect(manager.getCurrentFrame('player', 0, 0).path).toContain('move_0');
        await manager.prepareSprites();
        broken = false;
        expect(await manager.prepareSprites(scene)).toMatchObject({ loaded: 1 });
        expect(request).toHaveBeenCalledTimes(20);
        expect(manager.getCurrentFrame('player', 0, 0).path).toContain('idle_0');
    });

    it('待机图整组失效且短时无法修复时，用现成的动作帧代替，后续仍可恢复', async () => {
        let broken = false;
        const { manager, request } = setup(async path => {
            if (broken && path.includes('/idle_')) throw new Error('missing');
            return image(path);
        });
        const scene = { player: first.player };
        await manager.prepareSprites(scene);
        manager.playAnimation('player', first.player, 'idle');
        const frames = manager.animations.get('player').frames;
        for (const frame of frames) frame.height = 0;
        broken = true;
        expect(await manager.prepareSprites(scene)).toMatchObject({ partial: 1 });
        expect(manager.getCurrentFrame('player', 0, 0).path).toContain('move_0');
        broken = false;
        await manager.prepareSprites(scene);
        expect(manager.animations.get('player').frames).toBe(frames);
        expect(frames[0].path).toContain('idle_0');
        expect(request).toHaveBeenCalledTimes(24);
    });

    it('帧已收到但切页中断动作发布，再进场可复用完整帧序', async () => {
        const { manager, request, bus } = setup();
        let frames = 0;
        bus.on('SPRITE_FRAME_LOADED', () => {
            if (++frames === 4) manager.prepareSprites();
        });
        const scene = { player: first.player };
        await manager.prepareSprites(scene);
        await manager.prepareSprites(scene);
        expect(manager.spriteCache.get(first.player).get('idle')).toHaveLength(4);
        expect(request).toHaveBeenCalledTimes(16);
    });

    it('全套请求失败退回文字棋子，下一次进入恢复全部动作', async () => {
        const { manager, request } = setup(async () => { throw new Error('missing'); });
        const scene = { player: first.player };
        expect(await manager.prepareSprites(scene)).toMatchObject({ failed: 1 });
        expect(manager.playAnimation('hero', first.player, 'idle')).toBe(false);
        request.mockImplementation(async path => image(path));
        expect(await manager.prepareSprites(scene)).toMatchObject({ loaded: 1 });
        expect(manager.playAnimation('hero', first.player, 'idle')).toBe(true);
    });

    it('快速切换时取消过期动作，合并同一路径并限制所有批次的并发总量', async () => {
        vi.useFakeTimers();
        let active = 0;
        let peak = 0;
        const { manager, request } = setup(async path => {
            peak = Math.max(peak, ++active);
            await new Promise(done => setTimeout(done, 1));
            active--;
            return image(path);
        });
        const old = manager.prepareSprites({ selected: first.player });
        const battle = manager.prepareSprites(first);
        const again = manager.prepareSprites(first);
        manager.releaseInactiveSprites();
        await vi.runAllTimersAsync();
        const results = await Promise.all([old, battle, again]);
        expect(results.every(r => !r.failed && !r.partial)).toBe(true);
        expect(peak).toBe(12);
        expect(manager.spriteCache.size).toBe(2);
        expect(new Set(request.mock.calls.map(([path]) => path)).size).toBe(request.mock.calls.length);
        expect(request).toHaveBeenCalledTimes(40);
        expect(manager.playAnimation('enemy', enemies[0], 'attack')).toBe(true);
    });

    it('清空时不让旧响应重建缓存，旧版清单和快速重进同样遵守总限流', async () => {
        vi.useFakeTimers();
        let active = 0;
        let peak = 0;
        const { manager } = setup(async path => {
            peak = Math.max(peak, ++active);
            await new Promise(done => setTimeout(done, 1));
            active--;
            return image(path);
        });
        const legacy = manager.loadSpriteManifest(spriteManifest('monster', enemies[1]));
        const previous = manager.prepareSprites(first);
        manager.clearSpriteCache();
        const current = manager.prepareSprites(last);
        await vi.runAllTimersAsync();
        await Promise.all([legacy, previous, current]);
        expect(peak).toBe(12);
        expect([...manager.spriteCache.keys()].sort()).toEqual([last.player, ...last.monsters].sort());
    });
});
