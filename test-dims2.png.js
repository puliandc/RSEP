import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
const input = process.argv[2] ?? fileURLToPath(new URL('./Temp/飞头蛮怪物像素精灵表单_修正版.png', import.meta.url));
const img = sharp(input);
img.metadata().then(m => console.log(`Dimensions: ${m.width}x${m.height}, Format: ${m.format}, HasAlpha: ${m.hasAlpha}, Channels: ${m.channels}`));
