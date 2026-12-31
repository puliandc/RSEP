// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureFloor } from '../../js/FloorCheckpoint.js';
import Main from '../../js/main.js';
import { CASE_COUNT, emptyBook } from '../../js/CaseBook.js';
import { resultTarget } from '../../js/Interaction.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { LevelData } from '../../js/levels/LevelData.js';

const bookKey = 'rsep:v1:rsep_case_book_v1';
const floorKey = 'rsep:v1:rsep_floor_v1';
const recordKey = 'rsep:v1:rsep_best_record_v1';
let values;
let ended;

// 保留 Main 的启动读档、事件、回合及视频逻辑。省略绘制、输入和资源加载。
class StorageGame extends Main {
    loop() {}
    loadUiImage() {}
    loadSprites() {}
    loadTiles() {}
}

function boot() {
    const game = new StorageGame({ rewardedVideoAdUnitId: 'mock' });
    game.journeys.images.open = () => {};
    return game;
}

beforeEach(() => {
    values = new Map([['unrelated', 'untouched']]);
    ended = true;
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: key => values.get(key),
        setStorageSync: vi.fn((key, value) => values.set(key, value)),
        removeStorageSync: key => values.delete(key),
        createRewardedVideoAd: vi.fn(() => {
            let close;
            return {
                onClose(fn) { close = fn; },
                onError() {}, load() {},
                show() { close({ isEnded: ended }); }
            };
        })
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function stored() {
    return JSON.parse(values.get(bookKey));
}

function startCase(game, id, classId = 'swordMaster') {
    if (!game.gameState.archive) game.journeys.open();
    game.journeys.showCase(id);
    game.journeys.proceed();
    if (game.gameState.phase === 'class_selection') game.verifyAndSelectClass(classId);
    expect(game.gameState.phase).toBe('rolling');
    return game.gameState;
}

function finishRoll(game) {
    game.gameState.rollEndTime = 0;
    game.turnSystem.update();
    expect(game.gameState.phase).toBe('energy');
}

// 从“清场并到达阶梯”这一存档边界开始，过层、揭页、入古祠和重开均走生产代码。
function reachExit(game) {
    const state = game.gameState;
    finishRoll(game);
    for (const monster of state.monsters) monster.hp = 0;
    Object.assign(state.player, state.exit);
    expect(game._checkExitTileArrival()).toBe(true);
}

function defeat(game) {
    const state = game.gameState;
    state.phase = 'monster_move';
    state.player.hp = 1;
    state.turn.goldenBellTotal = 1;
    Object.assign(state.monsters[0], { x: state.player.x === 0 ? 1 : state.player.x - 1, y: state.player.y });
    game.turnSystem.executeMonsterAttack();
    expect(state.phase).toBe('game_over');
}

async function reward(game, kind) {
    game.showDialog(kind);
    await game.watchRewardVideo(game.gameState.ui.dialog);
    expect(game.gameState.ui.dialog).toBeNull();
}

describe('微信本机的主卷和案册', () => {
    it('两个案卷分别冷启，合卷后恢复主卷检查点与战绩，异闻战败不改主卷', () => {
        const original = boot();
        original.verifyAndSelectClass('geomancer');
        reachExit(original);
        original.applyBetweenLevelChoice('upg_defense');
        const home = values.get(floorKey);
        const record = values.get(recordKey);
        const game = boot();
        const state = startCase(game, 2, 'maoshanDaoist');
        state.player.hp = 4;
        reachExit(game);
        game.applyBetweenLevelChoice('upg_attack');
        const saved = stored().cases[2].floor;
        game.journeys.shelf();
        startCase(game, 13, 'xingtianWarrior');
        defeat(game);
        expect(stored().cases[2].floor).toEqual(saved);
        expect(stored().cases[13].floor).toMatchObject({ classId: 'xingtianWarrior', levelIndex: 1 });

        const resumed = boot();
        const cold = startCase(resumed, 2);
        expect(cold.checkpoint).toEqual(saved);
        expect(cold.player).toMatchObject({ class: 'maoshanDaoist', hp: 4, baseAttack: 2 });
        expect(cold.sigils).toEqual(getCaseBoard(2, 2).sigils);
        resumed.journeys.shelf();
        resumed.journeys.close();
        expect(cold).toMatchObject({ phase: 'title', caseId: null, archive: null, sigils: null });
        expect(cold.checkpoint).toEqual(JSON.parse(home));
        resumed.enterFloor(cold.checkpoint);
        expect(cold.player).toMatchObject({ class: 'geomancer', baseDefense: 2, baseAttack: 1 });
        expect(cold.levelName).toBe(LevelData[1].name);
        expect(values.get(floorKey)).toBe(home);
        expect(values.get(recordKey)).toBe(record);
        expect(values.get('unrelated')).toBe('untouched');
    });

    it.each(['其他案', '残局'])('从%s转回旧案续玩，未过层也按最近游玩的案卷打开目录', previous => {
        const game = boot();
        startCase(game, 1);
        game.journeys.shelf();
        if (previous === '残局') game.journeys.playRiddle(65);
        else startCase(game, CASE_COUNT);
        game.journeys.shelf();
        game.journeys.browse('collection', 'cases');
        startCase(game, 1);
        const resumed = boot();
        resumed.journeys.open();
        expect(resumed.gameState.archive).toMatchObject({ region: 0, mode: 'cases' });
        expect(resumed.gameState.book.lastCase).toBe(1);
        wx.setStorageSync.mockClear();
        startCase(resumed, 1);
        defeat(resumed);
        resumed.restartCurrentClass();
        expect(wx.setStorageSync).not.toHaveBeenCalled();
    });

    it('另择门派需确认，取消留在原案，确认后只替换该案的检查点', () => {
        const game = boot();
        startCase(game, 1, 'geomancer');
        game.journeys.shelf();
        const state = startCase(game, 3, 'maoshanDaoist');
        game.journeys.shelf();
        game.journeys.showCase(3);
        game.openMenu('class_selection');
        const before = stored();
        state.ui.classSelectionIndex = 0;
        game.selectClass();
        expect(state.ui.dialog.kind).toBe('replace');
        game.closeDialog();
        expect(stored()).toEqual(before);
        game.selectClass();
        game.confirmDialog();
        expect(stored().cases[1]).toEqual(before.cases[1]);
        expect(stored().cases[3].floor).toMatchObject({ classId: 'swordMaster', levelIndex: 1 });
        expect(values.has(floorKey)).toBe(false);
    });

    it('损坏单案只放弃该案无效检查点，保留有效揭页、其他案和残局进度', () => {
        const game = boot();
        startCase(game, 19);
        const book = stored();
        const valid = book.cases[19].floor;
        book.cases[20] = { read: 1, floor: { ...valid, hp: 0 } };
        book.cases[21] = { read: 99, floor: { ...valid, classId: 'constructor' } };
        book.cases[22] = { read: 0, floor: { ...valid, levelIndex: 9 } };
        book.solved = { 1: 0, 2: -1, 3: 'bad', 384: 7192, 385: 8888, 769: 9999 };
        book.lastCase = 49;
        values.set(bookKey, JSON.stringify(book));
        const cold = boot();
        cold.journeys.open();
        const restored = cold.gameState.book;
        expect(restored.cases[19].floor).toEqual(valid);
        expect(restored.cases[20]).toEqual({ read: 1 });
        expect(restored.cases[21]).toEqual({ read: 0 });
        expect(restored.cases[22].read).toBe(2);
        expect(restored.solved).toEqual({ 1: 0, 384: 7192, 385: 8888 });
        expect(restored.lastCase).toBe(1);
        cold.journeys.showCase(20);
        cold.journeys.proceed();
        expect(cold.gameState.phase).toBe('class_selection');
        expect(cold.gameState.checkpoint).toBeNull();
    });

    it.each(['{', 'null', '{"version":2}'])('案册不可用时安全打开空目录，仅读取不改原值 %s', raw => {
        const main = boot();
        main.verifyAndSelectClass('geomancer');
        const home = values.get(floorKey);
        values.set(bookKey, raw);
        const game = boot();
        game.journeys.open();
        expect(game.gameState.book).toEqual(emptyBook());
        game.journeys.close();
        expect(game.gameState.checkpoint).toEqual(JSON.parse(home));
        expect(values.get(bookKey)).toBe(raw);
    });

    it('写入失败时保留内存进度，重试恢复写入，不误写主卷', () => {
        const game = boot();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        wx.setStorageSync.mockImplementationOnce(() => { throw new Error('quota'); });
        const state = startCase(game, 8);
        expect(state).toMatchObject({ checkpointSaved: false, bookSaveError: true });
        expect(values.has(bookKey)).toBe(false);
        defeat(game);
        game.restartCurrentClass();
        expect(state).toMatchObject({ checkpointSaved: true, bookSaveError: false });
        expect(stored().cases[8].floor).toEqual(state.checkpoint);
        expect(values.has(floorKey)).toBe(false);
    });
});

describe('战中取证与守灯存档', () => {
    function fifthFloor(game) {
        const state = startCase(game, 1);
        for (let i = 1; i < 5; i++) {
            reachExit(game);
            if (i === 4) game.journeys.proceed();
            game.applyBetweenLevelChoice('upg_attack');
        }
        expect(state.evidence).toEqual({ x: 1, y: 2, index: 0, taken: false });
        return state;
    }

    function takePath(game, cleared = false) {
        finishRoll(game);
        const state = game.gameState;
        state.phase = 'adventurer';
        // 第五层从东侧经过远印。验证路径拾取，落脚格不是远印。
        Object.assign(state.player, { x: 2, y: 2 });
        if (cleared) state.monsters.forEach(m => { m.hp = 0; });
        state.turn.footworkRemaining = 4;
        expect(game.tryMoveTo(0, 2)).toBe(true);
        expect(state.evidence.taken).toBe(!cleared);
        state.animationManager.clear();
        state.player.isMoving = false;
    }

    it('仅战中经过可取证，暂离丢弃本层未归档旁证，清场后不能补取', () => {
        const game = boot();
        const state = fifthFloor(game);
        takePath(game);
        expect(stored().cases[1].evidence).toBeUndefined();
        game.journeys.shelf();
        expect(state.evidence).toBeNull();
        startCase(game, 1);
        expect(state.evidence.taken).toBe(false);
        takePath(game, true);
        Object.assign(state.player, state.exit);
        expect(game._checkExitTileArrival()).toBe(true);
        expect(state.phase).toBe('between_levels');
        expect(stored().cases[1].evidence).toBeUndefined();
    });

    it('安全离层才揭示一件旁证，冷启能再读，原有主卷不变', () => {
        const game = boot();
        game.verifyAndSelectClass('geomancer');
        const home = values.get(floorKey);
        const current = boot();
        const state = fifthFloor(current);
        takePath(current);
        state.monsters.forEach(m => { m.hp = 0; });
        Object.assign(state.player, state.exit);
        expect(current._checkExitTileArrival()).toBe(true);
        expect(state.phase).toBe('story');
        expect(state.archive).toMatchObject({ clues: true, found: 0, after: 'between_levels' });
        expect(stored().cases[1]).toMatchObject({ evidence: 1, read: 1 });
        const cold = boot();
        cold.journeys.open();
        cold.journeys.showCase(1);
        cold.journeys.proceed();
        expect(cold.gameState.phase).toBe('between_levels');
        expect(cold.gameState.evidence).toBeNull();
        current.journeys.proceed();
        expect(state.phase).toBe('between_levels');
        expect(current.applyBetweenLevelChoice('upg_defense')).toBe(true);
        expect(stored().cases[1].floor.levelIndex).toBe(6);
        expect(values.get(floorKey)).toBe(home);
    });

    it('末题重启回到第十二卷第四案，主卷和案卷进度原样保留', () => {
        const game = boot();
        startCase(game, 6);
        const before = stored().cases;
        game.journeys.shelf();
        game.journeys.playRiddle(768);
        const cold = boot();
        cold.journeys.open();
        expect(cold.gameState.archive).toMatchObject({ region: 11, mode: 'trials', group: 3 });
        expect(cold.gameState.book.cases).toEqual(before);
        expect(cold.journeys.keyTarget('8')).toBe('riddle:768');
    });

    it.each([['riddles', 0], ['trials', 1]])('七局破题后冷启仍打开 %s 题单，主动续回七局不写档', (mode, index) => {
        const original = boot();
        original.verifyAndSelectClass('geomancer');
        const home = values.get(floorKey);
        const game = boot();
        startCase(game, CASE_COUNT, 'maoshanDaoist');
        const floor = stored().cases[CASE_COUNT].floor;
        game.journeys.shelf();
        game.journeys.showCase(CASE_COUNT);
        game.journeys.handle('picks');
        const { ids } = game.gameState.archive.picks;
        game.journeys.playPick(ids[index]);
        // 从正式结算边界验证旧档 0 毫秒也算已破，实际战斗另由 riddle-playthrough 覆盖。
        game.journeys.riddleFinish(true);
        const saved = values.get(bookKey);
        expect(stored().solved[ids[index]]).toBe(0);
        const cold = boot();
        wx.setStorageSync.mockClear();
        cold.journeys.open();
        const state = cold.gameState;
        expect(state.phase).toBe('archive');
        expect(state.archive).toMatchObject({ region: 11, group: 3, mode, picks: null });
        const rect = state.ui.layout.archive.resumePicks;
        if (index) cold.handleKeyDown({ key: 'p', preventDefault() {} });
        else cold.onPointerDown(rect.x + rect.w / 2, rect.y + rect.h / 2);
        expect(state.phase).toBe('story');
        expect(state.archive.picks).toMatchObject({ caseId: CASE_COUNT, done: 1, next: ids[1 - index] });
        expect(state.checkpoint).toEqual(floor);
        cold.journeys.close();
        expect(state.checkpoint).toEqual(JSON.parse(home));
        expect(values.get(bookKey)).toBe(saved);
        expect(values.get(floorKey)).toBe(home);
        expect(wx.setStorageSync).not.toHaveBeenCalled();
    });

    it('误点白标只显示提示，保留手里的降伏和引路人', () => {
        const game = boot();
        game.journeys.open();
        game.journeys.playRiddle(385);
        const state = game.gameState;
        finishRoll(game);
        state.phase = 'adventurer';
        const guide = state.monsters.find(m => m.id === 'm2');
        state.turn.subjugationRemaining = guide.defense;
        const strike = vi.spyOn(game.turnSystem, 'attackMonster');
        game.handleTileClick(guide.x, guide.y);
        expect(strike).not.toHaveBeenCalled();
        expect(guide.hp).toBe(1);
        expect(state.turn.subjugationRemaining).toBe(guide.defense);
        expect(state.ui.inspectedMonsterId).toBe(guide.id);
    });
});

describe('过层与结案', () => {
    it.each([4, CASE_COUNT])('第 %i 案每四层揭页，古祠后才换检查点，第十二层结案', id => {
        const game = boot();
        const state = startCase(game, id);
        for (let floor = 1; floor <= 12; floor++) {
            expect(state.levelIndex).toBe(floor);
            expect(state.levelName).toBe(getCaseBoard(id, floor).name);
            expect(state.nextLevel).toBeNull();
            reachExit(game);
            expect(state.nextLevel).toEqual(floor === 12 ? null : getCaseBoard(id, floor + 1));
            expect(stored().cases[id].read).toBe(Math.floor(floor / 4));
            if (floor % 4 === 0) {
                expect(state.phase).toBe('story');
                expect(state.archive).toMatchObject({ page: floor / 4, after: floor === 12 ? 'victory' : 'between_levels' });
                const cold = boot();
                cold.journeys.open();
                cold.journeys.showCase(id);
                expect(cold.gameState.archive.page).toBe(floor / 4);
                expect(cold.gameState.checkpoint?.levelIndex).toBe(floor === 12 ? undefined : floor);
                game.journeys.proceed();
            }
            if (floor === 12) break;
            expect(state.phase).toBe('between_levels');
            expect(game.applyBetweenLevelChoice('upg_attack')).toBe(true);
            expect(stored().cases[id].floor.levelIndex).toBe(floor + 1);
        }
        expect(state.phase).toBe('victory');
        expect(stored().cases[id]).toMatchObject({ read: 3, best: 12, classes: ['swordMaster'] });
        expect(stored().cases[id].floor).toBeUndefined();
        expect(values.has(floorKey)).toBe(false);
        expect(values.has(recordKey)).toBe(false);
        expect(resultTarget(state, false)).toBe('shelf');
        if (id === CASE_COUNT) {
            expect(resultTarget(state, true)).toBe('retry');
            game.journeys.shelf();
            expect(state.phase).toBe('archive');
            expect(state.archive.summary.cases).toBe(1);
        } else {
            expect(resultTarget(state, true)).toBe('case:5');
            game.journeys.showCase(id + 1);
            expect(state.archive).toMatchObject({ region: 1, page: 0, after: null });
            expect(state.checkpoint).toBeNull();
        }
    });
});

it('异闻激励视频只完整观看才记账，免费重试、冷启和回春不返还，换层仅刷新重投', async () => {
    const game = boot();
    const state = startCase(game, 7);
    state.player.hp = 2;
    reachExit(game);
    game.applyBetweenLevelChoice('upg_attack');
    finishRoll(game);
    ended = false;
    await reward(game, 'reroll');
    expect(stored().cases[7].floor.rerollUsed).toBe(false);
    ended = true;
    await reward(game, 'reroll');
    expect(stored().cases[7].floor.rerollUsed).toBe(true);
    defeat(game);
    await reward(game, 'revive');
    expect(state.player.hp).toBe(state.reviveHp);
    const used = stored().cases[7].floor;
    expect(used).toMatchObject({ levelIndex: 2, hp: 2, baseAttack: 2, reviveUsed: true, rerollUsed: true });
    defeat(game);
    expect(resultTarget(state, true)).toBe('retry');
    game.restartCurrentClass();
    const { rewardTurn, ...spent } = used;
    expect(rewardTurn.kind).toBe('revive');
    expect(state.checkpoint).toEqual(spent);
    expect(stored().cases[7].floor).toEqual(spent);
    expect(state.player.hp).toBe(2);
    const cold = boot();
    const resumed = startCase(cold, 7);
    finishRoll(cold);
    expect(resumed.canReroll).toBe(false);
    defeat(cold);
    expect(resumed.canRevive).toBe(false);
    expect(cold.recoverAtShrine()).toBe(true);
    expect(stored().cases[7].floor).toMatchObject({ hp: 6, baseAttack: 1, reviveUsed: true, rerollUsed: true });
    reachExit(cold);
    cold.applyBetweenLevelChoice('upg_speed');
    expect(stored().cases[7].floor).toMatchObject({ levelIndex: 3, reviveUsed: true, rerollUsed: false });
    cold.journeys.shelf();
    startCase(cold, 8);
    expect(stored().cases[8].floor).toMatchObject({ reviveUsed: false, rerollUsed: false });
    expect(wx.createRewardedVideoAd).toHaveBeenCalledTimes(3);
    expect(values.has(floorKey)).toBe(false);
});

describe('进度读取异常的可见保护与恢复', () => {
    function tap(game, rect) {
        game.onPointerDown(rect.x + 12, rect.y + 12);
    }

    function failRead(key) {
        wx.getStorageSync = k => {
            if (k === key) throw new Error('busy');
            return values.get(k);
        };
        return () => { wx.getStorageSync = k => values.get(k); };
    }

    it('主卷看起来是空档时，临时游戏不会删除或写回旧档，确认重读才替换', () => {
        boot().verifyAndSelectClass('swordMaster');
        const old = values.get(floorKey);
        const restore = failRead(floorKey);
        const game = boot();
        const state = game.gameState;
        expect(state.floorReadError).toBe('unavailable');
        expect(state.checkpoint).toBeNull();
        game.verifyAndSelectClass('maoshanDaoist');
        finishRoll(game);
        expect(state.canReroll).toBe(false);
        state.phase = 'game_over';
        expect(state.canRevive).toBe(false);
        const latest = state.checkpoint;
        game.storeCheckpoint(null);
        game.storeCheckpoint(latest);
        expect(values.get(floorKey)).toBe(old);
        game.openMenu('title');
        tap(game, state.ui.layout.titleScreen.retry);
        expect(state.ui.dialog.kind).toBe('retryFloor');
        game.confirmDialog();
        expect(state.checkpoint).toBe(latest);
        restore();
        tap(game, state.ui.layout.titleScreen.retry);
        game.closeDialog();
        expect(state.checkpoint).toBe(latest);
        tap(game, state.ui.layout.titleScreen.retry);
        game.confirmDialog();
        expect(state.checkpoint).toEqual(JSON.parse(old));
        expect(state.floorReadError).toBeNull();
        expect(state.checkpointSaved).toBe(true);
        expect(values.get(floorKey)).toBe(old);
    });

    it('案册只读不影响正常主卷，重读不合并临时记录也不会覆盖旧档', () => {
        const first = boot();
        first.verifyAndSelectClass('swordMaster');
        const main = values.get(floorKey);
        const book = JSON.stringify({ ...emptyBook(), solved: { 7: 77 } });
        values.set(bookKey, book);
        const restore = failRead(bookKey);
        const game = boot();
        const state = startCase(game, 4);
        finishRoll(game);
        expect(state.bookReadError).toBe('unavailable');
        expect(state.canReroll).toBe(false);
        expect(state.book.cases[4].floor).toBeTruthy();
        game.journeys.shelf();
        tap(game, state.ui.layout.archive.retry);
        expect(state.ui.dialog.kind).toBe('retryBook');
        game.confirmDialog();
        expect(state.book.cases[4].floor).toBeTruthy();
        restore();
        tap(game, state.ui.layout.archive.retry);
        game.confirmDialog();
        expect(state.book).toEqual(JSON.parse(book));
        expect(state.bookSaveError).toBe(false);
        expect(state.archive.summary.riddles).toBe(1);
        expect(values.get(bookKey)).toBe(book);
        game.journeys.close();
        game.enterFloor(state.checkpoint);
        finishRoll(game);
        expect(values.get(floorKey)).toEqual(main);
        expect(state.canReroll).toBe(true);
    });

    it('仅战绩读失败时保留历史首通，补上临时通关且不重复计数', () => {
        const old = { bestFloor: 12, victories: 3, clearedClasses: ['swordMaster'], fastestTurns: 34, firstMs: 54201 };
        values.set(recordKey, JSON.stringify(old));
        const restore = failRead(recordKey);
        const game = boot();
        const state = game.gameState;
        game.verifyAndSelectClass('maoshanDaoist');
        state.stats.turnsTaken = 30;
        state.stats.activeMs = 48000;
        game.recordRunEnd(true);
        expect(JSON.parse(values.get(recordKey))).toEqual(old);
        game.openMenu('title');
        restore();
        tap(game, state.ui.layout.titleScreen.retry);
        expect(state.recordReadError).toBeNull();
        expect(JSON.parse(values.get(recordKey))).toEqual({
            ...old, victories: 4, fastestTurns: 30, clearedClasses: ['swordMaster', 'maoshanDaoist']
        });
        expect(game.getTouchTarget(375, 916)).toBeNull();
    });

    it.each(['{"version":2}', '{"victories":7}', 'null', '[]', '{"bestFloor":0}'])('战绩异常时不以初始记录覆盖 %s', raw => {
        values.set(recordKey, raw);
        const game = boot();
        game.verifyAndSelectClass('swordMaster');
        game.recordRunEnd(false);
        expect(values.get(recordKey)).toBe(raw);
        expect(game.gameState.recordReadError).toBeTruthy();
    });

    it('写失败可在卷首和案册重试写入，不能拿旧档覆盖新进度', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const write = wx.setStorageSync;
        wx.setStorageSync = () => { throw Error('full'); };
        const game = boot();
        const state = game.gameState;
        game.verifyAndSelectClass('swordMaster');
        finishRoll(game);
        expect(state.canReroll).toBe(false);
        game.openMenu('title');
        startCase(game, 6);
        game.journeys.shelf();
        wx.setStorageSync = write;
        tap(game, state.ui.layout.archive.retry);
        expect(stored().cases[6].floor).toBeTruthy();
        game.journeys.close();
        tap(game, state.ui.layout.titleScreen.retry);
        expect(JSON.parse(values.get(floorKey))).toEqual(state.checkpoint);
        expect(state.checkpointSaved).toBe(true);
    });
});

describe('进度写回的先后顺序', () => {
    function finalFloor() {
        const game = boot();
        game.verifyAndSelectClass('swordMaster');
        const state = game.gameState;
        game.enterFloor(captureFloor(state, 12));
        finishRoll(game);
        return game;
    }

    it('通关战绩失败不清空末层，胜利页重存一次后冷启动无重复计数', () => {
        const game = finalFloor();
        const state = game.gameState;
        const old = values.get(floorKey);
        const write = wx.setStorageSync;
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        wx.setStorageSync = (k, v) => {
            if (k === recordKey) throw Error('busy');
            write(k, v);
        };
        game._handleLevelExitReached();
        expect(state.phase).toBe('victory');
        expect(values.get(floorKey)).toBe(old);
        expect(boot().gameState.checkpoint.levelIndex).toBe(12);
        const button = state.ui.layout.endGame.retryBtn;
        expect(game.getTouchTarget(button.x + 10, button.y + 10)).toBe('retryHome');
        wx.setStorageSync = write;
        game.onPointerDown(button.x + 10, button.y + 10);
        expect(state.bestRecord.victories).toBe(1);
        expect(values.has(floorKey)).toBe(false);
        const cold = boot();
        expect(cold.gameState.bestRecord.victories).toBe(1);
        expect(cold.gameState.checkpoint).toBeNull();
    });

    it('战绩已存但清档失败，即使重启也不再提供这局的末层，另开局的存档不受影响', () => {
        const game = finalFloor();
        const old = values.get(floorKey);
        const remove = wx.removeStorageSync;
        wx.removeStorageSync = () => { throw Error('busy'); };
        game._handleLevelExitReached();
        expect(values.get(floorKey)).toBe(old);
        expect(JSON.parse(values.get(recordKey))).toMatchObject({ victories: 1, pendingClear: old });
        const locked = boot().gameState;
        expect(locked.checkpoint).toBeNull();
        expect(locked.checkpointSaved).toBe(false);
        wx.removeStorageSync = remove;
        const cold = boot();
        expect(cold.gameState.checkpoint).toBeNull();
        expect(values.has(floorKey)).toBe(false);
        const done = values.get(recordKey);
        cold.verifyAndSelectClass('geomancer');
        values.set(recordKey, done);
        const newer = boot().gameState;
        expect(newer.checkpoint).toMatchObject({ levelIndex: 1, classId: 'geomancer' });
        expect(newer.bestRecord.victories).toBe(1);
        expect(newer.bestRecord.pendingClear).toBeUndefined();
    });

    it('读失败后确认重读，若实际为空则保留临时主卷和案册并提供重存', () => {
        const read = wx.getStorageSync;
        wx.getStorageSync = k => {
            if ([floorKey, bookKey].includes(k)) throw Error('busy');
            return read(k);
        };
        const game = boot();
        const state = game.gameState;
        game.verifyAndSelectClass('maoshanDaoist');
        const latest = state.checkpoint;
        game.openMenu('title');
        startCase(game, 3);
        game.journeys.shelf();
        wx.getStorageSync = read;
        game.journeys.retryBook(true);
        expect(state.book.cases[3].floor.classId).toBe('swordMaster');
        expect(state.bookSaveError).toBe(true);
        expect(values.has(bookKey)).toBe(false);
        game.journeys.retryBook();
        expect(stored().cases[3].floor).toBeTruthy();
        game.journeys.close();
        game.retryHome(true);
        expect(state.checkpoint).toBe(latest);
        expect(state.checkpointSaved).toBe(false);
        expect(values.has(floorKey)).toBe(false);
        game.retryHome();
        expect(JSON.parse(values.get(floorKey))).toEqual(latest);
    });
});

describe('过层后可停在古祠', () => {
    it('重开仍待选择，不回上一层、不预扣强化，出发只计一次', () => {
        const game = boot();
        game.verifyAndSelectClass('geomancer');
        const state = game.gameState;
        Object.assign(state.checkpoint, { reviveUsed: true, rerollUsed: true });
        state.stats.monstersSlain = 2;
        state.player.hp = 2;
        reachExit(game);
        const saved = JSON.parse(values.get(floorKey));
        expect(saved).toMatchObject({ atShrine: true, levelIndex: 1, hp: 2, baseDefense: 1, reviveUsed: true, rerollUsed: true });
        expect(saved.stats.monstersSlain).toBe(2);
        game.selectShrineOption('heal');
        const cold = boot();
        const fresh = cold.gameState;
        cold.enterFloor(fresh.checkpoint);
        expect(fresh.phase).toBe('between_levels');
        expect(fresh.ui.shrineChoice).toBeNull();
        expect(fresh.stats).toEqual(saved.stats);
        expect(fresh.monsters.some(m => m.hp > 0)).toBe(false);
        expect(fresh.player.hp).toBe(2);
        expect(fresh.nextLevel).toEqual(LevelData[1]);
        expect(fresh.canReroll || fresh.canRevive).toBe(false);
        const later = fresh.ui.layout.betweenLevels.later;
        expect(cold.getTouchTarget(later.x + 3, later.y + 3)).toBe('rest');
        cold.onPointerDown(later.x + 3, later.y + 3);
        expect(fresh.phase).toBe('title');
        expect(JSON.parse(values.get(floorKey))).toEqual(saved);
        cold.enterFloor(fresh.checkpoint);
        expect(cold.applyBetweenLevelChoice('upg_defense')).toBe(true);
        expect(cold.applyBetweenLevelChoice('upg_defense')).toBe(false);
        const next = boot().gameState.checkpoint;
        expect(next).toMatchObject({ levelIndex: 2, hp: 2, baseDefense: 2, upgraded: 'baseDefense', reviveUsed: true, rerollUsed: false });
        expect(next.atShrine).toBeUndefined();
        game.applyBetweenLevelChoice('heal');
        expect(state.floorReadError).toBe('changed');
        expect(boot().gameState.checkpoint).toEqual(next);
    });

    it('异闻揭页和古祠用同一次写入，重开后可直接进古祠再回案册', () => {
        const game = boot();
        startCase(game, 9, 'maoshanDaoist');
        game.enterFloor({ ...game.gameState.checkpoint, levelIndex: 4 });
        wx.setStorageSync.mockClear();
        reachExit(game);
        expect(stored().cases[9]).toMatchObject({ read: 1, floor: { levelIndex: 4, atShrine: true } });
        expect(wx.setStorageSync).toHaveBeenCalledTimes(1);
        const cold = boot();
        cold.journeys.open();
        cold.journeys.showCase(9);
        expect(cold.gameState.archive.page).toBe(1);
        cold.journeys.proceed();
        expect(cold.gameState.phase).toBe('between_levels');
        expect(cold.gameState.nextLevel).toEqual(getCaseBoard(9, 5));
        cold.handleKeyDown({ key: 'Escape', preventDefault() {} });
        expect(cold.gameState.phase).toBe('archive');
        expect(stored().cases[9].floor.atShrine).toBe(true);
        expect(values.has(floorKey)).toBe(false);
    });

    it('拒绝末层、带广告回合或无效的待选古祠，不覆盖受保护的旧数据', () => {
        const game = boot();
        game.verifyAndSelectClass('geomancer');
        const base = game.gameState.checkpoint;
        for (const valuesToTry of [{ levelIndex: 12, atShrine: true }, { atShrine: 'true' }, { atShrine: true, rewardTurn: {} }]) {
            const raw = JSON.stringify({ ...base, ...valuesToTry });
            values.set(floorKey, raw);
            const cold = boot();
            expect(cold.gameState.floorReadError).toBeTruthy();
            expect(cold.gameState.checkpoint).toBeNull();
            expect(values.get(floorKey)).toBe(raw);
        }
    });
});

describe('重访只补一件旁证', () => {
    function openClues() {
        const book = emptyBook();
        book.cases[1] = { read: 3, best: 61, classes: ['geomancer'], evidence: 2 };
        values.set(bookKey, JSON.stringify(book));
        const game = boot();
        game.journeys.open();
        game.journeys.showCase(1);
        game.journeys.handle('clues');
        return game;
    }

    function lastTarget(game) {
        const state = game.gameState;
        finishRoll(game);
        game.turnSystem.autoAssignDice();
        game.beginAction();
        state.walls = [];
        const last = state.monsters[0];
        state.monsters = [last];
        Object.assign(last, { x: state.player.x === 0 ? 1 : state.player.x - 1, y: state.player.y, hp: 1, defense: 1 });
        return last;
    }

    it('取证前误斩不耗降伏，暂别或失败都能回到本案并从第一手再试', () => {
        const game = openClues();
        const state = game.gameState;
        const before = values.get(bookKey);
        const [first, second] = state.ui.layout.archive.evidenceRows;
        expect(game.getTouchTarget(second.x + 50, second.y + 50)).toBeNull();
        expect(game.getTouchTarget(first.x + 30, first.y + 80)).toBe('revisit:0');
        game.onPointerDown(first.x + 30, first.y + 80);
        const dice = state.energyDice.map(d => d.value);
        const m = lastTarget(game);
        const budget = state.turn.subjugationRemaining;
        game.handleTileClick(m.x, m.y);
        expect(m.hp).toBe(1);
        expect(state.turn.subjugationRemaining).toBe(budget);
        game.showDialog('leave');
        game.confirmDialog();
        expect(state.phase).toBe('story');
        expect(state.archive.clues).toBe(true);
        expect(state.revisit).toBeNull();
        game.handleKeyDown({ key: '1', preventDefault() {} });
        expect(state.energyDice.map(d => d.value)).toEqual(dice);
        finishRoll(game);
        state.evidence.taken = true;
        state.walls = [];
        defeat(game);
        expect(state.canRevive).toBe(false);
        expect(resultTarget(state, true)).toBe('revisit:0');
        game.handleKeyDown({ key: 'Enter', preventDefault() {} });
        expect(state.phase).toBe('rolling');
        expect(state.energyDice.map(d => d.value)).toEqual(dice);
        expect(state.evidence.taken).toBe(false);
        state.walls = [];
        defeat(game);
        game.handleKeyDown({ key: 'Escape', preventDefault() {} });
        expect(state.archive.clues).toBe(true);
        expect(state.phase).toBe('story');
        expect(values.get(bookKey)).toBe(before);
    });

    it('收尾动画前只存一次，暂停时长后移，尾击不能顺手打开菜单或多收剑', () => {
        const game = openClues();
        const state = game.gameState;
        game.journeys.handle('revisit', '2');
        const m = lastTarget(game);
        state.evidence.taken = true;
        const now = vi.spyOn(Date, 'now').mockReturnValue(9000);
        wx.setStorageSync.mockClear();
        game.handleTileClick(m.x, m.y);
        expect(stored().cases[1]).toMatchObject({ evidence: 6, best: 61, classes: ['geomancer'] });
        game.handleTileClick(m.x, m.y);
        game.handleKeyDown({ key: 'Escape', preventDefault() {} });
        expect(game.getTouchTarget(state.ui.layout.topButtons.menu.x + 5, state.ui.layout.topButtons.menu.y + 5)).toBeNull();
        game.endTurn(true);
        expect(state.phase).toBe('adventurer');
        expect(state.ui.dialog).toBeFalsy();
        game.setHidden(true);
        now.mockReturnValue(11800);
        game.setHidden(false);
        expect(state.revisit.wonAt).toBe(11800);
        game.renderer = null;
        game._requestAnimationFrame = () => {};
        now.mockReturnValue(12439);
        Main.prototype.loop.call(game);
        expect(state.phase).toBe('adventurer');
        now.mockReturnValue(12440);
        const heard = vi.spyOn(game.audioManager, 'play');
        Main.prototype.loop.call(game);
        expect(heard.mock.calls).toEqual([['lamp_lit']]);
        expect(state.phase).toBe('story');
        expect(state.archive).toMatchObject({ found: 2, clues: true });
        expect(wx.setStorageSync).toHaveBeenCalledTimes(1);
    });

    it('另一设备页先写新档时保留临时线索，不盖掉新进度', () => {
        const game = openClues();
        const state = game.gameState;
        game.journeys.handle('revisit', '0');
        const m = lastTarget(game);
        const changed = stored();
        changed.cases[1].best = 59;
        values.set(bookKey, JSON.stringify(changed));
        state.evidence.taken = true;
        game.handleTileClick(m.x, m.y);
        game.journeys.finishRevisit();
        expect(state.book.cases[1]).toMatchObject({ best: 61, evidence: 3 });
        expect(state.bookSaveError).toBe(true);
        expect(state.bookReadError).toBe('changed');
        expect(stored()).toEqual(changed);
    });
});
