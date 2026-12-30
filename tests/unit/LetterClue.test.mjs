// @vitest-environment node
import assert from 'node:assert/strict';
import { it } from 'vitest';
import { CASE_COUNT } from '../../js/CaseBook.js';
import { caseEvidence } from '../../js/levels/CaseEvidence.js';
import { lanternEpilogue } from '../../js/levels/LanternEpilogues.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { drawRiddleHint } from '../../js/render/RiddleUI.js';
import { traceTrial } from '../../scripts/check-lantern-trials.mjs';

function hint(riddle, page = 0) {
    const rows = [];
    const ctx = {
        save() {}, restore() {}, fillRect() {}, strokeRect() {},
        beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {},
        fillText(value, x, y, width) {
            const size = Number(this.font.match(/(\d+)px/)[1]);
            rows.push({ value, x, y, width, size });
        }
    };
    const state = { riddle, ui: { dialog: { kind: 'riddleHint', page } } };
    drawRiddleHint({ ctx, state });
    return rows;
}

it('首三封分别解释破防留骰、留轻功换位和承受合击，完整配法留给解法页', () => {
    const lines = id => hint(getRiddle(id)).map(row => row.value).join('\n');
    const first = lines(386);
    assert.match(first, /神龙防5，基础降伏1，先攻再走/);
    assert.match(first, /若合击12，护体配5损1，配4损2/);
    assert.match(first, /白狐去留决定结局/);
    assert.match(first, /引路人也会合击/);
    assert.doesNotMatch(first, /轻功配|降伏配|2列3行/);
    assert.match(lines(397), /先到5列4行，备6点轻功分2次走\n灯魅防3，出剑后再移步可避开合击/);
    assert.match(lines(408), /先到5列4行，备6点轻功\n若合击14，护体配2损2，配1损3/);
    assert.match(lines(443), /石将防5，基础降伏2，原地出剑/);
    const answer = hint(getRiddle(386), 1).map(row => row.value);
    for (const text of ['轻功配 1', '降伏配 4', '护体配 5', '2　移到2列3行']) assert.ok(answer.includes(text));
});

it('逐封用实际战斗核对首步、预留点数和同走法护体收益，思路框两行不挤压', () => {
    for (let i = 1; i <= CASE_COUNT; i++) {
        const trial = getRiddle(lanternEpilogue(i).id);
        const why = `第 ${i} 封，第 ${trial.id} 题`;
        const { solution: [turn] } = traceTrial(trial);
        const rows = hint(trial).filter(row => row.y > 770 && row.y < 900);
        assert.equal(rows.length, 2, why);
        const [opening, reason] = rows.map(row => row.value);
        for (const { size, value, width, x } of rows) {
            assert.ok(size >= 28 && x === 375 && [...value].length * size <= width, why);
            assert.doesNotMatch(value, /undefined|NaN|差0点|差-/, why);
        }
        assert.ok(rows[1].y - rows[0].y >= 44, why);
        const [step] = turn.steps;
        if (step.attack) {
            const target = trial.monsters.find(m => m.id === step.attack);
            assert.ok(opening.includes(target.name + '防' + target.defense), why);
            assert.ok(opening.includes(turn.steps.some(s => !s.attack) ? '先攻再走' : '原地出剑'), why);
        } else {
            assert.ok(opening.includes(`${step.x + 1}列${step.y + 1}行`), why);
            assert.ok(opening.includes(`备${turn.dice[0] + trial.stats.speed}点轻功`), why);
        }
        const comparison = reason.replace('免伤', '损0').match(/若合击(\d+)，护体配(\d)损(\d)，配(\d)损(\d)/);
        if (comparison) {
            const [, power, guard, loss, smaller, worse] = comparison.map(Number);
            assert.equal(power, turn.power, why);
            assert.equal(guard, turn.dice[2], why);
            assert.ok(turn.dice.includes(smaller) && smaller < guard && worse > loss, why);
            assert.equal(loss, Math.floor(power / (trial.stats.defense + guard)), why);
            assert.equal(worse, Math.floor(power / (trial.stats.defense + smaller)), why);
        }
        if (reason.includes('避开合击')) assert.equal(turn.power, 0, why);
        if (reason.includes('两剑')) assert.equal(turn.steps.filter(s => s.attack).length, 2, why);
    }
});

it('第 4 和 47 案传闻指向对应的引路人，不把其余目标一并保护', () => {
    for (const id of [4, 47]) {
        const { monsters, kind } = getRiddle(lanternEpilogue(id).id);
        assert.equal(kind, 'spare');
        assert.ok(caseEvidence(id).rumor.includes(monsters[1].name));
    }
});
