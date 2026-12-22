/**
 * 代码写贴纸 / 动效的脚手架：`defineSticker` / `defineMotion`（生命周期 + 姿态 + 统一参数），
 * 加载动画（loaders.css / NVActivityIndicator / animata 的 20 种经典 loader，确定性、可寻址），
 * 逐帧序列贴纸（Aseprite 标签语义：forward / reverse / pingpong / pingpong_reverse + repeat，
 * 入场 / 循环 / 出场三段映射到标签）。
 *
 * 所有绘制都是 (p, params) 的纯函数：时间 = p·clipSec（clipSec 取引擎注入的 __clipSec，缩略图缺省 durationFrames/30）。
 *
 * 来源：99a K1–K5（loaders.css、NVActivityIndicator、animata、aseprite、Pixelorama，报告 16b、24、27）。
 */

import { life, type LifeSpec, type LifeState } from './timeline'
import { enterPoseAt, attentionPoseAt, exitPoseAt, combineMgPose, applyMgPose, xyzPose, MG_IDENTITY, type MgPose, type XyzSpec, type PoseFrame } from './pose'
import { easeFn, type EaseFn, type EaseSpec } from './ease'
import { rand } from './random'
import { noise1 } from './noise'
import { withAlpha } from './color'

type Values = Record<string, unknown>

const numOf = (v: unknown, f: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : f)
const strOf = (v: unknown, f: string): string => (typeof v === 'string' && v ? v : f)

// ── K1 defineSticker / defineMotion ─────────────────────────────────

export interface StickerState {
  p: number
  /** 片段内秒数 */
  T: number
  clipSec: number
  life: LifeState
  /** 短边 px */
  S: number
  /** 内容框边长 px（size·S） */
  box: number
  rand: (i: number, k?: number) => number
  noise: (x: number) => number
  ease: (spec: EaseSpec, u: number) => number
  params: Values
}

export interface StickerDef {
  id: string
  name: string
  tags?: string[]
  durationFrames?: number
  /** 默认参数：color size(S 比例) speed intensity seed enter loop exit enterSec exitSec … 以及自定义 */
  defaults?: Values
  /** 只画内容：原点在内容中心，box = 内容边长 */
  draw: (ctx: CanvasRenderingContext2D, st: StickerState, w: number, h: number) => void
}

export interface DefinedAsset {
  id: string
  name: string
  tags: string[]
  durationFrames: number
  defaults: Values
  draw: (ctx: CanvasRenderingContext2D, p: number, w: number, h: number, params?: Values) => void
}

function phaseSpec(v: unknown): { name?: string; xyz?: XyzSpec | string } | null {
  if (v === null || v === undefined || v === 'none' || v === false) return null
  if (typeof v === 'string') return v.includes(' ') || /^(fade|up|down|left|right|small|big|rotate|flip)/.test(v) && !/[A-Z]/.test(v) ? { xyz: v } : { name: v }
  if (typeof v === 'object') return { xyz: v as XyzSpec }
  return null
}

function stickerPose(values: Values, st: LifeState, frame: PoseFrame): MgPose {
  const intensity = numOf(values.intensity, 1)
  const enter = phaseSpec(values.enter ?? 'popIn')
  const exit = phaseSpec(values.exit ?? 'fadeOut')
  const loop = values.loop && values.loop !== 'none' && values.loop !== 'self' ? String(values.loop) : null
  let pose: MgPose = { ...MG_IDENTITY }
  if (enter && st.phase !== 'hold' && st.phase !== 'exit' && st.phase !== 'after') {
    pose = enter.name ? enterPoseAt(enter.name, st.enterU, intensity, frame) : xyzPose(enter.xyz as XyzSpec | string, st.enterU, 'in', frame)
  }
  if (loop && st.loopOn) pose = combineMgPose(pose, attentionPoseAt(loop, st.loopU, intensity * (st.env || 0), frame))
  if (exit && (st.phase === 'exit' || st.phase === 'after')) {
    pose = combineMgPose(pose, exit.name ? exitPoseAt(exit.name, st.exitU, intensity, frame) : xyzPose(exit.xyz as XyzSpec | string, st.exitU, 'out', frame))
  }
  return pose
}

