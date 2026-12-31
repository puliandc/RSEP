// @vitest-environment node
import { expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { setEnergyDice, setupLevel } from '../utils/test-helpers.mjs';
import { shortcutRows } from '../../js/web/Shortcuts.js';

function board(hero = 'swordMaster') {
    const game = Object.create(Main.prototype);
    const state = game.gameState = setupLevel(new GameState(), 1);
    Object.assign(state.player, { class: hero, baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2 });
    state.walls = [];
    state.phase = 'energy';
    Object.assign(state.monsters[0], { x: 2, y: 4, defense: 3 });
    Object.assign(state.monsters[1], { x: 2, y: 3, defense: 3 });
    const rules = game.turnSystem = state.turnSystem = new TurnSystem(state);
    setEnergyDice(state, [6, 5, 4]);
    for (const [i, slot] of ['footwork', 'subjugation', 'goldenBell'].entries()) {
        rules.assignDieToSlot(state.energyDice[i].id, slot);
    }
    game.updateUiLayout();
    game.audioManager = { play: vi.fn(), unlock: vi.fn() };
    game.saveBattleProgress = vi.fn();
    return { game, state, rules };
}

it('配齐前可预演，配齐后点击格子直接走。连走后一次返回，还原轻功和取证状态，可重配原骰', () => {
    const { game, state, rules } = board();
    const dice = state.energyDice;
    state.evidence = { x: 1, y: 5, taken: false };
    rules.clearDieAssignment('d3');
    game.handleTileClick(1, 5);
    expect(rules.plannedLanding).toMatchObject({ x: 1, y: 5 });
    expect(state.player.x).toBe(0);
    rules.assignDieToSlot('d3', 'goldenBell');
    game.handleTileClick(1, 5);
    expect(state.evidence.taken).toBe(true);
    game.handleTileClick(1, 4);
    expect(state.player).toMatchObject({ x: 1, y: 4, facingLeft: false });
    expect(state.turn.footworkRemaining).toBe(3);
    expect(shortcutRows(state)).toContainEqual(['z', '返回起点']);
    game.handleKeyDown({ key: 'z', preventDefault() {} });
    expect(state.player).toMatchObject({ x: 0, y: 5, visualX: 0, visualY: 5 });
    expect(state.evidence.taken).toBe(false);
    expect(state.turn.footworkRemaining).toBe(7);
    expect(state.phase).toBe('energy');
    expect(state.energyDice).toBe(dice);
    expect(rules.assignOrSwapDie('d3', 'footwork')).toBe(true);
    expect(rules.canReturnToOrigin).toBe(false);
    expect(game.saveBattleProgress).toHaveBeenCalledTimes(3);
});

it('原地直击、移动分击各存一次，撤回仅退还最后一剑后的轻功，不能改骰', () => {
    const { game, state, rules } = board();
    game.handleTileClick(2, 4);
    expect(state.monsters[0].hp).toBe(1);
    expect(state.turnOrigin).toMatchObject({ x: 0, y: 5, footworkRemaining: 7, locked: true });
    expect(game.saveBattleProgress).toHaveBeenCalledOnce();
    game.handleTileClick(0, 4);
    game.handleTileClick(2, 3);
    expect(state.monsters[1].hp).toBe(1);
    expect(state.turnOrigin).toMatchObject({ x: 0, y: 4, footworkRemaining: 5, locked: true });
    expect(rules.canReturnToOrigin).toBe(false);
    game.handleTileClick(1, 4);
    const { x, y, w, h } = state.ui.layout.returnBtn;
    game.onPointerDown(x + w / 2, y + h / 2);
    expect(state.player).toMatchObject({ x: 0, y: 4 });
    expect(state.turn).toMatchObject({ footworkRemaining: 5, subjugationRemaining: 0 });
    expect(state.stats.totalDamageDealt).toBe(2);
    expect(game.saveBattleProgress).toHaveBeenCalledTimes(5);
    expect(state.phase).toBe('adventurer');
    expect(rules.clearDieAssignment('d1')).toBe(false);
    expect(rules.assignOrSwapDie('d1', 'goldenBell')).toBe(false);
    expect(rules.assignDieToSlot('d1', 'footwork')).toBe(false);
});

it('误点障碍、长按妖物都不锁骰，撤回首剑前的移动可收回符箓，不重复计技能', () => {
    const { game, state, rules } = board('maoshanDaoist');
    state.walls = [{ x: 1, y: 5 }];
    rules.assignDieToSlot('d3', 'range');
    game.handleTileClick(1, 5);
    expect(game.inspectAt(2, 4)).toBe(true);
    expect(state.phase).toBe('energy');
    expect(state.levelSkillUsed).toBe(false);
    game.handleTileClick(0, 4);
    expect(state.levelSkillUsed).toBe(true);
    game.returnToOrigin();
    expect(state.levelSkillUsed).toBe(false);
    expect(state.stats.skillsUsed).toBe(0);
    game.handleTileClick(2, 3);
    expect(state.levelSkillUsed).toBe(true);
    expect(state.stats.skillsUsed).toBe(1);
});
