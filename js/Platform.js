// 微信内的普通网页也可能暴露 wx，只有小游戏才提供主画布接口。
export function isWeChatGame() {
    return typeof wx !== 'undefined' && wx != null && typeof wx.createCanvas === 'function';
}

export function createImage() {
    if (typeof wx !== 'undefined' && wx != null && typeof wx.createImage === 'function') {
        return wx.createImage();
    }
    return new Image();
}

// 保留浏览器存储格式。小游戏使用专属前缀，仅写本项目拥有的键。
const WX_PREFIX = 'rsep:v1:';

export function readValue(key) {
    try {
        if (isWeChatGame()) {
            return wx.getStorageSync(WX_PREFIX + key);
        }
        return localStorage.getItem(key);
    } catch (error) {
        return null;
    }
}

export function writeValue(key, value) {
    try {
        if (isWeChatGame()) {
            wx.setStorageSync(WX_PREFIX + key, value);
        } else {
            localStorage.setItem(key, value);
        }
    } catch (error) {
        console.warn('[RSEP] 未能保存本地设置或战绩', key);
    }
}
