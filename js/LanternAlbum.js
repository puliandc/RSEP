import { GROUP_SIZE, REGION_COUNT, RIDDLE_COUNT, STANDARD_COUNT, firstOnPage, riddleLocation } from './CaseBook.js';
import { CaseStories } from './levels/CaseStories.js';
import { alternateFate } from './levels/CasePicks.js';
import { recordedLines } from './levels/LanternFates.js';
import { getRiddle } from './levels/Riddles.js';

// 顺着题册排页，不另存一份双解题号，也不提前解码题面。
const ids = [];
for (let id = STANDARD_COUNT + 1; id <= RIDDLE_COUNT; id++) {
    if (alternateFate(id)) ids.push(id);
}

const districts = Array.from({ length: REGION_COUNT }, (_, region) =>
    ids.filter(id => riddleLocation(id).region === region));

function solved(book, id) {
    const ms = book?.solved?.[id];
    return Number.isSafeInteger(ms) && ms >= 0;
}

// 旧档的首破时间不足以还原当时的去留。孤立或越界的去留记录也不揭字。
function reading(book, id) {
    const bits = book?.readings?.[id];
    return Number.isInteger(bits) && bits >= 1 && bits <= 3 && solved(book, id) ? bits : 0;
}

export function lanternCount(book, pages = ids) {
    let found = 0;
    let completed = 0;
    for (const id of pages) {
        const mask = reading(book, id);
        if (mask) found++;
        if (mask === 3) completed++;
    }
    return { found: found + completed, completed, total: pages.length };
}

// 目录只取本地题名和已读标记，不展开结局，也不预读其他地区的插图。
export function lanternDirectory(book, region) {
    if (!Number.isInteger(region) || !districts[region]?.length) return null;
    const regions = districts.map((group, i) => ({
        name: CaseStories[i].name, ...lanternCount(book, group)
    }));
    const pages = districts[region].map(id => ({
        id, name: getRiddle(id).name, mask: reading(book, id)
    }));
    return { regions, region, pages };
}

function nextMissing(book, index) {
    let unseen = null;
    for (let step = 1; step <= ids.length; step++) {
        const id = ids[(index + step) % ids.length];
        const mask = reading(book, id);
        if (mask === 1 || mask === 2) return id;
        if (!mask && unseen === null) unseen = id;
    }
    return unseen;
}

export function lanternPage(book, id) {
    const index = ids.indexOf(id);
    if (index < 0) return null;
    const riddle = getRiddle(id);
    const { name, type } = riddle.monsters.find(m => m.id === 'm3');
    const mask = reading(book, id);
    return {
        id, index: index + 1, ...lanternCount(book),
        prev: ids[(index + ids.length - 1) % ids.length], next: ids[(index + 1) % ids.length],
        missing: nextMissing(book, index), hero: { name, type }, riddle, mask, ...recordedLines(id, mask)
    };
}

export function lanternStart(book, firstId) {
    const anchor = Number.isInteger(firstId) && firstId >= 1 && firstId <= RIDDLE_COUNT ? firstId : 1;
    const location = riddleLocation(anchor);
    const start = firstOnPage({ ...location, mode: 'trials' });
    const region = districts[location.region];
    const group = region.filter(id => id >= start && id < start + GROUP_SIZE);
    // 空组先留在本地区。离组距离按最近的页边计算，同距按题号顺序。
    const distance = id => id < start ? start - id : id - (start + GROUP_SIZE - 1);
    const choices = group.length ? group : (region.length ? region : ids).slice().sort((a, b) => distance(a) - distance(b));
    return choices.find(id => {
        const mask = reading(book, id);
        return mask === 1 || mask === 2;
    }) || choices.find(id => reading(book, id)) || choices.find(id => solved(book, id)) || choices[0];
}
