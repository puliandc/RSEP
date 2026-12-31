// @vitest-environment node
import { expect, it } from 'vitest';
import { ClassData } from '../../js/ClassSystem.js';
import { newSchoolTrial } from '../../js/SchoolTrials.js';
import { schoolPairs } from '../../js/levels/SchoolPairs.js';
import { analyseSchoolPair, replaySchoolPair } from '../../scripts/check-school-pairs.mjs';

it('首辑旧局号不动，下册紧接，进度按题号读', () => {
    const names = ['隔岸灯', '慢一手', '五作六', '隔山两剑', '留一手', '墙边一线',
        '借道', '闷巷', '毫发无伤', '两格之遥', '三妖夺路', '退一步'];
    expect(schoolPairs.slice(0, names.length).map(p => [p.id, p.name])).toEqual(names.map((name, i) => [i + 1, name]));
    expect(schoolPairs.map(p => p.id)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(new Set(schoolPairs.map(p => p.name)).size).toBe(24);
});

it.each([0, 1])('第 %i 册六种搭配各两局，两派同图同骰，各有问题对应的策略和逐轮提示', volume => {
    const counts = new Map();
    for (const pair of schoolPairs.slice(12 * volume, 12 * (volume + 1))) {
        expect(pair.underleaf).toHaveLength(2);
        for (const line of pair.underleaf) expect(line).toMatch(/^.{1,21}$/u);
        expect(pair.name).toMatch(/^.{1,5}$/u);
        expect(pair.question).toMatch(/^.{1,19}？$/u);
        const classes = Object.keys(pair.routes).sort();
        expect(classes).toHaveLength(2);
        counts.set(classes.join(), (counts.get(classes.join()) || 0) + 1);
        const [first, second] = classes.map(id => newSchoolTrial(id, pair.id));
        expect(first.level).toEqual(second.level);
        expect(first.hp).toEqual(second.hp);
        expect(first.rolls).toEqual(second.rolls);
        expect(first.rerolls).toEqual(second.rerolls);
        for (const trial of [first, second]) {
            expect(trial.voice).toMatch(/^.{1,20}$/u);
            expect(trial.question).toBe(pair.question);
            expect(trial.hints).toHaveLength(trial.rolls.length);
            for (const hint of trial.hints) expect(hint).toMatch(/^.{1,18}$/u);
            expect(trial.lesson).toMatch(/^.{1,20}$/u);
        }
        for (const id of Object.keys(ClassData)) {
            if (!classes.includes(id)) expect(newSchoolTrial(id, pair.id)).toBeNull();
        }
    }
    expect([...counts.values()]).toEqual([2, 2, 2, 2, 2, 2]);
});

it('重来不继承上次的题面改动、重投骰或参考动作', () => {
    const trial = newSchoolTrial('geomancer', 8);
    const original = JSON.parse(JSON.stringify(trial));
    trial.level.playerStart.x++;
    trial.level.monsters[0].hp--;
    trial.level.walls.length = 0;
    trial.hints.pop();
    trial.rolls[0][0]++;
    trial.rerolls[0][0]++;
    trial.solution[0].dice[0]++;
    trial.solution[0].steps[0].attack = 'm2';
    expect(newSchoolTrial('geomancer', 8)).toEqual(original);
});

it.each(schoolPairs)('第 $id 局两派参考解都能按真实回合结算，存活并斩尽', pair => {
    for (const id of Object.keys(pair.routes)) {
        const trial = newSchoolTrial(id, pair.id);
        const end = replaySchoolPair(trial);
        expect(end.phase).toBe('school_win');
        expect(end.player.hp).toBeGreaterThan(0);
        expect(end.monsters.some(m => m.hp > 0)).toBe(false);
        expect(end.stats.skillsUsed).toBeGreaterThan(0);
        expect(end.stats.turnsTaken).toBe(trial.solution.length);
        expect(trial.solution.length).toBeLessThanOrEqual(trial.rolls.length);
    }
});

// 日常只搜索小局，全辑由 node scripts/check-school-pairs.mjs 单独审校。
it('首局同一颗六改变首刀，禁用技能时两派都走不通，挪近山魈能检出普通解', () => {
    const sword = newSchoolTrial('swordMaster', 1);
    const talisman = newSchoolTrial('maoshanDaoist', 1);
    expect(analyseSchoolPair(sword).patterns).toEqual(['10:2/1']);
    expect(analyseSchoolPair(talisman).patterns).toEqual(['10:1/2']);
    for (const trial of [sword, talisman]) expect(analyseSchoolPair(trial, false).patterns).toEqual([]);
    sword.level.monsters[0].x = 3;
    const { sample } = analyseSchoolPair(sword, false);
    expect(sample).toBeDefined();
    expect(replaySchoolPair(sword, sample).stats.skillsUsed).toBe(0);
});

it('慢一手的刑天先扛一轮再连用两次免费重投，堪舆首轮重投便可提前结束', () => {
    const warrior = newSchoolTrial('xingtianWarrior', 2);
    for (let i = 1; i <= warrior.rolls.length; i++) {
        const state = replaySchoolPair(warrior, warrior.solution.slice(0, i));
        expect(state.player.hp).toBe(1);
        expect(state.stats.skillsUsed).toBe(i - 1);
    }
    const geomancer = newSchoolTrial('geomancer', 2);
    expect(geomancer.solution.map(t => t.skill)).toEqual([true, false]);
    expect(replaySchoolPair(geomancer).stats.turnsTaken).toBe(2);
});

it('退一步两派第二轮出剑后都能挪到下沿免伤，原地收剑则倒下', () => {
    for (const id of ['swordMaster', 'xingtianWarrior']) {
        const trial = newSchoolTrial(id, 12);
        const [first, second] = trial.solution;
        const after = replaySchoolPair(trial, [first, second]);
        const before = replaySchoolPair(trial, [first]);
        expect(after.player).toMatchObject({ x: 2, y: 5, hp: before.player.hp });
        second.steps.pop();
        expect(replaySchoolPair(trial, [first, second]).phase).toBe('school_lost');
    }
});

it('过墙首轮符箓不能穿墙，神龙绕到眼前后可原地出剑', () => {
    const trial = newSchoolTrial('maoshanDaoist', 20);
    const [first, second] = trial.solution;
    const before = replaySchoolPair(trial, []);
    const dragon = before.monsters[0];
    expect(before.turnSystem.hasLineOfSight(before.player.x, before.player.y, dragon.x, dragon.y)).toBe(false);
    const after = replaySchoolPair(trial, [first]);
    expect(after.monsters[0]).toMatchObject({ x: 2, y: 3 });
    expect(second.steps).toEqual([{ attack: dragon.id }]);
    expect(replaySchoolPair(trial, [first, second]).monsters[0].hp).toBe(0);
});

it('两头等首轮同一手骰分左右，堪舆第三轮斩魈后必须退到墙后', () => {
    const trial = newSchoolTrial('geomancer', 21);
    const warrior = newSchoolTrial('xingtianWarrior', 21);
    const [first, second, third] = trial.solution;
    expect(first.dice).toEqual(warrior.solution[0].dice);
    expect(replaySchoolPair(trial, [first]).player).toMatchObject({ x: 2, hp: 2 });
    expect(replaySchoolPair(warrior, [warrior.solution[0]]).player).toMatchObject({ x: 4, hp: 1 });
    const safe = replaySchoolPair(trial, [first, second, third]);
    const scorpion = safe.monsters[2];
    expect(safe.player.hp).toBe(1);
    expect(safe.turnSystem.hasLineOfSight(scorpion.x, scorpion.y, safe.player.x, safe.player.y)).toBe(false);
    third.steps.pop();
    expect(replaySchoolPair(trial, [first, second, third]).phase).toBe('school_lost');
});
