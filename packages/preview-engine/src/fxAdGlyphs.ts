/**
 * 蓝阶实验室的技术图解小图（画在卡面上，跟着卡面一起倾斜）。全部在 1×1 的单位方格里画，按短边等比放大，t 是秒（循环动画）。
 */
import { clamp, rgba } from './motionLib/kit'
import type { Ctx, Skin } from './fxAdKit'
import { GLYPHS_B } from './fxAdGlyphs2'

export type GlyphPaint = (g: Ctx, t: number, sk: Skin) => void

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
const wave = (t: number, i: number, speed = 3): number => 0.5 + 0.5 * Math.sin(t * speed - i)

export const GLYPHS_A: Record<string, GlyphPaint> = {
  energy: (g, t, sk) => {
    g.strokeStyle = sk.accent
    line(g, [[0.06, 0.6], [0.26, 0.6], [0.4, 0.22], [0.52, 0.74], [0.63, 0.42], [0.94, 0.42]])
    g.fillStyle = rgba(sk.accent2, 0.5)
    g.fillRect(0.06, 0.82, 0.88, 0.05)
    g.fillStyle = sk.accent
    g.fillRect(0.06, 0.82, 0.88 * (0.25 + 0.75 * wave(t, 0, 1.6)), 0.05)
    disc(g, 0.06 + 0.88 * ((t * 0.7) % 1), 0.6 - 0.18 * Math.max(0, Math.sin(((t * 0.7) % 1) * 6.28)), 0.03)
  },
  gpu: (g, t, sk) => {
    g.strokeStyle = sk.accent
    g.strokeRect(0.28, 0.28, 0.44, 0.44)
    for (let i = 0; i < 4; i += 1) {
      const v = 0.33 + i * 0.113
      line(g, [[v, 0.14], [v, 0.28]]); line(g, [[v, 0.72], [v, 0.86]])
      line(g, [[0.14, v], [0.28, v]]); line(g, [[0.72, v], [0.86, v]])
    }
    for (let i = 0; i < 9; i += 1) {
      g.fillStyle = rgba(i % 2 ? sk.accent2 : sk.accent, 0.3 + 0.65 * wave(t, i * 0.7, 6))
      g.fillRect(0.34 + (i % 3) * 0.113, 0.34 + Math.floor(i / 3) * 0.113, 0.085, 0.085)
    }
  },
  hbm: (g, t, sk) => {
    g.strokeStyle = sk.accent
    g.strokeRect(0.36, 0.34, 0.28, 0.32)
    g.fillStyle = rgba(sk.accent, 0.2)
    g.fillRect(0.36, 0.34, 0.28, 0.32)
    for (const side of [0.1, 0.72]) {
      for (let i = 0; i < 4; i += 1) {
        g.fillStyle = rgba(sk.accent2, 0.45 + 0.4 * wave(t, i + side * 9, 4))
        g.fillRect(side, 0.26 + i * 0.13, 0.18, 0.09)
        g.strokeRect(side, 0.26 + i * 0.13, 0.18, 0.09)
      }
    }
    const k = (t * 1.4) % 1
    g.fillStyle = sk.accent
    disc(g, 0.28 + k * 0.08, 0.5, 0.022)
    disc(g, 0.72 - k * 0.08, 0.5, 0.022)
  },
  rack: (g, t, sk) => {
    g.strokeStyle = sk.accent
    for (let col = 0; col < 3; col += 1) {
      const x = 0.1 + col * 0.29
      g.strokeRect(x, 0.12, 0.22, 0.76)
      for (let r = 0; r < 6; r += 1) {
        g.fillStyle = rgba(sk.accent, 0.18)
        g.fillRect(x + 0.025, 0.16 + r * 0.118, 0.17, 0.08)
        g.fillStyle = rgba(sk.accent2, 0.3 + 0.7 * wave(t, col * 2 + r, 7))
        disc(g, x + 0.17, 0.2 + r * 0.118, 0.014)
      }
    }
  },
  link: (g, t, sk) => {
    const nodes: Array<[number, number]> = [[0.18, 0.25], [0.5, 0.15], [0.82, 0.25], [0.18, 0.75], [0.5, 0.85], [0.82, 0.75], [0.5, 0.5]]
    g.strokeStyle = rgba(sk.accent, 0.55)
    for (let i = 0; i < 6; i += 1) line(g, [nodes[i]!, nodes[6]!])
    line(g, [nodes[0]!, nodes[1]!, nodes[2]!]); line(g, [nodes[3]!, nodes[4]!, nodes[5]!])
    for (let i = 0; i < 6; i += 1) {
      const k = (t * 0.9 + i / 6) % 1
      const a = nodes[i]!, b = nodes[6]!
      g.fillStyle = sk.accent2
      disc(g, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0.02)
    }
    g.fillStyle = sk.accent
    for (const [x, y] of nodes) {
      g.fillRect(x - 0.045, y - 0.045, 0.09, 0.09)
    }
  },
  cool: (g, t, sk) => {
    g.strokeStyle = sk.accent
    g.strokeRect(0.2, 0.3, 0.6, 0.4)
    for (let i = 0; i < 5; i += 1) line(g, [[0.28 + i * 0.11, 0.36], [0.28 + i * 0.11, 0.64]])
    for (let i = 0; i < 6; i += 1) {
      const k = (t * 0.6 + i / 6) % 1
      g.fillStyle = rgba(sk.accent2, 1 - k)
      disc(g, 0.12 + k * 0.76, 0.18 + Math.sin(k * 6.28 + i) * 0.03, 0.022)
      g.fillStyle = rgba(sk.accent, k)
      disc(g, 0.88 - k * 0.76, 0.82 + Math.sin(k * 6.28 + i) * 0.03, 0.022)
    }
  },
  neural: (g, t, sk) => {
    const cols = [[0.2, 0.5, 0.8], [0.3, 0.7], [0.2, 0.5, 0.8], [0.5]]
    const xs = [0.12, 0.38, 0.64, 0.9]
    g.strokeStyle = rgba(sk.accent, 0.4)
    for (let c = 0; c < 3; c += 1) for (const a of cols[c]!) for (const b of cols[c + 1]!) line(g, [[xs[c]!, a], [xs[c + 1]!, b]])
    let i = 0
    for (let c = 0; c < 4; c += 1) {
      for (const y of cols[c]!) {
        g.fillStyle = rgba(c % 2 ? sk.accent2 : sk.accent, 0.4 + 0.6 * wave(t, i * 0.8 - c * 1.2, 5))
        disc(g, xs[c]!, y, 0.055)
        i += 1
      }
    }
  },
  attention: (g, t, sk) => {
    const n = 6
    for (let r = 0; r < n; r += 1) {
      for (let c2 = 0; c2 < n; c2 += 1) {
        const v = c2 > r ? 0.06 : 0.15 + 0.8 * Math.pow(wave(t * 0.8, r * 1.3 + c2 * 0.7, 3), 3)
        g.fillStyle = rgba(sk.accent, v)
        g.fillRect(0.1 + c2 * 0.135, 0.1 + r * 0.135, 0.12, 0.12)
      }
    }
    const row = Math.floor((t * 1.2) % n)
    g.strokeStyle = sk.accent2
    g.strokeRect(0.09, 0.09 + row * 0.135, 0.82, 0.14)
  },
  tokens: (g, t, sk) => {
    const widths = [0.16, 0.1, 0.2, 0.12, 0.14, 0.18, 0.09, 0.15]
    let x = 0.06
    let y = 0.3
    widths.forEach((wd, i) => {
      if (x + wd > 0.96) { x = 0.06; y += 0.24 }
      const on = clamp((t * 3 - i * 0.45) % 6)
      g.fillStyle = rgba(i % 3 === 1 ? sk.accent2 : sk.accent, 0.2 + 0.7 * on)
      g.fillRect(x, y - 0.075, wd, 0.15)
      x += wd + 0.03
    })
    g.fillStyle = sk.accent
    g.fillRect(0.06, 0.82, 0.88 * ((t * 0.35) % 1), 0.03)
  },
  vector: (g, t, sk) => {
    g.strokeStyle = rgba(sk.accent, 0.35)
    line(g, [[0.1, 0.9], [0.1, 0.1]]); line(g, [[0.1, 0.9], [0.92, 0.9]])
    const pts: Array<[number, number, number]> = [[0.3, 0.3, 0], [0.38, 0.36, 0], [0.33, 0.42, 0], [0.7, 0.62, 1], [0.76, 0.7, 1], [0.66, 0.74, 1], [0.62, 0.26, 2], [0.7, 0.3, 2]]
    pts.forEach(([x, y, k], i) => {
      const dx = Math.sin(t * 0.9 + i) * 0.015, dy = Math.cos(t * 0.8 + i * 2) * 0.015
      g.fillStyle = k === 1 ? sk.accent2 : k === 2 ? rgba(sk.accent, 0.55) : sk.accent
      disc(g, x + dx, y + dy, 0.035)
    })
    g.strokeStyle = rgba(sk.accent2, 0.7)
    g.beginPath()
    g.arc(0.71, 0.69, 0.11 + 0.01 * Math.sin(t * 2), 0, Math.PI * 2)
    g.stroke()
  },
  ...GLYPHS_B
}

