/**
 * 贴纸 / 动效的质感画笔。
 *
 * 为什么需要这一层：原来三个贴纸文件（stickers / stickerGraphics / stickerIcons）
 * 各自抄了一份 `paint(ctx, fill, ink, width)` —— 平色填充 + 平色描边 + **写死像素的
 * lineWidth**。这个画法在深色视频画面上基本失效：
 *
 * 1. 描边色取的是分类调色板的 ink（比如 player 的 #1e1b4b），深色描边压在深色画面上
 *    等于没有轮廓，图形糊成一团色块。
 * 2. lineWidth 写死 4~8px，导致 260px 缩略图和 1080p 成片用同样的绝对宽度 ——
 *    缩略图里粗得糊住图形，成片里细得看不见。
 * 3. 没有渐变 / 投影 / 内高光，图形是「贴在」画面上而不是「浮在」画面上。
 *
 * 这里的立场：贴纸必须在**任意**背景上立得住，所以主体一律走四层结构
 *
 *     投影（落影，让它离开画面）
 *   → 亮色外描边（轮廓，通常白或纸色，这是「贴纸感」的来源）
 *   → 渐变主体（体积）
 *   → 内高光（顶部受光，收掉塑料感）
 *
 * 所有尺寸都以 `u`（单位比例）为基准，不出现绝对像素，缩放到任何画幅都一致。
 */

/* ────────────────────────────── 基础量 ────────────────────────────── */

/**
 * 贴纸的基准单位：画面短边的一段。
 *
 * 取 0.34 是因为原来的 0.38 再乘上各图形内部 0.3~0.5 的半径系数后，
 * 实际图形只有短边的 11~19%，在成片里小得没有存在感。这里把 unit 定义成
 * **图形的目标直径**，各图形直接在 ±0.5u 的方框内构图，所见即所得。
 */
export function stickerUnit(width: number, height: number, amount = 1): number {
  return Math.min(width, height) * 0.34 * amount
}

// 字体统一走 fontKit（见那里关于「五套并行字体实现」的说明）。
// 既要在本文件里用，也顺手转发出去，免得贴纸各文件再各自 import 一遍。
import { fontString } from './fontKit'

export { fontString }

/** 线宽比例：以 unit 为基准，返回可直接用的像素宽度，并保证细画幅下不消失。 */
export function strokeW(unit: number, ratio: number): number {
  return Math.max(1, unit * ratio)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/* ────────────────────────────── 颜色 ────────────────────────────── */

type Rgb = { r: number; g: number; b: number }

function parseRgb(color: string): Rgb | null {
  const raw = color.trim()
  if (raw.startsWith('#')) {
    const hex = raw.slice(1)
    const full = hex.length === 3 ? hex.split('').map((ch) => ch + ch).join('') : hex.slice(0, 6)
    if (full.length !== 6) return null
    const value = Number.parseInt(full, 16)
    if (!Number.isFinite(value)) return null
    return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 }
  }
  const match = raw.match(/rgba?\(([^)]+)\)/)
  if (match) {
    const parts = match[1].split(',').map((item) => Number.parseFloat(item))
    if (parts.length >= 3 && parts.every((n) => Number.isFinite(n))) {
      return { r: parts[0], g: parts[1], b: parts[2] }
    }
  }
  return null
}

/** 带透明度输出。解析不了就退白色，保证不会把整块画成黑。 */
export function alpha(color: string, a: number): string {
  const rgb = parseRgb(color)
  if (!rgb) return `rgba(255,255,255,${clamp01(a)})`
  return `rgba(${Math.round(rgb.r)},${Math.round(rgb.g)},${Math.round(rgb.b)},${clamp01(a)})`
}

/** 提亮：朝白色插值。用于渐变的受光端和内高光。 */
export function lighten(color: string, ratio: number): string {
  const rgb = parseRgb(color)
  if (!rgb) return '#ffffff'
  const t = clamp01(ratio)
  return `rgb(${Math.round(rgb.r + (255 - rgb.r) * t)},${Math.round(rgb.g + (255 - rgb.g) * t)},${Math.round(
    rgb.b + (255 - rgb.b) * t
  )})`
}

