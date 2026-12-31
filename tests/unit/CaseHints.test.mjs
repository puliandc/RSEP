// @vitest-environment node
import assert from 'node:assert/strict';
import { it } from 'vitest';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { firstExchange } from '../../js/levels/CaseHints.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';

function eachFloor(check) {
    for (let id = 1; id <= 48; id++) {
        for (let floor = 1; floor <= 12; floor++) {
            const board = getCaseBoard(id, floor);
            check(id, board, firstExchange(id, board), `第${id}案第${floor}层 ${board.subtitle}`);
        }
    }
}

it('每层原地、近印两处的收剑合击及可攻目标与真实回合预演一致', () => {
    eachFloor((id, board, exchange, why) => {
        const { gridSize, playerStart, sigils: [near] } = board;
        const system = new TurnSystem({
            ...board, grid: gridSize, caseId: id, energyDice: [],
            player: { ...playerStart, hp: 6, maxHp: 6 },
            turn: { range: 2, footworkRemaining: 7, subjugationRemaining: 7, subjugationTotal: 7, goldenBellTotal: 7 }
        });
        const move = system.findReachableTiles(7).find(p => p.x === near.x && p.y === near.y);
        assert.equal(move?.cost, exchange.cost, why);
        for (const [position, facts] of [[playerStart, exchange.here], [move, exchange.there]]) {
            const actual = system.calculateThreatPreview(null, position);
            const ids = actual.attackers.map(m => m.id);
            const mask = ids.reduce((bits, key) => bits | (1 << board.monsters.findIndex(m => m.id === key)), 0);
            const detail = why + ' ' + (position === move ? '近印' : '原地') + ' 应为 ' + mask.toString(16);
            assert.deepEqual(facts.attackers.map(m => m.id), ids, detail);
            assert.equal(facts.power, actual.totalAttack, detail);
            assert.deepEqual(facts.targets, system.getMonstersInRange(position), detail);
        }
    });
});

it('择派页首关的候敌、走位和出剑建议与初始站位相符', () => {
    const wait = [3, 8, 17, 19, 22, 27, 28, 36, 47];
    const dodge = [1, 9, 10, 14, 15, 18, 21, 23, 26, 48];
    const onSeal = [2, 4, 11, 13, 25, 30, 34, 35, 41, 44];
    for (let id = 1; id <= 48; id++) {
        const board = getCaseBoard(id, 1);
        const { here, there, cost } = firstExchange(id, board);
        const why = id + ' ' + board.subtitle;
        if (id === 12 || id === 43) {
            assert.equal(there.targets.length, 0, why);
            assert.deepEqual(there.attackers.map(m => m.type), ['fox'], why);
        }
        if (wait.includes(id)) assert.equal(here.power, 0, why);
        if (dodge.includes(id)) assert.equal(there.power, 0, why);
        if (onSeal.includes(id)) assert.ok(there.targets.length, why);
        if ([24, 39, 40, 43, 46].includes(id)) assert.ok(here.targets.length, why);
        const side = board.subtitle.match(/([左右上下]+)(?:移|斜|一格|两格|钟印|秤印)/)?.[1];
        if (side) {
            const [near] = board.sigils;
            const { x, y } = board.playerStart;
            const actual = (near.x < x ? '左' : near.x > x ? '右' : '') + (near.y < y ? '上' : near.y > y ? '下' : '');
            assert.equal(side, actual, why);
            if (board.subtitle.includes('两格')) assert.equal(cost, 4, why);
            if (board.subtitle.includes('一格')) assert.equal(cost, 2, why);
        }
        const guard = board.subtitle.match(/护体(\d)/);
        if (guard) assert.equal(here.power + 1, Number(guard[1]), why);
    }
});

