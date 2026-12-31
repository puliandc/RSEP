// @vitest-environment node
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { drawEndGameModal } from '../../js/render/Results.js';
import { drawDialog, drawHelpModal } from '../../js/render/ScreenOverlays.js';
import { restoreRewardTurn } from '../../js/RewardTurn.js';
import { evidenceFloors } from '../../js/levels/RevisitDice.js';
import { DEFEAT_MS } from '../../js/Defeat.js';

class TestGame extends Main {
    loop() {}
    loadUiImage() {}
    loadSprites() {}
    loadTiles() {}
}

const key = 'rsep:v1:rsep_floor_v1';
let store;
let ad;
let close;

function boot(options) {
    const game = new TestGame({ rewardedVideoAdUnitId: 'local-test', ...options });
    game.journeys.images.open = () => {};
    return game;
}

function enter(options) {
    const game = boot(options);
    game.verifyAndSelectClass('swordMaster');
    game.gameState.phase = 'energy';
    return game;
}

beforeEach(() => {
    store = new Map();
    ad = {
        onClose(fn) { close = fn; }, onError() {}, load() {},
        show: vi.fn(() => close({ isEnded: true })), destroy: vi.fn()
    };
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: k => store.get(k), setStorageSync: (k, value) => store.set(k, value),
        removeStorageSync: k => store.delete(k), createRewardedVideoAd: () => ad
    });
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

function target(game, rect) {
    return game.getTouchTarget(rect.x + rect.w / 2, rect.y + rect.h / 2);
}

function pendingLabels(state) {
    const labels = [];
    const ctx = new Proxy({ fillText: text => labels.push(text) }, {
        get: (obj, key) => obj[key] ?? (() => {})
    });
    drawDialog({ ctx, state }, state.ui.layout.dialog);
    return labels;
}

async function watch(game, kind) {
    game.showDialog(kind);
    await game.watchRewardVideo(game.gameState.ui.dialog);
}

function openCase(game, id = 1) {
    game.journeys.open();
    game.journeys.showCase(id);
    game.journeys.proceed();
}

function storedFloor(state) {
    if (state.caseId) return JSON.parse(store.get('rsep:v1:rsep_case_book_v1')).cases[state.caseId].floor;
    return JSON.parse(store.get(key));
}

function readyForReward(kind, inCase, classId = 'swordMaster') {
    const game = boot({ reviewRewards: true });
    if (inCase) openCase(game);
    game.verifyAndSelectClass(classId);
    game.gameState.phase = kind === 'revive' ? 'game_over' : 'energy';
    if (kind === 'revive') game.gameState.player.hp = 0;
    return game;
}

function corneredCase() {
    const game = boot({ reviewRewards: true });
    openCase(game, 9);
    game.verifyAndSelectClass('swordMaster');
    const state = game.gameState;
    game.enterFloor({ ...state.checkpoint, levelIndex: 12 });
    // 第九案末层，石将和两个纸人封死右上角，与飞头蛮兵合击 21 点。满骰也斩不掉一只。
    Object.assign(state.player, { x: 5, y: 0, hp: 0 });
    const positions = [[4, 1], [2, 0], [4, 0], [5, 1]];
    state.monsters.forEach((m, i) => Object.assign(m, { x: positions[i][0], y: positions[i][1] }));
    state.phase = 'game_over';
    return game;
}

function requestMainRestart() {
    vi.useFakeTimers();
    const game = enter();
    const state = game.gameState;
    state.phase = 'game_over';
    state.player.hp = 0;
    game.eventBus.emit('GAME_OVER', {});
    vi.advanceTimersByTime(DEFEAT_MS);
    game.requestRestart();
    expect(state.ui.dialog?.kind).toBe('restart');
    return game;
}

function expectColdReward(state, kind) {
    const cold = boot();
    if (state.caseId) openCase(cold, state.caseId);
    else cold.enterFloor(cold.gameState.checkpoint);
    expect(cold.gameState.checkpoint[kind + 'Used']).toBe(true);
    expect(cold.gameState.checkpoint.rewardTurn.kind).toBe(kind);
    expect(cold.gameState.energyDice).toEqual(state.energyDice);
    expect(cold.gameState.player.hp).toBe(state.player.hp);
}

async function rewardWithEvidence(kind, index) {
    const game = boot();
    game.journeys.open();
    game.journeys.showCase(1);
    game.journeys.proceed();
    game.verifyAndSelectClass('swordMaster');
    const state = game.gameState;
    Object.assign(state.book.cases[1], { read: 3, best: 60 });
    game.enterFloor({ ...state.checkpoint, levelIndex: evidenceFloors[index] });
    const { evidence } = state;
    evidence.taken = true;
    Object.assign(state.player, { x: evidence.x, y: evidence.y, hp: kind === 'revive' ? 0 : 5 });
    state.phase = kind === 'revive' ? 'game_over' : 'energy';
    state.stats.turnsTaken = 21;
    await watch(game, kind);
    expect(state.checkpoint.rewardTurn).toMatchObject({ kind, taken: true });
    return state;
}

