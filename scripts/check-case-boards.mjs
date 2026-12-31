// node scripts/check-case-boards.mjs [--samples=12]
// 离线关卡分析。只读关卡数据，不接入界面、广告、门派技能或地印。
// 有效路径必须用正式回合系统复算。策略搜索失败只说明没找到，不能证明无解。
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { ClassData } from '../js/ClassSystem.js';
import { diceAdvice } from '../js/DiceAdvice.js';
import { GameState } from '../js/GameState.js';
import { TurnSystem } from '../js/TurnSystem.js';
import { getCaseBoard } from '../js/levels/CaseBoards.js';

const initial = ClassData.swordMaster.stats;
const cell = ({ x, y }) => 6 * y + x;
const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const faces = [1, 2, 3, 4, 5, 6];
const allRolls = faces.flatMap(a => faces.flatMap(b => faces.map(c => [a, b, c])));
const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

export const campaignLimits = { attempts: 8, rounds: 36 };

export { randomDice as campaignDice };

function randomDice(seed) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return Math.floor(s / 4294967296 * 6) + 1;
    };
}

function geometry(level) {
    const state = { grid: level.gridSize, walls: level.walls };
    const rules = new TurnSystem(state);
    const movement = new Map();
    const retaliation = new Map();
    function travel(player, monsters) {
        const key = cell(player) + ':' + monsters.map(cell).join(',');
        if (!movement.has(key)) {
            Object.assign(state, { player, monsters });
            const steps = rules.findReachableTiles(Infinity).map(({ x, y, cost }) => ({ x, y, cost }));
            movement.set(key, [{ x: player.x, y: player.y, cost: 0 }, ...steps]);
        }
        return movement.get(key);
    }
    function counter(player, monsters) {
        const key = cell(player) + ':' + monsters.map(m => m.id + '/' + cell(m)).join(',');
        if (!retaliation.has(key)) {
            Object.assign(state, { player, monsters });
            const moves = rules._computeSimulatedMonsterPositions(player.x, player.y);
            let power = 0;
            const positions = moves.map(({ monster, toX: x, toY: y }) => {
                if (distance(player, { x, y }) <= monster.range && rules.hasLineOfSight(x, y, player.x, player.y)) {
                    power += monster.attack;
                }
                return { x, y };
            });
            retaliation.set(key, { power, positions });
        }
        return retaliation.get(key);
    }
    return { rules, travel, counter };
}

// 枚举走、打、再走的交错组合。相同位置与敌方血量只保留消耗轻功最少的路径。
function options(board, stats, player, monsters, high) {
    const choices = new Map();
    const seen = new Map();
    function walk(origin, alive, steps, attack, hits) {
        const signature = alive.map(m => m.id + '/' + m.hp).join(',');
        const key = cell(origin) + ':' + signature;
        if ((seen.get(key) ?? Infinity) <= steps) return;
        seen.set(key, steps);
        for (const p of board.travel(origin, alive)) {
            const speed = steps + p.cost;
            if (speed > stats.speed + high) continue;
            const tag = cell(p) + ':' + signature;
            if ((choices.get(tag)?.speed ?? Infinity) <= speed) continue;
            choices.set(tag, { p, alive, speed, attack, hits });
            for (const m of alive) {
                const cost = attack + m.defense;
                if (cost > stats.attack + high || distance(p, m) > stats.range
                    || !board.rules.hasLineOfSight(p.x, p.y, m.x, m.y)) continue;
                const next = m.hp === 1 ? alive.filter(e => e !== m)
                    : alive.map(e => e === m ? { ...m, hp: m.hp - 1 } : e);
                walk(p, next, speed, cost, [...hits, { x: p.x, y: p.y, id: m.id }]);
            }
        }
    }
    walk(player, monsters, 0, 0, []);
    return [...choices.values()];
}

