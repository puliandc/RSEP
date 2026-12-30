import Component from '../Component.js';
import { GameConfig } from '../../GameConfig.js';
import { gradient, tracePixelSteppedPath } from '../utils.js';

const ivory = [[0, '#fff8e6'], [0.6, '#f7eedc'], [1, '#e5d3ae']];
const gilded = [[0, '#fff6b3'], [0.56, '#f9db78'], [1, '#e6ab41']];

// 倒推三段自由落体。末段朝上的面就是实际骰值，三颗骰依次停稳，保留原回合计时。
function tumble(ctx, x, y, remaining, order, value) {
    const left = remaining - (3 - order) * 24;
    if (!(left > 0)) return value;
    const last = left <= 108;
    const t = last ? left / 108 : left <= 300 ? (left - 108) / 192 : ((left - 300) % 300) / 300;
    const rise = Math.round((last ? 2 : left <= 300 ? 6 : 14) * 4 * t * (1 - t));
    const angle = Math.sin(left / 49) * Math.min(0.24, left * 0.00084) * (order === 2 ? -1 : 1);
    ctx.translate(x, y - rise);
    ctx.rotate(angle);
    ctx.translate(-x, -y);
    return last ? value : (Math.floor((left - 108) / 63) + order * 2) % 6 + 1;
}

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
        this.rollRemaining = options.rollRemaining;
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
            displayVal = tumble(ctx, tx, ty, this.rollRemaining, this.seedOffset, this.value);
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

        // 槽位和下轮预告保持纯色。大骰以一条斜光带表现骨质。
        const face = this.isSaved ? '#fae49c' : GameConfig.COLORS.UI_DICE_BG;
        ctx.fillStyle = rw >= 64 ? gradient(ctx, [rx, ry, rx + rw, ry + rh], this.isSaved ? gilded : ivory, face) : face;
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
            ctx.fillStyle = 'rgba(255,255,250,0.8)';
            ctx.fillRect(rx + cut, ry + 2, rw - 2 * cut, 3);
            ctx.fillRect(rx + 2, ry + cut, 2, rh - 2 * cut - 2);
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
            if (rw < 64) {
                ctx.fillRect(px, py, s, s);
                return;
            }
            const edge = Math.max(2, Math.round(s * 0.19));
            ctx.fillRect(px + edge, py, s - 2 * edge, s);
            ctx.fillRect(px, py + edge, s, s - 2 * edge);
            ctx.fillStyle = isRed ? '#892219' : '#120f19';
            ctx.fillRect(px + edge, py, s - 2 * edge, 2);
            ctx.fillStyle = isRed ? '#e24b30' : '#493540';
            ctx.fillRect(px + edge, py + s - 2, s - 2 * edge, 2);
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
