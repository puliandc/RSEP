import { keepWitness } from './Revisit.js';
import { sigilEffect } from './CaseSigils.js';

const attack = 'subjugation';
const move = 'footwork';
const guard = 'goldenBell';
const attackFirst = [attack, move, guard];
const guardFirst = [guard, attack, move];
const moveFirst = [move, attack, guard];
const orders = [attackFirst, guardFirst, moveFirst, [attack, guard, move], [guard, move, attack], [move, guard, attack]];

function bonus(order, dice, key) {
    return dice[order.indexOf(key)]?.value || 0;
}

export function defaultAllocation(system) {
    const { state } = system;
    const dice = state.energyDice.filter(d => d.assignedTo !== 'range').sort((a, b) => b.value - a.value);
    const inRange = system.getMonstersInRange().length > 0;
    const preview = system.calculateThreatPreview();
    const recommended = preview.totalAttack >= 6 ? guardFirst : inRange ? attackFirst : moveFirst;
    return { dice, recommended, inRange, preview };
}

// 只比较不同槽值。射程骰已锁定时只分配其余两颗，空槽仍保留基础属性。
function allocations(state, dice, recommended) {
    const { player, turnBonus } = state;
    const speed = player.baseSpeed + (turnBonus?.speed || 0);
    const strength = player.baseAttack + (turnBonus?.attack || 0);
    const plans = [];
    for (const order of [recommended, ...orders]) {
        const budget = speed + bonus(order, dice, move);
        const power = strength + bonus(order, dice, attack);
        if (plans.some(plan => plan.budget === budget && plan.power === power)) continue;
        plans.push({ order, budget, power, guard: bonus(order, dice, guard), loss: Infinity });
    }
    return plans;
}

// 同一目标格的合击与配骰无关。地印却按本轮剩余点数结算，必须用各方案的余点。
function trialTurn(plan, spent = 0) {
    return {
        footworkRemaining: plan.budget, subjugationTotal: plan.power, subjugationRemaining: plan.power - spent
    };
}

function ward(state, plan, tile, spent = 0) {
    return sigilEffect(state, tile, tile.cost, trialTurn(plan, spent))?.guard || 0;
}

function betterStrike(a, b) {
    // 先保留斩杀和低损的优先级。同样安全时，多出一剑比溢出的护体更有用。
    return b.tier - a.tier || a.loss - b.loss || b.hits - a.hits
        || b.guard - a.guard || a.tile.cost - b.tile.cost;
}

// 先按未出剑的合击筛选。只有候选会改变妖物占位或地印时，才在副本上推演出剑后收剑。
function afterStrike(system, strike) {
    const { state } = system;
    const { tile, monster, tier, hits, guard } = strike;
    if (tier !== 2) {
        if (!state.sigils?.some(s => s.x === tile.x && s.y === tile.y)) return strike.loss;
        const defense = state.player.baseDefense + guard + ward(state, strike, tile, hits * monster.defense);
        return Math.floor(strike.incoming / Math.max(1, defense));
    }
    return afterKill(system, strike)?.calculateThreatPreview(null, tile).predictedDamage ?? 0;
}

// 斩杀会同时改变可通行位置、地印与剩余妖物的进路。
function afterKill(system, { monster, hits, budget, power, guard }) {
    const { state } = system;
    const monsters = state.monsters.map(m => m === monster ? { ...m, hp: m.hp - hits } : m);
    if (!monsters.some(m => m.hp > 0)) return null;
    const turn = {
        footworkRemaining: budget, subjugationTotal: power,
        subjugationRemaining: power - hits * monster.defense, goldenBellTotal: state.player.baseDefense + guard
    };
    return new system.constructor({ ...state, monsters, turn });
}

