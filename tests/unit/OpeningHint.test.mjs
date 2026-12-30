// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { openingHint } from '../../js/render/OpeningHint.js';

const slots = ['footwork', 'subjugation', 'goldenBell'];
const labels = { 轻功: 'footwork', 降伏: 'subjugation', 护体: 'goldenBell' };

function opening(floor, values, attributes = {}) {
    const state = new GameState();
    const level = LevelData[floor - 1];
    state.levelIndex = floor;
    state.walls = level.walls.map(w => ({ ...w }));
    state.monsters = level.monsters.map(m => ({ ...m }));
    Object.assign(state.player, level.playerStart, {
        class: 'swordMaster', baseAttack: 1, baseSpeed: 1, baseDefense: 1, baseRange: 2
    }, attributes);
    state.checkpoint = { stats: { turnsTaken: floor === 1 ? 0 : 7 } };
    state.stats.turnsTaken = state.checkpoint.stats.turnsTaken + 1;
    const rules = state.turnSystem = new TurnSystem(state);
    state.energyDice = values.map((value, i) => ({ id: 'd' + (i + 1), value, assignedTo: slots[i] }));
    rules.recomputeAllocations();
    rules.updateMonsterIntents();
    return state;
}

describe('主卷开局从练习转到手配', () => {
    it('首层上移一格避开一只；满手小骰不许诺免伤', () => {
        expect(openingHint(opening(1, [1, 4, 6]))).toEqual(['点正上方第1格预演', '合击8→4，免伤']);
        expect(openingHint(opening(1, [1, 2, 3]))[1]).toBe('合击8→4，损1点');
        expect(openingHint(opening(1, [1, 1, 1]))[1]).toBe('合击8→4，损2点');
    });

    it('第二层把练习中的降伏骰给轻功，按已选的强化重新判断', () => {
        const hand = [1, 3, 4];
        expect(openingHint(opening(2, hand, { baseDefense: 2 }))).toEqual([
            '把降伏的3点骰拖给轻功', '再上移2格，收剑免伤'
        ]);
        expect(openingHint(opening(2, hand))[1]).toBe('再上移2格，收剑损1点');
        expect(openingHint(opening(2, [2, 1, 6], { baseSpeed: 2 }))[1]).toBe('合击10→5，免伤');
        expect(openingHint(opening(2, [1, 2, 2], { baseRange: 3 }))[0]).toContain('上1格可出剑');
    });

    it('不会为了走两格挪走保命骰，也不会拿不可达的格子指路', () => {
        expect(openingHint(opening(2, [1, 1, 6], { hp: 2 }))[1]).toBe('保留护体7，原地损1点');
        expect(openingHint(opening(2, [1, 1, 1], { hp: 2 }))[1]).toContain('仍会倒下');
        expect(openingHint(opening(2, [3, 1, 1], { hp: 1 }))[1]).toContain('仍会倒下');
    });

    it('低道行先保命。必要时一次说清两槽的点数，不分两次改口', () => {
        const near = opening(2, [5, 1, 1], { hp: 2 });
        expect(openingHint(near)).toEqual(['把轻功的5点骰拖给护体', '留在原地，收剑损1点']);
        const far = opening(2, [4, 3, 1], { hp: 1, baseDefense: 2 });
        expect(openingHint(far)).toEqual(['轻功配3点，护体配4点', '再上移2格，收剑免伤']);
    });

    it('按门派判断免费重投，不引导消耗道行或撤下已选秘术', () => {
        const hand = [1, 1, 1];
        const state = opening(2, hand, { class: 'geomancer' });
        expect(openingHint(state)[1]).toContain('免费重投');
        state.levelSkillUsed = true;
        expect(openingHint(state)[1]).not.toContain('重投');
        const low = opening(2, hand, { class: 'xingtianWarrior', hp: 1 });
        expect(openingHint(low)[1]).toContain('免费重投');
        low.turn.rerollUsed = true;
        expect(openingHint(low)[1]).not.toContain('重投');
        expect(openingHint(opening(2, hand, { class: 'xingtianWarrior', hp: 2 }))[1]).not.toContain('重投');
        const talisman = opening(2, [1, 4, 6], { class: 'maoshanDaoist' });
        talisman.turnSystem.assignOrSwapDie('d1', 'range');
        expect(openingHint(talisman)).toBeNull();
    });

    it('试配、手选青格、选骰及其他模式均让位，重新手配后才出现', () => {
        const state = opening(1, [1, 4, 6]);
        const rules = state.turnSystem;
        rules.autoAssignDice();
        rules.setLandingPreview(null);
        expect(openingHint(state)).toBeNull();
        rules.clearDieAssignment('d1');
        expect(openingHint(state)).toBeNull();
        rules.assignOrSwapDie('d1', 'footwork');
        expect(openingHint(state)).not.toBeNull();
        rules.setLandingPreview({ x: 0, y: 4 });
        expect(openingHint(state)).toBeNull();
        rules.setLandingPreview(null);
        for (const key of ['swordMasterArmed', 'riddle', 'revisit', 'school', 'practice', 'archive', 'caseId']) {
            state[key] = true;
            expect(openingHint(state)).toBeNull();
            state[key] = null;
        }
        for (const key of ['selectedDiceId', 'draggingDiceId', 'dialog', 'showHelpModal']) {
            state.ui[key] = true;
            expect(openingHint(state)).toBeNull();
            state.ui[key] = null;
        }
        state.phase = 'adventurer';
        expect(openingHint(state)).toBeNull();
    });

    it('怪物、地形、站位或回合已变均不复用开局；原地免伤不劝换骰', () => {
        for (const change of [
            s => s.monsters[0].hp--, s => s.monsters[1].x--, s => s.walls[0].y++,
            s => s.player.y--, s => s.stats.turnsTaken++
        ]) {
            const state = opening(2, [3, 1, 5]);
            change(state);
            expect(openingHint(state)).toBeNull();
        }
        expect(openingHint(opening(3, [1, 6, 3]))).toBeNull();
        expect(openingHint(opening(1, [1, 3, 6], { baseDefense: 3 }))).toBeNull();
    });

    it('渲染时不重算寻路或预伤，不动配骰和行动状态', () => {
        const state = opening(2, [1, 3, 4]);
        const path = vi.spyOn(state.turnSystem, 'findReachableTiles');
        const threat = vi.spyOn(state.turnSystem, 'calculateThreatPreview');
        const snapshot = () => JSON.stringify([state.turn, state.energyDice, state.threatPreview, state.selectedTile]);
        const before = snapshot();
        expect(openingHint(state)).toEqual(openingHint(state));
        expect(snapshot()).toBe(before);
        expect(path).not.toHaveBeenCalled();
        expect(threat).not.toHaveBeenCalled();
    });
});