/** 压暗：朝黑色插值。用于渐变的背光端和落影。 */
export function darken(color: string, ratio: number): string {
  const rgb = parseRgb(color)
  if (!rgb) return '#000000'
  const t = 1 - clamp01(ratio)
  return `rgb(${Math.round(rgb.r * t)},${Math.round(rgb.g * t)},${Math.round(rgb.b * t)})`
}

/** 相对亮度（sRGB 近似）。用来判断该配深描边还是亮描边。 */
export function luma(color: string): number {
  const rgb = parseRgb(color)
  if (!rgb) return 1
  return (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255
}

/**
 * 按主体色挑一个**一定看得见**的描边色。
 *
 * 这是修掉「深色 ink 描边糊在深色画面上」的关键：描边的作用是让图形脱离背景，
 * 所以它必须和主体色有足够反差，而不是沿用调色板里那个固定的深色。
 */
export function edgeFor(fill: string, paper = '#ffffff'): string {
  return luma(fill) > 0.62 ? darken(fill, 0.55) : paper
}

/* ────────────────────────────── 路径 ────────────────────────────── */

export type PathFn = (ctx: CanvasRenderingContext2D) => void

/** 真圆角矩形。四段 arcTo 的控制点必须分别对应四个角。 */
export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

export function circlePath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath()
  ctx.arc(cx, cy, Math.max(0, r), 0, Math.PI * 2)
  ctx.closePath()
}

/**
 * 星爆 / 爆炸形。
 *
 * `jitter` 让相邻尖角长短交替错开一点 —— 完全等长的尖角一眼就是程序生成的，
 * 真实的爆炸贴纸尖角是不齐的。
 */
export function burstPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points: number,
  rotate = 0,
  jitter = 0.08
): void {
  ctx.beginPath()
  for (let i = 0; i < points * 2; i += 1) {
    const tip = i % 2 === 0
    const wobble = tip ? 1 - ((i * 7) % 5) * (jitter / 5) : 1
    const radius = (tip ? outer : inner) * wobble
    const a = (i * Math.PI) / points - Math.PI / 2 + rotate
    const x = cx + Math.cos(a) * radius
    const y = cy + Math.sin(a) * radius
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

/** 心形。上方两个圆弧用贝塞尔拉出来，底部收成尖。 */
export function heartPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  const top = cy - r * 0.42
  ctx.beginPath()
  ctx.moveTo(cx, cy + r * 0.72)
  ctx.bezierCurveTo(cx - r * 1.32, cy - r * 0.18, cx - r * 0.78, top - r * 0.58, cx, top + r * 0.1)
  ctx.bezierCurveTo(cx + r * 0.78, top - r * 0.58, cx + r * 1.32, cy - r * 0.18, cx, cy + r * 0.72)
  ctx.closePath()
}

/** 正多边形 / 尖角形，`rotate` 用弧度。 */
export function polyPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  sides: number,
  rotate = -Math.PI / 2
): void {
  ctx.beginPath()
  for (let i = 0; i < sides; i += 1) {
    const a = rotate + (i / sides) * Math.PI * 2
    const x = cx + Math.cos(a) * r
    const y = cy + Math.sin(a) * r
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

/** 对话气泡：圆角矩形 + 一个尾巴。tail 为 'bl' | 'br' | 'tl' | 'tr'。 */
export function bubblePath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  tail: 'bl' | 'br' | 'tl' | 'tr' = 'bl',
  tailSize = 0
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  const t = tailSize || Math.min(w, h) * 0.22
  const bottom = tail === 'bl' || tail === 'br'
  const left = tail === 'bl' || tail === 'tl'
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  if (bottom && !left) {
    ctx.lineTo(x + w, y + h - radius - t * 0.1)
    ctx.lineTo(x + w * 0.74 + t, y + h + t)
    ctx.lineTo(x + w * 0.74, y + h)
  }
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  if (bottom && left) {
    ctx.lineTo(x + w * 0.26, y + h)
    ctx.lineTo(x + w * 0.26 - t, y + h + t)
    ctx.lineTo(x + w * 0.26 - t * 0.1, y + h - radius * 0.2)
  }
  ctx.arcTo(x, y + h, x, y, radius)
  if (!bottom && left) {
    ctx.lineTo(x, y + radius + t * 0.1)
    ctx.lineTo(x + w * 0.26 - t, y - t)
    ctx.lineTo(x + w * 0.26, y)
  }
  ctx.arcTo(x, y, x + w, y, radius)
  if (!bottom && !left) {
    ctx.lineTo(x + w * 0.74, y)
    ctx.lineTo(x + w * 0.74 + t, y - t)
    ctx.lineTo(x + w, y + radius * 0.2)
  }
  ctx.closePath()
}

/* ────────────────────────────── 填充 ────────────────────────────── */

export type Fill = string | CanvasGradient

/**
 * 竖向体积渐变：上亮下暗。
 *
 * 光从上方来是人眼的默认假设，所以同一个色相只要上亮下暗就有体积感。
 * 平色填充缺的就是这个。
 */
export function volumeFill(
  ctx: CanvasRenderingContext2D,
  color: string,
  top: number,
  bottom: number,
  strength = 1
): CanvasGradient {
  const g = ctx.createLinearGradient(0, top, 0, bottom)
  g.addColorStop(0, lighten(color, 0.3 * strength))
  g.addColorStop(0.52, color)
  g.addColorStop(1, darken(color, 0.24 * strength))
  return g
}

/** 斜向渐变，用于长条 / 按钮类，比竖向更有流动感。 */
export function sweepFill(
  ctx: CanvasRenderingContext2D,
  color: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  strength = 1
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1)
  g.addColorStop(0, lighten(color, 0.26 * strength))
  g.addColorStop(1, darken(color, 0.2 * strength))
  return g
}

