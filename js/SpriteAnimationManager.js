import { isWeChatGame } from './Platform.js';
import { ImageLoader } from './ImageLoader.js';
import { CLASS_SPRITE_MAP, MONSTER_SPRITE_MAP, spriteManifest } from './AssetManifests.js';
import { drawSprite, lostImage, watchAsset } from './render/drawAsset.js';
import { markRawFrame, prepareSpritePixels } from './render/SpritePixels.js';

// Default per-frame timing (ms) tuned for turn-based tactical games (4-frame loops)
const ANIMATION_SPEEDS = {
    idle: 180,
    move: 120,
    attack: 130,
    hit: 110
};
const SPRITE_CONCURRENCY = 3;
const heroes = Object.values(CLASS_SPRITE_MAP);
const enemies = Object.values(MONSTER_SPRITE_MAP);

function usable(image) {
    return image && !lostImage(image);
}

/**
 * SpriteAnimationManager
 *
 * Manages sprite-based animations for entities (player, monsters).
 * Loads sprite manifests, caches frames, and controls frame progression.
 * Uses delta time for frame timing, supporting different animation speeds.
 */
export class SpriteAnimationManager {
    constructor(eventBus, imageLoader = new ImageLoader(eventBus)) {
        this.eventBus = eventBus;
        this.imageLoader = imageLoader;
        this.animations = new Map();
        this.spriteCache = new Map();
        this.resources = new Map();
        this.wanted = new Map();
        this.waiting = [];
        this.loading = 0;
        this.isWeChat = isWeChatGame();
        this.lastUpdateTime = Date.now();
    }

