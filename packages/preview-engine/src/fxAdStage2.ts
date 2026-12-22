/**
 * 冰蓝演示台 stage-04…20 的图案（01–03 在 fxAdStage.ts）。
 */
import { clamp, hash, mixColor, rgba } from './motionLib/kit'
import { strParam, type MotionValues } from './motionParams'
import { panel, skinOf, write, type Ctx } from './fxAdKit'

export type StageKit = {
  a1: string; a2: string; pa: number; t: number; n: number; cell: number; hz: number; glow: number; ang: number; amp: number; S: number
  v: MotionValues
  halo: (x: number, y: number, r: number, k: number) => void
}

const line = (c: Ctx, x0: number, y0: number, x1: number, y1: number): void => {
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke()
}

/** 一块漂浮的立体小方块 */
function cube(c: Ctx, x: number, y: number, size: number, yaw: number, accent: string, alpha: number): void {
  const sk = skinOf({ accent, shadow: 0.5, chamfer: 0.6 })
  panel(c, { x, y, w: size, h: size, z: 0, yaw, pitch: -0.3, roll: 0, depth: size * 0.5 }, sk, undefined, { alpha, face: mixColor('#FFFFFF', accent, 0.12) })
}

export function paintStageB(c: Ctx, w: number, h: number, index: number, k: StageKit): void {
  const { a1, a2, pa, t, n, cell, hz, glow, ang, amp, S, halo } = k
  switch (index) {
    case 3: {
      const r = Math.max(4, cell)
      const lit = clamp(Number(k.v.lit ?? 0.18), 0, 1)
      const dx = r * Math.sqrt(3)
      for (let row = -1; row * r * 1.5 < h + r; row += 1) {
        for (let col = -1; col * dx < w + dx; col += 1) {
          const x = col * dx + (row % 2 ? dx / 2 : 0)
          const y = row * r * 1.5
          const id = row * 97 + col
          const on = hash(id, 1) < lit ? 0.5 + 0.5 * Math.sin(t * 1.5 + hash(id, 2) * 6) : 0
          c.beginPath()
          for (let q = 0; q < 6; q += 1) {
            const a = Math.PI / 6 + (q * Math.PI) / 3
            const px = x + Math.cos(a) * r * 0.94
            const py = y + Math.sin(a) * r * 0.94
            if (q) c.lineTo(px, py); else c.moveTo(px, py)
          }
          c.closePath()
          if (on > 0) { c.fillStyle = rgba(a2, 0.35 * pa * on); c.fill() }
          c.strokeStyle = rgba(a1, 0.13 * pa)
          c.stroke()
        }
      }
      break
    }
    case 4: {
      const step = Math.max(6, cell)
      c.lineWidth = Math.max(1, S * 0.002)
      for (let q = 0; q < n; q += 1) {
        let x = hash(q, 1) * w
        let y = hash(q, 2) * h
        const pts: Array<[number, number]> = [[x, y]]
        for (let s = 0; s < 6; s += 1) {
          if (s % 2) x += (hash(q * 7 + s, 3) - 0.5) * step * 8; else y += (hash(q * 7 + s, 4) - 0.5) * step * 8
          pts.push([x, y])
        }
        c.strokeStyle = rgba(a1, 0.18 * pa)
        c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.stroke()
        const f = (t * 0.3 + hash(q, 5)) % 1
        const seg = Math.min(pts.length - 2, Math.floor(f * (pts.length - 1)))
        const u = f * (pts.length - 1) - seg
        const [x0, y0] = pts[seg]!
        const [x1, y1] = pts[seg + 1]!
        c.fillStyle = rgba(a2, 0.8 * pa)
        c.beginPath(); c.arc(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, S * 0.004, 0, Math.PI * 2); c.fill()
        c.fillStyle = rgba(a1, 0.3 * pa)
        c.fillRect(pts[0]![0] - S * 0.004, pts[0]![1] - S * 0.004, S * 0.008, S * 0.008)
      }
      break
    }
    case 5: {
      halo(w / 2, h * 0.45, S * 0.8, glow)
      const step = Math.max(5, cell)
      for (let y = step / 2; y < h; y += step) {
        for (let x = step / 2; x < w; x += step) {
          const d = Math.hypot(x - w / 2, y - h * 0.45) / S
          const a = 0.08 + 0.22 * (0.5 + 0.5 * Math.sin(d * 9 - t * 2))
          c.fillStyle = rgba(a1, a * pa)
          c.beginPath(); c.arc(x, y, step * 0.12, 0, Math.PI * 2); c.fill()
        }
      }
      break
    }
    case 6: {
      for (let q = 0; q < n; q += 1) {
        const x = ((q + 0.5) / n) * w * 1.4 - w * 0.2 + Math.sin(t * 0.4 + q) * w * 0.03
        const bw = w * (0.04 + 0.05 * hash(q, 1))
        const g = c.createLinearGradient(0, 0, 0, h)
        g.addColorStop(0, `rgba(255,255,255,${0.7 * pa})`)
        g.addColorStop(0.6, rgba(q % 2 ? a1 : a2, 0.16 * pa))
        g.addColorStop(1, rgba(a2, 0))
        c.save()
        c.translate(x, 0)
        c.transform(1, 0, Math.tan(ang), 1, 0, 0)
        c.fillStyle = g
        c.fillRect(-bw / 2, 0, bw, h)
        c.restore()
      }
      break
    }
    case 7:
      for (let q = 0; q < n; q += 1) {
        const x = hash(q, 1) * w
        const y = hash(q, 2) * h * 0.9 + Math.sin(t * 0.8 + q) * S * 0.02
        cube(c, x, y, cell * (0.6 + 0.8 * hash(q, 3)), 0.5 + t * 0.2 * (q % 2 ? 1 : -1), q % 3 ? a1 : a2, clamp(0.55 * pa))
      }
      break
    case 8: {
      const g = c.createLinearGradient(0, hz - h * 0.3, 0, hz + h * 0.1)
      g.addColorStop(0, rgba(a2, 0))
      g.addColorStop(0.75, rgba(a2, 0.5 * glow))
      g.addColorStop(1, rgba('#FFFFFF', 0.9 * glow))
      c.fillStyle = g
      c.fillRect(0, hz - h * 0.3, w, h * 0.4)
      c.strokeStyle = rgba(a1, 0.5 * pa)
      c.lineWidth = Math.max(1, S * 0.003)
      line(c, 0, hz, w, hz)
      const sweep = ((t * 0.12) % 1) * w * 1.4 - w * 0.2
      halo(sweep, hz, S * 0.3, glow * 0.8)
      break
    }
    case 9:
      for (let q = 0; q < n; q += 1) {
        const x = ((q + 0.5) / n) * w
        const pw = (w / n) * 0.7
        const sh = 0.5 + 0.5 * Math.sin(t * 0.6 + q)
        c.fillStyle = rgba('#FFFFFF', 0.25 + 0.2 * sh)
        c.strokeStyle = rgba(a1, 0.22 * pa)
        c.beginPath(); c.moveTo(x - pw / 2, h * 0.12); c.lineTo(x + pw / 2, h * 0.08); c.lineTo(x + pw / 2, h * 0.86); c.lineTo(x - pw / 2, h * 0.9); c.closePath(); c.fill(); c.stroke()
        c.fillStyle = rgba(a2, 0.18 * pa * sh)
        c.fillRect(x - pw * 0.4, h * 0.2, pw * 0.1, h * 0.6)
      }
      break
    case 10: {
      const step = Math.max(8, cell)
      const off = (t * step * 0.3) % step
      for (let q = -h / step; q < (w + h) / step; q += 1) {
        line(c, q * step + off, 0, q * step + off - h * 1.73, h)
        line(c, q * step - off, 0, q * step - off + h * 1.73, h)
      }
      break
    }
    case 11:
      for (let q = 0; q < n; q += 1) {
        c.strokeStyle = rgba(q % 4 ? a1 : a2, (q % 4 ? 0.14 : 0.3) * pa)
        c.beginPath()
        for (let x = 0; x <= w; x += w / 60) {
          const y = (q / n) * h * 1.2 - h * 0.1 + Math.sin(x / w * 5 + q * 0.7 + t * 0.4) * h * 0.04 + Math.sin(x / w * 11 - q) * h * 0.015
          if (x) c.lineTo(x, y); else c.moveTo(x, y)
        }
        c.stroke()
      }
      break
    case 12:
      for (let q = 0; q < n; q += 1) {
        const f = (t * (0.05 + 0.08 * hash(q, 1)) + hash(q, 2)) % 1
        const x = hash(q, 3) * w + Math.sin(t + q) * S * 0.01
        const y = h * (1.05 - f * 1.1)
        c.fillStyle = rgba(q % 3 ? a1 : a2, 0.5 * pa * Math.sin(f * Math.PI))
        c.beginPath(); c.arc(x, y, Math.max(0.5, cell * (0.6 + hash(q, 4))), 0, Math.PI * 2); c.fill()
      }
      break
    case 13:
      for (let q = 0; q < n; q += 1) {
        const x = hash(q, 1) * w + Math.sin(t * 0.3 + q) * S * 0.04
        const y = hash(q, 2) * h + Math.cos(t * 0.25 + q) * S * 0.03
        const r = cell * (0.5 + hash(q, 3))
        const g = c.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, rgba(q % 3 === 0 ? a1 : q % 2 ? a2 : '#FFFFFF', (q % 3 === 0 ? 0.3 : 0.5) * pa))
        g.addColorStop(1, rgba(a2, 0))
        c.fillStyle = g
        c.fillRect(x - r, y - r, r * 2, r * 2)
      }
      break
    case 14:
      for (let q = 0; q < n; q += 1) {
        c.save()
        c.translate(w / 2, h / 2)
        c.rotate(ang)
        const y = ((q + 0.5) / n - 0.5) * h * 1.6 + Math.sin(t * 0.3 + q) * h * 0.05
        const g = c.createLinearGradient(0, y - h * 0.12, 0, y + h * 0.12)
        g.addColorStop(0, rgba(a2, 0))
        g.addColorStop(0.5, rgba(q % 2 ? a1 : a2, 0.22 * pa))
        g.addColorStop(1, rgba(a2, 0))
        c.fillStyle = g
        c.fillRect(-w, y - h * 0.12, w * 2, h * 0.24)
        c.restore()
      }
      break
    case 15:
      halo(w / 2, h * 0.45, S * 0.6, glow)
      for (let q = 0; q < n; q += 1) {
        const r = ((q + (t * 0.15) % 1) / n) * Math.hypot(w, h) * 0.6
        c.strokeStyle = rgba(a1, 0.22 * pa * (1 - q / n))
        c.lineWidth = Math.max(1, S * 0.003)
        c.beginPath(); c.ellipse(w / 2, h * 0.45, r, r * 0.8, 0, 0, Math.PI * 2); c.stroke()
      }
      break
    case 16:
      for (let q = 0; q < n; q += 1) {
        const sw = w * (0.9 - (q * 0.6) / n)
        const sh = h * 0.07
        const y = hz - q * sh * 1.05 + Math.sin(t * 0.8 + q) * S * 0.003
        c.fillStyle = rgba(mixColor('#FFFFFF', a1, 0.08 + q * 0.04), 0.9)
        c.fillRect(w / 2 - sw / 2, y - sh, sw, sh)
        c.fillStyle = rgba(a1, 0.18 * pa)
        c.fillRect(w / 2 - sw / 2, y - sh * 0.25, sw, sh * 0.25)
      }
      break
    case 17:
      for (let q = 0; q < n; q += 1) {
        c.beginPath()
        for (let x = 0; x <= w; x += w / 50) {
          const z = q / n
          const y = h * (0.45 + z * 0.55) + Math.sin(x / w * 6 + t * 0.8 + q * 0.5) * amp * (0.4 + z)
          if (x) c.lineTo(x, y); else c.moveTo(x, y)
        }
        c.strokeStyle = rgba(a1, (0.08 + 0.18 * (q / n)) * pa)
        c.stroke()
      }
      break
    case 18:
      for (let q = 0; q < n; q += 1) {
        const g = c.createLinearGradient(0, 0, w, 0)
        g.addColorStop(0, rgba(a2, 0))
        g.addColorStop(0.5, rgba(q % 2 ? a1 : a2, 0.28 * pa))
        g.addColorStop(1, rgba(a2, 0))
        c.fillStyle = g
        c.beginPath()
        for (let x = 0; x <= w; x += w / 40) {
          const y = h * (0.2 + q * 0.15) + Math.sin(x / w * 4 + t * 0.5 + q * 2) * amp
          if (x) c.lineTo(x, y); else c.moveTo(x, y)
        }
        for (let x = w; x >= 0; x -= w / 40) c.lineTo(x, h * (0.32 + q * 0.15) + Math.sin(x / w * 3 + t * 0.4 + q) * amp)
        c.closePath(); c.fill()
      }
      break
    default: {
      const step = Math.max(8, cell)
      c.strokeStyle = rgba(a1, 0.1 * pa)
      for (let x = 0; x < w; x += step) line(c, x, 0, x, h)
      for (let y = 0; y < h; y += step) line(c, 0, y, w, y)
      c.strokeStyle = rgba(a1, 0.22 * pa)
      for (let x = 0; x < w; x += step * 5) line(c, x, 0, x, h)
      for (let y = 0; y < h; y += step * 5) line(c, 0, y, w, y)
      const scan = ((t * 0.15) % 1) * h
      c.fillStyle = rgba(a2, 0.25 * pa)
      c.fillRect(0, scan, w, Math.max(2, S * 0.004))
      const label = strParam(k.v, 'label', 'AI FACTORY · BLUEPRINT')
      if (label) write(c, label, w - S * 0.04, h - S * 0.05, S * 0.025, w * 0.5, rgba(a1, 0.6), 700, 'right', 'cond')
    }
  }
}
