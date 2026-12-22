/**
 * 三维动效 风格18「3D 科技金融卡」的 3D 底层（卡片、版式、缩略图、体检、审核脚本共用一份）。
 *
 * - 坐标：画面像素；以卡片区域 R 的中心为原点（也是透视中心），x 向右、y 向下、z 往屏幕里为正。
 *   旋转按 CSS / GSAP 的写法 rotateX · rotateY · rotateZ：rx 正 = 上沿往后倒，ry 正 = 右边往后转，rz 正 = 顺时针。
 *   透视：相机在 z = −f，缩放 f / (f + z)。
 * - 场景 Scene：卡片的 draw 只往场景里放图元（板 slab、盒子 box、圆柱 cyl、面 quad、线 line、自定义 custom），
 *   flush 时先算投影外框（超出 R 就以中心等比缩小再推回），再按图层 / 深度从远到近画。
 *   带贴图的面：半透明的卡面底（under）按投影多边形直接填，内容贴图先画进离屏面，再用 mg/mesh.ts 的 drawMesh
 *   按透视网格贴上去、整块合成（半透明底不进网格：三角形外扩的接缝会叠出细线，试过 copy 模式，接缝反而透光）；
 *   卡片半透明 / 运动模糊时整张卡先画进离屏面再合成。
 * - 字 txt()：最小字号（短边 2%）和对比度（≥ 4.5，不够自动往黑 / 白调）在这里把关；
 *   globalThis.__eb7tAudit 存在时把停稳后字号不够的记进去（审核脚本 eb7t-review.mjs 的 region 模式读它）。
 * 只 import 稳定的公共件（motionLib/kit、mg/mesh、mg/surface、motionParams、motionImages、fxEb7TfLogo）。
 */
import type { MotionParamDef, MotionParamValue, MotionValues } from './motionParams'
import type { MotionSoundCue } from './motionSound'
import { acquireSurface, canUseSurfaces, releaseSurface, type Surface } from './mg/surface'
import { drawMesh } from './mg/mesh'
import { E, clamp, fam, lerp, luma, mixColor, rgba, rng, type Ease, type Fam } from './motionLib/kit'
import { motionPicture } from './motionImages'
import { drawLogo, logoWidth } from './fxEb7TfLogo'

// ── 类型 ─────────────────────────────────────────────────────────────

export type TfFamily = 'tech' | 'fin' | 'common'
export type TfCat = 'tf-chip' | 'tf-mem' | 'tf-pc' | 'tf-ai' | 'tf-org' | 'tf-cap' | 'tf-report' | 'tf-flow' | 'tf-share' | 'tf-macro' | 'tf-common'
/** 公共参数里这张卡额外用得上的（base 每张都有）：logo 位、涨跌配色、前后层景深、人物照片位 */
export type TfUse = 'logo' | 'updown' | 'dof' | 'photo'
/** 工具自动挑版式用：横向 / 竖向 / 信息多 / 都行 */
export type TfFit = 'wide' | 'tall' | 'dense' | 'any'
export type Box = { x: number; y: number; w: number; h: number }
export type V3 = [number, number, number]
export type P2 = { x: number; y: number }
/** 3×4 仿射矩阵（行优先：a b c tx / d e f ty / g h i tz） */
export type Mat = number[]
export type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void

export type TfCard = {
  id: string
  cn: string
  cat: TfCat
  family: TfFamily
  /** 默认时长（秒） */
  sec: number
  /** 落点时刻（内容时间，秒）：缩略图、抓帧、音效都按它 */
  still: number
  /** 卡片区域宽高比的接受范围（卡面按它摆，超出的部分留空） */
  aspect?: [number, number]
  /** 动效版默认透明叠加（false = 默认整屏舞台） */
  alpha: boolean
  fit: TfFit
  tags: string[]
  /** 面板说明：口播说到……时用 */
  note: string
  /** 这张卡自己的参数（内容 + 算法） */
  params: MotionParamDef[]
  uses?: TfUse[]
  /** 改公共参数的默认值（朝向、logo、出现方式……） */
  defaults?: Record<string, MotionParamValue>
  /** 视频效果版默认版式 */
  layout?: string
  sounds: MotionSoundCue[]
  draw: (x: Tx) => void
}

// ── 数学 ─────────────────────────────────────────────────────────────

const RAD = Math.PI / 180
export const mI = (): Mat => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]
export function mMul(A: Mat, B: Mat): Mat {
  const o: Mat = new Array(12)
  for (let r = 0; r < 3; r += 1) {
    const a0 = A[r * 4]
    const a1 = A[r * 4 + 1]
    const a2 = A[r * 4 + 2]
    o[r * 4] = a0 * B[0] + a1 * B[4] + a2 * B[8]
    o[r * 4 + 1] = a0 * B[1] + a1 * B[5] + a2 * B[9]
    o[r * 4 + 2] = a0 * B[2] + a1 * B[6] + a2 * B[10]
    o[r * 4 + 3] = a0 * B[3] + a1 * B[7] + a2 * B[11] + A[r * 4 + 3]
  }
  return o
}
/** 依次相乘：chain(A, B, C) = A·B·C（点先过 C） */
export const chain = (...ms: Mat[]): Mat => ms.reduce((a, b) => mMul(a, b), mI())
export const mT = (x: number, y: number, z = 0): Mat => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]
export const mS = (s: number, sy = s, sz = s): Mat => [s, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0]
export function mRx(deg: number): Mat {
  const c = Math.cos(deg * RAD)
  const s = Math.sin(deg * RAD)
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0]
}
export function mRy(deg: number): Mat {
  const c = Math.cos(deg * RAD)
  const s = Math.sin(deg * RAD)
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0]
}
export function mRz(deg: number): Mat {
  const c = Math.cos(deg * RAD)
  const s = Math.sin(deg * RAD)
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]
}
/** CSS 顺序：rotateX(rx) rotateY(ry) rotateZ(rz) */
export const mRot = (rx: number, ry: number, rz = 0): Mat => mMul(mMul(mRx(rx), mRy(ry)), mRz(rz))
/** 绕局部点 (px, py, pz) 旋转 */
export const mRotAt = (px: number, py: number, pz: number, rx: number, ry: number, rz = 0): Mat => chain(mT(px, py, pz), mRot(rx, ry, rz), mT(-px, -py, -pz))
export function mApply(M: Mat, p: V3): V3 {
  return [
    M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3],
    M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7],
    M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11]
  ]
}
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm3 = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const lerp3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
export const c01 = (v: number): number => clamp(v, 0, 1)

/** 光从左上前方来（指向光源的方向） */
const LIGHT: V3 = norm3([-0.3, -0.8, -0.52])
/** 这个朝向的面的亮度（正面 = 1，顶面 > 1，背光的侧面 < 1） */
function litOf(n: V3): number {
  return (0.58 + 0.42 * Math.max(0, dot3(n, LIGHT))) / 0.8
}
/** 按亮度给纯色面上明暗 */
export function litColor(color: string, k: number): string {
  if (Math.abs(k - 1) < 0.01) return color
  return k > 1 ? mixColor(color, '#FFFFFF', Math.min(0.5, (k - 1) * 0.9)) : mixColor(color, '#000000', Math.min(0.8, (1 - k) * 1.1))
}

// ── 配色 ─────────────────────────────────────────────────────────────

export type Pal = {
  look: string
  /** 深色 / 玻璃卡面（logo 用 onDark） */
  dark: boolean
  glass: boolean
  /** 卡面渐变上 / 下（可带透明） */
  face0: string
  face1: string
  /** 算对比度用的不透明底色 */
  solid: string
  /** 厚度侧面、背面 */
  side: string
  back: string
  ink: string
  sub: string
  mute: string
  /** 细线 / 刻度 */
  line: string
  /** 卡面上的小底块 */
  chip: string
  acc: string
  acc2: string
  /** 主色 / 辅色当字用时（按卡面调过对比度） */
  accInk: string
  acc2Ink: string
  up: string
  down: string
  upInk: string
  downInk: string
}

