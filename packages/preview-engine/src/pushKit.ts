/**
 * 律动图文 风格9–13「推入小窗」系列的共用机制（fx-er2-s9 … fx-er2-s13）。
 *
 * 这一系列只用三类东西：文字排版（摆在哪、怎么排）、主画面小窗（矩形 / 圆形）、推入推出的素材和 MG 演示。
 * 共用的只有机制：画幅几何、字幕带、主画面按头取景（hostFraming.ts）、推入的溶解交界、画面缩放、
 * 文字的摆法算法、时间串解析。每种风格的外观（笔 Pen）和每一类组件的表（小窗 / 关键词 / 并列词 / 重点句 /
 * 字幕 / 推入 / 缩放 / MG 演示）都在 pushStyles.ts 里各写一套，互不通用。
 *
 * 规矩（用户 2026-12-09 定）：
 * - 9:16 和 3:4 只有上推入、下推入；左右推入 = 切到全屏素材 / 全屏 MG；16:9 上下左右都可以。
 * - 推入交界是渐变溶解，没有分割线；上方推入时主画面按头取景裁掉头顶多余空白（drawHostFramed 的 headFrac）。
 * - 关键词、重点词、核心句出现时画面有缩放动画；整体画面不能枯燥。
 * - 9:16 字幕在离底部约 1/3（中线 0.667H），字幕下面那块用文字填上；其他画幅字幕在底部。
 */
import { contentRect, solveHostCrop, drawHostFramed, headFracOf } from './hostFraming'

export type Ctx = CanvasRenderingContext2D
export type Box = { x: number; y: number; w: number; h: number }
export type Pict = { img: CanvasImageSource; iw: number; ih: number }

// ── 数学 ─────────────────────────────────────────────────────────────
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
export const c01 = (v: number): number => clamp(v, 0, 1)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const E = {
  lin: (t: number): number => c01(t),
  out: (t: number): number => 1 - (1 - c01(t)) ** 3,
  in: (t: number): number => c01(t) ** 3,
  inOut: (t: number): number => {
    const x = c01(t)
    return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
  },
  expo: (t: number): number => (t >= 1 ? 1 : 1 - 2 ** (-10 * c01(t))),
  back: (t: number): number => {
    const x = c01(t) - 1
    return 1 + 2.70158 * x ** 3 + 1.70158 * x ** 2
  },
  spring: (t: number): number => {
    const x = c01(t)
    return x >= 1 ? 1 : 1 - Math.cos(x * Math.PI * 2.5) * Math.exp(-x * 5.5)
  },
  quint: (t: number): number => 1 - (1 - c01(t)) ** 5
}
export type EaseName = keyof typeof E
export const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
export const seedOf = (s: string): number => {
  let h = 7
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 100003
  return h
}
export const lerpBox = (a: Box, b: Box, t: number): Box => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) })
export const inset = (b: Box, dx: number, dy = dx): Box => ({ x: b.x + dx, y: b.y + dy, w: Math.max(1, b.w - dx * 2), h: Math.max(1, b.h - dy * 2) })
export const cx = (b: Box): number => b.x + b.w / 2
export const cy = (b: Box): number => b.y + b.h / 2

// ── 画幅几何 ─────────────────────────────────────────────────────────
export type Geo = {
  W: number
  H: number
  S: number
  u: number
  ar: number
  /** 横屏（宽高比 ≥ 1.25） */
  land: boolean
  /** 竖着的画幅（9:16、3:4）：只有上下推入，左右推入切全屏 */
  tall: boolean
  /** 9:16 短视频：字幕在离底部约 1/3 */
  p916: boolean
  subY: number
  subH: number
  /** 9:16 字幕下面那块（要用文字填上）；其他画幅没有 */
  lower: Box | null
  /** 字幕带以上能排内容的区域 */
  body: Box
}
export function geoOf(W: number, H: number): Geo {
  const S = Math.min(W, H)
  const ar = W / H
  const p916 = ar < 0.67
  const subH = S * (p916 ? 0.13 : 0.1)
  const subY = p916 ? H * 0.667 : H - subH * 0.5 - S * 0.035
  const lowerTop = subY + subH * 0.58
  return {
    W, H, S, u: S / 1080, ar,
    land: ar >= 1.25,
    tall: ar < 1,
    p916,
    subY,
    subH,
    lower: p916 ? { x: W * 0.06, y: lowerTop, w: W * 0.88, h: H * 0.965 - lowerTop } : null,
    body: { x: 0, y: 0, w: W, h: p916 ? subY - subH * 0.58 : subY - subH * 0.55 }
  }
}
/** 版式表的坐标：横屏用 land，竖屏用 port（都是画面比例 [x, y, w, h]）；3:4 / 1:1 用 port 并把 9:16 的字幕带空出来的那段压回去 */
export function specBox(land: number[], port: number[], g: Geo): Box {
  if (g.land) return { x: land[0]! * g.W, y: land[1]! * g.H, w: land[2]! * g.W, h: land[3]! * g.H }
  if (g.p916) return { x: port[0]! * g.W, y: port[1]! * g.H, w: port[2]! * g.W, h: port[3]! * g.H }
  const k = 0.86
  return { x: port[0]! * g.W, y: port[1]! * g.H * k, w: port[2]! * g.W, h: port[3]! * g.H * k }
}

// ── 文字 ─────────────────────────────────────────────────────────────
export type TOpt = {
  family?: string
  weight?: number
  color?: string
  align?: CanvasTextAlign
  base?: CanvasTextBaseline
  stroke?: string
  sw?: number
  italic?: boolean
  shadow?: string
  blur?: number
  alpha?: number
  spacing?: number
}
export function setFont(c: Ctx, size: number, o: TOpt = {}): void {
  c.font = `${o.italic ? 'italic ' : ''}${o.weight ?? 700} ${Math.max(1, size).toFixed(1)}px ${o.family ? `"${o.family}", ` : ''}"Noto Sans SC", sans-serif`
}
export function tw(c: Ctx, s: string, size: number, o: TOpt = {}): number {
  setFont(c, size, o)
  return c.measureText(s).width + (o.spacing ?? 0) * size * Math.max(0, Array.from(s).length - 1)
}
export function fitSize(c: Ctx, s: string, size: number, maxW: number, o: TOpt = {}): number {
  const w = tw(c, s, size, o)
  return w > maxW && w > 0 ? Math.max(size * 0.3, (size * maxW) / w) : size
}
export function txt(c: Ctx, s: string, x: number, y: number, size: number, o: TOpt = {}): void {
  if (!s) return
  c.save()
  setFont(c, size, o)
  c.textAlign = o.align ?? 'left'
  c.textBaseline = o.base ?? 'middle'
  if (o.alpha !== undefined) c.globalAlpha *= o.alpha
  if (o.shadow) {
    c.shadowColor = o.shadow
    c.shadowBlur = o.blur ?? size * 0.25
    c.shadowOffsetY = (o.blur ?? size * 0.25) * 0.25
  }
  if (o.spacing) {
    const chars = Array.from(s)
    const total = tw(c, s, size, o)
    let px = o.align === 'center' ? x - total / 2 : o.align === 'right' ? x - total : x
    c.textAlign = 'left'
    for (const ch of chars) {
      if (o.stroke) {
        c.lineJoin = 'round'
        c.lineWidth = o.sw ?? size * 0.12
        c.strokeStyle = o.stroke
        c.strokeText(ch, px, y)
      }
      c.fillStyle = o.color ?? '#111'
      c.fillText(ch, px, y)
      px += c.measureText(ch).width + o.spacing * size
    }
  } else {
    if (o.stroke) {
      c.lineJoin = 'round'
      c.lineWidth = o.sw ?? size * 0.12
      c.strokeStyle = o.stroke
      c.strokeText(s, x, y)
    }
    c.fillStyle = o.color ?? '#111'
    c.fillText(s, x, y)
  }
  c.restore()
}
/** **词** 标强调 */
export function marks(s: string): Array<{ t: string; acc: boolean }> {
  const out: Array<{ t: string; acc: boolean }> = []
  const parts = s.split('**')
  parts.forEach((p, i) => {
    if (p) out.push({ t: p, acc: i % 2 === 1 })
  })
  return out
}
export const plainOf = (s: string): string => s.replace(/\*\*/g, '')
/** 一行带强调的字：返回总宽 */
export function txtMark(c: Ctx, s: string, x: number, y: number, size: number, o: TOpt, acc: TOpt): number {
  const segs = marks(s)
  const widths = segs.map((sg) => tw(c, sg.t, size, sg.acc ? { ...o, ...acc } : o))
  const total = widths.reduce((a, b) => a + b, 0)
  let px = o.align === 'center' ? x - total / 2 : o.align === 'right' ? x - total : x
  segs.forEach((sg, i) => {
    txt(c, sg.t, px, y, size, { ...(sg.acc ? { ...o, ...acc } : o), align: 'left' })
    px += widths[i]!
  })
  return total
}
/** 按宽度折行（中文逐字，英文按词） */
export function wrap(c: Ctx, s: string, size: number, maxW: number, o: TOpt = {}, maxLines = 4): string[] {
  const out: string[] = []
  let line = ''
  const tokens = s.match(/[A-Za-z0-9%.$,'-]+|\s+|./gu) ?? []
  for (const tk of tokens) {
    const next = line + tk
    if (line && tw(c, plainOf(next), size, o) > maxW) {
      out.push(line.trim())
      line = tk.trim()
      if (out.length >= maxLines) break
    } else line = next
  }
  if (line.trim() && out.length < maxLines) out.push(line.trim())
  return out
}
export function rr(c: Ctx, b: Box, r: number): void {
  const k = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  c.beginPath()
  c.moveTo(b.x + k, b.y)
  c.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, k)
  c.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, k)
  c.arcTo(b.x, b.y + b.h, b.x, b.y, k)
  c.arcTo(b.x, b.y, b.x + b.w, b.y, k)
  c.closePath()
}
export function shapePath(c: Ctx, b: Box, circle: boolean, r: number): void {
  if (circle) {
    c.beginPath()
    c.arc(cx(b), cy(b), Math.min(b.w, b.h) / 2, 0, Math.PI * 2)
  } else rr(c, b, r)
}
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

// ── 笔：每种风格自己的外观（实现在 pushStyles.ts） ────────────────────
export type ChipKind = 'plain' | 'chip' | 'tag' | 'hi' | 'big' | 'note' | 'outline'
/** family / spacing：换这一处字的字体、字距（叙事排版 风格9–17 一种风格里混用标题字和等宽字） */
export type ChipOpt = { kind?: ChipKind; align?: 'left' | 'center' | 'right'; acc?: boolean; weight?: number; rot?: number; alpha?: number; color?: string; family?: string; spacing?: number }
export type BoxOpt = { fill?: 'card' | 'soft' | 'accent' | 'none'; hi?: boolean; r?: number; dash?: boolean }
export type LineOpt = { color?: string; w?: number; dash?: boolean; arrow?: boolean; seed?: number }
export interface Pen {
  ink: string
  sub: string
  accent: string
  accent2: string
  soft: string
  paper: string
  card: string
  family: string
  head: string
  mono: string
  /** 整屏背景（主画面缩成小窗 / 被推开时看到的底） */
  bg(c: Ctx, g: Geo, t: number): void
  /** 小窗外框：窗里的主画面已经画好 */
  winFrame(c: Ctx, b: Box, circle: boolean, g: Geo, t: number, seed: number): void
  /** 窗下的投影 / 底座（画主画面之前） */
  winBack(c: Ctx, b: Box, circle: boolean, g: Geo): void
  /** 文字容器：返回占位框 */
  chip(c: Ctx, s: string, x: number, y: number, size: number, o: ChipOpt): Box
  /** MG 演示的面板底 */
  stage(c: Ctx, b: Box, g: Geo, t: number): void
  box(c: Ctx, b: Box, u: number, o?: BoxOpt): void
  line(c: Ctx, pts: Array<[number, number]>, u: number, o?: LineOpt): void
  icon(c: Ctx, name: string, x: number, y: number, s: number, u: number, color?: string): void
  /** 字幕的字（外观；排法由字幕表定） */
  subText(c: Ctx, s: string, x: number, y: number, size: number, o: { align?: CanvasTextAlign; acc?: boolean; alpha?: number; onPic?: boolean }): number
}

// ── 主画面 ───────────────────────────────────────────────────────────
export type Host = { snap: CanvasImageSource; cut: CanvasImageSource | null; box: Box; face: Box; W: number; H: number }
/** 整屏主画面：只铺满（headFrac 0）；返回画布坐标 → 画面坐标的映射，用来算头在画面里的位置 */
function fullMap(h: Host, g: Geo): { s: number; sx: number; sy: number } {
  const src = contentRect(h.box, h.W, h.H)
  const s = Math.max(g.W / Math.max(1, src.w), g.H / Math.max(1, src.h))
  const sw = g.W / s
  const sh = g.H / s
  const fcx = clamp(h.face.x + h.face.w / 2, src.x, src.x + src.w)
  const sx = clamp(fcx - 0.5 * sw, src.x, src.x + src.w - sw)
  const sy = clamp(h.face.y + h.face.h / 2 - 0.4 * sh, src.y, src.y + src.h - sh)
  return { s, sx, sy }
}
export function faceInFull(h: Host, g: Geo): Box {
  const m = fullMap(h, g)
  return { x: (h.face.x - m.sx) * m.s, y: (h.face.y - m.sy) * m.s, w: h.face.w * m.s, h: h.face.h * m.s }
}
export function drawHostFull(c: Ctx, h: Host, g: Geo, cut = false): void {
  const img = cut ? h.cut : h.snap
  if (!img) return
  drawHostFramed(c, img, h.box, h.W, h.H, h.face, { x: 0, y: 0, w: g.W, h: g.H }, 0, 0.1, 1)
}
/** 主画面装进一块区域（小窗 / 被推开后剩下的那块）：按头取景，头顶不留大空白 */
export function drawHostIn(c: Ctx, h: Host, _g: Geo, win: Box, headFrac: number, headroom = 0.08): void {
  drawHostFramed(c, h.snap, h.box, h.W, h.H, h.face, win, headFrac, headroom, 1)
}
export function faceInWin(win: Box, headFrac: number): Box {
  const hh = win.h * headFrac
  const fh = hh / 1.5
  return { x: cx(win) - fh * 0.4, y: win.y + win.h * 0.08 + fh * 0.5, w: fh * 0.8, h: fh }
}
export { headFracOf }

