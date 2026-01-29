import sharp from 'sharp';
const img = sharp('/Users/lujiaxian/Documents/APP/RSPE/RSEP/Temp/刑天舞者角色像素精灵表单_无血条版.png');
img.metadata().then(m => console.log(`Dimensions: ${m.width}x${m.height}, Format: ${m.format}, HasAlpha: ${m.hasAlpha}`));
