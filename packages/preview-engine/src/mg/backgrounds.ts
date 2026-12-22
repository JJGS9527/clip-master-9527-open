/**
 * 程序化动态背景（Canvas 2D）：流体光斑、极光、丁达尔光束、放射线、波纹网格、图案平铺、星空、流星、流星雨道、
 * 流动线、叠浪、百叶渐变、切片律动、雷达、代码雨、焦外光斑、霓虹波、噪声渐变、颗粒渐变。
 *
 * 约定：paintBackground 铺满整个画面 (0,0,w,h)；时间 T = t·speed + seed·100（绝不读系统时间、不读鼠标）；
 * loop:true 时周期性运动的频率按片段时长取整（首尾无缝），噪声类用可循环噪声。
 * 类别：C = 纯矢量 / 渐变（< 2ms）；L = 低分辨率标量场（ImageData 1/8 分辨率再平滑放大，3–10ms）。
 * 着色器才能做好的（液态金属、真流体、精确泛光……）标注 WebGL2 later，这里不做。
 *
 * AI 规则：背景从第 0 帧就在（不要淡入），低对比、别抢文字；一个画面只要一种环境运动。
 *
 * 来源：99d「backgrounds.ts」（react-bits 57 个背景的数学、animata / awesome-web-styling、Remotion starburst，报告 04b、20、21、24、28）。
 */

import type { MgEnv } from './types'
import { rand } from './random'
import { simplex2, simplex3, fractal3 } from './noise'
import { parseColor, sampleStops, mixColor, withAlpha, densifyStops } from './color'
import { acquireSurface, releaseSurface, canUseSurfaces } from './surface'

export interface BgEnv extends MgEnv {
  /** 速度倍数（< 1 更安静） */
  speed?: number
  /** 首尾无缝循环 */
  loop?: boolean
}

type PM = { def: unknown; min?: number; max?: number; doc: string }
type Params = Record<string, unknown>

interface Ctx {
  c: CanvasRenderingContext2D
  w: number
  h: number
  S: number
  /** 秒（已乘速度、加种子偏移） */
  T: number
  seed: number
  loop: boolean
  /** 循环相位 t/clipSec（0..1，loop 时噪声沿圆走用） */
  u: number
  /** 整个片段对应的 T 跨度（clipSec·speed） */
  clipT: number
  /** 循环时把频率（Hz）调到能整除片段时长 */
  hz: (f: number) => number
  n: (k: string, d: number) => number
  s: (k: string, d: string) => string
  cols: (k: string, d: string[]) => string[]
  b: (k: string, d: boolean) => boolean
  p: Params
}

const TAU = Math.PI * 2
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const sstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a || 1e-9))
  return t * t * (3 - 2 * t)
}
const rgbOf = (c: string): [number, number, number] => {
  const q = parseColor(c) ?? { r: 1, g: 1, b: 1, a: 1 }
  return [q.r * 255, q.g * 255, q.b * 255]
}

// 流体光斑：底色 + N 个沿李萨如轨迹漂移的径向渐变团（screen 叠加）
function blobs(k: Ctx): void {
  const { c, w, h } = k
  const base = k.s('base', '#120F17')
  c.fillStyle = base
  c.fillRect(0, 0, w, h)
  const colors = k.cols('colors', ['#FF9FFC', '#5227FF', '#B497CF'])
  const n = Math.max(1, Math.min(12, Math.round(k.n('count', 4))))
  const L = Math.max(w, h) * k.n('size', 0.6)
  const sp = k.n('speed', 0.05)
  const light = (parseColor(base)?.r ?? 0) + (parseColor(base)?.g ?? 0) > 1.2
  c.save()
  c.globalCompositeOperation = light ? 'multiply' : 'screen'
  for (let i = 0; i < n; i += 1) {
    const f = k.hz(sp * (0.6 + 0.8 * rand(k.seed, i, 1)))
    const g = k.hz(sp * (0.6 + 0.8 * rand(k.seed, i, 2)))
    const x = w * (0.5 + 0.38 * Math.sin(TAU * f * k.T + TAU * rand(k.seed, i, 3)))
    const y = h * (0.5 + 0.38 * Math.sin(TAU * g * k.T + TAU * rand(k.seed, i, 4)))
    const R = L * (0.55 + 0.35 * rand(k.seed, i, 5)) * (1 + 0.1 * Math.sin(TAU * f * 2 * k.T))
    const col = colors[i % colors.length]
    const gr = c.createRadialGradient(x, y, 0, x, y, R)
    gr.addColorStop(0, withAlpha(col, 0.9))
    gr.addColorStop(1, withAlpha(col, 0))
    c.fillStyle = gr
    c.fillRect(0, 0, w, h)
  }
  c.restore()
}

// 极光：自上而下的光幕，帘高由逐列噪声决定，颜色按 x 走三色渐变（低分辨率场，平滑无竖纹）
function aurora(k: Ctx): void {
  const stops = k.cols('colors', ['#5227FF', '#7cff67', '#5227FF']).map((color, i, a) => ({ at: a.length > 1 ? i / (a.length - 1) : 0, color }))
  const amp = k.n('amplitude', 1)
  const blend = k.n('blend', 0.5)
  const [br, bg, bb] = rgbOf(k.s('base', '#05060f'))
  const colCache = new Map<number, { hh: number; rgb: [number, number, number] }>()
  lowRes(k, (x, y) => {
    let col = colCache.get(x)
    if (!col) {
      // 循环时让时间沿圆走（第三、四维），首尾同一个噪声值
      const nz = k.loop ? simplex3(k.seed, 2 * x, 0.8 * Math.cos(TAU * k.u), 0.8 * Math.sin(TAU * k.u)) : simplex2(k.seed, 2 * x + 0.1 * k.T, 0.25 * k.T)
      col = { hh: Math.exp(0.5 * amp * nz), rgb: rgbOf(sampleStops(stops, x)) }
      colCache.set(x, col)
    }
    const I = 0.6 * (2 * (1 - y) - col.hh + 0.2)
    const a = clamp01(sstep(0.2 - blend / 2, 0.2 + blend / 2, I) * clamp01(I)) * 0.85
    return [br + (col.rgb[0] - br) * a, bg + (col.rgb[1] - bg) * a, bb + (col.rgb[2] - bb) * a]
  })
}

const ANCHORS: Record<string, [number, number]> = {
  'top-center': [0.5, -0.2],
  'top-left': [-0.2, -0.2],
  'top-right': [1.2, -0.2],
  left: [-0.2, 0.5],
  right: [1.2, 0.5],
  'bottom-center': [0.5, 1.2],
  'bottom-left': [-0.2, 1.2],
  'bottom-right': [1.2, 1.2]
}

