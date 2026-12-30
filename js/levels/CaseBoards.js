import { MonsterData } from '../monsters/MonsterData.js';
import { CaseMonsters } from '../monsters/CaseMonsters.js';
import { evidenceFloors } from './RevisitDice.js';
import { caseHint } from './CaseHints.js';

// 每行对应一个地区。案内的行进顺序从入口到腹地，四案各有自己的时间或景致。
const locations = [
    '芦汀 栈桥 旧船 津亭 沙洲 灯塔 渔舍 江心 浮台 江门 泊岸 水关',
    '竹篱 碓房 晒坪 水碾 帘架 纸库 砚池 染坊 夹院 刻房 灰窑 祖堂',
    '石径 山门 鼓亭 前殿 回廊 斋房 经楼 塔林 莲池 禅院 戒坛 佛龛',
    '官道 驿门 草棚 马厩 井台 柴房 邮亭 酒肆 更楼 角门 后街 旧寨',
    '盐滩 石梯 煮棚 井口 汲台 卤沟 矿巷 石槽 盐仓 暗渠 断桥 井心',
    '戏街 票亭 耳房 鼓楼 幕后 妆台 包厢 看台 帷门 侧台 吊楼 正台',
    '溪口 花圃 山径 药庐 泉眼 竹架 石涧 丹房 草坡 林坳 瀑潭 谷底',
    '牌楼 茶摊 曲巷 钱庄 当铺 灯街 荒店 货栈 长廊 影壁 祭铺 城隍庙',
    '芦岸 浅滩 石堤 水阁 孤洲 荷塘 桥洞 画舫 湖心廊 凉亭 回湾 镜台',
    '林口 峡道 哨棚 烽台 栈道 冰河 山坳 敌楼 砦门 箭垛 兵营 关城',
    '海眼 珊瑚礁 珠门 水府 贝阙 石柱廊 碧池 龙阶 玉桥 回澜殿 珠库 龙庭',
    '纸门 书斋 墨室 画堂 廊桥 画壁 旧轩 印房 曲廊 藏卷楼 砚台 真迹阁'
].map(row => row.split(' '));

const scenery = [
    '朝雾 暮潮 夜雨 残月', '晓烟 薄暮 秋雨 月下', '晨钟 夕照 山雨 霜夜',
    '晓风 黄昏 风沙 寒夜', '薄雾 暮烟 细雨 夜半', '晨光 斜阳 灯下 深夜',
    '朝露 晚霞 雨后 星夜', '晨雾 日暮 灯下 更深', '晓雾 落日 阵雨 月下',
    '晓霜 残阳 风雪 寒星', '潮起 潮落 暗潮 月影', '晨曦 余晖 墨雨 月色'
].map(row => row.split(' '));

const species = {
    L: CaseMonsters.lantern, P: CaseMonsters.paper, F: CaseMonsters.fox, G: CaseMonsters.guardian,
    S: MonsterData.giantScorpion, H: MonsterData.flyingHead, M: MonsterData.mandrill, D: MonsterData.dragon
};

function tile(code) {
    const index = parseInt(code, 36);
    return { x: index % 6, y: Math.floor(index / 6) };
}

// 残阳箭垛的旧远印贴墙。已经领过奖励的战局仍可在此处借墙挡伤。
export function previousFarSigil(caseId, floor) {
    return caseId === 38 && floor === 10 ? tile('x') : null;
}

// 第二、三段只增加生命，不改变前面学过的破甲和合击数值。
const growth = { L: [5, 9], P: [7, 11], F: [8, 11], G: [8, 12] };

function occupant(type, position, id, floor) {
    const monster = species[type];
    const bonus = (growth[type] || []).filter(threshold => floor >= threshold).length;
    return { ...monster, id: 'm' + id, hp: monster.hp + bonus, ...tile(position) };
}