// 首次试配时对每个落点推演一次未出剑的合击，六种配法共用。
function compareLandings(system, plans, preview) {
    const { state, plannedLanding } = system;
    const { x, y } = state.player;
    const moves = system.findReachableTiles(Math.max(...plans.map(p => p.budget)));
    const strikes = [];
    const threats = new Map([[y * state.grid.cols + x, preview]]);
    // 只缓存位置决定的妖袭。护体和地印按每种走法现算。
    function at(tile) {
        const key = tile.y * state.grid.cols + tile.x;
        if (!threats.has(key)) threats.set(key, system.calculateThreatPreview(null, tile));
        return threats.get(key);
    }
    for (const point of [{ x, y, cost: 0 }, ...moves]) {
        const tile = { x: point.x, y: point.y, cost: point.cost };
        const manual = plannedLanding?.x === tile.x && plannedLanding.y === tile.y;
        const onSeal = state.sigils?.some(s => s.x === tile.x && s.y === tile.y);
        const targets = system.getMonstersInRange(tile);
        let incoming = null;
        for (const plan of plans) {
            const { order, budget, guard, power } = plan;
            if (tile.cost > budget) continue;
            const prefer = manual || (!plan.manual && tile.cost < plan.tile?.cost);
            if (plan.loss === 0 && !prefer && !targets.some(m => power >= m.defense)) continue;
            if (incoming === null) incoming = at(tile).totalAttack;
            const defense = state.player.baseDefense + guard + (onSeal ? ward(state, plan, tile) : 0);
            const loss = Math.floor(incoming / Math.max(1, defense));
            if (loss < plan.loss || (loss === plan.loss && prefer)) {
                Object.assign(plan, { loss, tile, manual, incoming });
            }
            for (const monster of targets) {
                if (power < monster.defense) continue;
                const available = monster.hp - Number(keepWitness(state, monster, tile));
                if (!available) continue;
                const hits = Math.min(available, Math.floor(power / monster.defense));
                const tier = hits === monster.hp ? 2 : 1;
                strikes.push({ monster, hits, tier, loss, tile, order, guard, budget, power, incoming });
            }
        }
    }
    return { strikes: strikes.sort(betterStrike), at, moves };
}

function safeStrike(system, strikes, guard) {
    let best = null;
    for (const strike of strikes) {
        if (best && strike.tier < best.tier) break;
        if (strike.loss !== guard.loss || (guard.manual && strike.tile !== guard.tile)) continue;
        strike.afterLoss = afterStrike(system, strike);
        if (strike.afterLoss === 0) return strike;
        if (strike.afterLoss > strike.loss) continue;
        if (!best || strike.afterLoss < best.afterLoss) best = strike;
    }
    return best;
}

// 金框先标出剑处。哪怕退路经过被斩的妖物，也只在最后一剑后才亮出退路。
function retreatAfterKill(system, strikes, guard) {
    if (system.plannedLanding || guard.loss >= system.state.player.hp) return null;
    for (const strike of strikes) {
        if (strike.tier !== 2) break;
        const { tile, budget } = strike;
        const left = budget - tile.cost;
        if (left < 2 || strike.loss <= guard.loss) continue;
        const next = afterKill(system, strike);
        if (!next || next.calculateThreatPreview(null, tile).predictedDamage <= guard.loss) continue;
        next.state.turn.footworkRemaining = left;
        for (const { x, y, cost } of next.findReachableTiles(left, tile)) {
            const retreat = { x, y, cost };
            const afterLoss = next.calculateThreatPreview(null, retreat).predictedDamage;
            if (afterLoss <= guard.loss) return { ...strike, retreat, afterLoss };
        }
    }
    return null;
}

// 原地够得着，走到安全格反而打不到时，先攻再退。只选不会改变占位的剑数，
// 退路和合击沿用同一个落点；地印则按出剑后的余点重算。
function strikeThenMove(system, plans, strikes, guard) {
    if (guard.loss >= system.state.player.hp) return null;
    let best = null;
    for (const strike of strikes) {
        if (strike.tier !== 1 || strike.tile.cost || strike.loss <= guard.loss) continue;
        const plan = plans.find(p => p.order === strike.order);
        if (plan.loss !== guard.loss || !plan.tile.cost || (guard.manual && !plan.manual)) continue;
        const { tile, loss, incoming } = plan;
        const option = { ...strike, tile, loss, incoming, beforeMove: true };
        option.afterLoss = afterStrike(system, option);
        if (option.afterLoss > loss) continue;
        if (!best || betterStrike(option, best) < 0) best = option;
    }
    return best;
}

// 隔着掩体时，靠近才够得着，出剑后还可退回掩体。限非致命一击，
// 妖物占位不变，同一格的合击可复用；秤印等仍按两段轻功和剑数重算。
function approachAndRetreat(system, { strikes, at }, guard) {
    const { state } = system;
    if (system.plannedLanding || guard.loss >= state.player.hp) return null;
    const maxBudget = strikes.reduce((n, s) => Math.max(n, s.budget), 0);
    const paths = new Map();
    for (const strike of strikes) {
        const { tile, tier, budget } = strike;
        const left = budget - tile.cost;
        if (tier !== 1 || !tile.cost || left < 2 || strike.loss <= guard.loss) continue;
        if (!paths.has(tile)) paths.set(tile, system.findReachableTiles(maxBudget - tile.cost, tile));
        for (const { x, y, cost } of paths.get(tile)) {
            if (cost > left) continue;
            const retreat = { x, y, cost };
            const incoming = at(retreat).totalAttack;
            const loss = Math.floor(incoming / (state.player.baseDefense + strike.guard));
            const afterLoss = afterStrike(system, { ...strike, tile: retreat, budget: left, incoming, loss });
            if (afterLoss <= guard.loss) return { ...strike, retreat, afterLoss };
        }
    }
    return null;
}

