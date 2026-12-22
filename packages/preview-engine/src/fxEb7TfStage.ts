/**
 * 三维动效 风格18「3D 科技金融卡」的舞台底：网格地台 / 深空 / 城市光斑 / 蓝图 / 金色流光 / 纯色。
 * 整屏版式、分屏里卡片那一半、主画面缩成小窗后露出来的底，动效版「底 = 整屏舞台」也用它。
 * 底色 color、主色 / 辅色跟卡片走；flow = 流动速度（0 = 不动）。
 */
import { clamp, fract, hash, mixColor, rgba, TAU } from './motionLib/kit'

export const TF_STAGES: Array<[string, string]> = [
  ['grid', '网格地台'],
  ['space', '深空'],
  ['city', '城市光斑'],
  ['blueprint', '蓝图'],
  ['gold', '金色流光'],
  ['plain', '纯色']
]

export type StageO = { color: string; accent: string; accent2: string; flow: number; t: number }

function vignette(c: CanvasRenderingContext2D, W: number, H: number, a: number): void {
  const g = c.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.75)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, `rgba(0,0,0,${a})`)
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
}

function grid(c: CanvasRenderingContext2D, W: number, H: number, o: StageO): void {
  const P = H > W * 1.08
  const hy = H * (P ? 0.6 : 0.58)
  const sky = c.createLinearGradient(0, 0, 0, hy)
  sky.addColorStop(0, mixColor(o.color, '#000000', 0.35))
  sky.addColorStop(1, mixColor(o.color, o.accent, 0.16))
  c.fillStyle = sky
  c.fillRect(0, 0, W, hy + 1)
  const floor = c.createLinearGradient(0, hy, 0, H)
  floor.addColorStop(0, mixColor(o.color, o.accent, 0.1))
  floor.addColorStop(1, mixColor(o.color, '#000000', 0.45))
  c.fillStyle = floor
  c.fillRect(0, hy, W, H - hy)
  c.save()
  c.beginPath()
  c.rect(0, hy, W, H - hy)
  c.clip()
  const S = Math.min(W, H)
  c.lineWidth = Math.max(1, S * 0.0016)
  const vx = W / 2
  for (let i = -16; i <= 16; i += 1) {
    const g = c.createLinearGradient(0, hy, 0, H)
    g.addColorStop(0, rgba(o.accent, 0))
    g.addColorStop(1, rgba(o.accent, 0.42))
    c.strokeStyle = g
    c.beginPath()
    c.moveTo(vx + i * W * 0.004, hy)
    c.lineTo(vx + i * W * 0.11, H)
    c.stroke()
  }
  const ph = fract(o.t * o.flow * 0.35)
  for (let j = 0; j < 14; j += 1) {
    const z = j + 1 - ph
    const y = hy + (H - hy) / (1 + z * 0.55)
    c.strokeStyle = rgba(o.accent, clamp(0.45 / (0.6 + z * 0.35), 0, 0.5))
    c.beginPath()
    c.moveTo(0, y)
    c.lineTo(W, y)
    c.stroke()
  }
  c.restore()
  const glow = c.createLinearGradient(0, hy - S * 0.16, 0, hy + S * 0.06)
  glow.addColorStop(0, rgba(o.accent, 0))
  glow.addColorStop(0.75, rgba(o.accent, 0.28))
  glow.addColorStop(1, rgba(o.accent2, 0))
  c.fillStyle = glow
  c.fillRect(0, hy - S * 0.16, W, S * 0.22)
  vignette(c, W, H, 0.5)
}

function space(c: CanvasRenderingContext2D, W: number, H: number, o: StageO): void {
  const S = Math.min(W, H)
  const g = c.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.8)
  g.addColorStop(0, mixColor(o.color, o.accent2, 0.3))
  g.addColorStop(1, mixColor(o.color, '#000000', 0.4))
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  const drift = o.t * o.flow
  const blobs: Array<[number, number, string]> = [[0.25, 0.3, o.accent], [0.75, 0.6, o.accent2], [0.5, 0.85, o.accent]]
  blobs.forEach(([bx, by, col], i) => {
    const x = W * (bx + 0.05 * Math.sin(drift * 0.12 + i * 2))
    const y = H * (by + 0.04 * Math.cos(drift * 0.1 + i))
    const r = S * (0.45 + 0.08 * i)
    const b = c.createRadialGradient(x, y, 0, x, y, r)
    b.addColorStop(0, rgba(col, 0.2))
    b.addColorStop(1, rgba(col, 0))
    c.fillStyle = b
    c.fillRect(0, 0, W, H)
  })
  for (let i = 0; i < 140; i += 1) {
    const x = hash(i, 1) * W
    const y = fract(hash(i, 2) + drift * 0.004 * (0.3 + hash(i, 3))) * H
    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(drift * 1.6 + i * 1.7))
    const r = S * (0.0012 + 0.0022 * hash(i, 4))
    c.fillStyle = `rgba(255,255,255,${(0.25 + 0.6 * tw * hash(i, 5)).toFixed(3)})`
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  vignette(c, W, H, 0.45)
}

