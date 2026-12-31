import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClassData } from '../../js/ClassSystem.js';
import { GameState } from '../../js/GameState.js';
import { schoolHint, schoolTakeaway } from '../../js/render/SchoolGuide.js';
import { newSchoolTrial } from '../../js/SchoolTrials.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { MonsterData } from '../../js/monsters/MonsterData.js';

function open(classId) {
    const state = new GameState();
    const trial = newSchoolTrial(classId);
    const { level } = trial;
    const { speed, attack, defense, range } = ClassData[classId].stats;
    Object.assign(state, {
        school: trial, grid: level.gridSize, levelIndex: level.id,
        walls: level.walls, exit: level.exitPosition, monsters: level.monsters
    });
    Object.assign(state.player, level.playerStart, {
        class: classId, hp: trial.hp, baseSpeed: speed, baseAttack: attack,
        baseDefense: defense, baseRange: range
    });
    const events = [];
    const rules = new TurnSystem(state, {
        emit(type, data) {
            events.push([type, data]);
            if (data.type === 'monster_move_step') data.onComplete();
        }
    });

    state.turnSystem = rules;
    trial.guide = true;
    function settle() {
        if (state.phase === 'rolling') {
            state.rollEndTime = 0;
            rules.update();
        }
    }
    function cast() {
        expect(rules.classSystem.isSkillAvailable()).toBe(true);
        expect(rules.useActiveSkill()).toBe(true);
        settle();
    }
    function equip(...values) {
        const slots = ['footwork', 'subjugation', 'goldenBell', 'range'];
        values.forEach((value, i) => {
            if (!value) return;
            const die = state.energyDice.find(d => d.value === value && !d.assignedTo);
            expect(rules.assignDieToSlot(die.id, slots[i])).toBe(true);
        });
    }
    function draw(...values) {
        equip(...values);
        expect(rules.beginAdventurerPhase()).toBe(true);
    }
    function move(x, y) {
        const path = rules.findPathTo(x, y);
        expect(rules.spendFootwork(path.cost)).toBe(true);
        Object.assign(state.player, { x, y });
        rules.updateMonsterIntents();
    }
    function end() {
        expect(rules.executeEndTurn()).toBe(true);
        settle();
    }
    function finish(won) {
        const phase = won ? 'school_win' : 'school_lost';
        expect(state.phase).toBe(phase);
        expect(state.monsters.every(m => m.hp === 0)).toBe(won);
        expect(trial.finishedAt).toBe(Date.now());
        const finishedAt = trial.finishedAt;
        const stats = { ...state.stats };
        Date.now.mockReturnValue(finishedAt + 1000);
        expect(rules.executeEndTurn()).toBe(false);
        expect(rules.useActiveSkill()).toBe(false);
        expect(rules.beginAdventurerPhase()).toBe(false);
        rules.executeMonsterAttack();
        rules.startTurn();
        expect(state.phase).toBe(phase);
        expect(trial.finishedAt).toBe(finishedAt);
        expect(state.stats).toEqual(stats);
        expect(events.filter(([type, data]) => type === 'AUDIO_SFX'
            && ['level_clear', 'gameover'].includes(data.name)))
            .toEqual([['AUDIO_SFX', { name: won ? 'level_clear' : 'gameover' }]]);
        expect(events.some(([type]) => ['GAME_OVER', 'RIDDLE_FINISH', 'LEVEL_CLEAR'].includes(type))).toBe(false);
    }
    rules.startTurn();
    settle();
    return { state, rules, cast, equip, draw, move, end, finish, faces: () => state.energyDice.map(d => d.value) };
}

