// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { AnimationManager } from '../../js/AnimationManager.js';
import { GameState } from '../../js/GameState.js';
import { InputManager } from '../../js/InputManager.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { setupLevel, setEnergyDice } from '../utils/test-helpers.mjs';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function battle(hero = 'swordMaster', screen = { width: 390, top: 97, height: 713 }) {
    const game = Object.create(Main.prototype);
    const state = game.gameState = new GameState();
    setupLevel(state, 1);
    Object.assign(state.player, { class: hero, baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2 });
    state.animationManager = new AnimationManager();
    game.spriteAnimationManager = {};
    game.audioManager = { play: vi.fn(), unlock: vi.fn() };
    game.turnSystem = state.turnSystem = new TurnSystem(state);
    setEnergyDice(state, [6, 4, 1]);
    game.turnSystem.autoAssignDice();
    game.playArea = { left: 0, ...screen };
    game.updateViewport();
    game.updateUiLayout();
    const input = game.inputManager = new InputManager({}, game);
    const { offsetX, offsetY, scale } = game.viewport;
    function contact(type, rect, dx = 0) {
        const x = Math.round(offsetX + (rect.x + (rect.w || 0) / 2) * scale) + dx;
        const y = Math.round(offsetY + (rect.y + (rect.h || 0) / 2) * scale);
        input.handleTouch({ changedTouches: [{ x, y, identifier: 0 }] }, type);
    }
    function tap(rect, dx) {
        contact('touchstart', rect, dx);
        contact('touchend', rect, dx);
    }
    return { game, state, tap, contact, layout: state.ui.layout };
}

