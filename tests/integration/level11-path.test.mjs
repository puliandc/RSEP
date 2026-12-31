// @vitest-environment node
import { expect, it } from 'vitest';
import Main from '../../js/main.js';
import { drawActionStrip, drawTurnSummary } from '../../js/render/Tactics.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { ClassData } from '../../js/ClassSystem.js';
import { captureFloor, validateFloor, restoreFloor } from '../../js/FloorCheckpoint.js';
import { captureRewardTurn, restoreRewardTurn } from '../../js/RewardTurn.js';
import { setEnergyDice } from '../utils/test-helpers.mjs';

// 鬼门关三魈起点依次为 (3,4)、(5,3)、(5,4)。原主卷第 16 组第三次尝试，种子 5605382237。
// 依次为 [轻功骰, 降伏骰, 护体骰]、出剑格、目标格、收剑格。空目标只走位或待机。
// 初始属性，前 28 回合损 3 点，下一手用 [6, 1, 6] 出门。该路线只证明可行。
const route = [
    [[5, 1, 3], null, null, [1, 3]],
    [[4, 2, 3], null, null, [2, 1]],
    [[4, 1, 1], null, null, [3, 0]],
    [[5, 6, 4], [3, 1], [5, 3], [1, 1]],
    [[5, 2, 6], null, null, [1, 1]],
    [[2, 5, 5], null, null, [2, 0]],
    [[4, 6, 6], [3, 1], [5, 3], [3, 0]],
    [[5, 6, 1], [3, 1], [5, 3], [1, 1]],
    [[4, 6, 3], [2, 1], [4, 2], [3, 2]],
    [[4, 6, 1], [3, 2], [5, 2], [3, 0]],
    [[5, 6, 6], [3, 1], [5, 3], [1, 1]],
    [[4, 6, 4], [2, 0], [4, 2], [2, 0]],
    [[4, 6, 2], [3, 1], [5, 3], [3, 0]],
    [[2, 4, 6], null, null, [3, 0]],
    [[3, 4, 5], null, null, [3, 0]],
    [[4, 2, 6], null, null, [1, 0]],
    [[5, 6, 3], [2, 0], [4, 2], [0, 0]],
    [[1, 6, 2], [1, 0], [3, 2], [1, 0]],
    [[1, 1, 2], null, null, [1, 0]],
    [[2, 1, 2], null, null, [1, 1]],
    [[6, 6, 3], [2, 4], [3, 4], [2, 4]],
    [[6, 6, 4], [2, 4], [4, 4], [1, 1]],
    [[2, 1, 1], null, null, [2, 0]],
    [[6, 6, 4], [3, 1], [5, 3], [1, 1]],
    [[5, 1, 6], null, null, [2, 0]],
    [[5, 6, 2], [3, 1], [5, 3], [3, 0]],
    [[4, 1, 2], null, null, [1, 0]],
    [[2, 6, 2], [2, 0], [4, 2], [2, 0]]
];

function setup(hero, hp, baseAttack = 1, baseDefense = 1) {
    const game = Object.create(Main.prototype);
    const state = new GameState();
    game.gameState = state;
    game.turnSystem = new TurnSystem(state);
    state.turnSystem = game.turnSystem;
    Object.assign(state.player, { class: hero, hp, baseSpeed: 1, baseAttack, baseDefense, baseRange: 2 });
    game.loadLevel(LevelData[10]);

    function begin(dice) {
        state.phase = 'energy';
        setEnergyDice(state, dice);
        ['footwork', 'subjugation', 'goldenBell'].forEach((slot, i) => {
            game.turnSystem.assignDieToSlot(state.energyDice[i].id, slot);
        });
        expect(game.turnSystem.beginAdventurerPhase()).toBe(true);
    }

    function move([x, y]) {
        if (state.player.x === x && state.player.y === y) return;
        expect(game.tryMoveTo(x, y), `移动到 (${x}, ${y})`).toBe(true);
    }

    return { game, state, begin, move };
}

it.each(Object.keys(ClassData))('鬼门关 · %s 初始属性仅 4 道行，无秘术无广告按自然骰序清场出门', hero => {
    const { game, state, begin, move } = setup(hero, 4);
    for (const [dice, from, target, end] of route) {
        begin(dice);
        if (target) {
            move(from);
            const enemy = state.monsters.find(m => m.hp > 0 && m.x === target[0] && m.y === target[1]);
            expect(game.turnSystem.attackMonster(enemy), `攻击 (${target})`).toBe(true);
        }
        move(end);
        game.turnSystem.executeEndTurn();
        expect(state.player.hp).toBeGreaterThan(0);
    }

    expect(state.stats.monstersSlain).toBe(3);
    expect(state.player.hp).toBe(1);
    begin([6, 1, 6]);
    move([state.exit.x, state.exit.y]);
    expect(state.phase).toBe('between_levels');
});

it('第二手先刺再退，上一格还会损4，上两格借墙免伤', () => {
    const { game, state, begin, move } = setup('swordMaster', 6, 3, 2);
    begin([2, 4, 6]);
    move([1, 4]);
    expect(game.turnSystem.attackMonster('m1')).toBe(true);
    expect(state.threatPreview.totalAttack).toBe(7);
    game.turnSystem.executeEndTurn();
    expect(state.player.hp).toBe(6);
    begin([3, 4, 1]);
    expect(game.turnSystem.attackMonster('m1')).toBe(true);
    move([1, 3]);
    expect(state.threatPreview.predictedDamage).toBe(4);
    move([1, 2]);
    expect(state.threatPreview.totalAttack).toBe(0);
    game.turnSystem.executeEndTurn();
    expect(state.player.hp).toBe(6);
    expect(state.monsters[0].hp).toBe(3);
});

