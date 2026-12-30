import { inspectionTarget, visibleLanding } from '../Interaction.js';
import { GameConfig } from '../GameConfig.js';

const { TILE_SIZE, GRID_OFFSET_X, GRID_OFFSET_Y, FONTS, COLORS } = GameConfig;
const ink = '#161221';
const cache = new WeakMap();

function at(tile, dx, dy) {
    return {
        x: Math.round(GRID_OFFSET_X + tile.x * TILE_SIZE + dx),
        y: Math.round(GRID_OFFSET_Y + tile.y * TILE_SIZE + dy)
    };
}

function same(a, b) {
    return a?.x === b.x && a.y === b.y;
}

// 线条在棋子之后绘制。给落点金框、墙、人物与标价留白，连描边一起避开。
function protectedAreas(state, landing, moves) {
    const boxes = [];
    function protect(tile, left, top, right, bottom) {
        const { x, y } = at(tile, 0, 0);
        boxes.push([x + left, y + top, x + right, y + bottom]);
    }
    if (landing) protect(landing, -2, -2, 102, 102);
    for (const wall of state.walls) protect(wall, -3, -3, 103, 103);
    for (const m of state.monsters) if (m.hp > 0) protect(m, 3, 2, 97, 99);
    protect(state.player, 6, 6, 94, 94);
    for (const tile of moves || []) protect(tile, 39, 60, 97, 97);
    for (const tile of state.sigils || []) protect(tile, 4, 52, 44, 97);
    if (state.evidence && !state.evidence.taken) protect(state.evidence, 53, 4, 98, 48);
    if (state.riddle?.lamp) protect(state.riddle.lamp, 48, 4, 96, 65);
    if (state.exit?.x >= 0) protect(state.exit, 56, 1, 99, 44);
    return boxes;
}

// 直线与每个遮挡矩形在横、纵轴的交集给出不可画的区间。只保留其余线段，
// 不重算妖物的移动路线，也不把当前位置到下一落点误画成进攻方向。
function visibleSegments(a, b, boxes) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (!length) return [];
    const cuts = [];
    for (const [left, top, right, bottom] of boxes) {
        if (!dx && (a.x < left || a.x > right)) continue;
        if (!dy && (a.y < top || a.y > bottom)) continue;
        const x0 = dx ? ((dx > 0 ? left : right) - a.x) / dx : 0;
        const x1 = dx ? ((dx > 0 ? right : left) - a.x) / dx : 1;
        const y0 = dy ? ((dy > 0 ? top : bottom) - a.y) / dy : 0;
        const y1 = dy ? ((dy > 0 ? bottom : top) - a.y) / dy : 1;
        const start = Math.max(x0, y0, 0);
        const end = Math.min(x1, y1, 1);
        if (start < end) cuts.push([start, end]);
    }
    cuts.sort((u, v) => u[0] - v[0]);
    cuts.push([1, 1]);
    const segments = [];
    let head = 0;
    for (const [start, end] of cuts) {
        if ((start - head) * length >= 5) {
            segments.push([Math.round(a.x + dx * head), Math.round(a.y + dy * head),
                Math.round(a.x + dx * start), Math.round(a.y + dy * start)]);
        }
        head = Math.max(head, end);
    }
    return segments;
}

function plan(state, preview, landing, moves) {
    const areas = protectedAreas(state, landing, moves);
    const target = at(landing || state.player, 50, 50);
    const lines = [];
    for (const attack of preview.attackers) {
        const index = state.monsters.findIndex(m => m.id === attack.id && m.hp > 0);
        if (index < 0) continue;
        const source = state.monsters[index];
        const tile = { x: attack.toX, y: attack.toY };
        const moved = !same(source, tile);
        const occupied = same(state.player, tile) || state.monsters.some(m => m.hp > 0 && same(m, tile));
        // 预演时妖物可以占用玩家即将离开的格。此时把落点印移到右侧，给原棋子留位。
        const aim = occupied ? at(tile, 84, 57) : at(tile, 25, 29);
        const origin = at(source, 16, 57);
        const numbered = moved && !occupied && !same(state.riddle?.lamp, tile)
            && !same(state.evidence, tile) && !same(state.exit, tile);
        const segments = visibleSegments(occupied ? at(tile, 50, 50) : aim, target, areas);
        lines.push({ attack, index, origin, aim, moved, occupied, numbered, segments });
    }
    return lines;
}

