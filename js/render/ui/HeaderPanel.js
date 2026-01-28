/**
 * HeaderPanel.js - 头部信息面板组件
 *
 * 显示游戏状态信息，包括：
 * - 当前关卡数
 * - 玩家 HP（低 HP 时显示警告色）
 * - 阶段指示器（骰子/剑/恶魔图标，指示当前游戏阶段）
 *
 * @class HeaderPanel
 * @extends Component
 */

import Component from '../Component.js';
import { GameConfig } from '../../GameConfig.js';
import { drawPanel } from '../utils.js';

class HeaderPanel extends Component {
    /**
     * 创建一个新的 HeaderPanel 实例
     *
     * @constructor
     * @param {Object} bounds - 组件的边界信息
     * @param {number} bounds.x - 组件左上角的 X 坐标（虚拟坐标）
     * @param {number} bounds.y - 组件左上角的 Y 坐标（虚拟坐标）
     * @param {number} bounds.width - 组件的宽度
     * @param {number} bounds.height - 组件的高度
     * @param {Object} params - 头部面板参数
     * @param {number} params.levelIndex - 当前关卡索引（1-based）
     * @param {number} params.playerHp - 玩家当前 HP
     * @param {number} params.maxHp - 玩家最大 HP
     * @param {string} params.phase - 当前游戏阶段（rolling, energy, adventurer, monster_move, monster_attack）
     */
    constructor({ x, y, width, height }, { levelIndex, playerHp, maxHp, phase }) {
        super({ x, y, width, height });

        /**
         * 当前关卡索引（1-based）
         * @type {number}
         */
        this.levelIndex = levelIndex || 1;

        /**
         * 玩家当前 HP
         * @type {number}
         */
        this.playerHp = playerHp || maxHp;

        /**
         * 玩家最大 HP
         * @type {number}
         */
        this.maxHp = maxHp || 6;

        /**
         * 当前游戏阶段
         * @type {string}
         */
        this.phase = phase || 'rolling';
    }

    /**
     * 绘制头部面板
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D 渲染上下文
     */
    draw(ctx) {
        if (!this.visible) {
            return;
        }

        // 绘制面板背景
        drawPanel(ctx, this.x, this.y, this.width, this.height);

        // 绘制关卡数
        this.drawLevel(ctx);

        // 绘制阶段指示器
        this.drawPhaseIndicator(ctx);
    }

