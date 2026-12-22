/**
 * 包装层画法。色板 / 板材 / 字阶对照 RemotionUI CODE_THEMES + lower-third：
 * window #0B0C11、1px 边、顶部内高光、阴影 0 20 52、字色 #D8DCE4 / #7A828F。
 * 实现是本项目原写，不拷仓库源码。
 */

import { strParam, type MotionValues } from './motionParams'
import { clearShadow, plateShadow } from './remotionMotion'

export const THEME = {
  page: '#07070B',
  window: '#0B0C11',
  windowFill: 'rgba(11,12,17,0.94)',
  header: 'rgba(255,255,255,0.035)',
  border: 'rgba(255,255,255,0.09)',
  highlight: 'rgba(255,255,255,0.14)',
  gutter: 'rgba(255,255,255,0.02)',
  /**
   * 字色。原值 #D8DCE4 / #7A828F 取自代码编辑器主题 —— 那是给**纯黑背景**配的。
   * 包装压在实拍视频上时，主字发灰、副字（#7A828F）在中灰画面上几乎和背景同色，
   * 缩略图里一眼看过去就是「灰扑扑、不精神」。提亮到接近白 / 浅灰，层级仍然保留。
   */
  fg: '#F2F4F8',
  dim: '#A3ABB8',
  faint: '#5C6475',
  band: 'rgba(255,255,255,0.05)',
  shadow: 'rgba(0,0,0,0.55)',
  accent: '#E8B86D',
  teal: '#2DD4BF',
  cyan: '#22D3EE',
  pink: '#F472B6',
  green: '#4ADE80',
  red: '#FE2C55',
  ink: '#111318',
  paper: '#F4F4F2'
} as const

const FACE = '"Microsoft YaHei","PingFang SC","Noto Sans SC","Inter",sans-serif'
const MONO = '"Cascadia Mono","JetBrains Mono","Consolas",monospace'

/**
 * 字号总缩放。
 *
 * 检查器给每一个带文案的元件都挂了「字号」滑杆（motionParams 的 TEXT_SIZE_PARAM），
 * 可本文件的字阶全是按参考分辨率算好的绝对值，原来根本不读这个参数 ——
 * 结果 talkCards* / motionKit / motion.ts 里凡是走 setType 的元件，
 * 字号滑杆从 0.5 拖到 2.2 画面一动不动。用 tmp-audit/audit.cjs 量过：
 * title + lower 这 29 个里有 28 个中招（唯一没中的 one-line 用的是 motion.ts
 * 自己那个已经乘过 textSize 的 font()）。
 *
 * 由 motion.ts 的 paintMotion 在每个资产绘制前设好、画完还原。
 * 贴纸（stickers）和分屏（split）走的是另外的入口，那里这个值始终是 1。
 */
let typeScale = 1

/** 设置字号总缩放，返回上一个值，便于调用方还原（嵌套绘制时不会串味）。 */
export function setTypeScale(scale: number): number {
  const prev = typeScale
  typeScale = Number.isFinite(scale) && scale > 0 ? Math.min(2.2, Math.max(0.5, scale)) : 1
  return prev
}

export function typeface(size: number, weight = 600): string {
  return `${weight} ${Math.max(11, Math.round(size * typeScale))}px ${FACE}`
}

export function monoFace(size: number, weight = 500): string {
  return `${weight} ${Math.max(10, Math.round(size * typeScale))}px ${MONO}`
}

export function setType(
  ctx: CanvasRenderingContext2D,
  size: number,
  opts?: {
    weight?: number
    color?: string
    align?: CanvasTextAlign
    baseline?: CanvasTextBaseline
    tracking?: string
    mono?: boolean
  }
): void {
  ctx.font = opts?.mono ? monoFace(size, opts?.weight ?? 500) : typeface(size, opts?.weight ?? 600)
  ctx.fillStyle = opts?.color ?? THEME.fg
  ctx.textAlign = opts?.align ?? 'left'
  ctx.textBaseline = opts?.baseline ?? 'alphabetic'
  const spaced = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if (typeof spaced.letterSpacing === 'string') {
    spaced.letterSpacing = opts?.tracking ?? '0px'
  }
}

const TEXT_KEYS = ['text', 'text2', 'text3', 'text4', 'text5'] as const

