export const GameConfig = {
    // Canvas & Grid
    TILE_SIZE: 64,
    GRID_OFFSET_X: 20,
    GRID_OFFSET_Y: 100, // Header space

    // Colors (Geometric Minimalist)
    COLORS: {
        BACKGROUND: '#f0f0f0',
        GRID_LINE: '#cccccc',
        GRID_BG: '#ffffff',

        PLAYER: '#3498db',     // Blue Square
        PLAYER_HP: '#2ecc71',

        MONSTER: '#e74c3c',    // Red Circle
        MONSTER_RANGE: 'rgba(231, 76, 60, 0.2)',

        WALL: '#7f8c8d',       // Grey Block
        EXIT: '#27ae60',       // Green Block

        HIGHLIGHT_MOVE: 'rgba(52, 152, 219, 0.3)',
        HIGHLIGHT_DANGER: 'rgba(231, 76, 60, 0.5)',

        TEXT: '#2c3e50'
    },

    // Text Localization (CN)
    TEXT: {
        HP: '生命值',
        LEVEL: '关卡',
        SPEED: '速度',
        ATTACK: '攻击',
        DEFENSE: '防御',
        RANGE: '射程',
        END_TURN: '结束回合',
        GAME_OVER: '胜败乃兵家常事',
        VICTORY: '大捷！',
        PREDICT_DAMAGE: '预计伤害'
    }
};
