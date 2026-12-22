/**
 * 三维动效 风格5「手绘科普」的演示场景（通用 + 电学）。化学的在 fxEb7SciChem.ts。
 *
 * 每个场景是一个函数：拿到一块框 b、这一段开始了几秒 a、这一段多长 d、props（编排里写的字段），
 * 自己把整段 MG 演示画完（入场、运动、停着时也一直在动）。框可能是横的、竖的、方的（随画面比例和版式变），
 * 场景按框的长宽比自己换排法。
 */
import {
  arrow,
  back,
  ball,
  boltPts,
  clamp,
  clamp01,
  dots,
  drips,
  easeIn,
  easeInOut,
  easeOut,
  ellPts,
  fitSize,
  hatch,
  lerp,
  line,
  mix,
  paint,
  popChars,
  prog,
  rectPts,
  rgba,
  rnd,
  segPts,
  smooth,
  sparkle,
  speedLines,
  spring,
  starPts,
  stroke,
  text,
  textBlock,
  textWidth,
  wob,
  type Box,
  type Ink,
  type P
} from './fxEb7SciKit'

// ── 场景接口 ─────────────────────────────────────────────────────────

export type Props = Record<string, unknown>

export type Scene = {
  k: Ink
  /** 内容框（面板里面去掉留白） */
  b: Box
  /** 这一段开始了几秒 */
  a: number
  /** 这一段多长（秒） */
  d: number
  p: Props
  /** 这一段的主色 / 第二色 */
  col: string
  col2: string
  seed: number
  /** 没有面板（贴在主播画面上的大字） */
  sticker: boolean
  /** 素材图（1..4） */
  img: (n: number) => CanvasImageSource | null
}

export type SceneDef = {
  fn: (s: Scene) => void
  cn: string
  note: string
  /** 字段 → 说明 */
  props: Array<[string, string]>
  subject: 'gen' | 'elec' | 'chem'
  /** 能直接贴在主播画面上（版式 host 时不画面板） */
  sticker?: boolean
  /** 画面内容多（自动版式优先给大块：full / corner） */
  big?: boolean
}

// ── 字段 ─────────────────────────────────────────────────────────────

export function ps(p: Props, key: string, d = ''): string {
  const v = p[key]
  if (typeof v === 'string') return v.trim() || d
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return d
}
export function pn(p: Props, key: string, d: number): number {
  const v = p[key]
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v.replace(/[^0-9.+\-eE]/g, '')) : Number.NaN
  return Number.isFinite(n) ? n : d
}
export function pb(p: Props, key: string, d: boolean): boolean {
  const v = p[key]
  if (typeof v === 'boolean') return v
  if (v === 'true' || v === 1 || v === '1') return true
  if (v === 'false' || v === 0 || v === '0') return false
  return d
}
/** 列表：数组，或用 | / 换行 分开的字符串（[年份, 文字] 这种二元组合成「年份 文字」） */
export function pl(p: Props, key: string): string[] {
  const v = p[key]
  if (Array.isArray(v)) return v.map((x) => (Array.isArray(x) ? x.map((y) => String(y)).join(' ') : typeof x === 'object' && x ? Object.values(x as Props).map((y) => String(y)).join(' ') : String(x))).map((s) => s.trim()).filter(Boolean)
  if (typeof v === 'string') return v.split(/\s*[|｜\n]\s*/).map((s) => s.trim()).filter(Boolean)
  return []
}
/** 「1831 法拉第：电磁感应」→ 头 1831 + 文字 */
export function headOf(s: string): { h: string; t: string } {
  const m = /^(\S+)\s+(.+)$/.exec(s.trim())
  return m ? { h: m[1] as string, t: (m[2] as string).trim() } : { h: s.trim(), t: '' }
}
/** 「直流 110」→ 标签 + 数（最后一个数字） */
export function valOf(s: string): { label: string; v: number } {
  const m = /^(.*?)[\s:：=]*(-?\d+(?:\.\d+)?)\s*[^\d]*$/.exec(s.trim())
  if (!m) return { label: s.trim(), v: 0 }
  return { label: (m[1] as string).trim(), v: parseFloat(m[2] as string) }
}
export function fmtNum(v: number, dec: number): string {
  const s = v.toFixed(Math.max(0, Math.min(3, dec)))
  if (Math.abs(v) < 10000) return s
  const [i, f] = s.split('.')
  return `${(i as string).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${f ? `.${f}` : ''}`
}

// ── 共用的小零件 ─────────────────────────────────────────────────────

/** 小字：面板上是墨色；贴在主播画面上（sticker）时白字粗墨边才读得清 */
export function lbl(s: Scene, size: number): { fill: string; lw: number; shade: string | null } {
  return s.sticker ? { fill: '#fffdf5', lw: size * 0.2, shade: s.k.pal.ink } : { fill: s.k.pal.ink, lw: 0, shade: null }
}

export const u0 = (b: Box): number => Math.min(b.w, b.h)

/** 一块手画的标签牌（圆角块 + 字） */
export function tag(k: Ink, s: string, cx: number, cy: number, size: number, bg: string, o: { fill?: string; rot?: number; scale?: number; alpha?: number; seed?: number; maxW?: number } = {}): { w: number; h: number } {
  if (!s) return { w: 0, h: 0 }
  const sz = o.maxW ? fitSize(k, s, size, o.maxW - size * 1.1) : size
  const w = textWidth(k, s, sz) + sz * 1.1
  const h = sz * 1.6
  const sc = o.scale ?? 1
  if (sc <= 0.01) return { w, h }
  const { c } = k
  c.save()
  if (o.alpha !== undefined) c.globalAlpha *= clamp01(o.alpha)
  c.translate(cx, cy)
  c.rotate(o.rot ?? 0)
  c.scale(sc, sc)
  paint(k, wob(k, rectPts({ x: -w / 2, y: -h / 2, w, h }, h * 0.32, k.S * 0.03), true, o.seed ?? 5, 0.7), bg, { off: 0.006 })
  text(k, s, 0, 0, sz, { fill: o.fill ?? '#fffdf6', lw: sz * 0.15, shade: null })
  c.restore()
  return { w, h }
}

/** 燕尾彩带 */
export function ribbon(k: Ink, cx: number, cy: number, w: number, h: number, col: string, seed: number): void {
  const x0 = cx - w / 2
  const x1 = cx + w / 2
  const y0 = cy - h / 2
  const y1 = cy + h / 2
  const n = h * 0.45
  const tails: P[][] = [
    [[x0 - n * 1.6, y0 + h * 0.28], [x0 + n, y0 + h * 0.28], [x0 + n, y1 + h * 0.28], [x0 - n * 1.6, y1 + h * 0.28], [x0 - n * 0.9, cy + h * 0.28]],
    [[x1 + n * 1.6, y0 + h * 0.28], [x1 - n, y0 + h * 0.28], [x1 - n, y1 + h * 0.28], [x1 + n * 1.6, y1 + h * 0.28], [x1 + n * 0.9, cy + h * 0.28]]
  ]
  for (const t of tails) paint(k, wob(k, t, true, seed + 3, 0.5), mix(col, k.pal.ink, 0.3), { shade: null })
  const band: P[] = [...segPts(x0, y0, x1, y0, 6), ...segPts(x1, y1, x0, y1, 6)]
  paint(k, wob(k, band, true, seed, 0.6), col, { off: 0.006 })
}

