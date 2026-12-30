// D 羽调式。d f g a c 为 D3 至 C4，D F G A C 为高八度，H 是 D5。
// 偶尔用 e（降 E4）倚向 D4。音效也沿用这组五声音阶。
export const PENTATONIC_HZ = [
    146.83, 174.61, 196.00, 220.00, 261.63,
    293.66, 349.23, 392.00, 440.00, 523.25,
    587.33, 698.46, 783.99
];

// 落款《挑芯》。低八度起《墨痕》问句，挑起 A4–D5。离线实录编曲与设备回退共用。
// [起音秒数, 五声音阶下标, 力度, 时长秒数, 起音偏移音分]
export const LAMP_PHRASE = [
    [0,     0, 0.65, 1.42],
    [0.112, 3, 0.44, 1.18],
    [0.248, 4, 0.54, 0.29],
    [0.454, 5, 0.94, 1.61, -35],
    [0.802, 8, 0.28, 0.77],
    [0.948, 10, 0.56, 1.07, -20]
];

const ACT_RATIOS = [1, 0.94387, 1.05946, 1.12246];
export const PHRASE_STEPS = 32;
export const THEMES = {
    title:   { stepMs: 360, pluck: 1.12, bass: 1.72, breath: 1.64, gain: 0.22, drum: 0.12 },
    reading: { stepMs: 385, pluck: 1.38, bass: 2.04, breath: 1.94, gain: 0.19, drum: 0 },
    tale:    { stepMs: 425, pluck: 1.44, bass: 2.12, breath: 2.08, gain: 0.18, drum: 0 },
    explore: { stepMs: 275, pluck: 0.46, bass: 0.74, breath: 1.08, gain: 0.18, drum: 0.19 },
    boss:    { stepMs: 215, pluck: 0.34, bass: 0.54, breath: 0.92, gain: 0.21, drum: 0.27 }
};

