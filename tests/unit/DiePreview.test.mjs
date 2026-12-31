// @vitest-environment node
import { describe, it, expect, assert, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { newPractice, practiceHint } from '../../js/Practice.js';
import { Renderer } from '../../js/render/Renderer.js';
import Main from '../../js/main.js';

const keys = ['footwork', 'subjugation', 'goldenBell', 'range'];
const values = ['footworkTotal', 'subjugationTotal', 'goldenBellTotal', 'range'];

function board(id = 0, rolls = [6, 4, 1], order = []) {
    const state = new GameState();
    const level = id ? getCaseBoard(id, 1) : LevelData[0];
    Object.assign(state, { phase: 'energy', caseId: id || null, walls: level.walls,
        monsters: level.monsters.map(m => ({ ...m })), sigils: level.sigils });
    Object.assign(state.player, level.playerStart, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2
    });
    state.energyDice = rolls.map((value, index) => ({
        id: 'd' + index, value, assignedTo: order[index] || null
    }));
    const rules = new TurnSystem(state);
    state.turnSystem = rules;
    rules.recomputeAllocations();
    rules.updateMonsterIntents();
    return state;
}

// 对照实际逐颗落骰、重算仇恨的结果。可放符箓时也保留不动用技能的解。
function actualOutcomes(rules) {
    const { state } = rules;
    const pending = state.energyDice.find(d => !d.assignedTo);
    if (!pending) return [state.threatPreview];
    const forecasts = [];
    for (const key of keys) {
        if (!rules.assignDieToSlot(pending.id, key)) continue;
        forecasts.push(...actualOutcomes(rules));
        pending.assignedTo = null;
    }
    return forecasts;
}

describe('配骰前看代价与收益', () => {
    it('点六只试算，不消耗骰、改动金框、触发事件或重复寻路', () => {
        const state = board();
        const rules = state.turnSystem;
        const old = state.threatPreview;
        rules.setLandingPreview(rules.allocationMoves[0]);
        const landing = rules.plannedLanding;
        rules.eventBus = { emit: vi.fn() };
        expect(rules.diePreview).toBeNull();
        state.ui.selectedDiceId = 'd0';
        const choices = rules.diePreview;
        expect(choices.slots.goldenBell).toMatchObject({ total: 7, loss: 1, defense: 7 });
        expect(choices.slots.subjugation).toMatchObject({ total: 7, threshold: 4, hits: 0 });
        expect(choices.slots.footwork.moves).toBe(rules.findReachableTiles(7).length);
        expect(choices.slots.range).toBeUndefined();
        expect(rules.diePreview).toBe(choices);
        expect(rules.eventBus.emit).not.toHaveBeenCalled();
        expect(state.threatPreview).toBe(old);
        expect(rules.plannedLanding).toBe(landing);
        expect(state.turn.goldenBellTotal).toBe(1);
        expect(state.energyDice.every(die => !die.assignedTo)).toBe(true);
        rules.assignOrSwapDie('d1', 'footwork');
        expect(rules.diePreview).not.toBe(choices);
        state.ui.selectedDiceId = null;
        expect(rules.diePreview).toBeNull();
    });

    it('拖动已配骰，清楚显示互换后原地收剑的代价；空槽与替换分开', () => {
        const state = board(0, [6, 4, 1], ['goldenBell', null, 'footwork']);
        state.ui.draggingDiceId = 'd0';
        state.ui.selectedDiceId = 'd1';
        const { slots, die } = state.turnSystem.diePreview;
        expect(die.id).toBe('d0');
        expect(slots.footwork).toMatchObject({ total: 7, returned: 1, defense: 2, loss: 4 });
        expect(slots.subjugation).toMatchObject({ total: 7, returned: 0, defense: 5, loss: 1 });
        expect(slots.goldenBell).toBeUndefined();
        state.ui.draggingDiceId = null;
        expect(state.turnSystem.diePreview.slots.goldenBell).toMatchObject({ total: 5, returned: 6, loss: 1 });
        state.phase = 'adventurer';
        expect(state.turnSystem.diePreview).toBeNull();
    });

    it('覆盖十二种地印、基础强化、金骰与符箓，和真正放入的结果一致', () => {
        for (let id = 1; id < 49; id += 4) {
            for (const order of [keys.slice(0, 3), ['range', 'goldenBell', 'footwork'], []]) {
                for (let hand = 0; hand < 3; hand++) {
                    for (let i = 0; i < keys.length; i++) {
                        const state = board(id, [2, 5, 6], order);
                        const rules = state.turnSystem;
                        state.player.class = 'maoshanDaoist';
                        const seal = state.sigils[0];
                        Object.assign(state.player, { x: seal.x, y: seal.y, hp: 2, baseAttack: 2 });
                        state.turnBonus = { speed: 1, attack: 1, range: 1 };
                        state.energyDice[0].isSaved = true;
                        state.ui.draggingDiceId = 'd' + hand;
                        rules.recomputeAllocations();
                        rules.updateMonsterIntents();
                        const key = keys[i];
                        const projected = rules.diePreview.slots[key];
                        if (order[hand] === key) {
                            assert.isUndefined(projected);
                            continue;
                        }
                        assert.isTrue(rules.assignOrSwapDie('d' + hand, key));
                        assert.equal(projected.total, state.turn[values[i]]);
                        const outcomes = actualOutcomes(rules);
                        const losses = outcomes.map(t => t.predictedDamage);
                        const guards = outcomes.map(t => t.defense);
                        assert.equal(projected.loss, Math.max(...losses));
                        assert.equal(projected.bestLoss, Math.min(...losses));
                        assert.equal(projected.defense, Math.min(...guards));
                        assert.equal(projected.highest, Math.max(...guards));
                    }
                }
            }
        }
    });
});

