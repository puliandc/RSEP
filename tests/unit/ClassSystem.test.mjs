/**
 * Unit Tests: Class Selection
 * Refactored from class_selection_test.mjs to standard Vitest format
 */

import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { ClassData } from '../../js/ClassSystem.js';

describe('Class Selection', () => {
    let state;

    beforeEach(() => {
        state = new GameState();
    });

    afterEach(() => {
        state = null;
    });

    describe('GameState Initialization', () => {
        test('should initialize classSelectionIndex as number', () => {
            expect(typeof state.ui.classSelectionIndex).toBe('number');
        });

        test('should initialize isSliding as false', () => {
            expect(state.ui.isSliding).toBe(false);
        });

        test('should initialize slideStartX as 0', () => {
            expect(state.ui.slideStartX).toBe(0);
        });
    });

    describe('ClassData Availability', () => {
        test('should have all required classes', () => {
            const classes = ['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer'];

            classes.forEach(classId => {
                expect(ClassData[classId]).toBeDefined();
            });
        });
    });

    describe('Class Definitions', () => {
        describe('SwordMaster (御剑师)', () => {
            test('should have correct class data', () => {
                const swordMaster = ClassData.swordMaster;

                expect(swordMaster.id).toBe('swordMaster');
                expect(swordMaster.name).toBe('御剑师');
                expect(swordMaster.desc).toBe('每层地牢一次，你可以将上一回合未使用的一颗能量骰子保留在原位');
                expect(swordMaster.stats.speed).toBe(1);
                expect(swordMaster.stats.attack).toBe(1);
                expect(swordMaster.stats.defense).toBe(1);
                expect(swordMaster.stats.range).toBe(2);
            });

            test('should have active skill 御剑术', () => {
                const swordMaster = ClassData.swordMaster;

                expect(swordMaster.skills).toBeDefined();
                expect(swordMaster.skills).toHaveLength(1);
                expect(swordMaster.skills[0].name).toBe('御剑术');
                expect(swordMaster.skills[0].type).toBe('active');
                expect(swordMaster.skills[0].description).toBe('每层一次：保留上一回合未使用的一颗能量骰子');
                expect(swordMaster.skills[0].cooldown).toBe('per_level');
            });
        });

        describe('XingtianWarrior (刑天武者)', () => {
            test('should have correct class data', () => {
                const xingtianWarrior = ClassData.xingtianWarrior;

                expect(xingtianWarrior.id).toBe('xingtianWarrior');
                expect(xingtianWarrior.name).toBe('刑天武者');
                expect(xingtianWarrior.desc).toBe('刑天舞干戚，猛志固常在');
                expect(xingtianWarrior.stats.speed).toBe(1);
                expect(xingtianWarrior.stats.attack).toBe(1);
                expect(xingtianWarrior.stats.defense).toBe(1);
                expect(xingtianWarrior.stats.range).toBe(2);
            });

            test('should have passive skill 绝境反击', () => {
                const xingtianWarrior = ClassData.xingtianWarrior;

                expect(xingtianWarrior.skills).toBeDefined();
                expect(xingtianWarrior.skills).toHaveLength(1);
                expect(xingtianWarrior.skills[0].name).toBe('绝境反击');
                expect(xingtianWarrior.skills[0].type).toBe('passive');
                expect(xingtianWarrior.skills[0].description).toBe('当生命值为1时，每回合可以重掷所有骰子一次');
            });
        });

        describe('MaoshanDaoist (茅山道士)', () => {
            test('should have correct class data', () => {
                const maoshanDaoist = ClassData.maoshanDaoist;

                expect(maoshanDaoist.id).toBe('maoshanDaoist');
                expect(maoshanDaoist.name).toBe('茅山道士');
                expect(maoshanDaoist.desc).toBe('符箓驱邪，道法自然');
                expect(maoshanDaoist.stats.speed).toBe(2);
                expect(maoshanDaoist.stats.attack).toBe(2);
                expect(maoshanDaoist.stats.defense).toBe(2);
                expect(maoshanDaoist.stats.range).toBe(1);
            });

            test('should have passive skill 符箓', () => {
                const maoshanDaoist = ClassData.maoshanDaoist;

                expect(maoshanDaoist.skills).toBeDefined();
                expect(maoshanDaoist.skills).toHaveLength(1);
                expect(maoshanDaoist.skills[0].name).toBe('符箓');
                expect(maoshanDaoist.skills[0].type).toBe('passive');
                expect(maoshanDaoist.skills[0].description).toBe('防御力+1');
            });
        });

        describe('Geomancer (堪舆家)', () => {
            test('should have correct class data', () => {
                const geomancer = ClassData.geomancer;

                expect(geomancer.id).toBe('geomancer');
                expect(geomancer.name).toBe('堪舆家');
                expect(geomancer.desc).toBe('风水相地，趋吉避凶');
                expect(geomancer.stats.speed).toBe(2);
                expect(geomancer.stats.attack).toBe(2);
                expect(geomancer.stats.defense).toBe(2);
                expect(geomancer.stats.range).toBe(1);
            });

            test('should have active skill 风水术', () => {
                const geomancer = ClassData.geomancer;

                expect(geomancer.skills).toBeDefined();
                expect(geomancer.skills).toHaveLength(1);
                expect(geomancer.skills[0].name).toBe('风水术');
                expect(geomancer.skills[0].type).toBe('active');
                expect(geomancer.skills[0].description).toBe('每层一次：重投所有骰子');
                expect(geomancer.skills[0].cooldown).toBe('per_level');
            });
        });
    });

    describe('Class Selection Simulation', () => {
        test('should select default class by index', () => {
            const classes = ['swordMaster', 'xingtianDancer', 'maoshanDaoist', 'geomancer'];
            const selectedClassId = classes[state.ui.classSelectionIndex];
            const classData = ClassData[selectedClassId];

            expect(selectedClassId).toBe('swordMaster');
            expect(classData).toBeDefined();
            expect(classData.name).toBe('御剑师');
        });

        test('should apply class stats to player', () => {
            const classes = ['swordMaster', 'xingtianDancer', 'maoshanDaoist', 'geomancer'];
            const selectedClassId = classes[state.ui.classSelectionIndex];
            const classData = ClassData[selectedClassId];

            state.player.class = selectedClassId;
            state.player.baseSpeed = classData.stats.speed;
            state.player.baseAttack = classData.stats.attack;
            state.player.baseDefense = classData.stats.defense;
            state.player.baseRange = classData.stats.range;

            expect(state.player.class).toBe('swordMaster');
            expect(state.player.baseSpeed).toBe(2);
            expect(state.player.baseAttack).toBe(3);
            expect(state.player.baseDefense).toBe(1);
            expect(state.player.baseRange).toBe(2);
        });
    });

    describe('Stat Application Verification', () => {
        const testCases = [
            {
                classId: 'swordMaster',
                expected: { speed: 2, attack: 3, defense: 1, range: 2 }
            },
            {
                classId: 'xingtianDancer',
                expected: { speed: 3, attack: 4, defense: 1, range: 1 }
            },
            {
                classId: 'maoshanDaoist',
                expected: { speed: 2, attack: 2, defense: 2, range: 1 }
            },
            {
                classId: 'geomancer',
                expected: { speed: 2, attack: 2, defense: 2, range: 1 }
            }
        ];

        testCases.forEach(({ classId, expected }) => {
            describe(`Class: ${ClassData[classId].name}`, () => {
                test(`should apply correct stats`, () => {
                    const classData = ClassData[classId];

                    state.player.class = classId;
                    state.player.baseSpeed = classData.stats.speed;
                    state.player.baseAttack = classData.stats.attack;
                    state.player.baseDefense = classData.stats.defense;
                    state.player.baseRange = classData.stats.range;

                    expect(state.player.baseSpeed).toBe(expected.speed);
                    expect(state.player.baseAttack).toBe(expected.attack);
                    expect(state.player.baseDefense).toBe(expected.defense);
                    expect(state.player.baseRange).toBe(expected.range);
                });
            });
        });
    });
});
