/**
 * 旅行影像 风格10–14「半长篇幅剪辑」的共用底层：画字和图形的小工具、版式几何（一套写法同时出横屏和 9:16）、
 * 编排时间串解析、版式分段、排程（元素互不重叠）。
 *
 * 这里只放机制，不放任何一种风格的外观：版式表、关键词摆法、动画、演示卡都在各风格自己的文件里
 * （fxE10hInfo.ts / fxE10hCollage.ts / fxE10hDesk.ts / fxE10hReview.ts / fxE10hEditorial.ts）。
 *
 * 时间串 plan（一行一步，换行或 | 分隔；行内字段用 / 分隔）：
 * - `秒 L 版式 [x,y,w,h]`               换版式（版式 id 见各风格目录）；后面可带这一段量出的人脸框（源画面 0–1）
 * - `秒 K 摆法[@动画][#区][~秒] 词/词`  关键词
 * - `秒 C 卡片[@动画][#区][~秒] 字段/字段`  演示卡
 * - `秒 M 素材位|auto[@动画][#区][~秒] 图注`  素材窗
 * - `秒 T 编号/标题/小字`               章节页（整屏）
 */
import { effectFont } from './effectFonts'
import { numParam, type MotionValues } from './motionParams'

export type Ctx = CanvasRenderingContext2D
export type Box = { x: number; y: number; w: number; h: number }

export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v))
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const Ez = {
  out2: (t: number): number => 1 - (1 - clamp(t)) ** 2,
  out3: (t: number): number => 1 - (1 - clamp(t)) ** 3,
  out4: (t: number): number => 1 - (1 - clamp(t)) ** 4,
  in2: (t: number): number => clamp(t) ** 2,
  io3: (t: number): number => {
    const x = clamp(t)
    return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
  },
  back: (t: number): number => {
    const x = clamp(t) - 1
    return 1 + 2.70158 * x ** 3 + 1.70158 * x ** 2
  },
  elastic: (t: number): number => {
    const x = clamp(t)
    if (x === 0 || x === 1) return x
    return 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1
  },
  bounce: (t: number): number => {
    let x = clamp(t)
    const n = 7.5625
    const d = 2.75
    if (x < 1 / d) return n * x * x
    if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375
    return n * (x -= 2.625 / d) * x + 0.984375
  }
}
export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
export const inter = (a: Box, b: Box, pad = 0): boolean =>
  a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad
export const inset = (b: Box, d: number): Box => ({ x: b.x + d, y: b.y + d, w: Math.max(1, b.w - 2 * d), h: Math.max(1, b.h - 2 * d) })
export const lerpBox = (a: Box, b: Box, t: number): Box => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) })
export const cx = (b: Box): number => b.x + b.w / 2
export const cy = (b: Box): number => b.y + b.h / 2

// ── 文字 ─────────────────────────────────────────────────────────────

