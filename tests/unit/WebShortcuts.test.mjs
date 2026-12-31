// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { mountShortcuts, shortcutRows } from '../../js/web/Shortcuts.js';

function view(phase) {
    const state = new GameState();
    state.phase = phase;
    state.turnSystem = new TurnSystem(state);
    state.player.class = 'swordMaster';
    state.ui.layout = {};
    return state;
}

it('卷首、择派、普通配骰和确认弹窗各自只显示当前能用的快捷键', () => {
    const s = view('title');
    const keys = () => shortcutRows(s).map(([key]) => key);
    expect(keys()).toEqual(['t', 'n', 'b', 'p', 'h', 'm']);
    s.phase = 'class_selection';
    expect(keys()).toContain('ArrowRight');
    expect(keys()).not.toContain('a');
    s.phase = 'energy';
    s.turnSystem.rollEnergyDice(false, [3, 4, 5]);
    expect(keys()).not.toContain('a');
    expect(keys()).not.toContain(' ');
    ['footwork', 'subjugation', 'goldenBell'].forEach((slot, i) => s.turnSystem.assignDieToSlot(s.energyDice[i].id, slot));
    expect(keys()).toContain(' ');
    s.phase = 'adventurer';
    expect(keys()).not.toContain('a');
    s.ui.dialog = { kind: 'reroll' };
    expect(keys()).toEqual(['Escape']);
    s.ui.dialog.pending = true;
    expect(keys()).toEqual([]);
});

it('异闻结案可直达七局和委托，主卷通关没有这两个入口', () => {
    const s = view('victory');
    const keys = () => shortcutRows(s).map(([key]) => key);
    expect(keys()).not.toContain('p');
    expect(keys()).not.toContain('l');
    s.caseId = 7;
    expect(keys()).toEqual(expect.arrayContaining(['p', 'l']));
});

it('不会用错刚变更的指令，也不会在浏览目录时按回车进入战斗', () => {
    const state = view('title');
    const game = { handleKeyDown: vi.fn(), gameState: state };
    const grid = document.createElement('div');
    const refresh = mountShortcuts(game, grid);
    refresh();
    const old = grid.querySelector('button');
    old.click();
    expect(game.handleKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: 't', fromHotkey: true }));
    refresh();
    expect(grid.querySelector('button')).toBe(old);
    state.phase = 'archive';
    state.ui.dialog = { kind: 'readings', directory: {} };
    old.click();
    expect(game.handleKeyDown).toHaveBeenCalledOnce();
    refresh();
    expect(grid.textContent).not.toContain('Enter');
    expect(grid.textContent).toContain('回书页');
});

it('宽屏练习暂时收起两侧规则和重复的退出入口，退出后恢复', () => {
    const state = view('title');
    const stage = document.createElement('main');
    stage.className = 'app-sanctum';
    const grid = stage.appendChild(document.createElement('div'));
    const refresh = mountShortcuts({ gameState: state }, grid);
    state.practice = {};
    refresh();
    expect(stage.hasAttribute('data-practice')).toBe(true);
    state.practice = null;
    refresh();
    expect(stage.hasAttribute('data-practice')).toBe(false);
});

it('练习首配的按键与金框一致，正上方的妖物用回车出剑', () => {
    const s = view('energy');
    s.practice = {};
    s.stats.turnsTaken = 1;
    s.turnSystem.rollEnergyDice(false, [6, 4, 1]);
    s.phase = 'energy';
    expect(shortcutRows(s)[0]).toEqual(['1', '选择 6 点骰']);
    s.ui.selectedDiceId = 'd1';
    expect(shortcutRows(s)[0]).toEqual(['e', '将 6 点放入「护体」']);
    s.phase = 'adventurer';
    s.stats.turnsTaken = 2;
    s.monsters = [{ id: 'm1', x: 0, y: 1, hp: 2 }];
    s.player.y = 4;
    expect(shortcutRows(s)[0][0]).toBe('ArrowUp');
    s.player.y = 3;
    expect(shortcutRows(s)[0][0]).toBe('Enter');
});

it('图录和提示在首尾页只保留可翻的方向', () => {
    const s = view('energy');
    s.ui.dialog = { kind: 'album', page: 1, total: 1 };
    expect(shortcutRows(s)).toEqual([['Escape', '合卷']]);
    s.ui.dialog = { kind: 'riddleHint', page: 1 };
    s.riddle = { rolls: [[3, 2, 1]] };
    expect(shortcutRows(s).map(([key]) => key)).toEqual(['g', 'ArrowLeft', 'Escape']);
});

it('鼠标点网页按钮后将空格还给游戏，键盘激活时仍可连续用按钮', () => {
    const grid = document.body.appendChild(document.createElement('div'));
    const game = { handleKeyDown: vi.fn(), gameState: view('class_selection') };
    mountShortcuts(game, grid)();
    const next = grid.querySelectorAll('button')[1];
    next.focus();
    next.click();
    expect(document.activeElement).toBe(next);
    next.dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(document.activeElement).not.toBe(next);
    grid.remove();
});
