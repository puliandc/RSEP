// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { firstExchange } from '../../js/levels/CaseHints.js';
import { ClassData } from '../../js/ClassSystem.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { captureFloor, validateFloor } from '../../js/FloorCheckpoint.js';
import { captureRewardTurn, restoreRewardTurn } from '../../js/RewardTurn.js';

// 骰序为轻功、降伏、护体。第 38、46、48 案带古祠加点。保留调位前的敌群校验奖励回合。
const encounters = [
    {
        id: 10, floor: 8, dice: [3, 2, 3], steps: ['印', 'm2'], power: [0, 3, 3], next: { attack: 1 },
        old: [['dragon', 0, 0, 5], ['lantern', 2, 4, 3], ['paper', 3, 4, 3]]
    },
    {
        id: 17, floor: 4, dice: [1, 4, 4], steps: ['m1', '印'], power: [6, 6, 6], guard: 2,
        stay: { steps: ['m1'], power: 6, loss: 1 },
        old: [['guardian', 4, 3, 5], ['paper', 5, 0, 2]]
    },
    {
        id: 21, floor: 4, dice: [1, 4, 4], steps: ['m1', '印'], power: [6, 0, 0], next: { range: 1 },
        stay: { steps: ['m1'], power: 6, loss: 1 },
        old: [['guardian', 2, 2, 5], ['giantScorpion', 1, 0, 2]]
    },
    {
        id: 26, floor: 6, dice: [3, 1, 4], steps: ['印', 'm3'], power: [0, 5, 5], guard: 1,
        old: [['fox', 5, 1, 3], ['giantScorpion', 1, 4, 2], ['paper', 4, 5, 2]]
    },
    {
        id: 30, floor: 7, dice: [1, 4, 5], steps: ['m1', '印'], power: [8, 5, 5], next: { speed: 2 },
        old: [['flyingHead', 4, 3, 3], ['fox', 5, 1, 3], ['lantern', 5, 4, 3]]
    },
    {
        id: 33, floor: 3, dice: [1, 2, 5], steps: ['m1', '印'], power: [5, 5, 5], next: { attack: 1 },
        old: [['flyingHead', 5, 2, 3], ['paper', 0, 3, 2], ['fox', 3, 0, 3]]
    },
    {
        id: 34, floor: 3, dice: [4, 3, 5], steps: ['印', 'm2', 'm2'], power: [5, 8, 3], next: { attack: 1 },
        stay: { steps: ['m3', 'm3'], power: 0 },
        old: [['lantern', 5, 3, 2], ['paper', 3, 3, 2], ['paper', 0, 2, 2]]
    },
    {
        id: 34, floor: 4, dice: [1, 4, 5], steps: ['m1', '印'], power: [6, 0, 0], next: { attack: 1 },
        stay: { steps: ['m1'], power: 6, loss: 1 },
        old: [['guardian', 4, 1, 5], ['fox', 3, 5, 3]]
    },
    {
        id: 37, floor: 8, dice: [3, 3, 3], steps: ['m2', '印'], power: [10, 4, 4], guard: 1,
        stay: { steps: ['m2'], power: 10, loss: 2 },
        old: [['guardian', 3, 2, 6], ['giantScorpion', 1, 3, 2], ['paper', 0, 1, 3]]
    },
    {
        id: 38, floor: 8, dice: [3, 2, 6], trained: 3, defenseUp: 1, rangeUp: 1,
        steps: ['印', 'm2', 'm2', 'm2'], power: [11, 11, 6], next: { speed: 2 },
        oldPlayer: { x: 3, y: 5 },
        old: [['guardian', 2, 5, 6], ['paper', 0, 1, 3], ['fox', 5, 2, 4]]
    },
    {
        id: 40, floor: 6, dice: [1, 2, 6], steps: ['印', 'm3'], power: [5, 8, 8], guard: 1, loss: 1,
        old: [['flyingHead', 5, 3, 3], ['paper', 0, 2, 2], ['lantern', 2, 5, 3]]
    },
    {
        id: 41, floor: 7, dice: [1, 6, 6], steps: ['印', 'm1'], power: [0, 7, 7], guard: 1,
        stay: { steps: [], power: 0 },
        old: [['mandrill', 5, 0, 5], ['paper', 0, 1, 3]]
    },
    {
        id: 43, floor: 3, dice: [4, 2, 3], steps: ['印', 'm2'], power: [5, 5, 5], guard: 2,
        old: [['paper', 5, 4, 2], ['flyingHead', 2, 5, 3]]
    },
    {
        id: 45, floor: 3, dice: [4, 3, 4], steps: ['印', 'm2', 'm2'], power: [4, 9, 4], next: { attack: 1 },
        old: [['giantScorpion', 3, 1, 2], ['paper', 5, 3, 2]]
    },
    {
        id: 46, floor: 12, dice: [1, 6, 3], trained: 1, steps: ['印', 'm3', 'm3', 'm3', 'm3'],
        power: [3, 8, 3], next: { attack: 1 }, stay: { steps: ['m2', 'm2'], power: 3 },
        old: [['guardian', 4, 5, 7], ['lantern', 2, 1, 4], ['paper', 0, 5, 4], ['paper', 5, 1, 4]]
    },
    {
        id: 48, floor: 12, dice: [4, 6, 5], trained: 1, defenseUp: 1, steps: ['印', 'm4', 'm4', 'm4', 'm4'],
        power: [0, 10, 5], next: { attack: 1 },
        old: [['dragon', 5, 5, 5], ['paper', 3, 0, 4], ['paper', 2, 5, 4], ['paper', 5, 4, 4]]
    }
];

