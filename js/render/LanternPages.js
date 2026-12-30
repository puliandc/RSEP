import { GameConfig } from '../GameConfig.js';
import { readingLayout } from '../LanternPages.js';
import { drawAsset, isFailedAsset } from './drawAsset.js';
import { drawCinnabarSeal, drawPixelPlaque } from './utils.js';
import { drawAction } from './ui/ButtonComponent.js';

const { FONTS } = GameConfig;
const gold = '#ffda93';
const plain = '#ffefce';

function text(ctx, value, x, y, px, tint, width, align = 'center', face = FONTS.SERIF) {
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tint;
    ctx.font = `bold ${px}px ${face}`;
    ctx.fillText(value, x, y, width);
}

// 两股书签从图下分开。只点亮走过的那一股，文字和印章同时标明去留。
function silk(ctx, mask, tick) {
    for (let strand = 0; strand < 2; strand++) {
        const lit = mask & (strand + 1);
        const sign = strand ? 1 : -1;
        const t = (tick * 0.24 + strand * 0.37) % 1;
        ctx.fillStyle = lit ? (strand ? '#fa846c' : '#85eaca') : '#7c6874';
        const y = 548;
        const x = 375 + sign * 175;
        ctx.fillRect(sign > 0 ? x : 67, y, 133, 3);
        for (let i = 0; i < 5; i++) {
            ctx.fillRect(x + sign * i * 6 - 4, y + i * (i % 2 ? 3 : -2), 8, 4);
        }
        if (lit) {
            ctx.save();
            const cx = x + sign * Math.round(t * 129);
            ctx.globalAlpha = Math.sin(t * Math.PI) * 0.27;
            ctx.fillRect(cx - 8, y - 7, 17, 17);
            ctx.globalAlpha = Math.sin(t * Math.PI);
            ctx.fillStyle = '#fff2bb';
            ctx.fillRect(cx - 3, y - 2, 7, 7);
            ctx.restore();
        }
    }
}

function picture(ctx, dialog) {
    const { entry, image } = dialog;
    ctx.fillStyle = '#232137';
    ctx.fillRect(63, 156, 624, 351);
    ctx.imageSmoothingEnabled = true;
    const drawn = drawAsset(ctx, image, 63, 156, 624, 351);
    ctx.imageSmoothingEnabled = false;
    if (!drawn) {
        text(ctx, entry.mask ? entry.hero.name : '未落笔', 375, 302, 52, gold, 500);
        const status = dialog.failed || isFailedAsset(image) ? '画面暂缺 · 轻点重试' : '展画中';
        text(ctx, status, 375, 381, 29, plain, 500);
    }
    ctx.strokeStyle = '#c69a57';
    ctx.lineWidth = 3;
    ctx.strokeRect(62, 155, 626, 353);
    silk(ctx, entry.mask, Date.now() / 1000);
    text(ctx, `${entry.id} · ${entry.riddle.name}`, 375, 549, 38, plain, 328, 'center', FONTS.TITLE);
}

function path(ctx, entry, kept, y) {
    const line = kept ? entry.kept : entry.slain;
    const name = entry.hero.name;
    const verb = kept ? '留' : '斩';
    const ink = kept ? '#145046' : '#903026';
    const light = kept ? '#95ead2' : '#ffa48b';
    const tint = line ? ink : light;
    drawPixelPlaque(ctx, 57, y, 636, 158, {
        bg: line ? (kept ? '#ebe6c9' : '#f2dfbf') : '#232033',
        border: line ? '#d3ae71' : '#7a6674', cut: 9,
        innerBorder: null, borderWidth: 2, cornerStuds: false, shadowOffset: 2
    });
    drawCinnabarSeal(ctx, 83, y + 20, 58, verb, line ? ink : '#544556');
    text(ctx, name, 161, y + 49, 35, tint, 219, 'left', FONTS.TITLE);
    text(ctx, line ? '已收' : '待解', 659, y + 48, 27, tint, 126, 'right', FONTS.UI);
    const hint = kept ? `留下${name}，和白标一起活到最后。` : `斩首妖与${name}，留下白标。`;
    text(ctx, line || hint, 83, y + 112, 32, line ? '#2d2130' : '#e7d6c0', 584, 'left');
}

