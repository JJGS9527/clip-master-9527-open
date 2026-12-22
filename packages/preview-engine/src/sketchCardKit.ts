/**
 * 律动图文 风格7「手绘卡片」的画法工具：配色、纸面、白卡、铅笔描边、马克笔、手绘线条、文字排版、主画面窗。
 * 版式几何在 sketchCardLayouts.ts，关键词摆放在 sketchCardWords.ts，动画在 sketchCardMotion.ts，演示卡在 sketchCardDemos.ts，
 * 一帧完整画面在 sketchCardScene.ts（整片效果和效果图脚本都用它）。
 */
import { drawHostCrop } from './hostFraming'
import { hostCrop, type Focus } from './fxEb7TfLayout'

export type Ctx = CanvasRenderingContext2D
export type Box = { x: number; y: number; w: number; h: number }
export type Src = HTMLCanvasElement | HTMLImageElement | ImageBitmap | HTMLVideoElement | OffscreenCanvas

export type SkTheme = {
  key: string
  name: string
  paper: string
  paperMark: string
  card: string
  ink: string
  ink2: string
  mute: string
  line: string
  accent: string
  soft: string
  ok: string
  no: string
  paperKind: string
}

/** 配色：强调色全片只用一个（✓ 绿、✗ 红是语义色） */
export const SK_PALETTES: Array<[string, string, string, string]> = [
  ['lilac', '雾紫（默认）', '#7E86DA', '#E9EAFB'],
  ['coral', '珊瑚', '#D9735A', '#FBE8E1'],
  ['teal', '松石', '#3C8C86', '#DFF0EC'],
  ['mustard', '芥黄', '#C08E25', '#F7EDD5'],
  ['sky', '晴蓝', '#4E82C2', '#E2ECF8'],
  ['ink', '墨黑', '#2A2A30', '#E7E7EA']
]
export const SK_PAPERS: Array<[string, string]> = [
  ['mist', '雾灰纸（默认）'],
  ['dots', '点格本'],
  ['grid', '方格本'],
  ['lined', '横线本'],
  ['kraft', '牛皮纸'],
  ['cream', '米白道林纸']
]
const PAPER_BG: Record<string, [string, string]> = {
  mist: ['#ECECEF', '#E2E2E7'],
  dots: ['#EEEEF0', '#CFCFD8'],
  grid: ['#EFEFF1', '#DADAE2'],
  lined: ['#F1F0EC', '#D9D6CE'],
  kraft: ['#E4D6BF', '#CDB998'],
  cream: ['#F4F0E6', '#E3DCCB']
}

export function skTheme(pal: string, paper: string, over: { accent?: string; ink?: string; card?: string } = {}): SkTheme {
  const p = SK_PALETTES.find((x) => x[0] === pal) ?? SK_PALETTES[0]
  const bg = PAPER_BG[paper] ?? PAPER_BG.mist
  const accent = /^#[0-9a-f]{6}$/i.test(over.accent ?? '') ? over.accent! : p[2]
  return {
    key: p[0],
    name: p[1],
    paper: bg[0],
    paperMark: bg[1],
    card: /^#[0-9a-f]{6}$/i.test(over.card ?? '') ? over.card! : paper === 'kraft' ? '#FBF8F1' : '#FFFFFF',
    ink: /^#[0-9a-f]{6}$/i.test(over.ink ?? '') ? over.ink! : '#18181C',
    ink2: '#5E5E68',
    mute: '#9A9AA4',
    line: '#2B2B33',
    accent,
    soft: accent === p[2] ? p[3] : mix(accent, '#FFFFFF', 0.84),
    ok: '#2F7A4E',
    no: '#C2483B',
    paperKind: PAPER_BG[paper] ? paper : 'mist'
  }
}

