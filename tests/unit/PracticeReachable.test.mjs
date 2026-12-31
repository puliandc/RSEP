// @vitest-environment node
import { expect, it } from 'vitest';
import { GameConfig } from '../../js/GameConfig.js';
import { GameState } from '../../js/GameState.js';
import { newPractice, practiceAllows, practiceHint } from '../../js/Practice.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { Renderer } from '../../js/render/Renderer.js';

function start() {
    const state = new GameState();
    const { playerStart, walls, monsters } = LevelData[0];
    Object.assign(state.player, playerStart, {
        class: 'swordMaster', baseAttack: 1, baseSpeed: 1, baseDefense: 1, baseRange: 2
    });
    state.practice = newPractice(state);
    state.walls = walls;
    state.monsters = monsters.map(m => ({ ...m }));
    state.turnSystem = new TurnSystem(state);
    state.turnSystem.startTurn();
    return state;
}

function shown(state) {
    const { TILE_SIZE: size, GRID_OFFSET_X: left, GRID_OFFSET_Y: top } = GameConfig;
    const painted = [];
    const ctx = {
        save() {}, restore() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fillText() {},
        fillRect(x, y, w) {
            if (w > size / 2) painted.push(`${Math.floor((x - left) / size)},${Math.floor((y - top) / size)}`);
        }
    };
    const tiles = Renderer.prototype.drawReachableTiles.call({ state, ctx }) || [];
    // 青格与后续标轻功价格的格子相同。每一格都须通过练习的输入门槛。
    expect(painted).toEqual(tiles.map(t => `${t.x},${t.y}`));
    for (const key of painted) expect(practiceAllows(state, 'tile:' + key), key).toBe(true);
    return painted.sort();
}

it('首轮保留两格直接移动，后两轮只标出教学允许的落点', () => {
    const state = start();
    const rules = state.turnSystem;
    for (let round = 1; round <= 3; round++) {
        state.rollEndTime = 0;
        rules.update();
        const step = { x: 0, y: 5 - round };
        const allowed = ['0,' + step.y];
        if (round === 1) {
            ['goldenBell', 'subjugation', 'footwork'].forEach((slot, i) =>
                rules.assignDieToSlot(state.energyDice[i].id, slot));
            expect(practiceHint(state).target).toBe('choice');
            rules.setLandingPreview({ x: 1, y: 5 });
            expect(practiceAllows(state, 'end')).toBe(false);
        } else {
            if (round === 3) {
                rules.assignDieToSlot(state.energyDice[0].id, 'footwork');
                expect(shown(state)).toEqual(allowed);
            }
            rules.autoAssignDice();
            expect(rules.allocationMoves.length).toBeGreaterThan(1);
        }
        expect(shown(state)).toEqual(round === 1 ? ['0,4', '1,5'] : allowed);
        rules.setLandingPreview(step);
        expect(practiceHint(state).target).toBe(round === 1 ? 'choice' : 'tile:' + allowed[0]);
        expect(practiceAllows(state, 'tile:' + allowed[0])).toBe(true);
        const landing = rules.plannedLanding;
        expect(rules.beginAdventurerPhase()).toBe(true);
        state.selectedTile = landing;
        expect(shown(state)).toEqual(allowed);
        expect(practiceHint(state).target).toBe('tile:' + allowed[0]);
        state.selectedTile = null;
        expect(rules.spendFootwork(landing.cost)).toBe(true);
        Object.assign(state.player, step);
        rules.updateMonsterIntents();
        if (round > 1) expect(rules.attackMonster('m1')).toBe(true);
        if (round < 3) expect(rules.executeEndTurn()).toBe(true);
    }
    expect(state.monsters[0].hp).toBe(0);
});

it('正式局配骰保留完整预演范围', () => {
    const state = start();
    state.practice = null;
    state.rollEndTime = 0;
    state.turnSystem.update();
    state.turnSystem.assignDieToSlot(state.energyDice[0].id, 'footwork');
    const moves = state.turnSystem.allocationMoves;
    expect(moves.length).toBeGreaterThan(2);
    expect(shown(state)).toHaveLength(moves.length);
});
