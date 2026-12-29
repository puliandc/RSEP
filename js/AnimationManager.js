import { GameConfig } from './GameConfig.js';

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
        const anim = {
            id: Date.now() + Math.random(),
            type: type,
            x: x,
            y: y,
            startTime: Date.now(),
            duration: data.duration || 800,
            onComplete: data.onComplete || null,
            ...data
        };
        this.animations.push(anim);
    }

    update() {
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
            if (anim.updateCallback) {
                const progress = Math.min(1, (now - anim.startTime) / anim.duration);
                anim.updateCallback(progress);
            }
            if (anim.velocity) {
                anim.x += anim.velocity.x || 0;
                anim.y += anim.velocity.y || 0;
            }
            if (anim.gravity && anim.velocity) {
                anim.velocity.y += anim.gravity;
            }
        }
    }

    render(ctx) {
        const now = Date.now();

        for (const anim of this.animations) {
            const elapsed = now - anim.startTime;
            const progress = Math.min(1, Math.max(0, elapsed / anim.duration));

            ctx.save();

            if (anim.type === 'text') {
                this.renderText(ctx, anim, progress);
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
    }

    renderProjectile(ctx, anim, progress) {
        const tx = anim.targetX ?? anim.x;
        const ty = anim.targetY ?? anim.y;
        const curX = Math.round(anim.x + (tx - anim.x) * progress);
        const curY = Math.round(anim.y + (ty - anim.y) * progress);
        const angle = Math.atan2(ty - anim.y, tx - anim.x);

        const colors = {
            swordMaster: '#45f3ff',
            xingtianWarrior: '#ff5242',
            maoshanDaoist: '#ffd54f',
            geomancer: '#58f5c8'
        };
        const col = colors[anim.classId] || '#ffd54f';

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
        } else {
            // 罡气星芒
            ctx.fillStyle = col;
            ctx.fillRect(-9, -9, 18, 18);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-4, -4, 8, 8);
        }
    }

    renderSlash(ctx, anim, progress) {
        const x = Math.round(anim.x);
        const y = Math.round(anim.y);
        const size = anim.size || 46;
        const alpha = 1 - Math.pow(progress, 1.8);

        const classColors = {
            swordMaster: '#45f3ff',
            xingtianWarrior: '#ff5e4d',
            maoshanDaoist: '#ffd54f',
            geomancer: '#58f5c8'
        };
        const accent = classColors[anim.classId] || '#dfb15b';

        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(anim.angle || 0);

        // 凌厉刀剑斩痕（像素阶梯棱形斩光）
        ctx.fillStyle = accent;
        const span = Math.round(size * (0.7 + progress * 0.5));
        const thickness = Math.max(2, Math.round(10 * (1 - progress)));
        ctx.beginPath();
        ctx.moveTo(-span, 0);
        ctx.lineTo(0, -thickness);
        ctx.lineTo(span, 0);
        ctx.lineTo(0, thickness);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-Math.round(span * 0.6), -2, Math.round(span * 1.2), 4);
    }

    renderText(ctx, anim, progress) {
        const alpha = progress < 0.75 ? 1 : (1 - (progress - 0.75) / 0.25);
        const lift = Math.round(progress * 44);
        const scale = progress < 0.16 ? (0.8 + (progress / 0.16) * 0.4) : (progress < 0.3 ? (1.2 - ((progress - 0.16) / 0.14) * 0.2) : 1.0);

        const rx = Math.round(anim.x);
        const ry = Math.round(anim.y - lift);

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

    renderFlash(ctx, anim, progress) {
        const alpha = (1 - progress) * 0.35;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = anim.color || '#dfb15b';
        ctx.fillRect(75, 180, 600, 600);
    }

    renderBurst(ctx, anim, progress) {
        const count = anim.count || 8;
        const radius = progress * 54;
        const alpha = 1 - progress;
        const pSize = Math.max(3, Math.round(8 * (1 - progress * 0.6)));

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
        // 妖物破灭化墨消散
        const count = 12;
        const alpha = 1 - progress;
        ctx.globalAlpha = Math.max(0, alpha);

        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            const dist = progress * (28 + (i % 3) * 18);
            const px = Math.round(anim.x + Math.cos(angle) * dist);
            const py = Math.round(anim.y + Math.sin(angle) * dist - progress * 24);
            const s = Math.max(4, Math.round(14 * (1 - progress)));
            ctx.fillStyle = i % 3 === 0 ? '#dfb15b' : '#1b1422';
            ctx.fillRect(px - Math.floor(s / 2), py - Math.floor(s / 2), s, s);
        }
    }

    renderShieldRing(ctx, anim, progress) {
        const r = Math.round(24 + progress * 38);
        ctx.globalAlpha = Math.max(0, 1 - progress);
        ctx.strokeStyle = '#f7ca59';
        ctx.lineWidth = 4;
        ctx.strokeRect(Math.round(anim.x - r), Math.round(anim.y - r), r * 2, r * 2);

        ctx.strokeStyle = '#4da3e8';
        ctx.lineWidth = 2;
        const r2 = Math.max(8, r - 8);
        ctx.strokeRect(Math.round(anim.x - r2), Math.round(anim.y - r2), r2 * 2, r2 * 2);
    }

    renderMonsterBeam(ctx, anim, progress) {
        const alpha = Math.sin(progress * Math.PI);
        ctx.globalAlpha = Math.max(0, alpha * 0.85);
        ctx.strokeStyle = '#df493a';
        ctx.lineWidth = 4;
        if (typeof ctx.setLineDash === 'function') ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(Math.round(anim.x), Math.round(anim.y));
        ctx.lineTo(Math.round(anim.targetX), Math.round(anim.targetY));
        ctx.stroke();
        if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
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
