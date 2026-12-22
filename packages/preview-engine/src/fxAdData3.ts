/**
 * 立体数据 data-11…15：堆叠条、面积趋势、增长箭头、翻牌计数、气泡大小。
 */
import { clamp, mixColor, rgba } from './motionLib/kit'
import { write } from './fxAdKit'
import { card, pose } from './fxAdScene'
import { chartCard, sourceScreen, valueText, type DataCtx } from './fxAdDataKit'

export function drawData3(D: DataCtx, i: number): void {
  const { s, items, n } = D
  const sk = s.sk
  const sum = Math.max(1e-6, items.reduce((a, it) => a + (it.value ?? 0), 0))
  const tone = (k: number): string => mixColor(sk.accent, sk.accent2, n > 1 ? k / (n - 1) : 0)
  switch (i) {
    case 10:
      chartCard(D, (g, w, h) => {
        const x0 = w * 0.06
        const bw = w * 0.88
        const y = h * 0.36
        const bh = h * 0.2
        let x = x0
        const prog = D.grow() * n
        items.forEach((it, k) => {
          const seg = (bw * (it.value ?? 0)) / sum
          const f = clamp(prog - k)
          const hot = k === D.hi
          g.fillStyle = tone(k)
          g.fillRect(x, y - (hot ? bh * 0.12 : 0), seg * f, bh * (hot ? 1.24 : 1))
          const lx = x0 + (bw / n) * k
          g.fillRect(lx, h * 0.66, h * 0.05, h * 0.05)
          write(g, it.name, lx + h * 0.08, h * 0.685, h * 0.06, bw / n - h * 0.1, sk.ink, 700, 'left', sk.font)
          write(g, `${Math.round(((it.value ?? 0) / sum) * 100 * D.roll())}%`, lx + h * 0.08, h * 0.78, h * 0.065, bw / n - h * 0.1, hot ? sk.accent : sk.sub, 800, 'left', 'num')
          if (f > 0.6 && seg > h * 0.3) write(g, valueText(D, it, D.roll()), x + seg / 2, y + bh / 2, bh * 0.4, seg * 0.9, sk.face, 800, 'center', 'num')
          x += seg
        })
      })
      return
    case 11:
      chartCard(D, (g, w, h) => {
        const x0 = w * 0.07
        const x1 = w * 0.93
        const y0 = h * 0.16
        const y1 = h * 0.76
        const pts = items.map((it, k) => [x0 + ((x1 - x0) * k) / Math.max(1, n - 1), y1 - (y1 - y0) * ((it.value ?? 0) / D.max)] as const)
        const reach = x0 + (x1 - x0) * D.grow()
        g.save()
        g.beginPath(); g.rect(0, 0, reach, h); g.clip()
        const grad = g.createLinearGradient(0, y0, 0, y1)
        grad.addColorStop(0, rgba(sk.accent, 0.55))
        grad.addColorStop(1, rgba(sk.accent2, 0.06))
        g.fillStyle = grad
        g.beginPath()
        g.moveTo(pts[0]![0], y1)
        pts.forEach(([x, y]) => g.lineTo(x, y))
        g.lineTo(pts[n - 1]![0], y1)
        g.closePath()
        g.fill()
        g.strokeStyle = sk.accent
        g.lineWidth = Math.max(2, h * 0.012)
        g.beginPath()
        pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)))
        g.stroke()
        g.restore()
        items.forEach((it, k) => {
          write(g, it.name, pts[k]![0], h * 0.84, h * 0.05, (x1 - x0) / n, sk.sub, 650, 'center', sk.font)
          if (k === D.hi && pts[k]![0] <= reach + 1) write(g, valueText(D, it, D.roll()), pts[k]![0], pts[k]![1] - h * 0.06, h * 0.08, w * 0.2, sk.accent, 800, 'center', 'num')
        })
      })
      return
    case 12:
      chartCard(D, (g, w, h) => {
        const it = items[0]!
        const k = D.grow()
        const ax = w * 0.5
        const ay = h * 0.86
        const tx = ax + (w * 0.4) * k
        const ty = ay - h * 0.66 * k
        const ang = Math.atan2(ty - ay, tx - ax)
        const th = h * 0.07
        const nx = -Math.sin(ang) * th
        const ny = Math.cos(ang) * th
        const head = h * 0.14
        const bx = tx - Math.cos(ang) * head
        const by = ty - Math.sin(ang) * head
        g.fillStyle = mixColor(sk.accent, sk.ink, 0.3)
        g.beginPath()
        g.moveTo(ax + nx + h * 0.02, ay + ny + h * 0.03); g.lineTo(bx + nx + h * 0.02, by + ny + h * 0.03); g.lineTo(bx - nx + h * 0.02, by - ny + h * 0.03); g.lineTo(ax - nx + h * 0.02, ay - ny + h * 0.03)
        g.closePath(); g.fill()
        g.fillStyle = sk.accent
        g.beginPath()
        g.moveTo(ax + nx, ay + ny); g.lineTo(bx + nx, by + ny); g.lineTo(bx + nx * 2.2, by + ny * 2.2); g.lineTo(tx, ty); g.lineTo(bx - nx * 2.2, by - ny * 2.2); g.lineTo(bx - nx, by - ny); g.lineTo(ax - nx, ay - ny)
        g.closePath(); g.fill()
        write(g, valueText(D, it, D.roll()), w * 0.07, h * 0.36, h * 0.24 * sk.titleScale, w * 0.48, sk.accent, 900, 'left', 'num')
        write(g, it.name, w * 0.07, h * 0.58, h * 0.1, w * 0.44, sk.ink, 750, 'left', sk.font)
      })
      return
    case 13: {
      sourceScreen(D)
      const it = items[0]!
      const final = Math.round(it.value ?? 0)
      const digits = String(final).length
      const cur = Math.round(final * D.roll())
      const text = String(cur).padStart(digits, '0')
      const gap = D.W * 0.02
      const cw = Math.min((D.W * 0.8 - gap * (digits - 1)) / digits, D.room * 0.42)
      const ch = cw * 1.4
      const y = D.top + D.room * 0.42
      Array.from(text).forEach((dg, k) => {
        const x = D.cx - (digits * cw + (digits - 1) * gap) / 2 + cw / 2 + k * (cw + gap)
        const flick = (1 - D.roll()) * 0.5 * Math.sin(s.T * 18 + k * 1.7)
        card(s, k, { ...pose(s, x, y, cw, ch, { yaw: 0.3 * s.F, depth: 1.6 }), pitch: s.pitch + flick }, (g, w, h) => {
          g.fillStyle = rgba(sk.accent2, 0.18)
          g.fillRect(0, 0, w, h / 2)
          write(g, dg, w / 2, h * 0.52, h * 0.66, w * 0.9, sk.ink, 900, 'center', 'num')
          g.fillStyle = rgba(sk.ink, 0.25)
          g.fillRect(0, h / 2 - Math.max(1, h * 0.006), w, Math.max(2, h * 0.012))
        }, { delay: 0.1 + k * s.stagger })
      })
      card(s, digits, pose(s, D.cx, y + ch / 2 + D.room * 0.14, D.W * 0.6, D.room * 0.16, { depth: 0.8 }), (g, w, h) =>
        write(g, `${it.name}${D.unit ? ` · ${D.unit}` : ''}`, w / 2, h / 2, h * 0.46 * sk.titleScale, w * 0.86, sk.face, 800, 'center', sk.font), { face: sk.accent, delay: 0.2 + digits * s.stagger })
      return
    }
    default:
      chartCard(D, (g, w, h) => {
        const rs = items.map((it) => Math.sqrt((it.value ?? 0) / D.max))
        const total = rs.reduce((a, r) => a + r, 0) * 2 + (n - 1) * 0.12
        const unit = Math.min((w * 0.88) / Math.max(0.1, total), h * 0.36)
        let x = (w - total * unit) / 2
        items.forEach((it, k) => {
          const r = rs[k]! * unit
          const f = D.grow(0.3 + k * s.stagger)
          const hot = k === D.hi
          x += r
          g.fillStyle = hot ? sk.accent : rgba(sk.accent2, 0.7)
          g.beginPath(); g.arc(x, h * 0.46, Math.max(0.5, r * f), 0, Math.PI * 2); g.fill()
          if (f > 0.7) {
            write(g, valueText(D, it, D.roll(0.3 + k * s.stagger)), x, h * 0.44, Math.max(6, r * 0.42), r * 1.7, hot ? sk.face : sk.ink, 800, 'center', 'num')
          }
          write(g, it.name, x, h * 0.46 + unit + h * 0.06, h * 0.06, Math.max(r * 2, w * 0.1), sk.ink, 700, 'center', sk.font)
          x += r + unit * 0.12
        })
      })
  }
}
