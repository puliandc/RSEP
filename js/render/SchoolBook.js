import { GameConfig } from '../GameConfig.js';
import { ClassData } from '../ClassSystem.js';
import { schoolLayout, readerAction } from '../SchoolBook.js';
import { drawAsset } from './drawAsset.js';
import { drawPixelPlaque, drawCinnabarSeal, gradient } from './utils.js';
import { drawAction } from './ui/ButtonComponent.js';
import { text, hand } from './BookArt.js';
import { drawSchoolDirectory } from './SchoolDirectory.js';

const { COLORS, FONTS } = GameConfig;
const gold = '#f2c373';
const pale = '#ffefd3';
const muted = '#d4c9b6';
const blue = '#89e3de';
const strengths = {
    swordMaster: '收剑时，最高余点可留作金骰。',
    xingtianWarrior: '耗一点道行重投，剩一点时免费。',
    geomancer: '算好时机，全局可免费重投一次。',
    maoshanDaoist: '拿一颗骰换射程，只能用一回。'
};
const marks = {
    flyingHead: '飞', giantScorpion: '蝎', mandrill: '魈',
    dragon: '龙', lantern: '灯', guardian: '将', paper: '纸', fox: '狐'
};

// 一眼对照起阵的墙、妖物与玩家。局中保留常规的完整属性与长按检视。
function board(ctx, level) {
    const x = 63, y = 298, side = 51;
    drawPixelPlaque(ctx, x - 5, y - 5, 315, 315, {
        cut: 6, innerBorder: null, cornerStuds: false, bg: '#101523', border: '#8e7149'
    });
    for (let j = 0; j < level.gridSize.rows; j++) {
        for (let i = 0; i < level.gridSize.cols; i++) {
            ctx.fillStyle = (i + j) % 2 ? '#222335' : '#252a3d';
            ctx.fillRect(x + i * side, y + j * side, side - 1, side - 1);
        }
    }
    for (const wall of level.walls) {
        const u = x + side * wall.x, v = y + side * wall.y;
        ctx.fillStyle = '#141420';
        ctx.fillRect(u + 4, v + 8, 42, 40);
        ctx.fillStyle = '#646172';
        ctx.fillRect(u + 4, v + 4, 42, 38);
        ctx.fillStyle = '#878291';
        ctx.fillRect(u + 4, v + 4, 42, 5);
    }
    for (const enemy of level.monsters) {
        drawCinnabarSeal(ctx, x + enemy.x * side + 4, y + enemy.y * side + 4, 42, marks[enemy.type] || enemy.name[0]);
    }
    const p = level.playerStart;
    drawCinnabarSeal(ctx, x + p.x * side + 4, y + p.y * side + 4, 42, '我', '#1c777d');
}

function rollsPanel(ctx, pair) {
    const { rolls, rerolls, hp } = pair;
    text(ctx, `道行 ${hp} · ${rolls.length} 回合内全斩`, 540, 311, 30, pale, 308);
    const first = rerolls ? 463 : 528;
    text(ctx, '原骰', first, 370, 27, gold, 130);
    if (rerolls) text(ctx, '重投后', 622, 370, 27, blue, 136);
    rolls.forEach((roll, index) => {
        const y = 409 + Math.round((index + 0.5) * 183 / rolls.length);
        hand(ctx, roll, first - 66, y);
        if (!rerolls) return;
        text(ctx, '›', 542, y, 32, gold, 24);
        hand(ctx, rerolls[index], 556, y);
    });
}