/** WCAG 对比度 */
export function contrast(a: string, b: string): number {
  const la = luma(a)
  const lb = luma(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}
/** 把字色往黑或白里调，直到和底色的对比度够 min */
export function ensureContrast(color: string, bg: string, min = 4.5): string {
  if (contrast(color, bg) >= min) return color
  const toward = luma(bg) > 0.18 ? '#000000' : '#FFFFFF'
  for (let k = 0.1; k <= 1.001; k += 0.1) {
    const c = mixColor(color, toward, k)
    if (contrast(c, bg) >= min) return c
  }
  return toward
}
/** 玻璃卡面算对比度时假设背后是浅灰墙（口播常见），按卡面透明度混出来 */
const GLASS_HOST = '#C9CDD2'
const FAMILY_ACCENT: Record<TfFamily, [string, string]> = { tech: ['#3BE0FF', '#8B5CFF'], fin: ['#F2C14E', '#2BD4A4'], common: ['#3BE0FF', '#F2C14E'] }
export const familyAccent = (f: TfFamily): [string, string] => FAMILY_ACCENT[f]
export const STAGE_COLOR: Record<TfFamily, string> = { tech: '#071428', fin: '#140F08', common: '#0A1226' }

export function palOf(v: MotionValues, family: TfFamily): Pal {
  const look = String(v.look ?? 'dark')
  const [a1, a2] = FAMILY_ACCENT[family]
  const acc = String(v.accent ?? '') || a1
  const acc2 = String(v.accent2 ?? '') || a2
  const usUp = String(v.updown ?? 'cn') === 'us'
  const red = '#F04438'
  const green = '#12B76A'
  const up = usUp ? green : red
  const down = usUp ? red : green
  let p: Omit<Pal, 'accInk' | 'acc2Ink' | 'upInk' | 'downInk'>
  if (look === 'light') {
    p = {
      look, dark: false, glass: false,
      face0: '#FFFFFF', face1: '#ECEFF4', solid: '#F3F5F9', side: '#C3CAD6', back: '#A9B1BE',
      ink: '#0E1726', sub: '#3A4659', mute: '#566275', line: 'rgba(14,23,38,0.14)', chip: 'rgba(14,23,38,0.05)',
      acc, acc2, up, down
    }
  } else if (look === 'glass') {
    const f0 = 'rgba(28,46,76,0.62)'
    p = {
      look, dark: true, glass: true,
      face0: f0, face1: 'rgba(14,26,48,0.66)', solid: mixColor('#1C2E4C', GLASS_HOST, 0.38), side: 'rgba(170,210,255,0.42)', back: 'rgba(20,34,60,0.5)',
      ink: '#FFFFFF', sub: '#EAF2FF', mute: '#DDE8F7', line: 'rgba(255,255,255,0.22)', chip: 'rgba(255,255,255,0.10)',
      acc, acc2, up, down
    }
  } else {
    p = {
      look: 'dark', dark: true, glass: false,
      face0: 'rgba(18,32,58,0.92)', face1: 'rgba(6,12,26,0.94)', solid: '#0C1629', side: 'rgba(34,54,90,0.96)', back: '#050A14',
      ink: '#F2F7FF', sub: '#AFC2DC', mute: '#8397B4', line: 'rgba(255,255,255,0.14)', chip: 'rgba(255,255,255,0.06)',
      acc, acc2, up, down
    }
  }
  return {
    ...p,
    accInk: ensureContrast(acc, p.solid),
    acc2Ink: ensureContrast(acc2, p.solid),
    upInk: ensureContrast(up, p.solid),
    downInk: ensureContrast(down, p.solid)
  }
}

// ── 字 ───────────────────────────────────────────────────────────────

/** 正在画的那块贴图：字号倍数、贴图单位 → 屏幕像素、最小字号、是否停稳、底色 */
type TextState = { ts: number; scr: number; minPx: number; settled: boolean; card: string; bg: string; halo: boolean }
const CUR: TextState = { ts: 1, scr: 1, minPx: 0, settled: false, card: '', bg: '#0C1629', halo: false }

export type TfAudit = { size: Array<{ card: string; text: string; px: number; min: number }>; contrast: Array<{ card: string; text: string; ratio: number }> }
function audit(): TfAudit | null {
  const a = (globalThis as unknown as { __eb7tAudit?: TfAudit }).__eb7tAudit
  return a && Array.isArray(a.size) ? a : null
}

export type TxtO = {
  size: number
  weight?: number
  fam?: Fam
  color?: string
  align?: CanvasTextAlign
  base?: CanvasTextBaseline
  /** 超宽先缩字号（不低于最小字号的话），还放不下截断加省略号 */
  maxW?: number
  /** 放不下时不截断：字号一直缩到放得下（可以低于最小字号）。数字字牌这类截掉就看不懂的字用 */
  keep?: boolean
  /** 字下面的底色（不写 = 当前卡面） */
  bg?: string
  /** 字间距（贴图单位） */
  ls?: number
  /** 不透明度 */
  a?: number
  /** 行高倍数（多行） */
  lh?: number
  /** 小于最小字号（短边 2%）时自动放大到最小字号（最多放大到 1.5 倍；默认开，纯装饰的字写 false） */
  floor?: boolean
}

const fontOf = (size: number, weight: number, f: Fam): string => `${Math.round(clamp(weight, 100, 900))} ${Math.max(1, Math.round(size * 100) / 100)}px ${fam(f)}`

/** 这段字按 o 画出来多宽（贴图单位，已乘字号倍数） */
export function txtW(g: CanvasRenderingContext2D, s: string, o: TxtO): number {
  g.font = fontOf(o.size * CUR.ts, o.weight ?? 700, o.fam ?? 'sans')
  let w = 0
  for (const line of String(s).split('\n')) w = Math.max(w, g.measureText(line).width + (o.ls ?? 0) * Math.max(0, line.length - 1))
  return w
}

/** 在贴图上写字（字号会乘「字号倍数」，超宽自动缩；颜色按底色保证对比度）。返回画出来的宽度 */
export function txt(g: CanvasRenderingContext2D, s: string, x: number, y: number, o: TxtO): number {
  const str = String(s ?? '')
  if (!str) return 0
  let size = o.size * CUR.ts
  if ((o.floor ?? true) && CUR.scr > 0 && CUR.minPx > 0) size = Math.max(size, Math.min(size * 1.5, (CUR.minPx * 1.03) / CUR.scr))
  const weight = o.weight ?? 700
  const f = o.fam ?? 'sans'
  g.save()
  g.font = fontOf(size, weight, f)
  const sp = g as CanvasRenderingContext2D & { letterSpacing?: string }
  if (o.ls && typeof sp.letterSpacing === 'string') sp.letterSpacing = `${o.ls.toFixed(2)}px`
  const lines = str.split('\n')
  let w = Math.max(...lines.map((l) => g.measureText(l).width))
  if (o.maxW && w > o.maxW && w > 0) {
    // 缩到放得下，但不缩到最小字号以下（再放不下就截断）
    const floor = CUR.scr > 0 ? CUR.minPx / CUR.scr : 0
    const want = size * (o.maxW / w)
    size = o.keep ? want : Math.max(want, Math.min(size, floor))
    g.font = fontOf(size, weight, f)
    w = Math.max(...lines.map((l) => g.measureText(l).width))
    if (w > o.maxW * 1.02) {
      for (let i = 0; i < lines.length; i += 1) {
        let l = lines[i]
        while (l.length > 1 && g.measureText(l + '…').width > o.maxW) l = l.slice(0, -1)
        if (l !== lines[i]) lines[i] = l + '…'
      }
      w = Math.max(...lines.map((l) => g.measureText(l).width))
    }
  }
  const bg = o.bg ?? CUR.bg
  const color = ensureContrast(o.color ?? '#FFFFFF', bg)
  const A = audit()
  if (A && CUR.settled && CUR.minPx > 0 && size * CUR.scr < CUR.minPx - 0.5) A.size.push({ card: CUR.card, text: str.slice(0, 24), px: Math.round(size * CUR.scr * 10) / 10, min: Math.round(CUR.minPx * 10) / 10 })
  if (A && CUR.settled && contrast(color, bg) < 4.5) A.contrast.push({ card: CUR.card, text: str.slice(0, 24), ratio: Math.round(contrast(color, bg) * 100) / 100 })
  g.fillStyle = color
  g.textAlign = o.align ?? 'left'
  g.textBaseline = o.base ?? 'middle'
  if (o.a !== undefined) g.globalAlpha *= c01(o.a)
  if (CUR.halo) {
    g.shadowColor = 'rgba(0,0,0,0.55)'
    g.shadowBlur = Math.max(2, size * 0.18)
  }
  const lh = size * (o.lh ?? 1.2)
  const y0 = y - ((lines.length - 1) * lh) / 2
  lines.forEach((l, i) => g.fillText(l, x, y0 + i * lh))
  g.restore()
  return w
}

/** 能放进 maxW 的字号（不低于 min） */
export function fitSize(g: CanvasRenderingContext2D, s: string, size: number, maxW: number, weight = 700, f: Fam = 'sans', min = 0): number {
  const w = txtW(g, s, { size, weight, fam: f })
  return w > maxW && w > 0 ? Math.max(min, size * (maxW / w)) : size
}

// ── 数字 / 日期 ──────────────────────────────────────────────────────

/** "8,747" "36330" "+120%" → 数值（解析不了 = fallback） */
export function numOf(s: string | number | undefined, fallback = 0): number {
  if (typeof s === 'number') return Number.isFinite(s) ? s : fallback
  const m = String(s ?? '').replace(/,/g, '').match(/[-+−]?\d+(\.\d+)?/)
  return m ? Number(m[0].replace('−', '-')) : fallback
}
/** 千分位，dec 位小数 */
export function fmtNum(v: number, dec = 0): string {
  const s = Math.abs(v).toFixed(dec)
  const [i, d] = s.split('.')
  return (v < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? '.' + d : '')
}
/** 「亿美元」口径的数：≥ 1 万亿写「x.xx 万亿」 */
export function fmtYi(v: number, unit = '亿美元'): string {
  if (unit.startsWith('亿') && Math.abs(v) >= 10000) return `${(v / 10000).toFixed(2)} 万${unit}`
  return `${fmtNum(v)} ${unit}`
}
/** 数字滚动：把 raw 里第一个数从 0 滚到它（保留前后缀和小数位） */
export function rollNum(raw: string, k: number): string {
  const m = String(raw).match(/[-+−]?\d[\d,]*(\.\d+)?/)
  if (!m || m.index === undefined) return raw
  const n = Number(m[0].replace(/,/g, '').replace('−', '-'))
  const dec = (m[1] ?? '').length > 0 ? (m[1] as string).length - 1 : 0
  const comma = m[0].includes(',')
  const cur = n * c01(k)
  const body = comma ? fmtNum(cur, dec) : cur.toFixed(dec)
  const sign = /^[+]/.test(m[0]) ? '+' : ''
  return raw.slice(0, m.index) + sign + body + raw.slice(m.index + m[0].length)
}
/** "2023-05-30" → "2023.05.30"（不是日期原样返回） */
export function fmtDate(s: string): string {
  const m = String(s).trim().match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/)
  if (!m) return s
  return m[3] ? `${m[1]}.${m[2].padStart(2, '0')}.${m[3].padStart(2, '0')}` : `${m[1]}.${m[2].padStart(2, '0')}`
}
/** 列表参数：「|」分项、「,」分字段 */
export function listOf(raw: string): string[][] {
  return String(raw ?? '')
    .split('|')
    .map((it) => it.trim())
    .filter(Boolean)
    .map((it) => it.split(/[,，]/).map((f) => f.trim()))
}

// ── 场景 ─────────────────────────────────────────────────────────────

export type FaceStyle = {
  /** 纯色（按朝向上明暗，flat 时不上） */
  fill?: string
  /** 贴图（局部单位画，tw × th；不写 = 面的局部尺寸） */
  tex?: Paint
  tw?: number
  th?: number
  /** 贴图上的字按这个底色算对比度（不写 = 卡面） */
  texBg?: string
  /**
   * 贴图面下面先铺的底色（按投影多边形直接填，c0 在左上、c1 在右下；sheen = 左上角光泽强度）。
   * 半透明的卡面底要放在这里而不是贴图里：网格三角形的接缝在半透明贴图上会叠出细线。
   */
  under?: { c0: string; c1: string; sheen?: number }
  flat?: boolean
  alpha?: number
  /** 描边 */
  edge?: string
  edgeW?: number
  /** 外发光（轮廓描一圈带模糊的线） */
  glow?: string
  glowA?: number
  glowBlur?: number
  layer?: number
  /** 背对镜头时不画（默认 true；单面板写 false） */
  cull?: boolean
  /** 不算进投影外框（飞走的盖子、粒子） */
  noFit?: boolean
  blend?: GlobalCompositeOperation
  /** 贴图面的裁剪多边形（uv 0..1，切角用） */
  clipUV?: Array<[number, number]>
  /** 景深虚化（局部单位像素；一般写 x.dof(远近)，0 = 清楚）：整块先画进离屏面再带模糊合成，贴图网格没有接缝 */
  blur?: number
}
export type BoxStyle = FaceStyle & { top?: FaceStyle; front?: FaceStyle; side?: FaceStyle; bottom?: FaceStyle; back?: FaceStyle }
export type LineO = { layer?: number; k?: number; glow?: number; dash?: number[]; alpha?: number; noFit?: boolean; cap?: CanvasLineCap; bias?: number; blur?: number }

