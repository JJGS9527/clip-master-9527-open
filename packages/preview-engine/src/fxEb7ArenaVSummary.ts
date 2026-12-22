/**
 * 三维动效 风格21 舞台 · 分镜 9 小结的其余呈现方式（第 1 种「小结表」在 fxEb7Arena.ts 的 drawSummary）。
 * 数字都从测评数据里来（总用时、调用次数、Token、费用、被追问次数）；念到谁（hl）谁那一项亮。
 */
import type { ArenaModel, ArenaScene, Build, Cell } from './fxEb7Arena'
import { C, T } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { BX, K, P, canvasTex, enter } from './fxEb7ArenaVarKit'

type SumScene = Extract<ArenaScene, { k: 'summary' }>
export type SummaryVariant = { label: string; draw: (b: Build, s: SumScene, cell: Cell) => void }

/** 最近一次念到的那一位 */
const saidOf = (s: SumScene, t: number): number => s.hl.filter((h) => t >= h.t).sort((p, q) => q.t - p.t)[0]?.i ?? -1
const num = (v: string): number => {
  const m = /(\d+(?:\.\d+)?)/.exec(String(v).replace(/,/g, ''))
  return m ? Number(m[1]) : Number.NaN
}
const timeOf = (m: ArenaModel): number => K.secondsOf(m.time)
const callsOf = (m: ArenaModel): number => num(m.calls)

/** 标题（「测评小结」，左上） */
function head(b: Build, s: SumScene, cell: Cell, k: number): void {
  const L = b.look
  const [x, y] = P(cell, b, L.land ? 0.1 : 0.11, L.land ? 0.14 : 0.13)
  K.text(b, K.wstr(b.v, 'sumTitle', '测评小结'), { size: L.S * (L.land ? 0.06 : 0.066), weight: 900, color: L.ink, maxW: L.W * 0.7 }, x, y + (1 - k) * L.S * 0.02, 'lc', { opacity: k, order: 30 })
  void s
}

/** 每位一种颜色（第一位主强调色、第二位副强调色，往后按色相转） */
function colorOf(b: Build, i: number): string {
  if (i === 0) return b.look.accent
  if (i === 1) return b.look.accent2
  return ['#16A34A', '#9333EA', '#0891B2', '#DB2777', '#CA8A04', '#4B5563'][(i - 2) % 6]
}

// ── 2 柱子赛跑：用时、调用次数画成横向柱子比长短 ─────────────────────

const bars: SummaryVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const said = saidOf(s, t)
  const groups: Array<[string, (m: ArenaModel) => number, (m: ArenaModel) => string]> = [
    ['总用时', timeOf, (m) => m.time],
    ['调用次数', callsOf, (m) => `${m.calls} 次`]
  ]
  const area = L.land ? BX(cell, b, 0.1, 0.24, 0.9, 0.84) : BX(cell, b, 0.1, 0.22, 0.9, 0.84)
  const gh = area.h / groups.length
  groups.forEach(([label, get, show], gi) => {
    const top = area.y + area.h / 2 - gi * gh
    K.text(b, label, { size: S * 0.032, weight: 800, color: L.muted }, area.x - area.w / 2, top - S * 0.02, 'lc', { opacity: k, order: 30 })
    const vals = b.models.map(get)
    const max = Math.max(1e-6, ...vals.filter(Number.isFinite))
    const rowH = Math.min(S * 0.1, (gh - S * 0.07) / Math.max(1, n))
    b.models.forEach((m, i) => {
      const y = top - S * 0.07 - rowH * (i + 0.5)
      const ls = rowH * 0.7 * L.logoK
      const x0 = area.x - area.w / 2 + ls * 1.3
      const p = K.easeOut(K.seg(t, s.t0 + 1 + gi * 0.5 + i * 0.15, s.t0 + 2 + gi * 0.5 + i * 0.15))
      const w = (area.w * 0.72 * (Number.isFinite(vals[i]) ? vals[i] : 0)) / max
      const on = said === i
      K.logo(b, i, area.x - area.w / 2 + ls / 2, y, ls, { opacity: k, order: 22 })
      K.push(b, { kind: 'panel', x: x0 + (w * p) / 2, y, w: Math.max(2, w * p), h: rowH * 0.56, fill: K.rgba(colorOf(b, i)), radius: rowH * 0.12, opacity: k * (on || said < 0 ? 1 : 0.55), border: on ? Math.max(2, S * 0.004) : 0, borderColor: K.rgba(L.ink), order: 20 })
      K.text(b, show(m), { size: S * 0.03, weight: 900, color: L.ink }, x0 + w * p + S * 0.015, y, 'lc', { opacity: k * p, order: 30 })
    })
  })
}

