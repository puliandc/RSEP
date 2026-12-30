// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CaseStories } from '../../js/levels/CaseStories.js';

const regions = ['渡口', '纸坊', '山寺', '荒驿', '盐井', '戏楼', '药谷', '鬼市', '镜湖', '雪关', '龙宫', '画院'];
const stories = CaseStories.flatMap(region => region.cases);
const pages = stories.flatMap(story => story.pages);

describe('画外异闻', () => {
    it('十二地按故事顺序各收四案，每案四页，地区和案名不重名', () => {
        expect(CaseStories.map(region => region.name.slice(-2))).toEqual(regions);
        for (const { name, cases } of CaseStories) {
            expect(name).toMatch(/^\p{Script=Han}{2,4}$/u);
            expect(cases, name).toHaveLength(4);
        }
        expect(new Set(stories.map(story => story.title)).size).toBe(48);
        for (const { title, pages } of stories) {
            expect(title).toMatch(/^\p{Script=Han}{3,6}$/u);
            expect(pages, title).toHaveLength(4);
        }
    });

    it('正文各页独立，不重复整段或整句，主角在每案中亲自参与', () => {
        expect(new Set(pages).size).toBe(192);
        const seen = new Set();
        for (const { title, pages } of stories) {
            expect(pages.join(''), title).toContain('你');
            for (const page of pages) {
                for (const line of page.split(/[。！？]/u)) {
                    if ([...line].length < 8) continue;
                    expect(seen.has(line), title + ' · ' + line).toBe(false);
                    seen.add(line);
                }
            }
        }
    });

    it('每页按二十字折行至多三行，不含空白，标点不落在行首', () => {
        const issues = [];
        for (const { title, pages } of stories) {
            pages.forEach((page, index) => {
                const chars = [...page];
                const lineStartsWithPunctuation = [0, 20, 40].some(start => /[，。！？、]/u.test(chars[start] ?? ''));
                if (!chars.length || chars.length > 60 || /\s/u.test(page) || lineStartsWithPunctuation) {
                    issues.push([title, index + 1, page]);
                }
            });
        }
        expect(issues).toEqual([]);
    });
});