// 仅补充玩家主动切换的攻势。末妖还剩一剑，本轮仍损 2，至少留 3 点道行。
// 绕墙追击会改变下回合的退路。按敌人落点确认最小轻功仍能回到掩体。
function withHalfRetreat(system, { moves, at }, first, strike) {
    const { state, plannedLanding } = system;
    const { player, turn } = state;
    const { monster, tile, budget } = strike;
    if (!turn.waitRounds || first.monster || first.tile.cost || first.incoming || plannedLanding
        || strike.retreat || strike.afterLoss !== 2 || monster.hp !== strike.hits + 1 || player.hp < 5
        || state.fixedBattle || state.caseId || state.sigils || state.turnBonus || state.swordMasterArmed
        || turn.range !== player.baseRange || system.canAssignTo('range')
        || monster.attack < player.baseDefense + 6 || monster.defense <= player.baseAttack + 1
        || state.monsters.some(m => m !== monster && m.hp > 0)) return strike;

    const minimum = player.baseSpeed + 1;
    const left = budget - tile.cost;
    if (left < 2 || tile.cost <= minimum || !at(player).stationary || !at(tile).stationary) return strike;
    const steps = system.findReachableTiles(minimum, tile);
    // 停在出剑处就能靠小骰脱身时，不建议多走一步。
    if (steps.some(step => !at(step).totalAttack)) return strike;
    for (const { x, y, cost, path } of steps) {
        if (cost > left || path.length !== 1) continue;
        if (!moves.some(m => m.x === x && m.y === y && m.cost <= minimum && m.path.length === 1)) continue;
        const response = at({ x, y });
        if (response.totalAttack !== strike.incoming) continue;
        if (!response.stationary) {
            const next = afterApproach(system, { x, y, cost }, false, strike);
            if (next.isBlocked(player.x, player.y, { x, y }) || next.calculateThreatPreview(1, player).totalAttack) continue;
        }
        return { ...strike, retreat: { x, y, cost, halfRetreat: true } };
    }
    return strike;
}

// 当斩最后一妖就能解封时，只看未出剑的预伤会让人一直等在墙后。
function finishStrike(system, strikes) {
    if (system.plannedLanding) return null;
    const living = system.state.monsters.filter(m => m.hp > 0);
    if (living.length !== 1) return null;
    const final = strikes.find(s => s.tier === 2);
    return final && { ...final, afterLoss: 0 };
}

// 首配仍会倒下时，备选可以用同一套骰改落点。站印还需试少斩几剑，保留余点护体。
function rescueStrike(system, strikes) {
    const { player, sigils } = system.state;
    for (const strike of strikes) {
        if (strike.afterLoss == null) strike.afterLoss = afterStrike(system, strike);
        if (strike.afterLoss < player.hp) return strike;
        if (!sigils?.some(s => s.x === strike.tile.x && s.y === strike.tile.y)) continue;
        for (let hits = strike.hits - 1; hits > 0; hits--) {
            const partial = { ...strike, hits, tier: 1, stop: true };
            partial.afterLoss = afterStrike(system, partial);
            if (partial.afterLoss < player.hp) return partial;
        }
    }
    return null;
}

function nearestShot(system, origin, limit = Infinity) {
    let best = null;
    for (const tile of system.findReachableTiles(limit, origin)) {
        if (best && tile.cost >= best.cost) continue;
        if (system.getMonstersInRange(tile).length) best = tile;
    }
    return best;
}