// ── 推入 ─────────────────────────────────────────────────────────────
export type From = 'top' | 'bottom' | 'left' | 'right'
export type PushSpec = {
  id: string
  name: string
  from: From
  /** split：素材占一块、主画面被推到剩下那块；full：整屏换成素材；inset：主画面不动，素材推进来盖住一块 */
  mode: 'split' | 'full' | 'inset'
  ratio: number
  ease: EaseName
  dur: number
  /** 交界溶解带（占短边） */
  seam: number
  /** 推进来时的小角度（度），落定回正 */
  tilt?: number
  /** 推进来时的运动模糊（px@1080） */
  blur?: number
  /** 主画面被推开时的视差（0 = 跟着走，1 = 不动） */
  lag?: number
  /** inset 的边距（占短边） */
  margin?: number
}
export type PushMode = { mode: 'split' | 'full' | 'inset'; from: From }
/** 9:16 字幕带的上下沿（含一点余量） */
export function subBand916(g: Geo): { top: number; bot: number } {
  const gap = g.S * 0.015
  return { top: g.subY - g.subH * 0.58 - gap, bot: g.subY + g.subH * 0.58 + gap }
}
/**
 * 9:16 上下推入的面板不能压在字幕底下（2026-12-10 用户反馈：字幕遮住了 MG 演示）：
 * - 从下推入：面板只占字幕下沿以下；放不下就缩小（最多缩四分之一）；还放不下就改成从上推入、占字幕上沿以上；
 * - 从上推入：面板下沿不超过字幕上沿；放不下就缩小（最多缩四分之一）；还放不下就改到字幕下方，再不行就压到字幕上沿为止。
 * 整屏切换不改（面板里的演示由 paintDemoPanel 避开字幕带）；其他画幅不改。
 */
export function fitPushSpec(spec: PushSpec, g: Geo): PushSpec {
  if (!g.p916) return spec
  const { mode, from } = pushModeOf(spec, g)
  if (mode === 'full' || (from !== 'top' && from !== 'bottom')) return spec
  const band = subBand916(g)
  const len0 = g.H * spec.ratio
  const roomBelow = g.H - band.bot
  const roomAbove = band.top
  if (from === 'bottom') {
    if (len0 <= roomBelow) return spec
    if (len0 * 0.75 <= roomBelow) return { ...spec, ratio: roomBelow / g.H }
    return { ...spec, from: 'top', ratio: Math.min(len0, roomAbove) / g.H }
  }
  if (len0 <= roomAbove) return spec
  if (len0 * 0.75 <= roomAbove) return { ...spec, ratio: roomAbove / g.H }
  if (len0 * 0.75 <= roomBelow) return { ...spec, from: 'bottom', ratio: Math.min(len0, roomBelow) / g.H }
  return { ...spec, ratio: roomAbove / g.H }
}
/** 竖着的画幅只有上下推入：左右推入改成整屏切换 */
export function pushModeOf(spec: PushSpec, g: Geo): PushMode {
  if (g.tall && (spec.from === 'left' || spec.from === 'right')) return { mode: 'full', from: spec.from }
  return { mode: spec.mode, from: spec.from }
}
let pushCanvas: HTMLCanvasElement | null = null
function offscreen(W: number, H: number): { cv: HTMLCanvasElement; g: Ctx } | null {
  if (typeof document === 'undefined') return null
  pushCanvas ??= document.createElement('canvas')
  if (pushCanvas.width !== Math.round(W) || pushCanvas.height !== Math.round(H)) {
    pushCanvas.width = Math.round(W)
    pushCanvas.height = Math.round(H)
  }
  const g = pushCanvas.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.clearRect(0, 0, W, H)
  return { cv: pushCanvas, g }
}
let pushCanvas2: HTMLCanvasElement | null = null
function offscreen2(W: number, H: number): { cv: HTMLCanvasElement; g: Ctx } | null {
  if (typeof document === 'undefined') return null
  pushCanvas2 ??= document.createElement('canvas')
  if (pushCanvas2.width !== Math.round(W) || pushCanvas2.height !== Math.round(H)) {
    pushCanvas2.width = Math.round(W)
    pushCanvas2.height = Math.round(H)
  }
  const g = pushCanvas2.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.clearRect(0, 0, W, H)
  return { cv: pushCanvas2, g }
}
/** 推入时主画面那一块的信息：final = 推到底（p = 1）时主画面那块；p = 缓动后的进度 */
export type PushHostInfo = { final: Box | null; p: number; mode: 'split' | 'full' | 'inset' }
/**
 * 画一次推入：p0 0→1 是推进来的进度（推出时由调用方反着给）。
 * drawHost(box, shift, info)：主画面画进这块；drawPanel(ctx, box)：素材 / MG 画进这块。
 *
 * 交界溶解（2026-12-09 修）：
 * - 原来溶解带一半落在主画面那块的外面，那半条带子底下只有背景，看起来是一条发灰 / 发白的缝。
 *   现在主画面那块往面板那边多画半条溶解带宽，面板的渐变正好盖在主画面上；
 * - 整屏切换（full）的溶解带放在面板前沿外面，推到底时整条带子在画面外，不会在画面边上留一条半透明；
 * - 渐变用缓入缓出的几档（不是一条直线），交界更柔；
 * - 带倾斜的推入按角度放大一点再转，转的时候角上不露背景；带运动模糊的先垫一层清楚的再叠模糊，屏幕边上不漏底；
 * - 左右推开（split）的面板上下铺满画面（原来只到字幕带上沿，字幕带那一截露背景）。
 */
export function paintPush(c: Ctx, g: Geo, spec: PushSpec, p0: number, drawHost: (box: Box | null, shift: { x: number; y: number }, info: PushHostInfo) => void, drawPanel: (cc: Ctx, box: Box) => void): void {
  const { mode, from } = pushModeOf(spec, g)
  const p = E[spec.ease](p0)
  const { W, H, S } = g
  const seam = Math.max(2, spec.seam * S)
  const ov = seam * 0.5
  const vert = from === 'top' || from === 'bottom'
  const lag = spec.lag ?? 0
  let panel: Box
  let host: Box | null
  let final: Box | null = null
  let shift = { x: 0, y: 0 }
  if (mode === 'full') {
    panel = { x: 0, y: 0, w: W, h: H }
    const d = (1 - p) * (vert ? H : W)
    if (from === 'top') panel.y = -d
    else if (from === 'bottom') panel.y = d
    else if (from === 'left') panel.x = -d
    else panel.x = d
    const k = (1 - lag) * p
    shift = { x: from === 'left' ? W * k : from === 'right' ? -W * k : 0, y: from === 'top' ? H * k : from === 'bottom' ? -H * k : 0 }
    host = p < 1 ? { x: 0, y: 0, w: W, h: H } : null
  } else {
    const len = (vert ? H : W) * spec.ratio
    const m = mode === 'inset' ? (spec.margin ?? 0.04) * S : 0
    const sideH = mode === 'inset' ? g.body.h - m : H
    if (from === 'top') panel = { x: m, y: m - (1 - p) * (len + m), w: W - m * 2, h: len - m }
    else if (from === 'bottom') panel = { x: m, y: H - len + (1 - p) * (len + m), w: W - m * 2, h: len - m }
    else if (from === 'left') panel = { x: m - (1 - p) * (len + m), y: m, w: len - m, h: sideH }
    else panel = { x: W - len + (1 - p) * (len + m), y: m, w: len - m, h: sideH }
    if (mode === 'inset') host = { x: 0, y: 0, w: W, h: H }
    else {
      // 主画面那块往面板方向多画 ov（半条溶解带），面板的渐变盖在主画面上；夹在画面里
      const at = (k: number): Box => {
        const e = Math.max(0, k - ov)
        return from === 'top' ? { x: 0, y: e, w: W, h: H - e } : from === 'bottom' ? { x: 0, y: 0, w: W, h: H - e } : from === 'left' ? { x: e, y: 0, w: W - e, h: H } : { x: 0, y: 0, w: W - e, h: H }
      }
      host = at(p * len)
      final = at(len)
    }
  }
  drawHost(host, shift, { final, p, mode })
  const off = offscreen(W, H)
  // 溶解带：推开 / 盖入时一半在面板里、一半在面板外（外面那半盖在主画面上）；整屏切换时整条在面板前沿外面
  const ext = mode === 'inset' ? 0 : mode === 'full' ? seam : ov
  const pb: Box = { ...panel }
  if (from === 'top') pb.h += ext
  else if (from === 'bottom') {
    pb.y -= ext
    pb.h += ext
  } else if (from === 'left') pb.w += ext
  else {
    pb.x -= ext
    pb.w += ext
  }
  if (!off) {
    drawPanel(c, pb)
    return
  }
  const og = off.g
  const a = spec.tilt && p < 1 ? ((spec.tilt * Math.PI) / 180) * (1 - p) : 0
  const blurPx = spec.blur && p < 0.98 ? spec.blur * g.u * (1 - p) : 0
  const paintInto = (gg: Ctx): void => {
    gg.save()
    if (a) {
      // 转过的矩形要盖住原来那块：放大 cos + sin × 长短边比
      const sc = Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)) * Math.max(pb.w / Math.max(1, pb.h), pb.h / Math.max(1, pb.w))
      gg.translate(cx(pb), cy(pb))
      gg.rotate(a)
      gg.scale(sc, sc)
      gg.translate(-cx(pb), -cy(pb))
    }
    drawPanel(gg, pb)
    gg.restore()
  }
  if (blurPx > 0.5) {
    // 先画清楚的一层垫底，再把模糊的叠上去：模糊在屏幕边上不会变透明
    const o2 = offscreen2(W, H)
    if (o2) {
      paintInto(o2.g)
      og.drawImage(o2.cv, 0, 0)
      og.filter = `blur(${blurPx.toFixed(1)}px)`
      og.drawImage(o2.cv, 0, 0)
      og.filter = 'none'
    } else paintInto(og)
  } else paintInto(og)
  og.globalCompositeOperation = 'destination-in'
  let gr: CanvasGradient
  if (from === 'top') {
    const y1 = pb.y + pb.h
    gr = og.createLinearGradient(0, y1 - seam, 0, y1)
  } else if (from === 'bottom') {
    gr = og.createLinearGradient(0, pb.y + seam, 0, pb.y)
  } else if (from === 'left') {
    const x1 = pb.x + pb.w
    gr = og.createLinearGradient(x1 - seam, 0, x1, 0)
  } else gr = og.createLinearGradient(pb.x + seam, 0, pb.x, 0)
  // 缓入缓出（smoothstep）的几档，交界没有硬边
  for (const t of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]) gr.addColorStop(t, `rgba(0,0,0,${(1 - t * t * (3 - 2 * t)).toFixed(3)})`)
  og.fillStyle = gr
  og.fillRect(0, 0, W, H)
  if (mode === 'inset') {
    // inset 的另外三条边也软一点
    const soft = seam * 0.35
    const g2 = vert ? og.createLinearGradient(pb.x, 0, pb.x + pb.w, 0) : og.createLinearGradient(0, pb.y, 0, pb.y + pb.h)
    const len2 = vert ? pb.w : pb.h
    const k = clamp(soft / Math.max(1, len2), 0, 0.3)
    g2.addColorStop(0, 'rgba(0,0,0,0)')
    g2.addColorStop(k, 'rgba(0,0,0,1)')
    g2.addColorStop(1 - k, 'rgba(0,0,0,1)')
    g2.addColorStop(1, 'rgba(0,0,0,0)')
    og.fillStyle = g2
    og.fillRect(0, 0, W, H)
  }
  og.globalCompositeOperation = 'source-over'
  c.drawImage(off.cv, 0, 0)
}

// ── 主画面取景（换版式、推入时连续变化） ─────────────────────────────
/** 源画面（画布坐标）里取的那块 */
export type Crop = { sx: number; sy: number; sw: number; sh: number }
/** 整屏主画面的取法（和 faceInFull 同一套） */
export function cropFull(h: Host, g: Geo): Crop {
  const m = fullMap(h, g)
  return { sx: m.sx, sy: m.sy, sw: g.W / m.s, sh: g.H / m.s }
}
/**
 * 主画面装进 win 按头取景的取法（和 hostFraming.drawHostFramed 不垫模糊那一支同一套算法）；
 * 窗口太宽、要两边垫模糊那种返回 null（调用方退回 drawHostFramed）。
 */
