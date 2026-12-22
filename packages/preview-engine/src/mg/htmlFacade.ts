/**
 * MGCore：给 HTML MG 场景用的入口（scripts/build-mg-core.mjs 以本文件为入口打包成
 * apps/desktop/resources/mg/kit/core.js，全局名 MGCore，同时挂到 window.MGKit.core）。
 *
 * - `export * from './index'`：23 个命名空间原样导出（MGCore.noise / MGCore.path / MGCore.text …）。
 * - 再加一层场景作者用的便捷函数：尺寸 / 时间 / 种子 / 时长不写就取运行时的 MG.config / MG.time。
 * - spring / ease / random 和同名命名空间重名：这里导出「可调用的命名空间」（函数本身 + 模块全部导出挂在上面），
 *   MGCore.spring({ t }) 是便捷函数，MGCore.spring.springState 仍是模块原函数（本地导出优先于 export *）。
 * - interpolate / spring 的调用方式参照 Remotion，实现全部用我们自己的 track / spring / ease 模块（没有搬 Remotion 代码）。
 * - 加载时不碰 window / document / MG（主进程可以在没有 DOM 的沙箱里执行这份包），只在调用时才用。
 * - 参数写错不抛错：经 MG.warn 报一次中文提醒（write / preview 的返回里能看到），画面按默认值继续画。
 */

import type { MgEnv } from './types'
import * as springNs from './spring'
import * as easeNs from './ease'
import * as randomNs from './random'
import { simplex2, simplex3, wiggle as noiseWiggle } from './noise'
import { mixColor as mixColorRaw, parseColor, rgbaToOklab, oklabToRgba, toCss, type ColorSpace } from './color'
import { interpolate as interpolateRaw, type InterpExtrap } from './track'
import { paintBackground as paintBackgroundRaw, backgroundIssues } from './backgrounds'
import { drawParticleLayer, particleIssues, type ParticleSpec } from './particles'

export * from './index'

// ── 运行时（resources/mg/runtime.js 的 window.MG）──────────────────────

/** 场景运行时里用到的那一小部分 */
interface MgRuntime {
  config?: { width?: number; height?: number; fps?: number; duration?: number; seed?: number }
  time?: number
  onRender?: (fn: (t: number, frame: number) => void) => unknown
  warn?: (message: string) => void
}

function runtime(): MgRuntime | null {
  const g = globalThis as { MG?: MgRuntime }
  return g.MG && typeof g.MG === 'object' ? g.MG : null
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const pos = (v: unknown): v is number => fin(v) && v > 0
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)

function currentTime(): number {
  const mg = runtime()
  return mg && fin(mg.time) ? mg.time : 0
}

const warned = new Set<string>()

/** 同一个 key 只检查 / 提醒一次（每帧都会调的函数也不会刷屏） */
function checkOnce(key: string, issues: () => readonly string[]): void {
  if (warned.has(key)) return
  if (warned.size > 2000) warned.clear()
  warned.add(key)
  const list = issues()
  if (!list.length) return
  const mg = runtime()
  for (const line of list) {
    const text = `MGCore：${line}`
    if (mg && typeof mg.warn === 'function') mg.warn(text)
    else if (typeof console !== 'undefined') console.warn(text)
  }
}

function keyOf(v: unknown): string {
  try {
    return typeof v === 'string' ? v : JSON.stringify(v) ?? String(v)
  } catch {
    return String(v)
  }
}

// ── 环境 ──────────────────────────────────────────────────────────────

/** 画一帧的环境：不写的字段取 MG.time / MG.config（mg 各模块的绘制函数都收这个） */
export interface CoreEnvInput {
  /** 场景秒；不写 = MG.time */
  t?: number
  /** 画面宽高 px；不写 = 画布像素尺寸（paintBackground / drawParticles）或 MG.config */
  w?: number
  h?: number
  /** 种子；不写 = MG.config.seed */
  seed?: number
  /** 片段总长（秒）；不写 = MG.config.duration（粒子的常驻预热 / 发射时长、背景 loop 用） */
  clipSec?: number
  fps?: number
}

