/**
 * 数据图表的共用部件：主题、底板 / 标题 / 来源的「图表框」、坐标刻度、网格、图例、数值标签。
 *
 * 每种图表自己的画法在 charts*.ts；这里只放所有图表都要遵守的版式规矩：
 * - 标题左对齐，副标题说明口径，左下角写数据来源，右下角写单位 —— 专业图表必须交代口径和出处；
 * - 刻度取「好看的数」（1 / 2 / 2.5 / 5 × 10ⁿ），网格线压到最淡，零线比其它网格线重；
 * - 三套底板：dark 深色毛玻璃（压在实拍上）/ light 浅色报刊纸（财经杂志风）/ clear 无底（直接压画面，字带投影）；
 * - 两种版式：card 卡片（竖屏居中、横屏靠右）/ full 全屏（整屏数据画面，当空镜用）。
 */
import type { MotionParamDef } from '../motionParams'
import { E, P, clamp, fillRR, glass, card, lin, line, measure, radial, rgba, setFont, shade, text, fmtNum, wrap, type M, type Row } from './kit'

export type Theme = {
  id: 'dark' | 'light' | 'clear'
  ink: string
  sub: string
  faint: string
  grid: string
  axis: string
  /** 非重点数据（灰掉的柱子、背景系列） */
  muted: string
  /** 进度槽 / 空位 */
  track: string
  /** 全屏版式的背景渐变 */
  bg: [string, string]
  /** 无底板时给字加的投影 */
  halo?: string
  /** 卡片底色（数据标签底） */
  chip: string
  palette: string[]
}

export const THEMES: Record<Theme['id'], Theme> = {
  dark: {
    id: 'dark',
    ink: '#F3F5F9',
    sub: 'rgba(226,231,240,0.66)',
    faint: 'rgba(226,231,240,0.42)',
    grid: 'rgba(255,255,255,0.075)',
    axis: 'rgba(255,255,255,0.26)',
    muted: 'rgba(150,160,182,0.42)',
    track: 'rgba(255,255,255,0.07)',
    bg: ['#121722', '#0A0D13'],
    chip: 'rgba(12,14,20,0.92)',
    palette: ['#5B8CFF', '#2DD4BF', '#F59E0B', '#A78BFA', '#F472B6', '#94A3B8']
  },
  light: {
    id: 'light',
    ink: '#15171C',
    sub: 'rgba(21,23,28,0.62)',
    faint: 'rgba(21,23,28,0.42)',
    grid: 'rgba(21,23,28,0.085)',
    axis: 'rgba(21,23,28,0.42)',
    muted: 'rgba(21,23,28,0.16)',
    track: 'rgba(21,23,28,0.06)',
    bg: ['#F6F2EA', '#E9E2D4'],
    chip: '#FFFFFF',
    palette: ['#1F5FBF', '#0E8F7E', '#C77A0A', '#6D4CC2', '#C2416E', '#6B7280']
  },
  clear: {
    id: 'clear',
    ink: '#FFFFFF',
    sub: 'rgba(255,255,255,0.82)',
    faint: 'rgba(255,255,255,0.66)',
    grid: 'rgba(255,255,255,0.16)',
    axis: 'rgba(255,255,255,0.5)',
    muted: 'rgba(255,255,255,0.32)',
    track: 'rgba(255,255,255,0.14)',
    bg: ['#141A26', '#07090D'],
    halo: 'rgba(0,0,0,0.6)',
    chip: 'rgba(10,12,18,0.82)',
    palette: ['#7AA2FF', '#5EEAD4', '#FBBF24', '#C4B5FD', '#F9A8D4', '#CBD5E1']
  }
}

/** 图表通用参数：标题 / 副标题 / 数据 / 单位 / 来源 / 强调色 / 底板 / 版式 */
export function chartParams(o: {
  title: string
  sub: string
  data?: string
  dataLabel?: string
  unit?: string
  source?: string
  accent: string
  theme?: Theme['id']
  extra?: MotionParamDef[]
}): MotionParamDef[] {
  return [
    P.text('title', '标题', o.title),
    P.text('sub', '副标题（口径说明）', o.sub),
    ...(o.data !== undefined ? [P.text('data', o.dataLabel ?? '数据（名称:数值，逗号或分号分隔）', o.data)] : []),
    ...(o.extra ?? []),
    P.text('unit', '单位', o.unit ?? ''),
    P.text('source', '数据来源', o.source ?? ''),
    P.accent(o.accent),
    P.pick('theme', '底板', o.theme ?? 'dark', [
      ['dark', '深色玻璃'],
      ['light', '浅色报刊'],
      ['clear', '无底（压画面）']
    ]),
    P.pick('mode', '版式', 'card', [
      ['card', '卡片'],
      ['full', '全屏']
    ])
  ]
}

