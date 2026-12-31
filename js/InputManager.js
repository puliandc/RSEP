import { contains, tileAt } from './Interaction.js';
import { GameConfig } from './GameConfig.js';

// 以屏幕逻辑像素判断手指抖动，不随 DPR 或画面缩放改变。
const TAP_SLOP = 10;
const DISMISS_REPEAT_MS = 250;
const DISMISS_REPEAT_RADIUS = 12;
const MOUSE_GUARD_MS = 750;
const INSPECT_MS = 450;
const BUTTON_HOLD_MS = 650;
const MOUSE_PHASE = { mousedown: 'touchstart', mousemove: 'touchmove', mouseup: 'touchend' };

function clientPoint(source) {
    const x = Number.isFinite(source?.clientX) ? source.clientX : source?.x;
    const y = Number.isFinite(source?.clientY) ? source.clientY : source?.y;
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

// CSS 可以独立缩放画布的两个方向。这里还原到逻辑像素，不使用含 DPR 的画布物理尺寸。
function logicalCoordinate(client, origin, displayed, logical) {
    const local = client - (Number.isFinite(origin) ? origin : 0);
    if (!Number.isFinite(displayed) || displayed <= 0 || !Number.isFinite(logical) || logical <= 0) return local;
    return local * (logical / displayed);
}

// 抬起时 touches 只剩仍按在屏幕上的手指，不能拿来代替 changedTouches。
export function primaryContact(event, type, activeId) {
    if (type === 'touchcancel') return null;
    const ended = type === 'touchend';
    const current = event?.touches;
    const changed = event?.changedTouches;
    if (current?.length > (ended ? 0 : 1) || changed?.length > 1) return null;
    const touch = changed?.length ? changed[0] : (!ended && current?.[0]);
    if (!touch) return null;
    const currentId = current?.[0]?.identifier;
    const id = touch.identifier ?? currentId;
    if (currentId != null && currentId !== id) return null;
    if (activeId != null && id != null && activeId !== id) return null;
    const point = clientPoint(touch);
    return point && { ...point, id };
}

export function releaseAction(start, point, target) {
    const dx = Math.abs(point.x - start.x);
    const dy = Math.abs(point.y - start.y);
    const moved = start.moved || Math.hypot(dx, dy) > TAP_SLOP;
    if (!moved && !start.left && start.target === target) return 'tap';
    if (start.target.startsWith('drag:') && moved) return 'drag';
    if (start.target.startsWith('slide:') && dx > TAP_SLOP && dx > dy) return 'slide';
    return 'cancel';
}

function inputContext(state, arriving = false) {
    const { ui } = state;
    return [
        state.phase, state.energyDice, state.monsters, state.player, state.player.x, state.player.y,
        // 按下时只可预演，抬起前键盘配齐或换骰，不能把旧触点当成移动或攻击。
        state.dice?.speed, state.dice?.attack, state.dice?.defense, state.dice?.range,
        !arriving && state.player.isMoving, ui.dialog, ui.dialog?.pending,
        ui.showHelpModal, ui.helpTab, ui.shrineChoice, ui.classSelectionIndex, ui.selectedDiceId,
        ui.dialog?.page, state.archive?.region, state.archive?.mode, state.archive?.page, state.archive?.group,
        state.archive?.clues, state.archive?.overview, state.archive?.picks, state.archive?.letter, state.archive?.study,
        state.caseId, state.riddle?.id, state.revisit?.index, state.revisit?.wonAt, state.practice?.finishedAt
    ];
}

function boardContact(state, target, x, y) {
    // 教学中非金框格的点击会变成 guide，长按仍可以只读检视。
    if (!target.startsWith('tile:') && !(target === 'guide' && state.practice)) return null;
    if (state.ui.dialog || state.ui.showHelpModal || state.practice?.finishedAt != null
        || !['energy', 'adventurer'].includes(state.phase)) return null;
    const { gx, gy } = tileAt(x, y);
    if (gx < 0 || gy < 0 || gx >= state.grid.cols || gy >= state.grid.rows) return null;
    const monster = state.monsters.find(m => m.x === gx && m.y === gy && m.hp > 0);
    return { gx, gy, monster };
}

function clearInspection(start) {
    if (start?.timer == null) return;
    if (typeof clearTimeout === 'function') clearTimeout(start.timer);
    else if (typeof window !== 'undefined') window.clearTimeout?.(start.timer);
    start.timer = null;
}

function preventDefault(event) {
    try { event?.preventDefault?.(); } catch {}
}

export class InputManager {
    constructor(canvas, gameInstance) {
        this.canvas = canvas;
        this.game = gameInstance;
        this.activeTouch = null;
        this.dismissal = null;
        this.ignoreMouseUntil = 0;

        const native = this.game.isWeChatGame && typeof wx !== 'undefined'
            && typeof wx.onTouchStart === 'function' && typeof wx.onTouchMove === 'function'
            && typeof wx.onTouchEnd === 'function';
        for (const suffix of ['Start', 'Move', 'End', 'Cancel']) {
            const method = 'onTouch' + suffix;
            const type = 'touch' + suffix.toLowerCase();
            const listener = event => this.handleTouch(event, type);
            if (native && typeof wx[method] === 'function') {
                wx[method](listener);
            } else {
                canvas?.addEventListener?.(type, listener, { passive: false });
            }
        }
        if (native) return;
        const mouse = this.handleClick.bind(this);
        for (const type of ['mousedown', 'mousemove', 'mouseup', 'mouseleave']) {
            canvas?.addEventListener?.(type, mouse);
        }
        if (!this.game.isWeChatGame && typeof window !== 'undefined') {
            const cancel = this.cancelTouch.bind(this);
            window.addEventListener?.('blur', cancel);
            window.addEventListener?.('resize', cancel);
        }
    }

    virtualPoint({ x, y }) {
        const { canvas, game } = this;
        if (!game.isWeChatGame) {
            let rect;
            try { rect = canvas?.getBoundingClientRect?.(); } catch {}
            if (rect) {
                x = logicalCoordinate(x, rect.left, rect.width, game.logicalWidth ?? canvas.logicalWidth);
                y = logicalCoordinate(y, rect.top, rect.height, game.logicalHeight ?? canvas.logicalHeight);
            }
        }
        return game.transformToVirtual ? game.transformToVirtual(x, y) : { x, y };
    }

    handleTouch(event, type = event?.type) {
        preventDefault(event);
        this.ignoreMouseUntil = Date.now() + MOUSE_GUARD_MS;
        const point = primaryContact(event, type, this.activeTouch?.id);
        this.handleContact(point, type, false);
    }

    handleClick(event) {
        const start = this.activeTouch;
        if ((start && !start.mouse) || event.sourceCapabilities?.firesTouchEvents || Date.now() < this.ignoreMouseUntil) return;
        if (event.type === 'mouseleave' || (start && event.type === 'mousemove'
            && event.buttons != null && !(event.buttons & 1))) {
            this.cancelTouch();
            return;
        }
        const type = MOUSE_PHASE[event.type];
        if (!type || (type !== 'touchmove' && event.button !== 0)) return;
        preventDefault(event);
        this.handleContact(clientPoint(event), type, true);
    }

    handleContact(point, type, mouse) {
        const start = this.activeTouch;
        if (!point || this.game.hidden || (start && (type === 'touchstart' || start.mouse !== mouse))) {
            this.cancelTouch();
            return;
        }
        const { x, y } = this.virtualPoint(point);
        if (!start && type !== 'touchstart') {
            if (mouse && type === 'touchmove') this.game.onPointerMove(x, y);
            return;
        }
        if (!(x >= 0 && y >= 0 && x < GameConfig.DESIGN_WIDTH && y < GameConfig.DESIGN_HEIGHT)) {
            this.cancelTouch();
            return;
        }
        if (type === 'touchstart') {
            this.beginTouch(point, x, y, mouse);
            return;
        }
        if (!this.touchIsCurrent(start, x, y)) {
            this.cancelTouch();
            return;
        }

        const target = this.game.getTouchTarget(x, y);
        const action = releaseAction(start, point, target);
        if (type === 'touchmove') {
            if (start.id == null) start.id = point.id;
            if (start.target !== target) start.left = true;
            if (Math.hypot(point.x - start.x, point.y - start.y) > TAP_SLOP) start.moved = true;
            if (start.drag) this.game.onPointerMove(x, y);
            else if (!start.slide && action === 'cancel') this.cancelTouch();
        } else if (type === 'touchend') {
            clearInspection(start);
            const elapsed = Date.now() - start.startedAt;
            // 低帧率下抬起事件可能早于已到期的计时器，仍按实际时长判定。
            if (action === 'tap' && start.tile && elapsed >= INSPECT_MS) this.inspectHold(start);
            this.activeTouch = null;
            if (start.consumed) return;
            const repeat = start.afterDismissal && elapsed < DISMISS_REPEAT_MS;
            if (action === 'cancel' || (action === 'tap' && (repeat || elapsed >= BUTTON_HOLD_MS))) this.cancelTouch();
            else if (start.drag || start.slide) this.game.onPointerUp(x, y, action === 'tap');
            else {
                const { ui, phase } = this.game.gameState;
                const overlay = ui.dialog || ui.showHelpModal;
                const close = target === 'closeHelp' ? ui.layout?.helpModal?.closeBtn : null;
                this.press(x, y);
                // 广告取消可能到异步回调才合上。下次按下仍有遮罩时不拦截。
                if (overlay && ((!ui.dialog && !ui.showHelpModal)
                    || target === 'cancelLoading' || target === 'abandonWait')) {
                    const button = contains(close, x, y) ? close : null;
                    this.dismissal = { x: point.x, y: point.y, mouse, phase, button, at: Date.now() };
                }
            }
        }
    }

    beginTouch(point, x, y, mouse = false) {
        const last = this.dismissal;
        this.dismissal = null;
        const target = this.game.getTouchTarget(x, y);
        if (!target) return;
        this.game.audioManager?.unlock();
        const drag = target.startsWith('drag:');
        const slide = target.startsWith('slide:');
        const state = this.game.gameState;
        // 关闭秘典后，整枚关闭键可能盖着收剑。只拦这一区域的下一次短点，拖动与长按仍照常判定。
        const startedAt = Date.now();
        const afterDismissal = last && !state.ui.dialog && !state.ui.showHelpModal
            && last.phase === state.phase && last.mouse === mouse && startedAt >= last.at
            && startedAt - last.at < DISMISS_REPEAT_MS
            && (contains(last.button, x, y) || Math.hypot(last.x - point.x, last.y - point.y) <= DISMISS_REPEAT_RADIUS);
        const tile = boardContact(state, target, x, y);
        const arriving = Boolean(state.player.isMoving && target.startsWith('tile:') && tile?.monster);
        const start = {
            ...point, target, mouse, drag, slide, tile, arriving, context: inputContext(state, arriving),
            startedAt, afterDismissal
        };
        this.activeTouch = start;
        if (start.tile?.monster) {
            const inspect = () => this.inspectHold(start);
            if (typeof setTimeout === 'function') start.timer = setTimeout(inspect, INSPECT_MS);
            else if (typeof window !== 'undefined') start.timer = window.setTimeout?.(inspect, INSPECT_MS);
        }
        // 横滑先取得手势，抬起时才决定是否预览。鼠标拖骰保留抓取点，不做手指遮挡补偿。
        if (drag || slide) this.game.onPointerDown(x, y, slide || !mouse);
    }

    touchIsCurrent(start, x, y) {
        const state = this.game.gameState;
        // 赶路中的停止键可跨过一段移动或掷骰，仍须在同一战场且没有弹出遮罩。
        if (start.target === 'stopTravel') return state.travelling && !state.ui.dialog && !state.ui.showHelpModal;
        const context = inputContext(state, start.arriving);
        if (start.context.some((value, i) => value !== context[i])) return false;
        if (!start.tile) return true;
        const tile = boardContact(state, start.target, x, y);
        return tile?.gx === start.tile.gx && tile.gy === start.tile.gy && tile.monster === start.tile.monster;
    }

    inspectHold(start) {
        if (this.activeTouch !== start || start.consumed) return;
        start.consumed = true;
        if (!start.tile.monster || this.game.hidden) return;
        const { x, y } = this.virtualPoint(start);
        if (!this.touchIsCurrent(start, x, y) || this.game.getTouchTarget(x, y) !== start.target) return;
        this.game.inspectAt?.(start.tile.gx, start.tile.gy);
    }

    clearContact() {
        clearInspection(this.activeTouch);
        this.activeTouch = null;
    }

    cancelTouch() {
        this.clearContact();
        this.game.onPointerCancel();
    }

    press(x, y) {
        if (this.game.onPointerDown(x, y)) return;
        const { gx, gy } = tileAt(x, y);
        this.game.handleTileClick(gx, gy);
    }
}
