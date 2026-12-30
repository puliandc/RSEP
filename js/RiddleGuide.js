import { TurnSystem } from './TurnSystem.js';
import { isFadingAt } from './Interaction.js';

const slots = ['footwork', 'subjugation', 'goldenBell'];
const sameTile = (a, b) => a.x === b.x && a.y === b.y;

// 只在开启引导时逐步展开本题。击杀会让出一格，下一段路须按击杀后的棋盘寻路。
function prepareTurn(rules, turn, stats) {
    const dice = turn.dice.slice();
    const monsters = turn.monsters.slice();
    rules.state.monsters = monsters;
    let player = turn.player;
    let walk = 0;
    let attack = 0;
    const frames = [];
    for (const step of [...turn.steps, null]) {
        const frame = { player, monsters: monsters.filter(m => m.hp > 0), walk, attack };
        frames.push(frame);
        if (!step) {
            frame.action = { kind: 'end', dice };
        } else if (step.attack) {
            const i = monsters.findIndex(m => m.id === step.attack && m.hp > 0);
            if (i < 0) return null;
            const enemy = monsters[i];
            frame.action = { kind: 'attack', dice, x: enemy.x, y: enemy.y, monsterId: enemy.id };
            attack += enemy.defense;
            monsters[i] = { ...enemy, hp: enemy.hp - 1 };
        } else {
            const tiles = rules.findReachableTiles(stats.speed + dice[0] - walk, player);
            const tile = tiles.find(t => sameTile(t, step));
            if (!tile) return null;
            frame.action = { kind: 'move', dice, x: tile.x, y: tile.y };
            walk += tile.cost;
            player = step;
        }
    }
    // 只要求够走完后面的全部步骤。绕过路但回到相同局面时仍能接上。
    for (const frame of frames) {
        frame.walk = walk - frame.walk;
        frame.attack = attack - frame.attack;
    }
    return { dice, frames };
}

export function createRiddleGuide(riddle, solution, branch) {
    if (!riddle || !solution?.length || solution.length !== riddle.rolls.length) return null;
    const rules = new TurnSystem({ grid: riddle.gridSize, walls: riddle.walls });
    const turns = [];
    // 扣除余下回合确定要受的伤后，普通局只求存活，故人篇还须完成本折的余血目标。
    let requiredHp = riddle.keepHp || 1;
    for (let i = solution.length - 1; i >= 0; i--) {
        const turn = prepareTurn(rules, solution[i], riddle.stats);
        if (!turn) return null;
        requiredHp += Math.floor(solution[i].power / (riddle.stats.defense + turn.dice[2]));
        turn.requiredHp = requiredHp;
        turns[i] = turn;
    }
    return { id: riddle.id, branch, turns };
}

export function matchesFrame(frame, state) {
    if (!sameTile(frame.player, state.player)) return false;
    let alive = 0;
    for (const enemy of state.monsters) {
        if (enemy.hp <= 0) continue;
        alive++;
        const expected = frame.monsters.find(m => m.id === enemy.id);
        if (!expected || enemy.hp !== expected.hp || !sameTile(enemy, expected)) return false;
    }
    return alive === frame.monsters.length;
}

export function guideStep(state) {
    const guide = state.ui?.riddleGuide;
    if (!guide || state.riddle?.id !== guide.id) return null;
    const turn = guide.turns[state.stats.turnsTaken - 1];
    if (!turn) return null;
    const { dice, frames } = turn;
    const { phase, player } = state;
    if (phase === 'rolling' || phase === 'monster_move') return { kind: 'wait', dice };
    if (phase !== 'energy' && phase !== 'adventurer') return null;
    if (player.isMoving) return { kind: 'wait', dice };
    if (player.hp < turn.requiredHp) return { kind: 'off', dice, reason: 'hp' };
    const assigned = slots.every((slot, i) => state.energyDice.some(d => d.assignedTo === slot && d.value === dice[i]));
    if (phase === 'energy') {
        if (!matchesFrame(frames[0], state)) return { kind: 'off', dice, reason: 'board' };
        return { kind: assigned ? 'draw' : 'dice', dice };
    }
    if (!assigned) return { kind: 'off', dice, reason: 'dice' };
    const frame = frames.find(f => matchesFrame(f, state));
    if (!frame) return { kind: 'off', dice, reason: 'board' };
    if (state.turn.footworkRemaining < frame.walk || state.turn.subjugationRemaining < frame.attack) {
        return { kind: 'off', dice, reason: 'points' };
    }
    const { action } = frame;
    if (action.kind === 'move' && isFadingAt(state, action.x, action.y)) return { kind: 'wait', dice };
    return action;
}
