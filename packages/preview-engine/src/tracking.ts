/**
 * 跟踪 / 自定义抠像的纯数据层：四边形与单应矩阵、跟踪数据的编解码与取样、遮罩的游程编码、
 * 画笔抠像的距离场。不碰 DOM、不碰 OpenCV —— 自检（tmp-audit/track-check.cjs）直接在 Node 里跑。
 *
 * ## 坐标一律是「源画面归一化」
 *
 * 素材画面左上 (0,0)、右下 (1,1)。不用输出画面坐标，因为跟踪描述的是**素材内容**的运动：
 * 片段可能被缩放 / 挪位 / 镜像 / 放进比例不同的工程，画到哪里由引擎按当帧的摆放换算
 * （effects.ts 的 srcToWork）。这样挪片段、改工程比例、导出换分辨率，跟踪结果都不用重算。
 *
 * ## 帧号和预览取帧是同一套规则
 *
 * 跟踪数据按「素材帧号」存：帧号 = round(素材时间 × fps)，fps 用解码器从真实时间戳推出来的那个
 * （和 @kb/frame-source 的 `indexOfTimestamp` / `computeFrameRateMetrics` 一致）。
 * 渲染时引擎给的是目标画面这一帧的素材时间（AppliedEffect.srcTime），按同一个式子换回帧号，
 * 拿到的就是**画面上正显示的那一帧**的区域 —— 不插值，插值反而会让快速运动时框落后半帧。
 */
import { base64ToBytes, bytesToBase64, decodeRotoFrame, encodeRotoFrame } from './rotoCodec'

/** 四边形：左上、右上、右下、左下，各 (x, y)，源画面归一化。 */
export type Quad = [number, number, number, number, number, number, number, number]

/** 3×3 矩阵，行主序，列向量约定：[x y w]ᵀ = M · [u v 1]ᵀ */
export type Mat3 = [number, number, number, number, number, number, number, number, number]

export const MAT3_IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]

export function mat3Multiply(a: Mat3, b: Mat3): Mat3 {
  const out = new Array<number>(9)
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]
    }
  }
  return out as Mat3
}

/** 求逆；奇异（行列式接近 0）返回 null，调用方按「没有变换」处理，不硬除出天文数字。 */
export function mat3Invert(m: Mat3): Mat3 | null {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null
  const k = 1 / det
  return [
    A * k,
    -(b * i - c * h) * k,
    (b * f - c * e) * k,
    B * k,
    (a * i - c * g) * k,
    -(a * f - c * d) * k,
    C * k,
    -(a * h - b * g) * k,
    (a * e - b * d) * k
  ]
}

export function applyMat3(m: Mat3, x: number, y: number): [number, number] {
  const w = m[6] * x + m[7] * y + m[8]
  const k = Math.abs(w) < 1e-12 ? 1e12 : 1 / w
  return [(m[0] * x + m[1] * y + m[2]) * k, (m[3] * x + m[4] * y + m[5]) * k]
}

/** 是不是仿射（最后一行 0 0 1）：仿射可以一次 setTransform 画完，透视要剖分三角形。 */
export function isAffineMat3(m: Mat3, eps = 1e-9): boolean {
  return Math.abs(m[6]) < eps && Math.abs(m[7]) < eps && Math.abs(m[8] - 1) < 1e-6
}

/**
 * 单位正方形 (0,0)(1,0)(1,1)(0,1) → 四边形 的单应矩阵（Heckbert 的闭式解）。
 * 四边形退化（三点共线、面积为 0）时返回 null。
 */
export function squareToQuadMat(q: Quad): Mat3 | null {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q
  const dx1 = x1 - x2
  const dy1 = y1 - y2
  const dx2 = x3 - x2
  const dy2 = y3 - y2
  const sx = x0 - x1 + x2 - x3
  const sy = y0 - y1 + y2 - y3
  let g = 0
  let h = 0
  if (Math.abs(sx) > 1e-12 || Math.abs(sy) > 1e-12) {
    const den = dx1 * dy2 - dx2 * dy1
    if (Math.abs(den) < 1e-14) return null
    g = (sx * dy2 - dx2 * sy) / den
    h = (dx1 * sy - sx * dy1) / den
  }
  const m: Mat3 = [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1]
  return mat3Invert(m) ? m : null
}

