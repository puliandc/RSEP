export const ClassData = {
    swordMaster: {
        name: '御剑师',
        desc: '剑气纵横三万里',
        id: 'swordMaster',
        stats: { speed: 2, attack: 3, defense: 1, range: 2 },
        skills: [
            {
                name: '御剑术',
                type: 'passive',
                description: '攻击范围+1'
            }
        ]
    },
    xingtianDancer: {
        name: '刑天舞者',
        desc: '刑天舞干戚，猛志固常在',
        id: 'xingtianDancer',
        stats: { speed: 3, attack: 4, defense: 1, range: 1 },
        skills: [
            {
                name: '干戚之舞',
                type: 'active',
                description: '每层一次：所有骰子点数+1',
                cooldown: 'per_level'
            }
        ]
    },
    maoshanDaoist: {
        name: '茅山道士',
        desc: '符箓驱邪，道法自然',
        id: 'maoshanDaoist',
        stats: { speed: 2, attack: 2, defense: 2, range: 1 },
        skills: [
            {
                name: '符箓',
                type: 'passive',
                description: '防御力+1'
            }
        ]
    },
    geomancer: {
        name: '堪舆家',
        desc: '风水相地，趋吉避凶',
        id: 'geomancer',
        stats: { speed: 2, attack: 2, defense: 2, range: 1 },
        skills: [
            {
                name: '风水术',
                type: 'active',
                description: '每层一次：重投所有骰子',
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
     * No active skills for current classes in this hook.
     */
    onRollDice(dice) {
        // Future: Add classes with reroll-on-roll abilities here
        return dice;
    }

    /**
     * Hook: Checks if a die can be assigned to a specific slot.
     * Currently all classes can only assign to standard slots.
     */
    canAssignTo(slotKey) {
        const standardSlots = ['footwork', 'subjugation', 'goldenBell'];
        return standardSlots.includes(slotKey);
    }

    /**
     * Hook: Called when the adventurer phase ends (player hits End Turn).
     * No active skills for current classes in this hook.
     */
    onTurnEnd() {
        // Future: Add classes with turn-end abilities here
    }

    /**
     * Hook: Called when using the active skill button.
     * Handles XingtianDancer's and Geomancer's per-level skills.
     */
    useActiveSkill(rollCallback, recomputeCallback) {
        const pClass = this.state.player.class;

        if (this.state.levelSkillUsed) {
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

        else if (pClass === 'xingtianDancer') {
            if (this.state.phase !== 'energy') {
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "仅在投掷阶段可用！", type: 'warning' });
                return false;
            }

            if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "【刑天舞者】干戚之舞！", type: 'special' });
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

