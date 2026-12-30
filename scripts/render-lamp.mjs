// nanliu_music，Freesound #847157，CC0。https://freesound.org/people/nanliu_music/sounds/847157/
// 仅离线重制。将作者的 HQ MP3 放在下述临时路径后，运行 node scripts/render-lamp.mjs。
import { execFileSync } from 'node:child_process';
import { LAMP_PHRASE, PENTATONIC_HZ } from '../js/Score.js';

const input = 'Temp/audio-audition/freesound-847157-hq.mp3';
const output = 'assets/audio/lamp-lit.mp3';
const rate = 96000;
const raw = ['-ar', String(rate), '-ac', '1', '-f', 'f32le'];
const source = execFileSync('ffmpeg', [
    '-v', 'error', '-i', input, '-af', 'highpass=f=90,lowpass=f=14200', ...raw, '-'
], { maxBuffer: 8 << 20 });
const samples = new Float32Array(source.buffer, source.byteOffset, source.length / 4);

function pluck(track, [time, index, level, length, bend = 0]) {
    // 两次独立拨弦。低声部截取后段 C3，高声部截取前段 A3，保留短暂的触弦声。
    const low = index <= 2;
    const speed = PENTATONIC_HZ[index] / (low ? 130.3 : 218.9);
    const offset = Math.round(time * rate);
    let pos = rate * (low ? 7.412 : 0.038);
    const end = Math.min(track.length - offset, Math.round(length * rate));
    const tail = Math.min(0.29 * rate, end * 0.35);
    for (let i = 0; i < end; i++) {
        const sec = i / rate;
        const p = Math.floor(pos);
        if (p + 1 >= samples.length) throw new Error('需要原始时长的 HQ 录音');
        const x = samples[p] + (samples[p + 1] - samples[p]) * (pos - p);
        const fade = Math.min(1, i / (rate * 0.005)) * Math.sin(Math.PI * 0.5 * Math.min(1, (end - i) / tail)) ** 2;
        // 按弦由略低处回正，收尾轻揉。
        const cents = bend * Math.exp(-sec * 22) + (bend ? 7 * Math.sin(33 * sec) * Math.min(1, sec * 3) : 0);
        track[offset + i] += level * x * fade;
        pos += speed * 2 ** (cents / 1200);
    }
}

const dry = new Float32Array(Math.floor(2.08 * rate));
for (const note of LAMP_PHRASE) pluck(dry, note);
const wet = dry.slice();
const reflections = [
    [13, 0.10], [26, -0.07], [53, 0.09], [77, 0.074],
    [126, 0.06], [206, 0.052], [321, 0.038], [456, 0.028]
];
for (const [ms, level] of reflections) {
    const delay = Math.round(ms * rate / 1000);
    for (let i = delay; i < wet.length; i++) wet[i] += dry[i - delay] * level;
}
for (let i = 0; i < wet.length; i++) {
    wet[i] = Math.tanh(wet[i] * 1.36) * 0.319 * Math.min(1, (wet.length - i) / (rate * 0.165));
}
execFileSync('ffmpeg', [
    '-y', '-v', 'error', ...raw, '-i', '-', '-map_metadata', '-1',
    '-ar', '24000', '-b:a', '64k', '-c:a', 'libmp3lame', output
], { input: Buffer.from(wet.buffer) });