/** 把四边形 a 精确映射到四边形 b 的单应（四对点确定一个单应）。 */
export function quadToQuadMat(a: Quad, b: Quad): Mat3 | null {
  const sa = squareToQuadMat(a)
  const sb = squareToQuadMat(b)
  if (!sa || !sb) return null
  const inv = mat3Invert(sa)
  return inv ? mat3Multiply(sb, inv) : null
}

export function mapQuad(m: Mat3, q: Quad): Quad {
  const out: number[] = []
  for (let i = 0; i < 4; i += 1) {
    const [x, y] = applyMat3(m, q[i * 2], q[i * 2 + 1])
    out.push(x, y)
  }
  return out as Quad
}

/** 归一化矩形 → 四边形 */
export function rectQuad(x: number, y: number, w: number, h: number): Quad {
  return [x, y, x + w, y, x + w, y + h, x, y + h]
}

export function quadBounds(q: Quad): { x0: number; y0: number; x1: number; y1: number } {
  const xs = [q[0], q[2], q[4], q[6]]
  const ys = [q[1], q[3], q[5], q[7]]
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
}

export function quadCentroid(q: Quad): [number, number] {
  return [(q[0] + q[2] + q[4] + q[6]) / 4, (q[1] + q[3] + q[5] + q[7]) / 4]
}

/** 有向面积（鞋带公式），顺时针（屏幕坐标下）为正。 */
export function quadArea(q: Quad): number {
  let s = 0
  for (let i = 0; i < 4; i += 1) {
    const j = (i + 1) % 4
    s += q[i * 2] * q[j * 2 + 1] - q[j * 2] * q[i * 2 + 1]
  }
  return s / 2
}

/**
 * 四边形能不能用：数都有限、面积不为 0、是凸的（四个拐角叉积同号）。
 * 跟踪算出来的四边形翻折 / 自交 = 这一帧算坏了，按跟丢处理。
 */
export function quadValid(q: Quad | null | undefined, minArea = 1e-6): q is Quad {
  if (!q || q.length !== 8 || q.some((v) => !Number.isFinite(v))) return false
  if (Math.abs(quadArea(q)) < minArea) return false
  let sign = 0
  for (let i = 0; i < 4; i += 1) {
    const ax = q[((i + 1) % 4) * 2] - q[i * 2]
    const ay = q[((i + 1) % 4) * 2 + 1] - q[i * 2 + 1]
    const bx = q[((i + 2) % 4) * 2] - q[((i + 1) % 4) * 2]
    const by = q[((i + 2) % 4) * 2 + 1] - q[((i + 1) % 4) * 2 + 1]
    const cross = ax * by - ay * bx
    // 拐角近乎 180°（三点共线）也不行：这种四边形的单应是奇异的
    const len = Math.hypot(ax, ay) * Math.hypot(bx, by)
    if (!(len > 0) || Math.abs(cross) / len < 1e-4) return false
    const s = Math.sign(cross)
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return sign !== 0
}

/** 绕中心缩放（扩边 / 收边）：k = 1 不变，1.2 = 每边往外扩 10%。 */
export function scaleQuad(q: Quad, k: number): Quad {
  const [cx, cy] = quadCentroid(q)
  return q.map((v, i) => (i % 2 === 0 ? cx + (v - cx) * k : cy + (v - cy) * k)) as Quad
}

/** "[x0,y0,...]" → Quad；格式不对或退化返回 null。 */
export function parseQuad(raw: unknown): Quad | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const data = JSON.parse(raw) as unknown
    if (!Array.isArray(data) || data.length !== 8) return null
    const q = data.map((v) => Number(v)) as Quad
    return quadValid(q) ? q : null
  } catch {
    return null
  }
}

