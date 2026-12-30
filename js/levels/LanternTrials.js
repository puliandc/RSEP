import { openingClue } from './RiddleClue.js';
import { MonsterData } from '../monsters/MonsterData.js';
import { CaseMonsters } from '../monsters/CaseMonsters.js';

const species = {
    L: CaseMonsters.lantern, P: CaseMonsters.paper, F: CaseMonsters.fox, G: CaseMonsters.guardian,
    S: MonsterData.giantScorpion, H: MonsterData.flyingHead, M: MonsterData.mandrill, D: MonsterData.dragon
};
const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

// 一案八题。题名取自案中的人物、物件与动静，独立选局也不揭晓谜底。
const names = [
    // 白芦渡口
    '双提梁 芦花渡 讨船钱 回头客 船头坐 桨下月 无影人 两急一轻',
    '空座 鲜肉馄饨 免葱花 青花碗 掩筷 鱼打嗝 一粒米 再下六只',
    '草鞋上岸 半夜客 晾衣竿 踏旧街 一双脚 左脚跟 掌中鞋 门前灯',
    '开湿信 墨上行 袖中迹 赶字 掌勺人 灯倒悬 竹丝路 北岸结',
    // 青篁纸坊
    '碓声歇 懒长工 水打帘 帘翻身 捞旧梦 纸上床 酒两斤 一排船钉',
    '旧赈纸 退余钱 双收条 隔街问 箍桶匠 残指印 纸背手 铁圈凉',
    '楮浆池 晒经纸 拈黑絮 竹签挑 一把剪 木屐响 喊本名 缸底印',
    '蠹虫来 借契残 吃明日 留还钱 七本历 捉喷嚏 一夜约 东山印',
    // 晒经山寺
    '叩山门 木勺催 灶前水 再添米 夜半粥 黑碗阵 下山路 多一勺',
    '晨钟迟 数钟人 最后一响 钟腹空 泥罗汉 拢双手 敲三下 轻声应',
    '碑上名 翻碑 斋桌 举空碗 莫敲石 缝衣针 半张凳 羊角辫',
    '客肩衣 几行字 百衲门 叩家门 梳头人 再说一遍 最后一扇 槐下骡',
    // 枯槐荒驿
    '老槐迎客 递缰绳 倒头睡 八副铁 绳上汗 细如麻 梦中驿 解旧结',
    '红帖 封口松 两粒枣 东西巷 隔墙饭 补请媒 双红筷 桩边住',
    '北埠 驿路簿 空白处 纸上烟 煎藕夹 慢移灯 落笔滑 缺半页',
    '盐封 七年期 认笔迹 糊涂虫 翻货单 最后脚钱 崩口刀 井边约',
    // 霜花盐井
    '遍地霜 脚下声 踮脚走 灶户笑 晒旧话 烘细盐 寻急喊 半张纸',
    '探井 兜舌头 缺门牙 石狮开口 红糟肉 松烟香 捂住嘴 铁牙落',
    '捞裁刀 井架弯 桶出水 剩木柄 泥碗轻 添筷子 缺刀尖 小鞋上秤',
    '枕边曲 三更调 一声呀 补碎刃 红脸生 讨赏 半台戏 问鼓师',
    // 红绡戏楼
    '锣鼓起 县官断案 笑小贼 白须跳 闻鼓声 一块皮 换新衣 台下彩',
    '钻台底 拭灰尘 凳添凳 擂鼓 倒提灯 湿手举 凉藕夹 屋脊高',
    '袖垂船头 推上岸 水袖湿 短一尺 续红绡 系裁刀 西边缝 船远去',
    '旧曲重敲 满座静 敲灯柄 寻尾音 递热茶 忽开腔 郎中问 回谷路',
    // 苦杏药谷
    '入杏林 灶火红 七年工 揭锅盖 泡中河 桶边人 递药碗 数杏仁',
    '树上红丝 腕间线 众脉跳 柜上字 线忽松 敲锅沿 一块糖 又一脉',
    '乳牙落 篷上雨 汤底捞 登高瓦 穿瓦 摇水珠 瓦上名 替她收好',
    '柜底药 拆纸包 满字飞 杏林冤 名归主 送请柬 缠红线 落笔难',
    // 青萤鬼市
    '铺前萤 缺个钱 筷拣姓 借喜气 盆中脸 帽檐低 小包袱 立字据',
    '市尾摊 不收钱 说旧事 汤中牙 三下响 帖中手 掰半糖 黏掌印',
    '收旧物 一街换 掏长街 折屋檐 临水缺 街口灯 开锁声 油铺开张',
    '散市 两面光 向里看 镜中眼 睫上鱼 水里谢 镜口窄 双手提灯',
    // 碎银镜湖
    '坠镜湖 洗脸盆 影缠绡 肩头卷 你浮我沉 脱鞋 线绕踝 桩上字',
    '有牌无门 铁环叩 缝衣铺 请补码头 师徒会 穿针 纸成圈 屋上人',
    '湖心月 不要数 剁馅声 鞋划水 月连珠 船转身 剪纸圈 裱糊硬',
    '水底字 从上看 少时名 画外信 送何物 舌尖印 雾中门 验货关',
    // 丹门雪关
    '推朱门 雪人阵 汗如雨 鼻子落 雪中印 逃差 七年雪 滚一圈',
    '索渡口 提灯上秤 砣不够 摆热菜 食藕 旧税簿 搭衣襟 石阶现',
    '关外雪 袖中灯 窗里人 天忽黑 问高处 探接缝 沿墙走 后窗见',
    '落戳前 婆婆敲窗 一点黄 灯灭路断 再点灯 焦纸灰 护灯芯 鱼眼珠',
    // 沉钟龙宫
    '举珠 小鱼来 大鱼过 宫门缝 独眼鲤 换眼 吐白米 筷夹尾',
    '闸顶 水从天降 潜檐下 墨染毛 半街淡 炉火在 钥匙重 小龙泪',
    '河床钟 船经过 钟舌动 水照人 一串泡 户帖浮 旧契 尾板松',
    '抱上岸 碗中游 河滩 低头看 描青花 鲤摆尾 磨铜牌 攀笔毛',
    // 白墙画院
    '夜半白墙 框滴水 换盆 旧灯止漏 鎏金轴 夜明珠 量三寸 锅铲指',
    '拆画轴 展灯罩 底下空 旧街价 官印纸 按住笔 递裁刀 提梁解',
    '纸背急敲 寻空屋 叩鸡舍 第三桩 抛钥匙 拂旧灰 贴掌印 瓦上响',
    '摆长桌 五十碗 灶上余 温汤 回头路 桌下手 碗底三声 还碗之约'
].map(row => row.split(' '));

function tile(code) {
    const index = parseInt(code, 36);
    return { x: index % 6, y: Math.floor(index / 6) };
}

// 每轮前三位是骰面，下一位为轻、降、护的排列序号，再一位为合击。
// 第二轮起另记开局道行和人、妖站位。移动为 36 进制格号，大写 A、C 是出剑。
function decodeTurns(rows, playerStart, hp, monsters) {
    const health = monsters.map(m => m.hp);
    return rows.map((row, i) => {
        const player = i ? { hp: Number(row[5]), ...tile(row[6]) } : { hp, ...playerStart };
        const group = [];
        monsters.forEach((monster, j) => {
            if (!health[j]) return;
            const position = i ? tile(row[7 + j]) : {};
            group.push({ ...monster, ...position, hp: health[j] });
        });
        const dice = orders[row[3]].map(index => Number(row[index]));
        const steps = row.slice(i ? 10 : 5).split('').map(code => {
            if (code !== 'A' && code !== 'C') return tile(code);
            const index = code === 'A' ? 0 : 2;
            health[index]--;
            return { attack: monsters[index].id };
        });
        return { dice, steps, player, monsters: group, power: parseInt(row[4], 36) };
    });
}

