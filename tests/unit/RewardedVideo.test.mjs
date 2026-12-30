// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { RewardedVideo } from '../../js/RewardedVideo.js';

function mockAd() {
    const ad = {
        load: vi.fn().mockResolvedValue(undefined),
        show: vi.fn().mockResolvedValue(undefined),
        onError: vi.fn(),
        onClose: vi.fn(),
        offError: vi.fn(),
        offClose: vi.fn(),
        destroy: vi.fn()
    };
    vi.stubGlobal('wx', { createCanvas: vi.fn(), createRewardedVideoAd: vi.fn(() => ad) });
    return ad;
}

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it('未配置、微信网页和缺少激励接口时不发起广告请求', async () => {
    const createRewardedVideoAd = vi.fn();
    const video = new RewardedVideo('unit');
    for (const api of [undefined, { createRewardedVideoAd }, { createCanvas: vi.fn() }]) {
        vi.stubGlobal('wx', api);
        expect(video.available).toBe(false);
        expect(await video.show()).toBe('unavailable');
    }
    vi.stubGlobal('wx', { createCanvas: vi.fn(), createRewardedVideoAd });
    expect(new RewardedVideo('  ').available).toBe(false);
    expect(await new RewardedVideo().show()).toBe('unavailable');
    expect(createRewardedVideoAd).not.toHaveBeenCalled();
});

it.each([
    [{ isEnded: true }, 'completed'],
    [{ isEnded: false }, 'cancelled'],
    [{ isEnded: true, useFallbackSharePage: true }, 'cancelled'],
    [undefined, 'cancelled']
])('仅明确看完视频才发奖励，忽略重复回调 %j', async (result, expected) => {
    const ad = mockAd();
    const video = new RewardedVideo('unit');
    expect(video.available).toBe(true);
    expect(wx.createRewardedVideoAd).not.toHaveBeenCalled();
    const pending = video.show();
    await new Promise(resolve => setImmediate(resolve));
    expect(await new RewardedVideo('other').show()).toBe('unavailable');
    expect(wx.createRewardedVideoAd).toHaveBeenCalledTimes(1);
    expect(wx.createRewardedVideoAd).toHaveBeenCalledWith({
        adUnitId: 'unit', multiton: true, disableFallbackSharePage: true
    });
    expect(ad.show).toHaveBeenCalledTimes(1);
    const close = ad.onClose.mock.calls[0][0];
    const fail = ad.onError.mock.calls[0][0];
    close(result);
    close({ isEnded: true });
    fail();
    expect(await pending).toBe(expected);
    expect(ad.offClose).toHaveBeenCalledWith(close);
    expect(ad.offError).toHaveBeenCalledWith(fail);
    expect(ad.destroy).toHaveBeenCalledTimes(1);
});

it('创建异常、加载拒绝和展示拒绝均可恢复', async () => {
    const ad = mockAd();
    const video = new RewardedVideo('unit');
    wx.createRewardedVideoAd.mockImplementationOnce(() => { throw new Error(); });
    expect(await video.show()).toBe('unavailable');
    ad.load.mockRejectedValueOnce(new Error());
    expect(await video.show()).toBe('unavailable');
    expect(ad.show).not.toHaveBeenCalled();
    ad.show.mockRejectedValueOnce(new Error());
    expect(await video.show()).toBe('unavailable');
    expect(ad.destroy).toHaveBeenCalledTimes(2);
});

it('加载超时后迟到的成功与关闭事件不会播放或污染下一次请求', async () => {
    vi.useFakeTimers();
    const ad = mockAd();
    let loaded;
    ad.load.mockReturnValueOnce(new Promise(resolve => { loaded = resolve; }));
    const video = new RewardedVideo('unit');
    const pending = video.show();
    const stale = ad.onClose.mock.calls[0][0];
    await vi.runAllTimersAsync();
    expect(await pending).toBe('unavailable');
    loaded();
    await vi.advanceTimersByTimeAsync(0);
    expect(ad.show).not.toHaveBeenCalled();

    const next = video.show();
    await vi.advanceTimersByTimeAsync(0);
    stale({ isEnded: true });
    ad.onError.mock.calls[1][0]();
    expect(await next).toBe('unavailable');
    expect(vi.getTimerCount()).toBe(0);
});