export function formatQuad(q: Quad): string {
  return JSON.stringify(q.map((v) => Number(v.toFixed(5))))
}

/**
 * 四边形内切椭圆的轮廓点：单位正方形里的内切圆按四边形的单应映射过去，
 * 所以平面倾斜时椭圆也跟着透视（人脸打码用椭圆比方框自然）。
 */
export function quadEllipsePoints(q: Quad, segments = 48): Array<[number, number]> {
  const m = squareToQuadMat(q)
  if (!m) return []
  const out: Array<[number, number]> = []
  for (let i = 0; i < segments; i += 1) {
    const t = (i / segments) * Math.PI * 2
    out.push(applyMat3(m, 0.5 + 0.5 * Math.cos(t), 0.5 + 0.5 * Math.sin(t)))
  }
  return out
}

// ---------------------------------------------------------------------------
// 跟踪数据
// ---------------------------------------------------------------------------

/** plane = 平面跟踪（特征点光流 + 单应）；face = 人脸跟踪（逐帧检测 + 相似变换） */
export type TrackKind = 'plane' | 'face'

/** 平面跟踪的运动模型：透视（四角各自动）/ 仿射 / 相似（位移 + 缩放 + 旋转）/ 只平移 */
export type TrackModel = 'perspective' | 'affine' | 'similarity' | 'translation'

export const TRACK_MODELS: readonly TrackModel[] = ['perspective', 'affine', 'similarity', 'translation']

export type TrackData = {
  kind: TrackKind
  model: TrackModel
  /** 帧号换算用的帧率（解码器从真实时间戳推出来的，和预览取帧一致） */
  fps: number
  /** 第一帧的素材帧号 */
  first: number
  /** 一共多少帧（连续） */
  count: number
  /** 参考帧的素材帧号：区域是在这一帧上画的 */
  ref: number
  /** count × 8：每帧区域四角（源画面归一化） */
  quads: Float32Array
  /** count：1 = 这一帧跟丢了（沿用了相邻好帧的区域） */
  lost: Uint8Array
}

/** 编码精度：1/10000 画面（4K 宽度上 0.4 像素） */
const TRACK_SCALE = 10000

/**
 * 跟踪数据 → 参数字符串。逐帧四角先量化成整数，再存「和上一帧的差」：
 * 相邻帧的位移通常只有几十个单位，十秒素材（300 帧）一般十几 KB。
 */
export function encodeTrack(data: TrackData): string {
  const ints: number[] = []
  const prev = new Array<number>(8).fill(0)
  for (let f = 0; f < data.count; f += 1) {
    for (let k = 0; k < 8; k += 1) {
      const v = Math.round(data.quads[f * 8 + k] * TRACK_SCALE)
      ints.push(f === 0 ? v : v - prev[k])
      prev[k] = v
    }
  }
  const lost: number[] = []
  for (let f = 0; f < data.count; f += 1) if (data.lost[f]) lost.push(f)
  return JSON.stringify({
    v: 1,
    k: data.kind,
    m: data.model,
    fps: Number(data.fps.toFixed(6)),
    first: data.first,
    n: data.count,
    ref: data.ref,
    q: ints,
    l: lost
  })
}

const trackCache = new Map<string, TrackData | null>()

