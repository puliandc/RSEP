import { isWeChatGame, readValue, writeValue } from './Platform.js';

const KEY = 'rsep_feedback_v1';
const preferences = ['music', 'effects', 'shake', 'haptics'];
const impacts = {
    dice_assign: 'light', dice_swap: 'light', monster_hit: 'light',
    monster_kill: 'medium', player_hit: 'medium'
};
const PULSE_GAP_MS = 110;

export function readFeedback() {
    const raw = readValue(KEY);
    const values = typeof raw === 'string' && /^[01]{4}$/.test(raw) ? raw : '1110';
    const result = { canVibrate: isWeChatGame() && typeof wx.vibrateShort === 'function' };
    preferences.forEach((key, i) => { result[key] = values[i] === '1'; });
    return result;
}

function saveFeedback(state) {
    const raw = preferences.map(key => state.feedback[key] ? '1' : '0').join('');
    state.feedbackUnsaved = !state.debug && !writeValue(KEY, raw);
}

export function feedbackRows(feedback, x, y) {
    const fields = ['master', ...preferences.filter(key => key !== 'haptics' || feedback?.canVibrate)];
    const step = Math.floor(720 / fields.length);
    return fields.map((key, i) => ({ key, x, y: y + i * step, w: 624, h: step - 18 }));
}

export function applyFeedback(state, audio) {
    audio.setChannels(state.feedback);
    state.audioMuted = audio.muted || (!state.feedback.music && !state.feedback.effects);
}

// 快捷静音保留两路选择。若两路都关，快捷开声一次就能恢复声音。
export function toggleFeedback(state, audio, key) {
    const settings = state.feedback || readFeedback();
    if (key === 'master' && (settings.music || settings.effects)) {
        audio.toggleMute(!state.debug);
    } else {
        if (key === 'master') {
            settings.music = settings.effects = true;
        } else {
            if (!preferences.includes(key) || (key === 'haptics' && !settings.canVibrate)) return;
            settings[key] = !settings[key];
        }
        saveFeedback(state);
        if (key === 'haptics' && settings.haptics) vibrate(state, 'dice_assign');
        audio.setChannels(settings);
        if (key === 'master' && audio.muted) audio.toggleMute(!state.debug);
        else audio.play('click');
    }
    state.audioMuted = audio.muted || (!settings.music && !settings.effects);
    state.muteUnsaved = audio.muteUnsaved;
}

export function vibrate(state, event) {
    if (!state.feedback?.haptics || !state.feedback.canVibrate || !impacts[event]) return;
    const now = Date.now();
    if (now >= state.lastPulseAt && now - state.lastPulseAt < PULSE_GAP_MS) return;
    state.lastPulseAt = now;
    // 设备可能禁用触感，也可能只有回调形式。反馈失败不应打断战斗或播放。
    try {
        wx.vibrateShort({ type: impacts[event], fail() {} })?.catch?.(() => {});
    } catch {}
}
