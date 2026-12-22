/**
 * MotionDoc 新能力的渲染器（MG 工具箱接入层）。
 *
 * 分工：只要一层用到了任何新能力（新图层类型、效果链、遮罩 / 蒙版、3D、网格变形、重复器、路径修改器 / 变形 / 裁剪、
 * 路径运动、锚点、新入场 / 出场 / 循环姿态、逐字动画、抖动 / 噪声 / 随机值……），就走这里；否则仍走 motionDoc.ts
 * 原来的 paintLayer —— 旧文档一个像素都不变。
 *
 * 这里负责「包装」：位置 / 旋转 / 缩放 / 锚点 / 路径运动、姿态、效果链、遮罩、蒙版、变形、3D、混合、重复。
 * 旧图层类型的实际绘制（矩形、椭圆、折线、文字、图片……）交回旧 paintLayer：传一个剥掉了上述字段的
 * 「瘦身图层」，于是这些图层的画法与旧文档完全同一套代码。新图层类型（形状 / 粒子 / 背景 / 标注 / 计数器 /
 * 路径文字 / 图表 / 数据 / 加载 / 爆发）在这里直接画。
 *
 * 与 motionDoc.ts 之间没有运行时循环依赖：旧实现的函数通过 LegacyHelpers 传进来，这里只 import 类型。
 */

import type { LayerShape, AnimSpec } from './motionDoc'
import type { MotionValues } from './motionParams'
import { evalNum, evalStr, evalBool, type EvalCtx, type MotionDocValue } from './motionDocValues'
import { elementModsOf } from './motionDocElements'
import { easeFn, clamp01 } from './mg/ease'
import { distribute, type StaggerSpec } from './mg/timeline'
import { enterPoseAt, exitPoseAt, attentionPoseAt, xyzPose, applyMgPose, combineMgPose, poseIssue, POSE_CATALOG, type MgPose, type PoseFrame, type XyzSpec } from './mg/pose'
import { drawWithEffects, drawMasked, drawWithMatte, drawBlended, nativeBlend, resolveBlend, effectIssues, type EffectSpec, type MaskSpec, type MatteMode } from './mg/fx'
import { draw3D, drawWarped, warpIssues, type WarpSpec } from './mg/space'
import { repeaterCopies, burstParticles, repeaterIssues, type RepeaterSpec, type BurstSpec } from './mg/repeater'
import { shapePath, resolveShapeKind, SHAPE_KINDS } from './mg/shapes'
import { parsePath, toPath2D, measurePath, trimPath, morphPath, applyModifiers, modifierIssues, transformPath, pathFromPoints, followPath } from './mg/path'
import { drawParticleLayer, particleIssues, type ParticleSpec } from './mg/particles'
import { paintBackground, backgroundIssues } from './mg/backgrounds'
import { drawAnnotation, annotationIssues } from './mg/draw'
import { drawChart, chartIssues, drawProgress, drawGauge, drawBarGauge, drawStat, drawSparkline, type ChartSpec } from './mg/data'
import { drawLoader, LOADER_KINDS } from './mg/sticker'
import { layoutText, fitText, textPoses, drawTextLayout, drawOdometer, textOnPath, textAnimIssues, type TextStyle, type TextPaint, type TextAnim } from './mg/text'
import { formatNumber, countText, type NumberFormat } from './mg/format'
import type { Box, PathData } from './mg/types'
import {
  HAND_DOTS,
  HAND_REVEALS,
  HAND_STYLES,
  handSpec,
  handWriteSeconds,
  measureHandText,
  paintHandText,
  parsePalette,
  type HandDot,
  type HandReveal,
  type HandStyle,
  type HandTextSpec
} from './handLetter'

/** 与 motionDoc.ts 的 Ctx 同形 */
export interface PaintEnv {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  short: number
  progress: number
  values: MotionValues
  clipSec: number
  seed: number
}

type Props = Record<string, MotionDocValue>

/** 旧实现的函数（由 motionDoc.ts 传入，避免循环 import） */
export interface LegacyHelpers {
  paintLayer: (env: PaintEnv, layer: LayerShape, nested: boolean, delay: number, index: number, key: string) => void
  paintShapeCommon: (env: PaintEnv, props: Props, pathLength?: number, box?: { w: number; h: number }, path?: Path2D, drawScale?: number) => void
  fillStyleOf: (env: PaintEnv, props: Props, key: 'fill' | 'stroke', box: { w: number; h: number } | undefined) => string | CanvasGradient
  animMods: (env: PaintEnv, layer: LayerShape, delay: number) => LegacyMods
  setEC: (ec: EvalCtx) => EvalCtx
  legacyPresets: ReadonlySet<string>
  legacyBlends: ReadonlySet<string>
}

export interface LegacyMods {
  opacity: number
  dx: number
  dy: number
  scale: number
  scaleX: number
  rotate: number
  blur: number
  wipe: number
  wipeDir: 'right' | 'left' | 'up' | 'down' | null
  reveal: number
  draw: number
}

/** 新图层类型（旧 paintLayer 不认识，全部在这里画） */
export const MG_LAYER_TYPES = ['shape', 'particles', 'background', 'annotation', 'counter', 'textPath', 'chart', 'data', 'loader', 'burst', 'repeater', 'handText'] as const
const NEW_TYPES = new Set<string>(MG_LAYER_TYPES)
const VECTOR_TYPES = new Set(['rect', 'ellipse', 'polygon', 'star', 'polyline', 'path', 'arc', 'line'])
/** 用到了就要走新渲染器的属性 */
const MG_PROPS = ['rotateX', 'rotateY', 'z', 'perspective', 'backface', 'anchorX', 'anchorY', 'trimStart', 'trimEnd', 'trimOffset', 'wrap', 'fit', 'rich', 'maxLines', 'pathT', 'morph']
/** 包装类字段 */
const MG_FIELDS = ['effects', 'masks', 'matte', 'warp', 'repeat', 'modifiers', 'morph', 'motionPath', 'animate', 'loop', 'fps', 'burst'] as const
const NEW_VALUE_KINDS = ['wiggle', 'noise', 'rand', 'stagger', 'cycle', 'pick', 'add']

const isNewValue = (v: unknown): boolean => Boolean(v && typeof v === 'object' && !Array.isArray(v) && NEW_VALUE_KINDS.some((k) => k in (v as object)))

function isLegacyAnim(spec: AnimSpec | undefined, H: LegacyHelpers): boolean {
  if (!spec) return true
  const s = spec as AnimSpec & Record<string, unknown>
  return typeof s.preset === 'string' && H.legacyPresets.has(s.preset) && s.xyz === undefined && s.intensity === undefined
}

const needCache = new WeakMap<object, boolean>()

/** 这一层是否用到了新能力（结果按图层对象缓存） */
export function needsMg(layer: LayerShape, H: LegacyHelpers): boolean {
  const hit = needCache.get(layer)
  if (hit !== undefined) return hit
  const L = layer as LayerShape & Record<string, unknown>
  const props = (layer.props ?? {}) as Record<string, unknown>
  const blend = typeof props.blend === 'string' ? props.blend : ''
  const out =
    NEW_TYPES.has(layer.type) ||
    MG_FIELDS.some((f) => L[f] !== undefined) ||
    (layer.stagger !== undefined && typeof layer.stagger === 'object') ||
    !isLegacyAnim(layer.enter, H) ||
    !isLegacyAnim(layer.exit, H) ||
    MG_PROPS.some((k) => props[k] !== undefined) ||
    Object.values(props).some(isNewValue) ||
    (blend !== '' && !H.legacyBlends.has(blend))
  needCache.set(layer, out)
  return out
}

/** 秒 → 进度；缩略图没有 __clipSec 时 clipSec 取 durationFrames/30 */
const toP = (sec: number, clipSec: number): number => sec / Math.max(1e-6, clipSec)

/** 旧预设的 sec / delay / lead（秒）换算成旧字段 at / dur（进度）——旧实现只认进度 */
function legacyAnim(spec: AnimSpec | undefined, entering: boolean, clipSec: number): AnimSpec | undefined {
  if (!spec) return undefined
  const s = spec as AnimSpec & { sec?: number; delay?: number; lead?: number }
  if (s.sec === undefined && s.delay === undefined && s.lead === undefined) return spec
  const dur = s.sec !== undefined ? clamp01(toP(s.sec, clipSec)) : spec.dur
  const d = dur ?? (entering ? 0.2 : 0.16)
  const at = entering ? (s.delay !== undefined ? clamp01(toP(s.delay, clipSec)) : spec.at) : s.lead !== undefined ? clamp01(1 - toP(s.lead, clipSec) - d) : spec.at
  return { preset: spec.preset, ease: spec.ease, dist: spec.dist, ...(dur !== undefined ? { dur: Math.max(0.01, dur) } : {}), ...(at !== undefined ? { at } : {}) }
}