/** 参数字符串 → 跟踪数据（按字符串缓存：逐帧都要查，JSON 解析只做一次）。格式不对返回 null。 */
export function decodeTrack(raw: unknown): TrackData | null {
  if (typeof raw !== 'string' || raw.length < 10) return null
  if (trackCache.has(raw)) return trackCache.get(raw) ?? null
  let out: TrackData | null = null
  try {
    const data = JSON.parse(raw) as {
      v?: number
      k?: string
      m?: string
      fps?: number
      first?: number
      n?: number
      ref?: number
      q?: number[]
      l?: number[]
    }
    const count = Math.floor(Number(data.n))
    const fps = Number(data.fps)
    if (data.v === 1 && count > 0 && fps > 0 && Array.isArray(data.q) && data.q.length === count * 8) {
      const quads = new Float32Array(count * 8)
      const acc = new Array<number>(8).fill(0)
      for (let f = 0; f < count; f += 1) {
        for (let k = 0; k < 8; k += 1) {
          const v = Number(data.q[f * 8 + k]) || 0
          acc[k] = f === 0 ? v : acc[k] + v
          quads[f * 8 + k] = acc[k] / TRACK_SCALE
        }
      }
      const lost = new Uint8Array(count)
      for (const f of data.l ?? []) if (f >= 0 && f < count) lost[f] = 1
      out = {
        kind: data.k === 'face' ? 'face' : 'plane',
        model: TRACK_MODELS.includes(data.m as TrackModel) ? (data.m as TrackModel) : 'perspective',
        fps,
        first: Math.floor(Number(data.first) || 0),
        count,
        ref: Math.floor(Number(data.ref) || 0),
        quads,
        lost
      }
    }
  } catch {
    out = null
  }
  if (trackCache.size > 24) trackCache.delete(trackCache.keys().next().value as string)
  trackCache.set(raw, out)
  return out
}

export function trackQuadOf(data: TrackData, offset: number): Quad {
  const f = Math.max(0, Math.min(data.count - 1, offset))
  return Array.from(data.quads.subarray(f * 8, f * 8 + 8)) as Quad
}

/** 跟踪覆盖的素材时间范围（秒）。 */
export function trackTimeRange(data: TrackData): { startSec: number; endSec: number } {
  return { startSec: data.first / data.fps, endSec: (data.first + data.count - 1) / data.fps }
}

/** 素材时间 → 跟踪数据里的帧偏移（和预览取帧同一个取整规则，见文件头）。 */
export function trackOffsetAt(data: TrackData, timeSec: number): number {
  return Math.round(timeSec * data.fps) - data.first
}

export type TrackSample = {
  quad: Quad
  /** 这一帧跟丢了（沿用的是相邻好帧的区域） */
  lost: boolean
  /** 素材时间落在跟踪范围之外（片段被拉长 / 换了入点）：用的是最近一端的区域 */
  outside: boolean
  offset: number
}

/**
 * 某个素材时间上的区域。`smooth` = 前后各取几帧做高斯平均（0 = 原样），
 * 用来压掉检测框的抖动；跟丢的帧不参与平均（它们本来就是复制来的）。
 */
export function trackSampleAt(data: TrackData, timeSec: number, smooth = 0): TrackSample {
  const raw = trackOffsetAt(data, timeSec)
  const offset = Math.max(0, Math.min(data.count - 1, raw))
  const outside = raw < 0 || raw > data.count - 1
  const lost = data.lost[offset] === 1
  const radius = Math.max(0, Math.min(30, Math.round(smooth)))
  if (radius === 0) return { quad: trackQuadOf(data, offset), lost, outside, offset }
  const sigma = Math.max(0.5, radius / 2)
  const acc = new Array<number>(8).fill(0)
  let weight = 0
  for (let d = -radius; d <= radius; d += 1) {
    const f = offset + d
    if (f < 0 || f >= data.count) continue
    if (data.lost[f] && f !== offset) continue
    const w = Math.exp(-(d * d) / (2 * sigma * sigma))
    for (let k = 0; k < 8; k += 1) acc[k] += data.quads[f * 8 + k] * w
    weight += w
  }
  const quad = (weight > 0 ? acc.map((v) => v / weight) : trackQuadOf(data, offset)) as Quad
  return { quad: quadValid(quad) ? quad : trackQuadOf(data, offset), lost, outside, offset }
}

/** 跟踪统计（面板上显示用） */
export function trackStats(data: TrackData): { frames: number; lost: number; startSec: number; endSec: number } {
  let lost = 0
  for (let f = 0; f < data.count; f += 1) lost += data.lost[f]
  return { frames: data.count, lost, ...trackTimeRange(data) }
}

