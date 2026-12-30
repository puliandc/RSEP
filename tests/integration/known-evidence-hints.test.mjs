// @vitest-environment node
import assert from 'node:assert/strict';
import { it } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { CASE_COUNT, emptyBook } from '../../js/CaseBook.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { firstExchange } from '../../js/levels/CaseHints.js';
import { LevelData } from '../../js/levels/LevelData.js';

function opening(caseId, board, evidence) {
    const state = new GameState();
    state.caseId = caseId;
    state.book = emptyBook();
    if (caseId) state.book.cases[caseId] = { evidence };
    Main.prototype.loadLevel.call({ gameState: state, randomizeTileMaps() {}, updateUiLayout() {} }, board);
    return state;
}

it('逐层按已得旁证位替换开场提示，原图和未得旁证的指引不变', () => {
    for (let id = 1; id <= CASE_COUNT; id++) {
        const seen = new Set();
        for (let floor = 1; floor <= 12; floor++) {
            const board = getCaseBoard(id, floor);
            const original = board.subtitle;
            const why = `第 ${id} 案第 ${floor} 层`;
            const bit = board.evidence ? 1 << board.evidence.index : 0;
            const { levelSubtitle: text, evidence } = opening(id, board, bit);
            assert.equal(evidence, null, why);
            assert.doesNotMatch(text, /证|undefined|NaN/, why);
            assert.ok(text.length > 0 && text.length <= 19 && !seen.has(text), why);
            seen.add(text);
            if (!bit) {
                assert.equal(text, original, why);
                continue;
            }
            const exchange = firstExchange(id, board);
            if (exchange.here.power !== exchange.there.power) {
                assert.ok(text.includes(`合击${exchange.here.power}→${exchange.there.power}`), why);
            }
            const missing = opening(id, board, 7 ^ bit);
            assert.equal(missing.levelSubtitle, original, why);
            assert.deepEqual(missing.evidence, { ...board.evidence, taken: false }, why);
            assert.match(original, /证/, why);
        }
    }
});

it('补证专用指引和主卷开场原样保留', () => {
    const revisit = { ...getCaseBoard(1, 9), subtitle: '先经过「证」字格，再斩最后一妖' };
    assert.equal(opening(1, revisit, 5).levelSubtitle, revisit.subtitle);
    assert.equal(opening(null, LevelData[0]).levelSubtitle, LevelData[0].subtitle);
});
