/**
 * 粒子层（particles 图层）：确定性、可随意跳帧的 Canvas 2D 粒子系统。
 *
 * 做什么：按 DSL（emitter / spawn / physics / render / over / split）描述的粒子效果，在任意时刻 t（秒）
 * 直接算出「此刻活着的粒子」以及它们的位置 / 姿态 / 颜色，一次画完。彩带、烟花、星光、雪、雨、火星、气泡、
 * 爱心、金币、花瓣、魔法尘、烟团、冲击波、速度线、表情雨……共 26 个预设（PARTICLE_KINDS），
 * 旧 fxParticles.ts 的 14 个名字做别名（LEGACY_PARTICLE_PRESETS）。
 *
 * 为什么是闭式：剪辑软件要求拖到任意帧都一样、预览 = 导出、倒放也对，所以没有任何积分状态：
 * - 每个粒子由 (发射器 e, 循环 ℓ, 序号 k) 唯一确定；随机属性 = rand(种子⊕e, id, 通道)，通道号固定（只往后追加），
 *   新增参数不会打乱已有粒子。
 * - 发射计划按序号直接求出生时刻（速率积分的解析反函数 / 爆发列表 / 开关脉冲），只枚举此刻可能活着的序号（O(存活数)）。
 * - 运动 = 指数阻尼 + 恒定加速度 + 恒定风速的解析解 p(τ) = p0 + v0·E(τ) + g·G(τ) + c·τ（canvas-confetti /
 *   tsParticles / party-js 都能换算进来）；翻飞（confetti3d 欧拉角、confettiQuad、roll）、自旋、落叶摇摆
 *   （|sin| 精确积分）、curl 噪声扰动（位移式）、地面弹跳（逐段解析 + 固定步长二分）全是年龄 τ 的函数。
 *
 * 决定：
 * - 单位：DSL 里位置 = 画面比例、长度 = 短边 S 的比例、速度 S/s、加速度 S/s²（+ 向下）、发射角度（90 = 向上，数学角）、
 *   粒子自身旋转 / 自旋 = 顺时针度、度/秒、时间 = 秒；内部全部换成 px + 弧度。
 * - 绘制合批：同形状 + 同颜色 + 同透明度档（1/32）的粒子拼进一条路径，一次 fill / stroke；形状顶点手动做仿射变换，
 *   不逐粒子 save/restore。只有发光精灵（径向渐变）和 emoji / 文字按粒子 setTransform。
 * - 光晕（render.glow）不用逐粒子 shadowBlur：整层画到离屏面，1/4 分辨率模糊后叠回（没有 DOM 时自动省略）。
 * - burst.spread 表示该次爆发的锥角（与 emitter.spread 同义，AI 不易写错）；爆发内的时间抖动叫 burst.jitter（秒）。
 * - wobble.freq 用 Hz（AI 直觉），内部 ω = 2π·freq。spawn.speed 在给了 spawn.baseSpeed 时是倍率，否则是 S/s。
 * - 旧名 rain（流星雨）与新 rain（雨丝）冲突：新表里 rain = 雨，旧 rain → meteorShower（见 LEGACY_PARTICLE_PRESETS）。
 *
 * 来源：spec 99d §particles（11-particles：canvas-confetti / tsParticles / party-js 的闭式化与单位换算；
 * 22-agent-video：确定性、消失粒子守卫；28-misc：Skycons 雨滴）。数值标 (ours) 的是自调默认值。
 */

import type { Ctx2D, MgEnv } from './types'
import { rand, mixSeed } from './random'
import { curl2 } from './noise'
import { parseColor, toCss, rotateHue, lighten, sampleStops, PALETTES } from './color'
import { easeFn } from './ease'
import type { EaseSpec } from './ease'
import { canUseSurfaces, acquireSurface, releaseSurface, renderToSurface, compositeSurface } from './surface'

// ── 公开类型（DSL 形状） ────────────────────────────────────────────

/** 数字 = 固定值；[min,max] 均匀；[min,max,'log'] 对数均匀（尺寸用） */
export type Range = number | readonly [number, number] | readonly [number, number, 'log']
/** 关键帧轨：s = 秒，t = 片段进度 0..1 */
export type KeyTrack = { keys: ReadonlyArray<{ t?: number; s?: number; v: number; ease?: EaseSpec }> }
/** 生命周期曲线（u = 年龄/寿命 0..1）：数字 / 预设名 / 等距数组 / {keys:[{t,v,ease}]}（段内默认余弦缓动） */
export type CurveSpec =
  | number
  | string
  | readonly number[]
  | readonly string[]
  | { keys: ReadonlyArray<{ t: number; v: number | string; ease?: EaseSpec }> }

export interface BurstSpec {
  /** 秒（相对发射器起点） */
  s?: number
  /** 片段进度 0..1（与 s 二选一） */
  t?: number
  count?: Range
  /** 同一爆发内相邻粒子的出生间隔（秒） */
  stagger?: number
  /** 这次爆发发生的概率 0..1 */
  probability?: number
  /** 出生时刻随机抖动（秒） */
  jitter?: number
  /** 覆盖发射位置（画面比例；给区间则每次爆发随机一次） */
  x?: Range
  y?: Range
  /** 覆盖发射角 / 锥角（度） */
  angle?: number
  spread?: number
  /** 速度倍率 / 阻尼覆盖 / 尺寸倍率 / 形状覆盖 */
  speed?: number
  drag?: number
  scale?: number
  shapes?: string | readonly string[]
}

export interface EmitterSpec {
  shape?: 'point' | 'line' | 'circle' | 'ring' | 'rect'
  /** 中心（画面比例），可给关键帧轨让发射器移动 */
  x?: number | KeyTrack
  y?: number | KeyTrack
  /** line 两端（画面比例） */
  x1?: number
  y1?: number
  x2?: number
  y2?: number
  /** circle 半径 / ring 内外半径（×S） */
  r?: number
  r0?: number
  r1?: number
  /** rect 宽高（画面比例） */
  w?: number
  h?: number
  /** 面内均匀（true）还是只在边上（false） */
  fill?: boolean
  /** 让发射器沿「8 字」绕行（画面比例 rx/ry，周期秒） */
  orbit?: { rx?: number; ry?: number; period?: number } | null
  /** 发射角（度，90 = 向上）与锥角（度） */
  angle?: number
  spread?: number
  dir?: 'fixed' | 'normal' | 'radial' | 'target'
  target?: readonly [number, number]
  /** 爆发时角度均匀分布（再叠加 spread 抖动） */
  even?: boolean
  bursts?: readonly BurstSpec[]
  /** 每秒发射数（常数或关键帧） */
  rate?: number | KeyTrack
  /** 开关脉冲：开 on 秒、停 off 秒 */
  pulse?: { on: number; off: number } | null
  start?: number
  duration?: number | null
  /** 1 = 一次；−1 = 无限循环（周期 = duration） */
  loops?: number
  /** 环境类：第 0 帧就已铺满 */
  prewarm?: boolean
  maxAlive?: number
  /** 速率发射在各自时隙内的抖动 0..1 */
  jitter?: number
}

export interface SpawnSpec {
  speed?: Range
  /** 给了它，speed 就是倍率（彩带类） */
  baseSpeed?: number
  life?: Range
  size?: Range
  rotation?: Range
  spin?: Range
  opacity?: Range
  colors?: string | readonly string[]
  colorMode?: 'cycle' | 'random' | 'hueStep' | 'gradient'
  hueStep?: number
  colorJitter?: { h?: number; l?: number }
  backColor?: string
  glyphs?: string | readonly string[]
  shapeWeights?: readonly number[]
}

export interface PhysicsSpec {
  drag?: number
  gravity?: number | readonly [number, number]
  wind?: readonly [number, number]
  terminal?: Range
  terminalBySize?: boolean
  spinDrag?: boolean
  turbulence?: { amp?: number; scale?: number; flow?: number } | null
  wobble?: { mode?: 'leaf' | 'sine'; amp?: Range; freq?: Range; rock?: number } | null
  floor?: { y?: number; restitution?: Range; friction?: number; mode?: 'bounce' | 'stick' | 'die' } | null
}

export interface RenderSpec {
  shapes?: string | readonly string[]
  flutter?: 'confetti3d' | 'confettiQuad' | 'roll' | 'none'
  /** confetti3d / roll 的角速度范围（rad/s） */
  flutterSpeed?: readonly [number, number]
  align?: 'spin' | 'velocity'
  /** chip 高宽比 / spark 半宽 */
  aspect?: number
  /** ring / line / streak 线宽（×S） */
  lineWidth?: number
  /** 沿速度拉伸：1 + stretch·|v|/S */
  stretch?: number
  /** streak 形状取多少秒前的位置作尾巴 */
  streakSec?: number
  trail?: { frames?: number; mode?: 'line' | 'ghosts'; spacing?: number; width?: number; taper?: number } | null
  blend?: string
  glow?: number | { strength?: number; radius?: number } | null
  /** 每个粒子底下垫一个发光精灵（半径 = size × halo） */
  halo?: number
  order?: 'spawn' | 'reverse' | 'size' | 'random'
  /** 逐帧闪烁强度 0..1（canvas-confetti shimmer） */
  flicker?: number
  twinkle?: { speed?: Range; min?: number } | null
  /** star / polygon 顶点数、星形内径比 */
  points?: number
  inner?: number
}

export interface OverSpec {
  size?: CurveSpec
  opacity?: CurveSpec
  color?: CurveSpec
  /** 叠加旋转（度） */
  rotation?: CurveSpec
  stretch?: CurveSpec
  width?: CurveSpec
}

export interface SplitSpec {
  /** death = 寿命到了分裂；'y<' = 升到画面高度 y 以上时分裂（烟花） */
  on?: 'death' | 'y<'
  y?: Range
  count?: Range
  /** 子粒子继承父速度的比例 */
  inheritVel?: number
  /** parent = 子粒子沿用父粒子颜色（再叠 colorJitter） */
  colorFrom?: 'parent' | 'own'
  angle?: number
  spread?: number
  spawn?: SpawnSpec
  physics?: PhysicsSpec
  render?: RenderSpec
  over?: OverSpec
}

export interface ParticleSpec {
  preset?: string
  seed?: number
  emitter?: EmitterSpec
  emitters?: readonly EmitterSpec[]
  spawn?: SpawnSpec
  physics?: PhysicsSpec
  render?: RenderSpec
  over?: OverSpec
  split?: SplitSpec | null
  /** 整层不透明度 */
  opacity?: number
}

/** particleSnapshot 的输出（测试 / 调试 / 让解释器做碰撞提示用） */
export interface ParticleState {
  e: number
  id: number
  x: number
  y: number
  size: number
  alpha: number
  /** 出生时刻（秒，片段内） */
  born: number
  age: number
  life: number
  color: string
  shape: string
  child: boolean
}

// ── 小工具 ─────────────────────────────────────────────────────────

const TAU = Math.PI * 2
const DEG = Math.PI / 180
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const outCubic = (p: number): number => 1 - (1 - p) * (1 - p) * (1 - p)
const cosSeg = (s: number): number => (1 - Math.cos(Math.PI * s)) / 2

/** 固定通道号（spec 表 + 本实现追加；只许往后加，不许改号） */
const CH = {
  SPAWN: 1, JIT: 2, POSU: 3, POSV: 4, ANGLE: 5, SPEED: 6, LIFE: 7, SIZE: 8, COLOR: 9, SHAPE: 10, ROT0: 11, ROTV: 12,
  AX0: 13, AY0: 14, AZ0: 15, WX: 16, WY: 17, WZ: 18, WOB0: 19, WOBV: 20, TURB: 21, BOUNCE: 22, SPLIT: 23, PROB: 24,
  FLICK: 25, TRAILJ: 26, SPRITE: 27,
  COUNT: 28, SIGN: 29, VT: 30, ALPHA: 31, BX: 32, BY: 33, WOBA: 34, HUE: 35, LIT: 36, TWK: 37, TWK0: 38,
  SGX: 39, SGY: 40, SGZ: 41, SPLITY: 42, ORDER: 43
} as const

interface R2 {
  a: number
  b: number
  log: boolean
}

function toR(v: unknown, d0: number, d1 = d0): R2 {
  if (typeof v === 'number' && Number.isFinite(v)) return { a: v, b: v, log: false }
  if (Array.isArray(v) && v.length >= 2 && Number.isFinite(v[0]) && Number.isFinite(v[1])) {
    const a = Number(v[0])
    const b = Number(v[1])
    return { a, b, log: v[2] === 'log' && a > 0 && b > 0 }
  }
  return { a: d0, b: d1, log: false }
}

function pickR(r: R2, u: number): number {
  if (r.log) return r.a * Math.pow(r.b / r.a, u)
  return r.a + (r.b - r.a) * u
}

const rMax = (r: R2): number => Math.max(r.a, r.b)

// ── 生命周期曲线 ───────────────────────────────────────────────────

type Curve = (u: number, tau: number) => number
interface NKey {
  t: number
  v: number
  e: (p: number) => number
}

function keyCurve(keys: NKey[]): Curve {
  const ks = [...keys].sort((a, b) => a.t - b.t)
  if (!ks.length) return () => 1
  return (u) => {
    if (u <= ks[0].t) return ks[0].v
    for (let i = 1; i < ks.length; i += 1) {
      const k1 = ks[i]
      if (u <= k1.t) {
        const k0 = ks[i - 1]
        const span = k1.t - k0.t
        const s = span > 1e-9 ? (u - k0.t) / span : 1
        return k0.v + (k1.v - k0.v) * k1.e(s)
      }
    }
    return ks[ks.length - 1].v
  }
}

const K = (pairs: ReadonlyArray<readonly [number, number]>, e: (p: number) => number = cosSeg): Curve =>
  keyCurve(pairs.map(([t, v]) => ({ t, v, e })))

const FADE_IN_OUT = K([[0, 0], [0.15, 1], [0.7, 1], [1, 0]])
const SPARKLE_SIZE = K([[0, 0], [0.3, 1], [0.7, 1], [1, 0]])
const SPARKLE_OPACITY = K([[0, 1], [0.5, 1], [1, 0]])
const POP_IN = keyCurve([
  { t: 0, v: 0, e: outCubic },
  { t: 0.12, v: 1.15, e: outCubic },
  { t: 0.22, v: 1, e: cosSeg }
])

/** 内置曲线名（AI 文档用） */
export const PARTICLE_CURVES: Record<string, string> = {
  none: '恒为 1',
  fadeOut: '1 → 0 线性（canvas-confetti）',
  fadeIn: '0 → 1 线性',
  fadeInOut: '0 → 1（15%）… 1（70%）→ 0（火星 / 尘埃默认）',
  sparkle: 'size：0→1→1→0；opacity：1→1→0（party-js sparkles）',
  growIn: 'size：min(1, 3τ)（τ 秒，party-js 彩带）',
  popIn: 'size：0 → 1.15 → 1（爱心 / emoji 弹出）',
  shrink: '1 → 0 easeInQuad（点爆）',
  smokeGrow: '0.4 → 1.6 easeOutQuad（烟团）',
  expand: '0 → 1 easeOutCubic（冲击波半径）',
  decay: '(1 − u)^1.5（冲击波透明度）',
  flash: '0.08 内闪亮，随后平方衰减',
  heat: '颜色：#fff3b0 → #fdcf58 → #f27d0c → #800909（火焰）'
}

