import { EventBus } from './core/EventBus.js';

export class ImageLoader {
  constructor(eventBus) {
    this.eventBus = eventBus;
    this.cache = new Map();
    this.failed = new Set();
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

  async preloadTiles(tileManifest) {
    const tiles = tileManifest.tiles;
    const total = tiles.length;
    const basePathRaw = tileManifest && tileManifest.basePath ? tileManifest.basePath : 'assets/tiles';
    const basePath = basePathRaw.replace(/\/$/, '');

    this.eventBus.emit({
      type: 'TILE_LOADING_STARTED',
      total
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
        this.cache.set(tile.id, image);

        this.eventBus.emit({
          type: 'TILE_LOADING_PROGRESS',
          current: i + 1,
          total
        });

      } catch (error) {
        console.error(`Failed to load tile ${tile.file}:`, error);
        this.failed.add(tile.id);

        this.eventBus.emit({
          type: 'TILE_LOADING_ERROR',
          tileId: tile.id,
          error: error.message
        });
      }
    }

    this.eventBus.emit({
      type: 'TILE_LOADING_COMPLETE',
      loaded: this.cache.size,
      failed: this.failed.size
    });
  }

  getImage(tileIndex) {
    return this.cache.get(tileIndex) || null;
  }

  clearCache() {
    this.cache.clear();
    this.failed.clear();
  }
}