function makeEnv(o: CoreEnvInput, surface: { width: number; height: number } | null): MgEnv {
  const cfg = runtime()?.config ?? {}
  const w = pos(o.w) ? o.w : surface && surface.width > 0 ? surface.width : pos(cfg.width) ? cfg.width : 1920
  const h = pos(o.h) ? o.h : surface && surface.height > 0 ? surface.height : pos(cfg.height) ? cfg.height : 1080
  const t = fin(o.t) ? o.t : currentTime()
  const clipSec = pos(o.clipSec) ? o.clipSec : pos(cfg.duration) ? cfg.duration : 5
  const seed = fin(o.seed) ? o.seed : fin(cfg.seed) ? cfg.seed : 0
  const fps = pos(o.fps) ? o.fps : pos(cfg.fps) ? cfg.fps : 30
  return { w, h, S: Math.min(w, h), t, p: clamp01(t / clipSec), clipSec, seed, fps }
}

/** MgEnv：给命名空间里的原函数用（MGCore.fx.drawWithEffects、MGCore.data.drawChart …）；数字参数 = t */
export function env(input: CoreEnvInput | number = {}): MgEnv {
  return makeEnv(typeof input === 'number' ? { t: input } : input ?? {}, null)
}

// ── 可调用的命名空间 ─────────────────────────────────────────────────

/** 把模块的全部导出挂到函数上：MGCore.spring(…) 能调，MGCore.spring.springState 也还在 */
function withNamespace<F extends object, N extends object>(fn: F, ns: N): F & N {
  const target = fn as unknown as Record<string, unknown>
  const source = ns as unknown as Record<string, unknown>
  for (const key of Object.keys(source)) if (!(key in target)) target[key] = source[key]
  return fn as F & N
}

// ── 缓动 ──────────────────────────────────────────────────────────────

/** 缓动写法：'power3.out' / 'back.out(1.7)' / 'cubic-bezier(.16,1,.3,1)' / [x1,y1,x2,y2] / 'spring(wobbly)' / 函数 */
export type EaseInput = easeNs.EaseSpec | ((p: number) => number)

function easeOf(spec: EaseInput | null | undefined, fallback: easeNs.EaseFn): easeNs.EaseFn {
  if (typeof spec === 'function') return spec
  if (spec === undefined || spec === null) return fallback
  const key = keyOf(spec)
  checkOnce(`ease|${key}`, () => {
    const problem = easeNs.easeCheck(spec)
    return problem ? [`缓动 ${key} 用不了：${problem}（先按 smoothstep 画）`] : []
  })
  return easeNs.easeFn(spec)
}

/** 缓动函数 (p) => 值：p 先夹到 0..1，输出可以过冲（back / elastic / spring）。认 GSAP / CSS / Penner 名字和 ease 语法 */
function easeFacade(spec?: EaseInput | null): (p: number) => number {
  const fn = easeOf(spec, easeNs.smoothstep)
  return (p) => fn(p <= 0 ? 0 : p >= 1 ? 1 : p)
}

export const ease = withNamespace(easeFacade, easeNs)

// ── interpolate（Remotion 式：输入区间 → 输出区间）───────────────────

export interface InterpolateOpts {
  /** 一个缓动（每段都用）或数组（每段一个，长度 = 段数）；写法同 MGCore.ease */
  easing?: EaseInput | readonly EaseInput[]
  /** 两端外推：clamp（默认，停在端点）/ extend（沿端点那段继续）/ identity（原样返回 x）/ wrap（循环） */
  extrapolateLeft?: InterpExtrap
  extrapolateRight?: InterpExtrap
}

const EXTRAPS: readonly InterpExtrap[] = ['clamp', 'extend', 'identity', 'wrap']
const linearEase: easeNs.EaseFn = (p) => p

/** [x1,y1,x2,y2] 是一条贝塞尔缓动，不是「每段一个」的列表 */
const isEaseList = (v: unknown): v is readonly EaseInput[] => Array.isArray(v) && !(v.length === 4 && v.every((x) => typeof x === 'number'))

function extrapOf(v: unknown, side: string): InterpExtrap {
  if (v === undefined) return 'clamp'
  if (EXTRAPS.includes(v as InterpExtrap)) return v as InterpExtrap
  checkOnce(`extrap|${side}|${keyOf(v)}`, () => [`interpolate 的 ${side} 只能是 ${EXTRAPS.join(' / ')}，收到 ${keyOf(v)}（按 clamp 算）`])
  return 'clamp'
}

/**
 * x 在 input 各点之间时，按对应段插值到 output（可多段、逐段缓动；input 可以降序）。
 * output 是颜色字符串时在 OKLab 里混色（预乘透明度），返回 CSS 颜色。
 */
