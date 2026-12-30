import { sigilRule } from '../CaseSigils.js';

// 择派页还会在句首加“首关 · ”。每案只教一招，移动和合击按首回合、未斩妖计算。
const openings = [
    '上移一格进舟印，避灯火', '右移一格，降伏4刺蝎', '原地等，纸人白狐够不到', '左移入舟印，白狐可打',
    '左移两格，合击7降到4', '原地只挨蝎刺，护体5可挡', '上移入鸢印，留2轻功', '纸狐尚远，可原地等一轮',
    '上移进钟印，不出剑蓄力', '向上一格，躲过灯火', '左下钟印避纸人，仍防狐', '花5轻功到近印可刺狐',
    '近马印上能刺一名纸人', '右移两格，避灯又避纸人', '轻功5到近马印，甩开狐', '原地防飞头，护体6可挡',
    '先别追狐，原地收剑无伤', '右上秤印避开两名纸人', '原地不动，灯蝎皆打不到', '左下斜走，只挨一记蝎刺',
    '向右一格，避开蝎刺', '原地等灯魅，莫急着近身', '上移两格，灯狐都够不到', '原地降伏4可两剑除纸人',
    '上移入杏印，降伏4刺蝎', '上移两格，蝎刺落空', '狐未至，上移到杏印等它', '原地收剑，灯狐皆落空',
    '上移进当印，留2降伏', '近当印避蝎，降伏4斩纸人', '上移一格，只需防飞头', '原地只挨一刺，护体5可挡',
    '原地只防灯火，护体4可挡', '近镜印上能避灯刺狐', '上一格到镜印，降伏4刺狐', '纸人尚远，先在原地等',
    '右移贴墙进雪印，避纸人', '向右进雪印，合击8降到4', '降伏4原地可除一名纸人', '原地能刺狐，留护体5',
    '右移到潮印，纸人可打', '原地只防狐，近印要防纸人', '先刺狐，再撤上近潮印避灯', '左移一格，降伏4可斩纸人',
    '未斩妖，停款印护体加1', '降伏4斩纸人再去近款印', '灯狐未至，先在原地收剑', '左移进款印，避开蝎刺'
];

// 选取能先打再退、借印挡伤或交换目标的开局。
const exchanges = {
    10: { 8: '4轻功上近钟印，刺灯或停剑蓄力' },
    17: { 4: '刺石将上秤印，余点相差≤1护体+2' },
    21: { 4: '降伏5刺石将，2轻功退近袖印免伤' },
    22: { 2: '上近袖印，降伏3刺飞头，下轮射程+1' },
    26: { 6: '4轻功上近杏印刺纸人，护体5能免伤' },
    30: { 7: '刺飞头再退近当印，留2降伏换轻功' },
    33: { 3: '刺飞头退近镜印，护体骰要大于降伏骰' },
    34: {
        3: '原地斩纸人无伤，近镜印斩另一只仍防灯',
        4: '原地刺石将，向上退近镜印避合击'
    },
    37: { 8: '先刺毒蝎，4轻功退近雪印避石将' },
    38: { 8: '纸人近身，降伏6斩后合击11降至6' },
    40: { 6: '原地合击5，近雪印能刺灯魅却要防8' },
    41: { 7: '近潮印降伏7刺山魈，护体7可免伤' },
    43: { 3: '5轻功上近潮印，贴近飞头护体加2' },
    45: { 3: '近款印降伏4斩纸人，合击9降至4' },
    46: { 12: '原地刺灯魅，近款印降伏8可斩纸人' },
    48: { 12: '近款印降伏8斩纸人，合击10降至5' }
};

// 每层两位十六进制，依次为原地、近印收剑时会出手的妖物，低位是 m1。
// 来自正式寻位与视线预演，全员尚在、未移动过。只存敌人编号，威力仍查本层属性。
// CaseHints.test.mjs 以真实回合系统逐项复算，避免在开场路径上重复寻路。
const volleys = [
    '103222101131641110205460', '1111323010557423112011c8', '000111305473110244110031', '1132551032302003c06250b4',
    '322010201120115262717566', '110051001145440011511111', '003233312000443144314072', '002055101164302280922026',
    '102232222444515574001222', '10207522413231020920c444', '1202322231320070f1641155', '112235131111320010b13154',
    '12024433645154765180d182', '1012003200333142c8544430', '1011221102225164331422a2', '112210007320310054115162',
    '0030101120115310401000c8', '10003122112200541132c488', '001011000022006266c90000', '311122324022110054311022',
    '101121103272002020101191', '0011001232623100f1720214', '303254102215205517222100', '110054313331714455005431',
    '112252116050710240003011', '100000316204740454401540', '000000221300402317441064', '00200022625011327420ea60',
    '11313332314064524470a222', '323201310056510022001020', '313251217632022262734088', '113232102211504051206464',
    '111111001123311444194644', '321043100100111291500000', '222032001144745488331126', '003120110222106246c8f060',
    '3131313010403132400200e4', '32113322543232336211b890', '113322222262005451307172', '220023000015026274c4e2d1',
    '221103204254015044627046', '2113300000307220a2fb2a72', '3211220033623066c0881140', '222211006454311500440188',
    '004413111151316064113540', '310030225562224251000426', '0022311020705444b8002340', '202010225156626288546609',
];

