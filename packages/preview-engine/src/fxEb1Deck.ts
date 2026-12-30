/**
 * 人物聚焦 整片版式底板（一条效果条盖住整段口播，效果窗口「人物聚焦」组）：
 * - fx-eb1-s1「纸上留白」：暖白纸，真人像一张照片放在右页，左栏留给关键词；章节处纸面淡切。
 * - fx-eb1-s3「实验笔记」：浅灰绿坐标纸 + 页边红线，真人窗带红色对位角标；章节处左栏划掉换页。
 * - fx-eb1-s7「手帐日常」：点阵手帐，真人是一张胶带贴上去的拍立得；手写日期 + 天气；章节处拍立得揭起飞出再落下。
 * - fx-eb1-s2「冷幽默」：灰白纸、正对镜头的大窗，近景一下硬推；章节是整屏黑底竖排反差字卡，真人缩成角落一张小卡。
 * - fx-eb1-s4「胶片日记」：2.39:1 宽银幕，上下遮幅（字幕在下遮幅里），画面暖、轻微褪色；片门线、片尾手写日期。
 * - fx-eb1-s6「访谈纪实」：炭灰底 + 淡暗角，真人默认坐在左三分之一，右侧留空排引语；人名条；近景慢推；章节处画面沉下去再回来。
 *
 * 版式编排 beats（见 deckKit.ts）：talk 正讲 / close 近景 / mat 素材（真人缩成小窗）/ pair 并置 / title 章节页 /
 * x 让位（画面原样透过）/ blank 只画纸（给抠像类零件）。状态之间真人窗和素材窗在 morphSec 秒里按缓动插值过去。
 * 几何表 eb1DeckGeom 工具和画法共用：所有窗口和版面装饰都在字幕带以上（横屏 y ≤ 0.80，竖屏 ≤ 0.78）。
 * 真人主画面永远正放完整：只缩放、移位、圆角、相框，不透视、不劈开、不复制（拍立得只有 ±4° 以内的 2D 歪斜，默认 0）。
 * 素材从时间线上收（8 个素材位 img…img8，__materialAt 给起点），mat / pair 取「起点 ≤ 当前时刻的最后一张」。
 */
import { boolParam as bool, numParam as num, strParam as str, type MotionParamDef, type MotionValues } from './motionParams'
import type { Eb1EffectDef } from './fxEb1'
import type { Eb3Painter, Eb3Tools } from './fxEb3'
import { B, C, I, R, Sel, T, frameOf, pictOf, sec, timeOf, type Box, type Pict } from './fxWgKit'
import { mkCanvas } from './fxCleanKit'
import { RECRUIT_ART, recruitGeometry, recruitParams, paintRecruit } from './recruitDeck'
import { DEPTH_PUSH_ID, DEPTH_PUSH_ART, depthPushGeometry, depthPushParams, paintDepthPush } from './depthPush'
import { KAWAII_ART, kawaiiGeometry, kawaiiLensZoom, kawaiiParams, paintKawaii, type KawaiiStyle } from './kawaiiDeck'
import { paintWindowStage, WINDOW_STAGE, windowStageGeometry, windowStageParams, type WindowStage } from './liveWindowStage'
import { paintDirectedLiveEdit } from './liveEditDirection'
import { liveEditParams, liveEditGeometry, liveHostFaceAt, paintLiveEdit, type LiveProfile } from './fxLiveEdit'
import { MOTION_MATCH_PARAMS, motionRelayGeometry, paintMotionMatch } from './fxMotionMatch'
import { drawHost, hostContent, hostFocus, type Focus } from './fxEb7TfLayout'
import { KIT_EFFECTS, paintStyleKit } from './styleKit'
import { ILLUSTRATED_ART, ILLUSTRATED_KINDS, illustratedParams, paintIllustratedDeck } from './fxIllustratedDeck'
import { illustratedLayout, type IllustratedKind } from './illustratedDeckLayouts'
import { editorialChapter, editorialPaper } from './editorialArt'
import { DECK_PAGE_PARAMS, outlineLabel, roundedFill, roundedPage, roundedStroke } from './deckRoundings'
import { editorialDesign, editorialLayout } from './editorialLayouts'
import { fontFamilyOf } from './fontKit'
import { mixColor, rgba, shade } from './motionLib/kit'
import { boilSeed, doodle, inkStrokes, washi, wobblePts, wobbleStrokes, type CraftPt, type TapeLook } from './eb1Craft'
import { SLOT_BAND, clampRect, deckEase, deckFocus, deckStateAt, easeRect, mirrorRect, parseDeckBeats, rectPx, slotEaseRect, slotGeom, verticalSlot, wideHostRect, type DeckState, type Rect } from './deckKit'

import { portraitReading } from './portraitReading'
import { portraitHandoff,portraitMove,type PortraitCamera } from './portraitCamera'
import {paintReadingInset} from './readingInset'
import { paintPageMargin } from './pageMargin'
type Ctx = CanvasRenderingContext2D
export type Eb1DeckStyle = 's1' | 's2' | 's3' | 's4' | 's6' | 's7' | 's5' | 's8' | 's9' | 's10' | 's11' | 's12' | 's13' | 's14' | 's15' | 's16' | 's26' | 's27' | 's28' | 's29' | 's30' | 's31' | 's32' | 's33' | keyof typeof ILLUSTRATED_KINDS

const IDS: Record<Eb1DeckStyle, string> = { s1: 'fx-eb1-s1', s2: 'fx-eb1-s2', s3: 'fx-eb1-s3', s4: 'fx-eb1-s4', s6: 'fx-eb1-s6', s7: 'fx-eb1-s7', s5: 'fx-eb1-s5', s8: 'fx-eb1-s8', s9: 'fx-eb1-s9', s10: 'fx-eb1-s10', s11: 'fx-eb1-s11', s12: 'fx-eb1-s12', s13: 'fx-eb1-s13', s14: 'fx-eb1-s14', s15: 'fx-eb1-s15', s16: 'fx-eb1-s16', s17: 'fx-eb1-s17', s18: 'fx-eb1-s18', s19: 'fx-eb1-s19', s20: 'fx-eb1-s20', s21: 'fx-eb1-s21', s22: 'fx-eb1-s22', s23: 'fx-eb1-s23', s24: 'fx-eb1-s24', s25: 'fx-eb1-s25', s26: 'fx-eb1-s26', s27: 'fx-eb1-s27', s28: 'fx-eb1-s28', s29: 'fx-eb1-s29', s30: 'fx-eb1-s30', s31: 'fx-eb1-s31', s32: 'fx-eb1-s32', s33: 'fx-eb1-s33' }
const illustratedKind = (s: Eb1DeckStyle): IllustratedKind | undefined => (ILLUSTRATED_KINDS as Partial<Record<Eb1DeckStyle, IllustratedKind>>)[s]
const liveProfile = (s: Eb1DeckStyle): LiveProfile | undefined =>
  s === 's26' ? 'direct' : s === 's27' ? 'focus' : s === 's28' ? 'notes' : undefined
const windowStage = (s: Eb1DeckStyle): WindowStage | undefined =>
  s === 's29' ? 'bench' : s === 's30' ? 'shutter' : undefined
const kawaiiStyle = (s: Eb1DeckStyle): KawaiiStyle | undefined =>
  s === 's31' ? 'soda' : s === 's32' ? 'jelly' : undefined
const SLOTS = 8
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
const c01 = (v: number): number => clamp(v, 0, 1)
const smooth = (x: number): number => {
  const t = c01(x)
  return t * t * (3 - 2 * t)
}
const DEG = Math.PI / 180
/** 用通用画法、正讲带排版区的风格：排版区空着时编排器写 wide，真人窗占上那块 */
const WIDE_STYLES: ReadonlySet<Eb1DeckStyle> = new Set(['s1', 's3', 's5', 's8', 's9', 's10', 's11', 's12', 's13', 's14', 's15'])

// ── 几何表 ────────────────────────────────────────────────────────────

/** 一种风格一个状态的版面（画面比例矩形）。s7 的 host / mat 是照片区，hostFrame / matFrame 是拍立得外框 */
export type Eb1DeckGeom = {
  host: Rect | null
  /** Visibility of the whole portrait, including its frame, during a reading-tier change. */
  hostA?: number
  hostFrame?: Rect
  mat?: Rect
  matFrame?: Rect
  mat2?: Rect
  column?: Rect
  caption?: Rect
  caption2?: Rect
  /** s2 title：整屏反差字卡的底（真人缩成 host 那张小卡压在上面） */
  card?: Rect
  /** s1 纸条压画：压在画面上的那张纸条（column 是纸条里排字的那块） */
  slip?: Rect
  /** 纸面装饰与片尾日期位置 */
  chrome: Rect[]
  /** 字幕带（窗口和装饰都不进这条带） */
  subBand: Rect
}

export type Eb1GeomOpts = {
  captionBelow?:boolean
  splitReading?:boolean
  lowerWidth?:number
  editorial?: boolean
  nativeReading?: boolean
  illustratedGrid?: number
  hostSide?: 'left' | 'right'
  /** 正讲时真人窗大小（以 talk 窗中心缩放，不出排版区和字幕带） */
  hostScale?: number
  /** 近景时四周留边（占画面高） */
  closeInset?: number
  /** s7 拍立得底边高（占画面高，按 talk 那张的大小折算） */
  frameBottom?: number
  /** s2 字卡里真人小卡的大小（以小卡右下角缩放） */
  tinySize?: number
  /** s2 新工程，素材满幅，空栏让给人物。旧工程缺省关闭。 */
  fullBleed?: boolean
  /** s1 竖屏正讲的「纸条压画」：真人不缩，排版区变成一张纸条从左 / 右 / 下压到画面下层（talk 行写 slip-l / slip-r / slip-up） */
  slip?: Eb1Slip
  /** s1 纸条比排版区四周多出来的边（占画面高） */
  slipPad?: number
  /** s1 纸条两侧离主画面边的距离（占画面宽）：纸条总比主画面窄 */
  slipInset?: number
}

export type Eb1Slip = 'l' | 'r' | 'up'
export type Eb1LerpOpts = Eb1GeomOpts & { ease?: string; backAmt?: number; fromSlip?: Eb1Slip; toSlip?: Eb1Slip }

/**
 * talk 行参数里的纸条方向：「slip-l」「slip-r」「slip-up」；只写「slip-」或认不出的方向按 l。
 * 只有 s1（纸上留白）竖屏用；别的风格、横屏写了也当普通正讲。
 */
export function eb1SlipOf(arg: string | undefined): Eb1Slip | undefined {
  const m = /(?:^|\s)slip-(\S*)/.exec(String(arg ?? ''))
  if (!m) return undefined
  const d = (m[1] ?? '').toLowerCase()
  return d.startsWith('r') ? 'r' : d.startsWith('u') || d.startsWith('b') ? 'up' : 'l'
}
/** 哪些风格、什么画幅有纸条压画：s1 竖屏短视频（9:16、3:4，字幕在离底 1/3 处的版面） */
export const eb1HasSlip = (style: string, aspect: number): boolean => styleOf(style) === 's1' && verticalSlot(aspect > 0 ? aspect : 16 / 9)

const isStyle = (s: string): s is Eb1DeckStyle => Object.hasOwn(IDS, s)
function styleOf(style: string): Eb1DeckStyle {
  const s = String(style).replace(/^fx-eb1-/, '')
  return isStyle(s) ? s : 's1'
}

/** 竖屏（含方屏）用上下结构 */
const portraitOf = (aspect: number): boolean => aspect < 1.25
/** 窗口和装饰的下沿上限 = 字幕带上沿 */
export function eb1DeckBand(aspect: number): number {
  // 竖屏短视频的字幕在离底部约 1/3 处（deckKit slotGeom），版面下层一直排到 0.93
  if (verticalSlot(aspect)) return 0.95
  return portraitOf(aspect) ? 0.78 : 0.8
}

const CLOSE_INSET: Record<Eb1DeckStyle, number> = { s1: 0.04, s2: 0.04, s3: 0.04, s4: 0, s6: 0.05, s7: 0.035, s5: 0.065, s8: 0.065, s9: 0.065, s10: 0.065, s11: 0.065, s12: 0.065, s13: 0.052, s14: 0.05, s15: 0.04, s16: 0.04, s17: 0, s18: 0, s19: 0, s20: 0, s21: 0, s22: 0, s23: 0, s24: 0, s25: 0, s26: 0, s27: 0, s28: 0, s29: 0, s30: 0, s31: 0, s32: 0, s33: 0 }
/** 真人默认在哪一侧（工具和编排器调几何表时不传 opts，缺省值必须和底板参数 hostSide 的默认值一致） */
const DEFAULT_SIDE: Record<Eb1DeckStyle, 'left' | 'right'> = { s1: 'right', s2: 'right', s3: 'right', s4: 'right', s6: 'left', s7: 'right', s5: 'right', s8: 'right', s9: 'right', s10: 'right', s11: 'right', s12: 'right', s13: 'right', s14: 'right', s15: 'right', s16: 'right', s17: 'right', s18: 'right', s19: 'right', s20: 'right', s21: 'right', s22: 'right', s23: 'right', s24: 'right', s25: 'right', s26: 'right', s27: 'right', s28: 'right', s29: 'right', s30: 'left', s31: 'right', s32: 'right', s33: 'right' }
/** s4 宽银幕带（上下遮幅之间） */
const S4_TOP = 0.055
const S4_TOP_PORT = 0.03

type Base = { host?: Rect; frame?: Rect; mat?: Rect; matFrame?: Rect; column?: Rect; caption?: Rect; caption2?: Rect; card?: Rect }

/** 横屏（16:9）版式表：设计 §5.1 / 5.2 / 5.3 */
const paperEdition = (s: Eb1DeckStyle): s is 's10' | 's11' | 's12' => s === 's10' || s === 's11' || s === 's12'

function landBase(s: Eb1DeckStyle, state: DeckState): Base {
  const talk = state === 'talk' || state === 'title' || state === 'cards' || state === 'cover'
  if (paperEdition(s)) {
    const split = s === 's11' ? 0.505 : s === 's12' ? 0.59 : 0.535
    if (talk) return { host: [split, 0.145, 0.93, 0.755], column: [0.085, 0.19, split - 0.065, 0.71] }
    if (state === 'mat') return { host: [0.755, 0.48, 0.93, 0.755], mat: [0.075, 0.145, 0.67, 0.755], caption: [0.72, 0.24, 0.93, 0.44] }
    if (state === 'pair') return { host: [0.535, 0.16, 0.93, 0.70], mat: [0.075, 0.16, 0.465, 0.70], caption: [0.075, 0.735, 0.465, 0.785], caption2: [0.535, 0.735, 0.93, 0.785] }
    return {}
  }
  if (s === 's5' || s === 's8' || s === 's9') {
    const left = s === 's9' ? 0.09 : 0.065
    const split = s === 's8' ? 0.51 : 0.56
    if (talk) return { host: [split, 0.12, 0.935, 0.765], column: [left, 0.16, split - 0.055, 0.74] }
    if (state === 'mat') return { host: [0.765, 0.49, 0.935, 0.765], mat: [left, 0.12, 0.697, 0.765], caption: [0.73, 0.24, 0.935, 0.44] }
    if (state === 'pair') return { host: [0.525, 0.15, 0.935, 0.705], mat: [left, 0.15, 0.475, 0.705], caption: [left, 0.75, 0.475, 0.79], caption2: [0.525, 0.75, 0.935, 0.79] }
    return {}
  }
  if (s === 's1') {
    if (talk) return { host: [0.527, 0.075, 0.935, 0.8], column: [0.065, 0.16, 0.465, 0.76] }
    if (state === 'mat') return { host: [0.775, 0.52, 0.935, 0.8], mat: [0.065, 0.075, 0.705, 0.8], caption: [0.745, 0.36, 0.935, 0.5] }
    if (state === 'pair') return { host: [0.515, 0.14, 0.935, 0.74], mat: [0.065, 0.14, 0.485, 0.74], caption: [0.065, 0.755, 0.485, 0.79], caption2: [0.515, 0.755, 0.935, 0.79] }
    return {}
  }
  if (s === 's3') {
    if (talk) return { host: [0.545, 0.09, 0.935, 0.785], column: [0.075, 0.15, 0.5, 0.76] }
    if (state === 'mat') return { host: [0.775, 0.505, 0.935, 0.785], mat: [0.075, 0.09, 0.705, 0.785], caption: [0.745, 0.34, 0.935, 0.49] }
    if (state === 'pair') return { host: [0.525, 0.15, 0.935, 0.74], mat: [0.075, 0.15, 0.495, 0.74], caption: [0.075, 0.755, 0.495, 0.79], caption2: [0.525, 0.755, 0.935, 0.79] }
    return {}
  }
  if (s === 's2') {
    // title = 反差字卡：整屏字卡底 + 竖排字区，真人缩成右下角一张小卡（设计 B2 §2）
    if (state === 'title') return { host: [0.8, 0.58, 0.94, 0.78], card: [0.0224, 0.04, 0.9776, 0.8], column: [0.1, 0.1, 0.7, 0.76] }
    if (talk) return { host: [0.5, 0.075, 0.94, 0.8], column: [0.06, 0.2, 0.45, 0.74] }
    if (state === 'mat') return { host: [0.74, 0.52, 0.94, 0.8], mat: [0.06, 0.075, 0.7, 0.8], caption: [0.74, 0.36, 0.94, 0.5] }
    if (state === 'pair') return { host: [0.515, 0.14, 0.94, 0.74], mat: [0.06, 0.14, 0.485, 0.74], caption: [0.06, 0.755, 0.485, 0.79], caption2: [0.515, 0.755, 0.94, 0.79] }
    return {}
  }
  if (s === 's4') {
    // 宽银幕带 y 0.055–0.80；talk 真人窗贴银幕右、上、下边（设计 B2 §3）
    if (talk) return { host: [0.36, S4_TOP, 1, 0.8], column: [0.045, 0.22, 0.33, 0.7] }
    if (state === 'mat') return { host: [0.745, 0.47, 0.965, 0.77], mat: [0, S4_TOP, 1, 0.8], caption: [0.035, 0.012, 0.6, 0.045] }
    if (state === 'pair') return { host: [0.51, 0.1, 0.97, 0.755], mat: [0.03, 0.1, 0.49, 0.755], caption: [0.03, 0.765, 0.49, 0.795], caption2: [0.51, 0.765, 0.97, 0.795] }
    return {}
  }
  if (s === 's6') {
    // 按「真人在右」写（= 设计 B2 §4 表的左右镜像）；默认 hostSide left 时镜像回设计表
    if (talk) return { host: [0.585, 0.075, 0.955, 0.8], column: [0.06, 0.2, 0.525, 0.72] }
    if (state === 'mat') return { host: [0.045, 0.47, 0.32, 0.8], mat: [0.36, 0.075, 0.955, 0.8], caption: [0.045, 0.3, 0.32, 0.44] }
    if (state === 'pair') return { host: [0.045, 0.14, 0.49, 0.74], mat: [0.51, 0.14, 0.955, 0.74], caption: [0.51, 0.755, 0.955, 0.79], caption2: [0.045, 0.755, 0.49, 0.79] }
    return {}
  }
  if (s === 's7') {
    if (talk) return { frame: [0.545, 0.055, 0.925, 0.8], column: [0.075, 0.15, 0.5, 0.76] }
    if (state === 'mat') return { frame: [0.66, 0.43, 0.9, 0.79], matFrame: [0.075, 0.075, 0.585, 0.79] }
    if (state === 'pair') return { frame: [0.51, 0.12, 0.925, 0.75], matFrame: [0.075, 0.12, 0.49, 0.75] }
  }
  return {}
}

/** 竖屏（9:16）版式表：设计 §5.7（近景上沿从 0.03 挪到 0.06：0.03 时窗口宽高比 0.73，低于真人窗下限 0.75） */
function portBase(s: Eb1DeckStyle, state: DeckState): Base {
  const talk = state === 'talk' || state === 'title' || state === 'cards' || state === 'cover'
  const pick = (host: Rect, extra: Base = {}): Base => (s === 's7' ? { frame: host, ...extra, ...(extra.mat ? { matFrame: extra.mat, mat: undefined } : {}) } : { host, ...extra })
  if (s === 's2' && state === 'title') return { host: [0.66, 0.56, 0.93, 0.74], card: [0.04, 0.06, 0.96, 0.74], column: [0.08, 0.1, 0.62, 0.7] }
  if (talk) return pick([0.07, 0.06, 0.93, 0.5], { column: [0.07, 0.53, 0.93, 0.74] })
  if (state === 'mat') return pick([0.6, 0.49, 0.93, 0.7], { mat: [0.07, 0.06, 0.93, 0.46], caption: [0.07, 0.49, 0.56, 0.74] })
  if (state === 'pair') return pick([0.07, 0.39, 0.93, 0.72], { mat: [0.07, 0.05, 0.93, 0.37], caption: [0.07, 0.725, 0.5, 0.76], caption2: [0.5, 0.725, 0.93, 0.76] })
  return {}
}

/** 版面装饰的位置 */
function chromeOf(s: Eb1DeckStyle, portrait: boolean): Rect[] {
  if (portrait) {
    if (s === 's3') return [[0.07, 0.01, 0.6, 0.028], [0.6, 0.01, 0.93, 0.028], [0.07, 0.031, 0.93, 0.048]]
    if (s === 's7') return [[0.07, 0.008, 0.6, 0.055], [0.945, 0.53, 0.985, 0.74]]
    // 胶片日记的片尾日期使用第三个位置。
    if (s === 's4') return [[0.07, 0.004, 0.5, 0.026], [0.5, 0.004, 0.93, 0.026], [0.6, 0.7, 0.93, 0.77]]
    if (s === 's6') return [[0.07, 0.015, 0.93, 0.045], [0.07, 0.405, 0.6, 0.49]]
    return [[0.07, 0.015, 0.6, 0.045], [0.6, 0.015, 0.93, 0.045]]
  }
  if (s === 's3') return [[0.075, 0.03, 0.5, 0.06], [0.7, 0.03, 0.935, 0.06], [0.075, 0.062, 0.5, 0.088]]
  if (s === 's7') return [[0.075, 0.015, 0.42, 0.07], [0.94, 0.18, 0.975, 0.52]]
  if (s === 's2') return [[0.06, 0.03, 0.5, 0.06], [0.7, 0.03, 0.94, 0.06]]
  if (s === 's4') return [[0.035, 0.012, 0.6, 0.045], [0.62, 0.012, 0.965, 0.045], [0.72, 0.7, 0.965, 0.785]]
  if (s === 's6') return [[0.06, 0.03, 0.525, 0.06], [0.6, 0.685, 0.955, 0.785]]
  return [[0.065, 0.03, 0.5, 0.06], [0.6, 0.03, 0.935, 0.06]]
}

/** 拍立得照片区：白边 0.016H、底边 frameBottom（按 talk 那张高 0.745 折算），近景只留 0.012H 的匀边 */
function photoIn(frame: Rect, aspect: number, frameBottom: number, close: boolean): Rect {
  const fh = frame[3] - frame[1]
  const s = close ? 1 : fh / 0.745
  const b = close ? 0.012 : 0.016 * s
  const bb = close ? 0.012 : frameBottom * s
  const bx = b / aspect
  return [frame[0] + bx, frame[1] + b, frame[2] - bx, frame[3] - bb]
}