type Prim = {
  kind: 'face' | 'line' | 'custom' | 'shadow'
  layer: number
  depth: number
  sub: number
  pts: V3[]
  n: V3
  st: FaceStyle
  noFit: boolean
  line?: { color: string; lw: number; glow: number; k: number; dash?: number[]; alpha: number; cap: CanvasLineCap }
  fn?: (c: CanvasRenderingContext2D, P: (p: V3) => P2 | null) => void
  shadow?: { a: number; blur: number; dy: number }
  /** 景深虚化（局部单位像素）：面看 st.blur，线 / 自画看这里 */
  blur?: number
}

const dist2 = (a: P2, b: P2): number => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * 一张卡这一帧的 3D 场景。draw 往里放图元，flush 一次画完（先算投影外框，超出区域就缩小推回）。
 */
export class Scene {
  readonly c: CanvasRenderingContext2D
  readonly R: Box
  readonly f: number
  readonly cx: number
  readonly cy: number
  /** 画布设备像素 / 逻辑像素 */
  readonly ds: number
  readonly pal: Pal
  readonly minPx: number
  fit = { k: 1, dx: 0, dy: 0 }
  /** 外框缩放之后再套的屏幕变换：以区域中心缩放 s、平移 x / y（滑入滑出、穿越推近用，不受外框限制） */
  post = { s: 1, x: 0, y: 0 }
  card = ''
  textScale = 1
  settled = false
  private prims: Prim[] = []
  private seq = 0

  constructor(c: CanvasRenderingContext2D, R: Box, W: number, H: number, pal: Pal) {
    this.c = c
    this.R = R
    this.f = 1.15 * Math.max(W, H)
    this.cx = R.x + R.w / 2
    this.cy = R.y + R.h / 2
    let ds = 1
    try {
      const m = c.getTransform()
      ds = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1
    } catch {
      ds = 1
    }
    this.ds = ds
    this.pal = pal
    this.minPx = 0.02 * Math.min(W, H)
  }

  /** 世界点 → 屏幕（没套外框缩放） */
  raw(p: V3): P2 | null {
    const d = this.f + p[2]
    if (d < this.f * 0.08) return null
    const s = this.f / d
    return { x: this.cx + p[0] * s, y: this.cy + p[1] * s }
  }
  /** 世界点 → 屏幕（套上外框缩放 / 推回，再套 post） */
  P = (p: V3): P2 | null => {
    const r = this.raw(p)
    if (!r) return null
    const { k, dx, dy } = this.fit
    const q = this.post
    return { x: this.cx + ((r.x - this.cx) * k + dx) * q.s + q.x, y: this.cy + ((r.y - this.cy) * k + dy) * q.s + q.y }
  }
  /** 线宽 / 模糊这类屏幕尺寸跟着缩的倍数 */
  kk(): number {
    return this.fit.k * this.post.s
  }
  /** 局部点经矩阵 m 投到屏幕 */
  at(m: Mat, p: V3): P2 | null {
    return this.P(mApply(m, p))
  }

  private push(p: Omit<Prim, 'sub'> & { sub?: number }): void {
    this.prims.push({ ...p, sub: (p.sub ?? 0) * 1e6 + this.seq++ })
  }
  private worldN(m: Mat, center: V3, n: V3): V3 {
    const a = mApply(m, center)
    const b = mApply(m, [center[0] + n[0], center[1] + n[1], center[2] + n[2]])
    return norm3(sub3(b, a))
  }
  private facing(pts: V3[], n: V3): boolean {
    let x = 0
    let y = 0
    let z = 0
    for (const p of pts) {
      x += p[0]
      y += p[1]
      z += p[2]
    }
    const k = pts.length
    return dot3(n, [x / k, y / k, z / k + this.f]) < 0
  }

  /**
   * 一个平面（局部点，贴图面按 TL TR BR BL 排），nLocal = 朝外的法线。
   * depth 不写 = 这个面自己的中心；同一个立体的几个面传同一个 depth（凸体的可见面不重叠，sub 决定先后）。
   */
  face(m: Mat, pts: V3[], nLocal: V3, st: FaceStyle, o: { depth?: number; sub?: number } = {}): void {
    const w = pts.map((p) => mApply(m, p))
    const cl: V3 = [0, 0, 0]
    for (const p of pts) {
      cl[0] += p[0] / pts.length
      cl[1] += p[1] / pts.length
      cl[2] += p[2] / pts.length
    }
    const n = this.worldN(m, cl, nLocal)
    if ((st.cull ?? true) && !this.facing(w, n)) return
    const depth = o.depth ?? w.reduce((s, p) => s + p[2], 0) / w.length
    this.push({ kind: 'face', layer: st.layer ?? 0, depth, sub: o.sub, pts: w, n, st, noFit: !!st.noFit })
  }

  /** 竖在局部 xy 平面上的矩形（正面朝镜头），贴图或纯色 */
  quad(m: Mat, x: number, y: number, z: number, w: number, h: number, st: FaceStyle): void {
    this.face(m, [[x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z]], [0, 0, -1], { tw: w, th: h, cull: false, ...st })
  }

  /** 盒子：中心 (cx, cy, cz)，尺寸 w × h × d（d 沿 z，正面在 cz − d/2） */
  box(m: Mat, cx: number, cy: number, cz: number, w: number, h: number, d: number, st: BoxStyle, o: { sub?: number } = {}): void {
    const x0 = cx - w / 2
    const x1 = cx + w / 2
    const y0 = cy - h / 2
    const y1 = cy + h / 2
    const z0 = cz - d / 2
    const z1 = cz + d / 2
    const depth = mApply(m, [cx, cy, cz])[2]
    const base: FaceStyle = { ...st }
    delete (base as BoxStyle).top
    delete (base as BoxStyle).front
    delete (base as BoxStyle).side
    delete (base as BoxStyle).bottom
    delete (base as BoxStyle).back
    const sub = o.sub ?? 0
    const f = (pts: V3[], n: V3, s: FaceStyle | undefined, tw: number, th: number, k: number): void => {
      const fs = { ...base, ...(s ?? {}) }
      if (fs.tex) {
        fs.tw = fs.tw ?? tw
        fs.th = fs.th ?? th
      }
      this.face(m, pts, n, { cull: true, ...fs }, { depth, sub: sub + k * 0.01 })
    }
    f([[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], [0, 0, 1], st.back, w, h, 0)
    f([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], st.bottom ?? st.side, w, d, 1)
    f([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [-1, 0, 0], st.side, d, h, 2)
    f([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], st.side, d, h, 3)
    f([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], [0, -1, 0], st.top, w, d, 4)
    f([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], st.front, w, h, 5)
  }

  /** 圆柱：轴向 y（柱子、硬币摞）或 z（正对镜头的圆片）；中心 (cx, cy, cz)，半径 r，长 len */
  cyl(m: Mat, cx: number, cy: number, cz: number, r: number, len: number, st: BoxStyle, o: { axis?: 'y' | 'z'; n?: number; sub?: number } = {}): void {
    const n = Math.max(6, Math.round(o.n ?? 22))
    const axis = o.axis ?? 'y'
    const depth = mApply(m, [cx, cy, cz])[2]
    const base: FaceStyle = { ...st, tex: undefined }
    const sub = o.sub ?? 0
    const ring = (t: number): V3[] => {
      const out: V3[] = []
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2
        out.push(axis === 'y' ? [cx + r * Math.cos(a), cy + t, cz + r * Math.sin(a)] : [cx + r * Math.cos(a), cy + r * Math.sin(a), cz + t])
      }
      return out
    }
    const A = ring(-len / 2)
    const B = ring(len / 2)
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n
      const a = ((i + 0.5) / n) * Math.PI * 2
      const nn: V3 = axis === 'y' ? [Math.cos(a), 0, Math.sin(a)] : [Math.cos(a), Math.sin(a), 0]
      this.face(m, [A[i], A[j], B[j], B[i]], nn, { cull: true, ...base, ...(st.side ?? {}), tex: undefined }, { depth, sub: sub + 0.001 * i })
    }
    const capA: FaceStyle = { cull: true, ...base, ...((axis === 'y' ? st.top : st.front) ?? {}) }
    const capB: FaceStyle = { cull: true, ...base, ...((axis === 'y' ? st.bottom : st.back) ?? {}) }
    this.face(m, A, axis === 'y' ? [0, -1, 0] : [0, 0, -1], { ...capA, tex: undefined }, { depth, sub: sub + 0.5 })
    this.face(m, B, axis === 'y' ? [0, 1, 0] : [0, 0, 1], { ...capB, tex: undefined }, { depth, sub: sub + 0.5 })
  }

  /** 折线（局部点）；k = 画出来的比例 */
  line(m: Mat, pts: V3[], color: string, lw: number, o: LineO = {}): void {
    if (pts.length < 2) return
    const w = pts.map((p) => mApply(m, p))
    const depth = w.reduce((s, p) => s + p[2], 0) / w.length - (o.bias ?? 0)
    this.push({ kind: 'line', layer: o.layer ?? 1, depth, pts: w, n: [0, 0, -1], st: {}, noFit: !!o.noFit, blur: o.blur, line: { color, lw, glow: o.glow ?? 0, k: o.k ?? 1, dash: o.dash, alpha: o.alpha ?? 1, cap: o.cap ?? 'round' } })
  }

  /** 自己画（拿到最终的投影函数）；anchor = 排序用的局部点 */
  custom(m: Mat, anchor: V3, fn: (c: CanvasRenderingContext2D, P: (p: V3) => P2 | null) => void, o: { layer?: number; sub?: number; pts?: V3[]; noFit?: boolean; blur?: number } = {}): void {
    const a = mApply(m, anchor)
    this.push({ kind: 'custom', layer: o.layer ?? 1, depth: a[2], sub: o.sub, pts: (o.pts ?? [anchor]).map((p) => mApply(m, p)), n: [0, 0, -1], st: {}, noFit: o.noFit ?? true, blur: o.blur, fn })
  }