// 《墨痕》以 D–A–C / G–F–D 为问答。每行四组八分音符，点为休止。
// 低弦、箫、钟按起音位置单列。X 为鼓心，o 为弱鼓，+ 为木鱼。
const PHRASES = {
    // 《引线》。先是灯下穿针的两次迟疑，街上水声渐紧，再由竹管把旋律交还给低弦。
    // 八句之间不断拍。每句四小节，可在翻页或回看信件时从任一小节继续听。
    reading: [
        {
            qin: '...a.cD. .....G.. F..D.... ...c.a..',
            bass: { 1: 'D', 10: 'a', 19: 'F', 27: 'D' },
            xiao: { 7: 'G', 14: 'F', 22: 'D' }, bell: { 30: 'A' }
        },
        {
            qin: 'd..a.D.. A.C..H.. ...CA... ..G..D..',
            bass: { 1: 'a', 9: 'F', 16: 'G', 26: 'a' },
            xiao: { 0: 'g', 6: 'c', 17: 'D', 24: 'a' }
        },
        {
            qin: '..G..... a.c.D... ..F.G..A .GD.....',
            bass: { 0: 'G', 12: 'F', 20: 'D', 29: 'a' },
            xiao: { 1: 'a', 9: 'G', 14: 'D', 28: 'f' }, bell: { 6: 'H' }
        },
        {
            qin: '.F..G..D ....c... ...a.c.g .f.d....',
            bass: { 0: 'D', 6: 'C', 16: 'G', 23: 'F', 27: 'D' },
            xiao: { 4: 'c', 11: 'a', 16: 'g', 26: 'D' }
        },
        {
            qin: 'd.a.c.a. .D..eDC. A.G....F .D.ca...',
            bass: { 0: 'D', 7: 'F', 14: 'G', 19: 'a', 24: 'D' },
            xiao: { 0: 'F', 5: 'G', 13: 'a', 23: 'c' }, bell: { 20: 'A' }
        },
        {
            qin: '..g.a.cD ...F.G.A C..HCA.. G..A..G.',
            bass: { 2: 'G', 8: 'a', 15: 'D', 23: 'F', 29: 'a' },
            xiao: { 0: 'D', 9: 'c', 17: 'a', 22: 'D', 28: 'G' }
        },
        {
            qin: 'F..D..c. .a.g.... ...d..a. c..D....',
            bass: { 0: 'F', 9: 'G', 15: 'a', 26: 'D' },
            xiao: { 2: 'G', 7: 'F', 14: 'D', 24: 'g' }, bell: { 20: 'H' }
        },
        {
            qin: '...a.cD. .....G.. .FD..... .a......',
            bass: { 0: 'D', 11: 'G', 16: 'a', 24: 'D' },
            xiao: { 6: 'a', 12: 'g', 18: 'f', 24: 'd' }, bell: { 27: 'D' }
        }
    ],
    // 《留座》。先听《墨痕》的答句，隔两声木响才等来问句。末段把这两声敲到门上。
    tale: [
        {
            qin:   'G..F..D. ........ a..c..D. ...F.D..',
            pulse: '........ ++...... ........ ........',
            bass: { 0: 'D', 9: 'a', 16: 'F', 23: 'G', 29: 'D' },
            xiao: { 5: 'a', 10: 'd', 13: 'a', 16: 'c', 22: 'g', 27: 'a' }
        },
        {
            qin:   '.a..D... .a..F... c..D..ca ...g.d..',
            bass: { 0: 'D', 6: 'a', 11: 'F', 16: 'C', 22: 'G', 28: 'a' },
            xiao: { 2: 'f', 7: 'g', 13: 'a', 20: 'F', 25: 'D' }
        },
        {
            qin:   'G..F..D. A..G..F. ..A.C.H. ..C.A...',
            pulse: '........ ........ ++...... ........',
            bass: { 1: 'D', 8: 'F', 14: 'G', 20: 'a', 26: 'D' },
            xiao: { 0: 'g', 6: 'a', 12: 'D', 19: 'F', 24: 'D', 28: 'c' }
        },
        {
            qin:   '........ .F.D.... c...a..g ...f..d.',
            bass: { 0: 'C', 7: 'G', 13: 'F', 20: 'a', 25: 'D' },
            xiao: { 0: 'G', 3: 'F', 6: 'D', 11: 'a', 17: 'g', 22: 'f', 27: 'd' },
            bell: { 15: 'A' }
        },
        {
            qin:   '..d.a.c. D..F..G. A..C..HA .G..F.D.',
            bass: { 0: 'D', 7: 'a', 12: 'F', 16: 'G', 20: 'a', 25: 'C', 30: 'D' },
            xiao: { 0: 'a', 5: 'c', 9: 'D', 14: 'F', 20: 'G', 24: 'D', 29: 'a' }
        },
        {
            qin:   'D..A..C. ........ G..F..D. ...a.D..',
            pulse: '........ ++...... ........ ........',
            bass: { 0: 'D', 7: 'a', 14: 'G', 22: 'F', 28: 'D' },
            xiao: { 4: 'F', 10: 'g', 13: 'f', 16: 'd', 21: 'a', 26: 'D' },
            bell: { 24: 'H' }
        }
    ],
    title: [
        // 卷首。第一句由独弦发问，箫声穿过后半句。
        {
            qin:   'D..A.C.. ..G.F... D....c.. .a......',
            bass: { 2: 'D', 14: 'a', 24: 'F' }, xiao: { 8: 'D', 22: 'G' }, bell: { 18: 'H' }
        },
        {
            qin:   '..d.a.c. ....g.f. d....... .f.g.a..',
            bass: { 0: 'a', 12: 'C', 21: 'D' }, xiao: { 1: 'A', 15: 'F', 20: 'D' }
        },
        {
            qin:   'c.D...A. C...H... .C.A.G.. ....F...',
            bass: { 0: 'F', 7: 'G', 18: 'a' }, xiao: { 4: 'G', 12: 'A', 26: 'D' },
            bell: { 23: 'C' }
        },
        {
            qin:   'a....... ...D..c. ...g.a.. d.......',
            bass: { 6: 'D', 17: 'F', 28: 'd' }, xiao: { 2: 'D', 8: 'F', 20: 'G' },
            bell: { 15: 'A' }
        },
        {
            qin:   '.D.AC... .G..FD.. ..a.c.D. .F.G..A.',
            bass: { 0: 'd', 8: 'C', 16: 'a', 24: 'G' }, xiao: { 5: 'F', 15: 'D', 25: 'C' }
        },
        {
            qin:   'H....C.A ...G.F.. ..D..c.. d.......',
            bass: { 2: 'D', 10: 'F', 20: 'a' }, xiao: { 4: 'A', 12: 'D' },
            bell: { 26: 'D' }
        }
    ],
    explore: [
        // 入画。木鱼避开琴的重音，低弦与鼓在句末让出空间。
        {
            qin:   'D.AC..G. F.D...a. .c.D.G.. F..D....',
            pulse: 'X...+..o ....X... ..+.o... X....+..',
            bass: { 0: 'D', 6: 'C', 12: 'A', 20: 'F', 26: 'D' }, xiao: { 14: 'G' }
        },
        {
            qin:   '.a.cD... G.F.D..c .a.g..f. ...g.a..',
            pulse: 'o...X... ..+...o. X....+.. ..o.....',
            bass: { 2: 'A', 8: 'F', 16: 'C', 24: 'D' }, xiao: { 5: 'D', 23: 'A' }
        },
        {
            qin:   'd..ac.g. f...d... ..D.FG.. A..C.A..',
            pulse: 'X.+...o. ...o.... X....+.o ..X....+',
            bass: { 0: 'd', 10: 'F', 18: 'G', 26: 'A' }, bell: { 14: 'A' }
        },
        {
            qin:   '...G..F. D....c.. a...g... .f..d...',
            pulse: '..o..... X.....+. ....o... ..+.....',
            bass: { 0: 'C', 12: 'A', 24: 'D' }, xiao: { 0: 'C', 9: 'A', 17: 'F', 26: 'D' }
        },
        {
            qin:   'D.A.C..H .C.AG.F. D...a.c. D..F..G.',
            pulse: 'X..o..+. X...o... .+..X... ..+..o..',
            bass: { 0: 'D', 7: 'F', 12: 'G', 18: 'D', 26: 'C' }, xiao: { 21: 'A' }
        },
        {
            qin:   '.A..G.F. .D.c..a. ..g.f... d.......',
            pulse: 'o..+..X. ....o... X....+.. ....o...',
            bass: { 1: 'F', 9: 'D', 15: 'C', 23: 'd' }, xiao: { 4: 'D', 20: 'G' }, bell: { 26: 'D' }
        }
    ],
    boss: [
        // 镇魂。鼓点从 3+3+2 转为切分，第四句突然抽去密鼓。
        {
            qin:   'DAC..G.F D..a.cD. .A.C.H.. C.A.G...',
            pulse: 'X..o..X. ..+..o.X ..o.X..+ X..o..o.',
            bass: { 0: 'D', 6: 'C', 11: 'A', 16: 'D', 23: 'F', 28: 'G' }, bell: { 9: 'D' }
        },
        {
            qin:   'F.D.eD.. .a.cD.G. F.D..a.. d.a.c...',
            pulse: 'X..o.+.o X..X...o ..+.X.o. .o..X...',
            bass: { 2: 'F', 8: 'D', 13: 'G', 20: 'C', 26: 'A' }, xiao: { 16: 'G' }
        },
        {
            qin:   '.d.ac..g f.d..a.c D.F.GA.C .H..A...',
            pulse: 'X.+.X..o ..X.+..o X..o..X. ..oX..+.',
            bass: { 0: 'd', 8: 'C', 16: 'D', 22: 'F', 27: 'A' }, bell: { 29: 'C' }
        },
        {
            qin:   'G...F... ..eD.... .a..c.D. ...G.F..',
            pulse: 'X....... ...o..+. ....X... .o....o.',
            bass: { 0: 'C', 9: 'D', 18: 'A', 25: 'F' }, xiao: { 3: 'A', 12: 'D', 23: 'C' }
        },
        {
            qin:   'D.AC..H. C.AG.FD. .D.FG.A. C.H..CA.',
            pulse: 'X..X..o. .+.oX... X..o.X.+ X.o..Xo.',
            bass: { 0: 'D', 6: 'A', 12: 'G', 16: 'F', 22: 'A', 26: 'C' }, bell: { 15: 'D' }
        },
        {
            qin:   'G.F.D.eD ...a.c.. .g..f.d. ....a...',
            pulse: 'X..o..X. .o..+..o X..o...+ ..X.....',
            bass: { 0: 'G', 4: 'F', 10: 'D', 18: 'C', 26: 'd' }, xiao: { 8: 'A', 21: 'D' }
        }
    ]
};

