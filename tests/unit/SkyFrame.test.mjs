// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { GameConfig } from '../../js/GameConfig.js';
import { fitViewport, readWeChatWindow } from '../../js/Viewport.js';
import { battleVista, drawSkyFrame } from '../../js/render/SkyFrame.js';
import { drawChapterUnfurlBanner } from '../../js/render/ScreenOverlays.js';

function context() {
    let saved;
    return {
        fillStyle: '#f00',
        globalAlpha: 1,
        draws: [],
        save() { saved = [this.fillStyle, this.globalAlpha]; },
        restore() { [this.fillStyle, this.globalAlpha] = saved; },
        createLinearGradient: vi.fn((...coordinates) => ({
            coordinates, stops: [],
            addColorStop(position, color) { this.stops.push([position, color]); }
        })),
        fillRect(x, y, w, h) {
            this.draws.push({ x, y, w, h, fill: this.fillStyle, alpha: this.globalAlpha });
        }
    };
}

function phone() {
    const { logicalWidth, logicalHeight, playArea } = readWeChatWindow({
        getWindowInfo: () => ({
            windowWidth: 390, windowHeight: 844, pixelRatio: 3,
            safeArea: { left: 0, right: 390, top: 47, bottom: 810 }
        }),
        getMenuButtonBoundingClientRect: () => ({ top: 51, bottom: 83 })
    });
    return { ...fitViewport(playArea), width: logicalWidth, height: logicalHeight };
}

function outside({ x, y, w, h }, v) {
    return x + w <= v.offsetX || y + h <= v.offsetY
        || x >= v.offsetX + GameConfig.DESIGN_WIDTH * v.scale
        || y >= v.offsetY + GameConfig.DESIGN_HEIGHT * v.scale;
}

describe('画框外夜色', () => {
    it.each(['title', 'class_selection', 'archive', 'story', 'adventurer'])(
        '%s 非对称安全区按逻辑像素绘制，不覆盖画卷，避开胶囊与手势条', phase => {
            const ctx = context();
            const v = phone();
            drawSkyFrame(ctx, v, { phase }, 3400);
            const bands = ctx.draws.filter(d => d.fill.stops);
            const points = ctx.draws.filter(d => !d.fill.stops);
            expect(bands.some(d => d.y === 0 && d.h === v.offsetY)).toBe(true);
            expect(bands.some(d => d.y + d.h === v.height)).toBe(true);
            expect(points.length).toBeGreaterThan(0);
            expect(points.length).toBeLessThanOrEqual(14);
            for (const point of points) {
                if (point.y < v.offsetY) expect(point.y >= 48 && point.x + point.w < 250).toBe(true);
                else expect(point.x + point.w < 100 || point.x > 290).toBe(true);
            }
            for (const d of ctx.draws) {
                expect([d.x, d.y, d.w, d.h].every(Number.isInteger)).toBe(true);
                expect(d.x >= 0 && d.y >= 0 && d.x + d.w <= v.width && d.y + d.h <= v.height).toBe(true);
                expect(outside(d, v)).toBe(true);
            }
            expect(bands.every(d => d.fill.coordinates.every(Number.isInteger))).toBe(true);
            expect(ctx.globalAlpha).toBe(1);
            expect(ctx.fillStyle).toBe('#f00');
        }
    );

    it('夜空明灭不改星位，复用渐变，换案册与战斗时衔接各自底色', () => {
        const ctx = context();
        const v = phone();
        drawSkyFrame(ctx, v, { phase: 'title' }, 0);
        const still = ctx.draws;
        ctx.draws = [];
        drawSkyFrame(ctx, { ...v }, { phase: 'title' }, 2600);
        expect(ctx.createLinearGradient).toHaveBeenCalledTimes(3);
        expect(ctx.draws.map(d => [d.x, d.y, d.w, d.h])).toEqual(still.map(d => [d.x, d.y, d.w, d.h]));
        expect(ctx.draws.map(d => d.alpha)).not.toEqual(still.map(d => d.alpha));
        for (const [phase, edge] of [['archive', '#0b0e1a'], ['energy', GameConfig.COLORS.BACKGROUND]]) {
            ctx.draws = [];
            drawSkyFrame(ctx, v, { phase });
            expect(ctx.draws.filter(d => d.fill.stops).map(d => d.fill.stops[0][1])).toEqual([edge, edge]);
        }
    });

    it('旋转重建左右静态墨晕，画幅正好铺满时零绘制', () => {
        const ctx = context();
        drawSkyFrame(ctx, phone(), { phase: 'story' });
        ctx.draws = [];
        const size = { width: 844, height: 390 };
        const landscape = { ...fitViewport(size), ...size };
        drawSkyFrame(ctx, landscape, { phase: 'story' });
        expect(ctx.draws).toHaveLength(2);
        expect(ctx.draws.every(d => d.h === 390 && outside(d, landscape))).toBe(true);
        expect(ctx.draws[0].x).toBe(0);
        expect(ctx.draws[1].x + ctx.draws[1].w).toBe(844);
        ctx.draws = [];
        const full = { width: 750, height: 1334 };
        drawSkyFrame(ctx, { ...fitViewport(full), ...full }, { phase: 'story' });
        expect(ctx.draws).toHaveLength(0);
    });

    it('无渐变能力时用实色，仅读取画布逻辑尺寸，弹窗期间不绘制星屑', () => {
        const ctx = context();
        ctx.createLinearGradient = () => { throw new Error('unsupported'); };
        ctx.canvas = { logicalWidth: 390, logicalHeight: 844, width: 1170, height: 2532 };
        const { scale, offsetX, offsetY } = phone();
        const state = { phase: 'energy', ui: { dialog: { kind: 'riddleHint' } } };
        drawSkyFrame(ctx, { scale, offsetX, offsetY }, state);
        expect(ctx.draws).toHaveLength(2);
        expect(ctx.draws.every(d => d.w === 390 && d.fill === '#0a0811' && d.alpha === 1)).toBe(true);
    });
});

