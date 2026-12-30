import { GameConfig } from '../GameConfig.js';
import { collectedChapters } from '../ChapterAlbum.js';
import { drawAsset } from './drawAsset.js';
import { drawCinnabarSeal, gradient } from './utils.js';

const { DESIGN_WIDTH: width, DESIGN_HEIGHT: height, FONTS, COLORS } = GameConfig;
const coverFade = [[0, 'rgba(9, 10, 21, 0)'], [0.37, 'rgba(9, 10, 21, 0.73)'], [1, 'rgba(9, 10, 21, 0.95)']];
// 沿来路从提灯人脚边数到最高处的檐灯，一幅画亮一盏。
const lights = [
    [505, 799], [588, 764], [421, 731], [460, 716], [485, 689], [376, 558],
    [400, 476], [584, 468], [687, 481], [650, 402], [436, 395], [572, 382]
];
const couplet = '一卷丹青藏百鬼三枚骨骰定乾坤';

function drawNight(ctx, time, count) {
    // 灯火与原图的灯芯对齐。只动亮部，使瓦片、房梁、人物保持稳定。
    ctx.save();
    ctx.fillStyle = '#fff0a5';
    for (let i = 0; i < lights.length; i++) {
        const [x, y] = lights[i];
        const glow = Math.sin(time * 2.2 + i * 1.6) * 0.09 + Math.sin(time * 5 + i) * 0.03;
        const lit = i < count;
        if (lit) {
            ctx.globalAlpha = 0.13 + glow * 0.5;
            ctx.fillRect(x - 14, y - 13, 28, 27);
            ctx.fillRect(x - 6, y - 18, 12, 37);
            ctx.fillRect(x - 19, y - 6, 38, 13);
        }
        ctx.globalAlpha = (lit ? 0.73 : 0.19) + glow;
        ctx.fillRect(x - 4, y - 5, 8, 11);
        ctx.globalAlpha = (lit ? 0.21 : 0.06) + glow * 0.45;
        ctx.fillRect(x - 10, y - 9, 20, 19);
    }
    for (let i = 0; i < 17; i++) {
        const x = Math.round(297 + (i * 113 % 378) + Math.sin(time * 0.54 + i) * 38);
        const y = Math.round(900 - (time * (12 + i % 4 * 6) + i * 53) % 710);
        const size = i % 3 ? 3 : 5;
        const wisp = Math.max(0, 0.36 + 0.55 * Math.sin(time * 1.8 + i));
        ctx.globalAlpha = wisp;
        ctx.fillRect(x, y, size, size);
        ctx.globalAlpha = wisp * 0.14;
        ctx.fillRect(x - 4, y - 4, size + 8, size + 8);
    }
    ctx.restore();
}

function drawSignature(ctx, title) {
    ctx.imageSmoothingEnabled = true;
    const drawn = drawAsset(ctx, title, 143, 189, 150, 620);
    ctx.imageSmoothingEnabled = false;
    if (!drawn) {
        ctx.font = `bold 106px ${FONTS.TITLE}`;
        ctx.fillStyle = COLORS.PRIMARY;
        for (const [i, char] of Array.from('画中诡事录').entries()) ctx.fillText(char, 218, 255 + i * 119);
    }
    ctx.fillStyle = 'rgba(7, 14, 27, 0.65)';
    ctx.fillRect(72, 233, 50, 493);
    ctx.fillStyle = '#c6a575';
    ctx.fillRect(74, 233, 2, 493);
    ctx.fillRect(119, 233, 2, 493);
    ctx.font = `bold 27px ${FONTS.SERIF}`;
    ctx.fillStyle = '#ffe8b3';
    for (let i = 0; i < couplet.length; i++) {
        ctx.fillText(couplet[i], 97, 257 + i * 33 + (i < 7 ? 0 : 15));
    }
    drawCinnabarSeal(ctx, 74, 743, 47, '诡');
}

export function drawInkCover({ ctx, imageLoader, state }) {
    const bg = imageLoader?.getSingleImage('title_scroll');
    const title = imageLoader?.getSingleImage('scroll_title');
    ctx.save();
    ctx.fillStyle = COLORS.BACKGROUND;
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.imageSmoothingEnabled = true;
    const background = drawAsset(ctx, bg, 0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    if (background) {
        drawNight(ctx, Date.now() / 1000, state ? collectedChapters(state) : 0);
        ctx.fillStyle = gradient(ctx, [0, 766, 0, 1188], coverFade, 'rgba(9, 10, 21, 0.74)');
        ctx.fillRect(0, 766, width, height - 766);
    }
    if (background || title) drawSignature(ctx, title);
    else {
        ctx.font = `bold 74px ${FONTS.TITLE}`;
        ctx.fillStyle = COLORS.PRIMARY;
        ctx.fillText('画 中 诡 事 录', 375, 431);
        ctx.font = `bold 30px ${FONTS.SERIF}`;
        ctx.fillStyle = COLORS.PARCHMENT;
        ctx.fillText('一卷丹青藏百鬼 · 三枚骨骰定乾坤', 375, 511);
    }
    ctx.strokeStyle = 'rgba(223, 177, 91, 0.47)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, width - 40, height - 40);
    ctx.restore();
}

export function drawRecord(ctx, label, debug) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.PRIMARY;
    ctx.fillRect(89, 915, 36, 2);
    ctx.fillRect(625, 915, 36, 2);
    ctx.fillRect(130, 912, 8, 8);
    ctx.fillRect(612, 912, 8, 8);
    ctx.fillStyle = debug ? COLORS.ACTIVE : COLORS.PARCHMENT;
    ctx.font = `bold 28px ${FONTS.SERIF}`;
    ctx.fillText(label, 375, 916, 454);
    ctx.restore();
}