/** 一圈星星闪光（围着 cx,cy 半径 r，n 颗轮流闪） */
export function twinkles(k: Ink, cx: number, cy: number, rx: number, ry: number, n: number, seed: number, a: number, cols: string[]): void {
  for (let i = 0; i < n; i += 1) {
    const ang = rnd(seed, i) * Math.PI * 2
    const ph = rnd(seed, i, 2) * 2
    const life = ((a + ph) % 1.6) / 1.6
    const sc = Math.sin(Math.PI * life)
    if (sc < 0.05) continue
    const rr = 0.75 + rnd(seed, i, 3) * 0.35
    sparkle(k, cx + Math.cos(ang) * rx * rr, cy + Math.sin(ang) * ry * rr, k.S * (0.012 + rnd(seed, i, 4) * 0.014) * sc, cols[i % cols.length] as string, life * 2, seed + i)
  }
}

/** 一个溅开的颜料团（关键词背后、爆炸） */
function splatPts(cx: number, cy: number, R: number, seed: number): P[] {
  const pts: P[] = []
  const n = 22
  for (let i = 0; i < n; i += 1) {
    const ang = (i / n) * Math.PI * 2
    const spike = i % 2 === 0 ? 0.95 + rnd(seed, i) * 0.35 : 0.62 + rnd(seed, i) * 0.12
    pts.push([cx + Math.cos(ang) * R * spike, cy + Math.sin(ang) * R * spike * 0.86])
  }
  return pts
}
export function splat(k: Ink, cx: number, cy: number, R: number, col: string, seed: number, e: number): void {
  if (e <= 0.01 || R < 2) return
  const r = R * e
  paint(k, wob(k, splatPts(cx, cy, r, seed), true, seed, 0.8), col, { off: 0.01 })
  for (let i = 0; i < 7; i += 1) {
    const ang = rnd(seed, i, 9) * Math.PI * 2
    const dist = r * (1.12 + rnd(seed, i, 8) * 0.35)
    const rr = r * (0.04 + rnd(seed, i, 7) * 0.06)
    paint(k, wob(k, ellPts(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.86, rr, rr, 10), true, seed + i, 0.4), col, { shade: null, lw: k.lw * 0.6 })
  }
}

/** 手画的小屏幕（示波器格子） */
export function scope(k: Ink, g: Box, seed: number, fill = '#fffdf4'): void {
  paint(k, wob(k, rectPts(g, Math.min(g.w, g.h) * 0.08, k.S * 0.03), true, seed, 0.6), fill, { off: 0.006 })
  const { c } = k
  c.save()
  c.beginPath()
  c.rect(g.x, g.y, g.w, g.h)
  c.clip()
  const st = Math.max(8, Math.min(g.w, g.h) / 5)
  for (let x = g.x + st; x < g.x + g.w; x += st) line(k, x, g.y + 2, x, g.y + g.h - 2, seed + x, 1, rgba(k.pal.ink, 0.12))
  for (let y = g.y + st; y < g.y + g.h; y += st) line(k, g.x + 2, y, g.x + g.w - 2, y, seed + y, 1, rgba(k.pal.ink, 0.12))
  c.restore()
}

/** 粗的彩色曲线（先一道墨边再一道颜色） */
export function fatCurve(k: Ink, pts: P[], col: string, w: number, seed: number): void {
  if (pts.length < 2) return
  const path = wob(k, pts, false, seed, 0.5)
  stroke(k, path, w + k.lw * 1.4)
  stroke(k, path, w, col)
}

/** 图片尺寸 */
export function dimsOf(img: CanvasImageSource): { w: number; h: number } {
  const o = img as unknown as { naturalWidth?: number; naturalHeight?: number; videoWidth?: number; videoHeight?: number; width?: number | { baseVal?: { value: number } }; height?: number | { baseVal?: { value: number } } }
  const w = o.naturalWidth || o.videoWidth || (typeof o.width === 'number' ? o.width : 0) || 1
  const h = o.naturalHeight || o.videoHeight || (typeof o.height === 'number' ? o.height : 0) || 1
  return { w, h }
}

/** 铺满（裁切）画一张图 */
export function coverImg(c: CanvasRenderingContext2D, img: CanvasImageSource, b: Box): void {
  const { w, h } = dimsOf(img)
  const s = Math.max(b.w / w, b.h / h)
  const sw = b.w / s
  const sh = b.h / s
  c.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, b.x, b.y, b.w, b.h)
}

/** 小灯泡（亮度 0..1） */
export function bulb(k: Ink, cx: number, cy: number, r: number, glow: number, seed: number): void {
  const { pal } = k
  const g = clamp01(glow)
  if (g > 0.02) {
    for (let i = 3; i >= 1; i -= 1) {
      const rr = r * (1 + i * 0.42 * (0.6 + g * 0.6))
      const pth = wob(k, ellPts(cx, cy, rr, rr, 22), true, seed + i, 0.8)
      k.c.save()
      k.c.globalAlpha *= g * (0.16 + (3 - i) * 0.08)
      k.c.fillStyle = pal.y
      k.c.fill(pth)
      k.c.restore()
    }
    for (let i = 0; i < 10; i += 1) {
      const ang = (i / 10) * Math.PI * 2 + 0.3
      const r0 = r * 1.35
      const r1 = r * (1.35 + 0.55 * g * (0.7 + rnd(seed, i, k.b) * 0.5))
      line(k, cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0, cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1, seed + i, k.lw * 0.8, mix(pal.o, pal.ink, 0.2), g)
    }
  }
  // 玻璃泡 + 颈
  const glass: P[] = [...ellPts(cx, cy, r, r, 24, 0, Math.PI * 0.72, Math.PI * 2.28)]
  glass.push([cx + r * 0.42, cy + r * 1.05], [cx - r * 0.42, cy + r * 1.05])
  paint(k, wob(k, glass, true, seed, 0.6), mix('#fffbea', pal.y, 0.15 + g * 0.85), { shade: null })
  // 灯丝
  const fil: P[] = []
  for (let i = 0; i <= 6; i += 1) fil.push([cx - r * 0.35 + (i / 6) * r * 0.7, cy + (i % 2 ? -r * 0.18 : r * 0.08)])
  stroke(k, wob(k, fil, false, seed + 5, 0.4), k.lw * 0.8, mix(pal.ink, pal.o, g))
  // 螺口
  const base: Box = { x: cx - r * 0.44, y: cy + r * 1.02, w: r * 0.88, h: r * 0.62 }
  const bp = wob(k, rectPts(base, r * 0.12, k.S * 0.02), true, seed + 7, 0.5)
  paint(k, bp, mix(pal.paper2, pal.ink, 0.25), { shade: null })
  hatch(k, bp, base, pal.ink, 0.012, 0.2, 0.5, seed)
}