function namedCurve(name: string, field: string): Curve | null {
  switch (name) {
    case 'none':
    case 'const':
      return () => 1
    case 'fadeOut':
      return (u) => 1 - u
    case 'fadeIn':
      return (u) => u
    case 'fadeInOut':
      return FADE_IN_OUT
    case 'sparkle':
      return field === 'size' ? SPARKLE_SIZE : SPARKLE_OPACITY
    case 'growIn':
      return (_u, tau) => Math.min(1, 3 * tau)
    case 'popIn':
      return POP_IN
    case 'shrink':
      return (u) => 1 - u * u
    case 'smokeGrow':
      return (u) => 0.4 + 1.2 * (1 - (1 - u) * (1 - u))
    case 'expand':
      return (u) => outCubic(u)
    case 'decay':
      return (u) => Math.pow(1 - u, 1.5)
    case 'flash':
      return (u) => (u < 0.08 ? u / 0.08 : Math.pow(1 - (u - 0.08) / 0.92, 2))
    default:
      return null
  }
}

function compileCurve(v: unknown, field: string): Curve | null {
  if (v === undefined || v === null) return null
  if (typeof v === 'number' && Number.isFinite(v)) return () => v
  if (typeof v === 'string') return namedCurve(v, field)
  if (Array.isArray(v) && v.length && v.every((x) => typeof x === 'number' && Number.isFinite(x))) {
    if (v.length === 1) return () => v[0] as number
    return keyCurve(v.map((x, i) => ({ t: i / (v.length - 1), v: x as number, e: (p: number) => p })))
  }
  if (isObj(v) && Array.isArray(v.keys)) {
    const keys: NKey[] = []
    for (const k of v.keys as unknown[]) {
      if (!isObj(k) || typeof k.v !== 'number') continue
      keys.push({ t: clamp01(num(k.t, 0)), v: k.v, e: k.ease === undefined ? cosSeg : easeFn(k.ease, cosSeg) })
    }
    return keys.length ? keyCurve(keys) : null
  }
  return null
}

const HEAT_STOPS = [
  { at: 0, color: '#fff3b0' },
  { at: 0.25, color: '#fdcf58' },
  { at: 0.55, color: '#f27d0c' },
  { at: 1, color: '#800909' }
]

/** 颜色曲线 → 33 档查找表（按 1/32 量化，合批友好） */
function compileColorCurve(v: unknown): string[] | null {
  let stops: Array<{ at: number; color: string }> | null = null
  if (v === 'heat') stops = HEAT_STOPS
  else if (Array.isArray(v) && v.length && v.every((c) => typeof c === 'string' && parseColor(c))) {
    stops = v.map((c, i) => ({ at: v.length > 1 ? i / (v.length - 1) : 0, color: c as string }))
  } else if (isObj(v) && Array.isArray(v.keys)) {
    stops = []
    for (const k of v.keys as unknown[]) {
      if (isObj(k) && typeof k.v === 'string' && parseColor(k.v)) stops.push({ at: clamp01(num(k.t, 0)), color: k.v })
    }
  }
  if (!stops || !stops.length) return null
  const s = stops
  return Array.from({ length: 33 }, (_, i) => toCss(parseColor(sampleStops(s, i / 32, 'oklab')) ?? { r: 1, g: 1, b: 1, a: 1 }))
}

// ── 颜色 ──────────────────────────────────────────────────────────

/** 粒子色板（名字可直接写进 spawn.colors） */
export const PARTICLE_PALETTES: Record<string, readonly string[]> = {
  confetti: PALETTES.confetti,
  gold: ['#FFE400', '#FFBD00', '#E89400', '#FFCA6C', '#FDFFB8'],
  coin: ['#FFD700', '#F4C430', '#DAA520'],
  fire: ['#fdcf58', '#757676', '#f27d0c', '#800909', '#f07f13'],
  fireworks: ['#FF0000', '#FF8800', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF'],
  pastel: ['#FFD1DC', '#BDE0FE', '#CDEAC0', '#FFF1A8', '#E2C2FF'],
  hearts: ['#ff4d6d', '#ff8fab', '#ffb3c6', '#e5383b'],
  petals: ['#ffc0cb', '#ffb7c5', '#ff9eb5'],
  snow: ['#ffffff', '#f0f8ff', '#e0f2fe'],
  sparkle: ['#ffe14d', '#fff08a', '#ffd11a', '#fff7c2'],
  silver: ['#ffffff', '#d9d9e3', '#b8bcc8'],
  glitter: ['#FFD700', '#FFF3B0', '#FFFFFF', '#C0C0C0'],
  magic: ['#ffffff', '#c7b8ff', '#8fd3ff', '#ffd6f5'],
  smoke: ['#dddddd'],
  neon: ['#14CF93', '#64FFDA', '#03E9F4', '#F43F5E', '#FFF900'],
  team: ['#bb0000', '#ffffff']
}

function paletteOf(v: unknown): string[] {
  if (typeof v === 'string') {
    const p = PARTICLE_PALETTES[v] ?? PALETTES[v]
    if (p) return [...p]
    if (parseColor(v)) return [v]
  }
  if (Array.isArray(v)) {
    const out = v.filter((c): c is string => typeof c === 'string' && parseColor(c) !== null)
    if (out.length) return out
  }
  return ['#ffffff']
}

const derivedCache = new Map<string, string>()
function derived(key: string, make: () => string): string {
  const hit = derivedCache.get(key)
  if (hit !== undefined) return hit
  const v = make()
  if (derivedCache.size > 2048) derivedCache.clear()
  derivedCache.set(key, v)
  return v
}

/** 颜色抖动：色相按 5° 量化、亮度按 0.05 量化（缓存） */
function jitterColor(c: string, dh: number, dl: number): string {
  const h = Math.round(dh / 5) * 5
  const l = Math.round(dl * 20) / 20
  if (!h && !l) return c
  return derived(`j|${c}|${h}|${l}`, () => lighten(h ? rotateHue(c, h) : c, l))
}

/** confetti3d 明暗：8 档正面 + 8 档背面（亮度乘数 0.5..1.25，party-js brightness） */
function shadeLut(c: string, back: string | null): string[] {
  return derived(`s|${c}|${back ?? ''}`, () => {
    const base = parseColor(c) ?? { r: 1, g: 1, b: 1, a: 1 }
    const bk = back ? parseColor(back) ?? base : null
    const out: string[] = []
    for (let face = 0; face < 2; face += 1) {
      for (let i = 0; i < 8; i += 1) {
        const m = 0.5 + (0.75 * i) / 7
        let src = base
        if (face === 1) {
          if (bk) src = bk
          else {
            // 背面：HSL 亮度 −25 的近似 = 乘 0.7
            src = { r: base.r * 0.7, g: base.g * 0.7, b: base.b * 0.7, a: base.a }
          }
        }
        out.push(toCss({ r: Math.min(1, src.r * m), g: Math.min(1, src.g * m), b: Math.min(1, src.b * m), a: src.a }))
      }
    }
    return out.join('\n')
  }).split('\n')
}

// ── 单位形状（半径 1，y 向下，尖朝上） ──────────────────────────────

interface UShape {
  id: string
  ops: number[]
  pts: number[]
}

const ushapeCache = new Map<string, UShape>()
/** 迷你路径语法：M x y / L x y / Q cx cy x y / C c1x c1y c2x c2y x y / Z */
function ushape(d: string): UShape {
  const hit = ushapeCache.get(d)
  if (hit) return hit
  const toks = d.trim().split(/[\s,]+/)
  const ops: number[] = []
  const pts: number[] = []
  let i = 0
  while (i < toks.length) {
    const c = toks[i++]
    const n = c === 'M' || c === 'L' ? 2 : c === 'Q' ? 4 : c === 'C' ? 6 : 0
    ops.push(c === 'M' ? 0 : c === 'L' ? 1 : c === 'Q' ? 2 : c === 'C' ? 3 : 4)
    for (let k = 0; k < n; k += 1) pts.push(Number(toks[i++]))
  }
  const s = { id: `u${ushapeCache.size}`, ops, pts }
  if (ushapeCache.size > 256) ushapeCache.clear()
  ushapeCache.set(d, s)
  return s
}

const KAPPA = 0.5522847498
const f4 = (v: number): string => (Math.round(v * 1e4) / 1e4).toString()
const CIRCLE_D = `M 1 0 C 1 ${KAPPA} ${KAPPA} 1 0 1 C ${-KAPPA} 1 -1 ${KAPPA} -1 0 C -1 ${-KAPPA} ${-KAPPA} -1 0 -1 C ${KAPPA} -1 1 ${-KAPPA} 1 0 Z`

function starD(n: number, inner: number): string {
  const parts: string[] = []
  for (let i = 0; i < n * 2; i += 1) {
    const a = (i / (n * 2)) * TAU - Math.PI / 2
    const r = i % 2 ? inner : 1
    parts.push(`${i ? 'L' : 'M'} ${f4(Math.cos(a) * r)} ${f4(Math.sin(a) * r)}`)
  }
  return parts.join(' ') + ' Z'
}

function polygonD(n: number): string {
  const parts: string[] = []
  // 奇数边尖朝上，偶数边底边水平
  const off = n % 2 ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / n
  for (let i = 0; i < n; i += 1) {
    const a = off + (i / n) * TAU
    parts.push(`${i ? 'L' : 'M'} ${f4(Math.cos(a))} ${f4(Math.sin(a))}`)
  }
  return parts.join(' ') + ' Z'
}

function snowflakeD(): string {
  const parts: string[] = []
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * TAU - Math.PI / 2
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    parts.push(`M 0 0 L ${f4(ca)} ${f4(sa)}`)
    for (const s of [-1, 1]) {
      const b = a + s * 0.75
      parts.push(`M ${f4(ca * 0.55)} ${f4(sa * 0.55)} L ${f4(ca * 0.55 + Math.cos(b) * 0.3)} ${f4(sa * 0.55 + Math.sin(b) * 0.3)}`)
    }
  }
  return parts.join(' ')
}

/** 形状目录（AI 文档 + 校验） */
export const PARTICLE_SHAPES: Record<string, string> = {
  circle: '圆点',
  dot: '圆点（同 circle）',
  square: '方块',
  chip: '彩带纸片（1×aspect）',
  rect: '长方片（同 chip）',
  roundRect: '圆角片',
  triangle: '三角',
  polygon: '正多边形（render.points 边）',
  star: '星形（render.points 角，render.inner 内径比）',
  heart: '爱心',
  petal: '花瓣',
  drop: '水滴',
  diamond: '菱形亮片',
  spark: '尖梭形火花（沿速度）',
  coin: '金币（配 flutter:roll）',
  ring: '圆环（描边，线宽 render.lineWidth）',
  line: '线段（描边）',
  streak: '拖尾线（从 streakSec 秒前的位置连到现在）',
  snowflake: '六角雪花（描边）',
  bubble: '气泡（环 + 淡填充 + 高光）',
  glow: '柔光点（径向渐变）',
  emoji: 'emoji 字形（spawn.glyphs）',
  text: '文字字形（spawn.glyphs）'
}

/** 0 = 填充路径，1 = 描边路径，2 = 发光精灵，3 = 字形，4 = 线段 */
function shapeKind(name: string): number {
  if (name === 'ring' || name === 'line' || name === 'snowflake') return 1
  if (name === 'glow') return 2
  if (name === 'emoji' || name === 'text') return 3
  if (name === 'streak') return 4
  return 0
}

function unitShape(name: string, aspect: number, points: number, inner: number): UShape {
  switch (name) {
    case 'square':
      return ushape('M -0.7071 -0.7071 L 0.7071 -0.7071 L 0.7071 0.7071 L -0.7071 0.7071 Z')
    case 'chip':
    case 'rect': {
      const a = f4(aspect)
      return ushape(`M -1 -${a} L 1 -${a} L 1 ${a} L -1 ${a} Z`)
    }
    case 'roundRect': {
      const h = aspect
      const r = Math.min(0.3, h)
      return ushape(
        `M ${f4(-1 + r)} ${f4(-h)} L ${f4(1 - r)} ${f4(-h)} Q 1 ${f4(-h)} 1 ${f4(-h + r)} L 1 ${f4(h - r)} Q 1 ${f4(h)} ${f4(1 - r)} ${f4(h)} ` +
        `L ${f4(-1 + r)} ${f4(h)} Q -1 ${f4(h)} -1 ${f4(h - r)} L -1 ${f4(-h + r)} Q -1 ${f4(-h)} ${f4(-1 + r)} ${f4(-h)} Z`
      )
    }
    case 'triangle':
      return ushape('M 0 -1 L 0.866 0.5 L -0.866 0.5 Z')
    case 'polygon':
      return ushape(polygonD(Math.max(3, Math.min(12, Math.round(points)))))
    case 'star':
      return ushape(starD(Math.max(3, Math.min(12, Math.round(points))), Math.max(0.1, Math.min(0.95, inner))))
    case 'heart':
      return ushape('M 0 0.8 C -1.35 -0.05 -0.75 -1.1 0 -0.4 C 0.75 -1.1 1.35 -0.05 0 0.8 Z')
    case 'petal':
      return ushape('M 0 -1 Q 0.85 -0.1 0 1 Q -0.85 -0.1 0 -1 Z')
    case 'drop':
      return ushape('M 0 -1.2 C 0.35 -0.6 0.75 -0.15 0.75 0.25 C 0.75 0.7 0.4 1 0 1 C -0.4 1 -0.75 0.7 -0.75 0.25 C -0.75 -0.15 -0.35 -0.6 0 -1.2 Z')
    case 'diamond':
      return ushape('M 0 -1 L 0.6 0 L 0 1 L -0.6 0 Z')
    case 'spark': {
      const a = f4(Math.max(0.005, aspect))
      return ushape(`M -1 0 L 0.55 -${a} L 1 0 L 0.55 ${a} Z`)
    }
    case 'line':
      return ushape('M -1 0 L 1 0')
    case 'snowflake':
      return ushape(snowflakeD())
    default:
      return ushape(CIRCLE_D)
  }
}

const QUAD01 = ushape('M 0 0 L 1 0 L 1 1 L 0 1 Z')

function emitPath(ctx: Ctx2D, s: UShape, a: number, b: number, c: number, d: number, e: number, f: number): void {
  const P = s.pts
  let j = 0
  for (let i = 0; i < s.ops.length; i += 1) {
    const op = s.ops[i]
    if (op === 0) {
      ctx.moveTo(a * P[j] + c * P[j + 1] + e, b * P[j] + d * P[j + 1] + f)
      j += 2
    } else if (op === 1) {
      ctx.lineTo(a * P[j] + c * P[j + 1] + e, b * P[j] + d * P[j + 1] + f)
      j += 2
    } else if (op === 2) {
      ctx.quadraticCurveTo(a * P[j] + c * P[j + 1] + e, b * P[j] + d * P[j + 1] + f, a * P[j + 2] + c * P[j + 3] + e, b * P[j + 2] + d * P[j + 3] + f)
      j += 4
    } else if (op === 3) {
      ctx.bezierCurveTo(
        a * P[j] + c * P[j + 1] + e, b * P[j] + d * P[j + 1] + f,
        a * P[j + 2] + c * P[j + 3] + e, b * P[j + 2] + d * P[j + 3] + f,
        a * P[j + 4] + c * P[j + 5] + e, b * P[j + 4] + d * P[j + 5] + f
      )
      j += 6
    } else ctx.closePath()
  }
}

