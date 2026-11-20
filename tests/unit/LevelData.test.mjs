import { describe, it, expect } from 'vitest';
import { LevelData } from '../../js/levels/LevelData.js';

describe('LevelData 12-Chapter Campaign Integrity', () => {
    it('contains all 12 sequential chapters with valid metadata and Boss flags on 4/8/12', () => {
        expect(LevelData).toHaveLength(12);
        LevelData.forEach((lvl, idx) => {
            expect(lvl.id).toBe(idx + 1);
            expect(lvl.name).toBeTruthy();
            expect(lvl.subtitle).toBeTruthy();
            expect(lvl.gridSize).toEqual({ rows: 6, cols: 6 });
            if ((idx + 1) % 4 === 0) {
                expect(lvl.isBoss).toBe(true);
            }
        });
    });

    it('has zero wall/spawn/exit/monster overlaps across all 12 chapters', () => {
        for (const lvl of LevelData) {
            const wallSet = new Set(lvl.walls.map(w => `${w.x},${w.y}`));
            const pKey = `${lvl.playerStart.x},${lvl.playerStart.y}`;
            const eKey = `${lvl.exitPosition.x},${lvl.exitPosition.y}`;

            expect(wallSet.has(pKey), `Level ${lvl.id} playerStart overlaps wall`).toBe(false);
            expect(wallSet.has(eKey), `Level ${lvl.id} exitPosition overlaps wall`).toBe(false);
            expect(pKey).not.toBe(eKey);

            const monsterPosSet = new Set();
            for (const m of lvl.monsters) {
                const mKey = `${m.x},${m.y}`;
                expect(wallSet.has(mKey), `Level ${lvl.id} monster ${m.id} overlaps wall ${mKey}`).toBe(false);
                expect(mKey, `Level ${lvl.id} monster ${m.id} overlaps playerStart`).not.toBe(pKey);
                expect(mKey, `Level ${lvl.id} monster ${m.id} overlaps exitPosition`).not.toBe(eKey);
                expect(monsterPosSet.has(mKey), `Level ${lvl.id} duplicate monster position ${mKey}`).toBe(false);
                monsterPosSet.add(mKey);
            }
        }
    });

    it('guarantees 8-way path reachability from playerStart to exitPosition and every monster', () => {
        for (const lvl of LevelData) {
            const wallSet = new Set(lvl.walls.map(w => `${w.x},${w.y}`));
            const startKey = `${lvl.playerStart.x},${lvl.playerStart.y}`;
            const visited = new Set([startKey]);
            const queue = [lvl.playerStart];

            while (queue.length > 0) {
                const cur = queue.shift();
                for (let dx = -1; dx <= 1; dx++) {
                    for (let dy = -1; dy <= 1; dy++) {
                        if (dx === 0 && dy === 0) continue;
                        const nx = cur.x + dx;
                        const ny = cur.y + dy;
                        const key = `${nx},${ny}`;
                        if (
                            nx >= 0 && nx < lvl.gridSize.cols &&
                            ny >= 0 && ny < lvl.gridSize.rows &&
                            !wallSet.has(key) &&
                            !visited.has(key)
                        ) {
                            visited.add(key);
                            queue.push({ x: nx, y: ny });
                        }
                    }
                }
            }

            expect(visited.has(`${lvl.exitPosition.x},${lvl.exitPosition.y}`)).toBe(true);
            for (const m of lvl.monsters) {
                expect(visited.has(`${m.x},${m.y}`)).toBe(true);
            }
        }
    });
});
