/**
 * 立体数据 data-06…10：双数对照、排行台阶、占比方块、仪表盘、指标四宫格。
 */
import { clamp, E, mixColor, rgba } from './motionLib/kit'
import { write } from './fxAdKit'
import { card, pose, shown } from './fxAdScene'
import { chartCard, sourceLine, sourceScreen, valueText, type DataCtx } from './fxAdDataKit'

export function drawData2(D: DataCtx, i: number): void {
  const { s, items, n } = D
  const sk = s.sk
  const midY = D.top + D.room / 2
  switch (i) {
    case 5: {
      const cw = D.W * 0.4
      const ch = Math.min(D.room * 0.84, cw * 0.86)
      items.slice(0, 2).forEach((it, k) => {
        const hot = k === D.hi
        card(s, k, pose(s, D.cx + (k ? 1 : -1) * D.W * 0.28, midY, cw, ch, { yaw: k ? -0.8 : 0.8 }), (g, w, h) => {
          write(g, valueText(D, it, D.roll(0.3 + k * s.stagger)), w / 2, h * 0.42, h * 0.3 * sk.titleScale, w * 0.86, hot ? sk.accent : sk.ink, 900, 'center', 'num')
          write(g, it.name, w / 2, h * 0.72, h * 0.12, w * 0.8, sk.sub, 750, 'center', sk.font)
          if (k === 1) sourceLine(g, D, w, h, Math.max(8, h * 0.05))
        }, { delay: 0.1 + k * s.stagger, lit: hot ? 0.4 : 0 })
      })
      const a = items[0]!.value ?? 0
      const b = items[1]?.value ?? 0
      if (a > 0 && b > 0) {
        const ratio = b >= a ? b / a : a / b
        card(s, 2, pose(s, D.cx, midY, D.W * 0.13, D.W * 0.08, { depth: 2, yaw: 0 }), (g, w, h) =>
          write(g, `×${ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(1)}`, w / 2, h / 2, h * 0.5, w * 0.86, sk.face, 900, 'center', 'num'),
          { face: sk.accent, delay: 0.2 + 2 * s.stagger })
      }
      return
    }
    case 6: {
      sourceScreen(D)
      const gap = D.W * 0.012
      const bw = (D.W * 0.9 - gap * (n - 1)) / n
      const tall = D.room * 0.72
      const order = items.map((it, k) => ({ it, k })).sort((p, q) => (q.it.value ?? 0) - (p.it.value ?? 0))
      const rank = new Map(order.map((o, r) => [o.k, r]))
      items.forEach((it, k) => {
        const g0 = D.grow(0.25 + k * s.stagger)
        const bh = Math.max(4, tall * (0.25 + 0.75 * ((it.value ?? 0) / D.max)) * g0)
        const x = D.cx - D.W * 0.45 + bw / 2 + k * (bw + gap)
        const y = D.bottom - bh / 2 - D.room * 0.02
        const hot = k === D.hi
        card(s, k, pose(s, x, y, bw, bh, { depth: (4 * bw) / Math.max(1, Math.min(bw, bh)), yaw: 0.25 * s.F }), (g, w, h) => {
          const r = (rank.get(k) ?? 0) + 1
          write(g, String(r), w / 2, Math.min(h * 0.22, w * 0.3), Math.min(w * 0.36, h * 0.3), w * 0.6, hot ? sk.face : sk.accent, 900, 'center', 'num')
          if (h > w * 0.55) write(g, it.name, w / 2, Math.min(h * 0.55, w * 0.75), Math.min(w * 0.16, h * 0.16), w * 0.86, hot ? sk.face : sk.ink, 750, 'center', sk.font)
        }, { face: hot ? sk.accent : mixColor(sk.face, sk.accent2, 0.2 + 0.1 * k), delay: 0.25 + k * s.stagger, still: true })
        const a = shown(s, 0.3 + k * s.stagger)
        const c = s.c
        c.save()
        c.globalAlpha *= a
        write(c, valueText(D, it, D.roll(0.25 + k * s.stagger)), x, y - bh / 2 - D.room * 0.05, Math.min(bw * 0.26, D.room * 0.07), bw, hot ? sk.accent : sk.ink, 800, 'center', 'num')
        c.restore()
      })
      return
    }
    case 7:
      chartCard(D, (g, w, h) => {
        const it = items[0]!
        const side = Math.min(h * 0.78, w * 0.46)
        const cell = side / 10
        const x0 = w * 0.06
        const y0 = (h - side) / 2 - h * 0.02
        const fill = Math.round(clamp((it.value ?? 0) / 100) * 100 * D.grow())
        for (let q = 0; q < 100; q += 1) {
          const r = 9 - Math.floor(q / 10)
          const col = q % 10
          g.fillStyle = q < fill ? sk.accent : rgba(sk.accent2, 0.28)
          g.fillRect(x0 + col * cell + cell * 0.08, y0 + r * cell + cell * 0.08, cell * 0.84, cell * 0.84)
        }
        const tx = x0 + side + w * 0.05
        write(g, valueText(D, it, D.roll()), tx, h * 0.42, h * 0.24 * sk.titleScale, w - tx - w * 0.05, sk.accent, 900, 'left', 'num')
        write(g, it.name, tx, h * 0.62, h * 0.1, w - tx - w * 0.05, sk.ink, 750, 'left', sk.font)
      }, { h: 0.9 })
      return
    case 8:
      chartCard(D, (g, w, h) => {
        const it = items[0]!
        const r = Math.min(h * 0.5, w * 0.36)
        const ox = w / 2
        const oy = h * 0.66
        const f = clamp((it.value ?? 0) / 100)
        const k = E.outBack(D.grow())
        g.lineWidth = r * 0.16
        g.strokeStyle = rgba(sk.accent2, 0.3)
        g.beginPath(); g.arc(ox, oy, r, Math.PI, Math.PI * 2); g.stroke()
        g.strokeStyle = sk.accent
        g.beginPath(); g.arc(ox, oy, r, Math.PI, Math.PI + Math.PI * f * clamp(k)); g.stroke()
        g.lineWidth = Math.max(1, r * 0.02)
        g.strokeStyle = rgba(sk.ink, 0.4)
        for (let q = 0; q <= 10; q += 1) {
          const a = Math.PI + (Math.PI * q) / 10
          g.beginPath(); g.moveTo(ox + Math.cos(a) * r * 0.72, oy + Math.sin(a) * r * 0.72); g.lineTo(ox + Math.cos(a) * r * 0.8, oy + Math.sin(a) * r * 0.8); g.stroke()
        }
        const na = Math.PI + Math.PI * f * k
        g.strokeStyle = sk.ink
        g.lineWidth = Math.max(2, r * 0.035)
        g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + Math.cos(na) * r * 0.66, oy + Math.sin(na) * r * 0.66); g.stroke()
        g.fillStyle = sk.ink
        g.beginPath(); g.arc(ox, oy, r * 0.06, 0, Math.PI * 2); g.fill()
        write(g, valueText(D, it, D.roll()), ox, oy - r * 0.3, r * 0.26, r, sk.accent, 900, 'center', 'num')
        write(g, it.name, ox, oy + r * 0.2, r * 0.13, r * 1.4, sk.ink, 750, 'center', sk.font)
      }, { h: 0.92 })
      return
    default: {
      sourceScreen(D)
      const cols = n === 4 ? 2 : n
      const rows = n === 4 ? 2 : 1
      const gap = D.W * 0.03
      const cw = (D.W * 0.94 - gap * (cols - 1)) / cols
      const ch = Math.min((D.room * 0.94 - gap * (rows - 1)) / rows, cw * 0.62)
      items.forEach((it, k) => {
        const col = k % cols
        const row = Math.floor(k / cols)
        const x = D.cx - D.W * 0.47 + cw / 2 + col * (cw + gap)
        const y = midY + (row - (rows - 1) / 2) * (ch + gap)
        const hot = k === D.hi
        card(s, k, pose(s, x, y, cw, ch, { yaw: x < D.cx ? 0.6 : -0.6, depth: 1.4 }), (g, w, h) => {
          g.fillStyle = hot ? sk.accent : rgba(sk.accent2, 0.6)
          g.fillRect(0, 0, w * 0.025, h)
          write(g, valueText(D, it, D.roll(0.3 + k * s.stagger)), w * 0.1, h * 0.42, h * 0.32 * sk.titleScale, w * 0.82, hot ? sk.accent : sk.ink, 900, 'left', 'num')
          write(g, it.name, w * 0.1, h * 0.74, h * 0.14, w * 0.82, sk.sub, 750, 'left', sk.font)
        }, { delay: 0.1 + k * s.stagger, lit: hot ? 0.3 : 0 })
      })
    }
  }
}