// ── 编译：种群（spawn / physics / render / over） ──────────────────

const BLENDS = new Set([
  'source-over', 'lighter', 'screen', 'multiply', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn',
  'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity', 'xor', 'add', 'normal'
])

interface Pop {
  speed: R2
  baseSpeed: number
  life: R2
  size: R2
  rotation: R2
  spin: R2
  opacity: R2
  colors: string[]
  colorMode: string
  hueStep: number
  jitH: number
  jitL: number
  backColor: string | null
  glyphs: string[]
  shapes: string[]
  shapeW: number[] | null
  drag: number
  gx: number
  gy: number
  wx: number
  wy: number
  terminal: R2 | null
  terminalBySize: boolean
  spinDrag: boolean
  turb: { amp: number; scale: number; flow: number } | null
  wob: { mode: 1 | 2; amp: R2; freq: R2; rock: number } | null
  floor: { y: number; e: R2; f: number; mode: 0 | 1 | 2 } | null
  flutter: string
  fly: R2
  align: string
  aspect: number
  lineWidth: number
  stretch: number
  streakSec: number
  trail: { n: number; mode: string; dt: number; width: number; taper: number } | null
  halo: number
  flicker: number
  twinkle: { speed: R2; min: number } | null
  points: number
  inner: number
  oSize: Curve | null
  oOpacity: Curve | null
  oRot: Curve | null
  oStretch: Curve | null
  oWidth: Curve | null
  oColor: string[] | null
}

function listOf(v: unknown): string[] {
  if (typeof v === 'string') return [v]
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string')
  return []
}

function compilePop(sp: SpawnSpec, ph: PhysicsSpec, rd: RenderSpec, ov: OverSpec): Pop {
  const g = ph.gravity
  const gx = Array.isArray(g) ? num(g[0], 0) : 0
  const gy = Array.isArray(g) ? num(g[1], 0) : num(g, 0)
  const wind = Array.isArray(ph.wind) ? ph.wind : [0, 0]
  const shapes = listOf(rd.shapes).filter((s) => s in PARTICLE_SHAPES)
  const tb = ph.turbulence
  const wb = ph.wobble
  const fl = ph.floor
  const tr = rd.trail
  const glyphs = listOf(sp.glyphs)
  const tw = rd.twinkle
  return {
    speed: toR(sp.speed, 0.3, 0.6),
    baseSpeed: num(sp.baseSpeed, 1),
    life: toR(sp.life, 1, 2),
    size: toR(sp.size, 0.008, 0.012),
    rotation: toR(sp.rotation, 0, 360),
    spin: toR(sp.spin, 0),
    opacity: toR(sp.opacity, 1),
    colors: paletteOf(sp.colors ?? 'confetti'),
    colorMode: sp.colorMode ?? 'cycle',
    hueStep: num(sp.hueStep, 12),
    jitH: num(sp.colorJitter?.h, 0),
    jitL: num(sp.colorJitter?.l, 0),
    backColor: typeof sp.backColor === 'string' && parseColor(sp.backColor) ? sp.backColor : null,
    glyphs: glyphs.length ? glyphs : ['🎉', '✨', '💖', '🔥', '👍'],
    shapes: shapes.length ? shapes : ['circle'],
    shapeW: Array.isArray(sp.shapeWeights) && sp.shapeWeights.length === shapes.length ? [...sp.shapeWeights] : null,
    drag: num(ph.drag, 0),
    gx,
    gy,
    wx: num(wind[0], 0),
    wy: num(wind[1], 0),
    terminal: ph.terminal === undefined || ph.terminal === null ? null : toR(ph.terminal, 0.1),
    terminalBySize: ph.terminalBySize === true,
    spinDrag: ph.spinDrag === true,
    turb: isObj(tb) ? { amp: num(tb.amp, 0.03), scale: Math.max(0.01, num(tb.scale, 0.25)), flow: num(tb.flow, 0.3) } : null,
    wob: isObj(wb)
      ? { mode: wb.mode === 'sine' ? 2 : 1, amp: toR(wb.amp, wb.mode === 'sine' ? 0.02 : 0.03), freq: toR(wb.freq, 0.13, 0.4), rock: num(wb.rock, 0) * DEG }
      : null,
    floor: isObj(fl)
      ? { y: num(fl.y, 0.92), e: toR(fl.restitution, 0.75, 0.85), f: clamp01(num(fl.friction, 0.85)), mode: fl.mode === 'stick' ? 1 : fl.mode === 'die' ? 2 : 0 }
      : null,
    flutter: rd.flutter ?? 'none',
    fly: toR(rd.flutterSpeed, 2.4, 4.5),
    align: rd.align ?? (shapes.length && shapes.every((s) => s === 'spark' || s === 'streak') ? 'velocity' : 'spin'),
    aspect: num(rd.aspect, shapes.includes('spark') ? 0.22 : 0.6),
    lineWidth: num(rd.lineWidth, 0),
    stretch: num(rd.stretch, 0),
    streakSec: Math.max(0.001, num(rd.streakSec, 0.03)),
    trail: isObj(tr)
      ? {
        n: Math.max(1, Math.min(30, Math.round(num(tr.frames, 8)))),
        mode: tr.mode === 'ghosts' ? 'ghosts' : 'line',
        dt: Math.max(0.002, num(tr.spacing, 1 / 60)),
        width: num(tr.width, 0),
        taper: num(tr.taper, 1)
      }
      : null,
    halo: Math.max(0, num(rd.halo, 0)),
    flicker: clamp01(num(rd.flicker, 0)),
    twinkle: isObj(tw) ? { speed: toR(tw.speed, 0.3, 1.2), min: clamp01(num(tw.min, 0.1)) } : null,
    points: num(rd.points, 5),
    inner: num(rd.inner, 0.5),
    oSize: compileCurve(ov.size, 'size'),
    oOpacity: compileCurve(ov.opacity, 'opacity'),
    oRot: compileCurve(ov.rotation, 'rotation'),
    oStretch: compileCurve(ov.stretch, 'stretch'),
    oWidth: compileCurve(ov.width, 'width'),
    oColor: compileColorCurve(ov.color)
  }
}

/** 寿命上界（含地面 / 分裂前） */
const popLifeMax = (p: Pop): number => Math.min(60, Math.max(0.001, rMax(p.life)))

// ── 编译：发射器 ────────────────────────────────────────────────────

type TrackFn = (tAbs: number) => number

function compileTrack(v: unknown, def: number, clipSec: number): TrackFn {
  if (typeof v === 'number' && Number.isFinite(v)) return () => v
  if (isObj(v) && Array.isArray(v.keys)) {
    const keys: NKey[] = []
    for (const k of v.keys as unknown[]) {
      if (!isObj(k) || typeof k.v !== 'number') continue
      const t = typeof k.s === 'number' ? k.s : num(k.t, 0) * clipSec
      keys.push({ t, v: k.v, e: easeFn(k.ease, cosSeg) })
    }
    if (keys.length) {
      const c = keyCurve(keys)
      return (t) => c(t, 0)
    }
  }
  return () => def
}

interface RateFn {
  N: (t: number) => number
  inv: (n: number) => number
}

function compileRate(rate: unknown, pulse: unknown, clipSec: number): RateFn | null {
  if (typeof rate === 'number') {
    const r = Math.min(600, rate)
    if (!(r > 0)) return null
    if (isObj(pulse) && num(pulse.on, 0) > 0 && num(pulse.off, 0) >= 0) {
      const on = num(pulse.on, 1)
      const P = on + num(pulse.off, 0)
      return {
        N: (t) => (t <= 0 ? 0 : r * (Math.floor(t / P) * on + Math.min(t - Math.floor(t / P) * P, on))),
        inv: (n) => {
          const m = n / r
          const c = Math.floor(m / on)
          return c * P + (m - c * on)
        }
      }
    }
    return { N: (t) => (t <= 0 ? 0 : r * t), inv: (n) => n / r }
  }
  if (isObj(rate) && Array.isArray(rate.keys)) {
    const pts: Array<{ t: number; v: number }> = []
    for (const k of rate.keys as unknown[]) {
      if (!isObj(k) || typeof k.v !== 'number') continue
      pts.push({ t: typeof k.s === 'number' ? k.s : num(k.t, 0) * clipSec, v: Math.max(0, Math.min(600, k.v)) })
    }
    if (!pts.length) return null
    pts.sort((a, b) => a.t - b.t)
    // 分段线性速率：段 [t0,t1] 上 r 线性，段首累计 N0
    const segs: Array<{ t0: number; t1: number; r0: number; r1: number; N0: number }> = []
    let acc = 0
    let prevT = 0
    let prevV = pts[0].v
    for (const p of pts) {
      if (p.t > prevT) {
        segs.push({ t0: prevT, t1: p.t, r0: prevV, r1: p.v, N0: acc })
        acc += ((prevV + p.v) / 2) * (p.t - prevT)
      }
      prevT = Math.max(prevT, p.t)
      prevV = p.v
    }
    segs.push({ t0: prevT, t1: Infinity, r0: prevV, r1: prevV, N0: acc })
    const areaTo = (s: (typeof segs)[number], d: number): number => {
      const a = s.t1 === Infinity ? 0 : (s.r1 - s.r0) / (s.t1 - s.t0)
      return s.r0 * d + 0.5 * a * d * d
    }
    return {
      N: (t) => {
        if (t <= 0) return 0
        for (const s of segs) if (t <= s.t1) return s.N0 + areaTo(s, t - s.t0)
        return acc
      },
      inv: (n) => {
        for (let i = 0; i < segs.length; i += 1) {
          const s = segs[i]
          const next = i + 1 < segs.length ? segs[i + 1].N0 : Infinity
          if (n < next || i === segs.length - 1) {
            const m = n - s.N0
            const a = s.t1 === Infinity ? 0 : (s.r1 - s.r0) / (s.t1 - s.t0)
            if (Math.abs(a) < 1e-9) return s.r0 > 0 ? s.t0 + m / s.r0 : Infinity
            const disc = s.r0 * s.r0 + 2 * a * m
            return s.t0 + (-s.r0 + Math.sqrt(Math.max(0, disc))) / a
          }
        }
        return Infinity
      }
    }
  }
  return null
}

interface CBurst {
  at: number
  count: R2
  maxCount: number
  stagger: number
  prob: number
  jitter: number
  x: R2 | null
  y: R2 | null
  angle: number | null
  spread: number | null
  speed: number
  drag: number | null
  scale: number
  shapes: string[] | null
}

interface CEmitter {
  e: number
  es: number
  shape: string
  x: TrackFn
  y: TrackFn
  x1: number
  y1: number
  x2: number
  y2: number
  r: number
  r0: number
  r1: number
  w: number
  h: number
  fill: boolean
  orbit: { rx: number; ry: number; period: number } | null
  angle: number
  spread: number
  dir: string
  tx: number
  ty: number
  even: boolean
  start: number
  D: number
  loops: number
  burstShift: number
  rate: RateFn | null
  Kr: number
  jitter: number
  bursts: CBurst[]
  boff: number[]
  K: number
}

function compileEmitter(em: EmitterSpec, e: number, seed: number, clipSec: number, lifeLook: number): CEmitter {
  const y = em.y
  const lineY = typeof y === 'number' ? y : 0
  const baseStart = num(em.start, 0)
  const clipLeft = Math.max(0.001, clipSec - baseStart)
  let D = em.duration === null || em.duration === undefined ? clipLeft : Math.max(0.001, num(em.duration, clipLeft))
  let loops = num(em.loops, 1)
  loops = loops < 0 ? Infinity : Math.max(1, Math.round(loops))
  let start = baseStart
  let burstShift = 0
  if (em.prewarm) {
    start -= lifeLook
    if (loops === 1) {
      D += lifeLook
      burstShift = lifeLook
    }
  }
  const rate = compileRate(em.rate, em.pulse, clipSec)
  const Kr = rate ? Math.min(200000, Math.ceil(rate.N(D)) + 2) : 0
  const bursts: CBurst[] = []
  for (const b of (Array.isArray(em.bursts) ? em.bursts : []).slice(0, 32)) {
    if (!isObj(b)) continue
    const count = toR(b.count, 20)
    const at = (typeof b.s === 'number' ? b.s : num(b.t, 0) * clipSec) + burstShift
    bursts.push({
      at,
      count,
      maxCount: Math.max(0, Math.min(2000, Math.ceil(rMax(count)))),
      stagger: Math.max(0, num(b.stagger, 0)),
      prob: num(b.probability, 1),
      jitter: Math.max(0, num(b.jitter, 0)),
      x: b.x === undefined ? null : toR(b.x, 0.5),
      y: b.y === undefined ? null : toR(b.y, 0.5),
      angle: typeof b.angle === 'number' ? b.angle : null,
      spread: typeof b.spread === 'number' ? b.spread : null,
      speed: num(b.speed, 1),
      drag: typeof b.drag === 'number' ? b.drag : null,
      scale: num(b.scale, 1),
      shapes: b.shapes === undefined ? null : listOf(b.shapes).filter((s) => s in PARTICLE_SHAPES)
    })
  }
  const boff: number[] = []
  let acc = Kr
  for (const b of bursts) {
    boff.push(acc)
    acc += b.maxCount
  }
  const orb = em.orbit
  const tgt = Array.isArray(em.target) ? em.target : [0.5, 0.5]
  return {
    e,
    es: mixSeed(seed, e + 1),
    shape: em.shape ?? 'point',
    x: compileTrack(em.x, 0.5, clipSec),
    y: compileTrack(em.y, 0.5, clipSec),
    x1: num(em.x1, 0),
    y1: num(em.y1, lineY),
    x2: num(em.x2, 1),
    y2: num(em.y2, num(em.y1, lineY)),
    r: num(em.r, 0.1),
    r0: num(em.r0, 0.05),
    r1: num(em.r1, 0.15),
    w: num(em.w, 1),
    h: num(em.h, 0.1),
    fill: em.fill !== false,
    orbit: isObj(orb) ? { rx: num(orb.rx, 0.3), ry: num(orb.ry, 0.15), period: Math.max(0.1, num(orb.period, 4)) } : null,
    angle: num(em.angle, 90),
    spread: num(em.spread, 0),
    dir: em.dir ?? 'fixed',
    tx: num(tgt[0], 0.5),
    ty: num(tgt[1], 0.5),
    even: em.even === true,
    start,
    D,
    loops,
    burstShift,
    rate,
    Kr,
    jitter: clamp01(num(em.jitter, 0.5)),
    bursts,
    boff,
    K: Math.max(1, acc)
  }
}

interface CSplit {
  trigger: 'death' | 'y<'
  y: R2
  count: R2
  inherit: number
  fromParent: boolean
  angle: number
  spread: number
}

interface Sys {
  emitters: CEmitter[]
  pop: Pop
  child: Pop | null
  split: CSplit | null
  blend: GlobalCompositeOperation
  glowK: number
  glowR: number
  maxAlive: number
  order: string
  opacity: number
  lookback: number
  childLife: number
}

// ── 预设合并 ────────────────────────────────────────────────────────

const SECTIONS = ['emitter', 'spawn', 'physics', 'render', 'over', 'split'] as const

