/**
 * 叙事排版「高级感口播」的风格表（风格1、风格2）。规则：《高级口播剪辑风格开发手册》第 2 章（全部高级口播风格共用）+ 第 3 章（素净版）。
 * 机制和 29–33 共用（trackKit.ts 跟头运镜 / 人后文字 / 胸前字幕，trackScene.ts 一帧怎么画，trackStyles.ts 的笔）；
 * 这里只放这个技能自己的笔配置和组件表。MG 演示全是这个技能自己的（premiumMg.ts，按 TED-Ed《How containerization shaped the modern world》的字幕内容做）。
 *
 * 风格1「象牙香槟」：象牙白细黑体（300）拉开字距，香槟色只点关键词，大数字换细衬线（Cormorant Garamond）；极淡的暖光；
 * 线是一像素的细线，不用虚线、不用圆角；全屏 MG 落在压暗的主画面、深色浅渐变或颗粒纸上。
 *
 * 风格2「月白青瓷」（用户 2026-12-12：去掉全屏 B-roll，只有主画面上的；MG 不和风格1 重复；按 TED-Ed《Questions No One Knows the Answers to》字幕做）：
 * 月白宋体（Noto Serif SC 300），青瓷色点关键词、淡紫灰做辅色，大数字用 Sora 细体；极淡的青光；没有全屏段（没有全屏 B-roll、没有全屏 MG），
 * MG 全都透明叠在主画面上（头顶 / 头后、9:16 字幕下方），演示是 premiumMg2.ts 那 24 种（问号、意识、宇宙…）。
 */
import { type PremiumDemoKind } from './premiumMg'
import { type Premium2DemoKind } from './premiumMg2'
import type { Mg3Kind } from './premiumMg3'
import type { Mg4Kind } from './premiumMg4'
import type { Mg5Kind } from './premiumMg5'
import type { Mg6Kind } from './premiumMg6'
import type { Mg7Kind } from './premiumMg7'
import type { Mg8Kind } from './premiumMg8'
import type { Mg9Kind } from './lockStyle9'
import type { Mg10Kind } from './lockStyle10'
import type { Mg11Kind } from './lockStyle11'
import type { Mg12Kind } from './lockStyle12'
import type { Mg13Kind } from './lockStyle13'
import type { Mg14Kind } from './lockStyle14'
import type { Mg15Kind } from './lockStyle15'
import type { Mg16Kind } from './lockStyle16'
import type { Mg17Kind } from './lockStyle17'
import { ALL_PREMIUM_DEFAULTS } from './premiumMgAll'
import { KW9, LIST9, MG9_KINDS, SUB9 } from './lockStyle9'
import { KW10, LIST10, MG10_KINDS, SUB10 } from './lockStyle10'
import { KW11, LIST11, MG11_KINDS, SUB11 } from './lockStyle11'
import { KW12, LIST12, MG12_KINDS, SUB12 } from './lockStyle12'
import { KW13, LIST13, MG13_KINDS, SUB13 } from './lockStyle13'
import { KW14, LIST14, MG14_KINDS, SUB14 } from './lockStyle14'
import { KW15, LIST15, MG15_KINDS, SUB15 } from './lockStyle15'
import { KW16, LIST16, MG16_KINDS, SUB16 } from './lockStyle16'
import { KW17, LIST17, MG17_KINDS, SUB17 } from './lockStyle17'
import { flowListTable, kwTable, listTable, PLACE_NAME, zoomPick, SHAKE, style, subTable, transTable, zoomTable, type MgPlace, type MgSpec, type TrackStyle, type WinShape, type WinSpec2 } from './trackStyles'

