// @vitest-environment node
import assert from 'node:assert/strict';
import { describe, expect, it, vi } from 'vitest';
import { diceAdvice } from '../../js/DiceAdvice.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { drawActionStrip } from '../../js/render/Tactics.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';

const slots = ['footwork', 'subjugation', 'goldenBell'];

function start(caseId, roll, floor = 1) {
    const state = new GameState();
    const { playerStart, walls, monsters, sigils } = getCaseBoard(caseId, floor);
    Object.assign(state, { caseId, walls, monsters, sigils });
    Object.assign(state.player, playerStart, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2
    });
    state.energyDice = roll.map((value, i) => ({ id: 'd' + i, value, assignedTo: null }));
    const rules = new TurnSystem(state);
    rules.recomputeAllocations();
    return rules;
}

function values({ state }) {
    return slots.map(key => state.energyDice.find(d => d.assignedTo === key)?.value || 0);
}

function walk(rules, tile) {
    assert.ok(rules.beginAdventurerPhase());
    step(rules, tile);
}

function step(rules, tile) {
    if (!tile) return;
    const path = rules.findPathTo(tile.x, tile.y);
    assert.equal(path.cost, tile.cost);
    assert.ok(rules.spendFootwork(path.cost));
    Object.assign(rules.state.player, { x: tile.x, y: tile.y });
}

// 用实际配骰规则逐套核对，独立于试配内部的落点复用和提前跳过逻辑。
function leastDamage(rules) {
    const { state } = rules;
    let least = Infinity;
    for (const order of [slots, [...slots].reverse()]) {
        for (let offset = 0; offset < 3; offset++) {
            state.energyDice.forEach((die, i) => { die.assignedTo = order[(i + offset) % 3]; });
            rules.recomputeAllocations();
            const moves = rules.findReachableTiles(state.turn.footworkTotal);
            for (const tile of [state.player, ...moves]) {
                least = Math.min(least, rules.calculateThreatPreview(null, tile).predictedDamage);
                if (least === 0) return 0;
            }
        }
    }
    return least;
}

