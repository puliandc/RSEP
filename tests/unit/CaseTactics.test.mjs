// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { GameConfig } from '../../js/GameConfig.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { Renderer } from '../../js/render/Renderer.js';
import { drawPracticeFocus } from '../../js/render/PracticeOverlay.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { drawActionStrip, drawSigilTip, drawThreatBar, drawTurnSummary } from '../../js/render/Tactics.js';
import SlotComponent from '../../js/render/ui/SlotComponent.js';

const { UI } = GameConfig;
const layout = {
    diceTray: { x: 32, y: UI.BOTTOM_UI_START, w: 686, h: 116 },
    skillButton: { x: 32, y: 798, w: 156, h: 86 },
    autoAssignBtn: { x: 562, y: 798, w: 156, h: 86 },
    threatBar: { x: 32, y: UI.THREAT_BAR_Y, w: 686, h: UI.THREAT_BAR_HEIGHT }
};

function screen(caseId = null) {
    const state = new GameState();
    state.turnSystem = new TurnSystem(state);
    state.caseId = caseId;
    state.sigils = [{ x: 1, y: 0 }, { x: 2, y: 0 }];
    Object.assign(state.player, { baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2 });
    state.energyDice = [
        { value: 3, assignedTo: 'footwork' },
        { value: 2, assignedTo: 'subjugation' },
        { value: 1, assignedTo: 'goldenBell' }
    ];
    state.turnSystem.recomputeAllocations();
    state.turnSystem.updateMonsterIntents();
    const lines = [];
    const ctx = {
        save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
        fill() {}, fillRect() {}, strokeRect() {}, stroke() {},
        fillText(text, x, y, width) {
            const size = Number(this.font.match(/(\d+)px/)[1]);
            lines.push({ text, x, y, width, size, color: this.fillStyle });
        }
    };
    return { ctx, state, lines, text: () => lines.map(line => line.text).join('|') };
}

it.each([[4, 0], [0, 4], [1, 4]])('原地损 %i、落点损 %i，红色致命提示只跟随对应位置', (current, next) => {
    const view = screen();
    view.state.player.hp = 3;
    view.state.monsters = [{ hp: 1 }];
    view.state.threatPreview.predictedDamage = current;
    view.state.turnSystem.plannedLanding = { threat: { totalAttack: next * 3, defense: 3, predictedDamage: next } };
    drawThreatBar(view, layout.threatBar);
    const [, arrow, here, there] = view.lines;
    expect(arrow.text).toBe('→');
    for (const [line, label, loss] of [[here, '原地', current], [there, '落点', next]]) {
        expect(line.text).toContain(label + (loss ? '损' + loss : '免伤'));
        expect(line.text.includes('致命')).toBe(loss >= 3);
        expect(line.color).toBe(loss >= 3 ? '#ff8375' : loss ? '#ffcd86' : '#81eacb');
    }
    expect(here.x - here.width).toBeGreaterThan(view.lines[0].x + view.lines[0].width);
    expect(there.x + there.width).toBeLessThan(layout.threatBar.x + layout.threatBar.w);
});

