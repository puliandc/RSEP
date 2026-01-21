import { GameConfig } from './GameConfig.js';

export class TurnSystem {
    constructor(gameState) {
        this.state = gameState;
    }

    // --- Phase 1: Roll (Auto) ---
    startTurn() {
        this.rollDice();
        this.state.isPlayerTurn = true;
        this.state.selectedTile = null;
        console.log("Turn Started. Dice:", this.state.dice);
    }

    rollDice() {
        // Simple 1-6 RNG
        this.state.dice.speed = Math.floor(Math.random() * 6) + 1;
        this.state.dice.attack = Math.floor(Math.random() * 6) + 1;
        this.state.dice.defense = Math.floor(Math.random() * 6) + 1;
    }

    // --- Phase 2: Player Action (Prediction) ---

    /**
     * The Oracle: Predicts damage if player ends turn at (targetX, targetY)
     * @returns {number} Predicted Damage
     */
    predictDamage(targetX, targetY) {
        let totalIncomingAttack = 0;

        // Temporary mock player position for calculation
        // accurate prediction requires knowing where monsters WILL move.
        // For simplicity in this prototype: Assume monsters move towards targetX, targetY
        // then checking if they can attack.

        this.state.monsters.forEach(monster => {
            if (monster.hp <= 0) return;

            // 1. Sim Monster Move
            // In a real roguelike, we need A* or Dijkstra. 
            // For prototype: Simple distance check.
            // Monsters move 'Speed' tiles towards player. 
            // Let's assume Monster Speed = 2 (Standard).
            const monsterSpeed = 2;

            // Calc current dist
            const dist = Math.abs(monster.x - targetX) + Math.abs(monster.y - targetY);

            // If already in range, they might not move? 
            // Simplified Logic: If dist > range, they move closer. 
            // If after move, dist <= range, they attack.

            let finalMonsterDist = dist;
            if (dist > monster.range) {
                finalMonsterDist = Math.max(1, dist - monsterSpeed); // They close the gap
            }

            // 2. Check Attack
            if (finalMonsterDist <= monster.range) {
                // Check Line of Sight (TODO: Implement Wall check)
                // Assuming LOS is true for now
                totalIncomingAttack += monster.attack;
            }
        });

        // 3. Defense Calculation
        // Damage = floor(TotalAttack / PlayerDefense)
        // Ensure PlayerDefense is at least 1 to avoid division by zero (though dice is 1-6)
        const playerTotalDef = this.state.player.baseDefense + this.state.dice.defense;
        const damage = Math.floor(totalIncomingAttack / Math.max(1, playerTotalDef));

        return damage;
    }

    // --- Phase 3: Execute Actions ---

    // Player Moves/Attacks
    // For this prototype, we combine Move+Attack? 
    // Usually: Move first, then Attack? Or Attack then Move?
    // One Card Dungeon: You spend dice to Move OR Attack. But here dice are fixed stats.
    // New Rule: Player can move up to SPEED tiles.
    // AND Player can Attack targets within RANGE.

    // We will impl simple "End Turn" button that triggers Monster Phase.
    // Player actions happen in real-time before End Turn?
    // Wait, the prompt says "Ending the turn there". 
    // This implies the player moves to a spot, stays there, then monsters move & attack.

    executeEndTurn() {
        // 1. Monster Phase
        this.executeMonsterAI();

        // 2. Start Next Turn
        this.startTurn();
    }

    executeMonsterAI() {
        const player = this.state.player;
        let totalAttack = 0;

        this.state.monsters.forEach(monster => {
            if (monster.hp <= 0) return;

            // Simple AI: Move towards player
            // Move Logic... (Skipping complex pathfinding for skeleton)
            // Just tele-port closer for prototype if not in range

            const distX = player.x - monster.x;
            const distY = player.y - monster.y;
            const dist = Math.abs(distX) + Math.abs(distY);

            if (dist > monster.range) {
                // Move closer logic placeholder
                // monster.x += Math.sign(distX); ...
            }

            // Attack Logic
            const newDist = Math.abs(player.x - monster.x) + Math.abs(player.y - monster.y);
            if (newDist <= monster.range) {
                totalAttack += monster.attack;
            }
        });

        // Resolve Damage
        const playerDef = this.state.player.baseDefense + this.state.dice.defense;
        const finalDamage = Math.floor(totalAttack / Math.max(1, playerDef));

        if (finalDamage > 0) {
            this.state.player.hp = Math.max(0, this.state.player.hp - finalDamage);
            console.log(`Player took ${finalDamage} damage! HP: ${this.state.player.hp}`);
        } else {
            console.log("Blocked all damage!");
        }
    }
}
