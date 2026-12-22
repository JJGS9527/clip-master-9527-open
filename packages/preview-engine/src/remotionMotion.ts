/**
 * Canvas 侧的运动合同，对照官方 Remotion + RemotionUI 的写法：
 * - interpolate：明确区间，两端 clamp
 * - spring：阻尼弹簧落到静止，而不是二次 ease
 * - 光走在位移前面（opacity 约在入场 55% 完成）
 * - 出场不是入场倒放：更短、走得更少、加速离开
 *
 * 参考目录：库/remotion 与 库/remotion-ui
 * 实现是本项目原写，不拷贝仓库源码。
 */

export const FPS = 30

export type SpringConfig = {
  damping: number
  mass: number
  stiffness: number
  overshootClamping?: boolean
}

export const SPRING_SMOOTH: SpringConfig = { damping: 200, mass: 1, stiffness: 100, overshootClamping: true }
export const SPRING_SNAPPY: SpringConfig = { damping: 20, mass: 0.8, stiffness: 200, overshootClamping: true }
export const SPRING_BOUNCY: SpringConfig = { damping: 12, mass: 0.9, stiffness: 180, overshootClamping: false }
export const SPRING_PLATE: SpringConfig = { damping: 17, mass: 0.8, stiffness: 130, overshootClamping: false }

function clamp01(t: number): number {
  return Math.min(1, Math.max(0, t))
}

/** cubic-bezier(0.16, 1, 0.3, 1) — RemotionUI EASING_ENTER */
export function easeEnter(t: number): number {
  return bezier(0.16, 1, 0.3, 1)(clamp01(t))
}

/** cubic-bezier(0.33, 1, 0.68, 1) — 位移通道，比 opacity 慢收 */
export function easeArrive(t: number): number {
  return bezier(0.33, 1, 0.68, 1)(clamp01(t))
}

/** cubic-bezier(0.45, 0, 0.55, 1) — 擦除 / 剪辑感 */
export function easeEditorial(t: number): number {
  return bezier(0.45, 0, 0.55, 1)(clamp01(t))
}

/** ease-in cubic — 出场加速离开 */
export function easeExit(t: number): number {
  const u = clamp01(t)
  return u * u * u
}

/**
 * back-out：冲过终点再回落，给「弹到位」的手感。
 *
 * 这条曲线原来在 motion.ts / layouts.ts / layoutsExtra.ts / layoutsMore.ts 里
 * 各抄了一份一模一样的实现，改一次要找四个地方。统一收到这里。
 * c = 1.70158 是标准超冲量（对应回弹约 10%）。
 */
export function easeOutBack(t: number): number {
  const p = clamp01(t)
  const c = 1.70158
  return 1 + (p - 1) ** 2 * ((c + 1) * (p - 1) + c)
}

function bezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  return (t: number) => {
    if (t <= 0) return 0
    if (t >= 1) return 1
    let start = 0
    let end = 1
    let mid = t
    for (let i = 0; i < 10; i += 1) {
      const x = sample(mid, x1, x2)
      if (Math.abs(x - t) < 1e-4) break
      if (x < t) start = mid
      else end = mid
      mid = (start + end) / 2
    }
    return sample(mid, y1, y2)
  }
}

function sample(t: number, a: number, b: number): number {
  const u = 1 - t
  return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t
}

export function interpolate(
  value: number,
  input: [number, number],
  output: [number, number],
  easing: (t: number) => number = (t) => t
): number {
  const [i0, i1] = input
  const [o0, o1] = output
  if (i1 === i0) return o1
  const t = clamp01((value - i0) / (i1 - i0))
  return o0 + (o1 - o0) * easing(t)
}

/** 闭式阻尼弹簧：从 0 落到 1。t 为秒。 */
export function springAt(seconds: number, config: SpringConfig = SPRING_SNAPPY): number {
  const t = Math.max(0, seconds)
  const m = config.mass
  const k = config.stiffness
  const c = config.damping
  const omega0 = Math.sqrt(k / m)
  const zeta = c / (2 * Math.sqrt(k * m))
  const x0 = 1
  let current: number
  if (zeta < 1) {
    const omega1 = omega0 * Math.sqrt(1 - zeta * zeta)
    const env = Math.exp(-zeta * omega0 * t)
    current = 1 - env * (Math.sin(omega1 * t) * ((zeta * omega0 * x0) / omega1) + x0 * Math.cos(omega1 * t))
  } else {
    current = 1 - Math.exp(-omega0 * t) * (x0 + omega0 * x0 * t)
  }
  if (config.overshootClamping && current > 1) return 1
  return current
}

