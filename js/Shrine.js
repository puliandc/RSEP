import { GameConfig } from './GameConfig.js';

const { TEXT } = GameConfig;
export const shrineUpgrades = {
    upg_speed: { stat: 'baseSpeed', name: TEXT.FOOTWORK, effect: TEXT.UPG_SPEED },
    upg_attack: { stat: 'baseAttack', name: TEXT.SUBJUGATION, effect: TEXT.UPG_ATK },
    upg_defense: { stat: 'baseDefense', name: TEXT.GOLDEN_BELL, effect: TEXT.UPG_DEF },
    upg_range: { stat: 'baseRange', name: TEXT.RANGE, effect: TEXT.UPG_RNG }
};
const keys = [...Object.keys(shrineUpgrades), 'heal'];

export function shrineLayout() {
    const panel = { x: 45, y: 105, w: 660, h: 1124 };
    const tile = (col, row) => ({ x: 65 + col * 319, y: panel.y + 346 + row * 146, w: 301, h: 128 });
    return {
        panel,
        later: { x: 511, y: panel.y + 6, w: 174, h: 72 },
        upgradeOptions: { speed: tile(0, 0), attack: tile(1, 0), defense: tile(0, 1), range: tile(1, 1) },
        heal: { x: 65, y: panel.y + 638, w: 620, h: 104 },
        // 收起敌情不挪动确认按钮，避免快速连点时直接入层。
        enemy: { x: 65, y: panel.y + 752, w: 620, h: 84 },
        confirm: { x: 65, y: panel.y + 1000, w: 620, h: 96 }
    };
}

export function shrineKey(key) {
    return keys[Number(key) - 1];
}

export function canRest(state) {
    return state.phase === 'between_levels' && !!state.checkpoint?.atShrine;
}

export function shrineAvailable(state, choice) {
    if (choice === 'heal') return state.player.hp < state.player.maxHp;
    if (!shrineUpgrades[choice]?.stat) return false;
    return choice !== 'upg_range' || state.player.baseRange < state.maxUsefulRange;
}

// 异闻常有混编，首领未必是攻防最高的妖物。各项上限单独统计。
export function shrineEnemies(next) {
    const { monsters } = next;
    const counts = new Map();
    for (const monster of monsters) {
        const name = monster.isBoss ? `首领${monster.name}` : monster.name;
        counts.set(name, (counts.get(name) || 0) + 1);
    }
    if (counts.size === 1) {
        const enemy = monsters[0];
        return {
            group: `${next.isBoss ? '首领 · ' : ''}${enemy.name} × ${monsters.length}`,
            stats: `血 ${enemy.hp}  攻 ${enemy.attack}  防 ${enemy.defense}  射程 ${enemy.range}`
        };
    }
    const highest = stat => Math.max(...monsters.map(m => m[stat]));
    return {
        group: Array.from(counts, ([name, n]) => n > 1 ? `${name}×${n}` : name).join('、'),
        stats: `最高攻 ${highest('attack')}　最高防 ${highest('defense')}　最远射程 ${highest('range')}`
    };
}