describe('拔剑后的进攻提示', () => {
    function hand(level) {
        const view = screen();
        const { state } = view;
        Object.assign(state.player, level.playerStart, { class: 'swordMaster' });
        Object.assign(state, { walls: level.walls, monsters: level.monsters, sigils: level.sigils || [] });
        [6, 4, 1].forEach((value, i) => { state.energyDice[i].value = value; });
        return view;
    }

    it('主卷第一手有 11 个可达格却没有能出剑的落点，异闻第一案可以走攻', () => {
        const main = hand(LevelData[0]);
        const side = hand(getCaseBoard(1, 1));
        side.state.caseId = 1;
        for (const view of [main, side]) {
            expect(view.state.turnSystem.beginAdventurerPhase()).toBe(true);
            drawActionStrip(view, layout);
        }
        expect(main.state.turnSystem.getReachableTiles()).toHaveLength(11);
        expect(main.text()).toContain('还够不到');
        expect(main.text()).not.toContain('走到射程内');
        expect(side.text()).toContain('走到射程内');
    });

    it('试配退出旧检视，换成轻功也给出这套的低损格，并在换前说明代价', () => {
        const view = hand(LevelData[0]);
        const { ui, turnSystem: rules } = view.state;
        Object.assign(ui, { inspectedMonsterId: 'm2', inspectionUntil: Date.now() + 2000 });
        rules.autoAssignDice();
        expect(ui).toMatchObject({ inspectedMonsterId: null, inspectionUntil: 0 });
        drawActionStrip(view, layout);
        expect(view.text()).toContain('金框免伤');
        expect(view.text()).toContain('预演损2');
        rules.autoAssignDice();
        expect(rules.plannedLanding?.threat.predictedDamage).toBe(2);
        view.lines.length = 0;
        drawActionStrip(view, layout);
        expect(view.text()).toContain('原配免伤');
    });

    it('正在走攻的金标不等于原地可斩，走过证格前也不会把目标改标为留', () => {
        const view = screen();
        const { state, ctx } = view;
        const monster = { hp: 1, defense: 4, id: 'm1' };
        const tile = { x: 1, y: 2, cost: 2 };
        Object.assign(state, {
            monsters: [monster], selectedTile: tile, phase: 'adventurer',
            revisit: { index: 1 }, evidence: { ...tile, taken: false }
        });
        state.turnSystem.strikeCue = { monster, tile, tier: 2, hits: 1 };
        const draw = (...args) => Renderer.prototype.drawMonsterStatus.call({ ctx, state }, monster, 75, 180, ...args);
        draw(0, true);
        expect(view.text()).toContain('走斩');
        expect(view.text()).not.toContain('留');
        state.selectedTile = null;
        state.evidence.taken = true;
        view.lines.length = 0;
        draw(1, false);
        expect(view.text()).toBe('斩');
    });
});

describe('异闻战术提示', () => {
    it('按实际移动耗点预演，保留金框时不把落点说成脚下', () => {
        const view = screen(5);
        const { state, lines } = view;
        state.turnBonus = { speed: 0, attack: 0, range: 1 };
        state.turnSystem.recomputeAllocations();
        state.turnSystem.setLandingPreview(state.sigils[0]);
        drawSigilTip(view, layout);
        expect(lines[1].text).toContain('本回合射程+1');
        expect(lines[1].text).toContain('落点收剑 → 下回合射程+1');
        const selected = state.turnSystem.plannedLanding;
        state.turnSystem.beginAdventurerPhase();
        state.selectedTile = selected;
        drawSigilTip(view, layout);
        expect(lines[3].text).toBe(lines[1].text);
        state.selectedTile = null;
        state.turnSystem.spendFootwork(4);
        Object.assign(state.player, state.sigils[1]);
        state.turnSystem.updateMonsterIntents();
        drawSigilTip(view, layout);
        expect(lines[5].text).toContain('原地在印上 · 条件未满足');
    });

    it('地印额外护体只计入预伤，未配护体时不把最高骰面当作最终上限', () => {
        const view = screen(1);
        const { state } = view;
        state.monsters = [{ id: 'm1', x: 4, y: 0, hp: 1, speed: 2, range: 5, attack: 4 }];
        state.energyDice[2].assignedTo = null;
        state.turnSystem.recomputeAllocations();
        state.turnSystem.updateMonsterIntents();
        state.turnSystem.setLandingPreview(state.sigils[0]);
        drawThreatBar(view, layout.threatBar);
        expect(view.text()).toContain('护体 ≥ 5 可免伤');
        expect(view.text()).not.toContain('护体最高');
        state.energyDice[2].assignedTo = 'goldenBell';
        state.turnSystem.recomputeAllocations();
        state.turnSystem.updateMonsterIntents();
        drawThreatBar(view, layout.threatBar);
        expect(view.text()).toContain('护体3（含印）');
        expect(state.turn.goldenBellTotal).toBe(2);
    });

    it('妖物移位时使用收剑结果，已到期的轻功不再重复提示', () => {
        const view = screen(41);
        view.state.phase = 'monster_move';
        view.state.turnBonus = { speed: 2, attack: 0, range: 0 };
        view.state.sigilAtEnd = { guard: 2, text: '护体+2', next: null };
        drawSigilTip(view, layout);
        expect(view.lines[1].text).toBe('已收剑 · 护体+2');
    });

    it('清场后提示旁证或去处，不再鼓励站印防守', () => {
        const view = screen(2);
        view.state.monsters = [{ hp: 0 }];
        view.state.evidence = { index: 0, taken: true };
        drawSigilTip(view, layout);
        expect(view.text()).toMatch(/取得旁证 · .+\|离开本层后收入手记/);
        view.state.evidence.taken = false;
        drawSigilTip(view, layout);
        expect(view.text()).toContain('结案后可重访此层');
        view.state.evidence = null;
        drawSigilTip(view, layout);
        expect(view.text()).toContain('前方古祠');
        view.state.isBoss = true;
        drawSigilTip(view, layout);
        expect(view.text()).toContain('手记');
        expect(view.text()).not.toMatch(/合击|护体|地印|免伤/);
    });

    it('所有地区的两行提示落在主按钮阴影以下，保留手机可读字号', () => {
        for (let id = 1; id <= 48; id += 4) {
            const view = screen(id);
            view.state.turnBonus = { speed: 0, attack: 2, range: 0 };
            drawSigilTip(view, layout);
            expect(view.lines).toHaveLength(2);
            expect(view.text()).toContain('本回合降伏+2');
            for (const { text, x, y, width, size } of view.lines) {
                expect(x).toBe(375);
                expect(size).toBeGreaterThanOrEqual(25);
                expect(text.length * size).toBeLessThanOrEqual(width);
                expect(y - size / 2).toBeGreaterThan(UI.BUTTON_Y + UI.BUTTON_HEIGHT + 4);
                expect(y + size / 2).toBeLessThan(GameConfig.DESIGN_HEIGHT);
            }
        }
    });

    it('主卷、残局、练习不画印文，练习说明只出现在教学浮窗', () => {
        const view = screen();
        drawSigilTip(view, layout);
        view.state.caseId = 1;
        view.state.riddle = getRiddle(1);
        drawSigilTip(view, layout);
        view.state.riddle = null;
        view.state.practice = {};
        drawSigilTip(view, layout);
        expect(view.lines).toHaveLength(0);
        const note = { action: '先点骰子', reason: '再点护体' };
        view.state.ui.layout = layout;
        drawActionStrip(view, layout, note);
        expect(view.lines).toHaveLength(0);
        drawPracticeFocus(view, note);
        expect(view.text()).toBe('先点骰子|再点护体');
    });
});

