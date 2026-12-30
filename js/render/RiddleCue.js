import { guideStep } from '../RiddleGuide.js';

const keys = ['footwork', 'subjugation', 'goldenBell', 'range'];
const names = ['轻功', '降伏', '护体', '射程'];
const reasons = {
    board: '走法已不同',
    dice: '配骰与解法不同',
    points: '余点不够走完解法',
    hp: '道行不够撑到最后'
};

// 不依赖骰子编号的先后。同点数可互换，正在拖的骰子优先提示目标槽。
export function diceCue(state, values) {
    const { ui, energyDice } = state;
    const title = `轻 ${values[0]}　降 ${values[1]}　护 ${values[2]}`;
    const selected = energyDice.find(d => d.id === (ui.draggingDiceId || ui.selectedDiceId));
    const needed = i => values[i] != null && !energyDice.some(d => d.assignedTo === keys[i] && d.value === values[i]);
    const placed = d => d.assignedTo && values[keys.indexOf(d.assignedTo)] === d.value;
    if (selected) {
        const slot = values.findIndex((v, i) => v === selected.value && needed(i));
        if (slot >= 0) {
            const body = `${selected.value}点放入${names[slot]}槽`;
            return { title, body, target: 'slot:' + keys[slot] };
        }
    }
    const index = keys.findIndex((_, i) => needed(i));
    if (index < 0) return null;
    const die = energyDice.find(d => d.value === values[index] && !d.assignedTo)
        || energyDice.find(d => d.value === values[index] && !placed(d));
    if (!die) return { title, body: '请按上方点数配骰' };
    const body = die.assignedTo ? `点金框取回${die.value}点骰` : `选${die.value}点骰配${names[index]}`;
    return { title, body, target: 'drag:' + die.id };
}

export function riddleCue(state) {
    const step = guideStep(state);
    if (!step || step.kind === 'wait') return null;
    if (step.kind === 'off') {
        if (step.reason === 'hp' && state.riddle?.keepHp) {
            return { title: '照此解法道行不足', body: '仍可自行破局或重来', off: true,
                summary: `破局要余 ${state.riddle.keepHp} 点才算完成本折` };
        }
        const { branch } = state.ui.riddleGuide;
        const guest = branch && state.monsters.find(m => m.id === 'm3');
        let summary;
        if (guest && branch === 'keep') summary = guest.hp > 0
            ? `想留${guest.name}，记得避开它的合击` : `${guest.name}已斩，想留它须重来`;
        if (guest && branch === 'slay' && guest.hp > 0) summary = `想斩${guest.name}，须在破局前动手`;
        return { title: reasons[step.reason], body: '可自行解题或重来', off: true, summary };
    }
    if (step.kind === 'dice') return diceCue(state, step.dice);
    if (step.kind === 'draw') return { title: '配骰已齐', body: '点「拔剑破阵」', target: 'begin' };
    if (step.kind === 'end') {
        const loss = state.threatPreview.predictedDamage;
        return {
            title: loss ? `收剑将损${loss}道行` : '收剑免伤',
            body: '点「收剑结束」', target: 'end',
            summary: '这轮的步骤已走完，可以收剑'
        };
    }
    const { x, y, monsterId } = step;
    const target = `tile:${x},${y}`;
    const body = `金框 · ${x + 1}列${y + 1}行`;
    if (step.kind === 'move') {
        const lamp = state.riddle.lamp;
        const title = lamp && lamp.x === x && lamp.y === y ? '踏上灯格' : '移到金框';
        return { title, body, target, summary: '点金框移动，右下角是所需轻功' };
    }
    const enemy = state.monsters.find(m => m.id === monsterId);
    const summary = `点${enemy.name}一次，耗${enemy.defense}点降伏，削去1点血`;
    return { title: `刺${enemy.name}一剑`, body, target, summary };
}
