// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { RIDDLE_COUNT } from '../../js/CaseBook.js';
import { alternateFate } from '../../js/levels/CasePicks.js';
import { letterCase } from '../../js/levels/LanternEpilogues.js';
import { lanternFate } from '../../js/levels/LanternFates.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { analyseTrial, traceTrial } from '../../scripts/check-lantern-trials.mjs';

it('全册只有经验证的护送双解题有字幕，两句各自成篇并与第三妖相符', () => {
    const captions = new Set();
    const letters = [];
    for (let id = 1; id <= RIDDLE_COUNT; id++) {
        const puzzle = getRiddle(id);
        const alive = lanternFate(puzzle, puzzle.monsters);
        const fallen = lanternFate(puzzle, puzzle.monsters.map(m => m.id === 'm3' ? { ...m, hp: 0 } : m));
        if (!alternateFate(id)) {
            assert.equal(alive, '', id);
            assert.equal(fallen, '', id);
            continue;
        }
        assert.equal(puzzle.kind, 'escort', id);
        const { name } = puzzle.monsters[2];
        const subject = { 巨型蝎子: '蝎', 飞头蛮兵: '飞头' }[name] || name;
        assert.ok(alive.includes(subject), id + ' ' + name);
        if (letterCase(id)) letters.push(id);
        for (const text of [alive, fallen]) {
            assert.match(text, /^[\p{Script=Han}，。！？、]{1,18}[。！？]$/u, id);
            assert.ok(!captions.has(text), id + ' 重复字幕');
            captions.add(text);
        }
    }
    expect(captions.size).toBe(98);
    expect(letters).toEqual([386, 522, 564, 600, 650, 668, 768]);
});

it('按场上 m3 判定去留，轻伤仍算存活，找不到第三妖时不误报击杀', () => {
    const puzzle = getRiddle(488);
    const live = lanternFate(puzzle, puzzle.monsters);
    const [chief, guide, fox] = puzzle.monsters;
    const wounded = [{ ...fox, hp: 1 }, guide, { ...chief, hp: 0 }];
    expect(fox.hp).toBe(3);
    expect(lanternFate(puzzle, wounded)).toBe(live);
    expect(lanternFate(puzzle, [chief, guide])).toBe('');
    expect(lanternFate(puzzle, [{ id: 'm3' }])).toBe('');
    expect(lanternFate(null, null)).toBe('');
    expect(lanternFate({ ...puzzle, kind: 'spare' }, wounded)).toBe('');
});

// check-picks 全册复算两种走法。这里抽验首尾委托，保证结算用战后阵容而非题面。
it('同一封信的两条实战路线各得一句，重打不继承上局结果', () => {
    for (const [id, kept, killed] of [[386, '顺着滑', '狐尾化烟'], [768, '抬眼看你', '叮嘱，烫']]) {
        const puzzle = getRiddle(id);
        const [other] = analyseTrial({ ...puzzle, kind: 'spare' });
        for (const [solution, expected] of [[other.route, killed], [puzzle.solution, kept]]) {
            const { state } = traceTrial({ ...puzzle, solution });
            expect(state.phase).toBe('riddle_win');
            expect(lanternFate(state.riddle, state.monsters)).toContain(expected);
        }
        expect(puzzle).toEqual(getRiddle(id));
    }
});
