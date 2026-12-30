// @vitest-environment node
import { expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';

function battle(floor, rolls, traits = [1, 4, 2, 3]) {
    const state = new GameState();
    const level = LevelData[floor - 1];
    Object.assign(state, {
        levelIndex: floor, grid: level.gridSize, walls: level.walls, exit: level.exitPosition,
        monsters: level.monsters.map(m => ({ ...m }))
    });
    const [baseSpeed, baseAttack, baseDefense, baseRange] = traits;
    Object.assign(state.player, level.playerStart, { class: 'maoshanDaoist', baseSpeed, baseAttack, baseDefense, baseRange });
    const rules = state.turnSystem = new TurnSystem(state);
    const dice = rolls.slice();
    rules.rollEnergyDice = () => TurnSystem.prototype.rollEnergyDice.call(rules, false, dice.shift() || [1, 1, 1]);
    const reveal = () => {
        state.rollEndTime = 0;
        rules.update();
        expect(state.phase).toBe('energy');
    };
    const walk = tile => {
        const path = rules.findPathTo(tile.x, tile.y);
        expect(path?.cost).toBe(tile.cost);
        expect(rules.spendFootwork(path.cost)).toBe(true);
        Object.assign(state.player, { x: path.x, y: path.y });
        rules.updateMonsterIntents();
    };
    rules.startTurn();
    reveal();
    return { state, rules, reveal, walk };
}

it('画中仙隔墙连等，符箓也看不见龙时可引龙出墙，明示下轮脱身门槛', () => {
    // 种子 11912505 第十二手。两只神龙尚在石壁另一侧，留符也能向下移步。
    const { state, rules, walk, reveal } = battle(12, [[4, 4, 2], [4, 1, 6]]);
    Object.assign(state.player, { x: 5, y: 3, hp: 1 });
    Object.assign(state.monsters[0], { x: 3, y: 1 });
    state.monsters[1].hp = state.monsters[2].hp = 0;
    Object.assign(state.monsters[3], { x: 2, y: 0 });
    state.turn.waitRounds = 2;
    rules.updateMonsterIntents();
    expect(state.threatPreview).toMatchObject({ stationary: true, predictedDamage: 0 });
    expect(rules.autoAssignDice()).toBe(true);
    expect(rules.suggestedTalisman).toBeFalsy();
    const step = rules.plannedLanding;
    expect(step).toMatchObject({
        x: 5, y: 4, cost: 2, threat: { predictedDamage: 0, stationary: false },
        pursuit: { moving: true, escape: 3, after: 0 }
    });
    expect(rules.autoAssignDice()).toBe(true);
    expect(rules.plannedLanding).toBeNull();
    expect(rules.autoAssignDice()).toBe(true);
    expect(rules.beginAdventurerPhase()).toBe(true);
    walk(step);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(1);
    expect(state.levelSkillUsed).toBe(false);
    reveal();
    expect(rules.autoAssignDice()).toBe(true);
    expect(rules.shownStrike).toMatchObject({ beforeMove: true, hits: 2, afterLoss: 0 });
});

it('鬼门关同损同目标，茅山不必先用符就能留退路，下轮先攻后退', () => {
    const { state, rules, walk, reveal } = battle(11, [[2, 3, 2], [5, 3, 3]]);
    expect(rules.autoAssignDice()).toBe(true);
    const step = rules.plannedLanding;
    expect(step).toMatchObject({ x: 1, y: 4, escapeDie: 3 });
    expect(rules.shownStrike).toMatchObject({ monster: { id: 'm1' }, afterLoss: 1 });
    expect(rules.beginAdventurerPhase()).toBe(true);
    walk(step);
    expect(rules.attackMonster('m1')).toBe(true);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(5);
    reveal();
    expect(rules.autoAssignDice()).toBe(true);
    expect(rules.shownStrike).toMatchObject({ beforeMove: true, afterLoss: 0 });
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(rules.attackMonster('m1')).toBe(true);
    expect(state.selectedTile).toMatchObject({ x: 1, y: 2, withdraw: true });
    walk(state.selectedTile);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(5);
    expect(state.levelSkillUsed).toBe(false);
});

it('乱葬岗连等后仍保留原地符攻，选符可撤，拔剑后才消耗', () => {
    const { state, rules } = battle(4, [[5, 5, 5]], [1, 1, 1, 2]);
    state.turn.waitRounds = 2;
    expect(rules.autoAssignDice()).toBe(true);
    const advice = rules.suggestedTalisman;
    expect(advice).toMatchObject({ slot: 'footwork', tile: { cost: 0 }, hits: 1, afterLoss: 0 });
    expect(rules.talismanChoices().find(c => c.advice)?.id).toBe(advice.id);
    state.ui.selectedDiceId = advice.id;
    expect(rules.useActiveSkill()).toBe(true);
    expect(rules.useActiveSkill()).toBe(true);
    expect(state.levelSkillUsed).toBe(false);
    expect(rules.suggestedTalisman).toBe(advice);
    state.ui.selectedDiceId = advice.id;
    expect(rules.useActiveSkill()).toBe(true);
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(state.levelSkillUsed).toBe(true);
    expect(rules.attackMonster('m1')).toBe(true);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(6);
});

it('手选落点与锁定符骰不随普通进路改变', () => {
    const { state, rules } = battle(11, [[2, 3, 2]]);
    expect(rules.assignDieToSlot('d1', 'footwork')).toBe(true);
    const tile = rules.allocationMoves.find(p => p.x === 0 && p.y === 4);
    expect(tile).toBeTruthy();
    rules.setLandingPreview(tile);
    expect(rules.autoAssignDice()).toBe(true);
    expect(rules.plannedLanding).toMatchObject({ x: 0, y: 4 });
    expect(rules.assignDieToSlot('d2', 'range')).toBe(true);
    for (let i = 0; i < 2; i++) {
        expect(rules.autoAssignDice()).toBe(true);
        expect(state.energyDice[1].assignedTo).toBe('range');
        expect(state.levelSkillUsed).toBe(false);
    }
});