function mergeObj(a: unknown, b: unknown): unknown {
  if (b === undefined) return a
  if (b === null) return null
  if (isObj(a) && isObj(b)) {
    const out: Record<string, unknown> = { ...a }
    for (const [k, v] of Object.entries(b)) out[k] = isObj(v) && isObj(out[k]) ? mergeObj(out[k], v) : v
    return out
  }
  return b
}

/** 预设 + 覆盖 → 完整 spec（别名先解析；emitters 数组整体替换，emitter 覆盖逐个合并进预设的 emitters） */
export function resolveParticleSpec(spec: ParticleSpec): ParticleSpec {
  const name = spec.preset ? PARTICLE_ALIASES[spec.preset] ?? spec.preset : undefined
  const base: ParticleSpec = (name && PARTICLE_KINDS[name]?.spec) || {}
  const out: Record<string, unknown> = { ...base, ...spec, preset: name }
  for (const s of SECTIONS) out[s] = mergeObj((base as Record<string, unknown>)[s], (spec as Record<string, unknown>)[s])
  if (!spec.emitters && base.emitters && spec.emitter) {
    out.emitters = base.emitters.map((em) => mergeObj(em, spec.emitter))
    out.emitter = undefined
  }
  return out as ParticleSpec
}

const sysCache = new Map<string, Sys>()

function compileSys(spec: ParticleSpec, seed: number, clipSec: number): Sys {
  const key = `${seed}|${clipSec}|${JSON.stringify(spec)}`
  const hit = sysCache.get(key)
  if (hit) return hit
  const r = resolveParticleSpec(spec)
  const pop = compilePop(r.spawn ?? {}, r.physics ?? {}, r.render ?? {}, r.over ?? {})
  const sp = isObj(r.split) ? (r.split as SplitSpec) : null
  const child = sp ? compilePop(sp.spawn ?? {}, sp.physics ?? {}, sp.render ?? {}, sp.over ?? {}) : null
  const childLife = child ? popLifeMax(child) : 0
  const lifeMax = popLifeMax(pop)
  const lookback = lifeMax + childLife
  const ems = Array.isArray(r.emitters) && r.emitters.length ? r.emitters : [r.emitter ?? {}]
  const emitters = ems.slice(0, 8).map((em, i) => compileEmitter(isObj(em) ? em : {}, i, seed, clipSec, lifeMax))
  const rd = r.render ?? {}
  const glow = rd.glow
  const glowK = typeof glow === 'number' ? glow : isObj(glow) ? num(glow.strength, 0.8) : 0
  const glowR = isObj(glow) ? num(glow.radius, 0.012) : 0.012
  let blend = typeof rd.blend === 'string' && BLENDS.has(rd.blend) ? rd.blend : 'source-over'
  if (blend === 'add') blend = 'lighter'
  if (blend === 'normal') blend = 'source-over'
  const maxAlive = Math.max(1, Math.min(2000, Math.round(num(r.emitter?.maxAlive ?? ems[0]?.maxAlive, 600))))
  const sys: Sys = {
    emitters,
    pop,
    child,
    split: sp
      ? {
        trigger: sp.on === 'y<' ? 'y<' : 'death',
        y: toR(sp.y, 0.15, 0.35),
        count: toR(sp.count, 20, 40),
        inherit: num(sp.inheritVel, 0),
        fromParent: sp.colorFrom !== 'own',
        angle: num(sp.angle, 90),
        spread: num(sp.spread, 360)
      }
      : null,
    blend: blend as GlobalCompositeOperation,
    glowK: Math.max(0, Math.min(3, glowK)),
    glowR,
    maxAlive,
    order: rd.order ?? 'spawn',
    opacity: clamp01(num(r.opacity, 1)),
    lookback,
    childLife
  }
  if (sysCache.size > 64) sysCache.clear()
  sysCache.set(key, sys)
  return sys
}

// ── 闭式运动 ────────────────────────────────────────────────────────

interface Env {
  W: number
  H: number
  S: number
  t: number
  fps: number
  frame: number
  clipSec: number
}

/** 单个粒子的运动参数（px、px/s、px/s²；全部由 rand 决定，按帧重建也一样） */
interface Kin {
  x0: number
  y0: number
  vx0: number
  vy0: number
  k: number
  gx: number
  gy: number
  cx: number
  cy: number
  wm: number
  wA: number
  wW: number
  wP: number
  tA: number
  tS: number
  tF: number
  tO: number
  tSeed: number
  tAbs: number
  fOn: boolean
  fMode: number
  fy: number
  fe: number
  ff: number
  vMin: number
}

interface KS {
  x: number
  y: number
  vx: number
  vy: number
  rest: number
}

const newKS = (): KS => ({ x: 0, y: 0, vx: 0, vy: 0, rest: Infinity })

/** E(τ) = (1 − e^{−kτ})/k，G(τ) = (τ − E)/k（k→0 用级数；k<0 = 加速，公式照样成立） */
function baseAt(q: Kin, x0: number, y0: number, vx0: number, vy0: number, tau: number, o: KS): void {
  const k = q.k
  const kt = k * tau
  let E: number
  let G: number
  let ex: number
  if (Math.abs(kt) < 1e-4) {
    E = tau - (k * tau * tau) / 2 + (k * k * tau * tau * tau) / 6
    G = (tau * tau) / 2 - (k * tau * tau * tau) / 6
    ex = 1 - kt
  } else {
    ex = Math.exp(-kt)
    E = (1 - ex) / k
    G = (tau - E) / k
  }
  o.x = x0 + vx0 * E + q.gx * G + q.cx * tau
  o.y = y0 + vy0 * E + q.gy * G + q.cy * tau
  o.vx = vx0 * ex + q.gx * E + q.cx
  o.vy = vy0 * ex + q.gy * E + q.cy
}

const HIT_STEP = 1 / 30
const tmpKS = newKS()

/** 一段飞行里第一次落到地面 F 的时刻（固定步长 + 二分，结果与查询时刻无关）；没有返回 −1 */
function findHit(q: Kin, x0: number, y0: number, vx: number, vy: number, F: number, limit: number): number {
  if (limit <= 0) return -1
  let prev = 0
  const steps = Math.min(1800, Math.ceil(limit / HIT_STEP) + 1)
  for (let i = 1; i <= steps; i += 1) {
    const tt = i * HIT_STEP
    baseAt(q, x0, y0, vx, vy, tt, tmpKS)
    if (tmpKS.y >= F) {
      let lo = prev
      let hi = tt
      for (let it = 0; it < 24; it += 1) {
        const mid = (lo + hi) / 2
        baseAt(q, x0, y0, vx, vy, mid, tmpKS)
        if (tmpKS.y >= F) hi = mid
        else lo = mid
      }
      return hi <= limit ? hi : -1
    }
    prev = tt
  }
  return -1
}

/** 地面弹跳（逐段解析，≤ 8 次；反弹速度 < vMin 或 stick → 静止） */
function floorAt(q: Kin, tau: number, o: KS): void {
  let x0 = q.x0
  let y0 = q.y0
  let vx = q.vx0
  let vy = q.vy0
  let t0 = 0
  const F = q.fy
  if (y0 > F + 0.5) {
    baseAt(q, x0, y0, vx, vy, tau, o)
    o.rest = Infinity
    return
  }
  for (let b = 0; b < 9; b += 1) {
    const hit = findHit(q, x0, y0, vx, vy, F, tau - t0)
    if (hit < 0) {
      baseAt(q, x0, y0, vx, vy, tau - t0, o)
      o.rest = Infinity
      return
    }
    baseAt(q, x0, y0, vx, vy, hit, o)
    t0 += hit
    const nvy = -o.vy * q.fe
    if (q.fMode === 1 || Math.abs(nvy) < q.vMin || b === 8) {
      o.y = F
      o.vx = 0
      o.vy = 0
      o.rest = t0
      return
    }
    x0 = o.x
    y0 = F
    vx = o.vx * q.ff
    vy = nvy
  }
}

/** ∫|sin θ| 的原函数（落叶摇摆永远向下漂） */
function fAbs(th: number): number {
  const n = Math.floor(th / Math.PI)
  return 2 * n + 1 - Math.cos(th - Math.PI * n)
}

function stateAt(q: Kin, tau: number, o: KS): void {
  if (q.fOn && q.fMode !== 2) floorAt(q, tau, o)
  else {
    baseAt(q, q.x0, q.y0, q.vx0, q.vy0, tau, o)
    o.rest = Infinity
  }
  if (q.wm === 1) {
    const th = q.wP + q.wW * tau
    o.x += (q.wA * (Math.sin(th) - Math.sin(q.wP))) / q.wW
    o.y += (q.wA * (fAbs(th) - fAbs(q.wP))) / q.wW
    o.vx += q.wA * Math.cos(th)
    o.vy += q.wA * Math.abs(Math.sin(th))
  } else if (q.wm === 2) {
    const th = q.wP + q.wW * tau
    o.x += q.wA * (Math.sin(th) - Math.sin(q.wP))
    o.vx += q.wA * q.wW * Math.cos(th)
  }
  if (q.tA > 0) {
    const ramp = Math.min(1, tau / 0.25)
    const n = curl2(q.tSeed, o.x / q.tS + q.tO, o.y / q.tS, (q.tAbs + tau) * q.tF + 0.5)
    o.x += q.tA * ramp * n.x * 0.5
    o.y += q.tA * ramp * n.y * 0.5
  }
}

/** 第一次满足条件的时刻（固定步长 1/30 s + 二分；单调运动用，例如火箭升到分裂高度） */
function firstTime(q: Kin, limit: number, pred: (s: KS) => boolean): number {
  const s = newKS()
  let prev = 0
  const steps = Math.min(1800, Math.ceil(limit / HIT_STEP))
  for (let i = 1; i <= steps; i += 1) {
    const tt = Math.min(limit, i * HIT_STEP)
    stateAt(q, tt, s)
    if (pred(s)) {
      let lo = prev
      let hi = tt
      for (let it = 0; it < 20; it += 1) {
        const mid = (lo + hi) / 2
        stateAt(q, mid, s)
        if (pred(s)) hi = mid
        else lo = mid
      }
      return hi
    }
    prev = tt
  }
  return -1
}

// ── 发射计划（按序号直接求出生时刻，只枚举可能活着的） ────────────────

interface Rec {
  em: CEmitter
  id: number
  idx: number
  tkAbs: number
  tau: number
  burst: CBurst | null
  bKey: number
  j: number
  cnt: number
}

function enumerate(em: CEmitter, t: number, look: number, out: Rec[], cap: number): void {
  const tl0 = t - em.start
  if (tl0 < 0) return
  const D = em.D
  const lMin = Math.max(0, Math.floor((tl0 - look) / D))
  const lMax = Math.min(em.loops - 1, Math.floor(tl0 / D))
  for (let l = lMin; l <= lMax; l += 1) {
    const tl = tl0 - l * D
    const base = l * em.K
    const t0 = em.start + l * D
    const rate = em.rate
    if (rate) {
      const lo = Math.max(0, Math.floor(rate.N(Math.max(0, tl - look))) - 1)
      const hi = Math.min(em.Kr, Math.ceil(rate.N(Math.min(tl, D))) + 1)
      for (let k = lo; k < hi; k += 1) {
        const id = base + k
        const tk = rate.inv(k + 0.5 + em.jitter * (rand(em.es, id, CH.JIT) - 0.5))
        if (!(tk < D) || tk > tl) continue
        const tau = tl - tk
        if (tau > look) continue
        out.push({ em, id, idx: k, tkAbs: t0 + tk, tau, burst: null, bKey: 0, j: k, cnt: 0 })
        if (out.length >= cap) return
      }
    }
    for (let b = 0; b < em.bursts.length; b += 1) {
      const bu = em.bursts[b]
      const bKey = l * em.bursts.length + b
      if (tl < bu.at) continue
      if (bu.prob < 1 && rand(em.es, bKey, CH.PROB) >= bu.prob) continue
      const cnt = Math.max(0, Math.min(bu.maxCount, Math.round(pickR(bu.count, rand(em.es, bKey, CH.COUNT)))))
      if (tl > bu.at + Math.max(0, cnt - 1) * bu.stagger + bu.jitter + look) continue
      for (let j = 0; j < cnt; j += 1) {
        const id = base + em.boff[b] + j
        const tk = bu.at + j * bu.stagger + (bu.jitter ? bu.jitter * rand(em.es, id, CH.JIT) : 0)
        const tau = tl - tk
        if (tau < 0 || tau > look) continue
        out.push({ em, id, idx: j, tkAbs: t0 + tk, tau, burst: bu, bKey, j, cnt })
        if (out.length >= cap) return
      }
    }
  }
}

// ── 粒子属性 ────────────────────────────────────────────────────────

interface Part {
  pop: Pop
  e: number
  es: number
  id: number
  tkAbs: number
  tau: number
  life: number
  q: Kin
  size: number
  rot0: number
  spin: number
  alpha: number
  color: string
  shape: string
  glyph: string
  child: boolean
}

function colorFor(pop: Pop, es: number, id: number, idx: number): string {
  const cols = pop.colors
  const n = cols.length
  let c: string
  switch (pop.colorMode) {
    case 'random':
      c = cols[Math.min(n - 1, Math.floor(rand(es, id, CH.COLOR) * n))]
      break
    case 'hueStep': {
      const h = Math.round((((idx * pop.hueStep) % 360) + 360) % 360 / 5) * 5
      c = derived(`h|${cols[0]}|${h}`, () => rotateHue(cols[0], h))
      break
    }
    case 'gradient': {
      const q = Math.round(rand(es, id, CH.COLOR) * 16) / 16
      c = n < 2 ? cols[0] : derived(`g|${cols.join(',')}|${q}`, () => sampleStops(cols.map((color, i) => ({ at: i / (n - 1), color })), q))
      break
    }
    default:
      c = cols[((idx % n) + n) % n]
  }
  if (pop.jitH || pop.jitL) c = jitterColor(c, pop.jitH * (2 * rand(es, id, CH.HUE) - 1), pop.jitL * (2 * rand(es, id, CH.LIT) - 1))
  return c
}

function pickShape(pop: Pop, list: string[], u: number): string {
  if (pop.shapeW && list === pop.shapes) {
    let tot = 0
    for (const w of pop.shapeW) tot += Math.max(0, w)
    let acc = 0
    for (let i = 0; i < list.length; i += 1) {
      acc += Math.max(0, pop.shapeW[i])
      if (u * tot < acc) return list[i]
    }
  }
  return list[Math.min(list.length - 1, Math.floor(u * list.length))]
}