function drawBeam(ctx, segments, color, focus) {
    if (!segments.length) return;
    const nativeDash = typeof ctx.setLineDash === 'function';
    ctx.beginPath();
    for (const [x, y, u, v] of segments) {
        if (nativeDash) {
            ctx.moveTo(x, y);
            ctx.lineTo(u, v);
            continue;
        }
        const length = Math.hypot(u - x, v - y);
        for (let i = 0; i < length; i += 17) {
            const end = Math.min(i + 10, length);
            ctx.moveTo(Math.round(x + (u - x) * i / length), Math.round(y + (v - y) * i / length));
            ctx.lineTo(Math.round(x + (u - x) * end / length), Math.round(y + (v - y) * end / length));
        }
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = focus ? 9 : 7;
    ctx.stroke();
    if (nativeDash) {
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = focus ? -Math.floor((Date.now() % 850) / 50) : 0;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = focus ? 6 : 4;
    ctx.stroke();
    if (nativeDash) ctx.setLineDash([]);
}

// 同名妖物也能凭印形一一对应。顺序取原队列，另一只离开射程不会改变这一只的印形。
function seal(ctx, { x, y }, index, radius, color, focus) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.strokeStyle = focus ? COLORS.ACTIVE : color;
    ctx.lineWidth = focus ? 4 : 2;
    ctx.stroke();
    ctx.fillStyle = color;
    const r = radius - 5;
    ctx.beginPath();
    if (index === 0) {
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r, y);
        ctx.lineTo(x, y + r);
        ctx.lineTo(x - r, y);
    } else if (index === 1) {
        ctx.arc(x, y, r - 1, 0, Math.PI * 2);
    } else if (index === 2) {
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r, y + r - 2);
        ctx.lineTo(x - r, y + r - 2);
    } else {
        ctx.fillRect(x - r + 2, y - r + 2, r * 2 - 4, r * 2 - 4);
        return;
    }
    ctx.fill();
}

function drawPair(ctx, line, color, focus) {
    const { attack, origin, index, moved, aim, numbered, occupied } = line;
    seal(ctx, origin, index, 14, color, focus);
    if (!moved) return;
    if (focus && numbered) {
        ctx.fillStyle = ink;
        ctx.fillRect(aim.x, aim.y - 16, 68, 32);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = COLORS.TEXT;
        ctx.font = `bold 24px ${FONTS.UI}`;
        ctx.fillText(`攻${attack.attack}`, aim.x + 42, aim.y + 1, 45);
    }
    seal(ctx, aim, index, occupied ? 14 : 17, color, focus);
}

// 同一局面的预伤对象必随配骰、移步和出剑更新。仅在检视期间按需计算，每格只推演一次。
const inspections = new WeakMap();

function projectedAttackers(state, tile) {
    let byTile = inspections.get(state.threatPreview);
    if (!byTile) {
        byTile = new Map();
        inspections.set(state.threatPreview, byTile);
    }
    const key = tile.y * state.grid.cols + tile.x;
    if (!byTile.has(key)) byTile.set(key, state.turnSystem.calculateThreatPreview(null, tile).attackers);
    return byTile.get(key);
}

export function drawInspection({ state, ctx }, reachable) {
    const id = inspectionTarget(state);
    if (!id || state.player.isMoving || !state.threatPreview || state.practice?.finishedAt != null) return;
    const monster = state.monsters.find(m => m.id === id && m.hp > 0);
    if (!monster) return;
    const hits = a => a.id === id;
    function mark(tile) {
        const { x, y } = at(tile, 10, 10);
        ctx.fillRect(x, y, TILE_SIZE - 20, TILE_SIZE - 20);
        ctx.strokeRect(x, y, TILE_SIZE - 20, TILE_SIZE - 20);
    }
    ctx.save();
    ctx.fillStyle = 'rgba(229, 70, 48, 0.25)';
    ctx.strokeStyle = '#ff8064';
    ctx.lineWidth = 4;
    ctx.setLineDash?.([12, 5]);
    if (state.threatPreview.attackers.some(hits)) mark(state.player);
    for (const tile of reachable || []) {
        if (projectedAttackers(state, tile).some(hits)) mark(tile);
    }
    ctx.setLineDash?.([]);
    const { x, y } = at(monster, 3, 3);
    ctx.strokeStyle = GameConfig.COLORS.ACTIVE;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, TILE_SIZE - 6, TILE_SIZE - 6);
    ctx.restore();
}

export function drawThreatLines(renderer, reachable) {
    const { state, ctx } = renderer;
    if (!['energy', 'adventurer'].includes(state.phase) || state.player.isMoving || state.practice?.finishedAt != null) return;
    const rules = state.turnSystem;
    const landing = visibleLanding(state);
    const preview = landing?.threat || state.threatPreview;
    if (!preview?.attackers?.length) return;
    const moves = reachable || (state.phase === 'energy' ? rules?.allocationMoves : rules?.moveCache?.tiles);
    let entry = cache.get(renderer);
    if (entry?.preview !== preview || entry.moves !== moves || entry.landing !== landing) {
        entry = { preview, moves, landing, lines: plan(state, preview, landing, moves) };
        cache.set(renderer, entry);
    }
    const selected = inspectionTarget(state);
    const pending = state.phase === 'energy' && state.energyDice.some(d => !d.assignedTo);
    const damage = rules?.pendingGuard?.target.loss ?? preview.predictedDamage;
    const uncertain = pending && (!state.energyDice.some(d => d.assignedTo === 'goldenBell')
        || (rules?.pendingGuard && rules.pendingGuard.target.bestLoss !== damage));
    const color = uncertain ? '#ffcd86' : damage <= 0 ? '#9fcdff' : damage >= state.player.hp ? '#ff564e' : '#ff8265';
    ctx.save();
    for (const line of entry.lines) {
        const focus = selected === line.attack.id;
        ctx.globalAlpha = !selected || focus ? 1 : 0.38;
        drawBeam(ctx, line.segments, color, focus);
    }
    for (const line of entry.lines) {
        const focus = selected === line.attack.id;
        ctx.globalAlpha = !selected || focus ? 1 : 0.55;
        drawPair(ctx, line, color, focus);
    }
    ctx.restore();
}