// ── 3 领奖台：按总用时排名，最快的站最高 ───────────────────────────────

const podium: SummaryVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const order = b.models.map((m, i) => ({ i, v: timeOf(m) })).sort((p, q) => (Number.isFinite(p.v) ? p.v : 1e9) - (Number.isFinite(q.v) ? q.v : 1e9))
  // 名次 → 位置：第 1 名在中间，第 2 名左边，第 3 名右边，往后两边轮着排
  const slots = order.map((_, r) => (r === 0 ? 0 : r % 2 ? -Math.ceil(r / 2) : Math.ceil(r / 2)))
  const span = Math.max(1, ...slots.map(Math.abs))
  const area = L.land ? BX(cell, b, 0.12, 0.2, 0.88, 0.84) : BX(cell, b, 0.08, 0.2, 0.92, 0.84)
  const colW = Math.min(area.w / (span * 2 + 1), S * 0.3)
  const baseY = area.y - area.h / 2
  const col = K.wstr(b.v, 'podiumColor', '#E9EDF5')
  const said = saidOf(s, t)
  order.forEach(({ i }, r) => {
    const m = b.models[i]
    const h = area.h * (0.55 - r * 0.12)
    const x = area.x + slots[r] * colW
    const p = K.easeOut(K.seg(t, s.t0 + 1 + (n - r) * 0.25, s.t0 + 1.7 + (n - r) * 0.25))
    const bh = Math.max(S * 0.04, h * p)
    K.push(b, { kind: 'panel', x, y: baseY + bh / 2, w: colW * 0.94, h: bh, fill: K.rgba(said === i ? L.hl : col), radius: S * 0.016, border: Math.max(1.5, S * 0.002), borderColor: K.rgba(L.line), opacity: k, order: 14 })
    K.text(b, String(r + 1), { size: Math.min(colW * 0.4, S * 0.1), weight: 900, color: r === 0 ? L.accent : L.muted }, x, baseY + bh * 0.55, 'cc', { opacity: k * p, order: 20 })
    const ls = colW * 0.5 * L.logoK
    const drop = K.easeOut(K.seg(t, s.t0 + 1.6 + (n - r) * 0.25, s.t0 + 2.2 + (n - r) * 0.25))
    K.logo(b, i, x, baseY + bh + ls * 0.65 + (1 - drop) * S * 0.2, ls, { opacity: k * drop, order: 22 })
    K.text(b, m.time, { size: S * 0.028, weight: 900, color: L.ink, maxW: colW * 0.95, shrink: true }, x, baseY + bh + ls * 1.35, 'cc', { opacity: k * drop, order: 30 })
    if (r === 0) K.pill(b, '最快', x, baseY + bh + ls * 1.75, { size: S * 0.024, fill: K.rgba(L.accent), color: '#ffffff', anchor: 'cc', opacity: k * drop, order: 34 })
  })
}

// ── 4 雷达图：速度、调用、费用、少追问四个轴 ───────────────────────────

