// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { AudioManager } from '../../js/AudioManager.js';
import { PHRASE_STEPS, THEMES, scoreFor, scoreStep } from '../../js/Score.js';

function reading() {
    vi.useFakeTimers();
    const files = [];
    const ctx = {
        state: 'running', currentTime: 0, sampleRate: 22050,
        createGain: () => ({ gain: {}, connect() {} }),
        createBuffer: (_, n) => ({ getChannelData: () => new Float32Array(n) }),
        createBufferSource: () => ({ connect() {}, start() {}, stop() {}, playbackRate: { value: 1 } }),
        decodeAudioData: async () => ({ length: 300 })
    };
    vi.stubGlobal('wx', {
        createCanvas() {}, getStorageSync: () => '',
        createWebAudioContext: () => ctx,
        getFileSystemManager: () => ({
            readFile({ filePath, success }) {
                files.push(filePath);
                success({ data: new ArrayBuffer(4) });
            }
        })
    });
    const audio = new AudioManager();
    audio.setChannels({ effects: false });
    const state = {
        phase: 'archive', ui: {}, levelIndex: 12,
        archive: { region: 2, study: { tale: true } }
    };
    const sync = () => Main.prototype.syncAudioTheme.call({ gameState: state, audioManager: audio });
    sync();
    audio.unlock();
    return { audio, state, files, sync };
}

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it('《留座》六句循环，先答再问，双声木响首尾呼应，翻回高层也不移调', () => {
    const phrases = scoreFor('tale');
    expect(phrases).toHaveLength(6);
    expect(phrases.length * PHRASE_STEPS * THEMES.tale.stepMs).toBe(81600);
    expect([0, 3, 6].map(step => scoreStep('tale', step).qin)).toEqual([392, 349.23, 293.66]);
    const knocks = [];
    for (let beat = 0; beat < 192; beat++) {
        const note = scoreStep('tale', beat);
        expect(scoreStep('tale', beat + 192, 3)).toEqual(note);
        expect([note.bass, note.qin, note.xiao, note.bell].every(Number.isFinite)).toBe(true);
        if (note.pulse === '+') knocks.push(beat);
        else expect(note.pulse).toBe('.');
    }
    expect(knocks).toEqual([8, 9, 80, 81, 168, 169]);
});

it('只在故人篇阅读时奏《留座》，翻篇共用节拍，不取鼓锣或额外录音', async () => {
    const { state, audio, files, sync } = reading();
    expect(audio.currentTheme).toBe('tale');
    await vi.advanceTimersByTimeAsync(425 * 12);
    state.archive.study = { tale: true, page: 7 };
    sync();
    sync();
    expect(audio._step).toBe(13);
    expect(vi.getTimerCount()).toBe(1);
    expect(files.sort()).toEqual([
        'assets/audio/bamboo.mp3', 'assets/audio/zheng-high.mp3', 'assets/audio/zheng-low.mp3'
    ]);
    state.ui.dialog = { kind: 'readings' };
    sync();
    expect(audio.currentTheme).toBe('reading');
    state.ui.dialog = null;
    state.archive.study = { page: 2 };
    sync();
    expect(audio.currentTheme).toBe('reading');
    state.archive.study.tale = true;
    state.phase = 'story';
    sync();
    expect(audio.currentTheme).toBe('reading');
    audio.setHidden(true);
});

it('很快进入战场也不重复开头，八次短读保留各小节和战场所在地配乐', () => {
    const { state, audio, sync } = reading();
    const bars = [];
    for (let i = 0; i < 8; i++) {
        bars.push(audio._step - 1);
        vi.advanceTimersByTime(i === 0 ? 180 : 425 * 5);
        Object.assign(state, { phase: 'energy', riddle: { kind: 'escort' } });
        sync();
        expect(audio.currentTheme).toBe('explore');
        expect(audio._playingPhrases).toBe(scoreFor('explore', 2, 'escort'));
        vi.advanceTimersByTime(800);
        Object.assign(state, { phase: 'archive', riddle: null });
        sync();
        expect(audio._playingPhrases).toBe(scoreFor('tale'));
        expect(vi.getTimerCount()).toBe(1);
    }
    expect(bars).toEqual([0, 8, 16, 24, 32, 40, 48, 56]);
    audio.setHidden(true);
});

it('静音不消耗故人篇乐句，回前台续拍且不重复加载', () => {
    const { state, audio, files, sync } = reading();
    expect(audio.currentTheme).toBe('tale');
    audio.setHidden(true);
    vi.advanceTimersByTime(5000);
    expect(audio._step).toBe(1);
    audio.setHidden(false);
    expect(audio._step).toBe(2);
    audio.setChannels({ music: false });
    vi.advanceTimersByTime(5000);
    expect(audio._step).toBe(2);
    state.phase = 'energy';
    sync();
    state.phase = 'archive';
    sync();
    expect(audio._step).toBe(8);
    audio.setChannels({ music: true });
    expect(audio._step).toBe(9);
    expect(files).toHaveLength(3);
    audio.setHidden(true);
});