describe('地印回合加成与属性槽', () => {
    it.each([
        ['footwork', 'speed', 2, 'footworkTotal', 6],
        ['subjugation', 'attack', 2, 'subjugationTotal', 5],
        ['range', 'range', 1, 'range', 3]
    ])('%s 基础值和临时加成分开显示，总数只加一次，复用后清空', (type, key, value, total, expected) => {
        const { state, ctx, text, lines } = screen(5);
        state.turnBonus = { speed: 0, attack: 0, range: 0, [key]: value };
        state.turnSystem.recomputeAllocations();
        const baseValue = type === 'range' ? 2 : 1;
        const slot = new SlotComponent({
            x: 32, y: UI.SLOT_ROW_Y, width: UI.SLOT_WIDTH, height: UI.SLOT_HEIGHT, type,
            current: state.turn[total], baseValue, turnBonus: state.turnBonus, phase: 'energy',
            assignedCount: Number(type !== 'range'), canAcceptDie: type !== 'range'
        });
        slot.draw(ctx);
        expect(text()).toContain(`基${baseValue}+${value}|${expected}`);
        if (type === 'range') expect(text()).toContain('地印加成');
        lines.length = 0;
        slot.updateValues(baseValue, baseValue, 0, 'energy', baseValue, { turnBonus: null });
        slot.draw(ctx);
        expect(text()).toContain(`基${baseValue}|${baseValue}`);
        expect(text()).not.toContain('地印加成');
    });
});

describe('残局清场', () => {
    it.each([1, 9, 17, 25])('第 %i 局只引导灯位或收剑，无阶梯文案', id => {
        const view = screen();
        const { state } = view;
        state.riddle = getRiddle(id);
        state.phase = 'adventurer';
        if (state.riddle.lamp) {
            const { x, y } = state.riddle.lamp;
            Object.assign(state.player, { x: x ? x - 1 : 1, y });
        }
        drawThreatBar(view, layout.threatBar);
        drawTurnSummary(view, layout.diceTray);
        expect(view.text()).not.toMatch(/阶梯|出口/);
        if (state.riddle.lamp) {
            expect(view.text()).toContain('点灯格走过去，再收剑');
            expect(view.text()).not.toContain('即可过关');
            Object.assign(state.player, state.riddle.lamp);
            drawTurnSummary(view, layout.diceTray);
        }
        expect(view.text()).toContain('点「收剑结束」过关');
    });

    it('末回合灯在轻功范围外时，不再许诺下一回合', () => {
        const view = screen();
        const { state } = view;
        state.riddle = getRiddle(25);
        state.phase = 'adventurer';
        state.turn.footworkRemaining = 1;
        state.stats.turnsTaken = state.riddle.rolls.length;
        drawTurnSummary(view, layout.diceTray);
        expect(view.text()).toContain('重来');
        expect(view.text()).not.toMatch(/下一?回合|阶梯|出口/);
    });
});