describe('已领回合与重访补证', () => {
    it.each([['reroll', 0], ['revive', 1]])('领取 %s 后，先补同一旁证再续玩，保留战场且不重复取证', async (kind, index) => {
        const original = await rewardWithEvidence(kind, index);
        const revisit = boot();
        revisit.journeys.open();
        revisit.journeys.showCase(1);
        revisit.journeys.handle('clues');
        revisit.journeys.startRevisit(index);
        expect(revisit.gameState.revisit?.index).toBe(index);
        revisit.gameState.evidence.taken = true;
        revisit.gameState.monsters.forEach(m => { m.hp = 0; });
        expect(revisit.journeys.collectEvidence()).toBe(true);

        const cold = boot();
        cold.journeys.open();
        cold.journeys.showCase(1);
        cold.journeys.proceed();
        const resumed = cold.gameState;
        expect(resumed.book.cases[1].evidence).toBe(1 << index);
        expect(resumed.evidence).toBeNull();
        expect(resumed.checkpoint.rewardTurn).toEqual(original.checkpoint.rewardTurn);
        expect(resumed.checkpoint[kind + 'Used']).toBe(true);
        expect(resumed.energyDice).toEqual(original.energyDice);
        expect(resumed.stats).toEqual(original.stats);
        expect(resumed.player).toMatchObject({ x: original.player.x, y: original.player.y, hp: original.player.hp });
        expect(cold.journeys.collectEvidence()).toBe(false);
        expect(ad.show).toHaveBeenCalledOnce();
    });

    it('原有奖励档可恢复待入册的旁证，其他层、其他案和错位记录不能替代', async () => {
        await rewardWithEvidence('reroll', 2);
        const cold = boot();
        cold.journeys.open();
        cold.journeys.showCase(1);
        cold.journeys.proceed();
        const state = cold.gameState;
        expect(state.evidence).toMatchObject({ index: 2, taken: true });
        state.evidence = null;
        state.book.cases[1].evidence = 1 << 1;
        state.book.cases[2] = { evidence: 1 << 2 };
        expect(restoreRewardTurn(state)).toBe(false);
        state.book.cases[1].evidence = 1 << 2;
        state.checkpoint.rewardTurn.caseId = 2;
        expect(restoreRewardTurn(state)).toBe(false);
        state.checkpoint.rewardTurn.caseId = 1;
        state.checkpoint.rewardTurn.levelIndex = evidenceFloors[1];
        expect(restoreRewardTurn(state)).toBe(false);
    });
});