function makeState(values: Values, p: number, w: number, h: number, durationFrames: number, lifeSpec: LifeSpec): StickerState {
  const clipSec = numOf(values.__clipSec, durationFrames / 30)
  const S = Math.min(w, h)
  const seed = Math.round(numOf(values.seed, 0))
  const st = life(p, clipSec, lifeSpec)
  return {
    p,
    T: st.T,
    clipSec,
    life: st,
    S,
    box: numOf(values.size, 0.12) * S * 2,
    rand: (i, k = 0) => rand(seed, i, k),
    noise: (x) => noise1(seed, x),
    ease: (spec, u) => easeFn(spec)(u),
    params: values
  }
}

/**
 * 贴纸：自动带 enter / loop / exit / speed / intensity / color / size / seed 参数。
 * 位置用 x/y（画面比例，默认居中）；loop:'self' 表示贴纸自己用 st.life.loopU / st.T 做循环。
 */
export function defineSticker(def: StickerDef): DefinedAsset {
  const durationFrames = def.durationFrames ?? 90
  const defaults: Values = {
    color: '#FFFFFF',
    size: 0.12,
    speed: 1,
    intensity: 1,
    seed: 0,
    enter: 'popIn',
    loop: 'none',
    exit: 'fadeOut',
    enterSec: 0.45,
    x: 0.5,
    y: 0.5,
    ...(def.defaults ?? {})
  }
  return {
    id: def.id,
    name: def.name,
    tags: def.tags ?? [],
    durationFrames,
    defaults,
    draw: (ctx, p, w, h, params) => {
      const values: Values = { ...defaults, ...(params ?? {}) }
      const enterSec = numOf(values.enterSec, 0.45)
      const lifeSpec: LifeSpec = {
        enter: { dur: enterSec },
        exit: { dur: numOf(values.exitSec, enterSec * 0.75) },
        loop: { period: numOf(values.loopSec, 1.2) },
        speed: numOf(values.speed, 1)
      }
      const st = makeState(values, p, w, h, durationFrames, lifeSpec)
      const frame: PoseFrame = { ew: st.box, eh: st.box, S: st.S, W: w, H: h }
      const pose = stickerPose(values, st.life, frame)
      ctx.save()
      ctx.translate(numOf(values.x, 0.5) * w, numOf(values.y, 0.5) * h)
      if (applyMgPose(ctx, pose, st.box, st.box)) def.draw(ctx, st, w, h)
      ctx.restore()
    }
  }
}

/** 动效：不套默认姿态，只给生命周期与工具（包装元素逐层自己用 st.life 做入场 / 出场） */
export function defineMotion(def: StickerDef): DefinedAsset {
  const durationFrames = def.durationFrames ?? 150
  const defaults: Values = { speed: 1, seed: 0, enterSec: 0.5, ...(def.defaults ?? {}) }
  return {
    id: def.id,
    name: def.name,
    tags: def.tags ?? [],
    durationFrames,
    defaults,
    draw: (ctx, p, w, h, params) => {
      const values: Values = { ...defaults, ...(params ?? {}) }
      const enterSec = numOf(values.enterSec, 0.5)
      const st = makeState(values, p, w, h, durationFrames, { enter: { dur: enterSec }, exit: { dur: numOf(values.exitSec, enterSec * 0.75) }, speed: numOf(values.speed, 1) })
      ctx.save()
      def.draw(ctx, st, w, h)
      ctx.restore()
    }
  }
}

// ── K2/K3 加载动画 ──────────────────────────────────────────────────

export interface LoaderEnv {
  /** 秒 */
  T: number
  /** 边长 px（内容画在以 0,0 为中心的 S×S 框里） */
  S: number
  color: string
  color2?: string
  speed?: number
}

type LoaderFn = (ctx: CanvasRenderingContext2D, e: LoaderEnv) => void
const TAU = Math.PI * 2
const frac = (x: number): number => x - Math.floor(x)

