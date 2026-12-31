// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { EventBus } from '../../js/core/EventBus.js';
import { AnimationManager } from '../../js/AnimationManager.js';
import { SpriteAnimationManager } from '../../js/SpriteAnimationManager.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { Renderer } from '../../js/render/Renderer.js';
import { drawActionStrip, drawTurnSummary } from '../../js/render/Tactics.js';
import { drawDialog } from '../../js/render/ScreenOverlays.js';
import { evidenceTip } from '../../js/render/CaseSigils.js';
import { captureRewardTurn } from '../../js/RewardTurn.js';
import { nextEvidenceQuestion } from '../../js/Revisit.js';
import { localPlaytest, openPlaytest } from '../../js/web/Playtest.js';

function example(params, debug = true, isWeChatGame = false) {
    const state = new GameState();
    const eventBus = new EventBus();
    state.debug = debug;
    state.phase = 'title';
    const storage = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal('localStorage', storage);
    const game = Object.assign(Object.create(Main.prototype), {
        gameState: state, eventBus, isWeChatGame, audioManager: { play() {} },
        turnSystem: new TurnSystem(state, eventBus)
    });
    state.turnSystem = game.turnSystem;
    state.animationManager = new AnimationManager(eventBus);
    game.spriteAnimationManager = new SpriteAnimationManager();
    game.journeys.images.open = vi.fn();
    game.journeys.images.letter = vi.fn();
    game.updateUiLayout();
    openPlaytest(game, new URLSearchParams(params));
    state.rollEndTime = 0;
    game.turnSystem.update();
    return { game, state, storage };
}

function hudLabels(state) {
    const labels = [];
    const ctx = new Proxy({
        fillText: value => labels.push(value),
        createLinearGradient: () => ({ addColorStop() {} })
    }, { get: (obj, key) => obj[key] ?? (() => {}) });
    const view = Object.assign(Object.create(Renderer.prototype), { state, ctx, uiComponents: {} });
    view.drawUI();
    return labels;
}

afterEach(() => vi.unstubAllGlobals());

it('配骰界面仅在正式局满足条件时显示广告重投，调试局不显示模拟重投', () => {
    const { state } = example('retreat=1');
    Object.assign(state, { rewardVideoAvailable: true, checkpointSaved: true });
    const debug = hudLabels(state);
    expect(debug).toContain('御剑术');
    expect(debug).not.toContain('一键配骰');
    expect(debug).not.toContain('模拟重投');
    expect(debug).not.toContain('广告重投');
    state.debug = false;
    const normal = hudLabels(state);
    expect(normal).toContain('广告重投');
    expect(normal).not.toContain('一键配骰');
    state.checkpoint.rerollUsed = true;
    expect(hudLabels(state)).not.toContain('广告重投');
});

it.each(['trial=swordMaster', 'riddle=1'])('%s 保留重来键', params => {
    expect(hudLabels(example(params).state)).toContain('重来');
});

it('本机显式调试才可运行，普通局和微信不受入口参数影响', () => {
    const flags = new URLSearchParams('debug=1');
    expect(localPlaytest('localhost', flags)).toBe(true);
    expect(localPlaytest('127.0.0.1', flags)).toBe(true);
    expect(localPlaytest('localhost.example', flags)).toBe(false);
    expect(localPlaytest('127.0.0.1', new URLSearchParams())).toBe(false);
    for (const [web, wx] of [[false, false], [true, true]]) {
        expect(example('ending=1', web, wx).state.phase).toBe('title');
        expect(example('practice=1', web, wx).state.phase).toBe('title');
    }
});

it('练习直达使用正式教学的第一手，不接触主卷进度', () => {
    const { state, storage } = example('practice=1');
    expect(state.practice).toBeTruthy();
    expect(state.phase).toBe('energy');
    expect(state.energyDice.map(die => die.value)).toEqual([6, 4, 1]);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
});

it.each(['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer'])('%s 能直接试招', id => {
    const { state, storage } = example('trial=' + id);
    expect(state.school.classId).toBe(id);
    expect(state.phase).toBe('energy');
    expect(storage.setItem).not.toHaveBeenCalled();
});

