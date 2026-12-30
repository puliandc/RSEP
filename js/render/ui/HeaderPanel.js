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
        const sealChar = this.school?.pairId ? '局' : this.practiceRound || this.school ? '试'
            : this.riddle ? '谜' : this.isBoss ? '首' : this.caseId ? '案' : '卷';
        drawCinnabarSeal(ctx, rx + 14, ry + 14, 40, sealChar, this.isBoss ? '#c93b2b' : '#8e2a22');

        // 关卡名称
        ctx.fillStyle = GameConfig.COLORS.PRIMARY;
        ctx.font = `bold 29px ${GameConfig.FONTS.TITLE}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const chapterLabel = this.school?.pairId ? `第 ${this.school.pairId} 局 · ${this.school.name}`
            : this.school ? `试招 · ${this.school.name}`
            : this.practiceRound
            ? `练习 · 第 ${this.practiceRound}/3 回合`
            : this.riddle ? `${this.riddle.id} · ${this.riddle.name}`
            : `第${this.levelIndex}层 · ${this.levelName}`;
        ctx.fillText(chapterLabel, rx + 64, ry + 32, 234);

        // 道行心形血槽（彻底修复原版未调用 drawHp 的缺陷）
        const hpY = ry + 72;
        ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
        ctx.font = `bold 25px ${GameConfig.FONTS.UI}`;
        ctx.fillText('道行', rx + 16, hpY);

        const isDanger = this.playerHp <= 2;
        const pulse = isDanger ? (0.75 + 0.25 * Math.sin(Date.now() / 160)) : 1;
        const heartColor = isDanger ? '#ff6256' : '#ef6551';

        ctx.save();
        ctx.globalAlpha = pulse;
        for (let i = 0; i < this.maxHp; i++) {
            const hx = rx + 72 + i * 26;
            drawPixelHeart(ctx, hx, hpY, 3, i < this.playerHp, heartColor);
        }
        ctx.restore();

        ctx.fillStyle = isDanger ? '#ff968c' : GameConfig.COLORS.TEXT;
        ctx.font = `bold 27px ${GameConfig.FONTS.NUM}`;
        ctx.fillText(`${this.playerHp}/${this.maxHp}`, rx + 74 + this.maxHp * 26, hpY + 1);
    }

    drawPhaseIndicator(ctx, rx, ry) {
        const dice = this.phase === 'rolling' || this.phase === 'energy';
        const active = this.phase === 'adventurer' || this.phase === 'school_win';
        const label = this.phase === 'school_win' ? '得手' : this.phase === 'school_lost' ? '惜败'
            : this.phase === 'rolling' ? '掷骰' : dice ? '配骰' : active ? '行动' : '妖袭';
        const x = rx + 360;
        ctx.fillStyle = dice ? '#392c19' : active ? '#183538' : '#421f2b';
        ctx.fillRect(x - 55, ry + 12, 110, 74);
        ctx.fillStyle = dice ? GameConfig.COLORS.ACTIVE : active ? '#7bfadd' : '#ff9d94';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `bold 30px ${GameConfig.FONTS.UI}`;
        ctx.fillText(label, x, ry + 40);
        for (let i = 0; i < 3; i++) {
            const here = i === (dice ? 0 : active ? 1 : 2);
            ctx.globalAlpha = here ? 1 : 0.3;
            ctx.fillRect(x - 37 + i * 26, ry + 66, 22, 5);
        }
        ctx.globalAlpha = 1;
    }
}

export default HeaderPanel;
