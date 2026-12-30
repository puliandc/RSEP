// 只在揭骰时检查。宁可不报，也不要把能靠引敌、斩杀或符箓破解的局面判成无解。
export function strikeBarrier(rules) {
    const state = rules.state;
    const { player, turn, energyDice } = state;
    if (state.phase !== 'energy' || !(turn.waitRounds >= 2) || player.hp !== 1 || player.isMoving
        || state.fixedBattle || state.caseId || state.archive || state.sigils || state.turnBonus
        || state.sigilAtEnd || state.swordMasterArmed || state.savedDie
        || !['swordMaster', 'geomancer', 'xingtianWarrior'].includes(player.class)
        || energyDice.length !== 3 || energyDice.some(d => d.assignedTo || d.isSaved || !(d.value >= 1 && d.value <= 6))
        || turn.range !== player.baseRange || turn.footworkTotal !== player.baseSpeed
        || turn.goldenBellTotal !== player.baseDefense || turn.subjugationTotal !== player.baseAttack) return null;

    const [last, other] = state.monsters.filter(m => m.hp > 0);
    if (!last || other || player.baseDefense + 6 > last.attack
        || player.baseAttack + 6 >= last.hp * last.defense) return null;

    // 满骰也不能挡下一击或一轮斩杀。每次想活下来，都得从安全格走到另一个安全格。
    // 若任意安全格会引动妖物，或距任意出剑处不超过半程，就不能用这个下界。
    const max = player.baseSpeed + 6;
    const half = Math.floor(max / 2);
    const canHit = tile => rules.getMonstersInRange(tile).length > 0;
    for (const tile of [player, ...rules.findReachableTiles(Infinity)]) {
        const { totalAttack, stationary } = rules.calculateThreatPreview(1, tile);
        if (totalAttack && tile !== player) continue;
        if (totalAttack || !stationary || canHit(tile) || rules.findReachableTiles(half, tile).some(canHit)) return null;
    }
    return { max, minimum: (half + 1) * 2 };
}
