import { GameConfig } from './GameConfig.js';
import { ClassData } from './ClassSystem.js';

export class Renderer {
    constructor(canvas, gameState) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.state = gameState;

        const dpr = (canvas && typeof canvas.devicePixelRatio === 'number' && canvas.devicePixelRatio > 0)
            ? canvas.devicePixelRatio
            : 1;

        if (dpr !== 1 && this.ctx && typeof this.ctx.setTransform === 'function') {
            this.ctx.setTransform(1, 0, 0, 1, 0, 0);
            this.ctx.scale(dpr, dpr);
        }
    }

    render() {
        const width = (this.canvas && typeof this.canvas.logicalWidth === 'number' && this.canvas.logicalWidth > 0)
            ? this.canvas.logicalWidth
            : this.canvas.width;
        const height = (this.canvas && typeof this.canvas.logicalHeight === 'number' && this.canvas.logicalHeight > 0)
            ? this.canvas.logicalHeight
            : this.canvas.height;

        // Clear with Parchment Background
        this.ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
        this.ctx.fillRect(0, 0, width, height);

        // Apply Viewport Transform (SHOW_ALL)
        this.ctx.save();
        if (this.viewport) {
            this.ctx.translate(this.viewport.offsetX, this.viewport.offsetY);
            this.ctx.scale(this.viewport.scale, this.viewport.scale);
        }

        // Draw decorative border for the game area? (Optional)
        // For now, focus on the grid content.

        this.drawGrid();
        this.drawWalls();
        this.drawExit();
        this.drawPlayer();
        this.drawMonsters();

        this.drawUI();

        this.ctx.restore();
    }

    drawGrid() {
        const { rows, cols } = this.state.grid;
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.ctx.fillStyle = GameConfig.COLORS.GRID_LINE;

        // Draw Ink Dots at corners instead of full lines for a cleaner look
        for (let r = 0; r <= rows; r++) {
            for (let c = 0; c <= cols; c++) {
                const x = ox + c * ts;
                const y = oy + r * ts;

                // Draw a small irregular dot
                this.ctx.beginPath();
                this.ctx.arc(x, y, 3, 0, Math.PI * 2);
                this.ctx.fill();
            }
        }
    }

    drawWalls() {
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.state.walls.forEach(w => {
            const x = ox + w.x * ts;
            const y = oy + w.y * ts;

            // stylized ink stone
            this.ctx.fillStyle = GameConfig.COLORS.WALL;
            this.ctx.fillRect(x + 5, y + 5, ts - 10, ts - 10);

            // Border
            this.ctx.strokeStyle = '#5d4037';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(x + 5, y + 5, ts - 10, ts - 10);

            // Detail lines
            this.ctx.beginPath();
            this.ctx.moveTo(x + 15, y + 15);
            this.ctx.lineTo(x + 30, y + 30);
            this.ctx.stroke();
        });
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

        this.ctx.fillStyle = GameConfig.COLORS.EXIT;
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.font = 'bold 40px "Songti SC", serif';
        this.ctx.fillText('出口', 0, 0);

        this.ctx.restore();
    }

    drawPlayer() {
        const { x, y } = this.state.player;
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        const cx = ox + x * ts + ts / 2;
        const cy = oy + y * ts + ts / 2;
        const r = ts / 2 - 8;

        // Token Body
        this.ctx.beginPath();
        this.ctx.arc(cx, cy, r, 0, Math.PI * 2);
        this.ctx.fillStyle = GameConfig.COLORS.PLAYER_TOKEN_BG;
        this.ctx.fill();

        // Token Border
        this.ctx.lineWidth = 3;
        this.ctx.strokeStyle = GameConfig.COLORS.PLAYER;
        this.ctx.stroke();

        // Character
        this.ctx.fillStyle = GameConfig.COLORS.PLAYER;
        this.ctx.font = 'bold 36px "Songti SC", serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText('侠', cx, cy);

        // HP Badge (?) - Optional, but UI shows HP. 
        // Maybe a small dot if injured? Let's stick to simple "Xia" for now.
    }

    drawMonsters() {
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.state.monsters.forEach(m => {
            if (m.hp <= 0) return;

            const cx = ox + m.x * ts + ts / 2;
            const cy = oy + m.y * ts + ts / 2;
            const r = ts / 2 - 8;

            // Token Body
            this.ctx.beginPath();
            this.ctx.arc(cx, cy, r, 0, Math.PI * 2);
            this.ctx.fillStyle = GameConfig.COLORS.MONSTER_TOKEN_BG;
            this.ctx.fill();

            // Token Border
            this.ctx.lineWidth = 3;
            // Differentiate monster types if needed, but for now uniform "Demon" style
            this.ctx.strokeStyle = GameConfig.COLORS.MONSTER;
            this.ctx.stroke();

            // Character
            this.ctx.fillStyle = GameConfig.COLORS.MONSTER;
            this.ctx.font = 'bold 36px "Songti SC", serif';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            // Use first char of name or generic '魔'
            const label = m.name ? m.name[0] : '魔';
            this.ctx.fillText(label, cx, cy);

            // HP Text (Small)
            this.ctx.fillStyle = '#000';
            this.ctx.font = '12px Arial';
            this.ctx.fillText(m.hp, cx + r / 1.5, cy - r / 1.5); // Top right corner

            // Red Cross for Damage (Wuxia injured style)
            if (m.maxHp && m.hp < m.maxHp) {
                this.ctx.lineWidth = 4;
                this.ctx.strokeStyle = 'rgba(192, 57, 43, 0.9)'; // Blood red
                this.ctx.lineCap = 'round';

                const crossSize = r * 0.8;
                this.ctx.beginPath();
                this.ctx.moveTo(cx - crossSize, cy - crossSize);
                this.ctx.lineTo(cx + crossSize, cy + crossSize);
                this.ctx.moveTo(cx + crossSize, cy - crossSize);
                this.ctx.lineTo(cx - crossSize, cy + crossSize);
                this.ctx.stroke();
            }

            // Intent Indicator (Sword if can attack player)
            const p = this.state.player;
            const dist = Math.max(Math.abs(m.x - p.x), Math.abs(p.y - m.y));
            // Check simplified intent (if range, has LOS)
            // Note: This matches TurnSystem.check intent roughly
            if (dist <= m.range) {
                // We need to check LOS, but Renderer doesn't catch TurnSystem instance easily?
                // We can pass TurnSystem to Renderer or just do a simple Bresenham here?
                // Or better: State should have 'monsterIntents'.
                // For now, let's just mark "In Range" with a small indicator.

                this.ctx.fillStyle = '#e74c3c';
                this.ctx.font = 'bold 24px Arial';
                this.ctx.textAlign = 'right';
                this.ctx.fillText('⚔️', cx + r, cy - r);
            }
        });
    }

    drawUI() {
        const width = GameConfig.DESIGN_WIDTH;
        const height = GameConfig.DESIGN_HEIGHT;
        const layout = this.state.ui && this.state.ui.layout ? this.state.ui.layout : null;

        if (!layout) return;

        // Class Selection handling
        if (this.state.phase === 'class_selection' && layout.classSelection) {
            this.drawClassSelection(layout.classSelection);
            return;
        }

        // --- Header Panel ---
        this.drawPanel(layout.header.x, layout.header.y, layout.header.w, layout.header.h);

        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.font = 'bold 28px "Songti SC", serif';
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'middle';

        const headerY = layout.header.y + layout.header.h / 2;
        // Draw decorative lines or simple text
        this.ctx.fillText(`${GameConfig.TEXT.LEVEL} ${this.state.levelIndex}`, layout.header.x + 30, headerY);

        this.ctx.fillStyle = GameConfig.COLORS.PLAYER_HP;
        const hpText = `${GameConfig.TEXT.HP}: ${this.state.player.hp}/${this.state.player.maxHp}`;
        this.ctx.fillText(hpText, layout.header.x + 200, headerY);

        const phaseLabel = this.state.phase === 'energy'
            ? '投掷'
            : (this.state.phase === 'adventurer' ? '行动' : this.state.phase);
        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.fillText(`阶段: ${phaseLabel}`, layout.header.x + 450, headerY);


        // --- Slots (Targets) ---
        const slotLabels = {
            footwork: GameConfig.TEXT.FOOTWORK,
            subjugation: GameConfig.TEXT.SUBJUGATION,
            goldenBell: GameConfig.TEXT.GOLDEN_BELL
        };

        // Map slot keys to Turn State values
        const slotValues = {
            footwork: `${this.state.turn.footworkRemaining}/${this.state.turn.footworkTotal}`,
            subjugation: `${this.state.turn.subjugationRemaining}/${this.state.turn.subjugationTotal}`,
            goldenBell: `${this.state.turn.goldenBellTotal}` // Def is static pool usually? Or deplete? 
            // GDD: Def is used to divide damage. It doesn't deplete per hit usually in this genre? 
            // Wait: "Damage = Floor(Sum/Def)". It's a static reduction factor for the turn. 
            // So just show Total.
        };

        for (const key of Object.keys(layout.slots)) {
            const rect = layout.slots[key];

            // Slot Background (Faint Wood)
            this.ctx.fillStyle = GameConfig.COLORS.UI_SLOT;
            this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

            // Stylized Border (Corners)
            this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

            // Label
            this.ctx.fillStyle = GameConfig.COLORS.TEXT;
            this.ctx.font = '22px "Songti SC", serif';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(slotLabels[key], rect.x + rect.w / 2, rect.y - 20);

            // Value Display
            // If in Energy Phase, show Assigned Dice Count or Sum?
            // If in Adventurer Phase, show Remaining/Total

            this.ctx.font = 'bold 28px Arial';
            this.ctx.fillStyle = GameConfig.COLORS.TEXT;

            if (this.state.phase === 'adventurer') {
                const val = slotValues[key];
                this.ctx.fillText(val, rect.x + rect.w / 2, rect.y + rect.h / 2);
            } else {
                // Energy Phase: Show Dice Sum
                const assigned = this.state.energyDice.filter(d => d.assignedTo === key).reduce((a, b) => a + b.value, 0);
                // Also add Base stat? 
                // recomputeAllocations adds base stat.
                // Let's rely on state.turn values which are updated in real-time by TurnSystem
                // But TurnSystem updates state.turn only on recompute? Yes.

                // Show Total Projected
                let projected = 0;
                if (key === 'footwork') projected = this.state.turn.footworkTotal;
                if (key === 'subjugation') projected = this.state.turn.subjugationTotal;
                if (key === 'goldenBell') projected = this.state.turn.goldenBellTotal;

                this.ctx.fillText(`${projected}`, rect.x + rect.w / 2, rect.y + rect.h / 2);
            }
        }

        // --- Dice (Bone/Jade Tiles) ---
        for (const die of this.state.energyDice) {
            if (this.state.ui.draggingDiceId === die.id) continue;

            const rect = layout.dice[die.id];
            if (!rect) continue;

            this.drawDie(rect.x, rect.y, rect.w, rect.h, die.value, false);

            // If assigned, dim it out
            if (die.assignedTo) {
                this.ctx.fillStyle = 'rgba(244, 241, 234, 0.7)'; // Parchment overlay
                this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
            }
        }

        // --- Action Button ---
        const button = layout.primaryButton;
        const canBegin = this.state.phase === 'energy' && this.state.energyDice.every(d => d.assignedTo);
        const canEnd = this.state.phase === 'adventurer';
        const buttonEnabled = canBegin || canEnd || this.state.phase === 'between_levels';

        // --- Skill Button ---
        if (layout.skillButton) {
            const skillRect = layout.skillButton;
            const skillActive = this.state.turn.skillActive || false;
            // We need logic to know if skill is usable. 
            // Usually passed in state. For now assume logic handles it.
            // Highlight if usable and not used? Or highlight when active?
            // "Active Skills" usually instant trigger or toggle. 
            // GDD: "Click to trigger".
            // Show as "Available" (Colored) vs "Used" (Gray).
            this.drawSkillButton(skillRect);
        }

        // Button Body

        // Button Body
        this.ctx.fillStyle = buttonEnabled ? GameConfig.COLORS.UI_BUTTON : '#bdc3c7';
        // Rounded Rect for Button
        this.ctx.beginPath();
        const r = 10;
        this.ctx.moveTo(button.x + r, button.y);
        this.ctx.lineTo(button.x + button.w - r, button.y);
        this.ctx.quadraticCurveTo(button.x + button.w, button.y, button.x + button.w, button.y + r);
        this.ctx.lineTo(button.x + button.w, button.y + button.h - r);
        this.ctx.quadraticCurveTo(button.x + button.w, button.y + button.h, button.x + button.w - r, button.y + button.h);
        this.ctx.lineTo(button.x + r, button.y + button.h);
        this.ctx.quadraticCurveTo(button.x, button.y + button.h, button.x, button.y + button.h - r);
        this.ctx.lineTo(button.x, button.y + r);
        this.ctx.quadraticCurveTo(button.x, button.y, button.x + r, button.y);
        this.ctx.closePath();
        this.ctx.fill();

        // Button Text
        this.ctx.fillStyle = buttonEnabled ? GameConfig.COLORS.UI_BUTTON_TEXT : '#ecf0f1';
        this.ctx.font = 'bold 28px "Songti SC", serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';

        let buttonText = GameConfig.TEXT.BEGIN;
        if (this.state.phase === 'adventurer') buttonText = GameConfig.TEXT.END_TURN;
        if (this.state.phase === 'between_levels') buttonText = '抉择';

        this.ctx.fillText(buttonText, button.x + button.w / 2, button.y + button.h / 2);

        // --- Dragging Die (Top Layer) ---
        if (this.state.ui.draggingDiceId) {
            const die = this.state.energyDice.find(d => d.id === this.state.ui.draggingDiceId);
            const rect = layout.dice[die.id];
            if (die && rect) {
                const x = this.state.ui.dragX - this.state.ui.dragOffsetX;
                const y = this.state.ui.dragY - this.state.ui.dragOffsetY;

                this.ctx.save();
                this.ctx.shadowColor = 'rgba(0,0,0,0.4)';
                this.ctx.shadowBlur = 15;
                this.ctx.shadowOffsetY = 10;

                this.drawDie(x, y, rect.w, rect.h, die.value, true);

                this.ctx.restore();
            }
        }

        // --- Between Levels Modal ---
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

    drawDie(x, y, w, h, value, isDragging) {
        // Die Body (Bone/Jade)
        this.ctx.fillStyle = GameConfig.COLORS.UI_DICE_BG;
        this.ctx.fillRect(x, y, w, h);

        // Border
        this.ctx.lineWidth = 2;
        this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
        this.ctx.strokeRect(x, y, w, h);
        // Bevel effect
        this.ctx.fillStyle = 'rgba(255,255,255,0.8)';
        this.ctx.fillRect(x, y, w, 5);
        this.ctx.fillRect(x, y, 5, h);

        // Pips (or Number) - Using Pips could be more stylistic, but number is clearer.
        // Let's use Chinese characters for numbers? 一 二 三... 
        // Might be confusing if values > 6. Let's stick to Arabic numerals but styled.

        this.ctx.fillStyle = (value === 1 || value === 4) ? '#c0392b' : GameConfig.COLORS.UI_DICE_INK; // 1 and 4 are red in Chinese dice often
        this.ctx.font = 'bold 48px "Songti SC", serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(String(value), x + w / 2, y + h / 2 + 4);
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
        this.ctx.fillText(GameConfig.TEXT.BETWEEN_LEVEL_TITLE, panels.panel.x + panels.panel.w / 2, panels.panel.y + 30);

        // Choice Buttons
        this.ctx.fillStyle = GameConfig.COLORS.UI_BUTTON;
        this.ctx.fillRect(panels.heal.x, panels.heal.y, panels.heal.w, panels.heal.h);
        this.ctx.fillRect(panels.growth.x, panels.growth.y, panels.growth.w, panels.growth.h);

        this.ctx.fillStyle = GameConfig.COLORS.UI_BUTTON_TEXT;
        this.ctx.font = 'bold 24px "Songti SC", serif';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(GameConfig.TEXT.HEAL, panels.heal.x + panels.heal.w / 2, panels.heal.y + panels.heal.h / 2);
        this.ctx.fillText(GameConfig.TEXT.UPGRADE, panels.growth.x + panels.growth.w / 2, panels.growth.y + panels.growth.h / 2);
        this.ctx.fillText(GameConfig.TEXT.HEAL, panels.heal.x + panels.heal.w / 2, panels.heal.y + panels.heal.h / 2);
        this.ctx.fillText(GameConfig.TEXT.UPGRADE, panels.growth.x + panels.growth.w / 2, panels.growth.y + panels.growth.h / 2);
    }

    drawClassSelection(layoutMap) {
        const width = GameConfig.DESIGN_WIDTH;
        const height = GameConfig.DESIGN_HEIGHT;

        // Dark Background
        this.ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
        this.ctx.fillRect(0, 0, width, height);

        // Title
        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.font = 'bold 48px "Songti SC", serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'top';
        this.ctx.fillText(GameConfig.TEXT.CHOOSE_CLASS || '请选择门派', width / 2, 100);

        for (const [id, rect] of Object.entries(layoutMap)) {
            const data = ClassData[id];

            // Card Background
            this.ctx.fillStyle = GameConfig.COLORS.UI_PANEL;
            this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

            // Border
            this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
            this.ctx.lineWidth = 3;
            this.ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

            // Highlight selected? (Not needed for simple click)

            // Class Name
            this.ctx.fillStyle = GameConfig.COLORS.TEXT;
            this.ctx.font = 'bold 32px "Songti SC", serif';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'top';
            this.ctx.fillText(data.name, rect.x + rect.w / 2, rect.y + 20);

            // Placeholder Icon Area
            this.ctx.fillStyle = '#ddd';
            this.ctx.fillRect(rect.x + 20, rect.y + 60, rect.w - 40, rect.w - 40);
            // TODO: Draw actual image if loaded

            // Description (Short)
            this.ctx.fillStyle = GameConfig.COLORS.TEXT_LIGHT;
            this.ctx.font = '16px Arial';
            // Simple wrap or truncate?
            // Just draw first few chars for now
            this.ctx.fillText(data.desc.substring(0, 10) + '...', rect.x + rect.w / 2, rect.y + rect.h - 30);
        }
    }

    drawSkillButton(rect) {
        const used = this.state.levelSkillUsed;

        // Button Shape (Circle/Seal)
        this.ctx.beginPath();
        const r = rect.w / 2;
        this.ctx.arc(rect.x + r, rect.y + r, r, 0, Math.PI * 2);

        this.ctx.fillStyle = used ? '#95a5a6' : '#e67e22'; // Orange for active, Gray for used
        this.ctx.fill();

        this.ctx.lineWidth = 3;
        this.ctx.strokeStyle = '#fff';
        this.ctx.stroke();

        // Text/Icon
        this.ctx.fillStyle = '#fff';
        this.ctx.font = 'bold 24px "Songti SC", serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText('技', rect.x + r, rect.y + r);
    }
}