/** 关键帧曲线（相位 0..1）：[[t, v, ease?], …]，缓动控制到下一帧这一段 */
function curve(keys: ReadonlyArray<readonly [number, number, string?]>, defEase = 'css.ease'): (u: number) => number {
  const fns: EaseFn[] = keys.map((k) => easeFn(k[2] ?? defEase))
  return (u) => {
    if (u <= keys[0][0]) return keys[0][1]
    for (let i = 0; i < keys.length - 1; i += 1) {
      const a = keys[i]
      const b = keys[i + 1]
      if (u <= b[0]) {
        const span = b[0] - a[0]
        return span <= 1e-9 ? b[1] : a[1] + (b[1] - a[1]) * fns[i]((u - a[0]) / span)
      }
    }
    return keys[keys.length - 1][1]
  }
}

const phase = (e: LoaderEnv, D: number, b = 0): number => frac(((e.T * (e.speed ?? 1)) - b) / D)

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.arc(x, y, Math.max(0, r), 0, TAU)
  ctx.fill()
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const r = Math.min(Math.abs(w), Math.abs(h)) / 2
  ctx.beginPath()
  ctx.roundRect(x - w / 2, y - h / 2, w, h, r)
  ctx.fill()
}

const pulse3 = curve([[0, 1, 'loader.pulse'], [0.3, 0.3, 'loader.pulse'], [1, 1]])
const beatS = curve([[0, 1, 'linear'], [0.5, 0.75, 'linear'], [1, 1]])
const beatO = curve([[0, 1, 'linear'], [0.5, 0.2, 'linear'], [1, 1]])
const syncY = curve([[0, 0, 'quad.inOut'], [0.33, 1, 'quad.inOut'], [0.66, -1, 'quad.inOut'], [1, 0]])
const clipS = curve([[0, 1, 'linear'], [0.5, 0.6, 'linear'], [1, 1]])
const rippleS = curve([[0, 0.1, 'loader.ripple'], [0.7, 1], [1, 1]])
const rippleO = curve([[0, 1, 'loader.ripple'], [0.7, 0.7, 'loader.ripple'], [1, 0]])
const fadeS = curve([[0, 1, 'linear'], [0.5, 0.4, 'linear'], [1, 1]])
const fadeO = curve([[0, 1, 'linear'], [0.5, 0.3, 'linear'], [1, 1]])
const lineO = curve([[0, 1, 'quad.inOut'], [0.5, 0.3, 'quad.inOut'], [1, 1]])
const lineSY = curve([[0, 1, 'loader.pulse'], [0.5, 0.4, 'loader.pulse'], [1, 1]])
const pulseOutSY = curve([[0, 1, 'loader.pulseOut'], [0.5, 0.4, 'loader.pulseOut'], [1, 1]])
const doubleS = curve([[0, 1, 'quad.inOut'], [0.5, 0, 'quad.inOut'], [1, 1]])
const roundS = curve([[0, 0, 'quad.inOut'], [0.4, 1, 'quad.inOut'], [0.8, 0], [1, 0]])
const mdStd = easeFn('md.standard')
const eqVals = [0, 0.7, 0.4, 0.05, 0.95, 0.3, 0.9, 0.4, 0.15, 0.18, 0.75, 0.01]

