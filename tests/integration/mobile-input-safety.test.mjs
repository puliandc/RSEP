// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { AnimationManager } from '../../js/AnimationManager.js';
import { GameState } from '../../js/GameState.js';
import { InputManager } from '../../js/InputManager.js';
import { TurnSystem } from '../../js/TurnSystem.js';
import { EventBus } from '../../js/core/EventBus.js';
import { setEnergyDice } from '../utils/test-helpers.mjs';

function setup(classId = 'swordMaster') {
    const listeners = {};
    const canvas = { addEventListener(type, handler) { listeners[type] = handler; } };
    vi.stubGlobal('window', { addEventListener: canvas.addEventListener });
    const game = Object.create(Main.prototype);
    const state = new GameState();
    state.debug = true;
    game.gameState = state;
    game.audioManager = { play: vi.fn(), unlock: vi.fn() };
    game.inputManager = new InputManager(canvas, game);
    game.eventBus = new EventBus();
    state.animationManager = new AnimationManager(game.eventBus);
    game.turnSystem = state.turnSystem = new TurnSystem(state, game.eventBus);
    game.playArea = { left: 0, top: 0, width: 750, height: 1334 };
    game.updateViewport();
    game.verifyAndSelectClass(classId);
    state.phase = 'energy';
    setEnergyDice(state, [6, 4, 1]);
    game.turnSystem.autoAssignDice();

    function mouse(type, rect, button = 0) {
        listeners[type]({ type, button, clientX: rect.x + rect.w / 2, clientY: rect.y + rect.h / 2 });
    }
    function touch(type, { x, y, w = 0, h = 0 }) {
        listeners[type]({ changedTouches: [{ identifier: 0, x: x + w / 2, y: y + h / 2 }] });
    }
    function key(key, repeat = false) {
        game.handleKeyDown({ key, repeat, preventDefault() {} });
    }
    return { game, state, listeners, mouse, touch, key, slots: state.ui.layout.slots };
}

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('移步接剑', () => {
    const point = { x: 125, y: 530 };

    function moving() {
        vi.useFakeTimers();
        const session = setup();
        const { game, state } = session;
        const monster = state.monsters[0];
        Object.assign(monster, { x: 0, y: 3, hp: 3, defense: 2 });
        state.turnSystem.updateMonsterIntents();
        game.beginAction();
        Object.assign(state.turn, { footworkRemaining: 6, subjugationRemaining: 6, range: 1 });
        expect(game.tryMoveTo(0, 4)).toBe(true);
        const tick = ms => {
            vi.advanceTimersByTime(ms);
            state.animationManager.update();
        };
        return { ...session, monster, tick };
    }

    it('点中落地后才够得到的妖物，走完只斩一次，不能提前扣除降伏', () => {
        const { game, state, monster, tick, touch } = moving();
        expect(game.getTouchTarget(225, 630)).toBeNull();
        expect(game.getTouchTarget(375, 1210)).toBeNull();
        tick(35);
        touch('touchstart', point);
        tick(45);
        touch('touchend', point);
        expect(monster.hp).toBe(3);
        expect(state.player.isMoving).toBe(true);
        expect(state.turn.subjugationRemaining).toBe(6);
        tick(80);
        expect(state.player.isMoving).toBe(false);
        expect(monster.hp).toBe(2);
        expect(state.turn.subjugationRemaining).toBe(4);
        tick(500);
        expect(monster.hp).toBe(2);
    });

    it('走到前按下、落地后抬起仍按一次点敌处理', () => {
        const { monster, tick, touch } = moving();
        tick(120);
        touch('touchstart', point);
        tick(75);
        touch('touchend', point);
        expect(monster.hp).toBe(2);
    });

    it('动作期间连按同一妖物只记一剑，落地后可再出剑', () => {
        const { monster, tick, touch } = moving();
        const tap = () => {
            touch('touchstart', point);
            touch('touchend', point);
        };
        tap();
        tap();
        tick(160);
        expect(monster.hp).toBe(2);
        tap();
        expect(monster.hp).toBe(1);
    });

    it('按住妖物跨过落地只检视，松手不出剑', () => {
        const { monster, state, touch, tick } = moving();
        touch('touchstart', point);
        tick(160);
        tick(310);
        touch('touchend', point);
        expect(state.ui.inspectedMonsterId).toBe(monster.id);
        expect(monster.hp).toBe(3);
    });

    it('四步长路跨过长按阈值时，角色仍在移动也能只读检视', () => {
        const { state, monster, touch, tick } = moving();
        const movement = state.animationManager.animations.find(anim => anim.type === 'player_move_step');
        movement.duration = 580;
        tick(20);
        touch('touchstart', point);
        tick(450);
        expect(state.player.isMoving).toBe(true);
        expect(state.ui.inspectedMonsterId).toBe(monster.id);
        tick(130);
        touch('touchend', point);
        expect(monster.hp).toBe(3);
    });

    it.each(['help', 'exit'])('按住期间开关过遮罩 %s，松手不得继续此前的攻击', layer => {
        const { game, monster, touch, tick } = moving();
        game.spriteAnimationManager = { animations: new Map(), playAnimation: vi.fn() };
        touch('touchstart', point);
        if (layer === 'help') {
            game.setHelp(true);
            game.setHelp(false);
        } else {
            game.showDialog('leave');
            game.closeDialog();
        }
        touch('touchend', point);
        tick(180);
        expect(monster.hp).toBe(3);
    });

    it.each(['escort', 'keep', 'evidence'])('不替玩家斩杀需要留下的妖物 %s', mode => {
        const { state, game, monster, touch, tick } = moving();
        state.monsters = [monster];
        monster.hp = 1;
        if (mode === 'evidence') {
            state.revisit = { index: 0 };
            state.evidence = { x: 1, y: 2, taken: false };
        } else {
            state.riddle = { id: 386, kind: 'escort' };
            state.ui.riddleGuide = { id: 386, branch: 'keep' };
            monster.id = mode === 'escort' ? 'm2' : 'm3';
        }
        expect(game.getTouchTarget(point.x, point.y)).toBeNull();
        touch('touchstart', point);
        tick(160);
        touch('touchend', point);
        expect(monster.hp).toBe(1);
        expect(state.turn.subjugationRemaining).toBe(6);
    });

    it.each(['cancel', 'dialog', 'help', 'hidden', 'replace', 'gone', 'distance', 'defense', 'move'])(
        '中途变更 %s 不得出剑或误走到原格', reason => {
            const { game, monster, state, touch, tick } = moving();
            touch('touchstart', point);
            if (reason === 'move') touch('touchmove', { x: 184, y: 530 });
            touch('touchend', point);
            if (reason === 'cancel') touch('touchcancel', point);
            if (reason === 'dialog') {
                game.showDialog('leave');
                state.ui.dialog = null;
            }
            if (reason === 'help') state.ui.showHelpModal = true;
            if (reason === 'hidden') game.hidden = true;
            if (reason === 'replace') state.monsters[0] = { ...monster };
            if (reason === 'gone') monster.hp = 0;
            if (reason === 'distance') state.turn.range = 0;
            if (reason === 'defense') monster.defense = 7;
            tick(160);
            expect(state.monsters[0].hp).toBe(reason === 'gone' ? 0 : 3);
            expect(state.player).toMatchObject({ x: 0, y: 4, isMoving: false });
            expect(state.turn).toMatchObject({ footworkRemaining: 4, subjugationRemaining: 6 });
        }
    );
});

