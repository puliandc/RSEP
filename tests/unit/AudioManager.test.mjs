import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager } from '../../js/AudioManager.js';
import { LAMP_PHRASE, THEMES, scoreFor, scoreStep } from '../../js/Score.js';

function pcmContext(overrides = {}) {
    const sources = [];
    return {
        sources,
        state: 'running',
        currentTime: 1,
        sampleRate: 22050,
        destination: {},
        createGain: () => ({ gain: { value: 0 }, connect: vi.fn() }),
        createBuffer: vi.fn((channels, length, sampleRate) => {
            const data = Array.from({ length: channels }, () => new Float32Array(length));
            return { length, sampleRate, getChannelData: channel => data[channel] };
        }),
        createBufferSource: vi.fn(() => {
            const source = { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null, playbackRate: { value: 1 } };
            sources.push(source);
            return source;
        }),
        suspend: vi.fn(function () { this.state = 'suspended'; }),
        resume: vi.fn(function () { this.state = 'running'; }),
        close: vi.fn(),
        ...overrides
    };
}

function oscillatorContext(overrides = {}) {
    const noop = () => {};
    const param = () => ({
        value: 0, setValueAtTime: noop, linearRampToValueAtTime: noop, exponentialRampToValueAtTime: noop
    });
    return pcmContext({
        createGain: () => ({ gain: param(), connect: noop }),
        createOscillator: vi.fn(() => ({ frequency: param(), connect: noop, start: noop, stop: noop })),
        createBiquadFilter: vi.fn(() => ({ frequency: param(), Q: param(), connect: noop })),
        createConvolver: () => ({ connect: noop }),
        ...overrides
    });
}

