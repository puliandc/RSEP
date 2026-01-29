/**
 * Unit Tests: splitTiles
 * Tests for the tile image splitting utility (scripts/split-tiles.js)
 */

import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { splitTiles } from '../../scripts/split-tiles.js';
import { readFile } from 'fs/promises';
import { rmSync, existsSync } from 'fs';
import sharp from 'sharp';
import path from 'path';

describe('splitTiles', () => {
    let testInputPath;
    let testOutputDir;
    let outputDirPath;

    beforeEach(() => {
        testInputPath = path.join(process.cwd(), 'tests/fixtures/test-2048.png');
        outputDirPath = path.join(process.cwd(), 'tests/fixtures/split-test-output/');
        testOutputDir = outputDirPath;
    });

    afterEach(() => {
        // Clean up test output directory if it exists
        if (existsSync(outputDirPath)) {
            rmSync(outputDirPath, { recursive: true, force: true });
        }
    });

    describe('Basic Splitting', () => {
        test('should split 2048x2048 image into 16 tiles of 100x100', async () => {
            // Act
            await splitTiles(testInputPath, testOutputDir);

            // Assert - check all 16 files exist
            for (let i = 0; i < 16; i++) {
                const filename = `tile_${String(i).padStart(2, '0')}.png`;
                const filePath = path.join(outputDirPath, filename);
                const stats = await readFile(filePath);
                const metadata = await sharp(filePath).metadata();

                expect(stats).toBeTruthy();
                expect(metadata.width).toBe(100);
                expect(metadata.height).toBe(100);
            }
        });

        test('should generate all 16 tile files with correct padding', async () => {
            // Act
            await splitTiles(testInputPath, testOutputDir);

            // Assert - check specific tiles for proper naming
            const firstTile = path.join(outputDirPath, 'tile_00.png');
            const tenthTile = path.join(outputDirPath, 'tile_09.png');
            const lastTile = path.join(outputDirPath, 'tile_15.png');

            expect(existsSync(firstTile)).toBe(true);
            expect(existsSync(tenthTile)).toBe(true);
            expect(existsSync(lastTile)).toBe(true);
        });
    });

    describe('Manifest Generation', () => {
        test('should generate manifest with correct metadata', async () => {
            // Act
            await splitTiles(testInputPath, testOutputDir);

            // Assert
            const manifestPath = path.join(outputDirPath, 'tile-manifest.json');
            const manifest = JSON.parse(await readFile(manifestPath));

            expect(manifest.tiles).toHaveLength(16);
            expect(manifest.tiles[0]).toHaveProperty('file', 'tile_00.png');
            expect(manifest.tiles[0]).toHaveProperty('width', 100);
            expect(manifest.tiles[0]).toHaveProperty('height', 100);
            expect(manifest).toHaveProperty('totalSizeBytes');
            expect(manifest).toHaveProperty('generatedAt');
        });

        test('should include all tile metadata in manifest', async () => {
            // Act
            await splitTiles(testInputPath, testOutputDir);

            // Assert
            const manifestPath = path.join(outputDirPath, 'tile-manifest.json');
            const manifest = JSON.parse(await readFile(manifestPath));

            manifest.tiles.forEach((tile, index) => {
                expect(tile).toHaveProperty('id', index);
                expect(tile).toHaveProperty('file');
                expect(tile).toHaveProperty('width', 100);
                expect(tile).toHaveProperty('height', 100);
                expect(tile).toHaveProperty('format');
                expect(tile).toHaveProperty('sizeBytes');
                expect(tile).toHaveProperty('transparent');
            });
        });

        test('should calculate correct total size', async () => {
            // Act
            await splitTiles(testInputPath, testOutputDir);

            // Assert
            const manifestPath = path.join(outputDirPath, 'tile-manifest.json');
            const manifest = JSON.parse(await readFile(manifestPath));
            const calculatedTotal = manifest.tiles.reduce((sum, tile) => sum + tile.sizeBytes, 0);

            expect(manifest.totalSizeBytes).toBe(calculatedTotal);
            expect(manifest.totalSizeBytes).toBeGreaterThan(0);
        });
    });

    describe('Format Selection', () => {
        test('should use PNG for transparent tiles', async () => {
            // Act
            await splitTiles(testInputPath, testOutputDir);

            // Assert
            const manifestPath = path.join(outputDirPath, 'tile-manifest.json');
            const manifest = JSON.parse(await readFile(manifestPath));
            const transparentTiles = manifest.tiles.filter(t => t.transparent && t.format === 'png');

            expect(transparentTiles.length).toBeGreaterThan(0);
        });
    });

    describe('Tile Content', () => {
        test('should resize tiles from 512x512 source to 100x100 output', async () => {
            // Act
            await splitTiles(testInputPath, testOutputDir);

            // Assert
            const filePath = path.join(outputDirPath, 'tile_00.png');
            const metadata = await sharp(filePath).metadata();

            expect(metadata.width).toBe(100);
            expect(metadata.height).toBe(100);
        });
    });

    describe('Output Directory', () => {
        test('should create output directory if it does not exist', async () => {
            // Arrange
            const newOutputDir = path.join(process.cwd(), 'tests/fixtures/new-split-test/');

            // Act
            await splitTiles(testInputPath, newOutputDir);

            // Assert
            const manifestPath = path.join(newOutputDir, 'tile-manifest.json');
            expect(existsSync(manifestPath)).toBe(true);

            // Cleanup
            if (existsSync(newOutputDir)) {
                rmSync(newOutputDir, { recursive: true, force: true });
            }
        });
    });
});
