export class GameState {
    constructor() {
        this.levelIndex = 1;
        this.player = {
            hp: 6,
            maxHp: 6,
            x: 0,
            y: 0,
            // Fixed base stats
            baseSpeed: 0,
            baseAttack: 0,
            baseDefense: 0,
            baseRange: 1
        };

        // The 3 Fixed Dice Slots
        this.dice = {
            speed: 0,
            attack: 0,
            defense: 0
        };

        this.grid = {
            rows: 6,
            cols: 6
        };

        // Array of Monster Objects
        this.monsters = [];

        // Array of Wall Objects {x, y}
        this.walls = [];
        this.exit = { x: -1, y: -1 };

        // Interaction State
        this.selectedTile = null; // {x, y}
        this.isPlayerTurn = true;
    }
}