/**
 * 按槽位取用户文案。
 *
 * 绝大多数卡片不用它 —— paintMotion 会拦截 fillText，按绘制顺序把用户文案替换进去。
 * 但有两种情况那条通路是错的，必须自己读：
 *
 *   1. 文案要参与计算。打字机要按字数切片、计数要参与排版测量 ——
 *      拦截发生在 fillText 那一瞬间，等到那时候已经来不及了。
 *      （type-sub 就是这样：一旦用户填了字幕，拦截会在第二帧直接把整句塞回去，
 *        打字机效果从「听」跳到全句，动画等于没了。）
 *   2. 槽位内容是纯数字。isCopy 会跳过 '04' 这种纯数字串不计槽位，
 *      于是后面所有槽位整体错位一格 —— 用户在「标题」里写的字跑到编号上。
 *
 * 自己读了的资产要在定义里标 `ownsText: true`，让 paintMotion 别再替换一遍。
 */
export function slotText(values: MotionValues | undefined, index: number, fallback: string): string {
  const next = strParam(values, TEXT_KEYS[index] ?? 'text').trim()
  return next || fallback
}

/**
 * 超宽文本截断加省略号。
 *
 * 这些卡片的底板宽度是固定的，而文案用户能改 —— 不裁就会顶出底板。
 * 注意 maxW <= 0 时原样返回，调用方要自己判断「窄到放不下就别画」。
 */
export function ellipsis(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (!(maxW > 0) || ctx.measureText(text).width <= maxW) return text
  let out = text
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1)
  return `${out}…`
}

export function safePad(w: number, h: number): { l: number; r: number; t: number; b: number } {
  return {
    l: Math.round((80 / 1080) * w),
    r: Math.round((80 / 1080) * w),
    t: Math.round((100 / 1080) * h),
    b: Math.round((100 / 1080) * h)
  }
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

export function hexAlpha(color: string, alpha: number): string {
  const hex = color.trim()
  if (!hex.startsWith('#') || (hex.length !== 7 && hex.length !== 4)) {
    return `rgba(255,255,255,${alpha})`
  }
  const full =
    hex.length === 4
      ? [hex[1] + hex[1], hex[2] + hex[2], hex[3] + hex[3]]
      : [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)]
  const [r, g, b] = full.map((item) => parseInt(item, 16))
  return `rgba(${r},${g},${b},${alpha})`
}

export type PlateOpts = {
  fill?: string
  accent?: string
  accentW?: number
  shadow?: boolean
  radius?: number
}

export type ThemeColor = string

/** 板：底色 + 外阴影 + 1px 边 + 顶部内高光，可选左侧强调条。 */
export function fillPlate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  u: number,
  opts?: PlateOpts
): void {
  const r = opts?.radius ?? Math.min(16 * u, w / 2, h / 2)
  if (opts?.shadow !== false) plateShadow(ctx, u, THEME.shadow)
  const fill = opts?.fill ?? THEME.windowFill
  if (fill === THEME.windowFill) {
    /**
     * 默认深色板改成自上而下的轻微渐变（上亮下暗）。
     * 纯平的 #0B0C11 压在画面上像一块挖掉的黑洞；带一点明度过渡，板子才有「材质」。
     */
    const grad = ctx.createLinearGradient(0, y, 0, y + h)
    grad.addColorStop(0, 'rgba(28,31,41,0.95)')
    grad.addColorStop(1, 'rgba(10,11,16,0.95)')
    ctx.fillStyle = grad
  } else {
    ctx.fillStyle = fill
  }
  roundRect(ctx, x, y, w, h, r)
  ctx.fill()
  clearShadow(ctx)
  // 边和顶部高光是「参考分辨率下的 1px」，不是「设备 1px」。
  // 写死 1 的话，1080p 导出是 1px、4K 导出还是 1px ——
  // 同一个元件在两种输出里边框的相对粗细差一倍，4K 上几乎看不见。
  const hair = Math.max(1, u)
  ctx.save()
  roundRect(ctx, x, y, w, h, r)
  ctx.clip()
  ctx.strokeStyle = THEME.highlight
  ctx.lineWidth = hair
  ctx.beginPath()
  ctx.moveTo(x + hair, y + hair / 2)
  ctx.lineTo(x + w - hair, y + hair / 2)
  ctx.stroke()
  if (opts?.accent) {
    ctx.fillStyle = opts.accent
    ctx.fillRect(x, y, opts.accentW ?? 5 * u, h)
  }
  ctx.restore()
  ctx.strokeStyle = THEME.border
  ctx.lineWidth = hair
  roundRect(ctx, x, y, w, h, r)
  ctx.stroke()
}

