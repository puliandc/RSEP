import { MonsterData } from '../monsters/MonsterData.js';

export const LevelData = [
    // Level 1: Giant Scorpions
    {
        id: 1,
        name: "初入江湖",
        subtitle: "残卷微展，古道毒蝎拦路",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 3, y: 1 }, { x: 1, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.giantScorpion, id: 'm1', x: 4, y: 0 },
            { ...MonsterData.giantScorpion, id: 'm2', x: 5, y: 2 }
        ]
    },
    // Level 2: Flying Heads
    {
        id: 2,
        name: "枯骨林",
        subtitle: "起手轻功 4 向上两格，合击 10→5",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 1, y: 2 }, { x: 1, y: 3 }, { x: 1, y: 4 }, { x: 4, y: 3 }, { x: 4, y: 4 }],
        monsters: [
            { ...MonsterData.flyingHead, id: 'm1', x: 5, y: 1 },
            { ...MonsterData.flyingHead, id: 'm2', x: 1, y: 5 }
        ]
    },
    // Level 3: Mandrill
    {
        id: 3,
        name: "山魈岭",
        subtitle: "山魈负伤，降伏 7 破甲，留步躲回柱后",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 2, y: 1 }, { x: 4, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.mandrill, id: 'm1', x: 5, y: 1, maxHp: MonsterData.mandrill.hp, hp: 3 }
        ]
    },
    // Level 4: Dragon (Boss 1)
    {
        id: 4,
        name: "乱葬岗",
        subtitle: "【首领战】墨云翻涌，妖龙初现真身",
        isBoss: true,
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 3, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.dragon, id: 'm1', x: 1, y: 0 }
        ]
    },
    // Level 5: Giant Scorpions
    {
        id: 5,
        name: "五毒窟",
        subtitle: "三蝎呈掎角之势，切忌腹背受敌",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 3, y: 1 }, { x: 1, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.giantScorpion, id: 'm1', x: 1, y: 0 },
            { ...MonsterData.giantScorpion, id: 'm2', x: 5, y: 1 },
            { ...MonsterData.giantScorpion, id: 'm3', x: 4, y: 5 }
        ]
    },
    // Level 6: Flying Heads
    {
        id: 6,
        name: "幽冥道",
        subtitle: "鬼火森然，群首四面窥伺",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 1, y: 2 }, { x: 1, y: 3 }, { x: 1, y: 4 }, { x: 4, y: 3 }, { x: 4, y: 4 }],
        monsters: [
            { ...MonsterData.flyingHead, id: 'm1', x: 1, y: 0 },
            { ...MonsterData.flyingHead, id: 'm2', x: 4, y: 2 },
            { ...MonsterData.flyingHead, id: 'm3', x: 3, y: 5 }
        ]
    },
    // Level 7: Mandrills
    {
        id: 7,
        name: "罗刹寨",
        subtitle: "七点降伏伤山魈，留两点轻功退回墙后",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 3, y: 3 }, { x: 4, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.mandrill, id: 'm1', x: 3, y: 1 },
            { ...MonsterData.mandrill, id: 'm2', x: 4, y: 0 }
        ]
    },
    // Level 8: Dragons (Boss 2)
    {
        id: 8,
        name: "龙门",
        subtitle: "【首领战】双龙戏珠，步步惊心",
        isBoss: true,
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 3, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.dragon, id: 'm1', x: 2, y: 0 },
            { ...MonsterData.dragon, id: 'm2', x: 1, y: 5 }
        ]
    },
    // Level 9: Giant Scorpions
    {
        id: 9,
        name: "修罗场",
        subtitle: "血墨浸染，毒影疾袭",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 3, y: 1 }, { x: 1, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.giantScorpion, id: 'm1', x: 0, y: 0 },
            { ...MonsterData.giantScorpion, id: 'm2', x: 3, y: 2 },
            { ...MonsterData.giantScorpion, id: 'm3', x: 2, y: 5 }
        ]
    },
    // Level 10: Flying Heads
    {
        id: 10,
        name: "万箭阵",
        subtitle: "天罗地网，善借石壁以避锋芒",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 1, y: 2 }, { x: 1, y: 3 }, { x: 1, y: 4 }, { x: 4, y: 3 }, { x: 4, y: 4 }],
        monsters: [
            { ...MonsterData.flyingHead, id: 'm1', x: 4, y: 0 },
            { ...MonsterData.flyingHead, id: 'm2', x: 5, y: 2 },
            { ...MonsterData.flyingHead, id: 'm3', x: 3, y: 3 }
        ]
    },
    // Level 11: Mandrills
    {
        id: 11,
        name: "鬼门关",
        subtitle: "起手右上引魈，次回合留 4 轻功退到墙后",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 3, y: 3 }, { x: 4, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.mandrill, id: 'm1', x: 3, y: 4 },
            { ...MonsterData.mandrill, id: 'm2', x: 5, y: 3 },
            { ...MonsterData.mandrill, id: 'm3', x: 5, y: 4 }
        ]
    },
    // Level 12: Dragons (Final Boss)
    {
        id: 12,
        name: "画中仙",
        subtitle: "【终局首领】起手上行两格，避开三道龙息",
        isBoss: true,
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 3, y: 2 }, { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.dragon, id: 'm1', x: 2, y: 0 },
            { ...MonsterData.dragon, id: 'm2', x: 0, y: 2 },
            { ...MonsterData.dragon, id: 'm3', x: 5, y: 2 },
            { ...MonsterData.dragon, id: 'm4', x: 1, y: 0 }
        ]
    }
];
