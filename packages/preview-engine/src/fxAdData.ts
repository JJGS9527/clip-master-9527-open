/**
 * 立体数据（蓝阶实验室 data-01…20）的画法：01–05 在这里，06–10 / 11–15 / 16–20 在 fxAdData2/3/4.ts。
 */
import type { AdPreset } from '@kb/project-schema'
import { clamp, mixColor, rgba } from './motionLib/kit'
import { write } from './fxAdKit'
import { card, pose, shown, type Scene } from './fxAdScene'
import { chartCard, dataCtx, sourceLine, valueText } from './fxAdDataKit'
import { drawData2 } from './fxAdData2'
import { drawData3 } from './fxAdData3'
import { drawData4 } from './fxAdData4'

export function drawData(s: Scene, p: AdPreset): void {
  const D = dataCtx(s, p)
  const { items, n, sk } = { ...D, sk: s.sk }
  const i = p.index
  if (i >= 15) return drawData4(D, i)
  if (i >= 10) return drawData3(D, i)
  if (i >= 5) return drawData2(D, i)
  switch (i) {
    case 0: {
      const it = items[0]!
      const W = D.W * 0.9
      const H = Math.min(D.room * 0.9, W * 0.52)
      card(s, 1, pose(s, D.cx + s.F * W * 0.05, D.top + D.room / 2 + H * 0.1, W * 0.94, H * 0.9, { z: -W * 0.05 }), undefined, { face: mixColor(sk.face, sk.accent2, 0.4), delay: 0 })
      card(s, 0, pose(s, D.cx, D.top + D.room / 2, W, H), (g, w, h) => {
        write(g, valueText(D, it, D.roll()), w * 0.08, h * 0.42, h * 0.4 * sk.titleScale, w * 0.84, sk.accent, 900, 'left', 'num')
        g.fillStyle = sk.accent
        g.fillRect(w * 0.08, h * 0.66, w * 0.3 * D.grow(), Math.max(2, h * 0.018))
        write(g, it.name, w * 0.08, h * 0.78, h * 0.12, w * 0.84, sk.ink, 750, 'left', sk.font)
        sourceLine(g, D, w, h, Math.max(8, h * 0.05))
      }, { delay: 0.05 })
      return
    }
    case 1: {
      const baseH = D.room * 0.12
      const baseY = D.bottom - baseH * 0.6
      card(s, 0, pose(s, D.cx, baseY, D.W, baseH, { pitch: 1.2, depth: 3, yaw: 0.3 * s.F }), (g, w, h) => sourceLine(g, D, w, h, h * 0.22), { face: mixColor(sk.face, sk.accent2, 0.3), delay: 0 })
      const gap = D.W * 0.05
      const bw = (D.W * 0.9 - gap * (n - 1)) / n
      const tall = D.room * 0.74
      items.forEach((it, k) => {
        const g0 = D.grow(0.3 + k * s.stagger)
        const bh = Math.max(2, tall * ((it.value ?? 0) / D.max) * g0)
        const x = D.cx - D.W * 0.45 + bw / 2 + k * (bw + gap)
        const y = baseY - baseH * 0.5 - bh / 2
        const hot = k === D.hi
        card(s, k + 1, pose(s, x, y, bw, bh, { depth: (6.5 * bw) / Math.max(1, Math.min(bw, bh)), yaw: 0.3 * s.F }), undefined,
          { face: hot ? sk.accent : mixColor(sk.face, sk.accent2, 0.55), edge: hot ? sk.accent : sk.accent2, delay: 0.3 + k * s.stagger, still: true })
        const a = shown(s, 0.3 + k * s.stagger)
        const c = s.c
        c.save()
        c.globalAlpha *= a
        write(c, valueText(D, it, D.roll(0.3 + k * s.stagger)), x, y - bh / 2 - D.room * 0.05, Math.min(bw * 0.34, D.room * 0.07), bw * 1.2, hot ? sk.accent : sk.ink, 800, 'center', 'num')
        write(c, it.name, x, baseY, Math.min(baseH * 0.4, bw * 0.26), bw * 1.05, sk.ink, 700, 'center', sk.font)
        c.restore()
      })
      return
    }
    case 2:
      chartCard(D, (g, w, h) => {
        const rowH = (h * 0.82) / n
        items.forEach((it, k) => {
          const y = h * 0.08 + rowH * (k + 0.5)
          const hot = k === D.hi
          const g0 = D.grow(0.3 + k * s.stagger)
          write(g, it.name, w * 0.05, y, rowH * 0.34, w * 0.22, sk.ink, 750, 'left', sk.font)
          g.fillStyle = rgba(sk.accent2, 0.25)
          g.fillRect(w * 0.29, y - rowH * 0.2, w * 0.52, rowH * 0.4)
          g.fillStyle = hot ? sk.accent : mixColor(sk.accent2, sk.accent, 0.35)
          g.fillRect(w * 0.29, y - rowH * 0.2, w * 0.52 * ((it.value ?? 0) / D.max) * g0, rowH * 0.4)
          write(g, valueText(D, it, D.roll(0.3 + k * s.stagger)), w * 0.95, y, rowH * 0.34, w * 0.13, hot ? sk.accent : sk.ink, 800, 'right', 'num')
        })
      })
      return
    case 3:
      chartCard(D, (g, w, h) => {
        const it = items[0]!
        const r = Math.min(h * 0.34, w * 0.2)
        const ox = w * 0.08 + r
        const oy = h * 0.48
        const f = clamp((it.value ?? 0) / 100) * D.grow()
        g.lineCap = 'round'
        g.lineWidth = r * 0.22
        g.strokeStyle = rgba(sk.accent2, 0.3)
        g.beginPath(); g.arc(ox, oy, r, 0, Math.PI * 2); g.stroke()
        g.strokeStyle = sk.accent
        g.beginPath(); g.arc(ox, oy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); g.stroke()
        write(g, valueText(D, it, D.roll()), ox, oy, r * 0.5, r * 1.5, sk.ink, 900, 'center', 'num')
        write(g, it.name, ox + r * 1.4, oy, h * 0.14 * sk.titleScale, w - ox - r * 1.6, sk.ink, 800, 'left', sk.font)
      }, { h: 0.86 })
      return
    default:
      chartCard(D, (g, w, h) => {
        const x0 = w * 0.08
        const x1 = w * 0.92
        const y0 = h * 0.14
        const y1 = h * 0.76
        g.strokeStyle = rgba(sk.accent, 0.15)
        g.lineWidth = Math.max(1, h * 0.004)
        for (let q = 0; q <= 4; q += 1) {
          g.beginPath(); g.moveTo(x0, y0 + ((y1 - y0) * q) / 4); g.lineTo(x1, y0 + ((y1 - y0) * q) / 4); g.stroke()
        }
        const pts = items.map((it, k) => [x0 + ((x1 - x0) * k) / Math.max(1, n - 1), y1 - (y1 - y0) * ((it.value ?? 0) / D.max)] as const)
        const prog = D.grow() * (n - 1)
        g.strokeStyle = sk.accent
        g.lineWidth = Math.max(2, h * 0.014)
        g.lineJoin = 'round'
        g.beginPath()
        g.moveTo(pts[0]![0], pts[0]![1])
        for (let k = 1; k < n; k += 1) {
          const f = clamp(prog - (k - 1))
          if (f <= 0) break
          g.lineTo(pts[k - 1]![0] + (pts[k]![0] - pts[k - 1]![0]) * f, pts[k - 1]![1] + (pts[k]![1] - pts[k - 1]![1]) * f)
        }
        g.stroke()
        items.forEach((it, k) => {
          if (k > prog + 0.01) return
          const hot = k === D.hi
          g.fillStyle = hot ? sk.accent : sk.face
          g.strokeStyle = sk.accent
          g.lineWidth = Math.max(1.5, h * 0.008)
          g.beginPath(); g.arc(pts[k]![0], pts[k]![1], h * (hot ? 0.022 : 0.015), 0, Math.PI * 2); g.fill(); g.stroke()
          if (hot || k === n - 1) write(g, valueText(D, it, D.roll()), pts[k]![0], pts[k]![1] - h * 0.07, h * 0.08, w * 0.2, sk.accent, 800, 'center', 'num')
          write(g, it.name, pts[k]![0], h * 0.84, h * 0.055, (x1 - x0) / n, sk.sub, 650, 'center', sk.font)
        })
      })
  }
}
