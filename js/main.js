import { captureBattle, restoreBattle } from './BattleProgress.js';
import { defeatPlaying, isMainDefeat, mainRun } from './Defeat.js';
import { isWeChatGame, readValue, writeValue } from './Platform.js';
import { readRecord, writeRecord, keepChapterProgress } from './RunRecord.js';
import { homeIssue, homeRetryLabel, needsVictoryCheck, reconcileVictory, rememberVictory, recoverHome, retryVictorySave, saveMainFloor } from './HomeProgress.js';
import { captureFloor, captureShrine, floorCurrent, loadFloor, restoreFloor } from './FloorCheckpoint.js';
import { captureRewardTurn, restoreRewardTurn } from './RewardTurn.js';
import { rewardAdvice } from './RewardAdvice.js';
import { canRest, shrineLayout, shrineKey, shrineAvailable, shrineUpgrades } from './Shrine.js';
import { openStudy, studyStep } from './StudyBook.js';
import { archiveLayout, riddleResultButtons } from './ArchiveLayout.js';
import { openReading, readingKey } from './LanternPages.js';
import { albumEntry, openAlbumPage } from './ChapterAlbum.js';
import { Journeys, levelAt } from './Journeys.js';
import { isGuide, lampStep, riddleGoal } from './RiddleGoal.js';
import { bookCurrent, notePlay, retryBookSave, saveBook, storeCase } from './CaseBook.js';
import { RewardReview } from './RewardReview.js';
import { RewardedVideo } from './RewardedVideo.js';
import { CLASS_SPRITE_MAP, MONSTER_SPRITE_MAP, tileManifest } from './AssetManifests.js';
import { GameState } from './GameState.js';
import { actForLevel, courtForLevel, GameConfig } from './GameConfig.js';
import { TurnSystem } from './TurnSystem.js';
import { attackSound } from './BattleFeedback.js';
import { Renderer } from './render/Renderer.js';
import { isFailedAsset, lostImage } from './render/drawAsset.js';
import { InputManager } from './InputManager.js';
import { LevelData } from './levels/LevelData.js';
import { caseHint } from './levels/CaseHints.js';
import { ToastManager } from './ToastManager.js';
import { AnimationManager } from './AnimationManager.js';
import { ClassData } from './ClassSystem.js';
import { EventBus } from './core/EventBus.js';
import { FramePacer } from './FramePacer.js';
import { ImageLoader } from './ImageLoader.js';
import { SpriteAnimationManager } from './SpriteAnimationManager.js';
import { AudioManager } from './AudioManager.js';
import { applyFeedback, feedbackRows, readFeedback, toggleFeedback, vibrate } from './Feedback.js';
import { readWeChatWindow, fitViewport, toVirtual } from './Viewport.js';
import { newSchoolTrial } from './SchoolTrials.js';
import {
    openSchoolBook, openSchoolIndex, otherSchool, schoolKey, retrySchoolBook,
    schoolPortraits, releaseSchoolImages, turnSchoolPage
} from './SchoolBook.js';
import { completeSchoolPair, retrySchoolProgress } from './SchoolProgress.js';
import { needsSchoolSpirits } from './BookImages.js';
import { newPractice, practiceAllows } from './Practice.js';
import { arrivalTarget, contains, hitSlot, inspectionTarget, isFadingAt, resultTarget, targetAt } from './Interaction.js';

const TILE_SUBPACKAGE_NAME = 'tiles';
const EXIT_TILE_PATH = 'assets/tiles/exit.png';
const TILE_CACHE_KEYS = {
    floor: 'floor',
    obstacle: 'obstacle'
};
const COVER_IMAGES = {
    title_scroll: 'assets/ui/title_scroll.jpg',
    scroll_title: 'assets/ui/scroll-title.png'
};
const CLASS_ORDER = Object.keys(CLASS_SPRITE_MAP);
const MENU_PAGES = ['title', 'class_selection', 'archive', 'story'];
const BANNER_KEYS = { between_levels: 'banner_shrine', game_over: 'banner_gameover', victory: 'banner_victory' };
const PLAYER_STEP_DURATION = 145;
const PRACTICE_STORAGE_KEY = 'rsep_practice_v1';

export default class Main {
    constructor({ rewardedVideoAdUnitId = '', debug = false, reviewRewards = false } = {}) {
        /**
         * 环境适配：优先使用 wx.createCanvas (微信小游戏)
         * 否则使用浏览器高精度 DPR 画布与响应式画轴舞台
         */
        this.canvas = null;
        this.isWeChatGame = isWeChatGame();
        if (this.isWeChatGame) {
            this.canvas = wx.createCanvas();

            this.syncWeChatCanvasSize();
        } else {
            this.canvas = document.getElementById('gameCanvas');
            if (!this.canvas) {
                this.canvas = document.createElement('canvas');
                this.canvas.id = 'gameCanvas';
                document.body.appendChild(this.canvas);
            }
            this.logicalWidth = 750;
            this.logicalHeight = 1334;
            this.dpr = 1;
            this.syncBrowserCanvasSize();
        }

        this.gameState = new GameState();
        this.gameState.debug = !this.isWeChatGame && debug;
        this.eventBus = new EventBus();
        this.audioManager = new AudioManager();
        this.gameState.feedback = readFeedback();
        applyFeedback(this.gameState, this.audioManager);
        this.gameState.bestRecord = this.gameState.debug ? null : this.loadBestRecord();
        this.gameState.checkpoint = this.gameState.debug ? null : loadFloor(this.gameState.player.maxHp, this.gameState);
        this.gameState.checkpointSaved = !this.gameState.floorReadError;
        reconcileVictory(this.gameState);
        this.gameState.practiceSeen = !this.gameState.debug && readValue(PRACTICE_STORAGE_KEY) === '1';
        this.rewardedVideo = new RewardedVideo(rewardedVideoAdUnitId);
        this.pendingRewardClears = new WeakSet();
        this.gameState.rewardVideoAvailable = this.gameState.debug || (this.isWeChatGame && this.rewardedVideo.available);

        if (this.gameState.debug || (reviewRewards === true && this.gameState.rewardVideoAvailable)) {
            this.gameState.rewardReview = new RewardReview(this.gameState.debug);
        }

        this.eventBus.on('AUDIO_SFX', (data) => {
            if (data && data.name) {
                this.audioManager.play(data.name, data);
                if (!this.hidden && !this.gameState.ui.dialog && !this.gameState.ui.showHelpModal) {
                    vibrate(this.gameState, data.name);
                }
            }
        });
        this.eventBus.on('SCHOOL_PAIR_WON', ({ pairId, classId }) => completeSchoolPair(this.gameState, pairId, classId));
        this.eventBus.on('RIDDLE_FINISH', ({ won }) => this.journeys.riddleFinish(won));
        this.eventBus.on('TURN_READY', () => this.saveBattleProgress());
        this.eventBus.on('TURN_COMMITTED', () => this.saveBattleProgress(true));
        this.eventBus.on('GAME_OVER', () => {
            const state = this.gameState;
            if (isMainDefeat(state)) {
                if (state.checkpoint) {
                    delete state.checkpoint.rewardTurn;
                    state.checkpoint.battle = { kind: 'dead' };
                    this.storeCheckpoint(state.checkpoint, { retryOnce: true });
                }
                state.ui.defeatAt = Date.now();
                this.updateUiLayout();
            } else this.consumeRewardTurn();
            this.recordRunEnd(false);
        });

        this.gameState.toastManager = new ToastManager(this.eventBus);
        this.gameState.animationManager = new AnimationManager(this.eventBus);
        this.imageLoader = new ImageLoader(this.eventBus);
        this.gameState.imageLoader = this.imageLoader;
        this.spriteAnimationManager = new SpriteAnimationManager(this.eventBus, this.imageLoader);
        this.gameState.spriteAnimationManager = this.spriteAnimationManager;
        const startIdle = this.startLoadedIdle.bind(this);
        this.eventBus.on('SPRITE_ANIMATION_LOADED', startIdle);
        this.eventBus.on('SPRITE_ANIMATION_PARTIAL', startIdle);
        this.turnSystem = new TurnSystem(this.gameState, this.eventBus);
        this.gameState.turnSystem = this.turnSystem;
        this.renderer = new Renderer(this.canvas, this.gameState, this.dpr, this.logicalWidth, this.logicalHeight);
        this.inputManager = new InputManager(this.canvas, this);
        this.framePacer = new FramePacer();

        this.viewport = { scale: 1, offsetX: 0, offsetY: 0 };
        this.updateViewport();

        this.onPointerCancel();

        if (this.isWeChatGame) {
            if (typeof wx.onMemoryWarning === 'function') wx.onMemoryWarning(() => this.releaseInactiveImages());
            if (typeof wx.onWindowResize === 'function') {
                wx.onWindowResize(() => {
                    this.inputManager.cancelTouch();
                    this.syncWeChatCanvasSize();
                    this.renderer.resize(this.logicalWidth, this.logicalHeight, this.dpr);
                    this.updateViewport();
                });
            }
            if (typeof wx.onAudioInterruptionBegin === 'function' && typeof wx.onAudioInterruptionEnd === 'function') {
                wx.onAudioInterruptionBegin(() => this.audioManager.setInterrupted(true));
                wx.onAudioInterruptionEnd(() => this.audioManager.setInterrupted(false));
            }
            if (typeof wx.onHide === 'function' && typeof wx.onShow === 'function') {
                wx.onHide(() => this.setHidden(true));
                wx.onShow(() => this.setHidden(false));
            }
        } else if (typeof window !== 'undefined') {
            window.__RSEP_GAME__ = this;
            this._boundResize = () => {
                this.syncBrowserCanvasSize();
                if (this.renderer) {
                    this.renderer.resize(this.logicalWidth, this.logicalHeight, this.dpr);
                }
                this.updateViewport();
            };
            window.addEventListener('resize', this._boundResize);

            this._boundKeyDown = this.handleKeyDown.bind(this);
            window.addEventListener('keydown', this._boundKeyDown);
            window.addEventListener('pagehide', () => { if (!this.hidden) this.saveBattleProgress(); });
            document.addEventListener('visibilitychange', () => this.setHidden(document.hidden));
        }

        this._boundLoop = this.loop.bind(this);
        this._requestAnimationFrame = this.resolveRequestAnimationFrame();

        this.loadLevel(LevelData[0], { showBanner: false });
        this.start();
    }

    // 以实际绘制页为准。练习、续玩和残局都可能绕过选派直接进战斗。
    prepareImages() {
        const { phase, ui } = this.gameState;
        const pairs = schoolPortraits(ui.dialog);
        const bookPage = pairs && (ui.dialog.reader ? 'reader:' + pairs[0] : ui.dialog.directory ? 'index' : ui.dialog.page);
        const page = pairs ? 'school:' + bookPage : ui.showHelpModal ? ui.helpTab : phase;
        const changed = this.imagePage !== page;
        const menu = MENU_PAGES.includes(phase);
        if (menu && changed) this.repairedImages = null;
        let repairSprites = false;
        if (this.imageLoader?.drawLoss?.pending) {
            this.imageLoader.drawLoss.pending = false;
            if (menu) repairSprites = this.repairMenuImages(pairs, changed);
            else if (this.spritePage?.startsWith('board')) repairSprites = this.repairBoardImages();
        }
        if (!changed && !repairSprites) return;
        if (changed && this.imagePage?.startsWith('school:reader:')) releaseSchoolImages(this.imageLoader.singleImages, pairs);
        this.imagePage = page;
        if (changed && menu) {
            // 离场后只保留已就绪的庭院，搁置的旧请求不在菜单恢复。
            if (this.tileBatch && !this.tileBatch.ready) {
                this.tileBatch = null;
                this.retryTiles = false;
            }
            this.loadUiImage('title_scroll');
            this.loadUiImage('scroll_title');
        }
        const selected = phase === 'class_selection' ? CLASS_ORDER[ui.classSelectionIndex] || CLASS_ORDER[0] : null;
        if (changed && pairs) {
            for (const id of pairs) this.loadUiImage('portrait_' + id);
        } else if (changed && selected) {
            this.loadUiImage('portrait_' + selected);
            for (const id of CLASS_ORDER) {
                if (id !== selected) this.loadUiImage('portrait_' + id);
            }
        }
        // 帮助页保留底下的战场。仅切换回合阶段时不重排加载队列。
        const battle = !menu;
        const scene = battle ? 'board' : phase === 'class_selection' ? 'showcase' : '';
        const bestiary = page === 'bestiary';
        const sprites = bestiary ? scene + ':bestiary' : scene;
        const newBoard = battle && !this.spritePage?.startsWith('board');
        if (sprites !== this.spritePage || repairSprites) {
            if (sprites) {
                const { player, monsters } = this.gameState;
                this.loadSprites({
                    selected: selected ? CLASS_SPRITE_MAP[selected] : null,
                    player: battle ? player.spriteId : null,
                    monsters: battle ? monsters.map(m => m.spriteId).filter(Boolean) : [],
                    bestiary
                });
            } else if (this.spritePage) this.loadSprites({});
            this.spritePage = sprites;
        }
        if (newBoard) {
            this.repairedImages = null;
            const { archive, practice, levelIndex } = this.gameState;
            const court = archive || practice ? 'moon' : courtForLevel(levelIndex);
            const batch = this.tileBatch;
            const lost = key => lostImage(this.imageLoader?.getSingleImage?.(key));
            if (!batch || batch.court !== court || batch.failed || lost('moonCourt') || lost('stoneWards')) {
                // 跨卷时只更换庭心。共用的石障保留，切换回合及翻帮助时不重试。
                if (batch && batch.court !== court) this.imageLoader.singleImages.delete('moonCourt');
                this.tileBatch = { court };
                this.loadTiles();
            }
            if (!archive && !BANNER_KEYS[phase]) this.loadHorizon();
            if (!BANNER_KEYS[phase]) this.loadDiceTray();
        }
        const banner = BANNER_KEYS[page];
        if (banner && changed) this.loadUiImage(banner);
    }

