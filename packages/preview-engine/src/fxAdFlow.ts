/**
 * 依赖接力（蓝阶实验室 flow-01…20）的画法：前 10 款在这里，后 10 款在 fxAdFlow2.ts。
 */
import type { AdPreset } from '@kb/project-schema'
import { clamp, mixColor, rgba } from './motionLib/kit'
import { numParam, strParam } from './motionParams'
import { write } from './fxAdKit'
import { card, pose, shown, stackText, type Scene } from './fxAdScene'
import { dotAt, flowCtx, link, relay, rowXs, stepFace } from './fxAdFlowKit'
import { drawFlowB } from './fxAdFlow2'

export function drawFlow(s: Scene, p: AdPreset): void {
  const F = flowCtx(s, p)
  const { items, n, top, room, cx, W } = F
  const midY = top + room / 2
  switch (p.index) {
    case 0: {
      const { xs, cw } = rowXs(F, n, W, 0.06)
      const ch = Math.min(room * 0.66, cw * 1.05)
      const pts = xs.map((x) => ({ x, y: midY, w: cw, h: ch }))
      pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, cw, ch, { yaw: 0.5 * s.F }), stepFace(F, items[k]!, k), { delay: 0.1 + k * s.stagger }))
      relay(F, pts)
      return
    }
    case 1: {
      const cw = (W / n) * 0.92
      const ch = Math.min(room * 0.38, cw * 0.8)
      const pts = items.map((_, k) => ({ x: cx + (k - (n - 1) / 2) * (W / n), y: top + room - ch / 2 - (k * (room - ch)) / Math.max(1, n - 1), w: cw, h: ch }))
      pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, cw, ch, { yaw: -0.6 }), stepFace(F, items[k]!, k, { size: 0.28 }), { delay: 0.1 + k * s.stagger }))
      relay(F, pts, { vertical: true })
      return
    }
    case 2: {
      const r1 = Math.ceil(n / 2)
      const cols = Math.max(r1, n - r1)
      const { xs, cw } = rowXs(F, cols, W, 0.08)
      const ch = Math.min(room * 0.38, cw * 0.78)
      const pts = items.map((_, k) => {
        const row = k < r1 ? 0 : 1
        const col = row ? cols - 1 - (k - r1) : k
        return { x: xs[col]!, y: top + room * (row ? 0.76 : 0.24), w: cw, h: ch }
      })
      pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, cw, ch, { yaw: 0.4 * s.F, pitch: 0.6 }), stepFace(F, items[k]!, k, { size: 0.28 }), { delay: 0.1 + k * s.stagger }))
      relay(F, pts)
      return
    }
    case 3: {
      const ch = room / (n + (n - 1) * 0.4)
      const cw = Math.min(W * 0.72, ch * 5)
      const pts = items.map((_, k) => ({ x: cx, y: top + ch / 2 + k * ch * 1.4, w: cw, h: ch }))
      pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, cw, ch, { yaw: 0.5 * s.F, depth: 1.4 }), (g, w, h) => {
        if (F.numbered) write(g, String(k + 1).padStart(2, '0'), h * 0.3, h / 2, h * 0.42, h * 0.8, s.sk.accent, 800, 'left', 'num')
        g.save(); g.translate(F.numbered ? h * 1.1 : 0, 0)
        stackText(g, w - (F.numbered ? h * 1.1 : 0), h, s.sk, { title: items[k]!.name, note: items[k]!.note }, { size: 0.4, lines: 1 })
        g.restore()
      }, { delay: 0.1 + k * s.stagger }))
      relay(F, pts, { vertical: true })
      return
    }
    case 4: {
      const rx = W * 0.36
      const ry = room * 0.36
      const cw = Math.min(W * 0.3, (Math.PI * 2 * rx) / (n * 1.6))
      const ch = Math.min(room * 0.3, cw * 0.7)
      const pts = items.map((_, k) => {
        const a = -Math.PI / 2 + (k / n) * Math.PI * 2
        return { x: cx + Math.cos(a) * rx, y: midY + Math.sin(a) * ry, w: cw, h: ch }
      })
      pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, cw, ch, { yaw: (r.x - cx) / rx * 0.8 }), stepFace(F, items[k]!, k, { size: 0.3 }), { delay: 0.1 + k * s.stagger }))
      relay(F, pts, { loop: true, bend: 0.18 })
      return
    }
    case 5: {
      const center = strParam(s.v, 'center', 'AI 应用')
      const ccw = Math.min(W * 0.3, room * 0.8)
      const cch = Math.min(room * 0.34, ccw * 0.6)
      const rx = W * 0.38
      const ry = room * 0.36
      const cw = Math.min(W * 0.24, rx * 0.8)
      const ch = Math.min(room * 0.24, cw * 0.55)
      items.forEach((it, k) => {
        const a = Math.PI + (k / n) * Math.PI * 2 + (n === 4 ? Math.PI / 4 : 0)
        const x = cx + Math.cos(a) * rx
        const y = midY + Math.sin(a) * ry
        card(s, k + 1, pose(s, x, y, cw, ch, { yaw: (x - cx) / rx * 0.7 }), stepFace(F, it, k, { size: 0.34 }), { delay: 0.1 + k * s.stagger })
        const tx = cx + (x - cx) * 0.28
        const ty = midY + (y - midY) * 0.36
        link(s, x - (x - cx) * 0.18, y - (y - midY) * 0.18, tx, ty, 0.3 + k * s.stagger, { dot: dotAt(s, k / n) })
      })
      card(s, 0, pose(s, cx, midY, ccw, cch, { depth: 2 }), (g, w, h) => write(g, center, w / 2, h / 2, h * 0.36 * s.sk.titleScale, w * 0.86, s.sk.face, 800, 'center', s.sk.font),
        { face: s.sk.accent, delay: 0.3 + n * s.stagger, lit: 0.4 })
      return
    }
    case 6: {
      const source = strParam(s.v, 'source', '基础模型')
      const sw = W * 0.3
      const sh = Math.min(room * 0.4, sw * 0.6)
      const sx = cx - W * 0.33
      const ch = Math.min(room / (n + (n - 1) * 0.25), W * 0.14)
      const cw = W * 0.46
      card(s, 0, pose(s, sx, midY, sw, sh, { depth: 2, yaw: 0.7 }), (g, w, h) => write(g, source, w / 2, h / 2, h * 0.32 * s.sk.titleScale, w * 0.86, s.sk.face, 800, 'center', s.sk.font),
        { face: s.sk.accent, delay: 0.05 })
      items.forEach((it, k) => {
        const y = top + ch / 2 + k * ch * 1.25
        const x = cx + W * 0.25
        card(s, k + 1, pose(s, x, y, cw, ch, { yaw: -0.6, depth: 1.2 }), (g, w, h) => {
          stackText(g, w, h, s.sk, { title: it.name, note: it.note }, { size: 0.42, lines: 1 })
        }, { delay: 0.3 + k * s.stagger })
        link(s, sx + sw * 0.5, midY, x - cw * 0.5, y, 0.35 + k * s.stagger, { dot: dotAt(s, k / n), bend: 0 })
      })
      return
    }
    case 7: {
      const lineY = midY
      const { xs, cw } = rowXs(F, n, W * 0.96, 0.03)
      const ch = Math.min(room * 0.36, cw * 0.8)
      const a = shown(s, 0)
      const c = s.c
      c.save()
      c.globalAlpha *= a
      c.strokeStyle = rgba(s.sk.accent, 0.6)
      c.lineWidth = Math.max(2, s.S * 0.005)
      const grow = clamp((s.T - 0.05) / 0.8)
      c.beginPath(); c.moveTo(cx - W * 0.49, lineY); c.lineTo(cx - W * 0.49 + W * 0.98 * grow, lineY); c.stroke()
      const dx = cx - W * 0.49 + W * 0.98 * dotAt(s)
      if (grow >= 1) {
        c.fillStyle = s.sk.accent2
        c.beginPath(); c.arc(dx, lineY, s.S * 0.01, 0, Math.PI * 2); c.fill()
      }
      c.restore()
      items.forEach((it, k) => {
        const up = k % 2 === 0
        const y = lineY + (up ? -1 : 1) * (ch * 0.5 + room * 0.06)
        const ka = shown(s, 0.2 + k * s.stagger)
        c.save()
        c.globalAlpha *= ka
        c.fillStyle = s.sk.accent
        c.beginPath(); c.arc(xs[k]!, lineY, s.S * 0.008, 0, Math.PI * 2); c.fill()
        c.strokeStyle = rgba(s.sk.accent, 0.6)
        c.lineWidth = Math.max(1, s.S * 0.0025)
        c.beginPath(); c.moveTo(xs[k]!, lineY); c.lineTo(xs[k]!, y + (up ? ch / 2 : -ch / 2)); c.stroke()
        c.restore()
        card(s, k, pose(s, xs[k]!, y, cw, ch, { pitch: up ? 1 : -1, yaw: 0.3 * s.F }), (g, w, h) => {
          write(g, it.name, w / 2, h * (it.note ? 0.36 : 0.5), h * 0.3 * s.sk.titleScale, w * 0.86, s.sk.accent, 800, 'center', 'num')
          if (it.note) write(g, it.note, w / 2, h * 0.7, h * 0.16, w * 0.86, s.sk.ink, 650, 'center', s.sk.font)
        }, { delay: 0.2 + k * s.stagger })
      })
      return
    }
    case 8: {
      const beltSec = Math.max(0.2, numParam(s.v, 'beltSec', 1.6))
      const slots = Math.min(n, 5)
      const spacing = W / slots
      const cw = spacing * 0.82
      const ch = Math.min(room * 0.6, cw * 0.95)
      const beltY = top + room * 0.86
      card(s, 0, pose(s, cx, beltY, W * 1.02, room * 0.1, { pitch: 1.8, depth: 3, yaw: 0 }), (g, w, h) => {
        const off = dotAt(s) * (w / 12)
        g.strokeStyle = rgba(s.sk.accent, 0.5)
        g.lineWidth = h * 0.12
        for (let x = -w / 12 + off; x < w; x += w / 12) {
          g.beginPath(); g.moveTo(x, h * 0.25); g.lineTo(x + h * 0.25, h * 0.5); g.lineTo(x, h * 0.75); g.stroke()
        }
      }, { face: mixColor(s.sk.face, s.sk.accent2, 0.35), delay: 0, still: true })
      const shift = (s.t / beltSec) % n
      for (let k = 0; k < n; k += 1) {
        const pos = (k + shift) % n
        const x = cx - W / 2 + spacing * (pos - 0.5)
        const edge = clamp(Math.min(pos, n - pos) * 1.5) * clamp((W / 2 + spacing * 0.3 - (x - cx)) / (spacing * 0.5))
        if (edge <= 0.01) continue
        card(s, k + 1, pose(s, x, beltY - room * 0.06 - ch / 2, cw, ch, { yaw: 0.3 * s.F }), stepFace(F, items[k]!, k, { size: 0.26 }), { delay: 0.1 + k * s.stagger, alpha: edge })
      }
      return
    }
    default:
      if (p.index === 9) {
        const cw = (W / n) * 0.86
        const ch = Math.min(room * 0.5, cw * 0.9)
        const pts = items.map((_, k) => ({ x: cx + (k - (n - 1) / 2) * (W / n), y: top + room * (k % 2 ? 0.36 : 0.64), w: cw, h: ch }))
        pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, cw, ch, { pitch: 1, depth: 2.4, yaw: 0.3 * s.F }), (g, w, h) => {
          if (F.numbered) write(g, String(k + 1), w / 2, h * 0.3, h * 0.36, w * 0.5, s.sk.accent, 900, 'center', 'num')
          stackText(g, w, h, s.sk, { title: items[k]!.name, note: items[k]!.note }, { align: 'center', top: F.numbered ? h * 0.42 : 0, size: 0.3, lines: 1 })
        }, { delay: 0.1 + k * s.stagger, face: k % 2 ? mixColor(s.sk.face, s.sk.accent2, 0.2) : s.sk.face }))
        relay(F, pts)
        return
      }
      drawFlowB(F, p.index)
  }
}