// 丁达尔光束：锚点处的锥形渐变（两层正弦调制的光束），再乘径向衰减
function lightRays(k: Ctx): void {
  const { c, w, h } = k
  c.fillStyle = k.s('base', '#06070c')
  c.fillRect(0, 0, w, h)
  const a = ANCHORS[k.s('origin', 'top-center')] ?? ANCHORS['top-center']
  const ox = a[0] * w
  const oy = a[1] * h
  const sp = k.hz(k.n('speed', 1) * 0.24)
  const spread = Math.max(0.1, k.n('lightSpread', 1))
  const [r, g, b] = rgbOf(k.s('color', '#ffffff'))
  const dir = Math.atan2(h / 2 - oy, w / 2 - ox)
  const grad = c.createConicGradient(dir - Math.PI, ox, oy)
  const N = 90
  // 每个频率各自按片段取整（循环时首尾一致）
  const t1 = TAU * sp * k.T
  const t2 = TAU * k.hz(1.3 * k.n('speed', 1) * 0.24) * k.T
  const t3 = TAU * k.hz(1.1 * k.n('speed', 1) * 0.24) * k.T
  const t4 = TAU * k.hz(3 * k.n('speed', 1) * 0.24) * k.T
  const pulse = k.b('pulsating', false) ? 0.8 + 0.2 * Math.sin(t4) : 1
  for (let i = 0; i <= N; i += 1) {
    const ang = (i / N) * TAU
    const cosA = Math.cos(ang - Math.PI)
    const sp2 = Math.pow(Math.max(cosA, 0), 1 / spread)
    const base = clamp01(0.45 + 0.15 * Math.sin(cosA * 36.2214 + t1) + 0.3 + 0.2 * Math.cos(-cosA * 21.11349 + t1)) * 0.5 + clamp01(0.45 + 0.15 * Math.sin(cosA * 22.3991 + t2) + 0.3 + 0.2 * Math.cos(-cosA * 18.0234 + t3)) * 0.4
    grad.addColorStop(i / N, `rgba(${r | 0},${g | 0},${b | 0},${(clamp01(base) * sp2 * pulse).toFixed(3)})`)
  }
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.fillStyle = grad
  c.fillRect(0, 0, w, h)
  // 径向衰减：离锚点越远越暗
  const L = k.n('rayLength', 2) * w
  const fall = c.createRadialGradient(ox, oy, 0, ox, oy, L)
  fall.addColorStop(0, 'rgba(0,0,0,0)')
  fall.addColorStop(1, 'rgba(0,0,0,1)')
  c.globalCompositeOperation = 'source-over'
  c.fillStyle = fall
  c.globalAlpha = 0.85
  c.fillRect(0, 0, w, h)
  c.restore()
}

// 放射线：锥形渐变硬分段（可旋转），经典综艺 / 爆款背景
function starburst(k: Ctx): void {
  const { c, w, h } = k
  const colors = k.cols('colors', ['#ffd400', '#ffb000'])
  const rays = Math.max(2, Math.min(100, Math.round(k.n('rays', 12) / colors.length) * colors.length || colors.length))
  const sm = clamp01(k.n('smoothness', 0))
  // 循环时让整段转过的角度是「一组配色周期」（colors.length 条射线）的整数倍
  const period = (360 / rays) * colors.length
  const spin0 = k.n('spin', 10)
  const spin = k.loop && spin0 !== 0 ? (Math.sign(spin0) * Math.max(1, Math.round(Math.abs(spin0 * k.clipT) / period)) * period) / Math.max(1e-6, k.clipT) : spin0
  const rot = ((k.n('rotation', 0) + spin * k.T) * Math.PI) / 180
  const o = [k.n('originX', 0.5) * w, k.n('originY', 0.5) * h]
  const g = c.createConicGradient(rot - Math.PI / 2, o[0], o[1])
  for (let i = 0; i < rays; i += 1) {
    const col = colors[i % colors.length]
    const a0 = i / rays + sm / (2 * rays)
    const a1 = (i + 1) / rays - sm / (2 * rays)
    g.addColorStop(Math.min(1, Math.max(0, a0)), col)
    g.addColorStop(Math.min(1, Math.max(0, a1)), col)
  }
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  const vig = k.n('vignette', 0.35)
  if (vig > 0) {
    const R = Math.hypot(w, h) / 2
    const v = c.createRadialGradient(o[0], o[1], R * 0.2, o[0], o[1], R)
    v.addColorStop(0, 'rgba(0,0,0,0)')
    v.addColorStop(1, `rgba(0,0,0,${vig})`)
    c.fillStyle = v
    c.fillRect(0, 0, w, h)
  }
}

// 波纹网格：网格线经过 P' = P·(1 + A·sin(π(f·T − |P|))) 的径向波动，中心亮、四周淡出
function gridRipple(k: Ctx): void {
  const { c, w, h, S } = k
  c.fillStyle = k.s('base', '#0b0d14')
  c.fillRect(0, 0, w, h)
  const lines = Math.max(2, Math.round(k.n('size', 10)))
  const step = S / lines
  const A = k.n('ripple', 0.05)
  const f = k.hz(k.n('speed', 1) * 0.5)
  const half = S / 2
  const cx = w / 2
  const cy = h / 2
  const map = (x: number, y: number): [number, number] => {
    const px = (x - cx) / half
    const py = (y - cy) / half
    const r = Math.hypot(px, py)
    const s = 1 + A * Math.sin(Math.PI * (2 * f * k.T - r))
    return [cx + px * s * half, cy + py * s * half]
  }
  c.save()
  c.strokeStyle = k.s('color', '#ffffff')
  c.lineWidth = Math.max(0.5, k.n('thickness', 0.0015) * S)
  c.globalAlpha = 0.5
  c.beginPath()
  const nx = Math.ceil(w / step / 2) + 1
  const ny = Math.ceil(h / step / 2) + 1
  for (let i = -nx; i <= nx; i += 1) {
    for (let j = 0; j <= 60; j += 1) {
      const [x, y] = map(cx + i * step, (j / 60) * h)
      if (j) c.lineTo(x, y)
      else c.moveTo(x, y)
    }
  }
  for (let i = -ny; i <= ny; i += 1) {
    for (let j = 0; j <= 60; j += 1) {
      const [x, y] = map((j / 60) * w, cy + i * step)
      if (j) c.lineTo(x, y)
      else c.moveTo(x, y)
    }
  }
  c.stroke()
  c.restore()
  const fade = c.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) / 2)
  fade.addColorStop(0, 'rgba(0,0,0,0)')
  fade.addColorStop(1, withAlpha(k.s('base', '#0b0d14'), clamp01(k.n('fade', 0.9))))
  c.fillStyle = fade
  c.fillRect(0, 0, w, h)
}

// 图案平铺：点 / 网格 / 斜纹 / 条纹 / 棋盘，小图块做 pattern，可滚动
function patterns(k: Ctx): void {
  const { c, w, h, S } = k
  c.fillStyle = k.s('base', '#15171f')
  c.fillRect(0, 0, w, h)
  const kind = k.s('kind', 'dots')
  const size = Math.max(1, k.n('size', 0.0093) * S)
  const tile = Math.max(2, Math.round(size * Math.max(1, k.n('spacing', 2.5))))
  if (!canUseSurfaces()) return
  const t = acquireSurface(tile, tile)
  try {
    const tc = t.ctx
    tc.fillStyle = k.s('color', '#cacaca')
    tc.strokeStyle = k.s('color', '#cacaca')
    tc.lineWidth = Math.max(1, size * 0.25)
    if (kind === 'grid') {
      tc.strokeRect(0.5, 0.5, tile, tile)
    } else if (kind === 'diagonal' || kind === 'stripes') {
      tc.beginPath()
      tc.moveTo(kind === 'diagonal' ? 0 : tile / 2, kind === 'diagonal' ? tile : 0)
      tc.lineTo(kind === 'diagonal' ? tile : tile / 2, kind === 'diagonal' ? 0 : tile)
      tc.stroke()
    } else if (kind === 'checker') {
      tc.fillRect(0, 0, tile / 2, tile / 2)
      tc.fillRect(tile / 2, tile / 2, tile / 2, tile / 2)
    } else {
      tc.beginPath()
      tc.arc(tile / 2, tile / 2, size / 2, 0, TAU)
      tc.fill()
    }
    const pat = c.createPattern(t.canvas, 'repeat')
    if (!pat) return
    // 循环时整段滚过的距离取整到图块边长的整数倍
    const snapV = (v: number): number => (k.loop && k.clipT > 0 ? (Math.round((v * k.clipT) / tile) * tile) / k.clipT : v)
    const vx = snapV(k.n('scrollX', 0.02) * S)
    const vy = snapV(k.n('scrollY', 0) * S)
    const ox = (vx * k.T) % tile
    const oy = (vy * k.T) % tile
    pat.setTransform(new DOMMatrix().translateSelf(ox, oy).rotateSelf(k.n('rotation', 0)))
    c.save()
    c.globalAlpha = clamp01(k.n('alpha', 0.4))
    c.fillStyle = pat
    c.fillRect(0, 0, w, h)
    c.restore()
  } finally {
    releaseSurface(t)
  }
}

