import { GameConfig } from '../GameConfig.js';
import { drawPixelPlaque } from './utils.js';
import { drawAction } from './ui/ButtonComponent.js';
import DieComponent from './ui/DieComponent.js';

const { COLORS, FONTS } = GameConfig;
const labels = { footwork: '轻功', subjugation: '降伏', goldenBell: '护体' };

function drawOption(ctx, rect, choice, hp, number) {
    const { x, y, w, h } = rect;
    const { value, slot, reach, remaining, damage, advice } = choice;
    const lethal = !remaining && damage >= hp;
    const risk = lethal ? '原地会倒下' : damage ? `原地损 ${damage}` : '原地免伤';
    const source = slot ? `从${labels[slot]}移出` : '用闲骰';
    drawPixelPlaque(ctx, x, y, w, h, {
        cut: 8, bg: advice ? '#262026' : COLORS.UI_BUTTON,
        border: lethal ? '#e2897a' : advice ? COLORS.PRIMARY : COLORS.UI_BORDER_SUB
    });
    new DieComponent({ x: x + 48, y: y + 26, width: 70, height: 70 }, value).draw(ctx);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.PARCHMENT_DARK;
    ctx.font = `24px ${FONTS.UI}`;
    ctx.fillText(String(number), x + 16, y + 60);
    ctx.fillStyle = advice ? COLORS.PRIMARY : COLORS.TEXT;
    ctx.font = `bold 30px ${FONTS.UI}`;
    ctx.fillText(`${source} · 射程可达 ${reach} 格`, x + 144, y + 40, w - 164);
    if (advice) {
        const { cost, x: col, y: row } = advice.tile;
        const tile = cost ? `${col + 1}列${row + 1}行` : '原地';
        const detail = `${tile} · 攻${advice.hits}剑免伤`;
        ctx.fillStyle = lethal ? '#ffa699' : '#87edcd';
        ctx.font = `bold 26px ${FONTS.UI}`;
        ctx.fillText(cost ? `${risk}，${detail}` : detail, x + 144, y + 83, w - 164);
        return;
    }
    ctx.fillStyle = lethal ? '#ffa699' : !remaining && !damage ? '#87edcd' : COLORS.PARCHMENT_DARK;
    ctx.font = `26px ${FONTS.UI}`;
    ctx.fillText(remaining ? `还要配 ${remaining} 颗骰，配完看预伤` : `${risk}${lethal ? ' · 损 ' + damage : ''}`, x + 144, y + 83, w - 164);
}

export function drawTalisman(ctx, state, { panel, rows, cancel }) {
    const center = Math.round(panel.x + panel.w / 2);
    ctx.save();
    ctx.fillStyle = 'rgba(10, 7, 17, 0.76)';
    ctx.fillRect(0, 0, GameConfig.DESIGN_WIDTH, GameConfig.DESIGN_HEIGHT);
    drawPixelPlaque(ctx, panel.x, panel.y, panel.w, panel.h, { cut: 12, shadowOffset: 8 });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 40px ${FONTS.TITLE}`;
    ctx.fillStyle = COLORS.PRIMARY;
    ctx.fillText('符箓 · 选骰加射程', center, panel.y + 53);
    ctx.fillStyle = COLORS.TEXT;
    ctx.font = `26px ${FONTS.UI}`;
    const plan = state.ui.dialog.choices.find(c => c.advice)?.advice;
    const message = plan ? `${plan.tile.cost ? '金框' : '原地'}可攻${plan.monster.name} · 每层一次，出剑前可撤回`
        : '预伤按原地不出剑计算，出剑前可撤回。';
    ctx.fillText(message, center, panel.y + 111, panel.w - 40);
    state.ui.dialog.choices.forEach((choice, index) => {
        drawOption(ctx, rows[index], choice, state.player.hp, index + 1);
    });
    drawAction(ctx, cancel, '保留原配', { primary: false, fontSize: 30 });
    ctx.restore();
}
