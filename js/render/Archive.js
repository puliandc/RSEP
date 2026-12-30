import { studyLayout } from '../StudyBook.js';
import { drawStudy, drawStudyEntry } from './StudyBook.js';
import { retryLabel } from '../RunRecord.js';
import { storyLines } from './StoryLines.js';
import { GameConfig } from '../GameConfig.js';
import {
    CASE_COUNT, CASES_PER_REGION, REGION_COUNT, STANDARD_COUNT,
    caseStory, durationLabel, evidenceCount, firstClearTiming, firstOnPage
} from '../CaseBook.js';
import { lanternEpilogue, letterCase } from '../levels/LanternEpilogues.js';
import { drawSevenLamps } from './SevenLamps.js';
import { lanternCount } from '../LanternAlbum.js';
import { readingBadge } from '../levels/LanternFates.js';
import { letterActions, pendingExtra, shelfPicks } from '../ArchiveLayout.js';
import { drawLanternArt } from './LanternArt.js';
import { canRevisit, nextEvidenceQuestion } from '../Revisit.js';
import { evidenceFloors } from '../levels/RevisitDice.js';
import { getCaseBoard } from '../levels/CaseBoards.js';
import { caseEvidence } from '../levels/CaseEvidence.js';
import { CaseStories } from '../levels/CaseStories.js';
import { drawAsset } from './drawAsset.js';
import { getRiddle } from '../levels/Riddles.js';
import { sigilRule } from '../CaseSigils.js';
import { ClassData } from '../ClassSystem.js';
import { resumeAction, resumeDetail } from './Resume.js';
import { drawAction } from './ui/ButtonComponent.js';
import { drawCinnabarSeal, drawPixelPlaque, gradient } from './utils.js';

const { FONTS, COLORS } = GameConfig;
const gold = '#ffde93';
const jade = '#93e5d8';
const groups = ['清场', '斩首', '斩首归灯', '清场归灯'];
const tasks = ['清除所有妖物', '击杀红旗首妖', '击杀首妖，回到灯上', '清除妖物，回到灯上'];
const pages = ['入卷', '过四层', '过八层', '结案'];
const twoDigits = n => String(n).padStart(2, '0');

function label(ctx, text, x, y, size, color = COLORS.TEXT, width = 626, align = 'center') {
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.font = size >= 28 ? `bold ${size}px ${FONTS.TITLE}` : `${size}px ${FONTS.UI}`;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, width);
}

