// @vitest-environment node
import { expect, it } from 'vitest';
import { customProfile, estimate, routeEstimates } from '../../scripts/content-budget.mjs';
import { extraRiddle } from '../../js/levels/CasePicks.js';
import { lanternEpilogue } from '../../js/levels/LanternEpilogues.js';
import { getRiddle } from '../../js/levels/Riddles.js';

const content = {
    main: { turns: 10.5 },
    cases: [
        { turns: 20, story: 50, clues: [10, 20, 30] },
        { turns: 30, story: 60, clues: [20, 30, 40] }
    ],
    riddles: [1, 3],
    trials: [3, 5]
};

it('内容时间按未舍入回合和参考解计，旁证只另计正文，部分完成各取所选数量', () => {
    const cfg = customProfile(['--cases=1', '--riddles=1', '--trials=2', '--clues=1',
        '--battle=10', '--growth=5', '--riddle=8', '--trial=9', '--cpm=120']);
    const model = estimate(content, cfg);
    expect(model.seconds).toEqual({ battle: 305, growth: 110, riddle: 8, trial: 72, reading: 30 });
    expect(model.total).toBe(525);
    expect(estimate(content, { ...cfg, clues: 3 }).total).toBe(550);
    expect(estimate(content, { ...cfg, cpm: 0 }).total).toBe(495);
});

it('主卷只计一遍，未选案卷则不含案卷成长和阅读', () => {
    const cfg = customProfile(['--cases=0', '--riddles=0', '--trials=0']);
    const model = estimate(content, cfg);
    expect(model.total).toBe(10.5 * cfg.battle + 11 * cfg.growth);
    expect(model.found).toBe(0);
});

it('拒绝越界完成量、负数时间、无效参数和未选案卷的旁证', () => {
    for (const arg of ['--battle=-1', '--cpm=NaN', '--cases=49', '--trials=1.5', '--hours=20']) {
        expect(() => customProfile([arg])).toThrow();
    }
    expect(() => estimate(content, customProfile(['--cases=1', '--clues=4']))).toThrow();
});

it('仅计算已完成守灯题可读的余话正文，跳过余话不改变战斗量', () => {
    const books = { ...content, letters: [{ trial: 2, size: 100 }, { trial: 4, size: 80 }] };
    const cfg = customProfile(['--cases=0', '--riddles=0', '--trials=2', '--cpm=120']);
    const unlocked = estimate(books, cfg);
    expect(unlocked.letters).toBe(1);
    expect(unlocked.seconds.reading).toBe(50);
    expect(estimate(books, { ...cfg, trials: 1 }).seconds.reading).toBe(0);
    expect(estimate(books, { ...cfg, letters: 0 }).total).toBe(unlocked.total - 50);
    expect(() => estimate(books, { ...cfg, letters: 2 })).toThrow('余话');
    expect(() => customProfile(['--letters=1.5'])).toThrow();
});

it('七局按所选题号计算回合与委托，读旁证只多算正文', () => {
    const data = {
        ...content,
        riddles: [1, 1, 2, 2, 2, 2, 3, 3],
        trials: [3, 3, 4, 4, 4, 4, 5, 5],
        letters: [{ trial: 1, size: 41 }, { trial: 2, size: 100 }]
    };
    const cfg = customProfile(['--picks', '--cases=1', '--cpm=120']);
    const all = estimate(data, cfg);
    // 第 1 案选普通 1、3、8，守灯 5、4、7、2。只在最后一题解锁对应的信。
    expect(all).toMatchObject({ riddle: 6, trial: 16, letters: 1, endings: 100, found: 3 });
    expect(all.seconds.reading).toBe(105);
    expect(estimate(data, { ...cfg, clues: 0 }).total).toBe(all.total - 30);
    const short = customProfile(['--cases=1', '--trials=3', '--riddles=2', '--picks']);
    expect(estimate(data, short)).toMatchObject({ riddle: 3, trial: 13, letters: 0 });
    expect(() => estimate(data, { ...short, letters: 1 })).toThrow('余话');
});

it('七局按案数限定普通题与守灯题数，默认只计 336 题，不重复加到全册', () => {
    expect(customProfile(['--picks'])).toMatchObject({ cases: 48, riddles: 144, trials: 192 });
    expect(customProfile([])).toMatchObject({ cases: 48, riddles: 384, trials: 384 });
    expect(estimate(content, customProfile(['--picks', '--cases=0']))).toMatchObject({
        battle: 10.5, growth: 11, riddle: 0, trial: 0, letters: 0
    });
    for (const arg of ['--riddles=4', '--trials=5', '--picks=1']) {
        expect(() => customProfile(['--picks', '--cases=1', arg])).toThrow();
    }
});