describe('关闭遮罩后的第二次触点', () => {
    it.each(['class_selection', 'energy', 'adventurer'])('%s 连点秘典关闭键不误入画或结束回合', phase => {
        const { game, state, tap, layout } = battle();
        if (phase === 'adventurer') game.beginAction();
        if (phase === 'class_selection') state.phase = phase;
        game.selectClass = vi.fn();
        game.setHelp(true);
        vi.advanceTimersByTime(700);
        tap(layout.helpModal.closeBtn);
        expect(state.ui.showHelpModal).toBe(false);
        vi.advanceTimersByTime(150);
        tap(layout.helpModal.closeBtn, 9);
        expect(game.selectClass).not.toHaveBeenCalled();
        expect(state.phase).toBe(phase);
        expect(state.player.hp).toBe(6);
    });

    it.each([
        [{ width: 320, top: 60, height: 508 }, 14],
        [{ width: 390, top: 97, height: 713 }, 19]
    ])('秘典关闭键同一区域相隔超过 12 像素也不误收剑 %j', (screen, dx) => {
        const { game, state, tap, layout } = battle('swordMaster', screen);
        game.beginAction();
        vi.advanceTimersByTime(500);
        const close = layout.helpModal.closeBtn;
        const at = { x: 411, y: close.y + close.h / 2 };
        expect(game.getTouchTarget(at.x, at.y)).toBe('end');
        expect(state.threatPreview.predictedDamage).toBe(1);
        game.setHelp(true);
        expect(game.getTouchTarget(at.x, at.y)).toBe('closeHelp');
        tap(close);
        vi.advanceTimersByTime(105);
        tap(close, dx);
        expect(state.ui.showHelpModal).toBe(false);
        expect(state.phase).toBe('adventurer');
        expect(state.player.hp).toBe(6);
        // 下一次明确操作仍可立即移动到原计划的安全格。
        tap({ x: 125, y: 630 });
        expect(state.player.y).toBe(4);
    });

    it('取消致命收剑后再次轻点原处，不走进右格，仍可立即选择原定的免伤格', () => {
        const { game, state, tap, layout } = battle();
        state.player.hp = 1;
        game.beginAction();
        vi.advanceTimersByTime(500);
        game.endTurn();
        expect(state.ui.dialog?.kind).toBe('lethal');
        tap(layout.dialog.cancel);
        vi.advanceTimersByTime(100);
        tap(layout.dialog.cancel);
        expect(state.player).toMatchObject({ x: 0, y: 5, isMoving: false });
        expect(state.turn.footworkRemaining).toBe(2);
        tap({ x: 125, y: 630 });
        expect(state.player).toMatchObject({ x: 0, y: 4 });
    });

    it('取消广告重投的左下角下方是免费秘术，连点不消耗，主动改点秘术中心仍有效', () => {
        const { game, state, tap, layout } = battle('geomancer');
        state.debug = false;
        state.checkpointSaved = true;
        state.rewardVideoAvailable = true;
        state.checkpoint = { levelIndex: 1, hp: 6 };
        game.watchRewardVideo = vi.fn();
        tap(layout.rerollBtn);
        expect(state.ui.dialog?.kind).toBe('reroll');
        const corner = { x: 125, y: 800 };
        tap(corner);
        expect(state.ui.dialog).toBeNull();
        expect(game.getTouchTarget(corner.x, corner.y)).toBe('skill');
        vi.advanceTimersByTime(90);
        tap(corner);
        expect(state.levelSkillUsed).toBe(false);
        expect(game.watchRewardVideo).not.toHaveBeenCalled();
        tap(layout.skillButton);
        expect(state.levelSkillUsed).toBe(true);
    });

    it.each(['cancelLoading', 'abandonWait'])('%s 异步关闭后拦截同处短点，弹层未关闭时仍允许操作', async action => {
        const { game, state, tap } = battle('geomancer');
        const corner = { x: 125, y: 800 };
        const cancel = vi.fn().mockImplementationOnce(() => false).mockImplementation(() => {
            return Promise.resolve().then(() => game.closeDialog());
        });
        game.rewardedVideo = { [action]: cancel };
        state.ui.dialog = { kind: 'reroll', pending: true, waitAction: () => action };
        tap(corner);
        tap(corner);
        expect(cancel).toHaveBeenCalledTimes(2);
        await Promise.resolve();
        expect(state.ui.dialog).toBeNull();
        tap(corner);
        expect(state.levelSkillUsed).toBe(false);
    });

    it('合卷后落在关闭键之外或经过短暂间隔，均可正常结束回合', () => {
        for (const [delay, y] of [[80, 1230], [250, 1168]]) {
            const { game, state, tap, layout } = battle();
            game.setHelp(true);
            tap(layout.helpModal.closeBtn);
            vi.advanceTimersByTime(delay);
            tap({ x: 414, y });
            expect(state.phase).toBe('rolling');
            expect(state.player.hp).toBe(5);
        }
    });

    it('同处直接按住妖物仍能检视，之后两次短点可连斩', () => {
        const { game, state, tap, contact, layout } = battle();
        const monster = state.monsters[0];
        Object.assign(monster, { x: 1, y: 5, defense: 2 });
        game.beginAction();
        game.showDialog('leave');
        tap(layout.dialog.cancel);
        contact('touchstart', layout.dialog.cancel);
        vi.advanceTimersByTime(460);
        expect(state.ui.inspectedMonsterId).toBe(monster.id);
        contact('touchend', layout.dialog.cancel);
        expect(monster.hp).toBe(2);
        tap(layout.dialog.cancel);
        tap(layout.dialog.cancel);
        expect(monster.hp).toBe(0);
    });

    it('秘典按钮上沿与属性槽相叠，合卷后有意拖骰仍能互换', () => {
        const { game, state, tap, contact, layout } = battle();
        const source = { x: 460, y: 1130 };
        game.setHelp(true);
        tap(source);
        expect(state.ui.showHelpModal).toBe(false);
        contact('touchstart', source);
        contact('touchmove', layout.slots.subjugation);
        contact('touchend', layout.slots.subjugation);
        expect(state.turn.goldenBellTotal).toBe(5);
        expect(state.turn.subjugationTotal).toBe(7);
    });
});