function wechat(context, muted = false) {
    vi.stubGlobal('wx', {
        createCanvas: vi.fn(),
        createWebAudioContext: vi.fn(() => context),
        getStorageSync: () => muted ? '1' : '0',
        setStorageSync: vi.fn()
    });
    return new AudioManager();
}

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('录音音效与程序音回退', () => {
    it('微信首触后读本地三段音频，未就绪时立即合成，完成后不补播', async () => {
        const ctx = pcmContext({ decodeAudioData: vi.fn((data, success) => success({ length: 10, data })) });
        const audio = wechat(ctx);
        const files = new Map();
        const readFile = vi.fn(({ filePath, success }) => {
            const data = new ArrayBuffer(8);
            files.set(filePath, data);
            success({ data });
        });
        wx.getFileSystemManager = () => ({ readFile });
        vi.stubGlobal('fetch', vi.fn());
        expect(wx.createWebAudioContext).not.toHaveBeenCalled();
        expect(readFile).not.toHaveBeenCalled();

        audio.play('dice_roll');
        expect(ctx.sources).toHaveLength(7);
        await vi.advanceTimersByTimeAsync(0);
        expect(ctx.sources).toHaveLength(7);
        expect(vi.getTimerCount()).toBe(0);
        for (const [name, file] of [
            ['scroll_open', 'scroll-open'], ['dice_roll', 'dice-roll'], ['turn_begin', 'sword-draw']
        ]) {
            audio.play(name);
            const source = ctx.sources.at(-1);
            expect(source.buffer.data).toBeInstanceOf(ArrayBuffer);
            expect(source.buffer.data).toBe(files.get(`assets/audio/${file}.mp3`));
            expect(source.connect).toHaveBeenCalledWith(audio.sfxGain);
            expect(source.start).toHaveBeenCalledWith(ctx.currentTime);
        }
        expect(ctx.sources).toHaveLength(10);
        audio.play('attack_sword');
        expect(ctx.sources).toHaveLength(12);
        expect(ctx.sources.slice(-2).every(source => !source.buffer.data)).toBe(true);
        expect(ctx.decodeAudioData).toHaveBeenCalledTimes(3);
        expect(readFile).toHaveBeenCalledTimes(3);
        expect(fetch).not.toHaveBeenCalled();
        expect(wx.createWebAudioContext).toHaveBeenCalledOnce();
    });

    it('静音不初始化，后台和中断期间即使解码完成也不会追播', async () => {
        const pending = [];
        const ctx = pcmContext({ decodeAudioData: (_, success) => pending.push(success) });
        const audio = wechat(ctx, true);
        const readFile = vi.fn(({ success }) => success({ data: new ArrayBuffer(2) }));
        wx.getFileSystemManager = () => ({ readFile });
        audio.unlock();
        expect(readFile).not.toHaveBeenCalled();
        audio.toggleMute();
        await vi.advanceTimersByTimeAsync(0);
        expect(ctx.sources).toHaveLength(1);
        audio.setInterrupted(true);
        audio.setHidden(true);
        const buffer = { duration: 0.54 };
        pending.forEach(success => success(buffer));
        await vi.advanceTimersByTimeAsync(0);
        audio.setInterrupted(false);
        audio.play('dice_roll');
        audio.setHidden(false);
        expect(ctx.sources).toHaveLength(1);
        audio.play('dice_roll');
        const source = ctx.sources.at(-1);
        expect(source.buffer).toBe(buffer);
        audio.toggleMute();
        expect(source.stop).toHaveBeenCalledOnce();
        expect(readFile).toHaveBeenCalledTimes(3);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('浏览器同源读取，用 Promise 解码，单文件错误和读取失败互不影响', async () => {
        const ctx = pcmContext({
            decodeAudioData: vi.fn(async data => {
                if (data.byteLength === 1) throw new Error('decode failed');
                return { duration: 0.54, data };
            })
        });
        vi.stubGlobal('wx', { getFileSystemManager: vi.fn() });
        vi.stubGlobal('localStorage', { getItem: () => '0' });
        vi.stubGlobal('AudioContext', function () { return ctx; });
        vi.stubGlobal('fetch', vi.fn(async path => ({
            ok: !path.endsWith('sword-draw.mp3'),
            arrayBuffer: async () => new ArrayBuffer(path.endsWith('dice-roll.mp3') ? 2 : 1)
        })));
        const audio = new AudioManager();
        audio.unlock();
        await vi.advanceTimersByTimeAsync(0);
        expect(fetch).toHaveBeenCalledTimes(3);
        expect(fetch).toHaveBeenCalledWith('assets/audio/dice-roll.mp3', { mode: 'same-origin' });
        expect(wx.getFileSystemManager).not.toHaveBeenCalled();
        expect(ctx.decodeAudioData).toHaveBeenCalledTimes(2);
        audio.play('dice_roll');
        expect(ctx.sources).toHaveLength(1);
        expect(ctx.sources[0].buffer.data.byteLength).toBe(2);
        audio.play('scroll_open');
        audio.play('turn_begin');
        expect(ctx.sources).toHaveLength(6);
        expect(audio.unavailable).toBe(false);
    });

    it('加载不回调、损坏和播放抛错都保留即时程序音，不禁用整个上下文', async () => {
        const ctx = pcmContext({
            decodeAudioData: vi.fn((data, success) => {
                if (data.byteLength === 1) return success({ length: 0 });
                success({ length: 8 });
                return Promise.reject(new Error('duplicate callback'));
            })
        });
        const audio = wechat(ctx);
        wx.getFileSystemManager = () => ({
            readFile({ filePath, success }) {
                if (filePath.endsWith('scroll-open.mp3')) return;
                success({ data: new ArrayBuffer(filePath.endsWith('sword-draw.mp3') ? 1 : 2) });
            }
        });
        audio.unlock();
        await vi.advanceTimersByTimeAsync(0);
        const stop = vi.fn();
        ctx.createBufferSource.mockReturnValueOnce({
            connect: vi.fn(), stop, start: () => { throw new Error('unsupported buffer'); }
        });
        audio.play('dice_roll');
        expect(stop).toHaveBeenCalledOnce();
        audio.play('dice_roll');
        audio.play('scroll_open');
        audio.play('turn_begin');
        expect(ctx.sources).toHaveLength(7 + 7 + 2 + 3);
        expect(audio._sources.size).toBe(ctx.sources.length);
        expect(audio.unavailable).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe('点灯与收信落款', () => {
    function deferLamp() {
        const buffer = { duration: 2.08 };
        const ctx = pcmContext({ decodeAudioData: vi.fn((_, success) => success(buffer)) });
        const audio = wechat(ctx);
        let complete;
        const readFile = vi.fn(({ filePath, success, fail }) => {
            if (filePath === 'assets/audio/lamp-lit.mp3') complete = () => success({ data: new ArrayBuffer(4) });
            else fail();
        });
        wx.getFileSystemManager = () => ({ readFile });
        return { ctx, audio, readFile, buffer, finish: () => complete() };
    }

    it('掀角只合成一份衔书，连点不重叠。静音和释放途中不用新缓存', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.unlock();
        audio.prepareBoatCue();
        const cache = audio._recordings;
        const sample = cache.get('boat_letter');
        expect(sample.length).toBe(Math.round(1.58 * ctx.sampleRate));
        const wave = sample.getChannelData(0);
        expect(wave.every(Number.isFinite)).toBe(true);
        expect(wave.some(v => Math.abs(v) > 0.05)).toBe(true);
        const size = ctx.createBuffer.mock.calls.length;
        const started = ctx.sources.length;
        audio.prepareBoatCue();
        audio.play('boat_letter');
        audio.play('boat_letter');
        expect(ctx.createBuffer).toHaveBeenCalledTimes(size);
        expect(ctx.sources).toHaveLength(started + 1);
        expect(ctx.sources.at(-1).buffer).toBe(sample);
        audio.toggleMute(false);
        audio.releaseCache();
        expect(cache.has('boat_letter')).toBe(false);
        audio.prepareBoatCue();
        audio.play('boat_letter');
        expect(ctx.createBuffer).toHaveBeenCalledTimes(size);
        expect(ctx.sources).toHaveLength(started + 1);
    });

    it('只在真正点灯时读取古筝，首声可用，伴奏短暂让拍后从下一音继续', async () => {
        const { ctx, audio, readFile, buffer, finish } = deferLamp();
        audio.setTheme('title');
        audio.unlock();
        expect(readFile).toHaveBeenCalledTimes(3);
        const music = [...audio._musicSources];
        expect(audio._step).toBe(1);
        audio.play('lamp_lit');
        audio.play('lamp_lit');
        expect(readFile).toHaveBeenCalledTimes(4);
        await vi.advanceTimersByTimeAsync(32);
        finish();
        await vi.advanceTimersByTimeAsync(0);
        const lamp = ctx.sources.at(-1);
        expect(lamp.buffer).toBe(buffer);
        expect(lamp.connect).toHaveBeenCalledWith(audio.sfxGain);
        expect(ctx.sources).toHaveLength(music.length + 1);
        expect(music.every(source => !source.stop.mock.calls.length)).toBe(true);
        await vi.advanceTimersByTimeAsync(1100);
        expect(audio._step).toBe(1);
        await vi.advanceTimersByTimeAsync(370);
        expect(audio._step).toBe(2);
        audio.play('lamp_lit');
        expect(ctx.sources.at(-1).buffer).toBe(buffer);
        expect(readFile).toHaveBeenCalledTimes(4);
        expect(vi.getTimerCount()).toBe(1);
    });

    it('微信加载悬置时按相同音型回退，迟到只缓存，下次使用录音', async () => {
        const { ctx, audio, readFile, buffer, finish } = deferLamp();
        audio.play('lamp_lit');
        await vi.advanceTimersByTimeAsync(90);
        expect(ctx.sources).toHaveLength(LAMP_PHRASE.length);
        for (const [i, [time]] of LAMP_PHRASE.entries()) {
            const source = ctx.sources[i];
            expect(source.start).toHaveBeenCalledWith(ctx.currentTime + time);
            expect(source.connect).toHaveBeenCalledWith(audio.sfxGain);
        }
        finish();
        await vi.advanceTimersByTimeAsync(1800);
        expect(ctx.sources).toHaveLength(LAMP_PHRASE.length);
        audio.play('lamp_lit');
        expect(ctx.sources.at(-1).buffer).toBe(buffer);
        expect(readFile).toHaveBeenCalledTimes(4);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('网页同源解码失败即回退，再次点灯不反复下载，已有伴奏也为解码让拍', async () => {
        const ctx = pcmContext({
            decodeAudioData: vi.fn(async () => { throw new Error('codec unavailable'); })
        });
        vi.stubGlobal('wx', {});
        vi.stubGlobal('localStorage', { getItem: () => '0' });
        vi.stubGlobal('AudioContext', function () { return ctx; });
        vi.stubGlobal('fetch', vi.fn(async path => ({
            ok: path.endsWith('lamp-lit.mp3'), arrayBuffer: async () => new ArrayBuffer(8)
        })));
        const audio = new AudioManager();
        audio.setTheme('title');
        audio.unlock();
        vi.advanceTimersByTime(THEMES.title.stepMs - 10);
        audio.play('lamp_lit');
        // 先走到下一拍，异步下载尚未返回。
        vi.advanceTimersByTime(10);
        expect(audio._step).toBe(1);
        await vi.advanceTimersByTimeAsync(0);
        expect(ctx.sources.length - audio._musicSources.size).toBe(LAMP_PHRASE.length);
        await vi.advanceTimersByTimeAsync(2000);
        audio.play('lamp_lit');
        expect(ctx.sources.length - audio._musicSources.size).toBe(2 * LAMP_PHRASE.length);
        expect(fetch).toHaveBeenCalledWith('assets/audio/lamp-lit.mp3', { mode: 'same-origin' });
        const files = fetch.mock.calls.map(([file]) => file);
        expect(files).toHaveLength(7); // 三枚动作音、落款和卷首空拍加载的筝笛。
        expect(new Set(files).size).toBe(7);
        expect(ctx.decodeAudioData).toHaveBeenCalledOnce();
        expect(audio.unavailable).toBe(false);
    });

    it.each(['hidden', 'interrupted', 'effects', 'mute', 'cache'])(
        '等待录音时 %s 使旧请求作废，恢复后不追播', async reason => {
            const { ctx, audio, finish } = deferLamp();
            audio.play('lamp_lit');
            if (reason === 'hidden') audio.setHidden(true);
            if (reason === 'interrupted') audio.setInterrupted(true);
            if (reason === 'effects') audio.setChannels({ effects: false });
            if (reason === 'mute') audio.toggleMute(false);
            if (reason === 'cache') audio.releaseCache();
            expect(vi.getTimerCount()).toBe(0);
            audio.setHidden(false);
            audio.setInterrupted(false);
            audio.setChannels({ effects: true });
            if (reason === 'mute') audio.toggleMute(false);
            const before = ctx.sources.length;
            finish();
            await vi.advanceTimersByTimeAsync(1600);
            expect(ctx.sources).toHaveLength(before);
        });

    it('静音和关闭音效都不读古筝，缺少解码时即时回退且保留音源上限', () => {
        const { audio, readFile } = deferLamp();
        audio.setChannels({ effects: false });
        audio.play('lamp_lit');
        audio.toggleMute(false);
        audio.setChannels({ effects: true });
        audio.play('lamp_lit');
        expect(readFile).not.toHaveBeenCalled();

        const ctx = oscillatorContext();
        const basic = wechat(ctx);
        for (let i = 0; i < 4; i++) {
            basic.play('lamp_lit');
            vi.advanceTimersByTime(2000);
        }
        expect(ctx.createOscillator).toHaveBeenCalledTimes(4 * 3 * LAMP_PHRASE.length);
        expect(basic._sources.size).toBeLessThanOrEqual(48);
        expect(basic.unavailable).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe('原创配乐《墨痕》', () => {
    it.each(['title', 'explore', 'boss'])('%s 共用六音主句，六段旋律各异且整轮可重复', theme => {
        const steps = Array.from({ length: 192 }, (_, step) => scoreStep(theme, step));
        const melody = steps.map(note => note.qin);
        expect(melody.filter(Boolean).slice(0, 6)).toEqual([293.66, 440, 523.25, 392, 349.23, 293.66]);
        const phrases = Array.from({ length: 6 }, (_, i) => melody.slice(i * 32, (i + 1) * 32).join());
        expect(new Set(phrases).size).toBe(6);
        const rests = steps.filter(({ qin, bass, xiao, bell, pulse }) => !(qin || bass || xiao || bell) && pulse === '.');
        expect(rests.length).toBeGreaterThan(48);
        for (const { qin, bass, xiao, bell, pulse } of steps) {
            expect([qin, bass, xiao, bell].every(note => Number.isFinite(note) && note >= 0)).toBe(true);
            expect('.Xo+').toContain(pulse);
        }
        expect(Array.from({ length: 192 }, (_, i) => scoreStep(theme, i + 192))).toEqual(steps);
    });

    it('战斗换章移调并延续当前乐句，切主题单独起拍，暂停不推进', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.setTheme('explore', 1);
        audio.unlock();
        vi.advanceTimersByTime(THEMES.explore.stepMs * 40);
        audio.setTheme('explore', 4);
        expect(audio._step).toBe(41);
        expect(scoreStep('explore', 0, audio.actIndex).qin).toBeLessThan(scoreStep('explore', 0).qin);
        expect(scoreStep('title', 0, audio.actIndex)).toEqual(scoreStep('title', 0));
        audio.setInterrupted(true);
        vi.advanceTimersByTime(5000);
        expect(audio._step).toBe(41);
        audio.setInterrupted(false);
        expect(audio._step).toBe(42);
        audio.setTheme('boss', 4);
        expect(audio._step).toBe(1);
        expect(vi.getTimerCount()).toBe(1);
    });

    it('卷首单弦起拍，用回放速度补偿延迟线的半采样，并复用相邻音高的录音', () => {
        const ctx = pcmContext({ sampleRate: 44100 });
        const audio = wechat(ctx);
        audio.setTheme('title');
        audio.unlock();
        expect(ctx.sources).toHaveLength(1);
        const first = ctx.sources[0];
        expect(first.buffer.length).toBeLessThan(35000);
        const rate = first.buffer.sampleRate;
        const actualPitch = rate / (Math.round(rate / 220 - 0.5) + 0.5);
        expect(actualPitch * first.playbackRate.value).toBeCloseTo(293.66, 3);
        audio._playGuqin(196);
        expect(ctx.sources[1].buffer).toBe(first.buffer);
        expect(actualPitch * ctx.sources[1].playbackRate.value).toBeCloseTo(196, 3);
        expect(ctx.createBuffer).toHaveBeenCalledOnce();
    });

    it('全曲与换章最多用三根弦、钟鼓和木鱼，波形收尾归零，复播不再分配音色', () => {
        const ctx = oscillatorContext({ sampleRate: 48000, createConvolver: undefined });
        const audio = wechat(ctx);
        audio.unlock();
        for (const [name, level] of [['title', 1], ['explore', 2], ['boss', 4], ['explore', 10]]) {
            audio.setTheme(name, level);
            vi.advanceTimersByTime(THEMES[name].stepMs * 192);
        }
        expect(ctx.createBuffer).toHaveBeenCalledTimes(6);
        let length = 0;
        for (const { buffer } of audio._instruments.values()) {
            const data = buffer.getChannelData(0);
            length += data.length;
            expect(data[0]).toBeCloseTo(0);
            expect(data.at(-1)).toBeCloseTo(0);
            expect(data.every(value => Number.isFinite(value) && Math.abs(value) < 2)).toBe(true);
            expect(data.some(value => Math.abs(value) > 0.1)).toBe(true);
        }
        expect(length * 4).toBeLessThan(768 * 1024);
        expect(audio._sources.size).toBeLessThanOrEqual(48);
    });

    it('不支持变速时只尝试一次建模，低端恢复普通 PCM，并能静音', () => {
        const ctx = pcmContext();
        const noSpeed = { start: vi.fn(), stop: vi.fn() };
        ctx.createBufferSource.mockReturnValueOnce(noSpeed);
        const audio = wechat(ctx);
        audio.setTheme('title');
        audio.unlock();
        vi.advanceTimersByTime(THEMES.title.stepMs * 6);
        expect(noSpeed.start).not.toHaveBeenCalled();
        expect(audio.unavailable).toBe(false);
        expect(audio._instruments).toBeNull();
        expect(audio._sampleCount).toBeGreaterThan(0);
        expect(ctx.sources.every(source => source.start.mock.calls.length === 1)).toBe(true);
        audio.toggleMute();
        expect(audio._sources.size).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('支持数值型 playbackRate，远钟比短促的操作提示衰减更慢', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        const bell = { playbackRate: 1, connect: vi.fn(), start: vi.fn() };
        ctx.createBufferSource.mockReturnValueOnce(bell);
        audio.unlock();
        audio._playBell(293.66);
        expect(bell.playbackRate).toBeCloseTo(293.66 / 440, 4);
        expect(bell.buffer.length / bell.buffer.sampleRate).toBeGreaterThan(3);
        audio.play('click');
        expect(ctx.sources[0].buffer.length / ctx.sampleRate).toBeLessThan(0.10);
    });
});

describe('《墨痕》十二地与守灯变奏', () => {
    it('主卷、未知地区和卷首保留原曲，普通残局使用当地探索曲', () => {
        for (const theme of ['title', 'explore', 'boss']) {
            for (const region of [null, -1, 12, '0', 0.5]) {
                expect(scoreFor(theme, region, 'spare')).toBe(scoreFor(theme));
            }
        }
        expect(scoreFor('title', 1, 'escort')).toBe(scoreFor('title'));
        for (const kind of ['clear', 'hunt', 'light', 'return']) {
            expect(scoreFor('explore', 0, kind)).toBe(scoreFor('explore', 0));
        }
    });

    it.each(['explore', 'boss', 'spare', 'escort'])('%s 十二地保留主句、起音留白和完整循环', kind => {
        const theme = kind === 'boss' ? 'boss' : 'explore';
        const guard = kind === 'spare' || kind === 'escort';
        const rhythms = new Set();
        for (let region = 0; region < 12; region++) {
            const phrases = scoreFor(theme, region, kind);
            expect(phrases).toHaveLength(guard ? 12 : 10);
            expect(phrases).toContain(scoreFor(theme)[0]);
            const local = phrases[guard ? 1 : 0];
            rhythms.add(local.qin.replace(/[a-z]/gi, '*'));
            const count = phrases.length * 32;
            const play = step => scoreStep(theme, step, region % 4, phrases);
            const notes = Array.from({ length: count }, (_, i) => play(i));
            expect(notes.every(({ qin, bass, xiao, bell, pulse }) => [qin, bass, xiao, bell].every(
                hz => Number.isFinite(hz) && hz >= 0
            ) && '.Xo+'.includes(pulse))).toBe(true);
            const attacks = notes.map(({ qin, bass, xiao, bell, pulse }) =>
                [qin, bass, xiao, bell, pulse !== '.'].filter(Boolean).length);
            expect(Math.max(...attacks)).toBeLessThanOrEqual(3);
            expect(attacks.filter(n => n === 0).length).toBeGreaterThan(count / 4);
            expect(Array.from({ length: 32 }, (_, i) => play(i + count))).toEqual(notes.slice(0, 32));
        }
        expect(rhythms.size).toBe(12);
    });

    it('同地区换层与普通残局延续节拍，跨区、切首领、结算只停止伴奏', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.setTheme('explore', 1, 0);
        audio.unlock();
        vi.advanceTimersByTime(THEMES.explore.stepMs * 4);
        const music = ctx.sources.slice();
        audio.setTheme('explore', 4, 0, 'hunt');
        expect(audio._step).toBe(5);
        expect(music.every(source => !source.stop.mock.calls.length)).toBe(true);
        audio.play('click');
        const click = ctx.sources.at(-1);
        audio.setTheme('explore', 1, 2);
        expect(audio._step).toBe(1);
        expect(music.every(source => source.stop.mock.calls.length === 1)).toBe(true);
        const bell = ctx.sources.at(-1);
        audio.setTheme('boss', 4, 2);
        expect(bell.stop).toHaveBeenCalledOnce();
        expect(vi.getTimerCount()).toBe(1);
        audio.setTheme('victory');
        expect(vi.getTimerCount()).toBe(0);
        expect(click.stop).not.toHaveBeenCalled();
        expect([...audio._sources]).toEqual([click]);
    });

    it('留命和护送逐题交替时在下一句换谱，换地重起，静音和双重中断期间不偷播', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        const beat = THEMES.explore.stepMs;
        audio.setTheme('explore', 1, 3, 'spare');
        audio.unlock();
        vi.advanceTimersByTime(beat * 10);
        audio.setTheme('explore', 1, 3, 'escort');
        vi.advanceTimersByTime(beat * 21);
        expect(audio._step).toBe(32);
        expect(audio._playingPhrases).toBe(scoreFor('explore', 3, 'spare'));
        vi.advanceTimersByTime(beat);
        expect(audio._playingPhrases).toBe(scoreFor('explore', 3, 'escort'));
        expect(audio._step).toBe(33);
        const finished = ctx.sources.at(-1);
        finished.onended();
        audio.setHidden(true);
        audio.setInterrupted(true);
        audio.toggleMute();
        audio.setTheme('explore', 1, 4, 'spare');
        audio.setHidden(false);
        audio.setInterrupted(false);
        vi.advanceTimersByTime(beat * 32);
        expect(finished.stop).not.toHaveBeenCalled();
        expect(audio._sources.size).toBe(0);
        expect(audio._musicSources.size).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
        audio.toggleMute();
        expect(vi.getTimerCount()).toBe(1);
        expect(audio._step).toBe(1);
        expect(audio._playingPhrases).toBe(scoreFor('explore', 4, 'spare'));
        expect(wx.createWebAudioContext).toHaveBeenCalledOnce();
    });

    it('精简微信音频连续切换十二地共用六件音色，未回收音源与 PCM 缓存仍有上限', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.unlock();
        for (let region = 0; region < 12; region++) {
            audio.setTheme('explore', 1, region, 'escort');
            vi.advanceTimersByTime(THEMES.explore.stepMs * 95);
            expect(audio._sources.size).toBeLessThanOrEqual(48);
            expect(audio._musicSources.size).toBe(audio._sources.size);
            expect(audio._sampleCount).toBeLessThanOrEqual(256 * 1024);
        }
        expect(audio._instruments.size).toBe(6);
        expect(audio.unavailable).toBe(false);
        expect(vi.getTimerCount()).toBe(1);
    });
});

describe('秘典乐曲与音效通道', () => {
    it('首触前可关掉全部声音，不建音频图、不改总静音和存储；随后开启乐曲使用当前曲目', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.setChannels({ music: false, effects: false });
        audio.setTheme('title');
        audio.unlock();
        audio.play('click');
        audio.setTheme('boss', 4);
        expect(wx.createWebAudioContext).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
        expect(audio.muted).toBe(false);
        audio.setHidden(true);
        audio.setChannels({ music: true, effects: false });
        expect(wx.createWebAudioContext).not.toHaveBeenCalled();
        audio.setHidden(false);
        expect(wx.createWebAudioContext).toHaveBeenCalledOnce();
        expect(audio.currentTheme).toBe('boss');
        expect(audio._step).toBe(1);
        expect(audio.sfxGain.gain.value).toBe(0);
        expect(audio.bgmGain.gain.value).toBeGreaterThan(0);
        expect(vi.getTimerCount()).toBe(1);
        expect(wx.setStorageSync).not.toHaveBeenCalled();
    });

    it('停乐曲只切断伴奏，跨区和回前台不偷播，重开一次接入新曲', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.setTheme('title');
        audio.play('click');
        const click = ctx.sources.at(-1);
        const music = [...audio._musicSources];
        expect(music.length).toBeGreaterThan(0);
        audio.setChannels({ music: false, effects: true });
        expect(audio.bgmGain.gain.value).toBe(0);
        expect(music.every(source => source.stop.mock.calls.length === 1)).toBe(true);
        expect(click.stop).not.toHaveBeenCalled();
        expect([...audio._sources]).toEqual([click]);
        audio.setHidden(true);
        audio.setTheme('explore', 1, 3, 'escort');
        audio.setHidden(false);
        audio.play('click');
        vi.advanceTimersByTime(2000);
        expect(ctx.sources).toHaveLength(music.length + 2);
        expect(audio._step).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
        audio.setChannels({ music: true });
        audio.setChannels({ music: true, effects: true });
        expect(audio._playingPhrases).toBe(scoreFor('explore', 3, 'escort'));
        expect(audio._step).toBe(1);
        expect(vi.getTimerCount()).toBe(1);
    });

    it('关闭音效立即撤下排队掷骰，不打断正在播放的乐句', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.setTheme('explore');
        audio.unlock();
        const music = [...audio._musicSources];
        audio.play('dice_roll');
        const taps = ctx.sources.slice(music.length);
        expect(taps).toHaveLength(7);
        audio.setChannels({ effects: false });
        audio.play('click');
        expect([...audio._sources]).toEqual(music);
        expect(audio.sfxGain.gain.value).toBe(0);
        expect(taps.every(source => source.stop.mock.calls.length === 1)).toBe(true);
        expect(music.every(source => !source.stop.mock.calls.length)).toBe(true);
        vi.advanceTimersByTime(THEMES.explore.stepMs * 2);
        expect(audio._step).toBe(3);
        audio.setChannels({ effects: true });
        expect(audio._sources.size).toBe(audio._musicSources.size);
        audio.play('click');
        expect(audio._sources.size).toBe(audio._musicSources.size + 1);
    });

    it('音效关闭时取消总静音只放乐曲，两种暂停仍须全部解除，不提前读录音', () => {
        const ctx = pcmContext({ decodeAudioData: vi.fn() });
        const audio = wechat(ctx, true);
        const readFile = vi.fn(({ fail }) => fail());
        wx.getFileSystemManager = () => ({ readFile });
        audio.setChannels({ music: true, effects: false });
        audio.setTheme('title');
        audio.toggleMute();
        expect(vi.getTimerCount()).toBe(1);
        expect(audio._sources.size).toBe(audio._musicSources.size);
        audio.setInterrupted(true);
        audio.setHidden(true);
        audio.setChannels({ music: false });
        audio.setHidden(false);
        audio.setChannels({ music: true });
        audio.play('click');
        expect(vi.getTimerCount()).toBe(0);
        expect(audio._sources.size).toBe(0);
        audio.setInterrupted(false);
        expect(vi.getTimerCount()).toBe(1);
        expect(readFile).not.toHaveBeenCalled();
        audio.setChannels({ effects: true });
        expect(readFile).toHaveBeenCalledTimes(3);
    });

    it('异步恢复中关闭再打开音效，不补播旧触控，关闭的乐曲始终不建音源', async () => {
        let finish;
        const ctx = pcmContext({
            state: 'suspended',
            resume: vi.fn(() => new Promise(resolve => { finish = resolve; }))
        });
        const audio = wechat(ctx);
        audio.setChannels({ music: false });
        audio.setTheme('title');
        audio.play('dice_roll');
        expect(audio._pendingEffect.name).toBe('dice_roll');
        audio.setChannels({ effects: false });
        expect(audio._pendingEffect).toBeNull();
        audio.setChannels({ effects: true });
        ctx.state = 'running';
        finish();
        await vi.advanceTimersByTimeAsync(0);
        expect(ctx.sources).toHaveLength(0);
        expect(audio._instruments.size).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
        audio.play('click');
        expect(ctx.sources).toHaveLength(1);
        expect(ctx.resume).toHaveBeenCalledOnce();
    });

    it('内存告警只释放缓存，正在发声的缓冲和节拍保留，后续按需重建', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.releaseCache();
        audio.setTheme('title');
        audio.play('click');
        const click = ctx.sources.at(-1);
        const buffer = click.buffer;
        const music = [...audio._musicSources];
        expect(audio._instruments.size).toBeGreaterThan(0);
        expect(audio._sampleCount).toBeGreaterThan(0);
        audio._recordings.set('dice_roll', buffer);
        audio.play('dice_roll');
        const recording = ctx.sources.at(-1);
        audio.releaseCache();
        expect(audio._samples.size).toBe(0);
        expect(audio._sampleCount).toBe(0);
        expect(audio._instruments.size).toBe(0);
        expect(audio._recordings).toBeNull();
        expect([...audio._sources]).toEqual([...music, click, recording]);
        expect(ctx.sources.every(source => !source.stop.mock.calls.length)).toBe(true);
        expect(recording.buffer).toBe(buffer);
        expect(vi.getTimerCount()).toBe(1);
        audio.play('click');
        expect(ctx.sources.at(-1).buffer).not.toBe(buffer);
        vi.advanceTimersByTime(THEMES.title.stepMs * 8);
        expect(audio._step).toBe(9);
        expect(audio._instruments.size).toBeGreaterThan(0);
        expect(wx.createWebAudioContext).toHaveBeenCalledOnce();
    });

    it('内存告警前发出的录音解码晚到，不能顶掉重新加载的样本', async () => {
        const pending = [];
        const ctx = pcmContext({ decodeAudioData: (_, success) => pending.push(success) });
        const audio = wechat(ctx);
        wx.getFileSystemManager = () => ({ readFile: ({ success }) => success({ data: new ArrayBuffer(2) }) });
        audio.unlock();
        await vi.advanceTimersByTimeAsync(0);
        const old = pending.splice(0);
        audio.releaseCache();
        audio.unlock();
        await vi.advanceTimersByTimeAsync(0);
        const fresh = { duration: 0.4 };
        pending.forEach(done => done(fresh));
        old.forEach(done => done({ duration: 1 }));
        await vi.advanceTimersByTimeAsync(0);
        audio.play('dice_roll');
        expect(ctx.sources).toHaveLength(1);
        expect(ctx.sources[0].buffer).toBe(fresh);
    });
});

describe('微信音频', () => {
    it('PCM 长短音逐点保留音高、音量和衰减，仅在每个音符起始计算正弦', () => {
        const ctx = pcmContext({ sampleRate: 44100 });
        const audio = wechat(ctx);
        const sine = vi.spyOn(Math, 'sin');
        audio.unlock();
        const notes = [[293.66, 0.9, 0.22], [73.415, 2.2, 0.20], [587.32, 2, 0.06]];
        for (const note of notes) audio._playPCM(...note);
        expect(sine).toHaveBeenCalledTimes(3);
        sine.mockRestore();

        expect(ctx.sources).toHaveLength(notes.length);
        for (const [index, [freq, duration, volume]] of notes.entries()) {
            const { buffer } = ctx.sources[index];
            const data = buffer.getChannelData(0);
            expect(buffer.sampleRate).toBe(ctx.sampleRate);
            expect(data.length).toBe(Math.ceil(duration * ctx.sampleRate));
            let maxError = 0;
            const omega = 2 * Math.PI * freq / ctx.sampleRate;
            for (let i = 0; i < data.length; i++) {
                const envelope = Math.min(1, i / (ctx.sampleRate * 0.006)) * (1 - i / data.length) ** 3;
                const reference = Math.sin(i * omega) * envelope * volume;
                maxError = Math.max(maxError, Math.abs(data[i] - reference));
            }
            expect(maxError).toBeLessThan(1e-7);
        }
    });

    it('卷首混响在首触生成左右声道，保留衰减包络，中断恢复后复用', () => {
        const ctx = oscillatorContext({ sampleRate: 44100 });
        const audio = wechat(ctx);
        // 左右声道分别取 +0.5、-0.5，检查插值精度和最后一个不足整块的区间。
        const random = vi.spyOn(Math, 'random').mockReturnValue(0xc0004000 / 0x100000000);
        audio.setTheme('title');
        audio.unlock();
        const impulse = audio.reverbNode.buffer;
        expect(impulse.length).toBe(1.5 * ctx.sampleRate);
        expect(random).toHaveBeenCalledTimes(impulse.length);
        random.mockRestore();
        const left = impulse.getChannelData(0);
        const right = impulse.getChannelData(1);
        let maxError = 0;
        for (let i = 0; i < impulse.length; i++) {
            const reference = 0.25 * (1 - i / impulse.length) ** 2.8;
            maxError = Math.max(maxError, Math.abs(left[i] - reference), Math.abs(right[i] + reference));
        }
        expect(maxError).toBeLessThan(1e-6);
        audio.setInterrupted(true);
        expect(vi.getTimerCount()).toBe(0);
        audio.setInterrupted(false);
        expect(vi.getTimerCount()).toBe(1);
        expect(ctx.createBuffer).toHaveBeenCalledTimes(2); // 混响与首根琴弦
        expect(audio.reverbNode.buffer).toBe(impulse);
    });

    it('静音启动不建图、不开定时器，取消静音后再播放当前主题', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx, true);
        audio.setTheme('title');
        audio.unlock();
        expect(wx.createWebAudioContext).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);

        expect(audio.toggleMute()).toBe(false);
        expect(wx.setStorageSync).toHaveBeenCalledWith('rsep:v1:rsep_audio_muted', '0');
        expect(ctx.sources.length).toBeGreaterThan(1);
        expect(vi.getTimerCount()).toBe(1);
        audio.toggleMute();
        audio.setTheme('boss');
        expect(vi.getTimerCount()).toBe(0);
    });

    it('外部音频中断与切后台重叠时，最后一个暂停原因解除才恢复', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.setTheme('explore');
        audio.unlock();
        audio.setInterrupted(true);
        audio.setHidden(true);
        audio.setInterrupted(false);
        audio.play('step');
        expect(ctx.resume).not.toHaveBeenCalled();
        expect(ctx.suspend).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);

        audio.setHidden(false);
        audio.setHidden(false);
        audio.unlock();
        expect(ctx.resume).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(1);
    });

    it('暂停时停止掷骰排队音效，缺少 suspend 也会静音', () => {
        const ctx = pcmContext({ suspend: undefined });
        const audio = wechat(ctx);
        audio.play('dice_roll');
        expect(ctx.sources).toHaveLength(7);
        audio.setHidden(true);
        expect(audio.masterGain.gain.value).toBe(0);
        expect(ctx.sources.every(source => source.stop.mock.calls.length === 1)).toBe(true);
        audio.setHidden(false);
        expect(audio.masterGain.gain.value).toBeGreaterThan(0);
        expect(ctx.sources).toHaveLength(7);
    });

    it('首次恢复被拒绝后不排队播放过期音效，下一次解锁可重试', async () => {
        const ctx = pcmContext({ state: 'suspended' });
        ctx.resume.mockRejectedValueOnce(new Error('not ready'));
        const audio = wechat(ctx);
        audio.setTheme('title');
        audio.play('click');
        await vi.advanceTimersByTimeAsync(0);
        expect(ctx.sources).toHaveLength(0);
        expect(vi.getTimerCount()).toBe(0);
        audio.unlock();
        expect(ctx.resume).toHaveBeenCalledTimes(2);
        expect(ctx.sources.length).toBeGreaterThan(0);
        expect(vi.getTimerCount()).toBe(1);
    });

    it('异步解锁复用一次请求，切后台时不补播旧音效', async () => {
        let resolveResume;
        const ctx = pcmContext({
            state: 'suspended',
            resume: vi.fn(() => new Promise(resolve => { resolveResume = resolve; }))
        });
        const audio = wechat(ctx);
        audio.setTheme('explore');
        audio.unlock();
        audio.play('scroll_open');
        expect(ctx.resume).toHaveBeenCalledTimes(1);
        audio.setHidden(true);
        ctx.state = 'running';
        resolveResume();
        await vi.advanceTimersByTimeAsync(0);
        expect(ctx.sources).toHaveLength(0);
        expect(audio.masterGain.gain.value).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('精简上下文缺少 currentTime，仍使用有效的音源启动时间并复用点击音样本', () => {
        const ctx = pcmContext({ currentTime: undefined });
        const audio = wechat(ctx);
        audio.play('click');
        audio.play('click');
        expect(ctx.sources).toHaveLength(2);
        expect(ctx.sources[0].start).toHaveBeenCalledWith(0);
        expect(ctx.createBuffer).toHaveBeenCalledTimes(1);
        audio.play('scroll_open');
        expect(ctx.sources.length).toBeGreaterThan(2);
    });

    it('振荡器接口存在但参数编排不可用时切到 PCM', () => {
        const ctx = pcmContext({
            createOscillator: () => ({ frequency: {} }),
            createBiquadFilter: () => ({ frequency: {} })
        });
        const audio = wechat(ctx);
        audio.play('click');
        expect(audio.unavailable).toBe(false);
        expect(ctx.sources).toHaveLength(1);
        expect(ctx.close).not.toHaveBeenCalled();
    });

    it('缺少必要的音频能力时只关闭一次，静音设置仍可保存', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const ctx = pcmContext({ createBuffer: undefined });
        const audio = wechat(ctx);
        audio.setTheme('title');
        audio.unlock();
        audio.play('click');
        expect(ctx.close).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);
        expect(audio.toggleMute()).toBe(true);
        expect(wx.setStorageSync).toHaveBeenCalledWith('rsep:v1:rsep_audio_muted', '1');
    });

    it('音量自动化接口抛错时直接写增益值，不影响切换静音', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.unlock();
        audio.masterGain.gain.cancelScheduledValues = vi.fn();
        audio.masterGain.gain.setTargetAtTime = () => { throw new Error('not supported'); };
        expect(audio.toggleMute()).toBe(true);
        expect(audio.masterGain.gain.value).toBe(0);
        expect(audio.toggleMute()).toBe(false);
        expect(audio.masterGain.gain.value).toBeGreaterThan(0);
    });

    it('恢复请求长时间无响应时，下次触控可重试，旧回调不再补播', async () => {
        let resolveOld;
        const ctx = pcmContext({ state: 'suspended' });
        ctx.resume.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
        const audio = wechat(ctx);
        audio.play('click');
        vi.advanceTimersByTime(2000);
        audio.play('click');
        expect(ctx.resume).toHaveBeenCalledTimes(2);
        expect(ctx.sources).toHaveLength(1);
        resolveOld();
        await vi.advanceTimersByTimeAsync(0);
        expect(ctx.sources).toHaveLength(1);
    });

    it('异步解锁后只播放最新一次触控反馈', async () => {
        const ctx = pcmContext({ state: 'suspended' });
        ctx.resume.mockImplementationOnce(async function () { this.state = 'running'; });
        const audio = wechat(ctx);
        audio.play('dice_roll');
        audio.play('click');
        expect(ctx.sources).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(0);
        expect(ctx.resume).toHaveBeenCalledTimes(1);
        expect(ctx.sources).toHaveLength(1);
    });

    it('播放期间上下文状态变为不可读，不阻塞游戏操作', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.setTheme('explore');
        audio.unlock();
        Object.defineProperty(ctx, 'state', { get() { throw new Error('context lost'); } });
        expect(() => audio.play('step')).not.toThrow();
        expect(() => vi.advanceTimersByTime(300)).not.toThrow();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('长时间播放限制 PCM 样本与无结束回调的音源数量', () => {
        const ctx = pcmContext();
        const audio = wechat(ctx);
        audio.setTheme('boss');
        audio.unlock();
        vi.advanceTimersByTime(18000);
        expect(ctx.sources.length).toBeGreaterThan(48);
        expect(audio._sources.size).toBeLessThanOrEqual(48);
        expect(audio._sampleCount).toBeGreaterThan(0);
        expect(audio._sampleCount).toBeLessThanOrEqual(256 * 1024);
        audio.setHidden(true);
        expect(audio._sources.size).toBe(0);
    });
});

