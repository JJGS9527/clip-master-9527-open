/**
 * 人像排版 整片版式底板（一条效果条盖住整段口播，效果窗口「人像排版」组）：
 * - fx-eb2-s1「工业说明书」：新工程走 industrialPoster，保留以下老工程路径。暖灰纸，炭黑线框窗（右上斜切），安全橙是全片唯一的彩色；顶部分隔线；
 *   讲参数时真人缩成右上角的讲解员小窗（下面贴「SPEAKER」黑标签），素材窗左下角橙色 FIG 标签，并置时两窗各一个 A / B 方块；
 *   章节处橙色板从左边推进来（Anton 巨号 + 粗斜体章节名）。版式过渡默认机械两段式（先横移再竖移）。
 * - fx-eb2-s2「教辅讲义」：米白纸 + 极淡横格线，真人窗后面垫一块钴蓝套色色块（比窗口晚 0.05 秒到位，像套色错位），
 *   左上钴蓝「考点 02」标签；素材窗钴蓝框 + 柠檬黄标签；章节处钴蓝整版从上盖下来再往下抽走。所有窗口下沿收在 0.76（下面留给关键词轨道）。
 * - fx-eb2-s4「封面专题」：杂志跨页，右页满版人像（上、右出血）+ 中缝阴影；cover 状态真人整版 + 刊头字；
 *   mat 素材整版、真人变成右下角白边小插图；章节处左页推出巨号宋体章节数字。
 * - fx-eb2-s3「判决书」：卷宗白纸，左边装订孔和红色装订线，顶上红头文号 + 红色粗细双线；真人窗黑框直角；卡片位「陈述人」标签、
 *   素材「证据 03」红标签、甲 / 乙并置；章节是红头（宋体 900 红字 + 双线从中间往两边画开）。
 * - fx-eb2-s5「年鉴档案」：卡其卡纸 + 纸纤维，左边竖着一根年份刻度尺（讲到哪一年滚到哪一年），真人窗角上贴档案编号签；
 *   素材是白边档案照片 +「图 03」；章节页 Anton 巨大年份竖向滚码落定。
 *
 * 版式编排 beats（见 deckKit.ts）：talk / close / cards / mat @ / pair @ / title 02 / cover / x 让位 / blank 只画纸。
 * 几何表 eb2DeckGeom 工具和画法共用，所有窗口都在字幕带以上（横屏 y ≤ 0.80，教辅讲义 ≤ 0.76，竖屏 ≤ 0.78）。
 * 真人主画面永远正放完整：只缩放、移位、圆角 / 线框，不透视、不劈开、不复制（3D 倾斜只给卡片动效，底板里没有）。
 * 素材从时间线上收（8 个素材位 img…img8，__materialAt 给起点），mat / pair 取「起点 ≤ 当前时刻的最后一张」。
 */
import { boolParam as bool, numParam as num, strParam as str, type MotionParamDef, type MotionValues } from './motionParams'
import { paintIndustrialPoster, POSTER_PARAMS } from './industrialPoster'
import { KIT_EFFECTS, paintStyleKit } from './styleKit'
import type { Eb2EffectDef } from './fxEb2'
import type { Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, frameOf, sec, timeOf, type Box } from './fxWgKit'
import { mkCanvas } from './fxCleanKit'
import { drawHost, hostContent, hostFocus } from './fxEb7TfLayout'
import { bauhausGrid, editorialChapter } from './editorialArt'
import { DECK_PAGE_PARAMS, outlineLabel, roundedFill, roundedPage, roundedStroke } from './deckRoundings'
import { editorialDesign, editorialLayout } from './editorialLayouts'
import { fontFamilyOf } from './fontKit'
import { rgba } from './motionLib/kit'
import { clampRect, deckEase, deckFocus, deckStateAt, easeOutQuart, easeRect, mirrorRect, parseDeckBeats, rectPx, SLOT_BAND, slotEaseRect, slotGeom, verticalSlot, wideHostRect, type DeckBeat, type DeckState, type Rect } from './deckKit'
import { ellipsize, hashPx, matContent, pickMaterial, pictAt, rrPath, softShadow, spacing, warmOver, wrapText, type Pal } from './fxEb1Deck'

type Ctx = CanvasRenderingContext2D
const IDS = {
  s1: 'fx-eb2-s1', s2: 'fx-eb2-s2', s3: 'fx-eb2-s3', s4: 'fx-eb2-s4', s5: 'fx-eb2-s5',
  s6: 'fx-eb2-s6', s7: 'fx-eb2-s7', s8: 'fx-eb2-s8', s9: 'fx-eb2-s9', s10: 'fx-eb2-s10',
  s11: 'fx-eb2-s11', s12: 'fx-eb2-s12', s13: 'fx-eb2-s13', s14: 'fx-eb2-s14', s15: 'fx-eb2-s15', s16: 'fx-eb2-s16', s17: 'fx-eb2-s17', s18: 'fx-eb2-s18', s19: 'fx-eb2-s19', s20: 'fx-eb2-s20', s21: 'fx-eb2-s21', s22: 'fx-eb2-s22', s23: 'fx-eb2-s23'
}
export type Eb2DeckStyle = keyof typeof IDS
const referenceDeck = (s: Eb2DeckStyle): boolean => /^(s19|s2[0-3])$/.test(s)
const reelDeck = (s: Eb2DeckStyle): boolean => /^s1[4-8]$/.test(s)
const lightSaas = (s: Eb2DeckStyle): boolean => s === 's12' || s === 's15' || (referenceDeck(s) && s !== 's20')
const saasDeck = (s: Eb2DeckStyle): boolean => s === 's11' || s === 's12' || reelDeck(s) || referenceDeck(s)
const SLOTS = 8
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
const c01 = (v: number): number => clamp(v, 0, 1)
const smooth = (x: number): number => {
  const t = c01(x)
  return t * t * (3 - 2 * t)
}

// ── 几何表 ────────────────────────────────────────────────────────────

/** 一种风格一个状态的版面（画面比例矩形） */
export type Eb2DeckGeom = {
  host: Rect | null
  mat?: Rect
  /** 正讲时的信息区（关键词 / 考点框 / 左页标题放这里） */
  column?: Rect
  /** cards 状态的卡片区 */
  cards?: Rect
  /** 素材图注 / 标签的位置（并置时 caption 是素材窗的、caption2 是真人窗的） */
  caption?: Rect
  caption2?: Rect
  /** s2 真人窗后面的套色色块 */
  block?: Rect
  /** s1 讲解员小窗下面的黑标签 */
  tag?: Rect
  /** s4 封面刊头区 */
  mast?: Rect
  /** 章节板（s1 橙色板 / s2 钴蓝整版） */
  slab?: Rect
  /** 版面分隔线、装订条与年份刻度尺的位置 */
  chrome: Rect[]
  /** 字幕带（窗口和装饰都不进这条带） */
  subBand: Rect
}

export type Eb2GeomOpts = {
  editorial?: boolean
  hostSide?: 'left' | 'right'
  /** 正讲时真人窗大小（以 talk 窗中心缩放，不出信息区和字幕带） */
  hostScale?: number
  /** 近景时留边（占画面高；s4 是上、右两边的留边，默认 0 = 出血） */
  closeInset?: number
  /** s2 套色色块（false = 不垫） */
  block?: boolean
  /** s2 色块偏移（占画面宽 / 高） */
  blockDX?: number
  blockDY?: number
}

export type Eb2LerpOpts = Eb2GeomOpts & { ease?: string; backAmt?: number }

const isStyle = (s: string): s is Eb2DeckStyle => Object.hasOwn(IDS, s)
function styleOf(style: string): Eb2DeckStyle {
  const s = String(style).replace(/^fx-eb2-/, '')
  return isStyle(s) ? s : 's1'
}

/** 竖屏（含方屏）用上下结构 */
const portraitOf = (aspect: number): boolean => aspect < 1.25
/** 窗口和装饰的下沿上限：s2 收到 0.76（下面 0.79–0.83 是关键词轨道），其余横屏 0.80、竖屏 0.78 */
export function eb2DeckBand(style: string, aspect: number): number {
  // 竖屏短视频的字幕在离底部约 1/3 处（deckKit slotGeom），版面下层一直排到 0.93
  if (verticalSlot(aspect)) return 0.95
  if (styleOf(style) === 's2') return 0.76
  return portraitOf(aspect) ? 0.78 : 0.8
}

const CLOSE_INSET: Record<Eb2DeckStyle, number> = { s1: 0.08, s2: 0.07, s3: 0.08, s4: 0, s5: 0.08, s6: 0.065, s7: 0.065, s8: 0.065, s9: 0.065, s10: 0.042, s11: 0.055, s12: 0.055, s13: 0.05, s14: .055, s15: .055, s16: .055, s17: .055, s18: .055, s19: 0.05, s20: 0.05, s21: 0.05, s22: 0.05, s23: 0.05 }
/** s3 / s5 的版面在装订线（x 0.05）/ 刻度尺（x 0.11）右边：左右镜像按版面中线（不是画面中线），镜像后也不压装订线和尺子 */
const MIRROR_C: Record<Eb2DeckStyle, number> = { s1: 1, s2: 1, s3: 1.04, s4: 1, s5: 1.09, s6: 1, s7: 1, s8: 1, s9: 1, s10: 1, s11: 1, s12: 1, s13: 1, s14: 1, s15: 1, s16: 1, s17: 1, s18: 1, s19: 1, s20: 1, s21: 1, s22: 1, s23: 1 }
/** 色块的下沿最多到 0.785（关键词轨道从 0.79 开始） */
const BLOCK_MAX_Y = 0.785

type Base = { host?: Rect; mat?: Rect; column?: Rect; cards?: Rect; caption?: Rect; caption2?: Rect; mast?: Rect; slab?: Rect }

/** 横屏（16:9）版式表：设计 §5.4 / 5.5 / 5.6 */
const framedDeck = (s: Eb2DeckStyle): s is 's6' | 's7' | 's8' | 's9' => s === 's6' || s === 's7' || s === 's8' || s === 's9'

function landBase(s: Eb2DeckStyle, state: DeckState): Base {
  if (framedDeck(s)) {
    const rail = s === 's6' ? 0.05 : s === 's8' ? 0.085 : 0.0625
    const split = s === 's6' ? 0.51 : s === 's8' ? 0.515 : s === 's9' ? 0.61 : 0.5625
    if (state === 'cards') return { host: [0.72, 0.13, 0.94, 0.49], cards: [rail, 0.15, 0.68, 0.74] }
    if (state === 'mat') return { host: [0.75, 0.14, 0.94, 0.48], mat: [rail, 0.13, 0.705, 0.72], caption: [rail, 0.733, 0.705, 0.78] }
    if (state === 'pair') return { host: [0.515, 0.14, 0.94, 0.72], mat: [rail, 0.14, 0.485, 0.72], caption: [rail, 0.735, 0.485, 0.78], caption2: [0.515, 0.735, 0.94, 0.78] }
    return { host: [split, 0.125, 0.94, 0.745], column: [rail, 0.17, split - rail, 0.72] }
  }
  if (s === 's1') {
    if (state === 'title') return { host: [0.64, 0.105, 0.955, 0.795], slab: [0, 0, 0.62, 0.8] }
    if (state === 'cards') return { host: [0.735, 0.105, 0.955, 0.455], cards: [0.045, 0.17, 0.705, 0.775] }
    if (state === 'mat') return { host: [0.72, 0.105, 0.955, 0.505], mat: [0.045, 0.105, 0.695, 0.795], caption: [0.045, 0.745, 0.5, 0.795] }
    if (state === 'pair') return { host: [0.51, 0.105, 0.955, 0.795], mat: [0.045, 0.105, 0.49, 0.795] }
    return { host: [0.475, 0.105, 0.955, 0.795], column: [0.045, 0.17, 0.445, 0.775] }
  }
  if (s === 's2') {
    const talk: Base = { host: [0.5, 0.1, 0.94, 0.76], column: [0.06, 0.16, 0.46, 0.74] }
    if (state === 'title') return { ...talk, slab: [0, 0, 1, 0.8] }
    if (state === 'cards') return { host: [0.71, 0.1, 0.94, 0.4], cards: [0.06, 0.12, 0.67, 0.76] }
    if (state === 'mat') return { host: [0.7, 0.1, 0.94, 0.46], mat: [0.06, 0.1, 0.66, 0.76], caption: [0.06, 0.1, 0.4, 0.15] }
    if (state === 'pair') return { host: [0.52, 0.14, 0.94, 0.74], mat: [0.06, 0.14, 0.48, 0.74], caption: [0.06, 0.14, 0.4, 0.19], caption2: [0.52, 0.14, 0.86, 0.19] }
    return talk
  }
  if (s === 's3') {
    // 窗口都在装订线（x 0.05）右边（设计 B2 §5）
    if (state === 'cards') return { host: [0.745, 0.125, 0.955, 0.45], cards: [0.085, 0.15, 0.715, 0.78] }
    if (state === 'mat') return { host: [0.72, 0.125, 0.955, 0.5], mat: [0.085, 0.125, 0.69, 0.795], caption: [0.085, 0.125, 0.6, 0.17] }
    if (state === 'pair') return { host: [0.535, 0.125, 0.955, 0.795], mat: [0.085, 0.125, 0.505, 0.795] }
    return { host: [0.54, 0.125, 0.955, 0.795], column: [0.085, 0.17, 0.5, 0.775] }
  }
  if (s === 's5') {
    // 窗口都在刻度尺（x 0.035–0.11）右边（设计 B2 §6）
    if (state === 'cards') return { host: [0.735, 0.12, 0.955, 0.45], cards: [0.135, 0.15, 0.705, 0.78] }
    if (state === 'mat') return { host: [0.72, 0.12, 0.955, 0.5], mat: [0.135, 0.12, 0.69, 0.795], caption: [0.135, 0.745, 0.6, 0.795] }
    if (state === 'pair') return { host: [0.555, 0.12, 0.955, 0.795], mat: [0.135, 0.12, 0.535, 0.795] }
    return { host: [0.52, 0.12, 0.955, 0.795], column: [0.135, 0.17, 0.485, 0.775] }
  }
  if (s === 's4') {
    const talk: Base = { host: [0.52, 0, 1, 0.8], column: [0.07, 0.12, 0.45, 0.74] }
    if (state === 'cover') return { host: [0, 0, 1, 0.8], mast: [0.05, 0.04, 0.95, 0.3] }
    if (state === 'mat') return { host: [0.76, 0.5, 0.97, 0.78], mat: [0, 0, 1, 0.8], caption: [0.76, 0.43, 0.97, 0.49] }
    if (state === 'pair') return { host: [0.52, 0, 1, 0.8], mat: [0, 0, 0.48, 0.8], caption: [0.03, 0.72, 0.45, 0.78] }
    return talk
  }
  return {}
}

/** 竖屏（9:16）版式表：设计 §5.7（cover 下沿 0.74：0.76 时真人窗宽高比 0.74，低于下限 0.75） */
function portBase(s: Eb2DeckStyle, state: DeckState): Base {
  const bleed = s === 's4'
  const talk: Base = { host: bleed ? [0, 0, 1, 0.5] : [0.07, 0.06, 0.93, 0.5], column: [0.07, 0.53, 0.93, 0.74] }
  if (state === 'title') return s === 's1' ? { ...talk, slab: [0, 0.51, 1, 0.76] } : s === 's2' ? { ...talk, slab: [0, 0, 1, 0.78] } : talk
  if (state === 'cards') return bleed ? talk : { host: [0.62, 0.05, 0.93, 0.25], cards: [0.07, 0.27, 0.93, 0.74] }
  if (state === 'cover') return bleed ? { host: [0, 0, 1, 0.74], mast: [0.06, 0.04, 0.94, 0.22] } : talk
  if (state === 'mat') return { host: [0.6, 0.49, 0.93, 0.7], mat: bleed ? [0, 0, 1, 0.46] : [0.07, 0.06, 0.93, 0.46], caption: [0.07, 0.49, 0.56, 0.74] }
  if (state === 'pair') {
    if (bleed) return { host: [0, 0.39, 1, 0.72], mat: [0, 0, 1, 0.37], caption: [0.03, 0.325, 0.5, 0.365] }
    return { host: [0.07, 0.39, 0.93, 0.72], mat: [0.07, 0.05, 0.93, 0.37], caption: [0.07, 0.05, 0.5, 0.09], caption2: [0.07, 0.39, 0.5, 0.43] }
  }
  return talk
}

