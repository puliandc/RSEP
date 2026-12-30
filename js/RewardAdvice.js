import { TurnSystem } from './TurnSystem.js';
import { diceAdvice } from './DiceAdvice.js';
import { sigilEffect } from './CaseSigils.js';

// 只看原地不斩妖的这次反击。复活后妖物会重新移动，不能复用倒下时的合击。
function guardAtRest(rules, hp) {
    const { player, sigils } = rules.state;
    const { totalAttack } = rules.calculateThreatPreview();
    const minimum = Math.floor(totalAttack / hp) + 1;
    const onSeal = sigils?.some(tile => tile.x === player.x && tile.y === player.y);
    return { minimum, need: minimum - player.baseDefense, onSeal };
}

function guardText({ minimum, need, onSeal }, savedDie) {
    const condition = `原地不斩妖，护体须达${minimum}`;
    if (savedDie?.value >= need) return condition + `，${savedDie.value}点金骰够`;
    if (onSeal) return condition + '（计入地印）';
    return condition + (need > 6 ? '，单骰不够' : `（骰面≥${need}）`);
}

function reviveAdvice(state) {
    // 倒下的妖物仍保留在本层列表中。战绩里的斩妖数则包含之前各层。
    const alive = state.monsters.filter(monster => monster.hp > 0);
    const slain = state.monsters.length - alive.length;
    const hp = alive.reduce((total, monster) => total + monster.hp, 0);
    const remaining = alive.length === 1
        ? `${monsterName(alive[0])}余${hp}点血`
        : `余${alive.length}只共${hp}点血`;
    const guard = guardAtRest(state.turnSystem || new TurnSystem(state), state.reviveHp);
    const hopeless = Boolean(state.canRevive && guard.need > 6 && cannotSurviveRevival(state));
    // 需要 5、6 点或更多时先说明守位风险。上轮用过的金骰不会跟来，只看刚凝留的。
    const difficult = guard.need >= 5;
    const risky = difficult && !(state.savedDie?.value >= guard.need);
    const entry = state.checkpoint?.hp;
    const free = entry ? `免费重试${entry}道行` : '免费重试本层';
    return {
        title: '复活 · 本局一次',
        line1: `完整观看广告后原地恢复至${state.reviveHp}点道行，开新回合`,
        line2: hopeless ? '原地复活，即使三骰全6仍会倒下'
            : difficult ? guardText(guard, state.savedDie) : `本层已斩${slain}只，${remaining}`,
        detail: hopeless ? '免费重试本层，保留复活机会'
            : '复活保留战场，' + free + (state.canRecoverAtShrine ? '或退强化回满' : ''),
        hopeless,
        highlight: Boolean(state.canRevive && !hopeless && !risky
            && (slain > 0 || (!state.canRecoverAtShrine && state.reviveHp > entry)))
    };
}

function monsterName(monster) {
    const name = monster.name || '妖物';
    return name.length <= 4 ? name : '该妖物';
}

function chooseTarget(state, inRange, attack) {
    const alive = state.monsters.filter(monster => monster.hp > 0);
    const inspected = alive.find(monster => monster.id === state.ui.inspectedMonsterId);
    if (inspected) return inspected;
    // 先考虑能直接碰到的敌人。优先已有骰能破防的目标，否则选差距最小者。
    const candidates = inRange.length ? inRange : alive;
    const gap = monster => Math.max(0, monster.defense - attack);
    return candidates.reduce((best, monster) => !best || gap(monster) < gap(best) ? monster : best, null);
}

function freeSkill(state, rules) {
    const { player } = state;
    if (!rules.classSystem.isSkillAvailable()) return '';
    if (player.class === 'geomancer') return '风水术';
    if (player.class === 'xingtianWarrior' && player.hp === 1) return '干戚之舞';
    return '';
}

function percentText(chance) {
    // 三骰需 2 时不可四舍五入成必得。
    const percent = chance > 99.5 ? chance.toFixed(1) : Math.round(chance);
    return `约${percent}%`;
}

function chanceText(required, count) {
    return percentText(100 * (1 - ((required - 1) / 6) ** count));
}

function rollChance(required, count) {
    return `至少1颗≥${required}点${chanceText(required, count)}`;
}