// 坐标以 36 进制单字表示 y * 6 + x。前四字依次为入口、出口、近印、远印，
// 随后为石壁。点号后每两字表示一个敌人的种类和位置，排列顺序即寻位顺序。
export function getCaseBoard(caseId, floor) {
    if (!Number.isInteger(caseId) || caseId < 1 || caseId > 48
        || !Number.isInteger(floor) || floor < 1 || floor > 12) {
        throw new RangeError('异闻案号为 1–48，层数为 1–12');
    }
    const region = Math.floor((caseId - 1) / 4);
    const [terrain, group] = boards[caseId - 1][floor - 1].split('.');
    const sigils = [tile(terrain[2]), tile(terrain[3])];
    const index = evidenceFloors.indexOf(floor);
    const monsters = [];
    for (let i = 0; i < group.length; i += 2) {
        monsters.push(occupant(group[i], group[i + 1], monsters.length + 1, floor));
    }
    const level = {
        id: floor,
        name: scenery[region][(caseId - 1) % 4] + locations[region][floor - 1],
        isBoss: floor % 4 === 0,
        gridSize: { rows: 6, cols: 6 },
        playerStart: tile(terrain[0]),
        exitPosition: tile(terrain[1]),
        sigils,
        evidence: index < 0 ? null : { ...sigils[1], index },
        walls: terrain.slice(4).split('').map(tile),
        monsters
    };
    level.subtitle = caseHint(caseId, level);
    return level;
}

