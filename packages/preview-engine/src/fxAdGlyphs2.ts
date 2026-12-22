/**
 * 蓝阶实验室技术图解的第二批小图（训练、推理、提示词、数据集、智能体、多模态、AI 工厂、应用、机器人、开源）。
 * 和 fxAdGlyphs.ts 同一套约定：1×1 单位方格、t 是秒、颜色只取皮肤里的 accent / accent2。
 */
import { rgba } from './motionLib/kit'
import type { Ctx, Skin } from './fxAdKit'

type GlyphPaint = (g: Ctx, t: number, sk: Skin) => void

const line = (g: Ctx, pts: Array<[number, number]>): void => {
  g.beginPath()
  g.moveTo(pts[0]![0], pts[0]![1])
  for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i]![0], pts[i]![1])
  g.stroke()
}
const disc = (g: Ctx, x: number, y: number, r: number): void => {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fill()
}
const box = (g: Ctx, x: number, y: number, w: number, h: number, fill: string, stroke?: string): void => {
  g.fillStyle = fill
  g.fillRect(x, y, w, h)
  if (stroke) {
    g.strokeStyle = stroke
    g.strokeRect(x, y, w, h)
  }
}
const wave = (t: number, i: number, speed = 3): number => 0.5 + 0.5 * Math.sin(t * speed - i)

