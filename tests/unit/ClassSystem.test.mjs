/**
 * Unit Tests: Class System & Enhanced Tactical Mechanics
 */

import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { ClassData } from '../../js/ClassSystem.js';
import { TurnSystem } from '../../js/TurnSystem.js';

describe('Class Selection & Sect Skills', () => {
    let state;
    let turnSystem;

    beforeEach(() => {
        state = new GameState();
        turnSystem = new TurnSystem(state);
    });

    afterEach(() => {
        state = null;
        turnSystem = null;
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

    describe('ClassData Availability & Core Stats', () => {
        const classes = ['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer'];

        test('should have all four Eastern folklore classes with portraits and skills', () => {
            classes.forEach(classId => {
                const c = ClassData[classId];
                expect(c).toBeDefined();
                expect(c.id).toBe(classId);
                expect(c.portraitKey).toBeTruthy();
                expect(c.stats).toEqual({ speed: 1, attack: 1, defense: 1, range: 2 });
                expect(c.skills).toHaveLength(1);
            });
        });

        test('should define distinct signature skills for all four classes', () => {
            expect(ClassData.swordMaster.skills[0].name).toBe('御剑术');
            expect(ClassData.xingtianWarrior.skills[0].name).toBe('干戚之舞');
            expect(ClassData.maoshanDaoist.skills[0].name).toBe('符箓');
            expect(ClassData.geomancer.skills[0].name).toBe('风水术');
        });
    });

    describe('Sect Skill Mechanics', () => {
        test('MaoshanDaoist can assign a die to range slot once per level and expand turn.range', () => {
            state.player.class = 'maoshanDaoist';
            state.player.baseSpeed = 1;
            state.player.baseAttack = 1;
            state.player.baseDefense = 1;
            state.player.baseRange = 2;
            state.phase = 'energy';
            state.energyDice = [
                { id: 'd1', value: 6, assignedTo: null },
                { id: 'd2', value: 5, assignedTo: null },
                { id: 'd3', value: 4, assignedTo: null }
            ];

            expect(turnSystem.assignDieToSlot('d1', 'range')).toBe(true);
            expect(turnSystem.assignDieToSlot('d2', 'subjugation')).toBe(true);
            expect(turnSystem.assignDieToSlot('d3', 'goldenBell')).toBe(true);
            expect(state.turn.range).toBe(8); // baseRange 2 + die 6

            expect(turnSystem.beginAdventurerPhase()).toBe(true);
            expect(state.phase).toBe('adventurer');
            expect(state.levelSkillUsed).toBe(true);
        });

        test('XingtianWarrior can reroll freely every turn at 1 HP and sacrifice 1 HP above 1 HP', () => {
            state.player.class = 'xingtianWarrior';
            state.player.hp = 4;
            state.phase = 'energy';
            state.energyDice = [
                { id: 'd1', value: 1, assignedTo: null },
                { id: 'd2', value: 1, assignedTo: null },
                { id: 'd3', value: 1, assignedTo: null }
            ];

            // Blood sacrifice reroll at HP > 1
            expect(turnSystem.useActiveSkill()).toBe(true);
            expect(state.player.hp).toBe(3);
            expect(state.levelSkillUsed).toBe(true);

            // At 1 HP, free reroll works even after levelSkillUsed is true
            state.player.hp = 1;
            state.phase = 'energy';
            state.turn.rerollUsed = false;
            expect(turnSystem.useActiveSkill()).toBe(true);
            expect(state.turn.rerollUsed).toBe(true);
        });

        test.each([
            ['idle', 3, null],
            ['idle', 4, null],
            ['idle', 7, null],
            ['cancelled', 3, null],
            ['cancelled', 4, null],
            ['cancelled', 7, null],
            ['armed', 3, 3],
            ['armed', 4, 4],
            ['armed', 7, 6]
        ])('SwordMaster %s with %i points carries %s', (choice, points, expected) => {
            state.player.class = 'swordMaster';
            state.player.baseAttack = 1;
            state.energyDice = [
                { id: 'd1', value: 1, assignedTo: 'footwork' },
                { id: 'd2', value: points - 1, assignedTo: 'subjugation' },
                { id: 'd3', value: 1, assignedTo: 'goldenBell' }
            ];

            if (choice !== 'idle') expect(turnSystem.useActiveSkill()).toBe(true);
            expect(turnSystem.beginAdventurerPhase()).toBe(true);
            if (choice === 'cancelled') expect(turnSystem.useActiveSkill()).toBe(true);
            expect(turnSystem.executeEndTurn()).toBe(true);

            const gold = state.energyDice.filter(d => d.isSaved);
            expect(gold.map(d => d.value)).toEqual(expected === null ? [] : [expected]);
            expect(state.levelSkillUsed).toBe(expected !== null);
            expect(state.stats.skillsUsed).toBe(expected === null ? 0 : 1);
            expect(state.swordMasterArmed).toBe(false);
        });
    });

    describe('Dijkstra Multi-Step Pathfinding & Threat Preview', () => {
        test('allocation shows the moves that committing the same dice will allow', () => {
            state.phase = 'energy';
            state.grid = { rows: 4, cols: 4 };
            state.player.x = 0;
            state.player.y = 0;
            state.player.baseSpeed = 1;
            state.walls = [{ x: 1, y: 0 }];
            state.energyDice = [
                { id: 'd1', value: 3, assignedTo: null },
                { id: 'd2', value: 2, assignedTo: 'subjugation' },
                { id: 'd3', value: 1, assignedTo: 'goldenBell' }
            ];
            turnSystem.assignDieToSlot('d1', 'footwork');
            const preview = turnSystem.allocationMoves;
            expect(preview).toContainEqual(expect.objectContaining({ x: 0, y: 2, cost: 4 }));
            expect(preview.some(t => t.x === 1 && t.y === 0)).toBe(false);
            expect(turnSystem.findPathTo(0, 2)).toBeNull();
            turnSystem.clearDieAssignment('d1');
            expect(turnSystem.allocationMoves).toEqual([]);
            turnSystem.assignDieToSlot('d1', 'footwork');
            turnSystem.beginAdventurerPhase();
            expect(turnSystem.getReachableTiles()).toEqual(preview);
        });

        test('a proposed landing is read-only, tracks swaps, and matches actual retaliation', () => {
            state.phase = 'energy';
            state.grid = { rows: 6, cols: 6 };
            state.player.x = 0;
            state.player.y = 5;
            state.player.hp = 6;
            state.player.baseSpeed = state.player.baseDefense = 1;
            state.walls = [{ x: 3, y: 1 }, { x: 1, y: 3 }, { x: 4, y: 3 }];
            state.monsters = [
                { id: 'a', x: 4, y: 0, hp: 2, attack: 4, speed: 5, range: 3 },
                { id: 'b', x: 5, y: 2, hp: 2, attack: 4, speed: 5, range: 3 }
            ];
            state.energyDice = [
                { id: 'd1', value: 6, assignedTo: 'footwork' },
                { id: 'd2', value: 3, assignedTo: 'subjugation' },
                { id: 'd3', value: 1, assignedTo: 'goldenBell' }
            ];
            turnSystem.recomputeAllocations();
            turnSystem.updateMonsterIntents();
            turnSystem.setLandingPreview({ x: 0, y: 2 });
            expect(state.player.y).toBe(5);
            expect(state.turn.footworkRemaining).toBe(7);
            turnSystem.assignOrSwapDie('d3', 'footwork');
            expect(turnSystem.plannedLanding).toBeNull();
            turnSystem.setLandingPreview({ x: 0, y: 4 });
            const damage = turnSystem.plannedLanding.threat.predictedDamage;
            expect(damage).toBe(0);
            expect(state.threatPreview.predictedDamage).toBe(1);
            turnSystem.beginAdventurerPhase();
            expect(turnSystem.plannedLanding).toBeNull();
            expect(turnSystem.spendFootwork(turnSystem.findPathTo(0, 4).cost)).toBe(true);
            state.player.y = 4;
            turnSystem.executeEndTurn();
            expect(state.player.hp).toBe(6 - damage);
        });

        test('getReachableTiles computes shortest multi-tile path around walls', () => {
            state.grid = { rows: 6, cols: 6 };
            state.walls = [{ x: 1, y: 0 }];
            state.monsters = [];
            state.player.x = 0;
            state.player.y = 0;
            state.phase = 'adventurer';
            state.turn.footworkRemaining = 6;

            const pathNode = turnSystem.findPathTo(2, 0);
            expect(pathNode).toBeTruthy();
            // Orthogonal detour via (0,1)->(1,1)->(2,0) costs 2 + 2 + 3 = 7 > 6, whereas diagonal (1,1)->(2,0) costs 3 + 3 = 6!
            expect(pathNode.cost).toBe(6);
            expect(pathNode.path.length).toBe(2);
        });

        test('calculateThreatPreview accurately predicts monster damage without mutating monster coords', () => {
            state.grid = { rows: 6, cols: 6 };
            state.walls = [];
            state.player.x = 0;
            state.player.y = 5;
            state.monsters = [
                { id: 'm1', name: '黑风蝎', hp: 2, attack: 2, defense: 3, speed: 6, range: 1, x: 0, y: 3 },
                { id: 'm2', name: '黑风蝎', hp: 2, attack: 2, defense: 3, speed: 6, range: 1, x: 2, y: 5 }
            ];
            state.turn.goldenBellTotal = 2;

            const preview = turnSystem.calculateThreatPreview();
            expect(preview.totalAttack).toBe(4);
            expect(preview.predictedDamage).toBe(2);
            // Original positions remain untouched
            expect(state.monsters[0].y).toBe(3);
            expect(state.monsters[1].x).toBe(2);
        });
    });
});
