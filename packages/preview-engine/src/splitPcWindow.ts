/**
 * 电脑窗口（fx-split-pc-window）的画法：整个画面是一张背景（模板底色 + 花纹，或剪辑画面虚化），中间一个仿电脑窗口：
 * 标题栏（图标 / 标题文字 + 最小化 · 最大化 · 关闭）→ 画面框（效果条下面那几条轨的剪辑画面，按层叠好、按人脸取景）→
 * 字幕行（一句句切换，`**字**` 强调）→ 频道行（头像 + 名字 + 认证标 | 视频标题）。几何见 pcWindowLayout.ts，小图形见 pcWindowArt.ts，
 * 模板数据见 pcWindowTemplates.ts。预览和导出走同一条路（分屏合成：engine.ts 收效果条下面的画面交给这里）。
 *
 * 动画：开头窗口弹出 / 上浮 / 淡入，按钮一个个弹出来，画面、字幕行、频道行依次进场，装饰最后弹出；
 * 字幕每换一句做一次进场（淡入 / 上滑 / 弹出 / 打字机）；常驻的小动作（星星闪、声波跳、爱心跳、叶子摆、科幻扫光）；
 * 结尾可选淡出 / 缩小消失。时间都按效果条自己的秒数算，所以预览、导出、逐帧取帧完全一致。
 */
import { fontString } from './fontKit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import type { SplitPaintSource } from './split'
import { decodePcWindowPlan, pcAspectOf, pcCueAt, pcWindowGeom, type PcGeom, type PcWindowPlan, type Rect } from './pcWindowLayout'
import { PC_DEFAULT_TEMPLATE, pcTemplate, type PcEnds, type PcTemplate } from './pcWindowTemplates'
import {
  alpha,
  clamp01,
  drawBamboo,
  drawBurst,
  drawClapper,
  drawCoffee,
  drawDefaultAvatar,
  drawFilmStrip,
  drawGamepad,
  drawGlyph,
  drawIcon,
  drawInkHills,
  drawLaurel,
  drawLeaf,
  drawPaperclip,
  drawPaw,
  drawPixelHeart,
  drawPlane,
  drawPlanet,
  drawPlayTriangle,
  drawPlus,
  drawSkip,
  drawSpiralRing,
  drawVerified,
  heartPath,
  hudPath,
  lum,
  pixelPath,
  rrPath,
  shade,
  sparklePath,
  starPath,
  type Glyph
} from './pcWindowArt'

type Ctx = CanvasRenderingContext2D
type TextCtx = Ctx & { letterSpacing?: string }

// ── 选项（效果面板 / 工具共用）──────────────────────────────────────

export const PC_FONT_OPTIONS: Array<[string, string]> = [
  ['auto', '跟随模板'],
  ['sans', '思源黑体'],
  ['douyin', '抖音美好体'],
  ['serif', '思源宋体'],
  ['kuaile', '站酷快乐体'],
  ['marker', '霞鹜漫黑（手写感）'],
  ['kai', '楷体'],
  ['pixel', '像素 12px']
]
export const PC_SUB_ANIM_OPTIONS: Array<[string, string]> = [
  ['auto', '跟随模板'],
  ['fade', '淡入'],
  ['up', '上滑'],
  ['pop', '弹出'],
  ['type', '打字机']
]
export const PC_BG_OPTIONS: Array<[string, string]> = [
  ['auto', '跟随模板'],
  ['theme', '模板底色 + 花纹'],
  ['plain', '模板底色（不要花纹）'],
  ['blur', '剪辑画面虚化']
]
export const PC_ENTER_OPTIONS: Array<[string, string]> = [
  ['pop', '弹出'],
  ['rise', '上浮'],
  ['fade', '淡入'],
  ['none', '不要（一开始就在）']
]
export const PC_EXIT_OPTIONS: Array<[string, string]> = [
  ['none', '不要'],
  ['fade', '淡出'],
  ['pop', '缩小消失']
]

/** 没有字幕时（效果面板缩略图）演示用的字 */
const DEMO_SUB = '这里是视频**字幕**内容'

// ── 头像图：引擎给图（解好了给图；还在解码给 'pending'；读不到给 null） ──

type ImageLookup = (path: string) => CanvasImageSource | 'pending' | null
let imageLookup: ImageLookup = () => null

export function setPcWindowImageLookup(lookup: ImageLookup): void {
  imageLookup = lookup
}

// ── 小工具 ────────────────────────────────────────────────────────────

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3
function easeOutBack(t: number): number {
  const c1 = 1.7
  const p = clamp01(t) - 1
  return 1 + (c1 + 1) * p * p * p + c1 * p * p
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── 样式 ─────────────────────────────────────────────────────────────

type Style = {
  tpl: PcTemplate
  aspect: string
  scale: number
  offsetY: number
  chrome: number
  bg: 'theme' | 'plain' | 'blur'
  channel: string
  title: string
  winTitle: string
  avatar: string
  verified: boolean
  showChan: boolean
  subtitles: boolean
  subScale: number
  subText: string
  subAnim: 'fade' | 'up' | 'pop' | 'type'
  font: string
  enter: 'pop' | 'rise' | 'fade' | 'none'
  exit: 'none' | 'fade' | 'pop'
  ambient: boolean
  decor: boolean
  shadow: number
  zoom: number
}

function pickOf<T extends string>(raw: string, list: readonly T[], fallback: T): T {
  return (list as readonly string[]).includes(raw) ? (raw as T) : fallback
}

function styleOf(values: MotionValues): Style {
  const tpl = pcTemplate(strParam(values, 'template', PC_DEFAULT_TEMPLATE))
  const bgRaw = strParam(values, 'bg', 'auto')
  const bg = bgRaw === 'auto' || !['theme', 'plain', 'blur'].includes(bgRaw) ? tpl.bgMode ?? 'theme' : (bgRaw as Style['bg'])
  const fontRaw = strParam(values, 'font', 'auto')
  const animRaw = strParam(values, 'subAnim', 'auto')
  return {
    tpl,
    aspect: strParam(values, 'aspect', 'auto'),
    scale: clamp(numParam(values, 'scale', 1), 0.5, 1),
    offsetY: clamp(numParam(values, 'offsetY', 0), -0.3, 0.3),
    chrome: clamp(numParam(values, 'chrome', 1), 0.6, 1.6),
    bg,
    channel: strParam(values, 'channel', '我的频道'),
    title: strParam(values, 'title', ''),
    winTitle: strParam(values, 'winTitle', ''),
    avatar: strParam(values, 'avatar', ''),
    verified: boolParam(values, 'verified', true),
    showChan: boolParam(values, 'showChannel', true),
    subtitles: boolParam(values, 'subtitles', true),
    subScale: clamp(numParam(values, 'subScale', 1), 0.6, 1.5),
    subText: strParam(values, 'subText', ''),
    subAnim: animRaw === 'auto' ? tpl.subAnim : pickOf(animRaw, ['fade', 'up', 'pop', 'type'] as const, tpl.subAnim),
    font: fontRaw === 'auto' || !PC_FONT_OPTIONS.some(([k]) => k === fontRaw) ? tpl.font : fontRaw,
    enter: pickOf(strParam(values, 'enter', 'pop'), ['pop', 'rise', 'fade', 'none'] as const, 'pop'),
    exit: pickOf(strParam(values, 'exit', 'none'), ['none', 'fade', 'pop'] as const, 'none'),
    ambient: boolParam(values, 'ambient', true),
    decor: boolParam(values, 'decor', true),
    shadow: clamp(numParam(values, 'shadow', 0.6), 0, 1),
    zoom: clamp(numParam(values, 'zoom', 1), 1, 3)
  }
}

// ── 动画时间线 ────────────────────────────────────────────────────────

type Anim = {
  alpha: number
  scale: number
  dy: number
  /** 开场动画里 [a, b] 秒这一段走到哪（0..1；不要开场动画 = 1） */
  seg: (a: number, b: number) => number
}

function animAt(t: number, duration: number, frameSec: number, st: Style, S: number): Anim {
  const none = st.enter === 'none'
  const seg = (a: number, b: number): number => (none ? 1 : clamp01((t - a) / Math.max(1e-3, b - a)))
  let a = 1
  let scale = 1
  let dy = 0
  if (!none) {
    const e = seg(0, 0.52)
    a = st.enter === 'fade' ? easeOutCubic(seg(0, 0.45)) : easeOutCubic(seg(0, 0.26))
    if (st.enter === 'pop') scale = lerp(0.84, 1, easeOutBack(e))
    if (st.enter === 'rise') dy = (1 - easeOutCubic(e)) * S * 0.09
  }
  if (st.exit !== 'none') {
    const q = clamp01((duration - frameSec - t) / 0.42)
    if (q < 1) {
      a *= easeOutCubic(q)
      if (st.exit === 'pop') scale *= lerp(0.82, 1, easeOutCubic(q))
    }
  }
  return { alpha: a, scale, dy, seg }
}

// ── 形状 ─────────────────────────────────────────────────────────────

function cardPath(ctx: Ctx, r: Rect, tpl: PcTemplate, g: PcGeom, inset = 0): void {
  const x = r.x + inset
  const y = r.y + inset
  const w = r.w - inset * 2
  const h = r.h - inset * 2
  if (tpl.shape === 'hud') hudPath(ctx, x, y, w, h, Math.max(4, g.radius * 1.05 - inset))
  else if (tpl.shape === 'pixel') pixelPath(ctx, x, y, w, h, Math.max(2, g.u * 7 - inset * 0.5))
  else rrPath(ctx, x, y, w, h, Math.max(0, g.radius - inset))
}

function framePath(ctx: Ctx, f: Rect, tpl: PcTemplate, g: PcGeom, inset = 0): void {
  const x = f.x + inset
  const y = f.y + inset
  const w = f.w - inset * 2
  const h = f.h - inset * 2
  if (tpl.frame === 'hud') hudPath(ctx, x, y, w, h, Math.max(3, g.frameRadius - inset))
  else if (tpl.frame === 'pixel') pixelPath(ctx, x, y, w, h, Math.max(2, g.u * 5))
  else rrPath(ctx, x, y, w, h, Math.max(0, g.frameRadius - inset))
}

function strokeFill(tpl: PcTemplate, ctx: Ctx, r: Rect, a: string, b?: string): CanvasGradient | string {
  if (!b) return a
  const gr = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h)
  gr.addColorStop(0, a)
  gr.addColorStop(1, b)
  void tpl
  return gr
}

// ── 背景 ─────────────────────────────────────────────────────────────

const bgCache = new Map<string, HTMLCanvasElement>()