it('浏览器保留三个主题的振荡器和滤波器，选配混响不可用也能播放', () => {
    const ctx = oscillatorContext({
        createConvolver: () => { throw new Error('unsupported'); }
    });
    vi.stubGlobal('wx', undefined);
    vi.stubGlobal('localStorage', { getItem: () => '0' });
    vi.stubGlobal('AudioContext', function () { return ctx; });

    const audio = new AudioManager();
    audio.setTheme('title');
    expect(ctx.createOscillator).not.toHaveBeenCalled();
    audio.unlock();
    for (const [theme, delay] of [['title', 360], ['explore', 275], ['boss', 215]]) {
        audio.setTheme(theme);
        const before = ctx.createOscillator.mock.calls.length + ctx.sources.length;
        vi.advanceTimersByTime(delay * 192);
        expect(vi.getTimerCount()).toBe(1);
        expect(audio._step).toBe(193);
        const voices = ctx.createOscillator.mock.calls.length + ctx.sources.length - before;
        expect(voices).toBeGreaterThan(100);
        expect(voices).toBeLessThanOrEqual(200);
    }
    audio.play('scroll_open');
    expect(ctx.createOscillator).toHaveBeenCalled();
    expect(ctx.createBiquadFilter).toHaveBeenCalled();
    expect(audio.usePCM).toBe(false);
    expect(audio.unavailable).toBe(false);
    audio.setTheme('victory');
    expect(vi.getTimerCount()).toBe(0);
});

