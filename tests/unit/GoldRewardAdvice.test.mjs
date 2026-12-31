// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { rewardAdvice } from '../../js/RewardAdvice.js';

const slots = ['footwork', 'subjugation', 'goldenBell'];
afterEach(() => vi.restoreAllMocks());

function move(rules, x, y) {
    const tile = rules.findPathTo(x, y);
    expect(rules.spendFootwork(tile.cost)).toBe(true);
    Object.assign(rules.state.player, { x, y });
    rules.updateMonsterIntents();
}

function begin(rules, order) {
    order.forEach((key, i) => expect(rules.assignDieToSlot('d' + (i + 1), key)).toBe(true));
    expect(rules.beginAdventurerPhase()).toBe(true);
}

// 第六层首轮走攻，按实际收剑余点留金骰。三只飞头合击后，次轮剩一道行。
function cornered({ hp = 6, defense = 1, dice = [4, 2, 2], y = 4, target = 'm3', hits = 1 } = {}) {
    const state = new GameState();
    const level = LevelData[5];
    Object.assign(state, {
        levelIndex: 6, walls: level.walls, monsters: level.monsters.map(m => ({ ...m })),
        checkpoint: { hp, levelIndex: 6, rerollUsed: false }, rewardVideoAvailable: true
    });
    Object.assign(state.player, level.playerStart, {
        class: 'swordMaster', hp, baseSpeed: 1, baseAttack: 1, baseDefense: defense, baseRange: 2
    });
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const rules = state.turnSystem = new TurnSystem(state);
    rules.startTurn();
    rules.rollEnergyDice(false, dice);
    state.rollEndTime = 0;
    rules.update();
    begin(rules, slots);
    move(rules, 3, y);
    for (let i = 0; i < hits; i++) expect(rules.attackMonster(target)).toBe(true);
    expect(rules.useActiveSkill()).toBe(true);
    expect(rules.executeEndTurn()).toBe(true);
    state.rollEndTime = 0;
    rules.update();
    expect(state.player.hp).toBe(1);
    expect(state.canReroll).toBe(true);
    expect(state.energyDice[0].isSaved).toBe(true);
    random.mockReturnValue(0.99); // 只有重投的普通骰能变为 6
    return state;
}

it('两枚普通骰满点也不能同时斩妖、撤步和挡住合击，不让玩家为此观看', () => {
    const state = cornered();
    const dice = state.energyDice;
    const preview = state.threatPreview;
    const advice = rewardAdvice(state, 'reroll');
    expect(advice).toMatchObject({ hopeless: true, highlight: false });
    expect(advice.line2).toContain('普通骰全6');
    expect(advice.detail).toMatch(/保留3点金骰.*重投也无法避开致命合击/);
    expect(state.energyDice).toBe(dice);
    expect(dice.map(die => die.value)).toEqual([3, 1, 1]);
    expect(state.threatPreview).toBe(preview);
    expect(state.canReroll).toBe(true);
});

it.each([
    ['footwork', { hp: 4, dice: [4, 2, 3] }],
    ['subjugation', { dice: [4, 5, 2], hits: 2 }],
    ['goldenBell', { hp: 4, defense: 2, dice: [6, 2, 2], y: 3, target: 'm2' }]
])('金骰放在 %s 能活时保留重投，按正式规则连斩后撤并承受妖袭', (slot, setup) => {
    const state = cornered(setup);
    const rules = state.turnSystem;
    const gold = state.energyDice[0].value;
    expect(rewardAdvice(state, 'reroll').hopeless).toBe(false);
    expect(rules.applyVideoReward('reroll')).toBe(true);
    expect(state.energyDice.map(die => die.value)).toEqual([gold, 6, 6]);
    state.rollEndTime = 0;
    rules.update();
    begin(rules, [slot, ...slots.filter(key => key !== slot)]);
    const enemy = state.monsters.find(m => m.id === (setup.target || 'm3'));
    while (enemy.hp) expect(rules.attackMonster(enemy.id)).toBe(true);
    move(rules, 5, 5);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(1);
});
