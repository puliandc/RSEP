import { defeatPlaying, isMainDefeat } from './Defeat.js';
import { schoolTarget, otherSchool } from './SchoolBook.js';
import { availableHits } from './StrikePreview.js';
import { homeIssue, needsVictoryCheck } from './HomeProgress.js';
import { readingTarget } from './LanternPages.js';
import { albumEntry, albumTarget } from './ChapterAlbum.js';
import { canRest, shrineAvailable } from './Shrine.js';
import { GameConfig } from './GameConfig.js';
import { studyResult } from './StudyBook.js';
import { archiveTarget, caseResultButtons, hintLayout, riddleResultButtons } from './ArchiveLayout.js';
import { letterCase } from './levels/LanternEpilogues.js';
import { RIDDLE_COUNT, CASE_COUNT } from './CaseBook.js';

// 保留最后检视的妖物用于重投评估。超时后只撤下画面上的范围、选框和强调线。
export function inspectionTarget(state) {
    const { ui, phase } = state;
    if (!ui?.inspectedMonsterId || !(Date.now() < ui.inspectionUntil)) return null;
    return phase === 'energy' || phase === 'adventurer' ? ui.inspectedMonsterId : null;
}

// 练习首回合隐藏试配，教学浮窗可占满整行。后两轮同时让出绘制区和点击区。
export function autoAssignVisible(state) {
    return state.phase === 'energy' && !state.school && !state.riddle
        && (!state.practice || state.stats.turnsTaken > 1);
}

// 试招金框出现后隐去旧落点，连线和预伤也切回原地。关掉指引仍能看到自己的选择。
export function visibleLanding(state) {
    if (state.phase === 'adventurer' && state.school?.pairId && state.school.guide) return null;
    return state.turnSystem?.plannedLanding || state.selectedTile;
}

export function tileAt(x, y) {
    const gx = Math.floor((x - GameConfig.GRID_OFFSET_X) / GameConfig.TILE_SIZE);
    const gy = Math.floor((y - GameConfig.GRID_OFFSET_Y) / GameConfig.TILE_SIZE);
    return { gx, gy };
}

// 只对已通过射程和视线检查的目标使用。准星、落地接剑和收剑提醒要排除同一批保护对象。
export function canStrikeInRange(state, monster) {
    return availableHits(state, monster) > 0;
}

export function arrivalTarget(state, gx, gy) {
    if (state.phase !== 'adventurer' || state.travelling || state.ui.strikeOnArrival) return null;
    const monster = state.turnSystem?.getMonstersInRange().find(m => m.x === gx && m.y === gy);
    return monster && canStrikeInRange(state, monster) ? monster : null;
}

export function contains(rect, x, y) {
    return Boolean(rect && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h);
}

export function hitSlot(layout, x, y) {
    return Object.keys(layout.slots).find(key => contains(layout.slots[key], x, y));
}

// 伤害先结算，飞剑抵达前画面上仍有妖物，不能将按下或抬起当成走位。
export function isFadingAt(state, x, y) {
    return state.animationManager?.animations?.some(({ fadingTarget }) =>
        fadingTarget && fadingTarget.x === x && fadingTarget.y === y);
}

export function reviveButton(state) {
    const end = state.ui.layout.endGame;
    return state.canRecoverAtShrine ? end.lowerReviveBtn : end.reviveBtn;
}

export function resultTarget(state, primary) {
    if (isMainDefeat(state)) return primary ? 'retry' : 'abandonRun';
    if (state.revisit) return primary ? 'revisit:' + state.revisit.index : 'backToClues';
    if (!state.archive && state.phase === 'victory' && homeIssue(state)) return primary ? 'retryHome' : 'title';
    if (state.archive?.study && state.riddle) return studyResult(state)[primary ? 'primary' : 'secondary'][1];
    const picks = state.archive?.picks;
    if (picks) {
        if (!primary) return 'picks';
        if (state.phase !== 'riddle_win') return 'riddle:' + state.riddle.id;
        if (!picks.next || letterCase(state.riddle.id)) return 'letter:' + picks.caseId;
        return 'pick:' + picks.next;
    }
    if (!primary) return state.archive ? 'shelf' : 'choose';
    if (state.riddle) {
        const letter = letterCase(state.riddle.id);
        if (letter && state.phase === 'riddle_win') return 'letter:' + letter;
        const id = state.riddle.id + Number(state.phase === 'riddle_win');
        return id <= RIDDLE_COUNT ? 'riddle:' + id : 'shelf';
    }
    if (state.caseId && state.phase === 'victory' && state.caseId < CASE_COUNT) return 'case:' + (state.caseId + 1);
    return 'retry';
}

