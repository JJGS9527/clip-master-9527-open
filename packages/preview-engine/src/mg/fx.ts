/**
 * 图层效果链 + 遮罩 / 轨道蒙版 / 混合模式（Canvas 2D）。
 *
 * 流程：drawWithEffects 把图层画进一块与画布同尺寸的离屏面（与 ctx 同一用户坐标系），按数组顺序跑效果，
 * 最后以单位变换贴回 ctx（乘 opacity、套 blend）。效果看到的是 α=1 的图层，透明度 / 混合只在最后合成时施加。
 *
 * 单位：效果参数里的长度是短边 S 的比例；换算成**设备像素**时再乘 ctx 当前变换的缩放（DPR / 父级缩放）
 * 和 env.scale（图层自身缩放）—— ctx.filter 的 blur 与 shadowBlur 都不受变换影响，必须给设备像素。
 * 随机类效果（故障、颗粒）按量化时间 floor(t·rate) 取随机数：同一帧永远同一结果，可随机跳帧。
 *
 * 代价分级：A 只做合成 / 滤镜；B 需要多次绘制（运动模糊、拖影、描边）；C 需要读像素（亮度蒙版、半调）。
 * 真正逐像素的效果（精确泛光、线性光类混合）标注「WebGL2 later」，这里给 Canvas 近似。
 *
 * 来源：99d「fx.ts」、99b §27–30（Konva 缓冲合成与设备像素规则、Lottie 遮罩 / 蒙版、Pixi 混合模式、
 * vfx-js / three 后期、Remotion 运动模糊、OpenToonz 发光与描边，报告 04、07、08、12、21、23、27）。
 */

import { acquireSurface, releaseSurface, canUseSurfaces, type Surface } from './surface'
import { rand } from './random'
import { easeFn } from './ease'
import { parseColor } from './color'
import type { Box } from './types'

export interface EffectSpec {
  type: string
  [k: string]: unknown
}

export interface FxEnv {
  /** 画面短边（用户单位，与 draw 回调同一坐标系） */
  S: number
  /** 片段内秒数 */
  t: number
  p: number
  clipSec: number
  fps?: number
  seed: number
  /** 图层自身缩放（scaleWithLayer），缺省 1 */
  scale?: number
}

/** 画图层内容：c 与原 ctx 同一用户坐标系；dt = 相对当前时间的偏移秒数（运动模糊 / 拖影用） */
export type LayerDraw = (c: CanvasRenderingContext2D, dt: number) => void

type ParamMeta = { def: unknown; min?: number; max?: number; doc: string }
type Params = Record<string, unknown>

/** 一次效果链运行的上下文（设备像素空间；面只覆盖工作区 region，左上角在画布的 (ox, oy)） */
interface Run {
  W: number
  H: number
  /** 工作区在画布上的偏移与画布尺寸（中心点等画面比例参数换算用） */
  ox: number
  oy: number
  CW: number
  CH: number
  env: FxEnv
  /** 长度（S 比例）→ 设备像素 */
  L: (v: number) => number
  /** 新的透明面（画布尺寸、单位变换） */
  blank: () => Surface
  /** 在 dt 秒偏移处重画图层 */
  renderAt: (dt: number) => Surface
  /** 内容的设备像素包围盒（懒计算，读一次小图的像素） */
  bounds: () => Box
  held: Surface[]
}

const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const str = (v: unknown, d: string): string => (typeof v === 'string' && v ? v : d)
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d)
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)

function blit(dst: Surface, src: Surface, dx = 0, dy = 0): void {
  dst.ctx.drawImage(src.canvas, 0, 0, src.w, src.h, dx, dy, src.w, src.h)
}

function copyOf(run: Run, src: Surface): Surface {
  const s = run.blank()
  blit(s, src)
  return s
}

/** 纯色剪影：保留 src 的 α，颜色换成 color */
function silhouette(run: Run, src: Surface, color: string): Surface {
  const s = copyOf(run, src)
  s.ctx.globalCompositeOperation = 'source-in'
  s.ctx.fillStyle = color
  s.ctx.fillRect(0, 0, s.w, s.h)
  s.ctx.globalCompositeOperation = 'source-over'
  return s
}

/** 内容包围盒：缩到 ≤128px 读 α，边缘外扩一格 */
function measureBounds(src: Surface): Box {
  const k = Math.min(1, 128 / Math.max(src.w, src.h))
  const w = Math.max(1, Math.ceil(src.w * k))
  const h = Math.max(1, Math.ceil(src.h * k))
  const t = acquireSurface(w, h)
  try {
    t.ctx.drawImage(src.canvas, 0, 0, src.w, src.h, 0, 0, w, h)
    const d = t.ctx.getImageData(0, 0, w, h).data
    let x0 = w
    let y0 = h
    let x1 = -1
    let y1 = -1
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (d[(y * w + x) * 4 + 3] > 1) {
          if (x < x0) x0 = x
          if (x > x1) x1 = x
          if (y < y0) y0 = y
          if (y > y1) y1 = y
        }
      }
    }
    if (x1 < 0) return { x: 0, y: 0, w: 0, h: 0 }
    const bx = Math.max(0, (x0 - 1) / k)
    const by = Math.max(0, (y0 - 1) / k)
    return { x: bx, y: by, w: Math.min(src.w, (x1 + 2) / k) - bx, h: Math.min(src.h, (y1 + 2) / k) - by }
  } finally {
    releaseSurface(t)
  }
}

interface EffectDef {
  label: string
  doc: string
  cost: 'A' | 'B' | 'C'
  params: Record<string, ParamMeta>
  apply: (run: Run, src: Surface, p: Params) => Surface
}

const M = (def: unknown, doc: string, min?: number, max?: number): ParamMeta => ({ def, doc, min, max })

// 发光：着色剪影多层模糊叠加，内容画在上面
function glow(run: Run, src: Surface, p: Params): Surface {
  const out = run.blank()
  const color = typeof p.color === 'string' && p.color ? p.color : null
  const G = color ? silhouette(run, src, color) : src
  const passes = clamp(Math.round(num(p.passes, 1)), 1, 3)
  const strength = clamp(num(p.strength, 1), 0, 3)
  const radius = run.L(num(p.radius, 0.012))
  const under = bool(p.under, true)
  const knockout = bool(p.knockout, false)
  const c = out.ctx
  if (!under && !knockout) blit(out, src)
  for (let j = 0; j < passes; j += 1) {
    const reps = Math.max(1, Math.ceil(strength))
    const a = (strength * [1, 0.6, 0.35][j]) / reps
    c.filter = `blur(${Math.max(0.1, radius * Math.pow(2, j)).toFixed(2)}px)`
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = clamp(a, 0, 1)
    for (let r = 0; r < reps; r += 1) blit(out, G)
  }
  c.filter = 'none'
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  if (under && !knockout) blit(out, src)
  if (G !== src) releaseSurface(G)
  return out
}

// 泛光：亮部阈值 → 半分辨率多级模糊叠加（Canvas 近似；精确版 WebGL2 later）
function bloom(run: Run, src: Surface, p: Params): Surface {
  const th = clamp(num(p.threshold, 0.7), 0, 0.98)
  const intensity = clamp(num(p.intensity, 1.2), 0, 5)
  const scatter = clamp(num(p.scatter, 0.7), 0, 1)
  const levels = clamp(Math.round(num(p.levels, 4)), 1, 6)
  const sigma0 = run.L(num(p.sigma0, 0.004))
  const hw = Math.max(1, Math.ceil(run.W / 2))
  const hh = Math.max(1, Math.ceil(run.H / 2))
  const half = acquireSurface(hw, hh)
  run.held.push(half)
  half.ctx.filter = `brightness(${(1 / (1 + th)).toFixed(4)}) contrast(${((1 + th) / (1 - th)).toFixed(4)})`
  half.ctx.drawImage(src.canvas, 0, 0, src.w, src.h, 0, 0, hw, hh)
  half.ctx.filter = 'none'
  const out = copyOf(run, src)
  const ws: number[] = []
  for (let k = 0; k < levels; k += 1) ws.push(clamp(1 + scatter * (levels - 1) - k, 0, 1))
  const sum = ws.reduce((a, b) => a + b, 0) || 1
  const c = out.ctx
  c.globalCompositeOperation = 'lighter'
  for (let k = 0; k < levels; k += 1) {
    if (ws[k] <= 0) continue
    // filter 作用在目标空间（全分辨率），所以 σ 直接用全分辨率像素
    c.filter = `blur(${Math.max(0.1, sigma0 * Math.pow(2, k)).toFixed(2)}px)`
    c.globalAlpha = clamp((intensity * ws[k]) / sum, 0, 1)
    c.drawImage(half.canvas, 0, 0, hw, hh, 0, 0, run.W, run.H)
  }
  c.filter = 'none'
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  return out
}

