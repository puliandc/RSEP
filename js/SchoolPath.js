import { GameState } from './GameState.js';
import { ClassData } from './ClassSystem.js';
import { TurnSystem } from './TurnSystem.js';
import { matchesFrame } from './RiddleGuide.js';

const slots = ['footwork', 'subjugation', 'goldenBell', 'range'];
const routes = new WeakMap();

// 指引和离线验题共用一个无事件总线的起局。只读题面，战况与真实局完全分开。
export function schoolStudy(trial) {
    const state = new GameState();
    const { classId, hp, level } = trial;
    const { speed, attack, defense, range } = ClassData[classId].stats;
    Object.assign(state, {
        school: { ...trial, finishedAt: null }, levelIndex: level.id,
        grid: level.gridSize, walls: level.walls, exit: level.exitPosition,
        monsters: level.monsters.map(m => ({ ...m }))
    });
    Object.assign(state.player, level.playerStart, {
        class: classId, hp, baseSpeed: speed, baseAttack: attack, baseDefense: defense, baseRange: range
    });
    const rules = state.turnSystem = new TurnSystem(state);
    rules.startTurn();
    return rules;
}

function snapshot({ player, monsters, levelSkillUsed, turn }) {
    return {
        player: { x: player.x, y: player.y, hp: player.hp },
        monsters: monsters.filter(m => m.hp > 0).map(({ id, x, y, hp }) => ({ id, x, y, hp })),
        levelSkillUsed,
        speed: turn.footworkRemaining, power: turn.subjugationRemaining
    };
}

function recordSteps(rules, steps) {
    const { state } = rules;
    const frames = [];
    for (const step of steps) {
        const frame = snapshot(state);
        if (step.attack) {
            const target = state.monsters.find(m => m.id === step.attack);
            if (!target || !rules.attackMonster(step.attack)) return null;
            frame.action = { kind: 'attack', x: target.x, y: target.y, name: target.name, cost: target.defense };
        } else {
            const tile = rules.findPathTo(step.x, step.y);
            if (!tile || !rules.spendFootwork(tile.cost)) return null;
            frame.action = { kind: 'move', x: tile.x, y: tile.y, cost: tile.cost };
            Object.assign(state.player, step);
            rules.updateMonsterIntents();
        }
        frames.push(frame);
    }
    if (state.phase === 'adventurer') {
        frames.push({ ...snapshot(state), action: { kind: 'end' } });
        if (!rules.executeEndTurn()) return null;
    }
    return frames;
}

// 玩家第一次打开指引才生成，之后按当前棋盘匹配。走偏一格、提前耗掉金骰均不强行接着播。
function prepare(trial) {
    const rules = schoolStudy(trial);
    const { state } = rules;
    const plan = [];
    for (const { skill, dice, steps } of trial.solution) {
        if (state.phase !== 'rolling') return null;
        state.rollEndTime = 0;
        rules.update();
        const opening = snapshot(state);
        if (skill && !rules.useActiveSkill()) return null;
        const afterSkill = snapshot(state);
        afterSkill.hand = state.energyDice.map(d => d.value);
        for (const [i, value] of dice.entries()) {
            if (!value) continue;
            const die = state.energyDice.find(d => !d.assignedTo && d.value === value);
            if (!die || !rules.assignDieToSlot(die.id, slots[i])) return null;
        }
        if (!rules.beginAdventurerPhase()) return null;
        const frames = recordSteps(rules, steps);
        if (!frames) return null;
        plan.push({ opening, afterSkill, skill, dice: dice.map(n => n || null), frames });
    }
    return state.phase === 'school_win' ? plan : null;
}

export function schoolStep(state) {
    const { school, stats, phase, player, turn, energyDice } = state;
    if (!school?.pairId || !school.guide || school.finishedAt != null || player.isMoving
        || (phase !== 'adventurer' && phase !== 'energy')) return null;
    if (!routes.has(school)) routes.set(school, prepare(school));
    const row = routes.get(school)?.[stats.turnsTaken - 1];
    const off = { kind: 'off' };
    if (!row) return off;
    const { opening, afterSkill, dice, frames, skill } = row;
    const sword = school.classId === 'swordMaster';
    // 刑天在一道行时能额外重投。同一手牌仍能照着走，历史施术总数不影响解法。
    const same = frame => player.hp === frame.player.hp && state.levelSkillUsed === frame.levelSkillUsed
        && matchesFrame(frame, state);
    if (phase === 'energy') {
        if (skill && !sword && !turn.rerollUsed && same(opening)) return { kind: 'skill' };
        if (!same(afterSkill)) return off;
        if (sword && skill !== state.swordMasterArmed) return { kind: 'skill' };
        if (energyDice.some((d, i) => d.value !== afterSkill.hand[i])) return off;
        // 符箓在第一次实际行动时才扣次数。配齐后直接提示该轮第一步。
        const assigned = energyDice.every(d => dice[slots.indexOf(d.assignedTo)] === d.value);
        return assigned ? frames[0].action : { kind: 'dice', dice };
    }
    if (!energyDice.every(d => dice[slots.indexOf(d.assignedTo)] === d.value)) return off;
    const frame = frames.find(f => same(f) && f.speed === turn.footworkRemaining && f.power === turn.subjugationRemaining);
    if (!frame) return off;
    if (sword && skill !== state.swordMasterArmed) return { kind: 'skill' };
    return frame.action;
}