function paintPattern(ctx: Ctx, W: number, H: number, tpl: PcTemplate, u: number): void {
  const ink = tpl.dark ? '#ffffff' : tpl.accent
  switch (tpl.pattern) {
    case 'dots': {
      ctx.fillStyle = alpha(ink, tpl.dark ? 0.06 : 0.13)
      const step = 30 * u
      const r = 2.1 * u
      for (let y = step / 2; y < H; y += step) {
        for (let x = step / 2 + ((Math.round(y / step) % 2) * step) / 2; x < W; x += step) {
          ctx.beginPath()
          ctx.arc(x, y, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      break
    }
    case 'grid':
    case 'hud': {
      ctx.strokeStyle = alpha(tpl.dark ? tpl.accent : '#000000', tpl.dark ? 0.08 : 0.05)
      ctx.lineWidth = Math.max(1, u)
      const step = (tpl.pattern === 'hud' ? 52 : 44) * u
      ctx.beginPath()
      for (let x = step; x < W; x += step) {
        ctx.moveTo(Math.round(x) + 0.5, 0)
        ctx.lineTo(Math.round(x) + 0.5, H)
      }
      for (let y = step; y < H; y += step) {
        ctx.moveTo(0, Math.round(y) + 0.5)
        ctx.lineTo(W, Math.round(y) + 0.5)
      }
      ctx.stroke()
      if (tpl.pattern === 'hud') {
        ctx.fillStyle = alpha(tpl.accent, 0.18)
        for (let x = step; x < W; x += step) for (let y = step; y < H; y += step) ctx.fillRect(x - u * 1.5, y - u * 1.5, u * 3, u * 3)
      }
      break
    }
    case 'stars': {
      const rnd = mulberry(7)
      const n = Math.round((W * H) / (u * u * 5200))
      for (let i = 0; i < n; i += 1) {
        const x = rnd() * W
        const y = rnd() * H
        const r = (0.5 + rnd() * 1.6) * u
        ctx.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.55})`
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'pixel': {
      ctx.fillStyle = alpha(tpl.dark ? '#ffffff' : tpl.accent, 0.07)
      const step = 26 * u
      for (let y = 0, j = 0; y < H; y += step, j += 1) for (let x = (j % 2) * step, i = 0; x < W; x += step * 2, i += 1) ctx.fillRect(x, y, step, step)
      break
    }
    case 'paper': {
      const rnd = mulberry(11)
      const n = Math.round((W * H) / (u * u * 140))
      for (let i = 0; i < n; i += 1) {
        const v = rnd()
        ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${(v - 0.5) * 0.12})` : `rgba(0,0,0,${(0.5 - v) * 0.07})`
        ctx.fillRect(rnd() * W, rnd() * H, u * (1 + rnd() * 1.4), u * (1 + rnd() * 1.4))
      }
      break
    }
    case 'ink': {
      for (const [x0, peak, a] of [[0.0, 0.2, 0.06], [0.35, 0.28, 0.05], [0.62, 0.16, 0.07]] as const) {
        const g = ctx.createLinearGradient(0, H * (1 - peak), 0, H)
        g.addColorStop(0, `rgba(30,30,28,${a})`)
        g.addColorStop(1, 'rgba(30,30,28,0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.moveTo(W * x0 - W * 0.1, H)
        ctx.bezierCurveTo(W * (x0 + 0.05), H * (1 - peak * 0.6), W * (x0 + 0.14), H * (1 - peak), W * (x0 + 0.22), H * (1 - peak * 0.85))
        ctx.bezierCurveTo(W * (x0 + 0.3), H * (1 - peak * 0.6), W * (x0 + 0.38), H * (1 - peak * 0.3), W * (x0 + 0.5), H)
        ctx.closePath()
        ctx.fill()
      }
      break
    }
    case 'clouds': {
      const rnd = mulberry(5)
      for (let i = 0; i < 9; i += 1) {
        const x = rnd() * W
        const y = rnd() * H
        const r = (120 + rnd() * 160) * u
        const g = ctx.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, 'rgba(255,255,255,0.5)')
        g.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = g
        ctx.fillRect(x - r, y - r, r * 2, r * 2)
      }
      break
    }
    default:
      break
  }
}

function backgroundOf(g: PcGeom, st: Style): HTMLCanvasElement | null {
  const tpl = st.tpl
  const key = `${g.W}x${g.H}|${tpl.id}|${st.bg}|${g.card.x},${g.card.y},${g.card.w},${g.card.h}`
  const hit = bgCache.get(key)
  if (hit) return hit
  const c = makeCanvas(g.W, g.H)
  const ctx = c?.getContext('2d')
  if (!c || !ctx) return null
  const gr = ctx.createLinearGradient(0, 0, g.W, g.H)
  gr.addColorStop(0, tpl.bg[0])
  gr.addColorStop(1, tpl.bg[1])
  ctx.fillStyle = gr
  ctx.fillRect(0, 0, g.W, g.H)
  if (st.bg === 'theme') paintPattern(ctx, g.W, g.H, tpl, g.u)
  if (tpl.glow) {
    const cx = g.card.x + g.card.w / 2
    const cy = g.card.y + g.card.h / 2
    const r = Math.max(g.card.w, g.card.h) * 0.78
    const rg = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r)
    rg.addColorStop(0, tpl.glow)
    rg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = rg
    ctx.fillRect(0, 0, g.W, g.H)
  }
  if (bgCache.size > 12) bgCache.clear()
  bgCache.set(key, c)
  return c
}

let blurA: HTMLCanvasElement | null = null
let blurB: HTMLCanvasElement | null = null

/** 剪辑画面虚化当背景：先画到 1/16 的小图，小图上再糊一下，放大铺满（大图上直接 blur 太贵） */
function paintBlurBackdrop(dest: Ctx, g: PcGeom, st: Style, pics: SplitPaintSource[]): boolean {
  if (!pics.length) return false
  const sw = Math.max(8, Math.round(g.W / 16))
  const sh = Math.max(8, Math.round(g.H / 16))
  blurA ??= makeCanvas(sw, sh)
  blurB ??= makeCanvas(sw, sh)
  if (!blurA || !blurB) return false
  for (const c of [blurA, blurB]) {
    if (c.width !== sw || c.height !== sh) {
      c.width = sw
      c.height = sh
    }
  }
  const a = blurA.getContext('2d')
  const b = blurB.getContext('2d')
  if (!a || !b) return false
  a.setTransform(1, 0, 0, 1, 0, 0)
  a.globalAlpha = 1
  a.fillStyle = st.tpl.bg[1]
  a.fillRect(0, 0, sw, sh)
  const box = { x: 0, y: 0, w: sw, h: sh }
  for (const p of pics) {
    a.save()
    a.globalAlpha = clamp01(p.opacity)
    p.paint(a, coverBox(p.srcW ?? 16, p.srcH ?? 9, box, p.face, 1))
    a.restore()
  }
  b.setTransform(1, 0, 0, 1, 0, 0)
  b.clearRect(0, 0, sw, sh)
  b.filter = 'blur(1.6px)'
  b.drawImage(blurA, 0, 0)
  b.filter = 'none'
  dest.save()
  dest.imageSmoothingEnabled = true
  dest.imageSmoothingQuality = 'high'
  // 四周多铺一点，边缘的糊不会露底
  dest.drawImage(blurB, -g.W * 0.04, -g.H * 0.04, g.W * 1.08, g.H * 1.08)
  dest.fillStyle = alpha(st.tpl.dark ? '#000000' : st.tpl.bg[0], st.tpl.dark ? 0.42 : 0.28)
  dest.fillRect(0, 0, g.W, g.H)
  dest.restore()
  return true
}

function paintBackdrop(dest: Ctx, g: PcGeom, st: Style, pics: SplitPaintSource[]): void {
  if (st.bg === 'blur' && paintBlurBackdrop(dest, g, st, pics)) return
  const bg = backgroundOf(g, st.bg === 'blur' ? { ...st, bg: 'plain' } : st)
  if (bg) dest.drawImage(bg, 0, 0)
  else {
    dest.fillStyle = st.tpl.bg[0]
    dest.fillRect(0, 0, g.W, g.H)
  }
}

// ── 窗口本体（缓存：投影、底色、边框、厚边、标题栏底、画面框的底） ───────

type Chrome = { canvas: HTMLCanvasElement; x: number; y: number }
const chromeCache = new Map<string, Chrome>()

function chromeOf(g: PcGeom, st: Style): Chrome | null {
  const tpl = st.tpl
  const pad = Math.ceil(70 * g.u)
  const key = `${tpl.id}|${g.card.x},${g.card.y},${g.card.w},${g.card.h}|${g.frame.x},${g.frame.y},${g.frame.w},${g.frame.h}|${g.u.toFixed(4)}|${st.shadow.toFixed(2)}`
  const hit = chromeCache.get(key)
  if (hit) return hit
  const c = makeCanvas(g.card.w + pad * 2, g.card.h + pad * 2)
  const ctx = c?.getContext('2d')
  if (!c || !ctx) return null
  ctx.translate(pad - g.card.x, pad - g.card.y)
  drawChrome(ctx, g, st)
  const out = { canvas: c, x: g.card.x - pad, y: g.card.y - pad }
  if (chromeCache.size > 16) chromeCache.clear()
  chromeCache.set(key, out)
  return out
}

function drawChrome(ctx: Ctx, g: PcGeom, st: Style): void {
  const tpl = st.tpl
  const u = g.u
  const outer = g.card
  // 投影：先画一块实心带投影的，再把实心那块挖掉（半透明的玻璃窗口也不会透出黑块）
  if (st.shadow > 0.01) {
    ctx.save()
    ctx.shadowColor = `${tpl.shadow}${(0.34 * st.shadow).toFixed(3)})`
    ctx.shadowBlur = 38 * u
    ctx.shadowOffsetY = 16 * u
    ctx.fillStyle = '#000000'
    cardPath(ctx, outer, tpl, g)
    ctx.fill()
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    cardPath(ctx, outer, tpl, g)
    ctx.fill()
    ctx.restore()
  }
  // 底下厚边：整块先涂厚边色，主体压在上面
  if (g.lip && tpl.lip) {
    ctx.fillStyle = tpl.lip
    cardPath(ctx, outer, tpl, g)
    ctx.fill()
  }
  const body = g.lip ? g.body : outer
  ctx.save()
  const bodyFill = ctx.createLinearGradient(0, body.y, 0, body.y + body.h)
  bodyFill.addColorStop(0, tpl.card[0])
  bodyFill.addColorStop(1, tpl.card[1])
  ctx.fillStyle = bodyFill
  cardPath(ctx, body, tpl, g)
  ctx.fill()
  // 标题栏底色
  if (tpl.bar) {
    ctx.save()
    cardPath(ctx, body, tpl, g)
    ctx.clip()
    ctx.fillStyle = tpl.bar
    ctx.fillRect(g.bar.x, g.bar.y, g.bar.w, g.bar.h)
    ctx.restore()
  }
  if (tpl.barLine) {
    ctx.fillStyle = tpl.barLine
    ctx.fillRect(g.bar.x + tpl.borderW * u, g.bar.y + g.bar.h - Math.max(1, u * 1.2), g.bar.w - tpl.borderW * u * 2, Math.max(1, u * 1.2))
  }
  // 玻璃窗口：上半截一层高光
  if (tpl.id === 'c-glass') {
    const hl = ctx.createLinearGradient(0, body.y, 0, body.y + body.h * 0.5)
    hl.addColorStop(0, 'rgba(255,255,255,0.35)')
    hl.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = hl
    cardPath(ctx, body, tpl, g)
    ctx.fill()
  }
  ctx.restore()
  // 边框
  const bw = tpl.borderW * u
  ctx.save()
  ctx.lineWidth = bw
  ctx.strokeStyle = strokeFill(tpl, ctx, outer, tpl.border, tpl.border2)
  if (tpl.dark && (tpl.shape === 'hud' || tpl.border2 || tpl.frame === 'glow')) {
    ctx.shadowColor = tpl.border
    ctx.shadowBlur = 16 * u
  }
  ctx.lineJoin = tpl.shape === 'pixel' ? 'miter' : 'round'
  cardPath(ctx, outer, tpl, g, bw / 2)
  ctx.stroke()
  if (g.lip && tpl.lip) {
    // 主体下沿那道分界
    ctx.shadowBlur = 0
    ctx.lineWidth = Math.max(1, bw * 0.8)
    ctx.strokeStyle = alpha(tpl.border, 0.9)
    ctx.beginPath()
    ctx.moveTo(body.x + g.radius * 0.6, body.y + body.h)
    ctx.lineTo(body.x + body.w - g.radius * 0.6, body.y + body.h)
    ctx.stroke()
  }
  if (tpl.id === 'b-gold') {
    // 黑金：里面再一道细金线
    ctx.lineWidth = Math.max(1, u * 1.2)
    ctx.strokeStyle = alpha('#c9a14a', 0.55)
    cardPath(ctx, outer, tpl, g, bw + 5 * u)
    ctx.stroke()
  }
  ctx.restore()
  // 画面框的底（拍立得白边 / 轻投影）
  const f = g.frame
  ctx.save()
  if (tpl.frame === 'polaroid') {
    const p = tpl.frameW * u
    ctx.shadowColor = 'rgba(60,40,10,0.22)'
    ctx.shadowBlur = 10 * u
    ctx.shadowOffsetY = 4 * u
    ctx.fillStyle = '#ffffff'
    rrPath(ctx, f.x - p, f.y - p, f.w + p * 2, f.h + p * 2, 4 * u)
    ctx.fill()
  } else {
    ctx.shadowColor = tpl.dark ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.12)'
    ctx.shadowBlur = 10 * u
    ctx.shadowOffsetY = 3 * u
    ctx.fillStyle = tpl.frameBack
    framePath(ctx, f, tpl, g)
    ctx.fill()
  }
  ctx.restore()
}

