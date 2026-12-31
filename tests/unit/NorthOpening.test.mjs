// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { openingActionHint, openingHint } from '../../js/render/OpeningHint.js';
import { setEnergyDice, setupLevel } from '../utils/test-helpers.mjs';

function hand(values = [3, 1, 4], upgrade = 'baseDefense') {
    const state = setupLevel(new GameState(), 2);
    state.levelIndex = 2;
    state.checkpoint = { stats: { turnsTaken: 7 } };
    state.stats.turnsTaken = 8;
    Object.assign(state.player, { class: 'swordMaster', hp: 1, baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2 });
    if (upgrade) state.player[upgrade]++;
    const rules = state.turnSystem = new TurnSystem(state);
    setEnergyDice(state, values);
    ['footwork', 'subjugation', 'goldenBell'].forEach((slot, i) => rules.assignDieToSlot(state.energyDice[i].id, slot));
    return state;
}

function lock(state) {
    const landing = state.turnSystem.plannedLanding;
    if (!state.turnSystem.beginAdventurerPhase()) throw Error('配骰未锁定');
    state.selectedTile = landing;
    return state;
}

it('仅剩一道行，配齐后直接提示移动，也能分辨两条等耗直路', () => {
    const state = hand();
    expect(openingHint(state)[0]).toContain('移动');
    expect(openingActionHint(state)).toBeNull();
    lock(state);
    expect(openingActionHint(state)).toEqual(['点正上方第2格，耗4轻功', '上移后合击10→5，免伤']);
    const rules = state.turnSystem;
    const west = rules.findPathTo(3, 5);
    const north = rules.findPathTo(5, 3);
    expect(west.cost).toBe(north.cost);
    expect(rules.calculateThreatPreview(null, west).predictedDamage).toBe(1);
    expect(rules.spendFootwork(north.cost)).toBe(true);
    Object.assign(state.player, { x: north.x, y: north.y });
    rules.updateMonsterIntents();
    expect(openingActionHint(state)).toBeNull();
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(1);
});

it.each(['baseSpeed', 'baseAttack', 'baseDefense', 'baseRange', null])(
    '强化 %s 后逐一核对 216 种手配，只提示走得通且确实免伤的路线', upgrade => {
        for (let index = 0; index < 216; index++) {
            const values = [1, 6, 36].map(unit => Math.floor(index / unit) % 6 + 1);
            const state = lock(hand(values, upgrade));
            const rules = state.turnSystem;
            const tile = rules.findPathTo(5, 3);
            const safe = tile && !rules.calculateThreatPreview(null, tile).predictedDamage;
            const hint = openingActionHint(state);
            expect(Boolean(hint)).toBe(Boolean(safe));
            if (hint) {
                expect(hint[0]).toContain(`耗${tile.cost}轻功`);
                expect(hint.every(line => line.length <= 13)).toBe(true);
            }
        }
    }
);

it('保留玩家的其他预演、试配和秘术，不改动落点', () => {
    const planned = hand();
    planned.turnSystem.setLandingPreview({ x: 4, y: 5 });
    expect(openingActionHint(lock(planned))).toBeNull();
    expect(planned.selectedTile).toMatchObject({ x: 4, y: 5 });
    const suggested = hand();
    expect(suggested.turnSystem.autoAssignDice()).toBe(true);
    lock(suggested);
    expect(suggested.selectedTile).toMatchObject({ x: 5, y: 3 });
    expect(openingActionHint(suggested)).toBeNull();
    const talisman = hand();
    talisman.player.class = 'maoshanDaoist';
    expect(talisman.turnSystem.assignOrSwapDie('d2', 'range')).toBe(true);
    expect(openingActionHint(lock(talisman))).toBeNull();
});

it('只在主卷第二层原阵行动前显示，逐帧不重算走位或预伤', () => {
    const state = lock(hand([6, 4, 4]));
    const rules = state.turnSystem;
    const path = vi.spyOn(rules, 'findReachableTiles');
    const threat = vi.spyOn(rules, 'calculateThreatPreview');
    const hint = openingActionHint(state);
    expect(hint).not.toBeNull();
    expect(openingActionHint(state)).toEqual(hint);
    expect(path).not.toHaveBeenCalled();
    expect(threat).not.toHaveBeenCalled();
    for (const key of ['caseId', 'practice', 'revisit', 'riddle', 'school', 'swordMasterArmed']) {
        state[key] = true;
        expect(openingActionHint(state)).toBeNull();
        state[key] = null;
    }
    for (const change of [
        s => s.levelIndex++, s => s.stats.turnsTaken++, s => s.monsters[0].hp--,
        s => s.turnSystem.spendFootwork(2), s => s.turnSystem.spendSubjugation(3),
        s => { s.player.isMoving = true; }
    ]) {
        const changed = lock(hand([6, 4, 4]));
        change(changed);
        expect(openingActionHint(changed)).toBeNull();
    }
});
