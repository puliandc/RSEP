// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { sigilEffect, sigilRule } from '../../js/CaseSigils.js';
import { GameConfig } from '../../js/GameConfig.js';
import { GameState } from '../../js/GameState.js';
import { drawSigils } from '../../js/render/CaseSigils.js';

function board(caseId) {
    const state = new GameState();
    state.caseId = caseId;
    state.sigils = [{ x: 1, y: 0 }, { x: 3, y: 2 }];
    Object.assign(state.turn, {
        footworkTotal: 5, footworkRemaining: 5,
        subjugationTotal: 3, subjugationRemaining: 3
    });
    state.energyDice = [
        { assignedTo: 'footwork', value: 4 },
        { assignedTo: 'subjugation', value: 2 },
        { assignedTo: 'goldenBell', value: 5 }
    ];
    return state;
}

const extraRange = { speed: 0, attack: 0, range: 1 };
const extraStep = { speed: 2, attack: 0, range: 0 };
const extraAttack = { speed: 0, attack: 1, range: 0 };

describe('画外异闻地印', () => {
    it('四案共用当地规则，十二区有不同印文，提示和故事页能容下规则', () => {
        const labels = new Set();
        for (let id = 1; id <= 48; id++) {
            const rule = sigilRule(id);
            expect(rule).toBe(sigilRule(id - (id - 1) % 4));
            expect(rule.name).toMatch(/^\p{Script=Han}{2,4}$/u);
            expect(rule.label).toMatch(/^\p{Script=Han}$/u);
            expect(rule.name).toContain(rule.label);
            expect(rule.color).toMatch(/^#[\da-f]{6}$/i);
            expect(rule.tip).toMatch(/^.{1,19}$/u);
            expect(rule.detail).toHaveLength(2);
            for (const line of rule.detail) expect(line).toMatch(/^.{1,20}$/u);
            labels.add(rule.label);
        }
        expect(labels.size).toBe(12);
    });

    it('主卷、练习、无印旧局和越界案号都不产生收益', () => {
        for (const id of [null, undefined, -1, 0, 1.5, '1', 49]) {
            const state = board(id);
            expect(sigilRule(id)).toBeNull();
            expect(sigilEffect(state, state.sigils[0])).toBeNull();
        }
        const state = board(1);
        state.practice = {};
        expect(sigilEffect(state, state.sigils[0])).toBeNull();
        state.practice = null;
        state.riddle = { id: 1 };
        expect(sigilEffect(state, state.sigils[0])).toBeNull();
        state.riddle = null;
        state.sigils = null;
        expect(sigilEffect(state)).toBeNull();
    });

    it('舟印近远皆可，路过、仅选中、轻功不足时不触发', () => {
        const state = board(1);
        state.selectedTile = state.sigils[0];
        expect(sigilEffect(state)).toBeNull();
        for (const tile of state.sigils) {
            expect(sigilEffect(state, tile, 5)).toEqual({ guard: 1, next: null, text: '护体+1' });
            expect(sigilEffect(state, tile, 6)).toBeNull();
            expect(sigilEffect(state, tile, -1)).toBeNull();
        }
        state.player.x = 2;
        expect(sigilEffect(state)).toBeNull();
    });

    it.each([
        [5, 3, extraRange], [5, 4, null],
        [13, 3, null], [13, 4, extraStep], [13, 5, extraStep]
    ])('案 %i 预演再走 %i 点轻功，抵达时不重复扣费', (id, cost, expected) => {
        const state = board(id);
        const preview = sigilEffect(state, state.sigils[0], cost);
        Object.assign(state.player, state.sigils[0]);
        state.turn.footworkRemaining -= cost;
        expect(sigilEffect(state)).toEqual(preview);
        if (expected) expect(preview).toMatchObject({ guard: 0, next: expected });
        else expect(preview).toBeNull();
    });

    it('钟印未出剑加二、用尽加一，袖印出剑即可，两者都不要求击杀', () => {
        const state = board(9);
        Object.assign(state.player, state.sigils[0]);
        expect(sigilEffect(state).next).toEqual({ ...extraAttack, attack: 2 });
        state.turn.subjugationRemaining = 1;
        expect(sigilEffect(state)).toBeNull();
        state.turn.subjugationRemaining = 0;
        expect(sigilEffect(state)).toEqual({ guard: 0, next: extraAttack, text: '下回合降伏+1' });
        state.caseId = 21;
        expect(sigilEffect(state).next).toEqual(extraRange);
        state.turn.subjugationRemaining = 3;
        expect(sigilEffect(state)).toBeNull();
    });

    it('盐秤比的是收剑时余点，走位、出剑都能改变结果', () => {
        const state = board(17);
        const tile = state.sigils[0];
        expect(sigilEffect(state, tile)).toBeNull();
        expect(sigilEffect(state, tile, 2).guard).toBe(2);
        expect(sigilEffect(state, tile, 3).guard).toBe(2);
        expect(sigilEffect(state, tile, 5)).toBeNull();
        state.turn.subjugationRemaining = 1;
        expect(sigilEffect(state, tile, 2)).toBeNull();
        expect(sigilEffect(state, tile, 5).guard).toBe(2);
    });

    it('杏印半血起只加护体，当印保留两点降伏就能换轻功', () => {
        const state = board(25);
        Object.assign(state.player, state.sigils[0], { hp: 4, maxHp: 6 });
        expect(sigilEffect(state).guard).toBe(1);
        state.player.hp = 3;
        expect(sigilEffect(state).guard).toBe(2);
        expect(state.player.hp).toBe(3);
        state.caseId = 29;
        state.turn.subjugationRemaining = 2;
        expect(sigilEffect(state).next).toEqual(extraStep);
        state.turn.subjugationRemaining = 1;
        expect(sigilEffect(state)).toBeNull();
    });

    it('镜印比较骰面，平点或茅山符箓挪走任一骰均无效', () => {
        const state = board(33);
        Object.assign(state.player, state.sigils[0]);
        const [, attack, defense] = state.energyDice;
        expect(sigilEffect(state).next).toEqual(extraAttack);
        attack.value = defense.value;
        expect(sigilEffect(state)).toBeNull();
        attack.assignedTo = 'range';
        expect(sigilEffect(state)).toBeNull();
        attack.assignedTo = 'subjugation';
        defense.assignedTo = 'range';
        expect(sigilEffect(state)).toBeNull();
    });

    it('雪印计直邻墙，斜墙和地图边界不挡雪', () => {
        const state = board(37);
        state.walls = [{ x: 2, y: 1 }, { x: 3, y: 3 }];
        expect(sigilEffect(state, state.sigils[0]).next).toEqual(extraStep);
        expect(sigilEffect(state, state.sigils[1]).guard).toBe(1);
    });

    it('潮印只取最近活妖的一档，斜向计一格，不看墙体或出手顺序', () => {
        const state = board(41);
        state.walls = [{ x: 4, y: 3 }];
        state.monsters = [{ x: 5, y: 4, hp: 2 }, { x: 2, y: 1, hp: 1 }, { x: 2, y: 3, hp: 1 }];
        const target = state.sigils[1];
        expect(sigilEffect(state, target).guard).toBe(2);
        state.monsters[1].hp = state.monsters[2].hp = 0;
        expect(sigilEffect(state, target)).toEqual({ guard: 1, next: null, text: '护体+1' });
        state.monsters[0].y = 5;
        expect(sigilEffect(state, target)).toBeNull();
    });

    it('落款印只数本层已斩的妖', () => {
        const state = board(48);
        state.monsters = [{ x: 2, y: 1, hp: 0 }, { x: 5, y: 2, hp: 2 }];
        const target = state.sigils[1];
        expect(sigilEffect(state, target).next).toEqual(extraAttack);
        state.monsters.shift();
        state.stats.monstersSlain = 3;
        expect(sigilEffect(state, target).guard).toBe(1);
    });

    it('预演不改变存档、骰面、角色或位置，重复判定不叠加，反馈在十二字内', () => {
        for (let id = 1; id <= 48; id += 4) {
            const state = board(id);
            Object.assign(state.player, state.sigils[0]);
            state.monsters = [{ x: 2, y: 1, hp: 1 }];
            if (id === 13) state.turn.footworkRemaining = 1;
            if (id === 17) state.turn.footworkRemaining = 3;
            if (id === 21) state.turn.subjugationRemaining = 1;
            const before = JSON.stringify(state);
            const actual = sigilEffect(state);
            expect(actual.text, sigilRule(id).name).toMatch(/^.{1,12}$/u);
            expect(sigilEffect(state)).toEqual(actual);
            expect(JSON.stringify(state)).toBe(before);
        }
    });
});

describe('棋盘地印位置', () => {
    it('每格左下只绘一个印，留出左上落点章和右下成本，主卷不绘制', () => {
        const state = board(1);
        const points = [];
        const labels = [];
        const record = (x, y) => points.push([x, y]);
        const ctx = {
            save() {}, restore() {}, beginPath() {}, closePath() {}, fill() {}, stroke() {},
            moveTo: record, lineTo: record, fillText: (label, x, y) => labels.push([label, x, y])
        };
        drawSigils({ ctx, state });
        state.caseId = null;
        drawSigils({ ctx, state });
        const { GRID_OFFSET_X: ox, GRID_OFFSET_Y: oy, TILE_SIZE: size } = GameConfig;
        expect(labels).toEqual(state.sigils.map(tile => ['舟', ox + tile.x * size + 24, oy + tile.y * size + 74]));
        expect(points.length).toBeGreaterThan(0);
        for (const [x, y] of points) {
            expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
            expect((x - ox) % size).toBeLessThan(43);
            expect((y - oy) % size).toBeGreaterThan(53);
        }
    });
});
