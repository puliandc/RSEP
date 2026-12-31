// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { slainSolution } from '../../js/levels/LanternTrials.js';
import { createRiddleGuide, guideStep } from '../../js/RiddleGuide.js';
import { riddleGoal } from '../../js/RiddleGoal.js';
import { riddleCue } from '../../js/render/RiddleCue.js';
import { drawTurnSummary } from '../../js/render/Tactics.js';
import { Renderer } from '../../js/render/Renderer.js';

function start(riddle, solution = riddle.solution, branch = 'keep') {
    const state = new GameState();
    const { speed, attack, defense, range } = riddle.stats;
    Object.assign(state.player, riddle.playerStart, {
        hp: riddle.hp, class: 'swordMaster', baseSpeed: speed, baseAttack: attack, baseDefense: defense, baseRange: range
    });
    Object.assign(state, {
        riddle, grid: riddle.gridSize, walls: riddle.walls, monsters: riddle.monsters.map(m => ({ ...m }))
    });
    state.ui.riddleGuide = createRiddleGuide(riddle, solution, branch);
    const rules = new TurnSystem(state);
    rules.startTurn();
    return rules;
}

function energy(rules) {
    rules.state.rollEndTime = 0;
    rules.update();
    assert.equal(rules.state.phase, 'energy');
}

function allocate(rules, dice) {
    const slots = ['footwork', 'subjugation', 'goldenBell'];
    dice.forEach((value, index) => {
        const die = rules.state.energyDice.find(d => d.value === value && !d.assignedTo);
        assert.ok(die && rules.assignDieToSlot(die.id, slots[index]));
    });
}

function move(rules, { x, y }) {
    const path = rules.findPathTo(x, y);
    assert.ok(path && rules.spendFootwork(path.cost));
    Object.assign(rules.state.player, { x, y });
    rules.updateMonsterIntents();
}

function reachLastTurn(riddle, solution) {
    const rules = start(riddle, solution, 'slay');
    for (const { dice, steps } of solution.slice(0, -1)) {
        energy(rules);
        allocate(rules, dice);
        assert.ok(rules.beginAdventurerPhase());
        for (const step of steps) {
            if (step.attack) assert.ok(rules.attackMonster(step.attack));
            else move(rules, step);
        }
        assert.ok(rules.executeEndTurn());
    }
    energy(rules);
    return rules;
}

function replay(riddle, solution, branch) {
    const rules = start(riddle, solution, branch);
    const { state } = rules;
    assert.equal(state.ui.riddleGuide.id, riddle.id);
    assert.equal(state.ui.riddleGuide.branch, branch);
    for (const { dice, steps } of solution) {
        const message = riddle.id + '/' + branch + '/' + state.stats.turnsTaken;
        assert.equal(guideStep(state).kind, 'wait', message);
        energy(rules);
        assert.deepEqual(guideStep(state), { kind: 'dice', dice }, message);
        allocate(rules, dice);
        assert.equal(guideStep(state).kind, !steps.length ? 'end' : steps[0].attack ? 'attack' : 'move', message);
        assert.ok(rules.beginAdventurerPhase());
        for (const step of steps) {
            if (step.attack) {
                const { x, y } = state.monsters.find(m => m.id === step.attack);
                assert.deepEqual(guideStep(state), { kind: 'attack', monsterId: step.attack, x, y, dice }, message);
                assert.ok(rules.attackMonster(step.attack));
            } else {
                assert.deepEqual(guideStep(state), { kind: 'move', x: step.x, y: step.y, dice }, message);
                move(rules, step);
            }
        }
        assert.deepEqual(guideStep(state), { kind: 'end', dice }, message);
        assert.ok(rules.executeEndTurn());
    }
    assert.equal(state.phase, 'riddle_win');
    assert.equal(guideStep(state), null);
}