/** 在 (x, y, w, h) 里画一个图解；w/h 不等时按短边居中 */
export function glyph(g: Ctx, kind: string, x: number, y: number, w: number, h: number, t: number, sk: Skin): void {
  const paint = GLYPHS_A[kind] ?? GLYPHS_A.neural!
  const s = Math.min(w, h)
  g.save()
  g.translate(x + (w - s) / 2, y + (h - s) / 2)
  g.scale(s, s)
  g.lineWidth = 0.022
  g.lineCap = 'round'
  g.lineJoin = 'round'
  paint(g, t, sk)
  g.restore()
}

/** 图解下拉框：值 + 中文名（顺序和技术图解 20 款一致） */
export const GLYPH_OPTIONS: Array<[string, string]> = [
  ['energy', '电力供应'], ['gpu', 'GPU 芯片'], ['hbm', '高带宽内存'], ['rack', '机柜集群'], ['link', '高速互连'],
  ['cool', '液冷散热'], ['neural', '神经网络'], ['attention', '注意力机制'], ['tokens', 'Token 流'], ['vector', '向量空间'],
  ['loss', '训练曲线'], ['inference', '推理请求'], ['prompt', '提示词'], ['dataset', '数据集'], ['agent', '智能体循环'],
  ['multimodal', '多模态'], ['factory', 'AI 工厂'], ['app', '应用界面'], ['robot', '机器人'], ['open', '开源模型']
]

export const GLYPH_KINDS = ['energy', 'gpu', 'hbm', 'rack', 'link', 'cool', 'neural', 'attention', 'tokens', 'vector', 'loss', 'inference', 'prompt', 'dataset', 'agent', 'multimodal', 'factory', 'app', 'robot', 'open'] as const
