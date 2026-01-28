/**
 * SlotComponent.js - Slot UI Component
 *
 * Provides a reusable slot component for displaying player attributes.
 * Supports three slot types with distinct colors and displays:
 * - footwork (movement): Cyan color
 * - subjugation (attack): Red color
 * - goldenBell (defense): Blue color
 *
 * Features:
 * - Color-coded slot background and border
 * - Label text above the slot
 * - Value display (current/max) in the center
 * - Dice icons showing assigned dice count (max 4)
 * - Dynamic border thickness based on assigned dice count
 *
 * @class SlotComponent
 * @extends Component
 */

import Component from '../Component.js';
import { GameConfig } from '../../GameConfig.js';
import { drawRoundedRect } from '../utils.js';

/**
 * SlotComponent class represents an attribute slot in the UI.
 *
 * The slot supports three types:
 * - footwork: Cyan (#1abc9c) for movement points
 * - subjugation: Red (#e74c3c) for attack points
 * - goldenBell: Blue (#3498db) for defense points
 *
 * @extends Component
 *
 * @example
 * // Create a footwork slot
 * const footworkSlot = new SlotComponent({
 *     x: 100,
 *     y: 100,
 *     width: 160,
 *     height: 100,
 *     type: 'footwork',
 *     current: 3,
 *     max: 5,
 *     assignedCount: 2
 * });
 *
 * // Draw the slot
 * footworkSlot.draw(ctx);
 *
 * // Update values
 * footworkSlot.updateValues(4, 5, 3);
 */
class SlotComponent extends Component {
    /**
     * Create a new SlotComponent instance
     *
     * @constructor
     * @param {Object} options - Slot configuration options
     * @param {number} options.x - Slot left X coordinate (virtual coordinate)
     * @param {number} options.y - Slot top Y coordinate (virtual coordinate)
     * @param {number} options.width - Slot width
     * @param {number} options.height - Slot height
     * @param {string} options.type - Slot type: 'footwork', 'subjugation', or 'goldenBell'
     * @param {number} options.current - Current value of attribute
     * @param {number} options.max - Maximum value of attribute
     * @param {number} options.assignedCount - Number of dice assigned to this slot (0-4)
     * @param {string} options.phase - Current game phase
     */
    constructor({ x, y, width, height, type, current, max, assignedCount, phase }) {
        super({ x, y, width, height });

        /**
         * Slot type: 'footwork', 'subjugation', or 'goldenBell'
         * @type {string}
         */
        this.type = type;

        /**
         * Current value of attribute
         * @type {number}
         */
        this.current = current;

        /**
         * Maximum value of attribute
         * @type {number}
         */
        this.max = max;

        /**
         * Number of dice assigned to this slot (0-4)
         * @type {number}
         */
        this.assignedCount = assignedCount;

        /**
         * Current game phase
         * @type {string}
         */
        this.phase = phase || 'rolling';

        /**
         * Remaining value (for footwork/subjugation in adventurer phase)
         * @type {number}
         */
        this.remaining = 0;

        /**
         * Border radius for the slot (in pixels)
         * @type {number}
         */
        this.borderRadius = 8;

        /**
         * Dice icon gap from slot edge (in pixels)
         * @type {number}
         */
        this.diceGap = 5;

        /**
         * Dice scale factor relative to base dice size
         * @type {number}
         */
        this.diceScale = 0.4;
    }

    /**
     * Get the color for the slot type
     *
     * @private
     * @returns {string} Color hex code based on slot type
     */
    _getSlotColor() {
        switch (this.type) {
            case 'footwork':
                return GameConfig.COLORS.FOOTWORK;
            case 'subjugation':
                return GameConfig.COLORS.ATTACK;
            case 'goldenBell':
                return GameConfig.COLORS.DEFENSE;
            default:
                return GameConfig.COLORS.TEXT_DIM;
        }
    }

    /**
     * Get the label text for the slot type
     *
     * @private
     * @returns {string} Label text based on slot type
     */
    _getSlotLabel() {
        switch (this.type) {
            case 'footwork':
                return GameConfig.TEXT.FOOTWORK;
            case 'subjugation':
                return GameConfig.TEXT.SUBJUGATION;
            case 'goldenBell':
                return GameConfig.TEXT.GOLDEN_BELL;
            default:
                return '';
        }
    }

