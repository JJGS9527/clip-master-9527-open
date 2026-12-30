/**
 * 网感分类共用工具（fxWanggan / fxWgOpen / fxWgPackA / fxWgPackB 四个文件）：
 * 参数构造、缓动、逐字排版、自动缩字号、素材卡、人脸框 / 人像取景、字在人后、背景花纹。
 *
 * 原来四个文件各抄一份，逐字排版还带着同一个错：字按「左对齐」画在字宽中点上，
 * 宽窄字母相邻时一边挤一边空（"reco mmendati ons"、"jo in"）。这里统一按实测字宽排，
 * 字号放不下就缩（大字不再出画），人像窗口按人脸取景、排版按人脸避让。
 */

import { fontString } from './fontKit'
import { numParam, type MotionParamDef, type MotionValues } from './motionParams'
import { looksMatted, rrPath } from './fxZen'
import { contentRect, drawHostCrop, solveHostCrop } from './hostFraming'

export type Ctx = CanvasRenderingContext2D
export type Box = { x: number; y: number; w: number; h: number }
export type FxItem = {
  id: string
  params?: MotionValues
  progress?: number
  time?: number
  duration?: number
  clipId?: string
  targetAssetId?: string
  frameSec?: number
  /** 作用目标片段的人脸框（源画面 0..1，见 AppliedEffect.face） */
  face?: Box
}
export type WgEffectDef = { id: string; name: string; category: 'wanggan'; durationFrames: number; params: MotionParamDef[] }

// ── 参数构造 ──────────────────────────────────────────────────────────

type Group = MotionParamDef['group']
export const R = (key: string, label: string, group: Group, min: number, max: number, step: number, def: number, unit?: string): MotionParamDef => ({
  key,
  label,
  type: 'range',
  group,
  min,
  max,
  step,
  default: def,
  ...(unit ? { unit } : {})
})
export const C = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
export const T = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'text', group: 'text', default: def })
export const B = (key: string, label: string, group: Group, def: boolean): MotionParamDef => ({ key, label, type: 'toggle', group, default: def })
export const Sel = (key: string, label: string, group: Group, def: string, options: Array<[string, string]>): MotionParamDef => ({
  key,
  label,
  type: 'select',
  group,
  default: def,
  options: options.map(([value, name]) => ({ value, label: name }))
})
export const I = (key: string, label: string): MotionParamDef => ({ key, label, type: 'image', group: 'image', default: '' })
export const sec = (def: MotionParamDef): MotionParamDef => ({ ...def, unit: '秒' })

/** 人像窗口取景微调（窗口按人脸自动取景，这三个只在自动取景不合适时拧） */
export const FRAMING: MotionParamDef[] = [
  R('zoom', '人像推近', 'transform', 0.5, 3, 0.01, 1),
  R('panX', '人像取景·左右微调', 'transform', -0.5, 0.5, 0.005, 0),
  R('panY', '人像取景·上下微调', 'transform', -0.5, 0.5, 0.005, 0)
]
export function framingOf(v: MotionValues): { zoom: number; panX: number; panY: number } {
  return { zoom: numParam(v, 'zoom', 1), panX: numParam(v, 'panX', 0), panY: numParam(v, 'panY', 0) }
}

// ── 数学 / 时间 ───────────────────────────────────────────────────────

export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
export const clamp01 = (v: number): number => clamp(v, 0, 1)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3
export function easeOutBack(t: number): number {
  const c1 = 1.70158
  const p = clamp01(t) - 1
  return 1 + (c1 + 1) * p * p * p + c1 * p * p
}
export function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
/** 弹出系数：delay 秒后用 dur 秒 easeOutBack 弹到 1（之前 0） */
export const popIn = (t: number, delay: number, dur: number): number => (t <= delay ? 0 : easeOutBack((t - delay) / Math.max(0.01, dur)))

/** S = 短边，k = 按 1080 短边折算的像素系数，land = 横屏 */
export type Frame = { W: number; H: number; S: number; k: number; land: boolean }
export function frameOf(work: HTMLCanvasElement): Frame {
  const W = work.width
  const H = work.height
  const S = Math.min(W, H)
  return { W, H, S, k: S / 1080, land: W > H * 1.05 }
}

/** 效果条内秒数：帧中点取样（第一帧不是入场的起点，见 AppliedEffect.frameSec 注释） */
export function timeOf(item: FxItem): number {
  return Math.max(0, (item.time ?? 0) + (item.frameSec ?? 0) / 2)
}