function makePart(
  pop: Pop, e: number, es: number, id: number, idx: number, tkAbs: number, tau: number,
  x0: number, y0: number, aRad: number, ivx: number, ivy: number, b: CBurst | null, env: Env, child: boolean
): Part {
  const S = env.S
  const u = (ch: number): number => rand(es, id, ch)
  const speed = pickR(pop.speed, u(CH.SPEED)) * pop.baseSpeed * (b ? b.speed : 1) * S
  const k = b && b.drag !== null ? b.drag : pop.drag
  const uSize = u(CH.SIZE)
  let gy = pop.gy * S
  let cy = pop.wy * S
  if (pop.terminal) {
    const vT = pickR(pop.terminal, pop.terminalBySize ? uSize : u(CH.VT)) * S
    if (Math.abs(k) > 1e-6) gy = k * vT
    else cy += vT
  }
  const q: Kin = {
    x0, y0,
    vx0: Math.cos(aRad) * speed + ivx,
    vy0: -Math.sin(aRad) * speed + ivy,
    k, gx: pop.gx * S, gy, cx: pop.wx * S, cy,
    wm: 0, wA: 0, wW: 1, wP: 0,
    tA: 0, tS: 1, tF: 0, tO: 0, tSeed: es, tAbs: tkAbs,
    fOn: false, fMode: 0, fy: 0, fe: 0, ff: 1, vMin: 0.02 * S
  }
  if (pop.wob) {
    q.wm = pop.wob.mode
    q.wA = pickR(pop.wob.amp, u(CH.WOBA)) * S
    const w = TAU * pickR(pop.wob.freq, u(CH.WOBV)) * (u(CH.SIGN) < 0.5 ? -1 : 1)
    q.wW = Math.abs(w) < 1e-6 ? 1e-6 : w
    q.wP = TAU * u(CH.WOB0)
  }
  if (pop.turb && pop.turb.amp > 0) {
    q.tA = pop.turb.amp * S
    q.tS = pop.turb.scale * S
    q.tF = pop.turb.flow
    q.tO = 40000 * u(CH.TURB)
  }
  let life = pickR(pop.life, u(CH.LIFE))
  if (pop.floor) {
    q.fOn = true
    q.fMode = pop.floor.mode
    q.fy = pop.floor.y * env.H
    q.fe = clamp01(pickR(pop.floor.e, u(CH.BOUNCE)))
    q.ff = pop.floor.f
    if (q.fMode === 2 && q.y0 <= q.fy) {
      const hit = findHit(q, q.x0, q.y0, q.vx0, q.vy0, q.fy, life)
      if (hit >= 0) life = hit
    }
  }
  const shapes = b && b.shapes && b.shapes.length ? b.shapes : pop.shapes
  return {
    pop, e, es, id, tkAbs, tau, life: Math.max(1e-3, life), q,
    size: pickR(pop.size, uSize) * S * (b ? b.scale : 1),
    rot0: pickR(pop.rotation, u(CH.ROT0)) * DEG,
    spin: pickR(pop.spin, u(CH.ROTV)) * DEG * (u(CH.SGZ) < 0.5 ? -1 : 1),
    alpha: clamp01(pickR(pop.opacity, u(CH.ALPHA))),
    color: colorFor(pop, es, id, idx),
    shape: pickShape(pop, shapes, u(CH.SHAPE)),
    glyph: pop.glyphs[Math.min(pop.glyphs.length - 1, Math.floor(u(CH.SPRITE) * pop.glyphs.length))],
    child
  }
}

/** 从发射器形状取出生点与发射方向（数学角，弧度） */
function spawnFrom(em: CEmitter, rec: Rec, env: Env): { x: number; y: number; a: number } {
  const { W, H, S } = env
  const es = em.es
  const b = rec.burst
  let cx = em.x(rec.tkAbs) * W
  let cy = em.y(rec.tkAbs) * H
  if (b && b.x) cx = pickR(b.x, rand(es, rec.bKey, CH.BX)) * W
  if (b && b.y) cy = pickR(b.y, rand(es, rec.bKey, CH.BY)) * H
  if (em.orbit) {
    const ph = (TAU * rec.tkAbs) / em.orbit.period
    cx += em.orbit.rx * W * Math.sin(ph)
    cy += em.orbit.ry * H * Math.sin(2 * ph)
  }
  const u = rand(es, rec.id, CH.POSU)
  const v = rand(es, rec.id, CH.POSV)
  let x = cx
  let y = cy
  let nx = 0
  let ny = 0
  switch (em.shape) {
    case 'line': {
      const ax = em.x1 * W
      const ay = em.y1 * H
      const bx = em.x2 * W
      const by = em.y2 * H
      x = ax + (bx - ax) * u
      y = ay + (by - ay) * u
      const L = Math.hypot(bx - ax, by - ay) || 1
      nx = (by - ay) / L
      ny = -(bx - ax) / L
      break
    }
    case 'circle': {
      const R = em.r * S
      const rr = em.fill ? R * Math.sqrt(u) : R
      const ang = TAU * (em.fill ? v : u)
      nx = Math.cos(ang)
      ny = Math.sin(ang)
      x = cx + rr * nx
      y = cy + rr * ny
      break
    }
    case 'ring': {
      const r0 = em.r0 * S
      const r1 = em.r1 * S
      const rr = Math.sqrt(r0 * r0 + u * (r1 * r1 - r0 * r0))
      const ang = TAU * v
      nx = Math.cos(ang)
      ny = Math.sin(ang)
      x = cx + rr * nx
      y = cy + rr * ny
      break
    }
    case 'rect': {
      const w = em.w * W
      const h = em.h * H
      if (em.fill) {
        x = cx + (u - 0.5) * w
        y = cy + (v - 0.5) * h
        const L = Math.hypot(x - cx, y - cy) || 1
        nx = (x - cx) / L
        ny = (y - cy) / L
      } else {
        const p = u * 2 * (w + h)
        if (p < w) [x, y, nx, ny] = [cx - w / 2 + p, cy - h / 2, 0, -1]
        else if (p < w + h) [x, y, nx, ny] = [cx + w / 2, cy - h / 2 + (p - w), 1, 0]
        else if (p < 2 * w + h) [x, y, nx, ny] = [cx + w / 2 - (p - w - h), cy + h / 2, 0, 1]
        else[x, y, nx, ny] = [cx - w / 2, cy + h / 2 - (p - 2 * w - h), -1, 0]
      }
      break
    }
    default:
      break
  }
  let deg = b && b.angle !== null ? b.angle : em.angle
  if ((em.dir === 'radial' || em.dir === 'normal') && (nx || ny)) deg = Math.atan2(-ny, nx) / DEG
  else if (em.dir === 'target') deg = Math.atan2(-(em.ty * H - y), em.tx * W - x) / DEG
  const spread = b && b.spread !== null ? b.spread : em.spread
  const jit = spread * (0.5 - rand(es, rec.id, CH.ANGLE))
  if (em.even && b && rec.cnt > 0) deg += (360 * rec.j) / rec.cnt + jit
  else deg += jit
  return { x, y, a: deg * DEG }
}

function spawnChildren(sys: Sys, p: Part, env: Env, out: Part[]): void {
  const sp = sys.split as CSplit
  const cp = sys.child as Pop
  const es = mixSeed(p.es, 0xc41d)
  const end = newKS()
  stateAt(p.q, p.life, end)
  const cnt = Math.max(0, Math.min(400, Math.round(pickR(sp.count, rand(p.es, p.id, CH.SPLIT)))))
  const tauC = p.tau - p.life
  const tk = p.tkAbs + p.life
  for (let j = 0; j < cnt; j += 1) {
    const id = (Math.imul(p.id, 131) + j) | 0
    const a = (sp.angle + sp.spread * (0.5 - rand(es, id, CH.ANGLE))) * DEG
    const c = makePart(cp, p.e, es, id, j, tk, tauC, end.x, end.y, a, end.vx * sp.inherit, end.vy * sp.inherit, null, env, true)
    if (sp.fromParent) {
      c.color = cp.jitH || cp.jitL ? jitterColor(p.color, cp.jitH * (2 * rand(es, id, CH.HUE) - 1), cp.jitL * (2 * rand(es, id, CH.LIT) - 1)) : p.color
    }
    if (tauC < c.life) out.push(c)
  }
}

function simulate(sys: Sys, env: Env): Part[] {
  const recs: Rec[] = []
  for (const em of sys.emitters) enumerate(em, env.t, sys.lookback, recs, 20000)
  const parts: Part[] = []
  for (const rec of recs) {
    const em = rec.em
    const sp = spawnFrom(em, rec, env)
    const p = makePart(sys.pop, em.e, em.es, rec.id, rec.idx, rec.tkAbs, rec.tau, sp.x, sp.y, sp.a, 0, 0, rec.burst, env, false)
    if (sys.split && sys.child) {
      let fired = sys.split.trigger === 'death'
      if (sys.split.trigger === 'y<') {
        const yT = pickR(sys.split.y, rand(em.es, rec.id, CH.SPLITY)) * env.H
        const hit = firstTime(p.q, p.life, (s) => s.y <= yT)
        if (hit >= 0) {
          p.life = Math.max(1e-3, hit)
          fired = true
        }
      }
      if (rec.tau < p.life) parts.push(p)
      else if (fired && rec.tau < p.life + sys.childLife) spawnChildren(sys, p, env, parts)
    } else if (rec.tau < p.life) parts.push(p)
  }
  if (parts.length > sys.maxAlive) {
    parts.sort((a, b) => b.tkAbs - a.tkAbs || a.id - b.id)
    parts.length = sys.maxAlive
  }
  switch (sys.order) {
    case 'reverse':
      parts.sort((a, b) => b.tkAbs - a.tkAbs || b.id - a.id)
      break
    case 'size':
      parts.sort((a, b) => a.size - b.size || a.id - b.id)
      break
    case 'random':
      parts.sort((a, b) => rand(a.es, a.id, CH.ORDER) - rand(b.es, b.id, CH.ORDER) || a.id - b.id)
      break
    default:
      parts.sort((a, b) => a.tkAbs - b.tkAbs || a.id - b.id)
  }
  return parts
}

// ── 绘制项（每个粒子 → 0..n 个图元，全部带好最终仿射） ─────────────────

interface Item {
  kind: number
  shape: UShape | null
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
  color: string
  alpha: number
  lw: number
  glyph: string
  circle: number
  x2: number
  y2: number
}

const CIRCLE = ushape(CIRCLE_D)

function mk(kind: number, shape: UShape | null, a: number, b: number, c: number, d: number, e: number, f: number, color: string, alpha: number): Item {
  return { kind, shape, a, b, c, d, e, f, color, alpha, lw: 0, glyph: '', circle: 0, x2: 0, y2: 0 }
}

function eOf(k: number, tau: number): number {
  return Math.abs(k * tau) < 1e-4 ? tau - (k * tau * tau) / 2 : (1 - Math.exp(-k * tau)) / k
}

const shadeIdx = (m: number): number => Math.max(0, Math.min(7, Math.round(((m - 0.5) / 0.75) * 7)))

function strokeWidth(p: Part, size: number, u: number, tau: number, S: number, def: number): number {
  const pop = p.pop
  const base = pop.lineWidth > 0 ? pop.lineWidth * S : size * def
  return base * (pop.oWidth ? Math.max(0, pop.oWidth(u, tau)) : 1)
}

function partItems(p: Part, env: Env, out: Item[]): void {
  const pop = p.pop
  const tau = p.tau
  const u = clamp01(tau / p.life)
  const S = env.S
  const st = newKS()
  stateAt(p.q, tau, st)
  const size = p.size * (pop.oSize ? Math.max(0, pop.oSize(u, tau)) : 1)
  let alpha = p.alpha * (pop.oOpacity ? clamp01(pop.oOpacity(u, tau)) : 1)
  if (pop.flicker > 0) alpha *= 1 - pop.flicker + pop.flicker * rand(p.es, p.id, CH.FLICK ^ (env.frame << 5))
  if (pop.twinkle) {
    const w = pickR(pop.twinkle.speed, rand(p.es, p.id, CH.TWK))
    const x = 2 * rand(p.es, p.id, CH.TWK0) + w * tau
    alpha *= pop.twinkle.min + (1 - pop.twinkle.min) * (1 - Math.abs((x % 2) - 1))
  }
  if (alpha < 1 / 255) return
  const shape = p.shape
  const kind = shapeKind(shape)
  if (size < 0.25 && kind !== 4 && shape !== 'ring') return
  const speed = Math.hypot(st.vx, st.vy)
  let stretch = 1 + (pop.stretch * speed) / S
  if (pop.oStretch) stretch *= Math.max(0, pop.oStretch(u, tau))
  // 画面外剔除（留出尺寸 + 拖尾长度）
  const tail = pop.trail ? speed * pop.trail.n * pop.trail.dt * 1.5 : kind === 4 ? speed * pop.streakSec * 1.5 : 0
  const pad = size * 2 * Math.max(1, stretch, pop.halo) + tail + 2
  if (st.x < -pad || st.x > env.W + pad || st.y < -pad || st.y > env.H + pad) return
  const color = pop.oColor ? pop.oColor[Math.round(u * 32)] : p.color
  const tr = Math.min(tau, st.rest)
  let rot = p.rot0 + (pop.spinDrag ? p.spin * eOf(p.q.k, tr) : p.spin * tr)
  if (pop.oRot) rot += pop.oRot(u, tau) * DEG
  if (pop.wob && pop.wob.rock) rot += pop.wob.rock * Math.sin(p.q.wP + p.q.wW * tau)
  if (pop.align === 'velocity' && speed > 1e-6) rot = Math.atan2(st.vy, st.vx)
  if (pop.halo > 0) {
    const r = size * pop.halo
    out.push(mk(2, null, r, 0, 0, r, st.x, st.y, color, alpha * 0.6))
  }
  // 线性部分 (a,b,c,d) + 明暗
  const es = p.es
  const id = p.id
  const sgn = (ch: number): number => (rand(es, id, ch) < 0.5 ? -1 : 1)
  let a: number
  let b: number
  let c: number
  let d: number
  let col = color
  let ushp: UShape | null = null
  let cx = st.x
  let cy = st.y
  let circle = 0
  let rollIdx = -1
  if (pop.flutter === 'confetti3d' && kind === 0) {
    const ax = TAU * rand(es, id, CH.AX0) + pickR(pop.fly, rand(es, id, CH.WX)) * sgn(CH.SGX) * tr
    const ay = TAU * rand(es, id, CH.AY0) + pickR(pop.fly, rand(es, id, CH.WY)) * sgn(CH.SGY) * tr
    const az = TAU * rand(es, id, CH.AZ0) + 3 * rand(es, id, CH.WZ) * sgn(CH.SGZ) * tr + rot
    const cax = Math.cos(ax)
    const sax = Math.sin(ax)
    const cay = Math.cos(ay)
    const say = Math.sin(ay)
    const caz = Math.cos(az)
    const saz = Math.sin(az)
    a = caz * cay * size * stretch
    b = saz * cay * size * stretch
    c = (sax * say * caz - cax * saz) * size
    d = (sax * say * saz + cax * caz) * size
    const nz = cax * cay
    col = shadeLut(color, pop.backColor)[(nz < 0 ? 8 : 0) + shadeIdx(Math.min(1.25, 0.5 + Math.abs(nz)))]
  } else if (pop.flutter === 'confettiQuad' && kind === 0) {
    const W = size * 1.2
    const w = 10 * rand(es, id, CH.AX0) + Math.min(6.6, 3 + 6 * rand(es, id, CH.WX)) * tr
    if (shape === 'circle' || shape === 'dot') {
      const rx = 0.6 * W * Math.abs(Math.cos(w))
      const ry = 0.6 * W * Math.abs(Math.sin(w))
      const ph = (Math.PI / 10) * w
      a = rx * Math.cos(ph)
      b = rx * Math.sin(ph)
      c = -ry * Math.sin(ph)
      d = ry * Math.cos(ph)
      ushp = CIRCLE
    } else {
      const th = Math.PI / 4 + (Math.PI / 2) * rand(es, id, CH.AY0) + 6 * tr
      const rho = W * (0.2 + 0.1 * rand(es, id, CH.FLICK ^ (env.frame << 5)))
      a = W * Math.cos(w)
      b = rho * Math.sin(th)
      c = rho * Math.cos(th)
      d = W * Math.sin(w)
      cx = st.x - (a + c) / 2
      cy = st.y - (b + d) / 2
      ushp = QUAD01
    }
  } else if (pop.flutter === 'roll' && (kind === 0 || kind === 3)) {
    const phi = TAU * rand(es, id, CH.AX0) + pickR(pop.fly, rand(es, id, CH.WX)) * sgn(CH.SGX) * tr
    const sx = Math.cos(phi)
    const cr = Math.cos(rot)
    const sr = Math.sin(rot)
    a = cr * sx * size * stretch
    b = sr * sx * size * stretch
    c = -sr * size
    d = cr * size
    const back = shape === 'coin' ? color : pop.backColor
    rollIdx = shadeIdx(0.55 + 0.45 * Math.abs(sx))
    col = shadeLut(color, back)[(sx < 0 ? 8 : 0) + rollIdx]
  } else {
    const cr = Math.cos(rot)
    const sr = Math.sin(rot)
    a = cr * size * stretch
    b = sr * size * stretch
    c = -sr * size
    d = cr * size
    if ((shape === 'circle' || shape === 'dot') && stretch === 1) circle = size
  }
  const main: Item[] = []
  switch (shape) {
    case 'coin': {
      const rim = pop.backColor ?? derived(`rim|${color}`, () => lighten(color, -0.18))
      const rimCol = rollIdx >= 0 ? shadeLut(rim, rim)[rollIdx] : rim
      main.push(mk(0, CIRCLE, a, b, c, d, cx, cy, rimCol, alpha))
      main.push(mk(0, CIRCLE, a * 0.78, b * 0.78, c * 0.78, d * 0.78, cx, cy, col, alpha))
      break
    }
    case 'bubble': {
      main.push(mk(0, CIRCLE, a, b, c, d, cx, cy, col, alpha * 0.12))
      const ring = mk(1, CIRCLE, a * 0.92, b * 0.92, c * 0.92, d * 0.92, cx, cy, col, alpha)
      ring.lw = Math.max(0.75, size * 0.09)
      main.push(ring)
      main.push(mk(0, CIRCLE, a * 0.2, b * 0.2, c * 0.2, d * 0.2, cx - 0.38 * (a + c), cy - 0.38 * (b + d), '#ffffff', alpha * 0.85))
      break
    }
    case 'ring':
    case 'line':
    case 'snowflake': {
      const lw = strokeWidth(p, size, u, tau, S, shape === 'ring' ? 0.15 : shape === 'line' ? 0.25 : 0.14)
      if (lw < 0.05) break
      const it = mk(1, shape === 'ring' ? CIRCLE : unitShape(shape, pop.aspect, pop.points, pop.inner), a, b, c, d, cx, cy, col, alpha)
      it.lw = lw
      main.push(it)
      break
    }
    case 'glow':
      main.push(mk(2, null, a, b, c, d, cx, cy, col, alpha))
      break
    case 'emoji':
    case 'text': {
      const k = (2 * 1.1) / 64
      const it = mk(3, null, a * k, b * k, c * k, d * k, cx, cy, col, alpha)
      it.glyph = p.glyph
      main.push(it)
      break
    }
    case 'streak': {
      const t0 = newKS()
      stateAt(p.q, Math.max(0, tau - pop.streakSec), t0)
      const it = mk(4, null, 0, 0, 0, 0, st.x, st.y, col, alpha)
      it.x2 = t0.x
      it.y2 = t0.y
      it.lw = strokeWidth(p, size, u, tau, S, 0.5)
      main.push(it)
      break
    }
    default: {
      const it = mk(0, ushp ?? unitShape(shape, pop.aspect, pop.points, pop.inner), a, b, c, d, cx, cy, col, alpha)
      it.circle = ushp ? 0 : circle
      main.push(it)
    }
  }
  if (pop.trail) trailItems(p, st, size, color, alpha, main, env, out)
  for (const it of main) out.push(it)
}