/** talk 窗按 hostScale 缩放：以中心缩放，夹在排版区和字幕带以内 */
function scaleHost(r: Rect, column: Rect | undefined, scale: number, portrait: boolean, band: number, edge?: { top: number; right: number }): Rect {
  if (Math.abs(scale - 1) < 1e-4) return r
  // 保留原有窗体上沿留白（s4 贴银幕边：上沿到银幕带、右边到画面边）
  const room: Rect = portrait ? [0.02, Math.min(r[1], 0.05), 0.98, (column ? column[1] : band) - 0.01] : [(column ? column[2] : 0) + 0.012, edge ? edge.top : Math.min(r[1], 0.07), edge ? edge.right : 0.985, band]
  const w = r[2] - r[0]
  const h = r[3] - r[1]
  const s = Math.min(scale, (room[2] - room[0]) / w, (room[3] - room[1]) / h)
  const nw = w * s
  const nh = h * s
  const cx = clamp((r[0] + r[2]) / 2, room[0] + nw / 2, room[2] - nw / 2)
  const cy = clamp((r[1] + r[3]) / 2, room[1] + nh / 2, room[3] - nh / 2)
  return [cx - nw / 2, cy - nh / 2, cx + nw / 2, cy + nh / 2]
}

/**
 * 一种风格、一个状态的版面（画面比例矩形 [x0, y0, x1, y1]）。aspect = 成片宽 / 高。
 * x / blank 没有窗口（host = null）。hostSide left 时 talk / mat / pair / title 左右镜像。
 */
export function eb1DeckGeom(style: string, state: DeckState, aspect: number, opts: Eb1GeomOpts = {}): Eb1DeckGeom {
  if (styleOf(style) === 's2' && opts.fullBleed) {
    const subBand: Rect = [0, 0.74, 1, 0.89]
    if (state === 'wide' || state === 'close') return { host: [0, 0, 1, 1], subBand, chrome: [] }
    if (state === 'title' && aspect > 0 && aspect < 1) {
      const k = clamp(opts.tinySize ?? 1, 0.6, 1.6)
      const width = Math.min(.55, .442 * k)
      const height = Math.min(.61, .48 * k)
      const left = opts.hostSide === 'left'
      const host: Rect = [.94 - width, .43 - height / 2, .94, .43 + height / 2]
      const column: Rect = [.036, .16, .904 - width, .72]
      return { host: left ? mirrorRect(host) : host, column: left ? mirrorRect(column) : column, card: [0, 0, 1, 1], subBand, chrome: [] }
    }
    if (state === 'mat') return { host: [0, 0, 1, 1], mat: [0, 0, 1, 1], caption: [0.07, 0.075, 0.91, 0.19], subBand, chrome: [] }
  }
  if (state === 'talk' && opts.slip && eb1HasSlip(style, aspect)) {
    // 纸条压画：真人窗和 wide 一样铺满，排版区还在原来那块（字幕位下面），外面多一张纸条垫着
    const { slip: _slip, ...rest } = opts
    const talk = eb1DeckGeom(style, 'talk', aspect, rest)
    if (!talk.host || !talk.column) return talk
    const a = aspect > 0 ? aspect : 16 / 9
    const pad = clamp(opts.slipPad ?? 0.014, 0, 0.05)
    const col = talk.column
    const host = wideHostRect(talk.host, talk.column, a, eb1DeckBand(a))
    // 纸条比主画面窄：两侧各缩进 slipInset（占画面宽），压在画面里面，不伸出画面边（2026-12-11 用户指出纸条比画面还宽）
    const inset = clamp(opts.slipInset ?? 0.06, 0.02, 0.2)
    const padX = (pad * 1.6) / a
    const x0 = host[0] + inset
    const x1 = Math.max(x0 + 0.2, host[2] - inset)
    const slip: Rect = [x0, Math.max(SLOT_BAND[3] + 0.006, col[1] - pad), x1, Math.min(host[3] - 0.01, col[3] + pad)]
    // 排字的那块跟着纸条变窄（零件按 column 摆，字不会出纸条）
    const column: Rect = [x0 + padX, col[1], Math.max(x0 + padX + 0.1, x1 - padX), col[3]]
    return { ...talk, host, slip, column }
  }
  if (state === 'wide') {
    if(opts.nativeReading&&verticalSlot(aspect)&&['s4','s6','s7'].includes(styleOf(style)))return eb1DeckGeom(style,'close',aspect,opts)
    // 正讲、排版区空着：真人窗占上排版区那块（只有带排版区的纸面类风格这样；别的风格当正讲）
    const talk = eb1DeckGeom(style, 'talk', aspect, opts)
    if (!talk.host || !talk.column || !WIDE_STYLES.has(styleOf(style))) return talk
    const { column: _column, ...rest } = talk
    return { ...rest, host: wideHostRect(talk.host, talk.column, aspect > 0 ? aspect : 16 / 9, eb1DeckBand(aspect)) }
  }
  if (style === DEPTH_PUSH_ID) return depthPushGeometry(state, aspect, opts.nativeReading)
  const s = styleOf(style)
  const a = aspect > 0 ? aspect : 16 / 9
  if (s === 's33') return recruitGeometry(state, a)
  const stage = windowStage(s)
  if (stage) return windowStageGeometry(stage, state, a, undefined, undefined, opts.nativeReading)
  const cute = kawaiiStyle(s)
  if (cute) return kawaiiGeometry(cute, state, a, opts.nativeReading)
  const profile = liveProfile(s)
  if (profile) return liveEditGeometry(state, a, undefined, undefined, profile,opts.nativeReading)
  const portrait = portraitOf(a)
  const design = (opts.editorial || s === 's13' || s === 's14' || s === 's15') ? editorialDesign(`fx-eb1-${s}`) : undefined
  const designed = design && editorialLayout(design, state, portrait, clamp(opts.hostScale ?? 1, 0.8, 1.15))
  const band = eb1DeckBand(a)
  const subBand: Rect = portrait ? [0, 0.79, 1, 0.9] : [0, 0.82, 1, 0.95]
  const kind = illustratedKind(s)
  if (kind) {
    const layout = illustratedLayout(kind, opts.illustratedGrid ?? 0, a, state === 'mat' || state === 'pair', opts.nativeReading)
    return {
      host: state === 'x' || state === 'blank' ? null : layout.host,
      ...(state === 'mat' || state === 'pair' ? { mat: layout.material } : {}),
      card: layout.card, column: layout.keyword, caption: layout.keypoint, chrome: [layout.decor], subBand: layout.subtitle
    }
  }
  if (s === 's16') {
    const material = state === 'mat' || state === 'pair'
    const layout = motionRelayGeometry(a, material ? 1 : 0, undefined, undefined, undefined, opts.nativeReading)
    return {
      host: state === 'x' || state === 'blank' ? null : layout.host,
      ...(layout.material ? { mat: layout.material } : {}),
      card: layout.card, column: layout.keyword, caption: layout.point, chrome: [], subBand: layout.subtitles
    }
  }
  const side = opts.hostSide ?? DEFAULT_SIDE[s]
  const chrome0 = chromeOf(s, portrait)
  // s7 手写日期跟着排版区走（拍立得换到左边时日期去右上角）；s6 那行小字和人名条跟着真人走
  const chrome =
    s === 's7' && !portrait && side === 'left' ? [mirrorRect(chrome0[0] as Rect), ...chrome0.slice(1)] : s === 's6' && !portrait && side === 'left' ? chrome0.map((r) => mirrorRect(r)) : chrome0
  if (state === 'x' || state === 'blank') return slotGeom({ host: null, chrome, subBand }, a)
  const inset = clamp(opts.closeInset ?? CLOSE_INSET[s], 0, 0.08)
  const frameBottom = clamp(opts.frameBottom ?? 0.085, 0.02, 0.16)
  let base: Base
  let close = false
  if (state === 'close') {
    close = true
    const ix = portrait ? inset : s === 's7' ? (inset * (0.03 / 0.035) * (16 / 9)) / a : inset / a
    // 竖屏近景：留边大时窗口变窄，上沿往下挪，宽高比不低于 0.76（真人窗下限 0.75）
    let r: Rect = portrait ? [ix, Math.max(0.06, 0.74 - ((1 - 2 * ix) * a) / 0.76), 1 - ix, 0.74] : [ix, inset, 1 - ix, band]
    // s4 宽银幕近景：上下固定在银幕带，closeInset 只管左右；s6 近景偏在真人那一侧，留出另一侧的空
    if (s === 's4' && !portrait) r = [ix, S4_TOP, 1 - ix, band]
    if (s === 's6' && !portrait) r = side === 'left' ? [0.045, inset, 0.66, band] : [0.34, inset, 0.955, band]
    base = s === 's7' ? { frame: r } : { host: r }
  } else base = designed || (portrait ? portBase(s, state) : landBase(s, state))
  const talkLike = state === 'talk' || state === 'title' || state === 'cards' || state === 'cover'
  const scale = clamp(opts.hostScale ?? 1, 0.8, 1.15)
  const s2Card = s === 's2' && state === 'title'
  if (talkLike && !s2Card && !designed) {
    const edge = s === 's4' && !portrait ? { top: S4_TOP, right: 1 } : undefined
    if (base.frame) base.frame = scaleHost(base.frame, base.column, scale, portrait, band)
    if (base.host) base.host = scaleHost(base.host, base.column, scale, portrait, band, edge)
  }
  // s2 字卡里的小卡不跟 hostScale，按 tinySize 以右下角缩放（不压字区、不出字卡）
  if (s2Card && base.host && base.column && base.card) {
    const h0 = base.host
    const w = h0[2] - h0[0]
    const h = h0[3] - h0[1]
    const k = Math.min(clamp(opts.tinySize ?? 1, 0.6, 1.6), (h0[2] - base.column[2] - 0.01) / w, (h0[3] - base.card[1] - 0.01) / h)
    base.host = [h0[2] - w * k, h0[3] - h * k, h0[2], h0[3]]
  }
  let g: Eb1DeckGeom = {
    host: base.host ?? (base.frame ? photoIn(base.frame, a, frameBottom, close) : null),
    ...(base.frame ? { hostFrame: base.frame } : {}),
    ...(base.mat ? { mat: base.mat } : base.matFrame ? { mat: photoIn(base.matFrame, a, frameBottom, false) } : {}),
    ...(base.matFrame ? { matFrame: base.matFrame } : {}),
    ...(base.column ? { column: base.column } : {}),
    ...(base.caption ? { caption: base.caption } : {}),
    ...(base.caption2 ? { caption2: base.caption2 } : {}),
    ...(base.card ? { card: base.card } : {}),
    chrome,
    subBand
  }
  // s7 素材拍立得的图注写在底边
  if (s === 's7' && g.matFrame && g.mat && !g.caption) g = { ...g, caption: [g.mat[0], g.mat[3] + 0.004, g.mat[2], g.matFrame[3] - 0.004] }
  if (side === 'left' && state !== 'close') {
    const m = (r?: Rect): Rect | undefined => (r ? mirrorRect(r) : undefined)
    g = {
      ...g,
      host: g.host ? mirrorRect(g.host) : null,
      hostFrame: m(g.hostFrame),
      mat: m(g.mat),
      matFrame: m(g.matFrame),
      column: m(g.column),
      caption: m(g.caption),
      caption2: m(g.caption2),
      card: m(g.card)
    }
    for (const k of ['hostFrame', 'mat', 'matFrame', 'column', 'caption', 'caption2', 'card'] as const) if (!g[k]) delete g[k]
  }
  // Experiment notebook. Keep both presenter sizes below the subtitle band.
  // The reverse layout gives the observation a whole page and the presenter a wider window.
  if (s === 's3' && verticalSlot(a) && (state === 'pair' || state === 'mat')) {
    const pair = state === 'pair'
    const flip = pair !== (side === 'left')
    const host: Rect = pair ? [.055,.708,.49,.925] : [.055,.713,.421,.916]
    const caption: Rect = [host[2]+.045,.714,.947,.922]
    return { ...slotGeom(g, a), host: flip ? host : mirrorRect(host),
      caption: flip ? caption : mirrorRect(caption), caption2: undefined,
      mat: [.055,.052,.945,SLOT_BAND[1]-.012] }
  }
  if(opts.nativeReading&&verticalSlot(a)){
    const view=slotGeom(g,a,{full:close})
    // The reading frame and article must use the very same geometry when
    // landing and drawing. Keep the caption band untouched, even on 9:19.
    if(s==='s9'&&state==='cards')return {...view,host:[.49,.705,.915,.934],column:[.087,.064,.913,.556]}
    if(s==='s9'&&state==='pair')return {...view,mat:[.08,.057,.92,.551],host:[.638,.703,.923,.917],caption:[.076,.71,.601,.919]}
    if(s==='s5'&&state==='pair')return {...view,mat:[.075,.048,.925,.561],host:[.062,.706,.47,.923],caption:[.495,.728,.933,.915]}
    if(s==='s6'&&state==='pair')return {...view,mat:[.06,.05,.94,.558],host:[.064,.704,.433,.924],caption:[.47,.717,.947,.913]}
    if(s==='s6'&&state==='mat')return {...view,mat:[.06,.05,.94,.558],host:[.578,.704,.937,.924],caption:[.07,.717,.542,.913]}
    if(s==='s12'&&state==='mat')return {...view,mat:[.077,.045,.923,.567],host:[.595,.707,.916,.922],caption:[.081,.714,.559,.92]}
    if(s==='s11'&&state==='mat')return {...view,mat:[.055,.049,.925,.554],host:[.62,.72,.94,.92],caption:[.072,.706,.568,.94]}
    if(s==='s13'&&state==='pair')return {...view,mat:[.065,.054,.935,.56],host:[.585,.705,.933,.929],caption:[.064,.715,.553,.912]}
    if(s==='s14'&&state==='pair')return {...view,mat:[.065,.048,.935,.565],host:[.07,.704,.422,.93],caption:[.455,.725,.937,.923]}
    if(s==='s15'&&state==='pair')return {...view,mat:[.05,.042,.95,.568],host:[.566,.705,.938,.93],caption:[.065,.711,.535,.925]}
    if(state==='talk'&&view.column&&s==='s9')return {...view,host:[.154,.053,.846,.558],column:[.071,.705,.929,.924]}
    if(state==='talk'&&view.column&&s==='s6')return {...view,column:[.083,.71,.92,.927]}
    return view
  }
  if(s==='s1' && opts.splitReading && portraitReading.accepts(a)){
    const view=slotGeom(g,a,{full:close})
    const box=portraitReading.box(side==='left',opts.lowerWidth)
    if(state==='mat'||state==='pair')return {...view,...box,caption2:undefined}
    if(state==='talk'&&view.column&&!view.slip)return {...view,subBand:box.subBand,column:[.076,.667,.92,.926]}
    return view
  }
  if (s==='s1'&&opts.captionBelow&&verticalSlot(a)){
    const view=slotGeom(g,a,{full:close})
    const orient=(r:Rect)=>side==='left'?mirrorRect(r):r
    // A single clear reading line stays below all small-window poses.
    if(state==='mat')return {...view,host:orient([.595,.595,.93,.786]),caption:orient([.07,.593,.55,.784])}
    if(state==='pair')return {...view,host:[.07,.399,.93,.775],caption:[.07,.775,.5,.807],caption2:[.5,.775,.93,.807]}
    if(state==='talk'&&view.column&&!view.slip)return {...view,column:[view.column[0],.593,view.column[2],.775]}
    return view
  }
  return slotGeom(g, a, { full: close })
}

const DEFAULT_EASE: Record<Eb1DeckStyle, string> = { s1: 'smooth', s2: 'snappy', s3: 'smooth', s4: 'smooth', s6: 'smooth', s7: 'back', s5: 'smooth', s8: 'smooth', s9: 'smooth', s10: 'smooth', s11: 'smooth', s12: 'smooth', s13: 'smooth', s14: 'smooth', s15: 'snappy', s16: 'smooth', s17: 'smooth', s18: 'smooth', s19: 'smooth', s20: 'smooth', s21: 'smooth', s22: 'smooth', s23: 'smooth', s24: 'smooth', s25: 'smooth', s26: 'smooth', s27: 'smooth', s28: 'smooth', s29: 'smooth', s30: 'smooth', s31: 'smooth', s32: 'smooth', s33: 'smooth' }

/** 两个状态之间第 k（0..1，未套缓动）的版面：窗口按缓动插值并夹在字幕带以上；matA = 素材窗的显隐 */
export function eb1DeckLerp(style: string, from: DeckState, to: DeckState, k: number, aspect: number, opts: Eb1LerpOpts = {}): Eb1DeckGeom & { matA: number } {
  const s = styleOf(style)
  const b = eb1DeckGeom(s, to, aspect, { ...opts, slip: opts.toSlip })
  if (illustratedKind(s) || s === 's16' || k >= 1 || (from === to && opts.fromSlip === opts.toSlip)) return { ...b, matA: b.mat ? 1 : 0 }
  const a = eb1DeckGeom(s, from, aspect, { ...opts, slip: opts.fromSlip })
  if (!a.host || !b.host) return { ...b, matA: b.mat ? 1 : 0 }
  // wide 的主画面压过字幕带：进出 wide 时下沿上限放到两头里低的那个，过渡不会先被截一刀再跳下去
  const band = Math.max(eb1DeckBand(aspect), a.host[3], b.host[3])
  const ease = opts.ease ?? DEFAULT_EASE[s]
  const over = opts.backAmt ?? 0.04
  // Style 1's continuous move follows one path across the caption band.
  // Legacy easing names retain the original shrink/swap animation.
  const glide=(s==='s1'||s==='s3')&&ease==='glide'
  const phase=glide?(1-Math.cos(Math.PI*c01(k)))*.5:k
  const tween = glide ? ((u:Rect,v:Rect):Rect=>[
    u[0]+(v[0]-u[0])*phase,u[1]+(v[1]-u[1])*phase,
    u[2]+(v[2]-u[2])*phase,u[3]+(v[3]-u[3])*phase
  ]) : verticalSlot(aspect) ? slotEaseRect : easeRect
  const L = (r1?: Rect, r2?: Rect): Rect | undefined => (r1 && r2 ? clampRect(tween(r1, r2, k, ease, over), band) : (r2 ?? r1))
  // A full-bleed source overlaps the caption band, so the generic slot
  // test alone does not catch a move from a full portrait to a lower inset.
  // Exchange anchored exposures instead. The plate keeps covering the page
  // at crossover and the local scale follows the original recipe easing.
  if(opts.nativeReading && verticalSlot(aspect) && /^s(?:[4-9]|1[0-5])$/.test(s)){
    const lower=(r:Rect)=>r[1]>=SLOT_BAND[3]-.018
    if(lower(a.host)!==lower(b.host)){
      const first=k<.5
      const ref=first?a:b
      const weight=smooth((Math.abs(k-.5)-.024)/.453)
      const q=1-.042*c01(deckEase(ease,1-weight,over))
      const frame=ref.hostFrame??ref.host!
      const x=(frame[0]+frame[2])*.5,y=(frame[1]+frame[3])*.5
      const size=(r:Rect):Rect=>[x+(r[0]-x)*q,y+(r[1]-y)*q,x+(r[2]-x)*q,y+(r[3]-y)*q]
      const matA=a.mat&&b.mat?1:b.mat?smooth(k/.477):a.mat?smooth((1-k)/.477):0
      return {...b,host:size(ref.host!),hostA:weight,hostFrame:ref.hostFrame&&size(ref.hostFrame),
        mat:L(a.mat,b.mat),matFrame:L(a.matFrame,b.matFrame),matA}
    }
  }
  const host = L(a.host, b.host) ?? b.host
  const matA = a.mat && b.mat ? 1 : glide ? (b.mat?phase:a.mat?1-phase:0) : b.mat ? smooth(k / 0.8) : a.mat ? 1 - smooth(k / 0.6) : 0
  const out: Eb1DeckGeom & { matA: number } = { ...b, host, matA }
  const hf = L(a.hostFrame, b.hostFrame)
  if (hf) out.hostFrame = hf
  const mat = L(a.mat, b.mat)
  if (mat) out.mat = mat
  const mf = L(a.matFrame, b.matFrame)
  if (mf) out.matFrame = mf
  return out
}

// The notebook changes tiers without taking the speaker across the subtitle.
// Fade to zero at the switch, even if the frame grid straddles the midpoint.
export function notebookHostAlpha(from: DeckState, to: DeckState, k: number, aspect: number) {
  if (!verticalSlot(aspect) || k >= 1) return 1
  const tier = (s: DeckState) => s === 'pair' || s === 'mat'
  if (tier(from) === tier(to)) return 1
  return smooth((Math.abs(k-.5)-.035)/.42)
}

// ── 参数 ──────────────────────────────────────────────────────────────

type Defaults = {
  name: string
  kicker: string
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
  /** 真人画面冷暖的默认值（第一批都是 0） */
  warm: number
}

function illustratedDefaults(kind: IllustratedKind): Defaults {
  const art = ILLUSTRATED_ART[kind]
  return { ...art, name: '人物聚焦·' + art.name + '（整片版式底板）', kicker: '', grain: 0, shadow: 0, morphSec: art.morph, openSec: 0, matShade: 0, warm: 0 }
}

function liveWindowDef(style: WindowStage, name: string): Defaults {
  const { paper, ink, accent, morph, radius } = WINDOW_STAGE[style]
  return {
    name: '人物聚焦·' + name, kicker: '', paper, ink, ink2: accent, accent,
    grain: 0, shadow: 0, radius, morphSec: morph, openSec: 0, matShade: 0, warm: 0
  }
}

function kawaiiDefaults(style: KawaiiStyle, name: string): Defaults {
  const { paper, ink, accent, ink2, morph } = KAWAII_ART[style]
  return {
    name: '人物聚焦·' + name, kicker: '', paper, ink, ink2, accent,
    grain: 0, shadow: 0, radius: .043, morphSec: morph, openSec: 0, matShade: 0, warm: 0
  }
}

