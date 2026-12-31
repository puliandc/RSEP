// @vitest-environment node
import { expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { GameConfig } from '../../js/GameConfig.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { SpriteAnimationManager } from '../../js/SpriteAnimationManager.js';
import { drawAsset } from '../../js/render/drawAsset.js';
import { Renderer } from '../../js/render/Renderer.js';
import { prepareSpritePixels } from '../../js/render/SpritePixels.js';
import SlotComponent from '../../js/render/ui/SlotComponent.js';

const folder = 'assets/sprites/adventurer/sword-master/';

it('只清理一层灰白半透明轮廓，保留相邻的内部白色、实心白色和有色招式', () => {
    const data = new Uint8ClampedArray(5 * 5 * 4).fill(255);
    // 中间行从左到右依次是透明、边缘和内部。首行会直接与画布外部相邻。
    data[43] = 0;
    data[47] = 90;
    data[51] = 90;
    data.set([200, 20, 30, 70], 20);
    prepareSpritePixels({ data, width: 5, height: 5 }, 'monster.png');
    expect([data[47], data[51], data[23], data[27]]).toEqual([0, 90, 70, 255]);
});

it.each([0, 1, 2, 3])('御剑师待机帧 %i 只翻正倒剑，不动衣袍和剑光的实色像素', async n => {
    const src = folder + 'idle_' + n + '.png';
    const data = await sharp(src).ensureAlpha().raw().toBuffer();
    const original = Buffer.from(data);
    prepareSpritePixels({ data, width: 100, height: 100 }, src);
    let removed = 0;
    let sword = 0;
    for (let y = 0; y < 100; y++) {
        for (let x = 0; x < 100; x++) {
            const i = 4 * (100 * y + x);
            const flip = n % 2 === 0 && x >= 70 && x <= 85 && y >= 8 && y <= 60;
            const j = flip ? 4 * (100 * (68 - y) + x) : i;
            if (original[i + 3] >= 220) {
                if (flip) sword++;
                if (data.readUInt32LE(j) !== original.readUInt32LE(i)) throw new Error('错位 ' + x + ',' + y);
            } else if (original[i + 3] && !data[j + 3]) removed++;
        }
    }
    expect(removed).toBeGreaterThan(0);
    expect(sword > 0).toBe(n % 2 === 0);
});

it('不支持离屏画布时仍翻正飞剑，不重读帧，绘制完恢复原坐标系', async () => {
    const loader = { loadImage: vi.fn(async () => ({ width: 100, height: 100 })) };
    const manager = new SpriteAnimationManager(null, loader);
    const image = await manager.loadFrameImage(folder + 'idle_2.png');
    const ctx = { drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(), scale: vi.fn(), translate: vi.fn() };
    expect(drawAsset(ctx, image, 10, 20, 94, 94)).toBe(true);
    expect(loader.loadImage).toHaveBeenCalledTimes(1);
    expect(ctx.drawImage).toHaveBeenCalledTimes(3);
    expect(ctx.scale).toHaveBeenCalledWith(1, -1);
    expect(ctx.restore).toHaveBeenCalledTimes(1);
});

function record() {
    const text = [];
    const ctx = new Proxy({
        fillText(label) { text.push([label, this.fillStyle]); }
    }, { get: (object, key) => object[key] ?? (() => {}) });
    return { ctx, text };
}

it('尚有骰子未放时，即便可以出剑也保留盾牌数值，血条不再重复标数', () => {
    const state = new GameState();
    const { ctx, text } = record();
    state.phase = 'energy';
    state.energyDice = [{ value: 4, assignedTo: null }];
    const monster = { id: 'm1', hp: 2, maxHp: 2, defense: 4 };
    const draw = () => Renderer.prototype.drawMonsterStatus.call({ state, ctx }, monster, 75, 180, 1);
    draw();
    expect(text).toEqual([['4', GameConfig.COLORS.SHIELD_TEXT]]);
    state.energyDice[0].assignedTo = 'subjugation';
    draw();
    expect(text.at(-1)[0]).toBe('×1');
});

it('从预演格可见而从当前格隔墙，检视也只留盾牌，实际换位后才亮出剑标记', () => {
    const state = new GameState();
    state.turnSystem = new TurnSystem(state);
    state.phase = 'adventurer';
    Object.assign(state.player, { x: 0, y: 5 });
    state.turn.range = 2;
    state.turn.subjugationRemaining = 4;
    state.walls = [{ x: 1, y: 5 }];
    state.monsters = [{ id: 'm1', type: 'giantScorpion', x: 2, y: 5, hp: 2, defense: 4 }];
    state.turnSystem.plannedLanding = { x: 2, y: 4 };
    const { ctx, text } = record();
    const draw = () => {
        text.length = 0;
        Renderer.prototype.drawMonsters.call({ state, ctx, drawMonsterStatus: Renderer.prototype.drawMonsterStatus });
        return text.map(([label]) => label);
    };
    expect(draw()).toEqual(['妖', '4']);
    Object.assign(state.ui, { inspectedMonsterId: 'm1', inspectionUntil: Date.now() + 2600 });
    expect(draw()).toEqual(['妖', '4']);
    Object.assign(state.player, state.turnSystem.plannedLanding);
    state.turnSystem.plannedLanding = null;
    expect(draw()).toEqual(['妖', '×1']);
    state.monsters[0].x = 5;
    expect(draw()).toEqual(['妖', '4']);
});

it('固定射程灰字，能收骰的射程保留原色，当前目标的放骰提示用亮金色', () => {
    function slot(type, canAcceptDie) {
        const { ctx, text } = record();
        const options = { type, canAcceptDie, phase: 'energy', x: 0, y: 0, width: 160, height: 120, current: 2, showShortcuts: false };
        new SlotComponent(options).draw(ctx, null, 6, 'goldenBell');
        return Object.fromEntries(text);
    }
    const locked = slot('range', false);
    expect(locked['固定']).toBe(GameConfig.COLORS.LOCKED_TEXT);
    expect(new Set(Object.values(locked)).size).toBe(1);
    expect(slot('range', true)['射程']).not.toBe(GameConfig.COLORS.LOCKED_TEXT);
    expect(slot('goldenBell', true)['放骰']).toBe(GameConfig.COLORS.ACTIVE);
});