// 同一段低弦、箫与锣鼓，琴在复现时换一句答腔。前两行是两次弹奏，绝不合奏。
function verse(qin, reply, pulse, bass, xiao, bell) {
    return [{ qin, pulse, bass, xiao, bell }, { qin: reply, pulse, bass, xiao, bell }];
}

// 各地两段，每段各写初奏和复奏。首段起探索，次段起首领。
const districts = [
    // 白芦渡口。两急一轻敲船底，隔水回桨。
    [
        verse('d..a.c.. ....G.F. D...a.c. ..D.....',
              'D..A.C.. ..G.F... .a.cD... g..f..d.',
              '.++..o.. ........ .++..o.. ...o....',
              { 0: 'd', 8: 'a', 16: 'D', 24: 'a' }, { 6: 'D', 25: 'A' }),
        verse('D.a..c.D ...A.G.. F.D..a.c ...g.fd.',
              'a.c..D.F ...D.c.. a.c..G.F ..D...d.',
              'X...o..+ ..X...o. X...o..+ ..o.....',
              { 0: 'D', 7: 'G', 16: 'F', 23: 'C' }, { 9: 'G', 25: 'D' })
    ],
    // 青篁纸坊。碓起碓落，竹帘错开半拍。
    [
        verse('.D.D..a. .cD..D.. .G.G..F. D...c...',
              '.a.a..c. .DF..G.. .A.G..F. .D.c.a..',
              '+...X..+ ...o..+. +...X..+ ..o...+.',
              { 1: 'D', 9: 'a', 17: 'G', 25: 'D' }, { 13: 'F' }),
        verse('D..DD.G. .F..FF.a c..cD.F. .G..D...',
              'd..da.c. .D..DF.G A..AG.F. .D..a.c.',
              'X.+..o.. X.+...o. X.+..o.. X..o.+..',
              { 0: 'D', 6: 'G', 12: 'F', 20: 'C', 26: 'D' }, { 23: 'A' })
    ],
    // 晒经山寺。先响钟，箫落在钟的尾音里，末板空出来。
    [
        verse('....D..a ....c.D. ..G...F. D.......',
              '..a..c.D ...F..G. ..A.C... .G.F.D..',
              '...+.... ...+.... ...+.+.. ........',
              { 2: 'd', 13: 'a', 22: 'F', 26: 'D' }, { 7: 'G', 18: 'A' }, { 0: 'D', 24: 'A' }),
        verse('d.a.D... ..eD..F. G...F.D. ...a.d..',
              'D.A.C... ..HG..A. G..FD... ..eD....',
              'X...+... X..+.+.. o...+... ...+..+.',
              { 0: 'd', 8: 'D', 16: 'G', 23: 'D' }, { 5: 'A', 19: 'D' }, { 12: 'D' })
    ],
    // 枯槐荒驿。三、二、三的蹄声跑上坡，转回一声长箫。
    [
        verse('d..f.ga. c..D.FG. A..G.FD. c...a...',
              'a..c.DF. G..A.CA. G..D.ca. .g.fd...',
              'X..+..o. X..+..o. X..+..o. ....+...',
              { 0: 'd', 8: 'F', 16: 'A', 24: 'D' }, { 22: 'G' }),
        verse('D.aD..c. F.DF..G. A.GA..C. A.G.F.D.',
              'a.da..g. c.ac..D. F.DG..A. F.D.c.a.',
              'X..o.+.. X..o.+.. X..o.+.. X..o..+.',
              { 0: 'D', 5: 'a', 8: 'F', 16: 'A', 23: 'G', 30: 'D' }, { 12: 'D' })
    ],
    // 霜花盐井。自高向低逐级坠落，井底迟来的回声。
    [
        verse('C.A...G. .F.D.... c..a..g. f...d...',
              'H..CA... G.FD.... .c.a.... g.fd....',
              '....+... ....o... .+...o.. .....X..',
              { 4: 'A', 11: 'F', 19: 'D', 28: 'd' }, { 1: 'A', 25: 'D' }, { 15: 'C' }),
        verse('a..g.fd. ...d.a.c D...c.a. .g.f..d.',
              'F..D.ca. ...g.a.c D..F.GA. .C.A..D.',
              'X.....X. .o..+... X.....X. .o..+...',
              { 0: 'a', 6: 'd', 15: 'C', 22: 'F', 30: 'd' }, { 9: 'D' }, { 18: 'A' })
    ],
    // 红绡戏楼。梆子托起高腔，亮相处停一板。
    [
        verse('..A.CAG. A...G.FD ........ .F.GA.C.',
              '.GA.CH.. C.A..G.F D....... .a.cD.F.',
              '+....+.o X..+..+. ...+.... X..+..o.',
              { 0: 'a', 8: 'A', 14: 'D', 24: 'F' }, { 3: 'G', 16: 'A' }),
        verse('A.CA.G.. ..A.C.H. C...A.GF D...eD..',
              'F.GF.D.. ..G.A.C. H.C.AG.. F..GD...',
              'X..+..X. o..+..X. ..+.o..+ X.....o.',
              { 0: 'A', 6: 'G', 13: 'C', 19: 'A', 24: 'D' }, { 8: 'A' }, { 16: 'H' })
    ],
    // 苦杏药谷。煎药慢火，只在箫句间落几颗散音。
    [
        verse('f...g.a. ....c... .D.F..G. ...F.D..',
              'a.g.f... ..a.c.D. ....F... .G.F.D..',
              '.......o ......+. .......o ........',
              { 0: 'F', 10: 'a', 18: 'D', 25: 'G' }, { 1: 'D', 9: 'F', 16: 'G', 24: 'A' }),
        verse('a.c.D... .c.a.g.. f...g.a. c..F.D..',
              'F.G.A... .G.F.D.. c...D.F. G..c.a..',
              'o.o..+.. ....X... o.o..+.. ....X...',
              { 0: 'a', 8: 'D', 12: 'C', 16: 'F', 25: 'D' }, { 5: 'G', 19: 'F', 26: 'D' })
    ],
    // 青萤鬼市。避开正拍，低语突然抬高，半音滑回主音。
    [
        verse('...a.c.. .eD..a.. .g..A..C ..eD..d.',
              '...d.f.. .ac..D.. .F..C..A ..GF..D.',
              '..+....o ...+..+. ...o..+. .+....o.',
              { 0: 'a', 8: 'D', 17: 'g', 24: 'a' }, { 4: 'A', 14: 'D' }),
        verse('.D.eD..a .c.D..F. .G.A.CA. ..G.eD..',
              '.A.CA..G .F.D..a. .g.a.cD. ..F.eD..',
              'o.+..X.. ..+..X.o ..+..X.. .o.+..X.',
              { 0: 'D', 7: 'a', 13: 'F', 20: 'G', 27: 'D' }, { 10: 'G' }, { 24: 'C' })
    ],
    // 碎银镜湖。钟声两侧，琴从尾到头照原路返回。
    [
        verse('d..a.c.. .D.F...G G...F.D. ..c.a..d',
              'D..G.A.. .C.A...F F...A.C. ..A.G..D',
              '..o...+. ........ ........ .+...o..',
              { 0: 'd', 8: 'A', 23: 'A', 31: 'd' }, { 4: 'D', 21: 'D' }, { 14: 'H' }),
        verse('D.c.a..g .f..g.ac ca.g..f. g..a.c.D',
              'A.G.F..D .c..D.FG GF.D..c. D..F.G.A',
              'X..o..+. ..o..X.. ..X..o.. .+..o..X',
              { 0: 'D', 7: 'G', 12: 'a', 19: 'a', 24: 'G', 31: 'D' }, { 2: 'F', 25: 'F' })
    ],
    // 丹门雪关。空五度，长气口，风停后再敲更。
    [
        verse('d.....a. ....D..A ......C. ..G.F.D.',
              'D.....A. ....H..C ......A. ..F.D.a.',
              'X....... ..+..... .......o ....+...',
              { 0: 'd', 12: 'a', 22: 'D', 29: 'd' }, { 3: 'A', 16: 'D', 24: 'G' }),
        verse('d.a..d.a ..D..... ..eD..a. .c..a.d.',
              'D.A..D.A ..C..... ..HG..F. .D..c.a.',
              'X..o.... X..o.... X..o.... X..o..X.',
              { 0: 'd', 8: 'a', 16: 'D', 24: 'a', 30: 'd' }, { 11: 'F', 20: 'A' }, { 6: 'D' })
    ],
    // 沉钟龙宫。重鼓在前，铜钟在后，琴从低音区逆流而上。
    [
        verse('..d..g.a .....c.D ..F.G... .A..C.A.',
              '..a..c.D .....G.F ..D.c... .a..g.d.',
              'X..o..X. ....o... X..o..X. ....o...',
              { 0: 'd', 6: 'g', 12: 'a', 16: 'D', 24: 'G' }, { 9: 'D' }, { 4: 'D', 21: 'A' }),
        verse('d...d.a. c..D.F.G A..C.A.. G.F.D...',
              'a...a.c. D..F.G.A H..C.A.. G.D.d...',
              'X.o.X..o ..X.X..o X..o..X. X..o..X.',
              { 0: 'd', 4: 'd', 10: 'F', 16: 'A', 23: 'G', 28: 'D' }, { 7: 'D' }, { 25: 'D' })
    ],
    // 白墙画院。渡口的敲击回到卷首《墨痕》，收在一根空弦上。
    [
        verse('D..A.C.. ..G.F... D..c..a. ..g.f.d.',
              'd..a.c.. ..g.f... d..a..D. ..F.G.A.',
              '.++..o.. ........ ...+..+. ........',
              { 2: 'D', 9: 'G', 17: 'F', 24: 'd' }, { 6: 'A', 14: 'D', 25: 'G' }, { 22: 'C' }),
        verse('D.AC..G. F.D...d. a.c.D..F G.A.C.H.',
              'H.CA..G. F.D...A. G.F.D..c a.g.f.d.',
              'X...+..o X..o..+. X..+...o X..o....',
              { 0: 'D', 6: 'G', 12: 'd', 18: 'C', 25: 'A' }, { 10: 'F', 22: 'G' }, { 29: 'H' })
    ]
];