export function fitSize(c: Ctx, text: string, fontKey: string, size: number, maxW: number, minSize = size * 0.4): number {
  if (!text) return size
  c.font = effectFont(fontKey, size)
  const w = c.measureText(text).width
  if (w <= maxW) return size
  return Math.max(minSize, (size * maxW) / Math.max(1, w))
}
export type TxtOpt = { align?: CanvasTextAlign; base?: CanvasTextBaseline; maxW?: number; stroke?: string; strokeW?: number; alpha?: number; spacing?: number; italic?: boolean }
export function txt(c: Ctx, text: string, x: number, y: number, fontKey: string, size: number, color: string, o: TxtOpt = {}): number {
  if (!text) return 0
  const px = o.maxW ? fitSize(c, text, fontKey, size, o.maxW) : size
  c.save()
  c.font = (o.italic ? 'italic ' : '') + effectFont(fontKey, px)
  c.textAlign = o.align ?? 'center'
  c.textBaseline = o.base ?? 'middle'
  if (o.alpha !== undefined) c.globalAlpha *= o.alpha
  if (o.spacing) (c as Ctx & { letterSpacing?: string }).letterSpacing = `${(o.spacing * px).toFixed(1)}px`
  if (o.stroke && o.strokeW) {
    c.lineJoin = 'round'
    c.strokeStyle = o.stroke
    c.lineWidth = o.strokeW
    c.strokeText(text, x, y)
  }
  c.fillStyle = color
  c.fillText(text, x, y)
  const w = c.measureText(text).width
  c.restore()
  return w
}
export function measure(c: Ctx, text: string, fontKey: string, size: number): number {
  c.font = effectFont(fontKey, size)
  return c.measureText(text).width
}
/** 按字折行（中文逐字，英文按词），最多 maxLines 行；放不下时缩字号 */
export function wrapLines(c: Ctx, text: string, fontKey: string, size: number, maxW: number, maxLines: number): { lines: string[]; size: number } {
  let px = size
  for (let k = 0; k < 8; k += 1) {
    const lines = wrapAt(c, text, fontKey, px, maxW)
    if (lines.length <= maxLines) return { lines, size: px }
    px *= 0.88
  }
  return { lines: wrapAt(c, text, fontKey, px, maxW).slice(0, maxLines), size: px }
}
function wrapAt(c: Ctx, text: string, fontKey: string, px: number, maxW: number): string[] {
  c.font = effectFont(fontKey, px)
  const out: string[] = []
  for (const para of text.split(/\n/)) {
    const tokens = para.match(/[A-Za-z0-9$%.,:+\-'’]+|\s+|./gu) ?? []
    let cur = ''
    for (const tk of tokens) {
      const next = cur + tk
      if (cur && c.measureText(next).width > maxW) {
        out.push(cur.trim())
        cur = /^[，。、；：！？）》」』,.;:!?)]$/.test(tk) ? '' : tk.trimStart()
        if (!cur && tk.trim()) out[out.length - 1] += tk
      } else cur = next
    }
    if (cur.trim()) out.push(cur.trim())
  }
  return out.length ? out : ['']
}
/** 一段话按行画（reveal 0–1 逐字显出），返回占的高度 */
export function para(c: Ctx, text: string, b: Box, fontKey: string, size: number, color: string, maxLines: number, align: CanvasTextAlign = 'left', reveal = 1, lh = 1.4): number {
  const { lines, size: px } = wrapLines(c, text, fontKey, size, b.w, maxLines)
  let shown = Math.round(lines.join('').length * clamp(reveal))
  lines.forEach((ln, i) => {
    if (shown <= 0) return
    const part = ln.slice(0, shown)
    shown -= ln.length
    const x = align === 'left' ? b.x : align === 'right' ? b.x + b.w : b.x + b.w / 2
    txt(c, part, x, b.y + px * (0.6 + i * lh), fontKey, px, color, { align })
  })
  return px * lh * lines.length
}
/** 数字一档档数上去：把第一个数字换成 k 倍（保留前后缀、小数位和千分位） */
export function countText(s: string, k: number): string {
  const m = /^(.*?)(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(s)
  if (!m || k >= 1) return s
  const raw = m[2] as string
  const comma = raw.includes(',')
  const dec = (raw.split('.')[1] ?? '').length
  let str = (parseFloat(raw.replace(/,/g, '')) * clamp(k)).toFixed(dec)
  if (comma) {
    const [i, f] = str.split('.')
    str = (i as string).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (f ? `.${f}` : '')
  }
  return `${m[1]}${str}${m[3]}`
}
export function numOf(s: string): number {
  const m = /-?\d[\d,]*(?:\.\d+)?/.exec(String(s).replace(/，/g, ','))
  return m ? parseFloat(m[0].replace(/,/g, '')) : 0
}
/** 「名字:数值」拆开（最后一个冒号） */
export function kv(s: string): [string, string] {
  const t = String(s).replace(/：/g, ':')
  const i = t.lastIndexOf(':')
  return i < 0 ? [t.trim(), ''] : [t.slice(0, i).trim(), t.slice(i + 1).trim()]
}
export const items = (d: string[], from: number): string[] => d.slice(from).filter(Boolean)

// ── 颜色和图形 ───────────────────────────────────────────────────────

export function shade(hex: string, amt: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1] as string, 16)
  const f = (v: number): number => Math.round(clamp(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt, 0, 255))
  return `#${((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`
}
export function alpha(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1] as string, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a).toFixed(3)})`
}
export function rr(c: Ctx, b: Box, r: number, fill?: string, stroke?: string, lw = 1): void {
  c.beginPath()
  c.roundRect(b.x, b.y, Math.max(0, b.w), Math.max(0, b.h), Math.max(0, Math.min(r, b.w / 2, b.h / 2)))
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = lw
    c.stroke()
  }
}
export function line(c: Ctx, x0: number, y0: number, x1: number, y1: number, color: string, w: number, cap: CanvasLineCap = 'round'): void {
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x1, y1)
  c.strokeStyle = color
  c.lineWidth = w
  c.lineCap = cap
  c.stroke()
}
export function arrow(c: Ctx, x0: number, y0: number, x1: number, y1: number, color: string, w: number, head = w * 4): void {
  const a = Math.atan2(y1 - y0, x1 - x0)
  line(c, x0, y0, x1 - Math.cos(a) * head * 0.6, y1 - Math.sin(a) * head * 0.6, color, w)
  c.beginPath()
  c.moveTo(x1, y1)
  c.lineTo(x1 - Math.cos(a - 0.45) * head, y1 - Math.sin(a - 0.45) * head)
  c.lineTo(x1 - Math.cos(a + 0.45) * head, y1 - Math.sin(a + 0.45) * head)
  c.closePath()
  c.fillStyle = color
  c.fill()
}
/** 带种子的手抖线框：同一个种子每帧一样，不乱跳 */
export function wobblyRect(c: Ctx, box: Box, seed: number, amp: number): void {
  const pts: Array<[number, number]> = []
  const seg = 9
  let i = 0
  const push = (x: number, y: number): void => {
    pts.push([x + (hash(seed + i * 1.7) - 0.5) * amp * 2, y + (hash(seed + i * 3.1 + 9) - 0.5) * amp * 2])
    i += 1
  }
  for (let k = 0; k < seg; k += 1) push(box.x + (box.w * k) / seg, box.y)
  for (let k = 0; k < seg; k += 1) push(box.x + box.w, box.y + (box.h * k) / seg)
  for (let k = 0; k < seg; k += 1) push(box.x + box.w - (box.w * k) / seg, box.y + box.h)
  for (let k = 0; k < seg; k += 1) push(box.x, box.y + box.h - (box.h * k) / seg)
  c.beginPath()
  pts.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
}
/** 手抖直线（固定种子） */
export function wobblyLine(c: Ctx, x0: number, y0: number, x1: number, y1: number, seed: number, amp: number): void {
  const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / Math.max(4, amp * 14)))
  c.beginPath()
  for (let k = 0; k <= n; k += 1) {
    const t = k / n
    const j = k === 0 || k === n ? 0 : (hash(seed + k * 2.3) - 0.5) * amp * 2
    const x = lerp(x0, x1, t) + (y1 - y0 === 0 ? 0 : j)
    const y = lerp(y0, y1, t) + (y1 - y0 === 0 ? j : 0)
    if (k) c.lineTo(x, y)
    else c.moveTo(x, y)
  }
}
/** 撕边纸 */
export function tornRect(c: Ctx, box: Box, seed: number, amp: number): void {
  const steps = 16
  c.beginPath()
  for (let k = 0; k <= steps; k += 1) {
    const x = box.x + (box.w * k) / steps
    const y = box.y + (hash(seed + k) - 0.5) * amp
    if (k) c.lineTo(x, y)
    else c.moveTo(x, y)
  }
  for (let k = 1; k <= steps; k += 1) c.lineTo(box.x + box.w + (hash(seed + 50 + k) - 0.5) * amp * 0.6, box.y + (box.h * k) / steps)
  for (let k = 1; k <= steps; k += 1) c.lineTo(box.x + box.w - (box.w * k) / steps, box.y + box.h + (hash(seed + 90 + k) - 0.5) * amp)
  for (let k = 1; k < steps; k += 1) c.lineTo(box.x + (hash(seed + 130 + k) - 0.5) * amp * 0.6, box.y + box.h - (box.h * k) / steps)
  c.closePath()
}
export function tape(c: Ctx, x: number, y: number, w: number, h: number, rot: number, color = 'rgba(240,226,180,0.8)'): void {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.fillStyle = color
  c.fillRect(-w / 2, -h / 2, w, h)
  c.fillStyle = 'rgba(255,255,255,0.18)'
  c.fillRect(-w / 2, -h / 2, w, h * 0.3)
  c.restore()
}
/** 主画面的通用裁切（按插值的四角圆角）；圆形就是四角都等于半径 */
export function roundPath(c: Ctx, b: Box, radii: readonly number[]): void {
  c.beginPath()
  const lim = Math.min(b.w, b.h) / 2
  c.roundRect(b.x, b.y, b.w, b.h, radii.map((r) => Math.max(0, Math.min(r, lim))))
}
/** 在 box 中心做 缩放 / 旋转 变换（调用方已 save） */
export function around(c: Ctx, b: Box, sx: number, sy: number, rot = 0, ox = cx(b), oy = cy(b)): void {
  c.translate(ox, oy)
  if (rot) c.rotate(rot)
  c.scale(sx, sy)
  c.translate(-ox, -oy)
}

// ── 版式几何 ─────────────────────────────────────────────────────────

/**
 * 一个版式写一次，横屏和 9:16 都能用：坐标按内容区的「主轴 / 副轴」比例写 [主, 副, 主长, 副长]。
 * 横屏主轴是 x（内容区 = 字幕带以上那一块）；9:16 主轴是 y（内容区 = 字幕带以上那一块，字幕带下面那一条自动多一个区）。
 * 所以横屏「左右分」到了竖屏就是「上下分」。圆窗写 { c: [主, 副, 直径占画面短边] }。full = 主画面整屏。
 */
export type HostRule = { b: [number, number, number, number] } | { c: [number, number, number] } | { full: true }
export type ZoneRule = [number, number, number, number, string?]
export type LSpec = { id: string; host: HostRule | null; shape: string; zones: ZoneRule[]; deco?: string }
export type Zone = Box & { furn: string }
export type Layout = { id: string; name: string; shape: string; host: Box | null; zones: Zone[]; full: boolean; mg: boolean; deco: string; spec: LSpec }

/** 9:16 这类长竖屏（高 ≥ 宽 × 1.5）：字幕在距底部三分之一，内容区在字幕带以上，字幕带以下还有一条 */
export const tallOf = (W: number, H: number): boolean => H >= W * 1.5
export function subBand(W: number, H: number, v: MotionValues): Box {
  const tall = tallOf(W, H)
  const y = tall ? numParam(v, 'subYPort', 0.667) : numParam(v, 'subYLand', 0.915)
  const h = tall ? H * 0.085 : H * 0.115
  return { x: W * 0.03, y: y * H - h / 2, w: W * 0.94, h }
}
export function contentAreas(W: number, H: number): { main: Box; below: Box | null } {
  if (tallOf(W, H)) return { main: { x: W * 0.05, y: H * 0.07, w: W * 0.9, h: H * 0.545 }, below: { x: W * 0.05, y: H * 0.715, w: W * 0.9, h: H * 0.17 } }
  return { main: { x: W * 0.04, y: H * 0.075, w: W * 0.92, h: H * 0.765 }, below: null }
}
/** 圆窗按短边定直径，面板按内容区比例排版。竖屏换轴、圆窗贴边后，给真实窗框留出间隙。
 * 只收紧相邻面板的一边，优先保留最大面积。小窗位置和取景不随面板的内容变化。
 */
function clearWindow(z: Box, host: Box, gap: number): Box {
  if (!inter(z, host, gap)) return z
  const right = host.x + host.w + gap, below = host.y + host.h + gap
  const options = [
    { ...z, w: host.x - gap - z.x },
    { ...z, x: right, w: z.x + z.w - right },
    { ...z, h: host.y - gap - z.y },
    { ...z, y: below, h: z.y + z.h - below }
  ]
  const available = options.filter(b => b.w > 0 && b.h > 0)
  return available.sort((a, b) => b.w * b.h - a.w * a.h)[0] ?? z
}

export function buildLayout(spec: LSpec, name: string, W: number, H: number): Layout {
  const tall = tallOf(W, H)
  const { main: A, below } = contentAreas(W, H)
  const S = Math.min(W, H)
  const map = (m: number, cc: number, ml: number, cl: number): Box =>
    tall ? { x: A.x + cc * A.w, y: A.y + m * A.h, w: cl * A.w, h: ml * A.h } : { x: A.x + m * A.w, y: A.y + cc * A.h, w: ml * A.w, h: cl * A.h }
  let host: Box | null = null
  const hr = spec.host
  if (hr && 'full' in hr) host = { x: 0, y: 0, w: W, h: H }
  else if (hr && 'b' in hr) host = map(...hr.b)
  else if (hr && 'c' in hr) {
    const [m, cc, d] = hr.c
    const p = tall ? { x: A.x + cc * A.w, y: A.y + m * A.h } : { x: A.x + m * A.w, y: A.y + cc * A.h }
    const r = (d * S) / 2
    host = { x: clamp(p.x - r, A.x, A.x + A.w - 2 * r), y: clamp(p.y - r, A.y, A.y + A.h - 2 * r), w: 2 * r, h: 2 * r }
  }
  const gap = S * 0.008
  const windowBox = spec.id.startsWith('w') ? host : null
  const zones: Zone[] = spec.zones.map(([m, cc, ml, cl, f]) => {
    const z = inset(map(m, cc, ml, cl), gap)
    return { ...(windowBox ? clearWindow(z, windowBox, gap * 2.5) : z), furn: f ?? '' }
  })
  if (below) zones.push({ ...inset(below, gap), furn: 'below' })
  return { id: spec.id, name, shape: spec.shape, host, zones, full: Boolean(hr && 'full' in hr), mg: !hr, deco: spec.deco ?? '', spec }
}

// ── 编排时间串 ───────────────────────────────────────────────────────

export type Op = 'L' | 'K' | 'C' | 'M' | 'T'
export type Row = { t: number; op: Op; kind: string; anim: string; zone: number | null; dur: number | null; data: string[]; idx: number }

export function parsePlan(src: string): Row[] {
  const rows: Row[] = []
  src.split(/\n|\|/).forEach((ln, idx) => {
    const m = /^\s*(\d+(?:\.\d+)?)\s+([LKCMT])\b\s*(.*)$/.exec(ln)
    if (!m) return
    const t = parseFloat(m[1] as string)
    const op = m[2] as Op
    let rest = (m[3] as string).trim()
    let kind = ''
    let anim = ''
    let zone: number | null = null
    let dur: number | null = null
    if (op !== 'T') {
      const sp = /^(\S+)\s*(.*)$/.exec(rest)
      const spec = sp ? (sp[1] as string) : ''
      rest = sp ? (sp[2] as string) : ''
      kind = (/^([A-Za-z0-9_-]+)/.exec(spec)?.[1] as string | undefined) ?? ''
      anim = (/@([A-Za-z0-9_-]+)/.exec(spec)?.[1] as string | undefined) ?? ''
      const zm = /#(\d+)/.exec(spec)
      if (zm) zone = Math.max(0, parseInt(zm[1] as string, 10) - 1)
      const dm = /~(\d+(?:\.\d+)?)/.exec(spec)
      if (dm) dur = parseFloat(dm[1] as string)
    }
    rows.push({ t, op, kind, anim, zone, dur, data: rest ? rest.split('/').map((s) => s.trim()) : [], idx })
  })
  return rows.sort((a, b) => a.t - b.t || a.idx - b.idx)
}

/** 版式段。face：这一段主画面的人脸框（源画面 0–1，编排工具在这段里抽 3 帧取平均写进 L 行） */
export type Seg = { t: number; end: number; layout: Layout; prev: Layout | null; face: Box | null; prevFace: Box | null }
function faceOfRow(r: Row): Box | null {
  const p = (r.data[0] ?? '').split(',').map((s) => parseFloat(s))
  if (p.length !== 4 || p.some((x) => !Number.isFinite(x)) || (p[2] as number) <= 0.005 || (p[3] as number) <= 0.005) return null
  return { x: p[0] as number, y: p[1] as number, w: p[2] as number, h: p[3] as number }
}
export function segmentsOf(rows: Row[], first: string, get: (id: string) => Layout, dur: number): Seg[] {
  const ls = rows.filter((r) => r.op === 'L')
  const first0 = ls.length && (ls[0] as Row).t <= 0.05 ? (ls[0] as Row) : null
  const start = get(first0 ? first0.kind : first)
  const startFace = first0 ? faceOfRow(first0) : null
  const segs: Seg[] = [{ t: 0, end: dur, layout: start, prev: null, face: startFace, prevFace: null }]
  let prev = start
  let prevFace = startFace
  for (const r of ls) {
    if (r.t <= 0.05) continue
    const lay = get(r.kind)
    const face = faceOfRow(r)
      ; (segs[segs.length - 1] as Seg).end = r.t
    segs.push({ t: r.t, end: dur, layout: lay, prev, face, prevFace })
    prev = lay
    prevFace = face
  }
  return segs
}
export const segAt = (segs: Seg[], t: number): Seg => [...segs].reverse().find((s) => s.t <= t + 1e-6) ?? (segs[0] as Seg)

export type El = { row: Row; t0: number; t1: number; zone: Zone | null; boxes: Box[]; seq: number; layout: Layout }
/**
 * 排程：每个元素 [t0, t1) 和它占的区域；后出来的元素和前面的重叠时，前面的提前收掉。
 * 没指定区时卡片进第 1 区、素材第 2 区、关键词第 3 区；指到的区比最大的区小得多（窄边条）就退回前面的大区。
 * kwBoxes：围着主画面摆的关键词按每个词的实际框占位。
 */
export function schedule(rows: Row[], segs: Seg[], dur: number, morph: number, kwBoxes: (row: Row, layout: Layout, zone: Zone | null) => Box[] | null): El[] {
  const els: El[] = []
  let seq = 0
  for (const r of rows) {
    if (r.op === 'L') continue
    const sg = segAt(segs, r.t)
    const lay = sg.layout
    let t0 = r.t
    if (sg.prev && r.t < sg.t + morph * 0.7) t0 = sg.t + morph * 0.7
    let t1 = r.op === 'T' ? Math.min(sg.end, t0 + (r.dur ?? 2.6)) : sg.end
    if (r.dur && r.op !== 'T') t1 = Math.min(t1, t0 + r.dur)
    t1 = Math.min(t1, dur)
    if (t1 - t0 < 0.2) continue
    let zone: Zone | null = null
    let boxes: Box[]
    if (r.op === 'T') boxes = [{ x: -1e5, y: -1e5, w: 2e5, h: 2e5 }]
    else {
      if (!lay.zones.length) continue
      const want = r.op === 'C' ? 0 : r.op === 'M' ? 1 : 2
      const area = (z: Box): number => z.w * z.h
      const big = Math.max(...lay.zones.map(area))
      let def = Math.min(want, lay.zones.length - 1)
      while (r.zone === null && def > 0 && area(lay.zones[def] as Box) < big * 0.3) def -= 1
      zone = lay.zones[Math.min(r.zone ?? def, lay.zones.length - 1)] ?? (lay.zones[0] as Zone)
      boxes = (r.op === 'K' ? kwBoxes(r, lay, zone) : null) ?? [zone]
    }
    els.push({ row: r, t0, t1, zone, boxes, seq: seq++, layout: lay })
  }
  els.sort((a, b) => a.t0 - b.t0 || a.seq - b.seq)
  for (let i = 0; i < els.length; i += 1) {
    const e = els[i] as El
    for (let j = 0; j < i; j += 1) {
      const p = els[j] as El
      if (p.t1 <= e.t0) continue
      if (p.boxes.some((pb) => e.boxes.some((eb) => inter(pb, eb, 2)))) p.t1 = e.t0
    }
  }
  return els.filter((e) => e.t1 - e.t0 >= 0.2)
}

/** 补位用的重点词从哪来：卡片挑一格说明性的字（不带数字、2–14 字），没有就第一格；素材用图注；关键词原样 */
function fillWordsOf(r: Row): string {
  const clean = (s: string): string => s.replace(/^[✓✗×x][:：]?\s*/, '').replace(/\*/g, '').trim()
  if (r.op === 'M') return clean(r.data[0] ?? '')
  if (r.op === 'K') return clean(r.data.join(' ')).slice(0, 16)
  const fields = r.data.map(clean).filter(Boolean)
  const label = fields.find((f) => !/\d/.test(f) && !/[,，:：]/.test(f) && f.length >= 2 && f.length <= 14)
  if (label) return label
  const [a, b] = kv(fields[0] ?? '')
  return (b ? `${a} ${b}` : a).slice(0, 14)
}
/**
 * 竖屏（9:16）字幕在距底部三分之一，字幕下面那一条（furn 'below'）没东西时整块是空的。
 * 这里把空着的时间补上：同一时刻上面区里有卡片 / 素材 → 补它的重点词（说明字、图注）；
 * 上面也空着 → 补这一段里刚收掉的那个元素的重点词（回顾）。每块至少 1 秒，不和已有元素抢位置；横屏没有这一条，什么都不加。
 */
export function fillBelow(els: El[], segs: Seg[], dur: number, morph: number): El[] {
  const out: El[] = []
  let seq = 1e6
  const minSec = 1
  for (const sg of segs) {
    const below = sg.layout.zones.find((z) => z.furn === 'below')
    if (!below) continue
    const s0 = sg.t + (sg.prev ? morph * 0.7 : 0)
    const s1 = Math.min(sg.end, dur)
    if (s1 - s0 < minSec) continue
    const inSeg = els.filter((e) => e.t0 < s1 && e.t1 > s0)
    const busy = inSeg
      .filter((e) => e.row.op === 'T' || e.boxes.some((bx) => inter(bx, below, 2)))
      .map((e) => [Math.max(e.t0, s0), Math.min(e.t1, s1)] as [number, number])
      .sort((a, b) => a[0] - b[0])
    const free: Array<[number, number]> = []
    let at = s0
    for (const [a, b] of busy) {
      if (a - at >= minSec) free.push([at, a])
      at = Math.max(at, b)
    }
    if (s1 - at >= minSec) free.push([at, s1])
    const add = (t0: number, t1: number, src: El): void => {
      const words = fillWordsOf(src.row)
      if (!words || t1 - t0 < minSec) return
      out.push({ row: { t: t0, op: 'K', kind: '__fill', anim: '', zone: null, dur: null, data: [words], idx: src.row.idx }, t0, t1, zone: below, boxes: [below], seq: seq++, layout: sg.layout })
    }
    for (const [a, b] of free) {
      // 上面区里同时在的卡片 / 素材，按时间先后各补一块
      const anchors = inSeg.filter((e) => (e.row.op === 'C' || e.row.op === 'M') && e.zone !== below && e.t0 < b && e.t1 > a).sort((m, n) => m.t0 - n.t0)
      let cur = a
      for (const e of anchors) {
        const t0 = Math.max(cur, e.t0 + 0.25)
        const t1 = Math.min(b, e.t1)
        if (t0 - cur >= minSec) {
          const prev = [...inSeg].reverse().find((x) => x.t1 <= cur + 0.05 && x.row.op !== 'T')
          if (prev) add(cur, t0, prev)
        }
        if (t1 > t0) {
          add(t0, t1, e)
          cur = t1
        }
      }
      if (b - cur >= minSec) {
        const prev = [...els].reverse().find((x) => x.t0 < cur && x.row.op !== 'T' && x.row.op !== 'L' && x.t0 >= sg.t - 0.05)
        if (prev) add(cur, b, prev)
      }
    }
  }
  return out.length ? [...els, ...out].sort((a, b) => a.t0 - b.t0 || a.seq - b.seq) : els
}
