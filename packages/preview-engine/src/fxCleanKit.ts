/**
 * 简约演示 / 律动图文 共用的「干净零件库」底座：配色、缓动、圆角块、柔影、按脸取景、逐字排版。
 *
 * 这一套零件的规矩（两个技能共同的要求）：
 * - 所有字（字幕、关键词、标题、花字）都**不描边**，靠底色块 / 柔和投影 / 版面留白保证看得清；
 * - 素材框也**不描边**，只用圆角、留白、投影、底色区分层次；
 * - 颜色是低饱和的（灰、米、雾蓝、灰绿、陶土…），没有荧光色；
 * - 版面横平竖直，不歪、不斜。
 * 各类零件（字幕 / 关键词 / 单素材 / 多素材 / 背景 / 情绪元素）在 fxCleanSubs / fxCleanWords / fxCleanMats / fxCleanBg / fxCleanEmo 里，
 * 两个技能的整片效果（fxCleanStyles）只负责版式和时间，零件按编号挑。
 */
import { fontString } from './fontKit'
import { effectFont } from './effectFonts'
import { clamp, clamp01, markup, type Box, type Ch, type Ctx, type Pict } from './fxWgKit'

export { clamp, clamp01 }
export type { Box, Ctx, Pict }

// ── 配色 ─────────────────────────────────────────────────────────────

/** 一套低饱和配色：bg / bg2 背景两档，ink 正文，soft 次要字，accent / accent2 强调（都是灰调的），light 浅底块，dark 是不是深底 */
export type Pal = { id: string; name: string; bg: string; bg2: string; ink: string; soft: string; accent: string; accent2: string; light: string; dark: boolean }

export const PALETTES: Pal[] = [
  { id: 'linen', name: '亚麻（米白 + 陶土）', bg: '#f2eee7', bg2: '#e4ddd1', ink: '#2b2926', soft: '#8c857a', accent: '#b07d62', accent2: '#6f8a78', light: '#fbfaf7', dark: false },
  { id: 'mist', name: '雾蓝（浅灰蓝 + 灰蓝）', bg: '#edf0f3', bg2: '#dce2e8', ink: '#24303a', soft: '#7d8a95', accent: '#5d7a94', accent2: '#a48e74', light: '#f9fbfc', dark: false },
  { id: 'sage', name: '灰绿（浅灰绿 + 苔绿）', bg: '#edf0ea', bg2: '#dbe2d6', ink: '#283028', soft: '#7f8a7b', accent: '#6f8c6f', accent2: '#b39a6c', light: '#f8faf6', dark: false },
  { id: 'sand', name: '沙色（暖米 + 驼色）', bg: '#f3ece0', bg2: '#e6dac6', ink: '#2e2a24', soft: '#958a78', accent: '#a9875b', accent2: '#7a8b95', light: '#fcf9f3', dark: false },
  { id: 'rose', name: '灰粉（浅藕粉 + 灰玫瑰）', bg: '#f4ecea', bg2: '#e7dad6', ink: '#2f2828', soft: '#94847f', accent: '#b98a86', accent2: '#7d8ca0', light: '#fcf8f7', dark: false },
  { id: 'paper', name: '纸白（白 + 墨黑）', bg: '#f7f7f5', bg2: '#e9e9e6', ink: '#1f1f1f', soft: '#8a8a86', accent: '#4f5d6b', accent2: '#a07f63', light: '#ffffff', dark: false },
  { id: 'slate', name: '石板（深灰 + 灰蓝）', bg: '#23272c', bg2: '#2e343a', ink: '#eef0f2', soft: '#9aa3ab', accent: '#8fa9bf', accent2: '#c9b08a', light: '#3a4148', dark: true },
  { id: 'ink', name: '墨色（暖黑 + 金驼）', bg: '#1f1d1b', bg2: '#2b2825', ink: '#f2eee8', soft: '#a39b90', accent: '#c7a27a', accent2: '#8ea398', light: '#36322e', dark: true },
  { id: 'navy', name: '藏青（深蓝灰 + 雾蓝）', bg: '#1e2733', bg2: '#283342', ink: '#edf1f5', soft: '#95a3b3', accent: '#9db4c8', accent2: '#d2b48c', light: '#344152', dark: true },
  { id: 'olive', name: '橄榄（深橄榄 + 米）', bg: '#262a22', bg2: '#31362c', ink: '#efeee6', soft: '#a4a796', accent: '#b9b48a', accent2: '#a88e7a', light: '#3d4237', dark: true }
]
const PAL_BY_ID = new Map(PALETTES.map((p) => [p.id, p]))
export const palOf = (id: string): Pal => PAL_BY_ID.get(id) ?? (PALETTES[0] as Pal)

