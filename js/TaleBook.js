import { tales } from './levels/Tales.js';
import { getRiddle } from './levels/Riddles.js';

// 末一格为尾声，和正篇同宽。未完成时仍可看见所需条件。
function chapterTabs(group, book) {
    const count = group.stages.length + 1;
    const width = Math.floor((660 - (count - 1) * 10) / count);
    return Array.from({ length: count }, (_, i) => {
        const stage = group.stages[i];
        const rect = { x: 45 + i * (width + 10), y: 553, w: width, h: 103 };
        if (!stage) return { rect, done: group.stages.every(item => book.bestHp?.[item.id] >= item.target) };
        const best = book.bestHp?.[stage.id] || 0;
        return { rect, stage, done: best >= stage.target, best };
    });
}

export function talePage(study, book, requested, finale) {
    const { group, all, next, following } = study;
    const tabs = chapterTabs(group, book);
    const atEnd = group.stages.length;
    const section = requested ?? (next ? group.ids.indexOf(next) : atEnd);
    const homecoming = all.every(item => !item.next);
    if (finale && homecoming) {
        return { finale: true, homecoming, illustration: 'wharf', tabs, section: atEnd, lead: 'studyIndex' };
    }
    const current = tabs[section];
    if (!current || (!current.stage && next)) return null;
    const { stage } = current;
    const riddle = stage && getRiddle(stage.id);
    const lead = stage ? 'studyPlay:' + stage.id : homecoming ? 'homecoming' : 'study:' + following;
    return { section, homecoming, tabs, current, lead, illustration: group.illustration, riddle };
}

export function taleResult({ phase, book, player, riddle, archive }) {
    const { group } = archive.study;
    const replay = 'riddle:' + riddle.id;
    const passed = phase === 'riddle_win';
    const met = passed && player.hp >= riddle.keepHp;
    const pending = group.stages.filter(stage => !(book.bestHp?.[stage.id] >= stage.target));
    const next = pending[0];
    const heading = met ? (next ? '守住了' : '尾声已开') : passed ? '此局已破' : '此局未破';
    const progress = `《${group.title}》已守 ${group.stages.length - pending.length} / ${group.stages.length} 折`;
    const tip = met ? (next ? progress : '可翻看《' + group.title + '》的尾声')
        : book.bestHp?.[riddle.id] >= riddle.keepHp ? '本折此前已守住，仍保留最好成绩'
        : `普通破局已记，还差 ${riddle.keepHp - player.hp} 点道行`;
    return {
        heading, tip,
        primary: met ? [next ? `读第${group.stages.indexOf(next) + 1}折` : '读尾声', 'study'] : [passed ? '再试一回' : '重来', replay],
        secondary: met ? ['选其他篇', 'studyIndex'] : ['回故人篇', 'study']
    };
}

export const taleDirectory = tales.map((_, i) => ({
    x: 45, y: 202 + i * 120, w: 660, h: 109
}));