/**
 * 区域从参考帧到某一帧的单应（参考帧区域四角 → 当帧区域四角）。
 * 自定义抠像的遮罩是在参考帧上画的，靠它跟着画面走。没有跟踪 / 算不出来返回 null。
 */
export function trackRelativeMat(data: TrackData, refQuad: Quad, timeSec: number, smooth = 0): Mat3 | null {
  const sample = trackSampleAt(data, timeSec, smooth)
  return quadToQuadMat(refQuad, sample.quad)
}

// ---------------------------------------------------------------------------
// 遮罩（智能框选的结果）
// ---------------------------------------------------------------------------

export type MaskData = {
  /** 遮罩自身的像素尺寸 */
  w: number
  h: number
  /** 遮罩铺在源画面的哪一块（归一化 x0, y0, x1, y1） */
  rect: [number, number, number, number]
  /** w × h，1 = 前景 */
  bits: Uint8Array
  /**
   * 软边 alpha（w × h，0~255）。SAM 分割出来的遮罩带半透明边缘（导向滤波细化过），
   * 存成 v2；GrabCut 的是硬边，只有 bits（v1）。
   */
  alpha?: Uint8Array
}

/**
 * 遮罩 → 参数字符串。
 * - v1（只有 bits）：逐行拼起来做游程编码，从「0 的长度」开始交替，36 进制、逗号隔开。
 *   一块完整的主体每行只有两三段，420 像素宽的遮罩一般几 KB。
 * - v2（带 alpha）：rotoCodec 的字节游程编码再转 base64，576×1024 的人像十几 KB。
 */
export function encodeMask(mask: MaskData, key?: string): string {
  if (mask.alpha && mask.alpha.length === mask.w * mask.h) {
    return JSON.stringify({
      v: 2,
      w: mask.w,
      h: mask.h,
      r: mask.rect.map((v) => Number(v.toFixed(5))),
      a: bytesToBase64(encodeRotoFrame(mask.alpha)),
      ...(key ? { k: key } : {})
    })
  }
  const runs: string[] = []
  let current = 0
  let run = 0
  for (let i = 0; i < mask.bits.length; i += 1) {
    const bit = mask.bits[i] ? 1 : 0
    if (bit === current) {
      run += 1
      continue
    }
    runs.push(run.toString(36))
    current = bit
    run = 1
  }
  runs.push(run.toString(36))
  return JSON.stringify({
    v: 1,
    w: mask.w,
    h: mask.h,
    r: mask.rect.map((v) => Number(v.toFixed(5))),
    d: runs.join(','),
    ...(key ? { k: key } : {})
  })
}

/**
 * 遮罩是按哪组输入算出来的（encodeMask 的 key）。界面据此判断智能遮罩过没过期：
 * 撤销 / 改框 / 加笔迹之后输入变了，就要重算。不整串解析，只抠出 k。
 */
export function maskKeyOf(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const m = /"k":"([^"]*)"/.exec(raw)
  return m ? m[1] : ''
}

const maskCache = new Map<string, MaskData | null>()