/** 颜色 + 透明度（只认 #rrggbb） */
export function rgba(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1] as string, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp01(a)})`
}
/** 两个颜色按 t 混（#rrggbb） */
export function mix(a: string, b: string, t: number): string {
  const pa = /^#?([0-9a-f]{6})$/i.exec(a.trim())
  const pb = /^#?([0-9a-f]{6})$/i.exec(b.trim())
  if (!pa || !pb) return a
  const na = parseInt(pa[1] as string, 16)
  const nb = parseInt(pb[1] as string, 16)
  const k = clamp01(t)
  const ch = (s: number): number => Math.round(((na >> s) & 255) * (1 - k) + ((nb >> s) & 255) * k)
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`
}

// ── 环境 ─────────────────────────────────────────────────────────────

/**
 * 画零件时用的环境：画布、尺寸、时间、配色、动感。
 * energy：0 = 安静（简约演示，只有进出场动），1 = 一直在动（律动图文，停着的时候也有呼吸 / 漂移 / 流动）。
 */
export type Env = {
  ctx: Ctx
  W: number
  H: number
  S: number
  land: boolean
  t: number
  dur: number
  pal: Pal
  energy: number
  /** 画了一块画面（素材卡 / 手机屏…）时报一下框和透明度：主画法据此判断字幕底下压着的是画面还是纸面 */
  mark?: (b: Box, alpha: number) => void
}

// ── 缓动 ─────────────────────────────────────────────────────────────

export const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3
export const easeIn = (t: number): number => clamp01(t) ** 3
export const easeInOut = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
/** 轻微回弹（正式场合用：最多冲过 4%） */
export const easeSoft = (t: number): number => {
  const x = clamp01(t)
  const c = 0.9
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2
}
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
/** 从 a 秒开始用 d 秒走完 0..1 */
export const prog = (t: number, a: number, d: number): number => clamp01((t - a) / Math.max(1e-3, d))
export function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
/** 两个框按 t 插值（版式变形用） */
export const lerpBox = (a: Box, b: Box, t: number): Box => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) })
export const inset = (b: Box, d: number): Box => ({ x: b.x + d, y: b.y + d, w: Math.max(1, b.w - d * 2), h: Math.max(1, b.h - d * 2) })
/** 绕框中心缩放 */
export const scaleBox = (b: Box, s: number): Box => ({ x: b.x + (b.w * (1 - s)) / 2, y: b.y + (b.h * (1 - s)) / 2, w: b.w * s, h: b.h * s })

// ── 形状（全部是填充，没有描边） ────────────────────────────────────

export function rrPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}
export function fillRR(ctx: Ctx, b: Box, r: number, color: string): void {
  if (b.w <= 0 || b.h <= 0) return
  ctx.fillStyle = color
  rrPath(ctx, b.x, b.y, b.w, b.h, r)
  ctx.fill()
}
/** 柔和投影里画（投影代替描边分层次） */
export function soft(ctx: Ctx, blur: number, alpha: number, dy: number, fn: () => void, color = '0,0,0'): void {
  ctx.save()
  ctx.shadowColor = `rgba(${color},${clamp01(alpha)})`
  ctx.shadowBlur = Math.max(0, blur)
  ctx.shadowOffsetY = dy
  fn()
  ctx.restore()
}
export function circle(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  if (r <= 0) return
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
}
/** 圆环用两个圆做（填充，不描边） */
export function ring(ctx: Ctx, cx: number, cy: number, r: number, w: number, color: string, from = 0, to = Math.PI * 2): void {
  if (r <= 0 || w <= 0) return
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(cx, cy, r + w / 2, from, to)
  ctx.arc(cx, cy, Math.max(0, r - w / 2), to, from, true)
  ctx.closePath()
  ctx.fill()
}
/** 一道实心细条（代替画线） */
export function bar(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, round = true): void {
  if (w <= 0 || h <= 0) return
  ctx.fillStyle = color
  if (round) {
    rrPath(ctx, x, y, w, h, h / 2)
    ctx.fill()
  } else ctx.fillRect(x, y, w, h)
}

