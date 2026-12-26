/**
 * 电影标题（pk-film-）：「文字-贴纸 / 十六格东方电影风标题海报拼贴」里 16 款东方电影海报标题，逐款做成能改字的贴纸，
 * 另拆三件单独用：朱红印章、「— 副标题 —」、竖排侧注。
 *
 * 画法在 ../filmTitle.ts（视频效果「文字遮罩」也用它）：毛笔大字按笔画一笔一笔写（不依赖毛笔字库），
 * 之 / 的 这类虚字写小下沉、首字可放大、两行错落 / 竖排 / 阶梯；鎏金渐变、暖光、墨色飞白、落影衬底都保留。
 * 每张都能改主标题 / 英文 / 副标 / 印章字 / 侧注，换字体（毛笔 / 细宋 / 楷体）、换排法、换颜色。
 * 坐标与时间约定见 kit.ts。id / 参数名会存进工程，发布后不能改。
 */
import {
  FILM_FACES,
  FILM_LAYS,
  filmSpec,
  paintFilmEn,
  paintFilmSeal,
  paintFilmSide,
  paintFilmSub,
  paintFilmTitle,
  planFilm,
  type FilmFace,
  type FilmLay,
  type FilmSealAt,
  type FilmSpec,
  type FilmTail
} from '../filmTitle'
import type { StickerAssetDef } from '../stickers'
import { pColor, pRange, pSelect, pText, pToggle, pack, rr, type PackSpec, type S } from './kit'

export const FILM_STICKERS: StickerAssetDef[] = []

const pick = <T extends string>(list: Array<[T, string]>, v: string, def: T): T => (list.some(([k]) => k === v) ? (v as T) : def)

type Preset = {
  id: string
  name: string
  kw: string
  note: string
  t: string
  en?: string
  sub?: string
  seal?: string
  side?: string
  face: FilmFace
  lay: FilmLay
  size?: number
  big?: number
  ink: string
  ink2?: string
  edge?: string
  dry?: number
  weight?: number
  glow?: number
  glowColor?: string
  shadow?: number
  shadowColor?: string
  fontWeight?: number
  enInk?: string
  subInk?: string
  subAccent?: string
  sideInk?: string
  sealAt?: FilmSealAt[]
  sealColor?: string
  tail?: FilmTail
  seed?: number
  box: [number, number]
  scale?: number
  at?: [number, number]
  /** 深色字：面板缩略图（深底）里垫一张宣纸，不然看不见 */
  paper?: boolean
}

/** 缩略图专用：深色字垫一张宣纸卡（只在面板缩略图里，thumb 参数带 __paper） */
function paperCard(s: S, spec: FilmSpec): void {
  const c = s.c
  const plan = planFilm(c, spec)
  if (!plan.gl.length) return
  const a = plan.all
  const pad = spec.size * 0.32
  c.save()
  c.translate(plan.off.x, plan.off.y)
  rr(c, a.x0 - pad, a.y0 - pad, a.x1 - a.x0 + pad * 2, a.y1 - a.y0 + pad * 2, spec.size * 0.12)
  const g = c.createLinearGradient(0, a.y0 - pad, 0, a.y1 + pad)
  g.addColorStop(0, '#F3EDE1')
  g.addColorStop(1, '#E4DAC6')
  c.fillStyle = g
  c.fill()
  c.restore()
}

