import sharp from 'sharp';
const img = sharp('/Users/lujiaxian/Documents/APP/RSPE/RSEP/Temp/飞头蛮怪物像素精灵表单_修正版.png');
img.metadata().then(m => console.log(`Dimensions: ${m.width}x${m.height}, Format: ${m.format}, HasAlpha: ${m.hasAlpha}, Channels: ${m.channels}`));
