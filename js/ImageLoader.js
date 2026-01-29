import { EventBus } from './core/EventBus.js';

export class ImageLoader {
  constructor(eventBus) {
    this.eventBus = eventBus;
    this.cache = new Map();
    this.failed = new Set();
    this.cacheSets = new Map();
    this.failedSets = new Map();
    this.singleImages = new Map();
  }

  getTileCache(key) {
    if (!key) {
      return { cache: this.cache, failed: this.failed };
    }

    if (!this.cacheSets.has(key)) {
      this.cacheSets.set(key, new Map());
    }
    if (!this.failedSets.has(key)) {
      this.failedSets.set(key, new Set());
    }
    return {
      cache: this.cacheSets.get(key),
      failed: this.failedSets.get(key)
    };
  }

  createImage(src) {
    if (typeof wx !== 'undefined') {
      return wx.createImage();
    } else {
      return new Image();
    }
  }

  async loadImage(src, retries = 3) {
    return new Promise((resolve, reject) => {
      const attempt = (attemptCount) => {
        const image = this.createImage();

        image.onload = () => {
          resolve(image);
        };

        image.onerror = () => {
          if (attemptCount < retries) {
            console.warn(`Failed to load ${src}, retrying (${attemptCount + 1}/${retries})`);
            attempt(attemptCount + 1);
          } else {
            console.error(`Failed to load ${src} after ${retries} attempts`);
            reject(new Error(`Failed to load ${src}`));
          }
        };

        image.src = src;
      };

      attempt(0);
    });
  }

  async preloadTiles(tileManifest, options = {}) {
    const tiles = tileManifest.tiles;
    const total = tiles.length;
    const basePathRaw = tileManifest && tileManifest.basePath ? tileManifest.basePath : 'assets/tiles';
    const basePath = basePathRaw.replace(/\/$/, '');
    const cacheKey = options.cacheKey || null;
    const { cache, failed } = this.getTileCache(cacheKey);

    this.eventBus.emit({
      type: 'TILE_LOADING_STARTED',
      total,
      set: cacheKey
    });

    for (let i = 0; i < total; i++) {
      const tile = tiles[i];
      const file = tile.file || '';
      const hasProtocol = /^[a-z]+:\/\//i.test(file);
      const isAbsolute = file.startsWith('/');
      const hasPath = file.includes('/');
      const shouldPrefix = basePath && !hasProtocol && !isAbsolute && !hasPath && !file.startsWith('assets/');
      const src = shouldPrefix ? `${basePath}/${file}` : file;

      try {
        const image = await this.loadImage(src);
        cache.set(tile.id, image);

        this.eventBus.emit({
          type: 'TILE_LOADING_PROGRESS',
          current: i + 1,
          total,
          set: cacheKey
        });

      } catch (error) {
        console.error(`Failed to load tile ${tile.file} (${src}):`, error);
        failed.add(tile.id);

        this.eventBus.emit({
          type: 'TILE_LOADING_ERROR',
          tileId: tile.id,
          error: error.message,
          set: cacheKey
        });
      }
    }

    this.eventBus.emit({
      type: 'TILE_LOADING_COMPLETE',
      loaded: cache.size,
      failed: failed.size,
      set: cacheKey
    });
  }

  getImage(tileIndex, cacheKey = null) {
    const { cache } = this.getTileCache(cacheKey);
    return cache.get(tileIndex) || null;
  }

  setSingleImage(key, image) {
    if (!key) return;
    this.singleImages.set(key, image);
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