/** 新渲染器已经处理掉的属性：交回旧实现时剥掉 */
const HANDLED_PROPS = new Set(['x', 'y', 'rotate', 'scale', 'scaleX', 'scaleY', 'skewX', 'opacity', 'visible', 'blend', ...MG_PROPS])

/**
 * 瘦身图层：去掉包装字段与已处理的属性，新写法的值（抖动 / 随机…）先按本帧求成常量，
 * 旧预设的秒数换算成进度。结果保证 needsMg 为 false，旧 paintLayer 直接能画。
 */
function strip(layer: LayerShape, ec: EvalCtx, extraBlurS: number, dropChildren: boolean, H: LegacyHelpers): LayerShape {
  const props: Props = {}
  for (const [k, v] of Object.entries(layer.props ?? {})) {
    if (HANDLED_PROPS.has(k)) continue
    if (isNewValue(v)) {
      const n = evalNum(v, Number.NaN, ec, k)
      props[k] = Number.isFinite(n) ? n : evalStr(v, '', ec, k)
    } else props[k] = v
  }
  if (extraBlurS > 0) props.blur = evalNum(layer.props?.blur, 0, ec, 'blur') + extraBlurS
  const out: LayerShape = { id: layer.id, type: layer.type, props }
  if (layer.points) out.points = layer.points
  if (layer.d) out.d = layer.d
  // 旧预设留给旧实现（它自己算位移 / 擦除 / 描出）；新预设由这里的姿态处理
  if (isLegacyAnim(layer.enter, H) && layer.enter) out.enter = legacyAnim(layer.enter, true, ec.clipSec)
  if (isLegacyAnim(layer.exit, H) && layer.exit) out.exit = legacyAnim(layer.exit, false, ec.clipSec)
  if (!dropChildren && layer.children) {
    out.children = layer.children
    if (typeof layer.stagger === 'number') out.stagger = layer.stagger
  }
  return out
}

type Kind = 'enter' | 'exit'
interface AnimX extends AnimSpec {
  sec?: number
  delay?: number
  lead?: number
  intensity?: number
  xyz?: string | XyzSpec
}

/** 一段入场 / 出场的时间窗（秒）：入场从 delay 起，出场锚定片段末尾（lead = 提前多少秒结束） */
function animWindow(spec: AnimX, kind: Kind, clipSec: number, delaySec: number): { start: number; dur: number } {
  const presetDur = spec.preset && POSE_CATALOG[kind][spec.preset] ? POSE_CATALOG[kind][spec.preset].dur : 0.5
  const legacyDur = spec.preset && !POSE_CATALOG[kind][spec.preset] ? (kind === 'enter' ? 0.2 : 0.16) * clipSec : null
  let dur = spec.sec ?? (spec.dur !== undefined ? spec.dur * clipSec : legacyDur ?? presetDur)
  // 片段太短：入场 + 出场最多占 80%
  dur = Math.max(0.05, Math.min(dur, clipSec * 0.45))
  if (kind === 'enter') {
    const start = (spec.delay ?? (spec.at !== undefined ? spec.at * clipSec : 0)) + delaySec
    return { start, dur }
  }
  const start = spec.lead !== undefined ? clipSec - spec.lead - dur : spec.at !== undefined ? spec.at * clipSec : clipSec - dur
  return { start, dur }
}

/** 新姿态：新入场 / 出场预设、xyz 组合、停留循环。旧预设不在这里（旧实现自己处理） */
function layerPose(layer: LayerShape, ec: EvalCtx, delay: number, frame: PoseFrame, H: LegacyHelpers): MgPose | null {
  const T = ec.progress * ec.clipSec
  const clip = ec.clipSec
  let pose: MgPose | null = null
  const en = layer.enter as AnimX | undefined
  const ex = layer.exit as AnimX | undefined
  const warp = (spec: AnimX, u: number): number => (spec.ease !== undefined && !spec.xyz ? easeFn(spec.ease)(u) : u)
  let holdStart = 0
  let holdEnd = clip
  if (en) {
    const win = animWindow(en, 'enter', clip, delay * clip)
    holdStart = win.start + win.dur
    if (!isLegacyAnim(en, H)) {
      const u = clamp01((T - win.start) / win.dur)
      if (u < 1) pose = en.xyz ? xyzPose(en.xyz, u, 'in', frame) : enterPoseAt(en.preset ?? 'fadeIn', warp(en, u), en.intensity ?? 1, frame)
    }
  }
  if (ex) {
    const win = animWindow(ex, 'exit', clip, 0)
    holdEnd = win.start
    if (!isLegacyAnim(ex, H)) {
      const u = clamp01((T - win.start) / win.dur)
      if (u > 0) {
        const p = ex.xyz ? xyzPose(ex.xyz, u, 'out', frame) : exitPoseAt(ex.preset ?? 'fadeOut', warp(ex, u), ex.intensity ?? 1, frame)
        pose = pose ? combineMgPose(pose, p) : p
      }
    }
  }
  const lp = typeof layer.loop === 'string' ? { preset: layer.loop } : layer.loop
  if (lp && lp.preset && T >= holdStart && T <= holdEnd) {
    const period = Math.max(0.1, lp.period ?? POSE_CATALOG.attention[lp.preset]?.dur ?? 1)
    const span = holdEnd - holdStart
    const delayS = lp.delay ?? 0
    if (span - delayS >= period * 0.5 && T >= holdStart + delayS) {
      // 调成整数个周期：进入 / 离开停留段时都停在静止姿态
      const n = Math.max(1, Math.round((span - delayS) / period))
      const q = (T - holdStart - delayS) / ((span - delayS) / n)
      const p = attentionPoseAt(lp.preset, q - Math.floor(q), lp.intensity ?? 1, frame)
      pose = pose ? combineMgPose(pose, p) : p
    }
  }
  return pose
}

// ── 绘制小工具 ──────────────────────────────────────────────────────

interface Ev {
  N: (k: string, d: number) => number
  S: (k: string, d: string) => string
  B: (k: string, d: boolean) => boolean
  has: (k: string) => boolean
}

function evaluator(props: Props, ec: EvalCtx): Ev {
  return {
    N: (k, d) => evalNum(props[k], d, ec, k),
    S: (k, d) => evalStr(props[k], d, ec, k),
    B: (k, d) => evalBool(props[k], d, ec, k),
    has: (k) => props[k] !== undefined
  }
}

