import { GameConfig } from './GameConfig.js';
import { drawPixelPlaque } from './render/utils.js';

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
            DURATION: 1300,
            FADE_IN: 130,
            FADE_OUT: 200,
            Y_POS: 146
        };
    }

    clear() {
        this.activeToast = null;
        this.queue = [];
    }

    show(message, type = 'info') {
        this.activeToast = {
            message,
            type,
            timestamp: Date.now()
        };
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

        if (elapsed < this.CONFIG.FADE_IN) {
            opacity = elapsed / this.CONFIG.FADE_IN;
            yOffset = -10 * (1 - opacity);
        } else if (elapsed > this.CONFIG.FADE_IN + this.CONFIG.DURATION) {
            const fadeElapsed = elapsed - (this.CONFIG.FADE_IN + this.CONFIG.DURATION);
            opacity = 1 - (fadeElapsed / this.CONFIG.FADE_OUT);
            yOffset = -6 * (fadeElapsed / this.CONFIG.FADE_OUT);
        }

        if (opacity <= 0) return;

        const { message, type } = this.activeToast;
        const x = Math.round(GameConfig.DESIGN_WIDTH / 2);
        const y = Math.round(this.CONFIG.Y_POS + yOffset);

        ctx.save();
        ctx.globalAlpha = opacity;

        let borderColor = GameConfig.COLORS.UI_BORDER;
        let tagText = '卷宗';
        if (type === 'error') {
            borderColor = GameConfig.COLORS.TOAST_ERROR;
            tagText = '受阻';
        } else if (type === 'warning') {
            borderColor = GameConfig.COLORS.TOAST_WARNING;
            tagText = '警示';
        } else if (type === 'success') {
            borderColor = GameConfig.COLORS.TOAST_SUCCESS;
            tagText = '破阵';
        } else if (type === 'special') {
            borderColor = GameConfig.COLORS.TOAST_SPECIAL;
            tagText = '秘术';
        }

        const w = GameConfig.DESIGN_WIDTH - GameConfig.UI.MARGIN * 2;
        const h = 46;
        const rx = Math.round(x - w / 2);
        const ry = Math.round(y - h / 2);

        drawPixelPlaque(ctx, rx, ry, w, h, {
            bg: '#161220',
            border: borderColor,
            innerBorder: 'rgba(255, 240, 200, 0.14)',
            cut: 5,
            borderWidth: 2,
            shadowOffset: 3,
            cornerStuds: false
        });

        // Tag pill on left
        ctx.fillStyle = borderColor;
        ctx.fillRect(rx + 10, ry + 8, 52, h - 16);
        ctx.fillStyle = '#14101c';
        ctx.font = `bold 14px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagText, rx + 36, y);

        // Centered message in remaining width
        ctx.fillStyle = GameConfig.COLORS.TEXT;
        ctx.font = `bold 18px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(message, rx + 66 + (w - 86) / 2, y);

        // Right accent diamond
        ctx.fillStyle = borderColor;
        ctx.font = `14px ${GameConfig.FONTS.SERIF}`;
        ctx.fillText('◆', rx + w - 18, y);

        ctx.restore();
    }
}
