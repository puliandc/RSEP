// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import Main from '../../js/main.js';
import { GameState } from '../../js/GameState.js';
import { BookImages } from '../../js/BookImages.js';
import { openAlbumPage } from '../../js/ChapterAlbum.js';
import { FramePacer } from '../../js/FramePacer.js';
import { ImageLoader } from '../../js/ImageLoader.js';
import { drawAsset } from '../../js/render/drawAsset.js';

const flush = () => new Promise(done => setImmediate(done));

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

function reader() {
    const gameState = new GameState();
    gameState.phase = 'title';
    gameState.bestRecord = { victories: 1 };
    gameState.animationManager = { animations: [] };
    const game = Object.assign(Object.create(Main.prototype), {
        gameState, imageLoader: new ImageLoader(), framePacer: new FramePacer(),
        renderer: {}, spriteAnimationManager: {}, inputManager: { cancelTouch() {} },
        audioManager: { play: vi.fn(), setHidden() {} }
    });
    const images = [];
    vi.spyOn(game.imageLoader, 'createImage').mockImplementation(() => {
        const image = { width: 672, height: 378 };
        images.push(image);
        return image;
    });
    return { game, ui: gameState.ui, images };
}

// 让每一次翻页都有机会发起请求，刻意不触发解码完成回调。
async function flip(game, count) {
    const reads = [];
    for (let page = 1; page <= count; page++) {
        reads.push(openAlbumPage(game, page));
        await flush();
    }
    return reads;
}

it('连翻十二页，文字立刻到末页；最多两幅在途，空出一路只补最后一幅', async () => {
    const { game, ui, images } = reader();
    const reads = await flip(game, 12);
    expect(ui.dialog.page).toBe(12);
    expect(game.imageLoader.pending.size).toBe(2);
    expect(images).toHaveLength(2);
    images[0].onload();
    await flush();
    expect(images[2].src).toBe('assets/ui/chapters/chapter-12.jpg');
    expect(game.imageLoader.pending.size).toBe(2);
    images[2].onload();
    images[1].onload();
    await Promise.all(reads);
    expect(ui.dialog.image).toBe(images[2]);
    expect(images).toHaveLength(3);
    expect(game.imageLoader.pending.size).toBe(0);
    expect(game.imageLoader.singleImages.size).toBe(0);
});

it('翻回在途页直接复用。另一局不被占位，合卷后不再解码排队页', async () => {
    const a = reader();
    const b = reader();
    const reads = await flip(a.game, 3);
    reads.push(openAlbumPage(a.game, 1));
    reads.push(...await flip(b.game, 3));
    b.game.closeDialog();
    expect(a.images).toHaveLength(2);
    expect(b.images).toHaveLength(2);
    for (const image of [...a.images, ...b.images]) image.onload();
    await Promise.all(reads);
    expect(a.ui.dialog.image).toBe(a.images[0]);
    expect(b.ui.dialog).toBeNull();
    expect(a.images).toHaveLength(2);
    expect(b.images).toHaveLength(2);
});

it('两路均超时也能继续读最新页，失效后重取同一页会创建新图', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { game, ui, images } = reader();
    const reads = await flip(game, 4);
    await vi.advanceTimersByTimeAsync(game.imageLoader.timeoutMs);
    expect(images[2].src).toContain('chapter-4');
    expect(ui.dialog.failed).toBeFalsy();
    images[2].onload();
    await Promise.all(reads);
    const broken = { drawImage() { throw new Error('discarded'); } };
    expect(drawAsset(broken, ui.dialog.image)).toBe(false);
    game.handleKeyDown({ key: 'r', preventDefault() {} });
    await flush();
    expect(images[3].src).toBe(images[2].src);
    images[3].onload();
    await flush();
    expect(ui.dialog.image).toBe(images[3]);
});

it('切入后台不解码等候页，回前台只补当前页一次，不重播翻页声', async () => {
    const { game, ui, images } = reader();
    const reads = await flip(game, 3);
    game.setHidden(true);
    images[0].onload();
    images[1].onload();
    await Promise.all(reads);
    expect(images).toHaveLength(2);
    expect(ui.dialog.resumeImage).toBeTypeOf('function');
    game.setHidden(false);
    await flush();
    expect(images[2].src).toContain('chapter-3');
    images[2].onload();
    await flush();
    expect(ui.dialog.image).toBe(images[2]);
    expect(ui.dialog.resumeImage).toBeUndefined();
    expect(game.audioManager.play).toHaveBeenCalledTimes(3);
});

it('全屏阅读忽略未完成的底层转场和浮字，拖动、翻页与合卷马上响应', () => {
    const { game, ui } = reader();
    game.renderer.fadeState = 'in';
    game.gameState.toastManager = { activeToast: {} };
    ui.dialog = { kind: 'album', page: 1 };
    const draw = t => game.framePacer.shouldDraw(game, t);
    let frames = 0;
    for (let i = 0; i <= 120; i++) {
        if (draw(Math.round(i * 1000 / 60)) && i > 60) frames++;
    }
    expect(frames).toBe(20);
    ui.isSliding = true;
    expect(draw(2016)).toBe(true);
    ui.isSliding = false;
    ui.dialog = { kind: 'album', page: 2 };
    expect(draw(2033)).toBe(true);
    ui.dialog = null;
    expect(draw(2050)).toBe(true);
    expect(draw(3000)).toBe(true);
    expect(draw(3016)).toBe(true);
});

it('同案回信和同区画面失效后重新读取，保留健康缓存', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const loader = new ImageLoader();
    const read = vi.spyOn(loader, 'loadImage').mockImplementation(async src => ({ src, width: 100, height: 100 }));
    const book = new BookImages(loader);
    await book.letter(2);
    await book.open(3);
    const letter = loader.getSingleImage('letter').image;
    const view = loader.getSingleImage('view').image;
    const broken = { drawImage() { throw new Error('discarded'); } };
    expect(drawAsset(broken, letter)).toBe(false);
    expect(drawAsset(broken, view)).toBe(false);
    loader.getSingleImage('ground').image.width = 0;
    read.mockClear();
    await book.letter(2);
    await book.open(3);
    expect(read.mock.calls.map(([src]) => src)).toEqual([
        'assets/letters/art-2.jpg', 'assets/atlas/view-4.jpg', 'assets/atlas/ground-4.jpg'
    ]);
    expect(loader.getSingleImage('letter').image).not.toBe(letter);
    expect(loader.getSingleImage('view').image).not.toBe(view);
});
