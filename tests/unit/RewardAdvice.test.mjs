import { describe, expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { MonsterData } from '../../js/monsters/MonsterData.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { sigilEffect } from '../../js/CaseSigils.js';
import { rewardAdvice } from '../../js/RewardAdvice.js';

function enemy(type, x = 1, y = 0) {
    const data = MonsterData[type];
    return { ...data, id: type, maxHp: data.hp, x, y };
}

function battle(values = [1, 2, 3]) {
    const state = new GameState();
    Object.assign(state.player, { class: 'swordMaster', baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2 });
    state.checkpoint = { hp: 6, reviveUsed: false, rerollUsed: false };
    state.rewardVideoAvailable = true;
    state.energyDice = values.map((value, i) => ({ id: 'd' + i, value, assignedTo: null }));
    state.monsters = [enemy('mandrill')];
    state.turnSystem = new TurnSystem(state);
    state.turnSystem.recomputeAllocations();
    return state;
}

function advice(state, kind = 'reroll') {
    const result = rewardAdvice(state, kind);
    expect(result.title.length).toBeLessThanOrEqual(9);
    for (const line of [result.line1, result.line2, result.detail]) expect(line.length).toBeLessThanOrEqual(21);
    expect(result.line1).toContain('完整观看广告');
    expect(result.title).toContain(kind === 'reroll' ? '本层一次' : '本局一次');
    expect(typeof result.highlight).toBe('boolean');
    return result;
}

describe('自愿重投', () => {
    it.each([
        [false, 6, '42%'], [true, 6, '31%'],
        [false, 4, '88%'], [true, 4, '75%'],
        [false, 2, '99.5%'], [true, 2, '97%']
    ])('金骰 %s，需单骰 %i 点时按普通骰独立掷出计算 %s', (gold, need, probability) => {
        const state = battle([1, 1, 1]);
        state.energyDice[0].isSaved = gold;
        state.energyDice[0].assignedTo = 'subjugation';
        state.player.baseAttack = 7 - need;
        state.turnSystem.recomputeAllocations();
        const before = JSON.stringify(state.energyDice);
        const result = advice(state);
        expect(result.line1).toContain(`重投${gold ? 2 : 3}颗普通骰`);
        expect(result.line1).toContain('清空配骰');
        expect(result.line2).toContain(`至少1颗≥${need}点约${probability}`);
        if (gold) expect(result.detail).toContain('保留1点金骰');
        expect(result.highlight).toBe(true);
        expect(JSON.stringify(state.energyDice)).toBe(before);
        expect(state.checkpoint.rerollUsed).toBe(false);
    });

    it('已配别处的高点金骰也可调给降伏，不推荐广告', () => {
        const state = battle([6, 1, 1]);
        Object.assign(state.energyDice[0], { isSaved: true, assignedTo: 'goldenBell' });
        const result = advice(state);
        expect(result.highlight).toBe(false);
        expect(result.detail).toContain('保留6点金骰');
        expect(result.detail).toContain('无需重投');
        expect(result.line2).toContain('金骰');
        expect(result.line2).not.toContain('%');
    });

    it('先选射程内、视线未被挡且最接近破防的敌人，指定检视优先并跳过尸体', () => {
        const state = battle([1, 1, 1]);
        // 确保能原地扛过多妖合击，单独检验破防目标的选择顺序。
        state.player.baseDefense = 4;
        const head = enemy('flyingHead', 4, 0);
        const dragon = enemy('dragon', 1, 1);
        const scorpion = enemy('giantScorpion', 0, 2);
        state.walls = [{ x: 0, y: 1 }];
        state.monsters.push(head, scorpion, dragon);
        expect(advice(state).line2).toContain('神龙');
        state.ui.inspectedMonsterId = head.id;
        expect(advice(state).line2).toContain('飞头蛮兵');
        expect(advice(state).highlight).toBe(false);
        head.hp = 0;
        expect(advice(state).line2).toContain('神龙');
        state.walls = [];
        expect(advice(state).line2).toContain('巨型蝎子');
    });

    it('重投清空射程骰，当前依赖符箓才能命中的目标不推荐', () => {
        const state = battle();
        state.player.class = 'maoshanDaoist';
        state.monsters[0].x = 4;
        state.energyDice[2].assignedTo = 'range';
        state.turnSystem.recomputeAllocations();
        expect(state.turnSystem.getMonstersInRange()).toHaveLength(1);
        expect(advice(state).highlight).toBe(false);
        expect(advice(state).detail).toContain('射程');
    });

    it('免费风水术和绝境干戚优先，燃血有代价，已用次数与广告分开判断', () => {
        const state = battle();
        // 护体配 6 后达到 8，确实有机会以 1 道行扛住山魈的 7 点合击。
        state.player.baseDefense = 2;
        state.player.class = 'geomancer';
        expect(advice(state)).toMatchObject({ highlight: false, detail: '可先用风水术免费重投' });
        state.levelSkillUsed = true;
        expect(advice(state).highlight).toBe(true);
        state.player.class = 'xingtianWarrior';
        state.player.hp = 1;
        expect(advice(state)).toMatchObject({ highlight: false, detail: '可先用干戚之舞免费重投' });
        state.turn.rerollUsed = true;
        expect(advice(state).highlight).toBe(true);
        state.player.hp = 4;
        state.levelSkillUsed = false;
        expect(advice(state).detail).not.toContain('免费重投');
        state.checkpoint.rerollUsed = true;
        expect(advice(state).highlight).toBe(false);
    });

    it('基础降伏已足、任意骰已够、单骰不可能和无目标均不推荐', () => {
        const state = battle();
        for (const [base, hint] of [[7, '基础降伏已够'], [6, '任一颗'], [0, '0%']]) {
            state.player.baseAttack = base;
            const result = advice(state);
            expect(result.line2).toContain(hint);
            expect(result.highlight).toBe(false);
        }
        state.monsters[0].hp = 0;
        expect(advice(state).detail).toContain('阶梯');
        expect(advice(state).highlight).toBe(false);
    });
});

function desperate(level) {
    const state = battle([1, 1, 1]);
    const map = LevelData[level - 1];
    Object.assign(state.player, map.playerStart, { hp: 1, baseSpeed: 1, baseDefense: 2 });
    state.monsters = map.monsters.map(m => ({ ...m, maxHp: m.hp }));
    state.walls = map.walls;
    state.turnSystem.recomputeAllocations();
    return state;
}

function begin(state, values, slots = ['footwork', 'subjugation', 'goldenBell']) {
    state.energyDice.forEach((die, i) => Object.assign(die, { value: values[i], assignedTo: slots[i] }));
    expect(state.turnSystem.beginAdventurerPhase()).toBe(true);
}

function move(state, x, y) {
    const rules = state.turnSystem;
    const tile = rules.findPathTo(x, y);
    expect(rules.spendFootwork(tile.cost)).toBe(true);
    Object.assign(state.player, { x, y });
}

describe('优先展示现有三骰免费走位', () => {
    function opening(values) {
        const state = desperate(1);
        Object.assign(state.player, { hp: 6, baseDefense: 1 });
        state.stats.turnsTaken = 1;
        state.energyDice.forEach((d, i) => { d.value = values[i]; });
        state.turnSystem.recomputeAllocations();
        return state;
    }

    it('641 先教上移免伤，不把破防概率当成本轮能出剑', () => {
        const state = opening([6, 4, 1]);
        state.energyDice[0].isSaved = true;
        const before = JSON.stringify([state.energyDice, state.turn, state.monsters]);
        const result = advice(state);
        expect(result.line2).toContain('免伤');
        expect(result.line2).toContain('上1格');
        expect(result.detail).toContain('保留6点金骰');
        expect(result.detail).toMatch(/轻功1.*护体6/);
        expect(result.highlight).toBe(false);
        expect(state.turnSystem.diceComparison).toBeNull();
        expect(JSON.stringify([state.energyDice, state.turn, state.monsters])).toBe(before);
        begin(state, [1, 4, 6]);
        move(state, 0, 4);
        state.turnSystem.executeEndTurn();
        expect(state.player.hp).toBe(6);
    });

    it('首层首轮 216 种骰面里，免伤的 189 种均有免费走法，其余不误报', () => {
        let covered = 0;
        for (let i = 0; i < 216; i++) {
            const values = [i % 6, Math.floor(i / 6) % 6, Math.floor(i / 36)].map(v => v + 1);
            const state = opening(values);
            const result = rewardAdvice(state, 'reroll');
            // 上一格只受攻4，基础护体1，至少要一颗4点。
            const immune = Math.max(...values) >= 4;
            expect(result.line2.includes('免伤')).toBe(immune);
            expect(result.line2).not.toContain('破防');
            expect(result.hopeless).toBe(false);
            if (immune) covered++;
        }
        expect(covered).toBe(189);
    });

    it('需走一格才能避伤时，现骰代价与普通骰护体概率分开说明', () => {
        const state = opening([3, 1, 1]);
        const first = advice(state);
        expect(first.line2).toContain('上1格损1');
        expect(first.detail).toContain('护体骰≥4');
        expect(first.detail).toContain('88%');
        expect(first.highlight).toBe(true);
        state.energyDice[2].isSaved = true;
        expect(advice(state).detail).toContain('75%');
        state.energyDice[2].isSaved = false;
        state.player.baseSpeed = 0;
        state.turnSystem.recomputeAllocations();
        expect(advice(state).detail).not.toContain('%');
    });

    it('风水术与绝境干戚保留免费重投机会，茅山射程骰不能重复分配', () => {
        const state = opening([1, 1, 1]);
        state.player.class = 'geomancer';
        expect(advice(state).detail).toContain('风水术免费重投');
        state.player.class = 'xingtianWarrior';
        state.player.hp = 1;
        expect(advice(state).detail).toContain('干戚之舞免费重投');
        const mao = opening([4, 1, 1]);
        mao.player.class = 'maoshanDaoist';
        mao.energyDice[0].assignedTo = 'range';
        mao.turnSystem.recomputeAllocations();
        expect(advice(mao).line2).not.toContain('免伤');
        expect(mao.energyDice[0].assignedTo).toBe('range');
        expect(mao.levelSkillUsed).toBe(false);
    });

    it('异闻地印生效时按本回合护体计算，不忽略或重复加成', () => {
        const state = opening([3, 1, 1]);
        state.caseId = 1;
        state.sigils = [{ x: 0, y: 4 }];
        expect(advice(state).line2).toContain('免伤');
        begin(state, [1, 1, 3]);
        move(state, 0, 4);
        state.turnSystem.executeEndTurn();
        expect(state.player.hp).toBe(6);
    });
});

// 第六层首轮走到 (5,3)，伤 m2 一次。下轮仅 m2 能被斩杀，固定骰面 111。
function sixthFloor(baseDefense, hp) {
    const state = desperate(6);
    Object.assign(state.player, { baseDefense, hp });
    state.checkpoint.hp = hp;
    const rules = state.turnSystem;
    begin(state, [6, 2, 2]);
    move(state, 5, 3);
    expect(rules.attackMonster('m2')).toBe(true);
    rules.executeEndTurn();
    expect(state.player.hp).toBe(1);
    state.phase = 'energy';
    state.energyDice.forEach(die => { die.value = 1; });
    rules.recomputeAllocations();
    return state;
}

describe('重投能否救急', () => {
    function afterGuard(caseId = null, floor = 5, hp = 2) {
        const state = battle();
        const map = caseId ? getCaseBoard(caseId, floor) : LevelData[floor - 1];
        Object.assign(state, {
            caseId, levelIndex: map.id, walls: map.walls, sigils: map.sigils,
            monsters: map.monsters.map(m => ({ ...m }))
        });
        Object.assign(state.player, map.playerStart, { hp }, caseId ? { baseRange: 3 } : { baseAttack: 2 });
        state.checkpoint.hp = hp;
        begin(state, [1, 1, 6]);
        state.turnSystem.executeEndTurn();
        expect(state.player.hp).toBe(1);
        state.phase = 'energy';
        state.turnSystem.rollEnergyDice(false, [1, 1, 1]);
        state.turnSystem.recomputeAllocations();
        return state;
    }

    it('第五层三只蝎子都能单独斩掉，降伏最多只够斩一只，余下两只合击仍致命', () => {
        const state = afterGuard();
        expect(state.monsters.map(m => m.hp * m.defense)).toEqual([8, 8, 8]);
        for (const victim of state.monsters) {
            const rules = new TurnSystem({ ...state, monsters: state.monsters.filter(m => m !== victim) });
            const tiles = [state.player, ...rules.findReachableTiles(7)];
            expect(Math.min(...tiles.map(p => rules.calculateThreatPreview(7, p).totalAttack))).toBe(8);
        }
        expect(advice(state)).toMatchObject({ hopeless: true, highlight: false });
        expect(state.checkpoint.rerollUsed).toBe(false);
        expect(state.monsters.map(m => m.hp)).toEqual([2, 2, 2]);
    });

    it('两只蝎子各剩一血，满点可以连斩两只翻盘，保留重投', () => {
        const state = afterGuard();
        state.monsters[1].hp = state.monsters[2].hp = 1;
        expect(advice(state).hopeless).toBe(false);
        begin(state, [6, 6, 6]);
        move(state, 1, 4);
        expect(state.turnSystem.attackMonster('m2')).toBe(true);
        expect(state.turnSystem.attackMonster('m3')).toBe(true);
        state.turnSystem.executeEndTurn();
        expect(state.player.hp).toBe(1);
    });

    it('斩后两项余点清零才触发秤印，不能用旧配骰排除这条生路', () => {
        const state = afterGuard();
        state.caseId = 17;
        state.sigils = [{ x: 3, y: 4 }];
        Object.assign(state.energyDice[0], { value: 6, isSaved: true });
        state.turnSystem.recomputeAllocations();
        expect(advice(state).hopeless).toBe(false);
        begin(state, [6, 6, 6]);
        move(state, 3, 4);
        const rules = state.turnSystem;
        expect(rules.calculateThreatPreview().defense).toBe(7);
        expect(rules.attackMonster('m2')).toBe(true);
        expect(rules.attackMonster('m2')).toBe(true);
        expect(rules.calculateThreatPreview()).toMatchObject({ totalAttack: 8, defense: 9, predictedDamage: 0 });
        rules.executeEndTurn();
        expect(state.player.hp).toBe(1);
    });

    it('第二案第九层有可达地印，即使放宽到护体加二也挡不住合击', () => {
        const state = afterGuard(2, 9, 1);
        const rules = state.turnSystem;
        const tiles = [state.player, ...rules.findReachableTiles(7)];
        const onSeal = p => state.sigils.some(tile => tile.x === p.x && tile.y === p.y);
        expect(tiles.some(onSeal)).toBe(true);
        expect(tiles.every(p => rules.calculateThreatPreview(onSeal(p) ? 9 : 7, p).predictedDamage > 0)).toBe(true);
        expect(advice(state)).toMatchObject({ hopeless: true, highlight: false });
        expect(state.canReroll).toBe(true);
    });

    it('第五案第十层走到纸鸢印只能增加下回合射程，本次合击仍致命', () => {
        const state = afterGuard(5, 10, 2);
        expect(advice(state).hopeless).toBe(true);
        begin(state, [6, 6, 6]);
        move(state, 5, 5);
        expect(state.turnSystem.calculateThreatPreview()).toMatchObject({
            totalAttack: 8, defense: 7, sigil: '下回合射程+1'
        });
        state.turnSystem.executeEndTurn();
        expect(state.phase).toBe('game_over');
    });

    it('十二地印逐一对照斩后一击，能加护体才挡得住合击，落款印改加下轮降伏', () => {
        for (let caseId = 1; caseId <= 45; caseId += 4) {
            const state = afterGuard();
            // 三蝎阵的唯一地印贴墙、距活妖两格，轻功和降伏刚好用尽。
            state.caseId = caseId;
            state.sigils = [{ x: 1, y: 4 }];
            state.player.baseDefense = 2;
            const { hopeless } = advice(state);
            begin(state, [2, 6, 6]);
            move(state, 1, 4);
            expect(state.turnSystem.attackMonster('m3')).toBe(true);
            expect(state.turnSystem.attackMonster('m3')).toBe(true);
            expect(state.turnSystem.calculateThreatPreview().totalAttack).toBe(8);
            state.turnSystem.executeEndTurn();
            expect(hopeless, `第${caseId}案地印`).toBe(state.phase === 'game_over');
        }
    });

    it('第六层余一血，能破防也能斩掉 m2，仍挡不住另外两只飞头', () => {
        const state = sixthFloor(1, 6);
        const before = JSON.stringify([state.monsters, state.player, state.energyDice, state.turn, state.stats]);
        const result = advice(state);
        expect(result).toMatchObject({ hopeless: true, highlight: false });
        expect(result.line2).not.toContain('%');
        expect(result.detail).toBe('重投也无法避开致命合击');
        expect(JSON.stringify([state.monsters, state.player, state.energyDice, state.turn, state.stats])).toBe(before);
        begin(state, [6, 6, 6]);
        const rules = state.turnSystem;
        expect(rules.attackMonster('m2')).toBe(true);
        expect(rules.attackMonster('m2')).toBe(true);
        const tiles = [state.player, ...rules.getReachableTiles()];
        expect(Math.min(...tiles.map(t => rules.calculateThreatPreview(null, t).totalAttack))).toBe(10);
        rules.executeEndTurn();
        expect(state.phase).toBe('game_over');
    });

    it('护体练到 5 时可在斩妖后撑住，仍允许自愿重投', () => {
        const state = sixthFloor(5, 3);
        expect(advice(state).hopeless).toBe(false);
        begin(state, [6, 6, 6]);
        const rules = state.turnSystem;
        expect(rules.attackMonster('m2')).toBe(true);
        expect(rules.attackMonster('m2')).toBe(true);
        rules.executeEndTurn();
        expect(state.player.hp).toBe(1);
    });

    it('借同一战场验证异闻杏印，斩后才走得到的地印也能救命', () => {
        const state = sixthFloor(3, 4);
        state.caseId = 25;
        state.sigils = [{ x: 3, y: 2 }];
        const rules = state.turnSystem;
        expect(rules.findReachableTiles(7).some(t => t.x === 3 && t.y === 2)).toBe(false);
        expect(advice(state).hopeless).toBe(false);
        begin(state, [6, 6, 6]);
        expect(rules.attackMonster('m2')).toBe(true);
        expect(rules.attackMonster('m2')).toBe(true);
        move(state, 3, 2);
        rules.executeEndTurn();
        expect(state.player.hp).toBe(1);
    });

    it('本回合钟印加攻和茅山射程能配合远斩，保留重投机会', () => {
        const state = desperate(6);
        const rules = state.turnSystem;
        state.caseId = 9;
        state.player.class = 'maoshanDaoist';
        state.turnBonus = { speed: 0, attack: 2, range: 0 };
        state.monsters[2].x = 1;
        rules.recomputeAllocations();
        expect(rules.getMonstersInRange()).toHaveLength(0);
        expect(advice(state).hopeless).toBe(false);
        begin(state, [6, 6, 6], ['range', 'subjugation', 'goldenBell']);
        for (let i = 0; i < 3; i++) expect(rules.attackMonster('m3')).toBe(true);
        rules.executeEndTurn();
        expect(state.player.hp).toBe(1);
    });

    it.each([6, 9])('第 %i 层只剩 1 道行，即使全 6 也无法杀敌或活着收剑', level => {
        const state = desperate(level);
        const rules = state.turnSystem;
        const landings = [state.player, ...rules.findReachableTiles(7)];
        expect(landings.every(tile => rules.calculateThreatPreview(8, tile).predictedDamage >= 1)).toBe(true);
        expect(state.monsters.every(m => m.defense * m.hp > 7)).toBe(true);
        const before = JSON.stringify([state.monsters, state.player, state.energyDice, state.turn]);
        const result = advice(state);
        expect(result.hopeless).toBe(true);
        expect(result.highlight).toBe(false);
        expect(result.line2).toContain('倒下');
        expect(result.line2).not.toContain('%');
        expect(JSON.stringify([state.monsters, state.player, state.energyDice, state.turn])).toBe(before);
    });

    it('终层一血 111 无法脱险，仍能靠高点上移两格逃出龙息', () => {
        const state = desperate(12);
        const rules = state.turnSystem;
        const now = [state.player, ...rules.findReachableTiles(2)];
        expect(now.every(tile => rules.calculateThreatPreview(3, tile).predictedDamage > 0)).toBe(true);
        const top = rules.findReachableTiles(7).find(t => t.x === 5 && t.y === 3);
        expect(rules.calculateThreatPreview(8, top).predictedDamage).toBe(0);
        expect(advice(state).hopeless).toBe(false);
    });

    it('能斩杀残敌、走到安全格或借地印免伤时，不能下必倒结论', () => {
        const kill = desperate(6);
        kill.monsters[2].hp = 1;
        expect(advice(kill).hopeless).toBe(false);
        const escape = desperate(12);
        escape.player.baseDefense = 5;
        expect(escape.turnSystem.calculateThreatPreview(11).predictedDamage).toBeGreaterThan(0);
        expect(advice(escape).hopeless).toBe(false);
        const sigil = desperate(6);
        sigil.caseId = 25;
        sigil.sigils = [{ x: sigil.player.x, y: sigil.player.y }];
        sigil.player.baseDefense = 3;
        expect(sigil.turnSystem.calculateThreatPreview(11).predictedDamage).toBe(0);
        expect(advice(sigil).hopeless).toBe(false);
    });
});

describe('降伏和护体争用同一颗骰', () => {
    function exposed(values = [3, 1, 1]) {
        const state = desperate(6);
        state.levelIndex = 6;
        Object.assign(state.player, { hp: 2, baseDefense: 3, baseRange: 5 });
        state.checkpoint.hp = 2;
        state.energyDice.forEach((die, i) => { die.value = values[i]; });
        state.turnSystem.recomputeAllocations();
        return state;
    }

    it('第六层 311，把 3 用于进攻则所有落点必倒，配护体可保住 1 点道行', () => {
        const state = exposed();
        const result = advice(state);
        expect(result).toMatchObject({ hopeless: false, highlight: false });
        expect(result.line2).toContain('原地不斩妖，护体须达6');
        expect(result.detail).toContain('3点配护体');
        expect(result.detail).not.toMatch(/可配降伏|只能/);
        const rules = state.turnSystem;
        begin(state, [3, 1, 1], ['subjugation', 'footwork', 'goldenBell']);
        expect(rules.attackMonster('m3')).toBe(true);
        for (const tile of [state.player, ...rules.getReachableTiles()]) {
            expect(rules.calculateThreatPreview(null, tile).predictedDamage).toBeGreaterThanOrEqual(2);
        }
        rules.executeEndTurn();
        expect(state.phase).toBe('game_over');
        const safe = exposed();
        begin(safe, [1, 1, 3]);
        safe.turnSystem.executeEndTurn();
        expect(safe.player.hp).toBe(1);
    });

    it('用御剑术留的 5 点金骰够破防，却不能同时填护体', () => {
        const state = exposed();
        state.player.hp = state.checkpoint.hp = 4;
        const rules = state.turnSystem;
        expect(rules.useActiveSkill()).toBe(true);
        begin(state, [1, 4, 1]);
        rules.executeEndTurn();
        expect(state.player.hp).toBe(2);
        expect(state.energyDice[0]).toMatchObject({ value: 5, isSaved: true });
        state.phase = 'energy';
        state.energyDice[1].value = state.energyDice[2].value = 1;
        rules.recomputeAllocations();
        const result = advice(state);
        expect(result.line1).toContain('重投2颗普通骰');
        expect(result.line2).toContain('护体须达8');
        expect(result.detail).toMatch(/保留5点金骰，.*5点配护体/);
        expect(result.line2 + result.detail).not.toContain('配降伏');
        expect(state.checkpoint.rerollUsed).toBe(false);
    });

    it('有第二颗可破防的骰时可兼顾攻守，两颗大骰均够护体则保留原提示', () => {
        const state = exposed([3, 2, 1]);
        expect(advice(state).detail).toMatch(/3点配护体.*2点够破防/);
        begin(state, [1, 2, 3]);
        expect(state.turnSystem.attackMonster('m3')).toBe(true);
        state.turnSystem.executeEndTurn();
        expect(state.player.hp).toBe(1);
        expect(advice(exposed([3, 3, 1])).detail).toContain('3点可配降伏');
    });

    it('检视远处敌人也不能鼓励把唯一一颗保命骰挪给降伏', () => {
        const state = exposed();
        Object.assign(state.player, { baseSpeed: 2, baseAttack: 2, baseRange: 3 });
        state.turnSystem.recomputeAllocations();
        state.ui.inspectedMonsterId = 'm1';
        expect(state.turnSystem.getMonstersInRange().map(m => m.id)).toEqual(['m3']);
        const result = advice(state);
        expect(result.detail).toContain('3点配护体');
        expect(result.detail).not.toMatch(/配降伏|够破防/);
    });

    it('若护体大骰已作符骰，先说明要撤符，不自动改配', () => {
        const state = exposed();
        Object.assign(state.player, { class: 'maoshanDaoist', baseRange: 4, baseSpeed: 2 });
        expect(state.turnSystem.assignDieToSlot('d0', 'range')).toBe(true);
        expect(advice(state).detail).toMatch(/撤.*符骰.*3点配护体/);
        expect(state.energyDice[0].assignedTo).toBe('range');
        expect(state.levelSkillUsed).toBe(false);
    });

    it('秤印可随余点生效，不把一个站定保命示例写成唯一活路', () => {
        const state = exposed();
        state.caseId = 17;
        state.sigils = [{ x: 5, y: 5 }];
        const result = advice(state);
        expect(result.line2).toContain('计入地印');
        expect(result.detail).not.toMatch(/必倒|只能|不可攻/);
        begin(state, [1, 3, 1]);
        expect(state.turnSystem.attackMonster('m3')).toBe(true);
        state.turnSystem.executeEndTurn();
        expect(state.player.hp).toBe(1);
    });

    it.each([[5, '先攻神龙1剑再退免伤'], [1, '1剑斩神龙免伤']])(
        '第四层神龙剩 %i 血，优先给出有实战解的攻势', (hp, route) => {
            const state = desperate(4);
            Object.assign(state.player, { baseDefense: 1, baseRange: 5 });
            state.monsters[0].hp = hp;
            const rules = state.turnSystem;
            rules.rollEnergyDice(false, [5, 3, 1]);
            rules.recomputeAllocations();
            expect(advice(state).detail).toContain(route);
            rules.autoAssignDice();
            expect(rules.beginAdventurerPhase()).toBe(true);
            expect(rules.attackMonster('m1')).toBe(true);
            if (hp > 1) move(state, 5, 3);
            rules.executeEndTurn();
            expect(state.player.hp).toBe(1);
        }
    );
});

describe('先看原地收剑的护体门槛', () => {
    function exposed() {
        const state = desperate(6);
        Object.assign(state.player, { hp: 2, baseDefense: 1 });
        state.energyDice[0].value = 2;
        state.turnSystem.recomputeAllocations();
        return state;
    }

    it('第六层 211 能破防却扛不住，重投只承诺骰面概率', () => {
        const state = exposed();
        const result = advice(state);
        expect(result.line2).toContain('原地不斩妖，护体须达6');
        expect(result.line2).toContain('骰面≥5');
        expect(result.detail).toContain('至少1颗≥5点约70%');
        expect(result.detail).not.toMatch(/无需重投|胜率|存活率/);
        expect(result.highlight).toBe(true);
        const rules = state.turnSystem;
        expect(rules.calculateThreatPreview(5).predictedDamage).toBe(2);
        expect(rules.calculateThreatPreview(6).predictedDamage).toBe(1);
        state.energyDice[0].isSaved = true;
        const saved = advice(state);
        expect(saved.line1).toContain('重投2颗普通骰');
        expect(saved.detail).toContain('保留2点金骰');
        expect(saved.detail).toContain('至少1颗≥5点约56%');
    });

    it('能破防时也提醒风水术，只有免费次数用尽后才可能突出观看', () => {
        const state = exposed();
        state.player.class = 'geomancer';
        expect(advice(state)).toMatchObject({ highlight: false, detail: '可先用风水术免费重投' });
        state.levelSkillUsed = true;
        expect(advice(state).highlight).toBe(true);
    });

    it('原地护体不足，现有骰面仍能靠走位撑住，先提醒试走位', () => {
        const state = desperate(2);
        Object.assign(state.player, { hp: 2, baseDefense: 1 });
        const values = [3, 1, 2];
        state.energyDice.forEach((die, i) => { die.value = values[i]; });
        const result = advice(state);
        expect(result.line2).toContain('原地不斩妖，护体须达6');
        expect(result.detail).toContain('试走位');
        expect(result).toMatchObject({ hopeless: false, highlight: false });
        begin(state, values);
        move(state, 5, 3);
        state.turnSystem.executeEndTurn();
        expect(state.player.hp).toBe(1);
    });

    it('地印守位只写护体总值，走位能脱险时不把原地上限说成全局必倒', () => {
        const seal = exposed();
        seal.caseId = 25;
        seal.sigils = [{ x: seal.player.x, y: seal.player.y }];
        const guarded = advice(seal);
        expect(guarded.line2).toContain('护体须达6');
        expect(guarded.line2).toContain('地印');
        expect(guarded.detail).not.toContain('%');
        expect(guarded.highlight).toBe(false);
        const dragon = desperate(12);
        expect(dragon.turnSystem.calculateThreatPreview(8).predictedDamage).toBeGreaterThanOrEqual(1);
        const escape = advice(dragon);
        expect(escape.line2).toBe('点上2格，轻功骰≥3，护体骰≥4');
        expect(escape.detail).toContain('重投约71%达标');
        expect(escape).toMatchObject({ hopeless: false, highlight: true });
        begin(dragon, [3, 1, 4]);
        move(dragon, dragon.player.x, dragon.player.y - 2);
        expect(dragon.turnSystem.calculateThreatPreview().predictedDamage).toBe(0);
    });
});

describe('第二层两枚骰分别达标', () => {
    function opening(upgrade, hp = 1) {
        const state = desperate(2);
        Object.assign(state.player, { baseDefense: 1, hp });
        state.player[upgrade]++;
        Object.assign(state.checkpoint, { levelIndex: 2, upgraded: upgrade, hp });
        state.turnSystem.recomputeAllocations();
        return state;
    }

    it('主卷一血不够斩掉飞头时说明两颗骰的条件和落点，不再承诺改选回春', () => {
        const state = opening('baseAttack');
        expect(advice(state)).toMatchObject({
            line2: '点上2格，轻功骰≥3，护体骰≥5', detail: '重投约59%达标，仍需走到该格',
            highlight: true, hopeless: false
        });
        for (const [gold, expected] of [[1, 33], [3, 56], [6, 89]]) {
            Object.assign(state.energyDice[0], { value: gold, isSaved: true });
            const result = advice(state);
            expect(result.detail).toBe(`保留${gold}点金骰，约${expected}%达标，仍需走到该格`);
        }
        const wind = opening('baseAttack');
        wind.player.class = 'geomancer';
        expect(advice(wind)).toMatchObject({ highlight: false, detail: '可先用风水术免费重投' });
    });

    it('四种强化、两种低血和全部手牌。现骰可活不推荐广告，不可活不再让玩家试走位', () => {
        const failures = [];
        for (const upgrade of ['baseAttack', 'baseRange', 'baseSpeed', 'baseDefense']) {
            for (const hp of [1, 2]) {
                const state = opening(upgrade, hp);
                const { player, monsters, turnSystem: rules } = state;
                expect(monsters.every(m => m.hp * m.defense > player.baseAttack + 6)).toBe(true);
                const tiles = [player, ...rules.findReachableTiles(player.baseSpeed + 6)].map(tile => ({
                    cost: tile.cost || 0, power: rules.calculateThreatPreview(1, tile).totalAttack
                }));
                let stuck = 0;
                for (let n = 0; n < 216; n++) {
                    const dice = [1, 6, 36].map(div => Math.floor(n / div) % 6 + 1);
                    rules.rollEnergyDice(false, dice);
                    rules.recomputeAllocations();
                    rules.updateMonsterIntents();
                    const free = dice.some((speed, i) => dice.some((guard, j) => i !== j && tiles.some(tile =>
                        speed + player.baseSpeed >= tile.cost && tile.power < hp * (player.baseDefense + guard))));
                    const result = rewardAdvice(state, 'reroll');
                    if (free) {
                        expect(result.highlight).toBe(false);
                    } else {
                        stuck++;
                        expect(result.detail).not.toContain('试走位');
                        expect(result.detail).toContain('%');
                    }
                    expect(result.hopeless).toBe(false);
                }
                failures.push(stuck);
            }
        }
        expect(failures).toEqual([88, 14, 88, 14, 70, 10, 63, 8]);
    });
});

describe('主卷战败不再发放原地复活', () => {
    function surrounded(hero = 'swordMaster') {
        const state = desperate(11);
        // 旧存档按保存的位置恢复三只山魈，石壁仍由当前关卡提供。
        const saved = [{ x: 2, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 2 }];
        state.monsters.forEach((monster, i) => Object.assign(monster, saved[i]));
        Object.assign(state.player, { class: hero, hp: 6, baseAttack: 5, baseDefense: 1, baseRange: 5 });
        state.checkpoint.hp = 6;
        const rules = state.turnSystem;
        begin(state, [6, 1, 6]);
        move(state, 1, 4);
        rules.executeEndTurn();
        expect(state.player.hp).toBe(5);
        state.phase = 'energy';
        begin(state, [6, 1, 1]);
        move(state, 0, 1);
        if (hero === 'swordMaster') rules.useActiveSkill();
        rules.executeEndTurn();
        expect(state.phase).toBe('game_over');
        return state;
    }

    it.each(['swordMaster', 'maoshanDaoist', 'geomancer', 'xingtianWarrior'])(
        '第十一层旧档三山魈包围 %s，剩余金骰或广告次数都不能用于原地续战', hero => {
            const state = surrounded(hero);
            const rules = state.turnSystem;
            if (hero === 'swordMaster') expect(state.savedDie.value).toBe(6);
            const before = JSON.stringify([state.player, state.monsters, state.savedDie, state.checkpoint, state.turn]);
            expect(state.canRevive).toBe(false);
            expect(state.canRecoverAtShrine).toBe(false);
            expect(rules.applyVideoReward('revive')).toBe(false);
            expect(state.phase).toBe('game_over');
            expect(JSON.stringify([state.player, state.monsters, state.savedDie, state.checkpoint, state.turn])).toBe(before);
        });

    it('新版主卷即使能靠半血走位存活，战败也不能原地续战', () => {
        const state = desperate(11);
        Object.assign(state.player, { hp: 3, baseDefense: 1 });
        state.checkpoint.hp = 3;
        const rules = state.turnSystem;
        begin(state, [2, 1, 1]);
        move(state, 1, 4);
        rules.executeEndTurn();
        expect(state.phase).toBe('game_over');
        expect(rules.calculateThreatPreview(2, { x: 1, y: 2 }).predictedDamage).toBe(0);
        expect(rules.applyVideoReward('revive')).toBe(false);
        expect(state.phase).toBe('game_over');
        expect(state.player.hp).toBe(0);
        expect(state.checkpoint.reviveUsed).toBe(false);
    });
});

describe('异闻原地复活', () => {
    // 使用案内真实的墙、地印、妖物阵容和本层血量。位置按战败时的站位设置。
    function fallen(caseId, floor, positions = []) {
        const state = battle();
        const map = getCaseBoard(caseId, floor);
        const monsters = map.monsters.map((m, i) => ({ ...m, maxHp: m.hp, ...positions[i] }));
        Object.assign(state, { phase: 'game_over', caseId, levelIndex: floor, walls: map.walls, sigils: map.sigils, monsters });
        Object.assign(state.player, map.playerStart, { hp: 0 });
        state.checkpoint.levelIndex = floor;
        return state;
    }

    function surrounded(hero = 'swordMaster') {
        // 第九案终层，右下暮钟印旁。左上是石壁，剩余四个相邻格各站一妖。
        const state = fallen(9, 12, [{ x: 3, y: 4 }, { x: 2, y: 4 }, { x: 1, y: 5 }, { x: 3, y: 5 }]);
        state.player.class = hero;
        return state;
    }

    it.each(['swordMaster', 'maoshanDaoist', 'geomancer', 'xingtianWarrior'])(
        '第九案终层四妖围住 %s，满骰无法脱险时不推荐观看', hero => {
            const state = surrounded(hero);
            const rules = state.turnSystem;
            expect(state.canRevive).toBe(true);
            expect(rules.findReachableTiles(7)).toHaveLength(0);
            expect(rules.calculateThreatPreview(7)).toMatchObject({ totalAttack: 21, predictedDamage: 3 });
            expect(state.monsters.every(m => m.hp * m.defense > state.player.baseAttack + 6)).toBe(true);
            const before = JSON.stringify([state.player, state.monsters, state.checkpoint, state.turn]);
            const result = advice(state, 'revive');
            expect(result).toMatchObject({ hopeless: true, highlight: false });
            expect(result.line2).toContain('倒下');
            expect(result.detail).toContain('免费重试');
            expect(JSON.stringify([state.player, state.monsters, state.checkpoint, state.turn])).toBe(before);
        });

    it('斩掉残血纸人或提高护体均能撑住，允许自愿复活', () => {
        const state = surrounded();
        state.monsters[2].hp = 1;
        expect(advice(state, 'revive').hopeless).toBe(false);
        expect(state.turnSystem.applyVideoReward('revive')).toBe(true);
        state.phase = 'energy';
        begin(state, [6, 6, 6]);
        expect(state.turnSystem.attackMonster('m3')).toBe(true);
        state.turnSystem.executeEndTurn();
        expect(state.player.hp).toBe(1);
        const guarded = surrounded();
        guarded.player.baseDefense++;
        expect(advice(guarded, 'revive').hopeless).toBe(false);
        expect(guarded.turnSystem.calculateThreatPreview(8).predictedDamage).toBe(2);
    });

    it('暮钟印只承接下轮降伏，旧轮余力不重复计算', () => {
        const state = surrounded('geomancer');
        state.levelSkillUsed = true;
        // 主角落脚在右侧的暮钟印上，两名纸人各守一侧，四个出口仍被封住。
        Object.assign(state.player, state.sigils[0]);
        state.monsters[2].x = state.player.x - 1;
        state.monsters[3].x = state.player.x + 1;
        expect(state.turnSystem.findReachableTiles(7)).toHaveLength(0);
        const seal = sigilEffect(state);
        expect(seal.next.attack).toBe(2);
        state.turnBonus = seal.next;
        expect(advice(state, 'revive').hopeless).toBe(true);
        state.turnBonus = null;
        state.sigilAtEnd = seal;
        expect(advice(state, 'revive').hopeless).toBe(false);
        const rules = state.turnSystem;
        expect(rules.applyVideoReward('revive')).toBe(true);
        state.phase = 'energy';
        begin(state, [6, 6, 6]);
        expect(state.turn.subjugationRemaining).toBe(9);
        for (let i = 0; i < 4; i++) expect(rules.attackMonster('m3')).toBe(true);
        rules.executeEndTurn();
        expect(state.player.hp).toBe(1);
    });

    it('第十三案驿马印只为复活后的新一轮增加轻功', () => {
        const state = fallen(13, 12);
        Object.assign(state.player, state.sigils[0]);
        state.turn.footworkRemaining = 0;
        state.sigilAtEnd = sigilEffect(state);
        expect(state.sigilAtEnd.next.speed).toBe(2);
        const rules = state.turnSystem;
        expect(rules.applyVideoReward('revive')).toBe(true);
        state.phase = 'energy';
        begin(state, [6, 6, 6]);
        expect(state.turn.footworkRemaining).toBe(9);
        expect(rules.getReachableTiles().some(t => t.cost > 7)).toBe(true);
        rules.startTurn();
        expect(state.turnBonus).toBeNull();
        expect(state.turn.footworkRemaining).toBe(state.player.baseSpeed);
    });

    function fourFoes() {
        // 第二案第十一层，飞头、两只白狐与纸人合击 18。
        return fallen(2, 11, [{ x: 1, y: 3 }, { x: 0, y: 3 }, { x: 1, y: 4 }, { x: 1, y: 5 }]);
    }

    it('四妖合击仍需护体 7，原地半血续战与满血免费重试清楚区分', () => {
        const state = fourFoes();
        state.monsters[3].hp--;
        const rules = state.turnSystem;
        const result = advice(state, 'revive');
        expect(result.line1).toContain('原地恢复至3点道行');
        expect(result.line1).toContain('新回合');
        expect(result.line2).toContain('原地不斩妖，护体须达7');
        expect(result.line2).toContain('骰面≥6');
        expect(result.detail).toContain('免费重试6道行');
        expect(result.detail).toContain('保留战场');
        expect(result.highlight).toBe(false);
        expect(rules.applyVideoReward('revive')).toBe(true);
        expect(rules.calculateThreatPreview(6).predictedDamage).toBe(state.player.hp);
        expect(rules.calculateThreatPreview(7).predictedDamage).toBeLessThan(state.player.hp);
    });

    it('可退强化回春时明确列出免费路线，下一轮只认新凝留的金骰', () => {
        const state = fourFoes();
        state.player.baseDefense++;
        Object.assign(state.checkpoint, { hp: 1, upgraded: 'baseDefense' });
        Object.assign(state.energyDice[0], { value: 6, isSaved: true });
        const old = advice(state, 'revive');
        expect(old.highlight).toBe(false);
        expect(old.line2).not.toContain('金骰');
        expect(old.detail).toContain('免费重试1道行');
        expect(old.detail).toContain('退强化回满');
        state.savedDie = { value: 6 };
        expect(advice(state, 'revive').line2).toContain('金骰');
    });

    it('只统计本层已斩和余血，显示向上取整的恢复量及免费重试', () => {
        const state = fallen(1, 5);
        state.player.maxHp = 7;
        state.stats.monstersSlain = 19;
        state.monsters[1].hp = 0;
        const result = advice(state, 'revive');
        expect(result.line1).toContain('原地恢复至4点道行');
        expect(result.line2).toBe('本层已斩1只，余2只共5点血');
        expect(result.detail).toContain('免费重试');
        expect(result.highlight).toBe(true);
        state.monsters[2].hp = 0;
        expect(advice(state, 'revive').line2).toContain('灯魅余3点血');
        state.checkpoint.reviveUsed = true;
        expect(advice(state, 'revive').highlight).toBe(false);
    });

    it('入层残血且无其他回春机会时可突出复活，仅伤过敌人不突出', () => {
        const state = fallen(1, 5);
        expect(advice(state, 'revive').highlight).toBe(false);
        state.checkpoint.hp = 1;
        expect(advice(state, 'revive').highlight).toBe(true);
        state.checkpoint.hp = 6;
        state.monsters[0].hp--;
        expect(advice(state, 'revive').highlight).toBe(false);
    });
});
