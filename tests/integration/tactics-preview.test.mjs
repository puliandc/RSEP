// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnimationManager } from '../../js/AnimationManager.js';
import { ClassData } from '../../js/ClassSystem.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { EventBus } from '../../js/core/EventBus.js';
import { setupLevel, setEnergyDice } from '../utils/test-helpers.mjs';

const rolls = [[6, 4, 1], [5, 3, 1], [4, 3, 1]];

function firstFloor(classId = 'swordMaster', eventBus = null) {
    const state = new GameState();
    setupLevel(state, 1);
    const { speed, attack, defense, range } = ClassData[classId].stats;
    Object.assign(state.player, {
        class: classId, baseSpeed: speed, baseAttack: attack, baseDefense: defense, baseRange: range
    });
    return { state, system: new TurnSystem(state, eventBus) };
}

afterEach(() => vi.restoreAllMocks());

describe('首层战术预演与实际结算', () => {
    it('连续上移三次，先避伤，再沿斜线两次出招击杀同一只蝎子', () => {
        const { state, system } = firstFloor();
        state.practice = { rolls };
        const steps = [
            { y: 4, before: 4, after: 4, hp: 6, positions: [[2, 1], [3, 3]] },
            { y: 3, before: 8, after: 8, hp: 5, positions: [[2, 0], [3, 5]] },
            { y: 2, before: 8, after: 4, hp: 5, positions: [[2, 0], [1, 5]] }
        ];
        system.startTurn();
        for (const [index, step] of steps.entries()) {
            state.rollEndTime = 0;
            system.update();
            expect(state.energyDice.map(die => die.value)).toEqual(rolls[index]);
            expect(system.autoAssignDice()).toBe(true);
            expect(state.turn).toMatchObject({
                footworkTotal: 2, subjugationTotal: rolls[index][1] + 1, goldenBellTotal: rolls[index][0] + 1
            });
            expect(state.threatPreview).toMatchObject({ totalAttack: 8, predictedDamage: 1 });
            system.setLandingPreview({ x: 0, y: step.y });
            const landing = system.plannedLanding;
            expect(landing.threat.totalAttack).toBe(step.before);
            expect(state.player.y).toBe(step.y + 1);
            expect(system.beginAdventurerPhase()).toBe(true);
            const move = system.findPathTo(landing.x, landing.y);
            expect(move.cost).toBe(2);
            expect(system.spendFootwork(move.cost)).toBe(true);
            Object.assign(state.player, { x: move.x, y: move.y });
            system.updateMonsterIntents();
            expect(state.threatPreview).toEqual(landing.threat);
            if (index > 0) {
                expect(system.attackMonster('m1')).toBe(true);
                expect(state.monsters[0].hp).toBe(2 - index);
            }
            const predicted = state.threatPreview;
            expect(predicted.totalAttack).toBe(step.after);
            const hp = state.player.hp;
            expect(system.executeEndTurn()).toBe(true);
            expect(state.monsters.map(m => [m.x, m.y])).toEqual(step.positions);
            for (const attacker of predicted.attackers) {
                expect(state.monsters.find(m => m.id === attacker.id))
                    .toMatchObject({ x: attacker.toX, y: attacker.toY });
            }
            expect(hp - state.player.hp).toBe(predicted.predictedDamage);
            expect(state.player.hp).toBe(step.hp);
        }
        expect(state.stats.monstersSlain).toBe(1);
    });

    it('偏离教学路线时，首回合每个可达落点的无攻击预演都与结算一致', () => {
        const { system: planner } = firstFloor();
        const moves = planner.findReachableTiles(7);
        expect(moves.length).toBeGreaterThan(1);
        for (const move of moves) {
            const { state, system } = firstFloor();
            setEnergyDice(state, [6, 4, 1]);
            system.assignDieToSlot('d1', 'footwork');
            system.assignDieToSlot('d2', 'goldenBell');
            system.assignDieToSlot('d3', 'subjugation');
            system.setLandingPreview(move);
            const { threat } = system.plannedLanding;
            expect(system.beginAdventurerPhase()).toBe(true);
            expect(system.spendFootwork(move.cost)).toBe(true);
            Object.assign(state.player, { x: move.x, y: move.y });
            const hp = state.player.hp;
            expect(system.executeEndTurn()).toBe(true);
            expect(hp - state.player.hp).toBe(threat.predictedDamage);
        }
    });

    it('依次完成两只蝎子的移动动画后，仅结算一次原地预伤', () => {
        let now = 1000;
        vi.spyOn(Date, 'now').mockImplementation(() => now);
        const eventBus = new EventBus();
        const animations = new AnimationManager(eventBus);
        const { state, system } = firstFloor('swordMaster', eventBus);
        state.practice = { rolls };
        system.startTurn();
        now = state.rollEndTime;
        system.update();
        system.autoAssignDice();
        const { predictedDamage, attackers } = state.threatPreview;
        expect(predictedDamage).toBe(1);
        expect(attackers).toHaveLength(2);
        system.beginAdventurerPhase();
        system.executeEndTurn();
        for (const attacker of attackers) {
            expect(state.phase).toBe('monster_move');
            expect(state.player.hp).toBe(6);
            const move = animations.animations.find(anim => anim.type === 'monster_move_step');
            now = move.startTime + move.duration;
            animations.update();
            expect(state.monsters.find(m => m.id === attacker.id))
                .toMatchObject({ x: attacker.toX, y: attacker.toY });
        }
        now += 2000;
        animations.update();
        expect(state.player.hp).toBe(6 - predictedDamage);
        expect(state.stats.turnsTaken).toBe(2);
    });
});

