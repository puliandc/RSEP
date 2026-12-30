// @vitest-environment node
import { expect, it } from 'vitest';
import { CaseStories } from '../../js/levels/CaseStories.js';
import { caseEvidence } from '../../js/levels/CaseEvidence.js';
import { lanternEpilogue } from '../../js/levels/LanternEpilogues.js';
import { storyLines } from '../../js/render/StoryLines.js';

const cases = CaseStories.flatMap(region => region.cases);
const pages = cases.flatMap(story => story.pages);
const evidence = cases.map((_, i) => caseEvidence(i + 1));
const letters = cases.map((_, i) => lanternEpilogue(i + 1));
const forbidden = /^[，。、！？；：」』”’》）】]|[「『“‘《（【]$/u;

it.each([
    ['手记', pages, 3, [20, 18]],
    ['旁证', evidence.flatMap(row => row.clues.map(c => c.text)), 2, [20, 19]],
    ['传闻', evidence.map(row => row.rumor), 2, [20, 18]],
    ['回信', letters.map(row => row.ending), 4, [18, 17]],
    ['带引号的委托', letters.map(row => '「' + row.request + '」'), 2, [19, 18]]
])('%s 在原行宽与加大字号后行数合规，原文无删改，无孤字和标点顶行', (_, texts, maxRows, widths) => {
    for (const width of widths) {
        for (const text of texts) {
            const lines = storyLines(text, width);
            expect(lines.join('')).toBe(text);
            expect(lines.length).toBeLessThanOrEqual(maxRows);
            expect(lines.every(line => !forbidden.test(line) && line.length >= 6 && line.length <= width)).toBe(true);
        }
    }
});

it('第六案第二页照着两处停顿分行，末尾的“一样。”与前文同排', () => {
    const text = cases[5].pages[1];
    const expected = ['你请两家把收条取来。东家卖鱼，', '西家箍桶，两家隔着两条街，', '收条上的指印却连缺口都一样。'];
    expect(storyLines(text, 18)).toEqual(expected);
    expect(storyLines(text, 20)).toEqual(expected);
});

it('能放下一句短对白时保留成对引号，行末句号和引号不拆开', () => {
    expect(storyLines('船夫抬手，招呼道：「别忘了灯。」我转身应了一声。', 10)).toEqual([
        '船夫抬手，招呼道：', '「别忘了灯。」', '我转身应了一声。'
    ]);
    expect(storyLines('「灯替你点着呢，可别走散了！」', 10)).toEqual(['「灯替你点着呢，', '可别走散了！」']);
});

it('保留空文、短句和补充平面的汉字，不把代理对拆成两行', () => {
    expect(storyLines('', 18)).toEqual([]);
    expect(storyLines('夜里有雨。', 18)).toEqual(['夜里有雨。']);
    expect(storyLines('甲乙𠀀丙丁戊', 3)).toEqual(['甲乙𠀀', '丙丁戊']);
});

it('同页三份旁证和传闻可直接复用，切换字号不取旧布局', () => {
    const rows = [...evidence[0].clues.map(clue => clue.text), evidence[0].rumor];
    const first = rows.map(text => storyLines(text, 20));
    rows.forEach((text, i) => {
        expect(storyLines(text, 20)).toBe(first[i]);
        expect(Object.isFrozen(first[i])).toBe(true);
    });
    const narrow = storyLines(rows[0], 12);
    expect(narrow.length).toBeGreaterThan(first[0].length);
    expect(narrow.join('')).toBe(rows[0]);
});
