// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { GameConfig } from '../../js/GameConfig.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { drawTurnSummary } from '../../js/render/Tactics.js';
import { drawBlockedBeam, drawInspection, drawThreatLines } from '../../js/render/ThreatLines.js';

const { GRID_OFFSET_X: left, GRID_OFFSET_Y: top, TILE_SIZE: size } = GameConfig;
const tile = (x, y) => [Math.floor((x - left) / size), Math.floor((y - top) / size)];

function battle() {
    const state = new GameState();
    const floor = LevelData[0];
    Object.assign(state.player, floor.playerStart, { baseDefense: 1, baseSpeed: 1, baseAttack: 1, baseRange: 2 });
    state.walls = floor.walls;
    state.monsters = floor.monsters.map(m => ({ ...m }));
    state.exit = floor.exitPosition;
    state.turnSystem = new TurnSystem(state);
    state.energyDice = [
        { value: 1, assignedTo: 'footwork' },
        { value: 4, assignedTo: 'subjugation' },
        { value: 6, assignedTo: 'goldenBell' }
    ];
    state.turnSystem.recomputeAllocations();
    state.turnSystem.updateMonsterIntents();
    return state;
}

// 记录绘图指令，不分配画布。每条线的投影范围和整数坐标都可直接检查。
function recorder(state, nativeDash = true) {
    const ghosts = [];
    const arrows = [];
    const routes = [];
    const labels = [];
    const beams = [];
    let path;
    const coords = (...values) => {
        expect(values.every(Number.isInteger)).toBe(true);
        return values;
    };
    const ctx = {
        save: vi.fn(), restore: vi.fn(),
        setLineDash: nativeDash ? vi.fn() : undefined,
        beginPath() { path = []; },
        moveTo(x, y) { path.push(coords(x, y)); },
        lineTo(x, y) { path.at(-1).push(...coords(x, y)); },
        fill() { arrows.push({ path, color: this.fillStyle }); },
        fillRect: coords, strokeRect: coords,
        drawImage(image, ...rect) {
            const [x, y, w, h] = coords(...rect).slice(-4);
            ghosts.push({ image, at: tile(x + w / 2, y + h / 2), alpha: this.globalAlpha, rect });
        },
        fillText(text, x, y, width) { labels.push([text, ...coords(x, y, width)]); },
        stroke() {
            if (this.lineWidth > 6) return;
            const group = this.strokeStyle === '#ffdc87' ? routes : beams;
            group.push({ path, color: this.strokeStyle, alpha: this.globalAlpha });
        }
    };
    const first = { width: 100, height: 100 };
    state.spriteAnimationManager = {
        spriteCache: new Map([['giant-scorpion', new Map([['idle', [first, { width: 100, height: 100 }]]])]]),
        getCurrentFrame() { throw new Error('虚影不能读实体的当前帧'); }
    };
    return { ctx, state, first, ghosts, arrows, routes, labels, beams };
}

it('首层两只蝎子沿真实路径转弯，静止虚影与攻击标记一一对应，渲染不重复寻路', () => {
    const state = battle();
    const rules = state.turnSystem;
    for (const method of ['getReachableTiles', 'findReachableTiles', 'calculateThreatPreview', '_computeSimulatedMonsterPositions']) {
        vi.spyOn(rules, method).mockImplementation(() => { throw new Error('重复推演'); });
    }
    const view = recorder(state);
    drawThreatLines(view);
    expect(view.ghosts.map(s => s.at)).toEqual([[3, 2], [3, 3]]);
    expect(view.ghosts.every(s => s.image === view.first && s.alpha > 0 && s.alpha < 1)).toBe(true);
    expect(view.routes.map(r => tile(...r.path[0].slice(2)))).toEqual([[4, 1], [4, 2]]);
    expect(view.arrows.map(a => a.color)).toEqual(['#ffdc87', '#ff8265', '#ffdc87', '#ff8265']);
    for (const arrow of [view.arrows[0], view.arrows[2]]) {
        const [x, y, u, v, w, z] = arrow.path[0];
        expect(Math.hypot(x - (u + w) / 2, y - (v + z) / 2)).toBeGreaterThanOrEqual(23);
    }
    expect(view.labels.map(([text]) => text)).toEqual(['攻4', '攻4']);
    const [[, x1, y1], [, x2, y2]] = view.labels;
    expect(Math.abs(x1 - x2) >= 52 || Math.abs(y1 - y2) >= 34).toBe(true);
    expect(view.beams).toHaveLength(2);
    expect(view.beams.map(b => tile(...b.path[0]))).toEqual([[3, 2], [3, 3]]);
    expect(view.beams.every(b => b.color === '#ff8265')).toBe(true);
    Object.assign(state.ui, { inspectedMonsterId: 'm1', inspectionUntil: Date.now() + 2600 });
    drawThreatLines(view);
    expect(view.labels.slice(2)).toEqual(view.labels.slice(0, 2));
    expect(view.beams[2].alpha).toBeGreaterThan(view.beams[3].alpha);
    expect(view.ctx.restore).toHaveBeenCalledTimes(2);
});