describe('本机激励核对', () => {
    const inspected = () => enter({ reviewRewards: true });

    it('正式默认、空广告位和微信传入 debug 均不打开核对页', () => {
        for (const game of [boot(), boot({ reviewRewards: true, rewardedVideoAdUnitId: '' }), boot({ debug: true })]) {
            expect(game.gameState.rewardReview).toBeFalsy();
            expect(game.gameState.ui.layout.helpModal.reviewBtn).toBeFalsy();
        }
    });

    it('可看条件后放弃，与关闭视频、完整观看、拔剑各计一次', async () => {
        const game = inspected();
        const state = game.gameState;
        game.showDialog('reroll');
        game.closeDialog();
        ad.show = () => close({ isEnded: false });
        await watch(game, 'reroll');
        ad.show = () => { close({ isEnded: true }); close({ isEnded: true }); };
        await watch(game, 'reroll');
        const { reroll, revive } = state.rewardReview;
        expect(reroll).toMatchObject({
            offers: 3, declined: 1, confirmed: 2, cancelled: 1,
            completed: 1, granted: 1, saved: 1, acted: 0, expired: 0
        });
        expect(revive.offers).toBe(0);
        game.storeCheckpoint(state.checkpoint);
        expect(reroll.saved).toBe(1);
        state.phase = 'energy';
        game.turnSystem.autoAssignDice();
        game.beginAction();
        expect(reroll.acted).toBe(1);
        expect(JSON.stringify(store.get(key))).not.toMatch(/review|confirmed|granted|local-test/i);
        expect(boot({ reviewRewards: true }).gameState.rewardReview.reroll.offers).toBe(0);
    });

    it.each([
        ['换风水骰', ['skill'], 0],
        ['再领一手骰', ['reroll'], 1],
        ['换风水骰再领一手', ['skill', 'reroll'], 1],
        ['领骰后又换风水骰', ['reroll', 'skill'], 0]
    ])('异闻复起后%s，复起按首轮行动计，重投按实际使用计', async (_, choices, used) => {
        const game = readyForReward('revive', true, 'geomancer');
        const state = game.gameState;
        await watch(game, 'revive');
        const { revive, reroll } = state.rewardReview;
        const round = state.stats.turnsTaken;
        for (const choice of choices) {
            state.phase = 'energy';
            if (choice === 'reroll') await watch(game, 'reroll');
            else game.useSkill();
        }
        expect(revive.acted).toBe(0);
        expect(state.stats.turnsTaken).toBe(round);
        state.phase = 'energy';
        game.turnSystem.autoAssignDice();
        game.beginAction();
        expect(state.phase).toBe('adventurer');
        expect(revive.acted).toBe(1);
        expect(reroll.acted).toBe(used);
        state.phase = 'energy';
        game.turnSystem.autoAssignDice();
        game.beginAction();
        expect(revive.acted).toBe(1);
        expect(reroll.acted).toBe(used);
    });

    it('异闻复活后离开，重新从层初开始不会补记之前的复活', async () => {
        const game = readyForReward('revive', true);
        const state = game.gameState;
        await watch(game, 'revive');
        expect(state.rewardReview.revive.granted).toBe(1);
        state.phase = 'energy';
        game.showDialog('leave');
        game.confirmDialog();
        expect(state.phase).toBe('archive');
        game.journeys.showCase(1);
        game.journeys.proceed();
        expect(state.checkpoint.reviveUsed).toBe(true);
        state.phase = 'energy';
        game.turnSystem.autoAssignDice();
        game.beginAction();
        expect(state.phase).toBe('adventurer');
        expect(state.rewardReview.revive.acted).toBe(0);
    });

    it('异闻复起时首次保存失败，后台补存成功，读回旧回合不计成新奖励', async () => {
        const game = readyForReward('revive', true);
        const state = game.gameState;
        const set = wx.setStorageSync;
        wx.setStorageSync = () => { throw Error('full'); };
        await watch(game, 'revive');
        const { revive } = state.rewardReview;
        expect(revive).toMatchObject({ offers: 1, confirmed: 1, completed: 1, granted: 1, saved: 0 });
        wx.setStorageSync = set;
        game.setHidden(true);
        game.setHidden(false);
        expect(revive.saved).toBe(1);
        const reloaded = boot({ reviewRewards: true });
        openCase(reloaded);
        expect(reloaded.gameState.checkpoint.rewardTurn.kind).toBe('revive');
        reloaded.storeCheckpoint(reloaded.gameState.checkpoint);
        expect(reloaded.gameState.rewardReview.revive.saved).toBe(0);
    });

    it('异闻已确认复活后必倒只给说明，不计入可观看次数', () => {
        const game = corneredCase();
        const state = game.gameState;
        game.showDialog('revive');
        expect(state.ui.dialog.advice.hopeless).toBe(true);
        game.closeDialog();
        expect(state.rewardReview.revive).toMatchObject({ offers: 0, confirmed: 0, declined: 0 });
    });

    it('统计无填充、换档拦截和过期回调，不把播放完成当作到手', async () => {
        const game = inspected();
        const state = game.gameState;
        vi.spyOn(game.rewardedVideo, 'show')
            .mockResolvedValueOnce('unavailable').mockResolvedValueOnce('blocked')
            .mockImplementationOnce(async () => {
                state.checkpoint = { ...state.checkpoint };
                return 'completed';
            });
        await watch(game, 'reroll');
        game.closeDialog();
        await watch(game, 'reroll');
        game.closeDialog();
        await watch(game, 'reroll');
        expect(state.rewardReview.reroll).toMatchObject({
            confirmed: 3, unavailable: 1, blocked: 1, completed: 1, expired: 1, granted: 0
        });
    });

    it('本机设置可以进入核对页，点击不改变开关，标签不泄露配置', () => {
        const game = inspected();
        const state = game.gameState;
        game.setHelp(true);
        state.ui.helpTab = 'settings';
        const help = state.ui.layout.helpModal;
        const before = { ...state.feedback };
        expect(target(game, help.reviewBtn)).toBe('tab:rewards');
        state.ui.helpTab = 'rewards';
        expect(target(game, help.reviewBtn)).toBe('tab:settings');
        expect(target(game, help.feedbackRows[0])).toBeNull();
        expect(state.feedback).toEqual(before);
        const words = [];
        const ctx = new Proxy({ fillText: text => words.push(text) }, {
            get: (obj, key) => obj[key] ?? (() => {})
        });
        drawHelpModal({ ctx, state }, help);
        expect(words.join()).toContain('微信接口');
        expect(words.join()).toContain('重投');
        expect(words.join()).toContain('复活');
        expect(words.join()).not.toContain('local-test');
    });
});