function specOf(s: S, P: Preset): FilmSpec {
  return filmSpec({
    text: s.str('t', P.t),
    face: pick(FILM_FACES, s.str('face', P.face), P.face),
    lay: pick(FILM_LAYS, s.str('lay', P.lay), P.lay),
    size: P.size ?? 58,
    big: P.big ?? 1,
    ink: s.col('ink', P.ink),
    ink2: s.on('grad', Boolean(P.ink2)) ? s.col('ink2', P.ink2 ?? '#C8A060') : '',
    edge: P.edge ?? '',
    dry: s.num('dry', P.dry ?? 0.35),
    weight: s.num('weight', P.weight ?? 1.1),
    glow: s.num('glow', P.glow ?? 0),
    glowColor: s.col('glowColor', P.glowColor ?? P.ink),
    shadow: s.num('shadow', P.shadow ?? 0.45),
    shadowColor: s.col('shadowColor', P.shadowColor ?? '#000000'),
    fontWeight: P.fontWeight ?? 300,
    en: s.str('en', P.en ?? ''),
    enInk: s.col('subInk', P.enInk ?? P.subInk ?? P.ink),
    sub: s.str('sub', P.sub ?? ''),
    subInk: s.col('subInk', P.subInk ?? P.ink),
    subAccent: s.col('subAccent', P.subAccent ?? '#F2B45A'),
    seal: s.str('seal', P.seal ?? ''),
    sealAt: P.sealAt ?? (P.lay === 'col' ? ['below'] : ['end']),
    sealColor: s.col('accent', P.sealColor ?? '#C8241E'),
    side: s.str('side', P.side ?? ''),
    sideInk: s.col('subInk', P.sideInk ?? P.subInk ?? P.ink),
    // 预设没带拖笔的，打开开关时按排法补一笔：竖排拉长竖、横排横扫（原来这种预设开了开关没反应，2026-11-28 参数体检）
    tail: s.on('tail', Boolean(P.tail))
      ? P.tail ??
      (['col', 'stair'].includes(pick(FILM_LAYS, s.str('lay', P.lay), P.lay))
        ? ({ at: 0, dir: 'v', len: 1 } as const)
        : ({ at: 0, dir: 'h', len: 0.8 } as const))
      : null,
    seed: P.seed ?? 3
  })
}

function title(P: Preset): void {
  const def = pack({
    id: P.id,
    name: P.name,
    cat: 'film',
    box: P.box,
    at: P.at ?? [0.5, 0.36],
    scale: P.scale ?? 0.85,
    sec: 4.5,
    thumbAt: 3.4,
    kw: `电影标题 海报 东方 国风 书法 毛笔 片头 片名 标题 ${P.kw}`,
    note: P.note,
    params: [
      pText('t', '主标题（换行 = 换行；竖排时换列）', P.t),
      pText('en', '英文（留空不显示）', P.en ?? ''),
      pText('sub', '副标题（*星号* 内换强调色；留空不显示）', P.sub ?? ''),
      pText('seal', '印章字（1–4 字；「/」分隔两枚；留空不盖）', P.seal ?? ''),
      pText('side', '竖排侧注（留空不显示）', P.side ?? ''),
      pColor('ink', '主标题颜色', P.ink),
      pToggle('grad', '主标题渐变（鎏金 / 米金）', Boolean(P.ink2)),
      { ...pColor('ink2', '渐变终色', P.ink2 ?? '#C8A060'), when: [{ key: 'grad', is: [true] }] },
      pColor('subInk', '英文 / 副标 / 侧注颜色', P.subInk ?? P.ink),
      { ...pColor('subAccent', '副标强调色（*星号* 段）', P.subAccent ?? '#F2B45A'), when: [{ key: 'sub', has: '*' }] },
      pColor('accent', '印章颜色', P.sealColor ?? '#C8241E'),
      pSelect('face', '字体', P.face, FILM_FACES),
      pSelect('lay', '排法', P.lay, FILM_LAYS),
      pToggle('tail', '拖笔（长竖 / 横扫）', Boolean(P.tail)),
      // 笔画粗细管毛笔字和拖笔那一笔；宋体 / 楷体字库字不拖笔时不读它
      { ...pRange('weight', '笔画粗细', P.weight ?? 1.1, 0.5, 2.2, 0.05), whenAny: [{ key: 'face', is: ['brush'] }, { key: 'tail', is: [true] }] },
      // 飞白只有毛笔字有（brushGlyph）；宋体 / 楷体字库字不读它
      { ...pRange('dry', '飞白', P.dry ?? 0.35, 0, 1, 0.01), when: [{ key: 'face', is: ['brush'] }] },
      pRange('glow', '发光', P.glow ?? 0, 0, 0.6, 0.01),
      { ...pColor('glowColor', '发光颜色', P.glowColor ?? P.ink), when: [{ key: 'glow', not: [0] }] },
      pRange('shadow', '落影 / 衬晕', P.shadow ?? 0.45, 0, 1, 0.01),
      { ...pColor('shadowColor', '落影颜色（深字配白晕更清楚）', P.shadowColor ?? '#000000'), when: [{ key: 'shadow', not: [0] }] }
    ],
    draw: (s) => {
      const spec = specOf(s, P)
      if (s.v.__paper === true) paperCard(s, spec)
      paintFilmTitle(s.c, spec, { t: s.t, time: s.rt, still: s.still }, s.k)
    }
  })
  if (P.paper && def.thumb) def.thumb = { ...def.thumb, __paper: true }
  FILM_STICKERS.push(def)
}

