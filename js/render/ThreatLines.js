import { inspectionTarget, visibleLanding } from '../Interaction.js';
import { GameConfig } from '../GameConfig.js';
import { MONSTER_SPRITE_MAP } from '../AssetManifests.js';
import { drawFrames } from './drawAsset.js';
import { drawSpirit } from './MoonCourt.js';

const { TILE_SIZE, GRID_OFFSET_X, GRID_OFFSET_Y, FONTS, COLORS } = GameConfig;
const ink = '#161221';
const advance = '#ffdc87';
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
function protectedAreas(state, landing, moves, blockedWall) {
    const boxes = [];
    function protect(tile, left, top, right, bottom) {
        const { x, y } = at(tile, 0, 0);
        boxes.push([x + left, y + top, x + right, y + bottom]);
    }
    if (landing) protect(landing, -2, -2, 102, 102);
    for (const wall of state.walls) {
        // 试射只有两格时，墙与双方相邻。断在「遮挡」字牌两侧，留出墙边的短线。
        if (same(blockedWall, wall)) protect(wall, 12, 12, 88, 88);
        else protect(wall, -3, -3, 103, 103);
    }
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

function clear(areas, x, y, halfW, halfH) {
    return !areas.some(([l, t, r, b]) => x + halfW > l && x - halfW < r && y + halfH > t && y - halfH < b);
}

// 预演落点上可能还有轻功标价、灯印或即将移开的棋子。左上角给缩小的虚影留位。
function placeGhost(areas, tile) {
    const center = at(tile, 50, 50);
    const full = clear(areas, center.x, center.y, 44, 44);
    const { x, y } = full ? center : at(tile, 24, 25);
    const radius = full ? 40 : 19;
    areas.push([x - radius, y - radius, x + radius, y + radius]);
    return { x, y, radius };
}

// 优先沿攻击线标数值。贴身攻击时，改放在接触点附近的空位，避免压住人物和盾牌。
function placeLabel(areas, from, to, grid) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    for (const offset of [0, 58, -58, 96, -96]) {
        for (const t of [0.35, 0.5, 0.65, 0.22, 0.78]) {
            const x = Math.round(from.x + t * dx + offset * dy / length);
            const y = Math.round(from.y + t * dy - offset * dx / length);
            if (x - 27 < GRID_OFFSET_X || y - 19 < GRID_OFFSET_Y
                || x + 27 > GRID_OFFSET_X + grid.cols * TILE_SIZE || y + 19 > GRID_OFFSET_Y + grid.rows * TILE_SIZE
                || !clear(areas, x, y, 27, 19)) continue;
            areas.push([x - 27, y - 19, x + 27, y + 19]);
            return { x, y };
        }
    }
    return null;
}

// 和真实妖物行动共用同一条 previous 链，按前进顺序绘制，转弯时不穿墙。
function movement(lastStep, ghost, areas) {
    const segments = [];
    let end = ghost;
    for (let step = lastStep?.previous; step; step = step.previous) {
        const start = at(step, 50, 50);
        segments.unshift(...visibleSegments(start, end, areas));
        end = start;
    }
    return segments;
}

function plan(state, preview, landing, moves) {
    const areas = protectedAreas(state, landing, moves);
    const target = at(landing || state.player, 50, 50);
    const lines = [];
    for (const attack of preview.attackers) {
        const source = state.monsters.find(m => m.id === attack.id && m.hp > 0);
        if (!source) continue;
        const tile = { x: attack.toX, y: attack.toY };
        const ghost = same(source, tile) ? null : placeGhost(areas, tile);
        lines.push({ attack, source, ghost, origin: ghost || at(tile, 50, 50) });
    }
    for (const line of lines) line.label = placeLabel(areas, line.origin, target, state.grid);
    for (const line of lines) {
        line.move = line.ghost ? movement(line.attack.lastStep, line.ghost, areas) : [];
        line.shot = visibleSegments(line.origin, target, areas);
    }
    return lines;
}