/** 球面渐变：受光点偏左上，用于圆形主体。 */
export function orbFill(
  ctx: CanvasRenderingContext2D,
  color: string,
  cx: number,
  cy: number,
  r: number,
  strength = 1
): CanvasGradient {
  const g = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.4, r * 0.06, cx, cy, r * 1.06)
  g.addColorStop(0, lighten(color, 0.46 * strength))
  g.addColorStop(0.45, color)
  g.addColorStop(1, darken(color, 0.3 * strength))
  return g
}

/** 双色渐变，给需要明确色彩跨度的贴纸（热门 / 科技类常用）。 */
export function duoFill(
  ctx: CanvasRenderingContext2D,
  from: string,
  to: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1)
  g.addColorStop(0, from)
  g.addColorStop(1, to)
  return g
}

/* ────────────────────────────── 阴影 / 发光 ────────────────────────────── */

export function clearShadow(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0
}

/**
 * 落影。
 *
 * 用两段而不是一段：近距离的小模糊定位置（让图形「贴地」），
 * 远距离的大模糊给氛围。单段 shadowBlur 要么发虚要么发死。
 */
export function dropShadow(ctx: CanvasRenderingContext2D, unit: number, strength = 1): void {
  ctx.shadowColor = `rgba(0,0,0,${0.34 * strength})`
  ctx.shadowBlur = unit * 0.16
  ctx.shadowOffsetY = unit * 0.045
}

export function softShadow(ctx: CanvasRenderingContext2D, unit: number, strength = 1): void {
  ctx.shadowColor = `rgba(0,0,0,${0.26 * strength})`
  ctx.shadowBlur = unit * 0.34
  ctx.shadowOffsetY = unit * 0.1
}

/**
 * 多级发光。
 *
 * 单次 `shadowBlur` 的衰减曲线是固定的，看起来像一圈均匀的雾。真实发光是
 * 中心硬、外缘软，所以这里按三级半径递增、透明度递减各画一遍。
 */
