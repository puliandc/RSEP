import { GameConfig } from '../GameConfig.js';
import { studyLayout } from '../StudyBook.js';
import { tales } from '../levels/Tales.js';
import { duels } from '../levels/Duels.js';
import { drawAction } from './ui/ButtonComponent.js';
import { drawAsset } from './drawAsset.js';
import { drawCinnabarSeal, drawPixelPlaque } from './utils.js';
import { drawTale, drawHomecoming, drawTaleDirectory } from './TaleBook.js';
import { goals } from './RiddleUI.js';
import { hand, text } from './BookArt.js';

const gold = '#ffdc8c';
const paper = '#fff1d9';
const jade = '#93e5d8';
const muted = '#d5c9bd';
const title = GameConfig.FONTS.TITLE;

export function drawStudyEntry(ctx, right, archive, shortcuts) {
    const { resumeDuel, resumeTale, studied, talesDone } = archive;
    const duet = resumeDuel ? `续第${resumeDuel}组` : `${studied || 0} / ${duels.length}`;
    const tale = resumeTale ? `续第${resumeTale}篇` : `${talesDone || 0} / ${tales.length}`;
    const style = { primary: false, fontSize: 30, subFontSize: 24 };
    drawAction(ctx, studyLayout.entry, '对照局', { ...style, subLabel: duet + (shortcuts ? ' · D' : '') });
    drawAction(ctx, right, '故人篇', { ...style, subLabel: tale + (shortcuts ? ' · K' : '') });
}

function plaque(ctx, { x, y, w, h }, highlight, solved) {
    drawPixelPlaque(ctx, x, y, w, h, {
        cut: 9, shadowOffset: 2, innerBorder: null, cornerStuds: false, borderWidth: 2,
        bg: highlight ? '#332332' : solved ? '#122431' : '#201e2e',
        border: highlight ? '#daaa6d' : solved ? '#4d817c' : '#655567'
    });
}

function directory(ctx, study, layout) {
    text(ctx, '任选一组，解完同组的题再看异同', 375, 162, 30, paper, 648);
    studyLayout.directory.forEach((rect, i) => {
        const { x, y } = rect;
        const { done, next } = study.all[i];
        const { title: name, ids } = duels[i];
        plaque(ctx, rect, i === study.page, !next);
        drawCinnabarSeal(ctx, x + 19, y + 34, 59, String(i + 1), next ? '#513346' : '#b93c2a');
        text(ctx, name, x + 98, y + 42, 33, i === study.page ? gold : paper, 207, 'left', title);
        text(ctx, `${next ? '已破' : '可对读'}　${done}/${ids.length}`, x + 98, y + 90, 27, next ? muted : jade, 204, 'left');
    });
    drawAction(ctx, layout.retry, '回到《' + study.group.title + '》', { primary: false });
}

function banner({ ctx, imageLoader }, study) {
    const { x, y, w, h } = studyLayout.banner;
    const art = imageLoader?.getSingleImage('study');
    if (art?.illustration !== study.illustration || !drawAsset(ctx, art.image, x, y, w, h)) {
        ctx.fillStyle = '#202332';
        ctx.fillRect(x, y, w, h);
        text(ctx, study.tale ? '灯下逢故人' : '今朝何处落子', 375, 240, 42, paper, 600, 'center', title);
    }
    const t = Date.now() / 1000;
    ctx.save();
    // 月光下的水纹和灯影。光点不盖住人物，也不参与触控。
    for (let i = 0; i < 15; i++) {
        const angle = i * 2.6 + t * 1.8;
        const warm = i % 2 === 0;
        const wave = Math.sin(angle);
        if (study.tale && !['shadow', 'wharf'].includes(study.illustration)) {
            const snow = study.illustration === 'snow';
            const wet = study.illustration === 'bowl' || study.illustration === 'key';
            const drift = Math.round((t * (wet ? 90 : 15) + 32 * i) % 190);
            const left = 53 + (i * 137) % 622 + Math.round(wave * (wet ? 2 : 7));
            ctx.fillStyle = snow ? '#f6fcff' : wet ? '#a6def1' : '#ffbf57';
            ctx.globalAlpha = 0.43 + 0.29 * wave;
            ctx.fillRect(left, y + 10 + (snow || wet ? drift : 190 - drift), wet ? 1 : 3, wet ? 9 : 3);
            continue;
        }
        ctx.fillStyle = warm ? '#ffe7a2' : '#94fffa';
        ctx.globalAlpha = 0.36 + 0.29 * wave;
        ctx.fillRect(Math.round((warm ? 216 : 504) + 40 * Math.cos(i * 1.9) + wave * 5),
            y + 174 + i * 3 % 35, 7 + Math.round(5 * wave), 2);
    }
    ctx.restore();
    ctx.strokeStyle = '#b88a52';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
}

