import { GameState } from './GameState.js';
import { GameConfig } from './GameConfig.js';
import { TurnSystem } from './TurnSystem.js';
import { Renderer } from './render/Renderer.js';
import { InputManager } from './InputManager.js';
import { LevelData } from './levels/LevelData.js';
import { ToastManager } from './ToastManager.js';
import { AnimationManager } from './AnimationManager.js';
import { ClassData } from './ClassSystem.js';
import { EventBus } from './core/EventBus.js';
import { ImageLoader } from './ImageLoader.js';
import { SpriteAnimationManager } from './SpriteAnimationManager.js';
import { AudioManager } from './AudioManager.js';
import DieComponent from './render/ui/DieComponent.js';
import ButtonComponent from './render/ui/ButtonComponent.js';
import SlotComponent from './render/ui/SlotComponent.js';
import PanelComponent from './render/ui/PanelComponent.js';
import HeaderPanel from './render/ui/HeaderPanel.js';

const TILE_SUBPACKAGE_NAME = 'tiles';
const FLOOR_TILE_MANIFEST_PATH = 'assets/tiles/dungeon_tiles/tile-manifest.json';
const OBSTACLE_TILE_MANIFEST_PATH = 'assets/tiles/obstacles/tile-manifest.json';
const EXIT_TILE_PATH = 'assets/tiles/exit.png';
const TILE_CACHE_KEYS = {
    floor: 'floor',
    obstacle: 'obstacle'
};
const SINGLE_IMAGE_KEYS = {
    exit: 'exit'
};
const UI_IMAGE_MANIFEST = {
    title_scroll: 'assets/ui/title_scroll.jpg',
    portrait_swordMaster: 'assets/ui/portrait_swordMaster.jpg',
    portrait_xingtianWarrior: 'assets/ui/portrait_xingtianWarrior.jpg',
    portrait_maoshanDaoist: 'assets/ui/portrait_maoshanDaoist.jpg',
    portrait_geomancer: 'assets/ui/portrait_geomancer.jpg',
    banner_victory: 'assets/ui/banner_victory.jpg',
    banner_gameover: 'assets/ui/banner_gameover.jpg',
    banner_shrine: 'assets/ui/banner_shrine.jpg'
};
const CLASS_ORDER = ['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer'];
const CLASS_SPRITE_MAP = {
    swordMaster: 'sword-master',
    xingtianWarrior: 'xingtian-warrior',
    maoshanDaoist: 'maoshan-daoist',
    geomancer: 'geomancer'
};
const MONSTER_SPRITE_MAP = {
    giantScorpion: 'giant-scorpion',
    flyingHead: 'flying-head',
    mandrill: 'mandrill',
    dragon: 'dragon'
};
const PLAYER_STEP_DURATION = 145;
const RECORD_STORAGE_KEY = 'rsep_best_record_v1';

export default class Main {
    constructor() {
        /**
         * 环境适配：优先使用 wx.createCanvas (微信小游戏)
         * 否则使用浏览器高精度 DPR 画布与响应式画轴舞台
         */
        this.canvas = null;
        this.isWeChatGame = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
        if (this.isWeChatGame) {
            this.canvas = wx.createCanvas();

            const sysInfo = wx.getSystemInfoSync();
            this.dpr = typeof sysInfo.pixelRatio === 'number' && sysInfo.pixelRatio > 0 ? sysInfo.pixelRatio : 1;
            this.logicalWidth = sysInfo.windowWidth;
            this.logicalHeight = sysInfo.windowHeight;

            this.canvas.width = Math.floor(this.logicalWidth * this.dpr);
            this.canvas.height = Math.floor(this.logicalHeight * this.dpr);
        } else {
            this.canvas = document.getElementById('gameCanvas');
            if (!this.canvas) {
                this.canvas = document.createElement('canvas');
                this.canvas.id = 'gameCanvas';
                document.body.appendChild(this.canvas);
            }
            this.logicalWidth = 750;
            this.logicalHeight = 1334;
            this.dpr = 1;
            this.syncBrowserCanvasSize();
        }

        this.gameState = new GameState();
        this.eventBus = new EventBus();
        this.audioManager = new AudioManager();
        this.gameState.audioMuted = this.audioManager.muted;
        this.gameState.bestRecord = this.loadBestRecord();

        this.eventBus.on('AUDIO_SFX', (data) => {
            if (data && data.name) {
                this.audioManager.play(data.name, data);
            }
        });
        this.eventBus.on('GAME_OVER', () => {
            this.recordRunEnd(false);
        });

        this.gameState.toastManager = new ToastManager(this.eventBus);
        this.gameState.animationManager = new AnimationManager(this.eventBus);
        this.imageLoader = new ImageLoader(this.eventBus);
        this.gameState.imageLoader = this.imageLoader;
        this.spriteAnimationManager = new SpriteAnimationManager(this.eventBus);
        this.gameState.spriteAnimationManager = this.spriteAnimationManager;
        this.turnSystem = new TurnSystem(this.gameState, this.eventBus);
        this.gameState.turnSystem = this.turnSystem;
        this.renderer = new Renderer(this.canvas, this.gameState, this.dpr, this.logicalWidth, this.logicalHeight);
        this.inputManager = new InputManager(this.canvas, this);

        this.viewport = { scale: 1, offsetX: 0, offsetY: 0 };
        this.updateViewport();

        this.drag = {
            dieId: null,
            startX: 0,
            startY: 0,
            moved: false
        };

        this.uiComponents = {};

        if (!this.isWeChatGame && typeof window !== 'undefined') {
            window.__RSEP_GAME__ = this;
            this._boundResize = () => {
                this.syncBrowserCanvasSize();
                if (this.renderer) {
                    this.renderer.resize(this.logicalWidth, this.logicalHeight, this.dpr);
                }
                this.updateViewport();
            };
            window.addEventListener('resize', this._boundResize);

            this._boundKeyDown = this.handleKeyDown.bind(this);
            window.addEventListener('keydown', this._boundKeyDown);
        }

        this._boundLoop = this.loop.bind(this);
        this._requestAnimationFrame = this.resolveRequestAnimationFrame();

        this.loadLevel(LevelData[0], { showBanner: false });
        this.loadUiAssets();
        this.loadSprites();
        this.loadTiles();
        this.start();
    }

    syncBrowserCanvasSize() {
        if (this.isWeChatGame || !this.canvas || typeof window === 'undefined') return;

        const container = this.canvas.parentElement;
        const rect = container && typeof container.getBoundingClientRect === 'function'
            ? container.getBoundingClientRect()
            : null;

        const cssW = (rect && rect.width > 120) ? rect.width : window.innerWidth;
        const cssH = (rect && rect.height > 180) ? rect.height : window.innerHeight;

        this.logicalWidth = Math.max(300, Math.floor(cssW));
        this.logicalHeight = Math.max(400, Math.floor(cssH));
        this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

        this.canvas.width = Math.floor(this.logicalWidth * this.dpr);
        this.canvas.height = Math.floor(this.logicalHeight * this.dpr);
        this.canvas.style.width = `${this.logicalWidth}px`;
        this.canvas.style.height = `${this.logicalHeight}px`;
    }

