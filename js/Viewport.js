import { GameConfig } from './GameConfig.js';

const MENU_FALLBACK_HEIGHT = 36;
const MENU_CLEARANCE = 4;

function readInfo(api, method) {
    try {
        return api?.[method]?.() || {};
    } catch {
        return {};
    }
}

function positive(value) {
    return Number.isFinite(value) && value > 0;
}

function usableInterval(start, end, length, origin, limit) {
    const lower = Number.isFinite(start) ? start : origin;
    const upper = positive(end) ? end : positive(length) ? lower + length : origin + limit;
    const a = Math.max(0, lower - origin);
    const b = Math.min(limit, upper - origin);
    return b - a >= 1 ? [a, b] : [0, limit];
}

function safePlayArea(info, menu, width, height) {
    const area = info.safeArea || {};
    // 安全区和胶囊以屏幕为原点，绘制和触摸均以窗口为原点。
    const screenTop = positive(info.screenTop) ? info.screenTop : 0;
    const [left, right] = usableInterval(area.left, area.right, area.width, 0, width);
    const [safeTop, bottom] = usableInterval(area.top, area.bottom, area.height, screenTop, height);
    const status = positive(info.statusBarHeight) ? info.statusBarHeight - screenTop : 0;
    const inset = positive(status) && status < bottom ? Math.max(safeTop, status) : safeTop;
    const menuBottom = positive(menu.bottom) ? menu.bottom - screenTop : 0;
    const validMenu = positive(menuBottom) && menuBottom < height / 2 &&
        (menu.top == null || menu.top < menu.bottom);
    const header = validMenu ? Math.max(inset, menuBottom) : inset + MENU_FALLBACK_HEIGHT;
    const top = header + MENU_CLEARANCE < bottom ? header + MENU_CLEARANCE : inset;
    return { left, top, width: right - left, height: bottom - top };
}

export function readWeChatWindow(api, canvas = {}) {
    const current = readInfo(api, 'getWindowInfo');
    const hasWindow = info => positive(info.windowWidth) && positive(info.windowHeight);
    const legacy = hasWindow(current) && positive(current.pixelRatio)
        ? {} : readInfo(api, 'getSystemInfoSync');
    const sources = [current, legacy];
    const windowInfo = sources.find(hasWindow);
    const screenInfo = sources.find(info => positive(info.screenWidth) && positive(info.screenHeight));
    const info = windowInfo || screenInfo || current;
    const dpr = [info.pixelRatio, current.pixelRatio, legacy.pixelRatio, canvas.devicePixelRatio].find(positive) || 1;
    // 尺寸查询失败时优先沿用上次的逻辑尺寸，避免重复把物理尺寸乘上 DPR。
    const logicalWidth = windowInfo?.windowWidth || screenInfo?.screenWidth ||
        [canvas.logicalWidth, canvas.width].find(positive) || GameConfig.DESIGN_WIDTH;
    const logicalHeight = windowInfo?.windowHeight || screenInfo?.screenHeight ||
        [canvas.logicalHeight, canvas.height].find(positive) || GameConfig.DESIGN_HEIGHT;
    const menu = readInfo(api, 'getMenuButtonBoundingClientRect');
    const playArea = safePlayArea(info, menu, logicalWidth, logicalHeight);
    return { logicalWidth, logicalHeight, dpr, playArea };
}

export function fitViewport(size) {
    const { DESIGN_WIDTH, DESIGN_HEIGHT } = GameConfig;
    const left = Number.isFinite(size.left) ? size.left : 0;
    const top = Number.isFinite(size.top) ? size.top : 0;
    // 安全区可能含小数。边界向内取整，等比居中后完整保留棋盘和按钮。
    const x = Math.ceil(left);
    const y = Math.ceil(top);
    const width = Math.max(1, Math.floor(left + size.width) - x);
    const height = Math.max(1, Math.floor(top + size.height) - y);
    const scale = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
    return {
        scale,
        offsetX: x + Math.round((width - DESIGN_WIDTH * scale) / 2),
        offsetY: y + Math.round((height - DESIGN_HEIGHT * scale) / 2)
    };
}

export function toVirtual(viewport, screenX, screenY) {
    return {
        x: (screenX - viewport.offsetX) / viewport.scale,
        y: (screenY - viewport.offsetY) / viewport.scale
    };
}
