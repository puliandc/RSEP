/**
 * Test Fixtures: Monster Data
 * Pre-defined monster configurations for testing
 */

export const monsterTypes = {
    slime: {
        hp: 3,
        maxHp: 3,
        attack: 1,
        defense: 1,
        type: 'slime',
        name: '史莱姆'
    },
    bat: {
        hp: 2,
        maxHp: 2,
        attack: 1,
        defense: 0,
        type: 'bat',
        name: '蝙蝠'
    },
    ghost: {
        hp: 4,
        maxHp: 4,
        attack: 2,
        defense: 0,
        type: 'ghost',
        name: '幽灵'
    },
    skeleton: {
        hp: 5,
        maxHp: 5,
        attack: 2,
        defense: 2,
        type: 'skeleton',
        name: '骷髅兵'
    },
    dragon: {
        hp: 10,
        maxHp: 10,
        attack: 4,
        defense: 3,
        type: 'dragon',
        name: '妖龙'
    }
};

export const createMonster = (type, id, x, y, overrides = {}) => {
    const base = monsterTypes[type] || monsterTypes.slime;
    return {
        id: id || `monster-${Date.now()}`,
        ...base,
        x: x || 0,
        y: y || 0,
        ...overrides
    };
};

export const weakMonster = () => createMonster('slime', 'm1', 2, 2);

export const mediumMonster = () => createMonster('ghost', 'm2', 3, 3);

export const strongMonster = () => createMonster('dragon', 'm3', 4, 4);

export const monsterGroup = () => [
    createMonster('slime', 'm1', 1, 2),
    createMonster('bat', 'm2', 3, 4),
    createMonster('skeleton', 'm3', 5, 1)
];

export const bossMonster = () => createMonster('dragon', 'boss', 7, 7, {
    hp: 15,
    maxHp: 15,
    attack: 5,
    defense: 4
});