function sceneMotes(ctx, region) {
    const snow = region === 9;
    const now = Date.now() / 1000;
    ctx.fillStyle = snow ? '#e0ebff' : region === 10 ? '#bdfaf7' : '#ffda76';
    for (let i = 1; i <= 29; i++) {
        const a = now * (0.17 + i % 4 * 0.09) + 7 * i;
        const x = 70 + (i * 127) % 606 + Math.round(Math.cos(a) * 19);
        const height = Math.round((i * 115 + now * (9 + i % 7 * 3)) % 264);
        const y = snow ? 145 + height : 412 - height;
        const size = i % 3 + 2;
        ctx.globalAlpha = (0.6 + 0.32 * Math.cos(a * 4)) * Math.sin(height / 264 * Math.PI);
        ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 1;
}

function drawLandscape(ctx, image, top) {
    if (!image) return false;
    const sw = image.width;
    const sh = Math.min(image.height, Math.round(sw * 366 / 660));
    const sy = Math.round((image.height - sh) * 0.47);
    ctx.imageSmoothingEnabled = true;
    return drawAsset(ctx, image, 0, sy, sw, sh, 45, top, 660, 366);
}

const landscapeFade = [[0, 'rgba(7, 12, 24, 0)'], [0.58, 'rgba(7, 12, 24, 0.71)'], [1, '#080d1c']];

function drawScene({ ctx, imageLoader, state, showShortcuts }, layout, story) {
    const { archive, caseId } = state;
    const { region } = archive;
    const view = imageLoader?.getSingleImage('view');
    const top = 135;
    ctx.save();
    ctx.fillStyle = '#1d2436';
    ctx.fillRect(45, top, 660, 366);
    if (view?.region !== region || !drawLandscape(ctx, view.image, top)) {
        drawLandscape(ctx, imageLoader?.getSingleImage('title_scroll'), top);
    }
    sceneMotes(ctx, region);
    const shade = gradient(ctx, [0, 282, 0, 501], landscapeFade);
    ctx.fillStyle = shade || 'rgba(6, 9, 20, 0.72)';
    ctx.fillRect(45, shade ? 282 : 379, 660, shade ? 219 : 122);
    ctx.strokeStyle = '#be995e';
    ctx.lineWidth = 2;
    ctx.strokeRect(45, top, 660, 366);
    const place = CaseStories[region].name;
    label(ctx, story ? caseStory(caseId).title : place, 375, 411, 46, '#ffefca', 399);
    const sub = story ? `${place}　·　第 ${caseId} 案` : `卷 ${twoDigits(region + 1)} / ${REGION_COUNT}　·　点画选卷`;
    label(ctx, sub, 375, 466, 25, gold, 405);
    if (story && !archive.after) {
        drawAction(ctx, layout.picks, '本案七局', {
            subLabel: `灯 ${archive.lamps} / 7`, primary: false, fontSize: 29, subFontSize: 24
        });
    }
    if (!story) {
        drawStudyEntry(ctx, layout.picks, archive, showShortcuts);
        if (archive.mode === 'trials') {
            const { found, total } = archive.readings || lanternCount(state.book);
            drawAction(ctx, studyLayout.middle, '双途录', {
                subLabel: `${found} / ${total * 2}${showShortcuts ? ' · Y' : ''}`,
                primary: false, fontSize: 30, subFontSize: 24
            });
        }
        drawAction(ctx, layout.previous, '上卷', { primary: false, fontSize: 27 });
        drawAction(ctx, layout.next, '下卷', { primary: false, fontSize: 27 });
    }
    ctx.restore();
}

function drawCases({ ctx, state }, layout) {
    layout.stories.forEach(({ x, y, w, h }, i) => {
        const id = state.archive.region * CASES_PER_REGION + i + 1;
        const story = caseStory(id);
        const entry = state.book.cases[id];
        const current = entry?.floor;
        const done = entry?.best;
        const active = current || done;
        drawPixelPlaque(ctx, x, y, w, h, {
            bg: current ? '#272438' : '#1c1b2b', border: current ? '#e8bd74' : '#63516a',
            cut: 9, cornerStuds: false, innerBorder: null, borderWidth: 2, shadowOffset: 3
        });
        drawCinnabarSeal(ctx, x + 21, y + 30, 66, twoDigits(id), done ? '#9e3728' : '#483347');
        label(ctx, story.title, x + 111, y + 41, 34, gold, 324, 'left');
        const status = current?.atShrine ? '回古祠' : current ? `续第 ${current.levelIndex} 层` : done ? '已结案' : '入卷';
        label(ctx, status + ' 〉', x + w - 15, y + 41, 27, active ? jade : COLORS.TEXT, 186, 'right');
        let line = story.pages[0].slice(0, 18) + '…';
        if (current?.atShrine) line = resumeDetail(current) + ' · 待选强化';
        else if (current) line = current.rewardTurn ? `${ClassData[current.classId].name} · 继续已领回合`
            : `${ClassData[current.classId].name} · ${current.hp} 道行 · 重回本层开头`;
        else if (done) line = `最短 ${done} 回合 · 已通关 ${entry.classes.length} 门派`;
        label(ctx, line, x + 111, y + 88, 26, '#e1d7cf', 523, 'left');
    });
}

// 只解码当前一页的八道题，翻页才换。
function riddlePage(renderer, start) {
    if (renderer.riddlePage?.[0].id !== start) {
        renderer.riddlePage = Array.from({ length: 8 }, (_, index) => {
            const { id, name, rolls } = getRiddle(start + index);
            return { id, name, turns: rolls.length };
        });
    }
    return renderer.riddlePage;
}

function drawRiddles(renderer, layout) {
    const { ctx, state } = renderer;
    const { archive: { region, group, mode }, book } = state;
    const trial = mode === 'trials';
    const groupLabels = trial ? CaseStories[region].cases.map(item => item.title) : groups;
    layout.groups.forEach((rect, i) => drawAction(ctx, rect, groupLabels[i], {
        primary: i === group, fontSize: groupLabels[i].length > 4 ? 25 : 28
    }));
    const start = firstOnPage(state.archive);
    const list = riddlePage(renderer, start);
    const description = trial && list.some(row => book.readings?.[row.id])
        ? '留白标，站灯挡合击。已留或已斩指第三妖'
        : trial ? '留住白标引路人，站在灯上扛过合击' : tasks[group] + '，收剑后存活才算破局';
    label(ctx, description, 375, 758, 26, gold);
    layout.riddles.forEach(({ x, y, w, h }, i) => {
        const { id, name, turns } = list[i];
        const done = book.solved[id] != null;
        const letter = letterCase(id);
        drawPixelPlaque(ctx, x, y, w, h, {
            bg: done ? '#153132' : '#201d2b', border: letter ? gold : done ? '#57b7a7' : '#75617b',
            innerBorder: null, cornerStuds: false, cut: 7, borderWidth: 2, shadowOffset: 2
        });
        const badge = readingBadge(book, id);
        label(ctx, twoDigits(id), x + 45, y + (badge ? 30 : 47), 28, done ? jade : gold, 64);
        if (badge) label(ctx, badge, x + 43, y + 66, 24, done ? jade : gold, 74);
        ctx.fillStyle = done ? '#53a298' : '#77616c';
        ctx.fillRect(x + 84, y + 19, 2, 55);
        label(ctx, name, x + 113, y + 30, 30, COLORS.TEXT, 195, 'left');
        const tag = letter ? (done ? '读余话' : '有委托') : done ? '已破' : book.mode === mode && book.lastRiddle === id ? '上次'
            : trial ? (id % 2 ? '只留白标' : '斩首') : '挑战';
        label(ctx, `${turns} 回合 · ${tag}`, x + 113, y + 66, 24, done ? jade : '#dfc7a4', 198, 'left');
    });
}

function drawShelf(renderer, layout) {
    const { ctx, state } = renderer;
    const { archive: { mode, summary } } = state;
    const cases = mode === 'cases';
    drawAction(ctx, layout.storyTab, '异闻案卷', { primary: cases, fontSize: 31 });
    drawAction(ctx, layout.riddleTab, '灯下残局', { primary: mode === 'riddles', fontSize: 31 });
    drawAction(ctx, layout.trialTab, '守灯试炼', { primary: mode === 'trials', fontSize: 31 });
    if (cases) drawCases(renderer, layout);
    else drawRiddles(renderer, layout);
    if (state.bookReadError || state.bookSaveError) {
        drawAction(ctx, layout.retry, retryLabel(state.bookReadError, '案册'), {
            primary: false, fontSize: 29, subFontSize: 24,
            subLabel: state.bookReadError ? '旧档受保护，仅供临时游玩' : '关闭游戏可能丢失进度'
        });
        return;
    }
    const noun = cases ? '结案' : mode === 'trials' ? '守灯' : '破局';
    const count = cases ? CASE_COUNT : STANDARD_COUNT;
    const timed = summary[mode + 'Timed'];
    const duration = durationLabel(summary[mode + 'Ms']);
    const time = timed === summary[mode] ? '首通用时 ' + duration
        : timed ? `已计 ${timed} 项 ${duration}` : '首通未计时';
    const stats = `${noun} ${summary[mode]}/${count} · ${time}`;
    const notice = state.debug ? '调试局 · 进度仅本页有效'
        : cases ? '每案独立存档，左右滑动画面翻卷'
            : mode === 'trials' ? '金框是委托，破局后可读插画余话' : '骰面固定，可随时查看提示与分步解法';
    const picks = shelfPicks(state);
    if (picks) {
        const width = layout.resumePicks.x - layout.scene.x - 15;
        label(ctx, stats, layout.scene.x, 1241, 26, gold, width, 'left');
        label(ctx, notice, layout.scene.x, 1282, 25, '#d1c5c6', width, 'left');
        drawAction(ctx, layout.resumePicks, `续七局 ${picks.done}/7`, {
            subLabel: caseStory(picks.caseId).title + (renderer.showShortcuts ? ' · P' : ''),
            fontSize: 31, subFontSize: 25
        });
        return;
    }
    label(ctx, stats + '　·　点画选卷', 375, 1241, 26, gold);
    label(ctx, notice, 375, 1282, 25, '#d1c5c6');
}

function drawOverview({ ctx, state }, layout) {
    const { archive: { region, summary } } = state;
    layout.regions.forEach(({ x, y, w, h }, i) => {
        const record = summary.regions[i];
        const current = i === (state.archive.focusRegion ?? region);
        drawPixelPlaque(ctx, x, y, w, h, {
            bg: current ? '#302638' : '#191927', border: current ? '#f1ca7c' : '#645572',
            cut: 9, cornerStuds: false, innerBorder: null, borderWidth: 2, shadowOffset: 2
        });
        drawCinnabarSeal(ctx, x + 18, y + 16, 53, twoDigits(i + 1), record.cases === CASES_PER_REGION ? '#b33824' : '#55384b');
        label(ctx, CaseStories[i].name, x + 91, y + 42, 34, current ? gold : COLORS.TEXT, 214, 'left');
        const stats = `案 ${record.cases}/4　局 ${record.riddles}/32　灯 ${record.trials}/32`;
        label(ctx, stats, x + 161, y + 102, 25, current ? gold : '#e1d7cf', w - 28);
    });
    const timing = firstClearTiming(summary, state.recordReadError ? null : state.bestRecord);
    const total = timing.timed ? '首通操作约 ' + durationLabel(timing.ms) : '首通操作时长 —';
    const coverage = timing.done ? `有计时 ${timing.timed}/${timing.done} 项` : '尚无首通';
    const main = state.recordReadError ? '待重读' : timing.mainDone && !timing.mainMs ? '未计时' : durationLabel(timing.mainMs);
    label(ctx, `${total} · ${coverage}`, 375, 1108, 30, gold, 660);
    label(ctx, `主卷 ${main} · 异闻 ${durationLabel(summary.ms)} · 旁证 ${summary.evidence}/${CASE_COUNT * 3}`,
        375, 1152, 26, '#e0d5ca', 654);
    label(ctx, `案卷 ${durationLabel(summary.casesMs)} · 残局 ${durationLabel(summary.riddlesMs)} · 守灯 ${durationLabel(summary.trialsMs)}`,
        375, 1196, 26, '#e0d5ca', 654);
    label(ctx, '主卷只算一次，每案每题各算一次', 375, 1240, 25, '#beb2be');
    label(ctx, '按操作间隔估算，不含阅读、重试和久停', 375, 1282, 25, '#beb2be');
}

function drawLines(ctx, text, x, y, width, lineHeight, perLine) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const line of storyLines(text, perLine)) {
        ctx.fillText(line, x, y, width);
        y += lineHeight;
    }
}

