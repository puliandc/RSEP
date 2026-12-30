import { openStudy, studyKey, studyShelf } from './StudyBook.js';
import { homeIssue } from './HomeProgress.js';
import { LevelData } from './levels/LevelData.js';
import { canRevisit } from './Revisit.js';
import { evidenceFloors } from './levels/RevisitDice.js';
import { getCaseBoard } from './levels/CaseBoards.js';
import { extraRiddle, pickProgress } from './levels/CasePicks.js';
import { slainSolution } from './levels/LanternTrials.js';
import { getRiddle, taleRiddle } from './levels/Riddles.js';
import { CLASS_SPRITE_MAP } from './AssetManifests.js';
import {
    CASE_COUNT, CASES_PER_REGION, COLLECTIONS, REGION_COUNT, RIDDLE_COUNT,
    bookSummary, emptyBook, firstOnPage, loadBook, markSolved, retryBookSave, revealPage, riddleLocation, saveBook
} from './CaseBook.js';
import { lanternEpilogue, letterCase, letterCount } from './levels/LanternEpilogues.js';
import { lanternCount } from './LanternAlbum.js';
import { openReading, browseReading } from './LanternPages.js';
import { BookImages } from './BookImages.js';
import { createRiddleGuide } from './RiddleGuide.js';
import { letterActions, pendingExtra, shelfPicks } from './ArchiveLayout.js';

export function levelAt(state, index) {
    return state.caseId ? getCaseBoard(state.caseId, index) : LevelData[index - 1];
}

// 两途的第一处分路也可能只换配骰，尚未出剑。
function hintNotes({ riddle, book }) {
    const slay = slainSolution(riddle);
    if (!slay) return { page: 0 };
    const fork = slay.findIndex(({ dice, steps }, i) => {
        const other = riddle.solution[i];
        return !other || dice.some((v, j) => v !== other.dice[j]) || steps.length !== other.steps.length
            || steps.some(({ x, y, attack }, j) => {
                const point = other.steps[j];
                return x !== point.x || y !== point.y || attack !== point.attack;
            });
    }) + 1;
    const branch = book?.readings?.[riddle.id] === 1 ? 'slay' : 'keep';
    return { slay, branch, fork, page: 0 };
}

function clamp(value, limit) {
    return Math.max(0, Math.min(value, limit - 1));
}

// 主卷、各案卷和固定残局只有一个活跃战场。翻开异闻先留下主卷入口，合卷时原样交还。
export class Journeys {
    constructor(game) {
        this.game = game;
        this.state = game.gameState;
        this.images = new BookImages(game.imageLoader, () => {
            if (game.renderer) game.renderer.gridDirty = true;
        });
    }

    open() {
        const state = this.state;
        if (state.phase !== 'title' && !(state.phase === 'victory' && !state.archive && !homeIssue(state))) return;
        if (!state.book) state.book = state.debug ? emptyBook() : loadBook(state.player.maxHp, state);
        const { lastCase, lastRiddle, mode } = state.book;
        state.archive = {
            home: { checkpoint: state.checkpoint, saved: state.checkpointSaved, selection: state.ui.classSelectionIndex },
            mode, group: 0, region: Math.floor((lastCase - 1) / CASES_PER_REGION)
        };
        if (mode !== 'cases') Object.assign(state.archive, riddleLocation(lastRiddle));
        this.shelf();
    }

    retryBook(confirmed = false) {
        const state = this.state;
        if (state.debug || state.phase !== 'archive') return;
        if (state.bookReadError) {
            if (state.bookSaveError && !confirmed) return this.game.showDialog('retryBook');
            const changed = state.bookReadError === 'changed';
            const saved = loadBook(state.player.maxHp, state);
            if (state.bookAbsent && !state.bookReadError && state.bookSaveError && !changed) {
                this.game.eventBus?.emit('TOAST_SHOW', { message: '本机还没有案册，可点重存', type: 'info' });
                return;
            }
            if (!state.bookReadError) {
                state.book = saved;
                state.bookSaveError = false;
                this.shelf();
            }
        } else if (state.bookSaveError) saveBook(state);
        const error = state.bookReadError || state.bookSaveError;
        this.game.eventBus?.emit('TOAST_SHOW', {
            message: error ? '未能恢复，临时案册已保留' : '本机案册已恢复',
            type: error ? 'warning' : 'success'
        });
    }