// 最大护体对每个行动方案占优。剩余轻功、降伏不跨回合保留。
function allocation(stats, roll, choice) {
    let best = null;
    for (const [a, b, c] of orders) {
        if (stats.speed + roll[a] < choice.speed || stats.attack + roll[b] < choice.attack) continue;
        if (!best || roll[c] > best[2]) best = [roll[a], roll[b], roll[c]];
    }
    return best;
}

function opening(level, board, stats) {
    const cheapest = new Map();
    for (const choice of options(board, stats, level.playerStart, level.monsters, 6)) {
        const { power } = board.counter(choice.p, choice.alive);
        const key = choice.speed + '/' + choice.attack;
        if (!cheapest.has(key) || cheapest.get(key).power > power) cheapest.set(key, { ...choice, power });
    }
    const result = { forced: 0, severe: 0, fatal: 0, canHit: 0, safeHit: 0 };
    for (const roll of allRolls) {
        let loss = Infinity;
        let hit = Infinity;
        for (const choice of cheapest.values()) {
            const dice = allocation(stats, roll, choice);
            if (!dice) continue;
            const damage = Math.floor(choice.power / (stats.defense + dice[2]));
            loss = Math.min(loss, damage);
            if (choice.attack > 0) hit = Math.min(hit, damage);
        }
        if (loss > 0) result.forced++;
        if (loss >= 2) result.severe++;
        if (loss >= 6) result.fatal++;
        if (hit < Infinity) result.canHit++;
        if (hit === 0) result.safeHit++;
    }
    return result;
}

// 不读取未来骰面。权衡本轮击杀、伤害、保命和下轮能否接敌。仅作相对难度对照。
function choose(board, stats, hp, player, monsters, roll, exit, clueCosts) {
    let best = null;
    const candidates = options(board, stats, player, monsters, Math.max(...roll));
    for (const choice of candidates) {
        const dice = allocation(stats, roll, choice);
        if (!dice) continue;
        const { p, alive, hits } = choice;
        // 取证路线比实际要求更严。必须在妖物仍存活时站上远印。
        if (clueCosts && !alive.length) continue;
        const { positions, power } = board.counter(p, alive);
        const loss = Math.floor(power / (stats.defense + dice[2]));
        if (loss >= hp) continue;
        const kills = monsters.length - alive.length;
        let nearest = 8;
        for (const m of positions) {
            const cover = board.rules.hasLineOfSight(p.x, p.y, m.x, m.y) ? 0 : 2;
            nearest = Math.min(nearest, distance(p, m) + cover);
        }
        const cost = clueCosts?.get(cell(p));
        const seek = clueCosts ? (cost === 0 ? 60 : -cost * 9) : 0;
        const score = seek + kills * 42 + hits.length * 25 - loss * (hp > 3 ? 21 : 30)
            - Math.max(0, nearest - stats.range) * 3 - power / 10 - distance(exit, p) / 8 - choice.speed / 40;
        if (!best || score > best.score) best = { ...choice, dice, positions, power, loss, score };
    }
    return best;
}

// 仅在原策略也无伤、未出剑时采纳正式试配的退路。用试配实际给出的骰序。
function trySaferLanding(board, stats, player, monsters, roll, action) {
    if (monsters.length !== 1 || action.hits.length || action.loss) return action;
    const { grid, walls } = board.rules.state;
    const rules = new TurnSystem({
        grid, walls, monsters, turn: { range: stats.range }, energyDice: roll.map(value => ({ value })),
        player: { ...player, hp: 1, baseSpeed: stats.speed, baseAttack: stats.attack,
            baseDefense: stats.defense, baseRange: stats.range }
    });
    const plan = diceAdvice(rules);
    if (!plan.saferLanding) return action;
    const p = plan.primaryLanding;
    const dice = ['footwork', 'subjugation', 'goldenBell'].map(slot => plan.dice[plan.recommended.indexOf(slot)].value);
    const response = board.counter(p, monsters);
    assert.ok(p.cost <= stats.speed + dice[0] && response.power < stats.defense + dice[2]);
    return { ...action, ...response, p, dice, speed: p.cost };
}