export type Rect = { x: number; y: number; w: number; h: number }

export type Frame = Rect & {
  th: Theme
  acc: string
  /** 整个图表框（含标题） */
  box: Rect
  /** 基础字号（刻度 / 标签），像素 */
  fs: number
  /** 系列配色（第一个是强调色） */
  pal: string[]
  /** 无底板时文字投影参数（传给 text 的 shadow） */
  halo?: string
  full: boolean
}

export function themeOf(m: M): Theme {
  const id = m.s('theme', 'dark')
  return THEMES[(id in THEMES ? id : 'dark') as Theme['id']]
}

/**
 * 画图表框：底板（或全屏背景）+ 标题 + 副标题 + 来源 + 单位，返回绘图区。
 * legend 给了就画在副标题下面一行。
 */
export function chartFrame(
  m: M,
  o: { legend?: Array<[string, string]>; aspect?: 'wide' | 'square' | 'tall'; header?: boolean } = {}
): Frame {
  const { c, w, h, u } = m
  const th = themeOf(m)
  const acc = m.col('accent', '#5B8CFF')
  const full = m.s('mode', 'card') === 'full'
  let box: Rect
  if (full) {
    box = m.P ? { x: w * 0.07, y: h * 0.17, w: w * 0.86, h: h * 0.6 } : { x: w * 0.07, y: h * 0.1, w: w * 0.86, h: h * 0.8 }
  } else if (m.P) {
    const bw = w * 0.9
    const bh = Math.min(h * 0.42, bw * (o.aspect === 'tall' ? 1.2 : o.aspect === 'wide' ? 0.78 : 0.94))
    box = { x: (w - bw) / 2, y: h * 0.5 - bh / 2, w: bw, h: bh }
  } else {
    const bw = Math.min(w * (o.aspect === 'wide' ? 0.56 : 0.46), h * (o.aspect === 'wide' ? 1.25 : 0.98))
    const bh = Math.min(h * 0.8, bw * (o.aspect === 'tall' ? 1.08 : o.aspect === 'wide' ? 0.66 : 0.86))
    box = { x: w * 0.955 - bw, y: h * 0.5 - bh / 2, w: bw, h: bh }
  }
  const k0 = m.k(0, 0.55, E.out4)
  if (full) {
    m.alpha(k0)
    c.fillStyle = lin(c, 0, 0, 0, h, th.bg)
    c.fillRect(0, 0, w, h)
    c.fillStyle = radial(c, w * 0.18, h * 0.1, 0, Math.max(w, h) * 0.8, [rgba(acc, th.id === 'light' ? 0.07 : 0.16), rgba(acc, 0)])
    c.fillRect(0, 0, w, h)
    m.alpha(1)
  }
  c.translate(0, (1 - k0) * u * 3)
  if (!full) {
    m.alpha(k0)
    if (th.id === 'dark') glass(c, box.x, box.y, box.w, box.h, u * 2.2, { a: 0.88 })
    else if (th.id === 'light') card(c, box.x, box.y, box.w, box.h, u * 1.2, '#FBF9F4', { shadow: 'rgba(0,0,0,0.28)', stroke: 'rgba(0,0,0,0.06)' })
    m.alpha(1)
  }
  // 竖屏在手机上看：字号整体大一档（1080 宽时刻度约 29px、标题约 48px）
  const fs = m.P ? u * 2.7 : u * 2.15
  const halo = th.halo
  const pad = full ? 0 : u * 3.4
  let top = box.y + pad + u * 0.6
  const left = box.x + pad
  const right = box.x + box.w - pad
  if (o.header !== false) {
    const kt = m.k(0.12, 0.55)
    const kd = m.k(0.24, 0.55)
    const title = m.s('title')
    const sub = m.s('sub')
    const tSize = full ? u * 4.8 : m.P ? u * 4.4 : u * 3.9
    if (th.id === 'light') {
      // 报刊风：标题上方一道强调色短条 + 细线
      fillRR(c, left, top - u * 0.4, u * 5 * kt, u * 0.8, 0, acc)
      top += u * 1.6
    } else if (title) {
      fillRR(c, left, top + tSize * 0.5 - tSize * 0.42, u * 0.7, tSize * 0.84 * kt, u * 0.35, acc)
    }
    const tx = th.id === 'light' ? left : left + u * 1.9
    if (title) {
      text(c, title, tx + (1 - kt) * u * 2, top + tSize * 0.5, {
        size: tSize,
        weight: 800,
        color: th.ink,
        align: 'left',
        maxW: right - tx,
        a: kt,
        shadow: halo,
        blur: u
      })
      top += tSize * 1.25
    }
    if (sub) {
      const ss = m.P ? u * 2.6 : u * 2.35
      text(c, sub, tx + (1 - kd) * u * 2, top + ss * 0.55, { size: ss, weight: 500, color: th.sub, align: 'left', maxW: right - tx, a: kd, shadow: halo, blur: u })
      top += ss * 1.45
    }
    if (o.legend?.length) {
      legend(m, { th, halo }, o.legend, th.id === 'light' ? left : left + u * 1.9, top + u * 1.4, m.k(0.4, 0.5))
      top += u * 3.6
    }
    top += u * 1.2
  }
  const source = m.s('source')
  const unit = m.s('unit')
  const bottom = box.y + box.h - pad - (source || unit ? u * 3.2 : u * 0.6)
  if (source || unit) {
    const kf = m.k(0.5, 0.6)
    const fy = box.y + box.h - pad - u * 1.2
    const fsz = m.P ? u * 1.95 : u * 1.75
    if (th.id === 'light') line(c, left, fy - u * 1.9, right, fy - u * 1.9, rgba(th.ink, 0.12 * kf), Math.max(1, u * 0.12))
    if (source) text(c, source.startsWith('数据来源') || source.startsWith('来源') ? source : `数据来源：${source}`, left, fy, { size: fsz, weight: 500, color: th.faint, align: 'left', maxW: (right - left) * 0.7, a: kf, shadow: halo, blur: u * 0.8 })
    if (unit) text(c, unit.startsWith('单位') ? unit : `单位：${unit}`, right, fy, { size: fsz, weight: 500, color: th.faint, align: 'right', maxW: (right - left) * 0.3, a: kf, shadow: halo, blur: u * 0.8 })
  }
  const pal = [acc, ...th.palette.filter((col) => col.toLowerCase() !== acc.toLowerCase())]
  return { x: left, y: top, w: right - left, h: Math.max(u * 10, bottom - top), th, acc, box, fs, pal, halo, full }
}

