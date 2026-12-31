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

// 两端互换时，按双方各自为起点时经过的全部格子检查石壁。
export function firstBlockingWall(grid, walls, x0, y0, x1, y1) {
    // 视线每次走一整格。缺失或带小数的终点永远不可能到达。
    if (!grid || !Number.isInteger(x0) || !Number.isInteger(y0) || !Number.isInteger(x1) || !Number.isInteger(y1)
        || x0 < 0 || x0 >= grid.cols || x1 < 0 || x1 >= grid.cols
        || y0 < 0 || y0 >= grid.rows || y1 < 0 || y1 >= grid.rows) return undefined;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = (x0 < x1) ? 1 : -1;
    const sy = (y0 < y1) ? 1 : -1;
    let err = dx - dy;

    let x = x0;
    let y = y0;

    while (true) {
        if (x === x1 && y === y1) break;

        if (x !== x0 || y !== y0) {
            const wall = walls.find(w => w.x === x && w.y === y);
            if (wall) return wall;
        }

        const e2 = 2 * err;
        // 射线在下一列或下一行恰好平分两格时，反向寻线会取另一格。
        // 先查斜侧，再按原步进查直侧。任一侧有墙即双方受阻。
        if (e2 === -dy || e2 === dx) {
            const other = walls.find(w => w.x === x + sx && w.y === y + sy);
            if (other) return other;
        }
        if (e2 > -dy) { err -= dy; x += sx; }
        if (e2 < dx) { err += dx; y += sy; }
    }
    return null;
}
