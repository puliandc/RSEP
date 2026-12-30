import { chapters } from './levels/Chapters.js';
import { isFailedAsset } from './render/drawAsset.js';

// 主卷每过一层添一幅。旧档的最高抵达层数不能算成已经打过这一层。
export function collectedChapters(state) {
    if (state.archive || state.practice || state.school || state.caseId || state.riddle) return 0;
    const { bestRecord: record, checkpoint, phase, levelIndex } = state;
    if (record?.victories || phase === 'victory' || (state.debug && state.previewChapters)) return chapters.length;
    return Math.min(chapters.length - 1, Math.max(
        (record?.bestFloor || 1) - 1, record?.clearedFloor || 0,
        (checkpoint?.levelIndex || 1) - (checkpoint?.atShrine ? 0 : 1),
        phase === 'between_levels' ? levelIndex || 0 : 0
    ));
}

export function albumEntry(state) {
    const { phase, ui } = state;
    if (!['title', 'between_levels', 'victory'].includes(phase) || !collectedChapters(state)) return null;
    if (phase === 'title') return ui.layout?.titleScreen?.retry ? null : { x: 440, y: 858, w: 248, h: 92 };
    const shrine = phase === 'between_levels';
    const panel = (shrine ? ui.layout?.betweenLevels : ui.layout?.endGame)?.panel;
    if (!panel) return null;
    return { x: panel.x + 20, y: panel.y + 84, w: panel.w - 40, h: shrine ? 176 : 262 };
}

export const albumLayout = {
    spread: { x: 47, y: 141, w: 656, h: 728 },
    pages: chapters.map((_, i) => ({ x: 59 + (i % 6) * 106, y: 901 + Math.floor(i / 6) * 102, w: 102, h: 96 })),
    previous: { x: 56, y: 1132, w: 183, h: 105 },
    close: { x: 251, y: 1132, w: 248, h: 105 },
    next: { x: 511, y: 1132, w: 183, h: 105 }
};

export function albumTarget(dialog, hit) {
    const { page, total } = dialog;
    const { pages, previous, next, close, spread } = albumLayout;
    if (hit(close)) return 'cancel';
    if (page > 1 && hit(previous)) return 'album:' + (page - 1);
    if (page < total && hit(next)) return 'album:' + (page + 1);
    const id = pages.findIndex(hit) + 1;
    if (id > 0 && id <= total && id !== page) return 'album:' + id;
    if (hit(spread)) return 'slide:album';
    return null;
}

const readers = new WeakMap();
const portraits = new Set(['fox', 'lantern', 'guardian', 'paper', 'dragon', 'giantScorpion', 'flyingHead', 'veil']);

// 合卷后不再补图。切到后台时只给当前页留一次回前台补图的机会。
function visiblePage(game, dialog, type) {
    if (game.gameState.ui.dialog !== dialog) return false;
    if (!game.hidden) return true;
    dialog.resumeImage = () => {
        delete dialog.resumeImage;
        return loadPageImage(game, dialog, type);
    };
    return false;
}

function releaseWaiter(reader) {
    const resume = reader.waiting;
    reader.waiting = null;
    resume?.();
}

async function loadPageImage(game, dialog, type) {
    const { imageLoader, gameState: { ui } } = game;
    if (!visiblePage(game, dialog, type)) return;
    const src = type ? `assets/letters/fate-${type}.jpg` : `assets/ui/chapters/chapter-${dialog.page}.jpg`;
    // 翻回同一幅画时，新的对话框可继续等待同一份图，不受已关闭页面的身份影响。
    dialog.imagePath = src;
    const needed = () => ui.dialog?.imagePath === src;
    try {
        // 双途录按妖物复用最近一幅。低内存时可删掉这一个引用，不影响当前页。
        if (type && ui.lanternPortrait?.src === src) {
            const { image } = ui.lanternPortrait;
            if (image.width !== 0 && image.height !== 0 && !isFailedAsset(image)) {
                dialog.image = image;
                game.framePacer?.wake();
                return;
            }
            delete ui.lanternPortrait;
        }
        await imageLoader.loadSubpackage(type ? 'letters' : 'chapters', { needed });
        if (!visiblePage(game, dialog, type)) return;
        if (!readers.has(game)) readers.set(game, { loading: new Map() });
        const reader = readers.get(game);
        // 最多两幅并行。新页替掉尚未开始的页，翻回在途页直接等原图。
        releaseWaiter(reader);
        if (reader.loading.size >= 2 && !reader.loading.has(src)) {
            await new Promise(resolve => { reader.waiting = resolve; });
            if (!visiblePage(game, dialog, type)) return;
        }
        if (!reader.loading.has(src)) {
            const request = imageLoader.loadImage(src, 1, needed).finally(() => {
                reader.loading.delete(src);
                releaseWaiter(reader);
            });
            reader.loading.set(src, request);
        }
        const image = await reader.loading.get(src);
        if (ui.dialog === dialog) {
            dialog.image = image;
            if (type) ui.lanternPortrait = { src, image };
        }
    } catch {
        if (ui.dialog === dialog) dialog.failed = true;
    }
    if (ui.dialog === dialog) game.framePacer?.wake();
}

export async function loadLanternPortrait(game, dialog, type) {
    if (dialog?.kind !== 'readings' || game.gameState.ui.dialog !== dialog) return;
    delete dialog.image;
    delete dialog.failed;
    if (!portraits.has(type)) {
        dialog.failed = true;
        game.framePacer?.wake();
        return;
    }
    return loadPageImage(game, dialog, type);
}

// 图片只归本次展开的书页所有。合卷、切页和加载失败都不阻挡阅读，也不往全局图池添图。
export async function openAlbumPage(game, page) {
    const { gameState: state, audioManager } = game;
    const { ui } = state;
    if (ui.showHelpModal || (ui.dialog && ui.dialog.kind !== 'album') || !albumEntry(state)) return;
    const total = collectedChapters(state);
    const current = state.phase === 'between_levels' ? state.levelIndex : total;
    const id = page ?? current;
    if (!Number.isInteger(id) || id < 1 || id > total) return;
    const dialog = { kind: 'album', page: id, total };
    ui.dialog = dialog;
    ui.isSliding = false;
    game.syncPause();
    audioManager?.play('scroll_open');
    return loadPageImage(game, dialog);
}
