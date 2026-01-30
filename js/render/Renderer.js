import { GameConfig } from '../GameConfig.js';
import { ClassData } from '../ClassSystem.js';
import HeaderPanel from './ui/HeaderPanel.js';
import SlotComponent from './ui/SlotComponent.js';
import DieComponent from './ui/DieComponent.js';
import ButtonComponent from './ui/ButtonComponent.js';
import PanelComponent from './ui/PanelComponent.js';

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

export class Renderer {
    constructor(canvas, gameState, dpr, logicalWidth, logicalHeight) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.state = gameState;

        this.dpr = dpr || 1;
        this.logicalWidth = logicalWidth || canvas.width;
        this.logicalHeight = logicalHeight || canvas.height;

        if (gameState.imageLoader) {
            this.imageLoader = gameState.imageLoader;
        } else {
            console.warn('ImageLoader not initialized in GameState, tile images will not render');
        }

        // Static Layer Cache
        const isWeChat = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
        this.staticCanvas = isWeChat ? wx.createCanvas() : document.createElement('canvas');
        this.staticCtx = this.staticCanvas.getContext('2d');
        this.gridDirty = true;
        this.lastWidth = 0;
        this.lastHeight = 0;

        // Transition State
        this.fadeAlpha = 1.0;
        this.fadeState = 'in';

        // UI Components cache
        this.uiComponents = {};

