/**
 * ButtonComponent.js - UI Button Component
 * 
 * Provides a reusable button component with support for:
 * - Primary/secondary button styles (gold vs deep blue)
 * - Enabled/disabled states
 * - Click callback handling
 * - Rounded corners and customizable labels
 * 
 * @class ButtonComponent
 * @extends Component
 */

import Component from '../Component.js';
import { GameConfig } from '../../GameConfig.js';
import { drawRoundedRect } from '../utils.js';

/**
 * ButtonComponent class represents a clickable UI button.
 * 
 * The button supports two styles:
 * - Primary: Gold background (#d4af37) with dark text, used for main actions
 * - Secondary: Deep blue background (#0f3460) with light text, used for secondary actions
 * 
 * @extends Component
 * 
 * @example
 * // Create a primary button
 * const startButton = new ButtonComponent({
 *     x: 100,
 *     y: 100,
 *     width: 200,
 *     height: 60,
 *     label: GameConfig.TEXT.BEGIN,
 *     primary: true,
 *     enabled: true,
 *     onClick: () => game.start()
 * });
 */
class ButtonComponent extends Component {
    /**
     * Create a new ButtonComponent instance
     * 
     * @constructor
     * @param {Object} options - Button configuration options
     * @param {number} options.x - Button left X coordinate (virtual coordinate)
     * @param {number} options.y - Button top Y coordinate (virtual coordinate)
     * @param {number} options.width - Button width
     * @param {number} options.height - Button height
     * @param {string} options.label - Button label text
     * @param {boolean} [options.enabled=true] - Whether button is enabled (clickable)
     * @param {boolean} [options.primary=true] - Whether this is a primary button (gold) or secondary (blue)
     * @param {Function} [options.onClick] - Click callback function
     */
    constructor({ x, y, width, height, label, enabled = true, primary = true, onClick }) {
        super({ x, y, width, height });

        /**
         * Button label text
         * @type {string}
         */
        this.label = label;

        /**
         * Whether button is enabled and clickable
         * @type {boolean}
         */
        this.enabled = enabled;

        /**
         * Whether button is primary (gold) or secondary (blue)
         * @type {boolean}
         */
        this.primary = primary;

        /**
         * Click callback function
         * @type {Function|null}
         */
        this.onClick = onClick || null;

        /**
         * Button border radius in pixels
         * @type {number}
         */
        this.borderRadius = 10;

        /**
         * Border width in pixels
         * @type {number}
         */
        this.borderWidth = 3;

        /**
         * Font size for button text
         * @type {number}
         */
        this.fontSize = 32;
    }

    /**
     * Draw the button component
     * 
     * Renders the button with appropriate colors based on its state:
     * - Enabled primary: Gold background with dark text
     * - Enabled secondary: Deep blue background with light text
     * - Disabled: Grey background with light text
     * 
     * @param {CanvasRenderingContext2D} ctx - 2D rendering context
     * 
     * @example
     * const ctx = canvas.getContext('2d');
     * button.draw(ctx);
     */
    draw(ctx) {
        // Calculate coordinates (rounded for crisp rendering)
        const x = Math.round(this.x);
        const y = Math.round(this.y);
        const w = Math.round(this.width);
        const h = Math.round(this.height);
        const r = this.borderRadius;

        // Determine colors based on button state
        let bgColor, borderColor, textColor;

        if (this.enabled) {
            if (this.primary) {
                // Primary button: Gold background
                bgColor = GameConfig.COLORS.PRIMARY;
                borderColor = GameConfig.COLORS.UI_BORDER;
                textColor = '#1a1a2e'; // Dark text on gold
            } else {
                // Secondary button: Deep blue background
                bgColor = GameConfig.COLORS.UI_BUTTON;
                borderColor = GameConfig.COLORS.TEXT_DIM;
                textColor = GameConfig.COLORS.TEXT;
            }
        } else {
            // Disabled button: Grey background
            bgColor = GameConfig.COLORS.DISABLED;
            borderColor = GameConfig.COLORS.TEXT_DIM;
            textColor = GameConfig.COLORS.TEXT;
        }

        // Draw button background (rounded rectangle)
        ctx.fillStyle = bgColor;
        drawRoundedRect(ctx, x, y, w, h, r);
        ctx.fill();

        // Draw border
        ctx.lineWidth = this.borderWidth;
        ctx.strokeStyle = borderColor;
        drawRoundedRect(ctx, x, y, w, h, r);
        ctx.stroke();

        // Draw button label (centered)
        ctx.fillStyle = textColor;
        ctx.font = `bold ${this.fontSize}px "Songti SC"`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.label, x + w / 2, y + h / 2);
    }

    /**
     * Handle pointer down event (button click)
     * 
     * Invokes the onClick callback if the button is enabled.
     * This method is called by the event system when the user taps/clicks on the button.
     * 
     * @param {number} x - Click X coordinate (virtual coordinate)
     * @param {number} y - Click Y coordinate (virtual coordinate)
     * @returns {boolean} true if event was handled (button enabled), false otherwise
     * 
     * @example
     * button.handlePointerDown(150, 130); // Returns true if button was clicked
     */
    handlePointerDown(x, y) {
        if (!this.enabled || !this.onClick) {
            return false;
        }

        if (this.contains(x, y)) {
            this.onClick();
            return true;
        }

        return false;
    }

    /**
     * Set the button label text
     * 
     * @param {string} label - New label text
     * 
     * @example
     * button.setLabel('Start Game');
     */
    setLabel(label) {
        this.label = label;
    }

    /**
     * Set the button enabled state
     * 
     * @param {boolean} enabled - Whether button should be enabled
     * 
     * @example
     * button.setEnabled(false); // Disable button visually and functionally
     */
    setEnabled(enabled) {
        this.enabled = enabled;
    }

    /**
     * Set the button style (primary or secondary)
     * 
     * @param {boolean} primary - true for primary (gold), false for secondary (blue)
     * 
     * @example
     * button.setPrimary(false); // Change to secondary button style
     */
    setPrimary(primary) {
        this.primary = primary;
    }

    /**
     * Set the click callback function
     * 
     * @param {Function} onClick - Callback function to invoke on click
     * 
     * @example
     * button.onClick(() => console.log('Button clicked!'));
     */
    setOnClick(onClick) {
        this.onClick = onClick;
    }
}

export default ButtonComponent;
