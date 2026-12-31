import { nextEvidenceQuestion } from '../Revisit.js';
import { homeIssue } from '../HomeProgress.js';
import { isMainDefeat } from '../Defeat.js';
import { canRest, shrineAvailable, shrineEnemies, shrineUpgrades } from '../Shrine.js';
import { reviveButton } from '../Interaction.js';
import { caseResultButtons } from '../ArchiveLayout.js';
import { GameConfig } from '../GameConfig.js';
import { ClassData } from '../ClassSystem.js';
import { lanternEpilogue } from '../levels/LanternEpilogues.js';
import { CASE_COUNT, caseStory } from '../CaseBook.js';
import { LevelData } from '../levels/LevelData.js';
import { drawChapterRibbon } from './ChapterAlbum.js';
import { drawAction } from './ui/ButtonComponent.js';
import { drawAsset } from './drawAsset.js';
import { drawCinnabarSeal, drawPixelHeart, drawPixelPlaque } from './utils.js';

const { COLORS, FONTS, TEXT } = GameConfig;

function line(ctx, text, x, y, size, color = COLORS.TEXT, align = 'center', face = FONTS.UI, width = GameConfig.DESIGN_WIDTH) {
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px ${face}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, Math.round(x), Math.round(y), width);
}

function action(ctx, rect, label, subLabel = '', primary = false, enabled = true) {
    drawAction(ctx, rect, label, { subLabel, primary, enabled, fontSize: 30, subFontSize: 26 });
}

function panelFrame(ctx, rect, border, extraHeight = 0, victory = false) {
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = COLORS.BACKGROUND;
    ctx.fillRect(0, 0, GameConfig.DESIGN_WIDTH, GameConfig.DESIGN_HEIGHT);
    ctx.globalAlpha = 1;
    if (victory) {
        const seconds = Date.now() / 1000;
        for (let i = 0; i < 24; i++) {
            const x = Math.round((i * 97 + Math.sin(seconds + i) * 36) % GameConfig.DESIGN_WIDTH);
            const y = Math.round((seconds * (45 + i % 4 * 15) + i * 83) % GameConfig.DESIGN_HEIGHT);
            ctx.fillStyle = i % 3 ? COLORS.ACTIVE : COLORS.CINNABAR_LIGHT;
            ctx.fillRect(x, y, 6, 6);
        }
    }
    drawPixelPlaque(ctx, rect.x, rect.y, rect.w, rect.h + extraHeight, {
        border, cut: 10, shadowOffset: 8
    });
}

// 保持原图比例。古祠的灵葫与石碑在画面下部，胜利卷轴在上部。
function banner(renderer, rect, key, height, focus, fallback) {
    const { ctx } = renderer;
    const x = rect.x + 20;
    const y = rect.y + 84;
    const width = rect.w - 40;
    const img = renderer.imageLoader?.getSingleImage(key);
    let drawn = false;
    if (img) {
        const sw = img.width || 800;
        const sh = img.height || 450;
        const crop = Math.min(sh, Math.round(sw * height / width));
        drawn = drawAsset(ctx, img, 0, Math.round((sh - crop) * focus), sw, crop, x, y, width, height);
    }
    if (!drawn) {
        ctx.fillStyle = COLORS.UI_PANEL_INNER;
        ctx.fillRect(x, y, width, height);
        line(ctx, fallback, x + width / 2, y + height / 2, 32, COLORS.PARCHMENT, 'center', FONTS.TITLE);
    }
    ctx.strokeStyle = COLORS.UI_BORDER_SUB;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, width, height);
}

// 羽、剑、盾、弓、灵葫共用 32 格线稿，不依赖字体图标或额外图集。
const shrineIcons = {
    upg_speed: [[4, 27, 22, 9], [8, 22, 8, 14, 13, 8, 20, 5, 29, 3, 25, 13, 19, 15, 23, 16, 17, 21, 8, 22],
        [2, 29, 13, 29], [18, 26, 26, 26]],
    upg_attack: [[10, 18, 24, 4, 29, 3, 28, 8, 14, 22], [7, 16, 16, 25], [11, 21, 5, 27],
        [3, 25, 7, 29], [14, 18, 23, 9]],
    upg_defense: [[16, 3, 27, 7, 27, 16, 24, 22, 16, 29, 8, 22, 5, 16, 5, 7, 16, 3],
        [16, 8, 22, 11, 22, 16, 16, 23, 10, 16, 10, 11, 16, 8]],
    upg_range: [[4, 6, 13, 8, 20, 12, 24, 19, 26, 28, 4, 6], [3, 29, 28, 4],
        [21, 5, 28, 4, 27, 11], [4, 23, 4, 28, 9, 28]],
    heal: [[13, 3, 19, 3, 19, 7, 23, 11, 20, 16, 25, 21, 25, 25, 21, 29, 11, 29, 7, 25,
        7, 21, 12, 16, 9, 11, 13, 7, 13, 3], [12, 16, 20, 16], [16, 20, 16, 26], [13, 23, 19, 23]]
};
const ordinals = '一二三四五六七八九十'.split('').concat('十一', '十二');