  /** 软投影：局部轮廓压到画面上往下偏 dy、模糊 blur（逻辑像素） */
  shadow(m: Mat, pts: V3[], a: number, blur: number, dy: number): void {
    if (a <= 0.003) return
    this.push({ kind: 'shadow', layer: -10, depth: 0, pts: pts.map((p) => mApply(m, p)), n: [0, 0, -1], st: {}, noFit: true, shadow: { a, blur, dy } })
  }

  /** 投影外框（逻辑像素，没套外框缩放）：算外框缩放用，也给审核脚本 */
  bounds(): Box | null {
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const p of this.prims) {
      if (p.noFit) continue
      for (const w of p.pts) {
        const r = this.raw(w)
        if (!r) continue
        if (r.x < x0) x0 = r.x
        if (r.x > x1) x1 = r.x
        if (r.y < y0) y0 = r.y
        if (r.y > y1) y1 = r.y
      }
    }
    return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
  }

  /** 算外框缩放：投影外框超出区域就以中心等比缩小、再推回区域 */
  prepare(): void {
    const b = this.bounds()
    const R = this.R
    if (b && b.w > 0 && b.h > 0) {
      const k = Math.min(1, R.w / b.w, R.h / b.h)
      const nx0 = this.cx + (b.x - this.cx) * k
      const nx1 = this.cx + (b.x + b.w - this.cx) * k
      const ny0 = this.cy + (b.y - this.cy) * k
      const ny1 = this.cy + (b.y + b.h - this.cy) * k
      const dx = nx0 < R.x ? R.x - nx0 : nx1 > R.x + R.w ? R.x + R.w - nx1 : 0
      const dy = ny0 < R.y ? R.y - ny0 : ny1 > R.y + R.h ? R.y + R.h - ny1 : 0
      this.fit = { k, dx, dy }
    }
  }

  /** 套过外框缩放和 post 之后的投影外框（屏幕像素） */
  fitted(): Box | null {
    const b = this.bounds()
    if (!b) return null
    const { k, dx, dy } = this.fit
    const q = this.post
    const X = (x: number): number => this.cx + ((x - this.cx) * k + dx) * q.s + q.x
    const Y = (y: number): number => this.cy + ((y - this.cy) * k + dy) * q.s + q.y
    return { x: X(b.x), y: Y(b.y), w: X(b.x + b.w) - X(b.x), h: Y(b.y + b.h) - Y(b.y) }
  }

  /** 按图层 / 深度把图元画到 g 上（g 的变换要和画布的逻辑坐标一致；不管 alpha / 模糊） */
  drawTo(g: CanvasRenderingContext2D): void {
    const list = this.prims.slice().sort((p, q) => p.layer - q.layer || q.depth - p.depth || p.sub - q.sub)
    const saved = { ts: CUR.ts, settled: CUR.settled, card: CUR.card, minPx: CUR.minPx }
    CUR.ts = this.textScale
    CUR.settled = this.settled
    CUR.card = this.card
    CUR.minPx = this.minPx
    try {
      for (const p of list) this.drawPrim(g, p)
    } finally {
      Object.assign(CUR, saved)
    }
  }

  /** 画出来：alpha < 1 或带模糊时整张先画进离屏面再合成 */
  flush(o: { alpha?: number; blur?: number } = {}): void {
    this.prepare()
    const alpha = c01(o.alpha ?? 1)
    const blur = o.blur ?? 0
    if (alpha <= 0.003) return
    const c = this.c
    let surf: Surface | null = null
    try {
      if ((alpha < 0.995 || blur > 0.4) && canUseSurfaces()) {
        surf = acquireSurface(c.canvas.width, c.canvas.height)
        surf.ctx.setTransform(c.getTransform())
        this.drawTo(surf.ctx)
        c.save()
        c.setTransform(1, 0, 0, 1, 0, 0)
        c.globalAlpha *= alpha
        if (blur > 0.4) c.filter = `blur(${(blur * this.ds).toFixed(1)}px)`
        c.drawImage(surf.canvas, 0, 0, surf.w, surf.h, 0, 0, surf.w, surf.h)
        c.restore()
      } else {
        c.save()
        c.globalAlpha *= alpha
        this.drawTo(c)
        c.restore()
      }
    } finally {
      releaseSurface(surf)
    }
  }

  private path(g: CanvasRenderingContext2D, sp: P2[]): void {
    g.beginPath()
    g.moveTo(sp[0].x, sp[0].y)
    for (let i = 1; i < sp.length; i += 1) g.lineTo(sp[i].x, sp[i].y)
    g.closePath()
  }

  /** 带景深虚化的图元：整块先画进离屏面，再带模糊合成（直接给网格三角形加 filter 会一块块糊、露出接缝） */
  private drawPrim(g: CanvasRenderingContext2D, p: Prim): void {
    const b = p.kind === 'face' ? (p.st.blur ?? 0) : (p.blur ?? 0)
    if (b <= 0.3 || !canUseSurfaces()) {
      this.drawPrimRaw(g, p)
      return
    }
    let surf: Surface | null = null
    try {
      surf = acquireSurface(g.canvas.width, g.canvas.height)
      surf.ctx.setTransform(g.getTransform())
      this.drawPrimRaw(surf.ctx, p)
      g.save()
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.filter = `blur(${(b * this.kk() * this.ds).toFixed(1)}px)`
      g.drawImage(surf.canvas, 0, 0, surf.w, surf.h, 0, 0, surf.w, surf.h)
      g.restore()
    } finally {
      releaseSurface(surf)
    }
  }

  private drawPrimRaw(g: CanvasRenderingContext2D, p: Prim): void {
    if (p.kind === 'custom') {
      g.save()
      p.fn?.(g, this.P)
      g.restore()
      return
    }
    const sp: P2[] = []
    for (const w of p.pts) {
      const q = this.P(w)
      if (q) sp.push(q)
      else if (p.kind !== 'line') return
    }
    if (sp.length < 2) return
    if (p.kind === 'shadow' && p.shadow) {
      g.save()
      g.translate(0, p.shadow.dy * this.kk())
      if (p.shadow.blur > 0.5) g.filter = `blur(${(p.shadow.blur * this.kk() * this.ds).toFixed(1)}px)`
      g.fillStyle = `rgba(0,0,0,${c01(p.shadow.a).toFixed(3)})`
      this.path(g, sp)
      g.fill()
      g.restore()
      return
    }
    if (p.kind === 'line' && p.line) {
      const L = p.line
      let pts = sp
      if (L.k < 0.999) {
        const total = sp.slice(1).reduce((s, q, i) => s + dist2(sp[i], q), 0)
        let left = total * c01(L.k)
        pts = [sp[0]]
        for (let i = 1; i < sp.length && left > 0; i += 1) {
          const d = dist2(sp[i - 1], sp[i])
          if (d <= left) pts.push(sp[i])
          else pts.push({ x: lerp(sp[i - 1].x, sp[i].x, left / d), y: lerp(sp[i - 1].y, sp[i].y, left / d) })
          left -= d
        }
        if (pts.length < 2) return
      }
      g.save()
      g.globalAlpha *= L.alpha
      g.strokeStyle = L.color
      g.lineWidth = L.lw * this.kk()
      g.lineCap = L.cap
      g.lineJoin = 'round'
      if (L.dash) g.setLineDash(L.dash.map((d) => d * this.kk()))
      if (L.glow > 0) {
        g.shadowColor = L.color
        g.shadowBlur = L.glow * this.kk() * this.ds
      }
      g.beginPath()
      g.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i].x, pts[i].y)
      g.stroke()
      g.restore()
      return
    }
    const st = p.st
    const lit = st.flat ? 1 : litOf(p.n)
    g.save()
    if (st.alpha !== undefined) g.globalAlpha *= c01(st.alpha)
    if (st.blend) g.globalCompositeOperation = st.blend
    if (st.tex && sp.length === 4) this.drawTex(g, p, sp, lit)
    else if (st.fill) {
      g.fillStyle = litColor(st.fill, lit)
      this.path(g, sp)
      g.fill()
    }
    if (st.edge) {
      g.strokeStyle = st.edge
      g.lineWidth = (st.edgeW ?? 1) * this.kk()
      g.lineJoin = 'round'
      this.path(g, sp)
      g.stroke()
    }
    if (st.glow && (st.glowA ?? 1) > 0.005) {
      g.globalAlpha *= c01(st.glowA ?? 1)
      g.strokeStyle = st.glow
      g.lineWidth = Math.max(1, 2 * this.kk())
      g.shadowColor = st.glow
      g.shadowBlur = (st.glowBlur ?? 16) * this.kk() * this.ds
      this.path(g, sp)
      g.stroke()
    }
    g.restore()
  }

  /** 贴图面：贴图 → 离屏面 → 透视网格（copy 模式，接缝不叠）→ 合成；再按朝向上明暗 */
  private drawTex(g: CanvasRenderingContext2D, p: Prim, sp: P2[], lit: number): void {
    const st = p.st
    const tw = Math.max(1e-3, st.tw ?? 100)
    const th = Math.max(1e-3, st.th ?? 100)
    const ex = Math.max(dist2(sp[0], sp[1]), dist2(sp[3], sp[2]))
    const ey = Math.max(dist2(sp[0], sp[3]), dist2(sp[1], sp[2]))
    if (ex < 1.2 || ey < 1.2) return
    const [W0, W1, W2, W3] = p.pts
    const uvAt = (u: number, v: number): P2 | null => this.P(lerp3(lerp3(W0, W1, u), lerp3(W3, W2, u), v))
    let clipPts: P2[] | null = null
    if (st.clipUV && st.clipUV.length >= 3) {
      const cp: P2[] = []
      for (const [u, v] of st.clipUV) {
        const q = uvAt(u, v)
        if (q) cp.push(q)
      }
      if (cp.length >= 3) clipPts = cp
    }
    if (st.under) {
      const u = st.under
      const a = sp[0]
      const b = uvAt(0.35, 1) ?? sp[2]
      g.save()
      const gr = g.createLinearGradient(a.x, a.y, b.x, b.y)
      gr.addColorStop(0, u.c0)
      gr.addColorStop(1, u.c1)
      g.fillStyle = gr
      this.path(g, clipPts ?? sp)
      g.fill()
      if ((u.sheen ?? 0) > 0.003) {
        const e = uvAt(0.42, 0.42) ?? sp[2]
        const sh = g.createLinearGradient(a.x, a.y, a.x + (e.x - a.x) * 2.4, a.y + (e.y - a.y) * 2.4)
        sh.addColorStop(0, `rgba(255,255,255,${c01(u.sheen ?? 0).toFixed(3)})`)
        sh.addColorStop(0.42, 'rgba(255,255,255,0)')
        g.fillStyle = sh
        g.fill()
      }
      g.restore()
    }
    if (!canUseSurfaces()) {
      if (!st.under) {
        g.fillStyle = st.fill ?? st.texBg ?? this.pal.solid
        this.path(g, sp)
        g.fill()
      }
      return
    }
    const ds = this.ds
    const sx = ex / tw
    const sy = ey / th
    const texW = Math.round(clamp(tw * sx * ds, 2, 2600))
    const texH = Math.round(clamp(th * sy * ds, 2, 2600))
    const T = acquireSurface(texW, texH)
    let B: Surface | null = null
    try {
      const tg = T.ctx
      tg.setTransform(texW / tw, 0, 0, texH / th, 0, 0)
      const prev = { scr: CUR.scr, bg: CUR.bg, halo: CUR.halo }
      CUR.scr = Math.sqrt(sx * sy)
      CUR.bg = st.texBg ?? this.pal.solid
      CUR.halo = this.pal.glass && !st.texBg
      try {
        st.tex?.(tg, tw, th)
      } finally {
        Object.assign(CUR, prev)
      }
      let bx0 = Infinity
      let by0 = Infinity
      let bx1 = -Infinity
      let by1 = -Infinity
      for (const q of sp) {
        bx0 = Math.min(bx0, q.x)
        by0 = Math.min(by0, q.y)
        bx1 = Math.max(bx1, q.x)
        by1 = Math.max(by1, q.y)
      }
      bx0 = Math.floor(bx0) - 2
      by0 = Math.floor(by0) - 2
      const bw = Math.ceil(bx1) + 2 - bx0
      const bh = Math.ceil(by1) + 2 - by0
      const BW = Math.max(1, Math.ceil(bw * ds))
      const BH = Math.max(1, Math.ceil(bh * ds))
      B = acquireSurface(BW, BH)
      const bg = B.ctx
      const zs = p.pts.map((w) => this.f + w[2])
      const zr = Math.max(...zs) / Math.max(1, Math.min(...zs))
      const span = Math.max(ex, ey)
      const n = Math.round(clamp((span / 90) * (1 + (zr - 1) * 5), 2, 14))
      const nx = ex >= ey ? n : Math.max(2, Math.round(n * (ex / ey)))
      const ny = ey > ex ? n : Math.max(2, Math.round(n * (ey / ex)))
      drawMesh(bg, T.canvas, { x: 0, y: 0, w: texW, h: texH }, nx, ny, (u, v) => {
        const w = lerp3(lerp3(W0, W1, u), lerp3(W3, W2, u), v)
        const q = this.P(w)
        return q ? { x: (q.x - bx0) * ds, y: (q.y - by0) * ds } : null
      }, { inflate: 0.6 })
      g.save()
      if (clipPts) {
        this.path(g, clipPts)
        g.clip()
      }
      g.drawImage(B.canvas, 0, 0, BW, BH, bx0, by0, BW / ds, BH / ds)
      g.restore()
      if (!st.flat && Math.abs(lit - 1) > 0.03) {
        g.save()
        g.fillStyle = lit < 1 ? `rgba(0,0,0,${Math.min(0.7, (1 - lit) * 0.9).toFixed(3)})` : `rgba(255,255,255,${Math.min(0.3, (lit - 1) * 0.5).toFixed(3)})`
        this.path(g, clipPts ?? sp)
        g.fill()
        g.restore()
      }
    } finally {
      releaseSurface(B)
      releaseSurface(T)
    }
  }
}