// 星空：随机星点 + 闪烁 + 缓慢漂移（多层视差）
function starfield(k: Ctx): void {
  const { c, w, h, S } = k
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, k.s('base', '#050814'))
  g.addColorStop(1, k.s('base2', '#0b1633'))
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  const n = Math.round(Math.max(24, Math.min(600, ((w * h) / 9000) * k.n('density', 1))))
  const tw = k.n('twinkle', 0.5)
  const drift = k.n('drift', 0.01) * S
  const tints = ['#ffffff', '#9ec1ff', '#ffd9a8']
  c.save()
  for (let i = 0; i < n; i += 1) {
    const depth = 0.3 + 0.7 * rand(k.seed, i, 3)
    const vx = k.loop ? (Math.round((drift * depth * k.clipT) / w) * w) / Math.max(1e-6, k.clipT) : drift * depth
    const x = (((rand(k.seed, i, 1) * w + vx * k.T) % w) + w) % w
    const y = rand(k.seed, i, 2) * h
    const r = (0.0005 + 0.0014 * Math.pow(rand(k.seed, i, 4), 3)) * S * (0.6 + depth)
    const period = 2 + 4 * rand(k.seed, i, 5)
    const a = (1 - tw) + tw * (0.5 + 0.5 * Math.sin(TAU * k.hz(1 / period) * k.T + TAU * rand(k.seed, i, 6)))
    c.globalAlpha = clamp01(a * (0.4 + 0.6 * depth))
    c.fillStyle = tints[rand(k.seed, i, 7) < 0.82 ? 0 : rand(k.seed, i, 8) < 0.5 ? 1 : 2]
    c.beginPath()
    c.arc(x, y, Math.max(0.4, r), 0, TAU)
    c.fill()
    if (r > 0.0016 * S) {
      c.globalAlpha *= 0.35
      c.fillRect(x - r * 5, y - r * 0.25, r * 10, r * 0.5)
      c.fillRect(x - r * 0.25, y - r * 5, r * 0.5, r * 10)
    }
  }
  c.restore()
}

// 流星：若干槽位，每个槽位按种子排出一串流星事件（时长、间隔、角度、长度），纯函数求当前那一颗
function shootingStars(k: Ctx): void {
  const { c, w, h, S } = k
  starfield({ ...k, n: (key, d) => (key === 'density' ? 0.4 : k.n(key, d)) })
  const slots = Math.round(Math.max(4, Math.min(30, (w / 95) * 0.5 * k.n('density', 1))))
  const [ar, ag, ab] = rgbOf(k.s('color', '#ffffff'))
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let s = 0; s < slots; s += 1) {
    // 找到当前时刻所在的事件：前缀和（事件数有限，逐个累加即可）
    let t0 = 4 * rand(k.seed, s, 0)
    let ev = 0
    let dur = 0
    for (; ev < 400; ev += 1) {
      dur = (1.3 + 2.3 * rand(k.seed, s * 1000 + ev, 1)) / Math.max(0.1, k.n('speed', 1))
      const gap = 1.8 * rand(k.seed, s * 1000 + ev, 2)
      if (k.T < t0 + dur) break
      t0 += dur + gap
    }
    const u = (k.T - t0) / dur
    if (u < 0 || u > 1) continue
    const key = s * 1000 + ev
    const ang = ((15 + 16 * rand(k.seed, key, 3)) * Math.PI) / 180
    const len = (0.056 + 0.13 * rand(k.seed, key, 4)) * S
    const wd = (0.0009 + 0.0013 * rand(k.seed, key, 5)) * S
    const fromTop = rand(k.seed, key, 6) < w / (w + h)
    const sx = fromTop ? rand(k.seed, key, 7) * w * 0.9 : -len
    const sy = fromTop ? -len : rand(k.seed, key, 7) * h * 0.6
    const travel = Math.hypot(w, h) * (0.6 + 0.3 * rand(k.seed, key, 8))
    const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2
    const hx = sx + Math.cos(ang) * travel * e
    const hy = sy + Math.sin(ang) * travel * e
    const a = u < 0.06 ? u / 0.06 : u > 0.82 ? (1 - u) / 0.18 : 1
    const tail = c.createLinearGradient(hx, hy, hx - Math.cos(ang) * len, hy - Math.sin(ang) * len)
    tail.addColorStop(0, `rgba(${ar | 0},${ag | 0},${ab | 0},${(0.9 * a).toFixed(3)})`)
    tail.addColorStop(1, `rgba(${ar | 0},${ag | 0},${ab | 0},0)`)
    c.strokeStyle = tail
    c.lineWidth = wd
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(hx, hy)
    c.lineTo(hx - Math.cos(ang) * len, hy - Math.sin(ang) * len)
    c.stroke()
    const glow = c.createRadialGradient(hx, hy, 0, hx, hy, Math.max(0.0046 * S, 3.5 * wd))
    glow.addColorStop(0, `rgba(255,255,255,${(0.8 * a).toFixed(3)})`)
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = glow
    c.fillRect(hx - 0.02 * S, hy - 0.02 * S, 0.04 * S, 0.04 * S)
  }
  c.restore()
}

// 流星雨道：倾斜的细线轨道，部分轨道上有光束以不同速度循环划过
function meteorLanes(k: Ctx): void {
  const { c, w, h, S } = k
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, k.s('base', '#1e1b4b'))
  g.addColorStop(1, k.s('base2', '#312e81'))
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  const spacing = Math.max(4, k.n('spacing', 0.037) * S)
  const ang = (k.n('angle', 12) * Math.PI) / 180
  const D = Math.hypot(w, h)
  const [r, gg, b] = rgbOf(k.s('color', '#ffffff'))
  c.save()
  c.translate(w / 2, h / 2)
  c.rotate(ang)
  const n = Math.ceil(D / spacing)
  for (let i = -n; i <= n; i += 1) {
    const x = i * spacing
    c.fillStyle = `rgba(${r | 0},${gg | 0},${b | 0},0.08)`
    c.fillRect(x, -D / 2, 1, D)
    if (rand(k.seed, i + 7, 1) >= k.n('beamProb', 0.3)) continue
    const fast = rand(k.seed, i + 91, 2) < k.n('fastProb', 0.3)
    const dur = fast ? 1.2 + 2 * rand(k.seed, i, 3) : 6 + 8 * rand(k.seed, i, 3)
    const delay = 9 * rand(k.seed, i, 4)
    if (k.T < delay) continue
    const ph = ((k.T - delay) * k.hz(1 / dur)) % 1
    const len = (0.022 + 0.056 * rand(k.seed, i, 5)) * S * 4
    const wd = (0.0028 + 0.0037 * rand(k.seed, i, 6)) * S
    const a = (fast ? 0.8 + 0.2 * rand(k.seed, i, 7) : 0.35 + 0.55 * rand(k.seed, i, 7)) * (ph < 0.12 ? ph / 0.12 : ph > 0.88 ? (1 - ph) / 0.12 : 1)
    const y = -D / 2 - len + (D + 2 * len) * ph
    const beam = c.createLinearGradient(0, y, 0, y + len)
    beam.addColorStop(0, `rgba(${r | 0},${gg | 0},${b | 0},0)`)
    beam.addColorStop(1, `rgba(${r | 0},${gg | 0},${b | 0},${clamp01(a).toFixed(3)})`)
    c.fillStyle = beam
    c.fillRect(x - wd / 2 + 0.5, y, wd, len)
  }
  c.restore()
}

