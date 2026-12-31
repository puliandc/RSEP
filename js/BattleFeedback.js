import { GameConfig } from './GameConfig.js';

const FLIGHT_MS = 180;

const attacks = {
    swordMaster: 'attack_sword',
    xingtianWarrior: 'attack_axe',
    maoshanDaoist: 'attack_talisman',
    geomancer: 'attack_compass'
};

// 金线沿槽边合拢。浮动点数会压到槽名和下一颗待配骰，槽内的总值已经即时更新。
export function playPlacement({ state, eventBus }, key) {
    const rect = state.ui?.layout?.slots?.[key];
    if (!rect || !eventBus || state.travelling) return;
    eventBus.emit('FX_ADD', { type: 'slot_light', ...rect, duration: 320 });
}

export function attackSound(classId) {
    return attacks[classId] || 'attack_sword';
}

// 用寻位时的累计步耗分配时间，直走与斜走仍占 2:3。不会改动逻辑落点。
export function showMonsterStep(move, progress) {
    let to = move.lastStep;
    const cost = (to?.cost || 1) * progress;
    while (to?.previous && to.previous.cost > cost) to = to.previous;
    const from = to?.previous;
    const t = from ? (cost - from.cost) / (to.cost - from.cost) : progress;
    const x = from?.x ?? move.fromX;
    const y = from?.y ?? move.fromY;
    move.monster.visualX = x + ((to?.x ?? move.toX) - x) * t;
    move.monster.visualY = y + ((to?.y ?? move.toY) - y) * t;
}

export function playAttackPose(state, actor, target, ranged = false) {
    const dx = target.x - actor.x;
    const player = actor === state.player;
    if (player && dx) actor.facingLeft = dx < 0;
    if (!actor.spriteId || !state.spriteAnimationManager) return;
    const id = player ? 'player' : actor.id;
    // 原图第三帧向右出锋。飞剑抵达时正好播到第三帧，近战和合击则立即出锋。
    // 纯纵向出手只取起势，由飞剑、斩痕或妖击给出实际方向。
    state.spriteAnimationManager.playAnimation(id, actor.spriteId, 'attack', {
        mirror: player ? !!actor.facingLeft : dx < 0,
        startFrame: dx && !ranged ? 2 : 0,
        frameLimit: dx ? undefined : 1,
        duration: !dx ? 240 : ranged ? Math.round(FLIGHT_MS / 2.5) : 110
    });
}

// 扣血、击杀和下一次点击都在出手时结算。只有视听反馈等待飞剑抵达。
export function playStrike(state, bus, monster, killed, ranged) {
    const { player, monsters } = state;
    const { TILE_SIZE: tile, GRID_OFFSET_X: left, GRID_OFFSET_Y: top, COLORS } = GameConfig;
    const classId = player.class || 'swordMaster';
    const fromX = left + player.x * tile + tile / 2;
    const fromY = top + player.y * tile + tile / 2;
    const x = left + monster.x * tile + tile / 2;
    const y = top + monster.y * tile + tile / 2;
    const angle = Math.atan2(y - fromY, x - fromX);

    function impact() {
        if (state.monsters !== monsters || !['adventurer', 'monster_move', 'rolling', 'school_win'].includes(state.phase)) return;
        bus.emit('AUDIO_SFX', { name: killed ? 'monster_kill' : 'monster_hit' });
        if (!killed && monster.hp > 0 && monster.spriteId && state.phase === 'adventurer') {
            state.spriteAnimationManager?.playAnimation(monster.id, monster.spriteId, 'hit');
        }
        bus.emit('FX_ADD', { type: 'slash', x, y, classId, angle, size: killed ? 62 : 46, duration: 360 });
        bus.emit('FX_ADD', {
            type: 'burst', x, y, color: killed ? COLORS.PRIMARY : COLORS.ATTACK,
            count: killed ? 14 : 8, duration: killed ? 520 : 340
        });
        bus.emit('FX_ADD', {
            type: 'text', x, y: y - 14, text: killed ? '斩灭！' : '-1',
            color: killed ? '#ffe066' : '#ffffff', duration: 920
        });
        if (killed) bus.emit('FX_ADD', { type: 'ink_dissolve', x, y, duration: 560 });
        if (state.ui) {
            state.ui.screenShakeUntil = Date.now() + (killed ? 175 : 105);
            state.ui.screenShakeMag = killed ? 5 : 3;
        }
    }

    bus.emit('AUDIO_SFX', { name: attackSound(classId) });
    if (ranged && state.animationManager) {
        bus.emit('FX_ADD', {
            type: 'projectile', x: fromX, y: fromY, targetX: x, targetY: y,
            classId, duration: FLIGHT_MS, fadingTarget: killed ? monster : null, onComplete: impact
        });
    } else {
        impact();
    }
}
