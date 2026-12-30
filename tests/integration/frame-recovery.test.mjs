// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { GameConfig } from '../../js/GameConfig.js';
import { GameState } from '../../js/GameState.js';
import { ImageLoader } from '../../js/ImageLoader.js';
import { SpriteAnimationManager } from '../../js/SpriteAnimationManager.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { Renderer } from '../../js/render/Renderer.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { CaseMonsters } from '../../js/monsters/CaseMonsters.js';
import { bookSummary, emptyBook } from '../../js/CaseBook.js';
import { lanternEpilogue } from '../../js/levels/LanternEpilogues.js';

const noop = () => {};
const broken = () => Object.freeze({ width: 900, height: 900, invalid: true });

// 模拟已经 onload、有正常尺寸，只有真正绘制时才报错的图片。
function context() {
    const stats = { depth: 0, images: [], labels: [], fills: [] };
    const ctx = new Proxy({
        save() { stats.depth++; },
        restore() { if (--stats.depth < 0) throw new Error('多余的 restore'); },
        drawImage(image, ...coords) {
            stats.images.push([image, ...coords]);
            if (image.invalid) throw new Error('BadImage');
        },
        fillText(text) { stats.labels.push(text); },
        fillRect(...rect) { stats.fills.push(rect); },
        measureText(text) { return { width: text.length * 16 }; }
    }, { get: (obj, key) => key in obj ? obj[key] : noop });
    return { ctx, stats };
}