const radar: SummaryVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  // 每个轴越外越好：用时、调用、费用、追问次数都是越少越好，按这几位里最好的那个算
  const axes: Array<[string, (m: ArenaModel) => number]> = [
    ['速度', timeOf],
    ['调用少', callsOf],
    ['省钱', (m) => K.costOf(m.cost)],
    ['少追问', (m) => num(m.asks)]
  ]
  const score = axes.map(([, get]) => {
    const v = b.models.map(get)
    const ok = v.filter(Number.isFinite)
    const lo = ok.length ? Math.min(...ok) : 0
    return v.map((x) => (!Number.isFinite(x) ? 0.3 : x <= 0 || lo <= 0 ? (x <= lo ? 1 : 0.5) : lo / x))
  })
  const p = K.easeOut(K.seg(t, s.t0 + 1, s.t0 + 2.2))
  const said = saidOf(s, t)
  const box = L.land ? BX(cell, b, 0.1, 0.2, 0.6, 0.86) : BX(cell, b, 0.1, 0.18, 0.9, 0.7)
  const d = Math.min(box.w, box.h)
  const cols = b.models.map((_, i) => colorOf(b, i))
  const key = `radar:${Math.round(p * 40)}:${said}:${cols.join(',')}:${score.flat().map((x) => x.toFixed(2)).join(',')}:${L.line}:${L.ink}`
  const tex = canvasTex(key, 512, 512, (g, w) => {
    const c = w / 2
    const R = w * 0.38
    g.strokeStyle = L.line
    g.lineWidth = 2
    for (let r = 1; r <= 4; r += 1) {
      g.beginPath()
      for (let a = 0; a < 4; a += 1) {
        const ang = -Math.PI / 2 + (a * Math.PI) / 2
        const x = c + Math.cos(ang) * R * (r / 4)
        const y = c + Math.sin(ang) * R * (r / 4)
        if (a) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.closePath()
      g.stroke()
    }
    for (let a = 0; a < 4; a += 1) {
      const ang = -Math.PI / 2 + (a * Math.PI) / 2
      g.beginPath()
      g.moveTo(c, c)
      g.lineTo(c + Math.cos(ang) * R, c + Math.sin(ang) * R)
      g.stroke()
    }
    b.models.forEach((_, i) => {
      g.beginPath()
      for (let a = 0; a < 4; a += 1) {
        const ang = -Math.PI / 2 + (a * Math.PI) / 2
        const r = R * score[a][i] * p
        const x = c + Math.cos(ang) * r
        const y = c + Math.sin(ang) * r
        if (a) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.closePath()
      g.fillStyle = cols[i] + (said === i ? '66' : '33')
      g.fill()
      g.strokeStyle = cols[i]
      g.lineWidth = said === i ? 8 : 4
      g.stroke()
    })
  })
  K.push(b, { kind: 'panel', x: box.x, y: box.y, w: d, h: d, src: tex.src, key: tex.key, fit: 'stretch', opacity: k, order: 20 })
  axes.forEach(([label], a) => {
    const ang = -Math.PI / 2 + (a * Math.PI) / 2
    K.text(b, label, { size: S * 0.03, weight: 800, color: L.ink }, box.x + Math.cos(ang) * d * 0.46, box.y - Math.sin(ang) * d * 0.46, 'cc', { opacity: k, order: 30 })
  })
  // 图例：logo + 色块 + 名字
  const lg = L.land ? BX(cell, b, 0.64, 0.3, 0.92, 0.8) : BX(cell, b, 0.1, 0.74, 0.9, 0.86)
  b.models.forEach((m, i) => {
    const [x, y] = L.land ? [lg.x - lg.w / 2, lg.y + lg.h / 2 - (i + 0.5) * Math.min(S * 0.12, lg.h / n)] : [lg.x - lg.w / 2 + (i * lg.w) / n, lg.y]
    K.push(b, { kind: 'panel', x: x + S * 0.012, y, w: S * 0.024, h: S * 0.024, fill: K.rgba(cols[i]), radius: S * 0.006, opacity: k, order: 30 })
    K.logo(b, i, x + S * 0.06, y, S * 0.05 * L.logoK, { opacity: k, order: 30 })
    K.text(b, m.provider, { size: S * 0.028, weight: said === i ? 900 : 700, color: L.ink, maxW: L.land ? lg.w * 0.7 : lg.w / n - S * 0.1, shrink: true }, x + S * 0.095, y, 'lc', { opacity: k, order: 30 })
  })
}

// ── 5 翻牌计分板：每位一行，数字像比分牌一格格翻出来 ───────────────────

const flipboard: SummaryVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const board = L.land ? BX(cell, b, 0.08, 0.22, 0.92, 0.84) : BX(cell, b, 0.07, 0.2, 0.93, 0.8)
  const bg = K.rgba(K.wstr(b.v, 'boardColor', '#15171C'))
  K.push(b, { kind: 'panel', x: board.x, y: board.y, w: board.w, h: board.h, fill: bg, radius: S * 0.024, opacity: k, order: 12 })
  const cols: Array<[string, (m: ArenaModel) => string]> = [
    ['用时', (m) => m.time],
    ['调用', (m) => m.calls],
    ['费用', (m) => m.cost]
  ]
  const headH = S * 0.06
  const rowH = Math.min(S * 0.16, (board.h - headH - S * 0.04) / Math.max(1, n))
  const left = board.x - board.w / 2 + S * 0.03
  const nameW = board.w * 0.24
  const cw = (board.w - nameW - S * 0.06) / cols.length
  cols.forEach(([label], j) => K.text(b, label, { size: S * 0.024, weight: 800, color: '#9AA0AC' }, left + nameW + cw * (j + 0.5), board.y + board.h / 2 - headH / 2 - S * 0.01, 'cc', { opacity: k, order: 30 }))
  const said = saidOf(s, t)
  b.models.forEach((m, i) => {
    const y = board.y + board.h / 2 - headH - S * 0.02 - rowH * (i + 0.5)
    K.logo(b, i, left + rowH * 0.32, y, rowH * 0.5 * L.logoK, { opacity: k, order: 22 })
    K.text(b, m.provider, { size: S * 0.03, weight: 900, color: said === i ? L.accent2 : '#ffffff', maxW: nameW - rowH * 0.7, shrink: true }, left + rowH * 0.7, y, 'lc', { opacity: k, order: 30 })
    cols.forEach(([, get], j) => {
      const x = left + nameW + cw * (j + 0.5)
      const v = get(m)
      // 翻牌：上下两半，翻到一半时换字（scaleY 从 1 到 0 再到 1）
      const at = s.t0 + 1 + i * 0.35 + j * 0.2
      const f = K.seg(t, at, at + 0.45)
      const sy = Math.abs(Math.cos(f * Math.PI))
      const tw = cw * 0.86
      const th = rowH * 0.66
      K.push(b, { kind: 'panel', x, y, w: tw, h: th * Math.max(0.06, sy), fill: [0.17, 0.18, 0.21, 1], radius: S * 0.01, opacity: k, order: 20 })
      K.hline(b, x - tw / 2, x + tw / 2, y, { color: '#0B0C0F', width: Math.max(2, S * 0.003), opacity: k, order: 21 })
      const shown = f > 0.5 ? v : '—'
      if (sy > 0.2) K.text(b, shown, { size: Math.min(th * 0.42, S * 0.04), weight: 900, color: '#F5F6F8', maxW: tw * 0.9, shrink: true }, x, y, 'cc', { opacity: k, order: 22 })
    })
  })
}

