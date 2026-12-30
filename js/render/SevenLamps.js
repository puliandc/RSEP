import { GameConfig } from '../GameConfig.js';
import { pendingExtra } from '../ArchiveLayout.js';
import { caseStory } from '../CaseBook.js';
import { getRiddle } from '../levels/Riddles.js';
import { readingBadge, readingTip } from '../levels/LanternFates.js';
import { lanternEpilogue } from '../levels/LanternEpilogues.js';
import { drawAsset } from './drawAsset.js';
import { drawAction } from './ui/ButtonComponent.js';
import { drawPixelPlaque, gradient } from './utils.js';

const { FONTS } = GameConfig;
const gold = '#ffda8b';
const jade = '#9fe8d7';
const lampGlow = [[0, '#ffd68b'], [1, 'rgba(252,100,36,0)']];
const ordinal = '一二三四五六七';
const goals = {
    clear: '清场', hunt: '斩首', light: '斩首归灯', return: '清场归灯',
    spare: '只留白标', escort: '斩首护送'
};

function text(ctx, value, x, y, px, tint, width, align = 'center') {
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tint;
    ctx.font = `bold ${px}px ${px >= 31 ? FONTS.TITLE : FONTS.UI}`;
    ctx.fillText(value, x, y, width);
}

function lamp(ctx, index, lit, next, time) {
    const swing = Math.round(3 * Math.sin(time * 1.2 + index * 0.87));
    const x = 105 + index * 90 + swing;
    const y = 183 + Math.round(18 * Math.sin(index / 6 * Math.PI));
    const rim = lit ? '#ffbe54' : next ? gold : '#9b8485';
    ctx.fillStyle = rim;
    ctx.fillRect(x - 1, 136, 2, y - 163);
    if (lit) {
        const r = 45 + Math.round(3 * Math.sin(time * 2 + index));
        const glow = gradient(ctx, [x, y, 2, x, y, r], lampGlow);
        if (glow) {
            ctx.fillStyle = glow;
            ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
        }
    }
    ctx.fillStyle = lit ? '#bd461e' : '#272232';
    ctx.fillRect(x - 24, y - 19, 48, 38);
    ctx.fillRect(x - 19, y - 25, 38, 50);
    ctx.fillStyle = lit ? '#ffae4b' : next ? '#5b3941' : '#484054';
    ctx.fillRect(x - 18, y - 21, 36, 42);
    ctx.fillStyle = rim;
    ctx.fillRect(x - 14, y - 28, 28, 5);
    ctx.fillRect(x - 14, y + 23, 28, 5);
    ctx.fillRect(x + swing - 2, y + 28, 5, 12);
    text(ctx, ordinal[index], x, y, 26, lit ? '#6c221c' : next ? gold : '#d0c1be', 36);
}

function lanterns({ ctx, state, imageLoader }, picks) {
    const view = imageLoader?.getSingleImage('view');
    ctx.save();
    ctx.fillStyle = '#222235';
    ctx.fillRect(45, 135, 660, 218);
    if (view?.region === state.archive.region && view.image) {
        const { width, height } = view.image;
        const h = Math.min(height, Math.round(width * 218 / 660));
        ctx.imageSmoothingEnabled = true;
        drawAsset(ctx, view.image, 0, Math.round((height - h) / 2), width, h, 45, 135, 660, 218);
        ctx.fillStyle = 'rgba(6,9,26,0.67)';
        ctx.fillRect(45, 135, 660, 218);
    }
    const time = Date.now() / 1000;
    picks.ids.forEach((id, i) => lamp(ctx, i, state.book.solved[id] != null, id === picks.next, time));
    const seconds = Math.max(1, Math.round(picks.ms / 1000));
    const clock = `${Math.floor(seconds / 60)}分${seconds % 60}秒`;
    const summary = picks.timed ? `${picks.timed} 局首破共 ${clock}` : '可任选一局，不必按顺序';
    text(ctx, `《${caseStory(picks.caseId).title}》 · 已点亮 ${picks.done} / 7`, 375, 271, 34, gold, 610);
    text(ctx, state.bookSaveError ? '存档失败，回案册可重试' : summary, 375, 324, 26,
        state.bookSaveError ? '#ff9b82' : '#f7ead3', 610);
    ctx.restore();
}

export function drawSevenLamps(renderer, layout) {
    const { ctx, state } = renderer;
    const { picks } = state.archive;
    if (renderer.lampPage?.caseId !== picks.caseId) {
        renderer.lampPage = { caseId: picks.caseId, rows: picks.ids.map(id => getRiddle(id)) };
    }
    const { rows } = renderer.lampPage;
    lanterns(renderer, picks);
    layout.pickRows.forEach(({ x, y, w, h }, index) => {
        const { id, name, kind, rolls } = rows[index];
        const lit = state.book.solved[id] != null;
        const next = id === picks.next;
        const last = index === rows.length - 1;
        const accent = next || last ? gold : lit ? jade : '#e3c6ae';
        drawPixelPlaque(ctx, x, y, w, h, {
            bg: next ? '#3b2530' : lit ? '#102b31' : '#1c1c2d',
            border: next ? gold : lit ? '#397268' : '#66536c', borderWidth: 2, cut: 8,
            innerBorder: null, cornerStuds: false, shadowOffset: 2
        });
        const badge = readingBadge(state.book, id);
        const tip = readingTip(state.book, rows[index]);
        text(ctx, ordinal[index], x + 44, y + (badge ? 29 : 46), 31, accent, 44);
        if (badge) text(ctx, badge, x + 44, y + 65, 24, lit ? jade : gold, 74);
        text(ctx, name, x + 88, y + 46, 32, '#ffedcb', 143, 'left');
        text(ctx, `${rolls.length}回 · ${goals[kind]}`, x + 365, y + (tip ? 29 : 46), 26, '#e1d8d7', 224);
        if (tip) text(ctx, tip, x + 365, y + 65, 25, jade, 224);
        const status = last ? (lit ? '已收信' : '委托') : lit ? '已破' : next ? '推荐' : `第${id}题`;
        text(ctx, status + ' 〉', x + w - 14, y + 46, 26, accent, 152, 'right');
    });
    const index = picks.ids.indexOf(picks.next);
    const letter = lanternEpilogue(picks.caseId);
    const solved = state.book.solved[letter.id] != null;
    const subLabel = index >= 0 ? `第 ${picks.next} 题 · 可跳选，可看解法` : `《${letter.title}》 · 七灯齐明`;
    const go = index >= 0 ? `第${ordinal[index]}局 · ${rows[index].name}` : '读守灯余话';
    drawAction(ctx, layout.proceed, go, { fontSize: 34, subLabel, subFontSize: 25 });
    drawAction(ctx, layout.clues, '回手记', { primary: false, fontSize: 29 });
    const extra = pendingExtra(state);
    if (extra) {
        drawAction(ctx, layout.alternative, extra.question, {
            primary: false, fontSize: 28, subFontSize: 24,
            subLabel: `${extra.alternate ? '另试一途' : '另有一局'} · 第 ${extra.id} 题`
        });
    } else {
        drawAction(ctx, layout.alternative, index < 0 ? '重玩第一局' : solved ? '重读回信' : '直接赴约守灯',
            { primary: false, fontSize: 29 });
    }
}