// 两派破局各留一行应答。只有真正走过的那一派才显字。
function roleCard({ ctx, imageLoader, state }, classId, rect, index) {
    const { x, y, w, h } = rect;
    const { pair, solved } = state.ui.dialog;
    const data = ClassData[classId];
    const done = solved[pair.id]?.includes(classId);
    const color = index ? blue : gold;
    drawPixelPlaque(ctx, x, y, w, h, {
        border: done ? '#a38857' : '#75614e', innerBorder: null, cut: 9,
        bg: index ? '#1d2430' : '#251e2a', cornerStuds: false, shadowOffset: 5
    });
    const picture = imageLoader?.getSingleImage(data.portraitKey);
    ctx.fillStyle = color;
    ctx.fillRect(x + 12, y + 12, 164, 164);
    if (!drawAsset(ctx, picture, x + 14, y + 14, 160, 160)) {
        ctx.fillStyle = '#27202a';
        ctx.fillRect(x + 14, y + 14, 160, 160);
        text(ctx, data.name[0], x + 94, y + 94, 72, color, 120, 'center', FONTS.TITLE);
    }
    if (done) drawCinnabarSeal(ctx, x + 126, y + 126, 52, '破');
    const tx = x + 198;
    text(ctx, data.name, tx, y + 43, 38, pale, 256, 'left', FONTS.TITLE);
    text(ctx, done ? '再战  ›' : '入局  ›', x + w - 23, y + 42, 30, color, 153, 'right');
    text(ctx, done ? '画边闲话' : data.skills[0].name, tx, y + 92, 27, color, 370, 'left');
    const message = done ? pair.routes[classId].voice : strengths[classId];
    text(ctx, message, tx, y + 141, 27, done ? pale : muted, w - 212, 'left');
}

function navigation(ctx, state, dialog) {
    const { previous, next, retry } = schoolLayout;
    const { page, total, solved, volume, cleared, complete } = dialog;
    const issue = state.schoolReadError || state.schoolSaveError;
    const full = volume.pairs.length * 2;
    let line = state.checkpoint ? '选一派破局 · 保留主卷进度' : '两派共用骰面，点门派入局';
    if (state.debug) line = '本地调试 · 本页记录不写入存档';
    const both = solved[page]?.length === 2;
    if (both && !state.debug) line = complete ? '本册二十四式全破 · 灯下添了一页落款'
        : `已破 ${cleared} / ${full} 式 · 纸底传来一阵沙沙声`;
    if (issue) line = state.schoolReadError ? '旧记录受保护 · 本页破局尚未写入' : '破局尚未保存 · 点下方重试';
    text(ctx, line, 375, 1101, 28, issue ? '#ffab92' : muted, 660);
    const first = volume.pairs[0].id;
    const last = first + volume.pairs.length - 1;
    drawAction(ctx, previous, page === first && page > 1 ? '回上册' : '上一局', { enabled: page > 1, primary: false, fontSize: 30 });
    drawAction(ctx, next, page === last && page < total ? '翻下册' : '下一局', { enabled: page < total, primary: false, fontSize: 30 });
    if (issue) drawAction(ctx, retry, '重试记录', { fontSize: 30 });
    else if (both) drawAction(ctx, retry, '画角有声', { subLabel: '翻开看一看', fontSize: 31, subFontSize: 24 });
    else {
        text(ctx, `已破 ${cleared} / ${full} 式`, 375, 1180, 30, gold, 273);
        for (let i = 0; i < volume.pairs.length; i++) {
            const x = 247 + 22 * i;
            const count = solved[first + i]?.length || 0;
            ctx.fillStyle = count === 2 ? gold : count ? blue : '#685d67';
            ctx.fillRect(x, 1221, 15, 11);
            if (first + i === page) {
                ctx.fillStyle = pale;
                ctx.fillRect(x, 1241, 15, 4);
            }
        }
    }
}

// 灯焰与纸灰独立绘制，启动和翻其他书页时都不用加载这张画。
function lanternGlow(ctx, now, strength, boat) {
    const cx = boat ? 375 : 384, cy = boat ? 379 : 406;
    const pulse = Math.sin(now / 660) * 0.65 + Math.sin(now / 213) * 0.35;
    ctx.save();
    ctx.globalAlpha = 0.22 + pulse * 0.08 + strength * 0.52;
    ctx.fillStyle = gradient(ctx, [cx, cy, 11, cx, cy, 178], [
        [0, '#fff9b0'], [0.4, 'rgba(255,177,45,0.62)'], [1, 'rgba(254,111,36,0)']
    ], 'transparent');
    ctx.fillRect(cx - 178, cy - 178, 356, 356);
    ctx.fillStyle = '#fff4b2';
    for (let i = 0; i < 14; i++) {
        const life = (i * 73 + now / 31) % 150;
        const dx = 25 + (i * 47) % 220;
        const x = Math.round(cx + (i % 2 ? dx : -dx) + 10 * Math.sin((life + i) / 28));
        ctx.globalAlpha = Math.sin(life * Math.PI / 150) * 0.84;
        ctx.fillRect(x, Math.round(cy + 76 - life), 3, 4);
    }
    ctx.restore();
}

