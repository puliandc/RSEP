// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { firstExchange } from '../../js/levels/CaseHints.js';
import { captureFloor } from '../../js/FloorCheckpoint.js';
import { captureRewardTurn, restoreRewardTurn } from '../../js/RewardTurn.js';
import { drawActionStrip } from '../../js/render/Tactics.js';

function start(caseId, levelIndex, traits, dice, hp = 6) {
    const state = new GameState();
    const game = Object.assign(Object.create(Main.prototype), { gameState: state });
    const rules = game.turnSystem = state.turnSystem = new TurnSystem(state);
    const [baseSpeed, baseAttack, baseDefense, baseRange] = traits;
    const level = caseId ? getCaseBoard(caseId, levelIndex) : LevelData[levelIndex - 1];
    const { gridSize, walls, playerStart, sigils, exitPosition } = level;
    const monsters = level.monsters.map(enemy => ({ ...enemy, maxHp: enemy.maxHp ?? enemy.hp }));
    Object.assign(state, { caseId, levelIndex, walls, sigils, grid: gridSize, exit: exitPosition, monsters });
    Object.assign(state.player, playerStart, { class: 'swordMaster', baseSpeed, baseAttack, baseDefense, baseRange, hp });
    const rolls = dice.slice();
    // 固定题面会覆盖整手骰；蓄剑后的那手交还正式掷骰，才能保留金骰。
    rules.rollEnergyDice = () => TurnSystem.prototype.rollEnergyDice.call(rules, false,
        state.savedDie ? null : rolls.shift() || [1, 1, 1]);
    rules.startTurn();
    state.rollEndTime = 0;
    rules.update();
    game.updateUiLayout();

    function suggest() {
        assert.ok(rules.autoAssignDice());
        return rules.diceComparison;
    }

    function tip() {
        const lines = [];
        const ctx = new Proxy({ fillText: text => lines.push(text) }, { get: (obj, k) => obj[k] ?? (() => {}) });
        drawActionStrip({ ctx, state }, state.ui.layout);
        return lines.slice(-2);
    }

    function move({ x, y }) {
        const path = rules.findPathTo(x, y);
        assert.ok(path && rules.spendFootwork(path.cost));
        Object.assign(state.player, { x, y });
        rules.updateMonsterIntents();
    }

    function finish() {
        assert.ok(rules.executeEndTurn());
        state.rollEndTime = 0;
        rules.update();
    }

    function play() {
        const { plannedLanding, shownStrike } = rules;
        assert.ok(rules.beginAdventurerPhase());
        if (plannedLanding) move(plannedLanding);
        if (shownStrike) {
            for (let hit = 0; hit < shownStrike.hits; hit++) assert.ok(rules.attackMonster(shownStrike.monster.id));
        }
        finish();
    }

    return { game, rules, state, suggest, tip, move, finish, play };
}

it('纸鸢印落点保留两点轻功，先预测龙入射程，再实走到下一轮核对', () => {
    const rolls = [[1, 2, 3], [1, 2, 3], [2, 2, 3]];
    const { rules, state, suggest, tip, move, finish, play } = start(6, 12, [2, 4, 3, 2], rolls);
    for (const y of [2, 1]) {
        const slots = ['footwork', 'subjugation', 'goldenBell'];
        state.energyDice.forEach((die, i) => assert.ok(rules.assignDieToSlot(die.id, slots[i])));
        assert.ok(rules.beginAdventurerPhase());
        move({ x: 0, y });
        finish();
    }
    expect(suggest().pursuit).toMatchObject({ after: 0, moving: true });
    expect(rules.plannedLanding).toMatchObject({ x: 0, y: 2, threat: { sigil: '下回合射程+1' } });
    expect(tip()[1]).toBe('下轮妖物在射程内');
    play();
    expect(state.player.hp).toBe(6);
    expect(state.turn.range).toBe(3);
    expect(rules.getMonstersInRange().map(m => m.name)).toContain('神龙');
});

