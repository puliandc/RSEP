// @vitest-environment node
import { expect, it } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';

function hill(floor = 3) {
    const game = Object.create(Main.prototype);
    const state = game.gameState = new GameState();
    const rules = state.turnSystem = game.turnSystem = new TurnSystem(state);
    game.loadLevel(LevelData[floor - 1]);
    Object.assign(state.player, {
        class: 'swordMaster', x: 5, y: 4, hp: 5,
        baseSpeed: 1, baseAttack: 2, baseDefense: 1, baseRange: 2
    });
    const foe = state.monsters[0];
    Object.assign(foe, { x: 3, y: 2, hp: 2 });
    state.turn.waitRounds = 1;

    function suggest(dice = [6, 2, 5]) {
        rules.rollEnergyDice(false, dice);
        state.rollEndTime = 0;
        rules.update();
        rules.autoAssignDice();
        return rules.diceComparison;
    }
    return { game, state, rules, foe, suggest };
}

it('山魈岭 #30 第17手仍首推原地免伤，主动切到攻势才显示退步，换回不留金框', () => {
    const { game, rules, state, suggest } = hill();
    state.turn.waitRounds = 0;
    suggest([5, 1, 2]);
    game.beginAction();
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.turn.waitRounds).toBe(1);
    const plan = suggest();
    expect(plan).toMatchObject({
        primaryIntent: 'guard', primaryLanding: null, primaryLoss: 0,
        alternateIntent: 'strike', alternateLoss: 2
    });
    expect(rules.shownStrike).toBeNull();
    expect(state.threatPreview.predictedDamage).toBe(0);
    rules.autoAssignDice();
    expect(state.turn).toMatchObject({ footworkTotal: 7, subjugationTotal: 7, goldenBellTotal: 3 });
    expect(rules.shownStrike).toMatchObject({
        tile: { x: 3, y: 4, cost: 4 }, afterLoss: 2,
        retreat: { x: 4, y: 4, cost: 2, halfRetreat: true }
    });
    rules.autoAssignDice();
    expect(rules.shownStrike).toBeNull();
    expect(rules.plannedLanding).toBeNull();
    game.beginAction();
    expect(state.selectedTile).toBeNull();
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player.hp).toBe(5);
});

it.each([
    { dice: [6, 5, 1], attack: true },
    { dice: [1, 1, 1], attack: false }
])('出剑后退一格仍损2，下手 $dice 可斩或可藏', ({ dice, attack }) => {
    const { game, rules, state, foe, suggest } = hill();
    suggest();
    rules.autoAssignDice();
    game.beginAction();
    game.handleTileClick(3, 4);
    expect(state.turn.footworkRemaining).toBe(3);
    expect(state.selectedTile).toBeNull();
    game.handleTileClick(3, 2);
    expect(foe.hp).toBe(1);
    expect(state.selectedTile).toMatchObject({
        x: 4, y: 4, cost: 2, withdraw: true, halfRetreat: true, threat: { predictedDamage: 2 }
    });
    game.handleTileClick(4, 4);
    expect(state.turn.footworkRemaining).toBe(1);
    expect(rules.executeEndTurn()).toBe(true);
    expect(state.player).toMatchObject({ hp: 3, x: 4, y: 4 });
    // 山魈要先绕墙到 (2,2) 才能反击，下轮可以原地还手。
    expect(foe).toMatchObject({ hp: 1, x: 2, y: 2 });
    const plan = suggest(dice);
    if (attack) expect(plan.primaryLanding).toBeNull();
    else expect(plan.primaryLanding).toMatchObject({ x: 5, y: 4, cost: 2 });
    game.beginAction();
    if (attack) game.handleTileClick(foe.x, foe.y);
    else game.handleTileClick(5, 4);
    expect(foe.hp).toBe(attack ? 0 : 1);
    expect(state.threatPreview.predictedDamage).toBe(0);
});

it('改走其他格不再沿用原来的出剑和撤步提示', () => {
    const { game, rules, state, suggest } = hill();
    suggest();
    rules.autoAssignDice();
    game.beginAction();
    game.handleTileClick(4, 4);
    expect(rules.shownStrike).toBeNull();
    expect(state.selectedTile).toBeNull();
});

it('半退后下手的216种骰面均可保命，停在出剑处则全1无处避伤', () => {
    const { state, rules, foe, suggest } = hill();
    Object.assign(state.player, { x: 4, hp: 3 });
    state.turn.waitRounds = 0;
    Object.assign(foe, { hp: 1, x: 2 });
    let slain = 0;
    for (let n = 0; n < 216; n++) {
        rules.setLandingPreview(null);
        const dice = [n % 6, Math.floor(n / 6) % 6, Math.floor(n / 36)].map(i => i + 1);
        const plan = suggest(dice);
        if (plan.primaryStrike?.tier === 2) slain++;
        expect(plan.primaryStrike?.afterLoss ?? plan.primaryLoss).toBe(0);
    }
    expect(slain).toBe(152);
    state.player.x = 3;
    foe.x = 3;
    rules.setLandingPreview(null);
    expect(suggest([1, 1, 1]).primaryLoss).toBeGreaterThan(0);
});

it('未等骰、道行不足、还差多剑、已有秘术和其他玩法均不插入半退', () => {
    for (const change of [
        s => { s.turn.waitRounds = 0; },
        s => { s.player.hp = 4; },
        s => { s.monsters[0].hp = 3; },
        s => { s.player.class = 'maoshanDaoist'; },
        s => { s.swordMasterArmed = true; },
        s => { s.caseId = 1; },
        s => { s.turnBonus = { speed: 1, range: 0, attack: 0 }; },
        s => { s.revisit = {}; }
    ]) {
        const { state, suggest } = hill();
        change(state);
        expect(suggest().strike?.retreat?.halfRetreat).toBeUndefined();
    }
});

it('余步不足、已有全退免伤路线或余步不够退回掩体时，保留原建议', () => {
    const { state, suggest } = hill();
    const short = suggest([3, 2, 5]).strike;
    expect(short).toMatchObject({ budget: 4, tile: { cost: 4 }, afterLoss: 2 });
    expect(short.retreat).toBeUndefined();
    state.player.baseSpeed = 2;
    const full = suggest().primaryStrike;
    expect(full).toMatchObject({ afterLoss: 0, retreat: { cost: 4 } });
    expect(full.retreat.halfRetreat).toBeUndefined();
    const other = hill(7);
    other.state.monsters[1].hp = 0;
    Object.assign(other.state.player, { x: 3, y: 4 });
    Object.assign(other.foe, { x: 2, y: 2 });
    const { strike } = other.suggest();
    expect(strike).toMatchObject({ tile: { x: 1, y: 3, cost: 5 }, afterLoss: 2 });
    expect(other.rules.calculateThreatPreview(null, { x: 2, y: 4 }).stationary).toBe(false);
    expect(strike.retreat).toBeUndefined();
});
