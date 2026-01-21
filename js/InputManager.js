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
            addListener('mousedown', this._boundHandleClick);
        } else if (typeof wx !== 'undefined' && typeof wx.onTouchStart === 'function') {
            wx.onTouchStart(this._boundHandleTouch);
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

        const touch = e && e.touches && e.touches[0] ? e.touches[0] : null;
        if (!touch) return;

        const x = typeof touch.clientX === 'number' ? touch.clientX : touch.x;
        const y = typeof touch.clientY === 'number' ? touch.clientY : touch.y;
        if (typeof x !== 'number' || typeof y !== 'number') return;

        this.processInput(x, y);
    }

    handleClick(e) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();

        const x = typeof e.clientX === 'number' ? e.clientX : e.x;
        const y = typeof e.clientY === 'number' ? e.clientY : e.y;
        if (typeof x !== 'number' || typeof y !== 'number') return;

        this.processInput(x, y);
    }

    processInput(x, y) {
        // Check UI Clicks first (End Turn Button)
        // Simple bounding box check from Renderer layout
        // TODO: Centralize UI layout rects
        const canvasHeight = (this.canvas && typeof this.canvas.logicalHeight === 'number' && this.canvas.logicalHeight > 0)
            ? this.canvas.logicalHeight
            : this.canvas.height;

        const yBase = canvasHeight - 80;
        if (x > 250 && x < 350 && y > yBase && y < yBase + 40) {
            this.game.endTurn();
            return;
        }

        const gridPos = this.getGridFromScreen(x, y);
        this.game.handleTileClick(gridPos.x, gridPos.y);
    }
}
