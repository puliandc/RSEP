// 次序决定等长路线和妖物选格。直走在前，同分时沿用先找到的路径。
const steps = [
    { dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 },
    { dx: 1, dy: 1 }, { dx: 1, dy: -1 }, { dx: -1, dy: 1 }, { dx: -1, dy: -1 }
].map(step => ({ ...step, cost: stepCost(step.dx, step.dy) }));

export function stepCost(dx, dy) {
    if (dx === 0 && dy === 0) return 0;
    if (!Number.isInteger(dx) || !Number.isInteger(dy) || Math.abs(dx) > 1 || Math.abs(dy) > 1) return Infinity;
    return dx && dy ? 3 : 2;
}

// 最短路按已耗轻功分组，在同一组中按发现顺序展开。只在需要时保留路径。
// 玩家不能穿妖；妖物可借道，不能穿过正在预演的玩家位置。
export function reachable(state, origin, budget, { pass = false, avoid, trace = false, path = false }) {
    if (budget < steps[0].cost) return [];
    const { grid: { rows, cols }, walls, monsters } = state;
    const cells = new Array(rows * cols);
    for (const w of walls) cells[w.y * cols + w.x] = null;
    if (!pass) {
        for (const m of monsters) {
            if (m.hp > 0) cells[m.y * cols + m.x] = null;
        }
    }
    if (avoid) cells[avoid.y * cols + avoid.x] = null;
    // 从假想落点再走时可以回到原格。只有为其他棋子寻路才需另避开玩家。
    if (avoid && !pass) cells[state.player.y * cols + state.player.x] = null;
    const start = { x: origin.x, y: origin.y, cost: 0 };
    if (path) start.path = [];
    cells[start.y * cols + start.x] = start;
    const result = [];
    const groups = [[start]];
    for (let used = 0; used < groups.length && used + steps[0].cost <= budget; used++) {
        if (!groups[used]) continue;
        for (const current of groups[used]) {
            if (current.cost !== used) continue;
            for (const step of steps) {
                const cost = used + step.cost;
                if (cost > budget) break;
                const x = current.x + step.dx;
                const y = current.y + step.dy;
                if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
                const key = y * cols + x;
                let tile = cells[key];
                if (tile === null || (tile && tile.cost <= cost)) continue;
                if (!tile) {
                    tile = { x, y, cost };
                    cells[key] = tile;
                    result.push(tile);
                } else tile.cost = cost;
                if (trace) tile.previous = current;
                if (path) tile.path = [...current.path, { x, y, stepCost: step.cost }];
                if (!groups[cost]) groups[cost] = [];
                groups[cost].push(tile);
            }
        }
    }
    return result;
}
