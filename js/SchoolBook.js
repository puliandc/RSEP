import { schoolPairs, schoolVolumes, volumeFor } from './levels/SchoolPairs.js';
import { newSchoolTrial } from './SchoolTrials.js';
import { loadSchoolProgress, retrySchoolProgress } from './SchoolProgress.js';
import { ClassData } from './ClassSystem.js';

export const schoolLayout = {
    close: { x: 44, y: 40, w: 148, h: 88 },
    index: { x: 551, y: 40, w: 155, h: 88 },
    pages: schoolPairs.map((pair, i) => ({
        x: 44 + (i % 3) * 224, y: 194 + Math.floor(i % 12 / 3) * 111 + Math.floor(i / 12) * 520, w: 214, h: 100
    })),
    jump: { x: 44, y: 1160, w: 662, h: 100 },
    spread: { x: 44, y: 142, w: 662, h: 486 },
    roles: [650, 856].map(y => ({ x: 44, y, w: 662, h: 188 })),
    previous: { x: 44, y: 1156, w: 172, h: 100 },
    next: { x: 534, y: 1156, w: 172, h: 100 },
    retry: { x: 228, y: 1156, w: 294, h: 100 },
    picture: { x: 44, y: 153, w: 662, h: 662 },
    read: { x: 82, y: 1139, w: 586, h: 112 }
};

function unfinished(solved, after = 0) {
    for (let i = 0; i < schoolPairs.length; i++) {
        const pair = schoolPairs[(after + i) % schoolPairs.length];
        if ((solved[pair.id]?.length || 0) < 2) return pair.id;
    }
    return null;
}

export function solvedCount(volume, solved) {
    return volume.pairs.reduce((sum, pair) => sum + (solved[pair.id]?.length || 0), 0);
}

export function openSchoolBook(game, page) {
    const state = game.gameState;
    const { ui } = state;
    if (state.phase !== 'title' || state.archive || state.caseId || state.school || ui.showHelpModal
        || (ui.dialog && ui.dialog.kind !== 'schoolBook')) return;
    const { solved } = loadSchoolProgress(state);
    const id = page ?? ui.lastPair ?? unfinished(solved) ?? 1;
    const pair = schoolPairs.find(p => p.id === id);
    if (!pair) return;
    const classes = Object.keys(pair.routes);
    const { level } = newSchoolTrial(classes[0], id);
    const missing = unfinished(solved, id);
    const volume = volumeFor(id);
    const cleared = solvedCount(volume, solved);
    ui.dialog = {
        kind: 'schoolBook', page: id, total: schoolPairs.length,
        pair, level, classes, missing, solved, opened: Date.now(),
        volume, cleared, complete: cleared === volume.pairs.length * 2
    };
    ui.lastPair = id;
    ui.isSliding = false;
    game.syncPause();
    game.audioManager?.play('scroll_open');
}

export function openSchoolIndex(game) {
    const { ui } = game.gameState;
    const dialog = ui.dialog;
    if (dialog?.kind !== 'schoolBook' || dialog.reader || dialog.directory) return;
    ui.dialog = { ...dialog, directory: true, focus: dialog.page };
    ui.isSliding = false;
    game.audioManager?.play('scroll_open');
}

export function schoolPortraits(dialog) {
    if (dialog?.kind !== 'schoolBook') return null;
    if (dialog.directory) return [];
    if (!dialog.reader) return dialog.classes;
    return [(dialog.volume || volumeFor(dialog.page)).portrait];
}

export function releaseSchoolImages(images, portraits) {
    for (const { portrait } of schoolVolumes) {
        if (!portraits?.includes(portrait)) images.delete('portrait_' + portrait);
    }
}

export function readerAction({ reader, complete, volume }) {
    if (reader === 1) return '掀开画角';
    if (reader === 2 && complete) return '读' + volume.signature;
    return '回到题册';
}

export function turnSchoolPage(game) {
    const dialog = game.gameState.ui.dialog;
    if (dialog?.kind !== 'schoolBook' || dialog.directory || dialog.solved[dialog.page]?.length !== 2) return;
    const reader = (dialog.reader || 0) + 1;
    if (reader > 3 || (reader === 3 && !dialog.complete)) return openSchoolBook(game, dialog.page);
    game.gameState.ui.dialog = { ...dialog, reader, opened: Date.now() };
    game.gameState.ui.isSliding = false;
    game.audioManager?.play(reader === 2 ? dialog.volume.sound : 'scroll_open');
    if (reader === 1 && dialog.volume.sound === 'boat_letter') game.audioManager?.prepareBoatCue?.();
}

