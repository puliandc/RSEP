import { GameConfig } from './GameConfig.js';
import { drawPixelPlaque } from './render/utils.js';

export class ToastManager {
    constructor(eventBus = null) {
        this.activeToast = null;
        this.animationStartTime = 0;
        this.eventBus = eventBus;

        if (this.eventBus) {
            this.eventBus.on('TOAST_SHOW', (data) => this.show(data.message, data.type));
        }

        this.CONFIG = {
            DURATION: 1120,
            FADE_IN: 95,
            FADE_OUT: 130,
            Y_POS: GameConfig.UI.THREAT_BAR_Y + GameConfig.UI.THREAT_BAR_HEIGHT / 2
        };
    }

    clear() {
        this.activeToast = null;
    }

    show(message, type = 'info') {
        this.activeToast = { message, type };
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


        if (elapsed < this.CONFIG.FADE_IN) {
            opacity = elapsed / this.CONFIG.FADE_IN;
        } else if (elapsed > this.CONFIG.FADE_IN + this.CONFIG.DURATION) {
            const fadeElapsed = elapsed - (this.CONFIG.FADE_IN + this.CONFIG.DURATION);
            opacity = 1 - (fadeElapsed / this.CONFIG.FADE_OUT);
        }

        if (opacity <= 0) return;

        const { message, type } = this.activeToast;
        const x = Math.round(GameConfig.DESIGN_WIDTH / 2);
        const y = Math.round(this.CONFIG.Y_POS);

        ctx.save();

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
        const h = GameConfig.UI.THREAT_BAR_HEIGHT;
        const rx = Math.round(x - w / 2);
        const ry = Math.round(y - h / 2);

        drawPixelPlaque(ctx, rx, ry, w, h, {
            bg: '#161220',
            border: borderColor,
            innerBorder: 'rgba(255, 240, 200, 0.14)',
            cut: 5,
            borderWidth: 2,
            shadowOffset: 0,
            cornerStuds: false
        });

        ctx.globalAlpha = opacity;
        ctx.fillStyle = borderColor;
        ctx.fillRect(rx + 10, ry + 8, 58, h - 16);
        ctx.fillStyle = '#14101c';
        ctx.font = `bold 21px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagText, rx + 39, y);

        // Centered message in remaining width
        ctx.fillStyle = GameConfig.COLORS.TEXT;
        ctx.font = `bold 25px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(message, rx + 74 + Math.round((w - 94) / 2), y, w - 94);
        ctx.restore();
    }
}