    /**
     * Draw a small dice icon at the specified position
     *
     * @private
     * @param {CanvasRenderingContext2D} ctx - 2D rendering context
     * @param {number} x - Dice X coordinate
     * @param {number} y - Dice Y coordinate
     * @param {number} size - Dice size (width and height)
     * @param {boolean} isSaved - Whether the die is saved
     */
    _drawDieIcon(ctx, x, y, size, isSaved) {
        // Dice background (bone white)
        ctx.fillStyle = GameConfig.COLORS.UI_DICE_BG;
        ctx.fillRect(x, y, size, size);

        // Dice border
        ctx.strokeStyle = GameConfig.COLORS.UI_DICE_INK;
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, size, size);

        // Dice center dot (simplified representation)
        ctx.fillStyle = GameConfig.COLORS.UI_DICE_INK;
        const dotSize = size * 0.15;
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, dotSize, 0, Math.PI * 2);
        ctx.fill();

        // If saved, add gold glow
        if (isSaved) {
            ctx.strokeStyle = GameConfig.COLORS.UI_DICE_SELECTED;
            ctx.lineWidth = 2;
            ctx.strokeRect(x - 1, y - 1, size + 2, size + 2);
        }
    }

    /**
     * Draw the slot component
     *
     * Renders the slot with:
     * - Semi-transparent background tint
     * - Color-coded border (thicker if dice assigned)
     * - Label text above the slot
     * - Current/max value in the center
     * - Dice icons in corners (up to 4 dice)
     *
     * @param {CanvasRenderingContext2D} ctx - 2D rendering context
     *
     * @example
     * const ctx = canvas.getContext('2d');
     * slot.draw(ctx);
     */
    draw(ctx) {
        // Calculate coordinates (rounded for crisp rendering)
        const x = Math.round(this.x);
        const y = Math.round(this.y);
        const w = Math.round(this.width);
        const h = Math.round(this.height);
        const r = this.borderRadius;

        // Get slot-specific color
        const slotColor = this._getSlotColor();
        const labelText = this._getSlotLabel();

        // === 1. Draw Slot Background (Tinted) ===
        ctx.fillStyle = slotColor;
        ctx.globalAlpha = 0.2; // Semi-transparent tint
        drawRoundedRect(ctx, x, y, w, h, r);
        ctx.fill();
        ctx.globalAlpha = 1.0;

        // === 2. Draw Slot Border ===
        ctx.strokeStyle = slotColor;
        // Thicker border if dice assigned
        ctx.lineWidth = this.assignedCount > 0 ? 4 : 3;
        drawRoundedRect(ctx, x, y, w, h, r);
        ctx.stroke();

        // === 3. Draw Label (Above slot) ===
        ctx.fillStyle = slotColor;
        ctx.font = 'bold 24px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const labelY = Math.round(y - 25);
        ctx.fillText(labelText, x + w / 2, labelY);

        // === 4. Draw Value (Current/Max) ===
        let valueText;

        if (this.type === 'goldenBell') {
            valueText = `${this.current}`;
        } else if (this.phase === 'energy' || this.phase === 'rolling') {
            valueText = `${this.current}`;
        } else if (this.phase === 'adventurer') {
            if (this.type === 'footwork') {
                valueText = `${this.current}/${this.max}`;
            } else if (this.type === 'subjugation') {
                valueText = `${this.current}/${this.max}`;
            } else {
                valueText = `${this.current}`;
            }
        } else {
            if (this.max === undefined) {
                valueText = `${this.current}`;
            } else {
                valueText = `${this.current}/${this.max}`;
            }
        }

        ctx.fillStyle = GameConfig.COLORS.TEXT;
        ctx.font = 'bold 36px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(valueText, x + w / 2, y + h / 2);
    }

    /**
     * Update slot values
     *
     * @param {number} current - New current value
     * @param {number} max - New maximum value
     * @param {number} [assignedCount] - New assigned dice count (optional)
     * @param {string} [phase] - New game phase (optional)
     * @param {number} [remaining] - Remaining value (optional)
     *
     * @example
     * slot.updateValues(4, 5, 3); // Update all values
     * slot.updateValues(4, 5);    // Update only current/max
     */
    updateValues(current, max, assignedCount, phase, remaining) {
        this.current = current;
        this.max = max;
        if (assignedCount !== undefined) {
            this.assignedCount = assignedCount;
        }
        if (phase !== undefined) {
            this.phase = phase;
        }
        if (remaining !== undefined) {
            this.remaining = remaining;
        }
    }

    /**
     * Set the assigned dice count
     *
     * @param {number} count - Number of dice assigned (0-4)
     *
     * @example
     * slot.setAssignedCount(2); // Set 2 dice assigned
     */
    setAssignedCount(count) {
        this.assignedCount = count;
    }
}

export default SlotComponent;
