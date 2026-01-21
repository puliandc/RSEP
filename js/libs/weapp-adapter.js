/**
 * Weapp Adapter for WeChat Mini Game (Minimal Shim)
 */
const canvas = wx.createCanvas();

// Global shims
if (typeof window === 'undefined') {
    // @ts-ignore
    GameGlobal.window = GameGlobal;
    GameGlobal.canvas = canvas;
    // @ts-ignore
    GameGlobal.document = {
        createElement: (type) => {
            if (type === 'canvas') return wx.createCanvas();
            return {};
        },
        body: {},
        addEventListener: () => { },
        removeEventListener: () => { }
    };
    GameGlobal.innerWidth = canvas.width;
    GameGlobal.innerHeight = canvas.height;
    GameGlobal.devicePixelRatio = wx.getSystemInfoSync().pixelRatio;

    // Polyfill requestAnimationFrame
    GameGlobal.requestAnimationFrame = (cb) => {
        return canvas.requestAnimationFrame(cb);
    };
    GameGlobal.cancelAnimationFrame = (id) => {
        return canvas.cancelAnimationFrame(id);
    };
}

// Add basic event listener support to canvas if needed
if (!canvas.addEventListener) {
    canvas.addEventListener = wx.onTouchStart ? (type, cb) => {
        if (type === 'touchstart') wx.onTouchStart(cb);
        if (type === 'touchmove') wx.onTouchMove(cb);
        if (type === 'touchend') wx.onTouchEnd(cb);
    } : () => { };
}
