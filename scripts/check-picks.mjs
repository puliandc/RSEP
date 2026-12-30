// node scripts/check-picks.mjs
// 离线用现有求解器复算七局首配和整本案册的护送分支，搜索与走法都不进游戏包。
import assert from 'node:assert/strict';
import { CASE_COUNT, RIDDLE_COUNT, STANDARD_COUNT } from '../js/CaseBook.js';
import { alternateFate, casePicks } from '../js/levels/CasePicks.js';
import { getRiddle } from '../js/levels/Riddles.js';
import { analyseRiddle, replayRiddle } from './check-riddles.mjs';
import { analyseTrial, traceTrial } from './check-lantern-trials.mjs';

function escortBranch(trial) {
    // 原护送题的参考解留第三妖。再附加与“留白标、斩其余”相同的击杀目标搜索，
    // 用原护送题回放，以免变更了过关时点或合击判定。
    const spared = traceTrial(trial).state;
    assert.equal(spared.phase, 'riddle_win', trial.id);
    assert.equal(spared.monsters[2].hp, trial.monsters[2].hp, trial.id);
    const [other] = analyseTrial({ ...trial, kind: 'spare' });
    if (!other) return false;
    const killed = traceTrial({ ...trial, solution: other.route }).state;
    assert.equal(killed.phase, 'riddle_win', trial.id);
    assert.equal(killed.monsters[2].hp, 0, trial.id);
    return true;
}

const selected = new Set();
let flexible = 0;
let turns = 0;
let single = 0;
for (let id = 1; id <= CASE_COUNT; id++) {
    const picks = casePicks(id);
    assert.equal(picks.length, 7);
    for (const number of picks) {
        assert.ok(!selected.has(number), '重复计入第 ' + number + ' 题');
        selected.add(number);
        const puzzle = getRiddle(number);
        const ordinary = number <= STANDARD_COUNT;
        const [result] = ordinary ? analyseRiddle(puzzle) : analyseTrial(puzzle);
        assert.ok(result?.count, '无解 ' + number);
        if (ordinary) replayRiddle(puzzle);
        else if (puzzle.kind === 'spare') assert.equal(traceTrial(puzzle).state.phase, 'riddle_win');
        if (number === picks[0]) assert.ok(result.first >= 2, '首题只有一种首配 ' + number);
        if (number === picks[6]) assert.ok(result.count >= 2, '收信题只有一串可过配法 ' + number);
        if (result.first >= 2) flexible++;
        if (result.count === 1) single++;
        turns += puzzle.rolls.length;
    }
}

let branches = 0;
let picked = 0;
let escorts = 0;
for (let id = 1; id <= RIDDLE_COUNT; id++) {
    const puzzle = getRiddle(id);
    const possible = puzzle.kind === 'escort' && escortBranch(puzzle);
    assert.equal(alternateFate(id), possible, '第三妖去留分支 ' + id);
    if (puzzle.kind === 'escort' && selected.has(id)) escorts++;
    if (possible) {
        branches++;
        if (selected.has(id)) picked++;
    }
}
assert.ok(picked > 0 && picked < escorts);
console.log(`七局共 ${selected.size} 题、${turns} 轮，${flexible} 题有多种首配，${single} 题只有一串可过配法。`);
console.log(`全册 ${branches} 题可斩或留第三妖，七局中 ${picked}/${escorts} 道护送题兼有两种结局。`);