    restoreHome() {
        const state = this.state;
        const { home } = state.archive;
        if (state.phase === 'victory' && state.caseId) retryBookSave(state);
        this.hint = null;
        state.caseId = null;
        state.riddle = null;
        state.ui.riddleGuide = null;
        state.revisit = null;
        state.archive.picks = null;
        state.archive.study = null;
        state.sigils = null;
        state.evidence = null;
        state.checkpoint = home.checkpoint;
        state.checkpointSaved = home.saved;
        state.ui.classSelectionIndex = home.selection;
    }

    close() {
        this.restoreHome();
        this.state.archive = null;
        this.game.openMenu('title');
    }

    shelf() {
        this.restoreHome();
        Object.assign(this.state.archive, { after: null, overview: false, clues: false, found: null, letter: null });
        this.state.archive.summary = bookSummary(this.state.book);
        Object.assign(this.state.archive, studyShelf(this.state.book));
        this.state.archive.readings = lanternCount(this.state.book);
        this.images.open(this.state.archive.region);
        this.game.openMenu('archive');
    }

    browse(action, key) {
        const { archive, book } = this.state;
        if (action === 'overview') {
            archive.overview = !archive.overview;
            archive.focusRegion = archive.region;
        } else if (action === 'focusRegion') {
            archive.focusRegion = clamp(Number(key), REGION_COUNT);
        } else if (action === 'district' || action === 'region') {
            const index = action === 'region' ? Number(key) : archive.region + Number(key) + REGION_COUNT;
            archive.region = index % REGION_COUNT;
            archive.group = 0;
            archive.overview = false;
            this.images.open(archive.region);
        } else if (action === 'collection' && COLLECTIONS.includes(key)) {
            archive.mode = key;
            const last = riddleLocation(book.lastRiddle);
            if (key !== 'cases') {
                archive.group = last.region === archive.region && last.mode === key ? last.group : 0;
            }
        } else if (action === 'group') {
            archive.group = clamp(Number(key), CASES_PER_REGION);
        }
        this.game.audioManager?.play('click');
    }

    related() {
        const { caseId, archive } = this.state;
        if (!caseId || archive.after) return;
        archive.mode = 'trials';
        archive.group = (caseId - 1) % CASES_PER_REGION;
        this.shelf();
    }

    // 正卷要走到阶梯，重访在最后一击时入册。两者都只点亮本层的一位。
    collectEvidence() {
        const { caseId, evidence, archive, book, revisit, player } = this.state;
        if (!caseId || !evidence?.taken || player.hp <= 0) return false;
        if (revisit && (revisit.index !== evidence.index || this.state.monsters.some(m => m.hp > 0))) return false;
        const item = book.cases[caseId];
        const bit = 1 << evidence.index;
        if (item.evidence & bit) return false;
        item.evidence = (item.evidence || 0) | bit;
        if (revisit) {
            saveBook(this.state);
            revisit.wonAt = Date.now();
        } else {
            this.game.saveShrine();
            Object.assign(archive, { page: item.read, found: evidence.index, clues: true, after: 'between_levels' });
            this.game.openMenu('story');
        }
        return true;
    }

