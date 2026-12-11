import { describe, expect, test } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';

function firstTurn(values, classId = 'swordMaster') {
    const state = new GameState();
    const level = LevelData[0];
    Object.assign(state.player, level.playerStart, {
        class: classId, baseSpeed: 1, baseDefense: 1, baseAttack: 1, baseRange: 2
    });
    state.monsters = level.monsters.map(monster => ({ ...monster }));
    state.walls = level.walls;
    state.energyDice = values.map((value, i) => ({ id: 'd' + (i + 1), value, assignedTo: null }));
    return new TurnSystem(state);
}

const slots = ts => ts.state.energyDice.map(die => die.assignedTo);

describe('一键试配', () => {
    test('首按推荐，再按改变实际槽值，再按还原；行动需另行确认', () => {
        const ts = firstTurn([6, 3, 1]);
        ts.autoAssignDice();
        const recommended = slots(ts);
        const moves = ts.allocationMoves.length;
        expect(recommended).toEqual(['goldenBell', 'subjugation', 'footwork']);
        ts.autoAssignDice();
        expect(slots(ts)).toEqual(['footwork', 'subjugation', 'goldenBell']);
        expect(ts.allocationMoves.length).toBeGreaterThan(moves);
        expect(ts.state.phase).toBe('energy');
        ts.autoAssignDice();
        expect(slots(ts)).toEqual(recommended);
        expect(ts.beginAdventurerPhase()).toBe(true);
        expect(ts.autoAssignDice()).toBe(false);
    });

    test('三骰同点时重复点击不切换', () => {
        const ts = firstTurn([3, 3, 3]);
        ts.autoAssignDice();
        const initial = slots(ts);
        expect(ts.diceComparison.alternate).toBeNull();
        ts.autoAssignDice();
        expect(slots(ts)).toEqual(initial);
    });

    test('手动交换和新一手重置试配', () => {
        const ts = firstTurn([6, 3, 1]);
        ts.autoAssignDice();
        ts.autoAssignDice();
        expect(ts.assignOrSwapDie('d2', 'footwork')).toBe(true);
        expect(ts.diceComparison).toBeNull();
        ts.autoAssignDice();
        expect(slots(ts)).toEqual(['goldenBell', 'subjugation', 'footwork']);
        ts.rollEnergyDice();
        expect(ts.diceComparison).toBeNull();
    });

    test('茅山射程骰在两套配法间固定，确认时才消耗符箓', () => {
        const ts = firstTurn([6, 3, 1], 'maoshanDaoist');
        expect(ts.assignDieToSlot('d2', 'range')).toBe(true);
        ts.autoAssignDice();
        const initial = slots(ts);
        ts.autoAssignDice();
        expect(slots(ts)).not.toEqual(initial);
        expect(slots(ts)[1]).toBe('range');
        expect(ts.state.levelSkillUsed).toBe(false);
        expect(ts.beginAdventurerPhase()).toBe(true);
        expect(ts.state.levelSkillUsed).toBe(true);
    });
});