const add = (spec: Omit<PackSpec, 'cat'>, paper = false): void => {
  const def = pack({ ...spec, cat: 'film' })
  if (paper && def.thumb) def.thumb = { ...def.thumb, __paper: true }
  FILM_STICKERS.push(def)
}

// ═══════════════════════════════════════════════════════════════════
// 16 款标题
// ═══════════════════════════════════════════════════════════════════

title({
  id: 'pk-film-gold-china',
  name: '大美中国·鎏金毛笔',
  kw: '鎏金 金色 金字 大气 山河 祖国 宣传片 纪录片',
  note: '金色毛笔大字一笔一笔写出（上亮下深的鎏金渐变 + 深棕描边 + 落影），写完疏排金色英文拉开，副标两侧细线展开，最后盖一方朱印',
  t: '大美中国',
  en: 'THE BEAUTIFUL CHINA',
  sub: '山河壮丽　人间值得',
  seal: '中国',
  face: 'brush',
  lay: 'row',
  size: 62,
  big: 1.05,
  ink: '#FFF0B8',
  ink2: '#C4862A',
  edge: '#4A2C0A',
  dry: 0.22,
  weight: 1.22,
  shadow: 0.65,
  enInk: '#E9C27A',
  subInk: '#F4ECD8',
  box: [260, 140]
})

title({
  id: 'pk-film-cream-two',
  name: '千年文脉·双行错落',
  kw: '米金 两行 错落 文化 历史 文明 博物馆 古董 长竖',
  note: '米金毛笔两行错落（第二行往右让一个字），首字一笔长竖拖下来，第一行末尾盖小印，下面一行宋体副标',
  t: '千年\n文脉',
  sub: '探寻中华文明的脉络',
  seal: '文',
  face: 'brush',
  lay: 'two',
  size: 66,
  ink: '#F3E6C4',
  ink2: '#CBAA6C',
  dry: 0.3,
  weight: 1.15,
  shadow: 0.6,
  subInk: '#EADCBF',
  sealAt: ['row1'],
  tail: { at: 0, dir: 'v', len: 1.15 },
  box: [190, 220]
})

title({
  id: 'pk-film-ink-city',
  name: '城市之光·墨色毛笔',
  kw: '城市 墨色 黑字 天空 夜景 都市 英文 浅色背景',
  note: '藏青墨色毛笔字（飞白多一点，衬一圈淡白晕，压在天空上也清楚），下面疏排英文和宋体副标，末字右下一方小印',
  t: '城市之光',
  en: 'LIGHT OF THE CITY',
  sub: '记录城市　发现美好',
  seal: '光',
  face: 'brush',
  lay: 'row',
  size: 62,
  ink: '#1B2333',
  dry: 0.5,
  weight: 1.15,
  shadow: 0.4,
  shadowColor: '#FFFFFF',
  subInk: '#26324A',
  box: [260, 140],
  paper: true
})

title({
  id: 'pk-film-song-earth',
  name: '我们的地球·细宋发光',
  kw: '宋体 细字 发光 地球 宇宙 科技 自然 纪录片 冷色',
  note: '细宋体白字逐字浮现，外面一圈冷蓝光晕；疏排英文、「生命 · 生态 · 未来」副标依次出现（不盖印）',
  t: '我们的地球',
  en: 'OUR EARTH',
  sub: '生命 · 生态 · 未来',
  face: 'song',
  lay: 'row',
  size: 54,
  ink: '#FFFFFF',
  glow: 0.3,
  glowColor: '#8FC2FF',
  shadow: 0,
  fontWeight: 300,
  subInk: '#E6EEFF',
  box: [290, 130]
})

