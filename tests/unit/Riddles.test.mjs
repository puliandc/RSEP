// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { MonsterData } from '../../js/monsters/MonsterData.js';
import { CaseMonsters } from '../../js/monsters/CaseMonsters.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { analyseRiddle, replayRiddle } from '../../scripts/check-riddles.mjs';

const kinds = ['clear', 'hunt', 'light', 'return'];
const species = { ...MonsterData, ...CaseMonsters };

function cell({ x, y }) {
    assert.ok([x, y].every(n => Number.isInteger(n) && n >= 0 && n < 6));
    return y * 6 + x;
}

it('12 区各有四组八题，目标、轮限、固定骰、回放及初始残血均合法', () => {
    const names = new Set();
    const seen = new Set();
    for (let id = 1; id <= 384; id++) {
        const r = getRiddle(id);
        const label = '残局 ' + id;
        assert.equal(r.id, id);
        assert.ok(r.name.length >= 2 && r.name.length <= 6, label);
        assert.ok(r.hint.length > 0 && r.hint.length <= 18, label);
        names.add(r.name);
        assert.equal(r.kind, kinds[Math.floor((id - 1) / 8) % 4]);
        assert.equal(Boolean(r.lamp), r.kind === 'light' || r.kind === 'return');
        assert.ok(r.hp >= 1 && r.hp <= 4, label);
        assert.deepEqual(r.gridSize, { rows: 6, cols: 6 });
        const tiles = [r.playerStart, ...r.walls, ...r.monsters];
        if (r.lamp) tiles.push(r.lamp);
        assert.equal(new Set(tiles.map(cell)).size, tiles.length, label);
        assert.equal(r.monsters[0].id, 'm1');
        for (const m of r.monsters) {
            const base = species[m.type];
            seen.add(m.type);
            assert.ok(m.hp > 0 && m.hp <= base.hp, label);
            for (const key of ['speed', 'attack', 'defense', 'range']) assert.equal(m[key], base[key], label);
        }

        assert.equal(r.rolls.length, [1, 1, 2, 2, 2, 2, 3, 3][(id - 1) % 8]);
        assert.equal(r.solution.length, r.rolls.length);
        for (const [i, turn] of r.solution.entries()) {
            const dice = r.rolls[i];
            assert.equal(new Set(dice).size, 3);
            assert.ok(dice.every(n => Number.isInteger(n) && n >= 1 && n <= 6), label);
            assert.deepEqual([...turn.dice].sort(), [...dice].sort());
            assert.ok(turn.steps.length >= 1 && turn.steps.length <= 5, label);
            assert.ok(turn.power >= 0 && turn.player.hp > 0, label);
            for (const step of turn.steps) {
                if (step.attack) assert.ok(turn.monsters.some(m => m.id === step.attack), label);
                else cell(step);
            }
        }
    }
    expect(names.size).toBe(384);
    expect(seen).toEqual(new Set(Object.keys(species)));
});

it('768 题首条线索给出当前局面的计算依据，不直接分骰或泄露落点', () => {
    const topics = new Set();
    for (let id = 1; id <= 768; id++) {
        const { stats, hint, reason, lamp, solution: [turn] } = getRiddle(id);
        const why = `第${id}题 ${hint} / ${reason}`;
        assert.ok(hint.length <= 18 && reason?.length && reason.length <= 20, why);
        assert.doesNotMatch(hint + reason, /配\s*\d|先攻|先走|\d列\d行|undefined|NaN/, why);
        assert.ok(reason.endsWith('？'), why);
        const { monsters, power, player, steps } = turn;
        const targets = steps.filter(s => s.attack).map(s => monsters.find(m => m.id === s.attack));
        if (hint.includes('合击')) {
            topics.add('guard');
            assert.ok(power > 0 && hint.includes('合击' + power), why);
            assert.ok(hint.includes('道行' + player.hp), why);
            const need = Math.floor(power / player.hp) + 1;
            assert.ok(need <= stats.defense + turn.dice[2], why);
            assert.ok(Math.floor(power / (need - 1)) >= player.hp, why);
        } else if (hint.includes('降伏')) {
            topics.add('attack');
            const cost = targets.reduce((total, m) => total + m.defense, 0);
            assert.ok(cost > 0 && hint.includes(cost + '点降伏'), why);
            assert.ok(cost <= stats.attack + turn.dice[1], why);
        } else if (hint.includes('到灯')) {
            topics.add('lamp');
            const dx = Math.abs(lamp.x - player.x);
            const dy = Math.abs(lamp.y - player.y);
            assert.ok(hint.includes((Math.max(dx, dy) * 2 + Math.min(dx, dy)) + '点轻功'), why);
        } else {
            topics.add('range');
            const enemy = targets[0] || monsters[0];
            const distance = Math.max(Math.abs(enemy.x - player.x), Math.abs(enemy.y - player.y));
            assert.ok(hint.includes(enemy.name) && hint.includes(distance + '格') && hint.includes('射程' + stats.range), why);
        }
    }
    expect(topics.size).toBe(4);
});

