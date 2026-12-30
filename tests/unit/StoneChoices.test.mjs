// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ClassData } from '../../js/ClassSystem.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { captureFloor, validateFloor } from '../../js/FloorCheckpoint.js';
import { captureRewardTurn, restoreRewardTurn } from '../../js/RewardTurn.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';

// 属性按轻、降、护、程排列。每组两条路线只交换同一手骰的分配。
const choices = [
    {
        id: 31, floor: 12, stats: [2, 5, 3, 3], spawn: [1, 2],
        old: [['guardian', 0, 0, 7], ['lantern', 0, 5, 4], ['lantern', 0, 3, 4], ['fox', 2, 5, 5]],
        stone: { dice: [2, 5, 3], at: [4, 5], target: 'm1', hits: 2, power: 4 },
        guard: { dice: [2, 3, 5], at: [5, 3], target: 'm4', hits: 2, power: 7 }
    },
    {
        id: 45, floor: 12, stats: [2, 5, 3, 3], spawn: [5, 4],
        old: [['guardian', 4, 2, 7], ['fox', 5, 0, 5], ['paper', 4, 5, 4], ['paper', 5, 3, 4]],
        stone: { dice: [6, 5, 4], at: [2, 5], target: 'm1', hits: 2, retreat: [0, 3], power: 0 },
        guard: { dice: [5, 4, 6], target: 'm3', hits: 4, retreat: [0, 3], power: 0, sigil: '下回合降伏+1' }
    },
    {
        id: 47, floor: 8, stats: [1, 4, 3, 3], spawn: [1, 3],
        old: [['guardian', 3, 0, 6], ['flyingHead', 1, 0, 3], ['paper', 5, 3, 3]],
        stone: { dice: [1, 6, 3], at: [4, 5], target: 'm1', hits: 2, power: 5 },
        guard: { dice: [1, 3, 6], target: 'm3', hits: 3, power: 0 }
    },
    {
        id: 48, floor: 4, stats: [1, 2, 2, 2], spawn: [4, 4],
        old: [['guardian', 2, 5, 5], ['giantScorpion', 0, 1, 2]],
        stone: { dice: [5, 3, 6], at: [5, 2], retreat: [5, 1], target: 'm1', hits: 1, power: 4 },
        guard: { dice: [5, 6, 3], at: [2, 0], target: 'm2', hits: 2, power: 0 }
    }
];

function setup({ id, floor, stats }, dice, hero = 'swordMaster') {
    const level = getCaseBoard(id, floor);
    const state = new GameState();
    Object.assign(state, {
        caseId: id, levelIndex: floor, grid: level.gridSize, walls: level.walls,
        sigils: level.sigils, exit: level.exitPosition,
        monsters: level.monsters.map(m => ({ ...m, maxHp: m.hp }))
    });
    const [baseSpeed, baseAttack, baseDefense, baseRange] = stats;
    Object.assign(state.player, level.playerStart, { class: hero, baseSpeed, baseAttack, baseDefense, baseRange });
    state.checkpoint = captureFloor(state, floor);
    state.stats.turnsTaken = 1;
    state.energyDice = ['footwork', 'subjugation', 'goldenBell'].map((assignedTo, i) =>
        ({ assignedTo, id: 'd' + (i + 1), value: dice[i] }));
    return state;
}

function move(rules, [x, y]) {
    const path = rules.findPathTo(x, y);
    expect(rules.spendFootwork(path.cost)).toBe(true);
    Object.assign(rules.state.player, { x, y });
    rules.updateMonsterIntents();
}

describe.each(choices)('第 $id 案第 $floor 层石将换位', scenario => {
    it('同手骰可先攻石将或护卫，两路都能无伤收剑', () => {
        const { stone, guard, spawn } = scenario;
        expect([...stone.dice].sort()).toEqual([...guard.dice].sort());
        for (const route of [stone, guard]) {
            const state = setup(scenario, route.dice);
            const rules = new TurnSystem(state);
            expect(state.monsters[0]).toMatchObject({ type: 'guardian', x: spawn[0], y: spawn[1] });
            expect(rules.beginAdventurerPhase()).toBe(true);
            if (route.at) move(rules, route.at);
            const enemy = state.monsters.find(m => m.id === route.target);
            for (let i = 0; i < route.hits; i++) expect(rules.attackMonster(enemy.id)).toBe(true);
            if (route.retreat) move(rules, route.retreat);
            expect(enemy.hp).toBe(enemy.maxHp - route.hits);
            expect(state.threatPreview).toMatchObject({ totalAttack: route.power, predictedDamage: 0 });
            if (route.retreat) expect(state.threatPreview.sigil).toBe(route.sigil || '护体+1');
            expect(rules.executeEndTurn()).toBe(true);
            expect(state.player.hp).toBe(6);
        }
    });

    it('四门派旧奖励回合保留原敌位，玩家站在新出生格也能继续', () => {
        for (const hero of Object.keys(ClassData)) {
            for (const kind of ['reroll', 'revive']) {
                const state = setup(scenario, scenario.stone.dice, hero);
                const saved = captureRewardTurn(state, kind);
                saved.enemies = scenario.old.map(([type, x, y, hp], i) => ({ id: 'm' + (i + 1), type, x, y, hp }));
                [saved.x, saved.y] = scenario.spawn;
                if (kind === 'revive') saved.hp = state.reviveHp;
                const checkpoint = { ...state.checkpoint, [kind + 'Used']: true, rewardTurn: saved };
                state.checkpoint = validateFloor(JSON.parse(JSON.stringify(checkpoint)), state.player.maxHp);
                expect(restoreRewardTurn(state)).toBe(true);
                expect(captureRewardTurn(state, kind)).toEqual(saved);
                expect(state.checkpoint[kind + 'Used']).toBe(true);
            }
        }
    });
});