// ── 出现 / 离场 / 悠动 ───────────────────────────────────────────────

/** 姿态增量：角度（°）；x / y 按卡宽 / 卡高（屏幕上平移，不受外框限制）；z 按卡片短边（往里为正）；s 缩放；ps 屏幕缩放（不受外框限制）；a 不透明度 */
type PoseK = { rx?: number; ry?: number; rz?: number; x?: number; y?: number; z?: number; s?: number; ps?: number; a?: number }
/** 要改卡面画法的出现方式：flip 前半程画卡背；unfold / scan / tiles / stack 先把整张卡画进离屏面再变形 / 裁切 / 叠影；punch 落点震动 */
export type TfAppearFx = 'flip' | 'unfold' | 'scan' | 'tiles' | 'stack' | 'punch'
type Move = { cn: string; k: PoseK; ease: Ease; pivot?: 'left' | 'bottom' | 'center'; blur?: number; sec: number; fx?: TfAppearFx; fade?: number }

/** 出现方式（从「起始」姿态到落点）。卡片在画面左边时左右镜像。所有卡都支持（变形类按整张卡的画面做，不挑卡） */
export const TF_APPEAR: Record<string, Move> = {
  swing: { cn: '侧翻转入', k: { ry: 75, z: 0.3, s: 0.9, a: 0 }, ease: E.outBack, pivot: 'left', sec: 0.7 },
  tip: { cn: '由下立起', k: { rx: 80, a: 0 }, ease: E.outBack, pivot: 'bottom', sec: 0.7 },
  fly: { cn: '由远飞近', k: { rx: 15, ry: -10, z: 6, s: 0.2, a: 0 }, ease: E.out3, blur: 1, sec: 0.8 },
  drop: { cn: '落下回弹', k: { rx: -20, rz: -4, y: -0.8, a: 0 }, ease: E.outBounce, fade: 0.25, sec: 0.8 },
  slide: { cn: '侧滑带转', k: { ry: 35, z: 0.5, x: 0.6, a: 0 }, ease: E.out3, sec: 0.6 },
  flip: { cn: '背面翻过来', k: { ry: 180 }, ease: E.outBack, fx: 'flip', sec: 0.8 },
  unfold: { cn: '从中缝展开', k: {}, ease: E.out3, fx: 'unfold', sec: 0.6 },
  scan: { cn: '全息扫描生成', k: {}, ease: E.lin, fx: 'scan', sec: 1 },
  tiles: { cn: '碎块拼合', k: {}, ease: E.out3, fx: 'tiles', sec: 0.9 },
  spin: { cn: '转一圈入场', k: { ry: -360, z: 1, s: 0.6, a: 0 }, ease: E.out3, sec: 0.9 },
  stack: { cn: '叠卡升起', k: { rx: 30, z: 0.6, s: 0.95, a: 0 }, ease: E.outBack, fx: 'stack', sec: 0.8 },
  punch: { cn: '推近砸入', k: { ps: 1.55, a: 0 }, ease: E.out3, blur: 0.6, fx: 'punch', sec: 0.45 }
}
/** 离场方式（从当时姿态到「终止」） */
export const TF_EXIT: Record<string, Move> = {
  tilt: { cn: '倾斜退远', k: { rx: 25, ry: -30, z: 3, s: 0.6, a: 0 }, ease: E.in3, sec: 0.4 },
  flipout: { cn: '翻走', k: { ry: 90, a: 0 }, ease: E.in3, sec: 0.4 },
  sink: { cn: '下沉', k: { rx: -60, y: 0.3, a: 0 }, ease: E.in3, pivot: 'bottom', sec: 0.45 },
  blur: { cn: '模糊淡出', k: { z: 0.5, s: 1.05, a: 0 }, ease: E.in3, blur: 1, sec: 0.4 },
  slideout: { cn: '滑出', k: { ry: -35, x: 0.6, a: 0 }, ease: E.in3, sec: 0.4 }
}
export const APPEAR_OPTIONS: Array<[string, string]> = Object.entries(TF_APPEAR).map(([id, m]) => [id, m.cn])
export const EXIT_OPTIONS: Array<[string, string]> = Object.entries(TF_EXIT).map(([id, m]) => [id, m.cn])

export type TfTime = {
  /** 内容时间（秒，从出现开始算；片段太短时等比压缩） */
  T: number
  /** 出现进度 0..1 */
  kA: number
  /** 离场进度 0..1 */
  X: number
  /** 落点之后、离场之前（字号检查只看这一段） */
  settled: boolean
  /** 从出现开始的真实秒数、出现用时 */
  tA: number
  aSec: number
}
const numV = (v: MotionValues, k: string, d: number): number => {
  const x = v[k]
  if (typeof x === 'number' && Number.isFinite(x)) return x
  if (typeof x === 'string' && x.trim() && Number.isFinite(Number(x))) return Number(x)
  return d
}
export function timing(v: MotionValues, t: number, D: number, still: number): TfTime {
  const delay = Math.max(0, numV(v, 'delay', 0))
  const eSec = Math.min(Math.max(0.05, numV(v, 'exitSec', 0.4)), D * 0.3)
  const aSec = Math.min(Math.max(0.05, numV(v, 'appearSec', 0.7)), Math.max(0.15, (D - eSec - delay) * 0.5))
  const tA = t - delay
  const room = D - eSec - delay - 0.25
  const squeeze = room < still ? Math.max(0.2, room / Math.max(0.1, still)) : 1
  const X = c01((t - (D - eSec)) / eSec)
  return { T: Math.max(0, tA) / squeeze, kA: c01(tA / aSec), X, settled: tA >= Math.max(aSec, still * squeeze) && X <= 0.001, tA, aSec }
}

type MoveOut = { m: Mat; a: number; blur: number; px: number; py: number; ps: number }
function moveMat(mv: Move, amt: number, fw: number, fh: number, side: number): MoveOut {
  const K = mv.k
  const S = Math.min(fw, fh)
  const pv: V3 = mv.pivot === 'left' ? [(-fw / 2) * side, 0, 0] : mv.pivot === 'bottom' ? [0, fh / 2, 0] : [0, 0, 0]
  const s = lerp(1, K.s ?? 1, amt)
  const m = chain(
    mT(pv[0], pv[1], pv[2] + (K.z ?? 0) * S * amt),
    mRot((K.rx ?? 0) * amt, (K.ry ?? 0) * amt * side, (K.rz ?? 0) * amt * side),
    mS(Math.max(0.01, s)),
    mT(-pv[0], -pv[1], -pv[2])
  )
  return {
    m,
    a: lerp(1, K.a ?? 1, c01(amt)),
    blur: (mv.blur ?? 0) * Math.max(0, amt),
    px: (K.x ?? 0) * fw * amt * side,
    py: (K.y ?? 0) * fh * amt,
    ps: Math.max(0.05, lerp(1, K.ps ?? 1, amt))
  }
}

