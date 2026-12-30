// node scripts/content-budget.mjs [--battle=12 --cases=24 --riddles=96 --trials=0 --clues=12]
// node scripts/content-budget.mjs --picks [--cases=12]
// node scripts/content-budget.mjs --routes
// node scripts/content-budget.mjs --routes --advice
// 只读本地关卡。计时均为可调假设，不读取存档或把策略样本当成真人计时。
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { CASE_COUNT, STANDARD_COUNT, RIDDLE_COUNT, caseStory } from '../js/CaseBook.js';
import { LevelData } from '../js/levels/LevelData.js';
import { getCaseBoard } from '../js/levels/CaseBoards.js';
import { caseEvidence } from '../js/levels/CaseEvidence.js';
import { casePicks, extraRiddle } from '../js/levels/CasePicks.js';
import { lanternEpilogue } from '../js/levels/LanternEpilogues.js';
import { getRiddle } from '../js/levels/Riddles.js';
import { campaignLimits, campaignSamples } from './check-case-boards.mjs';
import { adviceCampaign } from './advice-campaign.mjs';

const samples = 32;
const range = (count, fn) => Array.from({ length: count }, (_, i) => fn(i + 1));
const sum = numbers => numbers.reduce((a, b) => a + b, 0);
const characters = text => [...text].length;
const hours = value => +(value / 3600).toFixed(2);
const full = { cases: CASE_COUNT, riddles: STANDARD_COUNT, trials: RIDDLE_COUNT - STANDARD_COUNT };
const speeds = {
    中等: { battle: 15, growth: 8, riddle: 18, trial: 18, cpm: 360 },
    熟练: { battle: 10, growth: 5, riddle: 12, trial: 12, cpm: 480 },
    快手跳读: { battle: 6, growth: 3, riddle: 7, trial: 7, cpm: 0 }
};
const medium = { ...full, ...speeds.中等 };
const profiles = {
    中等: medium,
    熟练: { ...full, ...speeds.熟练 },
    快手跳读: { ...full, ...speeds.快手跳读 },
    部分完成: { ...medium, cases: 24, riddles: 96, trials: 96, clues: 36 }
};

// 只在整卷成功的样本内平均，再相加。难案成功样本少也按完整一案计。
function campaign(levels, id, strategy, compare = false) {
    const runs = campaignSamples(levels, id, samples, strategy);
    const completed = runs.filter(r => !r.stopped);
    if (!compare) assert.ok(completed.length, `${id ? '第' + id + '案' : '主卷'}没有完成样本，无法估算`);
    return {
        turns: completed.length ? sum(completed.map(r => r.turns)) / completed.length : null,
        stops: runs.filter(r => r.stopped).map(r => r.stopped),
        ...(compare ? { advice: adviceCampaign(levels, id, samples, strategy) } : {})
    };
}

function puzzle(id) {
    // 仅计参考解回合初仍有活敌的回合。守灯中引路人仍会攻击。
    return getRiddle(id).solution.filter(turn => turn.monsters.some(m => m.hp > 0)).length;
}

function inventory(compare = false) {
    const main = campaign(LevelData, 0, { firstShrineAttack: true, saferLanding: true }, compare);
    const original = compare ? null : campaign(LevelData, 0);
    const cases = range(CASE_COUNT, id => {
        const levels = range(LevelData.length, floor => getCaseBoard(id, floor));
        const pages = caseStory(id).pages;
        const clues = caseEvidence(id).clues.map(c => characters(c.text));
        assert.equal(levels.filter(l => l.evidence).length, clues.length);
        return { ...campaign(levels, id, undefined, compare), pages: pages.length, story: sum(pages.map(characters)), clues };
    });
    // 守灯题可单独解开对应余话，不要求先通同号案卷。只计解锁后的回信正文。
    const letters = range(CASE_COUNT, id => {
        const { id: riddle, ending } = lanternEpilogue(id);
        return { trial: riddle - STANDARD_COUNT, size: characters(ending) };
    });
    return { main, original, cases, letters, riddles: range(full.riddles, puzzle), trials: range(full.trials, i => puzzle(STANDARD_COUNT + i)) };
}

// 七局复用既有题号。委托本身已包含在守灯中，余话只另计正文。
function splitIds(globalIds) {
    const ids = [...new Set(globalIds)];
    return {
        riddles: ids.filter(id => id <= STANDARD_COUNT),
        trials: ids.filter(id => id > STANDARD_COUNT).map(id => id - STANDARD_COUNT)
    };
}