it('御剑术要等护体骰确定后才显示留骰点数', () => {
    const { state, game } = example('trial=swordMaster');
    const words = [];
    const ctx = new Proxy({ fillText: t => words.push(t) }, { get: (obj, key) => obj[key] ?? (() => {}) });
    game.turnSystem.useActiveSkill();
    drawActionStrip({ state, ctx }, state.ui.layout);
    expect(words).toContain('已蓄势·取消');
    expect(words).not.toContain('留 1 · 取消');
    ['goldenBell', 'subjugation', 'footwork'].forEach((slot, i) => game.turnSystem.assignDieToSlot('d' + (i + 1), slot));
    words.length = 0;
    drawActionStrip({ state, ctx }, state.ui.layout);
    expect(words).toContain('留 6 · 取消');
});

it('朝雾水关可从最后一剑结案并进入本案七局', () => {
    const { game, state, storage } = example('ending=1');
    const { turnSystem: rules } = game;
    expect(state).toMatchObject({ caseId: 1, levelIndex: 12, phase: 'energy', isBoss: true });
    expect(state.onStairs).toBe(true);
    expect(rules.autoAssignDice()).toBe(true);
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(rules.attackMonster('m1')).toBe(true);
    expect(game._checkExitTileArrival()).toBe(true);
    expect(state.archive).toMatchObject({ page: 3, after: 'victory' });
    game.journeys.proceed();
    game.journeys.showPicks();
    expect(state.archive.picks.ids).toHaveLength(7);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
});

it('月色印房从隔墙一手开始，没有命中或可反击的错觉', () => {
    const { state, game } = example('detour=1');
    expect(state).toMatchObject({ caseId: 48, levelIndex: 8, phase: 'energy' });
    expect(state.player).toMatchObject({ x: 1, y: 2, visualX: 1, visualY: 2 });
    expect(state.monsters.filter(m => m.hp > 0)).toMatchObject([{ name: '石将', x: 2, y: 4 }]);
    expect(game.turnSystem.getMonstersInRange()).toEqual([]);
    expect(state.threatPreview).toMatchObject({ stationary: true, predictedDamage: 0 });
    const words = [];
    const ctx = new Proxy({ fillText: t => words.push(t) }, {
        get: (obj, key) => obj[key] ?? (() => {})
    });
    const hint = () => {
        words.length = 0;
        drawActionStrip({ state, ctx }, state.ui.layout);
        return words.slice(-2);
    };
    expect(game.turnSystem.autoAssignDice()).toBe(true);
    expect(hint()).toEqual(['走金框绕墙，免伤', '到出剑处轻功 12→5']);
    game.beginAction();
    expect(hint()).toEqual(['点金框绕墙', '走完还差 5 轻功']);
});

it('最后两剑可改走证格。只提示，手选落点照常生效，走过才取证', () => {
    const { state, game, storage } = example('clue=1');
    const rules = game.turnSystem;
    const hint = () => evidenceTip(state, state.phase === 'energy' ? rules.allocationMoves : rules.getReachableTiles());
    expect(hint()).toBeNull();
    expect(rules.autoAssignDice()).toBe(true);
    const last = state.monsters[1];
    expect(hint()).toEqual({ action: '可先取证，再斩妖', reason: '走「证」耗3轻功 · 2剑清场' });
    expect(rules.plannedLanding).toBeNull();
    expect(state.evidence.taken).toBe(false);
    rules.setLandingPreview({ x: 3, y: 4 });
    expect(hint()).toBeNull();
    rules.setLandingPreview(state.evidence);
    expect(hint().action).toBe('走金框取证');
    rules.setLandingPreview(null);
    game.beginAction();
    expect(hint().reason).toBe('再点纸人2次，清场');
    expect(rules.attackMonster(last.id)).toBe(true);
    expect(hint().reason).toBe('再点纸人1次，清场');
    game.eventBus = null;
    expect(game.tryMoveTo(3, 5)).toBe(true);
    expect(state.evidence.taken).toBe(true);
    expect(hint()).toBeNull();
    expect(rules.attackMonster(last.id)).toBe(true);
    expect(last.hp).toBe(0);
    expect(storage.setItem).not.toHaveBeenCalled();
});

