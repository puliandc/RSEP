import { defeatPlaying } from './Defeat.js';

// 等待玩家思考时，保留棋盘呼吸和环境动效。仅跳过绘制，不改回合、音乐或触摸时钟。
const IDLE_INTERVAL = 48; // 约 20 Hz，允许 60 Hz 下三帧间有 1–2ms 抖动
const WAKE_MS = 320;

function inMotion(game, now) {
    const { gameState: state, renderer } = game;
    const { ui, phase } = state;
    if (game.inputManager?.activeTouch || ui.isSliding || ui.draggingDiceId != null) return true;
    // 画册独占全屏，底层转场和浮字在合卷前都不会推进。
    if (ui.dialog?.kind === 'album' || ui.dialog?.kind === 'readings' || ui.dialog?.kind === 'schoolBook') return false;
    if (renderer.fadeState === 'in' || renderer.fadeState === 'out') return true;
    if (state.toastManager?.activeToast && !['game_over', 'victory', 'riddle_win', 'riddle_lost', 'school_win', 'school_lost'].includes(phase)) return true;
    if (ui.dialog || ui.showHelpModal) return false;
    return defeatPlaying(state, now) || phase === 'class_selection' || phase === 'rolling' || phase === 'monster_move'
        || state.travelling || state.player.isMoving || ui.screenShakeUntil > now
        || ui.chapterBannerUntil > now || state.animationManager?.animations?.length > 0;
}

export class FramePacer {
    wake(now = Date.now()) {
        this.awakeUntil = now + WAKE_MS;
    }

    shouldDraw(game, now = Date.now()) {
        const { phase, ui } = game.gameState;
        const help = ui.showHelpModal && ui.helpTab;
        const revision = game.imageLoader?.revision;
        if (this.phase !== phase || this.dialog !== ui.dialog || this.help !== help
            || this.revision !== revision || now < this.lastDrawAt || inMotion(game, now)) {
            this.wake(now);
        }
        if (now > this.awakeUntil && now - this.lastDrawAt < IDLE_INTERVAL) return false;
        this.phase = phase;
        this.dialog = ui.dialog;
        this.help = help;
        this.revision = revision;
        this.lastDrawAt = now;
        return true;
    }
}