const DEF: Record<Eb1DeckStyle, Defaults> = {
  s33: { ...RECRUIT_ART, name: '人物聚焦·直招简报', kicker: '', ink2: '#CCBFA7', grain: 0, radius: .033, shadow: 0, morphSec: RECRUIT_ART.morph, openSec: 0, matShade: 0, warm: 0 },
  s31: kawaiiDefaults('soda', '汽水贴贴'),
  s32: kawaiiDefaults('jelly', '果冻翻格'),
  s29: liveWindowDef('bench', '浮台拆解'),
  s30: liveWindowDef('shutter', '横幅推场'),
  s27: { name: '人物聚焦·焦点接力', kicker: '', paper: '#202124', ink: '#FAF4E5', ink2: '#D4CBC3', accent: '#DE9D81', grain: 0, radius: 0, shadow: 0, morphSec: .34, openSec: 0, matShade: 0, warm: 0 },
  s28: { name: '人物聚焦·现场批注', kicker: '', paper: '#202924', ink: '#F3EEE2', ink2: '#CFD5C6', accent: '#D1B889', grain: 0, radius: 0, shadow: 0, morphSec: .58, openSec: 0, matShade: 0, warm: 0 },
  s26: { name: '人物聚焦·实讲切场', kicker: '', paper: '#162326', ink: '#F6F0DF', ink2: '#C1CBC5', accent: '#E2B578', grain: 0, radius: 0, shadow: 0, morphSec: .46, openSec: 0, matShade: 0, warm: 0 },
  s17: illustratedDefaults('comic'),
  s18: illustratedDefaults('sketch'),
  s19: illustratedDefaults('color'),
  s20: illustratedDefaults('watercolor'),
  s21: illustratedDefaults('cartoon'),
  s22: illustratedDefaults('risograph'),
  s23: illustratedDefaults('foldout'),
  s24: illustratedDefaults('woodland'),
  s25: illustratedDefaults('threadwork'),
  s16: {
    name: '人物聚焦·顺势穿镜（整片版式底板）', kicker: '',
    paper: '#171B1B', ink: '#E0DCD0', ink2: '#999F9D', accent: '#E2D9BC',
    grain: 0, radius: 0, shadow: 0, morphSec: 0.57, openSec: 0, matShade: 0, warm: 0
  },
  s14: {
    name: '人物聚焦·视角机关（整片版式底板）', kicker: '',
    paper: '#241B16', ink: '#FFF1D5', ink2: '#DDC1A1', accent: '#FFB968',
    grain: 0.024, radius: 0.014, shadow: 0.19, morphSec: 0.27, openSec: 0, matShade: 0.09, warm: 0
  },
  s15: {
    name: '人物聚焦·反应回切（整片版式底板）', kicker: '',
    paper: '#F7EFDB', ink: '#282019', ink2: '#654A3C', accent: '#AD3C2C',
    grain: 0.012, radius: 0.011, shadow: 0.14, morphSec: 0.16, openSec: 0, matShade: 0.10, warm: 0
  },
  s13: {
    name: '人物聚焦·一日时间戳（整片版式底板）', kicker: '日常时间戳',
    paper: '#E8EFEA', ink: '#142F2A', ink2: '#41645B', accent: '#276455',
    grain: 0.012, radius: 0.009, shadow: 0.16, morphSec: 0.32, openSec: 0.15, matShade: 0.16, warm: 0
  },
  s10: {
    name: '人物聚焦·晨光厨房（整片版式底板）', kicker: '今日食谱',
    paper: '#F5F0E6', ink: '#342921', ink2: '#685A45', accent: '#AC482E',
    grain: 0.016, radius: 0.012, shadow: 0.24, morphSec: 0.62, openSec: 0.9, matShade: 0.18, warm: 0
  },
  s11: {
    name: '人物聚焦·植物图鉴（整片版式底板）', kicker: '植物图版',
    paper: '#F0EBDD', ink: '#25362A', ink2: '#536052', accent: '#476348',
    grain: 0.016, radius: 0.002, shadow: 0.24, morphSec: 0.72, openSec: 0.9, matShade: 0.18, warm: 0
  },
  s12: {
    name: '人物聚焦·雾蓝诊室（整片版式底板）', kicker: '健康笔记',
    paper: '#DCE5EA', ink: '#263645', ink2: '#465E72', accent: '#A44938',
    grain: 0.016, radius: 0.024, shadow: 0.24, morphSec: 1, openSec: 0.9, matShade: 0.18, warm: 0
  },
  s5: {
    name: '人物聚焦·温柔综艺（整片版式底板）', kicker: '朋友日常',
    paper: '#F4E4E1', ink: '#3A3431', ink2: '#6F5D58', accent: '#AC5B68',
    grain: 0.02, radius: 0.018, shadow: 0.28, morphSec: 0.5, openSec: 0.85, matShade: 0.25, warm: 0
  },
  s8: {
    name: '人物聚焦·拍立得墙（整片版式底板）', kicker: '照片墙',
    paper: '#DCC3A6', ink: '#352A22', ink2: '#573E31', accent: '#934835',
    grain: 0.02, radius: 0.004, shadow: 0.28, morphSec: 0.62, openSec: 0.85, matShade: 0.25, warm: 0
  },
  s9: {
    name: '人物聚焦·书房夜读（整片版式底板）', kicker: '夜读',
    paper: '#23302B', ink: '#EDE6D6', ink2: '#C9BEA5', accent: '#B8955A',
    grain: 0.02, radius: 0.002, shadow: 0.28, morphSec: 0.8, openSec: 0.85, matShade: 0.25, warm: 0
  },
  s1: {
    name: '人物聚焦·纸上留白（整片版式底板：暖白纸 + 右页照片式真人窗 + 左栏留白排关键词，近景 / 小窗素材 / 并置 / 章节淡切）',
    kicker: '随笔 · ESSAY',
    paper: '#F3EFE7',
    ink: '#2A2622',
    ink2: '#7A716A',
    accent: '#B8664E',
    grain: 0.025,
    radius: 0.004,
    shadow: 0.4,
    morphSec: 0.7,
    openSec: 1.2,
    matShade: 0.4,
    warm: 0
  },
  s2: {
    name: '人物聚焦·冷幽默（整片版式底板：满幅正讲与演示素材、近景推近、黑底反差字卡、真人小窗）',
    kicker: '吐槽 · DEADPAN',
    paper: '#EDEBE6',
    ink: '#1F1E1C',
    ink2: '#77736C',
    accent: '#D9B44A',
    grain: 0.02,
    radius: 0,
    shadow: 0.2,
    morphSec: 0.2,
    openSec: 0.6,
    matShade: 0.25,
    warm: 0
  },
  s4: {
    name: '人物聚焦·胶片日记（整片版式底板：2.39:1 宽银幕 + 上下遮幅、字幕写在下遮幅，画面暖、轻微褪色，片边码帧号、片门线、片尾手写日期）',
    kicker: 'FILM DIARY · 日更记录',
    paper: '#1C1A17',
    ink: '#EFE7DA',
    ink2: '#A89C8C',
    accent: '#E39B5B',
    grain: 0.03,
    radius: 0,
    shadow: 0,
    morphSec: 0.9,
    openSec: 1.2,
    matShade: 0,
    warm: 0.12
  },
  s6: {
    name: '人物聚焦·访谈纪实（整片版式底板：炭灰底 + 淡暗角，真人坐在左三分之一、右侧留空排引语，人名条，近景慢推，章节画面沉下去再回来）',
    kicker: '剪辑高手9527 · 本期主讲',
    paper: '#26272A',
    ink: '#EDE8DF',
    ink2: '#8F8A82',
    accent: '#A5583A',
    grain: 0.02,
    radius: 0,
    shadow: 0.35,
    morphSec: 1,
    openSec: 1.2,
    matShade: 0.35,
    warm: -0.05
  },
  s3: {
    name: '人物聚焦·实验笔记（整片版式底板：坐标纸 + 页边红线，真人窗带对位角标，素材 FIG 标、A / B 并置、章节划掉换页）',
    kicker: 'NOTE 01 · 实验笔记',
    paper: '#EEF0EA',
    ink: '#2F3437',
    ink2: '#6C7476',
    accent: '#C8473A',
    grain: 0.02,
    radius: 0,
    shadow: 0.25,
    morphSec: 0.55,
    openSec: 1,
    matShade: 0.25,
    warm: 0
  },
  s7: {
    name: '人物聚焦·手帐日常（整片版式底板：点阵手帐 + 胶带拍立得真人，手写日期天气，素材也是拍立得，章节揭起飞出再落下）',
    kicker: '今天也认真记录',
    paper: '#F7F1E3',
    ink: '#4A3F38',
    ink2: '#8C7D72',
    accent: '#E0786A',
    grain: 0.03,
    radius: 0.002,
    shadow: 0.45,
    morphSec: 0.65,
    openSec: 1,
    matShade: 0.45,
    warm: 0
  }
}

const has = (word: string): MotionParamDef['when'] => [{ key: 'beats', has: word }]
const NAME_ON: MotionParamDef['when'] = [
  { key: 'kicker', not: [''] },
  { key: 'nameBar', is: [true] }
]

function portraitInspectionParams():MotionParamDef[]{
  const paired=[{key:'nativeReading',is:[true]},{key:'evidenceFrames',has:'observe'}]
  return [
    {...T('evidenceFrames','横拍双景（每镜填 0.5 0.5 observe，前两项为横纵焦点 0~1，full 保留原幅，| 分隔）',''),when:[{key:'nativeReading',is:[true]}]},
    {...R('evidenceZoom','横拍局部放大倍率','look',1.1,3,.01,1.85),when:paired},
    {...R('evidenceGap','两景间距（占窗宽）','look',0,.055,.001,.014),when:paired}
  ]
}
function sharedParams(s: Eb1DeckStyle): MotionParamDef[] {
  const stage = windowStage(s)
  const cute = kawaiiStyle(s)
  if (s === 's33') return [...recruitParams, ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), '素材 ' + (i + 1)))]
  if (cute) return [...kawaiiParams(cute), B('nativeReading','原声分镜竖屏布局','look',false), ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), '素材 ' + (i + 1)))]
  if (stage) return [...windowStageParams(stage), B('nativeReading','原声分镜竖屏布局','look',false), ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), '素材 ' + (i + 1)))]
  const profile = liveProfile(s)
  if (profile) return [...liveEditParams(profile), B('nativeReading','原声分镜竖屏布局','look',false), ...(profile==='focus'?portraitInspectionParams():[]), ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), '素材 ' + (i + 1)))]
  if (s === 's16') return [...MOTION_MATCH_PARAMS, B('nativeReading','原声分镜竖屏布局','look',false), ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}`))]
  const kind = illustratedKind(s)
  if (kind) return [...illustratedParams(kind), B('nativeReading','原声分镜竖屏布局','look',false), ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), '素材 ' + (i + 1)))]
  const d = DEF[s]
  const quickCut = s === 's14' || s === 's15'
  return [
    ...DECK_PAGE_PARAMS,
    ...(s === 's14' ? portraitInspectionParams() : []),
    ...(s === 's14' ? [{ ...sec(R('irisSec', '取景窗打开时长', 'anim', 0, 2.5, 0.01, 0.55)), whenAny: [{ key: 'beats', has: 'mat' }, { key: 'beats', has: 'pair' }] }] : []),
    T('beats', `版式编排（「秒 状态」用 | 分隔：talk 正讲 / close 近景 / mat @ 素材小窗 / pair @ 并置 / title 02 章节页 / x 让位 / blank 只画纸；也可写「秒,秒,秒」按顺序轮换${s === 's1' ? '；竖屏时 talk 后面写 slip-l / slip-r / slip-up = 真人不缩，排版区换成纸条从左 / 右 / 下压上画面' : ''}）`, ''),
    ...(!['s1','s2','s3'].includes(s) ? [
      B('nativeReading','原声分镜竖屏布局','look',false),
      { ...sec(R('materialBlendSec','相邻素材叠化时长（硬切除外）','anim',0,.8,.01,0)), when: [{key:'nativeReading',is:[true]}] }
    ] : []),
    ...(paperEdition(s) || s === 's5' || s === 's8' || s === 's9' ? [B('editorial', '使用新版构图', 'look', false)] : []),
    ...(s === 's6' || s === 's7' ? [T('kicker', s === 's6' ? '人名条（「·」前面名字、后面身份，空 = 不画）' : '拍立得底边手写字', d.kicker)] : []),
    { ...T('chapter', '章节号', '01'), when: has('title') },
    ...(s === 's3' ? [{ ...T('chapters', '各章节名（| 分隔，用于未填名称的章节页）', ''), when: has('title') }] : []),
    { ...T('titleText', '章节页文字（title 行没写章节名时当章节名，写了就排在章节名下面一行）', ''), when: has('title') },
    ...(s === 's13' || s === 's14' || s === 's15' ? [] : [{ ...T('caption', '素材图注（并置时用「/」分左右两句）', ''), when: has('mat') }]),
    C('paper', '底色（纸面）', d.paper),
    C('ink', '主墨色', d.ink),
    C('ink2', '次墨色', d.ink2),
    C('accent', '强调色', d.accent),
    R('grain', '纸面颗粒', 'look', 0, 0.08, 0.001, d.grain),
    Sel('hostSide', '真人在哪一侧', 'look', DEFAULT_SIDE[s], [
      ['right', '右侧'],
      ['left', '左侧']
    ]),
    R('hostScale', '正讲时真人窗大小', 'look', 0.8, 1.15, 0.01, 1),
    {
      ...R('faceFrac', '脸在窗里的高度（0 顶 – 1 底）', 'look', 0.3, 0.55, 0.005, 0.4),
      whenAny: [
        { key: 'beats', has: 'close' },
        { key: 'beats', has: 'pair' },
        { key: 'hostZoom', not: [1] }
      ]
    },
    R('hostZoom', '窗里真人的放大', 'look', 1, 1.6, 0.01, 1),
    R('radius', '窗口圆角（占画面高）', 'look', 0, 0.03, 0.001, d.radius),
    R('shadow', '窗口投影', 'look', 0, 1, 0.01, d.shadow),
    R('warm', s === 's4' ? '画面冷暖（真人窗和素材窗，负 = 冷、正 = 暖）' : '真人画面冷暖（负 = 冷、正 = 暖）', 'look', -0.3, 0.3, 0.01, d.warm),
    { ...sec(R('morphSec', '版式过渡时长', 'anim', 0.15, 1.5, 0.01, d.morphSec)), when: [{ key: 'beats', not: [''] }] },
    Sel('ease', '过渡 / 开场缓动', 'anim', DEFAULT_EASE[s], [
      ['smooth', '平滑（缓进缓出）'],
      ...(s==='s1'||s==='s3' ? [['glide','连续移窗（无中途换位）']] as [string,string][] : []),
      ['snappy', '利落（快到位）'],
      ...(quickCut ? [] : [['back', '轻回弹（像照片放下来）']] as [string, string][]),
      ['twoStage', '两段（先横后竖）']
    ]),
    ...(quickCut ? [] : [{ ...R('backAmt', '回弹幅度', 'anim', 0, 0.12, 0.005, 0.04), when: [{ key: 'ease', is: ['back'] }] }]),
    sec(R('openSec', '开场入场时长', 'anim', 0, 2, 0.01, d.openSec)),
    {
      ...Sel('openStyle', '开场方式', 'anim', 'rise', [
        ['rise', '纸面先出、真人窗升上来'],
        ['fade', '淡入'],
        ['slide', '从侧边滑入'],
        ['none', '不做开场']
      ]),
      when: [{ key: 'openSec', not: [0] }]
    },
    { ...R('closeInset', '近景时四周留边（占画面高）', 'look', 0, 0.08, 0.001, CLOSE_INSET[s]), when: has('close') },
    ...(s==='s1'?[
      B('splitReading','9:16 上演示、中字幕、下人物','look',false),
      {...B('captionBelow','竖屏人物窗下方预留字幕位','look',false),when:[{key:'splitReading',is:[false]}]},
      {...R('lowerWidth','下方人物宽度占画面比','look',.36,.44,.002,.416),when:[{key:'splitReading',is:[true]}]},
      {...sec(R('materialBlendSec','相邻素材叠化秒数','anim',0,.8,.01,.42)),when:[{key:'splitReading',is:[true]}]},
      {...B('softFraming','缩放时平滑衔接固定取景','anim',false),when:[{key:'splitReading',is:[true]}]},
      {...T('readingInsets','空位演示（起秒 终秒 图样 细节秒，用 | 分隔）',''),when:[{key:'splitReading',is:[true]}]},
      {...R('insetAlpha','补充演示浓度','look',0,1,.01,.96),when:[{key:'readingInsets',not:['']}]},
      {...R('insetFade','补充演示淡入淡出秒数','anim',.18,.65,.01,.38),when:[{key:'readingInsets',not:['']}]},
      {...T('layerNames','水层标注（斜杠分隔）','上层水/下层水'),when:[{key:'readingInsets',not:['']}]},
      {...T('marginArt','页边插画（秒数 图样，用 | 分隔，none 留白）',''),when:[{key:'splitReading',is:[true]}]},
      {...R('artAlpha','插画浓度','look',0,1,.01,.92),when:[{key:'splitReading',is:[true]}]},
      {...R('artSize','插画大小','look',.58,1,.01,.98),when:[{key:'splitReading',is:[true]}]},
      {...R('artMotion','插画动作速度','anim',0,2,.05,1),when:[{key:'splitReading',is:[true]}]},
      {...C('artBlue','页边插画水色','#46899B'),when:[{key:'splitReading',is:[true]}]},
      {...C('artGold','页边插画暖色','#D77A43'),when:[{key:'splitReading',is:[true]}]}
    ]:[]),
    { ...R('matPush', '素材慢推幅度', 'anim', 0, 0.1, 0.001, 0.03), when: has('mat') },
    {
      ...Sel('matFit', '素材怎么放进窗', 'look', 'cover', [
        ['cover', '铺满（裁边）'],
        ['contain', '完整显示（留纸边）'],
        ...(s==='s3'?[['evidence','实验观察（实拍全景与局部）']] as [string,string][]:[])
      ]),
      ...(s==='s3'?{}:{when:has('mat')})
    },
    { ...R('matShade', '素材窗投影', 'look', 0, 1, 0.01, d.matShade), when: has('mat') },
    ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（按出现先后，配 mat / pair 行）`))
  ]
}

function ownParams(s: Eb1DeckStyle): MotionParamDef[] {
  if (liveProfile(s) || windowStage(s) || kawaiiStyle(s) || s === 's33') return []
  if (illustratedKind(s)) return []
  if (paperEdition(s)) return [
    R('motifScale', s === 's10' ? '餐布条带宽度' : s === 's11' ? '叶片标识大小' : '信息区圆角及留边', 'look', 0, 1.6, 0.02, 1),
    { ...C('motifColor', s === 's10' ? '餐布辅色' : s === 's11' ? '叶片颜色' : '信息卡底色', paperMotifColor(s)), when: [{ key: 'motifScale', not: [0] }] }
  ]
  if (s === 's5' || s === 's8' || s === 's9') return [
    R('trimSize', s === 's5' ? '纸签厚度（占画面高）' : s === 's8' ? '相片白边（占画面高）' : '书签宽度（占画面高）', 'look', 0, 0.04, 0.001, s === 's8' ? 0.016 : 0.012),
    { ...C('trimColor', s === 's5' ? '纸签底色' : s === 's8' ? '相片白边' : '书签颜色', s === 's5' ? '#CFE0D8' : s === 's8' ? '#FFF8EC' : '#B8955A'), when: [{ key: 'trimSize', not: [0] }] }
  ]
  if (s === 's1') {
    // 纸条压画（竖屏 talk 行写 slip-l / slip-r / slip-up）才用得上的几项
    const slip = has('talk slip-')
    return [
      R('paperFade', '纸面底部渐深', 'look', 0, 0.1, 0.001, 0.035),
      { ...sec(R('fadeSec', '章节淡切时长', 'anim', 0.1, 0.8, 0.01, 0.25)), when: has('title') },
      { ...R('slipAlpha', '压画纸条不透明度', 'look', 0.3, 1, 0.01, 0.95), when: slip },
      { ...R('slipRadius', '压画纸条圆角（占画面高）', 'look', 0, 0.05, 0.001, 0.012), when: slip },
      { ...R('slipShadow', '压画纸条投影', 'look', 0, 1, 0.01, 0.45), when: slip },
      { ...R('slipPad', '压画纸条比字多出的边（占画面高）', 'look', 0, 0.05, 0.001, 0.014), when: slip },
      { ...R('slipInset', '压画纸条两侧离画面边的距离（占画面宽）', 'look', 0.02, 0.2, 0.001, 0.06), when: slip },
      { ...R('slipTravel', '压画纸条滑入距离（侧滑占画面宽，上升占半个画面高）', 'anim', 0, 1.2, 0.01, 0.5), when: slip },
      { ...R('slipRule', '压画纸条上沿强调线粗细（1080 高时，0 = 不画）', 'look', 0, 8, 0.1, 2), unit: 'px', when: slip }
    ]
  }
  if (s === 's3')
    return [
      sec(R('materialBlendSec','相邻观察画面叠化时长','anim',0,.8,.01,0)),
      {...T('evidenceFrames','实拍取景（中心 X Y，wide 全景加局部，detail 单幅，full 保留图解，| 分隔）','0.5 0.5 wide'), when:[{key:'matFit',is:['evidence']}]},
      {...R('evidenceZoom','操作局部放大倍率','look',1.1,3,.01,1.85),when:[{key:'matFit',is:['evidence']}]},
      {...R('evidenceGap','全景与局部纸缝（占窗宽）','look',0,.055,.001,.014),when:[{key:'matFit',is:['evidence']}]},
      R('grid', '细格间距（占画面高）', 'look', 0.02, 0.06, 0.001, 0.037),
      C('gridColor', '细格颜色', '#D9DED3'),
      Sel('majorEvery', '粗格每几格', 'look', '5', [
        ['0', '不画粗格'],
        ['4', '每 4 格'],
        ['5', '每 5 格'],
        ['10', '每 10 格']
      ]),
      { ...C('majorColor', '粗格颜色', '#C8CFC0'), when: [{ key: 'majorEvery', not: ['0'] }] },
      B('margin', '页边红线', 'look', true),
      { ...C('marginColor', '笔记外围框色', '#C8473A'), when: [{ key: 'margin', is: [true] }] },
      B('regMarks', '真人窗外围框线', 'look', true),
      { ...C('regColor', '真人窗外围框色', '#C8473A'), when: [{ key: 'regMarks', is: [true] }] },
      { ...R('regSize', '真人窗口围框留边（占画面高）', 'look', 0.01, 0.04, 0.001, 0.022), when: [{ key: 'regMarks', is: [true] }] },
      { ...T('fig', '素材角标（# = 第几张素材，空 = 不画）', 'FIG. #'), when: has('mat') },
      { ...T('tagA', '并置标签·素材窗', 'A'), when: has('pair') },
      { ...T('tagB', '并置标签·真人窗', 'B'), when: has('pair') },
    ]
  if (s === 's2')
    return [
      B('fullBleed', '正讲与单幅素材铺满，反差字卡去装饰线', 'look', false),
      {...B('sceneDepth','竖屏连续运镜与分层字卡','look',false),when:[{key:'fullBleed',is:[true]}]},
      {...B('softFraming','过渡时衔接两次三帧平均取景','anim',false),when:[{key:'sceneDepth',is:[true]}]},
      {...R('reactionZoom','近景推近幅度','anim',0,.26,.002,.13),when:[{key:'sceneDepth',is:[true]}]},
      {...R('pushThrough','交接时前后景推拉','anim',0,.22,.002,.088),when:[{key:'sceneDepth',is:[true]}]},
      {...R('drift','素材左右运镜幅度','anim',0,.064,.001,.033),when:[{key:'sceneDepth',is:[true]}]},
      {...sec(R('materialBlendSec','素材与人物交接秒数','anim',0,.8,.01,.36)),when:[{key:'sceneDepth',is:[true]}]},
      {...T('footnotes','各字卡的补白短句（用 | 分开，空项跳过）',''),when:[{key:'sceneDepth',is:[true]}]},
      {...C('footInk','字卡补白字色','#F0D27A'),when:[{key:'sceneDepth',is:[true]}]},
      {...R('footScale','补白字号','look',.015,.059,.001,.036),when:[{key:'sceneDepth',is:[true]}]},
      {...R('footY','补白纵向位置','look',.75,.89,.005,.805),when:[{key:'sceneDepth',is:[true]}]},
      {...R('footAngle','补白倾角','look',-9,9,.25,-3.5),when:[{key:'sceneDepth',is:[true]}]},
      {...R('footDelay','补白延迟秒数','anim',0,2.5,.025,.47),when:[{key:'sceneDepth',is:[true]}]},
      { ...C('cardColor', '反差字卡底色', '#1F1E1C'), when: has('title') },
      { ...C('cardInk', '反差字卡字色', '#EDEBE6'), when: has('title') },
      { ...sec(R('cardDelay', '字卡出字前停顿', 'anim', 0, 1, 0.01, 0.25)), when: has('title') },
      { ...R('tinySize', '字卡里真人小卡大小', 'look', 0.6, 1.6, 0.01, 1), when: has('title') },
      { ...C('tinyBorder', '小卡白边颜色', '#FFFFFF'), when: has('title') },
      { ...T('cardNo', '字卡右下角编号（# = 章节号，空 = 不画）', 'No.#'), when: has('title') },
    ]
  if (s === 's4')
    return [
      C('screen', '银幕空处颜色', '#2A251F'),
      R('fade', '胶片褪色（抬黑）', 'look', 0, 0.3, 0.001, 0.08),
      B('gate', '银幕上下片门线', 'look', true),
      { ...C('gateColor', '银幕圆角框色', '#3A332C'), when: [{ key: 'gate', is: [true] }] },
      { ...T('scene', '章节页编号前缀', 'SCENE'), when: has('title') },
      { ...T('date', '片尾手写日期（空 = 今天）', ''), when: [{ key: 'dateSec', not: [0] }] },
      sec(R('dateSec', '片尾日期显示几秒（0 = 不写）', 'anim', 0, 6, 0.1, 3)),
      { ...C('dateColor', '日期颜色', '#E39B5B'), when: [{ key: 'dateSec', not: [0] }] }
    ]
  if (s === 's6')
    return [
      { ...B('nameBar', '显示人名条（口播切成几段时只在第一段显示）', 'look', true), when: [{ key: 'kicker', not: [''] }] },
      { ...sec(R('nameSec', '人名条显示几秒（0 = 一直显示）', 'anim', 0, 20, 0.1, 6)), when: NAME_ON },
      { ...C('nameColor', '人名条竖条颜色', '#A5583A'), when: NAME_ON },
      { ...R('nameSize', '人名条名字字号（占画面高）', 'look', 0.02, 0.05, 0.0005, 0.032), when: NAME_ON },
      { ...R('closePush', '近景时慢慢推近', 'anim', 0, 0.15, 0.001, 0.06), when: has('close') },
      { ...sec(R('fadeSec', '章节淡出淡入时长', 'anim', 0.1, 0.8, 0.01, 0.3)), when: has('title') },
      {
        ...Sel('numFont', '章节号字体', 'look', 'cormorant', [
          ['cormorant', 'Cormorant 斜体（西文衬线）'],
          ['serif', '思源宋体']
        ]),
        when: has('title')
      },
      R('vignette', '底色暗角', 'look', 0, 0.6, 0.005, 0.25),
      B('frameLine', '真人窗细边', 'look', true),
      { ...C('lineColor', '细边颜色', '#4A4B4F'), when: [{ key: 'frameLine', is: [true] }] }
    ]
  if (s !== 's7') return []
  return [
    R('dot', '点阵间距（占画面高）', 'look', 0.02, 0.06, 0.001, 0.033),
    C('dotColor', '点阵颜色', '#DCCFB8'),
    R('dotSize', '点的半径（占画面高）', 'look', 0.001, 0.006, 0.0001, 0.0024),
    C('frameColor', '拍立得白边颜色', '#FFFDF8'),
    R('frameBottom', '拍立得底边高（占画面高）', 'look', 0.03, 0.14, 0.001, 0.085),
    { ...R('tilt', '照片歪斜', 'look', -4, 4, 0.1, 0), unit: '°' },
    Sel('tape', '胶带样式', 'look', 'stripe', [
      ['stripe', '斜纹'],
      ['dot', '波点'],
      ['grid', '格纹'],
      ['plain', '素色'],
      ['none', '不贴胶带']
    ]),
    { ...C('tapeColor', '胶带颜色 1', '#F6C9A8'), when: [{ key: 'tape', not: ['none'] }] },
    { ...C('tapeColor2', '胶带颜色 2', '#BCD8E8'), when: [{ key: 'tape', not: ['none'] }] },
    B('boil', '手绘线抖动（每秒 8 次）', 'anim', true),
    T('date', '手写日期（空 = 今天，如 11.27）', ''),
    Sel('weather', '天气涂鸦', 'look', 'sunny', [
      ['sunny', '晴'],
      ['cloudy', '多云'],
      ['rain', '雨'],
      ['none', '不画']
    ]),
  ]
}

