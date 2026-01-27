import { GameConfig } from './GameConfig.js';

export class ToastManager {
    constructor(eventBus = null) {
        this.activeToast = null;
        this.queue = [];
        this.animationStartTime = 0;
        this.eventBus = eventBus;

        if (this.eventBus) {
            this.eventBus.on('TOAST_SHOW', (data) => this.show(data.message, data.type));
        }

        this.CONFIG = {
            DURATION: 1500,
            FADE_IN: 200,
            FADE_OUT: 200,
            Y_POS: 350
        };
    }

    show(message, type = 'info') {
        const toast = {
            message,
            type,
            timestamp: Date.now()
        };

        // If something is showing, queue it (or replace if generic?).
        // Let's replace simple queue logic: Immediate override if priority?
        // Proposal says "Queue: Max 1 displayed, new replaces old".

        // Simply overwrite active toast for instant feedback
        this.activeToast = toast;
        this.animationStartTime = Date.now();
    }

    render(ctx) {
        if (!this.activeToast) return;

        const now = Date.now();
        const elapsed = now - this.animationStartTime;
        const totalDuration = this.CONFIG.FADE_IN + this.CONFIG.DURATION + this.CONFIG.FADE_OUT;

        if (elapsed > totalDuration) {
            this.activeToast = null;
            return;
        }

        let opacity = 1;
        let yOffset = 0;

        // Fade In
        if (elapsed < this.CONFIG.FADE_IN) {
            opacity = elapsed / this.CONFIG.FADE_IN;
            yOffset = -20 * (1 - opacity); // Slide down
        }
        // Fade Out
        else if (elapsed > this.CONFIG.FADE_IN + this.CONFIG.DURATION) {
            const fadeElapsed = elapsed - (this.CONFIG.FADE_IN + this.CONFIG.DURATION);
            opacity = 1 - (fadeElapsed / this.CONFIG.FADE_OUT);
            yOffset = -10 * (fadeElapsed / this.CONFIG.FADE_OUT); // Slide up slightly
        }

        if (opacity <= 0) return;

        const { message, type } = this.activeToast;
        const x = GameConfig.DESIGN_WIDTH / 2;
        const y = this.CONFIG.Y_POS + yOffset;

        ctx.save();
        ctx.globalAlpha = opacity;

        // Determine colors based on type
        let borderColor = GameConfig.COLORS.UI_BORDER;
        if (type === 'error') borderColor = GameConfig.COLORS.TOAST_ERROR;
        if (type === 'warning') borderColor = GameConfig.COLORS.TOAST_WARNING;
        if (type === 'success') borderColor = GameConfig.COLORS.TOAST_SUCCESS;
        if (type === 'special') borderColor = GameConfig.COLORS.TOAST_SPECIAL;

        ctx.font = 'bold 28px "Songti SC", serif';
        const textMetrics = ctx.measureText(message);
        const paddingX = 40;
        const paddingY = 20;
        const w = textMetrics.width + paddingX * 2;
        const h = 28 + paddingY * 2; // Approx text height 28

        // Draw Bg - 使用兼容方式绘制圆角矩形
        ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.beginPath();
        const r = 12;
        const rx = x - w / 2;
        const ry = y - h / 2;
        // 绘制圆角矩形
        ctx.moveTo(rx + r, ry);
        ctx.lineTo(rx + w - r, ry);
        ctx.quadraticCurveTo(rx + w, ry, rx + w, ry + r);
        ctx.lineTo(rx + w, ry + h - r);
        ctx.quadraticCurveTo(rx + w, ry + h, rx + w - r, ry + h);
        ctx.lineTo(rx + r, ry + h);
        ctx.quadraticCurveTo(rx, ry + h, rx, ry + h - r);
        ctx.lineTo(rx, ry + r);
        ctx.quadraticCurveTo(rx, ry, rx + r, ry);
        ctx.fill();

        // Draw Border
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 3;
        ctx.stroke();

        // Draw Text
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(message, x, y);

        ctx.restore();
    }
}