function screen(state) {
    const words = [];
    const ctx = new Proxy({
        fillText: (value, x, y, width) => words.push({ value, x, y, width, font: ctx.font }),
        createLinearGradient: () => ({ addColorStop() {} })
    }, { get: (obj, key) => obj[key] ?? (() => {}) });
    const game = Object.assign(Object.create(Main.prototype), { gameState: state, turnSystem: state.turnSystem });
    game.updateUiLayout();
    const renderer = new Renderer({ getContext: () => ctx }, state, 2, 390, 844);
    renderer.drawUI(null);
    return { words, text: words.map(word => word.value) };
}

it('第一手先拿 1 点走路，两种补法都只损 1。其余骰面可能致命时明确区间', () => {
    const state = board(0, [1, 6, 4]);
    Object.assign(state.ui, { draggingDiceId: 'd0', hoveredSlot: 'footwork' });
    expect(screen(state).text).toEqual(expect.arrayContaining(['试放轻功 · 护体 5–7', '原地收剑损 1']));
    const other = board(0, [4, 6, 1]);
    other.player.hp = 4;
    Object.assign(other.ui, { draggingDiceId: 'd0', hoveredSlot: 'footwork' });
    expect(screen(other).text).toContain('原地损1–4·或致命');
    other.player.class = 'maoshanDaoist';
    other.revisit = {};
    other.turnSystem.updateMonsterIntents();
    expect(other.turnSystem.diePreview.slots.footwork.defense).toBe(2);
    other.revisit = null;
    other.turnSystem.updateMonsterIntents();
    expect(other.turnSystem.diePreview.slots.footwork.defense).toBe(1);
});

it('第20案在秤印上拿6点护体，余骰5与1必然失衡。松手前后都不能报免伤', () => {
    const state = board(20);
    const rules = state.turnSystem;
    rules.startTurn();
    function reveal(roll) {
        rules.rollEnergyDice(false, roll);
        rules.recomputeAllocations();
        state.rollEndTime = 0;
        rules.update();
    }
    reveal([4, 3, 6]);
    keys.slice(0, 3).forEach((key, i) => rules.assignDieToSlot('d' + (i + 1), key));
    expect(rules.beginAdventurerPhase()).toBe(true);
    const { x, y } = state.sigils[0];
    expect(rules.spendFootwork(rules.findPathTo(x, y).cost)).toBe(true);
    Object.assign(state.player, { x, y });
    rules.updateMonsterIntents();
    expect(rules.executeEndTurn()).toBe(true);
    reveal([6, 5, 1]);
    state.ui.selectedDiceId = 'd1';
    expect(screen(state).text).toContain('原地损1');
    state.ui.selectedDiceId = null;
    rules.assignDieToSlot('d1', 'goldenBell');
    const waiting = screen(state).text;
    expect(waiting).toContain('配齐后损1');
    expect(waiting.join(' ')).toContain('原地在印上 · 配齐再看印效');
    expect(actualOutcomes(rules).map(result => result.predictedDamage)).toEqual([1, 1]);
});

