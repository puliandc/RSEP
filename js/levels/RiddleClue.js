// 合击取自首轮的一条实走路线。换小骰给护体，轻功和降伏只会增加，
// 原路仍能走完，才可比较这两种护体总值。换走法可能改变合击。
function guardQuestion(stats, { dice, player, power, steps }) {
    const low = stats.defense + Math.min(...dice);
    const guard = stats.defense + dice[2];
    const risk = Math.floor(power / low);
    const loss = Math.floor(power / guard);
    if (risk === loss) return null;
    const moved = steps[0].attack && steps.some(s => !s.attack);
    const when = moved ? '移步后若合击' : '若合击';
    if (risk >= player.hp) return `${when}${power}，护体${low}会倒，护体${guard}呢？`;
    if (!loss) return `${when}${power}，护体${low}损${risk}，怎样免伤？`;
    return `${when}${power}，护体${low}损${risk}，护体${guard}呢？`;
}

function distance(from, to) {
    return Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
}

function stepType(from, to) {
    return from.x === to.x || from.y === to.y ? '直走' : '斜走';
}

function rangeHint(stats, player, target) {
    return `距${target.name}${distance(player, target)}格，射程${stats.range}格`;
}

// 起点到灯只算无阻挡时的下界。实走路线可能绕墙或绕过仍有血的妖物。
function lampHint(stats, lamp, { player, dice }) {
    const cost = distance(player, lamp) + Math.abs(lamp.x - player.x) + Math.abs(lamp.y - player.y);
    const budget = stats.speed + Math.max(...dice);
    return cost > budget ? `到灯至少${cost}点轻功，本轮最多${budget}` : `不算阻挡，到灯至少${cost}点轻功`;
}

function attackHint(stats, { player, steps, monsters }, targets) {
    const first = steps[0];
    const cost = targets.reduce((sum, m) => sum + m.defense, 0);
    const count = ['一', '两', '三'][targets.length - 1];
    const enemy = targets[0];
    const price = `${count}剑要${cost}点降伏`;
    if (targets.some(m => m !== enemy)) {
        return targets.every(m => m.defense === enemy.defense)
            ? `两妖各防${enemy.defense}，${price}` : `分击两妖，${price}`;
    }
    // 同种妖物里可能有必须保留的引路人，不能光凭名字指认目标。
    const name = enemy.name;
    if (monsters.some(m => m !== enemy && m.name === name)) return `${name}不止一只，${price}`;
    if (first.attack) return enemy.hp === 1 ? `${name}余1血，${price}` : `起点能攻${name}，${price}`;
    if (distance(first, player) === 1) return `${stepType(player, first)}一格可攻${name}，${price}`;
    return targets.length === 1 ? rangeHint(stats, player, enemy) : `移步攻${name}，${price}`;
}

function nextQuestion(stats, { steps, player, power, dice }, targets) {
    const moves = steps.filter(s => !s.attack);
    const last = steps[steps.length - 1];
    if (targets.length && !last.attack) {
        const from = moves[moves.length - 2] || player;
        if (distance(from, last) === 1) return `剑后还想${stepType(from, last)}一格，要留几点轻功？`;
        if (moves.length > 1) return '轻功可以分开用，出剑前要留几点？';
        if (!power) return '剑后挪到哪儿，能避开这轮合击？';
    }
    if (targets.length > 1 && steps.slice(1, -1).some(s => !s.attack)) return '两次出剑之间，能换个站位吗？';
    if (power) return `若合击${power}，护体${stats.defense + Math.min(...dice)}会损多少？`;
    if (!targets.length) return '若暂不出剑，哪格能避开合击？';
    if (targets.some(m => m !== targets[0])) return `射程${stats.range}格，哪格能同时打到两妖？`;
    if (moves.length) return `射程${stats.range}格，哪格能出剑又避开合击？`;
    return `基础降伏${stats.attack}，最小骰够出剑吗？`;
}

export function openingClue(stats, lamp, turn) {
    const { steps, player, monsters, power, dice } = turn;
    const targets = steps.filter(s => s.attack).map(s => monsters.find(m => m.id === s.attack));
    if (power && steps.length === 1 && (targets.length || !lamp)) {
        const low = stats.defense + Math.min(...dice);
        const risk = Math.floor(power / low);
        const action = targets.length ? '出剑后' : '移步后';
        const hint = `若${action}合击${power}，现有道行${player.hp}`;
        if (risk >= player.hp) return { hint, reason: `护体${low}会倒，至少要多少才能活？` };
        if (!risk) return { hint, reason: '护体用最小骰也能免伤吗？' };
        return { hint, reason: `护体${low}会损几道行，还剩多少？` };
    }
    const hint = targets.length ? attackHint(stats, turn, targets)
        : lamp ? lampHint(stats, lamp, turn) : rangeHint(stats, player, monsters[0]);
    return { hint, reason: guardQuestion(stats, turn) || nextQuestion(stats, turn, targets) };
}
