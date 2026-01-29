import { GameConfig } from './GameConfig.js';

const ANIMATION_SPEEDS = {
    idle: 200,
    move: 100,
    attack: 100,
    hit: 100
};

/**
 * SpriteAnimationManager
 *
 * Manages sprite-based animations for entities (player, monsters).
 * Loads sprite manifests, caches frames, and controls frame progression.
 * Uses delta time for frame timing, supporting different animation speeds.
 */
export class SpriteAnimationManager {
    constructor(eventBus) {
        this.eventBus = eventBus;
        this.animations = new Map();
        this.spriteCache = new Map();
        this.isWeChat = typeof wx !== 'undefined';
        this.lastUpdateTime = Date.now();
    }

    async loadSpriteManifest(spriteManifest) {
        const sprites = spriteManifest.sprites || {};
        const spriteIds = Object.keys(sprites);
        const total = spriteIds.length;

        if (this.eventBus) {
            this.eventBus.emit('SPRITE_LOADING_STARTED', { total });
        }

        for (const spriteId of spriteIds) {
            const sprite = sprites[spriteId];
            const animations = sprite.animations || {};
            const totalAnimations = Object.keys(animations).length;

            this.spriteCache.set(spriteId, new Map());

            for (const animName of Object.keys(animations)) {
                const animData = animations[animName];
                const frames = [];

                for (const frameData of animData.frames) {
                    const framePath = frameData.path || frameData.src;
                    try {
                        const image = await this.loadFrameImage(framePath);
                        frames.push(image);

                        if (this.eventBus) {
                            this.eventBus.emit('SPRITE_FRAME_LOADED', {
                                spriteId,
                                animationName: animName
                            });
                        }
                    } catch (error) {
                        console.error(`Failed to load frame ${framePath} for ${spriteId}:${animName}:`, error);
                    }
                }

                this.spriteCache.get(spriteId).set(animName, frames);

                if (this.eventBus) {
                    this.eventBus.emit('SPRITE_ANIMATION_LOADED', {
                        spriteId,
                        animationName: animName,
                        frameCount: frames.length
                    });
                }
            }

            if (this.eventBus) {
                this.eventBus.emit('SPRITE_LOADED', {
                    spriteId,
                    animationCount: totalAnimations
                });
            }
        }

        if (this.eventBus) {
            this.eventBus.emit('SPRITE_LOADING_COMPLETE', {
                loaded: this.spriteCache.size,
                total
            });
        }
    }

    /**
     * Load a single frame image (platform-aware)
     * @param {string} src - Image source path
     * @returns {Promise<Image|Object>} Loaded image
     */
    loadFrameImage(src) {
        return new Promise((resolve, reject) => {
            const image = this.isWeChat ? wx.createImage() : new Image();

            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error(`Failed to load image: ${src}`));

            image.src = src;
        });
    }

    getCurrentFrame(entityId, frameX, frameY) {
        const state = this.animations.get(entityId);

        if (!state) {
            return null;
        }

        const spriteCache = this.spriteCache.get(state.spriteId);
        if (!spriteCache) {
            return null;
        }

        const frames = spriteCache.get(state.animationName);
        if (!frames || frames.length === 0) {
            return null;
        }

        const frameIndex = state.currentFrameIndex;
        if (frameIndex < 0 || frameIndex >= frames.length) {
            return null;
        }

        const frame = frames[frameIndex];
        if (!frame) {
            return null;
        }

        state.renderX = Math.round(frameX);
        state.renderY = Math.round(frameY);

        return frame;
    }

    playAnimation(entityId, spriteId, animationName, options = {}) {
        const { duration, onEnd } = options;

        const spriteCache = this.spriteCache.get(spriteId);
        if (!spriteCache) {
            console.warn(`Sprite not found: ${spriteId}`);
            return false;
        }

        const frames = spriteCache.get(animationName);
        if (!frames || frames.length === 0) {
            console.warn(`Animation not found: ${spriteId}:${animationName}`);
            return false;
        }

        const animationSpeed = duration || ANIMATION_SPEEDS[animationName] || 200;

        const isIdle = animationName === 'idle';

        const state = {
            spriteId,
            animationName,
            frames,
            currentFrameIndex: 0,
            frameStartTime: Date.now(),
            animationSpeed,
            onEnd: onEnd || null,
            loop: isIdle,
            renderX: 0,
            renderY: 0
        };

        this.animations.set(entityId, state);

        if (this.eventBus) {
            this.eventBus.emit('ANIMATION_STARTED', {
                entityId,
                spriteId,
                animationName
            });
        }

        return true;
    }

    update() {
        const now = Date.now();
        const deltaTime = now - this.lastUpdateTime;
        this.lastUpdateTime = now;

        for (const [entityId, state] of this.animations.entries()) {
            const elapsed = now - state.frameStartTime;

            if (elapsed >= state.animationSpeed) {
                const totalFrames = state.frames.length;

                state.currentFrameIndex++;

                if (state.currentFrameIndex >= totalFrames) {
                    if (state.loop) {
                        state.currentFrameIndex = 0;
                        state.frameStartTime = now;
                    } else {
                        const animationName = state.animationName;

                        if (state.onEnd) {
                            state.onEnd();
                        }

                        if (this.eventBus) {
                            this.eventBus.emit('ANIMATION_ENDED', {
                                entityId,
                                spriteId: state.spriteId,
                                animationName
                            });
                        }

                        this.playAnimation(entityId, state.spriteId, 'idle');
                    }
                } else {
                    state.frameStartTime = now;
                }
            }
        }
    }

    stopAnimation(entityId) {
        const state = this.animations.get(entityId);

        if (!state) {
            return;
        }

        const spriteId = state.spriteId;

        this.playAnimation(entityId, spriteId, 'idle');
    }

    /**
     * Get all currently playing animations
     * @returns {Array} Array of {entityId, spriteId, animationName}
     */
    getActiveAnimations() {
        const activeAnimations = [];

        for (const [entityId, state] of this.animations.entries()) {
            activeAnimations.push({
                entityId,
                spriteId: state.spriteId,
                animationName: state.animationName,
                currentFrameIndex: state.currentFrameIndex,
                totalFrames: state.frames.length,
                loop: state.loop
            });
        }

        return activeAnimations;
    }

    /**
     * Clear all animations (e.g., on level reset)
     */
    clearAllAnimations() {
        this.animations.clear();
    }

    /**
     * Clear sprite cache (e.g., on game restart)
     */
    clearSpriteCache() {
        this.spriteCache.clear();
    }

    render(ctx) {
        for (const [entityId, state] of this.animations.entries()) {
            const spriteCache = this.spriteCache.get(state.spriteId);
            if (!spriteCache) {
                continue;
            }

            const frames = spriteCache.get(state.animationName);
            if (!frames || frames.length === 0) {
                continue;
            }

            const frameIndex = state.currentFrameIndex;
            if (frameIndex < 0 || frameIndex >= frames.length) {
                continue;
            }

            const frame = frames[frameIndex];
            if (!frame) {
                continue;
            }

            const x = state.renderX || 0;
            const y = state.renderY || 0;

            ctx.drawImage(frame, x, y, 100, 100);
        }
    }
}
