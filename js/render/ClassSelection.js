import { GameConfig } from '../GameConfig.js';
import { ClassData } from '../ClassSystem.js';
import { caseStory } from '../CaseBook.js';
import { getCaseBoard } from '../levels/CaseBoards.js';
import { drawAction } from './ui/ButtonComponent.js';
import { drawAsset } from './drawAsset.js';
import { drawCinnabarSeal, drawPixelPlaque } from './utils.js';

const { COLORS, FONTS, TEXT } = GameConfig;
const openingTips = new Map();

// 择派时只需首层提示，避免每帧重建一张完整棋盘。
function openingTip(id) {
    if (!openingTips.has(id)) openingTips.set(id, `首关 · ${getCaseBoard(id, 1).subtitle}`);
    return openingTips.get(id);
}

// 同一位置对照四派的用法、代价和时机。每行不超过 20 个全角字符。
const guides = {
    swordMaster: {
        style: '蓄势留骰',
        timing: '收剑前',
        lines: [
            '点「御剑术」蓄势，再点一次可取消。',
            '收剑时，比较剩余轻功、剩余降伏和护体。',
            '最高值化作下回合三骰之一，最多 6 点。'
        ],
        tip: '护体达到 6，出完剑也能留 6 点金骰。'
    },
    xingtianWarrior: {
        style: '燃血重投',
        timing: '配骰时',
        lines: [
            '点「干戚之舞」，重投全部三颗骰子。',
            '道行高于 1，花 1 点道行，每层限一次。',
            '只剩 1 点道行，每回合可免费重投一次。'
        ],
        tip: '只剩 1 点道行时，先想办法避开反击。'
    },
    maoshanDaoist: {
        style: '加长射程',
        timing: '配骰时',
        lines: [
            '选一颗骰子，点「符箓」把它配入射程。',
            '轻功、降伏和护体中，有一项要空着。',
            '确认破阵才消耗符箓，之前可以撤回。'
        ],
        tip: '射程再远也穿不过石壁，先看准空隙。'
    },
    geomancer: {
        style: '免费重投',
        timing: '配骰时',
        lines: [
            '点「风水术」，重投全部三颗骰子。',
            '不扣道行，已配好的骰子也会一起重投。',
            '新点数可能更低，无法换回原来的点数。'
        ],
        tip: '三颗骰子都不够破防时，再试试手气。'
    }
};

const stats = [
    [TEXT.FOOTWORK, 'speed', COLORS.FOOTWORK],
    [TEXT.SUBJUGATION, 'attack', COLORS.ATTACK],
    [TEXT.GOLDEN_BELL, 'defense', COLORS.DEFENSE],
    [TEXT.RANGE, 'range', COLORS.RANGE]
];

function button(ctx, rect, label, options = {}) {
    drawAction(ctx, rect, label, { primary: false, fontSize: 30, ...options });
}

function drawHeading(ctx, panel, data) {
    const x = panel.x + 28;
    const y = panel.y + 52;
    drawCinnabarSeal(ctx, x, y - 27, 54, data.name[0]);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.TEXT;
    ctx.font = `bold 44px ${FONTS.TITLE}`;
    ctx.fillText(data.name, x + 72, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.PARCHMENT_DARK;
    ctx.font = `26px ${FONTS.SERIF}`;
    ctx.fillText(data.title, panel.x + panel.w - 28, y);
}

function drawPortrait(renderer, panel, stage, data) {
    const { ctx, imageLoader, state } = renderer;
    const x = panel.x + 28;
    const y = stage.y;
    const side = stage.x - x - 22;
    const portrait = imageLoader?.getSingleImage(data.portraitKey);
    if (!drawAsset(ctx, portrait, x, y, side, side)) {
        ctx.fillStyle = COLORS.UI_PANEL_INNER;
        ctx.fillRect(x, y, side, side);
        const offset = Math.round((side - 96) / 2);
        drawCinnabarSeal(ctx, x + offset, y + offset, 96, data.name[0]);
    }
    ctx.strokeStyle = COLORS.UI_BORDER_SUB;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, side, side);
    const cleared = state.caseId ? state.book?.cases?.[state.caseId]?.classes : state.bestRecord?.clearedClasses;
    if (cleared?.includes(data.id)) {
        drawCinnabarSeal(ctx, x + side - 62, y + 10, 52, '通', '#23694f');
    }
}

function drawPreview(renderer, stage, data) {
    const { ctx, imageLoader } = renderer;
    const { x, y, w, h } = stage;
    const center = Math.round(x + w / 2);
    const spriteHeight = h - 46;
    ctx.fillStyle = COLORS.UI_PANEL_INNER;
    ctx.fillRect(x, y, w, h);
    const tile = imageLoader?.getImage(0, 'floor');
    if (tile) {
        ctx.save();
        ctx.globalAlpha = 0.75;
        drawAsset(ctx, tile, center - 54, y + spriteHeight - 108, 108, 108);
        ctx.restore();
    }
    const drawn = renderer.drawShowcaseAnimation({ x, y, w, h: spriteHeight }, data.id, spriteHeight);
    if (!drawn) drawCinnabarSeal(ctx, center - 36, y + Math.round(spriteHeight / 2) - 36, 72, data.name[0]);
    ctx.textAlign = 'center';
    ctx.font = `bold 26px ${FONTS.UI}`;
    ctx.fillStyle = COLORS.ACTIVE;
    ctx.fillText('点此演武', center, y + h - 22);

    const cellWidth = Math.round(w / 2);
    for (let i = 0; i < stats.length; i++) {
        const [label, key, color] = stats[i];
        const sx = x + (i % 2) * cellWidth;
        const sy = y + h + 34 + Math.floor(i / 2) * 48;
        ctx.fillStyle = color;
        ctx.fillRect(sx + 14, sy - 11, 6, 22);
        ctx.fillStyle = COLORS.PARCHMENT;
        ctx.font = `26px ${FONTS.UI}`;
        ctx.textAlign = 'left';
        ctx.fillText(label, sx + 31, sy);
        ctx.font = `bold 31px ${FONTS.NUM}`;
        ctx.textAlign = 'right';
        ctx.fillText(String(data.stats[key]), sx + cellWidth - 21, sy);
    }
}

