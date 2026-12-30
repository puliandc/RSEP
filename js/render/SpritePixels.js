// 像素精灵的白底残色只出现在透明边缘。保护实心的白衣和有色的招式光效。
function isEdge(data, i, width, height) {
    const x = (i / 4) % width;
    const row = width * 4;
    if (x === 0 || x === width - 1 || i < row || i >= row * (height - 1)) return true;
    for (let j = i - row; j <= i + row; j += row) {
        if (!data[j - 1] || !data[j + 3] || !data[j + 7]) return true;
    }
    return false;
}

// 御剑师待机第 1、3 帧的剑独占原图 70..85 列。翻转至剑尖朝上，
// 将剑尖落在第 15 行附近，和另外两帧（第 20 行）之间只保留轻微起伏。
function invertedSword(src) {
    return /\/sword-master\/idle_[02]\.png$/.test(src);
}

// 无法读写离屏像素时，保留原缓存和丢图恢复行为。只在绘制时单独翻正剑所在的右上角。
const rawSwords = new WeakSet();

export function markRawFrame(image, src) {
    if (image?.width === 100 && image.height === 100 && invertedSword(src)) rawSwords.add(image);
}

export function drawRawSword(ctx, image, x, y, width, height) {
    if (!rawSwords.has(image) || !width || !height || !ctx.scale || !ctx.translate) return false;
    const left = Math.round(width * 0.7);
    const top = Math.round(height * 0.69);
    ctx.drawImage(image, 0, 0, 70, 100, x, y, left, height);
    ctx.drawImage(image, 70, 69, 30, 31, x + left, y + top, width - left, height - top);
    ctx.save();
    try {
        ctx.translate(x + left, y + top);
        ctx.scale(1, -1);
        ctx.drawImage(image, 70, 0, 30, 69, 0, 0, width - left, top);
    } finally {
        ctx.restore();
    }
    return true;
}

export function prepareSpritePixels({ data, width, height }, src) {
    const fringe = [];
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0 || data[i + 3] >= 220) continue;
        const low = Math.min(data[i], data[i + 1], data[i + 2]);
        const high = Math.max(data[i], data[i + 1], data[i + 2]);
        if (low >= 110 && high - low <= 45 && isEdge(data, i, width, height)) fringe.push(i + 3);
    }
    // 收集完再清除，避免沿着同色像素向角色内部扩散。
    for (const alpha of fringe) data[alpha] = 0;
    if (width !== 100 || height !== 100 || !invertedSword(src)) return;
    const row = new Uint8ClampedArray(16 * 4);
    for (let top = 8, bottom = 60; top < bottom; top++, bottom--) {
        const a = (top * width + 70) * 4;
        const b = (bottom * width + 70) * 4;
        row.set(data.subarray(a, a + row.length));
        data.copyWithin(a, b, b + row.length);
        data.set(row, b);
    }
}
