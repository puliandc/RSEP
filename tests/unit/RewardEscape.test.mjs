// @vitest-environment node
import { expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { rewardAdvice } from '../../js/RewardAdvice.js';
import { LevelData } from '../../js/levels/LevelData.js';

function play(state, dice, steps, slots = ['footwork', 'subjugation', 'goldenBell']) {
    const rules = state.turnSystem;
    rules.rollEnergyDice(false, dice);
    for (const [i, slot] of slots.entries()) {
        expect(rules.assignDieToSlot('d' + (i + 1), slot)).toBe(true);
    }
    expect(rules.beginAdventurerPhase()).toBe(true);
    for (const step of steps) {
        if (typeof step === 'string') {
            expect(rules.attackMonster(step)).toBe(true);
        } else {
            const [x, y] = step;
            const tile = rules.findPathTo(x, y);
            expect(rules.spendFootwork(tile.cost)).toBe(true);
            Object.assign(state.player, { x, y });
            rules.updateMonsterIntents();
        }
    }
    expect(rules.executeEndTurn()).toBe(true);
}

// 正式地图首轮挨 15 点合击，护体 3，剩 1 道行。妖物落点和余血均取自实际结算。
function cornered(level, extra = {}) {
    const state = new GameState();
    const map = LevelData[level - 1];
    Object.assign(state, {
        levelIndex: level, walls: map.walls, monsters: map.monsters.map(m => ({ ...m })),
        rewardVideoAvailable: true, checkpoint: { hp: 6, levelIndex: level, rerollUsed: false }
    });
    Object.assign(state.player, map.playerStart, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2
    }, extra);
    const rules = state.turnSystem = new TurnSystem(state);
    if (level === 6) play(state, [1, 2, 2], ['m3', [4, 5]]);
    else play(state, [6, 6, 2], [[5, 4], 'm2', [3, 5], 'm3']);
    expect(state.player.hp).toBe(1);
    state.phase = 'energy';
    rules.rollEnergyDice(false, [1, 1, 1]);
    rules.recomputeAllocations();
    rules.updateMonsterIntents();
    expect(state.canReroll).toBe(true);
    return state;
}

it.each([6, 10])('第 %i 层有假想斩后生路，但走到出剑处再撤回超出满骰轻功', level => {
    const state = cornered(level);
    const rules = state.turnSystem;
    rules.autoAssignDice();
    const before = () => JSON.stringify(state, (key, value) => key === 'turnSystem' ? undefined : value);
    const snapshot = before();
    const comparison = rules.diceComparison;
    const result = rewardAdvice(state, 'reroll');
    expect(before()).toBe(snapshot);
    expect(rules.diceComparison).toBe(comparison);
    expect(result).toMatchObject({ hopeless: true, highlight: false });
    expect(result.detail).toContain('重投也无法避开致命合击');
    expect(state.checkpoint.rerollUsed).toBe(false);
});

it('第六层两剑可斩，但不能再退到唯一的安全格', () => {
    const state = cornered(6);
    play(state, [6, 6, 6], [[2, 5], 'm3', 'm3']);
    expect(state.monsters[2].hp).toBe(0);
    expect(state.lastHit).toMatchObject({ attack: 10, defense: 7, damage: 1 });
    expect(state.phase).toBe('game_over');
});

it('第六层连斩两妖要八点轻功，差一点走不到，多一点能免伤', () => {
    function crossfire(baseSpeed) {
        const state = cornered(6, { baseAttack: 3, baseSpeed });
        // 同一地图的残局，两只残血飞头分处石壁两侧。
        const foes = [[4, 0, 3], [0, 0, 2], [3, 2, 1]];
        foes.forEach(([x, y, hp], i) => Object.assign(state.monsters[i], { x, y, hp }));
        state.turnSystem.updateMonsterIntents();
        return state;
    }
    const short = crossfire(1);
    const enough = crossfire(2);
    expect(rewardAdvice(short, 'reroll').hopeless).toBe(true);
    expect(rewardAdvice(enough, 'reroll').hopeless).toBe(false);
    play(enough, [6, 6, 6], [[3, 4], 'm3', [2, 2], 'm2', 'm2']);
    expect(enough.phase).toBe('rolling');
    expect(enough.player.hp).toBe(1);
});

it.each([
    [6, 3, [[3, 5], 'm3', 'm3', [5, 5]]],
    [10, 4, ['m3', 'm3', [0, 4]]]
])('第 %i 层射程升到 %i 可省下撤步，仍能自选重投', (level, baseRange, steps) => {
    const state = cornered(level, { baseRange });
    expect(rewardAdvice(state, 'reroll').hopeless).toBe(false);
    play(state, [6, 6, 6], steps);
    expect(state.phase).toBe('rolling');
    expect(state.player.hp).toBe(1);
});

it('茅山让出轻功骰，给符箓两点便可从原地斩完再退', () => {
    const state = cornered(6, { class: 'maoshanDaoist', baseSpeed: 2 });
    expect(rewardAdvice(state, 'reroll').hopeless).toBe(false);
    play(state, [5, 6, 2], ['m3', 'm3', [5, 5]], ['subjugation', 'goldenBell', 'range']);
    expect(state.phase).toBe('rolling');
    expect(state.player.hp).toBe(1);
});