it('展示成功仍须等待关闭，超时后释放播放通道', async () => {
    vi.useFakeTimers();
    const ad = mockAd();
    const video = new RewardedVideo('unit');
    const pending = video.show();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(30000);
    expect(await video.show()).toBe('unavailable');
    expect(ad.destroy).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(await pending).toBe('unavailable');
    expect(ad.destroy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
});

it('加载耗时 14 秒后，原生展示仍有独立的等待时间', async () => {
    vi.useFakeTimers();
    const ad = mockAd();
    ad.load.mockImplementationOnce(() => new Promise(resolve => setTimeout(resolve, 14000)));
    ad.show.mockImplementationOnce(() => new Promise(resolve => setTimeout(resolve, 1500)));
    const pending = new RewardedVideo('unit').show();
    await vi.advanceTimersByTimeAsync(30000);
    ad.onClose.mock.calls[0][0]({ isEnded: true });
    expect(await pending).toBe('completed');
    expect(ad.destroy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
});

it('切到后台撤销加载，回到前台后即使旧加载成功也不会擅自播放', async () => {
    vi.useFakeTimers();
    const ad = mockAd();
    const video = new RewardedVideo('unit');
    video.setHidden(true);
    expect(await video.show()).toBe('cancelled');
    expect(wx.createRewardedVideoAd).not.toHaveBeenCalled();
    video.setHidden(false);
    let loaded;
    ad.load.mockImplementationOnce(() => new Promise(resolve => { loaded = resolve; }));
    const pending = video.show();
    video.setHidden(true);
    expect(await pending).toBe('cancelled');
    video.setHidden(false);
    loaded();
    await vi.advanceTimersByTimeAsync(0);
    expect(ad.show).not.toHaveBeenCalled();
    expect(ad.destroy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
});

it.each(['show', 'close'])('等待 %s 时后台时长不吃掉超时额度，先于回前台的完整观看只发一次', async stage => {
    vi.useFakeTimers();
    const ad = mockAd();
    const video = new RewardedVideo('unit');
    video.setHidden(false);
    if (stage === 'show') ad.show.mockReturnValueOnce(new Promise(() => {}));
    const pending = video.show();
    await vi.advanceTimersByTimeAsync(1000);
    video.setHidden(true);
    await vi.advanceTimersByTimeAsync(240000);
    const close = ad.onClose.mock.calls[0][0];
    close({ isEnded: true });
    video.setHidden(false);
    close({ isEnded: false });
    expect(await pending).toBe('completed');
    expect(ad.destroy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
});

it('后台期间展示成功，回到前台仍等关闭，反复切换只累计前台等待时间', async () => {
    vi.useFakeTimers();
    const ad = mockAd();
    const video = new RewardedVideo('unit');
    video.setHidden(false);
    ad.show.mockImplementationOnce(() => {
        video.setHidden(true);
        return Promise.resolve();
    });
    const pending = video.show();
    await vi.advanceTimersByTimeAsync(300000);
    video.setHidden(false);
    await vi.advanceTimersByTimeAsync(175000);
    video.setHidden(true);
    await vi.advanceTimersByTimeAsync(20000);
    video.setHidden(false);
    video.setHidden(false);
    await vi.advanceTimersByTimeAsync(4999);
    expect(ad.destroy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toBe('unavailable');
    expect(ad.destroy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
});

it('只能主动取消仍在加载的请求，旧加载完成不影响新请求', async () => {
    vi.useFakeTimers();
    const ad = mockAd();
    const video = new RewardedVideo('unit');
    expect(video.loading).toBe(false);
    let loaded;
    ad.load.mockImplementationOnce(() => new Promise(resolve => { loaded = resolve; }));
    const first = video.show();
    expect(video.loading).toBe(true);
    expect(video.cancelLoading()).toBe(true);
    expect(video.loading).toBe(false);
    expect(video.cancelLoading()).toBe(false);
    expect(await first).toBe('cancelled');

    const second = video.show();
    loaded();
    await vi.advanceTimersByTimeAsync(0);
    expect(video.loading).toBe(false);
    expect(video.cancelLoading()).toBe(false);
    expect(ad.show).toHaveBeenCalledTimes(1);
    ad.onClose.mock.calls[1][0]({ isEnded: true });
    expect(await second).toBe('completed');
    expect(vi.getTimerCount()).toBe(0);
});

it('展示成功且回到前台 8 秒后才可放弃结果，晚到的关闭事件不能给下一次请求领奖', async () => {
    vi.useFakeTimers();
    const ad = mockAd();
    const video = new RewardedVideo('unit');
    const pending = video.show();
    const stale = ad.onClose.mock.calls[0][0];
    await vi.advanceTimersByTimeAsync(20000);
    expect(video.abandonWait()).toBe(false);
    video.setHidden(true);
    await vi.advanceTimersByTimeAsync(300000);
    expect(video.abandonWait()).toBe(false);
    video.setHidden(false);
    await vi.advanceTimersByTimeAsync(7999);
    expect(video.abandonWait()).toBe(false);
    video.setHidden(true);
    video.setHidden(false);
    await vi.advanceTimersByTimeAsync(7999);
    expect(video.abandonWait()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(video.abandonWait()).toBe(true);
    expect(await pending).toBe('cancelled');
    expect(ad.destroy).toHaveBeenCalledTimes(1);
    const second = video.show();
    await vi.advanceTimersByTimeAsync(0);
    stale({ isEnded: true });
    ad.onClose.mock.calls[1][0]({ isEnded: false });
    expect(await second).toBe('cancelled');
    expect(vi.getTimerCount()).toBe(0);
});

it('先回到前台后才确认已展示，仍给足等待时间，未主动放弃时完整回调有效', async () => {
    vi.useFakeTimers();
    const ad = mockAd();
    const video = new RewardedVideo('unit');
    let shown;
    ad.show.mockReturnValueOnce(new Promise(resolve => { shown = resolve; }));
    const pending = video.show();
    await vi.advanceTimersByTimeAsync(0);
    video.setHidden(true);
    video.setHidden(false);
    await vi.advanceTimersByTimeAsync(9000);
    expect(video.canAbandonWait).toBe(false);
    shown();
    await vi.advanceTimersByTimeAsync(7999);
    expect(video.canAbandonWait).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(video.canAbandonWait).toBe(true);
    ad.onClose.mock.calls[0][0]({ isEnded: true });
    expect(video.abandonWait()).toBe(false);
    expect(await pending).toBe('completed');
});

it.each([false, true])('始终在前台且没有关闭通知，等满一分钟可自愿放弃，继续等 %s', async keepWaiting => {
    vi.useFakeTimers();
    const ad = mockAd();
    const video = new RewardedVideo('unit');
    const pending = video.show();
    const onClose = ad.onClose.mock.calls[0][0];
    await vi.advanceTimersByTimeAsync(59999);
    expect(video.canAbandonWait).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const offered = video.canAbandonWait;
    const abandoned = !keepWaiting && video.abandonWait();
    onClose({ isEnded: true });
    expect(offered).toBe(true);
    expect(abandoned).toBe(!keepWaiting);
    expect(await pending).toBe(keepWaiting ? 'completed' : 'cancelled');
    expect(vi.getTimerCount()).toBe(0);
});
