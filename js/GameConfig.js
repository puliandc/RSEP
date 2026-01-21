export const GameConfig = {
    // Canvas & Grid
    TILE_SIZE: 64,
    GRID_OFFSET_X: 20,
    GRID_OFFSET_Y: 130, // Header space

    // Colors (Geometric Minimalist)
    COLORS: {
        BACKGROUND: '#f0f0f0',
        GRID_LINE: '#cccccc',
        GRID_BG: '#ffffff',

        PLAYER: '#3498db',
        PLAYER_HP: '#2ecc71',

        MONSTER: '#e74c3c',
        MONSTER_RANGE: 'rgba(231, 76, 60, 0.2)',

        WALL: '#7f8c8d',
        EXIT: '#27ae60',

        HIGHLIGHT_MOVE: 'rgba(52, 152, 219, 0.3)',
        HIGHLIGHT_DANGER: 'rgba(231, 76, 60, 0.5)',

        UI_PANEL: '#ffffff',
        UI_BORDER: '#d0d0d0',
        UI_SLOT: '#f7f7f7',
        UI_DICE: '#2c3e50',
        UI_DICE_TEXT: '#ffffff',
        UI_BUTTON: '#95a5a6',
        UI_BUTTON_TEXT: '#ffffff',

        TEXT: '#2c3e50'
    },

    // Text Localization (CN)
    TEXT: {
        HP: '阳气',
        LEVEL: '画境',
        FOOTWORK: '身法',
        SUBJUGATION: '伏魔',
        GOLDEN_BELL: '金钟',
        RANGE: '飞符',
        BEGIN: '入画',
        END_TURN: '结束回合',
        GAME_OVER: '胜败乃兵家常事',
        VICTORY: '大捷！',
        PREDICT_DAMAGE: '预计伤害'
    }
};
