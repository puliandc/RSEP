import { GameConfig } from '../GameConfig.js';
import { drawAsset } from './drawAsset.js';
import { gradient } from './utils.js';

const frame = { x: 173, y: 146, size: 404 };
const lampGlow = [[0, '#ffde81'], [0.43, 'rgba(255, 126, 47, 0.46)'], [1, 'rgba(207, 62, 21, 0)']];

function drawLantern(ctx, time) {
    const x = 375 + Math.round(9 * Math.sin(time * 1.25));
    const y = 334 + Math.round(4 * Math.sin(time * 1.7));
    const light = gradient(ctx, [x, y, 5, x, y, 179], lampGlow);
    if (light) {
        ctx.fillStyle = light;
        ctx.globalAlpha = 0.88 + 0.12 * Math.sin(time * 3.2);
        ctx.fillRect(x - 179, y - 179, 358, 358);
        ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = '#d1a566';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(375, frame.y);
    ctx.lineTo(x, y - 102);
    ctx.stroke();
    // 一层层弯折的纸褶、中间留白和上下两道铜箍。
    for (let i = -8; i <= 8; i++) {
        const w = Math.round(94 * Math.sqrt(1 - (i / 9) ** 2));
        const top = y + 11 * i;
        ctx.fillStyle = '#912c1c';
        ctx.fillRect(x - w, top - 5, w * 2, 11);
        ctx.fillStyle = Math.abs(i) > 5 ? '#ef7740' : '#ffbc59';
        ctx.fillRect(x - w + 6, top - 4, w * 2 - 12, 9);
        ctx.fillStyle = '#ffe196';
        ctx.fillRect(x - Math.round(w * 0.63), top - 4, Math.round(w * 1.26), 9);
    }
    for (const dy of [-107, 92]) {
        ctx.fillStyle = '#4c1922';
        ctx.fillRect(x - 51, y + dy, 102, 16);
        ctx.fillStyle = '#e1a252';
        ctx.fillRect(x - 47, y + dy + 5, 94, 4);
    }
    ctx.fillStyle = '#c93a21';
    ctx.fillRect(x - 8, y + 108, 16, 12);
    for (let i = -4; i <= 4; i++) {
        ctx.strokeStyle = i % 2 ? '#ed6f32' : '#a8271b';
        ctx.beginPath();
        ctx.moveTo(x + 2 * i, y + 120);
        ctx.lineTo(x + 4 * i + Math.round(8 * Math.sin(time * 1.25 - 0.8)), y + 175 - Math.abs(i) * 2);
        ctx.stroke();
    }
    ctx.font = `bold 76px ${GameConfig.FONTS.TITLE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#822718';
    ctx.fillText('灯', x, y + 2);
}

export function drawLanternArt({ ctx, state, imageLoader }) {
    const { archive: { region, letter }, caseId } = state;
    const saved = imageLoader?.getSingleImage('letter');
    const scene = imageLoader?.getSingleImage('view');
    const art = letter.solved && saved?.caseId === caseId ? saved.image : null;
    const { x, y, size } = frame;
    const time = Date.now() / 1000;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = '#1c1c2f';
    ctx.fillRect(x, y, size, size);
    if (!drawAsset(ctx, art, x, y, size, size)) {
        if (scene?.region === region) {
            const { image } = scene;
            ctx.globalAlpha = 0.45;
            drawAsset(ctx, image, Math.round((image.width - image.height) / 2), 0, image.height, image.height, x, y, size, size);
            ctx.globalAlpha = 1;
        }
        drawLantern(ctx, time);
    }
    ctx.fillStyle = '#ffda88';
    for (let i = 1; i <= 17; i++) {
        const row = Math.round((i * 47 + time * (8 + i % 4 * 5)) % 380);
        const offset = 11 + i * 37 % 88 + Math.round(5 * Math.sin(time + i * 1.7));
        ctx.globalAlpha = Math.sin(row * Math.PI / 380) * (0.57 + 0.31 * Math.sin(3 * time + i));
        ctx.fillRect(i % 2 ? x + offset : x + size - offset, y + 10 + row, 2 + i % 3, 2 + i % 3);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#bd9558';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, size, size);
    ctx.strokeStyle = '#674839';
    ctx.strokeRect(x - 6, y - 6, size + 12, size + 12);
    ctx.restore();
}