// ── 数学 ───────────────────────────────────────────────────────────
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
export const clamp01 = (v: number): number => clamp(v, 0, 1)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const prog = (t: number, a: number, d: number): number => clamp01((t - a) / Math.max(1e-3, d))
export const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3
export const easeInOut = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
export const easeBack = (t: number, s = 1.7): number => {
  const x = clamp01(t) - 1
  return 1 + (s + 1) * x * x * x + s * x * x
}
export const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
export const inset = (b: Box, d: number, dy = d): Box => ({ x: b.x + d, y: b.y + dy, w: Math.max(1, b.w - d * 2), h: Math.max(1, b.h - dy * 2) })
export const rnd = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
/** 平滑噪声（-1..1） */
export function noise(x: number, seed: number): number {
  const i = Math.floor(x)
  const f = x - i
  const a = rnd(i + seed * 91.7)
  const b = rnd(i + 1 + seed * 91.7)
  const k = (1 - Math.cos(f * Math.PI)) / 2
  return (a + (b - a) * k) * 2 - 1
}
export function mix(a: string, b: string, k: number): string {
  const pa = hex(a),
    pb = hex(b)
  const c = pa.map((v, i) => Math.round(lerp(v, pb[i]!, k)))
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('')
}
function hex(c: string): number[] {
  const m = /^#?([0-9a-f]{6})$/i.exec(c)
  const n = m ? parseInt(m[1]!, 16) : 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export function rgba(c: string, a: number): string {
  const [r, g, b] = hex(c)
  return `rgba(${r},${g},${b},${clamp01(a)})`
}

// ── 字体 ───────────────────────────────────────────────────────────
/** 随包开源字体：思源黑体、霞鹜漫黑（手写马克笔感）、龙藏体（毛笔手写）、JetBrains Mono（计时 / 编号） */
export const SK_FONTS: Array<[string, string, string]> = [
  ['sans', '思源黑体（粗）', '"Noto Sans SC", "Source Han Sans SC", sans-serif'],
  ['marker', '霞鹜漫黑（手写）', '"LXGW Marker Gothic", "Noto Sans SC", sans-serif'],
  ['brush', '龙藏体（毛笔）', '"Long Cang", "LXGW Marker Gothic", "Noto Sans SC", sans-serif'],
  ['serif', '思源宋体', '"Noto Serif SC", "Source Han Serif SC", serif']
]
export const MONO = '"JetBrains Mono", "Noto Sans SC", monospace'
export const SANS = SK_FONTS[0]![2]
export const HAND = SK_FONTS[1]![2]
export const fontOf = (key: string): string => (SK_FONTS.find((f) => f[0] === key) ?? SK_FONTS[0]!)[2]
export function setFont(g: Ctx, size: number, weight: number | string = 700, family = SANS): void {
  g.font = `${weight} ${Math.max(1, size).toFixed(1)}px ${family}`
}
/** 字号缩到一行放得下（不小于 min 倍） */
export function fitSize(g: Ctx, text: string, maxW: number, size: number, weight: number | string = 700, family = SANS, min = 0.4): number {
  setFont(g, size, weight, family)
  const w = g.measureText(plain(text)).width
  if (w <= maxW || w <= 0) return size
  return Math.max(size * min, (size * maxW) / w)
}
export const plain = (s: string): string => s.replace(/\*\*/g, '')
/** 按字折行（中文逐字、英文按词），最多 maxLines 行，放不下的最后一行末尾加省略号 */
export function wrapText(g: Ctx, text: string, maxW: number, maxLines = 3): string[] {
  const src = plain(text).replace(/\s*\/\s*/g, '\n')
  const out: string[] = []
  for (const para of src.split('\n')) {
    const tokens = para.match(/[A-Za-z0-9%.,'’\-+:#@&]+|\s+|./gu) ?? []
    let line = ''
    for (const tk of tokens) {
      const next = line + tk
      if (g.measureText(next).width > maxW && line.trim()) {
        out.push(line.trim())
        line = tk.trimStart()
      } else line = next
    }
    if (line.trim()) out.push(line.trim())
  }
  if (out.length > maxLines) {
    const keep = out.slice(0, maxLines)
    keep[maxLines - 1] = keep[maxLines - 1]!.replace(/.$/u, '…')
    return keep
  }
  return out
}
/** 一行富文本：**词** 换强调色；align 左 / 中 / 右；返回画出的宽 */
export function richLine(g: Ctx, text: string, x: number, y: number, color: string, accent: string, align: CanvasTextAlign = 'left', alpha = 1): number {
  const parts = text.split('**')
  const total = g.measureText(plain(text)).width
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  g.save()
  g.textAlign = 'left'
  g.globalAlpha *= alpha
  parts.forEach((p, i) => {
    if (!p) return
    g.fillStyle = i % 2 ? accent : color
    g.fillText(p, cx, y)
    cx += g.measureText(p).width
  })
  g.restore()
  return total
}
/** 逐字显示：只画前 n 个字（打字机） */
export const typed = (s: string, k: number): string => {
  const chars = Array.from(plain(s))
  return chars.slice(0, Math.round(chars.length * clamp01(k))).join('')
}

// ── 纸面 ───────────────────────────────────────────────────────────
export function drawPaper(g: Ctx, W: number, H: number, th: SkTheme, t: number, grain = 1): void {
  const S = Math.min(W, H)
  g.save()
  g.fillStyle = th.paper
  g.fillRect(0, 0, W, H)
  const k = th.paperKind
  g.strokeStyle = th.paperMark
  g.fillStyle = th.paperMark
  if (k === 'dots') {
    const step = S * 0.034
    for (let y = step * 0.5; y < H; y += step) for (let x = step * 0.5; x < W; x += step) g.fillRect(x, y, S * 0.0026, S * 0.0026)
  } else if (k === 'grid') {
    const step = S * 0.04
    g.lineWidth = Math.max(1, S * 0.0009)
    g.beginPath()
    for (let x = 0; x < W; x += step) (g.moveTo(x, 0), g.lineTo(x, H))
    for (let y = 0; y < H; y += step) (g.moveTo(0, y), g.lineTo(W, y))
    g.stroke()
  } else if (k === 'lined') {
    const step = S * 0.05
    g.lineWidth = Math.max(1, S * 0.001)
    g.beginPath()
    for (let y = step; y < H; y += step) (g.moveTo(0, y), g.lineTo(W, y))
    g.stroke()
    g.strokeStyle = 'rgba(205,110,110,0.35)'
    g.beginPath()
    g.moveTo(W * 0.02, 0)
    g.lineTo(W * 0.02, H)
    g.stroke()
  }
  // 纸纹：稀疏的细点（按时间极慢漂移，静帧也有纸的颗粒）
  if (grain > 0) {
    const n = Math.round((W * H) / (S * S) * 900 * grain)
    for (let i = 0; i < n; i += 1) {
      const x = rnd(i * 3.1) * W
      const y = rnd(i * 7.7 + 1) * H
      g.fillStyle = rnd(i * 1.3) > 0.5 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.32)'
      g.fillRect(x, y, S * 0.0022, S * 0.0022)
    }
  }
  // 极轻的暗角，让卡片浮起来
  const vg = g.createRadialGradient(W / 2, H / 2, S * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.62)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(40,40,60,0.07)')
  g.fillStyle = vg
  g.fillRect(0, 0, W, H)
  void t
  g.restore()
}

// ── 铅笔描边路径 ───────────────────────────────────────────────────
export type Pt = [number, number]
/** 圆角矩形周长上的点（顺时针，从左上角圆弧之后开始），按法线方向加手抖 */
export function wobblyRect(b: Box, r: number, seed: number, amp: number, step: number): Pt[] {
  const rr = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  const ix0 = b.x + rr,
    iy0 = b.y + rr,
    ix1 = b.x + b.w - rr,
    iy1 = b.y + b.h - rr
  const per = 2 * (b.w + b.h - 4 * rr) + 2 * Math.PI * rr
  const n = Math.max(24, Math.min(600, Math.round(per / Math.max(1, step))))
  const pts: Pt[] = []
  const segs: Array<[number, (u: number) => Pt]> = [
    [ix1 - ix0, (u) => [ix0 + u * (ix1 - ix0), b.y]],
    [(Math.PI / 2) * rr, (u) => [ix1 + Math.sin(u * Math.PI / 2) * rr, iy0 - Math.cos(u * Math.PI / 2) * rr]],
    [iy1 - iy0, (u) => [b.x + b.w, iy0 + u * (iy1 - iy0)]],
    [(Math.PI / 2) * rr, (u) => [ix1 + Math.cos(u * Math.PI / 2) * rr, iy1 + Math.sin(u * Math.PI / 2) * rr]],
    [ix1 - ix0, (u) => [ix1 - u * (ix1 - ix0), b.y + b.h]],
    [(Math.PI / 2) * rr, (u) => [ix0 - Math.sin(u * Math.PI / 2) * rr, iy1 + Math.cos(u * Math.PI / 2) * rr]],
    [iy1 - iy0, (u) => [b.x, iy1 - u * (iy1 - iy0)]],
    [(Math.PI / 2) * rr, (u) => [ix0 - Math.cos(u * Math.PI / 2) * rr, iy0 - Math.sin(u * Math.PI / 2) * rr]]
  ]
  for (let i = 0; i <= n; i += 1) {
    let d = (i / n) * per
    let p: Pt = [b.x, b.y]
    for (let si = 0; si < segs.length; si += 1) {
      const [len, f] = segs[si]!
      if (d <= len || si === segs.length - 1) {
        p = f(len > 0 ? clamp01(d / len) : 0)
        break
      }
      d -= len
    }
    const qx = clamp(p[0], ix0, ix1),
      qy = clamp(p[1], iy0, iy1)
    let nx = p[0] - qx,
      ny = p[1] - qy
    const l = Math.hypot(nx, ny) || 1
    nx /= l
    ny /= l
    const o = noise(i * 0.09, seed) * amp + noise(i * 0.5, seed + 3) * amp * 0.25
    pts.push([p[0] + nx * o, p[1] + ny * o])
  }
  return pts
}
export function pathPts(g: Ctx, pts: Pt[], k = 1, close = false): void {
  const n = Math.max(2, Math.round(pts.length * clamp01(k)))
  g.beginPath()
  g.moveTo(pts[0]![0], pts[0]![1])
  for (let i = 1; i < n && i < pts.length; i += 1) g.lineTo(pts[i]![0], pts[i]![1])
  if (close && k >= 1) g.closePath()
}
/** 铅笔两遍描：一遍实、一遍虚错开一点 */
export function pencil(g: Ctx, pts: Pt[], color: string, lw: number, k = 1, alpha = 1): void {
  g.save()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.strokeStyle = color
  g.globalAlpha *= 0.88 * alpha
  g.lineWidth = lw
  pathPts(g, pts, k)
  g.stroke()
  g.globalAlpha *= 0.4
  g.lineWidth = lw * 0.7
  g.translate(lw * 0.6, lw * 0.4)
  pathPts(g, pts, k * 0.985)
  g.stroke()
  g.restore()
}
export function rrPath(g: Ctx, b: Box, r: number): void {
  const rr = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  g.beginPath()
  g.moveTo(b.x + rr, b.y)
  g.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, rr)
  g.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, rr)
  g.arcTo(b.x, b.y + b.h, b.x, b.y, rr)
  g.arcTo(b.x, b.y, b.x + b.w, b.y, rr)
  g.closePath()
}

