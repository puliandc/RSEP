import { GameState } from './GameState.js';
import { GameConfig } from './GameConfig.js';
import { TurnSystem } from './TurnSystem.js';
import { Renderer } from './Renderer.js';
import { InputManager } from './InputManager.js';
import { Level1 } from './levels/level1.js';

export default class Main {
    constructor() {
        /**
         * 环境适配：优先使用 wx.createCanvas (微信小游戏)
         * 否则使用 document.getElementById (浏览器)
         */
        this.canvas = null;
        const isWeChatGame = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
        if (isWeChatGame) {
            this.canvas = wx.createCanvas();

            const sysInfo = wx.getSystemInfoSync();
            const dpr = typeof sysInfo.pixelRatio === 'number' && sysInfo.pixelRatio > 0 ? sysInfo.pixelRatio : 1;

            this.canvas.logicalWidth = sysInfo.windowWidth;
            this.canvas.logicalHeight = sysInfo.windowHeight;
            this.canvas.devicePixelRatio = dpr;

            this.canvas.width = Math.floor(sysInfo.windowWidth * dpr);
            this.canvas.height = Math.floor(sysInfo.windowHeight * dpr);

            console.log(`[微信环境] Canvas 尺寸: ${this.canvas.width} x ${this.canvas.height} (logical ${this.canvas.logicalWidth} x ${this.canvas.logicalHeight}, dpr ${dpr})`);
        } else {
            // 浏览器环境
            this.canvas = document.getElementById('gameCanvas');
            if (!this.canvas) {
                this.canvas = document.createElement('canvas');
                this.canvas.id = 'gameCanvas';
                document.body.appendChild(this.canvas);
            }
            this.canvas.width = window.innerWidth;
            this.canvas.height = window.innerHeight;
            console.log(`[浏览器环境] Canvas 尺寸: ${this.canvas.width} x ${this.canvas.height}`);
        }

        this.gameState = new GameState();
        this.turnSystem = new TurnSystem(this.gameState);
        this.renderer = new Renderer(this.canvas, this.gameState);
        this.inputManager = new InputManager(this.canvas, this);

        this.viewport = { scale: 1, offsetX: 0, offsetY: 0 };
        this.updateViewport();

        this.drag = {
            dieId: null,
            startX: 0,
            startY: 0,
            offsetX: 0,
            offsetY: 0
        };

        this._boundLoop = this.loop.bind(this);
        this._requestAnimationFrame = this.resolveRequestAnimationFrame();

        this.loadLevel(Level1);
        this.start();
    }

    loadLevel(levelData) {
        this.gameState.levelIndex = levelData.id;
        this.gameState.grid = levelData.gridSize;
        this.gameState.walls = [...levelData.walls];
        this.gameState.monsters = levelData.monsters.map(m => ({ ...m, maxHp: m.hp }));
        this.gameState.player.x = levelData.playerStart.x;
        this.gameState.player.y = levelData.playerStart.y;
        this.gameState.exit = levelData.exitPosition;

        console.log("关卡加载成功:", levelData.name);
    }

    start() {
        this.updateViewport();
        this.turnSystem.startTurn();
        this.updateUiLayout();
        this.loop();
    }

    updateViewport() {
        const size = this.getLogicalSize();
        const designW = GameConfig.DESIGN_WIDTH;
        const designH = GameConfig.DESIGN_HEIGHT;

        // SHOW_ALL strategy: fit design into screen, centered
        const scale = Math.min(size.width / designW, size.height / designH);

        const offsetX = (size.width - designW * scale) / 2;
        const offsetY = (size.height - designH * scale) / 2;

        this.viewport = { scale, offsetX, offsetY };
        this.renderer.viewport = this.viewport; // Sync to renderer
    }

    transformToVirtual(screenX, screenY) {
        const x = (screenX - this.viewport.offsetX) / this.viewport.scale;
        const y = (screenY - this.viewport.offsetY) / this.viewport.scale;
        return { x, y };
    }

