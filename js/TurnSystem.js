export class TurnSystem {
    constructor(gameState) {
        this.state = gameState;
    }

    startTurn() {
        this.rollEnergyDice();
        this.state.phase = 'energy';
        this.state.selectedTile = null;
        this.state.turn.footworkTotal = this.state.player.baseSpeed;
        this.state.turn.footworkRemaining = this.state.player.baseSpeed;
        this.state.turn.subjugationTotal = this.state.player.baseAttack;
        this.state.turn.subjugationRemaining = this.state.player.baseAttack;
        this.state.turn.goldenBellTotal = this.state.player.baseDefense;
        this.state.turn.range = this.state.player.baseRange;
        this.state.dice.speed = 0;
        this.state.dice.attack = 0;
        this.state.dice.defense = 0;

        console.log('Turn Started. Energy Dice:', this.state.energyDice.map(d => d.value));
    }

    rollEnergyDice() {
        this.state.energyDice = [
            { id: 'd1', value: Math.floor(Math.random() * 6) + 1, assignedTo: null },
            { id: 'd2', value: Math.floor(Math.random() * 6) + 1, assignedTo: null },
            { id: 'd3', value: Math.floor(Math.random() * 6) + 1, assignedTo: null }
        ];
    }

    assignDieToSlot(dieId, slotKey) {
        const die = this.state.energyDice.find(d => d.id === dieId);
        if (!die) return false;

        const allowed = slotKey === 'footwork' || slotKey === 'subjugation' || slotKey === 'goldenBell';
        if (!allowed) return false;

        die.assignedTo = slotKey;
        this.recomputeAllocations();
        return true;
    }

    clearDieAssignment(dieId) {
        const die = this.state.energyDice.find(d => d.id === dieId);
        if (!die) return false;
        die.assignedTo = null;
        this.recomputeAllocations();
        return true;
    }

    recomputeAllocations() {
        let footwork = this.state.player.baseSpeed;
        let subjugation = this.state.player.baseAttack;
        let goldenBell = this.state.player.baseDefense;

        for (const die of this.state.energyDice) {
            if (die.assignedTo === 'footwork') footwork += die.value;
            if (die.assignedTo === 'subjugation') subjugation += die.value;
            if (die.assignedTo === 'goldenBell') goldenBell += die.value;
        }

        this.state.dice.speed = footwork - this.state.player.baseSpeed;
        this.state.dice.attack = subjugation - this.state.player.baseAttack;
        this.state.dice.defense = goldenBell - this.state.player.baseDefense;

        this.state.turn.footworkTotal = footwork;
        this.state.turn.subjugationTotal = subjugation;
        this.state.turn.goldenBellTotal = goldenBell;

        if (this.state.phase === 'adventurer') {
            this.state.turn.footworkRemaining = Math.min(this.state.turn.footworkRemaining, footwork);
            this.state.turn.subjugationRemaining = Math.min(this.state.turn.subjugationRemaining, subjugation);
        } else {
            this.state.turn.footworkRemaining = footwork;
            this.state.turn.subjugationRemaining = subjugation;
        }
    }

    beginAdventurerPhase() {
        const allAssigned = this.state.energyDice.every(d => d.assignedTo);
        if (!allAssigned) return false;

        this.state.phase = 'adventurer';
        this.state.turn.footworkRemaining = this.state.turn.footworkTotal;
        this.state.turn.subjugationRemaining = this.state.turn.subjugationTotal;
        return true;
    }

    spendFootwork(cost) {
        if (this.state.phase !== 'adventurer') return false;
        if (this.state.turn.footworkRemaining < cost) return false;
        this.state.turn.footworkRemaining -= cost;
        return true;
    }

    spendSubjugation(cost) {
        if (this.state.phase !== 'adventurer') return false;
        if (this.state.turn.subjugationRemaining < cost) return false;
        this.state.turn.subjugationRemaining -= cost;
        return true;
    }

    getMoveCost(fromX, fromY, toX, toY) {
        const dx = Math.abs(toX - fromX);
        const dy = Math.abs(toY - fromY);
        if (dx === 1 && dy === 0) return 2;
        if (dx === 0 && dy === 1) return 2;
        if (dx === 1 && dy === 1) return 3;
        return Infinity;
    }

    isBlocked(x, y) {
        if (x < 0 || y < 0 || x >= this.state.grid.cols || y >= this.state.grid.rows) return true;
        if (this.state.walls.some(w => w.x === x && w.y === y)) return true;
        if (this.state.monsters.some(m => m.hp > 0 && m.x === x && m.y === y)) return true;
        return false;
    }

    hasLineOfSight(ax, ay, bx, by) {
        const dx = bx - ax;
        const dy = by - ay;
        const stepX = dx === 0 ? 0 : (dx > 0 ? 1 : -1);
        const stepY = dy === 0 ? 0 : (dy > 0 ? 1 : -1);

        if (stepX !== 0 && stepY !== 0) return false;

        let x = ax;
        let y = ay;
        while (x !== bx || y !== by) {
            x += stepX;
            y += stepY;
            if (x === bx && y === by) break;
            if (this.state.walls.some(w => w.x === x && w.y === y)) return false;
        }

        return true;
    }

    getMonstersInRange() {
        const p = this.state.player;
        const range = this.state.turn.range;

        return this.state.monsters.filter(m => {
            if (m.hp <= 0) return false;
            const dist = Math.abs(m.x - p.x) + Math.abs(m.y - p.y);
            if (dist > range) return false;
            return this.hasLineOfSight(p.x, p.y, m.x, m.y);
        });
    }

    attackMonster(monsterId) {
        if (this.state.phase !== 'adventurer') return false;

        const monster = this.state.monsters.find(m => m.id === monsterId);
        if (!monster || monster.hp <= 0) return false;

        const inRange = this.getMonstersInRange().some(m => m.id === monsterId);
        if (!inRange) return false;

        const cost = Math.max(0, monster.defense);
        if (this.state.turn.subjugationRemaining < cost) return false;

        this.spendSubjugation(cost);
        monster.hp = Math.max(0, monster.hp - 1);
        return true;
    }

    executeEndTurn() {
        if (this.state.phase !== 'adventurer') return false;

        this.state.phase = 'monster_move';
        this.executeMonsterMovement();
        this.state.phase = 'monster_attack';
        this.executeMonsterAttack();

        this.startTurn();
        return true;
    }

    executeMonsterMovement() {
        const player = this.state.player;

        for (const monster of this.state.monsters) {
            if (monster.hp <= 0) continue;

            const range = monster.range;
            const dist = Math.abs(monster.x - player.x) + Math.abs(monster.y - player.y);
            if (dist <= range) continue;

            const candidates = [
                { x: monster.x + 1, y: monster.y, cost: 2 },
                { x: monster.x - 1, y: monster.y, cost: 2 },
                { x: monster.x, y: monster.y + 1, cost: 2 },
                { x: monster.x, y: monster.y - 1, cost: 2 },
                { x: monster.x + 1, y: monster.y + 1, cost: 3 },
                { x: monster.x + 1, y: monster.y - 1, cost: 3 },
                { x: monster.x - 1, y: monster.y + 1, cost: 3 },
                { x: monster.x - 1, y: monster.y - 1, cost: 3 }
            ].filter(p => !this.isBlocked(p.x, p.y));

            candidates.sort((a, b) => {
                const da = Math.abs(a.x - player.x) + Math.abs(a.y - player.y);
                const db = Math.abs(b.x - player.x) + Math.abs(b.y - player.y);
                if (da !== db) return da - db;
                return a.cost - b.cost;
            });

            if (candidates.length > 0) {
                monster.x = candidates[0].x;
                monster.y = candidates[0].y;
            }
        }
    }

    executeMonsterAttack() {
        const player = this.state.player;
        let totalAttack = 0;

        for (const monster of this.state.monsters) {
            if (monster.hp <= 0) continue;

            const dist = Math.abs(monster.x - player.x) + Math.abs(monster.y - player.y);
            if (dist > monster.range) continue;
            if (!this.hasLineOfSight(monster.x, monster.y, player.x, player.y)) continue;

            totalAttack += monster.attack;
        }

        const def = Math.max(1, this.state.turn.goldenBellTotal);
        const damage = Math.floor(totalAttack / def);
        if (damage <= 0) return;

        this.state.player.hp = Math.max(0, this.state.player.hp - damage);
    }
}
