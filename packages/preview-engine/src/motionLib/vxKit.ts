/** 「排版-开发2」第二批 Vlog / 综艺 / 排版动效共用画笔。单位都用 m.u（短边 1%）。 */
import { type C, type M, type Pt, E, clamp, hash, icon, lerp, polyline, rgba, rr, seg, shadow, noShadow, zone } from './kit'

export const VF = {
  dy: '"Douyin Sans","KB Douyin","Noto Sans SC","Microsoft YaHei",sans-serif',
  mk: '"LXGW Marker Gothic","KB Marker","Noto Sans SC","Microsoft YaHei",sans-serif',
  lc: '"Long Cang","KB LongCang","Noto Serif SC","KaiTi",serif',
  hei: '"Noto Sans SC","Microsoft YaHei",sans-serif',
  script: '"Mr Dafoe","Segoe Script","Brush Script MT",cursive',
  pop: '"KB Poppins","Poppins","Arial Black",sans-serif',
  toon: '"KB Luckiest","Luckiest Guy","Arial Black",sans-serif'
}
export const VI = '#151820'
export const VP = { blue: '#A8D1F4', green: '#A9DFC8', purple: '#C9C7F3', peach: '#F7BDA8', yellow: '#F7DC76', pink: '#F4B7C5' }

/** 安全区内的中心、上中下位置。 */
export function place(m: M, where: 'top' | 'mid' | 'low' = 'mid'): { x: number; y: number; W: number } {
  const z = zone(m)
  return { x: z.cx, y: where === 'top' ? z.title : where === 'low' ? z.low : z.mid, W: z.W }
}

/** 自定义字体文字；超宽等比缩字号，可描边与投影。 */
export function ftext(
  c: C,
  str: string,
  x: number,
  y: number,
  o: { size: number; family?: string; weight?: number; fill?: string | CanvasGradient; align?: CanvasTextAlign; maxW?: number; stroke?: string; sw?: number; shadow?: string; blur?: number; alpha?: number; italic?: boolean; spacing?: number }
): number {
  if (!str) return 0
  const family = o.family ?? VF.hei
  const weight = o.weight ?? 700
  let size = Math.max(1, o.size)
  c.save()
  const font = (): void => {
    c.font = `${o.italic ? 'italic ' : ''}${weight} ${size}px ${family}`
  }
  font()
  const spaced = c as C & { letterSpacing?: string }
  if (typeof spaced.letterSpacing === 'string') spaced.letterSpacing = `${o.spacing ?? 0}px`
  let w = c.measureText(str).width
  if (o.maxW && w > o.maxW) {
    size = Math.max(size * 0.55, (size * o.maxW) / w)
    font()
    w = c.measureText(str).width
  }
  c.textAlign = o.align ?? 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.globalAlpha *= o.alpha ?? 1
  if (o.shadow) {
    c.shadowColor = o.shadow
    c.shadowBlur = o.blur ?? size * 0.12
    c.shadowOffsetY = size * 0.06
  }
  if (o.stroke && (o.sw ?? 0) > 0) {
    c.strokeStyle = o.stroke
    c.lineWidth = o.sw ?? 1
    c.strokeText(str, x, y)
  }
  c.fillStyle = o.fill ?? '#FFFFFF'
  c.fillText(str, x, y)
  c.restore()
  return w
}

/** 逐字弹入；返回文字宽。 */
export function popText(m: M, str: string, x: number, y: number, o: Parameters<typeof ftext>[4] & { start?: number; step?: number; dur?: number }): number {
  const c = m.c
  const start = o.start ?? 0
  const step = o.step ?? 0.06
  const dur = o.dur ?? 0.28
  c.save()
  c.font = `${o.italic ? 'italic ' : ''}${o.weight ?? 700} ${o.size}px ${o.family ?? VF.hei}`
  const ws = [...str].map((ch) => c.measureText(ch).width)
  const total = ws.reduce((a, b) => a + b, 0) + (o.spacing ?? 0) * Math.max(0, ws.length - 1)
  c.restore()
  let cur = x - total / 2
  ;[...str].forEach((ch, i) => {
    const w = ws[i]
    const k = m.k(start + i * step, dur, E.outBack2)
    if (k <= 0) return
    const cx = cur + w / 2
    c.save()
    c.translate(cx, y + (1 - clamp(k)) * o.size * 0.35)
    c.rotate((hash(i, 9) - 0.5) * 0.08 * (1 - clamp(k)) + Math.sin(m.t * 3 - i) * 0.008)
    c.scale(Math.max(0.001, k), Math.max(0.001, k))
    ftext(c, ch, 0, 0, { ...o, maxW: undefined, align: 'center' })
    c.restore()
    cur += w + (o.spacing ?? 0)
  })
  return total
}

