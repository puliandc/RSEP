import Main from './js/main.js';
import * as rewardSettings from './wechat-reward.js';

// 全局错误捕获逻辑 (微信小游戏)
if (typeof wx !== 'undefined' && typeof wx.onError === 'function') {
    wx.onError(function () {
        console.error('[RSEP] 游戏运行异常');
        if (typeof wx.showModal !== 'function') return;
        wx.showModal({
            title: '运行时错误',
            content: '请重新打开小游戏。如有已保存的画卷，可从本层开头重试。',
            showCancel: false,
            confirmText: '确定'
        });
    });
}

new Main({
    rewardedVideoAdUnitId: rewardSettings.rewardedVideoAdUnitId,
    reviewRewards: rewardSettings.reviewRewards === true
});