it('缺轻功、斩不尽、遮挡、检视、重访或其他妖物存活时不许诺同轮取证', () => {
    for (const change of [
        s => s.turn.footworkRemaining = 2, s => s.turn.subjugationRemaining = 3,
        s => s.turn.range = 2, s => s.monsters[0].hp = 1, s => s.revisit = {},
        s => s.animationManager = { animations: [{ fadingTarget: s.evidence }] },
        s => Object.assign(s.ui, { inspectedMonsterId: 'm2', inspectionUntil: Date.now() + 2000 }),
        s => s.player.isMoving = true, s => s.ui.draggingDiceId = 'd1',
        s => Object.assign(s.monsters[1], { x: 5, y: 2 })
    ]) {
        const { state } = example('clue=1');
        state.turnSystem.autoAssignDice();
        change(state);
        expect(evidenceTip(state, state.turnSystem.allocationMoves)).toBeNull();
    }
});

it('山魈岭保留攻守预伤，不显示切换按钮，下一手全1仍可脱身', () => {
    const { game, state, storage } = example('retreat=1');
    game.eventBus.on('FX_ADD', fx => {
        if (fx.type === 'player_move_step' || fx.type === 'monster_move_step') fx.onComplete();
    });
    const words = [];
    const ctx = new Proxy({ fillText: value => words.push(value) }, { get: (obj, key) => obj[key] ?? (() => {}) });
    function text() {
        words.length = 0;
        drawActionStrip({ state, ctx }, state.ui.layout);
        if (state.phase === 'adventurer') drawTurnSummary({ state, ctx }, state.ui.layout.diceTray);
        return words.join(' ');
    }
    const rules = state.turnSystem;
    expect(state.energyDice.map(d => d.value)).toEqual([6, 2, 5]);
    rules.autoAssignDice();
    expect(text()).toContain('守势 · 原地免伤');
    expect(text()).not.toContain('试进攻');
    rules.autoAssignDice();
    expect(text()).toContain('退一步仍损2 · 余3');
    expect(text()).not.toContain('换回守势');
    game.beginAction();
    expect(text()).toContain('留2轻功退一步');
    game.handleTileClick(3, 4);
    expect(text()).toContain('留2轻功退到新金框');
    game.handleTileClick(3, 2);
    expect(text()).toMatch(/仍损2，下回合可撤.*轻功骰1点也能脱身/);
    game.handleTileClick(4, 4);
    expect(rules.executeEndTurn()).toBe(true);
    state.rollEndTime = 0;
    rules.update();
    expect(state.player.hp).toBe(3);
    expect(state.energyDice.map(d => d.value)).toEqual([1, 1, 1]);
    rules.autoAssignDice();
    expect(rules.plannedLanding.threat.predictedDamage).toBe(0);
    expect(storage.setItem).not.toHaveBeenCalled();
});