// 流动线：一排竖向折线被噪声流场推开（丝绸 / 布料感的细线）
function waveLines(k: Ctx): void {
  const { c, w, h, S } = k
  c.fillStyle = k.s('base', '#f4f1ea')
  c.fillRect(0, 0, w, h)
  const gapX = Math.max(3, k.n('gapX', 0.02) * S)
  const gapY = Math.max(4, k.n('gapY', 0.045) * S)
  const ampX = k.n('ampX', 0.03) * S
  const ampY = k.n('ampY', 0.015) * S
  const sp = k.n('speed', 1)
  c.save()
  c.strokeStyle = k.s('color', '#1d1d1d')
  c.globalAlpha = 0.55
  c.lineWidth = Math.max(0.6, S * 0.0012)
  c.beginPath()
  for (let x = -0.19 * S; x < w + 0.19 * S; x += gapX) {
    for (let y = -0.19 * S, j = 0; y < h + 0.19 * S; y += gapY, j += 1) {
      const X = x / S
      const Y = y / S
      const m = k.loop
        ? 12 * simplex3(k.seed, 2.16 * X, 1.62 * Y + 0.6 * Math.cos(TAU * k.u), 0.6 * Math.sin(TAU * k.u))
        : 12 * simplex2(k.seed, 2.16 * (X + 0.0116 * sp * k.T), 1.62 * (Y + 0.0046 * sp * k.T))
      const px = x + Math.cos(m) * ampX
      const py = y + Math.sin(m) * ampY
      if (j) c.lineTo(px, py)
      else c.moveTo(px, py)
    }
  }
  c.stroke()
  c.restore()
}

// 叠浪：3 层半透明正弦面，水面 / 声波感
function wavyLayers(k: Ctx): void {
  const { c, w, h } = k
  c.fillStyle = k.s('base', '#0f172a')
  c.fillRect(0, 0, w, h)
  const colors = k.cols('colors', ['rgba(255,64,129,0.45)', 'rgba(255,200,0,0.4)', 'rgba(0,229,255,0.4)'])
  const layers = Math.max(1, Math.min(6, Math.round(k.n('layers', 3))))
  const A = k.n('amplitude', 0.12) * h
  for (let l = 0; l < layers; l += 1) {
    const om = TAU * k.hz((k.n('speed', 1) * (1 + 0.2 * l)) / TAU)
    c.beginPath()
    const base = h * (0.55 + 0.1 * l)
    const pts: Array<[number, number]> = []
    for (let i = 0; i <= 6; i += 1) pts.push([(w * i) / 6, base + A * (0.6 + 0.4 * rand(k.seed, l, 1)) * Math.sin(l * 1.7 + i + om * k.T)])
    c.moveTo(0, h)
    c.lineTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i += 1) {
      const mx = (pts[i - 1][0] + pts[i][0]) / 2
      const my = (pts[i - 1][1] + pts[i][1]) / 2
      c.quadraticCurveTo(pts[i - 1][0], pts[i - 1][1], mx, my)
    }
    c.lineTo(w, pts[pts.length - 1][1])
    c.lineTo(w, h)
    c.closePath()
    c.fillStyle = colors[l % colors.length]
    c.fill()
  }
}

// 百叶渐变：多色线性渐变 + 移动的聚光 + 一排带明暗坡的竖百叶
function gradientBlinds(k: Ctx): void {
  const { c, w, h } = k
  const colors = k.cols('colors', ['#FF9FFC', '#5227FF'])
  const ang = (k.n('angle', 0) * Math.PI) / 180
  const dx = Math.cos(ang) * w
  const dy = Math.sin(ang) * h
  const g = c.createLinearGradient(w / 2 - dx / 2, h / 2 - dy / 2, w / 2 + dx / 2, h / 2 + dy / 2)
  for (const s of densifyStops(colors.map((color, i) => ({ at: colors.length > 1 ? i / (colors.length - 1) : 0, color })))) g.addColorStop(s.at, s.color)
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  const f = k.hz(k.n('speed', 0.15))
  const f2 = k.hz(k.n('speed', 0.15) * 0.7)
  const sx = w * (0.5 + 0.35 * Math.sin(TAU * f * k.T))
  const sy = h * (0.35 + 0.15 * Math.cos(TAU * f2 * k.T))
  const R = Math.max(w, h) * k.n('spotRadius', 0.5)
  const spot = c.createRadialGradient(sx, sy, 0, sx, sy, R)
  spot.addColorStop(0, 'rgba(255,255,255,0.35)')
  spot.addColorStop(1, 'rgba(255,255,255,0)')
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.fillStyle = spot
  c.fillRect(0, 0, w, h)
  c.restore()
  const count = Math.max(2, Math.min(64, Math.round(k.n('count', 16))))
  const bw = w / count
  const right = k.s('shine', 'left') === 'right'
  const ramp = c.createLinearGradient(0, 0, bw, 0)
  ramp.addColorStop(right ? 1 : 0, 'rgba(0,0,0,0)')
  ramp.addColorStop(right ? 0 : 1, `rgba(0,0,0,${clamp01(k.n('depth', 0.35))})`)
  c.save()
  c.fillStyle = ramp
  for (let i = 0; i < count; i += 1) {
    c.setTransform(c.getTransform().translate(i === 0 ? 0 : bw, 0))
    c.fillRect(0, 0, bw, h)
  }
  c.restore()
}

// 切片律动：网格里每格一根圆角短棒，按行列相位来回滑动（科技感底纹）
function slicedBars(k: Ctx): void {
  const { c, w, h } = k
  c.fillStyle = k.s('base', '#0d0b14')
  c.fillRect(0, 0, w, h)
  const colors = k.cols('colors', ['#FF9FFC', '#5227FF', '#B497CF'])
  const cols = Math.max(1, Math.round(k.n('columns', 14)))
  const rows = Math.max(1, Math.round(k.n('rows', 8)))
  const cw = w / cols
  const ch = h / rows
  const th = clamp01(k.n('thickness', 0.12))
  const travel = k.n('travel', 0.7)
  const f = k.hz(k.n('speed', 0.35) / TAU)
  c.save()
  c.globalAlpha = 0.55
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const phase = TAU * f * k.T + i * 0.35 + Math.cos(j * 1.3) * 2
      const mv = 0.5 * Math.sin(phase) + 0.5
      const along = (0.5 - th / 2) * travel + ((-0.5 + th / 2) * travel - (0.5 - th / 2) * travel) * mv
      const col = mixColor(mixColor(colors[1 % colors.length], colors[0], mv), colors[2 % colors.length], clamp01(Math.abs(along)) * 0.45)
      c.fillStyle = col
      const bh = ch * th * 2
      c.beginPath()
      c.roundRect(i * cw + cw * 0.08, j * ch + ch / 2 + along * ch - bh / 2, cw * 0.84, bh, bh / 2)
      c.fill()
    }
  }
  c.restore()
}

