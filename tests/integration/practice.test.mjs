// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { AnimationManager } from '../../js/AnimationManager.js';
import { drawChapterUnfurlBanner } from '../../js/render/ScreenOverlays.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { actForLevel, GameConfig } from '../../js/GameConfig.js';
import { GameState } from '../../js/GameState.js';
import { InputManager } from '../../js/InputManager.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { EventBus } from '../../js/core/EventBus.js';
import { captureFloor, loadFloor } from '../../js/FloorCheckpoint.js';
import { practiceAllows, practiceHint } from '../../js/Practice.js';
import { drawPracticeEnd, drawPracticeFocus } from '../../js/render/PracticeOverlay.js';
import { schoolHint } from '../../js/render/SchoolGuide.js';
import { Renderer } from '../../js/render/Renderer.js';

const record = { bestFloor: 7, victories: 0, clearedClasses: [], fastestTurns: null };

function savedFloor() {
    const previous = new GameState();
    Object.assign(previous.player, {
        class: 'geomancer', hp: 4, baseSpeed: 1, baseAttack: 2, baseDefense: 2, baseRange: 2
    });
    previous.stats.turnsTaken = 16;
    previous.stats.monstersSlain = 4;
    return { ...captureFloor(previous, 3), reviveUsed: true };
}

function tile(x, y) {
    const { GRID_OFFSET_X, GRID_OFFSET_Y, TILE_SIZE } = GameConfig;
    return { x: GRID_OFFSET_X + x * TILE_SIZE, y: GRID_OFFSET_Y + y * TILE_SIZE, w: TILE_SIZE, h: TILE_SIZE };
}