function drawBeam(ctx, segments, color, focus, dashed = true) {
    if (!segments.length) return;
    const nativeDash = typeof ctx.setLineDash === 'function';
    ctx.beginPath();
    for (const [x, y, u, v] of segments) {
        if (!dashed || nativeDash) {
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
    if (dashed && nativeDash) {
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = focus ? -Math.floor((Date.now() % 850) / 50) : 0;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = focus ? 6 : 4;
    ctx.stroke();
    if (dashed && nativeDash) ctx.setLineDash([]);
}

export function drawBlockedBeam(ctx, state, from, to, moves, wall) {
    const areas = protectedAreas(state, from, moves, wall);
    const segments = visibleSegments(at(from, 50, 50), at(to, 50, 50), areas);
    ctx.save();
    drawBeam(ctx, segments, COLORS.ATTACK, false);
    ctx.restore();
}

function drawDirection(ctx, segments, color, focus, dashed) {
    drawBeam(ctx, segments, color, focus, dashed);
    for (let i = segments.length - 1; i >= 0; i--) {
        const [x, y, u, v] = segments[i];
        const distance = Math.hypot(u - x, v - y);
        if (dashed && distance < 9) continue;
        // 紧邻虚影或擦过墙角时，实线只剩十来个像素，移动箭头仍需能辨清方向。
        const scale = (dashed ? Math.min(22, distance) : 24) / distance;
        const dx = (u - x) * scale;
        const dy = (v - y) * scale;
        ctx.beginPath();
        ctx.moveTo(u, v);
        ctx.lineTo(Math.round(u - dx + dy / 2), Math.round(v - dy - dx / 2));
        ctx.lineTo(Math.round(u - dx - dy / 2), Math.round(v - dy + dx / 2));
        ctx.fillStyle = color;
        ctx.fill();
        break;
    }
}

function drawGhost(renderer, { source, ghost }) {
    const { x, y, radius } = ghost;
    const { ctx, state } = renderer;
    const frames = state.spriteAnimationManager?.spriteCache?.get(MONSTER_SPRITE_MAP[source.type])?.get('idle');
    const size = 2 * radius;
    ctx.strokeStyle = advance;
    ctx.lineWidth = 2;
    ctx.setLineDash?.([7, 5]);
    ctx.strokeRect(x - radius, y - radius, size, size);
    ctx.setLineDash?.([]);
    // 只取静止首帧。绘制失败沿用图集或字牌，绝不推进实体动画。
    if (drawFrames(ctx, frames, 0, x - radius, y - radius, size)
        || drawSpirit(renderer, source.type, x, y, size, true)) return;
    ctx.fillStyle = COLORS.TEXT;
    ctx.font = `bold ${radius}px ${FONTS.TITLE}`;
    ctx.fillText(source.name?.[0] || '妖', x, y, size);
}

function drawAttack(ctx, { label, attack }, color) {
    ctx.fillStyle = color;
    ctx.fillRect(label.x - 26, label.y - 17, 52, 34);
    ctx.fillStyle = ink;
    ctx.fillRect(label.x - 24, label.y - 15, 48, 30);
    ctx.fillStyle = COLORS.TEXT;
    ctx.font = `bold 24px ${FONTS.UI}`;
    ctx.fillText(`攻${attack.attack}`, label.x, label.y, 46);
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
    // 教学会逐帧过滤可走格，数组不同但格子相同时仍可复用路径和标记。
    if (entry?.preview !== preview || entry.landing !== landing || (entry.moves !== moves
        && (!moves || moves.length !== entry.moves?.length || moves.some((m, i) => m !== entry.moves[i])))) {
        entry = { preview, moves, landing, lines: plan(state, preview, landing, moves) };
        cache.set(renderer, entry);
    }
    const selected = inspectionTarget(state);
    const pending = state.phase === 'energy' && state.energyDice.some(d => !d.assignedTo);
    const damage = rules?.pendingGuard?.target.loss ?? preview.predictedDamage;
    const uncertain = pending && (!state.energyDice.some(d => d.assignedTo === 'goldenBell')
        || (rules?.pendingGuard && rules.pendingGuard.target.bestLoss !== damage));
    const color = uncertain ? '#ff9378' : damage <= 0 ? '#9fcdff' : damage >= state.player.hp ? '#ff564e' : '#ff8265';
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const line of entry.lines) {
        const focus = selected === line.attack.id;
        ctx.globalAlpha = !selected || focus ? 1 : 0.38;
        drawDirection(ctx, line.move, advance, focus, false);
        drawDirection(ctx, line.shot, color, focus, true);
    }
    for (const line of entry.lines) {
        const focus = selected === line.attack.id;
        if (line.ghost) {
            ctx.globalAlpha = !selected || focus ? 0.6 : 0.22;
            drawGhost(renderer, line);
        }
        if (line.label) {
            ctx.globalAlpha = !selected || focus ? 1 : 0.55;
            drawAttack(ctx, line, color);
        }
    }
    ctx.restore();
}