// 按下、抬起和实际派发共用一次命中规则。遮罩内空白不穿透到下一层。
export function targetAt(state, x, y) {
    const { ui, phase, player } = state;
    const { layout, dialog } = ui;
    if (!layout || defeatPlaying(state) || state.revisit?.wonAt != null) return null;
    const hit = rect => contains(rect, x, y);
    if (dialog) {
        if (dialog.pending) return hit(layout.dialog.cancel) ? dialog.waitAction?.() || null : null;
        if (dialog.kind === 'schoolBook') return schoolTarget(state, hit);
        if (dialog.kind === 'album') return albumTarget(dialog, hit);
        if (dialog.kind === 'readings') return readingTarget(dialog, hit);
        if (dialog.kind === 'talisman') {
            const { rows, cancel } = layout.dialog.talisman;
            const index = rows.findIndex(hit);
            if (index >= 0) return 'talisman:' + index;
            return hit(cancel) ? 'cancel' : null;
        }
        if (dialog.kind === 'riddleHint') {
            if (dialog.slay && dialog.branch !== 'keep' && hit(hintLayout.keep)) return 'hintBranch:keep';
            if (dialog.slay && dialog.branch !== 'slay' && hit(hintLayout.slay)) return 'hintBranch:slay';
            if (hit(hintLayout.previous) && dialog.page > 0) return 'hintPage:-1';
            if (hit(hintLayout.next) && dialog.page < state.riddle.rolls.length) return 'hintPage:1';
            if (hit(hintLayout.guide)) return 'hintGuide';
            return hit(hintLayout.close) ? 'cancel' : null;
        }
        if (dialog.kind === 'unavailable' || dialog.advice?.hopeless) return hit(layout.dialog.dismiss) ? 'cancel' : null;
        if (hit(layout.dialog.cancel)) return 'cancel';
        if (hit(layout.dialog.confirm)) return 'confirm';
        return null;
    }
    if (ui.showHelpModal) {
        const help = layout.helpModal;
        if (hit(help.rulesTab)) return 'tab:rules';
        if (hit(help.bestiaryTab)) return 'tab:bestiary';
        if (hit(help.spiritsTab)) return 'tab:spirits';
        if (hit(help.settingsTab)) return 'tab:settings';
        if (help.reviewBtn && hit(help.reviewBtn)) {
            if (ui.helpTab === 'settings') return 'tab:rewards';
            if (ui.helpTab === 'rewards') return 'tab:settings';
        }
        if (ui.helpTab === 'settings') {
            const row = help.feedbackRows.find(hit);
            if (row) return 'setting:' + row.key;
        }
        if (hit(help.closeBtn) || !hit(help.panel)) return 'closeHelp';
        return null;
    }
    if (phase === 'archive' || phase === 'story') return archiveTarget(state, hit);
    if (hit(albumEntry(state))) return 'album';
    // 只扩展上下留白。横向划出即撤销，广告及确认按钮仍按可见边界。
    const button = rect => rect && x >= rect.x && x < rect.x + rect.w
        && y >= rect.y - 8 && y < rect.y + rect.h + 8;
    if (phase === 'title') {
        const title = layout.titleScreen;
        if (hit(title.retry)) return 'retryHome';
        if (button(title.practiceBtn)) return 'practice';
        if (button(title.archiveBtn)) return 'archive';
        if (state.checkpoint && button(title.continueBtn)) return needsVictoryCheck(state) ? 'retryHome' : 'continue';
        if (button(state.checkpoint ? title.newBtn : title.startBtn)) return 'choose';
        if (button(title.schoolBtn)) return 'schoolBook';
        if (button(title.helpBtn)) return 'help';
        if (button(title.audioBtn)) return 'mute';
        return null;
    }
    if (phase === 'class_selection') {
        const cls = layout.classSelection;
        if (hit(cls.backBtn)) return 'title';
        if (hit(cls.helpBtn)) return 'help';
        if (hit(cls.trialBtn)) return 'trial';
        if (hit(cls.confirmBtn)) return 'select';
        if (hit(cls.showcaseStage)) return 'slide:stage';
        if (hit(cls.showcase)) return 'slide:card';
        const id = Object.keys(cls.icons).find(key => hit(cls.icons[key]));
        return id ? 'class:' + id : null;
    }
    const finished = state.practice?.finishedAt ?? state.school?.finishedAt;
    if (finished != null) {
        if (Date.now() - finished < GameConfig.UI.TRAINING_RESULT_MS) return null;
        const role = otherSchool(state);
        if (role && hit(layout.practiceEnd.continueBtn)) return 'schoolRole:' + role;
        if (role && hit(layout.practiceEnd.retryBtn)) return 'exitTrial';
        if (hit(layout.practiceEnd.continueBtn)) return state.school ? 'exitTrial' : 'finishPractice';
        if (hit(layout.practiceEnd.retryBtn)) return state.school ? 'trial' : 'again';
        return null;
    }
    if (['riddle_win', 'riddle_lost', 'game_over', 'victory'].includes(phase)) {
        const end = layout.endGame;
        if (state.riddle && hit(end.recoverBtn)) {
            const { alternate, hint, paired } = riddleResultButtons(state, end);
            if (hit(alternate)) return paired ? 'readings' : 'riddle:' + state.riddle.id;
            return hit(hint) ? 'hint' : null;
        }
        if (phase === 'victory' && state.caseId) {
            const { letter, picks } = caseResultButtons(end);
            if (hit(letter)) return 'letter:' + state.caseId;
            if (hit(picks)) return 'picks';
        } else if (phase === 'victory' && !homeIssue(state) && hit(end.recoverBtn)) return 'archive';
        const last = phase === 'riddle_win' && state.riddle.id === RIDDLE_COUNT && !letterCase(state.riddle.id);
        if (last && hit({ ...end.retryBtn, w: end.menuBtn.x + end.menuBtn.w - end.retryBtn.x })) return 'shelf';
        if (hit(end.retryBtn)) return resultTarget(state, true);
        if (hit(end.menuBtn)) return resultTarget(state, false);
        if (isMainDefeat(state)) return null;
        if (state.canRecoverAtShrine && hit(end.recoverBtn)) return 'recover';
        if (state.canRevive && hit(reviveButton(state))) return 'revive';
        return null;
    }
    if (phase === 'between_levels') {
        const shrine = layout.betweenLevels;
        if (canRest(state) && hit(shrine.later)) return 'rest';
        if (hit(shrine.enemy)) return 'shrineEnemy';
        if (hit(shrine.confirm)) return shrineAvailable(state, ui.shrineChoice) ? 'shrineConfirm' : null;
        const option = Object.keys(shrine.upgradeOptions).find(key => hit(shrine.upgradeOptions[key]));
        const choice = option ? 'upg_' + option : hit(shrine.heal) ? 'heal' : null;
        return shrineAvailable(state, choice) ? 'shrine:' + choice : null;
    }
    if (button(layout.topButtons.mute)) return 'mute';
    if (button(layout.topButtons.help)) return 'help';
    if (button(layout.topButtons.menu)) return state.school ? 'exitTrial' : state.practice ? 'exitPractice' : 'leave';
    if (state.school && button(layout.exitPractice)) return 'schoolGuide';
    if (ui.chapterBannerUntil && ui.chapterBannerBounds?.until === ui.chapterBannerUntil
        && hit(ui.chapterBannerBounds)) return 'foldChapter';
    if (state.enteringStairs) return null;
    if (state.travelling) return button(layout.primaryButton) ? 'stopTravel' : null;
    if (!['energy', 'adventurer'].includes(phase)) return null;
    if (player.isMoving) {
        const { gx, gy } = tileAt(x, y);
        return arrivalTarget(state, gx, gy) ? 'tile:' + gx + ',' + gy : null;
    }
    if (state.school) {
        if (button(layout.autoAssignBtn)) return 'trial';
    } else if (state.riddle) {
        if (button(layout.skillButton)) return ui.riddleGuide ? 'stopGuide' : 'hint';
        if (button(layout.autoAssignBtn)) return 'riddle:' + state.riddle.id;
    } else if (state.revisit) {
        if (button(layout.skillButton) || hit(layout.header)) return 'chapter';
    } else if (!state.practice && hit(layout.header)) return state.debug ? 'debug' : 'chapter';
    if (!state.practice && button(layout.skillButton)) return 'skill';
    // 门派试招左侧仍是「看指引」，借用右侧空位。不让置灰按钮接收触摸。
    if (state.turnSystem?.canReturnToOrigin && button(state.school ? layout.rerollBtn : layout.returnBtn)) return 'return';
    if (state.canTravel && button(layout.primaryButton)) return 'travel';
    if (state.canTravel ? hit(layout.rerollBtn) : button(layout.primaryButton)) {
        return phase === 'adventurer' || (state.turnSystem && !state.turnSystem.allocationIssue) ? 'end' : null;
    }
    if (phase === 'energy') {
        if (button(layout.autoAssignBtn) && autoAssignVisible(state)) return 'auto';
        if (state.canRetryBarrier && hit(layout.rerollBtn)) return 'retryBarrier';
        if (state.canReroll && hit(layout.rerollBtn)) return 'reroll';
        for (const die of state.energyDice) {
            if (hit(layout.dice[die.id])) return (die.assignedTo ? 'recall:' : 'drag:') + die.id;
        }
        const key = hitSlot(layout, x, y);
        if (key) {
            const occupant = state.energyDice.find(die => die.assignedTo === key);
            return !ui.selectedDiceId && occupant ? 'drag:' + occupant.id : 'slot:' + key;
        }
    }
    const { gx, gy } = tileAt(x, y);
    if (gx >= 0 && gx < state.grid.cols && gy >= 0 && gy < state.grid.rows && !isFadingAt(state, gx, gy)) {
        return 'tile:' + gx + ',' + gy;
    }
    return null;
}