export const EB1_DECK_ASSETS: Eb1EffectDef[] = (Object.keys(IDS) as Eb1DeckStyle[]).map<Eb1EffectDef>((s) => ({
  id: IDS[s],
  name: DEF[s].name,
  category: 'eb1' as const,
  durationFrames: 300,
  params: [...sharedParams(s), ...ownParams(s)]
})).concat({
  id: DEPTH_PUSH_ID, name: '人物聚焦·幕后推场', category: 'eb1', durationFrames: 300,
  params: [...depthPushParams, ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), '上方素材 ' + (i + 1)))]
}).concat(KIT_EFFECTS.filter((k) => k.category === 'eb1') as Eb1EffectDef[])
export const EB1_DECK_IDS: ReadonlySet<string> = new Set(EB1_DECK_ASSETS.map((asset) => asset.id))

// ── 小工具 ───────────────────────────────────────────────────────────

const colorOf = (v: MotionValues, key: string, def: string): string => str(v, key, def).trim() || def

type FamKey = 'serif' | 'sans' | 'mono' | 'marker' | 'cormorant' | 'dafoe'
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
export function spacing(g: Ctx, px: number): void {
  const s = g as Ctx & { letterSpacing?: string }
  if (typeof s.letterSpacing === 'string') s.letterSpacing = `${px.toFixed(2)}px`
}
export function ellipsize(g: Ctx, s: string, maxW: number): string {
  if (g.measureText(s).width <= maxW) return s
  const list = Array.from(s)
  while (list.length > 1 && g.measureText(`${list.join('')}…`).width > maxW) list.pop()
  return `${list.join('')}…`
}
/** 按字折行（中文逐字断），最多 maxLines 行，最后一行放不下加省略号 */
export function wrapText(g: Ctx, s: string, maxW: number, maxLines: number): string[] {
  const out: string[] = []
  for (const para of s.split(/\n/)) {
    let line = ''
    for (const ch of Array.from(para)) {
      if (line && g.measureText(line + ch).width > maxW) {
        out.push(line)
        line = ch.trim() ? ch : ''
      } else line += ch
    }
    out.push(line)
  }
  if (out.length > maxLines) {
    const keep = out.slice(0, maxLines)
    keep[maxLines - 1] = ellipsize(g, `${keep[maxLines - 1]}…`, maxW)
    return keep
  }
  return out
}
export function rrPath(g: Ctx, b: Box, r: number): void {
  const rad = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  g.beginPath()
  g.moveTo(b.x + rad, b.y)
  g.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, rad)
  g.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, rad)
  g.arcTo(b.x, b.y + b.h, b.x, b.y, rad)
  g.arcTo(b.x, b.y, b.x + b.w, b.y, rad)
  g.closePath()
}
const shiftBox = (b: Box, dx: number, dy: number): Box => ({ x: b.x + dx, y: b.y + dy, w: b.w, h: b.h })