const MG: Array<[PremiumDemoKind, string, MgPlace]> = [
  ['cShelf', '货架产地', 'full'], ['cRoutes', '航线地球', 'full'], ['cThenNow', '那时 / 现在', 'full'], ['cParts', '零件来源', 'below'],
  ['cAirSea', '空运 / 海运', 'top'], ['cCounter', '每秒流通', 'top'], ['cSlump', '大萧条曲线', 'below'], ['cRoute', '一趟活', 'top'],
  ['cBreakBulk', '散货装船', 'full'], ['cWait', '等啊等', 'top'], ['cLift', '整车吊上船', 'full'], ['cDays', '8 + 8 天', 'top'],
  ['cRoRo', '开上船 · 开下去', 'below'], ['cStack', '铁箱叠起来', 'below'], ['cCost', '成本下降', 'below'], ['cVariety', '商品种类', 'full'],
  ['cLife', '人生时间轴', 'below'], ['cLoan', '借钱造箱', 'top'], ['cDoubt', '否定者', 'full'], ['cIdealX', '理想X号', 'full'],
  ['cWorld', '世界变小 · 选择变多', 'top'], ['cSpec', '标准铁箱', 'below'], ['cManifest', '货单', 'below'], ['cQuote', '一句话', 'top']
]
const MG2: Array<[Premium2DemoKind, string, MgPlace]> = [
  ['qFlip', '反过来', 'top'], ['qHours', '无数小时', 'below'], ['qUnknown', '能学到 / 学不到', 'top'], ['qDog', '变成一只狗', 'below'],
  ['qPain', '会觉得痛吗', 'below'], ['qBang', '大爆炸', 'top'], ['qScale', '存在吗（天平）', 'below'], ['qWhy', '为什么', 'top'],
  ['qPath', '人生岔路', 'below'], ['qFuture', '未来定了吗', 'below'], ['qDice', '自由意志', 'top'], ['qMachine', '生物机器', 'below'],
  ['qMind', '意识', 'top'], ['qRobot', '机器人', 'below'], ['qAsk', '总有人知道吧', 'below'], ['qNobody', '没人知道', 'top'],
  ['qEdge', '知识的边界', 'below'], ['qTwo', '两个问题', 'below'], ['qMulti', '多少个宇宙', 'top'], ['qFermi', '外星人在哪', 'top'],
  ['qMarks', '问号阵', 'top'], ['qOpen', '还没有答案的清单', 'below'], ['qEpisode', '系列开篇', 'top'], ['qType', '打出一个问题', 'top']
]
const mgTable = <T extends MgSpec['kind']>(rows: Array<[T, string, MgPlace]>): MgSpec[] => rows.map(([kind, n, place], i) => ({ id: `m${String(i + 1).padStart(2, '0')}`, name: `${n}（${PLACE_NAME[place]}）`, kind, place }))
/** 风格3：阿基米德（全屏 MG 可用可不用） */
const MG3: Array<[Mg3Kind, string, MgPlace]> = [
  ['aConfuse', '困惑 → 发现', 'top'], ['aBio', '人物：阿基米德', 'below'], ['aRoles', '五重身份', 'full'], ['aCrown', '金子 → 皇冠', 'top'],
  ['aSuspect', '掺了银？', 'below'], ['aRule', '不能破坏', 'top'], ['aBath', '澡盆溢水', 'full'], ['aDisplace', '排水 = 体积', 'below'],
  ['aEureka', 'Eureka!', 'top'], ['aDensity', '密度 = 质量 / 体积', 'full'], ['aGoldSilver', '金和银的密度', 'below'], ['aSameShape', '形状一样，体积相同', 'top'],
  ['aSteps', '三步', 'below'], ['aIrregular', '不规则形状', 'full'], ['aBathCrown', '皇冠洗个澡', 'below'], ['aMeasure', '量杯', 'top'],
  ['aVerdict', '密度更小 → 掺了银', 'below'], ['aPrinciple', '阿基米德原理', 'full'], ['aScale', '天平', 'top'], ['aIdea', '洗澡时的点子', 'below']
]
/** 风格4：颜色和波（全屏 MG 可用可不用） */
const MG4: Array<[Mg4Kind, string, MgPlace]> = [
  ['wWave', '光是波', 'top'], ['wCork', '瓶塞随波', 'full'], ['wRepeat', '同一条路径', 'below'], ['wPeriod', '周期', 'top'],
  ['wFreq', '频率 = 1 / 周期', 'below'], ['wPerSec', '一秒几个波', 'full'], ['wLightFreq', '光的频率', 'top'], ['wColorIsFreq', '颜色 = 频率', 'below'],
  ['wFast', '每秒 400 亿亿次', 'full'], ['wSpectrum', '可见光谱', 'below'], ['wLowHigh', '红最低 · 紫最高', 'top'], ['wSun', '阳光里的颜色', 'top'],
  ['wPencil', '黄铅笔', 'full'], ['wAbsorb', '被吸收 → 变热', 'below'], ['wReflect', '反射对照', 'below'], ['wWhiteBlack', '白反射 · 黑吸收', 'full'],
  ['wTee', '黑 T 恤', 'top'], ['wEye', '眼睛跟不上', 'below'], ['wBoat', '海上小船', 'top'], ['wQuote', '一句话', 'below']
]
/** 风格5：定宽曲线（全屏 MG 可用可不用） */
const MG5: Array<[Mg5Kind, string, MgPlace]> = [
  ['rCover', '井盖', 'top'], ['rRoll', '容易滚', 'below'], ['rSquareLines', '正方形推开两条线', 'full'], ['rCircleLines', '圆不推开', 'below'],
  ['rWidth', '宽度 = 直径', 'top'], ['rBuild', '鲁洛三角形的画法', 'full'], ['rReuleauxLines', '鲁洛三角形也定宽', 'below'], ['rWheel', '当轮子', 'full'],
  ['rDrill', '钻方孔', 'top'], ['rOdd', '奇数条边', 'below'], ['rBarbier', '巴比尔定理', 'top'], ['rSamePerim', '同宽同周长', 'below'],
  ['rArea', '面积谁大', 'full'], ['rInfinite', '无数条边 = 圆', 'top'], ['rTetra', '鲁洛四面体', 'below'], ['rSlide', '像弹珠一样滑', 'full'],
  ['rSquareFall', '方井盖会掉', 'below'], ['rNoFall', '圆井盖不会掉', 'top'], ['rSpot', '留意身边', 'below'], ['rDefine', '定宽曲线', 'top']
]
/** 风格6：共生（没有全屏段；大多数 MG 让主画面缩成小窗、MG 放旁边） */
const MG6: Array<[Mg6Kind, string, MgPlace]> = [
  ['sDef', '共生', 'win'], ['sBeeFlower', '蜜蜂和花', 'top'], ['sDepend', '相互依赖', 'win'], ['sPair', '星鸟和槐芭椑', 'win'],
  ['sMountains', '西部山区', 'win'], ['sCanopy', '大树冠', 'below'], ['sCone', '毬果', 'win'], ['sSquirrel', '松鼠埋毬果', 'win'],
  ['sBear', '熊翻贝丘', 'top'], ['sGiveBack', '互相回报', 'win'], ['sBeak', '喙', 'below'], ['sPouch', '一嘴 80 颗', 'win'],
  ['sCache', '一洞 9 颗', 'win'], ['sNinety', '一秋 9 万颗', 'top'], ['sSeasons', '秋冬春', 'win'], ['sTriangulate', '三角定位', 'win'],
  ['sSprout', '长成新树', 'below'], ['sEvolve', '互相适应', 'win'], ['sTopCones', '毬果在顶上', 'top'], ['sCycle', '共同目的', 'win']
]
/** 风格7：我思故我在（没有全屏段；大多数 MG 让主画面缩成方形小窗、MG 放旁边） */
const MG7: Array<[Mg7Kind, string, MgPlace]> = [
  ['dMirror', '镜子里的你', 'win'], ['dBook', '沉思集', 'win'], ['dTopple', '推翻一切', 'top'], ['dSenses', '感官 → 世界', 'win'],
  ['dMistake', '看错人', 'win'], ['dBall', '接不住的球', 'below'], ['dBody', '组成了你', 'win'], ['dDream', '在做梦？', 'win'],
  ['dDreamActs', '梦里的事', 'top'], ['dAwake', '醒着 / 睡着', 'win'], ['dProof', '证明不了', 'below'], ['dAbstract', '时间形状颜色数字', 'win'],
  ['dMask', '邪恶天才', 'win'], ['dStrings', '提线', 'top'], ['dRow', '人生如梦', 'below'], ['dVote', '被说服了吗', 'win'],
  ['dThink', '有思想的存在', 'top'], ['dNothing', '什么都不是？', 'win'], ['dCogito', '我思故我在', 'win'], ['dYou', '你也是', 'below']
]

