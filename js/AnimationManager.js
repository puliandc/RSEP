import { GameConfig } from './GameConfig.js';
import { SpriteAnimationManager } from './SpriteAnimationManager.js';

export class AnimationManager {
    constructor(eventBus = null) {
        this.animations = [];
        this.eventBus = eventBus;
        this.spriteAnimationManager = new SpriteAnimationManager(eventBus);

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
            duration: data.duration || 1000,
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
            if (anim.gravity) {
                anim.velocity.y += anim.gravity;
            }
        }

        this.spriteAnimationManager.update();
    }

    render(ctx) {
        const now = Date.now();

        this.renderSprites(ctx);

        for (const anim of this.animations) {
            const elapsed = now - anim.startTime;
            const progress = Math.min(1, elapsed / anim.duration);

            ctx.save();

            if (anim.type === 'text') {
                this.renderText(ctx, anim, progress);
            } else if (anim.type === 'flash') {
                this.renderFlash(ctx, anim, progress);
            } else if (anim.type === 'burst') {
                this.renderBurst(ctx, anim, progress);
            } else if (anim.type === 'slash') {
                this.renderSlash(ctx, anim, progress);
            }

            ctx.restore();
        }
    }

    renderSlash(ctx, anim, progress) {
        const x = anim.x;
        const y = anim.y;
        const size = anim.size || 40;
        const alpha = 1 - Math.pow(progress, 2);

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';

        // Draw a curved "slash" arc
        ctx.beginPath();
        const startAngle = anim.angle || 0;
        const endAngle = startAngle + Math.PI * 0.8;

        ctx.arc(x, y, size * (1 + progress * 0.2), startAngle, endAngle);
        ctx.stroke();

        // Glow
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.4)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(x, y, size * (1 + progress * 0.2), startAngle, endAngle);
        ctx.stroke();
    }

    renderText(ctx, anim, progress) {
        const alpha = 1 - Math.pow(progress, 3); // Fade out late
        const lift = progress * 50; // Float up

        ctx.globalAlpha = alpha;
        ctx.fillStyle = anim.color || '#fff';
        ctx.font = anim.font || 'bold 32px "Songti SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Stroke
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 3;
        ctx.strokeText(anim.text, anim.x, anim.y - lift);
        ctx.fillText(anim.text, anim.x, anim.y - lift);
    }

    renderFlash(ctx, anim, progress) {
        const alpha = 1 - progress;
        const scale = 1 + progress * 0.5;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = anim.color || '#fff';

        ctx.beginPath();
        ctx.arc(anim.x, anim.y, anim.radius * scale, 0, Math.PI * 2);
        ctx.fill();
    }

    renderBurst(ctx, anim, progress) {
        const count = 8;
        const radius = progress * 50;
        const alpha = 1 - progress;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = anim.color || '#fff';

        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            const px = anim.x + Math.cos(angle) * radius;
            const py = anim.y + Math.sin(angle) * radius;

            ctx.beginPath();
            ctx.arc(px, py, 3, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    renderSprites(ctx) {
        this.spriteAnimationManager.render(ctx);
    }
}
