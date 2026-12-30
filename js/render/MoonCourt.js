import { GameConfig } from '../GameConfig.js';
import { drawAsset } from './drawAsset.js';

const { GRID_OFFSET_X: left, GRID_OFFSET_Y: top, TILE_SIZE: tile } = GameConfig;

const spirits = ['lantern', 'paper', 'fox', 'guardian'];

// 同一张原画图集供新妖在棋盘与图鉴中使用。加载失败则由调用方保留字牌。
export function drawSpirit({ ctx, imageLoader }, type, cx, cy, size = 83, still = false) {
    const index = spirits.indexOf(type);
    if (index < 0) return false;
    const atlas = imageLoader?.getSingleImage('spirits');
    if (!atlas) return false;
    const w = Math.floor(atlas.width / 2);
    const h = Math.floor(atlas.height / 2);
    const bob = !still && index < 2 ? Math.round(2 * Math.sin(Date.now() / 340 + cx)) : 0;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    const drawn = drawAsset(ctx, atlas, (index % 2) * w, Math.floor(index / 2) * h, w, h,
        Math.round(cx - size / 2), Math.round(cy - size / 2) + bob, size, size);
    ctx.restore();
    return drawn;
}

// 月庭和石障随静态层缓存，网格由游戏直接绘制，保持触摸边界和格线重合。
export function drawMoonCourt(ctx, image, { rows, cols }) {
    if (!image) return false;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (!drawAsset(ctx, image, left, top, cols * tile, rows * tile)) {
        ctx.restore();
        return false;
    }
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const x = left + col * tile;
            const y = top + row * tile;
            ctx.fillStyle = (row + col) % 2 ? 'rgba(7, 18, 31, 0.18)' : 'rgba(174, 209, 219, 0.06)';
            ctx.fillRect(x, y, tile, tile);
            ctx.strokeStyle = 'rgba(3, 11, 22, 0.45)';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 2, y + 2, tile - 4, tile - 4);
        }
    }
    ctx.restore();
    return true;
}

// 图集从左至右、从上至下依次是石狮、灯龛、松石、阶梯。
export function drawStoneWard(ctx, atlas, quadrant, x, y) {
    const width = Math.floor(atlas.width / 2);
    const height = Math.floor(atlas.height / 2);
    const col = quadrant % 2;
    const row = Math.floor(quadrant / 2);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (quadrant !== 3) {
        ctx.fillStyle = 'rgba(6, 11, 21, 0.53)';
        ctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
        ctx.strokeStyle = 'rgba(150, 158, 155, 0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 5, y + 5, tile - 10, tile - 10);
    }
    const drawn = drawAsset(ctx, atlas, col * width, row * height, width, height, x, y, tile, tile);
    ctx.restore();
    return drawn;
}

// 灯尘只在画轴外侧活动，永远不和预伤、棋子或可点位置混在一起。
export function drawCourtLights(ctx, act, grid, now = Date.now()) {
    const { particleType: kind, particleColor: ink } = act;
    const seconds = now / 1000;
    const height = tile * grid.rows;
    const right = left + tile * grid.cols;
    const rise = kind === 'ember' ? 42 : kind === 'dust' ? 18 : 9;
    ctx.save();
    ctx.fillStyle = ink;
    for (let i = 0; i < 8; i++) {
        const phase = i * 2.37;
        const pulse = 0.5 + 0.5 * Math.sin(seconds * (kind === 'star' ? 1.45 : 1.1) + phase);
        const offset = kind === 'star' ? i * 67 : i * 83 + seconds * (rise + i % 3 * 5);
        const t = (offset / height + 0.09) % 1;
        const space = 38 + Math.round(11 * Math.sin(phase + (kind === 'star' ? 0 : seconds * 0.84)));
        const x = i % 2 ? right + space : left - space;
        const y = top + Math.round(height * (1 - t));
        const light = (0.16 + 0.62 * pulse) * Math.min(1, t * 8, (1 - t) * 8);
        ctx.globalAlpha = light;
        ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.globalAlpha = light * (kind === 'wisp' ? 0.18 : 0.39);
        if (kind === 'star') {
            ctx.fillRect(x - 5, y, 11, 1);
            ctx.fillRect(x, y - 5, 1, 11);
        } else if (kind === 'wisp') {
            ctx.fillRect(x - 3, y - 3, 7, 7);
            ctx.fillRect(x - 1, y - 7, 3, 6);
        } else if (kind === 'ember') {
            ctx.fillRect(x, y + 2, 2, 3);
        }
    }
    ctx.restore();
}