describe('后台视频回执', () => {
    it.each([
        ['reroll', true, '已重投 2 颗普通骰 · 金骰已保留'],
        ['revive', true, '原地复活 · 道行恢复至 3'],
        ['reroll', false, '未领取奖励 · 机会仍在']
    ])('%s 完整观看 %s，回到前台才显示一次，等待不消耗提示时长', async (kind, ended, message) => {
        vi.useFakeTimers();
        const game = readyForReward(kind, kind === 'revive');
        const state = game.gameState;
        if (kind === 'reroll') state.energyDice[0].isSaved = true;
        const show = vi.spyOn(state.toastManager, 'show');
        ad.show = () => {
            game.setHidden(true);
            close({ isEnded: ended });
        };
        await watch(game, kind);
        expect(storedFloor(state)[kind + 'Used']).toBe(ended);
        expect(show).not.toHaveBeenCalledWith(message, expect.any(String));
        vi.advanceTimersByTime(3000);
        game.setHidden(false);
        expect(state.toastManager.activeToast?.message).toBe(message);
        expect(state.toastManager.animationStartTime).toBe(Date.now());
        game.setHidden(false);
        game.setHidden(true);
        game.setHidden(false);
        expect(show.mock.calls.filter(([text]) => text === message)).toHaveLength(1);
    });

    it.each([['reroll', false], ['revive', true], ['reroll', true]])(
        '后台领取 %s 只失败一次，不经过回前台就冷启，异闻 %s', async (kind, inCase) => {
            const game = readyForReward(kind, inCase);
            vi.spyOn(console, 'warn').mockImplementation(() => {});
            const write = vi.spyOn(wx, 'setStorageSync').mockImplementationOnce(() => { throw Error('busy'); });
            ad.show = () => {
                game.setHidden(true);
                close({ isEnded: true });
            };
            await watch(game, kind);
            expect(write).toHaveBeenCalledTimes(2);
            expect(game.gameState.rewardReview[kind]).toMatchObject({ completed: 1, granted: 1, saved: 1 });
            expectColdReward(game.gameState, kind);
        }
    );

    it('后台首写失败且原档已变，不重写，回前台仍说明仅本局生效', async () => {
        const game = enter();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const other = store.get(key) + ' ';
        const write = vi.spyOn(wx, 'setStorageSync').mockImplementationOnce(() => {
            store.set(key, other);
            throw Error('busy');
        });
        ad.show = () => {
            game.setHidden(true);
            close({ isEnded: true });
        };
        await watch(game, 'reroll');
        expect(game.gameState.floorReadError).toBe('changed');
        game.setHidden(false);
        expect(write).toHaveBeenCalledOnce();
        expect(store.get(key)).toBe(other);
        expect(game.gameState.toastManager.activeToast.message).toBe('奖励已生效 · 未能保存，请勿退出');
    });

    it.each([false, true])('后台两次写入失败，按回到前台的补存结果显示，补存失败 %s', async failed => {
        const game = enter();
        const state = game.gameState;
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const busy = () => { throw Error('busy'); };
        const write = vi.spyOn(wx, 'setStorageSync').mockImplementationOnce(busy).mockImplementationOnce(busy);
        if (failed) write.mockImplementationOnce(busy);
        ad.show = () => {
            game.setHidden(true);
            close({ isEnded: true });
        };
        await watch(game, 'reroll');
        expect(state.checkpointSaved).toBe(false);
        game.setHidden(false);
        expect(write).toHaveBeenCalledTimes(3);
        expect(state.checkpointSaved).toBe(!failed);
        expect(state.toastManager.activeToast).toEqual(failed
            ? { message: '奖励已生效 · 未能保存，请勿退出', type: 'warning' }
            : { message: '已重投 3 颗普通骰', type: 'success' });
    });

    it('回到前台前已经换局，不让旧回执覆盖新提示', async () => {
        const game = enter();
        const state = game.gameState;
        ad.show = () => {
            game.setHidden(true);
            close({ isEnded: true });
        };
        await watch(game, 'reroll');
        const { rewardTurn, ...other } = state.checkpoint;
        game.enterFloor(other);
        state.toastManager.show('新局提示');
        game.setHidden(false);
        expect(state.toastManager.activeToast.message).toBe('新局提示');
    });
});