    // 同一菜单下还能翻信、换地域和换组。只修复对应的旧图，不把空缓存当成绘制失败。
    repairMenuImages(pairs, changed) {
        if (!this.repairedImages) this.repairedImages = {};
        const done = this.repairedImages;
        const get = key => this.imageLoader.getSingleImage(key);
        const lost = (key, image) => {
            if (done[key] || !lostImage(image)) return false;
            done[key] = true;
            return true;
        };
        const { phase, ui, archive, caseId } = this.gameState;
        const images = this._journeys?.images;
        const study = phase === 'archive' && archive?.study;
        if (study) {
            const art = get('study');
            if (!study.directory && art && art.illustration === study.illustration
                && lost('study:' + study.illustration, art.image)) images?.open(archive.region, study.illustration);
            return false;
        }
        if (archive && (phase === 'story' || phase === 'archive') && !archive.overview && !archive.clues) {
            const view = get('view');
            if (view && view.region === archive.region && lost('view:' + archive.region, view.image)) images?.open(archive.region);
            const letter = get('letter');
            if (archive.letter?.solved && letter && letter.caseId === caseId && lost('letter:' + caseId, letter.image)) {
                images?.letter(caseId);
            }
        }
        if (ui.showHelpModal && ui.helpTab === 'spirits' && lost('spirits', get('spirits'))) images?.open();
        if (!changed) {
            const repair = key => { if (lost(key, get(key))) this.loadUiImage(key); };
            repair('title_scroll');
            if (phase === 'title') repair('scroll_title');
            const portraits = pairs || (phase === 'class_selection' ? CLASS_ORDER : []);
            for (const id of portraits) repair('portrait_' + id);
        }
        if (done.sprites || !this.spritePage || !this.spriteAnimationManager.hasLostFrames?.()) return false;
        done.sprites = true;
        return true;
    }

    // 只在回前台或绘制出错后检查当前战场。每组限补一次，避免坏图让每帧重新解码。
    repairBoardImages() {
        if (!this.repairedImages) this.repairedImages = {};
        const done = this.repairedImages;
        const get = key => this.imageLoader.getSingleImage(key);
        const court = get('moonCourt');
        if (!done.tiles && (lostImage(court) || lostImage(get('stoneWards')))) {
            done.tiles = true;
            this.loadTiles(false, court);
        }
        const { archive, phase } = this.gameState;
        if (archive) {
            const lost = key => get(key)?.region === archive.region && lostImage(get(key).image);
            if (!done.atlas && (lost('ground') || lost('view') || lostImage(get('spirits')))) {
                done.atlas = true;
                this._journeys?.images.open(archive.region);
            }
        } else if (!done.horizon && !BANNER_KEYS[phase] && lostImage(get('horizon')?.image)) {
            done.horizon = true;
            this.loadHorizon();
        }
        if (!done.atlas && needsSchoolSpirits(this.gameState) && lostImage(get('spirits'))) {
            done.atlas = true;
            this.journeys.images.open();
        }
        if (!done.tray && !BANNER_KEYS[phase] && lostImage(get('diceTray')?.image)) {
            done.tray = true;
            this.loadDiceTray();
        }
        if (done.sprites || !this.spriteAnimationManager.hasLostFrames?.()) return false;
        done.sprites = true;
        return true;
    }

    releaseFallbackTiles() {
        this.imageLoader.singleImages.delete('exit');
        this.imageLoader.cacheSets.clear();
        this.imageLoader.failedSets.clear();
        this.tileIds = null;
        this.gameState.tileSetSizes = { floor: 0, obstacle: 0 };
        this.gameState.clearTileImageMap?.();
        this.gameState.clearWallImageMap?.();
    }

    // 不清除当前战斗资源，也不在告警回调里立刻重建缓存。
    releaseInactiveImages() {
        const { phase, archive } = this.gameState;
        const images = this.imageLoader.singleImages;
        const menu = MENU_PAGES.includes(phase);
        this.spriteAnimationManager.releaseInactiveSprites();
        this._journeys?.images?.releaseInactive?.(this.gameState);
        delete this.gameState.ui.lanternPortrait;
        if (!menu) {
            images.delete('title_scroll');
            images.delete('scroll_title');
        }
        if (phase !== 'class_selection') {
            const visible = schoolPortraits(this.gameState.ui.dialog);
            for (const id of CLASS_ORDER) {
                if (!visible?.includes(id)) images.delete('portrait_' + id);
            }
        }
        releaseSchoolImages(images, schoolPortraits(this.gameState.ui.dialog));
        for (const key of Object.values(BANNER_KEYS)) {
            if (key !== BANNER_KEYS[phase]) images.delete(key);
        }
        if (menu || archive) images.delete('horizon');
        if (!archive?.letter) images.delete('letter');
        if (!archive) {
            images.delete('ground');
            images.delete('view');
        }
        if (menu) {
            this.renderer.staticCanvas = null;
            this.renderer.gridDirty = true;
            this.tileBatch = null;
            this.retryTiles = false;
            images.delete('moonCourt');
            images.delete('stoneWards');
            images.delete('diceTray');
            this.releaseFallbackTiles();
        }
        this.audioManager.releaseCache?.();
    }

    syncWeChatCanvasSize() {
        Object.assign(this, readWeChatWindow(wx, this.canvas));
        this.canvas.width = Math.floor(this.logicalWidth * this.dpr);
        this.canvas.height = Math.floor(this.logicalHeight * this.dpr);
        this.canvas.logicalWidth = this.logicalWidth;
        this.canvas.logicalHeight = this.logicalHeight;
        this.canvas.devicePixelRatio = this.dpr;
    }

    syncBrowserCanvasSize() {
        if (this.isWeChatGame || !this.canvas || typeof window === 'undefined') return;

        const container = this.canvas.parentElement;
        const rect = container && typeof container.getBoundingClientRect === 'function'
            ? container.getBoundingClientRect()
            : null;

        // clientWidth 排除桌面装裱边框，小窗口也按真实可用区域等比缩放。
        const cssW = container?.clientWidth || rect?.width || window.innerWidth;
        const cssH = container?.clientHeight || rect?.height || window.innerHeight;
        this.logicalWidth = Math.max(1, Math.floor(cssW));
        this.logicalHeight = Math.max(1, Math.floor(cssH));
        this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

        this.canvas.width = Math.floor(this.logicalWidth * this.dpr);
        this.canvas.height = Math.floor(this.logicalHeight * this.dpr);
        this.canvas.logicalWidth = this.logicalWidth;
        this.canvas.logicalHeight = this.logicalHeight;
        this.canvas.devicePixelRatio = this.dpr;
        this.canvas.style.width = `${this.logicalWidth}px`;
        this.canvas.style.height = `${this.logicalHeight}px`;
    }

    get journeys() {
        if (!this._journeys) this._journeys = new Journeys(this);
        return this._journeys;
    }

    loadBestRecord() {
        return readRecord(this.gameState);
    }

    saveBestRecord() {
        writeRecord(this.gameState);
    }

    retryHome(confirmed = false) {
        const state = this.gameState;
        if (state.archive || !['title', 'victory'].includes(state.phase) || !homeIssue(state)) return;
        if (!confirmed) {
            if (state.floorReadError && state.checkpoint) return this.showDialog('retryFloor');
            if (!state.floorReadError && state.recordReadError === 'changed') return this.showDialog('retryRecord');
        }
        const message = recoverHome(state);
        if (state.phase === 'victory' && !homeIssue(state)) this.openMenu('title');
        else this.updateUiLayout();
        this.eventBus.emit('TOAST_SHOW', { message, type: homeIssue(state) ? 'warning' : 'success' });
    }

    recordRunEnd(isVictory = false) {
        if (this.gameState.debug || this.gameState.fixedBattle || this.gameState.archive) return;
        const rec = this.gameState.bestRecord || this.loadBestRecord();
        rec.bestFloor = Math.max(rec.bestFloor || 1, this.gameState.levelIndex || 1);
        if (isVictory) {
            rememberVictory(this.gameState, rec);
            if (!rec.victories && this.gameState.stats?.activeMs) rec.firstMs = this.gameState.stats.activeMs;
            rec.victories = (rec.victories || 0) + 1;
            const cls = this.gameState.player.class;
            if (cls && !rec.clearedClasses.includes(cls)) {
                rec.clearedClasses.push(cls);
            }
            const turns = this.gameState.stats ? this.gameState.stats.turnsTaken : null;
            if (turns && (!rec.fastestTurns || turns < rec.fastestTurns)) {
                rec.fastestTurns = turns;
            }
        }
        this.gameState.bestRecord = rec;
        this.saveBestRecord();
    }

    storeCheckpoint(checkpoint, { retryOnce = false } = {}) {
        const state = this.gameState;
        if (state.fixedBattle) return;
        state.checkpoint = checkpoint;
        const write = () => state.caseId ? storeCase(state, checkpoint) : !state.debug && saveMainFloor(state);
        state.checkpointSaved = write();
        // 后台领取或离场时可能等不到下一次切换。短暂失败只立即补一次，仍须重新核对原档。
        if (retryOnce && !state.checkpointSaved && !state.debug && !state.storageProtected) {
            state.checkpointSaved = write();
        }
        if (state.checkpointSaved) {
            this.pendingRewardClears?.delete(checkpoint);
            if (checkpoint?.rewardTurn) state.rewardReview?.saved(checkpoint.rewardTurn);
        }
        if (!state.checkpointSaved && !state.debug && !state.storageProtected) {
            this.eventBus?.emit('TOAST_SHOW', { message: '存档写入失败，关闭游戏可能丢失进度', type: 'warning' });
        }
    }

    saveBattleProgress(committed = false) {
        const state = this.gameState;
        const battle = captureBattle(state, this.turnSystem, committed);
        if (!battle) return false;
        const floor = state.checkpoint;
        if (floor.battle?.kind === 'paid') return false;
        if ((state.checkpointSaved || this.pendingRewardClears?.has(floor))
            && JSON.stringify(floor.battle) === JSON.stringify(battle)) return state.checkpointSaved;
        const retryOnce = committed || state.phase === 'adventurer' || floor.battle?.kind === 'monster_move';
        floor.battle = battle;
        this.storeCheckpoint(floor, { retryOnce });
        return true;
    }

    // 回封面后不再随战局补存。只重试原快照，已领回合的清除沿用独立的补存次数。
    retryCheckpointBeforeMenu() {
        const state = this.gameState;
        const floor = state.checkpoint;
        if (!floor || state.checkpointSaved !== false || state.debug || state.storageProtected
            || state.fixedBattle || floor.rewardTurn || this.pendingRewardClears?.has(floor)) return;
        this.storeCheckpoint(floor);
    }

    consumeRewardTurn() {
        const { checkpoint, fixedBattle } = this.gameState;
        if (fixedBattle || !checkpoint?.rewardTurn) return;
        const battle = captureBattle(this.gameState, this.turnSystem, false);
        if (battle) checkpoint.battle = battle;
        delete checkpoint.rewardTurn;
        this.storeCheckpoint(checkpoint, { retryOnce: true });
        if (!this.gameState.checkpointSaved && !this.gameState.debug && !this.gameState.storageProtected) {
            this.pendingRewardClears.add(checkpoint);
        }
    }

    // 暂离后案册已把主卷还给 state.checkpoint。只补原案的清除，绝不把主卷写成案卷。
    retryRewardClear() {
        const state = this.gameState;
        const book = state.phase === 'archive' && state.book;
        const floor = book ? book.cases[book.lastCase]?.floor : state.phase === 'title' && state.checkpoint;
        if (!this.pendingRewardClears?.has(floor)) return false;
        const dirty = book ? state.bookSaveError && !state.bookReadError
            : !state.checkpointSaved && !state.floorReadError;
        if (!dirty || floor.rewardTurn) {
            this.pendingRewardClears.delete(floor);
            return false;
        }
        const saved = book ? saveBook(state) : saveMainFloor(state);
        if (!book) state.checkpointSaved = saved;
        // 仅补首次离开及返回。持续失败保留菜单的手动重存，换档由玩家决定是否重读。
        if (saved || !this.hidden) this.pendingRewardClears.delete(floor);
        return true;
    }

    clearBattleEffects() {
        this.onPointerCancel();
        this.gameState.animationManager?.clear();
        this.gameState.toastManager?.clear();
        this.spriteAnimationManager?.clearAllAnimations();
        this.gameState.turnOrigin = null;
        this.gameState.ui.defeatAt = null;
        this.gameState.ui.strikeOnArrival = null;
        delete this.gameState.player.arrivalFacingLeft;
        if (this.turnSystem.classSystem) this.turnSystem.classSystem.rangeOrigin = null;
        this.turnSystem.monsterMoveQueue = [];
        this.turnSystem.plannedLanding = null;
        this.gameState.selectedTile = null;
        this.gameState.player.isMoving = false;
        this.gameState.travelling = false;
        Object.assign(this.gameState.ui, {
            showHelpModal: false, shrineChoice: null, shrineEnemyHidden: false, inspectedMonsterId: null, inspectionUntil: 0,
            reviveCancelled: false,
            selectedDiceId: null, screenShakeUntil: 0, chapterBannerUntil: 0
        });
    }

    enterFloor(checkpoint) {
        const state = this.gameState;
        const paid = mainRun(state) && checkpoint.battle?.kind === 'paid' ? checkpoint : null;
        if (paid) {
            // 重开资格随新局首掷一起覆盖。中途退出仍可接回，不用再看一次。
            const { battle, rewardTurn, ...entry } = checkpoint;
            checkpoint = entry;
        }
        const isNewFloor = checkpoint !== state.checkpoint;
        this.clearBattleEffects();
        restoreFloor(state, checkpoint);
        state.ui.classSelectionIndex = CLASS_ORDER.indexOf(checkpoint.classId);
        const spriteId = CLASS_SPRITE_MAP[checkpoint.classId];
        state.player.spriteId = spriteId;
        if (this.spriteAnimationManager?.spriteCache.has(spriteId)) {
            this.spriteAnimationManager.playAnimation('player', spriteId, 'idle', { loop: true });
        }
        this.loadLevel(state.school?.level || levelAt(state, checkpoint.levelIndex), { showBanner: !state.fixedBattle });
        const changedCase = state.caseId && (state.book.lastCase !== state.caseId || state.book.mode !== 'cases');
        const live = mainRun(state) && checkpoint.battle;
        if (live) {
            state.ui.chapterBannerUntil = 0;
            if (live.kind === 'dead') {
                state.player.hp = 0;
                state.phase = 'game_over';
                state.energyDice = [];
            } else if (!restoreBattle(state, this.turnSystem)) {
                // 损坏的战场不能降级为免费重开，也不覆盖原文。
                state.floorReadError = 'invalid';
                state.checkpoint = null;
                state.checkpointSaved = false;
                this.openMenu('title');
                this.eventBus.emit('TOAST_SHOW', { message: '战局读取失败，已保护原存档', type: 'warning' });
                return;
            }
            this.updateUiLayout();
            return;
        }
        const resumed = restoreRewardTurn(state);
        const invalid = checkpoint.rewardTurn !== undefined && !resumed;
        if (invalid) delete checkpoint.rewardTurn;
        const firstRoll = mainRun(state) && !checkpoint.atShrine && !resumed;
        if (!firstRoll && (isNewFloor || !state.checkpointSaved || changedCase || invalid)) this.storeCheckpoint(checkpoint);
        if (this.renderer) {
            this.renderer.fadeAlpha = 0.85;
            this.renderer.fadeState = 'in';
        }
        this.audioManager?.play('scroll_open');
        if (checkpoint.atShrine) {
            Object.assign(state.player, state.exit, { visualX: state.exit.x, visualY: state.exit.y });
            state.monsters.forEach(monster => { monster.hp = 0; });
            state.nextLevel = levelAt(state, state.levelIndex + 1);
            state.ui.chapterBannerUntil = 0;
            state.phase = 'between_levels';
            state.energyDice = [];
        } else if (resumed) {
            state.phase = 'rolling';
            state.rollEndTime = Date.now() + 450;
            state.ui.chapterBannerUntil = 0;
            this.turnSystem.recomputeAllocations();
            this.turnSystem.updateMonsterIntents();
            this.eventBus.emit('TOAST_SHOW', { message: '已接回看完广告后的战局', type: 'info' });
        } else {
            this.turnSystem.startTurn();
            if (firstRoll && !checkpoint.battle) this.saveBattleProgress();
            if (paid && !state.debug && !state.checkpointSaved) {
                // 已写入的资格必须由一次成功的新局存档消耗。写失败时不开放这手骰。
                state.checkpoint = paid;
                state.phase = 'game_over';
                state.player.hp = 0;
                state.energyDice = [];
                this.showDialog('unavailable');
                state.ui.dialog.storage = true;
            }
        }
        this.updateUiLayout();
    }