/** 风格8：服装品牌（MG 只在全屏段：讲到要演示的地方硬切到全屏 MG，讲完硬切回主画面） */
const MG8: Array<[Mg8Kind, string, MgPlace]> = [
  ['bCore', '产品就是一切', 'full'], ['bNiche', '细分市场', 'full'], ['bShelf', '三个品类', 'full'], ['bTarget', '卖给对的人', 'full'],
  ['bSwap', '把自己当买家', 'full'], ['bScale', '谁的意见算数', 'full'], ['bFriends', '真朋友的真话', 'full'], ['bFunnel', '说好 ≠ 掏钱', 'full'],
  ['bSketch', '回到画板', 'full'], ['bLikeDislike', '喜欢 / 讨厌', 'full'], ['bLoop', '做 → 问 → 改', 'full'], ['bSimple', '就这么简单', 'full']
]
/** 主画面小窗的 10 个位置（横屏 / 竖屏各一套）：[中心 x, 中心 y, 高（占短边）] */
const WIN_POS: Array<[string, [number, number, number], [number, number, number]]> = [
  ['左侧大', [0.25, 0.42, 0.64], [0.5, 0.24, 0.62]], ['右侧大', [0.75, 0.42, 0.64], [0.5, 0.58, 0.6]], ['左侧中', [0.2, 0.4, 0.48], [0.28, 0.2, 0.46]], ['右侧中', [0.8, 0.4, 0.48], [0.72, 0.2, 0.46]],
  ['左上小', [0.15, 0.27, 0.36], [0.24, 0.13, 0.34]], ['右上小', [0.85, 0.27, 0.36], [0.76, 0.13, 0.34]], ['顶部居中', [0.5, 0.27, 0.4], [0.5, 0.17, 0.44]], ['左下', [0.2, 0.56, 0.46], [0.3, 0.6, 0.42]],
  ['右下', [0.8, 0.56, 0.46], [0.7, 0.6, 0.42]], ['正中', [0.5, 0.42, 0.56], [0.5, 0.42, 0.56]]
]
const SHAPE_NAME: Record<WinShape, string> = { circle: '细圆环', ring2: '双细环', ticks: '刻度环', round: '圆角方', square: '细方框', corners: '四角折线', offset: '错位细框', tall: '竖长方' }
const winTable = (shapes: WinShape[], order: number): WinSpec2[] => {
  const out: WinSpec2[] = []
  shapes.forEach((shape, si) => WIN_POS.forEach(([n, land, port], pi) => out.push({ id: `w${String(si * WIN_POS.length + pi + 1).padStart(2, '0')}`, name: `${n} · ${SHAPE_NAME[shape]}`, shape, land, port })))
  return [...out.slice(order), ...out.slice(0, order)].map((w, i) => ({ ...w, id: `w${String(i + 1).padStart(2, '0')}` }))
}
const mgs3 = mgTable(MG3)
const mgs4 = mgTable(MG4)
const mgs5 = mgTable(MG5)
const mgs6 = mgTable(MG6)
const mgs7 = mgTable(MG7)
const mgs8 = mgTable(MG8)
const mgs2: MgSpec[] = MG2.map(([kind, n, place], i) => ({ id: `m${String(i + 1).padStart(2, '0')}`, name: `${n}（${PLACE_NAME[place]}）`, kind, place }))
const mgs: MgSpec[] = MG.map(([kind, n, place], i) => ({ id: `m${String(i + 1).padStart(2, '0')}`, name: `${n}（${PLACE_NAME[place]}）`, kind, place }))