// 顺着原画里的灯影逐行点亮水纹。掀角后约六百毫秒，信封印泥与琴声同亮。
function waterLight(ctx, now, time) {
    ctx.save();
    ctx.fillStyle = '#ffec99';
    for (let i = 0; i < 18; i++) {
        const t = now / 625 - i * 0.82;
        const dx = Math.round(Math.sin(7 * i + t) * (34 - i));
        ctx.globalAlpha = (0.32 + 0.28 * Math.sin(t)) * (1 - i / 20);
        ctx.fillRect(368 + dx, 490 + i * 6, 5 + (i * 17) % 22, 2);
    }
    if (time >= 0 && time < 1500) {
        const phase = time / 1500;
        const glint = Math.max(0, 1 - Math.abs(time - 610) / 460);
        for (let i = 0; i < 30; i++) {
            const angle = (i + 0.5) * Math.PI / 30;
            const dx = Math.round(Math.cos(angle) * (76 + phase * 179));
            const dy = Math.round(Math.sin(angle) * (15 + phase * 42));
            ctx.globalAlpha = Math.sin(Math.PI * phase) * (0.29 + (i % 4) * 0.15);
            ctx.fillRect(368 + dx, 482 + dy, 5 + (i * 5) % 11, 2);
        }
        ctx.globalAlpha = glint;
        ctx.fillStyle = gradient(ctx, [442, 668, 2, 442, 668, 59], [
            [0, '#fffbd9'], [0.27, 'rgba(255,197,60,0.68)'], [1, 'rgba(255,180,40,0)']
        ], 'transparent');
        ctx.fillRect(383, 609, 118, 118);
        const r = Math.round(glint * 23);
        ctx.fillStyle = '#fffce9';
        ctx.fillRect(442 - r, 667, r * 2, 2);
        ctx.fillRect(441, 668 - r, 2, r * 2);
    }
    ctx.restore();
}

function hideCorner(ctx, dialog, fold) {
    const { picture: { x, y, w, h } } = schoolLayout;
    const depth = dialog.volume.portrait === 'paperBoat' ? 265 : 248;
    const top = y + h - depth;
    const height = Math.round((1 - fold) * depth);
    if (height === 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, top, w, height);
    ctx.clip();
    ctx.fillStyle = gradient(ctx, [x, top, x, top + depth], [
        [0, '#110e19'], [0.12, '#2f2430'], [0.95, '#191928'], [1, '#594132']
    ], '#201a26');
    ctx.fillRect(x, top, w, depth);
    dialog.classes.forEach((id, index) => {
        const baseline = top + 39 + 110 * index;
        text(ctx, ClassData[id].name, 375, baseline, 27, index ? blue : gold, 408);
        text(ctx, dialog.pair.routes[id].voice, 375, baseline + 42, 32, pale, 614, 'center', FONTS.TITLE);
    });
    const lip = top + height - 14;
    ctx.fillStyle = gradient(ctx, [x, lip, x, lip + 14], [
        [0, '#613631'], [0.35, '#ffe5a2'], [1, '#6e3e31']
    ], gold);
    ctx.fillRect(x, lip, w, 14);
    ctx.restore();
}

