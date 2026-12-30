// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { getLanternTrial } from '../../js/levels/LanternTrials.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { CaseMonsters } from '../../js/monsters/CaseMonsters.js';
import { MonsterData } from '../../js/monsters/MonsterData.js';
import { analyseTrial, verifyTrial } from '../../scripts/check-lantern-trials.mjs';

const species = { ...MonsterData, ...CaseMonsters };

function cell({ x, y }) {
    assert.ok([x, y].every(n => Number.isInteger(n) && n >= 0 && n < 6));
    return y * 6 + x;
}

it('每案八题，名称不复用，灯、白标、主角、追兵与墙壁互不重叠', () => {
    const names = new Set(Array.from({ length: 384 }, (_, i) => getRiddle(i + 1).name));
    for (let id = 385; id <= 768; id++) {
        const t = getLanternTrial(id);
        const label = '守灯 ' + id;
        assert.equal(t.id, id);
        assert.equal(t.kind, id % 2 ? 'spare' : 'escort', label);
        assert.ok(t.name.length >= 2 && t.name.length <= 5 && !names.has(t.name), label);
        names.add(t.name);
        assert.ok(t.hint.length > 0 && t.hint.length <= 18, label);
        assert.deepEqual(t.gridSize, { rows: 6, cols: 6 });
        const actors = [t.playerStart, t.lamp, ...t.monsters, ...t.walls];
        assert.equal(new Set(actors.map(cell)).size, actors.length, label);
        assert.ok(t.hp >= 1 && t.hp <= 6, label);
        assert.deepEqual(t.monsters.map(m => m.id), ['m1', 'm2', 'm3'], label);
        assert.equal(t.monsters[1].hp, 1, label);
        assert.equal(new Set(t.monsters.map(m => m.type)).size, 3, label);
        for (const enemy of t.monsters) {
            const origin = species[enemy.type];
            assert.ok(enemy.hp > 0 && enemy.hp <= origin.hp, label);
            for (const key of ['attack', 'defense', 'range', 'speed']) assert.equal(enemy[key], origin[key], label);
        }
        assert.equal(t.rolls.length, [3, 3, 4, 4, 4, 4, 5, 5][(id - 385) % 8], label);
        assert.equal(t.solution.length, t.rolls.length, label);
        for (const [i, turn] of t.solution.entries()) {
            const dice = t.rolls[i];
            assert.equal(new Set(dice).size, 3, label);
            assert.ok(dice.every(n => Number.isInteger(n) && n >= 1 && n <= 6), label);
            assert.deepEqual([...turn.dice].sort(), [...dice].sort(), label);
            assert.ok(turn.steps.length >= 1 && turn.steps.length <= 5, label);
            assert.ok(turn.monsters.some(m => m.id === 'm2' && m.hp === 1), label);
            assert.ok(turn.power >= 0 && turn.player.hp > 0, label);
            for (const step of turn.steps) {
                if (step.attack) {
                    assert.ok(step.attack === 'm1' || (t.kind === 'spare' && step.attack === 'm3'), label);
                    assert.ok(turn.monsters.some(m => m.id === step.attack), label);
                } else cell(step);
            }
        }
    }
    expect(names.size).toBe(768);
});

it('守灯只接受 385…768 的整数，重试不会继承上次伤亡、灯位或已翻阅的解法', () => {
    for (const id of [384, 769, 420.5, '385', NaN]) expect(() => getLanternTrial(id)).toThrow(RangeError);
    const first = getLanternTrial(768);
    const fresh = getLanternTrial(768);
    first.lamp.x = -1;
    first.monsters[1].hp = 0;
    first.rolls[0][0] = 0;
    first.solution[0].steps.length = 0;
    first.solution[0].monsters[1].x = -1;
    first.solution[0].player.y = -1;
    expect(getLanternTrial(768)).toEqual(fresh);
});

// 日常测试覆盖两种任务和三种轮限。全量回放及配骰可达性由独立脚本负责。
it('用正式回合走完示范解，并核对误斩白标的失败分支', () => {
    for (const id of [385, 386, 387, 388, 767, 768]) verifyTrial(getLanternTrial(id));
});

it('第十二案第四、第六盏都能用不同首配解出，原骰序不能直接过关', () => {
    for (const id of [479, 480]) {
        const [result] = analyseTrial(getLanternTrial(id));
        assert.ok(result.first >= 2 && result.count >= 8, '题' + id);
        assert.ok(!result.automatic && !(result.mask & 1n), '题' + id);
    }
});
