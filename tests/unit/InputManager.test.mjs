// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InputManager, primaryContact, releaseAction } from '../../js/InputManager.js';
import { GameState } from '../../js/GameState.js';
import { GameConfig } from '../../js/GameConfig.js';
import Main from '../../js/main.js';

describe('触点数据解析', () => {
    const first = { identifier: 0, clientX: 0, clientY: 30, x: 15, y: 45 };
    const second = { identifier: 1, x: 20, y: 40 };

    it('保留零坐标和零编号，兼容只有 x/y 的单指数据', () => {
        expect(primaryContact({ touches: [first] }, 'touchstart')).toEqual({ id: 0, x: 0, y: 30 });
        expect(primaryContact({ changedTouches: [{ x: 6, y: 9 }] }, 'touchend'))
            .toMatchObject({ x: 6, y: 9 });
    });

    it('拒绝非主指、多指和有其他手指仍按下的结束数据', () => {
        expect(primaryContact({ changedTouches: [second] }, 'touchend', 0)).toBeNull();
        expect(primaryContact({ touches: [first, second] }, 'touchstart')).toBeNull();
        expect(primaryContact({ changedTouches: [first, second] }, 'touchmove', 0)).toBeNull();
        expect(primaryContact({ touches: [second], changedTouches: [first] }, 'touchend', 0)).toBeNull();
    });

    it('主指编号为零时，变化列表缺少编号仍可从当前触点核对，冲突时取消', () => {
        const changedTouches = [{ x: 0, y: 30 }];
        expect(primaryContact({ touches: [first], changedTouches }, 'touchstart')).toEqual({ x: 0, y: 30, id: 0 });
        expect(primaryContact({ touches: [second], changedTouches }, 'touchmove', 0)).toBeNull();
        expect(primaryContact({ touches: [second], changedTouches: [first] }, 'touchmove', 0)).toBeNull();
        expect(primaryContact({ changedTouches: [first] }, 'touchend', 0)).toEqual({ x: 0, y: 30, id: 0 });
    });

    it('取消、缺坐标和无变化触点的结束数据均不产生落点', () => {
        expect(primaryContact({ changedTouches: [first] }, 'touchcancel', 0)).toBeNull();
        expect(primaryContact({ changedTouches: [{ x: Infinity, y: 30 }] }, 'touchmove')).toBeNull();
        expect(primaryContact({ touches: [] }, 'touchend')).toBeNull();
    });
});

describe('触摸落点分类', () => {
    const tile = { x: 100, y: 100, target: 'tile:1,2' };
    const near = { x: 102, y: 97 };

    it('只有留在原热区且位移足够小的普通触点可以提交', () => {
        expect(releaseAction(tile, near, tile.target)).toBe('tap');
        expect(releaseAction(tile, near, 'tile:2,2')).toBe('cancel');
        expect(releaseAction({ ...tile, moved: true }, near, tile.target)).toBe('cancel');
        expect(releaseAction({ ...tile, left: true }, near, tile.target)).toBe('cancel');
        expect(releaseAction(tile, { x: 140, y: 107 }, tile.target)).toBe('cancel');
    });

    it('拖动中的骰子不会触发经过的按钮，门派滑动要求横向位移占优', () => {
        const die = { ...tile, target: 'drag:d1' };
        const stage = { ...tile, target: 'slide:stage' };
        expect(releaseAction(die, near, die.target)).toBe('tap');
        expect(releaseAction(die, { x: 80, y: 237 }, 'play:skill')).toBe('drag');
        expect(releaseAction(stage, { x: 20, y: 118 }, 'slide:card')).toBe('slide');
        expect(releaseAction(stage, { x: 75, y: 165 }, 'slide:card')).toBe('cancel');
    });
});