it('一血僵局可先取消，确认后看广告回本层。奖励快照不复活，已用次数不返还', () => {
    const { game, state, storage } = example('barrier=1');
    state.rewardVideoAvailable = true;
    game.inputManager = { cancelTouch() {} };
    game.audioManager.setHidden = vi.fn();
    state.toastManager = { clear() {} };
    vi.spyOn(game, 'watchRewardVideo');
    const { rerollBtn, dialog } = state.ui.layout;
    const tap = ({ x, y, w, h }) => game.onPointerDown(x + w / 2, y + h / 2);
    expect(state.turn.barrier).toEqual({ max: 7, minimum: 8 });
    expect(state.canReroll).toBe(false);
    expect(state.canRetryBarrier).toBe(true);
    expect(hudLabels(state)).toContain('重试本层');
    expect(state.threatPreview.totalAttack).toBe(0);
    const words = [];
    const ctx = new Proxy({ fillText: t => words.push(t) }, { get: (obj, key) => obj[key] ?? (() => {}) });
    drawActionStrip({ state, ctx }, state.ui.layout);
    expect(words.slice(-2)).toEqual(['进退至少8轻功，最多7', '重投无解 · 可看广告重开']);
    tap(rerollBtn);
    expect(state.ui.dialog).toEqual({ kind: 'restart' });
    tap(dialog.cancel);
    expect(state.ui.dialog).toBeNull();
    expect(state.player.hp).toBe(1);
    Object.assign(state.checkpoint, { rerollUsed: true, reviveUsed: true, rewardTurn: captureRewardTurn(state, 'reroll') });
    tap(rerollBtn);
    tap(dialog.confirm);
    expect(state.phase).toBe('rolling');
    expect(state.turn).toMatchObject({ barrier: null, waitRounds: 0 });
    expect(state.levelIndex).toBe(7);
    expect(state.player).toMatchObject({ hp: 4, baseAttack: 2, class: 'swordMaster' });
    expect(state.checkpoint).toMatchObject({ rerollUsed: true, reviveUsed: true });
    expect(state.checkpoint.rewardTurn).toBeUndefined();
    expect(state.monsters.map(m => m.hp)).toEqual([5, 5]);
    expect(game.watchRewardVideo).toHaveBeenCalledOnce();
    expect(storage.setItem).not.toHaveBeenCalled();
});

it.each([5, 9, 11])('第 %i 层前只提示本案未收的下一件旁证，不写入正式存档', floor => {
    const { state, storage, game } = example('question=6&floor=' + floor);
    expect(state.phase).toBe(floor === 11 ? 'between_levels' : 'story');
    const question = nextEvidenceQuestion(state);
    expect(question).toMatch(/？$/u);
    const item = state.book.cases[6];
    const index = state.nextLevel.evidence.index;
    if (floor !== 11) {
        const arc = state.archive;
        arc.page--;
        expect(nextEvidenceQuestion(state)).toBe('');
        arc.page++;
        game.journeys.proceed();
    }
    expect(state.phase).toBe('between_levels');
    expect(nextEvidenceQuestion(state)).toBe(question);
    item.read--;
    expect(nextEvidenceQuestion(state)).toBe('');
    item.read++;
    item.evidence = 1 << index;
    expect(nextEvidenceQuestion(state)).toBe('');
    item.evidence = 0;
    game.applyBetweenLevelChoice('upg_attack');
    expect(state.levelIndex).toBe(floor);
    expect(state.evidence.index).toBe(index);
    expect(nextEvidenceQuestion(state)).toBe('');
    expect(storage.setItem).not.toHaveBeenCalled();
});

it('七灯试玩只在本地调试临时解开本案七题', () => {
    const { game, state, storage } = example('seven=1');
    expect(state.phase).toBe('story');
    expect(state.archive.picks).toMatchObject({ caseId: 1, done: 7, next: null });
    expect(Object.keys(state.book.solved)).toHaveLength(7);
    game.journeys.playPick(392);
    expect(state.riddle.id).toBe(392);
    for (const fn of Object.values(storage)) expect(fn).not.toHaveBeenCalled();
    expect(example('seven=49').state.phase).toBe('title');
    expect(example('seven=1', true, true).state.phase).toBe('title');
    expect(example('seven=1', false).state.phase).toBe('title');
});