// ── 画面框里的剪辑画面 ────────────────────────────────────────────────

/**
 * 源画面盖满 dest、按人脸取景：有人脸框就把脸放在格子水平正中、竖直 42% 处；没有就按口播最常见的构图（源画面高度 40% 处）。
 * 比例一样时就是整张不裁；夹回「盖满」的范围，任何时候都不露底。zoom > 1 再推近。
 */
function coverBox(srcW: number, srcH: number, dest: Rect, face: SplitPaintSource['face'], zoom: number): Rect {
  const sw = Math.max(1, srcW)
  const sh = Math.max(1, srcH)
  const scale = Math.max(dest.w / sw, dest.h / sh) * zoom
  const w = sw * scale
  const h = sh * scale
  const fx = face && face.w > 0.01 ? clamp(face.x + face.w / 2, 0, 1) : 0.5
  const fy = face && face.h > 0.01 ? clamp(face.y + face.h / 2, 0, 1) : 0.4
  let x = dest.x + dest.w / 2 - fx * w
  let y = dest.y + dest.h * 0.42 - fy * h
  x = clamp(x, dest.x + dest.w - w, dest.x)
  y = clamp(y, dest.y + dest.h - h, dest.y)
  return { x, y, w, h }
}

function drawContent(ctx: Ctx, g: PcGeom, st: Style, pics: SplitPaintSource[], t: number, an: Anim): void {
  const tpl = st.tpl
  const f = g.frame
  const u = g.u
  const reveal = easeOutCubic(an.seg(0.1, 0.55))
  ctx.save()
  framePath(ctx, f, tpl, g)
  ctx.clip()
  if (reveal > 0.001) {
    ctx.save()
    // 开场：画面从 1.06 倍收到原大、淡进来
    const k = lerp(1.06, 1, reveal)
    const cx = f.x + f.w / 2
    const cy = f.y + f.h / 2
    ctx.translate(cx, cy)
    ctx.scale(k, k)
    ctx.translate(-cx, -cy)
    for (const p of pics) {
      ctx.save()
      ctx.globalAlpha *= clamp01(p.opacity) * reveal
      p.paint(ctx, coverBox(p.srcW ?? 16, p.srcH ?? 9, f, p.face, st.zoom))
      ctx.restore()
    }
    ctx.restore()
  }
  // 画面上压的视频标题（彩色卡片组）
  if (tpl.frameLabel && st.title) {
    const e = easeOutCubic(an.seg(0.45, 0.8))
    if (e > 0.001) {
      const scrim = ctx.createLinearGradient(0, f.y, 0, f.y + f.h * 0.3)
      scrim.addColorStop(0, `rgba(0,0,0,${0.42 * e})`)
      scrim.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = scrim
      ctx.fillRect(f.x, f.y, f.w, f.h * 0.3)
      const size = clamp(28 * u, 10, f.w * 0.062)
      const x0 = f.x + 20 * u - (1 - e) * 30 * u
      const y0 = f.y + 22 * u
      ctx.globalAlpha *= e
      ctx.fillStyle = tpl.accent
      rrPath(ctx, x0, y0, 6 * u, size * 1.18, 3 * u)
      ctx.fill()
      const tc = ctx as TextCtx
      tc.font = fontString({ family: 'sans', size, weight: 800 })
      tc.textBaseline = 'middle'
      tc.textAlign = 'left'
      tc.shadowColor = 'rgba(0,0,0,0.45)'
      tc.shadowBlur = 6 * u
      tc.fillStyle = '#ffffff'
      tc.fillText(ellipsize(tc, st.title, f.w - 60 * u), x0 + 16 * u, y0 + size * 0.6)
    }
  }
  ctx.restore()
  // 画面框的边
  ctx.save()
  const fw = tpl.frameW * u
  if (tpl.frame === 'polaroid') {
    ctx.strokeStyle = 'rgba(0,0,0,0.08)'
    ctx.lineWidth = Math.max(1, u)
    ctx.strokeRect(f.x, f.y, f.w, f.h)
  } else if (fw > 0.3) {
    ctx.strokeStyle = tpl.frameBorder
    ctx.lineWidth = fw
    ctx.lineJoin = tpl.frame === 'pixel' ? 'miter' : 'round'
    if (tpl.frame === 'glow' || tpl.frame === 'hud') {
      ctx.shadowColor = tpl.frameBorder
      ctx.shadowBlur = 14 * u
    }
    framePath(ctx, f, tpl, g, fw / 2)
    ctx.stroke()
  }
  ctx.restore()
  // 科幻：四角括号 + 沿上边扫过的一道光
  if (tpl.frame === 'hud' || (tpl.frame === 'glow' && tpl.dark)) {
    ctx.save()
    ctx.strokeStyle = tpl.accent
    ctx.lineWidth = 3 * u
    ctx.lineCap = 'square'
    ctx.shadowColor = tpl.accent
    ctx.shadowBlur = 10 * u
    const L = Math.min(f.w, f.h) * 0.08
    const o = -7 * u
    const corners: Array<[number, number, number, number]> = [
      [f.x - o, f.y - o, 1, 1],
      [f.x + f.w + o, f.y - o, -1, 1],
      [f.x - o, f.y + f.h + o, 1, -1],
      [f.x + f.w + o, f.y + f.h + o, -1, -1]
    ]
    if (tpl.frame === 'hud') {
      for (const [x, y, sx, sy] of corners) {
        ctx.beginPath()
        ctx.moveTo(x, y + sy * L)
        ctx.lineTo(x, y)
        ctx.lineTo(x + sx * L, y)
        ctx.stroke()
      }
    }
    if (st.ambient) {
      const p = (t % 3.2) / 3.2
      const len = f.w * 0.18
      const x = f.x + (f.w + len) * p - len
      const gr = ctx.createLinearGradient(x, 0, x + len, 0)
      gr.addColorStop(0, alpha('#ffffff', 0))
      gr.addColorStop(0.5, alpha('#ffffff', 0.9))
      gr.addColorStop(1, alpha('#ffffff', 0))
      ctx.strokeStyle = gr
      ctx.lineWidth = 2.2 * u
      ctx.beginPath()
      ctx.moveTo(Math.max(f.x + g.frameRadius, x), f.y + 1 * u)
      ctx.lineTo(Math.min(f.x + f.w - g.frameRadius, x + len), f.y + 1 * u)
      ctx.stroke()
    }
    ctx.restore()
  }
}

// ── 标题栏 ────────────────────────────────────────────────────────────

function drawButton(ctx: Ctx, r: Rect, i: number, st: Style, u: number): void {
  const tpl = st.tpl
  const color = tpl.btnColors[i]
  const glyph: Glyph = i === 0 ? 'min' : i === 1 ? 'max' : 'close'
  const gColor = i === 2 && tpl.glyphClose ? tpl.glyphClose : tpl.glyph
  const s = r.w
  const cx = r.x + s / 2
  const cy = r.y + s / 2
  ctx.save()
  switch (tpl.btn) {
    case 'square':
    case 'hud': {
      if (tpl.btn === 'hud') {
        ctx.shadowColor = color
        ctx.shadowBlur = 10 * u
        hudPath(ctx, r.x, r.y, s, s, s * 0.28)
      } else rrPath(ctx, r.x, r.y, s, s, s * 0.22)
      const gr = ctx.createLinearGradient(0, r.y, 0, r.y + s)
      gr.addColorStop(0, shade(color, 0.14))
      gr.addColorStop(1, shade(color, -0.06))
      ctx.fillStyle = gr
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.lineWidth = Math.max(1, s * 0.055)
      ctx.strokeStyle = shade(color, -0.22)
      ctx.stroke()
      drawGlyph(ctx, glyph, cx, cy, s, gColor)
      break
    }
    case 'squareOutline': {
      rrPath(ctx, r.x + s * 0.05, r.y + s * 0.05, s * 0.9, s * 0.9, s * 0.22)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.lineWidth = s * 0.085
      ctx.strokeStyle = color
      ctx.stroke()
      drawGlyph(ctx, glyph, cx, cy, s * 0.92, gColor)
      break
    }
    case 'circle': {
      ctx.beginPath()
      ctx.arc(cx, cy, s / 2, 0, Math.PI * 2)
      const gr = ctx.createLinearGradient(0, r.y, 0, r.y + s)
      gr.addColorStop(0, shade(color, 0.16))
      gr.addColorStop(1, shade(color, -0.06))
      ctx.fillStyle = gr
      ctx.fill()
      ctx.lineWidth = Math.max(1, s * 0.055)
      ctx.strokeStyle = shade(color, -0.22)
      ctx.stroke()
      drawGlyph(ctx, glyph, cx, cy, s * 0.92, gColor)
      break
    }
    case 'circleOutline': {
      ctx.beginPath()
      ctx.arc(cx, cy, s * 0.46, 0, Math.PI * 2)
      if (i === 2) {
        ctx.fillStyle = color
        ctx.fill()
      } else {
        ctx.lineWidth = Math.max(1, s * 0.06)
        ctx.strokeStyle = color
        ctx.stroke()
      }
      drawGlyph(ctx, glyph, cx, cy, s * 0.86, gColor)
      break
    }
    case 'pixel': {
      const step = s * 0.12
      pixelPath(ctx, r.x, r.y, s, s, step)
      ctx.fillStyle = color
      ctx.fill()
      ctx.lineWidth = s * 0.1
      ctx.lineJoin = 'miter'
      ctx.strokeStyle = tpl.glyph
      ctx.stroke()
      ctx.fillStyle = 'rgba(255,255,255,0.45)'
      ctx.fillRect(r.x + step * 1.6, r.y + step * 1.4, s * 0.24, step)
      drawGlyph(ctx, glyph, cx, cy + s * 0.02, s * 0.9, gColor, true)
      break
    }
    case 'dark': {
      rrPath(ctx, r.x, r.y, s, s, s * 0.18)
      const gr = ctx.createLinearGradient(0, r.y, 0, r.y + s)
      gr.addColorStop(0, shade(color, 0.18))
      gr.addColorStop(1, shade(color, -0.1))
      ctx.fillStyle = gr
      ctx.fill()
      ctx.lineWidth = Math.max(1, s * 0.05)
      ctx.strokeStyle = shade(color, -0.35)
      ctx.stroke()
      drawGlyph(ctx, glyph, cx, cy, s, gColor)
      break
    }
    case 'glass': {
      ctx.shadowColor = 'rgba(40,70,130,0.18)'
      ctx.shadowBlur = 8 * u
      ctx.shadowOffsetY = 2 * u
      rrPath(ctx, r.x, r.y, s, s, s * 0.26)
      ctx.fillStyle = color
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.shadowOffsetY = 0
      ctx.lineWidth = Math.max(1, s * 0.05)
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'
      ctx.stroke()
      drawGlyph(ctx, glyph, cx, cy, s, gColor)
      break
    }
  }
  ctx.restore()
}