/** 近景：s1 / s2 左右按 closeInset 留边、上下不动（太宽时上沿往上让，真人窗宽高比不超过 2.4）；s4 右页往左扩成大半版 */
function closeBase(s: Eb2DeckStyle, inset: number, a: number, portrait: boolean): Base {
  if (portrait) {
    const ix = s === 's4' ? 0.04 + inset : inset
    return { host: [ix, Math.max(0.06, 0.74 - ((1 - 2 * ix) * a) / 0.76), 1 - ix, 0.74] }
  }
  if (s === 's4') return { host: [0.3, inset, 1 - inset / a, 0.8], column: [0.05, 0.14, 0.27, 0.74] }
  const ix = inset / a
  if (s === 's3' || s === 's5') {
    // 左边留给装订线 / 刻度尺，closeInset 管右边；太宽时上沿往上让（宽高比不超过 2.4）
    const x0 = s === 's3' ? Math.max(0.085, ix) : 0.135
    const top = s === 's3' ? 0.125 : 0.12
    const need = ((1 - ix - x0) * a) / 2.4
    return { host: [x0, Math.max(0.105, Math.min(top, 0.795 - need)), 1 - ix, 0.795] }
  }
  const top0 = s === 's1' ? 0.105 : 0.06
  const bottom = s === 's1' ? 0.795 : 0.76
  const need = ((1 - 2 * ix) * a) / 2.4
  return { host: [ix, Math.max(0, Math.min(top0, bottom - need)), 1 - ix, bottom] }
}

/** 版面装饰的位置 */
function chromeOf(s: Eb2DeckStyle, portrait: boolean): Rect[] {
  if (portrait) {
    if (s === 's2') return [[0.07, 0.008, 0.27, 0.042], [0.29, 0.008, 0.75, 0.042]]
    if (s === 's4') return [[0.07, 0.506, 0.6, 0.526], [0.07, 0.75, 0.5, 0.775]]
    // s3 竖屏：装订孔横排在顶边，双线在 y 0.05；s5 竖屏不画刻度尺
    if (s === 's3') return [[0.07, 0.024, 0.6, 0.044], [0.6, 0.024, 0.93, 0.044], [0.07, 0.048, 0.93, 0.056], [0, 0, 1, 0.02]]
    if (s === 's5') return [[0.07, 0.012, 0.6, 0.04], [0.6, 0.012, 0.93, 0.04]]
    return [[0.07, 0.012, 0.6, 0.04], [0.6, 0.012, 0.93, 0.04], [0.07, 0.047, 0.93, 0.049]]
  }
  if (s === 's2') return [[0.06, 0.035, 0.17, 0.075], [0.18, 0.035, 0.6, 0.075]]
  if (s === 's4') return [[0.07, 0.045, 0.45, 0.08], [0.07, 0.76, 0.45, 0.79]]
  // s3：红头双线、左侧装订条（含 x 0.05 的装订线）
  if (s === 's3') return [[0.085, 0.025, 0.6, 0.07], [0.7, 0.025, 0.955, 0.07], [0.085, 0.088, 0.955, 0.1], [0, 0, 0.052, 0.8]]
  // s5：左侧年份刻度尺
  if (s === 's5') return [[0.135, 0.03, 0.6, 0.07], [0.7, 0.03, 0.955, 0.07], [0.035, 0.12, 0.11, 0.78]]
  return [[0.045, 0.035, 0.6, 0.075], [0.7, 0.035, 0.955, 0.075], [0.045, 0.087, 0.955, 0.089]]
}

/** talk 窗按 hostScale 缩放：以中心缩放，夹在信息区和字幕带以内（s1 / s2 上沿不压顶栏） */
function scaleHost(s: Eb2DeckStyle, r: Rect, column: Rect, scale: number, portrait: boolean, band: number): Rect {
  if (Math.abs(scale - 1) < 1e-4) return r
  const bleed = s === 's4'
  const top = s === 's1' ? 0.095 : s === 's2' ? 0.085 : s === 's3' ? 0.105 : s === 's5' ? 0.11 : 0
  const room: Rect = portrait
    ? [bleed ? 0 : 0.02, Math.min(r[1], bleed ? 0 : 0.05), bleed ? 1 : 0.98, column[1] - 0.01]
    : [column[2] + 0.012, Math.min(r[1], top), bleed ? 1 : 0.985, band]
  const w = r[2] - r[0]
  const h = r[3] - r[1]
  const k = Math.min(scale, (room[2] - room[0]) / w, (room[3] - room[1]) / h)
  const nw = w * k
  const nh = h * k
  const cx = clamp((r[0] + r[2]) / 2, room[0] + nw / 2, room[2] - nw / 2)
  const cy = clamp((r[1] + r[3]) / 2, room[1] + nh / 2, room[3] - nh / 2)
  return [cx - nw / 2, cy - nh / 2, cx + nw / 2, cy + nh / 2]
}

