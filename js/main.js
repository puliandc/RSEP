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
import { EventTypes } from './core/EventTypes.js';
import { ImageLoader } from './ImageLoader.js';
import { SpriteAnimationManager } from './SpriteAnimationManager.js';
import Component from './render/Component.js';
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
const PLAYER_MOVE_DURATION = 260;

export default class Main {
    constructor() {
        /**
         * 环境适配：优先使用 wx.createCanvas (微信小游戏)
         * 否则使用 document.getElementById (浏览器)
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

            console.log(`[微信环境] 逻辑尺寸: ${this.logicalWidth}x${this.logicalHeight}, DPR: ${this.dpr}, 物理尺寸: ${this.canvas.width}x${this.canvas.height}`);
        } else {
            // 浏览器环境
            this.canvas = document.getElementById('gameCanvas');
            if (!this.canvas) {
                this.canvas = document.createElement('canvas');
                this.canvas.id = 'gameCanvas';
                document.body.appendChild(this.canvas);
            }
            this.logicalWidth = window.innerWidth;
            this.logicalHeight = window.innerHeight;
            this.dpr = window.devicePixelRatio || 1;

            this.canvas.width = this.logicalWidth;
            this.canvas.height = this.logicalHeight;
            console.log(`[浏览器环境] 尺寸: ${this.canvas.width}x${this.canvas.height}`);
        }

        // 获取pencil画布
        this.pencilCanvas = null;
        if (!this.isWeChatGame) {
            this.pencilCanvas = document.getElementById('pencilCanvas');
            if (this.pencilCanvas) {
                console.log(`[浏览器环境] Pencil Canvas 尺寸: ${this.pencilCanvas.width} x ${this.pencilCanvas.height}`);
            }
        }

        this.gameState = new GameState();
        this.eventBus = new EventBus();
        this.gameState.toastManager = new ToastManager(this.eventBus); // Initialize ToastManager
        this.gameState.animationManager = new AnimationManager(this.eventBus); // Initialize AnimationManager
        this.imageLoader = new ImageLoader(this.eventBus);
        this.gameState.imageLoader = this.imageLoader; // Expose ImageLoader to GameState for Renderer
        this.spriteAnimationManager = new SpriteAnimationManager(this.eventBus);
        this.gameState.spriteAnimationManager = this.spriteAnimationManager;
        this.turnSystem = new TurnSystem(this.gameState, this.eventBus);
        this.gameState.turnSystem = this.turnSystem; // Expose to State for Renderer
        this.renderer = new Renderer(this.canvas, this.gameState, this.dpr, this.logicalWidth, this.logicalHeight);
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

        this.uiComponents = {};

        this._boundLoop = this.loop.bind(this);
        this._requestAnimationFrame = this.resolveRequestAnimationFrame();

        this.loadLevel(LevelData[0]);
        this.loadSprites();
        this.loadTiles();
        this.start();
    }

    loadLevel(levelData) {
        this.gameState.levelIndex = levelData.id;
        this.gameState.grid = levelData.gridSize;
        this.gameState.walls = [...levelData.walls];
        const monsterSpriteMap = {
            giantScorpion: 'giant-scorpion',
            flyingHead: 'flying-head',
            mandrill: 'mandrill',
            dragon: 'dragon'
        };

        this.gameState.monsters = levelData.monsters.map(m => ({
            ...m,
            maxHp: m.hp,
            spriteId: monsterSpriteMap[m.type] || null
        }));
        this.gameState.player.x = levelData.playerStart.x;
        this.gameState.player.y = levelData.playerStart.y;
        this.gameState.player.visualX = this.gameState.player.x;
        this.gameState.player.visualY = this.gameState.player.y;
        this.gameState.exit = levelData.exitPosition;
        this.gameState.levelSkillUsed = false;

        this.gameState.monsters.forEach(monster => {
            const spriteId = monster.spriteId;
            if (spriteId && this.spriteAnimationManager && this.spriteAnimationManager.spriteCache.has(spriteId)) {
                this.spriteAnimationManager.playAnimation(monster.id, spriteId, 'idle', { loop: true });
            }
        });

        // 随机分配地块图片（地面+障碍）
        this.randomizeTileMaps();

        if (this.renderer) {
            this.renderer.fadeState = 'none';
            this.renderer.fadeAlpha = 0;
            this.renderer.gridDirty = true;
        }

        this.updateUiLayout();

        // 重新生成静态层缓存
        if (this.renderer) {
            this.renderer.drawStaticLayer(this.canvas.width, this.canvas.height);
        }

        console.log("关卡加载成功:", levelData.name, "关卡ID:", levelData.id);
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

                if (wallSet.has(key)) {
                    if (obstacleCount > 0) {
                        const obstacleIndex = Math.floor(Math.random() * obstacleCount);
                        this.gameState.setWallImage(x, y, obstacleIndex);
                    }
                    continue;
                }

                if (key === exitKey) continue;

                if (floorCount > 0) {
                    const tileIndex = Math.floor(Math.random() * floorCount);
                    this.gameState.setTileImage(x, y, tileIndex);
                }
            }
        }
    }

    async loadSprites() {
        const classSpriteMap = {
            swordMaster: 'sword-master',
            xingtianWarrior: 'xingtian-warrior',
            maoshanDaoist: 'maoshan-daoist',
            geomancer: 'geomancer'
        };

        const monsterSpriteMap = {
            giantScorpion: 'giant-scorpion',
            flyingHead: 'flying-head',
            mandrill: 'mandrill',
            dragon: 'dragon'
        };

        const manifestPaths = [];

        Object.entries(classSpriteMap).forEach(([classType, spriteName]) => {
            manifestPaths.push(`assets/sprites/adventurer/${spriteName}/sprite-manifest.json`);
        });

        Object.entries(monsterSpriteMap).forEach(([monsterType, spriteName]) => {
            manifestPaths.push(`assets/sprites/monster/${spriteName}/sprite-manifest.json`);
        });

        const loadPromises = manifestPaths.map(async (path) => {
            try {
                let manifest;

                if (this.isWeChatGame) {
                    // WeChat Mini Game: use FileSystemManager to read local JSON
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
                    // Web Browser: use fetch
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
                console.log(`Loaded sprite manifest: ${path}`);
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

        console.log('All sprite manifests loaded');

        // Ensure current entities start idle animations after sprites are ready
        this.gameState.monsters.forEach(monster => {
            const spriteId = monsterSpriteMap[monster.type];
            if (spriteId) {
                this.spriteAnimationManager.playAnimation(monster.id, spriteId, 'idle', { loop: true });
            }
        });

        if (this.gameState.player.class) {
            const spriteId = this.gameState.player.spriteId || classSpriteMap[this.gameState.player.class];
            if (spriteId) {
                this.spriteAnimationManager.playAnimation('player', spriteId, 'idle', { loop: true });
                console.log(`Started idle animation for player: ${spriteId}`);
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
            console.log('[Main] Loading tiles...', {
                isWeChat: this.isWeChatGame,
                floorManifestPath,
                obstacleManifestPath,
                subpackage: TILE_SUBPACKAGE_NAME
            });

            if (this.isWeChatGame && typeof wx !== 'undefined' && typeof wx.loadSubpackage === 'function') {
                try {
                    await new Promise((resolve, reject) => {
                        wx.loadSubpackage({
                            name: TILE_SUBPACKAGE_NAME,
                            success: (res) => {
                                console.log('[Main] Tiles subpackage loaded', res || {});
                                resolve(res);
                            },
                            fail: (err) => {
                                console.warn('[Main] Tiles subpackage load failed', err || {});
                                reject(err);
                            }
                        });
                    });
                } catch (error) {
                    console.warn('[Main] Continue without subpackage', error && (error.errMsg || error.message || error));
                }
            }

            let floorManifest = null;
            let obstacleManifest = null;

            try {
                floorManifest = await readJson(floorManifestPath);
                console.log('[Main] Floor tile manifest loaded', {
                    tiles: Array.isArray(floorManifest.tiles) ? floorManifest.tiles.length : 0
                });
            } catch (error) {
                console.warn('[Main] Failed to load floor tile manifest', error.message || error);
            }

            try {
                obstacleManifest = await readJson(obstacleManifestPath);
                console.log('[Main] Obstacle tile manifest loaded', {
                    tiles: Array.isArray(obstacleManifest.tiles) ? obstacleManifest.tiles.length : 0
                });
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
                console.log('[Main] Exit tile loaded');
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
        // Start with Class Selection
        this.gameState.phase = 'class_selection';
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
        // 1. Try global requestAnimationFrame (Standard for WeChat and modern browsers)
        if (typeof requestAnimationFrame === 'function') {
            return requestAnimationFrame;
        }

        // 2. Try window scope
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            return window.requestAnimationFrame.bind(window);
        }

        // 3. Try canvas scope
        if (this.canvas && typeof this.canvas.requestAnimationFrame === 'function') {
            return this.canvas.requestAnimationFrame.bind(this.canvas);
        }

        // 4. Fallback to setTimeout
        console.warn('[Main] 无法找到 requestAnimationFrame，使用 setTimeout 降级方案');
        return function (callback) {
            return setTimeout(callback, 1000 / 60);
        };
    }

    loop() {
        const now = Date.now();

        // Update Systems
        if (this.turnSystem && typeof this.turnSystem.update === 'function') {
            this.turnSystem.update();
        }

        if (this.gameState.animationManager) {
            this.gameState.animationManager.update();
        }

        if (this.spriteAnimationManager) {
            this.spriteAnimationManager.update();
        }

        // Render
        if (this.renderer) {
            this.renderer.render();
        }

        // 将游戏渲染结果复制到pencil画布
        this.copyToPencilCanvas();

        this._requestAnimationFrame(this._boundLoop);
    }

    // 将游戏渲染结果复制到pencil画布
    copyToPencilCanvas() {
        if (!this.pencilCanvas || !this.canvas) return;

        const pencilCtx = this.pencilCanvas.getContext('2d');
        if (!pencilCtx) return;

        // 清空pencil画布
        pencilCtx.clearRect(0, 0, this.pencilCanvas.width, this.pencilCanvas.height);

        // 计算缩放比例，使游戏画布内容适应pencil画布
        const scaleX = this.pencilCanvas.width / this.canvas.width;
        const scaleY = this.pencilCanvas.height / this.canvas.height;
        const scale = Math.min(scaleX, scaleY);

        // 计算居中位置
        const offsetX = (this.pencilCanvas.width - this.canvas.width * scale) / 2;
        const offsetY = (this.pencilCanvas.height - this.canvas.height * scale) / 2;

        // 绘制游戏画布内容到pencil画布
        pencilCtx.drawImage(
            this.canvas,
            0, 0, this.canvas.width, this.canvas.height,
            offsetX, offsetY, this.canvas.width * scale, this.canvas.height * scale
        );
    }

    getLogicalSize() {
        if (typeof this.logicalWidth === 'number' && typeof this.logicalHeight === 'number') {
            return { width: this.logicalWidth, height: this.logicalHeight };
        }

        return { width: this.canvas.width, height: this.canvas.height };
    }

    updateUiLayout() {
        // Use Design Resolution for layout
        const width = GameConfig.DESIGN_WIDTH;
        const height = GameConfig.DESIGN_HEIGHT;

        const ui = GameConfig.UI;
        const margin = ui.MARGIN;

        this.updateButtonStates();

        const headerX = margin;
        const headerY = ui.HEADER_Y;
        const headerW = width - margin * 2;
        const headerH = ui.HEADER_HEIGHT;

        // Bottom Controls (Fixed Positions)
        const diceRowY = ui.DICE_ROW_Y;
        const diceSize = ui.DICE_SIZE;
        const diceGap = ui.DICE_GAP;
        const diceRowW = diceSize * 3 + diceGap * 2;
        const diceRowX = Math.floor((width - diceRowW) / 2);

        const slotRowY = ui.SLOT_ROW_Y;
        const slotW = ui.SLOT_WIDTH;
        const slotH = ui.SLOT_HEIGHT;
        const slotGap = ui.SLOT_GAP;
        const slotsRowW = slotW * 3 + slotGap * 2;
        const slotsX = Math.floor((width - slotsRowW) / 2);

        const buttonW = ui.BUTTON_WIDTH;
        const buttonH = ui.BUTTON_HEIGHT;
        const buttonX = Math.floor((width - buttonW) / 2);
        const buttonY = ui.BUTTON_Y;

        // Between Panel (Modal)
        const betweenPanelW = Math.min(600, width - margin * 2);
        const betweenPanelH = 300;
        const betweenPanelX = Math.floor((width - betweenPanelW) / 2);
        const betweenPanelY = Math.floor((height - betweenPanelH) / 2);

        // Skill Button (Left side)
        const skillBtnWidth = ui.SKILL_BUTTON_WIDTH;
        const skillBtnHeight = ui.SKILL_BUTTON_HEIGHT;
        const skillBtnX = ui.SKILL_BUTTON_X;
        const skillBtnY = ui.SKILL_BUTTON_Y;

        // Class Selection Layout
        const cTitleY = ui.CLASS_TITLE_Y;
        const cShowY = ui.CLASS_SHOWCASE_Y;
        const cShowW = ui.CLASS_SHOWCASE_WIDTH;
        const cShowH = ui.CLASS_SHOWCASE_HEIGHT;
        const cShowX = Math.floor((width - cShowW) / 2);

        const cSelY = ui.CLASS_SELECTION_Y;
        const cIconSize = ui.CLASS_ICON_SIZE;
        const cIconGap = ui.CLASS_ICON_GAP;

        const classes = ['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer'];
        const totalIconW = classes.length * cIconSize + (classes.length - 1) * cIconGap;
        const cIconStartX = Math.floor((width - totalIconW) / 2);

        const cConfirmY = ui.CLASS_CONFIRM_Y;
        const cConfirmW = 300;
        const cConfirmH = 80;
        const cConfirmX = Math.floor((width - cConfirmW) / 2);

        const classRects = {
            title: { x: 0, y: cTitleY, w: width, h: 60 },
            showcase: { x: cShowX, y: cShowY, w: cShowW, h: cShowH },
            icons: {},
            confirmBtn: { x: cConfirmX, y: cConfirmY, w: cConfirmW, h: cConfirmH }
        };

        classes.forEach((id, index) => {
            classRects.icons[id] = {
                x: cIconStartX + index * (cIconSize + cIconGap),
                y: cSelY,
                w: cIconSize,
                h: cIconSize + 20 // Extra height for text
            };
        });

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
                growth: { x: betweenPanelX + betweenPanelW - 40 - 200, y: betweenPanelY + 180, w: 200, h: 80 },
                // Upgrade Options (4 buttons in a loose grid or row)
                upgradeOptions: {
                    speed: { x: betweenPanelX + 30, y: betweenPanelY + 100, w: 260, h: 60 },
                    attack: { x: betweenPanelX + 310, y: betweenPanelY + 100, w: 260, h: 60 },
                    defense: { x: betweenPanelX + 30, y: betweenPanelY + 180, w: 260, h: 60 },
                    range: { x: betweenPanelX + 310, y: betweenPanelY + 180, w: 260, h: 60 }
                }
            },
            skillButton: { x: skillBtnX, y: skillBtnY, w: skillBtnWidth, h: skillBtnHeight },
            classSelection: classRects
        };

        this.initializeUiComponents();
    }

    initializeUiComponents() {
        const layout = this.gameState.ui.layout;

        this.uiComponents.headerPanel = new HeaderPanel(
            layout.header,
            {
                levelIndex: this.gameState.levelIndex,
                playerHp: this.gameState.player.hp,
                maxHp: this.gameState.player.maxHp,
                phase: this.gameState.phase
            }
        );

        const slotTypes = ['footwork', 'subjugation', 'goldenBell'];
        slotTypes.forEach(key => {
            const rect = layout.slots[key];
            if (rect) {
                let current, max;
                if (this.gameState.phase === 'adventurer') {
                    if (key === 'footwork') {
                        current = this.gameState.turn.footworkRemaining;
                        max = this.gameState.turn.footworkTotal;
                    } else if (key === 'subjugation') {
                        current = this.gameState.turn.subjugationRemaining;
                        max = this.gameState.turn.subjugationTotal;
                    } else if (key === 'goldenBell') {
                        current = this.gameState.turn.goldenBellTotal;
                        max = this.gameState.turn.goldenBellTotal;
                    }
                } else {
                    if (key === 'footwork') {
                        current = this.gameState.turn.footworkTotal;
                    } else if (key === 'subjugation') {
                        current = this.gameState.turn.subjugationTotal;
                    } else if (key === 'goldenBell') {
                        current = this.gameState.turn.goldenBellTotal;
                    }
                }

                let assignedCount = 0;
                this.gameState.energyDice.forEach(die => {
                    if (die.assignedTo === key) assignedCount++;
                });

                this.uiComponents[key] = new SlotComponent({
                    x: rect.x,
                    y: rect.y,
                    width: rect.w,
                    height: rect.h,
                    type: key,
                    current: current,
                    max: max,
                    assignedCount: assignedCount,
                    phase: this.gameState.phase
                });
            }
        });

        const diceKeys = ['d1', 'd2', 'd3'];
        diceKeys.forEach(key => {
            const rect = layout.dice[key];
            if (rect) {
                const die = this.gameState.energyDice.find(d => d.id === key);
                this.uiComponents[key] = new DieComponent({
                    x: rect.x,
                    y: rect.y,
                    width: rect.w,
                    height: rect.h
                }, die ? die.value : 1, false, die ? die.isSaved : false);
            }
        });

        const button = layout.primaryButton;
        this.uiComponents.primaryButton = new ButtonComponent({
            x: button.x,
            y: button.y,
            width: button.w,
            height: button.h,
            label: GameConfig.TEXT.BEGIN,
            enabled: false,
            primary: true,
            onClick: () => {
                if (this.gameState.phase === 'energy') {
                    const ok = this.turnSystem.beginAdventurerPhase();
                    if (!ok) console.log('请先分配三颗道行骰子');
                } else if (this.gameState.phase === 'adventurer') {
                    this.endTurn();
                } else if (this.gameState.phase === 'between_levels') {
                    console.log('between_levels阶段请点击具体的选择按钮');
                }
            }
        });

        this.uiComponents.betweenLevelPanel = new PanelComponent(
            layout.betweenLevels.panel.x,
            layout.betweenLevels.panel.y,
            layout.betweenLevels.panel.w,
            layout.betweenLevels.panel.h,
            GameConfig.TEXT.BETWEEN_LEVEL_TITLE
        );

        const skillButton = layout.skillButton;
        if (skillButton) {
            this.uiComponents.skillButton = new ButtonComponent({
                x: skillButton.x,
                y: skillButton.y,
                width: skillButton.w,
                height: skillButton.h,
                label: '使用技能',
                enabled: true,
                primary: false,
                onClick: () => {
                    if (this.gameState.phase === 'energy' || this.gameState.phase === 'adventurer') {
                        this.turnSystem.useActiveSkill();
                    }
                }
            });
        }

        const classSelection = layout.classSelection;
        if (classSelection) {
            const confirmBtn = classSelection.confirmBtn;
            this.uiComponents.confirmBtn = new ButtonComponent({
                x: confirmBtn.x,
                y: confirmBtn.y,
                width: confirmBtn.w,
                height: confirmBtn.h,
                label: '确认选择',
                enabled: true,
                primary: true,
                onClick: () => {
                    console.log('[Class Selection] Confirm button clicked');
                    const classes = ['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer'];
                    const currentIdx = this.gameState.ui.classSelectionIndex;
                    if (currentIdx >= 0 && currentIdx < classes.length) {
                        this.verifyAndSelectClass(classes[currentIdx]);
                    }
                }
            });

            for (const [id, rect] of Object.entries(classSelection.icons)) {
                this.uiComponents[`classIcon_${id}`] = new PanelComponent(
                    rect.x,
                    rect.y,
                    rect.w,
                    rect.h
                );
            }

            this.uiComponents.showcasePanel = new PanelComponent(
                classSelection.showcase.x,
                classSelection.showcase.y,
                classSelection.showcase.w,
                classSelection.showcase.h
            );
        }

        const betweenLevels = layout.betweenLevels;
        if (betweenLevels) {
            this.uiComponents.healButton = new ButtonComponent({
                x: betweenLevels.heal.x,
                y: betweenLevels.heal.y,
                width: betweenLevels.heal.w,
                height: betweenLevels.heal.h,
                label: GameConfig.TEXT.HEAL,
                enabled: true,
                primary: false,
                onClick: () => this.applyBetweenLevelChoice('heal')
            });

            this.uiComponents.growthButton = new ButtonComponent({
                x: betweenLevels.growth.x,
                y: betweenLevels.growth.y,
                width: betweenLevels.growth.w,
                height: betweenLevels.growth.h,
                label: GameConfig.TEXT.UPGRADE,
                enabled: true,
                primary: false,
                onClick: () => this.applyBetweenLevelChoice('growth')
            });

            const opts = betweenLevels.upgradeOptions;
            this.uiComponents.speedButton = new ButtonComponent({
                x: opts.speed.x,
                y: opts.speed.y,
                width: opts.speed.w,
                height: opts.speed.h,
                label: GameConfig.TEXT.UPG_SPEED,
                enabled: true,
                primary: false,
                onClick: () => this.applyBetweenLevelChoice('upg_speed')
            });

            this.uiComponents.attackButton = new ButtonComponent({
                x: opts.attack.x,
                y: opts.attack.y,
                width: opts.attack.w,
                height: opts.attack.h,
                label: GameConfig.TEXT.UPG_ATK,
                enabled: true,
                primary: false,
                onClick: () => this.applyBetweenLevelChoice('upg_attack')
            });

            this.uiComponents.defenseButton = new ButtonComponent({
                x: opts.defense.x,
                y: opts.defense.y,
                width: opts.defense.w,
                height: opts.defense.h,
                label: GameConfig.TEXT.UPG_DEF,
                enabled: true,
                primary: false,
                onClick: () => this.applyBetweenLevelChoice('upg_defense')
            });

            this.uiComponents.rangeButton = new ButtonComponent({
                x: opts.range.x,
                y: opts.range.y,
                width: opts.range.w,
                height: opts.range.h,
                label: GameConfig.TEXT.UPG_RNG,
                enabled: true,
                primary: false,
                onClick: () => this.applyBetweenLevelChoice('upg_range')
            });
        }
    }

    updateButtonStates() {
        if (!this.uiComponents.primaryButton) return;

        const canBegin = this.gameState.phase === 'energy' && this.gameState.energyDice.every(d => d.assignedTo);
        const canEnd = this.gameState.phase === 'adventurer';
        const buttonEnabled = canBegin || canEnd || this.gameState.phase === 'between_levels';

        let buttonText = GameConfig.TEXT.BEGIN;
        if (this.gameState.phase === 'adventurer') buttonText = GameConfig.TEXT.END_TURN;
        if (this.gameState.phase === 'between_levels') buttonText = '抉择';

        this.uiComponents.primaryButton.setLabel(buttonText);
        this.uiComponents.primaryButton.setEnabled(buttonEnabled);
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
        // 关键调试日志：记录点击坐标、当前阶段以及布局是否存在
        console.log(`[Interaction] onPointerDown: phase=${this.gameState.phase}, virtualX=${Math.round(x)}, virtualY=${Math.round(y)}, layoutExists=${!!layout}`);

        if (!layout) {
            console.warn('[Interaction] UI 布局尚未初始化，忽略点击');
            return false;
        }

        if (this.gameState.phase === 'between_levels') {
            const isUpgradeMode = this.gameState.ui.upgradeMode;

            if (!isUpgradeMode) {
                if (this.uiComponents.healButton && this.uiComponents.healButton.contains(x, y)) {
                    this.uiComponents.healButton.handlePointerDown(x, y);
                    return true;
                }
                if (this.uiComponents.growthButton && this.uiComponents.growthButton.contains(x, y)) {
                    this.uiComponents.growthButton.handlePointerDown(x, y);
                    return true;
                }
            } else {
                if (this.uiComponents.speedButton && this.uiComponents.speedButton.contains(x, y)) {
                    this.uiComponents.speedButton.handlePointerDown(x, y);
                    return true;
                }
                if (this.uiComponents.attackButton && this.uiComponents.attackButton.contains(x, y)) {
                    this.uiComponents.attackButton.handlePointerDown(x, y);
                    return true;
                }
                if (this.uiComponents.defenseButton && this.uiComponents.defenseButton.contains(x, y)) {
                    this.uiComponents.defenseButton.handlePointerDown(x, y);
                    return true;
                }
                if (this.uiComponents.rangeButton && this.uiComponents.rangeButton.contains(x, y)) {
                    console.log('[DEBUG] 射程按钮被点击 - contains检查通过, 坐标:', x, y);
                    this.uiComponents.rangeButton.handlePointerDown(x, y);
                    return true;
                }
            }
        }

        if (this.gameState.phase === 'energy') {
            for (const die of this.gameState.energyDice) {
                const dieComp = this.uiComponents[die.id];
                if (dieComp && dieComp.contains(x, y)) {
                    this.gameState.ui.draggingDiceId = die.id;
                    this.gameState.ui.dragX = x;
                    this.gameState.ui.dragY = y;
                    this.gameState.ui.dragOffsetX = x - dieComp.x;
                    this.gameState.ui.dragOffsetY = y - dieComp.y;
                    return true;
                }
            }
        }
        // Handle Class Selection FIRST (before primaryButton which may overlap)
        if (this.gameState.phase === 'class_selection') {
            const classLayout = layout.classSelection;
            if (classLayout) {
                const classes = ['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer'];

                // 1. Check Icons
                for (const [id, rect] of Object.entries(classLayout.icons)) {
                    const iconComp = this.uiComponents[`classIcon_${id}`];
                    if (iconComp && iconComp.contains(x, y)) {
                        const idx = classes.indexOf(id);
                        if (idx !== -1) {
                            this.gameState.ui.classSelectionIndex = idx;
                            console.log("Selected preview:", id);
                        }
                        return true;
                    }
                }

                // 2. Check Confirm Button
                if (this.uiComponents.confirmBtn && this.uiComponents.confirmBtn.contains(x, y)) {
                    this.uiComponents.confirmBtn.handlePointerDown(x, y);
                    return true;
                }

                // 3. Initiate Slide (Touch Start) on Showcase area
                if (this.uiComponents.showcasePanel && this.uiComponents.showcasePanel.contains(x, y)) {
                    this.gameState.ui.isSliding = true;
                    this.gameState.ui.slideStartX = x;
                    return true;
                }
            }
            // If no class selection element was hit, don't allow other actions
            return false;
        }

        if (this.uiComponents.headerPanel && this.uiComponents.headerPanel.contains(x, y)) {
            this._debugClickCount = (this._debugClickCount || 0) + 1;
            if (this._debugTimer) clearTimeout(this._debugTimer);
            this._debugTimer = setTimeout(() => { this._debugClickCount = 0; }, 1000);

            if (this._debugClickCount >= 5) {
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "【Debug】跳过关卡", type: 'special' });
                this._debugClickCount = 0;
                this.gameState.monsters.forEach(m => { m.hp = 0; });
                this.gameState.phase = 'between_levels';
            }
            return true;
        }

        if (this.uiComponents.primaryButton && this.uiComponents.primaryButton.contains(x, y)) {
            this.uiComponents.primaryButton.handlePointerDown(x, y);
            return true;
        }

        // Skill Button Click
        if (this.uiComponents.skillButton && this.uiComponents.skillButton.contains(x, y)) {
            this.uiComponents.skillButton.handlePointerDown(x, y);
            return true;
        }

        return false;
    }

    hitTestBetweenLevelChoice(x, y) {
        const layout = this.gameState.ui.layout;
        if (!layout || !layout.betweenLevels) {
            console.log('布局或 betweenLevels 不存在', { layout, betweenLevels: layout?.betweenLevels });
            return null;
        }

        const isUpgrade = this.gameState.ui.upgradeMode;
        console.log('点击位置:', x, y, '升级模式:', isUpgrade);

        if (isUpgrade) {
            const opts = layout.betweenLevels.upgradeOptions;
            console.log('升级选项区域:', opts);
            if (this.hitTestRect(x, y, opts.speed)) return 'upg_speed';
            if (this.hitTestRect(x, y, opts.attack)) return 'upg_attack';
            if (this.hitTestRect(x, y, opts.defense)) return 'upg_defense';
            if (this.hitTestRect(x, y, opts.range)) {
                console.log('[DEBUG] hitTestRect检测到射程升级 - 坐标:', x, y, '区域:', opts.range);
                return 'upg_range';
            }
            return null;
        } else {
            const heal = layout.betweenLevels.heal;
            const growth = layout.betweenLevels.growth;
            console.log('治疗和成长按钮区域:', { heal, growth });
            console.log('点击坐标:', x, y);
            console.log('heal 测试:', x, '>=', heal.x, '&&', x, '<=', heal.x + heal.w, '&&', y, '>=', heal.y, '&&', y, '<=', heal.y + heal.h);
            console.log('growth 测试:', x, '>=', growth.x, '&&', x, '<=', growth.x + growth.w, '&&', y, '>=', growth.y, '&&', y, '<=', growth.y + growth.h);

            if (this.hitTestRect(x, y, heal)) {
                console.log('命中 heal 按钮');
                return 'heal';
            }
            if (this.hitTestRect(x, y, growth)) {
                console.log('命中 growth 按钮');
                return 'growth';
            }
        }
        return null;
    }

    applyBetweenLevelChoice(choice) {
        console.log("applyBetweenLevelChoice 被调用，选择:", choice, "当前阶段:", this.gameState.phase);
        if (this.gameState.phase !== 'between_levels') {
            console.log("错误：当前阶段不是 between_levels，无法应用选择");
            return false;
        }

        if (choice === 'growth') {
            console.log("进入升级模式");
            this.gameState.ui.upgradeMode = true;
            return true;
        }

        if (choice === 'heal') {
            console.log("选择恢复生命值");
            this.gameState.player.hp = this.gameState.player.maxHp;
            if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "生命值已完全恢复", type: 'success' });
        } else if (choice.startsWith('upg_')) {
            if (choice === 'upg_speed') {
                this.gameState.player.baseSpeed += 1;
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "移动速度 +1", type: 'success' });
            } else if (choice === 'upg_attack') {
                this.gameState.player.baseAttack += 1;
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "攻击力 +1", type: 'success' });
            } else if (choice === 'upg_defense') {
                this.gameState.player.baseDefense += 1;
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "防御力 +1", type: 'success' });
            } else if (choice === 'upg_range') {
                console.log('[DEBUG] 应用射程升级 - 当前baseRange:', this.gameState.player.baseRange);
                this.gameState.player.baseRange += 1;
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "射程 +1", type: 'success' });
            }
            this.gameState.ui.upgradeMode = false;
        } else {
            return false;
        }

        // Proceed to next level (levelIndex is 1-based, convert to 0-based array index)
        const currentLevelIndex = this.gameState.levelIndex - 1;
        const nextLevelIndex = currentLevelIndex + 1;

        console.log("当前关卡索引:", this.gameState.levelIndex, "下一关索引:", nextLevelIndex, "总关卡数:", LevelData.length);

        if (nextLevelIndex >= LevelData.length) {
            // No more levels? Should have handled victory in tryMoveTo
            console.log("Error: Level out of bounds");
            return false;
        }

        console.log("加载下一关:", LevelData[nextLevelIndex].name);
        console.log("加载关卡前的状态 - 阶段:", this.gameState.phase, "关卡:", this.gameState.levelIndex);
        this.loadLevel(LevelData[nextLevelIndex]);
        console.log("加载关卡后的状态 - 阶段:", this.gameState.phase, "关卡:", this.gameState.levelIndex);
        this.turnSystem.startTurn();
        console.log("startTurn 调用完成");
        return true;
    }

    verifyAndSelectClass(classId) {
        console.log("Selected Class:", classId);

        // Apply class data to player
        const classData = ClassData[classId];
        if (!classData) {
            console.error("Invalid class ID:", classId);
            return;
        }

        this.gameState.player.class = classId;
        this.gameState.player.baseSpeed = classData.stats.speed;
        this.gameState.player.baseAttack = classData.stats.attack;
        this.gameState.player.baseDefense = classData.stats.defense;
        this.gameState.player.baseRange = classData.stats.range;

        console.log("Applied class stats:", classData.stats);

        const classSpriteMap = {
            swordMaster: 'sword-master',
            xingtianWarrior: 'xingtian-warrior',
            maoshanDaoist: 'maoshan-daoist',
            geomancer: 'geomancer'
        };

        const spriteId = classSpriteMap[classId];
        this.gameState.player.spriteId = spriteId || null;
        if (spriteId && this.spriteAnimationManager && this.spriteAnimationManager.spriteCache.has(spriteId)) {
            this.spriteAnimationManager.playAnimation('player', spriteId, 'idle', { loop: true });
        }

        // Start the game
        this.turnSystem.startTurn();
    }


    onPointerMove(x, y) {
        // Class Selection Slide
        if (this.gameState.phase === 'class_selection' && this.gameState.ui.isSliding) {
            // Optional: Visualize drag? For now just track end.
            return true;
        }

        if (!this.gameState.ui.draggingDiceId) return false;
        this.gameState.ui.dragX = x;
        this.gameState.ui.dragY = y;
        return true;
    }

    onPointerUp(x, y) {
        // Class Selection Slide End
        if (this.gameState.phase === 'class_selection' && this.gameState.ui.isSliding) {
            this.gameState.ui.isSliding = false;
            const dx = x - this.gameState.ui.slideStartX;
            if (Math.abs(dx) > 50) {
                // Swipe!
                const classes = ['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer'];
                let idx = this.gameState.ui.classSelectionIndex || 0;

                if (dx > 0) { // Swipe Right -> Prev
                    idx = (idx - 1 + classes.length) % classes.length;
                } else { // Swipe Left -> Next
                    idx = (idx + 1) % classes.length;
                }
                this.gameState.ui.classSelectionIndex = idx;
                console.log("Swiped to:", classes[idx]);
            }
            return true;
        }

        const dieId = this.gameState.ui.draggingDiceId;
        if (!dieId) return false;

        let assigned = false;

        for (const key of Object.keys(this.uiComponents)) {
            if (key === 'footwork' || key === 'subjugation' || key === 'goldenBell') {
                const slotComp = this.uiComponents[key];
                if (slotComp && slotComp.contains(x, y)) {
                    assigned = this.turnSystem.assignDieToSlot(dieId, key);
                    break;
                }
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

        this.updateButtonStates();

        return true;
    }

    handleTileClick(gx, gy) {
        if (this.gameState.phase !== 'adventurer') return;

        // Check if clicking on a monster to attack
        const monster = this.gameState.monsters.find(m => m.x === gx && m.y === gy && m.hp > 0);
        if (monster) {
            this.turnSystem.attackMonster(monster.id);
            return;
        }

        if (gx < 0 || gx >= this.gameState.grid.cols || gy < 0 || gy >= this.gameState.grid.rows) {
            return;
        }

        this.tryMoveTo(gx, gy);
    }

    tryMoveTo(gx, gy) {
        const p = this.gameState.player;
        if (p.isMoving) return false;
        const dx = gx - p.x;
        const dy = gy - p.y;

        // Allow diagonal (distance handled by cost)
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return false;
        if (dx === 0 && dy === 0) return false;

        const cost = this.turnSystem.getMoveCost(p.x, p.y, gx, gy);
        if (!isFinite(cost)) return false;

        if (this.turnSystem.isBlocked(gx, gy)) {
            if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "无法移动！", type: 'error' });
            return false;
        }

        const ok = this.turnSystem.spendFootwork(cost);
        if (!ok) {
            if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "移动力不足！", type: 'warning' });
            return false;
        }

        const fromX = p.x;
        const fromY = p.y;

        p.x = gx;
        p.y = gy;

        if (this.eventBus) {
            p.isMoving = true;
            p.visualX = fromX;
            p.visualY = fromY;

            if (this.spriteAnimationManager && p.spriteId) {
                const perFrame = Math.max(50, Math.floor(PLAYER_MOVE_DURATION / 4));
                this.spriteAnimationManager.playAnimation('player', p.spriteId, 'move', { duration: perFrame });
            }

            this.eventBus.emit('FX_ADD', {
                type: 'player_move_step',
                x: 0,
                y: 0,
                duration: PLAYER_MOVE_DURATION,
                updateCallback: (progress) => {
                    p.visualX = fromX + (gx - fromX) * progress;
                    p.visualY = fromY + (gy - fromY) * progress;
                },
                onComplete: () => {
                    p.visualX = gx;
                    p.visualY = gy;
                    p.isMoving = false;
                    if (this.spriteAnimationManager && p.spriteId) {
                        this.spriteAnimationManager.playAnimation('player', p.spriteId, 'idle');
                    }
                }
            });
        } else {
            p.visualX = gx;
            p.visualY = gy;
        }

        // Recalculate Monster Intents after move
        if (this.turnSystem) {
            this.turnSystem.updateMonsterIntents();
        }

        if (p.x === this.gameState.exit.x && p.y === this.gameState.exit.y) {
            if (this.gameState.monsters.some(m => m.hp > 0)) {
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "请先击败所有怪物！", type: 'warning' });
                console.log("Must kill all monsters first!");
                return true;
            }

            console.log("玩家到达出口，当前关卡:", this.gameState.levelIndex);
            if (this.gameState.levelIndex >= 12) {
                if (this.eventBus) this.eventBus.emit('TOAST_SHOW', { message: "胜利！", type: 'success' });
                this.gameState.phase = 'victory';
                console.log("GAME VICTORY!");
                // Show victory screen?
            } else {
                console.log("设置阶段为 between_levels");
                this.gameState.phase = 'between_levels';
            }
        }

        return true;
    }


    endTurn() {
        if (this.gameState.phase !== 'adventurer') return;
        this.turnSystem.executeEndTurn();
    }
}
