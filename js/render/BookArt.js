import { GameConfig } from '../GameConfig.js';
import DieComponent from './ui/DieComponent.js';

const { FONTS } = GameConfig;

export function text(ctx, value, x, y, size, color, w, align = 'center', face = FONTS.UI) {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${size}px ${face}`;
    ctx.fillText(value, x, y, w);
}

const faces = Array.from({ length: 3 }, (_, i) => new DieComponent({ x: 1, y: 1, width: 40, height: 40 }, i + 1));

export function hand(ctx, values, x, y) {
    faces.forEach((die, i) => {
        die.x = x + i * 46;
        die.y = y - 20;
        die.setValue(values[i]);
        die.draw(ctx);
    });
}