describe('短屏边缘点按', () => {
    it('工具仍有触摸留白，原配骰按钮和边缘不再响应', () => {
        const { game, state } = setup();
        const { topButtons, retryButton, dice, skillButton } = state.ui.layout;
        const target = (rect, dy) => game.getTouchTarget(rect.x + rect.w / 2, rect.y + dy);
        expect(target(topButtons.menu, -7)).toBe('leave');
        expect(target(topButtons.help, topButtons.help.h + 7)).toBe('help');
        expect(target(retryButton, -7)).toBeNull();
        expect(target(retryButton, retryButton.h / 2)).toBeNull();
        expect(target(skillButton, 93)).toBe('skill');
        expect(game.getTouchTarget(617, 779)).toBe('tile:5,5');
        expect(target(dice.d3, 0)).toBe('recall:d3');
        expect(game.getTouchTarget(632, 60)).toBe('debug');
    });

    it('封面同行和相邻行之间均有留白，重投、复活按钮的热区不放大', () => {
        const { game, state } = setup();
        const { titleScreen: title, rerollBtn } = state.ui.layout;
        state.rewardVideoAvailable = true;
        expect(game.getTouchTarget(rerollBtn.x + 10, rerollBtn.y - 6)).not.toBe('reroll');
        state.phase = 'title';
        state.checkpoint = null;
        game.updateUiLayout();
        const { practiceBtn, startBtn, archiveBtn } = state.ui.layout.titleScreen;
        expect(game.getTouchTarget(practiceBtn.x + 20, practiceBtn.y - 7)).toBe('practice');
        expect(game.getTouchTarget(startBtn.x + 20, startBtn.y + startBtn.h + 7)).toBe('choose');
        expect(game.getTouchTarget(archiveBtn.x - 9, archiveBtn.y + 12)).toBeNull();
        expect(game.getTouchTarget(170, title.startBtn.y - 9)).toBeNull();
    });
});

