import { isWeChatGame, readValue, writeValue } from './Platform.js';
import { LAMP_PHRASE, PENTATONIC_HZ, PHRASE_STEPS, THEMES, continuesScore, noteEnvelope, readingAccent, scoreFor, scoreStep } from './Score.js';
import { boatCue, instrumentSample, loadLampSample, loadScoreNotes, scoreNote, startLoadingSoundSamples } from './SoundSamples.js';

const MUTE_KEY = 'rsep_audio_muted';
const MASTER_VOLUME = 0.85;
const PCM_SAMPLE_LIMIT = 256 * 1024; // 单声道 Float32 样本最多约 1 MiB
const VOICE_LIMIT = 48;
const RESUME_RETRY_MS = 1500;
const MAX_EFFECT_AGE_MS = 250;
const LAMP_WAIT_MS = 80;
const LAMP_REST_MS = 1250;

/**
 * AudioManager.js
 * Web Audio API 东方志怪国风音乐与音效引擎
 * 包含：古琴泛音/按音、洞箫气韵、堂鼓/木鱼/编钟律动 BGM（卷首、读卷、探索、首领）
 * 以及战棋动作的短录音与程序化音效（SFX）
 */

export class AudioManager {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.bgmGain = null;
        this.sfxGain = null;
        this.reverbNode = null;

        this.muted = readValue(MUTE_KEY) === '1';
        this.musicEnabled = true;
        this.effectsEnabled = true;
        this.hidden = false;
        this.interrupted = false;
        this._resuming = null;
        this._pendingEffect = null;
        this._sources = new Set();
        this._musicSources = new Set();
        this._playingStep = false;
        this._recordings = null;
        this._scoreNotes = null;
        this._lampWait = null;
        this._lampUntil = 0;
        this._instruments = new Map();
        this._samples = new Map();
        this._sampleCount = 0;
        this.unavailable = false;
        this._closedOnce = false;
        this.unlocked = false;
        this.currentTheme = 'none';
        this.actIndex = 0;

