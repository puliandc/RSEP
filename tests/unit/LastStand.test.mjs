// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { campaignSamples } from '../../scripts/check-case-boards.mjs';

const slots = ['footwork', 'subjugation', 'goldenBell'];

function roll(rules, dice) {
    rules.state.phase = 'energy';
    rules.rollEnergyDice(false, dice);
    rules.recomputeAllocations();
    rules.updateMonsterIntents();
}

// 主卷连续组第 5 组，第十二层第 4 试。第 19 回合，末龙余四血，当前仅剩一道行。
function stand() {
    const level = LevelData[11];
    const state = new GameState();
    Object.assign(state, {
        walls: level.walls, grid: level.gridSize, levelIndex: 12, exit: level.exitPosition,
        monsters: [{ ...level.monsters[0], hp: 0 }, { ...level.monsters[3], x: 2, y: 3, hp: 4 }]
    });
    Object.assign(state.player, {
        class: 'swordMaster', x: 4, y: 4, hp: 1, baseSpeed: 1, baseAttack: 2, baseDefense: 2, baseRange: 2
    });
    state.stats.turnsTaken = 19;
    const rules = new TurnSystem(state);
    roll(rules, [2, 4, 1]);
    return rules;
}

function move(rules, x, y) {
    const p = rules.state.player;
    if (x === p.x && y === p.y) return;
    const path = rules.findPathTo(x, y);
    assert.ok(path && rules.spendFootwork(path.cost));
    Object.assign(p, { x, y });
    rules.updateMonsterIntents();
}

// 此处一剑不足以斩妖，命中也不会减低龙息。独立穷举下手骰面和六种配法。
function countSurvival(rules) {
    const { player, monsters } = rules.state;
    assert.ok(monsters[1].hp * monsters[1].defense > player.baseAttack + 6);
    const power = rules.calculateThreatPreview().totalAttack;
    const tiles = [{ cost: 0, power }, ...rules.findReachableTiles(player.baseSpeed + 6)
        .map(tile => ({ cost: tile.cost, power: rules.calculateThreatPreview(null, tile).totalAttack }))];
    const orders = [[0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1]];
    let count = 0;
    for (let n = 0; n < 216; n++) {
        const dice = [n % 6 + 1, Math.floor(n / 6) % 6 + 1, Math.floor(n / 36) + 1];
        if (orders.some(([move, guard]) => tiles.some(tile =>
            tile.cost <= player.baseSpeed + dice[move] && tile.power < player.baseDefense + dice[guard]))) count++;
    }
    return count;
}

it('同配均免伤时，按龙移位后的下轮生路建议靠墙，保留原配法、备选和真实局面', () => {
    for (const follow of [true, false]) {
        const rules = stand();
        const { state } = rules;
        const before = structuredClone(state.monsters);
        assert.ok(rules.autoAssignDice());
        assert.deepEqual(slots.map(slot => state.energyDice.find(d => d.assignedTo === slot).value), [1, 2, 4]);
        expect(rules.diceComparison).toMatchObject({
            primaryIntent: 'guard', primaryLoss: 0, primaryLanding: { x: 5, y: 4, cost: 2 },
            alternateIntent: 'strike', alternateLoss: 1, saferLanding: { before: 4, after: 1 }
        });
        assert.deepEqual(state.monsters, before);
        assert.equal(state.player.x, 4);
        if (follow) {
            rules.autoAssignDice();
            expect(rules.shownStrike?.monster.id).toBe('m4');
            rules.autoAssignDice();
            expect(rules.plannedLanding).toMatchObject({ x: 5, y: 4 });
        }
        assert.ok(rules.beginAdventurerPhase());
        if (follow) move(rules, 5, 4);
        assert.equal(rules.calculateThreatPreview().predictedDamage, 0);
        assert.ok(rules.executeEndTurn());
        expect(state.monsters[1]).toMatchObject({ x: follow ? 0 : 2, y: 3 });
        assert.equal(countSurvival(rules), follow ? 216 : 189);
    }
});

it('第八层也能同配退一步，护体或走位的门槛从五点降至四点', () => {
    const level = LevelData[7];
    const rules = stand();
    const { state } = rules;
    Object.assign(state, { walls: level.walls, exit: level.exitPosition, levelIndex: 8 });
    Object.assign(state.player, { x: 3, y: 3, baseDefense: 1 });
    state.monsters[1] = { ...level.monsters[0], x: 2, y: 1, hp: 3 };
    roll(rules, [5, 1, 2]);
    assert.ok(rules.autoAssignDice());
    expect(rules.diceComparison.saferLanding).toEqual({ before: 5, after: 4 });
    expect(rules.plannedLanding).toMatchObject({ x: 3, y: 4, cost: 2 });
    assert.ok(rules.beginAdventurerPhase());
    move(rules, 3, 4);
    assert.ok(rules.executeEndTurn());
    assert.equal(state.player.hp, 1);
    assert.equal(countSurvival(rules), 189);
});

