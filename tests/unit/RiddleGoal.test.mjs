// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { riddleGoal } from '../../js/RiddleGoal.js';
import { TurnSystem } from '../../js/TurnSystem.js';

function puzzle(kind, hp) {
    const actors = hp.map((value, i) => ({
        id: 'm' + (i + 1), x: i, y: 0, hp: value, defense: 2
    }));
    return {
        player: { hp: 1, x: 1, y: 1 }, monsters: actors, grid: { rows: 6, cols: 6 }, walls: [], phase: 'adventurer',
        riddle: { kind, rolls: [[], [], []], lamp: { x: 1, y: 1 } },
        stats: { turnsTaken: 1 }, turn: { range: 2, subjugationRemaining: 4 }
    };
}

describe('守灯的白标引路人', () => {
    it('只留引路人或只斩首妖，不混用两个目标', () => {
        expect(riddleGoal(puzzle('spare', [0, 1, 1])).ready).toBe(false);
        expect(riddleGoal(puzzle('spare', [0, 1, 0])).ready).toBe(true);
        expect(riddleGoal(puzzle('escort', [0, 1, 1])).ready).toBe(true);
        expect(riddleGoal(puzzle('escort', [1, 1, 0])).ready).toBe(false);
        expect(riddleGoal(puzzle('return', [0, 0, 0])).ready).toBe(true);
    });

    it.each(['spare', 'escort'])('误斩立即失败，不能用提前清场跳过 %s', kind => {
        const state = puzzle(kind, [0, 1, 0]);
        const turns = new TurnSystem(state);
        expect(turns.attackMonster('m2')).toBe(true);
        expect(state.phase).toBe('riddle_lost');
        expect(turns.executeEndTurn()).toBe(false);
        expect(riddleGoal(state).ready).toBe(false);
    });

    it('必须在灯格经过反击，死亡不能通关', () => {
        const state = puzzle('escort', [1, 1, 1]);
        const turns = new TurnSystem(state);
        expect(turns.attackMonster('m1')).toBe(true);
        expect(state.phase).toBe('adventurer');
        state.player.y++;
        expect(turns.checkRiddleEnd()).toBe(false);
        state.player.y--;
        state.player.hp = 0;
        expect(turns.checkRiddleEnd()).toBe(true);
        expect(state.phase).toBe('riddle_lost');
    });
});