describe('主卷战斗配乐与连续听感', () => {
    it('同一章节经过古祠、重试与短暂开卷时，在下一小节继续', () => {
        const audio = wechat(pcmContext());
        audio.setTheme('explore', 1);
        audio.unlock();
        const before = audio._phrases;
        vi.advanceTimersByTime(THEMES.explore.stepMs * 72);
        audio.setTheme('reading');
        vi.advanceTimersByTime(1300);
        audio.setTheme('explore', 2);
        expect(audio._step).toBe(81);
        expect(audio._playingPhrases).toBe(before);
        audio.setTheme('reading');
        audio.setTheme('explore', 2);
        expect(audio._step).toBe(81);
        vi.advanceTimersByTime(THEMES.explore.stepMs * 8);
        audio.setTheme('gameover');
        audio.setTheme('explore', 2);
        expect(audio._step).toBe(97);
        audio.setTheme('reading');
        audio.setTheme('boss', 4);
        expect(audio._step).toBe(1);
        audio.setTheme('reading');
        audio.setTheme('explore', 5);
        expect(audio._step).toBe(1);
        expect(audio._playingPhrases).not.toBe(before);
        expect(vi.getTimerCount()).toBe(1);
    });

    it('同地异闻经过手记仍接奏，跨地有各自的进度', () => {
        const audio = wechat(pcmContext());
        audio.setTheme('explore', 3, 7);
        audio.unlock();
        vi.advanceTimersByTime(THEMES.explore.stepMs * 10);
        audio.setTheme('reading');
        audio.setTheme('explore', 4, 8);
        expect(audio._step).toBe(1);
        audio.setTheme('reading');
        audio.setTheme('explore', 4, 7);
        expect(audio._step).toBe(17);
    });

    it('四章探索、三场首领各有独立问句和答句，音符可用，起音不超过三个', () => {
        const themes = new Set();
        for (const [name, index] of [['explore', 0], ['explore', 1], ['explore', 2], ['explore', 3],
            ['boss', 1], ['boss', 2], ['boss', 3]]) {
            const phrases = scoreFor(name, null, null, index);
            expect(phrases.length).toBeGreaterThanOrEqual(10);
            themes.add(phrases[0].qin);
            expect(new Set(phrases.map(p => p.qin)).size).toBe(phrases.length);
            for (const line of phrases) {
                expect(line.qin).toMatch(/^[dfgacDFGACHe.]{8}( [dfgacDFGACHe.]{8}){3}$/);
                expect(line.pulse).toMatch(/^[Xo+!.]{8}( [Xo+!.]{8}){3}$/);
            }
            for (let i = 0; i < phrases.length * 32; i++) {
                const { qin, xiao, bass, bell, pulse } = scoreStep(name, i, index, phrases);
                expect([qin, xiao, bass, bell].every(Number.isFinite)).toBe(true);
                expect([qin, xiao, bass, bell, pulse !== '.'].filter(Boolean).length).toBeLessThanOrEqual(3);
            }
        }
        expect(themes.size).toBe(7);
    });

    it('停留在卷首时于空拍预载筝笛，进战斗只需增读鼓点', async () => {
        const files = [];
        const audio = wechat(pcmContext({ decodeAudioData: async () => ({ length: 12 }) }));
        wx.getFileSystemManager = () => ({ readFile({ filePath, success }) {
            files.push(filePath);
            success({ data: new ArrayBuffer(1) });
        } });
        audio.setChannels({ effects: false });
        audio.setTheme('title');
        audio.unlock();
        expect(files).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(THEMES.title.stepMs * 2);
        expect(files).toHaveLength(3);
        audio.setTheme('explore');
        expect(files).toHaveLength(4);
        expect(files.at(-1)).toBe('assets/audio/skin.mp3');
    });

    it('首次战斗才解码鼓锣，乐器与读卷共用，切换战斗不重复读，低内存能释放', async () => {
        const files = [];
        const ctx = pcmContext({ decodeAudioData: async data => ({ data, duration: 2.5 }) });
        const audio = wechat(ctx);
        wx.getFileSystemManager = () => ({ readFile({ filePath, success }) {
            files.push(filePath);
            const data = new ArrayBuffer(1);
            data.path = filePath;
            success({ data });
        } });
        audio.setChannels({ effects: false });
        audio.setTheme('reading');
        audio.unlock();
        await vi.advanceTimersByTimeAsync(0);
        expect(files).toHaveLength(3);
        audio.setTheme('boss', 12);
        await vi.advanceTimersByTimeAsync(THEMES.boss.stepMs * 31);
        const names = ctx.sources.map(s => s.buffer.data?.path);
        for (const key of ['skin', 'gong', 'zheng-high', 'bamboo']) {
            expect(names).toContain(`assets/audio/${key}.mp3`);
        }
        audio.setTheme('explore', 1);
        vi.advanceTimersByTime(THEMES.explore.stepMs * 16);
        expect(files).toHaveLength(5);
        audio.releaseCache();
        expect(audio._scoreNotes).toBeNull();
        vi.advanceTimersByTime(THEMES.explore.stepMs * 64);
        expect(files).toHaveLength(5);
        expect(audio._step).toBe(81);
    });
});

