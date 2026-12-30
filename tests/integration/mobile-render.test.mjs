// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameConfig } from '../../js/GameConfig.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { drawCourtLights } from '../../js/render/MoonCourt.js';
import { Renderer } from '../../js/render/Renderer.js';
import { fitViewport } from '../../js/Viewport.js';
import { drawPixelHeart } from '../../js/render/utils.js';
import { setupLevel } from '../utils/test-helpers.mjs';

function context() {
    return new Proxy({}, {
        get(target, key) {
            if (!(key in target)) target[key] = vi.fn();
            return target[key];
        }
    });
}

function setup() {
    const main = context();
    const offscreen = context();
    const size = { width: 390, height: 844 };
    const canvas = { width: 1170, height: 2532, getContext: () => main };
    const createOffscreenCanvas = vi.fn(({ width, height }) => ({
        width, height, getContext: () => offscreen
    }));
    vi.stubGlobal('wx', { createCanvas: () => canvas, createOffscreenCanvas });
    const state = new GameState();
    setupLevel(state, 1);
    state.turnSystem = new TurnSystem(state);
    state.phase = 'energy';
    const renderer = new Renderer(canvas, state, 3, size.width, size.height);
    renderer.viewport = fitViewport({ width: 390, height: 714, left: 0, top: 96 });
    renderer.fadeState = null;
    return { renderer, main, offscreen, createOffscreenCanvas, canvas };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('微信的战场静态层', () => {
    it('首次进战斗才建缓存，覆盖整个棋盘但小于全屏像素的四成，原地复用', () => {
        const { renderer, main, createOffscreenCanvas, canvas } = setup();
        const before = createOffscreenCanvas.mock.calls.length;
        const draw = vi.spyOn(renderer, 'drawGrid');
        renderer.render();
        renderer.render();
        const { width, height } = renderer.staticCanvas;
        const ratio = width * height / (canvas.width * canvas.height);
        expect(before).toBe(0);
        expect(width).toBeGreaterThanOrEqual(Math.round(GameConfig.TILE_SIZE * 6 * 3 * renderer.viewport.scale));
        expect(ratio).toBeLessThan(0.4);
        expect(draw).toHaveBeenCalledOnce();
        expect(main.drawImage).toHaveBeenCalledTimes(2);
        renderer.resize(375, 667, 2);
        renderer.viewport = fitViewport({ width: 375, height: 602, top: 65 });
        renderer.render();
        expect(draw).toHaveBeenCalledTimes(2);
        expect(renderer.staticCanvas.width).toBeLessThan(width);
    });

    it.each(['context', 'composite'])('离屏画布故障 %s 在同一帧回退，后续只用主画布', fault => {
        const { renderer, main, offscreen, createOffscreenCanvas } = setup();
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const failed = fault === 'context' ? offscreen.setTransform : main.drawImage;
        failed.mockImplementation(() => { throw new Error('unsupported'); });
        renderer.render();
        renderer.render();
        expect(renderer.ctx).toBe(main);
        expect(main.fillText.mock.calls.some(([label]) => label === '侠')).toBe(true);
        expect(main.fillRect.mock.calls.filter(([, , width]) => width === GameConfig.TILE_SIZE).length).toBeGreaterThanOrEqual(72);
        expect(createOffscreenCanvas).toHaveBeenCalledOnce();
        expect(warn).toHaveBeenCalledOnce();
        expect(failed).toHaveBeenCalledOnce();
    });

    it('月庭覆盖一次棋盘，三种石障与阶梯分别裁取图集四角', () => {
        const { renderer, offscreen } = setup();
        const moonCourt = { width: 900, height: 900 };
        const stoneWards = { width: 480, height: 480 };
        renderer.imageLoader = { getSingleImage: key => ({ moonCourt, stoneWards })[key] };
        renderer.state.walls = [{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }];
        renderer.state.exit = { x: 4, y: 4 };
        renderer.render();
        renderer.render();
        expect(offscreen.drawImage.mock.calls).toEqual([
            [moonCourt, 75, 180, 600, 600],
            [stoneWards, 0, 0, 240, 240, 175, 280, 100, 100],
            [stoneWards, 240, 0, 240, 240, 275, 380, 100, 100],
            [stoneWards, 0, 240, 240, 240, 375, 480, 100, 100],
            [stoneWards, 240, 240, 240, 240, 475, 580, 100, 100]
        ]);
    });

    it('压缩心形绘制指令，暗边和亮色像素完整', () => {
        const ctx = context();
        drawPixelHeart(ctx, 50, 50);
        const fills = ctx.fillRect.mock.calls;
        const area = fills.reduce((sum, [, , w, h]) => sum + w * h, 0);
        expect({ operations: fills.length, area }).toEqual({ operations: 13, area: (2 * 27 + 1) * 9 });
    });
});

it.each(GameConfig.ACTS)('$name 的灯尘只在卷轴外侧绘制，不挡可操作格', act => {
    const ctx = context();
    for (const now of [0, 763, 1985, 6457, 87856]) {
        drawCourtLights(ctx, act, { rows: 6, cols: 6 }, now);
        expect(ctx.fillRect.mock.calls.length).toBeGreaterThanOrEqual(8);
        for (const [x, y, w, h] of ctx.fillRect.mock.calls) {
            expect([x, y, w, h].every(Number.isInteger)).toBe(true);
            expect(x + w < 60 || x > 690).toBe(true);
            expect(x >= 0 && x + w <= GameConfig.DESIGN_WIDTH).toBe(true);
        }
        ctx.fillRect.mockClear();
    }
});