    /**
     * 绘制关卡数
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D 渲染上下文
     * @private
     */
    drawLevel(ctx) {
        const x = Math.round(this.x + 30);
        const y = Math.round(this.y + this.height / 2);

        ctx.fillStyle = GameConfig.COLORS.TEXT;
        ctx.font = 'bold 20px "Songti SC"';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${GameConfig.TEXT.LEVEL}: ${this.levelIndex}`, x, y);
    }

    /**
     * 绘制 HP 显示
     *
     * 如果 HP 低于 30%，使用 DANGER 颜色显示警告
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D 渲染上下文
     * @private
     */
    drawHp(ctx) {
        const x = Math.round(this.x + 30);
        const y = Math.round(this.y + this.height / 2 + 30);

        // 检查 HP 是否低于 30%
        const hpRatio = this.playerHp / this.maxHp;
        const isLowHp = hpRatio < 0.3;

        ctx.fillStyle = isLowHp ? GameConfig.COLORS.DANGER : GameConfig.COLORS.TEXT;
        ctx.font = 'bold 20px "Songti SC"';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${GameConfig.TEXT.HP}: ${this.playerHp}/${this.maxHp}`, x, y);
    }

    /**
     * 绘制阶段指示器
     *
     * 阶段指示器包含三个图标：
     * - 骰子图标：代表 rolling 和 energy 阶段
     * - 剑图标：代表 adventurer 阶段
     * - 恶魔图标：代表 monster_move 和 monster_attack 阶段
     *
     * 当前阶段图标会高亮显示（PRIMARY 颜色，带发光效果），
     * 其他阶段显示为灰色。三个图标之间有连接线。
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D 渲染上下文
     * @private
     */
    drawPhaseIndicator(ctx) {
        const phases = [
            { id: 'dice', phases: ['rolling', 'energy'] },
            { id: 'sword', phases: ['adventurer'] },
            { id: 'demon', phases: ['monster_move', 'monster_attack'] }
        ];

        const cx = Math.round(this.x + this.width - 150); // Right side of header
        const cy = Math.round(this.y + this.height / 2);
        const spacing = 60;

        // 绘制连接线
        ctx.beginPath();
        ctx.moveTo(cx - spacing, cy);
        ctx.lineTo(cx + spacing, cy);
        ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
        ctx.lineWidth = 2;
        ctx.stroke();

        // 绘制每个阶段的图标
        phases.forEach((p, index) => {
            const x = cx + (index - 1) * spacing;
            const isActive = p.phases.includes(this.phase);

            // 绘制节点圆形背景
            ctx.beginPath();
            ctx.arc(x, cy, 20, 0, Math.PI * 2);
            ctx.fillStyle = isActive ? GameConfig.COLORS.PRIMARY : '#34495e';

            // 活跃阶段添加发光效果
            if (isActive) {
                ctx.shadowColor = GameConfig.COLORS.PRIMARY;
                ctx.shadowBlur = 10;
            } else {
                ctx.shadowBlur = 0;
            }

            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = isActive ? '#fff' : GameConfig.COLORS.UI_BORDER;
            ctx.stroke();
            ctx.shadowBlur = 0; // Reset shadow

            // 绘制图标
            ctx.fillStyle = isActive ? '#1a1a2e' : '#7f8c8d';

            // 根据阶段类型绘制不同图标
            if (p.id === 'dice') {
                // 骰子图标
                this.drawDiceIcon(ctx, x, cy, isActive);
            } else if (p.id === 'sword') {
                // 剑图标
                this.drawSwordIcon(ctx, x, cy, isActive);
            } else if (p.id === 'demon') {
                // 恶魔图标
                this.drawDemonIcon(ctx, x, cy, isActive);
            }
        });
    }

    /**
     * 绘制骰子图标
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D 渲染上下文
     * @param {number} x - 图标中心 X 坐标
     * @param {number} y - 图标中心 Y 坐标
     * @param {boolean} isActive - 是否为活跃阶段
     * @private
     */
    drawDiceIcon(ctx, x, y, isActive) {
        const s = 14;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
        ctx.fillStyle = isActive ? '#fff' : '#2c3e50';
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
    }

    /**
     * 绘制剑图标
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D 渲染上下文
     * @param {number} x - 图标中心 X 坐标
     * @param {number} y - 图标中心 Y 坐标
     * @param {boolean} isActive - 是否为活跃阶段
     * @private
     */
    drawSwordIcon(ctx, x, y, isActive) {
        ctx.strokeStyle = isActive ? '#1a1a2e' : '#7f8c8d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - 6, y + 6);
        ctx.lineTo(x + 6, y - 6);
        ctx.moveTo(x - 3, y + 3); // Crossguard
        ctx.lineTo(x + 1, y + 7); // Crossguard
        ctx.stroke();
    }

    /**
     * 绘制恶魔图标
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D 渲染上下文
     * @param {number} x - 图标中心 X 坐标
     * @param {number} y - 图标中心 Y 坐标
     * @param {boolean} isActive - 是否为活跃阶段
     * @private
     */
    drawDemonIcon(ctx, x, y, isActive) {
        // 绘制恶魔头部
        ctx.beginPath();
        ctx.arc(x, y + 2, 6, 0, Math.PI * 2);
        ctx.fill();

        // 绘制恶魔角
        ctx.beginPath();
        ctx.moveTo(x - 4, y - 2);
        ctx.lineTo(x - 8, y - 8);
        ctx.moveTo(x + 4, y - 2);
        ctx.lineTo(x + 8, y - 8);
        ctx.lineWidth = 2;
        ctx.strokeStyle = isActive ? '#1a1a2e' : '#7f8c8d';
        ctx.stroke();
    }
}

export default HeaderPanel;