    loadLevel(levelData, options = {}) {
        const { showBanner = true } = options;
        this.imagePage = null;
        this.spritePage = null;

        this.gameState.levelIndex = levelData.id;
        this.gameState.turn.waitRounds = 0;
        this.gameState.turn.barrier = null;
        this.gameState.isBoss = Boolean(levelData.isBoss);
        this.gameState.sigils = levelData.sigils || null;
        const evidence = levelData.evidence;
        const item = this.gameState.book?.cases[this.gameState.caseId];
        this.gameState.evidence = evidence && !(item?.evidence & (1 << evidence.index))
            ? { ...evidence, taken: false } : null;
        this.gameState.turnBonus = null;
        this.gameState.sigilAtEnd = null;
        this.gameState.lastDecisionAt = Date.now();
        this.gameState.nextLevel = null;
        this.gameState.levelName = levelData.name || '未知画境';
        this.gameState.levelSubtitle = evidence && !this.gameState.evidence
            ? caseHint(this.gameState.caseId, levelData, { collected: true })
            : levelData.subtitle || '';
        this.gameState.grid = levelData.gridSize;
        this.gameState.walls = [...levelData.walls];

        this.gameState.monsters = levelData.monsters.map(m => ({
            ...m,
            maxHp: m.maxHp ?? m.hp,
            spriteId: MONSTER_SPRITE_MAP[m.type] || null
        }));
        if (this.gameState.school) this._journeys?.images?.cancelInactive?.(this.gameState);
        if (needsSchoolSpirits(this.gameState)) this.journeys.images.open();
        this.gameState.player.facingLeft = false;
        this.gameState.player.x = levelData.playerStart.x;
        this.gameState.player.y = levelData.playerStart.y;
        this.gameState.player.visualX = this.gameState.player.x;
        this.gameState.player.visualY = this.gameState.player.y;
        this.gameState.player.isMoving = false;
        this.gameState.exit = levelData.exitPosition;
        this.gameState.levelSkillUsed = false;
        this.gameState.swordMasterArmed = false;

        if (this.gameState.ui) {
            this.gameState.ui.inspectedMonsterId = null;
            this.gameState.ui.selectedDiceId = null;
            this.gameState.ui.hoveredSlot = null;
            this.gameState.ui.chapterBannerBounds = null;
            this.gameState.ui.chapterBannerUntil = showBanner ? Date.now() + GameConfig.UI.BANNER_MS : 0;
        }

        // 启动只读战绩，进到新的最高层才落盘。
        if (!this.gameState.fixedBattle && !this.gameState.archive && this.gameState.bestRecord
            && levelData.id > this.gameState.bestRecord.bestFloor) {
            this.gameState.bestRecord.bestFloor = levelData.id;
            this.saveBestRecord();
        }

        this.gameState.monsters.forEach(monster => {
            const spriteId = monster.spriteId;
            if (spriteId && this.spriteAnimationManager && this.spriteAnimationManager.spriteCache.has(spriteId)) {
                this.spriteAnimationManager.playAnimation(monster.id, spriteId, 'idle', { loop: true });
            }
        });

        this.randomizeTileMaps();

        if (this.renderer) {
            this.renderer.gridDirty = true;
        }

        this.updateUiLayout();
    }

    randomizeTileMaps() {
        if (!this.gameState || !this.gameState.grid) return;

        const { rows, cols } = this.gameState.grid;
        const { floor = [], obstacle = [] } = this.tileIds || {};
        const pick = ids => ids[Math.floor(Math.random() * ids.length)];

        this.gameState.clearTileImageMap();
        this.gameState.clearWallImageMap();
        if (!floor.length && !obstacle.length) return;

        const wallSet = new Set(this.gameState.walls.map(w => `${w.x},${w.y}`));
        const exitKey = `${this.gameState.exit.x},${this.gameState.exit.y}`;

        for (let x = 0; x < cols; x++) {
            for (let y = 0; y < rows; y++) {
                const key = `${x},${y}`;

                if (key !== exitKey && floor.length > 0) {
                    const tileIndex = pick(floor);
                    this.gameState.setTileImage(x, y, tileIndex);
                }

                if (wallSet.has(key) && obstacle.length > 0) {
                    const obstacleIndex = pick(obstacle);
                    this.gameState.setWallImage(x, y, obstacleIndex);
                }
            }
        }
    }

    async loadUiImage(key) {
        const cached = this.imageLoader.getSingleImage(key);
        if (cached && !lostImage(cached)) return;
        const group = key.startsWith('portrait_') ? 'portraits' : key.startsWith('banner_') ? 'banners' : null;
        const needed = () => {
            const phase = this.gameState.phase;
            if (group === 'portraits') {
                const dialog = this.gameState.ui.dialog;
                return phase === 'class_selection' && CLASS_ORDER.includes(key.slice(9))
                    || !!schoolPortraits(dialog)?.includes(key.slice(9));
            }
            if (group === 'banners') return BANNER_KEYS[phase] === key;
            return MENU_PAGES.includes(phase);
        };
        try {
            if (group) {
                await this.imageLoader.loadSubpackage(group, { needed });
                if (!needed()) return;
            }
            const path = group ? `assets/ui/${group}/${key}.jpg` : COVER_IMAGES[key];
            const img = await this.imageLoader.loadImage(path, 2, needed);
            // 切页后不回填已释放的旧图。失败的图片在下次进页时单独补读。
            if (needed() && this.imageLoader.getSingleImage(key) !== img) this.imageLoader.setSingleImage(key, img);
        } catch {
            if (needed()) console.warn('[RSEP] 界面图片未就绪', key);
        }
    }

    startLoadedIdle({ spriteId, animationName }) {
        if (animationName !== 'idle' || MENU_PAGES.includes(this.gameState.phase)) return;
        const manager = this.spriteAnimationManager;
        const { player, monsters } = this.gameState;
        if (player.spriteId === spriteId && !manager.animations.has('player')) {
            manager.playAnimation('player', spriteId, 'idle');
        }
        for (const m of monsters) {
            if (m.spriteId === spriteId && !manager.animations.has(m.id)) {
                manager.playAnimation(m.id, spriteId, 'idle');
            }
        }
        this.framePacer?.wake();
    }

    async loadSprites(scene) {
        try {
            const { loaded, partial, failed } = await this.spriteAnimationManager.prepareSprites(scene);
            if (partial || failed) console.warn('[RSEP] 精灵降级', { loaded, partial, failed });
        } catch {
            console.warn('[RSEP] 精灵加载失败，保留文字棋子');
        }
    }

    // 同一分包只读当前职业和当前卷。旧请求迟到时不顶掉切换后的新图。
    async loadBoardArt(key, file, metadata, current) {
        const { gameState: state, imageLoader: loader, tileBatch } = this;
        if (!loader) return;
        const cached = loader.getSingleImage(key);
        if (cached && current(cached) && !lostImage(cached.image)) return;
        const needed = () => this.tileBatch === tileBatch && !MENU_PAGES.includes(state.phase) && current(metadata);
        try {
            await loader.loadSubpackage(TILE_SUBPACKAGE_NAME, { resume: false });
            if (!needed()) return;
            const image = await loader.loadImage(`assets/tiles/${file}.jpg`, 1, needed);
            if (needed()) loader.setSingleImage(key, { ...metadata, image });
        } catch {
            // 装饰缺失时仍可掷骰和出招，下一次入场才重试。
        }
    }

    loadHorizon() {
        const state = this.gameState;
        if (!state.levelIndex) return;
        const act = actForLevel(state.levelIndex);
        return this.loadBoardArt('horizon', 'horizon-' + act.id, { act },
            item => !state.archive && item.act === actForLevel(state.levelIndex));
    }

    loadDiceTray() {
        const { player } = this.gameState;
        const classId = player.class;
        const slug = CLASS_SPRITE_MAP[classId];
        if (!slug) return;
        return this.loadBoardArt('diceTray', 'tray-' + slug, { classId },
            item => player.class === item.classId);
    }

    async loadCourt(batch) {
        const court = batch?.court;
        const active = () => batch === this.tileBatch;
        if (court && court !== 'moon') {
            try {
                return await this.imageLoader.loadImage(`assets/tiles/court-${court}.jpg`, 1, active);
            } catch {
                if (batch !== this.tileBatch) return null;
                batch.failed = true;
            }
        }
        return this.imageLoader.loadImage('assets/tiles/moon-court.jpg', 1, active);
    }

    // 地砖分包只给一次前台补读机会，庭心、石障、远景及骰盘共用同一次分包请求。
    retryBoardPackage() {
        const { phase, archive } = this.gameState;
        if (!this.retryTiles || this.hidden || MENU_PAGES.includes(phase)) return;
        this.loadTiles(true);
        if (!this.tileBatch || BANNER_KEYS[phase]) return;
        if (!archive) this.loadHorizon();
        this.loadDiceTray();
    }

    async loadTiles(retry = false, currentCourt = null) {
        this.retryTiles = false;
        const batch = this.tileBatch;
        const foreground = this.imageLoader.foregrounds;
        if (batch) {
            batch.failed = false;
            batch.ready = false;
        }
        try {
            await this.imageLoader.loadSubpackage(TILE_SUBPACKAGE_NAME, { resume: false });
            if (batch !== this.tileBatch) return;
            const stone = this.imageLoader.getSingleImage?.('stoneWards');
            const [ground, wards] = await Promise.all([
                currentCourt && !lostImage(currentCourt) ? currentCourt : this.loadCourt(batch),
                stone && !lostImage(stone) ? stone : this.imageLoader.loadImage('assets/tiles/stone-wards.png', 1,
                    () => batch === this.tileBatch)
            ]).catch(() => []);
            if (batch !== this.tileBatch) return;
            if (ground && wards && !lostImage(ground) && !lostImage(wards)) {
                if (ground !== currentCourt) this.imageLoader.setSingleImage('moonCourt', ground);
                if (stone !== wards) this.imageLoader.setSingleImage('stoneWards', wards);
                if (this.tileIds || this.imageLoader.cacheSets?.size) this.releaseFallbackTiles();
                if (this.isWeChatGame) console.log('[RSEP] 庭院就绪');
            } else {
                if (batch) batch.failed = true;
                await this.loadFallbackTiles();
            }
            if (batch !== this.tileBatch) return;
            if (batch) batch.ready = true;
            this.renderer.gridDirty = true;
        } catch {
            if (batch !== this.tileBatch) return;
            if (batch) batch.failed = this.isWeChatGame;
            this.retryTiles = this.isWeChatGame && !retry;
            console.warn('[RSEP] 地砖分包未就绪，保留基础棋盘');
            if (foreground !== this.imageLoader.foregrounds) this.retryBoardPackage();
        }
    }

    async loadFallbackTiles() {
        const batch = this.tileBatch;
        const previousExit = this.imageLoader.getSingleImage?.('exit');
        const needed = () => batch === this.tileBatch;
        const preload = (dir, key) => this.imageLoader.preloadTiles(tileManifest(dir), {
            cacheKey: key, concurrency: 4, reuse: true, needed
        });
        const [floor, obstacle, exit] = await Promise.all([
            preload('dungeon_tiles', TILE_CACHE_KEYS.floor),
            preload('obstacles', TILE_CACHE_KEYS.obstacle),
            previousExit && !lostImage(previousExit) ? previousExit
                : this.imageLoader.loadImage(EXIT_TILE_PATH, 3, needed).catch(() => null)
        ]);
        if (batch !== this.tileBatch) return;
        if (exit && exit !== previousExit) this.imageLoader.setSingleImage('exit', exit);
        this.tileIds = { floor: floor.ids, obstacle: obstacle.ids };
        this.gameState.tileSetSizes = { floor: floor.loaded, obstacle: obstacle.loaded };
        this.randomizeTileMaps();
        if (this.isWeChatGame) console.warn('[RSEP] 回退到地砖', floor.loaded, obstacle.loaded, Boolean(exit));
    }

    start() {
        this.updateViewport();
        this.gameState.phase = 'title';
        // 设置卷首页后再请求背景，以免被当成旧场景。题签放在第一次绘制之后。
        this.imagePage = 'title';
        this.loadUiImage('title_scroll');
        this.updateUiLayout();
        this.syncAudioTheme();
        this.loop();
        this.loadUiImage('scroll_title');
    }

    syncAudioTheme() {
        if (!this.audioManager) return;
        const phase = this.gameState.phase;
        const lvl = this.gameState.levelIndex || 1;

        const reader = ['album', 'readings', 'schoolBook'].includes(this.gameState.ui.dialog?.kind);
        if (reader || phase === 'archive' || phase === 'story' || phase === 'between_levels') {
            const tale = !reader && phase === 'archive' && this.gameState.archive?.study?.tale;
            this.audioManager.setTheme(tale ? 'tale' : 'reading', 1);
        } else if (phase === 'title' || phase === 'class_selection') {
            this.audioManager.setTheme('title', 1);
        } else if (phase === 'victory') {
            this.audioManager.setTheme('victory', lvl);
        } else if (phase === 'game_over') {
            this.audioManager.setTheme('gameover', lvl);
        } else {
            const isBoss = this.gameState.isBoss;
            this.audioManager.setTheme(isBoss ? 'boss' : 'explore', lvl,
                this.gameState.archive?.region ?? null, this.gameState.riddle?.kind ?? null);
        }
    }

    updateViewport() {
        this.framePacer?.wake();
        this.viewport = fitViewport(this.playArea || this.getLogicalSize());
        if (this.renderer) {
            this.renderer.viewport = { ...this.viewport, ...this.getLogicalSize() };
            this.renderer.gridDirty = true;
        }
    }