export function glowPath(
  ctx: CanvasRenderingContext2D,
  path: PathFn,
  color: string,
  unit: number,
  strength = 1
): void {
  const steps: Array<[number, number]> = [
    [0.1, 0.5],
    [0.24, 0.3],
    [0.46, 0.16]
  ]
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (const [radius, a] of steps) {
    ctx.shadowColor = alpha(color, a * strength)
    ctx.shadowBlur = unit * radius
    ctx.fillStyle = alpha(color, 0.5 * strength)
    path(ctx)
    ctx.fill()
  }
  ctx.restore()
  clearShadow(ctx)
}

/** 径向光斑，给「发光中心」打底。不描边，纯氛围。 */
export function haloFill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  a = 0.3
): void {
  const g = ctx.createRadialGradient(cx, cy, r * 0.04, cx, cy, r)
  g.addColorStop(0, alpha(color, a))
  g.addColorStop(0.55, alpha(color, a * 0.34))
  g.addColorStop(1, alpha(color, 0))
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
}

/* ────────────────────────────── 主体画法 ────────────────────────────── */

export type ShapeStyle = {
  /** 主体填充，字符串或渐变 */
  fill?: Fill
  /** 外描边色。传 null 显式关掉 */
  edge?: string | null
  /** 外描边宽度比例（相对 unit） */
  edgeRatio?: number
  /** 内描边（压在外描边里侧），给双层轮廓 */
  inner?: string | null
  innerRatio?: number
  /** 落影强度，0 关闭 */
  shadow?: number
  /** 发光色，不传不发光 */
  glow?: string | null
  glowStrength?: number
  /** 顶部内高光强度，0 关闭 */
  sheen?: number
  /** 整体透明度乘子 */
  opacity?: number
}

/**
 * 画一个有质感的实体形状。这是替代旧 `paint()` 的唯一入口。
 *
 * 层序固定：发光 → 落影 → 外描边 → 主体 → 内描边 → 内高光。
 *
 * 外描边用「粗 stroke 垫在下面，再 fill 盖住内半边」实现：stroke 是沿路径
 * 居中的，填充盖掉内侧一半后，视觉上剩下的就是纯外描边，不会侵蚀主体。
 */
