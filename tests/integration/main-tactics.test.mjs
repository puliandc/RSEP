// @vitest-environment node
import { expect, it } from 'vitest';
import { ClassData } from '../../js/ClassSystem.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { setupLevel, setEnergyDice } from '../utils/test-helpers.mjs';

// 以从未强化的御剑师入层，固定首骰，不开秘术。
function opening(floor, dice) {
    const state = setupLevel(new GameState(), floor);
    state.levelIndex = floor;
    state.exit = LevelData[floor - 1].exitPosition;
    state.phase = 'energy';
    const { speed, attack, defense, range } = ClassData.swordMaster.stats;
    Object.assign(state.player, {
        class: 'swordMaster', baseSpeed: speed, baseAttack: attack, baseDefense: defense, baseRange: range
    });
    setEnergyDice(state, dice);
    const rules = new TurnSystem(state);
    for (const [i, slot] of ['footwork', 'subjugation', 'goldenBell'].entries()) {
        expect(rules.assignDieToSlot(state.energyDice[i].id, slot)).toBe(true);
    }
    return { state, rules };
}

function move(rules, x, y, cost) {
    const path = rules.findPathTo(x, y);
    expect(path?.cost).toBe(cost);
    expect(rules.spendFootwork(path.cost)).toBe(true);
    Object.assign(rules.state.player, { x, y });
    rules.updateMonsterIntents();
}

it('罗刹寨轻六降六护一，探出横墙斩山魈，留两点轻功退回墙后', () => {
    const { state, rules } = opening(7, [6, 6, 1]);
    rules.setLandingPreview({ x: 2, y: 4 });
    expect(rules.plannedLanding.threat.totalAttack).toBe(0);
    rules.setLandingPreview({ x: 1, y: 3 });
    expect(rules.plannedLanding.threat).toMatchObject({ totalAttack: 7, predictedDamage: 3 });

    expect(rules.beginAdventurerPhase()).toBe(true);
    move(rules, 1, 3, 5);
    expect(rules.attackMonster('m1')).toBe(true);
    expect(state.monsters[0].hp).toBe(4);
    expect(state.turn).toMatchObject({ footworkRemaining: 2, subjugationRemaining: 0 });
    move(rules, 1, 4, 2);
    expect(state.threatPreview).toMatchObject({ totalAttack: 0, predictedDamage: 0 });
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(6);
    expect(state.monsters.map(m => [m.x, m.y])).toEqual([[3, 2], [3, 1]]);
});

it('画中仙轻三降四护五，沿右墙上行两格，把四龙合击拆为一龙', () => {
    const { state, rules } = opening(12, [3, 4, 5]);
    expect(state.threatPreview).toMatchObject({ totalAttack: 20, predictedDamage: 3 });
    rules.setLandingPreview({ x: 5, y: 4 });
    expect(rules.plannedLanding.threat.totalAttack).toBe(10);
    rules.setLandingPreview({ x: 5, y: 3 });
    const { threat } = rules.plannedLanding;
    expect(threat).toMatchObject({ totalAttack: 5, predictedDamage: 0, attackers: [{ id: 'm3' }] });

    expect(rules.beginAdventurerPhase()).toBe(true);
    move(rules, 5, 3, 4);
    expect(rules.attackMonster('m3')).toBe(true);
    expect(state.monsters[2].hp).toBe(4);
    expect(state.threatPreview).toEqual(threat);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(6);
});

it('画中仙未强化且首骰全一，仍能向上避开两条龙，留一点道行', () => {
    const { state, rules } = opening(12, [1, 1, 1]);
    expect(state.threatPreview.predictedDamage).toBeGreaterThanOrEqual(state.player.hp);
    rules.setLandingPreview({ x: 5, y: 4 });
    expect(rules.plannedLanding.threat.predictedDamage).toBe(5);
    expect(rules.beginAdventurerPhase()).toBe(true);
    move(rules, 5, 4, 2);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(1);
});
