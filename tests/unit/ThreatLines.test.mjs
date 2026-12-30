// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { GameConfig } from '../../js/GameConfig.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { drawTurnSummary } from '../../js/render/Tactics.js';
import { drawInspection, drawThreatLines } from '../../js/render/ThreatLines.js';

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
    const stamps = [];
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
        arc(x, y, radius) { path.push(coords(x, y, radius)); },
        fill() {}, fillRect: coords,
        fillText(text, x, y, width) { labels.push([text, ...coords(x, y, width)]); },
        stroke() {
            if (path[0]?.length === 3) stamps.push({ at: tile(...path[0]), color: this.strokeStyle });
            else if (this.lineWidth <= 6) beams.push({ path, color: this.strokeStyle, alpha: this.globalAlpha });
        }
    };
    return { ctx, state, stamps, labels, beams };
}

it('首层两只蝎子的印只落在原位和下次攻击位，未检视时不加字且不重新寻路', () => {
    const state = battle();
    const rules = state.turnSystem;
    for (const method of ['getReachableTiles', 'findReachableTiles', 'calculateThreatPreview', '_computeSimulatedMonsterPositions']) {
        vi.spyOn(rules, method).mockImplementation(() => { throw new Error('重复推演'); });
    }
    const view = recorder(state);
    drawThreatLines(view);
    expect(view.stamps.map(s => s.at)).toEqual([[4, 0], [3, 2], [5, 2], [3, 3]]);
    expect(view.labels).toEqual([]);
    expect(view.beams).toHaveLength(2);
    expect(view.beams.map(b => tile(...b.path[0]))).toEqual([[3, 2], [3, 3]]);
    expect(view.beams.every(b => b.color === '#ff8265')).toBe(true);
    Object.assign(state.ui, { inspectedMonsterId: 'm1', inspectionUntil: Date.now() + 2600 });
    drawThreatLines(view);
    expect(view.labels.map(([text]) => text)).toEqual(['攻4']);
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
    expect(view.stamps.map(s => s.at)).toEqual([[5, 2], [3, 3]]);
    expect(view.labels).toEqual([]);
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

it('原地出招只作一处标记，角色移动、非战斗阶段、结束教学或无攻击时不留旧虚线', () => {
    const state = battle();
    const attack = state.threatPreview.attackers[0];
    state.threatPreview.attackers = [{ ...attack, toX: attack.fromX, toY: attack.fromY }];
    const view = recorder(state);
    drawThreatLines(view);
    expect(view.stamps).toHaveLength(1);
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
    expect(view.labels).toEqual([]);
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