it('只剩一点道行，引龙这轮安全，下一轮三颗小骰无处躲；保留不动的守势', () => {
    const rolls = [[4, 5, 5], [6, 4, 5], [3, 3, 3], [3, 3, 3]];
    const { game, state, rules, suggest, tip, play, move, finish } = start(10, 8, [1, 3, 2, 3], rolls, 1);
    for (let i = 0; i < 2; i++) {
        expect(suggest().primaryStrike.hits).toBe(3);
        play();
    }
    expect(state.player).toMatchObject({ x: 0, y: 3, hp: 1 });
    expect(suggest().pursuit).toMatchObject({ moving: true, escape: 4 });
    expect(tip()[1]).toBe('下轮小骰可能难脱身');
    suggest();
    expect(rules.plannedLanding).toBeNull();
    expect(state.threatPreview.predictedDamage).toBe(0);
    suggest();
    game.beginAction();
    expect(tip()[1]).toBe('下轮小骰可能难脱身');
    move(state.selectedTile);
    finish();
    expect(state.player.hp).toBe(1);
    expect(suggest().primaryLoss).toBeGreaterThanOrEqual(1);
});

it('先试配再蓄剑，金框和原地分别显示实际能留下的骰点', () => {
    const { game, state, rules, suggest, tip, play, move, finish } =
        start(14, 1, [1, 1, 1, 2], [[5, 1, 1], [5, 1, 1]]);
    suggest();
    play();
    suggest();
    expect(rules.useActiveSkill()).toBe(true);
    expect(rules.plannedLanding).toMatchObject({ x: 1, y: 3 });
    expect(tip()[1]).toBe('走金框留2 · 原地留6');
    game.beginAction();
    expect(tip()[1]).toBe('走金框留2 · 原地留6');
    move(state.selectedTile);
    finish();
    expect(state.energyDice[0]).toMatchObject({ value: 2, isSaved: true });
});

it('多妖隔墙免伤走近；改用手选落点或守势时不残留绕行说明', () => {
    const { rules, state, suggest, tip } = start(19, 4, [1, 2, 2, 2], [[3, 4, 6]]);
    Object.assign(state.player, { x: 5, y: 1 });
    Object.assign(state.monsters[0], { x: 2, y: 3, hp: 5 });
    Object.assign(state.monsters[1], { x: 4, y: 3, hp: 3 });
    const plan = suggest();
    expect(plan.detour).toEqual({ before: 11, after: 9 });
    expect(tip()[1]).toContain('11→9');
    expect(suggest().alternateIntent).toBe('guard');
    expect(rules.plannedLanding).toBeNull();
    suggest();
    const manual = rules.allocationMoves.find(t => t.x !== plan.primaryLanding.x || t.y !== plan.primaryLanding.y);
    expect(manual).toBeDefined();
    rules.setLandingPreview(manual);
    expect(rules.plannedLanding.detour).toBeUndefined();
    expect(tip()[1]).not.toContain('11→9');
});

it('一地两条路，向左上绕开横墙，向右走钟印，下轮分别按实走位置结算', () => {
    const { state, rules, suggest, play } = start(11, 7, [1, 4, 3, 3], [[3, 3, 3]], 4);
    Object.assign(state.player, { x: 4, y: 5 });
    for (const m of state.monsters) m.hp = 0;
    Object.assign(state.monsters[0], { x: 5, y: 1, hp: 4 });
    const first = suggest();
    expect(first).toMatchObject({
        primaryLanding: { x: 3, y: 4 }, detour: { before: 8, after: 5 },
        alternateIntent: 'seal', alternateLanding: { x: 5, y: 5 }, seal: '下回合降伏+2'
    });
    suggest();
    expect(rules.plannedLanding).toMatchObject({ x: 5, y: 5, threat: { sigil: '下回合降伏+2' } });
    expect(rules.plannedLanding.detour).toBeUndefined();
    suggest();
    play();
    expect(state.player).toMatchObject({ x: 3, y: 4, hp: 4 });
    expect(state.turnBonus).toBeNull();
});