const LOADERS: Record<string, { label: string; doc: string; draw: LoaderFn }> = {
  ballPulse: {
    label: '三点脉冲',
    doc: 'Three dots pulsing in sequence (loaders.css ball-pulse).',
    draw: (ctx, e) => {
      const c = (e.S - 4) / 3
      for (let i = 0; i < 3; i += 1) disc(ctx, (i - 1) * (c + 2), 0, (c / 2) * pulse3(phase(e, 0.75, 0.12 * (i + 1) - 0.36)))
    }
  },
  ballBeat: {
    label: '三点心跳',
    doc: 'Three dots beating (middle one out of phase).',
    draw: (ctx, e) => {
      const c = (e.S - 4) / 3
      for (let i = 0; i < 3; i += 1) {
        const u = phase(e, 0.7, i === 1 ? 0 : 0.35)
        ctx.globalAlpha = beatO(u)
        disc(ctx, (i - 1) * (c + 2), 0, (c / 2) * beatS(u))
      }
      ctx.globalAlpha = 1
    }
  },
  ballPulseSync: {
    label: '三点波浪',
    doc: 'Three dots bobbing in a wave.',
    draw: (ctx, e) => {
      const c = (e.S - 4) / 3
      const dy = (e.S / 2 - c / 2) / 2
      for (let i = 0; i < 3; i += 1) disc(ctx, (i - 1) * (c + 2), dy * syncY(phase(e, 0.6, -0.07 * (i + 1))), c / 2)
    }
  },
  ballGridPulse: {
    label: '九宫格脉冲',
    doc: '3×3 grid of dots pulsing at incommensurate rates.',
    draw: (ctx, e) => {
      const D = [0.72, 1.02, 1.28, 1.42, 1.45, 1.18, 0.87, 1.45, 1.06]
      const B = [-0.06, 0.25, -0.17, 0.48, 0.31, 0.03, 0.46, 0.78, 0.45]
      const c = (e.S - 8) / 3
      const s = curve([[0, 1], [0.5, 0.5], [1, 1]])
      const o = curve([[0, 1], [0.5, 0.7], [1, 1]])
      for (let i = 0; i < 9; i += 1) {
        const u = phase(e, D[i], B[i])
        ctx.globalAlpha = o(u)
        disc(ctx, ((i % 3) - 1) * (c + 4), (Math.floor(i / 3) - 1) * (c + 4), (c / 2) * s(u))
      }
      ctx.globalAlpha = 1
    }
  },
  ballClipRotate: {
    label: '缺口旋转环',
    doc: 'Three-quarter ring spinning with a breathing scale.',
    draw: (ctx, e) => {
      const u = phase(e, 0.75)
      ctx.save()
      ctx.rotate(u * TAU)
      ctx.scale(clipS(u), clipS(u))
      ctx.lineWidth = Math.max(1, e.S * 0.07)
      ctx.strokeStyle = e.color
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.arc(0, 0, e.S / 2 - ctx.lineWidth, -Math.PI / 2, Math.PI)
      ctx.stroke()
      ctx.restore()
    }
  },
  ballScaleRipple: {
    label: '涟漪',
    doc: 'Rings expanding and fading like ripples (3 staggered).',
    draw: (ctx, e) => {
      ctx.lineWidth = Math.max(1, e.S * 0.04)
      ctx.strokeStyle = e.color
      for (let i = 0; i < 3; i += 1) {
        const u = phase(e, 1.25, 0.2 * i)
        ctx.globalAlpha = rippleO(u)
        ctx.beginPath()
        ctx.arc(0, 0, Math.max(0.5, (e.S / 2 - ctx.lineWidth) * rippleS(u)), 0, TAU)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }
  },
  ballScaleMultiple: {
    label: '扩散光斑',
    doc: 'Filled discs growing and fading (3 staggered).',
    draw: (ctx, e) => {
      const o = curve([[0, 0, 'linear'], [0.05, 1, 'linear'], [1, 0]])
      for (let i = 0; i < 3; i += 1) {
        const u = phase(e, 1, 0.2 * i)
        ctx.globalAlpha = o(u) * 0.8
        disc(ctx, 0, 0, (e.S / 2) * u)
      }
      ctx.globalAlpha = 1
    }
  },
  ballSpinFadeLoader: {
    label: '圆点转圈',
    doc: 'Eight dots around a circle fading in turn (iOS-like).',
    draw: (ctx, e) => {
      const c = (e.S + 8) / 5
      const R = e.S / 2 - c / 2
      for (let i = 0; i < 8; i += 1) {
        const u = phase(e, 1, -0.12 * (8 - i))
        const a = (i / 8) * TAU - Math.PI / 2
        ctx.globalAlpha = fadeO(u)
        disc(ctx, Math.cos(a) * R, Math.sin(a) * R, (c / 2) * fadeS(u) * 0.8)
      }
      ctx.globalAlpha = 1
    }
  },
  lineSpinFadeLoader: {
    label: '菊花转圈',
    doc: 'Eight radial bars fading in turn (classic spinner).',
    draw: (ctx, e) => {
      const w = Math.max(1, (e.S - 8) / 5 * 0.55)
      const h = (e.S - 4) / 3
      for (let i = 0; i < 8; i += 1) {
        const u = phase(e, 1.2, -0.12 * (8 - i))
        ctx.save()
        ctx.rotate((i / 8) * TAU)
        ctx.globalAlpha = lineO(u)
        bar(ctx, 0, -e.S / 2 + h / 2, w, h)
        ctx.restore()
      }
    }
  },
  lineScale: {
    label: '音量条',
    doc: 'Five bars scaling vertically in sequence.',
    draw: (ctx, e) => {
      const w = e.S / 9
      for (let i = 0; i < 5; i += 1) bar(ctx, (i - 2) * 2 * w, 0, w, e.S * lineSY(phase(e, 1, -0.1 * (5 - i))))
    }
  },
  lineScalePulseOut: {
    label: '中心外扩音量条',
    doc: 'Five bars pulsing out from the centre.',
    draw: (ctx, e) => {
      const w = e.S / 9
      const B = [0.4, 0.2, 0, 0.2, 0.4]
      for (let i = 0; i < 5; i += 1) bar(ctx, (i - 2) * 2 * w, 0, w, e.S * pulseOutSY(phase(e, 1, -B[i])))
    }
  },
  audioEqualizer: {
    label: '均衡器',
    doc: 'Four bottom-anchored bars bouncing like an audio equalizer.',
    draw: (ctx, e) => {
      const w = e.S / 9
      const D = [4.3, 2.5, 1.7, 3.1]
      for (let i = 0; i < 4; i += 1) {
        const u = phase(e, D[i]) * eqVals.length
        const k0 = Math.floor(u) % eqVals.length
        const v = eqVals[k0] + (eqVals[(k0 + 1) % eqVals.length] - eqVals[k0]) * (u - Math.floor(u))
        const hh = Math.max(w, e.S * v)
        ctx.fillRect((i - 1.5) * 2 * w - w / 2, e.S / 2 - hh, w, hh)
      }
    }
  },
  ballDoubleBounce: {
    label: '双层呼吸',
    doc: 'Two concentric translucent discs breathing out of phase.',
    draw: (ctx, e) => {
      for (let i = 0; i < 2; i += 1) {
        ctx.globalAlpha = 0.6
        disc(ctx, 0, 0, (e.S / 2) * doubleS(phase(e, 2, i)))
      }
      ctx.globalAlpha = 1
    }
  },
  ballPulseRound: {
    label: '单点闪现',
    doc: 'A single dot popping in and out.',
    draw: (ctx, e) => disc(ctx, 0, 0, (e.S / 6) * roundS(phase(e, 1.2)))
  },
  circleStrokeSpin: {
    label: 'Material 转圈',
    doc: 'Material design indeterminate spinner (growing and shrinking arc).',
    draw: (ctx, e) => {
      const D = 1.7
      const t = frac((e.T * (e.speed ?? 1)) / D) * D
      const end = mdStd(Math.min(1, t / 0.7))
      const start = mdStd(Math.max(0, Math.min(1, (t - 0.5) / 1.2)))
      const rot = (t / D) * TAU + (Math.floor((e.T * (e.speed ?? 1)) / D) * TAU * 0.25)
      if (end - start <= 1e-3) return
      ctx.strokeStyle = e.color
      ctx.lineWidth = Math.max(1.5, e.S * 0.08)
      ctx.lineCap = 'round'
      ctx.beginPath()
      const a0 = -Math.PI / 2 + rot + start * TAU
      ctx.arc(0, 0, e.S / 2 - ctx.lineWidth, a0, a0 + (end - start) * TAU)
      ctx.stroke()
    }
  },
  tripleRings: {
    label: '三环对转',
    doc: 'Three concentric ring arcs rotating in alternate directions.',
    draw: (ctx, e) => {
      const u = phase(e, 1)
      ctx.strokeStyle = e.color
      ctx.lineWidth = Math.max(1, e.S * 0.05)
      ctx.lineCap = 'round'
      for (let i = 0; i < 3; i += 1) {
        const r = (e.S / 2) * (1 - 0.3 * i) - ctx.lineWidth
        const rot = (i % 2 === 0 ? 1 : -1) * u * TAU
        for (const base of [Math.PI * 0.75, Math.PI * 1.75]) {
          ctx.beginPath()
          ctx.arc(0, 0, Math.max(1, r), base + rot, base + rot + Math.PI / 2)
          ctx.stroke()
        }
      }
    }
  },
  ping: {
    label: '雷达脉冲',
    doc: 'Radar ping: a dot with expanding fading halos (live/recording indicator).',
    draw: (ctx, e) => {
      const halo = easeFn('md.decelerate')
      for (let i = 0; i < 2; i += 1) {
        const u = phase(e, 1.5, 0.5 * i)
        ctx.globalAlpha = 0.45 * (1 - u)
        disc(ctx, 0, 0, (e.S / 2) * (0.35 + 0.65 * halo(u)))
      }
      ctx.globalAlpha = 1
      disc(ctx, 0, 0, e.S * 0.16)
    }
  },
  bouncingBalls: {
    label: '跳跳球',
    doc: 'Five balls hopping in sequence.',
    draw: (ctx, e) => {
      const r = e.S / 12
      for (let i = 0; i < 5; i += 1) {
        const u = phase(e, 0.8, 0.1 * i)
        const y = -Math.abs(Math.sin(Math.PI * u)) * e.S * 0.32
        disc(ctx, (i - 2) * r * 2.6, e.S * 0.18 + y, r)
      }
    }
  },
  pacman: {
    label: '吃豆人',
    doc: 'Pac-man chomping a row of dots.',
    draw: (ctx, e) => {
      const mouth = curve([[0, 1], [0.5, 0], [1, 1]])(phase(e, 0.5))
      const R = e.S / 3
      const a = (Math.PI / 4) * mouth
      for (let i = 0; i < 3; i += 1) {
        const u = phase(e, 1, 0.33 * i)
        ctx.globalAlpha = 1 - 0.3 * u
        disc(ctx, e.S / 2 - u * (e.S / 2), 0, e.S / 14)
      }
      ctx.globalAlpha = 1
      ctx.fillStyle = e.color2 ?? e.color
      ctx.beginPath()
      ctx.moveTo(-e.S / 6, 0)
      ctx.arc(-e.S / 6, 0, R, a, TAU - a)
      ctx.closePath()
      ctx.fill()
    }
  },
  equalizer6: {
    label: '彩色律动条',
    doc: 'Six bars bouncing with a palette cycle (party equalizer).',
    draw: (ctx, e) => {
      const w = e.S / 11
      const sy = curve([[0, 0.1, 'quad.inOut'], [0.35, 1, 'quad.inOut'], [0.6, 0.1], [1, 0.1]])
      for (let i = 0; i < 6; i += 1) {
        const u = phase(e, 0.8, 0.1 * i)
        const hh = e.S * sy(u)
        ctx.fillStyle = i % 2 === 0 ? e.color : (e.color2 ?? withAlpha(e.color, 0.7))
        bar(ctx, (i - 2.5) * w * 1.8, 0, w, hh)
      }
    }
  },
  clock: {
    label: '时钟',
    doc: 'Clock ring with two sweeping hands.',
    draw: (ctx, e) => {
      ctx.strokeStyle = e.color
      ctx.lineWidth = Math.max(1, e.S * 0.07)
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.arc(0, 0, e.S / 2 - ctx.lineWidth, 0, TAU)
      ctx.stroke()
      for (const [D, len] of [
        [2, 0.3],
        [0.5, 0.38]
      ] as const) {
        const a = phase(e, D) * TAU - Math.PI / 2
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(Math.cos(a) * e.S * len, Math.sin(a) * e.S * len)
        ctx.stroke()
      }
    }
  }
}

/** 加载动画目录（中文名 + 说明） */
export const LOADER_KINDS: Record<string, { label: string; doc: string }> = Object.fromEntries(Object.entries(LOADERS).map(([k, v]) => [k, { label: v.label, doc: v.doc }]))

/** 画一个加载动画：原点为中心，边长 e.S */
export function drawLoader(ctx: CanvasRenderingContext2D, kind: string, e: LoaderEnv): boolean {
  const def = LOADERS[kind]
  if (!def) return false
  ctx.save()
  ctx.fillStyle = e.color
  ctx.strokeStyle = e.color
  def.draw(ctx, e)
  ctx.restore()
  return true
}

/** 现成的加载动画贴纸（defineSticker 包装，参数 kind / color / color2 / size / speed） */
export const LOADER_STICKERS: DefinedAsset[] = Object.entries(LOADERS).map(([kind, v]) =>
  defineSticker({
    id: `loader.${kind}`,
    name: v.label,
    tags: ['loader', '加载'],
    durationFrames: 120,
    defaults: { enter: 'zoomIn', exit: 'zoomOut', loop: 'self', color: '#FFFFFF', size: 0.08 },
    draw: (ctx, st) => {
      drawLoader(ctx, kind, { T: st.T, S: st.box, color: strOf(st.params.color, '#FFFFFF'), color2: typeof st.params.color2 === 'string' ? st.params.color2 : undefined, speed: numOf(st.params.speed, 1) })
    }
  })
)

// ── K5 逐帧序列 ─────────────────────────────────────────────────────

export interface SeqFrame {
  /** 图集里的矩形 [x,y,w,h]（没有就整张图） */
  atlasRect?: readonly [number, number, number, number]
  /** 帧时长 ms（缺省 1000/fps） */
  durationMs?: number
  /** 裁掉透明边后在原尺寸里的位置 */
  spriteSourceSize?: readonly [number, number, number, number]
  sourceSize?: readonly [number, number]
  /** 单独一张图时的图片下标 */
  image?: number
}

export type TagDirection = 'forward' | 'reverse' | 'pingpong' | 'pingpong_reverse'

export interface SeqTag {
  name: string
  from: number
  to: number
  direction?: TagDirection
  /** 播几遍（0/缺省 = 循环时不限） */
  repeat?: number
}

export interface FrameSeq {
  frames: SeqFrame[]
  fps?: number
  tags?: SeqTag[]
  pixelArt?: boolean
}

/** 展开一个标签成帧下标序列（Aseprite 语义：pingpong 在标签内部不重复折返帧） */
export function expandTag(tag: SeqTag): number[] {
  const a = Math.min(tag.from, tag.to)
  const b = Math.max(tag.from, tag.to)
  const fwd: number[] = []
  for (let i = a; i <= b; i += 1) fwd.push(i)
  const rev = [...fwd].reverse()
  switch (tag.direction ?? 'forward') {
    case 'reverse':
      return rev
    case 'pingpong':
      return fwd.length > 1 ? [...fwd, ...rev.slice(1, -1)] : fwd
    case 'pingpong_reverse':
      return rev.length > 1 ? [...rev, ...fwd.slice(1, -1)] : rev
    default:
      return fwd
  }
}

function seqDur(seq: FrameSeq, idx: number[]): number[] {
  const fallback = 1000 / Math.max(1, seq.fps ?? 6)
  return idx.map((i) => Math.max(1, Math.min(65535, seq.frames[i]?.durationMs ?? fallback)))
}

/** 在一个下标序列里按时间（ms）取帧：前缀和 + 二分；loop=false 时停在最后一帧 */
function frameIn(idx: number[], durs: number[], tMs: number, loop: boolean): number {
  if (!idx.length) return 0
  let total = 0
  for (const d of durs) total += d
  let t = tMs
  if (loop) t = ((t % total) + total) % total
  else if (t >= total) return idx[idx.length - 1]
  let acc = 0
  for (let i = 0; i < idx.length; i += 1) {
    acc += durs[i]
    if (t < acc) return idx[i]
  }
  return idx[idx.length - 1]
}

/**
 * 按三段（入场 / 循环 / 出场标签）求第几帧：入场标签从片段开头播一次，出场标签锚定片段末尾，
 * 中间循环标签（没标签就整段序列循环）。
 */
export function frameIndexAt(seq: FrameSeq, tSec: number, clipSec: number, phases: { enter?: string; loop?: string; exit?: string } = {}, speed = 1): number {
  const tagOf = (name?: string): SeqTag | undefined => (name ? seq.tags?.find((t) => t.name === name) : undefined)
  const all = seq.frames.map((_, i) => i)
  const enter = tagOf(phases.enter)
  const exit = tagOf(phases.exit)
  const loopTag = tagOf(phases.loop)
  const T = tSec * speed
  const span = clipSec * speed
  const enterIdx = enter ? expandTag(enter) : []
  const enterMs = seqDur(seq, enterIdx).reduce((a, b) => a + b, 0)
  const exitIdx = exit ? expandTag(exit) : []
  const exitMs = seqDur(seq, exitIdx).reduce((a, b) => a + b, 0)
  const tMs = T * 1000
  if (enter && tMs < enterMs) return frameIn(enterIdx, seqDur(seq, enterIdx), tMs, false)
  if (exit && tMs >= span * 1000 - exitMs) return frameIn(exitIdx, seqDur(seq, exitIdx), tMs - (span * 1000 - exitMs), false)
  const loopIdx = loopTag ? expandTag(loopTag) : all
  const rep = loopTag?.repeat ?? 0
  const loopDur = seqDur(seq, loopIdx)
  const local = tMs - (enter ? enterMs : 0)
  if (rep > 0) {
    const one = loopDur.reduce((a, b) => a + b, 0)
    if (local >= one * rep) return loopIdx[loopIdx.length - 1]
  }
  return frameIn(loopIdx, loopDur, local, true)
}

/** 画一帧：images = 图集（单张）或逐帧图片数组；box = 目标框（px，中心在原点），contain 适配 */
export function drawSeqFrame(ctx: CanvasRenderingContext2D, seq: FrameSeq, images: readonly CanvasImageSource[], index: number, box: { w: number; h: number }): void {
  const f = seq.frames[index]
  if (!f) return
  const img = images[f.image ?? (images.length > 1 ? index : 0)]
  if (!img) return
  const iw = (img as { width?: number }).width ?? 0
  const ih = (img as { height?: number }).height ?? 0
  const rect = f.atlasRect ?? [0, 0, iw, ih]
  const src = f.sourceSize ?? [rect[2], rect[3]]
  const scale = Math.min(box.w / Math.max(1, src[0]), box.h / Math.max(1, src[1]))
  const off = f.spriteSourceSize ?? [0, 0, rect[2], rect[3]]
  ctx.save()
  if (seq.pixelArt) ctx.imageSmoothingEnabled = false
  const dx = -(src[0] * scale) / 2 + off[0] * scale
  const dy = -(src[1] * scale) / 2 + off[1] * scale
  ctx.drawImage(img, rect[0], rect[1], rect[2], rect[3], dx, dy, off[2] * scale, off[3] * scale)
  ctx.restore()
}

/** Aseprite 导出的 JSON（hash 或 array）→ FrameSeq */
export function fromAsepriteJson(json: unknown): FrameSeq | null {
  if (!json || typeof json !== 'object') return null
  const j = json as { frames?: unknown; meta?: { frameTags?: Array<{ name: string; from: number; to: number; direction?: string; repeat?: string | number }> } }
  const raw = Array.isArray(j.frames) ? j.frames : j.frames && typeof j.frames === 'object' ? Object.values(j.frames as Record<string, unknown>) : []
  const frames: SeqFrame[] = raw.map((fr) => {
    const f = fr as { frame?: { x: number; y: number; w: number; h: number }; duration?: number; spriteSourceSize?: { x: number; y: number; w: number; h: number }; sourceSize?: { w: number; h: number } }
    return {
      atlasRect: f.frame ? [f.frame.x, f.frame.y, f.frame.w, f.frame.h] : undefined,
      durationMs: f.duration,
      spriteSourceSize: f.spriteSourceSize ? [f.spriteSourceSize.x, f.spriteSourceSize.y, f.spriteSourceSize.w, f.spriteSourceSize.h] : undefined,
      sourceSize: f.sourceSize ? [f.sourceSize.w, f.sourceSize.h] : undefined
    }
  })
  if (!frames.length) return null
  const tags = (j.meta?.frameTags ?? []).map((t) => ({
    name: t.name,
    from: t.from,
    to: t.to,
    direction: (['forward', 'reverse', 'pingpong', 'pingpong_reverse'].includes(String(t.direction)) ? t.direction : 'forward') as TagDirection,
    repeat: t.repeat !== undefined ? Number(t.repeat) || 0 : undefined
  }))
  return { frames, tags }
}