export function decodeMask(raw: unknown): MaskData | null {
  if (typeof raw !== 'string' || raw.length < 10) return null
  if (maskCache.has(raw)) return maskCache.get(raw) ?? null
  let out: MaskData | null = null
  try {
    const data = JSON.parse(raw) as { v?: number; w?: number; h?: number; r?: number[]; d?: string; a?: string }
    const w = Math.floor(Number(data.w))
    const h = Math.floor(Number(data.h))
    const rect = Array.isArray(data.r) ? data.r.map(Number) : []
    const shapeOk = w > 0 && h > 0 && w * h <= 4_000_000 && rect.length === 4 && rect.every(Number.isFinite) && rect[2] > rect[0] && rect[3] > rect[1]
    if (data.v === 2 && shapeOk && typeof data.a === 'string') {
      const bytes = base64ToBytes(data.a)
      const alpha = new Uint8Array(w * h)
      if (bytes && decodeRotoFrame(bytes, alpha)) {
        const bits = new Uint8Array(w * h)
        for (let i = 0; i < bits.length; i += 1) bits[i] = alpha[i] >= 128 ? 1 : 0
        out = { w, h, rect: [rect[0], rect[1], rect[2], rect[3]], bits, alpha }
      }
    } else if (data.v === 1 && shapeOk && typeof data.d === 'string') {
      const bits = new Uint8Array(w * h)
      let pos = 0
      let bit = 0
      for (const token of data.d.split(',')) {
        const len = parseInt(token, 36)
        if (!Number.isFinite(len) || len < 0) break
        if (bit) bits.fill(1, pos, Math.min(bits.length, pos + len))
        pos += len
        bit ^= 1
      }
      if (pos === w * h && rect[2] > rect[0] && rect[3] > rect[1]) {
        out = { w, h, rect: [rect[0], rect[1], rect[2], rect[3]], bits }
      }
    }
  } catch {
    out = null
  }
  if (maskCache.size > 16) maskCache.delete(maskCache.keys().next().value as string)
  maskCache.set(raw, out)
  return out
}

