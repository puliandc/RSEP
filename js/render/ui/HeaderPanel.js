import Component from '../Component.js';
import { GameConfig } from '../../GameConfig.js';
import { drawPixelPlaque, drawCinnabarSeal, drawPixelHeart } from '../utils.js';

class HeaderPanel extends Component {
    constructor({ x, y, width, height }, { levelIndex, levelName, playerHp, maxHp, phase, isBoss }) {
        super({ x, y, width, height });
        this.levelIndex = levelIndex || 1;
        this.levelName = levelName || '初入江湖';
        this.playerHp = playerHp !== undefined ? playerHp : (maxHp || 6);
        this.maxHp = maxHp || 6;
        this.phase = phase || 'rolling';
        this.isBoss = Boolean(isBoss);
    }

    draw(ctx) {
        if (!this.visible) return;

        const rx = Math.round(this.x);
        const ry = Math.round(this.y);
        const rw = Math.round(this.width);
        const rh = Math.round(this.height);

        drawPixelPlaque(ctx, rx, ry, rw, rh, {
            bg: GameConfig.COLORS.UI_PANEL,
            border: this.isBoss ? GameConfig.COLORS.CINNABAR_LIGHT : GameConfig.COLORS.UI_BORDER,
            innerBorder: GameConfig.COLORS.UI_BORDER_SUB,
            cut: 8,
            borderWidth: 3,
            shadowOffset: 4
        });

        this.drawChapterAndHp(ctx, rx, ry, rw, rh);
        this.drawPhaseIndicator(ctx, rx, ry, rw, rh);
    }

    drawChapterAndHp(ctx, rx, ry, rw, rh) {
        // 朱砂卷印
        const sealChar = this.isBoss ? '首' : '卷';
        drawCinnabarSeal(ctx, rx + 14, ry + 14, 40, sealChar, this.isBoss ? '#c93b2b' : '#8e2a22');

        // 关卡名称
        ctx.fillStyle = GameConfig.COLORS.PRIMARY;
        ctx.font = `bold 24px ${GameConfig.FONTS.TITLE}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const chapterLabel = `第${this.levelIndex}层 · ${this.levelName}`;
        ctx.fillText(chapterLabel, rx + 64, ry + 32);

        // 道行心形血槽（彻底修复原版未调用 drawHp 的缺陷）
        const hpY = ry + 72;
        ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
        ctx.font = `bold 16px ${GameConfig.FONTS.UI}`;
        ctx.fillText('道行', rx + 16, hpY);

        const isDanger = this.playerHp <= 2;
        const pulse = isDanger ? (0.75 + 0.25 * Math.sin(Date.now() / 160)) : 1;
        const heartColor = isDanger ? '#ff3b30' : '#e55344';

        ctx.save();
        ctx.globalAlpha = pulse;
        for (let i = 0; i < this.maxHp; i++) {
            const hx = rx + 72 + i * 26;
            drawPixelHeart(ctx, hx, hpY, 3, i < this.playerHp, heartColor);
        }
        ctx.restore();

        ctx.fillStyle = isDanger ? GameConfig.COLORS.DANGER : GameConfig.COLORS.TEXT;
        ctx.font = `bold 18px ${GameConfig.FONTS.NUM}`;
        ctx.fillText(`${this.playerHp}/${this.maxHp}`, rx + 74 + this.maxHp * 26, hpY + 1);
    }

    drawPhaseIndicator(ctx, rx, ry, rw, rh) {
        const phases = [
            { id: 'dice', label: '配骰', phases: ['rolling', 'energy'] },
            { id: 'sword', label: '破阵', phases: ['adventurer'] },
            { id: 'demon', label: '妖袭', phases: ['monster_move', 'monster_attack'] }
        ];

        // 置于顶栏中部黄金留白区（避开左侧标题血槽与右侧 [音][典][归] 按钮）
        const spacing = 54;
        const cx = rx + Math.round(rw * 0.605);
        const cy = ry + 39;

        ctx.strokeStyle = GameConfig.COLORS.UI_BORDER_SUB;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - spacing, cy);
        ctx.lineTo(cx + spacing, cy);
        ctx.stroke();

        phases.forEach((p, index) => {
            const px = Math.round(cx + (index - 1) * spacing);
            const isActive = p.phases.includes(this.phase);
            const box = isActive ? 32 : 26;
            const half = Math.floor(box / 2);

            if (isActive) {
                ctx.fillStyle = 'rgba(247, 202, 89, 0.22)';
                ctx.fillRect(px - half - 4, cy - half - 4, box + 8, box + 8);
            }

            ctx.fillStyle = isActive ? GameConfig.COLORS.PRIMARY : '#272133';
            ctx.fillRect(px - half, cy - half, box, box);

            ctx.strokeStyle = isActive ? '#fff8e1' : GameConfig.COLORS.UI_BORDER_SUB;
            ctx.lineWidth = 2;
            ctx.strokeRect(px - half, cy - half, box, box);

            if (p.id === 'dice') {
                this.drawDiceIcon(ctx, px, cy, isActive);
            } else if (p.id === 'sword') {
                this.drawSwordIcon(ctx, px, cy, isActive);
            } else {
                this.drawDemonIcon(ctx, px, cy, isActive);
            }

            ctx.fillStyle = isActive ? GameConfig.COLORS.ACTIVE : GameConfig.COLORS.TEXT_DIM;
            ctx.font = `bold 13px ${GameConfig.FONTS.UI}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText(p.label, px, cy + 20);
        });
    }

    drawDiceIcon(ctx, x, y, isActive) {
        const s = 12;
        ctx.fillStyle = isActive ? '#1b1410' : '#8c8275';
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
        ctx.fillStyle = isActive ? '#e55344' : '#272133';
        ctx.fillRect(x - 2, y - 2, 4, 4);
    }

    drawSwordIcon(ctx, x, y, isActive) {
        ctx.strokeStyle = isActive ? '#1b1410' : '#8c8275';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - 6, y + 6);
        ctx.lineTo(x + 6, y - 6);
        ctx.moveTo(x - 4, y + 1);
        ctx.lineTo(x + 2, y + 7);
        ctx.stroke();
    }

    drawDemonIcon(ctx, x, y, isActive) {
        ctx.fillStyle = isActive ? '#1b1410' : '#8c8275';
        ctx.fillRect(x - 5, y - 3, 10, 9);
        ctx.fillRect(x - 8, y - 7, 3, 5);
        ctx.fillRect(x + 5, y - 7, 3, 5);
        ctx.fillStyle = isActive ? '#e55344' : '#272133';
        ctx.fillRect(x - 3, y, 2, 2);
        ctx.fillRect(x + 1, y, 2, 2);
    }
}

export default HeaderPanel;
