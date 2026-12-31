// 卷首、确认、秘典和入层横幅。战斗、选派和结算各自维护画面。
import { CaseStories } from '../levels/CaseStories.js';
import { needsVictoryCheck } from '../HomeProgress.js';
import { actForLevel, GameConfig } from '../GameConfig.js';
import { battleVista, drawVista, roomForVista } from './SkyFrame.js';
import { resumeAction, resumeDetail } from './Resume.js';
export { drawBetweenLevelsModal, drawEndGameModal } from './Results.js';
import { drawSpirit } from './MoonCourt.js';
import { CaseMonsters } from '../monsters/CaseMonsters.js';
import { MonsterData } from '../monsters/MonsterData.js';
import { drawFeedbackPage, drawRewardReview } from './FeedbackPage.js';
import { drawAction } from './ui/ButtonComponent.js';
import { drawChapterEntry } from './ChapterAlbum.js';
import { drawInkCover, drawRecord } from './InkCover.js';
import { drawCinnabarSeal, drawPixelPlaque } from './utils.js';
import { drawFrames } from './drawAsset.js';

import { MONSTER_SPRITE_MAP } from '../AssetManifests.js';

function dialogText(state) {
    const floor = state.checkpoint?.levelIndex;
    switch (state.ui.dialog.kind) {
        case 'retryRecord':
            return ['本机战绩已变更', '其他页面已更新战绩。', '重读后会放弃本页尚未保存的战绩。', '保留本页', '重读战绩'];
        case 'retryBook':
        case 'retryFloor': {
            const subject = state.ui.dialog.kind === 'retryBook' ? '案册' : '主卷';
            return ['重读' + subject, '成功后将用本机存档替换临时进度。', '若读取失败，仍可继续本次试玩。', '保留试玩', '重读' + subject];
        }
        case 'leave':
            if (state.revisit) return ['暂别取证', '这次走法不会保留，随时可重访。', '不影响本案进度和结案战绩。', '继续取证', '回旁证'];
            if (state.riddle) return ['暂别残局', '未完成的走法不会保留。', '题目和骰面固定，可以随时从头再试。', '继续破局',
                state.archive?.study?.tale ? '回故人篇' : state.archive?.study ? '回对照局' : state.archive?.picks ? '回七局' : '回残局册'];
            if (!state.caseId) return ['暂别画境', '保留当前战局，下次从这里继续。',
                state.debug ? '调试局只在本页保留，刷新后清空。'
                    : state.checkpointSaved ? '已出剑的结果不能撤回。' : '本机未能保存，关闭游戏可能丢失进度。',
                '继续战斗', '返回封面'];
            return ['暂别画境', `下次从第 ${floor} 层开头重新挑战。`,
                state.checkpoint?.rewardTurn ? '将放弃已领回合，已用广告次数不返还。'
                    : state.debug ? '调试局仅在本页保留，不写入本机。'
                    : state.checkpointSaved ? '保留入层时的道行和强化，本层战斗将重置。' : '本机未能保存，关闭游戏可能丢失进度。',
                '继续战斗', state.caseId ? '回案册' : '返回封面'];
        case 'restart':
            return ['原地重开本关', '完整观看一次广告，从本关起点重开。',
                `道行恢复至 ${state.checkpoint.hp}/${state.player.maxHp}，保留配点，重新投骰。`,
                '取消', state.debug ? '模拟看完' : '观看广告'];
        case 'restartRiddle':
            return ['从头破局', `已经走到第 ${state.stats.turnsTaken} 回合。`,
                '重新开始会清空本题走法，骰面保持不变。', '继续破局', '从头再来'];
        case 'recover': {
            const { upgraded, hp } = state.checkpoint;
            const attr = GameConfig.TEXT.ATTRIBUTES[upgraded];
            const value = state.checkpoint[upgraded];
            return ['改选灵葫回春', `撤回上次古祠强化，${attr} ${value} → ${value - 1}。`,
                `入层道行 ${hp} → ${state.player.maxHp}。本层重新开始，不能撤销。`, '保留强化', '回春重试'];
        }
        case 'missLamp':
            return ['还差一步守灯', '这是末回合，没站上灯就收剑会判负。', '轻功还够。点灯格走过去，再核对预伤。', '继续行动', '仍然结束'];
        case 'lethal': {
            const { totalAttack, defense, predictedDamage, attackers } = state.threatPreview;
            const { player, turnSystem } = state;
            const flank = attackers?.find(a => turnSystem?.firstBlockingWall(player.x, player.y, a.fromX, a.fromY));
            return ['现在结束回合会倒下', `合击 ${totalAttack} ÷ 护体 ${defense}，将损 ${predictedDamage} 点道行。`,
                state.selectedTile ? '尚未走到金框位置，预演不会自动移动。'
                    : flank ? `${flank.name}${GameConfig.TEXT.FLANK_DAMAGE}，你只剩 ${player.hp} 点道行。`
                        : `当前只剩 ${player.hp} 点道行。可返回查看战局。`,
                '继续行动', '仍然结束'];
        }
        case 'blood':
            return ['燃血重投', `道行 ${state.player.hp} → ${state.player.hp - 1}，重新掷出全部三颗骰子。`,
                '清空当前配骰。本层只能燃血一次。', '保留配骰', '燃血重投'];
        case 'replace':
            if (state.caseId) return ['重开本案', `将覆盖本案第 ${floor} 层的存档。`, '保留已读故事、战绩和其他案卷。', '保留存档', '重开本案'];
            return ['另开新局', `将覆盖第 ${floor} 层的存档。`, '新选的门派将从第一层开始。', '取消', '确认新局'];
        case 'revive':
        case 'reroll': {
            const { title, line1, line2, detail } = state.ui.dialog.advice;
            if (state.ui.dialog.advice.hopeless) {
                const back = state.ui.dialog.kind === 'revive' ? '返回战败页' : '返回战斗';
                return [title, line2, detail, back];
            }
            return [title, line1, line2, '取消', '观看广告', detail];
        }
        default:
            if (state.ui.dialog.clearFailed) return ['清除进度失败', '本机暂时无法清除本局。', '请稍后再点「回到游戏开始」。', '知道了'];
            if (state.ui.dialog.storage) {
                if (state.storageProtected && !state.caseId) return ['主卷存档受保护',
                    '无法核对本机进度，已停止写入。', '可回到游戏开始，在封面重读存档。', '知道了'];
                if (state.checkpoint?.battle?.kind === 'paid') return ['重开资格待保存',
                    '已看完广告，请勿退出。', '再点重开可重试保存，无需再看广告。', '知道了'];
                const book = state.caseId ? '案册' : '主卷';
                const home = state.caseId ? '案册' : '封面';
                return ['暂缓观看', state.storageProtected ? book + '存档已变更，未消耗机会。' : '暂时无法核对存档，未消耗机会。',
                    state.storageProtected ? '可继续本局，或回' + home + '重读本机进度。' : '本次未播放，稍后可重新尝试。', '知道了'];
            }
            if (state.phase === 'game_over' && !state.caseId) return ['广告暂不可用',
                '本次没有重开。', '可稍后重试，或免费回到游戏开始。', '知道了'];
            return ['广告暂不可用', '本次未消耗机会。', '可继续游玩，稍后再试。', '知道了'];
    }
}

