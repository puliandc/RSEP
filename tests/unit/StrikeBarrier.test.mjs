// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { strikeBarrier } from '../../js/StrikeBarrier.js';

function scene({ hero = 'swordMaster', player, enemy, wait = 2, dice = [6, 6, 6] } = {}) {
    const state = new GameState();
    const level = LevelData[6];
    Object.assign(state, {
        levelIndex: 7, grid: level.gridSize, walls: level.walls, exit: level.exitPosition,
        monsters: [{ ...level.monsters[0], x: 3, y: 2, hp: 2, ...enemy }]
    });
    Object.assign(state.player, {
        class: hero, x: 1, y: 4, hp: 1, baseSpeed: 1, baseAttack: 2, baseDefense: 1, baseRange: 2
    }, player);
    const rules = new TurnSystem(state);
    state.turn.waitRounds = wait;
    rules.startTurn();
    reveal(rules, dice);
    return rules;
}

function reveal(rules, dice) {
    rules.rollEnergyDice(false, dice);
    rules.recomputeAllocations();
    rules.state.rollEndTime = 0;
    rules.update();
}

function play(rules, steps, slots = ['footwork', 'subjugation', 'goldenBell']) {
    slots.forEach((slot, index) => assert.ok(rules.assignDieToSlot('d' + (index + 1), slot)));
    assert.ok(rules.beginAdventurerPhase());
    for (const step of steps) {
        if (step === 'strike') assert.ok(rules.attackMonster('m1'));
        else {
            const [x, y] = step;
            const path = rules.findPathTo(x, y);
            assert.ok(path && rules.spendFootwork(path.cost));
            Object.assign(rules.state.player, { x, y });
            rules.updateMonsterIntents();
        }
    }
    assert.ok(rules.executeEndTurn());
}

it('原地能活却无法进退，连等两轮才说明。不会逐帧推演，不提前消费下一手骰', () => {
    const rules = scene({ wait: 0 });
    for (const dice of [[1, 1, 1], [6, 6, 6]]) {
        expect(rules.state.turn.barrier).toBeNull();
        play(rules, []);
        reveal(rules, dice);
    }
    expect(rules.state.turn.barrier).toEqual({ minimum: 8, max: 7 });
    expect(rules.state.canRetryBarrier).toBe(false);
    const search = vi.spyOn(rules, 'findReachableTiles');
    rules.update();
    rules.update();
    expect(search).not.toHaveBeenCalled();
    expect(rules.state.threatPreview.predictedDamage).toBe(0);
    play(rules, [[1, 2], 'strike']);
    expect(rules.state.player.hp).toBe(0);
});

it('能够引敌、等下一手走攻走的局面不误报', () => {
    const rules = scene({ player: { x: 0, y: 0 }, enemy: { x: 4, y: 4 }, dice: [3, 1, 1] });
    expect(rules.state.turn.barrier).toBeNull();
    play(rules, [[2, 0]]);
    expect(rules.state.monsters[0]).toMatchObject({ x: 5, y: 3 });
    reveal(rules, [4, 5, 1]);
    play(rules, [[3, 1], 'strike', [3, 0]]);
    expect(rules.state.player.hp).toBe(1);
    expect(rules.state.monsters[0].hp).toBe(1);
});

it('增加轻功、护体、射程或一击斩杀都能救，茅山可借符出剑', () => {
    for (const [player, steps] of [
        [{ baseSpeed: 2 }, [[1, 2], 'strike', [1, 4]]],
        [{ baseDefense: 2 }, [[1, 2], 'strike']],
        [{ baseRange: 3 }, [[0, 3], 'strike', [1, 4]]],
        [{ baseAttack: 8 }, [[1, 2], 'strike', 'strike']]
    ]) {
        const rules = scene({ player });
        expect(rules.state.turn.barrier).toBeNull();
        play(rules, steps);
        expect(rules.state.player.hp).toBe(1);
    }
    const rules = scene({ hero: 'maoshanDaoist', dice: [5, 5, 1] });
    expect(rules.state.turn.barrier).toBeNull();
    play(rules, [[0, 3], 'strike', [1, 4]], ['footwork', 'subjugation', 'range']);
    expect(rules.state.player.hp).toBe(1);
    expect(rules.state.monsters[0].hp).toBe(1);
});

it('临时加成、固定局、其他模式及多目标均不判，状态不完整时不承诺重试', () => {
    for (const change of [
        s => s.turnBonus = { speed: 1 }, s => s.monsters.push({ ...s.monsters[0], id: 'm2', x: 4 }),
        s => s.riddle = {}, s => s.practice = {}, s => s.caseId = 21, s => s.energyDice[0].isSaved = true,
        s => s.player.hp = 2, s => s.turn.range++, s => s.energyDice[0].assignedTo = 'footwork'
    ]) {
        const rules = scene();
        change(rules.state);
        expect(strikeBarrier(rules)).toBeNull();
    }
    const { state } = scene();
    state.checkpoint = { levelIndex: 6, classId: 'swordMaster' };
    expect(state.canRetryBarrier).toBe(false);
    state.checkpoint.levelIndex = 7;
    state.checkpoint.atShrine = true;
    expect(state.canRetryBarrier).toBe(false);
});
