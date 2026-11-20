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
        subtitle: "断垣遮目，飞头穿林索命",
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
        subtitle: "石柱林立，重甲凶兽盘踞",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 2, y: 1 }, { x: 4, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.mandrill, id: 'm1', x: 5, y: 1 }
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
        subtitle: "双魈镇关，唯蓄势重击方能破甲",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 2, y: 1 }, { x: 4, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.mandrill, id: 'm1', x: 3, y: 1 },
            { ...MonsterData.mandrill, id: 'm2', x: 5, y: 3 }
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
        subtitle: "三尊巨魈锁死咽喉，终战前夜",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 2, y: 1 }, { x: 4, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.mandrill, id: 'm1', x: 2, y: 0 },
            { ...MonsterData.mandrill, id: 'm2', x: 4, y: 0 },
            { ...MonsterData.mandrill, id: 'm3', x: 0, y: 2 }
        ]
    },
    // Level 12: Dragons (Final Boss)
    {
        id: 12,
        name: "画中仙",
        subtitle: "【终局首领】四灵镇画，破封而出在此一举！",
        isBoss: true,
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 3, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.dragon, id: 'm1', x: 2, y: 0 },
            { ...MonsterData.dragon, id: 'm2', x: 0, y: 2 },
            { ...MonsterData.dragon, id: 'm3', x: 5, y: 2 },
            { ...MonsterData.dragon, id: 'm4', x: 3, y: 4 }
        ]
    }
];