function row(ctx, entry, number, active) {
    const { rect, name, rolls, solved, kind, hp } = entry;
    const y = rect.y + Math.round(rect.h / 2);
    plaque(ctx, rect, active, solved);
    drawCinnabarSeal(ctx, 67, y - 30, 61, solved ? '破' : String(number), solved ? '#af3829' : '#543248');
    text(ctx, name, 150, y - 24, 36, active ? gold : paper, 200, 'left', title);
    text(ctx, `${rolls.length}回合 · ${goals[kind]}`, 150, y + 26, 27, muted, 349, 'left');
    text(ctx, `道行 ${hp}`, 423, y - 24, 28, jade, 125);
    text(ctx, '起手', 596, y - 29, 25, muted, 126);
    hand(ctx, rolls[0], 530, y + 21);
}

function saveNotice(state) {
    if (state.bookReadError) return '临时案册，回案册重读';
    if (state.bookSaveError) return '未能保存，回案册重试';
    return null;
}

function commentary(ctx, study, state) {
    const { rows, group, next, done } = study;
    if (next) {
        text(ctx, `已破 ${done} / ${rows.length} 局`, 375, 995, 34, gold, 620);
        text(ctx, '任选一局动手，全部解开后可看对照。', 375, 1052, 30, paper, 640);
        const notice = state.debug ? '调试局 · 进度仅本页有效' : '沿用原题进度，可随时看解法';
        text(ctx, saveNotice(state) || notice, 375, 1114, 27, saveNotice(state) ? '#ffab8d' : muted, 622);
    } else {
        const start = group.notes.length === 2 ? 1019 : 972;
        group.notes.forEach((line, i) => text(ctx, line, 375, start + i * 61, 32, paper, 644));
        if (saveNotice(state)) text(ctx, saveNotice(state), 375, 1151, 26, '#ffab8d', 622);
    }
}

export function drawStudy(renderer, layout) {
    const { ctx, state } = renderer;
    const { study } = state.archive;
    const { group, page, next, following, rows } = study;
    const heading = study.tale ? '故人篇' : '对照局';
    text(ctx, study.directory ? heading + ' · 目录' : heading, 375, 75, 42, gold, 370, 'center', title);
    drawAction(ctx, layout.back, study.directory || study.finale ? '返回' : '案册', { primary: false, fontSize: 30 });
    drawAction(ctx, layout.sound, state.audioMuted ? '静音' : '有声', { primary: false, fontSize: 29 });
    if (study.directory) return study.tale ? drawTaleDirectory(ctx, study, layout) : directory(ctx, study, layout);
    banner(renderer, study);
    if (study.finale) return drawHomecoming(ctx, saveNotice(state));
    const unit = study.tale ? '篇' : '组';
    drawAction(ctx, studyLayout.previous, '上' + unit, { primary: false, fontSize: 28 });
    drawAction(ctx, studyLayout.next, '下' + unit, { primary: false, fontSize: 28 });
    text(ctx, group.title, 375, 397, 42, paper, 393, 'center', title);
    text(ctx, `第 ${page + 1} / ${study.groups.length} ${unit}`, 375, 446, 25, muted, 370);
    text(ctx, group.question, 375, 504, 35, gold, 650);
    if (study.tale) return drawTale(renderer, saveNotice(state));
    rows.forEach((entry, i) => row(ctx, entry, i + 1, entry.id === next));
    commentary(ctx, study, state);
    drawAction(ctx, studyLayout.index, '目录', { primary: false, fontSize: 33 });
    const lead = next ? '解第' + (group.ids.indexOf(next) + 1) + '局' : following != null ? '下一组' : '重温首局';
    const subLabel = next || following == null ? rows.find(r => r.id === (next || rows[0].id)).name : duels[following].title;
    drawAction(ctx, studyLayout.proceed, lead, { fontSize: 35, subFontSize: 27, subLabel });
}