it('从第十九手接续原骰序，借墙避开龙息，第二十七手清场', () => {
    const rules = stand();
    const { state } = rules;
    assert.ok(rules.autoAssignDice());
    const tile = rules.plannedLanding;
    assert.ok(tile);
    assert.ok(rules.beginAdventurerPhase());
    move(rules, tile.x, tile.y);
    // 轻降护、收剑坐标，末四手均先出剑再移动。
    for (const [dice, x, y] of [
        [[3, 1, 2], 5, 2], [[1, 1, 6], 5, 2], [[3, 1, 5], 5, 2], [[1, 1, 6], 5, 3],
        [[1, 6, 6], 5, 3], [[1, 5, 5], 5, 3], [[5, 5, 6], 3, 3], [[2, 3, 4], 2, 2]
    ]) {
        assert.ok(rules.executeEndTurn());
        assert.equal(state.player.hp, 1);
        roll(rules, dice);
        for (const [i, slot] of slots.entries()) assert.ok(rules.assignDieToSlot(state.energyDice[i].id, slot));
        assert.ok(rules.beginAdventurerPhase());
        if (state.stats.turnsTaken >= 24) assert.ok(rules.attackMonster('m4'));
        move(rules, x, y);
        assert.equal(rules.calculateThreatPreview().predictedDamage, 0);
    }
    assert.equal(state.stats.turnsTaken, 27);
    assert.equal(state.monsters[1].hp, 0);
    assert.equal(state.stats.skillsUsed, 0);
});

it('手选另一安全格时不改金框，可免伤出剑时仍优先出剑', () => {
    const rules = stand();
    assert.ok(rules.assignDieToSlot('d1', 'footwork'));
    rules.setLandingPreview({ x: 3, y: 4 });
    assert.ok(rules.autoAssignDice());
    expect(rules.plannedLanding).toMatchObject({ x: 3, y: 4 });
    expect(rules.diceComparison.saferLanding).toBeUndefined();

    const strike = stand();
    roll(strike, [1, 4, 5]);
    assert.ok(strike.autoAssignDice());
    expect(strike.shownStrike?.monster.id).toBe('m4');
    expect(strike.diceComparison.saferLanding).toBeUndefined();
});

it('非残血、异闻、定局、蓄剑、另有活妖或下一手可斩时不改试配', () => {
    for (const change of [
        s => { s.player.hp = 2; },
        s => { s.caseId = 1; },
        s => { s.revisit = {}; },
        s => { s.swordMasterArmed = true; },
        s => { s.monsters[0].hp = 1; },
        s => { s.monsters[1].hp = 1; },
        s => { s.player.baseRange = 5; },
        s => { s.walls = []; }
    ]) {
        const rules = stand();
        change(rules.state);
        assert.ok(rules.autoAssignDice());
        expect(rules.diceComparison.saferLanding).toBeUndefined();
    }
});

it('第 20 组双方隔墙打不到，不能为了下手安全而死守原地', () => {
    const rules = stand();
    Object.assign(rules.state.player, { x: 5, y: 3 });
    Object.assign(rules.state.monsters[1], { x: 3, y: 1, hp: 5 });
    roll(rules, [3, 1, 6]);
    assert.equal(rules.calculateThreatPreview().totalAttack, 0);
    assert.ok(rules.autoAssignDice());
    expect(rules.diceComparison.saferLanding).toBeUndefined();
});

it('主卷预算默认保留旧策略，选项独立启用，异闻不套用主卷策略', () => {
    const safer = { saferLanding: true };
    const both = { ...safer, firstShrineAttack: true };
    const original = campaignSamples(LevelData, 0, 16);
    assert.deepEqual(original[4], { stopped: 12 });
    assert.deepEqual(original[6], { stopped: 12 });
    const changed = campaignSamples(LevelData, 0, 20, both);
    assert.deepEqual(changed[4], { stopped: 12 });
    assert.deepEqual(changed[6], { turns: 98 });
    assert.deepEqual(changed[9], { turns: 103 });
    assert.deepEqual(campaignSamples(LevelData, 0, 5, safer)[4], changed[4]);
    assert.deepEqual(campaignSamples(LevelData, 1, 1, both), campaignSamples(LevelData, 1, 1));
}, 15000);