// ── 通用：标题 ───────────────────────────────────────────────────────

function sTitle(s: Scene): void {
  const { k, b, a } = s
  const u = u0(b)
  const cx = b.x + b.w / 2
  const sub = ps(s.p, 'sub')
  const cy = b.y + b.h * (sub ? 0.43 : 0.5)
  const e = spring(a, 1.1)
  const R = Math.min(b.w * 0.5, b.h * 0.5) * e
  if (R > 2) {
    paint(k, wob(k, starPts(cx, cy, R, R * 0.8, 18, k.t * 0.12), true, s.seed, 1.2), s.col, { off: 0.012 })
    const inner = wob(k, starPts(cx, cy, R * 0.74, R * 0.62, 14, -k.t * 0.18), true, s.seed + 1, 1)
    paint(k, inner, s.col2, { shade: null })
    dots(k, inner, rgba(k.pal.ink, 1), 0.014, 0.22, 0.14)
  }
  twinkles(k, cx, cy, b.w * 0.48, b.h * 0.46, 7, s.seed + 9, a, [k.pal.y, '#ffffff', k.pal.c])
  const tb: Box = { x: b.x + b.w * 0.06, y: cy - b.h * 0.24, w: b.w * 0.88, h: b.h * 0.48 }
  textBlock(k, ps(s.p, 'text', '今天聊点硬核的'), tb, u * 0.22, {
    fill: '#fffdf5',
    hot: k.pal.y,
    shade: mix(s.col, k.pal.ink, 0.6),
    maxLines: 3,
    fx: popChars(a - 0.12, 0.06, 0.42, 0.2, u * 0.08)
  })
  if (sub) {
    const se = back(prog(a, 0.55, 0.45))
    if (se > 0.01) {
      const sz = Math.min(u * 0.075, b.h * 0.07)
      const w = Math.min(b.w * 0.86, textWidth(k, sub, sz) + sz * 2)
      k.c.save()
      k.c.translate(cx, b.y + b.h * 0.84)
      k.c.rotate(-0.025)
      k.c.scale(se, se)
      ribbon(k, 0, 0, w, sz * 1.7, k.pal.m, s.seed + 4)
      text(k, sub, 0, 0, fitSize(k, sub, sz, w - sz), { fill: '#fffdf5', lw: sz * 0.14, shade: null })
      k.c.restore()
    }
  }
  const tg = ps(s.p, 'tag')
  if (tg) tag(k, tg, b.x + b.w * 0.16, b.y + b.h * 0.1, u * 0.05, k.pal.b, { rot: -0.12, scale: back(prog(a, 0.3, 0.4)) })
}

// ── 通用：关键词砸下来 ───────────────────────────────────────────────

function sKeyword(s: Scene): void {
  const { k, b, a } = s
  const u = u0(b)
  const cx = b.x + b.w / 2
  const note = ps(s.p, 'note')
  const cy = b.y + b.h * (note ? 0.44 : 0.5)
  const T0 = 0.16
  const imp = a - T0
  const sc = a < T0 ? lerp(2.6, 1, easeIn(a / T0)) : 1 + 0.08 * Math.exp(-imp * 7) * Math.sin(imp * 38)
  const R = Math.min(b.w * 0.44, b.h * 0.42)
  if (imp > 0) {
    speedLines(k, cx, cy, R * 1.05, Math.max(b.w, b.h) * 0.75, 44, s.seed, k.pal.ink, 0.4 * Math.exp(-imp * 1.6) + 0.08)
    splat(k, cx, cy, R, s.col, s.seed, back(prog(imp, 0, 0.28), 2.2))
    drips(k, cx - R * 0.55, cx + R * 0.55, cy + R * 0.5, s.col, s.seed + 2, prog(imp, 0.1, 1.6), R * 0.55)
  }
  const raw = ps(s.p, 'text', '关键')
  const lines = raw.split('/').map((x) => x.trim()).filter(Boolean)
  const sz0 = Math.min(u * 0.3, (R * 1.5) / Math.max(1, lines.length) / 1.1)
  const sz = Math.min(...lines.map((l) => fitSize(k, l.replace(/\*\*/g, ''), sz0, R * 1.9)))
  k.c.save()
  k.c.translate(cx, cy)
  k.c.rotate(-0.04 + Math.sin(k.t * 1.3) * 0.012)
  k.c.scale(sc, sc)
  lines.forEach((l, i) => text(k, l, 0, (i - (lines.length - 1) / 2) * sz * 1.12, sz, { fill: '#fffdf5', hot: k.pal.y, shade: mix(s.col, k.pal.ink, 0.6), lw: sz * 0.17, alpha: clamp01(a / 0.06) }))
  k.c.restore()
  if (note) {
    const nz = Math.min(u * 0.075, b.h * 0.07)
    textBlock(k, note, { x: b.x + b.w * 0.08, y: b.y + b.h * 0.82, w: b.w * 0.84, h: b.h * 0.14 }, nz, { ...lbl(s, nz), maxLines: 2, fx: popChars(imp - 0.35, 0.03, 0.3, 0.5, nz * 0.3) })
  }
}

// ── 通用：数字（仪表 + 滚动计数） ────────────────────────────────────

