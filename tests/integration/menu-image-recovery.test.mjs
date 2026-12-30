// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { drawAsset } from '../../js/render/drawAsset.js';
import { openStudy } from '../../js/StudyBook.js';

const flush = () => new Promise(done => setImmediate(done));
const evicted = { drawImage() { throw new Error('evicted'); } };
const valid = { drawImage() {} };

class Menu extends Main {
    loop() {}
}

async function setup() {
    const reads = [];
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('wx', {
        createCanvas: () => ({ getContext: () => ({}) }),
        getStorageSync: () => '',
        loadSubpackage: ({ success }) => success(),
        createImage: () => ({
            width: 120, height: 90,
            set src(path) {
                reads.push(path);
                this.path = path;
                this.onload();
            }
        })
    });
    const game = new Menu();
    const get = key => game.imageLoader.getSingleImage(key);
    const prepare = async () => {
        game.prepareImages();
        await flush();
    };
    await prepare();
    reads.length = 0;
    return { game, get, prepare, reads, state: game.gameState };
}

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it('卷首回前台首绘失效时逐图补一次，重复 onShow 和一直坏图不循环', async () => {
    const { game, get, reads, prepare } = await setup();
    const bg = get('title_scroll').path;
    const title = get('scroll_title').path;
    game.setHidden(true);
    game.releaseInactiveImages();
    game.setHidden(false);
    await prepare();
    expect(reads).toEqual([]);
    for (const key of ['title_scroll', 'scroll_title', 'title_scroll']) {
        expect(drawAsset(evicted, get(key))).toBe(false);
        await prepare();
    }
    game.setHidden(false);
    await prepare();
    expect(reads).toEqual([bg, title]);
    game.setHidden(true);
    game.setHidden(false);
    await prepare();
    expect(reads).toEqual([bg, title, bg]);
    expect(drawAsset(valid, get('title_scroll'))).toBe(true);
});

it('回到已解信页只补失去尺寸的当前信与地域图，保留原页、案册和地面', async () => {
    const { game, get, state, reads, prepare } = await setup();
    game.journeys.open();
    state.book.solved[386] = 100;
    game.journeys.showLetter(1);
    await prepare();
    const { letter } = state.archive;
    const ground = get('ground');
    reads.length = 0;
    game.setHidden(true);
    game.releaseInactiveImages();
    get('view').image.width = 0;
    get('letter').image.height = 0;
    await flush();
    expect(reads).toEqual([]);
    game.setHidden(false);
    await prepare();
    expect(reads.sort()).toEqual(['assets/atlas/view-1.jpg', 'assets/letters/art-1.jpg']);
    expect(state.archive.letter).toBe(letter);
    expect(state.book.solved[386]).toBe(100);
    expect(get('ground')).toBe(ground);
    expect(drawAsset(valid, get('letter').image)).toBe(true);
    expect(drawAsset(valid, get('view').image)).toBe(true);
});

it('未解信、旧案与未加载的图不触发下载', async () => {
    const { game, state, reads, prepare } = await setup();
    game.journeys.open();
    game.journeys.showLetter(1);
    await prepare();
    reads.length = 0;
    const saved = (key, value) => game.imageLoader.setSingleImage(key, value);
    saved('view', { region: 1, image: { width: 0 } });
    saved('letter', { caseId: 1, image: { width: 0 } });
    for (const key of ['title_scroll', 'scroll_title', 'spirits']) game.imageLoader.singleImages.delete(key);
    for (const solved of [false, true]) {
        if (solved) {
            state.archive.letter.solved = true;
            saved('letter', { caseId: 2, image: { width: 0 } });
        }
        game.setHidden(true);
        game.setHidden(false);
        await prepare();
    }
    expect(reads).toEqual([]);
});

it.each(['duel', 'bowl'])('对照局 %s 插画绘制出错只补当前图，不补前一地域的风景', async illustration => {
    const { game, state, get, reads, prepare } = await setup();
    game.journeys.open();
    await prepare();
    openStudy(game.journeys);
    state.archive.study.illustration = illustration;
    await game.journeys.images.open(state.archive.region, illustration);
    await prepare();
    reads.length = 0;
    get('view').image.width = 0;
    for (let i = 0; i < 2; i++) {
        expect(drawAsset(evicted, get('study').image)).toBe(false);
        await prepare();
        if (!i) expect(drawAsset(valid, get('study').image)).toBe(true);
    }
    expect(reads).toEqual(['assets/tales/' + illustration + '.jpg']);
});

it('对照局目录和别组插画均不补读', async () => {
    const { game, state, get, reads, prepare } = await setup();
    game.journeys.open();
    openStudy(game.journeys);
    await prepare();
    reads.length = 0;
    const { study } = state.archive;
    get('study').image.width = 0;
    for (const directory of [true, false]) {
        study.directory = directory;
        if (!directory) study.illustration = get('study').illustration === 'bowl' ? 'duel' : 'bowl';
        game.setHidden(true);
        game.setHidden(false);
        await prepare();
    }
    expect(reads).toEqual([]);
});

it('选派展示只补已失效的头像和动画帧，不重载其余角色', async () => {
    const { game, get, reads, prepare } = await setup();
    game.openMenu('class_selection');
    await prepare();
    const first = game.spriteAnimationManager.spriteCache.values().next().value;
    const frame = first.get('idle')[0];
    const portrait = get('portrait_swordMaster');
    reads.length = 0;
    drawAsset(evicted, portrait);
    drawAsset(evicted, frame);
    await prepare();
    expect(reads.sort()).toEqual([frame.path, portrait.path].sort());
    expect(drawAsset(valid, get('portrait_swordMaster'))).toBe(true);
});