export type CardLook = { r: number; shadow: number; sketch: number; lineW: number; seed: number; draw?: number; fillA?: number; fill?: string; dash?: boolean }
/** 白卡：柔投影 + 白底 + 铅笔描边（draw = 描边画到几成，手绘描边入场用） */
export function drawCard(g: Ctx, b: Box, th: SkTheme, o: CardLook): void {
  if (b.w < 2 || b.h < 2) return
  const S = Math.min(b.w, b.h)
  const fa = o.fillA ?? 1
  g.save()
  if (fa > 0.001) {
    g.save()
    g.globalAlpha *= fa
    if (o.shadow > 0) {
      g.shadowColor = `rgba(30,30,50,${0.12 * o.shadow})`
      g.shadowBlur = Math.max(4, o.r * 1.6)
      g.shadowOffsetY = Math.max(2, o.r * 0.35)
    }
    g.fillStyle = o.fill ?? th.card
    rrPath(g, b, o.r)
    g.fill()
    g.restore()
  }
  if (o.sketch > 0 || (o.draw ?? 1) < 1) {
    const pts = wobblyRect(b, o.r, o.seed, Math.max(0.6, o.lineW * 0.9 * Math.max(0.2, o.sketch)), Math.max(3, o.lineW * 3))
    if (o.dash) g.setLineDash([o.lineW * 5, o.lineW * 3.5])
    pencil(g, pts, th.line, o.lineW, o.draw ?? 1, o.sketch > 0 ? 1 : 0.9)
  }
  void S
  g.restore()
}

