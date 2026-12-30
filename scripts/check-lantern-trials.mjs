// node scripts/check-lantern-trials.mjs
// 离线验解。游戏只读取选定的一局，搜索状态和配骰位集都不进小游戏包。
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { GameState } from '../js/GameState.js';
import { TurnSystem } from '../js/TurnSystem.js';
import { defaultAllocation } from '../js/DiceAdvice.js';

const slots = ['footwork', 'subjugation', 'goldenBell'];
const permutations = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const cell = p => p.y * 6 + p.x;
const same = (a, b) => cell(a) === cell(b);
const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const layout = (p, group) => group.reduce((key, m) => key * 128 + (m.hp ? cell(m) + 1 : 0), cell(p));
const health = group => group[0].hp * 8 + group[2].hp;
const present = m => m.hp > 0;

function setup(trial) {
    const state = new GameState();
    const { speed, attack, defense, range } = trial.stats;
    Object.assign(state.player, trial.playerStart, {
        hp: trial.hp, baseSpeed: speed, baseAttack: attack, baseDefense: defense, baseRange: range
    });
    state.monsters = trial.monsters.map(m => ({ ...m }));
    state.grid = trial.gridSize;
    state.walls = trial.walls;
    state.riddle = trial;
    state.player.class = 'swordMaster';
    return new TurnSystem(state);
}

// 剪枝只用宽松上界。忽略石壁与敌我站位，用剩下的骰子破完所有必杀目标后，
// 理论最多还能走多远。连这点轻功都不够到灯格的分支一定无解。
function walkingBudget(trial) {
    const { rolls, stats, monsters } = trial;
    let future = new Map([[0, 0]]);
    const limits = [future];
    for (const roll of [...rolls].reverse()) {
        const now = new Map();
        for (let a = 0; a <= monsters[0].hp; a++) {
            for (let c = 0; c <= monsters[2].hp; c++) {
                let best = -Infinity;
                for (let i = 0; i <= a; i++) {
                    for (let j = 0; j <= c; j++) {
                        const later = future.get((a - i) * 8 + c - j);
                        if (later == null) continue;
                        const required = i * monsters[0].defense + j * monsters[2].defense;
                        for (const [walk, attack] of permutations) {
                            if (stats.attack + roll[attack] < required) continue;
                            best = Math.max(best, later + stats.speed + roll[walk]);
                        }
                    }
                }
                if (best >= 0) now.set(a * 8 + c, best);
            }
        }
        limits.unshift(now);
        future = now;
    }
    return limits;
}

function boardFor(trial) {
    const rules = setup(trial);
    const paths = new Map();
    const threats = new Map();
    const { stats } = trial;

    function travel(p, group) {
        const key = layout(p, group);
        if (!paths.has(key)) {
            Object.assign(rules.state, { player: p, monsters: group });
            const tiles = rules.findReachableTiles(stats.speed + 6);
            paths.set(key, [{ x: p.x, y: p.y, cost: 0 }, ...tiles]);
        }
        return paths.get(key);
    }

    function counter(p, group) {
        const key = layout(p, group);
        if (!threats.has(key)) {
            Object.assign(rules.state, { player: p, monsters: group });
            const moves = rules._computeSimulatedMonsterPositions(p.x, p.y);
            const next = group.slice();
            let power = 0;
            let guide = 0;
            for (const { monster, toX: x, toY: y } of moves) {
                const m = { ...monster, x, y };
                next[group.indexOf(monster)] = m;
                if (distance(p, m) <= m.range && rules.hasLineOfSight(x, y, p.x, p.y)) {
                    power += m.attack;
                    if (m.id === 'm2') guide = 1;
                }
            }
            threats.set(key, { next, power, guide, key: layout(p, next) });
        }
        const reaction = threats.get(key);
        const next = reaction.next.map((m, i) => group[i].hp === m.hp ? m : { ...m, hp: group[i].hp });
        return { ...reaction, next };
    }

    function auto(p, monsters, roll) {
        Object.assign(rules.state, { player: p, monsters, energyDice: roll.map(value => ({ value })) });
        rules.state.turn.range = stats.range;
        const { dice, recommended } = defaultAllocation(rules);
        return slots.map(slot => dice[recommended.indexOf(slot)].value).join('');
    }
    return { rules, travel, counter, auto };
}

