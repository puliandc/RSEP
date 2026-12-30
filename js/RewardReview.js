// 仅供本机验收。没有网络、持久化或事件日志，不接触广告位和用户标识。
export const rewardRows = [
    ['offers', '可观看的确认页'], ['declined', '确认前返回'], ['confirmed', '确认观看'],
    ['cancelled', '取消或未看完'], ['unavailable', '加载或播放失败'], ['blocked', '存档核对拦截'],
    ['completed', '完整观看回调'], ['expired', '过期或无法发放'], ['granted', '奖励已到账'],
    ['saved', '已保存奖励回合'], ['acted', '用该回合拔剑']
];

function empty() {
    const totals = {};
    for (const [key] of rewardRows) totals[key] = 0;
    return totals;
}

export class RewardReview {
    constructor(simulated) {
        this.simulated = simulated;
        this.reroll = empty();
        this.revive = empty();
        this.dialogs = new WeakSet();
        this.unwritten = new WeakSet();
        this.rerolled = new WeakSet();
        this.revived = new WeakMap();
    }

    offer(state, dialog) {
        const eligible = dialog.kind === 'revive' ? state.canRevive : dialog.kind === 'reroll' && state.canReroll;
        if (!eligible || dialog.advice?.hopeless) return;
        this.dialogs.add(dialog);
        this[dialog.kind].offers++;
    }

    leave(dialog, confirmed) {
        if (!this.dialogs.delete(dialog)) return;
        this[dialog.kind][confirmed ? 'confirmed' : 'declined']++;
    }

    result(kind, status, expired) {
        const row = this[kind];
        row[status]++;
        if (expired && status === 'completed') row.expired++;
    }

    granted({ checkpoint, stats }) {
        const turn = checkpoint.rewardTurn;
        this[turn.kind].granted++;
        if (!this.simulated) this.unwritten.add(turn);
        // 复活给的是这一轮行动机会，换骰仍然有效。重投给的是这一手骰，换掉就不计。
        if (turn.kind === 'revive') this.revived.set(stats, stats.turnsTaken);
        else this.rerolled.add(turn);
    }

    saved(turn) {
        if (this.unwritten.delete(turn)) this[turn.kind].saved++;
    }

    acted({ checkpoint, stats }) {
        const turn = checkpoint?.rewardTurn;
        if (this.rerolled.delete(turn) && !turn.afterSkill) this.reroll.acted++;
        if (this.revived.get(stats) === stats.turnsTaken && this.revived.delete(stats)) this.revive.acted++;
    }
}
