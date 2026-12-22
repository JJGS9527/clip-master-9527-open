/**
 * 层叠结构（蓝阶实验室 layer-01…20）的画法：前 10 款在这里，后 10 款在 fxAdLayer2.ts。
 */
import type { AdPreset } from '@kb/project-schema'
import { clamp, E, mixColor, rgba } from './motionLib/kit'
import { numParam } from './motionParams'
import { write } from './fxAdKit'
import { card, pose, shown, type Scene } from './fxAdScene'
import { layerCtx, slabFace, slabFill, tower, type LayerCtx } from './fxAdLayerKit'
import { drawLayerB } from './fxAdLayer2'

/** 竖着写（书脊） */
function spine(L: LayerCtx, k: number) {
  const sk = L.s.sk
  const it = L.items[k]!
  return (g: CanvasRenderingContext2D, w: number, h: number): void => {
    g.fillStyle = sk.accent
    g.fillRect(0, h * 0.06, w, h * 0.012)
    write(g, String(k + 1).padStart(2, '0'), w / 2, h * 0.12, w * 0.34, w * 0.8, sk.accent, 800, 'center', 'num')
    g.save()
    g.translate(w / 2, h * 0.58)
    g.rotate(-Math.PI / 2)
    write(g, it.name, 0, 0, Math.min(w * 0.5, h * 0.12) * sk.titleScale, h * 0.66, sk.ink, 800, 'center', sk.font)
    g.restore()
    if (it.note) write(g, it.note, w / 2, h * 0.94, w * 0.16, w * 0.86, sk.sub, 650, 'center', sk.font)
  }
}