function withdrawal() {
    const { game, state, begin, move } = setup('swordMaster', 6, 3, 2);
    begin([2, 4, 6]);
    move([1, 4]);
    game.handleTileClick(3, 4);
    expect(game.turnSystem.executeEndTurn()).toBe(true);
    state.phase = 'energy';
    setEnergyDice(state, [3, 4, 1]);
    game.turnSystem.autoAssignDice();
    return { game, state, rules: game.turnSystem };
}

function instructions(state) {
    const lines = [];
    const ctx = new Proxy({ fillText: text => lines.push(text) }, {
        get: (target, name) => target[name] ?? (() => {})
    });
    drawActionStrip({ ctx, state }, {
        skillButton: { x: 40, y: 800, w: 150, h: 88 },
        autoAssignBtn: { x: 560, y: 800, w: 150, h: 88 }
    });
    if (state.phase === 'adventurer') drawTurnSummary({ ctx, state }, { x: 40, y: 910, w: 670 });
    return lines.join(' ');
}

it('手配出剑后降伏不足再战时，显示实际可走的免伤退路，点了才走', () => {
    const { game, state, begin, move } = setup('swordMaster', 6, 3, 2);
    begin([2, 4, 6]);
    move([1, 4]);
    game.handleTileClick(3, 4);
    expect(state.selectedTile).toBeNull();
    game.turnSystem.executeEndTurn();
    begin([3, 4, 1]);
    game.handleTileClick(3, 4);
    expect(state.player).toMatchObject({ x: 1, y: 4, hp: 6 });
    expect(state.selectedTile).toMatchObject({ x: 1, y: 2, cost: 4, withdraw: true, threat: { predictedDamage: 0 } });
    expect(instructions(state)).toContain('点金框撤步');
    expect(instructions(state)).not.toContain('降伏还差');
    expect(state.threatPreview.predictedDamage).toBe(4);
    move([1, 2]);
    expect(state.selectedTile).toBeNull();
    expect(state.threatPreview.predictedDamage).toBe(0);
});

it('一键配骰能提示先攻再退，点妖后保留退路，两次点按才完成', () => {
    const { game, state, rules } = withdrawal();
    expect(rules.shownStrike).toMatchObject({ beforeMove: true, monster: { id: 'm1' }, hits: 1, afterLoss: 0 });
    expect(instructions(state)).toContain('先攻山魈1剑');
    game.beginAction();
    expect(state.player).toMatchObject({ x: 1, y: 4 });
    expect(state.selectedTile).toMatchObject({ x: 1, y: 2, cost: 4 });
    expect(instructions(state)).toContain('先点金标山魈1次');
    game.handleTileClick(3, 4);
    expect(state.monsters[0].hp).toBe(3);
    expect(rules.shownStrike).toBeNull();
    expect(state.player).toMatchObject({ x: 1, y: 4 });
    expect(state.turn.footworkRemaining).toBe(4);
    expect(state.threatPreview.predictedDamage).toBe(4);
    expect(state.selectedTile).toMatchObject({ withdraw: true, threat: { predictedDamage: 0 } });
    expect(instructions(state)).toContain('已出剑，点金框撤步后再收剑');
    game.handleTileClick(1, 2);
    expect(state.turn.footworkRemaining).toBe(0);
    expect(state.selectedTile).toBeNull();
    expect(state.threatPreview.predictedDamage).toBe(0);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(6);
});

it('换配、直接移步或提前撤步时，旧先攻提示立即失效', () => {
    const { game, state, rules } = withdrawal();
    rules.autoAssignDice();
    expect(rules.shownStrike?.beforeMove).toBeFalsy();
    rules.autoAssignDice();
    expect(rules.shownStrike?.beforeMove).toBe(true);
    game.handleTileClick(1, 3);
    expect(rules.shownStrike).toBeNull();
    expect(state.player).toMatchObject({ x: 1, y: 3 });
    game.handleTileClick(1, 2);
    expect(state.player).toMatchObject({ x: 1, y: 2 });
    expect(state.turn.footworkRemaining).toBe(0);
    expect(state.monsters[0].hp).toBe(4);
    expect(rules.shownStrike).toBeNull();
    expect(state.selectedTile).toBeNull();
    expect(instructions(state)).not.toContain('金框撤步');
});

it.each(['reroll', 'revive'])('旧鬼门关的 %s 奖励快照保留三魈原位和骰面', kind => {
    const { game, state } = setup('swordMaster', 6, 3, 2);
    const spawn = [[2, 0], [4, 0], [0, 2]];
    for (const [i, m] of state.monsters.entries()) [m.x, m.y] = spawn[i];
    state.checkpoint = captureFloor(state, 11);
    state.checkpoint[kind + 'Used'] = true;
    if (kind === 'revive') state.player.hp = state.reviveHp;
    game.turnSystem.rollEnergyDice(false, [2, 4, 6]);
    state.checkpoint.rewardTurn = captureRewardTurn(state, kind);
    const cold = setup('swordMaster', 6).state;
    restoreFloor(cold, validateFloor(JSON.parse(JSON.stringify(state.checkpoint)), 6));
    expect(restoreRewardTurn(cold)).toBe(true);
    expect(cold.monsters.map(m => [m.x, m.y])).toEqual(spawn);
    expect(captureRewardTurn(cold, kind)).toEqual(state.checkpoint.rewardTurn);
});
