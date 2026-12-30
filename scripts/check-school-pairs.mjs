// node scripts/check-school-pairs.mjs [局号 ...]
// 客户端只读 SchoolPairs 的题面和参考走法。以下搜索只给关卡作者离线用。
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { ClassData } from '../js/ClassSystem.js';
import { schoolStudy } from '../js/SchoolPath.js';
import { newSchoolTrial } from '../js/SchoolTrials.js';
import { schoolPairs } from '../js/levels/SchoolPairs.js';

const slots = ['footwork', 'subjugation', 'goldenBell', 'range'];
const cell = p => p.y * 6 + p.x;

function ready(rules) {
    const { state } = rules;
    assert.equal(state.phase, 'rolling');
    state.rollEndTime = 0;
    rules.update();
    assert.equal(state.phase, 'energy');
}

function begin(rules, { skill, dice }) {
    const { state } = rules;
    assert.equal(typeof skill, 'boolean');
    if (skill) assert.ok(rules.useActiveSkill());
    assert.equal(dice.length, 4);
    assert.equal(dice.filter(n => n === 0).length, 1);
    for (const [i, value] of dice.entries()) {
        if (value === 0) continue;
        const die = state.energyDice.find(d => !d.assignedTo && d.value === value);
        assert.ok(die && rules.assignDieToSlot(die.id, slots[i]), '所选骰面或槽位不可用');
    }
    assert.ok(rules.beginAdventurerPhase());
}

function execute(rules, steps) {
    const { state } = rules;
    for (const step of steps) {
        assert.equal(state.phase, 'adventurer', '斩尽后仍有多余动作');
        if (step.attack) {
            assert.ok(rules.attackMonster(step.attack), '该目标不可攻击');
        } else {
            const path = rules.findPathTo(step.x, step.y);
            assert.ok(path && rules.spendFootwork(path.cost), '该格不可达');
            Object.assign(state.player, { x: step.x, y: step.y });
            rules.updateMonsterIntents();
        }
    }
    if (state.phase === 'adventurer') assert.ok(rules.executeEndTurn());
}

// 可回放参考解，也可推进一段搜索前缀。下一轮的骰序、金骰和技能额度均取正式结算值。
export function replaySchoolPair(trial, route = trial.solution) {
    const rules = schoolStudy(trial);
    for (const turn of route) {
        ready(rules);
        begin(rules, turn);
        execute(rules, turn.steps);
    }
    return rules.state;
}

function hands(values) {
    if (!values.length) return [[]];
    return values.flatMap((value, i) => {
        if (values.indexOf(value) !== i) return [];
        const rest = values.filter((_, j) => i !== j);
        return hands(rest).map(row => [value, ...row]);
    });
}

function allocations(rules, skills) {
    ready(rules);
    const { state } = rules;
    const values = state.energyDice.map(d => d.value);
    const range = skills && rules.canAssignTo('range');
    const choices = hands(range ? values.concat(0) : values).map(row => ({
        skill: false, dice: range ? row : row.concat(0)
    }));
    if (!skills || range || !rules.classSystem.isSkillAvailable()) return choices;
    // 御剑在收剑时取余点，施术时机在这一轮内等价，末轮无法再用金骰。
    if (state.player.class === 'swordMaster' && state.stats.turnsTaken === state.school.rolls.length) return choices;
    // 刑天由2血燃至1血后再免费重投，仍拿到同一行固定骰，结果已覆盖。
    assert.ok(rules.useActiveSkill());
    const rolled = state.energyDice.map(d => d.value);
    return choices.concat(hands(rolled).map(row => ({ skill: true, dice: row.concat(0) })));
}

// 无成长或地印，降伏最高为7。防四以上的两剑不能在同一轮打出。
function minTurns(monsters) {
    let cost = 0;
    let hard = 0;
    for (const m of monsters) {
        cost += m.hp * m.defense;
        if (m.defense >= 4) hard += m.hp;
    }
    return Math.max(hard, Math.ceil(cost / 7));
}