function setup({ id, floor, dice, trained = 0, defenseUp = 0, rangeUp = 0 }, hero = 'swordMaster') {
    const level = getCaseBoard(id, floor);
    const state = new GameState();
    Object.assign(state, {
        caseId: id, levelIndex: floor, grid: level.gridSize, walls: level.walls,
        exit: level.exitPosition, sigils: level.sigils,
        monsters: level.monsters.map(m => ({ ...m, maxHp: m.hp }))
    });
    const { attack, defense, speed, range } = ClassData[hero].stats;
    Object.assign(state.player, level.playerStart, {
        class: hero, baseAttack: attack + trained, baseDefense: defense + defenseUp, baseRange: range + rangeUp, baseSpeed: speed
    });
    state.checkpoint = captureFloor(state, floor);
    state.stats.turnsTaken = 1;
    state.energyDice = ['footwork', 'subjugation', 'goldenBell'].map((assignedTo, i) =>
        ({ assignedTo, id: 'd' + (i + 1), value: dice[i] }));
    return { level, state };
}

describe.each(encounters)('第 $id 案第 $floor 层换位', scenario => {
    it('开局提示可实际执行，收剑前后地印收益与预伤一致', () => {
        const { level, state } = setup(scenario);
        const rules = new TurnSystem(state);
        const { here, there } = firstExchange(scenario.id, level);
        expect(level.evidence).toBeNull();
        expect([here.power, there.power]).toEqual(scenario.power.slice(0, 2));
        expect(rules.beginAdventurerPhase()).toBe(true);
        for (const step of scenario.steps) {
            if (step === '印') {
                const [near] = level.sigils;
                const path = rules.findPathTo(near.x, near.y);
                expect(rules.spendFootwork(path.cost)).toBe(true);
                Object.assign(state.player, near);
                rules.updateMonsterIntents();
            } else expect(rules.attackMonster(step)).toBe(true);
        }
        expect(state.threatPreview.totalAttack).toBe(scenario.power[2]);
        expect(state.threatPreview.predictedDamage).toBe(scenario.loss || 0);
        if (scenario.guard) expect(state.threatPreview.sigil).toBe('护体+' + scenario.guard);
        expect(rules.executeEndTurn()).toBe(true);
        expect(state.player.hp).toBe(6 - (scenario.loss || 0));
        if (scenario.next) expect(state.turnBonus).toMatchObject(scenario.next);
        if (scenario.next?.speed) expect(state.turn.footworkTotal).toBe(state.player.baseSpeed + scenario.next.speed);
    });

    if (scenario.stay) it('同一组骰原地收剑的损耗符合预期，不得地印收益', () => {
        const { state } = setup(scenario);
        const rules = new TurnSystem(state);
        expect(rules.beginAdventurerPhase()).toBe(true);
        for (const id of scenario.stay.steps) expect(rules.attackMonster(id)).toBe(true);
        expect(state.threatPreview.totalAttack).toBe(scenario.stay.power);
        expect(state.threatPreview.predictedDamage).toBe(scenario.stay.loss || 0);
        expect(rules.executeEndTurn()).toBe(true);
        expect(state.player.hp).toBe(6 - (scenario.stay.loss || 0));
        expect(state.turnBonus).toBeFalsy();
    });

    it('四门派旧版重掷或复活战场恢复原站位及已用奖励', () => {
        for (const hero of Object.keys(ClassData)) {
            for (const kind of ['reroll', 'revive']) {
                const { state } = setup(scenario, hero);
                const saved = captureRewardTurn(state, kind);
                saved.enemies = scenario.old.map(([type, x, y, hp], i) => ({ id: 'm' + (i + 1), type, x, y, hp }));
                // 旧档里玩家可能正站在新版纸人的出生格。
                if (scenario.oldPlayer) Object.assign(saved, scenario.oldPlayer);
                if (kind === 'revive') saved.hp = state.reviveHp;
                const floor = { ...state.checkpoint, [kind + 'Used']: true, rewardTurn: saved };
                state.checkpoint = validateFloor(JSON.parse(JSON.stringify(floor)), state.player.maxHp);
                expect(restoreRewardTurn(state)).toBe(true);
                expect(captureRewardTurn(state, kind)).toEqual(saved);
                expect(state.checkpoint[kind + 'Used']).toBe(true);
            }
        }
    });
});

