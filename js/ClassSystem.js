export const ClassData = {
    swordMaster: {
        name: '御剑师',
        desc: '每层地牢一次，你可以将上一回合未使用的一颗能量骰子保留在原位（不移除）',
        id: 'swordMaster',
        stats: { speed: 1, attack: 1, defense: 1, range: 2 },
        skills: [
            {
                name: '御剑术',
                type: 'passive',
                description: '每层地牢一次，你可以将上一回合未使用的一颗能量骰子保留在原位（不移除）'
            }
        ]
    },
    xingtianWarrior: {
        name: '刑天武者',
        desc: '当生命值为1时，每回合一次可重掷所有骰子',
        id: 'xingtianWarrior',
        stats: { speed: 1, attack: 1, defense: 1, range: 2 },
        skills: [
            {
                name: '干戚之舞',
                type: 'active',
                description: '当生命值为1时，每回合一次可重掷所有骰子',
                cooldown: 'per_turn'
            }
        ]
    },
    maoshanDaoist: {
        name: '茅山道士',
        desc: '每层地牢一次，可将一颗骰子分配给“射程”（而非通常的“速度”）',
        id: 'maoshanDaoist',
        stats: { speed: 1, attack: 1, defense: 1, range: 2 },
        skills: [
            {
                name: '符箓',
                type: 'active',
                description: '每层地牢一次，可将一颗骰子分配给“射程”（而非通常的“速度”）',
                cooldown: 'per_level'
            }
        ]
    },
    geomancer: {
        name: '堪舆家',
        desc: '每层地牢一次，可重掷所有骰子',
        id: 'geomancer',
        stats: { speed: 1, attack: 1, defense: 1, range: 2 },
        skills: [
            {
                name: '风水术',
                type: 'active',
                description: '每层地牢一次，可重掷所有骰子',
                cooldown: 'per_level'
            }
        ]
    }
};

export class ClassSystem {
    constructor(gameState, eventBus = null) {
        this.state = gameState;
        this.eventBus = eventBus;
    }

    /**
     * Hook: Called right after dice are rolled.
     * Handles XingtianWarrior's reroll logic when HP is 1.
     */
    onRollDice(dice) {
        if (this.state.player.class === 'xingtianWarrior' && this.state.player.hp === 1 && !this.state.turn.rerollUsed) {
            console.log("【刑天武者】绝境反击！重投所有骰子");
            if (this.eventBus) {
                this.eventBus.emit('TOAST_SHOW', { message: "【刑天武者】绝境反击！", type: 'special' });
            }
            this.state.turn.rerollUsed = true;
            return dice.map(d => ({ ...d, value: Math.floor(Math.random() * 6) + 1 }));
        }
        return dice;
    }

    /**
     * Hook: Checks if a die can be assigned to a specific slot.
     * Handles MaoshanDaoist's ability to assign to Range.
     */
    canAssignTo(slotKey) {
        const standardSlots = ['footwork', 'subjugation', 'goldenBell'];
        if (standardSlots.includes(slotKey)) return true;

        // MaoshanDaoist specific: Can assign to Range if skill not used this level
        if (slotKey === 'range' && this.state.player.class === 'maoshanDaoist') {
            return !this.state.levelSkillUsed;
        }

        return false;
    }

    /**
     * Hook: Called when the adventurer phase ends (player hits End Turn).
     * Handles SwordMaster's die saving logic.
     */
    onTurnEnd() {
        if (this.state.player.class === 'swordMaster' && !this.state.levelSkillUsed) {
            // Find the maximum potential die from remaining points
            const maxRem = Math.max(
                this.state.turn.footworkRemaining,
                this.state.turn.subjugationRemaining,
                this.state.turn.goldenBellTotal
            );

            if (maxRem > 0) {
                const val = Math.min(6, maxRem);
                this.state.savedDie = { id: 'saved', value: val, assignedTo: null };
                this.state.levelSkillUsed = true;
                console.log("【御剑师】保留骰子:", val);
                if (this.eventBus) {
                    this.eventBus.emit('TOAST_SHOW', { message: `保留了点数为 ${val} 的骰子`, type: 'info' });
                }
            }
        }
    }

    /**
     * Hook: Called when using the active skill button.
     * Handles Geomancer's per-level skill.
     */
    useActiveSkill(rollCallback, recomputeCallback) {
        const pClass = this.state.player.class;

        if (this.state.levelSkillUsed && pClass !== 'swordMaster') {
            if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "技能本层已使用！", type: 'error' });
            return false;
        }

        if (pClass === 'geomancer') {
            if (this.state.phase !== 'energy') {
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "仅在投掷阶段可用！", type: 'warning' });
                return false;
            }

            if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "【堪舆家】风水术逆转！", type: 'special' });
            this.addFlashEffect('#d4af37');

            rollCallback(); // Trigger re-roll
            this.state.levelSkillUsed = true;
            this.state.turn.skillUsed = true;
            return true;
        }

        return false;
    }

    addFlashEffect(color) {
        if (this.eventBus) {
            this.eventBus.emit('FX_ADD', {
                type: 'flash',
                x: 375,
                y: 667,
                color: color,
                radius: 300,
                duration: 500
            });
        }
    }
}