/** 两头毛、带干笔丝的马克笔，u 0..1 从左刷开。 */
export function brush(c: C, x: number, y: number, w: number, h: number, col: string, k = 1, ang = -0.05, seed = 1): void {
  if (k <= 0.001) return
  const head = -w / 2 + w * clamp(k)
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  const path = (): void => {
    c.beginPath()
    const n = Math.max(6, Math.round((w * clamp(k)) / Math.max(5, h * 0.45)))
    c.moveTo(-w / 2, -h * 0.42)
    for (let i = 1; i <= n; i++) {
      const xx = lerp(-w / 2, head, i / n)
      c.lineTo(xx, -h / 2 + (hash(i, seed) - 0.5) * h * 0.12)
    }
    for (let j = 0; j <= 6; j++) c.lineTo(head - (j % 2 ? h * (0.15 + hash(j, seed + 2) * 0.35) : 0), lerp(-h / 2, h / 2, j / 6))
    for (let i = n; i >= 0; i--) {
      const xx = lerp(-w / 2, head, i / n)
      c.lineTo(xx, h / 2 + (hash(i, seed + 5) - 0.5) * h * 0.12)
    }
    for (let j = 5; j >= 1; j--) c.lineTo(-w / 2 + (j % 2 ? h * hash(j, seed + 7) * 0.25 : 0), lerp(-h / 2, h / 2, j / 6))
    c.closePath()
  }
  path()
  c.fillStyle = col
  c.fill()
  c.save()
  path()
  c.clip()
  c.lineCap = 'round'
  for (let i = 0; i < 5; i++) {
    const yy = (hash(i, seed + 11) - 0.5) * h * 0.8
    c.strokeStyle = i % 2 ? 'rgba(255,255,255,0.22)' : rgba(col, 0.55)
    c.lineWidth = h * (0.025 + hash(i, seed + 12) * 0.05)
    c.beginPath()
    c.moveTo(-w / 2 + w * hash(i, seed + 13) * 0.25, yy)
    c.lineTo(head - h * hash(i, seed + 14) * 0.2, yy + (hash(i, seed + 15) - 0.5) * h * 0.12)
    c.stroke()
  }
  c.restore()
  c.restore()
}

/** 浅色磨砂白卡。 */
export function softCard(c: C, x: number, y: number, w: number, h: number, r: number, a = 0.94): void {
  c.save()
  shadow(c, 'rgba(39,63,96,0.2)', Math.max(2, r * 0.8), r * 0.22)
  rr(c, x, y, w, h, r)
  c.fillStyle = `rgba(249,251,254,${a})`
  c.fill()
  noShadow(c)
  c.strokeStyle = 'rgba(123,151,187,0.18)'
  c.lineWidth = Math.max(1, r * 0.08)
  c.stroke()
  c.restore()
}

/** 图标圆徽章。 */
export function badge(c: C, name: string, x: number, y: number, r: number, bg: string, fg = VI, k = 1): void {
  if (k <= 0) return
  c.save()
  c.translate(x, y)
  c.scale(Math.max(0.001, k), Math.max(0.001, k))
  c.translate(-x, -y)
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = bg
  c.fill()
  c.strokeStyle = 'rgba(255,255,255,0.8)'
  c.lineWidth = r * 0.08
  c.stroke()
  icon(c, name, x, y, r * 1.15, fg, { lw: 2 })
  c.restore()
}