function shrineCard(ctx, state, rect, key) {
    const { player } = state;
    const { x, y, w, h } = rect;
    const enabled = shrineAvailable(state, key);
    const selected = enabled && state.ui.shrineChoice === key;
    const color = enabled ? COLORS.ACTIVE : COLORS.LOCKED_TEXT;
    drawPixelPlaque(ctx, x, y, w, h, {
        bg: selected ? '#473323' : COLORS.UI_PANEL_INNER,
        border: selected ? COLORS.ACTIVE : enabled ? COLORS.UI_BORDER_SUB : COLORS.DISABLED,
        innerBorder: selected ? COLORS.PRIMARY : null, borderWidth: selected ? 4 : 2, cornerStuds: false
    });
    const cy = Math.round(y + h / 2);
    const left = x + (key === 'heal' ? 102 : 44);
    ctx.beginPath();
    for (const points of shrineIcons[key]) {
        ctx.moveTo(left + points[0] * 2, cy - 32 + points[1] * 2);
        for (let i = 2; i < points.length; i += 2) ctx.lineTo(left + points[i] * 2, cy - 32 + points[i + 1] * 2);
    }
    if (selected) {
        ctx.moveTo(x + w - 43, y + 25);
        ctx.lineTo(x + w - 35, y + 33);
        ctx.lineTo(x + w - 20, y + 16);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.stroke();
    const title = enabled ? COLORS.TEXT : COLORS.LOCKED_TEXT;
    const value = enabled ? COLORS.PARCHMENT : COLORS.LOCKED_TEXT;
    if (key === 'heal') {
        line(ctx, '回春', left + 88, cy, 35, title, 'left', FONTS.TITLE);
        line(ctx, enabled ? `道行 ${player.hp} → ${player.maxHp}` : '道行已满', left + 209, cy, 32, value, 'left');
    } else {
        const { stat, name } = shrineUpgrades[key];
        line(ctx, name, left + 88, cy - 23, 35, title, 'left', FONTS.TITLE);
        line(ctx, enabled ? `${player[stat]} → ${player[stat] + 1}` : `${player[stat]} · 已满`, left + 88, cy + 23, 32, value, 'left');
    }
}

function shrineEncounter(ctx, rect, next, hidden) {
    const { x, y, w, h } = rect;
    const middle = Math.round(y + h / 2);
    const arrow = x + w - 25;
    const dy = hidden ? -6 : 6;
    line(ctx, '下层敌情', x + 10, middle, 30, COLORS.TEXT, 'left');
    line(ctx, hidden ? '展开' : '收起', arrow - 30, middle, 28, COLORS.ACTIVE, 'right');
    ctx.beginPath();
    ctx.moveTo(arrow - 12, middle + dy);
    ctx.lineTo(arrow, middle - dy);
    ctx.lineTo(arrow + 12, middle + dy);
    ctx.strokeStyle = COLORS.ACTIVE;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = COLORS.UI_BORDER_SUB;
    ctx.fillRect(x, y + h - 5, w, 2);
    if (hidden) return;
    const { group, stats } = shrineEnemies(next);
    const center = x + w / 2;
    line(ctx, group, center, y + h + 24, 29, next.isBoss ? COLORS.WARNING : COLORS.TEXT, 'center', FONTS.UI, w - 20);
    line(ctx, stats, center, y + h + 64, 28, COLORS.PARCHMENT, 'center', FONTS.UI, w - 20);
}

function shrineChoices(ctx, panels, state, next) {
    const { panel, heal, confirm, upgradeOptions } = panels;
    const { player, ui: { shrineChoice: choice, shrineEnemyHidden } } = state;
    for (const key of Object.keys(upgradeOptions)) shrineCard(ctx, state, upgradeOptions[key], 'upg_' + key);
    shrineCard(ctx, state, heal, 'heal');
    shrineEncounter(ctx, panels.enemy, next, shrineEnemyHidden);

    const center = panel.x + panel.w / 2;
    const unsaved = !state.debug && state.checkpointSaved === false;
    if (choice === 'upg_range' && player.class === 'maoshanDaoist' && player.baseRange + 1 === state.maxUsefulRange) {
        line(ctx, '升满后本局符箓停用', center, confirm.y - (unsaved ? 64 : 44), 27, COLORS.WARNING);
    }
    if (unsaved) line(ctx, '进度尚未保存，请勿关闭游戏', center, confirm.y - 28, 27, COLORS.WARNING);
    const available = shrineAvailable(state, choice);
    const label = choice === 'heal' ? '回满道行' : shrineUpgrades[choice]?.effect;
    drawAction(ctx, confirm, available ? `${label} · 确认出发` : '请先选择', {
        primary: true, enabled: available, variant: 'cinnabar', fontSize: 36
    });
}

export function drawBetweenLevelsModal(renderer, panels) {
    const { ctx, state } = renderer;
    const { player, levelIndex } = state;
    const { panel } = panels;
    const left = panel.x + 30;
    const right = panel.x + panel.w - 30;
    const top = panel.y;
    const next = state.nextLevel || LevelData[levelIndex];

    ctx.save();
    panelFrame(ctx, panel, COLORS.PRIMARY);
    line(ctx, '画境古祠', left, top + 45, 44, COLORS.ACTIVE, 'left', FONTS.TITLE);
    if (canRest(state)) drawAction(ctx, panels.later, '稍后再选', { fontSize: 27, primary: false });
    banner(renderer, panel, 'banner_shrine', 176, 0.65, `第 ${levelIndex} 层告捷`);

    if (!state.caseId) drawChapterRibbon(renderer);
    // 第十层没有新手记，用祠图底边留一个未解的问题，不遮挡下一层的敌情。
    if (state.caseId && levelIndex === 10) {
        const question = nextEvidenceQuestion(state);
        if (question) {
            ctx.fillStyle = 'rgba(18, 14, 27, 0.86)';
            ctx.fillRect(Math.round(panel.x + 21), Math.round(top + 210), Math.round(panel.w - 42), 48);
            line(ctx, question + '下层可取证', panel.x + panel.w / 2, top + 234, 29,
                COLORS.PARCHMENT, 'center', FONTS.SERIF, panel.w - 64);
        }
    }
    if (next?.monsters.length) {
        line(ctx, `第${ordinals[next.id - 1]}层 · ${next.name}`, left, top + 303, 32, COLORS.ACTIVE, 'left', FONTS.TITLE, 390);
        drawPixelHeart(ctx, right - 185, top + 303, 4);
        line(ctx, `道行 ${player.hp} / ${player.maxHp}`, right, top + 303, 30, COLORS.TEXT, 'right', FONTS.UI, 159);
        shrineChoices(ctx, panels, state, next);
    }
    ctx.restore();
}

function drawStats(ctx, panel, stats) {
    const top = panel.y + 366;
    const width = panel.w - 40;
    const left = panel.x + 20;
    ctx.fillStyle = COLORS.UI_PANEL_INNER;
    ctx.fillRect(left, top, width, 108);
    const values = [stats.turnsTaken, stats.monstersSlain, stats.skillsUsed];
    const labels = ['回合', '斩妖', '秘术'];
    for (let i = 0; i < labels.length; i++) {
        const center = left + (i + 0.5) * width / labels.length;
        line(ctx, String(values[i] || 0), center, top + 34, 36, COLORS.ACTIVE, 'center', FONTS.NUM);
        line(ctx, labels[i], center, top + 78, 26, COLORS.PARCHMENT);
        if (i > 0) {
            ctx.fillStyle = COLORS.UI_BORDER_SUB;
            ctx.fillRect(Math.round(left + i * width / labels.length), top + 21, 2, 66);
        }
    }
}

function victorySummary(ctx, state, center, top, className) {
    const record = state.bestRecord;
    line(ctx, `${className}勘破十二重画境`, center, top + 517, 30);
    if (record?.fastestTurns && !state.debug) {
        line(ctx, `累计通关 ${record.victories} 次 · 最快 ${record.fastestTurns} 回合`, center, top + 565, 27, COLORS.ACTIVE);
    }
    if (homeIssue(state)) {
        const pending = homeIssue(state) === 'record';
        const risk = state.floorReadError ? '主卷受保护，原档未改动' : pending
            ? '战绩尚未写入本机，原进度已保留' : '通关已计入，待清理上次存档';
        line(ctx, risk, center, top + 616, 26, COLORS.WARNING);
    } else if (record?.clearedClasses && !state.debug) {
        line(ctx, `已通关门派  ${record.clearedClasses.length} / ${Object.keys(ClassData).length}`,
            center, top + 616, 26, COLORS.PARCHMENT_DARK);
    } else if (state.debug) {
        line(ctx, '调试局不写入战绩', center, top + 616, 26, COLORS.PARCHMENT_DARK);
    }
}

function caseSummary(ctx, state, center, top, className) {
    const entry = state.book?.cases?.[state.caseId];
    line(ctx, `${className}勘破《${caseStory(state.caseId).title}》`, center, top + 517, 30);
    if (entry?.best && !state.debug) {
        const cleared = entry.classes?.length || 0;
        line(ctx, `本案最快 ${entry.best} 回合 · 通关门派 ${cleared} / ${Object.keys(ClassData).length}`,
            center, top + 565, 27, COLORS.ACTIVE, 'center', FONTS.UI, 600);
    }
    if (state.debug) {
        line(ctx, '调试局不写入案册', center, top + 616, 26, COLORS.PARCHMENT_DARK);
    } else if (state.bookSaveError || state.checkpointSaved === false) {
        line(ctx, '案册保存失败，关闭游戏可能丢失进度。', center, top + 616, 26, COLORS.WARNING);
    } else if (entry?.ms) {
        const seconds = Math.max(1, Math.round(entry.ms / 1000));
        const minutes = Math.floor(seconds / 60);
        line(ctx, `首通操作用时约 ${minutes} 分 ${seconds % 60} 秒`, center, top + 616, 26, COLORS.PARCHMENT_DARK);
    } else if (entry?.best) {
        line(ctx, '本案首通未计时', center, top + 616, 26, COLORS.PARCHMENT_DARK);
    }
}

function defeatSummary(ctx, state, center, top, className) {
    const hit = state.lastHit;
    if (hit?.hp > 0) {
        const survive = Math.floor(hit.attack / hit.hp) + 1;
        const hint = survive <= state.player.baseDefense + 6 + (state.sigilAtEnd?.guard || 0)
            ? `当时剩 ${hit.hp} 道行，护体达到 ${survive} 就能撑住。`
            : '护体配 6 仍会倒下，试着绕到石壁后。';
        line(ctx, `合击 ${hit.attack} · 护体 ${hit.defense} · 伤害 ${hit.damage}`, center, top + 517, 30);
        line(ctx, hint, center, top + 565, 27, COLORS.ACTIVE);
    } else {
        line(ctx, `${className}道行耗尽`, center, top + 517, 30);
        line(ctx, '试着用石壁挡住妖物的视线。', center, top + 565, 27, COLORS.ACTIVE);
    }
    if (state.checkpoint) {
        const used = state.checkpoint.reviveUsed || state.checkpoint.rerollUsed;
        const note = state.ui.reviveCancelled ? '未复活 · 机会仍在，也可免费重试本层。'
            : used ? '保留入层强化，已用的广告次数不返还。' : '保留入层强化，从本层起点重新掷骰。';
        line(ctx, note, center, top + 616, 26, COLORS.PARCHMENT_DARK);
    }
}

export function drawEndGameModal(renderer, endLayout, isVictory = false) {
    const { ctx, state } = renderer;
    const { panel, retryBtn, menuBtn, recoverBtn } = endLayout;
    const { player, levelIndex, levelName, caseId } = state;
    const center = panel.x + panel.w / 2;
    const title = isVictory ? (caseId ? '此案已结' : TEXT.VICTORY) : TEXT.GAME_OVER;
    if (!isVictory && isMainDefeat(state)) {
        ctx.save();
        panelFrame(ctx, panel, COLORS.CINNABAR_LIGHT);
        line(ctx, title, center, panel.y + 45, 44, COLORS.ACTIVE, 'center', FONTS.TITLE);
        const art = renderer.imageLoader?.getSingleImage('banner_gameover');
        const width = panel.w - 40;
        const height = Math.round(width * 9 / 16);
        if (!drawAsset(ctx, art, panel.x + 20, panel.y + 84, width, height)) {
            drawPixelHeart(ctx, Math.round(center), panel.y + 84 + Math.round(height / 2), 9, false);
        }
        action(ctx, retryBtn, '原地重开本关', '', true);
        action(ctx, menuBtn, '回到游戏开始');
        ctx.restore();
        return;
    }
    const className = ClassData[player.class]?.name || '侠客';
    const retry = !isVictory && state.checkpoint;
    const revive = !isVictory && state.canRevive;
    const reviveBtn = revive && reviveButton(state);
    const recover = !isVictory && state.canRecoverAtShrine;
    const related = isVictory && (caseId || !homeIssue(state));
    const caseButtons = isVictory && caseId ? caseResultButtons(endLayout) : null;
    const bottomBtn = caseButtons?.picks || reviveBtn || (recover || related ? recoverBtn : menuBtn);
    const extra = Math.max(0, bottomBtn.y + bottomBtn.h + 36 - panel.y - panel.h);

    ctx.save();
    panelFrame(ctx, panel, isVictory ? COLORS.ACTIVE : COLORS.CINNABAR_LIGHT, extra, isVictory);
    drawCinnabarSeal(ctx, panel.x + 25, panel.y + 21, 48, isVictory ? '捷' : '殁');
    line(ctx, title, panel.x + 90, panel.y + 45, 44, COLORS.ACTIVE, 'left', FONTS.TITLE);
    const location = caseId ? `第 ${caseId} 案 · 第 ${levelIndex} 层` : `第 ${levelIndex} 层 · ${levelName}`;
    line(ctx, location, panel.x + panel.w - 28, panel.y + 45, 28, COLORS.TEXT, 'right', FONTS.UI, 350);
    banner(renderer, panel, isVictory ? 'banner_victory' : 'banner_gameover', 262,
        isVictory ? 0.12 : 0.5, `${className} · ${title}`);
    if (isVictory && !caseId) drawChapterRibbon(renderer);
    drawStats(ctx, panel, state.stats || {});
    if (isVictory && caseId) caseSummary(ctx, state, center, panel.y, className);
    else if (isVictory) victorySummary(ctx, state, center, panel.y, className);
    else defeatSummary(ctx, state, center, panel.y, className);

    if (state.revisit) {
        line(ctx, '重访不影响本案进度，重试时骰序不变。', center, panel.y + 616, 26, COLORS.PARCHMENT_DARK);
        action(ctx, retryBtn, '再试取证', '免费 · 从本层开始', true);
        action(ctx, menuBtn, '回旁证');
        ctx.restore();
        return;
    }
    if (isVictory && !caseId && homeIssue(state)) {
        const retry = state.recordReadError || state.floorReadError ? '重读进度'
            : state.recordSaveError ? '重存战绩' : '重试清理';
        action(ctx, retryBtn, retry, '不会重复计算通关', true);
        action(ctx, menuBtn, '返回封面');
        ctx.restore();
        return;
    }
    if (caseId && isVictory && caseId < CASE_COUNT) {
        action(ctx, retryBtn, '下一案', `《${caseStory(caseId + 1).title}》`, true);
    } else {
        const restart = caseId ? (isVictory ? '再战本案' : '免费重试') : '同门再战';
        action(ctx, retryBtn, retry ? '免费重试本层' : restart,
            retry ? `入层道行 ${retry.hp} / ${player.maxHp}` : `${className} · 第 1 层`, true);
    }
    action(ctx, menuBtn, caseId ? '回案册' : '另择门派');
    if (related && !caseId) {
        action(ctx, recoverBtn, '画外异闻', '翻阅案卷，解残局，寻守灯人的来信');
    } else if (caseButtons) {
        const letter = lanternEpilogue(caseId);
        const read = state.book.solved?.[letter.id] != null;
        action(ctx, caseButtons.letter, read ? '重读守灯余话' : '接下守灯委托', `《${letter.title}》 · 第 ${letter.id} 题`);
        const done = state.archive?.lamps ?? 0;
        action(ctx, caseButtons.picks, `本案七局 ${done}/7`,
            done === 7 ? '七局已破 · 可选局重温' : '三道残局 · 四道守灯，含上方委托');
    }
    if (recover) {
        const attribute = TEXT.ATTRIBUTES[state.checkpoint.upgraded];
        action(ctx, recoverBtn, '改选回春 · 免费重试',
            `退回上次${attribute}强化，满道行重入本层`);
    }
    if (revive) {
        action(ctx, reviveBtn, state.debug ? '模拟广告 · 原地复活' : '看广告 · 原地复活',
            `恢复 ${state.reviveHp} 道行 · 保留战场 · 每局一次`);
    }
    ctx.restore();
}
