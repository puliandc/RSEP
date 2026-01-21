import { GameConfig } from './GameConfig.js';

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

        this.ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
        this.ctx.fillRect(0, 0, width, height);

        this.drawGrid();
        this.drawWalls();
        this.drawExit();
        this.drawPlayer();
        this.drawMonsters();

        // If holding a potential move, draw path? (TODO)

        this.drawUI();
    }

    drawGrid() {
        const { rows, cols } = this.state.grid;
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.ctx.strokeStyle = GameConfig.COLORS.GRID_LINE;
        this.ctx.fillStyle = GameConfig.COLORS.GRID_BG;
        this.ctx.lineWidth = 1;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const x = ox + c * ts;
                const y = oy + r * ts;

                this.ctx.fillRect(x, y, ts, ts);
                this.ctx.strokeRect(x, y, ts, ts);
            }
        }
    }

    drawWalls() {
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;
        this.ctx.fillStyle = GameConfig.COLORS.WALL;

        this.state.walls.forEach(w => {
            this.ctx.fillRect(ox + w.x * ts, oy + w.y * ts, ts, ts);
        });
    }

    drawExit() {
        const { x, y } = this.state.exit;
        if (x < 0) return;

        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.ctx.fillStyle = GameConfig.COLORS.EXIT;
        this.ctx.fillRect(ox + x * ts, oy + y * ts, ts, ts);
    }

    drawPlayer() {
        const { x, y } = this.state.player;
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        // Draw Blue Square
        this.ctx.fillStyle = GameConfig.COLORS.PLAYER;
        // Padding
        const p = 8;
        this.ctx.fillRect(ox + x * ts + p, oy + y * ts + p, ts - p * 2, ts - p * 2);
    }

    drawMonsters() {
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.state.monsters.forEach(m => {
            if (m.hp <= 0) return;

            // Draw Red Circle
            const cx = ox + m.x * ts + ts / 2;
            const cy = oy + m.y * ts + ts / 2;
            const r = ts / 2 - 8;

            this.ctx.beginPath();
            this.ctx.arc(cx, cy, r, 0, Math.PI * 2);
            this.ctx.fillStyle = GameConfig.COLORS.MONSTER;
            this.ctx.fill();

            // Draw HP Text
            this.ctx.fillStyle = '#fff';
            this.ctx.font = '12px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(m.hp, cx, cy);
        });
    }

    drawUI() {
        const canvasWidth = (this.canvas && typeof this.canvas.logicalWidth === 'number' && this.canvas.logicalWidth > 0)
            ? this.canvas.logicalWidth
            : this.canvas.width;
        const canvasHeight = (this.canvas && typeof this.canvas.logicalHeight === 'number' && this.canvas.logicalHeight > 0)
            ? this.canvas.logicalHeight
            : this.canvas.height;

        const layout = this.state.ui && this.state.ui.layout ? this.state.ui.layout : null;

        if (!layout) {
            this.ctx.fillStyle = GameConfig.COLORS.TEXT;
            this.ctx.font = 'bold 24px Arial';
            this.ctx.textAlign = 'left';
            this.ctx.fillText(`${GameConfig.TEXT.LEVEL} ${this.state.levelIndex}`, 20, 40);

            this.ctx.fillStyle = GameConfig.COLORS.PLAYER_HP;
            this.ctx.fillText(`${GameConfig.TEXT.HP}: ${this.state.player.hp}`, 200, 40);
            return;
        }

        this.ctx.fillStyle = GameConfig.COLORS.UI_PANEL;
        this.ctx.fillRect(layout.header.x, layout.header.y, layout.header.w, layout.header.h);
        this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
        this.ctx.lineWidth = 1;
        this.ctx.strokeRect(layout.header.x, layout.header.y, layout.header.w, layout.header.h);

        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.font = 'bold 22px Arial';
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'top';
        this.ctx.fillText(`${GameConfig.TEXT.LEVEL} ${this.state.levelIndex}`, layout.header.x + 12, layout.header.y + 10);

        this.ctx.fillStyle = GameConfig.COLORS.PLAYER_HP;
        this.ctx.fillText(`${GameConfig.TEXT.HP}: ${this.state.player.hp}/${this.state.player.maxHp}`, layout.header.x + 160, layout.header.y + 10);

        const phaseLabel = this.state.phase === 'energy'
            ? '运功'
            : (this.state.phase === 'adventurer' ? '降妖' : this.state.phase);
        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.font = '14px Arial';
        this.ctx.fillText(`阶段: ${phaseLabel}`, layout.header.x + 12, layout.header.y + 42);

        this.ctx.fillText(`${GameConfig.TEXT.FOOTWORK}: ${this.state.turn.footworkRemaining}/${this.state.turn.footworkTotal}`, layout.header.x + 12, layout.header.y + 62);
        this.ctx.fillText(`${GameConfig.TEXT.SUBJUGATION}: ${this.state.turn.subjugationRemaining}/${this.state.turn.subjugationTotal}`, layout.header.x + 170, layout.header.y + 62);
        this.ctx.fillText(`${GameConfig.TEXT.GOLDEN_BELL}: ${this.state.turn.goldenBellTotal}`, layout.header.x + 360, layout.header.y + 62);
        this.ctx.fillText(`${GameConfig.TEXT.RANGE}: ${this.state.turn.range}`, layout.header.x + 520, layout.header.y + 62);

        for (const die of this.state.energyDice) {
            const rect = layout.dice[die.id];
            if (!rect) continue;

            const isDragging = this.state.ui.draggingDiceId === die.id;
            const x = isDragging ? (this.state.ui.dragX - this.state.ui.dragOffsetX) : rect.x;
            const y = isDragging ? (this.state.ui.dragY - this.state.ui.dragOffsetY) : rect.y;

            this.ctx.fillStyle = GameConfig.COLORS.UI_DICE;
            this.ctx.fillRect(x, y, rect.w, rect.h);
            this.ctx.fillStyle = GameConfig.COLORS.UI_DICE_TEXT;
            this.ctx.font = 'bold 18px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(String(die.value), x + rect.w / 2, y + rect.h / 2);

            if (die.assignedTo) {
                this.ctx.fillStyle = 'rgba(255,255,255,0.25)';
                this.ctx.fillRect(x, y, rect.w, rect.h);
            }
        }

        const slotLabels = {
            footwork: GameConfig.TEXT.FOOTWORK,
            subjugation: GameConfig.TEXT.SUBJUGATION,
            goldenBell: GameConfig.TEXT.GOLDEN_BELL
        };

        for (const key of Object.keys(layout.slots)) {
            const rect = layout.slots[key];
            this.ctx.fillStyle = GameConfig.COLORS.UI_SLOT;
            this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
            this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
            this.ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

            this.ctx.fillStyle = GameConfig.COLORS.TEXT;
            this.ctx.font = '12px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(slotLabels[key], rect.x + rect.w / 2, rect.y - 10);

            const assigned = this.state.energyDice.filter(d => d.assignedTo === key).map(d => d.value);
            this.ctx.fillText(assigned.length ? assigned.join('+') : '-', rect.x + rect.w / 2, rect.y + rect.h / 2);
        }

        const button = layout.primaryButton;
        const canBegin = this.state.phase === 'energy' && this.state.energyDice.every(d => d.assignedTo);
        const canEnd = this.state.phase === 'adventurer';
        const buttonEnabled = canBegin || canEnd || this.state.phase === 'between_levels';

        this.ctx.fillStyle = buttonEnabled ? GameConfig.COLORS.UI_BUTTON : '#cfcfcf';
        this.ctx.fillRect(button.x, button.y, button.w, button.h);
        this.ctx.fillStyle = GameConfig.COLORS.UI_BUTTON_TEXT;
        this.ctx.font = 'bold 14px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';

        let buttonText = GameConfig.TEXT.BEGIN;
        if (this.state.phase === 'adventurer') buttonText = GameConfig.TEXT.END_TURN;
        if (this.state.phase === 'between_levels') buttonText = '抉择';

        this.ctx.fillText(buttonText, button.x + button.w / 2, button.y + button.h / 2);

        if (this.state.phase === 'between_levels' && layout.betweenLevels) {
            const panel = layout.betweenLevels.panel;
            const heal = layout.betweenLevels.heal;
            const growth = layout.betweenLevels.growth;

            this.ctx.fillStyle = 'rgba(0,0,0,0.25)';
            this.ctx.fillRect(0, 0, canvasWidth, canvasHeight);

            this.ctx.fillStyle = GameConfig.COLORS.UI_PANEL;
            this.ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
            this.ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
            this.ctx.strokeRect(panel.x, panel.y, panel.w, panel.h);

            this.ctx.fillStyle = GameConfig.COLORS.TEXT;
            this.ctx.font = 'bold 16px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'top';
            this.ctx.fillText('画境之间', panel.x + panel.w / 2, panel.y + 14);

            this.ctx.fillStyle = GameConfig.COLORS.UI_BUTTON;
            this.ctx.fillRect(heal.x, heal.y, heal.w, heal.h);
            this.ctx.fillRect(growth.x, growth.y, growth.w, growth.h);

            this.ctx.fillStyle = GameConfig.COLORS.UI_BUTTON_TEXT;
            this.ctx.font = 'bold 14px Arial';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText('调息(回满)', heal.x + heal.w / 2, heal.y + heal.h / 2);
            this.ctx.fillText('顿悟(+身法)', growth.x + growth.w / 2, growth.y + growth.h / 2);
        }

        const yBase = canvasHeight - 60;
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'top';
        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.font = '12px Arial';
        this.ctx.fillText(`canvas: ${canvasWidth}x${canvasHeight}`, 12, yBase);
    }
}
