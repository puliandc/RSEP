import { isWeChatGame } from './Platform.js';

const SAMPLE_FILES = {
    scroll_open: 'assets/audio/scroll-open.mp3',
    dice_roll: 'assets/audio/dice-roll.mp3',
    turn_begin: 'assets/audio/sword-draw.mp3'
};

async function readSample(filePath) {
    if (isWeChatGame()) {
        return new Promise((resolve, reject) => {
            wx.getFileSystemManager().readFile({
                filePath,
                success: result => resolve(result?.data),
                fail: reject
            });
        });
    }
    const response = await fetch(filePath, { mode: 'same-origin' });
    if (!response.ok) throw new Error('Audio file unavailable');
    return response.arrayBuffer();
}

function decodeSample(ctx, bytes) {
    // 两种接口可同时存在，共用一次解码；只接收先返回的结果。
    return new Promise((resolve, reject) => {
        const result = ctx.decodeAudioData(bytes, resolve, reject);
        result?.then?.(resolve, reject);
    });
}

async function cacheSample(ctx, buffers, name, path) {
    // 占位也表示这批缓存仍有效。内存告警清空旧批次，后续请求使用新的 Map。
    buffers.set(name, null);
    try {
        if (typeof ctx.decodeAudioData !== 'function' || typeof ctx.createBufferSource !== 'function') return;
        const bytes = await readSample(path);
        if (!bytes?.byteLength || !buffers.has(name)) return;
        const buffer = await decodeSample(ctx, bytes);
        if (buffers.has(name) && (buffer?.length > 0 || buffer?.duration > 0)) buffers.set(name, buffer);
    } catch {
        // 录音可选。加载或解码失败时沿用程序音。
    }
}

// 立刻返回缓存。每段录音独立填充，失败或未完成时沿用程序音，不补播旧动作。
export function startLoadingSoundSamples(ctx) {
    const buffers = new Map();
    for (const [name, path] of Object.entries(SAMPLE_FILES)) {
        cacheSample(ctx, buffers, name, path);
    }
    return buffers;
}

// 仅在首次落款时加载。占位使解码挂起或失败时后续动作能直接走程序音。
export function loadLampSample(ctx, buffers) {
    return cacheSample(ctx, buffers, 'lamp_lit', 'assets/audio/lamp-lit.mp3');
}

// 低弦 C3、高弦 A3、竹管 G3。按源录音的实测音高变速。
const readingNotes = {
    low: { hz: 130.3, file: 'zheng-low' },
    high: { hz: 218.9, file: 'zheng-high' },
    breath: { hz: 197, file: 'bamboo' }
};

// 共用筝和竹管。进战斗才取鼓，进首领战才取锣，加载占位也阻止重复解码。
export function loadScoreNotes(ctx, theme, notes = new Map()) {
    function load(name, file) {
        if (notes.has(name)) return;
        cacheSample(ctx, notes, name, `assets/audio/${file}.mp3`);
    }
    for (const [key, note] of Object.entries(readingNotes)) load(key, note.file);
    if (theme === 'explore' || theme === 'boss') load('drum', 'skin');
    if (theme === 'boss') load('gong', 'gong');
    return notes;
}

export function scoreNote(notes, kind, pitch) {
    if (!notes) return null;
    if (kind === 'drum' || kind === 'gong') {
        const buffer = notes.get(kind);
        return buffer ? { buffer, frequency: kind === 'drum' ? 60 : 1 } : null;
    }
    if (kind !== 'qin' && kind !== 'xiao') return null;
    const key = kind === 'xiao' ? 'breath' : pitch < 170 ? 'low' : 'high';
    const buffer = notes.get(key);
    return buffer ? { buffer, frequency: readingNotes[key].hz } : null;
}

// 木质共鸣和钟体的振动模态。二阶递推，避免每个采样点求正弦和指数。
function addMode(data, rate, frequency, level, decaySeconds) {
    const angle = 2 * Math.PI * frequency / rate;
    const damping = Math.exp(-6 / (decaySeconds * rate));
    const feedback = 2 * damping * Math.cos(angle);
    const falloff = damping * damping;
    const length = Math.min(data.length, Math.ceil(rate * decaySeconds));
    let last = -level * Math.sin(angle);
    let value = 0;
    for (let i = 0; i < length; i++) {
        data[i] += value;
        const next = feedback * value - falloff * last;
        last = value;
        value = next;
    }
}

