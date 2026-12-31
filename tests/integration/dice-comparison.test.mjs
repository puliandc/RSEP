import { describe, expect, test } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { diceAdvice } from '../../js/DiceAdvice.js';
import { rewardAdvice } from '../../js/RewardAdvice.js';

function firstTurn(values, classId = 'swordMaster', level = LevelData[0]) {
    const state = new GameState();
    Object.assign(state.player, level.playerStart, {
        class: classId, baseSpeed: 1, baseDefense: 1, baseAttack: 1, baseRange: 2
    });
    state.monsters = level.monsters.map(monster => ({ ...monster }));
    state.walls = level.walls;
    state.energyDice = values.map((value, i) => ({ id: 'd' + (i + 1), value, assignedTo: null }));
    return new TurnSystem(state);
}

const slots = ts => ts.state.energyDice.map(die => die.assignedTo);

describe('一键试配', () => {
    test('首按推荐，再按改变实际槽值，再按还原；行动需另行确认', () => {
        const ts = firstTurn([6, 3, 1]);
        ts.autoAssignDice();
        const recommended = slots(ts);
        const moves = ts.allocationMoves.length;
        expect(recommended).toEqual(['goldenBell', 'subjugation', 'footwork']);
        ts.autoAssignDice();
        expect(slots(ts)).toEqual(['footwork', 'subjugation', 'goldenBell']);
        expect(ts.allocationMoves.length).toBeGreaterThan(moves);
        expect(ts.state.phase).toBe('energy');
        ts.autoAssignDice();
        expect(slots(ts)).toEqual(recommended);
        expect(ts.beginAdventurerPhase()).toBe(true);
        expect(ts.autoAssignDice()).toBe(false);
    });

    test('三骰同点时重复点击不切换', () => {
        const ts = firstTurn([3, 3, 3]);
        ts.autoAssignDice();
        const initial = slots(ts);
        expect(ts.diceComparison.alternate).toBeNull();
        ts.autoAssignDice();
        expect(slots(ts)).toEqual(initial);
    });

    test('手动交换和新一手重置试配', () => {
        const ts = firstTurn([6, 3, 1]);
        ts.autoAssignDice();
        ts.autoAssignDice();
        expect(ts.assignOrSwapDie('d2', 'footwork')).toBe(true);
        expect(ts.diceComparison).toBeNull();
        ts.autoAssignDice();
        expect(slots(ts)).toEqual(['goldenBell', 'subjugation', 'footwork']);
        ts.rollEnergyDice();
        expect(ts.diceComparison).toBeNull();
    });

    test('茅山射程骰在两套配法间固定，确认时才消耗符箓', () => {
        const ts = firstTurn([6, 3, 1], 'maoshanDaoist');
        expect(ts.assignDieToSlot('d2', 'range')).toBe(true);
        ts.autoAssignDice();
        const initial = slots(ts);
        ts.autoAssignDice();
        expect(slots(ts)).not.toEqual(initial);
        expect(slots(ts)[1]).toBe('range');
        expect(ts.state.levelSkillUsed).toBe(false);
        expect(ts.beginAdventurerPhase()).toBe(true);
        expect(ts.state.levelSkillUsed).toBe(true);
    });
});

function secondFloor(values) {
    const rules = firstTurn(values, 'swordMaster', LevelData[1]);
    rules.state.player.baseDefense = 2;
    return rules;
}