it('两只山魈卡在同一堵墙后，连续两轮未动才推荐错开合击，换配不增加等待轮数', () => {
    const faces = [6, 4, 5];
    const { state, rules, game, suggest, tip, play } = start(null, 7, [1, 2, 1, 2], [faces, faces, faces]);
    Object.assign(state.player, { x: 3, y: 4 });
    Object.assign(state.monsters[0], { x: 3, y: 2 });
    Object.assign(state.monsters[1], { x: 2, y: 2 });
    for (let waited = 0; waited < 2; waited++) {
        expect(suggest().primaryIntent).toBe('guard');
        suggest();
        suggest();
        expect(state.turn.waitRounds).toBe(waited);
        play();
    }
    expect(state.turn.waitRounds).toBe(2);
    expect(suggest().primaryStrike).toMatchObject({
        tile: { x: 0, y: 4 }, hits: 1, trade: true, afterLoss: 1, incoming: 7
    });
    expect(tip()[1]).toContain('损1');
    suggest();
    expect(rules.plannedLanding).toBeNull();
    expect(state.threatPreview.predictedDamage).toBe(0);
    suggest();
    play();
    expect(state.monsters[1].hp).toBe(4);
    expect(state.player.hp).toBe(5);
    expect(state.turn.waitRounds).toBe(0);
    state.turn.waitRounds = 3;
    game.loadLevel(LevelData[6]);
    expect(state.turn.waitRounds).toBe(0);
});

function behindWall(dice) {
    const session = start(0, 11, [1, 2, 1, 2], dice, 5);
    const { state, rules } = session;
    Object.assign(state.player, { x: 1, y: 2 });
    [[3, 4, 4], [4, 4, 5], [4, 5, 5]].forEach(([x, y, hp], i) => {
        Object.assign(state.monsters[i], { x, y, hp });
    });
    state.turn.waitRounds = 2;
    rules.updateMonsterIntents();
    return session;
}

it('鬼门关隔墙等不到敌人时，先引到新掩体，下轮再进退，两轮均免伤', () => {
    const { state, rules, suggest, tip, move, game, finish } = behindWall([[6, 3, 4], [3, 6, 4]]);
    expect(state.threatPreview).toMatchObject({ stationary: true, totalAttack: 0 });
    expect(suggest().pursuit).toMatchObject({ cover: true, moving: true, after: 2 });
    expect(tip()).toEqual(['走金框藏身 · 免伤', '下轮往返需4轻功']);
    suggest();
    expect(rules.plannedLanding).toBeNull();
    suggest();
    game.beginAction();
    expect(state.selectedTile).toMatchObject({ x: 3, y: 0, cost: 6 });
    move(state.selectedTile);
    expect(state.threatPreview.totalAttack).toBe(0);
    finish();
    expect(state.monsters[1]).toMatchObject({ x: 5, y: 3, hp: 5 });
    const plan = suggest();
    expect(plan.primaryStrike).toMatchObject({ tile: { x: 3, y: 1 }, hits: 1, afterLoss: 0, retreat: { x: 3, y: 0 } });
    game.beginAction();
    move(state.selectedTile);
    expect(rules.attackMonster('m2')).toBe(true);
    expect(state.selectedTile).toMatchObject({ x: 3, y: 0, withdraw: true });
    move(state.selectedTile);
    finish();
    expect(state.player).toMatchObject({ x: 3, y: 0, hp: 5 });
    expect(state.monsters[1].hp).toBe(4);
});

it('连续原地收剑，骰面不足以换掩体时提示石壁阻挡', () => {
    const { tip, suggest, game } = behindWall([[1, 1, 1]]);
    suggest();
    game.beginAction();
    expect(tip()[0]).toContain('石壁挡剑');
});

