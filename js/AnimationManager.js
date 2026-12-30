import { GameConfig } from './GameConfig.js';

const strikes = {
    swordMaster: { color: '#73def0', bend: 14, weight: 9 },
    xingtianWarrior: { color: '#ff7057', bend: 21, weight: 17 },
    maoshanDaoist: { color: '#f4c85f', bend: 9, weight: 12 },
    geomancer: { color: '#6edcb6', bend: 19, weight: 8 }
};

// 同一滴墨在各帧沿固定方向散开。大滴短而重，飞白细而远。
const inkDrops = [
    [-42, -16, 6, 5], [-23, -31, 8, 10], [-12, -14, 16, 12], [5, -38, 5, 8],
    [20, -24, 12, 14], [40, -29, 6, 4], [26, 5, 13, 9], [9, 19, 7, 10],
    [-18, 15, 11, 7], [-37, 12, 5, 4]
];

function brushArc(ctx, color, tail, tip, bend, weight, offset) {
    const belly = Math.round(tail + (tip - tail) * 0.62);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(tail, bend + offset);
    ctx.quadraticCurveTo(belly, offset - bend - weight, tip, bend + offset);
    ctx.quadraticCurveTo(belly, offset - bend + weight, tail, bend + offset);
    ctx.closePath();
    ctx.fill();
}

export class AnimationManager {
    constructor(eventBus = null) {
        this.animations = [];
        this.eventBus = eventBus;

        if (this.eventBus) {
            this.eventBus.on('FX_ADD', (data) => {
                const { type, x, y, ...rest } = data;
                this.add(type, x, y, rest);
            });
        }
    }

    add(type, x, y, data = {}) {
        const now = Date.now();
        const anim = {
            id: now + Math.random(),
            type, x, y,
            startTime: now,
            progress: 0,
            duration: data.duration || 800,
            onComplete: data.onComplete || null,
            ...data
        };
        if (anim.velocity) {
            anim.originX = x;
            anim.originY = y;
        }
        this.animations.push(anim);
    }

    clear() {
        this.animations.length = 0;
    }

    update() {
        if (!this.animations.length) return;
        const now = Date.now();
        const completed = [];

        this.animations = this.animations.filter(anim => {
            const elapsed = now - anim.startTime;
            if (elapsed >= anim.duration) {
                if (anim.onComplete) {
                    completed.push(anim.onComplete);
                }
                return false;
            }
            return true;
        });

        for (const callback of completed) {
            callback();
        }

        for (const anim of this.animations) {
            // 完成回调可能在下一毫秒创建下一段移动。第一帧始终从 0 开始。
            const elapsed = Math.max(0, now - anim.startTime);
            anim.progress = Math.min(1, elapsed / anim.duration);
            if (anim.updateCallback) anim.updateCallback(anim.progress);
            if (anim.velocity) {
                // 速度和重力沿用原先 60 帧下的单位。按有效时间求位移，跳帧和暂停不累计误差。
                const frames = elapsed * 60 / 1000;
                anim.x = anim.originX + (anim.velocity.x || 0) * frames;
                anim.y = anim.originY + (anim.velocity.y || 0) * frames
                    + (anim.gravity || 0) * frames * (frames - 1) / 2;
            }
        }
    }

    render(ctx) {
        // 弹窗下只重绘，不推进时钟。移步由 updateCallback 传给棋子，浮字最后绘制。
        for (const anim of this.animations) {
            if (anim.type === 'text' || anim.type === 'player_move_step' || anim.type === 'monster_move_step') continue;
            const progress = anim.progress;

            ctx.save();

            if (anim.type === 'slot_light') {
                this.renderSlotLight(ctx, anim, progress);
            } else if (anim.type === 'flash') {
                this.renderFlash(ctx, anim, progress);
            } else if (anim.type === 'burst') {
                this.renderBurst(ctx, anim, progress);
            } else if (anim.type === 'slash') {
                this.renderSlash(ctx, anim, progress);
            } else if (anim.type === 'projectile') {
                this.renderProjectile(ctx, anim, progress);
            } else if (anim.type === 'ink_dissolve') {
                this.renderInkDissolve(ctx, anim, progress);
            } else if (anim.type === 'shield_ring') {
                this.renderShieldRing(ctx, anim, progress);
            } else if (anim.type === 'monster_beam') {
                this.renderMonsterBeam(ctx, anim, progress);
            } else if (anim.type === 'dust') {
                this.renderDust(ctx, anim, progress);
            }

            ctx.restore();
        }
        for (const anim of this.animations) {
            if (anim.type !== 'text') continue;
            ctx.save();
            this.renderText(ctx, anim, anim.progress);
            ctx.restore();
        }
    }