// ── 6 表格逐列点亮：一列一项指标，按顺序一列列亮起来 ───────────────────

const columns: SummaryVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const tb = L.land ? BX(cell, b, 0.1, 0.24, 0.9, 0.82) : BX(cell, b, 0.08, 0.24, 0.92, 0.76)
  const cols: Array<[string, (m: ArenaModel) => string]> = [
    ['总用时', (m) => m.time],
    ['调用', (m) => m.calls],
    ['Token', (m) => m.tokens],
    ['费用', (m) => m.cost],
    ['追问', (m) => m.asks]
  ]
  const c0 = tb.w * 0.18
  const cw = (tb.w - c0) / cols.length
  const headH = S * 0.075
  const rowH = Math.min(S * 0.16, (tb.h - headH) / Math.max(1, n))
  const top = tb.y + tb.h / 2
  const h = headH + rowH * n
  K.push(b, { kind: 'panel', x: tb.x, y: top - h / 2, w: tb.w, h, fill: K.rgba(L.cardColor), radius: S * 0.02, border: Math.max(1.5, S * 0.002), borderColor: K.rgba(L.line), opacity: k, order: 14 })
  // 一列列亮：每列一段时间，亮着的那列整列浅蓝底
  const span = Math.max(1, s.t1 - s.t0 - 2.2)
  const cur = Math.floor(K.clamp((t - s.t0 - 1.2) / (span / cols.length), -1, cols.length - 1))
  cols.forEach(([label, get], j) => {
    const x = tb.x - tb.w / 2 + c0 + cw * (j + 0.5)
    const lit = t >= s.t0 + 1.2 + (j * span) / cols.length
    const on = j === cur
    if (on) K.push(b, { kind: 'panel', x, y: top - h / 2, w: cw - 4, h: h - 4, fill: K.rgba(L.hl), radius: S * 0.012, opacity: k, order: 14.5 })
    K.text(b, label, { size: S * 0.028, weight: 800, color: lit ? L.accent : L.muted, maxW: cw * 0.9, shrink: true }, x, top - headH / 2, 'cc', { opacity: k, order: 30 })
    b.models.forEach((m, i) => {
      const y = top - headH - rowH * (i + 0.5)
      K.text(b, lit ? get(m) : '·', { size: S * 0.032, weight: 800, color: L.ink, maxW: cw * 0.88, shrink: true }, x, y, 'cc', { opacity: k, order: 30 })
    })
  })
  b.models.forEach((_, i) => {
    const y = top - headH - rowH * (i + 0.5)
    K.logo(b, i, tb.x - tb.w / 2 + c0 / 2, y, Math.min(c0, rowH) * 0.6 * L.logoK, { opacity: k, order: 22 })
    if (i) K.hline(b, tb.x - tb.w / 2, tb.x + tb.w / 2, top - headH - rowH * i, { opacity: k, order: 16 })
  })
  K.hline(b, tb.x - tb.w / 2, tb.x + tb.w / 2, top - headH, { opacity: k, order: 16 })
}