describe('键鼠与触控共用配骰状态', () => {
    it('在青格按下时配骰未齐，键盘补齐后松手不误走，下一次轻点直接移动', () => {
        const { state, touch, key } = setup();
        const point = { x: 125, y: 630 };
        key('2');
        touch('touchstart', point);
        key('w');
        touch('touchend', point);
        expect(state.phase).toBe('energy');
        expect(state.player.y).toBe(5);
        touch('touchstart', point);
        touch('touchend', point);
        expect(state.phase).toBe('adventurer');
        expect(state.player.y).toBe(4);
    });

    it('配齐后长按只检视，同一只妖物再点一次才扣降伏和血', () => {
        vi.useFakeTimers();
        const { state, touch } = setup();
        const monster = state.monsters[0];
        Object.assign(monster, { x: 0, y: 3 });
        state.turnSystem.updateMonsterIntents();
        const point = { x: 125, y: 530 };
        touch('touchstart', point);
        vi.advanceTimersByTime(500);
        touch('touchend', point);
        expect(state.ui.inspectedMonsterId).toBe(monster.id);
        expect(state.phase).toBe('energy');
        expect(monster.hp).toBe(2);
        touch('touchstart', point);
        touch('touchend', point);
        expect(state.phase).toBe('adventurer');
        expect(monster.hp).toBe(1);
        expect(state.turn.subjugationRemaining).toBe(1);
    });

    it('路径先直上再斜行，动画逐段转身，存档一开始就能取到落地朝向', () => {
        vi.useFakeTimers();
        const { state, game } = setup();
        const rules = state.turnSystem;
        state.player.facingLeft = true;
        state.walls = [];
        rules.assignOrSwapDie('d1', 'footwork');
        game.handleTileClick(1, 3);
        expect(state.player).toMatchObject({ x: 1, y: 3, isMoving: true, facingLeft: true, arrivalFacingLeft: false });
        vi.advanceTimersByTime(170);
        state.animationManager.update();
        expect(state.player.facingLeft).toBe(false);
        vi.advanceTimersByTime(170);
        state.animationManager.update();
        expect(state.player).toMatchObject({ isMoving: false, facingLeft: false });
        expect(state.player.arrivalFacingLeft).toBeUndefined();
        game.handleTileClick(0, 3);
        expect(state.player.facingLeft).toBe(true);
    });

    it('按住防御骰时回车只取消拖放，不会结束回合或撤下骰子', () => {
        const { state, mouse, key, slots } = setup();
        mouse('mousedown', slots.goldenBell);
        expect(state.ui.draggingDiceId).toBe('d1');
        key('Enter');
        expect(state.phase).toBe('energy');
        expect(state.ui.draggingDiceId).toBeNull();
        mouse('mouseup', slots.goldenBell);
        expect(state.energyDice[0].assignedTo).toBe('goldenBell');
        expect(state.turn.goldenBellTotal).toBe(7);
    });

    it('回合已锁定时迟到的拖放不能交换骰子', () => {
        const { game, state, mouse, slots } = setup();
        mouse('mousedown', slots.goldenBell);
        mouse('mousemove', slots.subjugation);
        expect(game.turnSystem.beginAdventurerPhase()).toBe(true);
        mouse('mouseup', slots.subjugation);
        expect(state.ui.draggingDiceId).toBeNull();
        expect(state.turn).toMatchObject({ goldenBellTotal: 7, subjugationTotal: 5 });
    });

    it('调试局不响应重投，正式局需要广告可用、已存档且本层未领', () => {
        const { game, state } = setup();
        const { x, y, w, h } = state.ui.layout.rerollBtn;
        const target = () => game.getTouchTarget(x + w / 2, y + h / 2);
        state.rewardVideoAvailable = true;
        state.checkpoint = { levelIndex: 1, hp: 6 };
        expect(state.canReroll).toBe(true);
        expect(target()).toBeNull();
        state.debug = false;
        state.checkpointSaved = false;
        expect(target()).toBeNull();
        state.checkpointSaved = true;
        expect(target()).toBe('reroll');
        state.checkpoint.rerollUsed = true;
        expect(target()).toBeNull();
    });

    it('配骰时按 A 不会替玩家分配或清空选择', () => {
        const { state, key } = setup();
        setEnergyDice(state, [6, 4, 1]);
        key('1');
        key('a');
        expect(state.ui.selectedDiceId).toBe('d1');
        expect(state.energyDice.every(d => !d.assignedTo)).toBe(true);
    });

    it('拖着六点骰按 A 不打断拖放，松手以玩家选择的轻功为准', () => {
        const { state, mouse, key, slots } = setup();
        key('1');
        mouse('mousedown', state.ui.layout.dice.d1);
        mouse('mousemove', slots.footwork);
        expect(state.ui.draggingDiceId).toBe('d1');
        key('a');
        expect(state.ui.draggingDiceId).toBe('d1');
        mouse('mouseup', slots.footwork);
        expect(state.energyDice.map(die => die.assignedTo)).toEqual(['footwork', 'subjugation', null]);
    });

    it('拖着已选中的骰子按 F 重掷，迟到的松手不能放置新骰', () => {
        vi.useFakeTimers();
        const { game, state, mouse, key, slots } = setup('geomancer');
        const oldDice = state.energyDice;
        key('1');
        key('1');
        mouse('mousedown', state.ui.layout.dice.d1);
        mouse('mousemove', slots.goldenBell);
        expect(state.ui).toMatchObject({ selectedDiceId: 'd1', draggingDiceId: 'd1' });
        key('f');
        expect(state.phase).toBe('rolling');
        expect(state.energyDice).not.toBe(oldDice);
        expect(state.ui).toMatchObject({ selectedDiceId: null, draggingDiceId: null });
        vi.advanceTimersByTime(600);
        game.turnSystem.update();
        expect(state.phase).toBe('energy');
        mouse('mouseup', slots.goldenBell);
        expect(state.energyDice.every(die => !die.assignedTo)).toBe(true);
    });

    it('换骰后旧妖物的整片射程消失，轻点同一只仍可再查', () => {
        const { game, state, touch, slots } = setup();
        const enemy = state.monsters[0];
        game.handleTileClick(enemy.x, enemy.y);
        touch('touchstart', slots.goldenBell);
        touch('touchend', slots.subjugation);
        expect(state.ui.inspectedMonsterId).toBeNull();
        game.handleTileClick(enemy.x, enemy.y);
        expect(state.ui.inspectedMonsterId).toBe(enemy.id);
    });

    it('查怪后正常收剑，下一轮掷骰清空旧目标', () => {
        vi.useFakeTimers();
        const { game, state, key } = setup();
        const enemy = state.monsters[0];
        game.handleTileClick(enemy.x, enemy.y);
        expect(state.ui.inspectedMonsterId).toBe(enemy.id);
        key('Enter');
        vi.advanceTimersByTime(400);
        key('Enter');
        for (let i = 0; i < state.monsters.length && state.phase === 'monster_move'; i++) {
            const move = state.animationManager.animations.find(anim => anim.type === 'monster_move_step');
            vi.advanceTimersByTime(move.duration);
            state.animationManager.update();
        }
        expect(state.stats.turnsTaken).toBe(2);
        expect(state.phase).toBe('rolling');
        expect(state.ui.inspectedMonsterId).toBeNull();
    });

    it.each([1, 2])('鼠标按键 %i 既不能结束回合也不能提前结束左键拖放', button => {
        const { state, mouse, slots } = setup();
        mouse('mousedown', state.ui.layout.primaryButton, button);
        expect(state.phase).toBe('energy');
        mouse('mousedown', slots.goldenBell);
        mouse('mousemove', slots.footwork);
        mouse('mouseup', slots.footwork, button);
        expect(state.ui.draggingDiceId).toBe('d1');
        expect(state.turn.goldenBellTotal).toBe(7);
        mouse('mouseup', slots.footwork);
        expect(state.turn).toMatchObject({ goldenBellTotal: 2, footworkTotal: 7 });
    });

    it.each(['mouseleave', 'blur'])('%s 取消拖拽，回到画布松手保留原分配', event => {
        const { state, listeners, mouse, slots } = setup();
        mouse('mousedown', slots.goldenBell);
        mouse('mousemove', slots.subjugation);
        listeners[event]?.({ type: event });
        expect(state.ui.draggingDiceId).toBeNull();
        mouse('mouseup', slots.subjugation);
        expect(state.energyDice[0].assignedTo).toBe('goldenBell');
    });

    it('触屏拖骰期间离开画布的鼠标事件不取消手指操作', () => {
        const { state, listeners, slots, touch } = setup();
        touch('touchstart', slots.goldenBell);
        listeners.mouseleave?.({ type: 'mouseleave' });
        touch('touchend', slots.subjugation);
        expect(state.turn).toMatchObject({ goldenBellTotal: 5, subjugationTotal: 7 });
    });

    it('古祠两次轻点同处只选中，不扣道行或误入下一层，可改选后再确认', () => {
        const { state, touch } = setup();
        state.phase = 'between_levels';
        state.player.hp = 3;
        const { upgradeOptions, heal, confirm } = state.ui.layout.betweenLevels;
        const tap = rect => {
            touch('touchstart', rect);
            touch('touchend', rect);
        };
        tap({ x: 536, y: 725 });
        tap({ x: 536, y: 725 });
        expect(state.phase).toBe('between_levels');
        tap(heal);
        expect(state.player.hp).toBe(3);
        expect(state.ui.shrineChoice).toBe('heal');
        tap(upgradeOptions.defense);
        expect(state.ui.shrineChoice).toBe('upg_defense');
        tap(confirm);
        expect(state.checkpoint).toMatchObject({ levelIndex: 2, hp: 3, baseDefense: 2, baseAttack: 1 });
        expect(state.ui.shrineChoice).toBeNull();
    });

    it('长按检视不消耗降伏，飞剑未落时连点已斩敌人原格不误走', () => {
        const { game, state } = setup();
        const enemy = state.monsters[0];
        Object.assign(enemy, { x: 0, y: 3, hp: 1, defense: 2 });
        state.turnSystem.updateMonsterIntents();
        game.beginAction();
        state.turn.footworkRemaining = 6;
        game.inspectAt(0, 3);
        expect(state.ui.inspectedMonsterId).toBe(enemy.id);
        expect(enemy.hp).toBe(1);
        game.handleTileClick(0, 3);
        expect(enemy.hp).toBe(0);
        game.handleTileClick(0, 3);
        expect(state.player).toMatchObject({ x: 0, y: 5, isMoving: false });
        expect(state.turn.footworkRemaining).toBe(6);
        state.animationManager.clear();
        game.handleTileClick(0, 3);
        expect(state.player).toMatchObject({ y: 3, isMoving: true });
    });

    it('飞剑命中前按下、命中后抬起，不把连斩误解为走位', () => {
        vi.useFakeTimers();
        const { game, state, touch } = setup();
        const enemy = state.monsters[0];
        Object.assign(enemy, { x: 0, y: 3, hp: 1, defense: 2 });
        state.turnSystem.updateMonsterIntents();
        game.beginAction();
        state.turn.footworkRemaining = 6;
        const point = { x: 125, y: 530 };
        game.handleTileClick(0, 3);
        vi.advanceTimersByTime(100);
        touch('touchstart', point);
        vi.advanceTimersByTime(110);
        state.animationManager.update();
        touch('touchend', point);
        expect(state.player).toMatchObject({ y: 5, isMoving: false });
        touch('touchstart', point);
        touch('touchend', point);
        expect(state.player).toMatchObject({ y: 3, isMoving: true });
    });

    it('古祠按键与屏幕一致，长按或重复选中都不会直接进层', () => {
        const { state, key } = setup();
        state.phase = 'between_levels';
        key('2');
        key('2', true);
        key('2');
        expect(state.ui.shrineChoice).toBe('upg_attack');
        expect(state.phase).toBe('between_levels');
        expect(state.checkpoint).toMatchObject({ levelIndex: 1, baseAttack: 1 });
        key('Enter');
        expect(state.phase).toBe('rolling');
        expect(state.checkpoint).toMatchObject({ levelIndex: 2, baseAttack: 2 });
    });
});

