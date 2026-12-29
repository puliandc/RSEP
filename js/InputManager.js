import { GameConfig } from './GameConfig.js';

export class InputManager {
    constructor(canvas, gameInstance) {
        this.canvas = canvas;
        this.game = gameInstance;
        this.activeTouch = null;

        this._boundHandleTouch = this.handleTouch.bind(this);
        this._boundHandleClick = this.handleClick.bind(this);

        if (this.game.isWeChatGame && typeof wx.onTouchStart === 'function'
            && typeof wx.onTouchMove === 'function' && typeof wx.onTouchEnd === 'function') {
            // Prioritize native WeChat APIs for better reliability
            wx.onTouchStart((e) => this.handleTouch(e, 'touchstart'));
            wx.onTouchMove((e) => this.handleTouch(e, 'touchmove'));
            wx.onTouchEnd((e) => this.handleTouch(e, 'touchend'));
            if (typeof wx.onTouchCancel === 'function') {
                wx.onTouchCancel((e) => this.handleTouch(e, 'touchcancel'));
            }
        } else {
            const addListener = this.canvas && typeof this.canvas.addEventListener === 'function'
                ? this.canvas.addEventListener.bind(this.canvas)
                : null;

            if (addListener) {
                addListener('touchstart', this._boundHandleTouch, { passive: false });
                addListener('touchmove', this._boundHandleTouch, { passive: false });
                addListener('touchend', this._boundHandleTouch, { passive: false });
                addListener('touchcancel', this._boundHandleTouch, { passive: false });
                addListener('mousedown', this._boundHandleClick);
                addListener('mousemove', this._boundHandleClick);
                addListener('mouseup', this._boundHandleClick);
                console.log('[InputManager] 使用 addEventListener 注册事件');
            }
        }
    }

    getCanvasOffset() {
        if (this.game.isWeChatGame) return { left: 0, top: 0 };
        if (this.canvas && typeof this.canvas.getBoundingClientRect === 'function') {
            try {
                const rect = this.canvas.getBoundingClientRect();
                if (rect) {
                    return { left: rect.left || 0, top: rect.top || 0 };
                }
            } catch (e) {
                console.error('[InputManager] getBoundingClientRect 访问失败:', e);
            }
        }

        return { left: 0, top: 0 };
    }

    getGridFromScreen(screenX, screenY) {
        const offset = this.getCanvasOffset();
        let x = screenX - offset.left;
        let y = screenY - offset.top;

        // Transform to virtual coordinates if available
        if (this.game && typeof this.game.transformToVirtual === 'function') {
            const virtual = this.game.transformToVirtual(x, y);
            x = virtual.x;
            y = virtual.y;
        }

        const gx = Math.floor((x - GameConfig.GRID_OFFSET_X) / GameConfig.TILE_SIZE);
        const gy = Math.floor((y - GameConfig.GRID_OFFSET_Y) / GameConfig.TILE_SIZE);

        return { x: gx, y: gy };
    }

    handleTouch(e, overrideType) {
        if (e && typeof e.preventDefault === 'function') {
            try {
                e.preventDefault();
            } catch (err) { }
        }

        const type = overrideType || (e && e.type ? e.type : 'touchstart');
        const ended = type === 'touchend' || type === 'touchcancel';
        const changed = e && e.changedTouches;
        const touches = changed && changed.length ? changed : (!ended && e ? e.touches : null);
        if (!touches || !touches.length) {
            if (ended) this.cancelTouch();
            return;
        }

        // 同一手势始终跟踪首个触点，第二根手指抬起时不提交配骰。
        const idOf = t => t.identifier == null ? 0 : t.identifier;
        if (type === 'touchstart') {
            if (this.activeTouch !== null) return;
            this.activeTouch = idOf(touches[0]);
        }
        const touch = Array.from(touches).find(t => idOf(t) === this.activeTouch);
        if (!touch) return;
        const x = typeof touch.clientX === 'number' ? touch.clientX : touch.x;
        const y = typeof touch.clientY === 'number' ? touch.clientY : touch.y;
        if (type === 'touchcancel' || !Number.isFinite(x) || !Number.isFinite(y)) {
            this.cancelTouch();
            return;
        }
        if (ended) this.activeTouch = null;
        this.processPointer(type, x, y);
    }

    cancelTouch() {
        this.activeTouch = null;
        this.game.onPointerCancel();
    }

    handleClick(e) {
        if (e && typeof e.preventDefault === 'function') {
            try {
                e.preventDefault();
            } catch (err) { }
        }

        const type = e && e.type ? e.type : 'mousedown';
        const x = typeof e.clientX === 'number' ? e.clientX : (typeof e.x === 'number' ? e.x : 0);
        const y = typeof e.clientY === 'number' ? e.clientY : (typeof e.y === 'number' ? e.y : 0);

        this.processPointer(type, x, y);
    }

    processPointer(type, x, y) {
        const offset = this.getCanvasOffset();
        const localX = x - offset.left;
        const localY = y - offset.top;

        let virtualX = localX;
        let virtualY = localY;

        // Transform to virtual coordinates for UI hit testing
        if (this.game && typeof this.game.transformToVirtual === 'function') {
            const virtual = this.game.transformToVirtual(localX, localY);
            virtualX = virtual.x;
            virtualY = virtual.y;
        }

        const isDragging = this.game && this.game.gameState && this.game.gameState.ui && this.game.gameState.ui.draggingDiceId;

        if (type === 'touchstart' || type === 'mousedown') {
            if (this.game && this.game.audioManager) {
                this.game.audioManager.unlock();
            }

            if (this.game && typeof this.game.onPointerDown === 'function') {
                const handled = this.game.onPointerDown(virtualX, virtualY);
                if (handled) return;
            }

            const gridPos = this.getGridFromScreen(x, y);
            if (this.game && typeof this.game.handleTileClick === 'function') {
                this.game.handleTileClick(gridPos.x, gridPos.y);
            }
            return;
        }

        if (type === 'touchmove' || type === 'mousemove') {
            if (this.game && typeof this.game.onPointerMove === 'function') {
                this.game.onPointerMove(virtualX, virtualY, isDragging);
            }
            return;
        }

        if (type === 'touchend' || type === 'mouseup') {
            if (this.game && typeof this.game.onPointerUp === 'function') {
                this.game.onPointerUp(virtualX, virtualY);
            }
            return;
        }
    }

}