    createOffscreenCanvas(width, height) {
        let canvas = null;

        if (this.isWeChat) {
            if (typeof wx.createOffscreenCanvas === 'function') {
                canvas = wx.createOffscreenCanvas({ type: '2d', width, height });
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

    prepareFrame(image, src) {
        const sprite = src.startsWith('assets/sprites/') && src.endsWith('.png');
        if (!sprite && !/\.jpe?g$/i.test(src)) return image;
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

        if (sprite) prepareSpritePixels(imageData, src);
        else this.removeWhiteBackground(imageData.data);
        ctx.putImageData(imageData, 0, 0);
        if (this.imageLoader.drawLoss) watchAsset(canvas, this.imageLoader.drawLoss);
        return canvas;
    }

    removeWhiteBackground(data) {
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
    }

    async loadSpriteManifest(manifest) {
        // 支持单个清单、清单数组和旧版 { sprites: { ... } }。
        const sprites = new Map();
        for (const item of Array.isArray(manifest) ? manifest : [manifest]) {
            if (item?.name && item.animations) {
                sprites.set(item.name, item);
            } else {
                for (const [id, sprite] of Object.entries(item?.sprites || {})) {
                    sprites.set(id, sprite);
                }
            }
        }

        return this.loadBatch(sprites);
    }

    // 选派可随时划到另一门派，却不会演示受击。图鉴只展示待机，不覆盖底下的战场。
    prepareSprites({ selected, player, monsters = [], bestiary } = {}) {
        const sprites = new Map();
        const add = (type, name, actions) => {
            if (sprites.has(name)) return;
            const sprite = spriteManifest(type, name);
            if (actions) {
                const { idle, move, attack } = sprite.animations;
                sprite.animations = actions === 'showcase' ? { idle, move, attack } : { idle };
            }
            sprites.set(name, sprite);
        };
        if (heroes.includes(player)) add('adventurer', player);
        for (const id of monsters) if (enemies.includes(id)) add('monster', id);
        if (heroes.includes(selected)) {
            add('adventurer', selected, 'showcase');
            for (const id of heroes) add('adventurer', id, 'showcase');
        }
        if (bestiary) for (const id of enemies) add('monster', id, 'idle');
        this.wanted = sprites;
        return this.loadBatch(sprites, true);
    }

    async loadBatch(sprites, managed = false) {
        this.eventBus?.emit('SPRITE_LOADING_STARTED', { total: sprites.size });
        const results = await Promise.all(Array.from(sprites, ([id, sprite]) =>
            this.loadSprite(id, sprite, undefined, managed)));
        const counts = { total: 0, loaded: 0, partial: 0, failed: 0 };
        for (const result of results) {
            if (!result) continue; // 切页取消的请求不算加载失败。
            const { spriteId, animationCount, status } = result;
            counts.total++;
            counts[status]++;
            this.eventBus?.emit(`SPRITE_${status.toUpperCase()}`, { spriteId, animationCount });
        }
        this.eventBus?.emit('SPRITE_LOADING_COMPLETE', { total: counts.total, loaded: counts.loaded });
        return counts;
    }

    // 同一管理器的所有批次共用三个动作名额。每个角色的后续动作重新排队。
    async schedule(load) {
        if (this.loading < SPRITE_CONCURRENCY) this.loading++;
        else await new Promise(resolve => this.waiting.push(resolve));
        try {
            return await load();
        } finally {
            const next = this.waiting.shift();
            if (next) next();
            else this.loading--;
        }
    }

    async loadSprite(spriteId, sprite, schedule = load => this.schedule(load), managed = false) {
        let resource = managed && this.resources.get(spriteId);
        if (!resource || !resource.managed) {
            resource = { spriteId, managed, cache: new Map(), actions: new Map() };
            this.resources.set(spriteId, resource);
        }
        const { idle, ...actions } = sprite?.animations || {};
        const animations = idle === undefined ? actions : { idle, ...actions };
        let complete = true;
        let animationCount = 0;
        for (const [name, data] of Object.entries(animations)) {
            if (this.resources.get(spriteId) !== resource || (managed && !this.wanted.get(spriteId)?.animations[name])) return;
            let action = resource.actions.get(name);
            const frames = Array.isArray(data) ? data : data?.frames;
            const sources = Array.isArray(frames) ? frames : [];
            if (!action) {
                action = { images: Array(sources.length).fill(null) };
                resource.actions.set(name, action);
            }
            const needed = () => this.resources.get(spriteId) === resource && resource.actions.get(name) === action
                && (!managed || !!this.wanted.get(spriteId)?.animations[name]);
            if (!action.pending && (!action.published || !action.images.every(usable))) {
                action.published = false;
                action.pending = schedule(() => this.loadAction(resource, name, action, sources, sprite.basePath, needed))
                    .finally(() => { action.pending = null; });
            }
            if (action.pending) await action.pending;
            if (!needed()) return;
            if (action.images.some(usable)) animationCount++;
            if (!action.images.length || !action.images.every(usable)) complete = false;
        }

        const { cache } = resource;
        if (!animationCount) {
            this.spriteCache.delete(spriteId);
            return { spriteId, animationCount, status: 'failed' };
        }
        if (!cache.get('idle')?.some(usable)) {
            const backup = [...cache.values()].find(frames => frames.some(usable));
            if (backup) this.publish(resource, 'idle', [backup.find(usable)], false);
            complete = false;
        }
        return { spriteId, animationCount, status: complete ? 'loaded' : 'partial' };
    }

    async loadAction(resource, animationName, action, sources, basePath, needed) {
        if (!needed()) return;
        const { spriteId, managed, cache } = resource;
        const loadFrame = async (frame, index) => {
            if (usable(action.images[index])) return;
            action.images[index] = null;
            const file = typeof frame === 'string' ? frame : frame?.path || frame?.src;
            if (!file) return;
            const path = basePath ? `${basePath}/${file}` : file;
            let image;
            try {
                image = await this.loadFrameImage(path, needed);
            } catch {
                this.eventBus?.emit('SPRITE_FRAME_ERROR', { spriteId, animationName, path });
                return;
            }
            if (!needed() || !usable(image)) return;
            action.images[index] = image;
            this.eventBus?.emit('SPRITE_FRAME_LOADED', { spriteId, animationName });
            // 第一个可见帧先上屏，其他帧解码完再按清单顺序播放。
            if (managed && needed() && !cache.get('idle')?.some(usable)) this.publish(resource, 'idle', [image], false);
        };
        await Promise.all(sources.map(loadFrame));
        if (!needed()) return;
        const valid = action.images.filter(usable);
        if (valid.length) this.publish(resource, animationName, valid, valid.length === sources.length);
        action.published = true;
    }

    publish(resource, animationName, valid, complete) {
        const { cache, spriteId } = resource;
        const frames = cache.get(animationName);
        if (frames) {
            // 播放中的实体持有该数组。补图不重开动作、不丢回调。
            frames.splice(0, frames.length, ...valid);
            for (const anim of this.animations.values()) {
                if (anim.frames === frames && anim.currentFrameIndex >= frames.length) anim.currentFrameIndex = 0;
            }
        } else cache.set(animationName, valid);
        if (animationName === 'idle') this.spriteCache.set(spriteId, cache);
        const event = complete ? 'SPRITE_ANIMATION_LOADED' : 'SPRITE_ANIMATION_PARTIAL';
        this.eventBus?.emit(event, { spriteId, animationName, frameCount: valid.length });
    }

    hasLostFrames() {
        for (const [id, sprite] of this.wanted) {
            const cache = this.spriteCache.get(id);
            if (cache && Object.keys(sprite.animations).some(name => cache.get(name)?.some(image => !usable(image)))) {
                return true;
            }
        }
        return false;
    }

    releaseInactiveSprites() {
        for (const [id, resource] of this.resources) {
            const actions = this.wanted.get(id)?.animations;
            if (!actions) {
                this.resources.delete(id);
                this.spriteCache.delete(id);
                continue;
            }
            for (const name of resource.actions.keys()) {
                if (!actions[name]) {
                    resource.actions.delete(name);
                    resource.cache.delete(name);
                }
            }
        }
        for (const [id, state] of this.animations) {
            if (!this.wanted.get(state.spriteId)?.animations[state.animationName]) this.animations.delete(id);
        }
    }

    async loadFrameImage(src, needed) {
        const image = await this.imageLoader.loadImage(src, 0, needed);
        try {
            const prepared = this.prepareFrame(image, src);
            if (prepared !== image) return prepared;
        } catch {
            // 部分基础库可以创建离屏画布，但不支持读写像素。
        }
        markRawFrame(image, src);
        return image;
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
            this.animations.delete(entityId);
            return false;
        }

        const frames = spriteCache.get(animationName);
        if (!frames || frames.length === 0) {
            if (this.animations.get(entityId)?.spriteId !== spriteId) this.animations.delete(entityId);
            return false;
        }

        const animationSpeed = duration || ANIMATION_SPEEDS[animationName] || 200;

        const isIdle = animationName === 'idle';

        const state = {
            spriteId,
            animationName,
            frames,
            currentFrameIndex: Math.min(options.startFrame || 0, frames.length - 1),
            frameLimit: options.frameLimit,
            mirror: !!options.mirror,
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
        this.lastUpdateTime = now;

        for (const [entityId, state] of this.animations.entries()) {
            const elapsed = now - state.frameStartTime;

            if (elapsed >= state.animationSpeed) {
                const totalFrames = Math.min(state.frameLimit || Infinity, state.frames.length);
                // 出招按实际耗时推进，低帧率下也要跟同一时钟上的命中特效对齐。
                const attack = state.animationName === 'attack';
                const steps = attack ? Math.floor(elapsed / state.animationSpeed) : 1;
                state.currentFrameIndex += steps;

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
                    state.frameStartTime = attack ? state.frameStartTime + steps * state.animationSpeed : now;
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
        this.clearAllAnimations();
        this.wanted.clear();
        this.resources.clear();
        this.spriteCache.clear();
    }

    render(ctx) {
        for (const [entityId, state] of this.animations.entries()) {
            drawSprite(ctx, this, entityId, state.renderX || 0, state.renderY || 0, 100);
        }
    }
}