describe('触屏拖骰上移后的槽位判定', () => {
    // 护体槽 y 范围为 [1020, 1140)，触摸时骰子中心在指尖上方 70 个设计像素。
    it.each([
        ['指尖居中', 1080, 'goldenBell'],
        ['骰子居中', 1150, 'goldenBell'],
        ['骰心仍在槽底最后一像素', 1209, 'goldenBell'],
        ['骰心恰好离开槽底', 1210, null],
        ['指尖在槽顶上方', 1019, null]
    ])('%s，高亮和放置判定一致，拖过拔剑按钮不触发按钮', (_, y, expected) => {
        const { state, touch, key, slots } = setup();
        key('1');
        const point = { x: slots.goldenBell.x + slots.goldenBell.w / 2, y };
        touch('touchstart', state.ui.layout.dice.d1);
        touch('touchmove', point);
        expect(state.ui.hoveredSlot ?? null).toBe(expected);
        touch('touchend', point);
        expect(state.energyDice[0].assignedTo).toBe(expected);
        expect(state.phase).toBe('energy');
        expect(state.ui.draggingDiceId).toBeNull();
    });

    it('没收到移动事件时也按抬手位置换槽，不沿用上一次高亮', () => {
        const { state, touch, slots } = setup();
        touch('touchstart', slots.subjugation);
        touch('touchend', { x: slots.goldenBell.x, y: 1150 });
        expect(state.turn).toMatchObject({ goldenBellTotal: 5, subjugationTotal: 7 });
    });

    it('手指与骰心都在两槽间隙时不会误吸附', () => {
        const { state, touch, slots } = setup();
        const point = { x: slots.subjugation.x + slots.subjugation.w, y: 1150 };
        touch('touchstart', slots.goldenBell);
        touch('touchmove', point);
        expect(state.ui.hoveredSlot).toBeFalsy();
        touch('touchend', point);
        expect(state.energyDice[0].assignedTo).toBe('goldenBell');
    });

    it('鼠标从骰子下沿按住拖动时，图案中心在槽内也只认光标落点', () => {
        const { state, key, mouse, slots } = setup();
        key('1');
        const die = state.ui.layout.dice.d1;
        const point = { x: slots.goldenBell.x, y: 1150, w: slots.goldenBell.w, h: 0 };
        mouse('mousedown', { ...die, y: die.y + die.h - 1, h: 0 });
        mouse('mousemove', point);
        expect(state.ui.hoveredSlot).toBeFalsy();
        mouse('mouseup', point);
        expect(state.energyDice[0].assignedTo).toBeNull();
    });
});