/** 图例：小色块 + 名称，横排 */
export function legend(m: M, f: Pick<Frame, 'th' | 'halo'>, items: Array<[string, string]>, x: number, y: number, k = 1, align: 'left' | 'right' = 'left'): number {
  const { c, u } = m
  const size = m.P ? u * 2.3 : u * 2.05
  const widths = items.map(([label]) => measure(c, label, { size, weight: 600 }) + u * 4.4)
  const total = widths.reduce((a, b) => a + b, 0)
  let px = align === 'right' ? x - total : x
  items.forEach(([label, color], i) => {
    const ki = clamp(k * items.length - i)
    fillRR(c, px, y - u * 0.6, u * 2.2, u * 1.2, u * 0.35, rgba(color, ki))
    text(c, label, px + u * 3, y, { size, weight: 600, color: f.th.sub, align: 'left', a: ki, shadow: f.halo, blur: u })
    px += widths[i]
  })
  return total
}

export type Ticks = { lo: number; hi: number; step: number; ticks: number[] }

function niceNum(x: number, round: boolean): number {
  if (x <= 0 || !Number.isFinite(x)) return 1
  const e = Math.floor(Math.log10(x))
  const f = x / Math.pow(10, e)
  let nf: number
  if (round) nf = f < 1.5 ? 1 : f < 2.25 ? 2 : f < 3.5 ? 2.5 : f < 7.5 ? 5 : 10
  else nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10
  return nf * Math.pow(10, e)
}

