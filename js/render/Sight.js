import { GameConfig } from '../GameConfig.js';

const { COLORS, GRID_OFFSET_X: left, GRID_OFFSET_Y: top, TILE_SIZE: size } = GameConfig;
const cache = new WeakMap();

// 相邻暗格共用边不描线。斜纹每半格重复，在跨格时仍是同一条直线。
function shade(plan, x, y) {
    const { cols, blocked, edges, stripes } = plan;
    const i = y * cols + x;
    const l = left + x * size;
    const t = top + y * size;
    const r = l + size;
    const b = t + size;
    if (!blocked[i - cols]) edges.push([l, t, r, t]);
    if (!blocked[i + cols]) edges.push([l, b, r, b]);
    if (!x || !blocked[i - 1]) edges.push([l, t, l, b]);
    if (x === cols - 1 || !blocked[i + 1]) edges.push([r, t, r, b]);
    for (let d = size / 4; d < 2 * size; d += size / 2) {
        const a = Math.round(Math.max(0, d - size));
        const z = Math.round(Math.min(size, d));
        stripes.push([l + a, t + z, l + z, t + a]);
    }
}

// 入层会替换 walls。只在换图或主角换格时重算整盘，射程、骰面、落点预览都不改变视野。
function sight(state) {
    const { grid: { rows, cols }, walls, player, turnSystem } = state;
    const saved = cache.get(turnSystem);
    if (saved?.walls === walls && saved.rows === rows && saved.cols === cols
        && saved.x === player.x && saved.y === player.y) return saved;
    const plan = {
        rows, cols, walls, x: player.x, y: player.y, blocked: [], dark: [], light: [], edges: [], stripes: []
    };
    const stone = new Set(walls.map(w => w.y * cols + w.x));
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const i = y * cols + x;
            if (stone.has(i)) continue;
            const wall = turnSystem.firstBlockingWall(player.x, player.y, x, y);
            plan.blocked[i] = wall;
            (wall ? plan.dark : plan.light).push([left + x * size, top + y * size]);
        }
    }
    plan.blocked.forEach((wall, i) => {
        if (wall) shade(plan, i % cols, Math.floor(i / cols));
    });
    cache.set(turnSystem, plan);
    return plan;
}

function trace(ctx, lines, dashed = false) {
    ctx.beginPath();
    for (const [x, y, u, v] of lines) {
        if (dashed && !ctx.setLineDash) {
            // 不支持虚线的基础库。边长恰为一格，分成五段短划。
            for (let i = 4; i < size; i += 20) {
                ctx.moveTo(x === u ? x : x + i, y === v ? y : y + i);
                ctx.lineTo(x === u ? u : x + i + 12, y === v ? v : y + i + 12);
            }
        } else {
            ctx.moveTo(x, y);
            ctx.lineTo(u, v);
        }
    }
}

export function drawSight({ ctx, state }) {
    if (!state.turnSystem?.firstBlockingWall || !['rolling', 'energy', 'adventurer', 'monster_move', 'monster_attack'].includes(state.phase)
        || !state.monsters.some(m => m.hp > 0)) return;
    const { light, dark, edges, stripes, blocked } = sight(state);
    ctx.save();
    ctx.fillStyle = COLORS.SIGHT_LIGHT;
    for (const [x, y] of light) ctx.fillRect(x, y, size, size);
    if (dark.length) {
        ctx.fillStyle = COLORS.SIGHT_DARK;
        for (const [x, y] of dark) ctx.fillRect(x, y, size, size);
        trace(ctx, stripes);
        ctx.strokeStyle = COLORS.SIGHT_HATCH;
        ctx.lineWidth = 3;
        ctx.stroke();
        trace(ctx, edges, true);
        ctx.setLineDash?.([12, 8]);
        ctx.strokeStyle = COLORS.SIGHT_INK;
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = COLORS.SIGHT_EDGE;
        ctx.lineWidth = 3;
        ctx.stroke();
    }
    ctx.restore();
    return blocked;
}
