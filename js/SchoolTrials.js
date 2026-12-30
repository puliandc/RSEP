import { LevelData } from './levels/LevelData.js';
import { MonsterData } from './monsters/MonsterData.js';
import { CaseMonsters } from './monsters/CaseMonsters.js';
import { schoolPairs } from './levels/SchoolPairs.js';

const species = { ...MonsterData, ...CaseMonsters };

// 只借主卷的起点与墙位。妖物依次为种类、横纵坐标和剩余道行。
const trials = [
    {
        classId: 'swordMaster', name: '借力破甲', floor: 3, hp: 2,
        rolls: [[5, 2, 1], [1, 2, 3]],
        monsters: [['flyingHead', 0, 3, 1], ['mandrill', 2, 5, 1]]
    },
    {
        classId: 'xingtianWarrior', name: '背水追蝎', floor: 1, hp: 3,
        rolls: [[1, 2, 2], [1, 1, 2]], rerolls: [[2, 3, 1], [3, 4, 1]],
        monsters: [['giantScorpion', 0, 3, 2]]
    },
    {
        classId: 'maoshanDaoist', name: '符越龙门', floor: 4, hp: 1,
        rolls: [[4, 3, 1]],
        monsters: [['dragon', 5, 0, 1]]
    },
    {
        classId: 'geomancer', name: '一线双斩', floor: 2, hp: 1,
        rolls: [[4, 2, 1]], rerolls: [[1, 5, 2]],
        monsters: [['flyingHead', 5, 4, 1], ['flyingHead', 5, 2, 1]]
    }
];

export function newSchoolTrial(classId, pairId = null) {
    const trial = pairId == null ? trials.find(item => item.classId === classId)
        : schoolPairs.find(item => item.id === pairId);
    if (!trial) return null;
    const route = pairId == null ? null : trial.routes[classId];
    if (pairId != null && (!route || !Object.prototype.hasOwnProperty.call(trial.routes, classId))) return null;
    const { name, hp, rolls, rerolls, monsters, floor } = trial;
    const base = LevelData[floor - 1];
    return {
        classId, name, hp, finishedAt: null,
        ...(route ? {
            pairId, question: trial.question, lesson: route.lesson, voice: route.voice,
            hints: [...route.hints],
            solution: route.solution.map(turn => ({
                skill: turn.skill, dice: [...turn.dice], steps: turn.steps.map(step => ({ ...step }))
            }))
        } : {}),
        rolls: rolls.map(row => [...row]),
        rerolls: rerolls?.map(row => [...row]),
        level: {
            id: base.id, name, subtitle: `${rolls.length} 回合内斩尽妖物`,
            gridSize: { ...base.gridSize },
            playerStart: { ...(trial.playerStart || base.playerStart) },
            walls: (trial.walls || base.walls).map(wall => ({ ...wall })),
            exitPosition: { x: -1, y: -1 },
            monsters: monsters.map(([type, x, y, hp], index) => ({
                ...species[type], id: `m${index + 1}`, x, y, hp, maxHp: species[type].hp
            }))
        }
    };
}