export function cropWin(h: Host, win: Box, headFrac: number, headroom: number): Crop | null {
  const src = contentRect(h.box, h.W, h.H)
  const {x:sx,y:sy,w:sw,h:sh} = solveHostCrop(src,win,h.face,{headFrac,headroom,faceAt:headFrac===0?.4:undefined})
  if (sx < src.x-.001 || sy < src.y-.001 || sx+sw > src.x+src.w+.001 || sy+sh > src.y+src.h+.001) return null
  return {sx,sy,sw,sh}
}
export const lerpCrop = (a: Crop, b: Crop, t: number): Crop => ({ sx: lerp(a.sx, b.sx, t), sy: lerp(a.sy, b.sy, t), sw: lerp(a.sw, b.sw, t), sh: lerp(a.sh, b.sh, t) })
/** 取法改成和窗口一样的宽高比（绕中心，面积按长边），夹在源画面有画的那块里，再画进窗口 */
export function drawCrop(c: Ctx, img: CanvasImageSource, h: Host, crop: Crop, win: Box): void {
  const src = contentRect(h.box, h.W, h.H)
  const ar = win.w / Math.max(1, win.h)
  const ccx = crop.sx + crop.sw / 2
  const ccy = crop.sy + crop.sh / 2
  let sh = Math.sqrt((crop.sw * crop.sh) / ar)
  let sw = sh * ar
  if (sw > src.w) {
    sw = src.w
    sh = sw / ar
  }
  if (sh > src.h) {
    sh = src.h
    sw = sh * ar
  }
  const sx = clamp(ccx - sw / 2, src.x, src.x + src.w - sw)
  const sy = clamp(ccy - sh / 2, src.y, src.y + src.h - sh)
  c.drawImage(img, sx, sy, sw, sh, win.x, win.y, win.w, win.h)
}

// ── 画面缩放（关键词 / 重点词 / 核心句出现时） ───────────────────────
export type ZoomKind = 'punch' | 'push' | 'bump2' | 'pulse' | 'snap' | 'creep' | 'whip' | 'steps' | 'pull' | 'spring' | 'heart' | 'sway' | 'focus' | 'hold' | 'rack'
export type ZoomSpec = { id: string; name: string; kind: ZoomKind; amt: number; dur: number }
/** lt：从触发起的秒数；返回缩放倍数和一点点位移（画面比例） */
export function zoomAt(z: ZoomSpec, lt: number): { k: number; dx: number; dy: number; rot: number } {
  if (lt < 0) return { k: 1, dx: 0, dy: 0, rot: 0 }
  const a = z.amt
  const p = lt / Math.max(0.05, z.dur)
  let k = 1
  let dx = 0
  let rot = 0
  switch (z.kind) {
    case 'punch': k = 1 + a * (p < 0.18 ? E.out(p / 0.18) : 1 - E.inOut((p - 0.18) / 0.82) * 0.65); break
    case 'push': k = 1 + a * E.inOut(p); break
    case 'bump2': k = 1 + a * (p < 0.5 ? E.back(p * 2) * 0.55 : 0.55 + E.back((p - 0.5) * 2) * 0.45); break
    case 'pulse': k = 1 + a * Math.sin(Math.PI * c01(p)); break
    case 'snap': k = 1 + a * (p < 0.06 ? 0 : 1); break
    case 'creep': k = 1 + a * c01(p) * 0.6 + a * 0.4 * E.out(p * 3); break
    case 'whip': k = 1 + a * E.expo(p); dx = (1 - E.expo(p)) * 0.04; rot = (1 - E.expo(p)) * -0.02; break
    case 'steps': k = 1 + a * (Math.min(3, Math.floor(c01(p) * 3.999)) / 3) * (1 + 0.04 * Math.sin(lt * 9) * (1 - c01(p))); break
    case 'pull': k = 1 + a * (1 - E.out(p)); break
    case 'spring': k = 1 + a * E.spring(p); break
    case 'heart': k = 1 + a * 0.5 * (Math.max(0, Math.sin(lt * 7.5)) ** 6) * (1 - c01(p)) + a * 0.5 * E.out(p); break
    case 'sway': k = 1 + a * E.out(p); rot = Math.sin(lt * 1.6) * 0.012 * (1 - c01(p) * 0.5); break
    case 'focus': k = 1 + a * E.quint(p); dx = 0; break
    case 'hold': k = 1 + a * (p < 0.12 ? E.back(p / 0.12) : 1); break
    case 'rack': k = 1 + a * (p < 0.3 ? E.out(p / 0.3) * 1.25 : 1.25 - 0.25 * E.inOut((p - 0.3) / 0.7)); break
  }
  return { k, dx, dy: 0, rot }
}

// ── 文字入场（含缩放动画） ───────────────────────────────────────────
export type Ent = 'pop' | 'zoom' | 'punch' | 'rise' | 'drop' | 'left' | 'right' | 'type' | 'blur' | 'stamp' | 'swing' | 'fade' | 'stretch' | 'flip' | 'wipe'
/** p：入场进度 0→1；q：出场进度 0→1。draw(reveal) 里 reveal 是逐字显示的比例 */
export function withEnt(c: Ctx, ent: Ent, p: number, q: number, x: number, y: number, u: number, draw: (reveal: number) => void): void {
  if (p <= 0 || q >= 1) return
  c.save()
  const a = c01(p * 2.2) * (1 - E.in(q))
  c.globalAlpha *= a
  c.translate(x, y)
  let reveal = 1
  const qq = E.in(q)
  switch (ent) {
    case 'pop': { const k = E.back(p); c.scale(k, k); break }
    case 'zoom': { const k = lerp(1.9, 1, E.expo(p)); c.scale(k, k); break }
    case 'punch': { const k = lerp(0.6, 1, E.back(p)) * (1 + 0.12 * Math.sin(Math.PI * c01((p - 0.6) / 0.4))); c.scale(k, k); break }
    case 'rise': c.translate(0, (1 - E.out(p)) * 70 * u); break
    case 'drop': c.translate(0, -(1 - E.back(p)) * 90 * u); break
    case 'left': c.translate(-(1 - E.out(p)) * 220 * u, 0); break
    case 'right': c.translate((1 - E.out(p)) * 220 * u, 0); break
    case 'type': reveal = c01(p * 1.05); break
    case 'blur': c.filter = `blur(${((1 - E.out(p)) * 14 * u).toFixed(1)}px)`; { const k = lerp(1.15, 1, E.out(p)); c.scale(k, k) } break
    case 'stamp': { const k = lerp(2.6, 1, E.out(c01(p * 1.3))); c.scale(k, k); break }
    case 'swing': c.rotate((1 - E.back(p)) * -0.45); break
    case 'fade': break
    case 'stretch': c.scale(lerp(0.15, 1, E.back(p)), 1); break
    case 'flip': c.scale(1, Math.max(0.02, E.out(p))); break
    case 'wipe': reveal = E.out(p); break
  }
  if (qq > 0) {
    c.translate(0, -qq * 30 * u)
  }
  c.translate(-x, -y)
  draw(reveal)
  c.restore()
}
export const cut = (s: string, r: number): string => {
  if (r >= 1) return s
  const a = Array.from(s)
  return a.slice(0, Math.ceil(a.length * c01(r))).join('')
}

// ── 版式数据 ─────────────────────────────────────────────────────────
export type WinSpec = { id: string; name: string; shape: 'rect' | 'circle'; land: number[]; port: number[]; r?: number }
export type KwKind = 'sides' | 'sideStack' | 'overHead' | 'behind' | 'behind2' | 'behindV' | 'arcTop' | 'arcBot' | 'orbit' | 'corners' | 'edgeV' | 'underWin' | 'leader' | 'stampLow' | 'ticker' | 'frameTB' | 'lowerBig' | 'beside' | 'diag' | 'chin'
export type KwSpec = { id: string; name: string; kind: KwKind; ent: Ent; size?: number; chip?: ChipKind }
export type ListKind = 'row' | 'col' | 'stairs' | 'grid' | 'pyramid' | 'fan' | 'around' | 'split' | 'numbered' | 'zigzag' | 'radial' | 'brace' | 'equation' | 'vs' | 'cloud' | 'dots' | 'stack' | 'ladder'
export type ListSpec = { id: string; name: string; kind: ListKind; ent: Ent; chip?: ChipKind; stagger?: number }
export type QuoteKind = 'center' | 'lower3' | 'behindKey' | 'twoSize' | 'splitSides' | 'vertical' | 'wordPop' | 'sweep' | 'boxed' | 'marks' | 'underWin' | 'besideWin' | 'type' | 'sizes' | 'band' | 'kinetic' | 'overHead'
export type QuoteSpec = { id: string; name: string; kind: QuoteKind; ent: Ent }
export type SubKind = 'plain' | 'karaoke' | 'pop' | 'type' | 'accentBig' | 'chips' | 'slide' | 'stack' | 'underline' | 'bar' | 'bounce' | 'fadeWords' | 'twoLine' | 'wipe' | 'outline' | 'box' | 'side'
export type SubSpec = { id: string; name: string; kind: SubKind }
export type DemoKind = 'steps' | 'check' | 'timeline' | 'calendar' | 'progress' | 'bigNum' | 'compare' | 'pyramid' | 'matrix' | 'cycle' | 'curve' | 'bars' | 'timer' | 'flow' | 'quote' | 'code' | 'candle' | 'books' | 'mindmap' | 'habit' | 'question' | 'stream'
export type DemoSpec = { id: string; name: string; kind: DemoKind }
export type DemoData = { title?: string; items?: string[]; nums?: number[]; a?: string; b?: string; note?: string; unit?: string; hi?: number }

export type StyleDef = {
  number: number
  name: string
  oneLine: string
  pen: Pen
  wins: WinSpec[]
  kws: KwSpec[]
  lists: ListSpec[]
  quotes: QuoteSpec[]
  subs: SubSpec[]
  pushes: PushSpec[]
  zooms: ZoomSpec[]
  demos: DemoSpec[]
  /** 默认：字幕排法、缩放、9:16 字幕下方补位的关键词排法 */
  subDefault: string
  zoomDefault: string
  lowerKw: string
  /** 主画面小窗之间换位用时 */
  morph: number
}

