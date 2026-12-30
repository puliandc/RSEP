// @vitest-environment node
import { expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { captureFloor, restoreFloor, validateFloor } from '../../js/FloorCheckpoint.js';
import { captureRewardTurn, restoreRewardTurn } from '../../js/RewardTurn.js';

const oldFar = { x: 3, y: 5 };
const newFar = { x: 4, y: 1 };

function battle(stats = {}) {
    const level = getCaseBoard(38, 10);
    const state = new GameState();
    Object.assign(state, {
        caseId: 38, levelIndex: 10, grid: level.gridSize, walls: level.walls,
        exit: level.exitPosition, sigils: level.sigils, rewardVideoAvailable: true,
        monsters: level.monsters.map(m => ({ ...m, maxHp: m.hp }))
    });
    Object.assign(state.player, level.playerStart, {
        class: 'swordMaster', baseSpeed: 2, baseAttack: 5, baseDefense: 4, baseRange: 3, ...stats
    });
    state.checkpoint = captureFloor(state, 10);
    return new TurnSystem(state);
}

function resume(checkpoint) {
    const rules = battle();
    const floor = validateFloor(JSON.parse(JSON.stringify(checkpoint)), 6);
    expect(floor.version).toBe(1);
    restoreFloor(rules.state, floor);
    expect(restoreRewardTurn(rules.state)).toBe(true);
    rules.recomputeAllocations();
    expect(captureRewardTurn(rules.state, floor.rewardTurn.kind)).toEqual(checkpoint.rewardTurn);
    return rules;
}

function begin(rules, dice) {
    rules.state.phase = 'energy';
    if (dice) rules.rollEnergyDice(false, dice);
    for (const [i, slot] of ['footwork', 'subjugation', 'goldenBell'].entries()) {
        expect(rules.assignDieToSlot('d' + (i + 1), slot)).toBe(true);
    }
    expect(rules.beginAdventurerPhase()).toBe(true);
}

function move(rules, point, cost) {
    const path = rules.findPathTo(point.x, point.y);
    expect(path.cost).toBe(cost);
    expect(rules.spendFootwork(cost)).toBe(true);
    Object.assign(rules.state.player, point);
    rules.updateMonsterIntents();
}

it.each([
    { target: '纸人', id: 'm3', count: 3, point: { x: 0, y: 1 }, cost: 3, attack: 8, defense: 9, sigil: '护体+1' },
    { target: '巨蝎', id: 'm4', count: 2, point: newFar, cost: 7, attack: 4, defense: 8, sigil: '下回合轻功+2' }
])('残阳箭垛，同一手骰可斩$target，地印预演与实战一致', route => {
    const rules = battle();
    const { state } = rules;
    begin(rules, [3, 4, 5]);
    move(rules, { x: 1, y: 2 }, 5);
    for (let i = 0; i < 3; i++) expect(rules.attackMonster('m1')).toBe(true);
    expect(state.threatPreview).toMatchObject({ totalAttack: 8, defense: 9, predictedDamage: 0 });
    expect(rules.executeEndTurn()).toBe(true);

    begin(rules, [5, 3, 4]);
    move(rules, route.point, route.cost);
    for (let i = 0; i < route.count; i++) expect(rules.attackMonster(route.id)).toBe(true);
    expect(state.monsters.filter(m => !m.hp).map(m => m.id)).toEqual(['m1', route.id]);
    expect(state.threatPreview).toMatchObject({
        totalAttack: route.attack, defense: route.defense, predictedDamage: 0, sigil: route.sigil
    });
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(6);
    if (route.id === 'm3') {
        expect(state.turnBonus).toBeNull();
        return;
    }
    expect(state.turnBonus.speed).toBe(2);
    state.phase = 'energy';
    expect(rules.applyVideoReward('reroll')).toBe(true);
    state.checkpoint.rewardTurn = captureRewardTurn(state, 'reroll');
    const cold = resume(state.checkpoint);
    expect(cold.state.sigils[1]).toEqual(newFar);
    expect(cold.state.turn.footworkTotal).toBe(4);
});

it('旧版重投回合仍能靠原远印留一点道行，随后复活再读档也不移印', () => {
    const { state } = battle({ hp: 2, baseSpeed: 7, baseAttack: 1, baseDefense: 1, baseRange: 2 });
    state.checkpoint.rerollUsed = true;
    state.checkpoint.rewardTurn = {
        kind: 'reroll', caseId: 38, levelIndex: 10, x: 0, y: 0, hp: 2,
        enemies: state.monsters.map(({ id, type, x, y, hp }) => ({ id, type, x, y, hp })),
        dice: [6, 1, 5], gold: false, turnBonus: null, levelSkillUsed: false, swordMasterArmed: false,
        rerollUsed: false, skillUsed: false, taken: false, stats: { ...state.stats }
    };
    const rules = resume(state.checkpoint);
    const cold = rules.state;
    expect(cold.sigils[1]).toEqual(oldFar);
    begin(rules);
    move(rules, oldFar, 13);
    expect(cold.threatPreview).toMatchObject({ totalAttack: 13, defense: 7, predictedDamage: 1 });
    expect(rules.executeEndTurn()).toBe(true);
    expect(cold.player.hp).toBe(1);

    delete cold.checkpoint.rewardTurn;
    begin(rules, [1, 1, 1]);
    expect(rules.executeEndTurn()).toBe(true);
    expect(cold.phase).toBe('game_over');
    expect(rules.applyVideoReward('revive')).toBe(true);
    cold.checkpoint.rewardTurn = captureRewardTurn(cold, 'revive');
    const next = resume(cold.checkpoint).state;
    expect(next.sigils[1]).toEqual(oldFar);
    expect(next.checkpoint).toMatchObject({ reviveUsed: true, rerollUsed: true });
    expect(getCaseBoard(38, 10).sigils[1]).toEqual(newFar);
});