describe('视频中断与已领回合恢复', () => {
    it('主卷重开视频中途关闭，保留战败和两项选择，不能原地复活或免费重开', async () => {
        const game = requestMainRestart();
        const state = game.gameState;
        ad.show = () => {
            game.setHidden(true);
            close({ isEnded: false });
        };
        await game.watchRewardVideo(state.ui.dialog);
        game.setHidden(false);
        expect(state.ui.dialog).toBeNull();
        expect(state.phase).toBe('game_over');
        expect(state.player.hp).toBe(0);
        expect(state.canRevive).toBe(false);
        expect(storedFloor(state).battle).toEqual({ kind: 'dead' });
        expect(target(game, state.ui.layout.endGame.retryBtn)).toBe('retry');
        expect(target(game, state.ui.layout.endGame.menuBtn)).toBe('abandonRun');
        game.restartCurrentClass();
        expect(state.ui.dialog.kind).toBe('restart');
        expect(state.player.hp).toBe(0);
    });

    it('异闻复活视频中途关闭后，战败页本身显示仍能免费重试和保留复活', async () => {
        const game = readyForReward('revive', true);
        const state = game.gameState;
        ad.show = () => {
            game.setHidden(true);
            close({ isEnded: false });
        };
        await watch(game, 'revive');
        expect(state.canRevive).toBe(true);
        game.setHidden(false);
        const words = [];
        const ctx = new Proxy({ fillText: text => words.push(text) }, {
            get: (obj, key) => obj[key] ?? (() => {})
        });
        drawEndGameModal({ ctx, state }, state.ui.layout.endGame, false);
        expect(words.join()).toContain('未复活 · 机会仍在');
        expect(words).toEqual(expect.arrayContaining(['免费重试本层', '看广告 · 原地复活']));
        expect(state.ui.dialog).toBeNull();
        expect(state.checkpoint.reviveUsed).toBe(false);
        game.enterFloor(state.checkpoint);
        expect(state.ui.reviveCancelled).toBeFalsy();
    });

    it('取消等待只在拉取阶段可点，晚到的 load 成功不再展示', async () => {
        let load;
        ad.load = () => new Promise(resolve => { load = resolve; });
        const game = enter();
        const state = game.gameState;
        const { cancel, confirm } = state.ui.layout.dialog;
        game.showDialog('reroll');
        expect(game.getTouchTarget(470, 750)).toBe('confirm');
        const pending = game.watchRewardVideo(state.ui.dialog);
        expect(target(game, confirm)).toBeNull();
        expect(game.getTouchTarget(470, 750)).toBeNull();
        expect(target(game, cancel)).toBe('cancelLoading');
        expect(pendingLabels(state)).toContain('取消加载');
        game.onPointerDown(cancel.x + 10, cancel.y + 15);
        load();
        await pending;
        expect(ad.show).not.toHaveBeenCalled();
        expect(state.canReroll).toBe(true);
        expect(state.ui.dialog).toBeNull();
        expect(JSON.parse(store.get(key)).rewardTurn).toBeUndefined();
    });

    it.each(['reroll', 'revive'])('回前台后 %s 结果迟迟未到，只有主动放弃才退回且保留机会', async kind => {
        vi.useFakeTimers();
        const game = readyForReward(kind, kind === 'revive');
        const state = game.gameState;
        const { cancel, confirm } = state.ui.layout.dialog;
        ad.show = () => game.setHidden(true);
        const pending = watch(game, kind);
        await vi.advanceTimersByTimeAsync(0);
        game.setHidden(false);
        expect(target(game, cancel)).toBeNull();
        expect(pendingLabels(state)).not.toContain('放弃等待');
        await vi.advanceTimersByTimeAsync(8000);
        expect(target(game, confirm)).toBeNull();
        expect(target(game, cancel)).toBe('abandonWait');
        expect(pendingLabels(state)).toEqual(expect.arrayContaining(['放弃等待', '不领奖，机会保留']));
        game.handleKeyDown({ key: 'Escape', preventDefault() {} });
        expect(target(game, cancel)).toBe('abandonWait');
        game.onPointerDown(cancel.x + 12, cancel.y + 20);
        close({ isEnded: true });
        await pending;
        expect(state.ui.dialog).toBeNull();
        expect(state.phase).toBe(kind === 'revive' ? 'game_over' : 'energy');
        expect(state.checkpoint[kind + 'Used']).toBe(false);
        expect(storedFloor(state).rewardTurn).toBeUndefined();
    });

    it('切后台中断加载，不在切回游戏时擅自播放', async () => {
        let load;
        ad.load = () => new Promise(resolve => { load = resolve; });
        const game = enter();
        game.showDialog('reroll');
        const pending = game.watchRewardVideo(game.gameState.ui.dialog);
        game.setHidden(true);
        load();
        await pending;
        game.setHidden(false);
        expect(ad.show).not.toHaveBeenCalled();
        expect(game.gameState.canReroll).toBe(true);
    });

    it('已确认必倒或清场后不发起重投，异常不会锁住输入和声音', async () => {
        const game = enter();
        const state = game.gameState;
        game.showDialog('reroll');
        state.ui.dialog.advice.hopeless = true;
        expect(target(game, state.ui.layout.dialog.dismiss)).toBe('cancel');
        game.confirmDialog();
        expect(ad.show).not.toHaveBeenCalled();
        expect(state.ui.dialog).toBeNull();
        vi.spyOn(game.rewardedVideo, 'show').mockRejectedValueOnce(new Error('test'));
        const sound = vi.spyOn(game.audioManager, 'setHidden');
        await watch(game, 'reroll');
        expect(sound).toHaveBeenLastCalledWith(false);
        expect(state.ui.dialog?.kind).toBe('unavailable');
        game.closeDialog();
        state.monsters.forEach(m => { m.hp = 0; });
        expect(state.canReroll).toBe(false);
        expect(target(game, state.ui.layout.rerollBtn)).toBeNull();
    });

    it('异闻复活后无生路时不请求视频，回到败北页免费重试仍保留本局机会', async () => {
        const game = corneredCase();
        const createAd = vi.spyOn(wx, 'createRewardedVideoAd');
        const state = game.gameState;
        game.showDialog('revive');
        expect(state.ui.dialog.advice.hopeless).toBe(true);
        expect(target(game, state.ui.layout.dialog.confirm)).toBeNull();
        expect(target(game, state.ui.layout.dialog.dismiss)).toBe('cancel');
        await game.watchRewardVideo(state.ui.dialog);
        game.confirmDialog();
        expect(ad.show).not.toHaveBeenCalled();
        expect(createAd).not.toHaveBeenCalled();
        expect(target(game, state.ui.layout.endGame.retryBtn)).toBe('retry');
        game.restartCurrentClass();
        expect(state.player.hp).toBe(6);
        expect(state.checkpoint.reviveUsed).toBe(false);
    });

    it.each([
        ['geomancer', false], ['geomancer', true],
        ['xingtianWarrior', false], ['xingtianWarrior', true]
    ])('异闻 %s 复活后再领一手 %s，秘术换骰不丢复活战场', async (id, second) => {
        const game = readyForReward('revive', true, id);
        const state = game.gameState;
        state.monsters[0].hp = 1;
        state.stats.turnsTaken = 2;
        await watch(game, 'revive');
        if (second) {
            state.phase = 'energy';
            await watch(game, 'reroll');
        }
        state.phase = 'energy';
        game.useSkill();
        if (id === 'xingtianWarrior') game.confirmDialog();
        expect(state.levelSkillUsed).toBe(true);
        expect(state.player.hp).toBe(state.reviveHp - Number(id === 'xingtianWarrior'));
        const cold = boot();
        openCase(cold);
        const restored = cold.gameState;
        expect(restored.stats).toEqual(state.stats);
        expect(restored.levelSkillUsed).toBe(true);
        expect(restored.player.hp).toBe(state.player.hp);
        expect(restored.turn.skillUsed).toBe(id === 'geomancer');
        expect(restored.energyDice).toEqual(state.energyDice);
        expect(restored.monsters[0].hp).toBe(1);
        expect(restored.checkpoint).toMatchObject({ reviveUsed: true, rerollUsed: second });
        restored.phase = 'energy';
        cold.turnSystem.autoAssignDice();
        cold.beginAction();
        expect(restored.phase).toBe('adventurer');
        expect(restored.checkpoint.rewardTurn).toBeUndefined();
    });

    it('刑天已经燃血再免费重投的最后一点道行，冷启不会多给重投', async () => {
        const game = boot({ reviewRewards: true });
        game.verifyAndSelectClass('xingtianWarrior');
        const state = game.gameState;
        state.phase = 'energy';
        state.player.hp = 2;
        await watch(game, 'reroll');
        for (let i = 0; i < 2; i++) {
            state.phase = 'energy';
            game.useSkill();
            if (i === 0) game.confirmDialog();
        }
        expect(state.stats.skillsUsed).toBe(2);
        const cold = boot();
        cold.enterFloor(cold.gameState.checkpoint);
        const resumed = cold.gameState;
        expect(resumed.player.hp).toBe(1);
        expect(resumed.turn.rerollUsed).toBe(true);
        expect(resumed.energyDice).toEqual(state.energyDice);
        resumed.phase = 'energy';
        cold.useSkill();
        expect(resumed.stats.skillsUsed).toBe(2);
        expect(resumed.energyDice).toEqual(state.energyDice);
        expect(resumed.canReroll).toBe(false);
        state.phase = 'energy';
        game.turnSystem.autoAssignDice();
        game.beginAction();
        expect(state.rewardReview.reroll.acted).toBe(0);
    });

    it('后台先收到完整回调，异闻冷启动仍保留复活道行、妖物、技能、统计和本次骰面', async () => {
        enter();
        const home = store.get(key);
        const game = readyForReward('revive', true);
        const state = game.gameState;
        state.player.x = 2;
        state.levelSkillUsed = true;
        state.monsters[0].hp = 1;
        state.monsters[0].y = 2;
        ad.show = () => {
            game.setHidden(true);
            close({ isEnded: true });
        };
        await watch(game, 'revive');
        const receipt = storedFloor(state);
        expect(receipt.rewardTurn.kind).toBe('revive');
        expect(receipt.hp).toBe(6);
        const cold = boot();
        const restored = cold.gameState;
        openCase(cold);
        expect(restored.player).toMatchObject({ hp: 3, x: 2, y: 5 });
        expect(restored.monsters[0]).toMatchObject({ hp: 1, x: 4, y: 2, visualY: 2 });
        expect(restored.levelSkillUsed).toBe(true);
        expect(restored.energyDice).toEqual(state.energyDice);
        expect(restored.stats).toEqual(state.stats);
        expect(restored.checkpoint.reviveUsed).toBe(true);
        restored.phase = 'energy';
        cold.turnSystem.autoAssignDice();
        cold.beginAction();
        expect(restored.phase).toBe('adventurer');
        expect(storedFloor(restored).rewardTurn).toBeUndefined();
        const next = boot();
        openCase(next);
        expect(next.gameState.player).toMatchObject({ hp: 6, x: 0 });
        expect(next.gameState.checkpoint.reviveUsed).toBe(true);
        expect(store.get(key)).toBe(home);
    });

    it.each(['revive', 'reroll'])('异闻前台 %s 奖励首写失败，切后台补存一次可直接冷启', async kind => {
        const game = readyForReward(kind, true);
        const state = game.gameState;
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const write = vi.spyOn(wx, 'setStorageSync').mockImplementationOnce(() => { throw Error('busy'); });
        await watch(game, kind);
        expect(state.checkpointSaved).toBe(false);
        game.setHidden(true);
        game.setHidden(true);
        expect(write).toHaveBeenCalledTimes(2);
        expect(state.checkpointSaved).toBe(true);
        expectColdReward(state, kind);
    });

    it('后台写奖励失败回到前台补写一次，只有写入成功后才恢复其他广告', async () => {
        const game = enter();
        const state = game.gameState;
        const original = wx.setStorageSync;
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        wx.setStorageSync = () => { throw Error('busy'); };
        ad.show = () => {
            game.setHidden(true);
            close({ isEnded: true });
        };
        await watch(game, 'reroll');
        expect(state.checkpointSaved).toBe(false);
        expect(JSON.parse(store.get(key)).rewardTurn).toBeUndefined();
        wx.setStorageSync = vi.fn(original);
        game.setHidden(false);
        game.setHidden(false);
        expect(wx.setStorageSync).toHaveBeenCalledTimes(1);
        expect(state.checkpointSaved).toBe(true);
        expect(JSON.parse(store.get(key)).rewardTurn.kind).toBe('reroll');
    });

    it('异闻重投冷启动保留金骰和地印加成，不改主卷，确认暂离回层初', async () => {
        enter();
        const home = store.get(key);
        const game = boot();
        game.journeys.open();
        game.journeys.showCase(5);
        game.journeys.proceed();
        game.verifyAndSelectClass('swordMaster');
        const state = game.gameState;
        state.phase = 'energy';
        state.levelSkillUsed = true;
        Object.assign(state.energyDice[0], { value: 6, isSaved: true });
        state.turnBonus = { range: 1, speed: 0, attack: 0 };
        await watch(game, 'reroll');
        const cold = boot();
        cold.journeys.open();
        cold.journeys.showCase(5);
        cold.journeys.proceed();
        const recovered = cold.gameState;
        expect(recovered.energyDice).toEqual(state.energyDice);
        expect(recovered.turn.range).toBe(recovered.player.baseRange + 1);
        expect(recovered.checkpoint.rerollUsed).toBe(true);
        cold.showDialog('leave');
        cold.confirmDialog();
        expect(recovered.book.cases[5].floor.rewardTurn).toBeUndefined();
        expect(recovered.book.cases[5].floor.rerollUsed).toBe(true);
        expect(store.get(key)).toBe(home);
    });

    it('坏奖励记录仅回退本层，不能复写位置、骰面或次数', async () => {
        const game = enter();
        await watch(game, 'reroll');
        const valid = store.get(key);
        for (const patch of [
            { dice: [1, 2, 9] }, { hp: -2 }, { x: 1, y: 3 }, { x: 4, y: 0 },
            { enemies: [] }, { kind: 'revive' }, { caseId: 5 },
            { afterSkill: 'yes' }, { afterSkill: true, levelSkillUsed: true, skillUsed: true }
        ]) {
            const data = JSON.parse(valid);
            Object.assign(data.rewardTurn, patch);
            store.set(key, JSON.stringify(data));
            const cold = boot();
            cold.enterFloor(cold.gameState.checkpoint);
            expect(cold.gameState.player).toMatchObject({ hp: 6, x: 0, y: 5 });
            expect(cold.gameState.checkpoint.rerollUsed).toBe(true);
            expect(cold.gameState.checkpoint.rewardTurn).toBeUndefined();
        }
    });
});

