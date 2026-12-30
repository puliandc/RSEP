// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { caseEvidence } from '../../js/levels/CaseEvidence.js';
import { CaseStories } from '../../js/levels/CaseStories.js';

const stories = CaseStories.flatMap(region => region.cases);
const files = stories.map((_, i) => caseEvidence(i + 1));
const clues = files.flatMap(file => file.clues);

describe('画外异闻 · 旁证与守灯传闻', () => {
    it('每案有三件具名旁证，案号从一开始', () => {
        expect(files).toHaveLength(48);
        for (const file of files) expect(file.clues).toHaveLength(3);
        expect(new Set(clues.map(clue => clue.title)).size).toBe(144);
        for (const invalid of [0, -1, 1.5, '1', 49, NaN, undefined]) {
            expect(() => caseEvidence(invalid)).toThrow(RangeError);
        }
    });

    it('题名二至六字，正文一两句，守灯传闻一句，字数含标点', () => {
        for (const { title, text } of clues) {
            expect(title).toMatch(/^\p{Script=Han}{2,6}$/u);
            expect(text, title).toMatch(/^[\p{Script=Han}，。！？、]{16,42}$/u);
            expect(text, title).toMatch(/^(?:[^。！？]+[。！？]){1,2}$/u);
        }
        for (const { rumor } of files) {
            expect(rumor).toContain('灯');
            expect(rumor).toMatch(/^[\p{Script=Han}，、]{13,31}[。！？]$/u);
        }
    });

    it('旁证与传闻不复用案中手记的原句，彼此也不重复整句', () => {
        const sentences = text => text.split(/[。！？]/u).filter(Boolean);
        const seen = new Set(stories.flatMap(story => story.pages.flatMap(sentences)));
        for (const { clues, rumor } of files) {
            for (const text of [...clues.map(item => item.text), rumor]) {
                for (const sentence of sentences(text)) {
                    expect(seen.has(sentence), sentence).toBe(false);
                    seen.add(sentence);
                }
            }
        }
    });

    it('按案中手记每行二十字排版，标点不落行首', () => {
        const texts = [...clues.map(clue => clue.text), ...files.map(file => file.rumor)];
        for (const text of texts) {
            for (let start = 20; start < text.length; start += 20) {
                expect(text[start], text).not.toMatch(/[，。！？、]/u);
            }
        }
    });

    it('关键人物不能在手记首次透露身份之前就被旁证点名', () => {
        const names = ['陶嫂', '阿顺', '小满', '何素', '陆院正', '郎中', '河神', '钱满仓', '老顾', '顾小六', '胖鲤'];
        const floors = [5, 9, 11];
        let earlier = '';
        stories.forEach(({ title, pages }, i) => {
            files[i].clues.forEach((clue, j) => {
                const known = earlier + pages.slice(0, j === 0 ? 2 : 3).join('');
                for (const name of names) {
                    if ((clue.title + clue.text).includes(name)) {
                        expect(known, `${title}第${floors[j]}层 · ${clue.title}`).toContain(name);
                    }
                }
            });
            earlier += pages.join('');
        });
    });
});