function sNumber(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const value = pn(p, 'value', 100)
  const from = pn(p, 'from', 0)
  const dec = Math.round(pn(p, 'decimals', Math.abs(value % 1) > 1e-6 ? 1 : 0))
  const max = pn(p, 'max', value > 0 ? value * 1.25 : 1)
  const unit = ps(p, 'unit')
  const prefix = ps(p, 'prefix')
  const label = ps(p, 'label')
  const cx = b.x + b.w / 2
  const gy = b.y + b.h * 0.6
  const G = Math.min(b.w * 0.38, b.h * 0.46)
  const e = spring(a, 1.2)
  // 仪表（上半圆三段色）
  if (e > 0.02) {
    const segs = [pal.g, pal.y, pal.r]
    segs.forEach((col, i) => {
      const a0 = Math.PI + (i / 3) * Math.PI
      const a1 = Math.PI + ((i + 1) / 3) * Math.PI
      const outer = ellPts(cx, gy, G * e, G * e, 12, 0, a0, a1)
      const inner = ellPts(cx, gy, G * 0.72 * e, G * 0.72 * e, 12, 0, a0, a1).reverse()
      paint(k, wob(k, [...outer, ...inner], true, s.seed + i, 0.6), col, { off: 0.006 })
    })
    for (let i = 0; i <= 10; i += 1) {
      const ang = Math.PI + (i / 10) * Math.PI
      line(k, cx + Math.cos(ang) * G * 0.62 * e, gy + Math.sin(ang) * G * 0.62 * e, cx + Math.cos(ang) * G * (i % 5 ? 0.68 : 0.56) * e, gy + Math.sin(ang) * G * (i % 5 ? 0.68 : 0.56) * e, s.seed + i, k.lw * 0.7)
    }
    const frac = clamp(value / Math.max(1e-6, max), 0, 1)
    const sp = spring(a - 0.25, 0.75)
    const ang = Math.PI + Math.PI * clamp(frac * sp, 0, 1.04) + Math.sin(k.t * 9) * 0.01 * sp
    const nl = G * 0.86 * e
    const needle: P[] = [
      [cx + Math.cos(ang) * nl, gy + Math.sin(ang) * nl],
      [cx + Math.cos(ang + Math.PI / 2) * G * 0.06, gy + Math.sin(ang + Math.PI / 2) * G * 0.06],
      [cx - Math.cos(ang) * G * 0.12, gy - Math.sin(ang) * G * 0.12],
      [cx + Math.cos(ang - Math.PI / 2) * G * 0.06, gy + Math.sin(ang - Math.PI / 2) * G * 0.06]
    ]
    paint(k, wob(k, needle, true, s.seed + 20, 0.4), pal.m, { off: 0.005 })
    ball(k, cx, gy, G * 0.1, pal.ink, s.seed + 21)
  }
  // 数字
  const uu = prog(a, 0.25, 1.5)
  const v = from + (value - from) * easeOut(uu)
  const numS = `${prefix}${fmtNum(v, dec)}`
  const box: Box = { x: b.x + b.w * 0.04, y: gy + b.h * 0.02, w: b.w * 0.92, h: b.y + b.h - gy - b.h * 0.02 }
  let sz = Math.min(box.h * 0.82, u0(b) * 0.26)
  const uz = unit ? sz * 0.5 : 0
  const tw = textWidth(k, numS, sz, { font: 'luckiest' }) + (unit ? textWidth(k, unit, uz) + uz * 0.3 : 0)
  if (tw > box.w) sz *= box.w / tw
  const uz2 = unit ? sz * 0.5 : 0
  const nw = textWidth(k, numS, sz, { font: 'luckiest' })
  const total = nw + (unit ? textWidth(k, unit, uz2) + uz2 * 0.3 : 0)
  const x0 = cx - total / 2
  const ny = box.y + box.h * 0.52
  const bump = 1 + 0.12 * Math.exp(-Math.max(0, a - 1.75) * 6) * (uu >= 1 ? 1 : 0)
  k.c.save()
  k.c.translate(x0 + total / 2, ny)
  k.c.scale(bump, bump)
  text(k, numS, -total / 2, 0, sz, { fill: pal.y, align: 'left', font: 'luckiest', shade: mix(pal.y, pal.ink, 0.6), alpha: clamp01(a / 0.2) })
  if (unit) text(k, unit, -total / 2 + nw + uz2 * 0.3, sz * 0.12, uz2, { fill: '#fffdf5', align: 'left', alpha: clamp01(a / 0.2) })
  k.c.restore()
  if (uu >= 1) twinkles(k, cx, ny, total * 0.62, sz * 0.7, 6, s.seed + 30, a, [pal.y, pal.c, '#ffffff'])
  if (label) textBlock(k, label, { x: b.x + b.w * 0.05, y: b.y, w: b.w * 0.9, h: Math.max(10, gy - G * e - b.y - b.h * 0.01) }, b.h * 0.08, { ...lbl(s, b.h * 0.08), maxLines: 1, fx: popChars(a - 0.2, 0.03) })
}

// ── 通用：时间轴 ─────────────────────────────────────────────────────

function sTimeline(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const items = pl(p, 'items').map(headOf)
  if (!items.length) items.push({ h: '1831', t: '起点' }, { h: '今天', t: '' })
  const n = items.length
  const title = ps(p, 'title')
  const top = title ? b.h * 0.12 : 0
  if (title) textBlock(k, title, { x: b.x, y: b.y, w: b.w, h: top }, b.h * 0.08, { fill: pal.ink, lw: 0, shade: null, maxLines: 1, fx: popChars(a, 0.03) })
  const bb: Box = { x: b.x, y: b.y + top, w: b.w, h: b.h - top }
  const wide = bb.w >= bb.h * 0.95
  const nodes: P[] = items.map((_, i) => {
    const f = n === 1 ? 0.5 : i / (n - 1)
    return wide ? [bb.x + bb.w * (0.09 + 0.82 * f), bb.y + bb.h * 0.5 + (i % 2 ? -1 : 1) * bb.h * 0.05] : [bb.x + bb.w * 0.16 + (i % 2 ? 1 : -1) * bb.w * 0.03, bb.y + bb.h * (0.08 + 0.84 * f)]
  })
  const step = clamp((s.d * 0.78 - 0.35) / Math.max(1, n - 1), 0.45, 1.8)
  const tOf = (i: number): number => 0.35 + i * step
  // 跑的那颗电光球：到第 i 个点的时刻 = tOf(i)，路上用 0.45 秒
  let cur = -1
  for (let i = 0; i < n; i += 1) if (a >= tOf(i)) cur = i
  const travel = Math.min(0.45, step * 0.8)
  let pos: P = nodes[0] as P
  let seg = 0
  let segU = 0
  if (cur >= 0 && cur < n - 1) {
    const st = tOf(cur + 1) - travel
    segU = easeInOut(prog(a, st, travel))
    seg = cur
    const p0 = nodes[cur] as P
    const p1 = nodes[cur + 1] as P
    pos = [lerp(p0[0], p1[0], segU), lerp(p0[1], p1[1], segU)]
  } else if (cur >= n - 1) {
    seg = n - 1
    pos = nodes[n - 1] as P
  }
  // 路：画到球的位置
  const road: P[] = []
  const first = nodes[0] as P
  road.push(wide ? [bb.x + bb.w * 0.02, first[1]] : [first[0], bb.y + bb.h * 0.01])
  for (let i = 0; i <= Math.min(seg, n - 1); i += 1) road.push(nodes[i] as P)
  if (cur >= 0 && cur < n - 1) road.push(pos)
  const draw = easeOut(prog(a, 0, 0.35))
  if (road.length >= 2 && draw > 0) {
    const dense: P[] = []
    for (let i = 0; i < road.length - 1; i += 1) {
      const p0 = road[i] as P
      const p1 = road[i + 1] as P
      const m = Math.max(2, Math.round(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / (k.S * 0.04)))
      for (let j = 0; j < m; j += 1) dense.push([lerp(p0[0], p1[0], j / m), lerp(p0[1], p1[1], j / m)])
    }
    dense.push(road[road.length - 1] as P)
    fatCurve(k, dense, pal.y, k.lw * 2.2, s.seed)
  }
  // 后面没走到的路：虚线
  if (cur < n - 1) {
    k.c.save()
    k.c.setLineDash([k.S * 0.012, k.S * 0.014])
    const rest: P[] = [pos, ...nodes.slice(Math.max(0, cur + 1))]
    stroke(k, smooth(rest, false), k.lw * 0.7, rgba(pal.ink, 0.35))
    k.c.restore()
  }
  const r = Math.min(bb.w, bb.h) * (wide ? 0.07 : 0.055) * (n > 5 ? 0.85 : 1)
  items.forEach((it, i) => {
    const t0 = tOf(i)
    if (a < t0 - 0.02) return
    const pe = back(prog(a, t0 - 0.02, 0.38), 2.2)
    const isCur = i === cur
    const [x, y] = nodes[i] as P
    const rr = r * pe * (isCur ? 1.18 : 1)
    const col = pal.cycle[(i + 1) % pal.cycle.length] as string
    paint(k, wob(k, ellPts(x, y, rr, rr, 20), true, s.seed + i, 0.7), col, { off: 0.007 })
    text(k, it.h, x, y, fitSize(k, it.h, rr * 0.62, rr * 1.7, { font: 'luckiest' }), { fill: '#fffdf5', font: 'luckiest', lw: rr * 0.1, shade: null })
    if (isCur) twinkles(k, x, y, rr * 1.6, rr * 1.6, 4, s.seed + i * 3, a, [pal.y, '#fff'])
    if (!it.t) return
    const lz = Math.min(bb.h * (wide ? 0.085 : 0.062), u0(bb) * 0.1)
    const la = clamp01((a - t0 - 0.1) / 0.25)
    const fx = popChars(a - t0 - 0.12, 0.025, 0.3, 0.5, lz * 0.3)
    if (wide) {
      const cw = Math.min(bb.w / Math.max(1, n) * 1.25, bb.w * 0.4)
      const above = i % 2 === 1
      const lb: Box = above ? { x: x - cw / 2, y: bb.y + bb.h * 0.04, w: cw, h: y - r * 1.3 - bb.y - bb.h * 0.04 } : { x: x - cw / 2, y: y + r * 1.3, w: cw, h: bb.y + bb.h * 0.96 - y - r * 1.3 }
      textBlock(k, it.t, lb, lz, { fill: pal.ink, lw: 0, shade: null, maxLines: 2, alpha: isCur ? la : la * 0.78, fx })
    } else {
      const lb: Box = { x: x + r * 1.5, y: y - bb.h * 0.06, w: bb.x + bb.w - x - r * 1.6, h: bb.h * 0.12 }
      textBlock(k, it.t, lb, lz, { fill: pal.ink, lw: 0, shade: null, maxLines: 2, align: 'left', alpha: isCur ? la : la * 0.78, fx })
    }
  })
  if (cur >= 0 && cur < n - 1 && segU > 0 && segU < 1) {
    ball(k, pos[0], pos[1], r * 0.42, pal.y, s.seed + 50)
    sparkle(k, pos[0], pos[1], r * 0.8, '#ffffff', k.t * 6, s.seed + 51)
  }
}