// 每一剑前后均可移步。怪物下一步只看收剑位置和存活者。同一出剑序和位置下，
// 轻功更多可走完原路线，且只会使御剑的最高余点变大，不会削弱下一轮。
function actions(rules, turnsLeft) {
    const { monsters, player, turn } = rules.state;
    const results = [];
    const best = new Map();
    function walk(start, speed, attack, steps, order) {
        if (!monsters.some(m => m.hp)) {
            results.push(steps);
            return;
        }
        const stop = minTurns(monsters) <= turnsLeft;
        if (!stop && !monsters.some(m => m.hp && m.defense <= attack)) return;
        const key = cell(start) + '/' + order;
        if (best.get(key) >= speed) return;
        best.set(key, speed);
        const tiles = rules.findReachableTiles(speed, start);
        tiles.unshift({ ...start, cost: 0 });
        for (const { x, y, cost } of tiles) {
            const path = cost ? steps.concat({ x, y }) : steps;
            if (stop) results.push(path);
            for (const enemy of rules.getMonstersInRange({ x, y })) {
                if (enemy.defense > attack) continue;
                enemy.hp--;
                walk({ x, y }, speed - cost, attack - enemy.defense,
                    path.concat({ attack: enemy.id }), order + enemy.id);
                enemy.hp++;
            }
        }
    }
    walk(player, turn.footworkRemaining, turn.subjugationRemaining, [], '');
    return results;
}

// 以施术轮、逐轮目标次序、首配分组。数字是敌人编号，- 是未出剑，不计等价路径条数。
function signature(route) {
    const skills = route.map(t => t.skill || t.dice[3] ? '1' : '0');
    const hits = route.map(t => t.steps.filter(s => s.attack).map(s => s.attack.slice(1)).join('') || '-');
    return skills.join('') + ':' + hits.join('/');
}

function positionKey({ player, monsters, energyDice, levelSkillUsed }) {
    return [player.hp, cell(player), Number(levelSkillUsed), ...energyDice.map(d => d.value),
        ...monsters.map(m => m.hp ? 36 * m.hp + cell(m) : -1)].join(',');
}

function validate(trial) {
    const { classId, rolls, rerolls, level } = trial;
    assert.deepEqual(ClassData[classId].stats, { speed: 1, attack: 1, defense: 1, range: 2 });
    assert.deepEqual(level.gridSize, { cols: 6, rows: 6 });
    assert.ok(rolls.length >= 2 && rolls.length <= 4);
    if (['geomancer', 'xingtianWarrior'].includes(classId)) assert.equal(rerolls?.length, rolls.length);
    for (const row of [...rolls, ...(rerolls || [])]) {
        assert.ok(row.length === 3 && row.every(n => Number.isInteger(n) && n >= 1 && n <= 6));
    }
    const points = [level.playerStart, ...level.walls, ...level.monsters];
    assert.ok(points.every(p => [p.x, p.y].every(n => Number.isInteger(n) && n >= 0 && n < 6)));
    assert.equal(new Set(points.map(cell)).size, points.length, '起阵重叠');
    assert.ok(level.monsters.length >= 2 && level.monsters.length <= 3);
    for (const m of level.monsters) assert.ok(Number.isInteger(m.hp) && m.hp > 0 && m.hp <= m.maxHp);
}

