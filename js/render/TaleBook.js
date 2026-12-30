import { GameConfig } from '../GameConfig.js';
import { tales } from '../levels/Tales.js';
import { studyLayout } from '../StudyBook.js';
import { taleDirectory } from '../TaleBook.js';
import { text, hand } from './BookArt.js';
import { storyLines } from './StoryLines.js';
import { goals } from './RiddleUI.js';
import { drawAction } from './ui/ButtonComponent.js';
import { drawCinnabarSeal, drawPixelPlaque } from './utils.js';

const ink = '#171725';
const gold = '#f8d18a';
const jade = '#99e1d2';
const paper = '#fff0d4';
const dim = '#d7cabc';
const title = GameConfig.FONTS.TITLE;

function verse(ctx, sentence, y, size = 34) {
    const lines = storyLines(sentence, 18);
    const top = Math.round(y - 26 * (lines.length - 1));
    lines.forEach((line, i) => text(ctx, line, 375, top + 52 * i, size, paper, 632, 'center', title));
}

export function drawTaleDirectory(ctx, study, layout) {
    text(ctx, '各篇可单独读，故事含案卷后续', 375, 160, 29, paper, 640);
    taleDirectory.forEach(({ x, y, w, h }, index) => {
        const selected = study.page === index;
        const { done, next } = study.all[index];
        const { title: name, question, ids } = tales[index];
        drawPixelPlaque(ctx, x, y, w, h, {
            cut: 9, shadowOffset: 2, cornerStuds: false, innerBorder: null,
            bg: selected ? '#312431' : ink, border: selected ? gold : '#635565', borderWidth: 2
        });
        drawCinnabarSeal(ctx, x + 16, y + 24, 59, String(index + 1), next ? '#583347' : '#ae3526');
        text(ctx, name, x + 96, y + 34, 34, gold, 224, 'left', title);
        text(ctx, question, x + 96, y + 78, 26, paper, 546, 'left');
        text(ctx, next ? `已守 ${done}/${ids.length}` : '尾声已开', x + w - 24, y + 34, 27, next ? dim : jade, 171, 'right');
    });
    drawAction(ctx, layout.retry, '回到《' + study.group.title + '》', { primary: false });
}

function drawChapterTabs(ctx, study) {
    study.tabs.forEach(({ rect, done, stage }, index) => {
        const selected = index === study.section;
        const subLabel = stage ? (done ? '已守' : '保' + stage.target + '点') : done ? '已开' : '待齐';
        drawAction(ctx, rect, stage ? '第' + (index + 1) + '折' : '尾声', {
            enabled: !!stage || done, primary: selected, subLabel, fontSize: 30, subFontSize: 26
        });
    });
}

function drawStage(ctx, study, state) {
    const { current: { stage, best, done }, riddle } = study;
    verse(ctx, stage.line, 755);
    drawPixelPlaque(ctx, 45, 858, 660, 210, {
        cut: 9, bg: '#18212d', border: '#836c53', innerBorder: null, cornerStuds: false
    });
    text(ctx, riddle.name, 77, 905, 38, gold, 258, 'left', title);
    text(ctx, `${riddle.rolls.length} 回合 · ${goals[riddle.kind]}`, 77, 962, 29, paper, 406, 'left');
    text(ctx, `道行 ${riddle.hp}　破局至少余 ${stage.target} 点`, 77, 1021, 30, jade, 415, 'left');
    text(ctx, '起手', 592, 900, 26, dim, 145);
    hand(ctx, riddle.rolls[0], 526, 959);
    const result = best ? '最好余' + best + '点' : state.book.solved[stage.id] != null ? '原题已破' : '待解';
    text(ctx, result, 592, 1022, 28, done ? jade : paper, 175);
    const note = done ? '本折已守住，重试不会抹掉原成绩' : '道行不足也算破局，守住每折可读尾声';
    return state.debug ? '调试局 · ' + note : note;
}

function drawEnding(ctx, study) {
    drawCinnabarSeal(ctx, 337, 708, 76, '终', '#b33928');
    verse(ctx, study.group.ending, 895, 36);
    const label = study.homecoming ? '八篇故人都到了，南埠灯火又明。'
        : `共 ${study.all.filter(row => !row.next).length} / ${tales.length} 篇读到尾声`;
    text(ctx, label, 375, 1038, 28, jade, 632);
    return '点上方折目，可再读来时的故事';
}

export function drawTale({ ctx, state }, warning) {
    const { study } = state.archive;
    drawChapterTabs(ctx, study);
    const { stage, done } = study.current;
    const note = stage ? drawStage(ctx, study, state) : drawEnding(ctx, study);
    text(ctx, warning || note, 375, 1127, 28, warning ? '#ffad8b' : dim, 642);
    drawAction(ctx, studyLayout.index, '目录', { primary: false, fontSize: 33 });
    const lead = stage ? (done ? '重温本折' : '入局') : study.homecoming ? '赴南埠' : '下一篇';
    const subLabel = stage ? '第 ' + stage.id + ' 题 · 可看解法' : study.homecoming ? '八篇落款' : tales[study.following].title;
    drawAction(ctx, studyLayout.proceed, lead, { fontSize: 35, subFontSize: 27, subLabel });
}

export function drawHomecoming(ctx, warning) {
    text(ctx, '南埠又开市了', 375, 442, 49, gold, 615, 'center', title);
    verse(ctx, '你把画从墙上摘下来，照旧往里卷。', 562);
    verse(ctx, '「慢点，」陶嫂在里头喊，「汤还烫！」', 690);
    verse(ctx, '你只好在桥头坐下。隔着半条河，小满替你占了个座。', 832);
    drawCinnabarSeal(ctx, 331, 950, 88, '归', '#ad3226');
    text(ctx, warning || '故人八篇　·　廿四折', 375, 1111, 30, warning ? '#ffad8b' : jade, 634);
    drawAction(ctx, studyLayout.index, '返回', { primary: false, fontSize: 33 });
    drawAction(ctx, studyLayout.proceed, '再访故人', { subLabel: '翻开八篇目录', fontSize: 35, subFontSize: 26 });
}
