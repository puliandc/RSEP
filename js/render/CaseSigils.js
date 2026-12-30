import { sigilCondition, sigilRule } from '../CaseSigils.js';
import { GameConfig } from '../GameConfig.js';
import { caseEvidence } from '../levels/CaseEvidence.js';
import { inspectionTarget, isFadingAt } from '../Interaction.js';
import { drawPixelPlaque } from './utils.js';

function currentBonus(bonus) {
    if (bonus?.speed) return `本回合轻功+${bonus.speed}`;
    if (bonus?.attack) return `本回合降伏+${bonus.attack}`;
    if (bonus?.range) return `本回合射程+${bonus.range}`;
    return '';
}

// 比较同一落点、同一批攻击。移步避开的合击不能算作地印减伤。
function guardNote(state, preview, landing) {
    const { totalAttack, defense, predictedDamage: loss, nextBreakpoint } = preview;
    const before = state.turn.goldenBellTotal;
    if (defense <= before || before < 1 || state.turnBonus || state.energyDice.some(d => !d.assignedTo)) return '';
    if (!totalAttack) {
        if (landing && state.threatPreview.totalAttack) return '，走位避开合击';
        return state.monsters.some(m => m.hp > 0) ? '，合击为零' : '';
    }
    const raw = Math.floor(totalAttack / before);
    if (!raw) return '，原本就能免伤';
    if (loss >= state.player.hp) return `，仍损${loss}，会倒下`;
    if (raw === loss) return `，仍损${loss}，护体差${nextBreakpoint - defense}点${loss === 1 ? '免伤' : '减伤'}`;
    const change = `（${before}→${defense}）`;
    if (!loss) return change + `合击${totalAttack}，少损${raw}`;
    if (raw >= state.player.hp) return change + `保住性命，仍损${loss}`;
    return change + `少损${raw - loss}，仍损${loss}`;
}

// 预演已计入从脚下到落点的轻功消耗。妖物行动后仍显示收剑时锁定的结果。
function sigilStatus(state, landing, condition) {
    if (state.phase === 'monster_move') {
        return state.sigilAtEnd ? `已收剑 · ${state.sigilAtEnd.text}` : '本次收剑未触发地印';
    }
    if (state.phase === 'rolling') return '配骰后可点印格预演';
    if (state.player.isMoving) return '停在印格上收剑，才能触发地印';
    const preview = landing ? landing.threat : state.threatPreview;
    const place = landing ? '落点' : '原地';
    if (preview?.sigil) return `${place}收剑 → ${preview.sigil}` + guardNote(state, preview, landing);
    if (condition) return `${place}在印上 · 条件未满足`;
    return landing ? '落点不在印上' : '停在印格上收剑，才能触发地印';
}

function sigilTip(state, rule, condition, landing) {
    const { evidence } = state;
    if (!evidence) return condition || rule.tip;
    if (state.revisit && !condition) return evidence.taken ? '已取证 · 斩尽妖物即可入册' : '取证 · 斩最后一妖前须经过「证」字格';
    if (evidence.taken) return condition ? `已取证 · ${condition}` : '旁证在身 · 抵达阶梯后入册';
    if (!condition) return '可选 · 趁妖物还在，经过「证」字格取证';
    return landing && landing.x === evidence.x && landing.y === evidence.y ? `可取证 · ${condition}` : condition;
}

function clearNotes(state) {
    const { evidence, caseId, isBoss } = state;
    if (state.fixedBattle || !state.monsters.length || state.monsters.some(m => m.hp > 0)) return null;
    if (evidence?.taken) {
        const title = caseEvidence(caseId).clues[evidence.index]?.title;
        return [title ? `取得旁证 · ${title}` : '旁证在身', '离开本层后收入手记'];
    }
    if (evidence) return ['此层未取证', '结案后可重访此层，单独取证'];
    return [isBoss ? '卷中有新的手记' : '前方古祠可歇脚',
        isBoss ? '踏入阶梯后翻开下一页' : '过层后可回春，或强化一项本领'];
}

