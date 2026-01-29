import sharp from 'sharp';
const img = sharp('/Users/lujiaxian/Documents/APP/RSPE/RSEP/Temp/御剑师角色像素精灵表单.jpg');
img.metadata().then(m => console.log(`Dimensions: ${m.width}x${m.height}, Format: ${m.format}, HasAlpha: ${m.hasAlpha}`));
