// @vitest-environment node
import assert from 'node:assert/strict';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { EventBus } from '../../js/core/EventBus.js';
import { AnimationManager } from '../../js/AnimationManager.js';
import { SpriteAnimationManager } from '../../js/SpriteAnimationManager.js';
import { drawSprite } from '../../js/render/drawAsset.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { LevelData } from '../../js/levels/LevelData.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { CaseMonsters } from '../../js/monsters/CaseMonsters.js';
import Main from '../../js/main.js';

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

function *boards() {
    yield* LevelData;
    for (let id = 1; id <= 48; id++) {
        for (let floor = 1; floor <= 12; floor++) yield getCaseBoard(id, floor);
    }
    for (let id = 1; id <= 768; id++) yield getRiddle(id);
}

it('全图初始原地收剑，妖物动画跟随真实路径，耗时和预演落点不变', () => {
    let crosses = 0;
    let centers = 0;
    for (const level of boards()) {
        const bus = new EventBus();
        const state = {
            grid: level.gridSize, walls: level.walls, phase: 'monster_move',
            player: level.playerStart, monsters: level.monsters.map(m => ({ ...m }))
        };
        const rules = new TurnSystem(state, bus);
        // 只核对行走，结算由 768 道参考解回放覆盖。
        rules.executeMonsterAttack = () => {};
        const preview = rules._computeSimulatedMonsterPositions(state.player.x, state.player.y);
        const moves = [];
        bus.on('FX_ADD', event => { if (event.type === 'monster_move_step') moves.push(event); });
        rules.startMonsterMovement();
        for (const { monster, fromX, fromY, toX, toY } of preview) {
            if (fromX === toX && fromY === toY) continue;
            const move = moves.shift();
            assert.equal(move.duration, 220);
            let distance = Infinity;
            for (let i = 1; i < 12; i++) {
                move.updateCallback(i / 12);
                for (const wall of level.walls) {
                    distance = Math.min(distance, Math.max(
                        Math.abs(monster.visualX - wall.x), Math.abs(monster.visualY - wall.y)
                    ));
                }
            }
            // 两格的公共角允许斜走。只计棋子中心真正进入石障的情况。
            if (distance < 0.499) crosses++;
            if (distance < 0.001) centers++;
            move.onComplete();
            assert.equal(monster.x, toX);
            assert.equal(monster.y, toY);
        }
        assert.equal(moves.length, 0);
    }
    expect({ crosses, centers }).toEqual({ crosses: 0, centers: 0 });
});

it('第 2 案第 9 层白狐绕墙，蝎子先直后斜按 2:3 切分原来一次移动的时长', () => {
    const level = getCaseBoard(2, 9);
    const bus = new EventBus();
    const state = { ...level, grid: level.gridSize, player: level.playerStart, phase: 'monster_move' };
    const rules = new TurnSystem(state, bus);
    const [, fox, scorpion] = state.monsters;
    let move;
    bus.on('FX_ADD', event => { if (event.type === 'monster_move_step') move = event; });
    rules.startMonsterMovement();
    move.updateCallback(0.5);
    expect(fox).toMatchObject({ x: 0, y: 5, visualX: 1, visualY: 4 });
    move.onComplete();
    expect(fox).toMatchObject({ x: 0, y: 3 });
    move.updateCallback(2 / 5);
    expect(scorpion).toMatchObject({ x: 5, y: 5, visualX: 4, visualY: 5 });
});

function duel(defense = 2) {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const bus = new EventBus();
    const state = new GameState();
    const system = new TurnSystem(state, bus);
    const fx = state.animationManager = new AnimationManager(bus);
    const sprites = state.spriteAnimationManager = new SpriteAnimationManager(bus);
    const sounds = [];
    bus.on('AUDIO_SFX', ({ name }) => sounds.push(name));
    const hero = 'sword-master';
    Object.assign(state.player, { x: 2, y: 0, class: 'swordMaster', spriteId: hero, hp: 6 });
    Object.assign(state.turn, { range: 5, goldenBellTotal: defense, subjugationRemaining: 9 });
    state.phase = 'adventurer';
    state.grid = { rows: 6, cols: 6 };
    state.walls = [];
    const monster = { ...LevelData[0].monsters[0], x: 0, y: 0, hp: 4, spriteId: 'giant-scorpion', attack: 4 };
    state.monsters = [monster];
    for (const id of [hero, monster.spriteId]) {
        sprites.spriteCache.set(id, new Map(['idle', 'attack', 'hit'].map(key =>
            [key, Array.from({ length: 4 }, (_, i) => ({ name: key + i }))])));
    }
    return { state, system, sprites, fx, sounds, monster };
}