function strike(data, rate, seconds, level) {
    // 短促的指甲擦弦、鼓槌触皮或木鱼起音。独立的噪声序列不消耗游戏随机数。
    const length = Math.floor(seconds * rate);
    let seed = 733;
    let previous = 0;
    for (let i = 0; i < length; i++) {
        seed = (seed * 16807) % 2147483647;
        const value = seed / 1073741824 - 1;
        const fade = 1 - i / length;
        data[i] += (value - previous * 0.66) * fade * fade * level;
        previous = value;
    }
}

function pluck(data, rate, root) {
    // Karplus–Strong 延迟线。两点平均每轮引入半个采样的延迟，回放时补偿音高。
    const length = Math.round(rate / root - 0.5);
    const frequency = rate / (length + 0.5);
    const string = new Float32Array(length);
    for (let i = 0; i < length; i++) {
        const angle = 2 * Math.PI * i / length;
        string[i] = 0.58 * Math.sin(angle) + 0.35 * Math.sin(2 * angle + 0.4)
            + 0.24 * Math.sin(3 * angle) + 0.14 * Math.sin(5 * angle + 0.8)
            + 0.08 * Math.sin(7 * angle) + 0.06 * Math.sin(11 * angle + 0.5);
    }
    strike(string, rate, length / rate, 0.32);
    let mean = 0;
    for (const value of string) mean += value / length;
    for (let i = 0; i < length; i++) string[i] -= mean;
    const feedback = 0.5 * Math.exp(-3.3 / frequency);
    let previous = string[length - 1];
    for (let i = 0; i < data.length; i++) {
        const index = i % length;
        const value = string[index];
        string[index] = (value + previous) * feedback;
        previous = value;
        data[i] = value;
    }
    strike(data, rate, 0.018, 0.23);
    addMode(data, rate, 184, 0.21, 0.17);
    addMode(data, rate, 412, 0.16, 0.11);
    addMode(data, rate, 918, 0.09, 0.052);
    return frequency;
}

function templeBell(data, rate, root) {
    // 钟体的两个近频模态产生缓慢拍频，高音先散去。远处返回的反射晚于槌音。
    addMode(data, rate, root, 0.59, 3.7);
    addMode(data, rate, root + 1.25, 0.32, 3.2);
    addMode(data, rate, root * 1.49, 0.22, 2.1);
    addMode(data, rate, root * 2.06, 0.27, 1.44);
    addMode(data, rate, root * 2.76, 0.16, 0.87);
    addMode(data, rate, root * 4.18, 0.08, 0.34);
    const delay = Math.round(rate * 0.17);
    for (let i = delay; i < data.length; i++) data[i] += data[i - delay] * 0.21;
}

const INSTRUMENTS = {
    qin: { length: 1.45, attack: 0.0016 },
    bell: { length: 3.7, attack: 0.023, root: 220 },
    drum: { length: 0.46, attack: 0.0015, root: 61 },
    wood: { length: 0.12, attack: 0.0008, root: 746 }
};

// 按需生成三根弦与三种打击乐。单声道合计约 744 KiB，跨章节复用。
export function instrumentSample(ctx, cache, kind, pitch) {
    const spec = INSTRUMENTS[kind];
    const root = spec.root || (pitch < 156 ? 110 : pitch < 312 ? 220 : 440);
    const key = kind + root;
    if (cache.has(key)) return cache.get(key);
    const rate = Math.min(ctx.sampleRate || 44100, 22050);
    const buffer = ctx.createBuffer(1, Math.ceil(rate * spec.length), rate);
    const data = buffer.getChannelData(0);
    let frequency = root;
    if (kind === 'qin') frequency = pluck(data, rate, root);
    if (kind === 'bell') templeBell(data, rate, root);
    if (kind === 'drum') {
        strike(data, rate, 0.013, 0.28);
        addMode(data, rate, 84, 0.7, 0.46);
        addMode(data, rate, 137, 0.38, 0.28);
        addMode(data, rate, 229, 0.22, 0.12);
        addMode(data, rate, 365, 0.20, 0.058);
    }
    if (kind === 'wood') {
        strike(data, rate, 0.007, 0.45);
        addMode(data, rate, 708, 0.66, 0.09);
        addMode(data, rate, 1239, 0.33, 0.06);
        addMode(data, rate, 2420, 0.15, 0.037);
    }
    const onset = Math.round(rate * spec.attack);
    for (let i = 0; i < onset; i++) data[i] *= i / onset;
    const release = Math.round(rate * 0.055);
    for (let i = 0; i < release; i++) data[data.length - 1 - i] *= i / release;
    const sample = { buffer, frequency };
    cache.set(key, sample);
    return sample;
}