// 隔墙时，格距更近的落点可能是死角。静止单妖只沿能缩短出剑路程的方向走。
function aroundWall(system, { strikes, moves, at }, guard, direct, enemy) {
    const { state } = system;
    const { player } = state;
    if (state.fixedBattle || state.swordMasterArmed || state.turn.range !== player.baseRange
        || system.hasLineOfSight(player.x, player.y, enemy.x, enemy.y)
        || (direct && (!at(direct.tile).stationary || system.getMonstersInRange(direct.tile).length))) return direct;
    const route = nearestShot(system, player);
    if (!route) return direct;
    const before = route.cost;
    if (direct && nearestShot(system, direct.tile, before - 1)) return direct;
    // 已有出剑机会时只撤下折返建议，保留守势和原有的进攻备选。
    if (strikes.length) return null;
    const safe = tile => {
        const { stationary, totalAttack } = at(tile);
        return stationary && !totalAttack;
    };
    let best = null;
    let cost = 0;
    for (const { x, y, stepCost } of route.path) {
        cost += stepCost;
        if (cost > guard.budget) break;
        const tile = { x, y, cost };
        if (safe(tile)) best = { tile, after: before - cost };
    }
    // 第一格要斜走而本轮仅够直行时，仍可从旁边绕出一步。
    if (!best && route.path[0].stepCost > guard.budget) {
        for (const { x, y, cost } of moves) {
            const tile = { x, y, cost };
            if (cost > guard.budget || !safe(tile)) continue;
            const rest = nearestShot(system, tile, (best?.after ?? before) - 1);
            if (rest) best = { tile, after: rest.cost };
        }
    }
    if (!best) return null;
    const { tile } = best;
    const next = afterApproach(system, tile, true, guard);
    const after = next === system ? best.after : next.getMonstersInRange(tile).length ? 0 : nearestShot(next, tile).cost;
    const step = { ...guard, tile, advance: true };
    if (after) step.detour = { before, after };
    else step.pursuit = { moving: false, after, escape: 1 };
    return step;
}

// 双方都打不到且原地等不会改变局面。先找免伤靠近的掩体，
// 无法再靠近时，给出至多损 1 的破防交换，随时可切回原地守势。
function breakStandoff(system, plans, board, guard) {
    const { strikes, moves, at } = board;
    const { state } = system;
    const living = state.monsters.filter(m => m.hp > 0);
    if (living.length !== 1 || system.plannedLanding || guard.tile.cost || guard.loss || guard.incoming) return null;
    const [enemy] = living;
    const gap = p => Math.max(Math.abs(enemy.x - p.x), Math.abs(enemy.y - p.y));
    const nearby = moves
        .filter(p => gap(p) < gap(state.player))
        .sort((a, b) => gap(a) - gap(b) || a.cost - b.cost);
    for (const { x, y, cost } of nearby) {
        const tile = { x, y, cost };
        const incoming = at(tile).totalAttack;
        if (incoming) continue;
        const plan = plans.find(p => p.budget >= cost);
        const direct = { ...plan, tile, incoming, loss: 0, advance: true };
        return aroundWall(system, board, guard, direct, enemy);
    }
    if (!strikes.length) return aroundWall(system, board, guard, null, enemy);
    if (state.player.hp < 2) return null;
    for (const strike of strikes) {
        if (strike.loss > 1 || !at(strike.tile).stationary) continue;
        strike.afterLoss = afterStrike(system, strike);
        if (strike.afterLoss <= 1) return { ...strike, trade: true };
    }
    return null;
}

// 同一配法既能原地免伤，也能在地印上安全收剑时，给出借印备选。
function nextSeal(system, { at, moves }, guard, dice) {
    const { state } = system;
    if (!state.sigils?.length || system.plannedLanding || guard.loss || guard.tile.cost) return null;
    const preview = { ...state, turn: trialTurn(guard) };
    // 明镜印按槽内骰面结算，不能用点击试配前的手工槽位。
    preview.energyDice = dice.map(({ value }, i) => ({ value, assignedTo: guard.order[i] }));
    if (sigilEffect(preview, state.player)?.next) return null;
    for (const { x, y, cost } of moves) {
        if (cost > guard.budget || !state.sigils.some(s => s.x === x && s.y === y)) continue;
        const tile = { x, y, cost };
        const effect = sigilEffect(preview, tile, cost);
        if (!effect?.next || (effect.next.range && state.player.baseRange >= state.maxUsefulRange)) continue;
        const incoming = at(tile).totalAttack;
        if (incoming < state.player.baseDefense + guard.guard) return { ...guard, tile, incoming, seal: effect.text };
    }
    return null;
}

// 末妖下轮斩不死，免伤只需满足护体或走到掩体中的一项。
// 仅找比当前门槛更低的走法，点数相同就保留原格。
function escapeDie(system, at, origin, limit, movedEnemy) {
    const { grid, walls, player } = system.state;
    // 妖物未动时直接复用本轮各格的合击缓存。
    const next = movedEnemy ? new system.constructor({ grid, walls, player, monsters: [movedEnemy], turn: {} }) : system;
    const preview = movedEnemy ? tile => next.calculateThreatPreview(1, tile) : at;
    if (!preview(origin).totalAttack) return 1;
    const tiles = next.findReachableTiles(player.baseSpeed + limit - 1, origin);
    for (const tile of tiles.sort((a, b) => a.cost - b.cost)) {
        if (!preview(tile).totalAttack) return Math.max(1, tile.cost - player.baseSpeed);
    }
    return limit;
}