    renderProjectile(ctx, anim, progress) {
        const tx = anim.targetX ?? anim.x;
        const ty = anim.targetY ?? anim.y;
        const curX = Math.round(anim.x + (tx - anim.x) * progress);
        const curY = Math.round(anim.y + (ty - anim.y) * progress);
        const angle = Math.atan2(ty - anim.y, tx - anim.x);

        const col = strikes[anim.classId]?.color || GameConfig.COLORS.PRIMARY;

        // Trail
        const tailX = Math.round(anim.x + (tx - anim.x) * Math.max(0, progress - 0.25));
        const tailY = Math.round(anim.y + (ty - anim.y) * Math.max(0, progress - 0.25));
        ctx.strokeStyle = col;
        ctx.lineWidth = 5;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(curX, curY);
        ctx.stroke();

        ctx.translate(curX, curY);
        ctx.rotate(angle);
        ctx.globalAlpha = 1;

        if (anim.classId === 'maoshanDaoist') {
            // 镇妖黄符
            ctx.fillStyle = '#ffd54f';
            ctx.fillRect(-12, -7, 24, 14);
            ctx.strokeStyle = '#c93b2b';
            ctx.lineWidth = 2;
            ctx.strokeRect(-9, -4, 18, 8);
        } else if (anim.classId === 'swordMaster') {
            // 凝光飞剑
            ctx.fillStyle = '#e0ffff';
            ctx.fillRect(-16, -3, 32, 6);
            ctx.fillStyle = '#29c7b8';
            ctx.fillRect(-6, -9, 4, 18);
        } else if (anim.classId === 'xingtianWarrior') {
            // 斧刃宽，柄短
            ctx.fillStyle = '#eac799';
            ctx.fillRect(-14, -2, 23, 4);
            ctx.fillStyle = col;
            ctx.fillRect(0, -8, 7, 16);
            ctx.fillRect(6, -12, 5, 24);
        } else {
            // 堪舆家的方盘绕金针回转
            ctx.rotate(progress * Math.PI);
            ctx.strokeStyle = col;
            ctx.lineWidth = 3;
            ctx.strokeRect(-9, -9, 18, 18);
            ctx.fillStyle = '#f5d38e';
            ctx.fillRect(-2, -6, 4, 12);
        }
    }

    renderSlash(ctx, anim, progress) {
        const { color, bend, weight } = strikes[anim.classId] || strikes.swordMaster;
        // 先从命中点向前掠出，再从尾端收笔。最大跨度限制在一格左右。
        const span = Math.min(anim.size || 46, GameConfig.TILE_SIZE / 2);
        const sweep = 1 - (1 - Math.min(1, progress * 3)) ** 3;
        const fade = Math.max(0, (progress * 3 - 1) / 2);
        const tip = Math.round(span * sweep);
        const tail = Math.round(span * (1.5 * fade * fade - 1));
        const width = Math.max(1, Math.round(weight * (1 - fade)));
        ctx.translate(Math.round(anim.x), Math.round(anim.y));
        ctx.rotate((anim.angle || 0) - 0.34);
        ctx.globalAlpha = 0.55 * (1 - fade);
        brushArc(ctx, '#09152a', tail, tip, bend, width + 5, 1);
        if (anim.classId === 'geomancer') {
            brushArc(ctx, color, tail, tip, -bend, 4, 0);
        }
        ctx.globalAlpha = 1 - fade;
        brushArc(ctx, color, tail, tip, bend, width, 0);
        brushArc(ctx, '#fff9e6', tail + 8, tip, bend, Math.ceil(width / 3), -1);
        if (anim.classId === 'maoshanDaoist') {
            ctx.fillStyle = '#d7533d';
            ctx.fillRect(tip - 10, bend - 7, 6, 6);
        }
    }