export function boatCue(ctx, notes, instruments) {
    const rate = Math.min(ctx.sampleRate || 22050, 22050);
    const buffer = ctx.createBuffer(1, Math.round(rate * 1.58), rate);
    const wave = buffer.getChannelData(0);
    let seed = 19;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;

    function ripple(time, duration, level, tone) {
        const start = Math.floor(time * rate);
        const n = Math.round(duration * rate);
        let smooth = 0, body = 0, low = 0;
        for (let i = 0; i < n; i++) {
            const t = i / n;
            smooth += 0.38 * (random() * 2 - 1 - smooth);
            body += 0.28 * (smooth - body);
            low += 0.095 * (body - low);
            wave[start + i] += level * Math.min(1, t * 9) * (1 - t) ** 2 * (body - low + (smooth - body) * 0.26);
        }
        // 短气泡由低至高，先密后疏。二阶递推，三角函数只在起音时计算。
        for (let k = 0; k < duration * 88; k++) {
            const offset = Math.floor(n * random() ** 1.9 * 0.87);
            const pitch = Math.min(rate * 0.4, tone * (0.74 + random() ** 2 * 5.5));
            const length = Math.floor((11 + 14 * random()) * rate / pitch);
            const decay = Math.exp(-5 / length);
            const falloff = decay * decay;
            const angle = 2 * Math.PI * pitch / rate;
            let feedback = 2 * decay * Math.cos(angle);
            const delta = -0.2 * decay * Math.sin(angle) * angle / length;
            let past = -level * (0.09 + random() ** 2 * 0.52) * (1 - offset / n) * Math.sin(angle);
            let value = 0;
            for (let i = 0; i < length; i++) {
                wave[start + offset + i] += value * Math.min(1, i * 0.075);
                const next = feedback * value - falloff * past;
                past = value;
                value = next;
                feedback += delta;
            }
        }
    }
    ripple(0.009, 0.62, 0.132, 284);
    ripple(0.102, 0.45, 0.112, 442);
    ripple(0.253, 0.34, 0.048, 764);
    ripple(0.446, 0.49, 0.095, 473);
    ripple(0.535, 0.27, 0.079, 520);
    ripple(0.653, 0.46, 0.071, 380);
    ripple(0.858, 0.38, 0.046, 557);

    // 只取已解码的高弦。有的基础库能播放录音但读不出采样点。
    let sample = scoreNote(notes, 'qin', 220);
    let data;
    try { data = sample?.buffer.getChannelData(0); } catch {}
    const recorded = Boolean(data?.length);
    if (!recorded) {
        sample = instrumentSample(ctx, instruments || new Map(), 'qin', 220);
        data = sample.buffer.getChannelData(0);
    }
    const step = (sample.buffer.sampleRate || ctx.sampleRate || rate) / (sample.frequency * rate);
    function pluck(time, pitch, level, duration) {
        const start = Math.floor(time * rate);
        const speed = pitch * step;
        const n = Math.min(wave.length - start, Math.floor(duration * rate), Math.floor((data.length - 1) / speed));
        let low = 0;
        for (let i = 0; i < n; i++) {
            const pos = i * speed;
            const j = Math.floor(pos);
            const value = data[j] + (data[j + 1] - data[j]) * (pos - j);
            low += 0.51 * (value - low);
            const fade = Math.min(1, i / (rate * 0.006), (n - 1 - i) / (rate * 0.21));
            const body = recorded ? 1 + 0.30 * Math.min(i / (rate * 0.16), 1) : 0.74;
            wave[start + i] += low * level * fade * body;
        }
    }
    // 呼应《引线》开头的 A–C–D。预留筝的触弦时间，让 D4 对准 600 ms 的鱼口亮点。
    pluck(0.112, 220, 0.284, 0.83);
    pluck(0.364, 261.63, 0.121, 0.28);
    pluck(0.574, 293.66, 0.322, 0.99);
    pluck(0.629, 587.33, 0.049, 0.42);
    return buffer;
}