it('斩掉身旁的妖物才可走进它占的格子，拔剑前不会让玩家先走过去', () => {
    const { game, state, rules, suggest, tip, move, finish } = start(13, 1, [1, 1, 1, 2], [[4, 1, 3]]);
    Object.assign(state.player, { x: 2, y: 5 });
    Object.assign(state.monsters[0], { x: 1, y: 5, hp: 1 });
    Object.assign(state.monsters[1], { x: 4, y: 3, hp: 2 });
    rules.updateMonsterIntents();
    const { primaryStrike } = suggest();
    expect(primaryStrike).toMatchObject({ tier: 2, hits: 1, tile: { cost: 0 }, afterLoss: 0, retreat: { x: 1, y: 5 } });
    expect(tip()[0]).toContain('点金标');
    expect(rules.plannedLanding).toBeNull();
    game.beginAction();
    expect(rules.findPathTo(1, 5)).toBeFalsy();
    expect(rules.attackMonster('m1')).toBe(true);
    expect(state.selectedTile).toMatchObject({ x: 1, y: 5, withdraw: true, threat: { predictedDamage: 0 } });
    move(state.selectedTile);
    finish();
    expect(state.player.hp).toBe(6);
});

it('进位连斩要等第二剑后才提示退路，不能少斩一剑就预告免伤', () => {
    const { game, state, rules, suggest, tip, move, finish } = start(12, 3, [1, 2, 1, 2], [[4, 6, 4]]);
    expect(suggest().primaryStrike).toMatchObject({
        tile: { x: 3, y: 1 }, hits: 2, tier: 2, afterLoss: 0, retreat: { x: 3, y: 0 }
    });
    expect(tip()[0]).toContain('走金框');
    game.beginAction();
    game.handleTileClick(3, 1);
    expect(rules.attackMonster('m2')).toBe(true);
    expect(state.selectedTile).toBeNull();
    expect(rules.shownStrike.hits).toBe(1);
    expect(rules.attackMonster('m2')).toBe(true);
    expect(state.selectedTile).toMatchObject({ x: 3, y: 0, withdraw: true, threat: { predictedDamage: 0 } });
    move(state.selectedTile);
    finish();
    expect(state.player.hp).toBe(6);
});

it('鬼门关的同损走法留出下一轮退路，不改手选金框，预告点数足够实走', () => {
    const opening = () => start(null, 11, [1, 3, 2, 3], [[2, 3, 3], [1, 3, 5]]);
    const { rules, state, suggest, play, tip } = opening();
    const plan = suggest();
    expect(plan).toMatchObject({
        primaryIntent: 'guard', primaryLoss: 1, escapeDie: 3, primaryLanding: { x: 1, y: 4, cost: 3 }
    });
    expect(state.threatPreview.predictedDamage).toBe(1);
    expect(tip().join('')).toContain('下轮轻功骰3点');
    play();
    expect(state.player).toMatchObject({ x: 1, y: 4, hp: 5 });
    const exits = rules.findReachableTiles(4).filter(t => !rules.calculateThreatPreview(1, t).totalAttack);
    expect(Math.min(...exits.map(t => t.cost))).toBe(4);
    expect(suggest().primaryStrike).toMatchObject({ beforeMove: true, hits: 1, afterLoss: 0 });
    const manual = opening();
    manual.suggest();
    manual.rules.setLandingPreview(null);
    expect(manual.tip().join('')).not.toContain('留退路');
    manual.suggest();
    expect(manual.rules.plannedLanding?.escapeDie).toBeUndefined();
});

it('更深影壁开局仍只有纸人能追上，近印安全，旧奖励局按原站位恢复', () => {
    const board = getCaseBoard(32, 10);
    const { state, rules } = start(32, 10, [1, 5, 2, 2], [[1, 2, 1]], 4);
    const { here, there } = firstExchange(32, board);
    expect(state.monsters).toMatchObject([
        { id: 'm1', type: 'mandrill', x: 5, y: 5 }, { id: 'm2', type: 'paper', x: 4, y: 2 }
    ]);
    for (const [tile, preview, ids] of [[state.player, here, ['m2']], [board.sigils[0], there, []]]) {
        expect(preview.attackers.map(m => m.id)).toEqual(ids);
        expect(rules.calculateThreatPreview(null, tile).attackers.map(m => m.id)).toEqual(ids);
    }
    state.checkpoint = captureFloor(state, 10);
    state.rewardVideoAvailable = true;
    expect(state.canReroll).toBe(true);
    state.checkpoint.rerollUsed = true;
    state.checkpoint.rewardTurn = captureRewardTurn(state, 'reroll');
    Object.assign(state.checkpoint.rewardTurn.enemies[0], { x: 3, y: 4 });
    expect(restoreRewardTurn(state)).toBe(true);
    expect(state.monsters[0]).toMatchObject({ id: 'm1', x: 3, y: 4, hp: 5 });
    expect(state.canReroll).toBe(false);
});