// 守灯。留命压低琴声，护送逐次上行。两种走法都听得到引路人敲门的节拍。
const [knock, vigil] = verse(
    'a.a..... .g..f.d. a.a..... ..c.D...',
    'D.D..... .c..a.g. D.D..... ..F.D...',
    '...+..o. .....+.. ...+..o. .....+..',
    { 0: 'a', 8: 'd', 16: 'a', 24: 'D' }, { 4: 'D', 20: 'F' }, { 11: 'A' }
);
const [carry, arrival] = verse(
    '..d.a..c D....... ..F.G..A C..A.G..',
    '..A.C..H C....... ..G.F..D c..a.d..',
    '++..o... .X....o. ++..o... .X....o.',
    { 1: 'd', 8: 'D', 17: 'G', 24: 'C', 28: 'A' }, { 6: 'A', 13: 'D', 23: 'G' }
);

// 这里只编排乐句引用。探索一轮 88 秒，首领 68.8 秒，守灯 105.6 秒。
const regional = districts.map(([[a, a2], [b, b2]]) => {
    const [m, n, o, p, q, r] = PHRASES.explore;
    const [u, v, w, x, y, z] = PHRASES.boss;
    return {
        explore: [a, m, b, n, o, a2, p, b2, q, r],
        boss: [b, u, a2, v, w, b2, x, a, y, z],
        spare: [knock, a, m, carry, b, p, vigil, a2, o, arrival, b2, r],
        escort: [carry, b, m, knock, a, n, arrival, b2, p, vigil, a2, r]
    };
});