    startRevisit(index) {
        const { state, game } = this;
        const retry = state.phase === 'game_over' && index === state.revisit?.index && state.revisit;
        if (!retry && !canRevisit(state, index)) return;
        const level = getCaseBoard(state.caseId, evidenceFloors[index]);
        game.clearBattleEffects();
        state.resetForNewRun();
        state.revisit = { index };
        Object.assign(state.player, {
            class: 'swordMaster', spriteId: CLASS_SPRITE_MAP.swordMaster,
            baseSpeed: 1, baseAttack: 2, baseDefense: 2, baseRange: 2
        });
        game.spriteAnimationManager?.playAnimation('player', state.player.spriteId, 'idle', { loop: true });
        game.loadLevel({
            ...level, name: '重访取证', subtitle: '先经过「证」字格，再斩最后一妖',
            exitPosition: { x: -1, y: -1 }
        });
        game.turnSystem.startTurn();
        game.audioManager?.play('scroll_open');
    }

    finishRevisit() {
        const { state } = this;
        const visit = state.revisit;
        if (!visit) return;
        const found = visit.wonAt != null;
        this.showCase(state.caseId, found ? 'lamp_lit' : 'scroll_open');
        state.archive.clues = true;
        if (found) state.archive.found = visit.index;
    }

    showCase(id, sound) {
        const state = this.state;
        if (!Number.isInteger(id) || id < 1 || id > CASE_COUNT) return;
        // 读信、七局和下一案共用此入口。先核对刚结算的那一局，再换掉题号和案号。
        if (state.phase === 'victory' || state.phase === 'riddle_win') retryBookSave(state);
        state.archive.region = Math.floor((id - 1) / CASES_PER_REGION);
        this.images.open(state.archive.region);
        state.caseId = id;
        state.riddle = null;
        state.ui.riddleGuide = null;
        state.revisit = null;
        const entry = state.book.cases[id];
        state.checkpoint = entry?.floor || null;
        state.checkpointSaved = !state.bookReadError && !state.bookSaveError && !state.debug;
        Object.assign(state.archive, {
            mode: 'cases', page: entry?.read || 0, after: null, clues: false, found: null, letter: null,
            picks: null, lamps: pickProgress(state.book, id).done
        });
        this.game.openMenu('story', sound);
    }

    showPicks() {
        const { state } = this;
        if (!state.archive) return;
        let picks = shelfPicks(state);
        if (!picks) {
            const caseId = state.archive.picks?.caseId || state.caseId;
            if (!caseId || state.archive.after || (!state.archive.picks && !['story', 'victory'].includes(state.phase))) return;
            picks = { ...pickProgress(state.book, caseId), caseId };
        }
        this.showCase(picks.caseId);
        state.archive.picks = picks;
    }

    playPick(id) {
        const { archive, phase } = this.state;
        if (!archive.picks || !['story', 'riddle_win'].includes(phase)) return;
        if (!archive.picks.ids.includes(id) && id !== pendingExtra(this.state)?.id) return;
        if (phase === 'story' && letterCase(id) && this.state.book.solved[id] != null) {
            return this.showLetter(archive.picks.caseId);
        }
        this.playRiddle(id);
    }

    showLetter(caseId) {
        const { state } = this;
        if (!Number.isInteger(caseId) || caseId < 1 || caseId > CASE_COUNT || state.archive.after) return;
        const picks = state.archive.picks;
        this.showCase(caseId);
        const entry = lanternEpilogue(caseId);
        const solved = state.book.solved[entry.id] != null;
        const trial = getRiddle(entry.id);
        state.archive.letter = {
            ...entry, solved, turns: trial.rolls.length, kind: trial.kind,
            collected: letterCount(state.book)
        };
        // 从七局读信后可重温同题。翻去别案的信时不沿用这份题单。
        if (picks?.caseId === caseId) state.archive.letter.picks = picks;
        if (solved) this.images.letter(caseId);
    }

    finishStage(final) {
        const state = this.state;
        const page = state.levelIndex / 4;
        revealPage(state, page);
        if (final) this.game.storeCheckpoint(null);
        else this.game.saveShrine();
        Object.assign(state.archive, {
            page, after: final ? 'victory' : 'between_levels', clues: false, found: null
        });
        this.game.openMenu('story');
    }

