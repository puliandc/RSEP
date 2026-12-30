// node scripts/check-riddles.mjs
// 穷举每轮六种配骰、所有可达格和出招时机。按配骰序列计数，多条等价路线只算一次。
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { GameState } from '../js/GameState.js';
import { defaultAllocation } from '../js/DiceAdvice.js';
import { TurnSystem } from '../js/TurnSystem.js';

const slots = ['footwork', 'subjugation', 'goldenBell'];
const permutations = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const cell = p => p.y * 6 + p.x;
const distance = (p, q) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y));
const enemyKey = enemies => enemies.map(e => e.id + '/' + cell(e) + '/' + e.hp).join(',');
const bits = n => n.toString(2).replace(/0/g, '').length;

function stateFor(puzzle) {
    const state = new GameState();
    const { speed, attack, defense, range } = puzzle.stats;
    Object.assign(state.player, puzzle.playerStart, {
        hp: puzzle.hp, baseSpeed: speed, baseAttack: attack, baseDefense: defense, baseRange: range
    });
    state.monsters = puzzle.monsters.map(m => ({ ...m }));
    state.walls = puzzle.walls;
    state.grid = puzzle.gridSize;
    return state;
}

function field(puzzle) {
    const state = stateFor(puzzle);
    const rules = new TurnSystem(state);
    const paths = new Map();
    const reactions = new Map();

    function travel(p, monsters) {
        const key = cell(p) + ':' + monsters.map(cell).join(',');
        if (!paths.has(key)) {
            Object.assign(state, { player: p, monsters });
            const tiles = rules.findReachableTiles(6 + puzzle.stats.speed);
            paths.set(key, [{ x: p.x, y: p.y, cost: 0 }, ...tiles]);
        }
        return paths.get(key);
    }

    function respond(p, monsters) {
        const key = cell(p) + ':' + enemyKey(monsters);
        if (!reactions.has(key)) {
            Object.assign(state, { player: p, monsters });
            let power = 0;
            const next = rules._computeSimulatedMonsterPositions(p.x, p.y).map(({ monster, toX: x, toY: y }) => {
                if (distance(p, { x, y }) <= monster.range && rules.hasLineOfSight(x, y, p.x, p.y)) power += monster.attack;
                return { ...monster, x, y };
            });
            reactions.set(key, { power, next, key: enemyKey(next) });
        }
        return reactions.get(key);
    }

    function recommended(p, monsters, roll) {
        Object.assign(state, { player: p, monsters });
        state.turn.range = puzzle.stats.range;
        state.energyDice = roll.map(value => ({ value }));
        const { dice, recommended } = defaultAllocation(rules);
        return slots.map(slot => dice[recommended.indexOf(slot)].value).join('');
    }
    return { travel, respond, recommended, rules };
}

// 一回合内，落点、敌方血量相同且路径花费更大的方案不会带来新的可行配骰。
function actions(board, current, stats, high) {
    const options = new Map();
    function visit(origin, monsters, walk, attack, steps) {
        const key = enemyKey(monsters);
        for (const { x, y, cost } of board.travel(origin, monsters)) {
            const speed = walk + cost;
            if (speed > high + stats.speed) continue;
            const p = { x, y };
            const id = cell(p) + ':' + key;
            if ((options.get(id)?.speed ?? Infinity) <= speed) continue;
            const path = cost ? [...steps, p] : steps;
            options.set(id, { p, monsters, speed, attack, steps: path });
            for (const m of monsters) {
                const spent = attack + m.defense;
                if (spent > high + stats.attack || distance(p, m) > stats.range) continue;
                if (!board.rules.hasLineOfSight(x, y, m.x, m.y)) continue;
                const next = m.hp === 1 ? monsters.filter(e => e !== m)
                    : monsters.map(e => e === m ? { ...m, hp: m.hp - 1 } : e);
                visit(p, next, speed, spent, [...path, { attack: m.id }]);
            }
        }
    }
    visit(current.p, current.monsters, 0, 0, []);
    return [...options.values()];
}

function costToWin(puzzle, monsters) {
    const hunt = puzzle.kind === 'hunt' || puzzle.kind === 'light';
    return monsters.reduce((sum, m) => sum + (hunt && m.id !== 'm1' ? 0 : m.hp * m.defense), 0);
}