    resolveRequestAnimationFrame() {
        const raf = (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function')
            ? window.requestAnimationFrame.bind(window)
            : null;

        if (raf) return raf;

        if (this.canvas && typeof this.canvas.requestAnimationFrame === 'function') {
            return this.canvas.requestAnimationFrame.bind(this.canvas);
        }

        return null;
    }

    loop() {
        // Ensure viewport is up to date (handling resizes)
        this.updateViewport();
        this.updateUiLayout();
        this.renderer.render();

        if (this._requestAnimationFrame) {
            this._requestAnimationFrame(this._boundLoop);
        }
    }

    getLogicalSize() {
        if (this.canvas && typeof this.canvas.logicalWidth === 'number' && typeof this.canvas.logicalHeight === 'number') {
            return { width: this.canvas.logicalWidth, height: this.canvas.logicalHeight };
        }

        return { width: this.canvas.width, height: this.canvas.height };
    }

    updateUiLayout() {
        // Use Design Resolution for layout
        const width = GameConfig.DESIGN_WIDTH;
        const height = GameConfig.DESIGN_HEIGHT;

        const ui = GameConfig.UI;
        const margin = ui.MARGIN;

        const headerX = margin;
        const headerY = margin + 40; // Add top safety margin
        const headerW = width - margin * 2;
        const headerH = ui.HEADER_HEIGHT;

        // Bottom Safe Area: Ensure controls are above bottom edge
        const bottomSafeMargin = 60;
        const bottomAreaH = ui.BOTTOM_AREA_HEIGHT;
        const bottomY = height - bottomAreaH - bottomSafeMargin;

        const diceRowY = bottomY;
        const diceSize = ui.DICE_SIZE;
        const diceGap = ui.DICE_GAP;
        const diceRowW = diceSize * 3 + diceGap * 2;
        const diceRowX = Math.floor((width - diceRowW) / 2);

        const slotRowY = diceRowY + diceSize + 30;
        const slotW = ui.SLOT_WIDTH;
        const slotH = ui.SLOT_HEIGHT;
        const slotGap = ui.SLOT_GAP;
        const slotsRowW = slotW * 3 + slotGap * 2;
        const slotsX = Math.floor((width - slotsRowW) / 2);

        const buttonW = ui.BUTTON_WIDTH;
        const buttonH = ui.BUTTON_HEIGHT;
        const buttonX = Math.floor((width - buttonW) / 2);
        const buttonY = slotRowY + slotH + 30;

        const betweenPanelW = Math.min(600, width - margin * 2);
        const betweenPanelH = 300;
        const betweenPanelX = Math.floor((width - betweenPanelW) / 2);
        const betweenPanelY = Math.floor((height - betweenPanelH) / 2);

        this.gameState.ui.layout = {
            header: { x: headerX, y: headerY, w: headerW, h: headerH },
            diceArea: { x: diceRowX, y: diceRowY, w: diceRowW, h: diceSize },
            dice: {
                d1: { x: diceRowX, y: diceRowY, w: diceSize, h: diceSize },
                d2: { x: diceRowX + diceSize + diceGap, y: diceRowY, w: diceSize, h: diceSize },
                d3: { x: diceRowX + (diceSize + diceGap) * 2, y: diceRowY, w: diceSize, h: diceSize }
            },
            slots: {
                footwork: { x: slotsX, y: slotRowY, w: slotW, h: slotH },
                subjugation: { x: slotsX + slotW + slotGap, y: slotRowY, w: slotW, h: slotH },
                goldenBell: { x: slotsX + (slotW + slotGap) * 2, y: slotRowY, w: slotW, h: slotH }
            },
            primaryButton: { x: buttonX, y: buttonY, w: buttonW, h: buttonH },
            betweenLevels: {
                panel: { x: betweenPanelX, y: betweenPanelY, w: betweenPanelW, h: betweenPanelH },
                heal: { x: betweenPanelX + 40, y: betweenPanelY + 180, w: 200, h: 80 },
                growth: { x: betweenPanelX + betweenPanelW - 40 - 200, y: betweenPanelY + 180, w: 200, h: 80 }
            }
        };
    }

    hitTestRect(x, y, rect) {
        return rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
    }

    handleUiPointer(x, y) {
        const layout = this.gameState.ui && this.gameState.ui.layout ? this.gameState.ui.layout : null;
        if (!layout) return false;

        return this.onPointerDown(x, y);
    }

    onPointerDown(x, y) {
        const layout = this.gameState.ui.layout;

        if (this.gameState.phase === 'energy') {
            for (const die of this.gameState.energyDice) {
                const rect = layout.dice[die.id];
                if (rect && this.hitTestRect(x, y, rect)) {
                    this.gameState.ui.draggingDiceId = die.id;
                    this.gameState.ui.dragX = x;
                    this.gameState.ui.dragY = y;
                    this.gameState.ui.dragOffsetX = x - rect.x;
                    this.gameState.ui.dragOffsetY = y - rect.y;
                    return true;
                }
            }
        }

        if (layout.primaryButton && this.hitTestRect(x, y, layout.primaryButton)) {
            if (this.gameState.phase === 'energy') {
                const ok = this.turnSystem.beginAdventurerPhase();
                if (!ok) console.log('请先分配三颗道行骰子');
                return true;
            }

            if (this.gameState.phase === 'adventurer') {
                this.endTurn();
                return true;
            }

            if (this.gameState.phase === 'between_levels') {
                this.applyBetweenLevelChoice('heal');
                return true;
            }

            return true;
        }

        if (this.gameState.phase === 'between_levels') {
            const choice = this.hitTestBetweenLevelChoice(x, y);
            if (choice) {
                this.applyBetweenLevelChoice(choice);
                return true;
            }
        }

        return false;
    }

    hitTestBetweenLevelChoice(x, y) {
        const layout = this.gameState.ui.layout;
        if (!layout || !layout.betweenLevels) return null;

        if (this.hitTestRect(x, y, layout.betweenLevels.heal)) return 'heal';
        if (this.hitTestRect(x, y, layout.betweenLevels.growth)) return 'growth';
        return null;
    }

    applyBetweenLevelChoice(choice) {
        if (this.gameState.phase !== 'between_levels') return false;

        if (choice === 'heal') {
            this.gameState.player.hp = this.gameState.player.maxHp;
        } else if (choice === 'growth') {
            this.gameState.player.baseSpeed += 1;
        } else {
            return false;
        }

        this.loadLevel(Level1);
        this.turnSystem.startTurn();
        this.gameState.phase = 'energy';
        return true;
    }

    onPointerMove(x, y) {
        if (!this.gameState.ui.draggingDiceId) return false;
        this.gameState.ui.dragX = x;
        this.gameState.ui.dragY = y;
        return true;
    }

    onPointerUp(x, y) {
        const dieId = this.gameState.ui.draggingDiceId;
        if (!dieId) return false;

        const layout = this.gameState.ui.layout;
        let assigned = false;

        for (const key of Object.keys(layout.slots)) {
            const rect = layout.slots[key];
            if (rect && this.hitTestRect(x, y, rect)) {
                assigned = this.turnSystem.assignDieToSlot(dieId, key);
                break;
            }
        }

        if (!assigned) {
            this.turnSystem.clearDieAssignment(dieId);
        }

        this.gameState.ui.draggingDiceId = null;
        this.gameState.ui.dragX = 0;
        this.gameState.ui.dragY = 0;
        this.gameState.ui.dragOffsetX = 0;
        this.gameState.ui.dragOffsetY = 0;
        return true;
    }

    handleTileClick(gx, gy) {
        if (this.gameState.phase !== 'adventurer') return;

        if (gx < 0 || gx >= this.gameState.grid.cols || gy < 0 || gy >= this.gameState.grid.rows) {
            return;
        }

        this.tryMoveTo(gx, gy);
    }

    tryMoveTo(gx, gy) {
        const p = this.gameState.player;
        const dx = gx - p.x;
        const dy = gy - p.y;

        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return false;
        if (dx === 0 && dy === 0) return false;

        const cost = this.turnSystem.getMoveCost(p.x, p.y, gx, gy);
        if (!isFinite(cost)) return false;
        if (this.turnSystem.isBlocked(gx, gy)) return false;

        const ok = this.turnSystem.spendFootwork(cost);
        if (!ok) return false;

        p.x = gx;
        p.y = gy;

        if (p.x === this.gameState.exit.x && p.y === this.gameState.exit.y) {
            this.gameState.phase = 'between_levels';
        }

        return true;
    }

    endTurn() {
        if (this.gameState.phase !== 'adventurer') return;
        this.turnSystem.executeEndTurn();
    }
}
