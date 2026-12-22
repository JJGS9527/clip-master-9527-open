import type { FinanceId } from '@kb/project-schema'
import { fontString } from './fontKit'
import { clamp01 } from './fxWgKit'

type C = CanvasRenderingContext2D
type Point = [number, number]
export const FINANCE_INK = '#eff8fa'
const muted = '#9dafbe',
  steel = '#8298bf',
  pink = '#f29d9a'
const metal = ['#a1f4d5', '#8eaaf6', '#e8bf84', '#bfa5da', '#87bbc9', '#e3a6bc']
export function financeType(
  c: C,
  value: string,
  x: number,
  y: number,
  width: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'left',
  weight = 600,
  mono = false
) {
  c.font = fontString({ family: mono ? 'mono' : 'sans', size: Math.max(1, size), weight })
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.fillText(value, x, y, Math.max(1, width))
}

export function readFinanceSeries(raw: string) {
  return raw
    .split(/[;；\n]/)
    .map((entry) => {
      const split = entry.indexOf('=')
      const label = (split < 0 ? '' : entry.slice(0, split)).trim()
      const value = (split < 0 ? entry : entry.slice(split + 1)).trim()
      const nums = value.split(/[,，]/).map((v) => Number.parseFloat(v.replace('−', '-')))
      return { label, value, nums, n: Number.isFinite(nums[0]) ? nums[0] : 0 }
    })
    .filter((d) => d.value)
    .slice(0, 8)
}
type Rows = ReturnType<typeof readFinanceSeries>

