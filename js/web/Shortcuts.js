import { schoolKeys, otherSchool } from '../SchoolBook.js';
import { studyResult } from '../StudyBook.js';
import { pendingExtra } from '../ArchiveLayout.js';
import { albumEntry } from '../ChapterAlbum.js';
import { practiceHint } from '../Practice.js';
import { GameConfig, slotHotKey } from '../GameConfig.js';
import { ClassData } from '../ClassSystem.js';

const turnPage = [['ArrowLeft', '上一页'], ['ArrowRight', '下一页']];
const basics = [['h', '玩法与设置'], ['m', '声音开关']];
const back = ['Escape', '返回'];
const printed = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', ' ': 'Space' };

function dialogKeys(dialog, riddle) {
    if (dialog.pending) return [];
    if (dialog.kind === 'album') {
        const pages = turnPage.filter((_, i) => i ? dialog.page < dialog.total : dialog.page > 1);
        return [...pages, ['Escape', '合卷']];
    }
    if (dialog.kind === 'readings') {
        if (dialog.directory) return [['ArrowLeft', '上一地'], ['ArrowRight', '下一地'], ['Escape', '回书页']];
        const missing = dialog.entry.missing;
        const rows = [['g', '按地域查找'], ...turnPage];
        if (missing && missing !== dialog.entry.id) rows.push(['n', '找缺页']);
        return [...rows, back];
    }
    if (dialog.kind === 'riddleHint') {
        const rows = [['g', '跟着走']];
        if (dialog.page) rows.push(['ArrowLeft', '上一步']);
        if (dialog.page < riddle.rolls.length) rows.push(['ArrowRight', dialog.page ? '下一步' : '看解法']);
        return [...rows, ['Escape', '收起']];
    }
    return [back]; // 侧栏不提供领取、放弃本局或替换存档等确认操作。
}

function practiceKeys(state) {
    const { target, action } = practiceHint(state);
    const rows = [];
    if (target?.startsWith('drag:')) {
        const die = state.energyDice.find(d => 'drag:' + d.id === target);
        if (die) rows.push([die.id.slice(1), `选择 ${die.value} 点骰`]);
    }
    if (target?.startsWith('slot:') && state.ui.selectedDiceId && state.stats.turnsTaken === 1) {
        rows.push([slotHotKey(target.slice(5)), action]);
    }
    if (target === 'end') rows.push([' ', GameConfig.TEXT.END_TURN]);
    if (target === 'choice') rows.push(['ArrowUp', '向上走一格'], ['ArrowRight', '向右走一格']);
    if (target?.startsWith('tile:')) {
        const attack = state.monsters.some(m => m.hp > 0 && target === `tile:${m.x},${m.y}`);
        rows.push(attack ? ['Enter', '向金框出剑'] : ['ArrowUp', '向上走一格']);
    }
    if (state.phase === 'energy' && state.stats.turnsTaken > 1 && !target?.startsWith('tile:')) rows.push(['a', '试配一次']);
    if (state.turnSystem.canReturnToOrigin) rows.push(['z', GameConfig.TEXT.RETURN]);
    return [...rows, ['Escape', '退出练习']];
}

function battleKeys(state) {
    if (state.enteringStairs) return [];
    if (state.travelling) return [[' ', '停止赶路']];
    if (state.player.isMoving) return [];
    if (state.practice) return practiceKeys(state);
    const rows = [];
    if (state.turnSystem.canReturnToOrigin) rows.push(['z', GameConfig.TEXT.RETURN]);
    if (state.canTravel) return [...rows, [' ', state.onStairs ? '进入下一层' : '前往阶梯']];
    if (state.school) rows.push(['g', state.school.guide ? '自己试' : '看指引'], ['t', '重来'],
        ['Escape', state.school.pairId ? '回到题册' : '退出试招']);
    else if (state.riddle) rows.push(['f', state.ui.riddleGuide ? '停止指引' : '破局提示']);
    else if (state.phase === 'energy') rows.push(['a', state.turnSystem.diceComparison?.alternate ? '切换方案' : '一键试配']);
    if (state.canRetryBarrier) rows.push(['t', '看广告重开本关']);
    if (state.turnSystem.classSystem.isSkillAvailable()) {
        const skill = ClassData[state.player.class].skills[0].name;
        rows.push(['f', state.swordMasterArmed ? '取消蓄势' : state.dice.range ? '撤回符骰' : skill]);
    }
    if (state.phase === 'adventurer' || !state.turnSystem.allocationIssue) rows.push([' ', GameConfig.TEXT.END_TURN]);
    return rows;
}