/**
 * 只要阴影不要本体：纯色剪影 + blur 滤镜 + 偏移（等价于 shadowBlur = 2σ 的投影）。
 * 不用「画到画布外再用 shadowOffset 挪回来」的老办法 —— 两万像素的偏移让 Skia 走慢路径，1080p 要 20ms+。
 */
function shadowOnly(run: Run, dst: Surface, src: Surface, dx: number, dy: number, blur: number, color: string): void {
  const rgba = parseColor(color) ?? { r: 0, g: 0, b: 0, a: 0.35 }
  const T = silhouette(run, src, `rgb(${Math.round(rgba.r * 255)},${Math.round(rgba.g * 255)},${Math.round(rgba.b * 255)})`)
  run.held.push(T)
  const c = dst.ctx
  c.save()
  c.globalAlpha *= rgba.a
  if (blur > 0.6) c.filter = `blur(${(blur / 2).toFixed(2)}px)`
  blit(dst, T, dx, dy)
  c.restore()
}

// 投影
function dropShadow(run: Run, src: Surface, p: Params): Surface {
  const out = run.blank()
  const ang = p.angle !== undefined ? (num(p.angle, 135) * Math.PI) / 180 : null
  const dist = run.L(num(p.distance, 0.013))
  const dx = ang !== null ? Math.sin(ang) * dist : run.L(num(p.x, 0.006))
  const dy = ang !== null ? -Math.cos(ang) * dist : run.L(num(p.y, 0.012))
  const color = str(p.color, 'rgba(0,0,0,0.35)')
  shadowOnly(run, out, src, dx, dy, run.L(num(p.blur, 0.02)), color)
  if (!bool(p.knockout, false)) blit(out, src)
  return out
}

// 长投影：剪影沿方向倍增平移（log₂L 次），末端渐隐
function longShadow(run: Run, src: Surface, p: Params): Surface {
  const color = str(p.color, 'rgba(0,0,0,0.35)')
  const rgba = parseColor(color) ?? { r: 0, g: 0, b: 0, a: 0.35 }
  const T = silhouette(run, src, `rgb(${Math.round(rgba.r * 255)},${Math.round(rgba.g * 255)},${Math.round(rgba.b * 255)})`)
  run.held.push(T)
  // 角度与全库一致：0° = 上、顺时针；缺省 135° = 右下（扁平风长投影的惯例方向）
  const a = (num(p.angle, 135) * Math.PI) / 180
  const ux = Math.sin(a)
  const uy = -Math.cos(a)
  const len = run.L(num(p.length, 0.15))
  let reach = 0
  while (reach < len) {
    const s = Math.max(1, Math.min(reach + 1, len - reach))
    T.ctx.drawImage(T.canvas, 0, 0, T.w, T.h, s * ux, s * uy, T.w, T.h)
    reach += s
  }
  const fade = clamp(num(p.fade, 1), 0, 1)
  if (fade > 0) {
    const b = run.bounds()
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    const g = T.ctx.createLinearGradient(cx, cy, cx + ux * (len + Math.hypot(b.w, b.h) / 2), cy + uy * (len + Math.hypot(b.w, b.h) / 2))
    g.addColorStop(0, 'rgba(0,0,0,1)')
    g.addColorStop(1, `rgba(0,0,0,${(1 - fade).toFixed(3)})`)
    T.ctx.globalCompositeOperation = 'destination-in'
    T.ctx.fillStyle = g
    T.ctx.fillRect(0, 0, T.w, T.h)
    T.ctx.globalCompositeOperation = 'source-over'
  }
  const out = run.blank()
  out.ctx.globalAlpha = rgba.a
  blit(out, T)
  out.ctx.globalAlpha = 1
  blit(out, src)
  return out
}

// 厚度挤出：按 4 档明暗把压暗的副本（或指定颜色的剪影）从后往前叠，正面最后画
function extrude(run: Run, src: Surface, p: Params): Surface {
  const depth = run.L(num(p.depth, 0.03))
  const a = (num(p.angle, 135) * Math.PI) / 180
  const ux = Math.sin(a)
  const uy = -Math.cos(a)
  const N = clamp(Math.round(depth), 1, 48)
  const step = depth / N
  const color = typeof p.color === 'string' && p.color ? p.color : null
  const out = run.blank()
  const buckets = 4
  const base = color ? silhouette(run, src, color) : src
  if (base !== src) run.held.push(base)
  for (let b = buckets - 1; b >= 0; b -= 1) {
    // 远处更暗（DepthText 的二次明暗坡）
    const shade = 0.42 + 0.3 * (1 - Math.pow((b + 0.5) / buckets, 2))
    const T = run.blank()
    run.held.push(T)
    T.ctx.filter = `brightness(${shade.toFixed(3)})`
    blit(T, base)
    T.ctx.filter = 'none'
    for (let i = N; i >= 1; i -= 1) {
      if (Math.min(buckets - 1, Math.floor(((i - 1) / N) * buckets)) !== b) continue
      blit(out, T, ux * step * i, uy * step * i)
    }
  }
  blit(out, src)
  return out
}

// 内阴影 / 内发光：颜色减去（偏移的）内容 → 模糊 → 只画在内容上（source-atop）
function innerShade(run: Run, src: Surface, p: Params, glowMode: boolean): Surface {
  const T = run.blank()
  run.held.push(T)
  T.ctx.fillStyle = str(p.color, glowMode ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.5)')
  T.ctx.fillRect(0, 0, T.w, T.h)
  T.ctx.globalCompositeOperation = 'destination-out'
  blit(T, src, glowMode ? 0 : run.L(num(p.x, 0.004)), glowMode ? 0 : run.L(num(p.y, 0.006)))
  const out = copyOf(run, src)
  out.ctx.globalCompositeOperation = 'source-atop'
  out.ctx.filter = `blur(${Math.max(0.1, run.L(num(p.blur, 0.012)) / 2).toFixed(2)}px)`
  out.ctx.globalAlpha = clamp(num(p.strength, 1), 0, 1)
  blit(out, T)
  out.ctx.filter = 'none'
  out.ctx.globalAlpha = 1
  out.ctx.globalCompositeOperation = 'source-over'
  return out
}

/** 剪影膨胀：在 region 内按 1–3 个圆环盖章（每环 8–32 个角度），返回新面 */
function dilate(run: Run, T: Surface, wpx: number, region: Box): Surface {
  const ring = run.blank()
  run.held.push(ring)
  const { x: rx, y: ry, w: rw, h: rh } = region
  if (rw <= 0 || rh <= 0) return ring
  blit(ring, T)
  const J = clamp(Math.ceil(wpx / 3), 1, 3)
  for (let j = 1; j <= J; j += 1) {
    const r = (wpx * j) / J
    const K = clamp(Math.ceil((2 * Math.PI * r) / 2), 8, 32)
    for (let k = 0; k < K; k += 1) {
      const a = (k / K) * Math.PI * 2
      ring.ctx.drawImage(T.canvas, rx, ry, rw, rh, rx + Math.cos(a) * r, ry + Math.sin(a) * r, rw, rh)
    }
  }
  return ring
}

// 描边（剪影外扩 / 内缩）：适合图片、贴纸的白边；矢量图层优先用原生描边
function outline(run: Run, src: Surface, p: Params): Surface {
  const wpx = Math.max(0.5, run.L(num(p.width, 0.006)))
  const color = str(p.color, '#FFFFFF')
  const T = silhouette(run, src, color)
  run.held.push(T)
  const b = run.bounds()
  const pad = Math.ceil(wpx) + 2
  const rx = Math.max(0, Math.floor(b.x - pad))
  const ry = Math.max(0, Math.floor(b.y - pad))
  const region = { x: rx, y: ry, w: Math.min(run.W, Math.ceil(b.x + b.w + pad)) - rx, h: Math.min(run.H, Math.ceil(b.y + b.h + pad)) - ry }
  const out = run.blank()
  const soft = num(p.softness, 0)
  const alpha = clamp(num(p.opacity, 1), 0, 1)
  if (str(p.position, 'outside') === 'inside') {
    // 内描边：内容 ∩ 膨胀后的「内容之外」
    const inv = run.blank()
    run.held.push(inv)
    inv.ctx.fillStyle = '#000'
    inv.ctx.fillRect(0, 0, inv.w, inv.h)
    inv.ctx.globalCompositeOperation = 'destination-out'
    blit(inv, src)
    const band = dilate(run, inv, wpx, region)
    const edge = copyOf(run, T)
    run.held.push(edge)
    edge.ctx.globalCompositeOperation = 'destination-in'
    blit(edge, band)
    blit(out, src)
    out.ctx.globalAlpha = alpha
    if (soft > 0) out.ctx.filter = `blur(${(soft * wpx).toFixed(2)}px)`
    blit(out, edge)
  } else {
    const ring = dilate(run, T, wpx, region)
    out.ctx.globalAlpha = alpha
    if (soft > 0) out.ctx.filter = `blur(${(soft * wpx).toFixed(2)}px)`
    blit(out, ring)
    out.ctx.filter = 'none'
    out.ctx.globalAlpha = 1
    blit(out, src)
  }
  out.ctx.filter = 'none'
  out.ctx.globalAlpha = 1
  return out
}