export function fillPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  u: number,
  fill: string = THEME.windowFill
): void {
  fillPlate(ctx, x, y, w, h, u, { fill, radius: h / 2, shadow: false })
}

/**
 * 角标胶囊。宽度跟着文案走，maxWidth 是上限。
 *
 * 不给上限的话，用户把角标文案写长一点，胶囊就无限长出去 ——
 * 它是居中画的，两头一起冲出画面。
 */
export function fillBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  label: string,
  u: number,
  color: string = THEME.accent,
  maxWidth?: number,
  /**
   * 'center'（默认）把 cx 当中心；'left' 把 cx 当左边缘。
   *
   * 贴着底板左侧放的角标必须用 'left'：按中心摆的话，胶囊一变宽就往左长，
   * 而左边已经是底板边缘了 —— 直接长到板外去。
   */
  anchor: 'center' | 'left' = 'center'
): void {
  setType(ctx, 13 * u, { weight: 600, color, align: 'center', baseline: 'middle', tracking: '0.1em' })
  const cap = maxWidth !== undefined && maxWidth > 0 ? maxWidth : Number.POSITIVE_INFINITY
  const text = ellipsis(ctx, label, cap - 26 * u)
  const tw = Math.min(cap, Math.max(56 * u, ctx.measureText(text).width + 26 * u))
  const th = 28 * u
  const bx = anchor === 'left' ? cx : cx - tw / 2
  ctx.fillStyle = hexAlpha(color, 0.12)
  roundRect(ctx, bx, cy - th / 2, tw, th, 999)
  ctx.fill()
  ctx.strokeStyle = hexAlpha(color, 0.4)
  ctx.lineWidth = Math.max(1, u)
  roundRect(ctx, bx, cy - th / 2, tw, th, 999)
  ctx.stroke()
  setType(ctx, 13 * u, { weight: 600, color, align: 'center', baseline: 'middle', tracking: '0.1em' })
  // 0.5 是视觉居中的微调量，按 u 走才能在 4K 和缩略图上是同一个相对量
  ctx.fillText(text, bx + tw / 2, cy + u * 0.5)
}

export function fillHairline(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  u: number,
  color: string = THEME.accent
): void {
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(2, 3 * u)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + w, y)
  ctx.stroke()
}

export function pageWash(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.42): void {
  ctx.fillStyle = hexAlpha(THEME.page, alpha)
  ctx.fillRect(0, 0, w, h)
}

/**
 * 强调辉光。
 *
 * radius 是个圆的半径，所以调用方要按**短边**给（Math.min(w, h) * k），
 * 不能按 w 给。按 w 给的话横屏 16:9 上 0.45w 已经盖掉画面高度的 80%，
 * 换到竖屏 9:16 同一个系数只剩 25% —— 同一个元件在两种画幅上是两个效果。
 * （tmp-audit/audit.cjs 的 aspect 检查就是拿横竖屏着墨量比抓这个的。）
 * 例外是画在底板内部的辉光，那种按底板宽度给才对。
 */
export function accentGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string = THEME.accent,
  alpha = 0.22
): void {
  const g = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius)
  g.addColorStop(0, hexAlpha(color, alpha))
  g.addColorStop(0.72, hexAlpha(color, 0))
  ctx.fillStyle = g
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)
}

export function strokeRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  progress: number,
  color: string,
  width: number
): void {
  ctx.lineCap = 'round'
  ctx.lineWidth = width
  ctx.strokeStyle = THEME.band
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = color
  ctx.beginPath()
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, Math.max(0, progress)))
  ctx.stroke()
}

export function checkMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  color: string = THEME.accent
): void {
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(2, s * 0.18)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(x - s * 0.28, y)
  ctx.lineTo(x - s * 0.04, y + s * 0.22)
  ctx.lineTo(x + s * 0.32, y - s * 0.22)
  ctx.stroke()
}

export function liveDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, pulse = 1): void {
  ctx.fillStyle = hexAlpha(color, 0.22 * pulse)
  ctx.beginPath()
  ctx.arc(x, y, r * 1.7, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}