// ── 画面 ─────────────────────────────────────────────────────────────

/** 图片铺满框（按 fx / fy 对齐，zoom > 1 往里推），可带圆角 */
export function coverPict(ctx: Ctx, p: Pict | null, b: Box, o: { r?: number; zoom?: number; fx?: number; fy?: number; alpha?: number } = {}): void {
  if (!p || b.w < 2 || b.h < 2 || p.iw < 2 || p.ih < 2) return
  if (p.whole && Math.abs(Math.log((p.iw / p.ih) / (b.w / b.h))) > 0.08) {
    wholePict(ctx, p, b, o)
    return
  }
  const zoom = Math.max(1, o.zoom ?? 1)
  const s = Math.max(b.w / p.iw, b.h / p.ih) * zoom
  const sw = b.w / s
  const sh = b.h / s
  const sx = clamp((p.iw - sw) * (o.fx ?? 0.5), 0, Math.max(0, p.iw - sw))
  const sy = clamp((p.ih - sh) * (o.fy ?? 0.5), 0, Math.max(0, p.ih - sh))
  ctx.save()
  if (o.alpha !== undefined) ctx.globalAlpha *= clamp01(o.alpha)
  if (o.r) {
    rrPath(ctx, b.x, b.y, b.w, b.h, o.r)
    ctx.clip()
  }
  ctx.drawImage(p.img, sx, sy, sw, sh, b.x, b.y, b.w, b.h)
  ctx.restore()
}

/**
 * 整张放进框（MG 演示这种不能裁的）：先铺一层缩小再放大的同图当底（看着是模糊的同色），再把整张居中放进去。
 * zoom 照样往里推一点（停着也在动），但不会推到裁掉内容。
 */
function wholePict(ctx: Ctx, p: Pict, b: Box, o: { r?: number; zoom?: number; alpha?: number }): void {
  ctx.save()
  if (o.alpha !== undefined) ctx.globalAlpha *= clamp01(o.alpha)
  // 推近时整张会比框大一点：一律裁在框里
  rrPath(ctx, b.x, b.y, b.w, b.h, o.r ?? 0)
  ctx.clip()
  const zoom = Math.min(1.04, Math.max(1, o.zoom ?? 1))
  const s = Math.min(b.w / p.iw, b.h / p.ih) * zoom
  const w = p.iw * s
  const h = p.ih * s
  const x = b.x + (b.w - w) / 2
  const y = b.y + (b.h - h) / 2
  // 空出来的两边：把图最外一列（上下空就是最外一行）像素拉伸铺过去，MG 的纯色 / 渐变底就和画面连成一片
  // （缩成小图再放大当底会糊出一块块字影，平均色又比底色深一截）
  const edge = 2
  if (w < b.w - 1) {
    ctx.drawImage(p.img, 0, 0, edge, p.ih, b.x, y, x - b.x + 1, h)
    ctx.drawImage(p.img, p.iw - edge, 0, edge, p.ih, x + w - 1, y, b.x + b.w - (x + w) + 1, h)
  } else if (h < b.h - 1) {
    ctx.drawImage(p.img, 0, 0, p.iw, edge, x, b.y, w, y - b.y + 1)
    ctx.drawImage(p.img, 0, p.ih - edge, p.iw, edge, x, y + h - 1, w, b.y + b.h - (y + h) + 1)
  }
  ctx.drawImage(p.img, x, y, w, h)
  ctx.restore()
}

