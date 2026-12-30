import { GameConfig } from '../GameConfig.js';
import { autoAssignVisible, inspectionTarget } from '../Interaction.js';
import { ClassData } from '../ClassSystem.js';
import { otherSchool } from '../SchoolBook.js';
import { schoolTakeaway } from './SchoolGuide.js';
import { practiceHint } from '../Practice.js';
import { drawCinnabarSeal, drawPixelPlaque } from './utils.js';
import { drawAction } from './ui/ButtonComponent.js';

const { COLORS, FONTS, TEXT, TILE_SIZE, GRID_OFFSET_X, GRID_OFFSET_Y } = GameConfig;

function tileRect(x, y) {
    return { x: GRID_OFFSET_X + x * TILE_SIZE, y: GRID_OFFSET_Y + y * TILE_SIZE, w: TILE_SIZE, h: TILE_SIZE };
}

function hintRect(layout, target) {
    const [action, key] = target.split(':');
    if (action === 'tile') {
        const [x, y] = key.split(',').map(Number);
        return tileRect(x, y);
    }
    if (action === 'drag' || action === 'recall') return layout.dice[key];
    if (action === 'skill') return layout.skillButton;
    if (action === 'trial') return layout.autoAssignBtn;
    if (action === 'tray') return layout.diceArea;
    if (action === 'slot') return layout.slots[key];
    return action === 'auto' ? layout.autoAssignBtn : layout.primaryButton;
}

function frameCorners(ctx, rect, pad) {
    const size = 22;
    for (const ix of [-1, 1]) {
        for (const iy of [-1, 1]) {
            const x = rect.x + (ix === 1 ? rect.w : 0) + ix * pad;
            const y = rect.y + (iy === 1 ? rect.h : 0) + iy * pad;
            ctx.moveTo(x - ix * size, y);
            ctx.lineTo(x, y);
            ctx.lineTo(x, y - iy * size);
        }
    }
}

export function drawPracticeFocus(renderer, next) {
    const { ctx, state } = renderer;
    if (!next || inspectionTarget(state)) return;
    // 只在棋盘与骰盘之间叠放一张教学浮窗。后两轮留出右侧试配按钮。
    const { skillButton: slot, autoAssignBtn: auto } = state.ui.layout;
    const width = (autoAssignVisible(state) ? auto.x - 12 : auto.x + auto.w) - slot.x;
    const center = Math.round(slot.x + width / 2);
    ctx.save();
    drawPixelPlaque(ctx, slot.x, slot.y, width, slot.h, {
        bg: COLORS.BACKGROUND_OVERLAY, border: COLORS.PRIMARY,
        shadowOffset: 6, cut: 8, cornerStuds: false
    });
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.ACTIVE;
    ctx.font = `bold 33px ${FONTS.UI}`;
    ctx.fillText(next.action, center, slot.y + 26, width - 28);
    ctx.fillStyle = COLORS.TEXT;
    ctx.font = `29px ${FONTS.UI}`;
    ctx.fillText(next.reason, center, slot.y + 61, width - 28);
    ctx.restore();
    drawGuideFocus(renderer, next);
}

// 练习与解题使用同一种金框，不覆盖拖动中的骰子。
export function drawGuideFocus({ ctx, state }, next) {
    if (!next?.target) return;
    const { layout } = state.ui;
    ctx.save();
    const now = Date.now();
    const nudge = now < state.practice?.nudgeUntil;
    const pad = Math.round(3 + 2 * Math.sin(now / 190)) + (nudge ? 3 : 0);
    ctx.beginPath();
    if (next.target === 'preview') {
        // 两格同时亮起。已有预演路线时只提示另一格，保留所选格的「拟」字与路线。
        const { plannedLanding, allocationMoves } = state.turnSystem;
        for (const { x, y } of allocationMoves) {
            if (x === plannedLanding?.x && y === plannedLanding.y) continue;
            frameCorners(ctx, tileRect(x, y), pad - 8);
        }
    } else {
        const rect = hintRect(layout, next.target);
        const inside = next.target.startsWith('tile:') && (state.riddle || state.school);
        frameCorners(ctx, rect, inside ? pad - 5 : pad);
    }
    ctx.lineWidth = 11;
    ctx.strokeStyle = '#452712';
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = nudge ? '#ffffff' : '#ffdc6b';
    ctx.stroke();
    ctx.restore();
}

export function drawSchoolFocus(renderer, next) {
    const { ctx, state } = renderer;
    const { school, ui, stats } = state;
    if (school.finishedAt != null) return;
    drawAction(ctx, ui.layout.exitPractice, school.guide ? '自己试' : '看指引', {
        primary: false, fontSize: 28
    });
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.PRIMARY;
    ctx.font = `bold 26px ${FONTS.UI}`;
    const turn = stats.turnsTaken;
    const round = `第 ${turn}/${school.rolls.length} 回合`;
    let detail = school.rerolls ? '演示固定，实战随机' : '固定骰面';
    if (school.pairId) {
        const canReroll = ['xingtianWarrior', 'geomancer'].includes(school.classId)
            && state.turnSystem.classSystem.isSkillAvailable();
        if (canReroll && school.rerolls?.[turn - 1]) detail = '重投得 ' + school.rerolls[turn - 1].join(' ');
        else if (school.rolls[turn]) detail = state.swordMasterArmed ? '金骰替下轮首骰' : '下轮 ' + school.rolls[turn].join(' ');
        else detail = '最后一手';
    }
    ctx.fillText(`${round}  ·  斩尽妖物  ·  ${detail}`, 375, school.pairId && school.guide ? 1273 : 1290, 676);
    if (school.pairId && school.guide) {
        ctx.fillStyle = COLORS.TEXT;
        ctx.font = `bold 28px ${FONTS.UI}`;
        const detail = next?.off ? '不必照着走，按时斩尽也能破局'
            : next ? school.hints[turn - 1] : school.question;
        ctx.fillText(detail, 375, 1308, 671);
    }
    drawGuideFocus(renderer, next);
    ctx.restore();
}