// m2 固定一血，斩杀即败。其余两敌的血量确定后，已花费的降伏也唯一。
// 同起点、同目标、同血量只需保留最低轻功消耗，仍覆盖移动与出剑的任意交错。
function actions(board, entry, stats, maxDie) {
    const best = new Map();
    const { rules } = board;
    function visit(origin, group, walked, spent, steps) {
        for (const tile of board.travel(origin, group)) {
            const speed = walked + tile.cost;
            if (speed > stats.speed + maxDie) continue;
            const key = cell(tile) * 64 + health(group);
            if ((best.get(key)?.speed ?? Infinity) <= speed) continue;
            const p = { x: tile.x, y: tile.y };
            const route = tile.cost ? [...steps, p] : steps;
            best.set(key, { p, group, speed, spent, steps: route });
            for (const i of [0, 2]) {
                const m = group[i];
                if (!m.hp || m.defense + spent > stats.attack + maxDie || distance(p, m) > stats.range) continue;
                if (!rules.hasLineOfSight(p.x, p.y, m.x, m.y)) continue;
                const next = group.slice();
                next[i] = { ...m, hp: m.hp - 1 };
                visit(p, next, speed, spent + m.defense, [...route, { attack: m.id }]);
            }
        }
    }
    visit(entry.p, entry.group, 0, 0, []);
    return best.values();
}

// 六进制位序标识每轮三枚骰子的排列。相同局面合并时累积全部能到达的配法，
// 只挑一条适合展示的路线，优先有走位、攻守交错且不空等的解。
function merge(map, key, entry, step, reaction, choice, hp, auto, spareThird) {
    const mask = entry.mask << choice.shift;
    const automatic = entry.automatic && auto === choice.order;
    const previous = map.get(key);
    const minMoves = Math.min(previous?.minMoves ?? Infinity, entry.minMoves + Number(step.speed > 0));
    const minGuide = Math.min(previous?.minGuide ?? Infinity, entry.minGuide + reaction.guide);
    const score = entry.score + (step.steps.length ? 0 : -1000) + (step.speed ? 12 : 0)
        + (step.speed && step.spent ? 4 : 0) + (reaction.power ? 2 : 0)
        + (spareThird ? 100 : 0) - step.steps.length;
    if (!previous || score > previous.score) {
        map.set(key, {
            hp, p: step.p, group: reaction.next, score, minMoves, minGuide, mask: mask | (previous?.mask ?? 0n),
            automatic: automatic || previous?.automatic || false,
            route: [...entry.route, { dice: choice.dice, steps: step.steps }]
        });
    } else {
        previous.mask |= mask;
        previous.automatic ||= automatic;
        previous.minMoves = minMoves;
        previous.minGuide = minGuide;
    }
}

export function analyseTrial(trial, lampOptions = [trial.lamp], cap = Infinity) {
    const { stats, rolls, monsters } = trial;
    const required = group => trial.kind === 'escort' ? group[0].hp * 8 : health(group);
    const budget = walkingBudget(trial);
    const lamps = new Set(lampOptions.map(cell));
    const minWalk = Array.from({ length: 36 }, (_, k) => Math.min(...lampOptions.map(p => {
        const dx = Math.abs(k % 6 - p.x);
        const dy = Math.abs(Math.floor(k / 6) - p.y);
        return dx + dy + Math.max(dx, dy);
    })));
    if ((budget[0].get(required(monsters)) ?? -1) < minWalk[cell(trial.playerStart)]) return [];
    const board = boardFor(trial);
    let states = [{
        p: trial.playerStart, group: monsters, hp: trial.hp, mask: 1n,
        score: 0, minMoves: 0, minGuide: 0, automatic: true, route: []
    }];
    const lethal = new Set();
    for (const [i, roll] of rolls.entries()) {
        const final = i + 1 === rolls.length;
        const next = new Map();
        const choices = permutations.map((indices, j) => {
            const dice = indices.map(idx => roll[idx]);
            return { dice, order: dice.join(''), shift: BigInt(j * (6 ** i)) };
        });
        for (const current of states) {
            const auto = current.automatic && board.auto(current.p, current.group, roll);
            for (const step of actions(board, current, stats, Math.max(...roll))) {
                const pos = cell(step.p);
                const need = required(step.group);
                if (final && !lamps.has(pos)) continue;
                if ((budget[i + 1].get(need) ?? -1) < minWalk[pos]) continue;
                const response = board.counter(step.p, step.group);
                for (const choice of choices) {
                    const [speed, attack, defense] = choice.dice;
                    if (stats.speed + speed < step.speed || stats.attack + attack < step.spent) continue;
                    const hp = current.hp - Math.floor(response.power / (stats.defense + defense));
                    if (hp <= 0) {
                        if (final) lethal.add(pos);
                        continue;
                    }
                    if (!need && !final && lamps.delete(pos) && !lamps.size) return [];
                    const key = final ? pos : (response.key * 64 + health(step.group)) * 8 + hp;
                    const spareThird = final && monsters[2].hp === step.group[2].hp;
                    merge(next, key, current, step, response, choice, hp, auto, spareThird);
                }
            }
            // 上限只在离线挑选候选关时使用。全量验解必须完整遍历。
            if (next.size > cap) return [];
        }
        states = next.values();
    }
    return [...states].map(entry => {
        const bits = entry.mask.toString(2);
        const first = new Set();
        for (let i = 0; i < bits.length; i++) if (bits[bits.length - i - 1] === '1') first.add(i % 6);
        return { ...entry, first: first.size, count: bits.split('1').length - 1, lethal: lethal.has(cell(entry.p)) };
    });
}