describe('守灯已斩首妖且引路人仍存活', () => {
    function atReeds(round, footwork) {
        const view = screen();
        const { state } = view;
        state.riddle = getRiddle(386);
        state.phase = 'adventurer';
        Object.assign(state.player, { x: 4, y: 3, hp: 2 });
        state.stats.turnsTaken = round;
        state.turn.footworkRemaining = footwork;
        state.monsters = [{ id: 'm2', hp: 1, x: 4, y: 0, defense: 5, attack: 3, speed: 2, range: 4 }];
        state.threatPreview.predictedDamage = 1;
        return view;
    }

    it.each([[2, 0, '下回合'], [3, 0, '重来'], [3, 5, '点灯格']])('第 %i 回合剩 %i 轻功，指引区分本轮和下轮', (round, footwork, message) => {
        const view = atReeds(round, footwork);
        drawTurnSummary(view, layout.diceTray);
        const body = view.lines.at(-1).text;
        expect(body).toContain(message);
        expect(body).not.toContain('阶梯');
        if (round === 3) expect(body).not.toContain('下回合');
    });

    it('未到末回合但原地收剑致命时，不提示直接收剑', () => {
        const view = atReeds(2, 0);
        view.state.player.hp = 1;
        drawTurnSummary(view, layout.diceTray);
        expect(view.text()).toContain('倒下');
        expect(view.text()).not.toContain('下回合');
    });
});

it('末龙残局沿金框显示下轮免伤所需最高面。改走别格不保留原提示', () => {
    const view = screen();
    const { state } = view;
    const level = LevelData[11];
    Object.assign(state, {
        walls: level.walls, grid: level.gridSize, levelIndex: 12, phase: 'energy', sigils: null,
        monsters: [{ ...level.monsters[3], x: 2, y: 3, hp: 4 }]
    });
    Object.assign(state.player, { class: 'swordMaster', x: 4, y: 4, hp: 1, baseAttack: 2, baseDefense: 2 });
    state.turnSystem.rollEnergyDice(false, [2, 4, 1]);
    state.turnSystem.autoAssignDice();
    drawActionStrip(view, layout);
    expect(view.text()).toContain('下轮避伤');
    expect(view.text()).toContain('4→3');
    state.turnSystem.setLandingPreview(null);
    view.lines.length = 0;
    drawActionStrip(view, layout);
    expect(view.text()).not.toContain('4→3');
});

it.each(['school_win', 'school_lost'])('试招 %s 在最后一剑和结算页之间不提示阶梯或继续赶路', phase => {
    const view = screen();
    const { state } = view;
    state.school = { name: '一线双斩', finishedAt: 100 };
    state.phase = phase;
    state.player.class = 'geomancer';
    state.monsters = [{ x: 5, y: 4, hp: phase === 'school_win' ? 0 : 1, defense: 3, name: '飞头蛮兵' }];
    drawActionStrip(view, layout);
    drawThreatBar(view, layout.threatBar);
    drawTurnSummary(view, layout.diceTray);
    expect(view.text()).not.toMatch(/阶梯|赶路|无需再手动/);
    expect(view.text()).toContain(phase === 'school_win' ? '斩尽妖物' : '试招未成');
});

it.each(['energy', 'adventurer'])('%s 的红色致命预伤注明结算动作', phase => {
    const view = screen();
    view.state.phase = phase;
    view.state.player.hp = 1;
    view.state.monsters = [{ hp: 1 }];
    view.state.threatPreview.predictedDamage = 3;
    drawThreatBar(view, layout.threatBar);
    expect(view.text()).toMatch(/收剑.*损 3.*致命/);
});