    proceed() {
        const { archive, checkpoint } = this.state;
        if (archive.after) {
            const phase = archive.after;
            archive.after = null;
            this.state.lastDecisionAt = Date.now();
            this.game.openMenu(phase);
            this.game.audioManager?.play(phase === 'victory' ? 'victory' : 'level_clear');
        } else if (checkpoint) {
            archive.letter = null;
            this.game.enterFloor(checkpoint);
        } else {
            this.game.openMenu('class_selection');
        }
    }

    playRiddle(id) {
        if (!Number.isInteger(id) || id < 1 || id > RIDDLE_COUNT) return;
        const { game, state } = this;
        if (state.archive.study && !state.archive.study.group.ids.includes(id)) state.archive.study = null;
        const riddle = state.archive.study?.tale ? taleRiddle(id) : getRiddle(id);
        // 换题时下方会连同新题号一起存，原题另试一途才需单独补存。
        if (state.phase === 'riddle_win' && state.riddle?.id === id) retryBookSave(state);
        // 引导只属于当前题。重来时保留原先选择，破题后再试另一途不预选。
        const guide = state.ui.riddleGuide;
        const retry = guide?.id === id && state.riddle?.id === id && state.phase !== 'riddle_win';
        if (!retry) this.hint = null;
        game.clearBattleEffects();
        state.resetForNewRun();
        state.caseId = null;
        state.riddle = riddle;
        if (retry) state.ui.riddleGuide = guide;
        if (state.archive.letter?.id === id) state.archive.picks = state.archive.letter.picks || null;
        Object.assign(state.archive, riddleLocation(id), { letter: null, clues: false, after: null });
        if (state.book.lastRiddle !== id || state.book.mode !== state.archive.mode) {
            state.book.lastRiddle = id;
            state.book.mode = state.archive.mode;
            saveBook(state);
        }
        this.images.open(state.archive.region);
        const { speed, attack, defense, range } = riddle.stats;
        Object.assign(state.player, {
            class: 'swordMaster', spriteId: CLASS_SPRITE_MAP.swordMaster, hp: riddle.hp,
            baseSpeed: speed, baseAttack: attack, baseDefense: defense, baseRange: range
        });
        game.spriteAnimationManager?.playAnimation('player', state.player.spriteId, 'idle', { loop: true });
        game.loadLevel({ ...riddle, id: 1, exitPosition: { x: -1, y: -1 } }, { showBanner: false });
        game.turnSystem.startTurn();
        game.audioManager?.play('scroll_open');
    }

    riddleFinish(won) {
        const { book, archive, riddle } = this.state;
        const picks = archive.picks;
        let cue = 'gameover';
        if (won) {
            const first = book.solved[riddle.id] == null;
            const kept = riddle.keepHp && this.state.player.hp >= riddle.keepHp && !(book.bestHp?.[riddle.id] >= riddle.keepHp);
            cue = kept || (first && (picks?.ids.includes(riddle.id) || letterCase(riddle.id))) ? 'lamp_lit' : 'level_clear';
            markSolved(this.state);
            if (picks) Object.assign(picks, pickProgress(book, picks.caseId));
        }
        this.game.audioManager?.play(cue);
    }

