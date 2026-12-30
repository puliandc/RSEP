// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { loadLanternPortrait, openAlbumPage } from '../../js/ChapterAlbum.js';
import { ImageLoader } from '../../js/ImageLoader.js';
import { drawAsset } from '../../js/render/drawAsset.js';

const flush = () => new Promise(done => setImmediate(done));
const path = type => `assets/letters/fate-${type}.jpg`;
const types = ['veil', 'fox', 'lantern', 'guardian', 'paper', 'dragon', 'giantScorpion', 'flyingHead'];

afterEach(() => vi.restoreAllMocks());

function reader() {
    const ui = {};
    const loader = new ImageLoader();
    const game = {
        gameState: { ui, phase: 'title', bestRecord: { victories: 1 } },
        imageLoader: loader, syncPause() {}, framePacer: { wake: vi.fn() }
    };
    vi.spyOn(loader, 'loadSubpackage').mockResolvedValue();
    vi.spyOn(loader, 'loadImage').mockImplementation(async src => ({ src, width: 512, height: 512 }));
    function read(type) {
        const dialog = { kind: 'readings', page: 1, title: '双途录' };
        ui.dialog = dialog;
        return loadLanternPortrait(game, dialog, type);
    }
    return { game, ui, loader, read };
}

function hold(loader) {
    const requests = [];
    loader.loadImage.mockImplementation(src => new Promise((resolve, reject) => {
        requests.push({ src, finish: () => resolve({ src }), reject });
    }));
    return requests;
}

it('七种第三妖与未收录扉页都按需读 letters，只有最近一幅可以复用', async () => {
    const { ui, loader, read } = reader();
    for (const type of types) {
        await read(type);
        expect(loader.loadSubpackage).toHaveBeenLastCalledWith('letters', { needed: expect.any(Function) });
        expect(loader.loadImage).toHaveBeenLastCalledWith(path(type), 1, expect.any(Function));
        const image = ui.dialog.image;
        await read(type);
        expect(ui.dialog.image).toBe(image);
    }
    expect(loader.loadImage).toHaveBeenCalledTimes(types.length);
    expect(loader.loadSubpackage).toHaveBeenCalledTimes(types.length);
    await read('veil');
    expect(loader.loadImage).toHaveBeenCalledTimes(types.length + 1);
    expect(loader.singleImages.size).toBe(0);
});

it('画册与双途录共用两路；同页码不同图不串，排队时只补最后一幅', async () => {
    const { game, ui, loader, read } = reader();
    const requests = hold(loader);
    const reads = [openAlbumPage(game, 1)];
    await flush();
    for (const type of types) {
        reads.push(read(type));
        await flush();
    }
    expect(requests.map(r => r.src)).toEqual(['assets/ui/chapters/chapter-1.jpg', path('veil')]);
    requests[0].finish();
    await flush();
    expect(requests).toHaveLength(3);
    expect(requests[2].src).toBe(path('flyingHead'));
    requests[2].finish();
    await flush();
    requests[1].reject(new Error('late'));
    await Promise.all(reads);
    expect(ui.dialog.image.src).toBe(path('flyingHead'));
    expect(ui.dialog.failed).toBeFalsy();
    expect(ui.lanternPortrait.image).toBe(ui.dialog.image);
    expect(game.framePacer.wake).toHaveBeenCalledTimes(1);
});

it('翻回同类在途画像共用一次解码，合卷后迟到的图不会写回', async () => {
    const { ui, loader, read } = reader();
    const requests = hold(loader);
    const first = read('fox');
    const stale = ui.dialog;
    await flush();
    const second = read('dragon');
    await flush();
    const third = read('fox');
    await flush();
    requests[0].finish();
    await Promise.all([first, third]);
    expect(ui.dialog.image.src).toBe(path('fox'));
    expect(stale.image).toBeUndefined();
    ui.dialog = null;
    delete ui.lanternPortrait;
    requests[1].finish();
    await second;
    expect(ui.lanternPortrait).toBeUndefined();
    expect(requests).toHaveLength(2);
});

it('后台不补排队页，回前台只恢复当前画像，释放、失效后可重读', async () => {
    const { game, ui, loader, read } = reader();
    const requests = hold(loader);
    const reads = [];
    for (const type of ['fox', 'dragon', 'paper']) {
        reads.push(read(type));
        await flush();
    }
    game.hidden = true;
    requests.forEach(r => r.finish());
    await Promise.all(reads);
    expect(requests).toHaveLength(2);
    game.hidden = false;
    const pending = ui.dialog.resumeImage();
    expect(ui.dialog.resumeImage).toBeUndefined();
    await flush();
    expect(requests[2].src).toBe(path('paper'));
    requests[2].finish();
    await pending;
    const broken = ui.dialog.image;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(drawAsset({ drawImage() { throw new Error('discarded'); } }, broken)).toBe(false);
    loader.loadImage.mockImplementation(async src => ({ src }));
    await read('paper');
    expect(ui.dialog.image).not.toBe(broken);
    const current = ui.dialog.image;
    delete ui.lanternPortrait;
    expect(ui.dialog.image).toBe(current);
    await read('paper');
    expect(ui.dialog.image).not.toBe(current);
});

it('错误类型、分包或单图失败仍可读文字，原页重读会清除失败标记', async () => {
    const { game, ui, loader, read } = reader();
    await read('../unknown');
    expect(ui.dialog.failed).toBe(true);
    expect(loader.loadSubpackage).not.toHaveBeenCalled();
    loader.loadSubpackage.mockRejectedValueOnce(new Error('offline'));
    await read('veil');
    expect(loader.loadImage).not.toHaveBeenCalled();
    const dialog = ui.dialog;
    expect(dialog).toMatchObject({ title: '双途录', failed: true });
    loader.loadImage.mockRejectedValueOnce(new Error('decode'));
    await loadLanternPortrait(game, dialog, 'veil');
    expect(dialog.failed).toBe(true);
    await loadLanternPortrait(game, dialog, 'veil');
    expect(dialog.failed).toBeFalsy();
    expect(dialog.image.src).toBe(path('veil'));
});
