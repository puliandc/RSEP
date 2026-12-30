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
        const [name, reason] = text.ASSIGN[index];
        const placing = ui.selectedDiceId === die.id || ui.draggingDiceId === die.id;
        // 金框从骰子移到槽位时，能放骰的槽始终是同一个。
        const practiceSlot = firstSlots[index];
        const next = placing
            ? hint('slot:' + practiceSlot, `将 ${die.value} 点放入「${name}」`, reason)
            : hint('drag:' + die.id, `点选 ${die.value} 点骰，再点「${name}」`,
                index === 0 ? '蝎子还远，这回合把大骰留给护体' : reason);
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

function compareSteps(state, shortcuts) {
    const here = state.threatPreview;
    const there = state.turnSystem.plannedLanding?.threat;
    if (!there) {
        return hint('preview', shortcuts ? '点青格或按 ↑、→，找免伤格' : '点任一青格，找出免伤的位置',
            `原地损 ${here.predictedDamage}。预演不耗轻功，随时可改`);
    }
    if (there.predictedDamage > 0) {
        return hint('preview', '两只蝎子都够得着，试试另一格',
            `合击 ${there.totalAttack} 高于护体 ${there.defense}，仍损 ${there.predictedDamage} 点道行`);
    }
    return hint('begin', '避开了一只！点「拔剑破阵」',
        `合击从 ${here.totalAttack} 降到 ${there.totalAttack}，护体 ${there.defense} 能免伤`);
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
        if (round === 1) return compareSteps(state, shortcuts);
        const reason = round === 2 ? '轻功 2 走一步，降伏 4 斩一剑' : '斩后合击降到 4，护体 5 能免伤';
        return hint('begin', '点「拔剑破阵」锁定配骰', reason);
    }
    if (phase !== 'adventurer') {
        return hint(null, '群妖行动中', '妖物先移动，再把能命中的攻击相加');
    }
    if (state.ui.strikeOnArrival) return hint(null, '已锁定蝎子，落地出剑', '只出一剑，走完再扣降伏');
    const attackReady = player.y === y && round > 1 && scorpion?.hp > 3 - round;
    if (player.isMoving && !attackReady) return hint(null, '移步中', '直走一格耗 2 点轻功，斜走耗 3 点');
    if (player.y !== y) {
        const move = round === 1 ? '再点金框格，走到预演位置' : '向上走一格，靠近蝎子';
        return hint(step, shortcuts ? '点金框格或按 ↑ 走一步' : move,
            round === 1 ? '点青格移动，直走耗 2，斜走耗 3' : '射程是 2 格，斜向也能出剑');
    }
    if (attackReady) {
        const attack = round === 2 ? '点金框里的蝎子，出第一剑' : '再点这只蝎子，斩断合击';
        return hint(`tile:${scorpion.x},${scorpion.y}`, shortcuts ? '点金框蝎子或按 Enter 出剑' : attack,
            round === 2 ? '出一剑耗 4 点降伏，削去 1 点血' : '它倒下就不能还手，合击会从 8 降到 4');
    }
    return round === 1 ? hint('end', '点「收剑结束」，看蝎子行动', '合击 4 低于护体 7，这回合不损道行')
        : hint('end', '收剑，准备下一回合', '合击 8 ÷ 护体 6，舍去小数损 1 点');
}

export function practiceAllows(state, token) {
    if (!state.practice || state.ui.showHelpModal || state.ui.dialog) return true;
    if (state.practice.finishedAt != null) return token === 'finishPractice' || token === 'again';
    if (['mute', 'help', 'exitPractice', 'finishPractice', 'again'].includes(token)) return true;
    const next = practiceHint(state);
    if (!next || !token) return false;
    if (token === next.target) return true;
    if (state.phase !== 'energy') return false;
    if (state.stats.turnsTaken > 1) {
        // 练习的试配只用来求助。已能拔剑时防止连续点按或快捷键切换到不达标的备用配法。
        if (token === 'auto') return next.target !== 'begin';
        return /^(drag:|slot:|recall:)/.test(token) || token === 'tile:0,' + (5 - state.stats.turnsTaken);
    }
    const index = state.energyDice.findIndex(die => !die.assignedTo);
    if (index < 0) {
        // 配齐后可以反复对照或取消预演。拔剑仍只在预伤为零时放行。
        return state.turnSystem.allocationMoves.some(tile => token === `tile:${tile.x},${tile.y}`);
    }
    return token === 'drag:' + state.energyDice[index].id || token === 'slot:' + firstSlots[index];
}
