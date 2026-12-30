// 离线按正式试配建议行动。只替换单层战斗，成长、重试、种子均沿用关卡校核。
import assert from 'node:assert/strict';
import { GameState } from '../js/GameState.js';
import { TurnSystem } from '../js/TurnSystem.js';
import { campaignDice, campaignLimits, campaignSamples } from './check-case-boards.mjs';

function startBattle(caseId, level, stats, seed, hp) {
    const state = new GameState();
    Object.assign(state, {
        caseId: caseId || null, levelIndex: level.id, isBoss: Boolean(level.isBoss),
        grid: level.gridSize, walls: level.walls, exit: level.exitPosition, sigils: level.sigils || null,
        monsters: level.monsters.map(m => ({ ...m, maxHp: m.maxHp ?? m.hp }))
    });
    Object.assign(state.player, level.playerStart, {
        hp, class: 'swordMaster', baseSpeed: stats.speed, baseAttack: stats.attack,
        baseDefense: stats.defense, baseRange: stats.range
    });
    const rules = new TurnSystem(state);
    state.turnSystem = rules;
    const die = campaignDice(seed);
    const roll = rules.rollEnergyDice.bind(rules);
    rules.rollEnergyDice = () => roll(false, [die(), die(), die()]);
    rules.startTurn();
    return rules;
}

function move(rules, tile) {
    if (!tile) return;
    const path = rules.findPathTo(tile.x, tile.y);
    assert.ok(path && path.x === tile.x && path.y === tile.y && rules.spendFootwork(path.cost), '试配落点不可达');
    Object.assign(rules.state.player, { x: tile.x, y: tile.y });
    rules.updateMonsterIntents();
}

// 同一骰序也可能有两条路。救命判断使用出剑后的实际预伤，不用移动到攻击格时的预伤。
export function selectAdvice(plan, hp) {
    const loss = plan.primaryStrike?.afterLoss ?? plan.primaryLoss;
    const other = plan.strike?.afterLoss ?? plan.alternateLoss;
    const switchPlan = Boolean(plan.alternate && loss >= hp && other < hp);
    return { switchPlan, predicted: switchPlan ? other : loss };
}

function followAdvice(rules) {
    const { state } = rules;
    state.rollEndTime = 0;
    rules.update();
    assert.ok(rules.autoAssignDice());
    const choice = selectAdvice(rules.diceComparison, state.player.hp);
    if (choice.switchPlan) assert.ok(rules.autoAssignDice());
    const { plannedLanding: tile, shownStrike: strike } = rules;
    assert.ok(rules.beginAdventurerPhase());
    if (!strike?.beforeMove) move(rules, tile);
    if (strike) {
        for (let j = 0; j < strike.hits; j++) assert.ok(rules.attackMonster(strike.monster.id));
        if (strike.beforeMove) move(rules, tile);
        move(rules, strike.retreat);
    }
    return choice;
}

function snapshot({ player, monsters, turnBonus }) {
    // 骰面改变不算进展。借印取得的下轮增益变动算进展。
    return JSON.stringify([turnBonus, ...[player, ...monsters].map(m => [m.x, m.y, m.hp])]);
}

function newAudit() {
    return { checked: 0, deaths: 0, caps: [], swaps: 0, mismatches: 0, longest: { turns: 0 }, allIdle: 0 };
}

function playFloor(caseId, level, stats, seed, hp, audit) {
    const rules = startBattle(caseId, level, stats, seed, hp);
    const { state } = rules;
    let idle = 0;
    let streak = 0;
    for (let turns = 1; turns <= campaignLimits.rounds; turns++) {
        const before = snapshot(state);
        const startHp = state.player.hp;
        const { switchPlan, predicted } = followAdvice(rules);
        const clear = state.monsters.every(m => !m.hp);
        if (!clear) assert.ok(rules.executeEndTurn());
        audit.checked++;
        if (switchPlan) audit.swaps++;
        const actual = startHp - state.player.hp;
        if (actual !== Math.min(startHp, predicted)) {
            audit.mismatches++;
            audit.firstMismatch ??= { floor: level.id, seed, turns, predicted, actual, startHp };
        }
        if (clear) return { turns, idle, hp: state.player.hp };
        if (!state.player.hp) {
            audit.deaths++;
            return null;
        }
        if (before === snapshot(state)) {
            idle++;
            audit.allIdle++;
            streak++;
            if (streak > audit.longest.turns) audit.longest = { floor: level.id, turns: streak, seed };
        } else streak = 0;
    }
    audit.caps.push(level.id);
    return null;
}

// 古祠对照逐次复用相同入场，失败尝试的静止回合也计入。原预算仍只平均成功路线。
export function adviceAttempt(caseId, level, stats, seed, hp) {
    const audit = newAudit();
    const result = playFloor(caseId, level, stats, seed, hp, audit);
    return { result, ...audit };
}

export function adviceCampaign(levels, caseId, samples, strategy) {
    const audit = newAudit();
    const runs = campaignSamples(levels, caseId, samples, strategy,
        (level, stats, seed, hp) => playFloor(caseId, level, stats, seed, hp, audit));
    const completed = runs.filter(r => !r.stopped);
    const average = key => completed.length ? completed.reduce((sum, r) => sum + r[key], 0) / completed.length : null;
    const { allIdle, ...summary } = audit;
    return {
        ...summary, turns: average('turns'), idle: average('idle'),
        clean: completed.filter(r => !r.retries).length,
        stops: runs.filter(r => r.stopped).map(r => r.stopped)
    };
}
