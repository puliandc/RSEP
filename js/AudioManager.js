import { isWeChatGame, readValue, writeValue } from './Platform.js';

const MUTE_KEY = 'rsep_audio_muted';
/**
 * AudioManager.js
 * 纯代码 Web Audio API 东方志怪国风音乐与音效合成引擎
 * 包含：古琴泛音/按音、洞箫气韵、堂鼓/木鱼/编钟律动 BGM（卷首/探索/首领三态切换）
 * 以及 18 种与战棋动作深度绑定的程序化音效（SFX）
 */

// D 羽调式五声音阶 (D, F, G, A, C) 及扩展音
const PENTATONIC_HZ = [
    146.83, // D3 (0)
    174.61, // F3 (1)
    196.00, // G3 (2)
    220.00, // A3 (3)
    261.63, // C4 (4)
    293.66, // D4 (5)
    349.23, // F4 (6)
    392.00, // G4 (7)
    440.00, // A4 (8)
    523.25, // C5 (9)
    587.33, // D5 (10)
    698.46, // F5 (11)
    783.99  // G5 (12)
];

export class AudioManager {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.bgmGain = null;
        this.sfxGain = null;
        this.reverbNode = null;

        this.muted = readValue(MUTE_KEY) === '1';
        this.hidden = false;
        this.unavailable = false;
        this.unlocked = false;
        this.currentTheme = 'none';
        this.actIndex = 0;