const boards = [
    // 渡口
    'u9ot67mnbp.Ly z3xfjkabew.LuS4 v6p7cdstb9.PaHf y3w867mniqec.D1S0 x2ydjkabgh.LnP1P7 y7z5cdstno.SuL9P1 w1vh67mnf8.P3PzSa v8ohjkabrs2m.DfL3 w9u7cdsta2n.FzF0P6 vbi967mnra.MzL1 w1o2jkab6dv.L9PhSuF3 y0zicdstvg.G7L6LeF5',
    'oypgjkab3i.Sr u4v7cdst2q.PxPl itjb67mnlea.L5S9Sh igo5jkabyxm.G9Lf inuxcdst8vw.SzP1P3 ibct67mnyl4.HzPgL3 0m8pjkabyd.LuLoSe 6h0ycdst29.DwLmP5 6g0qjkabo1w.LhFuSz 0a6ncdstlxf7.SoLbLeSq ohi267mn438q.HyFtF5Pg 6hcyjkab8mod.GxF5L4Pi',
    'h7bqcdstwm.PuFi h1by67mnjed.HzPwPo h7nijkabwqt.LdSo ho50cdst6a.DuLj zdt367mn42kw.SaLbLu nctojkab7hr3.PyLdF2 5746cdstlk.H1FoLv tdsu67mnv4.GiS2 zpt2jkabn8e.SiF0Hq 5chk67mnwes.SqPxSi zotj67mn8sdb.H9F5Pl t0z8jkabynl2.DdL6Pv',
    '5s4d67mnchy.F8 1z8qjkabhrw.LvPi 5v46cdstx9.L8PjPg 3o5t67mny2.GcPu 1rcsjkabdw.ShS5 2x0ycdstol3.FiSrPh 2p1s67mnt8o.FySrSj 1x2ljkabsh8.DrHt 3s5ijkab7dp.FyPuShSw 1u0h67mnq4ge.FvLbSs 3o5qjkabdvf6.HmSwF0 3z4i67mnj9sx.GcLoSySq',
    // 纸坊
    'x8v9djagyp3.L7S2 v1in8emsg6.FaL4 w1ya7dms46.L3P8 x2z6djagcio.G1Pe v9uf8emsca7r.H0L2 w5un7dms1gj.PhL2F4 v4r8djagsilp.HkF2P7 x0t98emsviqc.D7PgHu v4un7dms8y.F5SxPlPb y9zudjagvts.SkF8L7 w3y78emsa1.FzFcL6 w9x57dms1v4.GaSyL2',
    'uavt8ems19.SzP0 ihcl7dmsj4.LtS9 cs8ndjaghy.L4PxPo ct6r8ems2yod.GxSz cajy7dmsbq.HoPxP3 ohu9djagmi37.H1PfLw itcz8emsgq74.PnPfS1 i4cy7dms9tbj.D5FzLh cyobdjagmv9.FqF5Pr 6ncldjagfvik.S4LwLbSy is74djagym.H9FzPh ihcfdjagm1.DrPxLt',
    'noh67dmsjkf.Lc n0hcdjagwkb.PqSz 5u3j8emsd9t.ShPgFw bjhu7dmsw1.G8Lv n6lcdjagp1.FiLo tczk8emsy1x.L7PlSj tcn37dms9jyg.HqPxSa nph7djagw4.DkS6 tun48emsl1dh.FcLoHa tcx27dmspkq1.HvFbPe tin78emsgjhv.H2FaFpPw zptd8ems7gkb.DcHfS4P6',
    '4z5sdjag9m.PeFc 3zbc8ems6g4.FoSq 2z3n7dmseq1.LbSiSk 2z6xdjagsp.DyPn 5u4v8ems9ya.F2SwPf 4qbj7dms62g.PkSvPh 1s6hdjagnfw.LzPkPm 4qhx8emsyv.GcFtPk 0qcbdjagrpy.FxPlLwSn 1rcv8emsgdj.HhFuPbS5 3z4n8emslga.MqLxPo 1x9o7dms4fn.GzLhLpFu',
    // 山寺
    'u2ob7ajm6w.L4 u0v9efpswt.F2H6 u7o9dgpsa3.LhSe ubo27ajm39f.GhF8 z1yjefpsvgw7.L9S5Fi x4k2dgpsvcb8.PhL6F9 v3in7ajmqg.HsF4Px u2vtefps1g.DzPaS6 v0u5dgpsy4.S2ShHi w5xcdgpsrq.F4PfS1H8 v6o8efpsgbx.HtS4Fh w3x9dgpsft.G4H2P0Pi',
    '6n0xefpsyv7.LlSz ct0ndgps37.PvSz o4ug7ajml2s.PqP6S8 ugv9efpst72.GhHl i5obdgpsmatw.L8ShP0 uhwz7ajmge.PcHyF3 cy1xefpsrv.F8SzP5 umi2dgps3cb.D0LkPr 0b2w7ajmnvc.LgLtPhHq 0y8nefpsta.MrLx cn0w7ajm9lv.ShLtHrPf uzv67ajmslw.GtF1L9Pb',
    'bcmvdgpseyo.P2Fw zox87ajmp3.PiPv 509qefpsth.LrFd zjnedgps8b.GvPr n1to7ajm9p.HvL2 nim2efps8ybl.L1S3F0 t0zcdgpshkx.M5Po hu5d7ajmcr3.G9S6L1 h1buefpsy24.FdSoPzP3 n6bodgpsf1a8.S0HjFz bo367ajmtp.HdFwPu bcaoefpsgy.DdHvP2',
    '1ycl7ajmt3.Fp 1y7gefpsqa.FnSl 3yendgpstw1.SmP5Fx 4w3k7ajmh6.DvPd 4r36efps7lob.FgFt 3v5ldgpsmf.SkPcLo 4wh67ajmed.LrL0Fv 1x0oefps6q8.GtLyFv 0q6vdgps2t8.LrFbS5 2v9refpst3k.SoLuLySw 4wbtdgpsoel.FnF6Li 2z1n7ajm8pc.GeFtH4',
    // 荒驿
    'x5tbpkfao.PuPh u3wndkrhx1.PfS4 x5wf7elnk.P3PcSu u4v7pkf863.DtSl y9xcdkrpg8.F6L4Pl z3rb7elj64o.SiP0L9 w2ozpkf1yg.HnF5Pu z7yudkr2g.GfPwFh v5r67elk8.SmF0H1 u3v9pkfxqb.S5PyP0L2 w0x3dkr9qb.SeL4H1Pj wbo7pkfjx6.G4L8L3Fg',
    'utw8dkr93.LmPb ugvn7elypb.L6Sa oyi0pkf7sc.StP1Fg cy6sdkrwm2.DzL3 cy6m7elop.FhFn 0h6opkfv9.PeH4Fb inusdkrwm.SyH5P1 6h157elp4y.GuHbLv 056tdkrvey7.FuP9LgSc uno8dkr1bj2.LgF4SiFz obu17elvdnf.H9ShFx utj0dkr6ef.DnLgP1',
    'nia67elf4j.Fk n7hjpkf4v.HoPi n7t2dkrco.PqL6Fu 503z7elnti9.GhFy tozepkfmy.F7L1 n0zcdkryqb.P3S1P8 hin67el4r.HvFcLj t6zvpkfjo.GdS2L3 5ihcdkrv6mx.L1L7F0 b1h6pkfgodm.ScFvLx hibepkfo9a.L6P5F0L7 z1so7elcwp3.D0PrPdL2',
    '4zavpkfnc.HqP6 2w3sdkr6a.FtHb 5v4r7elqi.LoFw 1w9opkf7sey.DvPr 4obwdkrsx6.SiPmP1 1u0g7elam4r.FvSbPw 4z2vpkfi17.ScLyFx 4x3udkr7g1o.GmLcPq 1q0ypkfmvn.PaFsL5 3zfx7el1jb.HtF0Pc 3z4udkrabh.FgFsLv 1z0r7elqcki.GtHjFb',
    // 盐井
    'v1p3elqjwk.Fg waoz8fkdtei.H5Py v6u28fkdet.H3PbFa ybsoelqjpik8.GmPd u7pnelqjgkh.S5LzL3 v1w09gleif2.SyP7L5 v4u29gle7fw1.LiL3Ft ubj18fkdw6ea.D9L5S2 v0jg8fkdwe.F9L2H4 wbp7elqjd1k.SgP9PhL4 y1zd9glefrh8.H5S2F0 y4w1elqjk2no.GaL7L9Fu',
    'c48t9gle1nf.PvPm 6z7a8fkdenj.PySl i4jg8fkdxe.P7Ha 056h9glefcp.G4Fi cm1welqj8k.H2PrPx usv08fkdei.FbSlP1 6t0g8fkdhey1.HzLbFs umo89glepf.DtP3Hq ubvselqjtk1.L6LgPdH5 u5wtelqjmskh.S7PiSg o5dgelqjknv.LhPxS6Pw u4ozelqjkib.G9L2S0St',
    'b6aj9glefh8.LcSv nct39glefp7.H8PoP6 hpndelqjk3t.LrPc bja79glefhqs.DiHr numv9gletfwr.F1Fi t7hj8fkdema.L1S4Fc zota8fkdemg4.L2P9P6 tcx98fkd3ebq.GiLvPa hvbj8fkdm1e.FuS2P4Py h7fzelqj3kmt.F0PwSyH1 b0ad9gleqhfi.HtFxFkPc zot28fkdegiq.GuS7Pv',
    '1y6melqj3nk.S5Sh 0r259glemf.F4Pt 5paz8fkdhev.P7LyFo 0vcrelqja4k.DyLo 3y7relqjompk.FzSxPg 4u5w9gledxfi.P0S8Pj 5w3l8fkdj1e.H7FoPq 5xb7elqjk31.GwPiPu 4x5m9glep2fq.SkScHt 1r9p8fkdme.LbHoPu 5o4z8fkdepya.LtPjFxLu 3x4c8fkdj91e.GsHgFi',
    // 戏楼
    'wax8klmoe.S2 v3injkmg4.ScPt v9w1def7or.LnShS8 w0x2klmtd3q.GoS9 w1q2jkm7y.H6PoPc x2s6defto9w.S1LhPv z9yvklmqe.F1F3Pu x0zdjkmtsb8.G9PfP2 w6undefoy.F0SbPcP8 ybr7klms8d.FgP9S0H2 y9xhjkmgedn.HuF0P3 x1wcdeft8ha.D6L0L3Pg',
    'obusjkmwrv.Ln u5o7defqt.HjPn 0g1nklm78.SzPt otdgjkme9f.DhL3 6ti4def1r2k.FaLv 6y0sklm28n9.PtSePo cn0ljkmpe.L5FuHy ohk2def1vq.G0P4Pb 6n25klma9sd.F3PoSwSv o4dhjkm3x.LtHaPr 6n74defioga.FsFbLx 6z7vklmpeo.DxLyFh',
    'hp5cdefs4.LiFj hon7klmbti.P3P4 hot2jkm47.H6P0Fz n7yvdefroq.GkPj bif0klmhps.SyS1 bvhijkm92.HcP8L7 b1h7deflns.MvP2 bdhqklma6sj.D1FvPe tchejkm3aq.F9L8H2 5v9sdefat.SpHgFr 5i3qklm8o1.L6PnSuPd tdzbjkmoq9h.GcS0Pf',
    '0v6xklmwr.P8Fn 1s0pjkmet.LwSx 4w8ydefxko.PhPlS0 2y1wklm3ri.DsP4 1y0rjkmqa6h.HnL5 2x8tdefjq.F6SyFo 3s5rklmwybg.F7SnPe 2v1qjkm87.GnPrS6 1ocudefts.S5PbHj 4r5iklm91p.SqFzLw 2y3mdefj8n.FoLqS5Pp 3yaqdefso4r.DmP6Lw',
    // 药谷
    'w7qaijghtd.SeP3 v6utdemn372.FhSy v0x9cdmnjy8.LbPfPi v6r8ijghbx7q.DdP3 x8tidemnjv.S5L4L9 z6t1ijgh7km4.L0PpSe wbycijghnr.H6L7F8 wbq2demn1a.GhPgP4 z8ticdmnsg.F2P3LpS6 v8phdemnrw6.M1P4 wbs3demnil.PjH8H5F6 ubonijghwxd.D9F1S0Pl',
    'u5ibdemnghw.S4 uzv8cdmn9gj.L1S0 uso8ijghqb.L6Fz cb0fdemn7k.DlFv 056hcdmnq2.FiSgSw 0mc5ijgh7ok.FbSpPe ig7hdemnp2ao.LzLyF9 u4vzcdmnsq1g.GaP3Ft 650bijghp1.L4FnSt 650bijghvtkx.HuFyPfSo 6g0scdmnbto.HqSvSp uzonijgh3rm1.GyF4La',
    'hob7cdmnkiy.F6 5vbcijghs3.FnP0 tvzidemnlh6.H5P3F7 zuyicdmn6q.G7Fj z0tcijghls.HpH7Fo z1tpdemn3qs6.P2LkFi 56hicdmn9slk.LxLqS0 b05yijghkc7.DsL2St hua7demnx1.S8F0Hz zpycijghm8a.L4FbSuF1 z1tcdemn8b3.L6PhF4L0 50hidemn8y.G1L6H7',
    '3tbxijgh6r.LnFy 3o1kdemnwfp.PvPb 5r4pcdmnqa.LwPz 3u9cijgh84.GpLe 1q2hdemn7t.LwSlFp 3y2icdmnr84l.HuPvLq 1z7qijghkd.HlFtPb 3q2odemnsr1p.DvFjLu 2v0hcdmnxt.FsSiP6Pg 3s2vijghypm8.MzLq 2s1kijgha8.LoP0SyFq 4wbscdmnvg.GrHtF6',
    // 鬼市
    'zat1pqjf23k.Sd y8zoa9gjkn.HuPf y2xg7d8mol.LvSfS3 x7v9pqjfioha.D3Hu u2i0a9gjcq.SeSz x5y97d8m2ra3.L0PiS6 y8n4pqjf9xi2.PoPwS3 x5vha9gjmk6.D3PiSb y6x2a9gjpm3.F4P5S1S0 wbv3pqjfdi49.H2FePlS1 y2mda9gj8xbe.L3PnF0L6 y0we7d8mpcr.G9HuF2',
    '6yena9gjoh.SbPf i46x7d8mq9.FrSv uzogpqjf7m.PdHb ohu3a9gjc8.DtS1 6h037d8m12v.FwSfPq 6m0xpqjfr7n.LzSbF2 cyina9gjp36.HeFbLt 6t097d8mwo1i.GxLnFa oturpqjfwbm.S3S7Hg 0n647d8mqsco.HtFvPz 0h1s7d8mb2.LpPlSgPo uhotpqjflna.D5LzPm',
    'bi5z7d8myk.HtPe ndz1pqjfam.F8H4 n1sca9gj8lh.PqP3S6 bpfi7d8m9ge.DwLn 50bipqjflamy.H6PhP2 bd5va9gjiteo.HpPnLw nuyj7d8mgb.S1LkF2 b6mcpqjfwl.GdHySi t7n3a9gj2s.F0SdPxPo tuzvpqjf7x.LdL3Ho bd4va9gj3pcw.S1L7HxP6 z6y2a9gj7lx.GdLuLiFw',
    '1v0spqjfmb3.SxSz 2p8ra9gjbx.LuSw 5v3c7d8mnx1.LoP9 5s4xpqjf2183.D0Pk 3s4qa9gjicyk.FzS0Sw 0q1b7d8mhi.F9SoPj 3obwpqjfym.P6SuSi 5ubwa9gj1q.GoS0L6 3u1i7d8msej.SpPvHr 3s1vpqjfa4l.MzPg 2s3na9gj1im.PpHzHcFo 2o0r7d8my4s.GuFlSj',
    // 镜湖
    'z2tudjgmpx8.LwPk v5o78q9r2yj6.FdPm x0w87pasv9d.HtPiF3 w7x2djgm1v.G4Ph vai28q9rmkg.L6PhPl z6to7pas2h.FdSvPf w2y57pas8c4iv.HdL3F6 x8phdjgmvksyc.D7LtPu u9oy7pask2e.F3FzHf xayi8q9rlshj.HtF6PdSg w4o08q9rsf1.S5LeHcPt w9vt7pas62x.G8F0Hg',
    'ozw38q9rj6.LhFy ch637pas18v.LbS5 o4wfdjgmepsy.LrPlPc 6g0w8q9rm71.GkFx 6n0r7paseo4mw.LgStPf obu6djgm4cv.PsL1Ft 0y6udjgm4v7e.HpFbPa 6hcldjgm43y.D5SxLs ca6x8q9r4w7v.FmPnS5Sh 6t047pasmlb.FwF5Hz c5dn8q9rvsg7.M3LbPw 650w8q9rfgc1.G3FaFySb',
    'z0tb7pas9v.P6Fh h7bedjgm4t.LiFq h6528q9r1jx.PlL4Fu 5dby7pasxgih.G6Ht n1tpdjgmcvb.HxL6 zixf8q9rpcgns.L6PeSv 57hkdjgmyp26.SwL1Fn zjxf8q9rmpa3i.DeP7Hw 5ibq7pas2gd.FcP1LwSt 5o3y8q9rlvtm.HcF1Pw 5jb17pashgx6l.H9SnF0 hvb6djgmatc.DpHrS7Pl',
    '2w6hdjgm8po.PsPr 4tfw8q9rmjy.HzP2Ps 4v3m7pasdo19.L6St 5ybedjgmqa1so.DxFr 3t2v8q9r1w.FySkPn 3q2y7pasi1.PtSnPj 1o0b7pas9x.FmFvPr 1s2b8q9rhw.GgHjLv 0tcr7pas4jk9.SxFgHu 2z4idjgmp1a.LtFxSoFb 2x0v7pasti6b.FhLwSnPf 5p4z8q9rax3id.GeLtLyF0',
    // 雪关
    'y5zopq9at73.HePf u4w678rscbtm.FkLh x1z267stbw.LcS3 y3z0pq9as1tv.DoSe y4t278rs3mhbo.SjL0Ll v5on67stjmxq.SbP2L3 x1v6pq9a7bjt.HcFhL0 x7vbpq9akg.GfSmP6 v3uzpq9ay8.FnF1Hh v5unpq9aksht.MlL1P2 y9zu78rsvgewt.P2HhH3Fi x3y567ste9rb.G4FcLoPu',
    '0h1l78rstm.SwSf iycm67stop.HaP2Pg uho7pq9ag1t.LiSsSz 6gch78rsyabln.D5S9 6ydbpq9aokmf.L5SnFj ohwzpq9aml837.PdSrP5 ohuspq9atxm.MeL7 uavm78rsc4.GwPxFh 641w78rs2tp9.PgHfSk 056a78rspf.HkFyPmSn obim67strqa.LyPxFnLw ca1y78rsdf2n.DgF5LbHt',
    'bdhq67stmx8p.PfPz ndmcpq9atbv.S6Py hu9y78rsbt.FzPl nvb267strw.GqH1 hvnopq9ajtdsb.ScS8 npb178rslfq.FjS3Fw hib0pq9avc.L1P8Pj hc5v78rsado.DpPjHq ncf078rsbad.FpF6Pz t0z278rsxbg.HcF9Pv nch178rsgbtpi.SkL6HoPe n7supq9abojtl.DdLfL6Pc',
    '3w2ipq9aoe6.PnF7 5ube78rsw1ta.PkPd 3x4n67st9p.LyFg 5v4wpq9a36.GiFx 2z3w78rsnq.LoSuPc 4qay67st8j3ob.HnPcL2 1z3m78rshoi.MxPf 3y1n67stmb.GxHvLw 4z5i78rspb.LyFcSq 1v0g67sthwda.FzScHeHx 4v5x78rsecbm.LiPhSzF6 3w4zpq9a7os.DmPuP0Lk',
    // 龙宫
    'vbwfegqscmp6.H1Py u0o3dfhq8a.HePmPs z5yp79jlcw.H6PkF3 z9yjegqskl.D7S5 xaw3dfhqir2.F4ScPl w0s579jlon4.LcP8Sf z1tdegqs3b.MfP6 y8ziegqsj4.DdPpH6 u8vn79jlqm.LhF0Sg w1xcegqsfd.F8FzH7 w2o679jlxc.H1FhFnPt vax0dfhqt2.GbH5Hy',
    '6tjbdfhqe3.PpF4 0ac479jlvm3.F8Hg oav0egqs6wb.P7LnFx 6bcwdfhqxji.DpLz o4u679jlghcx.S5L3L0 invaegqslc87.P6H9F4 u5o279jlyc1.H3PiSh 6h0v79jlo1.GaLqL5 i4vzegqs6pc82.FaSrP0Pk cm64dfhqblao.FvP1SzH3 cn8b79jleih.PrHfHuF4 uziydfhq2sne.D5L7LaPt',
    '5pgy79jlhs6.LqF3 h0nwegqsio2.SyPx 5p9idfhq1j2.PtHe 5p4q79jlk2hof.DdHu zuydegqs49.HhPrPf tux8dfhq4e.L0SwF5 tvndegqsohr.H0L7F2 bv9idfhqe4w1.GpSzSm bd4z79jl3syp.F6PrSvS1 bo9xegqsh2.SuLvLjS1 z1yu79jlroe.FwF3H0 zix9egqsmwf.D8FvS4P2',
    '5p4wegqs1omk.LvP2 4ygcdfhqkt.FoLr 4v5679jl8rp2.SsFx 4pategqskvhi.GdLy 2o3udfhqsay4.FvS5Sn 1z0s79jlpkh.PeLrFi 4o5vegqs3x.HzFjPk 3u2zegqscbw9.DdPkSr 3y2vegqs9ano7.FxFzPr 2p0begqs93kn.LzF5SwFu 0sc579jlp3oq4.HhSxFw 4p5tegqs86kc.DjFyFuS1',
    // 画院
    'v9itd8grsbf.LaPz y4zgefklrc.H6PjPm u3j28dmrc1w.S9Pf u2i0d8gry9q.D7Pa w7j1efklvn2.HdL4 waxe8dmrgkb3h.H7P1L9 vaund8grcom7t.H2PeSh v9x58dmrthnbq.G2S3L1 y8mcefklv6.F0LiH3 y5ncd8grmk3t.HeF2PjS6 y3n6d8grja.LbPqS1Pu vbi2efkl4j1.GtF5PyPn',
    'is7aefklb6j.S1Pu 6g0q8dmri2.PkP4 o4u1d8grva6.LtF9 64jyefkl2cot.GbLw ugvc8dmrqjh9l.LsS5Pi i5cxd8grkj9.PaH2Fy 0scaefklng.F5FoPy unozd8grtpb1c.D0F7Ly 6ycnd8grvhi.SoPtHb cni48dmre9vqg.MsLyPf iyoxd8grqfs.FtFbL5 6mcxefkl3ia2h.GyL8PqPb',
    '5o4l8dmrnivg.LsFt 509yd8gre3t.PqS1 tvn5efkl6qo.FbPw 5vhe8dmrgc.DjSu nit6d8gr2w7.S1L3Lv hvsdefklg8.F1S2P5 t0xe8dmri9b.H3F1Lp zim4efkl79ah.GjH1Pn bu4defklywh.FqStPiPm h0gjefkl2nm7a.LqLoHv hi4w8dmrvnk3.HyF9P2 tigjefklvh9y3.D7F0LqH6',
    '4z3jd8grhqmn.LxSu 2s9iefkl1pmr.FyLu 3v4n8dmr1k.S0PoFu 5ub7d8grke.GsS6 1y0uefklip6.H5PoP4 5pho8dmraqcx.P3SiPg 1z6n8dmrow.FySiSx 3v5refklgjyi.GwL7P1 1s6u8dmrvwp3l.FtPgLzSi 3q4nefklh1b.FiFzHj 4zgdefklph8.SoLyHsPv 1xcud8gro2.DzP3PwPj',
].map(row => row.split(' '));
