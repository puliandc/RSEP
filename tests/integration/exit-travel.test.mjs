// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { EventBus } from '../../js/core/EventBus.js';
import { AnimationManager } from '../../js/AnimationManager.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { drawActionStrip, drawThreatBar, drawTurnSummary } from '../../js/render/Tactics.js';
import { captureFloor } from '../../js/FloorCheckpoint.js';
import { setEnergyDice } from '../utils/test-helpers.mjs';

function battle(level = 1) {
    const game = Object.create(Main.prototype);
    const state = new GameState();
    const eventBus = new EventBus();
    vi.spyOn(Math, 'random').mockReturnValue(0.91);
    let time = 100000;
    vi.spyOn(Date, 'now').mockImplementation(() => time);
    state.debug = true;
    state.animationManager = new AnimationManager(eventBus);
    game.turnSystem = state.turnSystem = new TurnSystem(state, eventBus);
    game.gameState = state;
    game.eventBus = eventBus;
    game.audioManager = { play() {}, setTheme() {}, setHidden() {} };
    game.inputManager = { cancelTouch() {} };
    game.recordRunEnd = vi.fn();
    Object.assign(state.player, { class: 'maoshanDaoist', baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2 });
    game.enterFloor(captureFloor(state, level));
    state.phase = 'energy';
    state.monsters.forEach(m => { m.hp = 0; });
    function tick(ms = 1000) {
        time += ms;
        state.animationManager.update();
        game.turnSystem.update();
        game.advanceTravel();
    }
    return { state, game, tick, action: () => {
        const rect = state.ui.layout.primaryButton;
        return game.getTouchTarget(rect.x + rect.w / 2, rect.y + rect.h / 2);
    }};
}

afterEach(() => { vi.restoreAllMocks(); });

describe('清场后前往阶梯', () => {
    it('封印、练习、灯下残局都不可用，保留手动按钮', () => {
        const { state, game, action } = battle();
        state.monsters[0].hp = 1;
        expect(action()).toBe('begin');
        expect(game.startTravel()).toBe(false);
        state.monsters[0].hp = 0;
        state.riddle = { id: 1 };
        expect(action()).toBe('begin');
        expect(game.startTravel()).toBe(false);
        state.riddle = null;
        state.practice = {};
        expect(game.startTravel()).toBe(false);
        state.practice = null;
        expect(action()).toBe('travel');
        const hand = state.ui.layout.rerollBtn;
        expect(game.getTouchTarget(hand.x + 12, hand.y + 12)).toBeNull();
        game.turnSystem.autoAssignDice();
        expect(game.getTouchTarget(hand.x + 12, hand.y + 12)).toBe('begin');
    });

    it('以最高点赶路，不花符箓，保持逐步移动和统计，抵达才弹出古祠', () => {
        const { state, game, tick, action } = battle();
        setEnergyDice(state, [1, 5, 3]);
        state.turnSystem.assignDieToSlot('d2', 'range');
        expect(game.startTravel()).toBe(true);
        expect(action()).toBe('stopTravel');
        tick();
        expect(state.player.isMoving).toBe(true);
        expect(state.turn.footworkTotal).toBe(6);
        expect(state.levelSkillUsed).toBe(false);
        expect(state.stats.skillsUsed).toBe(0);
        expect(state.stats.turnsTaken).toBe(1);
        expect(state.player.visualY).toBe(5);
        state.evidence = { x: state.player.x, y: state.player.y, taken: false };
        tick();
        expect(state.stats.turnsTaken).toBe(2);
        for (let i = 0; i < 20 && state.travelling; i++) tick();
        expect(state.evidence.taken).toBe(false);
        expect(state.travelling).toBe(false);
        expect(state.phase).toBe('between_levels');
        expect(state.player).toMatchObject({ ...state.exit, isMoving: false });
        expect(state.stats.turnsTaken).toBeGreaterThanOrEqual(3);
        expect(state.stats.diceRolled).toBe(3 * state.stats.turnsTaken);
    });

    it('允许立即停下，不取消已经消耗轻功的移动，切后台不接着替玩家走', () => {
        const { state, game, tick, action } = battle();
        game.startTravel();
        tick();
        const target = { x: state.player.x, y: state.player.y };
        expect(state.player.isMoving).toBe(true);
        expect(action()).toBe('stopTravel');
        const btn = state.ui.layout.primaryButton;
        game.onPointerDown(btn.x + 12, btn.y + 12);
        tick();
        expect(state.travelling).toBe(false);
        expect(state.player).toMatchObject({ ...target, isMoving: false });
        expect(state.stats.turnsTaken).toBe(1);
        expect(game.startTravel()).toBe(true);
        game.setHidden(true);
        expect(state.travelling).toBe(false);
    });

    it('走向阶梯最后一段时不再提示停下、点脚下或已经到达', () => {
        const { state, game, tick, action } = battle();
        setEnergyDice(state, [6, 4, 1]);
        const path = game.turnSystem.findReachableTiles(3, state.exit).find(t => t.cost === 2);
        Object.assign(state.player, { x: path.x, y: path.y, visualX: path.x, visualY: path.y });
        expect(game.startTravel()).toBe(true);
        tick();
        expect(state.enteringStairs).toBe(true);
        expect(action()).toBeNull();
        expect(state.phase).toBe('adventurer');
        const words = [];
        const ctx = new Proxy({ fillText: text => words.push(text) }, { get: (obj, key) => obj[key] ?? (() => {}) });
        const { layout } = state.ui;
        drawThreatBar({ ctx, state }, layout.threatBar);
        drawActionStrip({ ctx, state }, layout);
        drawTurnSummary({ ctx, state }, layout.diceTray);
        expect(words).toContain('抵达后自动过层');
        expect(words.join('')).not.toMatch(/点脚下|已在阶梯|停下/);
        tick();
        expect(state.enteringStairs).toBe(false);
        expect(state.phase).toBe('between_levels');
    });

    it('就在终层阶梯上，无需行动点，胜利只结算一次', () => {
        const { state, game, tick } = battle(12);
        state.phase = 'adventurer';
        Object.assign(state.player, state.exit);
        state.turn.footworkRemaining = 0;
        game.startTravel();
        tick();
        tick();
        expect(state.phase).toBe('victory');
        expect(game.startTravel()).toBe(false);
        expect(game.recordRunEnd).toHaveBeenCalledTimes(1);
        expect(state.stats.turnsTaken).toBe(1);
    });
});