it.each(['energy', 'adventurer'])('%s 使用金框位置的免伤结果，不画原地多出来的攻击', phase => {
    const state = battle();
    state.turnSystem.setLandingPreview({ x: 0, y: 4 });
    if (phase === 'adventurer') {
        state.selectedTile = state.turnSystem.plannedLanding;
        state.turnSystem.plannedLanding = null;
        state.phase = phase;
    }
    Object.assign(state.ui, { inspectedMonsterId: 'm1', inspectionUntil: Date.now() + 2600 });
    const view = recorder(state);
    drawThreatLines(view);
    expect(view.ghosts.map(s => s.at)).toEqual([[3, 3]]);
    expect(view.labels.map(([text]) => text)).toEqual(['攻4']);
    expect(view.beams).toHaveLength(1);
    expect(view.beams[0].color).toBe('#9fcdff');
    expect(view.beams[0].path.every(([x, , u]) => Math.min(x, u) >= left + size)).toBe(true);
});

it('没有虚线接口仍可读，遇到石壁或轻功标价时断开，致命时加深颜色', () => {
    const state = battle();
    state.player.hp = 1;
    const view = recorder(state, false);
    const move = { x: 2, y: 3, cost: 6 };
    drawThreatLines(view, [move]);
    expect(view.beams.length).toBe(2);
    for (const { path, color } of view.beams) {
        expect(color).toBe('#ff564e');
        expect(path.length).toBeGreaterThan(1);
        for (const [x, y, u, v] of path) {
            expect(Math.hypot(u - x, v - y)).toBeLessThan(12);
            for (let t = 0; t <= 10; t++) {
                const px = x + (u - x) * t / 10;
                const py = y + (v - y) * t / 10;
                const [gx, gy] = tile(px, py);
                expect(state.walls.some(w => w.x === gx && w.y === gy)).toBe(false);
                const dx = px - left - move.x * size;
                const dy = py - top - move.y * size;
                expect(dx >= 43 && dx <= 93 && dy >= 64 && dy <= 93).toBe(false);
            }
        }
    }
});

it('尚未放骰时攻击线也用红色，缺图使用半透明字牌，补齐首帧后原预演即可显示虚影', () => {
    const state = battle();
    state.energyDice.forEach(d => { d.assignedTo = null; });
    const view = recorder(state);
    const frames = state.spriteAnimationManager.spriteCache.get('giant-scorpion').get('idle');
    frames.length = 0;
    drawThreatLines(view);
    expect(view.beams.map(b => b.color)).toEqual(['#ff9378', '#ff9378']);
    expect(view.labels.map(([text]) => text)).toEqual(['巨', '攻4', '巨', '攻4']);
    frames.push(view.first);
    drawThreatLines(view);
    expect(view.ghosts.map(s => s.at)).toEqual([[3, 2], [3, 3]]);
});

it('异闻妖物预演从图集取同一静帧，棋格上的轻功消耗保留可见', () => {
    const state = battle();
    state.monsters[0].type = 'lantern';
    const view = recorder(state);
    const atlas = { width: 512, height: 512 };
    view.imageLoader = { getSingleImage: () => atlas };
    const moves = [{ x: 3, y: 2, cost: 3 }];
    drawThreatLines(view, moves);
    const [ghost] = view.ghosts;
    expect(ghost.image).toBe(atlas);
    expect(ghost.rect.slice(0, 4)).toEqual([0, 0, 256, 256]);
    const [, y, , h] = ghost.rect.slice(-4);
    expect(y + h).toBeLessThan(top + 2 * size + 64);
});

it.each([2, 4])('玩家与怪物相距 %i 格时，试射断在「遮挡」两侧，不加攻击数值或妖物虚影', distance => {
    const state = battle();
    const view = recorder(state);
    const target = state.monsters[1];
    Object.assign(target, { x: distance, y: 5 });
    const wall = { x: distance / 2, y: 5 };
    state.walls = [wall];
    drawBlockedBeam(view.ctx, state, state.player, target, [], wall);
    const [before, after] = view.beams[0].path;
    const mid = left + (wall.x + 0.5) * size;
    expect(before[2]).toBeLessThan(mid - 32);
    expect(after[0]).toBeGreaterThan(mid + 32);
    expect(before[2] - before[0]).toBeGreaterThanOrEqual(10);
    expect(after[2] - after[0]).toBeGreaterThanOrEqual(10);
    expect(view.labels).toEqual([]);
    expect(view.ghosts).toEqual([]);
});