// 主卷《夜渡》。头两句认路，中段让旧主题答话，末句落回 D。
// 一章一组问答，共用《墨痕》的六句。! 是低锣，只在转折处落一次。
const road = [
    // 初入江湖至山魈岭。渡口听见一声木鱼，箫从两侧把低弦托起。
    [
        verse('d...a..c D....... ..G.F..D .....c.a',
              '.D..A..C A..G.... ..F.D..c ..a..g.f',
              '....+..o X....... ..+..... .o..+...',
              { 0: 'd', 8: 'D', 19: 'G', 28: 'C' }, { 2: 'a', 11: 'D', 24: 'F' }),
        verse('..a..D.. ..F.G.a. c..D..F. .G....A.',
              '..G..F.. D...c.a. g..f..d. .a....d.',
              'o..+.... ..X...o. ....+... ..+..o..',
              { 1: 'D', 8: 'F', 16: 'C', 24: 'G' }, { 5: 'g', 13: 'D', 26: 'a' }, { 20: 'H' })
    ],
    // 五毒窟、幽冥道。断句与降 E 倚音，重音推迟半拍。
    [
        verse('...f..ga ...c...a eD..a.g. ..d.....',
              '...F..GA ...C...A FD..c.a. ..d....a',
              '.o..+... .X....+. ..+....o X...+...',
              { 0: 'F', 7: 'g', 13: 'C', 17: 'D', 24: 'd' }, { 2: 'D', 10: 'a', 22: 'g' }),
        verse('G...F.D. .eD...a. ...g..f. ..D.c.a.',
              'd...g.a. .cD...F. .G.A..C. ..A.G.F.',
              'o..+.... ...X..o. .o.+.... X....+..',
              { 0: 'G', 6: 'D', 14: 'a', 21: 'F', 27: 'C' }, { 3: 'f', 12: 'D', 23: 'a' })
    ],
    // 罗刹寨、修罗场。短促的低弦交替，入寨后鼓声由远及近。
    [
        verse('d..d.a.d ..c..D.. d..d.g.d ..a..c.D',
              'D..D.A.D ..G..F.. D..D.c.D ..a..g.f',
              'X..o..+. ..X..o.. X..o..+. ..X..o..',
              { 0: 'd', 5: 'a', 10: 'C', 16: 'G', 22: 'a', 29: 'D' }, { 7: 'F', 24: 'D' }),
        verse('a.cD..G. F.D..... ..g.a.c. eD..F.G.',
              'C.A..GF. .D..c... ..A.G.F. D...a.d.',
              'X....+.. ...o..X. ....+..o .o.X....',
              { 0: 'a', 8: 'F', 16: 'd', 23: 'C', 28: 'G' }, { 4: 'g', 12: 'D', 21: 'F' })
    ],
    // 万箭阵与鬼门关。先听见钟，再听见卷首的问句从高处落下。
    [
        verse('..H..C.A ..G..... .F..D.ca ...d....',
              '..D..F.G ..A..... .G..F.Dc ...a.d..',
              '......o. ....+... X.....+. ..o.....',
              { 1: 'D', 9: 'C', 16: 'F', 23: 'a', 27: 'd' }, { 5: 'a', 12: 'F', 22: 'D' }, { 0: 'H', 29: 'D' }),
        verse('d.a...cD ..G.F.D. .a....c. ..eD....',
              'D.A...CH ..C.A.G. .F....D. ..ad....',
              '..o...+. X...o... ..o....+ ....X...',
              { 0: 'd', 7: 'D', 14: 'F', 20: 'C', 27: 'D' }, { 3: 'c', 11: 'g', 17: 'a', 29: 'd' })
    ]
];

