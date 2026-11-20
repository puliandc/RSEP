export class GameState {
    constructor() {
        this.levelIndex = 1;
        this.levelName = '初入江湖';
        this.levelSubtitle = '墨迹未干，荒村邪祟初现';

        this.player = {
            hp: 6,
            maxHp: 6,
            x: 0,
            y: 0,
            visualX: 0,
            visualY: 0,
            isMoving: false,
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
        this.savedDie = null;
        this.levelSkillUsed = false;
        this.swordMasterArmed = false;

        this.dice = {
            speed: 0,
            attack: 0,
            defense: 0,
            range: 0
        };

        this.turn = {
            footworkTotal: 0,
            footworkRemaining: 0,
            subjugationTotal: 0,
            subjugationRemaining: 0,
            goldenBellTotal: 0,
            range: 1,
            rerollUsed: false,
            skillUsed: false
        };

        this.stats = {
            turnsTaken: 0,
            monstersSlain: 0,
            totalDamageDealt: 0,
            totalDamageBlocked: 0,
            diceRolled: 0,
            skillsUsed: 0
        };

        this.threatPreview = {
            totalAttack: 0,
            defense: 1,
            predictedDamage: 0,
            nextBreakpoint: 1,
            attackers: []
        };

        this.ui = {
            layout: null,
            draggingDiceId: null,
            selectedDiceId: null,
            dragX: 0,
            dragY: 0,
            dragOffsetX: 0,
            dragOffsetY: 0,
            classSelectionIndex: 0,
            isSliding: false,
            slideStartX: 0,
            upgradeMode: false,
            showHelpModal: false,
            helpTab: 'rules',
            inspectedMonsterId: null,
            chapterBannerUntil: 0,
            screenShakeUntil: 0,
            screenShakeMag: 0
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

    resetForNewRun() {
        this.levelIndex = 1;
        this.player.hp = 6;
        this.player.maxHp = 6;
        this.player.isMoving = false;
        this.savedDie = null;
        this.levelSkillUsed = false;
        this.swordMasterArmed = false;
        this.combatLog = [];
        this.selectedTile = null;
        this.ui.draggingDiceId = null;
        this.ui.selectedDiceId = null;
        this.ui.upgradeMode = false;
        this.ui.inspectedMonsterId = null;
        this.stats = {
            turnsTaken: 0,
            monstersSlain: 0,
            totalDamageDealt: 0,
            totalDamageBlocked: 0,
            diceRolled: 0,
            skillsUsed: 0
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
