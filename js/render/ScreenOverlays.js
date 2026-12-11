/**
 * ScreenOverlays.js
 * 《画中诡事录》全屏界面与弹窗卷轴绘制模块：
 * - 卷首封面页 (Title Screen)
 * - 择派入画页 (Class Selection Screen)
 * - 画境古祠休整与参悟升级 (Between Levels Modal)
 * - 破画而出大捷 / 魂困画中败北结算页 (Victory & Game Over Modals)
 * - 破阵法则与百鬼图鉴弹窗 (Help & Bestiary Modal)
 * - 章节展卷横幅 (Chapter Unfurl Banner)
 */

import { GameConfig } from '../GameConfig.js';
import { ClassData } from '../ClassSystem.js';
import { LevelData } from '../levels/LevelData.js';
import { MonsterData } from '../monsters/MonsterData.js';
import ButtonComponent from './ui/ButtonComponent.js';
import { drawPixelPlaque, drawCinnabarSeal } from './utils.js';

const CLASS_ORDER = ['swordMaster', 'xingtianWarrior', 'maoshanDaoist', 'geomancer'];
const MONSTER_SPRITE_MAP = {
    giantScorpion: 'giant-scorpion',
    flyingHead: 'flying-head',
    mandrill: 'mandrill',
    dragon: 'dragon'
};

const NO_LINE_START_PUNCT = new Set(['，', '。', '、', '！', '？', '；', '：', '）', '》', '】', '」', '』']);

export function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight) {
    if (!text) return y;
    const chars = Array.from(text);
    let line = '';
    let curY = Math.round(y);

    for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        const testLine = line + ch;
        if (ctx.measureText(testLine).width > maxWidth && line.length > 0) {
            if (NO_LINE_START_PUNCT.has(ch)) {
                line += ch;
                ctx.fillText(line, Math.round(x), curY);
                line = '';
                curY += lineHeight;
            } else {
                ctx.fillText(line, Math.round(x), curY);
                line = ch;
                curY += lineHeight;
            }
        } else {
            line = testLine;
        }
    }
    if (line) {
        ctx.fillText(line, Math.round(x), curY);
        curY += lineHeight;
    }
    return curY;
}

/**
 * 1. 卷首封面页 (Title Screen)
 */
export function drawTitleScreen(renderer, titleLayout) {
    const ctx = renderer.ctx;
    const w = GameConfig.DESIGN_WIDTH;
    const h = GameConfig.DESIGN_HEIGHT;

    ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
    ctx.fillRect(0, 0, w, h);

    const bgImg = renderer.imageLoader ? renderer.imageLoader.getSingleImage('title_scroll') : null;
    if (bgImg) {
        ctx.drawImage(bgImg, 0, 0, w, h);
        ctx.fillStyle = 'rgba(12, 10, 18, 0.56)';
        ctx.fillRect(0, 0, w, 300);
        ctx.fillStyle = 'rgba(12, 10, 18, 0.74)';
        ctx.fillRect(0, 920, w, 414);
    }

    ctx.strokeStyle = 'rgba(223, 177, 91, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    const now = Date.now() / 1000;
    for (let i = 0; i < 18; i++) {
        const px = Math.round((w * 0.12) + ((i * 137 + Math.sin(now * 0.8 + i) * 38) % (w * 0.76)));
        const py = Math.round(h - ((now * (22 + (i % 5) * 7) + i * 95) % (h - 80)));
        const alpha = 0.35 + 0.45 * Math.sin(now * 2.5 + i);
        ctx.fillStyle = i % 4 === 0 ? `rgba(232, 90, 71, ${alpha})` : `rgba(255, 224, 130, ${alpha})`;
        const size = (i % 3 === 0) ? 5 : 3;
        ctx.fillRect(px, py, size, size);
    }

    drawPixelPlaque(ctx, 85, 72, 580, 210, {
        bg: 'rgba(18, 14, 24, 0.88)',
        border: GameConfig.COLORS.PRIMARY,
        innerBorder: GameConfig.COLORS.UI_BORDER_SUB,
        cut: 10,
        borderWidth: 3,
        shadowOffset: 6
    });

    drawCinnabarSeal(ctx, 110, 94, 46, '诡', '#b82d20');

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `bold 60px ${GameConfig.FONTS.TITLE}`;
    ctx.fillStyle = '#0c0810';
    ctx.fillText('画 中 诡 事 录', Math.round(w / 2) + 22, 148 + 4);
    ctx.fillStyle = GameConfig.COLORS.PRIMARY;
    ctx.fillText('画 中 诡 事 录', Math.round(w / 2) + 19, 148);

    ctx.font = `bold 20px ${GameConfig.FONTS.SERIF}`;
    ctx.fillStyle = GameConfig.COLORS.PARCHMENT;
    ctx.fillText('一卷丹青藏百鬼 · 三枚骨骰定乾坤', Math.round(w / 2), 214);

    ctx.font = `bold 14px ${GameConfig.FONTS.UI}`;
    ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
    ctx.fillText('东方志怪 · 骰驱战棋策略录（共十二重画境）', Math.round(w / 2), 252);

    const bestRecord = renderer.state.bestRecord || null;
    if (bestRecord && (bestRecord.bestFloor > 1 || bestRecord.victories > 0)) {
        drawPixelPlaque(ctx, 155, 932, 440, 52, {
            bg: 'rgba(24, 20, 34, 0.90)',
            border: GameConfig.COLORS.UI_BORDER_SUB,
            innerBorder: null,
            cut: 6,
            borderWidth: 2,
            shadowOffset: 3,
            cornerStuds: false
        });
        ctx.font = `bold 16px ${GameConfig.FONTS.UI}`;
        ctx.fillStyle = GameConfig.COLORS.ACTIVE;
        const clearedCount = Array.isArray(bestRecord.clearedClasses) ? bestRecord.clearedClasses.length : 0;
        const recText = bestRecord.victories > 0
            ? `✦ 破画记录：已通 ${bestRecord.victories} 局 ｜ 门派圆满 ${clearedCount}/4 ✦`
            : `✦ 最高探索：第 ${bestRecord.bestFloor} 层画境 ✦`;
        ctx.fillText(recText, Math.round(w / 2), 958);
    }

    const startBtn = new ButtonComponent({
        x: titleLayout.startBtn.x,
        y: titleLayout.startBtn.y,
        width: titleLayout.startBtn.w,
        height: titleLayout.startBtn.h,
        label: '展 卷 入 画',
        subLabel: '择选门派 · 踏入十二重诡境',
        enabled: true,
        primary: true,
        fontSize: 30
    });
    startBtn.draw(ctx);

    const helpBtn = new ButtonComponent({
        x: titleLayout.helpBtn.x,
        y: titleLayout.helpBtn.y,
        width: titleLayout.helpBtn.w,
        height: titleLayout.helpBtn.h,
        label: '破阵法则',
        enabled: true,
        primary: false,
        fontSize: 22
    });
    helpBtn.draw(ctx);

    const isMuted = renderer.state.audioMuted;
    const audioBtn = new ButtonComponent({
        x: titleLayout.audioBtn.x,
        y: titleLayout.audioBtn.y,
        width: titleLayout.audioBtn.w,
        height: titleLayout.audioBtn.h,
        label: isMuted ? '雅乐：静音' : '雅乐：开启',
        enabled: true,
        primary: false,
        fontSize: 22
    });
    audioBtn.draw(ctx);

    ctx.font = `14px ${GameConfig.FONTS.UI}`;
    ctx.fillStyle = 'rgba(244, 236, 216, 0.55)';
    ctx.textAlign = 'center';
    ctx.fillText('致敬桌游经典 One Card Dungeon · 纯正国风像素重制', Math.round(w / 2), 1298);
}

