import { autoAssignVisible, canStrikeInRange, inspectionTarget, visibleLanding } from '../Interaction.js';
import { GameConfig } from '../GameConfig.js';
import { ClassData, getSwordReserveValue } from '../ClassSystem.js';
import { availableHits } from '../StrikePreview.js';
import { keepWitness } from '../Revisit.js';
import { isGuide, lampStep, riddleGoal, spareOnRoute } from '../RiddleGoal.js';
import { openingHint, openingActionHint } from './OpeningHint.js';
import { drawPixelPlaque } from './utils.js';
import { drawAction } from './ui/ButtonComponent.js';

export { drawSigilTip } from './CaseSigils.js';

const { COLORS, FONTS } = GameConfig;
const stats = { footwork: '轻功', subjugation: '降伏', goldenBell: '护体', range: '射程' };

function damageText(preview) {
    return preview.predictedDamage > 0 ? `损 ${preview.predictedDamage}` : '免伤';
}

function guardText({ defense, highest = defense }) {
    return highest === defense ? String(defense) : `${defense}–${highest}`;
}

function riskText({ loss, bestLoss = loss }, hp) {
    if (bestLoss >= hp) return '致命';
    if (loss !== bestLoss) return `损${bestLoss}–${loss}${loss >= hp ? '·或致命' : ''}`;
    return loss ? `损${loss}` : '免伤';
}

function damageColor(damage, hp) {
    return damage >= hp ? '#ff8375' : damage ? '#ffcd86' : '#81eacb';
}

function drawComparison(ctx, x, y, label, damage, hp) {
    const result = damage === 0 ? '免伤' : `损${damage}${damage >= hp ? '·致命' : ''}`;
    ctx.fillStyle = damageColor(damage, hp);
    ctx.fillText(label + result, x, y, 154);
}

function needsLamp({ riddle, player }) {
    const lamp = riddle.lamp;
    return lamp && (lamp.x !== player.x || lamp.y !== player.y);
}

function riddleClearTip(state) {
    if (state.phase === 'monster_move') return ['已收剑', '等待本回合结算'];
    if (state.player.isMoving) return ['移步中', '站到灯上再收剑'];
    if (!needsLamp(state)) return [state.riddle.lamp ? '已站在灯上' : '妖物已清', '点「结束回合」过关'];
    if (state.phase !== 'adventurer') return ['妖物已清', '把大骰分给轻功，配齐走向灯'];
    if (lampStep(state)) {
        return ['灯在青格内', '点灯格走过去，再收剑'];
    }
    if (state.stats.turnsTaken >= state.riddle.rolls.length) {
        return ['末回合 · 尚未到灯', '轻功不够到灯，可点「重来」'];
    }
    const canMove = state.turnSystem.getReachableTiles().length > 0;
    return ['尚未到灯', canMove ? '靠近灯再收剑，下回合继续' : '轻功不足，下回合再走'];
}

function guardedLampTip(state, last) {
    const step = lampStep(state);
    if (step) {
        const landing = state.selectedTile;
        if (landing?.x === step.x && landing.y === step.y && landing.threat?.predictedDamage >= state.player.hp) {
            return '灯上仍会倒下，先设法减少合击';
        }
        return `点灯格走过去，耗 ${step.cost} 轻功，再看预伤`;
    }
    if (last) {
        const { lamp } = state.riddle;
        const dx = Math.abs(lamp.x - state.player.x);
        const dy = Math.abs(lamp.y - state.player.y);
        const minimum = Math.max(dx, dy) * 2 + Math.min(dx, dy);
        return minimum > state.turn.footworkRemaining ? '末回合轻功不足，点「重来」再试'
            : '末回合灯路受阻，先看能否清路';
    }
    if (state.threatPreview.predictedDamage >= state.player.hp) {
        return '原地收剑会倒下，先设法减少合击';
    }
    return state.turnSystem.getReachableTiles().length ? '本轮到不了灯，留好退路，下回合再走'
        : '轻功不足，收剑后下回合再走向灯格';
}

