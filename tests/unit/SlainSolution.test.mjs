// @vitest-environment node
import assert from 'node:assert/strict';
import { it } from 'vitest';
import { RIDDLE_COUNT, emptyBook, markSolved } from '../../js/CaseBook.js';
import { alternateFate } from '../../js/levels/CasePicks.js';
import { slainSolution } from '../../js/levels/LanternTrials.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { traceTrial } from '../../scripts/check-lantern-trials.mjs';

function cell({ x, y }) {
    assert.ok([x, y].every(n => Number.isInteger(n) && n >= 0 && n < 6));
    return y * 6 + x;
}

function checkTurn(trial, turn, actual, i) {
    const { dice, steps, player, monsters, power } = turn;
    assert.deepEqual([...dice].sort(), [...trial.rolls[i]].sort());
    assert.deepEqual(player, actual.player);
    assert.equal(power, actual.power);
    assert.deepEqual(monsters, actual.monsters.map(m => ({
        ...trial.monsters.find(enemy => enemy.id === m.id), ...m
    })));
    const actors = [player, ...monsters, ...trial.walls].map(cell);
    assert.equal(new Set(actors).size, actors.length);
    assert.ok(steps.length <= 5);
    for (const step of steps) {
        if (step.attack) {
            assert.ok(['m1', 'm3'].includes(step.attack));
            assert.ok(monsters.some(m => m.id === step.attack));
        } else assert.ok(!trial.walls.some(wall => cell(wall) === cell(step)));
    }
}

it('全册只向 49 道双解题提供斩解，按原护送规则逐回合核对局面和合击，首破得斩，再留可补齐', () => {
    let count = 0;
    for (let id = 1; id <= RIDDLE_COUNT; id++) {
        const trial = getRiddle(id);
        const solution = slainSolution(trial);
        if (!alternateFate(id)) {
            assert.equal(solution, null, id);
            continue;
        }
        count++;
        assert.equal(trial.kind, 'escort');
        assert.equal(solution.length, trial.rolls.length);
        const { state, solution: replay } = traceTrial({ ...trial, solution });
        solution.forEach((turn, i) => checkTurn(trial, turn, replay[i], i));
        assert.equal(state.phase, 'riddle_win', id);
        assert.equal(state.stats.turnsTaken, trial.rolls.length);
        assert.equal(cell(state.player), cell(trial.lamp));
        assert.deepEqual(state.monsters.map(m => m.hp), [0, 1, 0]);
        // 使用内存案册，禁止落盘。
        state.debug = true;
        state.book = emptyBook();
        markSolved(state);
        assert.equal(state.book.readings[id], 2, id);
        const kept = traceTrial(trial).state;
        kept.debug = true;
        kept.book = state.book;
        markSolved(kept);
        assert.equal(kept.book.readings[id], 3, id);
        assert.deepEqual(trial, getRiddle(id));
    }
    assert.equal(count, 49);
});

it('重翻斩解得到新快照，保留第 632 题第三回合的原地收剑，不串入留解或战场', () => {
    for (const invalid of [null, undefined, { kind: 'escort', id: '386' }]) assert.equal(slainSolution(invalid), null);
    const trial = getRiddle(632);
    const solution = slainSolution(trial);
    const wait = solution[2];
    assert.deepEqual(wait.steps, []);
    assert.deepEqual(wait.dice, [1, 2, 6]);
    assert.equal(wait.player.hp, 1);
    assert.equal(wait.power, 8);
    assert.ok(trial.stats.defense + wait.dice[2] > wait.power);
    wait.steps.push({ attack: 'm2' });
    solution[0].player.hp = 0;
    solution[0].monsters[0].hp = 0;
    solution[0].dice[0] = 0;
    assert.deepEqual(trial, getRiddle(632));
    assert.deepEqual(slainSolution(trial)[2].steps, []);
    assert.equal(traceTrial({ ...trial, solution: slainSolution(trial) }).state.phase, 'riddle_win');
});
