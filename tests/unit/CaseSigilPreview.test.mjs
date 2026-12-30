// @vitest-environment node
import { expect, it } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { captureRewardTurn, restoreRewardTurn } from '../../js/RewardTurn.js';
import { drawSigilTip } from '../../js/render/Tactics.js';

function battle(caseId, values = [3, 1, 2]) {
    const state = new GameState();
    Object.assign(state.player, { class: 'swordMaster', baseSpeed: 1, baseAttack: 1, baseDefense: 1, baseRange: 2 });
    state.caseId = caseId;
    state.sigils = [{ x: 0, y: 0 }, { x: 1, y: 0 }];
    state.monsters = [{
        id: 'm1', type: 'paper', x: 2, y: 0, hp: 2, maxHp: 2, speed: 0, defense: 2, range: 2, attack: 4
    }];
    const slots = ['footwork', 'subjugation', 'goldenBell'];
    state.energyDice = values.map((value, i) => ({ id: 'd' + i, value, assignedTo: slots[i] }));
    state.turnSystem = new TurnSystem(state);
    state.turnSystem.recomputeAllocations();
    state.turnSystem.updateMonsterIntents();
    return state;
}

function lines(state) {
    const output = [];
    const ctx = {
        save() {}, restore() {}, fillRect() {},
        fillText(text, x, y, width) {
            const size = Number(this.font.match(/(\d+)px/)[1]);
            expect(size * text.length).toBeLessThanOrEqual(width);
            output.push(text);
        }
    };
    drawSigilTip({ state, ctx }, { diceTray: { x: 32, w: 686 } });
    expect(output).toHaveLength(2);
    return output;
}

it('钟印实际出剑后按剩余降伏变档，临时加成按回合替换', () => {
    const state = battle(9);
    const rules = state.turnSystem;
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(lines(state)[1]).toContain('下回合降伏+2');
    expect(rules.attackMonster('m1')).toBe(true);
    expect(lines(state)[1]).toContain('下回合降伏+1');
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.turnBonus.attack).toBe(1);
    expect(state.turn.subjugationTotal).toBe(2);
    state.phase = 'energy';
    rules.autoAssignDice();
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.turnBonus.attack).toBe(2);
    expect(state.turn.subjugationTotal).toBe(3);
    rules.startTurn();
    expect(state.turnBonus).toBeNull();
    expect(state.turn.subjugationTotal).toBe(1);
});

it('潮印按收剑时的距离锁定护体，即使妖物靠近也不改档', () => {
    const state = battle(41);
    const rules = state.turnSystem;
    Object.assign(state.monsters[0], { speed: 2, range: 1 });
    rules.updateMonsterIntents();
    expect(state.threatPreview).toMatchObject({ sigil: '护体+1', totalAttack: 4, defense: 4, predictedDamage: 1 });
    rules.setLandingPreview(state.sigils[1]);
    expect(lines(state)[0]).toContain('距1格');
    expect(rules.plannedLanding.threat).toMatchObject({ sigil: '护体+2', defense: 5, predictedDamage: 0 });
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.monsters[0].x).toBe(1);
    expect(state.player.hp).toBe(5);
    expect(state.turnBonus).toBeNull();
});

it('镜印比较骰面且显示实际差额，旁证提示在预演退出后恢复', () => {
    const state = battle(33, [3, 5, 2]);
    const rules = state.turnSystem;
    state.sigils.shift();
    state.evidence = { ...state.sigils[0], taken: false };
    rules.updateMonsterIntents();
    expect(lines(state)[0]).toContain('取证');
    rules.setLandingPreview(state.sigils[0]);
    expect(lines(state)[0]).toContain('可取证');
    expect(lines(state)[0]).toContain('还差4点');
    expect(lines(state)[1]).toContain('条件未满足');
    expect(rules.assignOrSwapDie('d1', 'goldenBell')).toBe(true);
    expect(lines(state)[0]).toContain('护体骰5大于降伏骰2');
    expect(lines(state)[1]).toContain('落点收剑 → 下回合降伏+1');
    rules.setLandingPreview(null);
    expect(lines(state)[0]).toContain('取证');
});