// 运动模糊：快门窗口内居中子帧采样，lighter 累加 1/N（每个子帧都是图层自己的纯函数重画）
function motionBlur(run: Run, _src: Surface, p: Params): Surface {
  const fps = run.env.fps ?? 30
  const shutter = clamp(num(p.shutterAngle, 180), 0, 720) / 360 / fps
  const N = clamp(Math.round(num(p.samples, 6)), 1, 32)
  const out = run.blank()
  out.ctx.globalCompositeOperation = 'lighter'
  out.ctx.globalAlpha = 1 / N
  for (let k = 0; k < N; k += 1) {
    let dt = ((k + 0.5) / N - 0.5) * shutter
    const T = run.env.t + dt
    if (T < 0) dt = -run.env.t
    else if (T > run.env.clipSec) dt = run.env.clipSec - run.env.t
    const s = run.renderAt(dt)
    blit(out, s)
    releaseSurface(s)
  }
  out.ctx.globalAlpha = 1
  out.ctx.globalCompositeOperation = 'source-over'
  return out
}

// 拖影：最近几个时刻的副本按 decay^k 从旧到新叠，最后画当前
function echo(run: Run, src: Surface, p: Params): Surface {
  const count = clamp(Math.round(num(p.count, 5)), 1, 16)
  const lag = Math.max(0.005, num(p.lag, 0.05))
  const decay = clamp(num(p.decay, 0.6), 0, 1)
  const out = run.blank()
  out.ctx.globalCompositeOperation = str(p.blend, 'source-over') as GlobalCompositeOperation
  for (let k = count; k >= 1; k -= 1) {
    if (run.env.t - k * lag < 0) continue
    const s = run.renderAt(-k * lag)
    out.ctx.globalAlpha = Math.pow(decay, k)
    blit(out, s)
    releaseSurface(s)
  }
  out.ctx.globalAlpha = 1
  out.ctx.globalCompositeOperation = 'source-over'
  blit(out, src)
  return out
}

// 方向模糊 / 缩放模糊：k 个变换副本加权平均（精确版 WebGL2 later）
function blurCopies(run: Run, src: Surface, p: Params, zoom: boolean): Surface {
  const out = run.blank()
  const c = out.ctx
  const b = run.bounds()
  const k = clamp(Math.round(num(p.samples, 10)), 3, 16)
  // center 是画面比例；工作区可能只是画布的一块，换算时减去偏移
  const cx = Array.isArray(p.center) ? num(p.center[0], 0.5) * run.CW - run.ox : b.x + b.w / 2
  const cy = Array.isArray(p.center) ? num(p.center[1], 0.5) * run.CH - run.oy : b.y + b.h / 2
  const a = (num(p.angle, 90) * Math.PI) / 180
  const len = run.L(num(p.length, 0.02))
  const amount = num(p.amount, 0.05)
  let wsum = 0
  const ws: number[] = []
  for (let i = 0; i < k; i += 1) {
    const o = i / (k - 1) - 0.5
    const w = Math.exp((-o * o) / 0.125)
    ws.push(w)
    wsum += w
  }
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < k; i += 1) {
    const o = i / (k - 1) - 0.5
    c.globalAlpha = ws[i] / wsum
    c.save()
    if (zoom) {
      const s = 1 + amount * (o + 0.5)
      c.translate(cx, cy)
      c.scale(s, s)
      c.translate(-cx, -cy)
    } else c.translate(Math.sin(a) * len * o, -Math.cos(a) * len * o)
    blit(out, src)
    c.restore()
  }
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  return out
}

/** 单通道副本：multiply 纯色 → destination-in 恢复 α */
function channelCopy(run: Run, src: Surface, color: string): Surface {
  const s = copyOf(run, src)
  s.ctx.globalCompositeOperation = 'multiply'
  s.ctx.fillStyle = color
  s.ctx.fillRect(0, 0, s.w, s.h)
  s.ctx.globalCompositeOperation = 'destination-in'
  blit(s, src)
  s.ctx.globalCompositeOperation = 'source-over'
  run.held.push(s)
  return s
}

// 色散：R / G / B 三份副本错位，lighter 合成
function rgbSplit(run: Run, src: Surface, p: Params): Surface {
  const d = run.L(num(p.amount, 0.006))
  if (d < 0.25) return src
  const a = (num(p.angle, 90) * Math.PI) / 180
  const r = channelCopy(run, src, '#ff0000')
  const g = channelCopy(run, src, '#00ff00')
  const bl = channelCopy(run, src, '#0000ff')
  const out = run.blank()
  out.ctx.globalCompositeOperation = 'lighter'
  if (str(p.mode, 'linear') === 'radial') {
    const b = run.bounds()
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    const rel = d / Math.max(1, Math.max(b.w, b.h) / 2)
    for (const [s, k] of [
      [r, 1 + rel],
      [g, 1],
      [bl, 1 - rel]
    ] as const) {
      out.ctx.save()
      out.ctx.translate(cx, cy)
      out.ctx.scale(k, k)
      out.ctx.translate(-cx, -cy)
      blit(out, s)
      out.ctx.restore()
    }
  } else {
    blit(out, g)
    blit(out, r, Math.sin(a) * d, -Math.cos(a) * d)
    blit(out, bl, -Math.sin(a) * d, Math.cos(a) * d)
  }
  out.ctx.globalCompositeOperation = 'source-over'
  return out
}

// 故障：按量化时间步取随机的横向切片错位 + 切片内色散幽灵
function glitch(run: Run, src: Surface, p: Params): Surface {
  const t = run.env.t
  const rate = Math.max(1, num(p.rate, 12))
  const n = Math.floor(t * rate + 1e-9)
  const mode = str(p.bursts, 'auto')
  const on = mode === 'always' || (t * 0.73) % 1 > 0.8 || (t * 0.91) % 1 > 0.8
  const I = clamp(num(p.intensity, 1), 0, 3) * (on ? 1 : mode === 'mild' ? 1 / 3 : 0)
  if (I <= 0) return src
  const seed = Math.round(num(p.seed, run.env.seed)) + n * 7919
  const b = run.bounds()
  const out = copyOf(run, src)
  const slices = clamp(Math.round(num(p.slices, 8)), 1, 32)
  const h0 = num(Array.isArray(p.sliceH) ? p.sliceH[0] : undefined, 0.01)
  const h1 = num(Array.isArray(p.sliceH) ? p.sliceH[1] : undefined, 0.08)
  const shift = run.L(num(p.shift, 0.06)) * I
  const rgb = run.L(num(p.rgb, 0.008)) * I
  const ghostR = rgb > 0.5 ? channelCopy(run, src, '#ff0040') : null
  const ghostB = rgb > 0.5 ? channelCopy(run, src, '#00c8ff') : null
  for (let i = 0; i < slices; i += 1) {
    if (rand(seed, i, 3) >= 0.6) continue
    const y = b.y + rand(seed, i, 0) * b.h
    const h = Math.max(1, (h0 + (h1 - h0) * rand(seed, i, 1)) * b.h)
    const dx = shift * (2 * rand(seed, i, 2) - 1)
    out.ctx.clearRect(0, y, run.W, h)
    out.ctx.drawImage(src.canvas, 0, y, run.W, h, dx, y, run.W, h)
    if (ghostR && ghostB) {
      out.ctx.globalCompositeOperation = 'lighter'
      out.ctx.globalAlpha = 0.55
      out.ctx.drawImage(ghostR.canvas, 0, y, run.W, h, dx + rgb, y, run.W, h)
      out.ctx.drawImage(ghostB.canvas, 0, y, run.W, h, dx - rgb, y, run.W, h)
      out.ctx.globalAlpha = 1
      out.ctx.globalCompositeOperation = 'source-over'
    }
  }
  return out
}

let grainTiles: HTMLCanvasElement[] | null = null

