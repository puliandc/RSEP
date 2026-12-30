// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { CASE_COUNT } from '../../js/CaseBook.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { evidenceFloors } from '../../js/levels/RevisitDice.js';
import { drawSigilTip } from '../../js/render/CaseSigils.js';

function battle(caseId, floor, guard = 3) {
    const level = getCaseBoard(caseId, floor);
    const state = new GameState();
    const slots = ['footwork', 'subjugation', 'goldenBell'];
    Object.assign(state, {
        caseId, sigils: level.sigils, walls: level.walls, monsters: level.monsters,
        evidence: level.evidence && { ...level.evidence, taken: false },
        energyDice: [3, 1, guard].map((value, i) => ({ id: 'd' + i, value, assignedTo: slots[i] }))
    });
    Object.assign(state.player, level.playerStart, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: floor === 1 ? 1 : 2, baseDefense: 1, baseRange: 2
    });
    state.turnSystem = new TurnSystem(state);
    state.turnSystem.recomputeAllocations();
    state.turnSystem.updateMonsterIntents();
    return state;
}

function lines(state) {
    const text = [];
    const ctx = {
        save() {}, restore() {}, fillRect() {},
        fillText(line, x, y, width) {
            const size = Number(this.font.match(/(\d+)px/)[1]);
            assert.ok(line.length * size <= width && size >= 25, line);
            assert.doesNotMatch(line, /NaN|undefined/);
            text.push(line);
        }
    };
    drawSigilTip({ state, ctx }, { diceTray: { x: 32, w: 686 } });
    assert.equal(text.length, 2);
    return text;
}

it('第一案首层近舟印靠走位避开灯火，不能把原地合击 3 算成地印收益', () => {
    const state = battle(1, 1, 1);
    const rules = state.turnSystem;
    rules.setLandingPreview(state.sigils[0]);
    expect(state.threatPreview.totalAttack).toBe(3);
    expect(rules.plannedLanding.threat.totalAttack).toBe(0);
    expect(lines(state)[1]).toContain('走位避开合击');
    expect(lines(state)[1]).not.toContain('少损');
});

it.each([
    [1, '（2→3）少损1，仍损1', 1],
    [2, '仍损1，护体差1点免伤', 1],
    [3, '（4→5）合击4，少损1', 0],
    [4, '原本就能免伤', 0]
])('第一案第二层护体骰 %i 点，近印预演和实战收剑一致', (guard, message, loss) => {
    const state = battle(1, 2, guard);
    const rules = state.turnSystem;
    rules.setLandingPreview(state.sigils[0]);
    const landing = rules.plannedLanding;
    expect(landing.threat.totalAttack).toBe(4);
    expect(lines(state)[1]).toContain('落点收剑 → 护体+1' + (message.startsWith('（') ? '' : '，') + message);
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(rules.spendFootwork(landing.cost)).toBe(true);
    Object.assign(state.player, state.sigils[0]);
    rules.updateMonsterIntents();
    expect(lines(state)[1]).toContain('原地收剑');
    expect(lines(state)[1]).toContain(message);
    const hp = state.player.hp;
    expect(rules.executeEndTurn()).toBe(true);
    expect(hp - state.player.hp).toBe(loss);
});

it('同一合击仍致命时不宣传减伤，配骰未完、妖袭或已有回合加成时保留原提示', () => {
    const state = battle(1, 2, 1);
    state.turnSystem.setLandingPreview(state.sigils[0]);
    state.player.hp = 2;
    expect(lines(state)[1]).toContain('保住性命，仍损1');
    state.player.hp = 1;
    expect(lines(state)[1]).toContain('仍损1，会倒下');
    state.energyDice[2].assignedTo = null;
    state.turnSystem.recomputeAllocations();
    state.turnSystem.updateMonsterIntents();
    expect(lines(state)[1]).toBe('落点收剑 → 护体+1');
    state.turnBonus = { speed: 2, attack: 0, range: 0 };
    expect(lines(state)[1]).toContain('本回合轻功+2');
    state.phase = 'monster_move';
    state.sigilAtEnd = { guard: 1, text: '护体+1', next: null };
    expect(lines(state)[1]).toBe('已收剑 · 护体+1');
});

it('取证、补证和入印后已取证的提示保留，非护体效果不套用当轮减伤', () => {
    for (let id = 1; id <= CASE_COUNT; id++) {
        for (const floor of evidenceFloors) {
            const state = battle(id, floor);
            assert.match(lines(state)[0], /可选.*取证/);
            state.revisit = { index: state.evidence.index };
            assert.match(lines(state)[0], /斩最后一妖前/);
            Object.assign(state.player, state.sigils[1]);
            state.evidence.taken = true;
            state.turnSystem.updateMonsterIntents();
            const [tip, status] = lines(state);
            assert.match(tip, /已取证.*印/);
            if (state.threatPreview.defense === state.turn.goldenBellTotal) {
                assert.doesNotMatch(status, /少损|仍损|免伤|避开合击/);
            }
        }
    }
});