/**
 * 2. 择派入画页 (Class Selection Screen)
 */
export function drawClassSelectionScreen(renderer, layoutMap) {
    const ctx = renderer.ctx;
    const w = GameConfig.DESIGN_WIDTH;
    const h = GameConfig.DESIGN_HEIGHT;

    ctx.fillStyle = GameConfig.COLORS.BACKGROUND;
    ctx.fillRect(0, 0, w, h);

    const bgImg = renderer.imageLoader ? renderer.imageLoader.getSingleImage('title_scroll') : null;
    if (bgImg) {
        ctx.save();
        ctx.globalAlpha = 0.16;
        ctx.drawImage(bgImg, 0, 0, w, h);
        ctx.restore();
    }

    const currentIdx = renderer.state.ui.classSelectionIndex || 0;
    const currentClassId = CLASS_ORDER[currentIdx] || 'swordMaster';
    const classData = ClassData[currentClassId];
    const bestRecord = renderer.state.bestRecord || {};
    const isCleared = Array.isArray(bestRecord.clearedClasses) && bestRecord.clearedClasses.includes(currentClassId);

    if (layoutMap.backBtn) {
        const backBtn = new ButtonComponent({
            x: layoutMap.backBtn.x,
            y: layoutMap.backBtn.y,
            width: layoutMap.backBtn.w,
            height: layoutMap.backBtn.h,
            label: '← 卷首',
            enabled: true,
            primary: false,
            fontSize: 20
        });
        backBtn.draw(ctx);
    }

    ctx.fillStyle = GameConfig.COLORS.PRIMARY;
    ctx.font = `bold 40px ${GameConfig.FONTS.TITLE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('择 派 入 画', Math.round(w / 2), layoutMap.title.y + 28);

    if (layoutMap.helpBtn) {
        const hBtn = new ButtonComponent({
            x: layoutMap.helpBtn.x,
            y: layoutMap.helpBtn.y,
            width: layoutMap.helpBtn.w,
            height: layoutMap.helpBtn.h,
            label: '秘典',
            enabled: true,
            primary: false,
            fontSize: 20
        });
        hBtn.draw(ctx);
    }

    const showRect = layoutMap.showcase;
    drawPixelPlaque(ctx, showRect.x, showRect.y, showRect.w, showRect.h, {
        bg: 'rgba(25, 20, 35, 0.96)',
        border: classData.accentColor || GameConfig.COLORS.PRIMARY,
        innerBorder: GameConfig.COLORS.UI_BORDER_SUB,
        cut: 10,
        borderWidth: 3,
        shadowOffset: 6
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    drawCinnabarSeal(ctx, showRect.x + 28, showRect.y + 24, 48, classData.name[0], '#b82d20');

    ctx.fillStyle = GameConfig.COLORS.PRIMARY;
    ctx.font = `bold 38px ${GameConfig.FONTS.TITLE}`;
    ctx.fillText(classData.name, showRect.x + 90, showRect.y + 40);

    ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
    ctx.font = `bold 17px ${GameConfig.FONTS.UI}`;
    ctx.fillText(classData.title || '', showRect.x + 92, showRect.y + 72);

    const tagW = 132;
    ctx.fillStyle = classData.accentColor || GameConfig.COLORS.PRIMARY;
    ctx.fillRect(showRect.x + showRect.w - tagW - 26, showRect.y + 28, tagW, 34);
    ctx.fillStyle = '#141018';
    ctx.font = `bold 17px ${GameConfig.FONTS.UI}`;
    ctx.textAlign = 'center';
    ctx.fillText(classData.archetype || '秘传门派', showRect.x + showRect.w - tagW / 2 - 26, showRect.y + 45);

    if (isCleared) {
        drawCinnabarSeal(ctx, showRect.x + showRect.w - 74, showRect.y + 68, 38, '通', '#2e8b57');
    }

    const artX = showRect.x + 28;
    const artY = showRect.y + 104;
    const artSize = 296;

    drawPixelPlaque(ctx, artX, artY, artSize, artSize, {
        bg: '#120f18',
        border: GameConfig.COLORS.PRIMARY,
        innerBorder: null,
        cut: 6,
        borderWidth: 2,
        shadowOffset: 4,
        cornerStuds: false
    });

    const portraitImg = renderer.imageLoader ? renderer.imageLoader.getSingleImage(classData.portraitKey) : null;
    if (portraitImg) {
        ctx.drawImage(portraitImg, artX + 4, artY + 4, artSize - 8, artSize - 8);
    }

    const stageX = artX + artSize + 22;
    const stageW = showRect.w - artSize - 78;
    const stageY = artY;
    const stageH = 186;

    drawPixelPlaque(ctx, stageX, stageY, stageW, stageH, {
        bg: '#16121f',
        border: GameConfig.COLORS.UI_BORDER_SUB,
        innerBorder: null,
        cut: 6,
        borderWidth: 2,
        shadowOffset: 3,
        cornerStuds: false
    });

    const floorTile = renderer.imageLoader ? renderer.imageLoader.getImage(0, 'floor') : null;
    const tileW = 110;
    const pedX = Math.round(stageX + stageW / 2 - tileW / 2);
    const pedY = stageY + 52;
    if (floorTile) {
        ctx.globalAlpha = 0.85;
        ctx.drawImage(floorTile, pedX, pedY + 18, tileW, tileW);
        ctx.globalAlpha = 1.0;
    }

    renderer.drawShowcaseAnimation({
        x: stageX,
        y: stageY - 126,
        w: stageW,
        h: stageH
    }, currentClassId, 138);

    ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
    ctx.font = `bold 13px ${GameConfig.FONTS.UI}`;
    ctx.textAlign = 'center';
    ctx.fillText('实机灵体（点击演武）', Math.round(stageX + stageW / 2), stageY + 18);

    const statBoxY = stageY + stageH + 14;
    const statItems = [
        { label: '轻功', val: classData.stats.speed, col: GameConfig.COLORS.FOOTWORK },
        { label: '降伏', val: classData.stats.attack, col: GameConfig.COLORS.ATTACK },
        { label: '护体', val: classData.stats.defense, col: GameConfig.COLORS.DEFENSE },
        { label: '射程', val: classData.stats.range, col: GameConfig.COLORS.RANGE }
    ];
    const cellW = Math.floor((stageW - 10) / 2);
    const cellH = 44;
    statItems.forEach((st, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const sx = stageX + col * (cellW + 10);
        const sy = statBoxY + row * (cellH + 8);
        ctx.fillStyle = '#211b2e';
        ctx.fillRect(sx, sy, cellW, cellH);
        ctx.strokeStyle = st.col;
        ctx.lineWidth = 2;
        ctx.strokeRect(sx, sy, cellW, cellH);

        ctx.fillStyle = st.col;
        ctx.font = `bold 16px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(st.label, sx + 12, sy + 22);

        ctx.fillStyle = GameConfig.COLORS.TEXT;
        ctx.font = `bold 22px ${GameConfig.FONTS.NUM}`;
        ctx.textAlign = 'right';
        ctx.fillText(`${st.val}`, sx + cellW - 12, sy + 23);
    });

    const skillBoxX = showRect.x + 28;
    const skillBoxY = artY + artSize + 22;
    const skillBoxW = showRect.w - 56;
    const skillBoxH = showRect.h - (artY - showRect.y + artSize) - 46;

    drawPixelPlaque(ctx, skillBoxX, skillBoxY, skillBoxW, skillBoxH, {
        bg: '#221c30',
        border: GameConfig.COLORS.UI_BORDER,
        innerBorder: null,
        cut: 6,
        borderWidth: 2,
        shadowOffset: 3,
        cornerStuds: false
    });

    const skillObj = classData.skills && classData.skills[0] ? classData.skills[0] : { name: '秘术', cooldown: 'per_level' };
    ctx.fillStyle = GameConfig.COLORS.ACTIVE;
    ctx.font = `bold 23px ${GameConfig.FONTS.TITLE}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`【独门秘术 · ${skillObj.name}】`, skillBoxX + 18, skillBoxY + 30);

    const cdLabel = skillObj.cooldown === 'per_turn' ? '1血每回免费 / 燃血每层1次' : '每层画卷限施一次';
    ctx.fillStyle = GameConfig.COLORS.CINNABAR_LIGHT;
    ctx.font = `bold 15px ${GameConfig.FONTS.UI}`;
    ctx.textAlign = 'right';
    ctx.fillText(cdLabel, skillBoxX + skillBoxW - 18, skillBoxY + 30);

    ctx.strokeStyle = 'rgba(223, 177, 91, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(skillBoxX + 18, skillBoxY + 50);
    ctx.lineTo(skillBoxX + skillBoxW - 18, skillBoxY + 50);
    ctx.stroke();

    ctx.fillStyle = GameConfig.COLORS.TEXT;
    ctx.font = `20px ${GameConfig.FONTS.UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const nextY = drawWrappedText(ctx, classData.desc, skillBoxX + 20, skillBoxY + 64, skillBoxW - 40, 30);

    if (classData.tacticalTip) {
        ctx.fillStyle = GameConfig.COLORS.PRIMARY;
        ctx.font = `bold 17px ${GameConfig.FONTS.UI}`;
        drawWrappedText(ctx, `✦ 破局要诀：${classData.tacticalTip}`, skillBoxX + 20, nextY + 10, skillBoxW - 40, 25);
    }

    CLASS_ORDER.forEach((id, idx) => {
        const rect = layoutMap.icons[id];
        if (!rect) return;
        const isSelected = idx === currentIdx;
        const cInfo = ClassData[id];
        const dy = isSelected ? -6 : 0;

        drawPixelPlaque(ctx, rect.x, rect.y + dy, rect.w, rect.h, {
            bg: isSelected ? '#312744' : '#1b1626',
            border: isSelected ? GameConfig.COLORS.ACTIVE : GameConfig.COLORS.UI_BORDER_SUB,
            innerBorder: isSelected ? cInfo.accentColor : null,
            cut: 6,
            borderWidth: isSelected ? 3 : 2,
            shadowOffset: isSelected ? 5 : 2,
            cornerStuds: false
        });

        const pThumb = renderer.imageLoader ? renderer.imageLoader.getSingleImage(cInfo.portraitKey) : null;
        if (pThumb) {
            ctx.drawImage(pThumb, rect.x + 8, rect.y + 12 + dy, 46, 46);
            ctx.strokeStyle = isSelected ? GameConfig.COLORS.ACTIVE : '#5c5068';
            ctx.lineWidth = 1;
            ctx.strokeRect(rect.x + 8, rect.y + 12 + dy, 46, 46);
        }

        ctx.fillStyle = isSelected ? GameConfig.COLORS.ACTIVE : GameConfig.COLORS.TEXT;
        ctx.font = `bold 19px ${GameConfig.FONTS.TITLE}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(cInfo.name, rect.x + 60, rect.y + 26 + dy);

        ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
        ctx.font = `12px ${GameConfig.FONTS.UI}`;
        ctx.fillText(cInfo.archetype || '', rect.x + 60, rect.y + 49 + dy);

        ctx.fillStyle = isSelected ? cInfo.accentColor : '#6e657c';
        ctx.font = `bold 12px ${GameConfig.FONTS.UI}`;
        ctx.textAlign = 'center';
        ctx.fillText(isSelected ? '◆ 已选 ◆' : '切换', Math.round(rect.x + rect.w / 2), rect.y + 80 + dy);
    });

    const btn = layoutMap.confirmBtn;
    const confirmButton = new ButtonComponent({
        x: btn.x,
        y: btn.y,
        width: btn.w,
        height: btn.h,
        label: `盖印入画 · 选定${classData.name}`,
        subLabel: '执三枚气运骨骰，闯十二重诡事画卷',
        enabled: true,
        primary: true,
        variant: 'cinnabar',
        fontSize: 28
    });
    confirmButton.draw(ctx);
}

/**
 * 3. 画境古祠休整与参悟升级弹窗 (Between Levels Modal)
 */
export function drawBetweenLevelsModal(renderer, panels) {
    const ctx = renderer.ctx;
    const width = GameConfig.DESIGN_WIDTH;
    const height = GameConfig.DESIGN_HEIGHT;
    const state = renderer.state;
    const p = state.player;

    ctx.fillStyle = 'rgba(8, 6, 14, 0.82)';
    ctx.fillRect(0, 0, width, height);

    const pRect = panels.panel;
    drawPixelPlaque(ctx, pRect.x, pRect.y, pRect.w, pRect.h, {
        bg: '#1a1524',
        border: GameConfig.COLORS.PRIMARY,
        innerBorder: GameConfig.COLORS.UI_BORDER_SUB,
        cut: 10,
        borderWidth: 3,
        shadowOffset: 8
    });

    const shrineImg = renderer.imageLoader ? renderer.imageLoader.getSingleImage('banner_shrine') : null;
    const bannerX = pRect.x + 18;
    const bannerY = pRect.y + 58;
    const bannerW = pRect.w - 36;
    const bannerH = 216;

    if (shrineImg) {
        ctx.drawImage(shrineImg, bannerX, bannerY, bannerW, bannerH);
        ctx.strokeStyle = GameConfig.COLORS.UI_BORDER_SUB;
        ctx.lineWidth = 2;
        ctx.strokeRect(bannerX, bannerY, bannerW, bannerH);
    }

    ctx.fillStyle = GameConfig.COLORS.PRIMARY;
    ctx.font = `bold 28px ${GameConfig.FONTS.TITLE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const title = state.ui.upgradeMode ? GameConfig.TEXT.UPGRADE_TITLE : `第 ${state.levelIndex} 层告捷 · 画境古祠休整`;
    ctx.fillText(title, Math.round(pRect.x + pRect.w / 2), pRect.y + 32);

    const nextLvl = LevelData[state.levelIndex] || null;
    const infoY = bannerY + bannerH + 14;
    drawPixelPlaque(ctx, bannerX, infoY, bannerW, 110, {
        bg: '#231d31',
        border: nextLvl && nextLvl.isBoss ? GameConfig.COLORS.CINNABAR_LIGHT : GameConfig.COLORS.UI_BORDER_SUB,
        innerBorder: null,
        cut: 6,
        borderWidth: 2,
        shadowOffset: 2,
        cornerStuds: false
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 19px ${GameConfig.FONTS.TITLE}`;
    ctx.fillStyle = nextLvl && nextLvl.isBoss ? GameConfig.COLORS.CINNABAR_LIGHT : GameConfig.COLORS.ACTIVE;
    if (nextLvl) {
        const monsterSummary = summarizeMonsters(nextLvl.monsters);
        ctx.fillText(
            `下一卷预告：第 ${nextLvl.id} 层【${nextLvl.name}】${nextLvl.isBoss ? ' · 首领镇守！' : ''}`,
            bannerX + 16,
            infoY + 26
        );
        ctx.font = `16px ${GameConfig.FONTS.UI}`;
        ctx.fillStyle = GameConfig.COLORS.TEXT;
        ctx.fillText(`敌情侦察：${monsterSummary}`, bannerX + 16, infoY + 58);
    }

    ctx.font = `bold 15px ${GameConfig.FONTS.UI}`;
    ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
    ctx.fillText(
        `当前自身：道行 ${p.hp}/${p.maxHp} ｜ 基础 轻功${p.baseSpeed} · 降伏${p.baseAttack} · 护体${p.baseDefense} · 射程${p.baseRange}`,
        bannerX + 16,
        infoY + 88
    );

    if (state.ui.upgradeMode) {
        const opts = panels.upgradeOptions;
        const btns = [
            { rect: opts.speed, label: `轻功 +1  (${p.baseSpeed} → ${p.baseSpeed + 1})`, sub: '每回保底移速提升' },
            { rect: opts.attack, label: `降伏 +1  (${p.baseAttack} → ${p.baseAttack + 1})`, sub: '击穿重甲高防强敌' },
            { rect: opts.defense, label: `护体 +1  (${p.baseDefense} → ${p.baseDefense + 1})`, sub: '抵御群妖合击整除' },
            { rect: opts.range, label: `射程 +1  (${p.baseRange} → ${p.baseRange + 1})`, sub: '先手隔空诛灭妖邪' }
        ];
        btns.forEach(b => {
            const comp = new ButtonComponent({
                x: b.rect.x,
                y: b.rect.y,
                width: b.rect.w,
                height: b.rect.h,
                label: b.label,
                subLabel: b.sub,
                enabled: true,
                primary: false,
                fontSize: 22
            });
            comp.draw(ctx);
        });

        if (panels.backToChoice) {
            const backComp = new ButtonComponent({
                x: panels.backToChoice.x,
                y: panels.backToChoice.y,
                width: panels.backToChoice.w,
                height: panels.backToChoice.h,
                label: '← 返回重选（改选灵葫回春）',
                enabled: true,
                primary: false,
                fontSize: 18
            });
            backComp.draw(ctx);
        }
    } else {
        const missingHp = p.maxHp - p.hp;
        const healBtn = new ButtonComponent({
            x: panels.heal.x,
            y: panels.heal.y,
            width: panels.heal.w,
            height: panels.heal.h,
            label: '灵葫回春',
            subLabel: missingHp > 0 ? `恢复 ${missingHp} 点道行至满值 (${p.maxHp}/${p.maxHp})` : '道行已满（推荐参悟古碑）',
            enabled: true,
            primary: p.hp <= 3,
            fontSize: 26
        });
        healBtn.draw(ctx);

        const growthBtn = new ButtonComponent({
            x: panels.growth.x,
            y: panels.growth.y,
            width: panels.growth.w,
            height: panels.growth.h,
            label: '参悟古碑',
            subLabel: '四维基础属性任选 +1',
            enabled: true,
            primary: p.hp > 3,
            fontSize: 26
        });
        growthBtn.draw(ctx);
    }
}

function summarizeMonsters(monsters = []) {
    const counts = new Map();
    monsters.forEach(m => {
        const key = m.type;
        if (!counts.has(key)) {
            counts.set(key, { name: m.name, count: 0, hp: m.hp, atk: m.attack, def: m.defense, rng: m.range });
        }
        counts.get(key).count++;
    });
    return Array.from(counts.values())
        .map(item => `${item.name}×${item.count} (血${item.hp}/攻${item.atk}/防${item.def}/程${item.rng})`)
        .join('，');
}

/**
 * 4. 胜负终局结算弹窗 (Victory & Game Over Modals)
 */
export function drawEndGameModal(renderer, endLayout, isVictory = false) {
    const ctx = renderer.ctx;
    const width = GameConfig.DESIGN_WIDTH;
    const height = GameConfig.DESIGN_HEIGHT;
    const state = renderer.state;
    const p = state.player;
    const stats = state.stats || {};
    const className = (p.class && ClassData[p.class]) ? ClassData[p.class].name : '侠客';

    ctx.fillStyle = isVictory ? 'rgba(14, 11, 18, 0.86)' : 'rgba(8, 5, 10, 0.88)';
    ctx.fillRect(0, 0, width, height);

    if (isVictory) {
        const now = Date.now() / 1000;
        for (let i = 0; i < 24; i++) {
            const px = Math.round((i * 97 + Math.sin(now * 1.4 + i) * 45) % width);
            const py = Math.round((now * (45 + (i % 4) * 15) + i * 83) % height);
            ctx.fillStyle = i % 3 === 0 ? '#ff6f61' : '#ffe082';
            ctx.fillRect(px, py, 6, 6);
        }
    }

    const pRect = endLayout.panel;
    drawPixelPlaque(ctx, pRect.x, pRect.y, pRect.w, pRect.h, {
        bg: '#191423',
        border: isVictory ? GameConfig.COLORS.ACTIVE : GameConfig.COLORS.CINNABAR_LIGHT,
        innerBorder: GameConfig.COLORS.UI_BORDER_SUB,
        cut: 10,
        borderWidth: 3,
        shadowOffset: 8
    });

    drawCinnabarSeal(
        ctx,
        pRect.x + 24,
        pRect.y + 18,
        46,
        isVictory ? '捷' : '殁',
        isVictory ? '#c93b2b' : '#4a2328'
    );

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 38px ${GameConfig.FONTS.TITLE}`;
    ctx.fillStyle = isVictory ? GameConfig.COLORS.ACTIVE : GameConfig.COLORS.CINNABAR_LIGHT;
    ctx.fillText(isVictory ? '破 画 而 出 · 大 捷' : '魂 困 画 中 · 败 北', Math.round(pRect.x + pRect.w / 2) + 14, pRect.y + 42);

    const imgKey = isVictory ? 'banner_victory' : 'banner_gameover';
    const bannerImg = renderer.imageLoader ? renderer.imageLoader.getSingleImage(imgKey) : null;
    const bx = pRect.x + 20;
    const by = pRect.y + 78;
    const bw = pRect.w - 40;
    const bh = 250;
    if (bannerImg) {
        ctx.drawImage(bannerImg, bx, by, bw, bh);
        ctx.strokeStyle = isVictory ? GameConfig.COLORS.PRIMARY : '#6d3030';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, bh);
    }

    ctx.font = `19px ${GameConfig.FONTS.SERIF}`;
    ctx.fillStyle = GameConfig.COLORS.PARCHMENT;
    const epilogue = isVictory
        ? `【${className}】勘破十二重丹青迷障，朱印碎裂，终见天日！`
        : `【${className}】力战至第 ${state.levelIndex} 层【${state.levelName}】，灯灭墨凝……`;
    ctx.fillText(epilogue, Math.round(pRect.x + pRect.w / 2), by + bh + 32);

    const gridY = by + bh + 64;
    const statCards = [
        { label: isVictory ? '勘破画卷' : '止步画卷', val: `第 ${state.levelIndex} / 12 层` },
        { label: '历经回合', val: `${stats.turnsTaken || 1} 回合` },
        { label: '诛灭妖邪', val: `${stats.monstersSlain || 0} 尊` },
        { label: '护体化伤', val: `${stats.totalDamageBlocked || 0} 点` }
    ];
    const cw = Math.floor((bw - 18) / 2);
    const ch = 64;
    statCards.forEach((sc, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = bx + col * (cw + 18);
        const cy = gridY + row * (ch + 14);
        ctx.fillStyle = '#241d33';
        ctx.fillRect(cx, cy, cw, ch);
        ctx.strokeStyle = GameConfig.COLORS.UI_BORDER_SUB;
        ctx.lineWidth = 2;
        ctx.strokeRect(cx, cy, cw, ch);

        ctx.textAlign = 'left';
        ctx.font = `16px ${GameConfig.FONTS.UI}`;
        ctx.fillStyle = GameConfig.COLORS.TEXT_DIM;
        ctx.fillText(sc.label, cx + 16, cy + 32);

        ctx.textAlign = 'right';
        ctx.font = `bold 22px ${GameConfig.FONTS.NUM}`;
        ctx.fillStyle = GameConfig.COLORS.ACTIVE;
        ctx.fillText(sc.val, cx + cw - 16, cy + 33);
    });

    const retryBtn = new ButtonComponent({
        x: endLayout.retryBtn.x,
        y: endLayout.retryBtn.y,
        width: endLayout.retryBtn.w,
        height: endLayout.retryBtn.h,
        label: isVictory ? '再入画境' : '重整旗鼓',
        subLabel: `以【${className}】重新挑战`,
        enabled: true,
        primary: true,
        variant: isVictory ? null : 'cinnabar',
        fontSize: 26
    });
    retryBtn.draw(ctx);

    const menuBtn = new ButtonComponent({
        x: endLayout.menuBtn.x,
        y: endLayout.menuBtn.y,
        width: endLayout.menuBtn.w,
        height: endLayout.menuBtn.h,
        label: '另择门派',
        subLabel: '返回门派名录',
        enabled: true,
        primary: false,
        fontSize: 26
    });
    menuBtn.draw(ctx);
}

/**
 * 5. 破阵法则与百鬼图鉴弹窗 (Help & Bestiary Modal)
 */
export function drawHelpModal(renderer, helpLayout) {
    if (!helpLayout) return;
    const ctx = renderer.ctx;
    const w = GameConfig.DESIGN_WIDTH;
    const h = GameConfig.DESIGN_HEIGHT;
    const tab = renderer.state.ui.helpTab || 'rules';

    ctx.fillStyle = 'rgba(8, 6, 14, 0.86)';
    ctx.fillRect(0, 0, w, h);

    const pRect = helpLayout.panel;
    drawPixelPlaque(ctx, pRect.x, pRect.y, pRect.w, pRect.h, {
        bg: '#1b1626',
        border: GameConfig.COLORS.PRIMARY,
        innerBorder: GameConfig.COLORS.UI_BORDER_SUB,
        cut: 10,
        borderWidth: 3,
        shadowOffset: 8
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 32px ${GameConfig.FONTS.TITLE}`;
    ctx.fillStyle = GameConfig.COLORS.PRIMARY;
    ctx.fillText('画 中 诡 事 录 · 秘 典', Math.round(pRect.x + pRect.w / 2), pRect.y + 38);

    const rulesTabBtn = new ButtonComponent({
        x: helpLayout.rulesTab.x,
        y: helpLayout.rulesTab.y,
        width: helpLayout.rulesTab.w,
        height: helpLayout.rulesTab.h,
        label: '破阵法则',
        enabled: true,
        primary: tab === 'rules',
        fontSize: 22
    });
    rulesTabBtn.draw(ctx);

    const bestiaryTabBtn = new ButtonComponent({
        x: helpLayout.bestiaryTab.x,
        y: helpLayout.bestiaryTab.y,
        width: helpLayout.bestiaryTab.w,
        height: helpLayout.bestiaryTab.h,
        label: '百鬼图鉴',
        enabled: true,
        primary: tab === 'bestiary',
        fontSize: 22
    });
    bestiaryTabBtn.draw(ctx);

    const contentX = pRect.x + 28;
    let curY = pRect.y + 150;
    const contentW = pRect.w - 56;

    if (tab === 'rules') {
        const sections = [
            {
                tag: '壹 · 气运配骰',
                color: GameConfig.COLORS.ACTIVE,
                body: '每回合投掷 3 颗气运骰，分别置入【轻功】【降伏】【护体】槽（茅山道士可每层一次将骰子置入【射程】槽）。总属性 = 门派基础值 + 骰子点数。可拖拽、点击互换，或点【一键配骰】取推荐。再点可试另一配法、换回推荐，确认后才行动。'
            },
            {
                tag: '贰 · 轻功走位',
                color: GameConfig.COLORS.FOOTWORK,
                body: '破阵阶段可自由移动与出招：上下左右【直行消耗 2 点轻功】，斜向【对角消耗 3 点轻功】。点击任意高亮可达格即可自动寻路前往；石壁与存活妖物不可穿过。'
            },
            {
                tag: '叁 · 降伏诛邪',
                color: GameConfig.COLORS.ATTACK,
                body: '目标妖物处于【射程】内且无石壁遮挡视线，点击妖物即可出招：每次消耗等同该妖物【防御值】的降伏点数，造成 1 点伤害；点数充足可连续斩击！'
            },
            {
                tag: '肆 · 护体抗袭与破卷',
                color: GameConfig.COLORS.DEFENSE,
                body: '回合结束群妖先移至最远可击处再合击：受到伤害 = 向下取整（命中妖物总攻击 ÷ 我方护体）。护体高于总攻即可【金钟免伤】！诛灭群妖后踏上楼梯出口即可破入下一卷。'
            }
        ];

        sections.forEach(sec => {
            ctx.fillStyle = '#241e33';
            ctx.fillRect(contentX, curY, contentW, 160);
            ctx.strokeStyle = sec.color;
            ctx.lineWidth = 2;
            ctx.strokeRect(contentX, curY, contentW, 160);

            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.font = `bold 21px ${GameConfig.FONTS.TITLE}`;
            ctx.fillStyle = sec.color;
            ctx.fillText(sec.tag, contentX + 16, curY + 26);

            ctx.textBaseline = 'top';
            ctx.font = `17px ${GameConfig.FONTS.UI}`;
            ctx.fillStyle = GameConfig.COLORS.TEXT;
            drawWrappedText(ctx, sec.body, contentX + 16, curY + 50, contentW - 32, 25);

            curY += 174;
        });
    } else {
        const monsterKeys = ['giantScorpion', 'flyingHead', 'mandrill', 'dragon'];
        monsterKeys.forEach((mKey, idx) => {
            const m = MonsterData[mKey];
            const cardH = 160;
            ctx.fillStyle = '#241e33';
            ctx.fillRect(contentX, curY, contentW, cardH);
            ctx.strokeStyle = m.isBoss ? GameConfig.COLORS.CINNABAR_LIGHT : GameConfig.COLORS.UI_BORDER_SUB;
            ctx.lineWidth = 2;
            ctx.strokeRect(contentX, curY, contentW, cardH);

            const spriteId = MONSTER_SPRITE_MAP[mKey];
            const spriteMap = renderer.state.spriteAnimationManager
                ? renderer.state.spriteAnimationManager.spriteCache.get(spriteId)
                : null;
            const idleFrames = spriteMap ? spriteMap.get('idle') : null;
            if (idleFrames && idleFrames.length > 0) {
                const frameIdx = Math.floor(Date.now() / 200 + idx) % idleFrames.length;
                ctx.drawImage(idleFrames[frameIdx], contentX + 14, curY + 26, 106, 106);
            }

            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.font = `bold 23px ${GameConfig.FONTS.TITLE}`;
            ctx.fillStyle = m.isBoss ? GameConfig.COLORS.CINNABAR_LIGHT : GameConfig.COLORS.PRIMARY;
            ctx.fillText(`${m.name} · ${m.title || ''}`, contentX + 132, curY + 30);

            ctx.font = `bold 16px ${GameConfig.FONTS.NUM}`;
            ctx.fillStyle = GameConfig.COLORS.TEXT;
            ctx.fillText(
                `血:${m.hp}  攻:${m.attack}  防(破甲消耗):${m.defense}  速:${m.speed}  程:${m.range}`,
                contentX + 132,
                curY + 66
            );

            ctx.textBaseline = 'top';
            ctx.font = `16px ${GameConfig.FONTS.UI}`;
            ctx.fillStyle = GameConfig.COLORS.PARCHMENT;
            drawWrappedText(ctx, `应对：${m.trait || ''}`, contentX + 132, curY + 94, contentW - 148, 24);

            curY += cardH + 14;
        });
    }

    const closeBtn = new ButtonComponent({
        x: helpLayout.closeBtn.x,
        y: helpLayout.closeBtn.y,
        width: helpLayout.closeBtn.w,
        height: helpLayout.closeBtn.h,
        label: '合上秘典 · 继续破阵',
        enabled: true,
        primary: true,
        fontSize: 24
    });
    closeBtn.draw(ctx);
}

/**
 * 6. 章节入场展卷横幅 (Chapter Unfurl Banner)
 */
export function drawChapterUnfurlBanner(renderer) {
    const until = renderer.state.ui ? renderer.state.ui.chapterBannerUntil : 0;
    const now = Date.now();
    if (!until || now >= until) return;

    const remaining = until - now;
    const total = 1800;
    const elapsed = total - remaining;

    let alpha = 1;
    let expand = 1;
    if (elapsed < 260) {
        expand = elapsed / 260;
        alpha = expand;
    } else if (remaining < 360) {
        alpha = remaining / 360;
    }

    const ctx = renderer.ctx;
    const cx = Math.round(GameConfig.DESIGN_WIDTH / 2);
    const cy = 470;
    const fullW = 580;
    const curW = Math.max(80, Math.round(fullW * expand));
    const h = 112;
    const rx = Math.round(cx - curW / 2);
    const ry = Math.round(cy - h / 2);

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

    ctx.fillStyle = 'rgba(22, 17, 30, 0.94)';
    ctx.fillRect(rx, ry, curW, h);
    ctx.strokeStyle = GameConfig.COLORS.PRIMARY;
    ctx.lineWidth = 3;
    ctx.strokeRect(rx, ry, curW, h);

    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(rx - 12, ry - 10, 14, h + 20);
    ctx.fillRect(rx + curW - 2, ry - 10, 14, h + 20);
    ctx.fillStyle = GameConfig.COLORS.PRIMARY;
    ctx.fillRect(rx - 10, ry - 14, 10, 6);
    ctx.fillRect(rx + curW, ry - 14, 10, 6);
    ctx.fillRect(rx - 10, ry + h + 8, 10, 6);
    ctx.fillRect(rx + curW, ry + h + 8, 10, 6);

    if (expand > 0.55) {
        const actIdx = Math.min(3, Math.floor((renderer.state.levelIndex - 1) / 3));
        const act = GameConfig.ACTS[actIdx];

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `bold 15px ${GameConfig.FONTS.UI}`;
        ctx.fillStyle = act.borderAccent;
        ctx.fillText(act.name, cx, cy - 28);

        ctx.font = `bold 34px ${GameConfig.FONTS.TITLE}`;
        ctx.fillStyle = GameConfig.COLORS.TEXT;
        ctx.fillText(`第 ${renderer.state.levelIndex} 层 · ${renderer.state.levelName}`, cx, cy + 4);

        ctx.font = `16px ${GameConfig.FONTS.SERIF}`;
        ctx.fillStyle = GameConfig.COLORS.PARCHMENT_DARK;
        ctx.fillText(renderer.state.levelSubtitle || '', cx, cy + 36);
    }

    ctx.restore();
}