// ── 通用：对比 ───────────────────────────────────────────────────────

function sCompare(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const wide = b.w > b.h * 1.05
  const g = 0.12
  const cards: Box[] = wide
    ? [{ x: b.x, y: b.y + b.h * 0.03, w: b.w * (0.5 - g / 2), h: b.h * 0.94 }, { x: b.x + b.w * (0.5 + g / 2), y: b.y + b.h * 0.03, w: b.w * (0.5 - g / 2), h: b.h * 0.94 }]
    : [{ x: b.x + b.w * 0.03, y: b.y, w: b.w * 0.94, h: b.h * (0.5 - g / 2) }, { x: b.x + b.w * 0.03, y: b.y + b.h * (0.5 + g / 2), w: b.w * 0.94, h: b.h * (0.5 - g / 2) }]
  const names = [ps(p, 'left', '直流 DC'), ps(p, 'right', '交流 AC')]
  const pts = [pl(p, 'leftPts'), pl(p, 'rightPts')]
  const cols = [ps(p, 'leftColor') || pal.c, ps(p, 'rightColor') || pal.o]
  const win = ps(p, 'win')
  const tw = Math.max(1.6, s.d * 0.5)
  const wu = win ? prog(a, tw, 0.3) : 0
  cards.forEach((cb, i) => {
    const e = spring(a - i * 0.12, 1.1)
    const dx = wide ? (1 - e) * (i ? 1 : -1) * b.w * 0.5 : 0
    const dy = wide ? 0 : (1 - e) * (i ? 1 : -1) * b.h * 0.5
    const isWin = (win === 'left' && i === 0) || (win === 'right' && i === 1)
    const isLose = win && !isWin
    const sc = 1 + (isWin ? 0.04 * wu + 0.03 * Math.sin(k.t * 5) * wu : isLose ? -0.04 * wu : 0)
    k.c.save()
    k.c.translate(cb.x + cb.w / 2 + dx, cb.y + cb.h / 2 + dy)
    k.c.rotate((i ? 1 : -1) * 0.015 + (1 - e) * (i ? 0.2 : -0.2))
    k.c.scale(sc, sc)
    const lb: Box = { x: -cb.w / 2, y: -cb.h / 2, w: cb.w, h: cb.h }
    const path = wob(k, rectPts(lb, u0(cb) * 0.08, k.S * 0.03), true, s.seed + i, 0.8)
    paint(k, path, mix(cols[i] as string, pal.paper, 0.35), { off: 0.01 })
    dots(k, path, rgba(cols[i] as string, 1), 0.016, 0.3, 0.35)
    const hz = Math.min(cb.h * 0.15, cb.w * 0.14)
    text(k, names[i] as string, 0, lb.y + cb.h * 0.15, fitSize(k, names[i] as string, hz, cb.w * 0.86), { fill: '#fffdf5', shade: mix(cols[i] as string, pal.ink, 0.6), fx: popChars(a - 0.2 - i * 0.12, 0.04, 0.35, 0.3, hz * 0.3) })
    const list = pts[i] as string[]
    const rowH = Math.min(cb.h * 0.22, (cb.h * 0.62) / Math.max(1, list.length))
    const tw = cb.w * 0.8 - rowH * 0.45
    const pz = Math.min(rowH * 0.6, cb.w * 0.09, ...list.map((ln) => fitSize(k, ln, rowH * 0.6, tw)))
    const ly0 = lb.y + cb.h * 0.3 + (cb.h * 0.64 - rowH * list.length) / 2
    list.forEach((ln, j) => {
      const t0 = 0.55 + i * 0.15 + j * 0.28
      const pe = back(prog(a, t0, 0.35))
      if (pe <= 0.01) return
      const y = ly0 + rowH * (j + 0.5)
      const bx = lb.x + cb.w * 0.1
      sparkle(k, bx, y, rowH * 0.24 * pe, pal.y, 0.3, s.seed + j)
      text(k, ln, bx + rowH * 0.42, y, pz * lerp(0.6, 1, clamp01(pe)), { fill: pal.ink, lw: 0, shade: null, align: 'left', alpha: clamp01(pe * 2) })
    })
    if (isLose && wu > 0) {
      k.c.save()
      k.c.globalAlpha *= 0.38 * wu
      k.c.fillStyle = pal.paper
      k.c.fill(path)
      k.c.restore()
    }
    if (isWin && wu > 0) {
      const se = back(wu, 2.4)
      const sx = lb.x + cb.w * 0.84
      const sy = lb.y + cb.h * 0.1
      paint(k, wob(k, starPts(sx, sy, hz * 1.25 * se, hz * 0.95 * se, 12, k.t * 0.5), true, s.seed + 70, 0.6), pal.y, { off: 0.006 })
      text(k, ps(p, 'winText', '胜出'), sx, sy, hz * 0.6 * se, { fill: pal.r, lw: hz * 0.08, shade: null })
    }
    k.c.restore()
  })
  // VS
  const ve = a < 0.35 ? 0 : back(prog(a, 0.35, 0.3), 2.5)
  if (ve > 0.01) {
    const vx = wide ? b.x + b.w / 2 : b.x + b.w / 2
    const vy = b.y + b.h / 2
    const vr = Math.min(b.w, b.h) * 0.11 * ve
    paint(k, wob(k, boltPts(vx, vy, vr * 3.2, 0.15), true, s.seed + 80, 0.6), pal.y, { off: 0.008 })
    text(k, ps(p, 'vs', 'VS'), vx, vy, vr * 0.95, { fill: pal.m, font: 'luckiest', lw: vr * 0.14, shade: pal.ink, tilt: 0.08 })
  }
}

