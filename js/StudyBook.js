import { tales } from './levels/Tales.js';
import { talePage, taleDirectory, taleResult } from './TaleBook.js';
import { duels } from './levels/Duels.js';
import { getRiddle } from './levels/Riddles.js';
import { retryBookSave } from './CaseBook.js';

export const studyLayout = {
    entry: { x: 65, y: 157, w: 167, h: 97 },
    middle: { x: 292, y: 157, w: 167, h: 97 },
    previous: { x: 46, y: 365, w: 115, h: 92 },
    next: { x: 589, y: 365, w: 115, h: 92 },
    banner: { x: 45, y: 135, w: 660, h: 219 },
    directory: duels.map((_, i) => ({
        x: 45 + (i % 2) * 337, y: 211 + Math.floor(i / 2) * 140, w: 323, h: 128
    })),
    index: { x: 45, y: 1190, w: 192, h: 103 },
    proceed: { x: 253, y: 1190, w: 452, h: 103 }
};

function progress(book, group) {
    const remaining = group.ids.filter((id, i) => group.stages
        ? !(book.bestHp?.[id] >= group.stages[i].target)
        : book.solved[id] == null);
    return { next: remaining[0], done: group.ids.length - remaining.length };
}

function studyProgress(book, groups) {
    return groups.map(group => progress(book, group));
}

// 上次打开的那组还没解完时，优先继续。零毫秒的旧首破也算。
function firstPage({ lastRiddle }, all, groups) {
    const partial = i => all[i].done && all[i].next;
    const last = groups.findIndex(({ ids }, i) => ids.includes(lastRiddle) && all[i].next);
    if (last >= 0) return last;
    const any = all.findIndex((_, i) => partial(i));
    return any >= 0 ? any : Math.max(0, all.findIndex(item => item.next));
}

// 卷面与实点共用同一组优先级。没有进度时仍展示整册规模。
export function studyShelf(book) {
    const pairs = studyProgress(book, duels);
    const chapters = studyProgress(book, tales);
    const resume = (groups, all) => {
        const page = firstPage(book, all, groups);
        const { done, next } = all[page];
        return next && (done || book.bestHp?.[next]) ? page + 1 : null;
    };
    return {
        studied: pairs.filter(row => !row.next).length,
        talesDone: chapters.filter(row => !row.next).length,
        resumeDuel: resume(duels, pairs),
        resumeTale: resume(tales, chapters)
    };
}

function requestedSection({ book, archive, riddle, phase, player }, group, options) {
    if (options.section != null) return options.section;
    if (options.page != null) return;
    if (archive.study?.tale) {
        if (!riddle || phase !== 'riddle_win' || player.hp < riddle.keepHp) return archive.study.section;
        return;
    }
    const last = group.stages.findIndex(stage => stage.id === book.lastRiddle && !(book.bestHp?.[stage.id] >= stage.target));
    if (last >= 0) return last;
}

function cells(group, book) {
    const pair = group.ids.length === 2;
    return group.ids.map((id, i) => {
        const { name, hp, rolls, kind } = getRiddle(id);
        const rect = { x: 45, w: 660, y: 553 + i * (pair ? 179 : 131), h: pair ? 165 : 120 };
        return { rect, id, name, hp, rolls, kind, solved: book.solved[id] != null };
    });
}

function onward(page, all) {
    for (let i = 1; i < all.length; i++) {
        const other = (page + i) % all.length;
        if (all[other].next) return other;
    }
    return null;
}