export function analyseSchoolPair(trial, skills = true) {
    validate(trial);
    const wins = new Map();
    let frontier = [[]];
    for (let i = 0; i < trial.rolls.length; i++) {
        const next = new Map();
        for (const route of frontier) {
            const opening = replaySchoolPair(trial, route);
            for (const choice of allocations(opening.turnSystem, skills)) {
                const rules = replaySchoolPair(trial, route).turnSystem;
                ready(rules);
                begin(rules, choice);
                for (const steps of actions(rules, trial.rolls.length - i - 1)) {
                    const path = route.concat({ ...choice, steps });
                    const state = replaySchoolPair(trial, path);
                    const mark = signature(path) + '#' + path[0].dice.join('');
                    if (state.phase === 'school_win') {
                        if (!wins.has(mark)) wins.set(mark, path);
                    } else if (state.phase === 'rolling') {
                        const key = mark + '#' + positionKey(state);
                        if (!next.has(key)) next.set(key, path);
                    } else assert.equal(state.phase, 'school_lost');
                }
            }
        }
        frontier = [...next.values()];
    }
    const routes = [...wins.values()];
    return {
        patterns: [...new Set(routes.map(signature))].sort(),
        openings: [...new Set(routes.map(r => r[0].dice.join('')))].sort(),
        sample: routes[0]
    };
}

function spatialKey({ playerStart, walls, monsters }) {
    const shapes = [];
    for (let i = 0; i < 8; i++) {
        const encode = ({ x, y }) => {
            if (i & 1) x = 5 - x;
            if (i & 2) y = 5 - y;
            return i & 4 ? x * 6 + y : y * 6 + x;
        };
        const group = points => points.map(encode).sort((a, b) => a - b).join(',');
        shapes.push([encode(playerStart), group(walls), group(monsters)].join('/'));
    }
    return shapes.sort()[0];
}

// 怪物调号、职业互换不能掩盖完全相同的施术和出剑次序。
function decisionKey(results, ids) {
    return hands(ids).map(order => results.map(({ patterns }) => patterns.map(pattern => {
        const [skills, hits] = pattern.split(':');
        return skills + ':' + hits.replace(/\d/g, n => order[Number(n) - 1]);
    }).sort().join(',')).sort().join('|')).sort()[0];
}

function verifyClass(trial) {
    const { patterns, openings } = analyseSchoolPair(trial);
    const label = trial.name + ' ' + ClassData[trial.classId].name;
    assert.ok(patterns.length, label + ' 无解');
    assert.ok(patterns.every(p => p.split(':')[0].includes('1')), label + ' 可不用秘术');
    const state = replaySchoolPair(trial);
    assert.equal(state.phase, 'school_win', label + ' 参考解不成立');
    assert.ok(state.player.hp > 0 && state.stats.skillsUsed > 0);
    assert.ok(patterns.includes(signature(trial.solution)), label + ' 参考解未被搜索覆盖');
    console.log(label, '首配', openings.join('、'), '施术与目标', patterns.join('、'));
    return { patterns };
}

export function checkSchoolPairs(pairs) {
    const maps = new Set();
    const decisions = new Set();
    for (const pair of pairs) {
        const trials = Object.keys(pair.routes).map(id => newSchoolTrial(id, pair.id));
        assert.equal(trials.length, 2);
        const { level } = trials[0];
        const layout = spatialKey(level);
        assert.ok(!maps.has(layout), pair.name + ' 起阵镜像重复');
        maps.add(layout);
        const results = trials.map(verifyClass);
        const attacks = results.map(r => r.patterns.map(pattern => pattern.split(':')[1]));
        assert.ok(!attacks[0].some(s => attacks[1].includes(s)), pair.name + ' 两派有相同的逐轮攻击次序');
        const key = decisionKey(results, level.monsters.map((_, i) => String(i + 1)));
        assert.ok(!decisions.has(key), pair.name + ' 施术和逐轮攻击重复');
        decisions.add(key);
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const ids = process.argv.slice(2).map(Number);
    for (const id of ids) assert.ok(schoolPairs.some(p => p.id === id), '无效局号 ' + id);
    const selected = ids.length ? schoolPairs.filter(p => ids.includes(p.id)) : schoolPairs;
    checkSchoolPairs(selected);
    console.log(selected.length + ' 局通过，首配按轻、降、护、射排列，0 代表空槽。');
}