export function shortcutRows(state) {
    const { ui, archive, phase } = state;
    if (ui.dialog?.kind === 'schoolBook') return schoolKeys(state);
    if (ui.dialog) return dialogKeys(ui.dialog, state.riddle);
    if (state.school?.pairId && state.school.finishedAt != null) {
        const role = otherSchool(state);
        const rows = role ? [['Enter', '换' + ClassData[role].name], ['Escape', '回到题册']] : [['Enter', '回到题册']];
        return [...rows, ['t', '再试一回']];
    }
    if (state.school?.finishedAt != null) return [['Enter', '回到择派'], ['t', '再试一回']];
    if (ui.showHelpModal) return [...turnPage, ['Escape', '合上秘典']];
    if (state.revisit?.wonAt != null || state.practice?.finishedAt != null) return [];
    let rows = [];
    if (phase === 'title') {
        if (ui.layout?.titleScreen?.retry) rows.push(['r', '重试读取']);
        else if (state.checkpoint) rows.push(['Enter', '续上回进度']);
        rows.push(['t', '三回合练习'], ['n', '选门派'], ['b', '画外异闻'], ['p', '同局异解']);
    } else if (phase === 'class_selection') {
        rows = [['ArrowLeft', '上个门派'], ['ArrowRight', '下个门派']];
        if (ui.layout?.classSelection?.trialBtn) rows.push(['t', '试一招']);
        rows.push(['Enter', '选定门派'], back);
    } else if (phase === 'energy' || phase === 'adventurer') {
        rows = battleKeys(state);
    } else if (phase === 'archive') {
        if (archive.study) {
            const { directory, finale, tale } = archive.study;
            rows = directory ? [back] : finale ? [['Enter', '目录'], back]
                : [...turnPage, ['d', tale ? '故人目录' : '对照目录'], ['Enter', '继续'], back];
        }
        else if (archive.overview) rows = [['Enter', '进入此地'], back];
        else {
            rows = [['g', '地域总览'], ['Tab', '切换题册'], ['d', '对照局']];
            rows.push(['k', '故人篇']);
            if (archive.mode === 'trials') rows.push(['y', '双途录']);
            rows.push(back);
        }
    } else if (archive?.study && (phase === 'riddle_win' || phase === 'riddle_lost')) {
        const { primary, secondary } = studyResult(state);
        rows = [['Enter', primary[0]], ['Escape', secondary[0]], ['f', '看解法']];
    } else if (phase === 'between_levels') {
        rows = ui.shrineChoice ? [['Escape', '取消所选']] : [];
    } else if (phase === 'victory' && state.caseId) {
        rows = [['p', '本案七局'], ['l', '读守灯委托']];
    } else if (phase === 'story' && !archive.after) {
        rows = [back];
        if (archive.picks && pendingExtra(state)) rows.unshift(['x', '另有一局']);
        if (!archive.picks && !archive.clues && !archive.letter) rows.unshift(['p', '精选七局'], ['l', '读守灯委托']);
    }
    if (albumEntry(state)) rows.push(['j', '补画人图录']);
    return [...rows, ...basics];
}

export function mountShortcuts(game, grid) {
    let shown = [];
    const stage = grid.closest('.app-sanctum');
    // 让聚焦在网页按钮上的 Enter 和空格只触发该按钮，Tab 仍能在按钮间跳转。
    grid.addEventListener('keydown', event => {
        if (['Enter', ' ', 'Tab'].includes(event.key)) event.stopPropagation();
    });
    return function refresh() {
        stage?.toggleAttribute('data-practice', !!game.gameState.practice);
        const rows = shortcutRows(game.gameState);
        if (rows.length === shown.length && rows.every(([k, label], i) => k === shown[i][0] && label === shown[i][1])) return;
        shown = rows;
        grid.replaceChildren(...rows.map(([key, label]) => {
            const button = document.createElement('button');
            const badge = document.createElement('kbd');
            button.type = 'button';
            button.className = 'hotkey-btn';
            button.textContent = label;
            badge.className = 'kbd';
            badge.textContent = printed[key] || (key.length === 1 ? key.toUpperCase() : key);
            button.append(badge);
            button.addEventListener('click', event => {
                if (!shortcutRows(game.gameState).some(([k, text]) => k === key && text === label)) return;
                game.handleKeyDown({ key, fromHotkey: true, preventDefault() {} });
                if (event.detail > 0 || game.gameState.ui.dialog) button.blur();
            });
            return button;
        }));
    };
}