/** 模糊的铺满画面（背景用）：缩小再放大，比 filter: blur 快 */
const blurMemo = new Map<string, { cv: HTMLCanvasElement; at: number }>()
export function blurredPict(p: Pict | null, key: string, stamp: number, small = 48): Pict | null {
  if (!p || typeof document === 'undefined') return null
  const hit = blurMemo.get(key)
  if (hit && hit.at === stamp) return { img: hit.cv, iw: hit.cv.width, ih: hit.cv.height }
  const ar = p.iw / Math.max(1, p.ih)
  const w = Math.max(8, Math.round(ar >= 1 ? small * ar : small))
  const h = Math.max(8, Math.round(ar >= 1 ? small : small / ar))
  const cv = hit?.cv ?? document.createElement('canvas')
  cv.width = w
  cv.height = h
  const c = cv.getContext('2d')
  if (!c) return null
  c.imageSmoothingQuality = 'high'
  c.drawImage(p.img, 0, 0, w, h)
  if (blurMemo.size > 24) blurMemo.clear()
  blurMemo.set(key, { cv, at: stamp })
  return { img: cv, iw: w, ih: h }
}

/**
 * 口播画面按脸取景画进框：脸放在框里偏上（fy），脸高占框高 faceFrac。
 * src 是整帧口播（W×H，脸框 face 是画布像素）；框和整帧一样大时就是原样。
 */
export function hostInto(ctx: Ctx, src: CanvasImageSource | null, W: number, H: number, face: Box, b: Box, o: { r?: number; faceFrac?: number; fy?: number; zoom?: number; alpha?: number } = {}): void {
  if (!src || b.w < 2 || b.h < 2) return
  // 框和整帧几乎一样：原样铺（不按脸重新取景，避免全屏时画面跳）
  const same = Math.abs(b.w - W) < 2 && Math.abs(b.h - H) < 2 && Math.abs(b.x) < 2 && Math.abs(b.y) < 2
  let sx = 0
  let sy = 0
  let sw = W
  let sh = H
  if (!same) {
    const ar = b.w / b.h
    // 先按「铺满」取最大的源区域，再按脸大小推近（不超过整帧）
    const want = (face.h / Math.max(0.05, o.faceFrac ?? 0.42)) * (1 / Math.max(0.4, o.zoom ?? 1))
    sh = Math.min(H, Math.max(face.h * 1.3, want))
    sw = sh * ar
    if (sw > W) {
      sw = W
      sh = sw / ar
    }
    const cx = face.x + face.w / 2
    const cy = face.y + face.h / 2
    sx = clamp(cx - sw / 2, 0, W - sw)
    sy = clamp(cy - sh * (o.fy ?? 0.4), 0, H - sh)
  } else if ((o.zoom ?? 1) > 1.001) {
    const z = o.zoom ?? 1
    sw = W / z
    sh = H / z
    const cx = face.x + face.w / 2
    const cy = face.y + face.h / 2
    sx = clamp(cx - sw / 2, 0, W - sw)
    sy = clamp(cy - sh * 0.42, 0, H - sh)
  }
  ctx.save()
  if (o.alpha !== undefined) ctx.globalAlpha *= clamp01(o.alpha)
  if (o.r) {
    rrPath(ctx, b.x, b.y, b.w, b.h, o.r)
    ctx.clip()
  }
  ctx.drawImage(src, sx, sy, sw, sh, b.x, b.y, b.w, b.h)
  ctx.restore()
}

// ── 字 ───────────────────────────────────────────────────────────────

/**
 * 字体档：sans 思源黑体（默认）/ serif 思源宋体 / kai 霞鹜文楷 / mono 等宽 / round 圆体 / cormorant 西文衬线 /
 * 下面这几档走「效果字体」：heavy 思源黑体 Heavy、bebas Bebas Neue、anton Anton、poppins Poppins
 */
export type Fam = 'sans' | 'serif' | 'kai' | 'mono' | 'round' | 'cormorant' | 'heavy' | 'bebas' | 'anton' | 'poppins' | 'douyin'
const EFFECT_FAMS = new Set<Fam>(['heavy', 'bebas', 'anton', 'poppins'])

export function font(ctx: Ctx, size: number, weight = 500, fam: Fam = 'sans'): void {
  ctx.font = EFFECT_FAMS.has(fam) ? effectFont(fam, size) : fontString({ family: fam, size, weight })
}