export function interpolate(x: number, input: readonly number[], output: readonly number[], opts?: InterpolateOpts): number
export function interpolate(x: number, input: readonly number[], output: readonly string[], opts?: InterpolateOpts): string
export function interpolate(x: number, input: readonly number[], output: readonly (number | string)[], opts: InterpolateOpts = {}): number | string {
  const n = Math.min(input.length, output.length)
  checkOnce(`interp|${keyOf(input)}|${output.length}`, () => {
    const out: string[] = []
    if (input.length !== output.length) out.push(`interpolate 的 input（${input.length} 个）和 output（${output.length} 个）要一样长`)
    if (n < 2) out.push('interpolate 至少要两个点：interpolate(t, [0, 1], [0, 100])')
    const asc = input.every((v, i) => i === 0 || v >= input[i - 1])
    const desc = input.every((v, i) => i === 0 || v <= input[i - 1])
    if (!asc && !desc) out.push(`interpolate 的 input 要单调（全升或全降），收到 ${keyOf(input)}`)
    return out
  })
  if (n === 0) return typeof output[0] === 'string' ? output[0] : 0
  const left = extrapOf(opts.extrapolateLeft, 'extrapolateLeft')
  const right = extrapOf(opts.extrapolateRight, 'extrapolateRight')
  const e = opts.easing
  const fns = e === undefined || e === null ? undefined : isEaseList(e) ? e.map((one) => easeOf(one, linearEase)) : easeOf(e as EaseInput, linearEase)
  const inp = input.slice(0, n)
  // ease 模块的 compileEase 直接收函数（跳过解析），这里已经把写法都换成了函数
  const run = (outs: readonly number[], l: InterpExtrap, r: InterpExtrap): number =>
    interpolateRaw(x, inp, outs, { ease: fns as unknown as easeNs.EaseSpec | readonly easeNs.EaseSpec[] | undefined, extrapolateLeft: l, extrapolateRight: r })
  if (typeof output[0] !== 'string') return run(output.slice(0, n) as number[], left, right)
  // 颜色：OKLab + 预乘透明度逐通道插值（和 color.mixColor 两两混色的结果一致，逐段缓动 / 外推也照样生效）
  const cols = (output.slice(0, n) as string[]).map((c) => parseColor(c))
  const bad = output.slice(0, n).filter((_, i) => !cols[i])
  if (bad.length) {
    checkOnce(`interp-color|${keyOf(bad)}`, () => [`interpolate 的 output 里 ${keyOf(bad)} 不是颜色`])
    return String(output[0])
  }
  const lab = cols.map((c) => {
    const q = c ?? { r: 0, g: 0, b: 0, a: 0 }
    const [L, A, B] = rgbaToOklab(q)
    return [L * q.a, A * q.a, B * q.a, q.a]
  })
  const l2 = left === 'identity' ? 'clamp' : left
  const r2 = right === 'identity' ? 'clamp' : right
  const ch = (i: number): number => run(lab.map((v) => v[i]), l2, r2)
  const alpha = clamp01(ch(3))
  if (alpha < 1e-6) return 'rgba(0,0,0,0)'
  return toCss(oklabToRgba(ch(0) / alpha, ch(1) / alpha, ch(2) / alpha, alpha))
}

// ── 弹簧（Remotion 式调用，闭式解，任意帧直接算）────────────────────

export interface CoreSpringOpts extends Omit<springNs.SpringParams, 'duration'> {
  /** 场景秒；不写 = MG.time */
  t?: number
  from?: number
  to?: number
  /** 晚几秒开始（之前一直是 from） */
  delay?: number
  /** 拉伸到正好这么多秒走完（形状只由阻尼决定，末尾精确落到 to）；不写 = 按物理参数自然走 */
  duration?: number
}

/** 弹簧值：从 from 弹到 to。preset 见 MGCore.spring.SPRING_PRESET_NAMES；也认 stiffness / damping / mass / bounce / velocity / clamp */
function springValue(opts: CoreSpringOpts = {}): number {
  const { t, from = 0, to = 1, delay = 0, duration, ...phys } = opts
  if (phys.preset !== undefined) {
    const name = String(phys.preset)
    checkOnce(`spring|${name}`, () =>
      springNs.springPreset(name) ? [] : [`弹簧预设「${name}」不存在（按 classic 算）；常用：${springNs.SPRING_PRESET_NAMES.join(' / ')}`]
    )
  }
  const local = (fin(t) ? t : currentTime()) - (fin(delay) ? delay : 0)
  if (!(local > 0)) return from
  const x = pos(duration) ? springNs.springEase(phys)(Math.min(1, local / duration)) : springNs.springState(local, phys, 0, 1).x
  return from + (to - from) * x
}