title({
  id: 'pk-film-palace-col',
  name: '故宫·竖排墨字侧注',
  kw: '竖排 故宫 古建 宫殿 墨字 侧注 历史 人文',
  note: '竖排墨色毛笔大字从上往下写，左边一列宋体小字侧注（上下各一截细线），字下盖一方朱印',
  t: '故宫',
  side: '百年风华 · 传承不息',
  seal: '故宫',
  face: 'brush',
  lay: 'col',
  size: 76,
  ink: '#17120E',
  dry: 0.45,
  weight: 1.2,
  shadow: 0.35,
  shadowColor: '#FFFFFF',
  subInk: '#2A2420',
  box: [150, 230],
  at: [0.62, 0.32],
  paper: true
})

title({
  id: 'pk-film-ink-style',
  name: '中国风·拖笔长竖',
  kw: '中国风 墨 黑字 水墨 山水 长竖 拖笔 飞白 宣纸',
  note: '黑墨毛笔大字，「中」的一竖拖得很长、越拖越细，飞白明显；下面英文 CHINESE STYLE 和宋体副标，末字盖小印',
  t: '中国风',
  en: 'CHINESE STYLE',
  sub: '传承千年　东方之美',
  seal: '风',
  face: 'brush',
  lay: 'row',
  size: 70,
  ink: '#121212',
  dry: 0.6,
  weight: 1.25,
  shadow: 0.3,
  shadowColor: '#FFFFFF',
  subInk: '#3A3A3A',
  tail: { at: 0, dir: 'v', len: 1.3 },
  box: [230, 190],
  paper: true
})

title({
  id: 'pk-film-white-seals',
  name: '山水之间·白字双印',
  kw: '白字 山水 自然 森林 旅行 双印 印章 绿色',
  note: '白色毛笔字（「之」写小下沉），首字左上和末字右下各盖一方小印，下面宋体副标两侧细线',
  t: '山水之间',
  sub: '与自然　共生长',
  seal: '山/水',
  face: 'brush',
  lay: 'row',
  size: 62,
  ink: '#FFFFFF',
  dry: 0.3,
  weight: 1.12,
  shadow: 0.6,
  subInk: '#F2F2F2',
  sealAt: ['start', 'end'],
  box: [270, 120]
})

title({
  id: 'pk-film-light-glow',
  name: '光影记忆·暖光白字',
  kw: '电影 光影 回忆 胶片 暖光 发光 白字 情怀',
  note: '奶白毛笔字带一圈暖橙光晕（像放映机的光），写完盖印，副标「电影 · 让生活更有温度」淡出',
  t: '光影记忆',
  sub: '电影 · 让生活更有温度',
  seal: '光影',
  face: 'brush',
  lay: 'row',
  size: 62,
  ink: '#FFF8EC',
  glow: 0.22,
  glowColor: '#FFAE55',
  shadow: 0,
  dry: 0.28,
  weight: 1.12,
  subInk: '#F6EBDD',
  box: [270, 120]
})

title({
  id: 'pk-film-sea-white',
  name: '蔚蓝之海·首字放大',
  kw: '海 大海 蓝色 白字 首字放大 旅行 自然',
  note: '白色毛笔字，首字写大一号、「之」写小，末尾并排两方小印，下面宋体副标',
  t: '蔚蓝之海',
  sub: '与海相遇　与世界相见',
  seal: '蔚/蓝',
  face: 'brush',
  lay: 'row',
  size: 60,
  big: 1.25,
  ink: '#FFFFFF',
  dry: 0.32,
  weight: 1.12,
  shadow: 0.6,
  subInk: '#EEF4FA',
  sealAt: ['end', 'next'],
  box: [270, 130]
})

title({
  id: 'pk-film-tea-cream',
  name: '一盏清茶·米色毛笔',
  kw: '茶 米色 温柔 生活 慢生活 美食 宋体',
  note: '米色毛笔字（上浅下深一点点），末字盖小印，副标「品味 · 生活 · 本真」',
  t: '一盏清茶',
  sub: '品味 · 生活 · 本真',
  seal: '茶',
  face: 'brush',
  lay: 'row',
  size: 62,
  ink: '#F6EACD',
  ink2: '#D8BE8A',
  dry: 0.3,
  weight: 1.1,
  shadow: 0.6,
  subInk: '#EFE3C8',
  box: [260, 120]
})