    keyTarget(key) {
        const { archive, phase, book, caseId } = this.state;
        const direction = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
        const enter = key === 'Enter' || key === ' ';
        if (phase === 'archive') {
            if (archive.study) return studyKey(archive.study, key, direction, enter);
            if (archive.overview) {
                if (key === 'Escape') return 'overview';
                const focus = archive.focusRegion ?? archive.region;
                if (enter) return 'region:' + focus;
                const step = direction || (key === 'ArrowUp' ? -2 : key === 'ArrowDown' ? 2 : 0);
                if (step) return 'focusRegion:' + ((focus + step + REGION_COUNT) % REGION_COUNT);
                if (/^[1-9]$/.test(key)) return 'region:' + (Number(key) - 1);
                return null;
            }
            if (key === 'Escape') return 'home';
            if (key.toLowerCase() === 'r' && (this.state.bookReadError || this.state.bookSaveError)) return 'retryBook';
            if (key.toLowerCase() === 'g') return 'overview';
            if (key.toLowerCase() === 'd') return 'study';
            if (key.toLowerCase() === 'k') return 'tales';
            if (direction) return 'district:' + direction;
            if (key === 'Tab') return 'collection:' + COLLECTIONS[(COLLECTIONS.indexOf(archive.mode) + 1) % COLLECTIONS.length];
            if (archive.mode === 'cases') {
                if (enter || /^[1-4]$/.test(key)) return 'case:' + (archive.region * CASES_PER_REGION + (enter ? 1 : Number(key)));
            } else {
                if (key.toLowerCase() === 'y' && archive.mode === 'trials') return 'readings';
                if (key.toLowerCase() === 'p' && shelfPicks(this.state)) return 'picks';
                if (key === 'ArrowUp' || key === 'ArrowDown') return 'group:' + ((archive.group + (key === 'ArrowUp' ? 3 : 1)) % 4);
                if (enter || /^[1-8]$/.test(key)) return 'riddle:' + (firstOnPage(archive) + (enter ? 0 : Number(key) - 1));
            }
        } else if (phase === 'story') {
            if (archive.picks) {
                const { next, ids } = archive.picks;
                if (key === 'Escape') return 'case:' + caseId;
                if (key.toLowerCase() === 'l') return 'letter:' + caseId;
                if (/^[1-7]$/.test(key)) return 'pick:' + ids[Number(key) - 1];
                if (key.toLowerCase() === 'x') {
                    const extra = pendingExtra(this.state);
                    return extra ? 'pick:' + extra.id : null;
                }
                if (enter) return next ? 'pick:' + next : 'letter:' + caseId;
                return null;
            }
            if (!archive.after && !archive.clues && key.toLowerCase() === 'p') return 'picks';
            if (archive.letter) {
                if (direction) return 'letter:' + ((caseId - 1 + direction + CASE_COUNT) % CASE_COUNT + 1);
                if (key === 'Escape') return 'case:' + caseId;
                const shortcut = enter ? 'enter' : key.toLowerCase();
                return letterActions(this.state).find(action => action.key === shortcut)?.target || null;
            }
            if (key.toLowerCase() === 'l' && !archive.after) return 'letter:' + caseId;
            if (key.toLowerCase() === 'e' || (key === 'Escape' && archive.clues && !archive.after)) return 'clues';
            if (enter || (key === 'Escape' && archive.after)) return 'proceed';
            if (archive.clues) {
                const index = Number(key) - 1;
                return canRevisit(this.state, index) ? 'revisit:' + index : null;
            }
            if (key === 'Escape') return 'shelf';
            if (direction) return 'page:' + clamp(archive.page + direction, (book.cases[caseId]?.read || 0) + 1);
        } else if (phase === 'riddle_win' && key.toLowerCase() === 'y' && book.readings?.[this.state.riddle.id] === 3) return 'readings';
        else if (phase === 'victory' && caseId) {
            if (key.toLowerCase() === 'l') return 'letter:' + caseId;
            if (key.toLowerCase() === 'p') return 'picks';
        } else if (phase === 'class_selection' && key === 'Escape') return 'case:' + caseId;
        return null;
    }