// ── 7 气泡图：横轴总用时、纵轴调用次数，气泡里是 logo ─────────────────

const bubble: SummaryVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const ch = L.land ? BX(cell, b, 0.14, 0.24, 0.86, 0.8) : BX(cell, b, 0.16, 0.24, 0.88, 0.76)
  const x0 = ch.x - ch.w / 2
  const y0 = ch.y - ch.h / 2
  K.hline(b, x0, x0 + ch.w, y0, { width: Math.max(2, S * 0.003), color: L.ink, opacity: k, order: 16 })
  K.vline(b, x0, y0, y0 + ch.h, { width: Math.max(2, S * 0.003), color: L.ink, opacity: k, order: 16 })
  for (let q = 1; q <= 4; q += 1) {
    K.hline(b, x0, x0 + ch.w, y0 + (ch.h * q) / 4, { opacity: k * 0.6, order: 15 })
    K.vline(b, x0 + (ch.w * q) / 4, y0, y0 + ch.h, { opacity: k * 0.6, order: 15 })
  }
  K.text(b, '总用时 →', { size: S * 0.026, weight: 800, color: L.muted }, x0 + ch.w, y0 - S * 0.035, 'rc', { opacity: k, order: 30 })
  K.text(b, '调用次数 ↑', { size: S * 0.026, weight: 800, color: L.muted }, x0 + S * 0.01, y0 + ch.h + S * 0.03, 'lc', { opacity: k, order: 30 })
  const xs = b.models.map(timeOf)
  const ys = b.models.map(callsOf)
  const xm = Math.max(1, ...xs.filter(Number.isFinite)) * 1.2
  const ym = Math.max(1, ...ys.filter(Number.isFinite)) * 1.2
  const said = saidOf(s, t)
  b.models.forEach((m, i) => {
    const p = K.backOut(K.seg(t, s.t0 + 1 + i * 0.3, s.t0 + 1.6 + i * 0.3), 1.4)
    if (p <= 0.01) return
    const x = x0 + (ch.w * (Number.isFinite(xs[i]) ? xs[i] : 0)) / xm
    const y = y0 + (ch.h * (Number.isFinite(ys[i]) ? ys[i] : 0)) / ym
    const d = S * (said === i ? 0.15 : 0.12) * p
    K.push(b, { kind: 'panel', x, y, w: d, h: d, fill: K.rgba(colorOf(b, i), 0.18), radius: d / 2, border: Math.max(2, S * 0.004), borderColor: K.rgba(colorOf(b, i)), opacity: k, order: 20 })
    K.logo(b, i, x, y, d * 0.55 * L.logoK, { opacity: k, order: 22 })
    K.text(b, `${m.time} · ${m.calls} 次`, { size: S * 0.024, weight: 800, color: L.ink }, x, y - d / 2 - S * 0.025, 'cc', { opacity: k * K.seg(p, 0.6, 1), order: 30 })
  })
}

// ── 8 过程条并排：每位的剪辑过程按时长画一条，起点对齐，按分钟画刻度 ────

