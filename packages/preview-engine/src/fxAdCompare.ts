/**
 * 倾斜对照（蓝阶实验室 compare-01…20）的画法：前 10 款在这里，后 10 款在 fxAdCompare2.ts。
 */
import type { AdPreset } from '@kb/project-schema'
import { clamp, E, mixColor, rgba } from './motionLib/kit'
import { numParam, strParam } from './motionParams'
import { polygon, write } from './fxAdKit'
import { card, pose, shown } from './fxAdScene'
import { cmpCtx, itemFace } from './fxAdCompareKit'
import { drawCompareB } from './fxAdCompare2'

export function drawCompare(s: Parameters<typeof cmpCtx>[0], p: AdPreset): void {
  const C = cmpCtx(s, p)
  const { items, n, top, room, cx, W } = C
  const midY = top + room / 2
  const A = items[0]!
  const B = items[1] ?? items[0]!
  switch (p.index) {
    case 0: {
      const cw = W * 0.46
      const ch = Math.min(room * 0.92, cw * 0.78)
      card(s, 0, pose(s, cx - W * 0.25, midY, cw, ch, { yaw: 1 }), itemFace(s, A, { tag: 'A' }), { delay: 0.1 })
      card(s, 1, pose(s, cx + W * 0.25, midY, cw, ch, { yaw: -1 }), itemFace(s, B, { tag: 'B', tagColor: s.sk.accent2 }), { delay: 0.1 + s.stagger })
      return
    }
    case 1: {
      const cw = W * 0.56
      const ch = Math.min(room * 0.7, cw * 0.62)
      card(s, 1, pose(s, cx + W * 0.2, midY - room * 0.12, cw * 0.86, ch * 0.86, { z: -W * 0.12 }), itemFace(s, B), { delay: 0.1 + s.stagger, face: mixColor(s.sk.face, s.sk.accent2, 0.3) })
      card(s, 0, pose(s, cx - W * 0.16, midY + room * 0.12, cw, ch, { z: W * 0.05 }), itemFace(s, A), { delay: 0.1 })
      return
    }
    case 2: {
      const cw = W * 0.86
      const ch = room * 0.42
      card(s, 0, pose(s, cx, top + room * 0.25, cw, ch, { pitch: -1.4, yaw: s.F * 0.4 }), itemFace(s, A, { align: 'left' }), { delay: 0.1 })
      card(s, 1, pose(s, cx, top + room * 0.75, cw, ch, { pitch: 1.4, yaw: s.F * 0.4 }), itemFace(s, B, { align: 'left' }), { delay: 0.1 + s.stagger, face: mixColor(s.sk.face, s.sk.accent2, 0.25) })
      return
    }
    case 3: {
      const at = numParam(s.v, 'flipAt', 1.5)
      const f = E.io3(clamp((s.T - at) / 0.7))
      const ang = Math.PI * f
      const back = ang > Math.PI / 2
      const cw = Math.min(W * 0.8, room * 1.6)
      const ch = Math.min(room * 0.86, cw * 0.6)
      const q = pose(s, cx, midY, cw, ch)
      card(s, 0, { ...q, yaw: q.yaw + (back ? ang - Math.PI : ang) }, itemFace(s, back ? B : A, { tag: back ? '真相' : '表面', tagColor: back ? s.sk.accent : s.sk.accent2, size: 0.28 }), { lit: back ? 0.4 : 0 })
      return
    }
    case 4: {
      const heavy = strParam(s.v, 'heavy', 'b')
      const target = heavy === 'a' ? -0.16 : heavy === 'even' ? 0 : 0.16
      const tilt = target * E.outBack(clamp((s.T - 0.6) / 0.9))
      const beamW = W * 0.9
      const beamY = top + room * 0.24
      const c = s.c
      const a = shown(s, 0)
      c.save()
      c.globalAlpha *= a
      c.fillStyle = s.sk.accent
      polygon(c, [[cx, beamY], [cx - s.S * 0.04, top + room * 0.98], [cx + s.S * 0.04, top + room * 0.98]])
      c.fill()
      c.restore()
      card(s, 0, pose(s, cx, beamY, beamW, room * 0.06, { roll: tilt, depth: 2, yaw: 0.2 }), undefined, { face: s.sk.accent, still: true, delay: 0 })
      const cw = W * 0.38
      const ch = Math.min(room * 0.56, cw * 0.72)
      ;[A, B].forEach((it, k) => {
        const sx = (k ? 1 : -1) * beamW * 0.4
        const ex = cx + sx * Math.cos(tilt)
        const ey = beamY + sx * Math.sin(tilt)
        c.save()
        c.globalAlpha *= a
        c.strokeStyle = rgba(s.sk.accent, 0.7)
        c.lineWidth = Math.max(1, s.S * 0.003)
        c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex, ey + room * 0.12); c.stroke()
        c.restore()
        card(s, k + 1, pose(s, ex, ey + room * 0.12 + ch / 2, cw, ch, { yaw: 0.3 * (k ? -1 : 1) }), itemFace(s, it), { delay: 0.2 + k * s.stagger, still: true })
      })
      return
    }
    case 5: {
      const sw = W * 0.3
      const bw = W * 0.6
      const bh = Math.min(room * 0.92, bw * 0.66)
      const sh = bh * 0.55
      const bottom = midY + bh / 2
      card(s, 0, pose(s, cx - W * 0.33, bottom - sh / 2, sw, sh, { yaw: 1 }), itemFace(s, A, { size: 0.2 }), { delay: 0.1, face: mixColor(s.sk.face, s.sk.accent2, 0.3) })
      card(s, 1, pose(s, cx + W * 0.18, midY, bw, bh, { yaw: -1 }), itemFace(s, B, { size: 0.26 }), { delay: 0.1 + s.stagger })
      return
    }
    case 6: {
      const cw = W * 0.42
      const ch = Math.min(room * 0.84, cw * 0.8)
      const later = clamp((s.T - 0.1 - s.stagger - s.inSec) / 0.5)
      card(s, 0, pose(s, cx - W * 0.27, midY, cw, ch, { yaw: 0.8 }), itemFace(s, A, { tag: strParam(s.v, 'beforeTag', '之前'), tagColor: s.sk.sub, dim: 0.45 * later }), { delay: 0.1, alpha: 1 - 0.35 * later })
      card(s, 1, pose(s, cx + W * 0.27, midY, cw * 1.08, ch * 1.08, { yaw: -0.8, z: W * 0.03 }), itemFace(s, B, { tag: strParam(s.v, 'afterTag', '之后') }), { delay: 0.1 + s.stagger + 0.25, lit: later * 0.6 })
      const k = shown(s, 0.1 + s.stagger + 0.2)
      if (k > 0.01) {
        const c = s.c
        c.save()
        c.globalAlpha *= k
        c.fillStyle = s.sk.accent
        const x = cx + W * 0.01
        const d = s.S * 0.04
        polygon(c, [[x - d * 0.6, midY - d * 0.5], [x + d * 0.6, midY], [x - d * 0.6, midY + d * 0.5]])
        c.fill()
        c.restore()
      }
      return
    }
    case 7: {
      const cw = W * 0.31
      const ch = Math.min(room * 0.84, cw * 1.05)
      for (let k = 0; k < n; k += 1) {
        const mid = k === 1
        const x = cx + (k - 1) * W * 0.33
        card(s, k, pose(s, x, midY + (mid ? -room * 0.03 : room * 0.02), cw * (mid ? 1.1 : 1), ch * (mid ? 1.1 : 1), { yaw: k === 0 ? 1 : k === 2 ? -1 : 0, z: mid ? W * 0.05 : 0 }),
          itemFace(s, items[k]!, { size: 0.2 }), { delay: 0.1 + k * s.stagger, lit: mid ? 0.35 : 0 })
      }
      return
    }
    case 8: {
      const cw = W * 0.36
      const ch = Math.min(room * 0.8, cw * 0.86)
      card(s, 0, pose(s, cx - W * 0.31, midY, cw, ch, { yaw: 0.7 }), itemFace(s, A), { delay: 0.1 })
      card(s, 2, pose(s, cx + W * 0.31, midY, cw, ch, { yaw: -0.7 }), itemFace(s, B), { delay: 0.1 + s.stagger * 2, lit: 0.3 })
      card(s, 1, pose(s, cx, midY, W * 0.2, ch * 0.42, { depth: 1.4, yaw: 0 }), (g, w, h) => {
        for (let k = 0; k < 3; k += 1) {
          const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(s.t * 5 - k * 1.1))
          g.strokeStyle = rgba(s.sk.face, a)
          g.lineWidth = h * 0.1
          const x = w * (0.3 + k * 0.2)
          g.beginPath(); g.moveTo(x - h * 0.12, h * 0.3); g.lineTo(x + h * 0.06, h * 0.5); g.lineTo(x - h * 0.12, h * 0.7); g.stroke()
        }
        const label = strParam(s.v, 'arrowText', '转化')
        if (label) write(g, label, w / 2, h * 0.88, h * 0.16, w * 0.9, s.sk.face, 700, 'center', s.sk.font)
      }, { face: s.sk.accent, delay: 0.1 + s.stagger })
      return
    }
    case 9: {
      const open = E.out3(clamp((s.T - 0.15) / 0.9))
      const pw = W * 0.47
      const ph = Math.min(room * 0.9, pw * 0.82)
      const ang = (1 - open) * 1.25
      for (let k = 0; k < 2; k += 1) {
        const sign = k ? -1 : 1
        const base = pose(s, 0, midY, pw, ph, { yaw: sign, depth: 0.5 })
        const yaw = base.yaw + sign * ang
        const x = cx - sign * (pw / 2) * Math.cos(yaw)
        card(s, k, { ...base, x, yaw }, itemFace(s, k ? B : A, { size: 0.24 }), { delay: 0.05 + k * s.stagger, still: true, face: k ? mixColor(s.sk.face, s.sk.accent2, 0.15) : s.sk.face })
      }
      return
    }
    default:
      drawCompareB(C, p.index)
  }
}
