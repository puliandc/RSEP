// 微信内的普通网页也可能暴露 wx，只有小游戏才提供主画布接口。
export function isWeChatGame() {
    return typeof wx !== 'undefined' && wx != null && typeof wx.createCanvas === 'function';
}

export function createImage() {
    if (!isWeChatGame()) return new Image();
    if (typeof wx.createImage !== 'function') throw new Error('wx.createImage unavailable');
    return wx.createImage();
}

// 保留浏览器存储格式。小游戏使用专属前缀，仅写本项目拥有的键。
const WX_PREFIX = 'rsep:v1:';

function getValue(key) {
    return isWeChatGame() ? wx.getStorageSync(WX_PREFIX + key) : localStorage.getItem(key);
}

export function readValue(key) {
    try {
        return getValue(key);
    } catch {
        return null;
    }
}

// 每个游戏实例按键保留上次成功读写的原文。不要用过滤、迁移或改动后的对象作比较。
const observations = new WeakMap();

function remember(state, key, raw) {
    if (!state) return;
    if (!observations.has(state)) observations.set(state, new Map());
    observations.get(state).set(key, raw);
}

export function observedSave(state, key) {
    return observations.get(state)?.get(key) ?? null;
}

// 微信空键、网页空键和精简接口的清档占位符统一为 null。仅在读取异常时返回 undefined。
function readRaw(key) {
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const raw = getValue(key);
            return raw == null || raw === '' ? null : raw;
        } catch {}
    }
}

// 进度读取必须区分空档和读失败。保护状态跟随本次游戏和具体存档，只有主动重读才更新。
export function readSave(key, state, errorField, validate) {
    const raw = readRaw(key);
    function result(value, error = null) {
        // 重读失败时仍有两份进度，不能把已包含历史的这一份误判为新建临时进度。
        if (state && (!error || state[errorField] !== 'changed')) state[errorField] = error;
        if (!error) remember(state, key, raw);
        return value;
    }
    if (raw === undefined) return result(null, 'unavailable');
    if (raw === null) return result(null);
    if (typeof raw !== 'string') return result(null, 'invalid');
    try {
        const data = JSON.parse(raw);
        if (!data || typeof data !== 'object' || Array.isArray(data)) return result(null, 'invalid');
        if (data.version > 1) return result(null, 'newer');
        // 案册可展示部分有效条目，但不能将残缺的读档当作一次成功读取。
        let issue = null;
        const checked = validate(data, (reason = 'invalid') => {
            if (issue !== 'newer') issue = reason;
        });
        return checked == null ? result(null, issue || 'invalid') : result(checked, issue);
    } catch {
        return result(null, 'invalid');
    }
}

// 激励视频在请求和展示前也用同一个检查，尽量在玩家花时间之前发现冲突。
export function matchesSave(key, state, errorField) {
    if (state?.[errorField]) return false;
    if (observations.get(state)?.has(key)) {
        const current = readRaw(key);
        // 校验暂时失败只需重存。若已经变更，则必须由玩家决定何时重读。
        if (current === undefined) return false;
        if (current !== observedSave(state, key)) {
            state[errorField] = 'changed';
            return false;
        }
    }
    return true;
}

export function writeSave(key, state, errorField, raw) {
    if (!matchesSave(key, state, errorField)) return false;
    const ok = raw === null ? removeValue(key) : writeValue(key, raw);
    if (ok) remember(state, key, raw);
    return ok;
}

export function writeValue(key, value) {
    try {
        if (isWeChatGame()) {
            wx.setStorageSync(WX_PREFIX + key, value);
        } else {
            localStorage.setItem(key, value);
        }
        return true;
    } catch (error) {
        console.warn('[RSEP] 未能写入本地存储', key);
        return false;
    }
}

export function removeValue(key) {
    try {
        // 只有精简接口缺少删除方法时才用空值。真实删除失败需保留原文和重试机会。
        if (isWeChatGame()) {
            if (typeof wx.removeStorageSync !== 'function') return writeValue(key, '');
            wx.removeStorageSync(WX_PREFIX + key);
        } else {
            if (typeof localStorage.removeItem !== 'function') return writeValue(key, '');
            localStorage.removeItem(key);
        }
        return true;
    } catch {
        return false;
    }
}
