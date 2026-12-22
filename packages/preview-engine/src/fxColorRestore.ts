import { boolParam, numParam, strParam, type MotionValues } from './motionParams'

/**
 * 色彩还原（fx-fade-color）。
 *
 * ## 要做成的样子（参考卡点片逐帧量出来的）
 *
 * 每段画面一进来是黑白的，1.5～1.7 秒回到全彩，然后一直彩色到切走。回彩不是一条硬边：
 * - **颜色整体回来**：暗部、主体的饱和度在前七成时间里线性回来，亮度不变；
 * - **第一波扫光扫亮部**（天空这类）：扫到之前亮部往白里洗，扫光处是一片发光的像素格，
 *   扫过的地方立刻是满色；
 * - **第二波点亮暗部 / 中间调**：一格一格像 LED 一样亮起来（颜色是画面自己的颜色拉满亮度，
 *   格心发白、格间带本色光晕），再退掉；
 * - 两波之间，亮暗交界（物体轮廓）上一直闪着小亮格。
 *
 * ## 旧版错在哪
 *
 * - 颜色只在扫光扫过的地方回来（灰 / 彩一刀切），参考片是整幅一起回彩；
 * - 还原铺满整个效果条，效果条 5 秒就 5 秒才还原完，而且进度最多到 (N-1)/N、噪声又夹了边，
 *   最后总剩一小块没还原；效果条压着好几段画面时只还原一次；
 * - 装饰只画在灰的那一侧（扫过就 continue），颜色是写死的两种；
 * - 噪声按绝对像素算，缩略图和成片两个样；「按亮度」读的是已经改写过的像素；
 * - 每像素闭包 + 字符串比较 + sin 哈希 + exp / pow，又没有 GL 版，一帧上百毫秒。
 *
 * ## 这个文件
 *
 * CPU（effects.ts 的 applyColorRestoreBox → colorRestorePixels）和 GPU（gl/glEffects.ts）共用：
 * 参数解析、计时、整数哈希、先后（τ）的取法、风格矩阵、全部常数都在这里；着色器逐式照抄
 * colorRestorePixels，常数由 COLOR_RESTORE_GLSL_CONSTS 从同一张表生成。
 * 随机数用 32 位整数哈希（不用 sin 哈希：float32 的 sin 在大参数下和 float64 对不上，
 * 同一格在 GPU / CPU 上会亮灭相反）。
 */

export const CR_REVEALS = [
  'sweep',
  'sweep-r',
  'sweep-d',
  'sweep-u',
  'diagonal',
  'diagonal-r',
  'radial',
  'radial-in',
  'luma',
  'random',
  'cloud',
  'blocks',
  'ripple',
  'spiral',
  'cross',
  'blinds'
] as const

export const CR_STYLES = ['bw', 'sepia', 'cold', 'warm', 'faded', 'noir', 'retro', 'silver', 'dark', 'duotone'] as const

export const CR_EDGES = ['none', 'glow', 'starlight', 'hearts', 'bokeh', 'sparkle', 'pixels', 'mosaic', 'fire', 'grid'] as const

/** 还原方式 / 边缘样式编号（着色器里按编号分支） */
export const CR_REVEAL_LUMA = 8
export const CR_REVEAL_CLOUD = 10
export const CR_REVEAL_BLOCKS = 11
export const CR_REVEAL_BLINDS = 15
export const CR_EDGE_GRID = 9

/**
 * 全部常数（u = 还原窗口内进度 0~1）。TS 与 GLSL 共用这一张表。
 */
export const CR_K = {
  /** 第一波（亮部）从 T1_START 开始，跨 T1_SPAN；不按亮度分先后时整幅一波，再多跨 T1_SPAN_FLAT */
  T1_START: 0.04,
  T1_SPAN: 0.42,
  T1_SPAN_FLAT: 0.46,
  /** 第二波（暗部 / 中间调）从 T2_START 开始，跨 T2_SPAN */
  T2_START: 0.74,
  T2_SPAN: 0.16,
  /** 亮度高于 RANK_HI 算亮部（第一波），低于 RANK_LO 算暗部（第二波） */
  RANK_LO: 0.3,
  RANK_HI: 0.55,
  /** 扫过之后颜色回满的过渡宽度（±） */
  PASS_SOFT: 0.04,
  /** 整体回彩在 u 的前 COLOR_SPAN 里走完 */
  COLOR_SPAN: 0.7,
  /** 每格错落、噪声波动的幅度 */
  ROUGH_K: 0.15,
  WAVE_K: 0.18,
  /** 泛白：亮度 WASH_LO~WASH_HI 之间渐进，往白里洗到 WASH_TO；u 的前 WASH_RAMP 里渐进来 */
  WASH_LO: 0.4,
  WASH_HI: 0.72,
  WASH_TO: 0.85,
  WASH_RAMP: 0.15,
  /** 像素格：暗格的发光带宽 ×(1 + BAND_DARK·rank)，带内 PLATEAU 以内满亮 */
  BAND_DARK: 1.0,
  PLATEAU: 0.4,
  /** 亮灭概率 ON_BASE + ON_BAND·亮度 */
  ON_BASE: 0.25,
  ON_BAND: 0.7,
  /** 热格（混高光色）概率 */
  HOT_P: 0.22,
  /**
   * 格心方块 CORE_IN~CORE_OUT（切比雪夫距离 ×2）；格内发白 WHITE_K，从 WHITE_IN 往外到 WHITE_OUT 退成本色；
   * 光晕 HALO_K；泛白区里的格纹深浅 TILE_K
   */
  CORE_IN: 0.62,
  CORE_OUT: 0.8,
  WHITE_K: 0.9,
  WHITE_IN: 0.1,
  WHITE_OUT: 1.0,
  HALO_K: 0.75,
  TILE_K: 0.12,
  /** 轮廓闪格的强度（格内亮度差大、最亮点够亮的格子，u 的中段闪） */
  SPARK: 1.0,
  /** 闪烁节拍：每秒换一批 */
  FLICK_HZ: 15
} as const

