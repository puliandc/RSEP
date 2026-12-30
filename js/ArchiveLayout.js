import { studyLayout, studyTarget } from './StudyBook.js';
import { canRevisit } from './Revisit.js';
import { alternateFate, extraRiddle, pickProgress } from './levels/CasePicks.js';
import { evidenceFloors } from './levels/RevisitDice.js';
import { CASE_COUNT, CASES_PER_REGION, REGION_COUNT, caseStory, firstOnPage } from './CaseBook.js';
import { resumeAction, resumeDetail } from './render/Resume.js';

export const hintLayout = {
    keep: { x: 67, y: 67, w: 299, h: 98 },
    slay: { x: 384, y: 67, w: 299, h: 98 },
    previous: { x: 62, y: 1100, w: 148, h: 100 },
    next: { x: 221, y: 1100, w: 148, h: 100 },
    guide: { x: 380, y: 1100, w: 148, h: 100 },
    close: { x: 539, y: 1100, w: 148, h: 100 }
};

// 只有已验证双结局的胜局拆分末行，列宽、间隙与上方操作一致。
export function riddleResultButtons(state, { retryBtn, menuBtn, recoverBtn }) {
    if (state.phase !== 'riddle_win' || !alternateFate(state.riddle?.id)) return { hint: recoverBtn };
    return {
        paired: state.book?.readings?.[state.riddle.id] === 3,
        alternate: { ...recoverBtn, x: retryBtn.x, w: retryBtn.w },
        hint: { ...recoverBtn, x: menuBtn.x, w: menuBtn.w }
    };
}

// 结案与战败互斥。守灯仍在原位，七局借用战败页的最下行。
export function caseResultButtons({ recoverBtn, lowerReviveBtn }) {
    return { letter: recoverBtn, picks: lowerReviveBtn };
}

const rows = (n, make) => Array.from({ length: n }, (_, i) => make(i));
export function archiveLayout() {
    return {
        back: { x: 44, y: 32, w: 135, h: 84 },
        sound: { x: 570, y: 32, w: 136, h: 84 },
        previous: { x: 52, y: 381, w: 108, h: 98 },
        next: { x: 590, y: 381, w: 108, h: 98 },
        retry: { x: 45, y: 1214, w: 660, h: 86 },
        resumePicks: { x: 455, y: 1214, w: 250, h: 90 },
        scene: { x: 45, y: 135, w: 660, h: 366 },
        regions: rows(REGION_COUNT, i => ({
            x: 45 + 337 * (i % 2), y: 143 + Math.floor(i / 2) * 157, w: 323, h: 142
        })),
        picks: { x: 518, y: 157, w: 167, h: 97 },
        pickRows: rows(7, i => ({ x: 45, y: 370 + i * 100, w: 660, h: 91 })),
        letterPicks: { x: 45, y: 156, w: 119, h: 110 },
        letterTools: rows(3, i => ({ x: 45 + 225 * i, y: 1203, w: 210, h: 88 })),
        storyTab: { x: 45, y: 521, w: 210, h: 93 },
        riddleTab: { x: 270, y: 521, w: 210, h: 93 },
        trialTab: { x: 495, y: 521, w: 210, h: 93 },
        stories: rows(CASES_PER_REGION, i => ({ x: 45, y: 637 + 143 * i, w: 660, h: 128 })),
        groups: rows(4, i => ({ x: 45 + 168 * i, y: 639, w: 156, h: 88 })),
        riddles: rows(8, i => ({ x: 45 + 337 * (i % 2), y: 791 + Math.floor(i / 2) * 105, w: 323, h: 93 })),
        evidenceRows: rows(evidenceFloors.length, i => ({ x: 45, y: 269 + i * 191, w: 660, h: 174 })),
        pages: rows(4, i => ({ x: 45 + 168 * i, y: 531, w: 156, h: 87 })),
        proceed: { x: 45, y: 1084, w: 660, h: 103 },
        clues: { x: 45, y: 1203, w: 250, h: 88 },
        alternative: { x: 310, y: 1203, w: 395, h: 88 }
    };
}

// 只取下一案入卷页的首句。副行最多 24 字，长句在逗号处停笔。
function openingLine(story) {
    const line = story.pages[0].match(/^[^。！？]+[。！？]?/)[0];
    if (line.length <= 24) return line;
    const comma = line.lastIndexOf('，', 23);
    return line.slice(0, comma > 0 ? comma : 23) + '…';
}

function letterLead({ archive: { letter }, book, caseId, checkpoint }) {
    if (!letter.solved) return {
        target: 'riddle:' + letter.id, label: '赴约守灯',
        subLabel: `第 ${letter.id} 题 · ${letter.turns} 回合 · 可查看分步解法`
    };
    if (checkpoint) return { target: 'proceed', label: resumeAction(checkpoint), subLabel: resumeDetail(checkpoint) };
    const cleared = book.cases[caseId]?.best;
    if (cleared && caseId < CASE_COUNT) {
        const next = caseStory(caseId + 1);
        return { target: 'case:' + (caseId + 1), label: `下一案《${next.title}》`, subLabel: openingLine(next) };
    }
    return {
        target: 'case:' + caseId, label: cleared ? '重读本案手记' : '查看本案手记',
        subLabel: `《${caseStory(caseId).title}》`
    };
}