export type TfPose = {
  root: Mat
  a: number
  blur: number
  /** 外框之后的屏幕平移 / 缩放（滑入、落下、推近） */
  post: { s: number; x: number; y: number }
  /** 这一帧要按特殊画法画的出现方式（'' = 照常画） */
  fx: TfAppearFx | ''
  /** 出现方式的进度（套过缓动，0 = 起始，1 = 落点） */
  e: number
}

/** 根姿态：朝向 + 悠动 + 出现 + 离场。side = 1 卡片在右（朝向画面中间就是往左转），−1 在左 */
export function cardPose(v: MotionValues, tm: TfTime, t: number, fw: number, fh: number, side: number, U: number): TfPose {
  const yaw = numV(v, 'yaw', 16)
  const pitch = numV(v, 'pitch', 10)
  const drift = numV(v, 'drift', 3)
  const per = Math.max(0.5, numV(v, 'driftSec', 6))
  const ph = (t / per) * Math.PI * 2
  const rx = pitch + drift * 0.6 * Math.sin(ph + 1.3) * tm.kA
  const ry = -yaw * side + drift * Math.sin(ph) * tm.kA
  const ap = TF_APPEAR[String(v.appear ?? 'swing')] ?? TF_APPEAR.swing
  const ex = TF_EXIT[String(v.exit ?? 'tilt')] ?? TF_EXIT.tilt
  const e = ap.ease(tm.kA)
  const A = moveMat(ap, 1 - e, fw, fh, side)
  const X = moveMat(ex, ex.ease(tm.X), fw, fh, side)
  let aA = A.a
  if (ap.fade) aA = c01(tm.kA / ap.fade)
  if (ap.fx === 'scan') aA = lerp(0.6, 1, tm.kA)
  let px = A.px + X.px
  // 推近砸入：落点后震两下（振幅 0.8% 短边，0.3 秒衰减完）
  if (ap.fx === 'punch' && tm.tA >= tm.aSec && tm.tA < tm.aSec + 0.3) {
    const q = (tm.tA - tm.aSec) / 0.3
    px += Math.sin(q * Math.PI * 4) * (1 - q) * 8.6 * U
  }
  let fx: TfAppearFx | '' = ''
  if (ap.fx && ap.fx !== 'punch') {
    if (tm.kA < 1 && tm.tA > 0) fx = ap.fx
    else if (ap.fx === 'stack' && tm.tA >= tm.aSec && tm.tA < tm.aSec + 0.5) fx = 'stack'
  }
  return {
    root: chain(mRot(rx, ry, 0), A.m, X.m),
    a: c01(aA) * c01(X.a),
    blur: (A.blur + X.blur) * 14 * U,
    post: { s: A.ps * X.ps, x: px, y: A.py + X.py },
    fx,
    e
  }
}

// ── 卡片上下文 ───────────────────────────────────────────────────────

export type Tx = {
  c: CanvasRenderingContext2D
  W: number
  H: number
  /** 卡片区域（画面像素） */
  R: Box
  /** 短边 / 1080 */
  U: number
  /** 画面是竖屏 */
  FP: boolean
  /** 区域横向（宽高比 ≥ 1.3）/ 竖向（< 0.85） */
  wide: boolean
  tall: boolean
  /** 落点时整张卡的外框（局部单位 ≈ 静止时的屏幕像素） */
  fw: number
  fh: number
  /** 卡片厚度（局部单位） */
  thick: number
  T: number
  t: number
  D: number
  X: number
  kA: number
  settled: boolean
  /** 内容时间 a 秒开始、走 d 秒的进度（套缓动，默认 outCubic） */
  k: (a: number, d: number, ease?: Ease) => number
  v: MotionValues
  s: (key: string, def?: string) => string
  n: (key: string, def?: number) => number
  b: (key: string, def?: boolean) => boolean
  list: (key: string, def?: string) => string[][]
  pal: Pal
  family: TfFamily
  id: string
  /** 卡片根矩阵（局部 → 世界） */
  root: Mat
  sc: Scene
  /** 在贴图上画 logo（id 不写 = 参数 logo；custom 用 logoImg） */
  logo: (g: CanvasRenderingContext2D, x: number, y: number, h: number, o?: { id?: string; align?: 'left' | 'center' | 'right'; mono?: string; alpha?: number; maxW?: number }) => number
  pic: (key: string) => CanvasImageSource | null
  rand: (seed: number) => () => number
  /**
   * 景深：离镜头远近 far（0 = 最前面、清楚，1 = 最后面）→ 虚化多少（局部单位像素，参数 dof × 12U × far）。
   * 写进 FaceStyle.blur / LineO.blur / custom 的 blur；卡片 uses 里声明 'dof' 才有 dof 参数（没声明时恒为 0）。
   */
  dof: (far: number) => number
}

// ── 板（卡片本体） ───────────────────────────────────────────────────

export type SlabO = {
  /** 厚度（不写 = 参数 thick） */
  d?: number
  /** 切角（局部单位；不写 = 参数 chamfer × 短边） */
  ch?: number
  layer?: number
  sub?: number
  face0?: string
  face1?: string
  /** 网格纹强度（不写 = 参数 grid） */
  grid?: number
  /** 边缘光（不写 = 参数 glow） */
  glow?: number
  /** 投影（不写 = 参数 shadow） */
  shadow?: number
  rim?: string
  side?: string
  back?: string
  /** 背面贴图（卡背花纹；不写 = 纯色） */
  backTex?: Paint
  texBg?: string
  noFit?: boolean
}

/** 卡面网格纹：细格 + 交点小十字 */
export function gridTex(g: CanvasRenderingContext2D, w: number, h: number, pal: Pal, k: number, cell?: number): void {
  if (k <= 0.005) return
  const gs = cell ?? Math.max(18, Math.min(w, h) / 7)
  const col = pal.dark ? pal.acc : pal.accInk
  g.save()
  g.strokeStyle = rgba(col, (pal.dark ? 0.1 : 0.12) * k)
  g.lineWidth = Math.max(0.8, gs * 0.02)
  g.beginPath()
  for (let x = gs; x < w; x += gs) {
    g.moveTo(x, 0)
    g.lineTo(x, h)
  }
  for (let y = gs; y < h; y += gs) {
    g.moveTo(0, y)
    g.lineTo(w, y)
  }
  g.stroke()
  g.fillStyle = rgba(col, (pal.dark ? 0.42 : 0.4) * k)
  const r = Math.max(1, gs * 0.05)
  for (let x = gs; x < w; x += gs) for (let y = gs; y < h; y += gs) g.fillRect(x - r * 2, y - r * 0.5, r * 4, r)
  g.restore()
}

/** 切角矩形轮廓（局部，中心在原点，顺时针） */
export function chamferPts(w: number, h: number, ch: number): Array<[number, number]> {
  const hw = w / 2
  const hh = h / 2
  return ch > 0.5
    ? [[-hw + ch, -hh], [hw - ch, -hh], [hw, -hh + ch], [hw, hh - ch], [hw - ch, hh], [-hw + ch, hh], [-hw, hh - ch], [-hw, -hh + ch]]
    : [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]
}

/** 厚板：正面贴图（卡面底 + 网格纹 + 光泽 + paint 画的内容）、四周侧面按受光明暗、切角、边缘光、软投影 */
export function slab(x: Tx, m: Mat, w: number, h: number, paint: Paint | null, o: SlabO = {}): void {
  const { sc, pal } = x
  const d = Math.max(0, o.d ?? x.thick)
  const ch = clamp(o.ch ?? x.n('chamfer', 0.05) * Math.min(w, h), 0, Math.min(w, h) * 0.3)
  const ol = chamferPts(w, h, ch)
  const hw = w / 2
  const hh = h / 2
  const depth = mApply(m, [0, 0, d / 2])[2]
  const layer = o.layer ?? 0
  const sub = o.sub ?? 0
  const shA = clamp(o.shadow ?? x.n('shadow', 0.6), 0, 1.2) * 0.45
  sc.shadow(m, ol.map(([a, b]) => [a, b, d] as V3), shA, Math.min(w, h) * 0.08, Math.min(w, h) * 0.07)
  if (o.backTex) {
    // 背面按「从背后看」的 TL TR BR BL 排（贴图不左右反）
    sc.face(m, [[hw, -hh, d], [-hw, -hh, d], [-hw, hh, d], [hw, hh, d]], [0, 0, 1], { tex: o.backTex, tw: w, th: h, fill: o.back ?? pal.back, texBg: o.back ?? pal.solid, layer, noFit: o.noFit, under: { c0: o.back ?? pal.back, c1: o.back ?? pal.back } }, { depth, sub: sub - 0.05 })
  }
  if (d > 0.3) {
    if (!o.backTex) sc.face(m, ol.map(([a, b]) => [a, b, d] as V3), [0, 0, 1], { fill: o.back ?? pal.back, layer, noFit: o.noFit }, { depth, sub })
    for (let i = 0; i < ol.length; i += 1) {
      const a = ol[i]
      const b = ol[(i + 1) % ol.length]
      const ex = b[0] - a[0]
      const ey = b[1] - a[1]
      const l = Math.hypot(ex, ey) || 1
      sc.face(m, [[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], d], [a[0], a[1], d]], [ey / l, -ex / l, 0], { fill: o.side ?? pal.side, layer, noFit: o.noFit, edge: rgba(o.rim ?? pal.acc, 0.22), edgeW: 1 }, { depth, sub: sub + 0.1 })
    }
  }
  const gk = o.grid ?? x.n('grid', 0.5)
  const face: Paint = (g, tw, th) => {
    gridTex(g, tw, th, pal, gk)
    paint?.(g, tw, th)
  }
  sc.face(m, [[-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0]], [0, 0, -1], {
    tex: face, tw: w, th: h, texBg: o.texBg, layer, noFit: o.noFit,
    under: { c0: o.face0 ?? pal.face0, c1: o.face1 ?? pal.face1, sheen: pal.dark ? 0.09 : 0.35 },
    clipUV: ch > 0.5 ? ol.map(([a, b]) => [(a + hw) / w, (b + hh) / h] as [number, number]) : undefined
  }, { depth, sub: sub + 0.2 })
  const gl = clamp(o.glow ?? x.n('glow', 0.7), 0, 2)
  const rim = o.rim ?? pal.acc
  sc.face(m, ol.map(([a, b]) => [a, b, 0] as V3), [0, 0, -1], {
    edge: rgba(rim, pal.dark ? 0.55 + 0.3 * Math.min(1, gl) : 0.75), edgeW: Math.max(1, 1.4 * x.U * (0.6 + gl * 0.6)),
    glow: gl > 0.01 ? rim : undefined, glowA: Math.min(1, gl), glowBlur: 24 * x.U * gl, layer, noFit: true
  }, { depth, sub: sub + 0.3 })
}

