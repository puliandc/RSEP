import { GameConfig } from './GameConfig.js';
import { ClassData } from './ClassSystem.js';

const CLASS_SPRITE_MAP = {
    'swordMaster': 'sword-master',
    'xingtianWarrior': 'xingtian-warrior',
    'maoshanDaoist': 'maoshan-daoist',
    'geomancer': 'geomancer'
};

const MONSTER_SPRITE_MAP = {
    'giantScorpion': 'giant-scorpion',
    'flyingHead': 'flying-head',
    'mandrill': 'mandrill',
    'dragon': 'dragon'
};

export class Renderer {
    constructor(canvas, gameState, dpr, logicalWidth, logicalHeight) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.state = gameState;

        this.dpr = dpr || 1;
        this.logicalWidth = logicalWidth || canvas.width;
        this.logicalHeight = logicalHeight || canvas.height;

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

        // Apply Viewport Transform for drawing logic (Shared)
        // But for static layer catch, we need to replicate it?
        // Actually, if we cache the RESULT of rendering grid, we just drawImage it.
        // But the grid rendering ITSELF needs the viewport transform to align with dynamic elements?
        // NO. `drawGrid` uses `GameConfig.GRID_OFFSET_X`. It assumes Virtual Coordinates (Design Size)?
        // Wait, `render` uses `this.ctx.translate(viewport)`.
        // So `drawGrid` draws in Virtual Space, and Transform maps to Screen.
        // If I cache, I should cache the VIRTUAL SPACE image (Design Width/Height)?
        // Then scaling happens on `drawImage(staticCanvas)`?
        // Yes, that's better. `staticCanvas` size = `GameConfig.DESIGN_WIDTH`.
        // Then `drawImage` scales it?
        // OR: Cache the SCREEN representation.
        // If I cache screen representation, pixelation is minimized.
        // If I cache virtual, `drawImage` scaling might look blurry?
        // But `drawGrid` uses vector graphics (arc, rect).
        // Best is to cache SCREEN representation.
        // So `staticCanvas` matches screen size.
        // `drawStaticLayer` applies SAME transform as `render`.

        if (this.gridDirty) {
            this.drawStaticLayer(width, height);
            this.gridDirty = false;
        }

        // Clear Main Canvas? 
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

        const cx = Math.round(ox + p.x * ts + ts / 2);
        const cy = Math.round(oy + p.y * ts + ts / 2);
        const r = ts / 2 - 5;