function drawPage(ctx, text) {
    ctx.fillStyle = '#121625';
    ctx.fillRect(45, 637, 660, 195);
    ctx.fillStyle = '#6b5960';
    for (let y = 701; y <= 822; y += 60) ctx.fillRect(69, y, 612, 1);
    ctx.font = `34px ${FONTS.SERIF}`;
    ctx.fillStyle = '#f8ebd1';
    drawLines(ctx, text, 69, 674, 612, 60, 18);
}

function drawEvidenceMap(ctx, level, x, y) {
    ctx.fillStyle = '#0d1623';
    ctx.fillRect(x - 5, y - 5, 130, 130);
    function dot(tile, color, inset) {
        ctx.fillStyle = color;
        ctx.fillRect(x + tile.x * 20 + inset, y + tile.y * 20 + inset, 20 - inset * 2, 20 - inset * 2);
    }
    for (const wall of level.walls) dot(wall, '#50536a', 1);
    for (const m of level.monsters) dot(m, '#f08366', 4);
    dot(level.playerStart, jade, 3);
    dot(level.evidence, gold, 0);
    dot(level.evidence, '#723c28', 5);
    dot(level.evidence, '#ffe989', 8);
}

export function drawRevisitSeal({ ctx, state }) {
    const { index, wonAt } = state.revisit;
    const title = caseEvidence(state.caseId).clues[index].title;
    const time = Math.max(0, Date.now() - wonAt) / GameConfig.UI.EVIDENCE_SEAL_MS;
    const size = Math.round(108 + 60 * Math.pow(Math.max(0, 1 - time * 2.8), 2));
    ctx.save();
    label(ctx, '寻 回 旁 证', 375, 890, 31, jade);
    label(ctx, title, 375, 978, 55, gold);
    ctx.globalAlpha = Math.min(1, time * 5);
    drawCinnabarSeal(ctx, Math.round(375 - size / 2), Math.round(1112 - size / 2), size, '证');
    if (time > 0.3) {
        const p = Math.min(1, (time - 0.3) / 0.7);
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = '#ffcd79';
        for (let n = 0; n < 16; n++) {
            const r = 76 + p * (n % 3 ? 96 : 126);
            const angle = n * Math.PI / 8;
            ctx.fillRect(Math.round(372 + r * Math.cos(angle)), Math.round(1109 + r * Math.sin(angle) * 0.6), 6, 6);
        }
    }
    ctx.restore();
}