export const spring = withNamespace(springValue, springNs)

// ── 随机 / 噪声 / 颜色 ────────────────────────────────────────────────

/** 确定性随机 ∈ [0,1)：同样的 (seed, i, k) 永远同一个数（seed 可以是字符串） */
function randomValue(seed: number | string = 0, i = 0, k = 0): number {
  return randomNs.rand(seed, i, k)
}

export const random = withNamespace(randomValue, randomNs)

/** 2D simplex 噪声 ∈ [−1,1] */
export function noise2D(seed: number | string, x: number, y: number): number {
  return simplex2(randomNs.seedOf(seed), x, y)
}

/** 3D simplex 噪声 ∈ [−1,1]（z 常用作时间：noise3D(seed, x, y, t * 0.3)） */
export function noise3D(seed: number | string, x: number, y: number, z: number): number {
  return simplex3(randomNs.seedOf(seed), x, y, z)
}

export interface WiggleOpts {
  /** 叠几层（AE 的 octaves），默认 1 */
  octaves?: number
  /** 每层振幅倍数，默认 0.5 */
  ampMult?: number
  /** 循环长度（秒）：给了就首尾无缝 */
  loop?: number
}

/** AE 式 wiggle：每秒摆 freq 次、峰值约 amp；x / y / 旋转各用不同 seed */
export function wiggle(t: number, freq = 2, amp = 1, seed: number | string = 0, opts: WiggleOpts = {}): number {
  return noiseWiggle(t, { freq, amp, seed: randomNs.seedOf(seed), octaves: opts.octaves, ampMult: opts.ampMult, loop: opts.loop })
}

/** 两色混合（默认 OKLab，中间色干净），u 0..1；返回 CSS 颜色 */
export function mixColor(a: string, b: string, u: number, space: ColorSpace = 'oklab'): string {
  return mixColorRaw(a, b, u, space)
}

// ── 程序化背景 / 粒子 ─────────────────────────────────────────────────

export interface BackgroundEnvInput extends CoreEnvInput {
  /** 速度倍数（< 1 更安静） */
  speed?: number
  /** 首尾无缝循环（周期按 clipSec 取整） */
  loop?: boolean
}

/** 画一个程序化背景铺满 (0,0,w,h)；预设名见 MGCore.backgrounds.BACKGROUND_PRESETS，参数不写用预设默认值 */
export function paintBackground(ctx: CanvasRenderingContext2D, preset: string, params: Record<string, unknown> = {}, o: BackgroundEnvInput = {}): void {
  const p = params && typeof params === 'object' ? params : {}
  checkOnce(`bg|${preset}|${keyOf(p)}`, () => backgroundIssues(preset, p))
  paintBackgroundRaw(ctx, preset, p, { ...makeEnv(o, ctx.canvas), speed: o.speed, loop: o.loop })
}

/** 粒子写法：预设名，或 { preset, at: 从第几秒开始放, seed, emitter: { x, y, … }, spawn, physics, render, over } */
export type ParticleInput = string | (ParticleSpec & { at?: number })

/** 画一层粒子（闭式解，任意时刻直接算出此刻的粒子）；emitter.x / y 是画面比例 0..1，长度按短边 S 的比例 */
export function drawParticles(ctx: CanvasRenderingContext2D, spec: ParticleInput, o: CoreEnvInput = {}): void {
  const full: ParticleSpec & { at?: number } = typeof spec === 'string' ? { preset: spec } : spec
  if (!full || typeof full !== 'object') return
  const { at, ...core } = full
  checkOnce(`pt|${keyOf(core)}`, () => particleIssues(core))
  const e = makeEnv(o, ctx.canvas)
  const start = fin(at) ? at : 0
  if (start) {
    if (e.t < start) return
    e.t -= start
    e.clipSec = Math.max(0.001, e.clipSec - start)
    e.p = clamp01(e.t / e.clipSec)
  }
  drawParticleLayer(ctx, core, e)
}

// ── 整屏 canvas 图层 ─────────────────────────────────────────────────