/** 标签胶囊（参考图左上「风格 · 纸片立体书」那种）：返回宽度 */
export function pill(g: Ctx, text: string, x: number, y: number, size: number, th: SkTheme, o: { bg?: string; fg?: string; align?: 'left' | 'center' | 'right'; alpha?: number; maxW?: number; family?: string } = {}): number {
  if (!text) return 0
  g.save()
  const fs = o.maxW ? fitSize(g, text, o.maxW - size * 1.4, size, 700, o.family ?? SANS, 0.6) : size
  setFont(g, fs, 700, o.family ?? SANS)
  const tw = g.measureText(plain(text)).width
  const w = tw + fs * 1.4,
    h = fs * 1.9
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x
  g.globalAlpha *= o.alpha ?? 1
  g.fillStyle = o.bg ?? th.soft
  rrPath(g, { x: x0, y: y - h / 2, w, h }, h / 2)
  g.fill()
  g.textBaseline = 'middle'
  richLine(g, text, x0 + fs * 0.7, y + fs * 0.04, o.fg ?? th.accent, th.ink)
  g.restore()
  return w
}

// ── 手绘线条 ───────────────────────────────────────────────────────
/** 马克笔高亮：锯齿边的扁块，从左往右刷出 */
export function marker(g: Ctx, x: number, y: number, w: number, h: number, color: string, k: number, seed = 1, alpha = 0.55): void {
  if (k <= 0 || w <= 0) return
  const ww = w * easeOut(k)
  g.save()
  g.globalAlpha *= alpha
  g.fillStyle = color
  g.beginPath()
  const n = 10
  for (let i = 0; i <= n; i += 1) g.lineTo(x + (ww * i) / n, y + h * 0.08 * noise(i * 0.7, seed))
  for (let i = n; i >= 0; i -= 1) g.lineTo(x + (ww * i) / n + h * 0.12, y + h + h * 0.1 * noise(i * 0.7, seed + 5))
  g.closePath()
  g.fill()
  g.restore()
}
/** 手写下划线（轻微波浪，结尾带一点回勾） */
export function underline(g: Ctx, x0: number, x1: number, y: number, color: string, lw: number, k: number, seed = 2): void {
  if (k <= 0) return
  const pts: Pt[] = []
  const n = 24
  for (let i = 0; i <= n; i += 1) {
    const u = i / n
    pts.push([lerp(x0, x1, u), y + noise(u * 3, seed) * lw * 1.4 + Math.sin(u * Math.PI) * lw * 0.8])
  }
  pts.push([x1 - lw * 3, y + lw * 2.6])
  pencil(g, pts, color, lw, easeOut(k))
}
/** 手绘圈（一圈多一点，首尾不闭合） */
export function scribbleCircle(g: Ctx, cx: number, cy: number, rx: number, ry: number, color: string, lw: number, k: number, seed = 3): void {
  if (k <= 0) return
  const pts: Pt[] = []
  const n = 60
  const a0 = -2.4 + rnd(seed) * 0.4
  for (let i = 0; i <= n; i += 1) {
    const u = i / n
    const a = a0 + u * Math.PI * 2.18
    const s = 1 + noise(u * 4, seed) * 0.05 + u * 0.06
    pts.push([cx + Math.cos(a) * rx * s, cy + Math.sin(a) * ry * s])
  }
  pencil(g, pts, color, lw, easeOut(k))
}
/** 手绘箭头（带弧度，箭头两笔） */
export function handArrow(g: Ctx, x0: number, y0: number, x1: number, y1: number, color: string, lw: number, k: number, bend = 0.18, seed = 4): void {
  if (k <= 0) return
  const mx = (x0 + x1) / 2 - (y1 - y0) * bend,
    my = (y0 + y1) / 2 + (x1 - x0) * bend
  const pts: Pt[] = []
  const n = 26
  for (let i = 0; i <= n; i += 1) {
    const u = i / n
    const a = (1 - u) ** 2,
      b = 2 * u * (1 - u),
      c = u * u
    pts.push([a * x0 + b * mx + c * x1 + noise(u * 3, seed) * lw * 0.6, a * y0 + b * my + c * y1 + noise(u * 3, seed + 1) * lw * 0.6])
  }
  const ek = easeOut(k)
  pencil(g, pts, color, lw, ek)
  if (ek > 0.92) {
    const end = pts[pts.length - 1]!,
      pre = pts[pts.length - 4]!
    const ang = Math.atan2(end[1] - pre[1], end[0] - pre[0])
    const L = lw * 5.5
    for (const s of [-1, 1]) {
      const a = ang + Math.PI + s * 0.5
      pencil(g, [end, [end[0] + Math.cos(a) * L, end[1] + Math.sin(a) * L]], color, lw, 1)
    }
  }
}
export function check(g: Ctx, x: number, y: number, s: number, color: string, lw: number, k = 1): void {
  if (k <= 0) return
  pencil(g, [[x, y + s * 0.52], [x + s * 0.18, y + s * 0.7], [x + s * 0.38, y + s * 0.9], [x + s * 0.65, y + s * 0.42], [x + s, y]], color, lw, easeOut(k))
}
export function cross(g: Ctx, x: number, y: number, s: number, color: string, lw: number, k = 1): void {
  if (k <= 0) return
  pencil(g, [[x, y], [x + s, y + s]], color, lw, clamp01(k * 2))
  if (k > 0.5) pencil(g, [[x + s, y], [x, y + s]], color, lw, clamp01(k * 2 - 1))
}
/** 边角小涂鸦：只画在内容外沿（星、闪光线、波浪线、小圈、加号、心） */
export const SK_DOODLES = ['star', 'spark', 'squiggle', 'loop', 'plus', 'heart', 'dash', 'swirl'] as const
export function doodle(g: Ctx, kind: string, x: number, y: number, s: number, color: string, lw: number, k = 1, seed = 5): void {
  if (k <= 0) return
  const pts: Pt[] = []
  if (kind === 'star') {
    for (let i = 0; i <= 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const r = i % 2 ? s * 0.22 : s * 0.5
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r])
    }
    pencil(g, pts, color, lw, k)
  } else if (kind === 'spark') {
    for (let i = 0; i < 3; i += 1) {
      const a = -Math.PI * 0.85 + i * 0.42
      pencil(g, [[x + Math.cos(a) * s * 0.2, y + Math.sin(a) * s * 0.2], [x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55]], color, lw, clamp01(k * 3 - i))
    }
  } else if (kind === 'squiggle') {
    for (let i = 0; i <= 30; i += 1) pts.push([x - s * 0.5 + (s * i) / 30, y + Math.sin(i * 0.75 + seed) * s * 0.12])
    pencil(g, pts, color, lw, k)
  } else if (kind === 'loop') {
    for (let i = 0; i <= 50; i += 1) {
      const u = i / 50
      pts.push([x - s * 0.5 + u * s + Math.cos(u * Math.PI * 6) * s * 0.1, y + Math.sin(u * Math.PI * 6) * s * 0.14])
    }
    pencil(g, pts, color, lw, k)
  } else if (kind === 'plus') {
    pencil(g, [[x - s * 0.3, y], [x + s * 0.3, y]], color, lw, clamp01(k * 2))
    pencil(g, [[x, y - s * 0.3], [x, y + s * 0.3]], color, lw, clamp01(k * 2 - 1))
  } else if (kind === 'heart') {
    for (let i = 0; i <= 40; i += 1) {
      const a = (i / 40) * Math.PI * 2
      pts.push([x + s * 0.03 * 16 * Math.sin(a) ** 3, y - s * 0.03 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))])
    }
    pencil(g, pts, color, lw, k)
  } else if (kind === 'dash') {
    for (let i = 0; i < 3; i += 1) pencil(g, [[x - s * 0.4, y + (i - 1) * s * 0.18], [x + s * 0.4 - i * s * 0.12, y + (i - 1) * s * 0.18]], color, lw, clamp01(k * 3 - i))
  } else {
    for (let i = 0; i <= 50; i += 1) {
      const u = i / 50
      const a = u * Math.PI * 4
      pts.push([x + Math.cos(a) * s * 0.5 * u, y + Math.sin(a) * s * 0.5 * u])
    }
    pencil(g, pts, color, lw, k)
  }
}

