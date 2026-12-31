// @vitest-environment node
import { expect, it } from 'vitest';
import Main from '../../js/main.js';
import { Renderer } from '../../js/render/Renderer.js';
import { visibleLanding } from '../../js/Interaction.js';
import { newSchoolTrial } from '../../js/SchoolTrials.js';
import { schoolPairs } from '../../js/levels/SchoolPairs.js';
import { schoolStudy, schoolStep } from '../../js/SchoolPath.js';
import { schoolHint } from '../../js/render/SchoolGuide.js';
import { drawThreatBar, drawActionStrip } from '../../js/render/Tactics.js';

function reveal(rules) {
    if (rules.state.phase !== 'rolling') return;
    rules.state.rollEndTime = 0;
    rules.update();
}

function setup(id, classId) {
    const trial = newSchoolTrial(classId, id);
    trial.guide = true;
    const rules = schoolStudy(trial);
    reveal(rules);
    return rules;
}

function tileAction(rules, pos) {
    const [x, y] = pos.split(',').map(Number);
    const { state } = rules;
    const enemy = state.monsters.find(m => m.hp > 0 && m.x === x && m.y === y);
    if (enemy) return rules.attackMonster(enemy.id);
    const tile = rules.findPathTo(x, y);
    if (!tile || !rules.spendFootwork(tile.cost)) return false;
    Object.assign(state.player, { x, y });
    rules.updateMonsterIntents();
    return true;
}

// 只用当前金框可见的信息。每一步都必须能落在当下有效的目标上。
function takeAdvice(rules) {
    const { state } = rules;
    const before = JSON.stringify([state.player, state.turn, state.monsters, state.stats, state.energyDice]);
    const hint = schoolHint(state);
    expect(JSON.stringify([state.player, state.turn, state.monsters, state.stats, state.energyDice])).toBe(before);
    expect(hint?.target, JSON.stringify(hint)).toBeTruthy();
    const [action, value] = hint.target.split(':');
    if (action === 'skill') {
        expect(rules.classSystem.isSkillAvailable()).toBe(true);
        expect(rules.useActiveSkill()).toBe(true);
    } else if (action === 'drag') {
        expect(state.energyDice.find(d => d.id === value).assignedTo).toBeFalsy();
        state.ui.selectedDiceId = value;
    } else if (action === 'slot') {
        expect(rules.assignOrSwapDie(state.ui.selectedDiceId, value)).toBe(true);
        state.ui.selectedDiceId = null;
    } else if (action === 'tile') {
        if (state.phase === 'energy') expect(rules.beginAdventurerPhase()).toBe(true);
        expect(tileAction(rules, value)).toBe(true);
    } else if (action === 'end') {
        if (state.phase === 'energy') expect(rules.beginAdventurerPhase()).toBe(true);
        expect(state.lastSchoolTurn).toBeFalsy();
        expect(state.threatPreview.predictedDamage).toBeLessThan(state.player.hp);
        expect(rules.executeEndTurn()).toBe(true);
    } else throw Error(hint.target);
    reveal(rules);
    return action;
}

function followUntil(rules, reached) {
    for (let i = 0; i < 48 && !reached(rules.state); i++) takeAdvice(rules);
    expect(Boolean(reached(rules.state))).toBe(true);
}

for (const pair of schoolPairs) {
    it.each(Object.keys(pair.routes))(`${pair.name} %s 只跟金框可斩尽，颜色、骰子编号和敌人顺序均不作输入`, id => {
        const rules = setup(pair.id, id);
        const { state } = rules;
        const cue = schoolHint(state);
        state.school.guide = false;
        expect(schoolHint(state)).toBeNull();
        state.school.guide = true;
        expect(schoolHint(state)).toEqual(cue);
        followUntil(rules, s => s.school.finishedAt != null);
        expect(state.phase).toBe('school_win');
        expect(state.stats.turnsTaken).toBe(pair.routes[id].solution.length);
        expect(state.stats.skillsUsed).toBeGreaterThan(0);
        expect(schoolHint(state)).toBeNull();
    });
}

it('借道斩杀后需要等纸人消散才能走进它退出的那一格', () => {
    const rules = setup(7, 'swordMaster');
    followUntil(rules, s => s.stats.monstersSlain);
    const state = rules.state;
    expect(schoolHint(state).target).toBe('tile:4,5');
    state.animationManager = { animations: [{ fadingTarget: { x: 4, y: 5 } }] };
    expect(schoolHint(state)).toMatchObject({ target: null, action: '待妖物让路' });
    state.animationManager.animations.length = 0;
    expect(schoolHint(state).target).toBe('tile:4,5');
});