export function paintShape(
  ctx: CanvasRenderingContext2D,
  path: PathFn,
  unit: number,
  style: ShapeStyle = {}
): void {
  const {
    fill = '#ffffff',
    edge,
    edgeRatio = 0.052,
    inner = null,
    innerRatio = 0.016,
    shadow = 1,
    glow = null,
    glowStrength = 1,
    sheen = 0,
    opacity = 1
  } = style

  ctx.save()
  if (opacity !== 1) ctx.globalAlpha *= clamp01(opacity)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  if (glow) glowPath(ctx, path, glow, unit, glowStrength)

  // 外描边：先描粗的，再让主体填充压住内侧
  if (edge !== null) {
    const edgeColor = edge ?? '#ffffff'
    if (shadow > 0) dropShadow(ctx, unit, shadow)
    ctx.strokeStyle = edgeColor
    ctx.lineWidth = strokeW(unit, edgeRatio) * 2
    path(ctx)
    ctx.stroke()
    clearShadow(ctx)
  } else if (shadow > 0) {
    // 没有外描边时，落影要挂在主体上
    dropShadow(ctx, unit, shadow)
    ctx.fillStyle = typeof fill === 'string' ? fill : '#000'
    path(ctx)
    ctx.fill()
    clearShadow(ctx)
  }

  ctx.fillStyle = fill
  path(ctx)
  ctx.fill()

  if (inner) {
    ctx.strokeStyle = inner
    ctx.lineWidth = strokeW(unit, innerRatio)
    path(ctx)
    ctx.stroke()
  }

  if (sheen > 0) {
    // 顶部内高光：把路径当裁剪区，在上缘扫一道白色渐变
    ctx.save()
    path(ctx)
    ctx.clip()
    const g = ctx.createLinearGradient(0, -unit * 0.5, 0, unit * 0.16)
    g.addColorStop(0, `rgba(255,255,255,${0.42 * sheen})`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(-unit, -unit * 0.5, unit * 2, unit * 0.7)
    ctx.restore()
  }

  ctx.restore()
}

/**
 * 画一条有质感的描边线（不填充），比如勾、箭头杆、波形。
 *
 * 同样是双层：亮色垫底加宽一点当轮廓，主色压在上面。
 */
export function paintStroke(
  ctx: CanvasRenderingContext2D,
  path: PathFn,
  unit: number,
  style: {
    color?: string
    width?: number
    edge?: string | null
    edgeRatio?: number
    shadow?: number
    glow?: string | null
    cap?: CanvasLineCap
    dash?: number[]
    dashOffset?: number
    opacity?: number
  } = {}
): void {
  const {
    color = '#ffffff',
    width = 0.09,
    edge,
    edgeRatio = 0.046,
    shadow = 0.8,
    glow = null,
    cap = 'round',
    dash,
    dashOffset = 0,
    opacity = 1
  } = style
  ctx.save()
  if (opacity !== 1) ctx.globalAlpha *= clamp01(opacity)
  ctx.lineJoin = 'round'
  ctx.lineCap = cap
  if (dash) {
    ctx.setLineDash(dash)
    ctx.lineDashOffset = dashOffset
  }
  const main = strokeW(unit, width)

  if (glow) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = alpha(glow, 0.5)
    ctx.shadowColor = alpha(glow, 0.6)
    ctx.shadowBlur = unit * 0.2
    ctx.lineWidth = main
    path(ctx)
    ctx.stroke()
    ctx.restore()
    clearShadow(ctx)
  }

  if (edge !== null) {
    if (shadow > 0) dropShadow(ctx, unit, shadow)
    ctx.strokeStyle = edge ?? '#ffffff'
    ctx.lineWidth = main + strokeW(unit, edgeRatio) * 2
    path(ctx)
    ctx.stroke()
    clearShadow(ctx)
  }

  ctx.strokeStyle = color
  ctx.lineWidth = main
  path(ctx)
  ctx.stroke()
  if (dash) ctx.setLineDash([])
  ctx.restore()
}

/* ────────────────────────────── 文字 ────────────────────────────── */

/**
 * 贴纸 / 花字的字体。
 *
 * 已收口到 `fontKit`。原来这里写死 `Microsoft YaHei` 优先，而字幕那套写死
 * `Noto Sans SC` 优先 —— 同一画面里字幕和花字的中文来自两种不同字体，
 * 而且贴纸这一侧完全不读用户的字体参数。
 *
 * @param family 字体档位 key（见 fontKit 的 FONT_FACES）。不传就是黑体。
 */
export function stickerFont(size: number, weight = 800, family?: string): string {
  return fontString({ family, size: Math.max(9, size), weight })
}

/**
 * 花字：描边 + 填充 + 落影。
 *
 * 贴纸上的字和正文不同，必须自带轮廓 —— 否则压到相近亮度的画面上就读不出来。
 * 描边走 `lineJoin: round` 且分两层，避免尖角处炸出毛刺。
 */
