// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnimationManager } from '../../js/AnimationManager.js';
import { GameConfig } from '../../js/GameConfig.js';

function context() {
    return new Proxy({}, {
        get(target, key) {
            if (!(key in target)) target[key] = vi.fn();
            return target[key];
        }
    });
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
});
afterEach(() => vi.useRealTimers());

describe('战斗动画时钟', () => {
    it('同一时刻的加点浮字在 30、60、120 帧下保持原 60 帧的位移', () => {
        const heights = [30, 60, 120].map(rate => {
            vi.setSystemTime(0);
            const fx = new AnimationManager();
            fx.add('text', 100, 1054, { velocity: { y: -0.85 }, duration: 480 });
            for (let frame = 1; frame <= 0.4 * rate; frame++) {
                vi.setSystemTime(Math.round(frame * 1000 / rate));
                fx.update();
            }
            return Math.round(fx.animations[0].y);
        });
        expect(heights).toEqual([1034, 1034, 1034]);
    });

    it('弹窗暂停期间绘制停在同一帧，补偿起点后正常完成且只回调一次', () => {
        const fx = new AnimationManager();
        const done = vi.fn();
        fx.add('text', 225, 430, { duration: 1000, velocity: { y: -1 }, onComplete: done });
        const ctx = context();
        vi.setSystemTime(250);
        fx.update();
        fx.render(ctx);
        vi.setSystemTime(5250);
        fx.render(ctx);
        fx.animations[0].startTime += 5000;
        fx.update();
        fx.render(ctx);
        const [before, paused, resumed] = ctx.translate.mock.calls;
        expect([paused, resumed]).toEqual([before, before]);
        expect(done).not.toHaveBeenCalled();
        vi.setSystemTime(6000);
        fx.update();
        fx.update();
        expect(done).toHaveBeenCalledOnce();
    });

    it('移动完成回调产生的新动画不会因跨毫秒出现负进度', () => {
        const fx = new AnimationManager();
        const updateCallback = vi.fn();
        fx.add('monster_move_step', 0, 0, {
            duration: 220,
            onComplete() {
                vi.setSystemTime(221);
                fx.add('monster_move_step', 0, 0, { duration: 220, updateCallback });
            }
        });
        vi.setSystemTime(220);
        fx.update();
        expect(updateCallback).toHaveBeenCalledWith(0);
    });

    it('一次跳过六帧与逐帧重力位移一致，同一时刻重绘不额外移动', () => {
        const fx = new AnimationManager();
        fx.add('dust', 20, 40, { velocity: { x: 1, y: -2 }, gravity: 0.5 });
        vi.setSystemTime(100);
        fx.update();
        fx.update();
        expect(fx.animations[0]).toMatchObject({ x: 26, y: 35.5 });
    });
});

describe('战斗特效边界', () => {
    it('首行伤害字留在棋盘顶线以下，加点字仍在属性栏，墨滴在字下方', () => {
        const fx = new AnimationManager();
        const ctx = context();
        const top = GameConfig.GRID_OFFSET_Y;
        fx.add('text', 125, top + 36, { text: '-1', duration: 1000 });
        fx.add('text', 297, 1054, { text: '+6', duration: 1000 });
        fx.add('ink_dissolve', 125, top + 50, { duration: 1000 });
        vi.setSystemTime(750);
        fx.update();
        fx.render(ctx);
        expect(ctx.translate.mock.calls[0][1]).toBeGreaterThanOrEqual(top + 18);
        expect(ctx.translate.mock.calls[1]).toEqual([297, 1021]);
        expect(ctx.fillText.mock.invocationCallOrder[0]).toBeGreaterThan(ctx.fillRect.mock.invocationCallOrder.at(-1));
    });

    it('四派斩痕各有弧度，收尾时笔锋前移，墨点和弧线使用整数坐标', () => {
        const fx = new AnimationManager();
        const bends = new Set();
        for (const classId of ['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer']) {
            const start = context();
            const end = context();
            const strike = { x: 125.4, y: 230.8, angle: Math.PI / 4, size: 62, classId };
            fx.renderSlash(start, strike, 0.15);
            fx.renderSlash(end, strike, 0.82);
            fx.renderInkDissolve(end, strike, 0.47);
            bends.add(start.moveTo.mock.calls[0][1]);
            expect(end.moveTo.mock.calls[0][0]).toBeGreaterThan(start.moveTo.mock.calls[0][0]);
            expect(end.quadraticCurveTo.mock.calls.length).toBeGreaterThanOrEqual(4);
            for (const draw of [end.translate, end.moveTo, end.quadraticCurveTo, end.fillRect]) {
                expect(draw.mock.calls.flat().every(Number.isInteger)).toBe(true);
            }
        }
        expect(bends.size).toBe(4);
    });

    it('护体只描棋子外围，不遮住中心', () => {
        const fx = new AnimationManager();
        const ctx = context();
        for (const t of [0, 0.5, 0.9]) fx.renderShieldRing(ctx, { x: 125.2, y: 230.4 }, t);
        expect(ctx.fill).not.toHaveBeenCalled();
        expect(ctx.arc).toHaveBeenCalled();
        for (const [x, y, radius] of ctx.arc.mock.calls) {
            expect([x, y]).toEqual([125, 230]);
            expect(Number.isInteger(radius)).toBe(true);
            expect(radius).toBeGreaterThanOrEqual(44);
            expect(radius).toBeLessThanOrEqual(54);
        }
    });
});

it('落骰金线沿槽边合拢，不越过间隙或遮挡槽内数字', () => {
    const fx = new AnimationManager();
    const rect = { x: 37, y: 1020, w: 160, h: 120 };
    const ctx = context();
    fx.add('slot_light', rect.x, rect.y, { w: rect.w, h: rect.h, duration: 320 });
    for (let ms = 0; ms <= 320; ms += 8) {
        vi.setSystemTime(ms);
        fx.update();
        fx.render(ctx);
    }
    expect(ctx.fillText).not.toHaveBeenCalled();
    expect(ctx.fillRect.mock.calls.length).toBeGreaterThan(10);
    for (const [x, y, w, h] of ctx.fillRect.mock.calls) {
        expect([x, y, w, h].every(Number.isInteger)).toBe(true);
        const dist = Math.min(x - rect.x, y - rect.y, rect.x + rect.w - x - w, rect.y + rect.h - y - h);
        expect(dist >= -4 && dist <= 4).toBe(true);
    }
    expect(fx.animations).toHaveLength(0);
});