        this._bgmTimer = null;
        this._step = 0;
        this._resumeBars = new Map();
        this._entryStep = 0;
    }

    init() {
        if (this.ctx && !this._discardClosed()) return true;
        if (this.unavailable) return false;
        try {
            if (isWeChatGame()) {
                if (typeof wx.createWebAudioContext !== 'function') {
                    this.unavailable = true;
                    return false;
                }
                this.ctx = wx.createWebAudioContext();
            } else if (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                this.ctx = new AudioCtx();
            } else {
                this.unavailable = true;
                return false;
            }
            if (this._discardClosed()) return false;
            // 支持精简版 Web Audio 的设备使用 PCM 合成，避免依赖振荡器和滤波器。
            this.usePCM = typeof this.ctx.createOscillator !== 'function'
                || typeof this.ctx.createBiquadFilter !== 'function';
            this._hasBuffers = typeof this.ctx.createBuffer === 'function'
                && typeof this.ctx.createBufferSource === 'function';
            if (this.usePCM && !this._hasBuffers) throw new Error('No audio synthesis available');
            this._needsResume = this.ctx.state == null;
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this._paused ? 0 : MASTER_VOLUME;

            this.bgmGain = this.ctx.createGain();
            this.sfxGain = this.ctx.createGain();
            this._syncChannelGains();

            this.bgmGain.connect(this.masterGain);
            this.sfxGain.connect(this.masterGain);
            this.masterGain.connect(this.ctx.destination);

            if (!this.usePCM && this._hasBuffers && typeof this.ctx.createConvolver === 'function') {
                this._connectScrollHallReverb(1.5, 2.8);
            }
            return true;
        } catch {
            this._disable();
            return false;
        }
    }

    releaseCache() {
        // 已排入声轨的音源持有自己的 buffer。取消尚未解码的录音，旧回调不得回填。
        this._cancelLampWait();
        this._recordings?.clear();
        this._scoreNotes?.clear();
        this._recordings = null;
        this._scoreNotes = null;
        this._instruments?.clear();
        this._samples.clear();
        this._sampleCount = 0;
    }

    _releaseContext(close) {
        this._stopPlayback();
        this.releaseCache();
        if (close) this._contextAction('close');
        this.ctx = this.masterGain = this.sfxGain = this.bgmGain = this.reverbNode = null;
    }

    // 只有明确关闭才放弃原上下文。等下一次解锁再建，整个会话最多补一次。
    _discardClosed() {
        try {
            if (this.ctx?.state !== 'closed') return false;
        } catch {
            return false;
        }
        this._releaseContext(false);
        this.unlocked = false;
        this.unavailable = this._closedOnce;
        this._closedOnce = true;
        return true;
    }

    _disable() {
        if (this._discardClosed()) return;
        this._releaseContext(true);
        this._instruments = null;
        this.unavailable = true;
        console.warn('[RSEP] 设备音频能力不足，游戏将以静音运行');
    }

    _contextAction(action) {
        try {
            const result = this.ctx?.[action]?.();
            result?.catch?.(() => {});
        } catch {
            // 静音和停止排队音源不依赖 suspend / close 是否可用。
        }
    }

    get _paused() {
        return this.muted || this.hidden || this.interrupted;
    }

    get _ready() {
        if (!this.ctx || this._paused || this._resuming) return false;
        try {
            const state = this.ctx.state;
            return state !== 'suspended' && state !== 'interrupted' && state !== 'closed';
        } catch {
            return false;
        }
    }

    get _now() {
        return Number.isFinite(this.ctx.currentTime) ? this.ctx.currentTime : 0;
    }

    _syncChannelGains() {
        this.bgmGain.gain.value = this.musicEnabled ? 0.28 : 0;
        this.sfxGain.gain.value = this.effectsEnabled ? 0.68 : 0;
    }

    setChannels({ music = this.musicEnabled, effects = this.effectsEnabled } = {}) {
        if (music === this.musicEnabled && effects === this.effectsEnabled) return;
        const enabling = (music && !this.musicEnabled) || (effects && !this.effectsEnabled);
        this.musicEnabled = music;
        this.effectsEnabled = effects;
        if (this._discardClosed()) return;
        if (this.ctx) {
            try {
                this._syncChannelGains();
            } catch {
                this._disable();
                return;
            }
        }
        if (!music) this._stopSequencer();
        if (!effects) {
            this._cancelLampWait();
            this._lampUntil = 0;
            this._pendingEffect = null;
            for (const source of this._sources) {
                if (!this._musicSources.has(source)) this._stopSource(source);
            }
        }
        if (enabling && this.unlocked) this.unlock();
    }

    setHidden(hidden) {
        this._setPause('hidden', hidden);
    }

    setInterrupted(interrupted) {
        this._setPause('interrupted', interrupted);
    }

    _setPause(reason, value) {
        const wasPaused = this._paused;
        this[reason] = Boolean(value);
        if (this._discardClosed() || wasPaused === this._paused) return;
        if (!this.ctx) {
            if (!this._paused && this.unlocked) this.unlock();
            return;
        }
        try {
            // 直接控制总增益，兼容没有音量自动化与暂停能力的精简实现。
            this.masterGain.gain.value = this._paused ? 0 : MASTER_VOLUME;
        } catch {
            this._disable();
            return;
        }
        if (this._paused) {
            this._stopPlayback();
            this._needsResume = true;
            this._contextAction('suspend');
        } else if (this.unlocked) {
            this.unlock();
        }
    }

    _stopPlayback() {
        this._stopSequencer();
        this._cancelLampWait();
        this._lampUntil = 0;
        this._pendingEffect = null;
        this._resuming = null;
        for (const source of this._sources) this._stopSource(source);
    }

    _forgetSource(source) {
        this._sources.delete(source);
        this._musicSources.delete(source);
    }

    _stopSource(source) {
        this._forgetSource(source);
        try { source.stop?.(); } catch {}
        try { source.disconnect?.(); } catch {}
    }

    _startSource(source, when, end) {
        // 有的精简接口没有 onended，显式限制持有的音源数量。
        if (this._sources.size >= VOICE_LIMIT) this._stopSource(this._sources.values().next().value);
        this._sources.add(source);
        if (this._playingStep) this._musicSources.add(source);
        try { source.onended = () => this._forgetSource(source); } catch {}
        source.start(when);
        if (end !== undefined) source.stop(end);
    }

    _connectScrollHallReverb(durationSec, decay) {
        // 混响是可选效果，部分基础库不支持将一个节点接到多个目标。
        try {
            const rate = this.ctx.sampleRate;
            const length = Math.floor(rate * durationSec);
            const impulse = this.ctx.createBuffer(2, length, rate);
            const left = impulse.getChannelData(0);
            const right = impulse.getChannelData(1);
            // 双声道共享衰减曲线，每 128 点插值一次，保留各自独立的噪声。
            const block = 128;
            let envelope = 0.5;
            for (let start = 0; start < length; start += block) {
                const end = Math.min(start + block, length);
                const target = 0.5 * (1 - end / length) ** decay;
                const delta = (target - envelope) / (end - start);
                for (let i = start; i < end; i++) {
                    // 一个 32 位随机值提供左右声道各 16 位的白噪声。
                    const pair = Math.random() * 0x100000000;
                    left[i] = ((pair >>> 16) / 32768 - 1) * envelope;
                    right[i] = ((pair & 0xffff) / 32768 - 1) * envelope;
                    envelope += delta;
                }
                envelope = target;
            }
            this.reverbNode = this.ctx.createConvolver();
            this.reverbNode.buffer = impulse;
            const wetGain = this.ctx.createGain();
            wetGain.gain.value = 0.26;
            this.bgmGain.connect(this.reverbNode);
            this.sfxGain.connect(this.reverbNode);
            this.reverbNode.connect(wetGain);
            wetGain.connect(this.masterGain);
        } catch {
            this.reverbNode = null;
        }
    }

    unlock() {
        if (this._paused) return;
        if (!this.musicEnabled && !this.effectsEnabled) {
            // 保留首触，等玩家开启任一通道时再创建音频图。
            this.unlocked = true;
            return;
        }
        if (!this.init()) return;
        if (this._resuming) {
            // 不另设轮询。若上次恢复未返回，在后续触控时重新尝试。
            if (Date.now() - this._resumeStarted < RESUME_RETRY_MS) return;
            this._resuming = null;
            this._pendingEffect = null;
            this._needsResume = true;
        }
        this.unlocked = true;
        try {
            if ((this._needsResume || !this._ready) && typeof this.ctx.resume === 'function') {
                this._needsResume = false;
                const result = this.ctx.resume();
                if (result && typeof result.then === 'function') {
                    this._resuming = result;
                    this._resumeStarted = Date.now();
                    result.then(() => this._finishResume(result, true), () => this._finishResume(result, false));
                    return;
                }
            }
            this._startPlayback();
        } catch {
            this._needsResume = true;
        }
    }

    _finishResume(request, success) {
        if (this._resuming !== request || this._discardClosed()) return;
        this._resuming = null;
        const effect = this._pendingEffect;
        this._pendingEffect = null;
        this._needsResume = !success;
        if (!success || !this._ready) return;
        this._startPlayback();
        // 只补首触附近的最后一次声音，长时间未解锁不追播。
        if (effect && Date.now() - effect.time <= MAX_EFFECT_AGE_MS) this.play(effect.name, effect.options);
    }

    _startPlayback() {
        this._startSequencer();
        if (this.effectsEnabled && !this._recordings && this._ready) {
            this._recordings = startLoadingSoundSamples(this.ctx);
        }
    }

    toggleMute(persist = true) {
        this._setPause('muted', !this.muted);
        this.muteUnsaved = persist && !writeValue(MUTE_KEY, this.muted ? '1' : '0');
        if (!this.muted) this.play('click');
        return this.muted;
    }

    setTheme(theme, levelIndex = 1, region = null, puzzleKind = null) {
        this.actIndex = Math.floor((Math.max(1, levelIndex) - 1) / 3);
        const phrases = scoreFor(theme, region, puzzleKind, this.actIndex);
        const continuing = this.currentTheme === theme && continuesScore(this._phrases, phrases, region);
        // 故人篇常从短短一句话直接进战场。已起音就续下一小节，其他曲仍等两拍。
        const heard = this._step - this._entryStep >= (this.currentTheme === 'tale' ? 1 : 2);
        if (!continuing && this._phrases && this.currentTheme !== 'title' && heard) {
            const bar = 8;
            const total = this._phrases.length * PHRASE_STEPS;
            this._resumeBars.set(this._phrases, Math.ceil(this._step / bar) * bar % total);
        }
        this.currentTheme = theme;
        this._phrases = phrases;
        if (continuing) return;
        this._entryStep = this._resumeBars.get(phrases) || 0;
        this._step = this._entryStep;
        this._playingPhrases = phrases;
        this._stopSequencer();
        if (this.unlocked) this._startSequencer();
    }

    _stopSequencer() {
        if (this._bgmTimer !== null) clearInterval(this._bgmTimer);
        this._bgmTimer = null;
        // 不让上一曲的长钟跨过场景，保留翻页、出剑、结算等操作音效。
        for (const source of this._musicSources) this._stopSource(source);
    }

    _startSequencer() {
        const stepMs = THEMES[this.currentTheme]?.stepMs;
        if (!this.musicEnabled || this._bgmTimer !== null || !this._ready || !stepMs) return;
        if (this.currentTheme !== 'title' && this._hasBuffers && this._instruments) {
            this._scoreNotes = loadScoreNotes(this.ctx, this.currentTheme, this._scoreNotes || undefined);
        }
        this._tickBgm();
        if (this._ready) {
            const context = this.ctx;
            this._bgmTimer = setInterval(() => {
                if (context === this.ctx) this._tickBgm();
            }, stepMs);
        }
    }

    _tickBgm() {
        if (!this.musicEnabled || !this._ready) {
            if (!this._discardClosed()) this._stopSequencer();
            return;
        }
        // 让已有的弦和箫自然收音。落款末音起后再接下一拍，不另启节拍器。
        if (this._lampActive) return;
        this._playingStep = true;
        try {
            this._synthesize(() => this._playStep());
        } finally {
            this._playingStep = false;
        }
    }

    _synthesize(play) {
        const step = this._step;
        try {
            play();
        } catch {
            // 有些设备能创建振荡器，却缺少频率包络等方法。切换一次后沿用 PCM。
            if (!this.usePCM && this._hasBuffers) {
                this.usePCM = true;
                this._step = step;
                for (const source of this._sources) this._stopSource(source);
                try {
                    play();
                    return;
                } catch {}
            }
            this._disable();
        }
    }

    _playStep() {
        const theme = this.currentTheme;
        const part = THEMES[theme];
        const step = this._step++;
        // 卷首等到独弦后的空拍再读旋律采样，避免首触与三枚动作音同时解码。
        if (theme === 'title' && step === 2 && this._hasBuffers && this._instruments && !this._scoreNotes) {
            this._scoreNotes = loadScoreNotes(this.ctx, theme);
        }
        // 同地守灯换题先弹完当前句，避免截断已起的问答。
        if (step % PHRASE_STEPS === 0) this._playingPhrases = this._phrases;
        const { qin, bass, xiao, bell, pulse } = scoreStep(theme, step, this.actIndex, this._playingPhrases);
        const strong = step % 8 === 0;
        const reading = theme === 'reading';
        const accent = reading ? readingAccent(step) : 1;
        if (qin) {
            // 无变速采样时的振荡器音色。只有首领战的重拍使用亮弦。
            const wave = qin > 540 ? 'sine' : (strong && theme === 'boss' ? 'sawtooth' : 'triangle');
            const gain = part.gain * (reading ? accent : strong ? 1 : step % 2 && !this.usePCM ? 0.74 : 0.88);
            this._playGuqin(qin, part.pluck, gain, wave);
        }
        // 低端设备在战斗中让两组弦共用短音样本，减少同步合成。
        const bassLength = this.usePCM && theme !== 'title' && theme !== 'reading' ? part.pluck : part.bass;
        if (bass) this._playGuqin(bass, bassLength, part.gain * 0.88 * accent);
        if (xiao) this._playXiao(xiao, part.breath, reading ? 0.102 * accent : theme === 'title' ? 0.10 : 0.08);
        if (bell) this._playBell(bell, theme === 'title' ? 1.8 : 1.2, 0.075);
        if (pulse === '!' && !this._playInstrument('gong', 0.94, 0.17)) {
            this._playBell(146.83, 1.9, 0.11);
        }
        if (pulse === 'X') this._playTanggu(theme === 'boss' ? 54 : 61, part.drum);
        if (pulse === 'o') this._playTanggu(73, part.drum * 0.58);
        if (pulse === '+') this._playWoodblock(theme === 'boss' ? 832 : 746, 0.06);
    }

    _playInstrument(kind, frequency, volume, dampAfter = 0) {
        if (!this._hasBuffers || !this._instruments) return false;
        const recorded = this._playingStep ? scoreNote(this._scoreNotes, kind, frequency) : null;
        if (!recorded && (kind === 'xiao' || kind === 'gong')) return false;
        const ctx = this.ctx;
        let source;
        try {
            source = ctx.createBufferSource();
            const speed = source.playbackRate;
            if (typeof speed !== 'number' && typeof speed?.value !== 'number') {
                throw new Error('Variable playback rate unavailable');
            }
            const sample = recorded || instrumentSample(ctx, this._instruments, kind, frequency);
            source.buffer = sample.buffer;
            const ratio = frequency / sample.frequency;
            if (typeof speed === 'number') source.playbackRate = ratio;
            else speed.value = ratio;
            const gain = ctx.createGain();
            const shape = recorded && noteEnvelope(this.currentTheme, this._step - 1, kind, frequency);
            const now = this._now + (shape?.delay || 0);
            gain.gain.value = volume * (shape?.gain ?? 1);
            dampAfter = shape?.length ?? dampAfter;
            let end;
            if (dampAfter && gain.gain.setValueAtTime && gain.gain.linearRampToValueAtTime) {
                // 按弦收音，减轻快速段落的低频堆叠。
                gain.gain.setValueAtTime(gain.gain.value, now + dampAfter * (recorded ? 0.40 : 0.60));
                gain.gain.linearRampToValueAtTime(0, now + dampAfter);
                if (source.stop) end = now + dampAfter + 0.01;
            }
            source.connect(gain);
            gain.connect(this.bgmGain);
            this._startSource(source, now, end);
            return true;
        } catch {
            if (source) this._stopSource(source);
            this._instruments = null;
            return false;
        }
    }

    _playPCM(freq, duration, volume, dest, delay = 0, noise = false) {
        const rate = this.ctx.sampleRate || 44100;
        const length = Math.ceil(duration * rate);
        const key = `${freq}:${length}:${volume}`;
        let buffer = noise ? null : this._samples.get(key)?.buffer;
        if (!buffer) {
            buffer = this.ctx.createBuffer(1, length, rate);
            const data = buffer.getChannelData(0);
            const omega = 2 * Math.PI * freq / rate;
            // 正弦递推只需在每个新音符开始时做一次三角函数计算。
            const factor = 2 * Math.cos(omega);
            let previous = -Math.sin(omega);
            let wave = 0;
            const attack = rate * 0.006;
            for (let i = 0; i < length; i++) {
                const fade = 1 - i / length;
                const envelope = Math.min(1, i / attack) * fade * fade * fade * volume;
                if (noise) {
                    data[i] = (Math.random() * 2 - 1) * envelope;
                } else {
                    data[i] = wave * envelope;
                    const next = factor * wave - previous;
                    previous = wave;
                    wave = next;
                }
            }
            if (!noise && length <= PCM_SAMPLE_LIMIT) {
                while (this._sampleCount + length > PCM_SAMPLE_LIMIT) {
                    const oldest = this._samples.keys().next().value;
                    this._sampleCount -= this._samples.get(oldest).length;
                    this._samples.delete(oldest);
                }
                this._samples.set(key, { buffer, length });
                this._sampleCount += length;
            }
        }
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(dest || this.bgmGain);
        this._startSource(source, this._now + delay);
    }

    _playGuqin(freq, duration = 0.7, volume = 0.2, wave = 'triangle') {
        if (!this.ctx) return;
        if (this._playInstrument('qin', freq, volume, duration)) return;
        if (this.usePCM) return this._playPCM(freq, duration, volume);
        const now = this._now;

        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc1.type = wave;
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(freq * 1.006, now);
        osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.045);
        osc2.frequency.setValueAtTime(freq * 2.003, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(freq * (wave === 'sawtooth' ? 3.5 : 5.5), now);
        filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.6), now + duration);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

        const subGain = this.ctx.createGain();
        subGain.gain.setValueAtTime(wave === 'sine' ? 0.16 : 0.38, now);
        subGain.gain.exponentialRampToValueAtTime(0.06, now + duration * 0.7);

        osc1.connect(filter);
        osc2.connect(subGain);
        subGain.connect(filter);
        filter.connect(gain);
        gain.connect(this.bgmGain);

        this._startSource(osc1, now, now + duration + 0.03);
        this._startSource(osc2, now, now + duration + 0.03);
    }

    _playXiao(freq, duration = 1.4, volume = 0.1) {
        if (!this.ctx) return;
        if (this._playInstrument('xiao', freq, volume, duration)) return;
        if (this.usePCM) return this._playPCM(freq, duration, volume);
        const now = this._now;

        const osc = this.ctx.createOscillator();
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 0.985, now);
        osc.frequency.linearRampToValueAtTime(freq, now + 0.12);

        // 起音先直后颤，吹奏的尾音比起音更松。
        lfo.frequency.value = 4.8;
        lfoGain.gain.setValueAtTime(0, now);
        lfoGain.gain.linearRampToValueAtTime(freq * 0.007, now + duration * 0.55);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        filter.type = 'lowpass';
        filter.frequency.value = freq * 2.5;

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.22);
        gain.gain.setValueAtTime(volume * 0.85, now + duration * 0.65);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.bgmGain);

        this._startSource(osc, now, now + duration + 0.05);
        this._startSource(lfo, now, now + duration + 0.05);
    }

    _playTanggu(freq = 58, volume = 0.2, dest = null) {
        if (!this.ctx) return;
        if (!dest && this._playInstrument('drum', freq, volume)) return;
        if (this.usePCM) return this._playPCM(freq, 0.32, volume, dest);
        const now = this._now;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 1.9, now);
        osc.frequency.exponentialRampToValueAtTime(freq, now + 0.09);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.28);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);

        osc.connect(gain);
        gain.connect(dest || this.bgmGain);

        this._startSource(osc, now, now + 0.32);
    }

    _playWoodblock(freq = 820, volume = 0.1, dest = null, delaySec = 0) {
        if (!this.ctx) return;
        if (!dest && this._playInstrument('wood', freq, volume)) return;
        if (this.usePCM) return this._playPCM(freq, 0.08, volume, dest, delaySec);
        const now = this._now + delaySec;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.68, now + 0.045);

        filter.type = 'bandpass';
        filter.frequency.value = freq;
        filter.Q.value = 4.5;

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest || this.bgmGain);

        this._startSource(osc, now, now + 0.08);
    }

    _playBell(freq = 587.33, duration = 1.2, volume = 0.12, dest = null, delaySec = 0) {
        if (!this.ctx) return;
        if (!dest && this._playInstrument('bell', freq / 2, volume)) return;
        if (this.usePCM) return this._playPCM(freq, duration, volume, dest, delaySec);
        const now = this._now + delaySec;
        const ratios = [1, 2.02, 2.98];
        ratios.forEach((ratio, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq * ratio;
            const amp = volume / (idx * 1.8 + 1);
            gain.gain.setValueAtTime(0.0008, now);
            gain.gain.linearRampToValueAtTime(amp, now + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.0008, now + duration / (idx + 1));
            osc.connect(gain);
            gain.connect(dest || this.bgmGain);
            this._startSource(osc, now, now + duration + 0.04);
        });
    }

    _playNoiseBurst(duration = 0.15, filterFreq = 1200, q = 1.5, volume = 0.25, delaySec = 0) {
        if (!this.ctx) return;
        if (this.usePCM) return this._playPCM(0, duration, volume, this.sfxGain, delaySec, true);
        const now = this._now + delaySec;
        if (!this._hasBuffers) return this._playWoodblock(filterFreq, volume, this.sfxGain, delaySec);
        const bufferSize = Math.max(256, Math.floor(this.ctx.sampleRate * duration));
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.4);
        }

        const src = this.ctx.createBufferSource();
        src.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(filterFreq, now);
        filter.frequency.exponentialRampToValueAtTime(Math.max(180, filterFreq * 0.35), now + duration);
        filter.Q.value = q;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);

        this._startSource(src, now);
    }

    play(sfxName, options = {}) {
        if (this._paused) return;
        this.unlock();
        if (!this.effectsEnabled) return;
        if (this._resuming) {
            this._pendingEffect = { name: sfxName, options, time: Date.now() };
        } else if (this._ready) {
            if (sfxName === 'lamp_lit') return this._playLamp();
            if (sfxName === 'boat_letter') {
                if (this._lampActive) return;
                this._lampUntil = Date.now() + LAMP_REST_MS;
                this.prepareBoatCue();
            }
            this._synthesize(() => this._playEffect(sfxName, options));
        }
    }

    // 读下册信面时预备一份。与其他动作音同一缓存，低内存时一起释放。
    prepareBoatCue() {
        const cache = this._recordings;
        if (!this._ready || !this.effectsEnabled || !this._hasBuffers || !cache || cache.has('boat_letter')) return;
        try {
            cache.set('boat_letter', boatCue(this.ctx, this._scoreNotes, this._instruments));
        } catch {
            cache.set('boat_letter', null);
        }
    }

    get _lampActive() {
        const remaining = this._lampUntil - Date.now();
        // 解码窗口也留白。若手机时间被拨回，避免伴奏长时间停拍。
        return this._lampWait !== null || (remaining > 0 && remaining <= LAMP_REST_MS);
    }

    _cancelLampWait() {
        if (this._lampWait) clearTimeout(this._lampWait.timer);
        this._lampWait = null;
    }

    _playLamp() {
        if (this._lampActive) return;
        const time = Date.now();
        const play = () => {
            if (!this._ready || !this.effectsEnabled || Date.now() - time > MAX_EFFECT_AGE_MS) return;
            this._lampUntil = Date.now() + LAMP_REST_MS;
            this._synthesize(() => this._playEffect('lamp_lit'));
        };
        if (!this._recordings || this._recordings.has('lamp_lit') || typeof this.ctx.decodeAudioData !== 'function') {
            return play();
        }
        // 只给首次按需解码留一次短等待。超时播放同谱合成音，晚到的录音供下次用。
        const request = {};
        this._lampWait = request;
        const finish = () => {
            if (this._lampWait !== request) return;
            this._cancelLampWait();
            play();
        };
        request.timer = setTimeout(finish, LAMP_WAIT_MS);
        loadLampSample(this.ctx, this._recordings).then(finish);
    }

    _playRecording(name) {
        const buffer = this._recordings?.get(name);
        if (!buffer) return false;
        let source;
        try {
            source = this.ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(this.sfxGain);
            this._startSource(source, this._now);
            return true;
        } catch {
            // 个别基础库能解码却不能播放该缓冲区，仅停用这一段录音。
            if (source) this._stopSource(source);
            this._recordings.set(name, null);
            return false;
        }
    }

    _playEffect(sfxName, options) {
        if (this._playRecording(sfxName)) return;
        const now = this._now;

        switch (sfxName) {
            case 'boat_letter':
                this._playBell(220, 0.80, 0.091, this.sfxGain, 0.13);
                this._playBell(293.66, 0.95, 0.11, this.sfxGain, 0.59);
                break;

            case 'lamp_lit':
                for (const [delay, index, level, length] of LAMP_PHRASE) {
                    this._playBell(PENTATONIC_HZ[index], length, level * 0.22, this.sfxGain, delay);
                }
                break;

            case 'click':
                this._playWoodblock(960, 0.26, this.sfxGain);
                break;

            case 'scroll_open':
                this._playNoiseBurst(0.20, 1350, 0.9, 0.12);
                this._playBell(PENTATONIC_HZ[5], 0.55, 0.13, this.sfxGain, 0.07);
                break;

            case 'switch_class':
                this._playNoiseBurst(0.11, 1800, 1.2, 0.14);
                this._playBell(PENTATONIC_HZ[7], 0.35, 0.14, this.sfxGain, 0.02);
                break;

            case 'seal_stamp':
                this._playTanggu(64, 0.52, this.sfxGain);
                this._playNoiseBurst(0.09, 600, 2.0, 0.22);
                this._playBell(PENTATONIC_HZ[5], 0.9, 0.24, this.sfxGain, 0.04);
                this._playBell(PENTATONIC_HZ[8], 1.1, 0.18, this.sfxGain, 0.10);
                break;

            case 'dice_roll': {
                const taps = [0, 0.065, 0.13, 0.20, 0.29, 0.39, 0.50];
                taps.forEach((t, i) => {
                    const pitch = 680 + (i % 3) * 130 + Math.random() * 90;
                    const vol = 0.28 * (1 - i * 0.09);
                    this._playWoodblock(pitch, vol, this.sfxGain, t);
                });
                break;
            }

            case 'dice_pickup':
                this._playWoodblock(1180, 0.22, this.sfxGain);
                break;

            case 'dice_assign': {
                const val = Math.max(1, Math.min(6, options.value || 3));
                const note = PENTATONIC_HZ[4 + val]; // C4..F5 按点数升调！
                this._playWoodblock(740 + val * 45, 0.24, this.sfxGain);
                this._playBell(note, 0.45, 0.22, this.sfxGain, 0.015);
                break;
            }

            case 'dice_swap':
                this._playWoodblock(880, 0.22, this.sfxGain, 0);
                this._playWoodblock(1120, 0.22, this.sfxGain, 0.055);
                break;

            case 'dice_clear':
                this._playWoodblock(540, 0.20, this.sfxGain);
                break;

            case 'turn_begin':
                this._playNoiseBurst(0.16, 3200, 2.2, 0.24);
                this._playTanggu(70, 0.38, this.sfxGain);
                this._playBell(PENTATONIC_HZ[8], 0.65, 0.22, this.sfxGain, 0.03);
                break;

            case 'step':
                this._playWoodblock(420 + Math.random() * 80, 0.16, this.sfxGain);
                break;

            case 'attack_sword':
                this._playNoiseBurst(0.18, 2800, 1.8, 0.34);
                this._playBell(880, 0.32, 0.22, this.sfxGain, 0.01);
                break;

            case 'attack_axe':
                this._playNoiseBurst(0.22, 900, 1.1, 0.42);
                this._playTanggu(55, 0.48, this.sfxGain);
                break;

            case 'attack_talisman':
                this._playNoiseBurst(0.16, 2200, 2.8, 0.26);
                this._playBell(PENTATONIC_HZ[9], 0.38, 0.22, this.sfxGain, 0.02);
                this._playBell(PENTATONIC_HZ[11], 0.42, 0.18, this.sfxGain, 0.07);
                break;

            case 'attack_compass':
                this._playBell(PENTATONIC_HZ[8], 0.35, 0.20, this.sfxGain, 0);
                this._playBell(PENTATONIC_HZ[10], 0.45, 0.22, this.sfxGain, 0.045);
                break;

            case 'monster_hit':
                this._playTanggu(95, 0.38, this.sfxGain);
                this._playNoiseBurst(0.10, 1100, 1.4, 0.25);
                break;

            case 'monster_kill':
                this._playTanggu(60, 0.48, this.sfxGain);
                this._playNoiseBurst(0.24, 1500, 1.2, 0.32);
                this._playBell(PENTATONIC_HZ[8], 0.55, 0.24, this.sfxGain, 0.04);
                this._playBell(PENTATONIC_HZ[10], 0.85, 0.26, this.sfxGain, 0.11);
                break;

            case 'player_hit':
                this._playTanggu(45, 0.62, this.sfxGain);
                this._playNoiseBurst(0.22, 520, 1.0, 0.38);
                break;

            case 'player_block':
                // 金钟罩格挡：浑厚古钟清鸣
                this._playBell(440, 1.1, 0.34, this.sfxGain, 0);
                this._playBell(659.25, 0.9, 0.22, this.sfxGain, 0.02);
                break;

            case 'skill_cast':
                [5, 7, 8, 9, 10].forEach((idx, i) => {
                    this._playBell(PENTATONIC_HZ[idx], 0.6, 0.20, this.sfxGain, i * 0.045);
                });
                break;

            case 'heal':
                [5, 6, 8, 10].forEach((idx, i) => {
                    this._playBell(PENTATONIC_HZ[idx], 0.75, 0.22, this.sfxGain, i * 0.07);
                });
                break;

            case 'upgrade':
                [5, 8, 10, 12].forEach((idx, i) => {
                    this._playBell(PENTATONIC_HZ[idx], 0.75, 0.24, this.sfxGain, i * 0.065);
                });
                this._playTanggu(72, 0.32, this.sfxGain);
                break;

            case 'level_clear':
                [5, 7, 8, 10, 12].forEach((idx, i) => {
                    this._playBell(PENTATONIC_HZ[idx], 0.9, 0.24, this.sfxGain, i * 0.08);
                });
                break;

            case 'victory':
                [5, 7, 8, 10, 8, 10, 12].forEach((idx, i) => {
                    this._playBell(PENTATONIC_HZ[idx], 1.2, 0.28, this.sfxGain, i * 0.11);
                });
                this._playTanggu(58, 0.45, this.sfxGain);
                break;

            case 'gameover':
                [8, 6, 5, 3, 0].forEach((idx, i) => {
                    this._playBell(PENTATONIC_HZ[idx], 1.1, 0.22, this.sfxGain, i * 0.16);
                });
                break;

            case 'error': {
                if (this.usePCM) return this._playPCM(150, 0.15, 0.2, this.sfxGain);
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(190, now);
                osc.frequency.linearRampToValueAtTime(135, now + 0.12);
                gain.gain.setValueAtTime(0.22, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
                osc.connect(gain);
                gain.connect(this.sfxGain);
                this._startSource(osc, now, now + 0.15);
                break;
            }

            default:
                break;
        }
    }
}
