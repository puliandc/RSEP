// @vitest-environment node
import { expect, it } from 'vitest';
import { CASE_COUNT, caseStory } from '../../js/CaseBook.js';
import { caseEvidence } from '../../js/levels/CaseEvidence.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { evidenceQuestion } from '../../js/levels/EvidenceQuestions.js';
import { evidenceFloors } from '../../js/levels/RevisitDice.js';

it('按真实案号和旁证序号配对，每个问题在手机一行内，不重复，不预告答案', () => {
    const seen = new Set();
    const skipped = [];
    for (let id = 1; id <= CASE_COUNT; id++) {
        const { clues } = caseEvidence(id);
        evidenceFloors.forEach((floor, index) => {
            expect(getCaseBoard(id, floor).evidence.index).toBe(index);
            const question = evidenceQuestion(id, index);
            if (question === '') {
                skipped.push([id, index]);
                return;
            }
            expect(question).toMatch(/^[^？\s]{5,11}？$/u);
            expect(seen.has(question)).toBe(false);
            expect(clues[index].text).not.toContain(question);
            seen.add(question);
        });
    }
    expect(skipped).toEqual([[15, 1], [24, 2], [37, 1]]);
});

it('进第五层前只接前两页，进第九和十一层共用前三页，不依赖结案或前一条旁证', () => {
    const examples = [
        [6, 0, '指印', '指印为何都缺一角？', '割破了指头'],
        [2, 1, '碗底', '碗里那位惯用哪只手？', '左手'],
        [41, 1, '一粒米', '米上还写了什么？', '多放肉'],
        [4, 2, '街坊们', '街坊急着要回东西吗？', '不急用'],
        [48, 2, '碗', '陶嫂怎么认自家的碗？', '小豁子']
    ];
    for (const [id, index, known, question, answer] of examples) {
        const prior = caseStory(id).pages.slice(0, index === 0 ? 2 : 3).join('');
        expect(prior).toContain(known);
        expect(evidenceQuestion(id, index)).toBe(question);
        expect(caseEvidence(id).clues[index].text).toContain(answer);
        expect(question).not.toContain(answer);
    }
});

it('无对应案卷或旁证时保持空白，不将序号误解析成数组属性', () => {
    for (const id of [null, undefined, '1', 0, -1, 1.5, CASE_COUNT + 1, NaN]) {
        expect(evidenceQuestion(id, 0)).toBe('');
    }
    for (const index of [null, undefined, -1, 0.5, 3, '0', 'length']) {
        expect(evidenceQuestion(1, index)).toBe('');
    }
});