export function getLanternTrial(id) {
    if (!Number.isInteger(id) || id < 385 || id > 768) throw new RangeError('守灯编号为 385–768');
    const index = id - 385;
    const chapter = Math.floor(index / 8);
    const order = index % 8;
    const [terrain, party, ...rows] = records[chapter][order].split('.');
    const [hp, speed, attack, defense, range] = terrain.slice(0, 5).split('').map(Number);
    const stats = { speed, attack, defense, range };
    const playerStart = tile(terrain[5]);
    const monsters = [];
    for (let i = 0; i < party.length; i += 3) {
        monsters.push({
            ...species[party[i]], id: 'm' + (monsters.length + 1),
            hp: Number(party[i + 1]), ...tile(party[i + 2])
        });
    }
    const lamp = tile(terrain[6]);
    const solution = decodeTurns(rows, playerStart, hp, monsters);
    return {
        id, name: names[chapter][order], kind: index % 2 ? 'escort' : 'spare',
        gridSize: { rows: 6, cols: 6 },
        playerStart, hp, stats,
        walls: terrain.slice(7).split('').map(tile), lamp, monsters,
        rolls: rows.map(row => row.slice(0, 3).split('').map(Number)),
        solution, ...openingClue(stats, lamp, solution[0])
    };
}

// 只在已通过实战核对的题目上显示双途，题册和解法共用一份名单。
export function alternateFate(riddleId) {
    return Number.isInteger(riddleId) && Boolean(slainRoutes[riddleId]);
}

// 斩解和原题共用骰面。只在查看此路时补回前三位，沿用逐轮解码。
export function slainSolution(riddle) {
    if (riddle?.kind !== 'escort' || !alternateFate(riddle.id)) return null;
    const rows = slainRoutes[riddle.id].split('.').map((row, i) => riddle.rolls[i].join('') + row);
    return decodeTurns(rows, riddle.playerStart, riddle.hp, riddle.monsters);
}

// node scripts/check-lantern-trials.mjs --slain
const slainRoutes = {
    386: '2cAd.272d24keAm.201m-4fCx',
    392: '47d.574d3erCp.1d3p9krjA.172j9krAp.241p-krCw',
    396: '24y.443yrpoAz.332zypoAr.432r-jpkC',
    404: '03pCC.034pnm-kA.193knm-Al.032lnm-Ag',
    414: '29pC.594pyu-kA.252kyp-Af.201f-k-2',
    420: '44pC.243pc8-i.272i08-cA7.131708-A3',
    422: '149.2939l3omA.352mlbwxCw.141wkm-Av',
    428: '43c.173clo47A.0517si9eA.001e-i9CC8',
    432: '5anA.084nbvprC.032rhvqCk.272kav-8A7.23179p-A0',
    446: '27eCd.092dymseC.201esm-A9.2319sm-hAb',
    462: '49Co.054ovq7Cu.0a3uvq-Ao.452ovj-Ax',
    468: '05Ca.554ap5-n.4c4nq5-sA.052sq5-Ay',
    470: '3bi.142idwxC7.0417dq-A1.00117q-A3',
    488: '57Cw.074w9jpCv.273vljpCk.072ktj-lA.531ltj-Az',
    494: '07pC.273pjr-Ak.432kjr-Am.331m-r-t',
    518: '08k.3d3k6qsAj.342j0qxC2.44220d-Aa',
    522: '34b.542bs4khA.441h-arCCg',
    530: '2d3A.0313pau8Ad.101d-fuCCu',
    532: '44sA.085smheAr.243rmh7Ak.152k-m1fC',
    542: '19Ax.0d4xwzjm.141mwzrAa.401a-tfC5',
    548: '0erC.292rpwqAe.441erlq8A.2418-flC1',
    556: '00n.443nx93A.393ns93Ah.032h-93C4',
    560: '14h.074hsfyA5.1335sfnbC9.2939sf-eA.231esf-A0',
    564: '15w.455w897lA.084l897A8.3528-97CC0',
    566: '33nC.153nflzCbA.153bdl-9A.1529-f-6',
    576: '28A4.0b343hm9.48293tmCf.041f9z-A7.30178s-Ac',
    584: '45pCC.3b4p8w-k.2b3k8q-Af.201f2k-b.101b3l-A5',
    586: '47ACy.371yjrvxA.341x-rvCl',
    592: '49Cb.593bq48Ca.442af4-Al.441lfa-Ak.101kfa-Ar',
    600: '40z.094zlrbAt.051tsybAs.131s-yblCf.001f-sbC9',
    624: '0bw.263wyciCCr.0b2rzj-l.551lze-Ag.451gte-Ah',
    632: '4de.382elhykC.381klh-.541klh-Av.041vpl-A',
    642: '3bgA.472glejAk.032k-ejCi',
    644: '19sA.582sgqeAr.251r-qfCl.151l-q-d',
    648: '3aC0.0430li1C6.4436ko-8A.4428ei-Af.142f-v-w',
    650: '4a4Cf.241fx4-lAq.101qxa-Au',
    668: '093A.0a435ig4.14345jbA.2334-jbCb',
    670: '0c7.0c47e8mAd.352de8mAi.452i-8lvC',
    674: '379AA.1719-axfCr.041r-lxCw',
    690: '38x.483xurfpA.141p-wjCCo',
    692: '4feC.202e6bnCCn.442n7b-sA.142s79-Aq',
    706: '26aAe.051e-s2Cq.151q-r-z',
    746: '54aA.143al32An.042n-g9Cy',
    748: '38s.3b2sftgrAC.241r9sfAp.141p-qfiCc',
    752: '45iAo.283o7pfuCv.252v7peCy.502y7u-mA.252m7w-An',
    754: '17AqC.193qxgkCf.252fkg-A2',
    758: '44kA.263k2i6eA8.1628-i02C.2312-c0C6',
    764: '136.273638qdCC.142d38-Ag.132g48-A4',
    768: '19Au.5a4uep6Av.1a2v-peCk.201k-peCs.001s-q-z'
};

