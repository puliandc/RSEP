import { firstOnPage, REGION_COUNT, riddleLocation } from './CaseBook.js';
import { lanternPage, lanternStart, lanternDirectory } from './LanternAlbum.js';
import { loadLanternPortrait } from './ChapterAlbum.js';
import { isFailedAsset } from './render/drawAsset.js';

const columns = 4;

export const readingLayout = {
    index: { x: 534, y: 45, w: 166, h: 94 },
    regions: Array.from({ length: REGION_COUNT }, (_, i) => ({
        x: 55 + (i % columns) * 162, y: 154 + Math.floor(i / columns) * 110, w: 154, h: 102
    })),
    rows: Array.from({ length: 7 }, (_, i) => ({ x: 55, y: 538 + i * 107, w: 640, h: 101 })),
    back: { x: 50, y: 45, w: 142, h: 94 },
    spread: { x: 49, y: 148, w: 652, h: 842 },
    play: { x: 59, y: 1000, w: 632, h: 112 },
    prev: { x: 59, y: 1141, w: 165, h: 104 },
    missing: { x: 240, y: 1141, w: 270, h: 104 },
    next: { x: 526, y: 1141, w: 165, h: 104 }
};

function missingTarget(entry) {
    return entry.missing && entry.missing !== entry.id ? 'readings:' + entry.missing : null;
}

export function readingTarget({ entry, directory }, hit) {
    const { back, spread, play, prev, next, missing, index, regions, rows } = readingLayout;
    if (directory) {
        if (hit(back)) return 'readIndex';
        const area = regions.findIndex(hit);
        if (area >= 0) return 'readArea:' + area;
        const page = directory.pages[rows.findIndex(hit)];
        return page ? 'readings:' + page.id : null;
    }
    if (hit(index)) return 'readIndex';
    if (hit(back)) return 'cancel';
    if (hit(play)) return 'readPlay';
    if (hit(prev)) return 'readings:' + entry.prev;
    if (hit(next)) return 'readings:' + entry.next;
    if (hit(missing)) return missingTarget(entry);
    if (hit(spread)) return 'slide:readings';
    return null;
}

export function readingKey({ entry, failed, image, directory }, key) {
    if (key.toLowerCase() === 'g') return 'readIndex';
    if (directory) {
        if (key === 'Escape' || key.toLowerCase() === 'y') return 'readIndex';
        const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[key];
        if (delta) return 'readArea:' + (directory.region + delta + REGION_COUNT) % REGION_COUNT;
        const page = directory.pages[Number(key) - 1];
        return page ? 'readings:' + page.id : null;
    }
    if (key === 'Escape' || key.toLowerCase() === 'y') return 'cancel';
    if (key === 'Enter' || key === ' ') return 'readPlay';
    if (key === 'ArrowLeft') return 'readings:' + entry.prev;
    if (key === 'ArrowRight') return 'readings:' + entry.next;
    if (key.toLowerCase() === 'n') return missingTarget(entry);
    if (key.toLowerCase() === 'r' && (failed || isFailedAsset(image))) return 'readings:' + entry.id;
    return null;
}

// 目录留在同一页里。原图在查看目录时加载完成，合上目录仍可直接读。
export function browseReading(game, region) {
    const { ui, book } = game.gameState;
    const dialog = ui.dialog;
    if (dialog?.kind !== 'readings') return;
    if (region === undefined && dialog.directory) {
        delete dialog.directory;
    } else {
        const selected = region ?? riddleLocation(dialog.entry.id).region;
        const directory = lanternDirectory(book, selected);
        if (!directory) return;
        dialog.directory = directory;
    }
    ui.isSliding = false;
    game.audioManager?.play('click');
    game.framePacer?.wake();
}

// 翻页只换对话框对象，不改变原题、首破时间、七局或下次打开的卷目。
export function openReading(game, id) {
    const { gameState: { archive, book, phase, riddle, ui } } = game;
    if (!archive || ui.showHelpModal || (ui.dialog && ui.dialog.kind !== 'readings')) return;
    if (phase === 'archive') {
        if (archive.mode !== 'trials' || archive.overview) return;
    } else if (phase !== 'riddle_win' || book.readings?.[riddle?.id] !== 3) return;
    const start = phase === 'riddle_win' ? riddle.id : undefined;
    const entry = lanternPage(book, id ?? start ?? lanternStart(book, firstOnPage(archive)));
    if (!entry) return;
    ui.isSliding = false;
    ui.dialog = { kind: 'readings', page: entry.id, entry };
    game.syncPause();
    game.audioManager?.play('scroll_open');
    return loadLanternPortrait(game, ui.dialog, entry.mask ? entry.hero.type : 'veil');
}
