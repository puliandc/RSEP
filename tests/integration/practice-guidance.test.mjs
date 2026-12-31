// @vitest-environment node
import { expect, it } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { newPractice, practiceAllows, practiceHint } from '../../js/Practice.js';
import { newSchoolTrial } from '../../js/SchoolTrials.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { Renderer } from '../../js/render/Renderer.js';
import { drawPracticeFocus } from '../../js/render/PracticeOverlay.js';
import { drawHelpModal } from '../../js/render/ScreenOverlays.js';

// 同一批槽组件跨回合复用，只记录正式画布布局中的文字。
function scene(showShortcuts = false) {
    const state = new GameState();
    const level = LevelData[0];
    Object.assign(state.player, level.playerStart, {
        class: 'swordMaster', baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2
    });
    state.walls = level.walls;
    state.monsters = level.monsters.map(m => ({ ...m, maxHp: m.hp }));
    state.practice = newPractice(state);
    const rules = state.turnSystem = new TurnSystem(state);
    rules.startTurn();
    state.rollEndTime = 0;
    rules.update();
    Main.prototype.updateUiLayout.call({ gameState: state });
    const { slots, helpModal } = state.ui.layout;
    const text = [];
    const ctx = new Proxy({
        fillText(value, x, y) { text.push({ value, x, y }); }
    }, { get: (obj, key) => obj[key] ?? (() => {}) });
    const view = Object.assign(Object.create(Renderer.prototype), { state, ctx, uiComponents: {}, showShortcuts });
    function readSlots() {
        text.length = 0;
        view.drawUI();
        return Object.fromEntries(Object.entries(slots).map(([key, r]) => [
            key, text.filter(t => t.x >= r.x && t.x < r.x + r.w && t.y >= r.y && t.y < r.y + r.h)
                .map(t => t.value).join(' ')
        ]));
    }
    function help() {
        text.length = 0;
        drawHelpModal(view, helpModal);
        return text.map(t => t.value).join('\n');
    }
    return { state, rules, readSlots, help, text, view };
}

it('第二轮沿原路线绕墙出剑，再看右蝎移到虚影处反击，说明只在操作栏出现一次', () => {
    const { state, rules, readSlots, text, view } = scene();
    const { player, monsters: [upper, right] } = state;
    const { skillButton } = state.ui.layout;
    function moveUp() {
        expect(rules.beginAdventurerPhase()).toBe(true);
        const next = rules.findPathTo(player.x, player.y - 1);
        expect(rules.spendFootwork(next.cost)).toBe(true);
        player.y = next.y;
        rules.updateMonsterIntents();
    }
    function checkTip(target, reason) {
        const next = practiceHint(state);
        expect(next.target).toBe(target);
        expect(next.reason).toMatch(reason);
        readSlots();
        const lines = text.filter(t => t.value === next.action || t.value === next.reason);
        expect(lines.map(t => t.value)).toEqual([next.action, next.reason]);
        expect(lines.every(t => t.y > skillButton.y && t.y < skillButton.y + skillButton.h)).toBe(true);
        text.length = 0;
        drawPracticeFocus(view, next);
        expect(text).toEqual([]);
        expect(state.ui.dialog).toBeNull();
    }
    function placeRoll() {
        ['goldenBell', 'subjugation', 'footwork'].forEach((slot, i) => {
            expect(rules.assignDieToSlot(state.energyDice[i].id, slot)).toBe(true);
        });
    }
    placeRoll();
    moveUp();
    rules.executeEndTurn();
    state.rollEndTime = 0;
    rules.update();
    placeRoll();
    expect(player).toMatchObject({ x: 0, y: 4 });
    expect(upper).toMatchObject({ x: 2, y: 1 });
    expect(rules.hasLineOfSight(0, 4, 2, 1)).toBe(false);
    expect(rules.hasLineOfSight(2, 1, 0, 4)).toBe(false);
    checkTip('tile:0,3', /阴影.*隔墙.*双方/);
    moveUp();
    expect(rules.hasLineOfSight(0, 3, 2, 1)).toBe(true);
    expect(rules.getMonstersInRange()).toContain(upper);
    checkTip('tile:2,1', /视线.*2 格射程/);
    expect(rules.attackMonster(upper.id)).toBe(true);
    expect(right).toMatchObject({ x: 3, y: 3 });
    expect(rules.hasLineOfSight(3, 3, 0, 3)).toBe(false);
    const threat = state.threatPreview.attackers.find(m => m.id === right.id);
    expect(threat).toMatchObject({ toX: 3, toY: 5, attack: 4 });
    checkTip('end', /绕.*墙.*虚影/);
    rules.executeEndTurn();
    expect(right).toMatchObject({ x: threat.toX, y: threat.toY });
    expect(rules.hasLineOfSight(3, 5, 0, 3)).toBe(true);
    expect(player.hp).toBe(5);
});

