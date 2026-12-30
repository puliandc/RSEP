// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { AudioManager } from '../../js/AudioManager.js';

function boss() {
    vi.useFakeTimers();
    const reads = [];
    const pending = [];
    const context = {
        state: 'running', currentTime: 0, sampleRate: 22050,
        createGain: () => ({ gain: {}, connect() {} }),
        createBuffer: (_, n) => ({ getChannelData: () => new Float32Array(n) }),
        createBufferSource: () => ({ connect() {}, start() {}, stop() {}, playbackRate: { value: 1 } }),
        decodeAudioData: (data, done) => pending.push(() => done({ length: data.byteLength }))
    };
    vi.stubGlobal('wx', {
        createCanvas() {}, getStorageSync: () => '',
        createWebAudioContext: () => context,
        getFileSystemManager: () => ({ readFile: request => reads.push(request) })
    });
    const audio = new AudioManager();
    audio.setTheme('boss', 12);
    audio.unlock();
    const deliver = async (size = 8) => {
        for (const file of reads.splice(0)) file.success({ data: new ArrayBuffer(size) });
        await vi.advanceTimersByTimeAsync(0);
    };
    return { audio, reads, pending, deliver };
}

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it('告警后旧文件即使在前台回来后交付也不解码，八段只由新请求各解一次', async () => {
    const { audio, reads, pending, deliver } = boss();
    const stale = reads.splice(0);
    expect(stale).toHaveLength(8);
    audio.setHidden(true);
    audio.releaseCache();
    for (const file of stale.splice(0, 4)) file.success({ data: new ArrayBuffer(1) });
    await vi.advanceTimersByTimeAsync(0);
    expect(pending).toHaveLength(0);
    audio.setHidden(false);
    expect(new Set(reads.map(file => file.filePath)).size).toBe(8);
    for (const file of stale) file.success({ data: new ArrayBuffer(1) });
    await deliver();
    expect(pending).toHaveLength(8);
    pending.forEach(finish => finish());
    await vi.advanceTimersByTimeAsync(0);
    expect(audio._recordings.get('dice_roll').length).toBe(8);
    expect(audio._scoreNotes.get('gong').length).toBe(8);
    audio.setHidden(true);
});

it('已进入解码的录音不能回填已释放的批次，仍在读文件的落款不补播', async () => {
    const { audio, reads, pending, deliver } = boss();
    const recordings = audio._recordings;
    const notes = audio._scoreNotes;
    await deliver();
    expect(pending).toHaveLength(8);
    audio.play('lamp_lit');
    expect(reads.map(item => item.filePath)).toEqual(['assets/audio/lamp-lit.mp3']);
    const live = [...audio._sources];
    audio.releaseCache();
    pending.forEach(finish => finish());
    await deliver();
    await vi.advanceTimersByTimeAsync(90);
    expect(pending).toHaveLength(8);
    expect(recordings.size + notes.size).toBe(0);
    expect([...audio._sources]).toEqual(live);
    audio.setHidden(true);
});

it('没有告警的正常前后台复用同批请求，不额外加载', async () => {
    const { audio, pending, reads, deliver } = boss();
    audio.setHidden(true);
    await deliver();
    pending.forEach(finish => finish());
    await vi.advanceTimersByTimeAsync(0);
    audio.setHidden(false);
    expect(pending).toHaveLength(8);
    expect(reads).toHaveLength(0);
    expect(audio._scoreNotes.get('low').length).toBe(8);
    audio.setHidden(true);
});
