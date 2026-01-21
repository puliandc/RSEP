export const GameConfig = {
    // Design Resolution
    DESIGN_WIDTH: 750,
    DESIGN_HEIGHT: 1334,

    // Canvas & Grid (Adapted for 750px width)
    TILE_SIZE: 100,
    GRID_OFFSET_X: 75, // (750 - 6 * 100) / 2
    GRID_OFFSET_Y: 200,

    // UI Layout Constants
    UI: {
        HEADER_HEIGHT: 140, // Increased for safe area
        BOTTOM_AREA_HEIGHT: 500, // Bottom area for controls
        MARGIN: 30,
        DICE_SIZE: 100,
        DICE_GAP: 24,
        SLOT_WIDTH: 160,
        SLOT_HEIGHT: 100,
        SLOT_GAP: 20,
        BUTTON_WIDTH: 260,
        BUTTON_HEIGHT: 80,

        // New Components
        SKILL_BUTTON_SIZE: 80,

        // Class Selection specific
        CLASS_CARD_WIDTH: 140,
        CLASS_CARD_HEIGHT: 200,
        CLASS_CARD_GAP: 10
    },

    // Colors (Wuxia / Ink Wash Style)
    COLORS: {
        BACKGROUND: '#f4f1ea', // Rice paper / Parchment

        // Grid
        GRID_LINE: 'rgba(60, 60, 60, 0.1)', // Faint ink
        GRID_BG: 'transparent',

        // Entities
        PLAYER: '#2c3e50', // Ink Black (representing the hero)
        PLAYER_TOKEN_BG: '#ffffff',
        PLAYER_HP: '#c0392b', // Blood/Seal Red

        MONSTER: '#8e44ad', // Purple/Dark styling for monsters, distinct from player
        MONSTER_TOKEN_BG: '#fdfefe',

        // Environment
        WALL: '#7f8c8d', // Ink wash gray stone
        EXIT: '#27ae60', // Bamboo Green

        // UI
        UI_PANEL: '#fdfbf7', // Light parchment
        UI_BORDER: '#5d4037', // Wood/Dark Brown
        UI_SLOT: 'rgba(93, 64, 55, 0.1)', // Faint wood tint

        UI_DICE_BG: '#ecf0f1', // Bone/Jade white
        UI_DICE_INK: '#2c3e50', // Ink text on dice
        UI_DICE_SELECTED: '#f1c40f', // Gold highlight

        // Interactables
        UI_BUTTON: '#34495e',
        UI_BUTTON_TEXT: '#f1c40f', // Gold text on dark button

        TEXT: '#2c3e50', // Ink
        TEXT_LIGHT: '#7f8c8d'
    },

    // Text Localization (CN)
    TEXT: {
        HP: 'HP',
        LEVEL: '层数',
        FOOTWORK: '移动',
        SUBJUGATION: '攻击',
        GOLDEN_BELL: '防御',
        RANGE: '射程',
        BEGIN: '回合开始',
        END_TURN: '结束回合',
        GAME_OVER: '游戏结束',
        VICTORY: '大捷！',
        PREDICT_DAMAGE: '预伤',
        // Modal Text
        BETWEEN_LEVEL_TITLE: '休整',
        HEAL: '回复(满血)',
        UPGRADE: '升级(+移动)',
        CHOOSE_CLASS: '请选择门派'
    }
};
