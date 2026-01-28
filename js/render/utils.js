/**
 * Canvas Rendering Utility Functions
 * Extracted from Renderer.js for reuse across components
 */

import { GameConfig } from '../GameConfig.js';

/**
 * Draw a rounded rectangle using quadratic curve
 * 
 * @param {CanvasRenderingContext2D} ctx - Canvas 2D rendering context
 * @param {number} x - Top-left x coordinate
 * @param {number} y - Top-left y coordinate
 * @param {number} w - Width of the rectangle
 * @param {number} h - Height of the rectangle
 * @param {number} r - Border radius (must be positive)
 * 
 * @example
 * // Draw a filled rounded rectangle
 * ctx.fillStyle = '#16213e';
 * drawRoundedRect(ctx, 10, 10, 100, 50, 12);
 * ctx.fill();
 * 
 * // Draw a stroked rounded rectangle
 * ctx.strokeStyle = '#d4af37';
 * ctx.lineWidth = 3;
 * drawRoundedRect(ctx, 10, 10, 100, 50, 12);
 * ctx.stroke();
 */
export function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
}

/**
 * Draw a panel with double border (scroll-style appearance)
 *
 * The panel consists of:
 * - A dark background fill
 * - A 4px gold outer border
 * - A 1px light inner border (5px inset from outer)
 * - Optional title text centered at the top
 *
 * @param {CanvasRenderingContext2D} ctx - Canvas 2D rendering context
 * @param {number} x - Top-left x coordinate
 * @param {number} y - Top-left y coordinate
 * @param {number} w - Width of the panel
 * @param {number} h - Height of the panel
 * @param {string} [title] - Optional title text to display
 * @param {string} [innerBorderColor='#d7ccc8'] - Inner border color (light brown/cream)
 *
 * @example
 * // Draw a basic panel
 * drawPanel(ctx, 10, 10, 200, 150);
 *
 * // Draw a panel with title
 * drawPanel(ctx, 10, 10, 200, 150, 'Attributes');
 *
 * // Draw a panel with custom inner border color
 * drawPanel(ctx, 10, 10, 200, 150, 'Stats', '#b0bec5');
 */
export function drawPanel(ctx, x, y, w, h, title, innerBorderColor = '#d7ccc8') {
    ctx.fillStyle = GameConfig.COLORS.UI_PANEL;
    ctx.fillRect(x, y, w, h);

    ctx.lineWidth = 4;
    ctx.strokeStyle = GameConfig.COLORS.UI_BORDER;
    ctx.strokeRect(x, y, w, h);

    ctx.lineWidth = 1;
    ctx.strokeStyle = innerBorderColor;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);

    if (title) {
        ctx.fillStyle = GameConfig.COLORS.TEXT;
        ctx.font = 'bold 16px "Songti SC"';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, x + w / 2, y + 20);
    }
}
