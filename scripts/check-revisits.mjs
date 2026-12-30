// node scripts/check-revisits.mjs
// 开发用凭据与验证器同在 scripts/，微信与 Web 均不打包。游戏只读 RevisitDice.js。
// 每行依次为案、层、参考余血、取证回合、已知可过的首配、逐轮走法、地图与战斗校验值。
// 点号分回合。前三位是轻功、降伏、护体，随后每对是出剑格与敌人 A–D。
// 末位是收剑格，清场当刻直接结算，此位不用。格子用 y*6+x 的三十六进制表示。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { GameState } from '../js/GameState.js';
import { TurnSystem } from '../js/TurnSystem.js';
import { getCaseBoard } from '../js/levels/CaseBoards.js';
import { revisitDice } from '../js/levels/RevisitDice.js';

const cell = p => p.y * 6 + p.x;
const slots = ['footwork', 'subjugation', 'goldenBell'];

export function revisitRoutes() {
    const file = new URL('./revisit-routes.txt', import.meta.url);
    return readFileSync(file, 'utf8').trim().split(/\r?\n/).map(line => {
        const [id, floor, hp, found, choices, code, checksum] = line.split(' ');
        return { id: +id, floor: +floor, hp: +hp, found: +found, choices: choices.split(','), code, checksum };
    });
}

// 排除地名、文案和美术等无关变动，保留敌人行动顺序和所有地形。
function boardTrace(level) {
    const { gridSize, playerStart, exitPosition, walls, sigils, evidence, monsters } = level;
    return [
        gridSize.cols, gridSize.rows, cell(playerStart), cell(exitPosition),
        walls.map(cell).sort((a, b) => a - b), sigils.map(cell), cell(evidence), evidence.index,
        monsters.map(m => [m.id, m.type, cell(m), m.hp, m.attack, m.defense, m.speed, m.range])
    ];
}

function setup(id, floor, level) {
    const state = new GameState();
    Object.assign(state, {
        caseId: id, levelIndex: floor, grid: level.gridSize, walls: level.walls,
        exit: level.exitPosition, sigils: level.sigils, monsters: level.monsters
    });
    Object.assign(state.player, level.playerStart, {
        class: 'swordMaster', hp: 6, maxHp: 6, baseSpeed: 1, baseAttack: 2, baseDefense: 2, baseRange: 2
    });
    // 只注入固定骰序，保持普通异闻的地印、寻路、妖袭和下一轮结算。
    const rules = new TurnSystem(state);
    const roll = rules.rollEnergyDice.bind(rules);
    rules.rollEnergyDice = () => roll(false, revisitDice(id, floor, state.stats.turnsTaken));
    rules.startTurn();
    return rules;
}

function begin(rules, order, label) {
    const { state } = rules;
    assert.equal(state.phase, 'rolling', label);
    state.rollEndTime = 0;
    rules.update();
    assert.equal(state.phase, 'energy', label);
    assert.match(order, /^[1-6]{3}$/, label);
    slots.forEach((slot, index) => {
        const die = state.energyDice.find(d => !d.assignedTo && d.value === +order[index]);
        assert.ok(die && rules.assignDieToSlot(die.id, slot), label + ' 配骰 ' + order);
    });
    assert.ok(rules.beginAdventurerPhase(), label);
}

export function replayRevisit({ id, floor, code }, first = code.slice(0, 3)) {
    const level = getCaseBoard(id, floor);
    const trace = [boardTrace(level)];
    const rules = setup(id, floor, level);
    const { state } = rules;
    const living = () => state.monsters.some(m => m.hp > 0);
    const label = () => [id, floor, state.stats.turnsTaken, first].join('/');
    let found = 0;
    let stamps = 0;

    function move(key) {
        const pos = parseInt(key, 36);
        if (pos === cell(state.player)) return;
        const path = rules.findPathTo(pos % 6, Math.floor(pos / 6));
        assert.ok(path && rules.spendFootwork(path.cost), label() + ' 移动 ' + key);
        if (!found && living() && path.path.some(p => cell(p) === cell(level.evidence))) {
            found = state.stats.turnsTaken;
        }
        trace.push([path.cost, path.path.map(cell)]);
        Object.assign(state.player, { x: path.x, y: path.y });
        rules.updateMonsterIntents();
    }

    const turns = code.split('.');
    for (const [i, row] of turns.entries()) {
        assert.match(row, /^[1-6]{3}([0-9a-z][A-D])*[0-9a-z]$/, label());
        assert.equal(state.stats.turnsTaken, i + 1, label());
        begin(rules, i ? row.slice(0, 3) : first, label());
        for (let j = 3; j < row.length - 1; j += 2) {
            move(row[j]);
            const enemy = 'm' + ('ABCD'.indexOf(row[j + 1]) + 1);
            assert.ok(rules.attackMonster(enemy), label() + ' 出剑 ' + enemy);
            if (!living()) assert.equal(j, row.length - 3, label() + ' 清场后多余出剑');
        }
        if (!living()) {
            assert.equal(i, turns.length - 1, label());
            break;
        }
        move(row.at(-1));
        const threat = rules.calculateThreatPreview();
        if (threat.sigil) stamps++;
        const hp = state.player.hp;
        assert.ok(rules.executeEndTurn(), label());
        assert.equal(state.player.hp, hp - threat.predictedDamage, label() + ' 妖袭预演');
        assert.ok(state.player.hp > 0, label());
        const bonus = state.turnBonus;
        trace.push([threat.totalAttack, threat.defense, state.player.hp,
            bonus && [bonus.speed, bonus.attack, bonus.range], state.monsters.map(m => [cell(m), m.hp])]);
    }
    assert.ok(found && !living() && state.player.hp > 0, label() + ' 需先取证并存活清场');
    assert.equal(state.stats.skillsUsed, 0, label());
    assert.equal(state.levelSkillUsed, false, label());
    const checksum = createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 12);
    return { hp: state.player.hp, found, stamps, checksum, turns: turns.length };
}

function check() {
    const routes = revisitRoutes();
    assert.equal(routes.length, 144);
    let choices = 0;
    let turns = 0;
    let stamps = 0;
    for (const [i, route] of routes.entries()) {
        const label = route.id + '/' + route.floor;
        assert.equal(label, (1 + Math.floor(i / 3)) + '/' + [5, 9, 11][i % 3]);
        const openings = new Set(route.choices);
        const first = route.code.slice(0, 3);
        assert.ok(openings.size >= 2 && openings.size === route.choices.length && openings.has(first), label);
        for (const order of openings) {
            const result = replayRevisit(route, order);
            choices++;
            if (order !== first) continue;
            assert.equal(result.hp, route.hp, label);
            assert.equal(result.found, route.found, label);
            assert.ok(result.hp >= 2 && result.found <= 4, label);
            assert.equal(result.checksum, route.checksum, label + ' 地图或战斗过程变化');
            turns += result.turns;
            stamps += result.stamps;
        }
    }
    console.log('补证 ' + routes.length + ' 层，已验证 ' + choices + ' 种首配，每层至少两种。');
    console.log('参考路线共 ' + turns + ' 轮，触发地印 ' + stamps + ' 次，均在 4 轮内取证，清场余血至少 2。');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) check();