title({
  id: 'pk-film-peak-ink',
  name: '巅峰之上·藏青长竖',
  kw: '巅峰 登山 雪山 励志 挑战 藏青 长竖',
  note: '藏青毛笔字，「峰」的一竖拖下来，「之」小，末字盖印；宋体粗副标「挑战极限　超越自我」',
  t: '巅峰之上',
  sub: '挑战极限　超越自我',
  seal: '峰',
  face: 'brush',
  lay: 'row',
  size: 62,
  ink: '#15213A',
  dry: 0.5,
  weight: 1.2,
  shadow: 0.4,
  shadowColor: '#FFFFFF',
  subInk: '#1B2945',
  tail: { at: 1, dir: 'v', len: 0.75 },
  box: [260, 170],
  paper: true
})

title({
  id: 'pk-film-new-chapter',
  name: '新篇章·阶梯细宋',
  kw: '新篇章 阶梯 竖排 细宋 城市 未来 发光 英文',
  note: '细宋体白字一字一级往右下走，左边三行小英文 A NEW CHAPTER，下面副标前半段暖金色',
  t: '新篇章',
  en: 'A\nNEW\nCHAPTER',
  sub: '*砥砺向前*　未来已来',
  face: 'song',
  lay: 'stair',
  size: 60,
  ink: '#FFFFFF',
  glow: 0.12,
  glowColor: '#FFD9A6',
  shadow: 0,
  fontWeight: 300,
  subInk: '#FFFFFF',
  subAccent: '#F2B45A',
  box: [210, 260],
  at: [0.55, 0.32]
})

title({
  id: 'pk-film-flower-col',
  name: '一花一世界·竖排墨绿',
  kw: '竖排 花 禅意 清新 绿色 侧注 佛系 静心',
  note: '竖排墨绿毛笔字从上往下写（「一」写小），左边一列宋体侧注，字下一方小印',
  t: '一花一世界',
  side: '静心 · 见 · 美好',
  seal: '花',
  face: 'brush',
  lay: 'col',
  size: 58,
  ink: '#2F5A33',
  dry: 0.35,
  weight: 1.12,
  shadow: 0.35,
  shadowColor: '#FFFFFF',
  subInk: '#3D5E3F',
  box: [140, 340],
  at: [0.7, 0.4],
  paper: true
})

title({
  id: 'pk-film-red-flag',
  name: '不忘初心·米金红底',
  kw: '不忘初心 党建 红色 米金 正能量 主旋律 国庆',
  note: '米金毛笔字（压在红色画面上：暗红落影），末字盖一方深红小印，副标「砥砺前行　续写辉煌」',
  t: '不忘初心',
  sub: '砥砺前行　续写辉煌',
  seal: '初心',
  face: 'brush',
  lay: 'row',
  size: 62,
  ink: '#FAEBC2',
  ink2: '#E2BC6C',
  dry: 0.25,
  weight: 1.15,
  shadow: 0.6,
  shadowColor: '#3A0606',
  subInk: '#F6E6C2',
  sealColor: '#9E1B16',
  box: [260, 120]
})

title({
  id: 'pk-film-classic-beige',
  name: '国学之美·米黄毛笔',
  kw: '国学 古籍 书法 米黄 传统 文化 读书',
  note: '米黄毛笔字（「之」小），末字盖印，副标「经典 · 智慧 · 人生」，适合深色画面',
  t: '国学之美',
  sub: '经典 · 智慧 · 人生',
  seal: '国学',
  face: 'brush',
  lay: 'row',
  size: 62,
  ink: '#ECDAB0',
  ink2: '#C6A972',
  dry: 0.35,
  weight: 1.12,
  shadow: 0.6,
  subInk: '#E6D7B8',
  box: [260, 120]
})

title({
  id: 'pk-film-silk-road',
  name: '丝路·横扫拖尾',
  kw: '丝路 丝绸之路 沙漠 骆驼 旅行 横扫 拖尾 墨字',
  note: '黑墨毛笔大字，「丝」下面一笔往左横扫拖出去、越拖越细，末字盖印，宋体副标',
  t: '丝路',
  sub: '连接世界　互通未来',
  seal: '丝路',
  face: 'brush',
  lay: 'row',
  size: 78,
  ink: '#17110C',
  dry: 0.45,
  weight: 1.2,
  shadow: 0.35,
  shadowColor: '#FFFFFF',
  subInk: '#3A2A1E',
  tail: { at: 0, dir: 'h', len: 0.9 },
  box: [240, 160],
  paper: true
})

