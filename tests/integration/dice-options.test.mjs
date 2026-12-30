// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { setupLevel, setEnergyDice } from '../utils/test-helpers.mjs';

function beforeThirdRoll(values) {
    const state = new GameState();
    setupLevel(state, 1);
    Object.assign(state.player, { x: 0, y: 3, class: 'swordMaster', baseSpeed: 1, baseRange: 2, baseDefense: 1, baseAttack: 1 });
    Object.assign(state.monsters[0], { hp: 1, x: 2, y: 0 });
    Object.assign(state.monsters[1], { hp: 2, x: 3, y: 5 });
    setEnergyDice(state, values);
    return new TurnSystem(state);
}

describe('一键配骰的进攻选项', () => {
    it('先展示能减伤的斩蝎方案，再切换守势，演示落点不自动走位', () => {
        const rules = beforeThirdRoll([3, 2, 1]);
        const { state } = rules;
        rules.autoAssignDice();
        expect(rules.diceComparison.primaryStrike).toMatchObject({ hits: 1, loss: 2, afterLoss: 1 });
        expect(rules.diceComparison.alternateIntent).toBe('guard');
        expect(state.turn).toMatchObject({ goldenBellTotal: 3, subjugationTotal: 4, footworkTotal: 2 });
        expect(rules.plannedLanding).toMatchObject({ x: 0, y: 2 });
        expect(state.player).toMatchObject({ x: 0, y: 3 });
        rules.autoAssignDice();
        expect(state.turn).toMatchObject({ goldenBellTotal: 4, subjugationTotal: 3 });
        expect(rules.plannedLanding).toBeNull();
        rules.autoAssignDice();
        expect(rules.beginAdventurerPhase()).toBe(true);
        const path = rules.findPathTo(0, 2);
        expect(rules.spendFootwork(path.cost)).toBe(true);
        Object.assign(state.player, { x: path.x, y: path.y });
        expect(rules.attackMonster('m1')).toBe(true);
        expect(state.threatPreview).toMatchObject({ totalAttack: 4, defense: 3, predictedDamage: 1 });
    });

    it('覆盖 216 种骰面，有斩残血蝎的配法时至少一套能在移动后完成', () => {
        let missed = 0;
        let possible = 0;
        for (let i = 0; i < 216; i++) {
            const values = [i % 6, Math.floor(i / 6) % 6, Math.floor(i / 36)].map(v => v + 1);
            if (Math.max(...values) < 3) continue;
            possible++;
            const rules = beforeThirdRoll(values);
            rules.autoAssignDice();
            if (rules.state.turn.subjugationTotal < 4) rules.autoAssignDice();
            if (rules.state.turn.subjugationTotal < 4 || !rules.allocationMoves.some(t => t.x === 0 && t.y === 2)) missed++;
        }
        expect(possible).toBe(208);
        expect(missed).toBe(0);
    });
});
