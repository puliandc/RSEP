import { actForLevel, GameConfig } from '../GameConfig.js';
import { drawAsset, isFailedAsset } from './drawAsset.js';
import { gradient } from './utils.js';

const { DESIGN_WIDTH, DESIGN_HEIGHT, COLORS } = GameConfig;
const cover = { edge: '#090b16', mist: '#151929', dark: '#060810' };
const archive = { edge: '#0b0e1a', mist: '#142033', dark: '#070b15' };
const court = { edge: COLORS.BACKGROUND, mist: '#1b1c29', dark: '#0b0a11' };
const veil = { edge: '#0a0811', mist: '#100f19', dark: '#07070d' };
const frames = new WeakMap();

function palette({ phase, ui }) {
    if (ui?.showHelpModal || ui?.dialog?.kind === 'riddleHint'
        || phase === 'riddle_win' || phase === 'riddle_lost') return veil;
    if (ui?.dialog) return court;
    if (phase === 'title') return cover;
    if (phase === 'archive' || phase === 'story') return archive;
    return court;
}

// 只在尺寸或底色改变时创建渐变。精简 Canvas 退回画面边缘的实色。
function makeFrame(ctx, colors, w, h, left, top, right, bottom) {
    const bands = [];
    const { edge, mist, dark } = colors;
    const fade = [[0, edge], [0.54, mist], [1, dark]];
    if (left > 0) {
        bands.push([0, top, left, bottom - top, gradient(ctx, [left, 0, 0, 0], fade, edge)]);
    }
    if (right < w) {
        bands.push([right, top, w - right, bottom - top, gradient(ctx, [right, 0, w, 0], fade, edge)]);
    }
    if (bottom < h) bands.push([0, bottom, w, h - bottom, gradient(ctx, [0, bottom, 0, h], fade, edge)]);
    if (top > 0 && colors === cover) {
        // 接住卷首原画上缘的两道月光，向状态栏逐渐收暗。
        const sky = gradient(ctx, [left, 0, right, 0], [
            [0, '#050916'], [0.21, '#040a16'], [0.36, '#0f1a2c'], [0.46, '#040916'],
            [0.6, '#020612'], [0.79, '#0d1728'], [0.91, '#050a16'], [1, '#050916']
        ], '#050916');
        bands.push([0, 0, w, top, sky]);
        const cloud = gradient(ctx, [0, top, 0, 0], [
            [0, 'rgba(12,22,40,0)'], [0.53, 'rgba(17,31,53,0.68)'], [1, '#060a14']
        ], null);
        if (cloud) bands.push([0, 0, w, top, cloud]);
    } else if (top > 0) {
        bands.push([0, 0, w, top, gradient(ctx, [0, top, 0, 0], fade, edge)]);
    }
    const frame = { colors, w, h, left, top, right, bottom, bands };
    frames.set(ctx, frame);
    return frame;
}

// 卷首和结算不额外取图。异闻沿用当前地域横画，主卷取本章图，杜绝跨卷串景。
export function battleVista(state) {
    const { archive, imageLoader, levelIndex } = state;
    const entry = imageLoader?.getSingleImage?.(archive ? 'view' : 'horizon');
    if (!entry || (archive ? entry.region !== archive.region : entry.act !== actForLevel(levelIndex))) return null;
    const { image } = entry;
    return image?.width > 0 && image.height > 0 && !isFailedAsset(image) ? image : null;
}

export function roomForVista(viewport) {
    return viewport?.height > viewport?.width && viewport.offsetY >= Math.max(44, viewport.width / 8);
}

// 居中取一条横景，保持山脊与月轮的比例。短屏只在入层卷轴展示同一幅图。
export function drawVista(ctx, image, x, y, w, h) {
    const width = Math.min(image.width, Math.round(image.height * w / h));
    const height = Math.min(image.height, Math.round(image.width * h / w));
    ctx.imageSmoothingEnabled = true;
    return drawAsset(ctx, image, Math.round((image.width - width) / 2),
        Math.round((image.height - height) / 2), width, height, x, y, w, h);
}

