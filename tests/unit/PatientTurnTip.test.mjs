// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { getSwordReserveValue } from '../../js/ClassSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { drawActionStrip } from '../../js/render/Tactics.js';

function prepare(level, dice, player = {}, positions = []) {
    const state = new GameState();
    const { gridSize, playerStart, walls, monsters } = LevelData[level - 1];
    Object.assign(state, { grid: gridSize, walls, monsters: monsters.map(m => ({ ...m })), levelIndex: level });
    Object.assign(state.player, playerStart, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2, ...player
    });
    if (positions.length) {
        positions.forEach(([x, y, hp], index) => Object.assign(state.monsters[index], { x, y, hp }));
        state.turn.waitRounds = 3;
    }
    const rules = state.turnSystem = new TurnSystem(state);
    rules.rollEnergyDice(false, dice);
    if (positions.length) {
        state.phase = 'rolling';
        state.rollEndTime = 0;
        rules.recomputeAllocations();
        rules.update();
    }
    rules.autoAssignDice();
    return state;
}

function opening(level, dice, player, positions) {
    const state = prepare(level, dice, player, positions);
    state.selectedTile = state.turnSystem.plannedLanding;
    assert.ok(state.turnSystem.beginAdventurerPhase());
    return state;
}

function walk(state) {
    const { x, y, cost } = state.selectedTile;
    assert.ok(state.turnSystem.spendFootwork(cost));
    Object.assign(state.player, { x, y });
    state.selectedTile = null;
    state.turnSystem.updateMonsterIntents();
}

function tip(state) {
    const lines = [];
    const ctx = {
        save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
        fill() {}, fillRect() {}, strokeRect() {}, stroke() {},
        fillText(text) { lines.push({ text, size: Number(this.font.match(/(\d+)px/)[1]) }); }
    };
    drawActionStrip({ ctx, state }, {
        skillButton: { x: 32, y: 798, w: 156, h: 86 }, retryButton: { x: 562, y: 798, w: 156, h: 86 }
    });
    return lines.slice(-2).map(({ text, size }) => {
        if (!state.selectedTile && !state.caseId && !state.fixedBattle && !state.threatPreview.predictedDamage) {
            assert.ok(text.length * size <= 320, text);
        }
        return text;
    });
}

it('首层全部 216 种首骰按首配站定后，免伤时即使轻功耗尽也提示留骰，挨打时不推荐', () => {
    let ready = 0;
    let stuck = 0;
    for (let i = 0; i < 216; i++) {
        const state = opening(1, [i % 6 + 1, Math.floor(i / 6) % 6 + 1, Math.floor(i / 36) + 1]);
        walk(state);
        const lines = tip(state);
        if (state.threatPreview.predictedDamage) {
            assert.doesNotMatch(lines.join(''), /金骰|免伤/);
            continue;
        }
        ready++;
        if (!state.turnSystem.getReachableTiles().length) stuck++;
        const reserve = getSwordReserveValue(state.turn);
        assert.ok(reserve >= 5);
        assert.deepEqual(lines, [`原地免伤，可留${reserve}点金骰`, '御剑术→收剑，每层一次']);
    }
    expect([ready, stuck]).toEqual([189, 126]);
});

it('6、4、1 先提示走金框，站定后可主动蓄势，直到收剑才耗费秘术并得到金骰', () => {
    const state = opening(1, [6, 4, 1]);
    const rules = state.turnSystem;
    expect(tip(state)[0]).toContain('金框');
    walk(state);
    expect(tip(state)[0]).toContain('可留6点金骰');
    expect(state).toMatchObject({ swordMasterArmed: false, levelSkillUsed: false });
    expect(rules.useActiveSkill()).toBe(true);
    expect(tip(state).join('')).not.toContain('御剑术→收剑');
    expect(state.levelSkillUsed).toBe(false);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.levelSkillUsed).toBe(true);
    expect(state.energyDice[0]).toMatchObject({ isSaved: true, value: 6 });
});

