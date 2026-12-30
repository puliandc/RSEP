import { canStrikeInRange, inspectionTarget, visibleLanding } from '../Interaction.js';
import { practiceAllows, practiceHint } from '../Practice.js';
import { schoolHint } from './SchoolGuide.js';
import { riddleCue } from './RiddleCue.js';
import { drawGuideFocus, drawPracticeEnd, drawPracticeFocus, drawSchoolFocus } from './PracticeOverlay.js';
import { isWeChatGame } from '../Platform.js';
import { actForLevel, GameConfig } from '../GameConfig.js';
import { drawSchoolBook } from './SchoolBook.js';
import { drawInspection, drawThreatLines } from './ThreatLines.js';
import { drawSkyFrame } from './SkyFrame.js';
import { drawArchive, drawRevisitSeal } from './Archive.js';
import { drawSigils, evidenceTip } from './CaseSigils.js';
import { isGuide, spareOnRoute } from '../RiddleGoal.js';
import { drawRiddleHint, drawRiddleMarks, drawRiddleResult, drawRiddleStrip, riddleActionText } from './RiddleUI.js';
import { drawCourtLights, drawMoonCourt, drawStoneWard, drawSpirit } from './MoonCourt.js';
import { drawAsset, drawSprite } from './drawAsset.js';
import { ClassData } from '../ClassSystem.js';
import { keepWitness } from '../Revisit.js';
import { availableHits } from '../StrikePreview.js';
import { drawActionStrip, drawThreatBar, drawTurnSummary, drawSigilTip } from './Tactics.js';
import { drawLanternPages } from './LanternPages.js';
import { drawChapterAlbum } from './ChapterAlbum.js';
import { drawTalisman } from './Talisman.js';
import { drawClassSelectionScreen } from './ClassSelection.js';
import HeaderPanel from './ui/HeaderPanel.js';
import SlotComponent from './ui/SlotComponent.js';
import DieComponent from './ui/DieComponent.js';
import { drawAction } from './ui/ButtonComponent.js';
import { drawPixelPlaque, drawCinnabarSeal } from './utils.js';
import {
    drawTitleScreen,
    drawBetweenLevelsModal,
    drawEndGameModal,
    drawHelpModal,
    drawDialog,
    drawChapterUnfurlBanner
} from './ScreenOverlays.js';

import { CLASS_SPRITE_MAP, MONSTER_SPRITE_MAP } from '../AssetManifests.js';

export class Renderer {
    constructor(canvas, gameState, dpr, logicalWidth, logicalHeight) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.state = gameState;

        this.dpr = dpr || 1;
        this.logicalWidth = logicalWidth || canvas.width;
        this.logicalHeight = logicalHeight || canvas.height;

        this.imageLoader = gameState.imageLoader || null;

        const isWeChat = isWeChatGame();
        this.webShortcuts = !isWeChat;
        this.showShortcuts = this.webShortcuts && this.logicalWidth >= 460;
        // 初次进入棋盘时才按画框尺寸分配缓存。
        this.staticCanvas = null;
        this.canCache = !isWeChat || typeof wx.createOffscreenCanvas === 'function';
        this.gridDirty = true;

