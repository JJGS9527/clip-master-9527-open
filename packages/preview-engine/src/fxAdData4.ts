/**
 * 立体数据 data-16…20：环形占比、数值清单、雷达图、柱线组合、时间数值。
 */
import { clamp, mixColor, rgba } from './motionLib/kit'
import { write } from './fxAdKit'
import { chartCard, valueText, type DataCtx } from './fxAdDataKit'

export function drawData4(D: DataCtx, i: number): void {
  const { s, items, n } = D
  const sk = s.sk
  const sum = Math.max(1e-6, items.reduce((a, it) => a + (it.value ?? 0), 0))
  const tone = (k: number): string => mixColor(sk.accent, sk.accent2, n > 1 ? k / (n - 1) : 0)
  switch (i) {
    case 15:
      chartCard(D, (g, w, h) => {
        const r = Math.min(h * 0.34, w * 0.2)
        const ox = w * 0.08 + r
        const oy = h * 0.48
        const total = Math.PI * 2 * D.grow()
        let a = -Math.PI / 2
        g.lineWidth = r * 0.36
        items.forEach((it, k) => {
          const span = (Math.PI * 2 * (it.value ?? 0)) / sum
          const end = Math.min(a + span, -Math.PI / 2 + total)
          if (end > a) {
            g.strokeStyle = tone(k)
            g.beginPath(); g.arc(ox, oy, k === D.hi ? r * 1.06 : r, a, end); g.stroke()
          }
          a += span
        })
        const big = items[Math.max(0, D.hi)]!
        write(g, `${Math.round(((big.value ?? 0) / sum) * 100 * D.roll())}%`, ox, oy, r * 0.46, r * 1.2, sk.ink, 900, 'center', 'num')
        const lx = ox + r * 1.5
        const rowH = Math.min(h * 0.16, (h * 0.8) / n)
        items.forEach((it, k) => {
          const y = h * 0.48 + (k - (n - 1) / 2) * rowH
          g.fillStyle = tone(k)
          g.fillRect(lx, y - rowH * 0.18, rowH * 0.36, rowH * 0.36)
          write(g, it.name, lx + rowH * 0.55, y, rowH * 0.36, (w - lx) * 0.5, sk.ink, 700, 'left', sk.font)
          write(g, valueText(D, it, D.roll()), w * 0.94, y, rowH * 0.36, (w - lx) * 0.36, k === D.hi ? sk.accent : sk.sub, 800, 'right', 'num')
        })
      }, { h: 0.9 })
      return
    case 16:
      chartCard(D, (g, w, h) => {
        const rowH = (h * 0.82) / n
        items.forEach((it, k) => {
          const y = h * 0.08 + rowH * (k + 0.5)
          const hot = k === D.hi
          const f = D.grow(0.3 + k * s.stagger)
          if (k % 2 === 0) {
            g.fillStyle = rgba(sk.accent2, 0.12)
            g.fillRect(w * 0.04, y - rowH / 2, w * 0.92, rowH)
          }
          write(g, String(k + 1).padStart(2, '0'), w * 0.07, y, rowH * 0.34, w * 0.08, sk.accent, 800, 'left', 'num')
          write(g, it.name, w * 0.16, y, rowH * 0.38, w * 0.4, sk.ink, 750, 'left', sk.font)
          g.fillStyle = hot ? sk.accent : rgba(sk.accent, 0.35)
          g.fillRect(w * 0.58, y - rowH * 0.08, w * 0.2 * ((it.value ?? 0) / D.max) * f, rowH * 0.16)
          write(g, valueText(D, it, D.roll(0.3 + k * s.stagger)), w * 0.94, y, rowH * 0.4, w * 0.14, hot ? sk.accent : sk.ink, 800, 'right', 'num')
        })
      })
      return
    case 17:
      chartCard(D, (g, w, h) => {
        const r = Math.min(h * 0.36, w * 0.3)
        const ox = w / 2
        const oy = h * 0.5
        const ang = (k: number): number => -Math.PI / 2 + (k / n) * Math.PI * 2
        g.strokeStyle = rgba(sk.accent, 0.22)
        g.lineWidth = Math.max(1, h * 0.004)
        for (let ring = 1; ring <= 4; ring += 1) {
          g.beginPath()
          for (let k = 0; k <= n; k += 1) {
            const a = ang(k % n)
            const x = ox + Math.cos(a) * (r * ring) / 4
            const y = oy + Math.sin(a) * (r * ring) / 4
            if (k) g.lineTo(x, y); else g.moveTo(x, y)
          }
          g.stroke()
        }
        const f = D.grow()
        g.fillStyle = rgba(sk.accent, 0.3)
        g.strokeStyle = sk.accent
        g.lineWidth = Math.max(2, h * 0.01)
        g.beginPath()
        items.forEach((it, k) => {
          const v = clamp((it.value ?? 0) / 100) * f
          const x = ox + Math.cos(ang(k)) * r * v
          const y = oy + Math.sin(ang(k)) * r * v
          if (k) g.lineTo(x, y); else g.moveTo(x, y)
        })
        g.closePath(); g.fill(); g.stroke()
        items.forEach((it, k) => {
          const x = ox + Math.cos(ang(k)) * r * 1.22
          const y = oy + Math.sin(ang(k)) * r * 1.16
          write(g, `${it.name} ${valueText(D, it, D.roll())}`, x, y, h * 0.06, w * 0.24, sk.ink, 700, 'center', sk.font)
        })
      })
      return
    case 18:
      chartCard(D, (g, w, h) => {
        const x0 = w * 0.08
        const x1 = w * 0.92
        const y1 = h * 0.78
        const tall = h * 0.58
        const step = (x1 - x0) / n
        const pts: Array<[number, number]> = []
        items.forEach((it, k) => {
          const f = D.grow(0.3 + k * s.stagger)
          const bh = tall * ((it.value ?? 0) / D.max) * f
          const x = x0 + step * (k + 0.5)
          g.fillStyle = k === D.hi ? sk.accent : rgba(sk.accent2, 0.65)
          g.fillRect(x - step * 0.3, y1 - bh, step * 0.6, bh)
          write(g, it.name, x, h * 0.86, h * 0.055, step * 0.95, sk.sub, 650, 'center', sk.font)
          const prev = k ? items[k - 1]!.value ?? 0 : 0
          const rate = k && prev > 0 ? ((it.value ?? 0) - prev) / prev : 0
          pts.push([x, y1 - tall * 0.15 - tall * 0.7 * clamp(0.5 + rate)])
        })
        const lineK = D.grow(0.6) * (n - 1)
        g.strokeStyle = sk.ink
        g.lineWidth = Math.max(1.5, h * 0.008)
        g.beginPath()
        g.moveTo(pts[1]?.[0] ?? pts[0]![0], pts[1]?.[1] ?? pts[0]![1])
        for (let k = 2; k < n; k += 1) {
          const f = clamp(lineK - (k - 1))
          if (f <= 0) break
          g.lineTo(pts[k - 1]![0] + (pts[k]![0] - pts[k - 1]![0]) * f, pts[k - 1]![1] + (pts[k]![1] - pts[k - 1]![1]) * f)
        }
        g.stroke()
        const it = items[Math.max(0, D.hi)]!
        write(g, valueText(D, it, D.roll()), w * 0.92, h * 0.12, h * 0.09, w * 0.3, sk.accent, 800, 'right', 'num')
      })
      return
    default:
      chartCard(D, (g, w, h) => {
        const x0 = w * 0.08
        const x1 = w * 0.92
        const y = h * 0.56
        const f = D.grow()
        g.strokeStyle = rgba(sk.accent, 0.5)
        g.lineWidth = Math.max(2, h * 0.012)
        g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + (x1 - x0) * f, y); g.stroke()
        items.forEach((it, k) => {
          const x = x0 + ((x1 - x0) * k) / Math.max(1, n - 1)
          if (x > x0 + (x1 - x0) * f + 1) return
          const hot = k === D.hi
          const r = h * (0.02 + 0.04 * ((it.value ?? 0) / D.max))
          g.fillStyle = hot ? sk.accent : sk.face
          g.strokeStyle = sk.accent
          g.lineWidth = Math.max(1.5, h * 0.008)
          g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke()
          write(g, valueText(D, it, D.roll()), x, y - r - h * 0.08, h * (hot ? 0.1 : 0.075), (x1 - x0) / n, hot ? sk.accent : sk.ink, 800, 'center', 'num')
          write(g, it.name, x, y + r + h * 0.08, h * 0.06, (x1 - x0) / n, sk.sub, 700, 'center', sk.font)
        })
      })
  }
}