it('逐案赴约按委托题号计算；同样选 48 道守灯，按编号前缀只解锁六封信', () => {
    const letters = Array.from({ length: 48 }, (_, i) => ({
        trial: lanternEpilogue(i + 1).id - 384, size: 60
    }));
    const data = {
        ...content, letters,
        cases: Array(48).fill(content.cases[0]),
        riddles: Array(384).fill(1),
        trials: Array.from({ length: 384 }, (_, i) => i + 1)
    };
    const routes = routeEstimates(data);
    expect(estimate(data, customProfile(['--trials=48'])).letters).toBe(6);
    expect(routes.commissions).toMatchObject({
        riddles: 0, trials: 48,
        中等: { letters: 48, trial: letters.reduce((total, letter) => total + letter.trial, 0) }
    });
    expect(routes.picks).toMatchObject({ riddles: 144, trials: 192, 中等: estimate(data, customProfile(['--picks'])) });
    expect(routes.standard).toMatchObject({ riddles: 384, trials: 0, 中等: { letters: 0 } });
    expect(routes.picksAndStandard).toMatchObject({ riddles: 384, trials: 192, 中等: { trial: routes.picks.中等.trial } });
    expect(routes.all).toMatchObject({ riddles: 384, trials: 384, 中等: estimate(data, customProfile([])) });
});

it('主卷与逐案路线分清操作、故事回信与可选旁证，三档速度均按未舍入值算', () => {
    const data = {
        ...content, cases: content.cases.slice(0, 1),
        letters: [{ trial: 2, size: 70 }], riddles: Array(8).fill(1), trials: [3, 4, 4, 4, 4, 4, 5, 5]
    };
    const { main, cases, commissions, picks, all } = routeEstimates(data);
    const active = 30.5 * 15 + 22 * 8;
    expect(main.中等).toMatchObject({ total: 10.5 * 15 + 11 * 8, found: 0, letters: 0 });
    expect(cases.中等).toMatchObject({ active, letters: 0, found: 3, total: active + 110 / 6 });
    expect(commissions.中等).toMatchObject({
        active: active + 4 * 18, withoutClues: active + 4 * 18 + 20, total: active + 4 * 18 + 30
    });
    expect(picks).toMatchObject({ riddles: 3, trials: 4, 中等: { riddle: 3, trial: 17, letters: 1 } });
    expect(all.熟练.total).toBe(30.5 * 10 + 22 * 5 + (8 + 33) * 12 + 180 / 8);
    const quick = 30.5 * 6 + 22 * 3 + (8 + 33) * 7;
    expect(all.快手跳读).toMatchObject({ active: quick, withoutClues: quick, total: quick });
});

it('七局后每案另荐一局只增加所选题的参考解回合，不重复算信件、双途或全册', () => {
    const data = {
        ...content,
        cases: Array(48).fill(content.cases[0]),
        letters: Array.from({ length: 48 }, (_, i) => ({ trial: lanternEpilogue(i + 1).id - 384, size: 60 })),
        riddles: Array(384).fill(0), trials: Array(384).fill(0)
    };
    let extraRounds = 0;
    for (let i = 1; i <= 48; i++) {
        const { id } = extraRiddle(i);
        const turns = getRiddle(id).solution.filter(turn => turn.monsters.some(m => m.hp > 0)).length;
        const book = id <= 384 ? data.riddles : data.trials;
        book[(id - 1) % 384] = turns;
        extraRounds += turns;
    }
    const { picks, picksAndExtra, all } = routeEstimates(data);
    expect(picks.中等).toMatchObject({ riddle: 0, trial: 0 });
    expect(picksAndExtra.riddles + picksAndExtra.trials).toBe(336 + 48);
    expect(picksAndExtra.中等.letters).toBe(48);
    expect(all.riddles + all.trials).toBe(768);
    expect(all.中等.riddle + all.中等.trial).toBe(extraRounds);
    for (const [pace, seconds] of Object.entries({ 中等: 18, 熟练: 12, 快手跳读: 7 })) {
        const base = picks[pace];
        const added = picksAndExtra[pace];
        expect(added.seconds.reading).toBe(base.seconds.reading);
        for (const key of ['active', 'withoutClues', 'total']) {
            expect(added[key] - base[key]).toBeCloseTo(extraRounds * seconds, 8);
        }
    }
});