export function paintText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  unit: number,
  style: {
    size?: number
    weight?: number
    color?: Fill
    edge?: string | null
    edgeRatio?: number
    shadow?: number
    glow?: string | null
    align?: CanvasTextAlign
    baseline?: CanvasTextBaseline
    tracking?: string
    opacity?: number
    /**
     * 可用宽度。超了就按比例缩字号（缩到 55% 兜底），不截断 ——
     * 花字是主视觉，宁可小一点也不能出画。
     *
     * 加这个参数的原因：paintText 原来完全不管宽度，而它画的就是「用户会改的那句话」。
     * 大数字 / 钩子标题这类元件文案一长就直接冲出画面两侧
     * （tmp-audit/overflow.cjs 量到 number-pop 单边溢出 252px）。
     */
    maxWidth?: number
  } = {}
): void {
  const {
    size = 0.26,
    weight = 800,
    color = '#ffffff',
    edge,
    edgeRatio = 0.05,
    shadow = 1,
    glow = null,
    align = 'center',
    baseline = 'middle',
    tracking,
    opacity = 1,
    maxWidth
  } = style
  ctx.save()
  if (opacity !== 1) ctx.globalAlpha *= clamp01(opacity)
  let px = unit * size
  ctx.font = stickerFont(px, weight)
  let draw = text
  if (maxWidth !== undefined && maxWidth > 0) {
    const wide = ctx.measureText(draw).width
    if (wide > maxWidth) {
      px = Math.max(px * 0.55, px * (maxWidth / wide))
      ctx.font = stickerFont(px, weight)
      // 缩到 55% 还是放不下（几十个字的长句），只能截断 —— 出画比不好看严重
      if (ctx.measureText(draw).width > maxWidth) {
        while (draw.length > 1 && ctx.measureText(`${draw}…`).width > maxWidth) draw = draw.slice(0, -1)
        draw = `${draw}…`
      }
    }
  }
  ctx.textAlign = align
  ctx.textBaseline = baseline
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2
  const spaced = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if (tracking !== undefined && typeof spaced.letterSpacing === 'string') {
    spaced.letterSpacing = tracking
  }

  if (glow) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.shadowColor = alpha(glow, 0.65)
    ctx.shadowBlur = unit * 0.22
    ctx.fillStyle = alpha(glow, 0.45)
    ctx.fillText(draw, x, y)
    ctx.restore()
    clearShadow(ctx)
  }

  if (edge !== null) {
    if (shadow > 0) dropShadow(ctx, unit, shadow)
    ctx.strokeStyle = edge ?? '#ffffff'
    ctx.lineWidth = strokeW(unit, edgeRatio) * 2
    ctx.strokeText(draw, x, y)
    clearShadow(ctx)
  }

  ctx.fillStyle = color
  ctx.fillText(draw, x, y)
  if (tracking !== undefined && typeof spaced.letterSpacing === 'string') {
    spaced.letterSpacing = '0px'
  }
  ctx.restore()
}

/** 量一段花字的宽度（含描边外扩），用于自适应底板。 */
export function measureText(
  ctx: CanvasRenderingContext2D,
  text: string,
  unit: number,
  size = 0.26,
  weight = 800
): number {
  ctx.save()
  ctx.font = stickerFont(unit * size, weight)
  const w = ctx.measureText(text).width
  ctx.restore()
  return w + strokeW(unit, 0.05) * 2
}

/* ────────────────────────────── 板材 ────────────────────────────── */

/**
 * 文案底板：自适应文字宽度的胶囊 / 圆角板。
 *
 * 文案类贴纸原来大量落到「hash 取模随机给个形状」的兜底里，
 * 正确的做法是给它一块排版过的板 —— 这是短视频里花字的标准形态。
 */
export function paintPlate(
  ctx: CanvasRenderingContext2D,
  text: string,
  unit: number,
  style: {
    fill?: string
    textColor?: string
    edge?: string
    size?: number
    weight?: number
    radius?: number
    padX?: number
    padY?: number
    tilt?: number
    shadow?: number
    glow?: string | null
    accent?: string | null
    sheen?: number
  } = {}
): { w: number; h: number } {
  const {
    fill = '#fe2c55',
    textColor = '#ffffff',
    edge = '#ffffff',
    size = 0.24,
    weight = 800,
    radius = 0.16,
    padX = 0.2,
    padY = 0.12,
    tilt = 0,
    shadow = 1,
    glow = null,
    accent = null,
    sheen = 0.5
  } = style
  const tw = measureText(ctx, text, unit, size, weight)
  const w = tw + unit * padX * 2
  const h = unit * size + unit * padY * 2
  ctx.save()
  if (tilt) ctx.rotate(tilt)
  const draw: PathFn = (c) => roundRectPath(c, -w / 2, -h / 2, w, h, unit * radius)
  paintShape(ctx, draw, unit, {
    fill: sweepFill(ctx, fill, -w / 2, -h / 2, w / 2, h / 2),
    edge,
    edgeRatio: 0.036,
    shadow,
    glow,
    sheen
  })
  if (accent) {
    ctx.save()
    draw(ctx)
    ctx.clip()
    ctx.fillStyle = accent
    ctx.fillRect(-w / 2, -h / 2, unit * 0.05, h)
    ctx.restore()
  }
  paintText(ctx, text, 0, unit * 0.012, unit, {
    size,
    weight,
    color: textColor,
    edge: null,
    shadow: 0
  })
  ctx.restore()
  return { w, h }
}