export type TextOpt = { size: number; weight?: number; fam?: Fam; color: string; accent?: string; spacing?: number; alpha?: number }

// ── 离屏层 ───────────────────────────────────────────────────────────

/** 新建画布（没有 document 的环境返回 null） */
export function mkCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const cv = document.createElement('canvas')
  cv.width = Math.max(2, Math.round(w))
  cv.height = Math.max(2, Math.round(h))
  return cv
}
const layers: HTMLCanvasElement[] = []
let depth = 0
/**
 * 整组一起半透明：零件里会直接设 globalAlpha（绝对值），要整体再淡一层就画进离屏层、按 a 合回来。
 * 离屏层继承当前的变换；没有 document 时直接画（不淡）。
 */
export function withAlpha(e: Env, a: number, fn: (e: Env) => void): void {
  if (a >= 0.999) {
    fn(e)
    return
  }
  if (a <= 0.004) return
  let cv = layers[depth]
  if (!cv || cv.width !== e.W || cv.height !== e.H) {
    const made = mkCanvas(e.W, e.H)
    if (!made) {
      fn(e)
      return
    }
    cv = made
    layers[depth] = cv
  }
  const c = cv.getContext('2d')
  if (!c) {
    fn(e)
    return
  }
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.filter = 'none'
  c.clearRect(0, 0, cv.width, cv.height)
  c.setTransform(e.ctx.getTransform())
  depth += 1
  try {
    fn({ ...e, ctx: c })
  } finally {
    depth -= 1
  }
  e.ctx.save()
  e.ctx.setTransform(1, 0, 0, 1, 0, 0)
  e.ctx.globalAlpha = a
  e.ctx.drawImage(cv, 0, 0)
  e.ctx.restore()
}

/** 一段字（带 **强调**）拆成逐字，量好宽度 */
export type Glyph = Ch & { w: number }
export function glyphs(ctx: Ctx, raw: string, o: TextOpt): Glyph[] {
  font(ctx, o.size, o.weight, o.fam)
  return markup(raw).map((c) => ({ ...c, w: ctx.measureText(c.ch).width }))
}
export const glyphsWidth = (gs: Glyph[], gap = 0): number => gs.reduce((s, g) => s + g.w, 0) + gap * Math.max(0, gs.length - 1)
/** 字距（spacing 倍数 → 每两个字之间多加的像素） */
export const gapOf = (gs: Glyph[], spacing = 1): number => (gs.length > 1 ? (spacing - 1) * (glyphsWidth(gs) / gs.length) : 0)

/**
 * 按宽度断行：先看一行放不放得下，放不下按字数平均拆成两 / 三行（中文不按词断，断在字数一半，标点不放行首）。
 * 返回每行的原文（保留 ** 标记）。
 */
export function breakLines(ctx: Ctx, raw: string, o: TextOpt, maxW: number, maxLines = 2): string[] {
  const gs = glyphs(ctx, raw, o)
  const total = glyphsWidth(gs, gapOf(gs, o.spacing))
  if (total <= maxW || gs.length < 4) return [raw]
  const n = clamp(Math.ceil(total / maxW), 2, maxLines)
  // 按可见字拆，再把 ** 标记还原到每行（简单做法：逐字重建，强调段跨行时两行各自补上标记）
  const parts: string[] = []
  const per = Math.ceil(gs.length / n)
  for (let i = 0; i < n; i += 1) {
    let seg = gs.slice(i * per, (i + 1) * per)
    // 行首别是标点：挪到上一行末尾
    while (i > 0 && seg.length && /[，。、！？；：,.!?;:）」』”]/.test(seg[0]?.ch ?? '')) {
      const head = seg[0] as Glyph
      seg = seg.slice(1)
      const prev = parts.pop() ?? ''
      parts.push(prev + (head.accent ? `**${head.ch}**` : head.ch))
    }
    let out = ''
    let acc = false
    for (const g of seg) {
      if (g.accent !== acc) {
        out += '**'
        acc = g.accent
      }
      out += g.ch
    }
    if (acc) out += '**'
    if (out) parts.push(out)
  }
  return parts.filter((s) => s.replace(/\*\*/g, '').trim())
}