export function clipTime(progress: number, durationFrames: number, fps = FPS): number {
  return Math.max(0, progress) * (durationFrames / fps)
}

export type Life = {
  motion: number
  displace: number
  opacity: number
  exit: number
  time: number
}

/**
 * 一条包装元件的一生：入场 → 站住 → 退场。
 * opacity 在入场前 55% 完成；退场占入场的 70%，位移只有 60%。
 */
export function lifeOf(
  progress: number,
  durationFrames: number,
  opts?: { enterSec?: number; holdSec?: number; spring?: SpringConfig }
): Life {
  const enterSec = opts?.enterSec ?? 0.5
  const time = clipTime(progress, durationFrames)
  const total = durationFrames / FPS
  const exitSec = Math.max(0.2, enterSec * 0.7)
  const holdSec = opts?.holdSec ?? Math.max(0.4, total - enterSec - exitSec)
  const exitAt = enterSec + holdSec
  const enterTime = interpolate(time, [0, enterSec], [0, 1])
  const motion = opts?.spring ? springAt(time, opts.spring) : easeArrive(enterTime)
  const opacityIn = interpolate(enterTime, [0, 0.55], [0, 1], easeEnter)
  const exit = time < exitAt ? 0 : interpolate(time, [exitAt, exitAt + exitSec], [0, 1], easeExit)
  const opacity = opacityIn * (1 - interpolate(exit, [0, 0.7], [0, 1], easeExit))
  const displace = (1 - motion) + exit * 0.6
  return { motion, displace, opacity, exit, time }
}

export function beat(time: number, fromSec: number, durSec: number, easing: (t: number) => number = easeEnter): number {
  return interpolate(time, [fromSec, fromSec + durSec], [0, 1], easing)
}

export function stagger(time: number, index: number, gap = 0.12, dur = 0.42): number {
  return beat(time, 0.08 + index * gap, dur, easeArrive)
}

/** 参考分辨率缩放，对应 RemotionUI 的 u（1024×576 / 竖屏 496×896）。 */
export function uScale(w: number, h: number): number {
  return h > w * 1.08 ? Math.min(w / 496, h / 896) : Math.min(w / 1024, h / 576)
}

export function plateShadow(ctx: CanvasRenderingContext2D, u: number, color = 'rgba(0,0,0,0.28)'): void {
  ctx.shadowColor = color
  ctx.shadowBlur = 52 * u
  ctx.shadowOffsetY = 20 * u
}

export function clearShadow(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0
}

export function clipWipe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  open: number,
  fromRight = false
): void {
  const t = clamp01(open)
  ctx.beginPath()
  if (fromRight) ctx.rect(x + w * (1 - t), y, w * t, h)
  else ctx.rect(x, y, w * t, h)
  ctx.clip()
}

export function riseMask(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rise: number
): void {
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.translate(0, (1 - clamp01(rise)) * h)
}

/**
 * 文字上升遮罩：矩形由文字自己的几何算出来。
 *
 * 直接调 `riseMask` 要手写一个矩形，很容易和文字对不上。本仓库原有 14 处调用里
 * 有 7 处矩形放得偏高或偏矮，汉字底部被**永久**裁掉（不是动画中途，是整段都缺），
 * 最严重的一处第二行完全落在矩形外面，从头到尾看不见。
 *
 * - baseline 'middle'：`y` 是文字中线，字框取 ±0.72em（汉字几乎占满 em 框）
 * - baseline 'alphabetic'：`y` 是基线，上 0.95em、下 0.28em
 */
export function riseTextMask(
  ctx: CanvasRenderingContext2D,
  x: number,
  w: number,
  y: number,
  size: number,
  rise: number,
  opts?: { lines?: number; lineStep?: number; baseline?: 'middle' | 'alphabetic' }
): void {
  const lines = Math.max(1, opts?.lines ?? 1)
  const step = opts?.lineStep ?? size * 1.4
  const span = (lines - 1) * step
  const middle = (opts?.baseline ?? 'middle') === 'middle'
  const top = middle ? y - size * 0.72 : y - size * 0.95
  const bottom = (middle ? y + size * 0.72 : y + size * 0.28) + span
  riseMask(ctx, x, top, w, bottom - top, rise)
}
