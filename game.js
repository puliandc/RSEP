import Main from './js/main.js';

// 全局错误捕获逻辑 (微信小游戏)
if (typeof wx !== 'undefined' && typeof wx.onError === 'function') {
    wx.onError(function (res) {
        console.error('【捕获到全局错误】', res);
        wx.showModal({
            title: '运行时错误',
            content: (res.message || res.stack || JSON.stringify(res)).slice(0, 500),
            showCancel: false,
            confirmText: '确定'
        });
    });
}

new Main();