// 雷达：同心环向外扩散 + 辐条 + 扫描扇形
function radar(k: Ctx): void {
  const { c, w, h } = k
  c.fillStyle = k.s('base', '#03110b')
  c.fillRect(0, 0, w, h)
  const color = k.s('color', '#3cff9e')
  const [r, g, b] = rgbOf(color)
  const cx = w / 2
  const cy = h / 2
  const R = Math.hypot(w, h) / 2
  const rings = Math.max(1, Math.round(k.n('rings', 8)))
  const rs = k.hz(k.n('ringSpeed', 0.25))
  c.save()
  c.lineWidth = Math.max(1, k.S * 0.0015)
  for (let i = 0; i < rings; i += 1) {
    const rr = (((i + rs * k.T * rings) % rings) / rings) * R
    c.strokeStyle = `rgba(${r | 0},${g | 0},${b | 0},${(0.5 * Math.pow(1 - rr / R, k.n('falloff', 1))).toFixed(3)})`
    c.beginPath()
    c.arc(cx, cy, Math.max(1, rr), 0, TAU)
    c.stroke()
  }
  const spokes = Math.max(0, Math.round(k.n('spokes', 8)))
  c.strokeStyle = `rgba(${r | 0},${g | 0},${b | 0},0.12)`
  for (let i = 0; i < spokes; i += 1) {
    const a = (i / spokes) * TAU
    c.beginPath()
    c.moveTo(cx, cy)
    c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R)
    c.stroke()
  }
  const sweep = c.createConicGradient(TAU * k.hz(k.n('sweepSpeed', 0.2)) * k.T, cx, cy)
  // 顺时针扫：亮边在前（渐变末端），尾巴拖在后面
  sweep.addColorStop(0, `rgba(${r | 0},${g | 0},${b | 0},0)`)
  sweep.addColorStop(0.86, `rgba(${r | 0},${g | 0},${b | 0},0)`)
  sweep.addColorStop(1, `rgba(${r | 0},${g | 0},${b | 0},0.45)`)
  c.globalCompositeOperation = 'lighter'
  c.fillStyle = sweep
  c.fillRect(0, 0, w, h)
  c.restore()
}

const MATRIX_CHARS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789ABCDEF'

const atlases = new Map<string, { canvas: HTMLCanvasElement; cell: number }>()

/** 一排字形的离屏图集（按 字符集 + 字号 + 颜色 缓存） */
function glyphAtlas(glyphs: string[], px: number, color: string): { canvas: HTMLCanvasElement; cell: number } | null {
  if (typeof document === 'undefined') return null
  const key = `${glyphs.join('')}|${px}|${color}`
  const hit = atlases.get(key)
  if (hit) return hit
  const cell = Math.max(4, Math.ceil(px * 1.25))
  const canvas = document.createElement('canvas')
  canvas.width = cell * glyphs.length
  canvas.height = cell
  const g = canvas.getContext('2d') as CanvasRenderingContext2D
  g.font = `700 ${px}px monospace`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = color
  glyphs.forEach((ch, i) => g.fillText(ch, i * cell + cell / 2, cell / 2))
  if (atlases.size > 16) atlases.clear()
  const out = { canvas, cell }
  atlases.set(key, out)
  return out
}

// 代码雨：每列若干下落的字符串，头部最亮、尾巴渐隐；字符按时间槽随机换
function matrixRain(k: Ctx): void {
  const { c, w, h, S } = k
  c.fillStyle = k.s('base', '#020a04')
  c.fillRect(0, 0, w, h)
  const cw = Math.max(6, k.n('cell', 0.02) * S)
  const chh = cw * 1.15
  const cols = Math.ceil(w / cw)
  const rows = Math.ceil(h / chh)
  const tail = Math.max(4, Math.round(k.n('tail', 16)))
  const birth = Math.max(0.05, k.n('birthRate', 0.5))
  const color = k.s('color', '#2eff5c')
  const charset = k.s('charset', MATRIX_CHARS)
  const glyphs = Array.from(charset)
  const px = Math.round(cw * 0.9)
  // 字形图集：每种颜色把全部字符预先画一排，逐字 drawImage（比逐字 fillText 快一个数量级）
  const body = glyphAtlas(glyphs, px, color)
  const lead = glyphAtlas(glyphs, px, '#d9ffe6')
  c.save()
  for (let col = 0; col < cols; col += 1) {
    const v = k.n('speed', 10) * (1 + 0.5 * (2 * rand(k.seed, col, 1) - 1))
    const kNow = Math.floor(k.T * birth)
    for (let kk = kNow; kk > kNow - 6; kk -= 1) {
      if (kk < 0) break
      const born = (kk + rand(k.seed, col * 7919 + kk, 2)) / birth
      const head = (k.T - born) * v
      if (head < 0 || head - tail > rows) continue
      for (let i = 0; i < tail; i += 1) {
        const row = Math.floor(head) - i
        if (row < 0 || row >= rows) continue
        const slot = Math.floor(8 * k.T + rand(k.seed, col * 131 + row, 3) * 8)
        const gi = Math.floor(rand(k.seed, col * 977 + row * 31 + slot, 4) * glyphs.length)
        const atlas = i === 0 ? lead : body
        if (!atlas) continue
        c.globalAlpha = i === 0 ? 1 : Math.pow(1 - i / tail, 1.5)
        c.drawImage(atlas.canvas, gi * atlas.cell, 0, atlas.cell, atlas.cell, col * cw + (cw - atlas.cell) / 2, row * chh, atlas.cell, atlas.cell)
      }
    }
  }
  c.restore()
}

// 焦外光斑：大小不一的柔光圆（或六边形光圈）缓慢漂移、呼吸
function bokeh(k: Ctx): void {
  const { c, w, h, S } = k
  c.fillStyle = k.s('base', '#0c0a12')
  c.fillRect(0, 0, w, h)
  const colors = k.cols('colors', ['#ffb36b', '#ff6fa5', '#8fa8ff', '#fff2c7'])
  const n = Math.max(1, Math.min(80, Math.round(k.n('count', 24))))
  const hex = k.s('shape', 'circle') === 'hex'
  c.save()
  c.globalCompositeOperation = 'screen'
  for (let i = 0; i < n; i += 1) {
    const z = rand(k.seed, i, 1)
    const R = (0.02 + 0.1 * z) * S * k.n('size', 1)
    const drift = k.n('drift', 0.01) * S * (0.4 + 0.6 * (1 - z))
    const vx = k.loop ? (Math.round((drift * k.clipT) / (w + 2 * R)) * (w + 2 * R)) / Math.max(1e-6, k.clipT) : drift
    const x = ((((rand(k.seed, i, 2) * (w + 2 * R) + vx * k.T) % (w + 2 * R)) + (w + 2 * R)) % (w + 2 * R)) - R
    const y = rand(k.seed, i, 3) * h + Math.sin(TAU * k.hz(0.05 + 0.1 * rand(k.seed, i, 4)) * k.T) * 0.02 * S
    const a = (0.35 - 0.27 * z) * (0.7 + 0.3 * Math.sin(TAU * k.hz(0.1 + 0.2 * rand(k.seed, i, 5)) * k.T + TAU * rand(k.seed, i, 6)))
    const col = colors[i % colors.length]
    const g = c.createRadialGradient(x, y, 0, x, y, R)
    g.addColorStop(0, withAlpha(col, a * 0.6))
    g.addColorStop(0.85, withAlpha(col, a))
    g.addColorStop(1, withAlpha(col, 0))
    c.fillStyle = g
    c.beginPath()
    if (hex) for (let s = 0; s < 6; s += 1) c[s ? 'lineTo' : 'moveTo'](x + R * Math.cos((s * TAU) / 6), y + R * Math.sin((s * TAU) / 6))
    else c.arc(x, y, R, 0, TAU)
    c.fill()
  }
  c.restore()
}