function drawEvidence(renderer, layout) {
    const { ctx, state } = renderer;
    const { caseId, checkpoint, archive: { after, found } } = state;
    const entry = state.book.cases[caseId];
    const { clues, rumor } = caseEvidence(caseId);
    label(ctx, `《${caseStory(caseId).title}》　旁证 ${evidenceCount(entry)} / 3`, 375, 166, 36, gold);
    const canReturn = entry?.best && !after && evidenceCount(entry) < evidenceFloors.length;
    const unsaved = state.bookSaveError && found != null;
    const detail = unsaved ? '保存失败，暂勿关闭 · 回案册可重试'
        : canReturn ? '重访只走一层，保留原案进度' : evidenceCount(entry) === evidenceFloors.length
            ? '三证齐全 · 可回手记重读此案' : '妖物还在时经过「证」字格，离开本层后入册';
    label(ctx, detail, 375, 221, 26, unsaved ? COLORS.WARNING : '#efe1ca');
    clues.forEach(({ title, text }, i) => {
        const owned = entry?.evidence & (1 << i);
        const selected = found === i;
        const { x, y, w, h } = layout.evidenceRows[i];
        drawPixelPlaque(ctx, x, y, w, h, {
            bg: selected ? '#172a30' : '#191927', border: selected ? jade : '#645572',
            innerBorder: null, cut: 10, borderWidth: 2, cornerStuds: false
        });
        if (canRevisit(state, i)) {
            if (renderer.clueMaps?.id !== caseId) {
                renderer.clueMaps = { id: caseId, boards: evidenceFloors.map(floor => getCaseBoard(caseId, floor)) };
            }
            const level = renderer.clueMaps.boards[i];
            drawEvidenceMap(ctx, level, x + 26, y + 27);
            label(ctx, `第${level.id}层 · ${level.name}`, x + 172, y + 50, 26, '#d9c7ac', 240, 'left');
            label(ctx, title, x + 172, y + 112, 35, gold, 240, 'left');
            drawAction(ctx, { x: x + w - 225, y: y + 35, w: 201, h: 102 }, '重访取证', {
                subLabel: '固定骰序', fontSize: 30, subFontSize: 24
            });
            return;
        }
        label(ctx, `第 ${evidenceFloors[i]} 层`, 73, y + 39, 26, owned ? jade : '#c4b6ba', 110, 'left');
        label(ctx, owned ? title : '尚未取得', 222, y + 38, 33, owned ? gold : '#c4b6ba', 302, 'left');
        if (selected) label(ctx, '新得', 666, y + 38, 27, jade, 110, 'right');
        if (!owned) {
            label(ctx, '缺失不影响结案，结案后可单独重访此层', 375, y + 108, 26, '#c8bbc5');
            return;
        }
        ctx.font = `32px ${FONTS.SERIF}`;
        ctx.fillStyle = '#f9ead1';
        drawLines(ctx, text, 71, y + 93, 608, 46, 19);
    });
    label(ctx, '守灯传闻', 375, 880, 31, jade);
    ctx.font = `34px ${FONTS.SERIF}`;
    ctx.fillStyle = '#f8eacc';
    drawLines(ctx, rumor, 69, 943, 612, 47, 18);
    const continueText = after === 'victory' ? '查看结案战绩' : '前往古祠';
    const letter = lanternEpilogue(caseId);
    const note = state.bookSaveError ? '保存失败，暂勿关闭' : found != null ? '旁证已收入案册'
        : nextEvidenceQuestion(state) ? '下层可取证，留意「证」字格' : '可回案册重读旁证';
    drawAction(ctx, layout.proceed, after ? continueText : letterButton(state, letter), {
        subLabel: after ? note : `《${letter.title}》 · 第 ${letter.id} 题`,
        subFontSize: 25, fontSize: 34
    });
    drawAction(ctx, layout.clues, '回手记', { primary: false, fontSize: 29 });
    if (!after) {
        const action = resumeAction(checkpoint);
        drawAction(ctx, layout.alternative, action, { primary: false, fontSize: 29 });
    } else label(ctx, '回案册后也能查看旁证', 510, 1246, 25, gold, 374);
}

