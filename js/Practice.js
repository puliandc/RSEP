import { GameConfig } from './GameConfig.js';

const text = GameConfig.TEXT.PRACTICE;
const firstSlots = ['goldenBell', 'subjugation', 'footwork'];

export function newPractice(state) {
    return {
        rolls: [[6, 4, 1], [5, 3, 1], [4, 3, 1]],
        checkpoint: state.checkpoint,
        checkpointSaved: state.checkpointSaved,
        selection: state.ui.classSelectionIndex,
        finishedAt: null
    };
}

function hint(target, action, reason) {
    return { target, action, reason };
}

// 第二回合沿原路线看遮挡变化，只在战斗操作栏提示。棋盘上的金框仍指向实际可点的位置。
function sightHint(target, action, reason) {
    return { target, action, reason, inline: true };
}

function corner(step, shortcuts) {
    return sightHint(step, shortcuts ? '点青格或按 ↑ 绕开墙角' : '点上方青格，绕开墙角', text.SIGHT.blocked);
}

function swapHint(ui, die, destination, goal) {
    const slots = { footwork: '轻功', subjugation: '降伏', goldenBell: '护体' };
    const held = (ui.draggingDiceId || ui.selectedDiceId) === die.id;
    const source = slots[die.assignedTo];
    const target = slots[destination];
    const action = held ? `移到「${target}」松手互换` : goal;
    const reason = held ? `${die.value} 点给${target}，另一颗回${source}`
        : `按住${source}的 ${die.value} 点骰，拖到${target}`;
    return hint('slot:' + (held ? destination : die.assignedTo), action, reason);
}

function teachDice(state) {
    const { energyDice, ui, turn } = state;
    const round = state.stats.turnsTaken;
    const index = energyDice.findIndex(die => !die.assignedTo);
    if (round === 1) {
        if (index === -1) return null;
        const die = energyDice[index];
        const { name, choose, place } = text.ASSIGN[index];
        const placing = ui.selectedDiceId === die.id || ui.draggingDiceId === die.id;
        // 金框从骰子移到槽位时，能放骰的槽始终是同一个。
        const practiceSlot = firstSlots[index];
        const next = placing
            ? hint('slot:' + practiceSlot, `将 ${die.value} 点放入「${name}」`, place)
            : hint('drag:' + die.id, `点选 ${die.value} 点骰`, choose);
        return { ...next, practiceSlot };
    }
    if (index !== -1) {
        if (round === 2) {
            return hint('auto', '点「试配一次」，看攻守', '合击 8，试配护体 6 只损 1 点');
        }
        const selected = energyDice.find(die => die.id === (ui.draggingDiceId || ui.selectedDiceId));
        if (selected) return hint(null, `把 ${selected.value} 点骰放入属性槽`, '算上基础 1，凑够降伏 4、护体 5');
        return hint('tray', '自己配骰，斩残血蝎子', '降伏要 4，护体要高过斩后的 4');
    }
    if (turn.subjugationTotal < 4) {
        const die = energyDice.find(d => d.value === 3);
        return swapHint(ui, die, 'subjugation', `降伏还差 ${4 - turn.subjugationTotal} 点才能破防`);
    }
    if (turn.goldenBellTotal < 5) {
        const die = energyDice.find(d => d.value >= 4);
        const gap = 5 - turn.goldenBellTotal;
        const goal = round === 2 ? `只损 1 点需护体再加 ${gap} 点` : `斩后合击 4，护体还差 ${gap} 点`;
        return swapHint(ui, die, 'goldenBell', goal);
    }
    return null;
}

