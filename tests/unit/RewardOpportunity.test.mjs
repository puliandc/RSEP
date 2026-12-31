// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { rewardAdvice } from '../../js/RewardAdvice.js';

function encounter(id, floor, stats, roll = [1, 1, 1]) {
    const board = getCaseBoard(id, floor);
    const state = new GameState();
    Object.assign(state, {
        caseId: id, levelIndex: floor, grid: board.gridSize, walls: board.walls, sigils: board.sigils,
        exit: board.exitPosition, monsters: board.monsters.map(m => ({ ...m, maxHp: m.hp })),
        rewardVideoAvailable: true, checkpoint: { hp: 6, rerollUsed: false, reviveUsed: false }
    });
    const [baseSpeed, baseAttack, baseDefense, baseRange] = stats;
    Object.assign(state.player, board.playerStart, { class: 'swordMaster', baseSpeed, baseAttack, baseDefense, baseRange });
    const rules = state.turnSystem = new TurnSystem(state);
    rules.rollEnergyDice(false, roll);
    rules.recomputeAllocations();
    rules.updateMonsterIntents();
    return state;
}

function checkOffer(state, threshold, route) {
    const { turnSystem: rules } = state;
    const before = JSON.stringify([state.energyDice, rules.plannedLanding, rules.diceComparison, state.ui.inspectedMonsterId]);
    const offer = rewardAdvice(state, 'reroll');
    expect(offer).toMatchObject({ line2: threshold, highlight: false, hopeless: false });
    expect(offer.line1).toContain('完整观看广告后重投');
    expect(offer.detail).toMatch(route);
    expect(offer.detail.length).toBeLessThanOrEqual(21);
    expect(state.canReroll).toBe(true);
    expect(JSON.stringify([state.energyDice, rules.plannedLanding, rules.diceComparison, state.ui.inspectedMonsterId])).toBe(before);
    return offer;
}

// 用真实配骰、出剑与妖袭交叉核实，不仅比较两个预伤值。
function verifySafeStrike(state, name, hits) {
    const { turnSystem: rules } = state;
    const strike = rules.shownStrike;
    expect(strike).toMatchObject({ monster: { name }, hits });
    const walk = tile => {
        if (!tile?.cost) return;
        expect(rules.spendFootwork(tile.cost)).toBe(true);
        Object.assign(state.player, { x: tile.x, y: tile.y });
        rules.updateMonsterIntents();
    };
    expect(rules.beginAdventurerPhase()).toBe(true);
    if (!strike.beforeMove) walk(strike.tile);
    for (let i = 0; i < hits; i++) expect(rules.attackMonster(strike.monster.id)).toBe(true);
    if (strike.beforeMove) walk(strike.tile);
    walk(strike.retreat);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(6);
}

describe('重投目标未破防，现骰另有免伤攻势', () => {
    it.each([
        [1, 5, [2, 1, 3, 3], '灯魅破防，至少1颗≥2点约99.5%', 1],
        [8, 11, [3, 3, 5, 4], '山魈破防，至少1颗≥4点约88%', 2]
    ])('第 %i 案第 %i 层，配骰前后保留原目标的骰面概率和另一个免伤目标', (id, floor, stats, target, hits) => {
        const state = encounter(id, floor, stats);
        if (id === 8) {
            // 纸人从墙后走出，主角也向下走一格。
            state.player.y = 1;
            state.monsters[2].y = 3;
            state.turnSystem.updateMonsterIntents();
        }
        const route = new RegExp('到[1-6]行[1-6]列攻纸人' + hits + '剑免伤');
        expect(checkOffer(state, target, route).detail).not.toMatch(/试配|金框/);
        state.turnSystem.autoAssignDice();
        checkOffer(state, target, route);
        verifySafeStrike(state, '纸人', hits);
    });

    it('保留金骰，只算另外两颗的概率', () => {
        const state = encounter(1, 5, [2, 1, 3, 3]);
        state.energyDice[0].isSaved = true;
        const offer = checkOffer(state, '灯魅破防，至少1颗≥2点约97%', /保留1点金骰，.*攻纸人1剑免伤/);
        expect(offer.line1).toContain('重投2颗普通骰');
    });

    it('手动换落点后只给原攻势的坐标，不把新金框误当作免伤位', () => {
        const state = encounter(1, 5, [2, 1, 3, 3]);
        const rules = state.turnSystem;
        rules.autoAssignDice();
        rules.setLandingPreview({ x: 2, y: 5 });
        expect(rules.shownStrike).toBeNull();
        const offer = checkOffer(state, '灯魅破防，至少1颗≥2点约99.5%', /5行5列攻纸人1剑免伤/);
        expect(offer.detail).not.toContain('金框');
        rules.setLandingPreview({ x: 4, y: 4 });
        verifySafeStrike(state, '纸人', 1);
    });

    it('符骰仍留在射程槽，用两颗余骰推算，不把借符说成普通攻势', () => {
        const state = encounter(6, 6, [2, 1, 3, 3]);
        state.player.class = 'maoshanDaoist';
        const rules = state.turnSystem;
        expect(rules.assignDieToSlot('d3', 'range')).toBe(true);
        checkOffer(state, '灯魅破防，至少1颗≥2点约99.5%', /留符骰.*攻纸人1剑免伤/);
        rules.autoAssignDice();
        expect(state.energyDice[2].assignedTo).toBe('range');
        verifySafeStrike(state, '纸人', 1);
    });

    it('借地印要走近攻后再退，切到守势后仍说明落点', () => {
        const state = encounter(2, 4, [3, 1, 1, 3], [1, 2, 3]);
        const rules = state.turnSystem;
        const target = '石将破防，至少1颗≥4点约88%';
        checkOffer(state, target, /到[1-6]行[1-6]列攻灯魅1剑再退免伤/);
        rules.autoAssignDice();
        expect(rules.shownStrike.loss).toBeGreaterThan(0);
        expect(rules.shownStrike.retreat).toMatchObject({ x: 0, y: 4 });
        rules.autoAssignDice();
        checkOffer(state, target, /到[1-6]行[1-6]列攻灯魅1剑再退免伤/);
        rules.autoAssignDice();
        verifySafeStrike(state, '灯魅', 1);
    });

    it('检视较硬的敌人后仍提醒原地先出剑再撤步', () => {
        const state = encounter(39, 11, [2, 1, 3, 4]);
        state.ui.inspectedMonsterId = 'm1';
        checkOffer(state, '巨型蝎子破防，至少1颗≥3点约96%', /先攻纸人1剑再退免伤/);
        state.turnSystem.autoAssignDice();
        expect(state.turnSystem.shownStrike.beforeMove).toBe(true);
        verifySafeStrike(state, '纸人', 1);
    });

    it('另一个目标攻后仍受伤时不许诺免伤', () => {
        const state = encounter(7, 3, [2, 1, 2, 2]);
        state.turnSystem.autoAssignDice();
        state.ui.inspectedMonsterId = 'm1';
        expect(state.turnSystem.shownStrike.afterLoss).toBe(3);
        const offer = rewardAdvice(state, 'reroll');
        expect(offer.highlight).toBe(true);
        expect(offer.detail).not.toContain('免伤');
    });
});
