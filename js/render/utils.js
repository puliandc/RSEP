/**
 * Canvas Rendering Utility Functions
 * 古画诡境 · 像素阶梯框体与朱砂印章绘制工具集
 */

import { GameConfig } from '../GameConfig.js';

// 线性渐变用两个端点，径向渐变用两组圆心和半径。部分设备会在添加色标时才报错。
export function gradient(ctx, points, stops, fallback = null) {
    try {
        const paint = points.length === 4
            ? ctx.createLinearGradient?.(...points)
            : ctx.createRadialGradient?.(...points);
        if (!paint?.addColorStop) return fallback;
        for (const [at, color] of stops) paint.addColorStop(at, color);
        return paint;
    } catch {
        return fallback;
    }
}

/**
 * 像素阶梯切角路径（替代平滑圆角，呈现高对比度画卷木刻像素质感）
 */
export function tracePixelSteppedPath(ctx, x, y, w, h, cut = 6) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    const c = Math.max(2, Math.min(Math.floor(Math.min(rw, rh) / 4), Math.round(cut)));

    const half = Math.round(c / 2);
    ctx.beginPath();
    ctx.moveTo(rx + c, ry);
    ctx.lineTo(rx + rw - c, ry);
    ctx.lineTo(rx + rw - c, ry + half);
    ctx.lineTo(rx + rw, ry + half);
    ctx.lineTo(rx + rw, ry + rh - half);
    ctx.lineTo(rx + rw - c, ry + rh - half);
    ctx.lineTo(rx + rw - c, ry + rh);
    ctx.lineTo(rx + c, ry + rh);
    ctx.lineTo(rx + c, ry + rh - half);
    ctx.lineTo(rx, ry + rh - half);
    ctx.lineTo(rx, ry + half);
    ctx.lineTo(rx + c, ry + half);
    ctx.closePath();
}

/**
 * 兼容旧接口：内部自动使用像素阶梯切角路径
 */
export function drawRoundedRect(ctx, x, y, w, h, r = 8) {
    tracePixelSteppedPath(ctx, x, y, w, h, Math.max(4, Math.min(10, Math.round(r * 0.7))));
}

/**
 * 绘制高质感像素阶梯牌匾/框体（固定硬阴影 + 双层金石描边 + 四角回纹钉）
 */
export function drawPixelPlaque(ctx, x, y, w, h, opts = {}) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    const {
        bg = GameConfig.COLORS.UI_PANEL,
        border = GameConfig.COLORS.UI_BORDER,
        innerBorder = GameConfig.COLORS.UI_BORDER_SUB,
        shadowColor = 'rgba(0, 0, 0, 0.55)',
        shadowOffset = 4,
        cut = 6,
        borderWidth = 3,
        cornerStuds = true
    } = opts;

    ctx.save();

    if (shadowOffset > 0) {
        ctx.fillStyle = shadowColor;
        tracePixelSteppedPath(ctx, rx + 2, ry + shadowOffset, rw, rh, cut);
        ctx.fill();
    }

    ctx.fillStyle = bg;
    tracePixelSteppedPath(ctx, rx, ry, rw, rh, cut);
    ctx.fill();

    // fill 不清除当前路径，描边直接复用同一圈切角。
    ctx.lineWidth = borderWidth;
    ctx.strokeStyle = border;
    ctx.stroke();

    if (innerBorder && rw > 24 && rh > 24) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = innerBorder;
        ctx.strokeRect(rx + 6, ry + 6, rw - 12, rh - 12);
    }

    if (cornerStuds && rw >= 80 && rh >= 48) {
        ctx.fillStyle = border;
        const inset = 9;
        const s = 4;
        ctx.fillRect(rx + inset, ry + inset, s, s);
        ctx.fillRect(rx + rw - inset - s, ry + inset, s, s);
        ctx.fillRect(rx + inset, ry + rh - inset - s, s, s);
        ctx.fillRect(rx + rw - inset - s, ry + rh - inset - s, s, s);
    }

    ctx.restore();
}

/**
 * 绘制传统双框古卷面板（兼容旧版 drawPanel 签名）
 */
export function drawPanel(ctx, x, y, w, h, title, innerBorderColor = '#6e5835') {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);

    drawPixelPlaque(ctx, rx, ry, rw, rh, {
        bg: GameConfig.COLORS.UI_PANEL,
        border: GameConfig.COLORS.UI_BORDER,
        innerBorder: innerBorderColor,
        cut: 8,
        borderWidth: 3,
        shadowOffset: 5
    });

    if (title) {
        ctx.save();
        ctx.fillStyle = 'rgba(223, 177, 91, 0.12)';
        ctx.fillRect(rx + 7, ry + 7, rw - 14, 42);

        ctx.strokeStyle = innerBorderColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rx + 10, ry + 49);
        ctx.lineTo(rx + rw - 10, ry + 49);
        ctx.stroke();

        ctx.fillStyle = GameConfig.COLORS.PRIMARY;
        ctx.font = `bold 26px ${GameConfig.FONTS.TITLE}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, Math.round(rx + rw / 2), ry + 28);
        ctx.restore();
    }
}

/**
 * 绘制朱砂方印（用于门派徽记、封印、大捷盖章）
 */
export function drawCinnabarSeal(ctx, x, y, size, charText, bg = '#b82d20') {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rs = Math.round(size);

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(rx + 2, ry + 3, rs, rs);

    ctx.fillStyle = bg;
    ctx.fillRect(rx, ry, rs, rs);

    ctx.strokeStyle = '#f6e7ce';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx + 3, ry + 3, rs - 6, rs - 6);

    ctx.fillStyle = '#fff5e4';
    ctx.font = `bold ${Math.round(rs * 0.56)}px ${GameConfig.FONTS.TITLE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(charText, Math.round(rx + rs / 2), Math.round(ry + rs / 2 + 1));
    ctx.restore();
}

/**
 * 绘制清晰锐利的像素心形（道行血量格）
 */
const heartRuns = [[1, 0, 2, 1], [4, 0, 2, 1], [0, 1, 7, 2], [1, 3, 5, 1], [2, 4, 3, 1], [3, 5, 1, 1]];

export function drawPixelHeart(ctx, cx, cy, scale = 3, filled = true, fillColor = '#e55344') {
    const s = Math.max(2, Math.round(scale));
    const startX = Math.round(cx - (7 * s) / 2);
    const startY = Math.round(cy - (6 * s) / 2);

    ctx.save();
    // 合并同色连续的像素块，保留原本的 7 × 6 轮廓和投影偏移。
    for (const shadow of [true, false]) {
        ctx.fillStyle = shadow ? '#140c10' : filled ? fillColor : '#3a3242';
        for (const [x, y, w, h] of heartRuns) {
            ctx.fillRect(startX + x * s + (shadow ? 1 : 0), startY + y * s + (shadow ? 2 : 0), w * s, h * s);
        }
    }

    // Highlight pixel on top-left lobe when filled
    if (filled) {
        ctx.fillStyle = '#ffaba0';
        ctx.fillRect(startX + 1 * s, startY + 1 * s, s, s);
    }
    ctx.restore();
}
