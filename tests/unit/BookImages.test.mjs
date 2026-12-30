// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import { BookImages } from '../../js/BookImages.js';
import { ImageLoader } from '../../js/ImageLoader.js';

afterEach(() => vi.restoreAllMocks());

function tester() {
    const loader = new ImageLoader();
    vi.spyOn(loader, 'loadSubpackage').mockResolvedValue();
    const images = [];
    vi.spyOn(loader, 'loadImage').mockImplementation(src => {
        return new Promise((pass, fail) => images.push({ src, pass, fail }));
    });
    const wake = vi.fn();
    const book = new BookImages(loader, wake);
    return { loader, images, book, wake };
}

describe('异闻分包按需加载', () => {
    it('从图鉴打开时只读一次妖物图集，随后只取当前地区横画和战场地面', async () => {
        const { loader, images, book, wake } = tester();
        expect(loader.loadSubpackage).not.toHaveBeenCalled();
        const first = book.open();
        await new Promise(setImmediate);
        expect(images.map(i => i.src)).toEqual(['assets/atlas/case-spirits.png']);
        images[0].pass('妖物');
        await first;
        const page = book.open(7);
        expect(images.slice(1).map(i => i.src)).toEqual(['assets/atlas/view-8.jpg', 'assets/atlas/ground-8.jpg']);
        images[1].pass('图');
        images[2].pass('地');
        await page;
        await book.open(7);
        expect(loader.loadImage).toHaveBeenCalledTimes(3);
        expect(loader.loadSubpackage).toHaveBeenCalledOnce();
        expect(loader.loadSubpackage).toHaveBeenCalledWith('atlas', { needed: expect.any(Function) });
        expect(wake).toHaveBeenCalledOnce();
        expect(loader.getSingleImage('ground')).toEqual({ region: 7, image: '地' });
    });

    it('对照和故人插画只解码所需的一张，旧图不得覆盖，离开后可回收', async () => {
        const { book, images, loader } = tester();
        loader.setSingleImage('spirits', {});
        const first = book.open(1, 'duel');
        await new Promise(setImmediate);
        const second = book.open(1, 'bowl');
        expect(images.map(item => item.src)).toEqual(['assets/tales/duel.jpg', 'assets/tales/bowl.jpg']);
        images[1].pass('陶嫂');
        images[0].pass('白狐');
        await Promise.all([first, second]);
        expect(loader.getSingleImage('study')).toEqual({ illustration: 'bowl', image: '陶嫂' });
        await book.open(1, 'bowl');
        expect(images).toHaveLength(2);
        book.releaseInactive({ archive: { region: 1, study: {} }, phase: 'archive' });
        expect(loader.getSingleImage('study')?.image).toBe('陶嫂');
        book.releaseInactive({ archive: { region: 1 }, phase: 'archive' });
        expect(loader.getSingleImage('study')).toBeFalsy();
    });

    it('快速翻卷时迟到的旧图不会顶掉新图，含12个地区也只驻留三张位图', async () => {
        const { loader, images, book, wake } = tester();
        loader.setSingleImage('spirits', {});
        const earlier = book.open(0);
        await new Promise(setImmediate);
        const current = book.open(11);
        images[2].pass(12);
        images[3].pass(24);
        await current;
        images[0].pass(1);
        images[1].pass(2);
        await earlier;
        expect(loader.getSingleImage('view')).toEqual({ region: 11, image: 12 });
        expect(loader.getSingleImage('ground')).toEqual({ region: 11, image: 24 });
        expect(wake).toHaveBeenCalledOnce();
        expect(loader.singleImages.size).toBe(3);
    });

    it('分包失败后可再试，单张地面失败重开只补地面', async () => {
        const { loader, images, book, wake } = tester();
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        loader.loadSubpackage.mockRejectedValueOnce(new Error('offline'));
        await book.open(0);
        expect(images).toHaveLength(0);
        const retry = book.open(0);
        await new Promise(setImmediate);
        images[0].pass('妖物');
        images[1].pass('图');
        images[2].fail(new Error('decode'));
        await retry;
        expect(wake).not.toHaveBeenCalled();
        const recover = book.open(0);
        expect(images).toHaveLength(4);
        expect(images[3].src).toBe('assets/atlas/ground-1.jpg');
        images[3].pass('地');
        await recover;
        expect(wake).toHaveBeenCalledOnce();
        expect(warn).toHaveBeenCalledTimes(2);
        expect(loader.loadSubpackage).toHaveBeenCalledTimes(2);
    });
});