/** 拖尾：line = 过去位置连成渐细渐隐的折线；ghosts = 过去位置的精灵副本（α·0.88^i） */
function trailItems(p: Part, st: KS, size: number, color: string, alpha: number, main: Item[], env: Env, out: Item[]): void {
  const tr = p.pop.trail as NonNullable<Pop['trail']>
  const s = newKS()
  let px = st.x
  let py = st.y
  const w0 = tr.width > 0 ? tr.width * env.S : size * 1.2
  for (let i = 1; i <= tr.n; i += 1) {
    const ti = p.tau - i * tr.dt
    if (ti < 0) break
    stateAt(p.q, ti, s)
    if (tr.mode === 'ghosts') {
      const k = Math.pow(0.88, i)
      for (const m of main) {
        const g = { ...m, e: m.e + (s.x - st.x), f: m.f + (s.y - st.y), x2: m.x2 + (s.x - st.x), y2: m.y2 + (s.y - st.y), alpha: m.alpha * k }
        out.push(g)
      }
    } else {
      const f = 1 - (i - 1) / tr.n
      const it = mk(4, null, 0, 0, 0, 0, px, py, color, alpha * f * f)
      it.x2 = s.x
      it.y2 = s.y
      it.lw = Math.max(0.3, w0 * Math.pow(f, tr.taper))
      out.push(it)
    }
    px = s.x
    py = s.y
  }
}

// ── 画 ─────────────────────────────────────────────────────────────

const GLYPH_FONT = '64px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji","PingFang SC","Microsoft YaHei",sans-serif'
const glowCache = new WeakMap<object, Map<string, CanvasGradient>>()

function glowGrad(ctx: Ctx2D, color: string): CanvasGradient {
  let m = glowCache.get(ctx)
  if (!m) {
    m = new Map()
    glowCache.set(ctx, m)
  }
  let g = m.get(color)
  if (!g) {
    g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    const c = parseColor(color) ?? { r: 1, g: 1, b: 1, a: 1 }
    // α = (1 − d)²
    for (const [at, k] of [[0, 1], [0.25, 0.5625], [0.5, 0.25], [0.75, 0.0625], [1, 0]]) g.addColorStop(at, toCss({ ...c, a: c.a * k }))
    if (m.size > 128) m.clear()
    m.set(color, g)
  }
  return g
}

/** 合批绘制：同 (类别, 形状, 颜色, α 档, 线宽档) 一条路径；发光 / 字形按粒子 setTransform */
function drawItems(ctx: Ctx2D, items: Item[], alpha0: number): void {
  const m = ctx.getTransform()
  const groups = new Map<string, Item[]>()
  for (const it of items) {
    const ab = Math.round(it.alpha * 32)
    if (ab <= 0) continue
    const key =
      it.kind === 2 || it.kind === 3
        ? `${it.kind}|${it.color}`
        : `${it.kind}|${it.shape ? it.shape.id : ''}|${it.color}|${ab}|${it.kind === 1 || it.kind === 4 ? Math.round(it.lw * 4) : 0}`
    const g = groups.get(key)
    if (g) g.push(it)
    else groups.set(key, [it])
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const list of groups.values()) {
    const it0 = list[0]
    const ga = (alpha0 * Math.round(it0.alpha * 32)) / 32
    if (it0.kind === 0) {
      ctx.globalAlpha = ga
      ctx.fillStyle = it0.color
      ctx.beginPath()
      for (const it of list) {
        if (it.circle > 0) {
          ctx.moveTo(it.e + it.circle, it.f)
          ctx.arc(it.e, it.f, it.circle, 0, TAU)
        } else if (it.shape) emitPath(ctx, it.shape, it.a, it.b, it.c, it.d, it.e, it.f)
      }
      ctx.fill()
    } else if (it0.kind === 1 || it0.kind === 4) {
      ctx.globalAlpha = ga
      ctx.strokeStyle = it0.color
      ctx.lineWidth = Math.max(0.25, Math.round(it0.lw * 4) / 4)
      ctx.beginPath()
      for (const it of list) {
        if (it.kind === 4) {
          ctx.moveTo(it.x2, it.y2)
          ctx.lineTo(it.e, it.f)
        } else if (it.shape) emitPath(ctx, it.shape, it.a, it.b, it.c, it.d, it.e, it.f)
      }
      ctx.stroke()
    } else if (it0.kind === 2) {
      ctx.fillStyle = glowGrad(ctx, it0.color)
      for (const it of list) {
        ctx.globalAlpha = alpha0 * it.alpha
        ctx.setTransform(
          m.a * it.a + m.c * it.b, m.b * it.a + m.d * it.b, m.a * it.c + m.c * it.d, m.b * it.c + m.d * it.d,
          m.a * it.e + m.c * it.f + m.e, m.b * it.e + m.d * it.f + m.f
        )
        ctx.fillRect(-1, -1, 2, 2)
      }
      ctx.setTransform(m)
    } else {
      ctx.font = GLYPH_FONT
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = it0.color
      for (const it of list) {
        ctx.globalAlpha = alpha0 * it.alpha
        ctx.setTransform(
          m.a * it.a + m.c * it.b, m.b * it.a + m.d * it.b, m.a * it.c + m.c * it.d, m.b * it.c + m.d * it.d,
          m.a * it.e + m.c * it.f + m.e, m.b * it.e + m.d * it.f + m.f
        )
        ctx.fillText(it.glyph, 0, 0)
      }
      ctx.setTransform(m)
    }
  }
}

/** 整层光晕：画到离屏面 → 1/4 分辨率模糊 → 放大叠回（screen / 层混合），再叠清晰层 */
function drawGlowed(ctx: Ctx2D, items: Item[], sys: Sys, env: Env): void {
  const s = renderToSurface(ctx, (c) => {
    c.globalCompositeOperation = sys.blend
    drawItems(c, items, 1)
  })
  try {
    const q = 4
    const gw = Math.max(1, Math.ceil(s.w / q))
    const gh = Math.max(1, Math.ceil(s.h / q))
    const g = acquireSurface(gw, gh)
    try {
      const m = ctx.getTransform()
      const dev = Math.hypot(m.a, m.b) || 1
      g.ctx.filter = `blur(${Math.max(0.5, (sys.glowR * env.S * dev) / q).toFixed(2)}px)`
      g.ctx.drawImage(s.canvas, 0, 0, s.w, s.h, 0, 0, gw, gh)
      g.ctx.filter = 'none'
      const passes = Math.max(1, Math.ceil(sys.glowK))
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha *= sys.opacity * Math.min(1, sys.glowK / passes)
      ctx.globalCompositeOperation = sys.blend === 'source-over' ? 'screen' : sys.blend
      for (let i = 0; i < passes; i += 1) ctx.drawImage(g.canvas, 0, 0, gw, gh, 0, 0, s.w, s.h)
      ctx.restore()
    } finally {
      releaseSurface(g)
    }
    compositeSurface(ctx, s, { alpha: sys.opacity, blend: sys.blend })
  } finally {
    releaseSurface(s)
  }
}

function envOf(env: MgEnv): Env {
  const W = Math.max(1, num(env.w, 1920))
  const H = Math.max(1, num(env.h, 1080))
  const clipSec = num(env.clipSec, 0) > 0 ? env.clipSec : 10
  const t = Number.isFinite(env.t) ? env.t : num(env.p, 0) * clipSec
  const fps = num(env.fps, 30) > 0 ? num(env.fps, 30) : 30
  return { W, H, S: num(env.S, 0) > 0 ? env.S : Math.min(W, H), t, fps, frame: Math.floor(t * fps + 1e-6), clipSec }
}

const seedFor = (spec: ParticleSpec, env: MgEnv): number => mixSeed(num(env.seed, 0) | 0, num(spec.seed, 0) | 0)

/**
 * 画一个粒子层。emitter 位置 = 画面比例，长度 ×S，时间 = env.t 秒（闭式，无状态）。
 * 在 ctx 当前变换下绘制（坐标 = 画面 px），ctx 状态画完原样恢复。
 */
export function drawParticleLayer(ctx: Ctx2D, spec: ParticleSpec, env: MgEnv): void {
  if (!spec || typeof spec !== 'object') return
  const E = envOf(env)
  const sys = compileSys(spec, seedFor(spec, env), E.clipSec)
  const parts = simulate(sys, E)
  if (!parts.length) return
  const items: Item[] = []
  for (const p of parts) partItems(p, E, items)
  if (!items.length) return
  ctx.save()
  try {
    if (sys.glowK > 0 && canUseSurfaces()) drawGlowed(ctx, items, sys, E)
    else {
      ctx.globalCompositeOperation = sys.blend
      drawItems(ctx, items, ctx.globalAlpha * sys.opacity)
    }
  } finally {
    ctx.restore()
  }
}

/** 此刻活着的粒子（纯计算，不画）：位置 px、尺寸 px、透明度、出生时刻…… 测试 / 调试用 */
export function particleSnapshot(spec: ParticleSpec, env: MgEnv): ParticleState[] {
  const E = envOf(env)
  const sys = compileSys(spec, seedFor(spec, env), E.clipSec)
  const st = newKS()
  return simulate(sys, E).map((p) => {
    stateAt(p.q, p.tau, st)
    const u = clamp01(p.tau / p.life)
    return {
      e: p.e,
      id: p.id,
      x: st.x,
      y: st.y,
      size: p.size * (p.pop.oSize ? p.pop.oSize(u, p.tau) : 1),
      alpha: p.alpha * (p.pop.oOpacity ? clamp01(p.pop.oOpacity(u, p.tau)) : 1),
      born: p.tkAbs,
      age: p.tau,
      life: p.life,
      color: p.pop.oColor ? p.pop.oColor[Math.round(u * 32)] : p.color,
      shape: p.shape,
      child: p.child
    }
  })
}

// ── 预设表（单位：位置画面比例、长度 ×S、速度 S/s、加速度 S/s²、时间 s、角度度，90 = 向上） ──

const CONFETTI_SPAWN: SpawnSpec = { baseSpeed: 2.63, speed: [0.5, 1.5], life: [3, 3.4], size: [0.008, 0.012], colors: 'confetti', colorMode: 'cycle' }
const CONFETTI_PHYS: PhysicsSpec = { drag: 6.32, wind: [0, 0.167] }
const CONFETTI_RENDER: RenderSpec = { shapes: ['chip', 'circle'], flutter: 'confetti3d', aspect: 0.6 }

function burstFireworksBursts(): BurstSpec[] {
  const out: BurstSpec[] = []
  for (let i = 0; i < 12; i += 1) {
    const s = i * 0.25
    const count = Math.round(50 * (1 - s / 3))
    out.push({ s, count, x: [0.1, 0.3], y: [-0.2, 0.8] }, { s, count, x: [0.7, 0.9], y: [-0.2, 0.8] })
  }
  return out
}

const HOLD_FADE = { keys: [{ t: 0, v: 1 }, { t: 0.8, v: 1 }, { t: 1, v: 0 }] }

type Kind = { label: string; doc: string; spec: ParticleSpec; alias?: string }