/** 8 块 256² 灰度颗粒（均值 128），首次使用时按固定种子烘焙 */
function tiles(): HTMLCanvasElement[] {
  if (grainTiles) return grainTiles
  grainTiles = []
  for (let k = 0; k < 8; k += 1) {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 256
    const x = c.getContext('2d') as CanvasRenderingContext2D
    const img = x.createImageData(256, 256)
    for (let i = 0; i < 256 * 256; i += 1) {
      const v = Math.round(128 + (rand(0x6a1, k * 65536 + i, 5) - 0.5) * 2 * 110)
      img.data[i * 4] = v
      img.data[i * 4 + 1] = v
      img.data[i * 4 + 2] = v
      img.data[i * 4 + 3] = 255
    }
    x.putImageData(img, 0, 0)
    grainTiles.push(c)
  }
  return grainTiles
}

// 胶片颗粒：每 hold 帧换一块颗粒图并随机偏移，overlay 叠在内容上
function grain(run: Run, src: Surface, p: Params): Surface {
  const amount = clamp(num(p.amount, 0.06), 0, 1)
  if (amount <= 0) return src
  const fps = run.env.fps ?? 30
  const hold = Math.max(1, Math.round(num(p.hold, 2)))
  const step = bool(p.animated, true) ? Math.floor(Math.floor(run.env.t * fps + 1e-9) / hold) : 0
  const seed = Math.round(num(p.seed, run.env.seed))
  const tile = tiles()[Math.floor(rand(seed, step, 1) * 8)]
  const G = run.blank()
  run.held.push(G)
  const pat = G.ctx.createPattern(tile, 'repeat')
  if (!pat) return src
  const k = Math.max(0.25, (num(p.size, 1) * run.L(1)) / 1080)
  pat.setTransform(new DOMMatrix([k, 0, 0, k, rand(seed, step, 2) * 256 * k, rand(seed, step, 3) * 256 * k]))
  G.ctx.fillStyle = pat
  G.ctx.fillRect(0, 0, G.w, G.h)
  const out = copyOf(run, src)
  out.ctx.globalCompositeOperation = str(p.blend, 'overlay') as GlobalCompositeOperation
  out.ctx.globalAlpha = amount
  blit(out, G)
  out.ctx.globalAlpha = 1
  out.ctx.globalCompositeOperation = 'destination-in'
  blit(out, src)
  out.ctx.globalCompositeOperation = 'source-over'
  return out
}

// 暗角：椭圆径向渐变压暗内容边缘
function vignette(run: Run, src: Surface, p: Params): Surface {
  const amount = clamp(num(p.amount, 0.5), 0, 1)
  const inner = clamp(num(p.inner, 0.45), 0, 1)
  const outer = Math.max(inner + 0.01, num(p.outer, 1))
  const power = Math.max(0.1, num(p.power, 2))
  const rgba = parseColor(str(p.color, '#000')) ?? { r: 0, g: 0, b: 0, a: 1 }
  const b = run.bounds()
  const out = copyOf(run, src)
  const c = out.ctx
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const R = Math.hypot(b.w, b.h) / 2 || 1
  c.save()
  c.translate(cx, cy)
  c.scale(b.w / Math.max(1, Math.hypot(b.w, b.h)) * Math.SQRT2, b.h / Math.max(1, Math.hypot(b.w, b.h)) * Math.SQRT2)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, R * outer)
  for (let i = 0; i <= 8; i += 1) {
    const r = inner + ((outer - inner) * i) / 8
    const a = amount * Math.pow(i / 8, power) * rgba.a
    g.addColorStop(Math.min(1, r / outer), `rgba(${Math.round(rgba.r * 255)},${Math.round(rgba.g * 255)},${Math.round(rgba.b * 255)},${a.toFixed(4)})`)
  }
  c.globalCompositeOperation = 'source-atop'
  c.fillStyle = g
  c.fillRect(-R * 3, -R * 3, R * 6, R * 6)
  c.restore()
  return out
}

// 扫光：一条柔边亮带沿 angle 方向扫过内容（source-atop，只照亮内容）
function lightSweep(run: Run, src: Surface, p: Params): Surface {
  const dur = Math.max(0.05, num(p.dur, 0.8))
  const delay = num(p.delay, 0.3)
  const every = num(p.every, 0)
  const local = every > 0 ? ((run.env.t % every) + every) % every : run.env.t
  const u = (local - delay) / dur
  if (u <= 0 || u >= 1) return src
  const e = easeFn(p.ease ?? 'sine.inOut')(u)
  const b = run.bounds()
  const D = Math.hypot(b.w, b.h)
  const w = clamp(num(p.width, 0.3), 0.02, 2) * D
  const soft = clamp(num(p.softness, 0.6), 0, 1)
  const a = (num(p.angle, 120) * Math.PI) / 180
  const ux = Math.sin(a)
  const uy = -Math.cos(a)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const xc = -D / 2 - w + (D + 2 * w) * e
  const g = src.ctx.createLinearGradient(cx + ux * (xc - w / 2), cy + uy * (xc - w / 2), cx + ux * (xc + w / 2), cy + uy * (xc + w / 2))
  const rgba = parseColor(str(p.color, '#FFFFFF')) ?? { r: 1, g: 1, b: 1, a: 1 }
  const op = clamp(num(p.opacity, 0.8), 0, 1) * rgba.a
  const col = (al: number): string => `rgba(${Math.round(rgba.r * 255)},${Math.round(rgba.g * 255)},${Math.round(rgba.b * 255)},${al.toFixed(4)})`
  g.addColorStop(0, col(0))
  g.addColorStop(clamp(soft / 2, 0.001, 0.499), col(op))
  g.addColorStop(clamp(1 - soft / 2, 0.501, 0.999), col(op))
  g.addColorStop(1, col(0))
  const out = copyOf(run, src)
  out.ctx.globalCompositeOperation = str(p.blend, 'source-atop') === 'lighter' ? 'lighter' : 'source-atop'
  out.ctx.fillStyle = g
  out.ctx.fillRect(b.x, b.y, b.w, b.h)
  if (out.ctx.globalCompositeOperation === 'lighter') {
    out.ctx.globalCompositeOperation = 'destination-in'
    blit(out, src)
  }
  out.ctx.globalCompositeOperation = 'source-over'
  return out
}

// 调色：一条 ctx.filter（亮度 / 对比 / 饱和 / 色相 / 灰度 / 褐色 / 反相 / 模糊）
function adjust(run: Run, src: Surface, p: Params): Surface {
  const parts: string[] = []
  const add = (k: string, v: number, rest: number, unit = ''): void => {
    if (Math.abs(v - rest) > 1e-6) parts.push(`${k}(${v}${unit})`)
  }
  add('brightness', num(p.brightness, 1), 1)
  add('contrast', num(p.contrast, 1), 1)
  add('saturate', num(p.saturate, 1), 1)
  add('hue-rotate', num(p.hue, 0), 0, 'deg')
  add('grayscale', num(p.grayscale, 0), 0)
  add('sepia', num(p.sepia, 0), 0)
  add('invert', num(p.invert, 0), 0)
  const bl = run.L(num(p.blur, 0))
  if (bl > 0.1) parts.push(`blur(${bl.toFixed(2)}px)`)
  if (!parts.length) return src
  const out = run.blank()
  out.ctx.filter = parts.join(' ')
  blit(out, src)
  out.ctx.filter = 'none'
  return out
}

// 着色：tint = 半透明色盖在内容上；colorize = 去色后乘上颜色
function tint(run: Run, src: Surface, p: Params): Surface {
  const color = str(p.color, '#FF3366')
  const out = run.blank()
  if (str(p.mode, 'tint') === 'colorize') {
    out.ctx.filter = 'grayscale(1)'
    blit(out, src)
    out.ctx.filter = 'none'
    out.ctx.globalCompositeOperation = 'multiply'
    out.ctx.fillStyle = color
    out.ctx.fillRect(0, 0, out.w, out.h)
    out.ctx.globalCompositeOperation = 'destination-in'
    blit(out, src)
  } else {
    blit(out, src)
    out.ctx.globalCompositeOperation = 'source-atop'
    out.ctx.globalAlpha = clamp(num(p.amount, 0.5), 0, 1)
    out.ctx.fillStyle = color
    out.ctx.fillRect(0, 0, out.w, out.h)
    out.ctx.globalAlpha = 1
  }
  out.ctx.globalCompositeOperation = 'source-over'
  return out
}

// 双色调（快速近似）：灰度 → multiply 高光色 → screen 暗部色 → 恢复 α
function duotone(run: Run, src: Surface, p: Params): Surface {
  const out = run.blank()
  out.ctx.filter = `grayscale(1) contrast(${num(p.contrast, 1.1)})`
  blit(out, src)
  out.ctx.filter = 'none'
  out.ctx.globalCompositeOperation = 'multiply'
  out.ctx.fillStyle = str(p.highlight, '#FF6AC1')
  out.ctx.fillRect(0, 0, out.w, out.h)
  out.ctx.globalCompositeOperation = 'screen'
  out.ctx.fillStyle = str(p.shadow, '#1B0B3A')
  out.ctx.fillRect(0, 0, out.w, out.h)
  out.ctx.globalCompositeOperation = 'destination-in'
  blit(out, src)
  out.ctx.globalCompositeOperation = 'source-over'
  return out
}