function trial(level, board, stats, seed, hp = 6, clueCosts = null, saferLanding = false) {
    let player = level.playerStart;
    let monsters = level.monsters;
    const route = [];
    const roll = randomDice(seed);
    for (let n = 0; n < campaignLimits.rounds; n++) {
        const diceRoll = [roll(), roll(), roll()];
        let action = choose(board, stats, hp, player, monsters, diceRoll, level.exitPosition, clueCosts);
        if (!action) return null;
        if (saferLanding && hp === 1) action = trySaferLanding(board, stats, player, monsters, diceRoll, action);
        const { dice, hits, p, alive, positions, loss } = action;
        player = p;
        if (clueCosts?.get(cell(p)) === 0) clueCosts = null;
        hp -= loss;
        route.push({ dice, hits, end: p, hp, remaining: stats.speed + dice[0] - action.speed });
        monsters = alive.map((m, i) => ({ ...m, ...positions[i] }));
        if (!monsters.length) return route;
    }
    return null;
}

// 重放到真正抵达出口，检验每次配骰、移动、出招和反击。不能复算的候选解直接报错。
function replay(level, stats, route, requireClue) {
    const state = new GameState();
    Object.assign(state, { walls: level.walls, grid: level.gridSize, exit: level.exitPosition,
        monsters: level.monsters.map(m => ({ ...m })) });
    Object.assign(state.player, level.playerStart, { baseAttack: stats.attack, baseSpeed: stats.speed,
        baseDefense: stats.defense, baseRange: stats.range });
    const rules = new TurnSystem(state);
    function begin(dice) {
        state.phase = 'energy';
        state.energyDice = ['footwork', 'subjugation', 'goldenBell'].map((assignedTo, i) =>
            ({ id: 'd' + (i + 1), value: dice[i], assignedTo }));
        assert.ok(rules.beginAdventurerPhase());
    }
    function move({ x, y }) {
        if (state.player.x === x && state.player.y === y) return;
        const path = rules.findPathTo(x, y, { approachOpenExit: true });
        assert.ok(path && rules.spendFootwork(path.cost));
        Object.assign(state.player, { x: path.x, y: path.y });
    }
    for (const { dice, hits, end, hp } of route) {
        begin(dice);
        for (const hit of hits) {
            move(hit);
            assert.ok(rules.attackMonster(hit.id));
        }
        move(end);
        if (state.monsters.some(m => m.hp > 0)) {
            if (requireClue && cell(state.player) === cell(level.evidence)) requireClue = false;
            assert.ok(rules.executeEndTurn());
        }
        assert.equal(state.player.hp, hp);
    }
    assert.ok(state.monsters.every(m => !m.hp));
    assert.ok(!requireClue, '未在清场前站上旁证');
    for (let i = 0; i < 36 && cell(state.player) !== cell(state.exit); i++) {
        if (!rules.findPathTo(state.exit.x, state.exit.y, { approachOpenExit: true })) {
            assert.ok(rules.executeEndTurn());
            begin([6, 1, 1]);
        }
        move(state.exit);
    }
    assert.equal(cell(state.player), cell(state.exit));
}

// 用筛选关卡时的固定骰序列搜一条解。独立抽样使用另一组种子，不挑选其中的结果。
function prove(level, board, caseId, requireClue = false) {
    const seed = caseId * 1949 + level.id * 65537;
    let clueCosts = null;
    const stats = { ...initial };
    if (requireClue) {
        // 最早第五层出现旁证。假设古祠各升过一次降伏和护体，其余仍用基础值。
        stats.attack++;
        stats.defense++;
        const { x, y } = level.evidence;
        const tiles = board.rules.getReachablePositions(x, y, Infinity, true, x, y);
        clueCosts = new Map(tiles.map(p => [cell(p), p.cost]));
        clueCosts.set(cell(level.evidence), 0);
    }
    // 只为寻找可复算的见证路线增加候选骰序。独立抽样仍使用原种子和重试上限。
    const tries = 48;
    for (let n = 1; n <= tries; n++) {
        const route = trial(level, board, stats, seed + 2654435761 * n, 6, clueCosts);
        if (route) {
            replay(level, stats, route, requireClue);
            return;
        }
    }
    assert.fail(`第 ${caseId} 案第 ${level.id} 层没有找到可复算的${requireClue ? '取证' : ''}路线`);
}

