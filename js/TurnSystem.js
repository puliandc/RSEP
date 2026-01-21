import { ClassSystem } from './ClassSystem.js';

export class TurnSystem {
    constructor(gameState) {
        this.state = gameState;
        this.classSystem = new ClassSystem(gameState);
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
        // Ranger class adds base range from dice? 
        // Base range is in player.baseRange. Dice adds to it?
        // Usually Range is static. If Ranger assigns die, it adds to Range?
        // Let's assume 'range' slot adds to this.state.turn.range.
        this.state.turn.range = this.state.player.baseRange;

        this.state.dice.speed = 0;
        this.state.dice.attack = 0;
        this.state.dice.defense = 0;

        // Reset turn flags
        this.state.turn.skillUsed = this.state.turn.skillUsed || false; // Per turn flag? No, Active skills are PER LEVEL for Wizard/Rogue.
        // We need a persistent flag in GameState for "Per Level" usage.
        // But for UI button, we need to know if it's usable.


        console.log('Turn Started. Energy Dice:', this.state.energyDice.map(d => d.value));
    }

    rollEnergyDice() {
        // Check for saved die (Paladin skill)
        let dice = [];
        if (this.state.savedDie) {
            dice.push(this.state.savedDie);
            this.state.savedDie = null;
            // Roll 2 more
            dice.push({ id: 'd2', value: Math.floor(Math.random() * 6) + 1, assignedTo: null });
            dice.push({ id: 'd3', value: Math.floor(Math.random() * 6) + 1, assignedTo: null });
            // re-id them to be safe?
            dice[0].id = 'd1';
        } else {
            dice = [
                { id: 'd1', value: Math.floor(Math.random() * 6) + 1, assignedTo: null },
                { id: 'd2', value: Math.floor(Math.random() * 6) + 1, assignedTo: null },
                { id: 'd3', value: Math.floor(Math.random() * 6) + 1, assignedTo: null }
            ];
        }

        // Apply Class Mods (Barbarian Reroll)
        if (this.state.player.class === 'barbarian' && this.state.player.hp === 1) {
            console.log("Barbarian Desperate Outbreak! Rerolling...");
            dice = dice.map(d => ({ ...d, value: Math.floor(Math.random() * 6) + 1 }));
            // TODO: Visual feedback
        }

        this.state.energyDice = dice;
    }

    assignDieToSlot(dieId, slotKey) {
        const die = this.state.energyDice.find(d => d.id === dieId);
        if (!die) return false;

        let allowed = slotKey === 'footwork' || slotKey === 'subjugation' || slotKey === 'goldenBell';

        // Ranger check
        if (slotKey === 'range' && this.state.player.class === 'ranger') {
            allowed = true;
        }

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
        let range = this.state.player.baseRange;

        for (const die of this.state.energyDice) {
            if (die.assignedTo === 'footwork') footwork += die.value;
            if (die.assignedTo === 'subjugation') subjugation += die.value;
            if (die.assignedTo === 'goldenBell') goldenBell += die.value;
            if (die.assignedTo === 'range') range += die.value;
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
        if (dx === 0 && dy === 0) return 0;
        if (dx > 1 || dy > 1) return Infinity; // Only adjacent moves allowed for one step

        // Orthogonal = 2, Diagonal = 3
        if ((dx === 1 && dy === 0) || (dx === 0 && dy === 1)) return 2;
        if (dx === 1 && dy === 1) return 3;

        return Infinity;
    }

    isBlocked(x, y) {
        if (x < 0 || y < 0 || x >= this.state.grid.cols || y >= this.state.grid.rows) return true;
        if (this.state.walls.some(w => w.x === x && w.y === y)) return true;
        if (this.state.monsters.some(m => m.hp > 0 && m.x === x && m.y === y)) return true;
        return false;
    }

    // Brensenham-like line check for Grid
    hasLineOfSight(x0, y0, x1, y1) {
        let dx = Math.abs(x1 - x0);
        let dy = Math.abs(y1 - y0);
        let sx = (x0 < x1) ? 1 : -1;
        let sy = (y0 < y1) ? 1 : -1;
        let err = dx - dy;

        let x = x0;
        let y = y0;

        while (true) {
            if (x === x1 && y === y1) break;

            // Check blockage (ignoring start/end for simplicity, but walls block)
            // But detailed wall check: if we hit a wall mid-path, it's blocked.
            // Note: Start tile is trivially clear (player is there).

            if (x !== x0 || y !== y0) { // Don't check start
                if (this.state.walls.some(w => w.x === x && w.y === y)) return false;
            }

            let e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x += sx; }
            if (e2 < dx) { err += dx; y += sy; }
        }
        return true;
    }