// 主卷残血僵持时，不换配、不抢攻。先算敌人跟着落点移动到哪，再看下轮的退路。
function saferWait(system, { moves, at }, plan, { dice, inRange, preview }) {
    const { state } = system;
    const { player } = state;
    if (player.hp !== 1 || state.caseId || state.fixedBattle || state.swordMasterArmed
        || system.plannedLanding || dice.length !== 3 || plan.monster || plan.tile.cost || plan.loss
        || !inRange || !preview.stationary || !preview.totalAttack) return null;
    const living = state.monsters.filter(m => m.hp > 0);
    const [enemy] = living;
    if (living.length !== 1 || enemy.range <= player.baseRange
        || enemy.hp * enemy.defense <= player.baseAttack + 6) return null;

    const guardDie = enemy.attack + 1 - player.baseDefense;
    if (guardDie <= 1) return null;
    const before = escapeDie(system, at, player, guardDie);
    let after = before;
    let tile = null;
    // 原地已能挡住唯一的敌人，同配改走别格也不会受伤。
    const reachable = moves.filter(p => p.cost <= plan.budget).sort((a, b) => a.cost - b.cost);
    for (const { x, y, cost } of reachable) {
        if (after === 1) break;
        const response = at({ x, y });
        let moved = null;
        if (!response.stationary) {
            const { toX, toY } = response.attackers[0] || system._computeSimulatedMonsterPositions(x, y)[0];
            moved = { ...enemy, x: toX, y: toY };
        }
        const need = escapeDie(system, at, { x, y }, after, moved);
        if (need < after) {
            tile = { x, y, cost };
            after = need;
        }
    }
    return tile && { tile, before, after };
}

// 本轮射程加成在收剑后消失。只保留本次落点能激活的印，再按妖物走完的位置计算。
function afterApproach(system, tile, stationary, plan) {
    const { state } = system;
    const { grid, walls, player, turn } = state;
    const seal = state.sigils?.length && sigilEffect(state, tile, tile.cost, trialTurn(plan));
    const range = player.baseRange + (seal?.next?.range || 0);
    if (stationary && turn.range === range) return system;
    const monsters = stationary ? system.state.monsters : system._computeSimulatedMonsterPositions(tile.x, tile.y)
        .map(({ monster, toX, toY }) => ({ ...monster, x: toX, y: toY }));
    return new system.constructor({ grid, walls, monsters, player, turn: { range } });
}

// 只剩一点道行时，优先选择下轮小骰也能脱身的位置。相同门槛下再比较出剑距离。
function escapeCost(next, tile) {
    const preview = pos => next.calculateThreatPreview(1, pos);
    const here = preview(tile);
    const guardDie = here.totalAttack + 1 - next.state.player.baseDefense;
    return guardDie <= 1 ? 1 : escapeDie(next, pos => pos === tile ? here : preview(pos), tile, guardDie);
}

// 不比现在更近的绕行，必须引动妖物。换侧后还要能安全直走一步，缩短出剑距离。
function opensFlank(next, tile, distance) {
    return next.findReachableTiles(2, tile).some(step => {
        const response = next.calculateThreatPreview(1, step);
        return !response.totalAttack && response.stationary && nearestShot(next, step, distance - 1);
    });
}