// ── 文字摆法（关键词 / 并列词 / 重点句） ─────────────────────────────
export type Anchor = {
  g: Geo
  pen: Pen
  /** 头在画面里的框 */
  face: Box
  /** 小窗（主画面整屏时为 null） */
  win: Box | null
  circle: boolean
  /** 除去主画面 / 小窗 / 字幕带后最大的空区 */
  free: Box
  seed: number
  t: number
}
export function freeZone(g: Geo, win: Box | null, face: Box): Box {
  const body = g.body
  const m = g.S * 0.04
  if (win) {
    const cands: Box[] = [
      { x: m, y: m, w: win.x - m * 2, h: body.h - m * 2 },
      { x: win.x + win.w + m, y: m, w: g.W - (win.x + win.w) - m * 2, h: body.h - m * 2 },
      { x: m, y: m, w: g.W - m * 2, h: win.y - m * 2 },
      { x: m, y: win.y + win.h + m, w: g.W - m * 2, h: body.h - (win.y + win.h) - m * 2 }
    ].filter((b) => b.w > g.S * 0.15 && b.h > g.S * 0.1)
    cands.sort((a, b) => b.w * b.h - a.w * a.h)
    return cands[0] ?? { x: m, y: m, w: g.W - m * 2, h: g.S * 0.2 }
  }
  if (g.land) {
    const left = face.x + face.w / 2 > g.W / 2
    const span = g.W * 0.4
    return left ? { x: m * 1.5, y: body.h * 0.12, w: span, h: body.h * 0.76 } : { x: g.W - span - m * 1.5, y: body.h * 0.12, w: span, h: body.h * 0.76 }
  }
  // 竖屏整屏：头顶上方那块
  const top = Math.max(g.S * 0.2, face.y - face.h * 0.7)
  return { x: m, y: m * 2, w: g.W - m * 2, h: top - m * 2 }
}
type Placed = { draw: (c: Ctx) => void; behind?: boolean }
const sizeOf = (a: Anchor, k: number): number => a.g.S * 0.075 * k
/** 关键词摆法：返回要画的东西（behind = 画在人后面） */
export function placeKw(a: Anchor, spec: KwSpec, words0: string[], p: number, q: number, lt: number): Placed[] {
  const words = words0.filter(Boolean)
  if (!words.length) return []
  const { g, pen, face } = a
  const u = g.u
  const k = spec.size ?? 1
  const chip = spec.chip ?? 'chip'
  const out: Placed[] = []
  const one = (s: string, x: number, y: number, size: number, o: ChipOpt, delay = 0, behind = false): void => {
    const pp = c01((p * 1.4 - delay) / 1)
    out.push({ behind, draw: (c) => withEnt(c, spec.ent, pp, q, x, y, u, (r) => void pen.chip(c, cut(s, r), x, y, size, o)) })
  }
  const fcx = cx(face)
  const fcy = cy(face)
  const ref = a.win ?? { x: face.x - face.w * 0.9, y: face.y - face.h * 0.8, w: face.w * 2.8, h: face.h * 3.2 }
  const gap = g.S * 0.03
  switch (spec.kind) {
    case 'sides': {
      const [l, r] = words.length > 1 ? [words[0]!, words[1]!] : [Array.from(words[0]!).slice(0, Math.ceil(Array.from(words[0]!).length / 2)).join(''), Array.from(words[0]!).slice(Math.ceil(Array.from(words[0]!).length / 2)).join('')]
      // 小窗时贴着窗外的左右两边（不压进窗里），整屏时贴着头的两侧
      const L0 = a.win ? a.win.x - gap : face.x - face.w * 0.35
      const R0 = a.win ? a.win.x + a.win.w + gap : face.x + face.w * 1.35
      const yy = a.win ? cy(a.win) : fcy
      const lw = Math.max(g.S * 0.08, L0 - gap)
      const rw = Math.max(g.S * 0.08, g.W - R0 - gap)
      // 字号按两侧实际剩下的宽度定（竖屏头两侧很窄），中文约一字一个字号宽，加上容器左右留白
      const n = Math.max(Array.from(l).length, Array.from(r).length, 1)
      const size = Math.min(sizeOf(a, k * 1.25), face.h * 0.55, Math.min(lw, rw) / (n + 1.6))
      const xl = Math.max(L0, size * (Array.from(l).length + 1.2))
      const xr = Math.min(R0, g.W - size * (Array.from(r).length + 1.2))
      one(l, xl, yy, size, { kind: chip, align: 'right' })
      one(r, xr, yy, size, { kind: chip, align: 'left', acc: true }, 0.12)
      break
    }
    case 'sideStack': {
      // 放在头旁边空得多的那一侧；字号按那一侧剩下的宽度定，不出画
      const w0 = a.win
      const left = w0 ? w0.x > g.W - (w0.x + w0.w) : fcx > g.W / 2
      const x = w0 ? (left ? w0.x - gap : w0.x + w0.w + gap) : left ? face.x - face.w * 0.5 : face.x + face.w * 1.5
      const room = (left ? x : g.W - x) - g.S * 0.03
      const n = Math.max(...words.slice(0, 4).map((w) => Array.from(w).length), 1)
      const size = Math.min(sizeOf(a, k), face.h * 0.42, room / (n + 1.4))
      words.slice(0, 4).forEach((w, i) => one(w, x, fcy - ((words.length - 1) / 2 - i) * size * 1.45, size, { kind: chip, align: left ? 'right' : 'left', acc: i === 0 }, i * 0.12))
      break
    }
    case 'overHead': one(words[0]!, fcx, Math.max(g.S * 0.08, face.y - face.h * 0.75), Math.min(sizeOf(a, k * 1.1), g.W * 0.08), { kind: chip, align: 'center', acc: true }); break
    case 'behind': {
      const s = words[0]!
      const size = Math.min((g.W * 0.92) / Math.max(1, Array.from(s).length), g.H * (g.land ? 0.42 : 0.2)) * k
      one(s, g.W / 2, face.y + face.h * 0.15, size, { kind: 'big', align: 'center', acc: true }, 0, true)
      break
    }
    case 'behind2': {
      const s1 = words[0]!
      const s2 = words[1] ?? ''
      const n = Math.max(Array.from(s1).length, Array.from(s2).length, 1)
      const size = Math.min((g.W * 0.9) / n, g.H * (g.land ? 0.3 : 0.14)) * k
      one(s1, g.W / 2, face.y - size * 0.15, size, { kind: 'big', align: 'center' }, 0, true)
      if (s2) one(s2, g.W / 2, face.y + size * 0.95, size, { kind: 'big', align: 'center', acc: true }, 0.15, true)
      break
    }
    case 'behindV': {
      const s = words[0]!
      const chars = Array.from(s).slice(0, 6)
      const size = Math.min((g.body.h * 0.86) / chars.length, g.W * 0.2) * k
      const half = Math.ceil(chars.length / 2)
      chars.forEach((ch, i) => {
        const left = i < half
        const x = left ? fcx - face.w * 1.2 : fcx + face.w * 1.2
        const y = g.body.h * 0.12 + ((left ? i : i - half) + 0.5) * size * 1.02
        one(ch, x, y, size, { kind: 'big', align: 'center', acc: !left }, i * 0.06, true)
      })
      break
    }
    case 'arcTop':
    case 'arcBot': {
      const s = words.join(' · ')
      const chars = Array.from(s)
      const rc = a.win && a.circle ? Math.min(a.win.w, a.win.h) / 2 + gap * 1.4 : face.w * 1.25
      const ccx = a.win ? cx(a.win) : fcx
      const ccy = a.win ? cy(a.win) : fcy
      const size = Math.min(sizeOf(a, k * 0.7), (rc * 2.4) / Math.max(4, chars.length))
      const span = Math.min(Math.PI * 0.9, (chars.length * size * 1.05) / rc)
      const top = spec.kind === 'arcTop'
      chars.forEach((ch, i) => {
        const ang = (top ? -Math.PI / 2 : Math.PI / 2) + (top ? 1 : -1) * (-span / 2 + (span * (i + 0.5)) / chars.length)
        const x = ccx + Math.cos(ang) * rc
        const y = ccy + Math.sin(ang) * rc
        const pp = c01(p * 1.6 - i * 0.04)
        out.push({
          draw: (c) => withEnt(c, spec.ent, pp, q, x, y, u, () => {
            c.save(); c.translate(x, y); c.rotate(ang + (top ? Math.PI / 2 : -Math.PI / 2)); pen.chip(c, ch, 0, 0, size, { kind: 'plain', align: 'center', acc: i % 4 === 0 }); c.restore()
          })
        })
      })
      break
    }
    case 'orbit': {
      const rc = a.win ? Math.max(a.win.w, a.win.h) / 2 + gap * 2.2 : face.w * 1.6
      const ccx = a.win ? cx(a.win) : fcx
      const ccy = a.win ? cy(a.win) : fcy
      const n = Math.min(5, words.length)
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / n + lt * 0.25
        const x = clamp(ccx + Math.cos(ang) * rc, g.S * 0.1, g.W - g.S * 0.1)
        const y = clamp(ccy + Math.sin(ang) * rc * 0.8, g.S * 0.06, g.body.h - g.S * 0.05)
        one(words[i]!, x, y, sizeOf(a, k * 0.7), { kind: chip, align: 'center', acc: i === 0 }, i * 0.1)
      }
      break
    }
    case 'corners': {
      // 窗外放不下（贴着画面边）就收进窗角里面
      const roomL = ref.x > g.S * 0.22
      const roomR = g.W - (ref.x + ref.w) > g.S * 0.22
      const L: [number, 'left' | 'right'] = roomL ? [ref.x - gap, 'right'] : [ref.x + gap, 'left']
      const R: [number, 'left' | 'right'] = roomR ? [ref.x + ref.w + gap, 'left'] : [ref.x + ref.w - gap, 'right']
      const pts: Array<[number, number, 'left' | 'right']> = [[L[0], ref.y + gap * 1.4, L[1]], [R[0], ref.y + gap * 1.4, R[1]], [L[0], ref.y + ref.h - gap * 1.4, L[1]], [R[0], ref.y + ref.h - gap * 1.4, R[1]]]
      words.slice(0, 4).forEach((w, i) => {
        const [x, y, al] = pts[i]!
        one(w, clamp(x, g.S * 0.04, g.W - g.S * 0.04), clamp(y, g.S * 0.05, g.body.h - g.S * 0.05), sizeOf(a, k * 0.7), { kind: chip, align: al, acc: i === 0 }, i * 0.1)
      })
      break
    }
    case 'edgeV': {
      const s = words[0]!
      const chars = Array.from(s).slice(0, 8)
      const size = Math.min(sizeOf(a, k * 0.9), (ref.h * 0.9) / Math.max(1, chars.length))
      // 窗外那一侧放不下一列字时贴着窗内侧排
      const left = cx(ref) > g.W / 2
      const out0 = left ? ref.x - gap - size * 0.6 : ref.x + ref.w + gap + size * 0.6
      const fits = out0 - size * 0.7 > 0 && out0 + size * 0.7 < g.W
      const x = fits ? out0 : left ? ref.x + gap + size * 0.6 : ref.x + ref.w - gap - size * 0.6
      chars.forEach((ch, i) => one(ch, x, ref.y + (i + 0.5) * size * 1.08, size, { kind: chip === 'chip' ? 'plain' : chip, align: 'center', acc: i === 0 }, i * 0.05))
      break
    }
    case 'underWin': one(words.join(' '), cx(ref), Math.min(g.body.h - g.S * 0.05, ref.y + ref.h + gap * 1.6), sizeOf(a, k * 0.75), { kind: chip, align: 'center', acc: true }); break
    case 'chin': one(words[0]!, fcx, Math.min(g.body.h - g.S * 0.09, face.y + face.h * 1.75), sizeOf(a, k * 0.8), { kind: chip, align: 'center', acc: true }); break
    case 'leader': {
      const left = fcx > g.W / 2
      const half = (sizeOf(a, k * 0.85) * (Array.from(words[0]!).length + 1.6)) / 2
      const tx = left ? Math.max(half + g.S * 0.02, face.x - face.w * 2) : Math.min(g.W - half - g.S * 0.02, face.x + face.w * 3)
      const ty = Math.max(g.S * 0.1, face.y - face.h * 0.4)
      const pp = c01(p * 1.3)
      out.push({
        draw: (c) => {
          if (pp <= 0 || q >= 1) return
          c.save(); c.globalAlpha *= 1 - q
          const ex = left ? face.x - face.w * 0.1 : face.x + face.w * 1.1
          pen.line(c, [[tx, ty + sizeOf(a, k * 0.5)], [lerp(tx, ex, E.out(pp)), lerp(ty + sizeOf(a, k * 0.5), face.y + face.h * 0.4, E.out(pp))]], u, { arrow: pp > 0.9, seed: a.seed })
          c.restore()
        }
      })
      one(words[0]!, tx, ty, sizeOf(a, k * 0.85), { kind: chip, align: 'center', acc: true }, 0.2)
      break
    }
    case 'stampLow': {
      const zone = g.lower ?? { x: g.W * 0.05, y: g.body.h * 0.62, w: g.W * 0.42, h: g.body.h * 0.3 }
      const left = fcx > g.W / 2
      const x = g.lower ? cx(zone) : left ? zone.x + zone.w / 2 : g.W - zone.x - zone.w / 2
      one(words[0]!, x, cy(zone), Math.min(sizeOf(a, k * 1.6), zone.h * 0.6), { kind: 'big', align: 'center', acc: true, rot: -0.06 })
      break
    }
    case 'ticker': {
      const y = g.lower ? cy(g.lower) : g.S * 0.09
      const s = words.join('   ·   ') + '   ·   '
      const size = sizeOf(a, k * 0.6)
      out.push({
        draw: (c) => {
          if (p <= 0 || q >= 1) return
          c.save(); c.globalAlpha *= c01(p * 3) * (1 - q)
          const w = tw(c, s, size, { family: pen.head, weight: 800 })
          const off = (lt * g.S * 0.12) % Math.max(1, w)
          for (let x = -off; x < g.W + w; x += w) pen.chip(c, s, x, y, size, { kind: 'plain', align: 'left' })
          c.restore()
        }
      })
      break
    }
    case 'frameTB': {
      const s1 = words[0]!
      const s2 = words[1] ?? words[0]!
      one(s1, cx(ref), Math.max(g.S * 0.06, ref.y - gap * 1.4), sizeOf(a, k * 0.8), { kind: chip, align: 'center' })
      one(s2, cx(ref), Math.min(g.body.h - g.S * 0.05, ref.y + ref.h + gap * 1.4), sizeOf(a, k * 0.8), { kind: chip, align: 'center', acc: true }, 0.12)
      break
    }
    case 'lowerBig': {
      const zone = g.lower ?? a.free
      one(words[0]!, cx(zone), cy(zone) - (words[1] ? zone.h * 0.12 : 0), Math.min(sizeOf(a, k * 1.5), zone.h * 0.45, (zone.w * 0.9) / Math.max(1, Array.from(words[0]!).length)), { kind: 'big', align: 'center', acc: true })
      if (words[1]) one(words[1], cx(zone), cy(zone) + zone.h * 0.25, sizeOf(a, k * 0.55), { kind: chip, align: 'center' }, 0.2)
      break
    }
    case 'beside': {
      const z = a.free
      const size = Math.min(sizeOf(a, k * 1.4), (z.w * 0.9) / Math.max(1, Array.from(words[0]!).length), z.h * 0.35)
      one(words[0]!, cx(z), cy(z) - size * 0.3, size, { kind: 'big', align: 'center', acc: true })
      if (words[1]) one(words[1], cx(z), cy(z) + size * 0.75, size * 0.42, { kind: chip, align: 'center' }, 0.18)
      break
    }
    case 'diag': {
      const z = a.free
      const n = Math.min(4, words.length)
      for (let i = 0; i < n; i++) one(words[i]!, z.x + z.w * (0.25 + (0.5 * i) / Math.max(1, n - 1)), z.y + z.h * (0.2 + (0.6 * i) / Math.max(1, n - 1)), sizeOf(a, k * 0.75), { kind: chip, align: 'center', acc: i === n - 1 }, i * 0.14)
      break
    }
  }
  return out
}
/** 并列词摆法 */
export function placeList(a: Anchor, spec: ListSpec, items0: string[], p: number, q: number, lt: number): Placed[] {
  const items = items0.filter(Boolean).slice(0, 6)
  if (!items.length) return []
  const { g, pen, face } = a
  const u = g.u
  const z = g.lower && spec.kind !== 'around' && spec.kind !== 'split' ? { x: g.lower.x, y: g.lower.y, w: g.lower.w, h: g.lower.h } : a.free
  const n = items.length
  const st = spec.stagger ?? 0.12
  const chip = spec.chip ?? 'chip'
  const out: Placed[] = []
  const maxChars = Math.max(...items.map((s) => Array.from(s).length), 1)
  const base = Math.min(g.S * 0.06, (z.w * 0.8) / Math.max(1, maxChars) / (spec.kind === 'row' ? n * 0.9 : 1))
  const one = (s: string, x: number, y: number, size: number, o: ChipOpt, i: number): void => {
    const pp = c01(p * (1 + n * st) - i * st)
    out.push({ draw: (c) => withEnt(c, spec.ent, pp, q, x, y, u, (r) => void pen.chip(c, cut(s, r), x, y, size, o)) })
  }
  const zx = z.x
  const zy = z.y
  switch (spec.kind) {
    case 'row': items.forEach((s, i) => one(s, zx + z.w * ((i + 0.5) / n), cy(z), base, { kind: chip, align: 'center', acc: i === n - 1 }, i)); break
    case 'col': items.forEach((s, i) => one(s, cx(z), zy + z.h * ((i + 0.5) / n), Math.min(base * 1.1, (z.h / n) * 0.55), { kind: chip, align: 'center', acc: i === 0 }, i)); break
    case 'stairs': items.forEach((s, i) => one(s, zx + z.w * (0.12 + (0.76 * i) / Math.max(1, n - 1)), zy + z.h * (0.85 - (0.7 * i) / Math.max(1, n - 1)), base, { kind: chip, align: 'center', acc: i === n - 1 }, i)); break
    case 'ladder': items.forEach((s, i) => one(s, zx + z.w * (i % 2 ? 0.62 : 0.38), zy + z.h * ((i + 0.5) / n), Math.min(base, (z.h / n) * 0.5), { kind: chip, align: 'center', acc: i === 0 }, i)); break
    case 'grid': {
      const cols = n > 4 ? 3 : 2
      const rows = Math.ceil(n / cols)
      items.forEach((s, i) => one(s, zx + z.w * (((i % cols) + 0.5) / cols), zy + z.h * ((Math.floor(i / cols) + 0.5) / rows), Math.min(base, (z.h / rows) * 0.45), { kind: chip, align: 'center', acc: i === 0 }, i))
      break
    }
    case 'pyramid': {
      let i = 0
      const rows: string[][] = []
      for (let r = 1; i < n; r++) { rows.push(items.slice(i, i + r)); i += r }
      let k = 0
      rows.forEach((row, ri) => row.forEach((s, ci) => { one(s, cx(z) + (ci - (row.length - 1) / 2) * z.w * 0.3, zy + z.h * ((ri + 0.5) / rows.length), Math.min(base, (z.h / rows.length) * 0.45), { kind: chip, align: 'center', acc: ri === 0 }, k); k += 1 }))
      break
    }
    case 'fan': items.forEach((s, i) => { const ang = -0.5 + (i / Math.max(1, n - 1)); one(s, cx(z) + Math.sin(ang) * z.w * 0.4, zy + z.h * 0.75 - Math.cos(ang) * z.h * 0.5, base, { kind: chip, align: 'center', rot: ang * 0.5, acc: i === n - 1 }, i) }); break
    case 'around': {
      const ref = a.win ?? { x: face.x - face.w, y: face.y - face.h * 0.6, w: face.w * 3, h: face.h * 3 }
      const rc = Math.max(ref.w, ref.h) * 0.62 + g.S * 0.04
      items.forEach((s, i) => {
        const ang = -Math.PI * 0.9 + (Math.PI * 1.8 * i) / Math.max(1, n - 1) + Math.sin(lt * 0.6) * 0.03
        one(s, clamp(cx(ref) + Math.cos(ang) * rc, g.S * 0.1, g.W - g.S * 0.1), clamp(cy(ref) + Math.sin(ang) * rc * 0.75, g.S * 0.06, g.body.h - g.S * 0.05), g.S * 0.045, { kind: chip, align: 'center', acc: i === 0 }, i)
      })
      break
    }
    case 'split': {
      const ref = a.win ?? face
      items.forEach((s, i) => {
        const left = i % 2 === 0
        const row = Math.floor(i / 2)
        const rows = Math.ceil(n / 2)
        one(s, left ? ref.x - g.S * 0.05 : ref.x + ref.w + g.S * 0.05, cy(ref) + (row - (rows - 1) / 2) * g.S * 0.09, g.S * 0.048, { kind: chip, align: left ? 'right' : 'left', acc: i === 0 }, i)
      })
      break
    }
    case 'numbered': items.forEach((s, i) => one(`${i + 1}  ${s}`, zx + z.w * 0.08, zy + z.h * ((i + 0.5) / n), Math.min(base, (z.h / n) * 0.5), { kind: chip, align: 'left', acc: i === 0 }, i)); break
    case 'zigzag': items.forEach((s, i) => one(s, zx + z.w * ((i + 0.5) / n), cy(z) + (i % 2 ? 1 : -1) * z.h * 0.2, base, { kind: chip, align: 'center', acc: i % 2 === 1 }, i)); break
    case 'radial': {
      const ccx = cx(z), ccy = cy(z)
      out.push({ draw: (c) => { if (p <= 0 || q >= 1) return; c.save(); c.globalAlpha *= (1 - q) * c01(p * 2); items.forEach((_, i) => { const ang = (i / n) * Math.PI * 2 - Math.PI / 2; pen.line(c, [[ccx, ccy], [ccx + Math.cos(ang) * z.w * 0.3 * E.out(p), ccy + Math.sin(ang) * z.h * 0.32 * E.out(p)]], u, { seed: i }) }); c.restore() } })
      items.forEach((s, i) => { const ang = (i / n) * Math.PI * 2 - Math.PI / 2; one(s, ccx + Math.cos(ang) * z.w * 0.34, ccy + Math.sin(ang) * z.h * 0.36, base * 0.85, { kind: chip, align: 'center', acc: i === 0 }, i) })
      break
    }
    case 'brace': {
      const x0 = zx + z.w * 0.12
      out.push({ draw: (c) => { if (p <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; const y0 = zy + z.h * 0.12, y1 = zy + z.h * 0.88; const ym = lerp(y0, y1, 0.5); pen.line(c, [[x0 + 20 * u, y0], [x0, y0 + 20 * u], [x0, ym - 14 * u], [x0 - 18 * u, ym], [x0, ym + 14 * u], [x0, y1 - 20 * u], [x0 + 20 * u, y1]].map(([x, y]) => [x, lerp(ym, y, E.out(p))] as [number, number]), u, { w: 4 }); c.restore() } })
      items.forEach((s, i) => one(s, x0 + g.S * 0.05, zy + z.h * (0.12 + (0.76 * (i + 0.5)) / n), Math.min(base, (z.h / n) * 0.5), { kind: chip, align: 'left', acc: i === 0 }, i))
      break
    }
    case 'equation': {
      const parts: string[] = []
      items.forEach((s, i) => { parts.push(s); if (i < n - 2) parts.push('+'); else if (i === n - 2) parts.push('=') })
      const m = parts.length
      parts.forEach((s, i) => one(s, zx + z.w * ((i + 0.5) / m), cy(z), s === '+' || s === '=' ? base * 1.2 : Math.min(base, (z.w / m) * 0.9 / Math.max(1, Array.from(s).length)), { kind: s === '+' || s === '=' ? 'plain' : chip, align: 'center', acc: i === m - 1 }, i))
      break
    }
    case 'vs': {
      const l = items[0]!, r = items[1] ?? ''
      one(l, zx + z.w * 0.25, cy(z), base * 1.1, { kind: chip, align: 'center' }, 0)
      one('VS', cx(z), cy(z), base * 0.9, { kind: 'plain', align: 'center', acc: true }, 1)
      one(r, zx + z.w * 0.75, cy(z), base * 1.1, { kind: chip, align: 'center', acc: true }, 2)
      break
    }
    case 'cloud': items.forEach((s, i) => { const hx = hash(a.seed + i * 13), hy = hash(a.seed + i * 29); one(s, zx + z.w * (0.15 + 0.7 * hx), zy + z.h * (0.18 + 0.64 * hy), base * (0.75 + 0.5 * hash(i + 3)), { kind: chip, align: 'center', acc: i === 0, rot: (hx - 0.5) * 0.2 }, i) }); break
    case 'dots': {
      const y = cy(z)
      out.push({ draw: (c) => { if (p <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; pen.line(c, [[zx + z.w * 0.06, y], [zx + z.w * (0.06 + 0.88 * E.out(p)), y]], u, { w: 3 }); c.restore() } })
      items.forEach((s, i) => { const x = zx + z.w * (0.12 + (0.76 * i) / Math.max(1, n - 1)); one('●', x, y, base * 0.4, { kind: 'plain', align: 'center', acc: true }, i); one(s, x, y + (i % 2 ? 1 : -1) * base * 1.1, base * 0.8, { kind: chip, align: 'center' }, i) })
      break
    }
    case 'stack': items.forEach((s, i) => one(s, cx(z) + (i - (n - 1) / 2) * z.w * 0.05, zy + z.h * 0.3 + i * Math.min(base * 1.3, (z.h * 0.6) / n), base, { kind: 'note', align: 'center', acc: i === n - 1, rot: (i % 2 ? 1 : -1) * 0.04 }, i)); break
  }
  return out
}
/** 重点句摆法 */
export function placeQuote(a: Anchor, spec: QuoteSpec, text0: string, p: number, q: number, lt: number): Placed[] {
  const text = text0.trim()
  if (!text) return []
  const { g, pen, face } = a
  const u = g.u
  const out: Placed[] = []
  const z = g.lower ?? a.free
  const key = (marks(text).find((m) => m.acc)?.t ?? plainOf(text).slice(0, 4))
  const plain = plainOf(text)
  const add = (draw: (c: Ctx, reveal: number) => void, x: number, y: number, delay = 0, behind = false, ent: Ent = spec.ent): void => {
    const pp = c01(p * 1.3 - delay)
    out.push({ behind, draw: (c) => withEnt(c, ent, pp, q, x, y, u, (r) => draw(c, r)) })
  }
  const block = (b: Box, size0: number, align: 'left' | 'center' = 'center', kind: ChipKind = 'plain'): void => {
    const measure = document.createElement('canvas').getContext('2d') as Ctx
    const size = Math.min(size0, b.h * 0.42)
    const lines = wrap(measure, text, size, b.w * 0.92, { family: pen.head, weight: 900 }, 3)
    const lh = size * 1.3
    const y0 = cy(b) - ((lines.length - 1) * lh) / 2
    lines.forEach((ln, i) => add((c, r) => void pen.chip(c, cut(ln, r), align === 'left' ? b.x + b.w * 0.04 : cx(b), y0 + i * lh, size, { kind, align, acc: ln.includes('**') }), cx(b), y0 + i * lh, i * 0.12))
  }
  switch (spec.kind) {
    case 'center': block(z, g.S * 0.075); break
    case 'lower3': block({ x: g.W * 0.05, y: g.body.h * 0.72, w: g.W * 0.6, h: g.body.h * 0.22 }, g.S * 0.06, 'left', 'tag'); break
    case 'behindKey': {
      const size = Math.min((g.W * 0.92) / Math.max(1, Array.from(key).length), g.H * (g.land ? 0.38 : 0.18))
      add((c, r) => void pen.chip(c, cut(key, r), g.W / 2, face.y + face.h * 0.2, size, { kind: 'big', align: 'center', acc: true }), g.W / 2, face.y, 0, true)
      add((c, r) => void pen.chip(c, cut(plain, r), g.W / 2, (g.lower ? cy(g.lower) : g.body.h * 0.9), g.S * 0.042, { kind: 'tag', align: 'center' }), g.W / 2, g.body.h * 0.9, 0.25)
      break
    }
    case 'twoSize': {
      const rest = plain.replace(key, '').replace(/^[，。、\s]+|[，。、\s]+$/g, '')
      add((c, r) => void pen.chip(c, cut(rest, r), cx(z), cy(z) - z.h * 0.2, g.S * 0.04, { kind: 'plain', align: 'center' }), cx(z), cy(z), 0)
      add((c, r) => void pen.chip(c, cut(key, r), cx(z), cy(z) + z.h * 0.12, Math.min(g.S * 0.12, (z.w * 0.9) / Math.max(1, Array.from(key).length)), { kind: 'big', align: 'center', acc: true }), cx(z), cy(z), 0.2, false, 'zoom')
      break
    }
    case 'splitSides': {
      // 小窗时贴着窗的左右两边，整屏时贴着头的两侧；字号按两边剩下的宽度定，不压窗、不出画
      const ch = Array.from(plain)
      const l = ch.slice(0, Math.ceil(ch.length / 2)).join(''), r2 = ch.slice(Math.ceil(ch.length / 2)).join('')
      const ref = a.win ?? { x: face.x - face.w * 0.4, y: face.y, w: face.w * 1.8, h: face.h }
      const gap = g.S * 0.025
      const roomL = ref.x - gap * 2
      const roomR = g.W - (ref.x + ref.w) - gap * 2
      const n = Math.max(Array.from(l).length, Array.from(r2).length, 1)
      const size = Math.min(g.S * 0.06, face.h * 0.4, Math.min(roomL, roomR) / (n + 1.4))
      if (size < g.S * 0.022) { block(a.free, g.S * 0.06); break }
      const yy = a.win ? cy(a.win) : cy(face)
      add((c, r) => void pen.chip(c, cut(l, r), ref.x - gap, yy, size, { kind: 'chip', align: 'right' }), ref.x, yy)
      add((c, r) => void pen.chip(c, cut(r2, r), ref.x + ref.w + gap, yy, size, { kind: 'chip', align: 'left', acc: true }), ref.x, yy, 0.2)
      break
    }
    case 'vertical': {
      const cols = plain.split(/[，,。]/).filter(Boolean).slice(0, 3)
      const size = Math.min(g.S * 0.07, (g.body.h * 0.8) / Math.max(...cols.map((s) => Array.from(s).length), 1))
      const left = cx(face) > g.W / 2
      cols.forEach((col, ci) => Array.from(col).forEach((ch, i) => { const x = left ? g.S * 0.1 + ci * size * 1.3 : g.W - g.S * 0.1 - ci * size * 1.3; const y = g.body.h * 0.1 + (i + 0.5) * size * 1.05; add((c) => void pen.chip(c, ch, x, y, size, { kind: 'plain', align: 'center', acc: ci === 0 }), x, y, ci * 0.2 + i * 0.03) }))
      break
    }
    case 'wordPop': {
      const segs = plain.split(/(?<=[，,、])|\s+/).filter(Boolean).slice(0, 6)
      segs.forEach((s, i) => { const x = z.x + z.w * (0.2 + 0.6 * hash(a.seed + i)); const y = z.y + z.h * ((i + 0.5) / segs.length); add((c, r) => void pen.chip(c, cut(s, r), x, y, g.S * (s.includes(key) ? 0.075 : 0.05), { kind: s.includes(key) ? 'hi' : 'chip', align: 'center' }), x, y, i * 0.18, false, 'pop') })
      break
    }
    case 'sweep': {
      const b = z
      const size = Math.min(g.S * 0.068, b.h * 0.3)
      const mctx = document.createElement('canvas').getContext('2d') as Ctx
      const lines = wrap(mctx, plain, size, b.w * 0.9, { family: pen.head, weight: 900 }, 3)
      lines.forEach((ln, i) => { const y = cy(b) + (i - (lines.length - 1) / 2) * size * 1.35; add((c) => { const w = tw(c, ln, size, { family: pen.head, weight: 900 }); c.save(); c.fillStyle = alpha(pen.accent, 0.35); c.fillRect(cx(b) - w / 2, y - size * 0.15, w * E.out(c01(p * 1.5 - i * 0.3)), size * 0.55); c.restore(); pen.chip(c, ln, cx(b), y, size, { kind: 'plain', align: 'center' }) }, cx(b), y, i * 0.1, false, 'fade') })
      break
    }
    case 'boxed': block(inset(z, z.w * 0.04, z.h * 0.08), g.S * 0.06, 'center', 'note'); break
    case 'marks': {
      add((c) => void pen.chip(c, '“', z.x + z.w * 0.08, z.y + z.h * 0.18, g.S * 0.16, { kind: 'plain', align: 'center', acc: true }), z.x, z.y, 0, false, 'drop')
      block(inset(z, z.w * 0.12, z.h * 0.12), g.S * 0.062)
      break
    }
    case 'underWin': { const ref = a.win ?? face; block({ x: ref.x - g.S * 0.1, y: ref.y + ref.h + g.S * 0.02, w: ref.w + g.S * 0.2, h: Math.max(g.S * 0.12, g.body.h - ref.y - ref.h - g.S * 0.03) }, g.S * 0.05); break }
    case 'besideWin': block(a.free, g.S * 0.07, 'left'); break
    case 'type': {
      const mctx = document.createElement('canvas').getContext('2d') as Ctx
      const size = Math.min(g.S * 0.06, z.h * 0.3)
      const lines = wrap(mctx, plain, size, z.w * 0.88, { family: pen.mono, weight: 600 }, 3)
      const total = lines.join('').length
      let done = 0
      lines.forEach((ln, i) => { const from = done / total, to = (done + ln.length) / total; done += ln.length; const y = cy(z) + (i - (lines.length - 1) / 2) * size * 1.4; out.push({ draw: (c) => { if (p <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; const r = c01((p * 1.2 - from) / Math.max(0.01, to - from)); const s = cut(ln, r); pen.chip(c, s, z.x + z.w * 0.06, y, size, { kind: 'plain', align: 'left' }); if (r > 0 && r < 1 && Math.floor(lt * 3) % 2 === 0) { const w = tw(c, s, size, { family: pen.mono }); c.fillStyle = pen.accent; c.fillRect(z.x + z.w * 0.06 + w + 4 * u, y - size * 0.5, size * 0.08, size) } c.restore() } }) })
      break
    }
    case 'sizes': {
      const segs = plain.split(/[，,、\s]+/).filter(Boolean).slice(0, 4)
      let y = z.y + z.h * 0.1
      segs.forEach((s, i) => { const size = Math.min(g.S * (0.04 + (i === segs.length - 1 ? 0.06 : 0.015 * i)), (z.w * 0.9) / Math.max(1, Array.from(s).length)); y += size * 0.7; const yy = y; add((c, r) => void pen.chip(c, cut(s, r), z.x + z.w * 0.06, yy, size, { kind: 'plain', align: 'left', acc: i === segs.length - 1 }), z.x, yy, i * 0.15, false, 'left'); y += size * 0.75 })
      break
    }
    case 'band': {
      const y = g.lower ? cy(g.lower) : g.body.h * 0.82
      add((c) => { c.save(); c.fillStyle = alpha(pen.accent, 0.92); c.fillRect(0, y - g.S * 0.06, g.W * E.out(p), g.S * 0.12); c.restore() }, g.W / 2, y, 0, false, 'fade')
      add((c, r) => void pen.chip(c, cut(plain, r), g.W / 2, y, Math.min(g.S * 0.055, (g.W * 0.9) / Math.max(1, Array.from(plain).length)), { kind: 'plain', align: 'center', color: '#FFFFFF' }), g.W / 2, y, 0.25, false, 'type')
      break
    }
    case 'kinetic': {
      const segs = plain.split(/[，,、]+/).filter(Boolean).slice(0, 3)
      segs.forEach((s, i) => { const y = cy(z) + (i - (segs.length - 1) / 2) * g.S * 0.1; const x = cx(z); add((c, r) => void pen.chip(c, cut(s, r), x, y, Math.min(g.S * 0.07, (z.w * 0.9) / Math.max(1, Array.from(s).length)), { kind: i === segs.length - 1 ? 'hi' : 'plain', align: 'center' }), x, y, i * 0.22, false, i % 2 ? 'right' : 'left') })
      break
    }
    case 'overHead': block({ x: g.W * 0.08, y: g.S * 0.03, w: g.W * 0.84, h: Math.max(g.S * 0.14, face.y - face.h * 0.6 - g.S * 0.03) }, g.S * 0.06); break
  }
  void lt
  return out
}

// ── 字幕 ─────────────────────────────────────────────────────────────
/** text 里 **词** 是重点；st：这句字幕出来了几秒 */
export function paintSub(c: Ctx, g: Geo, pen: Pen, spec: SubSpec, text: string, st: number, onPic: boolean, scale = 1): void {
  if (!text) return
  const u = g.u
  const maxW = g.W * (g.p916 ? 0.86 : 0.8)
  const size0 = (g.p916 ? g.W * 0.058 : g.S * 0.052) * scale
  const plain = plainOf(text)
  const size = fitSize(c, plain, size0, maxW, { family: pen.family, weight: 800 })
  const y = g.subY
  const x = g.W / 2
  const p = c01(st / 0.35)
  const segs = marks(text)
  const words = plain.split(/(?<=[，,。、！？])|\s+/).filter(Boolean)
  c.save()
  switch (spec.kind) {
    case 'plain': pen.subText(c, text, x, y, size, { align: 'center', onPic, alpha: c01(st / 0.15) }); break
    case 'outline': c.globalAlpha = c01(st / 0.15); pen.subText(c, text, x, y, size * 1.04, { align: 'center', onPic: true }); break
    case 'karaoke': {
      pen.subText(c, plain, x, y, size, { align: 'center', onPic, alpha: 0.45 })
      const w = tw(c, plain, size, { family: pen.family, weight: 800 })
      c.save(); c.beginPath(); c.rect(x - w / 2, y - size, w * c01(st / Math.max(0.8, Array.from(plain).length * 0.11)), size * 2); c.clip()
      pen.subText(c, plain, x, y, size, { align: 'center', onPic, acc: true })
      c.restore()
      break
    }
    case 'pop': { const k = E.back(p); c.translate(x, y); c.scale(k, k); pen.subText(c, text, 0, 0, size, { align: 'center', onPic }); break }
    case 'type': pen.subText(c, cut(plain, st / Math.max(0.5, Array.from(plain).length * 0.06)), x, y, size, { align: 'center', onPic }); break
    case 'accentBig': {
      const key = segs.find((s) => s.acc)?.t
      if (!key) { pen.subText(c, text, x, y, size, { align: 'center', onPic }); break }
      const rest = plain.replace(key, '…')
      pen.subText(c, rest, x, y - size * 0.75, size * 0.72, { align: 'center', onPic, alpha: c01(st / 0.2) })
      c.translate(x, y + size * 0.45); const k = lerp(1.6, 1, E.expo(p)); c.scale(k, k)
      pen.subText(c, key, 0, 0, size * 1.25, { align: 'center', onPic, acc: true })
      break
    }
    case 'chips': {
      const ws = words.length > 1 ? words : Array.from(plain)
      const widths = ws.map((w) => tw(c, w, size * 0.9, { family: pen.family, weight: 800 }) + size * 0.5)
      const total = widths.reduce((a, b) => a + b, 0)
      let px = x - total / 2
      ws.forEach((w, i) => { const pp = c01((st - i * 0.08) / 0.25); if (pp > 0) { c.save(); c.globalAlpha = pp; pen.chip(c, w, px + widths[i]! / 2, y + (1 - E.out(pp)) * 20 * u, size * 0.9, { kind: 'chip', align: 'center', acc: segs.some((s) => s.acc && s.t.includes(w)) }); c.restore() } px += widths[i]! })
      break
    }
    case 'slide': c.globalAlpha = p; pen.subText(c, text, x, y + (1 - E.out(p)) * size * 0.8, size, { align: 'center', onPic }); break
    case 'stack': {
      const ws = words.length > 1 ? words : [plain]
      const half = Math.ceil(ws.length / 2)
      pen.subText(c, ws.slice(0, half).join(''), x, y - size * 0.6, size * 0.85, { align: 'center', onPic, alpha: c01(st / 0.2) })
      pen.subText(c, ws.slice(half).join(''), x + (1 - E.out(c01((st - 0.15) / 0.3))) * size * 3, y + size * 0.6, size * 0.85, { align: 'center', onPic, acc: true, alpha: c01((st - 0.15) / 0.2) })
      break
    }
    case 'underline': {
      const w = pen.subText(c, text, x, y, size, { align: 'center', onPic })
      c.fillStyle = pen.accent; c.fillRect(x - w / 2, y + size * 0.62, w * E.out(c01(st / 0.5)), size * 0.1)
      break
    }
    case 'bar': {
      const w = tw(c, plain, size, { family: pen.family, weight: 800 })
      const x0 = g.W / 2 - w / 2
      c.fillStyle = pen.accent; c.fillRect(x0 - size * 0.45, y - size * 0.55 * E.out(p), size * 0.14, size * 1.1 * E.out(p))
      pen.subText(c, text, x0, y, size, { align: 'left', onPic, alpha: p })
      break
    }
    case 'bounce': {
      const ch = Array.from(plain)
      const w = tw(c, plain, size, { family: pen.family, weight: 800 })
      let px = x - w / 2
      ch.forEach((t, i) => { const pp = c01((st - i * 0.03) / 0.3); const cw = tw(c, t, size, { family: pen.family, weight: 800 }); if (pp > 0) pen.subText(c, t, px, y - Math.sin(Math.PI * pp) * size * 0.35 * (pp < 1 ? 1 : 0), size, { align: 'left', onPic }); px += cw })
      break
    }
    case 'fadeWords': {
      const ws = words.length > 1 ? words : Array.from(plain)
      const w = tw(c, plain, size, { family: pen.family, weight: 800 })
      let px = x - w / 2
      ws.forEach((t, i) => { const pp = c01((st - i * 0.12) / 0.3); pen.subText(c, t, px, y, size, { align: 'left', onPic, alpha: 0.15 + 0.85 * pp, acc: pp > 0 && pp < 1 }); px += tw(c, t, size, { family: pen.family, weight: 800 }) })
      break
    }
    case 'twoLine': {
      const ch = Array.from(plain)
      const cutAt = Math.ceil(ch.length / 2)
      pen.subText(c, ch.slice(0, cutAt).join(''), x - size * 0.6, y - size * 0.6, size * 0.9, { align: 'center', onPic })
      pen.subText(c, ch.slice(cutAt).join(''), x + size * 0.6, y + size * 0.6, size * 0.9, { align: 'center', onPic, acc: true })
      break
    }
    case 'wipe': {
      const w = tw(c, plain, size, { family: pen.family, weight: 800 })
      c.beginPath(); c.rect(x - w / 2 - size, y - size, (w + size * 2) * E.out(c01(st / 0.4)), size * 2); c.clip()
      pen.subText(c, text, x, y, size, { align: 'center', onPic })
      break
    }
    case 'box': {
      const w = tw(c, plain, size, { family: pen.family, weight: 800 })
      pen.box(c, { x: x - w / 2 - size * 0.5, y: y - size * 0.75, w: (w + size) * E.out(p), h: size * 1.5 }, u, { fill: 'card', r: size * 0.3 })
      pen.subText(c, text, x, y, size, { align: 'center', onPic: false, alpha: c01((st - 0.1) / 0.2) })
      break
    }
    case 'side': {
      const left = g.W * (g.p916 ? 0.07 : 0.06)
      pen.subText(c, text, left + (1 - E.out(p)) * -size * 2, y, size * 0.95, { align: 'left', onPic, alpha: p })
      break
    }
  }
  c.restore()
}

// ── MG 演示（每种风格用自己的笔画） ───────────────────────────────────
const nums = (d: DemoData, n: number, def: number[]): number[] => (d.nums && d.nums.length ? d.nums : def).slice(0, n)
const its = (d: DemoData, def: string[]): string[] => (d.items && d.items.length ? d.items : def)
/** b：演示占的区域（已经在面板里）；p：搭建进度 0→1；t：一直在走的秒数（停稳后的小动作） */
export function drawDemo(c: Ctx, kind: DemoKind, b0: Box, d: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const u = Math.min(b0.w, b0.h) / 600
  const T = d.title ?? ''
  let b = b0
  if (T) {
    const size = Math.min(b.h * 0.1, (b.w * 0.86) / Math.max(4, Array.from(plainOf(T)).length))
    withEnt(c, 'rise', c01(p * 3), 0, b.x, b.y, u, () => void pen.chip(c, T, b.x + b.w * 0.05, b.y + size * 0.9, size, { kind: 'plain', align: 'left', weight: 900 }))
    b = { x: b.x, y: b.y + size * 1.9, w: b.w, h: b.h - size * 1.9 }
  }
  const P = (i: number, n: number): number => c01(p * (1 + n * 0.18) - i * 0.18)
  // 扁的面板（推入只占一条）按面积定字号，别被短边压得太小
  const fs = Math.min(Math.min(b.h, b.w) * 0.11, Math.sqrt(b.w * b.h) * 0.056)
  const lab = (s: string, x: number, y: number, size = fs, o: ChipOpt = {}): void => void pen.chip(c, s, x, y, size, { kind: 'plain', align: 'center', ...o })
  switch (kind) {
    case 'steps':
    case 'flow': {
      const L = its(d, ['目的', '调研', '实践', '复盘']).slice(0, 5)
      const n = L.length
      const vert = b.h > b.w * 1.1
      const cw = vert ? b.w * 0.7 : (b.w * 0.86) / n - b.w * 0.03
      const ch = vert ? (b.h * 0.86) / n - b.h * 0.03 : Math.min(b.h * 0.5, cw * 0.9)
      L.forEach((s, i) => {
        const pp = P(i, n)
        const bx = vert ? { x: cx(b) - cw / 2, y: b.y + b.h * 0.07 + i * (ch + b.h * 0.03), w: cw, h: ch } : { x: b.x + b.w * 0.07 + i * (cw + b.w * 0.03), y: cy(b) - ch / 2, w: cw, h: ch }
        const hi = Math.floor(t * 0.8) % n === i
        withEnt(c, 'pop', pp, 0, cx(bx), cy(bx), u, () => {
          pen.box(c, bx, u, { fill: hi && p >= 1 ? 'accent' : 'card', hi })
          if (kind === 'steps') lab(String(i + 1), cx(bx), bx.y + bx.h * 0.3, Math.min(bx.h, bx.w) * 0.28, { acc: true, weight: 900 })
          const fz = fitSize(c, s, Math.min(bx.h, bx.w) * (kind === 'steps' ? 0.18 : 0.22), bx.w * 0.86, { family: pen.family })
          lab(s, cx(bx), bx.y + bx.h * (kind === 'steps' ? 0.68 : 0.5), fz)
        })
        if (i < n - 1 && pp >= 1) {
          const a1: [number, number] = vert ? [cx(bx), bx.y + bx.h] : [bx.x + bx.w, cy(bx)]
          const a2: [number, number] = vert ? [cx(bx), bx.y + bx.h + b.h * 0.03] : [bx.x + bx.w + b.w * 0.03, cy(bx)]
          pen.line(c, [a1, [lerp(a1[0], a2[0], P(i + 1, n)), lerp(a1[1], a2[1], P(i + 1, n))]], u, { arrow: true, color: pen.accent })
        }
      })
      break
    }
    case 'check': {
      const L = its(d, ['定目的', '做调研', '留时间', '找人监督']).slice(0, 5)
      const rh = Math.min(b.h / L.length, b.h * 0.22)
      L.forEach((s, i) => {
        const y = b.y + rh * (i + 0.5) + (b.h - rh * L.length) / 2
        const pp = P(i, L.length)
        withEnt(c, 'left', pp, 0, b.x, y, u, () => {
          const bx = { x: b.x + b.w * 0.08, y: y - rh * 0.3, w: rh * 0.6, h: rh * 0.6 }
          pen.box(c, bx, u, { fill: 'card' })
          if (pp >= 1 || p >= 1) pen.icon(c, 'check', cx(bx), cy(bx), rh * 0.5, u, pen.accent)
          pen.chip(c, s, b.x + b.w * 0.08 + rh * 0.9, y, Math.min(rh * 0.42, fs * 1.2), { kind: 'plain', align: 'left' })
        })
      })
      break
    }
    case 'timeline': {
      const L = its(d, ['第 1 周', '第 2 周', '第 4 周', '第 8 周']).slice(0, 6)
      const y = cy(b)
      pen.line(c, [[b.x + b.w * 0.06, y], [b.x + b.w * (0.06 + 0.88 * E.out(p)), y]], u, { w: 5 })
      L.forEach((s, i) => {
        const x = b.x + b.w * (0.12 + (0.76 * i) / Math.max(1, L.length - 1))
        const pp = P(i, L.length)
        if (pp <= 0) return
        pen.box(c, { x: x - fs * 0.35, y: y - fs * 0.35, w: fs * 0.7, h: fs * 0.7 }, u, { fill: 'accent', r: fs })
        lab(s, x, y + (i % 2 ? 1.3 : -1.3) * fs, fs, { alpha: pp })
      })
      if (p >= 1) { const k = (t * 0.25) % 1; pen.icon(c, 'flag', b.x + b.w * (0.12 + 0.76 * k), y - fs * 1.1, fs, u, pen.accent) }
      break
    }
    case 'calendar': {
      const days = ['一', '二', '三', '四', '五', '六', '日']
      const on = new Set((d.items ?? ['周一', '周二', '周五']).map((s) => days.findIndex((x) => s.includes(x))).filter((i) => i >= 0))
      const cw = (b.w * 0.9) / 7
      const ch2 = Math.min(cw * 0.9, (b.h * 0.85) / 4.5)
      days.forEach((dd, i) => lab(dd, b.x + b.w * 0.05 + cw * (i + 0.5), b.y + ch2 * 0.4, ch2 * 0.35, { acc: on.has(i) }))
      for (let r = 0; r < 4; r++) for (let i = 0; i < 7; i++) {
        const k = r * 7 + i
        const pp = c01(p * 2.2 - k * 0.04)
        if (pp <= 0) continue
        const bx = { x: b.x + b.w * 0.05 + cw * i + cw * 0.08, y: b.y + ch2 * 0.9 + r * ch2, w: cw * 0.84, h: ch2 * 0.84 }
        const hit = on.has(i) && (r < Math.floor(t * 0.6) % 5 || p < 1)
        pen.box(c, bx, u, { fill: hit && on.has(i) ? 'accent' : 'soft', r: ch2 * 0.15 })
        if (on.has(i)) lab('2h', cx(bx), cy(bx), ch2 * 0.3, { color: hit ? '#FFFFFF' : undefined })
      }
      break
    }
    case 'progress': {
      const L = its(d, ['已完成'])
      const n0 = nums(d, 3, [80, 90, 100])
      n0.slice(0, Math.max(1, L.length)).forEach((v, i) => {
        const y = b.y + b.h * (0.25 + i * 0.25)
        const pp = P(i, 3)
        lab(L[i] ?? '', b.x + b.w * 0.06, y - fs * 0.9, fs, { align: 'left' })
        pen.box(c, { x: b.x + b.w * 0.06, y: y - fs * 0.35, w: b.w * 0.88, h: fs * 0.7 }, u, { fill: 'soft', r: fs })
        pen.box(c, { x: b.x + b.w * 0.06, y: y - fs * 0.35, w: b.w * 0.88 * (v / 100) * E.out(pp), h: fs * 0.7 }, u, { fill: 'accent', r: fs })
        lab(`${Math.round(v * E.out(pp))}%`, b.x + b.w * 0.94, y - fs * 0.9, fs, { align: 'right', acc: true, weight: 900 })
      })
      break
    }
    case 'bigNum': {
      const v = nums(d, 1, [10])[0]!
      const shown = Number.isInteger(v) ? Math.round(v * E.out(p)) : (v * E.out(p)).toFixed(1)
      const s = `${shown}${d.unit ?? '%'}`
      const size = Math.min(b.h * 0.42, (b.w * 0.85) / Math.max(2, s.length * 0.6))
      withEnt(c, 'zoom', c01(p * 2), 0, cx(b), cy(b) - b.h * 0.08, u, () => void pen.chip(c, s, cx(b), cy(b) - b.h * 0.08, size * (1 + 0.02 * Math.sin(t * 3)), { kind: 'big', align: 'center', acc: true }))
      if (d.note) lab(d.note, cx(b), b.y + b.h * 0.85, fs * 1.1)
      break
    }
    case 'compare': {
      const A = d.a ?? '看别人做', B2 = d.b ?? '自己动手'
      const L = its(d, ['方便', '容易放弃', '亲手实践', '学得最快'])
      const half = Math.ceil(L.length / 2)
        ;[[A, L.slice(0, half), false], [B2, L.slice(half), true]].forEach(([h, rows, good], k) => {
          const bx = { x: b.x + b.w * (0.04 + k * 0.5), y: b.y + b.h * 0.05, w: b.w * 0.42, h: b.h * 0.9 }
          const pp = P(k, 2)
          withEnt(c, k ? 'right' : 'left', pp, 0, cx(bx), cy(bx), u, () => {
            pen.box(c, bx, u, { fill: good ? 'card' : 'soft', hi: Boolean(good) })
            lab(String(h), cx(bx), bx.y + bx.h * 0.13, fs * 1.15, { weight: 900, acc: Boolean(good) })
              ; (rows as string[]).forEach((s, i) => { const y = bx.y + bx.h * (0.34 + i * 0.2); pen.icon(c, good ? 'check' : 'cross', bx.x + bx.w * 0.14, y, fs, u, good ? pen.accent : pen.sub); pen.chip(c, s, bx.x + bx.w * 0.26, y, fs * 0.9, { kind: 'plain', align: 'left' }) })
          })
        })
      lab('VS', cx(b), cy(b), fs * 1.2, { acc: true, weight: 900 })
      break
    }
    case 'pyramid': {
      const L = its(d, ['最终目的', '阶段目标', '每周任务', '每天两小时']).slice(0, 5)
      const n = L.length
      L.forEach((s, i) => {
        const w = b.w * (0.3 + (0.6 * i) / Math.max(1, n - 1))
        const h = (b.h * 0.9) / n
        const bx = { x: cx(b) - w / 2, y: b.y + b.h * 0.05 + i * h, w, h: h * 0.88 }
        withEnt(c, 'drop', P(i, n), 0, cx(bx), cy(bx), u, () => { pen.box(c, bx, u, { fill: i === 0 ? 'accent' : 'card', r: h * 0.12 }); lab(s, cx(bx), cy(bx), fitSize(c, s, h * 0.36, w * 0.9, { family: pen.family }), { color: i === 0 ? '#FFFFFF' : undefined }) })
      })
      break
    }
    case 'matrix': {
      const L = its(d, ['重要且紧急', '重要不紧急', '紧急不重要', '都不是'])
      const hi = d.hi ?? 1
      for (let i = 0; i < 4; i++) {
        const bx = { x: b.x + b.w * (0.06 + (i % 2) * 0.45), y: b.y + b.h * (0.06 + Math.floor(i / 2) * 0.45), w: b.w * 0.42, h: b.h * 0.42 }
        withEnt(c, 'pop', P(i, 4), 0, cx(bx), cy(bx), u, () => { pen.box(c, bx, u, { fill: i === hi ? 'accent' : 'soft', hi: i === hi }); lab(L[i] ?? '', cx(bx), cy(bx), fitSize(c, L[i] ?? '', fs, bx.w * 0.85, { family: pen.family }), { color: i === hi ? '#FFFFFF' : undefined }) })
      }
      if (p >= 1) { const bx = { x: b.x + b.w * (0.06 + (hi % 2) * 0.45), y: b.y + b.h * (0.06 + Math.floor(hi / 2) * 0.45), w: b.w * 0.42, h: b.h * 0.42 }; pen.icon(c, 'star', bx.x + bx.w * 0.85, bx.y + bx.h * 0.18, fs * (1 + 0.15 * Math.sin(t * 4)), u, '#FFD34D') }
      break
    }
    case 'cycle': {
      const L = its(d, ['学概念', '马上应用', '做笔记', '复习']).slice(0, 5)
      const n = L.length
      const R = Math.min(b.w, b.h) * 0.34
      const ox = cx(b), oy = cy(b)
      const hi = Math.floor(t * 0.9) % n
      L.forEach((s, i) => {
        const ang = -Math.PI / 2 + (i / n) * Math.PI * 2
        const x = ox + Math.cos(ang) * R, y = oy + Math.sin(ang) * R
        const a2 = -Math.PI / 2 + ((i + 1) / n) * Math.PI * 2
        if (P(i, n) >= 1) pen.line(c, [[x + Math.cos(ang + 1.2) * fs, y + Math.sin(ang + 1.2) * fs], [ox + Math.cos(a2 - 0.35) * R, oy + Math.sin(a2 - 0.35) * R]], u, { arrow: true, color: pen.sub })
        withEnt(c, 'pop', P(i, n), 0, x, y, u, () => void pen.chip(c, s, x, y, fs * 1.05, { kind: i === hi && p >= 1 ? 'hi' : 'chip', align: 'center' }))
      })
      pen.icon(c, 'loop', ox, oy, R * 0.5, u, pen.accent)
      break
    }
    case 'curve': {
      const ax = { x: b.x + b.w * 0.1, y: b.y + b.h * 0.08, w: b.w * 0.84, h: b.h * 0.78 }
      pen.line(c, [[ax.x, ax.y], [ax.x, ax.y + ax.h], [ax.x + ax.w, ax.y + ax.h]], u, { w: 3, color: pen.sub })
      const up = d.note === 'up'
      const f = (x: number): number => (up ? 1 - Math.exp(-x * 2.6) * 0.95 : Math.exp(-x * 2.4) * 0.9 + 0.08)
      const pts: Array<[number, number]> = []
      const m = Math.max(2, Math.round(40 * E.out(p)))
      for (let i = 0; i <= m; i++) { const x = i / 40; pts.push([ax.x + ax.w * x, ax.y + ax.h * (1 - f(x))]) }
      pen.line(c, pts, u, { w: 6, color: pen.accent })
      if (!up && p > 0.6) { const rev = [0.25, 0.5, 0.75]; rev.forEach((x, i) => { if (P(i, 3) > 0.5) { pen.line(c, [[ax.x + ax.w * x, ax.y + ax.h * (1 - f(x))], [ax.x + ax.w * x, ax.y + ax.h * 0.1]], u, { dash: true, color: pen.accent2 }); lab('复习', ax.x + ax.w * x, ax.y + ax.h * 0.04, fs * 0.8, { acc: true }) } }) }
      if (p >= 1) { const x = (t * 0.2) % 1; pen.box(c, { x: ax.x + ax.w * x - fs * 0.3, y: ax.y + ax.h * (1 - f(x)) - fs * 0.3, w: fs * 0.6, h: fs * 0.6 }, u, { fill: 'accent', r: fs }) }
      lab(its(d, [up ? '坚持的次数' : '时间'])[0]!, ax.x + ax.w, ax.y + ax.h + fs, fs * 0.8, { align: 'right' })
      break
    }
    case 'bars': {
      const L = its(d, ['第 1 月', '第 2 月', '第 3 月', '第 4 月'])
      const V = nums(d, L.length, [30, 55, 70, 95])
      const mx = Math.max(...V, 1)
      const bw = (b.w * 0.8) / L.length
      L.forEach((s, i) => {
        const h = b.h * 0.7 * ((V[i] ?? 0) / mx) * E.out(P(i, L.length)) * (1 + (p >= 1 ? 0.015 * Math.sin(t * 2 + i) : 0))
        const x = b.x + b.w * 0.1 + i * bw
        pen.box(c, { x: x + bw * 0.15, y: b.y + b.h * 0.82 - h, w: bw * 0.7, h }, u, { fill: i === L.length - 1 ? 'accent' : 'soft', r: bw * 0.1 })
        lab(s, x + bw / 2, b.y + b.h * 0.9, fs * 0.8)
        if (P(i, L.length) >= 1) lab(String(V[i]), x + bw / 2, b.y + b.h * 0.78 - h, fs * 0.85, { acc: i === L.length - 1, weight: 900 })
      })
      break
    }
    case 'timer': {
      const R = Math.min(b.w, b.h) * 0.36
      const ox = cx(b), oy = cy(b)
      pen.box(c, { x: ox - R, y: oy - R, w: R * 2, h: R * 2 }, u, { fill: 'card', r: R })
      const k = E.out(p) * 0.9 + (p >= 1 ? ((t * 0.05) % 0.1) : 0)
      c.save(); c.beginPath(); c.moveTo(ox, oy); c.arc(ox, oy, R * 0.86, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); c.closePath(); c.fillStyle = alpha(pen.accent, 0.35); c.fill(); c.restore()
      pen.line(c, [[ox, oy], [ox + Math.cos(-Math.PI / 2 + Math.PI * 2 * k) * R * 0.8, oy + Math.sin(-Math.PI / 2 + Math.PI * 2 * k) * R * 0.8]], u, { w: 6, color: pen.accent })
      lab(d.a ?? '2 小时', ox, oy + R * 0.35, R * 0.22, { weight: 900 })
      if (d.note) lab(d.note, ox, b.y + b.h * 0.97, fs * 0.9)
      break
    }
    case 'quote': {
      const s = d.a ?? its(d, ['应用是最好的学习方法'])[0]!
      lab('“', b.x + b.w * 0.1, b.y + b.h * 0.15, b.h * 0.3, { acc: true })
      const mctx = c
      const size = Math.min(b.h * 0.14, fs * 1.6)
      const lines = wrap(mctx, s, size, b.w * 0.8, { family: pen.head, weight: 900 }, 3)
      lines.forEach((ln, i) => withEnt(c, 'rise', P(i, lines.length), 0, cx(b), b.y + b.h * 0.45 + i * size * 1.35, u, () => void pen.chip(c, ln, cx(b), b.y + b.h * 0.45 + i * size * 1.35, size, { kind: 'plain', align: 'center', weight: 900 })))
      if (d.note) lab(`—— ${d.note}`, b.x + b.w * 0.9, b.y + b.h * 0.9, fs * 0.85, { align: 'right' })
      break
    }
    case 'code': {
      const L = its(d, ['let prices = [10, 12, 11]', 'for (const p of prices) {', '  if (p > avg) sell()', '  else buy()', '}'])
      const bx = inset(b, b.w * 0.04, b.h * 0.04)
      pen.box(c, bx, u, { fill: 'card' })
        ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(bx.x + fs * (0.7 + i * 0.7), bx.y + fs * 0.7, fs * 0.22, 0, Math.PI * 2); c.fill() })
      const total = L.join('').length
      let done = 0
      L.forEach((ln, i) => { const r = c01((p * 1.1 * total - done) / Math.max(1, ln.length)); done += ln.length; const s = cut(ln, r); const y = bx.y + fs * 1.8 + i * fs * 1.25; lab(String(i + 1), bx.x + fs * 0.8, y, fs * 0.7, { color: pen.sub }); pen.chip(c, s, bx.x + fs * 1.6, y, fs * 0.82, { kind: 'plain', align: 'left', weight: 600, color: i % 2 ? pen.accent : undefined }) })
      if (Math.floor(t * 2.5) % 2 === 0) { c.fillStyle = pen.accent; c.fillRect(bx.x + fs * 1.6, bx.y + fs * 1.8 + L.length * fs * 1.25 - fs * 0.45, fs * 0.08, fs * 0.9) }
      break
    }
    case 'candle': {
      const ax = { x: b.x + b.w * 0.05, y: b.y + b.h * 0.05, w: b.w * 0.9, h: b.h * 0.85 }
      const n = 16
      const vals: number[] = []
      let v = 0.5
      for (let i = 0; i < n; i++) { v = clamp(v + (hash(i * 7.3) - 0.48) * 0.22, 0.12, 0.88); vals.push(v) }
      const sup = 0.25, res = 0.75
      pen.line(c, [[ax.x, ax.y + ax.h * (1 - res)], [ax.x + ax.w * E.out(p), ax.y + ax.h * (1 - res)]], u, { dash: true, color: pen.accent2, w: 3 })
      pen.line(c, [[ax.x, ax.y + ax.h * (1 - sup)], [ax.x + ax.w * E.out(p), ax.y + ax.h * (1 - sup)]], u, { dash: true, color: pen.accent, w: 3 })
      lab(d.a ?? '阻力位', ax.x + ax.w, ax.y + ax.h * (1 - res) - fs * 0.7, fs * 0.8, { align: 'right' })
      lab(d.b ?? '支撑位', ax.x + ax.w, ax.y + ax.h * (1 - sup) + fs * 0.7, fs * 0.8, { align: 'right', acc: true })
      vals.forEach((vv, i) => {
        if (P(i, n) <= 0) return
        const prev = vals[i - 1] ?? 0.5
        const up = vv >= prev
        const x = ax.x + ax.w * ((i + 0.5) / n)
        const top = ax.y + ax.h * (1 - Math.max(vv, prev)), bot = ax.y + ax.h * (1 - Math.min(vv, prev))
        pen.line(c, [[x, top - fs * 0.4], [x, bot + fs * 0.4]], u, { w: 2, color: up ? pen.accent : pen.sub })
        pen.box(c, { x: x - ax.w / n * 0.3, y: top, w: (ax.w / n) * 0.6, h: Math.max(3, bot - top) }, u, { fill: up ? 'accent' : 'soft', r: 2 })
      })
      break
    }
    case 'books': {
      const L = its(d, ['主课程', '应用项目', '论坛', '视频']).slice(0, 5)
      const n = L.length
      const bw = (b.w * 0.8) / n
      L.forEach((s, i) => {
        const h = b.h * (0.62 + 0.12 * hash(i + 2))
        const bx = { x: b.x + b.w * 0.1 + i * bw + bw * 0.08, y: b.y + b.h * 0.92 - h, w: bw * 0.84, h }
        const lift = i === (d.hi ?? 0) && p >= 1 ? Math.sin(t * 2) * fs * 0.15 + fs * 0.4 : 0
        withEnt(c, 'drop', P(i, n), 0, cx(bx), cy(bx), u, () => {
          pen.box(c, { ...bx, y: bx.y - lift }, u, { fill: i === (d.hi ?? 0) ? 'accent' : 'card', r: bw * 0.08 })
          c.save(); c.translate(cx(bx), cy(bx) - lift); c.rotate(-Math.PI / 2); pen.chip(c, s, 0, 0, Math.min(bw * 0.42, fitSize(c, s, fs * 1.1, h * 0.85, { family: pen.family })), { kind: 'plain', align: 'center', color: i === (d.hi ?? 0) ? '#FFFFFF' : undefined }); c.restore()
        })
      })
      break
    }
    case 'mindmap': {
      const L = its(d, ['变量', '循环', '函数', '条件', '面向对象']).slice(0, 6)
      const ox = cx(b), oy = cy(b)
      const center = d.a ?? '基础'
      L.forEach((s, i) => {
        const ang = (i / L.length) * Math.PI * 2 - Math.PI / 2 + Math.sin(t * 0.4) * 0.02
        const x = ox + Math.cos(ang) * b.w * 0.34, y = oy + Math.sin(ang) * b.h * 0.36
        const pp = P(i + 1, L.length + 1)
        if (pp > 0) pen.line(c, [[ox, oy], [lerp(ox, x, E.out(pp)), lerp(oy, y, E.out(pp))]], u, { color: pen.sub, seed: i })
        withEnt(c, 'pop', pp, 0, x, y, u, () => void pen.chip(c, s, x, y, fs, { kind: 'chip', align: 'center' }))
      })
      withEnt(c, 'pop', P(0, L.length + 1), 0, ox, oy, u, () => void pen.chip(c, center, ox, oy, fs * 1.4, { kind: 'hi', align: 'center' }))
      break
    }
    case 'habit': {
      const cols = 7, rows = 5
      const cw = Math.min((b.w * 0.9) / cols, (b.h * 0.8) / rows)
      const x0 = cx(b) - (cw * cols) / 2, y0 = b.y + b.h * 0.08
      const fill = Math.floor((p >= 1 ? 20 + (t * 2) % 15 : 34 * p))
      for (let i = 0; i < cols * rows; i++) {
        const bx = { x: x0 + (i % cols) * cw + cw * 0.1, y: y0 + Math.floor(i / cols) * cw + cw * 0.1, w: cw * 0.8, h: cw * 0.8 }
        pen.box(c, bx, u, { fill: i < fill ? 'accent' : 'soft', r: cw * 0.18 })
      }
      lab(d.a ?? `连续 ${Math.min(35, fill)} 天`, cx(b), y0 + rows * cw + fs * 0.9, fs * 1.05, { acc: true, weight: 900 })
      break
    }
    case 'question': {
      const s = d.a ?? '为什么要学这个？'
      withEnt(c, 'punch', c01(p * 2), 0, b.x + b.w * 0.18, cy(b), u, () => void pen.chip(c, '?', b.x + b.w * 0.18, cy(b) + Math.sin(t * 2.4) * fs * 0.2, b.h * 0.5, { kind: 'big', align: 'center', acc: true }))
      const size = Math.min(b.h * 0.13, fs * 1.5)
      const lines = wrap(c, s, size, b.w * 0.58, { family: pen.head, weight: 900 }, 3)
      lines.forEach((ln, i) => withEnt(c, 'left', P(i + 1, lines.length + 1), 0, b.x + b.w * 0.36, cy(b), u, () => void pen.chip(c, ln, b.x + b.w * 0.36, cy(b) + (i - (lines.length - 1) / 2) * size * 1.35, size, { kind: 'plain', align: 'left', weight: 900 })))
      break
    }
    case 'stream': {
      const bx = inset(b, b.w * 0.05, b.h * 0.05)
      pen.box(c, bx, u, { fill: 'card' })
      const live = Math.floor(t * 1.6) % 2 === 0
      pen.chip(c, '● 直播中', bx.x + fs * 0.8, bx.y + fs * 0.9, fs * 0.8, { kind: 'tag', align: 'left', acc: live })
      const n = nums(d, 1, [100])[0]!
      lab(`${Math.round(n * E.out(p))} 人一起学`, bx.x + bx.w - fs * 0.8, bx.y + fs * 0.9, fs * 0.8, { align: 'right' })
      const ppl = 12
      for (let i = 0; i < ppl; i++) {
        const pp = c01(p * 2 - i * 0.08)
        if (pp <= 0) continue
        const x = bx.x + bx.w * (0.1 + 0.8 * ((i % 6) / 5)), y = bx.y + bx.h * (0.42 + Math.floor(i / 6) * 0.3)
        pen.icon(c, 'person', x, y + Math.sin(t * 2 + i) * fs * 0.05, fs * 1.2 * E.back(pp), u, i % 3 === 0 ? pen.accent : pen.sub)
      }
      break
    }
  }
  void g
}