/** 与旧实现相同的「质感」设置：模糊、发光、投影（新图层类型自己画时用） */
function applyLook(ctx: CanvasRenderingContext2D, ev: Ev, S: number, extraBlurPx: number): void {
  const blur = ev.N('blur', 0) * S + extraBlurPx
  if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`
  const glow = ev.N('glow', 0)
  if (glow > 0) {
    ctx.shadowColor = ev.S('glowColor', '') || ev.S('fill', '#ffffff')
    ctx.shadowBlur = glow * S
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = 0
  } else if (ev.has('shadowBlur') || ev.has('shadowColor')) {
    ctx.shadowColor = ev.S('shadowColor', 'rgba(0,0,0,0.45)')
    ctx.shadowBlur = ev.N('shadowBlur', 0.02) * S
    ctx.shadowOffsetX = ev.N('shadowX', 0) * S
    ctx.shadowOffsetY = ev.N('shadowY', 0.008) * S
  }
}

/** 旧预设的擦除：把可见区域裁成框的一部分 */
function applyWipe(ctx: CanvasRenderingContext2D, mods: LegacyMods, bw: number, bh: number, S: number, full: boolean, W: number, H: number): void {
  if (!mods.wipeDir || mods.wipe >= 1) return
  const cw = full ? W * 2 : Math.abs(bw) + S * 0.2
  const ch = full ? H * 2 : Math.abs(bh) + S * 0.2
  const f = clamp01(mods.wipe)
  ctx.beginPath()
  if (mods.wipeDir === 'right') ctx.rect(-cw / 2, -ch / 2, cw * f, ch)
  else if (mods.wipeDir === 'left') ctx.rect(cw / 2 - cw * f, -ch / 2, cw * f, ch)
  else if (mods.wipeDir === 'down') ctx.rect(-cw / 2, -ch / 2, cw, ch * f)
  else ctx.rect(-cw / 2, ch / 2 - ch * f, cw, ch * f)
  ctx.clip()
}

/** 局部框（中心在原点）经 ctx 当前变换后的设备像素包围盒，按比例外扩 */
function deviceBox(ctx: CanvasRenderingContext2D, bw: number, bh: number, pad = 0.12): Box {
  const m = ctx.getTransform()
  const px = Math.abs(bw) * (0.5 + pad)
  const py = Math.abs(bh) * (0.5 + pad)
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const [x, y] of [[-px, -py], [px, -py], [px, py], [-px, py]]) {
    const X = m.a * x + m.c * y + m.e
    const Y = m.b * x + m.d * y + m.f
    x0 = Math.min(x0, X)
    y0 = Math.min(y0, Y)
    x1 = Math.max(x1, X)
    y1 = Math.max(y1, Y)
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

const devScale = (ctx: CanvasRenderingContext2D): number => {
  const m = ctx.getTransform()
  return Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1
}

// ── 几何：矢量图层 → PathData（修改器 / 变形 / 裁剪都在它上面做） ─────────

/** 图层框坐标（0..100）的 SVG 路径 → 以中心为原点的像素路径 */
function boxPath(d: string, bw: number, bh: number): PathData {
  return transformPath(parsePath(d), { a: bw / 100, b: 0, c: 0, d: bh / 100, e: -bw / 2, f: -bh / 2 })
}

/** 形状参数：只取该形状声明过的参数名，按本帧求值 */
function shapeParams(kind: string, ev: Ev): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const meta = SHAPE_KINDS[kind]?.params ?? {}
  for (const [k, m] of Object.entries(meta)) {
    if (!ev.has(k)) continue
    out[k] = typeof m.def === 'number' ? ev.N(k, m.def) : typeof m.def === 'boolean' ? ev.B(k, m.def) : ev.S(k, String(m.def))
  }
  return out
}

function basePath(layer: LayerShape, ev: Ev, bw: number, bh: number, S: number, T: number): PathData | null {
  switch (layer.type) {
    case 'shape': {
      const kind = resolveShapeKind(String((layer as { shape?: string }).shape ?? 'rect'))
      return kind ? shapePath(kind, shapeParams(kind, ev), { w: bw, h: bh }, S, { t: T }) : null
    }
    case 'rect':
      return shapePath('rect', { radius: ev.N('radius', 0) }, { w: bw, h: bh }, S)
    case 'ellipse':
      return shapePath('ellipse', {}, { w: bw, h: bh }, S)
    case 'polygon':
    case 'star': {
      const sides = Math.max(3, Math.round(ev.N(ev.has('sides') ? 'sides' : 'points', layer.type === 'star' ? 5 : 6)))
      return layer.type === 'star'
        ? shapePath('star', { points: sides, innerRatio: clamp01(ev.N('inner', 0.45)) }, { w: bw, h: bh }, S)
        : shapePath('polygon', { sides }, { w: bw, h: bh }, S)
    }
    case 'line':
      return pathFromPoints([{ x: -bw / 2, y: -bh / 2 }, { x: bw / 2, y: bh / 2 }], false)
    case 'polyline':
      return layer.points && layer.points.length >= 2 ? pathFromPoints(layer.points.map(([x, y]) => ({ x: (x - 0.5) * bw, y: (y - 0.5) * bh })), ev.B('close', false)) : null
    case 'path':
      return layer.d ? boxPath(layer.d, bw, bh) : null
    case 'arc': {
      const r = Math.min(Math.abs(bw), Math.abs(bh)) / 2
      const a0 = (ev.N('start', -90) * Math.PI) / 180
      const sw = (ev.N('sweep', 360) * Math.PI) / 180
      const n = Math.max(8, Math.ceil((Math.abs(sw) / (Math.PI * 2)) * 96))
      const pts = Array.from({ length: n + 1 }, (_, i) => ({ x: Math.cos(a0 + (sw * i) / n) * r, y: Math.sin(a0 + (sw * i) / n) * r }))
      return pathFromPoints(ev.S('fill', '') ? [{ x: 0, y: 0 }, ...pts] : pts, Boolean(ev.S('fill', '')))
    }
    default:
      return null
  }
}

interface MorphDef {
  d?: string
  shape?: string
  params?: Record<string, unknown>
  mode?: 'auto' | 'resample' | 'direct'
}

/** 修改器 → 变形 → 裁剪 */
function geometry(layer: LayerShape, ev: Ev, ec: EvalCtx, bw: number, bh: number, S: number): { path: Path2D; length: number } | null {
  const T = ec.progress * ec.clipSec
  let path = basePath(layer, ev, bw, bh, S, T)
  if (!path) return null
  const L = layer as LayerShape & { modifiers?: Array<{ type: string }>; morph?: MorphDef }
  if (L.modifiers?.length) path = applyModifiers(path, frameList(L.modifiers, ec, 'mod'), { t: T, seed: ec.seed, unit: S })
  const m = L.morph
  const amount = ev.N('morph', 0)
  if (m && amount > 1e-4) {
    const kind = m.shape ? resolveShapeKind(m.shape) : null
    const target = m.d ? boxPath(m.d, bw, bh) : kind ? shapePath(kind, m.params ?? {}, { w: bw, h: bh }, S, { t: T }) : null
    if (target) path = morphPath(path, target, Math.min(1, amount), { mode: m.mode })
  }
  if (ev.has('trimStart') || ev.has('trimEnd') || ev.has('trimOffset')) {
    const s = ev.N('trimStart', 0)
    const e = ev.N('trimEnd', 1)
    if (Math.abs(e - s) < 1e-4) return { path: new Path2D(), length: 0 }
    path = trimPath(path, { start: s, end: e, offset: ev.N('trimOffset', 0) })
  }
  return { path: toPath2D(path), length: measurePath(path).length }
}

// ── 新图层类型 ──────────────────────────────────────────────────────

interface Draw {
  env: PaintEnv
  layer: LayerShape
  props: Props
  ev: Ev
  ec: EvalCtx
  bw: number
  bh: number
  mods: LegacyMods
  extraBlur: number
  delay: number
  key: string
  H: LegacyHelpers
}

/** 入场窗口里的「画出进度」：props.progress 优先，否则 start（秒）起 dur 秒走完 */
function drawOnU(d: Draw, start: number, dur: number): number {
  if (d.ev.has('progress')) return clamp01(d.ev.N('progress', 1))
  const T = d.ec.progress * d.ec.clipSec
  return clamp01((T - d.ev.N('start', start) - d.delay * d.ec.clipSec) / Math.max(0.01, d.ev.N('dur', dur)))
}

function drawVector(d: Draw): void {
  const { env, ev, bw, bh } = d
  const g = geometry(d.layer, ev, d.ec, bw, bh, env.short)
  if (!g) return
  applyLook(env.ctx, ev, env.short, d.extraBlur + d.mods.blur)
  applyWipe(env.ctx, d.mods, bw, bh, env.short, false, env.w, env.h)
  // 折线 / 线 / 螺旋这类开放路径默认不填充
  const openTypes = d.layer.type === 'line' || (d.layer.type === 'polyline' && !ev.B('close', false))
  const props = openTypes ? { ...d.props, fill: ev.S('fill', '') } : d.props
  d.H.paintShapeCommon(env, props, g.length, { w: bw, h: bh }, g.path, d.mods.draw)
}

function drawParticlesLayer(d: Draw): void {
  const { env, layer } = d
  const L = layer as LayerShape & { preset?: string; particles?: ParticleSpec; seed?: number }
  const spec: ParticleSpec = { ...(L.particles ?? {}), preset: L.preset ?? L.particles?.preset, seed: L.seed ?? L.particles?.seed ?? env.seed }
  const own = d.ev.has('x') || d.ev.has('y')
  const ctx = env.ctx
  ctx.save()
  if (own) {
    // 发射器跟着图层走：在一块与画面同尺寸、以图层为中心的虚拟画布里发射
    ctx.translate(-env.w / 2, -env.h / 2)
    spec.emitter = { ...(spec.emitter ?? {}), x: 0.5, y: 0.5 }
  } else ctx.translate(-d.ev.N('x', 0.5) * env.w, -d.ev.N('y', 0.5) * env.h)
  const t = env.progress * env.clipSec
  drawParticleLayer(ctx, spec, { w: env.w, h: env.h, S: env.short, p: env.progress, t, clipSec: env.clipSec, seed: env.seed })
  ctx.restore()
}

function drawBackgroundLayer(d: Draw): void {
  const { env, layer, ev } = d
  const L = layer as LayerShape & { preset?: string; params?: Record<string, unknown> }
  const t = env.progress * env.clipSec
  paintBackground(env.ctx, L.preset ?? 'gradient', L.params ?? {}, {
    w: env.w,
    h: env.h,
    S: env.short,
    p: env.progress,
    t,
    clipSec: env.clipSec,
    seed: env.seed,
    speed: ev.N('speed', 1),
    loop: ev.B('loop', false)
  })
}

function drawAnnotationLayer(d: Draw): void {
  const { env, ev, bw, bh } = d
  const kind = String((d.layer as { kind?: string }).kind ?? 'underline')
  const u = drawOnU(d, 0.15, 0.6)
  if (u <= 0) return
  drawAnnotation(env.ctx, kind, { x: -bw / 2, y: -bh / 2, w: bw, h: bh }, u, {
    color: ev.S('color', ev.S('stroke', '#FF3B30')),
    strokeWidth: ev.has('strokeWidth') ? ev.N('strokeWidth', 0.006) * env.short : undefined,
    padding: ev.has('padding') ? ev.N('padding', 0.005) * env.short : undefined,
    iterations: ev.has('iterations') ? Math.round(ev.N('iterations', 2)) : undefined,
    seed: Math.round(ev.N('seed', env.seed)),
    roughness: ev.has('roughness') ? ev.N('roughness', 1) : undefined,
    S: env.short,
    ease: 'linear'
  })
}

function drawChartLayer(d: Draw): void {
  const { env, bw, bh } = d
  const spec = (d.layer as { chart?: ChartSpec }).chart
  if (!spec) return
  const enterDur = (spec as ChartSpec & { enter?: { dur?: number } }).enter?.dur ?? 1.2
  const u = drawOnU(d, 0, enterDur)
  drawChart(env.ctx, spec, { x: -bw / 2, y: -bh / 2, w: bw, h: bh }, u, { S: env.short, t: env.progress * env.clipSec, seed: env.seed })
}

type DataSpec = { kind?: string; value?: number;[k: string]: unknown }

function drawDataLayer(d: Draw): void {
  const { env, ev, bw, bh } = d
  const raw = ((d.layer as { data?: DataSpec }).data ?? {}) as DataSpec
  const spec: DataSpec = { ...raw }
  if (ev.has('value')) spec.value = ev.N('value', 0)
  const u = drawOnU(d, 0, 1)
  const box = { x: -bw / 2, y: -bh / 2, w: bw, h: bh }
  const e = { S: env.short, t: env.progress * env.clipSec, seed: env.seed }
  const ctx = env.ctx
  switch (raw.kind ?? 'progress') {
    case 'gauge':
      drawGauge(ctx, spec as unknown as Parameters<typeof drawGauge>[1], box, u, e)
      break
    case 'barGauge':
      drawBarGauge(ctx, spec as unknown as Parameters<typeof drawBarGauge>[1], box, u, e)
      break
    case 'stat':
      drawStat(ctx, spec as unknown as Parameters<typeof drawStat>[1], box, u, e)
      break
    case 'sparkline':
      drawSparkline(ctx, spec as unknown as Parameters<typeof drawSparkline>[1], box, u, e)
      break
    default: {
      // data.kind 是数据种类（progress），进度条自己的样式写在 data.style：ring / bar / spinner
      const style = (raw as { style?: string }).style
      drawProgress(ctx, { ...(spec as object), kind: style === 'bar' || style === 'spinner' ? style : 'ring' } as Parameters<typeof drawProgress>[1], box, u, e)
    }
  }
}

function drawLoaderLayer(d: Draw): void {
  const { env, ev, bw, bh } = d
  const kind = String((d.layer as { loader?: string }).loader ?? 'ballPulse')
  drawLoader(env.ctx, LOADER_KINDS[kind] ? kind : 'ballPulse', {
    T: env.progress * env.clipSec,
    S: Math.min(Math.abs(bw), Math.abs(bh)),
    color: ev.S('color', ev.S('fill', '#FFFFFF')),
    color2: ev.has('color2') ? ev.S('color2', '#FFFFFF') : undefined,
    speed: ev.N('speed', 1)
  })
}

// ── 文字：逐字动画 / 自动换行 / 适配 / 路径文字 / 计数器 ─────────────────

function textStyleOf(d: Draw, size: number): TextStyle {
  const { ev, env } = d
  const maxW = ev.has('maxWidth') ? ev.N('maxWidth', 0) * env.w : undefined
  const wrap = ev.S('wrap', maxW ? 'balanced' : 'none')
  return {
    size,
    weight: Math.round(ev.N('weight', 700)),
    family: ev.has('font') ? ev.S('font', '') : undefined,
    letterSpacing: ev.N('letterSpacing', 0),
    lineHeight: ev.N('lineHeight', 1.25),
    align: ev.S('align', 'center') as TextStyle['align'],
    maxWidth: maxW,
    wrap: wrap === 'greedy' || wrap === 'balanced' || wrap === 'none' ? wrap : 'balanced',
    maxLines: ev.has('maxLines') ? Math.round(ev.N('maxLines', 2)) : undefined,
    // 缩到 0.6× 还放不下时截成「…」（来源角标这类一行字：宁可截尾也不换行溢出底板）
    ellipsis: ev.B('ellipsis', false),
    markup: ev.B('rich', true)
  } as TextStyle
}

function textPaintOf(d: Draw, box: { w: number; h: number }): TextPaint {
  const { ev, env } = d
  const fill = d.H.fillStyleOf(env, { ...d.props, fill: ev.S('fill', '#ffffff') || '#ffffff' }, 'fill', box) || '#ffffff'
  const stroke = ev.S('stroke', '')
  const sw = ev.N('strokeWidth', 0) * env.short
  const paint: TextPaint = { fill }
  if (stroke && sw > 0) {
    paint.stroke = stroke
    paint.strokeWidth = sw * 2
  }
  if (ev.has('shadowBlur') || ev.has('shadowColor')) paint.shadow = { color: ev.S('shadowColor', 'rgba(0,0,0,0.45)'), blur: ev.N('shadowBlur', 0.02) * env.short, x: ev.N('shadowX', 0) * env.short, y: ev.N('shadowY', 0.008) * env.short }
  else if (ev.N('glow', 0) > 0) paint.shadow = { color: ev.S('glowColor', '') || ev.S('fill', '#ffffff'), blur: ev.N('glow', 0) * env.short }
  if (ev.has('accent')) paint.accent = ev.S('accent', '#FFD23F')
  if (ev.has('marker')) paint.marker = ev.S('marker', '')
  if (ev.has('underline')) paint.underline = ev.S('underline', '')
  return paint
}

function drawRichText(d: Draw): void {
  const { env, ev } = d
  const text = ev.S('text', '')
  if (!text) return
  const style = textStyleOf(d, Math.max(1, ev.N('size', 0.06) * env.short))
  if (ev.B('fit', false)) {
    const box = { w: ev.N('w', 0.8) * env.w, h: ev.N('h', 0.2) * env.h }
    // fitMax：最多放大到 size 的几倍（默认 4）；1 = 只缩不放（清单类文字，条目少时不该变成大字）
    style.size = fitText(text, style, box, { max: style.size * Math.max(0.1, ev.N('fitMax', 4)) })
    if (!style.maxWidth && style.wrap !== 'none') style.maxWidth = box.w
  }
  const L = layoutText(text, style)
  const anim = (d.layer as { animate?: TextAnim }).animate
  const poses = anim ? textPoses(L, anim, { t: env.progress * env.clipSec, clipSec: env.clipSec, enterAt: d.delay * env.clipSec }) : undefined
  const ctx = env.ctx
  const blur = ev.N('blur', 0) * env.short + d.extraBlur + d.mods.blur
  if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`
  applyWipe(ctx, d.mods, L.width, L.height, env.short, true, env.w, env.h)
  drawTextLayout(ctx, L, textPaintOf(d, { w: L.width, h: L.height }), poses)
}