    renderText(ctx, anim, progress) {
        const alpha = progress < 0.75 ? 1 : (1 - (progress - 0.75) / 0.25);
        const lift = Math.round(progress * 44);
        const scale = progress < 0.16 ? (0.8 + (progress / 0.16) * 0.4) : (progress < 0.3 ? (1.2 - ((progress - 0.16) / 0.14) * 0.2) : 1.0);

        const rx = Math.round(anim.x);
        const y = Math.round(anim.y - lift);
        // 首行 28px 浮字放大时连描边留出 22px。属性加点不受棋盘边界约束。
        const origin = anim.originY ?? anim.y;
        const onBoard = origin >= GameConfig.GRID_OFFSET_Y && origin < GameConfig.UI.SKILL_BUTTON_Y;
        const ry = onBoard ? Math.max(GameConfig.GRID_OFFSET_Y + 22, y) : y;

        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(rx, ry);
        ctx.scale(scale, scale);

        ctx.font = anim.font || `bold 28px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Crisp hard pixel outline
        ctx.fillStyle = '#120d14';
        ctx.fillText(anim.text, -2, 0);
        ctx.fillText(anim.text, 2, 0);
        ctx.fillText(anim.text, 0, -2);
        ctx.fillText(anim.text, 0, 2);
        ctx.fillText(anim.text, 2, 2);

        ctx.fillStyle = anim.color || '#ffffff';
        ctx.fillText(anim.text, 0, 0);
    }

    renderSlotLight(ctx, { x, y, w, h }, progress) {
        const half = Math.round(w / 2) - 4;
        const height = h - 8;
        const length = half * 2 + height;
        const head = (length + 30) * (1 - (1 - progress) ** 2);
        const center = x + Math.round(w / 2);
        for (let i = 7; i >= 0; i--) {
            const d = Math.round(head) - i * 7;
            if (d < 0 || d > length) continue;
            const dx = Math.min(d, half, length - d);
            const dy = Math.min(height, Math.max(0, d - half));
            ctx.globalAlpha = (1 - i / 8) * Math.min(1, (1 - progress) * 3);
            ctx.fillStyle = i ? '#ffc864' : '#fff8ce';
            for (const sign of [-1, 1]) {
                const px = center + sign * dx;
                const py = y + 4 + dy;
                ctx.fillRect(px - 3, py - 3, 7, 7);
                if (i === 0) {
                    ctx.fillRect(px - 1, py - 7, 3, 15);
                    ctx.fillRect(px - 7, py - 1, 15, 3);
                }
            }
        }
    }

    renderFlash(ctx, anim, progress) {
        const alpha = (1 - progress) * 0.35;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = anim.color || '#dfb15b';
        ctx.fillRect(75, 180, 600, 600);
    }

    renderBurst(ctx, anim, progress) {
        const count = anim.count || 8;
        const radius = progress * 46;
        const alpha = 0.75 * (1 - progress);
        const pSize = Math.max(2, Math.round(6 * (1 - progress * 0.6)));

        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = anim.color || '#ffffff';

        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2 + progress * 0.4;
            const px = Math.round(anim.x + Math.cos(angle) * radius - pSize / 2);
            const py = Math.round(anim.y + Math.sin(angle) * radius - pSize / 2);
            ctx.fillRect(px, py, pSize, pSize);
        }
    }

    renderInkDissolve(ctx, anim, progress) {
        const spread = 1 - (1 - progress) ** 3;
        const shrink = 1 - progress * progress;
        ctx.globalAlpha = Math.min(1, progress * 9) * shrink;
        for (const [dx, dy, width, height] of inkDrops) {
            const w = Math.max(3, Math.round(width * shrink));
            const h = Math.max(3, Math.round(height * shrink));
            const x = Math.round(anim.x + dx * spread - w / 2);
            const y = Math.round(anim.y + dy * spread - progress * 7 - h / 2);
            ctx.fillStyle = '#0d1526';
            ctx.fillRect(x, y + 1, w, h - 2);
            ctx.fillRect(x + 1, y, w - 2, h);
            if (w >= 8) {
                ctx.fillStyle = '#49657a';
                ctx.fillRect(x + 2, y + 1, 3, 2);
            }
        }

        // 墨迹散开后，三粒残金迟半拍浮起。
        ctx.fillStyle = '#f9d489';
        ctx.globalAlpha = Math.max(0, Math.sin((progress - 0.2) * Math.PI / 0.8)) * 0.85;
        for (let i = 0; i < 3; i++) {
            const x = Math.round(anim.x + (i - 1) * 28 * spread);
            const y = Math.round(anim.y + 14 - (i === 1 ? 54 : 22 + i * 8) * progress);
            ctx.fillRect(x - 1, y - 4, 2, 8);
            ctx.fillRect(x - 3, y - 1, 6, 2);
        }
    }

    renderShieldRing(ctx, anim, progress) {
        const x = Math.round(anim.x);
        const y = Math.round(anim.y);
        const radius = Math.round(GameConfig.TILE_SIZE / 2 - 4 + 6 * progress);
        ctx.globalAlpha = 1 - progress * progress;
        // 只在棋子外缘勾四段弧，中央留空。
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
            const start = i * Math.PI / 2 + 0.18 + progress * 0.36;
            ctx.moveTo(Math.round(x + radius * Math.cos(start)), Math.round(y + radius * Math.sin(start)));
            ctx.arc(x, y, radius, start, start + 1.18);
        }
        ctx.strokeStyle = '#285275';
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = '#ffe29b';
        ctx.lineWidth = 3;
        ctx.stroke();
    }

    renderMonsterBeam(ctx, anim, progress) {
        // 虚线只用于预判。实击从命中帧开始退去，留出中心的角色和伤害字。
        const dx = anim.targetX - anim.x;
        const dy = anim.targetY - anim.y;
        const start = 28 - Math.round(Math.hypot(dx, dy));
        const tip = -30 - Math.round(14 * progress);
        const rim = anim.blocked ? '#9de2ff' : '#f56b4c';
        ctx.translate(Math.round(anim.targetX), Math.round(anim.targetY));
        ctx.rotate(Math.atan2(dy, dx));
        ctx.globalAlpha = (1 - progress) ** 2;
        if (anim.monsterType === 'fox') {
            for (const offset of [-11, 0, 11]) {
                brushArc(ctx, '#adf5ff', tip - 53, tip, 9, 5, offset);
            }
        } else if (anim.monsterType === 'paper') {
            // 两道纸刃在目标身前合拢，边角向外翻开。
            for (const sign of [-1, 1]) {
                ctx.fillStyle = sign === 1 ? rim : '#fff3cf';
                ctx.beginPath();
                ctx.moveTo(tip, Math.round(sign * 12 * progress));
                ctx.lineTo(tip - 44, sign * 23);
                ctx.lineTo(tip - 35, sign * 5);
                ctx.closePath();
                ctx.fill();
            }
        } else if (anim.monsterType === 'guardian') {
            ctx.fillStyle = '#7f9e95';
            ctx.fillRect(start, -4, tip - start, 8);
            ctx.fillStyle = '#ffe19a';
            ctx.fillRect(tip - 12, -17, 12, 34);
            const scatter = Math.round(16 * progress);
            for (const sign of [-1, 1]) ctx.fillRect(tip - 4, sign * (20 + scatter) - 3, 6, 6);
        } else {
            const lantern = anim.monsterType === 'lantern';
            ctx.fillStyle = lantern ? '#ff9036' : rim;
            ctx.fillRect(start, -3, tip - start, 6);
            ctx.fillStyle = '#fff3bd';
            ctx.fillRect(start, -1, tip - start, 2);
            if (lantern) ctx.fillRect(tip - 3, -10, 4, 20);
        }
    }

    renderDust(ctx, anim, progress) {
        const alpha = (1 - progress) * 0.65;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = '#d8c39e';
        const s = Math.max(3, Math.round(8 * (1 - progress)));
        ctx.fillRect(Math.round(anim.x - 8 - progress * 8), Math.round(anim.y - progress * 6), s, s);
        ctx.fillRect(Math.round(anim.x + 4 + progress * 8), Math.round(anim.y - 2 - progress * 8), s, s);
    }
}