/** 「好看」的刻度：范围包含 lo..hi，步长 1/2/2.5/5×10ⁿ */
export function niceTicks(lo: number, hi: number, n = 5): Ticks {
  if (!(hi > lo)) hi = lo + 1
  const step = niceNum((hi - lo) / Math.max(1, n - 1), true)
  const a = Math.floor(lo / step + 1e-9) * step
  const b = Math.ceil(hi / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = a; v <= b + step * 0.5; v += step) ticks.push(Math.abs(v) < step * 1e-6 ? 0 : v)
  return { lo: a, hi: b, step, ticks }
}

/**
 * 从 0 开始的刻度（柱状图必须从 0 起，不然长短比例是骗人的）。
 * head 是顶部留白：最高那根柱子上方还要放数值标签，不能顶到绘图区上沿。
 */
export function zeroTicks(values: number[], n = 5, head = 1.1): Ticks {
  const max = Math.max(0, ...values)
  const min = Math.min(0, ...values)
  return niceTicks(min < 0 ? min * head : 0, max === min ? min + 1 : max > 0 ? max * head : max, n)
}

/** 刻度标签：大数用 万 / 亿，小步长保留小数 */
export function tickLabel(v: number, step: number): string {
  const a = Math.abs(v)
  if (a >= 1e8 || (step >= 1e7 && a > 0)) return `${trim(v / 1e8)}亿`
  if (a >= 1e4 || (step >= 1e3 && a >= 1e3 && a < 1e4 && step >= 5e3)) return `${trim(v / 1e4)}万`
  const dec = step < 1 ? Math.min(3, Math.ceil(-Math.log10(step) - 1e-9)) : 0
  return fmtNum(v, { dec, sep: true })
}

function trim(v: number): string {
  return String(Number(v.toFixed(2)))
}

/** 数据里最多写了几位小数（数值标签和它保持一致） */
export function rowsDecimals(rows: Row[]): number {
  let d = 0
  for (const r of rows) for (const v of r.vs) d = Math.max(d, (String(v).split('.')[1] ?? '').length)
  return Math.min(2, d)
}

/** 刻度标签最宽多少（给左侧留位） */
export function gutterFor(m: M, t: Ticks, fs: number, fmt: (v: number) => string = (v) => tickLabel(v, t.step)): number {
  let w = 0
  for (const v of t.ticks) w = Math.max(w, measure(m.c, fmt(v), { size: fs * 0.92, weight: 500, fam: 'num' }))
  return w + m.u * 1.4
}

/** 水平网格线 + 左侧刻度标签；返回 v → y 的映射 */
export function gridY(
  m: M,
  f: Frame,
  t: Ticks,
  r: Rect,
  o: { k: number; labels?: boolean; fmt?: (v: number) => string; side?: 'left' | 'right'; dash?: boolean } = { k: 1 }
): (v: number) => number {
  const { c, u } = m
  const map = (v: number): number => r.y + r.h - ((v - t.lo) / (t.hi - t.lo || 1)) * r.h
  const fmt = o.fmt ?? ((v: number) => tickLabel(v, t.step))
  t.ticks.forEach((v, i) => {
    const ki = clamp(o.k * (t.ticks.length + 2) - i)
    if (ki <= 0) return
    const y = map(v)
    const zero = v === 0 && t.lo < 0
    const isBase = i === 0 && t.lo >= 0
    c.globalAlpha = m.A * ki
    line(c, r.x, y, r.x + r.w * E.out3(ki), y, zero || isBase ? f.th.axis : f.th.grid, Math.max(1, u * (zero || isBase ? 0.16 : 0.1)), o.dash && !zero && !isBase ? [u * 0.5, u * 0.6] : undefined)
    if (o.labels !== false) {
      const lx = o.side === 'right' ? r.x + r.w + u * 1.1 : r.x - u * 1.1
      text(c, fmt(v), lx, y, { size: f.fs * 0.92, weight: 500, fam: 'num', color: f.th.faint, align: o.side === 'right' ? 'left' : 'right', shadow: f.halo, blur: u * 0.6 })
    }
  })
  c.globalAlpha = m.A
  return map
}