it('提示中的剑数、破防点数、合击及护体门槛取自本层实际目标', () => {
    const aliases = { giantScorpion: '毒蝎', flyingHead: '飞头' };
    eachFloor((id, board, { here, there }, why) => {
        const text = board.subtitle;
        const strike = text.match(/降伏(\d)可?(?:两剑)?(斩|除|刺)(?:一名)?(毒蝎|飞头|灯魅|纸人|白狐|石将|山魈|神龙|狐|蝎)/);
        if (strike) {
            const [, amount, verb, target] = strike;
            const fromNear = board.id === 1 ? ![24, 39, 46].includes(id) : /近.印/.test(text.slice(0, strike.index));
            const { targets } = fromNear ? there : here;
            assert.ok(targets.some(m => (aliases[m.type] || m.name).endsWith(target)
                && m.defense * (verb === '刺' ? 1 : m.hp) === Number(amount)), why);
        }
        const power = text.match(/原地合击(\d+)/);
        if (power) assert.equal(Number(power[1]), here.power, why);
        const loss = text.match(/护体7损(\d)/);
        if (loss) assert.equal(Number(loss[1]), Math.floor(here.power / 7), why);
        const guard = text.match(/护体(\d)(?:能|可)挡/);
        if (guard) assert.equal(Number(guard[1]), here.power + 1, why);
        if (/原地(?:收剑)?无伤|原地可等/.test(text)) assert.equal(here.power, 0, why);
        if (/近.印无伤|合击归零/.test(text)) assert.equal(there.power, 0, why);
        if (board.evidence) assert.match(text, /证.*远|远.*证/, why);
        else assert.ok(!text.includes('取证'), why);
    });
});

it('单案内不复读，首关连同按钮前缀可放下，后半卷保留位置与敌阵差异', () => {
    const openings = new Set();
    const front = new Set();
    const seen = new Set();
    let repeated = 0;
    eachFloor((id, board, exchange, why) => {
        const text = board.subtitle;
        if (board.id === 1) {
            seen.clear();
            openings.add(text);
            assert.ok(('首关 · ' + text).length * 26 <= 520 - 60, why);
        }
        assert.ok(text.length > 0 && text.length <= 19, why);
        assert.doesNotMatch(text, /undefined|NaN|\n/, why);
        assert.ok(!seen.has(text), why);
        seen.add(text);
        if (id <= 24) front.add(text);
        else if (front.has(text)) repeated++;
    });
    assert.equal(openings.size, 48);
    assert.ok(repeated <= 36, '后半卷重复前半卷 ' + repeated + '/288');
});

it('斜阳票亭首轮能按提示借袖印，第二轮恰好够到纸人', () => {
    const level = getCaseBoard(22, 2);
    const state = new GameState();
    Object.assign(state, {
        caseId: 22, monsters: level.monsters, grid: level.gridSize,
        walls: level.walls, sigils: level.sigils, exit: level.exitPosition
    });
    Object.assign(state.player, level.playerStart, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: 1, baseRange: 2, baseDefense: 1, hp: 6
    });
    const system = new TurnSystem(state);
    function begin() {
        state.phase = 'energy';
        state.energyDice = ['footwork', 'subjugation', 'goldenBell'].map((assignedTo, i) => ({
            id: 'd' + (i + 1), assignedTo, value: [1, 2, 5][i]
        }));
        assert.ok(system.beginAdventurerPhase());
    }
    begin();
    const [near] = level.sigils;
    const path = system.findPathTo(near.x, near.y);
    assert.ok(system.spendFootwork(path.cost));
    Object.assign(state.player, near);
    assert.ok(system.attackMonster('m1'));
    system.executeEndTurn();
    assert.equal(state.player.hp, 6);
    begin();
    assert.equal(state.turn.range, 3);
    assert.deepEqual(system.getMonstersInRange().map(m => m.name), ['飞头蛮兵', '纸人']);
    state.turn.range = 2;
    assert.deepEqual(system.getMonstersInRange().map(m => m.name), ['飞头蛮兵']);
});