// 按轮、玩家位置和道行、存活敌人及各自状态合并。位集保存所有到达该状态的配骰序列。
function accept(map, key, current, step, after, shift, auto) {
    const mask = current.mask << BigInt(shift);
    const stationary = current.stationary && !step.speed;
    const automatic = current.automatic && auto;
    const old = map.get(key);
    const score = current.score + (step.steps.length ? 8 : 0) - step.steps.length + (after.power ? 1 : 0);
    if (!old || score > old.score) {
        map.set(key, {
            ...after, score, mask: mask | (old?.mask ?? 0n),
            stationary: stationary || old?.stationary, automatic: automatic || old?.automatic,
            route: [...current.route, { dice: step.dice, steps: step.steps }]
        });
    } else {
        old.mask |= mask;
        old.stationary ||= stationary;
        old.automatic ||= automatic;
    }
}

export function analyseRiddle(puzzle) {
    const { stats, rolls } = puzzle;
    const lamp = puzzle.kind === 'light' || puzzle.kind === 'return';
    const board = field(puzzle);
    const early = new Set();
    const lethal = new Set();
    const solutions = new Map();
    let states = [{
        p: puzzle.playerStart, hp: puzzle.hp, monsters: puzzle.monsters,
        score: 0, mask: 1n, stationary: true, automatic: true, route: []
    }];
    for (const [round, roll] of rolls.entries()) {
        const next = new Map();
        const final = round === rolls.length - 1;
        const later = rolls.slice(round + 1).reduce((sum, r) => sum + stats.attack + Math.max(...r), 0);
        const dice = permutations.map(order => order.map(i => roll[i]));
        for (const state of states) {
            const auto = state.automatic && board.recommended(state.p, state.monsters, roll);
            for (const step of actions(board, state, stats, Math.max(...roll))) {
                const cost = costToWin(puzzle, step.monsters);
                if (cost > later) continue;
                const target = lamp ? cell(step.p) : -1;
                if (final && lamp && puzzle.lamp && cell(puzzle.lamp) !== target) continue;
                const { power, next: monsters, key } = board.respond(step.p, step.monsters);
                for (const [i, values] of dice.entries()) {
                    if (stats.speed + values[0] < step.speed || stats.attack + values[1] < step.attack) continue;
                    const hp = state.hp - Math.floor(power / (stats.defense + values[2]));
                    if (hp <= 0) {
                        if (final && !cost) lethal.add(target);
                        continue;
                    }
                    if (!cost && !final) {
                        early.add(target);
                        if (!lamp || (puzzle.lamp && target === cell(puzzle.lamp))) return [];
                    }
                    const to = final ? target : [cell(step.p), hp, key].join(':');
                    accept(final ? solutions : next, to, state, { ...step, dice: values },
                        { p: step.p, monsters, hp, power }, i * (6 ** round), auto && auto === values.join(''));
                }
            }
        }
        states = next.values();
    }
    const results = [];
    for (const [target, entry] of solutions) {
        if (early.has(target)) continue;
        const count = bits(entry.mask);
        const first = new Set();
        for (let i = 0; i < 6 ** rolls.length; i++) {
            if (entry.mask & (1n << BigInt(i))) first.add(i % 6);
        }
        results.push({ ...entry, count, first: first.size, lethal: lethal.has(target) });
    }
    return results;
}