it('山魈防 7，5 点金骰补不上降伏时不推留骰，能破甲但够不到时也能留骰', () => {
    const low = opening(3, [1, 1, 4]);
    expect(getSwordReserveValue(low.turn)).toBe(5);
    expect(tip(low)).toEqual(['降伏不足，原地免伤', '收剑换骰，妖物会移步']);
    const high = opening(3, [1, 5, 5], { baseAttack: 2, baseDefense: 2 });
    expect(high.turn.subjugationRemaining).toBe(7);
    expect(tip(high)[0]).toContain('可留6点金骰');
    high.levelSkillUsed = true;
    expect(tip(high)).toEqual(['还够不到，原地免伤', '收剑换骰，妖物会移步']);
    expect(high.turnSystem.executeEndTurn()).toBe(true);
    expect(high.monsters[0]).toMatchObject({ x: 4, y: 2 });
});

function checkNoEscape(state, count) {
    const rules = state.turnSystem;
    expect(state.selectedTile).toBeFalsy();
    expect(state.threatPreview).toMatchObject({ predictedDamage: 0, stationary: true });
    const moves = rules.getReachableTiles();
    expect(moves).toHaveLength(count);
    for (const tile of moves) {
        expect(rules.calculateThreatPreview(null, tile).predictedDamage).toBeGreaterThanOrEqual(state.player.hp);
        expect(rules.getMonstersInRange(tile).every(m => m.defense > state.turn.subjugationRemaining)).toBe(true);
    }
}

it('山魈岭隔墙等骰，11 个落点都致命时提示原地留 6，蓄势和取消均即时更新', () => {
    const state = opening(3, [5, 4, 1], { x: 5, y: 4, hp: 3 }, [[3, 2, 1]]);
    checkNoEscape(state, 11);
    const ready = ['石壁挡剑，原地免伤', '御剑术→收剑留6点金骰'];
    expect(tip(state)).toEqual(ready);
    const rules = state.turnSystem;
    expect(rules.useActiveSkill()).toBe(true);
    expect(tip(state)).toEqual(['原地免伤，已蓄势', '收剑留6点金骰，可取消']);
    expect(rules.useActiveSkill()).toBe(true);
    expect(tip(state)).toEqual(ready);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(3);
    expect(state.levelSkillUsed).toBe(false);
});