export const PREMIUM_STYLES: TrackStyle[] = [
  style({
    number: 1, name: '象牙香槟', oneLine: '象牙白细黑体拉开字距，香槟色只点关键词，大数字用细衬线；字很轻、留白多；MG 全是一像素细线，全屏落在压暗的主画面、深色浅渐变或颗粒纸上', subDefault: 's01',
    cfg: {
      text: '#F3EFE7', accent: '#D9C49B', accent2: '#B9C3CC', glow: '#F4E7CC', glowK: 0.1,
      head: 'Noto Sans SC', family: 'Noto Sans SC', mono: 'Cormorant Garamond', numFamily: 'Cormorant Garamond', brightShadow: 1.35, fitPad: 0.14, mgPickBigger: true, headW: 300, bodyW: 400, spacing: 0.08,
      lineW: 1.1, dash: false, radius: 0,
      paper: '#15171A', paperLine: 'rgba(217,196,155,0.12)', paperTone: 'dark', ink: '#F3EFE7', inkAccent: '#D9C49B'
    },
    fullBgs: ['dim', 'gradient', 'grain'],
    kws: kwTable(['blur', 'fade', 'wipe', 'rise', 'blur'], 1), lists: listTable(['blur', 'fade', 'wipe', 'rise'], 2), subs: subTable(3),
    mgs, zooms: zoomTable(6),
    trans: transTable([['cut', undefined, 0], ['push', 'bottom', 0.55], ['push', 'left', 0.55], ['whip', 'right', 0.4, 40], ['cut', undefined, 0, undefined, '硬切（句尾）'], ['push', 'top', 0.55], ['push', 'right', 0.55], ['whip', 'left', 0.4, 40], ['push', 'bottom', 0.85, undefined, '慢推 · 从下'], ['whip', 'bottom', 0.4, 40], ['push', 'left', 0.85, undefined, '慢推 · 从左'], ['whip', 'top', 0.4, 40]]),
    shake: SHAKE
  }),
  style({
    number: 2, name: '月白青瓷', oneLine: '月白细宋体，青瓷色点关键词、淡紫灰做辅色，大数字用细体；极淡的青光；没有全屏段，MG 全是透明细线叠在主画面的头顶和字幕下方', subDefault: 's01',
    cfg: {
      text: '#EEF2F2', accent: '#93CDBF', accent2: '#C7C0DA', glow: '#CFEDEA', glowK: 0.14,
      head: 'Noto Serif SC', family: 'Noto Serif SC', mono: 'Sora', numFamily: 'Sora', brightShadow: 1.7, fitPad: 0.1, mgPickBigger: true, headW: 300, bodyW: 500, spacing: 0.05,
      lineW: 1.0, dash: false, radius: 0.02,
      paper: '#14181A', paperLine: 'rgba(169,211,203,0.12)', paperTone: 'dark', ink: '#EEF2F2', inkAccent: '#93CDBF'
    },
    // 没有全屏段：fullBgs 只是占位（编排写 fullMg:false，MG 表里也没有全屏那一种）
    fullBgs: ['dim'],
    kws: kwTable(['fade', 'rise', 'type', 'blur', 'wipe'], 7), lists: listTable(['fade', 'type', 'rise', 'blur'], 9), subs: subTable(11),
    mgs: mgs2, zooms: zoomTable(12),
    trans: transTable([['push', 'top', 0.6], ['cut', undefined, 0], ['whip', 'left', 0.42, 36], ['push', 'right', 0.6], ['cut', undefined, 0, undefined, '硬切（停顿后）'], ['push', 'bottom', 0.6], ['whip', 'right', 0.42, 36], ['push', 'left', 0.6], ['push', 'top', 0.9, undefined, '慢推 · 从上'], ['whip', 'top', 0.42, 36], ['push', 'right', 0.9, undefined, '慢推 · 从右'], ['whip', 'bottom', 0.42, 36]]),
    shake: SHAKE
  }),
  style({
    number: 3, name: '雾蓝铅字', oneLine: '雾白黑体拉开字距，雾蓝只点关键词，数字用等宽铅字；细线是虚线、没有圆角；全屏 MG 落在压暗的主画面、深色细网格或细边框上', subDefault: 's01',
    cfg: {
      text: '#E8EDF1', accent: '#A8C0D8', accent2: '#C9C2B4', glow: '#DCE7F1', glowK: 0,
      head: 'Noto Sans SC', family: 'Noto Sans SC', mono: 'IBM Plex Mono', numFamily: 'IBM Plex Mono', brightShadow: 1.5, fitPad: 0.12, mgPickBigger: true, headW: 400, bodyW: 400, spacing: 0.12,
      lineW: 1.0, dash: true, radius: 0,
      paper: '#161A1F', paperLine: 'rgba(168,192,216,0.12)', paperTone: 'dark', ink: '#E8EDF1', inkAccent: '#A8C0D8'
    },
    fullBgs: ['dim', 'grid', 'frame'],
    kws: kwTable(['type', 'wipe', 'fade', 'rise', 'type'], 4), lists: listTable(['type', 'wipe', 'fade', 'rise'], 6), subs: subTable(5),
    mgs: mgs3, zooms: zoomTable(3),
    trans: transTable([['cut', undefined, 0], ['push', 'left', 0.5], ['whip', 'right', 0.36, 44], ['push', 'top', 0.5], ['cut', undefined, 0, undefined, '硬切（句尾）'], ['push', 'right', 0.5], ['whip', 'left', 0.36, 44], ['push', 'bottom', 0.5], ['push', 'left', 0.8, undefined, '慢推 · 从左'], ['whip', 'bottom', 0.36, 44], ['push', 'top', 0.8, undefined, '慢推 · 从上'], ['whip', 'top', 0.36, 44]]),
    shake: SHAKE
  }),
  style({
    number: 4, name: '赭石光谱', oneLine: '暖白宋体（中粗），赭石色点关键词、灰绿做辅色，极淡的暖光；光谱那几种颜色只用很淡的填充；全屏 MG 落在模糊的主画面、奶白横线纸或浅渐变上', subDefault: 's01',
    cfg: {
      text: '#F4EEE4', accent: '#DDB27C', accent2: '#B9CDB6', glow: '#F2D7AE', glowK: 0.12,
      head: 'Noto Serif SC', family: 'Noto Serif SC', mono: 'Noto Serif SC', brightShadow: 1.4, fitPad: 0.08, mgPickBigger: true, headW: 600, bodyW: 500, spacing: 0.06,
      lineW: 1.2, dash: false, radius: 0.01,
      paper: '#EFE8DC', paperLine: 'rgba(110,85,50,0.14)', paperTone: 'light', ink: '#3F3528', inkAccent: '#A97836'
    },
    fullBgs: ['blur', 'lined', 'gradient'],
    kws: kwTable(['rise', 'blur', 'fade', 'swing', 'rise'], 8), lists: listTable(['rise', 'blur', 'fade', 'swing'], 10), subs: subTable(9),
    mgs: mgs4, zooms: zoomTable(8),
    trans: transTable([['push', 'bottom', 0.6], ['cut', undefined, 0], ['push', 'left', 0.6], ['whip', 'right', 0.42, 34], ['push', 'top', 0.6], ['cut', undefined, 0, undefined, '硬切（停顿后）'], ['push', 'right', 0.6], ['whip', 'left', 0.42, 34], ['push', 'bottom', 0.9, undefined, '慢推 · 从下'], ['whip', 'top', 0.42, 34], ['push', 'right', 0.9, undefined, '慢推 · 从右'], ['whip', 'bottom', 0.42, 34]]),
    shake: SHAKE
  }),
  style({
    number: 5, name: '银线几何', oneLine: '灰白黑体（粗）配极细的银色线，淡紫灰点关键词，数字用细体；图形都是一笔细线的几何；全屏 MG 落在压暗的主画面、深色点阵或细边框上', subDefault: 's01',
    cfg: {
      text: '#F2F2F0', accent: '#CBC3E3', accent2: '#BFD8D2', glow: '#FFFFFF', glowK: 0.1,
      head: 'Noto Sans SC', family: 'Noto Sans SC', mono: 'Sora', numFamily: 'Sora', brightShadow: 1.5, fitPad: 0.06, mgPickBigger: true, headW: 700, bodyW: 400, spacing: 0.0,
      lineW: 0.9, dash: false, radius: 0.004,
      paper: '#121315', paperLine: 'rgba(203,195,227,0.12)', paperTone: 'dark', ink: '#F2F2F0', inkAccent: '#CBC3E3'
    },
    fullBgs: ['dim', 'dots', 'frame'],
    kws: kwTable(['wipe', 'fade', 'left', 'right', 'flip'], 11), lists: listTable(['wipe', 'left', 'right', 'flip'], 14), subs: subTable(13),
    mgs: mgs5, zooms: zoomTable(11),
    trans: transTable([['whip', 'left', 0.32, 56], ['cut', undefined, 0], ['push', 'right', 0.42], ['push', 'left', 0.42], ['whip', 'right', 0.32, 56], ['cut', undefined, 0, undefined, '硬切（对拍）'], ['push', 'top', 0.42], ['push', 'bottom', 0.42], ['whip', 'top', 0.32, 56], ['whip', 'bottom', 0.32, 56], ['push', 'left', 0.26, undefined, '快推 · 从左'], ['push', 'right', 0.26, undefined, '快推 · 从右']]),
    shake: SHAKE
  }),
  style({
    number: 6, name: '圆窗苔绿', oneLine: '大字用毛笔行书、正文宋体，苔绿点关键词；没有全屏段：讲到要演示的地方，主画面缩成圆窗，细线 MG 放在旁边，讲完再放回整屏', subDefault: 's01',
    cfg: {
      text: '#F3F0E8', accent: '#BFD3A6', accent2: '#E3CFA8', glow: '#E9F2DC', glowK: 0.08,
      head: 'Long Cang', family: 'Noto Serif SC', mono: 'Noto Serif SC', brightShadow: 1.5, fitPad: 0.06, mgPickBigger: true, headW: 400, bodyW: 500, spacing: 0.04,
      lineW: 1.1, dash: false, radius: 0.02,
      paper: '#1B1F1A', paperLine: 'rgba(191,211,166,0.12)', paperTone: 'dark', ink: '#F3F0E8', inkAccent: '#BFD3A6'
    },
    // 小窗外面的底（风格6 没有全屏 MG，这几种只给小窗用）
    fullBgs: ['blur', 'dots', 'solid'],
    wins: winTable(['circle', 'ring2', 'round'], 0),
    kws: kwTable(['fade', 'rise', 'blur', 'wipe', 'fade'], 2), lists: listTable(['fade', 'rise', 'blur', 'wipe'], 3), subs: subTable(15),
    mgs: mgs6, zooms: zoomTable(15),
    trans: transTable([['cut', undefined, 0], ['push', 'top', 0.6], ['whip', 'left', 0.44, 34], ['push', 'right', 0.6], ['cut', undefined, 0, undefined, '硬切（句尾）'], ['push', 'bottom', 0.6], ['whip', 'right', 0.44, 34], ['push', 'left', 0.6], ['push', 'top', 0.9, undefined, '慢推 · 从上'], ['whip', 'top', 0.44, 34], ['push', 'right', 0.9, undefined, '慢推 · 从右'], ['whip', 'bottom', 0.44, 34]]),
    shake: SHAKE
  }),
  style({
    number: 7, name: '方窗素纸', oneLine: '大字粗宋、正文黑体，矢车菊蓝点关键词；没有全屏段：主画面缩成方窗（细方框、四角折线、竖长方或刻度圆环），MG 画在旁边的素纸上', subDefault: 's01',
    cfg: {
      text: '#F1F1EF', accent: '#A9C0EC', accent2: '#E6B7A3', glow: '#FFFFFF', glowK: 0,
      head: 'Noto Serif SC', family: 'Noto Sans SC', mono: 'Noto Serif SC', brightShadow: 1.5, fitPad: 0.06, mgPickBigger: true, headW: 900, bodyW: 400, spacing: 0.02,
      lineW: 1.1, dash: false, radius: 0,
      paper: '#F2F0EB', paperLine: 'rgba(40,40,40,0.1)', paperTone: 'light', ink: '#2B2B2B', inkAccent: '#4D6FAE'
    },
    fullBgs: ['lined', 'dim', 'grid'],
    wins: winTable(['square', 'corners', 'tall', 'ticks'], 0),
    kws: kwTable(['left', 'right', 'wipe', 'fade', 'rise'], 10), lists: listTable(['left', 'right', 'wipe', 'fade'], 18), subs: subTable(19),
    mgs: mgs7, zooms: zoomTable(18),
    trans: transTable([['push', 'left', 0.45], ['cut', undefined, 0], ['push', 'right', 0.45], ['whip', 'left', 0.3, 64], ['cut', undefined, 0, undefined, '硬切（对拍）'], ['push', 'top', 0.45], ['push', 'bottom', 0.45], ['whip', 'right', 0.3, 64], ['push', 'left', 0.25, undefined, '快推 · 从左'], ['whip', 'top', 0.3, 64], ['push', 'right', 0.25, undefined, '快推 · 从右'], ['whip', 'bottom', 0.3, 64]]),
    shake: SHAKE
  }),
  style({
    // 2026-12-12 用户：只有硬切，且只在素材或 MG 演示进出时硬切；主画面没有小窗；跟踪头部后用视频的位置不断调节，让跟踪点一直在画面中部；主画面上只有文字排版或文字组成的流程图
    number: 8, name: '正中字阵', oneLine: '主画面上只有字：粗黑体大字，珊瑚色点关键词，并列的东西排成文字流程图；跟踪点一直锁在画面正中；只在全屏 MG 或素材进出时硬切，没有别的转场', subDefault: 's01',
    cfg: {
      text: '#F4F2EE', accent: '#EBA48C', accent2: '#A9BBCB', glow: '#FFFFFF', glowK: 0,
      head: 'Noto Sans SC', family: 'Noto Sans SC', mono: 'Sora', numFamily: 'Sora', brightShadow: 1.5, fitPad: 0.06, mgPickBigger: true, headW: 900, bodyW: 500, spacing: 0.02,
      lineW: 1.2, dash: false, radius: 0,
      paper: '#111315', paperLine: 'rgba(235,164,140,0.12)', paperTone: 'dark', ink: '#F4F2EE', inkAccent: '#EBA48C'
    },
    // 全屏 MG 都落在朴素背景上（硬切到一张干净的 MG 页，不叠主画面）
    fullBgs: ['solid', 'grid', 'gradient'],
    kws: kwTable(['rise', 'fade', 'wipe', 'type', 'left'], 5),
    lists: flowListTable(['rise', 'fade', 'wipe', 'left'], ['sCol', 'sNumbered', 'sVs', 'sTimeline', 'sCheck', 'sBrace', 'bRow', 'bEquation', 'bVs', 'bCount']),
    subs: subTable(7),
    mgs: mgs8, zooms: zoomTable(5),
    // 只有硬切：主画面段之间画面不断（只换字），进出全屏 MG / 素材时硬切
    trans: transTable([['cut', undefined, 0, undefined, '硬切']]),
    shake: SHAKE,
    // 放大 1.2：头偏开画面正中 ±10% 宽、±10% 高以内都能拉回正中；放太大脸占满画面，头顶、两侧没地方放字
    lock: { zoom: 1.2, x: 0.5, y: 0.5, strength: 1 }
  }),
  // ── 风格9–12（2026-12-12 用户：按风格8 的规则再做 4 种，得设计、不是换颜色，两两相似度不超过 20%）：
  // 关键词 / 并列词和文字流程图 / 字幕 / MG / MG 页底 / 入场动作 / 主画面缩放每种风格都是自己的一套（lockStyle9–12.ts），只共用规则（锁头居中、只有硬切、MG 只在全屏）
  style({
    number: 9, name: '报头排版', oneLine: '把主画面当一页报纸排：粗宋标题、细衬线数字、报红一种强调色，通栏标题、首字下沉、引语、目录、分栏；字像印出来一样从左往右揭开；MG 是浅色报纸版面', subDefault: 's01',
    cfg: {
      text: '#F6F2EA', accent: '#E4573D', accent2: '#D8CBB4', glow: '#FFFFFF', glowK: 0,
      head: 'Noto Serif SC', family: 'Noto Serif SC', mono: 'Cormorant Garamond', numFamily: 'Cormorant Garamond', brightShadow: 1.5, fitPad: 0.06, mgPickBigger: true, headW: 900, bodyW: 600, spacing: 0.02,
      lineW: 1.1, dash: false, radius: 0,
      paper: '#EFE9DC', paperLine: 'rgba(40,30,20,0.18)', paperTone: 'light', ink: '#1F1A16', inkAccent: '#C23A26'
    },
    fullBgs: ['news', 'columns'],
    kws: KW9, lists: LIST9, subs: SUB9,
    mgs: mgTable(MG9_KINDS.map((k, i) => [k, ['头版', '报纸柱状图', '整页引语', '目录页', '人物稿', '两栏对照', '时装图版', '审稿章'][i]!, 'full'] as [Mg9Kind, string, MgPlace])),
    zooms: zoomPick(['slowIn', 'creep', 'hold']),
    trans: transTable([['cut', undefined, 0, undefined, '硬切']]),
    shake: SHAKE,
    lock: { zoom: 1.2, x: 0.5, y: 0.5, strength: 1 }
  }),
  style({
    number: 10, name: '终端代码', oneLine: '主画面上的字全写成代码：等宽字、磷光绿当重点、琥珀色当报错，命令行、赋值、注释、函数、目录树、if / else、diff；字一个个敲出来、后面跟方块光标；MG 是深色终端', subDefault: 's01',
    cfg: {
      text: '#E8F1EA', accent: '#7CF29A', accent2: '#F5B95C', glow: '#7CF29A', glowK: 0.12,
      head: 'JetBrains Mono', family: 'JetBrains Mono', mono: 'JetBrains Mono', brightShadow: 1.6, fitPad: 0.04, mgPickBigger: true, headW: 600, bodyW: 600, spacing: 0,
      lineW: 1.2, dash: false, radius: 0,
      paper: '#0A0F0C', paperLine: 'rgba(124,242,154,0.18)', paperTone: 'dark', ink: '#E8F1EA', inkAccent: '#7CF29A'
    },
    fullBgs: ['term', 'scan'],
    kws: KW10, lists: LIST10, subs: SUB10,
    mgs: mgTable(MG10_KINDS.map((k, i) => [k, ['命令和输出', '目录树', '字符进度条', 'diff 增删', '查询结果', '循环高亮', '日志', '字符点阵'][i]!, 'full'] as [Mg10Kind, string, MgPlace])),
    zooms: zoomPick(['snap', 'steps', 'doubleTap']),
    trans: transTable([['cut', undefined, 0, undefined, '硬切']]),
    shake: SHAKE,
    lock: { zoom: 1.2, x: 0.5, y: 0.5, strength: 1 }
  }),
  style({
    number: 11, name: '手账批注', oneLine: '像拿马克笔在画面上随手批注：手写字微微歪着，柠檬黄荧光笔、樱粉笔，圈出来、双下划线、箭头批注、划掉改写、勾选框、弯箭头；字从左往右写出来；MG 是笔记本内页和牛皮纸', subDefault: 's01',
    cfg: {
      text: '#FFFDF5', accent: '#F7E36B', accent2: '#F7A1B5', glow: '#FFFFFF', glowK: 0,
      head: 'LXGW Marker Gothic', family: 'LXGW Marker Gothic', mono: 'LXGW Marker Gothic', brightShadow: 1.6, fitPad: 0.04, mgPickBigger: true, headW: 400, bodyW: 400, spacing: 0,
      lineW: 1.6, dash: false, radius: 0.02,
      paper: '#F4EEDF', paperLine: 'rgba(60,50,40,0.16)', paperTone: 'light', ink: '#2C2824', inkAccent: '#D2493A'
    },
    fullBgs: ['note', 'kraft'],
    kws: KW11, lists: LIST11, subs: SUB11,
    mgs: mgTable(MG11_KINDS.map((k, i) => [k, ['便利贴', '手画导图', '待办勾选', 'T 恤涂鸦', '圈出那个人', '跷跷板', '对话泡', '手画循环'][i]!, 'full'] as [Mg11Kind, string, MgPlace])),
    zooms: zoomPick(['sway', 'spring', 'nudge']),
    trans: transTable([['cut', undefined, 0, undefined, '硬切']]),
    shake: SHAKE,
    lock: { zoom: 1.2, x: 0.5, y: 0.5, strength: 1 }
  }),
  style({
    number: 12, name: '瑞士网格', oneLine: '国际主义排版：字全靠左对齐到 12 栏网格，思源黑体最粗 / 最细对比、Anton 窄粗数字、亮蓝一种强调色，只用细线分隔；字「咔」地滑进网格、数字边进边数；MG 是整块克莱因蓝', subDefault: 's01',
    cfg: {
      text: '#FFFFFF', accent: '#8FA8FF', accent2: '#FFFFFF', glow: '#FFFFFF', glowK: 0,
      head: 'Noto Sans SC', family: 'Noto Sans SC', mono: 'Anton', numFamily: 'Anton', brightShadow: 1.6, fitPad: 0.04, mgPickBigger: true, headW: 900, bodyW: 300, spacing: -0.01,
      lineW: 1.2, dash: false, radius: 0,
      // paperTone light：MG 页用 ink / inkAccent（白字 + 橙黄强调），蓝底上不用亮蓝
      paper: '#1F3FD1', paperLine: 'rgba(255,255,255,0.3)', paperTone: 'light', ink: '#FFFFFF', inkAccent: '#FFB23F'
    },
    fullBgs: ['field', 'swiss'],
    kws: KW12, lists: LIST12, subs: SUB12,
    mgs: mgTable(MG12_KINDS.map((k, i) => [k, ['海报大字', '横条排名', '模块格', '半圆对分', '巨型步骤号', '两块色面', '字叠满版', '同心方框'][i]!, 'full'] as [Mg12Kind, string, MgPlace])),
    zooms: zoomPick(['punch', 'whip', 'rack']),
    trans: transTable([['cut', undefined, 0, undefined, '硬切']]),
    shake: SHAKE,
    lock: { zoom: 1.2, x: 0.5, y: 0.5, strength: 1 }
  }),
  // ── 风格13–17（2026-12-13 用户：再做 5 种，规则同风格8；头两边的字不再左右跳 —— 一段里字放哪一边由段落种子定死，见 trackScene.ts 的 sideLeft）
  style({
    number: 13, name: '霓虹招牌', oneLine: '主画面上的字像一块块霓虹灯牌：洋红、冰蓝两种灯管色，字自己发光；进场像灯管通电先闪几下再亮稳，偶尔有一个字暗一下；招牌大字、箭头灯、跑马灯、ON / OFF 开关；MG 是夜里的砖墙', subDefault: 's01',
    cfg: {
      text: '#FFF4FB', accent: '#FF4FB8', accent2: '#5CE1FF', glow: '#FF4FB8', glowK: 0.2,
      head: 'Noto Sans SC', family: 'Noto Sans SC', mono: 'Unbounded', numFamily: 'Unbounded', brightShadow: 1.6, fitPad: 0.05, mgPickBigger: true, headW: 800, bodyW: 500, spacing: 0.02,
      lineW: 1.4, dash: false, radius: 0.04,
      paper: '#14101A', paperLine: 'rgba(255,79,184,0.16)', paperTone: 'dark', ink: '#FFF4FB', inkAccent: '#FF4FB8'
    },
    fullBgs: ['brick', 'night'],
    kws: KW13, lists: LIST13, subs: SUB13,
    mgs: mgTable(MG13_KINDS.map((k, i) => [k, ['霓虹招牌字', '霓虹箭头', '灯条电平', '霓虹对话', '准星锁定', '霓虹天平', '灯管 T 恤', '跑灯循环'][i]!, 'full'] as [Mg13Kind, string, MgPlace])),
    zooms: zoomPick(['heart', 'pulse', 'bump2']),
    trans: transTable([['cut', undefined, 0, undefined, '硬切']]),
    shake: SHAKE,
    lock: { zoom: 1.2, x: 0.5, y: 0.5, strength: 1 }
  }),
  style({
    number: 14, name: '片头字卡', oneLine: '主画面上的字像电影片头和字幕条：细宋大字配细黑小字，香槟金一种强调色；字进场时字距从很开慢慢收拢、淡入，像片名浮现；人名条、章节卡、时间码、场记、宽银幕细线；MG 是胶片片头', subDefault: 's01',
    cfg: {
      text: '#F5F1E8', accent: '#D9C08A', accent2: '#A9A39A', glow: '#FFFFFF', glowK: 0,
      head: 'Noto Serif SC', family: 'Noto Sans SC', mono: 'Cormorant Garamond', numFamily: 'Cormorant Garamond', brightShadow: 1.6, fitPad: 0.06, mgPickBigger: true, headW: 300, bodyW: 300, spacing: 0.06,
      lineW: 0.9, dash: false, radius: 0,
      paper: '#0E0E0F', paperLine: 'rgba(217,192,138,0.16)', paperTone: 'dark', ink: '#F5F1E8', inkAccent: '#D9C08A'
    },
    fullBgs: ['leader', 'slate'],
    kws: KW14, lists: LIST14, subs: SUB14,
    mgs: mgTable(MG14_KINDS.map((k, i) => [k, ['章节字卡', '倒数片头', '分镜格', '场记板', '剪辑时间线', '演职员表', '追光', '胶片条'][i]!, 'full'] as [Mg14Kind, string, MgPlace])),
    zooms: zoomPick(['push', 'dolly', 'pull']),
    trans: transTable([['cut', undefined, 0, undefined, '硬切']]),
    shake: SHAKE,
    lock: { zoom: 1.2, x: 0.5, y: 0.5, strength: 1 }
  }),
  style({
    number: 15, name: '公式推导', oneLine: '把口播里的道理写成数学推导：中宋字配细衬线数字，薄荷青一种强调色，＝ ⇒ ∵ ∴ ∑ ＜ { } 这些符号当版面；字从模糊里慢慢变清楚；等式、分数、因为所以、求和、证毕；MG 是黑板和坐标纸', subDefault: 's01',
    cfg: {
      text: '#F2F6F3', accent: '#7FE0C8', accent2: '#E8D9A8', glow: '#FFFFFF', glowK: 0,
      head: 'Noto Serif SC', family: 'Noto Serif SC', mono: 'Cormorant Garamond', numFamily: 'Cormorant Garamond', brightShadow: 1.6, fitPad: 0.05, mgPickBigger: true, headW: 500, bodyW: 400, spacing: 0.01,
      lineW: 1.1, dash: false, radius: 0,
      paper: '#1E2A24', paperLine: 'rgba(242,246,243,0.12)', paperTone: 'dark', ink: '#F2F6F3', inkAccent: '#7FE0C8'
    },
    fullBgs: ['board', 'graph'],
    kws: KW15, lists: LIST15, subs: SUB15,
    mgs: mgTable(MG15_KINDS.map((k, i) => [k, ['坐标曲线', '韦恩图', '二乘二矩阵', '分数', '证明步骤', '节点图', '数列逼近', '向量相加'][i]!, 'full'] as [Mg15Kind, string, MgPlace])),
    zooms: zoomPick(['focus', 'tilt', 'hold']),
    trans: transTable([['cut', undefined, 0, undefined, '硬切']]),
    shake: SHAKE,
    lock: { zoom: 1.2, x: 0.5, y: 0.5, strength: 1 }
  }),
  style({
    number: 16, name: '地铁导视', oneLine: '主画面上的字排成地铁导视牌：抖音美好体，一号线蓝、二号线橙两种线路色，线路号是细圆环；字像车站翻牌一个字一个字翻过来；站名、出口、下一站、换乘、还有几分钟；MG 是白色搪瓷站牌和地铁瓷砖', subDefault: 's01',
    cfg: {
      text: '#FFFFFF', accent: '#3D8BFF', accent2: '#FF8A3D', glow: '#FFFFFF', glowK: 0,
      head: 'Douyin Sans', family: 'Douyin Sans', mono: 'Douyin Sans', numFamily: 'Douyin Sans', brightShadow: 1.6, fitPad: 0.05, mgPickBigger: true, headW: 700, bodyW: 700, spacing: 0.01,
      lineW: 1.4, dash: false, radius: 0.03,
      paper: '#F4F4F1', paperLine: 'rgba(20,30,40,0.14)', paperTone: 'light', ink: '#1B2430', inkAccent: '#2F6FD8'
    },
    fullBgs: ['enamel', 'tunnel'],
    kws: KW16, lists: LIST16, subs: SUB16,
    mgs: mgTable(MG16_KINDS.map((k, i) => [k, ['线路图', '出口牌', '换乘站', '发车牌', '楼层索引', '站台人群', '环线', '列车进度'][i]!, 'full'] as [Mg16Kind, string, MgPlace])),
    zooms: zoomPick(['steps', 'whip', 'nudge']),
    trans: transTable([['cut', undefined, 0, undefined, '硬切']]),
    shake: SHAKE,
    lock: { zoom: 1.2, x: 0.5, y: 0.5, strength: 1 }
  }),
  style({
    number: 17, name: '竖排题跋', oneLine: '主画面上的字竖着排，像书画上的题跋：龙藏体行书大字配细宋小字，朱砂红一种强调色，细框印章；字像毛笔从上往下写下来，印章按上去；竖排、横批、落款、对联、周而复始；MG 是宣纸和绫裱', subDefault: 's01',
    cfg: {
      text: '#F7F2E8', accent: '#E0483A', accent2: '#C9B68E', glow: '#FFFFFF', glowK: 0,
      head: 'Long Cang', family: 'Noto Serif SC', mono: 'Noto Serif SC', numFamily: 'Noto Serif SC', brightShadow: 1.6, fitPad: 0.05, mgPickBigger: true, headW: 400, bodyW: 300, spacing: 0.04,
      lineW: 1, dash: false, radius: 0,
      paper: '#F2EBDD', paperLine: 'rgba(60,40,20,0.14)', paperTone: 'light', ink: '#2A2420', inkAccent: '#B8322A'
    },
    fullBgs: ['xuan', 'silk'],
    kws: KW17, lists: LIST17, subs: SUB17,
    mgs: mgTable(MG17_KINDS.map((k, i) => [k, ['卷轴', '山水', '印谱', '竹简', '圆相', '梅枝', '折扇', '阴阳'][i]!, 'full'] as [Mg17Kind, string, MgPlace])),
    zooms: zoomPick(['creep', 'slowIn', 'pull']),
    trans: transTable([['cut', undefined, 0, undefined, '硬切']]),
    shake: SHAKE,
    lock: { zoom: 1.2, x: 0.5, y: 0.5, strength: 1 }
  })
]
export const PREMIUM_DEMO_DATA = ALL_PREMIUM_DEFAULTS