export function replayRiddle(puzzle) {
    const state = stateFor(puzzle);
    const t = new TurnSystem(state);
    assert.equal(puzzle.solution.length, puzzle.rolls.length);
    for (const [round, { dice, steps, player, monsters, power }] of puzzle.solution.entries()) {
        const { x, y, hp } = state.player;
        assert.deepEqual(player, { x, y, hp });
        const position = ({ id, x, y, hp }) => ({ id, x, y, hp });
        assert.deepEqual(monsters.map(position), state.monsters.filter(m => m.hp > 0).map(position));
        assert.deepEqual([...dice].sort(), [...puzzle.rolls[round]].sort());
        state.phase = 'energy';
        state.energyDice = slots.map((assignedTo, i) => ({ id: 'd' + (i + 1), assignedTo, value: dice[i] }));
        assert.ok(t.beginAdventurerPhase());
        for (const step of steps) {
            if (step.attack) {
                assert.ok(t.attackMonster(step.attack));
            } else {
                const path = t.findPathTo(step.x, step.y);
                assert.ok(path && t.spendFootwork(path.cost));
                Object.assign(state.player, { x: step.x, y: step.y });
                t.updateMonsterIntents();
            }
        }
        // 包括最后一轮，妖物行动、合击与存活判定均由正式回合系统完成。
        assert.equal(t.calculateThreatPreview().totalAttack, power);
        assert.ok(t.executeEndTurn());
        assert.ok(state.player.hp > 0);
        const living = state.monsters.filter(m => m.hp > 0);
        const won = !costToWin(puzzle, living) && (!puzzle.lamp || cell(puzzle.lamp) === cell(state.player));
        assert.equal(won, round === puzzle.rolls.length - 1);
    }
    return state;
}

function terrainKey(walls) {
    const signatures = [];
    let tiles = walls;
    for (let i = 0; i < 4; ++i) {
        signatures.push(tiles.map(cell).sort().join(','));
        signatures.push(tiles.map(p => p.y * 6 + 5 - p.x).sort().join(','));
        tiles = tiles.map(p => ({ x: p.y, y: 5 - p.x }));
    }
    return signatures.sort()[0];
}

async function check() {
    const { getRiddle } = await import('../js/levels/Riddles.js');
    const { getCaseBoard } = await import('../js/levels/CaseBoards.js');
    const { LevelData } = await import('../js/levels/LevelData.js');
    const used = new Set(LevelData.map(l => terrainKey(l.walls)));
    for (let id = 1; id <= 48; id++) {
        for (let floor = 1; floor <= 12; floor++) used.add(terrainKey(getCaseBoard(id, floor).walls));
    }
    const stages = Array.from({ length: 8 }, () => ({ count: 0, first: 0, fraction: 0, unique: 0 }));
    let risky = 0;
    let one = 0;
    for (let id = 1; id <= 384; id++) {
        const puzzle = getRiddle(id);
        const label = '第 ' + id + ' 局 ' + puzzle.name;
        const signature = terrainKey(puzzle.walls);
        assert.ok(!used.has(signature), label + ' 与其他地图旋转或镜像重复');
        used.add(signature);
        const end = replayRiddle(puzzle);
        const [analysis] = analyseRiddle(puzzle);
        assert.ok(analysis, label + ' 无解或可提前完成');
        assert.ok(!analysis.stationary, label + ' 不走位也能完成');
        assert.ok(!analysis.automatic, label + ' 每轮都用默认一键配骰也能完成');
        assert.equal(analysis.mask & 1n, 0n, label + ' 每轮按原骰序摆放也能完成');
        assert.ok(analysis.first <= 3, label + ' 可行首轮配法太多');
        const count = puzzle.rolls.length;
        const fraction = analysis.count / (6 ** count);
        assert.ok(fraction <= 1 / 3, label + ' 过多配骰序列可解');
        if (puzzle.kind === 'hunt' || puzzle.kind === 'light') {
            assert.ok(end.monsters.some(m => m.hp > 0), label + ' 应有残敌');
            assert.ok(analysis.lethal, label + ' 没有能击杀目标却死于末次反击的选项');
            risky++;
        }
        const stage = stages[(id - 1) % 8];
        stage.count++;
        stage.first += analysis.first;
        stage.fraction += fraction;
        if (analysis.count === 1) stage.unique++;
        if (analysis.first === 1) one++;
    }
    const unique = stages.reduce((sum, s) => sum + s.unique, 0);
    console.log(`回放与解空间检查通过 384 局。首轮配骰唯一 ${one} 局，整套配骰唯一 ${unique} 局，末次反击会影响胜负 ${risky} 局。`);
    console.log('比例为至少存在一条走位解的配骰序列占比，不能据此推算玩家胜率。');
    console.table(stages.map(({ count, first, fraction, unique }, i) => ({
        组内序号: i + 1, 局数: count, 可行首轮配法均值: +(first / count).toFixed(2),
        可行整套配骰占比: (fraction / count * 100).toFixed(2) + '%', 唯一配骰局数: unique
    })));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await check();