function pickIds(cases) {
    return splitIds(range(cases, casePicks).flat());
}

export function customProfile(args) {
    const config = args.includes('--picks') ? { ...speeds.中等, cases: CASE_COUNT, picks: true } : { ...medium };
    for (const arg of args) {
        if (arg === '--picks') continue;
        const match = /^--([a-z]+)=(\d+(?:\.\d+)?)$/.exec(arg);
        assert.ok(match && (Object.hasOwn(medium, match[1]) || ['clues', 'letters'].includes(match[1])), '参数无效 ' + arg);
        const [, key, value] = match;
        const n = Number(value);
        assert.ok(Number.isFinite(n), '参数太大 ' + arg);
        if (key in full || key === 'clues' || key === 'letters') assert.ok(Number.isInteger(n), '数量必须是整数 ' + arg);
        if (key in full) assert.ok(n <= full[key], '数量超出内容总数 ' + arg);
        config[key] = n;
    }
    if (config.picks) {
        for (const [key, ids] of Object.entries(pickIds(config.cases))) {
            config[key] ??= ids.length;
            assert.ok(config[key] <= ids.length, key + ' 超出所选七局题数');
        }
    }
    return config;
}

export function estimate(data, config, ids = config.picks ? pickIds(config.cases) : null) {
    const cases = data.cases.slice(0, config.cases);
    const clues = cases.flatMap(c => c.clues);
    const found = config.clues ?? clues.length;
    assert.ok(found <= clues.length, '旁证数超出已选案卷的旁证总数');
    const story = sum(cases.map(c => c.story));
    const evidence = sum(clues.slice(0, found));
    const riddles = ids?.riddles.slice(0, config.riddles);
    const trials = ids?.trials.slice(0, config.trials);
    const unlocked = (data.letters ?? []).filter(({ trial }) => trials ? trials.includes(trial) : trial <= config.trials);
    const letters = config.letters ?? unlocked.length;
    assert.ok(letters <= unlocked.length, '余话数超出已选守灯题的解锁数');
    const endings = sum(unlocked.slice(0, letters).map(letter => letter.size));
    const battle = data.main.turns + sum(cases.map(c => c.turns));
    const growth = (1 + cases.length) * (LevelData.length - 1);
    const riddle = sum(riddles ? riddles.map(id => data.riddles[id - 1]) : data.riddles.slice(0, config.riddles));
    const trial = sum(trials ? trials.map(id => data.trials[id - 1]) : data.trials.slice(0, config.trials));
    const seconds = {
        battle: battle * config.battle,
        growth: growth * config.growth,
        riddle: riddle * config.riddle,
        trial: trial * config.trial,
        reading: config.cpm ? (story + evidence + endings) * 60 / config.cpm : 0
    };
    return { battle, growth, riddle, trial, story, evidence, found, letters, endings, seconds, total: sum(Object.values(seconds)) };
}

function route(data, name, cases, globalIds) {
    const ids = splitIds(globalIds);
    const counts = { cases, riddles: ids.riddles.length, trials: ids.trials.length };
    const row = { name, ...counts };
    // 未完成的卷没有首通回合均值。保留路线名，但不将缺失均值当作零。
    if (data.main.turns === null || data.cases.slice(0, cases).some(c => c.turns === null)) return row;
    for (const [pace, speed] of Object.entries(speeds)) {
        const config = { ...counts, ...speed };
        const model = estimate(data, config, ids);
        const { battle, growth, riddle, trial } = model.seconds;
        const withoutClues = estimate(data, { ...config, clues: 0 }, ids).total;
        row[pace] = { ...model, active: battle + growth + riddle + trial, withoutClues };
    }
    return row;
}

