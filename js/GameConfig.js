export const GameConfig = {
    // Design Resolution
    DESIGN_WIDTH: 750,
    DESIGN_HEIGHT: 1334,

    // Canvas & Grid (Adapted for 750px width)
    TILE_SIZE: 100,
    GRID_OFFSET_X: 75, // (750 - 6 * 100) / 2
    GRID_OFFSET_Y: 155, // 战场区域往下移60px，避免被顶部信息栏遮挡

    // UI Layout Constants
    UI: {
        MARGIN: 20,
        HEADER_Y: 30, // 顶部状态栏往上 30px
        HEADER_HEIGHT: 100,

        // Bottom Area Constants (Fixed positions for 750x1334)
        // Grid shifted UP by 85px, UI shifted DOWN by 100px
        BOTTOM_UI_START: 905, // 底部元素整体往下 80px
        DICE_ROW_Y: 925, // 骰子行往下 80px
        SLOT_ROW_Y: 1075, // 属性栏往下 80px
        BUTTON_Y: 1225, // 回合开始按钮往下 80px

        DICE_SIZE: 100,
        DICE_GAP: 24,
        SLOT_WIDTH: 160,
        SLOT_HEIGHT: 100,
        SLOT_GAP: 20,
        BUTTON_WIDTH: 260,
        BUTTON_HEIGHT: 80,

        // New Components
        SKILL_BUTTON_WIDTH: 160,
        SKILL_BUTTON_HEIGHT: 60,
        SKILL_BUTTON_X: 75, // 和棋盘格边框对齐 (从20调整到75)
        SKILL_BUTTON_Y: 775, // 下移20px (从755调整到775)

        // Class Selection specific
        CLASS_TITLE_Y: 80,
        CLASS_SHOWCASE_Y: 200,
        CLASS_SHOWCASE_HEIGHT: 600,
        CLASS_SHOWCASE_WIDTH: 500, // Central display width

        CLASS_SELECTION_Y: 920,
        CLASS_BTN_WIDTH: 150,
        CLASS_BTN_HEIGHT: 60,
        CLASS_BTN_GAP: 15,

        // Animation Toggle Buttons
        CLASS_ANIM_BTN_Y: 740,
        CLASS_ANIM_BTN_WIDTH: 100,
        CLASS_ANIM_BTN_HEIGHT: 50,
        CLASS_ANIM_BTN_GAP: 20,

        CLASS_CONFIRM_Y: 1110
    },

    // Colors (Bold Wuxia / High Contrast)
    COLORS: {
        // === Base Colors ===
        BACKGROUND: '#1a1a2e',      // Deep Blue/Black (High Contrast)
        BACKGROUND_OVERLAY: '#0f3460', // Panel Deep Blue
        TEXT: '#eaeaea',            // Bright White/Grey
        TEXT_DIM: '#aaa',           // Dim Grey

        // === Function Colors ===
        PRIMARY: '#d4af37',         // Gold - Primary Action/Confirm
        SUCCESS: '#2ecc71',         // Green - Success/Heal
        WARNING: '#f39c12',         // Orange - Warning
        DANGER: '#e74c3c',          // Red - Danger/Low HP
        INFO: '#3498db',            // Blue - Info

        // === State Colors ===
        ACTIVE: '#f1c40f',          // Bright Yellow - Active/Highlight
        DISABLED: '#7f8c8d',        // Grey - Disabled
        SELECTED: '#9b59b6',        // Purple - Selected
        HOVER: 'rgba(212,175,55,0.3)', // Gold Tint

        // === Attribute Colors (High Saturation) ===
        FOOTWORK: '#1abc9c',        // Cyan - Movement
        ATTACK: '#e74c3c',          // Vermilion - Attack
        DEFENSE: '#3498db',         // Blue - Defense
        RANGE: '#9b59b6',           // Purple - Range

        // === Entity Colors ===
        PLAYER: '#d4af37',          // Gold (Hero)
        PLAYER_TOKEN_BG: '#16213e',
        PLAYER_HP: '#e74c3c',

        MONSTER: '#8e44ad',
        MONSTER_TOKEN_BG: '#ecf0f1',

        MONSTER_FAST: '#e67e22',    // Orange
        MONSTER_RANGED: '#8e44ad',  // Purple
        MONSTER_TANK: '#34495e',    // Dark Grey
        MONSTER_BOSS: '#c0392b',    // Deep Red

        // === Environment ===
        WALL: '#95a5a6',            // Stone Grey
        GRID_LINE: 'rgba(212, 175, 55, 0.25)', // Weiqi Style Line
        GRID_BG: 'transparent',
        EXIT: '#f1c40f',            // Gold Light

        // === UI Specific ===
        UI_PANEL: '#16213e',        // Dark Panel
        UI_BORDER: '#d4af37',       // Gold Border
        UI_SLOT_BG: 'rgba(255,255,255,0.05)',

        UI_DICE_BG: '#ecf0f1',      // Bone White
        UI_DICE_INK: '#2c3e50',     // Ink Black
        UI_DICE_SELECTED: '#f1c40f',// Gold Glow

        UI_BUTTON: '#0f3460',       // Deep Blue Button
        UI_BUTTON_TEXT: '#f1c40f',  // Gold Text

        // === Toast Colors ===
        TOAST_INFO: '#3498db',
        TOAST_SUCCESS: '#2ecc71',
        TOAST_WARNING: '#f39c12',
        TOAST_ERROR: '#e74c3c',
        TOAST_SPECIAL: '#d4af37'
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
        UPGRADE: '升级(+属性)',
        CHOOSE_CLASS: '请选择门派',
        // Upgrade Options
        UPGRADE_TITLE: '选择提升一项属性',
        UPG_SPEED: '移动 +1',
        UPG_ATK: '攻击 +1',
        UPG_DEF: '防御 +1',
        UPG_RNG: '射程 +1'
    }
};