it('鬼门关 1 道行被三魈围困，换位都致命且留骰无用时只提示免伤换骰', () => {
    const state = opening(11, [2, 1, 1], { baseAttack: 2, x: 3, y: 2, hp: 1 },
        [[1, 4, 2], [3, 4, 5], [4, 4, 5]]);
    checkNoEscape(state, 4);
    expect(tip(state)).toEqual(['石壁挡剑，原地免伤', '收剑换骰，妖物不动']);
    expect(state.turnSystem.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(1);
});

it('鬼门关仅余 1 道行，轻功骰 5 可走攻但攻后无处避伤，先提醒退路', () => {
    const state = opening(11, [5, 3, 5], { baseAttack: 2, x: 3, y: 2, hp: 1 },
        [[1, 4, 2], [3, 4, 5], [4, 4, 5]]);
    const rules = state.turnSystem;
    expect(state.selectedTile).toBeFalsy();
    expect(rules.shownStrike).toBeFalsy();
    expect(state.threatPreview.predictedDamage).toBe(0);
    expect(state.turn.subjugationRemaining).toBe(7);
    const moves = rules.getReachableTiles().filter(tile => rules.getMonstersInRange(tile).length);
    expect(moves).toHaveLength(4);
    for (const tile of moves) {
        // 各妖至少两点血，一剑不能改变占位。核对整条退路，不只看出剑格的预伤。
        const left = state.turn.footworkRemaining - tile.cost;
        for (const end of [tile, ...rules.findReachableTiles(left, tile)]) {
            expect(rules.calculateThreatPreview(null, end).predictedDamage).toBeGreaterThan(0);
        }
    }
    expect(tip(state)).toEqual(['可走攻，先看退路', '原地收剑免伤']);
});

it('鬼门关同一站位，轻功骰 6 可绕墙引敌，留出下轮最小骰退路', () => {
    const state = opening(11, [6, 3, 5], { baseAttack: 2, x: 3, y: 2, hp: 1 },
        [[1, 4, 2], [3, 4, 5], [4, 4, 5]]);
    expect(state.selectedTile).toMatchObject({ x: 5, y: 0, cost: 7, threat: { predictedDamage: 0 } });
    walk(state);
    const rules = state.turnSystem;
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(1);
    expect(rules.findReachableTiles(2).some(tile => !rules.calculateThreatPreview(1, tile).totalAttack)).toBe(true);
});

it('满骰能走攻但无法生还的已知僵局，行动阶段保留进退门槛', () => {
    const state = opening(3, [6, 6, 6], { baseAttack: 2, x: 1, y: 4, hp: 1 }, [[3, 2, 2]]);
    expect(state.turn.barrier).toEqual({ minimum: 8, max: 7 });
    expect(tip(state)[0]).toBe('进退至少8轻功，最多7');
});

it('山魈岭隔墙时，留 5 不能破甲或已用秘术都不提示蓄势，有斩杀机会先提示出剑', () => {
    const player = { x: 5, y: 4, hp: 3 };
    const targets = [[3, 2, 1]];
    const low = opening(3, [4, 3, 1], player, targets);
    expect(getSwordReserveValue(low.turn)).toBe(5);
    expect(tip(low)[1]).toContain('收剑换骰');
    const used = opening(3, [5, 4, 1], player, targets);
    used.levelSkillUsed = true;
    expect(tip(used)[1]).toContain('收剑换骰');
    const strike = opening(3, [6, 4, 1], player, targets);
    expect(strike.turnSystem.shownStrike).toMatchObject({ hits: 1, afterLoss: 0 });
    expect(tip(strike).join('')).toContain('金框');
    walk(strike);
    expect(tip(strike)[0]).toContain('点金标山魈');
});

it('手动配完三骰后能走攻，原地免伤也不提示先收剑', () => {
    const state = opening(3, [1, 1, 1], { baseAttack: 2 });
    const rules = state.turnSystem;
    expect(rules.executeEndTurn()).toBe(true);
    state.rollEndTime = 0;
    rules.update();
    rules.rollEnergyDice(false, [6, 5, 4]);
    for (const [index, slot] of ['footwork', 'subjugation', 'goldenBell'].entries()) {
        expect(rules.assignDieToSlot(state.energyDice[index].id, slot)).toBe(true);
    }
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(rules.shownStrike).toBeFalsy();
    expect(state.threatPreview.predictedDamage).toBe(0);
    expect(tip(state)[0]).toBe('点青格移动');
});

it('首领原地不动时不承诺靠近，异闻和固定战不套用主卷留骰提醒', () => {
    const still = opening(4, [1, 3, 6], { baseAttack: 2, baseDefense: 2, baseSpeed: 2, class: 'geomancer' });
    expect(still.threatPreview).toMatchObject({ stationary: true, predictedDamage: 0 });
    expect(tip(still)[1]).toBe('收剑换骰，妖物不动');
    expect(still.turnSystem.executeEndTurn()).toBe(true);
    expect(still.monsters[0]).toMatchObject({ x: 1, y: 0 });
    const state = opening(1, [6, 4, 1]);
    walk(state);
    state.caseId = 1;
    expect(tip(state).join('')).not.toContain('金骰');
    state.caseId = null;
    state.practice = {};
    expect(tip(state).join('')).not.toContain('金骰');
});

it('两种守势都免伤时，操作栏占满技能右侧，不另外绘制试配键', () => {
    const state = prepare(7, [5, 2, 1], { baseDefense: 2, baseAttack: 2 });
    const skillButton = { x: 32, y: 798, w: 156, h: 86 };
    const retryButton = { x: 562, y: 798, w: 156, h: 86 };
    function checkStrip() {
        const lines = [];
        const ctx = new Proxy({
            fillText(text, x, y, width) {
                if (x > skillButton.x + skillButton.w) lines.push({ x, width });
            }
        }, { get: (o, k) => o[k] ?? (() => {}) });
        drawActionStrip({ ctx, state }, { skillButton, retryButton });
        expect(lines).toHaveLength(2);
        for (const line of lines) {
            const rightEdge = line.x + line.width / 2;
            expect(rightEdge).toBeGreaterThan(retryButton.x + retryButton.w / 2);
            expect(rightEdge).toBeLessThanOrEqual(retryButton.x + retryButton.w);
        }
    }
    checkStrip();
    state.turnSystem.autoAssignDice();
    checkStrip();
    expect(state.turn.goldenBellTotal).toBe(7);
    expect(state.turn.footworkTotal).toBe(2);
});
