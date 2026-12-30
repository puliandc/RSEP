// node scripts/check-shrine-growth.mjs [--samples=1024]
// 同一套主卷首配走法，只改变剩三点道行时是否强化。前后半组分别核对，不改变内容预算。
import assert from 'node:assert/strict';
import { LevelData } from '../js/levels/LevelData.js';
import { adviceAttempt } from './advice-campaign.mjs';
import { campaignLimits, campaignSamples } from './check-case-boards.mjs';

const strategies = [
    { name: '原预算' },
    { name: '三血成长', growAtThree: (level, growth) => growth < 3 },
    {
        name: '三妖低防回春',
        growAtThree(level, growth, stats) {
            const next = LevelData[level.id];
            return growth < 3 && !(next.monsters.length >= 3 && stats.defense === 1);
        }
    }
];

// 入层道行、基础能力、层号和本次种子完全相同才共用战斗结果。每条路线单独计数。
function compare(sampleOffset, samples) {
    const cache = new Map();
    return strategies.map(({ growAtThree }) => {
        const totals = { deaths: 0, fifth: 0, caps: 0, idle: 0, checked: 0 };
        const strategy = { firstShrineAttack: true, growAtThree, sampleOffset };
        const runs = campaignSamples(LevelData, 0, samples, strategy, (level, stats, seed, hp) => {
            const key = [level.id, seed, hp, stats.speed, stats.attack, stats.defense, stats.range].join('/');
            if (!cache.has(key)) {
                const attempt = adviceAttempt(0, level, stats, seed, hp);
                assert.equal(attempt.mismatches, 0, '预伤偏差 ' + JSON.stringify(attempt.firstMismatch));
                cache.set(key, attempt);
            }
            const audit = cache.get(key);
            totals.deaths += audit.deaths;
            if (level.id === 5) totals.fifth += audit.deaths;
            totals.caps += audit.caps.length;
            totals.idle += audit.allIdle;
            totals.checked += audit.checked;
            return audit.result;
        });
        return { runs, totals };
    });
}

function summarize(group, batches) {
    const baseline = batches.flatMap(batch => batch[0].runs);
    return strategies.map(({ name }, i) => {
        const runs = batches.flatMap(batch => batch[i].runs);
        const sum = key => batches.reduce((total, batch) => total + batch[i].totals[key], 0);
        const finished = runs.filter(r => !r.stopped);
        const newlyStopped = runs.filter((r, j) => r.stopped && !baseline[j].stopped);
        const moreRetries = runs.filter((r, j) => !r.stopped && !baseline[j].stopped && r.retries > baseline[j].retries);
        return {
            样本: group, 古祠: name, 完卷: finished.length + '/' + runs.length,
            无重试: finished.filter(r => !r.retries).length,
            阵亡: sum('deaths'), 其中五层: sum('fifth'), 十一层中断: runs.filter(r => r.stopped === 11).length,
            达上限: sum('caps'), 完全静止: sum('idle'), 校验回合: sum('checked'),
            新增中断: newlyStopped.length, 重试增多: moreRetries.length
        };
    });
}

const args = process.argv.slice(2);
const samples = args.length ? Number(/^--samples=(\d+)$/.exec(args[0])?.[1]) : 1024;
assert.ok(args.length <= 1 && Number.isSafeInteger(samples) && samples > 0 && samples % 2 === 0,
    '用法 node scripts/check-shrine-growth.mjs [--samples=正偶数]');
const half = samples / 2;
console.log('主卷御剑师，按正式试配首选行动。仅首选致命且备选能活时切换，不主动换血，不用技能、广告或战败改选。');
console.log('原预算剩三点或更少选回春，首祠三点升降伏。三血成长允许三点时按降伏、护体、降伏完成前三次强化。');
console.log('三妖低防回春额外考虑下层敌情。若至少三妖且基础护体仍为一，剩三点时选回春。');
console.log(`每层最多 ${campaignLimits.attempts} 次，每次最多 ${campaignLimits.rounds} 回合。阵亡、达上限、静止及预伤校验计全部尝试。`);
console.log('新增中断与同号原预算对照。重试增多只计两边都完卷的样本。固定骰序用于比较策略，不代表真人通关率。');
const first = compare(0, half);
const second = compare(half, half);
console.table([
    ...summarize(`0–${half - 1}`, [first]),
    ...summarize(`${half}–${samples - 1}`, [second]),
    ...summarize('合计', [first, second])
]);
