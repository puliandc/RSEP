// @vitest-environment node
import { it, expect, vi } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { targetAt } from '../../js/Interaction.js';
import { shrineLayout, shrineKey, shrineAvailable } from '../../js/Shrine.js';
import { albumEntry } from '../../js/ChapterAlbum.js';

function shrine() {
    const game = Object.create(Main.prototype);
    const state = game.gameState = new GameState();
    state.phase = 'between_levels';
    state.checkpoint = { atShrine: true };
    Object.assign(state.player, { class: 'swordMaster', hp: 3, baseAttack: 1, baseSpeed: 1, baseDefense: 1, baseRange: 2 });
    const layout = shrineLayout();
    state.ui.layout = { betweenLevels: layout };
    game.enterFloor = vi.fn(floor => {
        state.checkpoint = floor;
        state.phase = 'rolling';
    });
    game.eventBus = { emit: vi.fn() };
    const point = rect => [Math.round(rect.x + rect.w / 2), Math.round(rect.y + rect.h / 2)];
    const hit = rect => targetAt(state, ...point(rect));
    const choose = rect => game.onPointerDown(...point(rect));
    return { game, state, layout, hit, choose };
}

it('两列强化、整行回春、敌情与确认各有独立触区，保留稍后再选和画卷入口', () => {
    const { state, layout, hit } = shrine();
    const { later, upgradeOptions, heal, enemy, confirm } = layout;
    const { speed, attack, defense, range } = upgradeOptions;
    expect(speed.y).toBe(attack.y);
    expect(defense.y).toBe(range.y);
    expect(speed.x).toBe(defense.x);
    expect(attack.x).toBe(range.x);
    expect(heal.w).toBe(attack.x + attack.w - speed.x);
    const album = albumEntry(state);
    const rects = [later, album, speed, attack, defense, range, heal, enemy, confirm];
    for (const [i, a] of rects.entries()) {
        for (const b of rects.slice(i + 1)) {
            expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
        }
    }
    expect(hit(later)).toBe('rest');
    expect(hit(album)).toBe('album');
    expect(hit(confirm)).toBeNull();
    state.checkpoint = null;
    expect(hit(later)).toBeNull();
});

it('点选和改选不改变属性或入层快照，折叠敌情保留选择，确认后只进一层且无额外成功提示', () => {
    const { game, state, layout, choose } = shrine();
    const { upgradeOptions, enemy, heal, confirm } = layout;
    const before = { ...state.player };
    choose(heal);
    choose(upgradeOptions.attack);
    choose(enemy);
    expect(state.ui.shrineEnemyHidden).toBe(true);
    choose(enemy);
    expect(state.ui.shrineEnemyHidden).toBe(false);
    expect(state.ui.shrineChoice).toBe('upg_attack');
    expect(state.player).toEqual(before);
    expect(state.checkpoint).toEqual({ atShrine: true });
    expect(game.enterFloor).not.toHaveBeenCalled();
    choose(confirm);
    expect(state.checkpoint).toMatchObject({ hp: 3, levelIndex: 2, baseAttack: 2 });
    expect(game.applyBetweenLevelChoice('heal')).toBe(false);
    expect(game.enterFloor).toHaveBeenCalledOnce();
    expect(game.eventBus.emit).not.toHaveBeenCalled();
});

it.each([
    ['1', 'upg_speed', 'baseSpeed', 2], ['2', 'upg_attack', 'baseAttack', 2],
    ['3', 'upg_defense', 'baseDefense', 2], ['4', 'upg_range', 'baseRange', 3], ['5', 'heal', 'hp', 6]
])('快捷键 %s 和触屏只确认相同的一项 %s', (key, choice, stat, value) => {
    const { game, state, layout, hit } = shrine();
    expect(shrineKey(key)).toBe(choice);
    const rect = choice === 'heal' ? layout.heal : layout.upgradeOptions[choice.slice(4)];
    expect(hit(rect)).toBe('shrine:' + choice);
    game.selectShrineOption(choice);
    expect(hit(layout.confirm)).toBe('shrineConfirm');
    expect(game.applyBetweenLevelChoice(choice)).toBe(true);
    expect(state.checkpoint[stat]).toBe(value);
});

it('满射程或满道行时点击和快捷键均不能选中，旧选择也不能确认', () => {
    const { game, state, layout, hit } = shrine();
    Object.assign(state.player, { baseRange: state.maxUsefulRange, hp: state.player.maxHp });
    for (const [rect, choice] of [[layout.heal, 'heal'], [layout.upgradeOptions.range, 'upg_range']]) {
        expect(shrineAvailable(state, choice)).toBe(false);
        expect(hit(rect)).toBeNull();
        game.selectShrineOption(choice);
        expect(state.ui.shrineChoice).toBeNull();
        state.ui.shrineChoice = choice;
        expect(hit(layout.confirm)).toBeNull();
        expect(game.applyBetweenLevelChoice(choice)).toBe(false);
        state.ui.shrineChoice = null;
    }
    expect(game.enterFloor).not.toHaveBeenCalled();
});
