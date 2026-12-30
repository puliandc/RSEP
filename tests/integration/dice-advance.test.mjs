// @vitest-environment node
import { expect, it } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { captureFloor, validateFloor, restoreFloor } from '../../js/FloorCheckpoint.js';
import { captureRewardTurn, restoreRewardTurn } from '../../js/RewardTurn.js';
import { setEnergyDice } from '../utils/test-helpers.mjs';

function hill(player = {}) {
    const game = Object.create(Main.prototype);
    const state = game.gameState = new GameState();
    const rules = state.turnSystem = game.turnSystem = new TurnSystem(state);
    Object.assign(state.player, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: 2, baseDefense: 1, baseRange: 2, ...player
    });
    game.loadLevel(LevelData[2]);
    function suggest(dice) {
        state.phase = 'energy';
        setEnergyDice(state, dice);
        expect(rules.autoAssignDice()).toBe(true);
        return rules.diceComparison;
    }
    return { game, state, rules, suggest, foe: state.monsters[0] };
}

it('山魈岭第二手，先花5进、斩一剑、再花2退。三次点按各自生效', () => {
    const { game, state, rules, suggest, foe } = hill();
    expect(foe).toMatchObject({ hp: 3, maxHp: 5, defense: 7 });
    expect(LevelData[6].monsters[0].hp).toBe(5);
    suggest([1, 1, 1]);
    game.beginAction();
    expect(rules.executeEndTurn()).toBe(true);
    expect(foe).toMatchObject({ x: 4, y: 2 });
    const { primaryStrike } = suggest([6, 5, 4]);
    expect(primaryStrike).toMatchObject({
        tile: { x: 2, y: 4, cost: 5 }, retreat: { x: 1, y: 4, cost: 2 }, loss: 1, afterLoss: 0
    });
    game.beginAction();
    expect(state.player).toMatchObject({ x: 0, y: 5 });
    expect(state.selectedTile).toMatchObject({ x: 2, y: 4, threat: { predictedDamage: 1 } });
    game.handleTileClick(2, 4);
    expect(state.turn.footworkRemaining).toBe(2);
    expect(foe.hp).toBe(3);
    game.handleTileClick(4, 2);
    expect(foe.hp).toBe(2);
    expect(state.threatPreview.predictedDamage).toBe(1);
    expect(state.selectedTile).toMatchObject({ withdraw: true, x: 1, y: 4, threat: { predictedDamage: 0 } });
    game.handleTileClick(1, 4);
    expect(state.turn.footworkRemaining).toBe(0);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(6);
    expect(foe).toMatchObject({ x: 3, y: 2 });
    const next = suggest([6, 5, 4]);
    expect(next.primaryStrike).toMatchObject({ trade: true, afterLoss: 1 });
    expect(next.alternateLoss).toBe(0);
    game.beginAction();
    game.handleTileClick(3, 4);
    game.handleTileClick(3, 2);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(5);
    expect(suggest([5, 4, 3]).primaryStrike).toMatchObject({ tier: 2, afterLoss: 0 });
    game.beginAction();
    game.handleTileClick(3, 2);
    expect(foe.hp).toBe(0);
    expect(state.threatPreview.predictedDamage).toBe(0);
});

it('改走其他格即撤销整段提示，后续移动不再假定仍有原先的余步', () => {
    const { game, state, rules, suggest, foe } = hill();
    Object.assign(foe, { x: 4, y: 2 });
    expect(suggest([6, 5, 4]).primaryStrike.retreat).toBeTruthy();
    game.beginAction();
    game.handleTileClick(1, 5);
    expect(state.turn.footworkRemaining).toBe(5);
    expect(rules.shownStrike).toBeNull();
    expect(state.selectedTile).toBeNull();
});

it.each([1, 2])('原地僵持，道行 %i 时只推荐能活下来的交换，避开追击格', hp => {
    const { state, rules, suggest, foe } = hill({ hp, baseAttack: 1, baseRange: 3 });
    Object.assign(state.player, { x: 1, y: 4 });
    Object.assign(foe, { x: 3, y: 2 });
    const plan = suggest([6, 3, 4]);
    expect(rules.calculateThreatPreview(null, { x: 2, y: 5 }).stationary).toBe(false);
    if (hp === 1) {
        expect(plan.primaryIntent).toBe('guard');
        expect(plan.primaryLoss).toBe(0);
        return;
    }
    expect(plan.primaryStrike).toMatchObject({ trade: true, afterLoss: 1, tile: { x: 3, y: 4 } });
    rules.autoAssignDice();
    expect(rules.plannedLanding).toBeNull();
    expect(rules.shownStrike).toBeNull();
    expect(state.threatPreview.predictedDamage).toBe(0);
});

it('双方都不动时先走到免伤掩体，玩家手选的安全格仍优先', () => {
    const { state, rules, suggest, foe } = hill();
    Object.assign(foe, { x: 3, y: 2 });
    expect(suggest([6, 2, 3])).toMatchObject({
        primaryIntent: 'approach', primaryLanding: { x: 1, y: 4 }, primaryLoss: 0
    });
    rules.autoAssignDice();
    expect(rules.plannedLanding).toBeNull();
    rules.setLandingPreview({ x: 1, y: 4 });
    const manual = rules.plannedLanding;
    expect(manual?.threat.predictedDamage).toBe(0);
    rules.diceComparison = null;
    rules.autoAssignDice();
    expect(rules.plannedLanding).toMatchObject(manual);
    expect(rules.diceComparison.primaryIntent).toBe('guard');
    expect(state.player).toMatchObject({ x: 0, y: 5 });
});

it('钟印同一组骰可切换原地与借印，站住不攻才在下回合得到两点降伏', () => {
    const { state, game, rules, suggest } = hill({ baseAttack: 1 });
    const { walls, sigils, monsters, playerStart } = getCaseBoard(9, 1);
    Object.assign(state, { caseId: 9, levelIndex: 1, walls, sigils, monsters });
    Object.assign(state.player, playerStart);
    const plan = suggest([3, 3, 3]);
    expect(plan).toMatchObject({ primaryLanding: null, alternateIntent: 'seal', seal: '下回合降伏+2' });
    const order = state.energyDice.map(d => d.assignedTo);
    rules.autoAssignDice();
    expect(state.energyDice.map(d => d.assignedTo)).toEqual(order);
    expect(rules.plannedLanding).toMatchObject({ x: 0, y: 4, threat: { predictedDamage: 0 } });
    game.beginAction();
    game.handleTileClick(0, 4);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.turnBonus?.attack).toBe(2);
    expect(state.player.hp).toBe(6);
});

it('旧档已领的五血山魈和重投骰面完整恢复，新开层仍是负伤山魈', () => {
    const { state, rules, foe } = hill();
    foe.hp = 5;
    state.checkpoint = captureFloor(state, 3);
    state.checkpoint.rerollUsed = true;
    rules.rollEnergyDice(false, [2, 4, 6]);
    state.checkpoint.rewardTurn = captureRewardTurn(state, 'reroll');
    const cold = hill().state;
    expect(cold.monsters[0].hp).toBe(3);
    restoreFloor(cold, validateFloor(JSON.parse(JSON.stringify(state.checkpoint)), 6));
    expect(restoreRewardTurn(cold)).toBe(true);
    expect(cold.monsters[0].hp).toBe(5);
    expect(cold.energyDice.map(d => d.value)).toEqual([2, 4, 6]);
});