// 对照组承接道行。剩三点或更低则回春，否则按下列优先顺序成长。
const upgrades = ['attack', 'defense', 'attack', 'range', 'attack', 'defense',
    'speed', 'attack', 'defense', 'speed', 'range'];

// 先用清场回合剩余轻功。后续每轮把最大骰给轻功，按正式阶梯寻路逐步靠近。
function exitTurns(level, stats, route, seed) {
    const roll = randomDice(seed);
    for (let i = 0; i < 3 * route.length; i++) roll();
    const last = route[route.length - 1];
    const state = {
        grid: level.gridSize, walls: level.walls, player: { ...last.end },
        exit: level.exitPosition, monsters: [], phase: 'adventurer',
        turn: { footworkRemaining: last.remaining }
    };
    const system = new TurnSystem(state);
    for (let turns = 0; turns < 100; turns++) {
        const target = system.findPathTo(state.exit.x, state.exit.y, { approachOpenExit: true });
        if (target) Object.assign(state.player, { x: target.x, y: target.y });
        if (cell(state.player) === cell(state.exit)) return turns;
        state.turn.footworkRemaining = stats.speed + Math.max(roll(), roll(), roll());
    }
    assert.fail('清场后的出口路径异常');
}

function greedyFloor(level, board, actor, seed, strategy) {
    const route = trial(level, board, actor.stats, seed, actor.hp, null, strategy?.saferLanding);
    return route && {
        hp: route[route.length - 1].hp, turns: route.length,
        travel: exitTurns(level, actor.stats, route, seed)
    };
}

function progress(actor, level, board, seed, strategy, playFloor) {
    if (actor.stopped) return;
    for (let retry = 0; retry < campaignLimits.attempts; retry++) {
        const sequence = seed + retry * 173933;
        const result = playFloor ? playFloor(level, actor.stats, sequence, actor.hp)
            : greedyFloor(level, board, actor, sequence, strategy);
        if (!result) continue;
        actor.hp = result.hp;
        actor.turns += result.turns;
        actor.travel += result.travel || 0;
        actor.idle += result.idle || 0;
        actor.retries += retry;
        if (level.id < 12) {
            const growAtThree = actor.hp === 3 && ((strategy?.firstShrineAttack && level.id === 1)
                || strategy?.growAtThree?.(level, actor.growth, actor.stats));
            if (actor.hp <= 3 && !growAtThree) actor.hp = 6;
            else actor.stats[upgrades[actor.growth++]]++;
        }
        return;
    }
    actor.stopped = level.id;
    actor.failedSeed = seed;
}

function campaignActors(samples) {
    return Array.from({ length: samples }, () => ({
        stats: { ...initial }, hp: 6, turns: 0, travel: 0, retries: 0, growth: 0, idle: 0
    }));
}

function campaignSeed(caseId, floor, i) {
    return 431757 + caseId * 132547 + floor * 956729 + i * 372938573;
}

// 可选的单层复算只返回清场时的 { hp, turns, idle }，未过返回 null。
// 两种玩法共用骰序、重试和成长。主卷可选样本起点和三血强化条件，异闻保持原口径。
export function campaignSamples(levels, caseId, samples, strategy = {}, playFloor = null) {
    const actors = campaignActors(samples);
    const main = caseId === 0 ? strategy : null;
    const offset = main?.sampleOffset ?? 0;
    for (const level of levels) {
        const board = playFloor ? null : geometry(level);
        for (const [i, actor] of actors.entries()) {
            progress(actor, level, board, campaignSeed(caseId, level.id, offset + i), main, playFloor);
        }
    }
    return actors.map(({ turns, stopped, idle, retries }) => {
        if (stopped) return { stopped };
        return playFloor ? { turns, idle, retries } : { turns };
    });
}