export function schoolTarget(state, hit) {
    const { page, total, missing, classes, directory } = state.ui.dialog;
    const { close, roles, previous, next, retry, spread } = schoolLayout;
    if (state.ui.dialog.reader) {
        if (hit(close)) return 'schoolBook:' + page;
        return hit(schoolLayout.picture) || hit(schoolLayout.read) ? 'schoolRead' : null;
    }
    if (directory) {
        if (hit(close)) return 'schoolBook:' + page;
        if (hit(schoolLayout.jump)) return 'schoolBook:' + (missing || page);
        const i = schoolLayout.pages.findIndex(hit);
        return i < 0 ? null : 'schoolBook:' + schoolPairs[i].id;
    }
    if (hit(close)) return 'cancel';
    if (hit(schoolLayout.index)) return 'schoolIndex';
    if (hit(previous) && page > 1) return 'schoolBook:' + (page - 1);
    if (hit(next) && page < total) return 'schoolBook:' + (page + 1);
    if (hit(retry)) {
        if (state.schoolReadError || state.schoolSaveError) return 'schoolRetry';
        if (state.ui.dialog.solved[page]?.length === 2) return 'schoolRead';
    }
    const index = roles.findIndex(hit);
    if (index >= 0) return 'schoolRole:' + classes[index];
    return hit(spread) ? 'slide:schoolBook' : null;
}

export function schoolKeys(state) {
    const { page, classes, total, missing } = state.ui.dialog;
    if (state.ui.dialog.reader) return [['Enter', readerAction(state.ui.dialog)], ['Escape', '回题册']];
    if (state.ui.dialog.directory) {
        const keys = [['← ↑ ↓ →', '选局'], ['Enter', '翻到此局']];
        if (missing) keys.push(['n', '找未破']);
        return [...keys, ['Escape', '回本局']];
    }
    const rows = [['1', ClassData[classes[0]].name], ['2', ClassData[classes[1]].name]];
    if (page > 1) rows.push(['ArrowLeft', '上一局']);
    if (page < total) rows.push(['ArrowRight', '下一局']);
    if (missing && missing !== page) rows.push(['n', '找未破']);
    if (state.schoolReadError || state.schoolSaveError) rows.push(['r', '重试记录']);
    else if (state.ui.dialog.solved[page]?.length === 2) rows.push(['Enter', '画角有声']);
    return [...rows, ['d', '选局'], ['Escape', '回卷首']];
}

export function retrySchoolBook(game) {
    const { gameState: state } = game;
    if (state.ui.dialog?.kind !== 'schoolBook') return;
    retrySchoolProgress(state);
    openSchoolBook(game, state.ui.dialog.page);
}

export function schoolKey(game, key) {
    const { ui: { dialog } } = game.gameState;
    const { page, total, missing, classes } = dialog;
    if (dialog.reader) {
        if (key === 'Escape' || key === 'p') openSchoolBook(game, page);
        else if (key === 'Enter') turnSchoolPage(game);
        return;
    }
    if (dialog.directory) {
        const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[key];
        if (key === 'Escape' || key === 'p' || key === 'd') openSchoolBook(game, page);
        else if (key === 'Enter') openSchoolBook(game, dialog.focus);
        else if (key === 'n' && missing) openSchoolBook(game, missing);
        else if (key === 'Home' || key === 'End') dialog.focus = key === 'End' ? total : 1;
        else if (Number.isInteger(step)) dialog.focus = Math.max(1, Math.min(total, dialog.focus + step));
        return;
    }
    if (key === 'Escape' || key === 'p') game.closeDialog();
    else if (key === 'd') openSchoolIndex(game);
    else if (key === 'Enter' && !game.gameState.schoolReadError && !game.gameState.schoolSaveError) turnSchoolPage(game);
    else if (key === 'ArrowRight' || key === 'ArrowLeft') openSchoolBook(game, page + (key === 'ArrowRight' ? 1 : -1));
    else if (key === 'End' || key === 'Home') openSchoolBook(game, key === 'End' ? total : 1);
    else if (key === 'n' && missing && missing !== page) openSchoolBook(game, missing);
    else if (key === 'r') retrySchoolBook(game);
    else if (key === '1' || key === '2') game.startSchool(classes[Number(key) - 1]);
}

// 只在已经取胜后给出换派入口，通关同一局的两派后回题册对读。
export function otherSchool(state) {
    const id = state.school?.pairId;
    if (!id || state.phase !== 'school_win') return null;
    const pair = schoolPairs.find(p => p.id === id);
    const solved = state.schoolProgress?.solved[id];
    return Object.keys(pair.routes).find(key => key !== state.school.classId && !solved?.includes(key)) || null;
}
