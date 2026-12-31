// 仅限回环地址的临时试玩局。所有演示共用正式的择派、战斗、结案与七局入口。
import { openSchoolBook, turnSchoolPage } from '../SchoolBook.js';
import { schoolPairs, volumeFor } from '../levels/SchoolPairs.js';
import { loadSchoolProgress } from '../SchoolProgress.js';
import { CLASS_SPRITE_MAP } from '../AssetManifests.js';
import { tales } from '../levels/Tales.js';
import { duels } from '../levels/Duels.js';
import { CASE_COUNT, riddleLocation } from '../CaseBook.js';
import { captureFloor, captureShrine } from '../FloorCheckpoint.js';
import { evidenceFloors } from '../levels/RevisitDice.js';
import { alternateFate, casePicks } from '../levels/CasePicks.js';
import { openAlbumPage } from '../ChapterAlbum.js';
import { chapters } from '../levels/Chapters.js';

export function localPlaytest(hostname, query) {
    return ['127.0.0.1', 'localhost'].includes(hostname) && query.get('debug') === '1';
}

const scenes = {
    ending: { id: 1, floor: 12, dice: [6, 3, 2] },
    detour: { id: 48, floor: 8, at: { x: 1, y: 2 }, enemy: { x: 2, y: 4 }, dice: [6, 3, 2] },
    clue: { id: 2, floor: 5, at: { x: 2, y: 4 }, enemy: { x: 2, y: 2 }, target: 1, dice: [5, 4, 5] }
};

function place(piece, { x, y }) {
    Object.assign(piece, { x, y, visualX: x, visualY: y });
}

function caseScene(game, { id, floor, at, enemy, target = 0, dice }) {
    const { gameState: state, turnSystem } = game;
    game.journeys.open();
    game.journeys.showCase(id);
    state.resetForNewRun();
    Object.assign(state.player, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: floor === 5 ? 3 : 4,
        baseDefense: floor === 5 ? 2 : 3, baseRange: 3
    });
    state.book.cases[id] = { read: Math.floor((floor - 1) / 4) };
    game.enterFloor(captureFloor(state, floor));
    place(state.player, at || state.exit);
    const last = state.monsters[target];
    if (enemy) place(last, enemy);
    else last.hp = 1;
    for (const monster of state.monsters) {
        if (monster !== last) monster.hp = 0;
    }
    state.stats.monstersSlain = state.monsters.length - 1;
    state.stats.diceRolled = 0;
    turnSystem.rollEnergyDice(false, dice);
    turnSystem.recomputeAllocations();
    turnSystem.updateMonsterIntents();
}

// 同一只山魈，两种困局。第 3 层可换一剑再退，第 7 层残血时即使三枚满骰也不够往返。
function hillScene(game, retreat) {
    const { gameState: state, turnSystem } = game;
    state.resetForNewRun();
    Object.assign(state.player, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: 2, baseDefense: 1, baseRange: 2, hp: retreat ? 5 : 4
    });
    game.enterFloor(captureFloor(state, retreat ? 3 : 7));
    place(state.player, { x: retreat ? 5 : 1, y: 4 });
    state.player.hp = retreat ? 5 : 1;
    place(state.monsters[0], { x: 3, y: 2 });
    state.monsters[0].hp = 2;
    if (retreat) state.debugOpening = { level: 3, rolls: { 17: [1, 1, 1] } };
    else state.monsters[1].hp = 0;
    state.turn.waitRounds = retreat ? 1 : 2;
    state.stats.turnsTaken = retreat ? 17 : 21;
    state.stats.monstersSlain = retreat ? 0 : 1;
    state.ui.chapterBannerUntil = 0;
    turnSystem.rollEnergyDice(false, retreat ? [6, 2, 5] : [6, 6, 6]);
    turnSystem.recomputeAllocations();
    turnSystem.updateMonsterIntents();
}

// 第二层中段，保留真实的敌方数值和结算。左右各一剑后有余力走两格，也可直接结束看战败演出。
function battleScene(game, shadow = false) {
    const { gameState: state, turnSystem } = game;
    state.resetForNewRun();
    Object.assign(state.player, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: 2, baseDefense: 1, baseRange: 2, hp: 3
    });
    game.enterFloor({ ...captureFloor(state, 2), upgraded: 'baseAttack' });
    state.player.hp = 1;
    if (shadow) {
        // 枯骨林墙角。飞头原地看不见主角，向右一步才能攻击。
        place(state.player, { x: 2, y: 2 });
        place(state.monsters[0], { x: 0, y: 1 });
        state.monsters[0].hp = 1;
        state.monsters[1].hp = 0;
        state.stats.monstersSlain = 1;
    } else {
        place(state.player, { x: 2, y: 5 });
        place(state.monsters[0], { x: 0, y: 5 });
        place(state.monsters[1], { x: 4, y: 5 });
    }
    state.ui.chapterBannerUntil = 0;
    state.stats.diceRolled = 0;
    turnSystem.rollEnergyDice(false, shadow ? [1, 1, 4] : [6, 5, 1]);
    ['footwork', 'subjugation', 'goldenBell'].forEach((slot, i) => { state.energyDice[i].assignedTo = slot; });
    turnSystem.recomputeAllocations();
    turnSystem.updateMonsterIntents();
    game.saveBattleProgress();
}