    getMonstersInRange() {
        const p = this.state.player;
        const range = this.state.turn.range;

        return this.state.monsters.filter(m => {
            if (m.hp <= 0) return false;
            // Chebyshev distance for grid range usually, or Manhattan? 
            // GDD says "Range" usually implies radius. In grids often Chebyshev (King's move).
            // Let's stick to Chebyshev (max(dx, dy)) for "Range 1" meaning adjacent including diagonal?
            // "Straight or Diagonal" movement implies Chebyshev connectivity.
            // BUT "One Card Dungeon" uses Manhattan for movement range usually? No, it uses energy.
            // Let's assume Range represents "number of tiles away in any direction", so Chebyshev.
            const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
            if (dist > range) return false;
            return this.hasLineOfSight(p.x, p.y, m.x, m.y);
        });
    }

    attackMonster(monsterId) {
        if (this.state.phase !== 'adventurer') return false;

        const monster = this.state.monsters.find(m => m.id === monsterId);
        if (!monster || monster.hp <= 0) return false;

        // Verify Range & LOS
        const p = this.state.player;
        const dist = Math.max(Math.abs(monster.x - p.x), Math.abs(monster.y - p.y));
        if (dist > this.state.turn.range) return false; // Out of range
        if (!this.hasLineOfSight(p.x, p.y, monster.x, monster.y)) return false; // No LOS

        // Cost = Monster Defense
        const cost = Math.max(0, monster.defense);
        // If monster has 0 defense, cost is 0? Usually min 1? 
        // GDD says "Spend points equal to defense". If Def 0, it's free? 
        // Let's assume standard is spend whatever Def is. If Def is 0, weak monsters die easily.
        // But usually "Attack" stat is spent.

        if (this.state.turn.subjugationRemaining < cost) {
            console.log("Not enough Attack points");
            return false;
        }

        this.spendSubjugation(cost);
        monster.hp = Math.max(0, monster.hp - 1);
        console.log(`Attacked monster ${monster.name}, HP left: ${monster.hp}`);
        return true;
    }

    executeEndTurn() {
        if (this.state.phase !== 'adventurer') return false;

        // Paladin Skill: Save Unused Die
        if (this.state.player.class === 'paladin') {
            // "If there are unused dice, retain one to next turn"
            // Find max value unused die (not assigned)??
            // Actually, in this flow, ALL dice are assigned to slots to generate points.
            // "Unused" likely implies "Points remaining" which is converted back to die?
            // OR the player explicitly chooses NOT to use a die?
            // User requirement: "System automatically retains max value die".
            // Since all dice are "rolled" into points, we need to see what *dice* are left?
            // The dice objects themselves are assigned.
            // If I assigned a 6 to Attack, and didn't attack, I have Attack Points.
            // I don't have the "Die" anymore in a tangible sense?
            // Interpretation: If I have enough points remaining to reconstitute a die?
            // OR: The phrase "Unused die" implies I didn't assign it?

            // Let's assume for ONE CARD DUNGEON mechanics: Use Dice to fill slots.
            // If I leave a die unassigned? But system forces assignment `allAssigned`.

            // ALTERNATE INTERPRETATION:
            // The Paladin skill allows *saving a die* instead of using it.
            // But we auto-assign everything.
            // Maybe "Retain one die" means: Randomly generate a die next turn based on remaining points?

            // Let's go with the User's "Auto-keep max value" suggestion.
            // Implementation: Look at the 3 dice. 
            // Save the highest value one into `savedDie`.
            // But wait, if I used the points?
            // "Unused dice".
            // If I used all points, there are no unused dice.
            // So, check remaining points?
            // If I have 6 Attack points left (from a 6 die), can I save it?
            // Yes.

            // Logic:
            // 1. Calculate unspent points converted roughly to dice?
            // 2. Or simplified: Always save the highest roll from the previous turn? No, that's OP.
            // 3. User said: "If unused dice".

            // Let's assume "Unused" means "Walking away with unused points".
            // We convert remaining points back to a "virtual die"?
            // E.g. Remaining Attack = 5. Save a 5-value die?
            // Yes, let's do that. Max(Remaining Footwork, Remaining Attack, Remaining Def).
            // Cap at 6.

            const maxRem = Math.max(
                this.state.turn.footworkRemaining,
                this.state.turn.subjugationRemaining,
                this.state.turn.goldenBellTotal // Def is not "remaining" usually, but "total"?
            );

            if (maxRem > 0) {
                const val = Math.min(6, maxRem);
                this.state.savedDie = { id: 'saved', value: val, assignedTo: null };
                console.log("Paladin stored die:", val);
            }
        }

        this.state.phase = 'monster_move';
        this.executeMonsterMovement();

        // Small delay between move and attack for visual clarity? 
        // For synchronous system, just proceed.

        this.state.phase = 'monster_attack';
        this.executeMonsterAttack();

        // Check Player Death
        if (this.state.player.hp <= 0) {
            console.log("Player Died!");
            this.state.phase = 'game_over';
        } else {
            this.startTurn();
        }
        return true;
    }

