import { ClassData } from '../ClassSystem.js';

// 卷首、手记和旁证页的续玩指向同一种存档。
export function resumeAction(floor) {
    if (!floor) return '选择门派 · 入画';
    if (floor.atShrine) return '回古祠选强化';
    if (floor.battle?.kind === 'dead') return '继续游戏 · 魂困画中';
    if (floor.battle?.kind === 'paid') return '继续重开本关';
    if (floor.battle) return '继续游戏';
    return floor.rewardTurn ? '继续已领回合' : `重入第 ${floor.levelIndex} 层`;
}

export function resumeDetail(floor) {
    if (!floor) return '十二层 · 每四层揭开一页';
    const name = ClassData[floor.classId].name;
    if (floor.atShrine) return `${name} · 第 ${floor.levelIndex} 层已过`;
    if (floor.battle) return `${name} · 第 ${floor.levelIndex} 层`;
    if (floor.rewardTurn) return `${name} · 第 ${floor.levelIndex} 层，已保留战场`;
    return `${name} · 从本层开头继续`;
}
