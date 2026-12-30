// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { GameState } from '../../js/GameState.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { EventBus } from '../../js/core/EventBus.js';
import { AnimationManager } from '../../js/AnimationManager.js';
import { setupLevel } from '../utils/test-helpers.mjs';

function battle(distance = 2, hp = 1) {
    vi.useFakeTimers();
    const state = new GameState();
    const bus = new EventBus();
    const sounds = [];
    const system = new TurnSystem(state, bus);
    const manager = state.animationManager = new AnimationManager(bus);
    setupLevel(state, 1);
    state.phase = 'adventurer';
    Object.assign(state.player, { class: 'swordMaster', x: 0, y: 0 });
    Object.assign(state.turn, { range: 3, subjugationRemaining: 8 });
    const monster = { ...state.monsters[0], hp, x: distance, y: 0 };
    state.monsters = [monster];
    bus.on('AUDIO_SFX', event => sounds.push(event.name));
    expect(system.attackMonster(monster)).toBe(true);
    return { state, system, monster, manager, sounds };
}

afterEach(() => vi.useRealTimers());

it('飞剑命中时才响起斩灭声并溅墨，暂停期间不先响，逻辑伤害即时生效', () => {
    const { state, monster, manager, sounds } = battle();
    expect(monster.hp).toBe(0);
    expect(state.stats.monstersSlain).toBe(1);
    expect(manager.animations.map(a => a.type)).toEqual(['projectile']);
    vi.advanceTimersByTime(5000);
    expect(sounds).toEqual(['attack_sword']);
    manager.animations[0].startTime += 5000;
    vi.advanceTimersByTime(180);
    manager.update();
    expect(sounds).toEqual(['attack_sword', 'monster_kill']);
    expect(manager.animations.map(a => a.type)).toEqual(['slash', 'burst', 'text', 'ink_dissolve']);
});

it('换层清场后没有迟到的声音或特效', () => {
    const { manager, sounds } = battle();
    manager.clear();
    vi.advanceTimersByTime(200);
    manager.update();
    expect(sounds).toEqual(['attack_sword']);
    expect(manager.animations).toHaveLength(0);
});

it('近战立即命中，远程连斩只结算一次击杀', () => {
    expect(battle(1).sounds).toEqual(['attack_sword', 'monster_kill']);
    const { manager, system, sounds, state, monster } = battle(3, 2);
    expect(system.attackMonster(monster)).toBe(true);
    vi.advanceTimersByTime(180);
    manager.update();
    expect(state.stats.monstersSlain).toBe(1);
    expect(sounds).toEqual(['attack_sword', 'attack_sword', 'monster_hit', 'monster_kill']);
});
