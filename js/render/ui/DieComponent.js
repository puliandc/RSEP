/**
 * DieComponent.js - 骰子组件
 *
 * 用于在画布上绘制骰子的 UI 组件。
 * 支持不同的点数显示、拖拽状态放大效果和保存状态的金色边框。
 *
 * @class DieComponent
 * @extends Component
 */

import Component from '../Component.js';
import { GameConfig } from '../../GameConfig.js';
import { drawRoundedRect } from '../utils.js';

/**
 * 骰子组件
 *
 * 用于显示游戏中的骰子，支持 1-6 的点数显示。
 * 根据拖拽状态和保存状态，提供不同的视觉效果。
 *
 * @example
 * // 创建一个值为 3 的骰子
 * const die = new DieComponent({
 *   x: 100,
 *   y: 100,
 *   width: 100,
 *   height: 100
 * }, 3, false, false);
 *
 * // 在 Canvas 上绘制
 * die.draw(ctx);
 *
 * // 更新骰子状态
 * die.setValue(5);
 * die.setDragging(true);
 * die.setSaved(true);
 */
export default class DieComponent extends Component {
    /**
     * 创建一个新的 DieComponent 实例
     *
     * @constructor
     * @param {Object} bounds - 骰子的边界信息
     * @param {number} bounds.x - 骰子左上角的 X 坐标（虚拟坐标）
     * @param {number} bounds.y - 骰子左上角的 Y 坐标（虚拟坐标）
     * @param {number} bounds.width - 骰子的宽度（默认使用 GameConfig.UI.DICE_SIZE）
     * @param {number} bounds.height - 骰子的高度（默认使用 GameConfig.UI.DICE_SIZE）
     * @param {number} value - 骰子的点数（1-6）
     * @param {boolean} isDragging - 是否处于拖拽状态（影响显示大小和变换效果）
     * @param {boolean} isSaved - 是否已保存（影响边框颜色）
     */
    constructor({ x, y, width, height }, value, isDragging = false, isSaved = false) {
        const diceSize = GameConfig.UI.DICE_SIZE || 100;
        super({
            x: x || 0,
            y: y || 0,
            width: width || diceSize,
            height: height || diceSize
        });

        /**
         * 骰子的点数（1-6）
         * @type {number}
         */
        this.value = value || 1;

        /**
         * 是否处于拖拽状态
         * @type {boolean}
         */
        this.isDragging = isDragging;

        /**
         * 是否已保存（显示金色边框）
         * @type {boolean}
         */
        this.isSaved = isSaved;
    }

    /**
     * 设置骰子的点数
     *
     * @param {number} value - 新的点数（1-6）
     */
    setValue(value) {
        this.value = value;
    }

    /**
     * 设置拖拽状态
     *
     * @param {boolean} isDragging - 是否拖拽
     */
    setDragging(isDragging) {
        this.isDragging = isDragging;
    }

    /**
     * 设置保存状态
     *
     * @param {boolean} isSaved - 是否已保存
     */
    setSaved(isSaved) {
        this.isSaved = isSaved;
    }

    /**
     * 绘制骰子组件
     *
     * 绘制顺序：
     * 1. 应用变换（拖拽时放大，滚动时抖动）
     * 2. 绘制骰子主体（圆角矩形、渐变背景、阴影）
     * 3. 绘制边框（保存时金色，否则灰色）
     * 4. 绘制点数（根据 value 和颜色规则）
     *
     * @param {CanvasRenderingContext2D} ctx - 2D 渲染上下文
     */
    draw(ctx) {
        ctx.save();

        const tx = Math.round(this.x + this.width / 2);
        const ty = Math.round(this.y + this.height / 2);

        if (this.isDragging) {
            ctx.translate(tx, ty);
            ctx.scale(1.2, 1.2);
            ctx.translate(-tx, -ty);
        }

        const grad = ctx.createLinearGradient(
            Math.round(this.x),
            Math.round(this.y),
            Math.round(this.x + this.width),
            Math.round(this.y + this.height)
        );
        grad.addColorStop(0, '#fdfbf7');
        grad.addColorStop(1, GameConfig.COLORS.UI_DICE_BG);

        ctx.fillStyle = grad;

        ctx.shadowColor = 'rgba(0,0,0,0.2)';
        ctx.shadowBlur = 5;
        ctx.shadowOffsetY = 2;

        drawRoundedRect(ctx, Math.round(this.x), Math.round(this.y), Math.round(this.width), Math.round(this.height), 12);
        ctx.fill();

        ctx.shadowColor = 'transparent';
        if (this.isSaved) {
            ctx.strokeStyle = GameConfig.COLORS.UI_DICE_SELECTED;
            ctx.lineWidth = 4;
        } else {
            ctx.strokeStyle = '#bdc3c7';
            ctx.lineWidth = 1;
        }
        ctx.stroke();

        this.drawPips(ctx);

        ctx.restore();
    }

    /**
     * 绘制骰子点数（私有方法）
     *
     * 点数颜色规则（中式骰子风格）：
     * - 1 和 4：红色（#c0392b）
     * - 其他：黑色（#2c3e50）
     *
     * 点数位置布局：
     * - 1：中心
     * - 2：上、下
     * - 3：左上、中心、右下
     * - 4：四个角
     * - 5：四个角 + 中心
     * - 6：两列各三个点
     *
     * @param {CanvasRenderingContext2D} ctx - 2D 渲染上下文
     * @private
     */
    drawPips(ctx) {
        const pipSize = 8;
        const cx = Math.round(this.x + this.width / 2);
        const cy = Math.round(this.y + this.height / 2);
        const gap = Math.round(this.width * 0.25);

        const isRed = (this.value === 1 || this.value === 4);
        ctx.fillStyle = isRed ? '#c0392b' : GameConfig.COLORS.UI_DICE_INK;

        const drawDot = (dx, dy, size = pipSize) => {
            ctx.beginPath();
            ctx.arc(Math.round(cx + dx), Math.round(cy + dy), size, 0, Math.PI * 2);
            ctx.fill();
        };

        if (this.value === 1) {
            ctx.fillStyle = '#c0392b';
            drawDot(0, 0, 16);
        } else if (this.value === 2) {
            drawDot(0, -gap);
            drawDot(0, gap);
        } else if (this.value === 3) {
            drawDot(-gap, -gap);
            drawDot(0, 0);
            drawDot(gap, gap);
        } else if (this.value === 4) {
            ctx.fillStyle = '#c0392b';
            drawDot(-gap, -gap);
            drawDot(gap, -gap);
            drawDot(-gap, gap);
            drawDot(gap, gap);
        } else if (this.value === 5) {
            drawDot(-gap, -gap);
            drawDot(gap, -gap);
            drawDot(0, 0);
            drawDot(-gap, gap);
            drawDot(gap, gap);
        } else if (this.value === 6) {
            drawDot(-gap, -gap);
            drawDot(gap, -gap);
            drawDot(-gap, 0);
            drawDot(gap, 0);
            drawDot(-gap, gap);
            drawDot(gap, gap);
        }
    }
}