// 霓虹波：几条正弦叠加的发光曲线（三层描边：宽模糊 + 中间 + 白芯）
function neonWaves(k: Ctx): void {
  const { c, w, h, S } = k
  c.fillStyle = k.s('base', '#07030f')
  c.fillRect(0, 0, w, h)
  const colors = k.cols('colors', ['#ff2bd6', '#2bd9ff', '#8a5cff'])
  const lines = Math.max(1, Math.min(12, Math.round(k.n('lines', 5))))
  const A = k.n('amplitude', 0.08) * h
  const sp = k.n('speed', 0.5)
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.lineCap = 'round'
  for (let l = 0; l < lines; l += 1) {
    c.beginPath()
    for (let i = 0; i <= 80; i += 1) {
      const x = (i / 80) * w
      const xn = x / w
      let y = h * (0.3 + (0.4 * (l + 0.5)) / lines)
      for (let q = 1; q <= 3; q += 1) y += (A / q) * Math.sin(TAU * (q * xn * (1 + 0.3 * rand(k.seed, l, q)) + k.hz(sp * 0.2 * q) * k.T + rand(k.seed, l, q + 5)))
      if (i) c.lineTo(x, y)
      else c.moveTo(x, y)
    }
    const col = colors[l % colors.length]
    for (const [wd, a] of [
      [0.012, 0.18],
      [0.004, 0.55],
      [0.0012, 0.9]
    ] as const) {
      c.strokeStyle = wd < 0.002 ? withAlpha('#ffffff', a) : withAlpha(col, a)
      c.lineWidth = Math.max(0.6, wd * S)
      c.stroke()
    }
  }
  c.restore()
}

/** L 类：在 1/scale 分辨率的小图上逐像素算颜色，再平滑放大铺满 */
function lowRes(k: Ctx, shade: (x: number, y: number) => [number, number, number]): void {
  const { c, w, h } = k
  const scale = Math.max(2, Math.min(16, Math.round(k.n('renderScale', 8))))
  const sw = Math.max(2, Math.ceil(w / scale))
  const sh = Math.max(2, Math.ceil(h / scale))
  if (!canUseSurfaces()) {
    c.fillStyle = k.s('base', '#222')
    c.fillRect(0, 0, w, h)
    return
  }
  const s = acquireSurface(sw, sh)
  try {
    const img = s.ctx.createImageData(sw, sh)
    const d = img.data
    for (let y = 0; y < sh; y += 1) {
      for (let x = 0; x < sw; x += 1) {
        const [r, g, b] = shade(x / (sw - 1), y / (sh - 1))
        const o = (y * sw + x) * 4
        d[o] = r
        d[o + 1] = g
        d[o + 2] = b
        d[o + 3] = 255
      }
    }
    s.ctx.putImageData(img, 0, 0)
    c.save()
    c.imageSmoothingEnabled = true
    c.imageSmoothingQuality = 'high'
    c.drawImage(s.canvas, 0, 0, sw, sh, 0, 0, w, h)
    c.restore()
  } finally {
    releaseSurface(s)
  }
}

function lut(stops: string[]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(256 * 3)
  const st = stops.map((color, i) => ({ at: stops.length > 1 ? i / (stops.length - 1) : 0, color }))
  for (let i = 0; i < 256; i += 1) {
    const [r, g, b] = rgbOf(sampleStops(st, i / 255))
    out[i * 3] = r
    out[i * 3 + 1] = g
    out[i * 3 + 2] = b
  }
  return out
}

// 噪声渐变：域扭曲 fbm 场经 OKLab 色带映射（高级感品牌底）
function noiseGradient(k: Ctx): void {
  const table = lut(k.cols('colors', ['#0f0c29', '#302b63', '#24243e', '#ff6fa5']))
  const freq = k.n('freq', 1.5)
  const warp = k.n('warp', 0.8)
  const ev = k.n('evolve', 0.05)
  const aspect = k.w / k.h
  const zt = k.loop ? 0 : ev * k.T
  const cz = k.loop ? 0.6 * Math.cos(TAU * k.u) : 0
  const sz = k.loop ? 0.6 * Math.sin(TAU * k.u) : 0
  lowRes(k, (x, y) => {
    const px = x * freq * aspect
    const py = y * freq
    const qx = fractal3(k.seed, px + cz, py + sz, zt, { octaves: 2 })
    const qy = fractal3(k.seed + 7, px + 5.2 - sz, py + 1.3 + cz, zt, { octaves: 2 })
    const v = fractal3(k.seed + 13, px + warp * qx, py + warp * qy, zt + cz * 0.5, { octaves: 3 })
    const i = Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255))) * 3
    return [table[i], table[i + 1], table[i + 2]]
  })
}

// 颗粒渐变（Grainient）：被噪声旋转、正弦扭曲的三色平滑渐变，再撒细颗粒
function grainient(k: Ctx): void {
  const colors = k.cols('colors', ['#FF9FFC', '#5227FF', '#B497CF']).map(rgbOf)
  const wf = k.n('warpFrequency', 5)
  const wa = Math.max(1, k.n('warpAmplitude', 50))
  const f = k.hz(k.n('timeSpeed', 0.25) / TAU)
  const tt = TAU * f * k.T
  const rotAmt = k.n('rotationAmount', 500)
  const grain = k.n('grain', 0.08)
  lowRes(k, (x, y) => {
    let ux = x - 0.5
    let uy = y - 0.5
    const nz = simplex2(k.seed, 0.1 * Math.cos(tt) + ux * uy * 2, 0.1 * Math.sin(tt))
    const ang = ((nz - 0.5) * rotAmt + 180) * (Math.PI / 180) * 0.25
    const rx = ux * Math.cos(ang) - uy * Math.sin(ang)
    const ry = ux * Math.sin(ang) + uy * Math.cos(ang)
    ux = rx + Math.sin(wf * ry + tt) / (wa / 5)
    uy = ry + Math.sin(1.5 * wf * ux + tt) / (0.5 * wa / 5)
    const a = sstep(-0.3, 0.3, ux)
    const b = sstep(-0.3, 0.3, uy)
    const mix = (i: number): number => {
      const top = colors[0][i] + (colors[1 % colors.length][i] - colors[0][i]) * a
      return top + (colors[2 % colors.length][i] - top) * b * 0.8
    }
    return [mix(0), mix(1), mix(2)]
  })
  // 颗粒要在全分辨率上撒（低分辨率场放大后会糊成一片）
  if (grain > 0) grainOverlay(k, grain)
}

let noiseTile: HTMLCanvasElement | null = null

/** 全分辨率细颗粒：128² 灰噪声图块平铺，overlay 叠加；每 2 帧换偏移 */
function grainOverlay(k: Ctx, amount: number): void {
  if (typeof document === 'undefined') return
  if (!noiseTile) {
    noiseTile = document.createElement('canvas')
    noiseTile.width = 128
    noiseTile.height = 128
    const g = noiseTile.getContext('2d') as CanvasRenderingContext2D
    const img = g.createImageData(128, 128)
    for (let i = 0; i < 128 * 128; i += 1) {
      const v = Math.round(128 + (rand(0x9a1, i, 1) - 0.5) * 200)
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v
      img.data[i * 4 + 3] = 255
    }
    g.putImageData(img, 0, 0)
  }
  const pat = k.c.createPattern(noiseTile, 'repeat')
  if (!pat) return
  // 循环时步号对「整段步数」取模，首尾同一块颗粒
  const steps = Math.max(1, Math.round(k.clipT * 15))
  const step = k.loop ? Math.floor(k.T * 15) % steps : Math.floor(k.T * 15)
  pat.setTransform(new DOMMatrix([1, 0, 0, 1, Math.floor(rand(k.seed, step, 2) * 128), Math.floor(rand(k.seed, step, 3) * 128)]))
  k.c.save()
  k.c.globalCompositeOperation = 'overlay'
  k.c.globalAlpha = clamp01(amount)
  k.c.fillStyle = pat
  k.c.fillRect(0, 0, k.w, k.h)
  k.c.restore()
}

