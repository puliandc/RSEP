import { GameConfig } from '../GameConfig.js';

const { COLORS, FONTS } = GameConfig;

// 血条一段对应一剑。贴近格底，给尾巴、兵器和受击动作留出空间。
export function drawMonsterLife(ctx, x, y, hp, max) {
    ctx.fillStyle = '#100e19';
    ctx.fillRect(x + 6, y + 86, 88, 12);
    const remaining = hp === 1 ? '#ff8064' : '#74eeb3';
    for (let i = 0; i < max; i++) {
        ctx.fillStyle = i < hp ? remaining : '#49404d';
        const start = Math.round(i * 86 / max);
        const end = Math.round((i + 1) * 86 / max);
        ctx.fillRect(x + 8 + start, y + 88, end - start - 2, 8);
    }
}

// 盾面本身表示防御，只保留数值。上沿平、下沿收尖，缩小后仍有清晰轮廓。
export function drawDefenseShield(ctx, x, y, defense) {
    const cx = x + 80;
    ctx.beginPath();
    ctx.moveTo(cx - 16, y + 5);
    ctx.lineTo(cx + 16, y + 5);
    ctx.lineTo(cx + 16, y + 24);
    ctx.lineTo(cx + 11, y + 32);
    ctx.lineTo(cx, y + 39);
    ctx.lineTo(cx - 11, y + 32);
    ctx.lineTo(cx - 16, y + 24);
    ctx.closePath();
    ctx.fillStyle = COLORS.SHIELD;
    ctx.fill();
    ctx.strokeStyle = COLORS.SHIELD_RIM;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.SHIELD_TEXT;
    ctx.font = `bold 25px ${FONTS.NUM}`;
    ctx.fillText(String(defense), cx, y + 21, 26);
}