it('教学只占棋盘下的一张浮窗，长按看妖物时暂时让位，保留右上退出', () => {
    const { state, readSlots, text } = scene();
    const { skillButton, threatBar } = state.ui.layout;
    const row = rect => text.filter(t => t.y >= rect.y && t.y < rect.y + rect.h).map(t => t.value);
    readSlots();
    expect(row(threatBar)).toEqual(['妖物合击 8', '护体 1']);
    const opening = row(skillButton);
    expect(opening).toEqual(['点选 6 点骰', expect.stringContaining('合击 4 + 4 = 8')]);
    const labels = text.map(t => t.value);
    expect(labels).toContain('退出');
    expect(labels.join('|')).not.toMatch(/退出练习|走位避伤|出剑破防|斩妖免伤|留意走位/);
    state.ui.inspectedMonsterId = 'm1';
    state.ui.inspectionUntil = Date.now() + 2600;
    readSlots();
    expect(row(skillButton)).toEqual([expect.stringContaining('巨型蝎子'), expect.stringContaining('攻4 防4')]);
    state.ui.inspectionUntil = 0;
    readSlots();
    expect(row(skillButton)).toEqual(opening);
});

it.each([false, true])('首轮只有当前目标槽提示放骰，保留试算和真实可用的捷径，键盘 %s', shortcuts => {
    const { state, rules, readSlots } = scene(shortcuts);
    const targets = ['goldenBell', 'subjugation', 'footwork'];
    const details = ['原地损1', '可破防4', '2个落点'];
    for (const [i, key] of targets.entries()) {
        const before = readSlots();
        expect(before[key]).toContain('放骰');
        expect(before[key].includes('[')).toBe(shortcuts);
        const die = state.energyDice[i];
        const held = i === 1 ? 'draggingDiceId' : 'selectedDiceId';
        state.ui[held] = die.id;
        const during = readSlots();
        for (const slot of targets) {
            expect(practiceAllows(state, 'slot:' + slot)).toBe(slot === key);
            if (slot !== key) {
                expect(before[slot]).not.toMatch(/放骰|放这里|\[/);
                expect(during[slot]).not.toMatch(/放骰|放这里|\[|→/);
            }
        }
        expect(during.range).toContain('固定');
        expect(during[key]).toContain('放这里');
        expect(during[key]).toContain('1 → ' + (die.value + 1));
        expect(during[key]).toContain(details[i]);
        state.ui[held] = null;
        expect(rules.assignDieToSlot(die.id, key)).toBe(true);
    }
    expect(Object.values(readSlots()).join()).not.toMatch(/放骰|放这里/);
    rules.setLandingPreview({ x: 0, y: 4 });
    expect(rules.beginAdventurerPhase()).toBe(true);
    const action = readSlots();
    expect(action.footwork).toContain('直2 · 斜3');
    expect(action.goldenBell).toContain('抵挡合击');
});

it('后两轮、正式战与门派试招均恢复可用槽的提示', () => {
    const { state, rules, readSlots } = scene(true);
    state.ui.selectedDiceId = 'd1';
    expect(readSlots().goldenBell).toContain('放这里');
    function checkOpen() {
        const slots = readSlots();
        expect(slots.footwork).toContain('放骰 [Q]');
        expect(slots.subjugation).toContain('放骰 [W]');
        expect(slots.goldenBell).toContain('放骰 [E]');
        state.ui.selectedDiceId = 'd1';
        expect(Object.values(readSlots()).join()).not.toContain('放这里');
        state.ui.selectedDiceId = null;
    }
    for (let round = 2; round <= 3; round++) {
        rules.startTurn();
        state.rollEndTime = 0;
        rules.update();
        checkOpen();
    }
    state.practice = null;
    state.stats.turnsTaken = 1;
    checkOpen();
    state.school = newSchoolTrial('swordMaster');
    checkOpen();
});

it('秘典解释首轮锁骰、后两轮手动换骰和练习的胜利条件，回主卷后恢复一般法则', () => {
    const { state, help } = scene();
    const practice = help();
    expect(practice).toMatch(/首轮.*不能撤回/);
    expect(practice).toMatch(/后两轮.*撤回.*互换/);
    expect(practice).toMatch(/盾牌.*降伏.*合击.*护体/);
    expect(practice).toMatch(/斩.*蝎/);
    expect(practice).not.toMatch(/一键配骰|试配一次|帮我配骰|点关名|前往阶梯/);
    state.practice = null;
    const normal = help();
    expect(normal).toMatch(/点已放入的骰子.*收回/);
    expect(normal).toMatch(/妖物会绕墙.*虚影/);
    expect(normal).toMatch(/阴影.*隔墙.*双方/);
    expect(normal).toContain('点关名');
    expect(normal).not.toMatch(/一键配骰|试配一次|帮我配骰/);
    state.debug = true;
    expect(help()).not.toContain('点关名');
    state.debug = false;
    state.revisit = { index: 0 };
    expect(help()).toMatch(/证.*斩.*最后/);
    expect(help()).not.toContain('前往阶梯');
});

it('残局和门派试招说明当前能用的指引与胜利条件，不承诺试配或重看关名', () => {
    const { state, help } = scene();
    state.practice = null;
    state.riddle = { kind: 'clear' };
    expect(help()).toMatch(/提示.*解法/);
    expect(help()).toMatch(/收剑.*存活/);
    expect(help()).not.toMatch(/一键配骰|试配|点关名|阶梯/);
    state.riddle.keepHp = 2;
    expect(help()).toMatch(/妖袭后至少余 2 点道行.*达标/);
    state.ui.riddleGuide = {};
    expect(help()).toContain('停指引');
    state.ui.riddleGuide = null;
    state.riddle = null;
    state.school = newSchoolTrial('swordMaster');
    expect(help()).toContain('看指引');
    expect(help()).toMatch(/回合内斩尽/);
    expect(help()).not.toMatch(/一键配骰|试配|点关名|阶梯/);
    state.school.guide = true;
    expect(help()).toContain('自己试');
});