function drawBar(ctx: Ctx, g: PcGeom, st: Style, t: number, an: Anim): void {
  const tpl = st.tpl
  const u = g.u
  const bar = g.bar
  // 图标
  let textX = g.icon.x
  if (tpl.icon !== 'none' || (st.decor && tpl.deco.includes('pixelHeartTL'))) {
    const e = easeOutBack(an.seg(0.18, 0.5))
    if (e > 0.001) {
      ctx.save()
      const cx = g.icon.x + g.icon.w / 2
      const cy = g.icon.y + g.icon.h / 2
      ctx.translate(cx, cy)
      ctx.scale(e, e)
      ctx.translate(-cx, -cy)
      if (tpl.icon !== 'none') drawIcon(ctx, tpl.icon, g.icon, tpl.iconColor ?? tpl.accent, t, st.ambient)
      else {
        const cell = g.icon.w / 7.6
        drawPixelHeart(ctx, g.icon.x + cell * 0.3, g.icon.y + g.icon.h / 2 - cell * 3, cell, '#ff4b4b', '#5a1010')
      }
      ctx.restore()
    }
    textX = g.icon.x + g.icon.w + 12 * u
  }
  // 标题栏文字
  const text = st.winTitle || tpl.winText || ''
  if (text) {
    const e = easeOutCubic(an.seg(0.24, 0.55))
    const tc = ctx as TextCtx
    tc.save()
    tc.globalAlpha *= e
    const right = g.buttons[0].x - 16 * u
    const size = bar.h * 0.32
    tc.font = fontString({ family: tpl.winFont ?? 'sans', size, weight: 800 })
    tc.letterSpacing = `${(size * 0.06).toFixed(2)}px`
    tc.fillStyle = tpl.winInk ?? tpl.ink
    tc.textBaseline = 'middle'
    const mid = bar.x + bar.w / 2
    // 居中时左右各让开按钮那么宽（按钮在右边），放不下就退回左对齐
    const half = Math.min(mid - textX, right - mid)
    const centered = tpl.winAlign === 'center' && half * 2 >= measure(tc, text)
    const shown = ellipsize(tc, text, Math.max(10, centered ? half * 2 : right - textX))
    if (centered) {
      tc.textAlign = 'center'
      tc.fillText(shown, mid, bar.y + bar.h / 2 + u)
    } else {
      tc.textAlign = 'left'
      tc.fillText(shown, textX, bar.y + bar.h / 2 + u)
    }
    tc.letterSpacing = '0px'
    tc.restore()
  }
  // 标题栏里的装饰（斜纹灯条 / 胶片孔 / 一排小点）
  if (st.decor) drawBarDeco(ctx, g, st, t, an, text ? null : textX)
  // 按钮：一个接一个弹出来
  g.buttons.forEach((r, i) => {
    const e = easeOutBack(an.seg(0.26 + i * 0.07, 0.56 + i * 0.07))
    if (e <= 0.001) return
    ctx.save()
    const cx = r.x + r.w / 2
    const cy = r.y + r.h / 2
    ctx.translate(cx, cy)
    ctx.scale(e, e)
    ctx.translate(-cx, -cy)
    drawButton(ctx, r, i, st, u)
    ctx.restore()
  })
}

