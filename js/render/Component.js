/**
 * Component.js - UI 组件基类
 * 
 * 提供所有 UI 组件的通用功能，包括位置管理、边界检测和事件处理。
 * 子类必须实现 draw() 方法来提供具体的绘制逻辑。
 * 
 * @class Component
 */
class Component {
    /**
     * 创建一个新的 Component 实例
     * 
     * @constructor
     * @param {Object} bounds - 组件的边界信息
     * @param {number} bounds.x - 组件左上角的 X 坐标（虚拟坐标）
     * @param {number} bounds.y - 组件左上角的 Y 坐标（虚拟坐标）
     * @param {number} bounds.width - 组件的宽度
     * @param {number} bounds.height - 组件的高度
     */
    constructor({ x, y, width, height }) {
        /**
         * 组件左上角的 X 坐标
         * @type {number}
         */
        this.x = x || 0;

        /**
         * 组件左上角的 Y 坐标
         * @type {number}
         */
        this.y = y || 0;

        /**
         * 组件的宽度
         * @type {number}
         */
        this.width = width || 0;

        /**
         * 组件的高度
         * @type {number}
         */
        this.height = height || 0;

        /**
         * 宽度的别名，与 width 等价
         * @type {number}
         */
        this.w = this.width;

        /**
         * 高度的别名，与 height 等价
         * @type {number}
         */
        this.h = this.height;

        /**
         * 组件是否可见
         * @type {boolean}
         */
        this.visible = true;

        /**
         * 组件是否可交互
         * @type {boolean}
         */
        this.enabled = true;
    }

    /**
     * 设置组件的边界
     * 
     * @param {Object} bounds - 新的边界信息
     * @param {number} bounds.x - 新的 X 坐标（可选）
     * @param {number} bounds.y - 新的 Y 坐标（可选）
     * @param {number} bounds.width - 新的宽度（可选）
     * @param {number} bounds.height - 新的高度（可选）
     */
    setBounds({ x, y, width, height }) {
        if (x !== undefined) {
            this.x = x;
        }
        if (y !== undefined) {
            this.y = y;
        }
        if (width !== undefined) {
            this.width = width;
            this.w = width;
        }
        if (height !== undefined) {
            this.height = height;
            this.h = height;
        }
    }

    /**
     * 获取组件的边界对象
     * 
     * 返回的格式与 hitTestRect 函数兼容，可直接用于命中测试。
     * 
     * @returns {Object} 边界对象，包含 {x, y, w, h}
     */
    getBounds() {
        return {
            x: this.x,
            y: this.y,
            w: this.w,
            h: this.h
        };
    }

    /**
     * 检测指定点是否在组件的矩形范围内
     * 
     * 使用与 main.hitTestRect 相同的逻辑进行边界检测。
     * 
     * @param {number} x - 待检测点的 X 坐标（虚拟坐标）
     * @param {number} y - 待检测点的 Y 坐标（虚拟坐标）
     * @returns {boolean} 如果点在矩形内返回 true，否则返回 false
     * 
     * @example
     * const component = new Component({ x: 100, y: 100, width: 50, height: 50 });
     * component.contains(125, 125); // true
     * component.contains(50, 50);  // false
     */
    contains(x, y) {
        return x >= this.x && x <= this.x + this.w && y >= this.y && y <= this.y + this.h;
    }

    /**
     * 绘制组件
     * 
     * 抽象方法，子类必须实现此方法来提供具体的绘制逻辑。
     * 
     * @abstract
     * @param {CanvasRenderingContext2D} ctx - 2D 渲染上下文
     * @throws {Error} 如果子类未实现此方法
     * 
     * @example
     * class Button extends Component {
     *     draw(ctx) {
     *         ctx.fillStyle = 'blue';
     *         ctx.fillRect(this.x, this.y, this.width, this.height);
     *     }
     * }
     */
    draw(ctx) {
        throw new Error('Component.draw() must be implemented by subclass');
    }

    /**
     * 处理指针按下事件（可选方法）
     * 
     * 子类可以重写此方法来实现自定义的点击处理逻辑。
     * 默认实现不做任何操作。
     * 
     * @param {number} x - 点击位置的 X 坐标（虚拟坐标）
     * @param {number} y - 点击位置的 Y 坐标（虚拟坐标）
     * @returns {boolean} 如果事件被处理返回 true，否则返回 false
     */
    handlePointerDown(x, y) {
        return false;
    }

    /**
     * 处理指针移动事件（可选方法）
     * 
     * 子类可以重写此方法来实现自定义的移动处理逻辑。
     * 默认实现不做任何操作。
     * 
     * @param {number} x - 移动位置的 X 坐标（虚拟坐标）
     * @param {number} y - 移动位置的 Y 坐标（虚拟坐标）
     * @returns {boolean} 如果事件被处理返回 true，否则返回 false
     */
    handlePointerMove(x, y) {
        return false;
    }

    /**
     * 处理指针释放事件（可选方法）
     * 
     * 子类可以重写此方法来实现自定义的释放处理逻辑。
     * 默认实现不做任何操作。
     * 
     * @param {number} x - 释放位置的 X 坐标（虚拟坐标）
     * @param {number} y - 释放位置的 Y 坐标（虚拟坐标）
     * @returns {boolean} 如果事件被处理返回 true，否则返回 false
     */
    handlePointerUp(x, y) {
        return false;
    }
}

export default Component;
