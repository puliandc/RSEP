// @vitest-environment node
import assert from 'node:assert/strict';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { resultTarget } from '../../js/Interaction.js';
import { getRiddle } from '../../js/levels/Riddles.js';
import { tales } from '../../js/levels/Tales.js';
import { createRiddleGuide, guideStep } from '../../js/RiddleGuide.js';
import { duels } from '../../js/levels/Duels.js';
import { BookImages } from '../../js/BookImages.js';
import { loadBook, notePlay } from '../../js/CaseBook.js';
import { captureFloor } from '../../js/FloorCheckpoint.js';
import { extraRiddle } from '../../js/levels/CasePicks.js';
import { GameState } from '../../js/GameState.js';

// 使用 Main 的正式事件绑定和移动完成回调。测试不绘图、下载资源或触发输入事件。
vi.mock('../../js/render/Renderer.js', () => ({ Renderer: class { render() {} } }));

function openBook() {
    vi.useFakeTimers();
    vi.stubGlobal('document', { getElementById: () => ({ requestAnimationFrame() {} }) });
    for (const method of ['loadUiImage', 'loadSprites', 'loadTiles']) {
        vi.spyOn(Main.prototype, method).mockResolvedValue();
    }
    vi.spyOn(BookImages.prototype, 'open').mockResolvedValue();
    const old = new GameState();
    Object.assign(old.player, { class: 'geomancer', hp: 4, baseSpeed: 2, baseAttack: 1, baseDefense: 1, baseRange: 2 });
    const floor = { ...captureFloor(old, 3), reviveUsed: true };
    const values = new Map([['rsep_floor_v1', JSON.stringify(floor)], ['rsep_audio_muted', '1']]);
    vi.stubGlobal('localStorage', {
        getItem: key => values.get(key),
        setItem: vi.fn((key, value) => values.set(key, value)),
        removeItem: vi.fn(key => values.delete(key))
    });

    const game = new Main();
    game.gameState.rewardVideoAvailable = true;
    vi.spyOn(game.rewardedVideo, 'show').mockResolvedValue('completed');
    vi.spyOn(game, 'recordRunEnd');
    vi.spyOn(game.journeys, 'riddleFinish');
    const stairs = [];
    game.eventBus.on('TOAST_SHOW', ({ message }) => {
        if (message.includes('阶梯')) stairs.push(game.gameState.riddle?.id);
    });
    game.journeys.open();
    game.journeys.browse('collection', 'riddles');
    return { game, state: game.gameState, floor, stairs };
}

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function tick(game, ms = 1000) {
    vi.advanceTimersByTime(ms);
    game.loop();
}

function act(game, { dice, steps }) {
    const { gameState: state, turnSystem: rules } = game;
    const label = `第 ${state.riddle.id} 局，第 ${state.stats.turnsTaken} 回合`;
    tick(game);
    assert.equal(state.phase, 'energy', label);
    assert.deepEqual(state.energyDice.map(d => d.value), state.riddle.rolls[state.stats.turnsTaken - 1], label);
    const slots = ['footwork', 'subjugation', 'goldenBell'];
    for (const [i, value] of dice.entries()) {
        const die = state.energyDice.find(d => !d.assignedTo && d.value === value);
        assert.ok(die && rules.assignDieToSlot(die.id, slots[i]), label);
    }
    game.beginAction();
    assert.equal(state.phase, 'adventurer', label);
    for (const step of steps) {
        if (step.attack) {
            assert.ok(rules.attackMonster(step.attack), label);
        } else {
            assert.ok(game.tryMoveTo(step.x, step.y), label);
            tick(game);
            assert.equal(state.player.isMoving, false, label);
        }
    }
    // 留足拔剑后的防连按间隔，确认收剑前不会提前结算。
    tick(game);
    assert.equal(state.phase, 'adventurer', label);
    notePlay(state);
}

function settle(game, warning = null) {
    const state = game.gameState;
    game.endTurn();
    if (warning) {
        expect(state.ui.dialog?.kind).toBe(warning);
        expect(state.phase).toBe('adventurer');
        game.confirmDialog();
    } else {
        assert.equal(state.ui.dialog, null, '合法收剑不应多一次确认');
    }
    // 有事件总线时，每只移动的妖物都要等前一只的动画回调。
    for (let i = 0; i < state.monsters.length && state.phase === 'monster_move'; i++) tick(game);
    assert.equal(game.turnSystem.executeEndTurn(), false, '重复收剑应被拒绝');
}