export const listOf = (raw: string): string[] =>
  raw
    .split(/\s*(?:\||\n|、|，|,|；|;)\s*/)
    .map((s) => s.trim())
    .filter(Boolean)

// ── 文字 ──────────────────────────────────────────────────────────────

export type Ch = { ch: string; accent: boolean }

/** 「**重点**」标记 → 逐字（带强调标记） */
export function markup(text: string): Ch[] {
  const out: Ch[] = []
  let accent = false
  for (let i = 0; i < text.length;) {
    if (text.startsWith('**', i)) {
      accent = !accent
      i += 2
      continue
    }
    const ch = String.fromCodePoint(text.codePointAt(i) ?? 32)
    out.push({ ch, accent })
    i += ch.length
  }
  return out
}

/** 普通文字（不解析 **） */
export const plain = (text: string): Ch[] => Array.from(text).map((ch) => ({ ch, accent: false }))

export type FontOpt = { family?: string; weight?: number; italic?: boolean }

export type RunDraw = FontOpt & {
  fill: string
  accent?: string
  stroke?: string
  strokeW?: number
  /** 逐字可见度：reveal×字数 = 已出现的字数（带小数 = 最后那个字的弹出进度） */
  reveal?: number
  /** 每个字的附加缩放（弹出用） */
  pop?: (i: number, n: number) => number
  /** 字距倍数：1 = 字挨字，>1 每两个字之间多空 (spacing-1)×平均字宽 */
  spacing?: number
}

export function setFont(ctx: Ctx, size: number, o?: FontOpt): void {
  ctx.font = fontString({ family: o?.family ?? 'sans', size, weight: o?.weight ?? 900 })
}

function layoutRun(ctx: Ctx, chars: Ch[], size: number, o?: FontOpt & { spacing?: number }): { ws: number[]; gap: number; total: number } {
  setFont(ctx, size, o)
  const ws = chars.map((c) => ctx.measureText(c.ch).width)
  const sum = ws.reduce((a, b) => a + b, 0)
  const n = chars.length
  const gap = n > 1 ? ((o?.spacing ?? 1) - 1) * (sum / n) : 0
  return { ws, gap, total: sum + gap * Math.max(0, n - 1) }
}

/** 一行字的实测总宽 */
export function runWidth(ctx: Ctx, chars: Ch[], size: number, o?: FontOpt & { spacing?: number }): number {
  return chars.length ? layoutRun(ctx, chars, size, o).total : 0
}

/** 字号缩到整行放得进 maxW（只缩不放） */
export function fitSize(ctx: Ctx, chars: Ch[], size: number, maxW: number, o?: FontOpt & { spacing?: number }): number {
  if (!chars.length || maxW <= 0) return size
  const w = runWidth(ctx, chars, size, o)
  return w > maxW ? Math.max(1, (size * maxW) / w) : size
}

/** 多行共用一个字号：每行都放得进 maxW */
export function fitLines(ctx: Ctx, lines: Ch[][], size: number, maxW: number, o?: FontOpt & { spacing?: number }): number {
  return lines.reduce((s, line) => Math.min(s, fitSize(ctx, line, size, maxW, o)), size)
}

/**
 * 一行字（带 **强调**）：按实测字宽逐字排，每个字绕自己的中心缩放（弹出）。
 * y 是垂直中线；返回整行宽度。
 */
export function drawRun(ctx: Ctx, chars: Ch[], x: number, y: number, size: number, align: 'left' | 'center' | 'right', o: RunDraw): number {
  if (!chars.length || size < 1) return 0
  const { ws, gap, total } = layoutRun(ctx, chars, size, o)
  const n = chars.length
  const shown = o.reveal === undefined ? n : clamp01(o.reveal) * n
  const strokeW = o.strokeW ?? 0
  let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  for (let i = 0; i < n; i += 1) {
    const c = chars[i]
    const vis = shown - i
    const scale = vis > 0 ? Math.min(1, vis) * (o.pop ? o.pop(i, n) : 1) : 0
    if (scale > 0.03 && c.ch.trim()) {
      ctx.save()
      ctx.translate(cursor + ws[i] / 2, y)
      if (o.italic) ctx.transform(1, 0, -0.22, 1, 0, 0)
      ctx.scale(scale, scale)
      if (strokeW > 0) {
        ctx.strokeStyle = o.stroke ?? '#111111'
        ctx.lineWidth = strokeW * 2
        ctx.strokeText(c.ch, 0, 0)
      }
      ctx.fillStyle = c.accent ? (o.accent ?? o.fill) : o.fill
      ctx.fillText(c.ch, 0, 0)
      ctx.restore()
    }
    cursor += ws[i] + gap
  }
  return total
}