function drawTextPath(d: Draw): void {
  const { env, ev, bw, bh } = d
  const text = ev.S('text', '')
  const dd = d.layer.d
  if (!text || !dd) return
  const m = measurePath(boxPath(dd, bw, bh))
  const style = textStyleOf(d, Math.max(1, ev.N('size', 0.05) * env.short))
  const anim = (d.layer as { animate?: TextAnim }).animate
  const poses = anim ? textPoses(layoutText(text.replace(/\n/g, ' '), { ...style, maxWidth: undefined, wrap: 'none' }), anim, { t: env.progress * env.clipSec, clipSec: env.clipSec, enterAt: d.delay * env.clipSec }) : undefined
  applyLook(env.ctx, ev, env.short, d.extraBlur + d.mods.blur)
  textOnPath(env.ctx, text, m, style, textPaintOf(d, { w: bw, h: bh }), {
    startOffset: ev.N('startOffset', 0) * m.length,
    align: ev.S('align', 'left') as 'left' | 'center' | 'right',
    rotate: ev.S('orient', 'chord') as 'chord' | 'tangent' | 'none',
    loop: ev.B('loop', false)
  }, poses)
}

/**
 * 计数器：from → to 按缓动走（start / dur 秒），数字按 format 格式化（万 / 亿、前后缀）。
 * style:'roll' / 'odometer' = 数字滚轮；否则交给旧文字渲染（与普通文字同一套描边 / 阴影）。
 */