describe('实际布局的输入边界', () => {
    function gameWithLayout() {
        const game = Object.create(Main.prototype);
        game.gameState = new GameState();
        game.gameState.energyDice = [{ id: 'd1', value: 3, assignedTo: null }];
        game.playArea = { left: 8, top: 89, width: 374, height: 721 };
        game.updateViewport();
        game.updateUiLayout();
        return game;
    }

    it('微信直接使用逻辑坐标，浏览器先扣除画布偏移，两端命中同一格', () => {
        const game = gameWithLayout();
        const offset = { left: 36, top: 12 };
        const input = new InputManager({ getBoundingClientRect: () => offset }, game);
        const { offsetX, offsetY, scale } = game.viewport;
        const x = offsetX + scale * (GameConfig.GRID_OFFSET_X + 2.5 * GameConfig.TILE_SIZE);
        const y = offsetY + scale * (GameConfig.GRID_OFFSET_Y + 3.5 * GameConfig.TILE_SIZE);
        const web = input.virtualPoint({ x: x + offset.left, y: y + offset.top });
        game.isWeChatGame = true;
        const wxPoint = input.virtualPoint({ x, y });
        expect(game.getTouchTarget(web.x, web.y)).toBe('tile:2,3');
        expect(game.getTouchTarget(wxPoint.x, wxPoint.y)).toBe('tile:2,3');
    });

    it('网页先还原非等比 CSS 缩放和偏移，再经过安全区变换命中骰子', () => {
        const game = gameWithLayout();
        game.logicalWidth = 390;
        game.logicalHeight = 844;
        const rect = { left: -12.5, top: 18, width: 195, height: 1055 };
        const getBoundingClientRect = vi.fn(() => rect);
        const input = new InputManager({ getBoundingClientRect, width: 1170, height: 2532 }, game);
        const { offsetX, offsetY, scale } = game.viewport;
        const die = game.gameState.ui.layout.dice.d1;
        const x = die.x + die.w / 2;
        const y = die.y + die.h / 2;
        const result = input.virtualPoint({
            x: rect.left + (offsetX + x * scale) * 0.5,
            y: rect.top + (offsetY + y * scale) * 1.25
        });
        expect(result.x).toBeCloseTo(x);
        expect(result.y).toBeCloseTo(y);
        expect(game.getTouchTarget(result.x, result.y)).toBe('drag:d1');
        expect(getBoundingClientRect).toHaveBeenCalledTimes(1);
    });

    it('可从画布读取逻辑尺寸，缩放变化时不复用旧矩形，也不乘设备像素比', () => {
        const rect = { left: 0, top: 0, width: 150, height: 200 };
        const input = new InputManager({
            logicalWidth: 300, logicalHeight: 400, width: 900, height: 1200, devicePixelRatio: 3,
            getBoundingClientRect: () => rect
        }, {});
        expect(input.virtualPoint({ x: 0, y: 50 })).toEqual({ x: 0, y: 100 });
        rect.width = 600;
        expect(input.virtualPoint({ x: 50, y: 0 })).toEqual({ x: 25, y: 0 });
    });

    it('零宽矩形或逻辑尺寸缺失时各轴独立回退，不使用物理像素推断', () => {
        const rect = { left: 7, top: -1, width: 0, height: 200 };
        const canvas = { width: 900, height: 1200, getBoundingClientRect: () => rect };
        const game = { logicalWidth: 300, logicalHeight: 400 };
        const input = new InputManager(canvas, game);
        expect(input.virtualPoint({ x: 15, y: 49 })).toEqual({ x: 8, y: 100 });
        rect.width = 150;
        game.logicalHeight = 0;
        expect(input.virtualPoint({ x: 15, y: 49 })).toEqual({ x: 16, y: 50 });
        expect(new InputManager(canvas, {}).virtualPoint({ x: 15, y: 49 })).toEqual({ x: 8, y: 50 });
    });

    it('小游戏完全不读 DOM，网页读取矩形失败时仍按原坐标调用变换', () => {
        const getBoundingClientRect = vi.fn(() => { throw new Error('无 DOM'); });
        const game = { isWeChatGame: true, transformToVirtual: (x, y) => ({ x: x - 1, y: y + 1 }) };
        const input = new InputManager({ getBoundingClientRect }, game);
        expect(input.virtualPoint({ x: 0, y: 12 })).toEqual({ x: -1, y: 13 });
        expect(getBoundingClientRect).not.toHaveBeenCalled();
        game.isWeChatGame = false;
        expect(input.virtualPoint({ x: 0, y: 12 })).toEqual({ x: -1, y: 13 });
        expect(getBoundingClientRect).toHaveBeenCalledTimes(1);
    });

    it('骰子、槽位、遮罩和阶段切换对应不同触摸目标', () => {
        const game = gameWithLayout();
        const { ui, energyDice } = game.gameState;
        const { dice, slots, primaryButton } = ui.layout;
        const target = rect => game.getTouchTarget(rect.x + rect.w / 2, rect.y + rect.h / 2);
        expect(target(dice.d1)).toBe('drag:d1');
        energyDice[0].assignedTo = 'footwork';
        expect(target(dice.d1)).toBe('recall:d1');
        expect(target(slots.footwork)).toBe('drag:d1');
        expect(target(primaryButton)).toBe('begin');
        game.gameState.phase = 'adventurer';
        expect(target(primaryButton)).toBe('end');
        game.gameState.player.isMoving = true;
        expect(target(primaryButton)).toBeNull();
        ui.dialog = { kind: 'leave', pending: true };
        expect(target(ui.layout.dialog.confirm)).toBeNull();
    });

    it('切后台丢弃待提交的触点与拖拽，保留原有分配', () => {
        const game = gameWithLayout();
        game.inputManager = new InputManager({}, game);
        game.audioManager = { setHidden() {} };
        game.inputManager.activeTouch = { id: 0, target: 'drag:d1' };
        game.gameState.ui.draggingDiceId = 'd1';
        game.gameState.energyDice[0].assignedTo = 'footwork';
        game.setHidden(true);
        expect(game.inputManager.activeTouch).toBeNull();
        expect(game.gameState.ui.draggingDiceId).toBeNull();
        expect(game.gameState.energyDice[0].assignedTo).toBe('footwork');
    });
});