        if (this.dpr !== 1 && this.ctx && typeof this.ctx.setTransform === 'function') {
            this.ctx.setTransform(1, 0, 0, 1, 0, 0);
            this.ctx.scale(this.dpr, this.dpr);
        }
    }

    render() {
        const width = this.logicalWidth;
        const height = this.logicalHeight;

        // Resize Static Canvas if needed
        if (this.staticCanvas.width !== width || this.staticCanvas.height !== height) {
            this.staticCanvas.width = width;
            this.staticCanvas.height = height;
            this.gridDirty = true;
        }

        if (this.gridDirty) {
            this.drawStaticLayer(width, height);
            this.gridDirty = false;
        }

        // Clear Main Canvas
        // staticLayer has bg.
        this.ctx.drawImage(this.staticCanvas, 0, 0);

        // Apply Viewport Transform for Dynamic Elements
        this.ctx.save();
        if (this.viewport) {
            this.ctx.translate(this.viewport.offsetX, this.viewport.offsetY);
            this.ctx.scale(this.viewport.scale, this.viewport.scale);
        }

        // Draw Dynamic Elements
        // drawGrid/Walls/Exit removed from here
        // this.drawPlayer...
        this.drawPlayer();
        this.drawMonsters();

        // Draw Reachable Tiles (可移动范围提示)
        this.drawReachableTiles();

        this.drawUI();

        // Draw Animations
        if (this.state.animationManager) {
            this.state.animationManager.render(this.ctx);
        }

        // Draw Toasts (Topmost Layer)
        if (this.state.toastManager) {
            this.state.toastManager.render(this.ctx);
        }

        this.ctx.restore();

        // Transition Overlay (Screen Space, ignore viewport)
        this.drawTransition(width, height);
    }

    drawTransition(width, height) {
        if (this.fadeState === 'in') {
            this.fadeAlpha -= 0.05;
            if (this.fadeAlpha <= 0) {
                this.fadeAlpha = 0;
                this.fadeState = 'none';
            }
        } else if (this.fadeState === 'out') {
            this.fadeAlpha += 0.05;
            if (this.fadeAlpha >= 1.0) {
                this.fadeAlpha = 1.0;
                // Callback handled by Main checking alpha or timeout
            }
        }

        if (this.fadeAlpha > 0) {
            this.ctx.save();
            this.ctx.globalAlpha = this.fadeAlpha;
            this.ctx.fillStyle = '#000';
            this.ctx.fillRect(0, 0, width, height);
            this.ctx.restore();
        }
    }

    drawStaticLayer(width, height) {
        const mainCtx = this.ctx;
        this.ctx = this.staticCtx;

        // Clear & BG
        this.ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
        this.ctx.fillRect(0, 0, width, height);

        this.ctx.save();
        if (this.viewport) {
            this.ctx.translate(this.viewport.offsetX, this.viewport.offsetY);
            this.ctx.scale(this.viewport.scale, this.viewport.scale);
        }

        this.drawGrid();
        this.drawWalls();
        this.drawExit();

        this.ctx.restore();
        this.ctx = mainCtx; // Restore
    }

    drawPlayer() {
        const p = this.state.player;
        if (p.hp <= 0) return;

        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        const drawX = (p.visualX !== undefined) ? p.visualX : p.x;
        const drawY = (p.visualY !== undefined) ? p.visualY : p.y;
        const cx = Math.round(ox + drawX * ts + ts / 2);
        const cy = Math.round(oy + drawY * ts + ts / 2);
        const r = ts / 2 - 5;

        let spriteDrawn = false;
        if (this.state.spriteAnimationManager) {
            const spriteId = CLASS_SPRITE_MAP[p.class];
            if (spriteId) {
                const spriteSize = ts;
                const drawX = Math.round(cx - spriteSize / 2);
                const drawY = Math.round(cy - spriteSize / 2);

                const frame = this.state.spriteAnimationManager.getCurrentFrame('player', drawX, drawY);
                if (frame) {
                    this.ctx.drawImage(frame, drawX, drawY, spriteSize, spriteSize);
                    spriteDrawn = true;
                }
            }
        }

        if (!spriteDrawn) {
            // Player Circle
            this.ctx.beginPath();
            this.ctx.arc(cx, cy, r, 0, Math.PI * 2);
            this.ctx.fillStyle = GameConfig.COLORS.PLAYER || '#3498db';
            this.ctx.fill();

            this.ctx.strokeStyle = '#fff';
            this.ctx.lineWidth = 3;
            this.ctx.stroke();

            // Player Icon/Text - 显示当前职业名称
            this.ctx.fillStyle = '#fff';
            this.ctx.font = 'bold 32px "Songti SC", serif';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';

            // 获取当前职业名称
            let playerText = '侠';
            if (this.state.player.class) {
                const classData = ClassData[this.state.player.class];
                if (classData && classData.name) {
                    playerText = classData.name[0]; // 显示职业名称的第一个字
                }
            }

            this.ctx.fillText(playerText, cx, cy);
        }

        // HP Display in bottom right corner
        const hpIconSize = 18;
        const hpX = cx + r - hpIconSize / 2;
        const hpY = cy + r - hpIconSize / 2;

        this.ctx.fillStyle = GameConfig.COLORS.PLAYER_HP || '#e74c3c';
        this.ctx.beginPath();
        this.ctx.moveTo(hpX + hpIconSize / 2, hpY + hpIconSize);
        this.ctx.bezierCurveTo(hpX + hpIconSize, hpY + hpIconSize * 0.7, hpX + hpIconSize, hpY + hpIconSize * 0.3, hpX + hpIconSize / 2, hpY);
        this.ctx.bezierCurveTo(hpX, hpY + hpIconSize * 0.3, hpX, hpY + hpIconSize * 0.7, hpX + hpIconSize / 2, hpY);
        this.ctx.fill();

        this.ctx.fillStyle = '#fff';
        this.ctx.font = 'bold 12px Arial';
        this.ctx.textAlign = 'left';
        this.ctx.fillText(`${this.state.player.hp}`, hpX + hpIconSize + 4, hpY + hpIconSize / 2);
    }

    drawMonsters() {
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.state.monsters.forEach(m => {
            if (m.hp <= 0) return;

            const drawX = (m.visualX !== undefined) ? m.visualX : m.x;
            const drawY = (m.visualY !== undefined) ? m.visualY : m.y;

            const cx = Math.round(ox + drawX * ts + ts / 2);
            const cy = Math.round(oy + drawY * ts + ts / 2);
            const r = ts / 2 - 5;

            let spriteDrawn = false;
            if (this.state.spriteAnimationManager) {
                const spriteId = MONSTER_SPRITE_MAP[m.type];
                if (spriteId) {
                    const spriteSize = ts;
                    const spriteX = Math.round(cx - spriteSize / 2);
                    const spriteY = Math.round(cy - spriteSize / 2);

                    const frame = this.state.spriteAnimationManager.getCurrentFrame(m.id, spriteX, spriteY);
                    if (frame) {
                        this.ctx.drawImage(frame, spriteX, spriteY, spriteSize, spriteSize);
                        spriteDrawn = true;
                    }
                }
            }

            if (!spriteDrawn) {
                // Monster Circle
                this.ctx.beginPath();
                this.ctx.arc(cx, cy, r, 0, Math.PI * 2);
                this.ctx.fillStyle = GameConfig.COLORS.MONSTER || '#e74c3c';
                this.ctx.fill();

                this.ctx.strokeStyle = '#2c3e50';
                this.ctx.lineWidth = 3;
                this.ctx.stroke();

                // Monster Icon
                this.ctx.fillStyle = '#fff';
                this.ctx.font = 'bold 28px "Songti SC", serif';
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';
                this.ctx.fillText(m.name ? m.name[0] : '怪', cx, cy);
            }

            // HP Heart Icon
            const hpIconSize = 16;
            const hpIconX = cx - hpIconSize;
            const hpIconY = cy + r + 8;

            const hpPercent = m.hp / m.maxHp;
            const hpColor = hpPercent > 0.5 ? '#27ae60' : (hpPercent > 0.25 ? '#f39c12' : '#e74c3c');

            this.ctx.fillStyle = hpColor;
            this.ctx.beginPath();
            const hX = hpIconX + hpIconSize / 2;
            const hY = hpIconY;
            this.ctx.moveTo(hX, hY + hpIconSize);
            this.ctx.bezierCurveTo(hX + hpIconSize, hY + hpIconSize * 0.7, hX + hpIconSize, hY + hpIconSize * 0.3, hX, hY);
            this.ctx.bezierCurveTo(hX, hY + hpIconSize * 0.3, hX, hY + hpIconSize * 0.7, hX, hY + hpIconSize);
            this.ctx.fill();

            // HP Number
            this.ctx.fillStyle = GameConfig.COLORS.TEXT || '#eaeaea';
            this.ctx.font = 'bold 12px Arial';
            this.ctx.textAlign = 'left';
            this.ctx.fillText(`${m.hp}`, hpIconX + hpIconSize + 4, hY + hpIconSize / 2);



            // --- Monster Attribute Badges (ATK / DEF) ---
            this.ctx.save();

            // 1. Attack Icon (Top Left)
            const atkIconSize = 20;
            const atkX = cx - r - 2;
            const atkY = cy - r - 2;

            // Attack icon background
            this.ctx.fillStyle = GameConfig.COLORS.ATTACK;
            this.ctx.beginPath();
            this.ctx.arc(atkX, atkY, atkIconSize / 2, 0, Math.PI * 2);
            this.ctx.fill();

            // Sword shape
            this.ctx.strokeStyle = '#fff';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(atkX - 4, atkY + 4);
            this.ctx.lineTo(atkX + 4, atkY - 4);
            this.ctx.moveTo(atkX - 2, atkY + 2);
            this.ctx.lineTo(atkX + 1, atkY + 5);
            this.ctx.stroke();

            // Attack number
            this.ctx.fillStyle = GameConfig.COLORS.TEXT;
            this.ctx.font = 'bold 14px Arial';
            this.ctx.textAlign = 'left';
            this.ctx.fillText(m.attack, atkX + atkIconSize / 2, atkY + atkIconSize / 2);

            // 2. Defense Icon (Top Right)
            const defIconSize = 20;
            const defX = cx + r + 2;
            const defY = cy - r - 2;

            // Defense icon background
            this.ctx.fillStyle = GameConfig.COLORS.DEFENSE;
            this.ctx.beginPath();
            this.ctx.arc(defX, defY, defIconSize / 2, 0, Math.PI * 2);
            this.ctx.fill();

            // Shield line
            this.ctx.strokeStyle = '#fff';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(defX, defY - 4);
            this.ctx.lineTo(defX, defY + 4);
            this.ctx.stroke();

            // Defense number
            this.ctx.fillStyle = GameConfig.COLORS.TEXT;
            this.ctx.fillText(m.defense, defX + defIconSize / 2, defY + defIconSize / 2);

            this.ctx.restore();

            // Damage Preview (Player Phase)
            if (this.state.phase === 'adventurer' && this.state.turnSystem) {
                const p = this.state.player;
                const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
                const range = this.state.turn.range;

                // Only show if in range and LOS
                if (dist <= range && this.state.turnSystem.hasLineOfSight(p.x, p.y, m.x, m.y)) {
                    const atk = this.state.turn.subjugationRemaining;
                    const cost = Math.max(0, m.defense);

                    let potentialDmg = 0;
                    let isBlocked = false;

                    if (atk < cost && cost > 0) {
                        isBlocked = true;
                    } else {
                        if (cost === 0) {
                            potentialDmg = m.hp; // Can kill completely
                        } else {
                            potentialDmg = Math.floor(atk / cost);
                        }
                    }

                    const actualDmg = Math.min(potentialDmg, m.hp); // Cap at current HP
                    const isKill = actualDmg >= m.hp;

                    this.ctx.textAlign = 'center';
                    this.ctx.textBaseline = 'middle';
                    this.ctx.strokeStyle = '#000';
                    this.ctx.lineWidth = 3;

                    if (isBlocked) {
                        // Blocked (Gray 0 or Shield)
                        this.ctx.fillStyle = '#bdc3c7';
                        this.ctx.font = 'bold 24px Arial';
                        this.ctx.strokeText("0", cx, cy);
                        this.ctx.fillText("0", cx, cy);
                    } else if (isKill) {
                        // Kill (Red '斩')
                        this.ctx.fillStyle = '#e74c3c';
                        this.ctx.font = 'bold 32px "Songti SC", serif';
                        this.ctx.strokeText("斩", cx, cy);
                        this.ctx.fillText("斩", cx, cy);
                    } else if (actualDmg > 0) {
                        // Damage (Green -N)
                        this.ctx.fillStyle = '#2ecc71';
                        this.ctx.font = 'bold 24px Arial';
                        this.ctx.strokeText(`-${actualDmg}`, cx, cy);
                        this.ctx.fillText(`-${actualDmg}`, cx, cy);
                    }
                }
            }
        });
    }

    drawGrid() {
        const { rows, cols } = this.state.grid;
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        for (let x = 0; x < cols; x++) {
            for (let y = 0; y < rows; y++) {
                const tileIndex = this.state.getTileImage(x, y);

                if (tileIndex !== undefined && this.imageLoader) {
                    const image = this.imageLoader.getImage(tileIndex, 'floor');

                    if (image) {
                        const drawX = Math.round(ox + x * ts);
                        const drawY = Math.round(oy + y * ts);
                        this.ctx.drawImage(image, drawX, drawY, ts, ts);
                    }
                }
            }
        }

        // 1. Draw Grid Lines (经纬纵横)
        this.ctx.strokeStyle = GameConfig.COLORS.GRID_LINE;
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();

        // Vertical Lines
        for (let c = 0; c <= cols; c++) {
            const x = ox + c * ts;
            this.ctx.moveTo(x, oy);
            this.ctx.lineTo(x, oy + rows * ts);
        }

        // Horizontal Lines
        for (let r = 0; r <= rows; r++) {
            const y = oy + r * ts;
            this.ctx.moveTo(ox, y);
            this.ctx.lineTo(ox + cols * ts, y);
        }
        this.ctx.stroke();

        // 3. Grid Intersections (Star Points style)
        this.ctx.fillStyle = GameConfig.COLORS.GRID_LINE;
        for (let r = 0; r <= rows; r++) {
            for (let c = 0; c <= cols; c++) {
                // Only draw dots at key positions? Or all?
                // Let's draw subtle dots at all intersections for structure
                const x = ox + c * ts;
                const y = oy + r * ts;
                this.ctx.beginPath();
                this.ctx.arc(x, y, 2, 0, Math.PI * 2);
                this.ctx.fill();
            }
        }
    }

    drawExit() {
        const { x, y } = this.state.exit;
        if (x < 0) return;

        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        const exitImage = this.imageLoader ? this.imageLoader.getSingleImage('exit') : null;
        if (exitImage) {
            const drawX = Math.round(ox + x * ts);
            const drawY = Math.round(oy + y * ts);
            this.ctx.drawImage(exitImage, drawX, drawY, ts, ts);
            return;
        }

        // Draw Bamboo/Exit symbol
        const cx = ox + x * ts + ts / 2;
        const cy = oy + y * ts + ts / 2;

        this.ctx.save();
        this.ctx.translate(cx, cy);

        // Glow Effect
        const grad = this.ctx.createRadialGradient(0, 0, 10, 0, 0, 40);
        grad.addColorStop(0, 'rgba(241, 196, 15, 0.4)');
        grad.addColorStop(1, 'rgba(241, 196, 15, 0)');
        this.ctx.fillStyle = grad;
        this.ctx.fillRect(-50, -50, 100, 100);

        this.ctx.fillStyle = GameConfig.COLORS.EXIT;
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.font = 'bold 40px "Songti SC", serif';
        this.ctx.fillText('出口', 0, 0);

        this.ctx.restore();
    }

    drawWalls() {
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.state.walls.forEach(w => {
            const drawX = Math.round(ox + w.x * ts);
            const drawY = Math.round(oy + w.y * ts);
            let drawn = false;

            if (this.imageLoader) {
                const tileIndex = this.state.getWallImage(w.x, w.y);
                if (tileIndex !== undefined) {
                    const image = this.imageLoader.getImage(tileIndex, 'obstacle');
                    if (image) {
                        this.ctx.drawImage(image, drawX, drawY, ts, ts);
                        drawn = true;
                    }
                }
            }

            if (!drawn) {
                this.ctx.fillStyle = GameConfig.COLORS.WALL;
                this.ctx.fillRect(drawX + 5, drawY + 5, ts - 10, ts - 10);

                // High contrast border
                this.ctx.strokeStyle = '#2c3e50';
                this.ctx.lineWidth = 3;
                this.ctx.strokeRect(drawX + 5, drawY + 5, ts - 10, ts - 10);

                // Stone texture details
                this.ctx.strokeStyle = '#7f8c8d';
                this.ctx.lineWidth = 2;
                this.ctx.beginPath();
                this.ctx.moveTo(drawX + 20, drawY + 20);
                this.ctx.lineTo(drawX + 40, drawY + 40);
                this.ctx.stroke();
            }
        });
    }

    drawUI() {
        const width = GameConfig.DESIGN_WIDTH;
        const height = GameConfig.DESIGN_HEIGHT;
        const layout = this.state.ui && this.state.ui.layout ? this.state.ui.layout : null;

        if (!layout) return;

        if (this.state.phase === 'class_selection' && layout.classSelection) {
            this.drawClassSelection(layout.classSelection);
            return;
        }

        // --- Header Panel ---
        if (!this.uiComponents.headerPanel) {
            this.uiComponents.headerPanel = new HeaderPanel(
                layout.header,
                {
                    levelIndex: this.state.levelIndex,
                    playerHp: this.state.player.hp,
                    maxHp: this.state.player.maxHp,
                    phase: this.state.phase
                }
            );
        } else {
            this.uiComponents.headerPanel.levelIndex = this.state.levelIndex;
            this.uiComponents.headerPanel.playerHp = this.state.player.hp;
            this.uiComponents.headerPanel.maxHp = this.state.player.maxHp;
            this.uiComponents.headerPanel.phase = this.state.phase;
        }
        this.uiComponents.headerPanel.draw(this.ctx);

        // --- Slots (Targets) ---
        const slotTypes = ['footwork', 'subjugation', 'goldenBell'];
        slotTypes.forEach(key => {
            const rect = layout.slots[key];
            if (!rect) return;

            // Calculate current/max values based on phase
            let current, max;
            if (this.state.phase === 'adventurer') {
                if (key === 'footwork') {
                    current = this.state.turn.footworkRemaining;
                    max = this.state.turn.footworkTotal;
                } else if (key === 'subjugation') {
                    current = this.state.turn.subjugationRemaining;
                    max = this.state.turn.subjugationTotal;
                } else if (key === 'goldenBell') {
                    current = this.state.turn.goldenBellTotal;
                    max = this.state.turn.goldenBellTotal;
                }
            } else {
                if (key === 'footwork') {
                    current = this.state.turn.footworkTotal;
                    max = this.state.turn.footworkTotal;
                } else if (key === 'subjugation') {
                    current = this.state.turn.subjugationTotal;
                    max = this.state.turn.subjugationTotal;
                } else if (key === 'goldenBell') {
                    current = this.state.turn.goldenBellTotal;
                    max = this.state.turn.goldenBellTotal;
                }
            }

            // Count assigned dice
            let assignedCount = 0;
            this.state.energyDice.forEach(die => {
                if (die.assignedTo === key) assignedCount++;
            });

            if (!this.uiComponents[key]) {
                this.uiComponents[key] = new SlotComponent({
                    x: rect.x,
                    y: rect.y,
                    width: rect.w,
                    height: rect.h,
                    type: key,
                    current: current,
                    max: max,
                    assignedCount: assignedCount,
                    phase: this.state.phase
                });
            } else {
                const remaining = this.state.phase === 'adventurer' && (key === 'footwork' || key === 'subjugation')
                    ? this.state.turn[key + 'Remaining']
                    : 0;
                this.uiComponents[key].updateValues(current, max, assignedCount, this.state.phase, remaining);
            }
            this.uiComponents[key].draw(this.ctx);

            // Draw assigned dice in the slot
            let slotCount = 0;
            this.state.energyDice.forEach(die => {
                if (die.assignedTo === key) {
                    const scale = 0.4;
                    const dSize = GameConfig.UI.DICE_SIZE * scale;
                    const dx = rect.x + 10 + slotCount * (dSize + 5);
                    const dy = rect.y + rect.h - dSize - 8;

                    const dieComp = new DieComponent({
                        x: dx,
                        y: dy,
                        width: dSize,
                        height: dSize
                    }, die.value, false, die.isSaved);
                    dieComp.draw(this.ctx);
                    slotCount++;
                }
            });
        });

        // --- Unassigned Dice (in Hand) ---
        for (const die of this.state.energyDice) {
            if (die.assignedTo) continue; // Skip assigned
            if (this.state.ui.draggingDiceId === die.id) continue;
            const rect = layout.dice[die.id];
            if (!rect) continue;

            const dieComp = new DieComponent({
                x: rect.x,
                y: rect.y,
                width: rect.w,
                height: rect.h
            }, die.value, false, die.isSaved);
            dieComp.draw(this.ctx);
        }

        // --- Primary Action Button ---
        const button = layout.primaryButton;
        const canBegin = this.state.phase === 'energy' && this.state.energyDice.every(d => d.assignedTo);
        const canEnd = this.state.phase === 'adventurer';
        const buttonEnabled = canBegin || canEnd || this.state.phase === 'between_levels';

        let buttonText = GameConfig.TEXT.BEGIN;
        if (this.state.phase === 'adventurer') buttonText = GameConfig.TEXT.END_TURN;
        if (this.state.phase === 'between_levels') buttonText = '抉择';

        if (!this.uiComponents.primaryButton) {
            this.uiComponents.primaryButton = new ButtonComponent({
                x: button.x,
                y: button.y,
                width: button.w,
                height: button.h,
                label: buttonText,
                enabled: buttonEnabled,
                primary: true
            });
        } else {
            this.uiComponents.primaryButton.setLabel(buttonText);
            this.uiComponents.primaryButton.setEnabled(buttonEnabled);
        }
        this.uiComponents.primaryButton.draw(this.ctx);

        // Skill Button
        if (layout.skillButton) {
            this.drawSkillButton(layout.skillButton);
            this.drawSkillDescription(layout.skillButton);
        }

        // Dragging Die
        if (this.state.ui.draggingDiceId) {
            const die = this.state.energyDice.find(d => d.id === this.state.ui.draggingDiceId);
            if (die) {
                const x = this.state.ui.dragX - this.state.ui.dragOffsetX;
                const y = this.state.ui.dragY - this.state.ui.dragOffsetY;
                const dieComp = new DieComponent({
                    x: x,
                    y: y,
                    width: GameConfig.UI.DICE_SIZE,
                    height: GameConfig.UI.DICE_SIZE
                }, die.value, true, die.isSaved);
                dieComp.draw(this.ctx);
            }
        }

        // Between Levels
        if (this.state.phase === 'between_levels' && layout.betweenLevels) {
            this.drawBetweenLevels(layout.betweenLevels);
        }
    }

    drawClassSelection(layoutMap) {
        // Clear Screen
        this.ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
        this.ctx.fillRect(0, 0, GameConfig.DESIGN_WIDTH, GameConfig.DESIGN_HEIGHT);

        const classes = ['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer'];
        const currentIdx = this.state.ui.classSelectionIndex || 0;
        const currentClassId = classes[currentIdx];
        const classData = ClassData[currentClassId];

        // 1. Title
        this.ctx.fillStyle = GameConfig.COLORS.PRIMARY; // Gold Title
        this.ctx.font = 'bold 60px "Songti SC", serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText("画中诡事录", GameConfig.DESIGN_WIDTH / 2, layoutMap.title.y + 30);

        // 2. Showcase Panel
        const showRect = layoutMap.showcase;
        const showcasePanel = new PanelComponent(
            showRect.x,
            showRect.y,
            showRect.w,
            showRect.h
        );
        showcasePanel.draw(this.ctx);

        // Class Name
        this.ctx.fillText(classData.name, showRect.x + showRect.w / 2, showRect.y + 50);

        // 2a. Character Animation in Showcase
        this.drawShowcaseAnimation(showRect, currentClassId);

        // Description (Wrapped and Left Aligned)
        this.ctx.font = '22px "Songti SC", serif';
        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'top';
        const descY = showRect.y + 400;
        this.drawWrappedText(classData.desc, showRect.x + 40, descY, showRect.w - 80, 28);

        // Stats Preview - High Contrast
        const statsY = showRect.y + 520;
        const stats = classData.stats;
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.font = 'bold 28px "Songti SC", serif';
        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        const statsText = `移:${stats.speed} 攻:${stats.attack} 防:${stats.defense} 程:${stats.range}`;
        this.ctx.fillText(statsText, showRect.x + showRect.w / 2, statsY);

        // Slide Indicators (Dots)
        const dotY = showRect.y + showRect.h - 30;
        const dotGap = 30;
        const totalDotW = classes.length * 10 + (classes.length - 1) * dotGap;
        const dotStartX = (GameConfig.DESIGN_WIDTH - totalDotW) / 2;

        classes.forEach((_, idx) => {
            this.ctx.beginPath();
            this.ctx.arc(dotStartX + idx * (10 + dotGap), dotY, 6, 0, Math.PI * 2);
            this.ctx.fillStyle = idx === currentIdx ? GameConfig.COLORS.ACTIVE : '#7f8c8d';
            this.ctx.fill();
        });

        // 3. Selection Icons
        classes.forEach((id, idx) => {
            const rect = layoutMap.icons[id];
            const isSelected = idx === currentIdx;

            // Icon Panel
            const iconPanel = new PanelComponent(
                rect.x,
                rect.y,
                rect.w,
                rect.h
            );
            iconPanel.draw(this.ctx);

            // Icon Text (or Sprite)
            const spriteId = CLASS_SPRITE_MAP[id];
            let spriteDrawn = false;

            if (this.state.spriteAnimationManager) {
                const cache = this.state.spriteAnimationManager.spriteCache;
                if (cache && cache.has(spriteId)) {
                    const anims = cache.get(spriteId);
                    if (anims && anims.has('idle')) {
                        const frames = anims.get('idle');
                        if (frames && frames.length > 0) {
                            const img = frames[0];
                            const sSize = rect.w * 0.8;
                            const sx = rect.x + (rect.w - sSize) / 2;
                            const sy = rect.y + 10;
                            this.ctx.drawImage(img, sx, sy, sSize, sSize);
                            spriteDrawn = true;
                        }
                    }
                }
            }

            if (!spriteDrawn) {
                this.ctx.fillStyle = isSelected ? GameConfig.COLORS.PRIMARY : GameConfig.COLORS.TEXT_DIM;
                this.ctx.font = isSelected ? 'bold 36px "Songti SC"' : '28px "Songti SC"';
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';
                this.ctx.fillText(ClassData[id].name[0], rect.x + rect.w / 2, rect.y + rect.h / 2);
            }

            // Name below (Full Name)
            if (isSelected) {
                this.ctx.fillStyle = GameConfig.COLORS.PRIMARY;
                this.ctx.font = '20px "Songti SC"';
                this.ctx.fillText(ClassData[id].name, rect.x + rect.w / 2, rect.y + rect.h + 20);
            }
        });

        // 4. Confirm Button
        const btn = layoutMap.confirmBtn;
        const confirmButton = new ButtonComponent({
            x: btn.x,
            y: btn.y,
            width: btn.w,
            height: btn.h,
            label: "确认选择",
            enabled: true,
            primary: true
        });
        confirmButton.draw(this.ctx);
    }

    drawBetweenLevels(layout) {
        const panels = layout;

        // Fullscreen dark wash
        const width = GameConfig.DESIGN_WIDTH;
        const height = GameConfig.DESIGN_HEIGHT;
        this.ctx.fillStyle = 'rgba(0,0,0,0.7)';
        this.ctx.fillRect(0, 0, width, height);

        // Main Panel
        const mainPanel = new PanelComponent(
            panels.panel.x,
            panels.panel.y,
            panels.panel.w,
            panels.panel.h,
            this.state.ui.upgradeMode ? GameConfig.TEXT.UPGRADE_TITLE : GameConfig.TEXT.BETWEEN_LEVEL_TITLE
        );
        mainPanel.draw(this.ctx);

        if (this.state.ui.upgradeMode) {
            // Draw 4 Attribute Buttons
            const opts = panels.upgradeOptions;

            const speedBtn = new ButtonComponent({
                x: opts.speed.x,
                y: opts.speed.y,
                width: opts.speed.w,
                height: opts.speed.h,
                label: GameConfig.TEXT.UPG_SPEED,
                enabled: true,
                primary: false
            });
            speedBtn.draw(this.ctx);

            const attackBtn = new ButtonComponent({
                x: opts.attack.x,
                y: opts.attack.y,
                width: opts.attack.w,
                height: opts.attack.h,
                label: GameConfig.TEXT.UPG_ATK,
                enabled: true,
                primary: false
            });
            attackBtn.draw(this.ctx);

            const defenseBtn = new ButtonComponent({
                x: opts.defense.x,
                y: opts.defense.y,
                width: opts.defense.w,
                height: opts.defense.h,
                label: GameConfig.TEXT.UPG_DEF,
                enabled: true,
                primary: false
            });
            defenseBtn.draw(this.ctx);

            const rangeBtn = new ButtonComponent({
                x: opts.range.x,
                y: opts.range.y,
                width: opts.range.w,
                height: opts.range.h,
                label: GameConfig.TEXT.UPG_RNG,
                enabled: true,
                primary: false
            });
            rangeBtn.draw(this.ctx);

        } else {
            // Choice Buttons (Heal vs Upgrade)
            const healBtn = new ButtonComponent({
                x: panels.heal.x,
                y: panels.heal.y,
                width: panels.heal.w,
                height: panels.heal.h,
                label: GameConfig.TEXT.HEAL,
                enabled: true,
                primary: false
            });
            healBtn.draw(this.ctx);

            const growthBtn = new ButtonComponent({
                x: panels.growth.x,
                y: panels.growth.y,
                width: panels.growth.w,
                height: panels.growth.h,
                label: GameConfig.TEXT.UPGRADE,
                enabled: true,
                primary: false
            });
            growthBtn.draw(this.ctx);
        }
    }

    drawSkillButton(rect) {
        const used = this.state.levelSkillUsed;
        const cx = rect.x + rect.w / 2;
        const cy = rect.y + rect.h / 2;

        // Breathing Glow (if available)
        if (!used) {
            const time = Date.now() / 500;
            const alpha = 0.3 + Math.sin(time) * 0.2; // 0.1 to 0.5
            this.ctx.save();
            this.ctx.shadowColor = '#e67e22';
            this.ctx.shadowBlur = 15 + Math.sin(time) * 10;
            this.ctx.fillStyle = `rgba(230, 126, 34, ${alpha})`;
            this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
            this.ctx.restore();
        }

        // Button Shape (Rectangle) - 使用兼容方式绘制圆角矩形
        this.ctx.beginPath();
        const radius = 8;
        // 绘制圆角矩形
        this.ctx.moveTo(rect.x + radius, rect.y);
        this.ctx.lineTo(rect.x + rect.w - radius, rect.y);
        this.ctx.quadraticCurveTo(rect.x + rect.w, rect.y, rect.x + rect.w, rect.y + radius);
        this.ctx.lineTo(rect.x + rect.w, rect.y + rect.h - radius);
        this.ctx.quadraticCurveTo(rect.x + rect.w, rect.y + rect.h, rect.x + rect.w - radius, rect.y + rect.h);
        this.ctx.lineTo(rect.x + radius, rect.y + rect.h);
        this.ctx.quadraticCurveTo(rect.x, rect.y + rect.h, rect.x, rect.y + rect.h - radius);
        this.ctx.lineTo(rect.x, rect.y + radius);
        this.ctx.quadraticCurveTo(rect.x, rect.y, rect.x + radius, rect.y);

        this.ctx.fillStyle = used ? '#95a5a6' : '#e67e22'; // Orange for active, Gray for used
        this.ctx.fill();

        this.ctx.lineWidth = 3;
        this.ctx.strokeStyle = '#fff';
        this.ctx.stroke();

        // Text/Icon
        this.ctx.fillStyle = '#fff';
        this.ctx.font = 'bold 18px "Songti SC", serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText('使用技能', cx, cy);
    }

    drawSkillDescription(skillButtonRect) {
        const playerClass = this.state.player.class;
        if (!playerClass) return;

        const classData = ClassData[playerClass];
        if (!classData || !classData.desc) return;

        // Calculate position to the right of skill button
        const x = skillButtonRect.x + skillButtonRect.w + 20;
        const y = skillButtonRect.y + skillButtonRect.h / 2;

        // Draw skill description text
        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.font = '24px "Songti SC", serif';
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'middle';
        // Draw skill description text (Wrapped)
        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.font = '20px "Songti SC", serif';
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'top';

        const maxWidth = GameConfig.DESIGN_WIDTH - x - 20;
        this.drawWrappedText(classData.desc, x, skillButtonRect.y, maxWidth, 24);
    }

    drawWrappedText(text, x, y, maxWidth, lineHeight) {
        if (!text) return;
        const words = text.split('');
        let line = '';
        let testY = y;

        for (let n = 0; n < words.length; n++) {
            let testLine = line + words[n];
            let metrics = this.ctx.measureText(testLine);
            let testWidth = metrics.width;
            if (testWidth > maxWidth && n > 0) {
                this.ctx.fillText(line, x, testY);
                line = words[n];
                testY += lineHeight;
            } else {
                line = testLine;
            }
        }
        this.ctx.fillText(line, x, testY);
    }

    drawShowcaseAnimation(showRect, classId) {
        const spriteId = CLASS_SPRITE_MAP[classId];
        if (!spriteId || !this.state.spriteAnimationManager) return;

        // Initialize or Update Showcase Animation
        if (this.lastShowcaseClass !== classId) {
            this.lastShowcaseClass = classId;
            this.state.spriteAnimationManager.playAnimation('showcase', spriteId, 'idle', { loop: true });
        }

        // Randomly Trigger Actions
        if (this.state.spriteAnimationManager) {
            const animState = this.state.spriteAnimationManager.animations.get('showcase');
            if (animState && animState.animationName === 'idle') {
                if (Math.random() < 0.005) { // Small chance per frame to trigger action
                    const action = Math.random() < 0.5 ? 'move' : 'attack';
                    this.state.spriteAnimationManager.playAnimation('showcase', spriteId, action);
                }
            }
        }

        const cx = showRect.x + showRect.w / 2;
        const cy = showRect.y + 240; // Position in upper half of showcase
        const spriteSize = 250; // Larger for showcase

        const drawX = Math.round(cx - spriteSize / 2);
        const drawY = Math.round(cy - spriteSize / 2);

        // Use a special key for showcase animation to avoid conflict with game entities
        const frame = this.state.spriteAnimationManager.getCurrentFrame('showcase', drawX, drawY);

        if (frame) {
            this.ctx.drawImage(frame, drawX, drawY, spriteSize, spriteSize);
        } else {
            // Draw loading circle if sprite not ready
            this.ctx.beginPath();
            this.ctx.arc(cx, cy, 60, 0, Math.PI * 2);
            this.ctx.fillStyle = GameConfig.COLORS.PRIMARY;
            this.ctx.fill();
        }
    }

    drawReachableTiles() {
        // 只在adventurer相位显示可移动范围
        if (this.state.phase !== 'adventurer' || !this.state.turnSystem) return;

        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        // 获取可移动范围
        const reachable = this.state.turnSystem.getReachableTiles();
        if (reachable.length === 0) return;

        // 绘制可移动范围的绿色高亮提示
        this.ctx.fillStyle = 'rgba(46, 204, 113, 0.15)'; // Faint Green

        for (const t of reachable) {
            if (t.x === this.state.player.x && t.y === this.state.player.y) continue;

            const rx = ox + t.x * ts;
            const ry = oy + t.y * ts;
            this.ctx.fillRect(rx + 2, ry + 2, ts - 4, ts - 4);
        }
    }

    drawCombatLog() {
        if (!this.state.combatLog || this.state.combatLog.length === 0) return;

        const w = 400;
        const h = 200;
        const x = 20;
        const y = GameConfig.DESIGN_HEIGHT - h - 20;

        // Background
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        this.ctx.beginPath();
        const r = 8;
        // 绘制圆角矩形
        this.ctx.moveTo(x + r, y);
        this.ctx.lineTo(x + w - r, y);
        this.ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        this.ctx.lineTo(x + w, y + h - r);
        this.ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        this.ctx.lineTo(x + r, y + h);
        this.ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        this.ctx.lineTo(x, y + r);
        this.ctx.quadraticCurveTo(x, y, x + r, y);
        this.ctx.fill();

        // Title
        this.ctx.fillStyle = '#bdc3c7';
        this.ctx.font = 'bold 16px Arial';
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'top';
        this.ctx.fillText("战斗记录", x + 10, y + 10);

        // Lines
        const lineHeight = 24;
        const maxLines = 7;
        const startIdx = Math.max(0, this.state.combatLog.length - maxLines);
        const lines = this.state.combatLog.slice(startIdx);

        lines.forEach((entry, i) => {
            let color = '#ecf0f1';
            if (entry.type === 'attack') color = GameConfig.COLORS.ATTACK; // Red/Orange
            if (entry.type === 'damage') color = GameConfig.COLORS.DANGER;
            if (entry.type === 'info') color = '#bdc3c7';

            this.ctx.fillStyle = color;
            this.ctx.font = '16px "Songti SC", serif';
            this.ctx.fillText(entry.text, x + 10, y + 40 + i * lineHeight);
        });
    }
}
