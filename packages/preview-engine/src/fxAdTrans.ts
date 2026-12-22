/**
 * 蓝光过场 trans-01…10 的画法（11–20 在 fxAdTrans2.ts）。
 */
import { clamp, E, hash, mixColor, rgba } from './motionLib/kit'
import { numParam } from './motionParams'
import { panel, type Ctx } from './fxAdKit'
import { coverFace, dirVec, transKit, transLabel, transSkin } from './fxAdTransKit'
import { paintTransB } from './fxAdTrans2'

export function paintTrans(c: Ctx, w: number, h: number, index: number, q: number, t: number, v: Parameters<typeof transKit>[5]): void {
  const k = transKit(c, w, h, q, t, v, index)
  const { S, a, b, cover } = k
  const thick = numParam(v, 'thick', 1)
  c.save()
  switch (index) {
    case 0: {
      const bw = w * numParam(v, 'band', 0.22)
      const x = -bw + (w + bw * 2) * E.io2(q)
      c.save()
      c.translate(x, h / 2)
      c.transform(1, 0, Math.tan(k.ang), 1, 0, 0)
      const g = c.createLinearGradient(-bw, 0, bw, 0)
      g.addColorStop(0, rgba(k.accent2, 0))
      g.addColorStop(0.5, rgba('#FFFFFF', clamp(0.95 * k.glow)))
      g.addColorStop(1, rgba(k.accent2, 0))
      c.fillStyle = g
      c.fillRect(-bw, -h, bw * 2, h * 2)
      c.fillStyle = rgba(k.accent, 0.7)
      c.fillRect(-S * 0.003, -h, S * 0.006, h * 2)
      c.restore()
      c.fillStyle = rgba(k.face, 0.55 * cover * clamp(k.glow))
      c.fillRect(0, 0, w, h)
      break
    }
    case 1: {
      const yaw = q < 0.5 ? (1 - a) * 1.5 : -b * 1.5
      if (Math.abs(yaw) < 1.5) panel(c, { x: w / 2, y: h / 2, w: w * 1.06, h: h * 1.06, z: 0, yaw, pitch: 0, roll: 0, depth: S * 0.04 * thick }, transSkin(k), coverFace(k))
      break
    }
    case 2: case 3: {
      const cols = Math.max(2, k.n)
      const rows = index === 2 ? 1 : Math.max(1, Math.round((cols * h) / w))
      const cw = w / cols
      const ch = h / rows
      for (let r = 0; r < rows; r += 1) {
        for (let col = 0; col < cols; col += 1) {
          const lag = ((col + r) / (cols + rows)) * 0.35
          const fa = clamp((a - lag) / 0.65)
          const fb = clamp((b - lag) / 0.65)
          const ang = fa < 1 ? (1 - E.out3(fa)) * 1.57 : -E.in2(fb) * 1.57
          if (fa <= 0 || fb >= 1) continue
          panel(c, { x: cw * (col + 0.5), y: ch * (r + 0.5), w: cw * 1.03, h: ch * 1.03, z: 0, yaw: index === 2 ? ang : 0, pitch: index === 3 ? ang : 0, roll: 0, depth: Math.min(cw, ch) * 0.06 * thick }, transSkin(k), (g, fw, fh) => {
            g.fillStyle = mixColor(k.face, k.accent2, ((col + r) % 2) * 0.12)
            g.fillRect(0, 0, fw, fh)
          })
        }
      }
      break
    }
    case 4: {
      c.fillStyle = rgba(k.face, cover)
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < k.n; i += 1) {
        const f = ((q * 1.6 + i / k.n) % 1)
        const sc = Math.pow(f, 2.2) * 1.6
        c.strokeStyle = rgba(k.accent, (1 - f) * 0.8 * Math.sin(Math.PI * clamp(q)))
        c.lineWidth = Math.max(1, S * 0.01 * sc)
        c.strokeRect(w / 2 - (w * sc) / 2, h / 2 - (h * sc) / 2, w * sc, h * sc)
      }
      if (k.glow > 0) {
        const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, S * 0.6)
        g.addColorStop(0, rgba('#FFFFFF', 0.8 * cover * clamp(k.glow)))
        g.addColorStop(1, rgba('#FFFFFF', 0))
        c.fillStyle = g
        c.fillRect(0, 0, w, h)
      }
      break
    }
    case 5: {
      const [dx, dy] = dirVec(k.dir)
      for (let i = 0; i < k.n; i += 1) {
        const lag = (i / k.n) * 0.4
        const fa = E.out3(clamp((a - lag) / 0.6))
        const fb = E.in3(clamp((b - lag) / 0.6))
        const off = (1 - fa) * -1 + fb
        if (fa <= 0 || fb >= 1) continue
        panel(c, { x: w / 2 + dx * off * w * 1.05, y: h / 2 + dy * off * h * 1.05, w: w * 1.04, h: h * 1.04, z: 0, yaw: dx * 0.15 * (1 - fa + fb), pitch: 0, roll: 0, depth: S * 0.03 * thick },
          transSkin(k), coverFace(k), { face: mixColor(k.face, k.accent2, i * 0.12) })
      }
      break
    }
    case 6: {
      const R = Math.hypot(w, h) / 2
      const r1 = R * E.io3(clamp(a))
      const r0 = R * E.io3(clamp(b))
      c.fillStyle = k.face
      c.beginPath()
      c.arc(w / 2, h / 2, r1, 0, Math.PI * 2)
      if (r0 > 0) c.arc(w / 2, h / 2, r0, 0, Math.PI * 2, true)
      c.fill('evenodd')
      c.strokeStyle = rgba(k.accent, 0.8)
      c.lineWidth = Math.max(1.5, S * 0.008)
      c.shadowColor = rgba(k.accent, 0.9)
      c.shadowBlur = S * 0.05 * clamp(k.glow, 0, 2)
      c.beginPath(); c.arc(w / 2, h / 2, Math.max(r0, 1), 0, Math.PI * 2); c.stroke()
      if (r1 < R) { c.beginPath(); c.arc(w / 2, h / 2, r1, 0, Math.PI * 2); c.stroke() }
      c.shadowBlur = 0
      break
    }
    case 7: {
      const [dx, dy] = dirVec(k.dir)
      const span = (Math.abs(dx) ? w : h) * 1.6
      const lead = -span / 2 + span * a
      const tail = -span / 2 + span * b
      c.translate(w / 2, h / 2)
      c.rotate(Math.atan2(dy, dx) + k.ang)
      c.fillStyle = k.face
      if (lead > tail) c.fillRect(tail, -span, lead - tail, span * 2)
      c.fillStyle = rgba(k.accent, 0.9)
      c.fillRect(lead - S * 0.006, -span, S * 0.012, span * 2)
      const g = c.createLinearGradient(lead - S * 0.08, 0, lead + S * 0.02, 0)
      g.addColorStop(0, rgba(k.accent2, 0))
      g.addColorStop(1, rgba(k.accent2, 0.6 * clamp(k.glow)))
      c.fillStyle = g
      c.fillRect(lead - S * 0.08, -span, S * 0.1, span * 2)
      break
    }
    case 8: {
      c.fillStyle = rgba(k.face, cover)
      c.fillRect(0, 0, w, h)
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6)
      g.addColorStop(0, rgba('#FFFFFF', clamp(cover * k.glow)))
      g.addColorStop(0.6, rgba(k.accent2, clamp(cover * 0.4 * k.glow)))
      g.addColorStop(1, rgba(k.accent2, 0))
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      c.strokeStyle = rgba(k.accent, 0.6 * Math.sin(Math.PI * q))
      c.lineWidth = Math.max(1.5, S * 0.006)
      c.beginPath(); c.arc(w / 2, h / 2, Math.hypot(w, h) * 0.5 * E.out3(q), 0, Math.PI * 2); c.stroke()
      break
    }
    case 9: {
      c.fillStyle = rgba(k.face, cover * 0.96)
      c.fillRect(0, 0, w, h)
      const step = S / Math.max(2, k.n)
      c.strokeStyle = rgba(k.accent, 0.3 * Math.sin(Math.PI * q))
      c.lineWidth = Math.max(1, S * 0.002)
      c.beginPath()
      for (let x = 0; x < w; x += step) { c.moveTo(x, 0); c.lineTo(x, h) }
      for (let y = 0; y < h; y += step) { c.moveTo(0, y); c.lineTo(w, y) }
      c.stroke()
      const [dx, dy] = dirVec(k.dir)
      const pos = E.io2(q)
      c.fillStyle = rgba(k.accent, 0.85)
      if (dx) c.fillRect((dx > 0 ? pos : 1 - pos) * w - S * 0.004, 0, S * 0.008, h)
      else c.fillRect(0, (dy > 0 ? pos : 1 - pos) * h - S * 0.004, w, S * 0.008)
      for (let i = 0; i < 12; i += 1) {
        c.fillStyle = rgba(k.accent2, 0.7 * hash(i, Math.floor(q * 20)))
        const x = Math.floor(hash(i, 1) * w / step) * step
        const y = Math.floor(hash(i, 2 + Math.floor(q * 8)) * h / step) * step
        c.fillRect(x, y, step, step)
      }
      break
    }
    default:
      paintTransB(k, index)
  }
  c.restore()
  transLabel(k)
}