function actions(ctx, entry, shortcuts) {
    const { hero, mask, riddle, missing, id } = entry;
    const { back, play, prev, next } = readingLayout;
    const label = mask === 3 ? '重入此局' : mask === 0 ? '去守灯' : (mask === 1 ? '再试斩' : '再试留') + hero.name;
    const goal = `${riddle.rolls.length} 回合内斩首妖、护白标，在灯上收剑`;
    drawAction(ctx, back, '返回', { primary: false, fontSize: 30 });
    drawAction(ctx, play, label, { fontSize: 35, subLabel: goal, subFontSize: 26 });
    drawAction(ctx, prev, '上页', { primary: false, fontSize: 32 });
    drawAction(ctx, next, '下页', { primary: false, fontSize: 32 });
    const jump = missing && missing !== id;
    const search = jump ? (shortcuts ? '找缺页 · N' : '找缺页') : missing ? '本页待补' : '全录已齐';
    drawAction(ctx, readingLayout.missing, search, { primary: false, fontSize: 31, enabled: !!jump });
}

function directoryRow(ctx, rect, page, current, index) {
    const { x, y, w, h } = rect;
    const { name, id, mask } = page;
    const center = y + Math.round(h / 2);
    drawPixelPlaque(ctx, x, y, w, h, {
        cut: 7, shadowOffset: 0, borderWidth: 2, innerBorder: null, cornerStuds: false,
        bg: current ? '#392936' : index % 2 ? '#201c2d' : '#252033',
        border: current ? '#eac47c' : '#584451'
    });
    text(ctx, String(index + 1), x + 38, center, 29, current ? gold : '#c2a280', 49, 'center', FONTS.UI);
    ctx.fillStyle = current ? gold : '#604a5a';
    ctx.fillRect(x + 72, y + 19, 2, h - 38);
    text(ctx, name, x + 101, center, 37, current ? gold : plain, 214, 'left', FONTS.TITLE);
    const dim = '#baa9ae';
    text(ctx, mask & 1 ? '已留' : '待留', x + 370, center, 30, mask & 1 ? '#87edcd' : dim, 91);
    text(ctx, mask & 2 ? '已斩' : '待斩', x + 487, center, 30, mask & 2 ? '#ff9b86' : dim, 91);
    text(ctx, current ? '本页' : '›', x + 584, center, current ? 25 : 45, gold, 81);
}

function drawDirectory(ctx, { directory, entry }, shortcuts) {
    const { regions, pages, region } = directory;
    const { back, rows } = readingLayout;
    drawAction(ctx, back, '回书页', { primary: false, fontSize: 30 });
    text(ctx, '双途录 · 目录', 375, 94, 42, gold, 331, 'center', FONTS.TITLE);
    text(ctx, `已读 ${entry.found}/${entry.total * 2}`, 690, 94, 28, plain, 145, 'right', FONTS.UI);
    regions.forEach(({ name, found, total }, i) => {
        drawAction(ctx, readingLayout.regions[i], name, {
            primary: i === region, fontSize: 30, subLabel: `${found}/${total * 2}`, subFontSize: 26
        });
    });
    const tip = shortcuts ? '方向键选地，按数字选页' : '点地名换卷，点题名翻页';
    text(ctx, tip, 375, 508, 27, '#e5ca9c', 592);
    pages.forEach((page, i) => directoryRow(ctx, rows[i], page, page.id === entry.id, i));
    if (pages.length < rows.length) {
        const { found, total, name } = regions[region];
        const remain = total * 2 - found;
        const status = remain ? `还有 ${remain} 则余话待解` : '余话已齐';
        text(ctx, `${name} · ${status}`, 375, rows[pages.length].y + 51, 28, '#dac2a8', 566);
    }
}

export function drawLanternPages({ ctx, state, showShortcuts }) {
    const { dialog } = state.ui;
    const { entry } = dialog;
    ctx.save();
    ctx.fillStyle = '#100f1e';
    ctx.fillRect(0, 0, GameConfig.DESIGN_WIDTH, GameConfig.DESIGN_HEIGHT);
    drawPixelPlaque(ctx, 26, 26, 698, 1276, {
        bg: '#181522', border: '#c69a57', innerBorder: '#694c3d', cut: 14, cornerStuds: true
    });
    if (dialog.directory) {
        drawDirectory(ctx, dialog, showShortcuts);
        ctx.restore();
        return;
    }
    text(ctx, '双 途 录', 375, 94, 47, gold, 304, 'center', FONTS.TITLE);
    drawAction(ctx, readingLayout.index, showShortcuts ? '目录 G' : '目录', {
        primary: false, fontSize: 30, subLabel: `${entry.index} / ${entry.total} 页`, subFontSize: 25
    });
    picture(ctx, dialog);
    path(ctx, entry, true, 592);
    path(ctx, entry, false, 767);
    const summary = `余话 ${entry.found}/${entry.total * 2}　·　两途齐 ${entry.completed}/${entry.total}`;
    text(ctx, summary, 375, 964, 28, gold, 604, 'center', FONTS.UI);
    actions(ctx, entry, showShortcuts);
    ctx.restore();
}