// ── 通用：步骤 ───────────────────────────────────────────────────────

function sSteps(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const items = pl(p, 'items')
  if (!items.length) items.push('第一步', '第二步', '第三步')
  const title = ps(p, 'title')
  const top = title ? b.h * 0.16 : 0
  if (title) textBlock(k, title, { x: b.x, y: b.y, w: b.w, h: top }, b.h * 0.1, { fill: '#fffdf5', shade: mix(s.col, pal.ink, 0.6), maxLines: 1, fx: popChars(a, 0.04) })
  const n = items.length
  const rowH = Math.min((b.h - top) / n, b.h * 0.24)
  const y0 = b.y + top + (b.h - top - rowH * n) / 2
  const gap = clamp((s.d * 0.7) / n, 0.35, 1.4)
  let cur = -1
  items.forEach((_, i) => {
    if (a >= 0.25 + i * gap) cur = i
  })
  items.forEach((it, i) => {
    const t0 = 0.25 + i * gap
    const e = spring(a - t0, 1.1)
    if (e <= 0.01) return
    const y = y0 + rowH * (i + 0.5)
    const dx = (1 - e) * -b.w * 0.4
    const r = rowH * 0.34
    const x = b.x + r * 1.3 + dx
    const isCur = i === cur
    if (isCur) {
      // 荧光笔划一道
      const hl: P[] = [[x + r * 1.2, y - rowH * 0.22], [b.x + b.w * 0.97, y - rowH * 0.26], [b.x + b.w * 0.98, y + rowH * 0.22], [x + r * 1.1, y + rowH * 0.26]]
      k.c.save()
      k.c.globalAlpha *= 0.55 * easeOut(prog(a, t0 + 0.1, 0.3))
      k.c.fillStyle = pal.y
      k.c.fill(wob(k, hl, true, s.seed + i, 1.2))
      k.c.restore()
    }
    paint(k, wob(k, ellPts(x, y, r, r, 18), true, s.seed + i, 0.6), pal.cycle[(i + 2) % pal.cycle.length] as string, { off: 0.006 })
    text(k, String(i + 1), x, y, r * 1.1, { fill: '#fffdf5', font: 'luckiest', lw: r * 0.14, shade: null })
    textBlock(k, it, { x: x + r * 1.6, y: y - rowH * 0.42, w: b.x + b.w - x - r * 2.8, h: rowH * 0.84 }, rowH * 0.42, { fill: pal.ink, lw: 0, shade: null, align: 'left', maxLines: 2, alpha: clamp01(e * 2), fx: isCur ? (j) => ({ dy: Math.sin(k.t * 6 + j * 0.6) * rowH * 0.015 }) : undefined })
    // 打勾（走过去的）
    if (i < cur || (i === cur && i === n - 1 && a > t0 + 0.8)) {
      const cu = easeOut(prog(a, i < cur ? 0.25 + (i + 1) * gap : t0 + 0.8, 0.3))
      const cx = b.x + b.w - r * 1.2
      const ck: P[] = [[cx - r * 0.6, y], [cx - r * 0.15, y + r * 0.5], [cx + r * 0.7, y - r * 0.6]]
      const m = cu < 0.5 ? [ck[0] as P, [lerp(ck[0][0], ck[1][0], cu * 2), lerp(ck[0][1], ck[1][1], cu * 2)] as P] : [ck[0] as P, ck[1] as P, [lerp(ck[1][0], ck[2][0], (cu - 0.5) * 2), lerp(ck[1][1], ck[2][1], (cu - 0.5) * 2)] as P]
      stroke(k, wob(k, m, false, s.seed + i + 40, 0.4), k.lw * 1.8, pal.g)
    }
  })
}

// ── 通用：公式 ───────────────────────────────────────────────────────

