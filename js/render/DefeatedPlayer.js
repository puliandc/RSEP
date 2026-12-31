import { CLASS_SPRITE_MAP } from '../AssetManifests.js';
import { DEFEAT_MS, defeatPlaying } from '../Defeat.js';
import { drawAsset } from './drawAsset.js';

// 各门派的受击图中，跪姿所在帧不同。御剑师后两帧已倒地、只余剑光。
const kneelingFrame = { swordMaster: 1, maoshanDaoist: 2, xingtianWarrior: 3, geomancer: 3 };
const inkStart = 780;

function drawSilhouette(ctx, kneeling) {
    const drop = kneeling ? 17 : 0;
    ctx.fillStyle = '#10182c';
    ctx.fillRect(kneeling ? 0 : -10, -32 + drop, 20, 22);
    ctx.fillRect(-16, -11 + drop, 28, 29);
    ctx.fillRect(-22, 18, 15, 19);
    ctx.fillRect(0, 18, kneeling ? 24 : 13, 19);
    ctx.fillStyle = '#c8a66a';
    ctx.fillRect(-16, 6 + drop, 28, 4);
}

export function drawDefeatedPlayer({ ctx, state }, cx, cy, size, now = Date.now()) {
    if (!defeatPlaying(state, now)) return;
    const elapsed = now - state.ui.defeatAt;
    const { player, spriteAnimationManager: manager } = state;
    const id = CLASS_SPRITE_MAP[player.class];
    const last = kneelingFrame[player.class] ?? 1;
    const index = Math.min(last, Math.max(0, Math.floor((elapsed - 100) / 130)));
    // 普通播放会跳过坏帧并自动返回待机。这里按原始序号取图，稳住跪姿直到化墨。
    const frames = manager?.resources?.get(id)?.actions.get('hit')?.images || manager?.spriteCache?.get(id)?.get('hit');
    const ink = Math.max(0, (elapsed - inkStart) / (DEFEAT_MS - inkStart));
    ctx.save();
    ctx.translate(cx, cy);
    if (player.facingLeft) ctx.scale(-1, 1);
    if (ink < 0.6) {
        ctx.globalAlpha = 1 - ink / 0.6;
        const side = Math.round(-size / 2);
        if (!drawAsset(ctx, frames?.[index], side, side - 2, size, size)) drawSilhouette(ctx, index === last);
    }
    if (ink > 0) state.animationManager?.renderInkDissolve?.(ctx, { x: 0, y: 17 }, ink);
    ctx.restore();
}