/** 竖在局部平面上的字牌（透明底，只有字）：中心 (cx, cy)，返回牌子宽度 */
export function label(x: Tx, m: Mat, s: string, cx: number, cy: number, z: number, o: TxtO & { layer?: number; boxW?: number }): number {
  if (!s) return 0
  const g = x.c
  g.save()
  const w = Math.min(o.boxW ?? Infinity, txtW(g, s, o) + o.size * 0.3)
  g.restore()
  const h = o.size * 1.45 * Math.max(1, s.split('\n').length)
  const align = o.align ?? 'center'
  const x0 = align === 'left' ? cx : align === 'right' ? cx - w : cx - w / 2
  x.sc.quad(m, x0, cy - h / 2, z, w, h, {
    layer: o.layer ?? 2,
    flat: true,
    texBg: o.bg,
    tex: (tg, tw, th) => txt(tg, s, align === 'left' ? o.size * 0.15 : align === 'right' ? tw - o.size * 0.15 : tw / 2, th / 2, { ...o, maxW: tw - o.size * 0.2 })
  })
  return w
}

// ── 画一张卡 ─────────────────────────────────────────────────────────

/** 卡片落点时的外框：按卡片接受的宽高比放进区域 */
export function frameIn(R: Box, aspect: [number, number] = [0.75, 1.9]): { fw: number; fh: number } {
  const a = clamp(R.w / Math.max(1, R.h), aspect[0], aspect[1])
  let fw = R.w * 0.92
  let fh = fw / a
  if (fh > R.h * 0.92) {
    fh = R.h * 0.92
    fw = fh * a
  }
  return { fw, fh }
}

/** 版式给卡片的额外姿态：pre = 套在卡片根矩阵外面的 3D 变换（桌面 / 墙 / 书页 / 旋转木马），post = 屏幕平移缩放，alpha 乘上去 */
export type CardO = { pre?: Mat; alpha?: number; post?: { s?: number; x?: number; y?: number } }

/** 卡背花纹：斜纹 + 内框 + 六边形徽记（翻牌出现的前半程） */
function cardBack(pal: Pal): Paint {
  return (g, w, h) => {
    const u = Math.min(w, h)
    g.save()
    g.strokeStyle = rgba(pal.acc, pal.dark ? 0.2 : 0.32)
    g.lineWidth = Math.max(1, u * 0.008)
    const s = u * 0.08
    g.beginPath()
    for (let x = -h; x < w; x += s) {
      g.moveTo(x, 0)
      g.lineTo(x + h, h)
    }
    g.stroke()
    g.strokeStyle = rgba(pal.acc, 0.75)
    g.lineWidth = Math.max(1.5, u * 0.014)
    g.strokeRect(u * 0.08, u * 0.08, w - u * 0.16, h - u * 0.16)
    const hex = (r: number): void => {
      g.beginPath()
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6
        if (i === 0) g.moveTo(w / 2 + r * Math.cos(a), h / 2 + r * Math.sin(a))
        else g.lineTo(w / 2 + r * Math.cos(a), h / 2 + r * Math.sin(a))
      }
      g.closePath()
    }
    hex(u * 0.22)
    g.fillStyle = rgba(pal.acc2, 0.28)
    g.fill()
    g.stroke()
    g.strokeStyle = pal.acc2
    hex(u * 0.12)
    g.stroke()
    g.restore()
  }
}

/** 根矩阵的正面背对镜头（翻牌前半程） */
function backFacing(m: Mat, f: number): boolean {
  return -m[2] * m[3] - m[6] * m[7] - m[10] * (m[11] + f) >= 0
}

const projAt = (cx: number, cy: number, f: number, x: number, y: number, z: number): P2 | null => {
  const d = f + z
  if (d < f * 0.08) return null
  const s = f / d
  return { x: cx + (x - cx) * s, y: cy + (y - cy) * s }
}

/** 出现方式 unfold / scan / tiles / stack：整张卡先画进离屏面，再按方式变形 / 裁切 / 叠影贴回 */
function flushSpecial(sc: Scene, fx: TfAppearFx, c: CanvasRenderingContext2D, W: number, H: number, R: Box, tm: TfTime, e: number, alpha: number, side: number, U: number, seed: number): void {
  sc.prepare()
  const B0 = sc.fitted()
  if (!B0 || !canUseSurfaces() || alpha <= 0.003) {
    sc.flush({ alpha })
    return
  }
  const m = Math.max(R.w, R.h) * 0.16
  const bx0 = Math.max(0, Math.floor(Math.min(R.x, B0.x) - m))
  const by0 = Math.max(0, Math.floor(Math.min(R.y, B0.y) - m))
  const bx1 = Math.min(W, Math.ceil(Math.max(R.x + R.w, B0.x + B0.w) + m))
  const by1 = Math.min(H, Math.ceil(Math.max(R.y + R.h, B0.y + B0.h) + m))
  const box: Box = { x: bx0, y: by0, w: Math.max(1, bx1 - bx0), h: Math.max(1, by1 - by0) }
  const ds = sc.ds
  const S = acquireSurface(box.w * ds, box.h * ds)
  let T: Surface | null = null
  try {
    S.ctx.setTransform(ds, 0, 0, ds, -box.x * ds, -box.y * ds)
    sc.drawTo(S.ctx)
    const ex = Math.max(B0.w, B0.h) * 0.04
    const B: Box = { x: Math.max(box.x, B0.x - ex), y: Math.max(box.y, B0.y - ex), w: 0, h: 0 }
    B.w = Math.min(box.x + box.w, B0.x + B0.w + ex) - B.x
    B.h = Math.min(box.y + box.h, B0.y + B0.h + ex) - B.y
    const src = (b: Box): Box => ({ x: (b.x - box.x) * ds, y: (b.y - box.y) * ds, w: b.w * ds, h: b.h * ds })
    const whole = (g: CanvasRenderingContext2D): void => g.drawImage(S.canvas, 0, 0, S.w, S.h, box.x, box.y, box.w, box.h)
    const P = (x: number, y: number, z: number): P2 | null => projAt(sc.cx, sc.cy, sc.f, x, y, z)
    c.save()
    c.globalAlpha *= alpha
    if (fx === 'unfold') {
      // 左右两半各自绕中缝从 90° 转到 0°（外沿往里倒，像合着的卡片打开）
      const a = (1 - e) * 90 * (Math.PI / 180)
      const mid = B.x + B.w / 2
      // 侧着的时候暗一点：只压暗卡片本身的像素（透明处不填）
      if (a > 0.02) {
        S.ctx.save()
        S.ctx.setTransform(1, 0, 0, 1, 0, 0)
        S.ctx.globalCompositeOperation = 'source-atop'
        S.ctx.fillStyle = `rgba(0,0,0,${(0.5 * Math.sin(a)).toFixed(3)})`
        S.ctx.fillRect(0, 0, S.w, S.h)
        S.ctx.restore()
      }
      for (const half of [-1, 1]) {
        const x0 = half < 0 ? B.x : mid
        const x1 = half < 0 ? mid : B.x + B.w
        const map = (u: number, vv: number): P2 | null => {
          const x = lerp(x0, x1, u)
          const d = Math.abs(x - mid)
          return P(mid + Math.sign(x - mid) * d * Math.cos(a), lerp(B.y, B.y + B.h, vv), d * Math.sin(a))
        }
        drawMesh(c, S.canvas, src({ x: x0, y: B.y, w: x1 - x0, h: B.h }), 6, 2, map, { inflate: 0.6 })
      }
    } else if (fx === 'scan') {
      // 扫描线从下往上：扫过的是实体，没扫到的是主色线框影子
      const ys = B.y + B.h * (1 - c01(tm.kA))
      c.save()
      c.beginPath()
      c.rect(box.x, ys, box.w, box.y + box.h - ys)
      c.clip()
      whole(c)
      c.restore()
      // 没扫到的部分：主色剪影切成横线（全息线框感）+ 很淡的原画
      T = acquireSurface(S.w, S.h)
      T.ctx.drawImage(S.canvas, 0, 0)
      T.ctx.globalCompositeOperation = 'source-in'
      T.ctx.fillStyle = sc.pal.acc
      T.ctx.fillRect(0, 0, S.w, S.h)
      T.ctx.globalCompositeOperation = 'destination-out'
      T.ctx.fillStyle = '#000'
      const step = Math.max(3, 4.5 * U * ds)
      for (let y = 0; y < S.h; y += step) T.ctx.fillRect(0, y + step * 0.35, S.w, step * 0.65)
      c.save()
      c.beginPath()
      c.rect(box.x, box.y, box.w, ys - box.y)
      c.clip()
      const a0 = c.globalAlpha
      c.globalAlpha = a0 * 0.1
      whole(c)
      c.globalAlpha = a0 * 0.55
      c.drawImage(T.canvas, 0, 0, S.w, S.h, box.x, box.y, box.w, box.h)
      c.restore()
      const bandH = B.h * 0.08
      const gr = c.createLinearGradient(0, ys, 0, ys + bandH)
      gr.addColorStop(0, rgba(sc.pal.acc, 0.38))
      gr.addColorStop(1, rgba(sc.pal.acc, 0))
      c.fillStyle = gr
      c.fillRect(B.x, ys, B.w, bandH)
      c.strokeStyle = sc.pal.acc
      c.lineWidth = Math.max(1.5, 2.6 * U)
      c.shadowColor = sc.pal.acc
      c.shadowBlur = 18 * U * ds
      c.beginPath()
      c.moveTo(B.x, ys)
      c.lineTo(B.x + B.w, ys)
      c.stroke()
    } else if (fx === 'tiles') {
      // 卡面切 4×3 块，每块从随机姿态错开 0.04 秒飞回
      const cols = 4
      const rows = 3
      const S0 = Math.min(B.w, B.h)
      const stag = Math.min(0.04, (tm.aSec * 0.4) / (cols * rows - 1))
      const dur = Math.max(0.1, tm.aSec - stag * (cols * rows - 1))
      const tiles: Array<{ z: number; draw: () => void }> = []
      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          const n = j * cols + i
          const r = rng(seed * 31 + n * 977 + 7)
          const rx = (r() * 2 - 1) * 60
          const ry = (r() * 2 - 1) * 60
          const rz = (r() * 2 - 1) * 30
          const z0 = (1 + r() * 2) * S0
          const pt = E.out3(c01((tm.tA - n * stag) / dur))
          const amt = 1 - pt
          if (pt <= 0.003) continue
          const tb: Box = { x: B.x + (B.w * i) / cols, y: B.y + (B.h * j) / rows, w: B.w / cols, h: B.h / rows }
          const tcx = tb.x + tb.w / 2
          const tcy = tb.y + tb.h / 2
          const M = chain(mT(tcx, tcy, z0 * amt), mRot(rx * amt, ry * amt, rz * amt), mT(-tcx, -tcy, 0))
          const map = (u: number, vv: number): P2 | null => {
            const w = mApply(M, [lerp(tb.x, tb.x + tb.w, u), lerp(tb.y, tb.y + tb.h, vv), 0])
            return P(w[0], w[1], w[2])
          }
          tiles.push({
            z: z0 * amt,
            draw: () => {
              c.save()
              c.globalAlpha *= pt
              drawMesh(c, S.canvas, src(tb), 2, 2, map, { inflate: 0.6 })
              c.restore()
            }
          })
        }
      }
      tiles.sort((p, q) => q.z - p.z)
      for (const tl of tiles) tl.draw()
    } else {
      // 叠卡升起：身后两张影子卡跟着升，落点后散开淡掉
      const land = c01((tm.tA - tm.aSec) / 0.5)
      const spread = 1 + 1.4 * E.out3(land)
      const fade = 1 - land
      const cx = B.x + B.w / 2
      const cy = B.y + B.h / 2
      for (const gi of [2, 1]) {
        const a = (gi === 1 ? 0.55 : 0.32) * fade
        if (a <= 0.003) continue
        const s = 1 - 0.035 * gi
        c.save()
        c.globalAlpha *= a
        c.filter = 'brightness(0.55) saturate(0.7)'
        c.translate(cx - side * gi * 0.035 * B.w * spread, cy - gi * 0.05 * B.h * spread)
        c.scale(s, s)
        c.translate(-cx, -cy)
        whole(c)
        c.restore()
      }
      whole(c)
    }
    c.restore()
  } finally {
    releaseSurface(T)
    releaseSurface(S)
  }
}

