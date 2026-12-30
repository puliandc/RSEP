// @vitest-environment node
import { expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { schoolStudy } from '../../js/SchoolPath.js';
import { newSchoolTrial } from '../../js/SchoolTrials.js';

it('过墙 · 茅山先上符箓，六点骰加基础一点，原地能分击白狐和灯魅', () => {
    const rules = schoolStudy(newSchoolTrial('maoshanDaoist', 20));
    const { state } = rules;
    state.rollEndTime = 0;
    rules.update();
    // 六点若从符箓槽直接拖到降伏槽，两只目标就都在射程外。
    rules.assignDieToSlot('d3', 'range');
    state.ui.draggingDiceId = 'd3';
    expect(rules.diePreview.slots.subjugation.hits).toBe(0);
    state.ui.draggingDiceId = null;
    rules.clearDieAssignment('d3');
    rules.assignDieToSlot('d2', 'range');
    rules.assignDieToSlot('d1', 'goldenBell');
    state.ui.selectedDiceId = 'd3';
    const preview = rules.diePreview;
    expect(preview.slots.subjugation).toMatchObject({ total: 7, hits: 2 });
    expect(rules.diePreview).toBe(preview);
    expect(rules.assignDieToSlot('d3', 'subjugation')).toBe(true);
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(rules.attackMonster('m3')).toBe(true);
    expect(state.turn.subjugationRemaining).toBe(3);
    expect(rules.attackMonster('m2')).toBe(true);
    expect(state.turn.subjugationRemaining).toBe(0);
});

// 每行依次为横坐标、纵坐标、血量和防御。七点降伏，射程两格。
function board(rows, extra = {}) {
    const state = new GameState();
    Object.assign(state, extra);
    Object.assign(state.player, { x: 0, y: 0, baseAttack: 1, baseRange: 2 });
    state.monsters = rows.map(([x, y, hp, defense], i) => ({
        id: 'm' + (i + 1), x, y, hp, defense, attack: 1, range: 1, speed: 2
    }));
    state.energyDice = [
        { id: 'd1', value: 6, assignedTo: null },
        { id: 'd2', value: 2, assignedTo: 'footwork' },
        { id: 'd3', value: 3, assignedTo: 'goldenBell' }
    ];
    state.ui.selectedDiceId = 'd1';
    const rules = state.turnSystem = new TurnSystem(state);
    rules.recomputeAllocations();
    rules.updateMonsterIntents();
    return rules;
}

it('先算低防可出的三剑，不按妖物数组顺序消耗，也不重排实盘', () => {
    const rules = board([[0, 1, 1, 5], [1, 1, 1, 3], [1, 0, 2, 2]]);
    const before = rules.state.monsters.map(m => ({ ...m }));
    expect(rules.diePreview.slots.subjugation).toMatchObject({ hits: 3, threshold: 2 });
    expect(rules.state.monsters).toEqual(before);
    rules.assignDieToSlot('d1', 'subjugation');
    rules.beginAdventurerPhase();
    // 玩家仍可先攻高防目标，此时只够再刺一剑。
    expect(rules.attackMonster('m1')).toBe(true);
    expect(rules.attackMonster('m3')).toBe(true);
    expect(rules.attackMonster('m3')).toBe(false);
});

it('视线只受石壁阻挡，射程外和已斩目标不计，妖物本身不挡剑', () => {
    const rules = board([[1, 0, 1, 4], [2, 0, 1, 3], [0, 2, 3, 1], [3, 0, 3, 1], [1, 1, 0, 1]], {
        walls: [{ x: 0, y: 1 }]
    });
    expect(rules.diePreview.slots.subjugation.hits).toBe(2);
    rules.assignDieToSlot('d1', 'subjugation');
    rules.beginAdventurerPhase();
    expect(rules.attackMonster('m3')).toBe(false);
    expect(rules.attackMonster('m4')).toBe(false);
    expect(rules.attackMonster('m2')).toBe(true);
    expect(rules.attackMonster('m1')).toBe(true);
});

it('引路人始终不算，双途录从留切到斩后同一颗骰子重新预演', () => {
    const rules = board([[1, 0, 1, 4], [2, 0, 2, 2], [0, 1, 1, 3]], {
        riddle: { id: 386, kind: 'escort' }
    });
    rules.state.ui.riddleGuide = { id: 386, branch: 'keep' };
    expect(rules.diePreview.slots.subjugation).toMatchObject({ hits: 1, threshold: 4 });
    rules.state.ui.riddleGuide = { id: 386, branch: 'slay' };
    expect(rules.diePreview.slots.subjugation).toMatchObject({ hits: 2, threshold: 3 });
});

it.each([
    ['未取证要给最后一妖留一血', false, 1, 2],
    ['已取证可斩尽', true, 1, 3],
    ['远处另有活妖，近处可全斩', false, 3, 2]
])('%s', (_, taken, y, hits) => {
    const rules = board([[1, 0, 2, 2], [0, y, 1, 3]], {
        revisit: { index: 0 }, evidence: { x: 5, y: 5, taken }
    });
    expect(rules.diePreview.slots.subjugation.hits).toBe(hits);
    rules.assignDieToSlot('d1', 'subjugation');
    rules.beginAdventurerPhase();
    expect(rules.attackMonster('m1')).toBe(true);
    expect(rules.attackMonster('m1')).toBe(true);
    expect(rules.attackMonster('m2')).toBe(taken);
});

it('单妖连斩受降伏和剩余血量限制，最后一妖不会重复扣留一血', () => {
    expect(board([[1, 0, 5, 3]]).diePreview.slots.subjugation.hits).toBe(2);
    expect(board([[1, 0, 1, 3]]).diePreview.slots.subjugation.hits).toBe(1);
    const rules = board([[1, 0, 3, 2]], { revisit: { index: 0 }, evidence: { taken: false } });
    expect(rules.diePreview.slots.subjugation.hits).toBe(2);
});