// 通常等过一轮才找掩体。连等两轮允许借护体引敌，下轮最小骰也要能脱身。
// 异闻道行过半、连等四轮，再试从墙的另一头绕行。不猜下一手能否破防。
function seekCover(system, plans, { moves, at }, lastEnemy) {
    const { state } = system;
    const { player, caseId, turn } = state;
    if (caseId && player.hp <= 3) return null;
    // 已交过手的末妖和玩家同射程，格距够却隔墙。能安全引动它、下轮小骰能走到出剑格才提前换侧。
    const early = !turn.waitRounds;
    if (early && (!caseId || !lastEnemy || !(lastEnemy.hp < lastEnemy.maxHp) || lastEnemy.range !== turn.range
        || Math.max(Math.abs(lastEnemy.x - player.x), Math.abs(lastEnemy.y - player.y)) > turn.range)) return null;
    const roundTrip = Math.floor((player.baseSpeed + 6) / 2);
    const limit = early ? Math.min(roundTrip, player.baseSpeed + 1) : roundTrip;
    const canProbe = turn.waitRounds >= 2;
    const flank = caseId && turn.waitRounds >= 4;
    let best = nearestShot(system, player, flank ? player.baseSpeed + 6 : limit)?.cost ?? Infinity;
    if (best <= 2) return null;
    let candidate = null;
    for (const { x, y, cost } of moves) {
        const tile = { x, y, cost };
        const { totalAttack, stationary } = at(tile);
        const probing = canProbe && !stationary;
        if ((early && stationary) || (totalAttack && !probing)) continue;
        const fit = plans.find(p => p.budget >= cost && totalAttack < player.baseDefense + p.guard + ward(state, p, tile));
        if (!fit) continue;
        const next = afterApproach(system, tile, stationary, fit);
        const around = flank && !stationary && !totalAttack && !candidate && best < Infinity;
        const cap = around ? best : Math.min(best - 1, limit);
        const after = next.getMonstersInRange(tile).length ? 0 : nearestShot(next, tile, cap)?.cost;
        if (after == null) continue;
        const exposed = !stationary && next.calculateThreatPreview(1, tile).totalAttack > 0;
        if (exposed && (!probing || after > limit || escapeCost(next, tile) > 1)) continue;
        if (after === best && (exposed || !opensFlank(next, tile, after))) continue;
        best = after;
        const pursuit = { after, moving: !stationary, escape: 1, cover: !exposed && after <= limit };
        candidate = { ...fit, tile, advance: true, incoming: totalAttack, loss: 0, pursuit };
        if (!best || (best <= 2 && !canProbe)) break;
    }
    return candidate;
}

// 只要某个可达格有看得见、却还够不到的妖物，就给符箓预演保留原守势。
// 石壁挡住的妖物加射程也打不到。复用试配已求出的格子，不另算路径。
function rangeMayHelp(system, moves) {
    const { monsters, player, turn } = system.state;
    const extendsReach = p => monsters.some(m => m.hp > 0
        && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) > turn.range
        && system.hasLineOfSight(p.x, p.y, m.x, m.y));
    return extendsReach(player) || moves.some(extendsReach);
}

function lure(system, plans, board, guard) {
    const { moves, at, strikes } = board;
    const { state } = system;
    const { player } = state;
    if (system.plannedLanding || state.fixedBattle || state.swordMasterArmed
        || guard.tile.cost || guard.loss || state.turn.range !== player.baseRange + (state.turnBonus?.range || 0)) return null;
    if (!state.caseId && system.canAssignTo('range')
        && (state.energyDice.some(d => d.assignedTo === 'range') || rangeMayHelp(system, moves))) return null;
    // 面对需要多剑的近敌，若破防和免伤合计超过两颗六面骰的均值，保留现有掩体。
    const heavy = state.monsters.some(m => m.hp > 1 && m.range <= player.baseRange
        && m.attack + 1 - player.baseDefense + m.defense - player.baseAttack > 7);
    if (heavy && !guard.incoming) {
        const [enemy, other] = state.monsters.filter(m => m.hp > 0);
        // 即使能在原地等下一手借印，也要检查墙后有没有不引敌的安全绕路。
        if (!other && !strikes.length) {
            const detour = aroundWall(system, board, guard, null, enemy);
            if (detour || !state.caseId) return detour;
        }
        return seekCover(system, plans, board, other ? null : enemy);
    }
    const before = nearestShot(system, player)?.cost;
    if (!before) return null;
    let best = null;
    for (const { x, y, cost } of moves) {
        const tile = { x, y, cost };
        const { totalAttack, stationary } = at(tile);
        if (best && totalAttack > best.incoming) continue;
        const fit = plans.find(p => p.budget >= cost && totalAttack < player.baseDefense + p.guard + ward(state, p, tile));
        if (!fit) continue;
        const next = afterApproach(system, tile, stationary, fit);
        // 落点这轮没有挨打，不能保证追来的妖物下轮仍打不到。
        const fragile = player.hp === 1 && (totalAttack || !stationary) && !guard.incoming;
        const limit = best && best.incoming === totalAttack && !fragile ? best.after : before;
        const after = next.getMonstersInRange(tile).length ? 0 : nearestShot(next, tile, limit - 1)?.cost;
        if (after == null || after >= limit) continue;
        const escape = fragile ? escapeCost(next, tile) : 1;
        if (best && totalAttack === best.incoming && (escape > best.escape || (escape === best.escape && after >= best.after))) continue;
        best = { ...fit, tile, advance: true, after, escape, incoming: totalAttack, loss: 0 };
        if (next === system && after && !totalAttack) best.detour = { before, after };
        else best.pursuit = { after, moving: !stationary, escape };
        if (!after && !totalAttack && escape === 1) break;
    }
    if (best) return best;
    // 多妖夹击时仅在有余力且没有免伤进路时建议换血，保留原地守势可切换。
    if (player.hp < 3 || guard.incoming) return null;
    for (const strike of strikes) {
        if (strike.loss > 1) continue;
        strike.afterLoss = afterStrike(system, strike);
        if (strike.afterLoss === 1) return { ...strike, trade: true };
    }
    return null;
}