it('同局两派与画角预览只在本地调试可直达，未选的式不代破', () => {
    const { state, storage } = example('pair=1&trial=maoshanDaoist');
    expect(state.school).toMatchObject({ pairId: 1, classId: 'maoshanDaoist', guide: false });
    expect(state.energyDice.map(d => d.value)).toEqual([6, 2, 1]);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(example('pair=1&trial=geomancer').state.ui.dialog.page).toBe(1);
    const test = example('reader=7');
    expect(test.state.ui.dialog.reader).toBe(1);
    expect(Object.keys(test.state.schoolProgress.solved)).toEqual(['7']);
    expect(test.storage.setItem).not.toHaveBeenCalled();
    expect(example('reader=all').state.ui.dialog.missing).toBeNull();
    expect(example('reader=13').state.ui.dialog.page).toBe(13);
    for (const [page, missing] of [[12, 13], [24, 1]]) {
        const part = example(`reader=${page}&solved=1`);
        expect(part.state.ui.dialog).toMatchObject({ complete: true, missing, cleared: 24, page });
        expect(Object.keys(part.state.schoolProgress.solved)).toHaveLength(12);
        expect(part.storage.setItem).not.toHaveBeenCalled();
    }
    expect(example('pair=24&trial=geomancer').state.school.rolls).toHaveLength(4);
    for (const p of ['reader=0', 'reader=25', 'reader=none', 'pair=0']) expect(example(p).state.ui.dialog).toBeFalsy();
    expect(example('reader=all', false).state.schoolProgress).toBeFalsy();
    expect(example('reader=all', true, true).state.schoolProgress).toBeFalsy();
});

it('分击试玩可直接左右出剑或结束回合，重开基准是三道行与原强化，调试不落盘', () => {
    const { game, state, storage } = example('battle=1');
    expect(state.checkpoint).toMatchObject({ hp: 3, levelIndex: 2, baseAttack: 2, battle: { hp: 1 } });
    expect(state.threatPreview.predictedDamage).toBeGreaterThanOrEqual(1);
    expect(game.turnSystem.allocationIssue).toBeFalsy();
    expect(game.turnSystem.getMonstersInRange()).toHaveLength(2);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(example('battle=1', false).state.phase).toBe('title');
});

it('枯骨林隔墙不能互攻，预告和实际合击都从绕墙后的落点发出', () => {
    const { game, state, storage } = example('shadow=1');
    const rules = game.turnSystem;
    const toast = vi.fn();
    game.eventBus.on('TOAST_SHOW', toast);
    expect(state.threatPreview).toMatchObject({
        stationary: false, totalAttack: 5, defense: 5, predictedDamage: 1,
        attackers: [{ id: 'm1', fromX: 0, fromY: 1, toX: 1, toY: 1 }]
    });
    game.handleTileClick(0, 1);
    expect(state.phase).toBe('energy');
    expect(state.turn.subjugationRemaining).toBe(3);
    expect(state.ui.dialog).toBeNull();
    expect(toast).not.toHaveBeenCalled();
    game.endTurn();
    expect(state.ui.dialog.kind).toBe('lethal');
    const lines = [];
    const ctx = new Proxy({ fillText: text => lines.push(text) }, { get: (obj, key) => obj[key] ?? (() => {}) });
    drawDialog({ state, ctx }, state.ui.layout.dialog);
    expect(lines.join(' ')).toContain('飞头蛮兵会绕墙出手');
    game.eventBus.on('FX_ADD', fx => {
        if (fx.type === 'monster_move_step') fx.onComplete();
    });
    game.confirmDialog();
    expect(state.monsters[0]).toMatchObject({ x: 1, y: 1 });
    expect(state.player.hp).toBe(0);
    expect(state.lastHit).toMatchObject({ damage: 1, attack: 5, defense: 5 });
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(example('shadow=1', false).state.phase).toBe('title');
    expect(example('shadow=1', true, true).state.phase).toBe('title');
});

it('枯骨林上移一格，走出阴影就能斩最后一只飞头，反击随之消失', () => {
    const { game, state, storage } = example('shadow=1');
    const rules = game.turnSystem;
    expect(rules.getMonstersInRange()).toEqual([]);
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(rules.spendFootwork(rules.findPathTo(2, 1).cost)).toBe(true);
    state.player.y = 1;
    rules.updateMonsterIntents();
    expect(rules.getMonstersInRange()).toEqual([state.monsters[0]]);
    expect(rules.attackMonster('m1')).toBe(true);
    expect(state.threatPreview.totalAttack).toBe(0);
    expect(storage.setItem).not.toHaveBeenCalled();
});