/** 数值气泡标签（深底白字，带小尖角朝下） */
export function valueTag(m: M, s: string, x: number, y: number, color: string, k = 1, o: { size?: number; fg?: string; below?: boolean } = {}): void {
  if (k <= 0) return
  const { c, u } = m
  const size = o.size ?? u * 2.2
  const tw = measure(c, s, { size, weight: 800, fam: 'num' })
  const bw = tw + size * 1.0
  const bh = size * 1.65
  const cy = o.below ? y + bh / 2 + size * 0.55 : y - bh / 2 - size * 0.55
  const prev = c.globalAlpha
  c.globalAlpha = prev * clamp(k)
  c.save()
  c.translate(x, cy)
  const s0 = 0.6 + 0.4 * E.outBack(clamp(k))
  c.scale(s0, s0)
  fillRR(c, -bw / 2, -bh / 2, bw, bh, bh * 0.3, color)
  const baseY = o.below ? -bh / 2 + 1 : bh / 2 - 1
  const tipY = o.below ? -bh / 2 - size * 0.42 : bh / 2 + size * 0.42
  c.beginPath()
  c.moveTo(-size * 0.38, baseY)
  c.lineTo(size * 0.38, baseY)
  c.lineTo(0, tipY)
  c.closePath()
  c.fillStyle = color
  c.fill()
  text(c, s, 0, size * 0.04, { size, weight: 800, fam: 'num', color: o.fg ?? '#FFFFFF' })
  c.restore()
  c.globalAlpha = prev
}

/** 柱子 / 条：带一点顶部高光的实色块 */
export function bar(m: M, x: number, y: number, w: number, h: number, color: string, r: number, o: { glossy?: boolean; dir?: 'up' | 'right' } = {}): void {
  if (w <= 0.2 || h <= 0.2) return
  const { c } = m
  const radii = o.dir === 'right' ? [0, r, r, 0] : [r, r, 0, 0]
  const g = o.dir === 'right' ? lin(c, x, 0, x + w, 0, [shade(color, -0.12), color]) : lin(c, 0, y + h, 0, y, [shade(color, -0.12), color])
  fillRR(c, x, y, w, h, radii, o.glossy === false ? color : g)
}

/** 在数据点上画个外圈 + 实心点 */
export function marker(m: M, x: number, y: number, r: number, color: string, ring = '#FFFFFF', k = 1): void {
  if (k <= 0) return
  const { c } = m
  const s = r * E.outBack(clamp(k))
  c.beginPath()
  c.arc(x, y, s * 1.55, 0, Math.PI * 2)
  c.fillStyle = ring
  c.fill()
  c.beginPath()
  c.arc(x, y, s, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
}

/**
 * 横轴标签（居中在每个 x 上）。
 * 放不下时折成两行（有空格先在空格处断：「2023 净利润」→「2023」「净利润」），再放不下才缩字号 / 截断。
 */
export function xLabels(m: M, f: Frame, labels: string[], xs: number[], y: number, k: number, slot: number, hi = -1): void {
  const { c, u } = m
  labels.forEach((label, i) => {
    const ki = clamp(k * (labels.length + 1) - i)
    if (ki <= 0 || !label) return
    const weight = i === hi ? 800 : 500
    const color = i === hi ? f.th.ink : f.th.sub
    const maxW = slot * 0.96
    if (measure(c, label, { size: f.fs, weight }) > maxW && Array.from(label).length > 2) {
      const size = f.fs * 0.86
      setFont(c, size, weight)
      const sp = label.indexOf(' ')
      let lines =
        sp > 0 && c.measureText(label.slice(0, sp)).width <= maxW && c.measureText(label.slice(sp + 1)).width <= maxW
          ? [label.slice(0, sp), label.slice(sp + 1)]
          : wrap(c, label, maxW)
      if (lines.length > 2) lines = [lines[0], lines.slice(1).join('')]
      lines.forEach((ln, j) =>
        text(c, ln, xs[i], y - size * 0.12 + j * size * 1.16, { size, weight, color, maxW, a: ki, shadow: f.halo, blur: u * 0.6 })
      )
      return
    }
    text(c, label, xs[i], y, { size: f.fs, weight, color, maxW, a: ki, shadow: f.halo, blur: u * 0.6 })
  })
}