describe('一键试配的连斩', () => {
    test('古祠强化护体后，345 能移步连斩飞头两剑并免伤', () => {
        const rules = secondFloor([3, 4, 5]);
        rules.autoAssignDice();
        expect(rules.state.dice).toMatchObject({ speed: 3, attack: 5, defense: 4 });
        const { primaryStrike } = rules.diceComparison;
        expect(primaryStrike).toMatchObject({ hits: 2, tier: 1, afterLoss: 0, monster: { id: 'm1', hp: 3 } });
        expect(rules.plannedLanding).toMatchObject({ x: 5, y: 3, threat: { predictedDamage: 0 } });
        expect(rules.beginAdventurerPhase()).toBe(true);
        const path = rules.findPathTo(5, 3);
        expect(rules.spendFootwork(path.cost)).toBe(true);
        Object.assign(rules.state.player, { x: path.x, y: path.y });
        expect(rules.attackMonster('m1')).toBe(true);
        expect(rules.attackMonster('m1')).toBe(true);
        expect(rules.attackMonster('m1')).toBe(false);
        expect(rules.executeEndTurn()).toBe(true);
        expect(rules.state.player.hp).toBe(6);
    });

    test('覆盖第二层 216 组首骰，能在 (5,3) 免伤连斩的 50 组均有对应建议', () => {
        const possible = [];
        const recommended = [];
        for (let i = 0; i < 216; i++) {
            const values = [i % 6, Math.floor(i / 6) % 6, Math.floor(i / 36)].map(n => n + 1);
            // 该格直走两步耗 4，挡住单只飞头需护体 6，斩两剑耗 6 点降伏。
            // 扣除轻功 1、护体 2、降伏 1，三颗骰分别至少要 3、4、5 点。
            const [small, middle, large] = [...values].sort((a, b) => a - b);
            if (small >= 3 && middle >= 4 && large >= 5) possible.push(values.join(''));
            const rules = secondFloor(values);
            rules.autoAssignDice();
            const { primaryStrike, strike } = rules.diceComparison;
            if ([primaryStrike, strike].some(plan => plan?.hits === 2 && plan.loss === 0)) {
                recommended.push(values.join(''));
            }
        }
        expect(possible).toHaveLength(50);
        expect(recommended).toEqual(possible);
    });

    test('同为破防，335 仍优先免伤一剑，不能为了两剑多损道行', () => {
        const rules = secondFloor([3, 3, 5]);
        rules.autoAssignDice();
        const { primaryStrike, strike } = rules.diceComparison;
        expect(primaryStrike || strike).toMatchObject({ tier: 1, hits: 1, loss: 0 });
    });

    test('高降伏按目标血量封顶，优先斩杀，再比较同一格不同目标的剑数', () => {
        const rules = firstTurn([6, 6, 6]);
        const { state } = rules;
        state.player.baseAttack = 6;
        const [weak, strong] = state.monsters;
        Object.assign(weak, { x: 1, y: 5, hp: 1 });
        Object.assign(strong, { x: 0, y: 4, hp: 4 });
        rules.autoAssignDice();
        expect(rules.diceComparison.primaryStrike).toMatchObject({ monster: { id: 'm1' }, hits: 1, tier: 2 });
        strong.hp = 2;
        rules.recomputeAllocations();
        rules.autoAssignDice();
        expect(rules.diceComparison.primaryStrike).toMatchObject({ monster: { id: 'm2' }, hits: 2, tier: 2 });
        expect(state.monsters).toEqual([weak, strong]);
    });

    test('守灯不试配，不将引路人列为连斩目标', () => {
        const rules = firstTurn([6, 6, 6]);
        rules.state.riddle = { kind: 'spare' };
        Object.assign(rules.state.monsters[1], { x: 0, y: 4, hp: 1 });
        expect(rules.autoAssignDice()).toBe(false);
        const result = diceAdvice(rules);
        expect(result.primaryIntent).toBeNull();
        expect(result.alternateIntent).toBeNull();
        expect(result.strike).toBeUndefined();
        expect(slots(rules)).toEqual([null, null, null]);
    });
});

function scorpionTurn(turn) {
    const rules = firstTurn(turn === 3 ? [4, 1, 3] : [5, 5, 1]);
    const { player, monsters } = rules.state;
    Object.assign(player, { hp: 5, x: turn === 3 ? 0 : 1, y: 2 });
    Object.assign(monsters[0], { x: 3, y: 2, hp: turn === 3 ? 1 : 0 });
    Object.assign(monsters[1], turn === 3 ? { x: 3, y: 3 } : { x: 4, y: 4 });
    return rules;
}

