/**
 * 立体标题卡（蓝阶实验室 title-01…20）的画法。前 10 款在这里，后 10 款在 fxAdTitle2.ts。
 */
import type { AdPreset } from '@kb/project-schema'
import { fam, mixColor, rgba } from './motionLib/kit'
import { strParam } from './motionParams'
import { write } from './fxAdKit'
import { card, gridFace, itemsOf, pose, stackText, type Scene } from './fxAdScene'
import { titleCopy } from './fxAdTitleCopy'
import { drawTitleB } from './fxAdTitle2'

export function drawTitle(s: Scene, p: AdPreset): void {
  const { box: b, sk } = s
  const i = p.index
  const cp = titleCopy(s.v, i)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const W = Math.min(b.w * 0.92, b.h * 1.9)
  const H = Math.min(b.h * 0.62, W * 0.5)
  const F = s.F
  switch (i) {
    case 0:
      card(s, 0, pose(s, cx - F * W * 0.05, cy + H * 0.17, W * 0.9, H * 0.9, { z: -W * 0.06 }),
        (g, w, h) => gridFace(g, w, h, sk.accent, 7, 0.2), { face: mixColor(sk.face, sk.accent2, 0.4) })
      card(s, 1, pose(s, cx, cy, W, H), (g, w, h) => stackText(g, w, h, sk, cp, { bar: true }))
      return
    case 1:
      card(s, 0, pose(s, cx, cy - H * 0.14, W, H * 0.86, { yaw: -F }), (g, w, h) => stackText(g, w, h, sk, { kicker: cp.kicker, title: cp.title }, { size: 0.36 }))
      if (cp.note) card(s, 1, pose(s, cx + F * W * 0.12, cy + H * 0.52, W * 0.8, H * 0.38, { yaw: -F, z: W * 0.05 }), (g, w, h) => {
        g.fillStyle = sk.face
        g.fillRect(w * 0.05, h * 0.32, h * 0.36, h * 0.36)
        write(g, cp.note!, w * 0.05 + h * 0.6, h / 2, h * 0.4, w * 0.92 - h * 0.6, sk.face, 650, 'left', sk.font)
      }, { face: sk.accent, edge: sk.ink })
      return
    case 2:
      card(s, 0, pose(s, cx, cy + H * 0.6, W * 0.78, H * 0.2, { pitch: 1.4, yaw: F * 0.35, depth: 2.6 }), (g, w, h) => {
        for (let k = 0; k < 6; k += 1) {
          g.fillStyle = rgba(sk.accent, 0.12 + (k % 2) * 0.1)
          g.fillRect((w / 6) * k, 0, w / 6, h)
        }
      }, { face: mixColor(sk.face, sk.accent2, 0.3) })
      card(s, 1, pose(s, cx, cy - H * 0.08, W, H * 1.08, { pitch: 3.1, yaw: F * 0.35 }), (g, w, h) => stackText(g, w, h, sk, cp, { align: 'center', size: 0.3 }))
      return
    case 3:
      card(s, 0, pose(s, cx, cy, W, H * 1.15, { pitch: -1.5, yaw: F * 0.45 }), (g, w, h) => {
        stackText(g, w, h, sk, { kicker: cp.kicker, title: cp.title }, { align: 'center', size: 0.5, top: h * 0.04, bottom: h * 0.9 })
        g.fillStyle = sk.accent
        g.fillRect(w * 0.38, h * 0.86, w * 0.24, h * 0.025)
      })
      return
    case 4: {
      const side = Math.min(H * 1.02, W * 0.3)
      const x0 = cx - W / 2
      const tw = W - side - W * 0.05
      card(s, 0, pose(s, x0 + side / 2, cy, side, side, { depth: 3.2 }), (g, w, h) => {
        write(g, strParam(s.v, 'badge', '01'), w / 2, h * 0.52, h * 0.56, w * 0.82, sk.face, 900, 'center', 'num')
      }, { face: sk.accent, edge: mixColor(sk.accent, sk.ink, 0.35) })
      card(s, 1, pose(s, x0 + side + W * 0.05 + tw / 2, cy, tw, H * 0.8), (g, w, h) => stackText(g, w, h, sk, cp, { size: 0.34 }))
      return
    }
    case 5:
      card(s, 0, pose(s, cx, cy, W, H * 1.12), (g, w, h) => {
        const r = Math.min(h * 0.3, w * 0.13)
        const ox = w * 0.06 + r * 1.2
        const pulse = 1 + 0.06 * Math.sin(s.t * 3)
        g.fillStyle = rgba(sk.accent2, 0.35)
        g.beginPath(); g.arc(ox, h / 2, r * 1.22 * pulse, 0, Math.PI * 2); g.fill()
        g.fillStyle = sk.accent
        g.beginPath(); g.arc(ox, h / 2, r, 0, Math.PI * 2); g.fill()
        write(g, '?', ox, h * 0.52, r * 1.45, r * 1.6, sk.face, 900, 'center', 'num')
        const off = ox + r * 1.4
        g.save(); g.translate(off, 0)
        stackText(g, w - off, h, sk, cp, { size: 0.24, pad: w * 0.04 })
        g.restore()
      })
      return
    case 6:
      card(s, 0, pose(s, cx + F * W * 0.04, cy + H * 0.08, W * 0.96, H * 1.1, { roll: -F * 0.05, z: -W * 0.05 }), undefined,
        { face: mixColor(sk.face, sk.accent2, 0.45) })
      card(s, 1, pose(s, cx, cy, W, H * 1.1), (g, w, h) => {
        g.font = `900 ${h * 0.5}px ${fam('serif')}`
        g.fillStyle = rgba(sk.accent2, 0.9)
        g.textAlign = 'left'
        g.textBaseline = 'top'
        g.fillText('“', w * 0.04, -h * 0.02)
        stackText(g, w, h, sk, { title: cp.title }, { size: 0.21, top: h * 0.12, bottom: h * 0.74, pad: w * 0.1 })
        write(g, cp.note ?? '', w * 0.92, h * 0.83, h * 0.09, w * 0.7, sk.accent, 650, 'right', sk.font)
      })
      return
    case 7:
      card(s, 0, pose(s, cx, cy, W, H * 1.15), (g, w, h) => {
        const col = w * 0.38
        stackText(g, col, h, sk, { kicker: cp.kicker, title: cp.title }, { align: 'center', size: 0.36 })
        g.fillStyle = rgba(sk.accent, 0.5)
        g.fillRect(col, h * 0.18, Math.max(1, w * 0.004), h * 0.64)
        g.save(); g.translate(col, 0)
        stackText(g, w - col, h, sk, { note: cp.note }, { lines: 4, size: 0.3, pad: w * 0.05 })
        g.restore()
      })
      return
    case 8:
      card(s, 0, pose(s, cx, cy, W, H * 1.08, { yaw: F * 0.8 }), (g, w, h) => {
        stackText(g, w, h * 0.62, sk, { title: cp.title }, { align: 'center', size: 0.62 })
        g.fillStyle = sk.accent
        g.fillRect(w * 0.3, h * 0.62, w * 0.4, h * 0.012)
        g.save()
        const k = g as CanvasRenderingContext2D & { letterSpacing?: string }
        if (typeof k.letterSpacing === 'string') k.letterSpacing = `${(h * 0.03).toFixed(1)}px`
        write(g, (cp.note ?? '').toUpperCase(), w / 2, h * 0.78, h * 0.14, w * 0.86, sk.accent, 800, 'center', 'cond')
        if (typeof k.letterSpacing === 'string') k.letterSpacing = '0px'
        g.restore()
      })
      return
    case 9: {
      const tags = itemsOf(s.v, 'title', 1, 4)
      const tH = H * 0.74
      card(s, 0, pose(s, cx, b.y + b.h * 0.5 - H * 0.28, W, tH), (g, w, h) => stackText(g, w, h, sk, { title: cp.title }, { bar: true, size: 0.42 }))
      const n = tags.length
      const gap = W * 0.03
      const cw = (W - gap * (n - 1)) / n
      tags.forEach((tag, k) => {
        const x = cx - W / 2 + cw / 2 + k * (cw + gap)
        card(s, k + 1, pose(s, x, b.y + b.h * 0.5 + H * 0.36, cw, H * 0.34, { z: W * 0.03 }), (g, w, h) => {
          g.fillStyle = sk.accent
          g.beginPath(); g.arc(h * 0.42, h / 2, h * 0.11, 0, Math.PI * 2); g.fill()
          write(g, tag.name, h * 0.68, h / 2, h * 0.38, w - h * 0.85, sk.ink, 750, 'left', sk.font)
        }, { face: mixColor(sk.face, sk.accent2, 0.28) })
      })
      return
    }
    default:
      drawTitleB(s, i, cp, { cx, cy, W, H })
  }
}