it('十二区预演证物格时保留取证状态、地印条件和已有加成，正文不用缩放', () => {
    for (let id = 1; id <= 48; id += 4) {
        const state = battle(id, [6, 5, 2]);
        const rules = state.turnSystem;
        state.turnBonus = { speed: 0, attack: 2, range: 0 };
        state.evidence = { ...state.sigils[1], taken: false };
        Object.assign(state.player, { baseSpeed: 7, baseAttack: 5 });
        rules.recomputeAllocations();
        rules.updateMonsterIntents();
        rules.setLandingPreview(state.evidence);
        const [tip, status] = lines(state);
        expect(tip).toContain('可取证');
        expect(tip).toContain('印');
        expect(status).toContain('本回合降伏+2');
        state.evidence.taken = true;
        expect(lines(state)[0]).toContain('已取证');
    }
});

it('款印斩妖后取消当轮护体，改为下轮降伏', () => {
    const state = battle(45);
    const rules = state.turnSystem;
    state.monsters.push({ ...state.monsters[0], id: 'm2', x: 1, y: 1, hp: 1 });
    expect(rules.beginAdventurerPhase()).toBe(true);
    expect(lines(state)[1]).toContain('原地收剑 → 护体+1');
    expect(rules.attackMonster('m2')).toBe(true);
    expect(lines(state)[0]).toContain('本层已斩妖');
    expect(state.threatPreview).toMatchObject({ sigil: '下回合降伏+1', defense: state.turn.goldenBellTotal });
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.turnBonus.attack).toBe(1);
});

it('真实落点携带轻功花费，秤印预演、选定和到达时说法一致', () => {
    const state = battle(17);
    const rules = state.turnSystem;
    rules.setLandingPreview(state.sigils[1]);
    expect(rules.plannedLanding.cost).toBe(2);
    const [first] = lines(state);
    expect(first).toContain('余轻功2、降伏2');
    const landing = rules.plannedLanding;
    expect(rules.beginAdventurerPhase()).toBe(true);
    state.selectedTile = landing;
    expect(lines(state)[0]).toBe(first);
    state.selectedTile = null;
    expect(rules.spendFootwork(2)).toBe(true);
    Object.assign(state.player, state.sigils[1]);
    rules.updateMonsterIntents();
    expect(lines(state)[0]).toBe(first);
    expect(lines(state)[1]).toContain('原地收剑 → 护体+2');
});

it.each([1, 2])('钟印降伏+%i 在奖励重投与冷恢复后恰好保留一次', amount => {
    const state = battle(9);
    const rules = state.turnSystem;
    state.checkpoint = { stats: { ...state.stats }, reviveUsed: false, rerollUsed: false };
    state.rewardVideoAvailable = true;
    expect(rules.beginAdventurerPhase()).toBe(true);
    if (amount === 1) expect(rules.attackMonster('m1')).toBe(true);
    expect(rules.executeEndTurn()).toBe(true);
    state.phase = 'energy';
    expect(rules.applyVideoReward('reroll')).toBe(true);
    state.checkpoint.rewardTurn = captureRewardTurn(state, 'reroll');
    const cold = battle(9);
    cold.checkpoint = JSON.parse(JSON.stringify(state.checkpoint));
    expect(restoreRewardTurn(cold)).toBe(true);
    expect(cold.turnBonus).toEqual({ speed: 0, attack: amount, range: 0 });
    cold.turnSystem.recomputeAllocations();
    cold.turnSystem.recomputeAllocations();
    expect(cold.turn.subjugationTotal).toBe(1 + amount);
    expect(cold.checkpoint.rerollUsed).toBe(true);
    cold.checkpoint.rewardTurn.turnBonus.speed = 2;
    expect(restoreRewardTurn(cold)).toBe(false);
});