export const GLYPHS_B: Record<string, GlyphPaint> = {
  loss: (g, t, sk) => {
    g.strokeStyle = rgba(sk.accent, 0.35)
    line(g, [[0.1, 0.1], [0.1, 0.88], [0.92, 0.88]])
    const k = (t * 0.3) % 1
    g.strokeStyle = sk.accent
    g.beginPath()
    for (let i = 0; i <= 40; i += 1) {
      const x = i / 40
      if (x > k + 0.02) break
      const y = 0.22 + 0.58 * (1 - Math.exp(-x * 4.2)) + Math.sin(x * 37) * 0.025 * (1 - x)
      const px = 0.12 + x * 0.78
      const py = 0.98 - y
      if (i === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    g.stroke()
    g.fillStyle = sk.accent2
    const yk = 0.22 + 0.58 * (1 - Math.exp(-k * 4.2))
    disc(g, 0.12 + k * 0.78, 0.98 - yk, 0.03)
    g.strokeStyle = rgba(sk.accent2, 0.8)
    g.setLineDash([0.03, 0.03])
    line(g, [[0.12, 0.2], [0.92, 0.2]])
    g.setLineDash([])
  },
  inference: (g, t, sk) => {
    box(g, 0.06, 0.38, 0.22, 0.24, rgba(sk.accent2, 0.35), sk.accent)
    box(g, 0.39, 0.26, 0.22, 0.48, rgba(sk.accent, 0.2), sk.accent)
    box(g, 0.72, 0.38, 0.22, 0.24, rgba(sk.accent2, 0.35), sk.accent)
    for (let i = 0; i < 4; i += 1) {
      g.fillStyle = rgba(sk.accent, 0.3 + 0.7 * wave(t, i, 6))
      g.fillRect(0.43, 0.31 + i * 0.105, 0.14, 0.07)
    }
    g.strokeStyle = sk.accent
    line(g, [[0.28, 0.5], [0.39, 0.5]]); line(g, [[0.61, 0.5], [0.72, 0.5]])
    const k = (t * 0.8) % 1
    g.fillStyle = sk.accent2
    disc(g, k < 0.5 ? 0.17 + k * 2 * 0.22 : 0.39, 0.5, 0.025)
    disc(g, k >= 0.5 ? 0.61 + (k - 0.5) * 2 * 0.22 : 0.61, 0.5, k >= 0.5 ? 0.025 : 0)
    g.fillStyle = sk.accent
    for (let i = 0; i < 3; i += 1) g.fillRect(0.75, 0.44 + i * 0.05, 0.16 * (k > 0.6 + i * 0.12 ? 1 : 0.3), 0.025)
  },
  prompt: (g, t, sk) => {
    box(g, 0.08, 0.16, 0.84, 0.68, rgba(sk.accent2, 0.18), sk.accent)
    g.fillStyle = sk.accent
    g.fillRect(0.08, 0.16, 0.84, 0.1)
    for (let i = 0; i < 3; i += 1) {
      g.fillStyle = rgba('#FFFFFF', 0.9)
      disc(g, 0.13 + i * 0.05, 0.21, 0.014)
    }
    const typed = Math.floor((t * 6) % 22)
    g.fillStyle = sk.accent
    g.strokeStyle = sk.accent
    line(g, [[0.12, 0.36], [0.16, 0.4], [0.12, 0.44]])
    for (let i = 0; i < Math.min(typed, 11); i += 1) g.fillRect(0.21 + i * 0.058, 0.37, 0.04, 0.06)
    for (let i = 0; i < Math.max(0, typed - 11); i += 1) g.fillRect(0.13 + i * 0.058, 0.53, 0.04, 0.06)
    if (Math.floor(t * 2.4) % 2 === 0) g.fillRect(typed < 11 ? 0.21 + typed * 0.058 : 0.13 + (typed - 11) * 0.058, typed < 11 ? 0.36 : 0.52, 0.012, 0.08)
    g.fillStyle = rgba(sk.accent2, 0.75)
    g.fillRect(0.64, 0.68, 0.22, 0.09)
  },
  dataset: (g, t, sk) => {
    for (let k = 0; k < 4; k += 1) {
      const y = 0.68 - k * 0.15
      g.fillStyle = rgba(k % 2 ? sk.accent2 : sk.accent, 0.25 + 0.15 * k)
      g.beginPath()
      g.ellipse(0.5, y, 0.32, 0.075, 0, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = sk.accent
      g.stroke()
    }
    for (let i = 0; i < 6; i += 1) {
      const k = (t * 0.5 + i / 6) % 1
      const x = 0.12 + (i % 3) * 0.38
      g.fillStyle = rgba(sk.accent, 1 - k)
      g.fillRect(x - 0.03, 0.06 + k * 0.32, 0.06, 0.045)
    }
  },
  agent: (g, t, sk) => {
    const steps: Array<[number, number]> = [[0.5, 0.14], [0.86, 0.5], [0.5, 0.86], [0.14, 0.5]]
    g.strokeStyle = rgba(sk.accent, 0.5)
    g.beginPath()
    g.arc(0.5, 0.5, 0.36, 0, Math.PI * 2)
    g.stroke()
    const on = Math.floor((t * 1.1) % 4)
    steps.forEach(([x, y], i) => {
      g.fillStyle = i === on ? sk.accent : rgba(sk.accent2, 0.6)
      g.fillRect(x - 0.08, y - 0.08, 0.16, 0.16)
    })
    const a = ((t * 1.1) % 4) / 4 * Math.PI * 2 - Math.PI / 2
    g.fillStyle = sk.accent2
    disc(g, 0.5 + Math.cos(a) * 0.36, 0.5 + Math.sin(a) * 0.36, 0.03)
    g.fillStyle = rgba(sk.accent, 0.25)
    disc(g, 0.5, 0.5, 0.12)
    g.fillStyle = sk.accent
    disc(g, 0.5, 0.5, 0.05 + 0.015 * Math.sin(t * 4))
  },
  multimodal: (g, t, sk) => {
    box(g, 0.06, 0.1, 0.26, 0.2, rgba(sk.accent2, 0.4), sk.accent)
    g.strokeStyle = sk.accent
    line(g, [[0.09, 0.26], [0.16, 0.18], [0.21, 0.23], [0.26, 0.15], [0.29, 0.26]])
    g.beginPath()
    for (let i = 0; i <= 12; i += 1) {
      const x = 0.06 + i * 0.022
      const y = 0.5 + Math.sin(i * 1.3 + t * 5) * 0.06
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.stroke()
    for (let i = 0; i < 3; i += 1) g.fillRect(0.06, 0.72 + i * 0.06, 0.26 - i * 0.05, 0.03)
    for (let i = 0; i < 3; i += 1) {
      const k = (t * 0.9 + i / 3) % 1
      g.fillStyle = rgba(sk.accent2, 1 - k * 0.6)
      disc(g, 0.34 + k * 0.28, [0.2, 0.5, 0.8][i]! + ([0.3, 0, -0.3][i]!) * k, 0.02)
    }
    g.fillStyle = rgba(sk.accent, 0.25)
    disc(g, 0.76, 0.5, 0.18)
    g.fillStyle = sk.accent
    disc(g, 0.76, 0.5, 0.08 + 0.02 * wave(t, 0, 4))
  },
  factory: (g, t, sk) => {
    g.fillStyle = rgba(sk.accent, 0.22)
    g.beginPath()
    g.moveTo(0.06, 0.86); g.lineTo(0.06, 0.48); g.lineTo(0.26, 0.36); g.lineTo(0.26, 0.48); g.lineTo(0.46, 0.36)
    g.lineTo(0.46, 0.48); g.lineTo(0.66, 0.36); g.lineTo(0.66, 0.2); g.lineTo(0.78, 0.2); g.lineTo(0.78, 0.48); g.lineTo(0.94, 0.48); g.lineTo(0.94, 0.86)
    g.closePath()
    g.fill()
    g.strokeStyle = sk.accent
    g.stroke()
    for (let i = 0; i < 5; i += 1) {
      g.fillStyle = rgba(sk.accent2, 0.35 + 0.6 * wave(t, i, 5))
      g.fillRect(0.12 + i * 0.16, 0.6, 0.1, 0.12)
    }
    for (let i = 0; i < 4; i += 1) {
      const k = (t * 0.45 + i / 4) % 1
      g.fillStyle = rgba(sk.accent, 0.8 * (1 - k))
      g.fillRect(0.69 + Math.sin(k * 6 + i) * 0.03, 0.14 - k * 0.13, 0.06, 0.04)
    }
  },
  app: (g, t, sk) => {
    box(g, 0.28, 0.06, 0.44, 0.88, rgba(sk.accent2, 0.15), sk.accent)
    g.fillStyle = sk.accent
    g.fillRect(0.44, 0.1, 0.12, 0.025)
    for (let i = 0; i < 6; i += 1) {
      const x = 0.33 + (i % 2) * 0.18
      const y = 0.2 + Math.floor(i / 2) * 0.2
      const on = Math.floor(t * 1.4) % 6 === i
      g.fillStyle = on ? sk.accent : rgba(sk.accent, 0.3)
      g.fillRect(x, y, 0.16, 0.16)
    }
    g.fillStyle = rgba(sk.accent2, 0.8)
    g.fillRect(0.33, 0.82, 0.34, 0.06)
  },
  robot: (g, t, sk) => {
    const swing = Math.sin(t * 2) * 0.35
    g.fillStyle = rgba(sk.accent, 0.3)
    g.fillRect(0.2, 0.82, 0.3, 0.08)
    g.strokeStyle = sk.accent
    g.lineWidth = 0.05
    const j1: [number, number] = [0.35, 0.78]
    const a1 = -1.2 + swing * 0.5
    const j2: [number, number] = [j1[0] + Math.cos(a1) * 0.3, j1[1] + Math.sin(a1) * 0.3]
    const a2 = a1 + 1.1 + swing
    const j3: [number, number] = [j2[0] + Math.cos(a2) * 0.26, j2[1] + Math.sin(a2) * 0.26]
    line(g, [j1, j2, j3])
    g.lineWidth = 0.022
    g.fillStyle = sk.accent2
    for (const [x, y] of [j1, j2]) disc(g, x, y, 0.04)
    g.strokeStyle = sk.accent2
    line(g, [[j3[0] - 0.05, j3[1] + 0.04], [j3[0], j3[1]], [j3[0] + 0.05, j3[1] + 0.04]])
    box(g, 0.68, 0.7, 0.18, 0.14, rgba(sk.accent2, 0.5), sk.accent)
  },
  open: (g, t, sk) => {
    g.strokeStyle = sk.accent
    g.lineWidth = 0.035
    line(g, [[0.3, 0.3], [0.12, 0.5], [0.3, 0.7]])
    line(g, [[0.7, 0.3], [0.88, 0.5], [0.7, 0.7]])
    line(g, [[0.56, 0.22], [0.44, 0.78]])
    g.lineWidth = 0.022
    for (let i = 0; i < 5; i += 1) {
      const a = t * 0.8 + (i / 5) * Math.PI * 2
      g.fillStyle = rgba(i % 2 ? sk.accent2 : sk.accent, 0.75)
      disc(g, 0.5 + Math.cos(a) * 0.42, 0.5 + Math.sin(a) * 0.42, 0.035)
    }
  }
}
