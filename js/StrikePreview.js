import { isGuide, spareOnRoute } from './RiddleGoal.js';
import { keepWitness } from './Revisit.js';

// 引导和准星尊重玩家所选的留人路线。这里只约束提示，双途仍可亲手换结局。
export function hitLimit(state, monster, tile) {
    if (isGuide(state.riddle, monster) || spareOnRoute(state, monster)) return 0;
    return Math.max(0, monster.hp - Number(keepWitness(state, monster, tile)));
}

// 射程与视线由调用方先检查。余力足够连攻时仍要为重访保留最后一妖。
export function availableHits(state, monster, tile) {
    const hits = monster.defense > 0 ? Math.floor(state.turn.subjugationRemaining / monster.defense) : monster.hp;
    return Math.min(hits, hitLimit(state, monster, tile));
}
