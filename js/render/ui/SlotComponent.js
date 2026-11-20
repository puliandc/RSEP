import Component from '../Component.js';
import { GameConfig } from '../../GameConfig.js';
import { drawPixelPlaque } from '../utils.js';

class SlotComponent extends Component {
    constructor({ x, y, width, height, type, current, max, baseValue = 1, assignedCount = 0, phase = 'rolling', canAcceptDie = true, isHighlighted = false }) {
        super({ x, y, width, height });
        this.type = type;
        this.current = current ?? 0;
        this.max = max ?? current ?? 0;
        this.baseValue = baseValue;
        this.assignedCount = assignedCount;
        this.phase = phase;
        this.canAcceptDie = canAcceptDie;
        this.isHighlighted = isHighlighted;
        this.remaining = 0;
    }

    _getSlotColor() {
        switch (this.type) {
            case 'footwork':
                return GameConfig.COLORS.FOOTWORK;
            case 'subjugation':
                return GameConfig.COLORS.ATTACK;
            case 'goldenBell':
                return GameConfig.COLORS.DEFENSE;
            case 'range':
                return GameConfig.COLORS.RANGE;
            default:
                return GameConfig.COLORS.TEXT_DIM;
        }
    }

    _getSlotLabel() {
        switch (this.type) {
            case 'footwork':
                return GameConfig.TEXT.FOOTWORK;
            case 'subjugation':
                return GameConfig.TEXT.SUBJUGATION;
            case 'goldenBell':
                return GameConfig.TEXT.GOLDEN_BELL;
            case 'range':
                return GameConfig.TEXT.RANGE;
            default:
                return '';
        }
    }

    _getShortcutHint() {
        switch (this.type) {
            case 'footwork': return 'Q';
            case 'subjugation': return 'W';
            case 'goldenBell': return 'E';
            case 'range': return 'R';
            default: return '';
        }
    }

    draw(ctx) {
        const x = Math.round(this.x);
        const y = Math.round(this.y);
        const w = Math.round(this.width);
        const h = Math.round(this.height);

        const slotColor = this._getSlotColor();
        const labelText = this._getSlotLabel();
        const isLockedRange = this.type === 'range' && !this.canAcceptDie && this.assignedCount === 0;

        let bg = '#1e1929';
        if (this.assignedCount > 0) {
            bg = '#292238';
        } else if (isLockedRange) {
            bg = '#171420';
        }

        const border = this.isHighlighted
            ? GameConfig.COLORS.ACTIVE
            : (isLockedRange ? '#473d56' : slotColor);

        drawPixelPlaque(ctx, x, y, w, h, {
            bg,
            border,
            innerBorder: this.assignedCount > 0 ? slotColor : null,
            cut: 6,
            borderWidth: (this.assignedCount > 0 || this.isHighlighted) ? 3 : 2,
            shadowOffset: 4,
            cornerStuds: false
        });

        ctx.save();

        // Top colored header strip
        ctx.fillStyle = isLockedRange ? 'rgba(176, 107, 227, 0.14)' : slotColor;
        ctx.globalAlpha = isLockedRange ? 0.55 : 0.22;
        ctx.fillRect(x + 4, y + 4, w - 8, 28);
        ctx.globalAlpha = 1.0;

        // Label inside top strip
        ctx.fillStyle = isLockedRange ? '#9d8bb0' : slotColor;
        ctx.font = `bold 19px ${GameConfig.FONTS.TITLE}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, x + 12, y + 18);

        // Base stat tag on top right
        ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
        ctx.font = `bold 13px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'right';
        ctx.fillText(`基${this.baseValue}`, x + w - 10, y + 18);

        // Central main stat value (shifted slightly right if a mini die sits on bottom-left)
        let valueText = `${this.current}`;
        if (this.phase === 'adventurer' && (this.type === 'footwork' || this.type === 'subjugation')) {
            valueText = `${this.current}/${this.max}`;
        }

        const valueCenterX = this.assignedCount > 0 ? Math.round(x + w * 0.63) : Math.round(x + w / 2);
        const valueCenterY = Math.round(y + h * 0.60);

        ctx.fillStyle = isLockedRange ? '#cfc3dc' : GameConfig.COLORS.TEXT;
        ctx.font = `bold ${valueText.length > 3 ? 28 : 34}px ${GameConfig.FONTS.NUM}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(valueText, valueCenterX, valueCenterY);

        // Bottom status hint (empty drop target prompt or range lock prompt)
        ctx.font = `bold 12px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'center';
        if (this.assignedCount === 0 && this.phase === 'energy') {
            if (this.type === 'range') {
                ctx.fillStyle = this.canAcceptDie ? GameConfig.COLORS.ACTIVE : '#6f6480';
                ctx.fillText(this.canAcceptDie ? '✦ 符箓可配 [R]' : '固有射程', Math.round(x + w / 2), y + h - 13);
            } else {
                ctx.fillStyle = this.isHighlighted ? GameConfig.COLORS.ACTIVE : '#7e768c';
                ctx.fillText(`置入气运骰 [${this._getShortcutHint()}]`, Math.round(x + w / 2), y + h - 13);
            }
        } else if (this.phase === 'adventurer') {
            const subHints = {
                footwork: '直2 / 斜3',
                subjugation: '耗敌防伤1',
                goldenBell: '整除减伤',
                range: `可击${this.current}格`
            };
            ctx.fillStyle = '#8d849c';
            ctx.textAlign = this.assignedCount > 0 ? 'right' : 'center';
            ctx.fillText(
                subHints[this.type] || '',
                this.assignedCount > 0 ? (x + w - 10) : Math.round(x + w / 2),
                y + h - 13
            );
        }

        ctx.restore();
    }

    updateValues(current, max, assignedCount, phase, remaining, extra = {}) {
        this.current = current;
        this.max = max;
        if (assignedCount !== undefined) this.assignedCount = assignedCount;
        if (phase !== undefined) this.phase = phase;
        if (remaining !== undefined) this.remaining = remaining;
        if (extra.baseValue !== undefined) this.baseValue = extra.baseValue;
        if (extra.canAcceptDie !== undefined) this.canAcceptDie = extra.canAcceptDie;
        if (extra.isHighlighted !== undefined) this.isHighlighted = extra.isHighlighted;
    }

    setAssignedCount(count) {
        this.assignedCount = count;
    }
}

export default SlotComponent;