/** 小字标签：普通文字，放不下 maxW 就缩字号 */
export function label(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  o: FontOpt & { align?: 'left' | 'center' | 'right'; maxW?: number; spacing?: number; stroke?: string; strokeW?: number; reveal?: number } = {}
): number {
  const chars = plain(text.trim())
  if (!chars.length) return 0
  const s = o.maxW ? fitSize(ctx, chars, size, o.maxW, o) : size
  return drawRun(ctx, chars, x, y, s, o.align ?? 'center', { ...o, fill: color })
}

const CJK = '\\u2E80-\\u9FFF\\uF900-\\uFAFF\\uFF00-\\uFFEF\\u3000-\\u303F'
const TOKENS = new RegExp(`[${CJK}]|[^\\s${CJK}]+|\\s+`, 'g')

/**
 * 折行：英文按词、中文按字；maxLines 行放不下就缩字号（最小 minSize），单个长词再按行宽缩。
 * 返回各行文字和共用字号。
 */
export function wrapText(
  ctx: Ctx,
  text: string,
  size: number,
  maxW: number,
  maxLines: number,
  minSize: number,
  o?: FontOpt & { spacing?: number }
): { lines: string[]; size: number } {
  const tokens = text.trim().match(TOKENS) ?? []
  const wrapAt = (s: number, w: number): string[] => {
    const lines: string[] = []
    let cur = ''
    for (const tok of tokens) {
      if (cur.trim() && runWidth(ctx, plain((cur + tok).trim()), s, o) > w) {
        lines.push(cur.trim())
        cur = tok.trimStart()
      } else cur += tok
    }
    if (cur.trim()) lines.push(cur.trim())
    return lines
  }
  let s = size
  for (; ;) {
    let lines = wrapAt(s, maxW)
    if (lines.length <= maxLines || s <= minSize + 0.01) {
      // 均衡折行：行数不变的前提下把折行宽度收到最窄，末行不会只剩一个词
      if (lines.length > 1) {
        let lo = maxW * 0.4
        let hi = maxW
        for (let i = 0; i < 7; i += 1) {
          const mid = (lo + hi) / 2
          if (wrapAt(s, mid).length > lines.length) lo = mid
          else hi = mid
        }
        lines = wrapAt(s, hi)
      }
      return { lines, size: fitLines(ctx, lines.map(plain), s, maxW, o) }
    }
    s = Math.max(minSize, s * 0.9)
  }
}

/** 胶囊标签（实测字宽，放不下 maxW 就缩字）：中心 (cx,cy)；outline = 只描边。返回胶囊宽高 */
export function capsule(
  ctx: Ctx,
  text: string,
  cx: number,
  cy: number,
  size: number,
  bg: string,
  fg: string,
  o: FontOpt & { maxW?: number; padX?: number; outline?: boolean; measure?: boolean; italic?: boolean } = {}
): { w: number; h: number } {
  const chars = plain(text.trim())
  if (!chars.length) return { w: 0, h: 0 }
  const padX = (o.padX ?? 0.8) * size
  const s = o.maxW ? fitSize(ctx, chars, size, o.maxW - padX * 2, o) : size
  const w = runWidth(ctx, chars, s, o) + padX * 2
  const h = s * 1.75
  if (o.measure) return { w, h }
  const path = rrPath(cx - w / 2, cy - h / 2, w, h, h / 2)
  if (o.outline) {
    ctx.strokeStyle = bg
    ctx.lineWidth = Math.max(1, s * 0.08)
    ctx.stroke(path)
  } else {
    ctx.fillStyle = bg
    ctx.fill(path)
  }
  drawRun(ctx, chars, cx, cy, s, 'center', { ...o, fill: fg })
  return { w, h }
}

