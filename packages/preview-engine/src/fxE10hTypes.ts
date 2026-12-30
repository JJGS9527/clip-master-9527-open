/**
 * 旅行影像 风格10–14：一种风格要交给引擎的东西（每种风格一个文件实现这一份）。
 * 版式几何、关键词摆法、动画、演示卡、主画面外框、背景、素材窗、章节页都是风格自己的；
 * 排程、人脸取景、字幕、摇晃这些机制在 fxE10Half.ts / fxE10HalfKit.ts 里共用。
 */
import type { MotionParamDef, MotionValues } from './motionParams'
import type { Box, Ctx, Layout, LSpec, Seg, Zone } from './fxE10HalfKit'

export type Pict = { img: CanvasImageSource; iw: number; ih: number }
export type HostState = { box: Box; radii: [number, number, number, number]; shape: string; alpha: number; full: number; layout: Layout; morph: number }

/** 画一帧时风格拿到的环境 */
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
  /** 风格自己的调色板（palette(v) 的结果） */
  p: Record<string, string | number | boolean>
  band: Box
  layout: Layout
  /** 当前主画面框（没有主画面时 null） */
  host: Box | null
}
/** 画一张卡 / 一组关键词 / 一个素材窗时多出来的 */
export type G = Env & {
  /** 这个元素出现了几秒 */
  lt: number
  /** 元素一共停多久 */
  span: number
  /** 逐字 / 逐项类入场给的显出比例 */
  rv: number
  seed: number
  /** 区底是浅色的（区底画法设，卡片按它选字色） */
  light?: boolean
  /** 第 n 个素材位的画面（从时间线收；n 从 0 起） */
  image: (n: number) => Pict | null
  /** 这一步对应的素材位（按时间对上的那一张） */
  slot: number
}
export type CardFn = (g: G, box: Box, d: string[]) => void
export type KwPlan = { boxes: Box[]; draw: (p: number) => void }
export type KwFn = (g: G, zone: Zone, words: string[]) => KwPlan
/** 入场：在 ctx 上做变换 / 裁切 / 透明度（调用方已 save），返回逐字逐项的显出比例 */
export type AnimFn = (c: Ctx, box: Box, p: number, S: number, seed: number) => number

export type StyleMod = {
  number: number
  /** 这一风格自己的外观参数（颜色、字体、纹理…），每个都要接到画法里 */
  params: MotionParamDef[]
  palette: (v: MotionValues) => Record<string, string | number | boolean>
  /** 字幕默认外观（字体档 key、颜色、描边色） */
  sub: { font: string; color: string; stroke: string }
  /** 版式（id 和目录 editor10HalfCatalog.ts 一致） */
  specs: LSpec[]
  bg: (e: Env) => void
  /** 主画面的裁切形状 */
  hostPath: (c: Ctx, hs: HostState, e: Env) => void
  /** 主画面下面一层（阴影、相纸、监视器外壳） */
  hostBefore: (e: Env, hs: HostState) => void
  /** 主画面上面一层（框线、胶带、REC 条） */
  hostAfter: (e: Env, hs: HostState) => void
  /** 区的底（面板、纸片、白板）：返回放内容的框。persistent = 每个区一直画着（剪辑软件的面板） */
  furniture: (g: G, zone: Zone, active: boolean) => Box
  persistent: boolean
  anims: Record<string, AnimFn>
  kws: Record<string, KwFn>
  cards: Record<string, CardFn>
  material: (g: G, box: Box, pict: Pict | null, caption: string, model?: string) => void
  chapter: (g: G, d: string[]) => void
  /** 换版式时画在最上面的过渡（翻页、揭纸…），k 0–1 */
  morphFx?: (e: Env, seg: Seg, k: number) => void
  thumbPlan: string
  /** 竖屏字幕下面那条空着时补重点词用哪种摆法（关键词 id；不写用第一种） */
  fillKw?: string
}