function closeBook({ game, state, floor, stairs }) {
    game.journeys.shelf();
    game.journeys.close();
    expect(state.phase).toBe('title');
    expect(state.riddle).toBeNull();
    expect(state.checkpoint).toEqual(floor);
    expect(game.recordRunEnd).not.toHaveBeenCalled();
    expect(game.rewardedVideo.show).not.toHaveBeenCalled();
    expect(stairs).toEqual([]);
    expect(new Set(localStorage.setItem.mock.calls.map(([key]) => key))).toEqual(new Set(['rsep_case_book_v1']));
    expect(localStorage.removeItem).not.toHaveBeenCalled();
}

describe('灯下残局 · 正式回合与结算', () => {
    it('守灯走到第二回合后点重来可以取消，确认才重置', () => {
        const { game, state } = openBook();
        game.journeys.playRiddle(385);
        state.phase = 'energy';
        state.stats.turnsTaken = 2;
        const restart = state.ui.layout.autoAssignBtn;
        function tap() {
            game.onPointerDown(restart.x + 12, restart.y + 12);
        }
        tap();
        expect(state.ui.dialog?.kind).toBe('restartRiddle');
        game.closeDialog();
        expect(state.stats.turnsTaken).toBe(2);
        tap();
        game.confirmDialog();
        expect(state.ui.dialog).toBeNull();
        expect(state.stats.turnsTaken).toBe(1);
        expect(state.riddle.id).toBe(385);
    });

    it('从同组第一题走到揭晓，全部对照局共用原题首破，不改主卷', () => {
        const session = openBook();
        const { game, state } = session;
        const { journeys } = game;
        const seen = new Set();
        let turns = 0;
        for (const [index, group] of duels.entries()) {
            journeys.handle('study', index);
            const study = state.archive.study;
            assert.equal(study.done, 0);
            assert.equal(study.next, group.ids[0]);
            journeys.handle(...study.lead.split(':'));
            for (const id of group.ids) {
                assert.equal(state.riddle.id, id);
                assert.ok(!seen.has(id));
                seen.add(id);
                for (const turn of state.riddle.solution) {
                    act(game, turn);
                    settle(game);
                    turns++;
                }
                assert.equal(state.phase, 'riddle_win');
                const action = resultTarget(state, true);
                assert.equal(action === 'study', id === group.ids.at(-1));
                journeys.handle(...action.split(':'));
            }
            assert.equal(state.phase, 'archive');
            assert.equal(state.archive.study.done, group.ids.length);
            assert.ok(!state.archive.study.next);
            assert.equal(state.archive.region, 0);
            assert.equal(state.archive.mode, 'riddles');
            assert.equal(state.riddle, null);
        }
        expect(turns).toBe(89);
        expect(seen.size).toBe(29);
        expect(Object.keys(loadBook(6).solved)).toHaveLength(29);
        closeBook(session);
    });

    it('对照局暂离和重新开局各回原处，已破旧题不重计', () => {
        const session = openBook();
        const { game, state } = session;
        const { journeys } = game;
        state.book.solved[34] = 0;
        journeys.handle('study');
        journeys.handle('studyPlay', 34);
        tick(game);
        game.showDialog('leave');
        game.confirmDialog();
        expect(state.phase).toBe('archive');
        expect(state.archive.study.next).toBe(9);
        journeys.handle('studyPlay', 34);
        state.phase = 'riddle_lost';
        expect(resultTarget(state, false)).toBe('study');
        journeys.handle(...resultTarget(state, true).split(':'));
        expect(state.riddle.id).toBe(34);
        act(game, state.riddle.solution[0]);
        settle(game);
        expect(resultTarget(state, true)).toBe('studyPlay:9');
        expect(state.book.solved[34]).toBe(0);
        closeBook(session);
    });

    it('逐折守住道行，八篇尾声可读，冷热档均保留最佳余血', () => {
        const session = openBook();
        const { game, state } = session;
        const { journeys } = game;
        const expected = {};
        let turns = 0;
        for (const [page, story] of tales.entries()) {
            journeys.handle('tales', page);
            assert.ok(state.archive.study.tale);
            for (const stage of story.stages) {
                const { study } = state.archive;
                assert.equal(study.current.stage.id, stage.id);
                journeys.handle(...study.lead.split(':'));
                const r = state.riddle;
                assert.equal(r.id, stage.id);
                assert.equal(r.keepHp, stage.target);
                const original = getRiddle(r.id);
                assert.equal(original.keepHp, undefined);
                assert.deepEqual(r.rolls, original.rolls);
                assert.deepEqual(r.monsters, original.monsters);
                const guide = createRiddleGuide(r, r.solution);
                assert.ok(guide);
                assert.equal(guide.turns[0].requiredHp, r.hp);
                state.ui.riddleGuide = guide;
                for (const turn of r.solution) {
                    act(game, turn);
                    assert.equal(guideStep(state)?.kind, 'end');
                    assert.equal(state.threatPreview.totalAttack, turn.power);
                    settle(game);
                    turns++;
                }
                assert.equal(state.phase, 'riddle_win', String(r.id));
                assert.equal(state.player.hp, stage.target);
                expected[r.id] = stage.target;
                assert.equal(resultTarget(state, true), 'study');
                journeys.handle('study');
            }
            assert.equal(state.archive.study.current.stage, undefined);
            assert.equal(state.archive.study.done, story.stages.length);
        }
        expect(turns).toBe(76);
        expect(Object.keys(expected)).toHaveLength(24);
        expect(state.archive.study.lead).toBe('homecoming');
        journeys.handle('homecoming');
        expect(state.archive.study.finale).toBe(true);
        expect(state.archive.study.illustration).toBe('wharf');
        expect(loadBook(6).bestHp).toEqual(expected);
        closeBook(session);
    });

    it('普通破局仍计首破，同一题挑战可提升余血，重打不覆盖更好的结果', () => {
        const session = openBook();
        const { game, state } = session;
        const { journeys } = game;
        journeys.handle('tales', 1);
        journeys.handle('studyPlay', 475);
        const plain = getRiddle(475);
        for (const turn of plain.solution) {
            act(game, turn);
            settle(game);
        }
        expect(state.phase).toBe('riddle_win');
        expect(state.book.bestHp[475]).toBe(1);
        const time = state.book.solved[475];
        expect(resultTarget(state, true)).toBe('riddle:475');
        journeys.handle('study');
        expect(state.archive.study.done).toBe(0);
        journeys.handle('studyPlay', 475);
        for (const turn of state.riddle.solution) {
            act(game, turn);
            settle(game);
        }
        expect(state.book.bestHp[475]).toBe(3);
        journeys.handle('study');
        expect(state.archive.study.section).toBe(1);
        journeys.shelf();
        journeys.playRiddle(475);
        expect(state.riddle.keepHp).toBeUndefined();
        for (const turn of state.riddle.solution) {
            act(game, turn);
            settle(game);
        }
        expect(loadBook(6).bestHp[475]).toBe(3);
        expect(loadBook(6).solved[475]).toBe(time);
        closeBook(session);
    });

    it('768 局均能逐步执行解法，只在最后的妖袭结算后记一次胜利', () => {
        const session = openBook();
        const { game, state } = session;
        const finish = game.journeys.riddleFinish;
        for (let id = 1; id <= 768; id++) {
            game.journeys.playRiddle(id);
            const { riddle } = state;
            assert.equal(riddle.id, id);
            assert.equal(state.player.hp, riddle.hp);
            assert.equal(state.player.maxHp, 6);
            for (const [i, turn] of riddle.solution.entries()) {
                const label = `第 ${id} 局，第 ${i + 1} 回合`;
                assert.equal(state.stats.turnsTaken, i + 1, label);
                act(game, turn);
                assert.equal(finish.mock.calls.length, id - 1, label);
                assert.equal(state.threatPreview.totalAttack, turn.power, label);
                const hp = turn.player.hp - Math.floor(turn.power / (turn.dice[2] + riddle.stats.defense));
                settle(game);
                assert.equal(state.player.hp, hp, label);
                assert.equal(state.phase, i + 1 === riddle.rolls.length ? 'riddle_win' : 'rolling', label);
            }
            assert.equal(finish.mock.calls.length, id, riddle.name);
            assert.deepEqual(finish.mock.lastCall, [true], riddle.name);
            assert.ok(state.book.solved[id] > 0, riddle.name);
            assert.equal(state.nextLevel, null, riddle.name);
        }
        expect(Object.keys(loadBook(6).solved)).toHaveLength(768);
        closeBook(session);
    });

    it('已斩首且站灯仍会死于末次合击，失败不记解题，免费重试能按原骰面过关', async () => {
        const session = openBook();
        const { game, state } = session;
        game.journeys.playRiddle(17);
        const [turn] = state.riddle.solution;
        // 将降伏与护体互换，破防仍足够，剩下的飞头蛮兵能击倒道行 1 的玩家。
        act(game, { ...turn, dice: [6, 5, 4] });
        expect(state.monsters[0].hp).toBe(0);
        expect(state.player).toMatchObject(state.riddle.lamp);
        settle(game, 'lethal');
        expect(state.player.hp).toBe(0);
        expect(state.phase).toBe('riddle_lost');
        expect(game.journeys.riddleFinish.mock.calls).toEqual([[false]]);
        expect(loadBook(6).solved).toEqual({});
        expect(state.canRevive).toBe(false);
        await game.watchRewardVideo({ kind: 'revive' });
        expect(game.turnSystem.applyVideoReward('revive')).toBe(false);

        game.journeys.playRiddle(17);
        expect(state.player.hp).toBe(1);
        expect(state.stats.monstersSlain).toBe(0);
        expect(state.stats.turnsTaken).toBe(1);
        act(game, turn);
        settle(game);
        expect(state.phase).toBe('riddle_win');
        expect(game.journeys.riddleFinish.mock.calls).toEqual([[false], [true]]);
        closeBook(session);
    });

    it('清场却未站灯时超时判负，重玩已解题不覆盖首次解题用时', () => {
        const session = openBook();
        const { game, state } = session;
        game.journeys.playRiddle(25);
        const [turn] = state.riddle.solution;
        act(game, { ...turn, steps: turn.steps.slice(0, -1) });
        expect(state.monsters.every(m => m.hp === 0)).toBe(true);
        settle(game, 'missLamp');
        expect(state.player.hp).toBeGreaterThan(0);
        expect(state.phase).toBe('riddle_lost');
        expect(state.book.solved).toEqual({});
        game.journeys.playRiddle(25);
        act(game, turn);
        settle(game);
        const first = loadBook(6).solved[25];
        game.journeys.playRiddle(25);
        tick(game, 2000);
        act(game, turn);
        settle(game);
        expect(state.stats.activeMs).toBeGreaterThan(first);
        expect(loadBook(6).solved[25]).toBe(first);
        expect(game.journeys.riddleFinish.mock.calls).toEqual([[false], [true], [true]]);
        closeBook(session);
    });

    it('广告能力可用时也禁止重投、秘术、射程槽和一键配骰', async () => {
        const session = openBook();
        const { game, state } = session;
        const rules = game.turnSystem;
        game.journeys.playRiddle(9);
        tick(game);
        expect(state.phase).toBe('energy');
        expect(state.canReroll).toBe(false);
        await game.watchRewardVideo({ kind: 'reroll' });
        expect(rules.applyVideoReward('reroll')).toBe(false);
        expect(rules.autoAssignDice()).toBe(false);
        expect(rules.assignDieToSlot('d1', 'range')).toBe(false);
        game.useSkill();
        expect(rules.classSystem.isSkillAvailable()).toBe(false);
        expect(rules.classSystem.useActiveSkill()).toBe(false);
        expect(rules.useActiveSkill()).toBe(false);
        expect(state.swordMasterArmed).toBe(false);
        expect(state.energyDice.map(d => d.value)).toEqual(state.riddle.rolls[0]);
        expect(state.energyDice.every(d => !d.assignedTo)).toBe(true);
        act(game, state.riddle.solution[0]);
        expect(rules.classSystem.isSkillAvailable()).toBe(false);
        expect(rules.useActiveSkill()).toBe(false);
        settle(game);
        expect(state.stats.skillsUsed).toBe(0);
        expect(state.phase).toBe('riddle_win');
        closeBook(session);
    });
});

