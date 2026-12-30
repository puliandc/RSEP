// @vitest-environment node
import assert from 'node:assert/strict';
import { it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { alternateFate, casePicks } from '../../js/levels/CasePicks.js';
import { letterCase } from '../../js/levels/LanternEpilogues.js';

it('同案给出实质不同的切入点，不在思路页指明骰槽和落点', () => {
    assert.match(getRiddle(389).hint, /直走一格可攻灯魅/);
    assert.match(getRiddle(388).hint, /到灯至少13点轻功，本轮最多5/);
    assert.match(getRiddle(230).hint, /斜走一格可攻白狐，两剑要8点降伏/);
    assert.match(getRiddle(231).hint, /直走一格可攻白狐，两剑要8点降伏/);
    assert.match(getRiddle(15).hint, /石将不止一只/);
    assert.match(getRiddle(12).reason, /移步后若合击4/);
    assert.match(getRiddle(339).reason, /免伤/);
    for (let id = 1; id <= 768; id++) {
        const { hint, reason, solution: [turn] } = getRiddle(id);
        assert.doesNotMatch(hint + reason, /配\s*\d|先走|先攻|\d列\d行|双途|结局|回信|第三只|引路人/, '第' + id + '题');
        const remaining = turn.monsters.reduce((sum, m) => sum + m.hp, 0) - turn.steps.filter(s => s.attack).length;
        if (!remaining) assert.doesNotMatch(reason, /避开合击/, '已清场，第' + id + '题');
    }
});

it('七局排除另有专用提示的回信和双途后，大多数案子的提示不靠换数值和怪名来区分', () => {
    const repeated = [];
    for (let i = 1; i <= 48; i++) {
        const rows = casePicks(i).filter(id => !letterCase(id) && !alternateFate(id)).map(id => {
            const { hint, reason } = getRiddle(id);
            return (hint + reason).replace(/\d+/g, '#').replace(/纸人|石将|灯魅|白狐|巨型蝎子|飞头蛮兵|山魈|神龙/g, '妖');
        });
        if (new Set(rows).size < rows.length) repeated.push(i);
    }
    assert.ok(repeated.length <= 8, '同案复读 ' + repeated.join('、'));
});

it('直走、斜走和双目标提示都存在可达落点，落点能看见相应妖物', () => {
    for (let id = 1; id <= 768; id++) {
        const { hint, reason, playerStart, gridSize, walls, monsters, stats, solution: [turn] } = getRiddle(id);
        const step = hint.match(/^(直走|斜走)一格可攻/);
        const both = reason.includes('同时打到两妖');
        if (!step && !both) continue;
        const rules = new TurnSystem({ grid: gridSize, player: playerStart, walls, monsters, turn: { range: stats.range } });
        const why = '第' + id + '题 ' + hint;
        const attacks = turn.steps.filter(s => s.attack);
        const tile = turn.steps[0].attack ? playerStart : turn.steps[0];
        if (step) {
            const path = rules.findReachableTiles(stats.speed + turn.dice[0]).find(p => p.x === tile.x && p.y === tile.y);
            assert.equal(path?.cost, step[1] === '直走' ? 2 : 3, why);
        }
        const visible = rules.getMonstersInRange(tile).map(m => m.id);
        assert.ok(visible.includes(attacks[0].attack), why);
        if (both) assert.equal(new Set(attacks.filter(s => visible.includes(s.attack)).map(s => s.attack)).size, 2, why);
    }
});

// 只走首轮。交换骰子后原有的移步、攻击仍须合法，允许对照组真的倒下。
function firstRound(riddle, dice) {
    const state = new GameState();
    const { gridSize, walls, monsters, playerStart, stats, hp } = riddle;
    Object.assign(state, { riddle, grid: gridSize, walls, monsters: monsters.map(m => ({ ...m })), phase: 'energy' });
    Object.assign(state.player, playerStart, {
        hp, baseSpeed: stats.speed, baseAttack: stats.attack, baseDefense: stats.defense, baseRange: stats.range
    });
    const rules = new TurnSystem(state);
    const slots = ['footwork', 'subjugation', 'goldenBell'];
    state.energyDice = dice.map((value, index) => ({ id: 'd' + (index + 1), assignedTo: slots[index], value }));
    assert.ok(rules.beginAdventurerPhase());
    for (const step of riddle.solution[0].steps) {
        if (step.attack) assert.ok(rules.attackMonster(step.attack));
        else {
            const path = rules.findPathTo(step.x, step.y);
            assert.ok(path && rules.spendFootwork(path.cost));
            Object.assign(state.player, step);
            rules.updateMonsterIntents();
        }
    }
    const { totalAttack } = rules.calculateThreatPreview();
    const defense = state.turn.goldenBellTotal;
    assert.ok(rules.executeEndTurn());
    return { power: totalAttack, defense, left: state.player.hp, loss: hp - state.player.hp };
}

it('每个护体对比都能原路换骰重现，合击不变，倒下、减损和免伤均与结算一致', () => {
    const seen = new Set();
    for (let id = 1; id <= 768; id++) {
        const q = getRiddle(id);
        const match = q.reason.match(/若合击(\d+)，护体(\d+)(会倒|损\d+)，(?:护体(\d+)呢|怎样免伤)？$/);
        if (!match) continue;
        const why = '第' + id + '题 ' + q.reason;
        const [, power, lower, result, higher] = match;
        const dice = q.solution[0].dice.slice();
        const kept = firstRound(q, dice);
        const slot = dice.findIndex(d => d + q.stats.defense === Number(lower));
        assert.ok(slot === 0 || slot === 1, why);
        [dice[2], dice[slot]] = [dice[slot], dice[2]];
        const swapped = firstRound(q, dice);
        assert.equal(kept.power, Number(power), why);
        assert.equal(swapped.power, kept.power, why);
        assert.equal(swapped.defense, Number(lower), why);
        assert.ok(kept.left > swapped.left, why);
        if (higher) assert.equal(kept.defense, Number(higher), why);
        else assert.equal(kept.loss, 0, why);
        assert.equal(result, swapped.left ? '损' + swapped.loss : '会倒', why);
        seen.add(!swapped.left ? '倒下' : kept.loss ? '减损' : '免伤');
    }
    assert.equal(seen.size, 3);
});
