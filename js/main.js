import { GameState } from './GameState.js';
import { GameConfig } from './GameConfig.js';
import { TurnSystem } from './TurnSystem.js';
import { Renderer } from './Renderer.js';
import { InputManager } from './InputManager.js';
import { LevelData } from './levels/LevelData.js';
import { ToastManager } from './ToastManager.js';
import { AnimationManager } from './AnimationManager.js';
import { ClassData } from './ClassSystem.js';
import { EventBus } from './core/EventBus.js';
import { EventTypes } from './core/EventTypes.js';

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
        if (!isWeChatGame) {
            this.pencilCanvas = document.getElementById('pencilCanvas');
            if (this.pencilCanvas) {
                console.log(`[浏览器环境] Pencil Canvas 尺寸: ${this.pencilCanvas.width} x ${this.pencilCanvas.height}`);
            }
        }

        this.gameState = new GameState();
        this.eventBus = new EventBus();
        this.gameState.toastManager = new ToastManager(this.eventBus); // Initialize ToastManager
        this.gameState.animationManager = new AnimationManager(this.eventBus); // Initialize AnimationManager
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

        this._boundLoop = this.loop.bind(this);
        this._requestAnimationFrame = this.resolveRequestAnimationFrame();

        this.loadLevel(LevelData[0]);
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
        this.gameState.levelSkillUsed = false;

        if (this.renderer) {
            this.renderer.fadeState = 'none';
            this.renderer.fadeAlpha = 0;
            this.renderer.gridDirty = true; // Invalidate static cache
        }

        console.log("关卡加载成功:", levelData.name, "关卡ID:", levelData.id);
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

        const classes = ['paladin', 'barbarian', 'ranger', 'wizard', 'rogue'];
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
            const choice = this.hitTestBetweenLevelChoice(x, y);
            if (choice) {
                this.applyBetweenLevelChoice(choice);
                return true;
            }
        }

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
        // Handle Class Selection FIRST (before primaryButton which may overlap)
        if (this.gameState.phase === 'class_selection') {
            const classLayout = layout.classSelection;
            if (classLayout) {
                const confirmBtn = classLayout.confirmBtn;

                // 1. Check Icons
                for (const [id, rect] of Object.entries(classLayout.icons)) {
                    if (this.hitTestRect(x, y, rect)) {
                        const classes = ['paladin', 'barbarian', 'ranger', 'wizard', 'rogue'];
                        const idx = classes.indexOf(id);
                        if (idx !== -1) {
                            this.gameState.ui.classSelectionIndex = idx;
                            console.log("Selected preview:", id);
                        }
                        return true;
                    }
                }

                // 2. Check Confirm Button
                if (confirmBtn && this.hitTestRect(x, y, confirmBtn)) {
                    console.log('[Class Selection] Confirm button clicked at', x, y);
                    const classes = ['paladin', 'barbarian', 'ranger', 'wizard', 'rogue'];
                    const currentIdx = this.gameState.ui.classSelectionIndex;
                    console.log('[Class Selection] Current index:', currentIdx);
                    if (currentIdx >= 0 && currentIdx < classes.length) {
                        console.log('[Class Selection] Calling verifyAndSelectClass with:', classes[currentIdx]);
                        this.verifyAndSelectClass(classes[currentIdx]);
                    }
                    return true;
                }

                // 3. Initiate Slide (Touch Start) on Showcase area
                if (classLayout.showcase && this.hitTestRect(x, y, classLayout.showcase)) {
                    this.gameState.ui.isSliding = true;
                    this.gameState.ui.slideStartX = x;
                    return true;
                }
            }
            // If no class selection element was hit, don't allow other actions
            return false;
        }

        if (layout.header && this.hitTestRect(x, y, layout.header)) {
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
                console.log('between_levels阶段请点击具体的选择按钮');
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

        // Skill Button Click
        if (layout.skillButton && this.hitTestRect(x, y, layout.skillButton)) {
            if (this.gameState.phase === 'energy' || this.gameState.phase === 'adventurer') {
                this.turnSystem.useActiveSkill();
                return true;
            }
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
            if (this.hitTestRect(x, y, opts.range)) return 'upg_range';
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
                const classes = ['paladin', 'barbarian', 'ranger', 'wizard', 'rogue'];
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

        p.x = gx;
        p.y = gy;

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