function readUnderleaf({ ctx, imageLoader }, dialog) {
    const { picture, close, read } = schoolLayout;
    const { pair, page, total, reader, volume } = dialog;
    const boat = volume.portrait === 'paperBoat';
    const { x, y, w, h } = picture;
    const now = Date.now();
    const time = Math.max(0, now - dialog.opened);
    const show = reader === 1 ? 0 : reader === 3 ? 1 : 1 - (1 - Math.min(1, time / 590)) ** 3;
    const title = reader === 1 ? '画角有声' : reader === 2 ? volume.title : volume.signature;
    drawAction(ctx, close, '题册', { primary: false, fontSize: 30 });
    text(ctx, title, 375, 85, 49, gold, 339, 'center', FONTS.TITLE);
    text(ctx, `${page} / ${total}`, 625, 86, 31, muted, 136);
    ctx.fillStyle = '#a58250';
    ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    if (!drawAsset(ctx, imageLoader?.getSingleImage('portrait_' + volume.portrait), x, y, w, h)) {
        ctx.fillStyle = '#191522';
        ctx.fillRect(x, y, w, h);
        drawCinnabarSeal(ctx, 329, 346, 109, boat ? '信' : '灯');
        if (reader !== 1) text(ctx, boat ? '金鱼叼着一封信，游到她手边。' : '纸底有个小人，正趴着读书。', 375, 650, 32, muted, 604);
    }
    lanternGlow(ctx, now, reader === 2 ? Math.sin(show * Math.PI) : 0, boat);
    if (boat) waterLight(ctx, now, reader === 2 ? time : -1);
    hideCorner(ctx, dialog, show);
    const hidden = boat ? '纸底下，传来一声水响。' : '画角轻轻拱了一下。';
    const rows = reader === 3 ? volume.ending : [pair.name, pair.underleaf[0], reader === 1 ? hidden : pair.underleaf[1]];
    if (reader === 3) drawCinnabarSeal(ctx, 611, 709, 82, '全');
    rows.forEach((line, i) => {
        ctx.globalAlpha = reader === 2 && i === 2 ? 0.15 + show * 0.85 : 1;
        const answer = i === 2 && reader > 1;
        text(ctx, line, 375, 888 + i * 77, answer ? 38 : 34, answer ? gold : i ? pale : muted, 654,
            'center', answer ? FONTS.TITLE : FONTS.UI);
    });
    ctx.globalAlpha = 1;
    drawAction(ctx, read, readerAction(dialog), { fontSize: 36 });
}

export function drawSchoolBook(renderer) {
    const { ctx, state, imageLoader } = renderer;
    const dialog = state.ui.dialog;
    const { pair, classes, volume, page, level } = dialog;
    ctx.save();
    ctx.fillStyle = COLORS.BACKGROUND;
    ctx.fillRect(0, 0, 750, 1334);
    ctx.globalAlpha = 0.33;
    drawAsset(ctx, imageLoader?.getSingleImage('title_scroll'), 0, 0, 750, 1334);
    ctx.globalAlpha = 1;
    ctx.fillStyle = gradient(ctx, [0, 0, 0, 1334], [
        [0, 'rgba(11,11,26,0.24)'], [0.33, 'rgba(11,11,26,0.88)'], [1, 'rgba(9,9,21,0.72)']
    ], '#181621');
    ctx.fillRect(0, 0, 750, 1334);
    if (dialog.reader || dialog.directory) {
        if (dialog.directory) drawSchoolDirectory(ctx, dialog);
        else readUnderleaf(renderer, dialog);
        ctx.restore();
        return;
    }
    text(ctx, '同局异解', 375, 85, 53, gold, 336, 'center', FONTS.TITLE);
    drawAction(ctx, schoolLayout.close, '卷首', { primary: false, fontSize: 30 });
    drawAction(ctx, schoolLayout.index, '选局', { primary: false, fontSize: 31 });
    const shift = Math.round(16 * Math.max(0, 1 - (Date.now() - dialog.opened) / 220) ** 2);
    ctx.save();
    ctx.translate(shift, 0);
    text(ctx, `${volume.label} · 第 ${page} 局 · ${pair.name}`, 375, 180, 41, pale, 632, 'center', FONTS.TITLE);
    text(ctx, pair.question, 375, 241, 32, gold, 655);
    board(ctx, level);
    rollsPanel(ctx, pair);
    ctx.restore();
    classes.forEach((id, i) => roleCard(renderer, id, schoolLayout.roles[i], i));
    navigation(ctx, state, dialog);
    ctx.restore();
}