describe('一键试配的守位与进攻', () => {
    it('两案首层每种骰面，首选收剑点的预伤不高于逐套配骰的最低值，进退有守位备选', () => {
        for (const id of [1, 11]) {
            for (let a = 1; a <= 6; a++) {
                for (let b = 1; b <= a; b++) {
                    for (let c = 1; c <= b; c++) {
                        const rules = start(id, [a, b, c]);
                        rules.autoAssignDice();
                        const { primaryLanding, primaryStrike, alternateLoss, alternateLanding } = rules.diceComparison;
                        const minimum = leastDamage(start(id, [a, b, c]));
                        const label = `第${id}案 ${a}${b}${c}`;
                        const before = rules.calculateThreatPreview(null, primaryLanding || rules.state.player);
                        assert.equal(before.predictedDamage, rules.diceComparison.primaryLoss, label);
                        if (before.predictedDamage === minimum) continue;
                        // 只有进攻后撤或斩妖改变合击，才接受中途比守位更危险的走法。
                        assert.ok(primaryStrike?.retreat || primaryStrike?.tier === 2, label);
                        assert.equal(alternateLoss, minimum, label);
                        rules.autoAssignDice();
                        assert.equal(rules.calculateThreatPreview(null, alternateLanding || rules.state.player).predictedDamage, minimum, label);
                        rules.autoAssignDice();
                        walk(rules, primaryLanding);
                        for (let n = 0; n < primaryStrike.hits; n++) assert.ok(rules.attackMonster(primaryStrike.monster.id));
                        if (primaryStrike.retreat) step(rules, primaryStrike.retreat);
                        else assert.equal(primaryStrike.monster.hp, 0, label);
                        assert.equal(rules.calculateThreatPreview().predictedDamage, primaryStrike.afterLoss, label);
                        assert.ok(primaryStrike.afterLoss <= minimum, label);
                        const hp = rules.state.player.hp;
                        assert.ok(rules.executeEndTurn(), label);
                        assert.equal(hp - rules.state.player.hp, primaryStrike.afterLoss, label);
                    }
                }
            }
        }
    });

    it('异闻保留当前守位及进攻预演，不提供一键配骰，手动改配后不冒用旧建议', () => {
        const rules = start(11, [4, 1, 1]);
        const { state } = rules;
        state.turnSystem = rules;
        const labels = [];
        const ctx = new Proxy({ fillText: t => labels.push(t) }, { get: (o, k) => o[k] ?? (() => {}) });
        const text = () => {
            labels.length = 0;
            drawActionStrip({ ctx, state }, {
                skillButton: { x: 32, y: 798, w: 156, h: 86 }, retryButton: { x: 562, y: 798, w: 156, h: 86 }
            });
            return labels.join(' ');
        };
        expect(text()).not.toContain('一键配骰');
        rules.autoAssignDice();
        expect(rules.plannedLanding).toMatchObject({ x: 5, y: 2, threat: { predictedDamage: 0 } });
        expect(text()).toContain('金框免伤');
        expect(text()).not.toMatch(/试连斩|试斩妖/);
        rules.autoAssignDice();
        expect(text()).toContain('可斩');
        expect(text()).not.toContain('换回原配');
        const alternate = rules.diceComparison.alternateLanding;
        if (alternate) expect(rules.plannedLanding).toMatchObject({ x: alternate.x, y: alternate.y });
        else expect(rules.plannedLanding).toBeNull();
        rules.autoAssignDice();
        expect(rules.plannedLanding).toMatchObject({ x: 5, y: 2 });
        rules.setLandingPreview(null);
        expect(text()).not.toContain('金框免伤');
        rules.clearDieAssignment('d0');
        expect(rules.diceComparison).toBeNull();
        expect(text()).not.toContain('守势');
    });

    it('第 11 案 411，守势把大骰给护体，下移免伤，攻势可两剑斩纸人', () => {
        const rules = start(11, [4, 1, 1]);
        const { state } = rules;
        const original = structuredClone(state.player);
        rules.autoAssignDice();
        expect(values(rules)).toEqual([1, 1, 4]);
        const { primaryLanding, primaryIntent } = rules.diceComparison;
        expect(primaryLanding).toEqual({ x: 5, y: 2, cost: 2 });
        expect(primaryIntent).toBe('guard');
        expect(rules.calculateThreatPreview(null, primaryLanding)).toMatchObject({
            totalAttack: 4, defense: 5, predictedDamage: 0
        });
        rules.autoAssignDice();
        expect(values(rules)).toEqual([1, 4, 1]);
        expect(rules.diceComparison.strike).toMatchObject({ tier: 2, monster: { type: 'paper' } });
        expect(state.player).toEqual(original);
        expect(state.phase).toBe('energy');
        rules.autoAssignDice();
        walk(rules, primaryLanding);
        expect(rules.executeEndTurn()).toBe(true);
        expect(state.player.hp).toBe(original.hp);
    });

    it('第 1 案 332，进攻方案移两格能刺灯，出剑前后都能挡住反击', () => {
        const rules = start(1, [3, 3, 2]);
        rules.autoAssignDice();
        expect(values(rules)).toEqual([3, 2, 3]);
        const { primaryLanding, primaryStrike: strike, alternateIntent } = rules.diceComparison;
        expect(alternateIntent).toBe('guard');
        expect(primaryLanding).toEqual({ x: 2, y: 5, cost: 4 });
        expect(strike).toMatchObject({ monster: { type: 'lantern' }, tier: 1, loss: 0, afterLoss: 0 });
        rules.autoAssignDice();
        expect(values(rules)).toEqual([3, 3, 2]);
        expect(rules.shownStrike).toBeNull();
        rules.autoAssignDice();
        walk(rules, primaryLanding);
        expect(rules.calculateThreatPreview().predictedDamage).toBe(0);
        expect(rules.attackMonster(strike.monster.id)).toBe(true);
        expect(rules.executeEndTurn()).toBe(true);
        expect(rules.state.player.hp).toBe(6);
    });

    it('第 17 案四层，走到秤印时按当前方案余点结算护体，两套配法结果不同', () => {
        const rules = start(17, [4, 2, 1], 4);
        rules.autoAssignDice();
        const { primaryLanding } = rules.diceComparison;
        expect(primaryLanding).toEqual({ x: 4, y: 4, cost: 2 });
        expect(values(rules)).toEqual([2, 1, 4]);
        expect(rules.calculateThreatPreview(null, primaryLanding)).toMatchObject({
            totalAttack: 6, defense: 7, sigil: '护体+2', predictedDamage: 0
        });
        rules.autoAssignDice();
        expect(rules.calculateThreatPreview(null, primaryLanding)).toMatchObject({
            totalAttack: 6, defense: 3, predictedDamage: 2
        });
        rules.autoAssignDice();
        walk(rules, primaryLanding);
        expect(rules.executeEndTurn()).toBe(true);
        expect(rules.state.player.hp).toBe(6);
    });

    it('第 5 案三层，原地斩纸人后免伤，优先于走到侧面出一剑后损1', () => {
        const rules = start(5, [3, 1, 3], 3);
        const { player, monsters } = rules.state;
        Object.assign(player, { baseSpeed: 2, baseAttack: 2 });
        Object.assign(monsters[1], { x: 2, y: 3 });
        rules.autoAssignDice();
        expect(rules.plannedLanding).toBeNull();
        expect(rules.shownStrike).toMatchObject({ monster: { type: 'paper' }, hits: 2, loss: 2, afterLoss: 0 });
        rules.autoAssignDice();
        expect(rules.plannedLanding?.threat.predictedDamage).toBe(1);
        rules.autoAssignDice();
        walk(rules, null);
        expect(rules.attackMonster('m2')).toBe(true);
        expect(rules.attackMonster('m2')).toBe(true);
        expect(monsters[1].hp).toBe(0);
        expect(rules.executeEndTurn()).toBe(true);
        expect(player.hp).toBe(6);
    });

    it('先攻多剑时中途不标退，完成连击再亮退路', () => {
        const rules = start(3, [2, 4, 4], 11);
        const { state } = rules;
        Object.assign(state.player, { x: 5, y: 5, baseSpeed: 4, baseAttack: 4, baseDefense: 5 });
        Object.assign(state.monsters[0], { x: 3, y: 3 });
        Object.assign(state.monsters[1], { x: 3, y: 5 });
        state.monsters[2].hp = 0;
        rules.autoAssignDice();
        expect(rules.shownStrike).toMatchObject({ beforeMove: true, hits: 2, afterLoss: 0 });
        state.selectedTile = rules.plannedLanding;
        expect(rules.beginAdventurerPhase()).toBe(true);
        expect(rules.attackMonster('m2')).toBe(true);
        expect(rules.shownStrike?.hits).toBe(1);
        expect(state.selectedTile).toBeNull();
        expect(rules.attackMonster('m2')).toBe(true);
        expect(state.selectedTile).toMatchObject({ x: 5, y: 4, withdraw: true, threat: { predictedDamage: 0 } });
        step(rules, state.selectedTile);
        expect(rules.executeEndTurn()).toBe(true);
        expect(state.player.hp).toBe(6);
    });

    it('第 5 案七层，无法免伤时首选保命，原地不必移动', () => {
        const rules = start(5, [2, 1, 1], 7);
        rules.state.player.hp = 2;
        rules.autoAssignDice();
        expect(values(rules)).toEqual([1, 1, 2]);
        expect(rules.diceComparison.primaryLanding).toBeNull();
        expect(rules.calculateThreatPreview().predictedDamage).toBe(1);
        walk(rules, null);
        expect(rules.executeEndTurn()).toBe(true);
        expect(rules.state.player.hp).toBe(1);
    });

    it('教学及清场沿用原分配，不搜索或推荐战斗落点', () => {
        const rules = start(11, [4, 1, 1]);
        const moves = vi.spyOn(rules, 'findReachableTiles');
        rules.state.practice = true;
        expect(diceAdvice(rules)).toMatchObject({
            alternate: null, primaryLanding: null, primaryIntent: null
        });
        rules.state.practice = false;
        for (const monster of rules.state.monsters) monster.hp = 0;
        expect(diceAdvice(rules)).toMatchObject({
            recommended: slots, alternate: null, primaryLanding: null, primaryIntent: null
        });
        expect(moves).not.toHaveBeenCalled();
    });

    it('单次计算不改局面，同一格的妖袭只推演一次，切换方案不再次搜索', () => {
        const rules = start(29, [6, 3, 2], 11);
        const { state } = rules;
        const before = JSON.stringify(state);
        const forecast = vi.spyOn(rules, 'calculateThreatPreview');
        const moves = vi.spyOn(rules, 'findReachableTiles');
        diceAdvice(rules);
        expect(JSON.stringify(state)).toBe(before);
        expect(moves).toHaveBeenCalledOnce();
        const places = forecast.mock.calls.map(([, p = state.player]) => p.x + 6 * p.y);
        expect(new Set(places).size).toBe(places.length);
        expect(places.length).toBeLessThanOrEqual(36);
        rules.autoAssignDice();
        const plan = rules.diceComparison;
        rules.autoAssignDice();
        expect(rules.diceComparison).toBe(plan);
    });
});