// 渐变：多色线性渐变，角度可缓慢旋转（最基础、最安全的底）
function gradient(k: Ctx): void {
  const { c, w, h } = k
  const colors = k.cols('colors', ['#1f1c2c', '#928dab'])
  const a = ((k.n('angle', 135) + k.n('spin', 0) * k.T) * Math.PI) / 180
  const L = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2
  const g = c.createLinearGradient(w / 2 - Math.sin(a) * L, h / 2 + Math.cos(a) * L, w / 2 + Math.sin(a) * L, h / 2 - Math.cos(a) * L)
  for (const s of densifyStops(colors.map((color, i) => ({ at: colors.length > 1 ? i / (colors.length - 1) : 0, color })))) g.addColorStop(s.at, s.color)
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
}

const P = (def: unknown, doc: string, min?: number, max?: number): PM => ({ def, doc, min, max })
const COLORS = (def: string[], doc = '颜色列表'): PM => ({ def, doc })

interface BgDef {
  label: string
  doc: string
  cls: 'C' | 'L'
  params: Record<string, PM>
  paint: (k: Ctx) => void
}

const DEFS: Record<string, BgDef> = {
  gradient: { label: '渐变', doc: 'Multi-stop linear gradient (OKLab); spin deg/s slowly rotates it. Safest default backdrop.', cls: 'C', params: { colors: COLORS(['#1f1c2c', '#928dab']), angle: P(135, '角度（度）'), spin: P(0, '旋转速度（度/秒）', -90, 90) }, paint: gradient },
  blobs: { label: '流体光斑', doc: 'Soft coloured blobs drifting on a dark base (mesh-gradient look). Calm, premium.', cls: 'C', params: { colors: COLORS(['#FF9FFC', '#5227FF', '#B497CF']), base: P('#120F17', '底色'), count: P(4, '光斑数', 1, 12), size: P(0.6, '大小（长边比例）', 0.1, 2), speed: P(0.05, '漂移频率（Hz）', 0, 1) }, paint: blobs },
  aurora: { label: '极光', doc: 'Aurora curtains from the top, colours ramp across x.', cls: 'C', params: { colors: COLORS(['#5227FF', '#7cff67', '#5227FF']), base: P('#05060f', '底色'), amplitude: P(1, '起伏', 0, 3), blend: P(0.5, '柔和度', 0.05, 1) }, paint: aurora },
  lightRays: { label: '丁达尔光束', doc: 'God rays from an off-screen anchor (origin top-center|top-left|…); subtle shimmering.', cls: 'C', params: { origin: P('top-center', '光源位置'), color: P('#ffffff', '光色'), base: P('#06070c', '底色'), speed: P(1, '速度', 0, 5), lightSpread: P(1, '扩散', 0.1, 5), rayLength: P(2, '光束长度（画宽倍数）', 0.2, 5), pulsating: P(false, '脉动') }, paint: lightRays },
  starburst: { label: '放射线', doc: 'Comic / variety-show sunburst rays rotating slowly; colors alternate per ray.', cls: 'C', params: { colors: COLORS(['#ffd400', '#ffb000']), rays: P(12, '射线数', 2, 100), spin: P(10, '转速（度/秒）', -180, 180), smoothness: P(0, '边缘柔化', 0, 1), originX: P(0.5, '中心 x'), originY: P(0.5, '中心 y'), vignette: P(0.35, '暗角', 0, 1) }, paint: starburst },
  gridRipple: { label: '波纹网格', doc: 'Tech grid lines rippling outward from the centre.', cls: 'C', params: { color: P('#ffffff', '线色'), base: P('#0b0d14', '底色'), size: P(10, '每短边几条线', 2, 60), ripple: P(0.05, '波动', 0, 0.3), thickness: P(0.0015, '线宽（S）', 0.0005, 0.01), speed: P(1, '速度', 0, 5), fade: P(0.9, '边缘淡出', 0, 1) }, paint: gridRipple },
  patterns: { label: '图案平铺', doc: 'Tiled dots|grid|diagonal|stripes|checker, optionally scrolling (scrollX/Y in S/s).', cls: 'C', params: { kind: P('dots', 'dots / grid / diagonal / stripes / checker'), color: P('#cacaca', '图案色'), base: P('#15171f', '底色'), alpha: P(0.4, '不透明度', 0, 1), size: P(0.0093, '图案大小（S）', 0.002, 0.1), spacing: P(2.5, '间距（倍）', 1, 10), scrollX: P(0.02, '横向滚动（S/秒）'), scrollY: P(0, '纵向滚动（S/秒）'), rotation: P(0, '旋转（度）') }, paint: patterns },
  starfield: { label: '星空', doc: 'Twinkling stars with slow parallax drift on a night gradient.', cls: 'C', params: { base: P('#050814', '顶部色'), base2: P('#0b1633', '底部色'), density: P(1, '密度', 0.1, 5), twinkle: P(0.5, '闪烁', 0, 1), drift: P(0.01, '漂移（S/秒）', 0, 0.2) }, paint: starfield },
  shootingStars: { label: '流星', doc: 'Night sky with occasional shooting stars (seeded schedule).', cls: 'C', params: { density: P(1, '流星密度', 0.1, 4), speed: P(1, '速度', 0.1, 5), color: P('#ffffff', '颜色') }, paint: shootingStars },
  meteorLanes: { label: '流星雨道', doc: 'Slanted hairline lanes with light beams sliding along some of them.', cls: 'C', params: { base: P('#1e1b4b', '顶部色'), base2: P('#312e81', '底部色'), spacing: P(0.037, '间距（S）', 0.01, 0.2), angle: P(12, '倾斜（度）'), beamProb: P(0.3, '光束比例', 0, 1), fastProb: P(0.3, '快速比例', 0, 1), color: P('#ffffff', '颜色') }, paint: meteorLanes },
  waveLines: { label: '流动细线', doc: 'Fine vertical lines bent by a flowing noise field (silk / fabric feel). Light base by default.', cls: 'C', params: { color: P('#1d1d1d', '线色'), base: P('#f4f1ea', '底色'), gapX: P(0.012, '线距（S）', 0.004, 0.1), ampX: P(0.03, '横向摆幅（S）', 0, 0.2), ampY: P(0.015, '纵向摆幅（S）', 0, 0.2), speed: P(1, '速度', 0, 5) }, paint: waveLines },
  wavyLayers: { label: '叠浪', doc: 'Three translucent sine waves rolling at the bottom (water / audio feel).', cls: 'C', params: { colors: COLORS(['rgba(255,64,129,0.45)', 'rgba(255,200,0,0.4)', 'rgba(0,229,255,0.4)']), base: P('#0f172a', '底色'), layers: P(3, '层数', 1, 6), amplitude: P(0.12, '振幅（画高比例）', 0, 0.5), speed: P(1, '速度', 0, 5) }, paint: wavyLayers },
  gradientBlinds: { label: '百叶渐变', doc: 'Gradient with a wandering spotlight and vertical blinds shading.', cls: 'C', params: { colors: COLORS(['#FF9FFC', '#5227FF']), angle: P(0, '渐变角度（度）'), count: P(16, '百叶数', 2, 64), depth: P(0.35, '百叶明暗', 0, 1), shine: P('left', 'left / right'), speed: P(0.15, '聚光移动（Hz）', 0, 2), spotRadius: P(0.5, '聚光半径', 0.05, 2) }, paint: gradientBlinds },
  slicedBars: { label: '切片律动', doc: 'Grid of rounded bars sliding in waves (techy texture).', cls: 'C', params: { colors: COLORS(['#FF9FFC', '#5227FF', '#B497CF']), base: P('#0d0b14', '底色'), columns: P(14, '列', 1, 60), rows: P(8, '行', 1, 40), thickness: P(0.12, '粗细', 0.02, 0.5), travel: P(0.7, '行程', 0, 1), speed: P(0.35, '速度', 0, 5) }, paint: slicedBars },
  radar: { label: '雷达', doc: 'Radar rings, spokes and a rotating sweep (search / scan / data themes).', cls: 'C', params: { color: P('#3cff9e', '颜色'), base: P('#03110b', '底色'), rings: P(8, '环数', 1, 30), spokes: P(8, '辐条', 0, 36), ringSpeed: P(0.25, '扩散速度', 0, 3), sweepSpeed: P(0.2, '扫描（圈/秒）', -3, 3), falloff: P(1, '衰减', 0.1, 5) }, paint: radar },
  matrixRain: { label: '代码雨', doc: 'Falling glyph streams (hacker / AI / data themes). Use sparingly behind text.', cls: 'C', params: { color: P('#2eff5c', '字色'), base: P('#020a04', '底色'), cell: P(0.02, '字格（S）', 0.008, 0.08), speed: P(10, '下落（格/秒）', 1, 40), tail: P(16, '拖尾长度', 4, 40), birthRate: P(0.5, '每列每秒新串数', 0.05, 3), charset: P(MATRIX_CHARS, '字符集') }, paint: matrixRain },
  bokeh: { label: '焦外光斑', doc: 'Soft out-of-focus light discs drifting and breathing (warm lifestyle / night city).', cls: 'C', params: { colors: COLORS(['#ffb36b', '#ff6fa5', '#8fa8ff', '#fff2c7']), base: P('#0c0a12', '底色'), count: P(24, '数量', 1, 80), size: P(1, '大小倍数', 0.2, 4), drift: P(0.01, '漂移（S/秒）', 0, 0.2), shape: P('circle', 'circle / hex') }, paint: bokeh },
  neonWaves: { label: '霓虹波', doc: 'Glowing neon sine lines with white cores.', cls: 'C', params: { colors: COLORS(['#ff2bd6', '#2bd9ff', '#8a5cff']), base: P('#07030f', '底色'), lines: P(5, '条数', 1, 12), amplitude: P(0.08, '振幅（画高比例）', 0, 0.4), speed: P(0.5, '速度', 0, 5) }, paint: neonWaves },
  noiseGradient: { label: '噪声渐变', doc: 'Domain-warped noise field through a colour ramp — organic premium backdrop (low-res field).', cls: 'L', params: { colors: COLORS(['#0f0c29', '#302b63', '#24243e', '#ff6fa5']), freq: P(1.5, '频率', 0.2, 8), warp: P(0.8, '扭曲', 0, 3), evolve: P(0.05, '演化速度', 0, 1), renderScale: P(12, '降采样倍数', 2, 16) }, paint: noiseGradient },
  grainient: { label: '颗粒渐变', doc: 'Warped three-colour gradient with fine grain (react-bits Grainient) — good brand backdrop.', cls: 'L', params: { colors: COLORS(['#FF9FFC', '#5227FF', '#B497CF']), timeSpeed: P(0.25, '速度', 0, 3), warpFrequency: P(5, '扭曲频率', 0, 20), warpAmplitude: P(50, '扭曲幅度（越大越平）', 1, 200), rotationAmount: P(500, '旋转量', 0, 2000), grain: P(0.08, '颗粒', 0, 0.5), renderScale: P(10, '降采样倍数', 2, 16) }, paint: grainient }
}

