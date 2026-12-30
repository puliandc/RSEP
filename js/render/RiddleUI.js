import { studyResult } from '../StudyBook.js';
import { isGuide, protectsGuide, riddleGoal, targetsChief } from '../RiddleGoal.js';
import { hintLayout, riddleResultButtons } from '../ArchiveLayout.js';
import { alternateFate } from '../levels/CasePicks.js';
import { lanternFate, readingTip } from '../levels/LanternFates.js';
import { lanternEpilogue, letterCase } from '../levels/LanternEpilogues.js';
import { RIDDLE_COUNT } from '../CaseBook.js';
import { GameConfig } from '../GameConfig.js';
import { drawAction } from './ui/ButtonComponent.js';
import DieComponent from './ui/DieComponent.js';
import { drawCinnabarSeal, drawPixelPlaque } from './utils.js';

const { COLORS, FONTS, GRID_OFFSET_X, GRID_OFFSET_Y, TILE_SIZE, UI } = GameConfig;
export const goals = {
    clear: '清场后收剑',
    hunt: '斩首妖后收剑',
    light: '斩首妖 · 灯上收剑',
    return: '清场 · 灯上收剑',
    spare: '只留白标 · 站灯',
    escort: '斩首留白标 · 站灯'
};
const jade = '#89efdb';
const coral = '#ff9981';
const gold = '#ffe190';

export { hintLayout };

