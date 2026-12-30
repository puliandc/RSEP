function guard(points) {
    return { guard: points, next: null, text: `护体+${points}` };
}

const labels = { speed: '轻功', attack: '降伏', range: '射程' };

function prepare(stat, points) {
    const next = { speed: 0, attack: 0, range: 0 };
    next[stat] = points;
    return { guard: 0, next, text: `下回合${labels[stat]}+${points}` };
}

function mirrorDice(state) {
    const defense = state.energyDice.find(die => die.assignedTo === 'goldenBell')?.value;
    const attack = state.energyDice.find(die => die.assignedTo === 'subjugation')?.value;
    return { defense, attack };
}

function closestEnemy({ state, position }) {
    let distance = Infinity;
    for (const m of state.monsters) {
        if (m.hp <= 0) continue;
        distance = Math.min(distance, Math.max(Math.abs(m.x - position.x), Math.abs(m.y - position.y)));
    }
    return distance;
}

function hasKill(state) {
    return state.monsters.some(m => m.hp <= 0);
}

// 每地四案共用一条规则。判定只看收剑那一刻，不计途经的格子。
const regions = [
    {
        rule: {
            name: '系舟印', label: '舟', color: '#ffda8c',
            tip: '停在舟印上收剑，护体+1',
            detail: ['停在任一舟印上收剑，护体加1。', '只挡这次合击，途中经过不算。']
        },
        effect: () => guard(1)
    },
    {
        rule: {
            name: '纸鸢印', usesDice: true, label: '鸢', color: '#f1e4b3',
            tip: '鸢印余轻功至少2，下回合射程+1',
            detail: ['在鸢印上收剑，留足2点轻功。', '下回合射程加1，石壁仍挡视线。']
        },
        effect: ({ steps }) => steps >= 2 ? prepare('range', 1) : null,
        explain: ({ steps }) => steps < 2 ? `鸢印余轻功${steps}，还差${2 - steps}点` : `鸢印余轻功${steps}，已留足2点`
    },
    {
        rule: {
            name: '暮钟印', usesDice: true, label: '钟', color: '#ffc485',
            tip: '钟印下轮降伏，未出剑+2，用尽+1',
            detail: ['在钟印收剑，未出剑则下轮降伏+2。', '出剑后恰好用尽降伏，下轮降伏+1。']
        },
        effect: ({ struck, attack }) => {
            if (!struck) return prepare('attack', 2);
            return attack === 0 ? prepare('attack', 1) : null;
        },
        explain: ({ struck, attack }) => {
            if (!struck) return '钟印 · 本回合还未出剑';
            return attack ? `钟印余降伏${attack}，用尽则下轮降伏+1` : '钟印 · 出剑恰好用尽降伏';
        }
    },
    {
        rule: {
            name: '驿马印', usesDice: true, label: '马', color: '#ffcda5',
            tip: '马印余轻功不足2，下回合轻功+2',
            detail: ['在马印上收剑，轻功只剩0或1。', '下回合轻功加2，够直走一格。']
        },
        effect: ({ steps }) => steps < 2 ? prepare('speed', 2) : null,
        explain: ({ steps }) => `马印余轻功${steps}，只留0或1点才生效`
    },
    {
        rule: {
            name: '盐秤印', usesDice: true, label: '秤', color: '#ded6ff',
            tip: '秤印余轻功与余降伏相差≤1，护体+2',
            detail: ['在秤印上收剑，比较轻功和降伏余点。', '相同或只差1点，本次护体加2。']
        },
        effect: ({ steps, attack }) => Math.abs(steps - attack) <= 1 ? guard(2) : null,
        explain: ({ steps, attack }) => `秤印余轻功${steps}、降伏${attack}，相差须≤1`
    },
    {
        rule: {
            name: '红袖印', label: '袖', color: '#ffb0aa',
            tip: '袖印本回合出过剑，下回合射程+1',
            detail: ['本回合出剑后，在袖印上收剑。', '下回合射程加1，不必击杀妖物。']
        },
        effect: ({ struck }) => struck ? prepare('range', 1) : null
    },
    {
        rule: {
            name: '杏仁印', label: '杏', color: '#f4e18a',
            tip: '杏印护体+1，道行不超一半改为+2',
            detail: ['停在杏印上收剑，本次护体加1。', '道行只剩一半或更低，改为加2。']
        },
        effect: ({ state }) => guard(state.player.hp * 2 <= state.player.maxHp ? 2 : 1)
    },
    {
        rule: {
            name: '典当印', usesDice: true, label: '当', color: '#cded9c',
            tip: '当印余降伏至少2，下回合轻功+2',
            detail: ['在当印上收剑，留足2点降伏。', '下回合轻功加2，不另扣降伏。']
        },
        effect: ({ attack }) => attack >= 2 ? prepare('speed', 2) : null,
        explain: ({ attack }) => attack < 2 ? `当印余降伏${attack}，还差${2 - attack}点` : `当印余降伏${attack}，已留足2点`
    },
    {
        rule: {
            name: '明镜印', usesDice: true, label: '镜', color: '#becfff',
            tip: '镜印护体骰大于降伏骰，下回合降伏+1',
            detail: ['在镜印上收剑，护体骰大于降伏骰。', '两槽都得有骰，下回合降伏加1。']
        },
        effect: ({ state }) => {
            const { defense, attack } = mirrorDice(state);
            return defense && attack && defense > attack ? prepare('attack', 1) : null;
        },
        explain: ({ state }) => {
            const { defense, attack } = mirrorDice(state);
            if (!defense || !attack) return '镜印须同时配护体骰和降伏骰';
            if (defense > attack) return `镜印 · 护体骰${defense}大于降伏骰${attack}`;
            if (attack === 6) return '镜印 · 降伏骰6，护体骰无法超过';
            return `镜印护体骰${defense}，还差${attack + 1 - defense}点超过降伏骰${attack}`;
        }
    },
    {
        rule: {
            name: '避雪印', label: '雪', color: '#dce9ff',
            tip: '雪印贴墙护体+1，离墙下回合轻功+2',
            detail: ['在雪印收剑，上下左右有墙则护体加1。', '四面无墙，改为下回合轻功加2。']
        },
        effect: ({ state, position }) => {
            const sheltered = state.walls.some(wall =>
                Math.abs(wall.x - position.x) + Math.abs(wall.y - position.y) === 1);
            return sheltered ? guard(1) : prepare('speed', 2);
        }
    },
    {
        rule: {
            name: '回潮印', label: '潮', color: '#a9d6ff',
            tip: '潮印紧邻妖物护体+2，距两格+1',
            detail: ['潮印收剑看最近活妖，斜向、隔墙都算。', '相邻护体+2，距两格+1，不叠加。']
        },
        effect: context => {
            const distance = closestEnemy(context);
            if (distance === 1) return guard(2);
            return distance === 2 ? guard(1) : null;
        },
        explain: context => {
            const distance = closestEnemy(context);
            return distance <= 2 ? `潮印 · 最近活妖距${distance}格，斜向也算` : '潮印 · 两格内没有活妖';
        }
    },
    {
        rule: {
            name: '落款印', label: '款', color: '#ffbca1',
            tip: '款印未斩妖护体+1，斩后下轮降伏+1',
            detail: ['在款印上收剑，本层未斩妖则护体加1。', '本层已斩过妖，改为下回合降伏加1。']
        },
        effect: ({ state }) => hasKill(state) ? prepare('attack', 1) : guard(1),
        explain: ({ state }) => hasKill(state) ? '款印 · 本层已斩妖，改加降伏' : '款印 · 本层未斩妖，本次加强护体'
    }
];

function regionFor(caseId) {
    return Number.isInteger(caseId) ? regions[Math.floor((caseId - 1) / 4)] : null;
}

export function sigilRule(caseId) {
    return regionFor(caseId)?.rule ?? null;
}

// spent 仅为预演时从当前位置走到落点的花费。实际收剑时轻功已扣过。
function contextFor(state, position, spent, turn = state.turn) {
    const region = regionFor(state.caseId);
    if (!region || state.practice || state.riddle || !position
        || !state.sigils?.some(tile => tile.x === position.x && tile.y === position.y)) return null;
    if (!Number.isInteger(spent) || spent < 0 || spent > turn.footworkRemaining) return null;
    const steps = turn.footworkRemaining - spent;
    const attack = turn.subjugationRemaining;
    return { region, state, position, steps, attack, struck: attack < turn.subjugationTotal };
}

export function sigilEffect(state, position = state.player, spent = 0, turn = state.turn) {
    const context = contextFor(state, position, spent, turn);
    return context ? context.region.effect(context) : null;
}

export function sigilCondition(state, position = state.player, spent = 0) {
    const context = contextFor(state, position, spent);
    if (!context) return null;
    return context.region.explain?.(context) || context.region.rule.tip;
}
