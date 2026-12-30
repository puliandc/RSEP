// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { GameConfig } from '../../js/GameConfig.js';
import { fitViewport, readWeChatWindow, toVirtual } from '../../js/Viewport.js';

const unavailable = () => { throw new Error('接口不可用'); };

describe('微信窗口与胶囊', () => {
    it('按窗口范围裁切不对称安全区，扣除屏幕与窗口的纵向偏移', () => {
        const api = {
            getWindowInfo: () => ({
                windowWidth: 390, windowHeight: 820, pixelRatio: 3, screenTop: 24,
                safeArea: { left: 8, top: 47, right: 386, bottom: 810 }
            }),
            getMenuButtonBoundingClientRect: () => ({ top: 53, bottom: 85 }),
            getSystemInfoSync: vi.fn()
        };
        expect(readWeChatWindow(api)).toEqual({
            logicalWidth: 390, logicalHeight: 820, dpr: 3,
            playArea: { left: 8, top: 65, width: 378, height: 721 }
        });
        expect(api.getSystemInfoSync).not.toHaveBeenCalled();
    });

    it.each([
        unavailable,
        () => null,
        () => ({ windowWidth: 999, windowHeight: 0, pixelRatio: Infinity }),
        () => ({ screenWidth: 390, screenHeight: 844 })
    ])('窗口数据不可用时优先采用完整旧版窗口，胶囊异常时留出顶部空间', getWindowInfo => {
        const api = {
            getWindowInfo, getMenuButtonBoundingClientRect: unavailable,
            getSystemInfoSync: () => ({
                windowWidth: 360, windowHeight: 640, pixelRatio: 2,
                statusBarHeight: 20, safeArea: { left: 10, top: 0, width: 340, height: 620 }
            })
        };
        expect(readWeChatWindow(api)).toEqual({
            logicalWidth: 360, logicalHeight: 640, dpr: 2,
            playArea: { left: 10, top: 60, width: 340, height: 560 }
        });
    });

    it('异常胶囊与横向安全区不影响有效的底部避让', () => {
        const api = {
            getWindowInfo: () => ({
                screenWidth: 320, screenHeight: 568, pixelRatio: 2.5,
                safeArea: { left: 350, right: 200, top: 30, bottom: 542 }
            }),
            getMenuButtonBoundingClientRect: () => ({ top: 40, bottom: 570 })
        };
        expect(readWeChatWindow(api).playArea).toEqual({ left: 0, top: 70, width: 320, height: 472 });
    });

    it('无法读取设备信息时不重复放大已按 DPR 缩放的画布', () => {
        const api = { getWindowInfo: unavailable, getSystemInfoSync: unavailable };
        const canvas = { width: 1170, height: 2532, devicePixelRatio: 3, logicalWidth: 390, logicalHeight: 844 };
        expect(readWeChatWindow(api, canvas)).toMatchObject({ logicalWidth: 390, logicalHeight: 844, dpr: 3 });
        expect(readWeChatWindow(api, { width: 320, height: 568 }))
            .toMatchObject({ logicalWidth: 320, logicalHeight: 568, dpr: 1 });
        expect(readWeChatWindow({})).toMatchObject({
            logicalWidth: GameConfig.DESIGN_WIDTH, logicalHeight: GameConfig.DESIGN_HEIGHT, dpr: 1
        });
    });
});

describe('画面与输入使用同一安全区', () => {
    it.each([
        { left: 0, top: 51, width: 320, height: 517 },
        { left: 18.4, top: 84.6, width: 365.8, height: 668.2 },
        { left: 68, top: 41, width: 730, height: 300 },
        { width: 750, height: 1334 }
    ])('短屏、长屏与横屏均完整可见，正反坐标一致 %#', size => {
        const viewport = fitViewport(size);
        const { scale, offsetX, offsetY } = viewport;
        const { DESIGN_WIDTH, DESIGN_HEIGHT } = GameConfig;
        const { left = 0, top = 0 } = size;
        expect(Number.isInteger(offsetX) && Number.isInteger(offsetY)).toBe(true);
        expect(scale).toBeGreaterThan(0);
        expect(offsetX).toBeGreaterThanOrEqual(left);
        expect(offsetY).toBeGreaterThanOrEqual(top);
        expect(offsetX + scale * DESIGN_WIDTH).toBeLessThanOrEqual(left + size.width + 1e-8);
        expect(offsetY + scale * DESIGN_HEIGHT).toBeLessThanOrEqual(top + size.height + 1e-8);
        expect(Math.min(size.width - scale * DESIGN_WIDTH, size.height - scale * DESIGN_HEIGHT)).toBeLessThan(2);
        const point = toVirtual(viewport, offsetX + scale * 231, offsetY + scale * 1207);
        expect(point.x).toBeCloseTo(231);
        expect(point.y).toBeCloseTo(1207);
        expect(toVirtual(viewport, offsetX - 1, offsetY - 1).x).toBeLessThan(0);
    });
});