function drawStory({ ctx, state }, layout) {
    const { caseId, checkpoint, archive: { page, after } } = state;
    const read = state.book.cases[caseId]?.read || 0;
    layout.pages.forEach((rect, i) => drawAction(ctx, rect, pages[i], { primary: i === page, enabled: i <= read, fontSize: 28 }));
    drawPage(ctx, caseStory(caseId).pages[page]);
    const rule = sigilRule(caseId);
    drawPixelPlaque(ctx, 45, 854, 660, 205, { bg: '#1b2030', border: '#836752', cut: 9 });
    drawCinnabarSeal(ctx, 76, 914, 86, rule.label);
    label(ctx, rule.name, 198, 897, 33, rule.color, 462, 'left');
    for (let i = 0; i < rule.detail.length; i++) {
        label(ctx, rule.detail[i], 198, 956 + 45 * i, 27, '#f6debb', 478, 'left');
    }
    const action = after ? (after === 'victory' ? '查看结案战绩' : '前往古祠')
        : resumeAction(checkpoint);
    const question = after && nextEvidenceQuestion(state);
    let subLabel = after ? '新的一页已收入案册' : resumeDetail(checkpoint);
    if (after && state.bookSaveError) subLabel = '保存失败，暂勿关闭';
    else if (question) subLabel = question + '下层可取证';
    drawAction(ctx, layout.proceed, action, { subLabel, subFontSize: question ? 28 : 25, fontSize: 36 });
    const count = evidenceCount(state.book.cases[caseId]);
    drawAction(ctx, layout.clues, `旁证 ${count} / 3`, { primary: false, fontSize: 29 });
    if (after) label(ctx, state.bookSaveError ? '存档失败，请勿关闭游戏' : '揭开的书页可随时重读', 508, 1246, 26, gold, 376);
    else drawAction(ctx, layout.alternative, checkpoint ? '另选门派重开本案' : letterButton(state, lanternEpilogue(caseId)), { primary: false, fontSize: 29 });
}