/** 背景目录（中文名 + 给 AI 的说明 + 类别 + 参数） */
export const BACKGROUND_PRESETS: Record<string, { label: string; doc: string; cls: 'C' | 'L'; params: Record<string, PM> }> = Object.fromEntries(
  Object.entries(DEFS).map(([k, v]) => [k, { label: v.label, doc: v.doc, cls: v.cls, params: v.params }])
)

export function resolveBackground(name: string): string | null {
  if (DEFS[name]) return name
  const low = String(name ?? '').toLowerCase()
  return Object.keys(DEFS).find((k) => k.toLowerCase() === low) ?? null
}

export function backgroundIssues(preset: string, params: unknown): string[] {
  const name = resolveBackground(preset)
  if (!name) return [`背景预设「${preset}」不存在；可用：${Object.keys(DEFS).join(' / ')}`]
  if (params === undefined || params === null) return []
  if (typeof params !== 'object' || Array.isArray(params)) return ['背景参数要是对象']
  const meta = DEFS[name].params
  const out: string[] = []
  for (const [k, v] of Object.entries(params as Params)) {
    const m = meta[k]
    if (!m) {
      if (!['speed', 'loop', 'seed'].includes(k)) out.push(`背景 ${name} 没有参数「${k}」；可用：${Object.keys(meta).join(', ')}`)
      continue
    }
    if (Array.isArray(m.def)) {
      if (!Array.isArray(v) || !v.length || v.some((x) => typeof x !== 'string' || !parseColor(x))) out.push(`背景 ${name}.${k} 要是颜色数组，例如 ["#ff6fa5", "#5227ff"]`)
    } else if (typeof m.def === 'number' && typeof v === 'number') {
      if ((m.min !== undefined && v < m.min) || (m.max !== undefined && v > m.max)) out.push(`背景 ${name}.${k}=${v} 超出范围 ${m.min}..${m.max}`)
    }
  }
  return out
}

/** 画一个背景铺满 (0,0,w,h)。params 里没写的用预设默认值；env.t 为片段内秒数 */
export function paintBackground(ctx: CanvasRenderingContext2D, preset: string, params: Params, env: BgEnv): void {
  const name = resolveBackground(preset) ?? 'gradient'
  const def = DEFS[name]
  const speed = typeof env.speed === 'number' ? env.speed : typeof params.speed === 'number' ? (params.speed as number) : 1
  const clipSec = env.clipSec > 0 ? env.clipSec : 5
  const clipT = clipSec * speed
  const loop = Boolean(env.loop ?? params.loop)
  const get = (k: string): unknown => (params[k] !== undefined ? params[k] : def.params[k]?.def)
  const k: Ctx = {
    c: ctx,
    w: env.w,
    h: env.h,
    S: env.S,
    T: env.t * speed,
    seed: env.seed | 0,
    loop,
    u: clipSec > 0 ? env.t / clipSec : 0,
    clipT,
    // 循环：整段正好走整数个周期（至少 1 个，不会把慢动作冻住）
    hz: (f) => (loop && clipT > 0 && f !== 0 ? (Math.sign(f) * Math.max(1, Math.round(Math.abs(f) * clipT))) / clipT : f),
    n: (key, d) => {
      const v = get(key)
      return typeof v === 'number' && Number.isFinite(v) ? v : d
    },
    s: (key, d) => {
      const v = get(key)
      return typeof v === 'string' && v ? v : d
    },
    cols: (key, d) => {
      const v = get(key)
      return Array.isArray(v) && v.length && v.every((x) => typeof x === 'string') ? (v as string[]) : d
    },
    b: (key, d) => {
      const v = get(key)
      return typeof v === 'boolean' ? v : d
    },
    p: params
  }
  ctx.save()
  try {
    def.paint(k)
  } finally {
    ctx.restore()
  }
}
