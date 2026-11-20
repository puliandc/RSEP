import Component from '../Component.js';
import { GameConfig } from '../../GameConfig.js';
import { drawPixelPlaque } from '../utils.js';

class ButtonComponent extends Component {
    constructor({ x, y, width, height, label, subLabel = '', enabled = true, primary = true, variant = null, fontSize = null, onClick }) {
        super({ x, y, width, height });
        this.label = label;
        this.subLabel = subLabel;
        this.enabled = enabled;
        this.primary = primary;
        this.variant = variant; // 'cinnabar' | 'gold' | 'ghost' | null
        this.onClick = onClick || null;
        this.borderRadius = 6;
        this.borderWidth = 3;
        this.fontSize = fontSize || (height < 64 ? 22 : 28);
    }

    draw(ctx) {
        const x = Math.round(this.x);
        const y = Math.round(this.y);
        const w = Math.round(this.width);
        const h = Math.round(this.height);

        let bgColor, borderColor, innerBorder, textColor;

        if (!this.enabled) {
            bgColor = '#262230';
            borderColor = '#4c4658';
            innerBorder = null;
            textColor = '#7d7588';
        } else if (this.variant === 'cinnabar') {
            bgColor = '#b93224';
            borderColor = '#f4c867';
            innerBorder = '#e66c5c';
            textColor = '#fff7e8';
        } else if (this.primary) {
            bgColor = GameConfig.COLORS.PRIMARY;
            borderColor = '#fff0b8';
            innerBorder = '#8c621d';
            textColor = '#18120c';
        } else {
            bgColor = GameConfig.COLORS.UI_BUTTON;
            borderColor = GameConfig.COLORS.UI_BORDER_SUB;
            innerBorder = 'rgba(223, 177, 91, 0.2)';
            textColor = GameConfig.COLORS.TEXT;
        }

        drawPixelPlaque(ctx, x, y, w, h, {
            bg: bgColor,
            border: borderColor,
            innerBorder: innerBorder,
            cut: Math.min(8, Math.max(4, Math.floor(h / 10))),
            borderWidth: this.enabled && this.primary ? 3 : 2,
            shadowOffset: this.enabled ? 4 : 2,
            cornerStuds: this.enabled && w >= 200 && h >= 70
        });

        ctx.save();
        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (this.subLabel) {
            ctx.font = `bold ${this.fontSize}px ${GameConfig.FONTS.TITLE}`;
            ctx.fillText(this.label, Math.round(x + w / 2), Math.round(y + h * 0.38));
            ctx.font = `bold 14px ${GameConfig.FONTS.UI}`;
            ctx.globalAlpha = 0.85;
            ctx.fillText(this.subLabel, Math.round(x + w / 2), Math.round(y + h * 0.73));
        } else {
            ctx.font = `bold ${this.fontSize}px ${GameConfig.FONTS.TITLE}`;
            ctx.fillText(this.label, Math.round(x + w / 2), Math.round(y + h / 2 + 1));
        }
        ctx.restore();
    }

    handlePointerDown(x, y) {
        if (!this.enabled || !this.onClick) {
            return false;
        }

        if (this.contains(x, y)) {
            this.onClick();
            return true;
        }

        return false;
    }

    setLabel(label) {
        this.label = label;
    }

    setSubLabel(subLabel) {
        this.subLabel = subLabel;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
    }

    setPrimary(primary) {
        this.primary = primary;
    }

    setOnClick(onClick) {
        this.onClick = onClick;
    }
}

export default ButtonComponent;
