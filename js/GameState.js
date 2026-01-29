export class GameState {
    constructor() {
        this.levelIndex = 1;

        this.player = {
            hp: 6,
            maxHp: 6,
            x: 0,
            y: 0,
            class: null,
            spriteId: null,
            baseSpeed: 0,
            baseAttack: 0,
            baseDefense: 0,
            baseRange: 1
        };

        this.grid = {
            rows: 6,
            cols: 6
        };

        this.monsters = [];

        this.walls = [];
        this.exit = { x: -1, y: -1 };

        this.phase = 'energy';
        this.energyDice = [];

        this.dice = {
            speed: 0,
            attack: 0,
            defense: 0
        };

        this.turn = {
            footworkTotal: 0,
            footworkRemaining: 0,
            subjugationTotal: 0,
            subjugationRemaining: 0,
            goldenBellTotal: 0,
            range: 1
        };

        this.ui = {
            layout: null,
            draggingDiceId: null,
            dragX: 0,
            dragY: 0,
            dragOffsetX: 0,
            dragOffsetY: 0,
            classSelectionIndex: 0,
            isSliding: false,
            slideStartX: 0
        };

        this.combatLog = [];

        this.selectedTile = null;

        this.tileImageMap = new Map();
        this.wallImageMap = new Map();
        this.tileSetSizes = {
            floor: 0,
            obstacle: 0
        };
    }

    setTileImage(gridX, gridY, tileIndex) {
        this.tileImageMap.set(`${gridX},${gridY}`, tileIndex);
    }

    getTileImage(gridX, gridY) {
        return this.tileImageMap.get(`${gridX},${gridY}`);
    }

    clearTileImageMap() {
        this.tileImageMap.clear();
    }

    setWallImage(gridX, gridY, tileIndex) {
        this.wallImageMap.set(`${gridX},${gridY}`, tileIndex);
    }

    getWallImage(gridX, gridY) {
        return this.wallImageMap.get(`${gridX},${gridY}`);
    }

    clearWallImageMap() {
        this.wallImageMap.clear();
    }
}