export function drawLayer(s: Scene, p: AdPreset): void {
  const i = p.index
  const L = layerCtx(s, i)
  const { n } = L
  switch (i) {
    case 0:
      tower(L, { width: (k) => 1 - k * 0.06, gap: 0.14 })
      return
    case 1: {
      const open = E.io2(clamp((s.T - 0.5) / 0.9))
      const gap = 0.1 + numParam(s.v, 'gapK', 0.6) * open
      const rows = tower(L, { width: (k) => 0.96 - k * 0.04, gap, yaw: 0.8 })
      const a = shown(s, 0.6) * open
      if (a > 0.01 && rows.length > 1) {
        const c = s.c
        c.save()
        c.globalAlpha *= a
        c.strokeStyle = rgba(s.sk.accent, 0.7)
        c.lineWidth = Math.max(1, s.S * 0.0025)
        c.setLineDash([s.S * 0.01, s.S * 0.008])
        for (const side of [-0.47, 0.47]) {
          c.beginPath()
          c.moveTo(rows[0]!.x + side * rows[0]!.w, rows[0]!.y)
          c.lineTo(rows[n - 1]!.x + side * rows[n - 1]!.w, rows[n - 1]!.y)
          c.stroke()
        }
        c.restore()
      }
      return
    }
    case 2:
      tower(L, { width: () => 0.66, shift: (k) => (k - (n - 1) / 2) * 0.07, gap: 0.12, yaw: 0.9 })
      return
    case 3: {
      const room = L.bottom - L.top
      const gap = L.W * 0.02
      const cw = Math.min((L.W - gap * (n - 1)) / n, room * 0.32)
      const total = cw * n + gap * (n - 1)
      for (let k = 0; k < n; k += 1) {
        const x = L.cx - total / 2 + cw / 2 + k * (cw + gap)
        const lit = k === L.hot ? 1 : 0
        card(s, k + 1, pose(s, x, L.top + room * 0.5, cw, room * 0.94, { yaw: 1, depth: 1.6 }), spine(L, k), { delay: 0.1 + k * s.stagger, face: slabFill(L, lit), lit })
      }
      return
    }
    case 4:
      tower(L, { width: (k) => 1 - (k * 0.68) / Math.max(1, n - 1), gap: 0.08, yaw: 0.4 })
      return
    case 5:
      tower(L, { width: (k) => 0.36 + (k * 0.64) / Math.max(1, n - 1), gap: 0.08, yaw: 0.4 })
      return
    case 6: {
      const room = L.bottom - L.top
      const ch = room * 0.88
      const cw = Math.min(ch * 0.42, L.W / (n * 0.85))
      const spread = E.out3(clamp((s.T - 0.2) / 0.9))
      for (let k = 0; k < n; k += 1) {
        const a = ((k - (n - 1) / 2) / Math.max(1, n - 1)) * 1.1 * spread
        const px = L.cx + Math.sin(a) * Math.min(ch * 1.05, L.W * 0.5)
        const py = L.top + room * 0.56 + (1 - Math.cos(a)) * ch * 0.5
        card(s, k + 1, pose(s, px, py, cw, ch, { roll: a, yaw: s.F * 0.4, depth: 1.2, z: -Math.abs(a) * cw * 0.2 }), (g, w, h) => {
          const it = L.items[k]!
          g.fillStyle = mixColor(s.sk.face, s.sk.accent2, 0.2 + 0.12 * k)
          g.fillRect(0, 0, w, h * 0.3)
          write(g, String(k + 1).padStart(2, '0'), w / 2, h * 0.15, h * 0.12, w * 0.8, s.sk.accent, 800, 'center', 'num')
          write(g, it.name, w / 2, h * 0.47, Math.min(h * 0.12, w * 0.32) * s.sk.titleScale, w * 0.86, k === L.hot ? s.sk.accent : s.sk.ink, 800, 'center', s.sk.font)
          if (it.note) write(g, it.note, w / 2, h * 0.62, w * 0.11, w * 0.86, s.sk.sub, 650, 'center', s.sk.font)
        }, { delay: 0.1 + k * s.stagger, still: true })
      }
      return
    }
    case 7: {
      const room = L.bottom - L.top
      const period = Math.max(1, numParam(s.v, 'spinSec', 12))
      const R = Math.min(L.W * 0.38, room * 0.95)
      const ch = room * 0.34
      const cw = Math.min(ch * 1.7, L.W * 0.36)
      const spin = (s.t / period) * Math.PI * 2
      const cards = Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2 + spin
        return { k, a, z: Math.cos(a) }
      }).sort((x, y) => x.z - y.z)
      const c = s.c
      c.save()
      c.globalAlpha *= shown(s, 0)
      c.strokeStyle = rgba(s.sk.accent, 0.35)
      c.lineWidth = Math.max(1, s.S * 0.003)
      c.beginPath()
      c.ellipse(L.cx, L.top + room * 0.82, R * 1.05, R * 0.2, 0, 0, Math.PI * 2)
      c.stroke()
      c.restore()
      for (const { k, a, z } of cards) {
        const front = clamp((z - 0.6) / 0.4)
        const scale = 0.72 + 0.28 * (z + 1) / 2
        card(s, k + 1, pose(s, L.cx + Math.sin(a) * R, L.top + room * (0.5 + 0.06 * (1 - z)), cw * scale, ch * scale, { yaw: Math.sin(a), depth: 1.2, z: z * R * 0.3 }),
          slabFace(L, L.items[k]!, k, front), { delay: 0.1 + k * s.stagger, face: slabFill(L, front), lit: front, alpha: 0.55 + 0.45 * (z + 1) / 2, still: true })
      }
      return
    }
    case 8: {
      const rows = tower(L, {
        width: (k) => 0.98 - k * 0.03, gap: 0.02, depth: 14, yaw: 0.35,
        lit: (k) => (k === L.hot ? 1 : 0)
      })
      const top = rows[n - 1]
      const a = shown(s, 0.25 + n * s.stagger)
      if (top && a > 0.01) {
        const c = s.c
        c.save()
        c.globalAlpha *= a
        c.fillStyle = mixColor(s.sk.face, s.sk.accent2, 0.15)
        c.beginPath()
        const y = top.y - top.h * 0.62
        const x0 = top.x - top.w * 0.47
        c.moveTo(x0, y)
        for (let q = 0; q <= 12; q += 1) {
          const x = x0 + (top.w * 0.94 * q) / 12
          c.lineTo(x, y + (q % 2 ? top.h * 0.22 : 0) + Math.sin(s.t * 2 + q) * top.h * 0.02)
        }
        c.lineTo(x0 + top.w * 0.94, y - top.h * 0.1)
        c.lineTo(x0, y - top.h * 0.1)
        c.closePath()
        c.fill()
        c.restore()
      }
      return
    }
    case 9:
      tower(L, { width: () => 0.9, gap: 0, depth: 18, yaw: 0.9, lit: (k) => (k === L.hot ? 1 : 0.18 * (k % 2)) })
      return
    default:
      drawLayerB(L, i)
  }
}
