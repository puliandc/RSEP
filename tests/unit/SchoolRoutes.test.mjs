// @vitest-environment node
import { expect, it } from 'vitest';
import { replaySchoolPair } from '../../scripts/check-school-pairs.mjs';
import { newSchoolTrial } from '../../js/SchoolTrials.js';
import { drawPracticeEnd } from '../../js/render/PracticeOverlay.js';

// 轻、降、护、射。0 表示未配骰。坐标从 0 起，{ attack } 是一次出剑。
// 可直接用于 replaySchoolPair(newSchoolTrial(classId, id), route)。
const alternateRoutes = [
    {
        id: 20, classId: 'geomancer',
        hp: 3,
        route: [
            { skill: false, dice: [2, 6, 3, 0], steps: [{ x: 2, y: 3 }, { attack: 'm1' }] },
            { skill: true, dice: [2, 6, 4, 0], steps: [{ attack: 'm3' }, { x: 2, y: 2 }, { attack: 'm2' }] },
            { skill: false, dice: [3, 3, 2, 0], steps: [{ attack: 'm3' }] },
            { skill: false, dice: [1, 4, 3, 0], steps: [{ attack: 'm3' }] }
        ]
    },
    {
        id: 20, classId: 'maoshanDaoist',
        hp: 1,
        route: [
            { skill: false, dice: [0, 6, 3, 2], steps: [{ attack: 'm3' }, { attack: 'm2' }] },
            { skill: false, dice: [3, 4, 5, 0], steps: [{ attack: 'm3' }, { x: 0, y: 3 }] },
            { skill: false, dice: [2, 3, 3, 0], steps: [{ attack: 'm3' }] },
            { skill: false, dice: [1, 4, 3, 0], steps: [{ x: 0, y: 2 }, { attack: 'm1' }] }
        ]
    },
    {
        id: 22, classId: 'swordMaster',
        hp: 1,
        route: [
            { skill: false, dice: [2, 4, 6, 0], steps: [{ attack: 'm1' }] },
            { skill: true, dice: [3, 4, 5, 0], steps: [{ attack: 'm3' }] },
            { skill: false, dice: [4, 6, 3, 0], steps: [{ attack: 'm2' }] },
            { skill: false, dice: [3, 6, 4, 0], steps: [{ attack: 'm2' }] }
        ]
    },
    {
        id: 24, classId: 'geomancer',
        hp: 3,
        route: [
            { skill: false, dice: [1, 4, 6, 0], steps: [{ attack: 'm1' }] },
            { skill: false, dice: [3, 4, 2, 0], steps: [{ attack: 'm1' }] },
            { skill: true, dice: [3, 6, 5, 0], steps: [{ x: 2, y: 4 }, { attack: 'm3' }] },
            { skill: false, dice: [3, 2, 2, 0], steps: [{ x: 2, y: 2 }, { attack: 'm2' }] }
        ]
    }
];

function outcome(state) {
    state.ui.layout = {};
    state.ui.layout.practiceEnd = {
        panel: { x: 42, y: 352, w: 666, h: 630 },
        continueBtn: { x: 59, y: 836, w: 292, h: 105 },
        retryBtn: { x: 399, y: 836, w: 292, h: 105 }
    };
    const lines = [];
    const ctx = new Proxy({ fillText: text => lines.push(text) }, {
        get: (o, k) => o[k] ?? (() => {})
    });
    drawPracticeEnd({ state, ctx });
    return lines.join(' ');
}

it.each(alternateRoutes)('第 $id 局 $classId 走另一条路仍可胜，漏最后一剑则提示本局实况', ({ id, classId, route, hp }) => {
    const trial = newSchoolTrial(classId, id);
    const won = replaySchoolPair(trial, route);
    expect(won.phase).toBe('school_win');
    expect(won.player.hp).toBe(hp);
    const last = route[route.length - 1];
    const missed = replaySchoolPair(trial, [...route.slice(0, -1), { ...last, steps: last.steps.slice(0, -1) }]);
    expect(missed.phase).toBe('school_lost');
    const enemy = missed.monsters.find(m => m.hp);
    const lines = outcome(missed);
    expect(lines).toContain('收剑前可原地斩' + enemy.name);
    expect(lines).not.toContain(trial.hints[3]);
});

it('走法不同，末轮能先移步清场时给出真实轻功消耗', () => {
    const { id, classId, route } = alternateRoutes[3];
    const trial = newSchoolTrial(classId, id);
    const state = replaySchoolPair(trial, [...route.slice(0, -1), { ...route[3], steps: [] }]);
    expect(state.phase).toBe('school_lost');
    expect(outcome(state)).toMatch(/收剑前可花[234]轻功斩飞头/);
});