function drawHorizon(ctx, frame, state) {
    const image = battleVista(state);
    if (!image) return;
    const { w, top, colors } = frame;
    const h = Math.min(top, Math.round(w / 4));
    const y = top - h;
    if (!drawVista(ctx, image, 0, y, w, h)) return;
    if (frame.dusk === undefined) {
        frame.dusk = gradient(ctx, [0, y, 0, top], [
            [0, colors.dark], [0.24, 'rgba(7,8,15,0.32)'], [0.59, 'rgba(7,8,15,0.08)'],
            [0.83, 'rgba(13,12,23,0.16)'], [1, colors.edge]
        ], null);
    }
    if (frame.dusk) {
        ctx.fillStyle = frame.dusk;
        ctx.fillRect(0, y, w, h);
    }
}

// 星位固定，只改变亮度。上方避开状态栏与右侧胶囊，下方避开手势条。
const skyStars = [[0.12, 0.64], [0.16, 0.52], [0.22, 0.71], [0.34, 0.24], [0.49, 0.56], [0.55, 0.33]];
const lowStars = [[0.86, 0.39], [0.92, 0.55], [0.12, 0.28], [0.18, 0.66]];

function stars(ctx, points, w, y, depth, seconds, strength) {
    if (depth < 16) return;
    for (let i = 0; i < points.length; i++) {
        const [u, v] = points[i];
        const x = Math.round(w * u);
        const cy = y + Math.round(depth * v);
        const light = strength * (0.64 + 0.31 * Math.sin(seconds + i * 2.3));
        if (i === 0) {
            ctx.globalAlpha = light * 0.32;
            ctx.fillRect(x - 2, cy, 5, 1);
            ctx.fillRect(x, cy - 2, 1, 5);
        }
        ctx.globalAlpha = i ? light * 0.65 : light;
        ctx.fillRect(x, cy, 1, 1);
    }
}

// DPR 已由 Renderer 应用。width / height 是整个逻辑窗口，不能按上下留白对称推算。
export function drawSkyFrame(ctx, viewport, state, timeMs = 0) {
    if (!(viewport?.scale > 0)) return;
    const { offsetX, offsetY, scale } = viewport;
    const w = Math.round(viewport.width ?? ctx.canvas?.logicalWidth);
    const h = Math.round(viewport.height ?? ctx.canvas?.logicalHeight);
    if (!(w > 0 && h > 0)) return;
    const left = Math.round(offsetX);
    const top = Math.round(offsetY);
    const right = Math.min(w, Math.ceil(offsetX + DESIGN_WIDTH * scale));
    const bottom = Math.min(h, Math.ceil(offsetY + DESIGN_HEIGHT * scale));
    if (!left && !top && right === w && bottom === h) return;

    const colors = palette(state);
    let frame = frames.get(ctx);
    if (frame?.colors !== colors || frame.w !== w || frame.h !== h || frame.left !== left
        || frame.top !== top || frame.right !== right || frame.bottom !== bottom) {
        frame = makeFrame(ctx, colors, w, h, left, top, right, bottom);
    }
    ctx.save();
    for (const [x, y, width, height, fill] of frame.bands) {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, width, height);
    }
    if (colors === court && !state.ui?.dialog && roomForVista(viewport)
        && ['rolling', 'energy', 'adventurer', 'monster_move'].includes(state.phase)) {
        drawHorizon(ctx, frame, state);
    }
    if (w >= 180 && h > w && colors !== veil && !state.ui?.dialog) {
        ctx.fillStyle = colors === archive ? '#a0e6e1' : '#ffe2a1';
        const strength = colors === court ? 0.39 : 0.69;
        stars(ctx, skyStars, w, 48, top - 52, timeMs / 1180, strength);
        stars(ctx, lowStars, w, bottom + 4, h - bottom - 10, timeMs / 1510 + 2, strength * 0.76);
    }
    ctx.restore();
}