const lanes: SummaryVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const area = L.land ? BX(cell, b, 0.1, 0.26, 0.9, 0.82) : BX(cell, b, 0.08, 0.24, 0.92, 0.76)
  const secs = b.models.map(timeOf)
  const max = Math.max(60, ...secs.filter(Number.isFinite))
  const mins = Math.ceil(max / 60)
  const ls = S * 0.08 * L.logoK
  const x0 = area.x - area.w / 2 + ls * 1.4
  const w = area.w - ls * 1.4 - S * 0.2
  const rowH = Math.min(S * 0.14, area.h / Math.max(1, n + 0.6))
  const top = area.y + area.h / 2
  // 分钟刻度（每 1 / 2 / 5 分钟一格，不超过 10 格）
  const step = mins <= 10 ? 1 : mins <= 20 ? 2 : 5
  for (let q = 0; q <= mins; q += step) {
    const x = x0 + (w * q * 60) / max
    if (x > x0 + w + 1) break
    K.vline(b, x, top, top - rowH * n, { opacity: k * 0.7, order: 15 })
    K.text(b, `${q} 分`, { size: S * 0.02, weight: 700, color: L.muted }, x, top - rowH * n - S * 0.025, 'cc', { opacity: k, order: 30 })
  }
  const said = saidOf(s, t)
  // 一根「现在」线从 0 扫到最长那一位，各条跟着长
  const sweep = K.easeInOut(K.seg(t, s.t0 + 1, s.t0 + 3.5)) * max
  b.models.forEach((m, i) => {
    const y = top - rowH * (i + 0.5)
    K.logo(b, i, area.x - area.w / 2 + ls / 2, y, ls, { opacity: k, order: 22 })
    const v = Number.isFinite(secs[i]) ? secs[i] : 0
    const cur = Math.min(v, sweep)
    const bw = (w * cur) / max
    K.push(b, { kind: 'panel', x: x0 + bw / 2, y, w: Math.max(2, bw), h: rowH * 0.5, fill: K.rgba(colorOf(b, i)), radius: rowH * 0.12, opacity: k * (said < 0 || said === i ? 1 : 0.55), order: 20 })
    if (sweep >= v) K.text(b, m.time, { size: S * 0.03, weight: 900, color: L.ink }, x0 + bw + S * 0.012, y, 'lc', { opacity: k, order: 30 })
  })
  const xs = x0 + (w * sweep) / max
  if (sweep < max) K.vline(b, xs, top + S * 0.02, top - rowH * n, { width: Math.max(3, S * 0.005), color: L.accent2, opacity: k, order: 24 })
}

// ── 9 两两对决：两张卡左右摆，中间 VS，每一项谁更好谁那边亮 ─────────────

