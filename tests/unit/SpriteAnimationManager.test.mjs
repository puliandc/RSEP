/**
 * Unit Tests: SpriteAnimationManager
 * Tests for sprite-based animation system
 */

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { SpriteAnimationManager } from '../../js/SpriteAnimationManager.js';
import { createMockEventBus } from '../utils/test-helpers.mjs';

describe('SpriteAnimationManager', () => {
    let spriteManager;
    let mockEventBus;

    beforeEach(() => {
        mockEventBus = createMockEventBus();
        spriteManager = new SpriteAnimationManager(mockEventBus);
    });

    afterEach(() => {
        spriteManager = null;
        mockEventBus = null;
        vi.clearAllMocks();
    });

    describe('Constructor', () => {
        test('should initialize with eventBus', () => {
            expect(spriteManager.eventBus).toBe(mockEventBus);
        });

        test('should initialize animations as empty Map', () => {
            expect(spriteManager.animations).toBeInstanceOf(Map);
            expect(spriteManager.animations.size).toBe(0);
        });

        test('should initialize spriteCache as empty Map', () => {
            expect(spriteManager.spriteCache).toBeInstanceOf(Map);
            expect(spriteManager.spriteCache.size).toBe(0);
        });

        test('should detect platform correctly', () => {
            expect(spriteManager.isWeChat).toBe(typeof wx !== 'undefined');
        });

        test('should initialize lastUpdateTime', () => {
            expect(spriteManager.lastUpdateTime).toBeDefined();
            expect(typeof spriteManager.lastUpdateTime).toBe('number');
        });
    });

    describe('loadSpriteManifest', () => {
        const mockManifest = {
            sprites: {
                player: {
                    animations: {
                        idle: {
                            frames: [
                                { path: 'player_idle_0.png' },
                                { path: 'player_idle_1.png' },
                                { path: 'player_idle_2.png' }
                            ]
                        },
                        move: {
                            frames: [
                                { path: 'player_move_0.png' },
                                { path: 'player_move_1.png' }
                            ]
                        }
                    }
                },
                monster: {
                    animations: {
                        idle: {
                            frames: [
                                { path: 'monster_idle_0.png' }
                            ]
                        },
                        attack: {
                            frames: [
                                { path: 'monster_attack_0.png' },
                                { path: 'monster_attack_1.png' }
                            ]
                        }
                    }
                }
            }
        };

        test('should load sprite manifest and emit events', async () => {
            // Mock loadFrameImage to resolve with dummy images
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });

            await spriteManager.loadSpriteManifest(mockManifest);

            // Verify sprite cache
            expect(spriteManager.spriteCache.size).toBe(2);
            expect(spriteManager.spriteCache.has('player')).toBe(true);
            expect(spriteManager.spriteCache.has('monster')).toBe(true);

            // Verify animations loaded
            const playerCache = spriteManager.spriteCache.get('player');
            expect(playerCache.size).toBe(2);
            expect(playerCache.has('idle')).toBe(true);
            expect(playerCache.has('move')).toBe(true);

            const monsterCache = spriteManager.spriteCache.get('monster');
            expect(monsterCache.size).toBe(2);
            expect(monsterCache.has('idle')).toBe(true);
            expect(monsterCache.has('attack')).toBe(true);

            // Verify events emitted
            const events = mockEventBus.getEvents();
            expect(events.some(e => e.event === 'SPRITE_LOADING_STARTED')).toBe(true);
            expect(events.some(e => e.event === 'SPRITE_LOADING_COMPLETE')).toBe(true);
        });

        test('should load correct number of frames per animation', async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });

            await spriteManager.loadSpriteManifest(mockManifest);

            const playerIdleFrames = spriteManager.spriteCache.get('player').get('idle');
            expect(playerIdleFrames.length).toBe(3);

            const playerMoveFrames = spriteManager.spriteCache.get('player').get('move');
            expect(playerMoveFrames.length).toBe(2);

            const monsterIdleFrames = spriteManager.spriteCache.get('monster').get('idle');
            expect(monsterIdleFrames.length).toBe(1);
        });

        test('should emit SPRITE_LOADED events for each sprite', async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });

            await spriteManager.loadSpriteManifest(mockManifest);

            const spriteLoadedEvents = mockEventBus.getEvents('SPRITE_LOADED');
            expect(spriteLoadedEvents.length).toBe(2);

            expect(spriteLoadedEvents[0].data).toEqual(
                expect.objectContaining({ spriteId: 'player', animationCount: 2 })
            );
            expect(spriteLoadedEvents[1].data).toEqual(
                expect.objectContaining({ spriteId: 'monster', animationCount: 2 })
            );
        });

        test('should emit SPRITE_ANIMATION_LOADED events for each animation', async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });

            await spriteManager.loadSpriteManifest(mockManifest);

            const animLoadedEvents = mockEventBus.getEvents('SPRITE_ANIMATION_LOADED');
            expect(animLoadedEvents.length).toBe(4); // player.idle, player.move, monster.idle, monster.attack
        });

        test('should emit SPRITE_FRAME_LOADED events for each frame', async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });

            await spriteManager.loadSpriteManifest(mockManifest);

            const frameLoadedEvents = mockEventBus.getEvents('SPRITE_FRAME_LOADED');
            expect(frameLoadedEvents.length).toBe(8); // 3 + 2 + 1 + 2 frames
        });

        test('should handle empty manifest gracefully', async () => {
            await spriteManager.loadSpriteManifest({});

            expect(spriteManager.spriteCache.size).toBe(0);
        });

        test('should handle manifest with no sprites gracefully', async () => {
            await spriteManager.loadSpriteManifest({ sprites: {} });

            expect(spriteManager.spriteCache.size).toBe(0);
        });

        test('should handle frame loading errors gracefully', async () => {
            const manifestWithErrors = {
                sprites: {
                    player: {
                        animations: {
                            idle: {
                                frames: [
                                    { path: 'good.png' },
                                    { path: 'bad.png' }, // This will fail
                                    { path: 'good2.png' }
                                ]
                            }
                        }
                    }
                }
            };

            const loadSpy = vi.spyOn(spriteManager, 'loadFrameImage')
                .mockResolvedValueOnce({ width: 100, height: 100 })
                .mockRejectedValueOnce(new Error('Load failed'))
                .mockResolvedValueOnce({ width: 100, height: 100 });

            await spriteManager.loadSpriteManifest(manifestWithErrors);

            const frames = spriteManager.spriteCache.get('player').get('idle');
            expect(frames.length).toBe(2); // Only successfully loaded frames
            expect(loadSpy).toHaveBeenCalledTimes(3);
        });

        test('should emit SPRITE_LOADING_COMPLETE with correct counts', async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });

            await spriteManager.loadSpriteManifest(mockManifest);

            const completeEvents = mockEventBus.getEvents('SPRITE_LOADING_COMPLETE');
            expect(completeEvents.length).toBe(1);
            expect(completeEvents[0].data).toEqual({
                loaded: 2,
                total: 2
            });
        });
    });

    describe('playAnimation', () => {
        beforeEach(async () => {
            // Setup sprite cache with mock sprites
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: { frames: [{ path: 'idle.png' }] },
                            move: { frames: [{ path: 'move0.png' }, { path: 'move1.png' }] },
                            attack: { frames: [{ path: 'attack.png' }] },
                            hit: { frames: [{ path: 'hit.png' }] }
                        }
                    }
                }
            });
            mockEventBus.clear();
        });

        test('should start animation for valid sprite and animation', () => {
            const result = spriteManager.playAnimation('player1', 'player', 'idle');

            expect(result).toBe(true);
            expect(spriteManager.animations.size).toBe(1);

            const state = spriteManager.animations.get('player1');
            expect(state).toBeDefined();
            expect(state.spriteId).toBe('player');
            expect(state.animationName).toBe('idle');
            expect(state.currentFrameIndex).toBe(0);
            expect(state.frames).toHaveLength(1);
        });

        test('should emit ANIMATION_STARTED event', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');

            const events = mockEventBus.getEvents('ANIMATION_STARTED');
            expect(events.length).toBe(1);
            expect(events[0].data).toEqual({
                entityId: 'player1',
                spriteId: 'player',
                animationName: 'idle'
            });
        });

        test('should return false for non-existent sprite', () => {
            const result = spriteManager.playAnimation('player1', 'nonexistent', 'idle');

            expect(result).toBe(false);
            expect(spriteManager.animations.size).toBe(0);
        });

        test('should return false for non-existent animation', () => {
            const result = spriteManager.playAnimation('player1', 'player', 'nonexistent');

            expect(result).toBe(false);
            expect(spriteManager.animations.size).toBe(0);
        });

        test('should use correct animation speeds', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            let state = spriteManager.animations.get('player1');
            expect(state.animationSpeed).toBe(200); // idle speed

            spriteManager.playAnimation('player1', 'player', 'move');
            state = spriteManager.animations.get('player1');
            expect(state.animationSpeed).toBe(100); // move speed

            spriteManager.playAnimation('player1', 'player', 'attack');
            state = spriteManager.animations.get('player1');
            expect(state.animationSpeed).toBe(100); // attack speed

            spriteManager.playAnimation('player1', 'player', 'hit');
            state = spriteManager.animations.get('player1');
            expect(state.animationSpeed).toBe(100); // hit speed
        });

        test('should use custom duration when provided', () => {
            spriteManager.playAnimation('player1', 'player', 'idle', { duration: 500 });

            const state = spriteManager.animations.get('player1');
            expect(state.animationSpeed).toBe(500);
        });

        test('should set loop flag to true for idle animation', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');

            const state = spriteManager.animations.get('player1');
            expect(state.loop).toBe(true);
        });

        test('should set loop flag to false for non-idle animations', () => {
            spriteManager.playAnimation('player1', 'player', 'move');

            const state = spriteManager.animations.get('player1');
            expect(state.loop).toBe(false);
        });

        test('should store onEnd callback when provided', () => {
            const onEndCallback = vi.fn();
            spriteManager.playAnimation('player1', 'player', 'attack', { onEnd: onEndCallback });

            const state = spriteManager.animations.get('player1');
            expect(state.onEnd).toBe(onEndCallback);
        });

        test('should support multiple entities with different animations', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.playAnimation('player2', 'player', 'move');

            expect(spriteManager.animations.size).toBe(2);

            const state1 = spriteManager.animations.get('player1');
            expect(state1.animationName).toBe('idle');

            const state2 = spriteManager.animations.get('player2');
            expect(state2.animationName).toBe('move');
        });

        test('should overwrite existing animation for same entity', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            expect(spriteManager.animations.size).toBe(1);

            spriteManager.playAnimation('player1', 'player', 'move');
            expect(spriteManager.animations.size).toBe(1);

            const state = spriteManager.animations.get('player1');
            expect(state.animationName).toBe('move');
        });
    });

    describe('update', () => {
        beforeEach(async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: {
                                frames: [
                                    { path: 'idle0.png' },
                                    { path: 'idle1.png' },
                                    { path: 'idle2.png' }
                                ]
                            },
                            move: {
                                frames: [
                                    { path: 'move0.png' },
                                    { path: 'move1.png' }
                                ]
                            }
                        }
                    }
                }
            });
            mockEventBus.clear();
        });

        test('should not advance frames if elapsed time is less than animation speed', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            const state = spriteManager.animations.get('player1');
            const initialFrameIndex = state.currentFrameIndex;

            // Update immediately (no time passed)
            spriteManager.update();

            expect(state.currentFrameIndex).toBe(initialFrameIndex);
        });

        test('should advance frames after animation speed elapsed', () => {
            spriteManager.playAnimation('player1', 'player', 'move');
            const state = spriteManager.animations.get('player1');

            // Force time to pass
            state.frameStartTime = Date.now() - 150; // > 100ms (move speed)
            spriteManager.update();

            expect(state.currentFrameIndex).toBe(1);
        });

        test('should loop idle animation', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            const state = spriteManager.animations.get('player1');

            // Advance through all frames (3 frames total)
            // update() only advances one frame per call, so call it 3 times
            for (let i = 0; i < 3; i++) {
                state.frameStartTime = Date.now() - 250;
                spriteManager.update();
            }

            expect(state.currentFrameIndex).toBe(0); // Looped back to start
        });

        test('should auto-switch to idle for non-looping animations', () => {
            const onEndCallback = vi.fn();
            spriteManager.playAnimation('player1', 'player', 'move', { onEnd: onEndCallback });
            const state = spriteManager.animations.get('player1');

            // Advance through all frames (2 frames total)
            // update() only advances one frame per call, so call it twice
            for (let i = 0; i < 2; i++) {
                state.frameStartTime = Date.now() - 150;
                spriteManager.update();
            }

            // Should now be in idle animation
            const newState = spriteManager.animations.get('player1');
            expect(newState.animationName).toBe('idle');
            expect(onEndCallback).toHaveBeenCalled();
        });

        test('should emit ANIMATION_ENDED for non-looping animations', () => {
            spriteManager.playAnimation('player1', 'player', 'move');
            const state = spriteManager.animations.get('player1');

            // Advance through all frames (2 frames total)
            for (let i = 0; i < 2; i++) {
                state.frameStartTime = Date.now() - 150;
                spriteManager.update();
            }

            const events = mockEventBus.getEvents('ANIMATION_ENDED');
            expect(events.length).toBe(1);
            expect(events[0].data).toEqual({
                entityId: 'player1',
                spriteId: 'player',
                animationName: 'move'
            });
        });

        test('should update multiple entities simultaneously', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.playAnimation('player2', 'player', 'move');

            const state1 = spriteManager.animations.get('player1');
            const state2 = spriteManager.animations.get('player2');

            state1.frameStartTime = Date.now() - 250;
            state2.frameStartTime = Date.now() - 150;

            spriteManager.update();

            expect(state1.currentFrameIndex).toBe(1); // idle advanced once
            expect(state2.currentFrameIndex).toBe(1); // move advanced once
        });

        test('should update lastUpdateTime', () => {
            const beforeTime = spriteManager.lastUpdateTime;
            spriteManager.update();
            const afterTime = spriteManager.lastUpdateTime;

            expect(afterTime).toBeGreaterThanOrEqual(beforeTime);
        });
    });

    describe('getCurrentFrame', () => {
        beforeEach(async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: {
                                frames: [
                                    { path: 'frame0.png' },
                                    { path: 'frame1.png' }
                                ]
                            }
                        }
                    }
                }
            });
        });

        test('should return current frame for active animation', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');

            const frame = spriteManager.getCurrentFrame('player1', 100, 200);

            expect(frame).toBeDefined();
            expect(frame.width).toBe(100);
            expect(frame.height).toBe(100);
        });

        test('should store render coordinates', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.getCurrentFrame('player1', 123, 456);

            const state = spriteManager.animations.get('player1');
            expect(state.renderX).toBe(123);
            expect(state.renderY).toBe(456);
        });

        test('should round render coordinates', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.getCurrentFrame('player1', 123.7, 456.4);

            const state = spriteManager.animations.get('player1');
            expect(state.renderX).toBe(124);
            expect(state.renderY).toBe(456);
        });

        test('should return null for non-existent entity', () => {
            const frame = spriteManager.getCurrentFrame('nonexistent', 100, 200);

            expect(frame).toBeNull();
        });

        test('should return null for non-existent sprite', () => {
            // Remove sprite cache
            spriteManager.spriteCache.delete('player');

            spriteManager.playAnimation('player1', 'player', 'idle');
            const frame = spriteManager.getCurrentFrame('player1', 100, 200);

            expect(frame).toBeNull();
        });

        test('should return null for non-existent animation', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');

            // Delete animation from cache
            spriteManager.spriteCache.get('player').delete('idle');

            const frame = spriteManager.getCurrentFrame('player1', 100, 200);

            expect(frame).toBeNull();
        });

        test('should return null for empty frames array', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');

            // Clear frames
            spriteManager.spriteCache.get('player').get('idle').length = 0;

            const frame = spriteManager.getCurrentFrame('player1', 100, 200);

            expect(frame).toBeNull();
        });

        test('should return null for invalid frame index', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');

            // Set invalid frame index
            spriteManager.animations.get('player1').currentFrameIndex = -1;

            const frame = spriteManager.getCurrentFrame('player1', 100, 200);

            expect(frame).toBeNull();
        });

        test('should return null for frame out of bounds', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');

            // Set frame index beyond array bounds
            spriteManager.animations.get('player1').currentFrameIndex = 10;

            const frame = spriteManager.getCurrentFrame('player1', 100, 200);

            expect(frame).toBeNull();
        });
    });

    describe('stopAnimation', () => {
        beforeEach(async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: { frames: [{ path: 'idle.png' }] },
                            move: { frames: [{ path: 'move.png' }] }
                        }
                    }
                }
            });
            mockEventBus.clear();
        });

        test('should stop animation and switch to idle', () => {
            spriteManager.playAnimation('player1', 'player', 'move');
            expect(spriteManager.animations.get('player1').animationName).toBe('move');

            spriteManager.stopAnimation('player1');

            expect(spriteManager.animations.get('player1').animationName).toBe('idle');
        });

        test('should handle non-existent entity gracefully', () => {
            expect(() => {
                spriteManager.stopAnimation('nonexistent');
            }).not.toThrow();
        });

        test('should remain in idle if already in idle', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');

            spriteManager.stopAnimation('player1');

            expect(spriteManager.animations.get('player1').animationName).toBe('idle');
        });
    });

    describe('getActiveAnimations', () => {
        beforeEach(async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: { frames: [{ path: 'idle.png' }] },
                            move: { frames: [{ path: 'move.png' }, { path: 'move2.png' }] }
                        }
                    }
                }
            });
        });

        test('should return empty array when no animations active', () => {
            const active = spriteManager.getActiveAnimations();

            expect(active).toEqual([]);
        });

        test('should return single active animation', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');

            const active = spriteManager.getActiveAnimations();

            expect(active.length).toBe(1);
            expect(active[0]).toEqual({
                entityId: 'player1',
                spriteId: 'player',
                animationName: 'idle',
                currentFrameIndex: 0,
                totalFrames: 1,
                loop: true
            });
        });

        test('should return multiple active animations', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.playAnimation('player2', 'player', 'move');

            const active = spriteManager.getActiveAnimations();

            expect(active.length).toBe(2);
            expect(active[0].entityId).toBe('player1');
            expect(active[1].entityId).toBe('player2');
        });

        test('should include correct frame count', () => {
            spriteManager.playAnimation('player1', 'player', 'move');

            const active = spriteManager.getActiveAnimations();

            expect(active[0].totalFrames).toBe(2);
        });

        test('should reflect current frame index', () => {
            spriteManager.playAnimation('player1', 'player', 'move');
            const state = spriteManager.animations.get('player1');
            state.currentFrameIndex = 1;

            const active = spriteManager.getActiveAnimations();

            expect(active[0].currentFrameIndex).toBe(1);
        });

        test('should reflect loop status correctly', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.playAnimation('player2', 'player', 'move');

            const active = spriteManager.getActiveAnimations();

            expect(active[0].loop).toBe(true); // idle loops
            expect(active[1].loop).toBe(false); // move does not loop
        });
    });

    describe('clearAllAnimations', () => {
        beforeEach(async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: { frames: [{ path: 'idle.png' }] }
                        }
                    }
                }
            });
        });

        test('should clear all active animations', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.playAnimation('player2', 'player', 'idle');
            expect(spriteManager.animations.size).toBe(2);

            spriteManager.clearAllAnimations();

            expect(spriteManager.animations.size).toBe(0);
        });

        test('should handle empty animations gracefully', () => {
            expect(() => {
                spriteManager.clearAllAnimations();
            }).not.toThrow();
            expect(spriteManager.animations.size).toBe(0);
        });
    });

    describe('clearSpriteCache', () => {
        beforeEach(async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: { frames: [{ path: 'idle.png' }] }
                        }
                    }
                }
            });
        });

        test('should clear sprite cache', () => {
            expect(spriteManager.spriteCache.size).toBe(1);

            spriteManager.clearSpriteCache();

            expect(spriteManager.spriteCache.size).toBe(0);
        });

        test('should handle empty cache gracefully', () => {
            spriteManager.clearSpriteCache();
            expect(spriteManager.spriteCache.size).toBe(0);

            expect(() => {
                spriteManager.clearSpriteCache();
            }).not.toThrow();
        });
    });

    describe('render', () => {
        beforeEach(async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: {
                                frames: [
                                    { path: 'frame0.png' },
                                    { path: 'frame1.png' }
                                ]
                            }
                        }
                    }
                }
            });
        });

        test('should draw active animations to canvas', () => {
            const mockCtx = {
                drawImage: vi.fn()
            };

            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.getCurrentFrame('player1', 100, 200);

            spriteManager.render(mockCtx);

            expect(mockCtx.drawImage).toHaveBeenCalledWith(
                expect.any(Object),
                100,
                200,
                100,
                100
            );
        });

        test('should draw multiple animations', () => {
            const mockCtx = {
                drawImage: vi.fn()
            };

            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.getCurrentFrame('player1', 100, 200);

            spriteManager.playAnimation('player2', 'player', 'idle');
            spriteManager.getCurrentFrame('player2', 300, 400);

            spriteManager.render(mockCtx);

            expect(mockCtx.drawImage).toHaveBeenCalledTimes(2);
        });

        test('should use renderX and renderY coordinates', () => {
            const mockCtx = {
                drawImage: vi.fn()
            };

            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.getCurrentFrame('player1', 50, 75);

            spriteManager.render(mockCtx);

            expect(mockCtx.drawImage).toHaveBeenCalledWith(
                expect.any(Object),
                50,
                75,
                100,
                100
            );
        });

        test('should skip rendering when sprite cache missing', () => {
            const mockCtx = {
                drawImage: vi.fn()
            };

            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.spriteCache.delete('player');

            spriteManager.render(mockCtx);

            expect(mockCtx.drawImage).not.toHaveBeenCalled();
        });

        test('should skip rendering when animation frames empty', () => {
            const mockCtx = {
                drawImage: vi.fn()
            };

            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.spriteCache.get('player').get('idle').length = 0;

            spriteManager.render(mockCtx);

            expect(mockCtx.drawImage).not.toHaveBeenCalled();
        });

        test('should skip rendering when frame index out of bounds', () => {
            const mockCtx = {
                drawImage: vi.fn()
            };

            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.animations.get('player1').currentFrameIndex = 10;

            spriteManager.render(mockCtx);

            expect(mockCtx.drawImage).not.toHaveBeenCalled();
        });

        test('should skip rendering when frame is null', () => {
            const mockCtx = {
                drawImage: vi.fn()
            };

            spriteManager.playAnimation('player1', 'player', 'idle');
            spriteManager.spriteCache.get('player').get('idle')[0] = null;

            spriteManager.render(mockCtx);

            expect(mockCtx.drawImage).not.toHaveBeenCalled();
        });

        test('should use default coordinates when renderX/renderY not set', () => {
            const mockCtx = {
                drawImage: vi.fn()
            };

            spriteManager.playAnimation('player1', 'player', 'idle');
            // Don't call getCurrentFrame, so renderX/renderY won't be set

            spriteManager.render(mockCtx);

            expect(mockCtx.drawImage).toHaveBeenCalledWith(
                expect.any(Object),
                0,
                0,
                100,
                100
            );
        });
    });

    describe('Frame Progression Timing', () => {
        beforeEach(async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: {
                                frames: [
                                    { path: 'idle0.png' },
                                    { path: 'idle1.png' },
                                    { path: 'idle2.png' }
                                ]
                            },
                            move: {
                                frames: [
                                    { path: 'move0.png' },
                                    { path: 'move1.png' }
                                ]
                            }
                        }
                    }
                }
            });
        });

        test('should advance idle frame after 200ms', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            const state = spriteManager.animations.get('player1');

            // Advance time by 200ms
            state.frameStartTime = Date.now() - 200;
            spriteManager.update();

            expect(state.currentFrameIndex).toBe(1);
        });

        test('should advance move frame after 100ms', () => {
            spriteManager.playAnimation('player1', 'player', 'move');
            const state = spriteManager.animations.get('player1');

            // Advance time by 100ms
            state.frameStartTime = Date.now() - 100;
            spriteManager.update();

            expect(state.currentFrameIndex).toBe(1);
        });

        test('should not advance idle frame before 200ms', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            const state = spriteManager.animations.get('player1');

            // Advance time by only 150ms (less than 200ms)
            state.frameStartTime = Date.now() - 150;
            spriteManager.update();

            expect(state.currentFrameIndex).toBe(0);
        });

        test('should not advance move frame before 100ms', () => {
            spriteManager.playAnimation('player1', 'player', 'move');
            const state = spriteManager.animations.get('player1');

            // Advance time by only 50ms (less than 100ms)
            state.frameStartTime = Date.now() - 50;
            spriteManager.update();

            expect(state.currentFrameIndex).toBe(0);
        });

        test('should handle custom animation speed', () => {
            spriteManager.playAnimation('player1', 'player', 'idle', { duration: 300 });
            const state = spriteManager.animations.get('player1');

            // Advance time by 300ms (custom speed)
            state.frameStartTime = Date.now() - 300;
            spriteManager.update();

            expect(state.currentFrameIndex).toBe(1);
        });
    });

    describe('Animation State Transitions', () => {
        beforeEach(async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: { frames: [{ path: 'idle.png' }] },
                            move: { frames: [{ path: 'move.png' }, { path: 'move2.png' }] },
                            attack: { frames: [{ path: 'attack.png' }] },
                            hit: { frames: [{ path: 'hit.png' }] }
                        }
                    }
                }
            });
            mockEventBus.clear();
        });

        test('should transition from idle to move', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            expect(spriteManager.animations.get('player1').animationName).toBe('idle');

            spriteManager.playAnimation('player1', 'player', 'move');
            expect(spriteManager.animations.get('player1').animationName).toBe('move');
        });

        test('should transition from move to attack', () => {
            spriteManager.playAnimation('player1', 'player', 'move');
            expect(spriteManager.animations.get('player1').animationName).toBe('move');

            spriteManager.playAnimation('player1', 'player', 'attack');
            expect(spriteManager.animations.get('player1').animationName).toBe('attack');
        });

        test('should auto-transition from move to idle after completion', () => {
            const onEndCallback = vi.fn();
            spriteManager.playAnimation('player1', 'player', 'move', { onEnd: onEndCallback });
            const state = spriteManager.animations.get('player1');

            // Advance through all frames (2 frames total)
            for (let i = 0; i < 2; i++) {
                state.frameStartTime = Date.now() - 150;
                spriteManager.update();
            }

            const newState = spriteManager.animations.get('player1');
            expect(newState.animationName).toBe('idle');
            expect(onEndCallback).toHaveBeenCalled();
        });

        test('should emit ANIMATION_STARTED on transition', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            mockEventBus.clear();

            spriteManager.playAnimation('player1', 'player', 'move');

            const events = mockEventBus.getEvents('ANIMATION_STARTED');
            expect(events.length).toBe(1);
            expect(events[0].data.animationName).toBe('move');
        });

        test('should maintain animation speed after transition', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            let state = spriteManager.animations.get('player1');
            expect(state.animationSpeed).toBe(200);

            spriteManager.playAnimation('player1', 'player', 'move');
            state = spriteManager.animations.get('player1');
            expect(state.animationSpeed).toBe(100);
        });

        test('should maintain loop status after transition', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            let state = spriteManager.animations.get('player1');
            expect(state.loop).toBe(true);

            spriteManager.playAnimation('player1', 'player', 'attack');
            state = spriteManager.animations.get('player1');
            expect(state.loop).toBe(false);
        });
    });

    describe('Error Handling', () => {
        beforeEach(async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: { frames: [{ path: 'idle.png' }] }
                        }
                    }
                }
            });
        });

        test('should handle invalid entity ID gracefully', () => {
            expect(() => {
                spriteManager.getCurrentFrame('invalid', 100, 200);
            }).not.toThrow();
        });

        test('should handle playAnimation with missing sprite', () => {
            const result = spriteManager.playAnimation('player1', 'missing', 'idle');

            expect(result).toBe(false);
            expect(spriteManager.animations.size).toBe(0);
        });

        test('should handle playAnimation with missing animation', () => {
            const result = spriteManager.playAnimation('player1', 'player', 'missing');

            expect(result).toBe(false);
            expect(spriteManager.animations.size).toBe(0);
        });

        test('should handle stopAnimation with missing entity', () => {
            expect(() => {
                spriteManager.stopAnimation('nonexistent');
            }).not.toThrow();
        });

        test('should handle getCurrentFrame with missing entity', () => {
            const frame = spriteManager.getCurrentFrame('nonexistent', 100, 200);

            expect(frame).toBeNull();
        });

        test('should handle render with no animations', () => {
            const mockCtx = {
                drawImage: vi.fn()
            };

            expect(() => {
                spriteManager.render(mockCtx);
            }).not.toThrow();
            expect(mockCtx.drawImage).not.toHaveBeenCalled();
        });
    });

    describe('Event Emission', () => {
        beforeEach(async () => {
            vi.spyOn(spriteManager, 'loadFrameImage').mockResolvedValue({ width: 100, height: 100 });
            await spriteManager.loadSpriteManifest({
                sprites: {
                    player: {
                        animations: {
                            idle: { frames: [{ path: 'idle.png' }] },
                            move: { frames: [{ path: 'move.png' }, { path: 'move2.png' }] }
                        }
                    }
                }
            });
            mockEventBus.clear();
        });

        test('should not emit events when eventBus is null', () => {
            const noEventBusManager = new SpriteAnimationManager(null);

            expect(() => {
                noEventBusManager.playAnimation('player1', 'player', 'idle');
            }).not.toThrow();
        });

        test('should emit correct event data for ANIMATION_STARTED', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');

            const events = mockEventBus.getEvents('ANIMATION_STARTED');
            expect(events[0].data).toEqual({
                entityId: 'player1',
                spriteId: 'player',
                animationName: 'idle'
            });
        });

        test('should emit correct event data for ANIMATION_ENDED', () => {
            spriteManager.playAnimation('player1', 'player', 'move');
            const state = spriteManager.animations.get('player1');

            // Advance through all frames (2 frames total)
            for (let i = 0; i < 2; i++) {
                state.frameStartTime = Date.now() - 150;
                spriteManager.update();
            }

            const events = mockEventBus.getEvents('ANIMATION_ENDED');
            expect(events[0].data).toEqual({
                entityId: 'player1',
                spriteId: 'player',
                animationName: 'move'
            });
        });

        test('should not emit ANIMATION_ENDED for looping animations', () => {
            spriteManager.playAnimation('player1', 'player', 'idle');
            const state = spriteManager.animations.get('player1');
            state.frameStartTime = Date.now() - 700;
            spriteManager.update();

            const events = mockEventBus.getEvents('ANIMATION_ENDED');
            expect(events.length).toBe(0);
        });
    });
});