// 像素化：缩到 cell 网格再最近邻放大
function pixelate(run: Run, src: Surface, p: Params): Surface {
  const cell = Math.max(1, run.L(num(p.cell, 0.02)))
  if (cell < 1.5) return src
  const b = run.bounds()
  const sw = Math.max(1, Math.ceil(b.w / cell))
  const sh = Math.max(1, Math.ceil(b.h / cell))
  const small = acquireSurface(sw, sh)
  run.held.push(small)
  small.ctx.drawImage(src.canvas, b.x, b.y, sw * cell, sh * cell, 0, 0, sw, sh)
  const out = run.blank()
  out.ctx.imageSmoothingEnabled = false
  out.ctx.drawImage(small.canvas, 0, 0, sw, sh, b.x, b.y, sw * cell, sh * cell)
  out.ctx.imageSmoothingEnabled = true
  return out
}

// ── 目录 ────────────────────────────────────────────────────────────

const DEFS: Record<string, EffectDef> = {
  glow: {
    label: '外发光',
    doc: 'Soft light around the layer. radius (S) 0.005 subtle · 0.02 strong; color tints it; passes:3 = neon; knockout:true = glow only.',
    cost: 'A',
    params: { radius: M(0.012, '模糊半径（S）', 0, 0.2), strength: M(1, '强度 0..3', 0, 3), color: M(null, '发光颜色（缺省用图层自身颜色）'), passes: M(1, '层数 1..3（3 = 霓虹）', 1, 3), under: M(true, '发光在内容下面'), knockout: M(false, '只留发光') },
    apply: glow
  },
  bloom: {
    label: '泛光',
    doc: 'Only bright parts spill light (neon, particles, light fx). threshold 0..1, intensity ~1.2. For plain halos use glow.',
    cost: 'A',
    params: { threshold: M(0.7, '亮度阈值', 0, 0.98), intensity: M(1.2, '强度', 0, 5), scatter: M(0.7, '扩散 0..1', 0, 1), levels: M(4, '级数', 1, 6), sigma0: M(0.004, '首级模糊（S）', 0, 0.05) },
    apply: bloom
  },
  dropShadow: {
    label: '投影',
    doc: 'Drop shadow: x/y offset (S) or angle+distance, blur (S), color. Keeps text readable on busy video.',
    cost: 'A',
    params: { x: M(0.006, '水平偏移（S）'), y: M(0.012, '垂直偏移（S）'), angle: M(undefined, '方向（度，0 = 上，给了就用 angle+distance）'), distance: M(0.013, '距离（S）'), blur: M(0.02, '模糊（S）', 0, 0.2), color: M('rgba(0,0,0,0.35)', '阴影颜色'), knockout: M(false, '只留阴影') },
    apply: dropShadow
  },
  longShadow: {
    label: '长投影',
    doc: 'Flat-design long shadow streaking in one direction (angle deg, length S), fading out.',
    cost: 'B',
    params: { angle: M(135, '方向（度，0 = 上，135 = 右下）'), length: M(0.15, '长度（S）', 0, 1), color: M('rgba(0,0,0,0.35)', '颜色'), fade: M(1, '渐隐 0..1', 0, 1) },
    apply: longShadow
  },
  extrude: {
    label: '立体挤出',
    doc: '3D extruded thickness behind text / logo (depth S, angle deg); color null = darkened copy of the layer.',
    cost: 'B',
    params: { depth: M(0.03, '厚度（S）', 0, 0.2), angle: M(135, '方向（度）'), color: M(null, '侧面颜色（缺省自动压暗）') },
    apply: extrude
  },
  innerShadow: {
    label: '内阴影',
    doc: 'Shadow inside the layer edges (inset / pressed look).',
    cost: 'A',
    params: { x: M(0.004, '水平偏移（S）'), y: M(0.006, '垂直偏移（S）'), blur: M(0.012, '模糊（S）', 0, 0.2), color: M('rgba(0,0,0,0.5)', '颜色') },
    apply: (run, src, p) => innerShade(run, src, p, false)
  },
  innerGlow: {
    label: '内发光',
    doc: 'Light glowing inward from the layer edges.',
    cost: 'A',
    params: { blur: M(0.012, '模糊（S）', 0, 0.2), color: M('rgba(255,255,255,0.8)', '颜色'), strength: M(1, '强度', 0, 1) },
    apply: (run, src, p) => innerShade(run, src, p, true)
  },
  outline: {
    label: '描边',
    doc: 'Solid border around any layer silhouette (sticker white edge). width 0.004–0.012 S; position outside|inside.',
    cost: 'B',
    params: { width: M(0.006, '宽度（S）', 0, 0.05), color: M('#FFFFFF', '颜色'), position: M('outside', 'outside / inside'), softness: M(0, '柔化 0..1', 0, 1), opacity: M(1, '不透明度', 0, 1) },
    apply: outline
  },
  motionBlur: {
    label: '运动模糊',
    doc: 'Smears fast moves (whip, slam, spin) by averaging sub-frame renders; samples multiplies render cost — only on fast-moving layers.',
    cost: 'B',
    params: { shutterAngle: M(180, '快门角 0..720', 0, 720), samples: M(6, '采样数', 1, 32) },
    apply: motionBlur
  },
  echo: {
    label: '拖影',
    doc: 'Fading copies of the layer at earlier times (count, lag s, decay) — kinetic titles, fast stickers.',
    cost: 'B',
    params: { count: M(5, '副本数', 1, 16), lag: M(0.05, '间隔（秒）', 0.005, 1), decay: M(0.6, '衰减', 0, 1), blend: M('source-over', '混合（lighter = 发光拖尾）') },
    apply: echo
  },
  blurDirectional: {
    label: '方向模糊',
    doc: 'Motion-streak blur along angle (deg, 90 = horizontal) with length (S).',
    cost: 'B',
    params: { angle: M(90, '方向（度）'), length: M(0.02, '长度（S）', 0, 0.3), samples: M(10, '采样数', 3, 16) },
    apply: (run, src, p) => blurCopies(run, src, p, false)
  },
  blurZoom: {
    label: '缩放模糊',
    doc: 'Radial zoom blur from the layer centre (amount = scale spread 0.02–0.2) — punch-in / zoom-through feel.',
    cost: 'B',
    params: { amount: M(0.05, '缩放量', 0, 0.5), center: M(null, '中心 [x,y]（画面比例，缺省内容中心）'), samples: M(10, '采样数', 3, 16) },
    apply: (run, src, p) => blurCopies(run, src, p, true)
  },
  rgbSplit: {
    label: '色散',
    doc: 'RGB channel split (amount S ~0.004–0.012, angle deg; mode linear|radial) — glitchy / energetic.',
    cost: 'A',
    params: { amount: M(0.006, '错位（S）', 0, 0.05), angle: M(90, '方向（度）'), mode: M('linear', 'linear / radial') },
    apply: rgbSplit
  },
  glitch: {
    label: '故障',
    doc: 'Digital tearing bursts (slices shifted + RGB ghosts). intensity 0.3 subtle · 1 heavy; bursts auto|always|mild. Use at a climax, not the whole clip.',
    cost: 'A',
    params: { intensity: M(1, '强度', 0, 3), rate: M(12, '跳变频率（Hz）', 1, 60), slices: M(8, '切片数', 1, 32), shift: M(0.06, '最大错位（S）', 0, 0.3), rgb: M(0.008, '色散（S）', 0, 0.05), bursts: M('auto', 'auto / always / mild'), seed: M(0, '种子') },
    apply: glitch
  },
  pixelate: {
    label: '像素化',
    doc: 'Mosaic pixelation (cell S); animate cell for pixelate-in/out transitions.',
    cost: 'A',
    params: { cell: M(0.02, '格子大小（S）', 0, 0.2) },
    apply: pixelate
  },
  grain: {
    label: '胶片颗粒',
    doc: 'Film grain texture 0.03–0.08; put it on backgrounds / whole comps, not on small text.',
    cost: 'A',
    params: { amount: M(0.06, '强度', 0, 1), size: M(1, '颗粒大小', 0.25, 8), animated: M(true, '随时间变化'), hold: M(2, '每几帧换一次', 1, 12), blend: M('overlay', 'overlay / soft-light'), seed: M(0, '种子') },
    apply: grain
  },
  vignette: {
    label: '暗角',
    doc: 'Darkens the layer toward its edges (amount 0..1, inner/outer radius fractions).',
    cost: 'A',
    params: { amount: M(0.5, '强度', 0, 1), inner: M(0.45, '内半径', 0, 1), outer: M(1, '外半径', 0.1, 2), power: M(2, '曲线', 0.1, 6), color: M('#000', '颜色') },
    apply: vignette
  },
  lightSweep: {
    label: '扫光',
    doc: 'A soft light band sweeps across the layer once (delay/dur s) or every N s — premium title / product shine.',
    cost: 'A',
    params: { angle: M(120, '扫动方向（度，0 = 向上）'), width: M(0.3, '光带宽（对角线比例）', 0.02, 2), softness: M(0.6, '柔边 0..1', 0, 1), color: M('#FFFFFF', '颜色'), opacity: M(0.8, '亮度', 0, 1), dur: M(0.8, '扫一次多少秒', 0.05, 10), delay: M(0.3, '开始（秒）'), every: M(0, '每隔几秒重复（0 = 一次）', 0, 30), ease: M('sine.inOut', '缓动'), blend: M('source-atop', 'source-atop / lighter') },
    apply: lightSweep
  },
  adjust: {
    label: '调色',
    doc: 'Colour adjust via CSS filters: brightness contrast saturate hue(deg) grayscale sepia invert blur(S).',
    cost: 'A',
    params: { brightness: M(1, '亮度', 0, 3), contrast: M(1, '对比度', 0, 3), saturate: M(1, '饱和度', 0, 3), hue: M(0, '色相（度）', -360, 360), grayscale: M(0, '灰度', 0, 1), sepia: M(0, '怀旧', 0, 1), invert: M(0, '反相', 0, 1), blur: M(0, '模糊（S）', 0, 0.1) },
    apply: adjust
  },
  tint: {
    label: '着色',
    doc: 'Tint the layer with a colour (amount 0..1) or colorize (mode:"colorize" = grayscale × colour).',
    cost: 'A',
    params: { color: M('#FF3366', '颜色'), amount: M(0.5, '强度', 0, 1), mode: M('tint', 'tint / colorize') },
    apply: tint
  },
  duotone: {
    label: '双色调',
    doc: 'Maps dark → shadow colour, light → highlight colour (poster / brand look).',
    cost: 'A',
    params: { shadow: M('#1B0B3A', '暗部颜色'), highlight: M('#FF6AC1', '亮部颜色'), contrast: M(1.1, '对比度', 0.2, 3) },
    apply: duotone
  }
}