function drawSkill(ctx, panel, data) {
    const guide = guides[data.id];
    const skill = data.skills[0];
    const cadence = skill.cooldown === 'per_level' ? '每层一次' : '依道行而定';
    const left = panel.x + 28;
    const right = panel.x + panel.w - 28;
    const y = panel.y + panel.h - 366;
    ctx.fillStyle = COLORS.UI_BORDER_SUB;
    ctx.fillRect(left, y, right - left, 2);
    ctx.fillStyle = data.accentColor;
    ctx.fillRect(left, y, 80, 4);

    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.ACTIVE;
    ctx.font = `bold 38px ${FONTS.TITLE}`;
    ctx.fillText(skill.name, left, y + 48);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.PARCHMENT_DARK;
    ctx.font = `26px ${FONTS.UI}`;
    ctx.fillText(`${guide.timing} · ${cadence}`, right, y + 48);

    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.TEXT;
    ctx.font = `29px ${FONTS.UI}`;
    guide.lines.forEach((line, i) => ctx.fillText(line, left, y + 107 + i * 48, right - left));

    const tipY = y + 291;
    drawCinnabarSeal(ctx, left, tipY - 23, 46, '诀');
    ctx.fillStyle = COLORS.PRIMARY;
    ctx.font = `bold 27px ${FONTS.UI}`;
    ctx.fillText(guide.tip, left + 62, tipY, right - left - 62);
}

export function drawClassSelectionScreen(renderer, layoutMap) {
    const { ctx, state, imageLoader } = renderer;
    const { DESIGN_WIDTH: w, DESIGN_HEIGHT: h } = GameConfig;
    const ids = Object.keys(layoutMap.icons);
    const selected = ids[state.ui.classSelectionIndex] || ids[0];
    const data = ClassData[selected];
    const panel = layoutMap.showcase;
    const center = Math.round(w / 2);
    ctx.save();
    ctx.fillStyle = COLORS.BACKGROUND;
    ctx.fillRect(0, 0, w, h);
    const backdrop = imageLoader?.getSingleImage('title_scroll');
    if (backdrop) {
        ctx.globalAlpha = 0.2;
        drawAsset(ctx, backdrop, 0, 0, w, h);
        ctx.globalAlpha = 1;
    }

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.PRIMARY;
    const story = state.caseId && caseStory(state.caseId);
    if (story) {
        const width = 2 * (center - layoutMap.backBtn.x - layoutMap.backBtn.w - 12);
        ctx.font = `bold 26px ${FONTS.UI}`;
        ctx.fillText(`第 ${state.caseId} 案 · 择派`, center, layoutMap.title.y + 6, width);
        ctx.font = `bold 40px ${FONTS.TITLE}`;
        ctx.fillStyle = COLORS.TEXT;
        ctx.fillText(story.title, center, layoutMap.title.y + 52, width);
    } else {
        ctx.font = `bold 46px ${FONTS.TITLE}`;
        ctx.fillText(TEXT.CHOOSE_CLASS, center, layoutMap.title.y + 30);
    }
    button(ctx, layoutMap.backBtn, story ? '回本案' : '卷首');
    button(ctx, layoutMap.helpBtn, '秘典');

    drawPixelPlaque(ctx, panel.x, panel.y, panel.w, panel.h, {
        cut: 10, border: COLORS.UI_BORDER_SUB, innerBorder: null
    });
    drawHeading(ctx, panel, data);
    drawPortrait(renderer, panel, layoutMap.showcaseStage, data);
    drawPreview(renderer, layoutMap.showcaseStage, data);
    drawSkill(ctx, panel, data);

    for (const id of ids) {
        button(ctx, layoutMap.icons[id], ClassData[id].name, {
            primary: id === selected, subLabel: guides[id].style, subFontSize: 26
        });
    }
    if (layoutMap.trialBtn) {
        button(ctx, layoutMap.trialBtn, '试一招', {
            subLabel: state.checkpoint ? '保留原局' : '固定骰面', fontSize: 33, subFontSize: 24
        });
    }
    button(ctx, layoutMap.confirmBtn, `以${data.name}${story ? '入案' : '入画'}`, {
        primary: true, variant: 'cinnabar', fontSize: story ? 34 : 38,
        subLabel: story ? openingTip(state.caseId) : '', subFontSize: 26
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.PARCHMENT_DARK;
    ctx.font = `26px ${FONTS.UI}`;
    let hint = '左右滑动画卷，或点选门派';
    if (renderer.showShortcuts) hint = story ? '方向键切换门派 · 回车入案' : '方向键换派 · T 试招 · 回车入画';
    ctx.fillText(hint, center, layoutMap.confirmBtn.y + layoutMap.confirmBtn.h + 54);
    ctx.restore();
}