const dragons = [
    // 乱葬岗。独龙压低身子，第三小节才露出爪牙。
    [
        verse('d....... a..cD... .D.a.cD. ..G..F.D',
              'D....... A..CA... .G.F.Dc. ..a..g.d',
              'X..!...o ..X...+. X..o..X. .o..+.o.',
              { 0: 'd', 8: 'a', 13: 'D', 19: 'C', 26: 'G' }, { 5: 'D', 15: 'a', 24: 'g' }),
        verse('g.g.fd.. .D.c..a. eD.a.d.. .g.f..d.',
              'G.G.FD.. .A.G..F. eD.c.a.. .G.F..D.',
              'X.+..o.. ...X.o+. X....o.X ..+.X..o',
              { 0: 'G', 5: 'D', 11: 'C', 17: 'a', 23: 'G', 30: 'D' }, { 6: 'a', 21: 'D' })
    ],
    // 龙门。上下两条龙隔水相答，第二次互换音区。
    [
        verse('DA.C.... ...d.a.c .D.G.A.. ..a.g.f.',
              'da.c.... ...D.A.C .A.G.F.. ..D.c.a.',
              'X..X..!. o..X..o. .X..o.+. o..X..o.',
              { 0: 'D', 4: 'C', 11: 'd', 16: 'G', 23: 'F', 27: 'D' }, { 2: 'a', 9: 'F', 22: 'D' }),
        verse('.G.ACH.. C.AG.... ...f.ga. c.D..eD.',
              '.a.cD... a.gf.... ...F.GA. C.A..FD.',
              'X..o..X. .o..+.o. X..o..X. .o.+.o.X',
              { 0: 'G', 8: 'C', 17: 'F', 23: 'a', 30: 'D' }, { 6: 'G', 13: 'a', 25: 'D' }, { 15: 'H' })
    ],
    // 终卷。琴先问，低锣掩去第二个鼓点。尾句抽空一拍，留给出剑声。
    [
        verse('D..AC.H. ...CA.G. F..D..c. .a..eD..',
              'd..ac.D. ...GA.C. A..G..F. .D..ad..',
              'X..o.!.. ...X..o. X.+.o..X ..o.X...',
              { 0: 'D', 3: 'a', 10: 'C', 16: 'F', 22: 'G', 29: 'D' }, { 2: 'a', 9: 'D', 18: 'F', 27: 'g' }),
        verse('.d.d.a.c D.FG..A. .D.A..HC A..G....',
              '.D.D.A.C A.GF..D. .d.a..cD c..a....',
              'X.X..o.. X..o.X.X ..X..o.. X..o..+.',
              { 1: 'd', 6: 'a', 11: 'F', 17: 'D', 23: 'G', 27: 'C' }, { 4: 'D', 14: 'a', 21: 'G' }, { 29: 'H' })
    ]
];

