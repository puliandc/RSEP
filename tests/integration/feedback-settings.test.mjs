// @vitest-environment node
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { drawHelpModal } from '../../js/render/ScreenOverlays.js';

class TestGame extends Main {
    loop() {}
    loadUiImage() {}
    loadSprites() {}
    loadTiles() {}
}

const key = 'rsep:v1:rsep_feedback_v1';
let store;
let game;
let state;
let panel;
let vibrate;

function boot() {
    game = new TestGame();
    state = game.gameState;
    panel = state.ui.layout.helpModal;
    vi.spyOn(game.audioManager, 'play').mockImplementation(() => {});
}

function tap({ x, y, w, h }) {
    game.onPointerDown(x + w / 2, y + h / 2);
}

function enterSettings() {
    game.setHelp(true);
    tap(panel.settingsTab);
    expect(state.ui.helpTab).toBe('settings');
}

function row(key) {
    return panel.feedbackRows.find(item => item.key === key);
}

function render() {
    const labels = [];
    const ctx = new Proxy({ fillText: text => labels.push(text) }, {
        get(obj, key) { return obj[key] ?? (() => {}); }
    });
    drawHelpModal({ ctx, state }, panel);
    return labels;
}

beforeEach(() => {
    store = new Map();
    vibrate = vi.fn();
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: k => store.get(k), setStorageSync: (k, v) => store.set(k, v),
        vibrateShort: vibrate
    });
    boot();
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('声音与触感', () => {
    it('整行命中，静音再开声、重新进入游戏均保留分项', () => {
        expect(state.feedback).toMatchObject({ music: true, effects: true, shake: true, haptics: false });
        enterSettings();
        expect(render()).toContain('手机振动');
        expect(panel.feedbackRows).toHaveLength(5);
        for (const rect of panel.feedbackRows) {
            expect(rect.y + rect.h).toBeLessThan(panel.closeBtn.y);
            expect(game.getTouchTarget(rect.x + 1, rect.y + 1)).toBe('setting:' + rect.key);
            expect(game.getTouchTarget(rect.x + rect.w - 1, rect.y + rect.h - 1)).toBe('setting:' + rect.key);
            expect(game.getTouchTarget(rect.x + 1, rect.y + rect.h + 2)).toBeNull();
        }
        tap(row('music'));
        tap(row('shake'));
        tap(row('master'));
        expect(state.audioMuted).toBe(true);
        tap(panel.closeBtn);
        tap(state.ui.layout.titleScreen.audioBtn);
        expect(game.audioManager).toMatchObject({ muted: false, musicEnabled: false, effectsEnabled: true });
        expect(store.get(key)).toBe('0100');
        boot();
        expect(state.feedback).toMatchObject({ music: false, effects: true, shake: false, haptics: false });
        expect(game.audioManager).toMatchObject({ musicEnabled: false, effectsEnabled: true });
    });

    it('两路都关时卷首显示静音，点一次可开声', () => {
        enterSettings();
        tap(row('music'));
        tap(row('effects'));
        expect(state.audioMuted).toBe(true);
        expect(render()).toContain('开声将同时恢复音乐和音效');
        tap(panel.closeBtn);
        tap(state.ui.layout.titleScreen.audioBtn);
        expect(state.audioMuted).toBe(false);
        expect(game.audioManager).toMatchObject({ musicEnabled: true, effectsEnabled: true });
        expect(store.get(key)).toBe('1110');
    });

    it('可用设备主动开启才振动，节制连续触发，静音不关闭触感，移动与后台无振动', () => {
        const emit = name => game.eventBus.emit('AUDIO_SFX', { name });
        const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
        emit('dice_assign');
        expect(vibrate).not.toHaveBeenCalled();
        enterSettings();
        tap(row('master'));
        tap(row('haptics'));
        expect(vibrate).toHaveBeenCalledOnce();
        expect(store.get(key)).toBe('1111');
        tap(panel.closeBtn);
        emit('dice_swap');
        clock.mockReturnValue(1200);
        emit('step');
        emit('monster_kill');
        expect(vibrate).toHaveBeenCalledTimes(2);
        expect(vibrate).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'medium' }));
        game.setHidden(true);
        clock.mockReturnValue(1450);
        emit('player_hit');
        expect(vibrate).toHaveBeenCalledTimes(2);
        game.setHidden(false);
        vibrate.mockImplementationOnce(() => { throw Error('device disabled'); });
        expect(() => emit('monster_hit')).not.toThrow();
        expect(vibrate).toHaveBeenCalledTimes(3);
        clock.mockReturnValue(1600);
        vibrate.mockRejectedValueOnce(Error('no motor'));
        emit('dice_assign');
        expect(vibrate).toHaveBeenCalledTimes(4);
    });

    it('未知格式不开振动，缺少接口不显示无效按钮，测试模式只改内存', () => {
        store.set(key, '1111x');
        delete wx.vibrateShort;
        boot();
        expect(state.feedback.haptics).toBe(false);
        expect(row('haptics')).toBeUndefined();
        state.debug = true;
        enterSettings();
        expect(render()).not.toContain('手机振动');
        tap(row('effects'));
        tap(row('master'));
        expect([...store.entries()]).toEqual([[key, '1111x']]);
        expect(render()).toContain('试玩设置仅在本页生效');
    });

    it('存设置失败有提示，不影响战斗进度；切到其他标签不得穿透', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        wx.setStorageSync = () => { throw Error('full'); };
        enterSettings();
        tap(row('shake'));
        expect(render()).toContain('本机写入失败 · 新设置仅本次生效');
        expect(state.checkpointSaved).toBe(true);
        tap(panel.rulesTab);
        tap(row('shake'));
        expect(state.feedback.shake).toBe(false);
        expect(state.ui.helpTab).toBe('rules');
    });

    it('练习中暂停、切到设置并返回后保留原局，网页版键盘顺序一致', () => {
        game.startPractice();
        const practice = state.practice;
        const roll = state.energyDice;
        game.setHelp(true);
        function press(key) { game.handleKeyDown({ key, preventDefault() {} }); }
        press('ArrowLeft');
        expect(state.ui.helpTab).toBe('settings');
        press('3');
        expect(state.feedback.effects).toBe(false);
        press('Escape');
        expect(state.ui.showHelpModal).toBe(false);
        expect(state.practice).toBe(practice);
        expect(state.energyDice).toBe(roll);
    });
});
