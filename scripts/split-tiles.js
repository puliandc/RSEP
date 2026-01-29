import sharp from 'sharp';
import { writeFile, mkdir } from 'fs/promises';
import { statSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

export async function splitTiles(inputPath, outputPath) {
  const normalizedOutputPath = path.normalize(outputPath);
  const outputDir = normalizedOutputPath.endsWith(path.sep)
    ? normalizedOutputPath
    : normalizedOutputPath + path.sep;

  await mkdir(outputDir, { recursive: true });

  const image = sharp(inputPath);
  const metadata = await image.metadata();

  if (metadata.width !== 2048 || metadata.height !== 2048) {
    console.error('Error: Input image must be 2048x2048 pixels');
    process.exit(1);
  }

  const sourceTileSize = 512;
  const targetTileSize = 100;
  const tiles = [];

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const tileIndex = row * 4 + col;

      const tile = image.clone().extract({
        left: col * sourceTileSize,
        top: row * sourceTileSize,
        width: sourceTileSize,
        height: sourceTileSize
      });

      const resized = tile.resize(targetTileSize, targetTileSize, {
        kernel: 'nearest'
      });

      const tileMeta = await resized.metadata();
      const hasAlpha = tileMeta.hasAlpha || tileMeta.channels === 4;

      const filename = `tile_${String(tileIndex).padStart(2, '0')}`;
      let outputFilePath;
      let format;
      let fileExtension;

      if (hasAlpha) {
        fileExtension = 'png';
        outputFilePath = `${outputDir}${filename}.${fileExtension}`;
        format = 'png';

        await resized
          .png({ palette: true, colors: 16, quality: 80 })
          .toFile(outputFilePath);
      } else {
        fileExtension = 'jpg';
        outputFilePath = `${outputDir}${filename}.${fileExtension}`;
        format = 'jpeg';

        await resized.jpeg({ quality: 85 }).toFile(outputFilePath);
      }

      const stats = statSync(outputFilePath);

      tiles.push({
        id: tileIndex,
        file: `${filename}.${fileExtension}`,
        width: targetTileSize,
        height: targetTileSize,
        format: format,
        sizeBytes: stats.size,
        transparent: hasAlpha
      });

      console.log(`Generated: ${filename}.${fileExtension} (${stats.size} bytes)`);
    }
  }

  const manifest = {
    tiles: tiles,
    totalSizeBytes: tiles.reduce((sum, tile) => sum + tile.sizeBytes, 0),
    generatedAt: new Date().toISOString()
  };

  await writeFile(
    `${outputDir}tile-manifest.json`,
    JSON.stringify(manifest, null, 2)
  );

  console.log(`\nSuccessfully generated ${tiles.length} tiles to ${outputDir}`);
  console.log(`Total size: ${(manifest.totalSizeBytes / 1024).toFixed(2)} KB`);
  console.log(`Manifest: ${outputDir}tile-manifest.json`);
}

// Command-line interface - only run when executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--input' && i + 1 < argv.length) {
      args.input = argv[i + 1];
    } else if (argv[i] === '--output' && i + 1 < argv.length) {
      args.output = argv[i + 1];
    } else if (argv[i] === '--help') {
      console.log('Usage: node split-tiles.js --input <path> --output <path>');
      console.log('  --input  Path to 2048x2048 source image');
      console.log('  --output Directory to save split tiles');
      process.exit(0);
    }
  }

  if (!args.input || !args.output) {
    console.log('Usage: node split-tiles.js --input <path> --output <path>');
    console.log('  --input  Path to 2048x2048 source image');
    console.log('  --output Directory to save split tiles');
    process.exit(1);
  }

  splitTiles(args.input, args.output);
}