export function financePlot(c: C, w: number, h: number, id: FinanceId, rows: Rows, time: number, accent: string) {
  if (!rows.length || w <= 1 || h <= 1) return
  const count = rows.length,
    first = rows[0]
  const max = Math.max(1e-8, ...rows.map((d) => Math.abs(d.n)))
  const total = rows.reduce((s, d) => s + Math.max(0, d.n), 0)
  const u = Math.min(w, h),
    t = Math.max(0, time)
  const ease = (delay = 0) => 1 - (1 - clamp01((t - delay) / 0.84)) ** 3
  const p = ease(),
    color = (i: number) => (i === 0 ? accent : metal[i % metal.length])
  const X = (x: number) => (x * w) / 100,
    Y = (y: number) => (y * h) / 100
  const text = (
    s: string,
    x: number,
    y: number,
    width: number,
    size = 9,
    ink = FINANCE_INK,
    align: CanvasTextAlign = 'left'
  ) => financeType(c, s, X(x), Y(y), X(width), (u * size) / 100, ink, align)
  const line = (pts: Point[], ink: string, width = 1, fill = false) => {
    if (!pts.length) return
    c.beginPath()
    pts.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))))
    if (fill) {
      c.closePath()
      c.fillStyle = ink
      c.fill()
    } else {
      c.strokeStyle = ink
      c.lineWidth = Math.max(0.6, (u * width) / 100)
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.stroke()
    }
  }
  const rect = (x: number, y: number, b: number, a: number, ink: string) => {
    c.fillStyle = ink
    c.fillRect(X(x), Y(y), X(b), Y(a))
  }
  const ellipse = (x: number, y: number, rx: number, ry: number, ink: string) => {
    c.beginPath()
    c.ellipse(X(x), Y(y), Math.abs(X(rx)), Math.abs(Y(ry)), 0, 0, 2 * Math.PI)
    c.fillStyle = ink
    c.fill()
  }
  // Orthographic extrusion. The light comes from the top left on every object.
  const slab = (x: number, y: number, b: number, a: number, ink: string, depth = 2) => {
    const dx = (depth * u) / w,
      dy = (depth * u) / h
    rect(x, y, b, a, ink)
    line(
      [
        [x, y],
        [x + dx, y - dy],
        [x + b + dx, y - dy],
        [x + b, y]
      ],
      '#dbeced',
      1,
      true
    )
    line(
      [
        [x + b, y],
        [x + b + dx, y - dy],
        [x + b + dx, y + a - dy],
        [x + b, y + a]
      ],
      '#536b80',
      1,
      true
    )
  }
  const grid = () => {
    for (const y of [12, 35, 58, 81])
      line(
        [
          [3, y],
          [97, y]
        ],
        '#405363',
        0.38
      )
  }
  const rowY = (i: number) => ((i + 0.5) * 94) / count + 3
  const shelf = (i: number) => 8 + (i * 84) / Math.max(1, count - 1)
  const caption = (i: number, x: number, y = 94) => text(rows[i].label, x, y, 86 / count, 6.1, muted, 'center')
  const arc = (x: number, y: number, r: number, start: number, end: number, ink: string, weight: number) => {
    c.beginPath()
    c.arc(X(x), Y(y), (u * r) / 100, start, end)
    c.lineWidth = (u * weight) / 100
    c.strokeStyle = ink
    c.stroke()
  }
  switch (id) {
    case 'price':
    case 'stairs':
    case 'area':
    case 'drawdown':
    case 'yield':
    case 'breakeven':
    case 'pulse': {
      grid()
      const values = rows.map((d) => d.n)
      const zeroBased = id === 'drawdown' || id === 'breakeven' || id === 'area' || id === 'pulse'
      const min = Math.min(...values, zeroBased ? 0 : Infinity),
        high = Math.max(...values, zeroBased ? 0 : -Infinity)
      const level = (v: number) => (high === min ? 47 : 80 - ((v - min) / (high - min)) * 66)
      const pts: Point[] = []
      rows.forEach((d, i) => {
        const x = shelf(i),
          y = level(d.n)
        if (id === 'stairs' && i) pts.push([x, level(rows[i - 1].n)])
        if (id === 'pulse' && i) pts.push([(x + shelf(i - 1)) / 2, level(0)])
        pts.push([x, y])
        caption(i, x)
      })
      c.save()
      c.beginPath()
      c.rect(0, 0, w * (0.08 + 0.92 * p), h * 0.88)
      c.clip()
      if (id === 'area' || id === 'drawdown')
        line(
          [[shelf(0), level(0)], ...pts, [shelf(count - 1), level(0)]],
          id === 'area' ? accent + '42' : pink + '46',
          1,
          true
        )
      if (id === 'breakeven')
        line(
          [
            [3, level(0)],
            [97, level(0)]
          ],
          pink,
          1
        )
      line(
        pts.map(([x, y]) => [x + 1, y + 2]),
        '#465d71',
        2.5
      )
      line(pts, id === 'drawdown' ? pink : accent, 1.8)
      rows.forEach((d, i) => {
        ellipse(shelf(i), level(d.n), (u / w) * 1.8, (u / h) * 1.8, FINANCE_INK)
        if (id === 'yield' || i === count - 1)
          text(d.value, shelf(i), level(d.n) - 7, 90 / count, 6.5, FINANCE_INK, 'center')
      })
      c.restore()
      break
    }
    case 'candles':
    case 'volume':
    case 'waterfall':
    case 'balance': {
      grid()
      let running = 0
      const bars = rows.map((d) => {
        if (id === 'candles') {
          const [open, hi, lo, close] = d.nums
          return [open, hi, lo, close].every(Number.isFinite)
            ? { a: open, b: close, lo: Math.min(lo, open, close), hi: Math.max(hi, open, close) }
            : { a: d.n, b: d.n, lo: d.n, hi: d.n }
        }
        const a = id === 'waterfall' ? running : 0,
          b = a + d.n
        running = b
        return { a, b, lo: Math.min(a, b), hi: Math.max(a, b) }
      })
      const lo = Math.min(...bars.map((b) => b.lo)),
        hi = Math.max(...bars.map((b) => b.hi))
      const level = (n: number) => (hi === lo ? 46 : 81 - ((n - lo) / (hi - lo)) * 66)
      bars.forEach((b, i) => {
        const x = ((i + 0.5) * 94) / count + 2,
          bw = 48 / count,
          e = ease(i * 0.045)
        const a = level(b.a),
          y = a + (level(b.b) - a) * e,
          ink = b.b >= b.a ? accent : pink
        if (id === 'candles')
          line(
            [
              [x, level(b.lo)],
              [x, level(b.hi)]
            ],
            ink,
            0.9
          )
        if (id === 'waterfall' && i)
          line(
            [
              [x - 94 / count + bw / 2, a],
              [x - bw / 2, a]
            ],
            muted,
            0.6
          )
        slab(x - bw / 2, Math.min(a, y), bw, Math.max(0.7, Math.abs(a - y)), ink)
        if (id !== 'candles')
          text(rows[i].value, x, Math.max(6, Math.min(a, y) - 6), 88 / count, 6.3, FINANCE_INK, 'center')
        else if (i === count - 1)
          text(String(b.b), x, Math.max(6, level(b.hi) - 6), 88 / count, 6.3, FINANCE_INK, 'center')
        caption(i, x)
      })
      break
    }
    case 'ring':
    case 'fan':
    case 'stack':
    case 'mosaic':
    case 'pyramid': {
      let used = 0
      rows.forEach((d, i) => {
        const share = total > 0 ? Math.max(d.n, 0) / total : 0,
          ink = color(i)
        if (id === 'ring' || id === 'fan') {
          const start = (id === 'ring' ? -Math.PI / 2 : Math.PI) + used * Math.PI * (id === 'ring' ? 2 : 1)
          const end = start + share * Math.PI * (id === 'ring' ? 2 : 1) * p
          const cy = id === 'ring' ? 49 : 75,
            thick = id === 'ring' ? 11 : 30,
            r = id === 'ring' ? 35 : 30
          arc(30, cy + 3, r, start, end, '#52687a', thick)
          arc(30, cy, r, start, end, ink, thick)
        } else if (id === 'stack') slab(3 + used * 94, 32, share * 93 * p, 32, ink)
        else if (id === 'pyramid') {
          const tier = 1 - used,
            next = tier - share,
            y = 85 - used * 73
          line(
            [
              [30 - tier * 27, y],
              [30 + tier * 27, y],
              [30 + next * 27, y - share * 73 * p],
              [30 - next * 27, y - share * 73 * p]
            ],
            ink,
            1,
            true
          )
        } else slab(3, 6 + used * 83, 49, Math.max(0.3, share * 80 * p), ink)
        if (id === 'stack') caption(i, 3 + (used + share / 2) * 94, 82)
        else {
          rect(59, rowY(i) - 2, 1.6, 4, ink)
          text(d.label, 63, rowY(i), 18, 7.5, muted)
          text(d.value, 97, rowY(i), 19, 8.4, FINANCE_INK, 'right')
        }
        used += share
      })
      break
    }
    case 'rank':
    case 'lollipop':
    case 'depth':
    case 'funnel':
    case 'ranges': {
      const ordered = id === 'rank' ? [...rows].sort((a, b) => b.n - a.n) : rows
      const limits = rows.flatMap((d) => d.nums.filter(Number.isFinite)),
        lo = Math.min(0, ...limits),
        hi = Math.max(0, ...limits)
      ordered.forEach((d, i) => {
        const y = rowY(i),
          k = ease(i * 0.045),
          span = (Math.abs(d.n) / max) * 49 * k,
          ink = color(i)
        text(d.label, 1, y, 21, 7.5, muted)
        if (id === 'lollipop') {
          line(
            [
              [25, y],
              [25 + span, y]
            ],
            ink,
            1.4
          )
          ellipse(25 + span, y, (u / w) * 3.6, (u / h) * 3.6, ink)
        } else if (id === 'funnel')
          line(
            [
              [50 - span / 2, y - 22 / count],
              [50 + span / 2, y - 22 / count],
              [50 + span * 0.4, y + 24 / count],
              [50 - span * 0.4, y + 24 / count]
            ],
            ink,
            1,
            true
          )
        else if (id === 'ranges') {
          const pos = (n: number) => 26 + (48 * (n - lo)) / (hi - lo || 1)
          const end = Number.isFinite(d.nums[1]) ? d.nums[1] : d.n
          slab(pos(Math.min(d.n, end)), y - 2, Math.max(0.5, Math.abs(pos(end) - pos(d.n)) * k), 4, ink)
        } else slab(id === 'depth' ? 76 - span : 25, y - 17 / count, span, 34 / count, ink)
        text(d.value, 99, y, 22, 8.1, FINANCE_INK, 'right')
      })
      break
    }
    case 'gauge':
    case 'meter':
    case 'target':
    case 'orbit': {
      const fraction = clamp01(first.n / 100) * p
      if (id === 'gauge' || id === 'orbit') {
        const full = id === 'orbit',
          start = full ? -Math.PI / 2 : Math.PI,
          end = full ? Math.PI * 2 : Math.PI
        const y = full ? 50 : 69
        arc(50, y, 34, start, start + end, '#334657', 8)
        arc(50, y, 34, start, start + fraction * end, accent, 8)
        if (!full) {
          const a = start + fraction * end
          line(
            [
              [50, y],
              [50 + ((Math.cos(a) * u) / w) * 29, y + ((Math.sin(a) * u) / h) * 29]
            ],
            FINANCE_INK,
            1.6
          )
        }
        text(first.value, 50, full ? 50 : 87, 50, 17, FINANCE_INK, 'center')
      } else {
        text(first.value, 4, 26, 90, 22)
        if (id === 'meter')
          for (let i = 0; i < 24; i++)
            slab(4 + i * 3.8, 49, 2.6, 20, i < Math.round(fraction * 24) ? accent : '#334657', 0.8)
        else {
          slab(5, 54, 90, 6, '#334657')
          slab(5, 54, 90 * fraction, 6, accent)
          ellipse(5 + 90 * fraction, 56, (u / w) * 4, 4, '#ecfefd')
        }
        text(first.label, 4, 85, 70, 8, muted)
      }
      break
    }
    case 'coins':
    case 'vault':
    case 'lots':
    case 'deposits': {
      rows.forEach((d, i) => {
        const x = ((i + 0.5) * 96) / count + 2,
          width = 57 / count,
          n = Math.round((Math.abs(d.n) / max) * 9 * ease(i * 0.06))
        for (let j = 0; j < n; j++) {
          const y = 77 - j * 5,
            ink = color(i)
          if (id === 'coins') {
            ellipse(x, y + 2, width / 2, 3.8, '#496879')
            rect(x - width / 2, y, width, 2, '#496879')
            ellipse(x, y, width / 2, 3.8, ink)
          } else if (id === 'vault')
            line(
              [
                [x - width / 2, y + 3],
                [x - width * 0.37, y - 2],
                [x + width * 0.34, y - 2],
                [x + width / 2, y + 3]
              ],
              j % 2 ? ink : '#e4bc81',
              1,
              true
            )
          else if (id === 'lots')
            slab(x - width * 0.42 + (j % 3) * width * 0.3, 74 - Math.floor(j / 3) * 12, width * 0.23, 9, ink, 2.3)
          else slab(x - width / 2 + (j % 2) * 1.8, y, width, 3.7, ink, 1.2)
        }
        text(d.value, x, 13, 86 / count, 9, FINANCE_INK, 'center')
        caption(i, x)
      })
      break
    }
    case 'quadrant':
    case 'heat':
    case 'ratings':
    case 'bubbles': {
      if (id === 'quadrant') {
        grid()
        line(
          [
            [50, 5],
            [50, 90]
          ],
          '#697d8c',
          0.6
        )
        const coords = rows.flatMap((d) => d.nums.filter(Number.isFinite)),
          ceil = Math.max(1, ...coords),
          floor = Math.min(0, ...coords)
        const norm = (v: number) => (v - floor) / (ceil - floor)
        rows.forEach((d, i) => {
          const x = 10 + 80 * norm(d.n),
            y = 78 - 60 * norm(Number.isFinite(d.nums[1]) ? d.nums[1] : 0)
          ellipse(x, y, (u / w) * 3 * p, 3 * p, color(i))
          text(d.label, x, y + 9, 22, 6, muted, 'center')
        })
        text('风险 →', 96, 96, 34, 6, muted, 'right')
        text('↑ 收益', 2, 5, 25, 6, muted)
      } else
        rows.forEach((d, i) => {
          const cols = count <= 4 ? 2 : 3,
            nrows = Math.ceil(count / cols)
          const x = ((i % cols) * 98) / cols + 2,
            y = (Math.floor(i / cols) * 94) / nrows + 3,
            bw = 94 / cols,
            bh = 90 / nrows
          const k = ease(i * 0.045),
            ink = id === 'heat' ? (d.n < 0 ? pink : accent) : color(i)
          if (id === 'bubbles') {
            const r = u * (0.052 + 0.14 * Math.sqrt(Math.abs(d.n) / max)) * k
            ellipse(x + bw / 2, y + bh * 0.42, (100 * r) / w, (100 * r) / h, ink)
            text(d.value, x + bw / 2, y + bh * 0.42, bw, 8, '#14212a', 'center')
            text(d.label, x + bw / 2, y + bh * 0.91, bw, 7, muted, 'center')
          } else {
            slab(x, y, bw * k, bh, id === 'heat' ? ink + '56' : '#344655', 1.2)
            text(d.label, x + 3, y + bh * 0.25, bw - 6, 7.5, muted)
            text(d.value, x + 3, y + bh * 0.66, bw - 6, 12, ink)
          }
        })
      break
    }
    case 'path':
    case 'cycle':
    case 'maturity':
    case 'events': {
      rows.forEach((d, i) => {
        const x = 9 + (82 * (i + 0.5)) / count,
          y =
            id === 'cycle'
              ? 50 + 22 * Math.sin((i * 2 * Math.PI) / count)
              : id === 'maturity'
                ? 67 - (i * 37) / Math.max(1, count - 1)
                : 49
        if (id === 'maturity') slab(x - 30 / count, y, 60 / count, 77 - y, color(i))
        else if (id === 'cycle') {
          const j = (i + 1) % count
          line(
            [
              [x, y],
              [9 + (82 * (j + 0.5)) / count, 50 + 22 * Math.sin((j * 2 * Math.PI) / count)]
            ],
            '#5a7283',
            1.1
          )
        } else if (i < count - 1)
          line(
            [
              [x, y],
              [x + (82 / count) * ease(i * 0.09), y]
            ],
            accent,
            1.2
          )
        ellipse(x, y, ((3 * u) / w) * ease(i * 0.07), 3 * ease(i * 0.07), color(i))
        if (id === 'events') rect(x - 1, y - 9, 1, 8, muted)
        text(d.value, x, y - 16, 86 / count, 9, FINANCE_INK, 'center')
        caption(i, x, 90)
      })
      break
    }
    case 'versus':
    case 'spread':
    case 'ratio':
    case 'before':
    case 'ledger':
    case 'weights': {
      const second = rows[1]
      const pair = rows.slice(0, 2)
      if (id === 'ratio') {
        text(first.value, 30, 25, 47, 15, accent, 'center')
        line(
          [
            [9, 48],
            [51, 48]
          ],
          steel,
          1
        )
        text(second?.value ?? '—', 30, 70, 47, 15, FINANCE_INK, 'center')
        text(second?.n ? (first.n / second.n).toFixed(2) + '×' : '—', 77, 46, 39, 19, FINANCE_INK, 'center')
      } else if (id === 'weights') {
        const tilt = (((second?.n ?? 0) - first.n) / max) * 12 * p
        line(
          [
            [17, 57 + tilt],
            [83, 57 - tilt]
          ],
          accent,
          2
        )
        line(
          [
            [50, 55],
            [41, 78],
            [59, 78]
          ],
          steel,
          1,
          true
        )
        pair.forEach((d, i) => {
          const x = i ? 81 : 19
          text(d.value, x, 25, 37, 15, color(i), 'center')
          caption(i, x, 90)
        })
      } else {
        pair.forEach((d, i) => {
          const x = i ? 55 : 4
          if (id === 'ledger') {
            rect(x, 10, 41, 74, '#273948')
            rect(x, 10, 41, 2, color(i))
          }
          text(d.label, x + 2, 26, 38, 8, muted)
          text(d.value, x + 2, 51, 38, 15, color(i))
          if (id === 'versus' || id === 'before') slab(x + 2, 72, ((37 * Math.abs(d.n)) / max) * p, 5, color(i))
        })
        if (id === 'before' || id === 'spread') text(id === 'before' ? '→' : '↔', 50, 52, 8, 11, muted, 'center')
      }
      break
    }
    case 'invoice':
    case 'receipt':
    case 'coupon':
    case 'calendar':
    case 'ticker':
    case 'counter':
    case 'terminal':
    case 'alert':
    case 'runway': {
      if (id === 'counter' || id === 'runway') {
        const value = first.value.replace(/[+-]?\d+(?:\.\d+)?/, (m) =>
          (Number(m) * p).toFixed((m.split('.')[1] || '').length)
        )
        text(value, 3, 46, 95, 29, accent)
        text(first.label, 4, 76, 90, 9, muted)
        if (id === 'runway')
          for (let i = 0; i < Math.min(36, Math.max(0, Math.round(first.n * p))); i++)
            rect(4 + i * 2.5, 90, 1.6, 5, steel)
      } else if (id === 'coupon' || id === 'alert' || id === 'calendar') {
        if (id === 'calendar') {
          slab(3, 12, 39, 72, '#304651')
          rect(3, 12, 39, 12, accent)
          text(first.value, 22, 53, 34, 15, FINANCE_INK, 'center')
        }
        if (id === 'coupon') {
          line(
            [
              [4, 12],
              [42, 12],
              [42, 84],
              [4, 84]
            ],
            '#344558',
            1,
            true
          )
          text(first.value, 23, 48, 35, 17, accent, 'center')
        }
        if (id === 'alert') {
          const r = 10 + 7 * ((t * 0.65) % 1)
          arc(23, 48, r, 0, Math.PI * 2, accent + '61', 1.2)
          ellipse(23, 48, (5 * u) / w, 5, accent)
        }
        rows.slice(0, 3).forEach((d, i) => {
          text(d.label, 49, 18 + i * 32, 46, 7.5, muted)
          text(d.value, 49, 32 + i * 32, 46, 11)
        })
      } else {
        rows.forEach((d, i) => {
          const y = rowY(i),
            k = ease(i * 0.07)
          if (id === 'ticker') {
            slab(3, y - 32 / count, 94 * k, 64 / count, i % 2 ? '#233943' : '#2c404e', 1)
            rect(3, y - 32 / count, 1.4, 64 / count, color(i))
          }
          if (id === 'invoice' || id === 'receipt')
            line(
              [
                [3, y + 35 / count],
                [97, y + 35 / count]
              ],
              '#475967',
              0.55
            )
          if (id === 'terminal') text('›', 3, y, 7, 10, accent)
          text(d.label, id === 'terminal' ? 11 : 6, y, 46, 9, muted)
          text(d.value, 93, y, 40, 11 * (0.85 + 0.15 * k), color(i), 'right')
        })
        if (id === 'receipt')
          for (let i = 0; i < 35; i++) rect(4 + i * 2.65, 98, i % 3 === 0 ? 1.2 : 0.55, 1.8, muted)
      }
      break
    }
    default: {
      const exhaustive: never = id
      return exhaustive
    }
  }
}
