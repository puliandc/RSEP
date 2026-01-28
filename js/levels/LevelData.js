import { MonsterData } from '../monsters/MonsterData.js';

export const LevelData = [
    // Level 1: Spiders
    {
        id: 1,
        name: "初入江湖",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 3, y: 1 }, { x: 1, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.spider, id: 'm1', x: 4, y: 0 },
            { ...MonsterData.spider, id: 'm2', x: 5, y: 2 }
        ]
    },
    // Level 2: Skeletons
    {
        id: 2,
        name: "枯骨林",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 1, y: 2 }, { x: 1, y: 3 }, { x: 1, y: 4 }, { x: 4, y: 3 }, { x: 4, y: 4 }],
        monsters: [
            { ...MonsterData.skeleton, id: 'm1', x: 5, y: 1 },
            { ...MonsterData.skeleton, id: 'm2', x: 1, y: 5 }
        ]
    },
    // Level 3: Ogre
    {
        id: 3,
        name: "山魈岭",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 2, y: 1 }, { x: 4, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.ogre, id: 'm1', x: 5, y: 1 }
        ]
    },
    // Level 4: Dragon
    {
        id: 4,
        name: "乱葬岗",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 3, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.dragon, id: 'm1', x: 1, y: 0 }
        ]
    },
    // Level 5: Spiders
    {
        id: 5,
        name: "五毒窟",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 3, y: 1 }, { x: 1, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.spider, id: 'm1', x: 1, y: 0 },
            { ...MonsterData.spider, id: 'm2', x: 5, y: 1 },
            { ...MonsterData.spider, id: 'm3', x: 4, y: 5 }
        ]
    },
    // Level 6: Skeletons
    {
        id: 6,
        name: "幽冥道",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 1, y: 2 }, { x: 1, y: 3 }, { x: 1, y: 4 }, { x: 4, y: 3 }, { x: 4, y: 4 }],
        monsters: [
            { ...MonsterData.skeleton, id: 'm1', x: 1, y: 0 },
            { ...MonsterData.skeleton, id: 'm2', x: 4, y: 2 },
            { ...MonsterData.skeleton, id: 'm3', x: 3, y: 5 }
        ]
    },
    // Level 7: Ogres
    {
        id: 7,
        name: "罗刹寨",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 2, y: 1 }, { x: 4, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.ogre, id: 'm1', x: 3, y: 1 },
            { ...MonsterData.ogre, id: 'm2', x: 5, y: 3 }
        ]
    },
    // Level 8: Dragons
    {
        id: 8,
        name: "龙门",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 3, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.dragon, id: 'm1', x: 3, y: 0 },
            { ...MonsterData.dragon, id: 'm2', x: 1, y: 5 }
        ]
    },
    // Level 9: Spiders
    {
        id: 9,
        name: "修罗场",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 3, y: 1 }, { x: 1, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.spider, id: 'm1', x: 0, y: 0 },
            { ...MonsterData.spider, id: 'm2', x: 3, y: 2 },
            { ...MonsterData.spider, id: 'm3', x: 2, y: 5 }
        ]
    },
    // Level 10: Skeletons
    {
        id: 10,
        name: "万箭阵",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 5, y: 5 },
        exitPosition: { x: 0, y: 0 },
        walls: [{ x: 1, y: 2 }, { x: 1, y: 3 }, { x: 1, y: 4 }, { x: 4, y: 3 }, { x: 4, y: 4 }],
        monsters: [
            { ...MonsterData.skeleton, id: 'm1', x: 4, y: 0 },
            { ...MonsterData.skeleton, id: 'm2', x: 5, y: 2 },
            { ...MonsterData.skeleton, id: 'm3', x: 3, y: 3 }
        ]
    },
    // Level 11: Ogres
    {
        id: 11,
        name: "鬼门关",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 2, y: 1 }, { x: 4, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 3 }],
        monsters: [
            { ...MonsterData.ogre, id: 'm1', x: 2, y: 0 },
            { ...MonsterData.ogre, id: 'm2', x: 4, y: 0 },
            { ...MonsterData.ogre, id: 'm3', x: 0, y: 2 }
        ]
    },
    // Level 12: Dragons (Final Boss)
    {
        id: 12,
        name: "画中仙",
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
