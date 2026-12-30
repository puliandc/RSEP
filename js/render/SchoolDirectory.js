import { schoolLayout, solvedCount } from '../SchoolBook.js';
import { schoolVolumes } from '../levels/SchoolPairs.js';
import { ClassData } from '../ClassSystem.js';
import { GameConfig } from '../GameConfig.js';
import { text } from './BookArt.js';
import { drawAction } from './ui/ButtonComponent.js';
import { drawPixelPlaque } from './utils.js';

const gold = '#f2c373';
const blue = '#89e3de';
const muted = '#d4c9b6';
const ink = '#181622';

function chapter(ctx, pair, { solved, focus }) {
    const { id, name, routes } = pair;
    const { x, y, w, h } = schoolLayout.pages[id - 1];
    const current = id === focus;
    const left = Object.keys(routes).filter(role => !solved[id]?.includes(role));
    const roles = left.map(key => ClassData[key].name.slice(0, 2));
    const subtitle = left.length === 2 ? roles.join(' · ') : left.length ? '待破 · ' + roles[0] : '双破 · 可读';
    const color = left.length === 2 ? muted : left.length ? blue : gold;
    drawPixelPlaque(ctx, x, y, w, h, {
        bg: current ? '#f2d099' : left.length ? '#211e2c' : '#382625',
        border: current ? '#fff5d8' : left.length === 2 ? '#685d67' : color,
        innerBorder: null, cut: 8, cornerStuds: false, shadowOffset: 2
    });
    text(ctx, String(id), x + 30, y + 32, 28, current ? '#774426' : color, 39);
    text(ctx, name, x + 126, y + 32, 34, current ? ink : '#ffefd3', 148, 'center', GameConfig.FONTS.TITLE);
    text(ctx, subtitle, x + 107, y + 73, 27, current ? ink : color, 190);
}

export function drawSchoolDirectory(ctx, dialog) {
    const { missing, solved } = dialog;
    const { close, jump, pages } = schoolLayout;
    drawAction(ctx, close, '回本局', { primary: false, fontSize: 30 });
    text(ctx, '同局目录', 375, 85, 51, gold, 339, 'center', GameConfig.FONTS.TITLE);
    text(ctx, '第 ' + dialog.focus + ' 局', 628, 86, 29, muted, 146);
    for (const volume of schoolVolumes) {
        const { pairs } = volume;
        const y = pages[pairs[0].id - 1].y - 35;
        text(ctx, volume.label, 82, y, 28, muted, 76);
        text(ctx, volume.title, 132, y, 34, gold, 280, 'left', GameConfig.FONTS.TITLE);
        text(ctx, `${solvedCount(volume, solved)} / ${pairs.length * 2} 式`, 700, y, 28, muted, 249, 'right');
        pairs.forEach(pair => chapter(ctx, pair, dialog));
    }
    drawAction(ctx, jump, missing ? '找未破' : '回到本局', {
        subLabel: missing ? `第 ${missing} 局` : '两册全破', fontSize: 34, subFontSize: 25
    });
}