function letterButton(state, letter) {
    return state.book.solved[letter.id] != null ? '重读守灯余话' : '接下守灯委托';
}

function drawLetter(renderer, layout) {
    const { ctx, state } = renderer;
    const { caseId, archive: { letter, region } } = state;
    const { title, request, ending, solved, collected } = letter;
    drawLanternArt(renderer);
    drawAction(ctx, layout.letterPicks, '七局', {
        primary: false, fontSize: 30, subLabel: `${state.archive.lamps} / 7`, subFontSize: 24
    });
    drawAction(ctx, layout.previous, '上封', { primary: false, fontSize: 27 });
    drawAction(ctx, layout.next, '下封', { primary: false, fontSize: 27 });
    label(ctx, title, 375, 613, 48, '#ffebba');
    label(ctx, `第 ${twoDigits(caseId)} 封　·　${CaseStories[region].name}　·　${caseStory(caseId).title}`, 375, 674, 26, gold);
    drawPixelPlaque(ctx, 45, 714, 660, 276, { bg: '#191c2d', border: '#785740', cut: 10, shadowOffset: 3 });
    if (solved) {
        ctx.font = `34px ${FONTS.SERIF}`;
        ctx.fillStyle = '#fff0d0';
        drawLines(ctx, ending, 69, 770, 612, 55, 18);
    } else {
        const lines = storyLines('「' + request + '」', 19);
        lines.forEach((line, i) => label(ctx, line, 375, lines.length > 1 ? 750 + 41 * i : 773, 32, '#fff0d0', 614));
        ctx.fillStyle = '#634941';
        ctx.fillRect(97, 821, 556, 2);
        const goal = letter.kind === 'escort' ? '斩首妖，留下白标引路人' : '清除其余妖物，只留白标引路人';
        label(ctx, goal, 375, 875, 31, jade);
        label(ctx, '站上灯位，收剑后活下来', 375, 935, 29, '#e1dee8');
    }
    const count = `已收 ${collected} / ${CASE_COUNT} 封`;
    const extra = pendingExtra(state);
    const note = state.bookSaveError ? '临时记录 · 关闭游戏可能丢失' : extra ? '点「七局」另有一问'
        : solved ? '灯下回信' : '破局后收取插画回信';
    label(ctx, count + '　·　' + note, 375, 1038, 26, state.bookSaveError ? '#ff9583' : gold);
    for (const { rect, label, subLabel } of letterActions(state)) {
        drawAction(ctx, rect, label, { primary: !!subLabel, subLabel, subFontSize: 25, fontSize: subLabel ? 35 : 29 });
    }
}

