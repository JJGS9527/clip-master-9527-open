/**
 * 多层版式「霓虹海报九色」系列（风格 37–45）的共用工具：
 * 参考图是一组黑底 + 单色荧光的夜店海报（窄粗大字撑满色块、色块里反白黑字、满屏小号信息字），九张海报九个颜色。
 * 这里只放九个风格共用的东西：配色、撑满字块、小号信息字、字幕 / 素材 / 重点词的时间整理、按脸取景。
 * 每个风格自己一个文件（fxEb3Nord*.ts），版式和动效各不相同。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩）。
 */

import { numParam as wnum, strParam as wstr, boolParam, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { clamp, clamp01, faceRect, pictOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

export type NordTools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

/** 九色：参考图里九张海报的主色（底都是近黑 #0b0b0c） */
export const NORD = {
  black: '#0b0b0c',
  lime: '#b6f21f',
  pink: '#ff2e86',
  amber: '#ffb000',
  cyan: '#38c6f4',
  yellow: '#ffe600',
  red: '#ff2a1f',
  orange: '#ff7a00',
  purple: '#9b63ff',
  teal: '#14b8a6'
} as const

export const lerp = (a: number, b: number, u: number): number => a + (b - a) * u
export const smooth = (u: number): number => {
  const x = clamp01(u)
  return x * x * (3 - 2 * x)
}
export const outCubic = (u: number): number => 1 - (1 - clamp01(u)) ** 3
/** 回弹 0 → 1（过冲 c） */
export function backOut(u: number, c = 1.7): number {
  if (u <= 0) return 0
  if (u >= 1) return 1
  return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2
}
/** 弹簧停住：0 → 1，过冲后来回衰减几次 */
export function spring(u: number, bounce = 0.12, freq = 2.2): number {
  if (u <= 0) return 0
  if (u >= 1.6) return 1
  const k = clamp01(u / 0.55)
  const base = 1 - (1 - k) ** 3
  const tail = u > 0.55 ? Math.sin((u - 0.55) * Math.PI * freq) * bounce * Math.exp(-(u - 0.55) * 5) : 0
  return base + tail
}
export const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
export const isCjk = (s: string): boolean => /[\u3400-\u9fff]/.test(s)

// ── 字 ──────────────────────────────────────────────────────────────

/**
 * 撑满字块：一行字横竖分开缩放，正好塞满 box（海报那种窄粗大字撑满色块）。
 * squeeze 限制横向最多拉宽多少倍（免得两个字被拉成一条），maxSqueeze 限制最多压窄到多少。
 */
export function fillText(ctx: Ctx, text: string, b: Box, color: string, o: { font?: string; maxStretch?: number; minSqueeze?: number; align?: 'left' | 'center' | 'right' } = {}): void {
  if (!text || b.w < 3 || b.h < 3) return
  const font = o.font ?? (isCjk(text) ? 'heavy' : 'anton')
  const F = 100
  ctx.save()
  ctx.font = effectFont(font, F)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  const m = ctx.measureText(text)
  const asc = m.actualBoundingBoxAscent || F * 0.78
  const desc = m.actualBoundingBoxDescent || F * 0.1
  const left = m.actualBoundingBoxLeft || 0
  const inkW = (m.actualBoundingBoxRight || m.width) + left
  let ky = b.h / Math.max(1, asc + desc)
  let kx = b.w / Math.max(1, inkW)
  const maxS = o.maxStretch ?? 1.6
  const minS = o.minSqueeze ?? 0.45
  kx = clamp(kx, ky * minS, ky * maxS)
  // 字太多、压到最窄也放不下：整体缩小（竖向居中），不出框
  if (inkW * kx > b.w) {
    kx = b.w / Math.max(1, inkW)
    ky = Math.min(ky, kx / minS)
  }
  const dy = (b.h - (asc + desc) * ky) / 2
  const w = inkW * kx
  const align = o.align ?? 'center'
  const x0 = align === 'left' ? b.x : align === 'right' ? b.x + b.w - w : b.x + (b.w - w) / 2
  ctx.translate(x0 + left * kx, b.y + dy + asc * ky)
  ctx.scale(kx, ky)
  ctx.fillStyle = color
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

/** 一行字等比缩进 box（不拉伸），返回实际宽度 */
export function fitText(ctx: Ctx, text: string, b: Box, color: string, font?: string, align: 'left' | 'center' | 'right' = 'center'): number {
  if (!text || b.w < 3 || b.h < 3) return 0
  const f = font ?? (isCjk(text) ? 'heavy' : 'anton')
  const F = 100
  ctx.save()
  ctx.font = effectFont(f, F)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  const m = ctx.measureText(text)
  const asc = m.actualBoundingBoxAscent || F * 0.78
  const desc = m.actualBoundingBoxDescent || F * 0.1
  const k = Math.min(b.w / Math.max(1, m.width), b.h / Math.max(1, asc + desc))
  const w = m.width * k
  const x0 = align === 'left' ? b.x : align === 'right' ? b.x + b.w - w : b.x + (b.w - w) / 2
  ctx.translate(x0, b.y + b.h / 2 + ((asc - desc) / 2) * k)
  ctx.scale(k, k)
  ctx.fillStyle = color
  ctx.fillText(text, 0, 0)
  ctx.restore()
  return w
}

/** 中文按字、英文按词，把一句话尽量均匀地折成 n 行 */
export function splitLines(text: string, n: number): string[] {
  const t = text.trim()
  if (n <= 1 || !t) return [t]
  if (isCjk(t)) {
    const cs = Array.from(t.replace(/\s+/g, ''))
    const per = Math.ceil(cs.length / n)
    const out: string[] = []
    for (let i = 0; i < cs.length; i += per) out.push(cs.slice(i, i + per).join(''))
    return out
  }
  const ws = t.split(/\s+/)
  const per = Math.ceil(ws.length / n)
  const out: string[] = []
  for (let i = 0; i < ws.length; i += per) out.push(ws.slice(i, i + per).join(' '))
  return out
}

/** 一句话按长度定几行（撑满字块用）：中文 ≤ per 字一行 */
export function autoLines(text: string, per = 7, max = 3): string[] {
  const n = isCjk(text) ? Array.from(text.replace(/\s+/g, '')).length : Math.ceil(text.length / 2.2)
  return splitLines(text, clamp(Math.ceil(n / per), 1, max))
}

/** 满屏小号信息字：几行等宽小字（日期 / 地点 / 名字），seed 决定内容组合 */
const INFO_A = ['DJ SET', 'LIVE', 'ALL NIGHT LONG', 'OPEN AIR', 'B2B', 'CLOSING', 'WARM UP', 'EXTENDED']
const INFO_B = ['MAIN FLOOR', 'GARDEN', 'ROOFTOP', 'BASEMENT', 'TERRACE', 'BOX', 'HALL 2']
export function infoText(ctx: Ctx, b: Box, color: string, seed: number, lines = 2, extra = ''): void {
  if (b.w < 10 || b.h < 4) return
  const lh = b.h / lines
  for (let i = 0; i < lines; i += 1) {
    const d = 1 + Math.floor(hash(seed + i) * 28)
    const mo = 1 + Math.floor(hash(seed * 3 + i) * 12)
    const s =
      i === 0 && extra
        ? extra
        : `${String(d).padStart(2, '0')}.${String(mo).padStart(2, '0')}.26 · ${INFO_A[Math.floor(hash(seed + i * 7) * INFO_A.length)]} · ${INFO_B[Math.floor(hash(seed + i * 11) * INFO_B.length)]}`
    ctx.save()
    ctx.font = effectFont('anton', lh * 0.82)
    ctx.fillStyle = color
    ctx.textBaseline = 'top'
    ctx.textAlign = 'left'
    const w = ctx.measureText(s).width
    if (w > b.w) {
      ctx.translate(b.x, b.y + i * lh)
      ctx.scale(b.w / w, 1)
      ctx.fillText(s, 0, 0)
    } else ctx.fillText(s, b.x, b.y + i * lh)
    ctx.restore()
  }
}

/** 一道「日期标签」：色块里一个小号黑字（参考图里每个名字上面的小白条） */
export function tag(ctx: Ctx, x: number, y: number, h: number, text: string, bg: string, fg: string): number {
  ctx.save()
  ctx.font = effectFont('anton', h * 0.8)
  const w = ctx.measureText(text).width + h * 0.5
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = fg
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(text, x + h * 0.25, y + h * 0.54)
  ctx.restore()
  return w
}

// ── 时间：字幕 / 素材 / 重点词 ──────────────────────────────────────

const subMemo = new Map<string, { text: string; at: number }>()

/** 当前字幕（** 标记保留）；句子之间空档不到 gap 秒时留着上一句。返回 at = 这句已经出现了几秒 */
export function subOf(v: MotionValues, item: FxItem, t: number, gap = 3): { text: string; at: number; plain: string } {
  let text = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  let at = Math.max(0, wnum(v, '__subT', 0))
  const mk = `${item.clipId ?? '?'}|${item.id}`
  const memo = subMemo.get(mk)
  if (text) {
    if (subMemo.size > 64) subMemo.clear()
    subMemo.set(mk, { text, at: t })
  } else if (memo && t >= memo.at && t - memo.at < gap) {
    text = memo.text
    at = 10
  }
  return { text, at, plain: text.replace(/\*\*/g, '') }
}

/** 字幕里 ** 包住的重点字 */
export function marks(text: string): Array<{ c: string; hi: boolean }> {
  const out: Array<{ c: string; hi: boolean }> = []
  let hi = false
  for (const part of text.split('**')) {
    for (const c of Array.from(part)) out.push({ c, hi })
    hi = !hi
  }
  return out
}

export type Span = { a: number; b: number; k: number; pict: Pict | null }

/** 素材时间段：每张素材从 __materialAt 的起点停到 hold 秒或下一张开始 */
export function matSpans(v: MotionValues, tools: NordTools, hold: number): Span[] {
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const ms = at.map((a, k) => ({ a, k })).filter((m) => Number.isFinite(m.a)).sort((x, y) => x.a - y.a)
  return ms.map((m, i) => ({
    a: m.a,
    b: Math.min(m.a + hold, ms[i + 1]?.a ?? Infinity),
    k: m.k,
    pict: keptPict(wstr(v, m.k ? `img${m.k + 1}` : 'img', ''), tools)
  }))
}

/**
 * 素材画面：视频素材只在它自己的片段播放时才拿得到画面（片段刚开始的几帧、结束后的退场动画里拿不到）。
 * 拿得到时拷一份留着，拿不到时用留着的最后一帧，免得退场 / 入场那几帧变成空框。
 */
const keep = new Map<string, { c: HTMLCanvasElement; p: Pict }>()
function keptPict(path: string, tools: NordTools): Pict | null {
  if (!path) return null
  const live = pictOf(tools.image(path) ?? null)
  if (typeof document === 'undefined') return live
  if (live) {
    const k = Math.min(1, 960 / Math.max(live.iw, live.ih))
    const w = Math.max(1, Math.round(live.iw * k))
    const h = Math.max(1, Math.round(live.ih * k))
    let e = keep.get(path)
    if (!e) {
      if (keep.size > 24) keep.clear()
      e = { c: document.createElement('canvas'), p: { img: live.img, iw: w, ih: h } }
      keep.set(path, e)
    }
    if (e.c.width !== w || e.c.height !== h) {
      e.c.width = w
      e.c.height = h
    }
    const g = e.c.getContext('2d')
    if (g) {
      g.clearRect(0, 0, w, h)
      g.drawImage(live.img, 0, 0, w, h)
      e.p = { img: e.c, iw: w, ih: h }
    }
    return e.p
  }
  return keep.get(path)?.p ?? null
}

export type Word = { a: number; b: number; text: string }

/** 重点词：「秒 文字」用 | 分隔，停 hold 秒或到下一个 */
export function wordSpans(v: MotionValues, hold: number): Word[] {
  const out: Word[] = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) out.push({ a: parseFloat(m[1]), b: 0, text: m[2].trim() })
  }
  out.sort((x, y) => x.a - y.a)
  out.forEach((w, i) => (w.b = Math.min(w.a + hold, out[i + 1]?.a ?? Infinity)))
  return out
}

export const activeAt = <T extends { a: number; b: number }>(list: T[], t: number): T | undefined => list.find((s) => t >= s.a - 1e-6 && t < s.b)

// ── 画面 ────────────────────────────────────────────────────────────

/** 按脸取景把主画面画进 r（铺满，脸在 r 宽的中间、高的 faceY 处） */
export function drawFace(g: Ctx, snap: HTMLCanvasElement, item: FxItem, box: Box, r: Box, faceY = 0.4, faceK = 0.3): void {
  const face = faceRect(item, box, null)
  const s = Math.max(r.w / box.w, r.h / box.h, (r.h * faceK) / Math.max(1, face.h))
  let dx = r.x + r.w / 2 - (face.x + face.w / 2) * s
  let dy = r.y + r.h * faceY - (face.y + face.h / 2) * s
  dx = clamp(dx, r.x + r.w - (box.x + box.w) * s, r.x - box.x * s)
  dy = clamp(dy, r.y + r.h - (box.y + box.h) * s, r.y - box.y * s)
  g.save()
  g.transform(s, 0, 0, s, dx, dy)
  g.drawImage(snap, 0, 0)
  g.restore()
}

/** drawFace 画进 r 之后，脸在画面上的实际位置（排字避开脸用） */
export function faceIn(item: FxItem, box: Box, r: Box, faceY = 0.4, faceK = 0.3): Box {
  const face = faceRect(item, box, null)
  const s = Math.max(r.w / box.w, r.h / box.h, (r.h * faceK) / Math.max(1, face.h))
  let dx = r.x + r.w / 2 - (face.x + face.w / 2) * s
  let dy = r.y + r.h * faceY - (face.y + face.h / 2) * s
  dx = clamp(dx, r.x + r.w - (box.x + box.w) * s, r.x - box.x * s)
  dy = clamp(dy, r.y + r.h - (box.y + box.h) * s, r.y - box.y * s)
  return { x: face.x * s + dx, y: face.y * s + dy, w: face.w * s, h: face.h * s }
}

/** 素材铺满 r */
export function drawCover(g: Ctx, p: Pict, r: Box, fx = 0.5, fy = 0.5): void {
  const s = Math.max(r.w / p.iw, r.h / p.ih)
  g.drawImage(p.img, r.x + (r.w - p.iw * s) * fx, r.y + (r.h - p.ih * s) * fy, p.iw * s, p.ih * s)
}

/** 离屏画布（每个风格按 key 复用一张） */
const scratch = new Map<string, HTMLCanvasElement>()
export function canvasOf(key: string, w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  let c = scratch.get(key)
  if (!c) {
    c = document.createElement('canvas')
    scratch.set(key, c)
  }
  const W = Math.max(1, Math.round(w))
  const H = Math.max(1, Math.round(h))
  if (c.width !== W || c.height !== H) {
    c.width = W
    c.height = H
  }
  return c
}

/** 把画面变成单色（黑 → 底色、亮 → color），整张海报一个颜色时用 */
export function monoTint(g: Ctx, r: Box, color: string, dark = NORD.black, k = 1): void {
  if (k <= 0) return
  g.save()
  g.globalAlpha = k
  g.globalCompositeOperation = 'saturation'
  g.fillStyle = '#000'
  g.fillRect(r.x, r.y, r.w, r.h)
  g.globalCompositeOperation = 'multiply'
  g.fillStyle = color
  g.fillRect(r.x, r.y, r.w, r.h)
  g.globalCompositeOperation = 'lighten'
  g.fillStyle = dark
  g.fillRect(r.x, r.y, r.w, r.h)
  g.restore()
}

/** 共用参数读法 */
export const hold3 = (v: MotionValues): number => clamp(wnum(v, 'hold', 3), 0.5, 30)
export const inSecOf = (v: MotionValues): number => clamp(wnum(v, 'inSec', 0.8), 0.1, 4)
export const faceYOf = (v: MotionValues): number => clamp(wnum(v, 'faceY', 0.4), 0.1, 0.8)