export function drawDialog(renderer, layout) {
    const { ctx, state } = renderer;
    const { panel } = layout;
    const center = Math.round(panel.x + panel.w / 2);
    const [title, line1, line2, cancel, confirm, detail] = dialogText(state);
    ctx.save();
    ctx.globalAlpha = 0.84;
    ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
    ctx.fillRect(0, 0, GameConfig.DESIGN_WIDTH, GameConfig.DESIGN_HEIGHT);
    ctx.globalAlpha = 1;
    drawPixelPlaque(ctx, panel.x, panel.y, panel.w, panel.h, { cut: 10, shadowOffset: 8 });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 42px ${GameConfig.FONTS.TITLE}`;
    ctx.fillStyle = GameConfig.COLORS.PRIMARY;
    ctx.fillText(title, center, panel.y + 67);
    ctx.font = `28px ${GameConfig.FONTS.UI}`;
    ctx.fillStyle = GameConfig.COLORS.TEXT;
    ctx.fillText(line1, center, panel.y + (detail ? 124 : 150), panel.w - 44);
    ctx.font = `26px ${GameConfig.FONTS.UI}`;
    ctx.fillStyle = GameConfig.COLORS.PARCHMENT_DARK;
    ctx.fillText(line2, center, panel.y + (detail ? 171 : 201), panel.w - 44);
    if (detail) {
        ctx.fillStyle = state.ui.dialog.advice.highlight ? '#87edcd' : GameConfig.COLORS.TEXT;
        ctx.fillText(detail, center, panel.y + 216, panel.w - 44);
    }
    if (state.ui.dialog.pending) {
        const action = state.ui.dialog.waitAction?.();
        ctx.fillStyle = GameConfig.COLORS.TEXT;
        if (action) {
            const loading = action === 'cancelLoading';
            drawAction(ctx, layout.cancel, loading ? '取消加载' : '放弃等待', {
                primary: false, subLabel: loading ? '保留本次机会' : '不领奖，机会保留', subFontSize: 24
            });
            const { x, y, w, h } = layout.confirm;
            ctx.fillText(loading ? '广告加载中…' : '正在等待广告结果…', Math.round(x + w / 2), Math.round(y + h / 2), w);
        } else {
            ctx.fillText('正在等待广告结果…', center, panel.y + 305);
        }
    } else if (confirm) {
        const watch = state.ui.dialog.advice;
        const suggest = !!watch?.highlight;
        drawAction(ctx, layout.cancel, cancel, { primary: !suggest });
        drawAction(ctx, layout.confirm, watch && state.debug ? '模拟看完' : confirm, { primary: suggest });
    } else {
        drawAction(ctx, layout.dismiss, cancel);
    }
    ctx.restore();
}

/**
 * 1. 卷首封面页 (Title Screen)
 */
export function drawTitleScreen(renderer, titleLayout) {
    const { ctx } = renderer;
    drawInkCover(renderer);
    const { bestRecord, checkpoint, debug, audioMuted } = renderer.state;
    const { recommendPractice } = titleLayout;
    let record = recommendPractice ? '「替我牵住线头。」每过一层添一画' : '四大门派  ·  十二重画境';
    if (debug) record = '调试局 · 模拟广告，不写入本机进度';
    else if (bestRecord?.victories > 0) {
        record = `通关 ${bestRecord.victories} 局  ·  已通关门派 ${bestRecord.clearedClasses.length}/4`;
    } else if (bestRecord?.bestFloor > 1) {
        record = `最高抵达第 ${bestRecord.bestFloor} 层画境`;
    }
    const { floorReadError } = renderer.state;
    if (titleLayout.retry) drawAction(ctx, titleLayout.retry, titleLayout.retry.label, { primary: false, fontSize: 29 });
    else if (!drawChapterEntry(ctx, renderer.state, record)) drawRecord(ctx, record, debug);
    if (needsVictoryCheck(renderer.state)) {
        drawAction(ctx, titleLayout.continueBtn, '核对末层战绩', { subLabel: '重读后可继续，已通关的旧局将清理', subFontSize: 24 });
        drawAction(ctx, titleLayout.newBtn, '另开新局', { primary: false });
    } else if (checkpoint) {
        drawAction(ctx, titleLayout.continueBtn, resumeAction(checkpoint), {
            subLabel: floorReadError ? '临时试玩 · 退出后不保留' : resumeDetail(checkpoint),
            subFontSize: 24
        });
        drawAction(ctx, titleLayout.newBtn, '另开新局', { primary: false });
    } else if (floorReadError) {
        drawAction(ctx, titleLayout.startBtn, '临时入画', { primary: false, subLabel: '旧存档受保护 · 本次进度不保存', subFontSize: 24 });
    } else {
        drawAction(ctx, titleLayout.startBtn, recommendPractice ? '直接入画' : '展 卷 入 画', {
            primary: !recommendPractice, subLabel: recommendPractice ? '主卷 · 十二层' : '择选门派，挑战十二重画境', subFontSize: 24
        });
    }
    drawAction(ctx, titleLayout.practiceBtn, recommendPractice ? '初入画境 · 学破阵' : '三回合练习', {
        primary: recommendPractice, subLabel: recommendPractice ? GameConfig.TEXT.PRACTICE.NOTICE : '固定骰面 · 可重练',
        fontSize: recommendPractice ? 37 : 30, subFontSize: 24
    });
    drawAction(ctx, titleLayout.archiveBtn, '画外异闻', {
        primary: false, subLabel: '案卷 · 残局', fontSize: 31, subFontSize: 24
    });
    drawAction(ctx, titleLayout.schoolBtn, '同局异解', { primary: false, fontSize: 30 });
    drawAction(ctx, titleLayout.helpBtn, '玩法与设置', { primary: false, fontSize: 29 });
    drawAction(ctx, titleLayout.audioBtn, audioMuted ? '声音已关' : '声音已开', { primary: false, fontSize: 29 });
}

const rules = [
    ['先配三骰', '点骰子再点属性槽，也能拖动互换。', '一键配骰有备选时，再点可切换。', '出剑前返回起点，可以重新配骰。'],
    ['再走位', '配齐前可预演，配齐后点青格移动。', '直走耗 2，斜走耗 3。长按妖物查详情。', '妖物会绕墙。金箭头指向虚影，虚线标攻击力。'],
    ['出剑破防', '阴影表示隔墙，双方都打不到对方。', '射程内无遮挡，一剑按盾牌数字扣降伏。', '每剑减一格血，返回只退到最近出剑处。'],
    ['结束回合', '妖物先移动再合击。合击÷护体，舍去小数。', '合击 8、护体 5，损 1 点道行。护体 9 则免伤。', '清场可点前往阶梯。点关名重看提示。']
];

function diceRules({ practice, riddle, school, ui }, body) {
    if (practice) return [
        '首轮点金框骰，再点金框槽，不能撤回。',
        '后两轮可点骰撤回，也能拖动互换。',
        '第二轮「试配一次」，第三轮「帮我配骰」。'
    ];
    if (riddle) body[1] = ui.riddleGuide
        ? '点「停指引」后，可再点「提示」看解法。'
        : '骰面固定，点「提示」看解法和指引。';
    else if (school) body[1] = school.guide
        ? '跟金框试招，点「自己试」收起指引。'
        : '点「看指引」，跟着金框练习秘术。';
    return body;
}

function goalRule({ practice, school, riddle, revisit, debug }, standard) {
    if (practice) return '练习斩一只蝎子就赢，主卷清场后走阶梯。';
    if (school) return `${school.rolls.length} 回合内斩尽妖物，末轮别提前收剑。`;
    if (riddle?.keepHp) return `妖袭后至少余 ${riddle.keepHp} 点道行，本折才达标。`;
    if (riddle) return '达成题目目标后收剑，妖袭后须存活。';
    if (revisit) return '先经过「证」字格，再斩最后一妖。';
    if (debug) return '清场后可点「前往阶梯」自动赶路。';
    return standard;
}

const tactics = {
    giantScorpion: ['借墙避开合击，再逐只击破。', '有 4 点降伏就够出一剑。'],
    flyingHead: ['射程很远，先利用石壁遮挡。', '攒够 6 点降伏就能连斩两剑。'],
    mandrill: ['移动慢，防御很高。', '降伏 7 能刺，护体 8 挡一只。'],
    dragon: ['能打到 5 格外，别只靠距离躲。', '靠墙走位，或把大骰分给护体。']
};

function guidePage(ctx, renderer, x, y, index, monsters, spirits) {
    const accents = ['#eec87c', '#78ead4', '#ff9182', '#90caff'];
    const color = accents[index];
    ctx.fillStyle = '#231e2e';
    ctx.fillRect(x, y, 624, 186);
    ctx.fillStyle = color;
    ctx.fillRect(x, y + 6, 5, 174);
    const key = Object.keys(spirits ? CaseMonsters : tactics)[index];
    const m = (spirits ? CaseMonsters : MonsterData)[key];
    let [title, ...body] = rules[index];
    let indent = 22;
    if (monsters) {
        let drawn;
        if (spirits) drawn = drawSpirit(renderer, key, x + 72, y + 95, 116);
        else {
            const sprites = renderer.state.spriteAnimationManager?.spriteCache.get(MONSTER_SPRITE_MAP[key]);
            drawn = drawFrames(ctx, sprites?.get('idle'), Math.floor(Date.now() / 240), x + 18, y + 32, 110);
        }
        if (!drawn) drawCinnabarSeal(ctx, x + 36, y + 59, 72, m.name[0]);
        title = m.name + ' · ' + m.title;
        const tips = spirits ? m.trait.split('。').filter(Boolean).map(line => line + '。') : tactics[key];
        body = [`血 ${m.hp}   攻 ${m.attack}   防 ${m.defense}   速 ${m.speed}   射程 ${m.range}`, ...tips];
        indent = 140;
    } else if (index === 0) body = diceRules(renderer.state, body);
    else if (index === 3) body[2] = goalRule(renderer.state, body[2]);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 32px ${GameConfig.FONTS.TITLE}`;
    ctx.fillStyle = color;
    ctx.fillText(title, x + indent, y + 32, 606 - indent);
    ctx.font = `${monsters ? 26 : 29}px ${GameConfig.FONTS.UI}`;
    ctx.fillStyle = GameConfig.COLORS.TEXT;
    for (let i = 0; i < body.length; i++) {
        ctx.fillText(body[i], x + indent, y + 78 + i * 39, 606 - indent);
    }
}

