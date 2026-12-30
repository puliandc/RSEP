import Component from '../Component.js';
import { GameConfig } from '../../GameConfig.js';
import { drawPixelPlaque, gradient } from '../utils.js';

const cinnabarStops = [[0, '#d84b31'], [0.46, '#b93224'], [1, '#83231e']];
const goldStops = [[0, '#ffdf8d'], [0.46, '#edbf65'], [1, '#c18634']];

class ButtonComponent extends Component {
    constructor({ x, y, width, height, label, subLabel = '', enabled = true, primary = true, variant = null, fontSize = null, subFontSize = 14, onClick }) {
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
        this.subFontSize = subFontSize;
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
            textColor = '#aaa3b3';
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

        if (this.enabled && this.primary) {
            const stops = this.variant === 'cinnabar' ? cinnabarStops : goldStops;
            bgColor = gradient(ctx, [x, y, x, y + h], stops, bgColor);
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
        if (this.enabled && this.primary && w >= 280) {
            ctx.fillStyle = this.variant === 'cinnabar' ? '#efbd7e' : '#935e21';
            const middle = Math.round(y + h / 2);
            for (const side of [x + 18, x + w - 18]) {
                ctx.fillRect(side - 2, middle - 8, 4, 16);
                ctx.fillRect(side - 5, middle - 3, 10, 6);
            }
        }
        const maxWidth = w - (this.primary && w >= 280 ? 60 : 16);
        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (this.subLabel) {
            ctx.font = `bold ${this.fontSize}px ${GameConfig.FONTS.TITLE}`;
            ctx.fillText(this.label, Math.round(x + w / 2), Math.round(y + h * 0.38), maxWidth);
            ctx.font = `bold ${this.subFontSize}px ${GameConfig.FONTS.UI}`;
            ctx.globalAlpha = 0.85;
            ctx.fillText(this.subLabel, Math.round(x + w / 2), Math.round(y + h * 0.73), maxWidth);
        } else {
            ctx.font = `bold ${this.fontSize}px ${GameConfig.FONTS.TITLE}`;
            ctx.fillText(this.label, Math.round(x + w / 2), Math.round(y + h / 2 + 1), maxWidth);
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

// 每个命中矩形只保留一个组件，换布局时旧矩形和组件一起释放。
const buttons = new WeakMap();

export function drawAction(ctx, rect, label, {
    subLabel = '', enabled = true, primary = true, variant = null, fontSize = 32, subFontSize = 22
} = {}) {
    let button = buttons.get(rect);
    if (!button) {
        button = new ButtonComponent({ x: rect.x, y: rect.y, width: rect.w, height: rect.h, label });
        buttons.set(rect, button);
    } else if (button.x !== rect.x || button.y !== rect.y || button.w !== rect.w || button.h !== rect.h) {
        button.setBounds({ x: rect.x, y: rect.y, width: rect.w, height: rect.h });
    }
    button.label = label;
    button.subLabel = subLabel;
    button.primary = primary;
    button.enabled = enabled;
    button.variant = variant;
    button.fontSize = fontSize;
    button.subFontSize = subFontSize;
    button.draw(ctx);
}

export default ButtonComponent;