// 复用正式布局、输入派发、回合和动画队列。只替代画面、音频、时钟与存储介质。
function setup(saved = null) {
    const values = new Map([['rsep_best_record_v1', JSON.stringify(record)]]);
    if (saved) values.set('rsep_floor_v1', JSON.stringify(saved));
    vi.stubGlobal('localStorage', {
        getItem: key => values.get(key),
        setItem: vi.fn((key, value) => values.set(key, value)),
        removeItem: vi.fn(key => values.delete(key))
    });
    const game = Object.create(Main.prototype);
    const state = new GameState();
    game.gameState = state;
    state.checkpoint = loadFloor(state.player.maxHp);
    state.bestRecord = game.loadBestRecord();
    state.ui.classSelectionIndex = 3;
    state.rewardVideoAvailable = true;
    game.rewardedVideo = { show: vi.fn() };
    game.eventBus = new EventBus();
    state.animationManager = new AnimationManager(game.eventBus);
    game.turnSystem = state.turnSystem = new TurnSystem(state, game.eventBus);
    game.inputManager = new InputManager({}, game);
    game.spriteAnimationManager = {
        spriteCache: new Map(), clearAllAnimations: vi.fn(), playAnimation: vi.fn(), update: vi.fn()
    };
    game.audioManager = { play: vi.fn(), setTheme: vi.fn(), unlock: vi.fn(), setHidden: vi.fn() };
    game._requestAnimationFrame = vi.fn();
    state.phase = 'title';
    game.playArea = { left: 0, top: 97, width: 390, height: 713 };
    game.updateViewport();
    game.updateUiLayout();

    function tick(ms) {
        vi.advanceTimersByTime(ms);
        game.loop();
    }
    function contact(type, rect) {
        const { scale, offsetX, offsetY } = game.viewport;
        const x = Math.round(offsetX + (rect.x + rect.w / 2) * scale);
        const y = Math.round(offsetY + (rect.y + rect.h / 2) * scale);
        game.inputManager.handleTouch({ changedTouches: [{ identifier: 0, x, y }] }, type);
    }
    function tap(rect) {
        contact('touchstart', rect);
        contact('touchend', rect);
    }
    function drag(die, slot) {
        contact('touchstart', die);
        contact('touchmove', slot);
        contact('touchend', slot);
    }
    function expectProgressUntouched() {
        expect(state.checkpoint).toEqual(saved);
        expect(loadFloor(state.player.maxHp)).toEqual(saved);
        expect(state.bestRecord).toEqual(record);
        expect(game.loadBestRecord()).toEqual(record);
        for (const [key] of localStorage.setItem.mock.calls) expect(key).toBe('rsep_practice_v1');
        expect(localStorage.removeItem).not.toHaveBeenCalled();
        expect(game.rewardedVideo.show).not.toHaveBeenCalled();
    }
    return { game, state, tick, tap, drag, contact, expectProgressUntouched };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

function prepareFirstMove({ state, tap, drag, tick }) {
    tap(state.ui.layout.titleScreen.practiceBtn);
    expect(state.phase).toBe('rolling');
    tick(600);
    const { dice, slots } = state.ui.layout;
    expect(practiceHint(state).target).toBe('drag:d1');
    tap(dice.d1);
    expect(state.ui.selectedDiceId).toBe('d1');
    tap(slots.goldenBell);
    drag(dice.d2, slots.subjugation);
    tap(dice.d3);
    tap(slots.footwork);
    expect(state.energyDice.map(die => die.assignedTo)).toEqual(['goldenBell', 'subjugation', 'footwork']);
}

function startFirstMove(session) {
    prepareFirstMove(session);
    const { state, tap } = session;
    const { primaryButton } = state.ui.layout;
    tap(primaryButton);
    expect(state.phase).toBe('energy');
    tap(tile(0, 4));
    expect(state.threatPreview.predictedDamage).toBe(1);
    expect(state.turnSystem.plannedLanding.threat.predictedDamage).toBe(0);
    tap(primaryButton);
    expect(state.selectedTile).toMatchObject({ x: 0, y: 4 });
    expect(state.player.y).toBe(5);
    tap(tile(1, 5));
    expect(state.player.x).toBe(0);
    expect(state.turn.footworkRemaining).toBe(2);
    tap(tile(0, 4));
    expect(state.player.isMoving).toBe(true);
}

function endRound({ state, tap, tick }) {
    tick(400);
    expect(state.player.isMoving).toBe(false);
    tap(state.ui.layout.primaryButton);
    advanceMonsters(state, tick);
}

function advanceMonsters(state, tick) {
    expect(state.phase).toBe('monster_move');
    for (const monster of state.monsters) {
        const move = state.animationManager.animations.find(anim => anim.type === 'monster_move_step');
        expect(move).toBeDefined();
        tick(move.duration);
        expect(monster.visualX).toBe(monster.x);
    }
    expect(state.phase).toBe('rolling');
    tick(600);
    expect(state.phase).toBe('energy');
}

function startThirdRound(session) {
    const { state, tap, tick } = session;
    startFirstMove(session);
    endRound(session);
    expect(state.player.hp).toBe(6);
    const { autoAssignBtn, primaryButton } = state.ui.layout;
    tap(autoAssignBtn);
    tap(primaryButton);
    tap(tile(0, 3));
    tick(200);
    tap(tile(2, 1));
    expect(state.monsters[0].hp).toBe(1);
    endRound(session);
    expect(state.player.hp).toBe(5);
}

function finishPractice(session) {
    const { state, tap, tick, drag } = session;
    startThirdRound(session);
    const { primaryButton, dice, slots } = state.ui.layout;
    drag(dice.d3, slots.footwork);
    drag(dice.d2, slots.subjugation);
    drag(dice.d1, slots.goldenBell);
    tap(primaryButton);
    tap(tile(0, 2));
    tick(200);
    expect(state.threatPreview.predictedDamage).toBe(1);
    tap(tile(2, 0));
    expect(state.stats).toMatchObject({ turnsTaken: 3, monstersSlain: 1, totalDamageDealt: 2 });
    expect(state.threatPreview.predictedDamage).toBe(0);
    expect(state.practice.finishedAt).toBe(Date.now());
    expect(localStorage.getItem('rsep_practice_v1')).toBe('1');
    tick(519);
    tap(state.ui.layout.practiceEnd.continueBtn);
    expect(state.practice).toBeTruthy();
    tick(1);
}

describe('入层卷轴与战棋命中', () => {
    function chapter() {
        const session = setup();
        const { game, state } = session;
        state.debug = true;
        Object.assign(state.player, {
            class: 'swordMaster', baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2
        });
        game.loadLevel(LevelData[0]);
        const rules = game.turnSystem;
        rules.rollEnergyDice(false, [4, 6, 1]);
        state.phase = 'energy';
        ['footwork', 'subjugation', 'goldenBell'].forEach((slot, i) => rules.assignDieToSlot('d' + (i + 1), slot));
        game.beginAction();
        const ctx = new Proxy({}, { get: (obj, key) => obj[key] ?? (() => {}) });
        state.ui.chapterBannerUntil = Date.now() + 1000;
        const draw = (offsetY = 0) => drawChapterUnfurlBanner({ state, ctx, viewport: { offsetY, width: 390, height: 844 } });
        return { ...session, draw };
    }

    it.each(['点击合卷', '按下后卷轴淡出'])('%s 不会走入被遮挡的青格，重新点格才移动', path => {
        const { game, state, draw, contact, tap } = chapter();
        draw();
        expect(game.getTouchTarget(125, 530)).toBe('foldChapter');
        contact('touchstart', tile(0, 3));
        if (path === '按下后卷轴淡出') {
            vi.advanceTimersByTime(1001);
            draw();
        }
        contact('touchend', tile(0, 3));
        expect(state.player).toMatchObject({ x: 0, y: 5 });
        expect(state.turn.footworkTotal).toBe(5);
        expect(game.getTouchTarget(125, 530)).not.toBe('foldChapter');
        tap(tile(0, 3));
        expect(state.player).toMatchObject({ x: 0, y: 3 });
    });

    it('短屏按卷轴实绘高度保护插画，长屏在外框画山景时不遮挡额外一排棋格', () => {
        const { state, game, draw } = chapter();
        state.imageLoader = { getSingleImage: () => ({ image: { width: 600, height: 160 }, act: actForLevel(1) }) };
        draw();
        expect(game.getTouchTarget(125, 330)).toBe('foldChapter');
        draw(75);
        expect(game.getTouchTarget(125, 330)).not.toBe('foldChapter');
        expect(game.getTouchTarget(125, 530)).toBe('foldChapter');
    });
});

describe('三回合练习与正式进度隔离', () => {
    it.each(['123', '132', '213', '231', '312', '321'])('第三回合配成 %s 时，沿提示拿起再松手，最多互换两次完成', order => {
        const session = setup();
        startThirdRound(session);
        const { game, state, contact } = session;
        const { slots } = state.ui.layout;
        ['footwork', 'subjugation', 'goldenBell'].forEach((slot, i) => game.turnSystem.assignDieToSlot('d' + order[i], slot));
        for (let n = 0; n < 2 && practiceHint(state).target !== 'begin'; n++) {
            const before = practiceHint(state);
            const source = before.target.slice(5);
            expect(before.reason).toContain('按住');
            contact('touchstart', slots[source]);
            const next = practiceHint(state);
            const destination = next.target.slice(5);
            expect(next.action).toContain('松手');
            expect(destination).not.toBe(source);
            contact('touchmove', slots[destination]);
            contact('touchend', slots[destination]);
        }
        expect(practiceHint(state).target).toBe('begin');
    });

    it.each(['touch', 'key'])('第二回合一步接剑 %s 只能选金框妖物，落地后结算', input => {
        const session = setup(savedFloor());
        const { state, tap, tick, expectProgressUntouched } = session;
        startFirstMove(session);
        endRound(session);
        tap(state.ui.layout.autoAssignBtn);
        tap(state.ui.layout.primaryButton);
        tap(tile(0, 3));
        expect(state.player.isMoving).toBe(true);
        if (input === 'key') session.game.handleKeyDown({ key: 'Enter', preventDefault() {} });
        else tap(tile(2, 1));
        expect(practiceHint(state, true)).toMatchObject({ target: null, action: '已锁定蝎子，落地出剑' });
        expect(state.monsters[0].hp).toBe(2);
        tick(160);
        expect(state.monsters[0].hp).toBe(1);
        expect(state.monsters[1].hp).toBeGreaterThan(0);
        expect(practiceHint(state).target).toBe('end');
        tap(state.ui.layout.topButtons.menu);
        expect(state.phase).toBe('title');
        expectProgressUntouched();
    });
    it('首轮先说明合击来源，选骰后再解释免伤门槛，下一颗骰子才讲破防', () => {
        const { game, state, tick } = setup();
        game.startPractice();
        tick(600);
        expect(practiceHint(state)).toMatchObject({
            action: '点选 6 点骰', reason: expect.stringMatching(/两只蝎子.*合击 4 \+ 4 = 8/)
        });
        expect(state.threatPreview.totalAttack).toBe(8);
        expect(practiceAllows(state, 'auto')).toBe(false);
        state.ui.selectedDiceId = 'd1';
        expect(practiceHint(state)).toMatchObject({
            action: '将 6 点放入「护体」', reason: '护体高过妖物合击才免伤，相等仍扣 1 点道行'
        });
        state.ui.selectedDiceId = null;
        expect(game.turnSystem.assignDieToSlot('d1', 'goldenBell')).toBe(true);
        expect(practiceHint(state)).toMatchObject({
            action: '点选 4 点骰', reason: expect.stringMatching(/盾牌.*4.*每剑耗 4 点降伏/)
        });
    });

    it('配齐才同时标出两格。预演可以取消或改选，只有免伤格能拔剑', () => {
        const session = setup(savedFloor());
        const { state, tap, expectProgressUntouched } = session;
        prepareFirstMove(session);
        const { primaryButton, topButtons } = state.ui.layout;
        const { turnSystem } = state;
        const above = tile(0, 4);
        const right = tile(1, 5);
        const corners = [];
        const ctx = new Proxy({
            beginPath() { corners.length = 0; },
            moveTo(x, y) { corners.push({ x, y }); }
        }, { get: (obj, key) => obj[key] ?? (() => {}) });
        const renderer = { state, ctx };
        const focused = rect => corners.some(p => p.x >= rect.x && p.x <= rect.x + rect.w
            && p.y >= rect.y && p.y <= rect.y + rect.h);
        const hint = practiceHint(state);
        expect(hint.target).toBe('preview');
        expect(hint.action).toMatch(/青格.*免伤/);
        expect(hint.action).not.toMatch(/上方|右方|↑|→/);
        expect(practiceHint(state, true).action).toMatch(/↑.*→/);
        drawPracticeFocus(renderer, hint);
        expect([focused(above), focused(right)]).toEqual([true, true]);
        tap(right);
        expect(turnSystem.plannedLanding.threat).toMatchObject({ totalAttack: 8, defense: 7, predictedDamage: 1 });
        expect(practiceHint(state).reason).toMatch(/合击 8.*护体 7.*损 1/);
        drawPracticeFocus(renderer, practiceHint(state));
        expect([focused(above), focused(right)]).toEqual([true, false]);
        tap(primaryButton);
        expect(state.phase).toBe('energy');
        tap(right);
        expect(turnSystem.plannedLanding).toBeNull();
        tap(above);
        expect(turnSystem.plannedLanding.threat).toMatchObject({ totalAttack: 4, defense: 7, predictedDamage: 0 });
        expect(practiceAllows(state, 'begin')).toBe(true);
        tap(right);
        expect(practiceAllows(state, 'begin')).toBe(false);
        expect(state.player).toMatchObject({ x: 0, y: 5, hp: 6, isMoving: false });
        expect(state.stats.turnsTaken).toBe(1);
        tap(topButtons.menu);
        expect(state.phase).toBe('title');
        expect(turnSystem.plannedLanding).toBeNull();
        expect(localStorage.getItem('rsep_practice_v1')).toBeUndefined();
        expectProgressUntouched();
    });

    it('方向键也能比较和撤回。拔剑后只显示能走的格子，键盘可独立斩妖并回到原存档', () => {
        const { game, state, tick, expectProgressUntouched } = setup(savedFloor());
        const press = (...keys) => keys.forEach(key => game.handleKeyDown({ key, preventDefault() {} }));
        press('t');
        tick(600);
        press('1', 'e', '2', 'w', 'ArrowUp');
        expect(state.turnSystem.plannedLanding).toBeNull();
        press('3', 'q', 'ArrowRight', 'Enter');
        expect(state.phase).toBe('energy');
        expect(state.turnSystem.plannedLanding.threat.predictedDamage).toBe(1);
        press('ArrowUp', 'ArrowUp');
        expect(state.turnSystem.plannedLanding).toBeNull();
        press('ArrowUp', 'Enter', 'ArrowRight');
        expect(state.player.isMoving).toBe(false);
        const ctx = new Proxy({}, { get: () => () => {} });
        const moves = Renderer.prototype.drawReachableTiles.call({ state, ctx });
        expect(moves).toMatchObject([{ x: 0, y: 4, cost: 2 }]);
        press('ArrowUp');
        tick(400);
        press(' ');
        advanceMonsters(state, tick);
        press('a', 'Enter', 'ArrowUp');
        tick(400);
        expect(practiceHint(state, true).action).toContain('Enter');
        press('Enter');
        expect(state.monsters[0].hp).toBe(1);
        press('Enter');
        advanceMonsters(state, tick);
        press('1', 'e', '2', 'w', '3', 'q', 'Enter', 'ArrowUp');
        tick(400);
        press(' ');
        expect(state.practice.finishedAt).toBe(Date.now());
        expect(state.stats).toMatchObject({ turnsTaken: 3, monstersSlain: 1, totalDamageDealt: 2 });
        expect(state.player.hp).toBe(5);
        tick(520);
        press('Enter');
        expect(state.phase).toBe('title');
        expectProgressUntouched();
    });

    it('第三回合先自己配骰，配错能看懂缺口，也可求助后继续', () => {
        const session = setup(savedFloor());
        const { game, state, expectProgressUntouched } = session;
        startThirdRound(session);
        expect(practiceHint(state).target).toBe('tray');
        expect(practiceAllows(state, 'auto')).toBe(true);
        const rules = game.turnSystem;
        rules.assignDieToSlot('d1', 'subjugation');
        rules.assignDieToSlot('d2', 'goldenBell');
        rules.assignDieToSlot('d3', 'footwork');
        expect(practiceHint(state)).toMatchObject({ target: 'slot:subjugation', action: expect.stringContaining('差 1') });
        expect(practiceHint(state).action).toContain('斩后合击 4');
        expect(practiceHint(state).reason).toMatch(/降伏.*4.*拖到护体/);
        expect(practiceAllows(state, 'begin')).toBe(false);
        expect(rules.autoAssignDice()).toBe(true);
        expect(state.turn).toMatchObject({ footworkTotal: 2, subjugationTotal: 4, goldenBellTotal: 5 });
        expect(state.threatPreview).toMatchObject({ totalAttack: 8, predictedDamage: 1 });
        expect(practiceHint(state).reason).toMatch(/斩后.*4.*护体 5.*免伤/);
        expect(practiceHint(state).target).toBe('begin');
        expect(practiceAllows(state, 'auto')).toBe(false);
        game.beginAction();
        expect(state.phase).toBe('adventurer');
        game.exitPractice();
        expectProgressUntouched();
    });

    it('终击后结算面板保留合击变化与免伤原因，直到玩家确认', () => {
        const session = setup();
        const { state, tick } = session;
        finishPractice(session);
        tick(3000);
        const lines = [];
        const ctx = new Proxy({ fillText: line => lines.push(line) }, { get: (obj, key) => obj[key] ?? (() => {}) });
        drawPracticeEnd({ state, ctx });
        const message = lines.join('\n');
        expect(message).toMatch(/合击.*8.*4/);
        expect(message).toMatch(/护体 5.*免伤/);
        expect(message).toMatch(/主卷.*拔剑.*有预伤/);
        expect(message).toContain('清场后点阶梯');
        expect(practiceAllows(state, 'end')).toBe(false);
    });

    it('只能从封面进入，首次完成可直接选派开局', () => {
        const session = setup();
        const { game, state, tap, expectProgressUntouched } = session;
        finishPractice(session);
        tap(state.ui.layout.practiceEnd.continueBtn);
        expect(state.phase).toBe('class_selection');
        expect(state.practice).toBeNull();
        expectProgressUntouched();
        game.startPractice();
        expect(state.phase).toBe('class_selection');
        tap(state.ui.layout.classSelection.confirmBtn);
        expect(loadFloor(6)).toMatchObject({ levelIndex: 1, stats: { turnsTaken: 0 } });
    });

    it('已有存档完成后返回封面，能继续旧门派和强化，广告消耗也保留', () => {
        const session = setup(savedFloor());
        const { state, tap, tick, expectProgressUntouched } = session;
        finishPractice(session);
        tap(state.ui.layout.practiceEnd.continueBtn);
        expect(state.phase).toBe('title');
        expect(state.practice).toBeNull();
        expectProgressUntouched();
        tap(state.ui.layout.titleScreen.continueBtn);
        tick(600);
        expect(state.levelIndex).toBe(3);
        expect(state.player).toMatchObject({ class: 'geomancer', hp: 4, baseAttack: 2, baseDefense: 2 });
        expect(state.stats).toMatchObject({ turnsTaken: 17, monstersSlain: 4 });
        expect(state.canReroll).toBe(true);
        expect(state.checkpoint.reviveUsed).toBe(true);
    });

    it('重练清除首杀和移动，仍能安全退出到原存档', () => {
        const session = setup(savedFloor());
        const { state, tap, tick, expectProgressUntouched } = session;
        finishPractice(session);
        tap(state.ui.layout.practiceEnd.retryBtn);
        tick(600);
        expect(state.practice.finishedAt).toBeNull();
        expect(state.stats).toMatchObject({ turnsTaken: 1, monstersSlain: 0 });
        expect(state.player).toMatchObject({ hp: 6, x: 0, y: 5 });
        expect(state.monsters[0].hp).toBe(2);
        tap(state.ui.layout.topButtons.menu);
        expect(state.phase).toBe('title');
        expectProgressUntouched();
    });

    it('错误放骰、秘术、广告和遮罩下的点击均不会改变首步教学', () => {
        const { game, state, tap, drag, tick, expectProgressUntouched } = setup(savedFloor());
        game.startPractice();
        tick(600);
        const { dice, slots, autoAssignBtn, skillButton, rerollBtn, topButtons, helpModal } = state.ui.layout;
        const { x, y, w, h } = state.ui.layout.exitPractice;
        expect(game.getTouchTarget(Math.round(x + w / 2), Math.round(y + h / 2))).toBeNull();
        tap(autoAssignBtn);
        tap(skillButton);
        tap(rerollBtn);
        tap(dice.d2);
        expect(state.ui.selectedDiceId).toBeNull();
        drag(dice.d1, slots.footwork);
        tap(topButtons.help);
        expect(state.ui.showHelpModal).toBe(true);
        tap(dice.d1);
        expect(state.ui.selectedDiceId).toBeNull();
        tap(helpModal.closeBtn);
        expect(state.ui.showHelpModal).toBe(false);
        expect(state.energyDice.every(die => die.assignedTo === null)).toBe(true);
        expect(practiceHint(state).target).toBe('drag:d1');
        expect(state.swordMasterArmed).toBe(false);
        expect(state.ui.dialog).toBeNull();
        tap(topButtons.menu);
        expect(state.phase).toBe('title');
        expectProgressUntouched();
    });

    it('第二回合配错后可重新调整，未达到破防要求前无法锁定', () => {
        const session = setup();
        const { state, tap, drag } = session;
        startFirstMove(session);
        endRound(session);
        expect(practiceHint(state).action).toContain('试配一次');
        expect(practiceHint(state).reason).toMatch(/合击 8.*护体 6.*损 1/);
        const { dice, slots, primaryButton } = state.ui.layout;
        drag(dice.d1, slots.goldenBell);
        drag(dice.d2, slots.footwork);
        drag(dice.d3, slots.subjugation);
        expect(state.turn.subjugationTotal).toBe(2);
        expect(practiceHint(state)).toMatchObject({ target: 'slot:footwork', action: expect.stringContaining('差 2') });
        tap(primaryButton);
        expect(state.phase).toBe('energy');
        drag(slots.footwork, slots.subjugation);
        expect(state.turn.subjugationTotal).toBe(4);
        tap(primaryButton);
        expect(state.phase).toBe('adventurer');
    });

    it.each(['rolling', 'moving', 'monster_move'])('在 %s 中途退出，旧动画不会进入正式局', phase => {
        const session = setup(savedFloor());
        const { state, tap, tick, expectProgressUntouched } = session;
        if (phase === 'rolling') tap(state.ui.layout.titleScreen.practiceBtn);
        else startFirstMove(session);
        if (phase === 'monster_move') {
            tick(400);
            tap(state.ui.layout.primaryButton);
            expect(state.phase).toBe('monster_move');
        }
        tap(state.ui.layout.topButtons.menu);
        tick(1500);
        expect(state.phase).toBe('title');
        expect(state.animationManager.animations).toEqual([]);
        expect(state.ui.classSelectionIndex).toBe(3);
        expectProgressUntouched();
    });
});

describe('四门试招与主卷隔离', () => {
    function trial(id, saved = savedFloor()) {
        const session = setup(saved);
        const { state, tap, tick } = session;
        tap(state.checkpoint ? state.ui.layout.titleScreen.newBtn : state.ui.layout.titleScreen.startBtn);
        const { icons, trialBtn, confirmBtn } = state.ui.layout.classSelection;
        expect(trialBtn.x + trialBtn.w).toBeLessThan(confirmBtn.x);
        tap(icons[id]);
        tap(trialBtn);
        expect(state.school.classId).toBe(id);
        expect(state.canTravel || state.canReroll || state.canRevive).toBe(false);
        tick(610);
        return session;
    }

    it('进入、重试、切后台和退出均保留原局，正式选择仍先确认替换', () => {
        const { game, tap, state, tick, expectProgressUntouched } = trial('geomancer');
        expect(schoolHint(state).target).toBe('skill');
        tap(state.ui.layout.exitPractice);
        expect(schoolHint(state)).toBeNull();
        tap(state.ui.layout.skillButton);
        tick(460);
        expect(state.energyDice.map(d => d.value)).toEqual([1, 5, 2]);
        tap(state.ui.layout.autoAssignBtn);
        tick(620);
        expect(state.school.guide).toBe(false);
        expect(state.energyDice.map(d => d.value)).toEqual([4, 2, 1]);
        game.setHidden(true);
        game.setHidden(false);
        tap(state.ui.layout.topButtons.menu);
        expect(state.school).toBeNull();
        expect(state.phase).toBe('class_selection');
        expect(state.practiceSeen).toBe(false);
        tap(state.ui.layout.classSelection.confirmBtn);
        expect(state.ui.dialog.kind).toBe('replace');
        tap(state.ui.layout.dialog.cancel);
        expectProgressUntouched();
    });

    it('金骰随收剑留下，最后一剑后等待结算，换派时不会写入战绩', () => {
        const { tap, drag, state, tick, expectProgressUntouched } = trial('swordMaster');
        const { skillButton, dice, slots, primaryButton, practiceEnd } = state.ui.layout;
        expect(schoolHint(state).target).toBe('skill');
        tap(skillButton);
        drag(dice.d1, slots.goldenBell);
        drag(dice.d2, slots.subjugation);
        drag(dice.d3, slots.footwork);
        expect(schoolHint(state).target).toBe('begin');
        tap(primaryButton);
        expect(schoolHint(state).target).toBe('tile:0,3');
        tap(tile(0, 3));
        tick(500);
        expect(schoolHint(state).target).toBe('end');
        tap(primaryButton);
        tick(700);
        tick(700);
        expect(state.energyDice[0]).toMatchObject({ isSaved: true, value: 6 });
        drag(dice.d1, slots.subjugation);
        drag(dice.d2, slots.footwork);
        drag(dice.d3, slots.goldenBell);
        tap(primaryButton);
        expect(schoolHint(state).target).toBe('tile:2,5');
        tap(tile(2, 5));
        expect(state.phase).toBe('school_win');
        tap(practiceEnd.continueBtn);
        expect(state.phase).toBe('school_win');
        tick(600);
        tap(practiceEnd.continueBtn);
        expect(state.phase).toBe('class_selection');
        expectProgressUntouched();
        expect(localStorage.setItem).not.toHaveBeenCalled();
    });

    it('刑天的燃血仍有确认与取消，退出后下一次按 T 能重进', () => {
        const { game, state, tap, tick, expectProgressUntouched } = trial('xingtianWarrior', null);
        const { skillButton, dialog } = state.ui.layout;
        tap(skillButton);
        expect(state.ui.dialog.kind).toBe('blood');
        tap(dialog.cancel);
        expect(state.player.hp).toBe(3);
        tap(skillButton);
        tap(dialog.confirm);
        tick(500);
        expect(state.player.hp).toBe(2);
        expect(state.energyDice.map(d => d.value)).toEqual([2, 3, 1]);
        const key = key => game.handleKeyDown({ key, preventDefault() {} });
        key('Escape');
        expectProgressUntouched();
        key('t');
        expect(state.school.classId).toBe('xingtianWarrior');
        expect(state.player.hp).toBe(3);
        key('Escape');
        expectProgressUntouched();
    });

    it('茅山从符箓面板可达一剑斩龙，重来后也可走两格再斩', () => {
        const { tap, drag, tick, state, expectProgressUntouched } = trial('maoshanDaoist');
        const { skillButton, dice, slots, dialog, primaryButton, practiceEnd } = state.ui.layout;
        tap(skillButton);
        expect(state.ui.dialog.kind).toBe('talisman');
        tap(dialog.talisman.rows[1]);
        expect(state.turn.range).toBe(5);
        drag(dice.d1, slots.subjugation);
        drag(dice.d3, slots.goldenBell);
        tap(primaryButton);
        expect(schoolHint(state).target).toBe('tile:5,0');
        tap(tile(5, 0));
        tick(600);
        tap(practiceEnd.retryBtn);
        tick(620);
        drag(dice.d3, slots.range);
        drag(dice.d1, slots.subjugation);
        drag(dice.d2, slots.footwork);
        expect(schoolHint(state).target).toBe('begin');
        tap(primaryButton);
        expect(schoolHint(state).target).toBe('tile:5,3');
        tap(tile(5, 3));
        tick(400);
        tick(400);
        tap(tile(5, 0));
        expect(state.phase).toBe('school_win');
        tick(600);
        tap(practiceEnd.continueBtn);
        expectProgressUntouched();
    });
});