function sFormula(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const f = ps(p, 'text', 'P = I²R')
  const parts = pl(p, 'parts')
  const note = ps(p, 'note')
  const chars = Array.from(f.replace(/\*\*/g, ''))
  const cx = b.x + b.w / 2
  const fy = b.y + b.h * (parts.length ? 0.3 : note ? 0.4 : 0.48)
  const sz = fitSize(k, f, Math.min(b.h * 0.26, u0(b) * 0.3), b.w * 0.86, { font: 'luckiest' })
  const fw = textWidth(k, f, sz, { font: 'luckiest' })
  const x0 = cx - fw / 2
  const centers = chars.map((_, i) => {
    const pre = textWidth(k, chars.slice(0, i).join(''), sz, { font: 'luckiest' })
    const w = textWidth(k, chars[i] as string, sz, { font: 'luckiest' })
    return x0 + pre + w / 2
  })
  // 每个注解对应公式里的哪个字
  const used = new Set<number>()
  const links = parts.map((pt, j) => {
    const sym = (pt.split(/[=＝:：]/)[0] ?? '').trim()
    let at = -1
    if (sym) {
      for (let i = 0; i < chars.length; i += 1) {
        if (used.has(i)) continue
        if (chars.slice(i, i + Array.from(sym).length).join('') === sym) {
          at = i
          break
        }
      }
    }
    if (at >= 0) used.add(at)
    return { pt, at, t0: 0.9 + j * 0.55, col: pal.cycle[(j + 1) % pal.cycle.length] as string, len: Math.max(1, Array.from(sym).length) }
  })
  const pop = popChars(a - 0.1, 0.07, 0.45, 0.2, sz * 0.25)
  text(k, f, cx, fy, sz, {
    fill: '#fffdf5',
    font: 'luckiest',
    shade: mix(s.col, pal.ink, 0.6),
    lw: sz * 0.14,
    fx: (i) => {
      const base = pop(i)
      const lk = links.find((l) => l.at >= 0 && i >= l.at && i < l.at + l.len)
      if (!lk || a < lk.t0) return base
      const hu = a - lk.t0
      return { ...base, s: (base.s ?? 1) * (1 + 0.35 * Math.exp(-hu * 5) * Math.abs(Math.sin(hu * 14)) + 0.05), fill: lk.col, dy: (base.dy ?? 0) - Math.exp(-hu * 4) * sz * 0.08 }
    }
  })
  // 底下一道手画波浪线
  const ul = easeOut(prog(a, 0.55, 0.5))
  if (ul > 0) {
    const pts: P[] = []
    const m = 24
    for (let i = 0; i <= Math.round(m * ul); i += 1) pts.push([x0 + (fw * i) / m, fy + sz * 0.62 + Math.sin(i * 1.3) * sz * 0.05])
    if (pts.length >= 2) stroke(k, wob(k, pts, false, s.seed + 5, 0.5), k.lw * 1.4, pal.m)
  }
  if (parts.length) {
    const cy = b.y + b.h * (note ? 0.68 : 0.74)
    const cw = (b.w * 0.92) / parts.length
    links.forEach((l, j) => {
      const pe = back(prog(a, l.t0, 0.4), 2)
      if (pe <= 0.01) return
      const chipX = b.x + b.w * 0.04 + cw * (j + 0.5)
      const t = tag(k, l.pt, chipX, cy, Math.min(b.h * 0.07, cw * 0.14), l.col, { scale: pe, rot: (j % 2 ? 1 : -1) * 0.04, maxW: cw * 0.94, seed: s.seed + j })
      if (l.at >= 0) {
        const tx = centers[l.at] as number
        const au = easeOut(prog(a, l.t0 + 0.15, 0.3))
        const sy = cy - t.h * 0.6
        const ty = fy + sz * 0.72
        if (au > 0) arrow(k, chipX, sy, lerp(chipX, tx, au), lerp(sy, ty, au), s.seed + j * 7, { color: l.col, lw: k.lw * 1.1, head: au > 0.9 ? k.S * 0.02 : 0 })
      }
    })
  }
  if (note) textBlock(k, note, { x: b.x + b.w * 0.05, y: b.y + b.h * 0.84, w: b.w * 0.9, h: b.h * 0.14 }, b.h * 0.07, { ...lbl(s, b.h * 0.07), maxLines: 2, fx: popChars(a - 1.2 - parts.length * 0.5, 0.03) })
}

// ── 通用：柱状图 ─────────────────────────────────────────────────────

function sBars(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const items = pl(p, 'items').map(valOf)
  if (!items.length) items.push({ label: 'A', v: 3 }, { label: 'B', v: 7 })
  const unit = ps(p, 'unit')
  const title = ps(p, 'title')
  const top = title ? b.h * 0.13 : 0
  if (title) textBlock(k, title, { x: b.x, y: b.y, w: b.w, h: top }, b.h * 0.08, { fill: pal.ink, lw: 0, shade: null, maxLines: 1, fx: popChars(a, 0.03) })
  const max = pn(p, 'max', Math.max(...items.map((x) => x.v), 1e-6) * 1.1)
  const hot = Math.round(pn(p, 'hot', -1))
  const n = items.length
  const g: Box = { x: b.x + b.w * 0.04, y: b.y + top + b.h * 0.06, w: b.w * 0.92, h: b.h - top - b.h * 0.08 }
  const vert = g.w >= g.h * 0.75
  const dec = items.some((x) => Math.abs(x.v % 1) > 1e-6) ? 1 : 0
  if (vert) {
    const lab = g.h * 0.16
    const base = g.y + g.h - lab
    line(k, g.x, base, g.x + g.w, base, s.seed, k.lw * 1.2)
    const cw = g.w / n
    items.forEach((it, i) => {
      const t0 = 0.3 + i * 0.18
      const gr = Math.max(0, spring(a - t0, 0.9))
      const hh = (base - g.y - lab * 0.7) * clamp01(it.v / max) * gr
      const bx = g.x + cw * (i + 0.18)
      const bw = cw * 0.64
      const col = i === hot ? pal.m : (pal.cycle[i % pal.cycle.length] as string)
      if (hh > 2) {
        const bb: Box = { x: bx, y: base - hh, w: bw, h: hh }
        const path = wob(k, rectPts(bb, bw * 0.08, k.S * 0.03), true, s.seed + i, 0.6)
        paint(k, path, col, { off: 0.008 })
        hatch(k, path, { x: bx + bw * 0.62, y: base - hh, w: bw * 0.38, h: hh }, pal.ink, 0.014, -0.9, 0.35, s.seed + i)
      }
      const vs = fmtNum(it.v * easeOut(prog(a, t0, 0.9)), dec) + unit
      text(k, vs, bx + bw / 2, base - hh - lab * 0.45, fitSize(k, vs, lab * 0.62, cw * 0.95, { font: 'luckiest' }), { fill: col, font: 'luckiest', lw: lab * 0.08, shade: null, alpha: clamp01(gr * 3) })
      textBlock(k, it.label, { x: g.x + cw * i, y: base + lab * 0.1, w: cw, h: lab * 0.9 }, lab * 0.5, { fill: pal.ink, lw: 0, shade: null, maxLines: 2, alpha: clamp01(gr * 3) })
    })
  } else {
    const lab = g.w * 0.3
    const base = g.x + lab
    line(k, base, g.y, base, g.y + g.h, s.seed, k.lw * 1.2)
    const rh = g.h / n
    items.forEach((it, i) => {
      const t0 = 0.3 + i * 0.18
      const gr = Math.max(0, spring(a - t0, 0.9))
      const ww = (g.w - lab) * 0.8 * clamp01(it.v / max) * gr
      const by = g.y + rh * (i + 0.18)
      const bh = rh * 0.64
      const col = i === hot ? pal.m : (pal.cycle[i % pal.cycle.length] as string)
      if (ww > 2) {
        const bb: Box = { x: base, y: by, w: ww, h: bh }
        paint(k, wob(k, rectPts(bb, bh * 0.1, k.S * 0.03), true, s.seed + i, 0.6), col, { off: 0.008 })
      }
      const vs = fmtNum(it.v * easeOut(prog(a, t0, 0.9)), dec) + unit
      text(k, vs, base + ww + bh * 0.3, by + bh / 2, bh * 0.5, { fill: col, font: 'luckiest', align: 'left', lw: bh * 0.06, shade: null, alpha: clamp01(gr * 3) })
      textBlock(k, it.label, { x: g.x, y: by, w: lab * 0.92, h: bh }, bh * 0.45, { fill: pal.ink, lw: 0, shade: null, maxLines: 2, align: 'right', alpha: clamp01(gr * 3) })
    })
  }
}