/* ────────────────────────────── 装饰 ────────────────────────────── */

/**
 * 放射线。
 *
 * 和原来等宽直线的区别：每条是从内到外收窄的**楔形**，且长度错开。
 * 漫画里的集中线就是楔形，等宽直线看起来像栅栏。
 */
export function paintRays(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  count: number,
  color: string,
  opts: { rotate?: number; width?: number; taper?: number; opacity?: number } = {}
): void {
  const { rotate = 0, width = 0.16, taper = 0.18, opacity = 0.7 } = opts
  ctx.save()
  ctx.globalAlpha *= clamp01(opacity)
  for (let i = 0; i < count; i += 1) {
    const a = rotate + (i / count) * Math.PI * 2
    // 长度错开：完全等长会看出是程序画的
    const reach = r1 * (0.82 + ((i * 11) % 7) * 0.026)
    const halfIn = (r0 * width) / 2 + r0 * 0.02
    const halfOut = halfIn * taper
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const nx = -sa
    const ny = ca
    ctx.beginPath()
    ctx.moveTo(cx + ca * r0 + nx * halfIn, cy + sa * r0 + ny * halfIn)
    ctx.lineTo(cx + ca * reach + nx * halfOut, cy + sa * reach + ny * halfOut)
    ctx.lineTo(cx + ca * reach - nx * halfOut, cy + sa * reach - ny * halfOut)
    ctx.lineTo(cx + ca * r0 - nx * halfIn, cy + sa * r0 - ny * halfIn)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  ctx.restore()
}

/** 小闪点（四角星），用来点缀。`spin` 让它随时间转。 */
export function paintSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  opts: { spin?: number; opacity?: number; edge?: string | null } = {}
): void {
  const { spin = 0, opacity = 1, edge = null } = opts
  const path: PathFn = (c) => {
    c.beginPath()
    for (let i = 0; i < 8; i += 1) {
      const long = i % 2 === 0
      const radius = long ? r : r * 0.3
      const a = (i * Math.PI) / 4 + spin
      const x = cx + Math.cos(a) * radius
      const y = cy + Math.sin(a) * radius
      if (i === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.closePath()
  }
  paintShape(ctx, path, r * 2, {
    fill: color,
    edge,
    edgeRatio: 0.06,
    shadow: 0,
    glow: color,
    glowStrength: 0.7,
    opacity
  })
}

/** 颗粒：给板材加一点噪点，收掉大面积纯色的塑料感。 */
export function paintGrain(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  amount = 0.05,
  seed = 1
): void {
  ctx.save()
  ctx.globalAlpha *= clamp01(amount)
  const step = Math.max(2, Math.round(Math.min(w, h) / 34))
  for (let py = 0; py < h; py += step) {
    for (let px = 0; px < w; px += step) {
      const n = Math.sin((px * 12.9898 + py * 78.233 + seed * 43.1) * 0.5) * 43758.5453
      const v = n - Math.floor(n)
      if (v < 0.5) continue
      ctx.fillStyle = v > 0.82 ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.45)'
      ctx.fillRect(x + px, y + py, step * 0.7, step * 0.7)
    }
  }
  ctx.restore()
}