        this.fadeAlpha = 0;
        this.fadeState = 'none';
        this.uiComponents = {};
    }

    resize(logicalWidth, logicalHeight, dpr) {
        this.logicalWidth = logicalWidth;
        this.logicalHeight = logicalHeight;
        this.dpr = dpr || 1;
        this.showShortcuts = this.webShortcuts && logicalWidth >= 460;
        this.gridDirty = true;
    }

    _configureCrispContext(ctx) {
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
    }

    render() {
        const width = this.logicalWidth;
        const height = this.logicalHeight;
        const physW = Math.max(1, Math.floor(width * this.dpr));
        const physH = Math.max(1, Math.floor(height * this.dpr));

        const phase = this.state.phase;
        const dialog = this.state.ui?.dialog;
        const reading = dialog?.kind === 'album' || dialog?.kind === 'readings' || dialog?.kind === 'schoolBook';
        const isFullScreenOverlay = reading || ['title', 'class_selection', 'archive', 'story'].includes(phase);
        const riddleEnd = phase === 'riddle_win' || phase === 'riddle_lost';

        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this._configureCrispContext(this.ctx);
        this.ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
        this.ctx.fillRect(0, 0, physW, physH);
        // 震动只作用在棋盘和棋子。触摸区、预伤文字、按钮保持静止。
        const remaining = (this.state.ui?.screenShakeUntil || 0) - Date.now();
        const amplitude = remaining > 0 && this.state.feedback?.shake !== false ? Math.min(6, this.state.ui.screenShakeMag) * Math.min(1, remaining / 130) : 0;
        const shakeX = Math.round(amplitude * Math.sin(remaining * 0.12));
        const shakeY = Math.round(amplitude * 0.68 * Math.sin(remaining * 0.16));
        const ratio = (this.viewport?.scale || 1) * this.dpr;
        if (!isFullScreenOverlay) this.drawBoard(Math.round(shakeX * ratio), Math.round(shakeY * ratio));

        // Apply DPR + Viewport Transform in Logical Space
        this.ctx.save();
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this._configureCrispContext(this.ctx);

        if (this.viewport) {
            drawSkyFrame(this.ctx, this.viewport, this.state, Date.now());
            this.ctx.translate(this.viewport.offsetX, this.viewport.offsetY);
            this.ctx.scale(this.viewport.scale, this.viewport.scale);
        }

        if (reading) {
            if (dialog.kind === 'schoolBook') drawSchoolBook(this);
            else if (dialog.kind === 'readings') drawLanternPages(this);
            else drawChapterAlbum(this);
            this.ctx.restore();
            return;
        }
        let clue = null;
        if (!isFullScreenOverlay) {
            this.ctx.save();
            this.ctx.translate(shakeX, shakeY);
            this.drawDynamicExitGlow();
            const reachable = this.drawReachableTiles();
            drawInspection(this, reachable);
            if (this.state.sigils) {
                clue = evidenceTip(this.state, reachable);
                drawSigils(this, clue);
            }
            if (reachable) this.drawMoveCosts(reachable);
            if (this.state.riddle) drawRiddleMarks(this);
            this.drawPlayer();
            this.drawMonsters();
            drawThreatLines(this, reachable);
            drawCourtLights(this.ctx, actForLevel(this.state.levelIndex), this.state.grid);
            this.ctx.restore();
        }

        this.drawUI(clue);

        if (!isFullScreenOverlay && this.state.animationManager) {
            this.state.animationManager.render(this.ctx);
        }

        const finishTime = this.state.practice?.finishedAt ?? this.state.school?.finishedAt;
        const isEndOrBetweenModal = finishTime != null || riddleEnd || (
            this.state.phase === 'between_levels' ||
            this.state.phase === 'victory' ||
            this.state.phase === 'game_over'
        );

        if (!isFullScreenOverlay && !isEndOrBetweenModal) {
            drawChapterUnfurlBanner(this);
        }

        if (this.state.toastManager && this.state.school?.finishedAt == null && !riddleEnd && this.state.phase !== 'victory' && this.state.phase !== 'game_over') {
            this.state.toastManager.render(this.ctx);
        }

        const layout = this.state.ui && this.state.ui.layout ? this.state.ui.layout : null;
        if (layout) {
            if (riddleEnd) {
                drawRiddleResult(this, layout.endGame);
            } else if (this.state.phase === 'between_levels' && layout.betweenLevels) {
                drawBetweenLevelsModal(this, layout.betweenLevels);
            } else if (this.state.phase === 'victory' && layout.endGame) {
                drawEndGameModal(this, layout.endGame, true);
            } else if (this.state.phase === 'game_over' && layout.endGame) {
                drawEndGameModal(this, layout.endGame, false);
            }
            if (finishTime != null && Date.now() - finishTime >= GameConfig.UI.TRAINING_RESULT_MS) {
                drawPracticeEnd(this);
            }
            if (this.state.ui && this.state.ui.showHelpModal && layout.helpModal) {
                drawHelpModal(this, layout.helpModal);
            }
            if (this.state.ui.dialog?.kind === 'riddleHint') drawRiddleHint(this);
            else if (this.state.ui.dialog?.kind === 'talisman') drawTalisman(this.ctx, this.state, layout.dialog.talisman);
            else if (this.state.ui.dialog) drawDialog(this, layout.dialog);
        }

        this.ctx.restore();

        this.ctx.save();
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.drawTransition(width, height);
        this.ctx.restore();
    }

    drawTransition(width, height) {
        const now = Date.now();
        const step = Math.max(0, Math.min(80, now - (this.lastFadeFrame ?? now))) / 278;
        this.lastFadeFrame = now;
        if (this.fadeState === 'in') {
            this.fadeAlpha -= step;
            if (this.fadeAlpha <= 0) {
                this.fadeAlpha = 0;
                this.fadeState = 'none';
            }
        } else if (this.fadeState === 'out') {
            this.fadeAlpha += step;
            if (this.fadeAlpha >= 1.0) {
                this.fadeAlpha = 1.0;
            }
        }

        if (this.fadeAlpha > 0) {
            this.ctx.save();
            this.ctx.globalAlpha = this.fadeAlpha;
            this.ctx.fillStyle = '#0c0912';
            this.ctx.fillRect(0, 0, width, height);
            this.ctx.restore();
        }
    }

    boardRect() {
        const { GRID_OFFSET_X: ox, GRID_OFFSET_Y: oy, TILE_SIZE: ts } = GameConfig;
        const { offsetX = 0, offsetY = 0, scale = 1 } = this.viewport || {};
        // 轴头左右各占 34，阴影向下多 6。取外包矩形，避免裁掉边框。
        const x = Math.floor((offsetX + (ox - 40) * scale) * this.dpr);
        const y = Math.floor((offsetY + (oy - 20) * scale) * this.dpr);
        const right = Math.ceil((offsetX + (ox + this.state.grid.cols * ts + 40) * scale) * this.dpr);
        const bottom = Math.ceil((offsetY + (oy + this.state.grid.rows * ts + 20) * scale) * this.dpr);
        return { x, y, width: right - x, height: bottom - y };
    }

    drawBoard(dx = 0, dy = 0) {
        if (this.canCache) {
            const main = this.ctx;
            try {
                if (this.gridDirty || !this.staticCanvas) {
                    this.cacheRect = this.boardRect();
                    this.buildBoardCache(this.cacheRect);
                    this.gridDirty = false;
                }
                main.drawImage(this.staticCanvas, this.cacheRect.x + dx, this.cacheRect.y + dy);
                return;
            } catch {
                this.canCache = false;
                this.staticCanvas = null;
                console.warn('[RSEP] 离屏绘制不可用，直接绘制棋盘');
            } finally {
                this.ctx = main;
            }
        }
        this.drawStaticLayer(-dx, -dy);
    }

    buildBoardCache({ x, y, width, height }) {
        if (!this.staticCanvas) {
            this.staticCanvas = isWeChatGame() ? wx.createOffscreenCanvas({ type: '2d', width, height })
                : document.createElement('canvas');
        }
        const canvas = this.staticCanvas;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        this.ctx = canvas.getContext('2d');
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
        this.ctx.fillRect(0, 0, width, height);
        this.drawStaticLayer(x, y);
    }

    drawStaticLayer(left, top) {
        this.ctx.save();
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, -left, -top);
        this._configureCrispContext(this.ctx);
        if (this.viewport) {
            this.ctx.translate(this.viewport.offsetX, this.viewport.offsetY);
            this.ctx.scale(this.viewport.scale, this.viewport.scale);
        }

        this.drawScrollMountingFrame();
        this.drawGrid();
        this.drawWalls();
        this.drawExit();

        this.ctx.restore();
    }

    drawScrollMountingFrame() {
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;
        const boardW = this.state.grid.cols * GameConfig.TILE_SIZE;
        const boardH = this.state.grid.rows * GameConfig.TILE_SIZE;
        const act = actForLevel(this.state.levelIndex);

        // 装裱锦绫外衬
        drawPixelPlaque(this.ctx, ox - 14, oy - 10, boardW + 28, boardH + 20, {
            bg: '#2b211a',
            border: act.borderAccent,
            innerBorder: '#6e5835',
            cut: 6,
            borderWidth: 3,
            shadowOffset: 6,
            cornerStuds: false
        });

        // 上下画轴乌木横杆（天杆与地杆）
        this.ctx.fillStyle = '#3d2616';
        this.ctx.fillRect(ox - 28, oy - 14, boardW + 56, 8);
        this.ctx.fillRect(ox - 28, oy + boardH + 6, boardW + 56, 8);

        // 铜制轴头
        this.ctx.fillStyle = GameConfig.COLORS.PRIMARY;
        this.ctx.fillRect(ox - 34, oy - 16, 8, 12);
        this.ctx.fillRect(ox + boardW + 26, oy - 16, 8, 12);
        this.ctx.fillRect(ox - 34, oy + boardH + 4, 8, 12);
        this.ctx.fillRect(ox + boardW + 26, oy + boardH + 4, 8, 12);
    }

    drawPlayer() {
        const p = this.state.player;
        if (p.hp <= 0) return;

        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        const posX = (p.visualX !== undefined) ? p.visualX : p.x;
        const posY = (p.visualY !== undefined) ? p.visualY : p.y;
        const cx = Math.round(ox + posX * ts + ts / 2);
        const cy = Math.round(oy + posY * ts + ts / 2);

        // 脚下阵法光环（高辨识度区分敌我）
        this.ctx.save();
        this.ctx.strokeStyle = this.state.swordMasterArmed ? '#45f3ff' : GameConfig.COLORS.PRIMARY;
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(cx - 38, cy - 38, 76, 76);
        if (this.state.swordMasterArmed) {
            this.ctx.fillStyle = 'rgba(69, 243, 255, 0.14)';
            this.ctx.fillRect(cx - 38, cy - 38, 76, 76);
        }
        this.ctx.restore();

        let spriteDrawn = false;
        if (this.state.spriteAnimationManager) {
            const spriteId = CLASS_SPRITE_MAP[p.class];
            if (spriteId) {
                const spriteSize = ts - 4;
                const sx = Math.round(cx - spriteSize / 2);
                const sy = Math.round(cy - spriteSize / 2 - 2);
                spriteDrawn = drawSprite(this.ctx, this.state.spriteAnimationManager, 'player', sx, sy, spriteSize);
            }
        }

        if (!spriteDrawn) {
            this.ctx.fillStyle = GameConfig.COLORS.PLAYER_TOKEN_BG;
            this.ctx.fillRect(cx - 34, cy - 34, 68, 68);
            this.ctx.strokeStyle = GameConfig.COLORS.PRIMARY;
            this.ctx.lineWidth = 3;
            this.ctx.strokeRect(cx - 34, cy - 34, 68, 68);

            let playerText = '侠';
            if (p.class && ClassData[p.class]) {
                playerText = ClassData[p.class].name[0];
            }
            this.ctx.fillStyle = GameConfig.COLORS.PRIMARY;
            this.ctx.font = `bold 32px ${GameConfig.FONTS.TITLE}`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(playerText, cx, cy);
        }

    }

    drawMonsters() {
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.state.monsters.forEach(m => {
            const pending = m.hp <= 0 && this.state.animationManager?.animations.some(a => a.fadingTarget === m);
            if (m.hp <= 0 && !pending) return;

            const posX = (m.visualX !== undefined) ? m.visualX : m.x;
            const posY = (m.visualY !== undefined) ? m.visualY : m.y;

            const tileX = Math.round(ox + posX * ts);
            const tileY = Math.round(oy + posY * ts);
            const cx = Math.round(tileX + ts / 2);
            const cy = Math.round(tileY + ts / 2);

            const isInspected = inspectionTarget(this.state) === m.id;
            let inRangeAndLos = false;
            let losBlocked = false;
            let actualDmg = 0;
            let isKill = false;
            let isBlocked = false;

            if (!pending && !isGuide(this.state.riddle, m) && !spareOnRoute(this.state, m)
                && (this.state.phase === 'energy' || this.state.phase === 'adventurer') && this.state.turnSystem) {
                const { plannedLanding, shownStrike } = this.state.turnSystem;
                const p = shownStrike?.beforeMove ? this.state.player : plannedLanding || this.state.player;
                const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
                if (dist <= this.state.turn.range) {
                    if (this.state.turnSystem.hasLineOfSight(p.x, p.y, m.x, m.y)) {
                        inRangeAndLos = true;
                        actualDmg = availableHits(this.state, m, p);
                        isBlocked = !actualDmg;
                        isKill = actualDmg >= m.hp;
                    } else {
                        losBlocked = true;
                    }
                }
            }

            // 可攻击锁定准星或选中边框
            if (inRangeAndLos && !isBlocked) {
                const pulse = 0.55 + 0.35 * Math.sin(Date.now() / 160);
                this.ctx.fillStyle = isKill
                    ? `rgba(229, 83, 68, ${pulse * 0.32})`
                    : `rgba(247, 202, 89, ${pulse * 0.24})`;
                this.ctx.fillRect(tileX + 4, tileY + 4, ts - 8, ts - 8);

                const locked = this.state.ui?.strikeOnArrival?.monster === m;
                this.ctx.strokeStyle = locked ? '#fff1be' : isKill ? '#ff5242' : GameConfig.COLORS.ACTIVE;
                this.ctx.lineWidth = locked ? 6 : 3;
                const b = locked ? 29 : 16;
                this.ctx.beginPath();
                this.ctx.moveTo(tileX + 4, tileY + 4 + b); this.ctx.lineTo(tileX + 4, tileY + 4); this.ctx.lineTo(tileX + 4 + b, tileY + 4);
                this.ctx.moveTo(tileX + ts - 4 - b, tileY + 4); this.ctx.lineTo(tileX + ts - 4, tileY + 4); this.ctx.lineTo(tileX + ts - 4, tileY + 4 + b);
                this.ctx.moveTo(tileX + 4, tileY + ts - 4 - b); this.ctx.lineTo(tileX + 4, tileY + ts - 4); this.ctx.lineTo(tileX + 4 + b, tileY + ts - 4);
                this.ctx.moveTo(tileX + ts - 4 - b, tileY + ts - 4); this.ctx.lineTo(tileX + ts - 4, tileY + ts - 4); this.ctx.lineTo(tileX + ts - 4, tileY + ts - 4 - b);
                this.ctx.stroke();
            } else if (isInspected) {
                this.ctx.strokeStyle = GameConfig.COLORS.INFO;
                this.ctx.lineWidth = 2;
                this.ctx.strokeRect(tileX + 4, tileY + 4, ts - 8, ts - 8);
            }

            // 绘制妖物精灵
            let spriteDrawn = false;
            if (this.state.spriteAnimationManager) {
                const spriteId = MONSTER_SPRITE_MAP[m.type];
                if (spriteId) {
                    const spriteSize = ts - 6;
                    const sx = Math.round(cx - spriteSize / 2);
                    const sy = Math.round(cy - spriteSize / 2 - 2);
                    spriteDrawn = drawSprite(this.ctx, this.state.spriteAnimationManager, m.id, sx, sy, spriteSize);
                }
            }

            if (!spriteDrawn && !drawSpirit(this, m.type, cx, cy + 2)) {
                this.ctx.fillStyle = '#2d1c2e';
                this.ctx.fillRect(cx - 34, cy - 34, 68, 68);
                this.ctx.strokeStyle = GameConfig.COLORS.ATTACK;
                this.ctx.lineWidth = 2;
                this.ctx.strokeRect(cx - 34, cy - 34, 68, 68);
                this.ctx.fillStyle = '#fff';
                this.ctx.font = `bold 28px ${GameConfig.FONTS.TITLE}`;
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';
                this.ctx.fillText(m.name ? m.name[0] : '妖', cx, cy);
            }

            if (!pending) this.drawMonsterStatus(m, tileX, tileY, actualDmg, isKill, isBlocked, losBlocked);
        });
    }

    drawMonsterStatus(monster, x, y, damage, kill, blocked, occluded) {
        const ctx = this.ctx;
        const max = monster.maxHp || monster.hp;
        const hp = monster.hp;
        ctx.save();
        // 血条一段就是一剑。数字和防御值分开摆放，避免盖住怪物的脸和手势目标。
        ctx.fillStyle = '#100e19';
        ctx.fillRect(x + 5, y + 81, 90, 15);
        const unit = 86 / max;
        for (let i = 0; i < max; i++) {
            ctx.fillStyle = i < hp ? (hp === 1 ? '#ff8064' : '#74eeb3') : '#514453';
            ctx.fillRect(x + 8 + Math.round(i * unit), y + 84, Math.round(unit) - 2, 9);
        }
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#171220';
        ctx.fillRect(x + 5, y + 5, 28, 28);
        ctx.fillStyle = hp === 1 ? '#ff9279' : '#fff5d6';
        ctx.font = `bold 25px ${GameConfig.FONTS.NUM}`;
        ctx.fillText(String(hp), x + 19, y + 20);
        const cue = this.state.turnSystem?.shownStrike;
        const marked = cue?.monster.id === monster.id;
        const approach = marked && this.state.phase === 'adventurer' && this.state.selectedTile;
        const landing = approach || this.state.turnSystem?.plannedLanding;
        const spare = spareOnRoute(this.state, monster);
        if (spare || isGuide(this.state.riddle, monster) || (hp === 1 && keepWitness(this.state, monster, landing))) {
            ctx.fillStyle = spare ? '#89efdb' : '#faf6ed';
            ctx.fillRect(x + 50, y + 5, 45, 30);
            ctx.fillStyle = '#1b2639';
            ctx.font = `bold 25px ${GameConfig.FONTS.UI}`;
            ctx.fillText(spare ? '可留' : '留', x + 72, y + 20, 42);
            ctx.restore();
            return;
        }
        if (marked && cue.stop && damage > cue.hits) {
            damage = cue.hits;
            kill = false;
        }
        const ready = damage > 0;
        const badge = marked && cue.beforeMove ? '先攻'
            : approach ? (cue.tier === 2 ? '走斩' : '走攻')
            : ready ? (kill && hp === 1 ? '斩' : `×${damage}`) : occluded ? '挡' : `防${monster.defense}`;
        if (marked) {
            ctx.strokeStyle = '#291513';
            ctx.lineWidth = 9;
            ctx.strokeRect(x + 4, y + 4, 92, 92);
            ctx.strokeStyle = '#ffe589';
            ctx.lineWidth = 5;
            ctx.strokeRect(x + 4, y + 4, 92, 92);
        }
        ctx.fillStyle = marked ? '#ffe589' : ready ? '#a82316' : '#15253a';
        ctx.fillRect(x + 50, y + 5, 45, 29);
        ctx.fillStyle = marked ? '#491b17' : ready ? '#fff3bd' : blocked ? '#ffbf8a' : '#bce0ff';
        ctx.font = `bold 22px ${GameConfig.FONTS.UI}`;
        ctx.fillText(badge, x + 72, y + 20, 41);
        ctx.restore();
    }

    drawFloorTiles() {
        const { rows, cols } = this.state.grid;
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        for (let x = 0; x < cols; x++) {
            for (let y = 0; y < rows; y++) {
                const drawX = Math.round(ox + x * ts);
                const drawY = Math.round(oy + y * ts);
                const tileIndex = this.state.getTileImage(x, y);
                let drawn = false;

                if (tileIndex !== undefined && this.imageLoader) {
                    const image = this.imageLoader.getImage(tileIndex, 'floor');
                    drawn = drawAsset(this.ctx, image, drawX, drawY, ts, ts);
                }

                if (!drawn) {
                    this.ctx.fillStyle = (x + y) % 2 === 0 ? '#a8844c' : '#9c7842';
                    this.ctx.fillRect(drawX, drawY, ts, ts);
                }
            }
        }

    }

    drawGrid() {
        const { rows, cols } = this.state.grid;
        const { TILE_SIZE: ts, GRID_OFFSET_X: ox, GRID_OFFSET_Y: oy } = GameConfig;
        const local = this.state.archive && this.imageLoader?.getSingleImage('ground');
        const ground = (local && local.region === this.state.archive.region && drawMoonCourt(this.ctx, local.image, this.state.grid))
            || drawMoonCourt(this.ctx, this.imageLoader?.getSingleImage('moonCourt'), this.state.grid);
        if (!ground) this.drawFloorTiles();

        // 章节环境墨韵滤镜 (Act I-IV 色调气氛)
        const act = actForLevel(this.state.levelIndex);
        if (act && act.tint) {
            this.ctx.fillStyle = act.tint;
            this.ctx.fillRect(ox, oy, cols * ts, rows * ts);
        }

        // 棋盘格经纬线
        this.ctx.strokeStyle = ground ? 'rgba(223, 205, 161, 0.54)' : GameConfig.COLORS.GRID_LINE;
        this.ctx.lineWidth = ground ? 2 : 1;
        this.ctx.beginPath();
        for (let c = 0; c <= cols; c++) {
            const x = ox + c * ts;
            this.ctx.moveTo(x, oy);
            this.ctx.lineTo(x, oy + rows * ts);
        }
        for (let r = 0; r <= rows; r++) {
            const y = oy + r * ts;
            this.ctx.moveTo(ox, y);
            this.ctx.lineTo(ox + cols * ts, y);
        }
        this.ctx.stroke();

        // 围棋星位阵眼点
        this.ctx.fillStyle = ground ? '#d8bb80' : 'rgba(58, 38, 18, 0.55)';
        const starPoints = [[1, 1], [5, 1], [3, 3], [1, 5], [5, 5]];
        for (const [sc, sr] of starPoints) {
            if (sc <= cols && sr <= rows) {
                this.ctx.fillRect(ox + sc * ts - 3, oy + sr * ts - 3, 6, 6);
            }
        }
    }

    drawExit() {
        const { x, y } = this.state.exit;
        if (x < 0) return;

        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;
        const drawX = Math.round(ox + x * ts);
        const drawY = Math.round(oy + y * ts);

        const wards = this.imageLoader?.getSingleImage('stoneWards');
        if (wards && drawStoneWard(this.ctx, wards, 3, drawX, drawY)) return;
        const exitImage = this.imageLoader?.getSingleImage('exit');
        if (drawAsset(this.ctx, exitImage, drawX, drawY, ts, ts)) return;

        this.ctx.fillStyle = '#2d2214';
        this.ctx.fillRect(drawX, drawY, ts, ts);
        this.ctx.strokeStyle = GameConfig.COLORS.EXIT;
        this.ctx.lineWidth = 3;
        this.ctx.strokeRect(drawX + 4, drawY + 4, ts - 8, ts - 8);
        this.ctx.fillStyle = GameConfig.COLORS.EXIT;
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.font = `bold 28px ${GameConfig.FONTS.TITLE}`;
        this.ctx.fillText('破卷阶', drawX + ts / 2, drawY + ts / 2);
    }

    drawDynamicExitGlow() {
        const { x, y } = this.state.exit;
        if (x < 0) return;
        const ts = GameConfig.TILE_SIZE;
        const rx = Math.round(GameConfig.GRID_OFFSET_X + x * ts);
        const ry = Math.round(GameConfig.GRID_OFFSET_Y + y * ts);
        const monstersAlive = this.state.monsters.some(m => m.hp > 0);

        if (monstersAlive) {
            // 尚有妖邪存活时：显示轻微封印符印
            this.ctx.save();
            this.ctx.fillStyle = 'rgba(18, 12, 20, 0.36)';
            this.ctx.fillRect(rx + 4, ry + 4, ts - 8, ts - 8);
            drawCinnabarSeal(this.ctx, rx + ts - 40, ry + 5, 35, '封', '#a12c25');
            this.ctx.restore();
        } else {
            // 群妖尽灭：金光引路！
            const pulse = 0.4 + 0.35 * Math.sin(Date.now() / 180);
            this.ctx.save();
            this.ctx.strokeStyle = `rgba(255, 224, 102, ${0.55 + pulse * 0.4})`;
            this.ctx.lineWidth = 4;
            this.ctx.strokeRect(rx + 3, ry + 3, ts - 6, ts - 6);
            this.ctx.fillStyle = `rgba(255, 215, 64, ${pulse * 0.25})`;
            this.ctx.fillRect(rx + 4, ry + 4, ts - 8, ts - 8);

            this.ctx.fillStyle = '#18120a';
            this.ctx.fillRect(rx + 8, ry + 6, ts - 16, 32);
            this.ctx.strokeStyle = GameConfig.COLORS.ACTIVE;
            this.ctx.lineWidth = 1;
            this.ctx.strokeRect(rx + 8, ry + 6, ts - 16, 32);
            this.ctx.fillStyle = GameConfig.COLORS.ACTIVE;
            this.ctx.font = `bold 23px ${GameConfig.FONTS.UI}`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText('阶梯', rx + ts / 2, ry + 22);
            this.ctx.restore();
        }
    }

    drawWalls() {
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        const wards = this.imageLoader?.getSingleImage('stoneWards');
        this.state.walls.forEach((w, i) => {
            const drawX = Math.round(ox + w.x * ts);
            const drawY = Math.round(oy + w.y * ts);
            if (wards) {
                const quadrant = (i + Math.max(0, this.state.levelIndex - 1)) % 3;
                if (drawStoneWard(this.ctx, wards, quadrant, drawX, drawY)) return;
            }
            let drawn = false;

            if (this.imageLoader) {
                const tileIndex = this.state.getWallImage(w.x, w.y);
                if (tileIndex !== undefined) {
                    const image = this.imageLoader.getImage(tileIndex, 'obstacle');
                    if (image) {
                        const iw = image.width || ts;
                        const ih = image.height || ts;
                        const crop = (iw >= 32 && ih >= 32) ? 4 : 0;
                        drawn = drawAsset(this.ctx, image, crop, crop, iw - crop * 2, ih - crop * 2,
                            drawX + 2, drawY + 2, ts - 4, ts - 4);
                        if (drawn) {
                            this.ctx.strokeStyle = 'rgba(28, 20, 14, 0.72)';
                            this.ctx.lineWidth = 2;
                            this.ctx.strokeRect(drawX + 2, drawY + 2, ts - 4, ts - 4);
                        }
                    }
                }
            }

            if (!drawn) {
                this.ctx.fillStyle = '#5c5346';
                this.ctx.fillRect(drawX + 6, drawY + 6, ts - 12, ts - 16);
                this.ctx.fillStyle = '#3a332a';
                this.ctx.fillRect(drawX + 6, drawY + ts - 14, ts - 12, 8);
                this.ctx.strokeStyle = '#241e18';
                this.ctx.lineWidth = 3;
                this.ctx.strokeRect(drawX + 6, drawY + 6, ts - 12, ts - 12);
            }
        });
    }

    drawUI(clue) {
        const layout = this.state.ui && this.state.ui.layout ? this.state.ui.layout : null;
        if (!layout) return;

        if (this.state.phase === 'archive' || this.state.phase === 'story') {
            drawArchive(this, layout.archive);
            return;
        }
        if (this.state.phase === 'title' && layout.titleScreen) {
            drawTitleScreen(this, layout.titleScreen);
            return;
        }

        if (this.state.phase === 'class_selection' && layout.classSelection) {
            drawClassSelectionScreen(this, layout.classSelection);
            return;
        }

        // 1. Header Panel
        const isBoss = this.state.isBoss ?? (this.state.levelIndex % 4 === 0);
        if (!this.uiComponents.headerPanel) {
            this.uiComponents.headerPanel = new HeaderPanel(
                {
                    x: layout.header.x,
                    y: layout.header.y,
                    width: layout.header.w,
                    height: layout.header.h
                },
                {
                    levelIndex: this.state.levelIndex,
                    levelName: this.state.levelName,
                    playerHp: this.state.player.hp,
                    maxHp: this.state.player.maxHp,
                    phase: this.state.phase,
                    isBoss
                }
            );
        } else {
            this.uiComponents.headerPanel.x = layout.header.x;
            this.uiComponents.headerPanel.y = layout.header.y;
            this.uiComponents.headerPanel.width = layout.header.w;
            this.uiComponents.headerPanel.height = layout.header.h;
            this.uiComponents.headerPanel.levelIndex = this.state.levelIndex;
            this.uiComponents.headerPanel.levelName = this.state.levelName;
            this.uiComponents.headerPanel.playerHp = this.state.player.hp;
            this.uiComponents.headerPanel.maxHp = this.state.player.maxHp;
            this.uiComponents.headerPanel.phase = this.state.phase;
            this.uiComponents.headerPanel.isBoss = isBoss;
        }
        this.uiComponents.headerPanel.practiceRound = this.state.practice ? this.state.stats.turnsTaken : 0;
        this.uiComponents.headerPanel.school = this.state.school;
        this.uiComponents.headerPanel.riddle = this.state.riddle;
        this.uiComponents.headerPanel.caseId = this.state.caseId;
        this.uiComponents.headerPanel.draw(this.ctx);

        // Top-right quick utility buttons ([音][典][归])
        if (layout.topButtons) {
            this.drawTopUtilityButtons(layout.topButtons);
        }

        if (this.state.revisit?.wonAt != null) {
            drawRevisitSeal(this);
            return;
        }

        // 2. Tactical Threat & Phase Hint Bar
        if (layout.threatBar) {
            drawThreatBar(this, layout.threatBar);
        }

        const next = this.state.school ? schoolHint(this.state) : practiceHint(this.state, this.showShortcuts);
        const cue = this.state.ui.riddleGuide && riddleCue(this.state);

        // 3. Skill Seal Button + Tactical Inspector / Auto-Assign Strip
        if (layout.skillButton) {
            if (this.state.riddle) drawRiddleStrip(this, layout, cue);
            else drawActionStrip(this, layout, next || clue);
        }

        // 4. Dice Tray Backdrop & Unassigned / Ghost Recall Dice
        if (layout.diceArea) {
            this.drawDiceTray(layout, this.state.school ? next : cue);
        }

        // 5. Four Attribute Slots (轻功 · 降伏 · 护体 · 射程)
        const slotTypes = ['footwork', 'subjugation', 'goldenBell', 'range'];
        const held = this.state.turnSystem?.diePreview;
        const target = this.state.ui.hoveredSlot;
        const guided = (this.state.practice && this.state.stats.turnsTaken === 1)
            || (this.state.school?.guide && next?.target?.startsWith('slot:'));

        slotTypes.forEach(key => {
            const rect = layout.slots[key];
            if (!rect) return;

            let current = 0;
            let max = 0;
            let baseVal = 1;

            if (key === 'footwork') {
                baseVal = this.state.player.baseSpeed;
                max = this.state.turn.footworkTotal;
                current = this.state.phase === 'adventurer' ? this.state.turn.footworkRemaining : max;
            } else if (key === 'subjugation') {
                baseVal = this.state.player.baseAttack;
                max = this.state.turn.subjugationTotal;
                current = this.state.phase === 'adventurer' ? this.state.turn.subjugationRemaining : max;
            } else if (key === 'goldenBell') {
                baseVal = this.state.player.baseDefense;
                max = this.state.turn.goldenBellTotal;
                current = max;
            } else if (key === 'range') {
                baseVal = this.state.player.baseRange;
                max = this.state.turn.range;
                current = max;
            }

            let assignedCount = 0;
            this.state.energyDice.forEach(die => {
                if (die.assignedTo === key) assignedCount++;
            });

            const canAccept = this.state.turnSystem
                ? this.state.turnSystem.canAssignTo(key)
                : (key !== 'range');

            const hint = guided ? next?.target === 'slot:' + key : !target || target === key;
            const preview = hint ? held?.slots[key] : null;
            const isHighlighted = Boolean(preview && (target || !assignedCount || guided));

            if (!this.uiComponents[key]) {
                this.uiComponents[key] = new SlotComponent({
                    x: rect.x,
                    y: rect.y,
                    width: rect.w,
                    height: rect.h,
                    type: key,
                    current,
                    max,
                    baseValue: baseVal,
                    turnBonus: this.state.turnBonus,
                    assignedCount,
                    phase: this.state.phase,
                    showShortcuts: this.showShortcuts,
                    canAcceptDie: canAccept,
                    isHighlighted
                });
            } else {
                this.uiComponents[key].x = rect.x;
                this.uiComponents[key].y = rect.y;
                this.uiComponents[key].width = rect.w;
                this.uiComponents[key].height = rect.h;
                this.uiComponents[key].showShortcuts = this.showShortcuts;
                this.uiComponents[key].updateValues(current, max, assignedCount, this.state.phase, current, {
                    baseValue: baseVal,
                    turnBonus: this.state.turnBonus,
                    canAcceptDie: canAccept,
                    isHighlighted
                });
            }
            this.uiComponents[key].draw(this.ctx, preview, this.state.player.hp, next?.practiceSlot);
            if (preview) return;

            // Draw mini assigned die inside bottom-left of slot
            this.state.energyDice.forEach(die => {
                if (this.state.phase !== 'adventurer' && die.assignedTo === key && this.state.ui.draggingDiceId !== die.id) {
                    const dSize = 52;
                    const dx = rect.x + 10;
                    const dy = rect.y + rect.h - dSize - 16;
                    const dieComp = new DieComponent(
                        { x: dx, y: dy, width: dSize, height: dSize },
                        die.value,
                        false,
                        die.isSaved,
                        { isSelected: this.state.ui.selectedDiceId === die.id }
                    );
                    dieComp.draw(this.ctx);
                }
            });
        });

        // 6. Primary Action Button
        const button = layout.primaryButton;
        const unassignedCount = this.state.energyDice.filter(d => !d.assignedTo).length;
        const canBegin = this.state.phase === 'energy' && this.state.energyDice.length > 0 && unassignedCount === 0;
        const canEnd = this.state.phase === 'adventurer' && !this.state.player.isMoving;
        const buttonEnabled = (canBegin && practiceAllows(this.state, 'begin')) ||
            (canEnd && practiceAllows(this.state, 'end'));

        let buttonText = GameConfig.TEXT.BEGIN;
        let subText = '';
        if (this.state.phase === 'rolling') {
            buttonText = '气运流转中…';
        } else if (this.state.phase === 'energy') {
            buttonText = GameConfig.TEXT.BEGIN;
            if (!canBegin) subText = `还有 ${unassignedCount} 颗骰子待分配`;
            else if (this.state.turnSystem?.shownStrike?.retreat) {
                const cue = this.state.turnSystem.shownStrike;
                subText = cue.retreat.halfRetreat ? `进攻后退一步 · 仍损${cue.afterLoss}`
                    : cue.tile.cost ? '走金框，出剑，再撤步' : '先斩妖，再点金框撤步';
            } else if (this.state.turnSystem?.shownStrike?.beforeMove) subText = '拔剑后先攻，再撤步';
            else subText = this.state.turnSystem?.plannedLanding ? '先锁定，再点格移动' : '锁定配骰，开始行动';
        } else if (this.state.phase === 'adventurer' && this.state.player.isMoving) {
            buttonText = this.state.ui.strikeOnArrival ? '落地出剑' : '行进中…';
        } else if (this.state.phase === 'adventurer') {
            buttonText = GameConfig.TEXT.END_TURN;
            const attacksPossible = this.state.turnSystem
                ? this.state.turnSystem.getMonstersInRange().some(m => canStrikeInRange(this.state, m))
                : false;
            const loss = this.state.threatPreview.predictedDamage;
            if (this.state.lastSchoolTurn) subText = '末轮 · 收剑即败';
            else if (this.state.riddle) subText = riddleActionText(this.state);
            else if (loss >= this.state.player.hp) subText = '原地收剑会倒下';
            else if (this.state.selectedTile?.halfRetreat) subText = `原地损${loss} · 撤步留退路`;
            else if (this.state.selectedTile?.withdraw && loss) subText = `原地损${loss} · 可先撤步`;
            else if (this.state.turnSystem?.holdStrike) subText = '保留降伏，触发地印';
            else if (attacksPossible) subText = '仍有目标可以出招';
            else subText = loss ? `原地将损 ${loss} 点道行` : '原地收剑免伤';
        } else if (this.state.phase === 'monster_move') {
            buttonText = '群妖行动中…';
        }

        if (this.state.school?.finishedAt != null || this.state.practice?.finishedAt != null) {
            buttonText = this.state.phase === 'school_lost' ? '再试一回' : '斩妖成功';
            subText = '';
        } else if (next?.target === 'preview') {
            subText = this.state.turnSystem.plannedLanding ? '再点同格可取消' : '先选一个免伤格';
        } else if (this.state.practice && !buttonEnabled && next?.target) {
            subText = next.target.startsWith('tile:') ? '先点金框格' : '跟随金框练习';
        }
        const { travelling, canTravel, onStairs, enteringStairs, player } = this.state;
        if (enteringStairs) {
            buttonText = '正踏入阶梯';
            subText = '抵达后自动过层';
        } else if (travelling) {
            buttonText = '停下';
            subText = player.isMoving ? '走完这段路就停' : '自动赶路中';
        } else if (canTravel && !player.isMoving) {
            drawAction(this.ctx, layout.rerollBtn, this.state.phase === 'energy' ? '手动拔剑' : '手动收剑', {
                primary: false, enabled: buttonEnabled, fontSize: 26
            });
            buttonText = onStairs ? '踏入阶梯' : '前往阶梯';
            subText = onStairs ? '无需额外轻功' : '自动配骰 · 计入回合';
        }
        drawAction(this.ctx, button, buttonText, {
            subLabel: subText, enabled: !enteringStairs && (travelling || (canTravel && !player.isMoving) || buttonEnabled), fontSize: 36, subFontSize: 28,
            variant: this.state.phase === 'adventurer' ? 'cinnabar' : null
        });
        if (this.state.canRetryBarrier) {
            drawAction(this.ctx, layout.rerollBtn, '重试本层', {
                subLabel: '免费', primary: false, fontSize: 30, subFontSize: 27
            });
        } else if (this.state.canReroll) {
            drawAction(this.ctx, layout.rerollBtn, this.state.debug ? '模拟重投' : '广告重投', {
                subLabel: '先看条件', primary: false, fontSize: 30, subFontSize: 27
            });
        }

        // 7. 12-Chapter Scroll Progress Beads
        if (this.state.school) drawSchoolFocus(this, next);
        else if (this.state.practice) drawPracticeFocus(this, next);
        else if (cue) drawGuideFocus(this, cue);
        else if (this.state.caseId) drawSigilTip(this, layout);
        else if (!this.state.riddle) this.drawFloorProgressBeads();

        // 8. Dragging Die (Topmost Interactive Element)
        if (this.state.ui.draggingDiceId) {
            const die = this.state.energyDice.find(d => d.id === this.state.ui.draggingDiceId);
            if (die) {
                const x = this.state.ui.dragX - this.state.ui.dragOffsetX;
                const y = this.state.ui.dragY - this.state.ui.dragOffsetY;
                const dieComp = new DieComponent(
                    {
                        x,
                        y,
                        width: GameConfig.UI.DICE_SIZE,
                        height: GameConfig.UI.DICE_SIZE
                    },
                    die.value,
                    true,
                    die.isSaved
                );
                dieComp.draw(this.ctx);
            }
        }
    }

    drawTopUtilityButtons(topBtns) {
        const items = [
            { rect: topBtns.mute, label: this.state.audioMuted ? '静音' : '有声', active: !this.state.audioMuted },
            { rect: topBtns.help, label: '秘典', active: false },
            { rect: topBtns.menu, label: this.state.practice || this.state.school ? '退出' : '暂离', active: false }
        ];

        items.forEach(item => {
            if (!item.rect) return;
            drawPixelPlaque(this.ctx, item.rect.x, item.rect.y, item.rect.w, item.rect.h, {
                bg: item.active ? '#2b233c' : '#1d1828',
                border: item.active ? GameConfig.COLORS.PRIMARY : GameConfig.COLORS.UI_BORDER_SUB,
                innerBorder: null,
                cut: 4,
                borderWidth: 2,
                shadowOffset: 2,
                cornerStuds: false
            });
            this.ctx.fillStyle = item.active ? GameConfig.COLORS.PRIMARY : GameConfig.COLORS.TEXT;
            this.ctx.font = `bold 29px ${GameConfig.FONTS.UI}`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(item.label, Math.round(item.rect.x + item.rect.w / 2), Math.round(item.rect.y + item.rect.h / 2 + 1));
        });
    }

    drawDiceTray(layout, cue) {
        const { x: trayX, y: trayY, w: trayW, h: trayH } = layout.diceTray;

        const summary = this.state.phase === 'adventurer' || this.state.phase === 'monster_move'
            || this.state.school?.finishedAt != null;
        const tray = this.imageLoader?.getSingleImage('diceTray');
        this.ctx.save();
        this.ctx.imageSmoothingEnabled = true;
        const decorated = !summary && tray?.classId && tray.classId === this.state.player.class
            && drawAsset(this.ctx, tray.image, trayX, trayY, trayW, trayH);
        this.ctx.restore();
        if (!decorated) {
            drawPixelPlaque(this.ctx, trayX, trayY, trayW, trayH, {
                bg: '#171320', border: GameConfig.COLORS.UI_BORDER_SUB, innerBorder: null,
                cut: 6, borderWidth: 2, shadowOffset: 3, cornerStuds: false
            });
        }

        if (summary) {
            drawTurnSummary(this, layout.diceTray, cue);
            return;
        }

        const rolling = this.state.phase === 'rolling';
        const remaining = rolling ? this.state.rollEndTime - Date.now() : 0;
        const slotNames = {
            footwork: '轻功',
            subjugation: '降伏',
            goldenBell: '护体',
            range: '射程'
        };

        this.state.energyDice.forEach((die, idx) => {
            const rect = layout.dice[die.id];
            if (!rect) return;

            if (die.assignedTo) {
                // 已置入槽位：绘制虚影凹槽，点击可一键撤回
                this.ctx.strokeStyle = 'rgba(223, 177, 91, 0.28)';
                this.ctx.lineWidth = 2;
                if (typeof this.ctx.setLineDash === 'function') this.ctx.setLineDash([5, 4]);
                this.ctx.strokeRect(rect.x + 6, rect.y + 6, rect.w - 12, rect.h - 12);
                if (typeof this.ctx.setLineDash === 'function') this.ctx.setLineDash([]);

                this.ctx.font = `bold 28px ${GameConfig.FONTS.UI}`;
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';
                this.ctx.fillStyle = GameConfig.COLORS.PARCHMENT;
                this.ctx.fillText(slotNames[die.assignedTo], rect.x + 48, rect.y + 32);
                this.ctx.font = `bold 26px ${GameConfig.FONTS.UI}`;
                this.ctx.fillStyle = '#e0d3df';
                const locked = this.state.practice && this.state.stats.turnsTaken === 1;
                this.ctx.fillText(locked ? '已配' : '撤回', rect.x + 48, rect.y + 65);
                return;
            }

            if (this.state.ui.draggingDiceId === die.id) return;

            const dieComp = new DieComponent(
                { x: rect.x, y: rect.y, width: rect.w, height: rect.h },
                die.value,
                false,
                die.isSaved,
                {
                    isSelected: this.state.ui.selectedDiceId === die.id,
                    isRolling: rolling, rollRemaining: remaining, seedOffset: idx + 1
                }
            );
            dieComp.draw(this.ctx);

            // 键盘数字角标 [1][2][3]
            if (this.showShortcuts && this.state.phase === 'energy' && practiceAllows(this.state, 'drag:' + die.id)) {
                this.ctx.fillStyle = 'rgba(20, 16, 28, 0.75)';
                this.ctx.fillRect(rect.x + 4, rect.y + 4, 18, 18);
                this.ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
                this.ctx.font = `bold 11px ${GameConfig.FONTS.NUM}`;
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';
                this.ctx.fillText(`${idx + 1}`, rect.x + 13, rect.y + 13);
            }
        });
    }

    drawFloorProgressBeads() {
        const y = GameConfig.UI.FLOOR_BAR_Y + 18;
        const total = 12;
        const gap = 42;
        const startX = Math.round((GameConfig.DESIGN_WIDTH - (total - 1) * gap) / 2);

        this.ctx.save();
        this.ctx.strokeStyle = '#3a3248';
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.moveTo(startX, y);
        this.ctx.lineTo(startX + (total - 1) * gap, y);
        this.ctx.stroke();

        for (let i = 1; i <= total; i++) {
            const x = startX + (i - 1) * gap;
            const isBoss = (i % 4 === 0);
            const isPast = i < this.state.levelIndex;
            const isCurrent = i === this.state.levelIndex;

            const s = isCurrent ? 16 : (isBoss ? 13 : 9);
            const half = Math.floor(s / 2);

            if (isCurrent) {
                this.ctx.fillStyle = 'rgba(247, 202, 89, 0.25)';
                this.ctx.fillRect(x - half - 4, y - half - 4, s + 8, s + 8);
            }

            this.ctx.fillStyle = isCurrent
                ? GameConfig.COLORS.ACTIVE
                : (isPast ? GameConfig.COLORS.SUCCESS : (isBoss ? '#7a2b26' : '#2c2538'));
            this.ctx.fillRect(x - half, y - half, s, s);

            this.ctx.strokeStyle = isCurrent ? '#ffffff' : (isBoss ? GameConfig.COLORS.CINNABAR_LIGHT : '#564c66');
            this.ctx.lineWidth = 1.5;
            this.ctx.strokeRect(x - half, y - half, s, s);

            if (isBoss || isCurrent) {
                this.ctx.fillStyle = isCurrent ? GameConfig.COLORS.ACTIVE : GameConfig.COLORS.TEXT_DIM;
                this.ctx.font = `bold 20px ${GameConfig.FONTS.NUM}`;
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'top';
                this.ctx.fillText(`${i}`, x, y + 12);
            }
        }
        this.ctx.restore();
    }

    drawShowcaseAnimation(showRect, classId, customSize = 220) {
        const spriteId = CLASS_SPRITE_MAP[classId];
        if (!spriteId || !this.state.spriteAnimationManager) return;

        if (this.lastShowcaseClass !== classId || !this.state.spriteAnimationManager.animations.has('showcase')) {
            this.lastShowcaseClass = classId;
            this.state.spriteAnimationManager.playAnimation('showcase', spriteId, 'idle', { loop: true });
        }

        const animState = this.state.spriteAnimationManager.animations.get('showcase');
        if (animState && animState.animationName === 'idle' && Math.random() < 0.006) {
            const action = Math.random() < 0.5 ? 'move' : 'attack';
            this.state.spriteAnimationManager.playAnimation('showcase', spriteId, action);
        }

        const cx = Math.round(showRect.x + showRect.w / 2);
        const cy = Math.round(showRect.y + showRect.h / 2);
        const spriteSize = customSize;

        const drawX = Math.round(cx - spriteSize / 2);
        const drawY = Math.round(cy - spriteSize / 2);

        return drawSprite(this.ctx, this.state.spriteAnimationManager, 'showcase', drawX, drawY, spriteSize);
    }

    drawReachableTiles() {
        const planning = this.state.phase === 'energy';
        if (this.state.revisit?.wonAt != null) return;
        if ((!planning && this.state.phase !== 'adventurer') || !this.state.turnSystem || this.state.player.isMoving) return;

        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        let reachable = planning ? this.state.turnSystem.allocationMoves : this.state.turnSystem.getReachableTiles();
        if (this.state.practice) {
            reachable = reachable.filter(t => practiceAllows(this.state, `tile:${t.x},${t.y}`));
        }
        if (reachable.length === 0) return;

        const landing = visibleLanding(this.state);
        let selectedNode = null;

        for (const t of reachable) {
            if (t.x === this.state.player.x && t.y === this.state.player.y) continue;
            const selected = landing && landing.x === t.x && landing.y === t.y;
            if (selected) selectedNode = t;

            const rx = Math.round(ox + t.x * ts);
            const ry = Math.round(oy + t.y * ts);

            this.ctx.fillStyle = selected ? 'rgba(30, 210, 190, 0.50)' : 'rgba(12, 182, 167, 0.28)';
            this.ctx.fillRect(rx + 3, ry + 3, ts - 6, ts - 6);

            this.ctx.strokeStyle = selected ? '#80ffea' : 'rgba(68, 233, 214, 0.83)';
            this.ctx.lineWidth = selected ? 4 : 2;
            this.ctx.strokeRect(rx + 4, ry + 4, ts - 8, ts - 8);
        }

        if (landing) {
            const rx = Math.round(ox + landing.x * ts);
            const ry = Math.round(oy + landing.y * ts);
            this.ctx.strokeStyle = GameConfig.COLORS.ACTIVE;
            this.ctx.lineWidth = 3;
            this.ctx.strokeRect(rx + 5, ry + 5, ts - 10, ts - 10);
        }

        // 预演后保留整条路线，手指离开仍可对照。
        if (selectedNode && Array.isArray(selectedNode.path) && selectedNode.path.length > 0) {
            this.ctx.save();
            this.ctx.strokeStyle = '#80ffea';
            this.ctx.lineWidth = 4;
            this.ctx.beginPath();
            let px = Math.round(ox + this.state.player.x * ts + ts / 2);
            let py = Math.round(oy + this.state.player.y * ts + ts / 2);
            this.ctx.moveTo(px, py);
            for (const step of selectedNode.path) {
                const sx = Math.round(ox + step.x * ts + ts / 2);
                const sy = Math.round(oy + step.y * ts + ts / 2);
                this.ctx.lineTo(sx, sy);
            }
            this.ctx.stroke();
            this.ctx.restore();
        }
        if (landing) {
            const x = Math.round(ox + landing.x * ts);
            const y = Math.round(oy + landing.y * ts);
            const move = landing.withdraw ? '退' : this.state.turnSystem.shownStrike?.retreat ? '进' : planning ? '拟' : '走';
            drawCinnabarSeal(this.ctx, x + 7, y + 8, 42, move, GameConfig.COLORS.CINNABAR);
        }
        return reachable;
    }

    drawMoveCosts(tiles) {
        const { TILE_SIZE: ts, GRID_OFFSET_X: ox, GRID_OFFSET_Y: oy } = GameConfig;
        const ctx = this.ctx;
        ctx.font = `bold 23px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const tile of tiles) {
            if (tile.x === this.state.player.x && tile.y === this.state.player.y) continue;
            const x = ox + (tile.x + 1) * ts;
            const y = oy + (tile.y + 1) * ts;
            ctx.fillStyle = '#092c32';
            ctx.fillRect(x - 57, y - 36, 50, 29);
            ctx.fillStyle = '#b9fff3';
            ctx.fillText(`轻${tile.cost}`, x - 32, y - 20, 47);
        }
    }
}
