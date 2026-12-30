import { schoolStep } from '../SchoolPath.js';
import { getSwordReserveValue } from '../ClassSystem.js';
import { isFadingAt } from '../Interaction.js';
import { diceCue } from './RiddleCue.js';

// 这些是试招中的示例配法。胜负只看战场，换一种配法或走法也能过。
const lessons = {
    swordMaster: [
        [[1, 2, 5], '护体 6 能留金骰'],
        [[2, 6, 3], '金骰 6 破防 7']
    ],
    xingtianWarrior: [
        [[1, 3, 2], '护体 3 可扛一击'],
        [[3, 4, 1], '轻功 4，追上再刺']
    ],
    maoshanDaoist: [
        [[null, 4, 1, 3], '射程 5，隔空斩龙']
    ],
    geomancer: [
        [[1, 5, 2], '降伏 6 够出两剑']
    ]
};

const takeaways = {
    swordMaster: ['护身的 6 点，下一手用来破甲。', '收剑前蓄势，最高余点留作金骰。'],
    xingtianWarrior: ['先燃血，剩 1 道行再免费重投。', '实战重投看运气，先算能否活下来。'],
    maoshanDaoist: ['舍去一槽，用符箓换射程。', '符骰也能撤回，拔剑后才用掉机会。'],
    geomancer: ['先斩近妖，腾出一步再斩远妖。', '风水术每层一次，实战重投看运气。']
};

function cue(target, action, reason, summary) {
    return summary ? { target, action, reason, summary } : { target, action, reason };
}

// 末轮能在反击前斩尽时，不拆玩家自己配出的骰。落点与战场共用配骰预演。
function finishingMove(state, step) {
    const { school, turn, turnSystem, monsters, energyDice } = state;
    if (step + 1 !== school.rolls.length || energyDice.some(d => !d.assignedTo)) return null;
    const foes = monsters.filter(m => m.hp > 0);
    const cost = foes.reduce((sum, m) => sum + m.hp * m.defense, 0);
    if (!foes.length || turn.subjugationTotal < cost) return null;
    if (school.classId === 'geomancer') {
        // 两只飞头在同一列，斩近妖后再走一步即可够到远妖。
        return turn.footworkTotal >= 2 ? cue('begin', '点拔剑破阵', '降伏够出两剑') : null;
    }
    if (foes.length !== 1) return null;
    if (turnSystem.getMonstersInRange().length) return cue('begin', '点拔剑破阵', '原地就能斩妖');
    const hit = turnSystem.allocationMoves.some(tile => turnSystem.getMonstersInRange(tile).length);
    return hit ? cue('begin', '点拔剑破阵', '靠近再出剑') : null;
}

function prepare(state, step) {
    const { school: { classId }, turnSystem, energyDice } = state;
    const finish = finishingMove(state, step);
    if (finish) return finish;
    const skill = turnSystem.classSystem.isSkillAvailable();
    if (classId === 'swordMaster') {
        if (!step && !state.swordMasterArmed) return cue('skill', '点御剑术蓄势', '收剑时保留最高余点');
        if (step && !energyDice.some(d => d.isSaved && d.value === 6)) {
            return cue('trial', '山魈防 7，缺金骰', '重来，先保住 6 点');
        }
    }
    if (classId === 'xingtianWarrior' && skill) {
        return state.player.hp === 1 ? cue('skill', '再点干戚之舞', '只剩 1 道行，免费重投')
            : cue('skill', '点干戚之舞', '花 1 道行重投');
    }
    if (classId === 'geomancer' && skill) return cue('skill', '点风水术重投', '需降伏 6，最高只有 5');
    if (classId === 'maoshanDaoist') {
        const ranged = energyDice.find(d => d.assignedTo === 'range');
        if (!ranged && !state.ui.selectedDiceId && !state.ui.draggingDiceId) {
            return cue('skill', '点符箓，选 3 点', '多出 3 格射程');
        }
        if (ranged && ranged.value !== 3) return cue('skill', '点符箓撤回', '试试 3 点换射程');
    }
    const lesson = lessons[classId][step];
    if (!lesson) return null;
    const [values, tip] = lesson;
    const die = diceCue(state, values);
    return die ? cue(die.target, die.body, tip) : cue('begin', '点拔剑破阵', tip);
}

