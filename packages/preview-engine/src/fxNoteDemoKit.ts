/**
 * 「便利签」MG 演示 / 录屏框共用的界面小零件：干净的白卡片 + 柔阴影 + 黑体（不是手绘涂鸦），
 * 像产品演示片里的 UI 动画。颜色跟着笔色走，深色纸上自动换深色卡片。
 */
import { clamp, clamp01, easeBack, easeInOut, easeOut, fillRR, hashN, lerp, prog, rgba, rrPath, setFont, shadowOff, shadowOn, type Box, type Ctx, type NE, type NFont, type Pict } from './fxNoteKit'

export type DS = {
  card: string
  panel: string
  line: string
  ink: string
  sub: string
  faint: string
  blue: string
  red: string
  green: string
  yellow: string
  purple: string
  orange: string
  dark: boolean
}
/** 设计色：卡片 / 面板 / 分隔线 / 主字 / 次字 + 几种强调色 */
export function ds(e: NE): DS {
  const d = e.pal.dark
  return {
    card: d ? '#263042' : '#ffffff',
    panel: d ? '#1d2534' : '#f3f5f9',
    line: d ? 'rgba(255,255,255,0.10)' : 'rgba(25,35,55,0.09)',
    ink: d ? '#f2efe8' : '#1d2735',
    sub: d ? '#a9b2c1' : '#6e798b',
    faint: d ? 'rgba(255,255,255,0.16)' : 'rgba(25,35,55,0.13)',
    blue: e.pal.blue,
    red: e.pal.red,
    green: e.pal.green,
    yellow: e.pal.hl,
    purple: '#7b61ff',
    orange: '#f59f3a',
    dark: d
  }
}
export const plain = (s: string): string => s.replace(/\*\*/g, '')
export const tall = (b: Box): boolean => b.h > b.w * 0.9
export const pop = (age: number, at: number, d = 0.45): number => easeBack(prog(age, at, d), 1.4)
export const fade = (age: number, at: number, d = 0.35): number => easeOut(prog(age, at, d))
/** 按比例放进框里（居中） */
export function fitBox(area: Box, ar: number, fill = 1): Box {
  let w = area.w * fill
  let h = w / ar
  if (h > area.h * fill) {
    h = area.h * fill
    w = h * ar
  }
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h }
}
export const sub = (b: Box, x: number, y: number, w: number, h: number): Box => ({ x: b.x + b.w * x, y: b.y + b.h * y, w: b.w * w, h: b.h * h })
/** 白卡片：圆角 + 柔阴影（depth 越大越浮） */
export function uiCard(e: NE, b: Box, o: { r?: number; fill?: string; depth?: number; stroke?: string } = {}): void {
  const c = e.ctx
  const depth = o.depth ?? 1
  c.save()
  if (depth > 0) shadowOn(c, e.S * 0.03 * depth, e.S * 0.011 * depth, e.pal.dark ? 0.4 : 0.13)
  fillRR(c, b, o.r ?? e.S * 0.016, o.fill ?? ds(e).card)
  shadowOff(c)
  if (o.stroke) {
    rrPath(c, b, o.r ?? e.S * 0.016)
    c.strokeStyle = o.stroke
    c.lineWidth = Math.max(1, e.S * 0.0018)
    c.stroke()
  }
  c.restore()
}
/** 一行字（maxW 放不下就缩字号，不截断）；返回画出来的宽度 */
export function txt(c: Ctx, s: string, x: number, y: number, size: number, color: string, o: { font?: NFont; align?: CanvasTextAlign; maxW?: number; alpha?: number } = {}): number {
  const font = o.font ?? 'sans'
  let sz = size
  setFont(c, sz, font)
  if (o.maxW) {
    for (let i = 0; i < 14 && c.measureText(s).width > o.maxW && sz > size * 0.45; i += 1) {
      sz *= 0.92
      setFont(c, sz, font)
    }
  }
  c.save()
  if (o.alpha !== undefined) c.globalAlpha *= clamp01(o.alpha)
  c.fillStyle = color
  c.textAlign = o.align ?? 'left'
  c.textBaseline = 'middle'
  c.fillText(s, x, y)
  c.restore()
  return c.measureText(s).width
}
/** 打字：前 k 比例的字 */
export function typed(s: string, k: number): string {
  const a = Array.from(s)
  return a.slice(0, Math.round(a.length * clamp01(k))).join('')
}
/** 软件窗口：标题栏三个圆点 + 标题，返回窗口里的内容区 */
export function windowChrome(e: NE, b: Box, title: string, o: { dark?: boolean; depth?: number } = {}): Box {
  const c = e.ctx
  const D = ds(e)
  const r = e.S * 0.016
  const bar = clamp(b.h * 0.085, e.S * 0.026, e.S * 0.05)
  const dark = o.dark ?? false
  uiCard(e, b, { r, fill: dark ? '#1c2230' : D.card, depth: o.depth ?? 1.2 })
  c.save()
  rrPath(c, b, r)
  c.clip()
  c.fillStyle = dark ? '#262d3d' : D.dark ? '#2e394d' : '#eef1f6'
  c.fillRect(b.x, b.y, b.w, bar)
  c.restore()
  const dots = ['#ff6058', '#ffbd2e', '#28c941']
  dots.forEach((col, i) => {
    c.fillStyle = col
    c.beginPath()
    c.arc(b.x + bar * (0.55 + i * 0.42), b.y + bar / 2, bar * 0.14, 0, Math.PI * 2)
    c.fill()
  })
  if (title) txt(c, title, b.x + b.w / 2, b.y + bar / 2, bar * 0.4, dark ? '#c6ccd8' : D.sub, { align: 'center', maxW: b.w * 0.6 })
  return { x: b.x, y: b.y + bar, w: b.w, h: b.h - bar }
}
/** 鼠标箭头（press 0..1 按下去时缩一点） */
export function cursor(e: NE, x: number, y: number, press = 0, size = 1): void {
  const c = e.ctx
  const s = e.S * 0.034 * size * (1 - press * 0.12)
  const pts: Array<[number, number]> = [[0, 0], [0, 1.02], [0.27, 0.77], [0.44, 1.12], [0.6, 1.04], [0.43, 0.7], [0.76, 0.7]]
  c.save()
  shadowOn(c, s * 0.35, s * 0.12, 0.3)
  c.beginPath()
  pts.forEach(([px, py], i) => (i ? c.lineTo(x + px * s, y + py * s) : c.moveTo(x + px * s, y + py * s)))
  c.closePath()
  c.fillStyle = '#16191f'
  c.fill()
  shadowOff(c)
  c.lineWidth = Math.max(1.2, s * 0.08)
  c.strokeStyle = '#ffffff'
  c.lineJoin = 'round'
  c.stroke()
  c.restore()
}
/** 点击的波纹（k 0..1） */
export function ripple(e: NE, x: number, y: number, k: number, color = 'rgba(47,111,208,0.9)'): void {
  if (k <= 0 || k >= 1) return
  const c = e.ctx
  c.save()
  c.globalAlpha *= 1 - k
  c.strokeStyle = color
  c.lineWidth = Math.max(1.5, e.S * 0.004)
  c.beginPath()
  c.arc(x, y, e.S * (0.012 + 0.04 * easeOut(k)), 0, Math.PI * 2)
  c.stroke()
  c.restore()
}
/** 胶囊小标签，返回宽高 */
export function chip(e: NE, x: number, y: number, text: string, size: number, bg: string, fg: string, align: 'left' | 'center' | 'right' = 'left', alpha = 1): { w: number; h: number } {
  const c = e.ctx
  setFont(c, size, 'sansb')
  const w = c.measureText(text).width + size * 1.3
  const h = size * 1.75
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x
  c.save()
  c.globalAlpha *= clamp01(alpha)
  fillRR(c, { x: x0, y: y - h / 2, w, h }, h / 2, bg)
  txt(c, text, x0 + w / 2, y, size, fg, { font: 'sansb', align: 'center' })
  c.restore()
  return { w, h }
}
/** 圆底对勾（k：先出圆，再画勾） */
export function checkDot(c: Ctx, cx: number, cy: number, r: number, color: string, k: number): void {
  if (k <= 0) return
  const a = easeBack(prog(k, 0, 0.55), 1.6)
  c.save()
  c.fillStyle = color
  c.beginPath()
  c.arc(cx, cy, r * a, 0, Math.PI * 2)
  c.fill()
  const m = prog(k, 0.35, 0.65)
  if (m > 0) {
    const p: Array<[number, number]> = [[-0.42, 0.02], [-0.12, 0.32], [0.45, -0.3]]
    c.strokeStyle = '#ffffff'
    c.lineWidth = r * 0.24
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    c.moveTo(cx + (p[0] as [number, number])[0] * r, cy + (p[0] as [number, number])[1] * r)
    const seg1 = clamp01(m * 2)
    const p1 = p[1] as [number, number]
    const p0 = p[0] as [number, number]
    c.lineTo(cx + lerp(p0[0], p1[0], seg1) * r, cy + lerp(p0[1], p1[1], seg1) * r)
    if (m > 0.5) {
      const p2 = p[2] as [number, number]
      const seg2 = clamp01(m * 2 - 1)
      c.lineTo(cx + lerp(p1[0], p2[0], seg2) * r, cy + lerp(p1[1], p2[1], seg2) * r)
    }
    c.stroke()
  }
  c.restore()
}
export function bar(c: Ctx, b: Box, k: number, fg: string, bg: string): void {
  fillRR(c, b, b.h / 2, bg)
  if (k > 0.001) fillRR(c, { x: b.x, y: b.y, w: Math.max(b.h, b.w * clamp01(k)), h: b.h }, b.h / 2, fg)
}
/** 声波的第 i 根柱子高度（0..1，固定种子） */
export const waveH = (i: number, seed = 0): number => {
  const a = 0.35 + 0.65 * hashN(i, seed + 11)
  const env = 0.55 + 0.45 * Math.sin(i * 0.37 + seed) * Math.sin(i * 0.11 + seed * 2)
  return clamp(a * (0.45 + Math.abs(env) * 0.75), 0.08, 1)
}
/** 一条声波（n 根柱子；from..to 只画这一段；colorOf 单根换颜色 / 返回 null 不画） */
export function wave(c: Ctx, b: Box, n: number, seed: number, color: string, k = 1, colorOf?: (i: number, x01: number) => string | null, hOf?: (i: number) => number): void {
  const gap = b.w / n
  const bw = Math.max(1, gap * 0.56)
  for (let i = 0; i < n; i += 1) {
    const x01 = i / n
    if (x01 > k) break
    const col = colorOf ? colorOf(i, x01) : color
    if (!col) continue
    const h = Math.max(bw, b.h * (hOf ? hOf(i) : waveH(i, seed)))
    fillRR(c, { x: b.x + i * gap + (gap - bw) / 2, y: b.y + (b.h - h) / 2, w: bw, h }, bw / 2, col)
  }
}
/** 沿着几个点走（k 0..1，每段缓动） */
export function along(pts: Array<[number, number]>, k: number): [number, number] {
  if (pts.length < 2) return pts[0] ?? [0, 0]
  const n = pts.length - 1
  const f = clamp01(k) * n
  const i = Math.min(n - 1, Math.floor(f))
  const u = easeInOut(f - i)
  const a = pts[i] as [number, number]
  const b2 = pts[i + 1] as [number, number]
  return [lerp(a[0], b2[0], u), lerp(a[1], b2[1], u)]
}