describe('读卷配乐《引线》', () => {
    it('八个乐句均有留白、没有鼓点，合卷前循环不移调', () => {
        const phrases = scoreFor('reading');
        expect(phrases).toHaveLength(8);
        expect(new Set(phrases.map(({ qin }) => qin)).size).toBe(8);
        for (const phrase of phrases) expect(phrase.qin).toMatch(/^[dfgacDFGACHe.]{8}( [dfgacDFGACHe.]{8}){3}$/);
        for (let beat = 0; beat < 256; beat++) {
            const note = scoreStep('reading', beat);
            expect(note.pulse).toBe('.');
            expect([note.qin, note.xiao, note.bell, note.bass].every(Number.isFinite)).toBe(true);
            expect(scoreStep('reading', beat + 256, 2)).toEqual(note);
        }
        expect(scoreStep('reading', 0)).toEqual({ qin: 0, bass: 0, bell: 0, xiao: 0, pulse: '.' });
    });

    it('十二次短读接续八句，间隔的战斗曲不会串入读卷小节', () => {
        const audio = wechat(pcmContext());
        audio.setChannels({ effects: false });
        audio.unlock();
        const starts = [];
        for (let i = 0; i < 12; i++) {
            audio.setTheme('reading');
            starts.push(audio._step - 1);
            expect(audio._playingPhrases).toBe(scoreFor('reading'));
            vi.advanceTimersByTime(THEMES.reading.stepMs * 18);
            audio.setTheme('explore', i + 1, 2);
            expect(audio._step).toBe(1);
            expect(audio._playingPhrases).toBe(scoreFor('explore', 2));
            expect(vi.getTimerCount()).toBe(1);
        }
        expect(starts).toEqual([0, 24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 8]);
    });

    it('首次阅读才取三枚单音，保留音乐、关闭音效时仍能按实测音高变速，连翻不重启', async () => {
        const files = new Map();
        const ctx = pcmContext({ decodeAudioData: vi.fn(async data => ({ data, duration: 2.5 })) });
        const audio = wechat(ctx);
        wx.getFileSystemManager = () => ({
            readFile({ filePath, success }) {
                const data = new ArrayBuffer(4);
                files.set(filePath, data);
                success({ data });
            }
        });
        audio.setChannels({ effects: false, music: false });
        audio.setTheme('reading');
        audio.unlock();
        expect(files.size).toBe(0);
        audio.setChannels({ music: true });
        await vi.advanceTimersByTimeAsync(0);
        expect([...files.keys()].sort()).toEqual([
            'assets/audio/bamboo.mp3', 'assets/audio/zheng-high.mp3', 'assets/audio/zheng-low.mp3'
        ]);
        const { stepMs } = THEMES.reading;
        vi.advanceTimersByTime(stepMs * 7);
        const source = id => ctx.sources.find(s => s.buffer.data === files.get(`assets/audio/${id}.mp3`));
        expect(source('zheng-low').playbackRate.value).toBeCloseTo(146.83 / 130.3, 3);
        expect(source('zheng-high').playbackRate.value).toBeCloseTo(220 / 218.9, 3);
        expect(source('bamboo').playbackRate.value).toBeCloseTo(392 / 197, 3);
        expect(source('bamboo').start).toHaveBeenCalledOnce();
        audio.setTheme('reading', 4);
        expect(audio._step).toBe(8);
        audio.setHidden(true);
        vi.advanceTimersByTime(3000);
        expect(audio._step).toBe(8);
        audio.setHidden(false);
        vi.advanceTimersByTime(stepMs * 5);
        expect(ctx.decodeAudioData).toHaveBeenCalledTimes(3);
        audio.setTheme('boss');
        expect(source('bamboo').stop).toHaveBeenCalled();
        expect(ctx.sources.at(-1).buffer.data).toBeUndefined();
        audio.releaseCache();
        expect(audio._scoreNotes).toBeNull();
    });

    it('竹管加载失败继续合成，不因缺一个音色放弃弦乐，低内存时不反复下载', async () => {
        const ctx = pcmContext({ decodeAudioData: async data => ({ data, duration: 2 }) });
        const audio = wechat(ctx);
        const readFile = vi.fn(({ filePath, fail, success }) => {
            if (filePath.endsWith('bamboo.mp3')) fail();
            else success({ data: new ArrayBuffer(8) });
        });
        wx.getFileSystemManager = () => ({ readFile });
        audio.setChannels({ effects: false });
        audio.setTheme('reading');
        audio.unlock();
        await vi.advanceTimersByTimeAsync(0);
        vi.advanceTimersByTime(THEMES.reading.stepMs * 7);
        expect(ctx.sources[0].buffer.data).toBeInstanceOf(ArrayBuffer);
        expect(ctx.sources.at(-1).buffer.data).toBeUndefined();
        expect(audio.unavailable).toBe(false);
        audio.releaseCache();
        vi.advanceTimersByTime(THEMES.reading.stepMs * 32);
        expect(readFile).toHaveBeenCalledTimes(3);
        expect(audio.unavailable).toBe(false);
    });
});