const ALIASES: Record<string, string> = {
  neon: 'glow',
  shadow: 'dropShadow',
  drop: 'dropShadow',
  stroke: 'outline',
  border: 'outline',
  shine: 'lightSweep',
  sweep: 'lightSweep',
  chromatic: 'rgbSplit',
  rgb: 'rgbSplit',
  noise: 'grain',
  film: 'grain',
  blur: 'adjust',
  colorize: 'tint',
  mosaic: 'pixelate',
  trail: 'echo',
  zoomBlur: 'blurZoom',
  directionalBlur: 'blurDirectional'
}

/** 别名 → 效果名（给 AI 的参考表用） */
export const EFFECT_ALIASES: Readonly<Record<string, string>> = ALIASES

/** 预设补丁：别名自带的参数（neon = 3 层发光；blur = 调色里的模糊；colorize = 去色着色） */
const ALIAS_PARAMS: Record<string, Params> = { neon: { passes: 3, strength: 1.2 }, blur: { blur: 0.01 }, colorize: { mode: 'colorize' } }

export function resolveEffect(type: string): string | null {
  if (DEFS[type]) return type
  const lower = String(type ?? '').toLowerCase()
  const hit = Object.keys(DEFS).find((k) => k.toLowerCase() === lower)
  if (hit) return hit
  const al = Object.keys(ALIASES).find((k) => k.toLowerCase() === lower)
  return al ? ALIASES[al] : null
}

/** 给 AI / 面板看的效果目录 */
export const EFFECTS: Record<string, { label: string; doc: string; cost: 'A' | 'B' | 'C'; params: Record<string, ParamMeta> }> = Object.fromEntries(
  Object.entries(DEFS).map(([k, v]) => [k, { label: v.label, doc: v.doc, cost: v.cost, params: v.params }])
)

function paramsOf(spec: EffectSpec): Params {
  const lower = String(spec.type ?? '').toLowerCase()
  const al = Object.keys(ALIAS_PARAMS).find((k) => k === lower)
  const base = al ? ALIAS_PARAMS[al] : {}
  const out: Params = { ...base, ...spec }
  if (al === 'blur' && spec.blur === undefined) out.blur = num(spec.radius ?? spec.amount, 0.01)
  return out
}

function nearest(input: string, names: string[], count = 4): string[] {
  const a = input.toLowerCase()
  const d = (b0: string): number => {
    const b = b0.toLowerCase()
    const row = Array.from({ length: b.length + 1 }, (_, j) => j)
    for (let i = 1; i <= a.length; i += 1) {
      let prev = row[0]
      row[0] = i
      for (let j = 1; j <= b.length; j += 1) {
        const tmp = row[j]
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
        prev = tmp
      }
    }
    return row[b.length]
  }
  return [...names].sort((x, y) => d(x) - d(y)).slice(0, count)
}

/** 效果列表校验（中文，AI 照着改） */
export function effectIssues(effects: unknown): string[] {
  if (effects === undefined) return []
  if (!Array.isArray(effects)) return ['effects 要是数组，例如 [{ "type": "glow", "radius": 0.012 }]']
  const out: string[] = []
  if (effects.length > 6) out.push(`effects 有 ${effects.length} 个，太多了（每个都要额外绘制一遍）；一层最多 6 个，通常 1–3 个`)
  effects.forEach((raw, i) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      out.push(`effects[${i}] 要是 { type, ...参数 } 对象`)
      return
    }
    const spec = raw as Params
    const name = resolveEffect(String(spec.type ?? ''))
    if (!name) {
      out.push(`effects[${i}].type「${String(spec.type)}」不存在；最接近：${nearest(String(spec.type ?? ''), Object.keys(DEFS)).join(' / ')}`)
      return
    }
    const meta = DEFS[name].params
    for (const [k, v] of Object.entries(spec)) {
      if (k === 'type' || v === undefined || v === null) continue
      const m = meta[k]
      if (!m) {
        if (!(name === 'adjust' && (k === 'radius' || k === 'amount'))) out.push(`effects[${i}]（${name}）没有参数「${k}」；可用：${Object.keys(meta).join(', ')}`)
        continue
      }
      if (typeof v === 'number') {
        if (m.min !== undefined && v < m.min) out.push(`effects[${i}].${k}=${v} 小于最小值 ${m.min}`)
        if (m.max !== undefined && v > m.max) out.push(`effects[${i}].${k}=${v} 大于最大值 ${m.max}`)
      }
      if ((k === 'color' || k === 'shadow' || k === 'highlight') && typeof v === 'string' && !parseColor(v)) out.push(`effects[${i}].${k}「${v}」不是颜色`)
    }
  })
  return out
}

/** 当前变换的平均缩放（设备像素 / 用户单位） */
function deviceScale(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform()
  return Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1
}

/**
 * 带效果链绘制一层：draw(c, 0) 在与 ctx 相同的用户坐标系里画内容（画进离屏面），效果按顺序处理，
 * 结果以单位变换贴回 ctx，乘 o.opacity（和 ctx 当前 globalAlpha）、套 o.blend。
 * 没有 DOM 或效果列表为空时直接画（有 opacity/blend 仍会隔离合成，避免重叠部分互相透出）。
 * o.bounds = 内容的设备像素包围盒（可选）：给了就只在这块（按效果外扩）上做离屏处理，大画面上快得多；
 * 含运动模糊 / 拖影时内容会移动，自动退回整张画布。
 */