it('可以自己走，误配后不指向不存在的目标，末轮挡住反击仍然不能收剑', () => {
    const rules = setup(1, 'swordMaster');
    const state = rules.state;
    followUntil(rules, s => s.stats.turnsTaken === 2);
    expect(state.energyDice.map(d => d.value)).toEqual([6, 3, 2]);
    ['goldenBell', 'footwork', 'subjugation'].forEach((key, i) => rules.assignOrSwapDie('d' + (i + 1), key));
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(tileAction(rules, '1,4')).toBe(true);
    expect(state.threatPreview.predictedDamage).toBeLessThan(state.player.hp);
    expect(schoolStep(state).kind).toBe('off');
    expect(schoolHint(state)).toMatchObject({ target: null, reason: '末轮，收剑即败' });
    state.school.guide = false;
    const lines = [];
    const ctx = new Proxy({ fillText: t => lines.push(t) }, { get: (o, k) => o[k] ?? (() => {}) });
    const rect = { x: 32, y: 798, w: 156, h: 86 };
    drawThreatBar({ ctx, state }, { ...rect, w: 686 });
    drawActionStrip({ ctx, state }, { skillButton: rect, autoAssignBtn: { ...rect, x: 562 } });
    expect(lines.join(' ')).toContain('收剑即败');
    expect(lines.join(' ')).not.toMatch(/等下一回合|可以收剑/);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.phase).toBe('school_lost');
});

function battleView(state) {
    const game = Object.assign(Object.create(Main.prototype), { gameState: state, turnSystem: state.turnSystem });
    game.updateUiLayout();
    const words = [];
    const ctx = new Proxy({ fillText: t => words.push(t) }, { get: (o, k) => o[k] ?? (() => {}) });
    const renderer = new Renderer({ getContext: () => ctx }, state, 3, 390, 844);
    return {
        game,
        text() {
            words.length = 0;
            renderer.drawReachableTiles();
            renderer.drawUI();
            return words.join('|');
        }
    };
}

it.each([[3, 'xingtianWarrior'], [5, 'geomancer'], [8, 'geomancer'],
    [9, 'geomancer'], [10, 'geomancer'], [12, 'xingtianWarrior']])(
    '第 %i 局 %s 指引和骰盘指向同一步，自己试不代选目标', (id, role) => {
        const rules = setup(id, role);
        const { state } = rules;
        followUntil(rules, s => (s.phase === 'adventurer' || !rules.allocationIssue)
            && rules.getMonstersInRange().some(m => m.defense <= s.turn.subjugationRemaining));
        if (state.phase === 'energy') expect(rules.beginAdventurerPhase()).toBe(true);
        expect(state.stats.turnsTaken).toBe(1);
        const { text } = battleView(state);
        const hint = schoolHint(state);
        const guided = text();
        expect(hint.summary).toBeTruthy();
        expect(guided).toContain(hint.summary);
        expect(guided).toContain(hint.action);
        state.school.guide = false;
        const free = text();
        expect(free).toMatch(/原地可攻 [12] 妖/);
        expect(free).not.toMatch(/可击杀|点.+出剑/);
    }
);

it('预演另一格后再开指引，末轮不并排两个目标，关掉可找回原选择', () => {
    const rules = setup(1, 'swordMaster');
    const { state } = rules;
    followUntil(rules, s => s.stats.turnsTaken === 2 && schoolHint(s)?.target === 'tile:1,5');
    const { game, text } = battleView(state);
    state.school.guide = false;
    const old = rules.allocationMoves.find(t => t.x === 0 && t.y === 3);
    rules.setLandingPreview(old);
    game.toggleSchoolGuide();
    game.beginAction();
    expect(state.selectedTile).toMatchObject({ x: 0, y: 3 });
    expect(visibleLanding(state)).toBeNull();
    expect(text()).toContain('走到第 6 行第 2 列');
    expect(text()).not.toContain('|走|');
    game.toggleSchoolGuide();
    expect(visibleLanding(state)).toMatchObject({ x: 0, y: 3 });
    expect(text()).toContain('金框是刚才的落点');
    expect(text()).toContain('末轮 · 收剑即败');
});

it('走水路第二轮燃血后再免费重投同一副骰，仍能接上金框', () => {
    const rules = setup(19, 'xingtianWarrior');
    const { state } = rules;
    followUntil(rules, s => s.stats.turnsTaken === 2);
    expect(state.player.hp).toBe(2);
    expect(takeAdvice(rules)).toBe('skill');
    expect(state.player.hp).toBe(1);
    const cue = schoolStep(state);
    expect(cue.kind).toBe('dice');
    expect(rules.useActiveSkill()).toBe(true);
    reveal(rules);
    expect(state.energyDice.map(d => d.value)).toEqual([4, 6, 2]);
    expect(schoolStep(state)).toEqual(cue);
    followUntil(rules, s => s.school.finishedAt != null);
    expect(state.phase).toBe('school_win');
});