function followAdvice(state, action) {
    const rules = state.turnSystem;
    const swap = action.match(/^把(..)的(\d)点骰拖给(..)$/);
    const cycle = action.match(/^轻功配(\d)点，护体配(\d)点$/);
    if (swap) {
        const source = state.energyDice.find(d => d.assignedTo === labels[swap[1]]);
        expect(source.value).toBe(Number(swap[2]));
        expect(rules.assignOrSwapDie(source.id, labels[swap[3]])).toBe(true);
    } else if (cycle) {
        for (const [slot, value] of [['footwork', cycle[1]], ['goldenBell', cycle[2]]]) {
            const source = state.energyDice.find(d => d.value === Number(value));
            expect(rules.assignOrSwapDie(source.id, slot)).toBe(true);
        }
    } else return false;
    expect(openingHint(state)[0]).not.toMatch(/^把|^轻功配/);
    return true;
}

// 每颗骰的面值按轻、降、护枚举。照提示调整，再用正式规则核对直路与实际损失。
it.each([[1], [2], [2, 'baseSpeed'], [2, 'baseAttack'], [2, 'baseDefense'], [2, 'baseRange']])(
    '第 %i 层强化 %s 的 216 种手配均能兑现', (floor, upgrade) => {
        const attributes = upgrade ? { [upgrade]: upgrade === 'baseRange' ? 3 : 2 } : {};
        for (let i = 0; i < 216; i++) {
            const hand = [1, 6, 36].map(base => Math.floor(i / base) % 6 + 1);
            const state = opening(floor, hand, attributes);
            const rules = state.turnSystem;
            const [action, result] = openingHint(state);
            expect(Math.max(action.length, result.length)).toBeLessThanOrEqual(13);
            const changed = followAdvice(state, action);
            const ready = state.turn.footworkTotal >= floor * 2;
            const tile = rules.allocationMoves.find(p => p.x === state.player.x && p.y === state.player.y - floor);
            expect(!!tile).toBe(ready);
            if (ready) {
                const forecast = rules.calculateThreatPreview(null, tile);
                expect(forecast.totalAttack).toBe(floor === 1 ? 4 : 5);
                expect(forecast.attackers.map(m => m.id)).toEqual([floor === 1 ? 'm2' : 'm1']);
                expect(action + result).toContain(floor + '格');
                expect(result).toContain(forecast.predictedDamage ? `损${forecast.predictedDamage}点` : '免伤');
            } else {
                const step = rules.allocationMoves.find(p => p.x === 5 && p.y === 4);
                expect(rules.calculateThreatPreview(null, step).totalAttack).toBe(10);
                if (action.includes('可出剑')) {
                    expect(rules.getMonstersInRange(step).some(m => m.defense <= state.turn.subjugationTotal)).toBe(true);
                }
                if (changed) expect(result).toContain(`原地，收剑损${state.threatPreview.predictedDamage}点`);
            }
        }
    }
);
