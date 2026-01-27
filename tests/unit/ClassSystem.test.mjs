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
            const classes = ['paladin', 'barbarian', 'ranger', 'wizard', 'rogue'];

            classes.forEach(classId => {
                expect(ClassData[classId]).toBeDefined();
            });
        });
    });

    describe('Class Definitions', () => {
        describe('Paladin (苦行僧)', () => {
            test('should have correct class data', () => {
                const paladin = ClassData.paladin;

                expect(paladin.id).toBe('paladin');
                expect(paladin.name).toBe('苦行僧');
                expect(paladin.desc).toBe('若有未用骰子，保留一颗至下回合');
                expect(paladin.stats.speed).toBe(2);
                expect(paladin.stats.attack).toBe(2);
                expect(paladin.stats.defense).toBe(2);
                expect(paladin.stats.range).toBe(1);
            });
        });

        describe('Barbarian (赤鬼)', () => {
            test('should have correct class data', () => {
                const barbarian = ClassData.barbarian;

                expect(barbarian.id).toBe('barbarian');
                expect(barbarian.name).toBe('赤鬼');
                expect(barbarian.desc).toBe('濒死(1HP)时，全部骰子重投一次');
                expect(barbarian.stats.speed).toBe(2);
                expect(barbarian.stats.attack).toBe(3);
                expect(barbarian.stats.defense).toBe(1);
                expect(barbarian.stats.range).toBe(1);
            });
        });

        describe('Ranger (巫女)', () => {
            test('should have correct class data', () => {
                const ranger = ClassData.ranger;

                expect(ranger.id).toBe('ranger');
                expect(ranger.name).toBe('巫女');
                expect(ranger.desc).toBe('可将骰子分配给射程');
                expect(ranger.stats.speed).toBe(2);
                expect(ranger.stats.attack).toBe(2);
                expect(ranger.stats.defense).toBe(1);
                expect(ranger.stats.range).toBe(2);
            });
        });

        describe('Wizard (阴阳师)', () => {
            test('should have correct class data', () => {
                const wizard = ClassData.wizard;

                expect(wizard.id).toBe('wizard');
                expect(wizard.name).toBe('阴阳师');
                expect(wizard.desc).toBe('每层一次：重投所有骰子');
                expect(wizard.stats.speed).toBe(2);
                expect(wizard.stats.attack).toBe(2);
                expect(wizard.stats.defense).toBe(1);
                expect(wizard.stats.range).toBe(1);
            });
        });

        describe('Rogue (影忍)', () => {
            test('should have correct class data', () => {
                const rogue = ClassData.rogue;

                expect(rogue.id).toBe('rogue');
                expect(rogue.name).toBe('影忍');
                expect(rogue.desc).toBe('每层一次：所有骰子点数+1');
                expect(rogue.stats.speed).toBe(3);
                expect(rogue.stats.attack).toBe(2);
                expect(rogue.stats.defense).toBe(1);
                expect(rogue.stats.range).toBe(1);
            });
        });
    });

    describe('Class Selection Simulation', () => {
        test('should select default class by index', () => {
            const classes = ['paladin', 'barbarian', 'ranger', 'wizard', 'rogue'];
            const selectedClassId = classes[state.ui.classSelectionIndex];
            const classData = ClassData[selectedClassId];

            expect(selectedClassId).toBe('paladin');
            expect(classData).toBeDefined();
            expect(classData.name).toBe('苦行僧');
        });

        test('should apply class stats to player', () => {
            const classes = ['paladin', 'barbarian', 'ranger', 'wizard', 'rogue'];
            const selectedClassId = classes[state.ui.classSelectionIndex];
            const classData = ClassData[selectedClassId];

            state.player.class = selectedClassId;
            state.player.baseSpeed = classData.stats.speed;
            state.player.baseAttack = classData.stats.attack;
            state.player.baseDefense = classData.stats.defense;
            state.player.baseRange = classData.stats.range;

            expect(state.player.class).toBe('paladin');
            expect(state.player.baseSpeed).toBe(2);
            expect(state.player.baseAttack).toBe(2);
            expect(state.player.baseDefense).toBe(2);
            expect(state.player.baseRange).toBe(1);
        });
    });

    describe('Stat Application Verification', () => {
        const testCases = [
            {
                classId: 'paladin',
                expected: { speed: 2, attack: 2, defense: 2, range: 1 }
            },
            {
                classId: 'barbarian',
                expected: { speed: 2, attack: 3, defense: 1, range: 1 }
            },
            {
                classId: 'ranger',
                expected: { speed: 2, attack: 2, defense: 1, range: 2 }
            },
            {
                classId: 'wizard',
                expected: { speed: 2, attack: 2, defense: 1, range: 1 }
            },
            {
                classId: 'rogue',
                expected: { speed: 3, attack: 2, defense: 1, range: 1 }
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