// 委托按各案真实题号取，不等于守灯前 N 题。先合并全局题号，再拆分两册的局部索引。
export function routeEstimates(data) {
    const n = data.cases.length;
    const commissions = data.letters.map(letter => STANDARD_COUNT + letter.trial);
    const picks = range(n, casePicks);
    assert.equal(commissions.length, n, '每案应有一份委托');
    picks.forEach((ids, i) => assert.ok(ids.includes(commissions[i]), `第${i + 1}案七局缺少本案委托`));
    const seven = picks.flat();
    const extras = range(n, id => extraRiddle(id).id);
    const standard = range(data.riddles.length, i => i);
    const trials = range(data.trials.length, i => i + STANDARD_COUNT);
    return {
        main: route(data, '只走主卷', 0, []),
        cases: route(data, '主卷与全部案卷', n, []),
        commissions: route(data, '每案赴约', n, commissions),
        picks: route(data, '每案七局', n, seven),
        picksAndExtra: route(data, '七局后每案另荐一局', n, [...seven, ...extras]),
        standard: route(data, '普通全册', n, standard),
        picksAndStandard: route(data, '七局补全普通', n, [...seven, ...standard]),
        all: route(data, '两册全破', n, [...standard, ...trials])
    };
}

function showRoutes(data) {
    const routes = routeEstimates(data);
    const { commissions, picks, picksAndExtra, all } = routes;
    const rows = Object.values(routes);
    const prefix = data.letters.filter(letter => letter.trial <= commissions.trials).length;
    console.log('首通路线估算，非真人计时。每行独立，均含主卷；除首行外均含全部案卷。');
    console.log(`每案赴约按真实委托选题。按编号取前 ${commissions.trials} 道守灯只解锁 ${prefix} 封信。`);
    console.log(`七局共 ${picks.riddles + picks.trials} 道，已含 ${commissions.trials} 道委托。补全两册还差普通 ${all.riddles - picks.riddles} 道、守灯 ${all.trials - picks.trials} 道。`);
    console.log(`另荐题取自两册。若每案都解，相比七局多普通 ${picksAndExtra.riddles - picks.riddles} 道、守灯 ${picksAndExtra.trials - picks.trials} 道，已破题不重复计时。`);
    console.log('战斗取固定骰序、贪心策略整卷完成样本的平均回合，不用技能或地印。两册按参考解计。');
    console.table(rows.map(({ name, cases, riddles, trials, 中等: model }) => ({
        路线: name, 案: cases, 层: (1 + cases) * LevelData.length, 战斗回合: +model.battle.toFixed(2),
        古祠: model.growth, '普通题/回合': `${riddles}/${model.riddle}`, '守灯题/回合': `${trials}/${model.trial}`,
        回信: model.letters, 可选旁证: model.found
    })));
    console.log('各项按小时计，合计用未舍入值。操作含思考，故事与回信正文只加一次，旁证另列读完情景。');
    console.log('不计失败、重刷、重访补证、广告、挂机和清场后赶路。快手跳读不计阅读。');
    console.log('速度依次为战斗秒/回合、古祠秒/次、普通秒/回合、守灯秒/回合、字/分钟。');
    for (const [pace, speed] of Object.entries(speeds)) {
        const extraMinutes = (picksAndExtra[pace].active - picks[pace].active) / 60;
        console.log(pace, [speed.battle, speed.growth, speed.riddle, speed.trial, speed.cpm].join('/'),
            `另荐题合计 ${+extraMinutes.toFixed(2)} 分钟`);
        console.table(rows.map(row => {
            const { seconds, active, withoutClues, total } = row[pace];
            return {
                路线: row.name, 战斗: hours(seconds.battle), 古祠: hours(seconds.growth), 普通: hours(seconds.riddle),
                守灯: hours(seconds.trial), 操作合计: hours(active), 含故事回信: hours(withoutClues), 再含旁证: hours(total)
            };
        }));
    }
}

function showPicks(data, config, custom) {
    const rows = Object.entries(custom ? { 自定: {} } : speeds).map(([name, speed]) => {
        const cfg = { ...config, ...speed };
        const model = estimate(data, cfg);
        const without = estimate(data, { ...cfg, clues: 0 });
        return {
            情景: name, '案/普通/守灯/证/信': [cfg.cases, cfg.riddles, cfg.trials, model.found, model.letters].join('/'),
            速度: [cfg.battle, cfg.growth, cfg.riddle, cfg.trial, cfg.cpm].join('/'),
            普通回合: model.riddle, 守灯回合: model.trial,
            不读旁证: hours(without.total), 读所选旁证: hours(model.total)
        };
    });
    console.log('本案七局为可跳选的推荐题。按主卷、所选案卷和所选题的首次通过估算小时数，非真人计时。');
    console.log('题号去重，委托含在守灯内。两列仅相差旁证正文阅读，均不计补证重访、重复游玩、失败、广告与赶路。');
    console.log('速度依次为战斗秒/回合、古祠秒/次、普通秒/回合、守灯秒/回合、字/分钟（0 跳读）。');
    console.table(rows);
}

