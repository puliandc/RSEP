// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AudioManager } from '../../js/AudioManager.js';
import { THEMES } from '../../js/Score.js';

function context(overrides = {}) {
    return {
        state: 'running', sampleRate: 22050, currentTime: 1, destination: {},
        createGain: () => ({ gain: { value: 0 }, connect() {} }),
        createBuffer: (_, length) => ({ length, getChannelData: () => new Float32Array(length) }),
        createBufferSource: vi.fn(() => ({
            connect() {}, playbackRate: { value: 1 }, start: vi.fn(), stop: vi.fn(), disconnect: vi.fn()
        })),
        resume: vi.fn(function () { this.state = 'running'; }),
        suspend: vi.fn(function () { this.state = 'suspended'; }),
        close: vi.fn(),
        ...overrides
    };
}

function setup(...contexts) {
    const create = vi.fn(() => contexts.shift());
    vi.stubGlobal('wx', {
        createCanvas() {},
        createWebAudioContext: create,
        getStorageSync: () => '',
        getFileSystemManager: () => ({ readFile: ({ success }) => success({ data: new ArrayBuffer(4) }) })
    });
    const audio = new AudioManager();
    audio.setTheme('title');
    return { audio, create };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it('后台关闭后释放声音和等待中的录音，回前台等首次解锁，旧解码不补播', async () => {
    const interval = vi.spyOn(globalThis, 'setInterval');
    const pending = [];
    const old = context({ decodeAudioData: (_, done) => pending.push(done) });
    const fresh = context({ decodeAudioData: async () => ({ length: 42 }) });
    const { audio, create } = setup(old, fresh);
    audio.setTheme('reading');
    audio.play('lamp_lit');
    await vi.advanceTimersByTimeAsync(0);
    expect(pending.length).toBe(7);
    audio.setHidden(true);
    old.state = 'closed';
    audio.setHidden(false);
    audio.setHidden(false);
    expect(create).toHaveBeenCalledOnce();
    expect(old.close).not.toHaveBeenCalled();
    expect(old.resume).not.toHaveBeenCalled();
    expect(audio.ctx).toBeNull();
    expect(audio.masterGain).toBeNull();
    expect(audio._recordings).toBeNull();
    expect(audio._scoreNotes).toBeNull();
    expect(audio._sources.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    audio.unlock();
    await vi.advanceTimersByTimeAsync(0);
    expect(audio.ctx).toBe(fresh);
    expect(audio.currentTheme).toBe('reading');
    const before = fresh.createBufferSource.mock.calls.length;
    const step = audio._step;
    interval.mock.calls[0][0]();
    expect(audio._step).toBe(step);
    pending.forEach(done => done({ length: 99 }));
    await vi.advanceTimersByTimeAsync(100);
    expect(fresh.createBufferSource).toHaveBeenCalledTimes(before);
    expect(audio._recordings.get('dice_roll').length).toBe(42);
    expect(audio._scoreNotes.get('low').length).toBe(42);
    expect(audio._recordings.has('lamp_lit')).toBe(false);
    expect(vi.getTimerCount()).toBe(1);
});

it('总静音下遇到关闭先释放，解除静音才重建，关闭的音效通道保持关闭', () => {
    const old = context();
    const fresh = context();
    const { audio, create } = setup(old, fresh);
    audio.setChannels({ effects: false });
    audio.unlock();
    audio.toggleMute(false);
    audio.setHidden(true);
    old.state = 'closed';
    audio.setHidden(false);
    audio.play('click');
    expect(audio.ctx).toBeNull();
    expect(create).toHaveBeenCalledOnce();
    audio.toggleMute(false);
    expect(audio.ctx).toBe(fresh);
    expect(audio.sfxGain.gain.value).toBe(0);
    expect(audio.bgmGain.gain.value).toBeGreaterThan(0);
});

it('旧上下文的 resume 晚到，不替新上下文解锁或补播旧音效', async () => {
    let finishOld, finishNew;
    const old = context({ state: 'suspended', resume: () => new Promise(done => { finishOld = done; }) });
    const fresh = context({ state: 'suspended', resume: () => new Promise(done => { finishNew = done; }) });
    const { audio, create } = setup(old, fresh);
    audio.setChannels({ music: false });
    audio.play('dice_roll');
    old.state = 'closed';
    audio.play('click');
    finishOld();
    await vi.advanceTimersByTimeAsync(0);
    expect(create).toHaveBeenCalledTimes(2);
    expect(audio._pendingEffect.name).toBe('click');
    expect(fresh.createBufferSource).not.toHaveBeenCalled();
    fresh.state = 'running';
    finishNew();
    await vi.advanceTimersByTimeAsync(0);
    expect(fresh.createBufferSource).toHaveBeenCalledOnce();
    expect(audio.bgmGain.gain.value).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
});

it('伴奏遇到关闭时回收活跃音源，替换对象也关闭则整局不再创建', () => {
    const old = context();
    const broken = context({ state: 'closed' });
    const { audio, create } = setup(old, broken);
    audio.play('click');
    const source = old.createBufferSource.mock.results.at(-1).value;
    old.state = 'closed';
    vi.advanceTimersByTime(THEMES.title.stepMs * 10);
    expect(create).toHaveBeenCalledOnce();
    expect(source.disconnect).toHaveBeenCalledOnce();
    expect(audio._sources.size + audio._musicSources.size + audio._sampleCount).toBe(0);
    expect(audio._instruments.size).toBe(0);
    for (let i = 0; i < 30; i++) {
        audio.setTheme(i % 2 ? 'title' : 'explore');
        audio.play('click');
    }
    expect(create).toHaveBeenCalledTimes(2);
    expect(broken.resume).not.toHaveBeenCalled();
    expect(broken.close).not.toHaveBeenCalled();
    expect(old.close).not.toHaveBeenCalled();
    expect(audio.unavailable).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
});

it.each(['suspended', 'interrupted', undefined])('状态 %s 仍复用原对象，静音时不恢复', state => {
    const ctx = context();
    const { audio, create } = setup(ctx);
    audio.setChannels({ effects: false });
    audio.unlock();
    audio.toggleMute(false);
    ctx.state = state;
    audio.setHidden(true);
    audio.setInterrupted(true);
    audio.setHidden(false);
    audio.setInterrupted(false);
    audio.unlock();
    expect(ctx.resume).not.toHaveBeenCalled();
    expect(audio.masterGain.gain.value).toBe(0);
    audio.toggleMute(false);
    expect(ctx.resume).toHaveBeenCalledOnce();
    expect(audio.ctx).toBe(ctx);
    expect(audio.sfxGain.gain.value).toBe(0);
    expect(create).toHaveBeenCalledOnce();
});
