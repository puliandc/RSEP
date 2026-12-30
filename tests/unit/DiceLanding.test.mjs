// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import DieComponent from '../../js/render/ui/DieComponent.js';
import { GameConfig } from '../../js/GameConfig.js';
import { Renderer } from '../../js/render/Renderer.js';

function layer() {
    const ctx = new Proxy({
        translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn(), fillRect: vi.fn(), fillText: vi.fn()
    }, { get: (o, k) => o[k] ?? (() => {}) });
    return ctx;
}

function roll(left, seedOffset, saved = false) {
    const ctx = layer();
    const die = new DieComponent({ x: 180, y: 904, width: 96, height: 96 }, 4, false, saved, {
        isRolling: true, seedOffset, rollRemaining: left
    });
    const recorded = vi.spyOn(die, 'drawPips');
    die.draw(ctx);
    return { ctx, value: recorded.mock.calls[0][5] };
}

describe('骨骰的最后一次弹跳', () => {
    it('金骰保持不动，三颗散骰先后停下，回合计时结束时不再晃动', () => {
        const gold = roll(351, 1, true);
        expect(gold.ctx.rotate).not.toHaveBeenCalled();
        expect(gold.value).toBe(4);
        expect(roll(42, 1).ctx.rotate).not.toHaveBeenCalled();
        expect(roll(42, 3).ctx.rotate).toHaveBeenCalled();
        expect(roll(0, 3).ctx.translate).not.toHaveBeenCalled();
    });

    it('最后 90 毫秒已经显示真实结果，跳动幅度随落定收小，坐标取整', () => {
        for (const left of [600, 450, 280, 90, 57, 34, 1, 0]) {
            for (const seed of [1, 2, 3]) {
                const { ctx, value } = roll(left, seed);
                expect(value).toBeGreaterThanOrEqual(1);
                expect(value).toBeLessThanOrEqual(6);
                if (left <= 90) expect(value).toBe(4);
                expect(ctx.translate.mock.calls.flat().every(Number.isInteger)).toBe(true);
                const y = ctx.translate.mock.calls[0]?.[1] ?? 952;
                expect(952 - y).toBeGreaterThanOrEqual(0);
                expect(952 - y).toBeLessThanOrEqual(left <= 90 ? 3 : 14);
            }
        }
    });

    it('骰盘只出现在配骰与掷骰，旧门派和出剑说明回退到素面', () => {
        const ctx = layer();
        const image = { width: 686, height: 116 };
        const state = {
            phase: 'energy', player: { class: 'geomancer' }, energyDice: [], monsters: [], ui: {}, turn: {},
            imageLoader: { getSingleImage: key => key === 'diceTray' ? { classId: 'geomancer', image } : null }
        };
        const renderer = new Renderer({ getContext: () => ctx }, state, 1, 375, 667);
        const layout = { diceTray: { x: 32, y: GameConfig.UI.BOTTOM_UI_START, w: 686, h: 116 } };
        renderer.drawDiceTray(layout);
        expect(ctx.drawImage).toHaveBeenCalledWith(image, 32, 894, 686, 116);
        state.phase = 'adventurer';
        state.onStairs = true;
        renderer.drawDiceTray(layout);
        state.phase = 'rolling';
        state.player.class = 'swordMaster';
        renderer.drawDiceTray(layout);
        expect(ctx.drawImage).toHaveBeenCalledOnce();
    });
});