describe.each([false, true])('消耗重投时保护已用标记，异闻 %s', inCase => {
    const storageKey = inCase ? 'rsep:v1:rsep_case_book_v1' : key;

    async function ready() {
        const game = readyForReward('reroll', inCase);
        const state = game.gameState;
        await watch(game, 'reroll');
        expect(state.checkpoint.rewardTurn?.kind).toBe('reroll');
        state.phase = 'energy';
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        return game;
    }

    function saved() {
        const cold = boot();
        if (!inCase) return cold.gameState.checkpoint;
        cold.journeys.open();
        return cold.gameState.book.cases[1].floor;
    }

    it.each(['begin', 'leave'])('%s 时一次短暂失败，直接冷启也不复用旧回合', async stage => {
        const game = await ready();
        const write = vi.spyOn(wx, 'setStorageSync').mockImplementationOnce(() => { throw Error('busy'); });
        if (stage === 'begin') {
            game.turnSystem.autoAssignDice();
            game.beginAction();
        } else {
            game.showDialog('leave');
            game.confirmDialog();
        }
        expect(write).toHaveBeenCalledTimes(2);
        expect(saved()).toMatchObject({ rerollUsed: true });
        expect(saved().rewardTurn).toBeUndefined();
    });

    async function leaveWithWriteFailures() {
        const game = await ready();
        const write = vi.spyOn(wx, 'setStorageSync').mockImplementation(() => { throw Error('busy'); });
        game.showDialog('leave');
        game.confirmDialog();
        expect(game.gameState.phase).toBe(inCase ? 'archive' : 'title');
        expect(write).toHaveBeenCalledTimes(2);
        expect(saved().rewardTurn.kind).toBe('reroll');
        write.mockRestore();
        return game;
    }

    it.each([false, true])('确认放弃后只补存原局，不复用旧回合，切后台仍失败 %s', async stillBusy => {
        const game = await leaveWithWriteFailures();
        const write = vi.spyOn(wx, 'setStorageSync');
        if (stillBusy) write.mockImplementationOnce(() => { throw Error('busy'); });
        game.setHidden(true);
        game.setHidden(true);
        expect(write).toHaveBeenCalledOnce();
        if (stillBusy) game.setHidden(false);
        const floor = saved();
        expect(floor.rerollUsed).toBe(true);
        expect(floor.rewardTurn).toBeUndefined();
        game.setHidden(false);
        game.setHidden(true);
        expect(write).toHaveBeenCalledTimes(stillBusy ? 2 : 1);
        expect(new Set(write.mock.calls.map(([k]) => k))).toEqual(new Set([storageKey]));
        if (inCase) expect(game.gameState.bookSaveError).toBe(false);
        else expect(game.gameState.ui.layout.titleScreen.retry).toBeUndefined();
    });

    it('确认放弃后本机已有不同进度，保留新档并停止补写', async () => {
        const game = await leaveWithWriteFailures();
        store.set(storageKey, store.get(storageKey) + ' ');
        const before = new Map(store);
        const write = vi.spyOn(wx, 'setStorageSync');
        game.setHidden(true);
        game.setHidden(false);
        expect(write).not.toHaveBeenCalled();
        expect(store).toEqual(before);
        expect(game.gameState[inCase ? 'bookReadError' : 'floorReadError']).toBe('changed');
    });

    it('暂离仅在首次前后台切换补写，持续故障保留手动重存', async () => {
        const game = await leaveWithWriteFailures();
        const write = vi.spyOn(wx, 'setStorageSync').mockImplementation(() => { throw Error('busy'); });
        for (let i = 0; i < 2; i++) {
            game.setHidden(true);
            game.setHidden(false);
        }
        expect(write).toHaveBeenCalledTimes(2);
        if (inCase) expect(game.gameState.bookSaveError).toBe(true);
        else expect(game.gameState.ui.layout.titleScreen.retry).toBeTruthy();
    });

    it('连续两次失败后，退到后台仍能补写，重复隐藏不重复写', async () => {
        const game = await ready();
        const fail = () => { throw Error('busy'); };
        const write = vi.spyOn(wx, 'setStorageSync').mockImplementationOnce(fail).mockImplementationOnce(fail);
        game.turnSystem.autoAssignDice();
        game.beginAction();
        expect(game.gameState.checkpointSaved).toBe(false);
        expect(write).toHaveBeenCalledTimes(2);
        game.setHidden(true);
        game.setHidden(true);
        expect(write).toHaveBeenCalledTimes(3);
        expect(game.gameState.checkpointSaved).toBe(true);
        expect(saved().rewardTurn).toBeUndefined();
    });

    it('补写前发现其他页面已改档，保留新档并禁止覆盖', async () => {
        const game = await ready();
        const write = vi.spyOn(wx, 'setStorageSync').mockImplementationOnce(k => {
            store.set(k, 'other-tab');
            throw Error('busy');
        });
        game.turnSystem.autoAssignDice();
        game.beginAction();
        game.setHidden(true);
        game.setHidden(false);
        expect(write).toHaveBeenCalledTimes(1);
        expect(game.gameState.storageProtected).toBe(true);
        expect(store.get(write.mock.calls[0][0])).toBe('other-tab');
    });
});