    transformToVirtual(screenX, screenY) {
        return toVirtual(this.viewport, screenX, screenY);
    }

    resolveRequestAnimationFrame() {
        if (this.canvas && typeof this.canvas.requestAnimationFrame === 'function') {
            return (callback) => this.canvas.requestAnimationFrame(callback);
        }
        if (typeof requestAnimationFrame === 'function') {
            return (callback) => requestAnimationFrame(callback);
        }
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            return (callback) => window.requestAnimationFrame(callback);
        }
        return function (callback) {
            return setTimeout(callback, 1000 / 60);
        };
    }

    setHidden(hidden) {
        const wasHidden = this.hidden;
        const state = this.gameState;
        this.hidden = hidden;
        this.imageLoader?.setHidden?.(hidden);
        this.rewardedVideo?.setHidden?.(hidden);
        if (hidden) {
            state.travelling = false;
            this.inputManager.cancelTouch();
        } else {
            this.framePacer?.wake();
            if (wasHidden) {
                this._journeys?.images?.cancelInactive?.(state);
                this.retryBoardPackage();
                // 回前台允许再补一次绘制失效的图，不重启已耗尽的分包重试。
                if (this.imageLoader?.drawLoss) {
                    this.repairedImages = null;
                    this.imageLoader.drawLoss.pending = true;
                }
                state.ui.dialog?.resumeImage?.();
            }
        }
        // 回合与结算各自只重试未落盘的数据，避免同一次前后台切换写两次案册。
        const captured = hidden && !wasHidden && !state.ui.dialog?.pending && this.saveBattleProgress();
        if (Boolean(wasHidden) !== hidden && !state.debug) {
            if (state.schoolSaveError && !state.schoolReadError) retrySchoolProgress(state);
            const inRun = !['title', 'story', 'archive', 'victory', 'class_selection'].includes(state.phase);
            if (!captured && inRun && state.checkpoint && !state.checkpointSaved && !state.storageProtected
                && !state.fixedBattle && (!state.archive || state.caseId)) {
                this.storeCheckpoint(state.checkpoint);
            } else if (this.retryRewardClear() || (state.archive ? retryBookSave(state) : retryVictorySave(state))) {
                this.updateUiLayout();
            }
        }
        if (wasHidden && !hidden && this.pendingRewardNotice) {
            const show = this.pendingRewardNotice;
            this.pendingRewardNotice = null;
            show();
        }
        this.syncPause();
        this.audioManager.setHidden(hidden || !!state.ui.dialog?.pending);
    }

    // 后台与退出确认可以重叠，最后一个暂停原因解除时只补偿一次时钟。
    syncPause() {
        const now = Date.now();
        const state = this.gameState;
        if (this.hidden || state.ui.dialog || state.ui.showHelpModal) {
            state.lastDecisionAt = null;
            if (this.pausedAt == null) this.pausedAt = now;
            return;
        }
        if (this.pausedAt == null) return;
        const elapsed = now - this.pausedAt;
        this.pausedAt = null;
        state.lastDecisionAt = now;
        if (state.phase === 'rolling') state.rollEndTime += elapsed;
        if (state.ui.defeatAt != null) state.ui.defeatAt += elapsed;
        if (state.ui.chapterBannerUntil) state.ui.chapterBannerUntil += elapsed;
        if (state.ui.inspectionUntil) state.ui.inspectionUntil += elapsed;
        if (state.revisit?.wonAt != null) state.revisit.wonAt += elapsed;
        if (state.school?.finishedAt != null) state.school.finishedAt += elapsed;
        for (const anim of state.animationManager.animations) anim.startTime += elapsed;
        for (const anim of this.spriteAnimationManager.animations?.values() || []) anim.frameStartTime += elapsed;
        this.spriteAnimationManager.lastUpdateTime = now;
    }

    loop() {
        if (this.hidden) {
            this._requestAnimationFrame(this._boundLoop);
            return;
        }
        if (!this.gameState.ui.dialog && !this.gameState.ui.showHelpModal) {
            this.turnSystem.update();
            this.gameState.animationManager.update();
            this.spriteAnimationManager.update();
            if (this.gameState.travelling) this.advanceTravel();
            const wonAt = this.gameState.revisit?.wonAt;
            if (wonAt != null && Date.now() - wonAt >= GameConfig.UI.EVIDENCE_SEAL_MS) this.journeys.finishRevisit();
        }

        this.syncAudioTheme();

        if (this.renderer) {
            this.prepareImages();
            if (!this.framePacer || this.framePacer.shouldDraw(this)) {
                this.renderer.render();
                this.refreshShortcuts?.();
            }
        }

        this._requestAnimationFrame(this._boundLoop);
    }

    getLogicalSize() {
        if (typeof this.logicalWidth === 'number' && typeof this.logicalHeight === 'number') {
            return { width: this.logicalWidth, height: this.logicalHeight };
        }
        return { width: this.canvas.width, height: this.canvas.height };
    }

    updateUiLayout() {
        const width = GameConfig.DESIGN_WIDTH;
        const ui = GameConfig.UI;
        const margin = ui.MARGIN;

        // 1. Header & Top-right Quick Utility Buttons
        const headerX = margin;
        const headerY = ui.HEADER_Y;
        const headerW = width - margin * 2;
        const headerH = ui.HEADER_HEIGHT;

        const topButtons = {
            mute: { x: 460, y: 27, w: 80, h: 80 },
            help: { x: 548, y: 27, w: 80, h: 80 },
            menu: { x: 636, y: 27, w: 80, h: 80 }
        };

        // 2. Threat & Tactical Hint Bar
        const threatBar = {
            x: margin,
            y: ui.THREAT_BAR_Y,
            w: width - margin * 2,
            h: ui.THREAT_BAR_HEIGHT
        };

        // 3. Skill Button & Auto-Assign Button
        const skillButton = {
            x: ui.SKILL_BUTTON_X,
            y: ui.SKILL_BUTTON_Y,
            w: ui.SKILL_BUTTON_WIDTH,
            h: ui.SKILL_BUTTON_HEIGHT
        };
        const autoAssignBtn = {
            x: width - 188,
            y: ui.SKILL_BUTTON_Y,
            w: 156,
            h: ui.SKILL_BUTTON_HEIGHT
        };

        // 4. Dice Tray & 3 Energy Dice
        const diceRowY = ui.DICE_ROW_Y;
        const diceSize = ui.DICE_SIZE;
        const diceGap = ui.DICE_GAP;
        const diceRowW = diceSize * 3 + diceGap * 2;
        const diceRowX = Math.floor((width - diceRowW) / 2);

        // 5. Four Attribute Slots (轻功 · 降伏 · 护体 · 射程)
        const slotRowY = ui.SLOT_ROW_Y;
        const slotW = ui.SLOT_WIDTH;
        const slotH = ui.SLOT_HEIGHT;
        const slotGap = ui.SLOT_GAP;
        const slotsRowW = slotW * 4 + slotGap * 3;
        const slotsX = Math.floor((width - slotsRowW) / 2);

        // 6. Primary Action Button
        const buttonW = ui.BUTTON_WIDTH;
        const buttonH = ui.BUTTON_HEIGHT;
        const buttonX = Math.floor((width - buttonW) / 2);
        const buttonY = ui.BUTTON_Y;

        // 7. Title Screen
        const titleScreen = {
            startBtn: { x: 84, y: 966, w: 582, h: 108 },
            continueBtn: { x: 62, y: 966, w: 380, h: 108 },
            newBtn: { x: 458, y: 966, w: 230, h: 108 },
            practiceBtn: { x: 84, y: 1092, w: 582, h: 90 },
            schoolBtn: { x: 84, y: 1200, w: 186, h: 84 },
            helpBtn: { x: 282, y: 1200, w: 198, h: 84 },
            audioBtn: { x: 492, y: 1200, w: 174, h: 84 }
        };

        const label = homeRetryLabel(this.gameState);
        if (label) titleScreen.retry = { x: 84, y: 864, w: 582, h: 86, label };
        titleScreen.recommendPractice = !this.gameState.floorReadError && !this.gameState.checkpoint && !this.gameState.practiceSeen
            && !(this.gameState.bestRecord?.bestFloor > 1 || this.gameState.bestRecord?.victories);
        if (titleScreen.recommendPractice) {
            [titleScreen.startBtn, titleScreen.practiceBtn] = [titleScreen.practiceBtn, titleScreen.startBtn];
        }

        const secondRow = titleScreen.recommendPractice ? titleScreen.startBtn : titleScreen.practiceBtn;
        secondRow.w = 282;
        titleScreen.archiveBtn = { x: 384, y: secondRow.y, w: 282, h: secondRow.h };

        // 8. Class Selection Screen
        const cTitleY = ui.CLASS_TITLE_Y;
        const cShowY = ui.CLASS_SHOWCASE_Y;
        const cShowW = ui.CLASS_SHOWCASE_WIDTH;
        const cShowH = ui.CLASS_SHOWCASE_HEIGHT;
        const cShowX = Math.floor((width - cShowW) / 2);

        const cSelY = ui.CLASS_SELECTION_Y;
        const cBtnW = ui.CLASS_BTN_WIDTH;
        const cBtnH = ui.CLASS_BTN_HEIGHT;
        const cBtnGap = ui.CLASS_BTN_GAP;
        const totalBtnW = CLASS_ORDER.length * cBtnW + (CLASS_ORDER.length - 1) * cBtnGap;
        const cBtnStartX = Math.floor((width - totalBtnW) / 2);

        const hasTrial = !this.gameState.archive && !this.gameState.caseId;
        const cConfirmW = hasTrial ? 416 : 520;
        const cConfirmH = 98;
        const cConfirmX = hasTrial ? cShowX + cShowW - cConfirmW : Math.floor((width - cConfirmW) / 2);
        const cConfirmY = ui.CLASS_CONFIRM_Y;

        const classRects = {
            title: { x: 0, y: cTitleY, w: width, h: 60 },
            backBtn: { x: cShowX, y: 26, w: 128, h: 86 },
            helpBtn: { x: width - cShowX - 116, y: 26, w: 116, h: 86 },
            showcase: { x: cShowX, y: cShowY, w: cShowW, h: cShowH },
            showcaseStage: { x: cShowX + 28 + 296 + 22, y: cShowY + 104, w: cShowW - 296 - 78, h: 186 },
            icons: {},
            trialBtn: hasTrial ? { x: cShowX, y: cConfirmY, w: cConfirmX - cShowX - 18, h: cConfirmH } : null,
            confirmBtn: { x: cConfirmX, y: cConfirmY, w: cConfirmW, h: cConfirmH }
        };

        CLASS_ORDER.forEach((id, index) => {
            classRects.icons[id] = {
                x: cBtnStartX + index * (cBtnW + cBtnGap),
                y: cSelY,
                w: cBtnW,
                h: cBtnH
            };
        });

        // 9. Between Levels Shrine & Upgrade Modal
        const betweenLevels = shrineLayout();

        // 10. Victory & Game Over Modal
        const ePanelX = 45;
        const compact = isMainDefeat(this.gameState);
        const ePanelY = compact ? 367 : 198;
        const ePanelW = 660;
        const ePanelH = compact ? 600 : 820;
        const resultButtonY = ePanelY + (compact ? 462 : 664);
        const endGame = {
            panel: { x: ePanelX, y: ePanelY, w: ePanelW, h: ePanelH },
            retryBtn: { x: ePanelX + 20, y: resultButtonY, w: 300, h: 104 },
            menuBtn: { x: ePanelX + 340, y: resultButtonY, w: 300, h: 104 },
            recoverBtn: { x: ePanelX + 20, y: ePanelY + 792, w: 620, h: 96 },
            reviveBtn: { x: ePanelX + 20, y: ePanelY + 792, w: 620, h: 96 },
            lowerReviveBtn: { x: ePanelX + 20, y: ePanelY + 906, w: 620, h: 96 }
        };

        // 11. Help & Bestiary Modal
        const hPanelX = 35;
        const hPanelY = 78;
        const hPanelW = 680;
        const hPanelH = 1178;
        const helpModal = {
            panel: { x: hPanelX, y: hPanelY, w: hPanelW, h: hPanelH },
            rulesTab: { x: hPanelX + 28, y: hPanelY + 99, w: 147, h: 90 },
            bestiaryTab: { x: hPanelX + 187, y: hPanelY + 99, w: 147, h: 90 },
            spiritsTab: { x: hPanelX + 346, y: hPanelY + 99, w: 147, h: 90 },
            settingsTab: { x: hPanelX + 505, y: hPanelY + 99, w: 147, h: 90 },
            feedbackRows: feedbackRows(this.gameState.feedback, hPanelX + 28, hPanelY + 215),
            reviewBtn: this.gameState.rewardReview ? { x: 143, y: 1011, w: 464, h: 90 } : null,
            closeBtn: { x: hPanelX + 140, y: hPanelY + 1042, w: 400, h: 96 }
        };

        this.gameState.ui.layout = {
            archive: archiveLayout(),
            titleScreen,
            classSelection: classRects,
            header: { x: headerX, y: headerY, w: headerW, h: headerH },
            topButtons,
            threatBar,
            skillButton,
            autoAssignBtn,
            diceTray: { x: 32, y: ui.BOTTOM_UI_START, w: width - 64, h: 116 },
            diceArea: { x: diceRowX, y: diceRowY, w: diceRowW, h: diceSize },
            dice: {
                d1: { x: diceRowX, y: diceRowY, w: diceSize, h: diceSize },
                d2: { x: diceRowX + diceSize + diceGap, y: diceRowY, w: diceSize, h: diceSize },
                d3: { x: diceRowX + (diceSize + diceGap) * 2, y: diceRowY, w: diceSize, h: diceSize }
            },
            slots: {
                footwork: { x: slotsX, y: slotRowY, w: slotW, h: slotH },
                subjugation: { x: slotsX + slotW + slotGap, y: slotRowY, w: slotW, h: slotH },
                goldenBell: { x: slotsX + (slotW + slotGap) * 2, y: slotRowY, w: slotW, h: slotH },
                range: { x: slotsX + (slotW + slotGap) * 3, y: slotRowY, w: slotW, h: slotH }
            },
            primaryButton: { x: buttonX, y: buttonY, w: buttonW, h: buttonH },
            rerollBtn: { x: 564, y: buttonY, w: 154, h: buttonH },
            exitPractice: { x: 32, y: buttonY, w: 154, h: buttonH },
            returnBtn: { x: 32, y: buttonY, w: 154, h: buttonH },
            practiceEnd: {
                panel: { x: 48, y: 292, w: 654, h: 746 },
                continueBtn: { x: 103, y: 770, w: 544, h: 106 },
                retryBtn: { x: 103, y: 894, w: 544, h: 90 }
            },
            dialog: {
                talisman: {
                    panel: { x: 40, y: 362, w: 670, h: 730 },
                    rows: [525, 664, 803].map(y => ({ x: 70, y, w: 610, h: 122 })),
                    cancel: { x: 182, y: 955, w: 386, h: 98 }
                },
                panel: { x: 45, y: 450, w: 660, h: 402 },
                dismiss: { x: 231, y: 706, w: 288, h: 102 },
                cancel: { x: 75, y: 706, w: 288, h: 102 },
                confirm: { x: 387, y: 706, w: 288, h: 102 }
            },
            betweenLevels,
            endGame,
            helpModal
        };

    }

    toggleAudioMute() {
        if (!this.audioManager) return;
        toggleFeedback(this.gameState, this.audioManager, 'master');
    }

    abandonRun() {
        const state = this.gameState;
        if (!isMainDefeat(state) || defeatPlaying(state) || state.ui.dialog) return;
        const floor = state.checkpoint;
        if (!state.debug && !state.storageProtected && floor) {
            this.storeCheckpoint(null, { retryOnce: true });
            if (!state.checkpointSaved && !state.storageProtected) {
                state.checkpoint = floor;
                this.showDialog('unavailable');
                state.ui.dialog.clearFailed = true;
                return;
            }
        }
        state.checkpoint = null;
        this.openMenu('title');
    }

    requestRestart() {
        const state = this.gameState;
        const floor = state.checkpoint;
        if (!floor || state.ui.dialog || defeatPlaying(state) || !(isMainDefeat(state) || state.canRetryBarrier)) return;
        if (!state.debug && !state.checkpointSaved && !state.storageProtected) this.storeCheckpoint(floor, { retryOnce: true });
        if (!state.debug && (!state.checkpointSaved || state.storageProtected)) {
            this.showDialog('unavailable');
            state.ui.dialog.storage = true;
            return;
        }
        if (floor.battle?.kind === 'paid') return this.enterFloor(floor);
        if (!state.rewardReady) return this.showDialog('unavailable');
        this.showDialog('restart');
    }

    restartCurrentClass() {
        if (isMainDefeat(this.gameState) || this.gameState.canRetryBarrier) return this.requestRestart();
        if (this.gameState.phase === 'victory' && !this.gameState.archive && this.gameState.checkpoint) {
            this.openMenu('title');
            return;
        }
        if (this.gameState.phase === 'game_over' && this.gameState.checkpoint) {
            this.consumeRewardTurn();
            this.enterFloor(this.gameState.checkpoint);
            return;
        }
        const cls = this.gameState.player.class || 'swordMaster';
        this.verifyAndSelectClass(cls);
    }

    startPractice() {
        const state = this.gameState;
        if (state.phase !== 'title' || state.ui.dialog || state.ui.showHelpModal) return;
        state.practice = newPractice(state);
        this.verifyAndSelectClass('swordMaster');
    }

    exitPractice(phase = 'title') {
        const state = this.gameState;
        const practice = state.practice;
        if (!practice) return;
        state.practice = null;
        state.resetForNewRun();
        if (practice.checkpoint) restoreFloor(state, practice.checkpoint);
        state.checkpointSaved = practice.checkpointSaved;
        state.ui.classSelectionIndex = practice.selection;
        this.openMenu(phase);
    }

    completePractice() {
        const state = this.gameState;
        state.practice.finishedAt = Date.now();
        state.practiceSeen = true;
        if (!state.debug) writeValue(PRACTICE_STORAGE_KEY, '1');
        state.toastManager?.clear();
        this.audioManager?.play('level_clear');
    }

    openMenu(phase = 'class_selection', sound = 'scroll_open') {
        this.clearBattleEffects();
        this.gameState.phase = phase;
        this.updateUiLayout();
        if (this.renderer) {
            this.renderer.fadeAlpha = 0.7;
            this.renderer.fadeState = 'in';
        }
        this.audioManager?.play(sound);
    }

    selectClass() {
        const state = this.gameState;
        if (state.checkpoint) {
            this.showDialog('replace');
        } else {
            this.verifyAndSelectClass(CLASS_ORDER[state.ui.classSelectionIndex]);
        }
    }

    showDialog(kind) {
        this.onPointerCancel();
        const advice = rewardAdvice(this.gameState, kind);
        this.gameState.ui.dialog = advice ? { kind, advice } : { kind };
        if (advice) this.gameState.rewardReview?.offer(this.gameState, this.gameState.ui.dialog);
        this.syncPause();
        this.audioManager.play('click');
    }

    closeDialog() {
        const { ui } = this.gameState;
        if (ui.dialog?.advice) this.gameState.rewardReview?.leave(ui.dialog, false);
        if (ui.dialog?.kind === 'readings') delete ui.lanternPortrait;
        ui.dialog = null;
        ui.isSliding = false;
        this.syncPause();
    }

    confirmDialog() {
        const state = this.gameState;
        const dialog = state.ui.dialog;
        if (!dialog || dialog.pending) return;
        if (dialog.advice?.hopeless) return this.closeDialog();
        if (dialog.kind === 'restart' || dialog.kind === 'revive' || dialog.kind === 'reroll') {
            this.watchRewardVideo(dialog);
            return;
        }
        this.closeDialog();
        if (dialog.kind === 'retryFloor' || dialog.kind === 'retryRecord') return this.retryHome(true);
        if (dialog.kind === 'retryBook') return this.journeys.retryBook(true);
        if (dialog.kind === 'restartRiddle' && state.riddle) this.journeys.playRiddle(state.riddle.id);
        if (dialog.kind === 'recover') this.recoverAtShrine();
        if (dialog.kind === 'lethal' || dialog.kind === 'missLamp') this.endTurn(true);
        if (dialog.kind === 'blood') this.useSkill(true);
        if (dialog.kind === 'leave') {
            if (state.revisit) return this.journeys.finishRevisit();
            if (state.archive?.study) return openStudy(this.journeys);
            if (state.archive?.picks) return this.journeys.showPicks();
            if (mainRun(state)) {
                if (state.checkpoint?.rewardTurn) this.consumeRewardTurn();
                else if (!this.saveBattleProgress()) this.retryCheckpointBeforeMenu();
            } else {
                if (state.caseId) this.retryCheckpointBeforeMenu();
                this.consumeRewardTurn();
            }
            if (state.archive) this.journeys.shelf();
            else this.openMenu('title');
        }
        if (dialog.kind === 'replace') this.verifyAndSelectClass(CLASS_ORDER[state.ui.classSelectionIndex]);
    }

    // 后台照常发奖和存盘。只延后短提示，等回到前台补存完毕才判断是否还需警告。
    notifyReward(message, type = 'success') {
        const { checkpoint, phase } = this.gameState;
        const show = () => {
            const state = this.gameState;
            if (state.checkpoint !== checkpoint || state.phase !== phase) return;
            const temporary = type === 'success' && !state.debug && !state.checkpointSaved;
            this.eventBus.emit('TOAST_SHOW', {
                message: temporary ? '奖励已生效 · 未能保存，请勿退出' : message,
                type: temporary ? 'warning' : type
            });
        };
        if (this.hidden) this.pendingRewardNotice = show;
        else show();
    }

    async watchRewardVideo(dialog) {
        const state = this.gameState;
        const checkpoint = state.checkpoint;
        if (!dialog || dialog !== state.ui.dialog || dialog.pending || dialog.advice?.hopeless) return;
        const restart = dialog.kind === 'restart';
        if (restart) {
            if (!checkpoint || !state.rewardReady || !(isMainDefeat(state) || state.canRetryBarrier)) return;
        } else if (dialog.kind === 'revive' ? !state.canRevive : dialog.kind !== 'reroll' || !state.canReroll) return;
        const review = restart ? null : state.rewardReview;
        review?.leave(dialog, true);
        dialog.pending = true;
        state.ui.reviveCancelled = false;
        dialog.waitAction = () => this.rewardedVideo?.loading ? 'cancelLoading'
            : this.rewardedVideo?.canAbandonWait ? 'abandonWait' : null;
        this.inputManager.cancelTouch();
        this.audioManager.setHidden(true);
        let result;
        try {
            const canPlay = () => state.ui.dialog === dialog && state.checkpoint === checkpoint
                && (state.caseId ? bookCurrent(state) : floorCurrent(state));
            result = state.debug ? 'completed' : await this.rewardedVideo.show(canPlay);
        } catch {
            result = 'unavailable';
        } finally {
            this.inputManager.cancelTouch();
            this.audioManager.setHidden(!!this.hidden);
        }
        review?.result(dialog.kind, result, state.ui.dialog !== dialog || state.checkpoint !== checkpoint);
        if (state.ui.dialog !== dialog) return;
        this.closeDialog();
        if (state.checkpoint !== checkpoint) return;
        if (result === 'completed') {
            state.toastManager.clear();
            state.animationManager.clear();
            state.ui.inspectedMonsterId = null;
            if (restart) {
                if (!(isMainDefeat(state) || state.canRetryBarrier)) return;
                delete checkpoint.rewardTurn;
                checkpoint.battle = { kind: 'paid' };
                this.storeCheckpoint(checkpoint, { retryOnce: true });
                if (!state.debug && !state.checkpointSaved) {
                    this.showDialog('unavailable');
                    state.ui.dialog.storage = true;
                    return;
                }
                if (this.hidden) this.pausedAt = Date.now();
                return this.enterFloor(checkpoint);
            }
            if (this.turnSystem.applyVideoReward(dialog.kind)) {
                // onClose 可能比 onShow 先到。新掷骰只补偿发奖之后的后台时间。
                if (this.hidden) this.pausedAt = Date.now();
                delete checkpoint.battle;
                checkpoint.rewardTurn = captureRewardTurn(state, dialog.kind);
                review?.granted(state);
                this.storeCheckpoint(checkpoint, { retryOnce: this.hidden });
                const rolled = state.energyDice.filter(die => !die.isSaved).length;
                const reward = dialog.kind === 'revive' ? `原地复活 · 道行恢复至 ${state.player.hp}`
                    : `已重投 ${rolled} 颗普通骰` + (rolled < 3 ? ' · 金骰已保留' : '');
                this.notifyReward(reward);
            } else if (review) review[dialog.kind].expired++;
        } else if (result === 'unavailable' || result === 'blocked') {
            this.showDialog('unavailable');
            state.ui.dialog.storage = result === 'blocked';
        } else if (result === 'cancelled') {
            // 战败结算层覆盖短提示，复活结果要在该层本身显示，切回前台后仍能读到。
            if (dialog.kind === 'revive') state.ui.reviveCancelled = true;
            else this.notifyReward('未领取奖励 · 机会仍在', 'info');
        }
    }

    triggerShowcasePreview() {
        const idx = this.gameState.ui.classSelectionIndex || 0;
        const classId = CLASS_ORDER[idx] || 'swordMaster';
        const spriteId = CLASS_SPRITE_MAP[classId];
        if (spriteId && this.spriteAnimationManager) {
            const nextAnim = this._lastPreviewAction === 'attack' ? 'move' : 'attack';
            this._lastPreviewAction = nextAnim;
            this.spriteAnimationManager.playAnimation('showcase', spriteId, nextAnim);
        }
        if (this.audioManager) {
            this.audioManager.play(attackSound(classId));
        }
    }

    getTouchTarget(x, y) {
        if (this.hidden) return null;
        const target = targetAt(this.gameState, x, y);
        return target && !practiceAllows(this.gameState, target) ? 'guide' : target;
    }

    onPointerDown(x, y, touchStart = false) {
        this.framePacer?.wake();
        const state = this.gameState;
        const ui = state.ui;
        const target = this.getTouchTarget(x, y);
        if (!target) return true;
        const [action, key] = target.split(':');
        ui.chapterBannerUntil = 0;
        if (action === 'foldChapter') return true;
        if (action !== 'tile') ui.inspectionUntil = 0;
        state.toastManager?.clear();
        notePlay(state);
        if ((state.archive || action === 'archive') && this.journeys.handle(action, key)) return true;
        switch (action) {
            case 'tile': return false;
            case 'practice': this.startPractice(); break;
            case 'schoolBook': openSchoolBook(this, key ? Number(key) : undefined); break;
            case 'schoolIndex': openSchoolIndex(this); break;
            case 'schoolRead': turnSchoolPage(this); break;
            case 'schoolRetry': retrySchoolBook(this); break;
            case 'schoolRole': this.startSchool(key); break;
            case 'trial': this.startSchool(); break;
            case 'exitTrial': this.exitSchool(); break;
            case 'schoolGuide': this.toggleSchoolGuide(); break;
            case 'exitPractice': this.exitPractice(); break;
            case 'finishPractice':
                this.exitPractice(state.practice.checkpoint ? 'title' : 'class_selection');
                break;
            case 'again':
                this.exitPractice();
                this.startPractice();
                break;
            case 'guide':
                state.practice.nudgeUntil = Date.now() + 520;
                break;
            case 'cancelLoading': this.rewardedVideo.cancelLoading(); break;
            case 'abandonWait': this.rewardedVideo.abandonWait(); break;
            case 'cancel': this.closeDialog(); break;
            case 'confirm': this.confirmDialog(); break;
            case 'album': openAlbumPage(this, key ? Number(key) : undefined); break;
            case 'closeHelp': this.setHelp(false); break;
            case 'tab':
                ui.helpTab = key;
                if (key === 'spirits') this.journeys.images.open();
                this.audioManager.play('click');
                break;
            case 'setting': toggleFeedback(state, this.audioManager, key); break;
            case 'help': this.setHelp(true); break;
            case 'mute': this.toggleAudioMute(); break;
            case 'retryHome': this.retryHome(); break;
            case 'continue': this.enterFloor(state.checkpoint); break;
            case 'choose': this.openMenu(); break;
            case 'title':
                if (state.caseId) this.journeys.showCase(state.caseId);
                else this.openMenu('title');
                break;
            case 'select': this.selectClass(); break;
            case 'class':
                ui.classSelectionIndex = CLASS_ORDER.indexOf(key);
                this.audioManager.play('click');
                break;
            case 'slide':
                if (!touchStart && key === 'stage') this.triggerShowcasePreview();
                ui.isSliding = true;
                ui.slideStartX = x;
                ui.slideStartY = y;
                break;
            case 'retry': this.restartCurrentClass(); break;
            case 'abandonRun': this.abandonRun(); break;
            case 'retryBarrier': this.requestRestart(); break;
            case 'leave':
            case 'recover':
            case 'reroll':
            case 'revive': this.showDialog(action); break;
            case 'rest': this.restAtShrine(); break;
            case 'shrine': this.selectShrineOption(key); break;
            case 'shrineEnemy':
                ui.shrineEnemyHidden = !ui.shrineEnemyHidden;
                this.audioManager?.play('click');
                break;
            case 'shrineConfirm': this.applyBetweenLevelChoice(ui.shrineChoice); break;
            case 'chapter':
                ui.chapterBannerUntil = Date.now() + GameConfig.UI.BANNER_MS;
                this.audioManager.play('scroll_open');
                break;
            case 'debug': this.debugSkipLevel(); break;
            case 'skill': this.useSkill(); break;
            case 'talisman': this.chooseTalisman(Number(key)); break;
            case 'auto':
                this.turnSystem.autoAssignDice();
                ui.selectedDiceId = null;
                break;
            case 'recall':
                this.turnSystem.clearDieAssignment(key);
                ui.selectedDiceId = null;
                break;
            case 'drag': this.startDrag(key, x, y, touchStart); break;
            case 'slot': this.placeDie(key); break;
            case 'travel': this.startTravel(); break;
            case 'stopTravel': state.travelling = false; break;
            case 'return': this.returnToOrigin(); break;
            case 'end': this.endTurn(); break;
        }
        return true;
    }

    startDrag(id, x, y, touch) {
        const ui = this.gameState.ui;
        const die = this.gameState.energyDice.find(d => d.id === id);
        const rect = ui.layout.dice[id];
        const half = Math.floor(GameConfig.UI.DICE_SIZE / 2);
        ui.draggingDiceId = id;
        ui.dragX = x;
        ui.dragY = y;
        ui.dragOffsetX = die.assignedTo || touch ? half : x - rect.x;
        ui.dragOffsetY = touch ? half + 70 : die.assignedTo ? half : y - rect.y;
        this.drag = { startX: x, startY: y, touch, moved: false, fromAssignedSlot: die.assignedTo };
    }

    placeDie(slotKey) {
        if (!practiceAllows(this.gameState, 'slot:' + slotKey)) return;
        const { ui, energyDice } = this.gameState;
        if (slotKey === 'range' && !ui.selectedDiceId && this.turnSystem.canAssignTo('range')
            && !energyDice.some(d => d.assignedTo === 'range')) return this.useSkill();
        const die = ui.selectedDiceId || energyDice.filter(d => !d.assignedTo)
            .sort((a, b) => b.value - a.value)[0]?.id;
        if (die && this.turnSystem.assignOrSwapDie(die, slotKey)) ui.selectedDiceId = null;
    }

    setHelp(visible) {
        this.onPointerCancel();
        const ui = this.gameState.ui;
        ui.showHelpModal = visible;
        if (visible) ui.helpTab = 'rules';
        this.syncPause();
        this.audioManager.play(visible ? 'scroll_open' : 'click');
    }

    chooseTalisman(index) {
        const ui = this.gameState.ui;
        if (ui.dialog?.kind !== 'talisman') return;
        const choice = ui.dialog.choices[index];
        if (!choice) return;
        this.closeDialog();
        ui.selectedDiceId = choice.id;
        this.useSkill();
    }

    useSkill(confirmed = false) {
        const state = this.gameState;
        if (state.skillsLocked || state.player.isMoving || state.ui.dialog || state.ui.showHelpModal) return;
        if (!confirmed && state.player.class === 'xingtianWarrior' && state.player.hp > 1
            && this.turnSystem.classSystem.isSkillAvailable()) {
            this.showDialog('blood');
            return;
        }
        if (state.player.class === 'maoshanDaoist' && this.turnSystem.classSystem.isSkillAvailable()
            && !state.ui.selectedDiceId && !state.energyDice.some(d => d.assignedTo === 'range')) {
            this.showDialog('talisman');
            state.ui.dialog.choices = this.turnSystem.talismanChoices();
            return;
        }
        // 符骰和蓄势可撤回。秘术重投会消耗道行或次数，保留换完后的战场直到行动。
        const dice = state.energyDice;
        if (!this.turnSystem.useActiveSkill() || dice === state.energyDice || state.fixedBattle) return;
        const reward = state.checkpoint?.rewardTurn;
        if (!reward) return this.saveBattleProgress();
        delete state.checkpoint.battle;
        // 原对象还关联着可能待补写的领取记录。更新时不再计一次发奖。
        Object.assign(reward, captureRewardTurn(state, reward.kind), { afterSkill: true });
        this.storeCheckpoint(state.checkpoint, { retryOnce: true });
    }

    beginAction() {
        if (this.gameState.phase !== 'energy') return false;
        const landing = this.turnSystem.plannedLanding;
        if (!this.turnSystem.beginAdventurerPhase()) return false;
        this.gameState.rewardReview?.acted(this.gameState);
        this.consumeRewardTurn();
        this.inputManager?.cancelTouch();
        // 配骰期的预演只作路标，必须亲自点格才消耗轻功。
        this.gameState.selectedTile = landing;
        return true;
    }

    returnToOrigin() {
        const state = this.gameState;
        if (this.hidden || state.ui.dialog || state.ui.showHelpModal || !this.turnSystem.returnToOrigin()) return false;
        this.inputManager?.cancelTouch();
        this.saveBattleProgress();
        this.audioManager?.play('click');
        return true;
    }

    debugShrine(level, talisman = false) {
        const state = this.gameState;
        if (!state.debug || state.phase !== 'title' || !Number.isInteger(level)
            || level < 1 || level >= LevelData.length) return false;
        state.resetForNewRun();
        state.levelIndex = level;
        Object.assign(state.player, {
            class: 'swordMaster', hp: 3, baseSpeed: 1, baseRange: 2,
            baseAttack: level >= 2 ? 2 : 1, baseDefense: level >= 3 ? 2 : 1
        });
        // 本机练习固定开头的骰面。使用御剑术时，金骰仍优先于示范骰。
        if (level === 2 && talisman) {
            state.player.class = 'maoshanDaoist';
            state.debugOpening = { level: 3, rolls: [[5, 5, 2]] };
        } else if (level === 2) {
            state.debugOpening = { level: 3, rolls: [[1, 1, 1], [6, 5, 4], [6, 5, 4]] };
        }
        if (level === 10) state.debugOpening = { level: 11, rolls: [[2, 4, 6], [3, 4, 1]] };
        this.enterFloor(captureShrine(state));
        return true;
    }

    debugSkipLevel() {
        if (!this.gameState.debug || this.gameState.fixedBattle) return;
        this._debugClickCount = (this._debugClickCount || 0) + 1;
        if (this._debugTimer) clearTimeout(this._debugTimer);
        this._debugTimer = setTimeout(() => { this._debugClickCount = 0; }, 1000);
        if (this._debugClickCount < 5) return;
        this._debugClickCount = 0;
        this.gameState.monsters.forEach(m => { m.hp = 0; });
        this._handleLevelExitReached();
    }

    recoverAtShrine() {
        const state = this.gameState;
        if (!state.canRecoverAtShrine) return false;
        // 以入层快照为准。只换上次古祠的一点强化，广告次数与入层统计原样保留。
        const { upgraded, rewardTurn, ...floor } = state.checkpoint;
        floor[upgraded]--;
        floor.hp = state.player.maxHp;
        this.enterFloor(floor);
        this.audioManager?.play('heal');
        return true;
    }

    saveShrine() {
        const state = this.gameState;
        if (state.checkpoint) this.storeCheckpoint(captureShrine(state));
        keepChapterProgress(state);
    }

    restAtShrine() {
        const state = this.gameState;
        if (!canRest(state)) return;
        this.retryCheckpointBeforeMenu();
        if (state.caseId) this.journeys.shelf();
        else this.openMenu('title');
    }

    selectShrineOption(choice) {
        const state = this.gameState;
        if (state.phase !== 'between_levels' || (choice && !shrineAvailable(state, choice))) return;
        state.ui.shrineChoice = choice;
        this.audioManager?.play('click');
    }

    applyBetweenLevelChoice(choice) {
        const state = this.gameState;
        if (state.phase !== 'between_levels' || state.levelIndex >= LevelData.length
            || !shrineAvailable(state, choice)) return false;

        const { player } = state;
        const upgrade = shrineUpgrades[choice];
        if (upgrade) player[upgrade.stat] += 1;
        else player.hp = player.maxHp;
        this.audioManager?.play(choice === 'heal' ? 'heal' : 'upgrade');
        const floor = captureFloor(this.gameState, this.gameState.levelIndex + 1);
        if (upgrade) floor.upgraded = upgrade.stat;
        this.enterFloor(floor);
        return true;
    }

    verifyAndSelectClass(classId) {
        const classData = ClassData[classId];
        if (!classData) return false;
        if (!keepChapterProgress(this.gameState) && this.gameState.checkpointSaved) {
            this.openMenu('title');
            this.eventBus?.emit('TOAST_SHOW', { message: '画页未存好，已保留原局。请先重试战绩', type: 'warning' });
            return false;
        }

        this.beginClass(classData);
        return true;
    }

    beginClass(data, trial = null) {
        const state = this.gameState;
        state.resetForNewRun();
        state.school = trial;
        Object.assign(state.player, {
            class: data.id, hp: trial?.hp ?? state.player.hp,
            baseSpeed: data.stats.speed, baseAttack: data.stats.attack,
            baseDefense: data.stats.defense, baseRange: data.stats.range
        });
        this.enterFloor(captureFloor(state, trial?.level.id ?? 1));
    }

    startSchool(role) {
        const state = this.gameState;
        const { ui, school } = state;
        const dialog = ui.dialog?.kind === 'schoolBook' ? ui.dialog : null;
        if (state.archive || state.caseId || (ui.dialog && !dialog) || ui.showHelpModal || state.player.isMoving) return;
        if (state.phase !== 'class_selection' && !school && !dialog) return;
        if (role && !(dialog?.classes.includes(role) || role === otherSchool(state))) return;
        if (dialog && (!role || dialog.reader || dialog.directory)) return;
        const id = role || school?.classId || CLASS_ORDER[ui.classSelectionIndex];
        const trial = newSchoolTrial(id, dialog?.page ?? school?.pairId);
        if (!trial) return;
        if (dialog) this.closeDialog();
        // 试招、重来和同局换派共用第一次进来时的主卷，含已领回合与未写成功的进度。
        trial.home = school?.home || {
            checkpoint: state.checkpoint, checkpointSaved: state.checkpointSaved,
            levelIndex: state.levelIndex, debugOpening: state.debugOpening
        };
        trial.selection = school?.selection ?? ui.classSelectionIndex;
        trial.guide = school?.classId === id ? school.guide : !trial.pairId;
        this.beginClass(ClassData[trial.classId], trial);
    }

    exitSchool() {
        const state = this.gameState;
        if (!state.school) return;
        const { home, pairId, selection } = state.school;
        state.resetForNewRun();
        this._journeys?.images?.cancelInactive?.(state);
        Object.assign(state, home);
        if (home.checkpoint) restoreFloor(state, home.checkpoint);
        if (selection != null) state.ui.classSelectionIndex = selection;
        if (pairId) {
            this.openMenu('title', 'click');
            openSchoolBook(this, pairId);
        } else this.openMenu();
    }

    toggleSchoolGuide() {
        const { school } = this.gameState;
        if (!school || school.finishedAt != null) return;
        school.guide = !school.guide;
        this.audioManager?.play('click');
    }

    dragTarget(x, y) {
        const ui = this.gameState.ui;
        const slot = hitSlot(ui.layout, x, y);
        if (slot || !this.drag?.touch) return slot;
        // 为了让手指不遮住骰面，上提后的骰心落在槽里也算命中。
        const half = Math.floor(GameConfig.UI.DICE_SIZE / 2);
        return hitSlot(ui.layout, x - ui.dragOffsetX + half, y - ui.dragOffsetY + half);
    }

    onPointerMove(x, y) {
        const { ui } = this.gameState;
        if (ui.dialog || !ui.layout) return false;
        ui.hoveredSlot = ui.draggingDiceId ? this.dragTarget(x, y) : null;
        this._updateCursorStyle(x, y);

        if (this.gameState.phase === 'class_selection' && this.gameState.ui.isSliding) {
            return true;
        }

        if (!this.gameState.ui.draggingDiceId) return false;

        this.gameState.ui.dragX = x;
        this.gameState.ui.dragY = y;
        if (this.drag && Math.hypot(x - this.drag.startX, y - this.drag.startY) > 10) {
            this.drag.moved = true;
        }
        return true;
    }

    _updateCursorStyle(x, y) {
        if (this.isWeChatGame || !this.canvas || !this.canvas.style) return;

        if (this.gameState.ui.draggingDiceId) {
            this.canvas.style.cursor = 'grabbing';
            return;
        }

        const target = this.getTouchTarget(x, y);
        this.canvas.style.cursor = target ? 'pointer' : 'default';
    }

    onPointerCancel() {
        if (this.inputManager?.activeTouch) this.inputManager.clearContact();
        this.framePacer?.wake();
        const ui = this.gameState.ui;
        ui.isSliding = false;
        ui.strikeOnArrival = null;
        this.resetDrag();
    }

    resetDrag() {
        const ui = this.gameState.ui;
        ui.draggingDiceId = null;
        ui.hoveredSlot = null;
        ui.dragX = ui.dragY = ui.dragOffsetX = ui.dragOffsetY = 0;
        this.drag = { dieId: null, startX: 0, startY: 0, moved: false, fromAssignedSlot: null };
    }

    onPointerUp(x, y, isTap) {
        this.framePacer?.wake();
        const { phase, ui } = this.gameState;
        const album = ui.dialog?.kind === 'album';
        const readings = ui.dialog?.kind === 'readings';
        const pairs = ui.dialog?.kind === 'schoolBook';
        if (ui.isSliding && (album || readings || pairs || phase === 'archive')) {
            ui.isSliding = false;
            const dx = x - ui.slideStartX;
            const dy = y - ui.slideStartY;
            if (Math.abs(dx) >= 65 && Math.abs(dx) > Math.abs(dy)) {
                const step = dx > 0 ? -1 : 1;
                if (album) openAlbumPage(this, ui.dialog.page + step);
                else if (pairs) openSchoolBook(this, ui.dialog.page + step);
                else if (readings) openReading(this, step > 0 ? ui.dialog.entry.next : ui.dialog.entry.prev);
                else if (this.gameState.archive?.study) openStudy(this.journeys, { page: studyStep(this.gameState.archive.study, step) });
                else this.journeys.browse('district', step);
            } else if (isTap ?? Math.hypot(dx, dy) < 16) {
                if ((album || readings) && (ui.dialog.failed || isFailedAsset(ui.dialog.image))) {
                    if (readings) openReading(this, ui.dialog.page);
                    else openAlbumPage(this, ui.dialog.page);
                } else if (!ui.dialog && this.getTouchTarget(x, y) === 'slide:study') openStudy(this.journeys, { directory: true });
                else if (!ui.dialog && this.getTouchTarget(x, y) === 'slide:district') this.journeys.browse('overview');
            }
            return true;
        }
        if (this.gameState.phase === 'class_selection' && this.gameState.ui.isSliding) {
            this.gameState.ui.isSliding = false;
            const dx = x - this.gameState.ui.slideStartX;
            if (isTap && contains(this.gameState.ui.layout.classSelection.showcaseStage, x, y)) {
                this.triggerShowcasePreview();
            } else if (Math.abs(dx) > 50) {
                let idx = this.gameState.ui.classSelectionIndex || 0;
                if (dx > 0) {
                    idx = (idx - 1 + CLASS_ORDER.length) % CLASS_ORDER.length;
                } else {
                    idx = (idx + 1) % CLASS_ORDER.length;
                }
                this.gameState.ui.classSelectionIndex = idx;
                this.audioManager.play('click');
            }
            return true;
        }

        const dieId = this.gameState.ui.draggingDiceId;
        if (!dieId) return false;

        const layout = this.gameState.ui.layout;
        const wasMoved = isTap === undefined ? Boolean(this.drag?.moved) : !isTap;
        const fromSlot = this.drag?.fromAssignedSlot;
        const targetSlot = this.dragTarget(x, y);

        this.resetDrag();
        if (phase !== 'energy' || ui.dialog || ui.showHelpModal) return true;

        if (!wasMoved) {
            // 轻点而非拖拽
            if (fromSlot) {
                this.turnSystem.clearDieAssignment(dieId);
                this.gameState.ui.selectedDiceId = null;
            } else {
                this.gameState.ui.selectedDiceId = (this.gameState.ui.selectedDiceId === dieId) ? null : dieId;
                this.audioManager.play('click');
            }
            return true;
        }

        if (targetSlot && practiceAllows(this.gameState, 'slot:' + targetSlot)) {
            this.turnSystem.assignOrSwapDie(dieId, targetSlot);
        } else if (!targetSlot && fromSlot && (isTap === undefined || contains(layout.diceTray, x, y))) {
            this.turnSystem.clearDieAssignment(dieId);
        } else if (this.gameState.practice) {
            this.gameState.practice.nudgeUntil = Date.now() + 520;
        }

        this.gameState.ui.selectedDiceId = null;
        return true;
    }

    handleKeyDown(e) {
        this.framePacer?.wake();
        if (defeatPlaying(this.gameState) || this.hidden || !e || e.metaKey || e.ctrlKey || e.altKey || this.gameState.revisit?.wonAt != null) return;
        if (this.gameState.ui.dialog) {
            e.preventDefault();
            if (e.repeat) return;
            if (this.gameState.ui.dialog.pending) {
                // 返回键只能取消加载。已展示后须明确点选放弃，避免误丢观看结果。
                if (e.key === 'Escape') this.rewardedVideo?.cancelLoading?.();
                return;
            }
            if (this.gameState.ui.dialog.kind === 'schoolBook') {
                schoolKey(this, e.key.length === 1 ? e.key.toLowerCase() : e.key);
                return;
            }
            if (this.gameState.ui.dialog.kind === 'readings') {
                const target = readingKey(this.gameState.ui.dialog, e.key);
                if (target === 'cancel') this.closeDialog();
                else if (target) this.journeys.handle(...target.split(':'));
                return;
            }
            if (this.gameState.ui.dialog.kind === 'album') {
                const { page, total, failed, image } = this.gameState.ui.dialog;
                if (['Enter', 'Escape', 'j', 'J'].includes(e.key)) this.closeDialog();
                else if (e.key === 'ArrowRight') openAlbumPage(this, page + 1);
                else if (e.key === 'ArrowLeft') openAlbumPage(this, page - 1);
                else if (e.key === 'Home') openAlbumPage(this, 1);
                else if (e.key === 'End') openAlbumPage(this, total);
                else if (e.key.toLowerCase() === 'r' && (failed || isFailedAsset(image))) openAlbumPage(this, page);
                return;
            }
            if (this.gameState.ui.dialog.kind === 'talisman') {
                if (e.key === 'Escape') this.closeDialog();
                if (/^[123]$/.test(e.key)) this.chooseTalisman(Number(e.key) - 1);
                return;
            }
            if (this.gameState.ui.dialog.kind === 'riddleHint') {
                if (e.key === 'Enter' || e.key === 'Escape' || e.key.toLowerCase() === 'f') this.closeDialog();
                else if (!e.repeat && e.key.toLowerCase() === 'g') this.journeys.handle('hintGuide');
                else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') this.journeys.handle('hintPage', e.key === 'ArrowLeft' ? -1 : 1);
                else if (e.key === '1' || e.key === '2') this.journeys.handle('hintBranch', e.key === '1' ? 'keep' : 'slay');
                return;
            }
            if (e.key === 'Escape') this.closeDialog();
            else if (e.key === 'Enter') this.confirmDialog();
            return;
        }
        const key = e.key;
        const lower = key.toLowerCase();
        const phase = this.gameState.phase;
        const canRepeat = phase === 'adventurer' && !this.gameState.ui.showHelpModal
            && /^(arrow(up|down|left|right)|[wasd])$/.test(lower);
        if (e.repeat && !canRepeat) {
            e.preventDefault();
            return;
        }
        if (this.audioManager) {
            this.audioManager.unlock();
        }

        // 秘典弹窗快捷键
        if (this.gameState.ui.showHelpModal) {
            if (key === 'Escape' || lower === 'h') {
                e.preventDefault();
                this.setHelp(false);
            } else if (this.gameState.ui.helpTab === 'settings' && /^[1-5]$/.test(key)) {
                const row = this.gameState.ui.layout.helpModal.feedbackRows[Number(key) - 1];
                if (row) {
                    e.preventDefault();
                    toggleFeedback(this.gameState, this.audioManager, row.key);
                }
            } else if (key === 'Tab' || key === 'ArrowLeft' || key === 'ArrowRight') {
                e.preventDefault();
                const tabs = ['rules', 'bestiary', 'spirits', 'settings'];
                if (this.gameState.rewardReview) tabs.push('rewards');
                const direction = key === 'ArrowLeft' || e.shiftKey ? -1 : 1;
                const ui = this.gameState.ui;
                ui.helpTab = tabs[(tabs.indexOf(ui.helpTab) + direction + tabs.length) % tabs.length];
                if (ui.helpTab === 'spirits') this.journeys.images.open();
                this.audioManager.play('click');
            }
            return;
        }

        const school = this.gameState.school;
        if (school?.finishedAt != null) {
            e.preventDefault();
            if (Date.now() - school.finishedAt < GameConfig.UI.TRAINING_RESULT_MS) return;
            const role = otherSchool(this.gameState);
            if (key === 'Enter' && role) this.startSchool(role);
            else if (key === 'Escape' || key === 'Enter') this.exitSchool();
            if (lower === 't') this.startSchool();
            return;
        }
        if (school && (key === 'Escape' || lower === 'g' || lower === 't')) {
            e.preventDefault();
            if (key === 'Escape') this.exitSchool();
            else if (lower === 'g') this.toggleSchoolGuide();
            else if (['energy', 'adventurer'].includes(phase)) this.startSchool();
            return;
        }
        if (lower === 'j' && albumEntry(this.gameState)) {
            e.preventDefault();
            openAlbumPage(this);
            return;
        }
        if (lower === 'm') {
            e.preventDefault();
            this.toggleAudioMute();
            return;
        }

        if (lower === 'h' || key === '?') {
            e.preventDefault();
            this.setHelp(true);
            return;
        }

        if (this.gameState.travelling) {
            e.preventDefault();
            if (!this.gameState.enteringStairs && (key === 'Escape' || key === 'Enter' || key === ' ')) {
                this.gameState.travelling = false;
            }
            return;
        }
        if (this.gameState.canTravel && (key === 'Enter' || key === ' ')) {
            e.preventDefault();
            this.startTravel();
            return;
        }

        if (!this.gameState.archive && phase === 'victory' && lower === 'l') {
            e.preventDefault();
            this.journeys.open();
            return;
        }
        if (this.gameState.archive) {
            const target = this.journeys.keyTarget(key);
            if (target) {
                e.preventDefault();
                this.journeys.handle(...target.split(':'));
                return;
            }
            if (this.gameState.riddle && lower === 'f' && phase !== 'rolling' && phase !== 'monster_move' && !this.gameState.player.isMoving) {
                e.preventDefault();
                if (!e.repeat) this.journeys.handle(this.gameState.ui.riddleGuide && ['energy', 'adventurer'].includes(phase)
                    ? 'stopGuide' : 'hint');
                return;
            }
        }
        // 网页「一键配骰」和键盘左移都用 A，行动中不要让网页按钮变成一次移动。
        if (e.fromHotkey && lower === 'a' && phase !== 'energy') return;
        if (/^(arrow(up|down|left|right)|[1234qwerasdf]|enter| )$/.test(lower)) notePlay(this.gameState);

        const practice = this.gameState.practice;
        if (practice) {
            if (key === 'Escape') {
                e.preventDefault();
                this.exitPractice();
                return;
            }
            if (practice.finishedAt != null) {
                if ((key === 'Enter' || key === ' ') && Date.now() - practice.finishedAt >= GameConfig.UI.TRAINING_RESULT_MS) {
                    e.preventDefault();
                    this.exitPractice(practice.checkpoint ? 'title' : 'class_selection');
                }
                return;
            }
            // 蝎子隔两格，方向键够不到。仅练习要求出剑时，让确认键命中金框里的妖物。
            if (phase === 'adventurer' && (key === 'Enter' || (key === ' ' && !e.fromHotkey))) {
                const enemy = this.gameState.monsters.find(m => m.hp > 0 && practiceAllows(this.gameState, `tile:${m.x},${m.y}`));
                if (enemy) {
                    e.preventDefault();
                    this.handleTileClick(enemy.x, enemy.y);
                    return;
                }
            }
        }

        if (phase === 'title') {
            if (lower === 'p') {
                e.preventDefault();
                openSchoolBook(this);
            } else if (lower === 'r' && this.gameState.ui.layout.titleScreen.retry) {
                e.preventDefault();
                this.retryHome();
            } else if (lower === 'b') {
                e.preventDefault();
                this.journeys.open();
            } else if (lower === 't') {
                e.preventDefault();
                this.startPractice();
            } else if (lower === 'n') {
                e.preventDefault();
                this.openMenu();
            } else if (key === 'Enter' || key === ' ') {
                e.preventDefault();
                if (needsVictoryCheck(this.gameState)) this.retryHome();
                else if (this.gameState.checkpoint) this.enterFloor(this.gameState.checkpoint);
                else if (this.gameState.ui.layout.titleScreen.recommendPractice) this.startPractice();
                else this.openMenu();
            }
            return;
        }

        if (phase === 'class_selection') {
            if (lower === 't') {
                e.preventDefault();
                this.startSchool();
            } else if (key === 'ArrowLeft' || lower === 'a') {
                e.preventDefault();
                this.gameState.ui.classSelectionIndex = ((this.gameState.ui.classSelectionIndex || 0) - 1 + CLASS_ORDER.length) % CLASS_ORDER.length;
                this.audioManager.play('click');
            } else if (key === 'ArrowRight' || lower === 'd') {
                e.preventDefault();
                this.gameState.ui.classSelectionIndex = ((this.gameState.ui.classSelectionIndex || 0) + 1) % CLASS_ORDER.length;
                this.audioManager.play('click');
            } else if (['1', '2', '3', '4'].includes(key)) {
                e.preventDefault();
                this.gameState.ui.classSelectionIndex = Number(key) - 1;
                this.audioManager.play('click');
            } else if (key === 'Enter' || key === ' ') {
                e.preventDefault();
                this.selectClass();
            } else if (key === 'Escape') {
                e.preventDefault();
                this.gameState.phase = 'title';
                this.audioManager.play('click');
            }
            return;
        }

        if (key === 'Escape' && ['rolling', 'energy', 'adventurer', 'monster_move'].includes(phase)) {
            e.preventDefault();
            this.showDialog('leave');
            return;
        }

        if (phase === 'energy' || phase === 'adventurer') {
            if (lower === 'z') {
                e.preventDefault();
                this.returnToOrigin();
                return;
            }
            // 配骰时 A、W 仍是试配和降伏槽。方向键在两阶段都可走格或攻击相邻妖物。
            const directions = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
            const alias = phase === 'adventurer' && { w: 'ArrowUp', s: 'ArrowDown', a: 'ArrowLeft', d: 'ArrowRight' }[lower];
            const delta = directions[alias || key];
            if (delta) {
                e.preventDefault();
                const { player, ui } = this.gameState;
                if (!player.isMoving && !ui.draggingDiceId) this.handleTileClick(player.x + delta[0], player.y + delta[1]);
                return;
            }
            if (key === 'Enter' || key === ' ') {
                e.preventDefault();
                if (this.gameState.ui.draggingDiceId) this.inputManager?.cancelTouch();
                else this.endTurn();
                return;
            }
        }

        if (phase === 'energy') {
            this.gameState.ui.inspectionUntil = 0;
            if (lower === 't' && this.gameState.canRetryBarrier) {
                e.preventDefault();
                this.requestRestart();
                return;
            }
            if (this.gameState.ui.draggingDiceId && /^[123qweraf]$/.test(lower)) {
                this.inputManager.cancelTouch();
            }
            if (['1', '2', '3'].includes(key)) {
                e.preventDefault();
                const dieId = `d${key}`;
                if (!practiceAllows(this.gameState, 'drag:' + dieId)) return;
                const die = this.gameState.energyDice.find(d => d.id === dieId);
                if (die) {
                    if (die.assignedTo) {
                        this.turnSystem.clearDieAssignment(dieId);
                    } else {
                        this.gameState.ui.selectedDiceId = (this.gameState.ui.selectedDiceId === dieId) ? null : dieId;
                        this.audioManager.play('click');
                    }
                }
                return;
            }

            const slotMap = GameConfig.SLOT_KEYS;
            if (slotMap[lower]) {
                e.preventDefault();
                this.placeDie(slotMap[lower]);
                return;
            }

            if (lower === 'a') {
                e.preventDefault();
                if (this.gameState.riddle || !practiceAllows(this.gameState, 'auto')) return;
                this.turnSystem.autoAssignDice();
                this.gameState.ui.selectedDiceId = null;
                return;
            }

            if (lower === 'f') {
                e.preventDefault();
                this.useSkill();
                return;
            }

            return;
        }

        if (phase === 'adventurer' && lower === 'f') {
            e.preventDefault();
            this.useSkill();
            return;
        }

        if (phase === 'between_levels') {
            const choice = shrineKey(key);
            if (choice || key === 'Escape' || key === 'Enter' || key === ' ') e.preventDefault();
            if (choice) this.selectShrineOption(choice);
            else if (key === 'Escape' && this.gameState.ui.shrineChoice) this.selectShrineOption(null);
            else if (key === 'Escape') this.restAtShrine();
            else if (key === 'Enter' || key === ' ') this.applyBetweenLevelChoice(this.gameState.ui.shrineChoice);
            return;
        }

        if (['victory', 'game_over', 'riddle_win', 'riddle_lost'].includes(phase)) {
            if (!['Enter', ' ', 'Escape'].includes(key) && lower !== 'r') return;
            e.preventDefault();
            const alternate = lower === 'r' && phase === 'riddle_win'
                && riddleResultButtons(this.gameState, this.gameState.ui.layout.endGame).alternate;
            const target = alternate ? 'riddle:' + this.gameState.riddle.id : resultTarget(this.gameState, key !== 'Escape');
            if (target === 'retry') this.restartCurrentClass();
            else if (target === 'abandonRun') this.abandonRun();
            else if (target === 'choose') this.openMenu();
            else if (target === 'title') this.openMenu('title');
            else if (target === 'retryHome') this.retryHome();
            else this.journeys.handle(...target.split(':'));
        }
    }

    inspectAt(gx, gy) {
        const { ui, monsters, phase, player, practice } = this.gameState;
        if (this.hidden || ui.dialog || ui.showHelpModal || (player.isMoving && !arrivalTarget(this.gameState, gx, gy)) || practice?.finishedAt != null
            || this.gameState.revisit?.wonAt != null
            || !['energy', 'adventurer'].includes(phase)) return false;
        const enemy = monsters.find(m => m.hp > 0 && m.x === gx && m.y === gy);
        if (!enemy) return false;
        ui.chapterBannerUntil = 0;
        ui.inspectedMonsterId = enemy.id;
        ui.inspectionUntil = Date.now() + 2600;
        this.audioManager?.play('click');
        return true;
    }

    // 一次走位最多接一剑。落地后重新检查原妖物、视线和剩余降伏，禁止落空变走位。
    strikeOnArrival() {
        const state = this.gameState;
        const pending = state.ui.strikeOnArrival;
        if (!pending) return;
        state.ui.strikeOnArrival = null;
        const { monster, gx, gy } = pending;
        if (arrivalTarget(state, gx, gy) === monster) this.handleTileClick(gx, gy);
    }

    handleTileClick(gx, gy) {
        const state = this.gameState;
        if (this.hidden || state.revisit?.wonAt != null || state.ui.dialog || state.ui.showHelpModal
            || !practiceAllows(state, 'tile:' + gx + ',' + gy)) return;
        if (state.player.isMoving) {
            const monster = arrivalTarget(state, gx, gy);
            if (monster) state.ui.strikeOnArrival = { monster, gx, gy };
            return;
        }
        if (gx < 0 || gx >= this.gameState.grid.cols || gy < 0 || gy >= this.gameState.grid.rows) {
            return;
        }

        const monster = this.gameState.monsters.find(m => m.x === gx && m.y === gy && m.hp > 0);

        const rules = this.turnSystem;
        if (state.phase === 'rolling' || (state.phase === 'energy' && rules.allocationIssue)) {
            // 尚未配齐时只看落点或敌情，不扣点、不用技能。
            if (monster) {
                const ui = state.ui;
                ui.inspectedMonsterId = inspectionTarget(state) === monster.id ? null : monster.id;
                ui.inspectionUntil = ui.inspectedMonsterId ? Date.now() + 2600 : 0;
                this.audioManager?.play('click');
            } else if (state.phase === 'energy') {
                rules.clearInspection();
                const tile = rules.plannedLanding;
                rules.setLandingPreview(tile?.x === gx && tile.y === gy ? null : { x: gx, y: gy });
            }
            return;
        }

        if (monster && isGuide(state.riddle, monster)) {
            this.inspectAt(gx, gy);
            this.eventBus?.emit('TOAST_SHOW', { message: '白标是引路人，须留他掌灯', type: 'info' });
            return;
        }
        if (state.phase === 'energy') {
            if (state.ui.draggingDiceId || isFadingAt(state, gx, gy)) return;
            if (monster) {
                if (!rules.canAttack(monster)) {
                    this.inspectAt(gx, gy);
                    return;
                }
            } else if (!rules.allocationMoves.some(t => t.x === gx && t.y === gy)) {
                // 清场后仍可点击远处的阶梯，沿最短路线走完本轮的轻功。
                if (!state.canTravel || gx !== state.exit.x || gy !== state.exit.y) return;
                if (state.onStairs) return this._checkExitTileArrival();
                if (!rules.allocationMoves.length) return;
            }
            if (!this.beginAction()) return;
        }

        if (this.gameState.phase !== 'adventurer') return;

        if (monster) {
            this.gameState.ui.inspectedMonsterId = monster.id;
            this.gameState.ui.inspectionUntil = Date.now() + 2600;
            if (this.turnSystem.attackMonster(monster.id)) {
                this.gameState.ui.inspectedMonsterId = null;
                this.saveBattleProgress();
                if (this.gameState.practice && monster.hp <= 0) this.completePractice();
                if (this.gameState.revisit && monster.hp <= 0) this.journeys.collectEvidence();
            }
            return;
        }

        if (!isFadingAt(this.gameState, gx, gy)) this.tryMoveTo(gx, gy);
    }

    startTravel() {
        const { gameState: state } = this;
        if (this.hidden || !state.canTravel || state.travelling || state.player.isMoving
            || state.ui.dialog || state.ui.showHelpModal || state.ui.draggingDiceId) return false;
        state.ui.selectedDiceId = null;
        state.selectedTile = null;
        state.lastDecisionAt = null;
        state.travelling = true;
        return true;
    }

    // 每帧至多启动一段合法移动。只省掉清场后的重复点按，仍结算骰面、地印和回合。
    advanceTravel() {
        const state = this.gameState;
        if (!state.travelling || this.hidden || state.ui.dialog || state.ui.showHelpModal
            || state.player.isMoving || state.phase === 'rolling') return;
        if (!state.canTravel) {
            state.travelling = false;
            return;
        }
        if (state.animationManager?.animations.some(a => a.fadingTarget)) return;
        if (state.onStairs) return this._checkExitTileArrival();
        const rules = this.turnSystem;
        if (state.phase === 'energy') {
            const range = state.energyDice.find(d => d.assignedTo === 'range');
            if (range) rules.clearDieAssignment(range.id);
            rules.autoAssignDice();
            if (!rules.beginAdventurerPhase()) {
                state.travelling = false;
                return;
            }
        }
        if (this.tryMoveTo(state.exit.x, state.exit.y)) return;
        if (state.turn.footworkRemaining >= 3 || !rules.executeEndTurn()) state.travelling = false;
    }

    tryMoveTo(targetX, targetY) {
        const p = this.gameState.player;
        if (p.isMoving || this.gameState.phase !== 'adventurer') return false;
        if (targetX === p.x && targetY === p.y) {
            const onExit = targetX === this.gameState.exit.x && targetY === this.gameState.exit.y;
            return onExit && this._checkExitTileArrival({ showLockedHint: false });
        }

        const targetNode = this.turnSystem.findPathTo(targetX, targetY, { approachOpenExit: true });
        if (!targetNode) {
            if (this.eventBus && !this.gameState.travelling) {
                this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                const blocked = this.turnSystem.isBlocked(targetX, targetY);
                this.eventBus.emit('TOAST_SHOW', {
                    message: blocked ? '石壁或妖邪阻路，无法通行！' : '轻功不足（直行耗2 · 斜行耗3）！',
                    type: blocked ? 'error' : 'warning'
                });
            }
            return false;
        }

        const ok = this.turnSystem.spendFootwork(targetNode.cost);
        if (!ok) return false;
        this.gameState.selectedTile = null;
        this.gameState.ui.inspectedMonsterId = null;

        const { x: gx, y: gy } = targetNode;
        const cue = this.turnSystem.strikeCue;
        if (cue && (cue.beforeMove || gx !== cue.tile.x || gy !== cue.tile.y || targetNode.cost !== cue.tile.cost)) {
            this.turnSystem.strikeCue = null;
        }
        const startX = p.x;
        const startY = p.y;
        const path = Array.isArray(targetNode.path) && targetNode.path.length > 0
            ? targetNode.path
            : [{ x: gx, y: gy }];

        p.x = gx;
        p.y = gy;
        const evidence = this.gameState.evidence;
        if (evidence && !evidence.taken && this.gameState.monsters.some(m => m.hp > 0)
            && path.some(step => step.x === evidence.x && step.y === evidence.y)) {
            evidence.taken = true;
            this.audioManager?.play('scroll_open');
            const message = this.gameState.revisit ? '已取证，清场即可入册' : '取得旁证，离开本层后入册';
            this.eventBus?.emit('TOAST_SHOW', { message, type: 'success' });
        }

        if (this.turnSystem) {
            this.turnSystem.updateMonsterIntents();
        }

        const waypoints = [{ x: startX, y: startY }, ...path];
        // 逻辑坐标先落地，存档记终点朝向。动画逐段转身，纯竖行沿用上一步朝向。
        let facingLeft = p.facingLeft;
        const facings = path.map(({ x }, i) => {
            if (x !== waypoints[i].x) facingLeft = x < waypoints[i].x;
            return facingLeft;
        });
        const stepCount = path.length;
        const totalDuration = stepCount * PLAYER_STEP_DURATION;

        if (this.eventBus) {
            p.isMoving = true;
            p.facingLeft = facings[0];
            p.arrivalFacingLeft = facingLeft;
            p.visualX = startX;
            p.visualY = startY;
            let lastEmittedStep = -1;
            this.saveBattleProgress();

            if (this.spriteAnimationManager && p.spriteId) {
                this.spriteAnimationManager.playAnimation('player', p.spriteId, 'move', { duration: 75, loop: true });
            }

            this.eventBus.emit('FX_ADD', {
                type: 'player_move_step',
                x: 0,
                y: 0,
                duration: totalDuration,
                updateCallback: (progress) => {
                    const scaled = Math.min(stepCount - 0.0001, progress * stepCount);
                    const segIdx = Math.max(0, Math.floor(scaled));
                    const localT = scaled - segIdx;
                    const fromPt = waypoints[segIdx];
                    const toPt = waypoints[segIdx + 1] || waypoints[waypoints.length - 1];

                    p.visualX = fromPt.x + (toPt.x - fromPt.x) * localT;
                    p.visualY = fromPt.y + (toPt.y - fromPt.y) * localT;

                    if (segIdx > lastEmittedStep) {
                        p.facingLeft = facings[segIdx];
                        lastEmittedStep = segIdx;
                        this.eventBus.emit('AUDIO_SFX', { name: 'step' });
                        const ts = GameConfig.TILE_SIZE;
                        this.eventBus.emit('FX_ADD', {
                            type: 'dust',
                            x: GameConfig.GRID_OFFSET_X + fromPt.x * ts + ts / 2,
                            y: GameConfig.GRID_OFFSET_Y + fromPt.y * ts + ts - 18,
                            duration: 280
                        });
                    }
                },
                onComplete: () => {
                    if (!p.isMoving || this.gameState.phase !== 'adventurer') return;
                    p.facingLeft = facingLeft;
                    delete p.arrivalFacingLeft;
                    p.visualX = gx;
                    p.visualY = gy;
                    p.isMoving = false;
                    if (this.spriteAnimationManager && p.spriteId) {
                        this.spriteAnimationManager.playAnimation('player', p.spriteId, 'idle', { loop: true });
                    }
                    if (p.x === this.gameState.exit.x && p.y === this.gameState.exit.y) {
                        this._checkExitTileArrival();
                    }
                    this.strikeOnArrival();
                }
            });
        } else {
            p.facingLeft = facingLeft;
            p.visualX = gx;
            p.visualY = gy;
            this.saveBattleProgress();
            if (p.x === this.gameState.exit.x && p.y === this.gameState.exit.y) {
                this._checkExitTileArrival();
            }
        }

        return true;
    }

    _checkExitTileArrival({ showLockedHint = true } = {}) {
        if (this.gameState.monsters.some(m => m.hp > 0)) {
            if (showLockedHint && this.eventBus) {
                this.eventBus.emit('AUDIO_SFX', { name: 'error' });
                this.eventBus.emit('TOAST_SHOW', { message: '尚有妖邪盘踞，须尽数诛灭方可破卷！', type: 'warning' });
            }
            return false;
        }
        this._handleLevelExitReached();
        return true;
    }

    _handleLevelExitReached() {
        if (this.gameState.player.isMoving || !['adventurer', 'energy'].includes(this.gameState.phase)) return;
        if (this.gameState.toastManager && typeof this.gameState.toastManager.clear === 'function') {
            this.gameState.toastManager.clear();
        }

        const state = this.gameState;
        if (state.fixedBattle) return;
        if (state.travelling) state.lastDecisionAt = Date.now();
        state.travelling = false;
        const final = state.levelIndex >= LevelData.length;
        state.nextLevel = final ? null : levelAt(state, state.levelIndex + 1);
        if (state.evidence?.taken && this.journeys.collectEvidence()) return;
        if (state.caseId && state.isBoss) {
            this.journeys.finishStage(final);
            return;
        }
        if (final) {
            this.recordRunEnd(true);
            // 已通关的局在本页不再可玩，失败重试依赖战绩中的旧档原文。
            state.checkpoint = null;
            reconcileVictory(state);
            this.gameState.phase = 'victory';
            if (this.audioManager) {
                this.audioManager.setTheme('victory', this.gameState.levelIndex);
                this.audioManager.play('victory');
            }
        } else {
            this.saveShrine();
            this.gameState.phase = 'between_levels';
            this.gameState.ui.shrineChoice = null;
            if (this.audioManager) {
                this.audioManager.play('level_clear');
            }
        }
    }

    endTurn(confirmed = false) {
        if (this.gameState.revisit?.wonAt != null) return;
        const { phase } = this.gameState;
        if (!['energy', 'adventurer'].includes(phase) || this.gameState.player.isMoving || this.gameState.ui.draggingDiceId) return;
        if (phase === 'energy' && this.turnSystem.allocationIssue) return;
        if (!practiceAllows(this.gameState, 'end')) return;
        const { ui, player, threatPreview } = this.gameState;
        if (ui.dialog || ui.showHelpModal) return;
        // 金框仍是计划，收剑只按脚下这一格结算。
        if (!confirmed && threatPreview.predictedDamage >= player.hp) {
            this.showDialog('lethal');
            return;
        }
        if (!confirmed && this.gameState.riddle?.lamp) {
            const { cleared, last, onLamp } = riddleGoal(this.gameState);
            if (cleared && last && !onLamp && lampStep(this.gameState)) {
                this.showDialog('missLamp');
                return;
            }
        }
        // 取消确认后仍可改骰。只有确认结束时才固定尚未行动的配法，绝不代走金框。
        if (phase === 'energy' && !this.beginAction()) return;
        this.gameState.selectedTile = null;
        this.turnSystem.executeEndTurn();
    }
}