it('手机端只在拿骰时显示可能值，松手前能读到被换出的骰与损伤', () => {
    const state = board();
    state.ui.selectedDiceId = 'd0';
    const { words, text } = screen(state);
    expect(text).toEqual(expect.arrayContaining(['原地损1', '可破防4', '11个落点']));
    expect(words.filter(w => w.value === '→')).toHaveLength(3);
    expect(words.find(w => w.value === '结束回合').font).toContain('36px');
    state.ui.selectedDiceId = null;
    expect(screen(state).text).not.toContain('→');
    state.turnSystem.assignOrSwapDie('d2', 'footwork');
    state.turnSystem.assignOrSwapDie('d0', 'goldenBell');
    Object.assign(state.ui, { draggingDiceId: 'd0', hoveredSlot: 'footwork', dragX: 114, dragY: 1070 });
    const exchange = screen(state).text;
    expect(exchange).toEqual(expect.arrayContaining(['松手后1点回护体', '试放轻功 · 护体 2', '原地收剑损 4']));
    expect(exchange.filter(t => t === '→')).toHaveLength(1);
});

it('预演会变差时并排标明原地与换后，避免把致命当成当前配法', () => {
    const state = board(0, [1, 4, 2], [null, 'goldenBell', null]);
    state.player.hp = 4;
    state.player.baseDefense = 2;
    state.monsters[0].attack = 9;
    state.turnSystem.recomputeAllocations();
    state.turnSystem.updateMonsterIntents();
    state.ui.selectedDiceId = 'd0';
    expect(screen(state).text).toEqual(expect.arrayContaining(['原地护体6 · 损2', '换成3 · 致命']));
});

it('首轮练习仅试算金框所指的槽，未指到的槽不抢提示', () => {
    const state = board();
    state.stats.turnsTaken = 1;
    state.practice = newPractice(state);
    state.ui.selectedDiceId = 'd0';
    expect(practiceHint(state).target).toBe('slot:goldenBell');
    const { text } = screen(state);
    expect(text).toContain('原地损1');
    expect(text.filter(t => t === '→')).toHaveLength(1);
    expect(text).not.toContain('可破防4');
});

it('保留引路人、未取证的最后一妖，不能借它们报可出剑', () => {
    const state = board();
    state.monsters[0].hp = 0;
    Object.assign(state.monsters[1], { x: 0, y: 4, hp: 1 });
    state.ui.selectedDiceId = 'd0';
    state.riddle = { kind: 'escort' };
    expect(state.turnSystem.diePreview.slots.subjugation).toMatchObject({ hits: 0, threshold: 0 });
    state.riddle = null;
    state.revisit = { index: 0 };
    state.turnSystem.updateMonsterIntents();
    expect(state.turnSystem.diePreview.slots.subjugation).toMatchObject({ hits: 0, threshold: 0 });
    state.evidence = { taken: true };
    state.turnSystem.updateMonsterIntents();
    expect(state.turnSystem.diePreview.slots.subjugation).toMatchObject({ hits: 1, threshold: 4 });
});

it('练习第一手能比较两个落点，接下来两手均只计算能点到的向上一格', () => {
    const state = board();
    state.practice = newPractice(state);
    const rules = state.turnSystem;
    rules.startTurn();
    for (let round = 1; round <= 3; round++) {
        state.rollEndTime = 0;
        rules.update();
        rules.assignDieToSlot('d1', 'goldenBell');
        rules.assignDieToSlot('d2', 'subjugation');
        state.ui.selectedDiceId = 'd3';
        const expected = round === 1 ? 2 : 1;
        expect(rules.diePreview.slots.footwork.moves).toBe(expected);
        expect(screen(state).text).toContain(`${expected}个落点`);
        state.ui.selectedDiceId = null;
        rules.assignDieToSlot('d3', 'footwork');
        if (round === 3) break;
        expect(rules.beginAdventurerPhase()).toBe(true);
        const step = rules.findPathTo(0, 5 - round);
        expect(rules.spendFootwork(step.cost)).toBe(true);
        Object.assign(state.player, { x: step.x, y: step.y });
        rules.updateMonsterIntents();
        if (round === 2) expect(rules.attackMonster('m1')).toBe(true);
        expect(rules.executeEndTurn()).toBe(true);
    }
});
