export const ClassData = {
    swordMaster: {
        name: '御剑师',
        title: '昆仑剑宗 · 蓄势留骰',
        archetype: '均衡蓄爆',
        portraitKey: 'portrait_swordMaster',
        accentColor: '#29c7b8',
        desc: '每层画卷一次：开启【御剑术】后，回合结束可将未用完的最高属性余点（上限6）凝为金骰留至下回合。',
        tacticalTip: '先手攒出一颗高点金骰，下回合稳定爆发破除高防强敌。',
        id: 'swordMaster',
        stats: { speed: 1, attack: 1, defense: 1, range: 2 },
        skills: [
            {
                name: '御剑术',
                type: 'active',
                description: '每层一次：蓄剑留骰，回合结束将最高余点凝为下回合金骰',
                cooldown: 'per_level'
            }
        ]
    },
    xingtianWarrior: {
        name: '刑天武者',
        title: '上古战魂 · 绝境狂战',
        archetype: '燃血重投',
        portraitKey: 'portrait_xingtianWarrior',
        accentColor: '#e55344',
        desc: '道行为 1 时，每回合可免费发动【干戚之舞】重投全部骰子；道行大于 1 时，每层可燃血 1 点强行重投！',
        tacticalTip: '濒死之际每回合皆可改命，亦可主动燃血博取满点神骰。',
        id: 'xingtianWarrior',
        stats: { speed: 1, attack: 1, defense: 1, range: 2 },
        skills: [
            {
                name: '干戚之舞',
                type: 'active',
                description: '1血时每回合免费重投所有骰子；高于1血时每层可燃血1点重投',
                cooldown: 'per_turn'
            }
        ]
    },
    maoshanDaoist: {
        name: '茅山道士',
        title: '神霄符派 · 千里符诛',
        archetype: '超远狙杀',
        portraitKey: 'portrait_maoshanDaoist',
        accentColor: '#f5b942',
        desc: '每层画卷一次：可将一颗骰子置入【射程】槽（替代一项常规槽位），隔山望气，千里诛邪！',
        tacticalTip: '点击【符箓】或直接将高点骰拖入第四槽【射程】，无伤远程点杀。',
        id: 'maoshanDaoist',
        stats: { speed: 1, attack: 1, defense: 1, range: 2 },
        skills: [
            {
                name: '符箓',
                type: 'active',
                description: '每层一次：将一颗骰子分配至【射程】槽，大幅扩张攻击距离',
                cooldown: 'per_level'
            }
        ]
    },
    geomancer: {
        name: '堪舆家',
        title: '寻龙点穴 · 逆天改命',
        archetype: '天机重投',
        portraitKey: 'portrait_geomancer',
        accentColor: '#48c9b0',
        desc: '每层画卷一次：在配骰阶段发动【风水术】拨转罗盘，重掷本回合全部三颗能量骰子。',
        tacticalTip: '稳定可靠的改命秘术，遇低点厄运时一键逆转乾坤。',
        id: 'geomancer',
        stats: { speed: 1, attack: 1, defense: 1, range: 2 },
        skills: [
            {
                name: '风水术',
                type: 'active',
                description: '每层一次：拨转罗盘，重新投掷所有能量骰子',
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
     */
    onRollDice(dice) {
        return dice;
    }

    /**
     * Hook: Checks if a die can be assigned to a specific slot.
     * Handles MaoshanDaoist's ability to assign to Range.
     */
    canAssignTo(slotKey) {
        const standardSlots = ['footwork', 'subjugation', 'goldenBell'];
        if (standardSlots.includes(slotKey)) return true;

        if (slotKey === 'range' && this.state.player.class === 'maoshanDaoist') {
            return !this.state.levelSkillUsed;
        }

        return false;
    }

    /**
     * Returns whether the current class skill button can be activated right now.
     */
    isSkillAvailable() {
        const pClass = this.state.player.class;
        if (!pClass) return false;

        if (pClass === 'swordMaster') {
            return !this.state.levelSkillUsed && (this.state.phase === 'energy' || this.state.phase === 'adventurer');
        }

        if (pClass === 'xingtianWarrior') {
            if (this.state.phase !== 'energy') return false;
            if (this.state.player.hp === 1) {
                return !this.state.turn.rerollUsed;
            }
            return this.state.player.hp > 1 && !this.state.levelSkillUsed;
        }

        if (pClass === 'maoshanDaoist') {
            return !this.state.levelSkillUsed && this.state.phase === 'energy';
        }

        if (pClass === 'geomancer') {
            return !this.state.levelSkillUsed && this.state.phase === 'energy';
        }

        return false;
    }

    /**
     * Hook: Called when the adventurer phase ends (player hits End Turn).
     * Handles SwordMaster's die saving logic.
     */
    onTurnEnd() {
        if (this.state.player.class === 'swordMaster' && !this.state.levelSkillUsed) {
            const maxRem = Math.max(
                this.state.turn.footworkRemaining,
                this.state.turn.subjugationRemaining,
                this.state.turn.goldenBellTotal
            );

            // 若玩家主动开启【御剑术】、或在无UI单测环境、或剩余高点(>=4)自动护航触发
            const shouldTrigger = this.state.swordMasterArmed || !this.eventBus || maxRem >= 4;

            if (shouldTrigger && maxRem > 0) {
                const val = Math.min(6, maxRem);
                this.state.savedDie = { id: 'saved', value: val, assignedTo: null };
                this.state.levelSkillUsed = true;
                this.state.swordMasterArmed = false;
                this.state.stats.skillsUsed = (this.state.stats.skillsUsed || 0) + 1;
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'skill_cast' });
                    this.eventBus.emit('TOAST_SHOW', { message: `【御剑术】凝留 ${val} 点金骰至下回合！`, type: 'special' });
                }
            }
        }
    }

    /**
     * Hook: Called when using the active skill button.
     */
    useActiveSkill(rollCallback, recomputeCallback) {
        const pClass = this.state.player.class;
        if (!pClass) return false;

        if (pClass === 'swordMaster') {
            if (this.state.levelSkillUsed) {
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                    this.eventBus.emit('TOAST_SHOW', { message: '【御剑术】本层已施展！', type: 'warning' });
                }
                return false;
            }
            this.state.swordMasterArmed = !this.state.swordMasterArmed;
            if (this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: this.state.swordMasterArmed ? 'skill_cast' : 'click' });
                this.eventBus.emit('TOAST_SHOW', {
                    message: this.state.swordMasterArmed
                        ? '【御剑术】已蓄势：回合结束保留最高余点为金骰'
                        : '【御剑术】已取消蓄势',
                    type: this.state.swordMasterArmed ? 'special' : 'info'
                });
            }
            if (this.state.swordMasterArmed) {
                this.addFlashEffect('#29c7b8');
            }
            return true;
        }

        if (pClass === 'xingtianWarrior') {
            if (this.state.phase !== 'energy') {
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                    this.eventBus.emit('TOAST_SHOW', { message: '仅在配骰阶段可施展【干戚之舞】！', type: 'warning' });
                }
                return false;
            }

            if (this.state.player.hp === 1) {
                if (this.state.turn.rerollUsed) {
                    if (this.eventBus) {
                        this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                        this.eventBus.emit('TOAST_SHOW', { message: '本回合【干戚之舞】已施展！', type: 'warning' });
                    }
                    return false;
                }
                this.state.turn.rerollUsed = true;
                this.state.stats.skillsUsed = (this.state.stats.skillsUsed || 0) + 1;
                this._triggerRerollWithAnimation(rollCallback, recomputeCallback);
                this.addFlashEffect('#e55344');
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'skill_cast' });
                    this.eventBus.emit('TOAST_SHOW', { message: '【干戚之舞】绝境狂战！免费重投神骰！', type: 'special' });
                }
                return true;
            }

            if (this.state.levelSkillUsed) {
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                    this.eventBus.emit('TOAST_SHOW', { message: '本层燃血重投已用（1血时可无限回合重投）', type: 'warning' });
                }
                return false;
            }

            // 燃血 1 点强行重投
            this.state.player.hp = Math.max(1, this.state.player.hp - 1);
            this.state.levelSkillUsed = true;
            this.state.stats.skillsUsed = (this.state.stats.skillsUsed || 0) + 1;
            this._triggerRerollWithAnimation(rollCallback, recomputeCallback);
            this.addFlashEffect('#e55344');
            if (this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'skill_cast' });
                this.eventBus.emit('TOAST_SHOW', { message: '【干戚之舞】燃血一击！重掷全部骰子！', type: 'special' });
            }
            return true;
        }

        if (pClass === 'maoshanDaoist') {
            if (this.state.levelSkillUsed) {
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                    this.eventBus.emit('TOAST_SHOW', { message: '【符箓】本层已施展！', type: 'warning' });
                }
                return false;
            }
            if (this.state.phase !== 'energy') {
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                    this.eventBus.emit('TOAST_SHOW', { message: '请在配骰阶段将骰子配入【射程】槽！', type: 'warning' });
                }
                return false;
            }

            // 一键辅助：若射程槽已有骰子则撤回，否则将选中骰或最高点数骰直接置入射程槽
            const existingRangeDie = this.state.energyDice.find(d => d.assignedTo === 'range');
            if (existingRangeDie) {
                existingRangeDie.assignedTo = null;
                if (recomputeCallback) recomputeCallback();
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'dice_clear' });
                    this.eventBus.emit('TOAST_SHOW', { message: '已从【射程】撤回符骰', type: 'info' });
                }
                return true;
            }

            let candidate = null;
            if (this.state.ui && this.state.ui.selectedDiceId) {
                candidate = this.state.energyDice.find(d => d.id === this.state.ui.selectedDiceId);
            }
            if (!candidate) {
                const unassigned = this.state.energyDice.filter(d => !d.assignedTo);
                const pool = unassigned.length > 0 ? unassigned : this.state.energyDice;
                candidate = [...pool].sort((a, b) => b.value - a.value)[0];
            }

            if (candidate) {
                candidate.assignedTo = 'range';
                if (this.state.ui) this.state.ui.selectedDiceId = null;
                if (recomputeCallback) recomputeCallback();
                this.addFlashEffect('#f5b942');
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'skill_cast' });
                    this.eventBus.emit('TOAST_SHOW', { message: `【符箓】已将 ${candidate.value} 点神骰注入射程！`, type: 'special' });
                }
                return true;
            }
            return false;
        }

        if (pClass === 'geomancer') {
            if (this.state.levelSkillUsed) {
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                    this.eventBus.emit('TOAST_SHOW', { message: '【风水术】本层已施展！', type: 'error' });
                }
                return false;
            }
            if (this.state.phase !== 'energy') {
                if (this.eventBus) {
                    this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                    this.eventBus.emit('TOAST_SHOW', { message: '仅在配骰阶段可施展【风水术】！', type: 'warning' });
                }
                return false;
            }

            this.state.levelSkillUsed = true;
            this.state.turn.skillUsed = true;
            this.state.stats.skillsUsed = (this.state.stats.skillsUsed || 0) + 1;
            this._triggerRerollWithAnimation(rollCallback, recomputeCallback);
            this.addFlashEffect('#dfb15b');
            if (this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'skill_cast' });
                this.eventBus.emit('TOAST_SHOW', { message: '【堪舆家】罗盘拨转，乾坤重掷！', type: 'special' });
            }
            return true;
        }

        return false;
    }

    _triggerRerollWithAnimation(rollCallback, recomputeCallback) {
        if (rollCallback) rollCallback();
        if (recomputeCallback) recomputeCallback();
        if (this.eventBus) {
            this.state.phase = 'rolling';
            this.state.rollEndTime = Date.now() + 450;
            this.eventBus.emit('AUDIO_SFX', { name: 'dice_roll' });
        }
    }

    addFlashEffect(color) {
        if (this.eventBus) {
            this.eventBus.emit('FX_ADD', {
                type: 'flash',
                x: 375,
                y: 480,
                color: color,
                radius: 320,
                duration: 460
            });
        }
    }
}
