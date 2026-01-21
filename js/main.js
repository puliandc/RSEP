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

        this._boundLoop = this.loop.bind(this);
        this._requestAnimationFrame = this.resolveRequestAnimationFrame();

        this.loadLevel(Level1);
        this.start();
    }

    loadLevel(levelData) {
        this.gameState.levelIndex = levelData.id;
        this.gameState.grid = levelData.gridSize;
        this.gameState.walls = [...levelData.walls];
        this.gameState.monsters = levelData.monsters.map(m => ({ ...m }));
        this.gameState.player.x = levelData.playerStart.x;
        this.gameState.player.y = levelData.playerStart.y;
        this.gameState.exit = levelData.exitPosition;

        console.log("关卡加载成功:", levelData.name);
    }

    start() {
        this.turnSystem.startTurn();
        this.loop();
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
        this.renderer.render();

        if (this._requestAnimationFrame) {
            this._requestAnimationFrame(this._boundLoop);
        }
    }

    handleTileClick(gx, gy) {
        if (!this.gameState.isPlayerTurn) return;

        // 边界检查
        if (gx < 0 || gx >= this.gameState.grid.cols || gy < 0 || gy >= this.gameState.grid.rows) {
            // 检查是否点击了 UI 按钮在 InputManager 中已预处理
            return;
        }

        const p = this.gameState.player;
        const dist = Math.abs(p.x - gx) + Math.abs(p.y - gy);
        const speed = p.baseSpeed + this.gameState.dice.speed;

        if (dist <= speed) {
            p.x = gx;
            p.y = gy;
            const predictedDmg = this.turnSystem.predictDamage(gx, gy);
            console.log(`移动至 (${gx},${gy})。下回合预期伤害: ${predictedDmg}`);
        } else {
            console.log("距离不足！");
        }
    }

    endTurn() {
        if (!this.gameState.isPlayerTurn) return;
        this.gameState.isPlayerTurn = false;
        this.turnSystem.executeEndTurn();
    }
}