// ── 主画面窗 ───────────────────────────────────────────────────────
export const SK_HOST_SHAPES: Array<[string, string]> = [
  ['round', '圆角矩形'],
  ['circle', '圆形'],
  ['arch', '拱形'],
  ['polaroid', '拍立得'],
  ['ticket', '票根'],
  ['phone', '手机竖屏'],
  ['blob', '手绘圆角'],
  ['tab', '文件夹页签']
]
/** 窗口的形状路径（circle 在框里取最大的圆；polaroid 是白边里面的照片区） */
export function hostShapePath(g: Ctx, b: Box, shape: string, r: number, seed = 1): Box {
  let a = b
  if (shape === 'circle') {
    const d = Math.min(b.w, b.h)
    a = { x: b.x + (b.w - d) / 2, y: b.y + (b.h - d) / 2, w: d, h: d }
    g.beginPath()
    g.arc(a.x + d / 2, a.y + d / 2, d / 2, 0, Math.PI * 2)
    return a
  }
  if (shape === 'arch') {
    const rr = Math.min(b.w / 2, b.h / 2)
    g.beginPath()
    g.moveTo(b.x, b.y + b.h - r)
    g.lineTo(b.x, b.y + rr)
    g.arc(b.x + b.w / 2, b.y + rr, b.w / 2, Math.PI, 0, false)
    g.lineTo(b.x + b.w, b.y + b.h - r)
    g.arcTo(b.x + b.w, b.y + b.h, b.x + b.w - r, b.y + b.h, r)
    g.lineTo(b.x + r, b.y + b.h)
    g.arcTo(b.x, b.y + b.h, b.x, b.y + b.h - r, r)
    g.closePath()
    return a
  }
  if (shape === 'polaroid') {
    const m = Math.min(b.w, b.h) * 0.05
    a = { x: b.x + m, y: b.y + m, w: b.w - m * 2, h: b.h - m * 4.2 }
    rrPath(g, a, r * 0.25)
    return a
  }
  if (shape === 'ticket') {
    const n = Math.min(b.w, b.h) * 0.07
    g.beginPath()
    g.moveTo(b.x + r, b.y)
    g.lineTo(b.x + b.w - r, b.y)
    g.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + r, r)
    g.lineTo(b.x + b.w, b.y + b.h / 2 - n)
    g.arc(b.x + b.w, b.y + b.h / 2, n, -Math.PI / 2, Math.PI / 2, true)
    g.lineTo(b.x + b.w, b.y + b.h - r)
    g.arcTo(b.x + b.w, b.y + b.h, b.x + b.w - r, b.y + b.h, r)
    g.lineTo(b.x + r, b.y + b.h)
    g.arcTo(b.x, b.y + b.h, b.x, b.y + b.h - r, r)
    g.lineTo(b.x, b.y + b.h / 2 + n)
    g.arc(b.x, b.y + b.h / 2, n, Math.PI / 2, -Math.PI / 2, true)
    g.lineTo(b.x, b.y + r)
    g.arcTo(b.x, b.y, b.x + r, b.y, r)
    g.closePath()
    return a
  }
  if (shape === 'phone') {
    const ww = Math.min(b.w, b.h * 0.56)
    a = { x: b.x + (b.w - ww) / 2, y: b.y, w: ww, h: b.h }
    rrPath(g, a, ww * 0.14)
    return a
  }
  if (shape === 'blob') {
    const pts = wobblyRect(b, Math.min(b.w, b.h) * 0.22, seed, Math.min(b.w, b.h) * 0.018, 6)
    pathPts(g, pts, 1, true)
    return a
  }
  if (shape === 'tab') {
    const th = Math.min(b.h * 0.1, b.w * 0.12)
    a = { x: b.x, y: b.y + th, w: b.w, h: b.h - th }
    g.beginPath()
    g.moveTo(b.x, b.y + th + r)
    g.arcTo(b.x, b.y, b.x + r, b.y, r)
    g.lineTo(b.x + b.w * 0.36, b.y)
    g.lineTo(b.x + b.w * 0.42, b.y + th)
    g.lineTo(b.x + b.w - r, b.y + th)
    g.arcTo(b.x + b.w, b.y + th, b.x + b.w, b.y + th + r, r)
    g.lineTo(b.x + b.w, b.y + b.h - r)
    g.arcTo(b.x + b.w, b.y + b.h, b.x + b.w - r, b.y + b.h, r)
    g.lineTo(b.x + r, b.y + b.h)
    g.arcTo(b.x, b.y + b.h, b.x, b.y + b.h - r, r)
    g.closePath()
    return a
  }
  rrPath(g, b, r)
  return a
}