/** 背景写法：预设名，或 { preset, …参数（也可以放进 params）, speed, loop, seed } */
export type BackgroundInput = string | { preset: string; params?: Record<string, unknown>; speed?: number; loop?: boolean; seed?: number;[param: string]: unknown }

export interface CanvasLayerOpts {
  /** 放进哪个元素（元素或选择器），默认 document.body */
  parent?: Element | string | null
  /** CSS z-index，默认 0：按创建顺序垫在父元素原有内容下面；给正数（如 10）盖到内容上面 */
  z?: number
  background?: BackgroundInput | null
  particles?: ParticleInput | readonly ParticleInput[] | null
  /** 自定义绘制：每帧在背景之后、粒子之前调用（ctx 状态会自动 save / restore） */
  draw?: (ctx: CanvasRenderingContext2D, t: number, env: MgEnv) => void
  /** 每帧先清空，默认 true */
  clear?: boolean
  /** 画布尺寸，默认 MG.config.width / height */
  w?: number
  h?: number
  seed?: number
  /** CSS opacity / mix-blend-mode（'screen' 适合把发光粒子叠在内容上） */
  opacity?: number
  blend?: string
  /** 额外的 class（总会带 mg-core-layer） */
  className?: string
}

export interface CanvasLayer {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  /** 按 t 秒重画一次（已经登记在 MG.onRender 里自动调用，一般不用手动调） */
  render(t: number): void
}

/** 每个父元素里最后建的那张图层：新图层插在它后面，所以按创建顺序叠放、都在原有内容下面 */
const layerTails = new WeakMap<Element, Element>()
/** 图层编号（叠放提醒按图层去重） */
let layerCount = 0

function parentOf(p: CanvasLayerOpts['parent']): Element {
  if (p && typeof p === 'object' && typeof (p as Element).appendChild === 'function') return p as Element
  if (typeof p === 'string' && p) {
    const el = document.querySelector(p)
    if (el) return el
    checkOnce(`parent|${p}`, () => [`canvasLayer 的 parent「${p}」没找到，放进 body`])
  }
  return document.body ?? document.documentElement
}

/**
 * 第一次出图时查一遍叠放（只提醒，不改布局）：图层会不会盖住没定位的文字，会不会被后面不透明的全屏容器整个挡住。
 * 按普通流画的元素（没定位，也没有 transform / opacity / filter 这类自成一层的属性）排在 z-index ≥ 0 的图层下面。
 */
function stackingIssues(canvas: HTMLCanvasElement, z: number): string[] {
  if (typeof getComputedStyle !== 'function') return []
  const out: string[] = []
  const name = (el: Element): string => el.tagName.toLowerCase() + (el.id ? `#${el.id}` : '') + (el.classList.length ? `.${[...el.classList].join('.')}` : '')
  const flat = (cs: CSSStyleDeclaration): boolean =>
    cs.position === 'static' && cs.transform === 'none' && Number(cs.opacity) >= 1 && cs.filter === 'none' && cs.mixBlendMode === 'normal' && cs.isolation !== 'isolate' && !/transform|opacity|filter/.test(cs.willChange)
  const inked = (el: Element, depth: number): boolean => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || !flat(cs)) return false
    if (/^(img|svg|video|canvas)$/i.test(el.tagName)) return true
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType === 3 && node.textContent && node.textContent.trim()) return true
      if (node.nodeType === 1 && depth < 4 && inked(node as Element, depth + 1)) return true
    }
    return false
  }
  const box = canvas.getBoundingClientRect()
  const area = Math.max(1, box.width * box.height)
  for (let el = canvas.nextElementSibling; el; el = el.nextElementSibling) {
    if (el.classList.contains('mg-core-layer') || /^(script|style|template|link|meta)$/i.test(el.tagName)) continue
    if (z >= 0 && inked(el, 0)) out.push(`canvasLayer 盖住了没定位的 ${name(el)}：给它（或外层容器）加 position: relative`)
    const cs = getComputedStyle(el)
    if (cs.position === 'static' || (parseColor(cs.backgroundColor)?.a ?? 0) < 0.95) continue
    if (cs.zIndex !== 'auto' && Number(cs.zIndex) < z) continue
    const r = el.getBoundingClientRect()
    const ix = Math.max(0, Math.min(r.right, box.right) - Math.max(r.left, box.left))
    const iy = Math.max(0, Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top))
    if ((ix * iy) / area > 0.9) out.push(`canvasLayer 被 ${name(el)} 的不透明背景整个挡住了：parent 设成它（parent: '${el.id ? `#${el.id}` : name(el)}'），图层才在那层背景上面`)
  }
  return out
}

