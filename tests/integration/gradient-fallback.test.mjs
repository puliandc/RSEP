// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';

afterEach(() => vi.unstubAllGlobals());

// 只运行真实绘制逻辑，主画布、图片和下一帧请求均留在内存。
function draw(failure) {
    const labels = [];
    const fills = [];
    const create = (...points) => {
        if (failure === 'create') throw new Error('unavailable');
        return {
            points, stops: [],
            addColorStop(at, color) {
                if (failure === 'stop' && this.stops.length) throw new Error('invalid color stop');
                this.stops.push([at, color]);
            }
        };
    };
    const ctx = new Proxy({
        createLinearGradient: failure === 'missing' ? undefined : create,
        createRadialGradient: failure === 'missing' ? undefined : create,
        fillText(text) { labels.push(text); },
        fillRect() { fills.push(this.fillStyle); },
        fill() { fills.push(this.fillStyle); }
    }, { get: (obj, key) => key in obj ? obj[key] : () => {} });
    const requestAnimationFrame = vi.fn();
    vi.stubGlobal('wx', {
        getStorageSync: () => '',
        createCanvas: () => ({ width: 390, height: 844, getContext: () => ctx, requestAnimationFrame })
    });
    class TestGame extends Main {
        loadUiImage(key) { this.imageLoader.setSingleImage(key, { width: 750, height: 1334 }); }
    }
    const game = new TestGame();
    expect(requestAnimationFrame).toHaveBeenCalledOnce();
    expect(labels).toContain('玩法与设置');
    game.journeys.images.open = () => {};
    game.journeys.images.letter = () => {};
    game.journeys.open();
    game.renderer.render();
    game.gameState.book.solved[386] = 1;
    game.journeys.showCase(1);
    game.journeys.showPicks();
    game.renderer.render();
    game.journeys.showLetter(1);
    game.renderer.render();
    expect(labels.join()).toContain('已收信');
    expect(labels).toContain('灯');
    return fills;
}

it.each(['missing', 'create', 'stop'])('微信渐变 %s 时首帧继续，封面、卷册和两处灯火可降级', failure => {
    const fills = draw(failure);
    expect(fills).toContain('rgba(9, 10, 21, 0.74)');
    expect(fills).toContain('rgba(6, 9, 20, 0.72)');
    expect(fills.some(fill => fill?.stops)).toBe(false);
});

it('正常 Canvas 保留线性底色与七局、回信的径向灯光', () => {
    const fills = draw();
    const gradients = fills.filter(fill => fill?.stops);
    expect(gradients.some(fill => fill.points.length === 4 && fill.stops.length === 3)).toBe(true);
    const radial = gradients.filter(fill => fill.points.length === 6);
    expect(radial.map(fill => fill.stops.length)).toEqual([2, 3]);
});
