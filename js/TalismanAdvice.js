// 不重排另两颗骰。和手动选符一样，从原槽挪走一颗，再算轻功、降伏和护体。
export function withRangeDie(system, die) {
    const { state } = system;
    const energyDice = state.energyDice.map(d => d === die ? { ...d, assignedTo: 'range' } : d);
    const trial = new system.constructor({ ...state, energyDice, ui: null, turn: {}, dice: {} });
    trial.recomputeAllocations();
    return trial;
}

// 主卷非致命一剑不改变妖物占位。只有斩杀才需要重算其余妖物的进路和合击。
function lossAfterStrike(trial, tile, target, hits) {
    if (hits < target.hp) return 0;
    const monsters = trial.state.monsters.map(m => m === target ? { ...m, hp: 0 } : m);
    const after = new trial.constructor({ ...trial.state, monsters });
    return after.calculateThreatPreview(null, tile).predictedDamage;
}

// 只在试配完成时调用。已有攻势、已用符箓或手选了不同的落点，均不打断。
export function talismanAdvice(system) {
    const { state, diceComparison: plan, plannedLanding: landing } = system;
    if (state.phase !== 'energy' || state.caseId || state.fixedBattle || state.swordMasterArmed
        || state.player.isMoving || !system.canAssignTo('range') || !plan || plan.primaryStrike || plan.strike) return null;
    const intent = plan.showingAlternate ? plan.alternateIntent : plan.primaryIntent;
    const expected = plan.showingAlternate ? plan.alternateLanding : plan.primaryLanding;
    if (intent !== 'guard' || expected?.x !== landing?.x || expected?.y !== landing?.y) return null;
    const slots = new Set(state.energyDice.map(d => d.assignedTo));
    if (state.energyDice.length !== 3 || !slots.has('footwork') || !slots.has('subjugation') || !slots.has('goldenBell')) return null;

    // 轻功只会持平或降低。复用当前最短路，保留原金框，不要求玩家出剑后再撤步。
    const points = landing ? [landing] : [{ x: state.player.x, y: state.player.y, cost: 0 }, ...system.allocationMoves];
    const candidates = [];
    for (const die of state.energyDice) {
        const trial = withRangeDie(system, die);
        const { turn } = trial.state;
        const startLoss = trial.calculateThreatPreview().predictedDamage;
        if (startLoss >= state.player.hp) continue;
        for (const { x, y, cost } of points) {
            if (cost > turn.footworkRemaining) continue;
            const tile = { x, y, cost };
            const targets = trial.getMonstersInRange(tile).filter(m => m.defense <= turn.subjugationRemaining
                && !system.getMonstersInRange(tile).includes(m));
            if (!targets.length) continue;
            // 即使少出一剑，站在建议格收剑也必须安全。
            if (cost ? trial.calculateThreatPreview(null, tile).predictedDamage : startLoss) continue;
            for (const target of targets) {
                const hits = Math.min(target.hp, Math.floor(turn.subjugationRemaining / target.defense));
                const afterLoss = lossAfterStrike(trial, tile, target, hits);
                if (afterLoss) continue;
                candidates.push({
                    id: die.id, value: die.value, slot: die.assignedTo, tile, hits,
                    monster: { id: target.id, x: target.x, y: target.y, name: target.name },
                    reach: Math.min(state.maxUsefulRange, turn.range), guard: turn.goldenBellTotal,
                    startLoss, afterLoss
                });
            }
        }
    }
    candidates.sort((a, b) => a.startLoss - b.startLoss || a.tile.cost - b.tile.cost
        || b.hits - a.hits || b.guard - a.guard);
    return candidates[0] || null;
}