    executeMonsterMovement() {
        const player = this.state.player;

        for (const monster of this.state.monsters) {
            if (monster.hp <= 0) continue;

            const distToPlayer = Math.max(Math.abs(monster.x - player.x), Math.abs(monster.y - player.y));
            const hasLOS = this.hasLineOfSight(monster.x, monster.y, player.x, player.y);

            // AI Logic:
            // 1. If can attack (Range >= dist && LOS), do not move? 
            //    Or try to move to "Max Range" (Kite)?
            //    GDD says: "Priority: Move to Max Range position (Kite)".

            // If already at good range/LOS, maybe stay?
            // But if we can improve position (e.g. get to exactly max range), move.

            // Simple approach: Generate all reachable tiles (cost <= 3? NO, Monster speed is same as player?
            // GDD: "Move cost same as player (2/3)". Monsters usually have 1 action of movement?
            // Let's assume they have limited movement "points" or just "Move 1 tile"?
            // GDD: "Move consumption same as player". This implies they have a 'speed' stat?
            // Usually monsters move 1 tile (taking best 2 or 3 cost path?).
            // Let's assume they move 1 step per turn for simplicity unless specified "Fast".

            const candidates = [
                { x: monster.x, y: monster.y, cost: 0 }, // Stay
                { x: monster.x + 1, y: monster.y, cost: 2 },
                { x: monster.x - 1, y: monster.y, cost: 2 },
                { x: monster.x, y: monster.y + 1, cost: 2 },
                { x: monster.x, y: monster.y - 1, cost: 2 },
                { x: monster.x + 1, y: monster.y + 1, cost: 3 },
                { x: monster.x + 1, y: monster.y - 1, cost: 3 },
                { x: monster.x - 1, y: monster.y + 1, cost: 3 },
                { x: monster.x - 1, y: monster.y - 1, cost: 3 }
            ].filter(p => !this.isBlocked(p.x, p.y) || (p.x === monster.x && p.y === monster.y));

            // Evaluate candidates
            // Score = Distance preference + LOS preference
            // Goal: Distance == Monster.Range

            let bestMove = null;
            let bestScore = -Infinity;

            for (const tile of candidates) {
                const d = Math.max(Math.abs(tile.x - player.x), Math.abs(tile.y - player.y));
                const los = this.hasLineOfSight(tile.x, tile.y, player.x, player.y);

                let score = 0;

                // 1. Must have LOS if possible
                if (los) score += 1000;

                // 2. Ideal distance is Range
                // Penalty for being too close or too far
                const diff = Math.abs(d - monster.range);
                score -= diff * 10;

                // 3. If cannot get LOS, just get closer
                if (!los) {
                    score -= d * 5; // Penalty for distance
                }

                if (score > bestScore) {
                    bestScore = score;
                    bestMove = tile;
                }
            }

            if (bestMove) {
                monster.x = bestMove.x;
                monster.y = bestMove.y;
            }
        }
    }

    executeMonsterAttack() {
        // ... existing code ...
        const player = this.state.player;
        let totalAttack = 0;

        for (const monster of this.state.monsters) {
            if (monster.hp <= 0) continue;

            const dist = Math.max(Math.abs(monster.x - player.x), Math.abs(monster.y - player.y));
            if (dist > monster.range) continue;
            if (!this.hasLineOfSight(monster.x, monster.y, player.x, player.y)) continue;

            totalAttack += monster.attack;
        }

        if (totalAttack > 0) {
            const def = Math.max(1, this.state.turn.goldenBellTotal);
            const damage = Math.floor(totalAttack / def);
            console.log(`Monster Attack! Total: ${totalAttack}, Def: ${def}, Dmg: ${damage}`);

            if (damage > 0) {
                this.state.player.hp = Math.max(0, this.state.player.hp - damage);
            }
        }
    }

    useActiveSkill() {
        const pClass = this.state.player.class;

        // Active Skills are per level for Wizard/Rogue
        if (this.state.levelSkillUsed) {
            console.log("Skill already used this level.");
            return;
        }

        if (pClass === 'wizard') {
            // Reroll all dice
            console.log("Wizard Skill: Reroll All");
            // Only allowed in Energy phase?
            // Or any phase? Usually Energy phase.
            if (this.state.phase !== 'energy') {
                console.log("Can only use during Energy Phase");
                return;
            }
            this.rollEnergyDice();
            this.state.levelSkillUsed = true;
            this.state.turn.skillUsed = true; // For UI update
        } else if (pClass === 'rogue') {
            // Start of turn +1 to all dice
            console.log("Rogue Skill: +1 to All");
            if (this.state.phase !== 'energy') {
                console.log("Can only use during Energy Phase");
                return;
            }
            this.state.energyDice.forEach(d => {
                if (d.value < 6) d.value++;
            });
            // Recompute allocations just in case (though not assigned yet usually)
            this.recomputeAllocations();
            this.state.levelSkillUsed = true;
            this.state.turn.skillUsed = true;
        }
    }
}
