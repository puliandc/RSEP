import { GameConfig } from '../GameConfig.js';
import { albumEntry, albumLayout, collectedChapters } from '../ChapterAlbum.js';
import { LevelData } from '../levels/LevelData.js';
import { chapters } from '../levels/Chapters.js';
import { drawAction } from './ui/ButtonComponent.js';
import { drawAsset, isFailedAsset } from './drawAsset.js';
import { drawCinnabarSeal, drawPixelPlaque } from './utils.js';
import { drawChapterThread } from './ChapterThread.js';

const { COLORS, FONTS } = GameConfig;
const ink = '#302331';
const red = '#923126';
const numbers = '一二三四五六七八九十'.split('').concat('十一', '十二');

function text(ctx, str, x, y, size, color = ink, width = 608, align = 'center', face = FONTS.SERIF) {
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px ${face}`;
    ctx.fillText(str, x, y, width);
}

// 沿用古祠与结局横幅作入口。开图前不触发下载。
export function drawChapterRibbon({ ctx, state }) {
    const area = albumEntry(state);
    if (!area) return;
    const id = state.phase === 'victory' ? chapters.length : state.levelIndex;
    const y = area.y + area.h - 64;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 12, 24, 0.87)';
    ctx.fillRect(area.x, y, area.w, 64);
    drawCinnabarSeal(ctx, area.x + 15, y + 10, 44, '画');
    text(ctx, `第${numbers[id - 1]}幅 · ${chapters[id - 1].title}`, area.x + 77, y + 33, 30, '#fff0d0', 325, 'left');
    text(ctx, '展开画卷 〉', area.x + area.w - 10, y + 33, 28, '#ffda80', 193, 'right', FONTS.UI);
    ctx.restore();
}

export function drawChapterEntry(ctx, state, record) {
    const area = albumEntry(state);
    if (!area) return false;
    ctx.save();
    const total = collectedChapters(state);
    const summary = state.debug ? '调试局 · 进度不保存'
        : state.bestRecord?.victories ? `通关 ${state.bestRecord.victories} 次 · ${state.bestRecord.clearedClasses.length} 门派`
        : state.bestRecord?.bestFloor > total ? record : `已过第 ${total} 层画境`;
    text(ctx, summary, 244, 907, 28, COLORS.PARCHMENT, 355);
    drawAction(ctx, area, '补画人 〉', {
        subLabel: `主卷图录  ${total}/12`, fontSize: 32, subFontSize: 25, primary: false
    });
    ctx.restore();
    return true;
}

function drawScene(ctx, dialog) {
    const { image, page } = dialog;
    ctx.fillStyle = '#201c30';
    ctx.fillRect(47, 141, 656, 369);
    ctx.imageSmoothingEnabled = true;
    const drawn = drawAsset(ctx, image, 47, 141, 656, 369);
    ctx.imageSmoothingEnabled = false;
    if (!drawn) {
        text(ctx, LevelData[page - 1].name, 375, 289, 54, COLORS.PRIMARY);
        const status = dialog.failed || isFailedAsset(image) ? '画面暂缺 · 轻点重试' : '展画中';
        text(ctx, status, 375, 368, 28, COLORS.PARCHMENT);
    }
    ctx.strokeStyle = '#c69954';
    ctx.lineWidth = 3;
    ctx.strokeRect(46, 140, 658, 371);
    drawChapterThread(ctx, dialog, drawn);
}

function drawIndex(ctx, page, total) {
    for (const [index, rect] of albumLayout.pages.entries()) {
        const n = index + 1;
        const active = n === page;
        const x = rect.x + 51;
        const y = rect.y + 48;
        const color = n <= total ? '#ffdc95' : '#9c91a2';
        if (index % 6 !== 5) {
            ctx.fillStyle = n < total ? '#df6051' : '#564955';
            ctx.fillRect(x + 39, y - 1, 28, 3);
        }
        drawPixelPlaque(ctx, x - 40, y - 38, 80, 76, {
            bg: active ? '#a13626' : n <= total ? '#352737' : '#181522',
            border: active ? '#ffdf95' : n <= total ? '#ba8757' : '#4f4352',
            cut: 7, borderWidth: active ? 4 : 2, cornerStuds: false, innerBorder: null, shadowOffset: 0
        });
        text(ctx, numbers[index], x, y, 31, active ? '#fff2c7' : color, 72);
    }
}

export function drawChapterAlbum({ ctx, state }) {
    const dialog = state.ui.dialog;
    const { page, total } = dialog;
    const { title, lines } = chapters[page - 1];
    const level = LevelData[page - 1];
    ctx.save();
    ctx.fillStyle = '#100f1e';
    ctx.fillRect(0, 0, GameConfig.DESIGN_WIDTH, GameConfig.DESIGN_HEIGHT);
    drawPixelPlaque(ctx, 26, 32, 698, 1266, {
        bg: '#181522', border: '#c69a57', innerBorder: '#694c3d', cut: 14, cornerStuds: true
    });
    text(ctx, '补 画 人', 65, 88, 43, '#ffde92', 235, 'left', FONTS.TITLE);
    text(ctx, `第${numbers[page - 1]}层 · ${level.name}`, 680, 90, 29, '#ffe9bf', 357, 'right');
    ctx.fillStyle = '#eddfbf';
    ctx.fillRect(47, 510, 656, 344);
    ctx.fillStyle = '#d6b889';
    for (const x of [55, 693]) ctx.fillRect(x, 510, 2, 338);
    drawScene(ctx, dialog);
    text(ctx, title, 375, 556, 41, red, 360, 'center', FONTS.TITLE);
    for (let i = 0; i < lines.length; i++) text(ctx, lines[i], 85, 612 + 50 * i, 33, ink, 580, 'left');
    const hint = total < chapters.length ? `已收 ${total}/12 · 过第 ${total + 1} 层再添一幅` : '十二幅已齐 · 左右轻扫翻画';
    text(ctx, hint, 375, 886, 26, '#f5d293', 606, 'center', FONTS.UI);
    drawIndex(ctx, page, total);
    drawAction(ctx, albumLayout.previous, '上幅', { enabled: page > 1, primary: false, fontSize: 32 });
    drawAction(ctx, albumLayout.next, '下幅', { enabled: page < total, primary: false, fontSize: 32 });
    drawAction(ctx, albumLayout.close, state.phase === 'between_levels' ? '回古祠' : '合卷', { fontSize: 34 });
    ctx.restore();
}