it('用正式战斗校对全册每一步，包含斩解、第 632 题的空回合与轮中击杀后可达的新格子', () => {
    let count = 0;
    for (let id = 1; id <= 768; id++) {
        const riddle = getRiddle(id);
        replay(riddle, riddle.solution, 'keep');
        count++;
        const slay = slainSolution(riddle);
        if (slay) {
            replay(riddle, slay, 'slay');
            expect(slay).toEqual(slainSolution(riddle));
            count++;
        }
        assert.deepEqual(riddle, getRiddle(id));
    }
    expect(count).toBe(817);
}, 15000);

it('第 414 题同一配骰、同一落脚点，留白狐要刺蝎，斩白狐却要改目标', () => {
    const trial = getRiddle(414);
    const rules = start(trial);
    const { state } = rules;
    energy(rules);
    allocate(rules, [1, 3, 2]);
    rules.beginAdventurerPhase();
    move(rules, { x: 1, y: 4 });
    expect(guideStep(state)).toMatchObject({ kind: 'attack', monsterId: 'm1', x: 3, y: 5 });
    state.ui.riddleGuide = createRiddleGuide(trial, slainSolution(trial), 'slay');
    expect(guideStep(state)).toMatchObject({ kind: 'attack', monsterId: 'm3', x: 3, y: 4 });
    rules.attackMonster('m1');
    expect(guideStep(state)).toMatchObject({ kind: 'off', reason: 'board' });
});

it('第 386 题前两轮同行，末轮改看留解时需要重配，拔剑后切回斩解不误报可出剑', () => {
    const trial = getRiddle(386);
    const rules = reachLastTurn(trial, slainSolution(trial));
    const { state } = rules;
    const slay = state.ui.riddleGuide;
    expect(guideStep(state)).toEqual({ kind: 'dice', dice: [4, 3, 2] });
    allocate(rules, [4, 3, 2]);
    expect(guideStep(state)).toEqual(slay.turns.at(-1).frames[0].action);
    state.ui.riddleGuide = createRiddleGuide(trial, trial.solution, 'keep');
    expect(guideStep(state)).toEqual({ kind: 'dice', dice: [4, 2, 3] });
    const die = state.energyDice.find(d => d.value === 2);
    assert.ok(rules.assignOrSwapDie(die.id, 'subjugation'));
    assert.ok(rules.beginAdventurerPhase());
    expect(guideStep(state)).toMatchObject({ kind: 'move', ...trial.lamp });
    state.ui.riddleGuide = slay;
    expect(guideStep(state)).toMatchObject({ kind: 'off', reason: 'dice' });
});

it('第 396 题斩解站上灯后未必能活，仍须出剑', () => {
    const riddle = getRiddle(396);
    const slay = slainSolution(riddle);
    const rules = reachLastTurn(riddle, slay);
    const { state } = rules;
    allocate(rules, [2, 3, 1]);
    assert.ok(rules.beginAdventurerPhase());
    move(rules, riddle.lamp);
    expect(riddleGoal(state).ready).toBe(true);
    expect(state.threatPreview.predictedDamage).toBeGreaterThanOrEqual(state.player.hp);
    expect(guideStep(state)).toMatchObject({ kind: 'attack', monsterId: 'm3' });
    rules.attackMonster('m3');
    expect(guideStep(state).kind).toBe('end');
});

it('第 22 题连刺与原格移步分清先后，在动画完成前等待，绘制查询不寻路或改变棋盘', () => {
    const rules = start(getRiddle(22));
    const { state } = rules;
    energy(rules);
    allocate(rules, [1, 5, 2]);
    rules.beginAdventurerPhase();
    const [chief] = state.monsters;
    rules.attackMonster(chief.id);
    expect(guideStep(state)).toMatchObject({ kind: 'attack', monsterId: chief.id });
    rules.attackMonster(chief.id);
    state.animationManager = { animations: [{ fadingTarget: chief }] };
    expect(guideStep(state).kind).toBe('wait');
    state.animationManager.animations = [];
    const search = vi.spyOn(TurnSystem.prototype, 'findReachableTiles');
    try {
        const snapshot = structuredClone(state);
        for (let i = 0; i < 5; i++) expect(guideStep(state)).toMatchObject({ kind: 'move', x: 5, y: 4 });
        expect(search).not.toHaveBeenCalled();
        expect(state).toEqual(snapshot);
    } finally {
        search.mockRestore();
    }
    state.player.isMoving = true;
    expect(guideStep(state).kind).toBe('wait');
    state.player.isMoving = false;
    move(rules, chief);
    expect(guideStep(state).kind).toBe('end');
    state.phase = 'monster_move';
    expect(guideStep(state).kind).toBe('wait');
});