export type HostPaint = { snap: Src | null; content: Box | null; focus: Focus }
/** 主画面窗：底卡（拍立得 / 手机是白框）→ 裁进形状 → 铅笔描边；没有主画面时画一块浅色占位 */
export function drawHostWin(g: Ctx, host: HostPaint, b: Box, shape: string, th: SkTheme, o: { r: number; sketch: number; lineW: number; seed: number; shadow: number; alpha?: number; faceFrac?: number; zoom?: number; label?: string }): void {
  if (b.w < 4 || b.h < 4) return
  g.save()
  g.globalAlpha *= o.alpha ?? 1
  const frame = shape === 'polaroid' || shape === 'phone'
  // 投影 + 白框
  g.save()
  if (o.shadow > 0) {
    g.shadowColor = `rgba(30,30,50,${0.14 * o.shadow})`
    g.shadowBlur = Math.max(4, o.r * 1.6)
    g.shadowOffsetY = Math.max(2, o.r * 0.35)
  }
  g.fillStyle = frame ? th.card : '#CFCFD6'
  const photo = frame ? (shape === 'phone' ? hostShapePath(g, b, 'phone', o.r) : (rrPath(g, b, o.r * 0.3), b)) : hostShapePath(g, b, shape, o.r, o.seed)
  g.fill()
  g.restore()
  let clipBox: Box
  if (shape === 'phone') {
    const pad = photo.w * 0.045
    const inner = { x: photo.x + pad, y: photo.y + pad, w: photo.w - pad * 2, h: photo.h - pad * 2 }
    rrPath(g, inner, inner.w * 0.11)
    clipBox = inner
  } else clipBox = hostShapePath(g, b, shape, o.r, o.seed)
  g.save()
  g.clip()
  if (host.snap && host.content) {
    const s = hostCrop(host.content, clipBox, host.focus, o.zoom ?? 1, o.faceFrac ?? 0)
    drawHostCrop(g, host.snap, host.content, s, clipBox)
  } else {
    g.fillStyle = mix(th.soft, '#FFFFFF', 0.3)
    g.fillRect(clipBox.x, clipBox.y, clipBox.w, clipBox.h)
  }
  g.restore()
  // 描边
  if (o.sketch > 0) {
    if (shape === 'circle') {
      const d = Math.min(b.w, b.h)
      scribbleCircle(g, b.x + b.w / 2, b.y + b.h / 2, d / 2 + o.lineW, d / 2 + o.lineW, th.line, o.lineW, 1, o.seed)
    } else if (shape === 'round' || shape === 'blob' || shape === 'polaroid') {
      pencil(g, wobblyRect(shape === 'polaroid' ? b : b, shape === 'polaroid' ? o.r * 0.3 : o.r, o.seed, o.lineW * 0.9 * o.sketch, o.lineW * 3), th.line, o.lineW)
    } else {
      g.save()
      g.strokeStyle = th.line
      g.globalAlpha *= 0.85
      g.lineWidth = o.lineW
      if (shape === 'phone') rrPath(g, photo, photo.w * 0.14)
      else hostShapePath(g, b, shape, o.r, o.seed)
      g.stroke()
      g.restore()
    }
  }
  if (shape === 'phone') {
    g.fillStyle = th.line
    rrPath(g, { x: photo.x + photo.w * 0.38, y: photo.y + photo.w * 0.06, w: photo.w * 0.24, h: photo.w * 0.05 }, photo.w * 0.025)
    g.fill()
  }
  if (shape === 'polaroid' && o.label) {
    const fs = Math.min(b.w * 0.09, b.h * 0.07)
    setFont(g, fs, 400, HAND)
    g.fillStyle = th.ink2
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(o.label, b.x + b.w / 2, b.y + b.h - (b.h - clipBox.h - (clipBox.y - b.y)) / 2)
  }
  g.restore()
}
