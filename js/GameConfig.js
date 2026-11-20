export const GameConfig = {
    // Design Resolution (9:16 Portrait)
    DESIGN_WIDTH: 750,
    DESIGN_HEIGHT: 1334,

    // Canvas & Grid (Must remain 100x100 per spec)
    TILE_SIZE: 100,
    GRID_OFFSET_X: 75, // (750 - 6 * 100) / 2
    GRID_OFFSET_Y: 180, // 留出顶部状态栏与敌袭推演条空间

    FONTS: {
        TITLE: '"STKaiti", "Kaiti SC", "KaiTi", "Songti SC", "Noto Serif SC", serif',
        SERIF: '"Songti SC", "STSong", "Noto Serif SC", Georgia, serif',
        UI: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
        NUM: '"Menlo", "Monaco", "Consolas", "Courier New", monospace'
    },

    // UI Layout Constants (Zero-overlap vertical bands for 750x1334)
    UI: {
        MARGIN: 24,
        HEADER_Y: 18,
        HEADER_HEIGHT: 98,

        THREAT_BAR_Y: 124,
        THREAT_BAR_HEIGHT: 44,

        // Band below 6x6 board (board ends at 180 + 600 = 780)
        SKILL_BUTTON_X: 40,
        SKILL_BUTTON_Y: 796,
        SKILL_BUTTON_WIDTH: 196,
        SKILL_BUTTON_HEIGHT: 66,

        BOTTOM_UI_START: 876,
        DICE_ROW_Y: 884,
        SLOT_ROW_Y: 1012,
        BUTTON_Y: 1154,
        FLOOR_BAR_Y: 1264,

        DICE_SIZE: 92,
        DICE_GAP: 28,
        SLOT_WIDTH: 158,
        SLOT_HEIGHT: 116,
        SLOT_GAP: 14,
        BUTTON_WIDTH: 340,
        BUTTON_HEIGHT: 82,

        // Class Selection specific
        CLASS_TITLE_Y: 36,
        CLASS_SHOWCASE_Y: 112,
        CLASS_SHOWCASE_HEIGHT: 742,
        CLASS_SHOWCASE_WIDTH: 662,

        CLASS_SELECTION_Y: 876,
        CLASS_BTN_WIDTH: 154,
        CLASS_BTN_HEIGHT: 98,
        CLASS_BTN_GAP: 15,

        CLASS_ANIM_BTN_Y: 740,
        CLASS_ANIM_BTN_WIDTH: 100,
        CLASS_ANIM_BTN_HEIGHT: 50,
        CLASS_ANIM_BTN_GAP: 20,

        CLASS_CONFIRM_Y: 1000
    },

    // Four Acts Visual Themes across the 12 Chapters
    ACTS: [
        {
            id: 1,
            name: '卷壹 · 荒村古卷',
            tint: 'rgba(212, 165, 89, 0.06)',
            borderAccent: '#d8a94f',
            particleColor: '#f3d285',
            particleType: 'dust'
        },
        {
            id: 2,
            name: '卷贰 · 幽冥鬼卷',
            tint: 'rgba(46, 204, 170, 0.08)',
            borderAccent: '#48c9b0',
            particleColor: '#58f5c8',
            particleType: 'wisp'
        },
        {
            id: 3,
            name: '卷叁 · 修罗血卷',
            tint: 'rgba(217, 72, 59, 0.09)',
            borderAccent: '#e05a47',
            particleColor: '#ff785a',
            particleType: 'ember'
        },
        {
            id: 4,
            name: '卷肆 · 天机仙卷',
            tint: 'rgba(155, 110, 230, 0.09)',
            borderAccent: '#e6c15c',
            particleColor: '#ffe484',
            particleType: 'star'
        }
    ],

    // Colors (Ancient Haunted Scroll · Cinnabar & Antique Gold)
    COLORS: {
        // === Base Colors ===
        BACKGROUND: '#121017',         // 玄墨漆底
        BACKGROUND_OVERLAY: '#1d1826', // 卷匣深紫墨
        PARCHMENT: '#efe3c8',          // 古宣纸色
        PARCHMENT_DARK: '#cdb892',     // 陈旧绫边
        CINNABAR: '#c93b2b',           // 朱砂印红
        CINNABAR_LIGHT: '#e85a47',
        TEXT: '#f4ecd8',               // 宣白亮字
        TEXT_DIM: '#a89f91',           // 浅墨灰字

        // === Function Colors ===
        PRIMARY: '#dfb15b',            // 泥金主色
        PRIMARY_DARK: '#9d742a',
        SUCCESS: '#38c97a',            // 翠玉绿
        WARNING: '#e89b32',            // 藤黄警色
        DANGER: '#df493a',             // 朱红危色
        INFO: '#4da3e8',               // 石青蓝

        // === State Colors ===
        ACTIVE: '#f7ca59',             // 亮金激活
        DISABLED: '#514b5c',           // 灰墨禁用
        SELECTED: '#b06be3',           // 紫气选中
        HOVER: 'rgba(223,177,91,0.28)',

        // === Attribute Colors (High Clarity) ===
        FOOTWORK: '#29c7b8',           // 轻功 · 碧青
        ATTACK: '#e55344',             // 降伏 · 朱红
        DEFENSE: '#4a9ee8',            // 护体 · 石青
        RANGE: '#b06be3',              // 神识 · 紫电

        // === Entity Colors ===
        PLAYER: '#dfb15b',
        PLAYER_TOKEN_BG: '#1c1826',
        PLAYER_HP: '#e55344',

        MONSTER: '#9b59b6',
        MONSTER_TOKEN_BG: '#f4ecd8',

        MONSTER_FAST: '#e67e22',
        MONSTER_RANGED: '#9b59b6',
        MONSTER_TANK: '#5d6d7e',
        MONSTER_BOSS: '#c93b2b',

        // === Environment ===
        WALL: '#7f7568',
        GRID_LINE: 'rgba(58, 38, 18, 0.34)',
        GRID_BG: 'transparent',
        EXIT: '#f5c542',

        // === UI Specific ===
        UI_PANEL: '#1b1724',           // 玄紫墨面板
        UI_PANEL_INNER: '#251f30',
        UI_BORDER: '#dfb15b',          // 泥金外框
        UI_BORDER_SUB: '#6e5835',      // 暗铜内框
        UI_SLOT_BG: 'rgba(255,248,230,0.05)',

        UI_DICE_BG: '#f5ebd6',         // 象牙骨骰底色
        UI_DICE_SHADOW: '#cbb793',     // 骨骰阶梯暗面
        UI_DICE_INK: '#241c18',        // 浓墨骰点
        UI_DICE_SELECTED: '#f7ca59',

        UI_BUTTON: '#241e30',
        UI_BUTTON_TEXT: '#f4ecd8',

        // === Toast Colors ===
        TOAST_INFO: '#4da3e8',
        TOAST_SUCCESS: '#38c97a',
        TOAST_WARNING: '#e89b32',
        TOAST_ERROR: '#df493a',
        TOAST_SPECIAL: '#dfb15b'
    },

    // Text Localization (CN)
    TEXT: {
        HP: '道行',
        LEVEL: '画卷',
        FOOTWORK: '轻功',
        SUBJUGATION: '降伏',
        GOLDEN_BELL: '护体',
        RANGE: '射程',
        BEGIN: '拔剑破阵',
        END_TURN: '收剑结束',
        GAME_OVER: '魂困画中',
        VICTORY: '破画而出',
        PREDICT_DAMAGE: '预伤',
        // Modal Text
        BETWEEN_LEVEL_TITLE: '画境古祠 · 休整',
        HEAL: '灵葫回春 (满血)',
        UPGRADE: '参悟古碑 (+属性)',
        CHOOSE_CLASS: '择派入画',
        // Upgrade Options
        UPGRADE_TITLE: '参悟古碑 · 择一永久精进',
        UPG_SPEED: '轻功 +1',
        UPG_ATK: '降伏 +1',
        UPG_DEF: '护体 +1',
        UPG_RNG: '射程 +1'
    }
};
