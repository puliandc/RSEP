// @vitest-environment node
import { expect, it } from 'vitest';
import { CASE_COUNT, CASES_PER_REGION, GROUP_SIZE, STANDARD_COUNT } from '../../js/CaseBook.js';
import { lanternEpilogue } from '../../js/levels/LanternEpilogues.js';
import { getRiddle } from '../../js/levels/Riddles.js';

const letters = Array.from({ length: CASE_COUNT }, (_, i) => lanternEpilogue(i + 1));

it('每案一封独立委托，题号在本案原有八局内，正文可直接换行排版', () => {
    expect(letters).toHaveLength(48);
    for (const key of ['id', 'title', 'request', 'ending']) {
        expect(new Set(letters.map(letter => letter[key])).size).toBe(CASE_COUNT);
    }
    for (const [i, { id, title, request, ending }] of letters.entries()) {
        expect(Math.floor((id - STANDARD_COUNT - 1) / GROUP_SIZE)).toBe(i);
        expect(title).toMatch(/^\p{Script=Han}{4,6}$/u);
        expect(request).toMatch(/^[^。！？\r\n]{1,21}[。！？]$/u);
        expect(ending).not.toMatch(/[\r\n]/);
        expect([...ending].length).toBeLessThanOrEqual(65);
        expect(ending.match(/\p{Script=Han}/gu).length).toBeGreaterThanOrEqual(35);
    }
});

it('每地含三至五回合、两类目标和至少三种引路人，所有精选局参考解的逐轮走打顺序不重复', () => {
    const patterns = new Set();
    for (let start = 0; start < CASE_COUNT; start += CASES_PER_REGION) {
        const group = letters.slice(start, start + CASES_PER_REGION).map(letter => getRiddle(letter.id));
        expect(group.map(t => t.rolls.length).sort()).toEqual([3, 4, 4, 5]);
        expect(group.map(t => t.kind).sort()).toEqual(['escort', 'escort', 'spare', 'spare']);
        expect(new Set(group.map(t => t.monsters[1].type)).size).toBeGreaterThanOrEqual(3);
        for (const trial of group) {
            const rounds = trial.solution.map(turn => turn.steps.map(s => s.attack ? '剑' : '走').join(''));
            patterns.add(rounds.join('/'));
        }
    }
    expect(patterns.size).toBe(CASE_COUNT);
});

it('越界案号不串案，调用方的临时改动不污染原文', () => {
    for (const id of [0, 49, null, '2', 1.5, NaN]) expect(() => lanternEpilogue(id)).toThrow(RangeError);
    const changed = lanternEpilogue(1);
    changed.id = 768;
    expect(lanternEpilogue(1)).toEqual(letters[0]);
});