describe('已解守灯余话按需加载', () => {
    it('独立分包不和地图争用缓存，快速翻页只保留最后打开的插画', async () => {
        const { loader, images, book } = tester();
        const opening = book.letter(1);
        await new Promise(setImmediate);
        expect(loader.loadSubpackage).toHaveBeenCalledWith('letters', { needed: expect.any(Function) });
        const last = book.letter(48);
        expect(images.map(item => item.src)).toEqual(['assets/letters/art-1.jpg', 'assets/letters/art-48.jpg']);
        images[1].pass('末页');
        await last;
        images[0].pass('迟到');
        await opening;
        await book.letter(48);
        expect(loader.getSingleImage('letter')).toEqual({ caseId: 48, image: '末页' });
        expect(loader.singleImages.size).toBe(1);
        expect(loader.loadImage).toHaveBeenCalledTimes(2);
        expect(loader.loadSubpackage).toHaveBeenCalledOnce();
    });

    it('分包和解码都可失败，下次翻信仍可加载', async () => {
        const { loader, images, book } = tester();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        loader.loadSubpackage.mockRejectedValueOnce(new Error('offline'));
        await book.letter(1);
        expect(images).toHaveLength(0);
        const retry = book.letter(1);
        await new Promise(setImmediate);
        images[0].fail(new Error('decode'));
        await retry;
        expect(loader.getSingleImage('letter')).toBeNull();
        const again = book.letter(1);
        images[1].pass('首图');
        await again;
        expect(loader.getSingleImage('letter')).toEqual({ caseId: 1, image: '首图' });
    });
});

describe('告警后只保留当前页需要的图片', () => {
    it('退出异闻后旧分包才返回，不再发起解码，重新翻开无需再拉分包', async () => {
        const { loader, images, book } = tester();
        const pending = Promise.all([book.open(0), book.letter(1)]);
        book.releaseInactive({ archive: null });
        await pending;
        expect(images).toHaveLength(0);
        const retry = Promise.all([book.open(0), book.letter(1)]);
        expect(loader.loadSubpackage).toHaveBeenCalledTimes(2);
        expect(images).toHaveLength(4);
        images.forEach(i => i.pass(i.src));
        await retry;
        expect(loader.singleImages.size).toBe(4);
    });

    it('告警时正在解码的旧图不能回填，也不能覆盖再次打开同一页的新图', async () => {
        const { loader, images, book, wake } = tester();
        const old = Promise.all([book.open(0), book.letter(1)]);
        await new Promise(setImmediate);
        book.releaseInactive({ archive: null });
        const current = Promise.all([book.open(0), book.letter(1)]);
        images.slice(4).forEach(i => i.pass('新'));
        await current;
        images.slice(0, 4).forEach(i => i.pass('旧'));
        await old;
        expect(loader.getSingleImage('spirits')).toBe('新');
        for (const key of ['letter', 'ground', 'view']) expect(loader.getSingleImage(key).image).toBe('新');
        expect(wake).toHaveBeenCalledOnce();
    });

    it('帮助页仍需妖物图集，离开图鉴后才能回收', async () => {
        const { loader, images, book } = tester();
        const pending = book.open(0);
        book.releaseInactive({ ui: { showHelpModal: true, helpTab: 'spirits' } });
        await new Promise(setImmediate);
        expect(images.map(i => i.src)).toEqual(['assets/atlas/case-spirits.png']);
        images[0].pass('妖物');
        await pending;
        expect(loader.getSingleImage('spirits')).toBe('妖物');
        book.releaseInactive({ ui: { showHelpModal: false, helpTab: 'spirits' } });
        expect(loader.getSingleImage('spirits')).toBeNull();
    });

    it('当前异闻与正在阅读的回信保留，换页后只撤销过期信件', async () => {
        const { loader, images, book, wake } = tester();
        const pending = Promise.all([book.open(0), book.letter(1)]);
        book.releaseInactive({ archive: { region: 0, letter: { solved: true } }, caseId: 1 });
        await new Promise(setImmediate);
        expect(images).toHaveLength(4);
        images.forEach(i => i.pass(i.src));
        await pending;
        expect(wake).toHaveBeenCalledOnce();
        expect(loader.singleImages.size).toBe(4);
        const next = book.letter(2);
        book.releaseInactive({ archive: { region: 0, letter: null } });
        images.at(-1).pass('旧信');
        await next;
        expect(loader.getSingleImage('letter')?.caseId).not.toBe(2);
        expect(loader.getSingleImage('view').region).toBe(0);
    });
});