function snapshot({ id, x, y, hp }) {
    return { id, x, y, hp };
}

// 逐步走正式战斗规则，并记录途中是否真的能误伤白标、引路人是否参加过合击。
export function traceTrial(trial, { strikeGuide = false } = {}) {
    const system = setup(trial);
    const state = system.state;
    system.startTurn();
    let traps = 0;
    let guideAttacks = 0;
    let travelTurns = 0;
    let mixedTurns = 0;
    const visited = new Set();
    const solution = [];
    for (const [i, turn] of trial.solution.entries()) {
        assert.equal(state.phase, 'rolling');
        state.rollEndTime = 0;
        system.update();
        const { player, monsters, energyDice } = state;
        const start = { x: player.x, y: player.y, hp: player.hp };
        const enemies = monsters.filter(present).map(snapshot);
        assert.deepEqual(energyDice.map(d => d.value), trial.rolls[i]);
        for (const [j, value] of turn.dice.entries()) {
            const die = energyDice.find(d => d.value === value && !d.assignedTo);
            assert.ok(die && system.assignDieToSlot(die.id, slots[j]));
        }
        assert.ok(system.beginAdventurerPhase());
        for (const step of [...turn.steps, null]) {
            if (state.turn.subjugationRemaining >= monsters[1].defense
                && system.getMonstersInRange().includes(monsters[1])) {
                if (strikeGuide) {
                    assert.ok(system.attackMonster('m2'));
                    assert.equal(monsters[1].hp, 0);
                    return { state };
                }
                traps++;
            }
            if (!step) break;
            if (step.attack) {
                assert.notEqual(step.attack, 'm2');
                assert.ok(system.attackMonster(step.attack));
            } else {
                const path = system.findPathTo(step.x, step.y);
                assert.ok(path && system.spendFootwork(path.cost));
                Object.assign(player, step);
                system.updateMonsterIntents();
                visited.add(cell(step));
            }
        }
        if (turn.steps.some(s => !s.attack)) {
            travelTurns++;
            if (turn.steps.some(s => s.attack)) mixedTurns++;
        }
        const { totalAttack: power, attackers } = system.calculateThreatPreview();
        if (attackers.some(m => m.id === 'm2')) guideAttacks++;
        solution.push({ dice: turn.dice, steps: turn.steps, player: start, monsters: enemies, power });
        assert.ok(system.executeEndTurn());
        assert.ok(player.hp > 0 && monsters[1].hp > 0);
    }
    return { state, solution, traps, guideAttacks, travelTurns, mixedTurns, visited: visited.size };
}

// 只按墙位判重，即使换了起点、敌人、灯或骰面，也不重复使用旋转、镜像后的地图。
export function terrainKey(walls) {
    let shape = walls;
    const choices = [];
    for (let i = 0; i < 4; i++) {
        choices.push(shape.map(cell).sort().join(','));
        choices.push(shape.map(p => p.y * 6 + 5 - p.x).sort().join(','));
        shape = shape.map(({ x, y }) => ({ x: y, y: 5 - x }));
    }
    return choices.sort()[0];
}

export function verifyTrial(trial) {
    const { state, solution, traps, guideAttacks, travelTurns, mixedTurns, visited } = traceTrial(trial);
    const { rolls, monsters } = trial;
    assert.equal(state.phase, 'riddle_win');
    assert.equal(state.stats.turnsTaken, rolls.length);
    assert.ok(same(state.player, trial.lamp));
    assert.equal(state.monsters[0].hp, 0);
    assert.equal(state.monsters[1].hp, 1);
    assert.equal(state.monsters[2].hp, trial.kind === 'escort' ? monsters[2].hp : 0);
    solution.forEach(({ player, power, monsters }, i) => {
        const turn = trial.solution[i];
        assert.deepEqual(player, turn.player);
        assert.equal(power, turn.power);
        assert.deepEqual(monsters, turn.monsters.map(snapshot));
        assert.ok(turn.steps.length > 0 && turn.steps.length <= 5);
    });
    assert.ok(solution.slice(-2).some(t => t.steps.some(s => s.attack)), '过早完成斩妖，只剩赶路');
    assert.ok(mixedTurns && travelTurns >= rolls.length - 1 && visited >= rolls.length - 1);
    assert.ok(guideAttacks && traps, '示范路线不需要留意引路人');
    const wrong = traceTrial(trial, { strikeGuide: true }).state;
    assert.equal(wrong.phase, 'riddle_lost', '误斩白标必须立即判负');
    assert.ok(wrong.player.hp > 0);
}