function advance(state, step) {
    const { school: { classId }, monsters, turnSystem, turn } = state;
    const enemy = turnSystem.getMonstersInRange().find(m => turn.subjugationRemaining >= m.defense);
    if (enemy) {
        const reason = enemy.hp === 1 ? '一剑即可斩灭' : '先削 1 点血';
        return cue(`tile:${enemy.x},${enemy.y}`, `点${enemy.name}出剑`, reason);
    }
    const loss = state.threatPreview.predictedDamage;
    const struck = classId === 'swordMaster' ? !monsters[0].hp : monsters[0].hp === 1;
    if (!step && state.school.rolls.length > 1 && struck && loss >= state.player.hp) {
        const armor = classId === 'swordMaster' ? 5 : 2;
        return cue('trial', '收剑会耗尽道行', `重来，${armor} 点给护体`);
    }
    if (!step && classId === 'swordMaster' && !monsters[0].hp) {
        if (!state.swordMasterArmed) return cue('skill', '点御剑术，再收剑', '留最高余点当金骰');
        const value = getSwordReserveValue(turn);
        return cue('end', `收剑留 ${value} 点金骰`, value === 6 ? '下轮用金骰破甲' : '下轮需要 6 点');
    }
    if (!step && classId === 'xingtianWarrior' && monsters[0].hp === 1) {
        return cue('end', `收剑将损 ${loss} 道行`, state.player.hp - loss === 1 ? '下轮可免费重投' : '留意蝎子的反击');
    }
    // 只指向可走且能出剑的落点，花费及视线交给战斗系统判断。
    const tiles = turnSystem.getReachableTiles();
    const canHit = tile => turnSystem.getMonstersInRange(tile).some(m => turn.subjugationRemaining >= m.defense);
    const landing = tiles.find(tile => tile.x === state.player.x && canHit(tile)) || tiles.find(canHit);
    if (!landing) return cue('trial', '余点不足', '重来，换个配法');
    const { x, y, cost } = landing;
    if (isFadingAt(state, x, y)) return cue(null, '等剑落下', '妖物消散后可走');
    return cue(`tile:${x},${y}`, '点金框靠近', `消耗 ${cost} 点轻功`);
}

function pairSkill(state) {
    const { classId } = state.school;
    if (classId === 'swordMaster') {
        return state.swordMasterArmed ? cue('skill', '再点御剑术取消', '下一轮才需要蓄势')
            : cue('skill', '点御剑术蓄势', '收剑留最高余点');
    }
    if (classId === 'geomancer') return cue('skill', '点风水术重投', '本局只用这一次');
    return cue('skill', '点干戚之舞', state.player.hp === 1 ? '一道行，免费重投' : '确认耗1道行重投');
}

function pairHint(state) {
    const action = schoolStep(state);
    if (!action) return null;
    if (action.kind === 'off') {
        const warning = state.lastSchoolTurn && state.phase === 'adventurer';
        return { ...cue(null, '已走出参考解', warning ? '末轮，收剑即败' : '可自己试或点重来'), off: true };
    }
    if (action.kind === 'skill') return pairSkill(state);
    if (action.kind === 'dice') {
        const die = diceCue(state, action.dice);
        if (!die) return cue('begin', '点拔剑破阵', '跟着金框走');
        return cue(die.target, die.body, action.dice[3] ? `射程配${action.dice[3]} · 用符箓` : '可点选，也能拖放');
    }
    if (action.kind === 'end') {
        const loss = state.threatPreview.predictedDamage;
        const hold = state.swordMasterArmed;
        return cue('end', hold ? `收剑留${getSwordReserveValue(state.turn)}点金骰` : '点收剑结束',
            loss ? `本轮损${loss} · 余${state.player.hp - loss}` : '收剑免伤',
            hold ? '余点已经留好，收剑把金骰带到下轮' : '这一步留在原地，等妖物行动');
    }
    const { x, y } = action;
    const target = `tile:${x},${y}`;
    if (action.kind === 'attack') {
        const left = state.turn.subjugationRemaining - action.cost;
        return cue(target, `点${action.name}出剑`, `这一剑耗${action.cost}降伏`,
            `点一次${action.name}，出剑后还剩 ${left} 降伏`);
    }
    if (isFadingAt(state, x, y)) return cue(null, '待妖物让路', '再点亮起的金框', '等剑落下，走进腾出的空格');
    return cue(target, '点金框移步', `耗${action.cost}轻功，余${state.turn.footworkRemaining - action.cost}`,
        `走到第 ${y + 1} 行第 ${x + 1} 列，直走耗 2，斜走耗 3`);
}

export function schoolHint(state) {
    const { school, phase, stats } = state;
    if (!school || !school.guide || school.finishedAt != null || state.player.isMoving) return null;
    if (school.pairId) return pairHint(state);
    const step = stats.turnsTaken - 1;
    if (step && school.classId === 'xingtianWarrior' && state.monsters[0].hp > 1
        && (phase === 'energy' || phase === 'adventurer')) {
        return cue('trial', '一轮不够刺两剑', '重来，首轮先刺一剑');
    }
    if (phase === 'energy') return prepare(state, step);
    if (phase === 'adventurer') return advance(state, step);
    return null;
}

export function schoolTakeaway(state) {
    const { classId } = state.school;
    const [first, second] = takeaways[classId];
    if (state.phase === 'school_win') return [first, second];
    if (classId === 'swordMaster') return ['先斩飞头，收剑时留护体 6。', '下轮金骰加基础 1，正好破山魈。'];
    if (classId === 'xingtianWarrior' && state.stats.turnsTaken > 1 && state.monsters[0].hp === 1) {
        return ['巨蝎会后退，第二轮要追上再刺。', '免费重投，3 点给轻功，4 点给降伏。'];
    }
    if (classId === 'xingtianWarrior') return ['重投后，3 点给降伏，2 点给护体。', '护体 3 挡合击 4，只损 1 道行。'];
    if (classId === 'maoshanDaoist') return ['3 点给射程，4 点留给降伏。', '射程和降伏都到 5，原地就能斩龙。'];
    return ['先用风水术，拿 5 点配降伏。', '每剑耗 3，斩近妖后走上去再刺。'];
}
