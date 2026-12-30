// @vitest-environment node
import { expect, it } from 'vitest';
import { chapters } from '../../js/levels/Chapters.js';
import { drawChapterThread } from '../../js/render/ChapterThread.js';

function frame(page, now, drawn = true) {
    const calls = [];
    const ctx = {};
    for (const name of ['save', 'restore', 'beginPath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'stroke', 'fill', 'fillRect']) {
        ctx[name] = (...args) => calls.push([name, ...args]);
    }
    drawChapterThread(ctx, page, drawn, now);
    return calls;
}

it('十二幅沿各自的线尾或框边起针，针脚不越过题签和正文，绘制坐标均为整数', () => {
    const anchors = new Set();
    const illustrated = [];
    for (let page = 1; page <= chapters.length; page++) {
        const dialog = Object.freeze({ page });
        const start = frame(dialog, 0).find(([op]) => op === 'moveTo');
        anchors.add(start.slice(1).join());
        if (start[2] < 510) illustrated.push(page);
        for (let time = 0; time <= 1100; time += 50) {
            for (const [op, ...points] of frame(dialog, time)) {
                if (!points.length) continue;
                expect(points.every(Number.isInteger)).toBe(true);
                if (op === 'fillRect') {
                    points[2] += points[0];
                    points[3] += points[1];
                }
                for (let i = 0; i < points.length; i += 2) {
                    const x = points[i];
                    const y = points[i + 1];
                    expect(x >= 47 && x <= 703 && (x <= 290 || x >= 460)).toBe(true);
                    expect(y >= 488 && y <= 578).toBe(true);
                }
            }
        }
    }
    expect(anchors.size).toBe(chapters.length);
    expect(illustrated).toEqual([4, 5, 7, 10, 12]);
});

it('等画时保持原题签，迟到首帧从头起针，跨后台只推进一帧，重开同页可重新走线', () => {
    const a = { page: 5 };
    const b = { page: 5 };
    const placeholder = frame(a, 0, false);
    expect(placeholder.filter(([op]) => op === 'fillRect')).toHaveLength(2);
    expect(frame(a, 5000, false)).toEqual(placeholder);
    expect(frame(a, 5001)).toEqual(frame(b, 0));
    expect(frame(a, 90000)).toEqual(frame(b, 90));
    expect(frame(a, 90050)).not.toEqual(frame({ page: 5 }, 90050));
    expect(frame(a, 90051, false)).toEqual(placeholder);
});

it('起针后约一秒静止。末幅收针入纸，留下线结', () => {
    for (const page of [1, 12]) {
        const dialog = { page };
        let moving;
        for (let ms = 0; ms <= 900; ms += 50) moving = frame(dialog, ms);
        expect(moving.some(([op]) => op === 'lineTo')).toBe(true);
        let final;
        for (let ms = 950; ms <= 1100; ms += 50) final = frame(dialog, ms);
        expect(final.some(([op]) => op === 'lineTo')).toBe(page !== 12);
        expect(final.filter(([op]) => op === 'quadraticCurveTo')).toHaveLength(5);
        expect(frame(dialog, 1120)).toEqual(final);
        expect(frame(dialog, 90000)).toEqual(final);
    }
});