// ═══════════════════════════════════════════════════════════════════
// 单独的件
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-film-seal',
  name: '朱红印章（可改字）',
  box: [60, 80],
  at: [0.78, 0.42],
  scale: 0.9,
  sec: 3,
  kw: '印章 朱印 红印 盖章 落款 闲章 国风 书法 白文',
  note: '一方朱红白文小印「盖」下去（由大到正、落定）：1 字方印、2 字竖条、3–4 字方印从右列读起，印泥斑驳',
  params: [pText('seal', '印章字（1–4 字）', '东方'), pColor('accent', '印泥颜色', '#C8241E'), pRange('sealSize', '印面大小', 1, 0.5, 2.5, 0.05)],
  draw: (s) => {
    const str = s.str('seal', '东方')
    const n = Math.min(4, [...str.replace(/\s+/g, '')].length)
    paintFilmSeal(s.c, str, 0, 0, (n === 2 ? 64 : 48) * s.num('sealSize', 1), s.col('accent', '#C8241E'), s.still ? 1 : s.in(0.32, 0.1), 5)
  }
})

add({
  id: 'pk-film-subtitle',
  name: '「— 副标题 —」+ 英文',
  box: [280, 70],
  at: [0.5, 0.5],
  scale: 0.75,
  sec: 3,
  kw: '副标题 破折号 细线 英文 疏排 宋体 标语 电影 海报',
  note: '上面一行疏排英文字距慢慢拉开，下面一行宋体副标，两侧细线从字边往外拉出来；*星号* 段换强调色',
  params: [
    pText('en', '英文（留空不显示）', 'THE BEAUTIFUL CHINA'),
    pText('sub', '副标题（*星号* 内换强调色）', '山河壮丽　人间值得'),
    pColor('ink', '颜色', '#F4ECD8'),
    { ...pColor('subAccent', '强调色（*星号* 段）', '#F2B45A'), when: [{ key: 'sub', has: '*' }] },
    pRange('shadow', '落影', 0.5, 0, 1, 0.01)
  ],
  draw: (s) => {
    const ink = s.col('ink', '#F4ECD8')
    const en = s.str('en', 'THE BEAUTIFUL CHINA')
    const sh = s.num('shadow', 0.5)
    const yEn = en.trim() ? -14 : 0
    paintFilmEn(s.c, en, 0, yEn, 15, ink, s.still ? 1 : s.in(0.7, 0.05), s.k, 'center', sh)
    paintFilmSub(s.c, s.str('sub', '山河壮丽　人间值得'), en.trim() ? 16 : 0, 18, ink, s.col('subAccent', '#F2B45A'), s.still ? 1 : s.in(0.6, 0.35), s.k, sh)
  }
})

add(
  {
    id: 'pk-film-side',
    name: '竖排侧注（细线）',
    box: [40, 230],
    at: [0.22, 0.4],
    scale: 0.8,
    sec: 3,
    kw: '竖排 侧注 小字 细线 国风 诗句 标语 书法 电影 海报',
    note: '一列宋体小字从上往下逐字浮现，上下各一截细竖线拉出来，贴在标题旁边',
    params: [pText('side', '侧注文字', '百年风华 · 传承不息'), pColor('ink', '颜色', '#2A2420'), pRange('shadow', '衬晕', 0.35, 0, 1, 0.01), pColor('shadowColor', '衬晕颜色', '#FFFFFF')],
    draw: (s) => {
      if (s.v.__paper === true) {
        rr(s.c, -22, -112, 44, 224, 6)
        s.c.fillStyle = '#EDE6D8'
        s.c.fill()
      }
      paintFilmSide(s.c, s.str('side', '百年风华 · 传承不息'), 0, 0, 15, s.col('ink', '#2A2420'), s.still ? 1 : s.in(1.4, 0.05), s.k, s.num('shadow', 0.35), s.col('shadowColor', '#FFFFFF'))
    }
  },
  true
)