function drawCounter(d: Draw): void {
  const { env, ev, layer } = d
  const L = layer as LayerShape & { format?: NumberFormat; style?: string }
  const from = ev.N('from', 0)
  const to = ev.N('to', 100)
  const u = drawOnU(d, 0.1, 1.2)
  const e = easeFn(ev.S('ease', 'expo.out'))(u)
  const fmt: NumberFormat = L.format ?? {}
  if (L.style === 'roll' || L.style === 'odometer') {
    const style = textStyleOf(d, Math.max(1, ev.N('size', 0.08) * env.short))
    applyLook(env.ctx, ev, env.short, d.extraBlur + d.mods.blur)
    drawOdometer(env.ctx, formatNumber(to, fmt), e, style, textPaintOf(d, { w: style.size * 4, h: style.size }), { seed: env.seed, mode: L.style })
    return
  }
  const textLayer: LayerShape = { type: 'text', props: { ...strip(layer, d.ec, 0, true, d.H).props, text: countText(from, to, e, fmt) } }
  d.H.paintLayer(env, textLayer, true, 0, 0, d.key)
}

/** 爆发：mo.js Burst，从中心向外放射飞出一圈小元素（子图层当粒子形状；没有子图层就画圆点） */
function drawBurst(d: Draw): void {
  const { env, ev, layer } = d
  const raw = frameObj(((layer as { burst?: BurstSpec }).burst ?? {}) as BurstSpec & { radius?: readonly [number, number] }, d.ec, 'burst')
  const S = env.short
  const r = raw.radius ?? [0, 0.12]
  const spec: BurstSpec = { ...raw, radius: [r[0] * S, r[1] * S], radiusX: raw.radiusX ? [raw.radiusX[0] * S, raw.radiusX[1] * S] : undefined, radiusY: raw.radiusY ? [raw.radiusY[0] * S, raw.radiusY[1] * S] : undefined, seed: raw.seed ?? env.seed }
  const u = drawOnU(d, 0, 0.8)
  if (u <= 0) return
  const ctx = env.ctx
  const dot = Math.max(1, ev.N('dot', 0.012) * S)
  const kids = layer.children ?? []
  for (const p of burstParticles(spec, u)) {
    if (p.opacity <= 0.002 || Math.abs(p.scale) < 1e-3) continue
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(p.angle)
    ctx.scale(p.scale, p.scale)
    ctx.globalAlpha *= p.opacity
    if (kids.length) kids.forEach((child, i) => d.H.paintLayer(env, child, true, 0, p.i, `${d.key}/b${p.i}/${child.id ?? i}`))
    else {
      ctx.fillStyle = evalStr(layer.props?.fill, '#FFD23F', { ...d.ec, index: p.i }, 'fill')
      ctx.beginPath()
      ctx.arc(0, 0, dot, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}

// ── 子图层（秒级错开） ───────────────────────────────────────────────

/** 对象写法的 stagger（秒）：{ each | amount, from, grid, ease, … } → 每个子图层的延迟（进度） */
function childDelays(layer: LayerShape, n: number, clipSec: number): number[] {
  const st = layer.stagger
  if (typeof st === 'number') return Array.from({ length: n }, (_, i) => i * st)
  if (!st || typeof st !== 'object') return Array.from({ length: n }, () => 0)
  return distribute(st as StaggerSpec, n).map((s) => toP(s, clipSec))
}

function drawChildren(d: Draw): void {
  const kids = d.layer.children ?? []
  if (!kids.length) return
  const ctx = d.env.ctx
  ctx.save()
  // 子图层画之前清掉本层阴影（与旧实现一致），clip 形状裁住子图层
  ctx.shadowColor = 'rgba(0,0,0,0)'
  if (d.ev.B('clip', false) && (d.layer.type === 'rect' || d.layer.type === 'ellipse' || d.layer.type === 'shape')) {
    const g = geometry(d.layer, d.ev, d.ec, d.bw, d.bh, d.env.short)
    if (g) ctx.clip(g.path)
  }
  const delays = childDelays(d.layer, kids.length, d.ec.clipSec)
  kids.forEach((child, i) => d.H.paintLayer(d.env, child, true, d.delay + delays[i], i, `${d.key}/${child.id ?? i}`))
  ctx.restore()
}

// ── 遮罩 / 蒙版 ─────────────────────────────────────────────────────

interface MaskDef {
  d?: string
  shape?: string
  props?: Props
  mode?: MaskSpec['mode']
  inverted?: boolean
  feather?: number
  expand?: number
  opacity?: number
}

/** 遮罩形状：局部坐标（原点 = 图层中心）；x / y 是偏移（画面比例），尺寸规则同图层（size / w / h） */
function maskPaths(d: Draw, ctx: CanvasRenderingContext2D): MaskSpec[] {
  const masks = (d.layer as { masks?: MaskDef[] }).masks ?? []
  const S = d.env.short
  const k = devScale(ctx)
  return masks.map((m) => {
    const ev = evaluator(m.props ?? {}, d.ec)
    const size = ev.has('size') ? ev.N('size', 0.2) * S : null
    const mw = size ?? (ev.has('w') ? ev.N('w', 0.2) * d.env.w : d.bw)
    const mh = size ?? (ev.has('h') ? ev.N('h', 0.1) * d.env.h : d.bh)
    let path: PathData
    if (m.d) path = boxPath(m.d, d.bw, d.bh)
    else {
      const kind = resolveShapeKind(m.shape ?? 'rect') ?? 'rect'
      path = shapePath(kind, shapeParams(kind, ev), { w: mw, h: mh }, S, { t: d.ec.progress * d.ec.clipSec })
    }
    const a = (ev.N('rotate', 0) * Math.PI) / 180
    const sc = ev.N('scale', 1)
    const tx = ev.N('x', 0) * d.env.w
    const ty = ev.N('y', 0) * d.env.h
    path = transformPath(path, { a: Math.cos(a) * sc, b: Math.sin(a) * sc, c: -Math.sin(a) * sc, d: Math.cos(a) * sc, e: tx, f: ty })
    return { path: toPath2D(path), mode: m.mode, inverted: m.inverted, feather: (m.feather ?? 0) * S * k, expand: (m.expand ?? 0) * S, opacity: m.opacity }
  })
}

// ── 分发 ────────────────────────────────────────────────────────────

const IDENT: LegacyMods = { opacity: 1, dx: 0, dy: 0, scale: 1, scaleX: 1, rotate: 0, blur: 0, wipe: 1, wipeDir: null, reveal: 1, draw: 1 }

const isRich = (d: Draw): boolean => Boolean((d.layer as { animate?: unknown }).animate) || ['wrap', 'fit', 'rich', 'maxLines'].some((k) => d.ev.has(k))
const hasGeom = (d: Draw): boolean => {
  const L = d.layer as LayerShape & { modifiers?: unknown[]; morph?: unknown }
  return Boolean(L.modifiers?.length) || (Boolean(L.morph) && d.ev.has('morph')) || ['trimStart', 'trimEnd', 'trimOffset'].some((k) => d.ev.has(k))
}

/** 这一层的内容由新渲染器自己画（否则交回旧实现） */
function ownDrawn(d: Draw): boolean {
  const t = d.layer.type
  if (NEW_TYPES.has(t)) return true
  if (t === 'text') return isRich(d)
  return VECTOR_TYPES.has(t) && hasGeom(d)
}

function drawContent(d: Draw, own: boolean): void {
  if (!own) {
    // 旧图层：剥掉已处理的字段交回旧实现（对象写法的 stagger 由这里画子图层）
    const stagObj = typeof d.layer.stagger === 'object'
    d.H.paintLayer(d.env, strip(d.layer, d.ec, d.extraBlur / Math.max(1, d.env.short), stagObj, d.H), true, d.delay, d.ec.index, d.key)
    if (stagObj) drawChildren(d)
    return
  }
  switch (d.layer.type) {
    case 'particles':
      return drawParticlesLayer(d)
    case 'background':
      return drawBackgroundLayer(d)
    case 'annotation':
      return drawAnnotationLayer(d)
    case 'chart':
      return drawChartLayer(d)
    case 'data':
      return drawDataLayer(d)
    case 'loader':
      return drawLoaderLayer(d)
    case 'counter':
      return drawCounter(d)
    case 'textPath':
      return drawTextPath(d)
    case 'burst':
      return drawBurst(d)
    case 'repeater':
      return drawChildren(d)
    case 'text':
      return drawRichText(d)
    case 'handText':
      return drawHandTextLayer(d)
    default:
      drawVector(d)
      drawChildren(d)
  }
}

// ── 笔画艺术字（handLetter.ts）──────────────────────────────────────

const pick = <T extends string>(list: readonly T[], v: string, def: T): T => ((list as readonly string[]).includes(v) ? (v as T) : def)

/** 图层属性 → 笔画艺术字参数（长度单位：size 相对短边，其余笔画量是 em 比例） */
function handSpecOf(layer: LayerShape, ev: Ev, S: number, seed: number): HandTextSpec {
  const L = layer as LayerShape & { style?: string; d?: string; seed?: number }
  return handSpec({
    text: ev.S('text', ''),
    d: L.d ?? '',
    size: Math.max(0.002, ev.N('size', 0.12)) * S,
    style: pick<HandStyle>(HAND_STYLES, ev.S('style', L.style ?? 'brush'), 'brush'),
    fill: ev.S('fill', '#111111') || '#111111',
    fill2: ev.S('fill2', ''),
    palette: parsePalette(ev.S('palette', '')),
    paletteMode: ev.S('paletteMode', 'char') === 'stroke' ? 'stroke' : 'char',
    weight: ev.N('weight', 1),
    jitter: ev.N('jitter', 0.004),
    messy: ev.N('messy', 0),
    wave: ev.N('wave', 0),
    slant: ev.N('slant', 0),
    taper: ev.N('taper', 0.85),
    dry: ev.N('dry', 0.35),
    spacing: ev.N('spacing', ev.N('letterSpacing', 0.02)),
    lineHeight: ev.N('lineHeight', 1.12),
    vertical: ev.B('vertical', false),
    align: pick(['left', 'center', 'right'] as const, ev.S('align', 'center'), 'center'),
    edge: ev.S('edge', ''),
    edgeWidth: ev.N('edgeWidth', 0.05),
    depth: ev.N('depth', 0),
    depthColor: ev.S('depthColor', ''),
    depthAngle: ev.N('depthAngle', 45),
    dots: pick<HandDot>(HAND_DOTS, ev.S('dots', 'none'), 'none'),
    decorColor: ev.S('decorColor', ''),
    swoosh: ev.B('swoosh', false),
    swooshColor: ev.S('swooshColor', ''),
    reveal: pick<HandReveal>(HAND_REVEALS, ev.S('reveal', 'stroke'), 'stroke'),
    seed: L.seed ?? seed,
    boil: ev.N('boil', 0),
    glow: 0,
    glowColor: ''
  })
}

function drawHandTextLayer(d: Draw): void {
  const { env, ev } = d
  const spec = handSpecOf(d.layer, ev, env.short, env.seed)
  if (!spec.text.trim() && !spec.d.trim()) return
  // 书写进度：write（0..1，可打关键帧）优先；否则 start 秒起、dur 秒写完（默认按笔画数估）
  const write = ev.has('write') ? clamp01(ev.N('write', 1)) : drawOnU(d, 0, handWriteSeconds(spec.text, spec.d))
  applyLook(env.ctx, ev, env.short, d.extraBlur + d.mods.blur)
  applyWipe(env.ctx, d.mods, d.bw, d.bh, env.short, false, env.w, env.h)
  paintHandText(env.ctx, spec, { write, time: d.ec.progress * d.ec.clipSec })
}

interface MotionPathDef {
  d: string
  orient?: boolean
  offsetDeg?: number
  loop?: boolean
}

/** 路径运动的路径：画面坐标 0..100；嵌套图层相对父级中心（50,50 = 父级原点） */
function framePath(d: string, w: number, h: number, nested: boolean): PathData {
  return transformPath(parsePath(d), { a: w / 100, b: 0, c: 0, d: h / 100, e: nested ? -w / 2 : 0, f: nested ? -h / 2 : 0 })
}

const animLayerCache = new WeakMap<LayerShape, { clip: number; layer: LayerShape }>()
/** 给旧 animMods 用的图层：旧预设的秒数换算成进度 */
function animLayer(layer: LayerShape, clipSec: number): LayerShape {
  const hit = animLayerCache.get(layer)
  if (hit && hit.clip === clipSec) return hit.layer
  const out = { ...layer, enter: legacyAnim(layer.enter, true, clipSec), exit: legacyAnim(layer.exit, false, clipSec) }
  animLayerCache.set(layer, { clip: clipSec, layer: out })
  return out
}

/** 估一个元件框：文字按字号和字数，加载动画缺省 0.12S，其余同旧规则（size 优先，w / h 各自相对画面） */
function elementBox(layer: LayerShape, ev: Ev, env: PaintEnv): [number, number] {
  const S = env.short
  if (layer.type === 'handText' && !ev.has('w')) {
    const m = measureHandText(handSpecOf(layer, ev, S, env.seed))
    return [Math.max(S * 0.05, m.w), Math.max(S * 0.05, m.h)]
  }
  const isText = layer.type === 'text' || layer.type === 'counter'
  if (isText && !ev.has('w')) {
    const size = ev.N('size', layer.type === 'counter' ? 0.08 : 0.06) * S
    const lines = (layer.type === 'counter' ? '00000' : ev.S('text', '')).split('\n')
    const longest = Math.max(1, ...lines.map((l) => [...l].length))
    return [Math.min(env.w * 0.95, Math.max(size, longest * size * 0.95)), size * 1.25 * lines.length]
  }
  // 路径文字的 size 是字号，路径框只看 w / h
  if (layer.type === 'textPath') return [ev.N('w', 0.8) * env.w, ev.N('h', 0.3) * env.h]
  if (ev.has('size') && !isText) return [ev.N('size', 0) * S, ev.N('size', 0) * S]
  if (layer.type === 'loader' && !ev.has('w')) return [0.12 * S, 0.12 * S]
  return [ev.N('w', 0.2) * env.w, ev.N('h', 0.1) * env.h]
}

function paintCore(env: PaintEnv, layer: LayerShape, nested: boolean, delay: number, index: number, key: string, H: LegacyHelpers): void {
  const ec: EvalCtx = { progress: env.progress, values: env.values, clipSec: env.clipSec, seed: env.seed, index, key }
  const prev = H.setEC(ec)
  const ctx = env.ctx
  try {
    const props = (layer.props ?? {}) as Props
    const ev = evaluator(props, ec)
    if (!ev.B('visible', true)) return
    const S = env.short
    const [bw, bh] = elementBox(layer, ev, env)
    const draw: Draw = { env, layer, props, ev, ec, bw, bh, mods: IDENT, extraBlur: 0, delay, key, H }
    const own = ownDrawn(draw)
    const anim = own ? H.animMods(env, animLayer(layer, env.clipSec), delay) : IDENT
    // 属性面板里这个元件的调整（见 motionDocElements.ts）。叠在动画之上；IDENT 是共用常量，不能就地改
    const el = elementModsOf(layer, env.values, env.w, env.h)
    const mods = el
      ? { ...anim, dx: anim.dx + el.dx, dy: anim.dy + el.dy, scale: anim.scale * el.scale, rotate: anim.rotate + el.rotate, opacity: anim.opacity * el.opacity }
      : anim
    const ew = Math.abs(bw) || S * 0.3
    const eh = Math.abs(bh) || S * 0.3
    const pose = layerPose(layer, ec, delay, { ew, eh, S, W: env.w, H: env.h }, H)
    const opacity = clamp01(ev.N('opacity', 1) * mods.opacity * (pose ? pose.opacity : 1))
    if (opacity <= 0.001) return
    ctx.save()
    try {
      ctx.globalAlpha *= opacity
      const blendName = ev.S('blend', '')
      const native = blendName ? nativeBlend(blendName) : null
      if (native) ctx.globalCompositeOperation = native
      const emulated = blendName && !native && resolveBlend(blendName) ? blendName : ''
      if (layer.type !== 'background') {
        let cx = ev.N('x', nested ? 0 : 0.5) * env.w + mods.dx
        let cy = ev.N('y', nested ? 0 : 0.5) * env.h + mods.dy
        let orient = 0
        const mp = (layer as { motionPath?: MotionPathDef }).motionPath
        if (mp?.d) {
          const f = followPath(measurePath(framePath(mp.d, env.w, env.h, nested)), ev.N('pathT', 0), { orient: mp.orient ?? false, offsetDeg: mp.offsetDeg ?? 0, loop: mp.loop })
          cx = f.x + mods.dx
          cy = f.y + mods.dy
          orient = (f.angle * 180) / Math.PI
        }
        ctx.translate(cx, cy)
        const ax = ev.N('anchorX', 0) * bw
        const ay = ev.N('anchorY', 0) * bh
        if (ax || ay) ctx.translate(ax, ay)
        const rot = ev.N('rotate', 0) + mods.rotate + orient
        if (rot) ctx.rotate((rot * Math.PI) / 180)
        const sc = ev.N('scale', 1) * mods.scale
        if (sc !== 1) ctx.scale(sc, sc)
        const sx = ev.N('scaleX', 1) * mods.scaleX
        const sy = ev.N('scaleY', 1)
        if (sx !== 1 || sy !== 1) ctx.scale(sx, sy)
        const skew = ev.N('skewX', 0)
        if (skew) ctx.transform(1, 0, Math.tan((skew * Math.PI) / 180), 1, 0, 0)
        if (ax || ay) ctx.translate(-ax, -ay)
        if (pose) {
          if (!applyMgPose(ctx, { ...pose, opacity: 1, blur: 0 }, ew, eh)) return
          draw.extraBlur = pose.blur * Math.min(ew, eh)
        }
      }
      draw.mods = mods
      let paint = (c: CanvasRenderingContext2D): void => drawContent({ ...draw, env: { ...env, ctx: c } }, own)
      paint = wrap(paint, draw, env)
      if (emulated) {
        const inner = paint
        paint = (c) => drawBlended(c, emulated, inner)
      }
      paint(ctx)
    } finally {
      ctx.restore()
    }
  } finally {
    H.setEC(prev)
  }
}

type Paint = (c: CanvasRenderingContext2D) => void

interface WarpDef {
  kind: WarpSpec['kind']
  amount?: MotionDocValue
  wavelength?: MotionDocValue
  speed?: MotionDocValue
  phase?: MotionDocValue
  radius?: MotionDocValue
  axis?: 'x' | 'y'
  pole?: 'left' | 'right'
  center?: readonly [number, number]
  detail?: number
}

/** 包装：内容 → 遮罩 → 轨道蒙版 → 网格变形 → 3D（由内到外） */
function wrap(paint: Paint, d: Draw, env: PaintEnv): Paint {
  const L = d.layer as LayerShape & { masks?: MaskDef[]; matte?: { layer: LayerShape; mode?: MatteMode }; warp?: WarpDef }
  const groupish = d.layer.type === 'group' || d.layer.type === 'repeater'
  let out = paint
  if (L.masks?.length) {
    const inner = out
    out = (c) => drawMasked(c, maskPaths(d, c), inner)
  }
  if (L.matte?.layer) {
    const inner = out
    const m = L.matte
    out = (c) => drawWithMatte(c, (mc) => d.H.paintLayer({ ...env, ctx: mc }, m.layer, true, d.delay, 0, `${d.key}/matte`), inner, m.mode ?? 'alpha')
  }
  if (L.warp?.kind) {
    const inner = out
    const w = L.warp
    out = (c) => {
      const n = (v: MotionDocValue | undefined, k: string): number | undefined => (v === undefined ? undefined : evalNum(v, 0, d.ec, `warp.${k}`))
      const spec: WarpSpec = { kind: w.kind, amount: n(w.amount, 'amount'), wavelength: n(w.wavelength, 'wavelength'), speed: n(w.speed, 'speed'), phase: n(w.phase, 'phase'), radius: n(w.radius, 'radius'), axis: w.axis, pole: w.pole, center: w.center, detail: w.detail }
      const box = groupish ? { x: 0, y: 0, w: c.canvas.width, h: c.canvas.height } : deviceBox(c, d.bw, d.bh, 0.2)
      drawWarped(c, inner, spec, box, d.ec.progress * d.ec.clipSec)
    }
  }
  const rx = d.ev.N('rotateX', 0)
  const ry = d.ev.N('rotateY', 0)
  const z = d.ev.N('z', 0)
  if (rx || ry || z) {
    const inner = out
    out = (c) => {
      const m = c.getTransform()
      const k = devScale(c)
      draw3D(
        c,
        inner,
        {
          rotateX: rx,
          rotateY: ry,
          z: z * env.short * k,
          perspective: d.ev.has('perspective') ? d.ev.N('perspective', 3) * env.short * k : undefined,
          cx: m.e,
          cy: m.f,
          backface: d.ev.S('backface', 'visible') === 'hidden' ? 'hidden' : 'visible'
        },
        { box: groupish ? undefined : deviceBox(c, d.bw, d.bh, 0.3) }
      )
    }
  }
  return out
}

// ── 入口：抽帧 → 重复 → 效果链 → 本体 ─────────────────────────────────

type RepeatDef = RepeaterSpec & { d?: string; points?: RepeaterSpec['points'] }

/** 重复器参数的长度（DSL 里是短边 S 的比例）换成像素 */
function repeatPx(r: RepeatDef, S: number): RepeaterSpec {
  const v2 = (p?: readonly [number, number]): [number, number] | undefined => (p ? [p[0] * S, p[1] * S] : undefined)
  const out: RepeaterSpec = { ...r }
  if (r.position) out.position = v2(r.position)
  if (r.anchor) out.anchor = v2(r.anchor)
  if (r.gap) out.gap = v2(r.gap)
  if (r.area) out.area = v2(r.area)
  for (const k of ['radius', 'radiusX', 'radiusY', 'separation', 'spacing'] as const) if (typeof r[k] === 'number') out[k] = (r[k] as number) * S
  if (r.to) out.to = { ...r.to, x: r.to.x !== undefined ? r.to.x * S : undefined, y: r.to.y !== undefined ? r.to.y * S : undefined }
  if (Array.isArray(r.points)) out.points = r.points.map((p) => [p[0] * S, p[1] * S] as [number, number])
  return out
}

const baseCache = new WeakMap<LayerShape, LayerShape>()
function repeatBase(layer: LayerShape): LayerShape {
  let b = baseCache.get(layer)
  if (!b) {
    b = { ...layer, type: layer.type === 'repeater' ? 'group' : layer.type } as LayerShape
    delete (b as { repeat?: unknown }).repeat
    baseCache.set(layer, b)
  }
  return b
}

function paintRepeated(env: PaintEnv, layer: LayerShape, nested: boolean, delay: number, index: number, key: string, H: LegacyHelpers): void {
  const ec: EvalCtx = { progress: env.progress, values: env.values, clipSec: env.clipSec, seed: env.seed, index, key }
  const ev = evaluator((layer.props ?? {}) as Props, ec)
  const r = frameObj(((layer as { repeat?: RepeatDef }).repeat ?? { mode: 'radial', count: 6, radius: 0.15 }) as RepeatDef, ec, 'repeat')
  const spec = repeatPx(r, env.short)
  const [bw, bh] = elementBox(layer, ev, env)
  const copies = repeaterCopies(spec, spec.mode === 'path' && r.d ? { path: measurePath(boxPath(r.d, bw, bh)) } : {})
  const base = repeatBase(layer)
  const cx = ev.N('x', nested ? 0 : 0.5) * env.w
  const cy = ev.N('y', nested ? 0 : 0.5) * env.h
  const ctx = env.ctx
  for (const cp of copies) {
    if (cp.opacity <= 0.002) continue
    ctx.save()
    ctx.translate(cx, cy)
    ctx.transform(cp.m[0], cp.m[1], cp.m[2], cp.m[3], cp.m[4], cp.m[5])
    ctx.translate(-cx, -cy)
    ctx.globalAlpha *= cp.opacity
    // 每份的时间偏移：整份子树按延迟晚开始（错开入场）
    const p = cp.delay ? Math.max(0, env.progress - toP(cp.delay, env.clipSec)) : env.progress
    H.paintLayer({ ...env, progress: p }, base, nested, delay, cp.i, `${key}#${cp.i}`)
    ctx.restore()
  }
}

const VALUE_KEYS = ['keys', 'wave', 'param', 'wiggle', 'noise', 'rand', 'stagger', 'cycle', 'pick', 'add']
const isValueObject = (v: unknown): boolean => Boolean(v) && typeof v === 'object' && !Array.isArray(v) && VALUE_KEYS.some((k) => k in (v as object))

/**
 * 参数对象（效果 / 修改器 / 重复器 / 爆发）里写成属性值的字段（关键帧 / 摆动 / 参数绑定…）按本帧求成常量；
 * 没有动态字段时原样返回（不复制，缓存照常命中）。
 */
function frameObj<T extends object>(obj: T, ec: EvalCtx, tag: string): T {
  let out: Record<string, unknown> | null = null
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'type' || !isValueObject(v)) continue
    const o: Record<string, unknown> = out ?? { ...(obj as Record<string, unknown>) }
    out = o
    const n = evalNum(v as MotionDocValue, Number.NaN, ec, `${tag}.${k}`)
    o[k] = Number.isFinite(n) ? n : evalStr(v as MotionDocValue, '', ec, `${tag}.${k}`)
  }
  return (out ?? obj) as T
}

function frameList<T extends object>(list: readonly T[], ec: EvalCtx, tag: string): T[] {
  return list.map((s, i) => frameObj(s, ec, `${tag}${i}`))
}

/** 新渲染器入口（旧 paintLayer 发现 needsMg 时转到这里） */
export function paintLayerMg(env: PaintEnv, layer: LayerShape, nested: boolean, delay: number, index: number, key: string, H: LegacyHelpers): void {
  // 抽帧：fps:12 = 一拍二（手绘 / 定格感）
  const fps = (layer as { fps?: number }).fps
  let e = env
  if (fps && fps > 0) {
    const T = Math.floor(env.progress * env.clipSec * fps + 1e-9) / fps
    e = { ...env, progress: clamp01(T / Math.max(1e-6, env.clipSec)) }
  }
  if ((layer as { repeat?: unknown }).repeat !== undefined || layer.type === 'repeater') {
    paintRepeated(e, layer, nested, delay, index, key, H)
    return
  }
  const effects = (layer as { effects?: EffectSpec[] }).effects
  if (effects?.length) {
    // 效果链包住整层（含变换）：运动模糊 / 拖影需要在别的时刻重画整层
    const t = e.progress * e.clipSec
    const ec: EvalCtx = { progress: e.progress, values: e.values, clipSec: e.clipSec, seed: e.seed, index, key }
    drawWithEffects(e.ctx, frameList(effects, ec, 'fx'), { S: e.short, t, p: e.progress, clipSec: e.clipSec, seed: e.seed, fps: 30 }, (c, dt) =>
      paintCore({ ...e, ctx: c, progress: clamp01(e.progress + toP(dt, e.clipSec)) }, layer, nested, delay, index, key, H)
    )
    return
  }
  paintCore(e, layer, nested, delay, index, key, H)
}

// ── 校验（中文，给 AI 纠错用） ───────────────────────────────────────

const DATA_KINDS = ['progress', 'gauge', 'barGauge', 'stat', 'sparkline']

/** 一层上新字段的问题（名字不存在、参数越界…）；here = 路径前缀 */
export function mgLayerIssues(layer: LayerShape, here: string, H: LegacyHelpers): string[] {
  const out: string[] = []
  const L = layer as LayerShape & Record<string, unknown>
  const push = (list: string[]): void => {
    for (const m of list) out.push(`${here}：${m}`)
  }
  const presetCheck = (spec: AnimSpec | undefined, kind: 'enter' | 'exit'): void => {
    if (!spec) return
    const s = spec as AnimX
    if (s.xyz !== undefined) return
    if (!s.preset) {
      out.push(`${here}.${kind} 要写 preset（预设名）或 xyz（组合写法，如 "fade up small"）`)
      return
    }
    if (H.legacyPresets.has(s.preset)) return
    const msg = poseIssue(kind, s.preset)
    if (msg) out.push(`${here}.${kind}：${msg}`)
  }
  presetCheck(layer.enter, 'enter')
  presetCheck(layer.exit, 'exit')
  const lp = typeof L.loop === 'string' ? { preset: L.loop as string } : (L.loop as { preset?: string } | undefined)
  if (lp) {
    const msg = lp.preset ? poseIssue('attention', lp.preset) : '循环要写 preset（循环强调预设名，如 pulse / float / heartBeat）'
    if (msg) out.push(`${here}.loop：${msg}`)
  }
  if (L.effects !== undefined) push(effectIssues(L.effects))
  if (L.warp !== undefined) push(warpIssues(L.warp))
  if (L.repeat !== undefined) push(repeaterIssues(Object.fromEntries(Object.entries(L.repeat as object).filter(([k]) => k !== 'd'))))
  if (L.modifiers !== undefined) push(modifierIssues(L.modifiers))
  if (L.animate !== undefined) push(textAnimIssues(L.animate))
  switch (layer.type) {
    case 'shape':
      if (!resolveShapeKind(String(L.shape ?? ''))) out.push(`${here}.shape「${String(L.shape)}」不存在；可用：${Object.keys(SHAPE_KINDS).join(' ')}`)
      break
    case 'particles':
      push(particleIssues({ ...((L.particles as object) ?? {}), ...(L.preset ? { preset: L.preset } : {}) }))
      break
    case 'background':
      push(backgroundIssues(String(L.preset ?? 'gradient'), L.params))
      break
    case 'annotation':
      push(annotationIssues(String(L.kind ?? 'underline')))
      break
    case 'chart':
      if (!L.chart) out.push(`${here}：chart 图层要有 chart 字段，例如 { "type": "bar", "data": [{ "label": "一月", "value": 30 }] }`)
      else push(chartIssues(L.chart))
      break
    case 'data':
      if (!DATA_KINDS.includes(String((L.data as { kind?: string } | undefined)?.kind ?? 'progress'))) out.push(`${here}.data.kind 只能是 ${DATA_KINDS.join(' / ')}`)
      break
    case 'loader':
      if (!LOADER_KINDS[String(L.loader ?? 'ballPulse')]) out.push(`${here}.loader「${String(L.loader)}」不存在；可用：${Object.keys(LOADER_KINDS).join(' ')}`)
      break
    case 'textPath':
      if (!layer.d) out.push(`${here}：textPath 要有 d（SVG 路径，0..100 的图层框坐标）`)
      break
    case 'handText': {
      const props = (layer.props ?? {}) as Record<string, unknown>
      const style = typeof props.style === 'string' ? props.style : typeof L.style === 'string' ? L.style : 'brush'
      if (!(HAND_STYLES as readonly string[]).includes(style)) out.push(`${here}.style「${style}」不存在；笔刷只有：${HAND_STYLES.join(' / ')}`)
      if (typeof props.dots === 'string' && !(HAND_DOTS as readonly string[]).includes(props.dots)) out.push(`${here}.props.dots「${props.dots}」不存在；可用：${HAND_DOTS.join(' / ')}`)
      if (typeof props.reveal === 'string' && !(HAND_REVEALS as readonly string[]).includes(props.reveal)) out.push(`${here}.props.reveal「${props.reveal}」不存在；可用：${HAND_REVEALS.join(' / ')}`)
      if (props.text === undefined && !layer.d) out.push(`${here}：handText 要有 props.text（文字）或 d（自定义笔画 SVG 路径，0..100 框）`)
      break
    }
  }
  return out
}