function questionScene(game, id, target) {
    const state = game.gameState;
    game.journeys.open();
    game.journeys.showCase(id);
    state.resetForNewRun();
    state.levelIndex = target - 1;
    state.book.cases[id] = { read: Math.floor(state.levelIndex / 4) };
    Object.assign(state.player, {
        class: 'swordMaster', baseSpeed: 1, baseRange: target === 5 ? 2 : 3,
        baseDefense: target === 5 ? 2 : 3, baseAttack: target === 5 ? 2 : 4
    });
    game.enterFloor(captureShrine(state));
    if (state.isBoss) game.journeys.finishStage(false);
}

export function openPlaytest(game, query) {
    const state = game.gameState;
    if (!state.debug || game.isWeChatGame || state.phase !== 'title') return;
    if (query.get('shadow') === '1') return battleScene(game, true);
    if (query.get('battle') === '1') return battleScene(game);
    if (query.get('practice') === '1') return game.startPractice();
    const page = Number(query.get('album'));
    const readings = Number(query.get('readings'));
    const riddle = Number(query.get('riddle'));
    const closedCase = Number(query.get('revisit'));
    const shrine = Number(query.get('shrine'));
    const question = Number(query.get('question'));
    const seven = Number(query.get('seven'));
    const duel = Number(query.get('duel'));
    const tale = Number(query.get('tale'));
    const floor = Number(query.get('floor') || evidenceFloors[0]);
    const trial = Object.keys(CLASS_SPRITE_MAP).indexOf(query.get('trial'));
    const scene = Object.keys(scenes).find(key => query.get(key) === '1');
    if (query.has('reader')) {
        const all = query.get('reader') === 'all';
        const page = all ? schoolPairs.length : Number(query.get('reader'));
        const pair = schoolPairs.find(p => p.id === page);
        if (!pair) return;
        const { solved } = loadSchoolProgress(state);
        const pages = all ? schoolPairs : query.get('solved') === '1' ? volumeFor(page).pairs : [pair];
        for (const p of pages) solved[p.id] = Object.keys(p.routes);
        openSchoolBook(game, page);
        turnSchoolPage(game);
    } else if (query.has('pair')) {
        const id = Number(query.get('pair'));
        openSchoolBook(game, id);
        if (trial >= 0 && state.ui.dialog?.classes?.includes(query.get('trial'))) game.startSchool(query.get('trial'));
    } else if (trial >= 0) {
        game.openMenu('class_selection');
        state.ui.classSelectionIndex = trial;
        game.startSchool();
    } else if (Number.isInteger(tale) && tales[tale - 1]) {
        game.journeys.open();
        const solved = query.get('solved');
        if (solved === '1' || solved === 'all') {
            state.book.bestHp = {};
            for (const story of solved === 'all' ? tales : [tales[tale - 1]]) {
                for (const stage of story.stages) {
                    state.book.solved[stage.id] = 0;
                    state.book.bestHp[stage.id] = stage.target;
                }
            }
        }
        game.journeys.handle('tales', tale - 1);
    } else if (Number.isInteger(duel) && duels[duel - 1]) {
        game.journeys.open();
        if (query.get('solved') === '1') {
            for (const id of duels[duel - 1].ids) state.book.solved[id] = 0;
        }
        game.journeys.handle('study', duel - 1);
    } else if (Number.isInteger(seven) && seven >= 1 && seven <= CASE_COUNT) {
        game.journeys.open();
        for (const id of casePicks(seven)) state.book.solved[id] = 0;
        game.journeys.showCase(seven);
        game.journeys.showPicks();
    } else if (Number.isInteger(question) && question >= 1 && question <= CASE_COUNT && evidenceFloors.includes(floor)) {
        questionScene(game, question, floor);
    } else if (scene) {
        caseScene(game, scenes[scene]);
    } else if (query.get('retreat') === '1' || query.get('barrier') === '1') {
        hillScene(game, query.get('retreat') === '1');
    } else if (Number.isInteger(page) && page >= 1 && page <= chapters.length) {
        state.previewChapters = true;
        openAlbumPage(game, page);
    } else if (Number.isInteger(readings) && alternateFate(readings)) {
        game.journeys.open();
        const { book, archive } = state;
        Object.assign(archive, riddleLocation(readings));
        book.solved[readings] = 0;
        book.readings = { [readings]: 3 };
        game.journeys.shelf();
        game.journeys.handle('readings', readings);
    } else if (Number.isInteger(riddle) && riddle > 0) {
        game.journeys.open();
        game.journeys.playRiddle(riddle);
    } else if (Number.isInteger(closedCase) && closedCase > 0) {
        game.journeys.open();
        game.journeys.showCase(closedCase);
        if (state.caseId) {
            state.book.cases[closedCase] = { read: 3, best: 1, classes: ['swordMaster'] };
            game.journeys.handle('clues');
        }
    } else if (shrine) game.debugShrine(shrine, query.get('talisman') === '1');
}