/** s2 套色色块：真人窗按 (dx, dy) 错开，夹在画面里、下沿不进关键词轨道 */
function blockOf(h: Rect, dx: number, dy: number, maxY = BLOCK_MAX_Y): Rect {
  const y1 = Math.min(maxY, h[3] + dy)
  return [c01(h[0] + dx), Math.min(c01(h[1] + dy), y1 - 0.001), c01(h[2] + dx), y1]
}
/** s1 讲解员小窗下面那条黑标签（窗口贴近字幕带时收进窗口下沿里面，不进字幕带） */
function tagOf(h: Rect, portrait: boolean, band: number): Rect {
  const th = portrait ? 0.018 : 0.035
  const y0 = Math.min(h[3], band - th)
  return [h[0], y0, h[2], y0 + th]
}
const BLOCK_STATES = new Set<DeckState>(['talk', 'wide', 'close', 'cards', 'title', 'cover'])
/** 正讲带信息区的风格：信息区空着时编排器写 wide。s4 封面专题的右页整版人像本来就是半版，不扩 */
const EB2_WIDE: ReadonlySet<Eb2DeckStyle> = new Set(['s1', 's2', 's3', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12', 's13', 's14', 's15', 's16', 's17', 's18', 's19', 's20', 's21', 's22', 's23'])

/**
 * 一种风格、一个状态的版面（画面比例矩形 [x0, y0, x1, y1]）。aspect = 成片宽 / 高。
 * x / blank 没有窗口（host = null）。hostSide left 时整版左右镜像（s1 / s2 的分隔线位置固定）。
 */
export function eb2DeckGeom(style: string, state: DeckState, aspect: number, opts: Eb2GeomOpts = {}): Eb2DeckGeom {
  if (state === 'wide') {
    // 正讲、信息区空着：真人窗占上信息区那块（色块 / 标签跟着真人窗重算）
    const talk = eb2DeckGeom(style, 'talk', aspect, opts)
    if (!talk.host || !talk.column || !EB2_WIDE.has(styleOf(style))) return talk
    const { column: _column, block: _block, ...rest } = talk
    const host = wideHostRect(talk.host, talk.column, aspect > 0 ? aspect : 16 / 9, eb2DeckBand(style, aspect))
    return { ...rest, host, ...(talk.block ? { block: blockOf(host, opts.blockDX ?? 0.015, opts.blockDY ?? 0.02, verticalSlot(aspect) ? 0.975 : BLOCK_MAX_Y) } : {}) }
  }
  const s = styleOf(style)
  const a = aspect > 0 ? aspect : 16 / 9
  const portrait = portraitOf(a)
  const design = (opts.editorial || s === 's10' || s === 's13' || saasDeck(s)) ? editorialDesign(`fx-eb2-${s}`) : undefined
  const designed = design && editorialLayout(design, state, portrait, clamp(opts.hostScale ?? 1, 0.8, 1.15))
  const band = eb2DeckBand(s, a)
  const left = opts.hostSide === 'left'
  const subBand: Rect = portrait ? [0, 0.79, 1, 0.9] : [0, 0.82, 1, 0.95]
  const chrome0 = chromeOf(s, portrait)
  const chrome = s === 's4' && !portrait && left ? chrome0.map(mirrorRect) : chrome0
  if (state === 'x' || state === 'blank') return slotGeom({ host: null, chrome, subBand }, a)
  const inset = clamp(opts.closeInset ?? CLOSE_INSET[s], 0, 0.08)
  const base: Base = designed || (state === 'close' ? closeBase(s, inset, a, portrait) : portrait ? portBase(s, state) : landBase(s, state))
  if (!designed && base.host && base.column && state !== 'close') base.host = scaleHost(s, base.host, base.column, clamp(opts.hostScale ?? 1, 0.8, 1.15), portrait, band)
  const mc = portrait ? 1 : MIRROR_C[s]
  const flip = (r: Rect): Rect => (mc === 1 ? mirrorRect(r) : [mc - r[2], r[1], mc - r[0], r[3]])
  const m = (r?: Rect): Rect | undefined => (r ? (left ? flip(r) : r) : undefined)
  const g: Eb2DeckGeom = { host: m(base.host) ?? null, chrome, subBand }
  for (const k of ['mat', 'column', 'cards', 'caption', 'caption2', 'mast', 'slab'] as const) {
    const r = m(base[k])
    if (r) g[k] = r
  }
  if (g.host && s === 's2' && opts.block !== false && BLOCK_STATES.has(state)) g.block = blockOf(g.host, opts.blockDX ?? 0.015, opts.blockDY ?? 0.02)
  if (g.host && (s === 's1' || s === 's3' || s === 's5') && state === 'cards') g.tag = tagOf(g.host, portrait, band)
  // The stress cut is intentionally a single continuous portrait. The original
  // landscape label sits inside that shot, not on its own presenter shelf.
  if(verticalSlot(a)&&s==='s20'&&(state==='talk'||state==='title'||state==='cover')){
    return {...g,host:[.045,.035,.955,.961],column:[.096,SLOT_BAND[3]+.035,.904,.907],subBand:[...SLOT_BAND]}
  }
  // These three reference decks replace the presenter with proof in landscape.
  // A vertical slot reserves the lower third, so keep the source and its legend there.
  if(verticalSlot(a) && (s==='s19'||s==='s22'||s==='s23') && state==='mat'){
    const thumb:Rect=[.55,SLOT_BAND[3]+.022,.941,.942]
    const caption:Rect=[.065,SLOT_BAND[3]+.057,.505,.903]
    const inset=s==='s22' ? .045 : s==='s19' ? .066 : .058
    return {...g,mat:[inset,.046,1-inset,SLOT_BAND[1]-.018],host:left?mirrorRect(thumb):thumb,
      caption:left?mirrorRect(caption):caption,subBand:[...SLOT_BAND]}
  }
  if(verticalSlot(a)&&s==='s19'&&state==='cards'){
    const proof:Rect=[.073,.062,.927,SLOT_BAND[1]-.024]
    return {...g,host:[.19,SLOT_BAND[3]+.019,.81,.952],column:proof,cards:proof,subBand:[...SLOT_BAND]}
  }
  // 机制看板的进度条属于说明区。三层按面积重排会把两路画面都挤到字幕上方。
  if(s==='s13'&&state==='pair'&&verticalSlot(a)){
    const thumb:Rect=[.564,SLOT_BAND[3]+.024,.934,.942]
    const note:Rect=[.055,SLOT_BAND[3]+.048,.517,.912]
    return {...g,mat:[.055,.053,.945,SLOT_BAND[1]-.024],host:left?mirrorRect(thumb):thumb,
      caption:left?mirrorRect(note):note,subBand:[...SLOT_BAND]}
  }
  // 编号章节原配方主持人固定在下层。通用分层按面积排序会把两层颠倒。
  if(s==='s21'&&verticalSlot(a)&&(state==='talk'||state==='title')&&g.column&&g.host){
    return {...g,column:[.075,.065,.925,SLOT_BAND[1]-.035],host:[.15,SLOT_BAND[3]+.018,.85,.956],subBand:[...SLOT_BAND]}
  }
  return slotGeom(g, a, { full: state === 'close' })
}

const DEFAULT_EASE: Record<Eb2DeckStyle, string> = { s1: 'twoStage', s2: 'snappy', s3: 'snappy', s4: 'quart', s5: 'quart', s6: 'twoStage', s7: 'twoStage', s8: 'twoStage', s9: 'twoStage', s10: 'snappy', s11: 'snappy', s12: 'smooth', s13: 'snappy', s14: 'snappy', s15: 'snappy', s16: 'snappy', s17: 'snappy', s18: 'snappy', s19: 'snappy', s20: 'snappy', s21: 'snappy', s22: 'snappy', s23: 'snappy' }

export type Eb2DeckFrame = Eb2DeckGeom & { matA: number; blockA: number; tagA: number }

/** 两个状态之间第 k（0..1，未套缓动）的版面：窗口按缓动插值并夹在字幕带以上；色块 / 标签跟着插值中的真人窗走；*A = 显隐 */
export function eb2DeckLerp(style: string, from: DeckState, to: DeckState, k: number, aspect: number, opts: Eb2LerpOpts = {}): Eb2DeckFrame {
  const s = styleOf(style)
  const b = eb2DeckGeom(s, to, aspect, opts)
  const fin: Eb2DeckFrame = { ...b, matA: b.mat ? 1 : 0, blockA: b.block ? 1 : 0, tagA: b.tag ? 1 : 0 }
  if (k >= 1 || from === to) return fin
  const a = eb2DeckGeom(s, from, aspect, opts)
  if (!a.host || !b.host) return fin
  // wide 的主画面压过字幕带：进出 wide 时下沿上限放到两头里低的那个
  const band = Math.max(eb2DeckBand(s, aspect), a.host[3], b.host[3])
  const ease = opts.ease ?? DEFAULT_EASE[s]
  const over = opts.backAmt ?? 0.04
  const tween = verticalSlot(aspect) ? slotEaseRect : easeRect
  const L = (r1?: Rect, r2?: Rect): Rect | undefined => (r1 && r2 ? clampRect(tween(r1, r2, k, ease, over), band) : (r2 ?? r1))
  const vis = (x?: Rect, y?: Rect): number => (x && y ? 1 : y ? smooth(k / 0.8) : x ? 1 - smooth(k / 0.6) : 0)
  const host = L(a.host, b.host) ?? b.host
  const out: Eb2DeckFrame = { ...b, host, matA: vis(a.mat, b.mat), blockA: vis(a.block, b.block), tagA: vis(a.tag, b.tag) }
  const mat = L(a.mat, b.mat)
  if (mat) out.mat = mat
  if (a.block || b.block) out.block = blockOf(host, opts.blockDX ?? 0.015, opts.blockDY ?? 0.02, verticalSlot(aspect) ? 0.975 : BLOCK_MAX_Y)
  // 竖屏字幕位：真人窗在字幕位上面时标签收进窗口下沿里面，不伸进字幕位
  if (a.tag || b.tag) out.tag = tagOf(host, portraitOf(aspect), verticalSlot(aspect) && host[3] <= SLOT_BAND[1] + 0.03 ? SLOT_BAND[1] : band)
  return out
}

// ── 参数 ──────────────────────────────────────────────────────────────

type Defaults = {
  name: string
  paper: string
  ink: string
  ink2: string
  accent: string
  grain: number
  radius: number
  shadow: number
  morphSec: number
  openSec: number
  matShade: number
  /** 真人画面冷暖的默认值（都是 0） */
  warm: number
}

const DEF: Record<Eb2DeckStyle, Defaults> = {
  s14: {
    name: '人像排版 · SaaS 字符解码', paper: '#101418', ink: '#F3FAF6', ink2: '#9ABAB0', accent: '#72F0B4',
    grain: 0.004, radius: 0.015, shadow: 0.35, morphSec: 0.24, openSec: 0.36, matShade: 0, warm: 0
  },
  s15: {
    name: '人像排版 · SaaS 翻牌字场', paper: '#FAF4ED', ink: '#29223A', ink2: '#6E5879', accent: '#6D3DD3',
    grain: 0.004, radius: 0.015, shadow: 0.35, morphSec: 0.27, openSec: 0.36, matShade: 0, warm: 0
  },
  s16: {
    name: '人像排版 · SaaS 光路汇聚', paper: '#141019', ink: '#FFF2E8', ink2: '#D2AA99', accent: '#FFA15A',
    grain: 0.004, radius: 0.015, shadow: 0.35, morphSec: 0.4, openSec: 0.36, matShade: 0, warm: 0
  },
  s17: {
    name: '人像排版 · SaaS 渐层显影', paper: '#180F26', ink: '#FFF3FA', ink2: '#CEB9E1', accent: '#F089EE',
    grain: 0.004, radius: 0.015, shadow: 0.35, morphSec: 0.49, openSec: 0.36, matShade: 0, warm: 0
  },
  s19: {
    name: '人像排版 · 观点与证据', paper: '#EAE4DA', ink: '#201F23', ink2: '#53545B', accent: '#8A431B',
    grain: 0.004, radius: 0.014, shadow: 0.25, morphSec: 0.3, openSec: 0.24, matShade: 0, warm: 0
  },
  s20: {
    name: '人像排版 · 重音推切', paper: '#261919', ink: '#FFFFFF', ink2: '#EFD8C7', accent: '#FFCA57',
    grain: 0.004, radius: 0.014, shadow: 0.25, morphSec: 0.15, openSec: 0.24, matShade: 0, warm: 0
  },
  s21: {
    name: '人像排版 · 编号章节', paper: '#F5EFDA', ink: '#27433A', ink2: '#4B5B45', accent: '#487132',
    grain: 0.004, radius: 0.014, shadow: 0.25, morphSec: 0.2, openSec: 0.24, matShade: 0, warm: 0
  },
  s22: {
    name: '人像排版 · 作品墙快切', paper: '#F2EBE8', ink: '#241D2F', ink2: '#655267', accent: '#AC3264',
    grain: 0.004, radius: 0.014, shadow: 0.25, morphSec: 0.16, openSec: 0.24, matShade: 0, warm: 0
  },
  s23: {
    name: '人像排版 · 界面故事板', paper: '#EBE4FA', ink: '#232034', ink2: '#514566', accent: '#634ABC',
    grain: 0.004, radius: 0.014, shadow: 0.25, morphSec: 0.22, openSec: 0.24, matShade: 0, warm: 0
  },
  s18: {
    name: '人像排版 · SaaS 斜带换句', paper: '#211012', ink: '#FFF2DD', ink2: '#F1C1A0', accent: '#FFAF62',
    grain: 0.004, radius: 0.015, shadow: 0.35, morphSec: 0.19, openSec: 0.36, matShade: 0, warm: 0
  },
  s11: {
    name: '人像排版 · SaaS 暗场发布',
    paper: '#080B19', ink: '#EFF2FF', ink2: '#B8C3E1', accent: '#A98CFF',
    grain: 0.006, radius: 0.014, shadow: 0.55, morphSec: 0.28, openSec: 0.42, matShade: 0, warm: 0
  },
  s12: {
    name: '人像排版 · SaaS 白板演示',
    paper: '#F4F7FD', ink: '#13234B', ink2: '#4A5875', accent: '#2957D5',
    grain: 0.003, radius: 0.018, shadow: 0.22, morphSec: 0.42, openSec: 0.52, matShade: 0, warm: 0
  },
  s13: {
    name: '人像排版·机制看板（整片版式底板）',
    paper: '#E6EAF1', ink: '#192A47', ink2: '#425777', accent: '#235CC1',
    grain: 0.01, radius: 0.011, shadow: 0.16, morphSec: 0.21, openSec: 0, matShade: 0.08, warm: 0
  },
  s10: {
    name: '人像排版·先看结果（整片版式底板）',
    paper: '#1D1925', ink: '#F9F3FB', ink2: '#CFBDD6', accent: '#FFB4D6',
    grain: 0.01, radius: 0.004, shadow: 0.18, morphSec: 0.17, openSec: 0, matShade: 0.11, warm: 0
  },
  s8: {
    name: '人像排版·包豪斯色块（整片版式底板）',
    paper: '#F2EDE4', ink: '#171A23', ink2: '#454A58', accent: '#AD2034',
    grain: 0.016, radius: 0, shadow: 0.24, morphSec: 0.36, openSec: 0.9, matShade: 0.18, warm: 0
  },
  s9: {
    name: '人像排版·行情报价板（整片版式底板）',
    paper: '#121212', ink: '#F3ECDF', ink2: '#BEB6AA', accent: '#FFB000',
    grain: 0.016, radius: 0.003, shadow: 0.24, morphSec: 0.4, openSec: 0.9, matShade: 0.18, warm: 0
  },
  s6: {
    name: '人像排版·体育战报（整片版式底板）',
    paper: '#0F5132', ink: '#F3EBD3', ink2: '#D3DFCF', accent: '#F2C14E',
    grain: 0.02, radius: 0.004, shadow: 0.28, morphSec: 0.32, openSec: 0.85, matShade: 0.25, warm: 0
  },
  s7: {
    name: '人像排版·瑞士网格（整片版式底板）',
    paper: '#F7F7F5', ink: '#171717', ink2: '#585857', accent: '#CE170E',
    grain: 0.02, radius: 0, shadow: 0.28, morphSec: 0.4, openSec: 0.85, matShade: 0.25, warm: 0
  },
  s1: {
    name: '人像排版·工业说明书（海报主讲 · 黑橙斜体与分层人物）',
    paper: '#E4E1DA',
    ink: '#151515',
    ink2: '#8E908C',
    accent: '#FF5A1F',
    grain: 0.015,
    radius: 0,
    shadow: 0,
    morphSec: 0.36,
    openSec: 0.8,
    matShade: 0,
    warm: 0
  },
  s2: {
    name: '人像排版·教辅讲义（整片版式底板：米白横格纸 + 钴蓝套色色块垫在真人窗后，「考点」标签，素材钴蓝框 + 柠檬黄标签，章节钴蓝整版盖下，窗口都收在关键词轨道以上）',
    paper: '#F5F2EA',
    ink: '#14171F',
    ink2: '#6A6F7D',
    accent: '#1F3FBF',
    grain: 0.012,
    radius: 0,
    shadow: 0,
    morphSec: 0.3,
    openSec: 0.8,
    matShade: 0,
    warm: 0
  },
  s3: {
    name: '人像排版·判决书（整片版式底板：卷宗白纸 + 左侧装订孔和红色装订线，顶上红头文号和红色粗细双线，真人窗黑框直角，陈述人标签 / 证据红标签 / 甲乙并置，章节红头）',
    paper: '#F4F1EA',
    ink: '#111111',
    ink2: '#6F6A62',
    accent: '#C8102E',
    grain: 0.015,
    radius: 0,
    shadow: 0,
    morphSec: 0.32,
    openSec: 0.6,
    matShade: 0,
    warm: 0
  },
  s4: {
    name: '人像排版·封面专题（整片版式底板：杂志跨页，右页满版人像 + 中缝阴影，图片署名，封面刊头，素材整版 + 人像白边小插图，章节巨号数字）',
    paper: '#F1ECE2',
    ink: '#111111',
    ink2: '#8C857B',
    accent: '#B3261E',
    grain: 0.02,
    radius: 0,
    shadow: 0.25,
    morphSec: 0.45,
    openSec: 1,
    matShade: 0.2,
    warm: 0
  },
  s5: {
    name: '人像排版·年鉴档案（整片版式底板：卡其卡纸 + 纸纤维，左侧年份刻度尺随章节滚动，真人窗档案编号签，白边档案照片 + 图号，章节 Anton 巨大年份竖向滚码）',
    paper: '#D9CFB8',
    ink: '#1B1B1B',
    ink2: '#6E6656',
    accent: '#4B5B3C',
    grain: 0.015,
    radius: 0,
    shadow: 0.2,
    morphSec: 0.4,
    openSec: 0.8,
    matShade: 0.2,
    warm: 0
  }
}

const has = (word: string): MotionParamDef['when'] => [{ key: 'beats', has: word }]

function sharedParams(s: Eb2DeckStyle): MotionParamDef[] {
  const d = DEF[s]
  return [
    ...DECK_PAGE_PARAMS,
    ...(['s1','s2','s3','s4','s5','s6','s7','s8','s9'].includes(s) ? [{
      ...R('captionScale', '素材图注字号倍数', 'look', 0.8, 1.85, 0.05, 1),
      whenAny: [{ key: 'beats', has: 'mat' }, { key: 'beats', has: 'pair' }]
    }] : []),
    ...(['s7','s9','s11','s12','s14','s15','s16','s17','s20'].includes(s) ?
      [T('infoWindows','信息底板时段（起秒 止秒，用 | 分隔。留空常亮，off 关闭）','')] : []),
    T(
      'beats',
      `版式编排（「秒 状态」用 | 分隔：talk 正讲 / close 近景 /${s === 's4' ? ' cover 封面 /' : ' cards 讲解员小窗 + 卡片区 /'} mat @ 素材 / pair @ 并置 / title 02 章节页 / x 让位 / blank 只画纸；也可写「秒,秒,秒」按顺序轮换）`,
      ''
    ),
    { ...T('chapter', '章节号', '01'), when: has('title') },
    { ...T('titleText', '章节页文字（title 行没写章节名时当章节名，写了就排在章节名下面一行）', ''), when: has('title') },
    ...((s === 's8' || s === 's9') ? [B('editorial', '使用新版构图', 'look', false)] : []),
    ...((s === 's10' || s === 's13' || saasDeck(s)) ? [] : [{
      ...T('caption', '素材图注（并置时用「/」分左右两句）', ''), ...(framedDeck(s)
        ? { whenAny: [{ key: 'beats', has: 'mat' }, { key: 'beats', has: 'pair' }] }
        : { when: has('mat') })
    }]),
    C('paper', '底色（纸面）', d.paper),
    C('ink', '主墨色', d.ink),
    { ...C('ink2', '次墨色', d.ink2), ...(saasDeck(s) ? { when: [{ key: 'beats', has: 'title' }, { key: 'titleText', not: [''] }] } : {}) },
    C(
      'accent',
      s === 's1'
        ? '信号色（安全橙）'
        : s === 's2'
          ? '主色（钴蓝：素材框、章节字）'
          : s === 's3'
            ? '朱砂（证据 / 甲乙标签）'
            : s === 's5'
              ? '强调色（军绿：章节粗线）'
              : s === 's4' ? '强调色（栏目红：章节数字）' : '章节数字颜色',
      d.accent
    ),
    R('grain', '纸面颗粒', 'look', 0, 0.08, 0.001, d.grain),
    Sel('hostSide', '真人在哪一侧', 'look', 'right', [
      ['right', '右侧'],
      ['left', '左侧']
    ]),
    R('hostScale', '正讲时真人窗大小', 'look', 0.8, 1.15, 0.01, 1),
    {
      ...R('faceFrac', '脸在窗里的高度（0 顶 – 1 底）', 'look', 0.3, 0.55, 0.005, 0.4),
      whenAny: [
        { key: 'beats', has: 'close' },
        { key: 'beats', has: 'pair' },
        { key: 'beats', has: 'cover' },
        { key: 'hostZoom', not: [1] }
      ]
    },
    R('hostZoom', '窗里真人的放大', 'look', 1, 1.6, 0.01, 1),
    R('radius', '窗口圆角（占画面高）', 'look', 0, 0.03, 0.001, d.radius),
    R('shadow', s === 's1' ? '窗口硬投影（印刷错位那种）' : '窗口投影', 'look', 0, 1, 0.01, d.shadow),
    R('warm', '真人画面冷暖（负 = 冷、正 = 暖）', 'look', -0.3, 0.3, 0.01, d.warm),
    { ...sec(R('morphSec', '版式过渡时长', 'anim', 0.15, 1.5, 0.01, d.morphSec)), when: [{ key: 'beats', not: [''] }] },
    Sel('ease', '过渡 / 开场缓动', 'anim', DEFAULT_EASE[s], [
      ['twoStage', '机械两段（先横后竖）'],
      ['snappy', '吸附（快到位）'],
      ['smooth', '平滑（缓进缓出）'],
      ['quart', '翻页（四次方缓进缓出）'],
      ...((s === 's10' || s === 's13' || saasDeck(s)) ? [] : [['back', '轻回弹']] as [string, string][])
    ]),
    ...((s === 's10' || s === 's13' || saasDeck(s)) ? [] : [{ ...R('backAmt', '回弹幅度', 'anim', 0, 0.12, 0.005, 0.04), when: [{ key: 'ease', is: ['back'] }] }]),
    sec(R('openSec', '开场入场时长', 'anim', 0, 2, 0.01, d.openSec)),
    {
      ...Sel('openStyle', '开场方式', 'anim', s === 's1' ? 'slide' : 'rise', [
        ['rise', '纸面先出、真人窗升上来'],
        ['fade', '淡入'],
        ['slide', '从侧边滑入'],
        ['none', '不做开场']
      ]),
      when: [{ key: 'openSec', not: [0] }]
    },
    { ...R('closeInset', s === 's4' ? '近景时上、右留边（占画面高，0 = 出血）' : '近景时左右留边（占画面高）', 'look', 0, 0.08, 0.001, CLOSE_INSET[s]), when: has('close') },
    { ...R('matPush', '素材慢推幅度', 'anim', 0, 0.1, 0.001, 0.03), ...(saasDeck(s) ? { whenAny: [{ key: 'beats', has: 'mat' }, { key: 'beats', has: 'pair' }] } : { when: has('mat') }) },
    {
      ...Sel('matFit', '素材怎么放进窗', 'look', 'cover', [
        ['cover', '铺满（裁边）'],
        ['contain', '完整显示（留纸边）']
      ]),
      ...(saasDeck(s) ? { whenAny: [{ key: 'beats', has: 'mat' }, { key: 'beats', has: 'pair' }] } : { when: has('mat') })
    },
    { ...R('matShade', framedDeck(s) || saasDeck(s) ? '素材窗叠色强度' : '素材窗投影', 'look', 0, 1, 0.01, d.matShade), ...(saasDeck(s) ? { whenAny: [{ key: 'beats', has: 'mat' }, { key: 'beats', has: 'pair' }] } : { when: has('mat') }) },
    ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（按出现先后，配 mat / pair 行）`))
  ]
}

function ownParams(s: Eb2DeckStyle): MotionParamDef[] {
  if (saasDeck(s)) return [
    ...(s === 's21' ? [{ ...B('alternateChapter', '偶数章节反白', 'look', true), when: has('title') }] : []),
    ...(s === 's18' ? [
      R('ribbonOpacity', '斜带不透明度', 'look', 0, 0.85, 0.01, 0.28),
      { ...R('ribbonSpeed', '斜带滑动速度', 'anim', 0, 0.35, 0.01, 0.12), when: [{ key: 'ribbonOpacity', not: [0] }] }
    ] : []),
    C('ruleColor', '窗口边线颜色', (reelDeck(s) || referenceDeck(s)) ? DEF[s].accent : s === 's11' ? '#7265C6' : '#A8BCEB'),
    R('ruleW', '窗口边线粗细（占画面高）', 'look', 0.001, 0.012, 0.0005, 0.0025),
    R('wash', '背景渐变强度', 'look', 0, 1, 0.01, lightSaas(s) ? 0.16 : 0.36),
    { ...C('washColor', '背景渐变颜色', (reelDeck(s) || referenceDeck(s)) ? DEF[s].accent : s === 's11' ? '#654BC7' : '#87ADFF'), when: [{ key: 'wash', not: [0] }] },
    R('panelOpacity', '信息区底板不透明度', 'look', 0, 1, 0.01, lightSaas(s) ? 0.85 : 0.15),
    { ...C('panelColor', '信息区底板颜色', reelDeck(s) && !lightSaas(s) ? DEF[s].accent : s === 's11' ? '#6474BA' : '#FFFFFF'), when: [{ key: 'panelOpacity', not: [0] }] }
  ]
  if (framedDeck(s)) return [
    R('gridInk', s === 's6' ? '球场线透明度' : s === 's8' ? '几何色块不透明度' : s === 's7' ? '信息区框线透明度' : '行情网格透明度', 'look', 0, s === 's8' ? 1 : 0.6, 0.01, s === 's6' ? 0.19 : s === 's8' ? 0.62 : 0.14),
    C('ruleColor', '窗口圆角边线颜色', s === 's6' ? '#F2C14E' : s === 's8' ? '#1B4D9B' : s === 's9' ? '#8C6825' : '#CE170E'),
    R('ruleW', '边线粗细（占画面高）', 'look', 0.001, 0.012, 0.0005, 0.003),
    ...(s === 's8' ? [
      { ...C('shapeColor', '几何色块辅色', '#EDBE39'), when: [{ key: 'gridInk', not: [0] }] },
      { ...R('shapeSize', '几何色块大小', 'look', 0.5, 1.4, 0.02, 1), when: [{ key: 'gridInk', not: [0] }] }
    ] : []),
    ...(s === 's9' ? [
      { ...R('gridRows', '报价板横线数', 'look', 3, 14, 1, 7), when: [{ key: 'gridInk', not: [0] }] },
      T('ticker', '滚动注记（留空不显示）', '行情观察  /  本期数据见讲解'),
      { ...C('tickerColor', '滚动注记颜色', '#FFB000'), when: [{ key: 'ticker', not: [''] }] },
      { ...R('tickerSpeed', '滚动速度（每秒画幅比例）', 'anim', 0.02, 0.28, 0.005, 0.085), when: [{ key: 'ticker', not: [''] }] }
    ] : [])
  ]
  if (s === 's1')
    return [
      R('chamfer', '窗口右上斜切角（占画面高）', 'look', 0, 0.08, 0.001, 0.045),
      R('lineW', '线框粗细（占画面高）', 'look', 0, 0.012, 0.0005, 0.0055),
      C('lineColor', '线框颜色', '#151515'),
      { ...T('tagText', '讲解员小窗标签', 'SPEAKER'), when: has('cards') },
      { ...T('fig', '素材标签（# = 第几张素材）', 'FIG.#'), when: has('mat') },
      { ...T('tagA', '并置标签·素材窗', 'A'), when: has('pair') },
      { ...T('tagB', '并置标签·真人窗', 'B'), when: has('pair') },
      { ...C('slabColor', '章节板颜色', '#FF5A1F'), when: has('title') },
      { ...sec(R('slabSec', '章节板推进 / 退出时长', 'anim', 0.1, 0.8, 0.01, 0.22)), when: has('title') }
    ]
  if (s === 's2')
    return [
      B('block', '真人窗后面垫套色色块', 'look', true),
      { ...C('blockColor', '色块颜色', '#1F3FBF'), when: [{ key: 'block', is: [true] }] },
      { ...R('blockDX', '色块横向错开（占画面宽）', 'look', -0.03, 0.03, 0.001, 0.015), when: [{ key: 'block', is: [true] }] },
      { ...R('blockDY', '色块纵向错开（占画面高）', 'look', -0.03, 0.03, 0.001, 0.02), when: [{ key: 'block', is: [true] }] },
      B('rules', '讲义内容区圆角框', 'look', true),
      { ...C('ruleColor', '讲义内容区框色', '#E8E3D6'), when: [{ key: 'rules', is: [true] }] },
      { ...R('frameW', '素材窗钴蓝框粗细（占画面高）', 'look', 0, 0.015, 0.0005, 0.006), when: has('mat') },
      { ...C('labelColor', '素材标签颜色', '#FFE14D'), when: has('mat') },
      { ...C('coverColor', '章节整版颜色', '#1F3FBF'), when: has('title') },
      { ...C('numColor', '章节号颜色', '#FFE14D'), when: has('title') },
      { ...sec(R('coverSec', '章节整版盖下 / 抽走时长', 'anim', 0.1, 0.8, 0.01, 0.25)), when: has('title') }
    ]
  if (s === 's3')
    return [
      B('binding', '左侧装订孔和装订线', 'look', true),
      {
        ...Sel('holes', '装订孔个数', 'look', '3', [
          ['2', '2 个'],
          ['3', '3 个'],
          ['4', '4 个']
        ]),
        when: [{ key: 'binding', is: [true] }]
      },
      { ...C('bindColor', '装订线颜色', '#C8102E'), when: [{ key: 'binding', is: [true] }] },
      B('docRule', '卷宗外围框着色', 'look', true),
      { ...C('ruleColor', '卷宗外围框色', '#C8102E'), when: [{ key: 'docRule', is: [true] }] },
      R('frameW', '真人窗黑框粗细（占画面高）', 'look', 0, 0.01, 0.0005, 0.003),
      { ...T('tagText', '卡片位真人窗标签', '陈述人'), when: has('cards') },
      { ...T('exhibit', '素材标签（# = 第几张素材）', '证据 #'), when: has('mat') },
      { ...T('tagA', '并置标签·素材窗', '甲'), when: has('pair') },
      { ...T('tagB', '并置标签·真人窗', '乙'), when: has('pair') },
      { ...T('headLabel', '红头上方小字（# = 章节号写成中文数字）', '第 # 部 分'), when: has('title') },
      { ...C('headColor', '章节红头字颜色', '#C8102E'), when: has('title') },
      { ...sec(R('headSec', '章节红头入场时长', 'anim', 0.1, 0.8, 0.01, 0.3)), when: has('title') }
    ]
  if (s === 's5')
    return [
      T('chapters', '各章节名（| 分隔，里面的四位年份排进刻度尺）', ''),
      B('ruler', '左侧年份刻度尺', 'look', true),
      { ...C('rulerColor', '刻度颜色', '#1B1B1B'), when: [{ key: 'ruler', is: [true] }] },
      {
        ...C('rulerHi', '当前年份颜色', '#4B5B3C'),
        when: [
          { key: 'ruler', is: [true] },
          { key: 'chapters', not: [''] }
        ]
      },
      C('labelColor', '素材照片白边和口述标签色', '#F4EFE2'),
      R('fiber', '纸纤维', 'look', 0, 1, 0.01, 0.5),
      R('frameW', '真人窗细框粗细（占画面高）', 'look', 0, 0.01, 0.0005, 0.0025),
      { ...sec(R('yearSec', '年份滚码时长（刻度尺滚动也用它）', 'anim', 0.2, 2, 0.01, 0.9)), when: has('title') },
      { ...C('yearColor', '章节大年份颜色', '#1B1B1B'), when: has('title') },
      { ...T('tagText', '卡片位真人窗标签', '口述'), when: has('cards') },
      { ...T('fig', '素材编号（# = 第几张）', '图 #'), when: has('mat') }
    ]
  if (s !== 's4') return []
  return [
    R('gutter', '中缝阴影', 'look', 0, 0.15, 0.001, 0.07),
    T('section', '章节页上方的栏目名', '专题'),
    C('sectionColor', '栏目红条颜色（空 = 跟强调色）', ''),
    T('credit', '图片署名（右页图片右下角，空 = 不画）', '摄影 / 本期主讲'),
    { ...R('creditSize', '署名字号（占画面高）', 'look', 0.008, 0.03, 0.0005, 0.013), when: [{ key: 'credit', not: [''] }] },
    { ...T('masthead', '封面刊头字', 'FEATURE'), when: has('cover') },
    { ...C('mastColor', '刊头颜色', '#F1ECE2'), when: has('cover') },
    { ...sec(R('pageSec', '章节数字推出时长', 'anim', 0.1, 1, 0.01, 0.32)), when: has('title') }
  ]
}

export const EB2_DECK_ASSETS: Eb2EffectDef[] = (Object.keys(IDS) as Eb2DeckStyle[]).map((s) => ({
  id: IDS[s],
  name: DEF[s].name,
  category: 'eb2' as const,
  durationFrames: 300,
  params: s === 's1' ? [...POSTER_PARAMS, ...[...sharedParams(s), ...ownParams(s)].map(def =>
    ['paper','ink','accent','grain','morphSec','matPush'].includes(def.key) || /^img\d*$/.test(def.key) ? def :
      { ...def, when: [...(def.when ?? []), { key: 'posterMode', not: [true] }] }
  )] : [...sharedParams(s), ...ownParams(s)]
})).concat(KIT_EFFECTS.filter((k) => k.category === 'eb2') as Eb2EffectDef[])
export const EB2_DECK_IDS: ReadonlySet<string> = new Set([...Object.values(IDS), 'fx-eb2-kit'])

// ── 小工具 ───────────────────────────────────────────────────────────

const colorOf = (v: MotionValues, key: string, def: string): string => str(v, key, def).trim() || def

type FamKey = 'sans' | 'serif' | 'mono' | 'anton' | 'cormorant'
const FAMS = new Map<FamKey, string>()
function famOf(k: FamKey): string {
  let f = FAMS.get(k)
  if (!f) {
    f = fontFamilyOf(k)
    FAMS.set(k, f)
  }
  return f
}
function setF(g: Ctx, px: number, weight: number, fam: FamKey, italic = false): void {
  g.font = `${italic ? 'italic ' : ''}${Math.round(clamp(weight, 100, 900))} ${Math.max(1, Math.round(px))}px ${famOf(fam)}`
}
/** 一行字放进 maxW：先按比例缩（最小 0.55 倍），再截断加省略号。返回字号和文字 */
function fitText(g: Ctx, s: string, px: number, maxW: number, set: (p: number) => void): { px: number; s: string } {
  set(px)
  const w = g.measureText(s).width
  if (w <= maxW) return { px, s }
  const p2 = Math.max(px * 0.55, (px * maxW) / w)
  set(p2)
  return { px: p2, s: ellipsize(g, s, maxW) }
}
const pad2 = (n: number): string => String(n).padStart(2, '0')
/** 「/ 04」总章数：beats 里至少两个章节页、章节号又是不大于总数的数字时才写（不然「02 / 01」读着不对） */
const chapTotal = (c: { num: string; total: number }): string => {
  const n = parseInt(c.num, 10)
  return c.total >= 2 && Number.isFinite(n) && n <= c.total ? pad2(c.total) : ''
}
const shiftBox = (b: Box, dx: number, dy: number): Box => ({ x: b.x + dx, y: b.y + dy, w: b.w, h: b.h })

// ── 纸面（按画幅和纸面参数缓存成一张纹理，颗粒静态） ──────────────────

const TEX = new Map<Eb2DeckStyle, { key: string; cv: HTMLCanvasElement }>()
function paperTexture(s: Eb2DeckStyle, v: MotionValues, W: number, H: number): HTMLCanvasElement | null {
  const d = DEF[s]
  const paper = colorOf(v, 'paper', d.paper)
  const grain = clamp(num(v, 'grain', d.grain), 0, 0.2)
  const rules = s === 's2' && bool(v, 'rules', true)
  const ruleColor = colorOf(v, 'ruleColor', '#E8E3D6')
  const fiber = s === 's5' ? clamp(num(v, 'fiber', 0.5), 0, 2) : 0
  const key = [W, H, paper, grain, rules ? ruleColor : '-', fiber].join('|')
  const hit = TEX.get(s)
  if (hit && hit.key === key && hit.cv.width === W && hit.cv.height === H) return hit.cv
  const cv = hit?.cv ?? mkCanvas(W, H)
  if (!cv) return null
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d', { willReadFrequently: true })
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.fillStyle = paper
  g.fillRect(0, 0, W, H)
  if (rules) {
    const i = Math.min(W, H) * 0.037
    outlineLabel(g, { x: i, y: i, w: W - 2 * i, h: H * 0.77 - i }, ruleColor, i * 0.82, Math.max(1, H * 0.0021))
  }
  if (fiber > 0.005) {
    // s5 纸纤维：确定性的短弯线，一半深一点、一半浅一点
    const n = Math.round(fiber * (W * H) / 2600)
    const lw = Math.max(0.6, H / 1400)
    g.lineCap = 'round'
    for (let i = 0; i < n; i += 1) {
      const x = hashPx(i * 7 + 1) * W
      const y = hashPx(i * 7 + 2) * H
      const len = (0.006 + hashPx(i * 7 + 3) * 0.014) * H
      const a0 = hashPx(i * 7 + 4) * Math.PI * 2
      const bend = (hashPx(i * 7 + 5) - 0.5) * 1.2
      g.strokeStyle = hashPx(i * 7 + 6) < 0.5 ? 'rgba(90,70,40,0.16)' : 'rgba(255,250,235,0.22)'
      g.lineWidth = lw
      g.beginPath()
      g.moveTo(x, y)
      g.quadraticCurveTo(x + Math.cos(a0 + bend) * len * 0.5, y + Math.sin(a0 + bend) * len * 0.5, x + Math.cos(a0) * len, y + Math.sin(a0) * len)
      g.stroke()
    }
  }
  if (grain > 0) {
    try {
      const img = g.getImageData(0, 0, W, H)
      const px = img.data
      const amp = grain * 255
      for (let i = 0, n = 0; i < px.length; i += 4, n += 1) {
        const d0 = (hashPx(n) - 0.5) * 2 * amp
        px[i] = clamp(px[i] + d0, 0, 255)
        px[i + 1] = clamp(px[i + 1] + d0, 0, 255)
        px[i + 2] = clamp(px[i + 2] + d0, 0, 255)
      }
      g.putImageData(img, 0, 0)
    } catch {
      /* 读不了像素就不加颗粒 */
    }
  }
  TEX.set(s, { key, cv })
  return cv
}

// ── 章节 ──────────────────────────────────────────────────────────────

type Chap = { num: string; text: string; sub: string; total: number }

/** 当前章节：号、名字、titleText 小字、beats 里一共几个章节页 */
function chapterInfo(rows: readonly DeckBeat[], t: number, v: MotionValues): Chap {
  const all = rows.filter((r) => r.state === 'title')
  const passed = all.filter((r) => r.t <= t + 1e-6)
  const last = passed[passed.length - 1] ?? null
  let numS = str(v, 'chapter', '01').trim()
  let text = ''
  if (last?.arg) {
    const m = /^(\S+)\s*([\s\S]*)$/.exec(last.arg)
    if (m && /\d/.test(m[1] as string) && (m[1] as string).length <= 6) {
      numS = m[1] as string
      text = (m[2] as string).trim()
    } else text = last.arg
  }
  const extra = str(v, 'titleText', '').trim()
  let sub = ''
  if (!text) text = extra
  else sub = extra
  return { num: numS, text, sub, total: all.length }
}

// ── 窗口 ──────────────────────────────────────────────────────────────

/** s1 线框窗的路径：右上角斜切 cut，其余三个角圆角 r */
function chamferPath(g: Ctx, b: Box, cut: number, r: number): void {
  if (cut <= 0.01) {
    rrPath(g, b, r)
    return
  }
  const c = Math.max(0, Math.min(cut, b.w * 0.5, b.h * 0.5))
  const rr = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  g.beginPath()
  g.moveTo(b.x + rr, b.y)
  g.arcTo(b.x + b.w - c, b.y, b.x + b.w, b.y + c, Math.min(rr, c * 0.48))
  g.arcTo(b.x + b.w, b.y + c, b.x + b.w, b.y + b.h, Math.min(rr, c * 0.48))
  g.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, rr)
  g.arcTo(b.x, b.y + b.h, b.x, b.y, rr)
  g.arcTo(b.x, b.y, b.x + b.w, b.y, rr)
  g.closePath()
}

type Frame1 = { cut: number; r: number; lineW: number; lineC: string; shadow: number; alpha: number; ink: string; H: number }

/** s1 窗口：硬投影（右下错开、不模糊）→ 斜切路径里画内容 → 炭黑线框 */
function frameWin(g: Ctx, b: Box, o: Frame1, paint: () => void): void {
  if (b.w < 2 || b.h < 2 || o.alpha <= 0.003) return
  g.save()
  g.globalAlpha *= c01(o.alpha)
  if (o.shadow > 0.003) {
    g.save()
    g.translate(0.009 * o.H, 0.009 * o.H)
    g.fillStyle = rgba(o.ink, 0.3 * c01(o.shadow))
    chamferPath(g, b, o.cut, o.r)
    g.fill()
    g.restore()
  }
  g.save()
  chamferPath(g, b, o.cut, o.r)
  g.clip()
  paint()
  g.restore()
  if (o.lineW > 0.3) {
    g.strokeStyle = o.lineC
    g.lineWidth = o.lineW
    g.lineJoin = 'miter'
    chamferPath(g, b, o.cut, o.r)
    g.stroke()
  }
  g.restore()
}

/** 实色小标签：(x, y) 左上角，返回宽 */
/** A protected diagram owns its entire rectangle, including titles and axis labels. */
export function diagramLabelSlot(host: Box, W: number, H: number, fs: number): Box | null {
  const left = host.x + host.w / 2 >= W / 2
  const x = left ? W * .09 : host.x + host.w + W * .042
  const right = left ? host.x - W * .042 : W * .91
  const h = 1.75 * fs
  if (right-x < Math.max(W*.25,fs*6) || host.y < H*.65 || host.h < h) return null
  return {x,y:Math.min(H*.914 - h,host.y+(host.h-h)/2),w:right-x,h}
}
function chip(g: Ctx, text: string, x: number, y: number, px: number, o: { bg: string; fg: string; fam?: FamKey; weight?: number; italic?: boolean; track?: number; maxW?: number }): number {
  if (!text) return 0
  const fam = o.fam ?? 'mono'
  const set = (p: number): void => setF(g, p, o.weight ?? 700, fam, o.italic)
  const fit = fitText(g, text, px, Math.max(px, (o.maxW ?? Infinity) - px * 1.2), set)
  spacing(g, fit.px * (o.track ?? 0.06))
  const w = g.measureText(fit.s).width + fit.px * 1.2
  const h = fit.px * 1.75
  g.fillStyle = o.bg
  roundedFill(g, { x, y, w, h }, h * 0.24)
  g.fillStyle = o.fg
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.fillText(fit.s, x + fit.px * 0.6, y + h / 2 + fit.px * 0.04)
  spacing(g, 0)
  return w
}

function drawDocumentBinding(g: Ctx, geo: Eb2DeckGeom, v: MotionValues, W: number, H: number): void {
  const c3 = geo.chrome[3]
  if (!c3 || !bool(v, 'binding', true)) return
  const b = rectPx(c3, W, H)
  const portrait = W / H < 1.25
  const n = parseInt(str(v, 'holes', '3'), 10) || 3
  const bindC = colorOf(v, 'bindColor', '#C8102E')
  const size = Math.min(H * 0.012, (portrait ? b.h : b.w) * 0.23)
  for (let i = 0; i < n; i += 1) {
    const f = (i + 0.5) / n
    const x = portrait ? b.x + b.w * (0.2 + 0.6 * f) : b.x + b.w * 0.64
    const y = portrait ? b.y + b.h * 0.58 : b.y + b.h * (0.16 + 0.62 * f)
    outlineLabel(g, { x: x - size, y: y - size, w: size * 2, h: size * 2 }, rgba(bindC, 0.48), size, Math.max(1, size * 0.17))
  }
}

// ── 章节页 ────────────────────────────────────────────────────────────

/** 进 / 出两段：k 入场（0..1）、o 离场（1..0）。离场在下一行前 dur 秒开始 */
function slabK(age: number, t: number, next: number, dur: number): { kin: number; kout: number } {
  return { kin: easeOutQuart(age / Math.max(0.01, dur)), kout: Number.isFinite(next) ? c01((next - t) / Math.max(0.01, dur)) : 1 }
}

/** s1：橙色板从左边推进来（真人在左时从右边），板上 Anton 巨号 + 粗斜体章节名；下一行之前退回去 */
function s1Slab(g: Ctx, slab: Box, fromRight: boolean, chap: Chap, v: MotionValues, pal: Pal, W: number, H: number, kin: number, kout: number): void {
  const off = (1 - kin) * slab.w + (1 - easeOutQuart(kout)) * slab.w
  if (off >= slab.w - 0.5) return
  g.save()
  g.translate(fromRight ? off : -off, 0)
  g.fillStyle = colorOf(v, 'slabColor', '#FF5A1F')
  roundedFill(g, slab, Math.min(W, H) * 0.024)
  const x = slab.x + 0.045 * W
  const maxW = slab.w - 0.09 * W
  setF(g, 0.018 * H, 600, 'mono')
  spacing(g, 0.018 * H * 0.16)
  g.fillStyle = pal.ink
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  // 竖屏的板只有一条（排版区那么高）：位置按板高排，字号也跟板高收
  const sh = slab.h
  const fs = Math.min(1, sh / (0.8 * H))
  g.fillText(`CHAPTER ${chap.num}${chapTotal(chap) ? ` / ${chapTotal(chap)}` : ''}`, x, slab.y + sh * 0.19)
  spacing(g, 0)
  outlineLabel(g, { x: x - 0.014 * H, y: slab.y + sh * 0.088, w: maxW, h: sh * 0.86 }, rgba(pal.ink, 0.37), H * 0.023, Math.max(1, H * 0.0017))
  const big = fitText(g, chap.num, 0.42 * H * fs, maxW, (p) => setF(g, p, 400, 'anton'))
  g.fillText(big.s, x - 0.004 * H, slab.y + sh * 0.72)
  if (chap.text) {
    const nm = fitText(g, chap.text, 0.07 * H * fs, maxW, (p) => setF(g, p, 900, 'sans', true))
    g.fillText(nm.s, x, slab.y + sh * 0.85)
  }
  if (chap.sub) {
    const sb = fitText(g, chap.sub, 0.024 * H * Math.max(0.6, fs), maxW, (p) => setF(g, p, 600, 'mono'))
    g.fillText(sb.s, x, slab.y + sh * 0.93)
  }
  g.restore()
}

/** s2：钴蓝整版从上往下盖下来，停住，再继续往下抽走（只在版面里动，不进字幕带） */
function s2Cover(g: Ctx, slab: Box, chap: Chap, v: MotionValues, W: number, H: number, kin: number, kout: number): void {
  const dy = kin < 1 ? -(1 - kin) * slab.h : (1 - smooth(kout)) * slab.h
  if (Math.abs(dy) >= slab.h - 0.5) return
  g.save()
  g.beginPath()
  g.rect(slab.x, slab.y, slab.w, slab.h)
  g.clip()
  g.translate(0, dy)
  g.fillStyle = colorOf(v, 'coverColor', '#1F3FBF')
  roundedFill(g, slab, Math.min(W, H) * 0.024)
  const numC = colorOf(v, 'numColor', '#FFE14D')
  const x = slab.x + 0.06 * W
  const maxW = slab.w - 0.12 * W
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  setF(g, 0.02 * H, 500, 'mono')
  spacing(g, 0.02 * H * 0.18)
  g.fillStyle = numC
  g.fillText(`CHAPTER ${chap.num}${chapTotal(chap) ? ` / ${chapTotal(chap)}` : ''}`, x, slab.y + slab.h * 0.2)
  spacing(g, 0)
  const big = fitText(g, chap.num, 0.36 * H, maxW, (p) => setF(g, p, 400, 'anton'))
  g.fillText(big.s, x - 0.004 * H, slab.y + slab.h * 0.62)
  g.fillStyle = '#FFFFFF'
  if (chap.text) {
    const nm = fitText(g, chap.text, 0.08 * H, maxW, (p) => setF(g, p, 900, 'sans', true))
    g.fillText(nm.s, x, slab.y + slab.h * 0.78)
  }
  if (chap.sub) {
    const sb = fitText(g, chap.sub, 0.026 * H, maxW, (p) => setF(g, p, 700, 'sans'))
    g.fillText(sb.s, x, slab.y + slab.h * 0.86)
  }
  g.restore()
}

/** s4：左页推出栏目开篇——栏目字、巨号宋体章节数字（栏目红，0.9 透明度）、章节名，逐行从遮罩下面推上来 */
function s4Page(g: Ctx, col: Box, chap: Chap, v: MotionValues, pal: Pal, H: number, age: number, out: number): void {
  if (out <= 0.003) return
  // The chapter, including the subtitle, occupies .66 of its design height.
  H = Math.min(H, col.h / .68)
  const dur = clamp(num(v, 'pageSec', 0.32), 0.05, 2)
  const step = (i: number): number => easeOutQuart((age - i * dur * 0.3) / dur)
  g.save()
  g.globalAlpha *= out
  const line = (i: number, y: number, h: number, draw: () => void): void => {
    const k = step(i)
    if (k <= 0) return
    g.save()
    g.beginPath()
    g.rect(col.x - h, y - h, col.w + h * 2, h * 1.25)
    g.clip()
    g.translate(0, (1 - k) * h)
    draw()
    g.restore()
  }
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  const section = str(v, 'section', '专题').trim()
  const y1 = col.y + 0.03 * H
  line(0, y1, 0.03 * H, () => {
    setF(g, 0.016 * H, 500, 'mono')
    spacing(g, 0.016 * H * 0.2)
    g.fillStyle = colorOf(v, 'sectionColor', pal.accent)
    g.fillText(`${section}${section ? ' · ' : ''}CHAPTER`, col.x, y1)
    spacing(g, 0)
  })
  const y2 = col.y + 0.06 * H + 0.4 * H
  line(1, y2, 0.45 * H, () => {
    const big = fitText(g, chap.num, 0.45 * H, col.w, (p) => setF(g, p, 900, 'serif'))
    g.globalAlpha *= 0.9
    g.fillStyle = pal.accent
    g.fillText(big.s, col.x - 0.006 * H, y2)
  })
  let y = y2 + 0.1 * H
  if (chap.text) {
    const yy = y
    line(2, yy, 0.07 * H, () => {
      const nm = fitText(g, chap.text, 0.06 * H, col.w, (p) => setF(g, p, 900, 'serif'))
      g.fillStyle = pal.ink
      g.fillText(nm.s, col.x, yy)
    })
    y += 0.06 * H
  }
  if (chap.sub) {
    const yy = y
    line(3, yy, 0.04 * H, () => {
      const sb = fitText(g, chap.sub, 0.028 * H, col.w, (p) => setF(g, p, 500, 'cormorant', true))
      g.fillStyle = pal.ink2
      g.fillText(sb.s, col.x, yy)
    })
  }
  g.restore()
}

/** 1–99 的中文数字（不是数字就原样） */
function cnNumber(s: string): string {
  const n = parseInt(s, 10)
  if (!Number.isFinite(n) || n < 1 || n > 99) return s
  const D = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']
  if (n < 10) return D[n] as string
  const tens = Math.floor(n / 10)
  return `${tens === 1 ? '' : D[tens]}十${D[n % 10]}`
}

/** s3 红头：上方等宽「第 二 部 分」、宋体 900 红色章节名，下面红色粗细双线从中间往两边画开（headSec） */
function s3Head(g: Ctx, col: Box, chap: Chap, v: MotionValues, pal: Pal, H: number, age: number, out: number): void {
  if (out <= 0.003 || age <= 0) return
  const dur = clamp(num(v, 'headSec', 0.3), 0.05, 2)
  const k = easeOutQuart(age / dur)
  const headC = colorOf(v, 'headColor', '#C8102E')
  g.save()
  g.globalAlpha *= out
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  const cx = col.x + col.w / 2
  const y1 = col.y + col.h * 0.26
  const label = str(v, 'headLabel', '第 # 部 分').trim().replace(/#/g, cnNumber(chap.num))
  if (label) {
    const f = fitText(g, label, 0.022 * H, col.w, (p) => setF(g, p, 500, 'mono'))
    spacing(g, f.px * 0.3)
    g.globalAlpha *= c01(k * 1.5)
    g.fillStyle = pal.ink2
    g.fillText(f.s, cx, y1)
    spacing(g, 0)
  }
  const name = chap.text || chap.num
  const nm = fitText(g, name, 0.09 * H, col.w, (p) => setF(g, p, 900, 'serif'))
  const y2 = y1 + 0.03 * H + nm.px
  g.fillStyle = headC
  g.fillText(nm.s, cx, y2 + (1 - k) * 0.02 * H)
  const ry = y2 + nm.px * 0.35
  g.save()
  g.globalAlpha *= k
  outlineLabel(g, {
    x: col.x - H * 0.009, y: y1 - H * 0.046, w: col.w + H * 0.018,
    h: Math.min(col.y + col.h, ry + H * (chap.sub ? 0.09 : 0.015)) - y1 + H * 0.046
  },
    headC, H * 0.024, H * 0.0022)
  g.restore()
  if (chap.sub) {
    const sb = fitText(g, chap.sub, 0.026 * H, col.w, (p) => setF(g, p, 700, 'sans'))
    g.fillStyle = pal.ink
    g.fillText(sb.s, cx, ry + 0.06 * H)
  }
  g.restore()
}

/** s5：章节名里的四位年份（没有就 null） */
const yearOf = (s: string): string | null => /(\d{4})/.exec(s)?.[1] ?? null
/** 刻度尺节点标签：四位年份，没有年份取前 4 个字 */
const nodeLabel = (s: string): string => yearOf(s) ?? Array.from(s.trim()).slice(0, 4).join('')
/** title 行的号和章节名（同 chapterInfo 的读法） */
function titleArg(arg: string, chapter: string): { num: string; text: string } {
  const m = /^(\S+)\s*([\s\S]*)$/.exec(arg.trim())
  if (m && /\d/.test(m[1] as string) && (m[1] as string).length <= 6 && !/^\d{4}$/.test(m[1] as string)) return { num: m[1] as string, text: (m[2] as string).trim() }
  return { num: chapter, text: arg.trim() }
}
/** 章节名在刻度尺节点里的位置：全等 → 包含 → 同一年份 → 段内序号 */
function nodeIndex(nodes: string[], text: string, fallback: number): number {
  const s = text.trim()
  if (s) {
    let i = nodes.indexOf(s)
    if (i < 0) i = nodes.findIndex((n) => n.includes(s) || s.includes(n))
    const y = yearOf(s)
    if (i < 0 && y) i = nodes.findIndex((n) => yearOf(n) === y)
    if (i >= 0) return i
  }
  return clamp(fallback, 0, Math.max(0, nodes.length - 1))
}
/** 年份 / 章节号的滚动值：这一章和上一章（没有上一章就从这一年 −1 开始） */
function rollValues(rows: readonly DeckBeat[], t: number, v: MotionValues): { from: string; to: string; rest: string } {
  const chapter = str(v, 'chapter', '01').trim()
  const passed = rows.filter((r) => r.state === 'title' && r.t <= t + 1e-6)
  const cur = passed.length ? titleArg(passed[passed.length - 1]!.arg, chapter) : { num: chapter, text: '' }
  const text = cur.text || str(v, 'titleText', '').trim()
  const yr = yearOf(text)
  const to = yr ?? cur.num
  const rest = yr ? text.replace(/\d{4}\s*年?/, '').trim() : text
  const prevRow = passed.length >= 2 ? passed[passed.length - 2]! : null
  let from = ''
  if (prevRow) {
    const p = titleArg(prevRow.arg, chapter)
    from = yr ? (yearOf(p.text) ?? '') : p.num
  }
  if (!/^\d+$/.test(from) || from.length !== to.length) {
    const n = parseInt(to, 10)
    from = Number.isFinite(n) && /^\d+$/.test(to) ? String(Math.max(0, n - 1)).padStart(to.length, '0') : to
  }
  return { from, to, rest }
}

/** 老虎机滚码：每一位从 from 往上滚到 to，从左往右依次落定（Anton） */
function rollDigits(g: Ctx, from: string, to: string, x: number, yBase: number, px: number, age: number, dur: number): void {
  const chars = Array.from(to)
  const fr = Array.from(from.padStart(chars.length, '0').slice(-chars.length))
  const n = chars.length
  const dw = g.measureText('0').width
  let cx = x
  chars.forEach((ch, i) => {
    const w = /\d/.test(ch) ? dw : g.measureText(ch).width
    const a = fr[i] ?? ch
    if (!/\d/.test(ch) || !/\d/.test(a)) {
      g.fillText(ch, cx, yBase)
      cx += w
      return
    }
    const d0 = Number(a)
    const steps = (Number(ch) - d0 + 10) % 10
    const stg = n > 1 ? (dur * 0.35) / (n - 1) : 0
    const k = easeOutQuart((age - i * stg) / Math.max(0.05, dur * 0.65))
    const p = steps * k
    const b0 = Math.floor(p + 1e-6)
    const frac = p - b0
    const step = px * 1.1
    g.save()
    g.beginPath()
    g.rect(cx - 1, yBase - px * 0.98, w + 2, px * 1.12)
    g.clip()
    g.fillText(String((d0 + b0) % 10), cx, yBase - frac * step)
    if (frac > 0.001) g.fillText(String((d0 + b0 + 1) % 10), cx, yBase - frac * step + step)
    g.restore()
    cx += w
  })
}

/** s5 章节页：Anton 巨大年份（或章节号）竖向滚码落定 + 思源黑体 900 章节名余下的字 + 军绿粗线 */
function s5Year(g: Ctx, col: Box, roll: { from: string; to: string; rest: string }, chap: Chap, v: MotionValues, pal: Pal, W: number, H: number, age: number, out: number): void {
  if (out <= 0.003 || age <= 0) return
  // Reserve room for the rolled number, title, and optional byline inside the panel.
  H = Math.min(H, col.h / (chap.sub ? .58 : .49))
  const dur = clamp(num(v, 'yearSec', 0.9), 0.1, 4)
  g.save()
  g.globalAlpha *= out * c01(age / 0.12)
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  const big = fitText(g, roll.to, 0.3 * H, col.w, (p) => setF(g, p, 400, 'anton'))
  const yb = col.y + col.h * 0.08 + big.px
  g.fillStyle = colorOf(v, 'yearColor', '#1B1B1B')
  rollDigits(g, roll.from, roll.to, col.x, yb, big.px, age, dur)
  let y = yb + 0.02 * H
  if (roll.rest) {
    const nm = fitText(g, roll.rest, 0.065 * H, col.w, (p) => setF(g, p, 900, 'sans'))
    const k = easeOutQuart((age - dur * 0.6) / 0.3)
    g.globalAlpha *= c01(k * 1.2)
    g.fillStyle = pal.ink
    g.fillText(nm.s, col.x, y + nm.px + (1 - k) * 0.015 * H)
    y += nm.px * 1.35
  }
  outlineLabel(g, { x: col.x - H * 0.013, y: col.y, w: col.w + H * 0.02, h: Math.min(col.h, y - col.y + H * (chap.sub ? 0.09 : 0.018)) }, rgba(pal.accent, 0.60), Math.min(W, H) * 0.026, H * 0.002)
  if (chap.sub) {
    const sb = fitText(g, chap.sub, 0.024 * H, col.w, (p) => setF(g, p, 500, 'mono'))
    g.fillStyle = pal.ink2
    g.fillText(sb.s, col.x, y + 0.07 * H)
  }
  g.restore()
}

/** s5 左侧年份刻度尺：竖线 + 每 0.012H 一个小刻度（每 5 个一个大刻度），chapters 的每项一个节点；当前节点亮成军绿 */
function s5Ruler(g: Ctx, rect: Rect, rows: readonly DeckBeat[], t: number, v: MotionValues, pal: Pal, W: number, H: number): void {
  const b = rectPx(rect, W, H)
  const color = colorOf(v, 'rulerColor', '#1B1B1B')
  const hi = colorOf(v, 'rulerHi', '#4B5B3C')
  const nodes = str(v, 'chapters', '')
    .split('|')
    .map((x) => x.trim())
    .filter(Boolean)
  const chapter = str(v, 'chapter', '01').trim()
  const passed = rows.filter((r) => r.state === 'title' && r.t <= t + 1e-6)
  const idxOf = (k: number): number => (k < 0 ? 0 : nodeIndex(nodes, titleArg(passed[k]!.arg, chapter).text, k))
  const cur = passed.length ? idxOf(passed.length - 1) : 0
  const prev = passed.length >= 2 ? idxOf(passed.length - 2) : cur
  const dur = clamp(num(v, 'yearSec', 0.9), 0.1, 4)
  const age = passed.length ? t - passed[passed.length - 1]!.t : 99
  const pos = prev + (cur - prev) * easeInOutQuartLocal(age / dur)
  const step = 0.012 * H
  const gap = step * 15
  const yc = 0.45 * H
  const lw = Math.max(1, H / 1080)
  const lx = b.x + b.w * 0.18
  g.save()
  g.beginPath()
  g.rect(b.x, b.y, b.w, b.h)
  g.clip()
  g.fillStyle = color
  g.fillRect(lx, b.y, lw * 1.5, b.h)
  const y0 = yc - pos * gap
  const j0 = Math.floor((b.y - y0) / step) - 1
  const j1 = Math.ceil((b.y + b.h - y0) / step) + 1
  for (let j = j0; j <= j1; j += 1) {
    const y = y0 + j * step
    const big = j % 5 === 0
    g.globalAlpha = big ? 0.85 : 0.5
    g.fillRect(lx, y, (big ? 0.016 : 0.008) * W, lw)
  }
  g.globalAlpha = 1
  const fs = 0.016 * H
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  nodes.forEach((n, i) => {
    const y = yc + (i - pos) * gap
    if (y < b.y - fs || y > b.y + b.h + fs) return
    const on = i === cur
    setF(g, fs, on ? 700 : 500, 'mono')
    g.fillStyle = on ? hi : rgba(color, 0.7)
    if (on) g.fillRect(lx - step * 0.45, y - step * 0.45, step * 0.9 + lw * 1.5, step * 0.9)
    g.fillText(ellipsize(g, nodeLabel(n), b.x + b.w - (lx + 0.02 * W)), lx + 0.02 * W, y)
  })
  g.restore()
  void pal
}
const easeInOutQuartLocal = (x: number): number => {
  const k = c01(x)
  return k < 0.5 ? 8 * k * k * k * k : 1 - Math.pow(-2 * k + 2, 4) / 2
}

// ── 画法 ──────────────────────────────────────────────────────────────

type Lift = { dx: number; dy: number; a: number }

function paintBauhaus(g: Ctx, v: MotionValues, pal: Pal, W: number, H: number, t: number, morph: number): void {
  const radius = H * 0.075 * clamp(num(v, 'shapeSize', 1), 0.5, 1.4)
  const slide = (1 - smooth(t / morph)) * radius
  g.fillStyle = pal.accent
  g.beginPath()
  g.arc(radius * 0.12 - slide, H * 0.29, radius, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = colorOf(v, 'shapeColor', '#EDBE39')
  g.fillRect(W - radius * 0.48 + slide, H * 0.43, radius * 0.72, radius * 0.72)
  g.fillStyle = colorOf(v, 'ruleColor', '#1B4D9B')
  g.beginPath()
  g.moveTo(0, H * 0.72)
  g.lineTo(radius * 0.88, H * 0.72)
  g.lineTo(0, H * 0.62)
  g.closePath()
  g.fill()
}

function paintQuoteTape(g: Ctx, v: MotionValues, pal: Pal, W: number, H: number, t: number): void {
  const message = str(v, 'ticker', '行情观察  /  本期数据见讲解').trim()
  if (!message) return
  const y = H * 0.949
  const h = H * 0.031
  setF(g, h * 0.54, 600, 'mono')
  const chunk = message + '     /     '
  const stride = Math.max(H * 0.42, g.measureText(chunk).width)
  const offset = (t * W * clamp(num(v, 'tickerSpeed', 0.085), 0.02, 0.28)) % stride
  g.save()
  g.beginPath()
  rrPath(g, { x: W * 0.06, y, w: W * 0.88, h }, h / 2)
  g.clip()
  outlineLabel(g, { x: W * 0.06, y, w: W * 0.88, h }, rgba(pal.accent, 0.52), h / 2, h * 0.07)
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  g.fillStyle = colorOf(v, 'tickerColor', '#FFB000')
  for (let x = W * 0.06 - offset; x < W * 0.94; x += stride) g.fillText(chunk, x, y + h / 2)
  g.restore()
}

function mixHostOpacity(from: DeckState, to: DeckState, progress: number, hide: (state: DeckState) => boolean): number {
  return (hide(from) ? 0 : 1 - progress) + (hide(to) ? 0 : progress)
}

function makePainter(s: Eb2DeckStyle): Eb3Painter {
  return (work, ctx, box, item, v, tools) => {
    const { W, H } = frameOf(work)
    if (W < 8 || H < 8) return
    if (s === 's1' && bool(v, 'posterMode', false)) return paintIndustrialPoster(work,ctx,box,item,v,tools)
    const d = DEF[s]
    const t = timeOf(item)
    const dur = Math.max(0.5, item.duration ?? 10)
    const rows = parseDeckBeats(str(v, 'beats', ''))
    const morph = clamp(num(v, 'morphSec', d.morphSec), 0.05, 3)
    const st = deckStateAt(rows, t, morph)
    const windows=str(v,'infoWindows','').trim()
    let panelPresence=windows?0:1
    if(windows && windows!=='off'){
      for (const run of windows.split('|')){
        const [a,b]=run.trim().split(/\s+/).map(Number)
        if(!(b>a)) continue
        const lag = (s === 's15' || s === 's16') ? 0.16 : s === 's17' ? 0.12 : 0.015
        const fade=Math.min((b-a)/3,.16)
        panelPresence=Math.max(panelPresence,smooth(clamp(Math.min(t-a-lag,b-t-.06)/fade,0,1)))
      }
    }
    // A chapter title waits for the host move. Use its real local easing,
    // including custom morph durations, so a blank plate cannot lead the type.
    const chapterReveal = st.to === 'title' ? smooth((st.age - morph * 0.72) / morph) : 0
    if (st.to === 'title' && windows && saasDeck(s)) {
      panelPresence = Math.min(panelPresence, chapterReveal)
    }
    // 让位：画面原样透过，给整屏换版式的零件
    if (st.to === 'x') return
    const snap = tools.snapshot('eb2deck', work)
    if (!snap) return
    const content = hostContent(snap, item.clipId)
    const focus = hostFocus(item.face, content, box)
    const aspect = W / H
    const ease = str(v, 'ease', DEFAULT_EASE[s])
    const over = clamp(num(v, 'backAmt', 0.04), 0, 0.3)
    const left = str(v, 'hostSide', 'right') === 'left'
    const gopts: Eb2LerpOpts = {
      hostSide: left ? 'left' : 'right',
      editorial: bool(v, 'editorial', false),
      hostScale: num(v, 'hostScale', 1),
      closeInset: num(v, 'closeInset', CLOSE_INSET[s]),
      block: s === 's2' && bool(v, 'block', true),
      blockDX: num(v, 'blockDX', 0.015),
      blockDY: num(v, 'blockDY', 0.02),
      ease,
      backAmt: over
    }
    const edition = (gopts.editorial || s === 's10' || s === 's13' || saasDeck(s)) ? editorialDesign(`fx-eb2-${s}`) : undefined
    let geo = eb2DeckLerp(s, st.from, st.to, st.k, aspect, gopts)
    // A cold seek can enter the layout morph after the source clip ends.
    // During playback pictAt holds the outgoing frame. With no frame at all,
    // use the real presenter layout, not a labelled empty material rectangle.
    const pick = geo.mat ? pickMaterial(v, t) : null
    const pict = pick ? pictAt(tools, pick.path) : null
    const automatic = geo.mat && !pict && rows.some(row => /^(safe|live)~/.test(row.arg ?? ''))
    if (geo.mat && !pict && automatic && (pick || st.from==='mat' || st.from==='pair')) {
      const fallback = st.to==='mat'||st.to==='pair' ? 'wide' : st.to
      geo = eb2DeckLerp(s, fallback, fallback, 1, aspect, gopts)
    }
    const pal: Pal = { paper: colorOf(v, 'paper', d.paper), ink: colorOf(v, 'ink', d.ink), ink2: colorOf(v, 'ink2', d.ink2), accent: colorOf(v, 'accent', d.accent) }
    const px = (r: Rect): Box => rectPx(r, W, H)

    // 开场：纸面先在，真人窗晚 25% 入场（侧滑 / 升起 / 淡入），装饰前半段淡入
    const openSec = clamp(num(v, 'openSec', d.openSec), 0, 5)
    const openStyle = str(v, 'openStyle', s === 's1' ? 'slide' : 'rise')
    const openK = (tt: number): number => (openSec > 0.01 && openStyle !== 'none' ? c01(tt / openSec) : 1)
    const liftAt = (tt: number): Lift => {
      const k = openK(tt)
      const e = k >= 1 ? 1 : deckEase(ease, (k - 0.25) / 0.75, over)
      return {
        dx: openStyle === 'slide' ? (1 - e) * 0.06 * W * (left ? -1 : 1) : 0,
        dy: openStyle === 'rise' ? (1 - e) * 0.03 * H : 0,
        a: k >= 1 ? 1 : c01(e)
      }
    }
    const lift = liftAt(t)
    const kOpen = openK(t)
    const chromeA = kOpen >= 1 ? 1 : smooth(kOpen / 0.5)

    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    const ink = s === 's3' && bool(v, 'docRule', true) ? colorOf(v, 'ruleColor', '#C8102E') : pal.ink
    const page = roundedPage(ctx, v, W, H, pal.paper, ink)
    const tex = paperTexture(s, v, W, H)
    if (tex) ctx.drawImage(tex, 0, 0, W, H)
    else {
      ctx.fillStyle = pal.paper
      ctx.fillRect(0, 0, W, H)
    }
    if (saasDeck(s)) {
      const light = lightSaas(s)
      const wash = clamp(num(v, 'wash', light ? 0.16 : 0.36), 0, 1)
      const washColor = colorOf(v, 'washColor', (reelDeck(s) || referenceDeck(s)) ? d.accent : light ? '#87ADFF' : '#654BC7')
      const glowX = W * (left ? 0.68 : 0.32)
      const gradient = light
        || s === 's18' ? ctx.createLinearGradient(W, 0, 0, H)
        : ctx.createRadialGradient(glowX, H * 0.28, 0, glowX, H * 0.28, Math.max(W, H) * 0.66)
      gradient.addColorStop(0, rgba(washColor, wash))
      gradient.addColorStop(1, rgba(washColor, 0))
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, W, H)
      if (s === 's18') {
        const opacity = clamp(num(v, 'ribbonOpacity', 0.28), 0, 0.85)
        const speed = clamp(num(v, 'ribbonSpeed', 0.12), 0, 0.35)
        const band = W * 0.28
        const sweep = (t * speed * W) % band
        for (let i = -4; i < 5; i += 1) {
          const x = i * band + sweep
          const shade = ctx.createLinearGradient(x, 0, x + band, 0)
          shade.addColorStop(0, rgba(washColor, 0))
          shade.addColorStop(0.85, rgba(washColor, opacity))
          shade.addColorStop(1, rgba(washColor, 0))
          ctx.fillStyle = shade
          ctx.save()
          ctx.transform(1, 0, 0.65 * W / H, 1, 0, 0)
          ctx.fillRect(x, 0, band, H)
          ctx.restore()
        }
      }
      const info = geo.column ?? geo.cards ?? geo.caption
      if (info) {
        const opacity = clamp(num(v, 'panelOpacity', light ? 0.85 : 0.15), 0, 1)
        const panelColor = colorOf(v, 'panelColor', reelDeck(s) && !light ? d.accent : light ? '#FFFFFF' : '#6474BA')
        ctx.fillStyle = rgba(panelColor, opacity * chromeA * panelPresence)
        roundedFill(ctx, px(info), page.radius)
      }
    }
    if (framedDeck(s)) {
      ctx.save()
      ctx.globalAlpha *= ((s==='s7'||s==='s9')?panelPresence:1) * clamp(num(v, 'gridInk', s === 's6' ? 0.19 : s === 's8' ? 0.62 : 0.14), 0, 1)
      ctx.strokeStyle = pal.ink
      ctx.lineWidth = H * 0.0016
      ctx.beginPath()
      if (s === 's6') {
        const pitch = { x: W * 0.04, y: H * 0.105, w: W * 0.92, h: H * 0.68 }
        roundedStroke(ctx, pitch, page.radius * 0.65)
        ctx.beginPath()
        ctx.moveTo(W * 0.5, pitch.y)
        ctx.lineTo(W * 0.5, pitch.y + pitch.h)
        ctx.moveTo(W * 0.5 + H * 0.105, H * 0.445)
        ctx.arc(W * 0.5, H * 0.445, H * 0.105, 0, Math.PI * 2)
        ctx.stroke()
      } else if (s === 's8') {
        if (edition === 'bauhaus') {
          bauhausGrid(ctx, W, H, geo.host, { red: pal.accent, blue: colorOf(v, 'ruleColor', '#1B4D9B'), yellow: colorOf(v, 'shapeColor', '#EDBE39') },
            clamp(num(v, 'shapeSize', 1), 0.5, 1.4), smooth(t / morph), page.radius * 0.61)
        } else paintBauhaus(ctx, v, pal, W, H, t, morph)
      } else {
        const bounds = geo.column ?? geo.cards ?? geo.mat ?? geo.host
        if (bounds) {
          const chart = px(bounds)
          roundedStroke(ctx, chart, page.radius * 0.73)
          if (s === 's9') {
            rrPath(ctx, chart, page.radius * 0.73)
            ctx.clip()
            const divisions = Math.round(clamp(num(v, 'gridRows', 7), 3, 14))
            ctx.beginPath()
            for (let i = 1; i < divisions; i += 1) {
              const y = chart.y + chart.h * i / divisions
              ctx.moveTo(chart.x, y)
              ctx.lineTo(chart.x + chart.w, y)
            }
            ctx.stroke()
          }
        }
      }
      ctx.restore()
    }
    const chap = chapterInfo(rows, t, v)
    if (s === 's3') {
      ctx.save()
      ctx.globalAlpha *= chromeA
      drawDocumentBinding(ctx, geo, v, W, H)
      ctx.restore()
    }
    if (s === 's5' && bool(v, 'ruler', true) && geo.chrome[2] && !(W / H < 1.25)) {
      ctx.save()
      ctx.globalAlpha *= chromeA
      s5Ruler(ctx, geo.chrome[2], rows, t, v, pal, W, H)
      ctx.restore()
    }
    if (st.to === 'blank' || !geo.host) {
      page.finish()
      ctx.restore()
      return
    }

    const zoom = clamp(num(v, 'hostZoom', 1), 1, 3)
    const faceAt = clamp(num(v, 'faceFrac', 0.4), 0.05, 0.95)
    const radius = page.radius * 0.53 + clamp(num(v, 'radius', d.radius), 0, 0.2) * H
    const shadow = clamp(num(v, 'shadow', d.shadow), 0, 1)
    const warm = clamp(num(v, 'warm', d.warm), -1, 1)

    // 素材：起点 ≤ 当前时刻的最后一张，在这一段里慢推
    const figN = pad2((pick?.index ?? 0) + 1)
    const beatT = st.beat?.t ?? 0
    const span = Math.max(1, Math.min(Number.isFinite(st.next) ? st.next - beatT : dur - beatT, 12))
    const zMat = 1 + clamp(num(v, 'matPush', 0.03), 0, 0.5) * smooth(st.age / span)
    const beatArg=st.beat?.arg??''
    const protectedFrame=beatArg==='safe'||beatArg==='solo-safe'||beatArg.startsWith('safe~')
    const fit = protectedFrame?'contain':str(v, 'matFit', 'cover')
    const matShade = clamp(num(v, 'matShade', d.matShade), 0, 1)
    const out = Number.isFinite(st.next) ? c01((st.next - t) / 0.3) : 1
    const capA = (st.to === 'mat' || st.to === 'pair' ? c01((st.age - morph * 0.6) / 0.3) : 0) * out * lift.a
    const captionScale = clamp(num(v, 'captionScale', 1), .8, 1.85)
    let caption = str(v, 'caption', '').trim()
    if(!caption && /^(safe|live)~/.test(beatArg)){
      try { caption=decodeURIComponent(beatArg.slice(5)) } catch { /* tolerate a hand-edited beat */ }
    }
    const parts = caption.split('/').map((x) => x.trim())

    if (s === 's13' && st.to === 'mat' && (st.beat?.arg === 'solo'||st.beat?.arg==='solo-safe') && pict) {
      const b = px([0.046, 0.05, 0.954, eb2DeckBand(s, aspect) - 0.025])
      frameWin(ctx, b, { cut: 0, r: radius, lineW: H * 0.0025, lineC: pal.accent, shadow, alpha: 1, ink: pal.ink, H }, () => {
        matContent(ctx, pict, b, fit, zMat, pal, H)
      })
      page.finish()
      ctx.restore()
      return
    }
    const hb = shiftBox(px(geo.host), lift.dx, lift.dy)
    const materialChip = (text:string,x:number,y:number,fs:number,opt:Parameters<typeof chip>[5]):number => {
      if (!protectedFrame || aspect >= 1 || st.to !== 'mat') return chip(ctx,text,x,y,fs,opt)
      const slot = diagramLabelSlot(hb,W,H,fs)
      // Wait for the host to enter the portrait inset. Never flash over the diagram.
      return slot ? chip(ctx,text,slot.x,slot.y,fs,{...opt,maxW:slot.w}) : 0
    }
    const paintHost = (b: Box, r: number): void => {
      drawHost(ctx, snap, content, b, deckFocus(content, b, focus, zoom, faceAt), { zoom, radius: r })
      warmOver(ctx, b, r, warm)
    }
    /** 并置时左边那个窗口配「/」前面那句 */
    const partFor = (b: Box, other: Box): string => (b.x <= other.x ? parts[0] : parts[1]) ?? ''

    if (s === 's1') {
      const f1: Frame1 = {
        cut: clamp(num(v, 'chamfer', 0.045), 0, 0.2) * H,
        r: radius,
        lineW: clamp(num(v, 'lineW', 0.0055), 0, 0.05) * H,
        lineC: colorOf(v, 'lineColor', '#151515'),
        shadow,
        alpha: lift.a,
        ink: pal.ink,
        H
      }
      let mb: Box | null = null
      if (geo.mat && geo.matA > 0.003) {
        const m0 = shiftBox(px(geo.mat), lift.dx, lift.dy)
        mb = m0
        frameWin(ctx, m0, { ...f1, shadow: matShade, alpha: geo.matA * lift.a }, () => matContent(ctx, pict, m0, fit, zMat, pal, H))
      }
      frameWin(ctx, hb, f1, () => paintHost(hb, 0))
      // 讲解员小窗下面的黑标签：橙色小方块 + 等宽「SPEAKER」
      if (geo.tag && geo.tagA > 0.003) {
        const tb = shiftBox(px(geo.tag), lift.dx, lift.dy)
        ctx.save()
        ctx.globalAlpha *= geo.tagA * lift.a
        ctx.fillStyle = pal.ink
        ctx.fillRect(tb.x, tb.y, tb.w, tb.h)
        const sq = tb.h * 0.36
        ctx.fillStyle = pal.accent
        ctx.fillRect(tb.x + tb.h * 0.32, tb.y + (tb.h - sq) / 2, sq, sq)
        const ft = fitText(ctx, str(v, 'tagText', 'SPEAKER'), tb.h * 0.46, Math.max(4, tb.w - tb.h * 1.3), (p) => setF(ctx, p, 600, 'mono'))
        spacing(ctx, ft.px * 0.16)
        ctx.fillStyle = pal.paper
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(ft.s, tb.x + tb.h * 0.62 + sq, tb.y + tb.h / 2)
        spacing(ctx, 0)
        ctx.restore()
      }
      if (mb && capA > 0.003) {
        ctx.save()
        ctx.globalAlpha *= capA
        const fs = 0.019 * H * captionScale
        if (st.to === 'mat') {
          const label = `${str(v, 'fig', 'FIG.#').replace(/#/g, figN)}${caption ? ` — ${caption}` : ''}`
          materialChip(label, mb.x + f1.lineW, mb.y + mb.h - f1.lineW - fs * 1.75, fs, { bg: pal.accent, fg: pal.ink, maxW: mb.w - f1.lineW * 2 })
        } else if (st.to === 'pair') {
          // 两窗顶边各一个橙色方块：A / B（后面跟图注）
          const m0 = mb
          const tagOn = (txt: string, b: Box, o: Box): number => {
            const part = partFor(b, o)
            return chip(ctx, `${txt}${part ? `  ${part}` : ''}`, b.x, b.y - fs, fs * 1.15, { bg: pal.accent, fg: pal.ink, weight: 800, maxW: b.w })
          }
          tagOn(str(v, 'tagA', 'A'), m0, hb)
          tagOn(str(v, 'tagB', 'B'), hb, m0)
        }
        ctx.restore()
      }
    } else if (s === 's2') {
      // 套色色块：按 0.05 秒前的版式画，比窗口晚一拍到位
      const lagT = Math.max(0, t - 0.05)
      const stL = deckStateAt(rows, lagT, morph)
      const late = stL.to === 'x' || stL.to === 'blank' ? null : eb2DeckLerp(s, stL.from, stL.to, stL.k, aspect, gopts)
      const liftL = liftAt(lagT)
      if (late?.block && late.blockA > 0.003) {
        ctx.save()
        ctx.globalAlpha *= late.blockA * liftL.a
        ctx.fillStyle = colorOf(v, 'blockColor', '#1F3FBF')
        rrPath(ctx, shiftBox(px(late.block), liftL.dx, liftL.dy), radius)
        ctx.fill()
        ctx.restore()
      }
      const fw = clamp(num(v, 'frameW', 0.006), 0, 0.05) * H
      let mb: Box | null = null
      if (geo.mat && geo.matA > 0.003) {
        const m0 = shiftBox(px(geo.mat), lift.dx, lift.dy)
        mb = m0
        ctx.save()
        ctx.globalAlpha *= geo.matA * lift.a
        softShadow(ctx, m0, radius, matShade, pal.ink, H, pal.paper)
        ctx.save()
        rrPath(ctx, m0, radius)
        ctx.clip()
        matContent(ctx, pict, m0, fit, zMat, pal, H)
        ctx.restore()
        if (fw > 0.3) {
          ctx.strokeStyle = pal.accent
          ctx.lineWidth = fw
          rrPath(ctx, { x: m0.x + fw / 2, y: m0.y + fw / 2, w: m0.w - fw, h: m0.h - fw }, Math.max(0, radius - fw / 2))
          ctx.stroke()
        }
        ctx.restore()
      }
      ctx.save()
      ctx.globalAlpha *= lift.a
      softShadow(ctx, hb, radius, shadow, pal.ink, H, pal.paper)
      paintHost(hb, radius)
      ctx.restore()
      if (mb && capA > 0.003) {
        ctx.save()
        ctx.globalAlpha *= capA
        const fs = 0.02 * H * captionScale
        const lab = colorOf(v, 'labelColor', '#FFE14D')
        const o = { bg: lab, fg: pal.ink, fam: 'sans' as const, weight: 800, italic: true, track: 0.02 }
        if (st.to === 'mat') materialChip(`图 ${figN}${caption ? ` · ${caption}` : ''}`, mb.x + fw, mb.y + fw, fs, { ...o, maxW: mb.w - fw * 2 })
        else if (st.to === 'pair') {
          const m0 = mb
          const pm = partFor(m0, hb)
          const ph = partFor(hb, m0)
          if (pm) chip(ctx, pm, m0.x + fw, m0.y + fw, fs, { ...o, maxW: m0.w - fw * 2 })
          if (ph) chip(ctx, ph, hb.x, hb.y, fs, { ...o, maxW: hb.w })
        }
        ctx.restore()
      }
    } else if (s === 's3' || s === 's5') {
      // s3 卷宗：黑框直角窗、证据红标签、甲乙红方块；s5 档案：细框与白边档案照片
      const fw = clamp(num(v, 'frameW', s === 's3' ? 0.003 : 0.0025), 0, 0.05) * H
      const labelC = colorOf(v, 'labelColor', '#F4EFE2')
      const frameIn = (b: Box): void => {
        if (fw <= 0.3) return
        ctx.strokeStyle = pal.ink
        ctx.lineWidth = fw
        roundedStroke(ctx, { x: b.x + fw / 2, y: b.y + fw / 2, w: b.w - fw, h: b.h - fw }, Math.max(0, radius - fw / 2))
      }
      let mb: Box | null = null
      if (geo.mat && geo.matA > 0.003) {
        const m0 = shiftBox(px(geo.mat), lift.dx, lift.dy)
        mb = m0
        ctx.save()
        ctx.globalAlpha *= geo.matA * lift.a
        const bw = s === 's5' ? 0.006 * H : 0
        const outer: Box = { x: m0.x - bw, y: m0.y - bw, w: m0.w + bw * 2, h: m0.h + bw * 2 }
        softShadow(ctx, outer, radius, matShade, pal.ink, H, pal.paper)
        if (bw > 0) {
          ctx.fillStyle = labelC
          ctx.fillRect(outer.x, outer.y, outer.w, outer.h)
        }
        ctx.save()
        rrPath(ctx, m0, radius)
        ctx.clip()
        matContent(ctx, pict, m0, fit, zMat, pal, H)
        ctx.restore()
        if (s === 's3') frameIn(m0)
        ctx.restore()
      }
      ctx.save()
      ctx.globalAlpha *= lift.a
      softShadow(ctx, hb, radius, shadow, pal.ink, H, pal.paper)
      paintHost(hb, radius)
      frameIn(hb)
      ctx.restore()
      // 卡片位：真人小窗下面的标签（s3「陈述人」黑底白字、s5「口述」墨底贴签色字）
      if (geo.tag && geo.tagA > 0.003) {
        const tb = shiftBox(px(geo.tag), lift.dx, lift.dy)
        ctx.save()
        ctx.globalAlpha *= geo.tagA * lift.a
        ctx.fillStyle = pal.ink
        ctx.fillRect(tb.x, tb.y, tb.w, tb.h)
        const ft = fitText(ctx, str(v, 'tagText', s === 's3' ? '陈述人' : '口述'), tb.h * 0.5, Math.max(4, tb.w - tb.h * 0.8), (p) => setF(ctx, p, s === 's3' ? 900 : 500, s === 's3' ? 'sans' : 'mono'))
        spacing(ctx, ft.px * 0.2)
        ctx.fillStyle = s === 's3' ? '#FFFFFF' : labelC
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(ft.s, tb.x + tb.h * 0.4, tb.y + tb.h / 2)
        spacing(ctx, 0)
        ctx.restore()
      }
      if (mb && capA > 0.003) {
        ctx.save()
        ctx.globalAlpha *= capA
        const fs = 0.02 * H * captionScale
        if (s === 's3') {
          const red = { bg: pal.accent, fg: '#FFFFFF', fam: 'sans' as const, weight: 900 }
          if (st.to === 'mat') materialChip(`${str(v, 'exhibit', '证据 #').replace(/#/g, figN)}${caption ? `  ${caption}` : ''}`, mb.x + fw, mb.y + fw, fs, { ...red, maxW: mb.w - fw * 2 })
          else if (st.to === 'pair') {
            const m0 = mb
            const pm = partFor(m0, hb)
            const ph = partFor(hb, m0)
            // 工具会把并置那句的「/」两半写进 tagA / tagB：和图注一样时只写一次
            const ta = str(v, 'tagA', '甲').trim()
            const tb = str(v, 'tagB', '乙').trim()
            chip(ctx, pm && pm !== ta ? `${ta}  ${pm}` : ta, m0.x + fw, m0.y + fw, fs * 1.1, { ...red, maxW: m0.w - fw * 2 })
            chip(ctx, ph && ph !== tb ? `${tb}  ${ph}` : tb, hb.x + fw, hb.y + fw, fs * 1.1, { ...red, maxW: hb.w - fw * 2 })
          }
        } else {
          const tagO = { bg: labelC, fg: pal.ink, fam: 'mono' as const, weight: 500 }
          if (st.to === 'mat') materialChip(`${str(v, 'fig', '图 #').replace(/#/g, figN)}${caption ? `  ${caption}` : ''}`, mb.x, mb.y + mb.h - fs * 1.75, fs, { ...tagO, maxW: mb.w })
          else if (st.to === 'pair') {
            const m0 = mb
            const pm = partFor(m0, hb)
            const ph = partFor(hb, m0)
            if (pm) chip(ctx, pm, m0.x, m0.y + m0.h - fs * 1.75, fs, { ...tagO, maxW: m0.w })
            if (ph) chip(ctx, ph, hb.x, hb.y + hb.h - fs * 1.75, fs, { ...tagO, maxW: hb.w })
          }
        }
        ctx.restore()
      }
    } else if (s === 's10' || s === 's13' || saasDeck(s)) {
      const line = saasDeck(s) ? colorOf(v, 'ruleColor', (reelDeck(s) || referenceDeck(s)) ? DEF[s].accent : s === 's11' ? '#7265C6' : '#A8BCEB') : pal.accent
      const lineW = (saasDeck(s) ? clamp(num(v, 'ruleW', 0.0025), 0.001, 0.012) : 0.0025) * H
      const frame = (b: Box, alpha: number, draw: () => void): void =>
        frameWin(ctx, b, { cut: 0, r: radius, lineW, lineC: line, shadow, alpha, ink: pal.ink, H }, draw)
      if (geo.mat && geo.matA > 0.003) {
        const b = shiftBox(px(geo.mat), lift.dx, lift.dy)
        frame(b, geo.matA * lift.a, () => {
          matContent(ctx, pict, b, fit, zMat, pal, H)
          ctx.fillStyle = rgba(pal.paper, matShade * 0.22)
          roundedFill(ctx, b, radius)
        })
      }
      const hidesHost = (state: DeckState): boolean =>
        !verticalSlot(aspect) && ((s === 's19' && state === 'cards') || ((s === 's19' || s === 's22' || s === 's23') && state === 'mat'))
      const opacity = mixHostOpacity(st.from, st.to, st.k, hidesHost)
      if (opacity > 0.003) frame(hb, lift.a * opacity, () => paintHost(hb, radius))
    } else if (framedDeck(s)) {
      const line = colorOf(v, 'ruleColor', pal.accent)
      const lw = clamp(num(v, 'ruleW', 0.003), 0.001, 0.012) * H
      const frame = (b: Box, alpha: number, draw: () => void): void =>
        frameWin(ctx, b, { cut: 0, r: radius, lineW: lw, lineC: line, shadow, alpha, ink: pal.ink, H }, draw)
      if (geo.mat && geo.matA > 0.003) {
        const b = shiftBox(px(geo.mat), lift.dx, lift.dy)
        frame(b, geo.matA * lift.a, () => matContent(ctx, pict, b, fit, zMat, pal, H))
        if (matShade > 0) {
          ctx.save()
          ctx.globalAlpha *= matShade * geo.matA * lift.a * 0.35
          ctx.fillStyle = pal.paper
          roundedFill(ctx, b, radius)
          ctx.restore()
        }
      }
      frame(hb, lift.a, () => paintHost(hb, radius))
      const label = (r: Rect, text: string): void => {
        if (!text || capA <= 0.003) return
        const b = px(r)
        ctx.save()
        ctx.globalAlpha *= capA
        const fs = Math.min(b.h * 0.55, H * 0.027) * captionScale
        const fit = captionScale === 1 ? undefined :
          fitText(ctx, text, Math.min(b.h * .88, fs), b.w, p => setF(ctx, p, 700, 'sans'))
        setF(ctx, fit?.px ?? fs, 700, 'sans')
        ctx.fillStyle = pal.ink
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(ellipsize(ctx, text, b.w), b.x, b.y + b.h / 2)
        ctx.restore()
      }
      if (geo.caption && geo.caption2 && st.to === 'pair') {
        const [first, second] = geo.caption[0] <= geo.caption2[0] ? [geo.caption, geo.caption2] : [geo.caption2, geo.caption]
        label(first, parts[0] ?? '')
        label(second, parts[1] ?? '')
      } else if (geo.caption) {
        label(geo.caption, caption)
      }
    } else if (s === 's4') {
      const ek = st.k < 1 ? smooth(st.k) : 1
      const covA = (st.from === 'cover' && st.to !== 'cover' ? 1 - ek : 0) + (st.to === 'cover' ? (st.from === 'cover' ? 1 : ek) : 0)
      let mb: Box | null = null
      let slide = 0
      if (geo.mat && geo.matA > 0.003) {
        // 素材整版从右边 0.04W 处滑进来、淡入
        slide = (st.to === 'mat' || st.to === 'pair') && st.from !== st.to ? (1 - geo.matA) * 0.04 * W * (left ? -1 : 1) : 0
        const m0 = shiftBox(px(geo.mat), lift.dx + slide, lift.dy)
        mb = m0
        ctx.save()
        ctx.globalAlpha *= geo.matA * lift.a
        softShadow(ctx, m0, radius, matShade, pal.ink, H, pal.paper)
        rrPath(ctx, m0, radius)
        ctx.clip()
        matContent(ctx, pict, m0, fit, zMat, pal, H)
        ctx.restore()
      }
      // 真人：满版时出血不描边；缩成小插图时加 0.008H 白边
      const hh = geo.host[3] - geo.host[1]
      const ins = c01((0.5 - hh) / 0.15)
      const bw = 0.008 * H * ins
      const outer: Box = { x: hb.x - bw, y: hb.y - bw, w: hb.w + bw * 2, h: hb.h + bw * 2 }
      ctx.save()
      ctx.globalAlpha *= lift.a
      softShadow(ctx, outer, radius, shadow, pal.ink, H, pal.paper)
      if (bw > 0.3) {
        ctx.fillStyle = '#FFFFFF'
        rrPath(ctx, outer, radius)
        ctx.fill()
      }
      paintHost(hb, radius)
      // Give an overlaid dark magazine title a paper-colour falloff on hair.
      // Keep the original live crop and the colour of an explicit masthead.
      if (covA > .003 && verticalSlot(aspect) && !str(v, 'masthead', 'FEATURE').trim()) {
        const fade = ctx.createLinearGradient(0, 0, 0, H * .276)
        fade.addColorStop(0, rgba(pal.paper, covA * .96))
        fade.addColorStop(.56, rgba(pal.paper, covA * .79))
        fade.addColorStop(1, rgba(pal.paper, 0))
        ctx.fillStyle = fade
        ctx.fillRect(0, 0, W, H * .276)
      }
      // 图片署名：满版人像右下角一行很小的字
      const credit = str(v, 'credit', '摄影 / 本期主讲').trim()
      const crA = c01((hh - 0.45) / 0.15)
      if (credit && crA > 0.003) {
        const fs = clamp(num(v, 'creditSize', 0.013), 0.004, 0.06) * H
        ctx.globalAlpha *= crA
        setF(ctx, fs, 500, 'mono')
        spacing(ctx, fs * 0.12)
        ctx.textAlign = 'right'
        ctx.textBaseline = 'alphabetic'
        ctx.shadowColor = 'rgba(0,0,0,0.35)'
        ctx.shadowBlur = fs * 0.6
        ctx.fillStyle = 'rgba(255,255,255,0.9)'
        ctx.fillText(ellipsize(ctx, credit, hb.w * 0.6), hb.x + hb.w - 0.016 * H, hb.y + hb.h - 0.016 * H)
        spacing(ctx, 0)
      }
      ctx.restore()
      // 中缝阴影：x 0.5 两侧各 0.03W，封面时收掉
      const gut = clamp(num(v, 'gutter', 0.07), 0, 0.4) * (1 - covA)
      if (gut > 0.002) {
        const lg = ctx.createLinearGradient(W * 0.47, 0, W * 0.53, 0)
        lg.addColorStop(0, 'rgba(0,0,0,0)')
        lg.addColorStop(0.5, `rgba(0,0,0,${gut.toFixed(4)})`)
        lg.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = lg
        ctx.fillRect(W * 0.47, 0, W * 0.06, H)
      }
      // 图注：Cormorant 斜体，垫一小块纸色
      if (mb && capA > 0.003 && geo.caption) {
        const text = st.to === 'mat' ? caption : partFor(mb, hb) || (parts.length === 1 ? caption : '')
        if (text) {
          const cb = shiftBox(px(geo.caption), lift.dx + slide, lift.dy)
          const fs = 0.022 * H * captionScale
          ctx.save()
          ctx.globalAlpha *= capA
          chip(ctx, text, cb.x, cb.y + cb.h - fs * 1.75, fs, { bg: rgba(pal.paper, 0.94), fg: pal.ink, fam: 'cormorant', weight: captionScale>1 ? 700 : 500, italic: true, track: 0, maxW: cb.w })
          ctx.restore()
        }
      }
      // 封面刊头：巨大的衬线字压在人像上方
      if (covA > 0.003) {
        const mr = px(eb2DeckGeom(s, 'cover', aspect, gopts).mast ?? [0.05, 0.04, 0.95, 0.3])
        const mast = str(v, 'masthead', 'FEATURE').trim()
        if (mast) {
          ctx.save()
          ctx.globalAlpha *= covA * lift.a
          const f = fitText(ctx, mast, mr.h * 0.82, mr.w, (p) => setF(ctx, p, 900, 'serif'))
          ctx.fillStyle = colorOf(v, 'mastColor', '#F1ECE2')
          ctx.textAlign = 'center'
          ctx.textBaseline = 'alphabetic'
          ctx.fillText(f.s, mr.x + mr.w / 2, mr.y + f.px * 0.86)
          ctx.restore()
        }
      }
    }

    // 章节页
    if (st.to === 'title') {
      const age = st.age
      if (s === 's1' && geo.slab) {
        const { kin, kout } = slabK(age, t, st.next, clamp(num(v, 'slabSec', 0.22), 0.05, 2))
        s1Slab(ctx, px(geo.slab), left, chap, v, pal, W, H, kin, kout)
      } else if (s === 's2' && geo.slab) {
        const { kin, kout } = slabK(age, t, st.next, clamp(num(v, 'coverSec', 0.25), 0.05, 2))
        s2Cover(ctx, px(geo.slab), chap, v, W, H, kin, kout)
      } else if (edition && geo.column) {
        const reveal = chapterReveal
        const titleBox = px(geo.column)
        if (s === 's21' && bool(v, 'alternateChapter', true) && Number(chap.num) % 2 === 0) {
          ctx.save()
          ctx.globalAlpha *= reveal * out
          ctx.fillStyle = pal.ink
          roundedFill(ctx, titleBox, page.radius)
          ctx.restore()
          editorialChapter(edition, ctx, titleBox, chap, { paper: pal.ink, ink: pal.paper, ink2: pal.paper, accent: pal.paper }, H, reveal * out)
        } else editorialChapter(edition, ctx, titleBox, chap, pal, H, reveal * out)
      } else if (framedDeck(s) && geo.column) {
        const b = px(geo.column)
        const reveal = smooth((age - (st.from === 'mat' || st.from === 'pair' ? morph : 0)) / morph)
        const pxTitle = Math.min(H * 0.092, b.h * 0.21)
        ctx.save()
        ctx.globalAlpha *= reveal * out
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        setF(ctx, pxTitle * 0.55, 900, 'mono')
        ctx.fillStyle = pal.accent
        ctx.fillText(chap.num, b.x, b.y + b.h * 0.14)
        outlineLabel(ctx, { x: b.x - H * 0.012, y: b.y, w: b.w + H * 0.02, h: b.h }, rgba(pal.accent, 0.6), H * 0.025, H * 0.002)
        setF(ctx, pxTitle, 900, 'sans', s === 's6')
        ctx.fillStyle = pal.ink
        const lines = wrapText(ctx, chap.text, b.w, 3)
        lines.forEach((line, i) => ctx.fillText(line, b.x, b.y + b.h * 0.37 + i * pxTitle * 1.16))
        if (chap.sub) {
          setF(ctx, pxTitle * 0.35, 500, 'sans')
          ctx.fillStyle = pal.ink2
          ctx.fillText(ellipsize(ctx, chap.sub, b.w), b.x, b.y + b.h * 0.92)
        }
        ctx.restore()
      } else if (s === 's4' && geo.column) {
        // 从素材整版 / 并置进章节页：等素材收掉再推章节字，不叠在素材上
        const delay = st.from === 'mat' || st.from === 'pair' ? morph * 0.85 : 0
        s4Page(ctx, shiftBox(px(geo.column), lift.dx, lift.dy), chap, v, pal, H, age - delay, out)
      } else if ((s === 's3' || s === 's5') && geo.column) {
        const delay = st.from === 'mat' || st.from === 'pair' ? morph * 0.85 : 0
        const col = shiftBox(px(geo.column), lift.dx, lift.dy)
        if (s === 's3') s3Head(ctx, col, chap, v, pal, H, age - delay, out)
        else s5Year(ctx, col, rollValues(rows, t, v), chap, v, pal, W, H, age - delay, out)
      }
    }
    if (s === 's9') paintQuoteTape(ctx, v, pal, W, H, t)
    page.finish()
    ctx.restore()
  }
}

export const EB2_DECK_PAINTERS: Record<string, Eb3Painter> = {
  // 风格套件（styleKit.ts）
  'fx-eb2-kit': (work, ctx, box, item, v, tools) => paintStyleKit(work, ctx, box, item, v, tools),
  [IDS.s1]: makePainter('s1'),
  [IDS.s2]: makePainter('s2'),
  [IDS.s3]: makePainter('s3'),
  [IDS.s4]: makePainter('s4'),
  [IDS.s5]: makePainter('s5'),
  [IDS.s6]: makePainter('s6'),
  [IDS.s7]: makePainter('s7'),
  [IDS.s8]: makePainter('s8'),
  [IDS.s9]: makePainter('s9'),
  [IDS.s10]: makePainter('s10'),
  [IDS.s11]: makePainter('s11'),
  [IDS.s12]: makePainter('s12'),
  [IDS.s13]: makePainter('s13'),
  [IDS.s14]: makePainter('s14'),
  [IDS.s15]: makePainter('s15'),
  [IDS.s16]: makePainter('s16'),
  [IDS.s17]: makePainter('s17'),
  [IDS.s18]: makePainter('s18'),
  [IDS.s19]: makePainter('s19'),
  [IDS.s20]: makePainter('s20'),
  [IDS.s21]: makePainter('s21'),
  [IDS.s22]: makePainter('s22'),
  [IDS.s23]: makePainter('s23')
}

/** 效果面板缩略图：纸面 + 灰色人形占位的真人窗 + 信息区几行字 + 这种版式的标志装饰 */
export function paintEb2DeckThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  const s = (Object.keys(IDS) as Eb2DeckStyle[]).find((k) => IDS[k] === id)
  if (!s) return false
  const W = width
  const H = height
  const d = DEF[s]
  const blank = { fx: 0.5, fy: 0.44, fh: 0.2, known: false }
  ctx.save()
  ctx.fillStyle = d.paper
  const page = roundedPage(ctx, {}, W, H, d.paper, d.ink)
  ctx.fillStyle = d.paper
  ctx.fillRect(0, 0, W, H)
  const lw = Math.max(1, H / 120)
  if (s === 's2') {
    outlineLabel(ctx, { x: W * 0.04, y: H * 0.07, w: W * 0.92, h: H * 0.72 }, '#DBD3C3', page.radius, lw * 0.48)
  }
  const geo = eb2DeckGeom(s, 'talk', W / H)
  const col = geo.column ? rectPx(geo.column, W, H) : { x: W * 0.06, y: H * 0.2, w: W * 0.4, h: H * 0.5 }
  ctx.fillStyle = s === 's2' ? d.accent : d.ink
  ctx.fillRect(col.x, col.y + col.h * 0.22, col.w * 0.7, H * 0.07)
  ctx.fillStyle = s === 's1' ? d.accent : s === 's2' ? '#FFE14D' : d.accent
  ctx.fillRect(col.x, col.y + col.h * 0.22 + H * 0.1, col.w * (s === 's4' ? 0.5 : 0.3), H * 0.03)
  ctx.fillStyle = rgba(d.ink2, 0.6)
  for (let i = 0; i < 3; i += 1) ctx.fillRect(col.x, col.y + col.h * (0.56 + i * 0.12), col.w * (0.8 - i * 0.18), H * 0.02)
  const hb = rectPx(geo.host as Rect, W, H)
  if (s === 's1') {
    ctx.fillStyle = d.ink
    outlineLabel(ctx, { x: W * 0.045, y: H * 0.082, w: W * 0.91, h: H * 0.73 }, d.ink, page.radius * 0.72, lw)
    frameWin(ctx, hb, { cut: H * 0.07, r: page.radius * 0.55, lineW: lw * 1.4, lineC: d.ink, shadow: 0, alpha: 1, ink: d.ink, H }, () => drawHost(ctx, null, null, hb, blank, { radius: page.radius * 0.55 }))
  } else if (s === 's2') {
    const bb = rectPx(blockOf(geo.host as Rect, 0.02, 0.025), W, H)
    ctx.fillStyle = d.accent
    roundedFill(ctx, bb, page.radius * 0.55)
    drawHost(ctx, null, null, hb, blank, { radius: page.radius * 0.55 })
  } else if (s === 's3') {
    ctx.fillStyle = 'rgba(0,0,0,0.06)'
    ctx.fillRect(0, 0, W * 0.035, H)
    outlineLabel(ctx, { x: W * 0.085, y: H * 0.085, w: W * 0.865, h: H * 0.72 }, d.accent, page.radius * 0.72, lw)
    drawHost(ctx, null, null, hb, blank, { radius: page.radius * 0.55 })
    ctx.strokeStyle = d.ink
    ctx.lineWidth = Math.max(1, lw * 0.5)
    roundedStroke(ctx, hb, page.radius * 0.55)
  } else if (s === 's5') {
    ctx.fillStyle = d.ink
    ctx.fillRect(W * 0.05, H * 0.12, Math.max(1, lw * 0.4), H * 0.66)
    for (let y = H * 0.12; y < H * 0.78; y += H * 0.05) ctx.fillRect(W * 0.05, y, W * 0.02, Math.max(1, lw * 0.3))
    drawHost(ctx, null, null, hb, blank, { radius: page.radius * 0.55 })
  } else {
    drawHost(ctx, null, null, hb, blank, { radius: page.radius * 0.55 })
    const lg = ctx.createLinearGradient(W * 0.46, 0, W * 0.54, 0)
    lg.addColorStop(0, 'rgba(0,0,0,0)')
    lg.addColorStop(0.5, 'rgba(0,0,0,0.12)')
    lg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = lg
    ctx.fillRect(W * 0.46, 0, W * 0.08, H)
  }
  page.finish()
  ctx.restore()
  return true
}