// 只推导下一条提示。掷骰、寻路、出招、妖物移动和结算全部走正式回合逻辑。
export function practiceHint(state, shortcuts = false) {
    const { practice, phase, player, stats } = state;
    if (!practice) return null;
    if (practice.finishedAt != null) {
        const { totalAttack, defense } = state.threatPreview;
        return hint(null, `斩灭一只蝎子，合击从 8 降到 ${totalAttack}`, `护体 ${defense} 高于合击 ${totalAttack}，收剑就能免伤`);
    }
    const round = stats.turnsTaken;
    const y = 5 - round;
    const step = 'tile:0,' + y;
    const scorpion = state.monsters.find(monster => monster.id === 'm1');
    if (phase === 'rolling') {
        return hint(null, '三回合，斩一只蝎子', '练习使用固定骰面，不影响正式进度');
    }
    if (phase === 'energy') {
        const allocation = teachDice(state);
        if (allocation) return allocation;
        if (round === 1) return hint('choice', shortcuts ? '按 ↑ 或 →，找出免伤的青格' : '点一个青格，找出免伤的位置',
            '直接走过去，走错可以点「返回起点」');
        if (round === 2) return corner(step, shortcuts);
        return hint(step, shortcuts ? '点金框格或按 ↑ 走一步' : '点金框向上走一格，靠近蝎子', '斩后合击降到 4，护体 5 能免伤');
    }
    if (phase !== 'adventurer') {
        if (round === 2) return sightHint(null, '群妖行动中', '合击 8 ÷ 护体 6，舍去小数损 1 点');
        return hint(null, '群妖行动中', '妖物先移动，再把能命中的攻击相加');
    }
    if (state.ui.strikeOnArrival) {
        const pending = round === 2 ? sightHint : hint;
        return pending(null, '已锁定蝎子，落地出剑', '只出一剑，走完再扣降伏');
    }
    const attackReady = player.y === y && round > 1 && scorpion?.hp > 3 - round;
    if (player.isMoving && !attackReady) return hint(null, '移步中', '直走一格耗 2 点轻功，斜走耗 3 点');
    if (round === 1 && player.x === 1) {
        const { totalAttack, defense, predictedDamage } = state.threatPreview;
        return hint('return', '点「返回起点」，试试另一格',
            `合击 ${totalAttack} 高于护体 ${defense}，仍损 ${predictedDamage} 点道行`);
    }
    if (player.y !== y) {
        if (round === 2) return corner(step, shortcuts);
        return hint(step, shortcuts ? '点金框格或按 ↑ 走一步' : '向上走一格，靠近蝎子',
            round === 1 ? '点青格移动，直走耗 2，斜走耗 3' : '射程是 2 格，斜向也能出剑');
    }
    if (attackReady) {
        const target = `tile:${scorpion.x},${scorpion.y}`;
        const key = shortcuts && '点金框蝎子或按 Enter 出剑';
        if (round === 2) return sightHint(target, key || '点金框里的蝎子，出第一剑', text.SIGHT.clear);
        return hint(target, key || '再点这只蝎子，斩断合击', '它倒下就不能还手，合击会从 8 降到 4');
    }
    return round === 1 ? hint('end', '点「结束回合」，看蝎子行动', '合击 4 低于护体 7，这回合不损道行')
        : sightHint('end', '点「结束回合」，看右边的蝎子', text.SIGHT.counter);
}

export function practiceAllows(state, token) {
    if (!state.practice || state.ui.showHelpModal || state.ui.dialog) return true;
    if (state.practice.finishedAt != null) return token === 'finishPractice' || token === 'again';
    if (['mute', 'help', 'exitPractice', 'finishPractice', 'again'].includes(token)) return true;
    const next = practiceHint(state);
    if (!next || !token) return false;
    if (token === next.target) return true;
    if (token === 'return') return state.turnSystem.canReturnToOrigin;
    if (state.phase !== 'energy') return false;
    if (state.stats.turnsTaken > 1) {
        // 配错时仍可换骰。未配齐可以预演，配齐后只有达标配法才能直接移动。
        if (token === 'auto') return !next.target?.startsWith('tile:');
        return /^(drag:|slot:|recall:)/.test(token) || (state.energyDice.some(d => !d.assignedTo)
            && token === 'tile:0,' + (5 - state.stats.turnsTaken));
    }
    const index = state.energyDice.findIndex(die => !die.assignedTo);
    if (index < 0) {
        // 两个方向都能实际移动。走错后只教返回，不让玩家带伤结束。
        return state.turnSystem.allocationMoves.some(tile => token === `tile:${tile.x},${tile.y}`);
    }
    return token === 'drag:' + state.energyDice[index].id || token === 'slot:' + firstSlots[index];
}
