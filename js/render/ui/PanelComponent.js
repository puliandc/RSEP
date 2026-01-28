/**
 * PanelComponent.js - UI 面板组件
 *
 * 提供一个带有双边框和可选标题的面板组件，用于显示游戏中的各种面板内容。
 * 继承自 Component 基类，使用 drawPanel 函数实现绘制逻辑。
 *
 * @class PanelComponent
 * @extends Component
 */

import Component from '../Component.js';
import { GameConfig } from '../../GameConfig.js';
import { drawPanel } from '../utils.js';

/**
 * 面板组件类
 *
 * 提供一个带有双边框和可选标题的面板容器。面板使用 GameConfig 中的颜色配置，
 * 外边框为金色，内边框为浅色，背景色为深蓝色。支持可选标题显示在面板顶部中央。
 *
 * 设计决策：
 * - 支持可选标题而不是硬编码内容，提供灵活性
 * - 仅负责绘制，不包含任何业务逻辑或内容管理
 * - 不处理事件交互，保持纯粹的面板容器功能
 *
 * @class PanelComponent
 * @extends Component
 */
class PanelComponent extends Component {
    /**
     * 创建一个新的 PanelComponent 实例
     *
     * @constructor
     * @param {number} x - 面板左上角的 X 坐标（虚拟坐标）
     * @param {number} y - 面板左上角的 Y 坐标（虚拟坐标）
     * @param {number} width - 面板的宽度
     * @param {number} height - 面板的高度
     * @param {string} [title] - 可选的标题文本，显示在面板顶部中央
     *
     * @example
     * // 创建一个基本面板
     * const panel = new PanelComponent(100, 100, 300, 200);
     *
     * // 创建一个带标题的面板
     * const panelWithTitle = new PanelComponent(100, 100, 300, 200, '属性');
     */
    constructor(x, y, width, height, title = null) {
        super({ x, y, width, height });
        /**
         * 面板的标题文本（可选）
         * @type {string|null}
         */
        this.title = title;
    }

    /**
     * 绘制面板组件
     *
     * 调用 utils.js 的 drawPanel 函数绘制带双边框的面板。
     * 如果提供了标题，标题会显示在面板顶部中央。
     * 所有坐标使用 Math.round() 取整，避免模糊。
     *
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D 渲染上下文
     *
     * @example
     * const ctx = canvas.getContext('2d');
     * const panel = new PanelComponent(100, 100, 300, 200, '属性');
     * panel.draw(ctx);
     */
    draw(ctx) {
        drawPanel(
            ctx,
            Math.round(this.x),
            Math.round(this.y),
            Math.round(this.width),
            Math.round(this.height),
            this.title
        );
    }
}

export default PanelComponent;