export function drawThreatBar({ ctx, state }, rect) {
    const current = state.threatPreview;
    const landing = visibleLanding(state);
    const target = landing?.threat || current;
    const unguarded = ['energy', 'rolling'].includes(state.phase)
        && !state.energyDice.some(die => die.assignedTo === 'goldenBell') && state.energyDice.some(die => !die.assignedTo);
    const pending = state.turnSystem.pendingGuard;
    const lethal = target.predictedDamage >= state.player.hp;
    const empty = !state.monsters.some(m => m.hp > 0);
    let left = `合击 ${target.totalAttack}   ÷   护体 ${target.defense}`;
    if (target.sigil && target.defense > state.turn.goldenBellTotal) {
        left = `合击${target.totalAttack} ÷ 护体${target.defense}（含印）`;
    }
    let right = '收剑后' + damageText(target) + (lethal ? ' · 致命' : '');
    let color = damageColor(target.predictedDamage, state.player.hp);
    if (state.school?.finishedAt != null) {
        left = state.school.name;
        right = empty ? '斩尽妖物' : state.player.hp <= 0 ? '道行耗尽' : '回合用尽';
        color = empty ? '#81eacb' : '#ff8375';
    } else if (empty && state.riddle) {
        left = '妖物已清';
        right = needsLamp(state) ? '须站在灯上收剑' : '原地收剑即可过关';
    } else if (empty) {
        left = '阶梯已开启';
        right = state.enteringStairs ? '即将过层' : state.travelling ? '赶路中，可点停下'
            : state.onStairs ? '已在阶梯上' : '可自动赶路';
    } else if (unguarded) {
        left = `妖物合击 ${target.totalAttack}`;
        const bestGuard = state.player.baseDefense + Math.max(0, ...state.energyDice.map(die => die.value));
        if (state.practice) right = `护体 ${target.defense}`;
        else if (!target.totalAttack) right = '当前安全';
        // 地印的额外护体可能随配骰、移动和出剑改变，不把骰面上限误报成最终上限。
        else if (state.caseId || target.totalAttack < bestGuard) right = `护体 ≥ ${target.totalAttack + 1} 可免伤`;
        else right = `护体最高 ${bestGuard}，留意走位`;
        color = COLORS.PARCHMENT;
    } else if (pending) {
        const { origin, target: end } = pending;
        left = landing ? `原地${riskText(origin, state.player.hp)}` : `合击${target.totalAttack} ÷ 护体${guardText(end)}`;
        right = (landing ? '落点' : '配齐后') + riskText(end, state.player.hp);
        color = damageColor(end.loss, state.player.hp);
    } else if (state.phase === 'monster_move') {
        right = '妖袭 · ' + damageText(target);
    }
    if (state.lastSchoolTurn && state.phase === 'adventurer') {
        right = '尚有妖物 · 收剑即败';
        color = '#ff8375';
    }
    const key = state.ui?.hoveredSlot;
    const preview = empty ? null : state.turnSystem.diePreview;
    const held = key && preview?.slots[key];
    const replacing = !key && preview?.slots.goldenBell?.returned && !(state.practice && state.stats.turnsTaken === 1);
    if (replacing) {
        const proposed = preview.slots.goldenBell;
        const before = pending?.origin || { defense: current.defense, loss: current.predictedDamage };
        left = `原地护体${guardText(before)} · ${riskText(before, state.player.hp)}`;
        right = `换成${guardText(proposed)} · ${riskText(proposed, state.player.hp)}`;
        color = damageColor(proposed.loss, state.player.hp);
    } else if (held && !(state.practice && state.stats.turnsTaken === 1)) {
        left = `试放${stats[key]} · 护体 ${guardText(held)}`;
        const loss = held.loss;
        color = damageColor(loss, state.player.hp);
        if (held.bestLoss !== loss) right = '原地' + riskText(held, state.player.hp);
        else right = loss >= state.player.hp ? '原地收剑会倒下' : loss ? `原地收剑损 ${loss}` : '原地收剑免伤';
    }
    const y = Math.round(rect.y + rect.h / 2);
    ctx.fillStyle = 'rgba(25, 21, 35, 0.98)';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.fillStyle = color;
    ctx.fillRect(rect.x, rect.y + 4, 5, rect.h - 8);
    ctx.font = `bold 28px ${FONTS.UI}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.TEXT;
    ctx.fillText(left, rect.x + 21, y, 300);
    if (!held && !replacing && !pending && landing && !unguarded && !empty && state.school?.finishedAt == null
        && !(state.lastSchoolTurn && state.phase === 'adventurer')) {
        // 落点安全不代表当前位置安全。两端独立标注风险，致命预伤不只靠红色区分。
        const arrow = rect.x + rect.w - 190;
        ctx.textAlign = 'center';
        ctx.fillText('→', arrow, y);
        ctx.textAlign = 'right';
        drawComparison(ctx, arrow - 20, y, '原地', current.predictedDamage, state.player.hp);
        ctx.textAlign = 'left';
        const stop = state.turnSystem.shownStrike?.retreat ? '停此' : '落点';
        drawComparison(ctx, arrow + 20, y, stop, target.predictedDamage, state.player.hp);
        ctx.textAlign = 'right';
        ctx.fillStyle = color;
        return;
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = color;
    ctx.fillText(right, rect.x + rect.w - 16, y, 356);
}

function skillStatus(state, available) {
    const { player, turn, swordMasterArmed } = state;
    if (swordMasterArmed && state.energyDice.some(die => !die.assignedTo)) return '已蓄势·取消';
    if (swordMasterArmed) return `留 ${getSwordReserveValue(turn)} · 取消`;
    if (!available && player.class === 'maoshanDaoist' && !state.levelSkillUsed
        && player.baseRange + (state.turnBonus?.range || 0) >= state.maxUsefulRange) return '射程已满';
    if (!available) return state.levelSkillUsed || turn.rerollUsed ? '已使用' : '配骰时用';
    switch (player.class) {
        case 'swordMaster': return '蓄势留骰';
        case 'xingtianWarrior': return player.hp === 1 ? '免费重投' : '损 1 重投';
        case 'maoshanDaoist': return state.dice.range > 0 ? '撤回符骰' : state.ui.selectedDiceId ? '加射程' : '选符骰';
        case 'geomancer': return '免费重投';
    }
}

function strikeTip(strike, state) {
    const { phase, player: { hp } } = state;
    const { tile, monster, hits, tier, loss, afterLoss } = strike;
    const ready = phase === 'adventurer';
    if (strike.retreat) {
        const risk = afterLoss ? `损${afterLoss}` : '免伤';
        const approach = tile.cost && (!ready || state.selectedTile);
        const action = approach ? `走金框，攻${monster.name}${hits}剑` : `点金标${monster.name}${hits}次`;
        if (strike.retreat.halfRetreat) return [action, `退一步仍损${afterLoss} · 余${hp - afterLoss}`];
        return [action, `再退${strike.retreat.cost}轻功 · ${risk}`];
    }
    if (strike.trade) {
        const action = !tile.cost || (ready && !state.selectedTile)
            ? `点金标${monster.name}${hits}次` : `走金框，攻${monster.name}${hits}剑`;
        const risk = afterLoss ? `损${afterLoss}` : '免伤';
        const idle = loss ? `损${loss}` : '免伤';
        if (ready && loss !== afterLoss) return [action, `不攻${idle} · 攻后${risk}`];
        return [action, ready ? `攻后就地收剑${risk}` : `攻后${risk} · 可换守势`];
    }
    if (strike.beforeMove) {
        const risk = afterLoss ? `损${afterLoss}` : '免伤';
        return [ready ? `先点金标${monster.name}${hits}次` : `先攻${monster.name}${hits}剑`,
            `再退金框 · 耗${tile.cost}轻功 · ${risk}`];
    }
    const action = ready ? `点金标${monster.name}${hits}次`
        : `${tile.cost ? '走金框' : '原地'} · ${hits}剑${tier === 2 ? '可斩' : '可攻'}${monster.name}`;
    if (tier === 2 && !state.monsters.some(m => m !== monster && m.hp > 0)) {
        return [action, state.revisit ? '斩最后一妖，旁证入册' : '斩最后一妖，解开阶梯'];
    }
    if (strike.stop) return [`${!ready && tile.cost ? '走金框，' : ''}只攻${monster.name}${hits}剑`, '立刻收剑，再攻会倒下'];
    const risk = n => n >= hp ? '倒下' : n ? '损' + n : '免伤';
    if (strike.escapeDie && !ready && afterLoss < hp) {
        return [action, `${risk(afterLoss)} · 下轮轻功骰${strike.escapeDie}可避`];
    }
    if (afterLoss >= hp) {
        return [action, loss < hp ? '当心，出剑后反会倒下' : '出剑后就地收剑仍会倒下'];
    }
    if (ready || afterLoss === loss) return [action, `${ready ? '' : '认准金标 · '}出剑后收剑${risk(afterLoss)}`];
    return [action, `不攻${risk(loss)} · 攻后${risk(afterLoss)}`];
}

// 主卷已排除原地出剑和走攻。收剑会让妖物移步，但它们未必朝玩家靠近。
function pauseTip(state, reserve) {
    const { player, turn, turnSystem, monsters, threatPreview } = state;
    if (!threatPreview.stationary || (turn.waitRounds || 0) < 2
        || state.caseId || state.fixedBattle || turn.footworkRemaining !== turn.footworkTotal
        || turn.subjugationRemaining !== turn.subjugationTotal) return null;
    const inReach = turnSystem.getMonstersInRange();
    if (inReach.length) {
        const need = Math.min(...inReach.map(m => m.defense)) - player.baseAttack;
        if (need > 1 && need <= 6) return ['收剑换骰，妖物不动', `下轮降伏骰至少${need}点`];
        return null;
    }
    const blocked = monsters.some(m => m.hp > 0 && Math.max(Math.abs(m.x - player.x), Math.abs(m.y - player.y)) <= turn.range);
    // 原地免伤不等于有安全落点。只给已知能执行的选择，留骰也不保证下轮能走到。
    return [blocked ? '石壁挡剑，原地免伤' : '还够不到，原地免伤',
        reserve ? `御剑术→收剑留${reserve}点金骰` : '收剑换骰，妖物不动'];
}

function barrierTip({ turn, canRetryBarrier }) {
    const { minimum, max } = turn.barrier;
    return [`进退至少${minimum}轻功，最多${max}`,
        canRetryBarrier ? '重投无解 · 可看广告重开' : '只剩1道行，满骰也难脱身'];
}

function patientTurnTip(state, canBreak) {
    if (state.turn.barrier) return barrierTip(state);
    const { player, turn, turnSystem, threatPreview } = state;
    const reserve = player.class === 'swordMaster' && turnSystem.classSystem.isSkillAvailable()
        ? getSwordReserveValue(turn) : 0;
    if (reserve && state.swordMasterArmed) return ['原地免伤，已蓄势', `收剑留${reserve}点金骰，可取消`];
    // 例如基础降伏 1 对防 7 的山魈，保留 5 点反而少一次掷出 6 点的机会。
    const useful = reserve >= 5 && state.monsters.some(m => m.hp > 0 && player.baseAttack + reserve >= m.defense);
    const pause = pauseTip(state, useful ? reserve : 0);
    if (pause) return pause;
    if (useful) return [`原地免伤，可留${reserve}点金骰`, '御剑术→收剑，每层一次'];
    return [canBreak ? '还够不到，原地免伤' : '降伏不足，原地免伤',
        threatPreview.stationary ? '收剑换骰，妖物不动' : '收剑换骰，妖物会移步'];
}

function pursuitTip({ after, moving, escape, cover }, ready) {
    if (cover && after) return [ready ? '点金框借掩护' : '走金框藏身 · 免伤', `下轮往返需${after * 2}轻功`];
    const action = moving ? '引敌' : '追近';
    const next = after ? `下轮约差 ${after} 轻功` : '下轮妖物在射程内';
    return [ready ? `点金框${action}，收剑免伤` : `走金框${action} · 本轮免伤`,
        escape > 1 ? '下轮小骰可能难脱身' : next];
}

// 金框走完立即收剑才是这个点数，不假定玩家会继续出剑，也不改动手选落点。
function reserveTip(state, landing) {
    if (!state.swordMasterArmed || !landing?.cost || landing.threat?.predictedDamage
        || state.player.isMoving || state.turnSystem.shownStrike || landing.pursuit?.escape > 1) return null;
    const current = getSwordReserveValue(state.turn);
    const moved = getSwordReserveValue(state.turn, landing.cost);
    if (current <= moved) return null;
    return ['蓄剑看剩余点数', `走金框留${moved} · 原地留${current}`];
}

function heldTip(state) {
    const { slots, die } = state.turnSystem.diePreview;
    const key = state.ui.hoveredSlot;
    const choice = slots[key];
    if (key && key === die.assignedTo) return ['轻点撤回，拖回不变', '拖到别的槽可互换'];
    if (key && !choice) return ['这个槽不能放骰', '换到其他槽再松手'];
    if (!choice) {
        return [`${die.value} 点骰 · 试算中`, die.assignedTo ? '拖到别的槽可互换' : '点槽放入，可替换原骰'];
    }
    const title = `${die.value}点给${stats[key]}，共${choice.total}点`;
    if (choice.returned) {
        const to = die.assignedTo ? stats[die.assignedTo] : '骰池';
        return [title, `松手后${choice.returned}点回${to}`];
    }
    return [title, die.assignedTo ? `松手后${stats[die.assignedTo]}槽空出` : '松手放入，点骰可撤回'];
}

function battleTip(state) {
    const { ui, energyDice, turnSystem, turn } = state;
    const selected = inspectionTarget(state);
    const inspected = selected && state.monsters.find(m => m.id === selected && m.hp);
    if (inspected) {
        return [`${inspected.name} 血${inspected.hp}/${inspected.maxHp} · 能打到红框`,
            `攻${inspected.attack} 防${inspected.defense} 速${inspected.speed} 射程${inspected.range}`];
    }
    if (state.enteringStairs) return ['走向阶梯', '抵达后自动过层'];
    if (state.travelling) return ['正在赶路', '轻功不足会自动收剑'];
    if (state.phase === 'rolling') return ['掷骰中', '每回合重新分配三骰'];
    if (state.phase === 'monster_move') return ['妖物行动中', '先移动，再合击'];
    const cleared = !state.monsters.some(m => m.hp > 0);
    if (state.school?.finishedAt != null) {
        return [cleared ? '试招得手' : '试招未成', `${state.stats.turnsTaken} 回合 · 斩 ${state.stats.monstersSlain} 妖`];
    }
    if (cleared && state.riddle) return riddleClearTip(state);
    if (state.phase === 'adventurer') {
        if (cleared) return state.onStairs ? ['已在阶梯上', '点脚下或下方按钮过层']
            : state.player.isMoving ? ['正在移步', '落地后可继续走位'] : ['点下方前往阶梯', '也可点青格手动走位'];
        const cue = turnSystem.shownStrike;
        if (cue && !state.player.isMoving && (cue.beforeMove || cue.retreat || cue.trade)) return strikeTip(cue, state);
        if (state.selectedTile?.withdraw) {
            const { cost, threat } = state.selectedTile;
            if (state.selectedTile.halfRetreat) return [
                `点金框退一步 · 耗${cost}`, `仍损${threat.predictedDamage}，下回合可撤`
            ];
            return ['点金框撤步', `耗${cost}轻功，落点收剑${damageText(threat)}`];
        }
        const reservePlan = reserveTip(state, state.selectedTile);
        if (reservePlan) return reservePlan;
        if (state.selectedTile?.escapeDie) {
            const { threat, escapeDie } = state.selectedTile;
            return [`点金框留退路 · ${damageText(threat)}`, `下轮轻功骰${escapeDie}点可避开合击`];
        }
        if (state.selectedTile?.pursuit?.escape > 1) return pursuitTip(state.selectedTile.pursuit, true);
        if (state.selectedTile?.threat?.sigil?.startsWith('下回合')) {
            return ['点金框，站印收剑', state.selectedTile.threat.sigil];
        }
        if (state.selectedTile?.pursuit) return pursuitTip(state.selectedTile.pursuit, true);
        if (state.selectedTile?.detour) {
            return ['点金框绕墙', `走完还差 ${state.selectedTile.detour.after} 轻功`];
        }
        if (state.selectedTile) return ['金框是刚才的落点', '点金框移动，也可改走其他青格'];
        if (state.player.isMoving) {
            if (ui.strikeOnArrival) return [`已锁定${ui.strikeOnArrival.monster.name}`, '落地出一剑'];
            const target = turnSystem.getMonstersInRange().find(m => canStrikeInRange(state, m));
            return target ? ['移步中可点妖物', '落地出一剑'] : ['移步中', '落地后可继续行动'];
        }
        if (turnSystem.holdStrike) return ['就地收剑', '地印可保命，再攻会倒下'];
        if (turnSystem.shownStrike) return strikeTip(turnSystem.shownStrike, state);
        const opening = openingActionHint(state);
        if (opening) return opening;
        const enemies = turnSystem.getMonstersInRange();
        if (enemies.some(m => m.hp === 1 && keepWitness(state, m))) {
            return ['先走过「证」字格', '取证前，须留最后一妖'];
        }
        const target = enemies.find(m => turn.subjugationRemaining >= m.defense * m.hp)
            || enemies.find(m => turn.subjugationRemaining >= m.defense);
        if (target && state.school?.pairId) {
            const count = enemies.filter(m => canStrikeInRange(state, m)).length;
            return [`原地可攻 ${count} 妖`, '长按妖物看攻防'];
        }
        if (target) return [`点${target.name}出剑`, `一剑耗 ${target.defense} 降伏，削去 1 点血`];
        const moves = turnSystem.getReachableTiles();
        const canBreak = state.monsters.some(m => m.hp > 0 && turn.subjugationRemaining >= m.defense);
        const canStrike = canBreak && moves.some(tile => turnSystem.getMonstersInRange(tile).some(m =>
            turn.subjugationRemaining >= m.defense && !(m.hp === 1 && keepWitness(state, m, tile))));
        if (state.lastSchoolTurn && !canStrike) return ['末轮尚有妖物', '无处出剑，可点重来'];
        if (!state.caseId && !state.fixedBattle && state.threatPreview?.predictedDamage === 0) {
            if (!canStrike || turn.barrier) return patientTurnTip(state, canBreak);
            // 能走到出剑格，不代表余下的轻功能撤到安全处。
            if (state.player.hp === 1) return ['可走攻，先看退路', '原地收剑免伤'];
        }
        if (moves.length) {
            if (!canBreak) {
                const safe = state.threatPreview?.predictedDamage === 0;
                if (safe && !state.fixedBattle) {
                    const reserve = getSwordReserveValue(turn);
                    const ready = state.player.class === 'swordMaster' && !state.swordMasterArmed
                        && turnSystem.classSystem.isSkillAvailable() && reserve >= 5;
                    if (ready) return ['原地收剑免伤', `也可先用御剑术，留${reserve}点金骰`];
                    return ['降伏不足，原地免伤', state.threatPreview.stationary ? '可收剑换骰，妖物也不动' : '可收剑等妖物靠近'];
                }
                return ['降伏不足，先走位避伤', '看上方预伤，再决定收剑'];
            }
            if (!canStrike && !state.fixedBattle && state.threatPreview?.predictedDamage === 0) {
                return ['这回合还够不到', state.threatPreview.stationary ? '原地免伤，可收剑换骰' : '原地免伤，等妖物靠近'];
            }
            return canStrike ? ['点青格移动', '走到射程内，再点妖物出招']
                : ['这回合还够不到', '先走位，留意收剑预伤'];
        }
        if (state.threatPreview?.predictedDamage >= state.player.hp) {
            return ['收剑会倒下', state.school ? '已无余力，可点重来' : '已无余力移步或出剑'];
        }
        return ['可以收剑了', enemies.length ? '降伏不足，再等下一回合' : '暂无可攻击的妖物'];
    }
    if (turnSystem.diePreview) return heldTip(state);
    if (cleared) return ['点下方前往阶梯', '无需再手动配骰'];
    const strike = turnSystem.shownStrike;
    if (strike) return strikeTip(strike, state);
    if (turn.barrier && !turnSystem.plannedLanding) return barrierTip(state);
    const plan = turnSystem.diceComparison;
    const reservePlan = reserveTip(state, turnSystem.plannedLanding);
    if (reservePlan) return reservePlan;
    const option = turnSystem.suggestedTalisman;
    if (option) {
        return [`符攻${option.monster.name} · ${option.hits}剑免伤`, `点符箓 · ${stats[option.slot]}${option.value}换射程`];
    }
    if (plan?.primaryIntent) {
        const tile = plan.showingAlternate ? plan.alternateLanding : plan.primaryLanding;
        const landing = turnSystem.plannedLanding;
        const same = tile ? landing?.x === tile.x && landing.y === tile.y : !landing;
        const intent = plan.showingAlternate ? plan.alternateIntent : plan.primaryIntent;
        if (same && landing?.pursuit) return pursuitTip(landing.pursuit, false);
        if (same && landing?.detour) {
            const { before, after } = landing.detour;
            return ['走金框绕墙，免伤', `到出剑处轻功 ${before}→${after}`];
        }
        if (same && intent === 'approach') return ['走金框靠近，免伤', '原地等，妖物也不动'];
        if (same && intent === 'seal') return ['去金框借印 · 免伤', landing.threat.sigil];
        if (same && !plan.showingAlternate && plan.saferLanding) {
            const { before, after } = plan.saferLanding;
            return ['走金框免伤，留退路', `下轮避伤所需大骰 ${before}→${after}`];
        }
        if (same && intent === 'guard') {
            const threat = landing?.threat || state.threatPreview;
            const risk = threat.predictedDamage >= state.player.hp ? '仍会倒下' : damageText(threat);
            if (!plan.showingAlternate && plan.strike?.retreat?.halfRetreat) {
                return ['守势 · 原地免伤', `或损${plan.strike.afterLoss}攻${plan.strike.hits}剑，再退`];
            }
            if (landing?.escapeDie) return [`金框${risk} · 留退路`, `下轮轻功骰${landing.escapeDie}点可避开合击`];
            return [`守势 · ${tile ? '金框' : '原地'}${risk}`,
                tile ? '点金框移动，也能走别格'
                    : plan.showingAlternate && plan.primaryStrike?.trade ? '安全等骰，可换回进攻' : '点青格移动，点妖物出剑'];
        }
    }
    if (turnSystem.plannedLanding) return energyDice.every(d => d.assignedTo)
        ? ['点金框移动', '也可点其他青格或妖物'] : ['正在预演落点', '再点同一格取消'];
    if (energyDice.every(d => d.assignedTo)) {
        if (!turnSystem.allocationMoves.length) return ['无可达落点', '可换骰或原地出招'];
        return openingHint(state) || ['点青格移动，点妖物出剑', '出剑前可返回起点改骰'];
    }
    return ['先点骰，再点属性槽', '也可直接拖入槽内'];
}

// 两种守势等损时，把增减标在切换键上。轻功等属性的数值均为下一次点按的变化量。
function showGuardShift(ctx, rect, comparison) {
    const sign = comparison.showingAlternate ? -1 : 1;
    const changes = Object.entries(comparison.guardShift).map(([key, n]) => [stats[key], sign * n]);
    const line = positive => {
        const entries = changes.filter(([, n]) => positive ? n > 0 : n < 0);
        return entries.map(([name, n]) => (entries.length === 1 ? name : name[0]) + (n > 0 ? '+' : '') + n).join(' ');
    };
    const gain = line(true);
    drawAction(ctx, rect, gain.length > 4 ? gain : '试' + gain, {
        subLabel: comparison.showingAlternate ? '换回原配' : line(false),
        primary: false, fontSize: 27, subFontSize: 25
    });
}

function drawAuto(ctx, rect, comparison, hp) {
    if (comparison?.guardShift) return showGuardShift(ctx, rect, comparison);
    const alternate = comparison?.showingAlternate;
    const reason = comparison?.strike;
    if (reason?.retreat?.halfRetreat) {
        const loss = reason.afterLoss;
        drawAction(ctx, rect, alternate ? '换回守势' : '试进攻', {
            subLabel: alternate ? '原地免伤' : `损${loss}·余${hp - loss}`, primary: false,
            fontSize: 30, subFontSize: 27
        });
        return;
    }
    const gain = stats[comparison?.gain];
    const canSwitch = !!comparison?.alternate;
    const guard = comparison?.alternateIntent === 'guard';
    const first = comparison?.primaryStrike;
    const originalLoss = first?.afterLoss ?? comparison?.primaryLoss;
    const rescue = reason?.afterLoss < hp && originalLoss >= hp;
    const costly = guard && comparison.alternateLoss > originalLoss;
    const risk = n => n >= hp ? '倒下' : n ? '损' + n : '免伤';
    const label = !comparison ? '一键配骰' : !canSwitch ? '已配妥' : alternate ? (comparison.seal && !comparison.primaryLanding ? '回原地' : '换回原配')
        : comparison.seal ? '试借印' : rescue ? '试脱险' : costly && gain ? '试加' + gain : guard ? '试守势' : reason?.hits > 1 ? '试连斩'
        : reason ? (reason.tier === 2 ? '试斩妖' : '试破防') : '试加' + gain;
    const subLabel = !comparison ? '可再调整' : !canSwitch ? '可行动'
        : comparison.seal ? alternate ? (comparison.primaryLanding ? '回到进路' : '原地守势') : comparison.seal.replace('下回合', '')
        : costly ? alternate ? '原配' + risk(originalLoss) : '预演' + risk(comparison.alternateLoss)
        : alternate ? (guard ? '当前守势' : reason?.stop ? '留降伏' : gain ? '已加' + gain : '脱险走法')
        : first?.trade ? '原地免伤' : first ? '当前攻势' : comparison.detour ? '绕墙路线' : comparison.primaryIntent === 'approach' ? '当前靠近'
        : comparison.primaryIntent === 'guard' ? '当前守势' : '偏' + stats[comparison.recommended[0]];
    drawAction(ctx, rect, label, {
        subLabel, enabled: !comparison || canSwitch, primary: false, fontSize: 30, subFontSize: 27
    });
}

export function drawActionStrip({ ctx, state }, layout, next) {
    const { skillButton: skill, autoAssignBtn: auto } = layout;
    const showAuto = autoAssignVisible(state);
    const retry = state.school && (state.phase === 'energy' || state.phase === 'adventurer');
    const textX = state.practice ? skill.x : skill.x + skill.w + 12;
    const width = (showAuto || retry ? auto.x - 12 : auto.x + auto.w) - textX;
    if (state.revisit) {
        const { x, y, taken } = state.evidence;
        const left = state.monsters.filter(m => m.hp > 0).length;
        drawAction(ctx, skill, taken ? '已取证' : '先取证', {
            subLabel: taken ? (left ? `剩 ${left} 妖` : '已清场') : `${y + 1}行${x + 1}列`,
            variant: 'gold', fontSize: 28, subFontSize: 23
        });
    } else if (!state.practice) {
        const available = !state.travelling && !state.player.isMoving && state.turnSystem.classSystem.isSkillAvailable();
        const name = ClassData[state.player.class]?.skills[0].name || '秘术';
        drawAction(ctx, skill, name, {
            enabled: available, subLabel: skillStatus(state, available),
            variant: state.swordMasterArmed ? 'gold' : 'cinnabar', fontSize: 30, subFontSize: 27
        });
    }
    if (retry) {
        drawAction(ctx, auto, '重来', { primary: false, enabled: !state.player.isMoving, fontSize: 29 });
    } else if (showAuto && state.practice) {
        const correct = next?.target?.startsWith('tile:');
        const label = correct ? '已配妥' : state.stats.turnsTaken === 2 ? '试配一次' : '帮我配骰';
        drawAction(ctx, auto, label, { primary: false, enabled: !correct, fontSize: 27 });
    } else if (showAuto) drawAuto(ctx, auto, state.turnSystem.diceComparison, state.player.hp);
    const inspecting = inspectionTarget(state);
    // 遮挡教学沿用战斗栏，长按时让位给检视。其他练习步骤由教学浮窗绘制。
    if (state.practice && !next?.inline && !inspecting) return;
    const instruction = next && (state.school || next.inline || !state.turnSystem.diePreview);
    const lines = instruction && !inspecting ? [next.action, next.reason] : battleTip(state);
    const center = Math.round(textX + width / 2);
    drawPixelPlaque(ctx, textX, skill.y, width, skill.h, {
        bg: '#191523', border: COLORS.UI_BORDER_SUB,
        innerBorder: null, cut: 5, borderWidth: 2, shadowOffset: 2, cornerStuds: false
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.ACTIVE;
    const titleSize = lines[0].length <= 10 ? 30 : 28;
    const detailSize = lines[1].length <= 11 ? 28 : 26;
    ctx.font = `bold ${titleSize}px ${FONTS.UI}`;
    ctx.fillText(lines[0], center, skill.y + 26, width - 18);
    ctx.fillStyle = COLORS.TEXT;
    ctx.font = `${detailSize}px ${FONTS.UI}`;
    ctx.fillText(lines[1], center, skill.y + 61, width - 18);
}

// 长按期间只报告手指选中的这一只。射程外不能换成场内另一只同名妖物。
function inspectionSummary(state, enemy) {
    const { player, turn, turnSystem } = state;
    if (isGuide(state.riddle, enemy)) return `白标${enemy.name}要留着，仍会合击 · 攻${enemy.attack} 射程${enemy.range}`;
    if (spareOnRoute(state, enemy)) return '这条路须留它一命，斩它会换结局';
    if (keepWitness(state, enemy) && enemy.hp === 1) return '斩最后一妖前，先经过「证」字格';
    const distance = Math.max(Math.abs(player.x - enemy.x), Math.abs(player.y - enemy.y));
    if (!turnSystem.hasLineOfSight(player.x, player.y, enemy.x, enemy.y)) {
        const preview = visibleLanding(state)?.threat || state.threatPreview;
        const flanks = preview?.attackers?.some(a => a.id === enemy.id && (a.fromX !== a.toX || a.fromY !== a.toY));
        return flanks ? GameConfig.TEXT.SIGHT_FLANK : GameConfig.TEXT.SIGHT_BLOCKED;
    }
    if (distance > turn.range) return `这只距你 ${distance} 格，射程 ${turn.range} 格，需靠近`;
    const hits = availableHits(state, enemy);
    if (!hits) return `还差 ${enemy.defense - turn.subjugationRemaining} 降伏才能出剑`;
    const focus = turnSystem.shownStrike;
    if (focus?.stop && focus.monster.id === enemy.id) return `只攻${focus.hits}剑，留降伏触发地印保命`;
    const result = hits === enemy.hp ? '可斩灭' : `还剩 ${enemy.hp - hits} 血`;
    return `每剑耗 ${enemy.defense} 降伏，出 ${hits} 剑${result}`;
}

export function drawTurnSummary({ ctx, state }, tray, instruction) {
    const { turn, monsters, phase } = state;
    const count = monsters.filter(m => m.hp > 0).length;
    const x = Math.round(tray.x + tray.w / 2);
    const y = tray.y;
    const moving = phase === 'monster_move';
    let heading = moving ? '群妖移步' : count ? `轻功余 ${turn.footworkRemaining}     降伏余 ${turn.subjugationRemaining}     射程 ${turn.range} 格` : '清场完毕 · 阶梯已开';
    let body = '直走耗 2，斜走耗 3。点妖物一次出一剑';
    let hasTarget = false;
    const inspecting = inspectionTarget(state);
    const inspected = inspecting && monsters.find(m => m.id === inspecting && m.hp > 0);
    if (state.practice && !inspected) {
        // 浮窗已经给出当前动作。骰盘位置只保留本回合的实际余量。
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `bold 30px ${FONTS.UI}`;
        ctx.fillStyle = COLORS.PRIMARY;
        ctx.fillText(heading, x, Math.round(y + tray.h / 2), tray.w - 18);
        return;
    }
    if (!count && state.riddle) {
        [heading, body] = riddleClearTip(state);
    } else if (moving) body = state.riddle ? '妖物先移动，再结算合击' : '等待妖物行动结束，再掷下一轮骰子';
    else if (state.enteringStairs) body = state.evidence?.taken ? '带回旁证，抵达后可翻阅' : '本次移步已扣除轻功，无需再操作';
    else if (!count) body = state.onStairs ? '无需轻功，点脚下或下方按钮过层'
        : state.travelling ? '按实际点数赶路，轻功不足时自动收剑' : '可自动赶路，或手动配骰争取更少回合';
    else if (!inspected && state.turnSystem && !state.player.isMoving && state.school?.finishedAt == null) {
        const enemies = state.turnSystem.getMonstersInRange().filter(m => !isGuide(state.riddle, m) && !spareOnRoute(state, m));
        const cue = state.turnSystem.shownStrike;
        const expected = cue && (!state.selectedTile || cue.beforeMove) && cue.monster;
        const enemy = expected || enemies.find(m => turn.subjugationRemaining >= m.defense * m.hp)
            || enemies.find(m => turn.subjugationRemaining >= m.defense) || enemies[0];
        if (enemy) {
            hasTarget = true;
            const hits = Math.floor(turn.subjugationRemaining / enemy.defense);
            if (state.school?.pairId && hits) {
                body = '每剑耗对方防御值，先算出剑顺序';
            } else if (cue?.stop && expected === enemy) body = `只攻${cue.hits}剑，留降伏触发地印保命`;
            else if (keepWitness(state, enemy) && hits >= enemy.hp) body = '斩最后一妖前，先经过「证」字格';
            else if (hits === 0) body = `降伏还差 ${enemy.defense - turn.subjugationRemaining} 点才能再斩一剑`;
            else if (hits >= enemy.hp) body = `可击杀${enemy.name}，点它 ${enemy.hp} 次，每剑耗 ${enemy.defense} 降伏`;
            else body = `可斩 ${hits} 剑，每剑耗 ${enemy.defense} 降伏，${enemy.name}余血 ${enemy.hp}`;
        } else if (turn.footworkRemaining < 2) body = '轻功已不足一步，射程内没有目标';
    }
    if (state.selectedTile && !moving) {
        const cue = state.turnSystem?.shownStrike;
        if (cue?.retreat?.halfRetreat) body = `先走金框，攻${cue.hits}剑，留${cue.retreat.cost}轻功退一步`;
        else if (cue?.retreat && cue.tile.cost) body = `先走金框，出剑${cue.hits}次，再按新金框撤步`;
        else if (cue?.beforeMove || cue?.retreat) body = `先点金标${cue.hits}次，再点金框撤步`;
        else if (cue) body = '先走金框，再点金标妖物出剑';
        else if (state.selectedTile.halfRetreat) body = '退到金框，下回合轻功骰1点也能脱身';
        else if (state.selectedTile.withdraw) body = '已出剑，点金框撤步后再收剑';
    }
    if (!state.selectedTile && !moving && state.turnSystem?.shownStrike?.retreat?.halfRetreat) {
        const cue = state.turnSystem.shownStrike;
        body = `点金标${cue.hits}次，留${cue.retreat.cost}轻功退到新金框`;
    }
    if (state.turnSystem?.holdStrike && !moving) body = '留住降伏，收剑触发地印保命';
    if (state.riddle && !moving && !state.player.isMoving && count) {
        const { cleared, onLamp, guide, last } = riddleGoal(state);
        if (cleared && !onLamp) {
            body = guardedLampTip(state, last);
        } else if (cleared) {
            body = state.threatPreview.predictedDamage >= state.player.hp
                ? '原地收剑仍会倒下，先削减合击或避开反击' : '目标已达成，收剑挡住最后一击即可过关';
        } else if (guide && !hasTarget) {
            body = '白标引路人不可斩，设法绕过他的攻击';
        }
    }
    if (inspected) body = inspectionSummary(state, inspected);
    else if (instruction?.summary) body = instruction.summary;
    if (state.school?.finishedAt != null) {
        heading = count ? '试招未成' : '斩尽妖物';
        body = count ? '重来可再试同一副骰' : state.school.name;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 30px ${FONTS.UI}`;
    ctx.fillStyle = count ? COLORS.PRIMARY : '#80eed5';
    ctx.fillText(heading, x, y + 37);
    ctx.font = `28px ${FONTS.UI}`;
    ctx.fillStyle = COLORS.PARCHMENT;
    ctx.fillText(body, x, y + 80, tray.w - 18);
}
