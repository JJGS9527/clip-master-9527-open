/**
 * `fx-color`（基础调色）的扩展参数：曝光、影调分区、色调（绿–品）、自然饱和度、RGB 曲线。
 *
 * ## 为什么扩展在 fx-color 上，而不是另起一个效果
 *
 * 自动校色（project-schema 的 `autoGrade`）的正向模型就是 fx-color 那五个参数的串行公式。
 * 新增参数全部是「默认值 = 恒等变换」，并且排在原有五步之外 —— 自动校色写进去的五个值
 * 含义一分不变，用户在同一条调色层上还能接着手调曲线、分区，不用再叠第二层效果。
 *
 * ## 运算顺序（CPU 与 GL 必须逐式一致）
 *
 * ```
 * 0. c *= 2^exposure                               曝光（乘法，最先做）
 * 1. c = (c - 0.5) * contrast + 0.5 + brightness   ─┐
 * 2. c = clamp(c) ^ (1/gamma)                       │ 原有五步，自动校色的正向模型
 * 3. c = luma + (c - luma) * saturation             │
 * 4. r += temp*0.18; b -= temp*0.18               ─┘
 * 5. 色调：g -= tint*0.12; r,b += tint*0.06         正数偏品红，负数偏绿
 * 6. 影调分区：按亮度权重加 高光/阴影/白场/黑场
 * 7. 自然饱和度：越不饱和的颜色加得越多，肤色区域打折（口播保肤色）
 * 8. RGB 曲线：先总曲线，再各通道曲线（单调三次插值，不会出现曲线打结）
 * ```
 */

import { numParam, type MotionValues } from './motionParams'

/** 曲线控制点的横坐标（输入亮度） */
export const CURVE_XS = [0, 0.25, 0.5, 0.75, 1] as const
const CURVE_SUFFIX = ['0', '25', '50', '75', '100'] as const
export const CURVE_CHANNELS = ['M', 'R', 'G', 'B'] as const
export type CurveChannel = (typeof CURVE_CHANNELS)[number]

/** 曲线参数名：`curveM0` `curveR50` …（M = 总曲线 / RGB 共用） */
export function curveKey(channel: CurveChannel, index: number): string {
  return `curve${channel}${CURVE_SUFFIX[index]}`
}

