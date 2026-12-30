import { isWeChatGame } from './Platform.js';

const LOAD_TIMEOUT_MS = 15000;
const SHOW_TIMEOUT_MS = 15000;
const CLOSE_TIMEOUT_MS = 180000;
const RETURN_GRACE_MS = 8000;
const FOREGROUND_GRACE_MS = 60000;

// 复活和重投共用一个播放通道。并发请求不能共享同一次观看的奖励。
let busy = false;

function release(ad, onClose, onError) {
    // 某个清理接口不可用时，仍要释放其余监听和实例。
    try { ad.offClose?.(onClose); } catch {}
    try { ad.offError?.(onError); } catch {}
    try { ad.destroy?.(); } catch {}
}

function play(ad, video, canPlay) {
    return new Promise(resolve => {
        let timer;
        let startedAt;
        let remaining;
        const request = { loading: true, cancel: () => finish('cancelled'), setHidden };
        video.request = request;

        function wait(ms) {
            clearTimeout(timer);
            remaining = ms;
            if (video.hidden) return;
            startedAt = Date.now();
            timer = setTimeout(onError, ms);
        }

        function setHidden(hidden) {
            if (!hidden) {
                request.returnedAt = Date.now();
                return wait(remaining);
            }
            // 加载时离开即取消。调用原生 show 本身也可能触发切后台，
            // 此时只暂停超时计时，继续接收 onClose，无论先回前台还是先关闭。
            if (request.loading) return request.cancel();
            clearTimeout(timer);
            remaining = Math.max(0, remaining - Math.max(0, Date.now() - startedAt));
        }

        function finish(result) {
            if (video.request !== request) return;
            video.request = null;
            clearTimeout(timer);
            release(ad, onClose, onError);
            resolve(result);
        }

        function onError() {
            finish('unavailable');
        }

        function onClose(result) {
            if (request.loading) return;
            const completed = result?.isEnded === true && !result.useFallbackSharePage;
            finish(completed ? 'completed' : 'cancelled');
        }

        async function display() {
            if (video.hidden) return request.cancel();
            wait(LOAD_TIMEOUT_MS);
            ad.onError(onError);
            if (video.request !== request) return;
            ad.onClose(onClose);
            // 微信会自动拉取首条广告。已就绪时 load 直接成功，否则手动拉取。
            await ad.load();
            if (video.request !== request) return;
            if (!canPlay()) return finish('blocked');
            request.loading = false;
            wait(SHOW_TIMEOUT_MS);
            await ad.show();
            // show 成功仅表示已展示。等待关闭事件确认完整观看。
            if (video.request !== request) return;
            request.shownAt = Date.now();
            wait(CLOSE_TIMEOUT_MS);
        }

        display().catch(onError);
    });
}

export class RewardedVideo {
    constructor(adUnitId) {
        this.adUnitId = typeof adUnitId === 'string' ? adUnitId.trim() : '';
        this.hidden = false;
        this.request = null;
    }

    get available() {
        return Boolean(this.adUnitId) && isWeChatGame() && typeof wx.createRewardedVideoAd === 'function';
    }

    get loading() {
        return this.request?.loading === true;
    }

    cancelLoading() {
        if (!this.loading) return false;
        this.request.cancel();
        return true;
    }

    // 回前台的通知可能早于展示成功，也可能一直没有切后台。两种情况都只提供手动退出。
    get canAbandonWait() {
        const request = this.request;
        if (this.hidden || request?.shownAt == null) return false;
        if (request.returnedAt == null) return Date.now() - request.shownAt >= FOREGROUND_GRACE_MS;
        return Date.now() - Math.max(request.shownAt, request.returnedAt) >= RETURN_GRACE_MS;
    }

    abandonWait() {
        if (!this.canAbandonWait) return false;
        this.request.cancel();
        return true;
    }

    setHidden(hidden) {
        if (this.hidden === Boolean(hidden)) return;
        this.hidden = Boolean(hidden);
        this.request?.setHidden(this.hidden);
    }

    async show(canPlay = () => true) {
        if (busy || !this.available) return 'unavailable';
        if (this.hidden) return 'cancelled';
        busy = true;
        try {
            if (!canPlay()) return 'blocked';
            const ad = wx.createRewardedVideoAd({
                adUnitId: this.adUnitId,
                multiton: true,
                disableFallbackSharePage: true
            });
            return await play(ad, this, canPlay);
        } catch {
            return 'unavailable';
        } finally {
            busy = false;
        }
    }
}
