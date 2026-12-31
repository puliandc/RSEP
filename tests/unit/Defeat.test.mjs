// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { CLASS_SPRITE_MAP } from '../../js/AssetManifests.js';
import { AnimationManager } from '../../js/AnimationManager.js';
import { playAttackPose } from '../../js/BattleFeedback.js';
import { defeatPlaying } from '../../js/Defeat.js';
import { SpriteAnimationManager } from '../../js/SpriteAnimationManager.js';
import { Renderer } from '../../js/render/Renderer.js';

afterEach(() => vi.restoreAllMocks());

function scene(role = 'swordMaster') {
    const now = vi.spyOn(Date, 'now').mockReturnValue(0);
    const ctx = new Proxy({
        drawImage: vi.fn(), fillText: vi.fn(), scale: vi.fn(), fillRect: vi.fn()
    }, { get: (target, key) => target[key] ?? (() => {}) });
    const sprites = new SpriteAnimationManager();
    const spriteId = CLASS_SPRITE_MAP[role];
    const hit = Array.from({ length: 4 }, (_, index) => ({ index }));
    sprites.spriteCache.set(spriteId, new Map([
        ['hit', hit], ['idle', [{}]], ['attack', [{}]], ['move', [{}]]
    ]));
    const endGame = {
        panel: { x: 45, y: 367, w: 660, h: 600 },
        retryBtn: { x: 65, y: 829, w: 300, h: 104 },
        menuBtn: { x: 385, y: 829, w: 300, h: 104 }
    };
    const player = { class: role, spriteId, x: 2, y: 3, facingLeft: true, hp: 0 };
    const art = { width: 800, height: 450 };
    const state = {
        phase: 'game_over', player, monsters: [], grid: { rows: 6, cols: 6 }, levelIndex: 1,
        spriteAnimationManager: sprites, animationManager: new AnimationManager(),
        ui: { defeatAt: 0, layout: { endGame } },
        imageLoader: { getSingleImage: key => key === 'banner_gameover' ? art : null }
    };
    const view = new Renderer({ getContext: () => ctx }, state, 1, 750, 1334);
    view.drawBoard = view.drawUI = view.drawDynamicExitGlow = view.drawReachableTiles = () => {};
    return { state, player, view, sprites, ctx, hit, now, art };
}

it('出剑后待机、行走、受击和纵向攻击均沿用朝向，妖物出手不改变主角方向', () => {
    const { state, player, view, sprites, ctx } = scene();
    state.phase = 'adventurer';
    player.hp = 1;
    player.facingLeft = false;
    playAttackPose(state, player, { x: 1 });
    expect(player.facingLeft).toBe(true);
    playAttackPose(state, { x: 1, id: 'enemy', spriteId: 'giant-scorpion' }, player);
    playAttackPose(state, player, { x: 2, y: 4 });
    expect(sprites.animations.get('player').mirror).toBe(true);
    for (const pose of ['idle', 'move', 'hit']) {
        sprites.playAnimation('player', player.spriteId, pose);
        view.drawPlayer();
    }
    expect(ctx.scale.mock.calls).toEqual([[-1, 1], [-1, 1], [-1, 1]]);
    playAttackPose(state, player, { x: 4 }, true);
    view.drawPlayer();
    expect(player.facingLeft).toBe(false);
    expect(ctx.scale).toHaveBeenCalledTimes(3);
});

it.each([
    ['swordMaster', 1], ['xingtianWarrior', 3], ['maoshanDaoist', 2], ['geomancer', 3]
])('%s 受击后停在对应跪姿，化墨后不再回到待机', (role, knee) => {
    const { state, view, ctx, hit, now } = scene(role);
    const ink = vi.spyOn(state.animationManager, 'renderInkDissolve');
    view.drawPlayer();
    expect(ctx.drawImage.mock.calls[0][0]).toBe(hit[0]);
    now.mockReturnValue(650);
    view.drawPlayer();
    expect(ctx.drawImage.mock.calls[1][0]).toBe(hit[knee]);
    expect(ctx.scale).toHaveBeenCalledWith(-1, 1);
    expect(ink).not.toHaveBeenCalled();
    now.mockReturnValue(1300);
    view.drawPlayer();
    expect(ink).toHaveBeenCalledOnce();
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
    expect(ctx.fillRect).toHaveBeenCalled();
});

it('演出结束才显示整张插画、标题和两个纯文字按钮，恢复战败局不重播', () => {
    const { state, view, ctx, now, art } = scene();
    Object.assign(state, { checkpoint: { hp: 3 }, canRevive: true, canRecoverAtShrine: true });
    now.mockReturnValue(1499);
    view.render();
    expect(ctx.fillText).not.toHaveBeenCalled();
    expect(ctx.drawImage).not.toHaveBeenCalled();
    now.mockReturnValue(1500);
    view.render();
    expect(ctx.drawImage).toHaveBeenCalledWith(art, 65, 451, 620, 349);
    expect(ctx.fillText.mock.calls.map(([label]) => label)).toEqual(['魂困画中', '原地重开本关', '回到游戏开始']);
    state.ui.defeatAt = null;
    expect(defeatPlaying(state, 100)).toBe(false);
});

it('异闻、固定对局、案册和已离开战败页的局都不播放主卷演出', () => {
    const { state } = scene();
    for (const patch of [{ caseId: 1 }, { fixedBattle: true }, { archive: {} }, { phase: 'energy' }]) {
        expect(defeatPlaying({ ...state, ...patch })).toBe(false);
    }
});
