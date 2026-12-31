export function targetsChief(riddle) {
    return riddle.kind === 'hunt' || riddle.kind === 'light' || riddle.kind === 'escort';
}

export function protectsGuide(riddle) {
    return riddle?.kind === 'spare' || riddle?.kind === 'escort';
}

export function isGuide(riddle, monster) {
    return monster?.id === 'm2' && protectsGuide(riddle);
}

// 双途第三妖可以自行处置。「留」只改变指引，不能替玩家锁定结局。
export function spareOnRoute(state, monster) {
    const guide = state.ui?.riddleGuide;
    return guide?.branch === 'keep' && guide.id === state.riddle?.id && monster.id === 'm3';
}

// 过关要等妖袭结束，误斩引路人则立即失败。left 只计算还需要对付的妖物。
export function riddleGoal({ riddle, monsters, player, stats }) {
    const living = monsters.filter(m => m.hp > 0);
    const chief = living.find(m => m.id === 'm1');
    const guide = living.find(m => isGuide(riddle, m));
    const lostGuide = protectsGuide(riddle) && !guide;
    const left = living.length - Number(Boolean(guide));
    const cleared = targetsChief(riddle) ? !chief : left === 0;
    const lamp = riddle.lamp;
    const onLamp = !lamp || (player.x === lamp.x && player.y === lamp.y);
    const last = stats.turnsTaken >= riddle.rolls.length;
    return { chief, guide, lostGuide, left, cleared, onLamp, last, ready: !lostGuide && cleared && onLamp };
}

// 与实际行走共用寻路结果。斜走、障碍、仍然存活的引路人都可能改变可达范围。
export function lampStep(state) {
    const lamp = state.riddle?.lamp;
    if (!lamp) return null;
    if (state.phase === 'energy') return state.turnSystem.allocationMoves.find(t => t.x === lamp.x && t.y === lamp.y) || null;
    return state.phase === 'adventurer' ? state.turnSystem.findPathTo(lamp.x, lamp.y) : null;
}