it('第 38 案残阳敌楼同一手骰可上移两格刺石将，避开纸人且不借雪印', () => {
    const { state } = setup(encounters.find(e => e.id === 38));
    const rules = new TurnSystem(state);
    expect(state.monsters[1]).toMatchObject({ type: 'paper', x: 3, y: 5 });
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(state.threatPreview.totalAttack).toBe(11);
    const path = rules.findPathTo(0, 3);
    expect(path.cost).toBe(4);
    expect(rules.spendFootwork(path.cost)).toBe(true);
    Object.assign(state.player, { x: 0, y: 3 });
    rules.updateMonsterIntents();
    expect(rules.attackMonster('m1')).toBe(true);
    expect(state.monsters.map(m => m.hp)).toEqual([5, 3, 4]);
    expect(state.threatPreview).toMatchObject({ totalAttack: 6, predictedDamage: 0 });
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(6);
    expect(state.turnBonus).toBeNull();
});

it.each([
    [10, [3, 2, 3], 0, 0, 2],
    [48, [4, 5, 6], 3, 1, 0]
])('第 %i 案同印另一手，停剑蓄力或多分护体但少斩一剑', (id, dice, hits, loss, bonus) => {
    const { state, level } = setup({ ...encounters.find(e => e.id === id), dice });
    const rules = new TurnSystem(state);
    expect(rules.beginAdventurerPhase()).toBe(true);
    const [near] = level.sigils;
    const path = rules.findPathTo(near.x, near.y);
    expect(rules.spendFootwork(path.cost)).toBe(true);
    Object.assign(state.player, near);
    for (let i = 0; i < hits; i++) expect(rules.attackMonster('m4')).toBe(true);
    expect(rules.calculateThreatPreview().predictedDamage).toBe(loss);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(6 - loss);
    expect(state.turnBonus?.attack || 0).toBe(bonus);
});
