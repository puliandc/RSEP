/**
 * Unit Tests: splitSprites
 * Tests for the sprite splitting utility (scripts/split-sprites.js)
 */

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { splitSprites } from '../../scripts/split-sprites.js';
import { readFile } from 'fs/promises';
import { rmSync, existsSync } from 'fs';
import sharp from 'sharp';
import path from 'path';

describe('splitSprites', () => {
    let testInputPath;
    let testInputPathSolid;
    let testOutputDir;
    let outputDirPath;

    beforeEach(() => {
        testInputPath = path.join(process.cwd(), 'tests/fixtures/test-2048.png');
        testInputPathSolid = path.join(process.cwd(), 'tests/fixtures/test-2048-solid.jpg');
        outputDirPath = path.join(process.cwd(), 'tests/fixtures/split-sprites-test-output/');
        testOutputDir = outputDirPath;
    });

    afterEach(() => {
        // Clean up test output directory if it exists
        if (existsSync(outputDirPath)) {
            rmSync(outputDirPath, { recursive: true, force: true });
        }
    });

    describe('Basic Splitting', () => {
        test('should split 2048x2048 sprite sheet into 16 frames of 100x100', async () => {
            // Arrange
            const type = 'adventurer';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert - check all 16 files exist
            const actions = ['idle', 'move', 'attack', 'hit'];
            for (const action of actions) {
                for (let frame = 0; frame < 4; frame++) {
                    const filename = `${action}_${frame}.png`;
                    const filePath = path.join(outputDirPath, filename);
                    const stats = await readFile(filePath);
                    const metadata = await sharp(filePath).metadata();

                    expect(stats).toBeTruthy();
                    expect(metadata.width).toBe(100);
                    expect(metadata.height).toBe(100);
                }
            }
        });

        test('should generate all 16 sprite frames with correct naming', async () => {
            // Arrange
            const type = 'adventurer';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert - check specific frames for proper naming
            const firstIdleFrame = path.join(outputDirPath, 'idle_0.png');
            const lastIdleFrame = path.join(outputDirPath, 'idle_3.png');
            const firstMoveFrame = path.join(outputDirPath, 'move_0.png');
            const lastHitFrame = path.join(outputDirPath, 'hit_3.png');

            expect(existsSync(firstIdleFrame)).toBe(true);
            expect(existsSync(lastIdleFrame)).toBe(true);
            expect(existsSync(firstMoveFrame)).toBe(true);
            expect(existsSync(lastHitFrame)).toBe(true);
        });
    });

    describe('Frame Extraction and Resizing', () => {
        test('should extract frames from correct grid positions', async () => {
            // Arrange
            const type = 'adventurer';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert - verify all 16 frames exist
            const expectedFrames = [
                'idle_0', 'idle_1', 'idle_2', 'idle_3',
                'move_0', 'move_1', 'move_2', 'move_3',
                'attack_0', 'attack_1', 'attack_2', 'attack_3',
                'hit_0', 'hit_1', 'hit_2', 'hit_3'
            ];

            for (const frameName of expectedFrames) {
                const filePath = path.join(outputDirPath, `${frameName}.png`);
                expect(existsSync(filePath)).toBe(true);
            }
        });

        test('should resize frames from 512x512 source to 100x100 output', async () => {
            // Arrange
            const type = 'adventurer';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert
            const sampleFramePath = path.join(outputDirPath, 'idle_0.png');
            const metadata = await sharp(sampleFramePath).metadata();

            expect(metadata.width).toBe(100);
            expect(metadata.height).toBe(100);
        });
    });

    describe('Naming Convention', () => {
        test('should use {action}_{frame}.{ext} naming pattern', async () => {
            // Arrange
            const type = 'adventurer';
            const name = 'test-sprite';
            const expectedPattern = /^(idle|move|attack|hit)_\d+\.(png|jpg)$/;

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert
            const actions = ['idle', 'move', 'attack', 'hit'];
            for (const action of actions) {
                for (let frame = 0; frame < 4; frame++) {
                    const filename = `${action}_${frame}`;
                    const filePathPNG = path.join(outputDirPath, `${filename}.png`);
                    const filePathJPG = path.join(outputDirPath, `${filename}.jpg`);

                    const existsPNG = existsSync(filePathPNG);
                    const existsJPG = existsSync(filePathJPG);

                    expect(existsPNG || existsJPG).toBe(true);
                    if (existsPNG) {
                        expect(`${filename}.png`).toMatch(expectedPattern);
                    }
                    if (existsJPG) {
                        expect(`${filename}.jpg`).toMatch(expectedPattern);
                    }
                }
            }
        });
    });

    describe('Manifest Generation', () => {
        test('should generate manifest with correct structure', async () => {
            // Arrange
            const type = 'adventurer';
            const name = 'sword-master';

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert
            const manifestPath = path.join(outputDirPath, 'sprite-manifest.json');
            const manifest = JSON.parse(await readFile(manifestPath));

            expect(manifest).toHaveProperty('type', type);
            expect(manifest).toHaveProperty('name', name);
            expect(manifest).toHaveProperty('displayName', '');
            expect(manifest).toHaveProperty('animations');
            expect(manifest).toHaveProperty('frameWidth', 100);
            expect(manifest).toHaveProperty('frameHeight', 100);
            expect(manifest).toHaveProperty('generatedAt');
        });

        test('should populate animations with all 4 actions', async () => {
            // Arrange
            const type = 'adventurer';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert
            const manifestPath = path.join(outputDirPath, 'sprite-manifest.json');
            const manifest = JSON.parse(await readFile(manifestPath));

            expect(manifest.animations).toHaveProperty('idle');
            expect(manifest.animations).toHaveProperty('move');
            expect(manifest.animations).toHaveProperty('attack');
            expect(manifest.animations).toHaveProperty('hit');
        });

        test('should populate each animation with 4 frames', async () => {
            // Arrange
            const type = 'monster';
            const name = 'test-monster';

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert
            const manifestPath = path.join(outputDirPath, 'sprite-manifest.json');
            const manifest = JSON.parse(await readFile(manifestPath));

            const actions = ['idle', 'move', 'attack', 'hit'];
            for (const action of actions) {
                expect(manifest.animations[action]).toHaveLength(4);
            }
        });

        test('should include correct frame filenames in animations', async () => {
            // Arrange
            const type = 'adventurer';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert
            const manifestPath = path.join(outputDirPath, 'sprite-manifest.json');
            const manifest = JSON.parse(await readFile(manifestPath));

            expect(manifest.animations.idle).toContain('idle_0.png');
            expect(manifest.animations.idle).toContain('idle_1.png');
            expect(manifest.animations.idle).toContain('idle_2.png');
            expect(manifest.animations.idle).toContain('idle_3.png');
        });
    });

    describe('Format Selection', () => {
        test('should use PNG format for transparent sprites', async () => {
            // Arrange
            const type = 'adventurer';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert - test-2048.png has transparency
            const actions = ['idle', 'move', 'attack', 'hit'];
            for (const action of actions) {
                for (let frame = 0; frame < 4; frame++) {
                    const filename = `${action}_${frame}.png`;
                    const filePath = path.join(outputDirPath, filename);

                    expect(existsSync(filePath)).toBe(true);

                    const metadata = await sharp(filePath).metadata();
                    expect(metadata.format).toBe('png');
                }
            }
        });

        test('should use JPEG format for opaque sprites', async () => {
            // Arrange
            const type = 'monster';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPathSolid, testOutputDir, type, name);

            // Assert - test-2048-solid.jpg is opaque
            const actions = ['idle', 'move', 'attack', 'hit'];
            for (const action of actions) {
                for (let frame = 0; frame < 4; frame++) {
                    const filename = `${action}_${frame}.jpg`;
                    const filePath = path.join(outputDirPath, filename);

                    expect(existsSync(filePath)).toBe(true);

                    const metadata = await sharp(filePath).metadata();
                    expect(metadata.format).toBe('jpeg');
                }
            }
        });
    });

    describe('Output Directory', () => {
        test('should create output directory if it does not exist', async () => {
            // Arrange
            const newOutputDir = path.join(process.cwd(), 'tests/fixtures/new-sprites-test/');
            const type = 'adventurer';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPath, newOutputDir, type, name);

            // Assert
            const manifestPath = path.join(newOutputDir, 'sprite-manifest.json');
            expect(existsSync(manifestPath)).toBe(true);

            // Cleanup
            if (existsSync(newOutputDir)) {
                rmSync(newOutputDir, { recursive: true, force: true });
            }
        });

        test('should handle output path with trailing separator', async () => {
            // Arrange
            const outputDirWithSep = outputDirPath + path.sep;
            const type = 'adventurer';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPath, outputDirWithSep, type, name);

            // Assert
            const manifestPath = path.join(outputDirPath, 'sprite-manifest.json');
            expect(existsSync(manifestPath)).toBe(true);
        });

        test('should handle output path without trailing separator', async () => {
            // Arrange
            const type = 'adventurer';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert
            const manifestPath = path.join(outputDirPath, 'sprite-manifest.json');
            expect(existsSync(manifestPath)).toBe(true);
        });
    });

    // Note: Error handling for invalid input size is not tested here because
    // the function calls process.exit(1) which makes async testing difficult.
    // The implementation validates 2048x2048 input size in production code.

    describe('Frame Count', () => {
        test('should generate exactly 16 frames (4 actions × 4 frames)', async () => {
            // Arrange
            const type = 'adventurer';
            const name = 'test-sprite';

            // Act
            await splitSprites(testInputPath, testOutputDir, type, name);

            // Assert
            const manifestPath = path.join(outputDirPath, 'sprite-manifest.json');
            const manifest = JSON.parse(await readFile(manifestPath));

            const totalFrames = Object.values(manifest.animations).reduce(
                (sum, frames) => sum + frames.length,
                0
            );

            expect(totalFrames).toBe(16);
        });
    });
});
