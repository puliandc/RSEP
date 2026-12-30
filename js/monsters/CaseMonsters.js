// 异闻中的四种妖物沿用同一套寻位、视线和合击规则。
export const CaseMonsters = {
    lantern: {
        type: 'lantern',
        name: '灯魅',
        title: '引路残灯',
        trait: '隔五格也能照见你，但只会直行一步。借墙躲开灯火。',
        hp: 2,
        speed: 2,
        attack: 3,
        defense: 3,
        range: 5,
        color: '#de9940'
    },
    paper: {
        type: 'paper',
        name: '纸人',
        title: '剪纸傀儡',
        trait: '贴身一击威力大。每剑只耗两点降伏，可连斩破阵。',
        hp: 2,
        speed: 4,
        attack: 5,
        defense: 2,
        range: 1,
        color: '#e4ceac'
    },
    fox: {
        type: 'fox',
        name: '白狐',
        title: '踏雪灵狐',
        trait: '能连走三格，贴身才会出爪。先算好退路再靠近。',
        hp: 3,
        speed: 7,
        attack: 4,
        defense: 4,
        range: 1,
        color: '#b4dbe8'
    },
    guardian: {
        type: 'guardian',
        name: '石将',
        title: '镇门石将',
        trait: '重甲迟行，每剑需五点降伏。出剑后退到石墙后。',
        hp: 5,
        speed: 2,
        attack: 6,
        defense: 5,
        range: 2,
        color: '#839b92',
        isBoss: true
    }
};
