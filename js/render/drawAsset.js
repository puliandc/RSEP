import { drawRawSword } from './SpritePixels.js';

// 图片 onload 后也可能失去解码数据。只隔离出错的对象，允许同一路径的新图正常显示。
const failed = new WeakSet();
const watchers = new WeakMap();

// 每个加载器只收到自己的绘制错误。弱键不延长图片寿命，标记本身不引用游戏实例。
export function watchAsset(image, signal) {
    watchers.set(image, signal);
}

export function isFailedAsset(image) {
    return failed.has(image);
}

// 恢复前台时，原先完成解码的图也可能在首次绘制前就丢掉宽高。
export function lostImage(image) {
    return image && (isFailedAsset(image) || image.width === 0 || image.height === 0);
}

export function drawAsset(ctx, image, ...rect) {
    if (!image || isFailedAsset(image)) return false;
    try {
        if (image.width !== 0 && image.height !== 0) {
            if (rect.length !== 4 || !drawRawSword(ctx, image, ...rect)) ctx.drawImage(image, ...rect);
            return true;
        }
    } catch {
        // 保留调用方的 save/restore 和同帧替代绘制。
    }
    failed.add(image);
    const signal = watchers.get(image);
    if (signal) signal.pending = true;
    console.warn('[RSEP] 图片已失效，使用备用画面');
    return false;
}

// 不改动帧序、动作时长和回调。仅本次绘制改用同一动作的下一张有效帧。
export function drawFrames(ctx, frames, index, x, y, size) {
    if (!frames?.length) return false;
    for (let i = 0; i < frames.length; i++) {
        const frame = frames[(index + i) % frames.length];
        if (drawAsset(ctx, frame, x, y, size, size)) return true;
    }
    return false;
}

export function drawSprite(ctx, manager, entity, x, y, size, facingLeft) {
    const frame = manager.getCurrentFrame(entity, x, y);
    if (!frame) return false;
    const state = manager.animations?.get(entity);
    const mirror = (facingLeft ?? state?.mirror) && ctx.scale && ctx.translate && ctx.save && ctx.restore;
    if (mirror) ctx.save();
    try {
        if (mirror) {
            ctx.translate(Math.round(x * 2 + size), 0);
            ctx.scale(-1, 1);
        }
        if (drawAsset(ctx, frame, x, y, size, size)) return true;
        if (!state) return false;
        if (!state.frameLimit && drawFrames(ctx, state.frames, state.currentFrameIndex + 1, x, y, size)) return true;
        const idle = manager.spriteCache?.get(state.spriteId)?.get('idle');
        return state.animationName !== 'idle' && drawFrames(ctx, idle, 0, x, y, size);
    } finally {
        if (mirror) ctx.restore();
    }
}
