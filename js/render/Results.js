import { nextEvidenceQuestion } from '../Revisit.js';
import { homeIssue } from '../HomeProgress.js';
import { canRest, shrineAvailable, shrineUpgrades, shrineHint, shrineRangeLabel } from '../Shrine.js';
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

function breakDefense(enemy, attack, compact = false) {
    if (!enemy) return '提高破防能力';
    const needed = enemy.defense - attack;
    if (compact) return needed > 0 ? `现需${needed}点骰` : '基础可破防';
    return needed > 0 ? `降伏配 ${needed} 可破防` : '基础降伏可破防';
}

// 异闻各层有混编，首领也不一定是防御最高的敌人。
function caseEncounter(ctx, panel, next, attack) {
    const counts = new Map();
    let strongest = next.monsters[0];
    for (const monster of next.monsters) {
        const name = monster.isBoss ? `首领${monster.name}` : monster.name;
        counts.set(name, (counts.get(name) || 0) + 1);
        if (monster.defense > strongest.defense) strongest = monster;
    }
    const group = Array.from(counts, ([name, count]) => count > 1 ? `${name}×${count}` : name).join('、');
    const threshold = breakDefense(strongest, attack, true);
    const y = panel.y + 294;
    line(ctx, `第${next.id}层 · ${next.name}`, panel.x + 30, y, 29, COLORS.ACTIVE, 'left', FONTS.UI, 268);
    line(ctx, `最高防${strongest.defense} · ${threshold}`, panel.x + panel.w - 30, y, 27, COLORS.TEXT, 'right', FONTS.UI, 320);
    line(ctx, group, panel.x + panel.w / 2, panel.y + 339, 28,
        next.isBoss ? COLORS.WARNING : COLORS.PARCHMENT, 'center', FONTS.UI, panel.w - 60);
    return strongest;
}

function soloGuard(power, base) {
    if (base > power) return '单击已可免伤';
    const required = power + 1 - base;
    return required > 6 ? '单敌仍需避让' : `配 ${required} 点挡攻 ${power}`;
}

function shrineChoices(ctx, panels, state, enemy, next) {
    const { panel, heal, confirm, upgradeOptions } = panels;
    const { player: p, ui: { shrineChoice: choice } } = state;
    const available = shrineAvailable(state, choice);
    const cap = !shrineAvailable(state, 'upg_range');
    const attacker = next.monsters.reduce((a, b) => b.attack > a.attack ? b : a);
    const power = attacker.attack;
    const { speed, attack, defense, range } = upgradeOptions;
    action(ctx, speed, `轻功  ${p.baseSpeed} → ${p.baseSpeed + 1}`, '直走耗 2 · 斜走耗 3', choice === 'upg_speed');
    action(ctx, attack, `降伏  ${p.baseAttack} → ${p.baseAttack + 1}`, breakDefense(enemy, p.baseAttack + 1), choice === 'upg_attack');
    action(ctx, defense, `护体  ${p.baseDefense} → ${p.baseDefense + 1}`, soloGuard(power, p.baseDefense + 1), choice === 'upg_defense');
    action(ctx, range, cap ? '射程已满' : `射程  ${p.baseRange} → ${p.baseRange + 1}`,
        shrineRangeLabel(state, next), choice === 'upg_range', !cap);
    const canHeal = shrineAvailable(state, 'heal');
    action(ctx, heal, '灵葫回春', canHeal ? `道行 ${p.hp} → ${p.maxHp}　·　放弃本次强化` : '道行已满', choice === 'heal', canHeal);
    const center = panel.x + panel.w / 2;
    const label = choice === 'heal' ? '回满道行' : shrineUpgrades[choice]?.[1];
    const hint = shrineHint(state, next, enemy, attacker);
    line(ctx, hint, center, panel.y + 844, 30, COLORS.ACTIVE, 'center', FONTS.UI, panel.w - 50);
    let outcome = '回春和强化只能选一项，出发前可改选';
    if (available && choice !== 'heal' && canHeal) outcome = `以 ${p.hp} 点道行入层，战败可改选回春`;
    else if (!choice && !state.caseId && p.hp === 3 && canHeal) {
        outcome = next.monsters.length >= 3 ? `下层有${next.monsters.length}妖，先强化若败可改回春`
            : '还剩3点，可先强化，战败可免费改选回春';
    }
    const unsaved = !state.debug && state.checkpointSaved === false;
    line(ctx, unsaved ? '进度尚未保存，请勿关闭游戏' : outcome, center, panel.y + 901, 26,
        unsaved ? COLORS.WARNING : COLORS.PARCHMENT);
    drawAction(ctx, confirm, available ? `${label} · 入第 ${next.id} 层` : '请先选择', {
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
    let enemy = next?.monsters[0];

    ctx.save();
    panelFrame(ctx, panel, COLORS.PRIMARY);
    line(ctx, '画境古祠', left, top + 45, 44, COLORS.ACTIVE, 'left', FONTS.TITLE);
    if (canRest(state)) drawAction(ctx, panels.later, '稍后再选', { fontSize: 27, primary: false });
    drawPixelHeart(ctx, right - 177, top + 45, 4);
    line(ctx, `道行 ${player.hp} / ${player.maxHp}`, right, top + 45, 29, COLORS.TEXT, 'right');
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
    if (enemy && state.caseId) {
        enemy = caseEncounter(ctx, panel, next, player.baseAttack);
    } else if (enemy) {
        line(ctx, `将入第 ${next.id} 层 · ${next.name}`, left, top + 294, 30, COLORS.ACTIVE, 'left');
        const group = `${next.isBoss ? '首领 · ' : ''}${enemy.name} × ${next.monsters.length}`;
        line(ctx, group, right, top + 294, 28, next.isBoss ? COLORS.WARNING : COLORS.TEXT, 'right');
        line(ctx, `血 ${enemy.hp}  攻 ${enemy.attack}  防 ${enemy.defense}  射程 ${enemy.range}`,
            left, top + 338, 26, COLORS.PARCHMENT_DARK, 'left');
        line(ctx, '当前' + breakDefense(enemy, player.baseAttack), right, top + 338, 26, COLORS.TEXT, 'right', FONTS.UI, 292);
    }
    line(ctx, '参悟古碑 · 选一项强化至本局结束', panel.x + panel.w / 2, top + 385, 27, COLORS.PRIMARY);
    if (enemy) shrineChoices(ctx, panels, state, enemy, next);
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