it('更深影壁先杀纸人再刺山魈，退到墙后时优先换到安全掩体，下轮能进退', () => {
    const rolls = [[1, 2, 1], [6, 1, 3], [4, 3, 3], [4, 3, 2], [5, 2, 1]];
    const { state, rules, game, suggest, play, move, finish, tip } = start(32, 10, [1, 5, 2, 2], rolls, 4);
    const [foe, paper] = state.monsters;
    for (let i = 0; i < 2; i++) {
        suggest();
        play();
    }
    expect(paper.hp).toBe(0);
    function strikeAndReturn() {
        expect(suggest().primaryStrike).toMatchObject({ hits: 1, afterLoss: 0, retreat: { cost: 2 } });
        game.beginAction();
        move(state.selectedTile);
        expect(rules.attackMonster(foe.id)).toBe(true);
        expect(state.selectedTile.withdraw).toBe(true);
        move(state.selectedTile);
        finish();
    }
    strikeAndReturn();
    expect(state.player).toMatchObject({ x: 2, y: 1, hp: 4 });
    expect(foe).toMatchObject({ x: 4, y: 3, hp: 4 });
    expect(state.turn.waitRounds).toBe(0);
    expect(suggest()).toMatchObject({
        primaryIntent: 'approach', primaryLanding: { x: 0, y: 2, cost: 5 }, primaryLoss: 0,
        pursuit: { moving: true, cover: true, after: 2 }, alternateIntent: 'guard'
    });
    expect(tip()[1]).toBe('下轮往返需4轻功');
    suggest();
    expect(rules.plannedLanding).toBeNull();
    suggest();
    play();
    expect(state.player).toMatchObject({ x: 0, y: 2, hp: 4 });
    expect(foe).toMatchObject({ x: 3, y: 4 });
    expect(state.threatPreview.totalAttack).toBe(0);
    strikeAndReturn();
    expect(state.player).toMatchObject({ x: 0, y: 2, hp: 4 });
    expect(foe.hp).toBe(3);
});

function duel(faces = [4, 3, 2]) {
    const session = start(32, 10, [1, 5, 2, 2], [faces], 4);
    const { state, rules } = session;
    Object.assign(state.player, { x: 2, y: 1 });
    Object.assign(state.monsters[0], { x: 4, y: 3, hp: 4 });
    state.monsters[1].hp = 0;
    rules.updateMonsterIntents();
    return session;
}

it('只有隔墙交过手的末妖可提前引动，不覆盖主卷、低道行、蓄势和手选落点', () => {
    expect(duel().suggest().pursuit).toMatchObject({ cover: true });
    for (const adjust of [
        s => { s.caseId = null; },
        s => { s.player.hp = 3; },
        s => { s.monsters[0].hp = s.monsters[0].maxHp; },
        s => { s.swordMasterArmed = true; }
    ]) {
        const { state, suggest } = duel();
        adjust(state);
        expect(suggest().pursuit).toBeUndefined();
    }
    const { rules, suggest } = duel();
    expect(rules.assignDieToSlot('d1', 'footwork')).toBe(true);
    rules.setLandingPreview({ x: 1, y: 1 });
    expect(rules.plannedLanding).toMatchObject({ x: 1, y: 1, cost: 2 });
    expect(suggest().primaryLanding).toMatchObject({ x: 1, y: 1 });
});

it('只够走到下一手会被打的诱敌格时，不能把它当成安全掩体', () => {
    const { state, rules, suggest, move, finish } = duel([1, 3, 1]);
    expect(suggest()).toMatchObject({ primaryIntent: 'guard', primaryLanding: null });
    expect(rules.beginAdventurerPhase()).toBe(true);
    move({ x: 0, y: 1 });
    expect(state.threatPreview.totalAttack).toBe(0);
    finish();
    expect(state.threatPreview.totalAttack).toBe(7);
});