describe('从手记沿七局走到守灯回信', () => {
    function click(game, rect) {
        const x = Math.round(rect.x + rect.w / 2);
        const y = Math.round(rect.y + rect.h / 2);
        assert.ok(game.getTouchTarget(x, y));
        game.onPointerDown(x, y);
    }

    it('48 组推荐路线复用已有谜面和解题记录，每组最后一局可以读信', () => {
        const session = openBook();
        const { game, state } = session;
        vi.spyOn(BookImages.prototype, 'letter').mockResolvedValue();
        for (let id = 1; id <= 48; id++) {
            game.journeys.showCase(id);
            click(game, state.ui.layout.archive.picks);
            const { picks } = state.archive;
            assert.equal(picks.caseId, id);
            assert.equal(picks.done, 0);
            click(game, state.ui.layout.archive.proceed);
            for (const [i, pick] of picks.ids.entries()) {
                const label = `第${id}案第${i + 1}局`;
                assert.equal(state.riddle.id, pick, label);
                assert.equal(state.canReroll, false);
                for (const turn of state.riddle.solution) {
                    act(game, turn);
                    settle(game);
                }
                assert.equal(state.phase, 'riddle_win', label);
                assert.equal(picks.done, i + 1, label);
                assert.equal(picks.timed, i + 1, label);
                assert.equal(picks.next, picks.ids[i + 1] ?? null, label);
                click(game, state.ui.layout.endGame.retryBtn);
            }
            assert.equal(state.caseId, id);
            assert.equal(state.archive.letter.solved, true);
            assert.equal(state.phase, 'story');
            click(game, state.ui.layout.archive.letterPicks);
            assert.equal(state.archive.picks.done, 7);
            const saved = state.archive.picks.ms;
            click(game, state.ui.layout.archive.pickRows[0]);
            assert.equal(state.riddle.id, picks.ids[0]);
            for (const turn of state.riddle.solution) {
                act(game, turn);
                settle(game);
            }
            assert.equal(state.archive.picks.ms, saved);
            click(game, state.ui.layout.endGame.menuBtn);
            assert.equal(state.archive.picks.caseId, id);
            click(game, state.ui.layout.archive.alternative);
            assert.equal(state.riddle.id, extraRiddle(id).id);
            for (const turn of state.riddle.solution) {
                act(game, turn);
                settle(game);
            }
            assert.equal(state.phase, 'riddle_win');
            assert.equal(state.archive.picks.done, 7);
            assert.equal(state.archive.picks.ms, saved);
            click(game, state.ui.layout.endGame.menuBtn);
            assert.equal(state.archive.picks.caseId, id);
            click(game, state.ui.layout.archive.proceed);
            assert.equal(state.archive.letter.solved, true);
        }
        assert.equal(Object.keys(loadBook(6).solved).length, 48 * 8);
        closeBook(session);
    }, 15000);

    it('初点一盏与初收一封信时听到挑芯，重解和普通题仍用常规落音', () => {
        const { game, state } = openBook();
        const play = vi.spyOn(game.audioManager, 'play');
        function win() {
            for (const turn of state.riddle.solution) {
                act(game, turn);
                settle(game);
            }
            assert.equal(state.phase, 'riddle_win');
            return play.mock.calls.filter(([name]) => ['lamp_lit', 'level_clear'].includes(name)).map(([name]) => name);
        }
        game.journeys.showCase(1);
        game.journeys.showPicks();
        game.journeys.playPick(1);
        expect(win()).toEqual(['lamp_lit']);
        game.journeys.playPick(1);
        expect(win()).toEqual(['lamp_lit', 'level_clear']);
        game.journeys.shelf();
        game.journeys.playRiddle(386);
        expect(win()).toEqual(['lamp_lit', 'level_clear', 'lamp_lit']);
        game.journeys.playRiddle(2);
        expect(win()).toEqual(['lamp_lit', 'level_clear', 'lamp_lit', 'level_clear']);
    });

    it('允许跳至委托，也能中途返回、重来和离开，不影响同案已有古祠', () => {
        const session = openBook();
        const { game, state } = session;
        const pending = { atShrine: true, classId: 'geomancer', levelIndex: 7 };
        state.book.cases[1] = { read: 1, floor: pending };
        state.book.solved[1] = 0;
        game.journeys.showCase(1);
        const key = key => game.handleKeyDown({ key, preventDefault() {} });
        key('p');
        expect(state.archive.picks).toMatchObject({ next: 389, done: 1, timed: 0, ms: 0 });
        key('7');
        expect(state.riddle.id).toBe(386);
        key('Escape');
        game.confirmDialog();
        expect(state.archive.picks.next).toBe(389);
        expect(state.checkpoint).toBe(pending);
        key('Enter');
        expect(state.riddle.id).toBe(389);
        tick(game);
        game.journeys.handle('riddle', '389');
        expect(state.riddle.id).toBe(389);
        expect(state.archive.picks.caseId).toBe(1);
        state.phase = 'riddle_lost';
        key('Enter');
        expect(state.riddle.id).toBe(389);
        state.phase = 'riddle_lost';
        key('Escape');
        expect(state.archive.picks.caseId).toBe(1);
        key('Escape');
        expect(state.phase).toBe('story');
        expect(state.archive.picks).toBeNull();
        expect(state.checkpoint).toBe(pending);
        closeBook(session);
    });
});
