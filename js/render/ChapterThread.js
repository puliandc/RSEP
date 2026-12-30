// 750 × 1334 画册坐标。各幅依次为出线点、两个控点。原画有线尾的五幅从线尾续出，
// 其余从画框落针，不横穿原画。控点中点为两段弧线共用的切点。
const seams = [
    [505, 510, 552, 532, 676, 556], // 绣面
    [625, 510, 607, 532, 654, 556], // 枯枝下的落叶
    [206, 510, 177, 530,  76, 556], // 左岸石台
    [147, 495, 115, 503,  91, 556], // 碑下草间的线
    [270, 507, 253, 530,  80, 556], // 线轴落入水中
    [535, 510, 614, 525, 681, 556], // 桥下倒影
    [269, 507, 229, 536, 109, 556], // 袖口垂在灯座旁的线
    [173, 510, 270, 527,  82, 573], // 浪里解开的结
    [608, 510, 651, 521, 660, 556], // 旗脚
    [ 72, 488,  96, 491,  75, 556], // 城下左岸的线尾
    [656, 510, 682, 547, 646, 556], // 右下枝头
    [604, 508, 584, 538, 683, 556]  // 窗下案角收针
];

const firstStitch = 500;
const stitchSpacing = 170;
const pullTime = 135;
const lastStitch = firstStitch + 2 * stitchSpacing;
const duration = lastStitch + 180;
const clocks = new WeakMap();

// 从看见画的第一帧起算。后台没有绘制，回来只推进一小步。合卷后时钟随书页释放。
function elapsed(dialog, now) {
    let clock = clocks.get(dialog);
    if (!clock) {
        clock = { last: now, ms: 0 };
        clocks.set(dialog, clock);
    } else if (clock.ms < duration) {
        clock.ms = Math.min(duration, clock.ms + Math.min(90, Math.max(0, now - clock.last)));
        clock.last = now;
    }
    return clock.ms;
}

// 只画已穿过的弧段。曲线起点和走过的部分不随时间移动。
function point(start, control, end, t) {
    const u = 1 - t;
    return Math.round(u * u * start + 2 * u * t * control + t * t * end);
}

function pull(ctx, x, y, cx, cy, endX, endY, t) {
    ctx.quadraticCurveTo(
        Math.round(x + t * (cx - x)), Math.round(y + t * (cy - y)),
        point(x, cx, endX, t), point(y, cy, endY, t)
    );
}

function needle(ctx, x, y, dir, t, last) {
    // 末幅收针，针身退入纸背，只留一枚回针结。
    const size = Math.round((last ? Math.sin(t * Math.PI) : t * (2 - t)) * 32);
    if (size > 4) {
        const tip = x + dir * size;
        const ty = y - Math.round(size / 3);
        ctx.beginPath();
        ctx.moveTo(x, y - 3);
        ctx.lineTo(tip, ty);
        ctx.lineTo(x + dir * 5, y + 2);
        ctx.lineTo(x, y + 3);
        ctx.fillStyle = '#734426';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + dir * 4, y - 1);
        ctx.lineTo(tip - dir * 2, ty + 1);
        ctx.strokeStyle = '#ffce75';
        ctx.stroke();
    }
    ctx.fillStyle = '#802321';
    ctx.fillRect(x - 3, y - 2, 6, 6);
    ctx.fillStyle = '#f5975a';
    ctx.fillRect(x - 1, y - 1, 3, 2);
}

export function drawChapterThread(ctx, dialog, drawn, now = Date.now()) {
    const [x, y, ax, ay, bx, by] = seams[dialog.page - 1];
    const dir = x < 375 ? 1 : -1;
    const lock = dir === 1 ? 148 : 602;
    ctx.save();
    ctx.fillStyle = '#ad8351';
    if (!drawn || dir < 0) ctx.fillRect(99, 555, 145, 2);
    if (!drawn || dir > 0) ctx.fillRect(506, 555, 145, 2);
    if (drawn) {
        const ms = elapsed(dialog, now);
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        pull(ctx, x, y, ax, ay, mx, my, Math.min(1, ms / 260));
        if (ms > 260) pull(ctx, mx, my, bx, by, lock, 556, Math.min(1, (ms - 260) / 240));
        for (let i = 0; i < 3; i++) {
            const t = Math.min(1, (ms - firstStitch - i * stitchSpacing) / pullTime);
            if (t <= 0) break;
            const hole = lock + i * 36 * dir;
            ctx.fillStyle = '#b6986c';
            ctx.fillRect(hole - 2, 554, 5, 5);
            ctx.fillRect(hole + 10 * dir - 2, 554, 5, 5);
            const start = hole + 10 * dir;
            ctx.moveTo(start, 556);
            pull(ctx, start, 556, start + 13 * dir, 551, start + 26 * dir, i === 2 ? 554 : 556, t);
        }
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#86211d';
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#dc5438';
        ctx.stroke();
        if (ms > lastStitch) {
            const t = Math.min(1, (ms - lastStitch) / pullTime);
            const eyeX = lock + point(82, 95, 108, t) * dir;
            const eyeY = point(556, 551, 554, t);
            needle(ctx, eyeX, eyeY, dir, (ms - lastStitch) / (duration - lastStitch), dialog.page === seams.length);
        }
    }
    ctx.restore();
}