// 两轮没有移步、出剑或引动妖物。只在能连斩或护体六点也挡不住单妖时提议换血。
function breakGuard(system, { strikes, at }, guard) {
    const { state, plannedLanding } = system;
    const { player, turn } = state;
    if ((turn.waitRounds || 0) < 2 || plannedLanding || guard.tile.cost || guard.loss || player.hp < 3
        || state.fixedBattle || state.swordMasterArmed || system.canAssignTo('range')) return null;
    for (const strike of strikes) {
        if (strike.loss !== 1) continue;
        const solo = strike.monster.attack >= player.baseDefense + 6 && strike.incoming === strike.monster.attack
            && at(strike.tile).attackers[0]?.id === strike.monster.id;
        if (strike.hits < 2 && !solo) continue;
        if (afterStrike(system, strike) === 1) return { ...strike, afterLoss: 1, trade: true };
    }
    return null;
}

// 被围攻时，同骰、同目标、同合击才改站位。门槛是下轮走出包围所需的轻功骰，
// 只找明显更低的门槛。上限 6 同时表示需要六点或根本走不出去。
function betterShelter(system, { at, moves }, first) {
    const { state, plannedLanding } = system;
    const { player } = state;
    if (state.caseId || state.fixedBattle || plannedLanding || state.swordMasterArmed
        || first.tile.cost || !first.incoming || first.loss >= player.hp || first.tier === 2 || first.trade) return null;
    // 已有攻势时不会再推荐符箓。手选的射程骰仍按原方案处理。
    if (system.canAssignTo('range') && (!first.monster || state.energyDice.some(d => d.assignedTo === 'range'))) return null;
    const live = state.monsters.filter(m => m.hp > 0);
    if (live.length < 3 || live.some(m => m.range > player.baseRange || m.defense <= player.baseAttack)) return null;
    function retreat(tile, limit) {
        const next = afterApproach(system, tile, at(tile).stationary, first);
        return escapeDie(next, p => next.calculateThreatPreview(1, p), tile, limit);
    }
    const before = retreat(first.tile, 6);
    if (before < 3) return null;
    let best = null;
    let after = before;
    for (const { x, y, cost } of moves) {
        if (cost > first.budget) continue;
        const tile = { x, y, cost };
        if (at(tile).totalAttack !== first.incoming) continue;
        if (first.monster && !system.getMonstersInRange(tile).includes(first.monster)) continue;
        const need = retreat(tile, after);
        if (need >= after) continue;
        best = tile;
        after = need;
        if (after === 1) break;
    }
    return before - after >= 2 ? { ...first, tile: best, escapeDie: after } : null;
}

