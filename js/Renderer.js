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
        // Header
        this.ctx.fillStyle = GameConfig.COLORS.TEXT;
        this.ctx.font = 'bold 24px Arial';
        this.ctx.textAlign = 'left';
        this.ctx.fillText(`${GameConfig.TEXT.LEVEL} ${this.state.levelIndex}`, 20, 40);

        this.ctx.fillStyle = GameConfig.COLORS.PLAYER_HP;
        this.ctx.fillText(`${GameConfig.TEXT.HP}: ${this.state.player.hp}`, 200, 40);

        const canvasHeight = (this.canvas && typeof this.canvas.logicalHeight === 'number' && this.canvas.logicalHeight > 0)
            ? this.canvas.logicalHeight
            : this.canvas.height;

        const yBase = canvasHeight - 80;
        this.ctx.font = '16px Arial';
        this.ctx.fillStyle = '#000';

        // Speed
        const d = this.state.dice;
        const p = this.state.player;

        this.ctx.fillText(`${GameConfig.TEXT.SPEED}: ${p.baseSpeed} + [${d.speed}] = ${p.baseSpeed + d.speed}`, 20, yBase);
        this.ctx.fillText(`${GameConfig.TEXT.ATTACK}: ${p.baseAttack} + [${d.attack}] = ${p.baseAttack + d.attack}`, 20, yBase + 25);
        this.ctx.fillText(`${GameConfig.TEXT.DEFENSE}: ${p.baseDefense} + [${d.defense}] = ${p.baseDefense + d.defense}`, 20, yBase + 50);

        // End Turn Button Reminder (Visual only for now)
        this.ctx.fillStyle = '#95a5a6';
        this.ctx.fillRect(250, yBase, 100, 40);
        this.ctx.fillStyle = '#fff';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(GameConfig.TEXT.END_TURN, 300, yBase + 25);
    }
}