export const CURVE_CHANNEL_LABEL: Record<CurveChannel, string> = {
  M: '总曲线',
  R: '红曲线',
  G: '绿曲线',
  B: '蓝曲线'
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

/** 读某条曲线的 5 个输出值（缺省 = 对角线，即不改） */
export function curvePoints(values: MotionValues, channel: CurveChannel): number[] {
  return CURVE_XS.map((x, index) => clamp01(numParam(values, curveKey(channel, index), x)))
}

export function isIdentityCurve(ys: number[]): boolean {
  return ys.every((y, index) => Math.abs(y - (CURVE_XS[index] as number)) < 1e-4)
}

/**
 * Fritsch–Carlson 单调三次插值的切线。
 *
 * 用它而不是普通样条：控制点单调时插出来的曲线也保证单调，
 * 不会出现「把中间点往上拉，暗部反而变亮又变暗」的打结 —— 那在画面上是色调反转。
 */
export function monotoneTangents(ys: number[]): number[] {
  const n = ys.length
  const h = 1 / (n - 1)
  const delta: number[] = []
  for (let i = 0; i < n - 1; i += 1) delta.push(((ys[i + 1] as number) - (ys[i] as number)) / h)
  const m: number[] = new Array(n).fill(0)
  m[0] = delta[0] as number
  m[n - 1] = delta[n - 2] as number
  for (let i = 1; i < n - 1; i += 1) {
    const a = delta[i - 1] as number
    const b = delta[i] as number
    m[i] = a * b <= 0 ? 0 : (a + b) / 2
  }
  for (let i = 0; i < n - 1; i += 1) {
    const d = delta[i] as number
    if (Math.abs(d) < 1e-9) {
      m[i] = 0
      m[i + 1] = 0
      continue
    }
    const alpha = (m[i] as number) / d
    const beta = (m[i + 1] as number) / d
    const s = alpha * alpha + beta * beta
    if (s > 9) {
      const tau = 3 / Math.sqrt(s)
      m[i] = tau * alpha * d
      m[i + 1] = tau * beta * d
    }
  }
  return m
}

/** Hermite 求值。和 GL 着色器里的 `evalCurve` 逐式一致 */
export function evalCurve(x: number, ys: number[], ms: number[]): number {
  const v = clamp01(x)
  const seg = Math.min(Math.floor(v * 4), 3)
  const t = v * 4 - seg
  const h = 0.25
  const y0 = ys[seg] as number
  const y1 = ys[seg + 1] as number
  const m0 = ms[seg] as number
  const m1 = ms[seg + 1] as number
  const t2 = t * t
  const t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1
}

export type ColorGradeExtra = {
  exposure: number
  tint: number
  highlights: number
  shadows: number
  whites: number
  blacks: number
  vibrance: number
  curves: Record<CurveChannel, { ys: number[]; ms: number[] }>
  curvesActive: boolean
  /** 5–8 步是不是全都是恒等（是的话 CPU 侧整段跳过） */
  identity: boolean
}

export function readColorGradeExtra(values: MotionValues): ColorGradeExtra {
  const curves = {} as Record<CurveChannel, { ys: number[]; ms: number[] }>
  let curvesActive = false
  for (const channel of CURVE_CHANNELS) {
    const ys = curvePoints(values, channel)
    if (!isIdentityCurve(ys)) curvesActive = true
    curves[channel] = { ys, ms: monotoneTangents(ys) }
  }
  const extra = {
    exposure: Math.min(3, Math.max(-3, numParam(values, 'exposure', 0))),
    tint: Math.min(1, Math.max(-1, numParam(values, 'tint', 0))),
    highlights: Math.min(1, Math.max(-1, numParam(values, 'highlights', 0))),
    shadows: Math.min(1, Math.max(-1, numParam(values, 'shadows', 0))),
    whites: Math.min(1, Math.max(-1, numParam(values, 'whites', 0))),
    blacks: Math.min(1, Math.max(-1, numParam(values, 'blacks', 0))),
    vibrance: Math.min(1, Math.max(-1, numParam(values, 'vibrance', 0))),
    curves,
    curvesActive
  }
  const identity =
    extra.tint === 0 &&
    extra.highlights === 0 &&
    extra.shadows === 0 &&
    extra.whites === 0 &&
    extra.blacks === 0 &&
    extra.vibrance === 0 &&
    !curvesActive
  return { ...extra, identity }
}

/** 影调分区的四个权重（按亮度），和 GL 侧 `toneWeights` 一致 */
export function toneDelta(luma: number, extra: ColorGradeExtra): number {
  const shadowW = clamp01(1 - luma / 0.5) ** 2
  const highlightW = clamp01((luma - 0.5) / 0.5) ** 2
  const blackW = clamp01(1 - luma / 0.25) ** 2
  const whiteW = clamp01((luma - 0.75) / 0.25) ** 2
  return (
    extra.shadows * 0.25 * shadowW +
    extra.highlights * 0.25 * highlightW +
    extra.blacks * 0.15 * blackW +
    extra.whites * 0.15 * whiteW
  )
}

/**
 * 自然饱和度的放大系数。
 *
 * 越不饱和的颜色加得越多；正向加饱和时**肤色区域打 35 折**（r > g > b 的暖色区）——
 * 口播的主体是人脸，普通饱和度一拉脸就发橙发黄，自然饱和度要避开这个坑。
 */
export function vibranceFactor(r: number, g: number, b: number, vibrance: number): number {
  if (vibrance === 0) return 1
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  const sat = mx - mn
  if (vibrance < 0) return 1 + vibrance
  const skin = clamp01((r - g) * 4) * clamp01((g - b) * 4)
  return 1 + vibrance * (1 - sat) * (1 - 0.65 * skin)
}

/** CPU 侧用的曲线查表（总曲线 ∘ 通道曲线），1024 级 */
export function buildCurveLuts(extra: ColorGradeExtra): [Float32Array, Float32Array, Float32Array] {
  const size = 1024
  const make = (channel: CurveChannel): Float32Array => {
    const lut = new Float32Array(size)
    const master = extra.curves.M
    const own = extra.curves[channel]
    for (let i = 0; i < size; i += 1) {
      const x = i / (size - 1)
      lut[i] = evalCurve(evalCurve(x, master.ys, master.ms), own.ys, own.ms)
    }
    return lut
  }
  return [make('R'), make('G'), make('B')]
}