/** 字号缩到最宽的一行放得进 maxW（只缩不放） */
export function fitText(ctx: Ctx, lines: string[], o: TextOpt, maxW: number): number {
  let size = o.size
  for (const l of lines) {
    const gs = glyphs(ctx, l, { ...o, size })
    const w = glyphsWidth(gs, gapOf(gs, o.spacing))
    if (w > maxW) size = (size * maxW) / w
  }
  return Math.max(4, size)
}

/** 逐字画的时候每个字的状态（可见度 / 位移 / 缩放 / 颜色） */
export type GlyphFx = { a?: number; dx?: number; dy?: number; s?: number; color?: string; blur?: number }

/**
 * 画一行（逐字，可逐字动）：x 按 align 对齐，y 是行的垂直中线。fx(i, n, g) 给每个字的动法。返回行宽。
 * 不描边：要投影就外面包 soft()。
 */
export function drawLine(ctx: Ctx, raw: string, x: number, y: number, align: CanvasTextAlign, o: TextOpt, fx?: (i: number, n: number, g: Glyph) => GlyphFx): number {
  const gs = glyphs(ctx, raw, o)
  if (!gs.length) return 0
  const gap = gapOf(gs, o.spacing)
  const total = glyphsWidth(gs, gap)
  let cur = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x
  font(ctx, o.size, o.weight, o.fam)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const base = ctx.globalAlpha
  for (let i = 0; i < gs.length; i += 1) {
    const g = gs[i] as Glyph
    const f = fx ? fx(i, gs.length, g) : {}
    const a = clamp01(f.a ?? 1) * clamp01(o.alpha ?? 1)
    if (a > 0.01 && g.ch.trim()) {
      ctx.globalAlpha = base * a
      ctx.fillStyle = f.color ?? (g.accent ? (o.accent ?? o.color) : o.color)
      const s = f.s ?? 1
      if (Math.abs(s - 1) > 0.001 || f.blur) {
        ctx.save()
        ctx.translate(cur + g.w / 2 + (f.dx ?? 0), y + (f.dy ?? 0))
        ctx.scale(s, s)
        if (f.blur) ctx.filter = `blur(${f.blur.toFixed(1)}px)`
        ctx.fillText(g.ch, 0, 0)
        ctx.restore()
      } else ctx.fillText(g.ch, cur + g.w / 2 + (f.dx ?? 0), y + (f.dy ?? 0))
    }
    cur += g.w + gap
  }
  ctx.globalAlpha = base
  return total
}

/** 一行字的宽度 */
export function lineWidth(ctx: Ctx, raw: string, o: TextOpt): number {
  const gs = glyphs(ctx, raw, o)
  return glyphsWidth(gs, gapOf(gs, o.spacing))
}

/** 去掉 ** 的纯文字 */
export const plainOf = (raw: string): string => raw.replace(/\*\*/g, '')

/** 一句里要强调的词：有 ** 用它；没有就挑数字 / 英文 / 中文数量词；都没有返回空 */
export function hotOf(raw: string): string {
  const m = /\*\*(.+?)\*\*/.exec(raw)
  if (m) return m[1] as string
  const p = plainOf(raw)
  const h = /\d+(?:\.\d+)?%?|[A-Za-z]{2,}|[一二两三四五六七八九十百千万几]+[成倍点个种步招款秒天年块元]/.exec(p)
  return h ? h[0] : ''
}
/** 没标 ** 的句子自动把 hotOf 那个词标上（focus / mark 一类的字幕用） */
export function withHot(raw: string): string {
  if (raw.includes('**')) return raw
  const h = hotOf(raw)
  if (!h) return raw
  const i = raw.indexOf(h)
  return i < 0 ? raw : `${raw.slice(0, i)}**${h}**${raw.slice(i + h.length)}`
}

/** 一句的阅读进度（0..1）：按字数均匀，最后 15% 时间读完 */
export const readProg = (t: number, d: number): number => clamp01(t / Math.max(0.2, d * 0.85))