export function drawWithEffects(
  ctx: CanvasRenderingContext2D,
  effects: readonly EffectSpec[] | undefined,
  env: FxEnv,
  draw: LayerDraw,
  o: { opacity?: number; blend?: GlobalCompositeOperation; bounds?: Box } = {}
): void {
  const list = (effects ?? [])
    .filter((e) => e && resolveEffect(String(e.type ?? '')))
    .map((e, i) => ({ e, i, s: FX_STAGE[resolveEffect(String(e.type)) as string] ?? 2 }))
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.e)
  const needIsolate = list.length > 0 || (o.opacity !== undefined && o.opacity < 1) || (o.blend !== undefined && o.blend !== 'source-over')
  if (!needIsolate || !canUseSurfaces()) {
    ctx.save()
    if (o.opacity !== undefined) ctx.globalAlpha *= clamp(o.opacity, 0, 1)
    if (o.blend) ctx.globalCompositeOperation = o.blend
    draw(ctx, 0)
    ctx.restore()
    return
  }
  const CW = ctx.canvas.width
  const CH = ctx.canvas.height
  const m = ctx.getTransform()
  const k = deviceScale(ctx) * (env.scale ?? 1)
  // 工作区：调用方给了内容包围盒（设备像素）就按效果外扩后只处理这一块，否则整张画布
  let ox = 0
  let oy = 0
  let W = CW
  let H = CH
  if (o.bounds && !list.some((e) => ['motionBlur', 'echo'].includes(resolveEffect(String(e.type)) ?? ''))) {
    const pad = effectPad(list, env.S * k, o.bounds) + 2
    ox = Math.max(0, Math.floor(o.bounds.x - pad))
    oy = Math.max(0, Math.floor(o.bounds.y - pad))
    W = Math.min(CW, Math.ceil(o.bounds.x + o.bounds.w + pad)) - ox
    H = Math.min(CH, Math.ceil(o.bounds.y + o.bounds.h + pad)) - oy
    if (W <= 0 || H <= 0) return
  }
  const held: Surface[] = []
  const render = (dt: number): Surface => {
    const s = acquireSurface(W, H)
    s.ctx.setTransform(m.a, m.b, m.c, m.d, m.e - ox, m.f - oy)
    draw(s.ctx, dt)
    s.ctx.setTransform(1, 0, 0, 1, 0, 0)
    return s
  }
  let boundsCache: Box | null = null
  let cur = render(0)
  const first = cur
  const run: Run = {
    W,
    H,
    ox,
    oy,
    CW,
    CH,
    env,
    L: (v) => v * env.S * k,
    blank: () => {
      const s = acquireSurface(W, H)
      held.push(s)
      return s
    },
    renderAt: render,
    bounds: () => (boundsCache ??= measureBounds(first)),
    held
  }
  try {
    for (const spec of list) {
      const name = resolveEffect(String(spec.type)) as string
      const mark = held.length
      const next = DEFS[name].apply(run, cur, paramsOf(spec))
      // 这一步借的临时面立即归还（只留输出），避免长效果链占满显存
      const made = held.splice(mark)
      for (const s of made) if (s !== next) releaseSurface(s)
      if (next !== cur) {
        if (cur !== first) {
          const idx = held.indexOf(cur)
          if (idx >= 0) held.splice(idx, 1)
          releaseSurface(cur)
        }
        cur = next
        if (cur !== first && !held.includes(cur)) held.push(cur)
      }
    }
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha *= clamp(o.opacity ?? 1, 0, 1)
    if (o.blend) ctx.globalCompositeOperation = o.blend
    ctx.drawImage(cur.canvas, 0, 0, W, H, ox, oy, W, H)
    ctx.restore()
  } finally {
    releaseSurface(first)
    for (const s of held) releaseSurface(s)
  }
}

/**
 * 效果按阶段稳定排序（同阶段保持书写顺序）：时间（拖影 / 运动模糊，要重画原图层）→ 内容表面
 * （调色 / 内阴影 / 扫光 / 颗粒）→ 外部（描边 / 投影 / 发光）→ 整体扭曲（故障 / 色散 / 方向模糊 / 像素化）。
 * 这样 [dropShadow, lightSweep] 的扫光不会照到投影上，motionBlur 也不会丢掉排在它前面的效果。
 */
export const FX_STAGE: Readonly<Record<string, number>> = {
  motionBlur: 0,
  echo: 0,
  adjust: 1,
  tint: 1,
  duotone: 1,
  innerShadow: 1,
  innerGlow: 1,
  lightSweep: 1,
  grain: 1,
  vignette: 1,
  outline: 2,
  extrude: 2,
  longShadow: 2,
  dropShadow: 2,
  glow: 2,
  bloom: 2,
  blurDirectional: 3,
  blurZoom: 3,
  rgbSplit: 3,
  glitch: 3,
  pixelate: 3
}

/** 效果链需要的外扩（设备像素）：每个效果的外溢累加（后一个效果看到的是前一个的输出） */
function effectPad(list: readonly EffectSpec[], unit: number, b: Box): number {
  let pad = 0
  for (const e of list) {
    const p = paramsOf(e)
    switch (resolveEffect(String(e.type))) {
      case 'glow':
        // 高斯尾巴到 4σ 才低于 1/255
        pad += 4 * num(p.radius, 0.012) * unit * Math.pow(2, clamp(Math.round(num(p.passes, 1)), 1, 3) - 1)
        break
      case 'bloom':
        pad += Math.max(0.046, 1.5 * num(p.sigma0, 0.004) * Math.pow(2, clamp(Math.round(num(p.levels, 4)), 1, 6) - 1)) * unit
        break
      case 'dropShadow':
        pad += (Math.max(Math.abs(num(p.x, 0.006)), Math.abs(num(p.y, 0.012)), num(p.distance, 0.013)) + 1.5 * num(p.blur, 0.02)) * unit
        break
      case 'longShadow':
        pad += num(p.length, 0.15) * unit
        break
      case 'extrude':
        pad += num(p.depth, 0.03) * unit
        break
      case 'outline':
        pad += (num(p.width, 0.006) * (1 + num(p.softness, 0)) + 0.002) * unit
        break
      case 'blurDirectional':
        pad += num(p.length, 0.02) * unit
        break
      case 'blurZoom':
        pad += num(p.amount, 0.05) * Math.max(b.w, b.h)
        break
      case 'rgbSplit':
        pad += num(p.amount, 0.006) * unit * (str(p.mode, 'linear') === 'radial' ? 2 : 1)
        break
      case 'glitch':
        pad += (num(p.shift, 0.06) + num(p.rgb, 0.008)) * unit * clamp(num(p.intensity, 1), 0, 3)
        break
      case 'adjust':
        pad += 1.5 * num(p.blur, 0) * unit
        break
      default:
        break
    }
  }
  return pad
}

// ── 遮罩（矢量，Lottie 模式） ────────────────────────────────────────

export interface MaskSpec {
  /** 遮罩形状（ctx 当前用户坐标系） */
  path: Path2D
  mode?: 'add' | 'subtract' | 'intersect' | 'difference'
  inverted?: boolean
  /** 羽化（设备像素） */
  feather?: number
  opacity?: number
  /** 外扩（正）/ 内缩（负），用户单位 */
  expand?: number
}

/** 画一次遮罩形状（含外扩 / 内缩与反相）到 M 上，当前 gco 由调用方设好 */
function maskShape(M: Surface, m: DOMMatrix, spec: MaskSpec, op: GlobalCompositeOperation): void {
  const c = M.ctx
  const T = acquireSurface(M.w, M.h)
  try {
    const tc = T.ctx
    tc.setTransform(m)
    tc.fillStyle = '#000'
    tc.strokeStyle = '#000'
    tc.lineJoin = 'round'
    tc.fill(spec.path)
    const ex = spec.expand ?? 0
    if (ex > 0) {
      tc.lineWidth = ex * 2
      tc.stroke(spec.path)
    } else if (ex < 0) {
      tc.globalCompositeOperation = 'destination-out'
      tc.lineWidth = -ex * 2
      tc.stroke(spec.path)
      tc.globalCompositeOperation = 'source-over'
    }
    tc.setTransform(1, 0, 0, 1, 0, 0)
    if (spec.inverted) {
      tc.globalCompositeOperation = 'xor'
      tc.fillRect(0, 0, T.w, T.h)
      tc.globalCompositeOperation = 'source-over'
    }
    c.save()
    c.globalCompositeOperation = op
    c.globalAlpha = clamp(spec.opacity ?? 1, 0, 1)
    if ((spec.feather ?? 0) > 0.3) c.filter = `blur(${((spec.feather as number) / 2).toFixed(2)}px)`
    c.drawImage(T.canvas, 0, 0, T.w, T.h, 0, 0, T.w, T.h)
    c.restore()
  } finally {
    releaseSurface(T)
  }
}

/**
 * 用一组遮罩裁剪一层：add 并集显示、subtract 挖掉、intersect 取交集、difference 异或；
 * 单个「add、不反相、不羽化、不外扩、不透明」的遮罩走 ctx.clip 快速路径（不借离屏面）。
 */
