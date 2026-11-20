import Component from '../Component.js';
import { GameConfig } from '../../GameConfig.js';
import { tracePixelSteppedPath } from '../utils.js';

export default class DieComponent extends Component {
    constructor({ x, y, width, height }, value, isDragging = false, isSaved = false, options = {}) {
        const diceSize = GameConfig.UI.DICE_SIZE || 92;
        super({
            x: x || 0,
            y: y || 0,
            width: width || diceSize,
            height: height || diceSize
        });

        this.value = value || 1;
        this.isDragging = isDragging;
        this.isSaved = isSaved;
        this.isSelected = Boolean(options.isSelected);
        this.isRolling = Boolean(options.isRolling);
        this.seedOffset = options.seedOffset || 0;
    }

    setValue(value) {
        this.value = value;
    }

    setDragging(isDragging) {
        this.isDragging = isDragging;
    }

    setSaved(isSaved) {
        this.isSaved = isSaved;
    }

    draw(ctx) {
        ctx.save();

        const rx = Math.round(this.x);
        const ry = Math.round(this.y);
        const rw = Math.round(this.width);
        const rh = Math.round(this.height);
        const tx = Math.round(rx + rw / 2);
        const ty = Math.round(ry + rh / 2);

        let displayVal = this.value;

        if (this.isRolling && !this.isSaved) {
            const t = Date.now() / 55 + this.seedOffset * 3.1;
            const bounceY = -Math.abs(Math.sin(t)) * 14;
            const tilt = Math.sin(t * 1.7) * 0.18;
            ctx.translate(tx, ty + bounceY);
            ctx.rotate(tilt);
            ctx.translate(-tx, -ty);
            displayVal = (Math.floor(Date.now() / 65 + this.seedOffset * 2) % 6) + 1;
        } else if (this.isDragging) {
            ctx.translate(tx, ty - 8);
            ctx.scale(1.16, 1.16);
            ctx.translate(-tx, -ty);
        } else if (this.isSelected) {
            const floatY = Math.round(Math.sin(Date.now() / 180) * 3) - 4;
            ctx.translate(0, floatY);
        }

        const cut = Math.max(4, Math.round(rw * 0.08));

        // 1. Hard pixel drop shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        tracePixelSteppedPath(ctx, rx + 3, ry + (this.isDragging ? 10 : 5), rw, rh, cut);
        ctx.fill();

        // 2. 3D Bottom bevel face (骨骰立体暗面)
        ctx.fillStyle = this.isSaved ? '#c9932c' : GameConfig.COLORS.UI_DICE_SHADOW;
        tracePixelSteppedPath(ctx, rx, ry + 3, rw, rh, cut);
        ctx.fill();

        // 3. Top ivory/gold face (纯平涂骨白或御剑金骰)
        ctx.fillStyle = this.isSaved ? '#fae49c' : GameConfig.COLORS.UI_DICE_BG;
        tracePixelSteppedPath(ctx, rx, ry, rw, rh - 3, cut);
        ctx.fill();

        // 4. Crisp border
        ctx.lineWidth = (this.isSaved || this.isSelected) ? 3 : 2;
        ctx.strokeStyle = this.isSelected
            ? GameConfig.COLORS.ACTIVE
            : (this.isSaved ? '#d49a2a' : '#4a3b2c');
        tracePixelSteppedPath(ctx, rx, ry, rw, rh, cut);
        ctx.stroke();

        // Inner carved groove on full-size dice
        if (rw >= 64) {
            ctx.strokeStyle = this.isSaved ? 'rgba(184, 125, 20, 0.35)' : 'rgba(120, 96, 68, 0.25)';
            ctx.lineWidth = 1;
            ctx.strokeRect(rx + 7, ry + 6, rw - 14, rh - 15);
        }

        // 5. Selection brackets when clicked-to-select
        if (this.isSelected) {
            ctx.strokeStyle = '#ffe57f';
            ctx.lineWidth = 3;
            const m = -5;
            const len = 12;
            ctx.beginPath();
            // TL
            ctx.moveTo(rx + m, ry + m + len); ctx.lineTo(rx + m, ry + m); ctx.lineTo(rx + m + len, ry + m);
            // TR
            ctx.moveTo(rx + rw - m - len, ry + m); ctx.lineTo(rx + rw - m, ry + m); ctx.lineTo(rx + rw - m, ry + m + len);
            // BL
            ctx.moveTo(rx + m, ry + rh - m - len); ctx.lineTo(rx + m, ry + rh - m); ctx.lineTo(rx + m + len, ry + rh - m);
            // BR
            ctx.moveTo(rx + rw - m - len, ry + rh - m); ctx.lineTo(rx + rw - m, ry + rh - m); ctx.lineTo(rx + rw - m, ry + rh - m - len);
            ctx.stroke();
        }

        // 6. Pips (红一红四传统唐骰)
        this.drawPips(ctx, rx, ry - 1, rw, rh - 2, displayVal);

        // Saved badge tag
        if (this.isSaved && rw >= 64) {
            ctx.fillStyle = '#b82d20';
            ctx.fillRect(rx + rw - 24, ry + 4, 20, 18);
            ctx.fillStyle = '#fff5e4';
            ctx.font = `bold 12px ${GameConfig.FONTS.UI}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('剑', rx + rw - 14, ry + 13);
        }

        ctx.restore();
    }

    drawPips(ctx, rx, ry, rw, rh, val) {
        const cx = Math.round(rx + rw / 2);
        const cy = Math.round(ry + rh / 2);
        const gap = Math.round(rw * 0.24);
        const basePip = Math.max(4, Math.round(rw * 0.15));

        const isRed = (val === 1 || val === 4);
        const mainColor = isRed ? '#c93022' : GameConfig.COLORS.UI_DICE_INK;

        const drawSquarePip = (dx, dy, size = basePip) => {
            const s = Math.max(4, Math.round(size));
            const px = Math.round(cx + dx - s / 2);
            const py = Math.round(cy + dy - s / 2);
            // recessed bevel highlight
            ctx.fillStyle = 'rgba(255,255,255,0.5)';
            ctx.fillRect(px, py + 1, s, s);
            ctx.fillStyle = mainColor;
            ctx.fillRect(px, py, s, s);
        };

        if (val === 1) {
            const big = Math.max(8, Math.round(rw * 0.28));
            drawSquarePip(0, 0, big);
            // Inner bright core on Ace pip
            if (rw >= 60) {
                ctx.fillStyle = '#ff796b';
                ctx.fillRect(cx - 3, cy - 3, 4, 4);
            }
        } else if (val === 2) {
            drawSquarePip(0, -gap);
            drawSquarePip(0, gap);
        } else if (val === 3) {
            drawSquarePip(-gap, -gap);
            drawSquarePip(0, 0);
            drawSquarePip(gap, gap);
        } else if (val === 4) {
            drawSquarePip(-gap, -gap);
            drawSquarePip(gap, -gap);
            drawSquarePip(-gap, gap);
            drawSquarePip(gap, gap);
        } else if (val === 5) {
            drawSquarePip(-gap, -gap);
            drawSquarePip(gap, -gap);
            drawSquarePip(0, 0);
            drawSquarePip(-gap, gap);
            drawSquarePip(gap, gap);
        } else if (val === 6) {
            drawSquarePip(-gap, -gap);
            drawSquarePip(gap, -gap);
            drawSquarePip(-gap, 0);
            drawSquarePip(gap, 0);
            drawSquarePip(-gap, gap);
            drawSquarePip(gap, gap);
        }
    }
}