describe('同损攻势与收剑预伤', () => {
    test.each([
        [3, 1, 'm1', 1, 3, 4],
        [4, 2, 'm2', 0, 5, 5]
    ])('第 %i 回合优先能出剑的落点，切回原地守势后可恢复', (turn, x, id, loss, attack, defense) => {
        const rules = scorpionTurn(turn);
        const { state } = rules;
        const before = structuredClone(state.monsters);
        rules.autoAssignDice();
        const { primaryStrike, alternateIntent } = rules.diceComparison;
        expect(primaryStrike).toMatchObject({ loss, afterLoss: 0, monster: { id }, hits: 1 });
        expect(state.dice).toMatchObject({ speed: 1, attack, defense });
        expect(rules.plannedLanding).toMatchObject({ x, y: 2, threat: { predictedDamage: loss } });
        expect(alternateIntent).toBe('guard');
        rules.autoAssignDice();
        expect(rules.plannedLanding).toBeNull();
        expect(state.threatPreview.predictedDamage).toBe(loss);
        rules.autoAssignDice();
        expect(state.monsters).toEqual(before);
        expect(state.player.hp).toBe(5);
        expect(rules.beginAdventurerPhase()).toBe(true);
        expect(rules.spendFootwork(rules.findPathTo(x, 2).cost)).toBe(true);
        Object.assign(state.player, { x, y: 2 });
        expect(rules.calculateThreatPreview().predictedDamage).toBe(loss);
        expect(rules.attackMonster(id)).toBe(true);
        expect(rules.calculateThreatPreview().predictedDamage).toBe(primaryStrike.afterLoss);
        expect(rules.executeEndTurn()).toBe(true);
        expect(state.player.hp).toBe(5);
    });

    test('同损时先保留手选金框，另一套仍可斩蝎', () => {
        const rules = scorpionTurn(3);
        rules.assignDieToSlot('d2', 'footwork');
        rules.setLandingPreview({ x: 0, y: 3 });
        expect(rules.plannedLanding).toMatchObject({ x: 0, y: 3 });
        rules.autoAssignDice();
        expect(rules.plannedLanding).toMatchObject({ x: 0, y: 3 });
        expect(rules.diceComparison.primaryIntent).toBe('guard');
        rules.autoAssignDice();
        expect(rules.diceComparison.strike).toMatchObject({ loss: 1, afterLoss: 0, tier: 2 });
        expect(rules.plannedLanding).toMatchObject({ x: 1, y: 2 });
    });

    test('秤印进退各耗两点，退回时两项恰好都用完，护体恢复', () => {
        const rules = firstTurn([3, 3, 2]);
        const { state } = rules;
        state.caseId = 17;
        state.sigils = [{ x: 0, y: 5 }];
        state.monsters = [{ ...state.monsters[0], x: 1, y: 5 }];
        rules.autoAssignDice();
        expect(rules.shownStrike).toMatchObject({
            loss: 1, afterLoss: 0, tile: { x: 0, y: 4, cost: 2 }, retreat: { x: 0, y: 5, cost: 2 }
        });
        expect(rules.beginAdventurerPhase()).toBe(true);
        expect(rules.spendFootwork(2)).toBe(true);
        state.player.y = 4;
        expect(rules.attackMonster('m1')).toBe(true);
        expect(state.selectedTile.threat).toMatchObject({ sigil: '护体+2', predictedDamage: 0 });
        expect(rules.spendFootwork(2)).toBe(true);
        state.player.y = 5;
        expect(state.turn).toMatchObject({ footworkRemaining: 0, subjugationRemaining: 0 });
        expect(rules.executeEndTurn()).toBe(true);
        expect(state.player.hp).toBe(6);
    });

    test('秤印依靠余点，轻功不够往返且出剑会丢护体时优先守势', () => {
        const rules = firstTurn([3, 2, 2]);
        const { state } = rules;
        state.caseId = 17;
        state.sigils = [{ x: 0, y: 5 }];
        state.monsters = [{ ...state.monsters[0], x: 1, y: 5 }];
        rules.autoAssignDice();
        expect(rules.diceComparison.primaryIntent).toBe('guard');
        expect(state.threatPreview.predictedDamage).toBe(0);
        rules.autoAssignDice();
        const { strike } = rules.diceComparison;
        expect(strike).toMatchObject({ loss: 0, afterLoss: 1, hits: 1 });
        expect(rules.beginAdventurerPhase()).toBe(true);
        expect(rules.attackMonster('m1')).toBe(true);
        expect(rules.calculateThreatPreview().predictedDamage).toBe(strike.afterLoss);
    });
});