const versus: SummaryVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  // 两两一组轮着比：0 对 1，1 对 2…（只有两位就一直是这一组）
  const pairs = n <= 2 ? [[0, 1]] : Array.from({ length: n - 1 }, (_, i) => [i, i + 1])
  const per = Math.max(2, (s.t1 - s.t0 - 1) / pairs.length)
  const pi = Math.min(pairs.length - 1, Math.max(0, Math.floor((t - s.t0 - 0.5) / per)))
  const [a, c] = pairs[pi]
  const lt = t - (s.t0 + 0.5 + pi * per)
  const rows: Array<[string, (m: ArenaModel) => string, (m: ArenaModel) => number]> = [
    ['总用时', (m) => m.time, timeOf],
    ['调用', (m) => m.calls, callsOf],
    ['费用', (m) => m.cost, (m) => K.costOf(m.cost)],
    ['追问', (m) => m.asks, (m) => num(m.asks)]
  ]
  const cards = L.land ? [BX(cell, b, 0.1, 0.24, 0.42, 0.84), BX(cell, b, 0.58, 0.24, 0.9, 0.84)] : [BX(cell, b, 0.08, 0.22, 0.45, 0.82), BX(cell, b, 0.55, 0.22, 0.92, 0.82)]
    ;[a, c].forEach((i, side) => {
      const m = b.models[i]
      if (!m) return
      const cb = cards[side]
      const p = K.easeOut(K.seg(lt, 0, 0.5))
      const bx = { ...cb, x: cb.x + (side ? 1 : -1) * (1 - p) * L.W * 0.3 }
      K.shadowOf(b, bx.x, bx.y, bx.w, bx.h, { radius: S * 0.026, order: 19, opacity: k * p })
      K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, fill: K.rgba(L.cardColor), radius: S * 0.026, border: Math.max(2, S * 0.004), borderColor: K.rgba(colorOf(b, i)), opacity: k * p, order: 20 })
      const ls = Math.min(bx.w * 0.36, S * 0.12) * L.logoK
      K.logo(b, i, bx.x, bx.y + bx.h / 2 - ls * 0.8, ls, { opacity: k * p, order: 22 })
      K.text(b, m.model, { size: S * 0.03, weight: 900, color: L.ink, maxW: bx.w * 0.9, lines: 2, align: 'center', lineH: 1.1 }, bx.x, bx.y + bx.h / 2 - ls * 1.6, 'ct', { opacity: k * p, order: 30 })
      const rh = (bx.h * 0.56) / rows.length
      rows.forEach(([label, show, get], r) => {
        const y = bx.y - bx.h * 0.06 - rh * (r + 0.5) + rh
        const va = get(b.models[a])
        const vc = get(b.models[c])
        const mine = side ? vc : va
        const other = side ? va : vc
        const win = Number.isFinite(mine) && Number.isFinite(other) && mine < other
        const rk = K.easeOut(K.seg(lt, 0.6 + r * 0.25, 0.9 + r * 0.25))
        if (win) K.push(b, { kind: 'panel', x: bx.x, y, w: bx.w - S * 0.03, h: rh * 0.86, fill: K.rgba(L.hl), radius: S * 0.012, opacity: k * rk, order: 21 })
        K.text(b, label, { size: S * 0.024, weight: 700, color: L.muted }, bx.x - bx.w / 2 + S * 0.03, y, 'lc', { opacity: k * rk, order: 30 })
        K.text(b, show(m), { size: S * 0.03, weight: 900, color: win ? L.accent : L.ink, maxW: bx.w * 0.55, shrink: true }, bx.x + bx.w / 2 - S * 0.03, y, 'rc', { opacity: k * rk, order: 30 })
      })
    })
  const [vx, vy] = P(cell, b, 0.5, L.land ? 0.54 : 0.52)
  const vk = K.backOut(K.seg(lt, 0.3, 0.7), 1.6)
  const d = S * 0.12 * vk
  K.push(b, { kind: 'panel', x: vx, y: vy, w: d, h: d, fill: K.rgba(L.accent2), radius: d / 2, opacity: k, order: 32 })
  K.text(b, 'VS', { size: S * 0.05 * Math.max(0.01, vk), weight: 900, color: '#ffffff', italic: true }, vx, vy, 'cc', { opacity: k, order: 33 })
}

// ── 10 成绩单：一张成绩单逐项填写，最后盖章 ───────────────────────────