/** 沿弧排字：圆心 (cx,cy)、半径 r，以 angle0 为中心按实测字宽铺开，每字转到切线方向 */
export function drawArc(ctx: Ctx, chars: Ch[], cx: number, cy: number, r: number, angle0: number, size: number, o: RunDraw): void {
  const n = chars.length
  if (!n || r <= 0) return
  const { ws, gap, total } = layoutRun(ctx, chars, size, o)
  const shown = o.reveal === undefined ? n : clamp01(o.reveal) * n
  const strokeW = o.strokeW ?? 0
  let along = -total / 2
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  for (let i = 0; i < n; i += 1) {
    const mid = along + ws[i] / 2
    along += ws[i] + gap
    const vis = shown - i
    const c = chars[i]
    const scale = vis > 0 ? Math.min(1, vis) * (o.pop ? o.pop(i, n) : 1) : 0
    if (scale <= 0.03 || !c.ch.trim()) continue
    const angle = angle0 + mid / r
    ctx.save()
    ctx.translate(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r)
    ctx.rotate(angle + Math.PI / 2)
    ctx.scale(scale, scale)
    if (strokeW > 0) {
      ctx.strokeStyle = o.stroke ?? '#111111'
      ctx.lineWidth = strokeW * 2
      ctx.strokeText(c.ch, 0, 0)
    }
    ctx.fillStyle = c.accent ? (o.accent ?? o.fill) : o.fill
    ctx.fillText(c.ch, 0, 0)
    ctx.restore()
  }
}