/** 粒子预设表：label 中文名，doc 给 AI 看，spec = 默认值（图层里写的字段会覆盖它） */
export const PARTICLE_KINDS: Record<string, Kind> = {
  confettiBurst: {
    label: '彩带礼花',
    doc: 'One-shot paper confetti cannon (canvas-confetti) at emitter x/y; tumbling 3D chips, 3.3 s. Put bursts[0].s on the celebrated word.',
    spec: {
      emitter: { shape: 'point', x: 0.5, y: 0.6, angle: 90, spread: 70, bursts: [{ s: 0, count: 80 }] },
      spawn: CONFETTI_SPAWN, physics: CONFETTI_PHYS, render: CONFETTI_RENDER, over: { opacity: 'fadeOut' }
    }
  },
  confettiRealistic: {
    label: '真实礼花',
    doc: 'Five layered confetti bursts (tight fast core + wide slow fringe) — the most natural celebration.',
    spec: {
      emitter: {
        shape: 'point', x: 0.5, y: 0.7, angle: 90, spread: 60,
        bursts: [
          { s: 0, count: 50, spread: 26, speed: 1.217 },
          { s: 0, count: 40, spread: 60 },
          { s: 0, count: 70, spread: 100, drag: 5.66, scale: 0.8 },
          { s: 0, count: 20, spread: 120, speed: 0.555, drag: 5.0, scale: 1.2 },
          { s: 0, count: 20, spread: 120 }
        ]
      },
      spawn: CONFETTI_SPAWN, physics: CONFETTI_PHYS, render: CONFETTI_RENDER, over: { opacity: 'fadeOut' }
    }
  },
  confettiCannons: {
    label: '双侧礼炮',
    doc: 'Two side cannons stream confetti for 3 s (school-pride); set spawn.colors to team colours.',
    spec: {
      emitters: [
        { shape: 'point', x: 0, y: 0.65, angle: 60, spread: 55, rate: 120, duration: 3 },
        { shape: 'point', x: 1, y: 0.65, angle: 120, spread: 55, rate: 120, duration: 3 }
      ],
      spawn: { ...CONFETTI_SPAWN, colors: 'team', colorMode: 'random' }, physics: CONFETTI_PHYS, render: CONFETTI_RENDER, over: { opacity: 'fadeOut' }
    }
  },
  confettiRain: {
    label: '彩带雨',
    doc: 'Ambient confetti falling from the top with leaf sway; already full at frame 0 (prewarm).',
    spec: {
      emitter: { shape: 'line', x1: -0.05, y1: -0.05, x2: 1.05, y2: -0.05, angle: 270, spread: 20, rate: 30, prewarm: true },
      spawn: { speed: [0.08, 0.12], life: [8, 8], size: [0.009, 0.013], colors: 'confetti', colorMode: 'random' },
      physics: { drag: 2, terminal: [0.22, 0.32], wobble: { mode: 'leaf', amp: 0.03, freq: [0.13, 0.4] } },
      render: { shapes: ['chip'], flutter: 'confetti3d', flutterSpeed: [2, 4], aspect: 0.6 }
    }
  },
  fireworks: {
    label: '烟花',
    doc: 'Rockets rise from the bottom and split into glowing spark rings with trails (lighter blend; best on dark video).',
    spec: {
      emitter: { shape: 'line', x1: 0.15, y1: 1.02, x2: 0.85, y2: 1.02, angle: 90, spread: 10, rate: 1.4, jitter: 0.8 },
      spawn: { speed: [0.3, 0.5], life: [4, 4], size: [0.004, 0.006], colors: 'fireworks', colorMode: 'random' },
      physics: { gravity: -0.83 },
      render: { shapes: ['spark'], align: 'velocity', aspect: 0.3, stretch: 0.5, trail: { frames: 6, width: 0.003 }, blend: 'lighter', glow: 0.6 },
      split: {
        on: 'y<', y: [0.15, 0.35], count: [60, 90], colorFrom: 'parent',
        spawn: { speed: [0.5, 1.2], life: [1, 2], size: [0.0025, 0.0045], colorJitter: { h: 10, l: 0.12 } },
        physics: { drag: 3, gravity: 0.28 },
        render: { shapes: ['circle'], trail: { frames: 8, width: 0.003 } },
        over: { opacity: 'fadeOut' }
      }
    }
  },
  burstFireworks: {
    label: '连环礼花',
    doc: 'Confetti fireworks: every 0.25 s two random bursts on the left/right thirds for 3 s, fading in number.',
    spec: {
      emitter: { shape: 'point', spread: 360, bursts: burstFireworksBursts() },
      spawn: { ...CONFETTI_SPAWN, baseSpeed: 1.76, life: [1, 1] }, physics: CONFETTI_PHYS, render: CONFETTI_RENDER, over: { opacity: 'fadeOut' }
    }
  },
  starsPop: {
    label: '星星迸发',
    doc: 'Three quick gold star bursts (0 / 0.1 / 0.2 s) with dots; short 0.8 s pop for a highlight moment.',
    spec: {
      emitter: {
        shape: 'point', x: 0.5, y: 0.5, spread: 360,
        bursts: [0, 0.1, 0.2].flatMap((s) => [{ s, count: 40, scale: 1.2, shapes: ['star'] }, { s, count: 10, scale: 0.75, shapes: ['circle'] }])
      },
      spawn: { baseSpeed: 1.72, speed: [0.5, 1.5], life: [0.83, 0.83], size: [0.011, 0.011], colors: 'gold', colorMode: 'random' },
      physics: { drag: 3.71 },
      render: { shapes: ['star'], points: 5, inner: 0.5 },
      over: { opacity: 'fadeOut' }
    }
  },
  sparkles: {
    label: '星光闪烁',
    doc: 'A handful of 4-point sparkles grow, spin and vanish around a spot (party-js sparkles). Good on buttons / product shots.',
    spec: {
      emitter: { shape: 'circle', x: 0.5, y: 0.5, r: 0.12, fill: true, spread: 360, bursts: [{ s: 0, count: [10, 20], jitter: 0.3 }] },
      spawn: { speed: [0.09, 0.19], life: [1, 2], size: [0.011, 0.025], spin: [200, 200], colors: 'sparkle', colorMode: 'random' },
      render: { shapes: ['star'], points: 4, inner: 0.35, glow: 0.5 },
      over: { size: 'sparkle', opacity: 'sparkle' }
    }
  },
  twinkleStars: {
    label: '闪烁星空',
    doc: 'Ambient tiny stars scattered over the frame, twinkling; prewarmed. Night / dreamy scenes.',
    spec: {
      emitter: { shape: 'rect', x: 0.5, y: 0.5, w: 1, h: 1, spread: 360, rate: 16, prewarm: true },
      spawn: { speed: [0, 0.003], life: [6, 6], size: [0.0015, 0.004], colors: ['#ffffff', '#fff6d5', '#d6e6ff'], colorMode: 'random' },
      render: { shapes: ['circle', 'star'], points: 4, inner: 0.3, twinkle: { speed: [0.3, 1.2], min: 0.1 }, flicker: 0.02, glow: 0.6 },
      over: { opacity: 'fadeInOut' }
    }
  },
  snow: {
    label: '雪花飘落',
    doc: 'Soft snow: dots of mixed size fall at size-dependent speed with gentle sway; prewarmed ambient.',
    spec: {
      emitter: { shape: 'line', x1: -0.05, y1: -0.03, x2: 1.05, y2: -0.03, angle: 270, spread: 20, rate: 20, prewarm: true },
      spawn: { speed: [0.02, 0.05], life: [16, 16], size: [0.0015, 0.009], opacity: [0.35, 0.9], colors: 'snow', colorMode: 'random' },
      physics: { drag: 1, terminal: [0.06, 0.14], terminalBySize: true, wobble: { mode: 'leaf', amp: 0.02, freq: [0.08, 0.2] } },
      render: { shapes: ['circle'] }
    }
  },
  rain: {
    label: '雨丝',
    doc: 'Diagonal rain streaks (thin light-blue lines), prewarmed ambient; lower opacity for subtle weather.',
    spec: {
      emitter: { shape: 'line', x1: -0.1, y1: -0.05, x2: 1.1, y2: -0.05, angle: 262.5, spread: 5, rate: 150, prewarm: true },
      spawn: { speed: [1.4, 2.0], life: [1.4, 1.4], size: [0.01, 0.01], opacity: [0.25, 0.5], colors: ['#aac8ff'] },
      render: { shapes: ['streak'], lineWidth: 0.0015, streakSec: 0.025 }
    }
  },
  embers: {
    label: '火星飞舞',
    doc: 'Glowing embers rise from the bottom with curl-noise swirl, heat colours and flicker (lighter blend).',
    spec: {
      emitter: { shape: 'rect', x: 0.5, y: 1.02, w: 1, h: 0.04, angle: 90, spread: 30, rate: 30, prewarm: true },
      spawn: { speed: [0.1, 0.25], life: [3, 6], size: [0.002, 0.005], opacity: [0.5, 1], colors: 'fire', colorMode: 'random' },
      physics: { gravity: -0.05, turbulence: { amp: 0.05, scale: 0.25, flow: 0.3 } },
      render: { shapes: ['circle'], blend: 'lighter', flicker: 0.35, glow: 0.8 },
      over: { opacity: 'fadeInOut', color: 'heat' }
    }
  },
  bubbles: {
    label: '气泡上升',
    doc: 'Transparent bubbles rise from the bottom with sine sway (ring + faint fill + highlight).',
    spec: {
      emitter: { shape: 'line', x1: 0.05, y1: 1.03, x2: 0.95, y2: 1.03, angle: 90, spread: 30, rate: 5, prewarm: true },
      spawn: { speed: [0.3, 0.45], life: [5, 7], size: [0.008, 0.02], opacity: [0.5, 0.8], colors: ['#bae6fd', '#e0f2fe', '#f0abfc'], colorMode: 'random' },
      physics: { drag: 0.5, gravity: -0.1, wobble: { mode: 'sine', amp: 0.02, freq: [0.25, 0.4] } },
      render: { shapes: ['bubble'] }
    }
  },
  heartsFloat: {
    label: '爱心飘升',
    doc: 'Live-stream "likes": hearts pop in at the lower right and float up with sway and rock.',
    spec: {
      emitter: { shape: 'point', x: 0.85, y: 0.85, angle: 95, spread: 20, rate: 4 },
      spawn: { speed: [0.25, 0.4], life: [2.5, 3.5], size: [0.02, 0.035], rotation: [-10, 10], colors: 'hearts', colorMode: 'random' },
      physics: { drag: 1.5, gravity: -0.35, wobble: { mode: 'sine', amp: 0.03, freq: [0.32, 0.48], rock: 15 } },
      render: { shapes: ['heart'] },
      over: { size: 'popIn', opacity: 'fadeInOut' }
    }
  },
  coins: {
    label: '金币迸发',
    doc: 'Gold coins burst up, flip (roll) and bounce on a floor line at y 0.92. Money / reward moments.',
    spec: {
      emitter: { shape: 'point', x: 0.5, y: 0.7, angle: 90, spread: 70, bursts: [{ s: 0, count: 30 }] },
      spawn: { speed: [1.2, 2.0], life: [3, 3.5], size: [0.022, 0.03], rotation: [-20, 20], colors: 'coin', colorMode: 'random', backColor: '#B8860B' },
      physics: { drag: 0.5, gravity: 3.0, floor: { y: 0.92, restitution: [0.35, 0.5], friction: 0.8 } },
      render: { shapes: ['coin'], flutter: 'roll', flutterSpeed: [8, 14] },
      over: { opacity: HOLD_FADE }
    }
  },
  petals: {
    label: '花瓣飘落',
    doc: 'Pink petals drift down tumbling in 3D with falling-leaf sway; prewarmed ambient (romance, spring).',
    spec: {
      emitter: { shape: 'line', x1: -0.05, y1: -0.05, x2: 1.05, y2: -0.05, angle: 270, spread: 30, rate: 6, prewarm: true },
      spawn: { speed: [0.02, 0.06], life: [14, 14], size: [0.012, 0.02], colors: 'petals', colorMode: 'random' },
      physics: { drag: 1, terminal: [0.1, 0.18], wobble: { mode: 'leaf', amp: 0.05, freq: [0.16, 0.4] } },
      render: { shapes: ['petal'], flutter: 'confetti3d', flutterSpeed: [1.5, 3] }
    }
  },
  glitter: {
    label: '亮片撒落',
    doc: 'Tiny shimmering gold/silver flakes burst and drift (per-frame shimmer, lighter blend).',
    spec: {
      emitter: { shape: 'point', x: 0.5, y: 0.6, angle: 90, spread: 80, bursts: [{ s: 0, count: 150 }] },
      spawn: { baseSpeed: 1.58, speed: [0.5, 1.5], life: [2.5, 3.2], size: [0.003, 0.006], colors: 'glitter', colorMode: 'random' },
      physics: { drag: 6.32, wind: [0, 0.14] },
      render: { shapes: ['square', 'diamond'], flicker: 0.6, blend: 'lighter' },
      over: { opacity: 'fadeOut' }
    }
  },
  magicDust: {
    label: '魔法星尘',
    doc: 'A moving emitter (figure-8 orbit) leaves a twinkling glowing dust trail. Set emitter.orbit or x/y keys.',
    spec: {
      emitter: { shape: 'point', x: 0.5, y: 0.5, orbit: { rx: 0.28, ry: 0.14, period: 4 }, spread: 360, rate: 60 },
      spawn: { speed: [0.02, 0.06], life: [0.6, 1.2], size: [0.004, 0.012], colors: 'magic', colorMode: 'random' },
      physics: { gravity: -0.02, turbulence: { amp: 0.02, scale: 0.2, flow: 0.4 } },
      render: { shapes: ['star', 'circle'], points: 4, inner: 0.3, halo: 2.5, twinkle: { speed: [1, 3], min: 0.3 }, blend: 'lighter', glow: 0.6 },
      over: { size: 'sparkle', opacity: 'sparkle' }
    }
  },
  smokePuff: {
    label: '烟团',
    doc: 'Soft grey smoke puff that expands and fades (landing / poof / disappear).',
    spec: {
      emitter: { shape: 'point', x: 0.5, y: 0.6, spread: 360, bursts: [{ s: 0, count: 16 }] },
      spawn: { speed: [0.1, 0.3], life: [1.2, 1.8], size: [0.05, 0.09], colors: ['#dddddd'] },
      physics: { drag: 3, gravity: -0.03 },
      render: { shapes: ['glow'] },
      over: { size: 'smokeGrow', opacity: { keys: [{ t: 0, v: 0 }, { t: 0.1, v: 0.6 }, { t: 1, v: 0 }] }, color: ['#dddddd', '#999999'] }
    }
  },
  shockwave: {
    label: '冲击波',
    doc: 'Up to three expanding rings (radius 0.35 S in 0.6 s) — impact / slam / reveal accent.',
    spec: {
      emitter: { shape: 'point', x: 0.5, y: 0.5, bursts: [{ s: 0, count: 3, stagger: 0.08 }] },
      spawn: { speed: 0, life: 0.6, size: 0.35, rotation: 0, colors: ['#ffffff'] },
      render: { shapes: ['ring'], lineWidth: 0.02, glow: 0.5 },
      over: { size: 'expand', width: 'fadeOut', opacity: 'decay' }
    }
  },
  speedLines: {
    label: '速度线',
    doc: 'Radial manga speed lines rushing outward from a centre ring (focus / shock / zoom moments).',
    spec: {
      emitter: { shape: 'circle', x: 0.5, y: 0.5, r: 0.25, fill: false, dir: 'radial', rate: 130, prewarm: true },
      spawn: { speed: [1.0, 1.6], life: [0.5, 0.9], size: [0.04, 0.125], colors: ['#ffffff'] },
      render: { shapes: ['spark'], align: 'velocity', aspect: 0.025 },
      over: { opacity: 'fadeInOut' }
    }
  },
  hyperspace: {
    label: '穿越星流',
    doc: 'Warp-speed streaks accelerate out of the centre (negative drag = acceleration). Sci-fi / time-skip.',
    spec: {
      emitter: { shape: 'rect', x: 0.5, y: 0.5, w: 0.12, h: 0.12, dir: 'radial', rate: 100, prewarm: true },
      spawn: { speed: [0.2, 0.35], life: [3, 3], size: [0.003, 0.003], colors: ['#ffffff', '#cfe3ff', '#9ec1ff'], colorMode: 'random' },
      physics: { drag: -1.2 },
      render: { shapes: ['streak'], lineWidth: 0.003, streakSec: 0.25 },
      over: { opacity: { keys: [{ t: 0, v: 0 }, { t: 0.2, v: 1 }, { t: 1, v: 1 }] } }
    }
  },
  dotBurst: {
    label: '放射爆点',
    doc: 'Small ring of 16 dots shooting out and shrinking in 0.45 s — put behind a landing word.',
    spec: {
      emitter: { shape: 'point', x: 0.5, y: 0.5, even: true, spread: 20, bursts: [{ s: 0, count: 16 }] },
      spawn: { speed: [0.8, 0.8], life: [0.45, 0.45], size: [0.008, 0.008], colors: ['#ffd166', '#ff4d6d', '#ffffff'] },
      physics: { drag: 9 },
      render: { shapes: ['circle'] },
      over: { size: 'shrink' }
    }
  },
  emojiBurst: {
    label: '表情迸发',
    doc: 'Emoji (spawn.glyphs) pop out radially with confetti dots; 1 s. e.g. glyphs ["😂","👍"].',
    spec: {
      emitter: { shape: 'point', x: 0.5, y: 0.5, spread: 360, bursts: [{ s: 0, count: 30, shapes: ['emoji'] }, { s: 0, count: 15, shapes: ['circle'], scale: 0.2 }] },
      spawn: { baseSpeed: 1.13, speed: [0.5, 1.5], life: [1, 1.2], size: [0.03, 0.045], rotation: [-15, 15], glyphs: ['🎉', '✨', '💖', '🔥', '👍', '😍'], colors: 'confetti', colorMode: 'random' },
      physics: { drag: 2.45 },
      render: { shapes: ['emoji'] },
      over: { size: 'popIn', opacity: HOLD_FADE }
    }
  },
  fountain: {
    label: '喷泉',
    doc: 'Continuous fountain of balls arcing up and bouncing on the floor (ghost trails).',
    spec: {
      emitter: { shape: 'point', x: 0.5, y: 0.95, angle: 90, spread: 25, rate: 30 },
      spawn: { speed: [1.4, 1.9], life: [2.2, 2.6], size: [0.008, 0.016], opacity: [0.6, 0.9], colors: ['#4cc9f0', '#80ffdb', '#ffffff'], colorMode: 'random' },
      physics: { gravity: 2.2, floor: { y: 0.95, restitution: [0.3, 0.45], friction: 0.8 } },
      render: { shapes: ['circle'], trail: { frames: 3, mode: 'ghosts' } },
      over: { opacity: HOLD_FADE }
    }
  },
  meteorShower: {
    label: '流星雨',
    doc: 'Occasional glowing meteors with long tapered tails streak down-left from the top (lighter blend).',
    spec: {
      emitter: { shape: 'line', x1: 0.2, y1: -0.05, x2: 1.1, y2: -0.05, angle: 215, spread: 6, rate: 1.5, prewarm: true },
      spawn: { speed: [1.6, 2.4], life: [1.6, 1.6], size: [0.006, 0.009], colors: ['#ffffff', '#a5f3fc', '#fde68a'], colorMode: 'random' },
      render: { shapes: ['spark'], align: 'velocity', aspect: 0.25, trail: { frames: 12, width: 0.004, taper: 1.5 }, blend: 'lighter', glow: 0.6 }
    }
  }
}

