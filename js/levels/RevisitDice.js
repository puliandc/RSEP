// 沿用 scripts/check-case-boards.mjs 的候选编号 n 与随机数公式。
// 每行 4 案，每案按 5、9、11 层列出 n。离线另筛取证路线，允许超过原脚本的尝试上限。
// node scripts/check-revisits.mjs 可复核每层至少两种首配。走法只存于 scripts/。
export const evidenceFloors = [5, 9, 11];
const attempts = [
    9, 7, 12, 5, 11, 64, 15, 8, 30, 3, 14, 3,
    5, 6, 5, 16, 12, 5, 8, 16, 276, 13, 10, 33,
    9, 6, 1, 1, 22, 3, 2, 9, 15, 4, 2, 5,
    3, 2, 8, 15, 15, 11, 5, 23, 16, 12, 1, 24,
    13, 10, 3, 12, 7, 5, 14, 5, 113, 13, 4, 2,
    4, 16, 13, 15, 9, 27, 2, 13, 19, 14, 7, 19,
    4, 8, 153, 6, 2, 10, 1, 8, 21, 5, 19, 8,
    15, 20, 11, 14, 12, 48, 4, 10, 9, 2, 13, 1,
    4, 31, 12, 6, 154, 12, 3, 4, 3, 2, 3, 8,
    2, 31, 2121, 16, 15, 13, 9, 8, 3, 1, 12, 19,
    5, 10, 156, 8, 5, 693, 3, 9, 4, 16, 9, 22,
    1, 27, 9, 1, 11, 16, 8, 8, 7, 2, 4, 6
];

const multiplier = 1664525;
const increment = 1013904223;

// 每轮三骰，首轮从 1 开始。仿射变换反复平方可直接定位任一轮。
// 增量为奇数且乘数模 4 余 1，周期为 2^32，跳过的步数也可按此取模。
function skipTurns(seed, turns) {
    let a = multiplier;
    let b = increment;
    for (let steps = Math.imul(turns, 3) >>> 0; steps; steps >>>= 1) {
        if (steps & 1) seed = Math.imul(a, seed) + b;
        b = Math.imul(a + 1, b);
        a = Math.imul(a, a);
    }
    return seed;
}

export function revisitDice(caseId, floor, turn) {
    const stage = evidenceFloors.indexOf(floor);
    if (!Number.isInteger(caseId) || caseId < 1 || caseId > attempts.length / 3 || stage < 0
        || !Number.isSafeInteger(turn) || turn < 1) {
        throw new RangeError('无效的补证案号、层数或回合');
    }
    const n = attempts[(caseId - 1) * 3 + stage];
    const initial = (caseId * 1949 + floor * 65537 + n * 2654435761) >>> 0;
    let seed = skipTurns(initial, turn - 1);
    function roll() {
        seed = (Math.imul(multiplier, seed) + increment) >>> 0;
        return 1 + Math.floor(seed / 4294967296 * 6);
    }
    return [roll(), roll(), roll()];
}