function backgroundOf(bg: CanvasLayerOpts['background']): { preset: string; params: Record<string, unknown>; speed?: number; loop?: boolean; seed?: number } | null {
  if (!bg) return null
  if (typeof bg === 'string') return { preset: bg, params: {} }
  if (typeof bg !== 'object') return null
  const { preset, params, speed, loop, seed, ...rest } = bg
  const extra = params && typeof params === 'object' ? params : {}
  return { preset: String(preset ?? 'gradient'), params: { ...rest, ...extra }, speed: fin(speed) ? speed : undefined, loop: typeof loop === 'boolean' ? loop : undefined, seed: fin(seed) ? seed : undefined }
}

/**
 * 建一张铺满画面的 canvas（尺寸 = MG.config，devicePixelRatio 1），登记到 MG.onRender：
 * 每帧（只在要出图的帧）清空 → background → draw → particles。都是时间的纯函数，任意跳帧结果一样。
 */
export function canvasLayer(opts: CanvasLayerOpts = {}): CanvasLayer {
  if (typeof document === 'undefined') throw new Error('MGCore.canvasLayer 只能在场景页面里用（要有 document）')
  const mg = runtime()
  const cfg = mg?.config ?? {}
  const W = Math.max(1, Math.round(pos(opts.w) ? opts.w : pos(cfg.width) ? cfg.width : 1920))
  const H = Math.max(1, Math.round(pos(opts.h) ? opts.h : pos(cfg.height) ? cfg.height : 1080))
  const parent = parentOf(opts.parent)
  const z = fin(opts.z) ? Math.round(opts.z) : 0
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  // 自定义 className 也保留 mg-core-layer（叠放检查靠它认出兄弟图层）
  canvas.className = opts.className ? `mg-core-layer ${opts.className}` : 'mg-core-layer'
  Object.assign(canvas.style, {
    position: 'absolute',
    left: '0px',
    top: '0px',
    width: `${W}px`,
    height: `${H}px`,
    display: 'block',
    pointerEvents: 'none',
    zIndex: String(z)
  })
  if (fin(opts.opacity)) canvas.style.opacity = String(clamp01(opts.opacity))
  if (typeof opts.blend === 'string' && opts.blend) canvas.style.mixBlendMode = opts.blend
  const tail = layerTails.get(parent)
  parent.insertBefore(canvas, tail && tail.parentNode === parent ? tail.nextSibling : parent.firstChild)
  layerTails.set(parent, canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('MGCore.canvasLayer：拿不到 Canvas 2D 上下文')
  const bg = backgroundOf(opts.background)
  const list = opts.particles ? (Array.isArray(opts.particles) ? (opts.particles as readonly ParticleInput[]) : [opts.particles as ParticleInput]) : []
  const clear = opts.clear !== false
  const draw = typeof opts.draw === 'function' ? opts.draw : null
  layerCount += 1
  const layerKey = `stack|${layerCount}`
  let audited = false
  const render = (t: number): void => {
    if (!audited) {
      // 第一次出图时内容都搭好了（脚本后面建的 DOM 也在），这时候查叠放
      audited = true
      checkOnce(layerKey, () => stackingIssues(canvas, z))
    }
    const e = makeEnv({ t, w: W, h: H, seed: opts.seed }, null)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    if (clear) ctx.clearRect(0, 0, W, H)
    if (bg) paintBackground(ctx, bg.preset, bg.params, { t: e.t, w: W, h: H, seed: bg.seed ?? e.seed, clipSec: e.clipSec, speed: bg.speed, loop: bg.loop })
    if (draw) {
      ctx.save()
      try {
        draw(ctx, e.t, e)
      } finally {
        ctx.restore()
      }
    }
    for (const p of list) drawParticles(ctx, p, { t: e.t, w: W, h: H, seed: e.seed, clipSec: e.clipSec })
  }
  if (mg && typeof mg.onRender === 'function') mg.onRender((t) => render(t))
  else render(0) // 不在场景运行时里（直接用浏览器打开）：画第 0 帧
  return { canvas, ctx, w: W, h: H, render }
}