function flank() {
    const scene = start(23, 7, [1, 4, 2, 3], [[2, 6, 6]]);
    const { state } = scene;
    Object.assign(state.player, { x: 4, y: 2 });
    Object.assign(state.monsters[0], { x: 2, y: 4, hp: 5 });
    state.monsters.slice(1).forEach(m => m.hp = 0);
    return scene;
}

it('山魈可以从下方绕出墙角时，等两轮即可引到射程内，留好一步退路', () => {
    const { state, rules, suggest, play } = flank();
    state.turn.waitRounds = 2;
    rules.updateMonsterIntents();
    expect(suggest()).toMatchObject({
        primaryLanding: { x: 4, y: 3, cost: 2 }, primaryLoss: 0, pursuit: { moving: true, after: 0, escape: 1 }
    });
    play();
    expect(state.monsters[0]).toMatchObject({ x: 2, y: 5 });
    expect(rules.getMonstersInRange()).toContain(state.monsters[0]);
    expect(rules.calculateThreatPreview(1, { x: 4, y: 2 }).totalAttack).toBe(0);
});

it('封住下方绕行位后，隔墙等满四轮才绕到侧翼，引动山魈后能沿掩体走近', () => {
    const { state, rules, suggest, play } = flank();
    state.walls = [...state.walls, { x: 2, y: 5 }];
    state.turn.waitRounds = 3;
    rules.updateMonsterIntents();
    expect(suggest().pursuit).toBeUndefined();
    state.turn.waitRounds++;
    rules.recomputeAllocations();
    expect(suggest()).toMatchObject({
        primaryLanding: { x: 1, y: 1, cost: 7 }, primaryLoss: 0, pursuit: { moving: true, after: 5, cover: false }
    });
    play();
    expect(state.player).toMatchObject({ x: 1, y: 1, hp: 6 });
    expect(state.monsters[0]).toMatchObject({ x: 2, y: 3 });
    expect(state.threatPreview.totalAttack).toBe(0);
    const step = rules.findReachableTiles(2).find(t => t.x === 0 && t.y === 1);
    expect(rules.calculateThreatPreview(1, step)).toMatchObject({ totalAttack: 0, stationary: true });
    expect(rules.findReachableTiles(4, step).some(t => rules.getMonstersInRange(t).length)).toBe(true);
});

it('两轮等不到妖物时可用护体引敌，最小轻功骰仍有退路，守势保留', () => {
    const { state, rules, suggest, play } = start(41, 7, [1, 3, 2, 3], [[6, 2, 6]], 5);
    Object.assign(state.player, { x: 5, y: 5 });
    Object.assign(state.monsters[0], { x: 3, y: 3, hp: 4 });
    Object.assign(state.monsters[1], { x: 1, y: 1, hp: 3 });
    state.monsters.slice(2).forEach(m => m.hp = 0);
    rules.updateMonsterIntents();
    state.turn.waitRounds = 2;
    expect(suggest()).toMatchObject({
        primaryLanding: { x: 4, y: 5, cost: 2 }, primaryLoss: 0, pursuit: { after: 0, moving: true },
        alternateIntent: 'guard'
    });
    play();
    expect(state.player.hp).toBe(5);
    expect(rules.getMonstersInRange().length).toBeGreaterThan(0);
    expect(rules.assignDieToSlot('d1', 'footwork')).toBe(true);
    expect(rules.assignDieToSlot('d2', 'subjugation')).toBe(true);
    expect(rules.assignDieToSlot('d3', 'goldenBell')).toBe(true);
    expect(state.turn.footworkTotal).toBe(2);
    expect(rules.beginAdventurerPhase()).toBe(true);
    const retreat = rules.getReachableTiles().find(t => t.cost === 2 && !rules.calculateThreatPreview(1, t).totalAttack);
    expect(retreat).toBeDefined();
    expect(rules.spendFootwork(retreat.cost)).toBe(true);
    Object.assign(state.player, { x: retreat.x, y: retreat.y });
    rules.updateMonsterIntents();
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(5);
});
