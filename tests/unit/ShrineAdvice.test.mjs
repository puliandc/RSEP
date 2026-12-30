// @vitest-environment node
import assert from 'node:assert/strict';
import { it, expect } from 'vitest';
import { shrineHint, shrineRangeLabel } from '../../js/Shrine.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { getCaseBoard } from '../../js/levels/CaseBoards.js';
import { LevelData } from '../../js/levels/LevelData.js';

function view(caseId, next, values = {}) {
    const player = { hp: 5, maxHp: 6, baseAttack: 1, baseDefense: 1, baseSpeed: 1, baseRange: 2, ...values };
    const armor = next.monsters.reduce((a, b) => a.defense < b.defense ? b : a);
    const attacker = next.monsters.reduce((a, b) => a.attack < b.attack ? b : a);
    const maxUsefulRange = Math.max(next.gridSize.rows, next.gridSize.cols) - 1;
    const hint = shrineChoice => shrineHint({ ui: { shrineChoice }, caseId, player, maxUsefulRange }, next, armor, attacker);
    return { hint, player, armor, attacker };
}

it('首祠保留上移与合击提醒，后续区分瞄准和破防，满射程不再预告下一格', () => {
    const first = view(null, LevelData[1]);
    expect(shrineRangeLabel({ player: first.player, maxUsefulRange: 5 }, LevelData[1])).toContain('上移一格可瞄准飞头');
    const level = LevelData[1];
    const preview = new TurnSystem({ ...level, grid: level.gridSize, player: level.playerStart, turn: { range: 3 } });
    const pressure = [1, 2].map(steps => {
        const tile = { x: level.playerStart.x, y: level.playerStart.y - steps };
        expect(preview.getMonstersInRange(tile)[0].name).toBe('飞头蛮兵');
        return preview.calculateThreatPreview(6, tile).totalAttack;
    });
    expect(first.hint('upg_range')).toBe(`起点无新增，上1格合击${pressure[0]}，2格${pressure[1]}`);
    const { hint, player } = view(null, LevelData[3], { baseRange: 4 });
    expect(hint('upg_range')).toBe('起点可多瞄准神龙，需降伏5');
    player.baseRange = 5;
    expect(hint('upg_range')).toContain('改选其他项');
    expect(view(null, LevelData[4], { baseRange: 4 }).hint('upg_range')).toContain('2只巨型蝎子');
});

it('射程只比较下层起点能新增瞄准的活妖，隔墙与原已在射程内的妖物不计入', () => {
    const next = {
        ...LevelData[2], playerStart: { x: 0, y: 0 }, walls: [{ x: 2, y: 2 }],
        monsters: [
            { ...LevelData[2].monsters[0], x: 3, y: 3 },
            { ...LevelData[1].monsters[0], x: 0, y: 2 },
            { ...LevelData[0].monsters[0], x: 0, y: 3, hp: 0 }
        ]
    };
    expect(view(null, next).hint('upg_range')).toMatch(/^起点无新增.*石壁/);
    expect(view(null, { ...next, walls: [] }).hint('upg_range')).toBe('起点可多瞄准山魈，需降伏7');
    expect(view(null, LevelData[2]).hint('upg_range')).toContain('超出射程');
});

it('逐层核对射程提示，移一步的例子必须可到且确实需要多一格射程', () => {
    for (let id = 0; id <= 48; id++) {
        for (let n = 2; n <= 12; n++) {
            const level = id ? getCaseBoard(id, n) : LevelData[n - 1];
            const { playerStart: start, gridSize: grid } = level;
            const preview = new TurnSystem({ ...level, player: start, grid, turn: {} });
            const targets = (range, tile = start) => {
                preview.state.turn.range = range;
                return preview.getMonstersInRange(tile);
            };
            const { hint, player } = view(id, level);
            for (let r = 2; r < Math.min(n + 1, 5); r++) {
                player.baseRange = r;
                const text = hint('upg_range');
                const before = targets(r);
                const added = targets(r + 1).filter(m => !before.includes(m));
                assert.ok(text.length * 30 <= 525, text);
                assert.equal(text.startsWith('起点无新增'), !added.length, text);
                for (const m of added) assert.ok(text.includes(m.name), text);
                const step = text.match(/向([上下左右])/);
                if (!step) continue;
                const tile = preview.findReachableTiles(2).find(p => {
                    const direction = p.x < start.x ? '左' : p.x > start.x ? '右' : p.y < start.y ? '上' : '下';
                    return direction === step[1];
                });
                assert.ok(tile, text);
                const old = targets(r, tile);
                assert.ok(targets(r + 1, tile).some(m => !old.includes(m) && !before.includes(m)
                    && text.includes(m.name)), text);
            }
        }
    }
});

it('进鬼门关前说明被一只山魈击中和真正免伤的区别，低血先提示回春', () => {
    const { hint, player } = view(null, LevelData[10]);
    expect(hint(null)).toBe('强化护体后，配6就能挡一只山魈');
    expect(hint('heal')).toContain('护体配6仍损1');
    expect(hint('upg_defense')).toContain('护体配6，挨山魈一击从损1到免伤');
    expect(hint('upg_attack')).toContain('降伏骰从6点降至5点');
    expect(hint('upg_speed')).toContain('轻功配2，直走从1步增至2步');
    player.hp = 1;
    expect(hint(null)).toContain('回春');
    expect(hint('heal')).toContain('回满道行');
});