export type IconKind = 'doc' | 'mic' | 'scissors' | 'spark' | 'film' | 'music' | 'folder' | 'image' | 'clock' | 'warn' | 'undo' | 'search' | 'chat' | 'play' | 'export' | 'layers' | 'wave' | 'text' | 'user' | 'gear'
/** 线条小图标（cx, cy 中心，s 边长） */
export function icon(c: Ctx, kind: IconKind, cx: number, cy: number, s: number, color: string): void {
  const u = s / 2
  c.save()
  c.translate(cx, cy)
  c.strokeStyle = color
  c.fillStyle = color
  c.lineWidth = Math.max(1.4, s * 0.09)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const rr = (x: number, y: number, w: number, h: number, r: number): void => {
    rrPath(c, { x: x * u, y: y * u, w: w * u, h: h * u }, r * u)
  }
  c.beginPath()
  switch (kind) {
    case 'doc':
      rr(-0.62, -0.8, 1.24, 1.6, 0.16)
      c.stroke()
      c.beginPath()
      for (const y of [-0.35, 0, 0.35]) {
        c.moveTo(-0.32 * u, y * u)
        c.lineTo((y > 0.2 ? 0.1 : 0.32) * u, y * u)
      }
      c.stroke()
      break
    case 'mic':
      rr(-0.28, -0.85, 0.56, 1.05, 0.28)
      c.stroke()
      c.beginPath()
      c.arc(0, -0.05 * u, 0.55 * u, 0.1 * Math.PI, 0.9 * Math.PI)
      c.moveTo(0, 0.5 * u)
      c.lineTo(0, 0.85 * u)
      c.moveTo(-0.32 * u, 0.85 * u)
      c.lineTo(0.32 * u, 0.85 * u)
      c.stroke()
      break
    case 'scissors':
      c.arc(-0.42 * u, 0.5 * u, 0.26 * u, 0, Math.PI * 2)
      c.moveTo(0.68 * u, 0.5 * u)
      c.arc(0.42 * u, 0.5 * u, 0.26 * u, 0, Math.PI * 2)
      c.moveTo(-0.26 * u, 0.3 * u)
      c.lineTo(0.55 * u, -0.85 * u)
      c.moveTo(0.26 * u, 0.3 * u)
      c.lineTo(-0.55 * u, -0.85 * u)
      c.stroke()
      break
    case 'spark':
      for (const [x, y, r] of [[0, 0, 0.75], [0.62, -0.6, 0.28]] as const) {
        c.moveTo(x * u, (y - r) * u)
        c.quadraticCurveTo(x * u, y * u, (x + r) * u, y * u)
        c.quadraticCurveTo(x * u, y * u, x * u, (y + r) * u)
        c.quadraticCurveTo(x * u, y * u, (x - r) * u, y * u)
        c.quadraticCurveTo(x * u, y * u, x * u, (y - r) * u)
      }
      c.fill()
      break
    case 'film':
      rr(-0.8, -0.6, 1.6, 1.2, 0.14)
      c.stroke()
      c.beginPath()
      c.moveTo(-0.15 * u, -0.25 * u)
      c.lineTo(0.3 * u, 0)
      c.lineTo(-0.15 * u, 0.25 * u)
      c.closePath()
      c.fill()
      break
    case 'music':
      c.moveTo(-0.25 * u, 0.55 * u)
      c.lineTo(-0.25 * u, -0.7 * u)
      c.lineTo(0.6 * u, -0.85 * u)
      c.lineTo(0.6 * u, 0.4 * u)
      c.stroke()
      c.beginPath()
      c.ellipse(-0.45 * u, 0.6 * u, 0.24 * u, 0.18 * u, -0.3, 0, Math.PI * 2)
      c.ellipse(0.4 * u, 0.45 * u, 0.24 * u, 0.18 * u, -0.3, 0, Math.PI * 2)
      c.fill()
      break
    case 'folder':
      c.moveTo(-0.85 * u, -0.5 * u)
      c.lineTo(-0.25 * u, -0.5 * u)
      c.lineTo(-0.1 * u, -0.32 * u)
      c.lineTo(0.85 * u, -0.32 * u)
      c.lineTo(0.85 * u, 0.65 * u)
      c.lineTo(-0.85 * u, 0.65 * u)
      c.closePath()
      c.stroke()
      break
    case 'image':
      rr(-0.8, -0.62, 1.6, 1.24, 0.14)
      c.stroke()
      c.beginPath()
      c.moveTo(-0.6 * u, 0.42 * u)
      c.lineTo(-0.15 * u, -0.08 * u)
      c.lineTo(0.15 * u, 0.2 * u)
      c.lineTo(0.35 * u, 0.02 * u)
      c.lineTo(0.62 * u, 0.42 * u)
      c.stroke()
      c.beginPath()
      c.arc(0.35 * u, -0.3 * u, 0.12 * u, 0, Math.PI * 2)
      c.fill()
      break
    case 'clock':
      c.arc(0, 0, 0.8 * u, 0, Math.PI * 2)
      c.moveTo(0, -0.45 * u)
      c.lineTo(0, 0)
      c.lineTo(0.35 * u, 0.2 * u)
      c.stroke()
      break
    case 'warn':
      c.moveTo(0, -0.82 * u)
      c.lineTo(0.88 * u, 0.7 * u)
      c.lineTo(-0.88 * u, 0.7 * u)
      c.closePath()
      c.stroke()
      c.beginPath()
      c.moveTo(0, -0.25 * u)
      c.lineTo(0, 0.2 * u)
      c.stroke()
      c.beginPath()
      c.arc(0, 0.45 * u, 0.07 * u, 0, Math.PI * 2)
      c.fill()
      break
    case 'undo':
      c.arc(0.05 * u, 0.1 * u, 0.6 * u, Math.PI * 1.05, Math.PI * 0.55, false)
      c.stroke()
      c.beginPath()
      c.moveTo(-0.75 * u, -0.35 * u)
      c.lineTo(-0.55 * u, 0.12 * u)
      c.lineTo(-0.1 * u, -0.1 * u)
      c.stroke()
      break
    case 'search':
      c.arc(-0.15 * u, -0.15 * u, 0.5 * u, 0, Math.PI * 2)
      c.moveTo(0.22 * u, 0.22 * u)
      c.lineTo(0.75 * u, 0.75 * u)
      c.stroke()
      break
    case 'chat':
      rr(-0.8, -0.65, 1.6, 1.05, 0.3)
      c.stroke()
      c.beginPath()
      c.moveTo(-0.35 * u, 0.4 * u)
      c.lineTo(-0.5 * u, 0.8 * u)
      c.lineTo(0.05 * u, 0.4 * u)
      c.stroke()
      break
    case 'play':
      c.moveTo(-0.4 * u, -0.6 * u)
      c.lineTo(0.62 * u, 0)
      c.lineTo(-0.4 * u, 0.6 * u)
      c.closePath()
      c.fill()
      break
    case 'export':
      c.moveTo(0, 0.25 * u)
      c.lineTo(0, -0.8 * u)
      c.moveTo(-0.35 * u, -0.45 * u)
      c.lineTo(0, -0.8 * u)
      c.lineTo(0.35 * u, -0.45 * u)
      c.moveTo(-0.75 * u, 0.05 * u)
      c.lineTo(-0.75 * u, 0.75 * u)
      c.lineTo(0.75 * u, 0.75 * u)
      c.lineTo(0.75 * u, 0.05 * u)
      c.stroke()
      break
    case 'layers':
      for (const y of [-0.35, 0.05, 0.45]) {
        c.moveTo(-0.8 * u, y * u)
        c.lineTo(0, (y - 0.32) * u)
        c.lineTo(0.8 * u, y * u)
        c.lineTo(0, (y + 0.32) * u)
        c.closePath()
      }
      c.stroke()
      break
    case 'wave':
      for (let i = 0; i < 5; i += 1) {
        const h = [0.35, 0.75, 0.55, 0.85, 0.4][i] as number
        const x = (-0.64 + i * 0.32) * u
        c.moveTo(x, -h * u)
        c.lineTo(x, h * u)
      }
      c.stroke()
      break
    case 'text':
      c.moveTo(-0.7 * u, -0.6 * u)
      c.lineTo(0.7 * u, -0.6 * u)
      c.moveTo(0, -0.6 * u)
      c.lineTo(0, 0.7 * u)
      c.stroke()
      break
    case 'user':
      c.arc(0, -0.32 * u, 0.36 * u, 0, Math.PI * 2)
      c.moveTo(-0.7 * u, 0.8 * u)
      c.quadraticCurveTo(0, -0.05 * u, 0.7 * u, 0.8 * u)
      c.stroke()
      break
    case 'gear':
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2
        c.moveTo(Math.cos(a) * 0.55 * u, Math.sin(a) * 0.55 * u)
        c.lineTo(Math.cos(a) * 0.85 * u, Math.sin(a) * 0.85 * u)
      }
      c.stroke()
      c.beginPath()
      c.arc(0, 0, 0.5 * u, 0, Math.PI * 2)
      c.stroke()
      c.beginPath()
      c.arc(0, 0, 0.18 * u, 0, Math.PI * 2)
      c.stroke()
      break
  }
  c.restore()
}
/** 圆角方块里一个图标（像应用里的工具按钮） */
export function iconTile(e: NE, kind: IconKind, cx: number, cy: number, s: number, bg: string, fg = '#ffffff', k = 1): void {
  if (k <= 0) return
  const c = e.ctx
  const z = easeBack(clamp01(k), 1.5)
  c.save()
  c.translate(cx, cy)
  c.scale(z, z)
  c.translate(-cx, -cy)
  fillRR(c, { x: cx - s / 2, y: cy - s / 2, w: s, h: s }, s * 0.26, bg)
  icon(c, kind, cx, cy, s * 0.52, fg)
  c.restore()
}
/** 画面占位（没给素材时）：一块渐变 + 远山 + 人像剪影，hue 换颜色 */
export function scene(c: Ctx, b: Box, hue: number, t: number, p?: Pict | null): void {
  c.save()
  rrPath(c, b, Math.min(b.w, b.h) * 0.04)
  c.clip()
  if (p) {
    const ar = p.iw / Math.max(1, p.ih)
    let w = b.w
    let h = w / ar
    if (h < b.h) {
      h = b.h
      w = h * ar
    }
    c.drawImage(p.img, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h)
  } else {
    const g = c.createLinearGradient(b.x, b.y, b.x, b.y + b.h)
    g.addColorStop(0, `hsl(${hue}, 62%, 78%)`)
    g.addColorStop(1, `hsl(${(hue + 30) % 360}, 55%, 58%)`)
    c.fillStyle = g
    c.fillRect(b.x, b.y, b.w, b.h)
    c.fillStyle = `hsla(${(hue + 200) % 360}, 30%, 30%, 0.18)`
    c.beginPath()
    c.moveTo(b.x, b.y + b.h * 0.78)
    for (let i = 0; i <= 8; i += 1) c.lineTo(b.x + (b.w * i) / 8, b.y + b.h * (0.66 + 0.08 * Math.sin(i * 1.7 + hue)))
    c.lineTo(b.x + b.w, b.y + b.h)
    c.lineTo(b.x, b.y + b.h)
    c.fill()
    const s = Math.min(b.w, b.h)
    const cx = b.x + b.w * 0.5 + Math.sin(t * 0.8) * s * 0.01
    c.fillStyle = `hsla(${(hue + 190) % 360}, 35%, 22%, 0.55)`
    c.beginPath()
    c.arc(cx, b.y + b.h * 0.5, s * 0.13, 0, Math.PI * 2)
    c.fill()
    c.beginPath()
    c.ellipse(cx, b.y + b.h * 0.98, s * 0.3, s * 0.3, 0, Math.PI, 0)
    c.fill()
  }
  c.restore()
}
/** 演示上方的小标题（不加左边竖条：标题旁边单独一道竖条像文字光标）；返回下面剩的地方 */
export function demoHead(e: NE, box: Box, title: string, note: string, age: number): Box {
  if (!title && !note) return box
  const c = e.ctx
  const hs = clamp(Math.min(box.h * 0.072, box.w * 0.058), e.S * 0.026, e.S * 0.05)
  const k = easeOut(prog(age, 0, 0.45))
  const y = box.y + hs * 0.62
  c.save()
  c.globalAlpha *= k
  c.translate((1 - k) * -hs, 0)
  if (title) txt(c, plain(title), box.x, y, hs, e.pal.ink, { font: 'sansb', maxW: box.w * 0.96 })
  if (note) txt(c, plain(note), box.x, y + (title ? hs * 1.08 : 0), hs * 0.56, e.pal.soft, { maxW: box.w * 0.96 })
  c.restore()
  const used = hs * (title && note ? 2.25 : 1.55)
  return { x: box.x, y: box.y + used, w: box.w, h: box.h - used }
}
/** 卡片整体出场（从下面一点点浮上来 + 淡入）；返回 0..1 */
export function enter(c: Ctx, b: Box, age: number, d = 0.5): number {
  const k = easeOut(prog(age, 0, d))
  c.globalAlpha *= k
  c.translate(0, (1 - k) * b.h * 0.05)
  return k
}
export const hueOf = (i: number): number => [210, 340, 150, 35, 265, 190][i % 6] as number
export const accent = (D: DS, i: number): string => [D.blue, D.red, D.green, D.orange, D.purple, D.blue][i % 6] as string
export const soft = (col: string, a = 0.16): string => (col.startsWith('#') ? rgba(col, a) : col)
