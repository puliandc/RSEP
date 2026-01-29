import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ImageLoader } from '../../js/ImageLoader.js';

describe('ImageLoader', () => {
  let loader;
  let mockEventBus;
  let createdImages;

  // Mock wx.createImage
  beforeEach(() => {
    createdImages = [];

    // Create mock image that can simulate both success and failure
    const createMockImage = () => {
      const mockImage = {
        src: '',
        onload: null,
        onerror: null,
        load: function () {
          if (this.onload) {
            this.onload();
          }
        },
        error: function () {
          if (this.onerror) {
            this.onerror();
          }
        }
      };
      createdImages.push(mockImage);
      return mockImage;
    };

    global.wx = {
      createImage: vi.fn(createMockImage)
    };

    // Mock EventBus
    mockEventBus = {
      emit: vi.fn()
    };

    loader = new ImageLoader(mockEventBus);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('loadImage', () => {
    it('should load image successfully', async () => {
      // Arrange
      const src = 'tile_00.png';
      const loadPromise = loader.loadImage(src, 3);

      // Act - Simulate successful load
      expect(createdImages.length).toBe(1);
      const mockImage = createdImages[0];
      mockImage.load();

      // Assert
      const image = await loadPromise;
      expect(image).toBeTruthy();
      expect(wx.createImage).toHaveBeenCalled();
      expect(mockImage.src).toBe(src);
    });

    it('should retry on failure up to 3 times', async () => {
      // Arrange
      const src = 'tile_00.png';

      // Act - Start loading
      const loadPromise = loader.loadImage(src, 3);

      // Assert & Act - Simulate 4 consecutive failures (1 initial + 3 retries)
      expect(createdImages.length).toBe(1);
      createdImages[0].error(); // First attempt fails, triggers retry

      expect(createdImages.length).toBe(2);
      createdImages[1].error(); // Second attempt fails, triggers retry

      expect(createdImages.length).toBe(3);
      createdImages[2].error(); // Third attempt fails, triggers retry

      expect(createdImages.length).toBe(4);
      createdImages[3].error(); // Fourth attempt fails, rejects promise

      // Assert
      await expect(loadPromise).rejects.toThrow(`Failed to load ${src}`);
      expect(wx.createImage).toHaveBeenCalledTimes(4); // 1 initial + 3 retries = 4 total
    });

    it('should resolve successfully after retry', async () => {
      // Arrange
      const src = 'tile_00.png';

      // Act - Start loading
      const loadPromise = loader.loadImage(src, 3);

      // First attempt fails
      expect(createdImages.length).toBe(1);
      createdImages[0].error();

      // Second attempt succeeds
      expect(createdImages.length).toBe(2);
      createdImages[1].load();

      // Assert
      const image = await loadPromise;
      expect(image).toBeTruthy();
      expect(wx.createImage).toHaveBeenCalledTimes(2);
    });
  });

  describe('preloadTiles', () => {
    it('should emit loading progress events', async () => {
      // Arrange
      const manifest = {
        tiles: Array.from({ length: 16 }, (_, i) => ({
          file: `tile_${String(i).padStart(2, '0')}.png`,
          id: i
        }))
      };

      // Act - Load all tiles with success
      const preloadPromise = loader.preloadTiles(manifest);

      // Simulate all images loading successfully (sequential)
      for (let i = 0; i < manifest.tiles.length; i++) {
        // Wait a tiny bit to allow the image to be created
        await new Promise(resolve => setImmediate(resolve));
        expect(createdImages.length).toBe(i + 1);
        createdImages[i].load();
      }

      await preloadPromise;

      // Assert
      expect(mockEventBus.emit).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'TILE_LOADING_STARTED',
          total: 16
        })
      );

      expect(mockEventBus.emit).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'TILE_LOADING_PROGRESS',
          current: expect.any(Number),
          total: 16
        })
      );

      expect(mockEventBus.emit).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'TILE_LOADING_COMPLETE',
          loaded: 16,
          failed: 0
        })
      );
    });

    it('should emit TILE_LOADING_ERROR when image fails', async () => {
      // Arrange
      const manifest = {
        tiles: [
          { file: 'tile_00.png', id: 0 },
          { file: 'tile_01.png', id: 1 }
        ]
      };

      // Act
      const preloadPromise = loader.preloadTiles(manifest);

      // First image succeeds
      await new Promise(resolve => setImmediate(resolve));
      expect(createdImages.length).toBe(1);
      createdImages[0].load();

      // Second image fails (all retries fail)
      await new Promise(resolve => setImmediate(resolve));
      // After first image loads, second image will start loading
      // It will retry 3 times (4 total attempts)
      for (let i = 1; i <= 4; i++) {
        await new Promise(resolve => setImmediate(resolve));
        expect(createdImages.length).toBeGreaterThanOrEqual(i);
        createdImages[createdImages.length - 1].error();
      }

      await preloadPromise;

      // Assert
      expect(mockEventBus.emit).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'TILE_LOADING_ERROR',
          tileId: 1,
          error: expect.any(String)
        })
      );

      expect(mockEventBus.emit).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'TILE_LOADING_COMPLETE',
          loaded: 1,
          failed: 1
        })
      );
    });
  });

  describe('cache management', () => {
    it('should cache loaded images', async () => {
      // Arrange
      const src = 'tile_00.png';
      const loadPromise = loader.loadImage(src, 3);

      // Act
      expect(createdImages.length).toBe(1);
      createdImages[0].load();
      const image = await loadPromise;
      loader.cache.set(0, image);

      // Assert
      expect(loader.getImage(0)).toBeTruthy();
      expect(loader.getImage(0)).toBeInstanceOf(Object);
      expect(loader.getImage(0)).toBe(image);
    });

    it('should return null for non-existent tile index', () => {
      // Act & Assert
      expect(loader.getImage(999)).toBeNull();
    });

    it('should return null for failed images', async () => {
      // Arrange
      const src = 'tile_00.png';

      // Act - Fail all attempts (1 initial + 3 retries)
      const loadPromise = loader.loadImage(src, 3);

      for (let i = 0; i < 4; i++) {
        expect(createdImages.length).toBe(i + 1);
        createdImages[i].error();
      }

      await loadPromise.catch(() => {}); // Catch expected rejection

      // Assert - Cache should be empty (failed image not cached)
      expect(loader.getImage(0)).toBeNull();
    });

    it('should clear cache successfully', async () => {
      // Arrange
      const src = 'tile_00.png';
      const loadPromise1 = loader.loadImage(src, 3);
      createdImages[0].load();
      const image1 = await loadPromise1;
      loader.cache.set(0, image1);

      const loadPromise2 = loader.loadImage('tile_01.png', 3);
      createdImages[1].load();
      const image2 = await loadPromise2;
      loader.cache.set(1, image2);

      loader.failed.add(99);

      // Act
      loader.clearCache();

      // Assert
      expect(loader.getImage(0)).toBeNull();
      expect(loader.getImage(1)).toBeNull();
      expect(loader.failed.size).toBe(0);
      expect(loader.cache.size).toBe(0);
    });
  });
});