function histogram(values) {
    const counts = {};
    for (const n of values) counts[n] = (counts[n] || 0) + 1;
    return Object.entries(counts).map(([n, count]) => `${n}×${count}`).join('、') || '无';
}

export function adviceRoutes(data) {
    function measured(subtractIdle) {
        const apply = row => {
            const { turns, idle } = row.advice;
            return { ...row, turns: subtractIdle && turns !== null ? turns - idle : turns };
        };
        return routeEstimates({ ...data, main: apply(data.main), cases: data.cases.map(apply) });
    }
    return { baseline: routeEstimates(data), advice: measured(false), adjusted: measured(true) };
}

function adviceTotals(group, rows) {
    const n = samples * rows.length;
    const all = rows.map(c => c.advice);
    const total = key => sum(all.map(a => a[key]));
    const missing = all.some(a => a.turns === null);
    return {
        组: group, 贪心完卷: `${n - sum(rows.map(c => c.stops.length))}/${n}`,
        试配完卷: `${n - sum(all.map(a => a.stops.length))}/${n}`, 试配无重试完卷: total('clean'),
        试配回合: missing ? '缺样本' : +total('turns').toFixed(2),
        其中静止: missing ? '缺样本' : +total('idle').toFixed(2),
        阵亡: total('deaths'), 达上限: sum(all.map(a => a.caps.length)), 换配: total('swaps'),
        '预伤偏差/校验': `${total('mismatches')}/${total('checked')}`
    };
}

function showAdvice(data) {
    const { rounds, attempts } = campaignLimits;
    console.log(`两组各卷共用 ${samples} 套固定骰序、成长和回血规则。每层最多尝试 ${attempts} 次，每次最多 ${rounds} 回合。`);
    console.log('贪心可交错移动并分击多妖，不用地印。正式试配按首配执行单目标连击与进退，地印生效。仅首配致命且备选存活时切换。');
    console.log('独立御剑师样本，不用技能或广告。两组各取本组整卷完成样本的平均值，异闻逐案相加。缺少任一卷的完成样本就不报该路线时长。');
    console.log('完全静止指双方位置、血量和承接的地印增益均未改变。阵亡、达上限仍未清场、换配、预伤校验计全部试配尝试，预伤按剩余道行截断。');
    console.table([adviceTotals('主卷', [data.main]), adviceTotals('异闻', data.cases)]);
    const issues = [];
    [data.main, ...data.cases].forEach(({ stops, advice: a }, id) => {
        if (!stops.length && !a.stops.length && !a.caps.length && !a.mismatches && a.longest.turns < 6) return;
        const name = id ? `第${id}案` : '主卷';
        const { floor, turns, seed } = a.longest;
        issues.push({
            卷: name, 贪心中断: histogram(stops), 试配中断: histogram(a.stops), 试配达上限: histogram(a.caps),
            最长静止: turns ? `${floor}层连续${turns}轮` : '无', 入层种子: seed ?? '—'
        });
        if (a.firstMismatch) console.log(name, '首处预伤偏差', a.firstMismatch);
    });
    if (issues.length) {
        console.log('中断及达上限按层号×次数列出，另列试配连续静止至少 6 回合的卷。种子对应最长静止的一次尝试。');
        console.table(issues);
    }
    console.log('以下均含主卷，除首行外均含全部案卷。每条路线独立按题号去重，七局已含委托。');
    console.log('小时为操作与思考假设，含古祠和所选题的参考解，不含阅读、失败、重刷、广告、挂机及清场后赶路。非真人计时。');
    const { baseline, advice, adjusted } = adviceRoutes(data);
    for (const [pace, speed] of Object.entries(speeds)) {
        console.log(pace, '战斗/古祠/普通/守灯每次秒数', [speed.battle, speed.growth, speed.riddle, speed.trial].join('/'));
        const time = row => row[pace] ? hours(row[pace].active) : '缺样本';
        console.table(Object.entries(baseline).map(([key, row]) => ({
            路线: row.name, 贪心操作: time(row), 试配操作: time(advice[key]), 试配扣静止: time(adjusted[key])
        })));
    }
}