        let spriteDrawn = false;
        if (this.state.spriteAnimationManager) {
            const spriteId = CLASS_SPRITE_MAP[p.class];
            if (spriteId) {
                const spriteSize = 100;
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
    }

    drawMonsters() {
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.state.monsters.forEach(m => {
            if (m.hp <= 0) return;

            const drawPosRawX = (m.visualX !== undefined) ? m.visualX : m.x;
            const drawPosRawY = (m.visualY !== undefined) ? m.visualY : m.y;

            const cx = Math.round(ox + drawPosRawX * ts + ts / 2);
            const cy = Math.round(oy + drawPosRawY * ts + ts / 2);
            const r = ts / 2 - 5;

            let spriteDrawn = false;
            if (this.state.spriteAnimationManager) {
                const spriteId = MONSTER_SPRITE_MAP[m.type];
                if (spriteId) {
                    const spriteSize = 100;
                    const drawX = Math.round(cx - spriteSize / 2);
                    const drawY = Math.round(cy - spriteSize / 2);

                    const frame = this.state.spriteAnimationManager.getCurrentFrame(m.id, drawX, drawY);
                    if (frame) {
                        this.ctx.drawImage(frame, drawX, drawY, spriteSize, spriteSize);
                        spriteDrawn = true;
                    }
                }
            }

            if (!spriteDrawn) {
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

            // HP Bar
            const barW = ts - 10;
            const barH = 6;
            const barX = cx - barW / 2;
            const barY = cy + r + 5;

            this.ctx.fillStyle = 'rgba(0,0,0,0.5)';
            this.ctx.fillRect(barX, barY, barW, barH);

            const hpPercent = m.hp / m.maxHp;
            this.ctx.fillStyle = hpPercent > 0.5 ? '#27ae60' : (hpPercent > 0.25 ? '#f39c12' : '#e74c3c');
            this.ctx.fillRect(barX, barY, barW * hpPercent, barH);



            // --- Monster Attribute Badges (ATK / DEF) ---
            this.ctx.save();
            this.ctx.font = 'bold 20px "Songti SC", serif';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';

            // 1. Attack (Top Left)
            const atkX = cx - r + 5;
            const atkY = cy - r + 5;
            this.ctx.fillStyle = 'rgba(0,0,0,0.4)';
            this.ctx.fillRect(atkX - 15, atkY - 12, 45, 24); // Small bg
            this.ctx.fillStyle = GameConfig.COLORS.ATTACK;
            this.ctx.fillText(`攻${m.attack}`, atkX + 8, atkY);

            // 2. Defense (Top Right)
            const defX = cx + r - 5;
            const defY = cy - r + 5;
            this.ctx.fillStyle = 'rgba(0,0,0,0.4)';
            this.ctx.fillRect(defX - 30, defY - 12, 45, 24); // Small bg
            this.ctx.fillStyle = GameConfig.COLORS.DEFENSE;
            this.ctx.fillText(`防${m.defense}`, defX - 8, defY);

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
            const x = ox + w.x * ts;
            const y = oy + w.y * ts;

            this.ctx.fillStyle = GameConfig.COLORS.WALL;
            this.ctx.fillRect(x + 5, y + 5, ts - 10, ts - 10);

            // High contrast border
            this.ctx.strokeStyle = '#2c3e50';
            this.ctx.lineWidth = 3;
            this.ctx.strokeRect(x + 5, y + 5, ts - 10, ts - 10);

            // Stone texture details
            this.ctx.strokeStyle = '#7f8c8d';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(x + 20, y + 20);
            this.ctx.lineTo(x + 40, y + 40);
            this.ctx.stroke();
        });
    }

    // ... drawExit, drawPlayer, drawMonsters (assume handled or updated separately?) ...
    // Keeping existing ones if they use generic GameConfig.COLORS that we already updated.
    // Let's jump to drawUI for slots/buttons/panels.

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
        this.ctx.fillStyle = GameConfig.COLORS.UI_PANEL;
        this.ctx.fillRect(layout.header.x, layout.header.y, layout.header.w, layout.header.h);
        this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
        this.ctx.lineWidth = 4;
        this.ctx.strokeRect(layout.header.x, layout.header.y, layout.header.w, layout.header.h);

        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.font = 'bold 28px "Songti SC", serif';
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'middle';

        const headerY = layout.header.y + layout.header.h / 2;
        this.ctx.fillText(`${GameConfig.TEXT.LEVEL} ${this.state.levelIndex}`, layout.header.x + 30, headerY);

        this.ctx.fillStyle = GameConfig.COLORS.DANGER; // HP is Critical
        const hpText = `${GameConfig.TEXT.HP}: ${this.state.player.hp}/${this.state.player.maxHp}`;
        this.ctx.fillText(hpText, layout.header.x + 200, headerY);

        // Phase Indicator
        this.drawPhaseIndicator(layout.header);

        // --- Slots (Targets) ---
        const slotLabels = {
            footwork: GameConfig.TEXT.FOOTWORK,
            subjugation: GameConfig.TEXT.SUBJUGATION,
            goldenBell: GameConfig.TEXT.GOLDEN_BELL
        };

        // Semantic Colors for Slots
        const slotColors = {
            footwork: GameConfig.COLORS.FOOTWORK,
            subjugation: GameConfig.COLORS.ATTACK,
            goldenBell: GameConfig.COLORS.DEFENSE
        };

        for (const key of Object.keys(layout.slots)) {
            const rect = layout.slots[key];
            const baseColor = slotColors[key] || GameConfig.COLORS.UI_SLOT_BG;

            // Slot Background (Tinted)
            this.ctx.fillStyle = baseColor;
            this.ctx.globalAlpha = 0.2; // Tint effect
            this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
            this.ctx.globalAlpha = 1.0;

            // Border
            this.ctx.strokeStyle = baseColor;
            this.ctx.lineWidth = 3;
            this.ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

            // Label
            this.ctx.fillStyle = baseColor;
            this.ctx.font = 'bold 24px "Songti SC", serif';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(slotLabels[key], rect.x + rect.w / 2, rect.y - 25);

            // Value
            this.ctx.font = 'bold 36px Arial';
            this.ctx.fillStyle = GameConfig.COLORS.TEXT;

            let displayVal = "";
            if (this.state.phase === 'adventurer') {
                // Simplified for adventurer
                if (key === 'footwork') displayVal = `${this.state.turn.footworkRemaining}/${this.state.turn.footworkTotal}`;
                if (key === 'subjugation') displayVal = `${this.state.turn.subjugationRemaining}/${this.state.turn.subjugationTotal}`;
                if (key === 'goldenBell') displayVal = `${this.state.turn.goldenBellTotal}`;
            } else {
                let projected = 0;
                if (key === 'footwork') projected = this.state.turn.footworkTotal;
                if (key === 'subjugation') projected = this.state.turn.subjugationTotal;
                if (key === 'goldenBell') projected = this.state.turn.goldenBellTotal;
                displayVal = `${projected}`;
            }
            this.ctx.fillText(displayVal, rect.x + rect.w / 2, rect.y + rect.h / 2);
        }

        // --- Dice ---
        // 1. Draw Assigned Dice (in Slots)
        const slotCounts = {};
        for (const die of this.state.energyDice) {
            if (die.assignedTo && layout.slots[die.assignedTo]) {
                const sRect = layout.slots[die.assignedTo];
                const count = slotCounts[die.assignedTo] || 0;
                slotCounts[die.assignedTo] = count + 1;

                const scale = 0.4;
                const dSize = GameConfig.UI.DICE_SIZE * scale;
                const dx = sRect.x + 10 + count * (dSize + 5);
                const dy = sRect.y + sRect.h - dSize - 8;

                this.drawDie(dx, dy, dSize, dSize, die.value, false, die.isSaved);
            }
        }

        // 2. Draw Unassigned Dice (in Hand)
        for (const die of this.state.energyDice) {
            if (die.assignedTo) continue; // Skip assigned
            if (this.state.ui.draggingDiceId === die.id) continue;
            const rect = layout.dice[die.id];
            if (!rect) continue;
            this.drawDie(rect.x, rect.y, rect.w, rect.h, die.value, false, die.isSaved);
        }

        // --- Action Button ---
        const button = layout.primaryButton;
        const canBegin = this.state.phase === 'energy' && this.state.energyDice.every(d => d.assignedTo);
        const canEnd = this.state.phase === 'adventurer';
        const buttonEnabled = canBegin || canEnd || this.state.phase === 'between_levels';

        // Button Body
        this.ctx.fillStyle = buttonEnabled ? GameConfig.COLORS.PRIMARY : GameConfig.COLORS.DISABLED;

        this.ctx.beginPath();
        const r = 10;
        // 绘制圆角矩形
        this.ctx.moveTo(button.x + r, button.y);
        this.ctx.lineTo(button.x + button.w - r, button.y);
        this.ctx.quadraticCurveTo(button.x + button.w, button.y, button.x + button.w, button.y + r);
        this.ctx.lineTo(button.x + button.w, button.y + button.h - r);
        this.ctx.quadraticCurveTo(button.x + button.w, button.y + button.h, button.x + button.w - r, button.y + button.h);
        this.ctx.lineTo(button.x + r, button.y + button.h);
        this.ctx.quadraticCurveTo(button.x, button.y + button.h, button.x, button.y + button.h - r);
        this.ctx.lineTo(button.x, button.y + r);
        this.ctx.quadraticCurveTo(button.x, button.y, button.x + r, button.y);
        this.ctx.fill();

        // Border
        this.ctx.lineWidth = 3;
        this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER; // Gold
        this.ctx.stroke();

        // Button Text
        this.ctx.fillStyle = buttonEnabled ? '#1a1a2e' : '#ecf0f1'; // Dark text on Gold button
        this.ctx.font = 'bold 32px "Songti SC"';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';

        let buttonText = GameConfig.TEXT.BEGIN;
        if (this.state.phase === 'adventurer') buttonText = GameConfig.TEXT.END_TURN;
        if (this.state.phase === 'between_levels') buttonText = '抉择';

        this.ctx.fillText(buttonText, button.x + button.w / 2, button.y + button.h / 2);

        // Skill Button
        if (layout.skillButton) {
            this.drawSkillButton(layout.skillButton);
            // Draw Skill Description
            this.drawSkillDescription(layout.skillButton);
        }

        // Dragging Die
        if (this.state.ui.draggingDiceId) {
            const die = this.state.energyDice.find(d => d.id === this.state.ui.draggingDiceId);
            if (die) {
                const x = this.state.ui.dragX - this.state.ui.dragOffsetX;
                const y = this.state.ui.dragY - this.state.ui.dragOffsetY;
                this.drawDie(x, y, GameConfig.UI.DICE_SIZE, GameConfig.UI.DICE_SIZE, die.value, true, die.isSaved);
            }
        }

        // Between Levels
        if (this.state.phase === 'between_levels' && layout.betweenLevels) {
            this.drawBetweenLevels(layout.betweenLevels);
        }
    }

    drawPanel(x, y, w, h) {
        this.ctx.fillStyle = GameConfig.COLORS.UI_PANEL;
        this.ctx.fillRect(x, y, w, h);

        // Double border for "Scroll" look
        this.ctx.lineWidth = 4;
        this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
        this.ctx.strokeRect(x, y, w, h);

        this.ctx.lineWidth = 1;
        this.ctx.strokeStyle = '#d7ccc8';
        this.ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
    }

    drawDie(x, y, w, h, value, isDragging, isSaved = false) {
        this.ctx.save();

        let displayValue = value;
        let rot = 0;
        let tx = x + w / 2;
        let ty = y + h / 2;

        // Rolling Animation
        if (this.state.phase === 'rolling' && !isSaved) {
            displayValue = Math.floor(Math.random() * 6) + 1;
            rot = (Math.random() - 0.5) * 0.5; // Small shake
            tx += (Math.random() - 0.5) * 5;
            ty += (Math.random() - 0.5) * 5;
        }

        // Dragging Scale
        if (isDragging) {
            this.ctx.translate(tx, ty);
            this.ctx.scale(1.2, 1.2);
            this.ctx.translate(-tx, -ty);
        } else {
            this.ctx.translate(tx, ty);
            this.ctx.rotate(rot);
            this.ctx.translate(-tx, -ty);
        }

        // Die Body (Jade Texture)
        const grad = this.ctx.createLinearGradient(x, y, x + w, y + h);
        grad.addColorStop(0, '#fdfbf7'); // Bone White
        grad.addColorStop(1, '#ecf0f1'); // Light Grey

        this.ctx.fillStyle = grad;
        this.ctx.shadowColor = 'rgba(0,0,0,0.2)';
        this.ctx.shadowBlur = 5;
        this.ctx.shadowOffsetY = 2;

        this.ctx.beginPath();
        const radius = 12;
        // 绘制圆角矩形
        this.ctx.moveTo(x + radius, y);
        this.ctx.lineTo(x + w - radius, y);
        this.ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
        this.ctx.lineTo(x + w, y + h - radius);
        this.ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
        this.ctx.lineTo(x + radius, y + h);
        this.ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
        this.ctx.lineTo(x, y + radius);
        this.ctx.quadraticCurveTo(x, y, x + radius, y);
        this.ctx.fill();

        // Border
        if (isSaved) {
            this.ctx.strokeStyle = '#f1c40f'; // Gold for saved die
            this.ctx.lineWidth = 4;
        } else {
            this.ctx.strokeStyle = '#bdc3c7';
            this.ctx.lineWidth = 1;
        }
        this.ctx.stroke();

        this.ctx.shadowColor = 'transparent'; // Reset shadow for pips

        // Draw Pips
        this.drawPips(x, y, w, h, displayValue);

        this.ctx.restore();
    }

    drawPips(x, y, w, h, value) {
        const pipSize = 8;
        const cx = x + w / 2;
        const cy = y + h / 2;
        const gap = w * 0.25;

        // Chinese Dice Colors: 1 and 4 are Red, others Black
        const isRed = (value === 1 || value === 4);
        this.ctx.fillStyle = isRed ? '#c0392b' : '#2c3e50';

        const drawDot = (dx, dy, size = pipSize) => {
            this.ctx.beginPath();
            this.ctx.arc(cx + dx, cy + dy, size, 0, Math.PI * 2);
            this.ctx.fill();
        };

        if (value === 1) {
            this.ctx.fillStyle = '#c0392b'; // Big Red One
            drawDot(0, 0, 16);
        } else if (value === 2) {
            drawDot(0, -gap);
            drawDot(0, gap);
        } else if (value === 3) {
            drawDot(-gap, -gap);
            drawDot(0, 0);
            drawDot(gap, gap);
        } else if (value === 4) {
            this.ctx.fillStyle = '#c0392b';
            drawDot(-gap, -gap);
            drawDot(gap, -gap);
            drawDot(-gap, gap);
            drawDot(gap, gap);
        } else if (value === 5) {
            drawDot(-gap, -gap);
            drawDot(gap, -gap);
            drawDot(0, 0);
            drawDot(-gap, gap);
            drawDot(gap, gap);
        } else if (value === 6) {
            drawDot(-gap, -gap);
            drawDot(gap, -gap);
            drawDot(-gap, 0);
            drawDot(gap, 0);
            drawDot(-gap, gap);
            drawDot(gap, gap);
        }
    }

    drawBetweenLevels(layout) {
        const panels = layout;

        // Fullscreen dark wash
        const width = GameConfig.DESIGN_WIDTH;
        const height = GameConfig.DESIGN_HEIGHT;
        this.ctx.fillStyle = 'rgba(0,0,0,0.7)';
        this.ctx.fillRect(0, 0, width, height);

        // Main Panel
        this.drawPanel(panels.panel.x, panels.panel.y, panels.panel.w, panels.panel.h);

        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.font = 'bold 36px "Songti SC", serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'top';

        // Title changes based on mode
        const titleText = this.state.ui.upgradeMode ? GameConfig.TEXT.UPGRADE_TITLE : GameConfig.TEXT.BETWEEN_LEVEL_TITLE;
        this.ctx.fillText(titleText, panels.panel.x + panels.panel.w / 2, panels.panel.y + 30);

        if (this.state.ui.upgradeMode) {
            // Draw 4 Attribute Buttons
            const opts = panels.upgradeOptions;

            const drawBtn = (rect, text) => {
                this.ctx.fillStyle = GameConfig.COLORS.UI_BUTTON;
                this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
                // Border
                this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
                this.ctx.lineWidth = 2;
                this.ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

                this.ctx.fillStyle = GameConfig.COLORS.UI_BUTTON_TEXT;
                this.ctx.font = 'bold 24px "Songti SC", serif';
                this.ctx.textBaseline = 'middle';
                this.ctx.fillText(text, rect.x + rect.w / 2, rect.y + rect.h / 2);
            };

            drawBtn(opts.speed, GameConfig.TEXT.UPG_SPEED);
            drawBtn(opts.attack, GameConfig.TEXT.UPG_ATK);
            drawBtn(opts.defense, GameConfig.TEXT.UPG_DEF);
            drawBtn(opts.range, GameConfig.TEXT.UPG_RNG);

        } else {
            // Choice Buttons (Heal vs Upgrade)
            this.ctx.fillStyle = GameConfig.COLORS.UI_BUTTON;
            this.ctx.fillRect(panels.heal.x, panels.heal.y, panels.heal.w, panels.heal.h);
            this.ctx.fillRect(panels.growth.x, panels.growth.y, panels.growth.w, panels.growth.h);

            // Borders
            this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(panels.heal.x, panels.heal.y, panels.heal.w, panels.heal.h);
            this.ctx.strokeRect(panels.growth.x, panels.growth.y, panels.growth.w, panels.growth.h);

            this.ctx.fillStyle = GameConfig.COLORS.UI_BUTTON_TEXT;
            this.ctx.font = 'bold 24px "Songti SC", serif';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(GameConfig.TEXT.HEAL, panels.heal.x + panels.heal.w / 2, panels.heal.y + panels.heal.h / 2);
            this.ctx.fillText(GameConfig.TEXT.UPGRADE, panels.growth.x + panels.growth.w / 2, panels.growth.y + panels.growth.h / 2);
        }
    }

    drawPhaseIndicator(headerRect) {
        const phases = [
            { id: 'dice', phases: ['rolling', 'energy'] },
            { id: 'sword', phases: ['adventurer'] },
            { id: 'demon', phases: ['monster_move', 'monster_attack'] }
        ];

        const cx = headerRect.x + headerRect.w - 150; // Right side of header
        const cy = headerRect.y + headerRect.h / 2;
        const spacing = 60;

        // Draw Connecting Line
        this.ctx.beginPath();
        this.ctx.moveTo(cx - spacing, cy);
        this.ctx.lineTo(cx + spacing, cy);
        this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
        this.ctx.lineWidth = 2;
        this.ctx.stroke();

        phases.forEach((p, index) => {
            const x = cx + (index - 1) * spacing;
            const isActive = p.phases.includes(this.state.phase);

            // Node Circle
            this.ctx.beginPath();
            this.ctx.arc(x, cy, 20, 0, Math.PI * 2);
            this.ctx.fillStyle = isActive ? GameConfig.COLORS.PRIMARY : '#34495e';

            if (isActive) {
                this.ctx.shadowColor = GameConfig.COLORS.PRIMARY;
                this.ctx.shadowBlur = 10;
            } else {
                this.ctx.shadowBlur = 0;
            }

            this.ctx.fill();
            this.ctx.lineWidth = 2;
            this.ctx.strokeStyle = isActive ? '#fff' : GameConfig.COLORS.UI_BORDER;
            this.ctx.stroke();
            this.ctx.shadowBlur = 0; // Reset

            // Icon
            this.ctx.fillStyle = isActive ? '#1a1a2e' : '#7f8c8d';

            // Draw Icon based on ID
            if (p.id === 'dice') {
                // Dice Icon
                const s = 14;
                this.ctx.fillRect(x - s / 2, cy - s / 2, s, s);
                this.ctx.fillStyle = isActive ? '#fff' : '#2c3e50';
                this.ctx.beginPath();
                this.ctx.arc(x, cy, 2, 0, Math.PI * 2);
                this.ctx.fill();
            } else if (p.id === 'sword') {
                // Sword Icon
                this.ctx.strokeStyle = isActive ? '#1a1a2e' : '#7f8c8d';
                this.ctx.lineWidth = 3;
                this.ctx.beginPath();
                this.ctx.moveTo(x - 6, cy + 6);
                this.ctx.lineTo(x + 6, cy - 6);
                this.ctx.moveTo(x - 3, cy + 3); // Crossguard
                this.ctx.lineTo(x + 1, cy + 7); // Crossguard
                this.ctx.stroke();
            } else if (p.id === 'demon') {
                // Demon Icon
                this.ctx.beginPath();
                this.ctx.arc(x, cy + 2, 6, 0, Math.PI * 2); // Head
                this.ctx.fill();
                // Horns
                this.ctx.beginPath();
                this.ctx.moveTo(x - 4, cy - 2);
                this.ctx.lineTo(x - 8, cy - 8);
                this.ctx.moveTo(x + 4, cy - 2);
                this.ctx.lineTo(x + 8, cy - 8);
                this.ctx.lineWidth = 2;
                this.ctx.strokeStyle = isActive ? '#1a1a2e' : '#7f8c8d';
                this.ctx.stroke();
            }
        });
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

        // 2. Showcase Area
        const showRect = layoutMap.showcase;
        // Background for showcase
        this.ctx.fillStyle = GameConfig.COLORS.UI_PANEL; // Dark Blue Panel
        this.ctx.fillRect(showRect.x, showRect.y, showRect.w, showRect.h);

        this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER; // Gold Border
        this.ctx.lineWidth = 4;
        this.ctx.strokeRect(showRect.x, showRect.y, showRect.w, showRect.h);

        // Class Name
        this.ctx.fillStyle = GameConfig.COLORS.PRIMARY;
        this.ctx.font = 'bold 48px "Songti SC", serif';
        this.ctx.fillText(classData.name, showRect.x + showRect.w / 2, showRect.y + 60);

        // Description
        this.ctx.font = '24px "Songti SC", serif';
        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.fillText(classData.desc, showRect.x + showRect.w / 2, showRect.y + 120);

        // Stats Preview - High Contrast
        const statsY = showRect.y + 350;
        const stats = classData.stats;
        this.ctx.font = 'bold 28px "Songti SC", serif';

        // Use individual colors for stats?? Or just white? 
        // Let's use simple white with icons later. Text for now.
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

            // Icon Bg
            this.ctx.fillStyle = isSelected ? GameConfig.COLORS.UI_PANEL : 'rgba(255,255,255,0.05)';
            this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

            // Border
            this.ctx.lineWidth = isSelected ? 4 : 2;
            this.ctx.strokeStyle = isSelected ? GameConfig.COLORS.ACTIVE : GameConfig.COLORS.UI_BORDER;
            this.ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

            // Icon Text (First Char)
            this.ctx.fillStyle = isSelected ? GameConfig.COLORS.PRIMARY : GameConfig.COLORS.TEXT_DIM;
            this.ctx.font = isSelected ? 'bold 36px "Songti SC"' : '28px "Songti SC"';
            this.ctx.fillText(ClassData[id].name[0], rect.x + rect.w / 2, rect.y + rect.h / 2);

            // Name below (Full Name)
            if (isSelected) {
                this.ctx.fillStyle = GameConfig.COLORS.PRIMARY;
                this.ctx.font = '20px "Songti SC"';
                this.ctx.fillText(ClassData[id].name, rect.x + rect.w / 2, rect.y + rect.h + 20);
            }
        });

