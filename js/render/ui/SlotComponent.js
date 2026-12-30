import Component from '../Component.js';
import { GameConfig, slotHotKey } from '../../GameConfig.js';
import { drawPixelPlaque } from '../utils.js';

const bonusKey = { footwork: 'speed', subjugation: 'attack', range: 'range' };

function previewTip(type, slot, hp) {
    if (type === 'goldenBell') {
        if (slot.bestLoss < slot.loss) return slot.loss >= hp ? '原地或致命' : `原地损${slot.bestLoss}–${slot.loss}`;
        if (slot.loss >= hp) return '原地致命';
        return slot.loss ? `原地损${slot.loss}` : '原地免伤';
    }
    if (type === 'footwork') return slot.moves ? `${slot.moves}个落点` : '无处可走';
    if (type === 'range') return `射程内${slot.targets}妖`;
    if (slot.hits) return `原地${slot.hits}剑`;
    if (!slot.threshold) return '暂无目标';
    return slot.total < slot.threshold ? `差${slot.threshold - slot.total}破防` : `可破防${slot.threshold}`;
}

class SlotComponent extends Component {
    constructor({ x, y, width, height, type, current, max, baseValue = 1, turnBonus = null, assignedCount = 0, phase = 'rolling', canAcceptDie = true, isHighlighted = false, showShortcuts = true }) {
        super({ x, y, width, height });
        this.type = type;
        this.current = current ?? 0;
        this.max = max ?? current ?? 0;
        this.baseValue = baseValue;
        this.turnBonus = turnBonus;
        this.assignedCount = assignedCount;
        this.phase = phase;
        this.canAcceptDie = canAcceptDie;
        this.isHighlighted = isHighlighted;
        this.showShortcuts = showShortcuts;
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

    drawPlacement(ctx, slot, hp, x, y, w, h) {
        const mid = Math.round(x + w / 2);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e1d7cd';
        ctx.font = `bold 30px ${GameConfig.FONTS.NUM}`;
        ctx.fillText(String(this.current), mid - 46, y + 64);
        ctx.fillStyle = GameConfig.COLORS.ACTIVE;
        ctx.font = `bold 30px ${GameConfig.FONTS.UI}`;
        ctx.fillText('→', mid - 4, y + 64);
        ctx.font = `bold 37px ${GameConfig.FONTS.NUM}`;
        ctx.fillText(String(slot.total), mid + 42, y + 64);
        const defense = this.type === 'goldenBell';
        ctx.fillStyle = defense ? (slot.loss >= hp ? '#ff9187' : slot.loss ? '#ffda95' : '#82f7cd') : '#f4eddb';
        ctx.font = `bold 26px ${GameConfig.FONTS.UI}`;
        ctx.fillText(previewTip(this.type, slot, hp), mid, y + h - 21, w - 12);
    }

    draw(ctx, preview = null, hp = 0, practiceSlot = null) {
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
            : (isLockedRange ? GameConfig.COLORS.DISABLED : slotColor);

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
        ctx.fillStyle = isLockedRange ? GameConfig.COLORS.DISABLED : slotColor;
        ctx.globalAlpha = 0.22;
        ctx.fillRect(x + 4, y + 4, w - 8, 34);
        ctx.globalAlpha = 1.0;

        // Label inside top strip
        ctx.fillStyle = isLockedRange ? GameConfig.COLORS.LOCKED_TEXT : ({
            footwork: '#6cf0df', subjugation: '#ff998b', goldenBell: '#91cbff', range: '#d3a2ff'
        })[this.type];
        ctx.font = `bold 29px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, x + 12, y + 22);

        // 总值已包含地印。临时点数单列，既不重加，也不并入基础属性。
        const bonus = this.turnBonus?.[bonusKey[this.type]];
        // 首轮选骰时，箭头左侧已显示基础值。上方提示落槽，底行保留预伤或破防试算。
        const placeHere = preview && practiceSlot === this.type;
        const baseText = placeHere ? '放这里' : bonus ? `基${this.baseValue}+${bonus}` : `基${this.baseValue}`;
        ctx.fillStyle = isLockedRange ? GameConfig.COLORS.LOCKED_TEXT
            : placeHere || bonus ? GameConfig.COLORS.ACTIVE : '#d5c8b7';
        ctx.font = `bold 26px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'right';
        ctx.fillText(baseText, x + w - 10, y + 22, w - 82);

        if (preview) {
            this.drawPlacement(ctx, preview, hp, x, y, w, h);
            ctx.restore();
            return;
        }

        // Central main stat value (shifted slightly right if a mini die sits on bottom-left)
        let valueText = `${this.current}`;
        if (this.phase === 'adventurer' && (this.type === 'footwork' || this.type === 'subjugation')) {
            valueText = `${this.current}/${this.max}`;
        }

        const action = this.phase === 'adventurer';
        const compact = action || (this.phase === 'energy' && !this.assignedCount);
        const sx = Math.round(x + w / 2);
        const valueX = this.assignedCount && !action ? x + 106 : sx;
        ctx.fillStyle = isLockedRange ? GameConfig.COLORS.LOCKED_TEXT : GameConfig.COLORS.TEXT;
        ctx.font = `bold ${valueText.length >= 4 ? 32 : 38}px ${GameConfig.FONTS.NUM}`;
        ctx.textAlign = 'center';
        ctx.fillText(valueText, valueX, y + (compact ? 66 : 80), this.assignedCount && !action ? 80 : w - 12);

        if (compact && (!practiceSlot || practiceSlot === this.type || isLockedRange)) {
            const shortcut = this.showShortcuts && this.canAcceptDie ? ` [${slotHotKey(this.type)?.toUpperCase() || ''}]` : '';
            const hints = { footwork: '直2 · 斜3', subjugation: '破防出剑', goldenBell: '抵挡合击', range: '最远距离' };
            const prompt = isLockedRange ? (bonus ? '地印加成' : '固定') : this.type === 'range' ? '符箓' : '放骰';
            ctx.font = `bold 26px ${GameConfig.FONTS.UI}`;
            const guided = !action && practiceSlot === this.type;
            ctx.fillStyle = isLockedRange ? GameConfig.COLORS.LOCKED_TEXT
                : guided || this.isHighlighted ? GameConfig.COLORS.ACTIVE : '#e3d7e2';
            ctx.fillText(action ? hints[this.type] : prompt + shortcut, sx, y + h - 21, w - 16);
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
        if (extra.turnBonus !== undefined) this.turnBonus = extra.turnBonus;
        if (extra.canAcceptDie !== undefined) this.canAcceptDie = extra.canAcceptDie;
        if (extra.isHighlighted !== undefined) this.isHighlighted = extra.isHighlighted;
    }

    setAssignedCount(count) {
        this.assignedCount = count;
    }
}

export default SlotComponent;
