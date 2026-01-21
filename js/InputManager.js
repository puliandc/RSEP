import { GameConfig } from './GameConfig.js';

export class InputManager {
    constructor(canvas, gameInstance) {
        this.canvas = canvas;
        this.game = gameInstance;

        this._boundHandleTouch = this.handleTouch.bind(this);
        this._boundHandleClick = this.handleClick.bind(this);

        const addListener = this.canvas && typeof this.canvas.addEventListener === 'function'
            ? this.canvas.addEventListener.bind(this.canvas)
            : null;

        if (addListener) {
            addListener('touchstart', this._boundHandleTouch);
            addListener('touchmove', this._boundHandleTouch);
            addListener('touchend', this._boundHandleTouch);
            addListener('mousedown', this._boundHandleClick);
            addListener('mousemove', this._boundHandleClick);
            addListener('mouseup', this._boundHandleClick);
        } else if (typeof wx !== 'undefined' && typeof wx.onTouchStart === 'function') {
            wx.onTouchStart(this._boundHandleTouch);
            if (typeof wx.onTouchMove === 'function') wx.onTouchMove(this._boundHandleTouch);
            if (typeof wx.onTouchEnd === 'function') wx.onTouchEnd(this._boundHandleTouch);
        }
    }

    getCanvasOffset() {
        if (this.canvas && typeof this.canvas.getBoundingClientRect === 'function') {
            const rect = this.canvas.getBoundingClientRect();
            return { left: rect.left || 0, top: rect.top || 0 };
        }

        return { left: 0, top: 0 };
    }

    getGridFromScreen(screenX, screenY) {
        const offset = this.getCanvasOffset();
        const x = screenX - offset.left;
        const y = screenY - offset.top;

        const gx = Math.floor((x - GameConfig.GRID_OFFSET_X) / GameConfig.TILE_SIZE);
        const gy = Math.floor((y - GameConfig.GRID_OFFSET_Y) / GameConfig.TILE_SIZE);

        return { x: gx, y: gy };
    }

    handleTouch(e) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();

        const type = e && e.type ? e.type : 'touchstart';
        const touch = e && e.touches && e.touches[0] ? e.touches[0] : (e && e.changedTouches && e.changedTouches[0] ? e.changedTouches[0] : null);
        if (!touch) return;

        const x = typeof touch.clientX === 'number' ? touch.clientX : touch.x;
        const y = typeof touch.clientY === 'number' ? touch.clientY : touch.y;
        if (typeof x !== 'number' || typeof y !== 'number') return;

        this.processPointer(type, x, y);
    }

    handleClick(e) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();

        const type = e && e.type ? e.type : 'mousedown';
        const x = typeof e.clientX === 'number' ? e.clientX : e.x;
        const y = typeof e.clientY === 'number' ? e.clientY : e.y;
        if (typeof x !== 'number' || typeof y !== 'number') return;

        this.processPointer(type, x, y);
    }

    processPointer(type, x, y) {
        const isDragging = this.game && this.game.gameState && this.game.gameState.ui && this.game.gameState.ui.draggingDiceId;

        if (type === 'touchstart' || type === 'mousedown') {
            if (this.game && typeof this.game.onPointerDown === 'function') {
                const handled = this.game.onPointerDown(x, y);
                if (handled) return;
            }

            const gridPos = this.getGridFromScreen(x, y);
            this.game.handleTileClick(gridPos.x, gridPos.y);
            return;
        }

        if ((type === 'touchmove' || type === 'mousemove') && isDragging) {
            if (this.game && typeof this.game.onPointerMove === 'function') {
                this.game.onPointerMove(x, y);
            }
            return;
        }

        if ((type === 'touchend' || type === 'mouseup') && isDragging) {
            if (this.game && typeof this.game.onPointerUp === 'function') {
                this.game.onPointerUp(x, y);
            }
            return;
        }
    }
}