// 仅在翻页或从战场返回时重新取题。案册原先的地域和页签留在原处。
export function openStudy(journeys, options = {}) {
    const { state, game } = journeys;
    const { archive, book, phase, riddle } = state;
    if (!archive || (phase !== 'archive' && !(archive.study && riddle))) return;
    const previous = archive.study;
    const tale = options.tale ?? previous?.tale ?? false;
    const same = previous && previous.tale === tale;
    const groups = tale ? tales : duels;
    const all = studyProgress(book, groups);
    const page = options.page ?? (same ? previous.page : firstPage(book, all, groups));
    if (!Number.isInteger(page) || !groups[page]) return;
    const group = groups[page];
    const { mode, region, group: shelfGroup } = archive;
    const origin = previous?.origin || { mode, region, group: shelfGroup };
    const { next, done } = all[page];
    const following = next ? null : onward(page, all);
    const directory = !!options.directory;
    const study = { page, directory, groups, group, all, next, done, origin, following, tale };
    if (tale) {
        const detail = talePage(study, book, requestedSection(state, group, options), options.finale);
        if (!detail) return;
        Object.assign(study, detail);
    } else {
        study.illustration = 'duel';
        study.lead = next ? 'studyPlay:' + next : following != null ? 'study:' + following : 'studyPlay:' + group.ids[0];
        study.rows = directory ? [] : cells(group, book);
    }
    if (riddle) {
        retryBookSave(state);
        journeys.restoreHome();
        Object.assign(archive, origin);
    }
    archive.study = study;
    if (!directory && (riddle || previous?.directory || study.illustration !== previous?.illustration)) {
        journeys.images.open(archive.region, study.illustration);
    }
    if (!previous || riddle) game.openMenu('archive');
    else game.audioManager?.play(study.finale ? 'lamp_lit' : 'scroll_open');
}

export function studyStep({ page, groups }, step) {
    return (page + step + groups.length) % groups.length;
}

function sectionAction(study, index) {
    const tab = study.tabs[index];
    return tab && (tab.stage || !study.next) ? 'taleSection:' + index : null;
}

export function studyTarget({ archive, ui }, hit) {
    const study = archive.study;
    const layout = ui.layout.archive;
    if (hit(layout.back)) return study.directory || study.finale ? 'study' : 'shelf';
    if (study.directory) {
        const i = (study.tale ? taleDirectory : studyLayout.directory).findIndex(hit);
        if (i >= 0) return 'study:' + i;
        return hit(layout.retry) ? 'study' : null;
    }
    if (study.finale) {
        if (hit(studyLayout.index)) return 'study';
        return hit(studyLayout.proceed) ? study.lead : null;
    }
    if (hit(studyLayout.previous)) return 'study:' + studyStep(study, -1);
    if (hit(studyLayout.next)) return 'study:' + studyStep(study, 1);
    if (hit(studyLayout.banner)) return 'slide:study';
    if (hit(studyLayout.index)) return 'studyIndex';
    if (hit(studyLayout.proceed)) return study.lead;
    if (study.tale) {
        const index = study.tabs.findIndex(({ rect }) => hit(rect));
        return sectionAction(study, index);
    }
    const row = study.rows.find(({ rect }) => hit(rect));
    return row ? 'studyPlay:' + row.id : null;
}

export function studyKey(study, key, direction, enter) {
    if (study.directory) return key === 'Escape' || enter ? 'study' : null;
    if (study.finale) return key === 'Escape' ? 'study' : enter ? study.lead : null;
    if (key === 'Escape') return 'shelf';
    if (direction) return 'study:' + studyStep(study, direction);
    if (enter) return study.lead;
    if (key.toLowerCase() === 'd') return 'studyIndex';
    if (study.tale) return sectionAction(study, Number(key) - 1);
    const row = study.rows[Number(key) - 1];
    return row ? 'studyPlay:' + row.id : null;
}

// 结算的文案和实际点击共用同一处选择。复盘已破题不打断未完的那一道。
export function studyResult(state) {
    const { archive, phase, book, riddle } = state;
    if (archive.study.tale) return taleResult(state);
    const { group } = archive.study;
    const { done, next } = progress(book, group);
    const won = phase === 'riddle_win';
    const replay = 'riddle:' + riddle.id;
    const index = group.ids.indexOf(next);
    return {
        heading: won ? group.title + ' · ' + done + '/' + group.ids.length : '此局未破',
        primary: !won ? ['重来', replay] : next ? ['再解第' + (index + 1) + '局', 'studyPlay:' + next] : ['看对照', 'study'],
        secondary: won && !next ? ['选其他组', 'studyIndex'] : ['回对照局', 'study']
    };
}