function thresholdText(target, required, count, gold) {
    const name = monsterName(target);
    if (required <= 0) return `${name}防${target.defense}，基础降伏已够`;
    if (gold?.value >= required) return `${name}防${target.defense}，金骰配降伏已够破防`;
    if (required === 1) return `${name}防${target.defense}，任一颗骰配降伏都够`;
    if (required > 6) return `${name}破防需${required}点骰，重投达标率0%`;
    return `${name}破防，${rollChance(required, count)}`;
}

function allLandingsFatal(rules, speed, guard) {
    const { player, sigils } = rules.state;
    // 护体印中只有秤印受余点影响，假设两项恰好用尽，给足它的上限。
    // 其他印按收剑前的地形、道行和斩后敌群计算，下轮加成不能挡住本轮伤害。
    const preview = sigils?.length && {
        ...rules.state, turn: { footworkRemaining: 0, subjugationRemaining: 0, subjugationTotal: 0 }
    };
    const tiles = [player, ...rules.findReachableTiles(speed)];
    return tiles.every(tile => {
        const extra = preview ? sigilEffect(preview, tile)?.guard || 0 : 0;
        return rules.calculateThreatPreview(guard + extra, tile).predictedDamage >= player.hp;
    });
}

// 主卷中单纯打伤不会改变占位或反击。把同一妖的几剑并在最后一剑的位置，
// 斩后再用剩下的轻功找退路或下一只。斩掉同一批妖的余降伏相同，只需保留最多余步。
function canFightOut(rules, speed, power, guard, goldGap) {
    const { player, grid } = rules.state;
    const best = new Map();
    function visit(board, start, steps, attack, slain) {
        const { monsters } = board.state;
        for (const tile of [start, ...board.findReachableTiles(steps, start)]) {
            const left = tile === start ? steps : steps - tile.cost;
            const key = (slain * grid.rows + tile.y) * grid.cols + tile.x;
            const previous = best.get(key);
            if (previous >= left) continue;
            // 先按满骰走攻。轻功或降伏的余点能抵掉金骰与 6 的差额，才可用满骰护体。
            // 同一格若有更短走法刚好省出差额，金骰可以从护体改配轻功，须重算一次。
            if (previous === undefined || (previous < goldGap && left >= goldGap && attack < goldGap)) {
                const defense = left < goldGap && attack < goldGap ? guard - goldGap : guard;
                if (board.calculateThreatPreview(defense, tile).predictedDamage < player.hp) return true;
            }
            best.set(key, left);
            for (const target of board.getMonstersInRange(tile)) {
                const cost = target.hp * target.defense;
                if (cost > attack) continue;
                const after = monsters.map(m => m === target ? { ...m, hp: 0 } : m);
                const next = new TurnSystem({ ...board.state, monsters: after });
                if (visit(next, tile, left, attack - cost, slain | (1 << monsters.indexOf(target)))) return true;
            }
        }
        return false;
    }
    return visit(rules, player, speed, power, 0);
}

// 取当前最大骰或重投上限，同时放宽三个槽。符箓、地印等仍按不限出剑距离估算。
function cannotSurvive(state, rules, attack, ceiling, checkReach = false) {
    const { player, turnBonus } = state;
    const enemies = state.monsters.filter(m => m.hp > 0);
    // 现有主卷和异闻至多四妖，最多 16 种存活组合。超出时不下必倒结论。
    if (enemies.length > 4) return false;
    const guard = player.baseDefense + ceiling;
    const speed = player.baseSpeed + (turnBonus?.speed || 0) + ceiling;
    if (checkReach && state.monsters.length <= 4 && enemies.some(m => m.hp * m.defense <= attack + ceiling)) {
        const gold = player.class === 'swordMaster' && state.energyDice.find(die => die.isSaved);
        const goldGap = gold ? Math.max(0, ceiling - gold.value) : 0;
        return !canFightOut(rules, speed, attack + ceiling, guard, goldGap);
    }
    const groups = [{ monsters: state.monsters, power: attack + ceiling }];
    for (const target of enemies) {
        const cost = target.hp * target.defense;
        for (let i = groups.length - 1; i >= 0; i--) {
            const { monsters, power } = groups[i];
            if (cost > power) continue;
            // 落款印会检查本层是否斩过妖，保留零血记录。
            const after = monsters.map(m => m === target ? { ...m, hp: 0 } : m);
            groups.push({ monsters: after, power: power - cost });
        }
    }
    // 某种组合即使全员命中也打不倒，就不用寻路。斩后先放开空格，再给足整轮轻功。
    const total = ({ monsters }) => monsters.reduce((sum, m) => sum + (m.hp > 0 ? m.attack : 0), 0);
    if (groups.some(group => total(group) < guard * player.hp)) return false;
    return groups.every(({ monsters }) => {
        const battle = monsters === state.monsters ? rules : new TurnSystem({ ...state, monsters });
        return allLandingsFatal(battle, speed, guard);
    });
}