/** 着色器里的同名常数（由 CR_K 生成，保证两边一个数） */
export const COLOR_RESTORE_GLSL_CONSTS = Object.entries(CR_K)
  .map(([key, value]) => `const float ${key} = ${Number(value).toFixed(6)};`)
  .join('\n')

/**
 * 32 位整数哈希 → [0,1)，24 位精度。着色器里的 crHash 逐位一致（uint 乘法按 2^32 回绕）。
 */
export function crHash(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 0x8da6b343) ^ Math.imul(y | 0, 0xd8163841) ^ Math.imul(seed | 0, 0xcb1ab31f)) >>> 0
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  h = Math.imul(h, 0x297a2d39)
  h ^= h >>> 15
  return (h >>> 8) / 16777216
}

/** smoothstep（和着色器里的 sm 一样：分母至少 1e-6） */
export function crSmooth(e0: number, e1: number, x: number): number {
  let t = (x - e0) / Math.max(1e-6, e1 - e0)
  if (t < 0) t = 0
  else if (t > 1) t = 1
  return t * t * (3 - 2 * t)
}

/** 值噪声（格点整数哈希 + smoothstep 权重）。着色器 crNoise 同式。 */
export function crNoise(qx: number, qy: number, seed: number): number {
  const ix = Math.floor(qx)
  const iy = Math.floor(qy)
  const fx = qx - ix
  const fy = qy - iy
  const wx = fx * fx * (3 - 2 * fx)
  const wy = fy * fy * (3 - 2 * fy)
  const a = crHash(ix, iy, seed)
  const b = crHash(ix + 1, iy, seed)
  const c = crHash(ix, iy + 1, seed)
  const d = crHash(ix + 1, iy + 1, seed)
  const top = a + (b - a) * wx
  const bot = c + (d - c) * wx
  return top + (bot - top) * wy
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export type Vec3 = [number, number, number]

/** 颜色串 → 0~1 三通道。解析失败给纯绿（和 effects.ts 的 parseHex 一致）。 */
export function crHex(hex: string): Vec3 {
  const raw = hex.trim().replace('#', '')
  const full = raw.length === 3 ? raw.split('').map((ch) => ch + ch).join('') : raw
  const n = Number.parseInt(full.slice(0, 6), 16)
  if (!Number.isFinite(n)) return [0, 1, 0]
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** 过渡曲线（旧版 fadeCurve 原样搬过来） */
export function crCurve(t: number, curve: string): number {
  const p = clamp(t, 0, 1)
  if (curve === 'linear') return p
  if (curve === 'easeIn') return p * p
  if (curve === 'easeOut') return 1 - (1 - p) * (1 - p)
  if (curve === 'smooth') return p * p * (3 - 2 * p)
  if (curve === 'bounce') return 1 - (1 - p) ** 3
  if (curve === 'step') return p < 0.5 ? 0 : 1
  return p < 0.5 ? 2 * p * p : 1 - ((-2 * p + 2) ** 2) / 2
}

/**
 * 风格（去色之后的样子）写成 0~255 空间里的仿射矩阵：
 * 输出通道 c = m[c·5]·r + m[c·5+1]·g + m[c·5+2]·b + m[c·5+3]·亮度 + m[c·5+4]。
 * 系数就是旧版各风格的公式展开（没改观感）；只有「黑白高对比」带钳位，单独处理。
 * GPU 侧把这 15 个数当 uniform 传进去，两边一张表。
 */
function styleMatrix(style: number, shadow: Vec3, highlight: Vec3): number[] {
  const L = (a: number, b: number, c: number): number[] => [0, 0, 0, a, 0, 0, 0, 0, b, 0, 0, 0, 0, c, 0]
  switch (style) {
    case 0:
      return L(1, 1, 1)
    case 1:
      return [0.393, 0.769, 0.189, 0, 0, 0.349, 0.686, 0.168, 0, 0, 0.272, 0.534, 0.131, 0, 0]
    case 2:
      return L(0.82, 0.92, 1.14)
    case 3:
      return L(1.14, 1, 0.8)
    case 4:
      // 128 + (v − 128)·0.68 + 22
      return [0.68, 0, 0, 0, 62.96, 0, 0.68, 0, 0, 62.96, 0, 0, 0.68, 0, 62.96]
    case 5:
      // 黑白高对比：clamp(亮度·1.75 − 96)，钳位在调用处做
      return L(1.75, 1.75, 1.75).map((v, i) => (i % 5 === 4 ? -96 : v))
    case 6:
      return [0.85, 0, 0, 0.25, 0, 0, 0.95, 0, 0.1, 0, 0, 0, 0.78, 0.18, 0]
    case 7:
      // (v + (亮度 − v)·0.72)·k
      return [0.28 * 0.97, 0, 0, 0.72 * 0.97, 0, 0, 0.28, 0, 0.72, 0, 0, 0, 0.28 * 1.06, 0.72 * 1.06, 0]
    case 9:
      // 双色调：暗部色 + (亮部色 − 暗部色)·亮度/255
      return [
        0, 0, 0, highlight[0] - shadow[0], shadow[0] * 255,
        0, 0, 0, highlight[1] - shadow[1], shadow[1] * 255,
        0, 0, 0, highlight[2] - shadow[2], shadow[2] * 255
      ]
    default:
      // 暗场
      return [0.4, 0, 0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0, 0.45, 0, 0]
  }
}

/** 计时要用到的那几个量（AppliedEffect / GlEffectContext 都有这些字段） */
export type ColorRestoreClock = {
  progress?: number
  time?: number
  duration?: number
  frameSec?: number
  winStart?: number
  winEnd?: number
}

/**
 * 还原窗口内的线性进度 0~1。
 *
 * - 时间窗：「每段画面重新还原」开着（默认）就是效果条 ∩ 当前画面（引擎填的 winStart / winEnd），
 *   效果条压着几段画面，每段一进来都从黑白开始；关掉就是整条效果条（旧口径）。
 * - delay 是时间窗的比例（和旧版一样）；restoreSec 秒内还原完，0 = 铺满剩下的时间（旧口径）。
 * - 铺满时最后一帧正好到 1：时间按帧起点算，最后一帧的起点是 end − frameSec。
 */
export function colorRestoreLinear(values: MotionValues, clock: ColorRestoreClock): number {
  const time = clock.time ?? 0
  const progress = clock.progress ?? 0
  const restoreSec = clamp(numParam(values, 'restoreSec', 1.7), 0, 60)
  const total =
    clock.duration && clock.duration > 0 ? clock.duration : progress > 1e-3 ? time / progress : restoreSec || 1
  let start = 0
  let end = total
  if (
    boolParam(values, 'perClip', true) &&
    typeof clock.winStart === 'number' &&
    typeof clock.winEnd === 'number' &&
    clock.winEnd > clock.winStart
  ) {
    start = clock.winStart
    end = clock.winEnd
  }
  const len = Math.max(0.05, end - start)
  const delaySec = clamp(numParam(values, 'delay', 0), 0, 0.9) * len
  const avail = Math.max(0.05, len - delaySec)
  const frame = Math.max(0, clock.frameSec ?? 0)
  const win = restoreSec > 0 ? Math.min(restoreSec, avail) : avail
  const span = win >= avail - 1e-9 ? Math.max(0.05, win - frame) : win
  return clamp((time - start - delaySec) / span, 0, 1)
}

/** 一帧要用的全部量（参数已解析成数，CPU / GPU 都从这里取） */
export type ColorRestorePlan = {
  /** 窗口内进度（过曲线、反向之后）：0 = 全黑白，1 = 全彩 */
  u: number
  /** 到了 1 就是原图：整帧原样通过 */
  identity: boolean
  /** 整体回彩进度 */
  cu: number
  /** 装饰的包络（两头淡入淡出） */
  env: number
  /** 泛白在开头渐进 */
  washRamp: number
  /** 闪烁节拍：像素格每秒 15 拍、彩色像素 16 拍、马赛克方块 14 拍 */
  tick: number
  tick16: number
  tick14: number
  /** 效果条内秒数（波纹 / 噪声流动） */
  time: number
  amount: number
  style: number
  /** 风格矩阵（见 styleMatrix），noir = 黑白高对比要钳位 */
  styleM: number[]
  noir: boolean
  /** 只在扫过的地方回彩（旧口径） */
  front: boolean
  wash: number
  /** 亮部先还原 0~1 */
  k: number
  /** 第一波跨度（按 k 在一波 / 两波之间插） */
  span1: number
  reveal: number
  rough: number
  wave: number
  /** 噪声频率（每像素），按短边 / 720 归一化：缩略图和成片同一个样子 */
  waveK: number
  cloudK: number
  edge: number
  /** 扫光半宽（u 单位） */
  band: number
  edgeAmount: number
  shapeR: number
  shapeCell: number
  edgeColor: Vec3
  edgeHot: Vec3
  /** 像素格边长（像素） */
  bs: number
}

export function colorRestorePlan(
  values: MotionValues,
  clock: ColorRestoreClock,
  width: number,
  height: number
): ColorRestorePlan {
  const lin = colorRestoreLinear(values, clock)
  const reverse = boolParam(values, 'reverse', false)
  const u = crCurve(reverse ? 1 - lin : lin, strParam(values, 'curve', 'linear'))
  const time = clock.time ?? 0
  const minDim = Math.max(1, Math.min(width, height))
  const sc = Math.max(0.25, minDim / 720)
  const k = clamp(numParam(values, 'lumaOrder', 1), 0, 1)
  const revealIdx = CR_REVEALS.indexOf(strParam(values, 'revealBy', 'sweep') as (typeof CR_REVEALS)[number])
  const styleIdx = CR_STYLES.indexOf(strParam(values, 'style', 'bw') as (typeof CR_STYLES)[number])
  const edgeIdx = CR_EDGES.indexOf(strParam(values, 'edge', 'grid') as (typeof CR_EDGES)[number])
  const shapeR = Math.max(3, clamp(numParam(values, 'edgeSize', 0.08), 0.01, 0.3) * minDim)
  // 不认识的风格按「暗场」处理（旧版 if 链最后的 else）
  const style = styleIdx < 0 ? 8 : styleIdx
  const shadow = crHex(strParam(values, 'shadow', '#0b1220'))
  const highlight = crHex(strParam(values, 'highlight', '#ffd166'))
  return {
    u,
    identity: u >= 1,
    cu: clamp(u / CR_K.COLOR_SPAN, 0, 1),
    env: crSmooth(0, 0.04, u) * (1 - crSmooth(0.96, 1, u)),
    washRamp: crSmooth(0, CR_K.WASH_RAMP, u),
    tick: Math.floor(time * CR_K.FLICK_HZ),
    tick16: Math.floor(time * 16),
    tick14: Math.floor(time * 14),
    time,
    amount: clamp(numParam(values, 'amount', 1), 0, 1),
    style,
    styleM: styleMatrix(style, shadow, highlight),
    noir: style === 5,
    front: strParam(values, 'colorMode', 'global') === 'front',
    wash: clamp(numParam(values, 'wash', 0.85), 0, 1),
    k,
    span1: CR_K.T1_SPAN + (1 - k) * CR_K.T1_SPAN_FLAT,
    reveal: revealIdx < 0 ? 0 : revealIdx,
    rough: clamp(numParam(values, 'rough', 0.45), 0, 1),
    wave: clamp(numParam(values, 'wave', 0.35), 0, 1),
    waveK: 0.015 / sc,
    cloudK: 1 / (46 * sc),
    edge: edgeIdx < 0 ? CR_EDGE_GRID : edgeIdx,
    band: clamp(numParam(values, 'edgeWidth', 0.07), 0.004, 0.25),
    edgeAmount: clamp(numParam(values, 'edgeAmount', 1), 0, 1),
    shapeR,
    shapeCell: Math.max(shapeR * 1.4, clamp(numParam(values, 'edgeDensity', 0.12), 0.03, 0.35) * minDim),
    edgeColor: crHex(strParam(values, 'edgeColor', '#ff2d55')),
    edgeHot: crHex(strParam(values, 'edgeHot', '#ffffff')),
    bs: Math.max(3, Math.round(numParam(values, 'block', 12) * Math.max(0.5, minDim / 720)))
  }
}

/**
 * 方向位置 s（0 = 最先扫到）。p 是 Canvas2D 像素坐标（原点左上、y 向下），l 是这一点的亮度 0~1。
 * 「方块溶解」按格算（crHash(格, 13)），不走这里。
 */
export function crSpatial(plan: ColorRestorePlan, px: number, py: number, W: number, H: number, l: number): number {
  const cx = W / 2
  const cy = H / 2
  switch (plan.reveal) {
    case 0:
      return W > 1 ? px / (W - 1) : 0
    case 1:
      return W > 1 ? 1 - px / (W - 1) : 0
    case 2:
      return H > 1 ? py / (H - 1) : 0
    case 3:
      return H > 1 ? 1 - py / (H - 1) : 0
    case 4:
      return (px + py) / Math.max(1, W - 1 + H - 1)
    case 5:
      return (W - 1 - px + py) / Math.max(1, W - 1 + H - 1)
    case 6:
    case 7: {
      // Math.hypot 在 V8 里慢（变参），逐像素用 sqrt
      const maxD = Math.sqrt(cx * cx + cy * cy)
      const dx = px - cx
      const dy = py - cy
      const dd = maxD > 0 ? Math.sqrt(dx * dx + dy * dy) / maxD : 0
      return plan.reveal === 6 ? dd : maxD > 0 ? 1 - dd : 0
    }
    case 8:
      // 按亮度：亮的先回彩（参考片就是天空先回来）
      return 1 - l
    case 9:
      return crHash(Math.floor(px), Math.floor(py), 11)
    case 10:
      return crNoise(px * plan.cloudK, py * plan.cloudK, 19)
    case 12: {
      const maxD = Math.sqrt(cx * cx + cy * cy)
      const dx = px - cx
      const dy = py - cy
      const dd = maxD > 0 ? Math.sqrt(dx * dx + dy * dy) / maxD : 0
      return clamp(dd * 1.05 + 0.12 * Math.sin(dd * 14 - plan.time * 3), 0, 1)
    }
    case 13: {
      const maxD = Math.sqrt(cx * cx + cy * cy)
      const dx = px - cx
      const dy = py - cy
      const ang = Math.atan2(dy, dx) / (Math.PI * 2) + 0.5
      const dd = maxD > 0 ? Math.sqrt(dx * dx + dy * dy) / maxD : 0
      const v = ang + dd * 2
      return v - Math.floor(v)
    }
    case 14: {
      const hx = Math.abs(px - cx) / Math.max(1, cx)
      const hy = Math.abs(py - cy) / Math.max(1, cy)
      return clamp(Math.min(hx, hy), 0, 1)
    }
    case 15: {
      const idx = Math.floor(py / Math.max(1, H / 9))
      return clamp(idx / 8, 0, 1)
    }
    default:
      return W > 1 ? px / (W - 1) : 0
  }
}

/** 亮度 → 第几波（0 = 亮部第一波，1 = 暗部第二波），已乘「亮部先还原」 */
export function crRank(plan: ColorRestorePlan, l: number): number {
  return plan.k * (1 - crSmooth(CR_K.RANK_LO, CR_K.RANK_HI, l))
}

/** 先后 τ：方向位置 s 与第几波 rank 合成 */
export function crTau(plan: ColorRestorePlan, s: number, rank: number): number {
  const t1 = CR_K.T1_START + plan.span1 * s
  const t2 = CR_K.T2_START + CR_K.T2_SPAN * s
  return t1 + (t2 - t1) * rank
}

/** 一个点（格心 / 形状中心）的 s：方向位置 + 所在格的错落 + 噪声波动，夹到 [0,1] */
export function crS(plan: ColorRestorePlan, px: number, py: number, W: number, H: number, l: number, jit: number): number {
  let s = crSpatial(plan, px, py, W, H, l) + jit
  if (plan.wave > 0) s += (crNoise(px * plan.waveK + plan.time * 0.4, py * plan.waveK, 17) - 0.5) * plan.wave * CR_K.WAVE_K
  return s < 0 ? 0 : s > 1 ? 1 : s
}

/**
 * 整数像素网格上的值噪声查表：noise(x·k + ox, y·k)。
 *
 * 逐像素直接算要 4 次哈希，1080×1920 一帧八百万次；格点只有几十 × 几十个，
 * 先把格点值和每列 / 每行的格号、权重算好，逐像素只剩 4 次查表 + 3 次插值。
 * 结果和 crNoise 逐式一致（同一组格点、同一个 smoothstep 权重）。
 */
type NoiseGrid = { ci: Int32Array; cw: Float32Array; ri: Int32Array; rw: Float32Array; lat: Float32Array; lw: number }

function noiseGrid(W: number, H: number, k: number, ox: number, seed: number): NoiseGrid {
  const x0 = Math.floor(ox)
  const x1 = Math.floor((W - 1) * k + ox) + 1
  const y1 = Math.floor((H - 1) * k) + 1
  const lw = x1 - x0 + 1
  const lh = y1 + 1
  const lat = new Float32Array(lw * lh)
  for (let yi = 0; yi < lh; yi += 1) {
    for (let xi = 0; xi < lw; xi += 1) lat[yi * lw + xi] = crHash(x0 + xi, yi, seed)
  }
  const ci = new Int32Array(W)
  const cw = new Float32Array(W)
  for (let x = 0; x < W; x += 1) {
    const q = x * k + ox
    const fl = Math.floor(q)
    const f = q - fl
    ci[x] = fl - x0
    cw[x] = f * f * (3 - 2 * f)
  }
  const ri = new Int32Array(H)
  const rw = new Float32Array(H)
  for (let y = 0; y < H; y += 1) {
    const q = y * k
    const fl = Math.floor(q)
    const f = q - fl
    ri[y] = fl
    rw[y] = f * f * (3 - 2 * f)
  }
  return { ci, cw, ri, rw, lat, lw }
}

function noiseAt(n: NoiseGrid, x: number, y: number): number {
  const o = n.ri[y] * n.lw + n.ci[x]
  const wx = n.cw[x]
  const a = n.lat[o]
  const b = n.lat[o + 1]
  const c = n.lat[o + n.lw]
  const d = n.lat[o + n.lw + 1]
  const top = a + (b - a) * wx
  const bot = c + (d - c) * wx
  return top + (bot - top) * n.rw[y]
}

/**
 * CPU 版（Canvas2D 回退、效果面板缩略图）。data 是这一层绘制框的 RGBA，原地改写。
 *
 * 只读「这一个像素」和「事先从原图算好的每格量」，所以不用整帧拷贝：
 * 格子（四象限采样）、形状中心的亮度都在改写之前算完。逐像素那一圈不调用带分支的大函数：
 * 线性的方向位置按列 + 按行查表，噪声查表，风格是一个矩阵。
 */
export function colorRestorePixels(data: Uint8ClampedArray, W: number, H: number, plan: ColorRestorePlan): void {
  if (plan.identity || W < 1 || H < 1) return
  const bs = plan.bs
  const nx = Math.ceil(W / bs)
  const ny = Math.ceil(H / bs)
  const u = plan.u
  const grid = plan.edge === CR_EDGE_GRID
  const blocks = plan.reveal === CR_REVEAL_BLOCKS
  const lumaOf = (k: number): number => (0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2]) / 255

  // ── 每列 / 每行：所在格、线性方向位置 ──
  const colCell = new Int32Array(W)
  for (let x = 0; x < W; x += 1) colCell[x] = Math.floor(x / bs)
  const rowCell = new Int32Array(H)
  for (let y = 0; y < H; y += 1) rowCell[y] = Math.floor(y / bs)
  const linear = (plan.reveal >= 0 && plan.reveal <= 5) || plan.reveal === CR_REVEAL_BLINDS
  const sCol = new Float32Array(W)
  const sRow = new Float32Array(H)
  if (linear) {
    const D = Math.max(1, W - 1 + H - 1)
    for (let x = 0; x < W; x += 1) {
      const m = plan.reveal
      sCol[x] =
        m === 0 ? (W > 1 ? x / (W - 1) : 0) : m === 1 ? (W > 1 ? 1 - x / (W - 1) : 0) : m === 4 ? x / D : m === 5 ? (W - 1 - x) / D : 0
    }
    for (let y = 0; y < H; y += 1) {
      const m = plan.reveal
      sRow[y] =
        m === 2
          ? H > 1
            ? y / (H - 1)
            : 0
          : m === 3
            ? H > 1
              ? 1 - y / (H - 1)
              : 0
            : m === 4 || m === 5
              ? y / D
              : m === CR_REVEAL_BLINDS
                ? clamp(Math.floor(y / Math.max(1, H / 9)) / 8, 0, 1)
                : 0
    }
  }

  // ── 每格：错落、（方块溶解 / 像素格）先后与发光 ──
  const cellCount = nx * ny
  const jit = new Float32Array(cellCount)
  if (!blocks) {
    const amp = plan.rough * CR_K.ROUGH_K
    for (let cy = 0; cy < ny; cy += 1) {
      for (let cx = 0; cx < nx; cx += 1) jit[cy * nx + cx] = (crHash(cx, cy, 7) - 0.5) * amp
    }
  }
  const cellTau = blocks ? new Float32Array(cellCount) : null
  const cellG = grid ? new Float32Array(cellCount) : null
  /** 像素格的发光色（0~1）和预乘了强度的光晕色 */
  const cellCol = grid ? new Float32Array(cellCount * 3) : null
  const cellHalo = grid ? new Float32Array(cellCount * 3) : null
  if (blocks || grid) {
    const qa = Math.floor(bs * 0.25)
    const qb = Math.floor(bs * 0.75)
    const half = Math.floor(bs * 0.5)
    const tick = plan.tick
    const hot = plan.edgeHot
    const sparkWin = CR_K.SPARK * crSmooth(0.22, 0.34, u) * (1 - crSmooth(0.6, 0.72, u))
    for (let cy = 0; cy < ny; cy += 1) {
      const oy = cy * bs
      const ya = Math.min(H - 1, oy + qa)
      const yb = Math.min(H - 1, oy + qb)
      for (let cx = 0; cx < nx; cx += 1) {
        const ci = cy * nx + cx
        const ox = cx * bs
        const xa = Math.min(W - 1, ox + qa)
        const xb = Math.min(W - 1, ox + qb)
        const k0 = (ya * W + xa) * 4
        const k1 = (ya * W + xb) * 4
        const k2 = (yb * W + xa) * 4
        const k3 = (yb * W + xb) * 4
        const l0 = lumaOf(k0)
        const l1 = lumaOf(k1)
        const l2 = lumaOf(k2)
        const l3 = lumaOf(k3)
        const lc = (l0 + l1 + l2 + l3) * 0.25
        const ctrX = Math.min(W - 1, ox + half)
        const ctrY = Math.min(H - 1, oy + half)
        const s = blocks ? crHash(cx, cy, 13) : crS(plan, ctrX, ctrY, W, H, lc, jit[ci])
        const rank = crRank(plan, lc)
        const tau = crTau(plan, s, rank)
        if (cellTau) cellTau[ci] = tau
        if (!cellG || !cellCol || !cellHalo || plan.env <= 0) continue
        const bc = plan.band * (1 + CR_K.BAND_DARK * rank)
        const band = 1 - crSmooth(CR_K.PLATEAU * bc, bc, Math.abs(u - tau))
        const lmax = Math.max(Math.max(l0, l1), Math.max(l2, l3))
        const lmin = Math.min(Math.min(l0, l1), Math.min(l2, l3))
        const spark = sparkWin > 0 ? sparkWin * crSmooth(0.12, 0.3, lmax - lmin) * crSmooth(0.45, 0.6, lmax) : 0
        const level = Math.max(band, spark)
        if (level <= 0) continue
        if (crHash(cx, cy, 1000 + tick) >= CR_K.ON_BASE + CR_K.ON_BAND * level) continue
        const inten = level * Math.min(1, 0.8 + 0.4 * crHash(cx, cy, 3000 + tick))
        const mr = (data[k0] + data[k1] + data[k2] + data[k3]) / (4 * 255)
        const mg = (data[k0 + 1] + data[k1 + 1] + data[k2 + 1] + data[k3 + 1]) / (4 * 255)
        const mb = (data[k0 + 2] + data[k1 + 2] + data[k2 + 2] + data[k3 + 2]) / (4 * 255)
        const mx = Math.max(mr, mg, mb)
        const gl = plan.edgeAmount * inten * crSmooth(0.02, 0.12, mx) * plan.env
        if (gl <= 0) continue
        // 颜色：拉满亮度，再离白推一点（比原色更艳）；热格混一半高光色
        const inv = 1 / Math.max(mx, 1e-3)
        let nr = clamp(1 - (1 - mr * inv) * 1.15, 0, 1)
        let ng = clamp(1 - (1 - mg * inv) * 1.15, 0, 1)
        let nb = clamp(1 - (1 - mb * inv) * 1.15, 0, 1)
        if (crHash(cx, cy, 2000 + tick) < CR_K.HOT_P) {
          nr += (hot[0] - nr) * 0.5
          ng += (hot[1] - ng) * 0.5
          nb += (hot[2] - nb) * 0.5
        }
        cellG[ci] = gl
        cellCol[ci * 3] = nr
        cellCol[ci * 3 + 1] = ng
        cellCol[ci * 3 + 2] = nb
        cellHalo[ci * 3] = nr * gl * CR_K.HALO_K
        cellHalo[ci * 3 + 1] = ng * gl * CR_K.HALO_K
        cellHalo[ci * 3 + 2] = nb * gl * CR_K.HALO_K
      }
    }
  }

  // ── 形状装饰（星光 / 爱心 / 光斑 / 闪光十字）：每个形状一格，先从原图算好格心那一点的扫光带 ──
  const shapes = plan.edge >= 2 && plan.edge <= 5
  const edgeAll = plan.edgeAmount * plan.env
  let shapeNx = 0
  let shapeInfo: Float32Array | null = null
  if (shapes && edgeAll > 0.002) {
    const cell = plan.shapeCell
    shapeNx = Math.ceil(W / cell) + 1
    const shapeNy = Math.ceil(H / cell) + 1
    // 每格：中心 x、y、扫光带
    shapeInfo = new Float32Array(shapeNx * shapeNy * 3)
    for (let gy = 0; gy < shapeNy; gy += 1) {
      for (let gx = 0; gx < shapeNx; gx += 1) {
        const sx = gx * cell + cell / 2 + (crHash(gx, gy, 21) - 0.5) * cell * 0.5
        const sy = gy * cell + cell / 2 + (crHash(gx, gy, 22) - 0.5) * cell * 0.5
        const px = clamp(Math.floor(sx), 0, W - 1)
        const py = clamp(Math.floor(sy), 0, H - 1)
        const ls = lumaOf((py * W + px) * 4)
        const jcx = clamp(Math.floor(sx / bs), 0, nx - 1)
        const jcy = clamp(Math.floor(sy / bs), 0, ny - 1)
        const s = blocks ? crHash(jcx, jcy, 13) : crS(plan, sx, sy, W, H, ls, jit[jcy * nx + jcx])
        const kk = (u - crTau(plan, s, crRank(plan, ls))) / Math.max(0.001, plan.band)
        const o = (gy * shapeNx + gx) * 3
        shapeInfo[o] = sx
        shapeInfo[o + 1] = sy
        shapeInfo[o + 2] = Math.exp(-kk * kk)
      }
    }
  }

  // ── 像素格的按列 / 按行量（光晕双线性的四个格、格内位置） ──
  const colI0 = new Int32Array(grid ? W : 0)
  const colI1 = new Int32Array(grid ? W : 0)
  const colT = new Float32Array(grid ? W : 0)
  const colQ = new Float32Array(grid ? W : 0)
  const rowJ0 = new Int32Array(grid ? H : 0)
  const rowJ1 = new Int32Array(grid ? H : 0)
  const rowT = new Float32Array(grid ? H : 0)
  const rowQ = new Float32Array(grid ? H : 0)
  if (grid) {
    for (let x = 0; x < W; x += 1) {
      const f = (x + 0.5) / bs - 0.5
      const i0 = Math.floor(f)
      colT[x] = f - i0
      colI0[x] = clamp(i0, 0, nx - 1)
      colI1[x] = clamp(i0 + 1, 0, nx - 1)
      colQ[x] = Math.abs((x - colCell[x] * bs + 0.5) / bs - 0.5) * 2
    }
    for (let y = 0; y < H; y += 1) {
      const f = (y + 0.5) / bs - 0.5
      const j0 = Math.floor(f)
      rowT[y] = f - j0
      rowJ0[y] = clamp(j0, 0, ny - 1)
      rowJ1[y] = clamp(j0 + 1, 0, ny - 1)
      rowQ[y] = Math.abs((y - rowCell[y] * bs + 0.5) / bs - 0.5) * 2
    }
  }

  // 逐像素的噪声查表（云雾溶解的方向位置、边缘波动）
  const cloudGrid = !blocks && plan.reveal === CR_REVEAL_CLOUD ? noiseGrid(W, H, plan.cloudK, 0, 19) : null
  const waveGrid = !blocks && plan.wave > 0 ? noiseGrid(W, H, plan.waveK, plan.time * 0.4, 17) : null
  const waveAmp = plan.wave * CR_K.WAVE_K

  const m = plan.styleM
  const m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3], m4 = m[4]
  const m5 = m[5], m6 = m[6], m7 = m[7], m8 = m[8], m9 = m[9]
  const m10 = m[10], m11 = m[11], m12 = m[12], m13 = m[13], m14 = m[14]
  const noir = plan.noir
  const amount = plan.amount
  const cu = plan.cu
  const front = plan.front
  const k = plan.k
  const span1 = plan.span1
  const reveal = plan.reveal
  const washK = plan.wash * plan.washRamp
  const ecR = plan.edgeColor[0] * 255
  const ecG = plan.edgeColor[1] * 255
  const ecB = plan.edgeColor[2] * 255
  const ehR = plan.edgeHot[0] * 255
  const ehG = plan.edgeHot[1] * 255
  const ehB = plan.edgeHot[2] * 255
  const hot0 = plan.edgeHot[0]
  const hot1 = plan.edgeHot[1]
  const hot2 = plan.edgeHot[2]
  const invBand = 1 / Math.max(0.001, plan.band)
  const deco = plan.edge !== 0 && edgeAll > 0.002
  /**
   * 「发光」的颜色 pow(mix(主色, 高光, gg), 1.4) 只跟 gg 有关：按 1/256 一档查表，
   * 省掉逐像素三次 pow（和着色器的精确值差不到 1/255）
   */
  let glowLut: Float32Array | null = null
  if (plan.edge === 1 && deco) {
    glowLut = new Float32Array(257 * 3)
    for (let n = 0; n <= 256; n += 1) {
      const gg = n / 256
      glowLut[n * 3] = Math.pow(plan.edgeColor[0] + (hot0 - plan.edgeColor[0]) * gg, 1.4) * 255
      glowLut[n * 3 + 1] = Math.pow(plan.edgeColor[1] + (hot1 - plan.edgeColor[1]) * gg, 1.4) * 255
      glowLut[n * 3 + 2] = Math.pow(plan.edgeColor[2] + (hot2 - plan.edgeColor[2]) * gg, 1.4) * 255
    }
  }
  const invRank = 1 / (CR_K.RANK_HI - CR_K.RANK_LO)
  const invPass = 1 / (2 * CR_K.PASS_SOFT)
  const invWash = 1 / (CR_K.WASH_HI - CR_K.WASH_LO)
  const invCore = 1 / (CR_K.CORE_OUT - CR_K.CORE_IN)

  for (let y = 0; y < H; y += 1) {
    const rowBase = rowCell[y] * nx
    const sy = sRow[y]
    const rowOff = y * W
    for (let x = 0; x < W; x += 1) {
      const i = (rowOff + x) * 4
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const l = luma / 255
      const ci = rowBase + colCell[x]
      // 先后 τ（和 crS / crRank / crTau 同式，内联）
      let tau: number
      if (cellTau) tau = cellTau[ci]
      else {
        let s: number
        if (linear) s = sCol[x] + sy
        else if (reveal === CR_REVEAL_LUMA) s = 1 - l
        else if (cloudGrid) s = noiseAt(cloudGrid, x, y)
        else s = crSpatial(plan, x, y, W, H, l)
        s += jit[ci]
        if (waveGrid) s += (noiseAt(waveGrid, x, y) - 0.5) * waveAmp
        if (s < 0) s = 0
        else if (s > 1) s = 1
        let rt = (l - CR_K.RANK_LO) * invRank
        rt = rt < 0 ? 0 : rt > 1 ? 1 : rt
        const rank = k * (1 - rt * rt * (3 - 2 * rt))
        const t1 = CR_K.T1_START + span1 * s
        tau = t1 + (CR_K.T2_START + CR_K.T2_SPAN * s - t1) * rank
      }
      let pt = (u - tau + CR_K.PASS_SOFT) * invPass
      pt = pt < 0 ? 0 : pt > 1 ? 1 : pt
      const passed = pt * pt * (3 - 2 * pt)
      const colorAmt = front ? passed : cu > passed ? cu : passed
      const desat = amount * (1 - colorAmt)
      // 风格目标
      let sr: number
      let sg: number
      let sb: number
      if (noir) {
        const v = luma * 1.75 - 96
        sr = sg = sb = v < 0 ? 0 : v > 255 ? 255 : v
      } else {
        sr = m0 * r + m1 * g + m2 * b + m3 * luma + m4
        sg = m5 * r + m6 * g + m7 * b + m8 * luma + m9
        sb = m10 * r + m11 * g + m12 * b + m13 * luma + m14
      }
      let br = r + (sr - r) * desat
      let bg = g + (sg - g) * desat
      let bb = b + (sb - b) * desat
      let core = 1
      let q = 0
      if (grid) {
        q = colQ[x] > rowQ[y] ? colQ[x] : rowQ[y]
        let ct = (q - CR_K.CORE_IN) * invCore
        ct = ct < 0 ? 0 : ct > 1 ? 1 : ct
        core = 1 - ct * ct * (3 - 2 * ct)
      }
      if (washK > 0 && passed < 1) {
        let wt = (l - CR_K.WASH_LO) * invWash
        wt = wt < 0 ? 0 : wt > 1 ? 1 : wt
        const wa = washK * wt * wt * (3 - 2 * wt) * (1 - passed) * (grid ? 1 - CR_K.TILE_K + CR_K.TILE_K * core : 1)
        if (wa > 0) {
          const bl = 0.2126 * br + 0.7152 * bg + 0.0722 * bb
          const to = bl + (255 - bl) * CR_K.WASH_TO
          br += (to - br) * wa
          bg += (to - bg) * wa
          bb += (to - bb) * wa
        }
      }
      if (grid) {
        if (cellG && cellCol && cellHalo) {
          const j0 = rowJ0[y] * nx
          const j1 = rowJ1[y] * nx
          const a00 = j0 + colI0[x]
          const a10 = j0 + colI1[x]
          const a01 = j1 + colI0[x]
          const a11 = j1 + colI1[x]
          if (cellG[a00] > 0 || cellG[a10] > 0 || cellG[a01] > 0 || cellG[a11] > 0) {
            const tx = colT[x]
            const ty = rowT[y]
            const w00 = (1 - tx) * (1 - ty)
            const w10 = tx * (1 - ty)
            const w01 = (1 - tx) * ty
            const w11 = tx * ty
            let hr = cellHalo[a00 * 3] * w00 + cellHalo[a10 * 3] * w10 + cellHalo[a01 * 3] * w01 + cellHalo[a11 * 3] * w11
            let hg =
              cellHalo[a00 * 3 + 1] * w00 + cellHalo[a10 * 3 + 1] * w10 + cellHalo[a01 * 3 + 1] * w01 + cellHalo[a11 * 3 + 1] * w11
            let hb =
              cellHalo[a00 * 3 + 2] * w00 + cellHalo[a10 * 3 + 2] * w10 + cellHalo[a01 * 3 + 2] * w01 + cellHalo[a11 * 3 + 2] * w11
            hr = hr > 1 ? 1 : hr
            hg = hg > 1 ? 1 : hg
            hb = hb > 1 ? 1 : hb
            let ar = 0
            let ag = 0
            let ab = 0
            const go = cellG[ci]
            if (go > 0 && core > 0) {
              const wt = (1 - crSmooth(CR_K.WHITE_IN, CR_K.WHITE_OUT, q)) * CR_K.WHITE_K
              const cr = cellCol[ci * 3]
              const cg = cellCol[ci * 3 + 1]
              const cb = cellCol[ci * 3 + 2]
              const kc = go * core
              ar = (cr + (hot0 - cr) * wt) * kc
              ag = (cg + (hot1 - cg) * wt) * kc
              ab = (cb + (hot2 - cb) * wt) * kc
              ar = ar < 0 ? 0 : ar > 1 ? 1 : ar
              ag = ag < 0 ? 0 : ag > 1 ? 1 : ag
              ab = ab < 0 ? 0 : ab > 1 ? 1 : ab
            }
            // 屏幕混合：1 − (1 − 底)(1 − 格)(1 − 光晕)
            br = 255 - (255 - br) * (1 - ar) * (1 - hr)
            bg = 255 - (255 - bg) * (1 - ag) * (1 - hg)
            bb = 255 - (255 - bb) * (1 - ab) * (1 - hb)
          }
        }
      } else if (deco) {
        const d = u - tau
        const edge = plan.edge
        if (edge === 1 && glowLut) {
          const kk = d * invBand
          const gg = Math.exp(-kk * kk)
          const e = gg * edgeAll
          if (e > 0.002) {
            const ee = e > 1 ? 1 : e
            const o = Math.round(gg * 256) * 3
            br += (glowLut[o] - br) * ee
            bg += (glowLut[o + 1] - bg) * ee
            bb += (glowLut[o + 2] - bb) * ee
          }
        } else if (shapes && shapeInfo) {
          const cell = plan.shapeCell
          const gx = Math.floor(x / cell)
          const gy = Math.floor(y / cell)
          const o = (gy * shapeNx + gx) * 3
          const bandC = shapeInfo[o + 2]
          if (bandC > 0.03) {
            const dxs = x - shapeInfo[o]
            const dys = y - shapeInfo[o + 1]
            const R = plan.shapeR
            let a = 0
            if (edge === 4) {
              const qq = Math.sqrt(dxs * dxs + dys * dys) / R
              a = qq < 1 ? (1 - qq) * (1 - qq) : 0
            } else if (edge === 3) {
              const X = dxs / (R * 0.9)
              const Y = -dys / (R * 0.9) + 0.15
              const t = X * X + Y * Y - 1
              const hh = t * t * t - X * X * Y * Y * Y
              a = hh <= 0 ? clamp(1 - Math.sqrt(X * X + Y * Y) / 1.5, 0, 1) : 0
            } else {
              const ax = Math.abs(dxs)
              const ay = Math.abs(dys)
              const core0 = Math.max(0, 1 - Math.sqrt(dxs * dxs + dys * dys) / (R * 0.35))
              const armV = Math.max(0, 1 - ax / (R * 0.14)) * Math.max(0, 1 - ay / R)
              const armH = Math.max(0, 1 - ay / (R * 0.14)) * Math.max(0, 1 - ax / R)
              const tw = 0.65 + 0.35 * Math.sin(plan.time * 5 + (gx * 7 + gy * 13))
              a = Math.min(1, Math.max(core0, Math.max(armV, armH) * 1.15) * tw)
              if (edge === 5) a = Math.min(1, a * 1.7)
            }
            if (a > 0.002) {
              const e = clamp(a * bandC * edgeAll, 0, 1)
              const hotMix = clamp(a * 1.2, 0, 1)
              br += (ecR + (ehR - ecR) * hotMix - br) * e
              bg += (ecG + (ehG - ecG) * hotMix - bg) * e
              bb += (ecB + (ehB - ecB) * hotMix - bb) * e
            }
          }
        } else {
          const band = 1 - crSmooth(0, plan.band, Math.abs(d))
          const e = clamp(band * edgeAll, 0, 1)
          if (e > 0.002) {
            if (edge === 6) {
              if (crHash(x, y, 5000 + plan.tick16) > 0.5) {
                const hotPx = crHash(x, y, 6000) > 0.5
                br += ((hotPx ? ehR : ecR) - br) * e
                bg += ((hotPx ? ehG : ecG) - bg) * e
                bb += ((hotPx ? ehB : ecB) - bb) * e
              }
            } else if (edge === 7) {
              const mcx = colCell[x]
              const mcy = rowCell[y]
              const flick = 0.7 + 0.3 * crHash(mcx, mcy, 7000 + plan.tick14)
              const onMain = ((mcx + mcy) & 1) === 0
              br += ((onMain ? ecR : ehR * flick) - br) * e
              bg += ((onMain ? ecG : ehG * flick) - bg) * e
              bb += ((onMain ? ecB : ehB * flick) - bb) * e
            } else if (edge === 8) {
              br += 255 * e * 0.8
              bg += 140 * e * 0.55
              bb += 50 * e * 0.2
            }
          }
        }
      }
      data[i] = br
      data[i + 1] = bg
      data[i + 2] = bb
    }
  }
}
