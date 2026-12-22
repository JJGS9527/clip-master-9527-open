/**
 * 人像排版 风格24–28「跟头口播」：一种风格要交给引擎的东西（每种风格一个文件实现这一份）。
 * 关键词摆法、字幕排版、MG 演示、入场动画、全屏底、主画面调子都是风格自己的；
 * 跟头运镜、关键词推镜、抠像前后层、B-roll 全屏、转场、排程在 fxE2t.ts 里共用。
 */
import type { MotionParamDef, MotionValues } from './motionParams'
import type { Box, Ctx } from './fxE10HalfKit'

export type Pict = { img: CanvasImageSource; iw: number; ih: number }

export type Env = {
  c: Ctx
  W: number
  H: number
  S: number
  /** 短边 / 1080 */
  k: number
  /** 效果条内秒数 */
  t: number
  v: MotionValues
  p: Record<string, string | number | boolean>
  /** 画面上（运镜之后）的头：从头顶（含头发）到下巴 */
  head: Box
  /** 画面上的脸框 */
  face: Box
  /** 字幕带（胸前） */
  band: Box
  /** 口播抠了像：人后的东西会被人挡住 */
  matted: boolean
  /** 字幕实际占的范围（按这一种字幕排版量出来的，含放大的关键词和上下小字）；没量时用 band */
  sub?: Box
}
export type G = Env & {
  /** 这个元素出现了几秒 */
  lt: number
  /** 元素一共停多久 */
  span: number
  /** 入场给的显出比例（逐字 / 逐项类入场用） */
  rv: number
  seed: number
  image: (n: number) => Pict | null
  slot: number
}
/** 关键词：box 是引擎按位置（人后头顶 / 头侧）给的区域；side = 'L' | 'R' 在头的哪一侧（人后时为空） */
export type KwFn = (g: G, box: Box, words: string[], side: '' | 'L' | 'R') => void
/** 字幕：text 是这一条字幕，key 是这条里要强调的词（可能为空），box 是胸前的字幕带；g.lt = 这条字幕出来了几秒 */
export type SubFn = (g: G, text: string, key: string, box: Box) => void
/** MG：full = 全屏（风格自己的底已经画好），否则透明叠在主画面上 */
export type MgFn = (g: G, box: Box, d: string[], full: boolean) => void
/** 入场：在 ctx 上做变换 / 裁切 / 透明度（调用方已 save），返回逐字逐项的显出比例 */
export type AnimFn = (c: Ctx, box: Box, p: number, S: number, seed: number) => number

export type E2tStyleMod = {
  number: number
  /** 这一风格自己的外观参数（颜色、字体、纹理…），每个都要接到画法里 */
  params: MotionParamDef[]
  palette: (v: MotionValues) => Record<string, string | number | boolean>
  /** 字幕默认外观 */
  sub: { font: string; color: string; stroke: string }
  kws: Record<string, KwFn>
  /** 人后的句子拆到头两边时用的素字：只有这一风格的大字，不画装饰 */
  plain: KwFn
  subs: Record<string, SubFn>
  mgs: Record<string, MgFn>
  anims: Record<string, AnimFn>
  /** 全屏 MG 的底 */
  fullBg: (e: Env) => void
  /** 主画面上的调子（压暗、暗角、颗粒、色调）：画在人之后、包装之前 */
  hostTone: (e: Env) => void
  /** 全屏 B-roll 上的小字（图注），可以不画 */
  brollCaption: (g: G, caption: string) => void
  /** 甩镜的拖影颜色 */
  whipTint: string
  thumbPlan: string
}