function setup(phase = 'energy') {
    vi.useFakeTimers();
    const main = context();
    const off = context();
    const canvas = { width: 750, height: 1334, getContext: () => main.ctx };
    vi.stubGlobal('wx', {
        createCanvas: () => canvas,
        createOffscreenCanvas: ({ width, height }) => ({ width, height, getContext: () => off.ctx })
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(noop);
    const game = Object.create(Main.prototype);
    const state = game.gameState = new GameState();
    const loader = game.imageLoader = state.imageLoader = new ImageLoader();
    const manager = game.spriteAnimationManager = state.spriteAnimationManager = new SpriteAnimationManager(null, loader);
    state.turnSystem = game.turnSystem = new TurnSystem(state);
    state.animationManager = { update: noop, render: noop };
    game.loadUiImage = game.loadSprites = game.loadTiles = noop;
    game.loadLevel(LevelData[0], { showBanner: false });
    state.phase = phase;
    state.player.class = 'swordMaster';
    const renderer = game.renderer = new Renderer(canvas, state, 1, 750, 1334);
    const request = game._requestAnimationFrame = vi.fn();
    function frame() {
        const before = request.mock.calls.length;
        game.loop();
        expect(request).toHaveBeenCalledTimes(before + 1);
        expect(main.stats.depth).toBe(0);
        expect(off.stats.depth).toBe(0);
    }
    function attempts(image) {
        return [...main.stats.images, ...off.stats.images].filter(([source]) => source === image).length;
    }
    return { main: main.stats, off: off.stats, ctx: main.ctx, state, renderer, manager, loader, warn, frame, attempts };
}

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('图片失效时同帧降级，下一帧照常调度', () => {
    it('卷首两图同时失效仍有题字，同一对象只报一次，新图片可正常绘制', () => {
        const { loader, frame, main, warn, attempts } = setup('title');
        const bg = broken();
        const title = broken();
        loader.setSingleImage('title_scroll', bg);
        loader.setSingleImage('scroll_title', title);
        frame();
        frame();
        expect(main.labels.join('').replaceAll(' ', '')).toContain('画中诡事录');
        expect([attempts(bg), attempts(title), warn.mock.calls.length]).toEqual([1, 1, 2]);
        const replacement = { width: 750, height: 1334 };
        loader.setSingleImage('title_scroll', replacement);
        frame();
        expect(main.images).toContainEqual([replacement, 0, 0, 750, 1334]);
    });

    it('已失去尺寸的背景不交给画布，正常题字和人物帧沿用原坐标与大小', () => {
        const { loader, state, manager, frame, main, attempts } = setup('title');
        const bg = { width: 0, height: 0 };
        const title = { width: 300, height: 1240 };
        loader.setSingleImage('title_scroll', bg);
        loader.setSingleImage('scroll_title', title);
        frame();
        expect(attempts(bg)).toBe(0);
        expect(main.images).toContainEqual([title, 143, 189, 150, 620]);
        state.phase = 'energy';
        const hero = { width: 100, height: 100 };
        manager.spriteCache.set('sword-master', new Map([['idle', [hero]]]));
        manager.playAnimation('player', 'sword-master', 'idle');
        frame();
        expect(main.images).toContainEqual([hero, 77, 680, 96, 96]);
        expect(main.labels).not.toContain('御');
    });

    it.each([
        ['banner_shrine', 'between_levels', '第 1 层告捷'],
        ['banner_gameover', 'game_over', '御剑师 · ' + GameConfig.TEXT.GAME_OVER],
        ['banner_victory', 'victory', '御剑师 · ' + GameConfig.TEXT.VICTORY]
    ])('%s 横幅失效使用文字', (key, phase, fallback) => {
        const { loader, frame, main, attempts } = setup(phase);
        const image = broken();
        loader.setSingleImage(key, image);
        frame();
        frame();
        expect(main.labels).toContain(fallback);
        expect(attempts(image)).toBe(1);
    });

    it('选派页背景、立绘、台面、演武帧同时不可用时保留门派印记', () => {
        const { loader, frame, main, manager, attempts } = setup('class_selection');
        const images = Array.from({ length: 4 }, broken);
        loader.setSingleImage('title_scroll', images[0]);
        loader.setSingleImage('portrait_swordMaster', images[1]);
        loader.getTileCache('floor').cache.set(0, images[2]);
        manager.spriteCache.set('sword-master', new Map([['idle', [images[3]]]]));
        frame();
        expect(images.map(attempts)).toEqual([1, 1, 1, 1]);
        expect(main.labels.filter(label => label === '御').length).toBeGreaterThanOrEqual(2);
    });

    it('案册地区图失效尝试卷首，守灯余话插画失效画灯，仍显示信文', () => {
        const { loader, frame, main, state, attempts } = setup('archive');
        state.book = emptyBook();
        state.archive = { region: 0, mode: 'cases', summary: bookSummary(state.book) };
        const view = broken();
        const cover = { width: 750, height: 1334 };
        loader.setSingleImage('view', { region: 0, image: view });
        loader.setSingleImage('title_scroll', cover);
        frame();
        expect(attempts(cover)).toBe(1);
        state.phase = 'story';
        state.caseId = 1;
        state.archive.letter = { ...lanternEpilogue(1), solved: true, turns: 4, collected: 1 };
        const art = broken();
        loader.setSingleImage('letter', { caseId: 1, image: art });
        frame();
        expect([attempts(view), attempts(art)]).toEqual([1, 1]);
        expect(main.labels).toContain('灯');
        expect(main.labels).toContain(state.archive.letter.title);
    });

    it('地域地面失效先画月庭，石障、旧墙砖和出口图失效仍画墙和阶梯', () => {
        const { state, loader, frame, off, renderer, attempts } = setup();
        const moon = { width: 900, height: 900 };
        const images = Array.from({ length: 4 }, broken);
        state.archive = { region: 0 };
        loader.setSingleImage('ground', { region: 0, image: images[0] });
        loader.setSingleImage('moonCourt', moon);
        loader.setSingleImage('stoneWards', images[1]);
        loader.setSingleImage('exit', images[2]);
        loader.getTileCache('obstacle').cache.set(0, images[3]);
        state.walls.forEach(w => state.setWallImage(w.x, w.y, 0));
        frame();
        frame();
        expect(renderer.canCache).toBe(true);
        expect(off.images).toContainEqual([moon, 75, 180, 600, 600]);
        expect(off.labels).toContain('破卷阶');
        expect(off.fills.filter(([, , w, h]) => w === 88 && h === 84)).toHaveLength(state.walls.length);
        expect(images.map(attempts)).toEqual([1, 1, 1, 1]);
    });

    it('无离屏缓存时月庭与旧地砖均失败，直接保留基础格', () => {
        const { state, loader, frame, main, renderer, attempts } = setup();
        renderer.canCache = false;
        const moon = broken();
        const tile = broken();
        loader.setSingleImage('moonCourt', moon);
        loader.getTileCache('floor').cache.set(0, tile);
        state.setTileImage(0, 0, 0);
        frame();
        frame();
        expect(main.fills).toContainEqual([75, 180, 100, 100]);
        expect([attempts(moon), attempts(tile)]).toEqual([1, 1]);
    });

    it('坏动作帧优先用同动作其他帧，其次待机帧，全部失效时画字牌，不改动画时钟', () => {
        const { manager, frame, main, attempts, ctx } = setup();
        const idle = { width: 100, height: 100 };
        const first = broken();
        const other = { width: 100, height: 100 };
        manager.spriteCache.set('sword-master', new Map([['idle', [idle]], ['attack', [first, other]]]));
        manager.playAnimation('player', 'sword-master', 'attack');
        const animation = manager.animations.get('player');
        const started = animation.frameStartTime;
        frame();
        expect(attempts(other)).toBe(1);
        other.invalid = true;
        manager.render(ctx);
        expect(attempts(idle)).toBe(1);
        idle.invalid = true;
        frame();
        expect(main.labels).toContain('御');
        expect(attempts(first)).toBe(1);
        expect(animation).toMatchObject({ frameStartTime: started, currentFrameIndex: 0, animationName: 'attack' });
    });

    it('棋盘和两页图鉴共用的帧与图集只尝试一次，妖物可辨认', () => {
        const { state, manager, loader, frame, main, attempts } = setup();
        const sprite = broken();
        const atlas = broken();
        loader.setSingleImage('spirits', atlas);
        manager.spriteCache.set('giant-scorpion', new Map([['idle', [sprite]]]));
        manager.playAnimation('m1', 'giant-scorpion', 'idle');
        Object.assign(state.monsters[1], CaseMonsters.lantern, { spriteId: null });
        frame();
        expect(main.labels).toEqual(expect.arrayContaining(['巨', '灯']));
        state.phase = 'title';
        state.ui.showHelpModal = true;
        main.labels.length = 0;
        for (const tab of ['bestiary', 'spirits']) {
            state.ui.helpTab = tab;
            frame();
        }
        expect(main.labels).toEqual(expect.arrayContaining(['巨', '灯']));
        expect([attempts(sprite), attempts(atlas)]).toEqual([1, 1]);
    });

    it('不拦截原有图片降级以外的逻辑错误', () => {
        const { ctx, frame } = setup('title');
        ctx.fillText = () => { throw new Error('TextFailure'); };
        expect(frame).toThrow('TextFailure');
    });
});