it('配错时允许改槽，锁定后报错。血量、敌位或敌血偏离不再给危险指令，恢复局面可接续', () => {
    const rules = start(getRiddle(6));
    const { state } = rules;
    energy(rules);
    const { dice } = guideStep(state);
    state.player.hp = 1;
    expect(guideStep(state).reason).toBe('hp');
    for (const hp of [2, 4]) {
        state.player.hp = hp;
        expect(guideStep(state).kind).toBe('dice');
    }
    const [enemy] = state.monsters;
    enemy.x++;
    expect(guideStep(state).reason).toBe('board');
    enemy.x--;
    enemy.hp--;
    expect(guideStep(state).reason).toBe('board');
    enemy.hp++;
    allocate(rules, [dice[1], dice[0], dice[2]]);
    expect(guideStep(state).kind).toBe('dice');
    rules.beginAdventurerPhase();
    expect(guideStep(state)).toEqual({ kind: 'off', reason: 'dice', dice });
    state.riddle = getRiddle(7);
    expect(guideStep(state)).toBeNull();
    state.ui.riddleGuide = null;
    expect(guideStep(state)).toBeNull();
});

it('按墙位绕行，保留后续走打走整段预算，余点不足时不指向走不完的路线', () => {
    for (const id of [8, 17]) {
        const rules = start(getRiddle(id));
        const { state } = rules;
        energy(rules);
        allocate(rules, guideStep(state).dice);
        rules.beginAdventurerPhase();
        const first = guideStep(state);
        expect(first.kind).toBe('move');
        expect(rules.findPathTo(first.x, first.y).cost).toBe(id === 8 ? 7 : 5);
        state.turn.footworkRemaining = 6;
        expect(guideStep(state)).toMatchObject({ kind: 'off', reason: 'points' });
        state.turn.footworkRemaining = 7;
        state.turn.subjugationRemaining = 4;
        expect(guideStep(state)).toMatchObject({ kind: 'off', reason: 'points' });
        state.turn.subjugationRemaining = 5;
        expect(guideStep(state)).toEqual(first);
    }
});

it('386 选留白狐后错配，保留真实合击，不催斩白狐，关掉指引仍可自由选择', () => {
    const rules = start(getRiddle(386));
    const { state } = rules;
    state.turnSystem = rules;
    energy(rules);
    allocate(rules, [1, 4, 5]);
    assert.ok(rules.beginAdventurerPhase());
    assert.ok(rules.attackMonster('m1'));
    move(rules, { x: 1, y: 2 });
    assert.ok(rules.executeEndTurn());
    energy(rules);
    allocate(rules, [4, 6, 5]);
    assert.ok(rules.beginAdventurerPhase());
    const fox = state.monsters.find(m => m.id === 'm3');
    const lines = [];
    const ctx = new Proxy({ fillText: text => lines.push(text) }, { get: (o, k) => o[k] ?? (() => {}) });
    const inspect = () => {
        Renderer.prototype.drawMonsterStatus.call({ state, ctx }, fox, 75, 180, 1, false);
        drawTurnSummary({ state, ctx }, { x: 32, y: 900, w: 686, h: 110 }, riddleCue(state));
        return lines.splice(0);
    };
    const guidance = inspect();
    expect(guidance).toContain('可留');
    expect(guidance.join('')).not.toContain('击杀白狐');
    expect(guidance.join('')).toContain('想留白狐');
    expect(state.threatPreview.totalAttack).toBe(12);
    state.ui.riddleGuide = null;
    const free = inspect();
    expect(free).toContain('斩');
    expect(free.join('')).toContain('击杀白狐');
    expect(state.threatPreview.totalAttack).toBe(12);
    assert.ok(rules.attackMonster('m3'));
});