// 每案八题，地形、三敌、分轮记录以小数点分隔。白标引路人固定为 m2。
const records = [
    // 渡口
    '212125w8sbd1x2p0.H23S1eL1z.5160cAf.643441f3itACk.352141k-i-w 31122cx7bi5prjl.D21L14F1k.4152cAd.465272d24keAm.342341m-4fx 51212u178bsfzxwl.L2aF1kS2c.1321boC.321573o9j6iC.531142i9j-dA6.32404169d-1A 421320nb87sqkgj4w.H2iF1aP1v.132292.341493209pA.231242209iAa.412041a-9pn 412224pb8sxqeczai.F3hG1lL11.1421a3C.41314339f-A1.51234212f-A7.34546272f-Ap 312320hsb87zftiw5.S2xF1gG2u.215542.1234832l9o4.2162824m9oaA.125342ar9phA 41132c4785gjxit96.L21F1mG1o.31204e.1321a4e1lof.451073f1lpCa.412172a2f-3A.31224132a-A4 412221w7sbv8uzgmn.G24F1fL2r.16547d.213574d3erp.2541d3p9krjA.124172j9krAp.126271p-krw',
    '321220ys8fnimpc.F1rH11L16.13658dAk.126051k-16Cr.162151r-1-y 31123i378bsycnp9v.S2hH1jL2a.1562ce.2641c2ehjgAf.523131fhjgA3 511124p78bsa0fkh.H36F15L1c.2611c9.6242c49d4ieAA.432172ed9iAj.214241j-eiCp 31212tkb8xq1igsevm.F2dL1pG1o.12524y.521543yrpoAz.342333zypoAr.312593r-jpk 42112yp7bloiex2.G2dF1vL1a.13450mCg.135144gdq-9A.4520439df-A8.5311428-f-p 41122o58b7rfuasqh.S26P1jD1m.2515eiA.362341i0jn1.63155110dmA2.1622012-dn5 412330zs7b894mgoe1.P25F1qS2i.14238Cd.132042dakvCj.123292jfk-Aq.312041qlk-Ax.213541x-q-z 31132zi7sb86vp4ge.S23P1hL20.12305y.231093yft0rA.132241r9y0f.214101f9t1Ak.412001k-y1i',
    '42123t2s78bjmnpk.G1eP1qL1z.64105yAl.132183l-qze.432052e-lyC2 41232onb83yxmd45.M1hF17L26.46317w.1422e4whq6s.251042shr7nA 511326zb7crsoxk.H2mS1aG1t.51209e.243094emhtfC.324493fmh-An.213442nm4-Az 51213cg87dt2srb.G3nL1mP2y.52103e.231034enmyAk.253193knmyAl.231032lnmyAg 511324nb8srtum1q.H2dP1jS25.32149C3.3122543kd5C.2510533kd-9AA.1522529-e-n 51122ycb78shxklij0.H39F1dS25.2632dnA.5343d3n9g3Am.324582m9g3Ae.423041e-f5c 422222qs8b7c1ikl.G1uH1dF26.612554.3123944oefC9.1235539oefCm.2140b2mpe-r.342451rpg-Aq 412324ub78no1ev.G3fF1tS2w.1522em.465482m9tpAw.2352e2wfrdk.165181kgrdAj.432041jfq0Au',
    '212123n78bsco9.P2wL1fF2x.13547g.361531gqflCCh.163031hrf-AAn 31222np87b2qrg5.G10S1aH24.42554x.342153x6hfv.241593vclepA 31222yi78srg0clovu.D1mF1tP23.12309x.143042xzyfAw.213042w-xmp.312142p-wfCCi 312224ts8raphyg7.D2xL11P2v.214532.5325d32k1q9A.2310529k1eAf.251331f-1et 31222tkbs82pxofy.H21P1wS1g.41610Cg.312053geq-mAn.312052njr-lA.124051l-r-k 51132o28s7b3hzen.S2xP1uF1r.3122dpA.142283pyuql.321242lxvqAf.142241f-pk2 31222igsb78wakd.H1yP1jG2n.245256.2411536rcm1.2134031f6m3A.6142b33-1gC9.1425529-2hgC 31222ozs7853ri4clu.L22P16S2x.24114p.132493p2dyk.231192k2dwfA.413551f2evAm.235441m-fwz',
    // 纸坊
    '31123h3fjgd0pvl.S2rP18H2n.51224CCn.423152nq9-Aa.324251ak9-3A 221223hfgjdcqn5.P2iL14F3o.41203h.142142hp4lm.214372mwalAAh 3221236jdfg8a1w.L2yP1cH20.15653eCCl.231132ly7-Aq.123402qye-Ai.132252i-e-6 31212u3fdjgsone.S2cL18P1l.15324i.123072i08kcA.345031c08kA7.4321317-8k3 31112i4dgrkjn6p.P17L12F2t.64214Av.342443v-8wCq.213133q-ewCl.261232l-e-4 322221vdfjgp2eri.H2lS13D1o.451149.2632939l3onA.253152nl4wAl.152252l-awv 31223v8dfjg437m.D3xL19P1a.21308p.213152px9aAi.541451ix89Ac.531431cv8eA6.5130316-2e8C 412120rfdjg2haeb.P2wL18G3x.125031.6123341k8r7.3213347k8lc.532164ck8lpAA.142263p-8lr',
    '21122k4dgjuqn8.L2aF1bH22.63249AAf.156041f-a3CC9.1252419-a-4 21222q6jgdfmoe.F1bL17H3l.32505p.423032pa7tc.312382c87q6A 52212i3jdfglxzp.G2aL16D1o.25403Cc.251595c96-7A.214132796-A8.1421318-6-3 31122u8gfj3k20hrd.S2nL1pP25.12607v.214373vypbwA.234532wzpblA.142252l-pb8 412224lgdfjncvxu.G1pP1rF1w.15225h.352153hqmrCb.261363bqh-e.321252eqm-Al 511226sdfjghpck.F39H18D2v.215397A.3162937ebiA8.4233528ebiAe.1652a2e-ais 31113u9gdb1qof46.G2hL1lP2r.14228jC.231131jhlkCe.321331ehl-8.1430318hk-2A.4624312hk-A9 52232w0gfdjmtz4y.M3hL1uP2i.4565anA.421074nbvph.241073h5wra.5432a2a5qlA2.5424512aweA0',
    '41223w2jg3vf17.G2lL1eS1b.61517Ai.453292ike9C8.3214318ke-A2 211324igdb2ktap.H20L1cF3u.326089.6340c2906j8Ac.152171c06jAi 31122ctfjdg0w16.L2eP1pF1i.32543C8.2152838ek-A9.3144529e8-Ah.132201h-a-t 411332wgjfdqh4k.F3xL18S2t.25123c.153084cp8rAi.123183ip8wAo.143342opexAw 51212n7jfgo5a3ixl.P2pF1sH1e.23139b.215042bqh4C4.2350424eb-AA9.2313429-4-7 51222i3jd5h6zsqc0e.S2lP1fL28.51204v.5345c4vyl8kA.251083knl9fA.162231f-l93 321226ugjdfaxbhl.H2tP1kG1z.214050.2130a30rezc.614251cv7yiAA.143501i-cyqC.143451q-c-u 312226tgdfj9a31oc.P2bF10S25.321347.4125437405e.213043e475l.213083lbehr.432182rnkhAAt',
    '31122cmjdf4g50.F1zG1vH2k.46239eC.216362elpkACk.214401k-o-m 22222crdfgiouhn.P2bH1wG36.23125k.562351kaw68AAk.612351k-w6r 51222y4dg3hriut.S2oP1jG1w.12414C.142394ypk-lA.453351lok-eA9.5213519-e-4 321223vjd84zybpl.F30P1aL15.152542A1.3414421095A6.21310260e5Ai.124452i-e5v 321222ygjdf6eawzu.P2mL1pS21.31424C7.1231337lp1Cc.321083cko-pA.415531pko-Ay 322322bfgji54to.G2zL1mS2s.241276.4323d26ymre.321441esmxA9.3612319smphAb 511320sgdjcb8p964.L2uP1eH15.4120a2.3412032o73Ca.613053aoe-l.345283loe-wA.421052wuq-As 21133ozdfarjwx8.F22P1lG34.32135p.142292pek4l.312241lek4Am.261341mlk4y.142001ysk4Az',
    // 山寺
    '421131y98k6hoa.G1tS1fF12.12414C7.4251437sm-Al.413042l-m-y 41132vb9kl80dm.S2tH1aG22.23554rA.421194rtg2n.3241b3ntg2Ab 31213w28kly1vu47.P1sF1qL2r.13247Cp.125042pxqrCj.134242jxq-Ae.531142e-j-2 51122zwkl9yi0a6p.F31H1hG24.42335t.412295tf54As.123193sm54Ar.523351rm54Aw 31222ig98lk7dze.L2bS1fH2a.14315o.425143obfsqCC.142272qbn-mA.312341mbn-Ag 512120ok98lbfeu.F2wG16M3y.2511a7.1350a47d6sA.1321637d6sAd.425072d-0ro 42222hi8k9w4vodj.P21F1zM2t.5122bCb.4135b2b3hnAm.521001mahnAp.354041p-fmqCp.142141p-q-i 212230o89kl31j5dg.M2hS1iL2z.431147.5212427mizAc.231141cruy6.2311416royc.536271cquxoA',
    '21122tqk9l3czev4.S25L1rP1b.46307nCgA.241531g5s-Am.341331m-s-q 21222dy8klhovqt.F21P1gG39.13234Ap.341341pjf9x.251451xwmfAy 51223im8lkzj97qu.G3aP1fS2s.16550wCC.213155wgm-xA.2415b4xgs-Ar.321252rgs-mA 21223nvlk987tqmo6.G25P1bL1f.31245As.421351s5nfr.342151rbsfy.524101yhsfAv 31212zwkl98cerg6.G2fL1xF1u.41339tA.263072tfxwAm.423031m-ysCx.123031x-y-w 51223ix9kl8134pz.D2vP1sS2f.24119d.132094dwrgAe.254302eorhAo.326592o-qfx 41112q5lkzrn3vugct.G3hL1bP2a.35123eCC.612433ehb-9A.4614329hb-A8.4212328hb-9A.2354319-b-5 42222izl83721k0qyj.D2nS1aG2x.142446.2130946rexd.6543f3dgareAm.2431a2mg4xAs.142141s-awz',
    '32122hp8l9xyrz.G1dP1wH21.65105fAg.153552g-qceCC.314051e-k-p 41132zmlk9y1hjxd.G2oL1tF25.15327m.3543d3mptgrAm.543571mqtgsAm 41222c5k98jztnq.M1aP1mG2l.21337dC.413103dfrlC2.2313732fl-4.3251524gf-A5 521222yl97wcfkut6d.M2pH15F10.63205g.4130c4gq52r.641202rp5eAz.162052zqneyA 422221t986xzvgh.H1pG1sS2m.42104cA.312143c-rl7C.3452627-rmeCl.312062l-r-t 31223u3lk9fy08j.F21L1wS1q.5313bi.412142idwxA7.1242417dqr2.32154127qgA3 41122obk9zps3tj.F26P14L25.46244iA.251144ic45d.124134dc45Ae.312184e-4bfCg.231052g-abCb 211221x98jben23p6h.H2fL1kD35.214057.2350527qk41.6421521okfcAi.234252iokqAu.641182u-krx',
    '42222fxl82odkn4.G1cH1tS2b.2414fCe.142152eigbfC.256552fjg-Ax 32122fp89kahos.S2qP1rG3u.16254Ad.521202dwrujAd.6140b2d-rup 512132zk98o5e3y.F1mP1fD1p.214107C.2512457lf-p.542053pqf-As.123252s-l-z 41122n189hwegrlskb.G32L1tS2x.21453f.462264f2tq3A.4214a331ndA2.31434120niA1 32222u89kl56qhis.M2wS1eP1c.3421bpCj.425342jv2-A7.1240427p4-1.1261421j4-8A 32132whkl8b59es4.G2uL1nH2d.2361bAx.213432xvn6t.142032twn7mA.324082m-n7h 41232bp8klg7qt6.G2sF11S2z.53104hAa.231583am3s9A.1522829-3sj.612241j-efdCC.123441d-e-p 41112bi9lk8vah53o4.S2eP1xG3n.3213ag.143442gdrte.234042edrsA7.2310027prsdA.215052d-rsi',
    // 荒驿
    '312223x7reyf6lk.S1vP14H1n.132299C8.2154018o3-dAj.125401j-9-x 41222omye7lwfjh.S2kF1sG3b.13548r.361043rosbqAAr.5135a2r-sbm 41122v8rey32xl4.S2cF19D2s.2450dpA.4524d3p6kfCj.351492j0kgdA.263041d-k98C 32222xie7pc5vj3u02.M2tL1bS2l.2540eAr.524041rtb9d.625371dsa4kA.134441k-a4i 211126v7eyrzn8lkq.S1uL10G1a.251131.3525721i09C6.3542316o0-cAo.321331o-0-v 51212u17eyr4t2naj.F3xL1pH3z.65118c.213584cqom0.4263920du9AA1.32605118ohA 41212w87egjnxamp.G3oL1tS1k.1431dAv.365162vitfoA.431542ocskAi.142332i-rdCd.312531d-r-8 41232vz7eyr85qogn6.S21L1kF3p.52114x.1242b4x9kws.2511b3s9kxt.3215b2tfksA.125071tfksAz',
    '312225wrey71n3i.S1hF18P1a.24329A9.1622429-8aCq.132141q-l-w 2122253ry7jupfvt.F1iP1eS2o.4531d9.32100198eiAb.134441b-le3 31122dverm2a91p.F3zP10D13.25304Ck.215143kl6-Aq.324142qlc-Aw.143151wqi-Av 51122hwr7yuc13t24.F2jP1xD2g.62135b.632095blsgAe.231053elsgAj.5421a2j-xgw 51112hpryoedca543.P2iL18S2j.31237g.215374gk8jAAf.325442f-8vkCj.312201j-8vCp 52112uty7x13evs.F2dL1rG1w.1621dp.4262d4pjrwAq.512073qjrwn.421201nmqwAt 32222vzyeh0u3wcpm.S26G1rL2f.13227i.5123d2i2qldA.346131d2qlA9C.3450619-klCl.241201l-j-z 512233x7reybzmn.F3tL1sD2u.1524c8.3255948fsuAj.312393jksuAp.412352pksuAq.421382q-sux',
    '31212boe7ryziv.P21L1wG12.43103gC.412032g2q-Ak.243231k8q-jAo 22112wi7ekv5spu.F2hS1xG2l.46334i.325242i8rlAo.621442ojqlAi 21222wnr7ey9s5lkho.L23F1aG18.14523j.346272j2f8C8.54304282f-AAa.124442a-f-n 51222tcyrebo952xdf.F3iP1hG2v.32459g.213294glhvAa.254243aghpA8.51216383gjAc 41223v8erxj6cf5l0.F23P1uG1k.15255Cq.341243qgv-d.123042d8p-A7.13205278k-A8 411125c7y1lpmekzsb.S26L14F3g.26117a.5135b3ad4gf.4524b2f84gA9.3642319c4gdAc 312122uy7n5ah1sv.H2lF1rP2z.241548AA.4213428-fte.321142e-fmCc.142141c-dkCi.432341i-d-u 31112uhr7yefbtwca.F3gL16P20.42134v.124043vq60p.312243pq60Aj.354242jq60Am.132532ml61Ah',
    '311121cer78wzs.L1gF1bS1t.251202A0.3150830-2l6.2315426-1qcC 21222h8rye764iocw.F2lS1mG2p.21328A.124041hgkqAb.253241b-kq8 32122evr7yholdz.G1pS1xH2j.13219C8.6414928pqveA.312341e-wvjC.321341j-w-v 41113hpref6oz79cd.F3tL1yG3n.1431dAg.6425d2gmytAl.124101lmytAk.142431k-ysp 311226zy7redgh3l.L1wF18H2b.35425iAo.321493o-kfpC.631141p-k4x.632141x-qfsCz 31122v2er7ymuls9iw.F2zL1dG35.64113c.241333cgd40.5415d308c3A1.25156218c3A2 511224q7ryexbluaw.G2fS1iH1c.4311f8.3121428gocdC.134141dfv-jA.123241jfv-q.134141qfv-A 31122tdy7erwjxc.S2qL1pG3m.2652df.2431a2fvpn8.2360618ipmA2.5133612dpgA8.1322318-pgd',
    // 盐井
    '11122tdql91cnewi8.G1xS1jP1s.46134Cf.246041fro-kA.213041k-o-d 411226z9lgqbkv.F1iH10G27.4211fe.346451ej06An.315051n-d7z 41222i5glq8s76ho.D1aF1yS1w.21629Cj.261193jak-e.162042eak-Af.316541f-k-5 422224igql9okj5rvw.G2sP1cD3y.412552.5242g42m7n8A.1420528m7tAd.415051d-7si 411222kq96p8wmy.H3oG17S2c.51226C3.5430533d17Ch.213452hd2-fA.152501fd2-AAk 42232va9lg7werfni.S26F1qH1s.31208k.4123d3k6qsAj.351252j0qx2A.2145412-dpa 2121265l9yjr4m8n.G1eF1fL1x.52427A7.3411417-ew2.4123412-7q3.2411413-2kaC.631341a-3-5 42123v59qls084hef.F36L1uD12.53218y.123143yku6At.132072tyv7Am.213331mtwkAg.231331g-xk5',
    '21222y8g9lq0jxwv.F1fS1kG1c.23144sA.351242s-rdfC.421341f-z-8 211124g9qlu5d1.G1yF12P2i.431343.3411423s2i4.3520424m3jaAg 21132uflq9g835p.H1mP1dS1s.32119w.231441wmjtAx.231001x-jhsC.541151s-k-f 421122plgi1wa5q.S2xL1mF2v.243143.1350b43kmd9A.1430739psefA.152242f-sep 41222x5glqd89e0z7.F1aG1mS2o.2414awC.134543wkmcpAj.425062j-mcCf.326462f-n-5 51213tbl9gm12qojn.P24H1vG3z.1254br.351352ravzkAd.235251dfryAf.245251f-ksb 51213u19qwgexyo6.P2lL18G2k.13209Cv.241002vl7jCu.245082ukd-Ap.413031pkd-Ac.143231c-d-1 521121bl9qgn2sxa.S2wF1iG20.6133e7.5420037rc04.2145434e81h.324242hmf1A5.1231425hf1Ab',
    '21212w3lq0santf4.P1gL1kS1j.31213pC.316531pgk-7.13443179k-A3 412235ulg9qiwxzn.H2dP1bL2o.1324da.632182aebofAk.614031keaoAu 41122tpq9odsvig57.G21L1jP2y.23103CCm.342093m1j-fA.214331f1j-Ae.142231e-j-p 51122yf9qlg6u5nz.F3hP1bS12.43244sA.132085smheAr.521243rmh7Ak.213092k-m1f 411223p9gqlhniyu.M1wF1cD25.42329C8.5322438rd42C.3563422m7-8Ad.123442d-7-p 51213o5l9gqpnxe0.F3kP1fD3w.62409iA6.4215946dkrA7.1242937dkj2.26325227fuA5 42122bwlqp7kyhd.G39L1nP2s.4234eAm.231531m9nsCCs.251531sfn-Az.164031zfn-sA.241331s-n-w 5223250ql2uebp86nt.G3yL1hD3r.1452eg.523184gshxAj.1231b3jrhsAd.312201drgyA7.4213517-fs0',
    '41212nvgl2my9w7d.P14S1hG2c.3642aqC.251542qatcCp.412341pfs-Av 222223kqlg9uvoi.D27P1rG3b.34145A8.12410287maAd.4213b2d-rak 311325ugq9ln0dv.L2rS18D1o.32119a.156372arjokC.352041krj-AAp.132241p-8-u 42232x39gzwperin.F24S1oD36.31209t.1431d3thkcmA.231442mhj0Ah.142292h-q23 31222cmlg9q1jk0sue.S2xP1aH16.41555C2.3215932m3-8A.4210528t3-fA.215051f-a-m 51123y5ql9gbhsv4.G2wL1tF11.23419Ax.4120d4xwzjm.534141mwzrAa.312541a-tf5 42212h7lgqvyuk93xz.F2dL1tG25.35137r.421043rmtbAp.125001pwsaAj.132001j-raeC.214101e-raC7 52132oml9qgdw85pyt.S2bH1jF2s.21305c.1232d5cfjk0.4315d30eo7A1.1422421ko74.6231924ej3fAm',
    // 戏楼
    '31233ozmjgksx58f1.G2yH1iF2u.35615CCq.4314b3qyo-Ar.513152rzo-yAz 41112tpmk78e1c.F1jP1gG3d.13224y.142053yrndAs.542162s-ndp 412222ikg5yrfom4wl.S2xP13L2c.1230cC8.4321428p3cCj.132142jp9-Ai.213452ix8-jAi 41123y1jmgbk2xt3ao.H2iF1vP2q.2140er.253292rpwqAe.431441erlq8A.1232418-fl1 312221nkgmjqi859l.S2yP1sF24.214242C.2452432ns3C4.3144434ns-bAa.152352ans-hAn 41112ifjgpodure9t.H2vP1yS2n.132206.2411546kyl7.41634378slAA8.1324938-msf 32222w1gkjsxq87l.G3iL1cH15.12415Ar.3414b2ridhwA.432031widhAv.126431v-crCd.431131d-c-1 51122n0mgjkd57vo4t.H22F1zG33.43119r.132494r2y9w.312593wfx9p.154542prwfAAc.143241c-ie0',
    '21123oyjgkv49sb.F1lP1fH1x.24144Cp.142552pqf-Aw.325051w-r-y 31122t6mgku904.S2vL18P2a.34107rA.345231ro8heA.152231e-8a6 411126zkjgm7q28.P2tL1cG2h.46213e.6521b4eschAx.163063xscnACy.251032y-dnCz 31222y4kgjtcfpq.F2uL19G13.42100n.231443nx93A.312393ns93Ah.541192h-934 5122230jgko9s5zml6.D31L12P2v.41248A8.123183812pA7.321431712iA1.2132311-2cCC0 21232z5mkgrj709fay.F22H1lS2c.13245s.231452seldA.125352seldAn.613051n-sl5 41112u4jgn28yfh71.P2bF1rL25.43234p.142444paq5k.325474kaq59AA.4153429-e5CCa.123042a-9-4 4123250jgkmct2i3x.G3yL1eS1r.421079.5325739serfA.5122d3fseyA.521031frey1.3544711les7A0',
    '31212iqkjmw9ro.G10L1pS1d.41239Cc.123132c0v-Ai.254231i-v-q 41112a1mgjk8bh.M1dF1cG2r.2130b4.6514a24e9lA3.2342413-9f1 412226vgjkms91ia.P2oF1rG1l.632047C8.3245938of-l.132342lqf-AAq.321341q-l-v 51222v0gmjk6ytpeh.G28H1lL21.16215w.314455w897lA.532084l897A8.1652828-970 41223i3kgmjyvbd.F3lP1sD2x.14204Cc.412393c7qpA6.21314267qoC1.36505117l-AA3 31212h6jg541iymsxv.H2dP1kL2z.32133n.3544a3nflzaA.421152acft8A.5313518-ft6 52112o0gk7lb2tqxr.F3zS1wL1u.12504Cp.432345pyw-i.123185ifw-dA.531583dev-A6.1231426dp-A0 41222z6kgmx2lra.P2jH19G2t.5340bn.324053nq5zb.132253bq5t4.5431524j5n9AA8.2134528-5n6',
    '41213n7mkgyq28b.F1iP1lH1j.23549aC.254152af9-Af.413052f-9-7 311236nmgkjd2bt.S2fL14F3l.3542bA9.2345729r4fAh.163171h-4an 3113250gjmk9zfpit.L2hP12H1c.5324aAAb.1432a2b-413.3123513-41C2.1352512-3-0 42122t3kjm2vcf98.L21F1qS1o.23118r.3214b3r7qolA.234241l7quAh.153241h-gq3 411229vmjwz8eosrk.G16F1nH2b.32159Ca.2531a3a7hbC3.56104231a-Al.154241l-g-v 41122xijk6bzlp5c.G2tF19P28.15416Aw.3120a4wsmev.324342vrqeAo.125092o-vei 21223i4kmh7lrj06o.G3yH1wS1a.61504f.431462fsqaCg.132001gtq-aA.145001anq-A.361451anq-A4 511135cjkwd6lea.F32S1mL1s.61228A4.31528343hmA.2611b243hg9.43503193tgA7.1242017-sgc',
    // 药谷
    '31132numcdvio50j.F1bP1pS1e.23659Ar.321252r-q8kC.561151k-q-u 31123n0cdmk198y.S27L1sG1q.23557fA.562492f6rqAe.261331e-rp0 41223y9cndmjq64f1z.P2aF1vH23.13249rA.152193rgw2Al.421392l-r8eC.123241e-l8C9 41122hxdnmr4ik7u.D3qH1eL2c.5214agA.3640a2gqecAl.245051lqecAs.132231s-2cx 511123rmdncjyfhi2g.F2sP1pH2a.45204CC9.2133449ek-A8.2133538ek-Ae.135452e-k-r 411221bndcmpor92xk.H2hF18G26.4213f7.3623927h86fAg.123041ghf7Ah.143041h-g8b 32132usmdncrz4gh13.G2qP1yS2x.2543aAk.241541kwytAj.321441j-xlCi.235051i-wljC.153251j-q-s 41132o5dncms407.G22P1xL2l.56118q.321194q8xle.4214e3e2rlAf.142231f2klb.436281b3flA5',
    '2122268mdnc5rtgua.M13P1jD1h.461057A6.1242516-j41.5624511-e48C 21222xlnmtki32o.G2jF1gL2v.64157Ay.614372yjrvxA.361372x-rvl 31222tbmndcqpl6ws.L1rS1hG22.12540yAr.5431a3r-h8kCj.213142j-g8eC.642141e-h-b 522221xmncwtp2k8iz.F35P1oD27.234056.4354e563j7fA.321043f9e6Ar.123052rledAx 322230hmcs3plva.M2dS19P25.2354b8Ce.231141eih4Cg.461541gjh-Ab.246141bkt-Ah 511135ycnd49qxkae.F2vS13H20.14220h.5213d5hr32m.423143mr10Ay.321442yr76A 31132o0dnmcpei7wzv.F2aP16G11.41314kA.234062kf61Af.124362f-618.2430518-601C.2311511-6-0 421332rdncmgy5xj.F3uP13S27.3254dfAl.231342lqf1t.516282tsf8A.351442tsfkAz.213592z-lkr',
    '212233qncmu2o9.F1lP1hS15.12309C4.3513414ab-8.6121018fa-Aq 31123zgcmnyjwx4.G1iL17F3o.61457s.362273si7re.324172ei7lAg 31112o9mcpsz7b5hi.F23P1gL1r.43100vCw.132043wlg-Aq.425252qlg-Al.321152l-g-9 4123241ncdm5q9h7rl.F2eH10S26.52114g.5323d4gf21A.132093gf4eAf.135492f-4i1 41122o1cd6elmsw9x.S1bL14P1u.25327Ck.213073kb5-f.213132fb5-A8.3211318-4-1 511222scdr8lmoj4.S2tL1fG1v.43207a.412474atfphA.124132hzfqnA.213062n-fqs 412122oncmdwg4eu.F2sP1pL1z.352149.1321749fjtA8.3123338fjsA9.3244539-jrfCk.125452k-j-o 41112w9dcnm302h.F27P1pL25.21540z.132194zlrby.345092ysrbAz.532551zsybAs.632131s-yb9',
    '3122252ncmdofzk.D29H1gL13.2561aAC4.52125249g-A3.1521513-g-2 212221incdm4xgtr.F19H1qL1z.5413ce.243151e9qzAj.412351j-qyi 512121undmcyhwfoe.S1qF18H15.312043C.6130843k8-g.543142gp9-lAq.423042q-l-u 31122whmndcj7qv.F20L1tS23.21304p.3242b3pes9kA.125172kes3Al.243241l-s3h 51112h2dcmn0qpzxj.F1oP17L1v.12505g.564085gw9vlAg.412154g-9wlCf.243252f-9-2 41223ufncdm3j5z.F26S1lG3s.21304o.3421e4oelrqA.1240a2qk9sAr.354041r-9tf 31212t6mndcxgjl.S22F15P24.51654w.341443wehaqA.321443q8fakA.413592k-faC8.6323418-f9C6 3112246dn9ckexfi8.H2mG10F3u.42155aA.243263ay1p2.1452b22g0j7.415261730j1A.1352611-0j6',
    // 鬼市
    '22223ws87dqve9m3o.G2bS1aL1g.24324Cz.125142zhn-Ay.324241yhf-As 32122vtdqms2wnz.F26H17S2o.5631diAj.542492jc8oAl.612001l-8ot 41132n4q8im92zw36.H37F1vS1l.42129gC.346192gcl-eAA.231441ecl-Af.152241f-l-4 421222p8q7dz5hytw.S2mF13P2b.321381.3123431a296.4212836e12iA.413241ifc2pA 41122z478c6pw0uej.H2aL1fD1r.1230dt.431482t4frCn.315331n4f-hAA.142231h-f-4 31223h67d9vy4tw8z.D2xS1sG2r.62414A3.1254023lnr0.2431520elr6.1320426pkrA 312234c8d7hvqfb2.S2sP1pG2e.21524aA.321003askeA5.2433635-keC9.4264529-keCj.143451j-k-c 42222o27d0zjlbprf.S2sH1qG3g.14345c.142254cxug1.2411531mcg6.12309369ug1A.1521b21acg2A',
    '22223n1dq74wuspvy.G1xS18H1t.24114Cb.315142br8-A3.1324413-k-1 21232cz87dfnsat.S2gF12G1h.26134q.521142qbghx.361042xmrhAAz 312325p8q7srex4yi.G1uS19F1c.31204a.143343au1kCf.241042fu3-kA.132241k-b-p 41112u37q8sxc6aw0.H3rL1pG3n.34218i.423583impnkA.541482kmpnAe.243231empnA3 41123w9q7d2anetp.L2hF1zD2l.5215cAx.2541c3xhylCr.234372rhylCf.215241fhm-A9 41123v4q89thnj6.S2kP1dL21.26137x.3152c3xek1Ar.243352r7k1Ag.312031g-l24 31122va7q2d3lmn.G3eL1uP1h.15409pA.321392peufCj.142031jfu-Ai.436431ieu-Af.132231f-u-a 41132vhqd8uk430a2n.G2zH17P26.2130bw.321063wycir.2130b2rzjpl.342551lzepAg.431451gtepAh',
    '12212vr7qdfz8l6.M1aP1jS1h.12650rCx.361001xgj-sA.521351s-k-r 312321p78dq2eivn.S2oF1tG23.64114c.126343cwk3jAA.3213a2j-k9p 21122osq87d3ybr.S2kP1fH10.23124cC.543041cve-iAu.562001uxk-vAx.254051x-k-s 41112ucd78q3a0m.S2eG1fP19.41304i.312043ile96.5433a26pe2cAj.142501jpf9Ac 41223ird87wnpvjhyu.H22S1fP2a.145540AA.3123930-391C.1354421-42C9.1254429-4-r 51132n1q8dua90e.D2oP15F3y.52119k.521494ko5rAj.142543jo4kAc.125492c-2j1 31122v687qdlhyf94t.D2nS1zP2a.35209xA.354041xnsmAv.132441v-srCo.251141o-xwCj.215401j-s-6 411322v8qd7jsm3wi.F2hS1fD1z.1262d9.2150d39grxe.6123d2efyxk.234541kfyxAv.132041vprxA',
    '22232yk8q7dhxnos.S1vP1tF2m.12454wA.123041w-yrCp.251451p-ywCk 31123o97dqam80.H2yG1uS2e.5140fk.531441kyu3AAl.341141l-v39 312224u7q8y0lhai.P26F1pS2e.52154C3.1364833dfkm.253242mefrCw.213442wkr-vAAu 31122bu78dc4xaygn.H3rL1sG1z.24148hA.2611e2hpstm.523431moszkAA.615031k-szu 41122t178qkdxlrzvc.P2oL12D14.52308f.132183fp349.2350829j34AA2.2515312-34C1 51122uy7dq8o6gnas.S2cF1wG35.21308p.142084pcw5Aj.423142jcp4Ar.123241r-w4y 41222iy87dka1m2p.P2xH1lG2n.41335jAA.321054j-znq.215053q-znw.2133b3w-znxC.614251x-znCy 412120vd87qwz9e1u.S2fH1pG1g.512356.3140946kvf0.2434930iof6Ac.251452cvofiA.251352i-ofv',
    // 镜湖
    '211321hapo6mki0x.L24P1sD1g.341032C.14333224n-Ae.316452e4s-Ah 31222hias7pt1bd.F2kL1eS16.4123bgA.265472glejAq.521172q-e8i 312226mpa7sjidlxy.P1oF1gL14.523048C.2130438of-e.231393eof-q.324541qvk-Am 41132xdap8nh0ik59.G2gP1jL1e.3143erA.251382rgqfv.213051vgqlo.542031ofvldA 52112o9pas75wvm.P2qL1eS2x.41227jAA.132073j-eykC.325231k-eyCl.251131l-e-9 411320usp7awhmx.S2fG1dL1g.1520d1A.2311421leg0.4632920jef6Ai.213401i-efu 41122hv7pr46ic0k.F18P1fG22.32504t.213044tmf8z.2315b4zsleAt.126352t-mfCy.652001y-slCv 422126wps7ru2zyjbd.F2tS1oG21.5143ac.1364a3cko08.3240418ei0A9.2412019ei1Ak.521341k-i1w',
    '41123yw7psmtuz1f.S2jG1dL16.3240arC.1231a3rid-Aq.421201q6d-Aw 322325up7jytzwbo6.S2lG1aF1h.4155ef.236341fx4glAAq.312041q-alu 31222v8p7qn0re6.G2sL1dP12.62416wAx.421232xtj8As.134231s-kfCl.421131l-k-8 51122ygaslc4vb52rt.F2kP17L2f.62117w.231574wqjeAx.245383xqjdAk.412031k-jdg 31222nk7sapio1ge.G28H19F15.43235hCn.2133b3n8l-mA.621351m8l-n.534051n9j-lAk 41232y2sa9kvqpnlg.H2dP1oS10.52309m.421143m6j1b.231193b8e34A.13229246e12A 41112t2spak1owrn.P25L1eH2x.23145zC.132303zhexCx.251233xme-j.231232jle-dA7.2311317le-A2 211226ysp7ce5ir.G2gF1aP24.23444j.342542jfk9Ao.412042ofj9w.361541wlqfAx.213041x-qly',
    '21212cgas7hk9lv2u.H1bF1qL16.14219Cd.143441dgj-eAf.612341f-e-g 31212tvsp7adicno.H16L19G10.61208f.254231f190Aq.321331q-96v 31222h8spa7fruz1c.S22P13G1k.53104mC.312392md9-lA.631551lig-kA.523551k-l-8 52122fc7spa03iye.L2uP1dD24.21548w.1321d3wujbAv.241451vuq4Au.165251u-vfc 41113taps4l9buqyjw.L1cS18D12.13219z.324372zdgatC.465241t7a-mAh.314041h-e-a 312133ksa7fgqxbdn.H2hL1lF3i.125405.3521435hlk3.4160c33hl8e.134172eml8kAA 41122w67spouj30f.L2dP1mG2x.62436Cv.513284vdlxCw.123583wer-qAk.134431ker-c.321001ceq-A6 51212h17aps24jeki.H3xL1qS2w.2140cm.213033muqvn.6313c3nxqrlA.243072lxqrAAf.354241f-wx1',
    '41223zwsaxqit0.D1gG19P1h.2155brC.512262rgf-Al.432001l-9-w 311125ys7pan8dj.F1oG1tL2w.32453g.632433gqtwAl.531193l-twy 31232ux7pkvmec3.S2lF1gG10.14224i.251583ir86jC.235482jyd-qAr.214241ryq-Ax 51132dbpas7u0hw9x.G25L1iS1n.542093A.2130a435ig4.12514345jbA5.3210735-kmb 51112x5a7sr82ghopt.L2uF16S13.25154wAA.312084w-ifk.534042k-j3fC9.2413429-e-5 511222vspwa1jxc9.F2fH18L1m.2150c7.2430c47e8mAd.523352de8mAi.314582i-8lv 42212u6as7p5fy48x.F2qL1iS2d.1240bAo.213232ovi6Av.321572v-ijqC.351431q-i6kC.234431k-i-6 211326t7aspzim9.H2yP1lG3q.512551.5410021rfk4.1230524gfe5A.6523g25tfen.412351ntgfAt',
    // 雪关
    '42112o6dsctf5l72.G1rF11L1i.1260aCp.542043prk-A8.3422428-e-6 222234wtcs72ngk.S2oF1aL2x.21604b.462072bqarhAAm.215531m-hrw 31222n5cdl2rg4u.D1fG1sL1o.41226Am.321392m-ypf.123001f-spC9.1452019-m-5 41132wdcs24pfkv.G2bF1eM1m.2130bq.245243qblmd.2341a3dael8A.1425428aelAd 412126psco3t8f95.P24L1rF2n.231177.12507374reCd.153332d4reCq.312331qgr-AAp 52132hxsdg40n1izm.F3wP18G32.3511f9.4231449e82Ar.123144rke8Ay.3122b4yrkeAx 31223yatsd47wlnocb.F28L1jG2q.43143Cz.123173zmirCy.251472yri-Ax.423001xri-Am.241331m-j-a 511220yst6fdxk29.G25L11S24.423078.3245d48514l.5162d2lb15A.431441lb15Ar.123231r-7by',
    '312224gctpvirq3.D1mF1bL1o.41227aA.143272a-boe.341141e-9oCg 32222omctdsira6fz.G23M11D3p.5621ck.612452k98pAm.341451m98pA 41123u7ts3eqpkr1n.S28F1cG1j.53148Co.512483o8i-Aj.263041j2i-Ad.132141d-i-7 41233n8dcevmh6y.D2xF1wG3l.31229At.1562f3trslg.3414a2grnkfA.215041f-gj8 41122v2cdziok16lrh.L24F1pH2x.12309Cw.415243wapxCq.542073qgp-eA.351042egj-A2 41113hyscw129z0b.H3vL1tG37.34218gA.4215e3gut8fA.325401fut7Ax.213031x-tdy 412124wcdtshlgo.S28P13H2m.1462e9Cf.214542f69mCq.241141q8f-w.651451wem-qAA.356051q-r-w 31223w7dtscv2rmo.M23F1qG1n.21304p.231143p9qni.2342b3i8pnk.4515b2k8pnAe.542441e3jnA7',
    '312226hcstdzgbl7y.P1qL1fG1r.235432.3422332efrAa.251033a-frhC 41222yods8vqki.G1uF1gS2f.41258r.315443rum9pA.146082p-wfo 51122t1dcku258b.L1oH1hS2q.2631csC.214184so4prC.451182ro4-e.432001eo4-A1 512233qctdoh4vyg1k.G26S19H3n.12429a.4614f4a79lA.352493a87wAf.413052f-6wq 41213n3tdcsy6z9fha.G2oF1wH12.12329g.124242gpl5bC.465202bqg-A2.3214422kg-A3 52122onsdtc7a2hlrq.F2xP1jG3f.5320be.3214a3epjgA9.5325619ejmAg.531361g-kmn 31212zvdcuhkj63sb.F21P1qS10.25344n.532353n9r2Az.354293zlyemC.243202mlt-Aq.132252q-y-v 422132ydsimgj9qxz.G3tS1pL2o.143143.1541a43neo4A.5315a34hloAb.421202bnepAn.123442n-fpy',
    '21222okcdl0rqx.S2eP1fG17.21424Ai.3421b2ike7Aj.326251j-e8kC 311233cdsiag26.S2yF18G3z.24638eA.325241ey8zAj.521341j-eyc 42112ifdsvycozk5m.D2uP14F20.43625pA.364044puaeAq.421444q-glCr.123353r-glCf 412224ictd1l03p.F26H1mM2y.142499.42139398wse.423092e8wsAi.432351ijrxA 511125ztc6awg9mp.F1sH1qS1i.62134b.312255bhlkAh.165354h-ylsC.423052s-y-z 51222b7dstckihwvn.M23L15G2p.4251aAf.2311a3f35p8.321131845j6.521431635j7A 512233ztc5ip9dl4ks.G2oH1eS1g.32505aC.312055aoe-m.126464mo6-w.246353wue-Ay.241052yvj-Az 31223y6tsdokn0bg.F3iG1lM39.4215axA.136442xqlfu.413242uplfA.453202uplfAi.215572i-le6',
    // 龙宫
    '31212ukj7bqt49od2.H26F1wD1r.42514vCu.253192uiv-pA.241141piv-Ak 21133bz7lkgt3h.H12P1yG11.56225e.564051e2s1Aq.651151q-r1z 312220k7l9jrfav.H2hP1oD15.415453C.12305235i-A.13525135d-A8.4313518-d-k 521224xj71m5gi2k.F38L1nD2r.3142cA3.3641c338hxAe.142052e8byAl.513551l-byx 41122ve9l7citk60qs.H1hS1wG28.34554jCp.123094pfwev.312163vdyepAj.342541j-xfeC 512224yl79jb3mo60.H3kL1nD3x.2511daA.4255a4avnzkA.124083kvnzAq.431182q-tzy 41222yij97p1r4ne.G3aP1cL23.36416mA.215364mad3Ag.431483gak3Af.231182f-k28C.2532018-f2Ci 41122npjl79wgdi4t.S20F1qD16.61254s.234084s8r6y.234083ykr6Ax.251042xercqA.132141q-rcp',
    '31132uw7l9jh4k.D18S1vG1n.53124iA.321142i-xmp.216142p-ymwC 11222xa97pizls20.G1kL1wS2u.21653n.124431nkqwb.315241bkrqaA 312231z9jesyqf4lc.H13L1mP2w.12443A3.5120833-nrgC.213031g-nmCm.431131m-n-z 41212nujl9dmbx5w1q.H2vP18G2h.51306s.125053skehAr.125453rkehAp.123252p-kgu 51222w0lj97fnsah.G36S18D1k.21414Cq.6340a4qc8-dA.2531a3dc8-A6.4122426ie-A0 321234kj7l92afu.D2qP10S2p.162155.2310035x1k4.4351534m8ebAg.653092gm8eAk 41122zi7lj93t8xy.S2fL1eG2c.6350dsAr.612273rbedCq.341042qnedCo.421431ore-pA.132231p-e-i 31232z3l9d4f6oc.D20L1hS2u.26117s.421193s7hvk.312292k8gvAj.123141j8gvkA.365271k-gv3',
    '4213259jluxev4ikm.G1wP12H1g.26120Cn.652054nw9-sAh.214453h-a-9 211122n7jlxgtsz.H1bL1hG31.5313b9.5230319bh1Am.234031m-h1n 52212hdl97j6gs5an.H3fS1rG13.41239mA.214094mfv3Ar.132043reu3kA.412242k-u3dC 41132osj9l7uf1m2x.D3qF13S18.35159A.2415d3oqecAp.156081pqkcAq.413041q-k8s 412222h97jlpcmvt.H3sF11L1y.216093.6125933n2saA.214142an3sAAb.241141b-4shC 4112209j7mkztdriu.F23P1fS2w.321346.12414461eqA0.14309301elA1.5430921-8l9 51212ho9ljmwa1i43p.L2xP12G2y.23409nC.413134nx2yCs.123483sxe-Aq.412001qxk-Au.231001u-k-o 31223vajlhqb1pe3.M2tL1cG3y.31203o.2155a3oscxd.521431drcxA7.1620317kcrA8.2413318-cra',
    '311333kljnye02hg.D2qG11P1c.23115Ca.3243b3ap1-Af.326162fp1-Ak 21112anl9mrgfpqz.F1cD1yL1o.53135b.316052betoh.215352h3toAn 41222s87l9dyxchk.G2qL15H2f.1232bCn.431192nrbfCg.352231gsb-A3.1243013mb-8A 31223w8l796dqbe.H24P1jF3k.32139r.421392rgjksA.123041s4jrmA.425551m-kr8 31222iy7jlr24td5cw.D2kF1sL1n.23105oA.612242oqemAp.152141p-kmq.426041q-kmyC 31112bxj79ihq0w8z.F2dP1mG2o.21409g.235092gfmpAn.146051ngmpAt.541351t-mpx 512223xlj9i8pzw.G3kF1rP11.24124Cb.3514a4bkg-aA.312443akg-Ah.541042hkg-sA.152441s-m-x 41222ih79n2f0lz.F33L1dG2j.6321dq.231372qkdis.312341srjiAm.213241mrkjAg.423001gmkjAh',
    // 画院
    '31222gx8rmainob.S2zP1yG20.25636lAAk.4162b2k-y6Cl.453351l-s7Cx 11123y2r8d4loh0xs.L19P1iG1u.21453n.432351n9kvAg.462351g-fv2 41123xbrm8cw2ts4ue.F2hP19S1a.31414qC.416293qlf-A.124352qlk-Al.163201l-k-b 41132tpmdug2cvyrjf.D2xP1eG29.52125An.1322a3nxl9s.235151sxl9Ax.142201x-s9p 41223p1rd8mj0xiuaz.D1nG17S15.32139k.3152a3kt74Ae.124502e-6hC3.1322623-7-1 31222csmdrtxij5.L2yP13S2u.352156.5421936y1o9.1432729s2phA.134441hy3ksA 21212w9m8cpn246hj.G2lP1kH2q.31205Cu.163151ulkso.356301olkwvACo.456451olk-dAe.531351e-k-9 41222z5mrea2kl93ht.S21P1yH3w.6130en.125442n8sxb.231141bfns5.1230415bgnA4.3142514bgfA5',
    '312320xd8rmcfnib.P1lH1qG1p.2355aeC.541151elq-Ap.314551p-q-x 321224ydrm8wqpvfi.G2lF12P11.34154aA.326143al32An.321042n-g9y 41113xbrmdy3cfev4.L2pH1sP1h.42158Aw.452153wpthAq.213053q-xgCl.126452l-w-b 31223zcmd0vhok3nu.S2bF1tL2a.5213by.4152b2yft9As.245441s8tfAp.431141p-qfc 21123w4m8xl1srd.L2tS1qP13.12424p.412542ptqfCk.521172ktq-a.451541atp-AA4 51213cs8dmrk6tn.F20H19G13.26525u.132195uel9Av.123503vpafAx.3213b3x-lfs 312224idmryq3g8eb.G31F16P2l.361209CC4.415243427-aA.132543a29-Af.142542f29-Ak.134241k-f-i 32233ondr8jq4lh.G37H1fL2g.43245iAo.125083o7pfv.243252v7pey.132532y7ukmA.512282m7weAn',
    '21112aodr8xfnty.P2sL11G12.24303C3.3145323g1-A7.2164327l1-Ao 41232x2drm8vs5.F2zP1bL2k.21547Aj.521083jq9kA7.2411517-ek2 41223vn8rmea3ztgl.M16F1yS2c.31218Cx.3414b2xdycC.543241xjy-As.321341s-y-n 312221gdmr8na0j.F2yP15G2v.152152.2130932f3p9.4230429f3pAh.1250b2hg3qAg 311221gmd8rl539.L2bP1kS1f.241140.4320530ae7Cc.325582caj-eA.123501ebj-fAg 41222v6drw3muoj7h.S28L1iG20.31454k.243044k2i6eA.123564e2i6A2.3423922-c06 41132w4dm8r5np6.G31H1qP2l.21305Cv.641254v7qlCiA.126153i7g-Aj.241052j7h-eA.523051e-h-4 221222v8mrpsxeg75d.F24P10G1b.213091.541141120ac.123041c609i.143041ic69Ao.462451oic9Av',
    '41122cp8d2e1u703.S2mL1aP1z.54207kA.132243knayCi.421232il9-pA 21122x0mr8dzub.F2tL1fP2w.5243cAq.514101qxfwAc.134231c-eq0 32212un8drgovi2.F2eL1cG2s.64243pAA.321463p-6skC.325231k-6mCl.241131l-7-n 3221204rm9o2ktfv.S2bL18P2w.231136.2152c3638qdA.652001d38jAg.213031g-8q4 312134imrsdxzkbuel.F32L1jS15.41334C3.13204332j-A9.46527292j-Ac.214231c7j-Ai 31222ub8mrijd0zx7w.F25L1lG1c.31503p.132073pflcAq.132332qklcAe.614031e-lcb 51112x2m8rd54neq19.F1uL16D2k.25119y.231554yx6fAs.413453s-7flC.431201l-7fCg.236431g-7-2 51213vzmr8aiwdcfx.S2jP1qH26.14219Au.421394uep6v.4513e3vep6l.342201leq7Ay.523351y-qkz',
].map(row => row.split(' '));
