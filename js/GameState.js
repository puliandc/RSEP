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
        this.travelling = false;

        this.phase = 'energy';
        this.energyDice = [];
        this.savedDie = null;
        this.levelSkillUsed = false;
        this.swordMasterArmed = false;
        this.checkpoint = null;
        this.checkpointSaved = true;
        this.floorReadError = null;
        this.bookReadError = null;
        this.recordReadError = null;
        this.recordSaveError = false;
        this.bookSaveError = false;
        this.practice = null;
        this.school = null;
        this.book = null;
        this.archive = null;
        this.caseId = null;
        this.riddle = null;
        this.revisit = null;
        this.sigils = null;
        this.evidence = null;
        this.turnBonus = null;
        this.sigilAtEnd = null;
        this.practiceSeen = false;
        this.rewardVideoAvailable = false;
        this.lastHit = null;

        this.dice = {
            speed: 0,
            attack: 0,
            defense: 0,
            range: 0
        };

        this.turn = {
            waitRounds: 0,
            barrier: null,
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
            shrineChoice: null,
            showHelpModal: false,
            dialog: null,
            riddleGuide: null,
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
        this.debugOpening = null;
        this.school = null;
        this.revisit = null;
        this.lastHit = null;
        this.checkpoint = null;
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
        this.ui.shrineChoice = null;
        this.ui.inspectedMonsterId = null;
        this.ui.riddleGuide = null;
        this.stats = {
            turnsTaken: 0,
            monstersSlain: 0,
            totalDamageDealt: 0,
            totalDamageBlocked: 0,
            diceRolled: 0,
            skillsUsed: 0
        };
    }

    get lastSchoolTurn() {
        return this.school && this.school.finishedAt == null && this.stats.turnsTaken >= this.school.rolls.length
            && this.monsters.some(m => m.hp > 0);
    }

    get fixedBattle() {
        return Boolean(this.school || this.skillsLocked);
    }

    get skillsLocked() {
        return Boolean(this.practice || this.riddle || this.revisit);
    }

    get canTravel() {
        return !this.fixedBattle && this.exit.x >= 0 && this.exit.y >= 0
            && (this.phase === 'adventurer' || this.phase === 'energy')
            && !this.monsters.some(m => m.hp > 0);
    }

    get onStairs() {
        return this.player.x === this.exit.x && this.player.y === this.exit.y;
    }

    // 逻辑坐标先落定，人物走完这一段才过层。最后一段一旦出发就无法停在中途。
    get enteringStairs() {
        return this.player.isMoving && this.onStairs && this.canTravel;
    }

    get canRecoverAtShrine() {
        return !!this.caseId && !this.fixedBattle && this.phase === 'game_over' && !!this.checkpoint?.upgraded
            && this.checkpoint.hp < this.player.maxHp;
    }

    get storageProtected() {
        return Boolean(this.caseId ? this.bookReadError : this.floorReadError);
    }

    get rewardReady() {
        return this.rewardVideoAvailable && (this.debug || (this.checkpointSaved && !this.storageProtected
            && (!this.caseId || !this.bookSaveError)));
    }

    get canRevive() {
        return !!this.caseId && !this.fixedBattle && this.phase === 'game_over' && this.rewardReady
            && !!this.checkpoint && !this.checkpoint.reviveUsed;
    }

    get canRetryBarrier() {
        const floor = this.checkpoint;
        return Boolean(this.phase === 'energy' && this.turn.barrier && !this.caseId && !this.fixedBattle
            && floor && !floor.atShrine && floor.levelIndex === this.levelIndex && floor.classId === this.player.class);
    }

    // 调试局隐藏入口，已领取奖励的恢复仍按原有资格判断。
    get showRerollButton() {
        return !this.debug && this.canReroll;
    }

    get canReroll() {
        return !this.fixedBattle && this.phase === 'energy' && !this.turn.barrier && this.rewardReady
            && !!this.checkpoint && !this.checkpoint.rerollUsed && this.monsters.some(m => m.hp > 0);
    }

    get reviveHp() {
        return Math.ceil(this.player.maxHp / 2);
    }

    get maxUsefulRange() {
        return Math.max(this.grid.cols, this.grid.rows) - 1;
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