// 回信和未解委托共用同一套绘制、命中和键盘入口。
export function letterActions(state) {
    const { letter } = state.archive;
    const layout = state.ui.layout.archive;
    const [more, replay, back] = layout.letterTools;
    const actions = [
        { rect: layout.proceed, key: 'enter', ...letterLead(state) },
        { rect: letter.solved ? more : layout.clues, key: 'l', label: '更多守灯', target: 'related' },
        { rect: letter.solved ? back : layout.alternative, key: 'b', label: '回案册', target: 'shelf' }
    ];
    if (letter.solved) actions.push({ rect: replay, key: 'r', label: '重温守灯局', target: 'riddle:' + letter.id });
    return actions;
}

// 同一卷的两本题册按相同组号对应案卷。只读当前组的七题，不推测上次从哪个入口进来。
export function shelfPicks({ phase, archive, book, bookReadError, bookSaveError }) {
    if (phase !== 'archive' || archive.overview || archive.mode === 'cases' || bookReadError || bookSaveError) return null;
    const caseId = archive.region * CASES_PER_REGION + archive.group + 1;
    const progress = pickProgress(book, caseId);
    return progress.done && progress.next ? { caseId, ...progress } : null;
}

// 七灯齐明才提示余题。读过一条结局的还可试另一途，旧档只有已破标记时不猜是哪条。
export function pendingExtra({ phase, caseId, archive, book }) {
    if (phase !== 'story' || archive?.lamps !== 7 || (!archive.picks && !archive.letter)) return null;
    const extra = extraRiddle(caseId);
    if (!extra || book.solved[extra.id] == null) return extra;
    const read = book.readings?.[extra.id];
    return (read === 1 || read === 2) && alternateFate(extra.id) ? { ...extra, alternate: true } : null;
}

export function archiveTarget(state, hit) {
    const { archive: menu, phase, caseId, checkpoint } = state;
    const layout = state.ui.layout.archive;
    if (hit(layout.sound)) return 'mute';
    if (phase === 'archive' && menu.study) return studyTarget(state, hit);
    if (phase === 'story') {
        if (menu.picks) {
            if (hit(layout.back)) return 'case:' + caseId;
            const { next, ids } = menu.picks;
            const row = layout.pickRows.findIndex(hit);
            if (row >= 0) return 'pick:' + ids[row];
            if (hit(layout.proceed)) return next ? 'pick:' + next : 'letter:' + caseId;
            if (hit(layout.clues)) return 'case:' + caseId;
            if (hit(layout.alternative)) return next ? 'letter:' + caseId : 'pick:' + (pendingExtra(state)?.id ?? ids[0]);
            return null;
        }
        if (menu.letter) {
            if (hit(layout.letterPicks)) return 'picks';
            if (hit(layout.back)) return 'case:' + caseId;
            if (hit(layout.previous)) return 'letter:' + (caseId === 1 ? CASE_COUNT : caseId - 1);
            if (hit(layout.next)) return 'letter:' + (caseId % CASE_COUNT + 1);
            return letterActions(state).find(action => hit(action.rect))?.target || null;
        }
        if (hit(layout.back)) return menu.clues ? 'clues' : menu.after ? 'proceed' : 'shelf';
        if (hit(layout.clues)) return 'clues';
        if (menu.clues) {
            const index = layout.evidenceRows.findIndex(hit);
            if (canRevisit(state, index)) return 'revisit:' + index;
            if (hit(layout.proceed)) return menu.after ? 'proceed' : 'letter:' + caseId;
            if (hit(layout.alternative) && !menu.after) return 'proceed';
            return null;
        }
        if (!menu.after && hit(layout.picks)) return 'picks';
        const page = layout.pages.findIndex(hit);
        const read = state.book.cases[caseId]?.read || 0;
        if (page >= 0 && page <= read) return 'page:' + page;
        if (hit(layout.proceed)) return 'proceed';
        if (hit(layout.alternative) && !menu.after) return checkpoint ? 'choose' : 'letter:' + caseId;
        return null;
    }
    if (menu.overview) {
        if (hit(layout.back)) return 'overview';
        const index = layout.regions.findIndex(hit);
        return index >= 0 ? 'region:' + index : null;
    }
    if (hit(layout.back)) return 'home';
    if ((state.bookReadError || state.bookSaveError) && hit(layout.retry)) return 'retryBook';
    if (hit(studyLayout.entry)) return 'study';
    if (hit(layout.previous)) return 'district:-1';
    if (hit(layout.next)) return 'district:1';
    if (hit(layout.picks)) return 'tales';
    if (menu.mode === 'trials' && hit(studyLayout.middle)) return 'readings';
    if (hit(layout.scene)) return 'slide:district';
    if (hit(layout.trialTab)) return 'collection:trials';
    if (hit(layout.storyTab)) return 'collection:cases';
    if (hit(layout.riddleTab)) return 'collection:riddles';
    if (menu.mode === 'cases') {
        const i = layout.stories.findIndex(hit);
        return i >= 0 ? 'case:' + (menu.region * CASES_PER_REGION + i + 1) : null;
    }
    if (hit(layout.resumePicks) && shelfPicks(state)) return 'picks';
    const group = layout.groups.findIndex(hit);
    if (group >= 0) return 'group:' + group;
    const i = layout.riddles.findIndex(hit);
    const id = firstOnPage(menu) + i;
    return i >= 0 ? 'riddle:' + id : null;
}
