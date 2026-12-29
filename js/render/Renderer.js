import { isWeChatGame } from '../Platform.js';
import { GameConfig } from '../GameConfig.js';
import { ClassData, getSwordReserveValue } from '../ClassSystem.js';
import HeaderPanel from './ui/HeaderPanel.js';
import SlotComponent from './ui/SlotComponent.js';
import DieComponent from './ui/DieComponent.js';
import ButtonComponent from './ui/ButtonComponent.js';
import { drawPixelPlaque, drawCinnabarSeal } from './utils.js';
import {
    drawTitleScreen,
    drawClassSelectionScreen,
    drawBetweenLevelsModal,
    drawEndGameModal,
    drawHelpModal,
    drawChapterUnfurlBanner,
    drawWrappedText
} from './ScreenOverlays.js';

const CLASS_SPRITE_MAP = {
    swordMaster: 'sword-master',
    xingtianWarrior: 'xingtian-warrior',
    maoshanDaoist: 'maoshan-daoist',
    geomancer: 'geomancer'
};

const MONSTER_SPRITE_MAP = {
    giantScorpion: 'giant-scorpion',
    flyingHead: 'flying-head',
    mandrill: 'mandrill',
    dragon: 'dragon'
};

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
        // 只有 Main 创建主画布。没有可用 2D 离屏画布时直接画在主画布上。
        this.staticCanvas = null;
        this.staticCtx = null;
        try {
            if (!isWeChat) {
                this.staticCanvas = document.createElement('canvas');
            } else if (typeof wx.createOffscreenCanvas === 'function') {
                this.staticCanvas = wx.createOffscreenCanvas({
                    type: '2d', width: canvas.width, height: canvas.height
                });
            }
            if (this.staticCanvas) this.staticCtx = this.staticCanvas.getContext('2d');
        } catch (error) {
            console.warn('[Renderer] 设备未启用离屏画布，使用主画布绘制');
        }
        this.gridDirty = true;

        this.fadeAlpha = 1.0;
        this.fadeState = 'in';
        this.uiComponents = {};
    }

    resize(logicalWidth, logicalHeight, dpr) {
        this.logicalWidth = logicalWidth;
        this.logicalHeight = logicalHeight;
        this.dpr = dpr || 1;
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

        const isFullScreenOverlay = (
            this.state.phase === 'title' ||
            this.state.phase === 'class_selection'
        );

        if (!isFullScreenOverlay && this.staticCtx) {
            if (this.staticCanvas.width !== physW || this.staticCanvas.height !== physH) {
                this.staticCanvas.width = physW;
                this.staticCanvas.height = physH;
                this.gridDirty = true;
            }

            if (this.gridDirty) {
                this.drawStaticLayer(width, height);
                this.gridDirty = false;
            }

            this.ctx.setTransform(1, 0, 0, 1, 0, 0);
            this._configureCrispContext(this.ctx);
            this.ctx.clearRect(0, 0, physW, physH);
            this.ctx.drawImage(this.staticCanvas, 0, 0, physW, physH, 0, 0, physW, physH);
        } else if (!isFullScreenOverlay) {
            this.drawStaticLayer(width, height);
        } else {
            this.ctx.setTransform(1, 0, 0, 1, 0, 0);
            this.ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
            this.ctx.fillRect(0, 0, physW, physH);
        }

        // Apply DPR + Viewport Transform in Logical Space
        this.ctx.save();
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this._configureCrispContext(this.ctx);

        if (this.viewport) {
            let shakeX = 0;
            let shakeY = 0;
            if (this.state.ui && this.state.ui.screenShakeUntil > Date.now()) {
                const mag = this.state.ui.screenShakeMag || 4;
                shakeX = Math.round((Math.random() * 2 - 1) * mag);
                shakeY = Math.round((Math.random() * 2 - 1) * mag);
            }
            this.ctx.translate(this.viewport.offsetX + shakeX, this.viewport.offsetY + shakeY);
            this.ctx.scale(this.viewport.scale, this.viewport.scale);
        }

        if (!isFullScreenOverlay) {
            this.drawDynamicExitGlow();
            this.drawReachableTiles();
            this.drawThreatTelegraphLines();
            this.drawInspectedMonsterRange();
            this.drawPlayer();
            this.drawMonsters();
            this.drawAmbientActParticles();
        }

        this.drawUI();

        if (!isFullScreenOverlay && this.state.animationManager) {
            this.state.animationManager.render(this.ctx);
        }

        const isEndOrBetweenModal = (
            this.state.phase === 'between_levels' ||
            this.state.phase === 'victory' ||
            this.state.phase === 'game_over'
        );

        if (!isFullScreenOverlay && !isEndOrBetweenModal) {
            drawChapterUnfurlBanner(this);
        }

        if (this.state.toastManager && this.state.phase !== 'victory' && this.state.phase !== 'game_over') {
            this.state.toastManager.render(this.ctx);
        }

        const layout = this.state.ui && this.state.ui.layout ? this.state.ui.layout : null;
        if (layout) {
            if (this.state.phase === 'between_levels' && layout.betweenLevels) {
                drawBetweenLevelsModal(this, layout.betweenLevels);
            } else if (this.state.phase === 'victory' && layout.endGame) {
                drawEndGameModal(this, layout.endGame, true);
            } else if (this.state.phase === 'game_over' && layout.endGame) {
                drawEndGameModal(this, layout.endGame, false);
            }
            if (this.state.ui && this.state.ui.showHelpModal && layout.helpModal) {
                drawHelpModal(this, layout.helpModal);
            }
        }

        this.ctx.restore();

        this.ctx.save();
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.drawTransition(width, height);
        this.ctx.restore();
    }

    drawTransition(width, height) {
        if (this.fadeState === 'in') {
            this.fadeAlpha -= 0.06;
            if (this.fadeAlpha <= 0) {
                this.fadeAlpha = 0;
                this.fadeState = 'none';
            }
        } else if (this.fadeState === 'out') {
            this.fadeAlpha += 0.06;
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

    drawStaticLayer(width, height) {
        const mainCtx = this.ctx;
        this.ctx = this.staticCtx || mainCtx;

        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this._configureCrispContext(this.ctx);

        // 玄墨背景填充
        this.ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
        this.ctx.fillRect(0, 0, width, height);

        this.ctx.save();
        if (this.viewport) {
            this.ctx.translate(this.viewport.offsetX, this.viewport.offsetY);
            this.ctx.scale(this.viewport.scale, this.viewport.scale);
        }

        this.drawScrollMountingFrame();
        this.drawGrid();
        this.drawWalls();
        this.drawExit();

        this.ctx.restore();
        this.ctx = mainCtx;
    }

    drawScrollMountingFrame() {
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;
        const boardW = this.state.grid.cols * GameConfig.TILE_SIZE;
        const boardH = this.state.grid.rows * GameConfig.TILE_SIZE;
        const actIdx = Math.min(3, Math.floor((Math.max(1, this.state.levelIndex) - 1) / 3));
        const act = GameConfig.ACTS[actIdx];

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
                const frame = this.state.spriteAnimationManager.getCurrentFrame('player', sx, sy);
                if (frame) {
                    this.ctx.drawImage(frame, sx, sy, spriteSize, spriteSize);
                    spriteDrawn = true;
                }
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

        // 角色角标：清晰标注“我”与当前护体盾值
        const defVal = this.state.turn ? this.state.turn.goldenBellTotal : p.baseDefense;
        if (defVal > 0 && (this.state.phase === 'adventurer' || this.state.phase === 'monster_move')) {
            this.ctx.fillStyle = '#182c42';
            this.ctx.fillRect(cx + 16, cy + 20, 30, 20);
            this.ctx.strokeStyle = GameConfig.COLORS.DEFENSE;
            this.ctx.lineWidth = 1;
            this.ctx.strokeRect(cx + 16, cy + 20, 30, 20);

            this.ctx.fillStyle = '#b3e0ff';
            this.ctx.font = `bold 12px ${GameConfig.FONTS.NUM}`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(`防${defVal}`, cx + 31, cy + 30);
        }
    }

    drawMonsters() {
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.state.monsters.forEach(m => {
            if (m.hp <= 0) return;

            const posX = (m.visualX !== undefined) ? m.visualX : m.x;
            const posY = (m.visualY !== undefined) ? m.visualY : m.y;

            const tileX = Math.round(ox + posX * ts);
            const tileY = Math.round(oy + posY * ts);
            const cx = Math.round(tileX + ts / 2);
            const cy = Math.round(tileY + ts / 2);

            const isInspected = this.state.ui && this.state.ui.inspectedMonsterId === m.id;
            let inRangeAndLos = false;
            let losBlocked = false;
            let actualDmg = 0;
            let isKill = false;
            let isBlocked = false;

            if ((this.state.phase === 'energy' || this.state.phase === 'adventurer') && this.state.turnSystem) {
                const p = this.state.turnSystem.plannedLanding || this.state.player;
                const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
                if (dist <= this.state.turn.range) {
                    if (this.state.turnSystem.hasLineOfSight(p.x, p.y, m.x, m.y)) {
                        inRangeAndLos = true;
                        const atk = this.state.turn.subjugationRemaining;
                        const cost = Math.max(0, m.defense);
                        if (atk < cost && cost > 0) {
                            isBlocked = true;
                        } else {
                            const potential = cost === 0 ? m.hp : Math.floor(atk / cost);
                            actualDmg = Math.min(potential, m.hp);
                            isKill = actualDmg >= m.hp;
                        }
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

                this.ctx.strokeStyle = isKill ? '#ff5242' : GameConfig.COLORS.ACTIVE;
                this.ctx.lineWidth = 3;
                const b = 16;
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
                    const frame = this.state.spriteAnimationManager.getCurrentFrame(m.id, sx, sy);
                    if (frame) {
                        this.ctx.drawImage(frame, sx, sy, spriteSize, spriteSize);
                        spriteDrawn = true;
                    }
                }
            }

            if (!spriteDrawn) {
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

            // 顶部左右清晰像素数值角标：左【攻】右【防（破甲消耗）】
            // 左上：攻击力
            this.ctx.fillStyle = '#381214';
            this.ctx.fillRect(tileX + 4, tileY + 4, 34, 20);
            this.ctx.strokeStyle = GameConfig.COLORS.ATTACK;
            this.ctx.lineWidth = 1;
            this.ctx.strokeRect(tileX + 4, tileY + 4, 34, 20);
            this.ctx.fillStyle = '#ff9e94';
            this.ctx.font = `bold 12px ${GameConfig.FONTS.NUM}`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(`攻${m.attack}`, tileX + 21, tileY + 14);

            // 右上：防御力（每次造成1伤需消耗的攻击点）
            this.ctx.fillStyle = '#12263a';
            this.ctx.fillRect(tileX + ts - 38, tileY + 4, 34, 20);
            this.ctx.strokeStyle = GameConfig.COLORS.DEFENSE;
            this.ctx.lineWidth = 1;
            this.ctx.strokeRect(tileX + ts - 38, tileY + 4, 34, 20);
            this.ctx.fillStyle = '#9fd4ff';
            this.ctx.fillText(`防${m.defense}`, tileX + ts - 21, tileY + 14);

            // 底部：像素血条 + 血量数字
            const barW = ts - 16;
            const barH = 11;
            const barX = tileX + 8;
            const barY = tileY + ts - 15;
            const hpRatio = Math.max(0, Math.min(1, m.hp / (m.maxHp || m.hp || 1)));

            this.ctx.fillStyle = '#140f18';
            this.ctx.fillRect(barX, barY, barW, barH);
            this.ctx.fillStyle = hpRatio > 0.5 ? '#38c97a' : (hpRatio > 0.25 ? '#f5b041' : '#e55344');
            this.ctx.fillRect(barX + 1, barY + 1, Math.round((barW - 2) * hpRatio), barH - 2);
            this.ctx.strokeStyle = '#4e4459';
            this.ctx.lineWidth = 1;
            this.ctx.strokeRect(barX, barY, barW, barH);

            this.ctx.fillStyle = '#ffffff';
            this.ctx.font = `bold 10px ${GameConfig.FONTS.NUM}`;
            this.ctx.fillText(`${m.hp}/${m.maxHp}`, cx, barY + 6);

            // 破阵阶段斩杀/伤害预判印记
            if (inRangeAndLos) {
                if (isKill) {
                    drawCinnabarSeal(this.ctx, cx - 17, cy - 17, 34, '斩', '#c93b2b');
                } else if (actualDmg > 0) {
                    this.ctx.fillStyle = 'rgba(20, 15, 24, 0.88)';
                    this.ctx.fillRect(cx - 22, cy - 14, 44, 26);
                    this.ctx.strokeStyle = GameConfig.COLORS.ACTIVE;
                    this.ctx.lineWidth = 2;
                    this.ctx.strokeRect(cx - 22, cy - 14, 44, 26);
                    this.ctx.fillStyle = GameConfig.COLORS.ACTIVE;
                    this.ctx.font = `bold 16px ${GameConfig.FONTS.NUM}`;
                    this.ctx.fillText(`-${actualDmg}血`, cx, cy);
                } else if (isBlocked) {
                    this.ctx.fillStyle = 'rgba(18, 15, 24, 0.82)';
                    this.ctx.fillRect(cx - 26, cy - 12, 52, 22);
                    this.ctx.fillStyle = '#b0a8ba';
                    this.ctx.font = `bold 12px ${GameConfig.FONTS.UI}`;
                    this.ctx.fillText(`需${m.defense}降伏`, cx, cy - 1);
                }
            } else if (losBlocked) {
                this.ctx.fillStyle = 'rgba(18, 15, 24, 0.84)';
                this.ctx.fillRect(cx - 28, cy - 11, 56, 20);
                this.ctx.strokeStyle = '#6c637a';
                this.ctx.lineWidth = 1;
                this.ctx.strokeRect(cx - 28, cy - 11, 56, 20);
                this.ctx.fillStyle = '#b8b0c4';
                this.ctx.font = `bold 11px ${GameConfig.FONTS.UI}`;
                this.ctx.fillText('石壁遮挡', cx, cy - 1);
            }
        });
    }

    drawGrid() {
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
                    if (image) {
                        this.ctx.drawImage(image, drawX, drawY, ts, ts);
                        drawn = true;
                    }
                }

                if (!drawn) {
                    this.ctx.fillStyle = (x + y) % 2 === 0 ? '#a8844c' : '#9c7842';
                    this.ctx.fillRect(drawX, drawY, ts, ts);
                }
            }
        }

        // 章节环境墨韵滤镜 (Act I-IV 色调气氛)
        const actIdx = Math.min(3, Math.floor((Math.max(1, this.state.levelIndex) - 1) / 3));
        const act = GameConfig.ACTS[actIdx];
        if (act && act.tint) {
            this.ctx.fillStyle = act.tint;
            this.ctx.fillRect(ox, oy, cols * ts, rows * ts);
        }

        // 棋盘格经纬线
        this.ctx.strokeStyle = GameConfig.COLORS.GRID_LINE;
        this.ctx.lineWidth = 1;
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
        this.ctx.fillStyle = 'rgba(58, 38, 18, 0.55)';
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

        const exitImage = this.imageLoader ? this.imageLoader.getSingleImage('exit') : null;
        if (exitImage) {
            this.ctx.drawImage(exitImage, drawX, drawY, ts, ts);
            return;
        }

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
            drawCinnabarSeal(this.ctx, rx + ts - 30, ry + 6, 24, '封', '#7d2620');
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
            this.ctx.fillRect(rx + 14, ry + 6, ts - 28, 22);
            this.ctx.strokeStyle = GameConfig.COLORS.ACTIVE;
            this.ctx.lineWidth = 1;
            this.ctx.strokeRect(rx + 14, ry + 6, ts - 28, 22);
            this.ctx.fillStyle = GameConfig.COLORS.ACTIVE;
            this.ctx.font = `bold 13px ${GameConfig.FONTS.UI}`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText('出口已开', rx + ts / 2, ry + 17);
            this.ctx.restore();
        }
    }

    drawWalls() {
        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.state.walls.forEach(w => {
            const drawX = Math.round(ox + w.x * ts);
            const drawY = Math.round(oy + w.y * ts);
            let drawn = false;

            if (this.imageLoader) {
                const tileIndex = this.state.getWallImage(w.x, w.y);
                if (tileIndex !== undefined) {
                    const image = this.imageLoader.getImage(tileIndex, 'obstacle');
                    if (image) {
                        const iw = image.width || ts;
                        const ih = image.height || ts;
                        const crop = (iw >= 32 && ih >= 32) ? 4 : 0;
                        this.ctx.drawImage(
                            image,
                            crop,
                            crop,
                            iw - crop * 2,
                            ih - crop * 2,
                            drawX + 2,
                            drawY + 2,
                            ts - 4,
                            ts - 4
                        );
                        this.ctx.strokeStyle = 'rgba(28, 20, 14, 0.72)';
                        this.ctx.lineWidth = 2;
                        this.ctx.strokeRect(drawX + 2, drawY + 2, ts - 4, ts - 4);
                        drawn = true;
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

    drawUI() {
        const layout = this.state.ui && this.state.ui.layout ? this.state.ui.layout : null;
        if (!layout) return;

        if (this.state.phase === 'title' && layout.titleScreen) {
            drawTitleScreen(this, layout.titleScreen);
            return;
        }

        if (this.state.phase === 'class_selection' && layout.classSelection) {
            drawClassSelectionScreen(this, layout.classSelection);
            return;
        }

        // 1. Header Panel
        const isBoss = (this.state.levelIndex % 4 === 0);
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
        this.uiComponents.headerPanel.draw(this.ctx);

        // Top-right quick utility buttons ([音][典][归])
        if (layout.topButtons) {
            this.drawTopUtilityButtons(layout.topButtons);
        }

        // 2. Tactical Threat & Phase Hint Bar
        if (layout.threatBar) {
            this.drawThreatAndHintBar(layout.threatBar);
        }

        // 3. Skill Seal Button + Tactical Inspector / Auto-Assign Strip
        if (layout.skillButton) {
            this.drawSkillAndInspectorStrip(layout.skillButton, layout.autoAssignBtn);
        }

        // 4. Dice Tray Backdrop & Unassigned / Ghost Recall Dice
        if (layout.diceArea) {
            this.drawDiceTray(layout);
        }

        // 5. Four Attribute Slots (轻功 · 降伏 · 护体 · 射程)
        const slotTypes = ['footwork', 'subjugation', 'goldenBell', 'range'];
        const hasSelectedOrDraggingDie = Boolean(this.state.ui.selectedDiceId || this.state.ui.draggingDiceId);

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
                ? this.state.turnSystem.classSystem.canAssignTo(key)
                : (key !== 'range');

            const isHighlighted = this.state.phase === 'energy' && canAccept && (
                (this.state.ui.hoveredSlot === key) ||
                (hasSelectedOrDraggingDie && assignedCount === 0)
            );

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
                    assignedCount,
                    phase: this.state.phase,
                    canAcceptDie: canAccept,
                    isHighlighted
                });
            } else {
                this.uiComponents[key].x = rect.x;
                this.uiComponents[key].y = rect.y;
                this.uiComponents[key].width = rect.w;
                this.uiComponents[key].height = rect.h;
                this.uiComponents[key].updateValues(current, max, assignedCount, this.state.phase, current, {
                    baseValue: baseVal,
                    canAcceptDie: canAccept,
                    isHighlighted
                });
            }
            this.uiComponents[key].draw(this.ctx);

            // Draw mini assigned die inside bottom-left of slot
            this.state.energyDice.forEach(die => {
                if (die.assignedTo === key && this.state.ui.draggingDiceId !== die.id) {
                    const dSize = 48;
                    const dx = rect.x + 10;
                    const dy = rect.y + rect.h - dSize - 10;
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
        const canEnd = this.state.phase === 'adventurer';
        const buttonEnabled = canBegin || canEnd;

        let buttonText = GameConfig.TEXT.BEGIN;
        let subText = '';
        if (this.state.phase === 'rolling') {
            buttonText = '气运流转中…';
        } else if (this.state.phase === 'energy') {
            buttonText = GameConfig.TEXT.BEGIN;
            subText = canBegin ? '按 [空格] 或点击正式破阵' : `尚有 ${unassignedCount} 枚气运骰待置入槽位`;
        } else if (this.state.phase === 'adventurer') {
            buttonText = GameConfig.TEXT.END_TURN;
            const attacksPossible = this.state.turnSystem
                ? this.state.turnSystem.getMonstersInRange().some(m => this.state.turn.subjugationRemaining >= m.defense)
                : false;
            subText = attacksPossible ? '✦ 尚有可斩击目标！确认结束？' : '按 [空格] 结束行动并迎击妖袭';
        } else if (this.state.phase === 'monster_move') {
            buttonText = '群妖行动中…';
        }

        if (!this.uiComponents.primaryButton) {
            this.uiComponents.primaryButton = new ButtonComponent({
                x: button.x,
                y: button.y,
                width: button.w,
                height: button.h,
                label: buttonText,
                subLabel: subText,
                enabled: buttonEnabled,
                primary: true,
                variant: this.state.phase === 'adventurer' ? 'cinnabar' : null,
                fontSize: 28
            });
        } else {
            this.uiComponents.primaryButton.x = button.x;
            this.uiComponents.primaryButton.y = button.y;
            this.uiComponents.primaryButton.setLabel(buttonText);
            this.uiComponents.primaryButton.setSubLabel(subText);
            this.uiComponents.primaryButton.setEnabled(buttonEnabled);
            this.uiComponents.primaryButton.variant = this.state.phase === 'adventurer' ? 'cinnabar' : null;
        }
        this.uiComponents.primaryButton.draw(this.ctx);

        // 7. 12-Chapter Scroll Progress Beads
        this.drawFloorProgressBeads();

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
            { rect: topBtns.mute, label: this.state.audioMuted ? '静' : '音', active: !this.state.audioMuted },
            { rect: topBtns.help, label: '典', active: false },
            { rect: topBtns.menu, label: '归', active: false }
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
            this.ctx.font = `bold 20px ${GameConfig.FONTS.TITLE}`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(item.label, Math.round(item.rect.x + item.rect.w / 2), Math.round(item.rect.y + item.rect.h / 2 + 1));
        });
    }

    drawThreatAndHintBar(rect) {
        drawPixelPlaque(this.ctx, rect.x, rect.y, rect.w, rect.h, {
            bg: '#191523',
            border: GameConfig.COLORS.UI_BORDER_SUB,
            innerBorder: null,
            cut: 5,
            borderWidth: 2,
            shadowOffset: 2,
            cornerStuds: false
        });

        const landing = this.state.turnSystem?.plannedLanding;
        let hint = '投掷气运骨骰…';
        if (this.state.phase === 'energy') {
            if (this.state.ui.selectedDiceId) {
                hint = '已选中骰子：点击下方属性槽置入或互换';
            } else if (landing) {
                hint = '试走此格 · 妖印为可打伤害，再点还原';
            } else {
                hint = this.state.energyDice.some(die => die.assignedTo)
                    ? '点青格试走，查看出招与反击'
                    : '点骰再点属性槽，或一键配骰';
            }
        } else if (this.state.phase === 'adventurer') {
            const alive = this.state.monsters.some(m => m.hp > 0);
            hint = alive
                ? '点击青色格寻路移动，点击红框妖邪出招诛灭'
                : '群妖已清！点金色阶梯，按剩余轻功向出口前进';
        } else if (this.state.phase === 'monster_move') {
            hint = '群妖逼近合击中…';
        }

        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'middle';
        this.ctx.font = `bold 15px ${GameConfig.FONTS.UI}`;
        this.ctx.fillStyle = GameConfig.COLORS.PARCHMENT;
        this.ctx.fillText(hint, rect.x + 14, Math.round(rect.y + rect.h / 2));

        // 右侧实时预伤推演胶囊
        const tp = this.state.threatPreview || { totalAttack: 0, defense: 1, predictedDamage: 0 };
        let badgeText = '原地收剑 · 安全';
        let badgeColor = GameConfig.COLORS.SUCCESS;
        let badgeBg = 'rgba(56, 201, 122, 0.16)';

        if (tp.totalAttack > 0) {
            if (tp.predictedDamage === 0) {
                badgeText = `原地免伤 (敌攻${tp.totalAttack}÷防${tp.defense})`;
                badgeColor = GameConfig.COLORS.INFO;
                badgeBg = 'rgba(77, 163, 232, 0.18)';
            } else {
                const lethal = tp.predictedDamage >= this.state.player.hp;
                badgeText = `原地 -${tp.predictedDamage}血 (敌攻${tp.totalAttack}÷防${tp.defense})`;
                badgeColor = lethal ? '#ff5242' : GameConfig.COLORS.WARNING;
                badgeBg = lethal ? 'rgba(229, 83, 68, 0.25)' : 'rgba(232, 155, 50, 0.18)';
            }
        }

        if (landing) {
            const damage = landing.threat.predictedDamage;
            const loss = damage > 0 ? `损${damage}血` : '免伤';
            const currentLoss = tp.predictedDamage > 0 ? `损${tp.predictedDamage}血` : '免伤';
            badgeText = `若不出招：原地${currentLoss} → 此格${loss}`;
            badgeColor = damage === 0 ? GameConfig.COLORS.SUCCESS
                : damage >= this.state.player.hp ? GameConfig.COLORS.DANGER : GameConfig.COLORS.WARNING;
            badgeBg = '#261e27';
        }
        this.ctx.font = `bold 14px ${GameConfig.FONTS.UI}`;
        const tw = Math.round(this.ctx.measureText(badgeText).width + 22);
        const bx = rect.x + rect.w - tw - 8;
        const by = rect.y + 6;
        const bh = rect.h - 12;

        this.ctx.fillStyle = badgeBg;
        this.ctx.fillRect(bx, by, tw, bh);
        this.ctx.strokeStyle = badgeColor;
        this.ctx.lineWidth = 1;
        this.ctx.strokeRect(bx, by, tw, bh);

        this.ctx.fillStyle = badgeColor;
        this.ctx.textAlign = 'center';
        this.ctx.fillText(badgeText, Math.round(bx + tw / 2), Math.round(by + bh / 2));
    }

    drawSkillAndInspectorStrip(skillRect, autoBtnRect) {
        const pClass = this.state.player.class;
        const classData = pClass ? ClassData[pClass] : null;
        const skillObj = classData && classData.skills && classData.skills[0] ? classData.skills[0] : { name: '秘术' };
        const canUse = this.state.turnSystem
            ? this.state.turnSystem.classSystem.isSkillAvailable()
            : !this.state.levelSkillUsed;

        // 左侧门派秘术朱印按钮
        const isArmed = pClass === 'swordMaster' && this.state.swordMasterArmed;
        let subStatus = '本层已施展';
        if (isArmed) {
            subStatus = `可留${getSwordReserveValue(this.state.turn)}点 · 再按取消`;
        } else if (pClass === 'swordMaster' && canUse) {
            subStatus = '点击蓄势 [F]';
        } else if (pClass === 'xingtianWarrior') {
            if (this.state.player.hp === 1) {
                subStatus = this.state.turn.rerollUsed ? '本回已狂战' : '1血免费重投 [F]';
            } else {
                subStatus = this.state.levelSkillUsed ? '燃血已用(1血解锁)' : '燃1血重投 [F]';
            }
        } else if (canUse) {
            subStatus = '点击施展 [F]';
        } else if (!this.state.levelSkillUsed) {
            subStatus = '配骰阶段可用';
        }

        const pulse = canUse ? (0.6 + 0.4 * Math.sin(Date.now() / 220)) : 0;
        if (canUse || isArmed) {
            this.ctx.fillStyle = isArmed ? 'rgba(69, 243, 255, 0.22)' : `rgba(229, 83, 68, ${0.12 + pulse * 0.14})`;
            this.ctx.fillRect(skillRect.x - 3, skillRect.y - 3, skillRect.w + 6, skillRect.h + 6);
        }

        const skillBtn = new ButtonComponent({
            x: skillRect.x,
            y: skillRect.y,
            width: skillRect.w,
            height: skillRect.h,
            label: `秘术 · ${skillObj.name}`,
            subLabel: subStatus,
            enabled: canUse || isArmed,
            primary: isArmed,
            variant: canUse ? 'cinnabar' : null,
            fontSize: 22
        });
        skillBtn.draw(this.ctx);

        // 右侧情报/战术辅助框
        const infoX = skillRect.x + skillRect.w + 12;
        const showAutoBtn = this.state.phase === 'energy' && autoBtnRect;
        const infoW = GameConfig.DESIGN_WIDTH - infoX - 24 - (showAutoBtn ? (autoBtnRect.w + 10) : 0);

        drawPixelPlaque(this.ctx, infoX, skillRect.y, infoW, skillRect.h, {
            bg: '#1b1626',
            border: GameConfig.COLORS.UI_BORDER_SUB,
            innerBorder: null,
            cut: 5,
            borderWidth: 2,
            shadowOffset: 2,
            cornerStuds: false
        });

        // 若当前点击检视了某只妖怪，展示其详细攻防射程
        const inspected = this.state.ui && this.state.ui.inspectedMonsterId
            ? this.state.monsters.find(m => m.id === this.state.ui.inspectedMonsterId && m.hp > 0)
            : null;

        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'middle';
        if (inspected) {
            this.ctx.font = `bold 16px ${GameConfig.FONTS.TITLE}`;
            this.ctx.fillStyle = GameConfig.COLORS.ACTIVE;
            this.ctx.fillText(`【${inspected.name}】 血${inspected.hp}/${inspected.maxHp}`, infoX + 12, skillRect.y + 21);

            this.ctx.font = `14px ${GameConfig.FONTS.UI}`;
            this.ctx.fillStyle = GameConfig.COLORS.TEXT;
            this.ctx.fillText(
                `攻${inspected.attack} · 破防耗${inspected.defense}攻 · 速${inspected.speed} · 程${inspected.range}`,
                infoX + 12,
                skillRect.y + 46
            );
        } else if (classData) {
            this.ctx.font = `14px ${GameConfig.FONTS.UI}`;
            this.ctx.fillStyle = GameConfig.COLORS.TEXT;
            this.ctx.textBaseline = 'top';
            drawWrappedText(this.ctx, classData.desc, infoX + 12, skillRect.y + 11, infoW - 22, 21);
        }

        if (showAutoBtn) {
            const comparison = this.state.turnSystem?.diceComparison;
            const stats = { footwork: '轻功', subjugation: '降伏', goldenBell: '护体' };
            let label = '一键配骰';
            let subLabel = '推荐配法 [A]';
            if (comparison?.alternate) {
                const gain = stats[comparison.gain];
                label = comparison.showingAlternate ? '换回推荐' : '试加' + gain;
                subLabel = comparison.showingAlternate ? '已加' + gain + ' [A]' : '当前推荐 [A]';
            } else if (comparison) {
                label = '已配妥';
                subLabel = '可确认行动';
            }
            const autoBtn = new ButtonComponent({
                x: autoBtnRect.x,
                y: autoBtnRect.y,
                width: autoBtnRect.w,
                height: autoBtnRect.h,
                label,
                subLabel,
                enabled: !comparison || Boolean(comparison.alternate),
                primary: false,
                fontSize: 19
            });
            autoBtn.draw(this.ctx);
        }
    }

    drawDiceTray(layout) {
        const trayX = 40;
        const trayY = GameConfig.UI.BOTTOM_UI_START;
        const trayW = GameConfig.DESIGN_WIDTH - 80;
        const trayH = 112;

        drawPixelPlaque(this.ctx, trayX, trayY, trayW, trayH, {
            bg: '#171320',
            border: GameConfig.COLORS.UI_BORDER_SUB,
            innerBorder: null,
            cut: 6,
            borderWidth: 2,
            shadowOffset: 3,
            cornerStuds: false
        });

        if (this.state.phase === 'adventurer' || this.state.phase === 'monster_move') {
            // 破阵阶段：在骰盘位置显示清晰战况速览与操作口诀
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            const aliveCount = this.state.monsters.filter(m => m.hp > 0).length;
            this.ctx.font = `bold 20px ${GameConfig.FONTS.TITLE}`;
            this.ctx.fillStyle = aliveCount === 0 ? GameConfig.COLORS.SUCCESS : GameConfig.COLORS.PRIMARY;
            const statusTitle = aliveCount === 0
                ? '✦ 群妖已伏诛！请移步踏入【出口已开】阶梯 ✦'
                : `场上残余妖邪：${aliveCount} 尊 ｜ 当前射程：${this.state.turn.range} 格`;
            this.ctx.fillText(statusTitle, Math.round(GameConfig.DESIGN_WIDTH / 2), trayY + 36);

            this.ctx.font = `15px ${GameConfig.FONTS.UI}`;
            this.ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
            this.ctx.fillText(
                `剩余轻功 ${this.state.turn.footworkRemaining} (直行2/斜行3)  ·  剩余降伏 ${this.state.turn.subjugationRemaining}  ·  本回护体 ${this.state.turn.goldenBellTotal}`,
                Math.round(GameConfig.DESIGN_WIDTH / 2),
                trayY + 76
            );
            return;
        }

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

                this.ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
                this.ctx.font = `bold 15px ${GameConfig.FONTS.UI}`;
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';
                this.ctx.fillText(`已配${slotNames[die.assignedTo] || ''}`, Math.round(rect.x + rect.w / 2), Math.round(rect.y + rect.h / 2 - 10));
                this.ctx.font = `12px ${GameConfig.FONTS.UI}`;
                this.ctx.fillStyle = '#756b82';
                this.ctx.fillText('点击撤回', Math.round(rect.x + rect.w / 2), Math.round(rect.y + rect.h / 2 + 14));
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
                    isRolling: this.state.phase === 'rolling',
                    seedOffset: idx + 1
                }
            );
            dieComp.draw(this.ctx);

            // 键盘数字角标 [1][2][3]
            if (this.state.phase === 'energy') {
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
                this.ctx.font = `bold 11px ${GameConfig.FONTS.NUM}`;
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
        const cy = Math.round(showRect.y + 226);
        const spriteSize = customSize;

        const drawX = Math.round(cx - spriteSize / 2);
        const drawY = Math.round(cy - spriteSize / 2);

        const frame = this.state.spriteAnimationManager.getCurrentFrame('showcase', drawX, drawY);
        if (frame) {
            this.ctx.drawImage(frame, drawX, drawY, spriteSize, spriteSize);
        }
    }

    drawReachableTiles() {
        const planning = this.state.phase === 'energy';
        if ((!planning && this.state.phase !== 'adventurer') || !this.state.turnSystem || this.state.player.isMoving) return;

        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        const reachable = planning ? this.state.turnSystem.allocationMoves : this.state.turnSystem.getReachableTiles();
        if (reachable.length === 0) return;

        const hovered = !planning && this.state.ui ? this.state.ui.hoveredTile : null;
        let hoveredNode = null;

        for (const t of reachable) {
            if (t.x === this.state.player.x && t.y === this.state.player.y) continue;
            const isHover = hovered && hovered.x === t.x && hovered.y === t.y;
            if (isHover) hoveredNode = t;

            const rx = Math.round(ox + t.x * ts);
            const ry = Math.round(oy + t.y * ts);

            this.ctx.fillStyle = isHover ? 'rgba(41, 199, 184, 0.36)' : 'rgba(41, 199, 184, 0.18)';
            this.ctx.fillRect(rx + 3, ry + 3, ts - 6, ts - 6);

            this.ctx.strokeStyle = isHover ? '#80ffea' : 'rgba(41, 199, 184, 0.65)';
            this.ctx.lineWidth = isHover ? 3 : 1.5;
            this.ctx.strokeRect(rx + 4, ry + 4, ts - 8, ts - 8);

            // 步数消耗小标 (-2 / -3 / -4)
            this.ctx.fillStyle = 'rgba(16, 28, 32, 0.82)';
            this.ctx.fillRect(rx + ts - 28, ry + ts - 22, 22, 16);
            this.ctx.fillStyle = '#7ef7e8';
            this.ctx.font = `bold 11px ${GameConfig.FONTS.NUM}`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(`-${t.cost}`, rx + ts - 17, ry + ts - 14);
        }

        const landing = planning && this.state.turnSystem.plannedLanding;
        if (landing) {
            const rx = Math.round(ox + landing.x * ts);
            const ry = Math.round(oy + landing.y * ts);
            this.ctx.strokeStyle = GameConfig.COLORS.ACTIVE;
            this.ctx.lineWidth = 3;
            this.ctx.strokeRect(rx + 5, ry + 5, ts - 10, ts - 10);
            drawCinnabarSeal(this.ctx, rx + 8, ry + 8, 28, '拟', GameConfig.COLORS.CINNABAR);
        }

        // 绘制鼠标悬停时的自动寻路轨迹线
        if (hoveredNode && Array.isArray(hoveredNode.path) && hoveredNode.path.length > 0) {
            this.ctx.save();
            this.ctx.strokeStyle = '#80ffea';
            this.ctx.lineWidth = 4;
            this.ctx.beginPath();
            let px = Math.round(ox + this.state.player.x * ts + ts / 2);
            let py = Math.round(oy + this.state.player.y * ts + ts / 2);
            this.ctx.moveTo(px, py);
            for (const step of hoveredNode.path) {
                const sx = Math.round(ox + step.x * ts + ts / 2);
                const sy = Math.round(oy + step.y * ts + ts / 2);
                this.ctx.lineTo(sx, sy);
            }
            this.ctx.stroke();
            this.ctx.restore();
        }
    }

    drawThreatTelegraphLines() {
        if (this.state.phase !== 'energy' && this.state.phase !== 'adventurer') return;
        const landing = this.state.turnSystem?.plannedLanding;
        const tp = landing?.threat || this.state.threatPreview;
        if (!tp || !Array.isArray(tp.attackers) || tp.attackers.length === 0) return;

        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;
        const target = landing || this.state.player;
        const px = Math.round(ox + target.x * ts + ts / 2);
        const py = Math.round(oy + target.y * ts + ts / 2);

        this.ctx.save();
        this.ctx.lineWidth = 2;
        if (typeof this.ctx.setLineDash === 'function') this.ctx.setLineDash([6, 6]);
        this.ctx.strokeStyle = tp.predictedDamage > 0
            ? 'rgba(229, 83, 68, 0.55)'
            : 'rgba(77, 163, 232, 0.40)';

        for (const atk of tp.attackers) {
            const mx = Math.round(ox + atk.fromX * ts + ts / 2);
            const my = Math.round(oy + atk.fromY * ts + ts / 2);
            this.ctx.beginPath();
            this.ctx.moveTo(mx, my);
            this.ctx.lineTo(px, py);
            this.ctx.stroke();
        }
        if (typeof this.ctx.setLineDash === 'function') this.ctx.setLineDash([]);
        this.ctx.restore();
    }

    drawInspectedMonsterRange() {
        const id = this.state.ui ? this.state.ui.inspectedMonsterId : null;
        if (!id || !this.state.turnSystem) return;
        const m = this.state.monsters.find(mon => mon.id === id && mon.hp > 0);
        if (!m) return;

        const ts = GameConfig.TILE_SIZE;
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;

        this.ctx.save();
        for (let x = 0; x < this.state.grid.cols; x++) {
            for (let y = 0; y < this.state.grid.rows; y++) {
                const dist = Math.max(Math.abs(x - m.x), Math.abs(y - m.y));
                if (dist > 0 && dist <= m.range && !this.state.turnSystem.isBlockedByWall(x, y) && this.state.turnSystem.hasLineOfSight(m.x, m.y, x, y)) {
                    const rx = ox + x * ts;
                    const ry = oy + y * ts;
                    this.ctx.fillStyle = 'rgba(229, 83, 68, 0.24)';
                    this.ctx.fillRect(rx + 4, ry + 4, ts - 8, ts - 8);
                    this.ctx.strokeStyle = 'rgba(229, 83, 68, 0.78)';
                    this.ctx.lineWidth = 1.5;
                    if (typeof this.ctx.setLineDash === 'function') this.ctx.setLineDash([5, 4]);
                    this.ctx.strokeRect(rx + 5, ry + 5, ts - 10, ts - 10);
                }
            }
        }
        if (typeof this.ctx.setLineDash === 'function') this.ctx.setLineDash([]);
        // Highlight inspected monster tile with amber selection frame
        const mx = ox + m.x * ts;
        const my = oy + m.y * ts;
        this.ctx.strokeStyle = GameConfig.COLORS.PRIMARY_BRIGHT;
        this.ctx.lineWidth = 3;
        this.ctx.strokeRect(mx + 3, my + 3, ts - 6, ts - 6);
        this.ctx.restore();
    }

    drawAmbientActParticles() {
        const ox = GameConfig.GRID_OFFSET_X;
        const oy = GameConfig.GRID_OFFSET_Y;
        const bw = this.state.grid.cols * GameConfig.TILE_SIZE;
        const bh = this.state.grid.rows * GameConfig.TILE_SIZE;

        const actIdx = Math.min(3, Math.floor((Math.max(1, this.state.levelIndex) - 1) / 3));
        const act = GameConfig.ACTS[actIdx];
        const now = Date.now() / 1000;

        this.ctx.save();
        for (let i = 0; i < 10; i++) {
            const px = Math.round(ox + 16 + ((i * 89 + Math.sin(now * 0.9 + i * 1.3) * 28 + bw) % (bw - 32)));
            const py = Math.round(oy + bh - 12 - ((now * (18 + (i % 4) * 6) + i * 71) % (bh - 24)));
            const alpha = 0.25 + 0.35 * Math.sin(now * 2.4 + i);
            this.ctx.globalAlpha = Math.max(0, alpha);
            this.ctx.fillStyle = act.particleColor;
            const s = (i % 3 === 0) ? 4 : 3;
            this.ctx.fillRect(px, py, s, s);
        }
        this.ctx.restore();
    }

    drawWrappedText(text, x, y, maxWidth, lineHeight) {
        return drawWrappedText(this.ctx, text, x, y, maxWidth, lineHeight);
    }
}