it('384 题参考首步确实能走到或攻击指定目标', () => {
    for (let id = 1; id <= 384; id++) {
        const { playerStart, walls, gridSize, monsters, stats, solution } = getRiddle(id);
        const { dice, steps: [first] } = solution[0];
        const rules = new TurnSystem({ player: playerStart, walls, grid: gridSize, monsters, turn: { range: stats.range } });
        if (first.attack) {
            const target = monsters.find(m => m.id === first.attack);
            assert.ok(rules.getMonstersInRange().includes(target), '题' + id);
            assert.ok(target.defense <= stats.attack + dice[1], '题' + id);
        } else {
            const tiles = rules.findReachableTiles(stats.speed + dice[0]);
            assert.ok(tiles.some(p => cell(p) === cell(first)), '题' + id);
        }
    }
});

it('渡船可先斩山魈或双斩纸人，泊岸也可分开出剑，溪口能就地斩首再避战', () => {
    for (const [id, first, count] of [[3, 3, 10], [5, 2, 3], [201, 2, 2]]) {
        const puzzle = getRiddle(id);
        const [result] = analyseRiddle(puzzle);
        assert.ok(result.first >= first && result.count >= count, '题' + id);
        assert.ok(!result.automatic && !(result.mask & 1n), '题' + id);
    }
    const route = getRiddle(201);
    const turn = route.solution[0];
    expect(turn.steps).toEqual([{ attack: 'm1' }, { x: 5, y: 4 }]);
    expect(replayRiddle(route).player.hp).toBe(1);
    turn.steps.reverse();
    expect(replayRiddle(route).player.hp).toBe(1);
});

it('跨区短清场保留多种开局，双回合每条胜路都要将最大骰换槽', () => {
    const ids = [36, 65, 101, 132, 163, 197, 230, 261, 291, 325, 326, 356];
    // 先按点数降序排列。穷举器以骰子下标的字典序编码六种轻、降、护配法。
    const orders = ['012', '021', '102', '120', '201', '210'];
    for (const id of ids) {
        const { solution, hint, ...puzzle } = getRiddle(id);
        const why = `第${id}局 ${puzzle.name}`;
        assert.equal(puzzle.kind, 'clear', why);
        puzzle.rolls = puzzle.rolls.map(roll => [...roll].sort((a, b) => b - a));
        const [result] = analyseRiddle(puzzle);
        assert.ok(result && result.first >= 2 && result.first <= 3, why);
        for (let mask = result.mask, i = 0; mask; mask >>= 1n, i++) {
            if (!(mask & 1n)) continue;
            const first = orders[i % 6].indexOf('0');
            if (puzzle.rolls.length === 1) {
                assert.equal(first, 0, why);
            } else {
                const second = orders[Math.floor(i / 6)].indexOf('0');
                assert.notEqual(first, second, why);
            }
        }
    }
});

it('四种目标都要收剑并承受最后一次妖袭，灯格与指定敌人各自生效', () => {
    for (const id of [1, 16, 24, 90, 384]) {
        const r = getRiddle(id);
        const end = replayRiddle(r);
        expect(end.player.hp).toBeGreaterThan(0);
        expect(end.monsters[0].hp).toBe(0);
        const remaining = end.monsters.some(m => m.hp > 0);
        expect(remaining).toBe(r.kind === 'hunt' || r.kind === 'light');
        if (r.lamp) expect(end.player).toMatchObject(r.lamp);
    }
});

it('错误编号不能越界，重试不会沿用已修改的战场、骰子或解法快照', () => {
    for (const id of [0, 769, 1.5, NaN, '1']) expect(() => getRiddle(id)).toThrow(RangeError);
    const r = getRiddle(20);
    const saved = getRiddle(20);
    r.monsters[0].hp = 0;
    r.lamp.x = -1;
    r.rolls[0][0] = 0;
    r.solution[0].monsters[0].hp = 0;
    r.solution[0].steps.length = 0;
    expect(getRiddle(20)).toEqual(saved);
});