const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'
export function emoji(ctx: Ctx, ch: string, cx: number, cy: number, size: number, rot = 0): void {
  if (!ch.trim() || size < 2) return
  ctx.save()
  ctx.translate(cx, cy)
  if (rot) ctx.rotate(rot)
  ctx.font = `${Math.round(size)}px ${EMOJI_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillText(ch, 0, size * 0.06)
  ctx.restore()
}

// ── 图 / 素材卡 ───────────────────────────────────────────────────────

/** whole：整张都要看得见（MG 演示：裁掉一截字就看不懂），干净零件库的 coverPict 按它改成完整放进框、空出来的地方垫一层模糊的同图 */
export type Pict = { img: CanvasImageSource; iw: number; ih: number; whole?: boolean }

function dimsOf(img: CanvasImageSource): [number, number] {
  const o = img as unknown as Record<string, unknown>
  const pick = (...keys: string[]): number => {
    for (const key of keys) {
      const x = o[key]
      if (typeof x === 'number' && x > 0) return x
    }
    return 0
  }
  return [pick('naturalWidth', 'videoWidth', 'displayWidth', 'width'), pick('naturalHeight', 'videoHeight', 'displayHeight', 'height')]
}

export function pictOf(src: CanvasImageSource | null | undefined): Pict | null {
  if (!src) return null
  const [iw, ih] = dimsOf(src)
  return iw > 0 && ih > 0 ? { img: src, iw, ih } : null
}

/** cover 填充进 (x,y,w,h)；fx / fy = 取景中心（源图 0..1） */
export function cover(ctx: Ctx, pict: Pict, x: number, y: number, w: number, h: number, fx = 0.5, fy = 0.5): void {
  if (w <= 0 || h <= 0) return
  const s = Math.max(w / pict.iw, h / pict.ih)
  const sw = w / s
  const sh = h / s
  const sx = clamp(pict.iw * fx - sw / 2, 0, pict.iw - sw)
  const sy = clamp(pict.ih * fy - sh / 2, 0, pict.ih - sh)
  ctx.drawImage(pict.img, sx, sy, sw, sh, x, y, w, h)
}

/** 素材卡尺寸：按素材比例（夹在 minAR..maxAR）放进 maxW×maxH；没素材用 fallback 比例 */
export function fitAspect(pict: Pict | null, maxW: number, maxH: number, fallback = 4 / 3, minAR = 0.62, maxAR = 1.78): { w: number; h: number } {
  const ar = clamp(pict ? pict.iw / pict.ih : fallback, minAR, maxAR)
  const w = Math.min(maxW, maxH * ar)
  return { w, h: w / ar }
}

/** 图卡：素材 cover 进圆角框，外圈边框 + 投影；没素材画占位渐变 + emoji */
export function photoCard(
  ctx: Ctx,
  pict: Pict | null,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { round?: number; border?: number; borderColor?: string; shadow?: number; placeholder?: string; fx?: number; fy?: number } = {}
): void {
  if (w < 2 || h < 2) return
  const round = o.round ?? 0
  const border = o.border ?? 0
  ctx.save()
  if (border > 0.5 || o.shadow) {
    ctx.save()
    if (o.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.38)'
      ctx.shadowBlur = o.shadow
      ctx.shadowOffsetY = o.shadow * 0.45
    }
    ctx.fillStyle = border > 0.5 ? (o.borderColor ?? '#ffffff') : '#1f2430'
    ctx.fill(rrPath(x - border, y - border, w + border * 2, h + border * 2, round + border))
    ctx.restore()
  }
  ctx.clip(rrPath(x, y, w, h, round))
  if (pict) cover(ctx, pict, x, y, w, h, o.fx, o.fy)
  else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, '#8899bb')
    g.addColorStop(1, '#4a5570')
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
    if (o.placeholder) emoji(ctx, o.placeholder, x + w / 2, y + h / 2, Math.min(w, h) * 0.45)
  }
  ctx.restore()
}

/** 撕纸边矩形路径：四边起伏（hash 抖动），amp = 撕边幅度 */
export function tornPath(x: number, y: number, w: number, h: number, seed: number, amp: number, steps = 20): Path2D {
  const p = new Path2D()
  const wob = (i: number, edge: number): number => (hash(seed * 7.7 + i * 3.1 + edge * 17.3) - 0.5) * 2 * amp
  p.moveTo(x, y + wob(0, 0))
  for (let i = 1; i <= steps; i += 1) p.lineTo(x + (w * i) / steps, y + wob(i, 0))
  for (let i = 1; i <= steps; i += 1) p.lineTo(x + w + wob(i, 1), y + (h * i) / steps)
  for (let i = 1; i <= steps; i += 1) p.lineTo(x + w - (w * i) / steps, y + h + wob(i, 2))
  for (let i = 1; i <= steps; i += 1) p.lineTo(x + wob(i, 3), y + h - (h * i) / steps)
  p.closePath()
  return p
}

// ── 人脸 / 人像 ───────────────────────────────────────────────────────

let probe: HTMLCanvasElement | null = null

/**
 * 抠像层里找头（透明底人像）：低分辨率读 alpha，最上面一排有人 = 头顶，往下 10% 高那段的中位宽 = 头宽（含头发）。
 * 不是抠像（顶行铺满）或找不到人返回 null。
 */
export function matteHead(snap: HTMLCanvasElement, box: Box): { top: number; cx: number; hw: number } | null {
  if (box.w < 8 || box.h < 8 || typeof document === 'undefined') return null
  const sw = 64
  const sh = Math.max(16, Math.round((sw * box.h) / box.w))
  probe ??= document.createElement('canvas')
  probe.width = sw
  probe.height = sh
  const c = probe.getContext('2d', { willReadFrequently: true })
  if (!c) return null
  let data: Uint8ClampedArray
  try {
    c.drawImage(snap, box.x, box.y, box.w, box.h, 0, 0, sw, sh)
    data = c.getImageData(0, 0, sw, sh).data
  } catch {
    return null
  }
  const band = Math.max(3, Math.round(sh * 0.1))
  const widths: number[] = []
  const mids: number[] = []
  let top = -1
  for (let y = 0; y < sh && (top < 0 || y < top + band); y += 1) {
    let x0 = -1
    let x1 = -1
    for (let x = 0; x < sw; x += 1)
      if (data[(y * sw + x) * 4 + 3] > 128) {
        if (x0 < 0) x0 = x
        x1 = x
      }
    if (x0 < 0 || x1 - x0 < 1) continue
    if (top < 0) {
      if (y === 0 && x1 - x0 > sw * 0.9) return null
      top = y
    }
    widths.push(x1 - x0 + 1)
    mids.push((x0 + x1 + 1) / 2)
  }
  if (top < 0 || top > sh * 0.75) return null
  const med = (a: number[]): number => a.slice().sort((p, q) => p - q)[a.length >> 1]
  return { top: box.y + (top * box.h) / sh, cx: box.x + (med(mids) * box.w) / sw, hw: (med(widths) * box.w) / sw }
}

/**
 * 人脸框（画布像素）：作用目标有 Clip.face 就按它（源画面 0..1 → 本层画在 box 里的位置）；
 * 没有但本层是抠像（传 snap）就从 alpha 找头估出脸；都没有按口播最常见的构图猜：脸水平居中，竖屏在 33% 高、横屏在 38% 高。
 */
export function faceRect(item: FxItem, box: Box, snap?: HTMLCanvasElement | null): Box {
  const f = item.face
  if (f && f.w > 0.01 && f.h > 0.01) return { x: box.x + f.x * box.w, y: box.y + f.y * box.h, w: f.w * box.w, h: f.h * box.h }
  const head = snap ? matteHead(snap, box) : null
  if (head) {
    // 头宽含头发：脸宽取 0.78；脸高往长里估（侧脸 / 低头时下巴更靠下，宁可让排版多让一点）
    const w = clamp(head.hw * 0.78, box.w * 0.1, box.w * 0.6)
    return { x: head.cx - w / 2, y: head.top + w * 0.22, w, h: w * 1.75 }
  }
  const portrait = box.h >= box.w
  const w = portrait ? box.w * 0.36 : box.h * 0.32
  const h = w * 1.3
  return { x: box.x + box.w * 0.5 - w / 2, y: box.y + box.h * (portrait ? 0.33 : 0.38) - h / 2, w, h }
}

/**
 * 人像窗口：把本层快照按人脸取景画进圆 / 圆角矩形里 —— 脸在窗口中线偏上，脸高约占窗口高 faceFrac，
 * 再乘 zoom、按 panX / panY（窗口宽高比例）微调；任何时候快照都铺满窗口不露底。
 * 抠像层（透明底）先垫一层底色，人像不会漂在背景花纹上。
 */
export function faceWindow(
  ctx: Ctx,
  snap: HTMLCanvasElement | null,
  item: FxItem,
  box: Box,
  cx: number,
  cy: number,
  w: number,
  h: number,
  o: { round?: number; circle?: boolean; faceFrac?: number; zoom?: number; panX?: number; panY?: number; backing?: string } = {}
): void {
  if (w < 2 || h < 2) return
  const path = new Path2D()
  if (o.circle) path.arc(cx, cy, Math.min(w, h) / 2, 0, Math.PI * 2)
  else rrPath(cx - w / 2, cy - h / 2, w, h, o.round ?? 0, path)
  ctx.save()
  ctx.clip(path)
  ctx.fillStyle = o.backing ?? '#2a2d38'
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h)
  if (snap && snap.width > 0 && snap.height > 0) {
    const face = faceRect(item, box, snap)
    // 只在源画面真正有画的那块里取景（竖拍素材放进横屏画布时两边是空的），缩小也最多缩到它铺满窗口
    const src = contentRect(box, snap.width, snap.height)
    const ww = o.circle ? Math.min(w, h) : w, hh = o.circle ? ww : h
    const win = { x: cx - ww / 2, y: cy - hh / 2, w: ww, h: hh }
    const crop = solveHostCrop(src, win, face, {
      headFrac: (o.faceFrac ?? .46) * 1.64, zoom: o.zoom, panX: o.panX, circle: o.circle, faceAt: o.panY ? .44 + o.panY : undefined
    })
    drawHostCrop(ctx, snap, src, crop, win)
  }
  ctx.restore()
}

export function circlePath(cx: number, cy: number, r: number): Path2D {
  const p = new Path2D()
  p.arc(cx, cy, Math.max(0.5, r), 0, Math.PI * 2)
  return p
}

export type CardLook = { round?: number; circle?: boolean; border?: number; borderColor?: string; shadow?: number; filter?: string }

/** 卡片底座：投影 + 边框（边框 0 时只留投影） */
function cardBase(ctx: Ctx, cx: number, cy: number, w: number, h: number, o: CardLook): void {
  const b = o.border ?? 0
  if (b <= 0.5 && !o.shadow) return
  ctx.save()
  if (o.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.32)'
    ctx.shadowBlur = o.shadow
    ctx.shadowOffsetY = o.shadow * 0.4
  }
  ctx.fillStyle = b > 0.5 ? (o.borderColor ?? '#ffffff') : '#20232c'
  ctx.fill(o.circle ? circlePath(cx, cy, Math.min(w, h) / 2 + b) : rrPath(cx - w / 2 - b, cy - h / 2 - b, w + b * 2, h + b * 2, (o.round ?? 0) + b))
  ctx.restore()
}

/**
 * 素材或人像卡（中心 cx,cy）：有素材 → 素材 cover 进卡；没有 → 本层人像按脸取景（faceWindow）。
 * placeholder 给了就说明这是纯素材位：没素材画占位渐变 + emoji，不拿人像顶。
 */
export function mediaCard(
  ctx: Ctx,
  pict: Pict | null,
  snap: HTMLCanvasElement | null,
  item: FxItem,
  box: Box,
  cx: number,
  cy: number,
  w: number,
  h: number,
  o: CardLook & { placeholder?: string; faceFrac?: number; zoom?: number; panX?: number; panY?: number; backing?: string } = {}
): void {
  if (w < 2 || h < 2) return
  cardBase(ctx, cx, cy, w, h, o)
  if (o.filter) ctx.filter = o.filter
  if (pict || o.placeholder !== undefined) {
    if (o.circle) {
      ctx.save()
      ctx.clip(circlePath(cx, cy, Math.min(w, h) / 2))
      photoCard(ctx, pict, cx - w / 2, cy - h / 2, w, h, { placeholder: o.placeholder })
      ctx.restore()
    } else photoCard(ctx, pict, cx - w / 2, cy - h / 2, w, h, { round: o.round, placeholder: o.placeholder })
  } else faceWindow(ctx, snap, item, box, cx, cy, w, h, o)
  if (o.filter) ctx.filter = 'none'
}

/**
 * 「字在人后」：本层是抠像（透明底人像）时清空本层、画 behind()、再把人盖回去 —— 人压字；
 * 不是抠像就照常画在上面。返回是否按人后画的。looksMatted 读的是本层像素，要在动本层之前调。
 */
export function paintBehindPerson(
  work: HTMLCanvasElement,
  ctx: Ctx,
  box: Box,
  item: FxItem,
  snap: HTMLCanvasElement | null,
  paint: (matted: boolean) => void
): boolean {
  const matted = Boolean(snap) && looksMatted(work, ctx, box, item.clipId)
  if (matted && snap) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, work.width, work.height)
    ctx.restore()
    paint(true)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
    return true
  }
  paint(false)
  return false
}

/** 本层是不是抠像（透明底人像）；要在动本层之前调 */
export function isMatted(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem): boolean {
  return looksMatted(work, ctx, box, item.clipId)
}

// ── 背景花纹（网感效果背景 + 动效「背景」分类共用一套画法） ─────────────

export const WG_BACKDROPS: Array<[string, string]> = [
  ['grid', '暗格'],
  ['dots', '点阵'],
  ['halftone', '网点纸'],
  ['paper', '皱纹纸'],
  ['waves', '等高波纹'],
  ['gradient', '渐变'],
  ['radial', '中心光晕'],
  ['color', '纯色']
]

/** 花纹默认浓度（ink 默认白） */
const INK_ALPHA: Record<string, number> = { grid: 0.08, dots: 0.14, halftone: 0.16, paper: 0.045, waves: 0.16 }

export type BackdropOpt = {
  /** 花纹平移 px（动效背景按时间慢慢走；效果里不传 = 静止） */
  drift?: number
  /** 花纹颜色（默认白）与浓度（默认按花纹） */
  ink?: string
  inkAlpha?: number
}

/** 背景花纹：c1 → c2 纵向渐变（radial = 中心 c1 向外 c2）上叠花纹 */
export function wgBackdrop(ctx: Ctx, W: number, H: number, kind: string, c1: string, c2: string, o: BackdropOpt = {}): void {
  const S = Math.min(W, H)
  if (kind === 'color') {
    ctx.fillStyle = c1
    ctx.fillRect(0, 0, W, H)
    return
  }
  const grad =
    kind === 'radial' ? ctx.createRadialGradient(W / 2, H * 0.42, S * 0.06, W / 2, H * 0.5, Math.max(W, H) * 0.75) : ctx.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, c1)
  grad.addColorStop(1, c2)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)
  const drift = o.drift ?? 0
  // 乘上外面的不透明度：动效淡入淡出时花纹跟着底色一起淡（花纹那段会直接改 globalAlpha）
  const alpha = (o.inkAlpha ?? INK_ALPHA[kind] ?? 0) * ctx.globalAlpha
  if (alpha <= 0.001) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = o.ink ?? '#ffffff'
  ctx.fillStyle = o.ink ?? '#ffffff'
  if (kind === 'grid') {
    const step = S * 0.052
    const off = ((drift % step) + step) % step
    ctx.lineWidth = Math.max(1, S * 0.0016)
    ctx.beginPath()
    for (let x = off - step / 2; x < W; x += step) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, H)
    }
    for (let y = off - step / 2; y < H; y += step) {
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
    }
    ctx.stroke()
  } else if (kind === 'dots' || kind === 'halftone') {
    // 网点纸：越往下点越大（经典半调渐变）
    const step = S * (kind === 'dots' ? 0.042 : 0.028)
    const off = ((drift % step) + step) % step
    ctx.beginPath()
    for (let y = off - step / 2; y < H + step; y += step)
      for (let x = off - step / 2; x < W + step; x += step) {
        const r = kind === 'dots' ? S * 0.0034 : step * (0.06 + 0.2 * clamp01(y / H)) * (0.85 + 0.15 * Math.sin(x * 0.01 + y * 0.013))
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, Math.PI * 2)
      }
    ctx.fill()
  } else if (kind === 'paper') {
    // 皱纹纸：抖动网格切成三角面，每面按随机朝向受光（亮面叠白、暗面叠黑），drift 推着光慢慢转；再撒一层纸纤维
    const cols = Math.max(3, Math.round(W / (S * 0.17)))
    const rows = Math.max(3, Math.round(H / (S * 0.17)))
    const cw = W / cols
    const rh = H / rows
    const pt = (i: number, j: number): [number, number] => {
      const inner = i > 0 && j > 0 && i < cols && j < rows
      return [i * cw + (inner ? (hash(i * 7.1 + j * 13.3) - 0.5) * cw * 0.7 : 0), j * rh + (inner ? (hash(i * 3.7 + j * 5.9 + 0.5) - 0.5) * rh * 0.7 : 0)]
    }
    const sun = (drift / S) * 6
    for (let j = 0; j < rows; j += 1)
      for (let i = 0; i < cols; i += 1) {
        const [a, b, c, d] = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]
        // 对角线方向交替，折痕不排成整齐的斜纹
        const tris = (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]
        tris.forEach((tri, n) => {
          const seed = i * 31.7 + j * 17.3 + n * 5.1
          const lit = Math.cos(hash(seed) * Math.PI * 2 - sun) * (0.35 + 0.65 * hash(seed + 2.3))
          // 折痕在第一条边上：从边的中点往对角渐隐，面上的明暗不是一整块平涂
          const g = ctx.createLinearGradient((tri[0][0] + tri[1][0]) / 2, (tri[0][1] + tri[1][1]) / 2, tri[2][0], tri[2][1])
          const rgb = lit > 0 ? '255,255,255' : '0,0,0'
          g.addColorStop(0, `rgba(${rgb},1)`)
          g.addColorStop(1, `rgba(${rgb},0.25)`)
          ctx.globalAlpha = alpha * Math.abs(lit)
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.moveTo(tri[0][0], tri[0][1])
          ctx.lineTo(tri[1][0], tri[1][1])
          ctx.lineTo(tri[2][0], tri[2][1])
          ctx.closePath()
          ctx.fill()
        })
      }
    ctx.fillStyle = o.ink ?? '#ffffff'
    for (let i = 0; i < 900; i += 1) {
      ctx.globalAlpha = alpha * (0.33 + 0.67 * hash(i * 1.7))
      ctx.fillRect(hash(i * 3.1) * W, hash(i * 5.3) * H, S * 0.004, S * 0.002)
    }
  } else if (kind === 'waves') {
    // 等高线：一排错相位的正弦线，drift 推着相位走
    const gap = S * 0.07
    const amp = S * 0.022
    const len = S * 0.62
    const phase = (drift / len) * Math.PI * 2
    const dx = Math.max(4, S * 0.012)
    ctx.lineWidth = Math.max(1, S * 0.0022)
    for (let i = 0, base = -amp; base < H + amp * 2; i += 1, base += gap) {
      ctx.beginPath()
      for (let x = 0; x <= W + dx; x += dx) {
        const y = base + Math.sin((x / len) * Math.PI * 2 + i * 0.55 + phase) * amp + Math.sin((x / len) * 5.3 - i * 0.8 + phase * 0.6) * amp * 0.35
        if (x === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** 闪现：整屏白闪叠层（u = 入场后经过的秒数） */
export function whiteFlash(ctx: Ctx, u: number): void {
  const flash = clamp01(1 - u / 0.12)
  if (flash <= 0.01) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = flash * 0.8
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.restore()
}
