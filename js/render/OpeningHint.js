import { LevelData } from '../levels/LevelData.js';
import { stepCost } from '../GridRoutes.js';

const straight = stepCost(0, -1);
const northCost = 2 * straight;

function sameCell(a, b) {
    return a.x === b.x && a.y === b.y;
}

// 首两层的开局直路分别向上一格、两格，走到底恰好只挨一击。
// 只在原阵给这条提示。落点合击由规则测试校验，不在渲染时再跑寻路。
function originalBoard(state) {
    const { player, monsters, walls, grid, levelIndex } = state;
    const level = LevelData[levelIndex - 1];
    const previous = state.checkpoint?.stats?.turnsTaken;
    if (previous != null && state.stats.turnsTaken !== previous + 1) return false;
    if (!sameCell(player, level.playerStart) || player.isMoving
        || grid.rows !== level.gridSize.rows || grid.cols !== level.gridSize.cols
        || walls.length !== level.walls.length || monsters.length !== level.monsters.length) return false;
    for (let i = 0; i < walls.length; i++) {
        if (!sameCell(walls[i], level.walls[i])) return false;
    }
    for (let i = 0; i < monsters.length; i++) {
        const m = monsters[i];
        const start = level.monsters[i];
        if (!sameCell(m, start) || m.type !== start.type || m.hp !== start.hp || m.attack !== start.attack
            || m.range !== start.range || m.speed !== start.speed || m.defense !== start.defense) return false;
    }
    return true;
}

function risk(loss) {
    return loss ? `损${loss}点` : '免伤';
}

// 只比较原地与这条直路，等损优先不动、一次交换、最后才轮换三骰。
// 直接给出最后的槽值，避免照着换了一次，又让玩家换第二次。
function compareHands(state, steps, power) {
    const { player, dice: { speed, attack, defense: guard }, threatPreview } = state;
    const needed = straight * steps - player.baseSpeed;
    let best;
    function compare(move, armor) {
        const distance = move >= needed ? steps : 0;
        const incoming = distance ? power : threatPreview.totalAttack;
        const loss = Math.floor(incoming / (player.baseDefense + armor));
        if (!best || loss < best.loss) best = { distance, loss, move, armor };
    }
    compare(speed, guard);
    if (!best.loss) return best;
    compare(attack, guard);
    compare(guard, speed);
    compare(speed, attack);
    compare(guard, attack);
    compare(attack, speed);
    if (best.loss >= player.hp || (best.move === speed && best.armor === guard)) return best;
    if (best.move === speed) best.swap = `把降伏的${attack}点骰拖给护体`;
    else if (best.armor === guard) best.swap = `把降伏的${attack}点骰拖给轻功`;
    else if (best.move === guard && best.armor === speed) {
        best.swap = speed < needed ? `把护体的${guard}点骰拖给轻功` : `把轻功的${speed}点骰拖给护体`;
    } else best.swap = `轻功配${best.move}点，护体配${best.armor}点`;
    return best;
}

function manualOpening(state) {
    const { ui, turnSystem: rules, energyDice } = state;
    return !state.fixedBattle && !state.caseId && !state.archive && !state.travelling
        && !ui.dialog && !ui.showHelpModal && !ui.draggingDiceId && !ui.selectedDiceId
        && rules && !rules.diceComparison && !rules.plannedLanding && !state.selectedTile
        && energyDice.length === 3 && energyDice.every(die => die.assignedTo && die.assignedTo !== 'range')
        && !state.swordMasterArmed && state.threatPreview.predictedDamage > 0 && originalBoard(state);
}

// 配齐骰子后点格会立刻扣轻功。只保留枯骨林原阵中当前配法能兑现的免伤走法。
export function openingActionHint(state) {
    const { turn, turnSystem: rules } = state;
    if (state.phase !== 'adventurer' || state.levelIndex !== 2 || turn.footworkRemaining < northCost
        || turn.footworkRemaining !== turn.footworkTotal || turn.subjugationRemaining !== turn.subjugationTotal
        || !manualOpening(state) || rules.shownStrike) return null;
    const power = state.monsters[0].attack;
    if (turn.goldenBellTotal <= power) return null;
    return [`点正上方第2格，耗${northCost}轻功`, `上移后合击${state.threatPreview.totalAttack}→${power}，免伤`];
}

export function openingHint(state) {
    const { phase, levelIndex, turn, turnSystem: rules, player, energyDice, threatPreview } = state;
    if (phase !== 'energy' || (levelIndex !== 1 && levelIndex !== 2) || !manualOpening(state)) return null;

    // 上移后分别只剩右侧的第二只蝎子、正上方的第一只飞头能打到。
    const steps = levelIndex === 1 ? 1 : 2;
    const power = state.monsters[levelIndex === 1 ? 1 : 0].attack;
    const { distance, loss, swap } = compareHands(state, steps, power);
    if (swap) {
        const where = distance ? `再上移${distance}格` : '留在原地';
        return [swap, `${where}，收剑${risk(loss)}`];
    }
    const free = player.class === 'geomancer' || (player.class === 'xingtianWarrior' && player.hp === 1);
    const reroll = free && rules.classSystem.isSkillAvailable();
    if (loss >= player.hp) return ['原地收剑会倒下', reroll ? '可免费重投，点数随机' : '上移后仍会倒下'];
    if (distance) return [`点正上方第${steps}格移动`, `合击${threatPreview.totalAttack}→${power}，${risk(loss)}`];

    // 枯骨林只走一格仍有两路合击。射程强化后，这一步已经能瞄准正上方的飞头。
    if (turn.range >= 3 && turn.subjugationTotal >= state.monsters[0].defense) {
        return ['射程够远，上1格可出剑', `仍受合击${threatPreview.totalAttack}，收剑${risk(loss)}`];
    }
    const fastest = player.baseSpeed + Math.max(energyDice[0].value, energyDice[1].value, energyDice[2].value);
    if (fastest >= northCost) return [`上移两格需轻功${northCost}`, `保留护体${turn.goldenBellTotal}，原地${risk(loss)}`];
    return [`轻功最多${fastest}，走不满两格`, reroll ? '可免费重投，点数随机' : '上移一格仍受两妖合击'];
}