function city(c: CanvasRenderingContext2D, W: number, H: number, o: StageO): void {
  const S = Math.min(W, H)
  const g = c.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, mixColor(o.color, '#000000', 0.3))
  g.addColorStop(1, mixColor(o.color, o.accent2, 0.18))
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  const cols = [o.accent, o.accent2, '#FFB86B']
  for (let i = 0; i < 30; i += 1) {
    const r = S * (0.03 + 0.09 * hash(i, 7))
    const x = hash(i, 8) * W
    const y = (fract(hash(i, 9) - o.t * o.flow * 0.012 * (0.4 + hash(i, 10))) * 1.2 - 0.1) * H
    const col = cols[i % 3]
    const a = 0.1 + 0.22 * hash(i, 11)
    const b = c.createRadialGradient(x, y, r * 0.2, x, y, r)
    b.addColorStop(0, rgba(col, a))
    b.addColorStop(0.8, rgba(col, a * 0.7))
    b.addColorStop(1, rgba(col, 0))
    c.fillStyle = b
    c.beginPath()
    c.arc(x, y, r, 0, TAU)
    c.fill()
  }
  vignette(c, W, H, 0.55)
}

function blueprint(c: CanvasRenderingContext2D, W: number, H: number, o: StageO): void {
  const S = Math.min(W, H)
  const base = mixColor(o.color, '#164A96', 0.62)
  const g = c.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, base)
  g.addColorStop(1, mixColor(base, '#000000', 0.35))
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  const step = S * 0.03
  const off = (o.t * o.flow * S * 0.012) % (step * 5)
  c.lineWidth = Math.max(1, S * 0.001)
  for (let pass = 0; pass < 2; pass += 1) {
    const sp = pass ? step * 5 : step
    c.strokeStyle = `rgba(255,255,255,${pass ? 0.16 : 0.06})`
    c.beginPath()
    for (let x = -off; x < W; x += sp) {
      c.moveTo(x, 0)
      c.lineTo(x, H)
    }
    for (let y = -off; y < H; y += sp) {
      c.moveTo(0, y)
      c.lineTo(W, y)
    }
    c.stroke()
  }
  c.strokeStyle = rgba(o.accent, 0.35)
  c.lineWidth = Math.max(1, S * 0.0018)
  const marks: Array<[number, number, number]> = [[0.18, 0.22, 0.09], [0.82, 0.3, 0.06], [0.7, 0.78, 0.11], [0.26, 0.74, 0.05]]
  for (const [mx, my, mr] of marks) {
    const x = mx * W - off * 0.5
    const y = my * H
    c.beginPath()
    c.arc(x, y, mr * S, 0, TAU)
    c.moveTo(x - mr * S * 1.4, y)
    c.lineTo(x + mr * S * 1.4, y)
    c.moveTo(x, y - mr * S * 1.4)
    c.lineTo(x, y + mr * S * 1.4)
    c.stroke()
  }
  vignette(c, W, H, 0.35)
}

function gold(c: CanvasRenderingContext2D, W: number, H: number, o: StageO): void {
  const S = Math.min(W, H)
  const g = c.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, mixColor(o.color, '#000000', 0.25))
  g.addColorStop(1, mixColor(o.color, o.accent, 0.12))
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  const ph = o.t * o.flow * 0.35
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 5; i += 1) {
    const y0 = H * (0.22 + i * 0.14)
    for (let pass = 0; pass < 3; pass += 1) {
      c.strokeStyle = rgba(i % 2 ? o.accent2 : o.accent, [0.05, 0.08, 0.22][pass] * (i % 2 ? 0.6 : 1))
      c.lineWidth = S * [0.05, 0.02, 0.004][pass]
      c.beginPath()
      for (let k = 0; k <= 40; k += 1) {
        const x = (k / 40) * W
        const y = y0 + Math.sin((k / 40) * TAU * 1.1 + ph + i * 1.3) * H * 0.05 + Math.sin((k / 40) * TAU * 2.3 - ph * 0.7 + i) * H * 0.015
        if (k) c.lineTo(x, y)
        else c.moveTo(x, y)
      }
      c.stroke()
    }
  }
  for (let i = 0; i < 40; i += 1) {
    const x = fract(hash(i, 21) + o.t * o.flow * 0.01 * (0.5 + hash(i, 22))) * W
    const y = hash(i, 23) * H
    const r = S * (0.0015 + 0.003 * hash(i, 24))
    c.fillStyle = rgba(o.accent, 0.35 + 0.4 * Math.abs(Math.sin(o.t * o.flow * 1.4 + i)))
    c.beginPath()
    c.arc(x, y, r, 0, TAU)
    c.fill()
  }
  c.restore()
  vignette(c, W, H, 0.5)
}

function plain(c: CanvasRenderingContext2D, W: number, H: number, o: StageO): void {
  const g = c.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, mixColor(o.color, '#FFFFFF', 0.06))
  g.addColorStop(1, mixColor(o.color, '#000000', 0.3))
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  vignette(c, W, H, 0.3)
}

const PAINT: Record<string, (c: CanvasRenderingContext2D, W: number, H: number, o: StageO) => void> = { grid, space, city, blueprint, gold, plain }

/** 铺满 (0, 0, W, H) 的舞台底 */
export function paintStage(c: CanvasRenderingContext2D, W: number, H: number, kind: string, o: StageO): void {
  c.save()
  ;(PAINT[kind] ?? grid)(c, W, H, { ...o, flow: Math.max(0, o.flow) })
  c.restore()
}