function stripes(ctx: Ctx, x: number, y: number, h: number, n: number, w: number, gap: number, color: string, glow: number): void {
  ctx.save()
  ctx.fillStyle = color
  if (glow > 0) {
    ctx.shadowColor = color
    ctx.shadowBlur = glow
  }
  for (let i = 0; i < n; i += 1) {
    const x0 = x + i * (w + gap)
    ctx.beginPath()
    ctx.moveTo(x0 + h * 0.45, y)
    ctx.lineTo(x0 + h * 0.45 + w, y)
    ctx.lineTo(x0 + w, y + h)
    ctx.lineTo(x0, y + h)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

function drawBarDeco(ctx: Ctx, g: PcGeom, st: Style, t: number, an: Anim, freeX: number | null): void {
  const tpl = st.tpl
  const u = g.u
  const bar = g.bar
  const e = easeOutCubic(an.seg(0.3, 0.7))
  if (e <= 0.001) return
  ctx.save()
  ctx.globalAlpha *= e
  if (tpl.deco.includes('neonStripes')) {
    const h = bar.h * 0.26
    const y = bar.y + bar.h * 0.37
    const x = g.card.x + tpl.borderW * u + 26 * u
    stripes(ctx, x, y, h, 3, 16 * u, 7 * u, tpl.border, 12 * u)
    stripes(ctx, x + 3 * 23 * u + 10 * u, y, h, 2, 16 * u, 7 * u, tpl.border2 ?? tpl.accent, 12 * u)
  }
  if (tpl.deco.includes('hudStripes') && freeX !== null) {
    const h = bar.h * 0.24
    const pulse = st.ambient ? 0.75 + 0.25 * Math.sin(t * 4) : 1
    ctx.globalAlpha *= pulse
    stripes(ctx, tpl.icon === 'none' ? g.card.x + 28 * u : freeX, bar.y + (bar.h - h) / 2, h, 4, 9 * u, 6 * u, tpl.accent, 8 * u)
  }
  if (tpl.deco.includes('filmPerf')) {
    ctx.fillStyle = alpha('#ffffff', 0.55)
    const y = bar.y + bar.h - 13 * u
    const x0 = g.card.x + 130 * u
    const x1 = g.buttons[0].x - 18 * u
    for (let x = x0; x + 14 * u <= x1; x += 26 * u) {
      rrPath(ctx, x, y, 14 * u, 7 * u, 2 * u)
      ctx.fill()
    }
  }
  if (tpl.deco.includes('gamepadTL')) {
    ctx.fillStyle = alpha(tpl.accent, 0.45)
    const x0 = g.card.x + 112 * u
    const cy = bar.y + bar.h / 2
    for (let j = 0; j < 2; j += 1) {
      for (let i = 0; i < 6; i += 1) {
        rrPath(ctx, x0 + i * 14 * u, cy - 8 * u + j * 11 * u, 7 * u, 7 * u, 1.5 * u)
        ctx.fill()
      }
    }
  }
  ctx.restore()
}

// ── 文字 ─────────────────────────────────────────────────────────────

type Seg = { t: string; em: boolean }

function parseMarkup(text: string): Seg[] {
  const out: Seg[] = []
  const parts = text.split('**')
  parts.forEach((p, i) => {
    if (p) out.push({ t: p, em: i % 2 === 1 })
  })
  return out
}

function charsOf(segs: Seg[]): Array<{ c: string; em: boolean }> {
  const out: Array<{ c: string; em: boolean }> = []
  for (const s of segs) for (const c of Array.from(s.t)) out.push({ c, em: s.em })
  return out
}

function segsOf(chars: Array<{ c: string; em: boolean }>): Seg[] {
  const out: Seg[] = []
  for (const ch of chars) {
    const last = out[out.length - 1]
    if (last && last.em === ch.em) last.t += ch.c
    else out.push({ t: ch.c, em: ch.em })
  }
  return out
}

const measure = (ctx: Ctx, s: string): number => ctx.measureText(s).width

function ellipsize(ctx: Ctx, text: string, maxW: number): string {
  if (measure(ctx, text) <= maxW) return text
  const chars = Array.from(text)
  while (chars.length > 1 && measure(ctx, `${chars.join('')}…`) > maxW) chars.pop()
  return `${chars.join('')}…`
}

const BREAK = /[，,。、！？!?；;：:\s]/

/** 两行时从哪儿断：中间附近，优先标点后面 */
function splitTwo(chars: Array<{ c: string; em: boolean }>): [typeof chars, typeof chars] {
  const n = chars.length
  const mid = Math.round(n / 2)
  let best = mid
  for (let d = 0; d <= Math.ceil(n * 0.25); d += 1) {
    for (const i of [mid + d, mid - d]) {
      if (i > 1 && i < n - 1 && BREAK.test(chars[i - 1].c)) {
        best = i
        d = n
        break
      }
    }
  }
  const a = chars.slice(0, best)
  const b = chars.slice(best)
  while (b.length && /\s/.test(b[0].c)) b.shift()
  return [a, b]
}

/** emStroke：只给强调字描的边（浅色色带上的白色强调字靠它读得清） */
type TextLook = { family: string; weight: number; ink: string; em: string; spacing: number; glow?: string; stroke?: string; emStroke?: string }

function setFont(ctx: TextCtx, look: TextLook, size: number): void {
  ctx.font = fontString({ family: look.family, size, weight: look.weight })
  ctx.letterSpacing = look.spacing ? `${(size * look.spacing).toFixed(2)}px` : '0px'
}

function drawSegs(ctx: TextCtx, segs: Seg[], x: number, y: number, align: 'left' | 'center', look: TextLook, size: number): void {
  const total = segs.reduce((w, s) => w + measure(ctx, s.t), 0)
  let cx = align === 'center' ? x - total / 2 : x
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  for (const s of segs) {
    const w = measure(ctx, s.t)
    const stroke = s.em ? look.emStroke ?? look.stroke : look.stroke
    if (stroke) {
      ctx.lineWidth = size * 0.16
      ctx.lineJoin = 'round'
      ctx.strokeStyle = stroke
      ctx.strokeText(s.t, cx, y)
    }
    ctx.fillStyle = s.em ? look.em : look.ink
    if (look.glow) {
      ctx.shadowColor = look.glow
      ctx.shadowBlur = size * 0.35
    }
    ctx.fillText(s.t, cx, y)
    ctx.shadowBlur = 0
    cx += w
  }
}

/**
 * 一句字幕排进 box：一行放得下就一行（字号从 maxSize 往下缩到 minSize），放不下就两行，还放不下就截断加省略号。
 * shown = 打字机这一刻露出几个字（不写 = 全露）。
 */
function drawCueText(ctx: Ctx, text: string, box: Rect, align: 'left' | 'center', look: TextLook, maxSize: number, shown?: number): void {
  const tc = ctx as TextCtx
  const segs = parseMarkup(text)
  const chars = charsOf(segs)
  const plain = chars.map((c) => c.c).join('')
  if (!plain.trim()) return
  const minSize = maxSize * 0.62
  let size = maxSize
  setFont(tc, look, size)
  let w = measure(tc, plain)
  if (w > box.w) {
    size = Math.max(minSize, (size * box.w) / w)
    setFont(tc, look, size)
    w = measure(tc, plain)
  }
  const cy = box.y + box.h / 2
  const visible = (list: typeof chars, from: number): typeof chars => (shown === undefined ? list : list.slice(0, Math.max(0, shown - from)))
  if (w <= box.w * 1.001) {
    drawSegs(tc, segsOf(visible(chars, 0)), align === 'center' ? box.x + box.w / 2 : box.x, cy, align, look, size)
    if (shown !== undefined && shown < chars.length && shown > 0) caret(tc, segsOf(visible(chars, 0)), box, align, cy, size, look)
    return
  }
  // 两行
  const [a, b] = splitTwo(chars)
  let s2 = Math.min(maxSize * 0.8, box.h / 2.25)
  setFont(tc, look, s2)
  const wa = measure(tc, a.map((c) => c.c).join(''))
  const wb = measure(tc, b.map((c) => c.c).join(''))
  const wide = Math.max(wa, wb)
  if (wide > box.w) {
    s2 = Math.max(minSize * 0.7, (s2 * box.w) / wide)
    setFont(tc, look, s2)
  }
  const lineH = s2 * 1.18
  const x = align === 'center' ? box.x + box.w / 2 : box.x
  const lines = [a, b].map((line) => {
    const str = line.map((c) => c.c).join('')
    if (measure(tc, str) <= box.w) return line
    const cut = Array.from(ellipsize(tc, str, box.w))
    return cut.map((c, i) => ({ c, em: line[i]?.em ?? false }))
  })
  drawSegs(tc, segsOf(visible(lines[0], 0)), x, cy - lineH / 2, align, look, s2)
  drawSegs(tc, segsOf(visible(lines[1], lines[0].length)), x, cy + lineH / 2, align, look, s2)
}

function caret(ctx: TextCtx, segs: Seg[], box: Rect, align: 'left' | 'center', cy: number, size: number, look: TextLook): void {
  const w = segs.reduce((s, x) => s + measure(ctx, x.t), 0)
  const x = align === 'center' ? box.x + box.w / 2 + w / 2 : box.x + w
  ctx.fillStyle = look.ink
  ctx.globalAlpha *= 0.85
  ctx.fillRect(x + size * 0.08, cy - size * 0.5, Math.max(1, size * 0.08), size)
}

// ── 字幕行 ────────────────────────────────────────────────────────────

/** 强调色：和字幕底色太接近时换成看得清的 */
function emColor(tpl: PcTemplate): string {
  const fill = tpl.subFill === 'transparent' ? tpl.card[0] : tpl.subFill
  if (Math.abs(lum(tpl.accent) - lum(fill)) >= 0.22 && tpl.accent !== tpl.subInk) return tpl.accent
  return lum(fill) > 0.5 ? '#e5484d' : '#ffd84a'
}

function textLook(st: Style): TextLook {
  const tpl = st.tpl
  const look: TextLook = { family: st.font, weight: tpl.subWeight, ink: tpl.subInk, em: emColor(tpl), spacing: tpl.subSpacing ?? 0 }
  if (tpl.sub === 'neon' || tpl.sub === 'hud') look.glow = alpha(tpl.subBorder, 0.55)
  if (tpl.sub === 'laurel') look.glow = 'rgba(246,210,122,0.35)'
  return look
}

function drawEnds(ctx: Ctx, kind: PcEnds, R: Rect, tpl: PcTemplate, t: number, ambient: boolean): number {
  if (kind === 'none') return 0
  const s = R.h * 0.42
  const pad = R.h * 0.42
  const cy = R.y + R.h / 2
  const xs: Array<[number, -1 | 1]> = [[R.x + pad, -1], [R.x + R.w - pad, 1]]
  const color = kind === 'paw' ? '#e09a4a' : kind === 'plus' ? alpha(tpl.accent, 0.8) : kind === 'heart' ? '#f05a8c' : tpl.accent
  for (const [x, side] of xs) {
    ctx.save()
    const bob = ambient ? Math.sin(t * 2.4 + (side > 0 ? 1.4 : 0)) * R.h * 0.04 : 0
    switch (kind) {
      case 'paw':
        drawPaw(ctx, x, cy + bob, s * 0.95, color)
        break
      case 'plus':
        drawPlus(ctx, x, cy, s * 0.62, color)
        break
      case 'leaf':
        drawLeaf(ctx, x - side * s * 0.45, cy + s * 0.3, s * 1.05, side > 0 ? -0.7 : -2.44, '#76b84f')
        drawLeaf(ctx, x - side * s * 0.4, cy + s * 0.32, s * 0.7, side > 0 ? 0.15 : Math.PI - 0.15, '#5ea33f')
        break
      case 'plane':
        drawPlane(ctx, x, cy + bob, s * 1.1, side > 0 ? -0.35 : Math.PI + 0.35, '#ffffff', tpl.accent)
        break
      case 'sparkle': {
        const k = ambient ? 1 + 0.15 * Math.sin(t * 3 + (side > 0 ? 1 : 0)) : 1
        ctx.fillStyle = tpl.accent
        sparklePath(ctx, x, cy, s * 0.62 * k, 0.2)
        ctx.fill()
        break
      }
      case 'heart': {
        const k = ambient ? 1 + 0.08 * Math.max(0, Math.sin(t * 5 + (side > 0 ? 1.2 : 0))) : 1
        ctx.fillStyle = color
        heartPath(ctx, x, cy + s * 0.05, s * 0.9 * k)
        ctx.fill()
        break
      }
      case 'laurel':
        drawLaurel(ctx, side < 0 ? R.x - R.h * 0.18 : R.x + R.w + R.h * 0.18, cy, R.h * 0.95, side < 0 ? 1 : -1, '#d9b25a')
        break
      case 'burst':
        drawBurst(ctx, x, cy, s, side < 0 ? Math.PI : 0, tpl.accent)
        break
    }
    ctx.restore()
  }
  return kind === 'laurel' ? R.h * 0.35 : pad * 2
}

/** 字幕条的底（按样式），返回字放在哪 */
function drawSubBox(ctx: Ctx, R: Rect, st: Style, g: PcGeom, t: number): { box: Rect; align: 'left' | 'center' } {
  const tpl = st.tpl
  const u = g.u
  const lw = 2.5 * u
  const inset = (r: Rect, dx: number, dy = 0): Rect => ({ x: r.x + dx, y: r.y + dy, w: Math.max(4, r.w - dx * 2), h: Math.max(4, r.h - dy * 2) })
  switch (tpl.sub) {
    case 'pill': {
      const rad = Math.min(R.h * 0.32, 18 * u)
      ctx.save()
      rrPath(ctx, R.x, R.y, R.w, R.h, rad)
      const gr = ctx.createLinearGradient(0, R.y, 0, R.y + R.h)
      gr.addColorStop(0, shade(tpl.subFill, 0.35))
      gr.addColorStop(1, tpl.subFill)
      ctx.fillStyle = gr
      ctx.fill()
      ctx.lineWidth = lw
      ctx.strokeStyle = tpl.subBorder
      ctx.stroke()
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'
      ctx.lineWidth = Math.max(1, u * 1.5)
      ctx.beginPath()
      ctx.moveTo(R.x + rad, R.y + lw * 1.4)
      ctx.lineTo(R.x + R.w - rad, R.y + lw * 1.4)
      ctx.stroke()
      ctx.restore()
      return { box: inset(R, 22 * u, 4 * u), align: 'center' }
    }
    case 'neon': {
      ctx.save()
      rrPath(ctx, R.x, R.y, R.w, R.h, Math.min(R.h * 0.3, 14 * u))
      ctx.fillStyle = tpl.subFill
      ctx.fill()
      ctx.shadowColor = tpl.subBorder
      ctx.shadowBlur = 16 * u * (st.ambient ? 0.85 + 0.15 * Math.sin(t * 3) : 1)
      ctx.lineWidth = lw
      ctx.strokeStyle = tpl.subBorder
      rrPath(ctx, R.x + lw / 2, R.y + lw / 2, R.w - lw, R.h - lw, Math.min(R.h * 0.3, 14 * u))
      ctx.stroke()
      ctx.restore()
      return { box: inset(R, 22 * u, 4 * u), align: 'center' }
    }
    case 'player': {
      ctx.save()
      rrPath(ctx, R.x, R.y, R.w, R.h, Math.min(R.h * 0.24, 12 * u))
      const gr = ctx.createLinearGradient(0, R.y, 0, R.y + R.h)
      gr.addColorStop(0, shade(tpl.subFill, 0.1))
      gr.addColorStop(1, tpl.subFill)
      ctx.fillStyle = gr
      ctx.fill()
      ctx.restore()
      const ts = R.h * 0.4
      drawPlayTriangle(ctx, R.x + 24 * u + ts * 0.4, R.y + R.h / 2, ts, tpl.accent)
      // 声波
      const n = 5
      const bw = 4 * u
      const x0 = R.x + R.w - 22 * u - n * bw * 2
      ctx.save()
      ctx.fillStyle = 'rgba(255,255,255,0.88)'
      for (let i = 0; i < n; i += 1) {
        const base = [0.45, 0.75, 1, 0.65, 0.4][i]
        const k = st.ambient ? 0.35 + 0.65 * Math.abs(Math.sin(t * 5.2 + i * 1.3)) * (0.7 + 0.3 * Math.sin(t * 2.1 + i)) : base
        const h = R.h * 0.5 * clamp(k, 0.15, 1)
        rrPath(ctx, x0 + i * bw * 2, R.y + (R.h - h) / 2, bw, h, bw / 2)
        ctx.fill()
      }
      ctx.restore()
      const left = R.x + 24 * u + ts * 1.6
      return { box: { x: left, y: R.y + 4 * u, w: Math.max(4, x0 - 18 * u - left), h: R.h - 8 * u }, align: 'left' }
    }
    case 'glass': {
      ctx.save()
      ctx.shadowColor = 'rgba(30,60,120,0.18)'
      ctx.shadowBlur = 12 * u
      ctx.shadowOffsetY = 4 * u
      rrPath(ctx, R.x, R.y, R.w, R.h, R.h * 0.34)
      ctx.fillStyle = tpl.subFill
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.shadowOffsetY = 0
      const hl = ctx.createLinearGradient(0, R.y, 0, R.y + R.h)
      hl.addColorStop(0, 'rgba(255,255,255,0.55)')
      hl.addColorStop(0.5, 'rgba(255,255,255,0.05)')
      hl.addColorStop(1, 'rgba(255,255,255,0.18)')
      ctx.fillStyle = hl
      ctx.fill()
      ctx.lineWidth = lw
      ctx.strokeStyle = tpl.subBorder
      ctx.stroke()
      ctx.restore()
      return { box: inset(R, 26 * u, 4 * u), align: 'center' }
    }
    case 'tag': {
      // 荧光笔胶带：两头锯齿
      ctx.save()
      const z = R.h * 0.12
      const k = 7
      ctx.beginPath()
      ctx.moveTo(R.x + z, R.y)
      ctx.lineTo(R.x + R.w - z, R.y)
      for (let i = 1; i <= k; i += 1) ctx.lineTo(R.x + R.w - (i % 2 ? 0 : z), R.y + (R.h * i) / k)
      ctx.lineTo(R.x + z, R.y + R.h)
      for (let i = k - 1; i >= 0; i -= 1) ctx.lineTo(R.x + (i % 2 ? 0 : z), R.y + (R.h * i) / k)
      ctx.closePath()
      ctx.fillStyle = tpl.subFill
      ctx.shadowColor = 'rgba(120,90,20,0.18)'
      ctx.shadowBlur = 6 * u
      ctx.shadowOffsetY = 2 * u
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.shadowOffsetY = 0
      ctx.lineWidth = 2 * u
      ctx.strokeStyle = tpl.subBorder
      ctx.stroke()
      ctx.restore()
      return { box: inset(R, 26 * u, 4 * u), align: 'center' }
    }
    case 'dashed': {
      ctx.save()
      const rad = R.h * 0.34
      rrPath(ctx, R.x, R.y, R.w, R.h, rad)
      ctx.fillStyle = tpl.subFill
      ctx.fill()
      ctx.lineWidth = 2 * u
      ctx.strokeStyle = alpha(tpl.subBorder, 0.55)
      ctx.stroke()
      ctx.setLineDash([10 * u, 7 * u])
      ctx.lineWidth = 2.4 * u
      ctx.strokeStyle = tpl.subBorder
      rrPath(ctx, R.x + 7 * u, R.y + 7 * u, R.w - 14 * u, R.h - 14 * u, rad * 0.75)
      ctx.stroke()
      ctx.restore()
      return { box: inset(R, 26 * u, 6 * u), align: 'center' }
    }
    case 'scroll': {
      ctx.save()
      const endW = R.h * 0.28
      const gr = ctx.createLinearGradient(0, R.y, 0, R.y + R.h)
      gr.addColorStop(0, shade(tpl.subFill, 0.2))
      gr.addColorStop(1, shade(tpl.subFill, -0.04))
      ctx.fillStyle = gr
      ctx.shadowColor = 'rgba(80,60,20,0.2)'
      ctx.shadowBlur = 8 * u
      ctx.shadowOffsetY = 3 * u
      // 纸面边缘略起伏
      ctx.beginPath()
      ctx.moveTo(R.x + endW, R.y + R.h * 0.08)
      ctx.bezierCurveTo(R.x + R.w * 0.35, R.y - R.h * 0.02, R.x + R.w * 0.65, R.y + R.h * 0.14, R.x + R.w - endW, R.y + R.h * 0.06)
      ctx.lineTo(R.x + R.w - endW, R.y + R.h * 0.94)
      ctx.bezierCurveTo(R.x + R.w * 0.65, R.y + R.h * 1.02, R.x + R.w * 0.35, R.y + R.h * 0.88, R.x + endW, R.y + R.h * 0.92)
      ctx.closePath()
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.shadowOffsetY = 0
      // 两头的卷轴
      for (const x of [R.x, R.x + R.w - endW]) {
        const rg = ctx.createLinearGradient(x, 0, x + endW, 0)
        rg.addColorStop(0, shade(tpl.subBorder, -0.25))
        rg.addColorStop(0.5, shade(tpl.subBorder, 0.25))
        rg.addColorStop(1, shade(tpl.subBorder, -0.2))
        ctx.fillStyle = rg
        rrPath(ctx, x, R.y - R.h * 0.04, endW, R.h * 1.08, endW * 0.45)
        ctx.fill()
      }
      ctx.restore()
      return { box: inset(R, endW + 22 * u, 4 * u), align: 'center' }
    }
    case 'pixel': {
      ctx.save()
      pixelPath(ctx, R.x, R.y, R.w, R.h, 5 * u)
      ctx.fillStyle = tpl.subFill
      ctx.fill()
      ctx.lineWidth = 4 * u
      ctx.lineJoin = 'miter'
      ctx.strokeStyle = tpl.subBorder
      ctx.stroke()
      ctx.fillStyle = alpha('#000000', 0.08)
      ctx.fillRect(R.x + 8 * u, R.y + R.h - 10 * u, R.w - 16 * u, 4 * u)
      ctx.restore()
      return { box: inset(R, 22 * u, 4 * u), align: 'center' }
    }
    case 'laurel': {
      ctx.save()
      rrPath(ctx, R.x, R.y, R.w, R.h, 10 * u)
      ctx.fillStyle = tpl.subFill
      ctx.fill()
      ctx.lineWidth = 2 * u
      ctx.strokeStyle = tpl.subBorder
      ctx.stroke()
      ctx.lineWidth = Math.max(1, u)
      ctx.strokeStyle = alpha(tpl.subBorder, 0.55)
      rrPath(ctx, R.x + 6 * u, R.y + 6 * u, R.w - 12 * u, R.h - 12 * u, 6 * u)
      ctx.stroke()
      ctx.restore()
      return { box: inset(R, 34 * u, 4 * u), align: 'center' }
    }
    case 'film': {
      ctx.save()
      rrPath(ctx, R.x, R.y, R.w, R.h, 8 * u)
      ctx.fillStyle = tpl.subFill
      ctx.fill()
      ctx.lineWidth = 2 * u
      ctx.strokeStyle = shade('#3d3936', 0.1)
      ctx.stroke()
      ctx.setLineDash([14 * u, 8 * u])
      ctx.lineWidth = 2.4 * u
      ctx.strokeStyle = alpha(tpl.subBorder, 0.85)
      rrPath(ctx, R.x + 7 * u, R.y + 7 * u, R.w - 14 * u, R.h - 14 * u, 4 * u)
      ctx.stroke()
      ctx.restore()
      return { box: inset(R, 26 * u, 6 * u), align: 'center' }
    }
    case 'hud': {
      ctx.save()
      hudPath(ctx, R.x, R.y, R.w, R.h, R.h * 0.42)
      const gr = ctx.createLinearGradient(0, R.y, 0, R.y + R.h)
      gr.addColorStop(0, shade(tpl.subFill, 0.12))
      gr.addColorStop(1, tpl.subFill)
      ctx.fillStyle = gr
      ctx.fill()
      ctx.shadowColor = tpl.subBorder
      ctx.shadowBlur = 14 * u
      ctx.lineWidth = lw
      ctx.strokeStyle = tpl.subBorder
      ctx.stroke()
      ctx.restore()
      if (st.decor && tpl.deco.includes('hudStripes')) {
        const h = R.h * 0.34
        stripes(ctx, R.x + R.w - 70 * u, R.y + R.h - h - 9 * u, h, 3, 10 * u, 6 * u, tpl.accent, 8 * u)
      }
      return { box: inset(R, 40 * u, 4 * u), align: 'center' }
    }
    case 'ornament': {
      // 只有字：字下面一道短线 + 中间一个圆点
      const cx = R.x + R.w / 2
      const y = R.y + R.h - 12 * u
      const half = Math.min(R.w * 0.22, 90 * u)
      ctx.save()
      ctx.strokeStyle = alpha(tpl.ink, 0.45)
      ctx.lineWidth = Math.max(1, 1.6 * u)
      ctx.beginPath()
      ctx.moveTo(cx - half, y)
      ctx.lineTo(cx - 9 * u, y)
      ctx.moveTo(cx + 9 * u, y)
      ctx.lineTo(cx + half, y)
      ctx.stroke()
      ctx.fillStyle = tpl.ink
      ctx.beginPath()
      ctx.arc(cx, y, 3.4 * u, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      return { box: { x: R.x + 10 * u, y: R.y, w: R.w - 20 * u, h: R.h - 22 * u }, align: 'center' }
    }
    case 'cloud': {
      // 云朵边：上沿一排圆鼓包（先按边框色画大一圈，再按底色画）
      const shape = (grow: number): void => {
        const r = R.h * 0.26
        const n = Math.max(3, Math.round(R.w / (r * 2.6)))
        ctx.beginPath()
        rrPath(ctx, R.x - grow, R.y + r * 0.5 - grow, R.w + grow * 2, R.h - r * 0.5 + grow * 2, R.h * 0.3)
        ctx.fill()
        for (let i = 0; i < n; i += 1) {
          const x = R.x + r * 1.1 + ((R.w - r * 2.2) * i) / Math.max(1, n - 1)
          ctx.beginPath()
          ctx.arc(x, R.y + r * 0.62, r + grow, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.save()
      ctx.fillStyle = tpl.subBorder
      shape(lw)
      ctx.fillStyle = tpl.subFill
      shape(0)
      ctx.restore()
      return { box: { x: R.x + 20 * u, y: R.y + R.h * 0.18, w: R.w - 40 * u, h: R.h * 0.78 }, align: 'center' }
    }
    default:
      return { box: inset(R, 20 * u, 4 * u), align: 'center' }
  }
}

/** 这一刻字幕行里写什么：方案里的字幕 > 没方案时面板里写的字 > 缩略图演示 */
function currentCue(plan: PcWindowPlan | null, st: Style, t: number, thumb: boolean): { text: string; index: number; age: number; left: number } | null {
  if (thumb) return { text: DEMO_SUB, index: 0, age: 9, left: 9 }
  const cue = pcCueAt(plan, t)
  if (cue) return cue
  if (!plan?.c?.length && st.subText) return { text: st.subText, index: -1, age: t, left: 9 }
  return null
}

/** 字幕换句的进场：返回透明度、位移、缩放、露出几个字 */
function cueMotion(st: Style, cue: { text: string; age: number; left: number }): { a: number; dy: number; k: number; shown?: number } {
  const n = Array.from(cue.text.replace(/\*\*/g, '')).length
  const out = clamp01(cue.left / 0.07 + 0.35)
  switch (st.subAnim) {
    case 'up': {
      const e = easeOutCubic(cue.age / 0.22)
      return { a: clamp01(cue.age / 0.14) * out, dy: (1 - e), k: 1 }
    }
    case 'pop': {
      return { a: clamp01(cue.age / 0.1) * out, dy: 0, k: lerp(0.78, 1, easeOutBack(cue.age / 0.26)) }
    }
    case 'type': {
      const per = Math.min(0.055, 0.6 / Math.max(1, n))
      return { a: out, dy: 0, k: 1, shown: Math.min(n, Math.floor(cue.age / per) + 1) }
    }
    default:
      return { a: clamp01(cue.age / 0.16) * out, dy: 0, k: 1 }
  }
}

function drawSubRow(ctx: Ctx, g: PcGeom, st: Style, plan: PcWindowPlan | null, t: number, an: Anim, thumb: boolean): void {
  const tpl = st.tpl
  const R = g.sub
  if (!R) return
  const e = easeOutCubic(an.seg(0.32, 0.64))
  if (e <= 0.001) return
  const u = g.u
  ctx.save()
  ctx.globalAlpha *= e
  ctx.translate(0, (1 - e) * R.h * 0.4)
  if (tpl.sub === 'inline' || tpl.sub === 'ribbon') {
    drawInlineRow(ctx, g, st, plan, t, thumb)
    ctx.restore()
    return
  }
  const { box: raw, align } = drawSubBox(ctx, R, st, g, t)
  let box = raw
  const endsW = st.decor ? drawEnds(ctx, tpl.ends, R, tpl, t, st.ambient) : 0
  if (endsW) box = { x: Math.max(box.x, R.x + endsW), y: box.y, w: Math.max(4, Math.min(box.x + box.w, R.x + R.w - endsW) - Math.max(box.x, R.x + endsW)), h: box.h }
  const cue = st.subtitles ? currentCue(plan, st, t, thumb) : null
  if (cue) {
    const mo = cueMotion(st, cue)
    const look = textLook(st)
    const maxSize = Math.min(box.h * 0.66, (tpl.sub === 'ornament' ? 40 : 34) * u) * st.subScale
    ctx.save()
    ctx.globalAlpha *= mo.a
    const cx = box.x + box.w / 2
    const cy = box.y + box.h / 2
    ctx.beginPath()
    ctx.rect(R.x, R.y - R.h * 0.3, R.w, R.h * 1.6)
    ctx.clip()
    ctx.translate(cx, cy + mo.dy * box.h * 0.45)
    ctx.scale(mo.k, mo.k)
    ctx.translate(-cx, -cy)
    drawCueText(ctx, cue.text, box, align, look, maxSize, mo.shown)
    ctx.restore()
  }
  ctx.restore()
}

/** 彩色卡片组：字幕（左，前面一道强调色竖条）和频道（右）同一行；ribbon = 字幕在斜切色带里 */
function drawInlineRow(ctx: Ctx, g: PcGeom, st: Style, plan: PcWindowPlan | null, t: number, thumb: boolean): void {
  const tpl = st.tpl
  const R = g.sub as Rect
  const u = g.u
  const tc = ctx as TextCtx
  const chanOn = st.showChan
  const d = R.h * 0.58
  const nameSize = R.h * 0.24
  tc.font = fontString({ family: tpl.nameFont ?? 'sans', size: nameSize, weight: 800 })
  tc.letterSpacing = '0px'
  const name = chanOn ? ellipsize(tc, st.channel || ' ', R.w * 0.26) : ''
  const nameW = chanOn ? measure(tc, name) : 0
  const badge = chanOn && st.verified ? nameSize * 0.95 + 6 * u : 0
  const block = chanOn ? d + 12 * u + nameW + badge + 20 * u : 0
  const divX = R.x + R.w - block - 18 * u
  const ribbon = tpl.sub === 'ribbon'
  ctx.save()
  if (ribbon) {
    // 右边一块黑底放频道，左边一条斜切的荧光色带放字幕
    if (tpl.chanFill) {
      ctx.fillStyle = tpl.chanFill
      rrPath(ctx, R.x, R.y, R.w, R.h, 12 * u)
      ctx.fill()
    }
    const slant = R.h * 0.42
    const right = chanOn ? divX + 8 * u : R.x + R.w
    ctx.fillStyle = tpl.subFill
    ctx.beginPath()
    ctx.moveTo(R.x + 10 * u, R.y)
    ctx.lineTo(right, R.y)
    ctx.lineTo(right - slant, R.y + R.h)
    ctx.lineTo(R.x, R.y + R.h)
    ctx.lineTo(R.x, R.y + 10 * u)
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.fillStyle = tpl.subFill
    rrPath(ctx, R.x, R.y, R.w, R.h, Math.min(R.h * 0.5, 16 * u))
    ctx.fill()
    if (tpl.subBorder !== tpl.border || tpl.chanFill) {
      ctx.lineWidth = 2.5 * u
      ctx.strokeStyle = tpl.subBorder
      ctx.stroke()
    }
  }
  ctx.restore()
  // 字幕
  const textLeft = R.x + (ribbon ? 26 * u : 40 * u)
  const textRight = chanOn ? divX - (ribbon ? R.h * 0.5 : 18 * u) : R.x + R.w - 24 * u
  const box: Rect = { x: textLeft, y: R.y + 6 * u, w: Math.max(4, textRight - textLeft), h: R.h - 12 * u }
  if (!ribbon) {
    ctx.fillStyle = tpl.accent
    rrPath(ctx, R.x + 20 * u, R.y + R.h * 0.27, 7 * u, R.h * 0.46, 3.5 * u)
    ctx.fill()
  }
  const cue = st.subtitles ? currentCue(plan, st, t, thumb) : null
  if (cue) {
    const mo = cueMotion(st, cue)
    // 色带上的强调字：浅色色带 = 白字描深边，深色色带 = 白字
    const lightRibbon = ribbon && lum(tpl.subFill) > 0.55
    const look: TextLook = {
      family: st.font,
      weight: tpl.subWeight,
      ink: tpl.subInk,
      em: ribbon ? '#ffffff' : emColor(tpl),
      spacing: 0,
      ...(lightRibbon ? { emStroke: tpl.subInk } : {})
    }
    ctx.save()
    ctx.globalAlpha *= mo.a
    ctx.beginPath()
    ctx.rect(box.x - 4 * u, R.y, box.w + 8 * u, R.h)
    ctx.clip()
    const cx = box.x
    const cy = box.y + box.h / 2
    ctx.translate(cx, cy + mo.dy * box.h * 0.5)
    ctx.scale(mo.k, mo.k)
    ctx.translate(-cx, -cy)
    drawCueText(ctx, cue.text, box, 'left', look, Math.min(box.h * 0.6, 44 * u) * st.subScale, mo.shown)
    ctx.restore()
  }
  // 分隔线 + 频道
  if (chanOn) {
    if (!ribbon) {
      ctx.fillStyle = alpha(tpl.ink, 0.22)
      ctx.fillRect(divX, R.y + R.h * 0.28, Math.max(1, 2 * u), R.h * 0.44)
    }
    const ax = divX + 18 * u + d / 2
    const ay = R.y + R.h / 2
    drawAvatar(ctx, ax, ay, d, st, g)
    tc.font = fontString({ family: tpl.nameFont ?? 'sans', size: nameSize, weight: 800 })
    tc.fillStyle = ribbon ? tpl.chanInk : tpl.chanInk
    tc.textAlign = 'left'
    tc.textBaseline = 'middle'
    const nx = ax + d / 2 + 12 * u
    tc.fillText(name, nx, ay + u)
    if (st.verified) drawVerified(ctx, nx + nameW + 6 * u + nameSize * 0.45, ay, nameSize * 0.92)
  }
}

// ── 频道行 ────────────────────────────────────────────────────────────

function drawAvatar(ctx: Ctx, cx: number, cy: number, d: number, st: Style, g: PcGeom): void {
  const tpl = st.tpl
  const u = g.u
  const img = st.avatar ? imageLookup(st.avatar) : null
  ctx.save()
  if (img && img !== 'pending') {
    const iw = (img as { width?: number }).width || 1
    const ih = (img as { height?: number }).height || 1
    const s = Math.max(d / Number(iw), d / Number(ih))
    ctx.beginPath()
    ctx.arc(cx, cy, d / 2, 0, Math.PI * 2)
    ctx.clip()
    ctx.drawImage(img, cx - (Number(iw) * s) / 2, cy - (Number(ih) * s) / 2, Number(iw) * s, Number(ih) * s)
    ctx.restore()
    ctx.save()
  } else {
    drawDefaultAvatar(ctx, cx, cy, d, tpl.dark ? shade(tpl.accent, -0.55) : shade(tpl.accent, 0.62), tpl.accent)
  }
  ctx.lineWidth = Math.max(1, d * 0.06)
  ctx.strokeStyle = tpl.dark ? 'rgba(255,255,255,0.9)' : '#ffffff'
  ctx.beginPath()
  ctx.arc(cx, cy, d / 2, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = Math.max(1, 1.2 * u)
  ctx.strokeStyle = alpha(tpl.dark ? tpl.accent : tpl.border, 0.8)
  ctx.beginPath()
  ctx.arc(cx, cy, d / 2 + d * 0.03, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

function drawChanRow(ctx: Ctx, g: PcGeom, st: Style, t: number, an: Anim): void {
  const tpl = st.tpl
  const C = g.chan
  if (!C) return
  const e = easeOutCubic(an.seg(0.42, 0.76))
  if (e <= 0.001) return
  const u = g.u
  const tc = ctx as TextCtx
  ctx.save()
  ctx.globalAlpha *= e
  ctx.translate(0, (1 - e) * C.h * 0.4)
  if (tpl.chanFill) {
    rrPath(ctx, C.x, C.y, C.w, C.h, Math.min(C.h * 0.3, 14 * u))
    ctx.fillStyle = tpl.chanFill
    ctx.fill()
    if (tpl.chanBorder) {
      ctx.lineWidth = Math.max(1, 1.5 * u)
      ctx.strokeStyle = tpl.chanBorder
      ctx.stroke()
    }
  }
  const ink = tpl.chanInk
  const cy = C.y + C.h / 2
  if (tpl.chan === 'stack') {
    const d = C.h * 0.66
    const ax = C.x + 16 * u + d / 2
    ctx.save()
    ctx.lineWidth = Math.max(1, 1.8 * u)
    ctx.strokeStyle = alpha(ink, 0.5)
    ctx.beginPath()
    ctx.arc(ax, cy, d / 2 + 3 * u, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    drawAvatar(ctx, ax, cy, d * 0.86, st, g)
    const nx = ax + d / 2 + 16 * u
    const right = C.x + C.w - 16 * u - C.h * 0.62
    const nameSize = C.h * 0.27
    tc.font = fontString({ family: tpl.nameFont ?? 'sans', size: nameSize, weight: 800 })
    tc.letterSpacing = '0px'
    tc.textAlign = 'left'
    tc.textBaseline = 'middle'
    tc.fillStyle = ink
    const name = ellipsize(tc, st.channel || ' ', right - nx - nameSize * 1.4)
    const twoLine = Boolean(st.title)
    const ny = twoLine ? cy - C.h * 0.15 : cy
    tc.fillText(name, nx, ny)
    if (st.verified) drawVerified(ctx, nx + measure(tc, name) + 6 * u + nameSize * 0.45, ny, nameSize * 0.9)
    if (twoLine) {
      tc.font = fontString({ family: 'sans', size: C.h * 0.21, weight: 500 })
      tc.fillStyle = tpl.muted
      tc.fillText(ellipsize(tc, st.title, right - nx), nx, cy + C.h * 0.17)
    }
    // 右边一道竖线 + 书签
    const bx = C.x + C.w - 16 * u - C.h * 0.3
    ctx.save()
    ctx.fillStyle = alpha(ink, 0.18)
    ctx.fillRect(bx - C.h * 0.42, C.y + C.h * 0.22, Math.max(1, 1.5 * u), C.h * 0.56)
    ctx.strokeStyle = alpha(ink, 0.75)
    ctx.lineWidth = Math.max(1, 2 * u)
    ctx.lineJoin = 'round'
    const bw = C.h * 0.24
    const bh = C.h * 0.34
    ctx.beginPath()
    ctx.moveTo(bx - bw / 2, cy - bh / 2)
    ctx.lineTo(bx + bw / 2, cy - bh / 2)
    ctx.lineTo(bx + bw / 2, cy + bh / 2)
    ctx.lineTo(bx, cy + bh * 0.22)
    ctx.lineTo(bx - bw / 2, cy + bh / 2)
    ctx.closePath()
    ctx.stroke()
    ctx.restore()
    ctx.restore()
    return
  }
  const player = tpl.chan === 'player'
  let left = C.x + (tpl.chanFill ? 14 * u : 6 * u)
  let right = C.x + C.w - (tpl.chanFill ? 14 * u : 6 * u)
  if (player) {
    const s = C.h * 0.34
    drawSkip(ctx, left + s * 0.5, cy, s, -1, ink)
    drawSkip(ctx, right - s * 0.5, cy, s, 1, ink)
    ctx.fillStyle = alpha(ink, 0.25)
    ctx.fillRect(left + s * 1.4, C.y + C.h * 0.3, Math.max(1, 1.5 * u), C.h * 0.4)
    left += s * 2
    right -= s * 1.6
  }
  const d = C.h * 0.78
  const ax = left + d / 2
  drawAvatar(ctx, ax, cy, d, st, g)
  const nameSize = C.h * 0.29
  tc.font = fontString({ family: tpl.nameFont ?? 'sans', size: nameSize, weight: 800 })
  tc.letterSpacing = '0px'
  tc.textAlign = 'left'
  tc.textBaseline = 'middle'
  tc.fillStyle = ink
  const nx = ax + d / 2 + 12 * u
  const hasTitle = Boolean(st.title)
  const nameMax = hasTitle ? Math.max(40 * u, (right - nx) * 0.42) : right - nx
  const name = ellipsize(tc, st.channel || ' ', nameMax - (st.verified ? nameSize * 1.3 : 0))
  tc.fillText(name, nx, cy + u)
  let x = nx + measure(tc, name)
  if (st.verified) {
    drawVerified(ctx, x + 8 * u + nameSize * 0.45, cy, nameSize * 0.95)
    x += 8 * u + nameSize * 0.95
  }
  if (hasTitle) {
    const divX = x + 22 * u
    ctx.fillStyle = alpha(ink, 0.3)
    ctx.fillRect(divX, C.y + C.h * 0.27, Math.max(1, 2 * u), C.h * 0.46)
    const tx0 = divX + 20 * u
    const avail = right - tx0
    if (avail > 30 * u) {
      tc.font = fontString({ family: tpl.nameFont ?? 'sans', size: C.h * 0.28, weight: 700 })
      tc.fillStyle = ink
      const shown = ellipsize(tc, st.title, avail)
      const w = measure(tc, shown)
      tc.fillText(shown, tx0 + Math.max(0, (avail - w) / 2), cy + u)
    }
  }
  void t
  ctx.restore()
}

// ── 装饰 ─────────────────────────────────────────────────────────────

function drawDecos(ctx: Ctx, g: PcGeom, st: Style, t: number, an: Anim, layer: 'under' | 'front'): void {
  const tpl = st.tpl
  if (!st.decor || !tpl.deco.length) return
  const u = g.u
  const K = g.card
  const e = easeOutBack(an.seg(0.48, 0.88))
  if (e <= 0.001) return
  const amb = st.ambient
  const pop = (cx: number, cy: number, fn: () => void): void => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(e, e)
    ctx.translate(-cx, -cy)
    fn()
    ctx.restore()
  }
  for (const deco of tpl.deco) {
    if ((deco === 'inkHills') !== (layer === 'under')) continue
    switch (deco) {
      case 'inkHills':
        ctx.save()
        cardPath(ctx, g.body, tpl, g)
        ctx.clip()
        ctx.globalAlpha *= clamp01(e)
        drawInkHills(ctx, { x: g.body.x, y: g.body.y, w: g.body.w - 4 * u, h: g.body.h - 4 * u }, 230 * u)
        ctx.restore()
        break
      case 'sparkleTL': {
        const cx = K.x + 12 * u
        const cy = K.y + 10 * u
        pop(cx, cy, () => {
          const k = amb ? 1 + 0.1 * Math.sin(t * 3) : 1
          ctx.save()
          ctx.strokeStyle = alpha('#f0b43a', 0.85)
          ctx.lineWidth = 4 * u
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(K.x - 16 * u, K.y + 70 * u)
          ctx.quadraticCurveTo(K.x - 14 * u, K.y + 20 * u, cx - 18 * u, cy + 6 * u)
          ctx.stroke()
          ctx.translate(cx, cy)
          ctx.rotate(amb ? Math.sin(t * 1.4) * 0.08 : 0)
          const gr = ctx.createLinearGradient(-30 * u, -30 * u, 30 * u, 30 * u)
          gr.addColorStop(0, '#fff1a8')
          gr.addColorStop(1, '#f2a71b')
          ctx.fillStyle = gr
          ctx.shadowColor = 'rgba(240,170,30,0.5)'
          ctx.shadowBlur = 12 * u
          sparklePath(ctx, 0, 0, 30 * u * k, 0.2)
          ctx.fill()
          ctx.shadowBlur = 0
          ctx.fillStyle = 'rgba(255,255,255,0.85)'
          sparklePath(ctx, -5 * u, -6 * u, 7 * u, 0.25)
          ctx.fill()
          ctx.fillStyle = '#f6c34a'
          ctx.beginPath()
          ctx.arc(26 * u, -22 * u, 3.5 * u, 0, Math.PI * 2)
          ctx.arc(-28 * u, 30 * u, 2.6 * u, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        })
        break
      }
      case 'burstTL':
        pop(K.x, K.y, () => drawBurst(ctx, K.x + 2 * u, K.y + 2 * u, 46 * u, -Math.PI * 0.75, tpl.accent, amb ? 0.9 + 0.1 * Math.sin(t * 4) : 1))
        break
      case 'burstSub':
        if (g.sub) {
          const s = g.sub
          pop(s.x, s.y, () => drawBurst(ctx, s.x + 8 * u, s.y + 4 * u, 40 * u, -Math.PI * 0.78, '#f59e2b', amb ? 0.9 + 0.1 * Math.sin(t * 4 + 1) : 1))
        }
        break
      case 'planetTL': {
        const cx = K.x + 26 * u
        const cy = K.y + 24 * u
        pop(cx, cy, () => drawPlanet(ctx, cx, cy, 22 * u, '#c4aef7', '#8f74e6', t, amb))
        break
      }
      case 'leavesTL': {
        const x0 = K.x - 10 * u
        const y0 = K.y + 58 * u
        pop(K.x, K.y, () => {
          const sway = amb ? Math.sin(t * 1.5) * 0.05 : 0
          ctx.save()
          ctx.strokeStyle = '#5c8f3a'
          ctx.lineWidth = 3.5 * u
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(x0, y0)
          ctx.quadraticCurveTo(K.x + 16 * u, K.y + 10 * u, K.x + 72 * u, K.y - 12 * u)
          ctx.stroke()
          const leaves: Array<[number, number, number, number]> = [
            [0.18, 0.62, 46, -2.2],
            [0.36, 0.38, 50, -0.55],
            [0.52, 0.24, 44, -2.5],
            [0.72, 0.1, 48, -0.35],
            [0.9, -0.04, 40, -1.5]
          ]
          for (const [p, q, len, ang] of leaves) {
            const lx = lerp(x0, K.x + 72 * u, p)
            const ly = K.y + q * 90 * u - 10 * u
            drawLeaf(ctx, lx, ly, len * u, ang + sway * (p > 0.5 ? 1.4 : 1), tpl.id === 'e-leaf' ? '#7cb95a' : '#66b34a')
          }
          ctx.restore()
        })
        break
      }
      case 'reelTL':
        pop(K.x + 30 * u, K.y + 18 * u, () => drawFilmStrip(ctx, K.x + 36 * u, K.y + 14 * u, 132 * u, 30 * u, -0.62, '#1b140c', '#c9a14a'))
        break
      case 'clipTL':
        pop(K.x + 80 * u, K.y, () => drawPaperclip(ctx, K.x + 84 * u, K.y + 4 * u, 74 * u, 0.32))
        break
      case 'spiral': {
        ctx.save()
        ctx.globalAlpha *= clamp01(e)
        for (let y = K.y + 46 * u; y < K.y + K.h - 30 * u; y += 38 * u) drawSpiralRing(ctx, K.x + 4 * u, y, 26 * u)
        ctx.restore()
        break
      }
      case 'bamboo':
        pop(K.x, K.y, () => drawBamboo(ctx, K.x + 4 * u, K.y + 6 * u, 150 * u, t, amb))
        break
      case 'heartBR': {
        const f = g.frame
        const cx = f.x + f.w - 10 * u
        const cy = f.y + f.h - 8 * u
        pop(cx, cy, () => {
          const k = amb ? 1 + 0.07 * Math.max(0, Math.sin(t * 4.5)) : 1
          ctx.save()
          ctx.translate(cx, cy)
          ctx.rotate(0.2)
          ctx.scale(k, k)
          ctx.fillStyle = '#ffffff'
          heartPath(ctx, 0, 0, 66 * u)
          ctx.fill()
          const gr = ctx.createLinearGradient(-20 * u, -24 * u, 20 * u, 24 * u)
          gr.addColorStop(0, '#ffb3cf')
          gr.addColorStop(1, '#f2508a')
          ctx.fillStyle = gr
          heartPath(ctx, 0, 0, 54 * u)
          ctx.fill()
          ctx.fillStyle = 'rgba(255,255,255,0.7)'
          ctx.beginPath()
          ctx.ellipse(-11 * u, -9 * u, 6 * u, 4 * u, -0.6, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        })
        break
      }
      case 'starTL': {
        const cx = K.x + 20 * u
        const cy = K.y + 16 * u
        pop(cx, cy, () => {
          ctx.save()
          ctx.translate(cx, cy)
          ctx.rotate(-0.2 + (amb ? Math.sin(t * 1.6) * 0.07 : 0))
          ctx.fillStyle = '#ffd23f'
          ctx.strokeStyle = '#f59e0b'
          ctx.lineWidth = 3.5 * u
          ctx.lineJoin = 'round'
          starPath(ctx, 0, 0, 5, 36 * u, 17 * u)
          ctx.fill()
          ctx.stroke()
          ctx.fillStyle = 'rgba(255,255,255,0.7)'
          ctx.beginPath()
          ctx.ellipse(-8 * u, -10 * u, 6 * u, 3.5 * u, -0.5, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        })
        break
      }
      case 'planeTL': {
        const px = K.x + 70 * u
        const py = K.y + 22 * u + (amb ? Math.sin(t * 2) * 3 * u : 0)
        pop(px, py, () => {
          ctx.save()
          ctx.setLineDash([6 * u, 6 * u])
          ctx.strokeStyle = alpha(tpl.accent, 0.6)
          ctx.lineWidth = 2.2 * u
          ctx.beginPath()
          ctx.moveTo(K.x - 6 * u, K.y + 76 * u)
          ctx.quadraticCurveTo(K.x + 18 * u, K.y + 28 * u, px - 26 * u, py + 6 * u)
          ctx.stroke()
          ctx.restore()
          drawPlane(ctx, px, py, 58 * u, -0.38, '#ffffff', tpl.accent)
        })
        break
      }
      case 'coffeeTL':
        pop(K.x + 44 * u, K.y + 22 * u, () => drawCoffee(ctx, K.x + 44 * u, K.y + 20 * u, 64 * u, t, amb))
        break
      case 'gamepadTL':
        pop(K.x + 54 * u, K.y + 28 * u, () => drawGamepad(ctx, K.x + 54 * u, K.y + 28 * u, 88 * u, tpl.accent, t, amb))
        break
      case 'clapperTL':
        pop(K.x + 50 * u, K.y + 28 * u, () => {
          ctx.save()
          ctx.shadowColor = 'rgba(0,0,0,0.5)'
          ctx.shadowBlur = 8 * u
          drawClapper(ctx, K.x + 50 * u, K.y + 34 * u, 82 * u, -0.2, '#f1ece3', '#1d1c1b')
          ctx.restore()
        })
        break
      case 'neonStripes': {
        // 右下角一道斜灯条
        ctx.save()
        ctx.globalAlpha *= clamp01(e)
        const h = 10 * u
        stripes(ctx, K.x + K.w - 120 * u, K.y + K.h - 7 * u - h, h, 3, 26 * u, 8 * u, tpl.border2 ?? tpl.accent, 12 * u)
        ctx.restore()
        break
      }
      default:
        break
    }
  }
}

// ── 入口 ─────────────────────────────────────────────────────────────

export function paintPcWindow(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  frameSec = 0,
  duration = 5
): void {
  dest.save()
  dest.globalCompositeOperation = 'source-over'
  dest.filter = 'none'
  dest.globalAlpha = 1
  try {
    const st = styleOf(values)
    // 效果面板缩略图：几路演示素材都没有片段 id → 演示（字幕用示例字、跳过开场动画停在成形的样子）
    const thumb = sources.length > 0 && !sources.some((s) => s.clipId)
    const t = thumb ? 2 + (time % 3) : Math.max(0, time)
    const g = pcWindowGeom(width, height, st.tpl, {
      aspect: pcAspectOf(st.aspect, width, height),
      scale: st.scale,
      offsetY: st.offsetY,
      chrome: st.chrome,
      showSub: st.subtitles,
      showChan: st.showChan
    })
    const ordered = [...sources].sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
    const pics = thumb ? ordered.slice(0, 1) : ordered
    paintBackdrop(dest, g, st, pics)
    const an = animAt(t, thumb ? 99 : duration, frameSec, thumb ? { ...st, enter: 'none' } : st, g.S)
    if (an.alpha <= 0.002) return
    const plan = decodePcWindowPlan(values.plan)
    const cx = g.card.x + g.card.w / 2
    const cy = g.card.y + g.card.h / 2
    dest.save()
    dest.globalAlpha = an.alpha
    if (an.scale !== 1 || an.dy) {
      dest.translate(cx, cy + an.dy)
      dest.scale(an.scale, an.scale)
      dest.translate(-cx, -cy)
    }
    const chrome = chromeOf(g, st)
    if (chrome) dest.drawImage(chrome.canvas, chrome.x, chrome.y)
    else drawChrome(dest, g, st)
    drawDecos(dest, g, st, t, an, 'under')
    drawContent(dest, g, st, pics, t, an)
    drawBar(dest, g, st, t, an)
    drawSubRow(dest, g, st, plan, t, an, thumb)
    drawChanRow(dest, g, st, t, an)
    drawDecos(dest, g, st, t, an, 'front')
    dest.restore()
  } finally {
    dest.restore()
  }
}
