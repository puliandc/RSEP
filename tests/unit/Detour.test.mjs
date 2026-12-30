// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { ClassData } from '../../js/ClassSystem.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { rewardAdvice } from '../../js/RewardAdvice.js';

const rolls = Array.from({ length: 216 }, (_, n) =>
    [1 + n % 6, 1 + Math.floor(n / 6) % 6, 1 + Math.floor(n / 36)]);

function deal(rules, dice) {
    rules.state.phase = 'energy';
    rules.plannedLanding = null;
    rules.rollEnergyDice(false, dice);
    rules.recomputeAllocations();
    rules.updateMonsterIntents();
}

function move(rules, { x, y }) {
    const path = rules.findPathTo(x, y);
    assert.ok(path && rules.spendFootwork(path.cost));
    Object.assign(rules.state.player, { x, y });
    rules.updateMonsterIntents();
}

function suggest(rules, dice) {
    deal(rules, dice);
    assert.ok(rules.autoAssignDice());
    return rules.diceComparison;
}

// 48 案第八层，预算样本第一组。先清掉纸人和灯魅，再走到横墙上方。
function printRoom() {
    const state = new GameState();
    const { gridSize, walls, monsters, sigils, playerStart } = getCaseBoard(48, 8);
    Object.assign(state, { caseId: 48, levelIndex: 8, grid: gridSize, walls, monsters, sigils });
    Object.assign(state.player, playerStart, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: 4, baseDefense: 3, baseRange: 3
    });
    const rules = state.turnSystem = new TurnSystem(state);
    function clear(dice, ids, hits, target) {
        deal(rules, dice);
        ids.forEach((id, index) => {
            assert.ok(rules.assignDieToSlot(id, ['footwork', 'subjugation', 'goldenBell'][index]));
        });
        assert.ok(rules.beginAdventurerPhase());
        for (const enemy of hits) assert.ok(rules.attackMonster(enemy));
        move(rules, target);
        assert.ok(rules.executeEndTurn());
    }
    clear([4, 2, 5], ['d2', 'd3', 'd1'], ['m2', 'm3', 'm3', 'm3'], { x: 3, y: 1 });
    clear([3, 4, 3], ['d2', 'd1', 'd3'], ['m2', 'm2'], { x: 1, y: 2 });
    assert.equal(state.player.hp, 6);
    assert.deepEqual(state.monsters.filter(m => m.hp > 0).map(m => [m.x, m.y]), [[2, 4]]);
    assert.equal(state.threatPreview.stationary, true);
    return rules;
}

function firingCost(rules, origin) {
    if (rules.getMonstersInRange(origin).length) return 0;
    const costs = rules.findReachableTiles(Infinity, origin)
        .filter(tile => rules.getMonstersInRange(tile).length)
        .map(tile => tile.cost);
    return Math.min(...costs);
}

it('月色印房 446 先绕墙，保留原地备选，445 再走到墙后出剑', () => {
    const rules = printRoom();
    const { state } = rules;
    expect(suggest(rules, [4, 4, 6])).toMatchObject({
        primaryIntent: 'approach', primaryLoss: 0, alternateIntent: 'guard', alternateLanding: null,
        primaryLanding: { x: 4, y: 1, cost: 7 }, detour: { before: 12, after: 5 }
    });
    expect(state.player).toMatchObject({ x: 1, y: 2 });
    rules.autoAssignDice();
    expect(rules.plannedLanding).toBeNull();
    rules.autoAssignDice();
    const next = rules.plannedLanding;
    expect(rules.beginAdventurerPhase()).toBe(true);
    move(rules, next);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(6);
    const plan = suggest(rules, [4, 4, 5]);
    expect(plan.detour).toBeUndefined();
    expect(plan.primaryStrike).toMatchObject({ afterLoss: 0 });
    expect(rules.beginAdventurerPhase()).toBe(true);
    move(rules, plan.primaryLanding);
    expect(rules.attackMonster('m1')).toBe(true);
    expect(state.monsters[0].hp).toBe(5);
});

it('四门派 216 种起骰均能安全缩短路程，111 先迈直步也能前进', () => {
    const rules = printRoom();
    const { state } = rules;
    const start = firingCost(rules, state.player);
    const costs = new Map();
    for (const id of Object.keys(ClassData)) {
        state.player.class = id;
        for (const dice of rolls) {
            const plan = suggest(rules, dice);
            const tile = rules.plannedLanding;
            assert.ok(tile && tile.cost <= state.turn.footworkTotal);
            const key = tile.y * state.grid.cols + tile.x;
            if (!costs.has(key)) costs.set(key, firingCost(rules, tile));
            assert.equal(tile.threat.totalAttack, 0);
            assert.equal(tile.threat.stationary, true);
            assert.deepEqual(plan.detour, { before: start, after: costs.get(key) });
            assert.ok(plan.detour.after < start);
            assert.equal(state.stats.skillsUsed, 0);
        }
    }
});

it('绕到北侧后所有骰面都不会被建议退回墙角，已有出剑和借印备选仍能选', () => {
    const rules = printRoom();
    const { player } = rules.state;
    for (const x of [1, 2, 3, 4, 5]) {
        Object.assign(player, { x, y: 1 });
        const before = firingCost(rules, player);
        const costs = new Map();
        for (const dice of rolls) {
            const plan = suggest(rules, dice);
            if (plan.primaryIntent !== 'approach') continue;
            const tile = rules.plannedLanding;
            const key = tile.y * rules.state.grid.cols + tile.x;
            if (!costs.has(key)) costs.set(key, firingCost(rules, tile));
            assert.ok(costs.get(key) < before, `${x},1 到 ${tile.x},${tile.y}`);
        }
    }
    expect(suggest(rules, [6, 6, 6]).primaryStrike).toBeTruthy();
    Object.assign(player, { x: 2, y: 1 });
    expect(suggest(rules, [6, 6, 6]).seal).toBeTruthy();
});

it('多只妖物或妖物即将移动时，不把当前隔墙距离当成下一轮的距离', () => {
    const rules = printRoom();
    const { state } = rules;
    const [guardian, lamp] = state.monsters;
    const dice = [6, 4, 4];
    lamp.hp = 1;
    expect(suggest(rules, dice).primaryStrike?.monster.id).toBe(lamp.id);
    expect(rules.diceComparison.detour).toBeUndefined();
    lamp.hp = 0;
    Object.assign(guardian, { x: 5, y: 4 });
    expect(suggest(rules, dice).detour).toBeUndefined();
    expect(state.threatPreview.stationary).toBe(false);
});

it('保留手选、蓄剑和固定局，绕墙免伤时没有重投高亮', () => {
    const rules = printRoom();
    const { state } = rules;
    const dice = [6, 4, 4];
    deal(rules, dice);
    assert.ok(rules.assignDieToSlot('d1', 'footwork'));
    rules.setLandingPreview({ x: 0, y: 2 });
    assert.ok(rules.autoAssignDice());
    expect(rules.plannedLanding).toMatchObject({ x: 0, y: 2 });
    expect(rules.diceComparison.detour).toBeUndefined();
    state.swordMasterArmed = true;
    expect(suggest(rules, dice).detour).toBeUndefined();
    state.swordMasterArmed = false;
    state.practice = {};
    expect(suggest(rules, dice).detour).toBeUndefined();
    state.practice = null;
    state.rewardVideoAvailable = true;
    state.checkpoint = {};
    deal(rules, dice);
    expect(state.canReroll).toBe(true);
    expect(rewardAdvice(state, 'reroll')).toMatchObject({ highlight: false, hopeless: false });
    expect(rules.plannedLanding).toBeNull();
});
