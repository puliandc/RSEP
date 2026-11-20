import { GameConfig } from './GameConfig.js';

// Default per-frame timing (ms) tuned for turn-based tactical games (4-frame loops)
const ANIMATION_SPEEDS = {
    idle: 180,
    move: 120,
    attack: 130,
    hit: 110
};

const WHITE_KEY = {
    minBrightness: 240,
    maxDelta: 12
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

    createOffscreenCanvas(width, height) {
        let canvas = null;

        if (this.isWeChat) {
            if (typeof wx.createOffscreenCanvas === 'function') {
                canvas = wx.createOffscreenCanvas({ type: '2d', width, height });
            } else if (typeof wx.createCanvas === 'function') {
                canvas = wx.createCanvas();
            }
        } else if (typeof document !== 'undefined') {
            canvas = document.createElement('canvas');
        }

        if (!canvas) {
            return null;
        }

        canvas.width = width;
        canvas.height = height;
        return canvas;
    }

    shouldRemoveWhiteBackground(src) {
        if (!src || typeof src !== 'string') return false;
        const lower = src.toLowerCase();
        return lower.endsWith('.jpg') || lower.endsWith('.jpeg');
    }

    removeWhiteBackground(image, src) {
        if (!this.shouldRemoveWhiteBackground(src)) {
            return image;
        }

        const width = image.width || image.naturalWidth || 0;
        const height = image.height || image.naturalHeight || 0;
        if (width <= 0 || height <= 0) {
            return image;
        }

        const canvas = this.createOffscreenCanvas(width, height);
        if (!canvas) {
            return image;
        }

        const ctx = canvas.getContext && canvas.getContext('2d');
        if (!ctx || typeof ctx.getImageData !== 'function') {
            return image;
        }

        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(image, 0, 0, width, height);

        let imageData;
        try {
            imageData = ctx.getImageData(0, 0, width, height);
        } catch (error) {
            return image;
        }

        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];

            // 计算像素亮度
            const brightness = (r + g + b) / 3;
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const delta = max - min;

            // 如果是非常亮的灰色/白色
            if (brightness > 200 && delta < 30) {
                // 算法优化：根据接近纯白的程度计算透明度
                // 255 -> 0 (透明), 200 -> 255 (不透明)
                // 使用非线性映射增强边缘过渡
                let alpha = 255;
                if (brightness >= 250) {
                    alpha = 0;
                } else if (brightness > 200) {
                    // 200-250 之间进行平滑过渡
                    const normalized = (brightness - 200) / (250 - 200);
                    alpha = Math.floor(255 * (1 - Math.pow(normalized, 1.5)));
                }

                // 只有比原来更透明才覆盖（防止破坏原有透明度）
                if (alpha < data[i + 3]) {
                    data[i + 3] = alpha;
                }
            }
        }

        ctx.putImageData(imageData, 0, 0);
        return canvas;
    }

    async loadSpriteManifest(spriteManifest) {
        let sprites = spriteManifest && typeof spriteManifest === 'object'
            ? spriteManifest.sprites
            : null;

        // Support simple manifest format: { name, animations: { idle: [..] } }
        if (!sprites && spriteManifest && spriteManifest.animations && spriteManifest.name) {
            const basePath = spriteManifest.basePath || '';
            const buildPath = (filePath) => {
                if (!filePath) return filePath;
                if (!basePath) return filePath;
                return `${basePath}/${filePath}`;
            };

            const animations = {};
            for (const [animName, frames] of Object.entries(spriteManifest.animations)) {
                const normalizedFrames = [];
                if (Array.isArray(frames)) {
                    for (const frame of frames) {
                        if (typeof frame === 'string') {
                            normalizedFrames.push({ path: buildPath(frame) });
                        } else if (frame && typeof frame === 'object') {
                            const framePath = frame.path || frame.src;
                            if (framePath) {
                                normalizedFrames.push({ path: buildPath(framePath) });
                            }
                        }
                    }
                }

                animations[animName] = { frames: normalizedFrames };
            }

            sprites = {
                [spriteManifest.name]: {
                    animations
                }
            };
        }

        sprites = sprites || {};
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

            image.onload = () => {
                const processed = this.removeWhiteBackground(image, src);
                resolve(processed);
            };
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
            loop: options.loop !== undefined ? Boolean(options.loop) : isIdle,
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
