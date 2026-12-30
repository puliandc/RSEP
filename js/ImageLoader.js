import { createImage, isWeChatGame } from './Platform.js';
import { lostImage, watchAsset } from './render/drawAsset.js';

export class ImageLoader {
    constructor(eventBus, timeoutMs) {
        this.eventBus = eventBus;
        this.timeoutMs = timeoutMs ?? 5000;
        this.subpackageTimeoutMs = timeoutMs ?? 10000;
        this.pending = new Map();
        this.packages = new Map();
        this.foregrounds = 0;
        this.waitForShow = null;
        this.cache = new Map();
        this.failed = new Set();
        this.cacheSets = new Map();
        this.failedSets = new Map();
        this.singleImages = new Map();
        this.drawLoss = { pending: false };
        this.revision = 0;
    }

    getTileCache(key) {
        if (!key) {
            return { cache: this.cache, failed: this.failed };
        }

        if (!this.cacheSets.has(key)) {
            this.cacheSets.set(key, new Map());
            this.failedSets.set(key, new Set());
        }
        return {
            cache: this.cacheSets.get(key),
            failed: this.failedSets.get(key)
        };
    }

    createImage() {
        return createImage();
    }

    setHidden(hidden) {
        if (hidden && !this.waitForShow) {
            this.waitForShow = new Promise(resolve => { this.resume = resolve; });
        } else if (!hidden && this.waitForShow) {
            this.waitForShow = null;
            this.foregrounds++;
            this.resume();
            this.resume = null;
        }
    }

    // 翻回同一页时共用原请求，由最新页面判断是否仍需这幅图。
    requestOnce(key, start, timeoutMs = this.timeoutMs, options = {}) {
        const pending = this.pending.get(key);
        if (pending) {
            pending.needed = options.needed;
            return pending.request;
        }
        const task = { ...options };
        task.request = this.loadVisible(key, start, timeoutMs, task).finally(() => this.pending.delete(key));
        this.pending.set(key, task);
        return task.request;
    }

    // 后台不发新请求。已发出的成功结果可用，跨过隐藏且失败的请求最多补一次。
    // 失败可能晚于 onShow，因此还要核对发起时的前台次数。
    async loadVisible(key, start, timeoutMs, task) {
        let resume = task.resume !== false;
        for (;;) {
            while (this.waitForShow) await this.waitForShow;
            if (task.needed && !task.needed()) throw new Error('Inactive image');
            const foreground = this.foregrounds;
            let timer;
            let cleanup;
            try {
                return await new Promise((resolve, reject) => {
                    timer = setTimeout(() => reject(new Error(`Timed out loading ${key}`)), timeoutMs);
                    cleanup = start(resolve, reject, task);
                });
            } catch (error) {
                if (!resume || (!this.waitForShow && foreground === this.foregrounds)) throw error;
                resume = false;
            } finally {
                clearTimeout(timer);
                cleanup?.();
            }
        }
    }

    loadSubpackage(name, options) {
        if (!isWeChatGame() || typeof wx.loadSubpackage !== 'function') {
            return Promise.resolve();
        }
        // 分包下载与图片解码分开。回收图片后仍能从已下载的分包读图，失败则允许重试。
        const key = `package:${name}`;
        if (this.packages.has(name)) {
            const pending = this.pending.get(key);
            if (pending) pending.needed = options?.needed;
            return this.packages.get(name);
        }
        const request = this.requestOnce(key, (resolve, reject) => {
            wx.loadSubpackage({ name, success: resolve, fail: reject });
        }, this.subpackageTimeoutMs, options).catch(error => {
            this.packages.delete(name);
            throw error;
        });
        this.packages.set(name, request);
        return request;
    }

    loadImage(src, retries = 3, needed) {
        if (!src) return Promise.reject(new Error('Missing image path'));
        return this.requestOnce(src, (resolve, reject, task) => {
            let active;
            const foreground = this.foregrounds;
            const detach = () => {
                if (!active) return;
                active.onload = null;
                active.onerror = null;
                active = null;
            };
            const attempt = () => {
                try {
                    const image = this.createImage();
                    active = image;
                    const fail = () => {
                        if (active !== image) return;
                        detach();
                        if (retries-- > 0 && !this.waitForShow && foreground === this.foregrounds
                            && (!task.needed || task.needed())) attempt();
                        else reject(new Error(`Failed to load ${src}`));
                    };
                    image.onerror = fail;
                    image.onload = () => {
                        if (active !== image) return;
                        if (image.width === 0 || image.height === 0) {
                            fail();
                            return;
                        }
                        detach();
                        watchAsset(image, this.drawLoss);
                        resolve(image);
                    };
                    image.src = src;
                } catch (error) {
                    reject(error);
                }
            };
            attempt();
            return detach;
        }, this.timeoutMs, { needed });
    }

    async preloadTiles(tileManifest, options = {}) {
        const { tiles, basePath = 'assets/tiles' } = tileManifest;
        const total = tiles.length;
        const set = options.cacheKey || null;
        const { cache, failed } = this.getTileCache(set);
        const needed = () => (!set || this.cacheSets.get(set) === cache) && (!options.needed || options.needed());
        const report = (type, data) => this.eventBus?.emit(type, { set, total, ...data });
        report('TILE_LOADING_STARTED', {});

        let next = 0;
        let current = 0;
        const loadNext = async () => {
            // 内存告警移除了这一组缓存时，不再继续向旧缓存发起解码。
            while (next < total && needed()) {
                const tile = tiles[next++];
                const file = tile.file || '';
                const src = file && basePath && !file.includes('/')
                    ? `${basePath.replace(/\/$/, '')}/${file}` : file;
                try {
                    // 固定清单的备用地砖跨层复用。通用清单的相同编号可能对应不同源文件。
                    const saved = options.reuse && cache.get(tile.id);
                    const image = saved && !lostImage(saved) ? saved : await this.loadImage(src, 3, needed);
                    cache.set(tile.id, image);
                    failed.delete(tile.id);
                } catch (error) {
                    cache.delete(tile.id);
                    failed.add(tile.id);
                    report('TILE_LOADING_ERROR', { tileId: tile.id, error: error?.message || 'Image unavailable' });
                }
                report('TILE_LOADING_PROGRESS', { current: ++current });
            }
        };

        const count = Math.min(total, Math.max(1, options.concurrency || 1));
        await Promise.all(Array.from({ length: count }, loadNext));
        const ids = tiles.map(tile => tile.id).filter(id => cache.has(id));
        const result = { set, total, loaded: ids.length, failed: total - ids.length, ids };
        report('TILE_LOADING_COMPLETE', result);
        return result;
    }

    getImage(tileIndex, cacheKey = null) {
        const { cache } = this.getTileCache(cacheKey);
        return cache.get(tileIndex) || null;
    }

    setSingleImage(key, image) {
        if (!key) return;
        this.singleImages.set(key, image);
        this.revision++;
    }

    getSingleImage(key) {
        if (!key) return null;
        return this.singleImages.get(key) || null;
    }

    clearCache() {
        this.cache.clear();
        this.failed.clear();
        this.cacheSets.clear();
        this.failedSets.clear();
        this.singleImages.clear();
    }
}