// 复活会开新回合，只有上次收剑留下的地印能带入。将金骰、普通骰和秘术重投都放宽到6，
// 也不限制符箓的射程和次数。即便如此仍无生路，才阻止这次观看。
function cannotSurviveRevival(state) {
    const player = { ...state.player, hp: state.reviveHp };
    const turnBonus = state.sigilAtEnd?.next;
    const revived = { ...state, player, turnBonus };
    return cannotSurvive(revived, new TurnSystem(revived), player.baseAttack + (turnBonus?.attack || 0), 6);
}

function locationText(player, tile) {
    const dx = tile.x - player.x;
    const dy = tile.y - player.y;
    const x = dx ? (dx < 0 ? '左' : '右') + Math.abs(dx) : '';
    const y = dy ? (dy < 0 ? '上' : '下') + Math.abs(dy) : '';
    return x || y ? '点' + x + y + '格' : '原地';
}

// 至少一枚达高门槛，同时另一枚达低门槛。先减去全低，再扣唯一大骰被迫兼顾两槽的情况。
function pairChance(high, low, gold) {
    const count = gold ? 2 : 3;
    if (gold?.value >= low) {
        const missing = gold.value >= high ? low : high;
        return 1 - ((missing - 1) / 6) ** count;
    }
    const alone = count * (7 - high) / 6 * ((low - 1) / 6) ** (count - 1);
    return 1 - ((high - 1) / 6) ** count - alone;
}

// 无地印、即使满骰也不能斩掉任何一妖，才可只凭走位与护体证明当前手牌必倒。
// 只报某个可行落点的两槽达标率，不把达标说成自动躲过反击或整层胜率。
function pairedEscape(rules, attack, gold) {
    const { player, energyDice, monsters, caseId, turnBonus, sigils, checkpoint } = rules.state;
    if (caseId || turnBonus || sigils?.length || energyDice.length !== 3
        || monsters.some(m => m.hp > 0 && attack + 6 >= m.hp * m.defense)) return null;
    const [largest, second] = energyDice.map(d => d.value).sort((a, b) => b - a);
    let best = null;
    for (const tile of [player, ...rules.findReachableTiles(player.baseSpeed + 6)]) {
        const incoming = rules.calculateThreatPreview(1, tile).totalAttack;
        const move = Math.max(1, (tile.cost || 0) - player.baseSpeed);
        const guard = Math.max(1, Math.floor(incoming / player.hp) + 1 - player.baseDefense);
        if (guard > 6) continue;
        const high = Math.max(move, guard);
        const low = Math.min(move, guard);
        if (largest >= high && second >= low) return null;
        const chance = pairChance(high, low, gold);
        if (!best || chance > best.chance) best = { tile, move, guard, chance };
    }
    if (!best) return null;
    const recovery = checkpoint?.upgraded && checkpoint.hp < player.maxHp;
    const fallback = recovery && !gold ? '可退强化回春' : '免费重试';
    return {
        line: `${locationText(player, best.tile)}，轻功骰≥${best.move}，护体骰≥${best.guard}`,
        tip: `${gold ? '' : '重投'}${percentText(100 * best.chance)}达标，败后${fallback}`
    };
}

