/**
 * 立体标题卡 title-11…20 的画法（前 10 款见 fxAdTitle.ts）。
 */
import { clamp, E, mixColor, rgba } from './motionLib/kit'
import { boolParam, numParam, strParam } from './motionParams'
import { fmtValue, polygon, write } from './fxAdKit'
import { glyph } from './fxAdGlyphs'
import { card, entry, gridFace, pose, shown, stackText, type Copy, type Scene } from './fxAdScene'

type Frame = { cx: number; cy: number; W: number; H: number }

export function drawTitleB(s: Scene, i: number, cp: Copy, f: Frame): void {
  const { box: b, sk } = s
  const { cx, cy, W, H } = f
  const F = s.F
  switch (i) {
    case 10: {
      const cw = Math.min(H * 1.1, W * 0.34)
      const ch = Math.min(b.h * 0.9, cw * 1.3)
      const x0 = cx - W / 2
      const raw = strParam(s.v, 'big', '5')
      const k = boolParam(s.v, 'countUp', true) ? E.out3(clamp((s.T - 0.15) / 1.1)) : 1
      card(s, 0, pose(s, x0 + cw / 2, cy, cw, ch, { depth: 2.4 }), (g, w, h) => {
        write(g, fmtValue(raw, k), w / 2, h * 0.48, h * 0.62, w * 0.9, sk.accent, 900, 'center', 'num')
        g.fillStyle = sk.accent2
        g.fillRect(w * 0.25, h * 0.82, w * 0.5, h * 0.03)
      })
      const tw = W - cw - W * 0.05
      card(s, 1, pose(s, x0 + cw + W * 0.05 + tw / 2, cy, tw, H * 0.78), (g, w, h) => stackText(g, w, h, sk, cp, { size: 0.3, bar: true }))
      return
    }
    case 11: {
      const side = Math.min(H * 1.05, W * 0.34)
      const x0 = cx - W / 2
      card(s, 0, pose(s, x0 + side / 2, cy, side, side, { pitch: 2.2, depth: 1.6 }), (g, w, h) => {
        glyph(g, strParam(s.v, 'glyph', 'gpu'), w * 0.1, h * 0.1, w * 0.8, h * 0.8, s.t, sk)
      }, { face: mixColor(sk.face, sk.accent2, 0.22) })
      const tw = W - side - W * 0.05
      card(s, 1, pose(s, x0 + side + W * 0.05 + tw / 2, cy, tw, H * 0.86), (g, w, h) => stackText(g, w, h, sk, cp, { size: 0.3 }))
      return
    }
    case 12:
      card(s, 0, pose(s, cx, cy, W, H * 1.18), (g, w, h) => {
        g.fillStyle = sk.accent
        g.fillRect(0, 0, w, h * 0.36)
        write(g, cp.kicker ?? '', w * 0.08, h * 0.18, h * 0.16, w * 0.84, sk.face, 800, 'left', sk.font)
        stackText(g, w, h, sk, { title: cp.title, note: cp.note }, { size: 0.3, top: h * 0.36 })
      })
      return
    case 13: {
      const bw = b.w * 0.98
      const bh = Math.min(b.h * 0.32, bw * 0.22)
      card(s, 0, pose(s, cx, cy, bw, bh, { yaw: F * 1.3 }), (g, w, h) => {
        const block = Math.min(h * 1.5, w * 0.24)
        g.fillStyle = sk.accent
        g.fillRect(0, 0, block, h)
        write(g, cp.kicker ?? '', block / 2, h / 2, h * 0.32, block * 0.84, sk.face, 800, 'center', sk.font)
        write(g, cp.title ?? '', block + w * 0.04, h / 2, h * 0.42 * sk.titleScale, w - block - w * 0.14, sk.ink, 800, 'left', sk.font)
        for (let k = 0; k < 3; k += 1) {
          const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(s.t * 5 - k))
          g.strokeStyle = rgba(sk.accent, a)
          g.lineWidth = h * 0.06
          g.beginPath()
          const x = w * 0.9 + k * h * 0.2
          g.moveTo(x - h * 0.1, h * 0.32); g.lineTo(x, h * 0.5); g.lineTo(x - h * 0.1, h * 0.68)
          g.stroke()
        }
      })
      return
    }
    case 14: {
      const th = b.h * 0.94
      const tw = Math.min(th * 0.5, b.w * 0.42)
      card(s, 0, pose(s, cx - F * tw * 0.62, cy + th * 0.03, tw * 0.22, th * 0.86, { depth: 1.2 }), undefined, { face: sk.accent })
      card(s, 1, pose(s, cx, cy, tw, th), (g, w, h) => {
        const chars = Array.from(cp.title ?? '').slice(0, 6)
        const size = Math.min(w * 0.46, (h * 0.66) / Math.max(1, chars.length)) * sk.titleScale
        chars.forEach((ch, k) => write(g, ch, w / 2, h * 0.08 + size * (0.62 + k * 1.05), size, w * 0.8, sk.ink, 900, 'center', sk.font))
        g.fillStyle = sk.accent
        g.fillRect(w * 0.3, h * 0.79, w * 0.4, h * 0.008)
        stackText(g, w, h, sk, { note: cp.note }, { align: 'center', top: h * 0.8, bottom: h * 0.97, size: 0.4 })
      })
      return
    }
    case 15: {
      const cw = W * 0.78
      const chh = H * 0.82
      const x = cx - F * (b.w - cw) * 0.32
      const ok = card(s, 0, pose(s, x, cy, cw, chh), (g, w, h) => stackText(g, w, h, sk, cp, { bar: true, size: 0.3 }))
      const a = shown(s, 0.35)
      if (!ok || a <= 0.01) return
      const px = numParam(s.v, 'pointX', 0.5) * s.w
      const py = numParam(s.v, 'pointY', 0.42) * s.h
      const sx = x + (px > x ? cw / 2 : -cw / 2) * 0.96
      const k = E.out3(clamp((s.T - 0.35) / 0.6))
      const ex = sx + (px - sx) * k
      const ey = cy + (py - cy) * k
      const c = s.c
      c.save()
      c.globalAlpha *= a
      c.strokeStyle = sk.accent
      c.lineWidth = Math.max(1.5, s.S * 0.004)
      c.setLineDash([s.S * 0.012, s.S * 0.008])
      c.beginPath(); c.moveTo(sx, cy); c.lineTo(ex, ey); c.stroke()
      c.setLineDash([])
      const r = s.S * 0.012
      c.fillStyle = sk.accent
      c.beginPath(); c.arc(ex, ey, r, 0, Math.PI * 2); c.fill()
      const ring = (s.t * 0.8) % 1
      c.strokeStyle = rgba(sk.accent, 1 - ring)
      c.beginPath(); c.arc(ex, ey, r * (1.4 + ring * 2.6), 0, Math.PI * 2); c.stroke()
      c.restore()
      return
    }
    case 16:
      card(s, 0, pose(s, cx, cy, W, H * 1.12), (g, w, h) => {
        gridFace(g, w, h, sk.accent, numParam(s.v, 'cells', 9), 0.22)
        g.strokeStyle = sk.accent
        g.lineWidth = Math.max(1, h * 0.012)
        const m = h * 0.08
        const l = h * 0.12
        for (const [x, y, dx, dy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]] as const) {
          g.beginPath(); g.moveTo(x, y + dy * l); g.lineTo(x, y); g.lineTo(x + dx * l, y); g.stroke()
        }
        for (let k = 0; k <= 20; k += 1) {
          g.fillStyle = rgba(sk.accent, 0.55)
          g.fillRect(w * 0.15 + (w * 0.7 * k) / 20, m * 0.5, Math.max(1, w * 0.002), k % 5 ? h * 0.025 : h * 0.05)
        }
        stackText(g, w, h, sk, cp, { size: 0.28, pad: w * 0.12 })
      })
      return
    case 17:
      card(s, 0, pose(s, cx, cy, W, H * 1.1), (g, w, h) => {
        stackText(g, w, h, sk, cp, { size: 0.3, bar: true })
        const period = Math.max(0.3, numParam(s.v, 'scanSec', 2.4))
        const k = ((s.t / period) % 1) * 1.6 - 0.3
        const x = k * w
        const grad = g.createLinearGradient(x - w * 0.18, 0, x + w * 0.18, 0)
        grad.addColorStop(0, rgba(sk.accent2, 0))
        grad.addColorStop(0.5, rgba(sk.accent2, 0.45))
        grad.addColorStop(1, rgba(sk.accent2, 0))
        g.fillStyle = grad
        polygon(g, [[x - w * 0.12, 0], [x + w * 0.2, 0], [x + w * 0.12, h], [x - w * 0.2, h]])
        g.fill()
        g.fillStyle = sk.accent
        g.beginPath(); g.arc(w * 0.92, h * 0.16, h * 0.035 * (0.7 + 0.3 * Math.sin(s.t * 6)), 0, Math.PI * 2); g.fill()
      })
      return
    case 18: {
      const n = Math.round(clamp(numParam(s.v, 'cubes', 3), 0, 4))
      const spots: Array<[number, number, number]> = [[-0.52, -0.62, 0.22], [0.5, -0.55, 0.16], [0.56, 0.62, 0.19], [-0.5, 0.66, 0.14]]
      for (let k = 0; k < n; k += 1) {
        const [dx, dy, sz] = spots[k]!
        const side = H * sz * 1.4
        const bob = Math.sin(s.t * 1.7 + k * 1.3) * H * 0.05 * s.sway
        card(s, k + 1, pose(s, cx + dx * W, cy + dy * H + bob, side, side, { depth: 4, yaw: k % 2 ? 1 : -1, roll: 0.3 * (k % 2 ? 1 : -1) }), undefined,
          { face: k % 2 ? sk.accent2 : sk.accent, still: true })
      }
      card(s, 0, pose(s, cx, cy + Math.sin(s.t * 1.1) * H * 0.04 * s.sway, W * 0.86, H, { depth: 3.4 }), (g, w, h) => stackText(g, w, h, sk, cp, { size: 0.32, align: 'center' }), { lit: 0.3 })
      return
    }
    default: {
      const total = Math.round(clamp(numParam(s.v, 'layerCount', 5), 3, 6))
      const no = Math.round(clamp(numParam(s.v, 'layerNo', 3), 1, total))
      card(s, 0, pose(s, cx, cy, W, H * 1.15), (g, w, h) => {
        const r = Math.min(h * 0.3, w * 0.13)
        const ox = w * 0.06 + r
        const oy = h * 0.44
        const hex = Array.from({ length: 6 }, (_, k) => {
          const a = (Math.PI / 3) * k + Math.PI / 6
          return [ox + Math.cos(a) * r, oy + Math.sin(a) * r] as const
        })
        polygon(g, hex)
        g.fillStyle = sk.accent
        g.fill()
        write(g, `L${no}`, ox, oy, r * 0.8, r * 1.5, sk.face, 900, 'center', 'num')
        g.save(); g.translate(ox + r * 1.15, 0)
        stackText(g, w - ox - r * 1.15, h * 0.86, sk, cp, { size: 0.28, pad: w * 0.04 })
        g.restore()
        const gap = w * 0.012
        const sw = (w * 0.88 - gap * (total - 1)) / total
        const lit = entry(s, 0.4)
        for (let k = 0; k < total; k += 1) {
          const on = k === no - 1
          g.fillStyle = on ? mixColor(sk.accent2, sk.accent, lit * (0.6 + 0.4 * Math.sin(s.t * 4))) : rgba(sk.accent2, 0.35)
          g.fillRect(w * 0.06 + k * (sw + gap), h * 0.86, sw, h * 0.05)
        }
      })
    }
  }
}