describe('棋盘长按与短点互斥', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    // 只验证输入模块的派发，不创建画布或访问实际平台。
    function setup(target = 'tile:2,3') {
        const state = new GameState();
        state.phase = 'adventurer';
        state.monsters = [{ id: 'm1', hp: 1, x: 2, y: 3 }];
        const game = {
            gameState: state, getTouchTarget: vi.fn(() => target), inspectAt: vi.fn(),
            onPointerDown: vi.fn(() => !target.startsWith('tile:')), onPointerMove: vi.fn(),
            onPointerUp: vi.fn(), onPointerCancel: vi.fn(), handleTileClick: vi.fn()
        };
        const input = new InputManager(null, game);
        const point = { x: 325, y: 530 };
        const start = () => input.beginTouch(point, point.x, point.y);
        const end = (p = point) => input.handleTouch({ changedTouches: [p] }, 'touchend');
        return { input, game, state, point, start, end };
    }

    it.each(['energy', 'adventurer'])('%s 按住 450ms 即可查看活妖，抬手不出招也不移动', phase => {
        const { game, input, state, start, end } = setup();
        state.phase = phase;
        start();
        vi.advanceTimersByTime(449);
        expect(game.inspectAt).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(game.inspectAt).toHaveBeenCalledWith(2, 3);
        vi.advanceTimersByTime(1000);
        end();
        expect(game.inspectAt).toHaveBeenCalledTimes(1);
        expect(game.handleTileClick).not.toHaveBeenCalled();
        expect(game.onPointerDown).not.toHaveBeenCalled();
        expect(input.activeTouch).toBeNull();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('短点仍出剑，抬手后清除定时器；计时器来不及触发时长按也不会变成出剑', () => {
        const { game, start, end } = setup();
        start();
        vi.advanceTimersByTime(449);
        end();
        expect(vi.getTimerCount()).toBe(0);
        expect(game.handleTileClick).toHaveBeenCalledWith(2, 3);
        start();
        vi.setSystemTime(Date.now() + 500);
        end();
        expect(game.inspectAt).toHaveBeenCalledOnce();
        expect(game.handleTileClick).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('空格长按不走，遮罩按钮的慢触保留到 650ms 且不会透过弹窗检视棋盘', () => {
        const empty = setup();
        empty.state.monsters = [];
        empty.start();
        vi.advanceTimersByTime(460);
        empty.end();
        expect(empty.game.handleTileClick).not.toHaveBeenCalled();
        expect(empty.game.inspectAt).not.toHaveBeenCalled();

        const button = setup('confirm');
        button.state.ui.dialog = { kind: 'replace' };
        button.start();
        vi.advanceTimersByTime(649);
        button.end();
        button.start();
        vi.advanceTimersByTime(650);
        button.end();
        expect(button.game.onPointerDown).toHaveBeenCalledTimes(1);
        expect(button.game.inspectAt).not.toHaveBeenCalled();
    });

    it.each(['move', 'cancel', 'multi', 'hide', 'phase', 'dialog', 'dead'])('%s 中断后不残留长按或点击', interruption => {
        const { game, input, state, point, start, end } = setup();
        start();
        if (interruption === 'move') input.handleTouch({ touches: [{ x: point.x + 11, y: point.y }] }, 'touchmove');
        if (interruption === 'cancel') input.handleTouch({}, 'touchcancel');
        if (interruption === 'multi') input.handleTouch({ touches: [point, point] }, 'touchstart');
        if (interruption === 'hide') game.hidden = true;
        if (interruption === 'phase') state.phase = 'energy';
        if (interruption === 'dialog') state.ui.dialog = { kind: 'lethal' };
        if (interruption === 'dead') state.monsters[0].hp = 0;
        vi.advanceTimersByTime(470);
        end();
        expect(game.inspectAt).not.toHaveBeenCalled();
        expect(game.handleTileClick).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
    });

    it.each(['drag:d1', 'slide:stage'])('%s 可以先按稳再拖，拖动时间不作长按限制', target => {
        const { game, start, end } = setup(target);
        start();
        vi.advanceTimersByTime(1200);
        end({ x: 225, y: 530 });
        expect(game.onPointerUp).toHaveBeenCalledWith(225, 530, false);
        expect(game.inspectAt).not.toHaveBeenCalled();
        expect(game.handleTileClick).not.toHaveBeenCalled();
    });

    it('教学限制格可只读检视，无检视实现也不会退化为点击', () => {
        const { game, state, start, end } = setup('guide');
        state.practice = { finishedAt: null };
        start();
        vi.advanceTimersByTime(450);
        expect(game.inspectAt).toHaveBeenCalledWith(2, 3);
        end();
        delete game.inspectAt;
        start();
        vi.advanceTimersByTime(450);
        end();
        expect(game.onPointerDown).not.toHaveBeenCalled();
    });

    it('仅 window 暴露计时器也能按时检视，中断时取消原定时器', () => {
        const { game, input, start, end } = setup();
        vi.stubGlobal('window', { setTimeout, clearTimeout });
        vi.stubGlobal('setTimeout', undefined);
        vi.stubGlobal('clearTimeout', undefined);
        start();
        input.cancelTouch();
        expect(vi.getTimerCount()).toBe(0);
        start();
        vi.advanceTimersByTime(450);
        expect(game.inspectAt).toHaveBeenCalledOnce();
        end();
        expect(game.onPointerDown).not.toHaveBeenCalled();
    });

    it('按住问目横画再用键盘翻页，松手不能再次翻组', () => {
        const { game, state, start, end } = setup('slide:study');
        state.phase = 'archive';
        state.archive = { study: { page: 0 } };
        start();
        state.archive.study = { page: 1 };
        end({ x: 225, y: 530 });
        expect(game.onPointerUp).not.toHaveBeenCalled();
    });

    it('在古祠按住确认时选项若已改变，松手不会确认新的选择', () => {
        const { game, state, start, end } = setup('shrine:confirm');
        state.phase = 'between_levels';
        state.ui.shrineChoice = 'heal';
        start();
        state.ui.shrineChoice = 'upg_attack';
        end();
        expect(game.onPointerDown).not.toHaveBeenCalled();
    });

    it('鼠标抬起时计时器来不及执行也按长按处理，空格长按不走', () => {
        const { game, state, point, input } = setup();
        for (const monsters of [state.monsters, []]) {
            state.monsters = monsters;
            input.handleClick({ ...point, type: 'mousedown', button: 0 });
            vi.setSystemTime(Date.now() + 450);
            input.handleClick({ ...point, type: 'mouseup', button: 0 });
        }
        expect(game.inspectAt).toHaveBeenCalledOnce();
        expect(game.handleTileClick).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('按下后弹窗改变，或怪物换成同格另一只，均不能确认旧点击', () => {
        const { game, input, point, state } = setup();
        const down = () => input.handleClick({ ...point, type: 'mousedown', button: 0 });
        const up = () => input.handleClick({ ...point, type: 'mouseup', button: 0 });
        down();
        state.monsters[0] = { ...state.monsters[0], id: 'm2' };
        up();
        down();
        state.ui.dialog = { kind: 'leave' };
        up();
        expect(game.handleTileClick).not.toHaveBeenCalled();
        expect(game.onPointerDown).not.toHaveBeenCalled();
        expect(input.activeTouch).toBeNull();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('忽略真触摸期间和结束后的合成鼠标事件，过保护期仍核对来源', () => {
        const { game, input, point, end } = setup('confirm');
        function click(sourceCapabilities) {
            for (const type of ['mousedown', 'mouseup']) {
                input.handleClick({ ...point, type, button: 0, sourceCapabilities });
            }
        }
        input.handleTouch({ touches: [point] }, 'touchstart');
        click();
        end();
        click();
        vi.advanceTimersByTime(751);
        click({ firesTouchEvents: true });
        expect(game.onPointerDown).toHaveBeenCalledOnce();
        click({ firesTouchEvents: false });
        expect(game.onPointerDown).toHaveBeenCalledTimes(2);
    });

    it('鼠标按住时有手指触碰，不允许用另一种输入提交', () => {
        const { game, input, point, end } = setup();
        input.handleClick({ ...point, type: 'mousedown', button: 0 });
        input.handleTouch({ touches: [point] }, 'touchstart');
        end();
        input.handleClick({ ...point, type: 'mouseup', button: 0 });
        expect(game.handleTileClick).not.toHaveBeenCalled();
        expect(input.activeTouch).toBeNull();
        expect(vi.getTimerCount()).toBe(0);
    });
});