// 只在打开重投弹窗时比较。若必须出剑或撤步才能免伤，不把进攻位说成安全落点。
function freeLanding(rules, showLoss, count) {
    const plan = rules.diceComparison || diceAdvice(rules);
    if (!plan.primaryIntent) return null;
    const strike = plan.primaryStrike;
    if (strike?.trade) return { line: '原地收剑免伤，妖物也不会动', tip: '可试配进攻，攻后损1道行' };
    if (strike?.retreat && !strike.afterLoss) {
        return { line: '现骰可免伤出剑', tip: `试配进攻，出剑后留${strike.retreat.cost}轻功撤步` };
    }
    if (strike?.tier === 2 && !strike.afterLoss && plan.primaryLoss > 0) {
        return { line: '现骰可斩妖免伤', tip: '试配后点金框，记得出剑' };
    }
    if (plan.primaryLoss && !showLoss) return null;
    const { player } = rules.state;
    const tile = plan.primaryLanding || player;
    const at = locationText(player, tile);
    const value = slot => plan.dice[plan.recommended.indexOf(slot)]?.value || '空';
    // 任一颗低骰都能走到，余下骰子才能任选一颗护体。先走后打已有安全解时保留现骰。
    if (plan.primaryLoss > 0 && !rules.state.sigils?.length && plan.dice.length === 3
        && (plan.primaryLanding?.cost || 0) <= player.baseSpeed + 1
        && plan.primaryStrike?.afterLoss !== 0 && plan.strike?.afterLoss !== 0) {
        const hit = rules.calculateThreatPreview(null, tile).totalAttack;
        const need = hit + 1 - player.baseDefense;
        if (need <= 6 && need > Math.max(...plan.dice.map(d => d.value))) {
            return {
                line: `护体配${value('goldenBell')}，${at}损${plan.primaryLoss}点`,
                tip: `免伤护体骰≥${need}，重投${chanceText(need, count)}`,
                improve: true
            };
        }
    }
    return {
        line: '现骰不出剑，' + at + (plan.primaryLoss ? '损' + plan.primaryLoss + '道行' : '免伤'),
        tip: '轻功' + value('footwork') + '、护体' + value('goldenBell') + (plan.dice.length < 3 ? '，留符骰' : '')
    };
}

// 原目标的破防概率仍可比较。只有试配确实能在攻后免伤时，才把另一条走法列在旁边。
function freeStrike(rules) {
    const current = rules.diceComparison;
    const shown = rules.shownStrike;
    const plan = current || (shown ? null : diceAdvice(rules));
    const safe = shot => shot?.afterLoss === 0 && !shot.trade && !shot.stop;
    const selected = plan?.showingAlternate ? plan.strike : plan?.primaryStrike;
    let strike = shown || selected;
    let action = current || shown ? '现骰' : '试配';
    if (!safe(strike)) {
        strike = plan?.showingAlternate ? plan.primaryStrike : plan?.strike;
        if (!safe(strike)) return '';
        action = !current ? '配两次' : current.showingAlternate ? '换回' : '换配';
    }
    // 手改过金框，原配仍有效，但必须明确指出应重新选哪一格。
    const reselect = current && !shown && strike === selected;
    const at = `${strike.tile.y + 1}行${strike.tile.x + 1}列`;
    const prefix = rules.state.energyDice.some(die => die.assignedTo === 'range') ? '留符骰，' : '';
    const target = monsterName(strike.monster);
    const hit = `攻${target}${strike.hits}剑`;
    if (strike.beforeMove) return prefix + (reselect ? hit + '退' + at : action + '先' + hit + '再退') + '免伤';
    if (strike.retreat && !strike.tile.cost) return prefix + (reselect ? '原地' : action + '先') + hit + '再退免伤';
    if (strike.retreat) return prefix + (reselect ? at + hit + '退' : action + '走' + hit + '再退') + '免伤';
    const move = !strike.tile.cost ? '原地' : !current && strike === plan?.strike ? '走' : '走金框';
    const landing = reselect ? (strike.tile.cost ? '点' + at : '原地') : action + move;
    const attack = strike.tier === 2 ? `${strike.hits}剑斩${target}` : hit;
    return prefix + landing + attack + '免伤';
}

// 最大骰够破防也够挡合击，不能当成同时配了两槽。只给出一种站定解，仍可斩妖或撤步。
function sharedDieAdvice(rules, guard, best, directNeed) {
    const dice = rules.state.energyDice.filter(die => die.assignedTo !== 'range');
    const cover = dice.filter(die => die.value >= guard.need);
    if (cover.length >= 2) return '';
    const attack = freeStrike(rules);
    if (attack) return attack;
    if (!cover.length) return `可撤符骰，${best}点配护体保命`;
    const other = directNeed && dice.find(die => die !== cover[0] && die.value >= directNeed);
    const defense = `${cover[0].value}点配护体`;
    return other ? `${defense}，${other.value}点够破防` : defense + '，原地不攻可活';
}