    handle(action, key) {
        const state = this.state;
        switch (action) {
            case 'archive': this.open(); break;
            case 'tales': openStudy(this, { tale: true, page: key == null ? undefined : Number(key) }); break;
            case 'study': openStudy(this, { page: key == null ? undefined : Number(key) }); break;
            case 'studyIndex': openStudy(this, { directory: true }); break;
            case 'taleSection': openStudy(this, { section: Number(key) }); break;
            case 'homecoming': openStudy(this, { finale: true }); break;
            case 'studyPlay':
                if (state.archive.study?.group.ids.includes(Number(key))) this.playRiddle(Number(key));
                break;
            case 'home': this.close(); break;
            case 'retryBook': this.retryBook(); break;
            case 'shelf': this.shelf(); break;
            case 'letter': this.showLetter(Number(key)); break;
            case 'related': this.related(); break;
            case 'picks': this.showPicks(); break;
            case 'readings': openReading(this.game, key ? Number(key) : undefined); break;
            case 'readIndex': browseReading(this.game); break;
            case 'readArea': browseReading(this.game, Number(key)); break;
            case 'readPlay': {
                const { dialog } = state.ui;
                if (dialog?.kind !== 'readings' || dialog.directory) break;
                const id = dialog.entry.id;
                this.game.closeDialog();
                const picks = state.archive.picks;
                const replay = state.riddle?.id === id && extraRiddle(picks?.caseId)?.id === id;
                if (!picks?.ids.includes(id) && !replay) state.archive.picks = null;
                this.playRiddle(id);
                break;
            }
            case 'pick': this.playPick(Number(key)); break;
            case 'clues':
                state.archive.clues = !state.archive.clues;
                this.game.audioManager?.play('scroll_open');
                break;
            case 'overview':
            case 'focusRegion':
            case 'region':
            case 'district':
            case 'collection':
            case 'group': this.browse(action, key); break;
            case 'case': this.showCase(Number(key)); break;
            case 'page':
                state.archive.page = Number(key);
                this.game.audioManager?.play('scroll_open');
                break;
            case 'proceed': this.proceed(); break;
            case 'revisit': this.startRevisit(Number(key)); break;
            case 'backToClues': this.finishRevisit(); break;
            case 'riddle':
                if (state.phase === 'archive' && letterCase(Number(key))) {
                    this.showLetter(letterCase(Number(key)));
                } else if (state.riddle?.id === Number(key) && state.stats.turnsTaken > 1
                    && (state.phase === 'energy' || state.phase === 'adventurer')) {
                    this.game.showDialog('restartRiddle');
                } else this.playRiddle(Number(key));
                break;
            case 'hint':
                if (!state.riddle || state.ui.dialog) break;
                this.game.showDialog('riddleHint');
                this.hint = Object.assign(state.ui.dialog, this.hint || hintNotes(state));
                break;
            case 'stopGuide':
                if (state.riddle && !state.ui.dialog && state.ui.riddleGuide) {
                    state.ui.riddleGuide = null;
                    this.game.audioManager?.play('click');
                }
                break;
            case 'hintGuide': {
                const dialog = state.ui.dialog;
                if (dialog?.kind !== 'riddleHint' || this.hint !== dialog || !state.riddle) break;
                const solution = dialog.branch === 'slay' ? dialog.slay : state.riddle.solution;
                const guide = createRiddleGuide(state.riddle, solution, dialog.branch);
                if (!guide) break;
                this.game.closeDialog();
                if (state.phase === 'riddle_win' || state.phase === 'riddle_lost') this.playRiddle(state.riddle.id);
                this.hint = dialog;
                state.ui.riddleGuide = guide;
                this.game.audioManager?.play('click');
                break;
            }
            case 'hintBranch':
                if (!this.hint?.slay || this.hint !== state.ui.dialog || !['slay', 'keep'].includes(key)) break;
                this.hint = state.ui.dialog = { ...this.hint, branch: key };
                this.game.audioManager?.play('click');
                break;
            case 'hintPage':
                if (state.ui.dialog?.kind !== 'riddleHint') break;
                state.ui.dialog.page = clamp(state.ui.dialog.page + Number(key), state.riddle.rolls.length + 1);
                this.game.audioManager?.play('click');
                break;
            default: return false;
        }
        return true;
    }
}
