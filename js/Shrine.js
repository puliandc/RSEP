import { GameConfig } from './GameConfig.js';
import { TurnSystem } from './TurnSystem.js';

const { TEXT } = GameConfig;
export const shrineUpgrades = {
    upg_speed: ['baseSpeed', TEXT.UPG_SPEED],
    upg_attack: ['baseAttack', TEXT.UPG_ATK],
    upg_defense: ['baseDefense', TEXT.UPG_DEF],
    upg_range: ['baseRange', TEXT.UPG_RNG]
};
const keys = [...Object.keys(shrineUpgrades), 'heal'];

export function shrineLayout() {
    const panel = { x: 45, y: 105, w: 660, h: 1124 };
    const tile = (col, row) => ({ x: 63 + col * 322, y: panel.y + 418 + row * 135, w: 302, h: 118 });
    return {
        panel,
        later: { x: 293, y: panel.y + 4, w: 174, h: 80 },
        upgradeOptions: { speed: tile(0, 0), attack: tile(1, 0), defense: tile(0, 1), range: tile(1, 1) },
        heal: { x: 63, y: panel.y + 688, w: 624, h: 108 },
        confirm: { x: 90, y: panel.y + 964, w: 570, h: 118 }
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
    if (!Array.isArray(shrineUpgrades[choice])) return false;
    return choice !== 'upg_range' || state.player.baseRange < state.maxUsefulRange;
}

// 首祠四门派起点完全相同。把门槛放在第二层的一条实走路线上，之后再比较同一颗骰子。
const firstHints = {
    upg_speed: '轻功配 2，向上走两格避开一路合击',
    upg_attack: '向上走两格，降伏配 4 可连斩两剑',
    upg_defense: '轻功配 3 往上两格，护体配 4 免伤',
    heal: '道行回满，向上两格可少挨一次攻击'
};

function firstRange(state, next) {
    return !state.caseId && next.id === 2 && state.player.baseRange === 2;
}

export function shrineRangeLabel(state, next) {
    const { player, maxUsefulRange } = state;
    if (player.baseRange >= maxUsefulRange) return `最远相距 ${maxUsefulRange} 格`;
    if (player.class === 'maoshanDaoist' && player.baseRange + 1 === maxUsefulRange) return '升满后本局符箓停用';
    const target = gateTarget(state, next);
    if (target) return `起点可瞄准${target.name}`;
    return firstRange(state, next) ? '上移一格可瞄准飞头' : '隔墙仍不可出剑';
}

function newTargetsText(added, monsters, start) {
    const [enemy] = added;
    if (added.length === 1) {
        const repeated = monsters.some(m => m !== enemy && m.hp > 0 && m.name === enemy.name);
        const side = (enemy.x < start.x ? '左' : enemy.x > start.x ? '右' : '')
            + (enemy.y < start.y ? '上' : enemy.y > start.y ? '下' : '');
        return `起点可多瞄准${repeated ? side : ''}${enemy.name}，需降伏${enemy.defense}`;
    }
    if (added.every(m => m.name === enemy.name)) return `起点可多瞄准${added.length}只${enemy.name}`;
    return '起点多瞄准' + added.map(m => m.name).join('、');
}

// 只比较下层静态摆位与基础射程。按钮和选中后的说明复用同一次预演。
const rangeHints = new WeakMap();
function compareRange(next, base) {
    const cached = rangeHints.get(next);
    if (cached?.base === base) return cached;
    const { playerStart: player, gridSize: grid, monsters, walls } = next;
    const turn = { range: base };
    const preview = new TurnSystem({ player, grid, monsters, walls, turn });
    const targets = (tile, range) => {
        turn.range = range;
        return preview.getMonstersInRange(tile);
    };
    const before = targets(player, base);
    const added = targets(player, base + 1).filter(m => !before.includes(m));
    const text = added.length ? newTargetsText(added, monsters, player)
        : noNewTargetText(preview, targets, before, base);
    const result = { base, text, target: !before.length && added.length === 1 ? added[0] : null };
    rangeHints.set(next, result);
    return result;
}

function noNewTargetText(preview, targets, before, base) {
    const { player, monsters } = preview.state;
    const remaining = monsters.filter(m => m.hp > 0).length - before.length;
    if (!remaining) return '起点无新增，原本就能瞄准所有妖物';
    // 只举直走一格、确实依赖强化且原地瞄不到的例子，不承诺落点安全。
    for (const tile of preview.findReachableTiles(2)) {
        const old = targets(tile, base);
        const target = targets(tile, base + 1).find(m => !before.includes(m) && !old.includes(m));
        if (!target) continue;
        const dir = tile.x < player.x ? '左' : tile.x > player.x ? '右' : tile.y < player.y ? '上' : '下';
        return `起点无新增，向${dir}1格可瞄准${target.name}`;
    }
    // 在预演副本去掉石壁，仅统计距离已够、确实因遮挡而不能瞄准的妖物。
    preview.state.walls = [];
    const blocked = targets(player, base + 1).length - before.length;
    const far = remaining - blocked;
    if (!blocked) return `起点无新增，仍有${far}只超出射程`;
    if (!far) return `起点无新增，石壁挡住了${blocked}只妖物`;
    return `起点无新增，${blocked}只被挡，${far}只太远`;
}

function gateTarget(state, next) {
    if (state.caseId || state.fixedBattle || next.id !== 11 || state.player.baseRange !== 2) return null;
    return compareRange(next, state.player.baseRange).target;
}

function rangeHint(state, next) {
    const base = state.player.baseRange;
    if (base >= state.maxUsefulRange) return '请改选其他项，隔墙仍不能出剑';
    if (firstRange(state, next)) return '起点无新增，上1格合击10，2格5';
    const target = gateTarget(state, next);
    if (target) return `起点攻${target.name}需降伏${target.defense}，留步防反击`;
    return compareRange(next, base).text;
}

function attackHint(base, enemy) {
    // 先看能否用更小的骰子破甲；已够时，取能实际多斩的一剑，不把溢出伤害计入。
    const hits = Math.floor((base + 1) / enemy.defense) + 1;
    const die = hits * enemy.defense - base - 1;
    if (hits <= enemy.hp && die <= 6) {
        if (hits === 1) return `破${enemy.name}的防，降伏骰从${die + 1}点降至${die}点`;
        return `降伏配${die}，对${enemy.name}可出${hits - 1}→${hits}剑`;
    }
    if (hits > enemy.hp) return `降伏配1已够斩${enemy.name}，可考虑别项`;
    return `${enemy.name}防${enemy.defense}，连斩还需再强化`;
}

function guardHint(base, monster, monsters) {
    const need = monster.attack - base;
    if (need > 0 && need <= 6) return `护体配${need}，挨${monster.name}一击从损1到免伤`;
    const total = monsters.reduce((sum, m) => sum + m.attack, 0);
    for (let die = 6; die >= 1; die--) {
        const before = Math.floor(total / (base + die));
        const after = Math.floor(total / (base + die + 1));
        if (after < before) return `若合击${total}，护体配${die}损${before}→${after}`;
    }
    return `单妖攻${monster.attack}，护体高过合击才免伤`;
}

// 仅给主卷前期、还在按降伏→护体→降伏成长的玩家举例。绝不自动替玩家强化。
function earlyChoice(state, armor, attacker) {
    const { player: p } = state;
    if (state.caseId || p.hp !== 3 || p.baseSpeed !== 1 || p.baseRange !== 2) return null;
    if (p.baseAttack === 2 && p.baseDefense === 1) {
        return `升护体，配${attacker.attack - p.baseDefense}可挡一只${attacker.name}`;
    }
    if (p.baseAttack !== p.baseDefense || p.baseAttack > 2) return null;
    const die = armor.defense - p.baseAttack - 1;
    // 中途回春后也可能保持这组基础值。基础降伏已足够时，改为比较同一点数能打几剑。
    if (die < 1 || die > 6) return attackHint(p.baseAttack, armor);
    return `升降伏，配${die}就能破${armor.name}的防`;
}

export function shrineHint(state, next, armor, attacker) {
    const { player: p, ui: { shrineChoice: choice } } = state;
    if (!state.caseId && next.id === 2) {
        if (firstHints[choice]) return firstHints[choice];
        if (!choice && p.hp === 3 && p.baseAttack === 1) return '可升降伏，配4点够出两剑';
    }
    if (!choice) {
        const example = earlyChoice(state, armor, attacker);
        if (example) return example;
    }
    if (choice === 'upg_attack') return attackHint(p.baseAttack, armor);
    if (choice === 'upg_defense') return guardHint(p.baseDefense, attacker, next.monsters);
    if (choice === 'upg_speed') {
        const die = p.baseSpeed % 2 ? 2 : 1;
        const steps = Math.floor((p.baseSpeed + die) / 2);
        return `轻功配${die}，直走从${steps}步增至${steps + 1}步`;
    }
    if (choice === 'upg_range') return rangeHint(state, next);
    if (p.hp <= 2) return choice === 'heal' ? '回满道行，保留以前的强化' : `仅剩${p.hp}点道行，可选回春保命`;
    if (attacker.attack - p.baseDefense === 6) {
        return choice === 'heal'
            ? `若被${attacker.name}击中，护体配6仍损1`
            : `强化护体后，配6就能挡一只${attacker.name}`;
    }
    if (choice === 'heal') return '回满道行，保留以前的强化';
    return '先选一项，看同一颗骰子能多做什么';
}
