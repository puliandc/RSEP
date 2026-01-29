import sharp from 'sharp';
import { writeFile, mkdir } from 'fs/promises';
import { statSync } from 'fs';
import path from 'path';

const ACTIONS = ['idle', 'move', 'attack', 'hit'];
const FRAME_COUNT = 4;
const SOURCE_FRAME_SIZE = 512;
const TARGET_FRAME_SIZE = 100;

export async function splitSprites(inputPath, outputPath, type, name) {
  const normalizedOutputPath = path.normalize(outputPath);
  const outputDir = normalizedOutputPath.endsWith(path.sep)
    ? normalizedOutputPath
    : normalizedOutputPath + path.sep;

  await mkdir(outputDir, { recursive: true });

  const image = sharp(inputPath);
  const metadata = await image.metadata();

  if (metadata.width !== 2048 || metadata.height !== 2048) {
    console.error('Error: Input sprite sheet must be 2048x2048 pixels');
    process.exit(1);
  }

  const animationFrames = {
    idle: [],
    move: [],
    attack: [],
    hit: []
  };

  const frameInfo = [];

  for (let row = 0; row < 4; row++) {
    const action = ACTIONS[row];

    for (let col = 0; col < 4; col++) {
      const frame = col;

      const tile = image.clone().extract({
        left: col * SOURCE_FRAME_SIZE,
        top: row * SOURCE_FRAME_SIZE,
        width: SOURCE_FRAME_SIZE,
        height: SOURCE_FRAME_SIZE
      });

      const resized = tile.resize(TARGET_FRAME_SIZE, TARGET_FRAME_SIZE, {
        kernel: 'nearest'
      });

      const tileMeta = await resized.metadata();
      const hasAlpha = tileMeta.hasAlpha || tileMeta.channels === 4;

      const filename = `${action}_${frame}`;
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
      const filenameWithExt = `${filename}.${fileExtension}`;

      animationFrames[action].push(filenameWithExt);

      frameInfo.push({
        action,
        frame,
        file: filenameWithExt,
        width: TARGET_FRAME_SIZE,
        height: TARGET_FRAME_SIZE,
        format: format,
        sizeBytes: stats.size,
        transparent: hasAlpha
      });

      console.log(`Generated: ${filenameWithExt} (${stats.size} bytes)`);
    }
  }

  const manifest = {
    type: type,
    name: name,
    displayName: '',
    animations: animationFrames,
    frameWidth: TARGET_FRAME_SIZE,
    frameHeight: TARGET_FRAME_SIZE,
    generatedAt: new Date().toISOString()
  };

  await writeFile(
    `${outputDir}sprite-manifest.json`,
    JSON.stringify(manifest, null, 2)
  );

  console.log(`\nSuccessfully generated ${frameInfo.length} frames to ${outputDir}`);
  console.log(`Total size: ${(frameInfo.reduce((sum, f) => sum + f.sizeBytes, 0) / 1024).toFixed(2)} KB`);
  console.log(`Manifest: ${outputDir}sprite-manifest.json`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--input' && i + 1 < argv.length) {
      args.input = argv[i + 1];
    } else if (argv[i] === '--output' && i + 1 < argv.length) {
      args.output = argv[i + 1];
    } else if (argv[i] === '--type' && i + 1 < argv.length) {
      args.type = argv[i + 1];
    } else if (argv[i] === '--name' && i + 1 < argv.length) {
      args.name = argv[i + 1];
    } else if (argv[i] === '--help') {
      console.log('Usage: node split-sprites.js --input <path> --output <path> --type <adventurer|monster> --name <name>');
      console.log('  --input  Path to 2048x2048 sprite sheet');
      console.log('  --output Directory to save split sprite frames');
      console.log('  --type   Sprite type: adventurer or monster');
      console.log('  --name   Sprite name (e.g., sword-master)');
      console.log('');
      console.log('Example:');
      console.log('  node split-sprites.js --input ../Temp/spritesheet.jpg --output ../assets/sprites/adventurer/sword-master/ --type adventurer --name sword-master');
      process.exit(0);
    }
  }

  if (!args.input || !args.output || !args.type || !args.name) {
    console.log('Usage: node split-sprites.js --input <path> --output <path> --type <adventurer|monster> --name <name>');
    console.log('  --input  Path to 2048x2048 sprite sheet');
    console.log('  --output Directory to save split sprite frames');
    console.log('  --type   Sprite type: adventurer or monster');
    console.log('  --name   Sprite name (e.g., sword-master)');
    console.log('');
    console.log('Example:');
    console.log('  node split-sprites.js --input ../Temp/spritesheet.jpg --output ../assets/sprites/adventurer/sword-master/ --type adventurer --name sword-master');
    process.exit(1);
  }

  if (args.type !== 'adventurer' && args.type !== 'monster') {
    console.error('Error: --type must be either "adventurer" or "monster"');
    process.exit(1);
  }

  splitSprites(args.input, args.output, args.type, args.name);
}