function label(ctx, text, x, y, size, color = COLORS.TEXT, width = 590) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px ${size >= 38 ? FONTS.TITLE : FONTS.UI}`;
    ctx.fillText(text, Math.round(x), Math.round(y), width);
}

export function riddleActionText(state) {
    const { ready, cleared, onLamp, last } = riddleGoal(state);
    const loss = state.threatPreview.predictedDamage;
    if (loss >= state.player.hp) return '原地收剑会倒下';
    if (ready && state.riddle.keepHp) {
        const remaining = state.player.hp - loss;
        return remaining >= state.riddle.keepHp ? `余 ${remaining} 点，守住本折` : `可破局，余 ${remaining} 点未达标`;
    }
    if (ready) return loss ? `可破局，将损 ${loss} 道行` : '收剑即可破局';
    if (!last && state.riddle.keepHp && state.player.hp >= state.riddle.keepHp && state.player.hp - loss < state.riddle.keepHp) {
        return `原地损${loss}点，守不住本折`;
    }
    if (!last) return loss ? `原地将损 ${loss} 点道行` : '本回合原地免伤';
    if (cleared && !onLamp) return '未到灯，收剑将判负';
    return targetsChief(state.riddle) ? '首妖未斩，收剑将判负' : '未清场，收剑将判负';
}

function position(point) {
    return `${point.x + 1}列${point.y + 1}行`;
}

function progress(state) {
    const { riddle } = state;
    const { chief, left, onLamp, ready } = riddleGoal(state);
    const target = targetsChief(riddle)
        ? (chief ? `红旗首妖余${chief.hp}血` : '首妖已斩')
        : (left ? `待斩${left}妖` : protectsGuide(riddle) ? '已留引路人' : '已清场');
    const lamp = riddle.lamp;
    const status = lamp ? (onLamp ? '已到灯' : '未到灯') : '须存活';
    return { ready, target, onLamp, text: `${target} · ${status}` };
}

// 右上角留给灯，左上角仍可盖落点印，右下角保留轻功消耗。
function lantern(ctx, x, y) {
    ctx.beginPath();
    ctx.moveTo(x + 53, y + 9);
    ctx.lineTo(x + 91, y + 9);
    ctx.lineTo(x + 91, y + 58);
    ctx.moveTo(x + 9, y + 54);
    ctx.lineTo(x + 9, y + 91);
    ctx.lineTo(x + 39, y + 91);
    ctx.strokeStyle = '#633014';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = '#ffe689';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#592313';
    ctx.fillRect(x + 59, y + 12, 24, 46);
    ctx.fillRect(x + 52, y + 18, 38, 34);
    ctx.fillStyle = '#ffbc3b';
    ctx.fillRect(x + 55, y + 21, 32, 28);
    ctx.fillRect(x + 69, y + 54, 4, 8);
    label(ctx, '灯', x + 71, y + 35, 26, '#4c180c');
}

export function drawRiddleMarks({ ctx, state }) {
    const { riddle } = state;
    if (!riddle) return;
    ctx.save();
    const lamp = riddle.lamp;
    if (lamp) lantern(ctx, GRID_OFFSET_X + lamp.x * TILE_SIZE, GRID_OFFSET_Y + lamp.y * TILE_SIZE);
    const guide = state.monsters.find(m => isGuide(riddle, m) && m.hp > 0);
    if (guide) {
        const x = Math.round(GRID_OFFSET_X + (guide.visualX ?? guide.x) * TILE_SIZE);
        const y = Math.round(GRID_OFFSET_Y + (guide.visualY ?? guide.y) * TILE_SIZE);
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#132235';
        ctx.strokeRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#faf6ed';
        ctx.strokeRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
    }
    const chief = targetsChief(riddle) && state.monsters.find(m => m.id === 'm1' && m.hp > 0);
    if (chief) {
        const x = Math.round(GRID_OFFSET_X + (chief.visualX ?? chief.x) * TILE_SIZE);
        const y = Math.round(GRID_OFFSET_Y + (chief.visualY ?? chief.y) * TILE_SIZE);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#ff4436';
        ctx.strokeRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        // 两侧指向首妖的朱金旗记，避开上下两排状态数字。
        for (const side of [1, -1]) {
            const edge = side === 1 ? x : x + TILE_SIZE;
            ctx.fillStyle = '#ae1f14';
            ctx.fillRect(edge, y + 35, side * 10, 42);
            ctx.fillStyle = '#ffec9c';
            for (let i = 0; i < 4; i++) {
                ctx.fillRect(edge + side * (i * 4), y + 42 + i * 4, side * 4, 28 - i * 8);
            }
        }
    }
    ctx.restore();
}

const nextDice = [0, 1, 2].map(i => new DieComponent({
    x: 542 + i * 54, y: UI.FLOOR_BAR_Y + 5, width: 38, height: 38
}, 1));

function drawTurnBar(ctx, state) {
    const turns = state.riddle.rolls;
    const turn = state.stats.turnsTaken;
    const y = UI.FLOOR_BAR_Y;
    ctx.fillStyle = '#17131f';
    ctx.fillRect(32, y, 686, 50);
    label(ctx, `第 ${turn} / ${turns.length} 回合`, 149, y + 26, 28, gold);
    for (let i = 0; i < turns.length; i++) {
        ctx.fillStyle = i < turn ? COLORS.PRIMARY : '#5a4c40';
        ctx.fillRect(249 + i * 30, y + 22, 24, 8);
    }
    const next = turns[turn];
    if (next) {
        label(ctx, '下回合', 467, y + 26, 26);
        nextDice.forEach((die, i) => {
            die.setValue(next[i]);
            die.draw(ctx);
        });
    } else {
        const final = state.riddle.keepHp ? `末轮 · 至少余 ${state.riddle.keepHp} 点道行` : '末回合 · 收剑后须存活';
        label(ctx, final, 540, y + 26, 27, gold);
    }
}

export function drawRiddleStrip({ ctx, state }, layout, cue) {
    const { skillButton: hint, autoAssignBtn: restart } = layout;
    const x = hint.x + hint.w + 12;
    const width = restart.x - x - 12;
    const status = progress(state);
    const enabled = (state.phase === 'energy' || state.phase === 'adventurer') && !state.player.isMoving;
    ctx.save();
    const guide = state.ui.riddleGuide;
    const branch = guide?.branch;
    const goal = state.riddle.keepHp;
    const short = goal - state.player.hp;
    const route = goal ? (short > 0 ? `差${short}点` : `保${goal}点`)
        : branch ? (branch === 'slay' ? '斩' : '留') + state.riddle.monsters[2].name : '';
    drawAction(ctx, hint, guide ? '停指引' : '提示', {
        primary: false, enabled, fontSize: guide ? 29 : 32, subLabel: route, subFontSize: 25
    });
    drawAction(ctx, restart, '重来', { primary: false, enabled });
    drawPixelPlaque(ctx, x, hint.y, width, hint.h, {
        bg: '#191523', border: status.ready ? jade : COLORS.UI_BORDER_SUB,
        innerBorder: null, shadowOffset: 2, cornerStuds: false, borderWidth: 2
    });
    const highlight = cue ? !cue.off : status.ready;
    label(ctx, cue?.title || goals[state.riddle.kind], x + width / 2, hint.y + 26, 28, cue?.off ? coral : gold, width - 18);
    label(ctx, cue?.body || status.text, x + width / 2, hint.y + 61, 26, highlight ? jade : COLORS.TEXT, width - 18);
    drawTurnBar(ctx, state);
    ctx.restore();
}

function veil(ctx) {
    ctx.fillStyle = 'rgba(8, 6, 15, 0.89)';
    ctx.fillRect(0, 0, GameConfig.DESIGN_WIDTH, GameConfig.DESIGN_HEIGHT);
}

function resultLines(state, won) {
    const { riddle, player, lastHit } = state;
    const { target, onLamp } = progress(state);
    if (won) {
        const letter = letterCase(riddle.id);
        const deed = riddle.lamp ? `${target}，灯上收剑` : `${target}，安然收剑`;
        return [deed, player.hp === riddle.hp ? '道行未损，分毫不差' : `收剑后尚余 ${player.hp} 点道行`,
            letter ? `灯下有信 · 《${lanternEpilogue(letter).title}》`
                : riddle.id === RIDDLE_COUNT ? '已至末题，可回目录重温旧局' : '可翻看解法，对照自己的走法'];
    }
    if (riddleGoal(state).lostGuide) {
        return ['引路人已倒下', '白标虽会攻击你，却是唯一的掌灯人', '绕开白标，或留足护体再收剑'];
    }
    if (player.hp <= 0) {
        const hit = lastHit ? `合击 ${lastHit.attack} ÷ 护体 ${lastHit.defense}，损 ${lastHit.damage} 道行` : '收剑时没能挡住合击';
        return ['道行耗尽', hit, '试试换个落点，或把大骰留给护体'];
    }
    const tip = protectsGuide(riddle) ? '留下白标引路人，站灯后还要挡住合击'
        : targetsChief(riddle) ? '两侧有红旗的是首妖，其余妖物可留' : '优先找能连续击中多只妖物的落点';
    return [`回合已尽 · ${target}`, onLamp ? '收剑前还需再出剑' : `收剑时未站在灯上（${position(riddle.lamp)}）`,
        onLamp ? tip : '留足回灯的轻功，直走耗 2，斜走耗 3'];
}

export function drawRiddleResult({ ctx, state }, endLayout) {
    const { panel, retryBtn, menuBtn, recoverBtn } = endLayout;
    const { riddle } = state;
    const won = state.phase === 'riddle_win';
    const study = state.archive?.study && studyResult(state);
    const picks = state.archive?.picks;
    const letter = won && (letterCase(riddle.id) || (picks && !picks.next));
    const last = won && riddle.id === RIDDLE_COUNT && !letter;
    const cx = Math.round(panel.x + panel.w / 2);
    const top = panel.y;
    const [reason, detail, tip] = resultLines(state, won);
    ctx.save();
    veil(ctx);
    drawPixelPlaque(ctx, panel.x, top, panel.w, recoverBtn.y + recoverBtn.h + 30 - top, {
        border: won ? COLORS.PRIMARY : COLORS.UI_BORDER_SUB, cut: 10
    });
    label(ctx, `第 ${riddle.id} 题 · ${riddle.name}`, cx, top + 60, 30, COLORS.PARCHMENT);
    drawCinnabarSeal(ctx, cx - 43, top + 115, 86, won ? '破' : '思', won ? '#b82d20' : '#493752');
    if (won) {
        for (const side of [-1, 1]) {
            ctx.fillStyle = COLORS.PRIMARY;
            ctx.fillRect(cx + side * 76, top + 156, side * 142, 4);
            ctx.fillRect(cx + side * 232, top + 151, side * 14, 14);
        }
    }
    const heading = won && picks?.ids.includes(riddle.id) ? `已点亮 ${picks.done} / 7 灯` : won ? '此局已破' : '此局未破';
    label(ctx, study ? study.heading : heading, cx, top + 263, 48, won ? gold : COLORS.TEXT);
    label(ctx, reason, cx, top + 353, 35, won ? jade : coral);
    label(ctx, detail, cx, top + 412, 29);
    ctx.fillStyle = COLORS.UI_BORDER_SUB;
    ctx.fillRect(cx - 271, top + 464, 542, 2);
    label(ctx, `用去 ${state.stats.turnsTaken} / ${riddle.rolls.length} 回合　·　${goals[riddle.kind]}`,
        cx, top + 522, 28, COLORS.PARCHMENT);
    const fate = won && lanternFate(riddle, state.monsters);
    const unsaved = won && state.bookReadError ? '临时案册，回案册重读'
        : won && state.bookSaveError ? '暂未保存，回案册重试' : null;
    if (fate) {
        const third = state.monsters.find(m => m.id === 'm3');
        const decision = (third.hp ? '留下' : '斩') + third.name;
        const next = unsaved || readingTip(state.book, riddle);
        const note = '本次' + decision + (next ? ' · ' + next : '');
        label(ctx, fate, cx, top + 577, 28, gold, panel.w - 42);
        label(ctx, note, cx, top + 625, 27, state.bookSaveError ? coral : jade);
    } else {
        const note = won && study ? study.tip || state.archive.study.group.question : tip;
        label(ctx, unsaved || note, cx, top + 592, 28, unsaved ? coral : gold);
    }
    if (study) {
        drawAction(ctx, retryBtn, study.primary[0]);
        drawAction(ctx, menuBtn, study.secondary[0], { primary: false });
    } else if (last) {
        drawAction(ctx, { ...retryBtn, w: menuBtn.x + menuBtn.w - retryBtn.x }, '回目录');
    } else {
        const advance = picks ? `第${picks.ids.indexOf(picks.next) + 1}局` : '下一题';
        drawAction(ctx, retryBtn, letter ? '读余话' : won ? advance : '重来');
        drawAction(ctx, menuBtn, picks ? '回七局' : '回目录', { primary: false });
    }
    const { alternate, hint, paired } = riddleResultButtons(state, endLayout);
    if (alternate) drawAction(ctx, alternate, paired ? '回看两途' : '另试一途', { primary: false });
    drawAction(ctx, hint, '看解法', { primary: false });
    ctx.restore();
}

function token(ctx, x, y, text, color, width = 40) {
    ctx.fillStyle = color;
    ctx.fillRect(x - width / 2, y - 20, width, 40);
    label(ctx, text, x, y + 1, width === 40 ? 28 : 24, '#181420');
}

// 仅标落点与操作序号。长距离移动由寻路完成，直连两格可能误画穿墙路线。
function drawDiagram(ctx, riddle, turn) {
    const { rows, cols } = riddle.gridSize;
    const x = i => 152 + i * 64;
    const y = i => 312 + i * 64;
    const player = turn?.player || riddle.playerStart;
    const monsters = turn?.monsters || riddle.monsters;
    label(ctx, '列', 88, 246, 25, gold);
    label(ctx, '行', 88, 695, 25, gold);
    for (let col = 0; col < cols; col++) label(ctx, String(col + 1), x(col), 246, 27, gold);
    for (let row = 0; row < rows; row++) {
        label(ctx, String(row + 1), 88, y(row), 27, gold);
        for (let col = 0; col < cols; col++) {
            ctx.fillStyle = (col + row) % 2 ? '#403548' : '#493f50';
            ctx.fillRect(x(col) - 31, y(row) - 31, 62, 62);
        }
    }
    for (const wall of riddle.walls) token(ctx, x(wall.x), y(wall.y), '墙', '#b4adbe');
    // 先斩再落脚或多次出剑都保留原敌位。与下方文字共用一个步序。
    const pieces = new Map();
    function add(point, mark, color) {
        const key = point.y * cols + point.x;
        if (!pieces.has(key)) pieces.set(key, []);
        pieces.get(key).push({ mark, color });
    }
    add(player, '我', jade);
    for (const m of monsters) {
        const chief = targetsChief(riddle) && m.id === 'm1';
        if (isGuide(riddle, m)) add(m, '留', '#faf6ed');
        else add(m, chief ? '首' : '妖', chief ? coral : '#f2baa9');
    }
    turn?.steps.forEach((step, i) => {
        const target = step.attack ? monsters.find(m => m.id === step.attack) : step;
        add(target, String(i + 1), step.attack ? coral : jade);
    });
    const lamp = riddle.lamp;
    if (lamp) {
        ctx.lineWidth = 4;
        ctx.strokeStyle = gold;
        ctx.strokeRect(x(lamp.x) - 28, y(lamp.y) - 28, 56, 56);
        if (!pieces.has(lamp.y * cols + lamp.x)) label(ctx, '灯', x(lamp.x), y(lamp.y), 27, gold);
    }
    for (const [key, cell] of pieces) {
        const cx = x(key % cols);
        const cy = y(Math.floor(key / cols));
        cell.forEach(({ mark, color }, i) => {
            if (cell.length === 1) token(ctx, cx, cy, mark, color);
            else if (cell.length === 2) token(ctx, cx + (i ? 13 : -13), cy, mark, color, 24);
            else {
                const left = cx + (i % 2 ? 1 : -25);
                const top = cy + (i < 2 ? -25 : 1);
                ctx.fillStyle = color;
                ctx.fillRect(left, top, 24, 24);
                label(ctx, mark, left + 12, top + 13, 22, '#181420');
            }
        });
    }
}

function drawLegend(ctx, riddle, turn) {
    const keys = [['我', '起点', jade], ['妖', '妖物', '#f2baa9']];
    if (targetsChief(riddle)) keys.push(['首', '首妖', coral]);
    if (protectsGuide(riddle)) keys.push(['留', '引路人', '#faf6ed']);
    if (riddle.lamp) keys.push(['灯', '灯格', gold]);
    const firstMove = turn?.steps.findIndex(step => !step.attack);
    const firstStrike = turn?.steps.findIndex(step => step.attack);
    if (firstMove >= 0) keys.push([String(firstMove + 1), '移动', jade]);
    if (firstStrike >= 0) keys.push([String(firstStrike + 1), '出剑', coral]);
    keys.forEach(([mark, text, color], i) => {
        const y = 472 + (i - (keys.length - 1) / 2) * (keys.length > 6 ? 54 : keys.length > 5 ? 62 : 76);
        token(ctx, 557, y, mark, color);
        label(ctx, text, 630, y, 27);
    });
}

// 委托的思路页只给首步和取舍。预留量取自参考配法，绕墙时不能按两格直线距离推算。
function letterClue({ stats }, { steps, dice, monsters, power }) {
    const first = steps[0];
    const strike = steps.find(step => step.attack);
    const enemy = strike && monsters.find(m => m.id === strike.attack);
    const moves = steps.filter(step => !step.attack).length;
    const speed = stats.speed + dice[0];
    const opening = first.attack
        ? `${enemy.name}防${enemy.defense}，基础降伏${stats.attack}，${moves ? '先攻再走' : '原地出剑'}`
        : `先到${position(first)}，备${speed}点轻功${moves > 1 ? '分' + moves + '次走' : ''}`;

    if (enemy && steps.filter(step => step.attack === enemy.id).length > 1) {
        return [opening, `${enemy.name}防${enemy.defense}，两剑要${enemy.defense * 2}点降伏`];
    }
    if (!power) {
        if (!enemy) return [opening, '此处收剑能避开合击，小骰可给护体'];
        const cost = first.attack ? `备${speed}点轻功` : `${enemy.name}防${enemy.defense}`;
        return [opening, `${cost}，出剑后再移步可避开合击`];
    }

    // 换用较小的护体骰，原走法的轻功和降伏只会增加，同一落点的合击可直接比较。
    const guard = dice[2];
    const lower = Math.max(0, ...dice.filter(value => value < guard));
    const loss = value => Math.floor(power / (stats.defense + value));
    if (lower > 0 && loss(lower) > loss(guard)) {
        const result = loss(guard) ? '损' + loss(guard) : '免伤';
        return [opening, `若合击${power}，护体配${guard}${result}，配${lower}损${loss(lower)}`];
    }
    if (enemy && !first.attack && enemy.defense > stats.attack) {
        return [opening, `${enemy.name}防${enemy.defense}，基础降伏${stats.attack}，还差${enemy.defense - stats.attack}点`];
    }
    const result = loss(guard) ? `护体${stats.defense + guard}损${loss(guard)}道行` : `护体达到${power + 1}就能免伤`;
    return [opening, `若合击${power}，${result}`];
}

function drawClue(ctx, riddle, book, solution) {
    const hunt = targetsChief(riddle);
    const condition = riddle.keepHp ? `，至少余${riddle.keepHp}点` : '并存活';
    label(ctx, `${riddle.rolls.length} 回合内 · ${goals[riddle.kind]}${condition}`, 375, 733, 30, gold);
    const letter = letterCase(riddle.id) || alternateFate(riddle.id);
    drawPixelPlaque(ctx, 68, 773, 614, 126, { bg: COLORS.UI_PANEL_INNER, borderWidth: 2 });
    const [opening, reason] = letter ? letterClue(riddle, solution[0]) : [riddle.hint, riddle.reason];
    label(ctx, opening, 375, 812, 30, jade, 566);
    label(ctx, reason, 375, 862, 28, COLORS.PARCHMENT, 566);
    const goal = alternateFate(riddle.id) ? `斩红旗首妖，留白标，${riddle.monsters[2].name}去留决定结局`
        : protectsGuide(riddle) ? (hunt ? '斩红旗首妖，白标必须留，第三只可留' : '只留下白标引路人，其余两妖都要斩')
        : hunt ? '两侧有红旗的是首妖，其余妖物可留' : '消灭所有妖物，每剑削去一点血';
    label(ctx, goal, 375, 936, 27);
    const next = readingTip(book, riddle);
    const tip = next ? `灯在${position(riddle.lamp)} · ${next}`
        : riddle.lamp ? `收剑时站在灯上，灯在${position(riddle.lamp)}` : '直走一格耗 2 轻功，斜走耗 3';
    label(ctx, tip, 375, 988, 27);
    label(ctx, protectsGuide(riddle) ? '引路人也会合击，留足护体或绕到墙后' : '提示和解法可随时查看，不消耗回合',
        375, 1044, 26, COLORS.PARCHMENT_DARK);
}

function drawSolution(ctx, riddle, turn) {
    const [speed, attack, defense] = turn.dice;
    label(ctx, `轻功配 ${speed}`, 171, 731, 31, jade);
    label(ctx, `降伏配 ${attack}`, 375, 731, 31, coral);
    label(ctx, `护体配 ${defense}`, 579, 731, 31, '#abdaff');
    ctx.fillStyle = COLORS.UI_BORDER_SUB;
    ctx.fillRect(85, 768, 580, 2);
    if (!turn.steps.length) label(ctx, '本回合不动，直接收剑', 375, 897, 29, jade);
    turn.steps.forEach((step, i) => {
        const y = 897 + (i - (turn.steps.length - 1) / 2) * 44;
        let instruction;
        if (step.attack) {
            const target = turn.monsters.find(m => m.id === step.attack);
            instruction = `攻击${position(target)}的${target.name}`;
        } else {
            instruction = `移到${position(step)}`;
        }
        label(ctx, `${i + 1}　${instruction}`, 375, y, 29, step.attack ? coral : jade);
    });
    const guard = riddle.stats.defense + defense;
    label(ctx, `收剑 · 合击 ${turn.power} ÷ 护体 ${guard}，损 ${Math.floor(turn.power / guard)} 道行`, 375, 1049, 28, gold);
}

function drawBranches(ctx, state, shortcuts, page) {
    const { ui: { dialog }, riddle, book } = state;
    const name = riddle.monsters[2].name;
    const mask = book?.readings?.[riddle.id] || 0;
    for (const route of ['keep', 'slay']) {
        const keep = route === 'keep';
        const found = mask & (keep ? 1 : 2);
        const key = shortcuts ? (keep ? ' · 1' : ' · 2') : '';
        drawAction(ctx, hintLayout[route], (keep ? '留' : '斩') + name, {
            subLabel: (found ? '已收' : '待解') + key, primary: dialog.branch === route, fontSize: 33, subFontSize: 24
        });
    }
    const heading = page ? `第 ${page} / ${riddle.rolls.length} 回合初` : `${riddle.id} · ${riddle.name}`;
    const fork = page === dialog.fork ? '从这里分路' : `第 ${dialog.fork} 回合分路`;
    label(ctx, `${heading}　·　${fork}`, 375, 199, 28, COLORS.PARCHMENT, 618);
}

export function drawRiddleHint({ ctx, state, showShortcuts }) {
    const { riddle, ui: { dialog } } = state;
    if (dialog?.kind !== 'riddleHint') return;
    const solution = dialog.branch === 'slay' && dialog.slay || riddle.solution;
    const total = solution.length;
    const page = Math.max(0, Math.min(total, dialog.page || 0));
    const turn = solution[page - 1];
    ctx.save();
    veil(ctx);
    const top = dialog.slay ? 44 : 78;
    drawPixelPlaque(ctx, 36, top, 678, 1238 - top, { cut: 12, shadowOffset: 8 });
    if (dialog.slay) drawBranches(ctx, state, showShortcuts, page);
    else {
        const heading = riddle.keepHp ? `保住 ${riddle.keepHp} 点道行` : turn ? '参考解法' : '破局思路';
        label(ctx, heading, 375, 137, 44, gold);
        const subtitle = turn ? `第 ${page} / ${total} 回合 · 起手局面` : `第 ${riddle.id} 题 · ${riddle.name} · 开局`;
        label(ctx, subtitle, 375, 195, 28, COLORS.PARCHMENT);
    }
    drawDiagram(ctx, riddle, turn);
    drawLegend(ctx, riddle, turn);
    if (turn) drawSolution(ctx, riddle, turn);
    else drawClue(ctx, riddle, state.book, solution);
    drawAction(ctx, hintLayout.previous, page <= 1 ? '回思路' : '上一回合', { primary: false, enabled: page > 0, fontSize: 29 });
    drawAction(ctx, hintLayout.next, !page ? '看解法' : page < total ? '下一回合' : '已到末页', { enabled: page < total, fontSize: 29 });
    const replay = state.phase === 'riddle_win' || state.phase === 'riddle_lost';
    drawAction(ctx, hintLayout.guide, replay ? '跟着重来' : '跟着走', {
        primary: false, fontSize: 29, subLabel: showShortcuts ? '逐步 · G' : '逐步指引', subFontSize: 24
    });
    drawAction(ctx, hintLayout.close, '收起', { primary: page === total, fontSize: 30 });
    ctx.restore();
}