const report: SummaryVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  const paper = L.land ? BX(cell, b, 0.2, 0.1, 0.8, 0.86) : BX(cell, b, 0.09, 0.08, 0.91, 0.84)
  const col = K.wstr(b.v, 'paperColor', '#FBF7EE')
  K.shadowOf(b, paper.x, paper.y, paper.w, paper.h, { radius: S * 0.01, order: 11, opacity: k, rz: -0.012 })
  K.push(b, { kind: 'panel', x: paper.x, y: paper.y, w: paper.w, h: paper.h, rz: -0.012, fill: K.rgba(col), radius: S * 0.01, border: Math.max(1.5, S * 0.002), borderColor: K.rgba(L.line), opacity: k, order: 12 })
  const left = paper.x - paper.w / 2 + S * 0.05
  const right = paper.x + paper.w / 2 - S * 0.05
  let y = paper.y + paper.h / 2 - S * 0.07
  K.text(b, K.wstr(b.v, 'sumTitle', '测评小结'), { size: S * 0.05, weight: 900, color: L.ink }, paper.x, y, 'cc', { opacity: k, order: 30 })
  y -= S * 0.06
  K.hline(b, left, right, y, { width: Math.max(2, S * 0.003), color: L.ink, opacity: k, order: 20 })
  const items: Array<[string, (m: ArenaModel) => string]> = [
    ['总用时', (m) => m.time],
    ['调用次数', (m) => m.calls],
    ['Token', (m) => m.tokens],
    ['费用', (m) => m.cost],
    ['被追问', (m) => m.asks]
  ]
  const colW = (right - left - paper.w * 0.26) / Math.max(1, n)
  // 表头：每位一栏 logo
  y -= S * 0.06
  b.models.forEach((_, i) => K.logo(b, i, left + paper.w * 0.26 + colW * (i + 0.5), y, S * 0.06 * L.logoK, { opacity: k, order: 22 }))
  const rh = Math.min(S * 0.085, (y - (paper.y - paper.h / 2 + S * 0.2)) / items.length)
  items.forEach(([label, get], r) => {
    const ry = y - rh * (r + 1)
    K.text(b, label, { size: S * 0.03, weight: 800, color: L.ink }, left, ry, 'lc', { opacity: k, order: 30 })
    K.hline(b, left, right, ry - rh / 2, { color: L.line, opacity: k, order: 20 })
    b.models.forEach((m, i) => {
      // 一格格「写」上去（从左往右显出来）
      const at = s.t0 + 1 + (r * n + i) * 0.22
      const p = K.seg(t, at, at + 0.3)
      if (p <= 0) return
      K.text(b, get(m), { size: S * 0.032, weight: 800, color: K.wstr(b.v, 'inkBlue', '#1F3A93'), maxW: colW * 0.9, shrink: true }, left + paper.w * 0.26 + colW * (i + 0.5), ry, 'cc', { opacity: k * p, order: 30 })
    })
  })
  // 盖章：写完以后一个红色圆章砸下来（放大 → 落定）
  const at = s.t0 + 1 + items.length * n * 0.22 + 0.4
  const st = K.seg(t, at, at + 0.35)
  if (st > 0) {
    const sc = K.lerp(1.8, 1, K.easeOut(st))
    const d = S * 0.2 * sc
    const [sx, sy] = [right - S * 0.12, paper.y - paper.h / 2 + S * 0.14]
    const red = K.wstr(b.v, 'stampColor', '#D8342C')
    K.push(b, { kind: 'panel', x: sx, y: sy, w: d, h: d, rz: -0.25, fill: [0, 0, 0, 0], radius: d / 2, border: Math.max(3, S * 0.008) * sc, borderColor: K.rgba(red), opacity: k * Math.min(1, st * 2) * 0.9, order: 40 })
    K.text(b, K.wstr(b.v, 'stampText', '测评完成'), { size: S * 0.036 * sc, weight: 900, color: red }, sx, sy, 'cc', { rz: -0.25, opacity: k * Math.min(1, st * 2) * 0.9, order: 41 })
  }
}

// ── 登记 ───────────────────────────────────────────────────────────────

export const SUMMARY_VARIANTS: Record<string, SummaryVariant> = {
  bars: { label: '柱子赛跑（用时、调用次数比长短）', draw: bars },
  podium: { label: '领奖台（按用时排名）', draw: podium },
  radar: { label: '雷达图（速度、调用、费用、追问）', draw: radar },
  flipboard: { label: '翻牌计分板', draw: flipboard },
  columns: { label: '表格逐列点亮', draw: columns },
  bubble: { label: '气泡图（用时 × 调用次数）', draw: bubble },
  lanes: { label: '过程条并排（按分钟刻度）', draw: lanes },
  versus: { label: '两两对决', draw: versus },
  report: { label: '成绩单 + 盖章', draw: report }
}

const SM = 'vSummary'
export const SUMMARY_PARAMS: MotionParamDef[] = [
  { ...C('podiumColor', '小结 · 领奖台颜色', '#E9EDF5'), when: [{ key: SM, is: ['podium'] }] },
  { ...C('boardColor', '小结 · 计分板底色', '#15171C'), when: [{ key: SM, is: ['flipboard'] }] },
  { ...C('paperColor', '小结 · 成绩单纸色', '#FBF7EE'), when: [{ key: SM, is: ['report'] }] },
  { ...C('inkBlue', '小结 · 成绩单填写字色', '#1F3A93'), when: [{ key: SM, is: ['report'] }] },
  { ...C('stampColor', '小结 · 印章颜色', '#D8342C'), when: [{ key: SM, is: ['report'] }] },
  { ...T('stampText', '小结 · 印章文字', '测评完成'), when: [{ key: SM, is: ['report'] }] }
]
export const SUMMARY_USES: Record<string, [string, string[]]> = {}