/** 在区域 R 里画这张卡的第 t 秒（片长 D）。返回场景（审核脚本读外框用），卡已离场返回 null */
export function drawTfCard(card: TfCard, c: CanvasRenderingContext2D, W: number, H: number, R: Box, v: MotionValues, t: number, D: number, o: CardO = {}): Scene | null {
  const pal = palOf(v, card.family)
  const tm = timing(v, t, D, card.still)
  if (tm.X >= 0.999) return null
  const { fw, fh } = frameIn(R, card.aspect)
  const U = Math.min(W, H) / 1080
  const side = R.x + R.w / 2 >= W * 0.48 ? 1 : -1
  const pose = cardPose(v, tm, t, fw, fh, side, U)
  if (o.pre) pose.root = mMul(o.pre, pose.root)
  const sc = new Scene(c, R, W, H, pal)
  sc.post = { s: pose.post.s * (o.post?.s ?? 1), x: pose.post.x + (o.post?.x ?? 0), y: pose.post.y + (o.post?.y ?? 0) }
  sc.card = card.id
  sc.textScale = clamp(numV(v, 'textScale', 1), 0.5, 2)
  sc.settled = tm.settled
  const str = (key: string, def = ''): string => {
    const x = v[key]
    return typeof x === 'string' ? x : typeof x === 'number' ? String(x) : def
  }
  const pic = (key: string): CanvasImageSource | null => {
    const p = str(key, '').trim()
    return p ? (motionPicture(p)?.image ?? null) : null
  }
  const x: Tx = {
    c, W, H, R, U,
    FP: H > W * 1.08,
    wide: R.w / Math.max(1, R.h) >= 1.3,
    tall: R.w / Math.max(1, R.h) < 0.85,
    fw, fh,
    thick: clamp(numV(v, 'thick', 0.05), 0, 0.4) * Math.min(fw, fh),
    T: tm.T, t, D, X: tm.X, kA: tm.kA, settled: tm.settled,
    k: (a, d, ease = E.out3) => ease(c01((tm.T - a) / Math.max(1e-4, d))),
    v,
    s: str,
    n: (key, def = 0) => numV(v, key, def),
    b: (key, def = false) => (typeof v[key] === 'boolean' ? (v[key] as boolean) : def),
    list: (key, def = '') => listOf(str(key, def)),
    pal,
    family: card.family,
    id: card.id,
    root: pose.root,
    sc,
    logo: (g, lx, ly, h, o = {}) => {
      const id = o.id ?? str('logo', 'none')
      if (!id || id === 'none') return 0
      const img = id === 'custom' ? pic('logoImg') : null
      let lh = h
      if (o.maxW && o.maxW > 0) {
        const iw = img ? Number((img as { width?: number }).width ?? 1) / Math.max(1, Number((img as { height?: number }).height ?? 1)) * h : logoWidth(id, h, g)
        if (iw > o.maxW) lh = (h * o.maxW) / iw
      }
      return drawLogo(g, id, lx, ly, lh, { onDark: pal.dark ? true : undefined, align: o.align, mono: o.mono, alpha: o.alpha, img })
    },
    pic,
    rand: (seed) => rng(seed),
    dof: (far) => Math.max(0, numV(v, 'dof', 0)) * 12 * U * c01(far)
  }
  if (pose.fx === 'flip' && backFacing(pose.root, sc.f)) slab(x, pose.root, fw, fh, null, { backTex: cardBack(pal) })
  else card.draw(x)
  const alpha = pose.a * c01(o.alpha ?? 1)
  if (pose.fx && pose.fx !== 'flip') {
    let seed = 0
    for (let i = 0; i < card.id.length; i += 1) seed = (seed * 31 + card.id.charCodeAt(i)) % 100003
    flushSpecial(sc, pose.fx, c, W, H, R, tm, pose.e, alpha, side, U, seed)
  } else sc.flush({ alpha, blur: pose.blur })
  return sc
}

// ── 放在哪（动效版的区域；字幕带不放：竖屏 y ≥ 0.78H、横屏 y ≥ 0.86H） ──

export const TF_ZONES: Array<[string, string]> = [
  ['auto', '自动（竖屏放下半、横屏放人的另一侧）'],
  ['lower', '下半部分（人脸在上方时）'],
  ['top', '上半部分（人脸在下方时）'],
  ['left', '左边（人在右边）'],
  ['right', '右边（人在左边）'],
  ['full', '整个画面（盖住人，短暂插一下）']
]
export const SUB_BAND = (W: number, H: number): number => (H > W * 1.08 ? 0.78 : 0.86) * H

/** 动效版的卡片区域。avoid = 人脸框 "x0,y0,x1,y1"（画面比例），横屏左右放时按脸收窄 */
export function tfRegion(zone: string, W: number, H: number, avoid = ''): Box {
  const P = H > W * 1.08
  const b = (x0: number, y0: number, x1: number, y1: number): Box => ({ x: x0 * W, y: y0 * H, w: (x1 - x0) * W, h: (y1 - y0) * H })
  let z = zone || 'auto'
  const av = String(avoid ?? '').split(/[,，\s]+/).map(Number)
  const face = av.length === 4 && av.every(Number.isFinite) && av[2] > av[0] && av[3] > av[1] ? av : null
  if (z === 'auto') z = P ? 'lower' : face && (face[0] + face[2]) / 2 > 0.55 ? 'left' : 'right'
  if (P) {
    if (z === 'top') return b(0.05, 0.06, 0.95, 0.36)
    if (z === 'full') return b(0.05, 0.1, 0.95, 0.76)
    if (z === 'left') return b(0.04, 0.4, 0.62, 0.77)
    if (z === 'right') return b(0.38, 0.4, 0.96, 0.77)
    // 没给人脸框时按口播常见构图（脸在 0.33–0.52 高）让开
    const y0 = face ? clamp(face[3] + 0.02, 0.36, 0.54) : 0.5
    return b(0.05, y0, 0.95, 0.77)
  }
  if (z === 'top') return b(0.1, 0.05, 0.9, 0.42)
  if (z === 'lower') return b(0.1, 0.56, 0.9, 0.85)
  if (z === 'full') return b(0.08, 0.08, 0.92, 0.85)
  // 没给人脸框时按人站在正中（脸宽约占画面 15%）让开
  if (z === 'left') return b(0.04, 0.08, face ? clamp(face[0] - 0.02, 0.34, 0.48) : 0.41, 0.84)
  return b(face ? clamp(face[2] + 0.02, 0.52, 0.66) : 0.59, 0.08, 0.96, 0.84)
}

// ── 卡面上常用的一块：标题（+ 副标题 / 单位 / logo） ─────────────────

/** 在贴图左上写标题、下面副标题，右上角 logo / 单位；返回标题区的底（贴图单位） */
export function headText(x: Tx, g: CanvasRenderingContext2D, w: number, h: number, title: string, o: { sub?: string; unit?: string; size?: number; pad?: number; logo?: boolean } = {}): number {
  const { pal } = x
  const pad = o.pad ?? Math.min(w, h) * 0.07
  const size = o.size ?? Math.min(h * 0.16, w * 0.085)
  let right = w - pad
  if (o.logo) {
    const lw = x.logo(g, right, pad + size * 0.55, size * 0.95, { align: 'right' })
    if (lw > 0) right -= lw + size * 0.4
  }
  if (o.unit) {
    const uw = txt(g, o.unit, right, pad + size * 0.55, { size: size * 0.5, weight: 600, color: pal.mute, align: 'right', maxW: w * 0.34 })
    right -= uw + size * 0.3
  }
  txt(g, title, pad, pad + size * 0.55, { size, weight: 900, color: pal.ink, maxW: right - pad })
  let y = pad + size * 1.2
  g.save()
  g.fillStyle = pal.acc
  g.fillRect(pad, y, size * 1.1, Math.max(2, size * 0.08))
  g.restore()
  y += size * 0.22
  if (o.sub) {
    txt(g, o.sub, pad, y + size * 0.36, { size: size * 0.5, weight: 500, color: pal.sub, maxW: w - pad * 2 })
    y += size * 0.8
  }
  return y
}
