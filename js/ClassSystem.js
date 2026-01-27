export const ClassData = {
    paladin: {
        name: '苦行僧',
        desc: '若有未用骰子，保留一颗至下回合',
        id: 'paladin',
        stats: { speed: 2, attack: 2, defense: 2, range: 1 }
    },
    barbarian: {
        name: '赤鬼',
        desc: '濒死(1HP)时，全部骰子重投一次',
        id: 'barbarian',
        stats: { speed: 2, attack: 3, defense: 1, range: 1 }
    },
    ranger: {
        name: '巫女',
        desc: '可将骰子分配给射程',
        id: 'ranger',
        stats: { speed: 2, attack: 2, defense: 1, range: 2 }
    },
    wizard: {
        name: '阴阳师',
        desc: '每层一次：重投所有骰子',
        id: 'wizard',
        stats: { speed: 2, attack: 2, defense: 1, range: 1 }
    },
    rogue: {
        name: '影忍',
        desc: '每层一次：所有骰子点数+1',
        id: 'rogue',
        stats: { speed: 3, attack: 2, defense: 1, range: 1 }
    }
};

export class ClassSystem {
    constructor(gameState, eventBus = null) {
        this.state = gameState;
        this.eventBus = eventBus;
    }

    /**
     * Hook: Called right after dice are rolled. 
     * Handles Barbarian's reroll logic.
     */
    onRollDice(dice) {
        if (this.state.player.class === 'barbarian' && this.state.player.hp === 1) {
            console.log("【赤鬼】绝境爆发！重投所有骰子");
            if (this.eventBus) {
                this.eventBus.emit('TOAST_SHOW', { message: "【赤鬼】绝境爆发！", type: 'special' });
            }
            return dice.map(d => ({ ...d, value: Math.floor(Math.random() * 6) + 1 }));
        }
        return dice;
    }

    /**
     * Hook: Checks if a die can be assigned to a specific slot.
     * Handles Ranger's ability to assign to the Range slot.
     */
    canAssignTo(slotKey) {
        const standardSlots = ['footwork', 'subjugation', 'goldenBell'];
        if (standardSlots.includes(slotKey)) return true;

        // Ranger specific: Can assign to Range
        if (slotKey === 'range' && this.state.player.class === 'ranger') {
            return true;
        }

        return false;
    }

    /**
     * Hook: Called when the adventurer phase ends (player hits End Turn).
     * Handles Paladin's die saving logic.
     */
    onTurnEnd() {
        if (this.state.player.class === 'paladin') {
            // Logic: retains the maximum potential die from remaining points
            const maxRem = Math.max(
                this.state.turn.footworkRemaining,
                this.state.turn.subjugationRemaining,
                this.state.turn.goldenBellTotal // Def is not "spent", stay as is
            );

            if (maxRem > 0) {
                const val = Math.min(6, maxRem);
                this.state.savedDie = { id: 'saved', value: val, assignedTo: null };
                console.log("【苦行僧】保留骰子:", val);
                if (this.eventBus) {
                    this.eventBus.emit('TOAST_SHOW', { message: `保留了点数为 ${val} 的骰子`, type: 'info' });
                }
            }
        }
    }

    /**
     * Hook: Called when using the active skill button.
     * Handles Wizard and Rogue's per-level skills.
     */
    useActiveSkill(rollCallback, recomputeCallback) {
        const pClass = this.state.player.class;

        if (this.state.levelSkillUsed) {
            if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "技能本层已使用！", type: 'error' });
            return false;
        }

        if (pClass === 'wizard') {
            if (this.state.phase !== 'energy') {
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "仅在投掷阶段可用！", type: 'warning' });
                return false;
            }

            if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "【阴阳师】逆转乾坤！", type: 'special' });
            this.addFlashEffect('#d4af37');

            rollCallback(); // Trigger re-roll
            this.state.levelSkillUsed = true;
            this.state.turn.skillUsed = true;
            return true;
        }

        else if (pClass === 'rogue') {
            if (this.state.phase !== 'energy') {
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "仅在投掷阶段可用！", type: 'warning' });
                return false;
            }

            if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "【影忍】暗影强化！", type: 'special' });
            this.addFlashEffect('#8e44ad');

            this.state.energyDice.forEach(d => {
                if (d.value < 6) d.value++;
            });

            recomputeCallback(); // Update points immediately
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