        this._bgmTimer = null;
        this._step = 0;
    }

    init() {
        if (this.ctx) return true;
        if (this.unavailable) return false;
        try {
            if (isWeChatGame() && typeof wx.createWebAudioContext === 'function') {
                this.ctx = wx.createWebAudioContext();
            } else if (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                this.ctx = new AudioCtx();
            } else {
                this.unavailable = true;
                return false;
            }
            // 支持精简版 Web Audio 的设备使用 PCM 合成，避免依赖振荡器和滤波器。
            this.usePCM = typeof this.ctx.createOscillator !== 'function'
                || typeof this.ctx.createBiquadFilter !== 'function';
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this.muted ? 0 : 0.85;

            this.bgmGain = this.ctx.createGain();
            this.bgmGain.gain.value = 0.28;

            this.sfxGain = this.ctx.createGain();
            this.sfxGain.gain.value = 0.68;

            // 构建古画石室混响脉冲 (Algorithmic Impulse Response)
            this.reverbNode = !this.usePCM && typeof this.ctx.createConvolver === 'function'
                ? this._createScrollHallReverb(1.5, 2.8) : null;
            const wetGain = this.ctx.createGain();
            wetGain.gain.value = 0.26;

            this.bgmGain.connect(this.masterGain);
            if (this.reverbNode) {
                this.bgmGain.connect(this.reverbNode);
                this.sfxGain.connect(this.reverbNode);
                this.reverbNode.connect(wetGain);
                wetGain.connect(this.masterGain);
            }
            this.sfxGain.connect(this.masterGain);
            this.masterGain.connect(this.ctx.destination);
            return true;
        } catch (err) {
            this._disable(err);
            return false;
        }
    }

    _disable(error) {
        if (this._bgmTimer) clearInterval(this._bgmTimer);
        this._bgmTimer = null;
        this._contextAction('close');
        this.ctx = this.masterGain = this.sfxGain = this.bgmGain = this.reverbNode = null;
        this.unavailable = true;
        console.warn('[RSEP] 设备音频能力不足，游戏将以静音运行', error);
    }

    _contextAction(action) {
        if (!this.ctx || typeof this.ctx[action] !== 'function') return;
        try {
            const result = this.ctx[action]();
            if (result && typeof result.catch === 'function') result.catch(() => {});
        } catch (error) {
            console.warn('[RSEP] 无法切换音频状态', action);
        }
    }

    setHidden(hidden) {
        if (this.hidden === hidden) return;
        this.hidden = hidden;
        if (!this.ctx) return;
        if (hidden) {
            if (this._bgmTimer) clearInterval(this._bgmTimer);
            this._bgmTimer = null;
            this._contextAction('suspend');
        } else if (this.unlocked) {
            this._contextAction('resume');
            this._startSequencer();
        }
    }

    _createScrollHallReverb(durationSec = 1.4, decay = 2.6) {
        if (!this.ctx) return null;
        try {
            const rate = this.ctx.sampleRate;
            const length = Math.floor(rate * durationSec);
            const impulse = this.ctx.createBuffer(2, length, rate);
            for (let ch = 0; ch < 2; ch++) {
                const channel = impulse.getChannelData(ch);
                for (let i = 0; i < length; i++) {
                    const env = Math.pow(1 - i / length, decay);
                    channel[i] = (Math.random() * 2 - 1) * env * 0.5;
                }
            }
            const convolver = this.ctx.createConvolver();
            convolver.buffer = impulse;
            return convolver;
        } catch (e) {
            return null;
        }
    }

    unlock() {
        if (this.hidden || !this.init()) return;
        if (this.ctx.state === 'suspended') {
            this._contextAction('resume');
        }
        if (!this.unlocked) {
            this.unlocked = true;
            if (this.currentTheme !== 'none' && !this._bgmTimer) {
                this._startSequencer();
            }
        }
    }

    toggleMute() {
        this.unlock();
        this.muted = !this.muted;
        writeValue(MUTE_KEY, this.muted ? '1' : '0');
        if (this.masterGain && this.ctx) {
            const now = this.ctx.currentTime;
            const gain = this.masterGain.gain;
            const level = this.muted ? 0 : 0.85;
            if (typeof gain.cancelScheduledValues === 'function' && typeof gain.setTargetAtTime === 'function') {
                gain.cancelScheduledValues(now);
                gain.setTargetAtTime(level, now, 0.04);
            } else {
                gain.value = level;
            }
        }
        if (!this.muted) {
            this.play('click');
        }
        return this.muted;
    }

    setTheme(theme, levelIndex = 1) {
        this.actIndex = Math.floor((Math.max(1, levelIndex) - 1) / 3);
        if (this.currentTheme === theme) return;
        this.currentTheme = theme;
        this._step = 0;

        if (this._bgmTimer) {
            clearInterval(this._bgmTimer);
            this._bgmTimer = null;
        }

        if (theme === 'none' || theme === 'victory' || theme === 'gameover') {
            return;
        }

        if (this.unlocked && this.ctx) {
            this._startSequencer();
        }
    }

    _startSequencer() {
        if (this._bgmTimer) {
            clearInterval(this._bgmTimer);
            this._bgmTimer = null;
        }
        if (!this.ctx || this.hidden || !['title', 'explore', 'boss'].includes(this.currentTheme)) return;

        let stepMs = 310;
        if (this.currentTheme === 'title') stepMs = 360;
        else if (this.currentTheme === 'explore') stepMs = 275;
        else if (this.currentTheme === 'boss') stepMs = 215;

        this._tickBgm();
        if (this.ctx) this._bgmTimer = setInterval(() => this._tickBgm(), stepMs);
    }

    _tickBgm() {
        if (!this.ctx || this.hidden || this.muted || this.ctx.state === 'suspended') return;
        try {
            this._playStep();
        } catch (error) {
            this._disable(error);
        }
    }

    _playStep() {
        const step = this._step % 32;
        this._step++;

        // 根据章节轻微移调，营造递进氛围
        const actRatios = [1.0, 0.94387, 1.05946, 1.12246];
        const transpose = actRatios[this.actIndex % actRatios.length] || 1.0;

        if (this.currentTheme === 'title') {
            // 卷首曲：《画中诡影》 古琴泛音 + 洞箫长音 + 幽远编钟
            const guqinPattern = [
                5, -1, 8, -1, 7, -1, 5, -1,
                3, -1, 4, 5, -1, -1, 3, -1,
                5, -1, 9, -1, 8, -1, 7, 5,
                6, -1, 5, -1, 3, -1, 0, -1
            ];
            const noteIdx = guqinPattern[step];
            if (noteIdx >= 0) {
                this._playGuqin(PENTATONIC_HZ[noteIdx], 0.9, 0.22);
            }
            // 低音古琴余韵
            if (step === 0 || step === 16) {
                this._playGuqin(PENTATONIC_HZ[0] * 0.5, 2.2, 0.20);
            }
            if (step === 8 || step === 24) {
                this._playGuqin(PENTATONIC_HZ[3] * 0.5, 1.8, 0.16);
            }
            // 洞箫气韵长音
            if (step === 4) this._playXiao(PENTATONIC_HZ[8], 1.6, 0.11);
            if (step === 12) this._playXiao(PENTATONIC_HZ[7], 1.4, 0.10);
            if (step === 20) this._playXiao(PENTATONIC_HZ[9], 1.7, 0.11);
            if (step === 28) this._playXiao(PENTATONIC_HZ[5], 1.5, 0.10);
            // 远寺编钟
            if (step === 0) this._playBell(PENTATONIC_HZ[5] * 2, 2.0, 0.06);
        } else if (this.currentTheme === 'explore') {
            // 探索曲：《入画寻踪》 战棋推演律动（堂鼓轻敲 + 木鱼 + 琵琶/古琴行进）
            if (step % 8 === 0) {
                this._playTanggu(58 * transpose, 0.18);
            } else if (step % 8 === 6) {
                this._playTanggu(66 * transpose, 0.10);
            }
            if (step % 4 === 2) {
                this._playWoodblock(760, 0.06);
            }

            const melody = [
                5, -1, 7, 8, -1, 7, 5, -1,
                4, -1, 5, -1, 3, -1, -1, -1,
                5, -1, 8, 9, -1, 8, 7, 5,
                6, -1, 4, -1, 5, -1, -1, -1
            ];
            const bass = [
                0, -1, -1, -1, 0, -1, -1, -1,
                1, -1, -1, -1, 3, -1, -1, -1,
                0, -1, -1, -1, 2, -1, -1, -1,
                1, -1, -1, -1, 0, -1, -1, -1
            ];

            if (bass[step] >= 0) {
                this._playGuqin(PENTATONIC_HZ[bass[step]] * transpose, 0.65, 0.18);
            }
            if (melody[step] >= 0) {
                this._playGuqin(PENTATONIC_HZ[melody[step]] * transpose, 0.48, 0.17);
            }
            if (step === 14) {
                this._playXiao(PENTATONIC_HZ[8] * transpose, 0.9, 0.08);
            }
        } else if (this.currentTheme === 'boss') {
            // 首领曲：《镇魂死斗》 急促战鼓 + 变徵紧张音程 + 铮鸣古筝
            if (step % 4 === 0) {
                this._playTanggu(52, 0.28);
            } else if (step % 4 === 2 || step % 8 === 7) {
                this._playTanggu(72, 0.16);
            }
            if (step % 2 === 1 && step % 8 !== 3) {
                this._playWoodblock(920, 0.07);
            }

            const bossMelody = [
                5, 5, 8, -1, 7, 8, 9, -1,
                8, -1, 7, 6, 5, -1, 3, -1,
                5, 7, 8, 10, -1, 9, 8, 7,
                6, 7, 5, -1, 3, 4, 5, -1
            ];
            if (step % 4 === 0) {
                const rootIdx = (step === 8 || step === 24) ? 1 : 0;
                this._playGuqin(PENTATONIC_HZ[rootIdx] * 0.5, 0.5, 0.24);
            }
            if (bossMelody[step] >= 0) {
                let freq = PENTATONIC_HZ[bossMelody[step]];
                // 加入变徵半音张力
                if (step === 11 || step === 25) freq *= 1.05946;
                this._playGuqin(freq, 0.34, 0.20, 'sawtooth');
            }
            if (step === 0 || step === 16) {
                this._playBell(PENTATONIC_HZ[5], 1.2, 0.08);
            }
        }
    }

    _playPCM(freq, duration, volume, dest, delay = 0, noise = false) {
        const rate = this.ctx.sampleRate || 44100;
        const length = Math.ceil(duration * rate);
        const buffer = this.ctx.createBuffer(1, length, rate);
        const data = buffer.getChannelData(0);
        const omega = 2 * Math.PI * freq / rate;
        for (let i = 0; i < length; i++) {
            const envelope = Math.min(1, i / (rate * 0.006)) * (1 - i / length) ** 3;
            const wave = noise ? Math.random() * 2 - 1 : Math.sin(i * omega);
            data[i] = wave * envelope * volume;
        }
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(dest || this.bgmGain);
        source.start(this.ctx.currentTime + delay);
    }

    _playGuqin(freq, duration = 0.7, volume = 0.2, wave = 'triangle') {
        if (!this.ctx) return;
        if (this.usePCM) return this._playPCM(freq, duration, volume);
        const now = this.ctx.currentTime;

        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc1.type = wave;
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(freq * 1.006, now);
        osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.045);
        osc2.frequency.setValueAtTime(freq * 2, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(freq * 5.5, now);
        filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.6), now + duration);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

        const subGain = this.ctx.createGain();
        subGain.gain.value = 0.32;

        osc1.connect(filter);
        osc2.connect(subGain);
        subGain.connect(filter);
        filter.connect(gain);
        gain.connect(this.bgmGain);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + duration + 0.03);
        osc2.stop(now + duration + 0.03);
    }

    _playXiao(freq, duration = 1.4, volume = 0.1) {
        if (!this.ctx) return;
        if (this.usePCM) return this._playPCM(freq, duration, volume);
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 0.985, now);
        osc.frequency.linearRampToValueAtTime(freq, now + 0.12);

        lfo.frequency.value = 5.2;
        lfoGain.gain.value = freq * 0.012;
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

        osc.start(now);
        lfo.start(now);
        osc.stop(now + duration + 0.05);
        lfo.stop(now + duration + 0.05);
    }

    _playTanggu(freq = 58, volume = 0.2, dest = null) {
        if (!this.ctx) return;
        if (this.usePCM) return this._playPCM(freq, 0.32, volume, dest);
        const now = this.ctx.currentTime;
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

        osc.start(now);
        osc.stop(now + 0.32);
    }

    _playWoodblock(freq = 820, volume = 0.1, dest = null, delaySec = 0) {
        if (!this.ctx) return;
        if (this.usePCM) return this._playPCM(freq, 0.08, volume, dest, delaySec);
        const now = this.ctx.currentTime + delaySec;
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

        osc.start(now);
        osc.stop(now + 0.08);
    }

    _playBell(freq = 587.33, duration = 1.2, volume = 0.12, dest = null, delaySec = 0) {
        if (!this.ctx) return;
        if (this.usePCM) return this._playPCM(freq, duration, volume, dest, delaySec);
        const now = this.ctx.currentTime + delaySec;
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
            osc.start(now);
            osc.stop(now + duration + 0.04);
        });
    }

    _playNoiseBurst(duration = 0.15, filterFreq = 1200, q = 1.5, volume = 0.25, delaySec = 0) {
        if (!this.ctx) return;
        if (this.usePCM) return this._playPCM(0, duration, volume, this.sfxGain, delaySec, true);
        const now = this.ctx.currentTime + delaySec;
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

        src.start(now);
    }

    play(sfxName, options = {}) {
        if (this.hidden || this.muted) return;
        this.unlock();
        if (!this.ctx) return;
        try {
            this._playEffect(sfxName, options);
        } catch (error) {
            this._disable(error);
        }
    }

    _playEffect(sfxName, options) {
        const now = this.ctx.currentTime;

        switch (sfxName) {
            case 'click':
                this._playWoodblock(960, 0.26, this.sfxGain);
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
                osc.start(now);
                osc.stop(now + 0.15);
                break;
            }

            default:
                break;
        }
    }
}
