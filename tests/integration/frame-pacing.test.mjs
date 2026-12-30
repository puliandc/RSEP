// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';

const noop = () => {};
function setup() {
    let paintedTitle = false;
    let masked = false;
    let now = 10000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const ctx = new Proxy({
        fillText() { paintedTitle = true; },
        fillRect(x, y, w, h) {
            if (paintedTitle && w === 750 && h === 1334 && this.globalAlpha === 1 && this.fillStyle === '#0c0912') masked = true;
        },
        measureText() { return { width: 24 }; }
    }, { get: (obj, k) => k in obj ? obj[k] : noop });
    const request = vi.fn();
    const canvas = { getContext: () => ctx, requestAnimationFrame: request };
    vi.stubGlobal('wx', {
        createCanvas: () => canvas,
        getWindowInfo: () => ({ windowWidth: 750, windowHeight: 1334, pixelRatio: 1 }),
        getStorageSync: () => ''
    });
    class OfflineGame extends Main {
        loadUiImage() {}
        loadSprites() {}
        loadTiles() {}
    }
    const game = new OfflineGame();
    const render = vi.spyOn(game.renderer, 'render').mockImplementation(noop);
    const update = vi.spyOn(game.turnSystem, 'update').mockImplementation(noop);
    const audio = vi.spyOn(game, 'syncAudioTheme');
    const advance = delta => { now += delta; game.loop(); };
    const frames = (n = 60) => {
        const start = now;
        for (let i = 1; i <= n; i++) advance(start + Math.round(1000 * i / n) - now);
    };
    game.renderer.fadeState = 'none';
    frames();
    vi.clearAllMocks();
    return { game, state: game.gameState, advance, frames, render, update, request, audio, paintedTitle, masked };
}

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it('图片尚未就绪的首帧也能读到卷首，不让整屏淡入层盖掉标题', () => {
    const { paintedTitle, masked } = setup();
    expect(paintedTitle).toBe(true);
    expect(masked).toBe(false);
});

it('停在棋盘时每秒约绘制 20 次，逻辑、音频和 RAF 继续逐帧运行', () => {
    const { state, frames, render, update, request, audio } = setup();
    state.phase = 'energy';
    frames();
    vi.clearAllMocks();
    frames();
    expect(render).toHaveBeenCalledTimes(20);
    for (const task of [update, request, audio]) expect(task).toHaveBeenCalledTimes(60);
});

it('交互、回前台、窗口改变、素材到达和系统校时立即唤起画面', () => {
    const { game, state, advance, frames, render } = setup();
    const redraw = action => {
        frames();
        render.mockClear();
        action();
        advance(5);
        expect(render).toHaveBeenCalledTimes(1);
    };
    redraw(() => game.updateViewport());
    redraw(() => game.imageLoader.setSingleImage('scroll_title', {}));
    redraw(() => game.onPointerCancel());
    redraw(() => { game.setHidden(true); game.setHidden(false); });
    redraw(() => { state.phase = 'energy'; });
    redraw(() => { state.ui.dialog = { kind: 'leave' }; });
    redraw(() => { state.ui.dialog = null; });
    redraw(() => { state.ui.showHelpModal = true; });
    redraw(() => { state.ui.helpTab = 'bestiary'; });
    frames();
    render.mockClear();
    advance(-12000);
    expect(render).toHaveBeenCalledTimes(1);
});

it('出招、拖骰、移动、转场、护体反馈和提示出现时保持原生刷新', () => {
    const { game, state, frames, render } = setup();
    const fullRate = () => {
        render.mockClear();
        frames();
        expect(render).toHaveBeenCalledTimes(60);
    };
    for (const phase of ['class_selection', 'rolling', 'monster_move']) {
        state.phase = phase;
        fullRate();
    }
    state.phase = 'adventurer';
    game.inputManager.activeTouch = {};
    fullRate();
    game.inputManager.activeTouch = null;
    state.player.isMoving = true;
    fullRate();
    state.player.isMoving = false;
    state.ui.draggingDiceId = 'd1';
    fullRate();
    state.ui.draggingDiceId = null;
    game.renderer.fadeState = 'in';
    fullRate();
    game.renderer.fadeState = 'none';
    state.ui.screenShakeUntil = Date.now() + 1100;
    fullRate();
    state.toastManager.show('免伤');
    fullRate();
    state.toastManager.clear();
    state.animationManager.update = noop;
    state.animationManager.animations.push({ startTime: Date.now() });
    fullRate();
    state.ui.dialog = { kind: 'leave' };
    frames();
    render.mockClear();
    frames();
    expect(render).toHaveBeenCalledTimes(20);
});