/** 小撇。 */
export function ticks(c: C, x: number, y: number, r0: number, r1: number, rot: number, col: string, lw: number, k = 1, n = 3): void {
  for (let i = 0; i < n; i++) {
    const a = rot + (i - (n - 1) / 2) * 0.38
    const u = clamp(k * 1.4 - i * 0.12)
    if (u <= 0) continue
    c.beginPath()
    c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0)
    c.lineTo(x + Math.cos(a) * lerp(r0, r1, u), y + Math.sin(a) * lerp(r0, r1, u))
    c.strokeStyle = col
    c.lineWidth = lw
    c.lineCap = 'round'
    c.stroke()
  }
}

/** 竖屏单列，横屏最多两列的列表几何。 */
export function rows(m: M, n: number, y: number, gapU: number): Array<{ x: number; y: number; col: number }> {
  const z = zone(m)
  if (!m.P && n > 3) {
    const left = z.cx - Math.min(z.W * 0.27, 29 * m.u)
    const right = z.cx + Math.min(z.W * 0.27, 29 * m.u)
    const count = Math.ceil(n / 2)
    return Array.from({ length: n }, (_, i) => ({ x: i < count ? left : right, y: y + (i % count) * gapU * m.u, col: i < count ? 0 : 1 }))
  }
  return Array.from({ length: n }, (_, i) => ({ x: z.cx, y: y + i * gapU * m.u, col: 0 }))
}

/** 一串以 | / 换行分隔的项，补到 n 条。 */
export function items(raw: string, n: number, fallback: string[]): string[] {
  const v = raw.split(/[|/\n]+/).map((s) => s.trim()).filter(Boolean)
  while (v.length < n) v.push(fallback[v.length] ?? `第 ${v.length + 1} 项`)
  return v.slice(0, n)
}

/** 一条横向 pastel 笔刷 + 字。 */
export function brushLabel(m: M, str: string, x: number, y: number, col: string, k: number, o: { size?: number; ink?: string; seed?: number; ang?: number; family?: string; maxW?: number } = {}): void {
  const size = o.size ?? 5.6 * m.u
  const maxW = o.maxW ?? Math.min(52 * m.u, m.w * 0.78)
  m.c.save()
  m.c.font = `400 ${size}px ${o.family ?? VF.mk}`
  const tw = Math.min(maxW, m.c.measureText(str).width)
  m.c.restore()
  brush(m.c, x, y, tw + 7 * m.u, size * 1.45, col, clamp(k * 1.35), o.ang ?? -0.04, o.seed ?? 2)
  ftext(m.c, str, x, y, { size, family: o.family ?? VF.mk, weight: (o.family ?? VF.mk) === VF.dy ? 700 : 400, fill: o.ink ?? VI, maxW, stroke: 'rgba(255,255,255,0.75)', sw: Math.max(1, m.u * 0.18), alpha: clamp(k * 2 - 0.5) })
}

/** 线性进度条。 */
export function progress(c: C, x: number, y: number, w: number, h: number, value: number, col: string, bg = 'rgba(62,83,110,0.12)'): void {
  rr(c, x, y, w, h, h / 2)
  c.fillStyle = bg
  c.fill()
  rr(c, x, y, w * clamp(value), h, h / 2)
  c.fillStyle = col
  c.fill()
}

/** 上浮/弹入变换。 */
export function enter(c: C, x: number, y: number, k: number, fn: () => void, dy = 18, pop = false): void {
  if (k <= 0) return
  c.save()
  c.globalAlpha *= clamp(k * 2)
  c.translate(x, y + (1 - clamp(k)) * dy)
  const sc = pop ? k : 0.92 + 0.08 * clamp(k)
  c.scale(Math.max(0.001, sc), Math.max(0.001, sc))
  c.translate(-x, -y)
  fn()
  c.restore()
}

/** 手绘箭头路径。 */
export function arrow(c: C, pts: Pt[], k: number, col: string, lw: number): void {
  const tip = polyline(c, pts, clamp(k * 1.2), col, lw, true)
  if (k <= 0.78 || pts.length < 3) return
  const prev = pts[pts.length - 3]
  const a = Math.atan2(tip[1] - prev[1], tip[0] - prev[0])
  const h = lw * 4.5 * seg(k, 0.78, 1)
  polyline(c, [[tip[0] - Math.cos(a - 0.55) * h, tip[1] - Math.sin(a - 0.55) * h], tip, [tip[0] - Math.cos(a + 0.55) * h, tip[1] - Math.sin(a + 0.55) * h]], 1, col, lw)
}