describe('四门试招', () => {
    beforeEach(() => {
        vi.spyOn(Date, 'now').mockReturnValue(123456);
        vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('试招不得取随机骰'); });
    });
    afterEach(() => vi.restoreAllMocks());

    it('每次独立构建，无阶梯，原墙位、妖物属性与骰表均可安全复用', () => {
        expect(newSchoolTrial('constructor')).toBeNull();
        for (const id of Object.keys(ClassData)) {
            const trial = newSchoolTrial(id);
            const { level } = trial;
            const base = LevelData[level.id - 1];
            expect(trial.classId).toBe(id);
            expect(level.exitPosition).toEqual({ x: -1, y: -1 });
            expect(level.gridSize).toEqual(base.gridSize);
            expect(level.walls).toEqual(base.walls);
            expect(level.playerStart).toEqual(base.playerStart);
            for (const monster of level.monsters) {
                const enemy = MonsterData[monster.type];
                expect(monster).toMatchObject({ ...enemy, hp: monster.hp, maxHp: enemy.hp });
                expect(monster.hp).toBeGreaterThan(0);
                expect(monster.hp).toBeLessThanOrEqual(enemy.hp);
            }
            const original = JSON.parse(JSON.stringify(trial));
            trial.checkpoint = {};
            trial.rolls[0][0] = 0;
            if (trial.rerolls) trial.rerolls[0][0] = 0;
            level.monsters[0].hp = -1;
            level.gridSize.rows = -1;
            level.walls[0].x = -1;
            level.playerStart.y = -1;
            expect(newSchoolTrial(id)).toEqual(original);
        }
    });

    it('固定局只开放门派秘术，阻止试配、旅行、重投与复活激励', () => {
        const { state, rules } = open('geomancer');
        Object.assign(state, { checkpoint: {}, rewardVideoAvailable: true });
        expect(state.fixedBattle).toBe(true);
        expect(state.skillsLocked).toBe(false);
        expect(rules.autoAssignDice()).toBe(false);
        expect(state.canTravel).toBe(false);
        expect(state.canReroll).toBe(false);
        expect(rules.applyVideoReward('reroll')).toBe(false);
        state.phase = 'game_over';
        expect(state.canRevive).toBe(false);
        expect(rules.applyVideoReward('revive')).toBe(false);
        expect(state.checkpoint).toEqual({});
    });

    it('茅山误将降伏骰放在留空槽，金框能直接指回它', () => {
        const { state, equip } = open('maoshanDaoist');
        equip(4, null, 1, 3);
        expect(schoolHint(state)).toMatchObject({ target: 'drag:d1', action: '点金框取回4点骰' });
        state.ui.selectedDiceId = 'd1';
        expect(schoolHint(state).target).toBe('slot:subjugation');
    });

    it.each([
        ['swordMaster', [1, 5, 2]],
        ['xingtianWarrior', [2, 3, 1]]
    ])('%s 首刀后护体不够时不指向致命收剑', (id, values) => {
        const { state, cast, draw, rules } = open(id);
        cast();
        draw(...values);
        rules.attackMonster('m1');
        expect(state.threatPreview.predictedDamage).toBeGreaterThanOrEqual(state.player.hp);
        expect(schoolHint(state).target).toBe('trial');
    });

    it('刑天漏了首刀，次轮不重复催燃血也不给不存在的点数', () => {
        const { state, draw, cast, end } = open('xingtianWarrior');
        draw(1, 2, 2);
        end();
        expect(schoolHint(state).target).toBe('trial');
        cast();
        expect(schoolHint(state).target).toBe('trial');
        draw(1, 3, 4);
        expect(schoolHint(state).target).toBe('trial');
    });

    it.each([[3, 4, 1], [4, 3, 1]])('刑天横移后按 %i%i%i 斜追即可，指引不让拆骰', (...values) => {
        const { state, rules, draw, cast, move, end, equip, finish } = open('xingtianWarrior');
        cast();
        draw(1, 3, 2);
        rules.attackMonster('m1');
        move(1, 5);
        end();
        cast();
        expect(schoolHint(state).action).toBe('选3点骰配轻功');
        equip(...values);
        expect(schoolHint(state).target).toBe('tile:0,4');
        draw();
        expect(schoolHint(state).target).toBe('tile:0,4');
        move(0, 4);
        rules.attackMonster('m1');
        finish(true);
    });

    it('刑天末轮未追上，失败提示解释追击', () => {
        const { state, rules, draw, cast, end } = open('xingtianWarrior');
        cast();
        draw(1, 3, 2);
        rules.attackMonster('m1');
        end();
        cast();
        draw(1, 3, 4);
        end();
        expect(schoolTakeaway(state).join('')).toContain('追');
    });

    it.each([
        ['maoshanDaoist', [1, 4, null, 3]],
        ['geomancer', [2, 5, 1]],
        ['swordMaster', [3, 6, 2]]
    ])('%s 已能取胜的其他配法直接提示目标格', (id, values) => {
        const { state, rules, cast, draw, equip, end } = open(id);
        if (id !== 'maoshanDaoist') cast();
        if (id === 'swordMaster') {
            draw(1, 2, 5);
            rules.attackMonster('m1');
            end();
        }
        equip(...values);
        expect(schoolHint(state).target).toMatch(/^tile:/);
    });

    it('御剑原地先斩飞头，护体六转为真金骰，再破七甲', () => {
        const { state, rules, cast, draw, end, finish, faces } = open('swordMaster');
        expect(faces()).toEqual([5, 2, 1]);
        draw(1, 2, 5);
        expect(rules.calculateThreatPreview().totalAttack).toBe(12);
        expect(rules.attackMonster('m1')).toBe(true);
        expect(state.phase).toBe('adventurer');
        cast();
        expect(rules.calculateThreatPreview().totalAttack).toBe(7);
        end();
        expect(state.player.hp).toBe(1);
        expect(faces()).toEqual([6, 2, 3]);
        expect(state.energyDice[0].isSaved).toBe(true);
        expect(state.stats.skillsUsed).toBe(1);
        expect(state.savedDie).toBeNull();
        draw(2, 6, 3);
        expect(rules.attackMonster('m2')).toBe(true);
        finish(true);
    });

    it('御剑未蓄力不赠金骰，第二轮无法破甲', () => {
        const { rules, draw, end, finish, faces } = open('swordMaster');
        draw(1, 2, 5);
        expect(rules.attackMonster('m1')).toBe(true);
        end();
        expect(faces()).toEqual([1, 2, 3]);
        draw(2, 3, 1);
        expect(rules.attackMonster('m2')).toBe(false);
        end();
        finish(false);
    });

    it('金骰按实际余点替位，不改写题面或影响普通练习', () => {
        const { state, rules, faces } = open('swordMaster');
        const fixed = state.school.rolls[1];
        state.savedDie = { value: 4 };
        rules.rollEnergyDice(false, fixed);
        expect(faces()).toEqual([4, 2, 3]);
        expect(fixed).toEqual([1, 2, 3]);
        state.school = null;
        state.practice = {};
        state.savedDie = { value: 4 };
        rules.rollEnergyDice(false, fixed);
        expect(faces()).toEqual([1, 2, 3]);
        expect(state.savedDie).toBeNull();
    });

    it('刑天首轮燃血次轮免费，追上后退的巨蝎补一剑', () => {
        const { state, rules, cast, draw, move, end, finish, faces } = open('xingtianWarrior');
        expect(faces()).toEqual([1, 2, 2]);
        cast();
        expect(faces()).toEqual([2, 3, 1]);
        expect(state.player.hp).toBe(2);
        expect(rules.useActiveSkill()).toBe(false);
        draw(1, 3, 2);
        expect(rules.attackMonster('m1')).toBe(true);
        end();
        expect(state.monsters[0]).toMatchObject({ x: 0, y: 2, hp: 1 });
        expect(state.player.hp).toBe(1);
        expect(faces()).toEqual([1, 1, 2]);
        cast();
        expect(faces()).toEqual([3, 4, 1]);
        expect(state.player.hp).toBe(1);
        expect(rules.useActiveSkill()).toBe(false);
        expect(state.stats).toMatchObject({ turnsTaken: 2, skillsUsed: 2, diceRolled: 12 });
        draw(1, 3, 4);
        expect(rules.attackMonster('m1')).toBe(false);
        move(0, 4);
        expect(rules.attackMonster('m1')).toBe(true);
        finish(true);
    });

    it('刑天燃血后只配两点护体，第一轮即倒下', () => {
        const { state, rules, cast, draw, end, finish } = open('xingtianWarrior');
        cast();
        draw(2, 3, 1);
        expect(rules.attackMonster('m1')).toBe(true);
        end();
        expect(state.stats.turnsTaken).toBe(1);
        expect(state.player.hp).toBe(0);
        finish(false);
    });

    it('茅山符骰可撤回原槽，拔剑才消耗，隔五格斩龙', () => {
        const { state, rules, cast, draw, finish } = open('maoshanDaoist');
        expect(rules.assignDieToSlot('d2', 'footwork')).toBe(true);
        state.ui.selectedDiceId = 'd2';
        cast();
        expect(state.turn).toMatchObject({ range: 5, footworkTotal: 1 });
        cast();
        expect(state.energyDice[1].assignedTo).toBe('footwork');
        expect(state.levelSkillUsed).toBe(false);
        state.ui.selectedDiceId = 'd2';
        cast();
        draw(0, 4, 1);
        expect(state.levelSkillUsed).toBe(true);
        expect(rules.attackMonster('m1')).toBe(true);
        finish(true);
    });

    it('茅山也能配一点射程，走两格再出剑', () => {
        const { rules, draw, move, finish } = open('maoshanDaoist');
        draw(3, 4, 0, 1);
        move(5, 3);
        expect(rules.attackMonster('m1')).toBe(true);
        finish(true);
    });

    it('茅山以四点入符，降伏不足', () => {
        const { rules, draw, end, finish } = open('maoshanDaoist');
        draw(1, 3, 0, 4);
        expect(rules.attackMonster('m1')).toBe(false);
        end();
        finish(false);
    });

    it('堪舆免费改掷，斩开路再移动连斩', () => {
        const { state, rules, cast, draw, move, finish, faces } = open('geomancer');
        expect(faces()).toEqual([4, 2, 1]);
        cast();
        expect(faces()).toEqual([1, 5, 2]);
        expect(state.player.hp).toBe(1);
        expect(rules.useActiveSkill()).toBe(false);
        draw(1, 5, 2);
        expect(rules.findPathTo(5, 4)).toBeNull();
        expect(rules.attackMonster('m2')).toBe(false);
        expect(rules.attackMonster('m1')).toBe(true);
        expect(state.turn.subjugationRemaining).toBe(3);
        move(5, 4);
        expect(rules.attackMonster('m2')).toBe(true);
        finish(true);
    });

    it('堪舆只斩一妖，末轮即使挡住反击也不能再掷', () => {
        const { state, rules, cast, draw, end, finish } = open('geomancer');
        cast();
        draw(1, 2, 5);
        expect(rules.attackMonster('m1')).toBe(true);
        end();
        expect(state.player.hp).toBe(1);
        expect(state.stats).toMatchObject({ turnsTaken: 1, totalDamageBlocked: 5 });
        finish(false);
    });

    it.each(['practice', 'riddle', 'revisit'])('%s 仍锁住主动技与射程槽', mode => {
        const state = new GameState();
        state[mode] = {};
        const rules = new TurnSystem(state);
        expect(state.fixedBattle).toBe(true);
        expect(state.skillsLocked).toBe(true);
        state.player.class = 'maoshanDaoist';
        expect(rules.canAssignTo('range')).toBe(false);
        for (const id of Object.keys(ClassData)) {
            state.player.class = id;
            expect(rules.classSystem.isSkillAvailable()).toBe(false);
            expect(rules.useActiveSkill()).toBe(false);
        }
    });

    it('重开主卷清掉试招和金骰，此后恢复正常随机重投', () => {
        const state = new GameState();
        expect(state.school).toBeNull();
        state.school = newSchoolTrial('geomancer');
        state.savedDie = { value: 6 };
        state.resetForNewRun();
        expect(state.school).toBeNull();
        expect(state.fixedBattle).toBe(false);
        state.player.class = 'geomancer';
        const rules = new TurnSystem(state);
        Math.random.mockReturnValue(0.8);
        rules.startTurn();
        expect(state.energyDice.map(d => d.value)).toEqual([5, 5, 5]);
        Math.random.mockReturnValue(0.2);
        state.rollEndTime = 0;
        rules.update();
        expect(rules.useActiveSkill()).toBe(true);
        expect(state.energyDice.map(d => d.value)).toEqual([2, 2, 2]);
        expect(Math.random).toHaveBeenCalledTimes(6);
    });
});