function main(args) {
    if (args.includes('--help')) {
        console.log('附加自定情景，未指定项沿用中等。数量从编号最小的案、题、旁证起计，始终含主卷。');
        console.log('战斗/古祠/普通残局/守灯每次秒数、每分钟字符数（0 跳读）');
        console.log('--battle=15 --growth=8 --riddle=18 --trial=18 --cpm=360');
        console.log('完成数量 --cases=48 --riddles=384 --trials=384 --clues=144 --letters=48（默认读完所选案的旁证与守灯题已解锁的余话）');
        console.log('--picks 单列本案七局。--cases 选前几案，--riddles 和 --trials 可各自选取推荐顺序中的前几题。');
        console.log('--routes 比较主卷、办案、每案赴约、七局与全册等路线。--trials=N 按编号选题，不能代替每案赴约。');
        console.log('--routes --advice 对照贪心与正式试配的整卷首通、卡层和扣除静止回合的操作时长。');
        return;
    }
    if (args.includes('--routes')) {
        if (args.length === 2 && args.includes('--advice')) return showAdvice(inventory(true));
        assert.equal(args.length, 1, '--routes 只可与 --advice 合用');
        return showRoutes(inventory());
    }
    if (args.includes('--picks')) {
        const config = customProfile(args);
        return showPicks(inventory(), config, args.length > 1);
    }
    const scenarios = args.length ? { ...profiles, 自定: customProfile(args) } : profiles;
    const data = inventory();
    const all = estimate(data, medium);
    const failures = sum(data.cases.map(c => c.stops.length));
    const { turns, stops } = data.main;
    console.log('情景模型，非真人计时。固定骰序、贪心策略，每层至多八次，每次至多 36 战斗回合，不用技能或地印。');
    console.log('仅计首通有效内容。剔除失败、重复游玩、广告、挂机和清场后赶路。取证与战斗共用回合，不另加绕路。');
    console.log(`主卷原策略 ${samples - data.original.stops.length}/${samples}。对照同样骰序，首祠余三点试升降伏，末妖残血守势采用较安全的试配落点。`);
    console.log(`主卷 ${LevelData.length} 层，完成 ${samples - stops.length}/${samples}，平均 ${turns} 回合，失败层×样本数 ${histogram(stops)}。`);
    const runs = samples * data.cases.length;
    console.log(`案卷 ${data.cases.length} 案，完成 ${runs - failures}/${runs}，逐案平均回合相加 ${all.battle - turns}。古祠共 ${all.growth} 次。`);
    console.log(`参考解回合×题数，普通 ${histogram(data.riddles)}，共 ${all.riddle} 回合。守灯 ${histogram(data.trials)}，共 ${all.trial} 回合。`);
    console.log(`故事 ${sum(data.cases.map(c => c.pages))} 页 ${all.story} 字，旁证 ${all.found} 条 ${all.evidence} 字，余话 ${all.letters} 封 ${all.endings} 字。只计正文含标点，按编号从头选取。`);
    console.log('始终含主卷。速度依次为战斗秒/回合、古祠秒/次、普通秒/回合、守灯秒/回合、字/分钟（0 跳读）。');
    console.log('每回合已含思考与操作，各项独立换算为小时，合计取未舍入值之和。');
    const rows = Object.entries(scenarios).map(([name, cfg]) => {
        const { seconds, found, letters, total } = estimate(data, cfg);
        return {
            情景: name, '案/普通/守灯/证/信': [cfg.cases, cfg.riddles, cfg.trials, found, letters].join('/'),
            速度: [cfg.battle, cfg.growth, cfg.riddle, cfg.trial, cfg.cpm].join('/'),
            战斗: hours(seconds.battle), 古祠: hours(seconds.growth), 普通: hours(seconds.riddle),
            守灯: hours(seconds.trial), 阅读: hours(seconds.reading), 合计: hours(total)
        };
    });
    console.table(rows);
    console.log(`全量每单位增减 1 秒的影响（分钟） 战斗 ${(all.battle / 60).toFixed(1)}、古祠 ${(all.growth / 60).toFixed(1)}、普通 ${(all.riddle / 60).toFixed(1)}、守灯 ${(all.trial / 60).toFixed(1)}。`);
    if (!args.length) showPicks(data, customProfile(['--picks']), false);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