it('主卷第十祠升射程，起点确实新增山魈才提示，瞄准和免伤分开说', () => {
    const next = LevelData[10];
    const { player, hint } = view(null, next, { baseAttack: 2, hp: 1 });
    const state = { player, maxUsefulRange: 5 };
    const rules = new TurnSystem({ ...next, grid: next.gridSize, player: next.playerStart, turn: { range: 2 } });
    expect(rules.getMonstersInRange()).toHaveLength(0);
    rules.state.turn.range++;
    expect(rules.getMonstersInRange().map(m => m.name)).toEqual(['山魈']);
    expect(rules.calculateThreatPreview(7).predictedDamage).toBeGreaterThan(0);
    expect(shrineRangeLabel(state, next)).toBe('起点可瞄准山魈');
    expect(hint('upg_range')).toBe('起点攻山魈需降伏7，留步防反击');
    expect(hint(null)).toContain('回春');

    const blocked = { ...next, walls: [...next.walls, { x: 1, y: 5 }] };
    const dead = { ...next, monsters: next.monsters.map((m, i) => i ? m : { ...m, hp: 0 }) };
    for (const level of [blocked, dead]) {
        expect(shrineRangeLabel(state, level)).toBe('隔墙仍不可出剑');
        expect(view(null, level).hint('upg_range')).toContain('起点无新增');
    }
    expect(shrineRangeLabel({ ...state, caseId: 1 }, next)).toBe('隔墙仍不可出剑');
    expect(shrineRangeLabel({ ...state, fixedBattle: true }, next)).toBe('隔墙仍不可出剑');
    expect(view(1, next).hint('upg_range')).toBe('起点可多瞄准右上山魈，需降伏7');
    player.baseRange = 3;
    expect(shrineRangeLabel(state, next)).toBe('隔墙仍不可出剑');
});

it('主卷三血按现有成长举例，保留回春与自选路线，不向异闻套用', () => {
    expect(view(null, LevelData[1], { hp: 3 }).hint(null)).toContain('可升降伏');
    const third = view(null, LevelData[2], { hp: 3, baseAttack: 2 });
    expect(third.hint(null)).toBe('升护体，配6可挡一只山魈');
    expect(third.hint('upg_attack')).toContain('破山魈的防');
    expect(third.hint('heal')).toContain('仍损1');
    const fourth = view(null, LevelData[3], { hp: 3, baseAttack: 2, baseDefense: 2 });
    expect(fourth.hint(null)).toBe('升降伏，配2就能破神龙的防');
    fourth.player.hp = 2;
    expect(fourth.hint(null)).toContain('可选回春');
    const stats = { hp: 3, baseAttack: 1, baseDefense: 1 };
    expect(view(null, LevelData[4], stats).hint(null)).toContain('升降伏，配2');
    expect(view(null, LevelData[4], { ...stats, baseSpeed: 2 }).hint(null)).not.toContain('升降伏');
    expect(view(1, getCaseBoard(1, 5), stats).hint(null)).not.toContain('升降伏');
});

it('主卷与 48 案每次休整的比较能对应同一颗合法骰面，击数不超过妖物血量', () => {
    for (let id = 0; id <= 48; id++) {
        for (let n = 2; n <= 12; n++) {
            const level = id ? getCaseBoard(id, n) : LevelData[n - 1];
            const { hint, player, armor, attacker } = view(id, level);
            const total = level.monsters.reduce((sum, m) => sum + m.attack, 0);
            for (let k = 1; k < n; k++) {
                player.baseAttack = player.baseDefense = player.baseSpeed = k;
                const attack = hint('upg_attack');
                const defense = hint('upg_defense');
                for (const text of [hint(null), attack, defense, hint('upg_speed'), hint('upg_range'), hint('heal')]) {
                    assert.ok(text.length <= 20 && !/undefined|NaN|配[07]/.test(text), text);
                }
                const first = attack.match(/从(\d)点降至(\d)点/);
                if (first) {
                    assert.equal(k + Number(first[1]), armor.defense);
                    assert.equal(k + 1 + Number(first[2]), armor.defense);
                }
                const hits = attack.match(/降伏配(\d).*出(\d)→(\d)剑/);
                if (hits) {
                    assert.equal(Math.floor((k + Number(hits[1])) / armor.defense), Number(hits[2]));
                    assert.equal(Math.floor((k + 1 + Number(hits[1])) / armor.defense), Number(hits[3]));
                    assert.ok(Number(hits[3]) <= armor.hp);
                }
                const single = defense.match(/护体配(\d).*从损1到免伤/);
                if (single) assert.equal(k + Number(single[1]), attacker.attack);
                const group = defense.match(/若合击(\d+)，护体配(\d)损(\d+)→(\d+)/);
                if (group) {
                    assert.equal(total, Number(group[1]));
                    assert.equal(Math.floor(total / (k + Number(group[2]))), Number(group[3]));
                    assert.equal(Math.floor(total / (k + 1 + Number(group[2]))), Number(group[4]));
                }
            }
        }
    }
});

it('主卷首祠余三点时，说明升降伏与回春的取舍。更低道行仍先提示保命', () => {
    const { player, hint } = view(null, LevelData[1], { hp: 3 });
    expect(hint(null)).toContain('升降伏');
    expect(hint(null)).toContain('4点');
    expect(hint('upg_attack')).toContain('向上走两格');
    expect(hint('heal')).toContain('回满');
    player.hp = 2;
    expect(hint(null)).toContain('回春');
    expect(view(1, getCaseBoard(1, 2), { hp: 3 }).hint(null)).not.toContain('升降伏');
});

it.each([6, 10])('先回春，入第 %i 层时不推荐不存在的零点骰', id => {
    const { hint } = view(null, LevelData[id - 1], { hp: 3, baseAttack: 2, baseDefense: 2 });
    expect(hint(null)).toBe('降伏配3，对飞头蛮兵可出1→2剑');
    expect(hint('upg_attack')).toBe(hint(null));
    expect(hint('heal')).toContain('回满道行');
});