function selectPair(system, plans, board, defaults) {
    const { strikes } = board;
    const { recommended, inRange, preview } = defaults;
    // 最低预伤优先。同损保留手选金框，再找出剑后也不会增加损失的攻势。
    plans.sort((a, b) => a.loss - b.loss || Number(b.manual) - Number(a.manual)
        || Number(b.order === recommended) - Number(a.order === recommended) || b.guard - a.guard);
    const guard = plans[0];
    let first = safeStrike(system, strikes, guard) || retreatAfterKill(system, strikes, guard)
        || strikeThenMove(system, plans, strikes, guard)
        || finishStrike(system, strikes) || approachAndRetreat(system, board, guard) || guard;
    if (first.retreat || (first.loss > guard.loss && first.afterLoss === 0)) return [first, guard];
    if (first === guard) {
        const seal = !strikes.length && nextSeal(system, board, guard, defaults.dice);
        if (preview.stationary && !inRange) {
            const progress = (!seal && breakStandoff(system, plans, board, guard))
                || lure(system, plans, board, guard);
            // 同一个金框不推荐两次。引得动妖物或至少能省一步直走时先借印，否则先守。
            if (progress && seal && progress.tile.x === seal.tile.x && progress.tile.y === seal.tile.y) {
                const { pursuit, detour } = progress;
                const meaningful = pursuit?.moving || (detour && detour.before - detour.after >= 2);
                return meaningful ? [progress, guard] : [guard, seal];
            }
            if (progress) return [progress, seal || guard];
        }
        if (seal) return [first, seal];
        const trade = preview.stationary && breakGuard(system, board, guard);
        if (trade) return [trade, guard];
    }
    if ((first.afterLoss ?? first.loss) >= system.state.player.hp) {
        const rescue = rescueStrike(system, strikes);
        if (rescue) return [first, rescue];
    }
    const other = plans.find(p => p.order !== first.order && p.loss === first.loss
        && (!guard.manual || p.manual));
    // 守位和进攻共用一套骰时，用等价的另一套守势保留手选金框。
    if (first === guard && guard.order === strikes[0]?.order && other) first = other;
    const attackPlan = strikes.find(s => s.order !== first.order);
    // 同样安全的攻势在前时，保留守势对照。若另有更冒险的斩杀，则让玩家主动决定。
    if (first.monster && other && !(attackPlan?.tier > first.tier)) return [first, other];
    if (attackPlan) {
        if (attackPlan.afterLoss == null) attackPlan.afterLoss = afterStrike(system, attackPlan);
        // 多妖时，先斩一只也会改变其余妖怪的进路。优先推荐攻后更安全的解，
        // 同损可从纯守位改成进攻。手选金框和出剑前已致命的险招仍由玩家决定。
        const loss = first.afterLoss ?? first.loss;
        if (!system.plannedLanding && attackPlan.loss < system.state.player.hp
            && attackPlan.hits >= (first.hits || 0)
            && (attackPlan.afterLoss < loss || (!first.monster && attackPlan.afterLoss === loss))) {
            return [attackPlan, guard];
        }
        return [first, attackPlan];
    }
    const fallback = inRange ? [attackFirst, guardFirst, moveFirst] : [moveFirst, guardFirst, attackFirst];
    const order = fallback.find(o => o !== first.order && plans.some(p => p.order === o));
    // 没有走攻机会时，换配也保留其可达的最低预伤格，避免把原地挨打当成备选。
    const second = order ? plans.find(p => p.order === order) : plans.find(p => p.order !== first.order);
    return [first, second || { order: null }];
}

export function diceAdvice(system) {
    const { state } = system;
    const defaults = defaultAllocation(system);
    const { dice, recommended, preview } = defaults;
    const result = {
        dice, recommended, alternate: null, gain: null, showingAlternate: false,
        primaryLanding: null, alternateLanding: null, primaryIntent: null, alternateIntent: null
    };
    if (state.practice || state.riddle || !dice.length || !state.monsters.some(m => m.hp > 0)) return result;
    const plans = allocations(state, dice, recommended);
    const board = compareLandings(system, plans, preview);
    const [proposed, second] = selectPair(system, plans, board, defaults);
    const first = betterShelter(system, board, proposed) || proposed;
    if (first.escapeDie) result.escapeDie = first.escapeDie;
    result.recommended = first.order;
    result.primaryIntent = first.monster ? 'strike' : first.advance ? 'approach' : 'guard';
    result.primaryLanding = first.tile.cost ? first.tile : null;
    result.primaryStrike = first.monster ? first : null;
    result.primaryLoss = first.loss;
    if (first.detour) result.detour = first.detour;
    if (first.pursuit) result.pursuit = first.pursuit;
    const safer = saferWait(system, board, first, defaults);
    if (safer) {
        result.primaryLanding = safer.tile;
        result.saferLanding = { before: safer.before, after: safer.after };
    }
    result.alternate = second.order;
    if (second.order) {
        result.gain = second.order.find(slot => bonus(second.order, dice, slot) > bonus(first.order, dice, slot)) ?? null;
        result.alternateLoss = second.loss;
        if (second.monster) result.strike = withHalfRetreat(system, board, first, second);
        if (second.tile) {
            result.alternateIntent = second.monster ? 'strike' : second.seal ? 'seal' : 'guard';
            if (result.primaryIntent === 'guard' && result.alternateIntent === 'guard' && first.loss === second.loss) {
                result.guardShift = {
                    footwork: second.budget - first.budget,
                    subjugation: second.power - first.power,
                    goldenBell: second.guard - first.guard
                };
            }
            if (second.seal) result.seal = second.seal;
            result.alternateLanding = second.tile.cost ? second.tile : null;
        }
    }
    return result;
}