describe('合击与掷骰音画', () => {
    it.each([[2, 'player_hit', 4], [6, 'player_block', 6]])('护体 %i 时立刻反馈合击，下一次骰响错开但回合不变长', (def, impact, hp) => {
        const { state, system, sounds, sprites, monster } = duel(def);
        state.phase = 'monster_move';
        system.executeMonsterAttack();
        expect(sounds).toEqual([impact]);
        expect(sprites.getCurrentFrame(monster.id, 0, 0).name).toBe('attack2');
        expect(state.player.hp).toBe(hp);
        expect(state.rollEndTime).toBe(600);
        vi.setSystemTime(159);
        system.update();
        expect(sounds).toEqual([impact]);
        vi.setSystemTime(160);
        system.update();
        system.update();
        expect(sounds).toEqual([impact, 'dice_roll']);
        vi.setSystemTime(600);
        system.update();
        expect(state.phase).toBe('energy');
    });

    it.each(['暂停', '退战', '替换骰子', '严重掉帧'])('%s 后不补播过期掷骰声', why => {
        const { state, system, sounds } = duel();
        system.executeMonsterAttack();
        if (why === '退战') state.phase = 'title';
        if (why === '暂停') state.rollEndTime += 3000;
        if (why === '替换骰子') state.energyDice = [];
        vi.setSystemTime(why === '严重掉帧' ? 1000 : 185);
        system.update();
        expect(sounds).toEqual(['player_hit']);
    });

    it('首掷和没有妖物合击的回合仍然立刻响骰', () => {
        const { state, system, sounds } = duel();
        state.monsters = [];
        system.startTurn();
        system.executeMonsterAttack();
        expect(sounds).toEqual(['dice_roll', 'dice_roll']);
    });

    it('灯、纸、狐、石将的实击在首帧可见，各有形状且区别于预演虚线', () => {
        const { state, system, fx } = duel(20);
        state.monsters = Object.values(CaseMonsters).map((m, i) => ({
            ...m, id: 'm' + i, x: [0, 1, 2, 3][i], y: i === 2 ? 1 : 0
        }));
        system.executeMonsterAttack();
        const beams = fx.animations.filter(a => a.type === 'monster_beam');
        expect(beams.map(a => a.monsterType)).toEqual(Object.keys(CaseMonsters));
        const shapes = new Set();
        for (const beam of beams) {
            const ops = [];
            const ctx = new Proxy({}, {
                get(obj, key) { return obj[key] ?? ((...args) => ops.push([key, ...args])); }
            });
            fx.renderMonsterBeam(ctx, beam, 0);
            expect(ctx.globalAlpha).toBeGreaterThan(0);
            expect(ops.some(([name]) => name === 'setLineDash')).toBe(false);
            const geometry = ops.filter(([name]) => ['moveTo', 'lineTo', 'quadraticCurveTo', 'fillRect'].includes(name));
            expect(geometry.length).toBeGreaterThan(0);
            expect(geometry.every(([, ...args]) => args.every(Number.isInteger))).toBe(true);
            shapes.add(geometry.map(([name]) => name).join());
        }
        expect(shapes.size).toBe(4);
    });
});

it('向左飞剑命中时已出锋，坏帧仍在镜像内降级，后续攻击独立改向', () => {
    const { system, state, sprites, fx, sounds, monster } = duel();
    expect(system.attackMonster(monster)).toBe(true);
    vi.setSystemTime(180);
    fx.update();
    sprites.update();
    const peak = sprites.getCurrentFrame('player', 0, 0);
    expect(peak.name).toBe('attack2');
    expect(sounds).toEqual(['attack_sword', 'monster_hit']);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ctx = {
        save: vi.fn(), restore: vi.fn(), scale: vi.fn(), translate: vi.fn(),
        drawImage: vi.fn(image => { if (image === peak) throw new Error('evicted image'); })
    };
    expect(drawSprite(ctx, sprites, 'player', 77, 195, 96)).toBe(true);
    expect(ctx.scale).toHaveBeenCalledWith(-1, 1);
    expect(ctx.translate).toHaveBeenCalledWith(250, 0);
    expect(ctx.save).toHaveBeenCalledOnce();
    expect(ctx.restore).toHaveBeenCalledOnce();
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
    monster.x = state.player.x + 1;
    expect(system.attackMonster(monster)).toBe(true);
    expect(sprites.getCurrentFrame('player', 0, 0).name).toBe('attack2');
    expect(drawSprite(ctx, sprites, 'player', 77, 195, 96)).toBe(true);
    expect(ctx.scale).toHaveBeenCalledOnce();
});

it.each([30, 60, 120])('%i 帧下飞剑与精灵暂停 3 秒，在同一有效时间命中', rate => {
    const { state, system, sprites, fx, sounds, monster } = duel();
    const game = { gameState: state, spriteAnimationManager: sprites };
    system.attackMonster(monster);
    for (let frame = 1; frame / rate < 0.18; frame++) {
        const elapsed = Math.round(frame * 1000 / rate);
        vi.setSystemTime(elapsed + (elapsed > 100 ? 3000 : 0));
        fx.update();
        sprites.update();
        if (elapsed === 100) {
            game.hidden = true;
            Main.prototype.syncPause.call(game);
            vi.setSystemTime(3100);
            game.hidden = false;
            Main.prototype.syncPause.call(game);
        }
        expect(sounds).toEqual(['attack_sword']);
    }
    vi.setSystemTime(3000 + Math.round(Math.ceil(rate * 0.18) * 1000 / rate));
    fx.update();
    sprites.update();
    expect(sounds).toEqual(['attack_sword', 'monster_hit']);
    expect(sprites.getCurrentFrame('player', 0, 0).name).toBe('attack2');
});

it('纵向出手保持起势，不让原画向右射出第二束剑光，动作结束仍回待机', () => {
    const { state, system, sprites, fx, monster } = duel();
    Object.assign(monster, { x: state.player.x, y: 2 });
    expect(system.attackMonster(monster)).toBe(true);
    const [shot] = fx.animations;
    expect(shot.targetX).toBe(shot.x);
    expect(shot.targetY).toBeGreaterThan(shot.y);
    vi.setSystemTime(180);
    sprites.update();
    expect(sprites.getCurrentFrame('player', 0, 0).name).toBe('attack0');
    vi.setSystemTime(240);
    sprites.update();
    expect(sprites.getCurrentFrame('player', 0, 0).name).toBe('idle0');
});