export function drawMasked(ctx: CanvasRenderingContext2D, masks: readonly MaskSpec[], draw: (c: CanvasRenderingContext2D) => void): void {
  const list = masks.filter((m) => m && m.path)
  if (!list.length) {
    draw(ctx)
    return
  }
  const one = list[0]
  if (list.length === 1 && (one.mode ?? 'add') === 'add' && !one.inverted && !(one.feather ?? 0) && !(one.expand ?? 0) && (one.opacity ?? 1) >= 1) {
    ctx.save()
    ctx.clip(one.path)
    draw(ctx)
    ctx.restore()
    return
  }
  if (!canUseSurfaces()) {
    draw(ctx)
    return
  }
  const W = ctx.canvas.width
  const H = ctx.canvas.height
  const m = ctx.getTransform()
  const A = acquireSurface(W, H)
  const Mk = acquireSurface(W, H)
  try {
    A.ctx.setTransform(m)
    draw(A.ctx)
    A.ctx.setTransform(1, 0, 0, 1, 0, 0)
    list.forEach((spec, i) => {
      const mode = spec.mode ?? 'add'
      if (mode === 'subtract') {
        if (i === 0) {
          Mk.ctx.fillStyle = '#000'
          Mk.ctx.fillRect(0, 0, W, H)
        }
        maskShape(Mk, m, spec, 'destination-out')
      } else if (mode === 'intersect') {
        if (i === 0) maskShape(Mk, m, spec, 'source-over')
        else maskShape(Mk, m, spec, 'destination-in')
      } else if (mode === 'difference') maskShape(Mk, m, spec, 'xor')
      else maskShape(Mk, m, spec, 'source-over')
    })
    A.ctx.globalCompositeOperation = 'destination-in'
    A.ctx.drawImage(Mk.canvas, 0, 0, W, H, 0, 0, W, H)
    A.ctx.globalCompositeOperation = 'source-over'
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(A.canvas, 0, 0, W, H, 0, 0, W, H)
    ctx.restore()
  } finally {
    releaseSurface(A)
    releaseSurface(Mk)
  }
}

// ── 轨道蒙版 ─────────────────────────────────────────────────────────

export type MatteMode = 'alpha' | 'alphaInverted' | 'luma' | 'lumaInverted'

/**
 * 轨道蒙版：只在 drawMatte 画出的地方（alpha）或亮的地方（luma）显示 draw 的内容；Inverted 反过来。
 * luma 需要读像素（代价 C），大画面上会慢一些；白色文字当蒙版时请用 alpha（等价且快）。
 */
export function drawWithMatte(
  ctx: CanvasRenderingContext2D,
  drawMatte: (c: CanvasRenderingContext2D) => void,
  draw: (c: CanvasRenderingContext2D) => void,
  mode: MatteMode = 'alpha'
): void {
  if (!canUseSurfaces()) {
    if (!mode.endsWith('Inverted')) draw(ctx)
    return
  }
  const W = ctx.canvas.width
  const H = ctx.canvas.height
  const m = ctx.getTransform()
  const A = acquireSurface(W, H)
  const B = acquireSurface(W, H)
  try {
    A.ctx.setTransform(m)
    draw(A.ctx)
    A.ctx.setTransform(1, 0, 0, 1, 0, 0)
    B.ctx.setTransform(m)
    drawMatte(B.ctx)
    B.ctx.setTransform(1, 0, 0, 1, 0, 0)
    if (mode === 'luma' || mode === 'lumaInverted') {
      const img = B.ctx.getImageData(0, 0, W, H)
      const d = img.data
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3]
        // Rec.709 亮度（未预乘的 sRGB 值）× α
        const y = a ? (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255 : 0
        d[i] = 0
        d[i + 1] = 0
        d[i + 2] = 0
        d[i + 3] = Math.round(a * y)
      }
      B.ctx.putImageData(img, 0, 0)
    }
    A.ctx.globalCompositeOperation = mode.endsWith('Inverted') ? 'destination-out' : 'destination-in'
    A.ctx.drawImage(B.canvas, 0, 0, W, H, 0, 0, W, H)
    A.ctx.globalCompositeOperation = 'source-over'
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(A.canvas, 0, 0, W, H, 0, 0, W, H)
    ctx.restore()
  } finally {
    releaseSurface(A)
    releaseSurface(B)
  }
}

// ── 混合模式 ─────────────────────────────────────────────────────────

const NATIVE_BLEND: Record<string, GlobalCompositeOperation> = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  colorDodge: 'color-dodge',
  colorBurn: 'color-burn',
  hardLight: 'hard-light',
  softLight: 'soft-light',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
  add: 'lighter',
  linearDodge: 'lighter',
  lighter: 'lighter',
  // Canvas 没有的：线性光一类先退回强光（精确版 WebGL2 later）
  linearLight: 'hard-light',
  vividLight: 'hard-light',
  pinLight: 'hard-light',
  hardMix: 'hard-light'
}
const EMULATED_BLEND = ['subtract', 'linearBurn', 'negation', 'divide'] as const

/** 全部混合模式名（DSL 用 camelCase；也接受 CSS 的 kebab-case） */
export const BLEND_MODES: string[] = [...Object.keys(NATIVE_BLEND), ...EMULATED_BLEND]

export function resolveBlend(mode: string): string | null {
  const m = String(mode ?? '').replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
  if (NATIVE_BLEND[m] || (EMULATED_BLEND as readonly string[]).includes(m)) return m
  if (m === 'softlight') return 'softLight'
  return null
}

/** 原生模式直接对应的 globalCompositeOperation；模拟模式返回 null */
export function nativeBlend(mode: string): GlobalCompositeOperation | null {
  const m = resolveBlend(mode)
  return m && NATIVE_BLEND[m] ? NATIVE_BLEND[m] : null
}

/** 把 S 反相（保留 α） */
function invertKeepAlpha(S: Surface): void {
  const c = S.ctx
  c.save()
  c.globalCompositeOperation = 'difference'
  c.fillStyle = '#fff'
  c.fillRect(0, 0, S.w, S.h)
  c.restore()
}

/**
 * 按混合模式画一层（先隔离渲染，避免层内重叠部分互相混合）。
 * 原生模式 = globalCompositeOperation；subtract / linearBurn / negation 通过「反相底图 → 叠加 → 反相」在
 * 底图副本上精确模拟（不透明像素精确，抗锯齿边缘误差 ≤ 1/255），divide = 反相源 + color-dodge。
 */
export function drawBlended(ctx: CanvasRenderingContext2D, mode: string, draw: (c: CanvasRenderingContext2D) => void, alpha = 1): void {
  const m = resolveBlend(mode) ?? 'normal'
  const native = NATIVE_BLEND[m]
  if (!canUseSurfaces()) {
    ctx.save()
    ctx.globalAlpha *= alpha
    if (native) ctx.globalCompositeOperation = native
    draw(ctx)
    ctx.restore()
    return
  }
  const W = ctx.canvas.width
  const H = ctx.canvas.height
  const S = acquireSurface(W, H)
  const extra: Surface[] = []
  const put = (src: Surface, op: GlobalCompositeOperation, a = alpha): void => {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha *= a
    ctx.globalCompositeOperation = op
    ctx.drawImage(src.canvas, 0, 0, W, H, 0, 0, W, H)
    ctx.restore()
  }
  const inverted = (src: Surface): Surface => {
    const s = acquireSurface(W, H)
    extra.push(s)
    s.ctx.drawImage(src.canvas, 0, 0, W, H, 0, 0, W, H)
    invertKeepAlpha(s)
    s.ctx.globalCompositeOperation = 'destination-in'
    s.ctx.drawImage(src.canvas, 0, 0, W, H, 0, 0, W, H)
    s.ctx.globalCompositeOperation = 'source-over'
    return s
  }
  try {
    S.ctx.setTransform(ctx.getTransform())
    draw(S.ctx)
    S.ctx.setTransform(1, 0, 0, 1, 0, 0)
    if (alpha < 1) {
      S.ctx.globalCompositeOperation = 'destination-in'
      S.ctx.fillStyle = `rgba(0,0,0,${clamp(alpha, 0, 1)})`
      S.ctx.fillRect(0, 0, W, H)
      S.ctx.globalCompositeOperation = 'source-over'
    }
    if (native) {
      put(S, native, 1)
      return
    }
    if (m === 'divide') {
      put(inverted(S), 'color-dodge', 1)
      return
    }
    const T = acquireSurface(W, H)
    extra.push(T)
    T.ctx.drawImage(ctx.canvas, 0, 0, W, H, 0, 0, W, H)
    invertKeepAlpha(T)
    T.ctx.globalCompositeOperation = m === 'negation' ? 'difference' : 'lighter'
    T.ctx.drawImage((m === 'linearBurn' ? inverted(S) : S).canvas, 0, 0, W, H, 0, 0, W, H)
    T.ctx.globalCompositeOperation = 'source-over'
    invertKeepAlpha(T)
    T.ctx.globalCompositeOperation = 'destination-in'
    T.ctx.drawImage(S.canvas, 0, 0, W, H, 0, 0, W, H)
    T.ctx.globalCompositeOperation = 'source-over'
    put(S, 'destination-out', 1)
    put(T, 'lighter', 1)
  } finally {
    releaseSurface(S)
    for (const s of extra) releaseSurface(s)
  }
}