it('消耗已领回合时写失败，回前台按当前层初重存，不会退回旧的奖励回合', async () => {
    const game = enter();
    const state = game.gameState;
    await watch(game, 'reroll');
    const write = wx.setStorageSync;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    wx.setStorageSync = () => { throw Error('busy'); };
    state.phase = 'energy';
    game.turnSystem.autoAssignDice();
    game.beginAction();
    expect(state.checkpointSaved).toBe(false);
    expect(JSON.parse(store.get(key)).rewardTurn).toBeTruthy();
    game.setHidden(true);
    wx.setStorageSync = write;
    game.setHidden(false);
    expect(state.checkpointSaved).toBe(true);
    const cold = boot();
    expect(cold.gameState.checkpoint.rewardTurn).toBeUndefined();
    expect(cold.gameState.checkpoint.rerollUsed).toBe(true);
});

describe('激励视频只在能够核对当前存档时播放', () => {
    it('确认前存档暂不可读不拉取视频，不消耗次数，读到后可以正常重试', async () => {
        const game = enter();
        const state = game.gameState;
        const original = wx.getStorageSync;
        const saved = store.get(key);
        wx.getStorageSync = () => { throw Error('temporarily unavailable'); };
        ad.load = vi.fn();
        await watch(game, 'reroll');
        expect(ad.load).not.toHaveBeenCalled();
        expect(ad.show).not.toHaveBeenCalled();
        expect(state.ui.dialog).toMatchObject({ kind: 'unavailable', storage: true });
        expect(target(game, state.ui.layout.dialog.dismiss)).toBe('cancel');
        expect(state.canReroll).toBe(true);
        expect(store.get(key)).toBe(saved);
        game.closeDialog();
        wx.getStorageSync = original;
        await watch(game, 'reroll');
        expect(ad.show).toHaveBeenCalledOnce();
        expect(state.checkpoint.rerollUsed).toBe(true);
    });

    it('主卷重开视频加载期间已换人，停在展示前，不放行重开或覆盖新局', async () => {
        const game = requestMainRestart();
        const state = game.gameState;
        let loaded;
        ad.load = () => new Promise(resolve => { loaded = resolve; });
        const pending = game.watchRewardVideo(state.ui.dialog);
        const other = boot();
        other.verifyAndSelectClass('geomancer');
        const saved = store.get(key);
        loaded();
        await pending;
        expect(ad.show).not.toHaveBeenCalled();
        expect(state.ui.dialog).toMatchObject({ kind: 'unavailable', storage: true });
        expect(state.floorReadError).toBe('changed');
        expect(state.canRevive).toBe(false);
        expect(state.checkpoint.battle).toEqual({ kind: 'dead' });
        game.closeDialog();
        game.requestRestart();
        expect(state.ui.dialog).toMatchObject({ kind: 'unavailable', storage: true });
        expect(state.phase).toBe('game_over');
        expect(store.get(key)).toBe(saved);
    });

    it('异闻核对的是当前案册，其他页面已修改案册时不播放', async () => {
        enter();
        const home = store.get(key);
        const game = boot();
        game.journeys.open();
        game.journeys.showCase(5);
        game.journeys.proceed();
        game.verifyAndSelectClass('swordMaster');
        const state = game.gameState;
        state.phase = 'energy';
        const book = 'rsep:v1:rsep_case_book_v1';
        store.set(book, store.get(book) + ' ');
        const before = store.get(book);
        await watch(game, 'reroll');
        expect(ad.show).not.toHaveBeenCalled();
        expect(state.ui.dialog.storage).toBe(true);
        expect(state.bookReadError).toBe('changed');
        expect(state.floorReadError).toBeNull();
        expect(store.get(key)).toBe(home);
        expect(store.get(book)).toBe(before);
    });

    it('播放后才换档仍兑现已看完的奖励，但不覆盖其他人刚写的新局', async () => {
        const game = enter();
        const state = game.gameState;
        let changed;
        ad.show = () => {
            const other = boot();
            other.verifyAndSelectClass('geomancer');
            changed = store.get(key);
            close({ isEnded: true });
        };
        await watch(game, 'reroll');
        expect(state.checkpoint.rerollUsed).toBe(true);
        expect(state.checkpointSaved).toBe(false);
        expect(state.floorReadError).toBe('changed');
        const write = vi.spyOn(wx, 'setStorageSync');
        game.setHidden(true);
        game.setHidden(false);
        expect(write).not.toHaveBeenCalled();
        expect(store.get(key)).toBe(changed);
    });
});