function arrange(theme, [[call, returnCall], [answer, returnAnswer]]) {
    const [a, b, c, d, e, f] = PHRASES[theme];
    return [call, answer, a, b, returnCall, c, d, returnAnswer, e, f];
}

const journeys = road.map(parts => arrange('explore', parts));
const encounters = dragons.map(parts => arrange('boss', parts));

export function scoreFor(theme, region, puzzleKind, actIndex) {
    const local = Number.isInteger(region) && regional[region];
    if (local && theme === 'boss') return local.boss;
    if (local && theme === 'explore') {
        return puzzleKind === 'spare' || puzzleKind === 'escort' ? local[puzzleKind] : local.explore;
    }
    if (region == null && Number.isInteger(actIndex)) {
        if (theme === 'explore' && journeys[actIndex]) return journeys[actIndex];
        if (theme === 'boss' && encounters[actIndex - 1]) return encounters[actIndex - 1];
    }
    return PHRASES[theme];
}

// 直接换章与同地守灯连奏。经古祠或手记后按曲目分别恢复小节。
export function continuesScore(previous, next, region) {
    if (previous === next) return true;
    if (region == null && journeys.includes(previous) && journeys.includes(next)) return true;
    const local = regional[region];
    return !!local && ((previous === local.spare && next === local.escort)
        || (previous === local.escort && next === local.spare));
}