export function drawHelpModal(renderer, layout) {
    const { ctx, state } = renderer;
    const { panel, rulesTab, bestiaryTab, spiritsTab, settingsTab, closeBtn } = layout;
    const rewards = state.rewardReview && state.ui.helpTab === 'rewards';
    const settings = rewards || state.ui.helpTab === 'settings';
    const spirits = state.ui.helpTab === 'spirits';
    const monsters = spirits || state.ui.helpTab === 'bestiary';
    ctx.save();
    ctx.fillStyle = 'rgba(9, 6, 15, 0.86)';
    ctx.fillRect(0, 0, GameConfig.DESIGN_WIDTH, GameConfig.DESIGN_HEIGHT);
    drawPixelPlaque(ctx, panel.x, panel.y, panel.w, panel.h, { cut: 12, shadowOffset: 8 });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 42px ${GameConfig.FONTS.TITLE}`;
    ctx.fillStyle = GameConfig.COLORS.PRIMARY;
    ctx.fillText(rewards ? '本次激励核对' : settings ? '声音与触感' : monsters ? '图鉴 · 基础属性' : '画中秘典', 375, panel.y + 53);
    drawAction(ctx, rulesTab, '法则', { primary: !monsters && !settings, fontSize: 30 });
    drawAction(ctx, bestiaryTab, '主卷妖物', { primary: monsters && !spirits, fontSize: 28 });
    drawAction(ctx, spiritsTab, '异闻妖物', { primary: spirits, fontSize: 28 });
    drawAction(ctx, settingsTab, '设置', { primary: settings, fontSize: 30 });
    if (rewards) drawRewardReview(renderer, layout);
    else if (settings) drawFeedbackPage(renderer, layout.feedbackRows);
    else {
        for (let i = 0; i < rules.length; i++) {
            guidePage(ctx, renderer, rulesTab.x, panel.y + 213 + i * 202, i, monsters, spirits);
        }
    }
    drawAction(ctx, closeBtn, '合上秘典');
    ctx.restore();
}

export function drawChapterUnfurlBanner(renderer) {
    const ui = renderer.state.ui;
    const until = ui?.chapterBannerUntil;
    const now = Date.now();
    if (!until || now >= until) {
        if (ui?.chapterBannerBounds) ui.chapterBannerBounds = null;
        return;
    }

    const remaining = until - now;
    const total = GameConfig.UI.BANNER_MS;
    const elapsed = total - remaining;

    let alpha = 1;
    let expand = 1;
    if (elapsed < 260) {
        expand = elapsed / 260;
        alpha = expand;
    } else if (remaining < 360) {
        alpha = remaining / 360;
    }

    const ctx = renderer.ctx;
    const cx = Math.round(GameConfig.DESIGN_WIDTH / 2);
    const cy = 470;
    const fullW = 630;
    const curW = Math.max(80, Math.round(fullW * expand));
    const vista = roomForVista(renderer.viewport) ? null : battleVista(renderer.state);
    const artHeight = vista ? 145 : 0;
    const h = 169 + artHeight;
    const rx = Math.round(cx - curW / 2);
    const ry = Math.round(cy - 169 / 2) - artHeight;
    // 命中按上一帧实画的卷轴，含短屏插画和两端轴头。未画出的区域仍可操作。
    ui.chapterBannerBounds = { x: rx - 12, y: ry - 14, w: curW + 24, h: h + 28, until };

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

    ctx.fillStyle = 'rgba(22, 17, 30, 0.94)';
    ctx.fillRect(rx, ry, curW, h);
    if (vista) drawVista(ctx, vista, rx + 2, ry + 2, curW - 4, artHeight - 2);
    ctx.strokeStyle = GameConfig.COLORS.PRIMARY;
    ctx.lineWidth = 3;
    ctx.strokeRect(rx, ry, curW, h);

    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(rx - 12, ry - 10, 14, h + 20);
    ctx.fillRect(rx + curW - 2, ry - 10, 14, h + 20);
    ctx.fillStyle = GameConfig.COLORS.PRIMARY;
    ctx.fillRect(rx - 10, ry - 14, 10, 6);
    ctx.fillRect(rx + curW, ry - 14, 10, 6);
    ctx.fillRect(rx - 10, ry + h + 8, 10, 6);
    ctx.fillRect(rx + curW, ry + h + 8, 10, 6);

    if (expand > 0.94) {
        const act = actForLevel(renderer.state.levelIndex);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const { caseId, archive } = renderer.state;
        ctx.font = `bold 25px ${GameConfig.FONTS.UI}`;
        ctx.fillStyle = act.borderAccent;
        ctx.fillText(caseId ? `${CaseStories[archive.region].name} · 第 ${caseId} 案` : act.name, cx, cy - 51);

        ctx.font = `bold 37px ${GameConfig.FONTS.TITLE}`;
        ctx.fillStyle = GameConfig.COLORS.TEXT;
        ctx.fillText(`第 ${renderer.state.levelIndex} 层 · ${renderer.state.levelName}`, cx, cy - 3, fullW - 46);

        ctx.font = `28px ${GameConfig.FONTS.SERIF}`;
        ctx.fillStyle = GameConfig.COLORS.PARCHMENT;
        ctx.fillText(renderer.state.levelSubtitle || '', cx, cy + 49, fullW - 46);
    }

    ctx.restore();
}
