// @vitest-environment node
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { CaseMonsters } from '../../js/monsters/CaseMonsters.js';
import { MonsterData } from '../../js/monsters/MonsterData.js';
import { TurnSystem } from '../../js/TurnSystem.js';

const cell = ({ x, y }) => y * 6 + x;
const species = { ...MonsterData, ...CaseMonsters };

// 正方棋盘的旋转与镜像视为同一地形。忽略入口、怪物和地印，避免靠挪出生点凑数。
function shape(walls) {
    const variants = [];
    let tiles = walls;
    for (let i = 0; i < 4; i++) {
        variants.push(tiles.map(cell).sort().join(','));
        variants.push(tiles.map(({ x, y }) => 6 * y + 5 - x).sort().join(','));
        tiles = tiles.map(({ x, y }) => ({ x: y, y: 5 - x }));
    }
    return variants.sort()[0];
}

function validateMap(level, label) {
    const { gridSize, walls, playerStart, exitPosition, sigils, monsters } = level;
    assert.deepEqual(gridSize, { rows: 6, cols: 6 });
    const points = [playerStart, exitPosition, ...sigils, ...walls, ...monsters];
    for (const { x, y } of points) {
        assert.ok([x, y].every(n => Number.isInteger(n) && n >= 0 && n < 6), label + '坐标越界');
    }
    assert.equal(new Set(points.map(cell)).size, points.length, label + '位置重叠');
    const system = new TurnSystem({ grid: gridSize, walls, player: playerStart, monsters });
    const open = system.getReachablePositions(playerStart.x, playerStart.y, Infinity, true);
    assert.equal(open.length + walls.length + 1, 36, label + '清场后仍有死区');
    const costs = new Map(system.findReachableTiles(14).map(p => [cell(p), p.cost]));
    const [near, far] = sigils.map(p => costs.get(cell(p)));
    assert.equal(sigils.length, 2);
    assert.ok(near >= 2 && near <= 5 && far >= 8 && far <= 14, label + '两印须有远近且开局均有通路');
}

it('48 案各 12 层，地形去重，敌阵不在同案内重复', () => {
    const maps = new Set();
    const types = new Set();
    for (let id = 1; id <= 48; id++) {
        const parties = new Set();
        let armoredFloors = 0;
        for (let floor = 1; floor <= 12; floor++) {
            const level = getCaseBoard(id, floor);
            const label = `第 ${id} 案第 ${floor} 层`;
            assert.equal(level.id, floor, label);
            assert.ok(level.name.length >= 2 && level.name.length <= 5, label);
            assert.ok(level.subtitle.length > 0 && level.subtitle.length <= 19, label);
            validateMap(level, label);
            maps.add(shape(level.walls));
            const group = level.monsters;
            assert.equal(level.isBoss, floor % 4 === 0, label);
            assert.equal(Boolean(group[0].isBoss), level.isBoss, label);
            assert.equal(new Set(group.map(m => m.id)).size, group.length, label);
            for (const m of group) {
                types.add(m.type);
                const base = species[m.type];
                assert.ok(base && Number.isInteger(m.hp) && m.hp >= base.hp, label);
                for (const key of ['attack', 'speed', 'range', 'defense']) assert.equal(m[key], base[key], label);
            }
            if (group.some(m => m.defense === 7)) armoredFloors++;
            assert.ok(group.some(m => m.defense < 7), label + '不能开局只有重甲目标');
            parties.add(group.map(m => m.type).sort().join(','));
        }
        assert.equal(parties.size, 12, '第 ' + id + ' 案敌群重复');
        assert.ok(armoredFloors <= 1, '第 ' + id + ' 案重甲战过密');
    }
    expect(maps.size).toBe(576);
    expect(types).toEqual(new Set(Object.keys(species)));
});

it('重入同一层得到独立地图，战斗改动不会污染原怪和下一局', () => {
    const level = getCaseBoard(48, 12);
    const saved = getCaseBoard(48, 12);
    level.walls[0].x = -1;
    level.sigils[0].x = -1;
    level.monsters[0].hp = 0;
    level.playerStart.x = -1;
    level.exitPosition.y = -1;
    expect(getCaseBoard(48, 12)).toEqual(saved);
    expect(saved.monsters[0].hp).toBeGreaterThan(0);
});

it('每案三场首领战至少两种首领，护卫与战术提示各不相同，末两地每案有专属敌阵', () => {
    const parties = new Map();
    function record(group) {
        return group.map(m => m.type).sort().join(',');
    }
    for (let id = 1; id <= 48; id++) {
        const bosses = [4, 8, 12].map(floor => getCaseBoard(id, floor));
        const label = '第 ' + id + ' 案';
        assert.ok(new Set(bosses.map(b => b.monsters[0].type)).size >= 2, label + ' 三次遇到同一首领');
        assert.equal(new Set(bosses.map(b => record(b.monsters.slice(1)))).size, 3, label + ' 护卫重复');
        assert.equal(new Set(bosses.map(b => b.subtitle)).size, 3, label + ' 提示重复');
        for (const b of bosses) {
            const key = record(b.monsters);
            if (!parties.has(key)) parties.set(key, new Set());
            parties.get(key).add(id);
        }
    }
    const unique = new Set([...parties.values()].filter(ids => ids.size === 1).flatMap(ids => [...ids]));
    for (let id = 41; id <= 48; id++) assert.ok(unique.has(id), '末两地缺专属敌阵，第 ' + id + ' 案');
});

it('每案仅第五、九、十一层的远印藏有旁证，至少两处起初能从印上望见两格内的妖物', () => {
    for (let id = 1; id <= 48; id++) {
        let visible = 0;
        for (let floor = 1; floor <= 12; floor++) {
            const level = getCaseBoard(id, floor);
            const index = [5, 9, 11].indexOf(floor);
            const point = level.evidence;
            assert.deepEqual(point, index === -1 ? null : { ...level.sigils[1], index });
            if (!point) continue;
            const system = new TurnSystem({ grid: level.gridSize, walls: level.walls, player: point, monsters: [] });
            const exit = level.exitPosition;
            assert.ok(system.findReachableTiles(Infinity).some(p => cell(p) === cell(exit)), '清场后取证要能抵达出口');
            if (level.monsters.some(m => Math.max(Math.abs(point.x - m.x), Math.abs(point.y - m.y)) <= 2
                && system.hasLineOfSight(point.x, point.y, m.x, m.y))) visible++;
        }
        assert.ok(visible >= 2, '第 ' + id + ' 案需保留从远印出剑的机会');
    }
});

it('拒绝不存在的案号和层数', () => {
    for (const [id, floor] of [[0, 1], [49, 1], [1.1, 1], [1, 0], [1, 13], [1, NaN], ['1', 1]]) {
        expect(() => getCaseBoard(id, floor)).toThrow(RangeError);
    }
});