function pitch(note, transpose) {
    if (!note || note === '.') return 0;
    const hz = note === 'e' ? 311.13 : PENTATONIC_HZ['dfgacDFGACH'.indexOf(note)];
    return hz * transpose;
}

// 音乐中段转急，最后两句退回远处。用小节重音带出呼吸，不向战斗骰子借随机数。
const readingPhrases = [0.96, 0.94, 0.89, 0.98, 1.12, 1.17, 1, 0.85];
const readingBeat = [1.08, 0.89, 0.96, 0.99, 1, 0.79, 0.93, 0.77];

export function readingAccent(step) {
    const line = Math.floor(step / PHRASE_STEPS) % readingPhrases.length;
    return readingPhrases[line] * readingBeat[step % 8];
}

// 强弱拍只作用在录音音源的增益上，精简设备不为每个力度生成一份新 PCM。
const phrasing = [0.94, 0.90, 1.04, 1.02, 1.1, 0.93, 0.82, 1.05, 1.13, 0.87, 1.01, 0.86];
const touch = [1.06, 0.84, 0.98, 1.04, 0.93, 0.83, 1, 0.80];

export function noteEnvelope(theme, step, kind, frequency) {
    const battle = theme === 'explore' || theme === 'boss';
    if (!battle) return { gain: kind === 'qin' ? 1.5 : 1 };
    const accent = phrasing[Math.floor(step / PHRASE_STEPS) % phrasing.length] * touch[step % 8];
    const boss = theme === 'boss';
    if (kind === 'xiao') return { gain: 1.29 * accent, length: 1.82 };
    if (kind === 'drum') return { gain: 1.13 * accent };
    if (kind !== 'qin') return { gain: 1 };
    // 右手略迟于低弦。弱拍收短，强拍让弦声越过下一音。
    if (frequency <= 155) return { gain: 1.09 * accent, length: boss ? 1.02 : 1.47 };
    return { gain: 1.24 * accent, length: (boss ? 0.78 : 1.06) * accent, delay: step % 2 ? 0.027 : 0.014 };
}

export function scoreStep(theme, step, actIndex = 0, phrases = PHRASES[theme]) {
    const phrase = phrases[Math.floor(step / PHRASE_STEPS) % phrases.length];
    const beat = step % PHRASE_STEPS;
    const column = beat + Math.floor(beat / 8); // 跳过组间空格
    const transpose = theme === 'explore' || theme === 'boss' ? ACT_RATIOS[actIndex % ACT_RATIOS.length] || 1 : 1;
    return {
        qin: pitch(phrase.qin[column], transpose),
        bass: pitch(phrase.bass[beat], transpose) / 2,
        xiao: pitch(phrase.xiao?.[beat], transpose),
        bell: pitch(phrase.bell?.[beat], transpose),
        pulse: phrase.pulse?.[column] || '.'
    };
}