it('原地出招不加虚影，角色移动、非战斗阶段、结束教学或无攻击时不留旧虚线', () => {
    const state = battle();
    const attack = state.threatPreview.attackers[0];
    state.threatPreview.attackers = [{ ...attack, toX: attack.fromX, toY: attack.fromY }];
    const view = recorder(state);
    drawThreatLines(view);
    expect(view.ghosts).toHaveLength(0);
    expect(view.routes).toHaveLength(0);
    expect(view.labels.map(([text]) => text)).toEqual(['攻4']);
    state.phase = 'monster_move';
    drawThreatLines(view);
    state.phase = 'adventurer';
    state.player.isMoving = true;
    drawThreatLines(view);
    state.player.isMoving = false;
    state.practice = { finishedAt: 0 };
    drawThreatLines(view);
    state.practice = null;
    state.threatPreview = { attackers: [] };
    drawThreatLines(view);
    expect(view.ctx.save).toHaveBeenCalledTimes(1);
});

it.each(['energy', 'adventurer'])('%s 长按只给脚下、可走格中移动后会中招的位置画红框，切怪复用预演', phase => {
    const state = battle();
    const rules = state.turnSystem;
    const moves = rules.allocationMoves;
    expect(moves.map(m => [m.x, m.y]).sort()).toEqual([[0, 4], [1, 5]]);
    state.phase = phase;
    const view = recorder(state);
    const marked = [];
    view.ctx.strokeRect = (x, y, w) => {
        if (w === size - 20) marked.push(tile(x, y));
    };
    const calc = vi.spyOn(rules, 'calculateThreatPreview');
    drawInspection(view, moves);
    expect(calc).not.toHaveBeenCalled();
    Object.assign(state.ui, { inspectedMonsterId: 'm1', inspectionUntil: Date.now() + 2600 });
    drawInspection(view, moves);
    expect(marked).toEqual([[0, 5], [1, 5]]);
    marked.length = 0;
    state.ui.inspectedMonsterId = 'm2';
    drawInspection(view, moves);
    expect(marked.sort()).toEqual([[0, 4], [0, 5], [1, 5]]);
    expect(calc).toHaveBeenCalledTimes(2);
    state.monsters[0].hp = 0;
    rules.updateMonsterIntents();
    calc.mockClear();
    drawInspection(view, moves);
    expect(calc).toHaveBeenCalledTimes(2);
});

it('检视结束时原地选框与相连的强调线一起消失，再评估重投仍能找到上次看的妖物', () => {
    const state = battle();
    Object.assign(state.ui, { inspectedMonsterId: 'm1', inspectionUntil: Date.now() - 1 });
    const view = recorder(state);
    drawInspection(view, state.turnSystem.allocationMoves);
    expect(view.ctx.save).not.toHaveBeenCalled();
    drawThreatLines(view);
    expect(view.labels.map(([text]) => text)).toEqual(['攻4', '攻4']);
    expect(view.beams.map(b => b.alpha)).toEqual([1, 1]);
    expect(state.ui.inspectedMonsterId).toBe('m1');
});

it.each([
    [2, 2, [3, 4, 5], 5, 3, 'm1', 'm2', 4],
    [5, 3, [3, 5, 5], 2, 5, 'm3', 'm1', 5]
])('第 %i 层长按远处同名妖物只说它的距离，松开后才重新提示近处目标',
    (level, attack, dice, x, y, near, far, distance) => {
        const floor = LevelData[level - 1];
        const state = battle();
        const rules = state.turnSystem;
        Object.assign(state, {
            levelIndex: level, exit: floor.exitPosition, walls: floor.walls,
            monsters: floor.monsters.map(m => ({ ...m }))
        });
        Object.assign(state.player, floor.playerStart, { baseAttack: attack });
        state.energyDice.forEach((d, i) => { d.value = dice[i]; });
        rules.recomputeAllocations();
        rules.updateMonsterIntents();
        expect(rules.beginAdventurerPhase()).toBe(true);
        expect(rules.spendFootwork(rules.findPathTo(x, y).cost)).toBe(true);
        Object.assign(state.player, { x, y });
        rules.updateMonsterIntents();
        expect(rules.attackMonster(near)).toBe(true);
        const read = () => {
            const output = [];
            const ctx = { fillText: str => output.push(str) };
            drawTurnSummary({ state, ctx }, { x: 35, y: 894, w: 680 });
            return output[1];
        };
        Object.assign(state.ui, { inspectedMonsterId: far, inspectionUntil: Date.now() + 2600 });
        expect(read()).toContain(`这只距你 ${distance} 格，射程 2 格`);
        expect(rules.attackMonster(far)).toBe(false);
        state.ui.inspectedMonsterId = near;
        expect(read()).toMatch(/出 1 剑/);
        state.ui.inspectionUntil = 0;
        expect(read()).toMatch(/可击杀|可斩/);
        if (level === 2) {
            Object.assign(state.ui, { inspectedMonsterId: far, inspectionUntil: Date.now() + 2600 });
            state.turn.range = distance;
            expect(read()).toContain('石壁');
            expect(rules.attackMonster(far)).toBe(false);
        }
    });
