// 同一页最多同时绘制三份旁证和一条传闻。只留近几页的断行，不缓存整本手记。
const recent = new Map();
const opening = '「『“‘《〈（【〔([{';
const closing = '」』”’》〉）】〕)]}';
const fullStop = '。！？!?…';
const pause = '，、；：,;:';
const extraLine = 1000;

// 在第 i 个字前换行。标点禁则优先于行数，句号和逗号优先于没有停顿的地方。
function breakCost(chars, i) {
    const left = chars[i - 1];
    const right = chars[i];
    if (opening.includes(left) || closing.includes(right) || fullStop.includes(right) || pause.includes(right)) {
        return 100 * extraLine;
    }
    if (fullStop.includes(left) || closing.includes(left)) return 0;
    if (pause.includes(left) || opening.includes(right)) return 7;
    // 没有现成标点时，尽量不拆叠字和数量短语，也不把一句的最后一个字单独挤到下一行。
    if (left === right || '一两几每第这那'.includes(left)
        || fullStop.includes(chars[i + 1]) || pause.includes(chars[i + 1])) return 60;
    return 42;
}

function wrap(chars, width) {
    const size = chars.length;
    const ideal = size / Math.ceil(size / width);
    const score = new Array(size + 1);
    const next = new Array(size);
    score[size] = 0;
    let depth = 0;
    // 比较整段而非只看本行。后面每个位置的最优断法只算一次。
    for (let start = size - 1; start >= 0; start--) {
        let best = Infinity;
        const limit = Math.min(start + width, size);
        for (let end = limit; end > start; end--) {
            const length = end - start;
            const cost = score[end] + (length - ideal) ** 2 + (length < 5 ? 150 : 0);
            if (cost < best) {
                best = cost;
                next[start] = end;
            }
        }
        if (closing.includes(chars[start])) depth++;
        else if (opening.includes(chars[start]) && depth) depth--;
        score[start] = best + extraLine + (start ? breakCost(chars, start) : 0) + (depth ? 80 : 0);
    }
    const lines = [];
    for (let i = 0; i < size; i = next[i]) lines.push(chars.slice(i, next[i]).join(''));
    return lines;
}

// 以全角字数为上限，不改字、不增删标点。返回只读行数组，可供逐帧绘制复用。
export function storyLines(text, perLine = 20) {
    const width = Math.max(1, Math.floor(perLine) || 1);
    const cached = recent.get(text);
    if (cached?.width === width) return cached.lines;
    const chars = Array.from(text);
    const lines = Object.freeze(chars.length > width ? wrap(chars, width) : text ? [text] : []);
    if (!cached && recent.size >= 12) recent.delete(recent.keys().next().value);
    recent.set(text, { width, lines });
    return lines;
}
