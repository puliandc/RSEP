import { GameConfig } from '../GameConfig.js';
import { rewardRows } from '../RewardReview.js';
import { drawAction } from './ui/ButtonComponent.js';
import { drawPixelPlaque } from './utils.js';

function drawSwitch(ctx, x, y, enabled) {
    const color = enabled ? '#80e2c9' : '#c7bbac';
    drawPixelPlaque(ctx, x, y, 136, 64, {
        bg: enabled ? '#153e3b' : '#272231', border: color,
        innerBorder: null, cornerStuds: false, cut: 8, shadowOffset: 0
    });
    ctx.fillStyle = color;
    ctx.fillRect(x + (enabled ? 84 : 10), y + 10, 42, 44);
    ctx.fillStyle = GameConfig.COLORS.TEXT;
    ctx.textAlign = 'center';
    ctx.font = `bold 29px ${GameConfig.FONTS.UI}`;
    ctx.fillText(enabled ? '开' : '关', x + (enabled ? 42 : 94), y + 32);
}

export function drawFeedbackPage({ state, ctx }, rows) {
    const { feedback, audioMuted } = state;
    ctx.textBaseline = 'middle';
    for (const { x, y, w, h, key } of rows) {
        const center = y + Math.round(h / 2);
        const active = key === 'master' ? !audioMuted : feedback[key];
        const [name, note] = GameConfig.TEXT.FEEDBACK[key];
        const allOff = key === 'master' && !feedback.music && !feedback.effects;
        ctx.fillStyle = key === 'master' ? '#302634' : '#231e2e';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = active ? GameConfig.COLORS.PRIMARY : GameConfig.COLORS.TEXT_DIM;
        ctx.fillRect(x, y + 8, 4, h - 16);
        ctx.textAlign = 'left';
        ctx.font = `bold 34px ${GameConfig.FONTS.TITLE}`;
        ctx.fillStyle = key === 'master' ? GameConfig.COLORS.PRIMARY : GameConfig.COLORS.TEXT;
        ctx.fillText(name, x + 26, center - 21);
        ctx.font = `26px ${GameConfig.FONTS.UI}`;
        ctx.fillStyle = '#d3c9bf';
        ctx.fillText(allOff ? '开声将同时恢复音乐和音效' : note, x + 26, center + 24, 426);
        drawSwitch(ctx, x + w - 162, center - 32, active);
    }
    if (state.rewardReview) {
        drawAction(ctx, state.ui.layout.helpModal.reviewBtn, '本次激励核对', {
            primary: false, fontSize: 29,
            subLabel: state.feedbackUnsaved || state.muteUnsaved ? '设置写入失败' : '仅本次有效，重启清零',
            subFontSize: 23
        });
        return;
    }
    const unsaved = state.feedbackUnsaved || state.muteUnsaved;
    ctx.textAlign = 'center';
    ctx.fillStyle = unsaved ? '#ffa18c' : '#d3c9bf';
    ctx.font = `26px ${GameConfig.FONTS.UI}`;
    const hint = audioMuted ? '当前静音 · 点游戏声音开声' : '点整行切换 · 设置保存在本机';
    ctx.fillText(unsaved ? '本机写入失败 · 新设置仅本次生效' : state.debug ? '试玩设置仅在本页生效' : hint, 375, 1053);
}

export function drawRewardReview({ state, ctx }, layout) {
    const review = state.rewardReview;
    const { COLORS, FONTS } = GameConfig;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.PRIMARY;
    ctx.font = `bold 29px ${FONTS.UI}`;
    ctx.fillText(review.simulated ? '模拟 · 不存盘' : '微信接口', 250, 320);
    ctx.fillText('重投', 481, 320);
    ctx.fillText('复活', 617, 320);
    rewardRows.forEach(([key, name], i) => {
        const y = 381 + i * 53;
        ctx.fillStyle = i % 2 ? '#312837' : '#241f2f';
        ctx.fillRect(63, y - 25, 624, 50);
        ctx.fillStyle = key === 'granted' || key === 'saved' ? '#92e2cc' : COLORS.TEXT;
        ctx.font = `27px ${FONTS.UI}`;
        ctx.fillText(name, 250, y);
        const noSave = review.simulated && key === 'saved';
        ctx.fillText(noSave ? '—' : String(review.reroll[key]), 481, y);
        ctx.fillText(noSave ? '—' : String(review.revive[key]), 617, y);
    });
    ctx.font = `24px ${FONTS.UI}`;
    ctx.fillStyle = '#d3c9bf';
    ctx.fillText('只核对本次运行，重启清零', 375, 969);
    drawAction(ctx, layout.reviewBtn, '回到设置', { primary: false, fontSize: 30 });
}
