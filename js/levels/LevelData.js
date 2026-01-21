import { MonsterData } from '../monsters/MonsterData.js';

export const LevelData = [
    // Level 1: Basic Intro (Spiders)
    {
        id: 1,
        name: "初入江湖",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 4 }, { x: 4, y: 4 }],
        monsters: [
            { ...MonsterData.spider, id: 'm1', x: 3, y: 2 },
            { ...MonsterData.spider, id: 'm2', x: 4, y: 1 }
        ]
    },
    // Level 2: Ranged Introduction (Skeletons)
    {
        id: 2,
        name: "枯骨林",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 3 }], // Central pillar
        monsters: [
            { ...MonsterData.skeleton, id: 'm1', x: 5, y: 5 },
            { ...MonsterData.skeleton, id: 'm2', x: 0, y: 0 },
            { ...MonsterData.spider, id: 'm3', x: 2, y: 4 }
        ]
    },
    // Level 3: Tank Introduction (Ogre)
    {
        id: 3,
        name: "山魈岭",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 3, y: 5 },
        exitPosition: { x: 3, y: 0 },
        walls: [{ x: 0, y: 2 }, { x: 1, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 2 }],
        monsters: [
            { ...MonsterData.ogre, id: 'm1', x: 3, y: 2 },
            { ...MonsterData.skeleton, id: 'm2', x: 0, y: 0 },
            { ...MonsterData.skeleton, id: 'm3', x: 5, y: 0 }
        ]
    },
    // Level 4: Mini-Boss / Mix
    {
        id: 4,
        name: "乱葬岗",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 0 },
        exitPosition: { x: 5, y: 5 },
        walls: [{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }, { x: 4, y: 4 }], // Diagonal wall
        monsters: [
            { ...MonsterData.ogre, id: 'm1', x: 5, y: 4 },
            { ...MonsterData.spider, id: 'm2', x: 1, y: 5 },
            { ...MonsterData.spider, id: 'm3', x: 5, y: 1 }
        ]
    },
    // Level 5: Swarm
    {
        id: 5,
        name: "五毒窟",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 2, y: 5 },
        exitPosition: { x: 2, y: 0 },
        walls: [],
        monsters: [
            { ...MonsterData.spider, id: 'm1', x: 0, y: 3 },
            { ...MonsterData.spider, id: 'm2', x: 1, y: 2 },
            { ...MonsterData.spider, id: 'm3', x: 2, y: 1 },
            { ...MonsterData.spider, id: 'm4', x: 3, y: 2 },
            { ...MonsterData.spider, id: 'm5', x: 4, y: 3 }
        ]
    },
    // Level 6: Sniper Alley
    {
        id: 6,
        name: "幽冥道",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 1, y: 5 }, { x: 1, y: 4 }, { x: 1, y: 3 }, { x: 4, y: 2 }, { x: 4, y: 1 }, { x: 4, y: 0 }],
        monsters: [
            { ...MonsterData.skeleton, id: 'm1', x: 5, y: 5 },
            { ...MonsterData.skeleton, id: 'm2', x: 0, y: 0 },
            { ...MonsterData.skeleton, id: 'm3', x: 5, y: 2 }
        ]
    },
    // Level 7: Fortress
    {
        id: 7,
        name: "罗刹寨",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 1, y: 2 }, { x: 3, y: 2 }],
        monsters: [
            { ...MonsterData.ogre, id: 'm1', x: 2, y: 2 }, // Inside fortress
            { ...MonsterData.ogre, id: 'm2', x: 4, y: 4 },
            { ...MonsterData.skeleton, id: 'm3', x: 5, y: 5 }
        ]
    },
    // Level 8: Dragon's Gate (Hard Mix)
    {
        id: 8,
        name: "龙门",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 2, y: 2 }, { x: 3, y: 3 }],
        monsters: [
            { ...MonsterData.boss, id: 'm1', x: 5, y: 0 }, // Mini boss stats
            { ...MonsterData.spider, id: 'm2', x: 4, y: 1 },
            { ...MonsterData.spider, id: 'm3', x: 1, y: 4 }
        ]
    },
    // Level 9: Fast & Furious
    {
        id: 9,
        name: "修罗场",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 3, y: 3 },
        exitPosition: { x: 0, y: 0 },
        walls: [],
        monsters: [
            { ...MonsterData.spider, id: 'm1', x: 0, y: 5 },
            { ...MonsterData.spider, id: 'm2', x: 5, y: 0 },
            { ...MonsterData.spider, id: 'm3', x: 5, y: 5 },
            { ...MonsterData.ogre, id: 'm4', x: 1, y: 1 }
        ]
    },
    // Level 10: Crossfire
    {
        id: 10,
        name: "万箭阵",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 2, y: 5 },
        exitPosition: { x: 2, y: 0 },
        walls: [{ x: 0, y: 2 }, { x: 2, y: 2 }, { x: 4, y: 2 }],
        monsters: [
            { ...MonsterData.skeleton, id: 'm1', x: 0, y: 0 },
            { ...MonsterData.skeleton, id: 'm2', x: 1, y: 0 },
            { ...MonsterData.skeleton, id: 'm3', x: 3, y: 0 },
            { ...MonsterData.skeleton, id: 'm4', x: 4, y: 0 },
            { ...MonsterData.skeleton, id: 'm5', x: 5, y: 0 }
        ]
    },
    // Level 11: The Guard
    {
        id: 11,
        name: "鬼门关",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 0, y: 5 },
        exitPosition: { x: 5, y: 0 },
        walls: [{ x: 4, y: 1 }, { x: 3, y: 2 }, { x: 2, y: 3 }, { x: 1, y: 4 }],
        monsters: [
            { ...MonsterData.ogre, id: 'm1', x: 5, y: 1 },
            { ...MonsterData.ogre, id: 'm2', x: 4, y: 2 },
            { ...MonsterData.ogre, id: 'm3', x: 3, y: 3 }
        ]
    },
    // Level 12: Final Boss
    {
        id: 12,
        name: "画中仙",
        gridSize: { rows: 6, cols: 6 },
        playerStart: { x: 2, y: 5 },
        exitPosition: { x: 2, y: 0 }, // Victory point
        walls: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 0, y: 5 }, { x: 5, y: 5 }],
        monsters: [
            { ...MonsterData.boss, id: 'boss', name: '妖皇本尊', hp: 20, attack: 5, defense: 2, range: 3, x: 2, y: 0 },
            { ...MonsterData.skeleton, id: 'm1', x: 1, y: 1 },
            { ...MonsterData.skeleton, id: 'm2', x: 3, y: 1 }
        ]
    }
];
