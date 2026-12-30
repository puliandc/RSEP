// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameConfig } from '../../js/GameConfig.js';
import { GameState } from '../../js/GameState.js';
import { InputManager } from '../../js/InputManager.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { MonsterData } from '../../js/monsters/MonsterData.js';
import Main from '../../js/main.js';
import { setEnergyDice } from '../utils/test-helpers.mjs';

function center(rect) {
    return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

function setup(phase = 'adventurer') {
    const handlers = {};
    const canvas = { addEventListener(type, handler) { handlers[type] = handler; } };
    vi.stubGlobal('window', { addEventListener: canvas.addEventListener });
    const game = Object.create(Main.prototype);
    const state = new GameState();
    game.gameState = state;
    game.audioManager = { play: vi.fn(), unlock: vi.fn() };
    game.inputManager = new InputManager(canvas, game);
    game.turnSystem = state.turnSystem = new TurnSystem(state);
    game.playArea = { left: 0, top: 0, width: 750, height: 1334 };
    game.updateViewport();
    game.updateUiLayout();
    const enemy = { ...MonsterData.giantScorpion, id: 'm1', x: 1, y: 0 };
    state.monsters = [enemy];
    state.phase = phase;
    state.turn.subjugationRemaining = 4;
    setEnergyDice(state, [6, 4, 1]);
    const tile = {
        x: GameConfig.GRID_OFFSET_X + 1.5 * GameConfig.TILE_SIZE,
        y: GameConfig.GRID_OFFSET_Y + 0.5 * GameConfig.TILE_SIZE
    };
    function fire(type, { x, y } = tile, extra = {}) {
        handlers[type]({ type, clientX: x, clientY: y, button: 0, ...extra });
    }
    return { fire, game, state, enemy, tile, layout: state.ui.layout };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('网页鼠标与战斗输入', () => {
    it('按下保留降伏，449ms 内在原格抬起才扣一次，游离的抬起不出招', () => {
        const { fire, state, enemy } = setup();
        fire('mousedown');
        expect(state.turn.subjugationRemaining).toBe(4);
        vi.advanceTimersByTime(449);
        fire('mouseup');
        fire('mouseup');
        expect(enemy.hp).toBe(1);
        expect(state.turn.subjugationRemaining).toBe(0);
        expect(state.stats.totalDamageDealt).toBe(1);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('按到 450ms 就检视，松手后保留检视和降伏', () => {
        const { fire, state, enemy } = setup();
        fire('mousedown');
        vi.advanceTimersByTime(449);
        expect(state.ui.inspectedMonsterId).toBeNull();
        vi.advanceTimersByTime(1);
        expect(state.ui.inspectedMonsterId).toBe(enemy.id);
        fire('mouseup');
        expect(state.ui.inspectedMonsterId).toBe(enemy.id);
        expect(enemy.hp).toBe(2);
        expect(state.turn.subjugationRemaining).toBe(4);
    });

    it.each(['mouseleave', 'blur', 'resize', 'mousemove'])('%s 中断后再抬起不检视也不攻击', type => {
        const { fire, state, enemy } = setup();
        fire('mousedown');
        fire(type, undefined, { buttons: 0 });
        expect(vi.getTimerCount()).toBe(0);
        vi.advanceTimersByTime(500);
        fire('mouseup');
        expect(state.ui.inspectedMonsterId).toBeNull();
        expect(enemy.hp).toBe(2);
    });

    it('按下后离开按钮边缘又返回等同撤销，下一次轻点可正常触发', () => {
        const { fire, game, layout } = setup();
        const mute = layout.topButtons.mute;
        const inside = { x: mute.x + 1, y: mute.y + 1 };
        game.audioManager.toggleMute = vi.fn();
        fire('mousedown', inside);
        fire('mousemove', { ...inside, x: mute.x - 1 }, { buttons: 1 });
        fire('mouseup', inside);
        expect(game.audioManager.toggleMute).not.toHaveBeenCalled();
        fire('mousedown', inside);
        fire('mouseup', inside);
        expect(game.audioManager.toggleMute).toHaveBeenCalledOnce();
    });

    it('鼠标保留骰子抓取点，已分配骰拖到棋盘上松开不撤回、不攻击', () => {
        const { fire, state, layout } = setup('energy');
        const die = layout.dice.d1;
        const slot = center(layout.slots.subjugation);
        fire('mousedown', { x: die.x + 5, y: die.y + 12 });
        expect(state.ui).toMatchObject({ dragOffsetX: 5, dragOffsetY: 12 });
        fire('mousemove', slot, { buttons: 1 });
        fire('mouseup', slot);
        expect(state.energyDice[0].assignedTo).toBe('subjugation');
        fire('mousedown', slot);
        fire('mousemove', undefined, { buttons: 1 });
        fire('mouseup');
        expect(state.ui.draggingDiceId).toBeNull();
        expect(state.energyDice[0].assignedTo).toBe('subjugation');
        expect(state.ui.inspectedMonsterId).toBeNull();
    });

    it('门派横滑不播放起手预览，原地轻点舞台松手后只播放一次', () => {
        const { fire, state, game, layout } = setup('class_selection');
        const preview = vi.spyOn(game, 'triggerShowcasePreview');
        const point = center(layout.classSelection.showcaseStage);
        fire('mousedown', point);
        fire('mouseup', { ...point, x: point.x - 80 });
        expect(state.ui.classSelectionIndex).toBe(1);
        fire('mousedown', point);
        expect(preview).not.toHaveBeenCalled();
        fire('mouseup', point);
        expect(preview).toHaveBeenCalledOnce();
    });
});
