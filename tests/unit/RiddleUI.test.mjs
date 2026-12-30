// @vitest-environment node
import assert from 'node:assert/strict';
import { describe, expect, it } from 'vitest';
import { RIDDLE_COUNT } from '../../js/CaseBook.js';
import { GameConfig } from '../../js/GameConfig.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import {
    drawRiddleMarks, drawRiddleStrip, drawRiddleResult, drawRiddleHint, hintLayout
} from '../../js/render/RiddleUI.js';

const strip = {
    skillButton: { x: 32, y: 798, w: 156, h: 86 },
    autoAssignBtn: { x: 562, y: 798, w: 156, h: 86 }
};
const end = {
    panel: { x: 45, y: 198, w: 660, h: 820 },
    retryBtn: { x: 65, y: 862, w: 300, h: 104 },
    menuBtn: { x: 385, y: 862, w: 300, h: 104 },
    recoverBtn: { x: 65, y: 990, w: 620, h: 96 }
};

function check(...points) {
    assert.ok(points.every(Number.isInteger), '绘制坐标应为整数');
}

function render(id, page = 0) {
    const riddle = getRiddle(id);
    const state = {
        riddle, phase: 'energy', monsters: riddle.monsters.map(m => ({ ...m })),
        player: { ...riddle.playerStart, hp: riddle.hp }, stats: { turnsTaken: 1 },
        ui: { dialog: { kind: 'riddleHint', page } }
    };
    const text = [];
    const boxes = [];
    const ctx = {
        save() {}, restore() {}, beginPath() {}, stroke() {}, fill() {}, closePath() {},
        moveTo: check, lineTo: check,
        fillText(value, x, y, w) {
            check(x, y);
            text.push({ value, x, y, w, fill: this.fillStyle });
        },
        fillRect(x, y, w, h) {
            check(x, y, w, h);
            boxes.push({ x, y, w, h, fill: this.fillStyle });
        },
        strokeRect(x, y, w, h) {
            check(x, y, w, h);
            boxes.push({ x, y, w, h, stroke: this.strokeStyle });
        }
    };
    return { state, ctx, boxes, text, labels: () => text.map(t => t.value) };
}

describe('残局战场', () => {
    it('故人折目常显破局所需道行，连伤后标明可普通破局并可再试', () => {
        const view = render(56);
        view.state.riddle = { ...view.state.riddle, keepHp: 3 };
        drawRiddleStrip(view, strip);
        expect(view.labels()).toContain('保3点');
        expect(view.labels()).not.toContain('余3点');
        view.text.length = 0;
        view.state.player.hp = 2;
        drawRiddleStrip(view, strip);
        expect(view.labels()).toContain('差1点');
        expect(view.labels()).not.toContain('保3点');
    });

    it('灯标远离落点与费用，首妖的旗记跟随移动，击杀后消失', () => {
        const view = render(17);
        const chief = view.state.monsters[0];
        chief.visualX = 1.234;
        drawRiddleMarks(view);
        expect(view.text.find(t => t.value === '灯')).toMatchObject({ x: 146, y: 415 });
        expect(view.boxes.some(b => b.stroke && b.x === 200 && b.w === 96)).toBe(true);
        chief.hp = 0;
        view.boxes.length = 0;
        drawRiddleMarks(view);
        expect(view.boxes.some(b => b.w === 96)).toBe(false);
        const clear = render(1);
        drawRiddleMarks(clear);
        expect(clear.boxes).toEqual([]);
    });

    it.each([[1, '清场后收剑'], [9, '斩首妖后收剑'], [17, '斩首妖 · 灯上收剑'], [25, '清场 · 灯上收剑']])(
        '第 %i 题常显目标与进度，末回合不预告后续骰面', (id, goal) => {
            const view = render(id);
            drawRiddleStrip(view, strip);
            expect(view.labels()).toEqual(expect.arrayContaining(['提示', '重来', goal, '末回合 · 收剑后须存活']));
            expect(view.labels()).not.toContain('下回合');
            const middle = view.text.filter(t => t.x === 375);
            expect(middle).toHaveLength(2);
            expect(middle.every(t => t.value.length <= 13 && t.w <= 332)).toBe(true);
        });

    it('首妖已斩但小妖仍活时，只核对站灯进度', () => {
        const view = render(17);
        view.state.monsters[0].hp = 0;
        drawRiddleStrip(view, strip);
        expect(view.labels()).toContain('首妖已斩 · 未到灯');
        Object.assign(view.state.player, view.state.riddle.lamp);
        drawRiddleStrip(view, strip);
        expect(view.labels()).toContain('首妖已斩 · 已到灯');
    });

    it('掷骰、妖袭和移步时禁用提示和重来', () => {
        for (const [phase, moving] of [['rolling', false], ['monster_move', false], ['adventurer', true], ['adventurer', false]]) {
            const view = render(1);
            view.state.phase = phase;
            view.state.player.isMoving = moving;
            drawRiddleStrip(view, strip);
            const keys = view.text.filter(t => t.value === '提示' || t.value === '重来');
            expect(keys.every(t => t.fill === GameConfig.COLORS.TEXT)).toBe(phase === 'adventurer' && !moving);
        }
    });

    it('底部骰面属于下一回合，保持红一红四和原有骰点', () => {
        const view = render(384);
        view.state.stats.turnsTaken = 2;
        drawRiddleStrip(view, strip);
        const pips = view.boxes.filter(b => b.y >= 1270 && b.y + b.h <= 1320 &&
            [GameConfig.COLORS.UI_DICE_INK, '#c93022'].includes(b.fill));
        expect(view.labels()).toContain('第 2 / 3 回合');
        expect(pips.filter(p => p.fill === '#c93022')).toHaveLength(4);
        expect(pips.filter(p => p.fill === GameConfig.COLORS.UI_DICE_INK)).toHaveLength(8);
    });
});