/** 旧 fxParticles.ts 14 个预设名 → 新表（旧 rain 是「流星雨」，新 rain 是雨丝，所以旧 rain → meteorShower） */
export const LEGACY_PARTICLE_PRESETS: Record<string, string> = {
  confetti: 'confettiBurst',
  burst: 'dotBurst',
  sparkle: 'sparkles',
  firework: 'fireworks',
  hearts: 'heartsFloat',
  stars: 'starsPop',
  snow: 'snow',
  bubbles: 'bubbles',
  embers: 'embers',
  ring: 'shockwave',
  rain: 'meteorShower',
  coins: 'coins',
  petals: 'petals',
  glitter: 'glitter'
}

/** 预设别名（解析先于校验）：不与新名字冲突的旧名 + 常见同义词 */
export const PARTICLE_ALIASES: Record<string, string> = {
  confetti: 'confettiBurst',
  burst: 'dotBurst',
  sparkle: 'sparkles',
  firework: 'fireworks',
  hearts: 'heartsFloat',
  stars: 'starsPop',
  ring: 'shockwave',
  meteors: 'meteorShower',
  smoke: 'smokePuff',
  emoji: 'emojiBurst'
}

// 别名也挂进 PARTICLE_KINDS（带 alias 字段，列目录给 AI 时可过滤掉）
for (const [alias, target] of Object.entries(PARTICLE_ALIASES)) {
  const k = PARTICLE_KINDS[target]
  if (k && !PARTICLE_KINDS[alias]) PARTICLE_KINDS[alias] = { label: k.label, doc: `旧名 / 别名，等同 ${target}`, spec: k.spec, alias: target }
}

// ── 校验（中文消息，AI 可照着改） ────────────────────────────────────

function editDist(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const row = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i += 1) {
    let prev = row[0]
    row[0] = i
    for (let j = 1; j <= n; j += 1) {
      const tmp = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1].toLowerCase() === b[j - 1].toLowerCase() ? 0 : 1))
      prev = tmp
    }
  }
  return row[n]
}

function nearest(name: string, names: string[], k = 3): string {
  return names
    .map((n) => ({ n, d: editDist(name, n) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, k)
    .map((x) => x.n)
    .join('、')
}

const isRange = (v: unknown): boolean =>
  (typeof v === 'number' && Number.isFinite(v)) ||
  (Array.isArray(v) && (v.length === 2 || (v.length === 3 && v[2] === 'log')) && Number.isFinite(v[0]) && Number.isFinite(v[1]))

function checkRanges(o: Record<string, unknown>, keys: string[], at: string, out: string[]): void {
  for (const k of keys) if (o[k] !== undefined && !isRange(o[k])) out.push(`${at}.${k} 要是数字或 [最小, 最大]，收到 ${JSON.stringify(o[k])}`)
}

function checkOneOf(v: unknown, allowed: readonly string[], at: string, out: string[]): void {
  if (v !== undefined && (typeof v !== 'string' || !allowed.includes(v))) out.push(`${at} 只能是 ${allowed.join(' / ')}，收到 ${JSON.stringify(v)}`)
}

function checkCurves(ov: unknown, at: string, out: string[]): void {
  if (ov === undefined || ov === null) return
  if (!isObj(ov)) {
    out.push(`${at} 要是对象 {size, opacity, color, rotation, stretch, width}`)
    return
  }
  for (const [k, v] of Object.entries(ov)) {
    if (!['size', 'opacity', 'color', 'rotation', 'stretch', 'width'].includes(k)) {
      out.push(`${at}.${k} 不认识，可用：size / opacity / color / rotation / stretch / width`)
      continue
    }
    if (k === 'color') {
      if (compileColorCurve(v) === null) out.push(`${at}.color 要是 'heat'、颜色数组或 {keys:[{t, v:'#色'}]}`)
    } else if (compileCurve(v, k) === null) {
      out.push(
        typeof v === 'string'
          ? `${at}.${k} 不认识曲线名 "${v}"，可用：${Object.keys(PARTICLE_CURVES).filter((n) => n !== 'heat').join('、')}（最接近：${nearest(v, Object.keys(PARTICLE_CURVES))}）`
          : `${at}.${k} 要是数字 / 曲线名 / 数字数组 / {keys:[{t, v, ease}]}`
      )
    }
  }
}

function checkPop(sp: unknown, ph: unknown, rd: unknown, at: string, out: string[]): void {
  if (isObj(sp)) {
    checkRanges(sp, ['speed', 'life', 'size', 'rotation', 'spin', 'opacity'], `${at}spawn`, out)
    const life = toR(sp.life, 1)
    if (rMax(life) > 60) out.push(`${at}spawn.life 最长 60 秒`)
    if (sp.colors !== undefined) {
      const cols = typeof sp.colors === 'string' ? [sp.colors] : Array.isArray(sp.colors) ? sp.colors : null
      if (!cols) out.push(`${at}spawn.colors 要是色板名或颜色数组`)
      else
        for (const c of cols) {
          if (typeof c !== 'string' || (!parseColor(c) && !PARTICLE_PALETTES[c] && !PALETTES[c])) {
            out.push(`${at}spawn.colors 里 ${JSON.stringify(c)} 不是颜色或色板名（色板：${Object.keys(PARTICLE_PALETTES).join('、')}）`)
          }
        }
    }
    checkOneOf(sp.colorMode, ['cycle', 'random', 'hueStep', 'gradient'], `${at}spawn.colorMode`, out)
  }
  if (isObj(ph)) {
    for (const k of ['drag']) if (ph[k] !== undefined && !Number.isFinite(ph[k])) out.push(`${at}physics.${k} 要是数字（1/秒）`)
    if (ph.gravity !== undefined && !Number.isFinite(ph.gravity) && !(Array.isArray(ph.gravity) && ph.gravity.length === 2)) {
      out.push(`${at}physics.gravity 要是数字（S/s²，+ 向下）或 [gx, gy]`)
    }
    if (ph.wind !== undefined && !(Array.isArray(ph.wind) && ph.wind.length === 2)) out.push(`${at}physics.wind 要是 [x, y]（S/s）`)
    if (isObj(ph.wobble)) checkOneOf(ph.wobble.mode, ['leaf', 'sine'], `${at}physics.wobble.mode`, out)
    if (isObj(ph.floor)) checkOneOf(ph.floor.mode, ['bounce', 'stick', 'die'], `${at}physics.floor.mode`, out)
  }
  if (isObj(rd)) {
    for (const s of listOf(rd.shapes)) {
      if (!(s in PARTICLE_SHAPES)) out.push(`${at}render.shapes 里 "${s}" 不认识，可用：${Object.keys(PARTICLE_SHAPES).join('、')}（最接近：${nearest(s, Object.keys(PARTICLE_SHAPES))}）`)
    }
    checkOneOf(rd.flutter, ['confetti3d', 'confettiQuad', 'roll', 'none'], `${at}render.flutter`, out)
    checkOneOf(rd.align, ['spin', 'velocity'], `${at}render.align`, out)
    checkOneOf(rd.order, ['spawn', 'reverse', 'size', 'random'], `${at}render.order`, out)
    if (rd.blend !== undefined && (typeof rd.blend !== 'string' || !BLENDS.has(rd.blend))) out.push(`${at}render.blend 不认识 ${JSON.stringify(rd.blend)}（常用：source-over / lighter / screen）`)
    if (isObj(rd.trail)) {
      if (num(rd.trail.frames, 8) > 30) out.push(`${at}render.trail.frames 最多 30（收到 ${String(rd.trail.frames)}）`)
      checkOneOf(rd.trail.mode, ['line', 'ghosts'], `${at}render.trail.mode`, out)
    }
  }
}

/** 校验粒子层 spec（别名先解析）；返回中文问题列表，空数组 = 没问题 */
export function particleIssues(spec: unknown): string[] {
  const out: string[] = []
  if (!isObj(spec)) return ['particles 需要一个对象：{ preset, seed, emitter, spawn, physics, render, over }']
  const pre = spec.preset
  const names = Object.keys(PARTICLE_KINDS).filter((k) => !PARTICLE_KINDS[k].alias)
  if (pre !== undefined && (typeof pre !== 'string' || !PARTICLE_KINDS[PARTICLE_ALIASES[pre] ?? pre])) {
    out.push(`未知粒子预设 ${JSON.stringify(pre)}。可用：${names.join('、')}${typeof pre === 'string' ? `（最接近：${nearest(pre, names)}）` : ''}`)
  }
  for (const s of SECTIONS) {
    const v = spec[s]
    if (v !== undefined && v !== null && !isObj(v)) out.push(`${s} 要是对象`)
  }
  const r = resolveParticleSpec(spec as ParticleSpec)
  const ems = Array.isArray(r.emitters) && r.emitters.length ? r.emitters : [r.emitter ?? {}]
  if (Array.isArray(r.emitters) && r.emitters.length > 8) out.push('emitters 最多 8 个')
  ems.forEach((em, i) => {
    const at = ems.length > 1 ? `emitters[${i}]` : 'emitter'
    if (!isObj(em)) return
    checkOneOf(em.shape, ['point', 'line', 'circle', 'ring', 'rect'], `${at}.shape`, out)
    checkOneOf(em.dir, ['fixed', 'normal', 'radial', 'target'], `${at}.dir`, out)
    if (typeof em.rate === 'number' && em.rate > 600) out.push(`${at}.rate 最大 600 个/秒（收到 ${em.rate}）`)
    if (em.rate !== undefined && typeof em.rate !== 'number' && !(isObj(em.rate) && Array.isArray(em.rate.keys))) {
      out.push(`${at}.rate 要是数字（个/秒）或 {keys:[{s, v}]}`)
    }
    if (em.bursts !== undefined) {
      if (!Array.isArray(em.bursts)) out.push(`${at}.bursts 要是数组 [{s, count}]`)
      else {
        if (em.bursts.length > 32) out.push(`${at}.bursts 最多 32 个（收到 ${em.bursts.length}）`)
        em.bursts.forEach((b, j) => {
          if (!isObj(b)) out.push(`${at}.bursts[${j}] 要是对象 {s, count}`)
          else if (b.count !== undefined && (!isRange(b.count) || rMax(toR(b.count, 0)) > 2000)) out.push(`${at}.bursts[${j}].count 要是 ≤ 2000 的数字或 [min,max]`)
        })
      }
    }
    if (em.maxAlive !== undefined && (!Number.isFinite(em.maxAlive) || (em.maxAlive as number) > 2000)) out.push(`${at}.maxAlive 最大 2000`)
    for (const k of ['x', 'y']) {
      const v = em[k]
      if (v !== undefined && typeof v !== 'number' && !(isObj(v) && Array.isArray(v.keys))) out.push(`${at}.${k} 要是画面比例数字或 {keys:[{s, v}]}`)
    }
  })
  checkPop(r.spawn, r.physics, r.render, '', out)
  checkCurves(r.over, 'over', out)
  if (isObj(r.split)) {
    const sp = r.split as Record<string, unknown>
    checkOneOf(sp.on, ['death', 'y<'], 'split.on', out)
    checkPop(sp.spawn, sp.physics, sp.render, 'split.', out)
    checkCurves(sp.over, 'split.over', out)
  }
  return out
}