describe('只剩一道行时仍有斩后生路', () => {
    test.each([
        [4, 3, [3, 2, 1], { x: 4, y: 0, cost: 2 }],
        [13, 5, [3, 3, 3], null]
    ])('第 %i 案 %i 层，保留首配最低预伤，备选两剑斩纸人可活', (caseId, floor, values, landing) => {
        const board = getCaseBoard(caseId, floor);
        const rules = firstTurn(values, 'swordMaster', board);
        const { state } = rules;
        Object.assign(state, {
            caseId, levelIndex: floor, sigils: board.sigils, turnSystem: rules,
            checkpoint: { hp: 1, rerollUsed: false }, rewardVideoAvailable: true
        });
        state.player.hp = 1;
        if (caseId === 13) {
            // 入口对纸人的斜线被墙挡住，走到墙右侧才能原地连斩。
            Object.assign(state.player, { x: 5, y: 4 });
            state.monsters[0].x = 1;
        }
        rules.autoAssignDice();
        const plan = rules.diceComparison;
        expect(plan.primaryLoss).toBe(1);
        expect(plan.primaryStrike?.afterLoss ?? plan.primaryLoss).toBe(1);
        expect(plan.strike).toMatchObject({
            monster: { id: 'm3' }, tier: 2, hits: 2, loss: 2, afterLoss: 0
        });
        expect(plan.alternateLanding).toEqual(landing);
        expect(plan.alternateIntent).toBe('strike');
        if (caseId === 13) {
            expect(plan.alternate).toEqual(plan.recommended);
            expect(plan.gain).toBeNull();
        }
        expect(rewardAdvice(state, 'reroll')).toMatchObject({ hopeless: false, highlight: false });
        rules.autoAssignDice();
        expect(plan.showingAlternate).toBe(true);
        rules.autoAssignDice();
        expect(plan.showingAlternate).toBe(false);
        expect(rules.plannedLanding).toMatchObject(plan.primaryLanding);
        rules.autoAssignDice();
        expect(rules.beginAdventurerPhase()).toBe(true);
        if (landing) {
            expect(rules.spendFootwork(rules.findPathTo(landing.x, landing.y).cost)).toBe(true);
            Object.assign(state.player, { x: landing.x, y: landing.y });
        }
        expect(rules.calculateThreatPreview().predictedDamage).toBe(2);
        expect(rules.attackMonster('m3')).toBe(true);
        expect(rules.attackMonster('m3')).toBe(true);
        expect(rules.executeEndTurn()).toBe(true);
        expect(state.player.hp).toBe(1);
    });

    test('秤印只斩一剑才留够护体，备选不得建议用尽降伏', () => {
        const rules = firstTurn([3, 3, 3], 'swordMaster', LevelData[1]);
        const { state } = rules;
        state.caseId = 17;
        state.walls = [];
        Object.assign(state.player, { hp: 1, baseAttack: 3 });
        state.sigils = [{ x: 5, y: 5 }];
        state.monsters = [{ ...state.monsters[0], x: 4, y: 5 }];
        rules.autoAssignDice();
        const plan = rules.diceComparison;
        expect(plan.primaryStrike).toMatchObject({ hits: 2, afterLoss: 1 });
        expect(plan.strike).toMatchObject({ hits: 1, loss: 1, afterLoss: 0 });
        rules.autoAssignDice();
        expect(rules.beginAdventurerPhase()).toBe(true);
        expect(rules.attackMonster('m1')).toBe(true);
        expect(rules.calculateThreatPreview().predictedDamage).toBe(0);
        expect(rules.attackMonster('m1')).toBe(true);
        expect(rules.calculateThreatPreview().predictedDamage).toBe(1);
    });

    test('重访未取证时，即使斩最后一妖能免伤，也不能推荐误杀', () => {
        const rules = firstTurn([3, 3, 3]);
        const { state } = rules;
        state.revisit = true;
        state.evidence = { x: 5, y: 0, taken: false };
        state.player.hp = 1;
        state.monsters = [{ ...state.monsters[0], hp: 1, x: 1, y: 5 }];
        rules.recomputeAllocations();
        const plan = diceAdvice(rules);
        expect(plan.primaryLoss).toBe(1);
        expect(plan.primaryStrike).toBeNull();
        expect(plan.strike).toBeUndefined();
        state.evidence.taken = true;
        expect(diceAdvice(rules).primaryStrike).toMatchObject({ tier: 2, hits: 1, afterLoss: 0 });
    });
});