// node scripts/check-lantern-trials.mjs --slain
// 重新生成 LanternTrials.js 的斩解。搜索时要求斩第三妖，回放和结算仍用原题。
function encodeTurn({ dice, steps, power, player, monsters }, roll, index) {
    const tile = p => cell(p).toString(36);
    const order = permutations.findIndex(indices => indices.every((k, i) => roll[k] === dice[i]));
    assert.ok(order >= 0 && power < 36);
    let row = order.toString() + power.toString(36);
    if (index) {
        row += player.hp + tile(player);
        for (const id of ['m1', 'm2', 'm3']) {
            const enemy = monsters.find(m => m.id === id);
            row += enemy ? tile(enemy) : '-';
        }
    }
    for (const step of steps) row += step.attack ? (step.attack === 'm1' ? 'A' : 'C') : tile(step);
    return row;
}

async function printSlain() {
    const { alternateFate } = await import('../js/levels/CasePicks.js');
    const { winningReading } = await import('../js/levels/LanternFates.js');
    const { getLanternTrial } = await import('../js/levels/LanternTrials.js');
    const rows = [];
    for (let id = 385; id <= 768; id++) {
        if (!alternateFate(id)) continue;
        const trial = getLanternTrial(id);
        const [other] = analyseTrial({ ...trial, kind: 'spare' });
        assert.ok(other, '无斩解 ' + id);
        const { state, solution } = traceTrial({ ...trial, solution: other.route });
        assert.equal(winningReading(state), 2, '未达成斩途 ' + id);
        const data = solution.map((turn, i) => encodeTurn(turn, trial.rolls[i], i)).join('.');
        rows.push(`    ${id}: '${data}'`);
    }
    console.log(rows.join(',\n'));
}

async function check() {
    const { getLanternTrial } = await import('../js/levels/LanternTrials.js');
    const { getRiddle } = await import('../js/levels/Riddles.js');
    const { getCaseBoard } = await import('../js/levels/CaseBoards.js');
    const { LevelData } = await import('../js/levels/LevelData.js');
    const used = new Set(LevelData.map(floor => terrainKey(floor.walls)));
    for (let id = 1; id <= 48; id++) {
        for (let floor = 1; floor <= 12; floor++) used.add(terrainKey(getCaseBoard(id, floor).walls));
    }
    for (let id = 1; id <= 384; id++) used.add(terrainKey(getRiddle(id).walls));
    const summary = Array.from({ length: 8 }, (_, i) => ({
        序号: i + 1, 回合: 0, 首轮配骰唯一: 0, 全部配骰唯一: 0, 可行配骰比例: 0
    }));
    for (let id = 385; id <= 768; id++) {
        const trial = getLanternTrial(id);
        const key = terrainKey(trial.walls);
        try {
            assert.ok(!used.has(key), '与已有墙位旋转或镜像重复');
            used.add(key);
            verifyTrial(trial);
            const [analysis] = analyseTrial(trial);
            assert.ok(analysis, '无解或可提前完成');
            assert.ok(analysis.lethal, '缺少已达目标却死于末轮反击的选项');
            assert.ok(analysis.minMoves >= (trial.rolls.length === 3 ? 2 : 3), '走位不足');
            assert.ok(analysis.minGuide >= 1, '可完全忽略引路人');
            assert.ok(!analysis.automatic && !(analysis.mask & 1n), '照抄推荐或原骰序即能达成');
            const fraction = analysis.count / (6 ** trial.rolls.length);
            assert.ok(analysis.first <= 3 && fraction <= 1 / 12, '过多配骰方案可以获胜');
            const row = summary[(id - 385) % 8];
            row.回合 = trial.rolls.length;
            if (analysis.first === 1) row.首轮配骰唯一++;
            if (analysis.count === 1) row.全部配骰唯一++;
            row.可行配骰比例 += fraction / 48;
        } catch (error) {
            throw new Error(`第 ${id} 题「${trial.name}」验解失败`, { cause: error });
        }
    }
    for (const row of summary) row.可行配骰比例 = (100 * row.可行配骰比例).toFixed(2) + '%';
    console.log('384 题守灯全部通过，含正式规则通关、误斩、最短回合与地形检查。');
    console.log('每个序号各 48 题。可行配骰表示存在走位解，不代表真实玩家胜率。');
    console.table(summary);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    if (process.argv.includes('--slain')) await printSlain();
    else await check();
}