function rerollAdvice(state) {
    const rules = state.turnSystem || new TurnSystem(state);
    const gold = state.energyDice.find(die => die.isSaved);
    const count = gold ? 2 : 3;
    const best = Math.max(0, ...state.energyDice.map(die => die.value));
    const { player } = state;
    const inRange = rules.getMonstersInRange();
    const attack = player.baseAttack + (state.turnBonus?.attack || 0);
    const target = chooseTarget(state, inRange, attack + best);
    const required = target ? target.defense - attack : 0;
    const skill = freeSkill(state, rules);
    const guard = guardAtRest(rules, player.hp);
    const danger = guard.need > best;
    const checkReach = player.hp === 1 && !state.caseId && !state.turnBonus && !state.sigils?.length
        && !rules.canAssignTo('range') && state.turn.range === player.baseRange;
    const hopeless = guard.need > 6 && state.canReroll && cannotSurvive(state, rules, attack, 6, checkReach);
    // 有机会靠现有骰面走位或击杀脱险时，先提醒尝试。未证明必倒不代表一定有解。
    const rescue = danger && !guard.onSeal && guard.need <= 6 && !skill && state.canReroll
        && cannotSurvive(state, rules, attack, best);
    const escape = danger && !skill && state.canReroll && !rescue && !hopeless && pairedEscape(rules, attack, gold);
    // 重投清空射程槽。当前需要射程骰才能碰到的妖物，不作为推荐观看的依据。
    const direct = inRange.includes(target);
    const reachable = direct
        && Math.max(Math.abs(target.x - player.x), Math.abs(target.y - player.y)) <= player.baseRange + (state.turnBonus?.range || 0);
    const free = !inRange.length && state.canReroll && !rescue && !hopeless && !escape
        && freeLanding(rules, !danger && !skill, count);
    const improveAttack = !danger && reachable && !skill && best > 0 && best < required && required <= 6;
    const strike = improveAttack && state.canReroll && freeStrike(rules);
    const shared = !danger && !skill && !free && required > 0 && best >= required
        && state.canReroll && sharedDieAdvice(rules, guard, best, direct ? required : null);

    let tip;
    if (hopeless) tip = '战败后可免费重试本层';
    else if (!target) tip = '无需重投，可前往阶梯';
    else if (escape) tip = escape.tip;
    else if (free) tip = free.tip;
    else if (skill) tip = `可先用${skill}免费重投`;
    else if (danger && guard.onSeal) tip = '先试配护体，留意地印加成';
    else if (rescue) tip = '重投' + rollChance(guard.need, count);
    else if (danger) tip = '先试走位或斩妖减轻合击';
    else if (required <= 0) tip = '无需重投，高点可留给护体';
    else if (required > 6) tip = '单骰最多6点，不建议重投';
    else if (shared) tip = shared;
    else if (best >= required) tip = `${best}点可配降伏，${reachable ? '无需重投' : '另需走位'}`;
    else if (!reachable) tip = '还需调整射程或站位';
    else if (strike) tip = strike;
    else tip = `现有最高${best}点，重投仍可能落空`;

    let line2;
    if (hopeless) line2 = '普通骰全6，收剑仍会倒下';
    else if (escape) line2 = escape.line;
    else if (free) line2 = free.line;
    else if (danger || shared) line2 = guardText(guard);
    else if (target) line2 = thresholdText(target, required, count, gold);
    else line2 = '妖物已清，可把高点骰配给轻功';
    return {
        title: '重投 · 本层一次',
        line1: `完整观看广告后重投${count}颗普通骰，清空配骰`,
        line2,
        detail: (gold ? `保留${gold.value}点金骰，` : '') + tip,
        hopeless,
        highlight: Boolean(state.canReroll && !hopeless && !strike && (rescue || escape || improveAttack || free?.improve))
    };
}

export function rewardAdvice(state, kind) {
    if (kind === 'revive') return reviveAdvice(state);
    if (kind === 'reroll') return rerollAdvice(state);
    return null;
}