function schoolLoss({ lastHit, player, school, monsters }) {
    const { missed } = school;
    const left = monsters.filter(m => m.hp > 0);
    const fatal = player.hp === 0 && lastHit;
    const reason = fatal ? `合击 ${lastHit.attack} ÷ 护体 ${lastHit.defense}，损 ${lastHit.damage} 点`
        : `${school.rolls.length} 回合已尽，还剩 ${left.length} 只妖物`;
    if (missed) {
        const move = missed.cost ? `花${missed.cost}轻功` : '原地';
        const hits = missed.hits > 1 ? ` · 连出${missed.hits}剑` : '';
        return [reason, `收剑前可${move}斩${missed.name}${hits}`];
    }
    if (fatal) {
        const guard = Math.floor(lastHit.attack / lastHit.hp) + 1;
        const possible = guard <= player.baseDefense + 6;
        return [reason, possible ? `原地要护体 ${guard} 才能活，也可避开合击` : '原地挡不住，试着先斩一只或移步避开'];
    }
    const cost = left.reduce((sum, m) => sum + m.hp * m.defense, 0);
    return [reason, `剩下的妖物还需 ${cost} 点降伏，试试提前出剑`];
}

function schoolResult(state, won) {
    const { home, name } = state.school;
    if (state.school.pairId) {
        const { classId, voice } = state.school;
        const [lesson, tip] = won ? [state.school.lesson, ClassData[classId].name + ' · 画边闲话'] : schoolLoss(state);
        const role = otherSchool(state);
        const issue = state.schoolReadError || state.schoolSaveError;
        const progress = issue ? '记录未写入 · 请回题册重试'
            : state.debug ? '本地调试 · 仅在本页记录'
            : role ? '再换一派，听听他的答话。' : '两派已破局 · 回题册对读两句闲话';
        return {
            title: won ? name : '再试一手', stamp: won ? '破' : '试',
            lesson, tip,
            first: won ? voice : state.school.guide ? '重来保留金框，仍可自己另找解法。' : '重来仍是这副骰，点「看指引」可跟着走。',
            second: won ? progress : '换另一派试，棋盘和骰面不变。',
            leave: role ? '换' + ClassData[role].name + '破局' : '回到题册',
            retry: role ? '回到题册' : '再试一回'
        };
    }
    const [lesson, tip] = schoolTakeaway(state);
    return {
        title: won ? name : '试招未成', stamp: won ? '成' : '试',
        lesson, tip, first: won ? '入画后照常掷骰，每层重置秘术。' : '重来仍是这副骰，可随时打开指引。',
        second: home.checkpoint ? `主卷原局保留在第 ${home.checkpoint.levelIndex} 层` : '回到择派，可继续试招或正式入画。',
        leave: '回到择派', retry: '再试一回'
    };
}

function practiceResult(state) {
    const { checkpoint } = state.practice;
    const { action, reason } = practiceHint(state);
    return {
        title: TEXT.PRACTICE.VICTORY, stamp: '破', lesson: action, tip: reason,
        first: '主卷配齐就能拔剑，有预伤也能走。',
        second: checkpoint ? `原存档保留在第 ${checkpoint.levelIndex} 层` : '点青格比预伤，清场后点阶梯按钮。',
        leave: checkpoint ? '回到封面' : '择派入画', retry: TEXT.PRACTICE.AGAIN
    };
}

export function drawPracticeEnd(renderer) {
    const { ctx, state } = renderer;
    const { panel: rect, continueBtn, retryBtn } = state.ui.layout.practiceEnd;
    const result = state.school ? schoolResult(state, state.phase === 'school_win') : practiceResult(state);
    ctx.save();
    ctx.fillStyle = 'rgba(7, 5, 14, 0.82)';
    ctx.fillRect(0, 0, GameConfig.DESIGN_WIDTH, GameConfig.DESIGN_HEIGHT);
    drawPixelPlaque(ctx, rect.x, rect.y, rect.w, rect.h, { cut: 12, shadowOffset: 10 });
    drawCinnabarSeal(ctx, 341, rect.y + 42, 68, result.stamp);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.ACTIVE;
    ctx.font = `bold 54px ${FONTS.TITLE}`;
    ctx.fillText(result.title, 375, rect.y + 164);
    ctx.font = `bold 29px ${FONTS.UI}`;
    ctx.fillStyle = COLORS.TEXT;
    ctx.fillText(`${state.stats.turnsTaken} 回合   ·   斩灭 ${state.stats.monstersSlain} 妖   ·   道行 ${state.player.hp} / ${state.player.maxHp}`, 375, rect.y + 234);
    // 末剑后直接结束练习，留足时间让玩家对照斩妖前后的合击与护体。
    ctx.font = `bold 30px ${FONTS.UI}`;
    ctx.fillStyle = COLORS.PRIMARY;
    ctx.fillText(result.lesson, 375, rect.y + 292, rect.w - 36);
    ctx.fillStyle = '#77e4ce';
    ctx.fillText(result.tip, 375, rect.y + 336, rect.w - 36);
    ctx.font = `27px ${FONTS.UI}`;
    ctx.fillStyle = COLORS.PARCHMENT;
    ctx.fillText(result.first, 375, rect.y + 394, rect.w - 36);
    ctx.fillText(result.second, 375, rect.y + 434, rect.w - 36);
    drawAction(ctx, continueBtn, result.leave);
    drawAction(ctx, retryBtn, result.retry, { primary: false });
    ctx.restore();
}