// ── 通用：照片（拍立得） ─────────────────────────────────────────────

function sPhoto(s: Scene): void {
  const { k, b, a, p } = s
  const { pal } = k
  const img = s.img(Math.round(pn(p, 'img', 1)))
  const cap = ps(p, 'caption')
  const ar = img ? dimsOf(img).w / Math.max(1, dimsOf(img).h) : 4 / 3
  const capH = cap ? 0.2 : 0.08
  // 拍立得：图 + 四边白框（底边厚）
  let pw = b.w * 0.82
  let ph = pw / ar
  const fullH = (h: number): number => h * (1 + capH) + pw * 0.06
  if (fullH(ph) > b.h * 0.9) {
    ph = (b.h * 0.9 - pw * 0.06) / (1 + capH)
    pw = ph * ar
  }
  const m = pw * 0.04
  const fw = pw + m * 2
  const fh = ph + m + ph * capH + m
  const e = spring(a, 0.9)
  const rot = Math.sin(k.t * 0.8 + s.seed) * 0.025 + (1 - e) * -0.4 + (s.seed % 2 ? 0.03 : -0.03)
  k.c.save()
  k.c.translate(b.x + b.w / 2, b.y + b.h / 2 - (1 - e) * b.h * 0.6)
  k.c.rotate(rot)
  const fb: Box = { x: -fw / 2, y: -fh / 2, w: fw, h: fh }
  paint(k, wob(k, rectPts(fb, m * 0.4, k.S * 0.03), true, s.seed, 0.5), '#fffdf6', { off: 0.012 })
  const ib: Box = { x: fb.x + m, y: fb.y + m, w: pw, h: ph }
  if (img) {
    k.c.save()
    k.c.beginPath()
    k.c.rect(ib.x, ib.y, ib.w, ib.h)
    k.c.clip()
    coverImg(k.c, img, ib)
    k.c.restore()
  } else {
    const ip = wob(k, rectPts(ib, 2, k.S * 0.03), true, s.seed + 1, 0.3)
    paint(k, ip, mix(s.col, pal.paper, 0.4), { shade: null })
    hatch(k, ip, ib, pal.ink, 0.02, -0.8, 0.25, s.seed)
    text(k, '?', ib.x + ib.w / 2, ib.y + ib.h / 2, ib.h * 0.4, { fill: '#fffdf5', font: 'luckiest' })
  }
  stroke(k, wob(k, rectPts(ib, 2, k.S * 0.03), true, s.seed + 2, 0.3), k.lw * 0.8)
  if (cap) textBlock(k, cap, { x: ib.x, y: ib.y + ib.h + m * 0.3, w: ib.w, h: ph * capH }, ph * capH * 0.5, { fill: pal.ink, lw: 0, shade: null, maxLines: 1, font: 'marker', fx: popChars(a - 0.5, 0.04) })
  // 胶带
  for (const sx of [-1, 1]) {
    k.c.save()
    k.c.translate(sx * fw * 0.36, fb.y + m * 0.2)
    k.c.rotate(sx * 0.5)
    const tb: Box = { x: -fw * 0.11, y: -m * 0.9, w: fw * 0.22, h: m * 1.8 }
    paint(k, wob(k, rectPts(tb, 1, k.S * 0.02), true, s.seed + sx * 3, 0.4), rgba(pal.y, 0.7), { shade: null, ink: rgba(pal.ink, 0.4), lw: 1 })
    k.c.restore()
  }
  k.c.restore()
}

export const GEN_SCENES: Record<string, SceneDef> = {
  title: { fn: sTitle, cn: '标题', note: '大字标题（逐字蹦出 + 背后转动的爆炸星 + 彩带副标题）', props: [['text', '标题（/ 换行，**词** 变黄）'], ['sub', '副标题（彩带上）'], ['tag', '左上角小标签（如 EP.1）']], subject: 'gen', sticker: true },
  keyword: { fn: sKeyword, cn: '关键词', note: '一个词从天上砸下来（集中线 + 溅开的颜料 + 往下流的滴）', props: [['text', '关键词（2–8 字，/ 换行）'], ['note', '下面一行小字']], subject: 'gen', sticker: true },
  number: { fn: sNumber, cn: '数字', note: '仪表指针甩到位 + 大数字滚动计数', props: [['value', '数值'], ['unit', '单位（kV、km、%…）'], ['label', '上面一行说明'], ['from', '从几开始数（默认 0）'], ['max', '仪表满格是多少（默认 数值×1.25）'], ['prefix', '数字前缀（如 ±）'], ['decimals', '小数位']], subject: 'gen', sticker: true },
  timeline: { fn: sTimeline, cn: '时间轴', note: '一颗电光球沿着路一站站跑，到一站亮一个年份', props: [['items', '节点列表：["1831 法拉第发现电磁感应", "1882 爱迪生直流电站", …]（头一个词是年份）'], ['title', '上面的标题']], subject: 'gen', big: true },
  compare: { fn: sCompare, cn: '对比', note: '左右（竖框上下）两张卡对撞 + 闪电 VS，最后一方盖「胜出」章', props: [['left', '左边名字'], ['right', '右边名字'], ['leftPts', '左边要点列表'], ['rightPts', '右边要点列表'], ['win', 'left / right / 空（不分胜负）'], ['winText', '胜出章上的字'], ['vs', '中间的字（默认 VS）']], subject: 'gen' },
  steps: { fn: sSteps, cn: '步骤', note: '一步步滑进来，当前这步荧光笔划过，走过的打勾', props: [['title', '标题'], ['items', '步骤列表']], subject: 'gen' },
  formula: { fn: sFormula, cn: '公式', note: '公式逐字蹦出，下面的注解卡一张张弹出、箭头指到公式里那个字母（字母跟着跳）', props: [['text', '公式（如 P损 = I²R）'], ['parts', '注解列表：["I = 电流", "R = 导线电阻"]（等号前要和公式里的字一样）'], ['note', '底下一行']], subject: 'gen', sticker: true },
  bars: { fn: sBars, cn: '柱状图', note: '一根根柱子弹起来、数值滚动（竖框自动换横条）', props: [['items', '列表：["110V 直流 3", "10kV 交流 9"]（最后一个数是数值）'], ['unit', '单位'], ['title', '标题'], ['max', '满格'], ['hot', '要强调第几根（从 0 数）']], subject: 'gen' },
  photo: { fn: sPhoto, cn: '照片', note: '一张拍立得从上面掉下来晃着（素材图 img1–img4）', props: [['img', '用第几张素材图（1–4）'], ['caption', '底边手写说明']], subject: 'gen' }
}