/** 遮罩里前景像素的归一化外框（没有前景返回 null）。 */
export function maskBounds(mask: MaskData): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = mask.w
  let y0 = mask.h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < mask.h; y += 1) {
    for (let x = 0; x < mask.w; x += 1) {
      if (!mask.bits[y * mask.w + x]) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return null
  const [rx0, ry0, rx1, ry1] = mask.rect
  const sx = (rx1 - rx0) / mask.w
  const sy = (ry1 - ry0) / mask.h
  return { x0: rx0 + x0 * sx, y0: ry0 + y0 * sy, x1: rx0 + (x1 + 1) * sx, y1: ry0 + (y1 + 1) * sy }
}

// ---------------------------------------------------------------------------
// 画笔抠像（不用模型）：前景笔 / 背景笔各做一次多源距离场
// ---------------------------------------------------------------------------

export type BrushStrokes = Array<{ points: Array<[number, number]> }>

/**
 * 画笔抠像的 alpha（lw × lh，0~255），坐标都是源画面归一化。
 *
 * 前景笔、背景笔各做一次 8 邻域多源 BFS 距离场，离哪边近归哪边，分界附近按相对距离差做 S 形软过渡；
 * 只有前景笔时，离笔迹 `reach` 以内算前景（原来是整张画面都算前景 —— 画一笔就等于没抠）；
 * box 外一律透明。
 *
 * 原实现的队列写成了 `queue[tail += 1]`（先加后写）：第 0 格从来不写，第 n 次入队写出界被丢掉，
 * 出队读到 undefined → 坐标变 NaN → 邻居永远「没访问过」→ while 永不结束。
 * 只要画过一笔，渲染线程就卡死。这里改成 `queue[tail++]`，并在自检里测终止性。
 */
export function brushMatteAlpha(
  fg: BrushStrokes,
  bg: BrushStrokes,
  opts: {
    lw: number
    lh: number
    /** 笔刷半径（以源画面短边为 1） */
    brush: number
    /** 宽高比 = 源宽 / 源高（笔刷在归一化坐标里要按比例换成椭圆才是圆的） */
    aspect: number
    contrast: number
    box?: [number, number, number, number] | null
    /** 只有前景笔时，离笔迹多远以内算前景（以源短边为 1）；默认 brush × 4 */
    reach?: number
  }
): Uint8ClampedArray {
  const { lw, lh } = opts
  const n = lw * lh
  const alpha = new Uint8ClampedArray(n)
  if (lw < 1 || lh < 1) return alpha
  const short = opts.aspect >= 1 ? lh : lw
  const rPix = Math.max(1, opts.brush * short)
  const fgSeed = new Uint8Array(n)
  const bgSeed = new Uint8Array(n)
  const mark = (list: BrushStrokes, target: Uint8Array): void => {
    for (const stroke of list) {
      const pts = stroke.points
      for (let i = 0; i < pts.length; i += 1) {
        // 相邻两点之间按半径的一半插点，快速划过时笔迹不会断成一串珠子
        const [ax, ay] = pts[i]
        const [bx, by] = pts[Math.min(pts.length - 1, i + 1)]
        const dist = Math.hypot((bx - ax) * lw, (by - ay) * lh)
        const steps = Math.max(1, Math.ceil(dist / Math.max(1, rPix * 0.5)))
        for (let s = 0; s < steps; s += 1) {
          const t = s / steps
          const cx = (ax + (bx - ax) * t) * lw
          const cy = (ay + (by - ay) * t) * lh
          const r = Math.ceil(rPix)
          for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(lh, Math.ceil(cy + r + 1)); y += 1) {
            for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(lw, Math.ceil(cx + r + 1)); x += 1) {
              if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rPix) target[y * lw + x] = 1
            }
          }
        }
      }
    }
  }
  mark(fg, fgSeed)
  mark(bg, bgSeed)
  const distances = (seed: Uint8Array): Int32Array => {
    const dist = new Int32Array(n).fill(-1)
    const queue = new Int32Array(n)
    let head = 0
    let tail = 0
    for (let i = 0; i < n; i += 1) {
      if (!seed[i]) continue
      dist[i] = 0
      queue[tail++] = i
    }
    while (head < tail) {
      const index = queue[head++]
      const x = index % lw
      const y = (index - x) / lw
      const d = dist[index] + 1
      for (let oy = -1; oy <= 1; oy += 1) {
        const ny = y + oy
        if (ny < 0 || ny >= lh) continue
        for (let ox = -1; ox <= 1; ox += 1) {
          if (!ox && !oy) continue
          const nx = x + ox
          if (nx < 0 || nx >= lw) continue
          const next = ny * lw + nx
          if (dist[next] >= 0) continue
          dist[next] = d
          queue[tail++] = next
        }
      }
    }
    return dist
  }
  let hasFg = false
  let hasBg = false
  for (let i = 0; i < n; i += 1) {
    if (fgSeed[i]) hasFg = true
    if (bgSeed[i]) hasBg = true
  }
  if (!hasFg) return alpha
  const dfg = distances(fgSeed)
  const dbg = hasBg ? distances(bgSeed) : null
  const contrast = Math.max(0.2, opts.contrast)
  const reach = Math.max(rPix, (opts.reach ?? opts.brush * 4) * short)
  const box = opts.box
  for (let y = 0; y < lh; y += 1) {
    const ny = (y + 0.5) / lh
    for (let x = 0; x < lw; x += 1) {
      const i = y * lw + x
      if (box) {
        const nx = (x + 0.5) / lw
        if (nx < box[0] || ny < box[1] || nx > box[2] || ny > box[3]) continue
      }
      const f = dfg[i]
      if (f < 0) continue
      if (!dbg) {
        // 只有前景笔：笔迹附近算前景，往外 reach 的最后三成渐隐
        const t = f / reach
        alpha[i] = t <= 0.7 ? 255 : t >= 1 ? 0 : Math.round(255 * (1 - (t - 0.7) / 0.3))
        continue
      }
      const b = dbg[i]
      if (b === 0) continue
      if (b < 0 || f === 0) {
        alpha[i] = 255
        continue
      }
      /**
       * 离哪边的笔近就归哪边（最近种子），分界线附近按相对距离差做 S 形过渡，contrast 越大越硬。
       * 原来的 b·c / (b·c + f) 在背景笔外侧会重新变亮（离两边都远时比值趋向 3/4），
       * 画一道背景笔，笔外面那一大片反而又露出来了。
       */
      const t = (b - f) / Math.max(1, b + f)
      alpha[i] = Math.round(255 / (1 + Math.exp(-2 * contrast * t)))
    }
  }
  return alpha
}