function direction(from, to) {
    return (to.x < from.x ? '左' : to.x > from.x ? '右' : '')
        + (to.y < from.y ? '上' : to.y > from.y ? '下' : '');
}

function distance(a, b) {
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

// 近印都在两步内，无需绕路。基础射程为二，隔格时只需查中间的一格石壁。
function inReach(from, enemy, walls) {
    const range = distance(from, enemy);
    if (range !== 2) return range < 2;
    const x = from.x + Math.trunc((enemy.x - from.x) / 2);
    const y = from.y + Math.trunc((enemy.y - from.y) / 2);
    return !walls.some(w => w.x === x && w.y === y);
}

export function firstExchange(caseId, board) {
    const { id, playerStart, sigils: [near], monsters, walls } = board;
    const mask = volleys[caseId - 1];
    const cost = Math.abs(playerStart.x - near.x) + Math.abs(playerStart.y - near.y)
        + distance(playerStart, near);
    const landing = (point, bits) => {
        const attackers = monsters.filter((m, index) => (bits & (1 << index)) !== 0);
        return {
            attackers, power: attackers.reduce((sum, m) => sum + m.attack, 0),
            targets: monsters.filter(m => inReach(point, m, walls))
        };
    };
    return {
        cost, here: landing(playerStart, parseInt(mask[2 * id - 2], 16)),
        there: landing(near, parseInt(mask[2 * id - 1], 16))
    };
}

function name(m) {
    if (m.type === 'giantScorpion') return '毒蝎';
    return m.type === 'flyingHead' ? '飞头' : m.name;
}

function strike(m) {
    const cost = m.hp * m.defense;
    if (cost <= 7) return `降伏${cost}可斩${name(m)}`;
    return `降伏${m.defense}可刺${name(m)}`;
}

function lesson(board, label, cost) {
    const near = board.sigils[0];
    const side = direction(board.playerStart, near);
    switch (label) {
        case '舟': return `${cost}轻功到${side}方近舟印，收剑护体+1`;
        case '鸢': return `近鸢印耗${cost}轻功，再留2点下轮射程+1`;
        case '钟': return `${side}方近钟印，整轮不出剑下轮降伏+2`;
        case '马': return `近马印耗${cost}轻功，余0或1下轮轻功+2`;
        case '秤': return `${side}方秤印，余轻功与降伏差≤1护体+2`;
        case '袖': return `${side}方近袖印，出过剑才加下轮射程`;
        case '杏': return `近杏印耗${cost}轻功，半血以内护体+2`;
        case '当': return `${side}方近当印留2降伏，下轮轻功+2`;
        case '镜': return `镜印在${side}，护体骰＞降伏骰下轮降伏+1`;
        case '雪': {
            const wall = board.walls.some(w => Math.abs(w.x - near.x) + Math.abs(w.y - near.y) === 1);
            return `${cost}轻功到近雪印，${wall ? '贴墙护体+1' : '离墙下轮轻功+2'}`;
        }
        case '潮': return `${side}方近潮印，收剑时紧邻妖物护体+2`;
        case '款': return `${cost}轻功到近款印，本层斩过妖下轮降伏+1`;
    }
}

function evidenceTip(caseId, board, label, here, there) {
    const { playerStart, evidence, monsters } = board;
    const far = direction(playerStart, evidence);
    if (evidence.index === 0) return `若取证，清场前经过${far}方远${label}印`;
    if (evidence.index === 2) {
        if (there.power < here.power) return `近${label}印合击${here.power}降至${there.power}，取证另走远印`;
        if (here.power) return `原地要防${name(here.attackers[0])}，若取证看${far}方远${label}印`;
        return `原地可等，取证须在清场前过远${label}印`;
    }
    if (caseId === 6 || caseId === 33) {
        return `先斩${name(monsters[2])}，留一狐过${far}方远印取证`;
    }
    const adjacent = monsters.filter(m => distance(evidence, m) === 1);
    if (adjacent.length > 1) return `远${label}印旁有两妖，取证先看合击`;
    if (adjacent.length) {
        const m = adjacent[0];
        return `若取证，${far}方远${label}印旁${name(m)}防${m.defense}`;
    }
    return `有证字就走过${far}方远${label}印，不必停步`;
}

function bossTip(board, label, here, there, cost) {
    const [boss, ...guards] = board.monsters;
    const attack = boss.type === 'dragon' ? '龙息' : '石将';
    const danger = here.attackers.includes(boss);
    const nearDanger = there.attackers.includes(boss);
    if (danger && !nearDanger) {
        const rest = there.attackers.length === 1 ? '仍防' + name(there.attackers[0])
            : there.power ? '仍防' + there.power + '点' : '合击归零';
        return `${cost}轻功上近${label}印避${attack}，${rest}`;
    }
    if (nearDanger && !danger) return `近${label}印引来${attack}，合击从${here.power}变${there.power}`;
    if (here.targets.includes(boss)) return `原地能刺${name(boss)}，每剑${boss.defense}降伏`;
    if (there.targets.includes(boss)) return `${cost}轻功上近${label}印，${strike(boss)}`;
    if (here.power !== there.power) {
        const start = here.power ? '原地合击' + here.power : '原地无伤';
        const end = there.power ? '合击' + there.power : '无伤';
        return `${name(boss)}阵前，${start}，近${label}印${end}`;
    }
    if (here.targets.length) return `原地${strike(here.targets[0])}，再破${name(boss)}`;
    if (there.targets.length) return `近${label}印可先攻护卫，${strike(there.targets[0])}`;
    if (here.power) {
        const m = here.attackers[0];
        if (here.attackers.length > 1) return `${name(boss)}阵前原地合击${here.power}，护体7损${Math.floor(here.power / 7)}`;
        if (m === boss) return `原地仅${attack}可及，护体${m.attack + 1}能挡住`;
        return `原地避${attack}，护体${m.attack + 1}可挡${name(m)}`;
    }
    const far = guards.reduce((a, b) => a.range >= b.range ? a : b);
    return `${name(boss)}带${guards.length}卫，${name(far)}射程${far.range}，原地无伤`;
}

export function caseHint(caseId, board, { collected = false } = {}) {
    if (board.id === 1) return openings[caseId - 1];
    const exchange = exchanges[caseId]?.[board.id];
    if (exchange) return exchange;
    const label = sigilRule(caseId).label;
    const { cost, here, there } = firstExchange(caseId, board);
    const side = direction(board.playerStart, board.sigils[0]);
    if (board.evidence) {
        if (!collected) return evidenceTip(caseId, board, label, here, there);
        // 远印上的旁证已经入册。近印若能改变合击或提供出剑位置，先报移步代价。
        if (there.power !== here.power || there.targets.length) {
            const threat = there.power !== here.power ? `合击${here.power}→${there.power}`
                : here.power ? `合击仍为${here.power}` : '两处都无伤';
            return `${cost}轻功到${side}方近${label}印，${threat}`;
        }
    }
    if (board.isBoss) return bossTip(board, label, here, there, cost);
    if (there.power > here.power) {
        const stay = here.power ? '原地仅' + here.power : '原地无伤';
        return `近${label}印会引来${there.power}点合击，${stay}`;
    }
    if (board.id === 2) return lesson(board, label, cost);
    if (there.power === 0 && here.power > 0) {
        const threat = here.attackers.length === 1 ? name(here.attackers[0]) : here.power + '点合击';
        return `${cost}轻功到${side}方近${label}印，避开${threat}`;
    }
    if (here.targets.length) {
        const shot = strike(here.targets[0]);
        if (there.power >= 7) return `原地合击${here.power}，${shot}`;
        return there.power < here.power ? `原地${shot}，留${cost}轻功退近${label}印` : `原地${shot}，先看收剑预伤`;
    }
    if (there.targets.length) return `${cost}轻功到${side}方近${label}印，${strike(there.targets[0])}`;
    if (here.power > there.power) {
        const dodged = here.attackers.find(m => !there.attackers.includes(m));
        if (there.attackers.some(m => m.type === dodged.type)) {
            return `近${label}印少挨一记${name(dodged)}，合击降至${there.power}`;
        }
        return `${cost}轻功上近${label}印避${name(dodged)}，仍防${there.power}点`;
    }
    if (!here.power) {
        const tough = board.monsters.reduce((a, b) => a.defense >= b.defense ? a : b);
        const far = board.monsters.reduce((a, b) => a.range >= b.range ? a : b);
        if (tough.type === far.type) return `原地收剑无伤，${name(tough)}射程${tough.range}防${tough.defense}`;
        return `原地可等，${name(far)}射程${far.range}，${name(tough)}防${tough.defense}`;
    }
    const first = here.attackers[0];
    if (here.attackers.length === 1) {
        const hidden = board.monsters.find(m => m.type !== first.type);
        return hidden ? `原地避${name(hidden)}，护体${first.attack + 1}能挡${name(first)}`
            : `原地只有一只${name(first)}出手，护体${first.attack + 1}能挡`;
    }
    return `原地合击${here.power}，护体7损${Math.floor(here.power / 7)}，${name(first)}防${first.defense}`;
}