/** 确定性整数哈希 → 0..1 */
export function hashPx(i: number): number {
  let x = Math.imul(i ^ 0x2545f491, 0x85ebca6b)
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

// ── 纸面（按画幅和纸面参数缓存成一张纹理，颗粒静态） ──────────────────

const TEX = new Map<Eb1DeckStyle, { key: string; cv: HTMLCanvasElement }>()
function paperTexture(s: Eb1DeckStyle, v: MotionValues, W: number, H: number): HTMLCanvasElement | null {
  const d = DEF[s]
  const paper = colorOf(v, 'paper', d.paper)
  const grain = clamp(num(v, 'grain', d.grain), 0, 0.2)
  const parts: Array<string | number> = [W, H, paper, grain]
  if (s === 's1') parts.push(clamp(num(v, 'paperFade', 0.035), 0, 0.3))
  if (s === 's3')
    parts.push(
      clamp(num(v, 'grid', 0.037), 0.008, 0.2),
      colorOf(v, 'gridColor', '#D9DED3'),
      str(v, 'majorEvery', '5'),
      colorOf(v, 'majorColor', '#C8CFC0'),
      bool(v, 'margin', true) ? 1 : 0,
      colorOf(v, 'marginColor', '#C8473A')
    )
  if (s === 's7') parts.push(clamp(num(v, 'dot', 0.033), 0.008, 0.2), colorOf(v, 'dotColor', '#DCCFB8'), clamp(num(v, 'dotSize', 0.0024), 0, 0.03))
  if (s === 's4') parts.push(colorOf(v, 'screen', '#2A251F'), bool(v, 'gate', true) ? 1 : 0, colorOf(v, 'gateColor', '#3A332C'))
  if (s === 's6') parts.push(clamp(num(v, 'vignette', 0.25), 0, 1))
  const key = parts.join('|')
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
  const lw = Math.max(0.5, H / 1080)
  if (s === 's1') {
    const fade = parts[4] as number
    if (fade > 0) {
      const lg = g.createLinearGradient(0, H * 0.5, 0, H)
      lg.addColorStop(0, rgba(paper, 0))
      lg.addColorStop(1, shade(paper, -fade))
      g.fillStyle = lg
      g.fillRect(0, H * 0.5, W, H * 0.5)
    }
  } else if (s === 's3') {
    const gap = (parts[4] as number) * H
    const every = parseInt(String(parts[6]), 10) || 0
    const line = (i: number, x0: number, y0: number, x1: number, y1: number): void => {
      g.strokeStyle = every > 0 && i % every === 0 ? (parts[7] as string) : (parts[5] as string)
      g.lineWidth = every > 0 && i % every === 0 ? lw * 1.4 : lw
      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x1, y1)
      g.stroke()
    }
    for (let i = 0, x = 0; x <= W; i += 1, x = i * gap) line(i, x + 0.5, 0, x + 0.5, H)
    for (let i = 0, y = 0; y <= H; i += 1, y = i * gap) line(i, 0, y + 0.5, W, y + 0.5)
    if (parts[8] === 1) {
      outlineLabel(g, { x: W * 0.048, y: H * 0.055, w: W * 0.904, h: H * 0.745 }, rgba(parts[9] as string, 0.31), Math.min(W, H) * 0.026, lw * 1.5)
    }
  } else if (s === 's4') {
    // 遮幅（paper）之间是银幕带：空处填 screen 色；片门线画在银幕带外沿（不被贴边的真人窗盖住）
    const port = portraitOf(W / H)
    const y0 = (port ? S4_TOP_PORT : S4_TOP) * H
    const y1 = eb1DeckBand(W / H) * H
    g.fillStyle = parts[4] as string
    const inset = Math.min(W, H) * 0.013
    const screen = { x: inset, y: y0 - inset * 0.55, w: W - inset * 2, h: y1 - y0 + inset * 1.1 }
    roundedFill(g, screen, inset * 2)
    if (parts[5] === 1) outlineLabel(g, screen, parts[6] as string, inset * 2, Math.max(1, H * 0.002))
  } else if (s === 's6') {
    // 炭灰 + 静态暗角
    const vig = parts[4] as number
    if (vig > 0.003) {
      const R0 = Math.hypot(W, H) / 2
      const rg = g.createRadialGradient(W / 2, H * 0.45, R0 * 0.35, W / 2, H * 0.45, R0 * 1.05)
      rg.addColorStop(0, 'rgba(0,0,0,0)')
      rg.addColorStop(1, `rgba(0,0,0,${c01(vig).toFixed(3)})`)
      g.fillStyle = rg
      g.fillRect(0, 0, W, H)
    }
  } else if (s === 's7') {
    const gap = (parts[4] as number) * H
    const r = (parts[6] as number) * H
    g.fillStyle = parts[5] as string
    if (r > 0.05)
      for (let y = gap / 2; y < H; y += gap)
        for (let x = gap / 2; x < W; x += gap) {
          g.beginPath()
          g.arc(x, y, r, 0, Math.PI * 2)
          g.fill()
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

// ── 素材画面（视频这一帧取不到时用上一张） ────────────────────────────

const lastFrame = new Map<string, HTMLCanvasElement>()
export function pictAt(tools: Eb3Tools, path: string): Pict | null {
  if (!path) return null
  const live = pictOf(tools.image(path) ?? null)
  if (live) {
    const k = Math.min(1, 1280 / Math.max(live.iw, live.ih))
    let cv = lastFrame.get(path) ?? null
    if (!cv) {
      cv = mkCanvas(live.iw * k, live.ih * k)
      if (cv) {
        if (lastFrame.size > 24) lastFrame.clear()
        lastFrame.set(path, cv)
      }
    }
    if (cv) {
      cv.width = Math.max(2, Math.round(live.iw * k))
      cv.height = Math.max(2, Math.round(live.ih * k))
      cv.getContext('2d')?.drawImage(live.img, 0, 0, cv.width, cv.height)
    }
    return live
  }
  const hit = lastFrame.get(path)
  return hit ? { img: hit, iw: hit.width, ih: hit.height } : null
}

/** 素材位：起点 ≤ t 的最后一张（没写起点的按 0 秒）；都还没到时取第一张 */
// engine.ts 只存三位小数的素材起点。原声分镜仅补足毫秒舍入误差，
// 不预取下一帧尚未解码的图像，否则两个连拍之间会闪回人物。
// 手编工程沿用各自提前量，回查上一个镜头时仍可显式指定零容差。
export function pickMaterial(v: MotionValues, t: number, tolerance = v.nativeReading === true ? .00051 : .05): { path: string; index: number } | null {
  const at = str(v, '__materialAt', '')
    .split(',')
    .map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  let best: { path: string; index: number; t: number } | null = null
  let first: { path: string; index: number } | null = null
  const count=v.splitReading===true || v.sceneDepth===true || typeof v.materialBlendSec==='number' ? Math.max(SLOTS,at.length) : SLOTS
  for (let k = 0; k < count; k += 1) {
    const path = str(v, slotKey(k), '').trim()
    if (!path) continue
    first ??= { path, index: k }
    const s0 = Number.isFinite(at[k]) ? (at[k] as number) : 0
    if (s0 <= t + tolerance && (!best || s0 >= best.t)) best = { path, index: k, t: s0 }
  }
  return best ? { path: best.path, index: best.index } : first
}

// ── 窗口 ──────────────────────────────────────────────────────────────

/** 柔投影：ink 色、透明度 strength × 0.4，y 偏 0.013H、模糊 0.037H */
export function softShadow(g: Ctx, b: Box, r: number, strength: number, ink: string, H: number, fill: string): void {
  if (strength <= 0.003) return
  g.save()
  g.shadowColor = rgba(ink, c01(strength) * 0.4)
  g.shadowBlur = 0.037 * H
  g.shadowOffsetY = 0.013 * H
  g.fillStyle = fill
  rrPath(g, b, r)
  g.fill()
  g.restore()
}

type SlipO = { paper: string; ink: string; accent: string; alpha: number; radius: number; shadow: number; travel: number; rule: number; W: number; H: number }

/**
 * s1 纸条压画：一张纸色纸条从左 / 右滑进来，或从下面升上来，压在画面下层；e = 进场进度（已缓动，0 不见 – 1 到位）。
 * 关键词 / 要点 / 数字 / 金句这些零件另有片段，画在纸条上面。
 */
function paintSlip(g: Ctx, b: Box, dir: Eb1Slip, e: number, o: SlipO, frame?: { box: Box; radius: number }): void {
  if (e <= 0.002 || b.w < 2 || b.h < 2) return
  const dx = dir === 'l' ? -(1 - e) * o.travel * o.W : dir === 'r' ? (1 - e) * o.travel * o.W : 0
  const dy = dir === 'up' ? (1 - e) * o.travel * o.H * 0.5 : 0
  const at = shiftBox(b, dx, dy)
  g.save()
  // 滑进来的时候也不出主画面：裁在真人窗里面，像从画面边上推进来
  if (frame) {
    rrPath(g, frame.box, frame.radius)
    g.clip()
  }
  // 一出来就是实的纸（半透明的纸压在画面上像一块灰框）
  g.globalAlpha *= c01(o.alpha) * smooth(c01(e / 0.12))
  softShadow(g, at, o.radius, o.shadow, o.ink, o.H, o.paper)
  g.fillStyle = o.paper
  rrPath(g, at, o.radius)
  g.fill()
  // 上沿一小段强调色细线（纸条的「书签」），从纸条进来的那一侧画出
  if (o.rule > 0.05) {
    const lw = (o.rule * o.H) / 1080
    const len = at.w * 0.16 * smooth(c01((e - 0.45) / 0.55))
    if (len > 0.5) {
      g.fillStyle = o.accent
      const x = dir === 'r' ? at.x + at.w - o.radius - len : at.x + o.radius
      g.fillRect(x, at.y + lw * 0.5, len, lw)
    }
  }
  g.restore()
}

type HostO = { zoom: number; faceAt: number; radius: number; shadow: number; warm: number; alpha: number; paper: string; ink: string; H: number }

/** 真人窗：去黑边 + 按脸取景，正放完整（只缩放、移位、圆角） */
function hostWindow(g: Ctx, snap: HTMLCanvasElement, content: Box, focus: Focus, b: Box, o: HostO): void {
  if (b.w < 2 || b.h < 2 || o.alpha <= 0.003) return
  g.save()
  g.globalAlpha *= c01(o.alpha)
  softShadow(g, b, o.radius, o.shadow, o.ink, o.H, o.paper)
  drawHost(g, snap, content, b, deckFocus(content, b, focus, o.zoom, o.faceAt), { zoom: o.zoom, radius: o.radius })
  warmOver(g, b, o.radius, o.warm)
  g.restore()
}

/** 冷暖：柔光叠一层橙 / 蓝 */
export function warmOver(g: Ctx, b: Box, r: number, warm: number): void {
  if (Math.abs(warm) <= 0.003) return
  g.save()
  rrPath(g, b, r)
  g.clip()
  g.globalCompositeOperation = 'soft-light'
  g.fillStyle = warm > 0 ? `rgba(255,150,60,${c01(warm * 1.8).toFixed(3)})` : `rgba(70,130,255,${c01(-warm * 1.8).toFixed(3)})`
  g.fillRect(b.x, b.y, b.w, b.h)
  g.restore()
}

export type Pal = { paper: string; ink: string; ink2: string; accent: string }

// The visual studio has already composed diagrams for the final viewport.
// Keep the original camera push on ordinary takes, but protect the top of
// a labelled diagram and the end of its rays even during the handoff.
function fixedDiagram(arg?:string):boolean{
  if(!arg || !arg.includes('retainFrame'))return false
  try{return JSON.parse(decodeURIComponent(arg))?.retainFrame===true}catch{return false}
}
/** 素材画面铺进 b（已裁好）：cover / contain，z = 慢推倍数；没有素材画一个安静的占位 */
export function matContent(g: Ctx, pict: Pict | null, b: Box, fit: string, z: number, pal: Pal, H: number): void {
  if (!pict) {
    g.fillStyle = mixColor(pal.paper, pal.ink2, 0.16)
    g.fillRect(b.x, b.y, b.w, b.h)
    setF(g, Math.min(b.h * 0.12, H * 0.02), 500, 'mono')
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = rgba(pal.ink2, 0.7)
    g.fillText('素材', b.x + b.w / 2, b.y + b.h / 2)
    return
  }
  const surround=fit==='context'||fit==='evidence'
  const contain = fit === 'contain' || surround
  if (contain) {
    g.fillStyle = mixColor(pal.paper, pal.ink, 0.06)
    g.fillRect(b.x, b.y, b.w, b.h)
    // Landscape evidence retains its entire action area. Extend the source
    // softly into the otherwise empty top and bottom of a tall observation pane.
    if(surround && (pict.iw/pict.ih>b.w/b.h*1.34||fit==='evidence'&&b.w/b.h>pict.iw/pict.ih*1.34)){
      const r=Math.max(3,Math.min(b.w,b.h)*.034), k=Math.max((b.w+5*r)/pict.iw,(b.h+5*r)/pict.ih)
      g.save()
      g.globalAlpha*=.68
      g.filter='blur('+r.toFixed(1)+'px) saturate(.58) brightness(.78)'
      g.drawImage(pict.img,b.x+(b.w-pict.iw*k)/2,b.y+(b.h-pict.ih*k)/2,pict.iw*k,pict.ih*k)
      g.restore()
    }
  }
  const s = (contain ? Math.min(b.w / pict.iw, b.h / pict.ih) : Math.max(b.w / pict.iw, b.h / pict.ih)) * z
  const w = pict.iw * s
  const h = pict.ih * s
  g.drawImage(pict.img, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h)
}

type FieldView={x:number;y:number;mode:string;zoom:number;gap:number}
function notebookView(v:MotionValues,index:number):FieldView{
  const entries=str(v,'evidenceFrames','0.5 0.5 wide').split('|')
  const [x,y,mode]=(entries[index]??entries[0]??'').trim().split(/\s+/)
  return {x:Number.isFinite(+x)?c01(+x):.5,y:Number.isFinite(+y)?c01(+y):.5,mode:mode||'wide',
    zoom:clamp(num(v,'evidenceZoom',1.85),1.1,3),gap:clamp(num(v,'evidenceGap',.014),0,.055)}
}
function inspectView(v:MotionValues,index:number){
  if(v.nativeReading!==true||!str(v,'evidenceFrames',''))return
  const view=notebookView(v,index)
  return view.mode==='observe'?view:undefined
}
// Both views are from one decoded frame. Keep a fixed measured anchor
// over the entire negative, never follow the moving hand frame by frame.
function notebookObservation(g:Ctx,pict:Pict,b:Box,view:FieldView,z:number,pal:Pal,H:number){
  const iw=pict.iw,ih=pict.ih,ar=iw/ih
  if(view.mode==='full'||Math.abs(ar/(b.w/b.h)-1)<.04){
    matContent(g,pict,b,'contain',z,pal,H);return
  }
  const detail=(dst:Box,zoom:number)=>{
    const k=Math.max(dst.w/iw,dst.h/ih)*zoom,sw=Math.min(iw,dst.w/k),sh=Math.min(ih,dst.h/k)
    g.drawImage(pict.img,clamp(view.x*iw-sw*.5,0,iw-sw),clamp(view.y*ih-sh*.5,0,ih-sh),sw,sh,dst.x,dst.y,dst.w,dst.h)
  }
  if(view.mode==='observe'){
    // The wide take is always intact. The upper field reveals the target
    // at the measured location, keeping the lower field and caption stable.
    const fullHeight=b.w/ar,space=b.w*view.gap,top=b.h-fullHeight-space
    if(top<fullHeight*.55){
      matContent(g,pict,b,'evidence',1,pal,H)
      return
    }
    const local={...b,h:top}
    g.fillStyle=pal.paper;g.fillRect(b.x,b.y,b.w,b.h)
    detail(local,Math.max(1,z)*(1+.43*(view.zoom-1)))
    g.drawImage(pict.img,b.x,b.y+b.h-fullHeight,b.w,fullHeight)
    return
  }
  if(view.mode==='detail'||ar/(b.w/b.h)<1.48){detail(b,z);return}
  const h=b.w/ar,gap=b.w*view.gap
  g.fillStyle=pal.paper;g.fillRect(b.x,b.y,b.w,b.h)
  g.drawImage(pict.img,b.x,b.y,b.w,h)
  const magnified={...b,y:b.y+h+gap,h:b.h-h-gap}
  if(magnified.h>1)detail(magnified,z*view.zoom/Math.max(1,magnified.h/h))
}
type MaterialDissolve = { previous: Pict; previousZoom: number; mix: number }

// The style-specific mounts (film, interview and scrapbook) must stay still.
// Dissolve just their contents, inside the existing clip, with a single shadow.
function mountedContent(g: Ctx, pict: Pict | null, b: Box, fit: string, z: number, pal: Pal, H: number, transition?: MaterialDissolve): void {
  if (!transition || !pict) {
    matContent(g, pict, b, fit, z, pal, H)
    return
  }
  matContent(g, transition.previous, b, fit, transition.previousZoom, pal, H)
  if (transition.mix <= 0) return
  g.save()
  g.globalAlpha *= transition.mix
  matContent(g, pict, b, fit, z, pal, H)
  g.restore()
}

function matWindow(g: Ctx, pict: Pict | null, b: Box, o: { fit: string; z: number; radius: number; shade: number; alpha: number; scale: number; pal: Pal; H: number; view?:FieldView; dissolve?: MaterialDissolve }): void {
  if (b.w < 2 || b.h < 2 || o.alpha <= 0.003) return
  g.save()
  g.globalAlpha *= c01(o.alpha)
  if (Math.abs(o.scale - 1) > 1e-4) {
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    g.translate(cx, cy)
    g.scale(o.scale, o.scale)
    g.translate(-cx, -cy)
  }
  softShadow(g, b, o.radius, o.shade, o.pal.ink, o.H, o.pal.paper)
  rrPath(g, b, o.radius)
  g.clip()
  if(o.view&&pict)notebookObservation(g,pict,b,o.view,o.z,o.pal,o.H)
  else mountedContent(g, pict, b, o.fit, o.z, o.pal, o.H, o.dissolve)
  g.restore()
}

/** 拍立得：白边外框 + 照片（paint 画进 photo 框）；rot 弧度，旋转时整体略缩，外接框不出原来的框（不进字幕带） */
function polaroid(
  g: Ctx,
  frame: Box,
  photo: Box,
  o: { rot: number; alpha: number; dx: number; dy: number; color: string; radius: number; shadow: number; ink: string; H: number },
  paint: () => void,
  after?: () => void
): void {
  if (frame.w < 2 || frame.h < 2 || o.alpha <= 0.003) return
  g.save()
  g.globalAlpha *= c01(o.alpha)
  const cx = frame.x + frame.w / 2
  const cy = frame.y + frame.h / 2
  const cs = Math.abs(Math.cos(o.rot))
  const sn = Math.abs(Math.sin(o.rot))
  const fit = Math.min(1, frame.w / (frame.w * cs + frame.h * sn), frame.h / (frame.w * sn + frame.h * cs))
  g.translate(cx + o.dx, cy + o.dy)
  g.rotate(o.rot)
  g.scale(fit, fit)
  g.translate(-cx, -cy)
  softShadow(g, frame, o.radius, o.shadow, o.ink, o.H, o.color)
  g.fillStyle = o.color
  rrPath(g, frame, o.radius)
  g.fill()
  g.save()
  rrPath(g, photo, o.radius * 0.75)
  g.clip()
  paint()
  g.restore()
  g.strokeStyle = rgba(o.ink, 0.08)
  g.lineWidth = Math.max(0.5, o.H / 1080)
  roundedStroke(g, photo, o.radius * 0.75)
  after?.()
  g.restore()
}

// ── 文字 ──────────────────────────────────────────────────────────────

/** 当前章节页的编号、正标题和副标题。 */
function chapterInfo(s: Eb1DeckStyle, rows: ReturnType<typeof parseDeckBeats>, t: number, v: MotionValues): { num: string; text: string; sub: string } {
  const passed = rows.filter((r) => r.state === 'title' && r.t <= t + 1e-6)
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
  const chapters = s === 's3' ? str(v, 'chapters', '').split('|').map((x) => x.trim()).filter(Boolean) : []
  const index = Math.max(0, passed.length - 1)
  if (!text) text = chapters[index] ?? ''
  // titleText：title 行没写章节名时当章节名；写了章节名就排在章节名下面一行
  const extra = str(v, 'titleText', '').trim()
  let sub = ''
  if (!text) text = extra
  else sub = extra
  return { num: numS, text, sub }
}

function todayText(): { date: string; week: string } {
  const d = new Date()
  return { date: `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')}`, week: `周${'日一二三四五六'[d.getDay()]}` }
}

// ── 版面装饰 ──────────────────────────────────────────────────────────

type Chap = ReturnType<typeof chapterInfo>

function paperMotifColor(s: 's10' | 's11' | 's12'): string {
  return s === 's10' ? '#C68674' : s === 's11' ? '#6E8D58' : '#F4F8FA'
}

function drawEdition(s: 's10' | 's11' | 's12', g: Ctx, geo: Eb1DeckGeom, v: MotionValues, pal: Pal, W: number, H: number): void {
  const x = W * 0.065
  const top = H * 0.035
  const sz = clamp(num(v, 'motifScale', 1), 0, 2)
  const color = colorOf(v, 'motifColor', paperMotifColor(s))
  g.save()
  if (s === 's10' && sz > 0) {
    const stripeW = H * 0.011 * sz
    const stripeH = H * 0.034
    g.fillStyle = color
    for (let i = 0; i < 7; i += 1) g.fillRect(x + i * stripeW * 1.8, top - stripeH * 0.45, stripeW, stripeH)

  }
  if (s === 's11' && sz > 0) {
    const leaf = sz * H * 0.022
    g.translate(W * 0.895, H * 0.044)
    g.rotate(-0.48)
    g.beginPath()
    g.ellipse(0, 0, leaf * 1.36, leaf * 0.58, 0, 0, 2 * Math.PI)
    g.fillStyle = color
    g.fill()
    g.beginPath()
    g.moveTo(-leaf, 0)
    g.lineTo(leaf * 0.95, 0)
    g.strokeStyle = pal.paper
    g.lineWidth = H * 0.0019
    g.stroke()
    g.restore()
    g.save()
  }
  if (s === 's12' && sz > 0 && geo.column) {
    const b = rectPx(geo.column, W, H)
    const radius = H * 0.032 * sz
    const padding = H * 0.015 * sz
    g.fillStyle = color
    rrPath(g, { x: b.x - padding, y: b.y - padding, w: b.w + 2 * padding, h: b.h + 2 * padding }, radius)
    g.fill()
  }
  if (s !== 's10') outlineLabel(g, { x, y: H * 0.025, w: H * 0.11, h: H * 0.048 }, pal.accent, H * 0.022, H * 0.002)
  g.restore()
}

function drawPaperDetails(s: Eb1DeckStyle, g: Ctx, geo: Eb1DeckGeom, v: MotionValues, pal: Pal, W: number, H: number, t: number): void {
  if (s === 's9') {
    const size = clamp(num(v, 'trimSize', 0.012), 0, 0.04) * H
    if (size <= 0) return
    const x = W * 0.035
    const portrait = W / H < 1.25
    const y = (portrait ? 0.018 : 0.103) * H
    const w = Math.min(size * 3.1, W * 0.13)
    const h = Math.min(size * 5.2, H * (portrait ? 0.028 : 0.084))
    const color = colorOf(v, 'trimColor', '#B8955A')
    g.fillStyle = rgba(color, 0.14)
    roundedFill(g, { x, y, w, h }, w * 0.5)
    outlineLabel(g, { x, y, w, h }, color, w * 0.5, Math.max(0.7, w * 0.09))
    return
  }
  if (s !== 's7') return
  const [c0] = geo.chrome
  if (c0) {
    const custom = str(v, 'date', '').trim()
    const today = todayText()
    const y = ((c0[1] + c0[3]) / 2) * H
    let x = c0[0] * W
    setF(g, Math.min(0.045, (c0[3] - c0[1]) * 0.9) * H, 400, 'dafoe')
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.fillStyle = pal.ink
    const dateS = ellipsize(g, custom || today.date, (c0[2] - c0[0]) * W * 0.6)
    g.fillText(dateS, x, y)
    x += g.measureText(dateS).width + 0.012 * H
    if (!custom) {
      setF(g, 0.022 * H, 400, 'marker')
      g.fillStyle = pal.ink2
      g.fillText(today.week, x, y + 0.004 * H)
      x += g.measureText(today.week).width + 0.018 * H
    }
    const weather = str(v, 'weather', 'sunny')
    if (weather !== 'none') {
      const seed = bool(v, 'boil', true) ? boilSeed(t) : 0
      const sz = 0.042 * H
      const cx = x + sz * 0.55
      const lw = 0.0032 * H
      const amp = sz * 0.03
      const strokes = weather === 'sunny' ? doodle('sun', cx, y, sz) : doodle('cloud', cx, y - (weather === 'rain' ? sz * 0.12 : 0), sz)
      inkStrokes(g, wobbleStrokes(strokes, amp, seed + 1), 1, pal.accent, lw)
      if (weather === 'rain')
        for (let i = 0; i < 3; i += 1) {
          const x0 = cx - sz * 0.25 + i * sz * 0.25
          const pts: CraftPt[] = [
            [x0, y + sz * 0.3],
            [x0 - sz * 0.06, y + sz * 0.48]
          ]
          inkStrokes(g, [wobblePts(pts, amp * 0.5, seed + 5 + i)], 1, pal.accent, lw)
        }
    }
  }
}

// ── 章节页（title 状态时左栏的章节字）和图注 ──────────────────────────

/** k = 入场进度（0..1），strike = s3 划掉那一笔的进度（0..1，1 之后往左淡出），out = 离场前的淡出 */
function chapterPage(s: Eb1DeckStyle, g: Ctx, col: Box, chap: Chap, v: MotionValues, pal: Pal, H: number, W: number, age: number, out: number, t: number): void {
  const lw = Math.max(0.6, (1.5 * H) / 1080)
  if (s === 's3' && age < 0.6) {
    // 左栏被一道红铅笔横线划过（0.25 秒），再往左淡出（0.3 秒）
    const ks = c01(age / 0.25)
    const kf = c01((age - 0.25) / 0.3)
    const y = col.y + col.h * 0.45
    const seed = 3
    const pts: CraftPt[] = []
    for (let i = 0; i <= 24; i += 1) pts.push([col.x + (col.w * i) / 24, y + Math.sin(i * 0.9) * H * 0.002 - (i / 24) * H * 0.01])
    g.save()
    g.globalAlpha *= 1 - kf
    g.translate(-kf * 0.04 * W, 0)
    inkStrokes(g, [wobblePts(pts, H * 0.0015, seed)], ks, pal.accent, H * 0.004, { crayon: true })
    g.restore()
  }
  const start = s === 's1' ? clamp(num(v, 'fadeSec', 0.25), 0.05, 2) * 0.6 : s === 's3' ? 0.45 : 0.4
  const k = c01((age - start) / 0.55)
  if (k <= 0 || out <= 0.003) return
  const e = 1 - Math.pow(1 - k, 3)
  g.save()
  g.globalAlpha *= out
  const y0 = col.y + col.h * 0.3
  let bottom = y0 + 0.03 * H
  if (s === 's1' || s === 's5' || s === 's8' || s === 's9' || paperEdition(s)) {
    setF(g, 0.022 * H, 400, 'mono')
    spacing(g, 0.022 * H * 0.18)
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.globalAlpha *= e
    g.fillStyle = pal.ink2
    g.fillText(`NO. ${chap.num}`, col.x, y0)
    spacing(g, 0)
    outlineLabel(g, { x: col.x - H * 0.01, y: y0 - H * 0.029, w: Math.min(col.w, H * 0.128), h: H * 0.041 }, pal.accent, H * 0.018, lw)
    if (chap.text) {
      const fs = 0.075 * H
      setF(g, fs, 500, s === 's12' ? 'sans' : s === 's5' || s === 's8' ? 'marker' : 'serif')
      spacing(g, fs * 0.04)
      g.fillStyle = pal.ink
      const lines = wrapText(g, chap.text, col.w, 3)
      lines.forEach((line, i) => g.fillText(line, col.x, y0 + 0.05 * H + fs + i * fs * 1.3 + (1 - e) * 0.02 * H))
      bottom = y0 + 0.05 * H + fs + (lines.length - 1) * fs * 1.3
      spacing(g, 0)
    }
  } else if (s === 's3') {
    setF(g, 0.03 * H, 600, 'mono')
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.fillStyle = pal.accent
    g.globalAlpha *= e
    g.fillText(`§ ${chap.num}`, col.x, y0)
    if (chap.text) {
      // 章节字从左往右写进来
      const fs0 = 0.07 * H
      setF(g, fs0, 700, 'sans')
      // A portrait notebook column only has room for one headline below the chapter.
      const fs = W < H ? Math.min(fs0, fs0 * col.w * .975 / Math.max(1, g.measureText(chap.text).width)) : fs0
      setF(g, fs, 700, 'sans')
      g.fillStyle = pal.ink
      g.save()
      g.beginPath()
      g.rect(col.x - fs, col.y, (col.w + fs * 2) * e, col.h)
      g.clip()
      const lines = wrapText(g, chap.text, col.w, 3)
      lines.forEach((line, i) => g.fillText(line, col.x, y0 + 0.04 * H + fs + i * fs * 1.25))
      bottom = y0 + 0.04 * H + fs + (lines.length - 1) * fs * 1.25
      g.restore()
    }
  } else {
    setF(g, 0.05 * H, 400, 'dafoe')
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.fillStyle = pal.accent
    g.globalAlpha *= e
    g.fillText(`no.${chap.num}`, col.x, y0)
    if (chap.text) {
      const fs = 0.075 * H
      setF(g, fs, 400, 'marker')
      const lines = wrapText(g, chap.text, col.w * 0.92, 3)
      const look = str(v, 'tape', 'stripe')
      lines.forEach((line, i) => {
        const y = y0 + 0.04 * H + fs + i * fs * 1.35
        const w = g.measureText(line).width
        if (look !== 'none')
          washi(g, col.x + w / 2, y - fs * 0.32, w + fs * 0.5, fs * 0.62, (i % 2 ? 1 : -1) * 0.02, colorOf(v, i % 2 ? 'tapeColor2' : 'tapeColor', i % 2 ? '#BCD8E8' : '#F6C9A8'), {
            look: look as TapeLook,
            alpha: 0.8,
            reveal: c01(k * 1.6 - i * 0.2),
            seed: 11 + i
          })
        g.fillStyle = pal.ink
        g.fillText(line, col.x + fs * 0.1, y - (1 - e) * 0.015 * H)
        bottom = y
      })
    }
  }
  // 章节名下面一行小字（titleText）
  if (chap.sub) {
    const fs = 0.026 * H
    setF(g, fs, s === 's7' ? 400 : 500, s === 's1' ? 'serif' : s === 's3' ? 'sans' : 'marker')
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.fillStyle = pal.ink2
    wrapText(g, chap.sub, col.w, 2).forEach((line, i) => g.fillText(line, col.x, bottom + fs * 2 + i * fs * 1.5))
  }
  g.restore()
  void t
}

/** 图注：mat 时写进图注框（多行），pair 时「/」分成左右两句各一行 */
function captionText(s: Eb1DeckStyle, g: Ctx, b: Box, text: string, pal: Pal, H: number, W: number, oneLine: boolean, alpha: number): void {
  if (!text || alpha <= 0.003 || b.w < 4) return
  g.save()
  g.globalAlpha *= alpha
  const lw = Math.max(0.6, (1.5 * H) / 1080)
  const fam: FamKey = s === 's1' || s === 's4' || s === 's6' ? 'serif' : s === 's2' || s === 's3' ? 'sans' : 'marker'
  const fs = (s === 's7' ? (oneLine ? Math.min(0.026, (b.h / H) * 0.62) : 0.024) : s === 's4' && oneLine ? Math.min(0.02, (b.h / H) * 0.62) : oneLine ? 0.02 : 0.022) * H
  setF(g, fs, s === 's7' ? 400 : s === 's4' ? 300 : 500, fam)
  g.textBaseline = 'middle'
  g.fillStyle = pal.ink
  if (oneLine) {
    g.textAlign = s === 's7' ? 'center' : 'left'
    g.fillText(ellipsize(g, text, b.w * 0.94), s === 's7' ? b.x + b.w / 2 : b.x, b.y + b.h / 2)
  } else {
    g.textAlign = 'left'
    const framed = s === 's1' || s === 's2' || s === 's3' || s === 's6'
    const padding = framed ? Math.min(fs * 0.40, b.h * 0.14) : 0
    const y = b.y + padding + fs * 0.60
    const x = b.x + padding
    if (framed) outlineLabel(g, b, rgba(pal.accent, 0.60), Math.min(W * 0.024, H * 0.017, b.h * 0.42), lw)
    g.fillStyle = pal.ink
    const lines = wrapText(g, text, b.w - padding * 2, Math.max(1, Math.floor((b.h - (y - b.y) - padding) / (fs * 1.6)) + 1))
    lines.forEach((line, i) => g.fillText(line, x, y + i * fs * 1.6))
  }
  g.restore()
}

/** 小标签（s3 的 FIG / A / B）：纸色底 + 强调色等宽字，贴在窗口左上角里面 */
function tagChip(g: Ctx, b: Box, text: string, px: number, pal: Pal): void {
  if (!text) return
  setF(g, px, 600, 'mono')
  spacing(g, px * 0.08)
  const w = g.measureText(text).width + px * 0.9
  const h = px * 1.6
  const x = b.x + px * 0.5
  const y = b.y + px * 0.5
  g.fillStyle = rgba(pal.paper, 0.92)
  g.fillRect(x, y, w, h)
  g.fillStyle = pal.accent
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.fillText(text, x + px * 0.45, y + h / 2)
  spacing(g, 0)
}

/** 实验笔记的墨色窗口边框，贴近字幕时收进窗内。 */
function regMarks(g: Ctx, b: Box, arm: number, color: string, lw: number, alpha: number, bandY: number): void {
  if (alpha <= 0.003 || arm <= 0.5) return
  const offset = b.y + b.h + arm * 0.35 + lw > bandY ? -arm * 0.35 : arm * 0.35
  g.save()
  g.globalAlpha *= alpha
  outlineLabel(g, { x: b.x - offset, y: b.y - offset, w: b.w + offset * 2, h: b.h + offset * 2 },
    color, arm * 0.85, lw)
  g.restore()
}

// ── 画法 ──────────────────────────────────────────────────────────────

function paintWindowTrim(g: Ctx, b: Box, d: number, H: number, band: number, alpha: number, photo: boolean, color: string, accent: string): void {
  g.save()
  g.globalAlpha *= alpha
  g.beginPath()
  g.rect(0, 0, g.canvas.width, band)
  g.clip()
  g.fillStyle = color
  if (photo) {
    const edge = Math.min(d, H * 0.023)
    roundedFill(g, { x: b.x - edge, y: b.y - edge, w: b.w + edge * 2, h: b.h + edge * 2.5 }, H * 0.020 + edge)
    g.fillStyle = accent
    g.beginPath()
    g.arc(b.x + b.w * 0.5, b.y - edge * 0.55, edge * 0.31, 0, Math.PI * 2)
    g.fill()
  } else {
    const w = Math.min(b.w * 0.4, d * 8)
    rrPath(g, { x: b.x + b.w * 0.08, y: b.y - d, w, h: d * 1.5 }, d * 0.5)
    g.fill()
  }
  g.restore()
}

function makePainter(s: Eb1DeckStyle): Eb3Painter {
  return (work, ctx, box, item, v, tools) => {
    const { W, H } = frameOf(work)
    if (W < 8 || H < 8) return
    const d = DEF[s]
    const t = timeOf(item)
    const dur = Math.max(0.5, item.duration ?? 10)
    const rows = parseDeckBeats(str(v, 'beats', ''))
    const morph = clamp(num(v, 'morphSec', d.morphSec), 0.05, 3)
    const st = deckStateAt(rows, t, morph)
    // A short intentional beat must finish before the next transition begins.
    if((s==='s1'||s==='s3')&&v.ease==='glide'&&st.beat&&!st.beat.hard&&st.k<1&&Number.isFinite(st.next))
      st.k=c01(st.age/Math.min(morph,Math.max(.001,st.next-st.beat.t)))
    // 让位：画面原样透过，给整屏换版式的零件
    if (st.to === 'x') return
    const snap = tools.snapshot('eb1deck', work)
    if (!snap) return
    const content = hostContent(snap, item.clipId)
    const depth = s==='s2' && W<H && bool(v,'sceneDepth',false) && bool(v,'fullBleed',false)
    const notebookGlide = s==='s3' && verticalSlot(W/H) && v.ease==='glide'
    const soft = notebookGlide || (depth || s==='s1' && bool(v,'splitReading',false)) && bool(v,'softFraming',false)
    const focus = {...hostFocus(item.face, content, box),softBounds:soft}
    const fixed=fixedDiagram(st.beat?.arg)
    const fixedPrevious=fixedDiagram(st.prev?.arg)
    const profile = liveProfile(s)
    const stage = windowStage(s)
    const cute = kawaiiStyle(s)
    if (profile || stage || cute || s === 's33') {
      const pick = st.to === 'mat' || st.to === 'pair' ? pickMaterial(v, t, v.nativeReading === true ? undefined : 0.0001) : null
      const pict = pick ? pictAt(tools, pick.path) : null
      const pal = { paper: colorOf(v, 'paper', d.paper), ink: d.ink, ink2: d.ink2, accent: d.accent }
      const wideRecruit = s === 's33' && W / H >= 1.07
      const host = (dst: Box, zoom: number) => {
        const framing = wideRecruit && !focus.known ? { ...focus, fy: focus.fy - .085 } : focus
        const live = (profile || stage) && v.nativeReading === true && verticalSlot(W / H) && framing.measured
        const at = live
          ? liveHostFaceAt(framing.fy, content.w / content.h, dst.w / Math.max(1, dst.h), zoom, dst.h / H)
          : wideRecruit ? .54 : .43
        const pose = live && dst.h > H * .46 ? { ...framing, softBounds: true } : framing
        drawHost(ctx, snap, content, dst, deckFocus(content, dst, pose, zoom, at), { zoom })
      }
      const material = (dst: Box, zoom: number) => {
        ctx.save(); ctx.beginPath(); ctx.rect(dst.x, dst.y, dst.w, dst.h); ctx.clip()
        const inspect=profile==='focus'&&fixed&&W<H?inspectView(v,pick?.index??0):undefined
        if(inspect&&pict)notebookObservation(ctx,pict,dst,inspect,zoom,pal,H)
        else matContent(ctx, pict, dst, fixed?'evidence':str(v, 'matFit', 'cover'), fixed?1:zoom, pal, H)
        ctx.restore()
      }
      if (s === 's33') paintRecruit(ctx, W, H, t, dur, st, v, Boolean(pict), host, material)
      else if (stage) paintWindowStage(ctx, W, H, t, dur, st, v, Boolean(pict), host, material, stage)
      else if (profile || cute) {
        const reading=v.nativeReading===true && verticalSlot(W/H)
        const isPair=(name?:DeckState)=>name==='mat'||name==='pair'
        const prev=reading&&isPair(st.prev?.state)&&isPair(st.to)&&st.age<morph
          ?pickMaterial(v, Math.max(0,(st.beat?.t??t)-.012),0):null
        const outgoing=prev&&prev.path!==pick?.path?pictAt(tools,prev.path):null
        const layer=(dst:Box,zoom:number)=>{
          if(outgoing&&pict){
            const f=c01(st.age/Math.max(.08,Math.min(.33,morph)))
            if(f<1) {
              ctx.save()
              ctx.beginPath();ctx.rect(dst.x,dst.y,dst.w,dst.h);ctx.clip()
              const priorZoom = cute && st.prev && st.beat
                ? kawaiiLensZoom(st.beat.t - st.prev.t, num(v, 'matPush', .13))
                : zoom
              const outgoingView=profile==='focus'&&fixedPrevious&&W<H?inspectView(v,prev?.index??0):undefined
              if(outgoingView)notebookObservation(ctx,outgoing,dst,outgoingView,priorZoom,pal,H)
              else matContent(ctx,outgoing,dst,fixedPrevious?'evidence':str(v,'matFit','cover'),fixedPrevious?1:priorZoom,pal,H)
              ctx.globalAlpha*=f*f*(3-2*f)
              material(dst,zoom)
              ctx.restore()
              return
            }
          }
          material(dst,zoom)
        }
        if (cute) {
          paintKawaii(ctx, W, H, t, dur, st, v, Boolean(pict), host, layer, cute, rows[st.index+1]?.state)
        } else if (profile) {
          const paint = str(v, 'direction', 'classic') === 'rework' ? paintDirectedLiveEdit : paintLiveEdit
          const continuation=reading&&st.to===rows[st.index+1]?.state&&isPair(st.to)
          paint(ctx, W, H, t, dur, continuation?{...st,next:st.next+morph}:st, v, Boolean(pict), host, layer, profile)
        }
      }
      return
    }
    const kind = illustratedKind(s)
    if (kind) {
      const isMedia = (state: DeckState): boolean => state === 'mat' || state === 'pair'
      const frameExact = kind === 'risograph' || kind === 'foldout' || kind === 'woodland' || kind === 'threadwork'
      const active = isMedia(st.to) ? pickMaterial(v, t, frameExact && v.nativeReading !== true ? 0 : undefined) : null
      const older = isMedia(st.from) && st.age < morph ? pickMaterial(v, Math.max(0, (st.beat?.t ?? t) - 0.01), 0) : null
      const current = active ? pictAt(tools, active.path) : null
      const previous = older ? pictAt(tools, older.path) : null
      const pal: Pal = { paper: colorOf(v, 'paper', d.paper), ink: colorOf(v, 'ink', d.ink), ink2: colorOf(v, 'ink2', d.ink2), accent: colorOf(v, 'accent', d.accent) }
      paintIllustratedDeck(ctx, W, H, kind, st, t, morph, v, Boolean(current), Boolean(previous), {
        host: (dst, zoom) => drawHost(ctx, snap, content, dst, deckFocus(content, dst, focus, zoom, W < H && dst.y > H * .67 ? .32 : .42), { zoom }),
        material: (dst, zoom, old) => {
          const protect=old?fixedPrevious:fixed
          matContent(ctx, old ? previous : current, dst, protect?'evidence':str(v, 'matFit', 'cover'), protect?1:zoom, pal, H)
        }
      })
      return
    }
    if (s === 's16') {
      const pick = st.to === 'mat' || st.to === 'pair' ? pickMaterial(v, t) : null
      const pict = pick ? pictAt(tools, pick.path) : null
      const pal: Pal = { paper: colorOf(v, 'paper', d.paper), ink: d.ink, ink2: d.ink2, accent: d.accent }
      paintMotionMatch(ctx, W, H, t, dur, st.age, st.next - t, v, Boolean(pict),
        (dst, zoom, detail) => drawHost(ctx, snap, content, dst, deckFocus(content, dst, focus, zoom, detail ? -.18 : 0.42), { zoom }),
        (dst, fit, zoom) => matContent(ctx, pict, dst, fixed?'evidence':fit, fixed?1:zoom, pal, H), {
        arg: st.beat?.arg,
        carryArg: st.to === 'talk' ? st.prev?.arg : undefined,
        previousMaterial: st.prev?.state === 'mat' || st.prev?.state === 'pair',
        nextMaterial: rows[st.index + 1]?.state === 'mat' || rows[st.index + 1]?.state === 'pair'
      })
      return
    }
    const aspect = W / H
    const band = eb1DeckBand(aspect) * H
    const ease = str(v, 'ease', DEFAULT_EASE[s])
    const over = clamp(num(v, 'backAmt', 0.04), 0, 0.3)
    const reading=s==='s1' && bool(v,'splitReading',false) && portraitReading.accepts(aspect)
    const insert=(state:DeckState)=>state==='mat'||state==='pair'
    const incoming=insert(st.to)
    const outgoing=insert(st.from)
    const pose=incoming ? st.beat : st.prev
    const left = (str(v, 'hostSide', DEFAULT_SIDE[s]) === 'left') !==
      (reading && (incoming||outgoing) && pose?.arg==='left')
    const width=clamp(num(v,'lowerWidth',.416),.36,.44)
    const geoOpts: Eb1LerpOpts = {
      splitReading:reading, lowerWidth:width,
      captionBelow:s==='s1'&&bool(v,'captionBelow',false),
      hostSide: left ? 'left' : 'right',
      editorial: bool(v, 'editorial', false),nativeReading:bool(v,'nativeReading',false),
      hostScale: num(v, 'hostScale', 1),
      closeInset: num(v, 'closeInset', CLOSE_INSET[s]),
      frameBottom: num(v, 'frameBottom', 0.085),
      ease,
      backAmt: over
    }
    if (s === 's2') {
      geoOpts.tinySize = num(v, 'tinySize', 1)
      geoOpts.fullBleed = bool(v, 'fullBleed', false)
    }
    // s1 竖屏的纸条压画：talk 行写了 slip-l / slip-r / slip-up
    const slipOn = eb1HasSlip(s, aspect)
    const slipOfBeat = (b: { state: DeckState; arg: string } | null): Eb1Slip | undefined => (slipOn && b && b.state === 'talk' ? eb1SlipOf(b.arg) : undefined)
    const toSlip = slipOfBeat(st.beat)
    const fromSlip = st.prev && st.from === 'talk' ? slipOfBeat(st.prev) : undefined
    if (slipOn) {
      geoOpts.slipPad = num(v, 'slipPad', 0.014)
      geoOpts.slipInset = num(v, 'slipInset', 0.06)
    }
    const edition = (geoOpts.editorial || s === 's13' || s === 's14' || s === 's15') ? editorialDesign(`fx-eb1-${s}`) : undefined
    const geo = eb1DeckLerp(s, st.from, st.to, st.k, aspect, { ...geoOpts, fromSlip, toSlip })
    const pal: Pal = { paper: colorOf(v, 'paper', d.paper), ink: colorOf(v, 'ink', d.ink), ink2: colorOf(v, 'ink2', d.ink2), accent: colorOf(v, 'accent', d.accent) }
    const px = (r: Rect): Box => rectPx(r, W, H)
    const lw = Math.max(0.6, (1.5 * H) / 1080)

    // 开场：纸面先在，真人窗晚 25% 入场（升起 / 淡入 / 侧滑），装饰前半段淡入
    const openSec = clamp(num(v, 'openSec', d.openSec), 0, 5)
    const openStyle = str(v, 'openStyle', 'rise')
    const kOpen = openSec > 0.01 && openStyle !== 'none' ? c01(t / openSec) : 1
    const eOpen = kOpen >= 1 ? 1 : deckEase(ease, (kOpen - 0.25) / 0.75, over)
    const lift = {
      dx: openStyle === 'slide' ? (1 - eOpen) * 0.06 * W * (left ? -1 : 1) : 0,
      dy: openStyle === 'rise' ? (1 - eOpen) * 0.03 * H : 0,
      a: kOpen >= 1 ? 1 : c01(eOpen)
    }
    const chromeA = kOpen >= 1 ? 1 : smooth(kOpen / 0.5)

    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    const page = roundedPage(ctx, v, W, H, pal.paper, pal.ink)
    const tex = paperTexture(s, v, W, H)
    if (tex) ctx.drawImage(tex, 0, 0, W, H)
    else {
      ctx.fillStyle = pal.paper
      ctx.fillRect(0, 0, W, H)
    }
    const chap = chapterInfo(s, rows, t, v)
    // 近景时收起书签和手写日期。
    const closeW = st.to === 'close' ? smooth(st.k) : st.from === 'close' ? 1 - smooth(st.k) : 0
    // s2 反差字卡：进 title 0.12 秒淡入、离开 title 0.12 秒淡出；字卡盖住时装饰收掉
    const cardA = s === 's2' ? (st.to === 'title' ? (st.from === 'title' ? 1 : c01(st.age / 0.12)) : st.from === 'title' && st.beat ? 1 - c01(st.age / 0.12) : 0) : 0
    const matW = st.to === 'mat' ? (st.from === 'mat' ? 1 : smooth(st.k)) : st.from === 'mat' ? 1 - smooth(st.k) : 0
    if (s === 's7' || s === 's9' || paperEdition(s)) {
      ctx.save()
      ctx.globalAlpha *= chromeA * (1 - closeW)
      if (edition === 'kitchen' || edition === 'botanical' || edition === 'clinic') {
        editorialPaper(edition, ctx, W, H, geo.host, geo.mat, pal, colorOf(v, 'motifColor', paperMotifColor(s as 's10' | 's11' | 's12')), clamp(num(v, 'motifScale', 1), 0, 2))
      } else if (paperEdition(s)) drawEdition(s, ctx, geo, v, pal, W, H)
      else drawPaperDetails(s, ctx, geo, v, pal, W, H, t)
      ctx.restore()
    }
    // 只画纸：真人由抠像层盖上来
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
    // 深色底（s4 / s6）的投影用黑色，不用浅色墨（浅色投影在深底上像发光）
    const hostAlpha = s === 's3' && !notebookGlide ? notebookHostAlpha(st.from, st.to, st.k, aspect) : (geo.hostA??1)
    const hostO: HostO = { zoom, faceAt, radius, shadow, warm, alpha: lift.a * hostAlpha, paper: pal.paper, ink: s === 's4' || s === 's6' ? '#000000' : pal.ink, H }

    // 素材：起点 ≤ 当前时刻的最后一张，在这一段里慢推
    // The interpolated rectangle still exists on exit. Looking up an incoming
    // image from it reselects the same last slot and suppresses its outgoing plate.
    const pick = (depth ? incoming : !!geo.mat) ? pickMaterial(v, t, (depth || s === 's3' || s === 's4' || geoOpts.nativeReading || (s==='s1'&&ease==='glide')) ? .00051 : geoOpts.fullBleed ? 0.0001 : 0.05) : null
    const pict = pick ? pictAt(tools, pick.path) : null
    // Don't restart the slow push on a held frame. Keep the previous plate
    // available for a short overlap, including at the former 8-slot boundary.
    const mixTime=reading||depth||s==='s3'||geoOpts.nativeReading?clamp(num(v,'materialBlendSec',s==='s3'?0:depth?.36:.42),0,.8):0
    const mixing=(depth||!!pick && incoming) && outgoing && !st.beat?.hard && st.age<mixTime && !!st.prev
    const prior=mixing ? pickMaterial(v,(st.beat?.t??0)-.003,.00051) : null
    const priorPict=prior && prior.path!==pick?.path ? pictAt(tools,prior.path) : null
    const mix=priorPict && pict ? smooth(st.age/Math.max(.001,mixTime)) : 1
    const beatT = st.beat?.t ?? 0
    const span = Math.max(1, Math.min(Number.isFinite(st.next) ? st.next - beatT : dur - beatT, 12))
    const push=clamp(num(v,'matPush',.03),0,.5)
    // In a viewfinder or reaction insert the trigger may be at one edge
    // and the response at the other. Retain both through the iris opening.
    const actionArg=(incoming?st.beat:st.prev)?.arg
    const safeAction=(s==='s14'||s==='s15') && (actionArg==='solo-safe'||actionArg==='action-safe')
    const actionView=s==='s14'&&safeAction&&W<H?inspectView(v,pick?.index??0):undefined
    const zMat = safeAction && !actionView ? 1 : 1 + push * ((reading||notebookGlide)&&outgoing&&!incoming?1:smooth(st.age / span))
    const dissolve = priorPict && mix < 1 ? { previous: priorPict, previousZoom: safeAction ? 1 : 1 + push, mix } : undefined
    // Cross the reading lane by dissolving between two anchored poses. A
    // translation through the middle would run the speaker's face over text.
    const exchanging=(reading||notebookGlide) && incoming!==outgoing && st.k<1 && ease==='glide'
    const join=exchanging ? (incoming?st.k:1-st.k) : (incoming?1:0)
    if(exchanging)geo.matA=smooth(join/.51)
    const fit = safeAction ? 'evidence' : str(v, 'matFit', 'cover')
    const matShade = clamp(num(v, 'matShade', d.matShade), 0, 1)

    const entering = st.to === 'title' && st.from !== 'title' && !!st.beat
    const out = Number.isFinite(st.next) ? c01((st.next - t) / 0.3) : 1
    const capA = (st.to === 'mat' || st.to === 'pair' ? c01((st.age - morph * 0.6) / 0.3) : 0) * out * lift.a
    const caption = str(v, 'caption', '').trim()
    const pairText = caption.split('/').map((x) => x.trim())

    if ((s === 's14' || s === 's15') && st.to === 'mat' && (st.beat?.arg === 'solo'||st.beat?.arg==='solo-safe') && pict) {
      // 素材独占镜头。版式不在剪切点前后移动，口播声继续在原轨。
      const b = px([0.042, 0.05, 0.958, band / H - 0.022])
      const irisSec = s === 's14' ? clamp(num(v, 'irisSec', 0.55), 0, 2.5) : 0
      const aperture = irisSec > 0 ? 0.12 + 0.88 * smooth(st.age / irisSec) : 1
      ctx.save()
      if (aperture < 1) {
        const w = b.w * aperture
        rrPath(ctx, { ...b, x: b.x + (b.w - w) / 2, w }, radius)
        ctx.clip()
      }
      matWindow(ctx, pict, b, { fit, z: zMat, radius, shade: matShade, alpha: 1, scale: 1, pal, H, dissolve, view:actionView })
      ctx.restore()
      page.finish()
      ctx.restore()
      return
    }

    const args: S7Args = { snap, content, focus, hostO, pict, fit, zMat, dissolve, matShade, radius, st, morph, ease, over, lift, kOpen, openSec, t, W, H, entering, chap, caption, pairText, capA }
    if (s === 's7') paintS7(ctx, geo, v, pal, args)
    else if (depth && st.to!=='pair' && st.from!=='pair') {
      const title=rows.filter(r=>r.state==='title' && r.t<=t+1e-6).length-1
      paintPortraitS2(ctx,v,pal,{...args,cardA,left,aspect,out},geo,priorPict,prior?.index??0,pick?.index??0,span,title)
    }
    else if (s === 's2') paintS2(ctx, geo, v, pal, { ...args, cardA, left, aspect, out })
    else if (s === 's4') paintS4(ctx, geo, v, pal, { ...args, dur, matW, out, pickIndex: pick?.index ?? 0, pageDelay: st.from === 'mat' || st.from === 'pair' ? morph * 0.85 : 0 })
    else if (s === 's6') paintS6(ctx, geo, v, pal, { ...args, dur, out, pageDelay: st.from === 'mat' || st.from === 'pair' ? morph * 0.85 : 0 })
    else {
      const newTrim = s === 's5' || s === 's8'
      const paintTrim = (b: Box, alpha: number): void => {
        if (!newTrim) return
        const d = clamp(num(v, 'trimSize', s === 's8' ? 0.016 : 0.012), 0, 0.04) * H
        if (d <= 0) return
        paintWindowTrim(ctx, b, d, H, band, alpha, s === 's8', colorOf(v, 'trimColor', s === 's8' ? '#FFF8EC' : '#CFE0D8'), pal.accent)
      }
      if (geo.mat && geo.matA > 0.003) paintTrim(shiftBox(px(geo.mat), lift.dx, lift.dy), geo.matA * lift.a)
      if (geo.mat && geo.matA > 0.003 && (s !== 's3' && !(s==='s1'&&ease==='glide') || pict)) {
        const material = shiftBox(px(geo.mat), lift.dx, lift.dy)
        const irisSec = s === 's14' ? clamp(num(v, 'irisSec', 0.55), 0, 2.5) : 0
        const aperture = irisSec > 0 && (st.to === 'mat' || st.to === 'pair') ? smooth(st.age / irisSec) : 1
        ctx.save()
        if (aperture < 1) {
          const width = material.w * (0.12 + 0.88 * aperture)
          const clip = { ...material, x: material.x + (material.w - width) / 2, w: width }
          rrPath(ctx, clip, radius)
          ctx.clip()
        }
        const matOpts={fit:notebookGlide&&fit==='contain'?'context':fit,z:zMat,radius,shade:matShade,alpha:geo.matA*lift.a,scale:.96+.04*geo.matA,pal,H}
        const observation=s==='s3'&&fit==='evidence'
        if(priorPict && mix<1)matWindow(ctx,priorPict,material,{...matOpts,z:1+push,view:observation?notebookView(v,prior?.index??0):undefined})
        matWindow(ctx,pict,material,{...matOpts,shade:mix<1?0:matShade,alpha:matOpts.alpha*mix,view:observation?notebookView(v,pick?.index??0):actionView})
        ctx.restore()
      }
      const hb = shiftBox(px(geo.host), lift.dx, lift.dy)
      paintTrim(hb, hostO.alpha)
      // A talk illustration starts at the return beat. Wait for its own
      // column instead of drawing it into the outgoing split for a few frames.
      if(reading && (incoming||exchanging||st.to==='talk') && !(exchanging&&st.to==='talk')){
        const rect=portraitReading.box(left,width)
        const plain=!incoming && st.to==='talk' && !exchanging
        const artBox:Rect=plain?[.543,.668,.932,.907]:rect.art
        // A vertical keyword column has its own text. Keep illustration out
        // of the caption and presenter areas even at maximum art size.
        const inkAlpha=plain ? smooth((st.age-morph)/.34)*out : smooth((join-.37)/.63)
        if(!toSlip&&!fromSlip && (!plain||!st.prev||st.k>=.5))paintPageMargin(ctx,px(artBox),
          str(v,'marginArt',''),t,inkAlpha*lift.a*clamp(num(v,'artAlpha',.92),0,1),
          clamp(num(v,'artSize',.98),.58,1),clamp(num(v,'artMotion',1),0,2),
          colorOf(v,'artBlue','#46899B'),colorOf(v,'artGold','#D77A43'))
      }
      if(reading && !exchanging && st.to==='talk' && !toSlip){
        paintReadingInset(ctx,px([.054,.655,.514,.94]),str(v,'readingInsets',''),t,
          lift.a*clamp(num(v,'insetAlpha',.96),0,1),clamp(num(v,'insetFade',.38),.18,.65),
          clamp(num(v,'artMotion',1),0,2),colorOf(v,'artBlue','#46899B'),colorOf(v,'artGold','#D77A43'),
          pal.ink,str(v,'layerNames','上层水/下层水'))
      }
      if(exchanging){
        const drawPose=(state:DeckState,alpha:number,scale:number)=>{
          const r=eb1DeckGeom(s,state,aspect,{...geoOpts,slip:state===st.to?toSlip:fromSlip}).host
          if(!r||alpha<.001)return
          const b=shiftBox(px(r),lift.dx,lift.dy)
          const dst={x:b.x+b.w*(1-scale)*.5,y:b.y+b.h*(1-scale)*.5,w:b.w*scale,h:b.h*scale}
          hostWindow(ctx,snap,content,focus,dst,{...hostO,alpha:hostO.alpha*alpha})
        }
        drawPose(incoming?st.from:st.to,1-smooth(join/.545),1-(soft?.026:.046)*smooth(join/.56))
        drawPose(incoming?st.to:st.from,smooth((join-.47)/.53),1-(soft?.042:.075)*(1-smooth((join-.41)/.59)))
      }else hostWindow(ctx, snap, content, focus, hb, hostO)
      if (toSlip || fromSlip) {
        // 进：切到写了纸条的 talk 行，跟版式过渡一起滑进来；出：从那一行切走，同样的时长滑出去
        const dir = (toSlip ?? fromSlip) as Eb1Slip
        // 进场按这一行开始后的时长算（不用 st.k：片段 0 秒那一行的 k 直接是 1，纸条就不滑了）
        const e = toSlip ? (fromSlip === toSlip ? 1 : deckEase('smooth', c01(st.age / morph))) : 1 - deckEase('smooth', st.k)
        const r = toSlip ? geo.slip : eb1DeckGeom(s, 'talk', aspect, { ...geoOpts, slip: fromSlip }).slip
        if (r)
          paintSlip(ctx, shiftBox(px(r), lift.dx, lift.dy), dir, e, {
            paper: pal.paper,
            ink: pal.ink,
            accent: pal.accent,
            alpha: clamp(num(v, 'slipAlpha', 0.95), 0, 1) * lift.a,
            radius: clamp(num(v, 'slipRadius', 0.012), 0, 0.05) * H,
            shadow: clamp(num(v, 'slipShadow', 0.45), 0, 1),
            travel: clamp(num(v, 'slipTravel', 0.5), 0, 1.2),
            rule: clamp(num(v, 'slipRule', 2), 0, 8),
            W,
            H
          }, { box: hb, radius })
      }
      if (edition === 'daylog' || edition === 'portal' || edition === 'reaction') {
        ctx.save()
        ctx.globalAlpha *= lift.a
        outlineLabel(ctx, hb, rgba(pal.accent, 0.56), radius, H * 0.002)
        if (geo.mat && geo.matA > 0.003) {
          ctx.globalAlpha *= geo.matA
          outlineLabel(ctx, shiftBox(px(geo.mat), lift.dx, lift.dy), rgba(pal.accent, 0.48), radius, H * 0.002)
        }
        ctx.restore()
      }
      // s1 章节：真人窗淡到纸色再淡回，盖住剪切点
      if (s === 's1' && entering) {
        const fs = clamp(num(v, 'fadeSec', 0.25), 0.05, 2)
        const a = st.age < fs ? st.age / fs : 1 - (st.age - fs) / fs
        if (a > 0.003) {
          ctx.save()
          ctx.globalAlpha *= smooth(a)
          ctx.fillStyle = pal.paper
          rrPath(ctx, hb, radius)
          ctx.fill()
          ctx.restore()
        }
      }
      if (s === 's3') {
        const marks = (x: DeckState): boolean => x === 'talk' || x === 'wide' || x === 'close' || x === 'title'
        if (!exchanging && bool(v, 'regMarks', true) && marks(st.to)) {
          const a = (marks(st.from) ? 1 : smooth(st.k)) * hostO.alpha
          regMarks(ctx, hb, clamp(num(v, 'regSize', 0.022), 0, 0.2) * H, colorOf(v, 'regColor', '#C8473A'), lw, a, band)
        }
        if (geo.mat && geo.matA > 0.003 && pict) {
          const mb = shiftBox(px(geo.mat), lift.dx, lift.dy)
          ctx.save()
          ctx.globalAlpha *= geo.matA * lift.a
          if (st.to === 'pair') {
            tagChip(ctx, mb, str(v, 'tagA', 'A'), 0.022 * H, pal)
            ctx.globalAlpha *= hostAlpha
            if (!verticalSlot(aspect)) tagChip(ctx, hb, str(v, 'tagB', 'B'), 0.022 * H, pal)
          } else tagChip(ctx, mb, str(v, 'fig', 'FIG. #').replace(/#/g, String((pick?.index ?? 0) + 1).padStart(2, '0')), 0.016 * H, pal)
          ctx.restore()
        }
      }
      if (st.to === 'mat' && geo.caption && edition !== 'botanical' && edition !== 'daylog' && edition !== 'portal' && edition !== 'reaction') captionText(s, ctx, px(geo.caption), caption, pal, H, W, false, capA)
      if (st.to === 'pair' && geo.caption && geo.caption2) {
        const [l, r] = geo.caption[0] <= geo.caption2[0] ? [geo.caption, geo.caption2] : [geo.caption2, geo.caption]
        captionText(s, ctx, px(l), pairText[0] ?? '', pal, H, W, true, capA)
        captionText(s, ctx, px(r), pairText[1] ?? '', pal, H, W, true, capA)
      }
    }
    // 从带素材窗的版式进章节页：等素材窗收掉再写章节字，不叠在素材上
    const pageDelay = st.from === 'mat' || st.from === 'pair' ? morph * 0.85 : 0
    if (st.to === 'title' && geo.column && s !== 's2' && s !== 's4' && s !== 's6') {
      const age = entering ? st.age - pageDelay : 9
      const column = shiftBox(px(geo.column), lift.dx, lift.dy)
      if (edition) editorialChapter(edition, ctx, column, chap, pal, H, smooth((age - (entering ? morph * 0.68 : 0)) / 0.55) * out)
      else chapterPage(s, ctx, column, chap, v, pal, H, W, age, out, t)
    }
    page.finish()
    ctx.restore()
  }
}

type S7Args = {
  dissolve?: MaterialDissolve
  snap: HTMLCanvasElement
  content: Box
  focus: Focus
  hostO: HostO
  pict: Pict | null
  fit: string
  zMat: number
  matShade: number
  radius: number
  st: ReturnType<typeof deckStateAt>
  morph: number
  ease: string
  over: number
  lift: { dx: number; dy: number; a: number }
  kOpen: number
  openSec: number
  t: number
  W: number
  H: number
  entering: boolean
  chap: Chap
  caption: string
  pairText: string[]
  capA: number
}

/** s7 手帐：素材拍立得 → 真人拍立得（入场转 −3° 回正、落定后胶带「贴」上；章节处揭起飞出再落下） */
function paintS7(g: Ctx, geo: Eb1DeckGeom & { matA: number }, v: MotionValues, pal: Pal, o: S7Args): void {
  const { W, H, st } = o
  const px = (r: Rect): Box => rectPx(r, W, H)
  const tilt = clamp(num(v, 'tilt', 0), -10, 10) * DEG
  const frameColor = colorOf(v, 'frameColor', '#FFFDF8')
  const look = str(v, 'tape', 'stripe')
  const ek = st.k < 1 ? c01(deckEase(o.ease, st.k, o.over)) : 1
  const eo = o.kOpen < 1 ? c01(deckEase(o.ease, (o.kOpen - 0.25) / 0.75, o.over)) : 1
  let rot = tilt - 3 * DEG * Math.min(1, 1 - ek + (1 - eo))
  let dx = o.lift.dx
  let dy = o.lift.dy
  let alpha = o.hostO.alpha
  // 落定的时刻：胶带在落定后 0.1 秒用 0.18 秒压扁回弹贴上
  let settle = Infinity
  if (o.kOpen < 1) settle = o.t - o.openSec
  else if (st.beat && st.from !== st.to && !(st.index === 0 && st.beat.t <= 1e-3)) settle = st.age - o.morph
  if (o.entering && geo.hostA===undefined) {
    const a = st.age
    if (a < 0.35) {
      const e = (a / 0.35) * (a / 0.35)
      dx += e * 0.22 * W
      dy -= e * 0.32 * H
      rot += e * 10 * DEG
      alpha *= 1 - e
    } else if (a < 0.85) {
      const e = c01(deckEase('back', (a - 0.35) / 0.5, 0.04))
      dy -= (1 - e) * 0.06 * H
      rot -= 3 * DEG * (1 - e)
      alpha *= c01((a - 0.35) / 0.12)
    }
    settle = Math.min(settle, a - 0.85)
  }
  const tapeK = c01((settle - 0.1) / 0.18)
  const lay = st.to === 'title' ? 'talk' : st.to
  const tapes = (frame: Box, list: Array<[number, number, number, string]>, size: number): void => {
    if (look === 'none' || tapeK <= 0.003) return
    const sq = 1 + 0.22 * (1 - c01(deckEase('back', tapeK, 0.1)))
    const th = 0.034 * H * size
    const len = Math.min(0.14 * H * size, frame.w * 0.34)
    list.forEach(([fx, fy, r, color], i) => {
      g.save()
      g.globalAlpha *= c01(tapeK * 2)
      washi(g, frame.x + frame.w * fx, frame.y + frame.h * fy, len * sq, th * sq, r, color, { look: look as TapeLook, alpha: 0.86, seed: 3 + i, shadow: 0.004 * H })
      g.restore()
    })
  }
  const t1 = colorOf(v, 'tapeColor', '#F6C9A8')
  const t2 = colorOf(v, 'tapeColor2', '#BCD8E8')
  const strip = (frame: Box, photo: Box): Box => ({ x: frame.x, y: photo.y + photo.h, w: frame.w, h: frame.y + frame.h - (photo.y + photo.h) })
  const [leftText, rightText] = o.pairText

  if (geo.mat && geo.matFrame && geo.matA > 0.003) {
    const sc = 0.96 + 0.04 * geo.matA
    const grow = (b: Box, c: Box): Box => ({ x: c.x + c.w / 2 + (b.x - c.x - c.w / 2) * sc, y: c.y + c.h / 2 + (b.y - c.y - c.h / 2) * sc, w: b.w * sc, h: b.h * sc })
    const f0 = shiftBox(px(geo.matFrame), o.lift.dx, o.lift.dy)
    const fb = grow(f0, f0)
    const pb = grow(shiftBox(px(geo.mat), o.lift.dx, o.lift.dy), f0)
    const size = fb.h / (0.745 * H)
    polaroid(
      g,
      fb,
      pb,
      { rot: -tilt * 0.6, alpha: geo.matA * o.lift.a, dx: 0, dy: 0, color: frameColor, radius: o.radius, shadow: o.matShade, ink: pal.ink, H },
      () => mountedContent(g, o.pict, pb, o.fit, o.zMat, pal, H, o.dissolve),
      () => {
        tapes(fb, [[0.5, 0.005, -0.05, t2]], size)
        const sb = strip(fb, pb)
        const hostRight = (geo.hostFrame?.[0] ?? 1) > (geo.matFrame?.[0] ?? 0)
        const text = st.to === 'pair' ? ((hostRight ? leftText : rightText) ?? '') : o.caption
        if (sb.h > 0.012 * H) captionText('s7', g, sb, text, pal, H, W, true, o.capA)
      }
    )
  }
  if (!geo.host || !geo.hostFrame) return
  const frame = shiftBox(px(geo.hostFrame), dx, dy)
  const photo = shiftBox(px(geo.host), dx, dy)
  const size = frame.h / (0.745 * H)
  polaroid(
    g,
    frame,
    photo,
    { rot, alpha, dx: 0, dy: 0, color: frameColor, radius: o.radius, shadow: o.hostO.shadow, ink: pal.ink, H },
    () => {
      drawHost(g, o.snap, o.content, photo, deckFocus(o.content, photo, o.focus, o.hostO.zoom, o.hostO.faceAt), { zoom: o.hostO.zoom })
      warmOver(g, photo, 0, o.hostO.warm)
    },
    () => {
      if (lay === 'close')
        tapes(frame, [
          [0.3, 0.004, -0.06, t1],
          [0.7, 0.004, 0.07, t2]
        ], 1)
      else if (lay === 'mat' || lay === 'pair') tapes(frame, [[0.5, 0.005, 0.05, t1]], size)
      else
        tapes(frame, [
          [0.1, 0.02, -0.62, t1],
          [0.9, 0.02, 0.62, t2]
        ], size)
      const sb = strip(frame, photo)
      if (sb.h > 0.012 * H) {
        const hostRight = (geo.hostFrame?.[0] ?? 1) > (geo.matFrame?.[0] ?? 0)
        const pairT = st.to === 'pair' ? ((hostRight ? rightText : leftText) ?? '') : ''
        captionText('s7', g, sb, pairT || str(v, 'kicker', DEF.s7.kicker), pal, H, W, true, pairT ? o.capA || 0 : 1)
      }
    }
  )
}

/** s2 / s4 / s6 画法在 S7Args 之外要用的 */
type DeckArgs = S7Args & { cardA?: number; left?: boolean; aspect?: number; out?: number; dur?: number; matW?: number; pickIndex?: number; pageDelay?: number }

const talkLikeState = (x: DeckState): boolean => x === 'talk' || x === 'wide' || x === 'title' || x === 'cards' || x === 'cover'

/** mat / pair 的图注（generic 分支同一套写法） */
function deckCaptions(s: Eb1DeckStyle, g: Ctx, geo: Eb1DeckGeom, pal: Pal, o: DeckArgs, matOneLine: boolean): void {
  const { W, H, st } = o
  if (st.to === 'mat' && geo.caption) captionText(s, g, rectPx(geo.caption, W, H), o.caption, pal, H, W, matOneLine, o.capA)
  if (st.to === 'pair' && geo.caption && geo.caption2) {
    const [l, r] = geo.caption[0] <= geo.caption2[0] ? [geo.caption, geo.caption2] : [geo.caption2, geo.caption]
    captionText(s, g, rectPx(l, W, H), o.pairText[0] ?? '', pal, H, W, true, o.capA)
    captionText(s, g, rectPx(r, W, H), o.pairText[1] ?? '', pal, H, W, true, o.capA)
  }
}

/** 逐字从左往右淡入：k = 整行进度（0..1），每个字用 soft 的进度淡入 */
function revealLine(g: Ctx, text: string, x: number, y: number, k: number, soft = 0.35): void {
  const chars = Array.from(text)
  const n = Math.max(1, chars.length)
  let cx = x
  chars.forEach((ch, i) => {
    const a = c01((k * (1 + soft) - i / n) / soft)
    if (a > 0.003) {
      g.save()
      g.globalAlpha *= a
      g.fillText(ch, cx, y)
      g.restore()
    }
    cx += g.measureText(ch).width
  })
}

/** s2 反差字卡里的字：竖排（每字一行；有空格时分成几列，第一列在最右），字号按字区缩，不做逐字动画 */
function s2CardText(g: Ctx, col: Box, chap: Chap, v: MotionValues, pal: Pal, H: number, alpha: number): void {
  const ink = colorOf(v, 'cardInk', '#EDEBE6')
  const raw = (chap.text || chap.num).trim()
  const cols = raw
    .split(/\s+/)
    .filter(Boolean)
    .map((x) => Array.from(x))
  if (!cols.length || alpha <= 0.003) return
  const L = Math.max(...cols.map((c) => c.length))
  const n = cols.length
  const fs = Math.max(4, Math.min(0.12 * H, (col.h * 0.86) / (L * 1.08), col.w / (n * 1.75)))
  const gap = fs * 0.75
  const totalW = n * fs + (n - 1) * gap
  const x0 = col.x + (col.w - totalW) / 2
  const y0 = col.y + col.h * 0.04
  g.save()
  g.globalAlpha *= alpha
  setF(g, fs, 700, 'sans')
  g.textAlign = 'center'
  g.textBaseline = 'top'
  g.fillStyle = ink
  cols.forEach((chars, i) => {
    const cx = x0 + totalW - fs / 2 - i * (fs + gap)
    chars.forEach((ch, j) => g.fillText(ch, cx, y0 + j * fs * 1.08))
  })
  if (!bool(v, 'fullBleed', false)) {
    g.fillStyle = pal.accent
    g.fillRect(x0 + totalW + fs * 0.14, y0 + fs * 0.08, Math.max(2, 0.005 * H), fs * 0.86)
  }
  const no = str(v, 'cardNo', 'No.#').trim()
  if (no) {
    const ps = 0.02 * H
    setF(g, ps, 500, 'mono')
    spacing(g, ps * 0.12)
    g.textAlign = 'right'
    g.textBaseline = 'alphabetic'
    g.fillStyle = rgba(ink, 0.55)
    g.fillText(ellipsize(g, no.replace(/#/g, chap.num), col.w * 0.4), col.x + col.w, col.y + col.h)
    spacing(g, 0)
  }
  if (chap.sub) {
    const ps = 0.024 * H
    setF(g, ps, 500, 'sans')
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.fillStyle = rgba(ink, 0.7)
    g.fillText(ellipsize(g, chap.sub, col.w * 0.55), col.x, col.y + col.h)
  }
  g.restore()
}

// The presenter has only one layer. Material changes blend the outgoing held
// plate into the next live one, never a transparent page or a second face.
function paintPortraitS2(g:Ctx,v:MotionValues,pal:Pal,o:DeckArgs,geo:Eb1DeckGeom,
 previous:Pict|null,oldIndex:number,index:number,span:number,title:number){
 const {st,W,H}=o
 const from=st.from==='mat',to=st.to==='mat'
 const p:PortraitCamera={blendSec:clamp(num(v,'materialBlendSec',.36),0,.8),push:clamp(num(v,'matPush',.043),0,.1),
  pass:clamp(num(v,'pushThrough',.088),0,.22),drift:clamp(num(v,'drift',.033),0,.064)}
 const a=portraitHandoff(st.age,span,!!st.beat?.hard || !st.prev && (st.beat?.t??0)<.001,p)
 const turn=smooth(st.k)
 const draw=(pic:Pict,i:number,elapsed:number,extra:number,alpha:number)=>{
  if(alpha<=.0001)return
  const f=portraitMove(i,elapsed,p,extra)
  g.save()
  g.globalAlpha*=alpha
  matContent(g,pic,{x:f.dx*W,y:f.dy*H,w:W,h:H},o.fit,f.z,pal,H)
  g.restore()
 }
 if(to&&o.pict&&(from||a.mix>=1)){
   if(from&&previous&&a.mix<1)draw(previous,oldIndex,1,a.leaving,1)
   draw(o.pict,index,st.age/span,a.arriving,previous?a.mix:1)
   return
 }
 const hostState=to?st.from:st.to
 const pose=(state:DeckState):Rect=>{
   if(state==='title'){
    const k=clamp(num(v,'tinySize',1),.6,1.6),w=Math.min(.586,.459*k),h=Math.min(.513,.423*k)
    const r:Rect=[.94-w,.354-h/2,.94,.354+h/2]
    return o.left?mirrorRect(r):r
   }
   if(state==='talk')return [.045,.044,.955,.598]
   if(state==='close'||state==='wide')return [0,0,1,1]
   return geo.host??[0,0,1,1]
 }
 const weight=(state:DeckState)=>from||to ? +(hostState===state) :
   +(st.from===state)*(1-turn)+ +(st.to===state)*turn
 const old=pose(st.from),next=pose(st.to)
 const frame=(from||to?pose(hostState):old.map((x,i)=>x+(next[i]-x)*turn)) as Rect
 const hb=rectPx(frame,W,H)
 const poster=weight('title'),talk=weight('talk')
 if(poster>0){
   const when=st.to==='title'?st.age:Math.max(0,o.t-(st.prev?.t??o.t))
   const delay=clamp(num(v,'cardDelay',.12),0,1)
   const appear=smooth((when-delay)/.17)
   const tiny=pose('title'),column=o.left?[tiny[2]+.024,.087,.969,.624]:[.031,.087,tiny[0]-.024,.624]
   g.save()
   g.globalAlpha*=poster
   g.fillStyle=colorOf(v,'cardColor','#1F1E1C')
   g.fillRect(0,0,W,H)
   g.save()
   g.translate(0,H*.013*(1-appear))
   s2CardText(g,rectPx(column as Rect,W,H),o.chap,v,pal,H,appear)
   g.restore()
   const note=str(v,'footnotes','').split('|')[title]?.trim()
   if(note){
    const enter=smooth((when-num(v,'footDelay',.47))/.27)
    g.save()
    g.globalAlpha*=enter
    g.translate(W*.5,H*(clamp(num(v,'footY',.805),.75,.89)+.014*(1-enter)))
    g.rotate(num(v,'footAngle',-3.5)*Math.PI/180)
    g.fillStyle=colorOf(v,'footInk','#F0D27A')
    setF(g,H*clamp(num(v,'footScale',.036),.015,.059),500,'marker')
    g.textAlign='center';g.textBaseline='middle';g.fillText(note,0,0,W*.82)
    g.restore()
   }
   g.fillStyle=colorOf(v,'tinyBorder','#FFFFFF')
   const edge=.0027*H
   roundedFill(g,{x:hb.x-edge,y:hb.y-edge,w:hb.w+2*edge,h:hb.h+2*edge},o.radius*poster+edge)
   g.restore()
 }
 const reaction=clamp(num(v,'reactionZoom',.13),0,.26)
 const breathe=from||to?0:reaction*.23*Math.sin(Math.PI*c01(st.age/span))**2*weight('close')
 const hostZoom=o.hostO.zoom+weight('close')*reaction+breathe+((to?a.leaving:from?a.arriving:0)*.63)
 hostWindow(g,o.snap,o.content,o.focus,hb,{...o.hostO,radius:o.radius*(talk+poster),zoom:hostZoom,shadow:o.hostO.shadow*talk})
 if(to&&o.pict)draw(o.pict,index,st.age/span,a.arriving,a.mix)
 else if(from&&previous)draw(previous,oldIndex,1,a.leaving,1-a.mix)
}

/** s2 冷幽默：素材窗 → 反差字卡底 + 竖排字 → 真人窗（字卡里是一张白边小卡） */
function paintS2(g: Ctx, geo: Eb1DeckGeom & { matA: number }, v: MotionValues, pal: Pal, o: DeckArgs): void {
  const { W, H, st } = o
  const px = (r: Rect): Box => rectPx(r, W, H)
  // 满幅素材直接切镜，避免出入场缩放或前一张素材残留。解码暂缺时保留口播。
  if (bool(v, 'fullBleed', false) && st.to === 'mat' && geo.mat) {
    if (o.pict) matContent(g, o.pict, px(geo.mat), o.fit, o.zMat, pal, H)
    else hostWindow(g, o.snap, o.content, o.focus, px(geo.mat), { ...o.hostO, radius: 0 })
    return
  }
  if (geo.mat && geo.matA > 0.003)
    matWindow(g, o.pict, shiftBox(px(geo.mat), o.lift.dx, o.lift.dy), { fit: o.fit, z: o.zMat, radius: o.radius, shade: o.matShade, alpha: geo.matA * o.lift.a, scale: 0.96 + 0.04 * geo.matA, pal, H })
  const cardA = o.cardA ?? 0
  if (cardA > 0.003) {
    const cg = eb1DeckGeom('s2', 'title', o.aspect ?? W / H, { hostSide: o.left ? 'left' : 'right', tinySize: num(v, 'tinySize', 1), fullBleed: bool(v, 'fullBleed', false) })
    if (cg.card) {
      const cb = px(cg.card)
      g.save()
      g.globalAlpha *= cardA
      g.fillStyle = colorOf(v, 'cardColor', '#1F1E1C')
      roundedFill(g, cb, o.radius)
      g.restore()
    }
    // 先停 cardDelay（冷场一拍）再一下出字；离开 title 时字先收、字卡底跟着淡掉
    const delay = clamp(num(v, 'cardDelay', 0.25), 0, 3)
    if (st.to === 'title' && st.age >= delay && cg.column) s2CardText(g, px(cg.column), o.chap, v, pal, H, cardA * (o.out ?? 1))
  }
  if (!geo.host) return
  const hb = shiftBox(px(geo.host), o.lift.dx, o.lift.dy)
  if (cardA > 0.003) {
    const bw = (bool(v, 'fullBleed', false) ? 0.0025 : 0.006) * H
    g.save()
    g.globalAlpha *= cardA * o.lift.a
    g.fillStyle = colorOf(v, 'tinyBorder', '#FFFFFF')
    roundedFill(g, { x: hb.x - bw, y: hb.y - bw, w: hb.w + bw * 2, h: hb.h + bw * 2 }, o.radius + bw)
    g.restore()
  }
  const full = bool(v, 'fullBleed', false) && (st.to === 'wide' || st.to === 'close')
  const hostOpts = full ? { ...o.hostO, radius: 0, zoom: st.to === 'close' ? Math.max(1.16, o.hostO.zoom) : o.hostO.zoom } : o.hostO
  hostWindow(g, o.snap, o.content, o.focus, hb, cardA > 0.003 ? { ...hostOpts, shadow: hostOpts.shadow * (1 - cardA) } : hostOpts)
  deckCaptions('s2', g, geo, pal, o, false)
}

/** s4 胶片褪色：滤色叠一层暖灰，暗部抬到 fade × 暖白 */
function filmFade(g: Ctx, b: Box, r: number, fade: number): void {
  if (fade <= 0.002 || b.w < 2 || b.h < 2) return
  const k = c01(fade)
  g.save()
  rrPath(g, b, r)
  g.clip()
  g.globalCompositeOperation = 'screen'
  g.fillStyle = `rgb(${Math.round(255 * k)},${Math.round(236 * k)},${Math.round(214 * k)})`
  g.fillRect(b.x, b.y, b.w, b.h)
  g.restore()
}

/** s4 章节页：等宽橙色「SCENE 02」+ 宋体 300 章节名，从左往右逐字淡入（0.6 秒） */
function s4Scene(g: Ctx, col: Box, chap: Chap, v: MotionValues, pal: Pal, H: number, age: number, out: number): void {
  const k = c01((age - 0.15) / 0.6)
  if (k <= 0 || out <= 0.003) return
  g.save()
  g.globalAlpha *= out
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  const y0 = col.y + col.h * 0.32
  const fa = 0.022 * H
  setF(g, fa, 400, 'mono')
  spacing(g, fa * 0.24)
  g.fillStyle = pal.accent
  revealLine(g, `${str(v, 'scene', 'SCENE').trim()} ${chap.num}`.trim(), col.x, y0, k)
  spacing(g, 0)
  let bottom = y0
  if (chap.text) {
    const fs = 0.062 * H
    setF(g, fs, 300, 'serif')
    spacing(g, fs * 0.04)
    g.fillStyle = pal.ink
    const lines = wrapText(g, chap.text, col.w, 3)
    lines.forEach((line, i) => revealLine(g, line, col.x, y0 + 0.035 * H + fs + i * fs * 1.32, c01(k * 1.2 - i * 0.15)))
    bottom = y0 + 0.035 * H + fs + (lines.length - 1) * fs * 1.32
    spacing(g, 0)
  }
  if (chap.sub) {
    const fs = 0.024 * H
    setF(g, fs, 300, 'serif')
    g.fillStyle = pal.ink2
    wrapText(g, chap.sub, col.w, 2).forEach((line, i) => revealLine(g, line, col.x, bottom + fs * 2 + i * fs * 1.5, c01(k * 1.2 - 0.3)))
  }
  g.restore()
}

/** s4 胶片日记：素材窗 / 真人窗都套暖调 + 褪色；小窗素材时真人小窗带米白细边；章节 SCENE；片尾手写日期 */
function paintS4(g: Ctx, geo: Eb1DeckGeom & { matA: number }, v: MotionValues, pal: Pal, o: DeckArgs): void {
  const { W, H, st } = o
  const px = (r: Rect): Box => rectPx(r, W, H)
  const fade = clamp(num(v, 'fade', 0.08), 0, 0.6)
  const dark = { ...pal, ink: '#000000' }
  if (geo.mat && geo.matA > 0.003 && o.pict) {
    const mb = shiftBox(px(geo.mat), o.lift.dx, o.lift.dy)
    const sc = 0.96 + 0.04 * geo.matA
    matWindow(g, o.pict, mb, { fit: o.fit, z: o.zMat, radius: o.radius, shade: o.matShade, alpha: geo.matA * o.lift.a, scale: sc, pal: dark, H, dissolve: o.dissolve })
    const sb: Box = { x: mb.x + (mb.w * (1 - sc)) / 2, y: mb.y + (mb.h * (1 - sc)) / 2, w: mb.w * sc, h: mb.h * sc }
    g.save()
    g.globalAlpha *= geo.matA * o.lift.a
    warmOver(g, sb, o.radius, o.hostO.warm)
    filmFade(g, sb, o.radius, fade)
    g.restore()
  }
  if (geo.host) {
    const hb = shiftBox(px(geo.host), o.lift.dx, o.lift.dy)
    const mw = o.matW ?? 0
    if (mw > 0.003) {
      const bw = 0.004 * H
      g.save()
      g.globalAlpha *= mw * o.hostO.alpha
      g.fillStyle = pal.ink
      roundedFill(g, { x: hb.x - bw, y: hb.y - bw, w: hb.w + bw * 2, h: hb.h + bw * 2 }, o.radius + bw)
      g.restore()
    }
    hostWindow(g, o.snap, o.content, o.focus, hb, o.hostO)
    g.save()
    g.globalAlpha *= o.hostO.alpha
    filmFade(g, hb, o.radius, fade)
    g.restore()
  }
  deckCaptions('s4', g, geo, pal, o, true)
  if (st.to === 'title' && geo.column) s4Scene(g, shiftBox(px(geo.column), o.lift.dx, o.lift.dy), o.chap, v, pal, H, o.entering ? st.age - (o.pageDelay ?? 0) : 9, o.out ?? 1)
  // 片尾日期：这条底板片段最后 dateSec 秒淡入（Mr Dafoe），压在画面右下
  const dateSec = clamp(num(v, 'dateSec', 3), 0, 30)
  const c2 = geo.chrome[2]
  if (dateSec > 0.01 && c2) {
    const k = (o.t - ((o.dur ?? 10) - dateSec)) / Math.max(0.2, Math.min(0.8, dateSec * 0.5))
    if (k > 0) {
      const b = px(c2)
      const txt = str(v, 'date', '').trim() || todayText().date
      g.save()
      g.globalAlpha *= smooth(k)
      setF(g, b.h * 0.8, 400, 'dafoe')
      g.textAlign = 'right'
      g.textBaseline = 'middle'
      g.fillStyle = colorOf(v, 'dateColor', '#E39B5B')
      g.fillText(ellipsize(g, txt, b.w), b.x + b.w, b.y + b.h / 2)
      g.restore()
    }
  }
}

/** s6 章节页：Cormorant 斜体（或宋体）铁锈大号章节号 + 一条 1px 铁锈细线 + 宋体 500 章节名 */
function s6Chapter(g: Ctx, col: Box, chap: Chap, v: MotionValues, pal: Pal, H: number, W: number, age: number, out: number): void {
  const start = clamp(num(v, 'fadeSec', 0.3), 0.05, 2) * 0.6
  const k = c01((age - start) / 0.55)
  if (k <= 0 || out <= 0.003) return
  const e = 1 - Math.pow(1 - k, 3)
  const lw = Math.max(1, H / 1080)
  g.save()
  g.globalAlpha *= out * e
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  const y0 = col.y + col.h * 0.36
  const italic = str(v, 'numFont', 'cormorant') !== 'serif'
  setF(g, 0.18 * H, 500, italic ? 'cormorant' : 'serif', italic)
  g.fillStyle = pal.accent
  g.fillText(chap.num, col.x, y0 + (1 - e) * 0.015 * H)
  outlineLabel(g, { x: col.x - H * 0.012, y: y0 - H * 0.035, w: Math.min(col.w, H * 0.18), h: H * 0.060 }, pal.accent, Math.min(W, H) * 0.026, lw)
  let bottom = y0 + 0.03 * H
  if (chap.text) {
    const fs = 0.06 * H
    setF(g, fs, 500, 'serif')
    spacing(g, fs * 0.04)
    g.fillStyle = pal.ink
    const lines = wrapText(g, chap.text, col.w, 3)
    lines.forEach((line, i) => g.fillText(line, col.x, y0 + 0.05 * H + fs + i * fs * 1.32))
    bottom = y0 + 0.05 * H + fs + (lines.length - 1) * fs * 1.32
    spacing(g, 0)
  }
  if (chap.sub) {
    const fs = 0.024 * H
    setF(g, fs, 400, 'serif')
    g.fillStyle = pal.ink2
    wrapText(g, chap.sub, col.w, 2).forEach((line, i) => g.fillText(line, col.x, bottom + fs * 2 + i * fs * 1.5))
  }
  g.restore()
}

/** s6 访谈纪实：素材窗 → 真人窗（近景慢推、细边、章节淡切）→ 人名条 → 章节页 */
function paintS6(g: Ctx, geo: Eb1DeckGeom & { matA: number }, v: MotionValues, pal: Pal, o: DeckArgs): void {
  const { W, H, st } = o
  const px = (r: Rect): Box => rectPx(r, W, H)
  const dark = { ...pal, ink: '#000000' }
  if (geo.mat && geo.matA > 0.003)
    matWindow(g, o.pict, shiftBox(px(geo.mat), o.lift.dx, o.lift.dy), { fit: o.fit, z: o.zMat, radius: o.radius, shade: o.matShade, alpha: geo.matA * o.lift.a, scale: 0.96 + 0.04 * geo.matA, pal: dark, H, dissolve: o.dissolve })
  if (!geo.host) return
  const hb = shiftBox(px(geo.host), o.lift.dx, o.lift.dy)
  // 近景慢推：停在 close 的这一段里放大到 1 + closePush；离开近景时随版式过渡收回
  const push = clamp(num(v, 'closePush', 0.06), 0, 0.5)
  const dur = o.dur ?? 10
  const spanOf = (a: number, b: number): number => Math.max(1, Math.min(b - a, 12))
  let extra = 0
  if (push > 0) {
    if (st.to === 'close' && st.beat) extra = push * smooth(st.age / spanOf(st.beat.t, Number.isFinite(st.next) ? st.next : dur))
    else if (st.from === 'close' && st.prev && st.beat) extra = push * smooth((st.beat.t - st.prev.t) / spanOf(st.prev.t, st.beat.t)) * (1 - c01(deckEase(o.ease, st.k, o.over)))
  }
  hostWindow(g, o.snap, o.content, o.focus, hb, extra > 0 ? { ...o.hostO, zoom: o.hostO.zoom * (1 + extra) } : o.hostO)
  const lw = Math.max(1, H / 1080)
  if (bool(v, 'frameLine', true)) {
    g.save()
    g.globalAlpha *= o.hostO.alpha
    g.strokeStyle = colorOf(v, 'lineColor', '#4A4B4F')
    g.lineWidth = lw
    rrPath(g, { x: hb.x + lw / 2, y: hb.y + lw / 2, w: hb.w - lw, h: hb.h - lw }, o.radius)
    g.stroke()
    g.restore()
  }
  // 章节：真人窗沉到炭灰再回来（同 s1 的纸面淡切）
  if (o.entering) {
    const fs = clamp(num(v, 'fadeSec', 0.3), 0.05, 2)
    const a = st.age < fs ? st.age / fs : 1 - (st.age - fs) / fs
    if (a > 0.003) {
      g.save()
      g.globalAlpha *= smooth(a)*(geo.hostA??1)
      g.fillStyle = pal.paper
      rrPath(g, hb, o.radius)
      g.fill()
      g.restore()
    }
  }
  // 人名条：压在真人窗底部（正讲类版式才显示），片段开头淡入，nameSec 秒后淡出（0 = 一直显示）
  const kicker = str(v, 'kicker', DEF.s6.kicker).trim()
  if (kicker && bool(v, 'nameBar', true)) {
    const talkA = talkLikeState(st.to) ? (talkLikeState(st.from) ? 1 : smooth(st.k)) : talkLikeState(st.from) ? 1 - smooth(st.k / 0.5) : 0
    const nameSec = clamp(num(v, 'nameSec', 6), 0, 120)
    const timeA = smooth((o.t - 0.3) / 0.6) * (nameSec > 0.01 ? 1 - smooth((o.t - nameSec) / 0.5) : 1)
    const a = talkA * timeA * o.hostO.alpha
    if (a > 0.003) {
      const nh = clamp(num(v, 'nameSize', 0.032), 0.01, 0.1) * H
      const bh = Math.max(0.1 * H, nh * 3)
      const bw = Math.min(hb.w - 0.015 * W, 0.355 * W)
      const bar: Box = { x: hb.x, y: hb.y + hb.h - 0.015 * H - bh, w: Math.max(8, bw), h: bh }
      const i = kicker.indexOf('·')
      const name = (i >= 0 ? kicker.slice(0, i) : kicker).trim()
      const role = i >= 0 ? kicker.slice(i + 1).trim() : ''
      g.save()
      g.globalAlpha *= a
      g.fillStyle = rgba(pal.paper, 0.78)
      g.fillRect(bar.x, bar.y, bar.w, bar.h)
      g.fillStyle = colorOf(v, 'nameColor', '#A5583A')
      g.fillRect(bar.x, bar.y, Math.max(2, 0.004 * W), bar.h)
      const tx = bar.x + 0.018 * W
      const maxW = bar.w - 0.03 * W
      g.textAlign = 'left'
      g.textBaseline = 'middle'
      setF(g, nh, 500, 'serif')
      spacing(g, nh * 0.06)
      g.fillStyle = pal.ink
      g.fillText(ellipsize(g, name, maxW), tx, role ? bar.y + bar.h * 0.4 : bar.y + bar.h / 2)
      spacing(g, 0)
      if (role) {
        setF(g, nh * 0.66, 500, 'serif')
        g.fillStyle = pal.ink2
        g.fillText(ellipsize(g, role, maxW), tx, bar.y + bar.h * 0.74)
      }
      g.restore()
    }
  }
  deckCaptions('s6', g, geo, pal, o, false)
  if (st.to === 'title' && geo.column) s6Chapter(g, shiftBox(px(geo.column), o.lift.dx, o.lift.dy), o.chap, v, pal, H, W, o.entering ? st.age - (o.pageDelay ?? 0) : 9, o.out ?? 1)
}

export const EB1_DECK_PAINTERS: Record<string, Eb3Painter> = {
  // 风格套件：18 套排版 × 18 种关键词排版 × 素材进出 / MG / 转场 / 字幕样式（styleKit.ts）
  'fx-eb1-kit': (work, ctx, box, item, v, tools) => paintStyleKit(work, ctx, box, item, v, tools),
  'fx-eb7-kit': (work, ctx, box, item, v, tools) => paintStyleKit(work, ctx, box, item, v, tools),
  [IDS.s1]: makePainter('s1'),
  [IDS.s2]: makePainter('s2'),
  [IDS.s3]: makePainter('s3'),
  [IDS.s4]: makePainter('s4'),
  [IDS.s6]: makePainter('s6'),
  [IDS.s7]: makePainter('s7'),
  [IDS.s5]: makePainter('s5'),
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
  [IDS.s23]: makePainter('s23'),
  [IDS.s24]: makePainter('s24'),
  [IDS.s25]: makePainter('s25'),
  [IDS.s26]: makePainter('s26'),
  [IDS.s27]: makePainter('s27'),
  [IDS.s28]: makePainter('s28'),
  [IDS.s29]: makePainter('s29'),
  [IDS.s30]: makePainter('s30'),
  [IDS.s31]: makePainter('s31'),
  [IDS.s32]: makePainter('s32'),
  [IDS.s33]: makePainter('s33'),
  [DEPTH_PUSH_ID]: (work, ctx, box, item, v, tools) => {
    const snap = tools.snapshot('depth-push-camera', work)
    if (!snap) return
    const t = timeOf(item)
    const st = deckStateAt(parseDeckBeats(str(v, 'beats', '')), t, num(v, 'morphSec', DEPTH_PUSH_ART.morphSec))
    const person = pictOf(tools.image(str(v, '__person', '')))
    const cutout = person ? { image: person.img, box: { x: 0, y: 0, w: person.iw, h: person.ih } } : null
    const picked = st.to === 'mat' || st.to === 'pair' ? pickMaterial(v, t, v.nativeReading === true ? undefined : .04) : null
    const material = picked ? pictAt(tools, picked.path) : null
    paintDepthPush(ctx, work.width, work.height, t, item.duration ?? 4, st, v, snap, box, item.face, cutout,
      material ? (g, b, entry) => {
        const ratio = (b.w / b.h) / (material.iw / material.ih)
        const framed=fixedDiagram(st.beat?.arg)
        const side=(entry==='push-left'||entry==='push-right')&&verticalSlot(work.width/work.height)
        const fit = framed?'contain':(side&&ratio<.7 || v.nativeReading===true&&entry==='push-top'&&ratio>1.5)?'context':entry !== 'push-top' && (ratio < .7 || ratio > 1.45) ? 'contain' : str(v, 'matFit', 'cover')
        matContent(g, material, b, fit, fit==='context'||framed||entry !== 'push-top' && fit === 'contain' ? 1 : 1.02, {
          paper: str(v, 'paper', DEPTH_PUSH_ART.paper), ink: DEPTH_PUSH_ART.ink, accent: DEPTH_PUSH_ART.accent, ink2: DEPTH_PUSH_ART.ink
        }, work.height)
      } : undefined)
  }
}

/** 效果面板缩略图：纸面 + 灰色人形占位的真人窗 + 左栏几行字 */
export function paintEb1DeckThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (id === DEPTH_PUSH_ID) {
    const W = width, H = height
    const snap = document.createElement('canvas')
    snap.width = W; snap.height = H
    const g = snap.getContext('2d')
    if (!g) return false
    g.fillStyle = '#18152F'; g.fillRect(0, 0, W, H)
    drawHost(g, null, null, { x: 0, y: 0, w: W, h: H }, { fx: .5, fy: .44, fh: .2, known: false })
    const cue = encodeURIComponent(JSON.stringify({ label: '团队福利', graphic: { kind: 'metric', items: [{ label: '每年团队旅行', value: 4 }] } }))
    const st = deckStateAt([{ t: 0, state: 'title', mat: false, arg: cue }], 1.85, DEPTH_PUSH_ART.morphSec)
    paintDepthPush(ctx, W, H, 1.85, 4, st, {}, snap, { x: 0, y: 0, w: W, h: H }, undefined, null)
    return true
  }
  const s = (Object.keys(IDS) as Eb1DeckStyle[]).find((k) => IDS[k] === id)
  if (!s) return false
  const W = width
  const H = height
  const d = DEF[s]
  if (s === 's33') {
    const cue = encodeURIComponent(JSON.stringify({ label: '关于团队', graphic: { kind: 'evidence', items: [{ label: '合作方式', detail: '把岗位要求讲清楚' }] } }))
    const beat = deckStateAt([{ t: 0, state: 'title', mat: false, arg: cue }], 1.8, d.morphSec)
    paintRecruit(ctx, W, H, 1.8, 4, beat, {}, false, b => drawHost(ctx, null, null, b, { fx: .5, fy: .44, fh: .2, known: false }), () => { })
    return true
  }
  const stage = windowStage(s)
  const cute = kawaiiStyle(s)
  if (cute) {
    const cue = encodeURIComponent(JSON.stringify({ label: '试试这个想法', demo: 'flow', points: ['问一问', '做个样品', '听取反馈'] }))
    const beat = deckStateAt([{ t: 0, state: 'title', mat: false, arg: cue }], 1.8, d.morphSec)
    paintKawaii(ctx, W, H, 1.8, 4, beat, {}, false,
      b => drawHost(ctx, null, null, b, { fx: .5, fy: .44, fh: .2, known: false }), () => { }, cute)
    return true
  }
  if (stage) {
    const cue = encodeURIComponent(JSON.stringify({ label: '想法怎么落地', demo: 'flow', points: ['找到用户', '测试想法', '收集反馈'], view: 'small' }))
    const beat = deckStateAt([{ t: 0, state: 'title', mat: false, arg: cue }], 1.8, d.morphSec)
    paintWindowStage(ctx, W, H, 1.8, 4, beat, {}, false,
      b => drawHost(ctx, null, null, b, { fx: 0.5, fy: 0.44, fh: 0.2, known: false }), () => { }, stage)
    return true
  }
  const kind = illustratedKind(s)
  if (kind) {
    const thumbWindow = (b: Box, alternate: boolean): void => {
      const gradient = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h)
      gradient.addColorStop(0, alternate ? d.accent : d.ink2)
      gradient.addColorStop(1, alternate ? d.ink : d.accent)
      ctx.fillStyle = gradient
      ctx.fillRect(b.x, b.y, b.w, b.h)
      ctx.fillStyle = rgba(d.paper, 0.67)
      ctx.beginPath()
      ctx.ellipse(b.x + b.w * 0.53, b.y + b.h * (alternate ? 0.43 : 0.46), b.h * 0.135, b.h * 0.15, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(b.x + b.w * 0.52, b.y + b.h * 0.98, b.h * (alternate ? 0.62 : 0.29), b.h * 0.31, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    paintIllustratedDeck(ctx, W, H, kind, deckStateAt([], 1, d.morphSec), 1, d.morphSec, { keyword: ILLUSTRATED_ART[kind].name }, true, false, {
      host: (b) => thumbWindow(b, false), material: (b) => thumbWindow(b, true)
    })
    return true
  }
  ctx.save()
  ctx.fillStyle = d.paper
  const page = roundedPage(ctx, {}, W, H, d.paper, d.ink)
  ctx.fillStyle = d.paper
  ctx.fillRect(0, 0, W, H)
  const lw = Math.max(0.5, H / 300)
  if (s === 's3') {
    ctx.strokeStyle = '#D9DED3'
    ctx.lineWidth = lw * 0.6
    const gap = H * 0.06
    for (let x = 0; x <= W; x += gap) ctx.strokeRect(x, -1, 0, H + 2)
    for (let y = 0; y <= H; y += gap) ctx.strokeRect(-1, y, W + 2, 0)
    outlineLabel(ctx, { x: W * 0.048, y: H * 0.06, w: W * 0.904, h: H * 0.738 }, rgba(d.accent, 0.4), page.radius * 0.7, lw)
  } else if (s === 's7') {
    ctx.fillStyle = '#DCCFB8'
    const gap = H * 0.05
    for (let y = gap / 2; y < H; y += gap) for (let x = gap / 2; x < W; x += gap) ctx.fillRect(x, y, lw, lw)
  } else if (s === 's4') {
    ctx.fillStyle = '#2A251F'
    ctx.fillRect(0, H * S4_TOP, W, H * (0.8 - S4_TOP))
  }
  const geo = eb1DeckGeom(s, 'talk', W / H)
  const col = geo.column ? rectPx(geo.column, W, H) : { x: W * 0.07, y: H * 0.2, w: W * 0.4, h: H * 0.5 }
  ctx.fillStyle = d.ink
  ctx.fillRect(col.x, col.y + col.h * 0.25, col.w * 0.62, H * 0.05)
  ctx.fillStyle = d.accent
  outlineLabel(ctx, col, rgba(d.accent, 0.5), page.radius * 0.7, lw * 0.6)
  ctx.fillStyle = rgba(d.ink2, 0.6)
  for (let i = 0; i < 3; i += 1) ctx.fillRect(col.x, col.y + col.h * (0.55 + i * 0.12), col.w * (0.8 - i * 0.18), H * 0.018)
  const photo = rectPx(geo.host as Rect, W, H)
  if (s === 's7' && geo.hostFrame) {
    const frame = rectPx(geo.hostFrame, W, H)
    polaroid(ctx, frame, photo, { rot: 0, alpha: 1, dx: 0, dy: 0, color: '#FFFDF8', radius: page.radius * 0.55, shadow: 0.5, ink: d.ink, H }, () => drawHost(ctx, null, null, photo, { fx: 0.5, fy: 0.44, fh: 0.2, known: false }, { radius: page.radius * 0.55 }), () => {
      washi(ctx, frame.x + frame.w * 0.12, frame.y + H * 0.01, frame.w * 0.36, H * 0.05, -0.62, '#F6C9A8', { alpha: 0.86 })
      washi(ctx, frame.x + frame.w * 0.88, frame.y + H * 0.01, frame.w * 0.36, H * 0.05, 0.62, '#BCD8E8', { alpha: 0.86 })
    })
  } else {
    softShadow(ctx, photo, page.radius * 0.55, d.shadow, s === 's4' || s === 's6' ? '#000000' : d.ink, H, d.paper)
    drawHost(ctx, null, null, photo, { fx: 0.5, fy: 0.44, fh: 0.2, known: false }, { radius: page.radius * 0.55 })
    if (s === 's3') regMarks(ctx, photo, H * 0.05, d.accent, lw, 1, H)
    if (s === 's6') {
      ctx.fillStyle = d.accent
      ctx.fillRect(photo.x, photo.y + photo.h * 0.8, Math.max(1, W * 0.006), photo.h * 0.14)
    }
  }
  page.finish()
  ctx.restore()
  return true
}
