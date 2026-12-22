/**
 * 蓝光过场 trans-11…20 的画法（01–10 在 fxAdTrans.ts）。
 */
import { clamp, E, hash, mixColor, rgba } from './motionLib/kit'
import { numParam } from './motionParams'
import { panel } from './fxAdKit'
import { coverFace, dirVec, transSkin, type TransKit } from './fxAdTransKit'

export function paintTransB(k: TransKit, index: number): void {
  const { c, w, h, S, a, b, cover, q } = k
  const thick = numParam(k.v, 'thick', 1)
  switch (index) {
    case 10: {
      const f = a * (1 - b)
      for (const side of [-1, 1]) {
        const pw = (w / 2) * 1.03
        const x = w / 2 + side * (pw / 2 + (1 - f) * pw)
        panel(c, { x, y: h / 2, w: pw, h: h * 1.04, z: 0, yaw: side * (1 - f) * 0.5, pitch: 0, roll: 0, depth: S * 0.03 * thick }, transSkin(k), coverFace(k),
          { face: side < 0 ? k.face : mixColor(k.face, k.accent2, 0.15), alpha: clamp(f * 3) })
      }
      break
    }
    case 11: {
      const bw = w / Math.max(2, k.n)
      for (let i = 0; i < k.n; i += 1) {
        const lag = (i / k.n) * 0.4
        const fa = E.out3(clamp((a - lag) / 0.6))
        const fb = E.in3(clamp((b - lag) / 0.6))
        const up = i % 2 ? 1 : -1
        const y0 = up > 0 ? h * (1 - fa) : -h * (1 - fa)
        const y1 = up > 0 ? -h * fb : h * fb
        c.fillStyle = i % 3 === 1 ? mixColor(k.face, k.accent2, 0.25) : k.face
        c.fillRect(i * bw - 0.5, y0 + y1, bw + 1, h)
        c.fillStyle = rgba(k.accent, 0.7)
        c.fillRect(i * bw - 0.5, (up > 0 ? y0 + y1 : y0 + y1 + h) - S * 0.004, bw + 1, S * 0.008)
      }
      break
    }
    case 12: {
      const cols = Math.max(2, k.n)
      const step = w / cols
      const rows = Math.ceil(h / step) + 1
      for (let r = 0; r <= rows; r += 1) {
        for (let col = 0; col <= cols; col += 1) {
          const x = col * step
          const y = r * step
          const d = Math.hypot(x - w / 2, y - h / 2) / Math.hypot(w / 2, h / 2)
          const fa = clamp((a - d * 0.4) / 0.6)
          const fb = clamp((b - (1 - d) * 0.4) / 0.6)
          const sz = step * 0.75 * E.out3(fa) * (1 - E.in3(fb))
          if (sz <= 0.5) continue
          c.fillStyle = (r + col) % 2 ? k.face : mixColor(k.face, k.accent2, 0.2)
          c.beginPath(); c.moveTo(x, y - sz); c.lineTo(x + sz, y); c.lineTo(x, y + sz); c.lineTo(x - sz, y); c.closePath(); c.fill()
          c.strokeStyle = rgba(k.accent, 0.35)
          c.lineWidth = Math.max(1, S * 0.002)
          c.stroke()
        }
      }
      break
    }
    case 13: {
      const [dx, dy] = dirVec(k.dir)
      const qq = q <= k.pk ? (0.5 * q) / k.pk : 0.5 + (0.5 * (q - k.pk)) / (1 - k.pk)
      for (let i = 0; i < 3; i += 1) {
        const lag = i * 0.12
        const f = E.io3(clamp((qq - lag) / 0.64))
        const off = -1.2 + f * 2.4
        if (f <= 0 || f >= 1) continue
        const sz = i === 1 ? 1.08 : 0.78
        panel(c, { x: w / 2 + dx * off * w, y: h / 2 + dy * off * h, w: w * sz, h: h * sz, z: 0, yaw: dx * 0.25, pitch: -dy * 0.25, roll: dx * (i - 1) * 0.05, depth: S * 0.04 * thick },
          transSkin(k, 0.6), coverFace(k), { face: mixColor(k.face, k.accent2, i * 0.18) })
      }
      break
    }
    case 14: {
      for (let i = 0; i < k.n; i += 1) {
        const ang = hash(i, 1) * Math.PI * 2
        const far = Math.hypot(w, h) * (0.4 + 0.4 * hash(i, 2))
        const r = q < 0.5 ? far * (1 - a) : far * b
        const x = w / 2 + Math.cos(ang) * r
        const y = h / 2 + Math.sin(ang) * r
        c.fillStyle = rgba(i % 3 ? k.accent : k.accent2, 0.9)
        c.beginPath(); c.arc(x, y, S * (0.004 + 0.006 * hash(i, 3)), 0, Math.PI * 2); c.fill()
      }
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6 * cover)
      g.addColorStop(0, rgba('#FFFFFF', clamp(cover * k.glow)))
      g.addColorStop(0.7, rgba(k.face, clamp(cover * 0.9)))
      g.addColorStop(1, rgba(k.face, 0))
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      break
    }
    case 15: {
      const [dx, dy] = dirVec(k.dir)
      const u0 = q < 0.5 ? 0 : b
      const u1 = q < 0.5 ? a : 1
      const along = (u: number): number => (dx > 0 ? w * u : dx < 0 ? w * (1 - u) : dy > 0 ? h * u : h * (1 - u))
      const p0 = along(u0)
      const p1 = along(u1)
      c.fillStyle = k.face
      if (dx) c.fillRect(Math.min(p0, p1), 0, Math.abs(p1 - p0), h)
      else c.fillRect(0, Math.min(p0, p1), w, Math.abs(p1 - p0))
      c.fillStyle = rgba(k.accent, 0.85)
      for (const p of [p0, p1]) {
        if (p <= 0.5 || p >= (dx ? w : h) - 0.5) continue
        if (dx) c.fillRect(p - S * 0.006, 0, S * 0.012, h)
        else c.fillRect(0, p - S * 0.006, w, S * 0.012)
      }
      break
    }
    case 16: {
      const bh = h / Math.max(2, k.n)
      for (let i = 0; i < k.n; i += 1) {
        const lag = (i / k.n) * 0.3
        const f = clamp((cover - lag * (1 - cover)) * 1.05)
        c.fillStyle = i % 2 ? mixColor(k.face, k.accent2, 0.2) : k.face
        c.beginPath()
        const y = i * bh
        for (let x = 0; x <= w; x += w / 40) {
          const yy = y + bh * (1 - f) * 0.5 + Math.sin(x / w * 8 + q * 10 + i) * bh * 0.12 * (1 - f)
          if (x) c.lineTo(x, yy); else c.moveTo(x, yy)
        }
        for (let x = w; x >= 0; x -= w / 40) c.lineTo(x, y + bh - bh * (1 - f) * 0.5 + Math.sin(x / w * 8 - q * 10 + i) * bh * 0.12 * (1 - f))
        c.closePath(); c.fill()
        c.strokeStyle = rgba(k.accent, 0.5 * (1 - f) + 0.1)
        c.lineWidth = Math.max(1, S * 0.003)
        c.stroke()
      }
      break
    }
    case 17: {
      const pitch = q < 0.5 ? (1 - a) * 1.45 : -b * 1.45
      const y = q < 0.5 ? h / 2 + (1 - a) * h * 0.55 : h / 2 - b * h * 0.55
      panel(c, { x: w / 2, y, w: w * 1.08, h: h * 1.08, z: 0, yaw: 0, pitch, roll: 0, depth: 0 }, transSkin(k), (g, fw, fh) => {
        g.fillStyle = k.face
        g.fillRect(0, 0, fw, fh)
        g.strokeStyle = rgba(k.accent, 0.35)
        g.lineWidth = Math.max(1, fw * 0.002)
        g.beginPath()
        for (let i = 0; i <= k.n; i += 1) { g.moveTo((fw * i) / k.n, 0); g.lineTo((fw * i) / k.n, fh) }
        for (let i = 0; i <= k.n * 0.6; i += 1) { g.moveTo(0, (fh * i) / (k.n * 0.6)); g.lineTo(fw, (fh * i) / (k.n * 0.6)) }
        g.stroke()
      }, { flat: true })
      break
    }
    case 18: {
      const cols = Math.max(2, k.n)
      const cw = w / cols
      const rows = Math.max(1, Math.round(h / cw))
      const ch = h / rows
      for (let r = 0; r < rows; r += 1) {
        for (let col = 0; col < cols; col += 1) {
          const id = r * cols + col
          const lag = hash(id, 1) * 0.35
          const fa = E.out3(clamp((a - lag) / 0.65))
          const fb = E.in3(clamp((b - lag) / 0.65))
          if (fa <= 0 || fb >= 1) continue
          const away = (1 - fa) + fb
          const ang = hash(id, 2) * Math.PI * 2
          panel(c, {
            x: cw * (col + 0.5) + Math.cos(ang) * away * w * 0.5, y: ch * (r + 0.5) + Math.sin(ang) * away * h * 0.5,
            w: cw * 1.03 * (1 - away * 0.4), h: ch * 1.03 * (1 - away * 0.4), z: 0, yaw: (hash(id, 3) - 0.5) * away * 2, pitch: (hash(id, 4) - 0.5) * away * 2, roll: (hash(id, 5) - 0.5) * away, depth: Math.min(cw, ch) * 0.08 * thick
          }, transSkin(k, 0.3), undefined, { face: (r + col) % 2 ? k.face : mixColor(k.face, k.accent2, 0.18), alpha: clamp(1.2 - away) })
        }
      }
      break
    }
    default: {
      const R = Math.hypot(w, h)
      const arm = R * (q < 0.5 ? a : 1)
      const thin = q < 0.5 ? S * 0.12 + (R - S * 0.12) * E.in2(a) : R * (1 - b)
      c.fillStyle = k.face
      c.fillRect(w / 2 - arm / 2, h / 2 - thin / 2, arm, thin)
      c.fillRect(w / 2 - thin / 2, h / 2 - arm / 2, thin, arm)
      c.strokeStyle = rgba(k.accent, 0.7)
      c.lineWidth = Math.max(1, S * 0.004)
      c.strokeRect(w / 2 - arm / 2, h / 2 - thin / 2, arm, thin)
      c.strokeRect(w / 2 - thin / 2, h / 2 - arm / 2, thin, arm)
      if (k.glow > 0) {
        c.fillStyle = rgba(k.accent2, 0.5 * clamp(k.glow) * Math.sin(Math.PI * q))
        c.fillRect(w / 2 - arm / 2, h / 2 - S * 0.004, arm, S * 0.008)
        c.fillRect(w / 2 - S * 0.004, h / 2 - arm / 2, S * 0.008, arm)
      }
    }
  }
}
