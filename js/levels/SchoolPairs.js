// id 固定从 1 开始，已发局不挪号。每局两派共用起阵、原骰与逐轮重投结果。
// 敌人依次为种类、横纵坐标和剩余道行。坐标从 0 开始，敌人按表序编号 m1、m2……
// 参考走法中 skill 表示凝骰或重投，符箓由射程槽触发。骰槽为轻、降、护、射，0 留空。
// 执行完 steps 后收剑，若已斩尽则立即破局。离线核验见 scripts/check-school-pairs.mjs。
import { returningPairs } from './SchoolLetters.js';

const firstPairs = [
    {
        underleaf: ['我隔着窗纸看，河上分明有三点光。', '「还有一点是我的。我在底下补字。」'],
        id: 1, name: '隔岸灯', question: '这颗六，现在破甲还是留到下轮？',
        floor: 1, hp: 2, rolls: [[6, 2, 1], [1, 3, 2]],
        monsters: [['mandrill', 4, 5, 1], ['lantern', 2, 4, 1]],
        routes: {
            swordMaster: {
                hints: ['灯魅只防三，留足余点凝金骰', '金骰破甲，还要追山魈一步'],
                voice: '我用剑尖挑灭了灯，对岸怎么还亮着？',
                lesson: '护体也能凝成金骰，下轮再用来破甲。',
                solution: [
                    { skill: true, dice: [1, 2, 6, 0], steps: [{ attack: 'm2' }] },
                    { skill: false, dice: [3, 6, 2, 0], steps: [{ x: 1, y: 5 }, { attack: 'm1' }] }
                ]
            },
            maoshanDaoist: {
                hints: ['射程补两格，给护体留一颗小骰', '灯魅仍在射程内，降伏三就够'],
                voice: '对岸那点火，是我的符到了。',
                lesson: '让出轻功，符箓能把第一剑送到对岸。',
                solution: [
                    { skill: false, dice: [0, 6, 1, 2], steps: [{ attack: 'm1' }] },
                    { skill: false, dice: [3, 2, 1, 0], steps: [{ attack: 'm2' }] }
                ]
            }
        }
    },
    {
        underleaf: ['罗盘忽然一歪，蝎子不见了。', '「在这儿呢，夹在书里当蝎签。」'],
        id: 2, name: '慢一手', question: '同样能重投，谁要忍过第一轮？',
        floor: 3, hp: 2, rolls: [[5, 2, 1], [1, 2, 3], [1, 2, 2]],
        walls: [{ x: 4, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 3 }],
        rerolls: [[5, 3, 3], [5, 5, 3], [6, 4, 1]],
        monsters: [['dragon', 0, 1, 1], ['giantScorpion', 0, 0, 1]],
        routes: {
            geomancer: {
                hints: ['改骰后能走两格，龙比蝎近', '离蝎三格，追一步再刺', '末轮原骰连蝎甲也破不了'],
                voice: '罗盘光顾着寻龙，没替我瞧见蝎子。',
                lesson: '改骰不耗道行，能扛巨蝎一击抢攻。',
                solution: [
                    { skill: true, dice: [3, 5, 3, 0], steps: [{ x: 0, y: 3 }, { attack: 'm1' }] },
                    { skill: false, dice: [1, 3, 2, 0], steps: [{ x: 0, y: 2 }, { attack: 'm2' }] }
                ]
            },
            xingtianWarrior: {
                hints: ['先别燃血，护体六能扛合击九', '免费重投，留足护体挡龙息', '还剩一道行，这轮也能免费重投'],
                voice: '龙和蝎子一块儿来，倒只疼了一回。',
                lesson: '保住最后一道行，每轮都能免费重投。',
                solution: [
                    { skill: false, dice: [2, 1, 5, 0], steps: [] },
                    { skill: true, dice: [5, 3, 5, 0], steps: [{ x: 0, y: 4 }, { attack: 'm2' }] },
                    { skill: true, dice: [6, 4, 1, 0], steps: [{ x: 0, y: 2 }, { attack: 'm1' }] }
                ]
            }
        }
    },
    {
        underleaf: ['袖子里掉出一点红，落在纸上。', '「这颗是句号。我等你们说完呢。」'],
        id: 3, name: '五作六', question: '山魈防七，手里最大的五够用吗？',
        floor: 4, hp: 3, rolls: [[5, 3, 1], [1, 2, 1]],
        rerolls: [[6, 3, 3], [4, 3, 1]],
        monsters: [['mandrill', 5, 2, 1], ['giantScorpion', 3, 5, 1]],
        routes: {
            swordMaster: {
                hints: ['五加基础护体能凝出六，先看蝎甲', '山魈追近了，金骰正好破甲'],
                voice: '五个点揣进袖子，掏出来有六个。',
                lesson: '凝骰时连基础护体也算，五能变六。',
                solution: [
                    { skill: true, dice: [1, 3, 5, 0], steps: [{ attack: 'm2' }] },
                    { skill: false, dice: [2, 6, 1, 0], steps: [{ attack: 'm1' }] }
                ]
            },
            xingtianWarrior: {
                hints: ['燃血追山魈，还要扛巨蝎一击', '一道行可再重投，巨蝎已经退开'],
                voice: '我这颗六，是拿袖口那点红换的。',
                lesson: '燃血后还能扛一击，正好换来免费重投。',
                solution: [
                    { skill: true, dice: [3, 6, 3, 0], steps: [{ x: 5, y: 4 }, { attack: 'm1' }] },
                    { skill: true, dice: [4, 3, 1, 0], steps: [{ x: 4, y: 4 }, { attack: 'm2' }] }
                ]
            }
        }
    },
    {
        underleaf: ['隔壁有谁敲门。笃，笃。', '「别开。他拿脑门敲的。」'],
        id: 4, name: '隔山两剑', question: '飞头要挨两剑，何时留足六点降伏？',
        floor: 4, hp: 4, rolls: [[5, 3, 1], [4, 2, 1]],
        rerolls: [[4, 3, 1], [6, 5, 2]],
        monsters: [['flyingHead', 0, 2, 2], ['guardian', 3, 4, 1]],
        routes: {
            maoshanDaoist: {
                hints: ['符箓补三格，飞头每剑只花三', '石将就在射程内，降伏要五'],
                voice: '我只画了一张符，山那头响了两声。',
                lesson: '一张符管整轮，够两剑就能连刺。',
                solution: [
                    { skill: false, dice: [0, 5, 1, 3], steps: [{ attack: 'm1' }, { attack: 'm1' }] },
                    { skill: false, dice: [2, 4, 1, 0], steps: [{ attack: 'm2' }] }
                ]
            },
            geomancer: {
                hints: ['这手够破石甲，改骰机会留给追击', '重投后追到石将原位，连刺飞头'],
                voice: '我凑近瞧了，飞头脑门上鼓了俩包。',
                lesson: '有时第二手才缺骰，开场别急着重投。',
                solution: [
                    { skill: false, dice: [1, 5, 3, 0], steps: [{ attack: 'm2' }] },
                    { skill: true, dice: [6, 5, 2, 0], steps: [{ x: 3, y: 4 }, { attack: 'm1' }, { attack: 'm1' }] }
                ]
            }
        }
    },
    {
        underleaf: ['纸上只有两行脚印。第三行在哪儿？', '「我一边读一边走，走到背面了。」'],
        id: 5, name: '留一手', question: '只够施术一次，哪一轮才值得用？',
        floor: 2, hp: 2, rolls: [[3, 2, 1], [5, 4, 3], [1, 2, 3]],
        rerolls: [[6, 6, 3], [4, 4, 3], [3, 3, 2]],
        monsters: [['mandrill', 5, 0, 1], ['guardian', 3, 5, 1]],
        routes: {
            swordMaster: {
                hints: ['首轮凝不出六，先挡石将一击', '就在原地斩石将，轻功留给金骰', '向上追一步，用金骰破山魈'],
                voice: '我走一步，山魈走两步，正好够着。',
                lesson: '等好骰再蓄势，没走的轻功也能留。',
                solution: [
                    { skill: false, dice: [2, 1, 3, 0], steps: [] },
                    { skill: true, dice: [5, 4, 3, 0], steps: [{ attack: 'm2' }] },
                    { skill: false, dice: [2, 6, 3, 0], steps: [{ x: 5, y: 4 }, { attack: 'm1' }] }
                ]
            },
            geomancer: {
                hints: ['首轮能换双六，向上追三格', '石将绕过来了，往左找出剑位', '末轮原骰最高三，破不了石甲'],
                voice: '三步路，罗盘全算在我头上了。',
                lesson: '双六分给赶路和破甲，能绕开石将。',
                solution: [
                    { skill: true, dice: [6, 6, 3, 0], steps: [{ x: 5, y: 2 }, { attack: 'm1' }] },
                    { skill: false, dice: [5, 4, 3, 0], steps: [{ x: 3, y: 2 }, { attack: 'm2' }] }
                ]
            }
        }
    },
    {
        underleaf: ['那脑袋贴着墙，忽然打了个喷嚏。', '「我替他擤了鼻子。符还要吗？」'],
        id: 6, name: '墙边一线', question: '符能打远，却穿不过墙，如何出手？',
        floor: 3, hp: 3, playerStart: { x: 2, y: 5 },
        walls: [{ x: 2, y: 3 }, { x: 1, y: 2 }, { x: 4, y: 3 }],
        rolls: [[3, 3, 2], [5, 4, 2]], rerolls: [[4, 3, 3], [5, 6, 3]],
        monsters: [['flyingHead', 3, 0, 1], ['guardian', 0, 5, 1]],
        routes: {
            maoshanDaoist: {
                hints: ['右走出剑，再向右避开石将', '石将向你挪了一格，回身刺它'],
                voice: '墙边露出个脑袋，正好够贴一张符。',
                lesson: '让出护体，把轻功分给出剑和避险。',
                solution: [
                    { skill: false, dice: [3, 2, 0, 3], steps: [{ x: 3, y: 5 }, { attack: 'm1' }, { x: 4, y: 5 }] },
                    { skill: false, dice: [5, 4, 2, 0], steps: [{ x: 3, y: 5 }, { attack: 'm2' }] }
                ]
            },
            xingtianWarrior: {
                hints: ['燃血改骰，原地就能刺石将', '这手够追飞头，往石壁右边走'],
                voice: '我绕到墙后瞧了。还真只有个脑袋！',
                lesson: '先拆近处的威胁，再绕墙追飞头。',
                solution: [
                    { skill: true, dice: [3, 4, 3, 0], steps: [{ attack: 'm2' }] },
                    { skill: false, dice: [5, 4, 2, 0], steps: [{ x: 3, y: 3 }, { attack: 'm1' }] }
                ]
            }
        }
    },
    {
        underleaf: ['沙沙声又近了一寸。我也说，借过。', '「你们让一让，我得翻页。」'],
        id: 7, name: '借道', question: '两只纸人隔着一格，如何一轮斩尽？',
        floor: 2, hp: 6, rolls: [[4, 3, 1], [1, 2, 3]],
        monsters: [['dragon', 5, 0, 1], ['paper', 4, 5, 1], ['paper', 2, 5, 1]],
        routes: {
            swordMaster: {
                hints: ['留金骰，近纸人倒下便有路可走', '金骰破龙甲，向右上斜走找视线'],
                voice: '我冲纸人喊了声借过，脚下沙沙响。',
                lesson: '斩妖会让出路，一轮可以打、走、再打。',
                solution: [
                    { skill: true, dice: [1, 3, 4, 0], steps: [{ attack: 'm2' }, { x: 4, y: 5 }, { attack: 'm3' }] },
                    { skill: false, dice: [2, 5, 3, 0], steps: [{ x: 5, y: 4 }, { attack: 'm1' }] }
                ]
            },
            maoshanDaoist: {
                hints: ['隔五格刺龙，让纸人自己靠近', '两只均在射程内，降伏四够两剑'],
                voice: '我没抬脚。那阵沙沙声自己走过来了。',
                lesson: '先除远敌，让追上来的两妖并入射程。',
                solution: [
                    { skill: false, dice: [0, 4, 1, 3], steps: [{ attack: 'm1' }] },
                    { skill: false, dice: [1, 3, 2, 0], steps: [{ attack: 'm2' }, { attack: 'm3' }] }
                ]
            }
        }
    },
    {
        underleaf: ['门闩落了，巷子里却还亮着。', '「我忘了留窗，只好画盏灯。」'],
        id: 8, name: '闷巷', question: '石将堵门，身后还有飞头，先刺谁？',
        floor: 3, hp: 2, walls: [{ x: 0, y: 4 }, { x: 1, y: 4 }, { x: 3, y: 2 }, { x: 4, y: 1 }],
        rolls: [[3, 2, 1], [4, 5, 2], [2, 3, 1]], rerolls: [[5, 4, 2], [6, 4, 2], [6, 4, 2]],
        monsters: [['guardian', 1, 5, 2], ['flyingHead', 2, 5, 1]],
        routes: {
            geomancer: {
                hints: ['改骰刺石将，护体六扛合击十一', '再刺石将，护体仍要挡飞头', '路通了，往右追飞头'],
                voice: '我敲了两下，石将才肯开门。',
                lesson: '顶住第一轮合击，第二剑就能开路。',
                solution: [
                    { skill: true, dice: [2, 4, 5, 0], steps: [{ attack: 'm1' }] },
                    { skill: false, dice: [2, 4, 5, 0], steps: [{ attack: 'm1' }] },
                    { skill: false, dice: [3, 2, 1, 0], steps: [{ x: 2, y: 5 }, { attack: 'm2' }] }
                ]
            },
            xingtianWarrior: {
                hints: ['先别燃血，隔着石将刺飞头', '重投后让护体高过石将的六', '还可重投一次，补上最后一剑'],
                voice: '我没等门开，先敲了里头那颗脑袋。',
                lesson: '石将能挡路，挡不住你隔格出剑。',
                solution: [
                    { skill: false, dice: [1, 2, 3, 0], steps: [{ attack: 'm2' }] },
                    { skill: true, dice: [2, 4, 6, 0], steps: [{ attack: 'm1' }] },
                    { skill: true, dice: [6, 4, 2, 0], steps: [{ attack: 'm1' }] }
                ]
            }
        }
    },
    {
        underleaf: ['龙爪印里还藏着一双极小的鞋印。', '「我也追了两步。想问它借把伞。」'],
        id: 9, name: '毫发无伤', question: '只剩一道行，金骰能用来追龙吗？',
        floor: 4, hp: 1, walls: [{ x: 3, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 5 }],
        rolls: [[5, 5, 1], [1, 5, 1]], rerolls: [[6, 4, 4], [3, 2, 1]],
        monsters: [['dragon', 0, 2, 1], ['lantern', 3, 5, 2]],
        routes: {
            swordMaster: {
                hints: ['两颗五，连刺灯魅又能挡龙凝骰', '五点骰破龙甲，金骰留给轻功'],
                voice: '我把金光垫在脚底，追上了龙。',
                lesson: '追龙要七点轻功，金骰也能用来走路。',
                solution: [
                    { skill: true, dice: [1, 5, 5, 0], steps: [{ attack: 'm2' }, { attack: 'm2' }] },
                    { skill: false, dice: [6, 5, 1, 0], steps: [{ x: 2, y: 4 }, { attack: 'm1' }] }
                ]
            },
            geomancer: {
                hints: ['改骰得六，七点轻功刚好够追龙', '灯魅只防三，五点骰够连出两剑'],
                voice: '我说呢，龙爪印里怎么还有鞋底花？',
                lesson: '这一轮赶到龙前，下一轮就能专心连刺。',
                solution: [
                    { skill: true, dice: [6, 4, 4, 0], steps: [{ x: 2, y: 4 }, { attack: 'm1' }] },
                    { skill: false, dice: [1, 5, 1, 0], steps: [{ attack: 'm2' }, { attack: 'm2' }] }
                ]
            }
        }
    },
    {
        underleaf: ['纸缝里塞进两枚钱，少顷退回一枚。', '「回来是顺风，算半价。」'],
        id: 10, name: '两格之遥', question: '若把符箓留到下轮，能省下几格路？',
        floor: 3, hp: 2, walls: [{ x: 0, y: 3 }, { x: 4, y: 1 }],
        rolls: [[2, 2, 1], [4, 2, 1]], rerolls: [[6, 4, 1], [3, 2, 1]],
        monsters: [['dragon', 3, 0, 1], ['lantern', 2, 5, 1]],
        routes: {
            maoshanDaoist: {
                hints: ['留符，先斩灯魅再扛龙息', '上走一格，余下两格交给符箓'],
                voice: '符替我跑了两步，回来管我要脚钱。',
                lesson: '等到远敌落单，才好让出护体换射程。',
                solution: [
                    { skill: false, dice: [1, 2, 2, 0], steps: [{ attack: 'm2' }] },
                    { skill: false, dice: [1, 4, 0, 2], steps: [{ x: 0, y: 4 }, { attack: 'm1' }] }
                ]
            },
            geomancer: {
                hints: ['首轮能换出六，往右上找龙', '回身一步，灯魅还在原处'],
                voice: '我家罗盘倒省，指条路，全让我跑。',
                lesson: '换出七点轻功，第一轮便能贴近远敌。',
                solution: [
                    { skill: true, dice: [6, 4, 1, 0], steps: [{ x: 1, y: 2 }, { attack: 'm1' }] },
                    { skill: false, dice: [4, 2, 1, 0], steps: [{ x: 1, y: 3 }, { attack: 'm2' }] }
                ]
            }
        }
    },
    {
        underleaf: ['风箱停了。那个魈字，少了一撇。', '「嘘。我拿它把灯芯挑亮些。」'],
        id: 11, name: '三妖夺路', question: '六点骰先给谁，才守得住最后一道行？',
        floor: 3, hp: 5, rolls: [[6, 3, 1], [1, 4, 4], [2, 2, 1]],
        rerolls: [[2, 2, 1], [3, 2, 3], [6, 6, 1]],
        monsters: [['mandrill', 5, 5, 1], ['lantern', 3, 4, 1], ['guardian', 0, 3, 1]],
        routes: {
            maoshanDaoist: {
                hints: ['射程补三，斩山魈后合击仍有九', '护体四以上，刺石将便能免伤', '向右走一步，三点降伏灭灯'],
                voice: '我得借灯画符。山魈的魈可真难写。',
                lesson: '先破最硬的甲，后两轮的小骰也够用。',
                solution: [
                    { skill: false, dice: [0, 6, 1, 3], steps: [{ attack: 'm1' }] },
                    { skill: false, dice: [1, 4, 4, 0], steps: [{ attack: 'm3' }] },
                    { skill: false, dice: [2, 2, 1, 0], steps: [{ x: 1, y: 5 }, { attack: 'm2' }] }
                ]
            },
            xingtianWarrior: {
                hints: ['先往右刺灯魅，留山魈到最后', '刺石将后，护体五扛山魈一击', '剩一道行，重投能换双六'],
                voice: '摸黑我也找得着山魈，喘得跟风箱似的。',
                lesson: '看准末轮的双六，山魈可以放到最后。',
                solution: [
                    { skill: false, dice: [6, 3, 1, 0], steps: [{ x: 1, y: 5 }, { attack: 'm2' }] },
                    { skill: false, dice: [1, 4, 4, 0], steps: [{ attack: 'm3' }] },
                    { skill: true, dice: [6, 6, 1, 0], steps: [{ attack: 'm1' }] }
                ]
            }
        }
    },
    {
        underleaf: ['我伸手去摸那道鞋印，碰到一只脚。', '「抬一抬。踩着我书角了。」'],
        id: 12, name: '退一步', question: '第二轮出剑后，往哪儿退能免伤？',
        floor: 3, hp: 6, walls: [{ x: 0, y: 3 }, { x: 4, y: 1 }, { x: 3, y: 4 }],
        rolls: [[6, 2, 1], [1, 2, 1], [4, 4, 1]], rerolls: [[5, 4, 2], [2, 2, 1], [4, 3, 1]],
        monsters: [['guardian', 4, 2, 2], ['lantern', 3, 2, 1]],
        routes: {
            swordMaster: {
                hints: ['斜走刺灯，七点轻功能剩四点', '金骰破甲，剑后斜退到最下行', '左移一格绕开墙，四点骰破甲'],
                voice: '我斜退一步。哎哟，踩着谁的鞋了？',
                lesson: '走过也能凝骰，别把轻功全花完。',
                solution: [
                    { skill: true, dice: [6, 2, 1, 0], steps: [{ x: 1, y: 4 }, { attack: 'm2' }] },
                    { skill: false, dice: [2, 4, 1, 0], steps: [{ attack: 'm1' }, { x: 2, y: 5 }] },
                    { skill: false, dice: [4, 4, 1, 0], steps: [{ x: 1, y: 5 }, { attack: 'm1' }] }
                ]
            },
            xingtianWarrior: {
                hints: ['燃血改骰，往右上抢刺石将', '灭灯后只够直退一格，别再挨打', '石墙在上方，沿最下行往右追'],
                voice: '我直着退的，鞋上哪来一道斜印？',
                lesson: '把两点轻功留给退路，小骰也能救命。',
                solution: [
                    { skill: true, dice: [5, 4, 2, 0], steps: [{ x: 2, y: 4 }, { attack: 'm1' }] },
                    { skill: false, dice: [1, 2, 1, 0], steps: [{ attack: 'm2' }, { x: 2, y: 5 }] },
                    { skill: false, dice: [4, 4, 1, 0], steps: [{ x: 4, y: 5 }, { attack: 'm1' }] }
                ]
            }
        }
    }
];

export const schoolVolumes = [
    {
        title: '纸背来客', label: '上册', portrait: 'paperReader', pairs: firstPairs,
        signature: '十二局落款', sound: 'lamp_lit',
        ending: ['十二张画叠齐了，最底下那盏灯还亮着。', '我刚凑过去，四个人一齐伸手来挡。', '「别吹，纸背还有人看呢。」']
    },
    {
        title: '纸船来信', label: '下册', portrait: 'paperBoat', pairs: returningPairs,
        signature: '纸船落款', sound: 'boat_letter',
        ending: ['信上只有一句「明晚谁陪我看书？」', '下头四个「我」，挤在一行。', '最底下，还摁着一片金鳞。']
    }
];

export const schoolPairs = [...firstPairs, ...returningPairs];

export function volumeFor(page) {
    return schoolVolumes.find(volume => volume.pairs.some(pair => pair.id === page));
}
