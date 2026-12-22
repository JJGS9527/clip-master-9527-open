/**
 * 倾斜对照 compare-11…20 的画法（前 10 款见 fxAdCompare.ts）。
 */
import { clamp, E, mixColor, rgba } from './motionLib/kit'
import { numParam, strParam } from './motionParams'
import { write } from './fxAdKit'
import { card, pose, shown, stackText } from './fxAdScene'
import { itemFace, type CmpCtx } from './fxAdCompareKit'

export function drawCompareB(C: CmpCtx, i: number): void {
  const { s, items, n, top, room, cx, W } = C
  const midY = top + room / 2
  const A = items[0]!
  const B = items[1] ?? items[0]!
  const c = s.c
  switch (i) {
    case 10: {
      const cw = W * 0.5
      const ch = Math.min(room * 0.52, cw * 0.5)
      card(s, 0, pose(s, cx - W * 0.2, top + ch * 0.55, cw, ch, { yaw: 0.8 }), itemFace(s, A, { align: 'left' }), { delay: 0.1 })
      card(s, 1, pose(s, cx + W * 0.2, top + room - ch * 0.55, cw, ch, { yaw: -0.8 }), itemFace(s, B, { align: 'left' }), { delay: 0.1 + s.stagger, face: mixColor(s.sk.face, s.sk.accent2, 0.25) })
      const a = shown(s, 0.3 + s.stagger)
      if (a > 0.01) {
        c.save()
        c.globalAlpha *= a
        c.strokeStyle = rgba(s.sk.accent, 0.6)
        c.lineWidth = Math.max(1, s.S * 0.003)
        c.setLineDash([s.S * 0.01, s.S * 0.008])
        c.beginPath(); c.moveTo(cx - W * 0.2 + cw * 0.3, top + ch * 1.05); c.lineTo(cx + W * 0.2 - cw * 0.3, top + room - ch * 1.05); c.stroke()
        c.restore()
      }
      return
    }
    case 11: {
      const cw = W * 0.6
      const ch = Math.min(room * 0.62, cw * 0.56)
      card(s, 0, pose(s, cx - W * 0.16, midY - room * 0.17, cw, ch, { z: -W * 0.04 }), itemFace(s, A, { align: 'left' }), { delay: 0.1, face: mixColor(s.sk.face, s.sk.accent2, 0.3) })
      card(s, 1, pose(s, cx + W * 0.14, midY + room * 0.17, cw, ch, { z: W * 0.04 }), itemFace(s, B, { align: 'left' }), { delay: 0.1 + s.stagger, lit: 0.2 })
      return
    }
    case 12: {
      const cw = W * 0.45
      const ch = Math.min(room * 0.86, cw * 0.8)
      const later = clamp((s.T - 0.1 - s.stagger - s.inSec) / 0.4)
      const mark = (ok: boolean, k: number) => (g: CanvasRenderingContext2D, w: number, h: number): void => {
        itemFace(s, k ? B : A, { tag: strParam(s.v, ok ? 'rightTag' : 'wrongTag', ok ? '正解' : '误区'), tagColor: ok ? s.sk.accent : '#C8465A', dim: ok ? 0 : 0.35 * later })(g, w, h)
        const r = Math.min(w, h) * 0.1
        const x = w - r * 1.6
        const y = r * 1.6
        g.fillStyle = ok ? s.sk.accent : '#C8465A'
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill()
        g.strokeStyle = s.sk.face
        g.lineWidth = r * 0.28
        g.beginPath()
        if (ok) { g.moveTo(x - r * 0.45, y); g.lineTo(x - r * 0.1, y + r * 0.38); g.lineTo(x + r * 0.5, y - r * 0.35) } else { g.moveTo(x - r * 0.4, y - r * 0.4); g.lineTo(x + r * 0.4, y + r * 0.4); g.moveTo(x + r * 0.4, y - r * 0.4); g.lineTo(x - r * 0.4, y + r * 0.4) }
        g.stroke()
        if (!ok && later > 0) {
          g.strokeStyle = rgba('#C8465A', 0.8)
          g.lineWidth = Math.max(2, h * 0.02)
          g.beginPath(); g.moveTo(w * 0.15, h * 0.5); g.lineTo(w * 0.15 + w * 0.7 * later, h * 0.5); g.stroke()
        }
      }
      card(s, 0, pose(s, cx - W * 0.26, midY, cw, ch, { yaw: 0.8 }), mark(false, 0), { delay: 0.1, alpha: 1 - 0.25 * later })
      card(s, 1, pose(s, cx + W * 0.26, midY, cw, ch, { yaw: -0.8, z: W * 0.03 }), mark(true, 1), { delay: 0.1 + s.stagger + 0.2, lit: 0.4 * later })
      return
    }
    case 13: {
      const baseH = room * 0.16
      const baseY = top + room - baseH * 0.7
      card(s, 0, pose(s, cx, baseY, W * 0.98, baseH, { pitch: 1, depth: 4, yaw: s.F * 0.3 }), (g, w, h) => {
        const label = strParam(s.v, 'baseText', 'AI 基础设施')
        if (label) write(g, label, w / 2, h / 2, h * 0.5, w * 0.9, s.sk.face, 800, 'center', s.sk.font)
      }, { face: s.sk.accent, delay: 0 })
      const cw = (W * 0.9) / n - W * 0.03
      const ch = Math.min(room * 0.7, cw * 1.05)
      for (let k = 0; k < n; k += 1) {
        const x = cx + (k - (n - 1) / 2) * (cw + W * 0.03)
        card(s, k + 1, pose(s, x, baseY - baseH * 0.6 - ch / 2, cw, ch, { yaw: n === 2 ? (k ? -0.6 : 0.6) : (k - 1) * -0.8 }), itemFace(s, items[k]!, { size: 0.2 }), { delay: 0.15 + k * s.stagger })
      }
      return
    }
    case 14: {
      const cw = W * 0.34
      const ch = room * 0.96
      ;[A, B].forEach((it, k) => {
        card(s, k, pose(s, cx + (k ? 1 : -1) * W * 0.22, midY, cw, ch, { yaw: k ? -0.9 : 0.9, depth: 2.2 }), (g, w, h) => {
          g.fillStyle = k ? s.sk.accent2 : s.sk.accent
          g.fillRect(0, 0, w, h * 0.26)
          write(g, it.name, w / 2, h * 0.13, Math.min(h * 0.1, w * 0.18) * s.sk.titleScale, w * 0.86, s.sk.face, 800, 'center', s.sk.font)
          stackText(g, w, h, s.sk, { note: it.note }, { align: 'center', top: h * 0.3, bottom: h * 0.95, lines: 5, size: 0.4 })
        }, { delay: 0.1 + k * s.stagger })
      })
      return
    }
    case 15: {
      const cw = W * 0.96
      const ch = Math.min(room * 0.9, cw * 0.45)
      card(s, 0, pose(s, cx, midY, cw, ch, { yaw: s.F * 0.4 }), (g, w, h) => {
        g.fillStyle = mixColor(s.sk.face, s.sk.accent2, 0.3)
        g.fillRect(0, 0, w / 2, h)
        g.save(); itemFace(s, A, { size: 0.24 })(g, w / 2, h); g.restore()
        g.save(); g.translate(w / 2, 0); itemFace(s, B, { size: 0.24 })(g, w / 2, h); g.restore()
        const r = Math.min(h * 0.12, w * 0.05)
        g.fillStyle = s.sk.accent
        g.fillRect(w / 2 - Math.max(1, w * 0.002), h * 0.08, Math.max(2, w * 0.004), h * 0.84)
        g.beginPath(); g.arc(w / 2, h / 2, r, 0, Math.PI * 2); g.fill()
        write(g, 'VS', w / 2, h / 2, r * 0.9, r * 1.6, s.sk.face, 900, 'center', 'num')
      })
      return
    }
    case 16: {
      const at = numParam(s.v, 'swapAt', 1.6)
      const f = E.io3(clamp((s.T - at) / 0.8))
      const cw = W * 0.42
      const ch = Math.min(room * 0.84, cw * 0.8)
      const xA = cx - W * 0.26 + W * 0.52 * f
      const xB = cx + W * 0.26 - W * 0.52 * f
      const arc = Math.sin(Math.PI * f)
      const draw = (k: number): void => {
        const it = k ? B : A
        const x = k ? xB : xA
        card(s, k, pose(s, x, midY + (k ? room : -room) * 0.06 * arc, cw, ch, { yaw: x < cx ? 0.8 : -0.8, z: (k ? -1 : 1) * W * 0.06 * arc }), itemFace(s, it, { tag: k ? 'B' : 'A' }), { delay: 0.1 + k * s.stagger, still: f > 0 && f < 1 })
      }
      draw(1)
      draw(0)
      return
    }
    case 17: {
      const hold = Math.max(0.2, numParam(s.v, 'holdSec', 1))
      const start = 0.1 + n * s.stagger + s.inSec
      const phase = Math.max(0, s.T - start) / hold
      const on = s.T < start ? -1 : Math.floor(phase) % n
      const cw = (W * 0.94) / n - W * 0.03
      const ch = Math.min(room * 0.8, cw * (n === 2 ? 0.8 : 1.1))
      for (let k = 0; k < n; k += 1) {
        const lit = k === on ? E.out3(clamp((phase % 1) * 4)) : 0
        const x = cx + (k - (n - 1) / 2) * (cw + W * 0.03)
        card(s, k, pose(s, x, midY - lit * room * 0.03, cw * (1 + lit * 0.06), ch * (1 + lit * 0.06), { yaw: x < cx - 1 ? 0.6 : x > cx + 1 ? -0.6 : 0, z: lit * W * 0.04 }),
          itemFace(s, items[k]!, { size: 0.22 }), { delay: 0.1 + k * s.stagger, lit, alpha: on < 0 || k === on ? 1 : 0.55 })
      }
      return
    }
    case 18: {
      const cw = (W * 0.94) / 3 - W * 0.02
      for (let k = 0; k < n; k += 1) {
        const ch = room * (0.5 + k * 0.22)
        const x = cx + (k - 1) * (cw + W * 0.03)
        card(s, k, pose(s, x, top + room - ch / 2, cw, ch, { yaw: -0.4, depth: 1.6 }), (g, w, h) => {
          write(g, String(k + 1), w * 0.12, h * 0.1 + w * 0.08, w * 0.2, w * 0.3, s.sk.accent, 900, 'left', 'num')
          stackText(g, w, h, s.sk, { title: items[k]!.name, note: items[k]!.note }, { align: 'left', top: w * 0.3, size: 0.22, lines: 3 })
        }, { delay: 0.1 + k * s.stagger, lit: k === 2 ? 0.35 : 0 })
      }
      return
    }
    default: {
      const period = Math.max(1, numParam(s.v, 'spinSec', 14))
      const R = Math.min(W * 0.34, room)
      const ch = room * 0.62
      const cw = Math.min(ch * 1.2, W * 0.36)
      const spin = (s.t / period) * Math.PI * 2
      const list = Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2 + spin
        return { k, a, z: Math.cos(a) }
      }).sort((x, y) => x.z - y.z)
      const a0 = shown(s, 0)
      c.save()
      c.globalAlpha *= a0
      c.strokeStyle = rgba(s.sk.accent, 0.3)
      c.lineWidth = Math.max(1, s.S * 0.003)
      c.beginPath(); c.ellipse(cx, top + room * 0.9, R * 1.1, room * 0.07, 0, 0, Math.PI * 2); c.stroke()
      c.restore()
      for (const { k, a, z } of list) {
        const sc = 0.7 + 0.3 * (z + 1) / 2
        card(s, k, pose(s, cx + Math.sin(a) * R, top + room * (0.48 + 0.05 * (1 - z)), cw * sc, ch * sc, { yaw: Math.sin(a), depth: 1.2 }),
          itemFace(s, items[k]!, { size: 0.22 }), { delay: 0.1 + k * s.stagger, alpha: 0.5 + 0.5 * (z + 1) / 2, lit: clamp((z - 0.7) / 0.3) * 0.4, still: true })
      }
    }
  }
}