        // 4. Confirm Button
        const btn = layoutMap.confirmBtn;
        this.ctx.fillStyle = GameConfig.COLORS.PRIMARY; // Gold Button

        this.ctx.beginPath();
        const r = 10;
        // 绘制圆角矩形
        this.ctx.moveTo(btn.x + r, btn.y);
        this.ctx.lineTo(btn.x + btn.w - r, btn.y);
        this.ctx.quadraticCurveTo(btn.x + btn.w, btn.y, btn.x + btn.w, btn.y + r);
        this.ctx.lineTo(btn.x + btn.w, btn.y + btn.h - r);
        this.ctx.quadraticCurveTo(btn.x + btn.w, btn.y + btn.h, btn.x + btn.w - r, btn.y + btn.h);
        this.ctx.lineTo(btn.x + r, btn.y + btn.h);
        this.ctx.quadraticCurveTo(btn.x, btn.y + btn.h, btn.x, btn.y + btn.h - r);
        this.ctx.lineTo(btn.x, btn.y + r);
        this.ctx.quadraticCurveTo(btn.x, btn.y, btn.x + r, btn.y);
        this.ctx.fill();

        // Border
        this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
        this.ctx.lineWidth = 2;
        this.ctx.stroke();

        this.ctx.fillStyle = '#1a1a2e'; // Dark Text on Gold
        this.ctx.font = 'bold 32px "Songti SC"';
        this.ctx.fillText("确认选择", btn.x + btn.w / 2, btn.y + btn.h / 2);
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
        this.ctx.fillText(classData.desc, x, y);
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
}