export function drawArchive(renderer, layout) {
    const { state, ctx } = renderer;
    const story = state.phase === 'story';
    ctx.save();
    ctx.fillStyle = '#0b0e1a';
    ctx.fillRect(0, 0, 750, 1334);
    ctx.strokeStyle = '#786147';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 16, 710, 1302);
    if (!story && state.archive.study) {
        drawStudy(renderer, layout);
        ctx.restore();
        return;
    }
    const overview = !story && state.archive.overview;
    const clues = story && state.archive.clues;
    const letter = story && state.archive.letter;
    const picks = story && state.archive.picks;
    const title = picks ? '本案七局' : letter ? (letter.solved ? '守灯余话' : '守灯委托') : overview ? '十二画卷' : clues ? '案中旁证' : story ? '案中手记' : '画外异闻';
    label(ctx, title, 375, 73, 42, gold, 356);
    const back = overview ? '返回' : clues || letter || picks ? '手记' : story ? (state.archive.after ? '继续' : '案册') : '卷首';
    drawAction(ctx, layout.back, back, { primary: false, fontSize: 30 });
    drawAction(ctx, layout.sound, state.audioMuted ? '静音' : '有声', { primary: false, fontSize: 29 });
    if (overview) drawOverview(renderer, layout);
    else if (picks) drawSevenLamps(renderer, layout);
    else if (letter) drawLetter(renderer, layout);
    else if (clues) drawEvidence(renderer, layout);
    else {
        drawScene(renderer, layout, story);
        if (story) drawStory(renderer, layout);
        else drawShelf(renderer, layout);
    }
    ctx.restore();
}
