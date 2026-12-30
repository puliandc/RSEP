// @vitest-environment node
import { expect, it } from 'vitest';
import { adviceCampaign, selectAdvice } from '../../scripts/advice-campaign.mjs';
import { campaignSamples } from '../../scripts/check-case-boards.mjs';
import { adviceRoutes } from '../../scripts/content-budget.mjs';
import { LevelData } from '../../js/levels/LevelData.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';

it('按出剑后的预伤决策，仅在首配致命且备选能活时换配，允许同骰改落点', () => {
    const plan = { primaryLoss: 3, alternate: ['footwork', 'subjugation', 'goldenBell'], alternateLoss: 4 };
    const rescue = { ...plan, strike: { afterLoss: 1 } };
    expect(selectAdvice(rescue, 3)).toEqual({ switchPlan: true, predicted: 1 });
    expect(selectAdvice(rescue, 1)).toEqual({ switchPlan: false, predicted: 3 });
    expect(selectAdvice({ ...rescue, primaryStrike: { afterLoss: 0 } }, 2)).toEqual({ switchPlan: false, predicted: 0 });
    expect(selectAdvice({ ...rescue, alternate: null }, 2)).toEqual({ switchPlan: false, predicted: 3 });
});

it('重试不改变入层属性，不盘入失败回合，主卷首祠余三点升降伏，异闻回满', () => {
    for (const caseId of [0, 1]) {
        const input = [];
        const [sample] = campaignSamples(LevelData.slice(0, 3), caseId, 1, { firstShrineAttack: true },
            (level, stats, seed, hp) => {
                input.push([level.id, stats.attack, hp, seed]);
                if (input.length === 1) return null;
                return { hp: 3, turns: 4, idle: 1 };
            });
        expect(sample).toEqual({ turns: 12, idle: 3, retries: 1 });
        expect(input.map(row => row.slice(0, 3))).toEqual([
            [1, 1, 6], [1, 1, 6], caseId ? [2, 1, 6] : [2, 2, 3], [3, caseId ? 1 : 2, 6]
        ]);
        expect(input[1][3] - input[0][3]).toBe(173933);
    }
});

it('正式首配战斗走到清场，预伤与实际扣血一致，关卡源数据不变，旧接口不增字段', () => {
    for (const [id, level] of [[0, LevelData[0]], [1, getCaseBoard(1, 1)]]) {
        const before = structuredClone(level);
        const [greedy] = campaignSamples([level], id, 1);
        expect(greedy).toEqual({ turns: expect.any(Number) });
        const report = adviceCampaign([level], id, 1);
        expect(report).toMatchObject({ stops: [], mismatches: 0, caps: [], deaths: 0, clean: 1 });
        // 首配只跟随一个目标的连击，首案灯魅可在一轮内清场。
        expect(report.turns).toBeGreaterThanOrEqual(level.monsters.length);
        expect(report.checked).toBe(report.turns);
        expect(level).toEqual(before);
    }
});

it('双方被墙困住且无法破防，八次各停在三十六回合，未通关不能估为零秒', () => {
    const base = LevelData[0];
    const blocked = {
        ...base, walls: [{ x: 0, y: 4 }, { x: 1, y: 4 }, { x: 2, y: 4 }, { x: 2, y: 5 }],
        monsters: [{ ...base.monsters[0], x: 1, y: 5, defense: 99, attack: 1, range: 1 }]
    };
    const report = adviceCampaign([blocked], 0, 1);
    expect(report).toMatchObject({
        checked: 8 * 36, deaths: 0, stops: [1], caps: Array(8).fill(1), idle: null,
        turns: null, longest: { turns: 36, floor: 1 }, mismatches: 0
    });
    blocked.monsters[0].attack = 99;
    expect(adviceCampaign([blocked], 0, 1)).toMatchObject({
        checked: 8, deaths: 8, caps: [], stops: [1], idle: null, turns: null, mismatches: 0
    });
});

it('路线扣静止仅扣成功战斗中的等待，单案无样本时保留独立主卷与有效对照', () => {
    const data = {
        main: { turns: 15, advice: { turns: 18, idle: 2.5 } },
        cases: [{ turns: 20, story: 180, clues: [60], advice: { turns: 25, idle: 1 } }],
        letters: [{ trial: 2, size: 24 }], riddles: Array(8).fill(2), trials: Array(8).fill(3)
    };
    const { baseline, advice, adjusted } = adviceRoutes(data);
    expect(baseline.cases.中等.battle).toBe(35);
    expect(advice.cases.中等.battle).toBe(43);
    expect(adjusted.cases.中等.battle).toBe(39.5);
    expect(advice.picksAndExtra.中等.active - adjusted.picksAndExtra.中等.active).toBe(3.5 * 15);
    expect(advice.all.熟练.active - adjusted.all.熟练.active).toBe(3.5 * 10);
    expect(adjusted.all.中等.seconds.reading).toBe(advice.all.中等.seconds.reading);
    data.cases[0].advice = { turns: null, idle: null };
    const partial = adviceRoutes(data);
    expect(partial.baseline.all.中等.battle).toBe(35);
    expect(partial.adjusted.main.中等.battle).toBe(15.5);
    expect(partial.advice.cases.中等).toBeUndefined();
    expect(partial.adjusted.all.熟练).toBeUndefined();
});