function check(samples) {
    const cases = [];
    const parties = new Set();
    let forced = 0, severe = 0, fatal = 0, safeHit = 0, mixed = 0, clues = 0;
    for (let caseId = 1; caseId <= 48; caseId++) {
        const actors = campaignActors(samples);
        let wins = 0;
        for (let floor = 1; floor <= 12; floor++) {
            const level = getCaseBoard(caseId, floor);
            const board = geometry(level);
            const group = level.monsters.map(m => m.type).sort();
            parties.add(group.join(','));
            if (new Set(group).size > 1) mixed++;
            const start = opening(level, board, initial);
            assert.ok(!start.fatal && start.forced < allRolls.length, `第 ${caseId} 案第 ${floor} 层开局过险`);
            forced += start.forced;
            severe += start.severe;
            fatal += start.fatal;
            safeHit += start.safeHit;
            prove(level, board, caseId);
            if (level.evidence) {
                prove(level, board, caseId, true);
                clues++;
            }
            for (const [i, actor] of actors.entries()) {
                const seed = campaignSeed(caseId, floor, i);
                if (trial(level, board, initial, seed)) wins++;
                progress(actor, level, board, seed);
            }
        }
        cases.push({ actors, wins });
        for (const [i, actor] of actors.entries()) {
            if (!actor.stopped) continue;
            console.log(`连续组样本 ${i + 1} 达到重试上限，第 ${caseId} 案第 ${actor.stopped} 层，首次种子 ${actor.failedSeed}，入层道行 ${actor.hp}`, actor.stats);
        }
    }
    assert.equal(clues, 48 * 3);
    console.log(`复算通过 576 层。混编 ${mixed} 层，按种类和数量去重后 ${parties.size} 组。`);
    console.log(`单独复算 ${clues} 条清场前站上远印、存活至出口的路线。满血入层，降伏、护体各升一点。`);
    console.log(`首轮共 ${576 * allRolls.length} 种配骰前结果，最优应对仍掉血 ${forced}，掉至少两点 ${severe}，满血必败 ${fatal}，可无伤出剑 ${safeHit}。`);
    if (!samples) return;
    console.log('独立固定种子，贪心策略，禁用门派、地印和广告。基础组逐层满血，连续组每层最多八次，每次最多 36 个战斗回合。');
    console.log('连续组只统计完成整案的成功回合。清场后赶路单列，不计重试。以下数据不能当作真人胜率或游玩时长。');
    const summary = [];
    for (let region = 1; region <= 13; region++) {
        const subset = region === 13 ? cases : cases.slice((region - 1) * 4, region * 4);
        const actors = subset.flatMap(c => c.actors);
        const cleared = actors.filter(a => !a.stopped);
        const wins = subset.reduce((n, c) => n + c.wins, 0);
        const mean = key => cleared.length ? +(cleared.reduce((n, a) => n + a[key], 0) / cleared.length).toFixed(1) : '-';
        summary.push({
            区: region === 13 ? '合计' : region,
            基础单层: wins + '/' + actors.length * 12,
            连续整案: cleared.length + '/' + actors.length,
            无需重试: cleared.filter(a => !a.retries).length,
            战斗回合均值: mean('turns'),
            赶路回合均值: mean('travel')
        });
    }
    console.table(summary);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const samples = Number(process.argv.find(arg => arg.startsWith('--samples='))?.split('=')[1] ?? 8);
    assert.ok(Number.isInteger(samples) && samples >= 0 && samples <= 128, '--samples 取 0 至 128 的整数');
    check(samples);
}