describe('残局思路和解法', () => {
    it('初始不揭示完整解法，关闭、翻页文字落在对应命中区内', () => {
        const view = render(384);
        drawRiddleHint(view);
        expect(view.labels()).toContain(view.state.riddle.hint);
        expect(view.labels()).toContain(view.state.riddle.reason);
        expect(view.labels()).not.toContain('参考解法');
        for (const [key, title] of [['previous', '回思路'], ['next', '看解法'], ['close', '收起']]) {
            const rect = hintLayout[key];
            const text = view.text.find(t => t.value === title);
            expect(text.x).toBe(rect.x + rect.w / 2);
            expect(Math.abs(text.y - rect.y - rect.h / 2)).toBeLessThan(2);
        }
    });

    it('重复落点并列显示，不覆盖第 1 步和第 5 步', () => {
        const view = render(90, 1);
        drawRiddleHint(view);
        const lamp = view.text.filter(t => t.y >= 408 && t.y < 472 && t.x > 120 && t.x < 184);
        expect(lamp.map(t => t.value)).toEqual(['1', '5']);
        expect(view.boxes.some(b => b.stroke && b.x === 124 && b.y === 412 && b.w === 56)).toBe(true);
        expect(view.labels()).toContain('已到末页');
        expect(view.labels()).toContain('5　移到1列3行');
    });

    it('所有题逐页显示该回合的配骰、开局敌位和有序步骤，与玩家当前局面无关', () => {
        for (let id = 1; id <= RIDDLE_COUNT; id++) {
            const view = render(id);
            view.state.monsters = [];
            view.state.riddle.solution.forEach((turn, i) => {
                view.state.ui.dialog.page = i + 1;
                view.text.length = 0;
                drawRiddleHint(view);
                const words = view.labels();
                assert.ok(words.includes(`轻功配 ${turn.dice[0]}`) && words.includes(`降伏配 ${turn.dice[1]}`) &&
                    words.includes(`护体配 ${turn.dice[2]}`));
                const steps = view.text.filter(t => /^\d　/.test(t.value));
                assert.equal(steps.length, turn.steps.length);
                turn.steps.forEach((step, j) => {
                    const point = step.attack ? turn.monsters.find(m => m.id === step.attack) : step;
                    assert.ok(steps[j].value.includes(`${point.x + 1}列${point.y + 1}行`));
                    assert.ok(steps[j].y >= 800 && steps[j].y <= 997);
                    const cell = view.text.filter(t => Math.abs(t.x - (152 + 64 * point.x)) < 31
                        && Math.abs(t.y - (312 + 64 * point.y)) < 31);
                    const markers = cell.filter(t => t.value === String(j + 1));
                    assert.equal(markers.length, 1, `第 ${id} 题第 ${i + 1} 回合第 ${j + 1} 步应在图中标出`);
                    assert.ok(cell.every(t => t === markers[0] || Math.max(Math.abs(t.x - markers[0].x),
                        Math.abs(t.y - markers[0].y)) >= 24), '同格标记不相互覆盖');
                });
                assert.ok(words.includes(i + 1 === view.state.riddle.rolls.length ? '已到末页' : '下一回合'));
            });
        }
    });
});

describe('残局结算', () => {
    it('死亡优先于未完成目标，回合耗尽区分剩余首妖和未到灯', () => {
        const view = render(17);
        view.state.phase = 'riddle_lost';
        drawRiddleResult(view, end);
        expect(view.labels().join('')).toMatch(/回合已尽.*红旗首妖余1血.*未站在灯上（1列3行）/);
        expect(view.labels()).toEqual(expect.arrayContaining(['重来', '回目录', '看解法']));
        view.text.length = 0;
        view.state.player.hp = 0;
        view.state.lastHit = { attack: 7, defense: 3, damage: 2 };
        drawRiddleResult(view, end);
        expect(view.labels()).toContain('合击 7 ÷ 护体 3，损 2 道行');
        expect(view.labels().join('')).not.toContain('回合已尽');
    });

    it('破局后可进下一题，委托与末题可读余话或回目录', () => {
        for (const id of [1, 386, RIDDLE_COUNT]) {
            const view = render(id);
            view.state.phase = 'riddle_win';
            view.state.monsters = [];
            drawRiddleResult(view, end);
            expect(view.labels()).toContain('此局已破');
            expect(view.labels().includes('下一题')).toBe(id === 1);
            expect(view.labels().includes('读余话')).toBe(id !== 1);
            expect(view.labels().filter(text => text === '回目录')).toHaveLength(1);
            expect(view.labels().join('')).not.toMatch(/广告|复活|重投/);
        }
    });
});
