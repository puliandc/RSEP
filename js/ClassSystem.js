export const ClassData = {
    paladin: { name: '苦行僧', desc: '若有未用骰子，保留一颗至下回合', id: 'paladin' },
    barbarian: { name: '赤鬼', desc: '濒死(1HP)时，全部骰子重投一次', id: 'barbarian' },
    ranger: { name: '巫女', desc: '可将骰子分配给射程', id: 'ranger' },
    wizard: { name: '阴阳师', desc: '每层一次：重投所有骰子', id: 'wizard' },
    rogue: { name: '影忍', desc: '每层一次：所有骰子点数+1', id: 'rogue' }
};

export class ClassSystem {
    constructor(gameState) {
        this.state = gameState;
    }

    onTurnStart() {
        // Paladin Logic check
        if (this.state.player.class === 'paladin') {
            // Logic to retain die handled in TurnSystem or here?
            // If TurnSystem clears dice, we must intervene before that or carry over.
        }
    }

    onRollDice(dice) {
        // Barbarian Logic
        if (this.state.player.class === 'barbarian') {
            if (this.state.player.hp === 1) {
                console.log("Barbarian Rage! Rerrolling...");
                return dice.map(d => ({ ...d, value: Math.floor(Math.random() * 6) + 1 }));
            }
        }
        return dice;
    }
}
