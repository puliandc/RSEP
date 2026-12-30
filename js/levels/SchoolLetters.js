// 同局下册沿用 SchoolPairs 的固定题号和动作格式。
export const returningPairs = [
    {
        underleaf: ['水分了两股，灯船却一动不动。', '「我还没想好，这封信寄给谁。」'],
        id: 13, name: '分流', question: '同样先斩龙，第二轮的六该给谁？',
        floor: 1, hp: 3,
        playerStart: { x: 2, y: 5 },
        walls: [{ x: 2, y: 0 }, { x: 3, y: 1 }, { x: 5, y: 5 }, { x: 2, y: 4 }],
        rolls: [[5, 3, 1], [6, 2, 3], [1, 1, 4]], rerolls: [[2, 4, 4], [6, 2, 2], [6, 1, 2]],
        monsters: [['mandrill', 0, 4, 1], ['giantScorpion', 1, 0, 1], ['dragon', 4, 2, 1]],
        routes: {
            geomancer: {
                hints: ['风水术换双四，赶路破龙甲', '六点破魈甲，护体四仍损一点', '巨蝎距你三格，上前一步就够'],
                voice: '奇了，两条水路指着同一个龙头。',
                lesson: '多留一点道行，六就能用来破甲。',
                solution: [
                    { skill: true, dice: [4, 4, 2, 0], steps: [{ x: 4, y: 4 }, { attack: 'm3' }] },
                    { skill: false, dice: [2, 6, 3, 0], steps: [{ x: 3, y: 5 }, { attack: 'm1' }] },
                    { skill: false, dice: [1, 4, 1, 0], steps: [{ x: 3, y: 4 }, { attack: 'm2' }] }
                ]
            },
            xingtianWarrior: {
                hints: ['燃血追龙，留心巨蝎这一击', '斜进刺蝎，留四点轻功横退', '只剩一点道行，免费重投找六'],
                voice: '我那条水路半道拐了，追蝎子去了。',
                lesson: '把六给轻功，刺完巨蝎还能退两格。',
                solution: [
                    { skill: true, dice: [4, 4, 2, 0], steps: [{ x: 4, y: 4 }, { attack: 'm3' }] },
                    { skill: false, dice: [6, 3, 2, 0], steps: [{ x: 3, y: 3 }, { attack: 'm2' }, { x: 5, y: 3 }] },
                    { skill: true, dice: [1, 6, 2, 0], steps: [{ x: 4, y: 3 }, { attack: 'm1' }] }
                ]
            }
        }
    },
    {
        underleaf: ['砚台里竖着根毛，蘸得饱饱的。', '「劳驾，再借个会写字的。」'],
        id: 14, name: '借支笔', question: '龙在三格外，第一剑够得着吗？',
        floor: 1, hp: 2,
        playerStart: { x: 0, y: 4 },
        walls: [{ x: 4, y: 3 }, { x: 0, y: 1 }, { x: 5, y: 0 }, { x: 5, y: 1 }, { x: 5, y: 5 }, { x: 3, y: 0 }],
        rolls: [[4, 1, 4], [2, 4, 2], [1, 1, 3]], rerolls: [[4, 2, 2], [6, 1, 6], [1, 4, 5]],
        monsters: [['fox', 1, 5, 1], ['dragon', 2, 1, 1], ['guardian', 1, 0, 1]],
        routes: {
            xingtianWarrior: {
                hints: ['先别燃血，斩狐后能扛住龙息', '重投后可先斩石将，护体七挡龙息', '再重投一次，龙已在射程内'],
                voice: '狐狸跑得急，尾巴尖还夹在门里。',
                lesson: '挨过一次龙息，后两轮都能免费重投。',
                solution: [
                    { skill: false, dice: [1, 4, 4, 0], steps: [{ attack: 'm1' }] },
                    { skill: true, dice: [1, 6, 6, 0], steps: [{ x: 0, y: 3 }, { attack: 'm3' }] },
                    { skill: true, dice: [1, 4, 5, 0], steps: [{ attack: 'm2' }] }
                ]
            },
            maoshanDaoist: {
                hints: ['一点给符箓，刚好够到龙', '上走一格斩石将，白狐会贴近', '白狐防四，降伏配三就够'],
                voice: '我可只借了一根毛，瞧，笔在这儿。',
                lesson: '一点补射程，两个四能留给降伏和护体。',
                solution: [
                    { skill: false, dice: [0, 4, 4, 1], steps: [{ attack: 'm2' }] },
                    { skill: false, dice: [2, 4, 2, 0], steps: [{ x: 0, y: 3 }, { attack: 'm3' }] },
                    { skill: false, dice: [1, 3, 1, 0], steps: [{ attack: 'm1' }] }
                ]
            }
        }
    },
    {
        underleaf: ['小姑娘抬起手，袖口湿了半截。', '「我拿水里那盏照着写，信全湿了。」'],
        id: 15, name: '分一盏', question: '灯魅和白狐，哪轮能各刺一剑？',
        floor: 1, hp: 5,
        playerStart: { x: 0, y: 4 },
        walls: [{ x: 1, y: 4 }, { x: 1, y: 3 }, { x: 0, y: 1 }, { x: 2, y: 5 }, { x: 1, y: 2 }, { x: 4, y: 1 }, { x: 4, y: 0 }],
        rolls: [[3, 4, 3], [4, 6, 4], [2, 3, 3]],
        monsters: [['guardian', 1, 5, 1], ['lantern', 0, 0, 1], ['fox', 5, 5, 2]],
        routes: {
            swordMaster: {
                hints: ['斩石将后往上走，先别蓄势', '蓄势刺狐，把六留给护体', '上走两格，金骰够刺灯魅和白狐'],
                voice: '灯借一宿。明儿还你两盏。',
                lesson: '让六先护身，下一轮再换成两剑。',
                solution: [
                    { skill: false, dice: [3, 4, 3, 0], steps: [{ attack: 'm1' }, { x: 0, y: 3 }] },
                    { skill: true, dice: [4, 4, 6, 0], steps: [{ x: 0, y: 5 }, { attack: 'm3' }] },
                    { skill: false, dice: [3, 6, 3, 0], steps: [{ x: 0, y: 3 }, { attack: 'm2' }, { attack: 'm3' }] }
                ]
            },
            maoshanDaoist: {
                hints: ['斩石将后向上一步，留着符箓', '舍护体用符箓，两剑共耗七点降伏', '白狐只剩一血，原地补一剑'],
                voice: '不必等，往河里一照就是两盏。',
                lesson: '舍护体换射程，先算能否挨得起四点伤。',
                solution: [
                    { skill: false, dice: [3, 4, 3, 0], steps: [{ attack: 'm1' }, { x: 0, y: 3 }] },
                    { skill: false, dice: [4, 6, 0, 4], steps: [{ attack: 'm2' }, { x: 0, y: 5 }, { attack: 'm3' }] },
                    { skill: false, dice: [2, 3, 3, 0], steps: [{ attack: 'm3' }] }
                ]
            }
        }
    },
    {
        underleaf: ['信从纸背递过来，字全是反的。', '「怪不得每回写去，信都往回走。」'],
        id: 16, name: '倒着写', question: '合击十一，怎样留住最后一点道行？',
        floor: 1, hp: 3,
        playerStart: { x: 1, y: 5 },
        walls: [{ x: 4, y: 3 }, { x: 2, y: 5 }, { x: 5, y: 1 }, { x: 3, y: 4 }, { x: 5, y: 5 }, { x: 0, y: 3 }],
        rolls: [[4, 1, 3], [1, 5, 1], [6, 2, 3]], rerolls: [[3, 2, 5], [4, 1, 3], [3, 2, 3]],
        monsters: [['flyingHead', 0, 1, 1], ['dragon', 3, 2, 1], ['guardian', 2, 1, 1]],
        routes: {
            swordMaster: {
                hints: ['蓄势斩龙，护体四能扛住十一', '金骰破石甲，五给护体挡飞头', '飞头隔了四格，追两格就够'],
                voice: '我这剑磨得亮，给你当镜子？',
                lesson: '金骰用来破甲，腾出五点护身。',
                solution: [
                    { skill: true, dice: [1, 4, 3, 0], steps: [{ x: 1, y: 4 }, { attack: 'm2' }] },
                    { skill: false, dice: [1, 4, 5, 0], steps: [{ attack: 'm3' }] },
                    { skill: false, dice: [6, 2, 3, 0], steps: [{ x: 1, y: 2 }, { attack: 'm1' }] }
                ]
            },
            xingtianWarrior: {
                hints: ['燃血追飞头，护体六只损一点', '免费重投，斩龙后直退两格', '原骰能破石甲，往上一格就够'],
                voice: '不用。飞头在那边，倒着也能读。',
                lesson: '先花一点道行，换来少挨一点伤。',
                solution: [
                    { skill: true, dice: [3, 2, 5, 0], steps: [{ x: 1, y: 3 }, { attack: 'm1' }] },
                    { skill: true, dice: [3, 4, 1, 0], steps: [{ attack: 'm2' }, { x: 1, y: 5 }] },
                    { skill: false, dice: [2, 6, 3, 0], steps: [{ x: 1, y: 4 }, { attack: 'm3' }] }
                ]
            }
        }
    },
    {
        underleaf: ['金鱼从盘底下钻出来，打了个嗝。', '「它刚才绕着鱼饵游了五圈。」'],
        id: 17, name: '五更船', question: '起手的五，先破石甲还是护身？',
        floor: 1, hp: 6,
        playerStart: { x: 0, y: 5 },
        walls: [{ x: 0, y: 1 }, { x: 5, y: 5 }, { x: 1, y: 1 }, { x: 5, y: 3 }],
        rolls: [[5, 3, 3], [2, 3, 3], [4, 4, 4]], rerolls: [[3, 6, 3], [3, 2, 4], [2, 6, 6]],
        monsters: [['fox', 2, 3, 2], ['lantern', 5, 4, 1], ['guardian', 2, 2, 1]],
        routes: {
            swordMaster: {
                hints: ['蓄势刺狐，五配护体能留六', '狐防四，灯魅防三，两剑间能移步', '石将已在射程内，四点刚好破甲'],
                voice: '五更了？我就把眼合了一下。',
                lesson: '五点先护身，下轮金骰换七点降伏。',
                solution: [
                    { skill: true, dice: [3, 3, 5, 0], steps: [{ attack: 'm1' }, { x: 1, y: 5 }] },
                    { skill: false, dice: [3, 6, 3, 0], steps: [{ attack: 'm1' }, { x: 3, y: 5 }, { attack: 'm2' }] },
                    { skill: false, dice: [4, 4, 4, 0], steps: [{ attack: 'm3' }] }
                ]
            },
            geomancer: {
                hints: ['往上一格斩石将，先别重投', '先刺白狐一次，重投留给末轮', '重投得双六，一颗赶路，一颗出剑'],
                voice: '五更。罗盘转了五圈，不会错。',
                lesson: '三个四看着齐整，双六才够追灯连斩。',
                solution: [
                    { skill: false, dice: [3, 5, 3, 0], steps: [{ x: 0, y: 4 }, { attack: 'm3' }] },
                    { skill: false, dice: [2, 3, 3, 0], steps: [{ attack: 'm1' }] },
                    { skill: true, dice: [6, 6, 2, 0], steps: [{ attack: 'm1' }, { x: 3, y: 4 }, { attack: 'm2' }] }
                ]
            }
        }
    },
    {
        underleaf: ['符揭下来，鱼吐出一小串泡。', '「它说等一等，还有句口信。」'],
        id: 18, name: '封口', question: '龙在身边，飞头在远处，谁先倒？',
        floor: 1, hp: 3,
        playerStart: { x: 1, y: 4 },
        walls: [{ x: 5, y: 1 }, { x: 4, y: 5 }, { x: 1, y: 2 }],
        rolls: [[2, 4, 4], [4, 2, 1], [3, 1, 5], [5, 3, 6]], rerolls: [[4, 4, 2], [5, 3, 4], [2, 3, 5], [4, 2, 3]],
        monsters: [['dragon', 1, 5, 2], ['flyingHead', 4, 0, 1], ['guardian', 4, 1, 1]],
        routes: {
            maoshanDaoist: {
                hints: ['符箓瞄准飞头，降伏三就够', '身边的龙有两血，先刺一剑', '斩龙后原地收剑，石将打不到', '右上斜走一步，正好够到石将'],
                voice: '信封给我，我画道符封严实些。',
                lesson: '越过近龙先斩飞头，能少挨一击。',
                solution: [
                    { skill: false, dice: [0, 2, 4, 4], steps: [{ attack: 'm2' }] },
                    { skill: false, dice: [1, 4, 2, 0], steps: [{ attack: 'm1' }] },
                    { skill: false, dice: [3, 5, 1, 0], steps: [{ attack: 'm1' }] },
                    { skill: false, dice: [5, 6, 3, 0], steps: [{ x: 2, y: 3 }, { attack: 'm3' }] }
                ]
            },
            geomancer: {
                hints: ['这轮重投只换顺序，先刺龙', '重投后斩龙，走进它让出的格子', '上走两格斩飞头，再左移一格', '向右一步，石将就进了射程'],
                voice: '你倒是问问，鱼嘴怎么张不开了？',
                lesson: '六点轻功，四点追飞头，两点留退路。',
                solution: [
                    { skill: false, dice: [2, 4, 4, 0], steps: [{ attack: 'm1' }] },
                    { skill: true, dice: [3, 4, 5, 0], steps: [{ attack: 'm1' }, { x: 1, y: 5 }] },
                    { skill: false, dice: [5, 3, 1, 0], steps: [{ x: 1, y: 3 }, { attack: 'm2' }, { x: 0, y: 3 }] },
                    { skill: false, dice: [5, 6, 3, 0], steps: [{ x: 1, y: 3 }, { attack: 'm3' }] }
                ]
            }
        }
    },
    {
        underleaf: ['刑天脱下一只靴子，往水里一倒。', '「是我。」一条金鱼游了出来。'],
        id: 19, name: '走水路', question: '斩蝎这轮，五点骰护身还是赶路？',
        floor: 1, hp: 4,
        playerStart: { x: 0, y: 5 },
        walls: [{ x: 2, y: 0 }, { x: 4, y: 5 }, { x: 4, y: 3 }, { x: 2, y: 2 }, { x: 0, y: 4 }, { x: 2, y: 5 }],
        rolls: [[3, 1, 5], [3, 3, 2], [1, 1, 4], [1, 1, 4]], rerolls: [[6, 6, 2], [4, 6, 2], [3, 1, 6], [2, 3, 4]],
        monsters: [['giantScorpion', 1, 5, 1], ['guardian', 0, 0, 1], ['dragon', 3, 1, 2]],
        routes: {
            xingtianWarrior: {
                hints: ['斩蝎后往右上赶，留到下轮燃血', '燃血追龙，护体要高过五', '免费重投，斩龙后向下退两格', '原骰能破石甲，上走一格'],
                voice: '信不肯下水。我替它试试深浅。',
                lesson: '燃血后只剩一点道行，下轮能免费重投。',
                solution: [
                    { skill: false, dice: [5, 3, 1, 0], steps: [{ attack: 'm1' }, { x: 2, y: 4 }] },
                    { skill: true, dice: [2, 4, 6, 0], steps: [{ x: 3, y: 3 }, { attack: 'm3' }] },
                    { skill: true, dice: [3, 6, 1, 0], steps: [{ attack: 'm3' }, { x: 3, y: 5 }] },
                    { skill: false, dice: [1, 4, 1, 0], steps: [{ x: 3, y: 4 }, { attack: 'm2' }] }
                ]
            },
            swordMaster: {
                hints: ['先蓄势，斩蝎后占住它的格子', '上走两格，用金骰破石甲', '向右一步刺龙，护体二还能撑住', '又是两个一，原地补上最后一剑'],
                voice: '水才没过脚面，谁喊的救命？',
                lesson: '先斩石将，末两轮相同的骰正好斩龙。',
                solution: [
                    { skill: true, dice: [1, 3, 5, 0], steps: [{ attack: 'm1' }, { x: 1, y: 5 }] },
                    { skill: false, dice: [3, 6, 2, 0], steps: [{ x: 1, y: 3 }, { attack: 'm2' }] },
                    { skill: false, dice: [1, 4, 1, 0], steps: [{ x: 2, y: 3 }, { attack: 'm3' }] },
                    { skill: false, dice: [1, 4, 1, 0], steps: [{ attack: 'm3' }] }
                ]
            }
        }
    },
    {
        underleaf: ['信纸鼓起来，墙角伸出一支芦管。', '「小声些。邮差在换气。」'],
        id: 20, name: '过墙', question: '龙藏墙后，哪轮能分击灯魅和白狐？',
        floor: 1, hp: 5,
        playerStart: { x: 1, y: 4 },
        walls: [{ x: 1, y: 3 }, { x: 0, y: 0 }, { x: 5, y: 2 }, { x: 2, y: 4 }, { x: 2, y: 1 }],
        rolls: [[3, 2, 6], [5, 3, 4], [3, 3, 2], [1, 4, 3]], rerolls: [[4, 4, 3], [2, 6, 4], [4, 3, 2], [4, 4, 2]],
        monsters: [['dragon', 1, 1, 1], ['lantern', 4, 0, 1], ['fox', 3, 1, 3]],
        routes: {
            maoshanDaoist: {
                hints: ['墙挡龙，符箓却能打到灯魅和白狐', '想先斩龙，可从墙左侧绕上去', '白狐防四，三点骰只够刺一剑', '四给降伏，足够斩龙也够斩狐'],
                voice: '我把信贴墙上，等风来揭。',
                lesson: '符箓射得远，墙后的龙仍得绕过去打。',
                solution: [
                    { skill: false, dice: [0, 6, 3, 2], steps: [{ attack: 'm2' }, { attack: 'm3' }] },
                    { skill: false, dice: [5, 4, 3, 0], steps: [{ x: 0, y: 2 }, { attack: 'm1' }] },
                    { skill: false, dice: [3, 3, 2, 0], steps: [{ attack: 'm3' }] },
                    { skill: false, dice: [1, 4, 3, 0], steps: [{ attack: 'm3' }] }
                ]
            },
            geomancer: {
                hints: ['斜走刺狐试试，护体七能扛十二', '重投后再刺狐，上走一格斩灯魅', '三点能伤白狐，破不了龙甲', '若把龙留到末轮，四点正好破甲'],
                voice: '墙这边没风。那边谁在吹？',
                lesson: '龙可先斩也可后斩，分击留到第二轮。',
                solution: [
                    { skill: false, dice: [2, 3, 6, 0], steps: [{ x: 2, y: 3 }, { attack: 'm3' }] },
                    { skill: true, dice: [2, 6, 4, 0], steps: [{ attack: 'm3' }, { x: 2, y: 2 }, { attack: 'm2' }] },
                    { skill: false, dice: [3, 3, 2, 0], steps: [{ attack: 'm3' }] },
                    { skill: false, dice: [1, 4, 3, 0], steps: [{ attack: 'm1' }] }
                ]
            }
        }
    },
    {
        underleaf: ['金鱼衔着一条线，线两头都打了结。', '「哪位行行好，替我解开？」'],
        id: 21, name: '两头等', question: '斩了石将，往左躲还是往右退？',
        floor: 1, hp: 3,
        playerStart: { x: 3, y: 5 },
        walls: [{ x: 5, y: 0 }, { x: 0, y: 4 }, { x: 0, y: 5 }, { x: 1, y: 4 }, { x: 5, y: 3 }, { x: 5, y: 1 }, { x: 2, y: 2 }],
        rolls: [[3, 3, 1], [1, 5, 4], [6, 1, 3], [3, 3, 2]], rerolls: [[1, 6, 3], [4, 6, 5], [1, 6, 2], [1, 1, 2]],
        monsters: [['guardian', 4, 4, 1], ['mandrill', 0, 2, 1], ['giantScorpion', 0, 1, 2]],
        routes: {
            geomancer: {
                hints: ['重投破甲，左走两格避开合击', '右挪一步刺蝎，护体五刚好免伤', '六配降伏，向上追山魈两格', '巨蝎退到角落，斜追一步就够'],
                voice: '我在左边等。那头归你。',
                lesson: '护体只有二，退到墙后也能免伤。',
                solution: [
                    { skill: true, dice: [3, 6, 1, 0], steps: [{ attack: 'm1' }, { x: 1, y: 5 }] },
                    { skill: false, dice: [1, 5, 4, 0], steps: [{ x: 2, y: 5 }, { attack: 'm3' }] },
                    { skill: false, dice: [3, 6, 1, 0], steps: [{ x: 2, y: 3 }, { attack: 'm2' }] },
                    { skill: false, dice: [3, 3, 2, 0], steps: [{ x: 1, y: 2 }, { attack: 'm3' }] }
                ]
            },
            xingtianWarrior: {
                hints: ['燃血破甲，右退一步恰剩一点道行', '免费重投，斜进刺魈后向右退', '降伏配三够刺蝎，六给护体', '巨蝎又退，左上斜走一步追击'],
                voice: '我在右边。这鱼倒也不急。',
                lesson: '挨巨蝎一击，换来提前一轮斩山魈。',
                solution: [
                    { skill: true, dice: [1, 6, 3, 0], steps: [{ attack: 'm1' }, { x: 4, y: 5 }] },
                    { skill: true, dice: [4, 6, 5, 0], steps: [{ x: 3, y: 4 }, { attack: 'm2' }, { x: 4, y: 4 }] },
                    { skill: false, dice: [1, 3, 6, 0], steps: [{ x: 3, y: 4 }, { attack: 'm3' }] },
                    { skill: false, dice: [3, 3, 2, 0], steps: [{ x: 2, y: 3 }, { attack: 'm3' }] }
                ]
            }
        }
    },
    {
        underleaf: ['纸上印了两只鞋底。再一看，四只。', '「别动，还有一位没站好呢。」'],
        id: 22, name: '落脚处', question: '山魈要挨两剑，第一剑何时出？',
        floor: 1, hp: 4,
        playerStart: { x: 2, y: 4 },
        walls: [{ x: 5, y: 0 }, { x: 3, y: 3 }, { x: 5, y: 1 }, { x: 3, y: 2 }],
        rolls: [[6, 2, 4], [4, 3, 5], [3, 4, 3], [3, 4, 6]],
        monsters: [['dragon', 2, 2, 1], ['mandrill', 2, 1, 2], ['guardian', 4, 4, 1]],
        routes: {
            swordMaster: {
                hints: ['试试先斩龙退一步，暂不蓄势', '若还没蓄势，五配护体能留六', '若这轮用金骰，刺魈后向右退', '从墙右折回两格，再刺山魈'],
                voice: '有封信在脚下，我一步也不敢挪。',
                lesson: '六点先护身，次轮蓄势，还能原地破局。',
                solution: [
                    { skill: false, dice: [6, 4, 2, 0], steps: [{ attack: 'm1' }, { x: 2, y: 5 }] },
                    { skill: true, dice: [3, 4, 5, 0], steps: [{ attack: 'm3' }, { x: 2, y: 4 }] },
                    { skill: false, dice: [4, 6, 3, 0], steps: [{ attack: 'm2' }, { x: 4, y: 4 }] },
                    { skill: false, dice: [3, 6, 4, 0], steps: [{ x: 2, y: 4 }, { attack: 'm2' }] }
                ]
            },
            maoshanDaoist: {
                hints: ['符箓先刺山魈，护体五能扛十八', '斩石将，走进它让出的格子', '左挪刺龙，再往右退回墙后', '向左两格，六点可再破魈甲'],
                voice: '借一张符，贴上去就能走了。',
                lesson: '先挨三点伤，余下三轮借墙避险。',
                solution: [
                    { skill: false, dice: [0, 6, 4, 2], steps: [{ attack: 'm2' }] },
                    { skill: false, dice: [3, 4, 5, 0], steps: [{ attack: 'm3' }, { x: 4, y: 4 }] },
                    { skill: false, dice: [3, 4, 3, 0], steps: [{ x: 3, y: 4 }, { attack: 'm1' }, { x: 4, y: 4 }] },
                    { skill: false, dice: [3, 6, 4, 0], steps: [{ x: 2, y: 4 }, { attack: 'm2' }] }
                ]
            }
        }
    },
    {
        underleaf: ['石将侧过身，让出一小块空白。', '「她没报过名字。问问她自己呢？」'],
        id: 23, name: '碑上名', question: '石将要挨两剑，第一剑后该退吗？',
        floor: 1, hp: 3,
        playerStart: { x: 2, y: 5 },
        walls: [{ x: 4, y: 4 }, { x: 0, y: 1 }, { x: 3, y: 0 }, { x: 3, y: 5 }],
        rolls: [[4, 3, 2], [1, 3, 3], [3, 2, 5], [5, 2, 4]], rerolls: [[1, 5, 3], [3, 6, 2], [5, 3, 6], [3, 6, 5]],
        monsters: [['lantern', 4, 3, 1], ['guardian', 1, 0, 2], ['dragon', 3, 1, 1]],
        routes: {
            xingtianWarrior: {
                hints: ['灭灯后上走两格，护体四扛十一', '免费重投，斩龙后撤回起点', '再重投，六点轻功够斜进斜退', '原骰就够，向左上追石将一步'],
                voice: '我挨个儿念过去，石头都答应了。',
                lesson: '只剩一点道行，进和退各留三点轻功。',
                solution: [
                    { skill: false, dice: [4, 2, 3, 0], steps: [{ attack: 'm1' }, { x: 2, y: 3 }] },
                    { skill: true, dice: [3, 6, 2, 0], steps: [{ attack: 'm3' }, { x: 2, y: 5 }] },
                    { skill: true, dice: [5, 6, 3, 0], steps: [{ x: 3, y: 4 }, { attack: 'm2' }, { x: 4, y: 5 }] },
                    { skill: false, dice: [5, 4, 2, 0], steps: [{ x: 3, y: 4 }, { attack: 'm2' }] }
                ]
            },
            maoshanDaoist: {
                hints: ['符箓先斩龙，护体四能挡灯魅', '原地灭灯，保住三点道行', '向上一步刺石将，损两点也能活', '石将还在射程内，不必再赶路'],
                voice: '你问的是收信人，别挨个点将。',
                lesson: '三点道行能挨一击，下轮原地再刺。',
                solution: [
                    { skill: false, dice: [0, 4, 3, 2], steps: [{ attack: 'm3' }] },
                    { skill: false, dice: [1, 3, 3, 0], steps: [{ attack: 'm1' }] },
                    { skill: false, dice: [3, 5, 2, 0], steps: [{ x: 2, y: 4 }, { attack: 'm2' }] },
                    { skill: false, dice: [5, 4, 2, 0], steps: [{ attack: 'm2' }] }
                ]
            }
        }
    },
    {
        underleaf: ['金鱼叼着信，轻轻碰了碰她的指头。', '「给我的？可我就是写信的人呀。」'],
        id: 24, name: '收信人', question: '蓄势和重投，谁能更早斩山魈？',
        floor: 1, hp: 5,
        playerStart: { x: 2, y: 5 },
        walls: [{ x: 1, y: 4 }, { x: 1, y: 1 }, { x: 4, y: 2 }, { x: 3, y: 1 }],
        rolls: [[4, 6, 1], [3, 4, 2], [2, 4, 4], [3, 2, 2]], rerolls: [[2, 6, 2], [3, 2, 1], [3, 6, 5], [2, 6, 1]],
        monsters: [['dragon', 0, 4, 2], ['flyingHead', 2, 1, 1], ['mandrill', 1, 0, 1]],
        routes: {
            swordMaster: {
                hints: ['蓄势刺龙，六点护身再留作金骰', '往上一步，先用金骰斩山魈', '龙还在射程内，护体五会损一点', '向上追飞头一步，降伏三足够'],
                voice: '剑尖磨秃了，只好留一格空着。',
                lesson: '把斩龙的两剑分开，中间用金骰斩山魈。',
                solution: [
                    { skill: true, dice: [1, 4, 6, 0], steps: [{ attack: 'm1' }, { x: 2, y: 4 }] },
                    { skill: false, dice: [2, 6, 4, 0], steps: [{ x: 2, y: 3 }, { attack: 'm3' }] },
                    { skill: false, dice: [2, 4, 4, 0], steps: [{ attack: 'm1' }] },
                    { skill: false, dice: [3, 2, 2, 0], steps: [{ x: 2, y: 2 }, { attack: 'm2' }] }
                ]
            },
            geomancer: {
                hints: ['试试先追飞头，刺完往下退一格', '回到起点刺龙，先别重投', '补上斩龙的一剑，护体五扛山魈', '若把山魈留到末轮，重投取六'],
                voice: '这格归谁？我算了四回，都是你。',
                lesson: '若先用两轮斩龙，第三轮重投可余三点。',
                solution: [
                    { skill: false, dice: [6, 4, 1, 0], steps: [{ x: 2, y: 3 }, { attack: 'm2' }, { x: 2, y: 4 }] },
                    { skill: false, dice: [3, 4, 2, 0], steps: [{ x: 2, y: 5 }, { attack: 'm1' }] },
                    { skill: false, dice: [2, 4, 4, 0], steps: [{ attack: 'm1' }] },
                    { skill: true, dice: [2, 6, 1, 0], steps: [{ attack: 'm3' }] }
                ]
            }
        }
    }
];