describe('练习局边界', () => {
    it('仅固定练习中指定的回合，后续和正式局照常随机', () => {
        const { state, system } = firstFloor();
        const rng = vi.spyOn(Math, 'random').mockReturnValue(0.25);
        state.practice = { rolls: [rolls[0]] };
        system.startTurn();
        expect(rng).not.toHaveBeenCalled();
        system.startTurn();
        expect(state.energyDice.map(die => die.value)).toEqual([2, 2, 2]);
        state.practice = null;
        state.resetForNewRun();
        system.startTurn();
        expect(state.energyDice.map(die => die.value)).toEqual([2, 2, 2]);
        expect(rng).toHaveBeenCalledTimes(6);
    });

    it.each(Object.keys(ClassData))('练习中不能使用 %s 秘术或领取广告奖励', classId => {
        const { state, system } = firstFloor(classId);
        state.practice = { rolls };
        state.checkpoint = { reviveUsed: false, rerollUsed: false };
        state.rewardVideoAvailable = true;
        system.startTurn();
        state.rollEndTime = 0;
        system.update();
        expect(system.useActiveSkill()).toBe(false);
        expect(system.assignOrSwapDie('d1', 'range')).toBe(false);
        expect(system.applyVideoReward('reroll')).toBe(false);
        expect(state.energyDice.map(die => die.value)).toEqual(rolls[0]);
        expect(state.stats.skillsUsed).toBe(0);
        state.phase = 'game_over';
        state.player.hp = 0;
        expect(system.applyVideoReward('revive')).toBe(false);
        expect(state.player.hp).toBe(0);
        expect(state.checkpoint).toEqual({ reviveUsed: false, rerollUsed: false });
    });
});

describe('行动阶段可达格缓存', () => {
    it('同一局面连续查询 60 次可达格只寻路一次', () => {
        const { state, system } = firstFloor();
        state.phase = 'adventurer';
        state.turn.footworkRemaining = 7;
        const search = vi.spyOn(system, 'findReachableTiles');
        for (let frame = 0; frame < 60; frame++) system.getReachableTiles();
        expect(search).toHaveBeenCalledTimes(1);
    });

    it('剩余轻功、玩家位置、妖物占格、墙或棋盘变化后立即刷新', () => {
        const { state, system } = firstFloor();
        state.phase = 'adventurer';
        state.turn.footworkRemaining = 4;
        expect(system.findPathTo(0, 3)).toMatchObject({ cost: 4 });
        system.spendFootwork(2);
        expect(system.findPathTo(0, 3)).toBeNull();
        state.player.y = 4;
        expect(system.findPathTo(0, 3)).toMatchObject({ cost: 2 });
        Object.assign(state.monsters[0], { x: 0, y: 3, hp: 1 });
        expect(system.findPathTo(0, 3)).toBeNull();
        state.turn.range = 2;
        state.turn.subjugationRemaining = 4;
        expect(system.attackMonster('m1')).toBe(true);
        expect(system.findPathTo(0, 3)).toMatchObject({ cost: 2 });
        state.walls = state.walls.map(w => ({ ...w }));
        Object.assign(state.walls[0], { x: 0, y: 3 });
        expect(system.findPathTo(0, 3)).toBeNull();
        expect(system.findPathTo(1, 4)).toMatchObject({ cost: 2 });
        state.grid = { rows: 6, cols: 1 };
        expect(system.findPathTo(1, 4)).toBeNull();
    });
});
