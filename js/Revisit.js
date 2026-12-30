import { evidenceFloors } from './levels/RevisitDice.js';
import { evidenceQuestion } from './levels/EvidenceQuestions.js';

// 第 5 层只接已揭开的第二页，第 9、11 层只接第三页。玩家可以跳过某一件旁证。
export function nextEvidenceQuestion(state) {
    const { caseId, levelIndex, nextLevel, archive } = state;
    const index = nextLevel?.evidence?.index;
    if (!caseId || nextLevel?.id !== levelIndex + 1 || evidenceFloors[index] !== nextLevel.id) return '';
    const entry = state.book?.cases?.[caseId];
    const page = Math.floor(levelIndex / 4);
    if (!(entry?.read >= page) || (entry.evidence & (1 << index))) return '';
    if (state.phase === 'story' && (archive?.after !== 'between_levels' || archive.page !== page)) return '';
    return evidenceQuestion(caseId, index);
}

// 只给已经结案、仍有空白的旁证开一扇门。过层正在揭页时不能中断选强化。
export function canRevisit(state, index) {
    const { phase, caseId, archive, book } = state;
    const entry = book?.cases[caseId];
    return phase === 'story' && Boolean(archive?.clues && !archive.after && !archive.letter
        && entry?.best && Number.isInteger(index) && evidenceFloors[index] && !(entry.evidence & (1 << index)));
}

// 重访不能在取证前杀光妖物。预演只在直接走到证格时承诺能斩最后一只。
export function keepWitness(state, monster, tile) {
    if (!state.revisit || state.evidence?.taken) return false;
    if (tile && state.evidence?.x === tile.x && state.evidence.y === tile.y) return false;
    return !state.monsters.some(other => other.id !== monster.id && other.hp > 0);
}
