import { GameConfig } from '../GameConfig.js';
import { drawBlockedBeam } from './ThreatLines.js';

const { COLORS, FONTS, GRID_OFFSET_X, GRID_OFFSET_Y, TILE_SIZE } = GameConfig;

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

// 仅在检视射程内的实体时解释我方视线，不能把敌人移步后的合击误报为受阻。
export function drawBlockedSight(ctx, state, from, monster, moves, wall) {
    ctx.save();
    drawBlockedBeam(ctx, state, from, monster, moves, wall);
    const cx = Math.round(GRID_OFFSET_X + (wall.x + 0.5) * TILE_SIZE);
    const cy = Math.round(GRID_OFFSET_Y + (wall.y + 0.5) * TILE_SIZE);
    ctx.fillStyle = '#521d24';
    ctx.fillRect(cx - 32, cy - 17, 64, 34);
    ctx.strokeStyle = '#ff897b';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 32, cy - 17, 64, 34);
    ctx.fillStyle = COLORS.TEXT;
    ctx.font = `bold 24px ${FONTS.UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('遮挡', cx, cy, 58);
    ctx.restore();
}