describe('四章远景', () => {
    function court() {
        const image = { width: 768, height: 188 };
        const local = { width: 720, height: 405 };
        const getSingleImage = key => key === 'view' ? { region: 2, image: local }
            : { act: GameConfig.ACTS[3], image };
        const state = {
            levelIndex: 11, phase: 'energy', ui: { chapterBannerUntil: Date.now() + 1200 },
            imageLoader: { getSingleImage }
        };
        const ctx = { ...context(), drawImage: vi.fn(), strokeRect() {}, fillText: vi.fn() };
        return { image, local, state, ctx };
    }

    it('在非对称微信屏上只占上方留白，菜单、错误卷、过期异闻不出现', () => {
        const { image, local, state, ctx } = court();
        const v = phone();
        drawSkyFrame(ctx, v, state);
        drawChapterUnfurlBanner({ ctx, viewport: v, state });
        expect(ctx.drawImage).toHaveBeenCalledOnce();
        const [source, sx, sy, sw, sh, x, y, w, h] = ctx.drawImage.mock.calls[0];
        expect(source).toBe(image);
        expect([sx, sy, sw, sh, x, y, w, h].every(Number.isInteger)).toBe(true);
        expect(y + h).toBe(v.offsetY);
        expect(outside({ x, y, w, h }, v)).toBe(true);
        expect(sw / sh).toBeCloseTo(w / h, 1);
        drawSkyFrame(ctx, v, { ...state, phase: 'title' });
        expect(ctx.drawImage).toHaveBeenCalledOnce();
        expect(battleVista({ ...state, levelIndex: 3 })).toBeNull();
        expect(battleVista({ ...state, archive: { region: 1 } })).toBeNull();
        expect(battleVista({ ...state, archive: { region: 2 } })).toBe(local);
    });

    it('短屏入场卷轴显示整幅远景，画面始终在棋盘内，原战术提示仍完整', () => {
        const { state, ctx } = court();
        const size = { width: 320, height: 568 };
        const viewport = { ...fitViewport(size), ...size };
        state.levelSubtitle = '次回合先攻再退';
        drawSkyFrame(ctx, viewport, state);
        expect(ctx.drawImage).not.toHaveBeenCalled();
        drawChapterUnfurlBanner({ ctx, viewport, state });
        const [x, y, w, h] = ctx.drawImage.mock.calls[0].slice(-4);
        expect([x, y, w, h].every(Number.isInteger)).toBe(true);
        expect(y).toBeGreaterThan(GameConfig.GRID_OFFSET_Y);
        expect(y + h).toBeLessThan(GameConfig.GRID_OFFSET_Y + 600);
        expect(ctx.fillText.mock.calls.at(-1)[0]).toBe(state.levelSubtitle);
    });
});