    loadBestRecord() {
        const fallback = {
            bestFloor: 1,
            victories: 0,
            clearedClasses: [],
            fastestTurns: null
        };
        try {
            if (typeof localStorage !== 'undefined') {
                const raw = localStorage.getItem(RECORD_STORAGE_KEY);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    return {
                        bestFloor: Math.max(1, Number(parsed.bestFloor) || 1),
                        victories: Math.max(0, Number(parsed.victories) || 0),
                        clearedClasses: Array.isArray(parsed.clearedClasses) ? parsed.clearedClasses : [],
                        fastestTurns: parsed.fastestTurns || null
                    };
                }
            }
        } catch (e) { }
        return fallback;
    }

    saveBestRecord() {
        try {
            if (typeof localStorage !== 'undefined' && this.gameState.bestRecord) {
                localStorage.setItem(RECORD_STORAGE_KEY, JSON.stringify(this.gameState.bestRecord));
            }
        } catch (e) { }
    }

    recordRunEnd(isVictory = false) {
        const rec = this.gameState.bestRecord || this.loadBestRecord();
        rec.bestFloor = Math.max(rec.bestFloor || 1, this.gameState.levelIndex || 1);
        if (isVictory) {
            rec.victories = (rec.victories || 0) + 1;
            const cls = this.gameState.player.class;
            if (cls && !rec.clearedClasses.includes(cls)) {
                rec.clearedClasses.push(cls);
            }
            const turns = this.gameState.stats ? this.gameState.stats.turnsTaken : null;
            if (turns && (!rec.fastestTurns || turns < rec.fastestTurns)) {
                rec.fastestTurns = turns;
            }
        }
        this.gameState.bestRecord = rec;
        this.saveBestRecord();
    }

    loadLevel(levelData, options = {}) {
        const { showBanner = true } = options;

        this.gameState.levelIndex = levelData.id;
        this.gameState.levelName = levelData.name || '未知画境';
        this.gameState.levelSubtitle = levelData.subtitle || '';
        this.gameState.grid = levelData.gridSize;
        this.gameState.walls = [...levelData.walls];

        this.gameState.monsters = levelData.monsters.map(m => ({
            ...m,
            maxHp: m.hp,
            spriteId: MONSTER_SPRITE_MAP[m.type] || null
        }));
        this.gameState.player.x = levelData.playerStart.x;
        this.gameState.player.y = levelData.playerStart.y;
        this.gameState.player.visualX = this.gameState.player.x;
        this.gameState.player.visualY = this.gameState.player.y;
        this.gameState.player.isMoving = false;
        this.gameState.exit = levelData.exitPosition;
        this.gameState.levelSkillUsed = false;
        this.gameState.swordMasterArmed = false;

        if (this.gameState.ui) {
            this.gameState.ui.inspectedMonsterId = null;
            this.gameState.ui.selectedDiceId = null;
            this.gameState.ui.hoveredTile = null;
            this.gameState.ui.hoveredSlot = null;
            if (showBanner) {
                this.gameState.ui.chapterBannerUntil = Date.now() + 1800;
            }
        }

        if (this.gameState.bestRecord) {
            this.gameState.bestRecord.bestFloor = Math.max(
                this.gameState.bestRecord.bestFloor || 1,
                levelData.id
            );
            this.saveBestRecord();
        }

        this.gameState.monsters.forEach(monster => {
            const spriteId = monster.spriteId;
            if (spriteId && this.spriteAnimationManager && this.spriteAnimationManager.spriteCache.has(spriteId)) {
                this.spriteAnimationManager.playAnimation(monster.id, spriteId, 'idle', { loop: true });
            }
        });

        this.randomizeTileMaps();

        if (this.renderer) {
            this.renderer.gridDirty = true;
        }

        this.updateUiLayout();
    }

    randomizeTileMaps() {
        if (!this.gameState || !this.gameState.grid) return;

        const { rows, cols } = this.gameState.grid;
        const floorCount = this.gameState.tileSetSizes.floor || 0;
        const obstacleCount = this.gameState.tileSetSizes.obstacle || 0;

        this.gameState.clearTileImageMap();
        this.gameState.clearWallImageMap();

        const wallSet = new Set(this.gameState.walls.map(w => `${w.x},${w.y}`));
        const exitKey = `${this.gameState.exit.x},${this.gameState.exit.y}`;

        for (let x = 0; x < cols; x++) {
            for (let y = 0; y < rows; y++) {
                const key = `${x},${y}`;

                if (key !== exitKey && floorCount > 0) {
                    const tileIndex = Math.floor(Math.random() * floorCount);
                    this.gameState.setTileImage(x, y, tileIndex);
                }

                if (wallSet.has(key) && obstacleCount > 0) {
                    const obstacleIndex = Math.floor(Math.random() * obstacleCount);
                    this.gameState.setWallImage(x, y, obstacleIndex);
                }
            }
        }
    }

    async loadUiAssets() {
        const entries = Object.entries(UI_IMAGE_MANIFEST);
        await Promise.all(entries.map(async ([key, path]) => {
            try {
                const img = await this.imageLoader.loadImage(path, 2);
                this.imageLoader.setSingleImage(key, img);
            } catch (err) {
                console.warn(`[Main] Failed to load UI image ${key} (${path}):`, err && err.message ? err.message : err);
            }
        }));
    }

    async loadSprites() {
        const manifestPaths = [];

        Object.values(CLASS_SPRITE_MAP).forEach((spriteName) => {
            manifestPaths.push(`assets/sprites/adventurer/${spriteName}/sprite-manifest.json`);
        });

        Object.values(MONSTER_SPRITE_MAP).forEach((spriteName) => {
            manifestPaths.push(`assets/sprites/monster/${spriteName}/sprite-manifest.json`);
        });

        const loadPromises = manifestPaths.map(async (path) => {
            try {
                let manifest;

                if (this.isWeChatGame) {
                    manifest = await new Promise((resolve, reject) => {
                        const fs = wx.getFileSystemManager();
                        fs.readFile({
                            filePath: path,
                            encoding: 'utf8',
                            success: (res) => {
                                try {
                                    const data = JSON.parse(res.data);
                                    resolve(data);
                                } catch (e) {
                                    reject(new Error(`Failed to parse JSON for ${path}: ${e.message}`));
                                }
                            },
                            fail: (err) => {
                                reject(new Error(`Failed to read file ${path}: ${err.errMsg}`));
                            }
                        });
                    });
                } else {
                    const response = await fetch(path);
                    if (!response.ok) {
                        throw new Error(`Failed to fetch ${path}: ${response.status}`);
                    }
                    manifest = await response.json();
                }

                const basePath = path.lastIndexOf('/') >= 0 ? path.slice(0, path.lastIndexOf('/')) : '';
                if (manifest && typeof manifest === 'object') {
                    manifest.basePath = basePath;
                }
                await this.spriteAnimationManager.loadSpriteManifest(manifest);
            } catch (error) {
                console.warn(`Failed to load sprite manifest ${path}:`, error);
                return null;
            }
        });

        await Promise.all(loadPromises);

        if (this.eventBus) {
            this.eventBus.emit('SPRITE_LOADING_COMPLETE', {
                total: manifestPaths.length,
                loaded: manifestPaths.length
            });
        }

        this.gameState.monsters.forEach(monster => {
            const spriteId = MONSTER_SPRITE_MAP[monster.type];
            if (spriteId) {
                this.spriteAnimationManager.playAnimation(monster.id, spriteId, 'idle', { loop: true });
            }
        });

        if (this.gameState.player.class) {
            const spriteId = this.gameState.player.spriteId || CLASS_SPRITE_MAP[this.gameState.player.class];
            if (spriteId) {
                this.spriteAnimationManager.playAnimation('player', spriteId, 'idle', { loop: true });
            }
        }
    }

    async loadTiles() {
        const floorManifestPath = FLOOR_TILE_MANIFEST_PATH;
        const obstacleManifestPath = OBSTACLE_TILE_MANIFEST_PATH;

        const readJson = async (filePath) => {
            if (this.isWeChatGame) {
                return await new Promise((resolve, reject) => {
                    const fs = wx.getFileSystemManager();
                    fs.readFile({
                        filePath,
                        encoding: 'utf8',
                        success: (res) => {
                            try {
                                resolve(JSON.parse(res.data));
                            } catch (e) {
                                reject(new Error(`Failed to parse JSON for ${filePath}: ${e.message}`));
                            }
                        },
                        fail: (err) => {
                            reject(new Error(`Failed to read file ${filePath}: ${err.errMsg || err}`));
                        }
                    });
                });
            }

            const response = await fetch(filePath);
            if (!response.ok) {
                throw new Error(`Failed to fetch ${filePath}: ${response.status}`);
            }
            return await response.json();
        };

        try {
            if (this.isWeChatGame && typeof wx !== 'undefined' && typeof wx.loadSubpackage === 'function') {
                try {
                    await new Promise((resolve, reject) => {
                        wx.loadSubpackage({
                            name: TILE_SUBPACKAGE_NAME,
                            success: (res) => resolve(res),
                            fail: (err) => reject(err)
                        });
                    });
                } catch (error) { }
            }

            let floorManifest = null;
            let obstacleManifest = null;

            try {
                floorManifest = await readJson(floorManifestPath);
            } catch (error) {
                console.warn('[Main] Failed to load floor tile manifest', error.message || error);
            }

            try {
                obstacleManifest = await readJson(obstacleManifestPath);
            } catch (error) {
                console.warn('[Main] Failed to load obstacle tile manifest', error.message || error);
            }

            if (floorManifest && Array.isArray(floorManifest.tiles)) {
                if (!floorManifest.basePath) {
                    floorManifest.basePath = floorManifestPath.slice(0, floorManifestPath.lastIndexOf('/'));
                }
                await this.imageLoader.preloadTiles(floorManifest, { cacheKey: TILE_CACHE_KEYS.floor });
                this.gameState.tileSetSizes.floor = floorManifest.tiles.length;
            }

            if (obstacleManifest && Array.isArray(obstacleManifest.tiles)) {
                if (!obstacleManifest.basePath) {
                    obstacleManifest.basePath = obstacleManifestPath.slice(0, obstacleManifestPath.lastIndexOf('/'));
                }
                await this.imageLoader.preloadTiles(obstacleManifest, { cacheKey: TILE_CACHE_KEYS.obstacle });
                this.gameState.tileSetSizes.obstacle = obstacleManifest.tiles.length;
            }

            try {
                const exitImage = await this.imageLoader.loadImage(EXIT_TILE_PATH);
                this.imageLoader.setSingleImage(SINGLE_IMAGE_KEYS.exit, exitImage);
            } catch (error) {
                console.warn('[Main] Failed to load exit tile', error.message || error);
            }

            if (this.gameState.tileSetSizes.floor > 0 || this.gameState.tileSetSizes.obstacle > 0) {
                this.randomizeTileMaps();
            }

            if (this.renderer) {
                this.renderer.gridDirty = true;
            }
        } catch (error) {
            const message = error && (error.message || error.errMsg || error.toString());
            console.warn('[Main] Failed to load tiles:', message || error || {});
        }
    }

    start() {
        this.updateViewport();
        this.gameState.phase = 'title';
        this.updateUiLayout();
        this.syncAudioTheme();
        this.loop();
    }

    syncAudioTheme() {
        if (!this.audioManager) return;
        const phase = this.gameState.phase;
        const lvl = this.gameState.levelIndex || 1;

        if (phase === 'title' || phase === 'class_selection') {
            this.audioManager.setTheme('title', 1);
        } else if (phase === 'victory') {
            this.audioManager.setTheme('victory', lvl);
        } else if (phase === 'game_over') {
            this.audioManager.setTheme('gameover', lvl);
        } else {
            const isBoss = (lvl % 4 === 0);
            this.audioManager.setTheme(isBoss ? 'boss' : 'explore', lvl);
        }
    }

    updateViewport() {
        const size = this.getLogicalSize();
        const designW = GameConfig.DESIGN_WIDTH;
        const designH = GameConfig.DESIGN_HEIGHT;

        const scale = Math.min(size.width / designW, size.height / designH);
        const offsetX = (size.width - designW * scale) / 2;
        const offsetY = (size.height - designH * scale) / 2;

        this.viewport = { scale, offsetX, offsetY };
        if (this.renderer) {
            this.renderer.viewport = this.viewport;
            this.renderer.gridDirty = true;
        }
    }

    transformToVirtual(screenX, screenY) {
        const x = (screenX - this.viewport.offsetX) / this.viewport.scale;
        const y = (screenY - this.viewport.offsetY) / this.viewport.scale;
        return { x, y };
    }

    resolveRequestAnimationFrame() {
        if (typeof requestAnimationFrame === 'function') {
            return (callback) => requestAnimationFrame(callback);
        }
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            return (callback) => window.requestAnimationFrame(callback);
        }
        if (this.canvas && typeof this.canvas.requestAnimationFrame === 'function') {
            return (callback) => this.canvas.requestAnimationFrame(callback);
        }
        return function (callback) {
            return setTimeout(callback, 1000 / 60);
        };
    }

    loop() {
        if (this.turnSystem && typeof this.turnSystem.update === 'function') {
            this.turnSystem.update();
        }

        if (this.gameState.animationManager) {
            this.gameState.animationManager.update();
        }

        if (this.spriteAnimationManager) {
            this.spriteAnimationManager.update();
        }

        this.syncAudioTheme();

        if (this.renderer) {
            this.renderer.render();
        }

        this._requestAnimationFrame(this._boundLoop);
    }

    getLogicalSize() {
        if (typeof this.logicalWidth === 'number' && typeof this.logicalHeight === 'number') {
            return { width: this.logicalWidth, height: this.logicalHeight };
        }
        return { width: this.canvas.width, height: this.canvas.height };
    }

    updateUiLayout() {
        const width = GameConfig.DESIGN_WIDTH;
        const ui = GameConfig.UI;
        const margin = ui.MARGIN;

        // 1. Header & Top-right Quick Utility Buttons
        const headerX = margin;
        const headerY = ui.HEADER_Y;
        const headerW = width - margin * 2;
        const headerH = ui.HEADER_HEIGHT;

        const topButtons = {
            mute: { x: 558, y: 44, w: 46, h: 46 },
            help: { x: 612, y: 44, w: 46, h: 46 },
            menu: { x: 666, y: 44, w: 46, h: 46 }
        };

        // 2. Threat & Tactical Hint Bar
        const threatBar = {
            x: margin,
            y: ui.THREAT_BAR_Y,
            w: width - margin * 2,
            h: ui.THREAT_BAR_HEIGHT
        };

        // 3. Skill Button & Auto-Assign Button
        const skillButton = {
            x: ui.SKILL_BUTTON_X,
            y: ui.SKILL_BUTTON_Y,
            w: ui.SKILL_BUTTON_WIDTH,
            h: ui.SKILL_BUTTON_HEIGHT
        };
        const autoAssignBtn = {
            x: width - margin - 134,
            y: ui.SKILL_BUTTON_Y,
            w: 134,
            h: ui.SKILL_BUTTON_HEIGHT
        };

        // 4. Dice Tray & 3 Energy Dice
        const diceRowY = ui.DICE_ROW_Y;
        const diceSize = ui.DICE_SIZE;
        const diceGap = ui.DICE_GAP;
        const diceRowW = diceSize * 3 + diceGap * 2;
        const diceRowX = Math.floor((width - diceRowW) / 2);

        // 5. Four Attribute Slots (轻功 · 降伏 · 护体 · 射程)
        const slotRowY = ui.SLOT_ROW_Y;
        const slotW = ui.SLOT_WIDTH;
        const slotH = ui.SLOT_HEIGHT;
        const slotGap = ui.SLOT_GAP;
        const slotsRowW = slotW * 4 + slotGap * 3;
        const slotsX = Math.floor((width - slotsRowW) / 2);

        // 6. Primary Action Button
        const buttonW = ui.BUTTON_WIDTH;
        const buttonH = ui.BUTTON_HEIGHT;
        const buttonX = Math.floor((width - buttonW) / 2);
        const buttonY = ui.BUTTON_Y;

        // 7. Title Screen
        const titleScreen = {
            startBtn: { x: 145, y: 1006, w: 460, h: 100 },
            helpBtn: { x: 145, y: 1126, w: 220, h: 72 },
            audioBtn: { x: 385, y: 1126, w: 220, h: 72 }
        };

        // 8. Class Selection Screen
        const cTitleY = ui.CLASS_TITLE_Y;
        const cShowY = ui.CLASS_SHOWCASE_Y;
        const cShowW = ui.CLASS_SHOWCASE_WIDTH;
        const cShowH = ui.CLASS_SHOWCASE_HEIGHT;
        const cShowX = Math.floor((width - cShowW) / 2);

        const cSelY = ui.CLASS_SELECTION_Y;
        const cBtnW = ui.CLASS_BTN_WIDTH;
        const cBtnH = ui.CLASS_BTN_HEIGHT;
        const cBtnGap = ui.CLASS_BTN_GAP;
        const totalBtnW = CLASS_ORDER.length * cBtnW + (CLASS_ORDER.length - 1) * cBtnGap;
        const cBtnStartX = Math.floor((width - totalBtnW) / 2);

        const cConfirmW = 520;
        const cConfirmH = 98;
        const cConfirmX = Math.floor((width - cConfirmW) / 2);
        const cConfirmY = ui.CLASS_CONFIRM_Y;

        const classRects = {
            title: { x: 0, y: cTitleY, w: width, h: 60 },
            backBtn: { x: cShowX, y: 38, w: 128, h: 52 },
            helpBtn: { x: width - cShowX - 116, y: 38, w: 116, h: 52 },
            showcase: { x: cShowX, y: cShowY, w: cShowW, h: cShowH },
            showcaseStage: { x: cShowX + 28 + 296 + 22, y: cShowY + 104, w: cShowW - 296 - 78, h: 186 },
            icons: {},
            confirmBtn: { x: cConfirmX, y: cConfirmY, w: cConfirmW, h: cConfirmH }
        };

        CLASS_ORDER.forEach((id, index) => {
            classRects.icons[id] = {
                x: cBtnStartX + index * (cBtnW + cBtnGap),
                y: cSelY,
                w: cBtnW,
                h: cBtnH
            };
        });

        // 9. Between Levels Shrine & Upgrade Modal
        const bPanelX = 45;
        const bPanelY = 220;
        const bPanelW = 660;
        const bPanelH = 730;

        const betweenLevels = {
            panel: { x: bPanelX, y: bPanelY, w: bPanelW, h: bPanelH },
            heal: { x: bPanelX + 18, y: bPanelY + 430, w: 302, h: 150 },
            growth: { x: bPanelX + 340, y: bPanelY + 430, w: 302, h: 150 },
            upgradeOptions: {
                speed: { x: bPanelX + 18, y: bPanelY + 416, w: 302, h: 94 },
                attack: { x: bPanelX + 340, y: bPanelY + 416, w: 302, h: 94 },
                defense: { x: bPanelX + 18, y: bPanelY + 524, w: 302, h: 94 },
                range: { x: bPanelX + 340, y: bPanelY + 524, w: 302, h: 94 }
            },
            backToChoice: { x: bPanelX + 140, y: bPanelY + 638, w: 380, h: 60 }
        };

        // 10. Victory & Game Over Modal
        const ePanelX = 45;
        const ePanelY = 210;
        const ePanelW = 660;
        const ePanelH = 740;
        const endGame = {
            panel: { x: ePanelX, y: ePanelY, w: ePanelW, h: ePanelH },
            retryBtn: { x: ePanelX + 20, y: ePanelY + 570, w: 300, h: 104 },
            menuBtn: { x: ePanelX + 340, y: ePanelY + 570, w: 300, h: 104 }
        };

        // 11. Help & Bestiary Modal
        const hPanelX = 35;
        const hPanelY = 95;
        const hPanelW = 680;
        const hPanelH = 980;
        const helpModal = {
            panel: { x: hPanelX, y: hPanelY, w: hPanelW, h: hPanelH },
            rulesTab: { x: hPanelX + 28, y: hPanelY + 73, w: 302, h: 58 },
            bestiaryTab: { x: hPanelX + 350, y: hPanelY + 73, w: 302, h: 58 },
            closeBtn: { x: hPanelX + 140, y: hPanelY + 863, w: 400, h: 78 }
        };

        this.gameState.ui.layout = {
            titleScreen,
            classSelection: classRects,
            header: { x: headerX, y: headerY, w: headerW, h: headerH },
            topButtons,
            threatBar,
            skillButton,
            autoAssignBtn,
            diceArea: { x: diceRowX, y: diceRowY, w: diceRowW, h: diceSize },
            dice: {
                d1: { x: diceRowX, y: diceRowY, w: diceSize, h: diceSize },
                d2: { x: diceRowX + diceSize + diceGap, y: diceRowY, w: diceSize, h: diceSize },
                d3: { x: diceRowX + (diceSize + diceGap) * 2, y: diceRowY, w: diceSize, h: diceSize }
            },
            slots: {
                footwork: { x: slotsX, y: slotRowY, w: slotW, h: slotH },
                subjugation: { x: slotsX + slotW + slotGap, y: slotRowY, w: slotW, h: slotH },
                goldenBell: { x: slotsX + (slotW + slotGap) * 2, y: slotRowY, w: slotW, h: slotH },
                range: { x: slotsX + (slotW + slotGap) * 3, y: slotRowY, w: slotW, h: slotH }
            },
            primaryButton: { x: buttonX, y: buttonY, w: buttonW, h: buttonH },
            betweenLevels,
            endGame,
            helpModal
        };

        this.initializeUiComponents();
        this.updateButtonStates();
    }

    initializeUiComponents() {
        const layout = this.gameState.ui.layout;
        if (!layout) return;

        this.uiComponents.headerPanel = new HeaderPanel(
            {
                x: layout.header.x,
                y: layout.header.y,
                width: layout.header.w,
                height: layout.header.h
            },
            {
                levelIndex: this.gameState.levelIndex,
                levelName: this.gameState.levelName,
                playerHp: this.gameState.player.hp,
                maxHp: this.gameState.player.maxHp,
                phase: this.gameState.phase,
                isBoss: (this.gameState.levelIndex % 4 === 0)
            }
        );

        const slotTypes = ['footwork', 'subjugation', 'goldenBell', 'range'];
        slotTypes.forEach(key => {
            const rect = layout.slots[key];
            if (!rect) return;
            this.uiComponents[key] = new SlotComponent({
                x: rect.x,
                y: rect.y,
                width: rect.w,
                height: rect.h,
                type: key,
                current: 0,
                max: 0,
                assignedCount: 0,
                phase: this.gameState.phase
            });
        });

        ['d1', 'd2', 'd3'].forEach(key => {
            const rect = layout.dice[key];
            if (!rect) return;
            const die = this.gameState.energyDice.find(d => d.id === key);
            this.uiComponents[key] = new DieComponent(
                { x: rect.x, y: rect.y, width: rect.w, height: rect.h },
                die ? die.value : 1,
                false,
                die ? die.isSaved : false
            );
        });

        const button = layout.primaryButton;
        this.uiComponents.primaryButton = new ButtonComponent({
            x: button.x,
            y: button.y,
            width: button.w,
            height: button.h,
            label: GameConfig.TEXT.BEGIN,
            enabled: false,
            primary: true
        });

        if (layout.classSelection) {
            for (const [id, rect] of Object.entries(layout.classSelection.icons)) {
                this.uiComponents[`classIcon_${id}`] = new PanelComponent(rect.x, rect.y, rect.w, rect.h);
            }
        }
    }

    updateButtonStates() {
        if (!this.uiComponents.primaryButton) return;

        const canBegin = this.gameState.phase === 'energy'
            && this.gameState.energyDice.length > 0
            && this.gameState.energyDice.every(d => d.assignedTo);
        const canEnd = this.gameState.phase === 'adventurer';
        const buttonEnabled = canBegin || canEnd;

        let buttonText = GameConfig.TEXT.BEGIN;
        if (this.gameState.phase === 'adventurer') buttonText = GameConfig.TEXT.END_TURN;

        this.uiComponents.primaryButton.setLabel(buttonText);
        this.uiComponents.primaryButton.setEnabled(buttonEnabled);
    }

    hitTestRect(x, y, rect) {
        return Boolean(rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h);
    }

    toggleAudioMute() {
        if (!this.audioManager) return;
        const muted = this.audioManager.toggleMute();
        this.gameState.audioMuted = muted;
    }

    restartCurrentClass() {
        const cls = this.gameState.player.class || 'swordMaster';
        this.verifyAndSelectClass(cls);
    }

    returnToClassSelection() {
        this.gameState.ui.showHelpModal = false;
        this.gameState.ui.upgradeMode = false;
        this.gameState.ui.draggingDiceId = null;
        this.gameState.ui.selectedDiceId = null;
        this.gameState.ui.inspectedMonsterId = null;
        this.gameState.phase = 'class_selection';
        if (this.renderer) {
            this.renderer.fadeAlpha = 0.7;
            this.renderer.fadeState = 'in';
        }
        if (this.audioManager) {
            this.audioManager.play('scroll_open');
        }
    }

    triggerShowcasePreview() {
        const idx = this.gameState.ui.classSelectionIndex || 0;
        const classId = CLASS_ORDER[idx] || 'swordMaster';
        const spriteId = CLASS_SPRITE_MAP[classId];
        if (spriteId && this.spriteAnimationManager) {
            const nextAnim = this._lastPreviewAction === 'attack' ? 'move' : 'attack';
            this._lastPreviewAction = nextAnim;
            this.spriteAnimationManager.playAnimation('showcase', spriteId, nextAnim);
        }
        if (this.audioManager) {
            const sfxMap = {
                swordMaster: 'attack_sword',
                xingtianWarrior: 'attack_axe',
                maoshanDaoist: 'attack_talisman',
                geomancer: 'attack_compass'
            };
            this.audioManager.play(sfxMap[classId] || 'click');
        }
    }

    handleUiPointer(x, y) {
        return this.onPointerDown(x, y);
    }

    onPointerDown(x, y) {
        const layout = this.gameState.ui ? this.gameState.ui.layout : null;
        if (!layout) return false;

        // 1. 最高优先级：破阵法则与百鬼图鉴弹窗
        if (this.gameState.ui.showHelpModal && layout.helpModal) {
            const hm = layout.helpModal;
            if (this.hitTestRect(x, y, hm.rulesTab)) {
                this.gameState.ui.helpTab = 'rules';
                this.audioManager.play('click');
                return true;
            }
            if (this.hitTestRect(x, y, hm.bestiaryTab)) {
                this.gameState.ui.helpTab = 'bestiary';
                this.audioManager.play('click');
                return true;
            }
            if (this.hitTestRect(x, y, hm.closeBtn) || !this.hitTestRect(x, y, hm.panel)) {
                this.gameState.ui.showHelpModal = false;
                this.audioManager.play('click');
                return true;
            }
            return true;
        }

        // 2. 卷首封面页
        if (this.gameState.phase === 'title' && layout.titleScreen) {
            const ts = layout.titleScreen;
            if (this.hitTestRect(x, y, ts.startBtn)) {
                this.gameState.phase = 'class_selection';
                if (this.renderer) {
                    this.renderer.fadeAlpha = 0.75;
                    this.renderer.fadeState = 'in';
                }
                this.audioManager.play('scroll_open');
                return true;
            }
            if (this.hitTestRect(x, y, ts.helpBtn)) {
                this.gameState.ui.showHelpModal = true;
                this.gameState.ui.helpTab = 'rules';
                this.audioManager.play('scroll_open');
                return true;
            }
            if (this.hitTestRect(x, y, ts.audioBtn)) {
                this.toggleAudioMute();
                return true;
            }
            return true;
        }

        // 3. 择派入画页
        if (this.gameState.phase === 'class_selection' && layout.classSelection) {
            const cl = layout.classSelection;

            if (this.hitTestRect(x, y, cl.backBtn)) {
                this.gameState.phase = 'title';
                this.audioManager.play('click');
                return true;
            }

            if (this.hitTestRect(x, y, cl.helpBtn)) {
                this.gameState.ui.showHelpModal = true;
                this.gameState.ui.helpTab = 'rules';
                this.audioManager.play('scroll_open');
                return true;
            }

            for (const [id, rect] of Object.entries(cl.icons)) {
                if (this.hitTestRect(x, y, rect)) {
                    const idx = CLASS_ORDER.indexOf(id);
                    if (idx !== -1) {
                        this.gameState.ui.classSelectionIndex = idx;
                        this.audioManager.play('click');
                    }
                    return true;
                }
            }

            if (this.hitTestRect(x, y, cl.confirmBtn)) {
                const idx = this.gameState.ui.classSelectionIndex || 0;
                this.verifyAndSelectClass(CLASS_ORDER[idx] || 'swordMaster');
                return true;
            }

            if (this.hitTestRect(x, y, cl.showcaseStage)) {
                this.triggerShowcasePreview();
                this.gameState.ui.isSliding = true;
                this.gameState.ui.slideStartX = x;
                return true;
            }

            if (this.hitTestRect(x, y, cl.showcase)) {
                this.gameState.ui.isSliding = true;
                this.gameState.ui.slideStartX = x;
                return true;
            }

            return true;
        }

        // 4. 右上角全局快捷按钮 ([音][典][归])
        if (layout.topButtons) {
            if (this.hitTestRect(x, y, layout.topButtons.mute)) {
                this.toggleAudioMute();
                return true;
            }
            if (this.hitTestRect(x, y, layout.topButtons.help)) {
                this.gameState.ui.showHelpModal = true;
                this.audioManager.play('scroll_open');
                return true;
            }
            if (this.hitTestRect(x, y, layout.topButtons.menu)) {
                this.returnToClassSelection();
                return true;
            }
        }

        // 5. 终局胜负弹窗 (Victory / Game Over)
        if ((this.gameState.phase === 'victory' || this.gameState.phase === 'game_over') && layout.endGame) {
            if (this.hitTestRect(x, y, layout.endGame.retryBtn)) {
                this.restartCurrentClass();
                return true;
            }
            if (this.hitTestRect(x, y, layout.endGame.menuBtn)) {
                this.returnToClassSelection();
                return true;
            }
            return true;
        }

        // 6. 层间古祠休整与参悟升级弹窗
        if (this.gameState.phase === 'between_levels' && layout.betweenLevels) {
            const bl = layout.betweenLevels;
            if (!this.gameState.ui.upgradeMode) {
                if (this.hitTestRect(x, y, bl.heal)) {
                    this.applyBetweenLevelChoice('heal');
                    return true;
                }
                if (this.hitTestRect(x, y, bl.growth)) {
                    this.applyBetweenLevelChoice('growth');
                    return true;
                }
            } else {
                const opts = bl.upgradeOptions;
                if (this.hitTestRect(x, y, opts.speed)) {
                    this.applyBetweenLevelChoice('upg_speed');
                    return true;
                }
                if (this.hitTestRect(x, y, opts.attack)) {
                    this.applyBetweenLevelChoice('upg_attack');
                    return true;
                }
                if (this.hitTestRect(x, y, opts.defense)) {
                    this.applyBetweenLevelChoice('upg_defense');
                    return true;
                }
                if (this.hitTestRect(x, y, opts.range)) {
                    this.applyBetweenLevelChoice('upg_range');
                    return true;
                }
                if (this.hitTestRect(x, y, bl.backToChoice)) {
                    this.gameState.ui.upgradeMode = false;
                    this.audioManager.play('click');
                    return true;
                }
            }
            return true;
        }

        // 7. 顶部状态栏（保留连续 5 次点击调试跳关）
        if (this.hitTestRect(x, y, layout.header)) {
            this._debugClickCount = (this._debugClickCount || 0) + 1;
            if (this._debugTimer) clearTimeout(this._debugTimer);
            this._debugTimer = setTimeout(() => { this._debugClickCount = 0; }, 1000);

            if (this._debugClickCount >= 5) {
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: '【秘传捷径】直入古祠休整', type: 'special' });
                this._debugClickCount = 0;
                this.gameState.monsters.forEach(m => { m.hp = 0; });
                this._handleLevelExitReached();
            }
            return true;
        }

        // 8. 独门秘术按钮 & 一键配骰按钮
        if (this.hitTestRect(x, y, layout.skillButton)) {
            if (this.gameState.phase === 'energy' || this.gameState.phase === 'adventurer') {
                this.turnSystem.useActiveSkill();
                this.updateButtonStates();
            }
            return true;
        }

        if (this.gameState.phase === 'energy' && this.hitTestRect(x, y, layout.autoAssignBtn)) {
            this.turnSystem.autoAssignDice();
            this.gameState.ui.selectedDiceId = null;
            this.updateButtonStates();
            return true;
        }

        // 9. 配骰阶段：骨骰拖拽 / 点击选中 / 撤回 / 槽位互换
        if (this.gameState.phase === 'energy') {
            for (const die of this.gameState.energyDice) {
                const rect = layout.dice[die.id];
                if (rect && this.hitTestRect(x, y, rect)) {
                    if (die.assignedTo) {
                        this.turnSystem.clearDieAssignment(die.id);
                        this.gameState.ui.selectedDiceId = null;
                        this.updateButtonStates();
                        return true;
                    }

                    this.gameState.ui.draggingDiceId = die.id;
                    this.gameState.ui.dragX = x;
                    this.gameState.ui.dragY = y;
                    this.gameState.ui.dragOffsetX = x - rect.x;
                    this.gameState.ui.dragOffsetY = y - rect.y;
                    this.drag = {
                        dieId: die.id,
                        startX: x,
                        startY: y,
                        moved: false,
                        fromAssignedSlot: null
                    };
                    return true;
                }
            }

            const slotKeys = ['footwork', 'subjugation', 'goldenBell', 'range'];
            for (const slotKey of slotKeys) {
                const slotRect = layout.slots[slotKey];
                if (!this.hitTestRect(x, y, slotRect)) continue;

                const selectedId = this.gameState.ui.selectedDiceId;
                if (selectedId) {
                    this.turnSystem.assignOrSwapDie(selectedId, slotKey);
                    this.gameState.ui.selectedDiceId = null;
                    this.updateButtonStates();
                    return true;
                }

                const occupant = this.gameState.energyDice.find(d => d.assignedTo === slotKey);
                if (occupant) {
                    this.gameState.ui.draggingDiceId = occupant.id;
                    this.gameState.ui.dragX = x;
                    this.gameState.ui.dragY = y;
                    this.gameState.ui.dragOffsetX = Math.floor(GameConfig.UI.DICE_SIZE / 2);
                    this.gameState.ui.dragOffsetY = Math.floor(GameConfig.UI.DICE_SIZE / 2);
                    this.drag = {
                        dieId: occupant.id,
                        startX: x,
                        startY: y,
                        moved: false,
                        fromAssignedSlot: slotKey
                    };
                    return true;
                }

                // 空槽直接点击：自动取当前未分配的最大点数骨骰置入
                const unassigned = this.gameState.energyDice
                    .filter(d => !d.assignedTo)
                    .sort((a, b) => b.value - a.value);
                if (unassigned.length > 0) {
                    this.turnSystem.assignOrSwapDie(unassigned[0].id, slotKey);
                    this.updateButtonStates();
                }
                return true;
            }
        }

        // 10. 主行动按钮（拔剑破阵 / 收剑结束）
        if (this.hitTestRect(x, y, layout.primaryButton)) {
            if (this.gameState.phase === 'energy') {
                this.turnSystem.beginAdventurerPhase();
                this.updateButtonStates();
            } else if (this.gameState.phase === 'adventurer') {
                this.endTurn();
                this.updateButtonStates();
            }
            return true;
        }

        return false;
    }

    hitTestBetweenLevelChoice(x, y) {
        const layout = this.gameState.ui.layout;
        if (!layout || !layout.betweenLevels) return null;

        const bl = layout.betweenLevels;
        if (this.gameState.ui.upgradeMode) {
            const opts = bl.upgradeOptions;
            if (this.hitTestRect(x, y, opts.speed)) return 'upg_speed';
            if (this.hitTestRect(x, y, opts.attack)) return 'upg_attack';
            if (this.hitTestRect(x, y, opts.defense)) return 'upg_defense';
            if (this.hitTestRect(x, y, opts.range)) return 'upg_range';
            return null;
        }

        if (this.hitTestRect(x, y, bl.heal)) return 'heal';
        if (this.hitTestRect(x, y, bl.growth)) return 'growth';
        return null;
    }

    applyBetweenLevelChoice(choice) {
        if (this.gameState.phase !== 'between_levels') {
            return false;
        }

        if (choice === 'growth') {
            this.gameState.ui.upgradeMode = true;
            if (this.audioManager) this.audioManager.play('click');
            return true;
        }

        if (choice === 'heal') {
            this.gameState.player.hp = this.gameState.player.maxHp;
            if (this.audioManager) this.audioManager.play('heal');
            if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: '灵葫回春 · 道行已恢复圆满！', type: 'success' });
        } else if (choice.startsWith('upg_')) {
            if (choice === 'upg_speed') {
                this.gameState.player.baseSpeed += 1;
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: '参悟古碑 · 永久轻功 +1！', type: 'success' });
            } else if (choice === 'upg_attack') {
                this.gameState.player.baseAttack += 1;
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: '参悟古碑 · 永久降伏 +1！', type: 'success' });
            } else if (choice === 'upg_defense') {
                this.gameState.player.baseDefense += 1;
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: '参悟古碑 · 永久护体 +1！', type: 'success' });
            } else if (choice === 'upg_range') {
                this.gameState.player.baseRange += 1;
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: '参悟古碑 · 永久射程 +1！', type: 'success' });
            }
            if (this.audioManager) this.audioManager.play('upgrade');
            this.gameState.ui.upgradeMode = false;
        } else {
            return false;
        }

        const nextLevelIndex = this.gameState.levelIndex; // levelIndex is 1-based, so LevelData[levelIndex] is next level
        if (nextLevelIndex >= LevelData.length) {
            return false;
        }

        if (this.renderer) {
            this.renderer.fadeAlpha = 0.85;
            this.renderer.fadeState = 'in';
        }
        if (this.audioManager) {
            this.audioManager.play('scroll_open');
        }

        this.loadLevel(LevelData[nextLevelIndex], { showBanner: true });
        this.turnSystem.startTurn();
        return true;
    }

    verifyAndSelectClass(classId) {
        const classData = ClassData[classId];
        if (!classData) return false;

        this.gameState.resetForNewRun();

        this.gameState.player.class = classId;
        this.gameState.player.baseSpeed = classData.stats.speed;
        this.gameState.player.baseAttack = classData.stats.attack;
        this.gameState.player.baseDefense = classData.stats.defense;
        this.gameState.player.baseRange = classData.stats.range;

        const spriteId = CLASS_SPRITE_MAP[classId];
        this.gameState.player.spriteId = spriteId || null;
        if (spriteId && this.spriteAnimationManager && this.spriteAnimationManager.spriteCache.has(spriteId)) {
            this.spriteAnimationManager.playAnimation('player', spriteId, 'idle', { loop: true });
        }

        this.loadLevel(LevelData[0], { showBanner: true });

        if (this.renderer) {
            this.renderer.fadeAlpha = 0.9;
            this.renderer.fadeState = 'in';
        }
        if (this.audioManager) {
            this.audioManager.play('scroll_open');
        }

        this.turnSystem.startTurn();
        return true;
    }

    onPointerMove(x, y) {
        const layout = this.gameState.ui ? this.gameState.ui.layout : null;
        if (!layout) return false;

        // 悬停槽位检测
        let hoveredSlot = null;
        if (this.gameState.phase === 'energy' && layout.slots) {
            for (const key of ['footwork', 'subjugation', 'goldenBell', 'range']) {
                if (this.hitTestRect(x, y, layout.slots[key])) {
                    hoveredSlot = key;
                    break;
                }
            }
        }
        this.gameState.ui.hoveredSlot = hoveredSlot;

        // 悬停棋盘格寻路轨迹预览
        let hoveredTile = null;
        if (this.gameState.phase === 'adventurer') {
            const gx = Math.floor((x - GameConfig.GRID_OFFSET_X) / GameConfig.TILE_SIZE);
            const gy = Math.floor((y - GameConfig.GRID_OFFSET_Y) / GameConfig.TILE_SIZE);
            if (gx >= 0 && gx < this.gameState.grid.cols && gy >= 0 && gy < this.gameState.grid.rows) {
                hoveredTile = { x: gx, y: gy };
            }
        }
        this.gameState.ui.hoveredTile = hoveredTile;

        this._updateCursorStyle(x, y, layout, hoveredSlot, hoveredTile);

        if (this.gameState.phase === 'class_selection' && this.gameState.ui.isSliding) {
            return true;
        }

        if (!this.gameState.ui.draggingDiceId) return false;

        this.gameState.ui.dragX = x;
        this.gameState.ui.dragY = y;
        if (this.drag && Math.hypot(x - this.drag.startX, y - this.drag.startY) > 10) {
            this.drag.moved = true;
        }
        return true;
    }

    _updateCursorStyle(x, y, layout, hoveredSlot, hoveredTile) {
        if (this.isWeChatGame || !this.canvas || !this.canvas.style) return;

        if (this.gameState.ui.draggingDiceId) {
            this.canvas.style.cursor = 'grabbing';
            return;
        }

        let pointer = false;
        if (this.gameState.ui.showHelpModal && layout.helpModal) {
            const hm = layout.helpModal;
            pointer = this.hitTestRect(x, y, hm.rulesTab)
                || this.hitTestRect(x, y, hm.bestiaryTab)
                || this.hitTestRect(x, y, hm.closeBtn);
        } else if (this.gameState.phase === 'title' && layout.titleScreen) {
            const ts = layout.titleScreen;
            pointer = this.hitTestRect(x, y, ts.startBtn)
                || this.hitTestRect(x, y, ts.helpBtn)
                || this.hitTestRect(x, y, ts.audioBtn);
        } else if (this.gameState.phase === 'class_selection' && layout.classSelection) {
            const cl = layout.classSelection;
            pointer = this.hitTestRect(x, y, cl.backBtn)
                || this.hitTestRect(x, y, cl.helpBtn)
                || this.hitTestRect(x, y, cl.confirmBtn)
                || this.hitTestRect(x, y, cl.showcaseStage)
                || Object.values(cl.icons).some(r => this.hitTestRect(x, y, r));
        } else {
            pointer = Boolean(hoveredSlot)
                || (layout.topButtons && Object.values(layout.topButtons).some(r => this.hitTestRect(x, y, r)))
                || this.hitTestRect(x, y, layout.skillButton)
                || (this.gameState.phase === 'energy' && this.hitTestRect(x, y, layout.autoAssignBtn))
                || (this.gameState.phase === 'energy' && Object.values(layout.dice).some(r => this.hitTestRect(x, y, r)))
                || this.hitTestRect(x, y, layout.primaryButton);

            if (!pointer && hoveredTile && this.gameState.phase === 'adventurer') {
                const hasMonster = this.gameState.monsters.some(m => m.hp > 0 && m.x === hoveredTile.x && m.y === hoveredTile.y);
                const reachable = this.turnSystem.findPathTo(hoveredTile.x, hoveredTile.y, { approachOpenExit: true });
                pointer = hasMonster || Boolean(reachable);
            }
        }

        this.canvas.style.cursor = pointer ? 'pointer' : 'default';
    }

    onPointerUp(x, y) {
        if (this.gameState.phase === 'class_selection' && this.gameState.ui.isSliding) {
            this.gameState.ui.isSliding = false;
            const dx = x - this.gameState.ui.slideStartX;
            if (Math.abs(dx) > 50) {
                let idx = this.gameState.ui.classSelectionIndex || 0;
                if (dx > 0) {
                    idx = (idx - 1 + CLASS_ORDER.length) % CLASS_ORDER.length;
                } else {
                    idx = (idx + 1) % CLASS_ORDER.length;
                }
                this.gameState.ui.classSelectionIndex = idx;
                this.audioManager.play('click');
            }
            return true;
        }

        const dieId = this.gameState.ui.draggingDiceId;
        if (!dieId) return false;

        const layout = this.gameState.ui.layout;
        const wasMoved = Boolean(this.drag && this.drag.moved);
        const fromSlot = this.drag ? this.drag.fromAssignedSlot : null;

        this.gameState.ui.draggingDiceId = null;
        this.gameState.ui.dragX = 0;
        this.gameState.ui.dragY = 0;
        this.gameState.ui.dragOffsetX = 0;
        this.gameState.ui.dragOffsetY = 0;
        this.drag = { dieId: null, startX: 0, startY: 0, moved: false, fromAssignedSlot: null };

        if (!wasMoved) {
            // 轻点而非拖拽
            if (fromSlot) {
                this.turnSystem.clearDieAssignment(dieId);
                this.gameState.ui.selectedDiceId = null;
            } else {
                this.gameState.ui.selectedDiceId = (this.gameState.ui.selectedDiceId === dieId) ? null : dieId;
                this.audioManager.play('click');
            }
            this.updateButtonStates();
            return true;
        }

        // 拖拽释放：检测落点槽位（支持直接互换）
        let targetSlot = null;
        if (layout && layout.slots) {
            for (const key of ['footwork', 'subjugation', 'goldenBell', 'range']) {
                if (this.hitTestRect(x, y, layout.slots[key])) {
                    targetSlot = key;
                    break;
                }
            }
        }

        if (targetSlot) {
            this.turnSystem.assignOrSwapDie(dieId, targetSlot);
        } else {
            this.turnSystem.clearDieAssignment(dieId);
        }

        this.gameState.ui.selectedDiceId = null;
        this.updateButtonStates();
        return true;
    }

    handleKeyDown(e) {
        if (!e || e.metaKey || e.ctrlKey || e.altKey) return;
        if (this.audioManager) {
            this.audioManager.unlock();
        }

        const key = e.key;
        const lower = key.toLowerCase();

        // 秘典弹窗快捷键
        if (this.gameState.ui.showHelpModal) {
            if (key === 'Escape' || lower === 'h') {
                e.preventDefault();
                this.gameState.ui.showHelpModal = false;
                this.audioManager.play('click');
            } else if (key === 'Tab' || key === 'ArrowLeft' || key === 'ArrowRight') {
                e.preventDefault();
                this.gameState.ui.helpTab = this.gameState.ui.helpTab === 'rules' ? 'bestiary' : 'rules';
                this.audioManager.play('click');
            }
            return;
        }

        if (lower === 'm') {
            e.preventDefault();
            this.toggleAudioMute();
            return;
        }

        if (lower === 'h' || key === '?') {
            e.preventDefault();
            this.gameState.ui.showHelpModal = true;
            this.audioManager.play('scroll_open');
            return;
        }

        const phase = this.gameState.phase;
        if (lower === 'f' && e.repeat && this.gameState.player.class === 'swordMaster') {
            return;
        }


        if (phase === 'title') {
            if (key === 'Enter' || key === ' ') {
                e.preventDefault();
                this.gameState.phase = 'class_selection';
                this.audioManager.play('scroll_open');
            }
            return;
        }

        if (phase === 'class_selection') {
            if (key === 'ArrowLeft' || lower === 'a') {
                e.preventDefault();
                this.gameState.ui.classSelectionIndex = ((this.gameState.ui.classSelectionIndex || 0) - 1 + CLASS_ORDER.length) % CLASS_ORDER.length;
                this.audioManager.play('click');
            } else if (key === 'ArrowRight' || lower === 'd') {
                e.preventDefault();
                this.gameState.ui.classSelectionIndex = ((this.gameState.ui.classSelectionIndex || 0) + 1) % CLASS_ORDER.length;
                this.audioManager.play('click');
            } else if (['1', '2', '3', '4'].includes(key)) {
                e.preventDefault();
                this.gameState.ui.classSelectionIndex = Number(key) - 1;
                this.audioManager.play('click');
            } else if (key === 'Enter' || key === ' ') {
                e.preventDefault();
                const idx = this.gameState.ui.classSelectionIndex || 0;
                this.verifyAndSelectClass(CLASS_ORDER[idx] || 'swordMaster');
            } else if (key === 'Escape') {
                e.preventDefault();
                this.gameState.phase = 'title';
                this.audioManager.play('click');
            }
            return;
        }

        if (phase === 'energy') {
            if (['1', '2', '3'].includes(key)) {
                e.preventDefault();
                const dieId = `d${key}`;
                const die = this.gameState.energyDice.find(d => d.id === dieId);
                if (die) {
                    if (die.assignedTo) {
                        this.turnSystem.clearDieAssignment(dieId);
                    } else {
                        this.gameState.ui.selectedDiceId = (this.gameState.ui.selectedDiceId === dieId) ? null : dieId;
                        this.audioManager.play('click');
                    }
                    this.updateButtonStates();
                }
                return;
            }

            const slotMap = { q: 'footwork', w: 'subjugation', e: 'goldenBell', r: 'range' };
            if (slotMap[lower]) {
                e.preventDefault();
                const targetSlot = slotMap[lower];
                const dieId = this.gameState.ui.selectedDiceId || (
                    this.gameState.energyDice.filter(d => !d.assignedTo).sort((a, b) => b.value - a.value)[0]?.id
                );
                if (dieId) {
                    this.turnSystem.assignOrSwapDie(dieId, targetSlot);
                    this.gameState.ui.selectedDiceId = null;
                    this.updateButtonStates();
                }
                return;
            }

            if (lower === 'a') {
                e.preventDefault();
                if (e.repeat) return;
                this.turnSystem.autoAssignDice();
                this.gameState.ui.selectedDiceId = null;
                this.updateButtonStates();
                return;
            }

            if (lower === 'f') {
                e.preventDefault();
                this.turnSystem.useActiveSkill();
                this.updateButtonStates();
                return;
            }

            if (key === 'Enter' || key === ' ') {
                e.preventDefault();
                this.turnSystem.beginAdventurerPhase();
                this.updateButtonStates();
            }
            return;
        }

        if (phase === 'adventurer') {
            const dirMap = {
                ArrowUp: [0, -1], w: [0, -1],
                ArrowDown: [0, 1], s: [0, 1],
                ArrowLeft: [-1, 0], a: [-1, 0],
                ArrowRight: [1, 0], d: [1, 0]
            };
            const delta = dirMap[key] || dirMap[lower];
            if (delta) {
                e.preventDefault();
                const tx = this.gameState.player.x + delta[0];
                const ty = this.gameState.player.y + delta[1];
                this.handleTileClick(tx, ty);
                return;
            }

            if (lower === 'f') {
                e.preventDefault();
                this.turnSystem.useActiveSkill();
                return;
            }

            if (key === 'Enter' || key === ' ') {
                e.preventDefault();
                this.endTurn();
                this.updateButtonStates();
            }
            return;
        }

        if (phase === 'between_levels') {
            if (!this.gameState.ui.upgradeMode) {
                if (key === '1') this.applyBetweenLevelChoice('heal');
                if (key === '2') this.applyBetweenLevelChoice('growth');
            } else {
                if (key === '1') this.applyBetweenLevelChoice('upg_speed');
                if (key === '2') this.applyBetweenLevelChoice('upg_attack');
                if (key === '3') this.applyBetweenLevelChoice('upg_defense');
                if (key === '4') this.applyBetweenLevelChoice('upg_range');
                if (key === 'Escape') {
                    this.gameState.ui.upgradeMode = false;
                    this.audioManager.play('click');
                }
            }
            return;
        }

        if (phase === 'victory' || phase === 'game_over') {
            if (key === 'Enter' || key === ' ' || lower === 'r') {
                e.preventDefault();
                this.restartCurrentClass();
            } else if (key === 'Escape') {
                e.preventDefault();
                this.returnToClassSelection();
            }
        }
    }

    handleTileClick(gx, gy) {
        if (gx < 0 || gx >= this.gameState.grid.cols || gy < 0 || gy >= this.gameState.grid.rows) {
            return;
        }

        const monster = this.gameState.monsters.find(m => m.x === gx && m.y === gy && m.hp > 0);

        // 配骰阶段支持点击妖怪检视其射程与属性
        if (this.gameState.phase === 'energy' || this.gameState.phase === 'rolling') {
            if (monster) {
                this.gameState.ui.inspectedMonsterId = (this.gameState.ui.inspectedMonsterId === monster.id)
                    ? null
                    : monster.id;
                this.audioManager.play('click');
            } else {
                this.gameState.ui.inspectedMonsterId = null;
                if (this.gameState.phase === 'energy') {
                    const landing = this.turnSystem.plannedLanding;
                    const sameTile = landing?.x === gx && landing?.y === gy;
                    this.turnSystem.setLandingPreview(sameTile ? null : { x: gx, y: gy });
                }
            }
            return;
        }

        if (this.gameState.phase !== 'adventurer') return;

        if (monster) {
            this.gameState.ui.inspectedMonsterId = monster.id;
            this.turnSystem.attackMonster(monster.id);
            return;
        }

        this.tryMoveTo(gx, gy);
    }

    tryMoveTo(targetX, targetY) {
        const p = this.gameState.player;
        if (p.isMoving || this.gameState.phase !== 'adventurer') return false;
        if (targetX === p.x && targetY === p.y) {
            const onExit = targetX === this.gameState.exit.x && targetY === this.gameState.exit.y;
            return onExit && this._checkExitTileArrival({ showLockedHint: false });
        }

        const targetNode = this.turnSystem.findPathTo(targetX, targetY, { approachOpenExit: true });
        if (!targetNode) {
            if (this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                const blocked = this.turnSystem.isBlocked(targetX, targetY);
                this.eventBus.emit('TOAST_SHOW', {
                    message: blocked ? '石壁或妖邪阻路，无法通行！' : '轻功不足（直行耗2 · 斜行耗3）！',
                    type: blocked ? 'error' : 'warning'
                });
            }
            return false;
        }

        const ok = this.turnSystem.spendFootwork(targetNode.cost);
        if (!ok) return false;

        const { x: gx, y: gy } = targetNode;
        const startX = p.x;
        const startY = p.y;
        const path = Array.isArray(targetNode.path) && targetNode.path.length > 0
            ? targetNode.path
            : [{ x: gx, y: gy }];

        p.x = gx;
        p.y = gy;

        if (this.turnSystem) {
            this.turnSystem.updateMonsterIntents();
        }

        const waypoints = [{ x: startX, y: startY }, ...path];
        const stepCount = path.length;
        const totalDuration = stepCount * PLAYER_STEP_DURATION;

        if (this.eventBus) {
            p.isMoving = true;
            p.visualX = startX;
            p.visualY = startY;
            let lastEmittedStep = -1;

            if (this.spriteAnimationManager && p.spriteId) {
                this.spriteAnimationManager.playAnimation('player', p.spriteId, 'move', { duration: 75, loop: true });
            }

            this.eventBus.emit('FX_ADD', {
                type: 'player_move_step',
                x: 0,
                y: 0,
                duration: totalDuration,
                updateCallback: (progress) => {
                    const scaled = Math.min(stepCount - 0.0001, progress * stepCount);
                    const segIdx = Math.max(0, Math.floor(scaled));
                    const localT = scaled - segIdx;
                    const fromPt = waypoints[segIdx];
                    const toPt = waypoints[segIdx + 1] || waypoints[waypoints.length - 1];

                    p.visualX = fromPt.x + (toPt.x - fromPt.x) * localT;
                    p.visualY = fromPt.y + (toPt.y - fromPt.y) * localT;

                    if (segIdx > lastEmittedStep) {
                        lastEmittedStep = segIdx;
                        this.eventBus.emit('AUDIO_SFX', { name: 'step' });
                        const ts = GameConfig.TILE_SIZE;
                        this.eventBus.emit('FX_ADD', {
                            type: 'dust',
                            x: GameConfig.GRID_OFFSET_X + fromPt.x * ts + ts / 2,
                            y: GameConfig.GRID_OFFSET_Y + fromPt.y * ts + ts - 18,
                            duration: 280
                        });
                    }
                },
                onComplete: () => {
                    p.visualX = gx;
                    p.visualY = gy;
                    p.isMoving = false;
                    if (this.spriteAnimationManager && p.spriteId) {
                        this.spriteAnimationManager.playAnimation('player', p.spriteId, 'idle', { loop: true });
                    }
                    if (p.x === this.gameState.exit.x && p.y === this.gameState.exit.y) {
                        this._checkExitTileArrival();
                    }
                }
            });
        } else {
            p.visualX = gx;
            p.visualY = gy;
            if (p.x === this.gameState.exit.x && p.y === this.gameState.exit.y) {
                this._checkExitTileArrival();
            }
        }

        return true;
    }

    _checkExitTileArrival({ showLockedHint = true } = {}) {
        if (this.gameState.monsters.some(m => m.hp > 0)) {
            if (showLockedHint && this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                this.eventBus.emit('TOAST_SHOW', { message: '尚有妖邪盘踞，须尽数诛灭方可破卷！', type: 'warning' });
            }
            return false;
        }
        this._handleLevelExitReached();
        return true;
    }

    _handleLevelExitReached() {
        if (this.gameState.toastManager && typeof this.gameState.toastManager.clear === 'function') {
            this.gameState.toastManager.clear();
        }

        if (this.gameState.levelIndex >= LevelData.length) {
            this.recordRunEnd(true);
            this.gameState.phase = 'victory';
            if (this.audioManager) {
                this.audioManager.setTheme('victory', this.gameState.levelIndex);
                this.audioManager.play('victory');
            }
        } else {
            this.gameState.phase = 'between_levels';
            this.gameState.ui.upgradeMode = false;
            if (this.audioManager) {
                this.audioManager.play('level_clear');
            }
        }
    }

    endTurn() {
        if (this.gameState.phase !== 'adventurer') return;
        this.turnSystem.executeEndTurn();
    }
}
