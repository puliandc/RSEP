export const DEFEAT_MS = 1500;

export function mainRun(state) {
    return !state.fixedBattle && !state.archive && !state.caseId;
}

export function isMainDefeat(state) {
    return state.phase === 'game_over' && mainRun(state);
}

// 已保存的战败局没有演出起点，恢复后直接显示选择。
export function defeatPlaying(state, now = Date.now()) {
    const start = state.ui?.defeatAt;
    return isMainDefeat(state) && Number.isFinite(start) && now >= start && now - start < DEFEAT_MS;
}
