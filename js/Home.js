export default class Home {
    constructor() {
        const isWeChatGame = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';

        const canvasFromGlobal = (typeof globalThis !== 'undefined' && globalThis.canvas) ? globalThis.canvas : null;
        const canvasFromGameGlobal = (typeof GameGlobal !== 'undefined' && GameGlobal.canvas) ? GameGlobal.canvas : null;

        let canvasSource = 'unknown';
        let canvas = null;

        if (isWeChatGame) {
            canvas = canvasFromGameGlobal || canvasFromGlobal || wx.createCanvas();
            canvasSource = canvasFromGameGlobal ? 'GameGlobal.canvas' : (canvasFromGlobal ? 'globalThis.canvas' : 'wx.createCanvas');
        } else {
            canvas = this.ensureBrowserCanvas();
            canvasSource = 'document';
        }

        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.canvasSource = canvasSource;

        this.lastTouch = null;
        this.startTs = Date.now();

        this.resize();
        this.bindInput();

        this._boundLoop = this.loop.bind(this);
        this._raf = this.resolveRequestAnimationFrame();

        console.log(`[Home] env=${isWeChatGame ? 'wechat' : 'browser'} canvas=${this.canvasSource} size=${this.canvas.width}x${this.canvas.height}`);

        this.loop();
    }

    ensureBrowserCanvas() {
        const existing = document.getElementById('gameCanvas');
        if (existing) return existing;

        const c = document.createElement('canvas');
        c.id = 'gameCanvas';
        document.body.appendChild(c);
        return c;
    }

    resize() {
        const isWeChatGame = typeof wx !== 'undefined' && typeof wx.getSystemInfoSync === 'function';
        if (isWeChatGame) {
            const sysInfo = wx.getSystemInfoSync();
            const dpr = typeof sysInfo.pixelRatio === 'number' && sysInfo.pixelRatio > 0 ? sysInfo.pixelRatio : 1;

            this.canvas.width = Math.floor(sysInfo.windowWidth * dpr);
            this.canvas.height = Math.floor(sysInfo.windowHeight * dpr);

            if (this.ctx && typeof this.ctx.setTransform === 'function') {
                this.ctx.setTransform(1, 0, 0, 1, 0, 0);
                this.ctx.scale(dpr, dpr);
            }

            this.logicalWidth = sysInfo.windowWidth;
            this.logicalHeight = sysInfo.windowHeight;
            this.dpr = dpr;
            return;
        }

        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.logicalWidth = this.canvas.width;
        this.logicalHeight = this.canvas.height;
        this.dpr = 1;
    }

    resolveRequestAnimationFrame() {
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            return window.requestAnimationFrame.bind(window);
        }

        if (this.canvas && typeof this.canvas.requestAnimationFrame === 'function') {
            return this.canvas.requestAnimationFrame.bind(this.canvas);
        }

        return (cb) => setTimeout(cb, 16);
    }

    bindInput() {
        const addListener = this.canvas && typeof this.canvas.addEventListener === 'function'
            ? this.canvas.addEventListener.bind(this.canvas)
            : null;

        if (addListener) {
            addListener('touchstart', (e) => this.onTouch(e));
            addListener('mousedown', (e) => this.onMouse(e));
        }

        if (typeof wx !== 'undefined' && typeof wx.onTouchStart === 'function') {
            wx.onTouchStart((e) => this.onTouch(e));
        }

        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('resize', () => this.resize());
        }
    }

    extractPoint(e) {
        const t = e && e.touches && e.touches[0] ? e.touches[0] : null;
        const p = t || e;
        if (!p) return null;

        const x = typeof p.clientX === 'number' ? p.clientX : p.x;
        const y = typeof p.clientY === 'number' ? p.clientY : p.y;
        if (typeof x !== 'number' || typeof y !== 'number') return null;

        return { x, y };
    }

    onTouch(e) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        const pt = this.extractPoint(e);
        if (!pt) return;
        this.lastTouch = { ...pt, ts: Date.now(), type: 'touch' };
    }

    onMouse(e) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        const pt = this.extractPoint(e);
        if (!pt) return;
        this.lastTouch = { ...pt, ts: Date.now(), type: 'mouse' };
    }

    loop() {
        this.render();
        this._raf(this._boundLoop);
    }

    render() {
        const w = this.logicalWidth || this.canvas.width;
        const h = this.logicalHeight || this.canvas.height;
        const ctx = this.ctx;

        ctx.clearRect(0, 0, w, h);

        ctx.fillStyle = '#0b1020';
        ctx.fillRect(0, 0, w, h);

        const t = (Date.now() - this.startTs) / 1000;
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
        const r = 40 + pulse * 18;

        const cx = Math.floor(w / 2);
        const cy = Math.floor(h / 2) - 40;

        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(46, 204, 113, ${0.25 + pulse * 0.35})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#2ecc71';
        ctx.fill();

        ctx.fillStyle = '#e7ecff';
        ctx.font = 'bold 26px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('Home Test', cx, 40);

        ctx.font = '14px Arial';
        ctx.fillStyle = '#a8b3d9';
        ctx.fillText('If you can see this, canvas is visible.', cx, 72);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#e7ecff';
        ctx.font = '14px Arial';
        ctx.fillText(`w=${w} h=${h}`, 16, h - 60);

        if (this.lastTouch) {
            const ageMs = Date.now() - this.lastTouch.ts;
            ctx.fillText(`last ${this.lastTouch.type}: (${Math.round(this.lastTouch.x)}, ${Math.round(this.lastTouch.y)}) ${ageMs}ms ago`, 16, h - 40);

            ctx.beginPath();
            ctx.arc(this.lastTouch.x, this.lastTouch.y, 10, 0, Math.PI * 2);
            ctx.strokeStyle = '#f39c12';
            ctx.lineWidth = 3;
            ctx.stroke();
        } else {
            ctx.fillStyle = '#a8b3d9';
            ctx.fillText('Tap/click to show coordinates', 16, h - 40);
        }
    }
}
