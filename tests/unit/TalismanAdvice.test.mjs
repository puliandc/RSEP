// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { talismanAdvice } from '../../js/TalismanAdvice.js';

function opening(index = 3, dice = [5, 5, 2], player = {}, setup) {
    const state = new GameState();
    const { gridSize, playerStart, walls, monsters } = LevelData[index - 1];
    Object.assign(state, { levelIndex: index, grid: gridSize, walls, monsters: monsters.map(m => ({ ...m })) });
    Object.assign(state.player, playerStart, {
        class: 'maoshanDaoist', baseSpeed: 1, baseAttack: 2, baseDefense: 2, baseRange: 2, ...player
    });
    setup?.(state);
    const rules = new TurnSystem(state);
    rules.rollEnergyDice(false, dice);
    rules.autoAssignDice();
    return rules;
}

// 建议不参与执行。正常选符、拔剑、走格和收剑，独立核对路径和伤害。
function replay(rules, plan) {
    const { state } = rules;
    const { tile, monster } = plan;
    const die = state.energyDice.find(d => d.id === plan.id);
    assert.equal(die.value, plan.value);
    assert.equal(die.assignedTo, plan.slot);
    state.ui.selectedDiceId = die.id;
    assert.ok(rules.useActiveSkill());
    assert.equal(state.levelSkillUsed, false);
    assert.equal(state.threatPreview.predictedDamage, plan.startLoss);
    assert.equal(rules.shownStrike.loss, 0);
    assert.equal(Math.min(state.maxUsefulRange, state.turn.range), plan.reach);
    assert.equal(state.turn.goldenBellTotal, plan.guard);
    assert.ok(rules.beginAdventurerPhase());
    assert.equal(state.stats.skillsUsed, 1);
    if (tile.cost) {
        const path = rules.findPathTo(tile.x, tile.y);
        assert.equal(path.cost, tile.cost);
        assert.ok(rules.spendFootwork(path.cost));
        Object.assign(state.player, { x: tile.x, y: tile.y });
        rules.updateMonsterIntents();
    }
    assert.equal(state.player.x, tile.x);
    assert.equal(state.player.y, tile.y);
    assert.equal(state.threatPreview.predictedDamage, 0);
    const target = rules.getMonstersInRange().find(m => m.id === monster.id);
    assert.equal(target.name, monster.name);
    assert.equal(target.x, monster.x);
    assert.equal(target.y, monster.y);
    const enemyHp = target.hp;
    for (let i = 0; i < plan.hits; i++) assert.ok(rules.attackMonster(monster.id));
    assert.equal(enemyHp - target.hp, plan.hits);
    assert.equal(state.threatPreview.predictedDamage, plan.afterLoss);
    const hp = state.player.hp;
    assert.ok(rules.executeEndTurn());
    assert.equal(state.player.hp, hp);
}

it('山魈岭 552，提示只挪护体 2 向右一步。保留另一颗 5、试配、金框和秘术次数', () => {
    const rules = opening();
    const { state, diceComparison } = rules;
    expect(diceComparison).toMatchObject({ primaryIntent: 'guard', alternateIntent: 'guard' });
    const before = JSON.stringify(state);
    const plan = talismanAdvice(rules);
    expect(plan).toMatchObject({
        id: 'd3', slot: 'goldenBell', value: 2, guard: 2, reach: 4,
        tile: { x: 1, y: 5, cost: 2 }, monster: { id: 'm1', name: '山魈', x: 5, y: 1 },
        hits: 1, startLoss: 0, afterLoss: 0
    });
    expect(JSON.stringify(state)).toBe(before);
    expect(rules.diceComparison).toBe(diceComparison);
    expect(rules.plannedLanding).toBeNull();
    expect(rules.classSystem.rangeOrigin).toBeFalsy();
    replay(rules, plan);
});

it('山魈岭 216 种开局逐一回放。551 换护体会挨打，换轻功则走不到', () => {
    let offered = 0;
    for (let i = 0; i < 216; i++) {
        const rules = opening(3, [i % 6 + 1, Math.floor(i / 6) % 6 + 1, Math.floor(i / 36) + 1]);
        const plan = talismanAdvice(rules);
        if (!plan) continue;
        replay(rules, plan);
        offered++;
    }
    expect(offered).toBe(44);
    expect(talismanAdvice(opening(3, [5, 5, 1]))).toBeNull();
});

it('原地可攻不虚报移动，挪轻功后仍按实际射程上限展示', () => {
    const rules = opening(4, [4, 4, 4]);
    const plan = talismanAdvice(rules);
    expect(plan).toMatchObject({ tile: { x: 5, y: 5, cost: 0 }, slot: 'footwork', reach: 5, hits: 1 });
    replay(rules, plan);
});

it('第五层同面三骰沿原金框连斩，原地损 1 与走到金框免伤必须分开', () => {
    const rules = opening(5, [6, 6, 6], { baseSpeed: 2, baseDefense: 3 });
    const landing = rules.plannedLanding;
    const plan = talismanAdvice(rules);
    expect(plan).toMatchObject({
        slot: 'footwork', tile: { x: 0, y: 4, cost: 2 }, startLoss: 1, afterLoss: 0, hits: 2
    });
    expect(rules.plannedLanding).toBe(landing);
    replay(rules, plan);
});

it('斩杀会让后方妖物占据空位，打前免伤而打后受损时不推荐', () => {
    const rules = opening(1, [1, 1, 1], { baseDefense: 1 }, ({ monsters }) => {
        Object.assign(monsters[0], { x: 3, y: 5, hp: 1, speed: 1, range: 1, defense: 3 });
        Object.assign(monsters[1], { x: 4, y: 5, speed: 2, range: 3, defense: 7, attack: 3 });
    });
    expect(rules.diceComparison.primaryIntent).toBe('guard');
    expect(talismanAdvice(rules)).toBeNull();
    const { state } = rules;
    state.ui.selectedDiceId = state.energyDice.find(d => d.assignedTo === 'footwork').id;
    expect(rules.useActiveSkill()).toBe(true);
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(state.threatPreview.predictedDamage).toBe(0);
    expect(rules.attackMonster('m1')).toBe(true);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(5);
});

it('未试配、手选落点、已可进攻、已配入射程、用过技能和特殊战均不覆盖', () => {
    const rules = opening();
    rules.setLandingPreview({ x: 1, y: 5 });
    expect(talismanAdvice(rules)).toBeNull();
    rules.recomputeAllocations();
    expect(talismanAdvice(rules)).toBeNull();
    expect(rules.assignDieToSlot('d3', 'range')).toBe(true);
    rules.autoAssignDice();
    expect(talismanAdvice(rules)).toBeNull();
    expect(rules.state.energyDice[2].assignedTo).toBe('range');
    const attack = opening(2, [6, 5, 4]);
    expect(attack.shownStrike).toBeTruthy();
    expect(talismanAdvice(attack)).toBeNull();
    for (const change of [
        { caseId: 1 }, { riddle: {} }, { practice: {} }, { revisit: {} }, { swordMasterArmed: true },
        { levelSkillUsed: true }, { phase: 'adventurer' }
    ]) {
        const trial = opening();
        Object.assign(trial.state, change);
        expect(talismanAdvice(trial)).toBeNull();
    }
    for (const player of [{ class: 'swordMaster' }, { baseRange: 5 }, { isMoving: true }]) {
        expect(talismanAdvice(opening(3, [5, 5, 2], player))).toBeNull();
    }
});
