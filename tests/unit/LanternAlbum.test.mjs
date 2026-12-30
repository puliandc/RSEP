// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { GROUP_SIZE, RIDDLE_COUNT, STANDARD_COUNT, emptyBook, riddleLocation } from '../../js/CaseBook.js';
import { lanternCount, lanternPage, lanternStart } from '../../js/LanternAlbum.js';
import { alternateFate } from '../../js/levels/CasePicks.js';
import { lanternFate } from '../../js/levels/LanternFates.js';
import { getRiddle } from '../../js/levels/Riddles.js';

const ids = Array.from({ length: RIDDLE_COUNT }, (_, i) => i + 1).filter(alternateFate);

function collected(readings) {
    const solved = Object.fromEntries(Object.keys(readings).map(id => [id, 0]));
    return Object.freeze({ solved: Object.freeze(solved), readings: Object.freeze(readings) });
}

it('恰好 49 页，按双解题号首尾相接，第三妖与两句原文都取自真实题面和结算', () => {
    expect(ids).toHaveLength(49);
    const book = collected(Object.fromEntries(ids.map(id => [id, 3])));
    expect(lanternCount(book)).toEqual({ found: 98, completed: 49, total: 49 });
    ids.forEach((id, index) => {
        const riddle = getRiddle(id);
        const { name, type } = riddle.monsters.find(m => m.id === 'm3');
        const fallen = riddle.monsters.map(m => m.id === 'm3' ? { ...m, hp: 0 } : m);
        assert.deepEqual(lanternPage(book, id), {
            id, index: index + 1, total: 49, found: 98, completed: 49, mask: 3,
            prev: ids[(index + 48) % 49], next: ids[(index + 1) % 49], missing: null,
            hero: { name, type }, riddle,
            kept: lanternFate(riddle, riddle.monsters), slain: lanternFate(riddle, fallen)
        });
    });
});

it('整册逐题核对未收、只留、只斩，返回的整页不夹带另一途的文字', () => {
    for (const id of ids) {
        const { kept, slain } = lanternPage(collected({ [id]: 3 }), id);
        for (const mask of [0, 1, 2]) {
            const book = mask ? collected({ [id]: mask }) : emptyBook();
            const page = lanternPage(book, id);
            assert.equal(page.mask, mask);
            assert.equal(page.found, mask ? 1 : 0);
            assert.equal(page.completed, 0);
            assert.equal(page.kept, mask === 1 ? kept : null);
            assert.equal(page.slain, mask === 2 ? slain : null);
            const raw = JSON.stringify(page);
            assert.equal(raw.includes(kept), mask === 1);
            assert.equal(raw.includes(slain), mask === 2);
        }
    }
});

it('零毫秒和有用时旧档都不推断去留，不采纳孤立、损坏或单解题的分支', () => {
    const book = { solved: { 386: 0, 392: 3200, 396: 0, 404: 12, 385: 1, 414: -1 },
        readings: { 396: 5, 404: '2', 414: 3, 420: 3, 385: 1 } };
    for (const id of [386, 392, 396, 404, 414, 420]) {
        expect(lanternPage(book, id)).toMatchObject({ mask: 0, kept: null, slain: null, found: 0 });
    }
    for (const id of [null, undefined, NaN, 1, 385, '386', 386.5, 769]) expect(lanternPage(book, id)).toBeNull();
    expect(lanternCount(null)).toEqual({ found: 0, completed: 0, total: 49 });
    expect(lanternPage({ solved: { 386: 0 } }, 386).mask).toBe(0);
});

it('寻缺从后一页起，优先另一途，绕回自己也可补齐，再找未收页', () => {
    const book = collected({ 386: 1, 392: 3, 404: 2, 768: 3 });
    expect(lanternCount(book)).toEqual({ found: 6, completed: 2, total: 49 });
    expect(lanternPage(book, 386).missing).toBe(404);
    expect(lanternPage(book, 404).missing).toBe(386);
    expect(lanternPage(collected({ 768: 2 }), 768).missing).toBe(768);
    expect(lanternPage(collected({ 386: 3, 768: 3 }), 768).missing).toBe(392);
    expect(lanternPage(emptyBook(), 768).missing).toBe(386);
    const exceptFirst = collected(Object.fromEntries(ids.slice(1).map(id => [id, 3])));
    expect(lanternPage(exceptFirst, 386).missing).toBe(386);
});

it('从任一题册进入优先本案八题，有一途待补优于已收齐，已有记录优于空白', () => {
    expect(lanternStart(collected({ 386: 3, 392: 2 }), 385)).toBe(392);
    expect(lanternStart(collected({ 392: 3, 396: 1 }), 385)).toBe(392);
    expect(lanternStart({ solved: { 392: 0 } }, 1)).toBe(392);
    expect(lanternStart(collected({ 396: 1 }), 385)).toBe(386);
    for (let first = STANDARD_COUNT + 1; first <= RIDDLE_COUNT; first += GROUP_SIZE) {
        const selected = lanternStart(emptyBook(), first);
        assert.ok(alternateFate(selected));
        assert.equal(riddleLocation(selected).region, riddleLocation(first).region);
        assert.equal(lanternStart(emptyBook(), first - STANDARD_COUNT), selected);
        const group = ids.filter(id => id >= first && id < first + GROUP_SIZE);
        if (group.length) assert.equal(selected, group[0]);
    }
});

it('空组就近翻同地卷，龙宫仅一题也不跳去更近的画院', () => {
    expect(lanternStart(emptyBook(), 449)).toBe(462);
    expect(lanternStart(collected({ 470: 2, 446: 1 }), 449)).toBe(470);
    expect(lanternStart(emptyBook(), 729)).toBe(706);
    expect(lanternStart(emptyBook())).toBe(386);
});