export function drawSigilTip({ ctx, state }, layout) {
    const rule = sigilRule(state.caseId);
    if (!rule || state.practice || state.riddle || !state.sigils?.length) return;
    const { COLORS, FONTS } = GameConfig;
    const { x, w } = layout.diceTray;
    const y = GameConfig.UI.FLOOR_BAR_Y + 6;
    const center = Math.round(x + w / 2);
    const bonus = state.phase === 'monster_move' ? '' : currentBonus(state.turnBonus);
    const landing = state.turnSystem.plannedLanding || state.selectedTile;
    const preview = !state.player.isMoving && (state.phase === 'energy' || state.phase === 'adventurer');
    const clear = clearNotes(state);
    const condition = !clear && preview ? sigilCondition(state, landing || state.player, landing?.cost) : null;
    const pending = condition && rule.usesDice && state.phase === 'energy' && state.energyDice.some(d => !d.assignedTo);
    const status = pending ? `${landing ? '落点' : '原地'}在印上 · 配齐再看印效`
        : clear ? clear[1] : sigilStatus(state, landing, condition);
    ctx.save();
    ctx.fillStyle = COLORS.BACKGROUND_OVERLAY;
    ctx.fillRect(x, y - 16, w, 62);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 26px ${FONTS.UI}`;
    ctx.fillStyle = rule.color;
    ctx.fillText(clear ? clear[0] : sigilTip(state, rule, pending ? rule.tip : condition, landing), center, y, w - 16);
    ctx.fillStyle = COLORS.TEXT;
    ctx.font = `25px ${FONTS.UI}`;
    ctx.fillText(!clear && bonus ? `${bonus}  ·  ${status}` : status, center, y + 30, w - 16);
    ctx.restore();
}

// 只用这次配骰的实际可达格。走到证格后必须能一气斩完，不能依赖下轮骰面。
export function evidenceTip(state, moves) {
    const { evidence, player, phase, turnSystem, turn, ui } = state;
    if (!state.caseId || state.fixedBattle || !moves?.length || !evidence || evidence.taken
        || (phase !== 'energy' && phase !== 'adventurer') || state.travelling || player.isMoving
        || ui.draggingDiceId || ui.selectedDiceId || inspectionTarget(state) || isFadingAt(state, evidence.x, evidence.y)
        || state.energyDice.some(d => !d.assignedTo)) return null;
    const [last, other] = state.monsters.filter(m => m.hp > 0);
    if (other || !last || turn.subjugationRemaining < last.defense * last.hp) return null;
    const onClue = t => t.x === evidence.x && t.y === evidence.y;
    const tile = moves.find(onClue);
    if (!tile || tile.cost > turn.footworkRemaining || !turnSystem.getMonstersInRange(tile).includes(last)) return null;
    const ready = phase === 'adventurer';
    const landing = ready ? state.selectedTile : turnSystem.plannedLanding;
    if (landing && !onClue(landing) && !turnSystem.shownStrike) return null;
    const selected = landing && onClue(landing);
    const action = selected ? '走金框取证' : ready ? '可先点「证」字格' : '可先取证，再斩妖';
    const reason = ready || selected ? `再点${last.name}${last.hp}次，清场` : `走「证」耗${tile.cost}轻功 · ${last.hp}剑清场`;
    return { action, reason };
}

// 放在左下，避开左上角的拟/走章和右下角的轻功标价。人物在这层之后绘制。
export function drawSigils({ ctx, state }, offer) {
    const rule = sigilRule(state.caseId);
    if (!rule || state.practice || state.riddle || !state.sigils?.length) return;
    const { TILE_SIZE, GRID_OFFSET_X, GRID_OFFSET_Y, FONTS, COLORS } = GameConfig;
    ctx.save();
    ctx.font = `bold 26px ${FONTS.UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const tile of state.sigils) {
        const x = Math.round(GRID_OFFSET_X + tile.x * TILE_SIZE + 8);
        const y = Math.round(GRID_OFFSET_Y + (tile.y + 1) * TILE_SIZE - 44);
        drawPixelPlaque(ctx, x, y, 32, 34, {
            bg: COLORS.BACKGROUND, border: rule.color, innerBorder: null,
            cut: 5, borderWidth: 2, shadowOffset: 2, cornerStuds: false
        });
        ctx.fillStyle = rule.color;
        ctx.fillText(rule.label, x + 16, y + 18);
        if (state.evidence && !state.evidence.taken && state.evidence.x === tile.x && state.evidence.y === tile.y
            && state.monsters.some(m => m.hp > 0)) {
            const inset = offer ? 4 : 0;
            const size = 36 + 2 * inset;
            ctx.fillStyle = offer ? '#baffeb' : '#102425';
            ctx.fillRect(x + 49 - inset, y - 48 - inset, size, size);
            ctx.strokeStyle = offer ? '#12473f' : '#aeffed';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 49 - inset, y - 48 - inset, size, size);
            ctx.fillStyle = offer ? '#0f3b33' : '#aeffed';
            if (offer) ctx.font = `bold 32px ${FONTS.UI}`;
            ctx.fillText('证', x + 67, y - 29);
            if (offer) ctx.font = `bold 26px ${FONTS.UI}`;
        }
    }
    ctx.restore();
}
