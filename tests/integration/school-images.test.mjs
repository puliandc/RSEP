// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { ClassData } from '../../js/ClassSystem.js';
import { newSchoolTrial } from '../../js/SchoolTrials.js';
import { schoolPairs } from '../../js/levels/SchoolPairs.js';

const atlas = 'assets/atlas/case-spirits.png';
const flush = () => new Promise(setImmediate);

// 只隔离无关的图片批次，保留真实场景、异闻分包、解码重试和棋子绘制。
class SchoolScene extends Main {
    loop() {}
    loadUiImage() {}
    loadSprites() {}
    loadTiles() {}
    loadHorizon() {}
    loadDiceTray() {}
}

function setup() {
    const reads = [];
    const packages = [];
    const words = [];
    const draw = vi.fn();
    const ctx = new Proxy({ drawImage: draw, fillText: word => words.push(word) }, {
        get: (obj, key) => obj[key] ?? (() => {})
    });
    const mode = { fail: false, held: null };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ctx }),
        getStorageSync: () => '',
        setStorageSync() {},
        loadSubpackage({ name, success }) {
            packages.push(name);
            success();
        },
        createImage: () => ({
            width: 512, height: 512,
            set src(path) {
                reads.push(path);
                if (mode.held) mode.held.push(this);
                else if (mode.fail) this.onerror();
                else this.onload();
            }
        })
    });
    const game = new SchoolScene();
    const get = () => game.imageLoader.getSingleImage('spirits');
    async function start(id, hero = Object.keys(schoolPairs.find(pair => pair.id === id).routes)[0]) {
        const trial = newSchoolTrial(hero, id);
        trial.home = { checkpoint: null, checkpointSaved: true, levelIndex: 1 };
        game.beginClass(ClassData[hero], trial);
        game.prepareImages();
        await flush();
    }
    return { game, start, mode, packages, reads, get, draw, words };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

it('普通主卷、原四场试招及全为主卷妖物的题目不读异闻分包', async () => {
    const { game, start, reads, packages } = setup();
    game.verifyAndSelectClass('swordMaster');
    game.prepareImages();
    for (const hero of Object.keys(ClassData)) await start(null, hero);
    await start(2);
    await start(3);
    expect(packages).toEqual([]);
    expect(reads).toEqual([]);
});

it('未进入过异闻也能绘制灯魅，换派和切后台保留图集，不加载地域画', async () => {
    const { game, start, reads, packages, get, draw } = setup();
    await start(1, 'swordMaster');
    const sheet = get();
    expect(sheet).toBeTruthy();
    expect(game.gameState.archive).toBeFalsy();
    game.renderer.drawMonsters();
    expect(draw.mock.calls.some(([image]) => image === sheet)).toBe(true);
    await start(1, 'maoshanDaoist');
    game.setHidden(true);
    game.releaseInactiveImages();
    game.setHidden(false);
    game.prepareImages();
    await flush();
    expect(get()).toBe(sheet);
    expect(packages).toEqual(['atlas']);
    expect(reads).toEqual([atlas]);
    game.exitSchool();
    game.releaseInactiveImages();
    expect(get()).toBeNull();
});

it('单图失败时显示字牌，不逐帧重试，换派重开可仅重读这张图', async () => {
    const { game, start, reads, packages, get, mode, words } = setup();
    mode.fail = true;
    await start(1, 'swordMaster');
    game.renderer.drawMonsters();
    expect(words).toContain('灯');
    expect(get()).toBeNull();
    game.prepareImages();
    game.prepareImages();
    await flush();
    expect(reads).toEqual([atlas, atlas]);
    mode.fail = false;
    await start(1, 'maoshanDaoist');
    expect(get()).toBeTruthy();
    expect(reads).toEqual([atlas, atlas, atlas]);
    expect(packages).toEqual(['atlas']);
});

it('同一局绘制失效只补一次，第二次仍用字牌，新局可再补', async () => {
    const { game, start, draw, words, reads } = setup();
    await start(1);
    draw.mockImplementation(() => { throw Error('evicted'); });
    for (let i = 0; i < 2; i++) {
        game.renderer.drawMonsters();
        game.prepareImages();
        await flush();
    }
    expect(words.filter(word => word === '灯')).toHaveLength(2);
    expect(reads).toEqual([atlas, atlas]);
    await start(7);
    expect(reads).toEqual([atlas, atlas, atlas]);
    draw.mockReset();
    game.renderer.drawMonsters();
    expect(draw).toHaveBeenCalledTimes(2);
});

it('图集读到一半切后台保留本局请求，退回主卷后迟到的图片不再回填', async () => {
    const { game, start, get, mode, reads } = setup();
    mode.held = [];
    await start(1);
    game.setHidden(true);
    mode.held[0].onerror();
    game.releaseInactiveImages();
    await flush();
    expect(reads).toEqual([atlas]);
    game.setHidden(false);
    await flush();
    expect(reads).toEqual([atlas, atlas]);
    game.exitSchool();
    mode.held[1].onload();
    await flush();
    expect(get()).toBeNull();
});
