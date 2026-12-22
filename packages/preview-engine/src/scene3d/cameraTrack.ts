/**
 * 「摄像机跟踪」节点的数据：点云跟踪（OpenCV Worker 里的 SfM）解出来的摄像机和三维点，换成 3D合成的坐标，
 * 按子时间线逐帧「烤」好，存在节点参数 solve 里（一段 JSON，数组用 base64）。
 *
 * 为什么按子时间线的帧烤好而不是存素材帧：求值（evaluate.ts）是纯函数，只知道节点图和帧号，
 * 不知道子时间线里这段素材从哪开始、入点在哪、有没有变速。烤的时候按片段当时的位置一帧一帧取素材时间
 * （和预览取帧同一个口径）；片段后来挪了 / 裁了 / 换了素材，签名（clipSig）对不上，界面提示重新跟踪。
 *
 * 坐标换算（解算结果是 OpenCV 约定：x 右、y 下、z 朝前；世界点 X 到摄像机：Xc = R·X + t）：
 *   3D合成是 Y 朝上、Z 朝向摄像机，摄像机看向自己的 −Z（three.js 约定）。S = diag(1, −1, −1)：
 *   世界点 X' = S·X，摄像机中心 C' = S·(−Rᵀt)，摄像机朝向（摄像机 → 世界）M = S·Rᵀ·S。
 *   再整体摆一下：参考帧（片段第一帧）的摄像机正好是默认摄像机（在 (0, 0, D)、不转），
 *   尺度让参考帧上点的中位深度 = D —— 所以平面放在 z=0、原大，参考帧上就和 2D 画面像素对齐、
 *   落在画面里一般远的地方，摄像机一动它就像贴在场景里一样跟着走。
 *   焦距：分析帧像素 → 画面像素（素材按长宽比放进画面，和素材输入一样居中）→ 36mm 宽底片的毫米数。
 */
import type { Vec3 } from './evaluate'

export const CAMERA_TRACK_DEFAULTS = {
  /** 用哪个跟踪器：colmap = COLMAP（SIFT + GLOMAP 全局重建，要下载引擎）；builtin = 内置（OpenCV 光流，只适合摇镜头 / 固定机位） */
  solver: 'colmap',
  /** 跟踪精细度：COLMAP 的抽帧尺寸 / 特征点数 / 匹配范围，内置跟踪器的每帧点数（见 shared/colmapTrack.ts 的 COLMAP_QUALITY） */
  quality: 'standard',
  focalMode: 'auto',
  /** 已知焦距时：35mm 等效焦距（手机主摄多是 24～28mm） */
  focal35: 26,
  /** 内置跟踪器：每帧最多跟多少个点（旧工程的参数；新的按 quality 换算） */
  features: '1000',
  excludePeople: true,
  showPoints: true,
  pointSize: 3,
  showPath: true,
  dof: false,
  fStop: 2.8,
  /** 用工程里给这段素材做过的智能抠像（SAM 2.1）遮罩 */
  rotoMask: true,
  /** 抠像主体怎么用：exclude = 避开它（主体在动、背景不动）；only = 只跟它（跟踪物体，配合「反转运动」） */
  rotoMode: 'exclude',
  /** COLMAP：精确模式（CPU 上的 DSP-SIFT + 仿射形状 + 引导匹配，慢几倍，难素材更稳） */
  accurate: false,
  /** 镜头在变焦（每帧单独解焦距）：COLMAP 都解；内置跟踪器只在原地摇（只转不移）时解 */
  zoom: false,
  /** 反转运动：摄像机固定在参考帧，跟出来的运动算到物体上（打开「跟着跟踪的物体动」的变换3D 跟着走） */
  invert: false,
  /** 摄像机平滑（零相位低通，见 lowpassZeroPhase）：截止频率 Hz、强度（滤几遍）、位置 / 旋转 / 焦距分开开关 */
  smooth: false,
  smoothHz: 8,
  smoothStrength: 1,
  smoothPosition: true,
  smoothRotation: true,
  smoothFocal: true,
  /** 清理点云（统计离群点，见 outlierKeepMask）：近邻个数、阈值（几个标准差） */
  cleanPoints: false,
  cleanNeighbors: 16,
  cleanThreshold: 2
} as const

export type CameraTrackMode = 'full' | 'rotation' | 'static'

/** 解码后的数据。位置、点都以画面宽为单位（用的时候乘画面宽 = 毫米 / 像素） */
export type CameraTrackSolve = {
  v: 1
  mode: CameraTrackMode
  /** 第一帧（子时间线局部帧号）；第 i 个 = 局部帧 start + i，范围外沿用两头 */
  start: number
  count: number
  /** 焦距（毫米；36mm 宽底片对应画面宽，和摄像机节点同一个口径） */
  focalMm: number
  /** count × 7：朝向四元数 x y z w（摄像机 → 世界，看向 −Z、Y 朝上）+ 位置 x y z */
  cams: Float32Array
  /** 每帧是真解出来的（1）还是两头插出来的（0） */
  solved: Uint8Array
  /** n × 3 */
  points: Float32Array
  /** n × 3，0..255 */
  colors: Uint8Array
  /** 关键帧上的重投影误差均方根（分析帧像素） */
  rms: number
  /** 跟的是哪个素材 */
  assetId: string
  /** 跟踪时片段的位置签名（片段 id、起点、入点、出点、速度、素材） */
  clipSig: string
  message: string
  /** 烤的时候子时间线的帧率：平滑的截止频率按秒算要用它（旧数据没有，按 30） */
  fps?: number
  /** 镜头畸变 k1（COLMAP 针孔精修之前解出来的）：只用来显示，渲染不带畸变 */
  k1?: number
  /**
   * 变焦镜头：每帧的焦距（毫米，count 个）。没有 = 整段一个焦距（focalMm）。
   * 有的时候 focalMm 是参考帧（第一帧）的焦距：默认摄像机距离、场景尺度都按它定
   */
  focals?: Float32Array
  /** 只在 prepareCameraTrack 的结果里有：points 里从第几个点起是用户三角化的点 */
  userFrom?: number
  /** 只在 prepareCameraTrack 的结果里有：清理点云去掉了几个点 */
  removed?: number
}

// ---------------------------------------------------------------- 编解码

function toBase64(bytes: Uint8Array): string {
  let text = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) text += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  return btoa(text)
}

function fromBase64(text: string): Uint8Array {
  const raw = atob(text)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i)
  return out
}

function f32(text: unknown): Float32Array | null {
  if (typeof text !== 'string') return null
  const bytes = fromBase64(text)
  if (bytes.length % 4) return null
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
}

function u8(text: unknown): Uint8Array | null {
  return typeof text === 'string' ? fromBase64(text) : null
}

export function encodeCameraTrack(data: CameraTrackSolve): string {
  return JSON.stringify({
    v: 1,
    mode: data.mode,
    start: data.start,
    count: data.count,
    focalMm: Number(data.focalMm.toFixed(4)),
    rms: Number(data.rms.toFixed(4)),
    assetId: data.assetId,
    clipSig: data.clipSig,
    message: data.message,
    ...(data.fps && data.fps > 0 ? { fps: Number(data.fps.toFixed(4)) } : {}),
    ...(data.k1 && Number.isFinite(data.k1) ? { k1: Number(data.k1.toFixed(6)) } : {}),
    ...(data.focals && data.focals.length === data.count
      ? { focals: toBase64(new Uint8Array(data.focals.buffer, data.focals.byteOffset, data.focals.byteLength)) }
      : {}),
    cams: toBase64(new Uint8Array(data.cams.buffer, data.cams.byteOffset, data.cams.byteLength)),
    solved: toBase64(data.solved),
    points: toBase64(new Uint8Array(data.points.buffer, data.points.byteOffset, data.points.byteLength)),
    colors: toBase64(data.colors)
  })
}

/** 解码一次挺贵（几十 KB 的 base64）：按原始字符串缓存最近几份，每帧求值都走缓存 */
const decoded = new Map<string, CameraTrackSolve | null>()

export function decodeCameraTrack(raw: string): CameraTrackSolve | null {
  if (!raw) return null
  const hit = decoded.get(raw)
  if (hit !== undefined) {
    // 挪到最新
    decoded.delete(raw)
    decoded.set(raw, hit)
    return hit
  }
  let out: CameraTrackSolve | null = null
  try {
    const j = JSON.parse(raw) as Record<string, unknown>
    const cams = f32(j.cams)
    const points = f32(j.points)
    const solved = u8(j.solved)
    const colors = u8(j.colors)
    const count = Number(j.count)
    const mode = j.mode === 'full' || j.mode === 'rotation' || j.mode === 'static' ? j.mode : null
    if (
      j.v === 1 &&
      mode &&
      cams &&
      points &&
      solved &&
      colors &&
      Number.isInteger(count) &&
      count > 0 &&
      cams.length === count * 7 &&
      solved.length === count &&
      points.length % 3 === 0 &&
      colors.length === points.length &&
      Number.isFinite(Number(j.focalMm)) &&
      Number(j.focalMm) > 0
    ) {
      out = {
        v: 1,
        mode,
        start: Math.round(Number(j.start) || 0),
        count,
        focalMm: Number(j.focalMm),
        cams,
        solved,
        points,
        colors,
        rms: Number(j.rms) || 0,
        assetId: typeof j.assetId === 'string' ? j.assetId : '',
        clipSig: typeof j.clipSig === 'string' ? j.clipSig : '',
        message: typeof j.message === 'string' ? j.message : '',
        ...(typeof j.fps === 'number' && j.fps > 0 ? { fps: j.fps } : {}),
        ...(typeof j.k1 === 'number' && Number.isFinite(j.k1) ? { k1: j.k1 } : {})
      }
      // 每帧焦距：个数对、都是正的有限数才认（坏了就当整段一个焦距）
      const focals = f32(j.focals)
      if (focals && focals.length === count && focals.every((v) => Number.isFinite(v) && v > 0)) out.focals = focals
    }
  } catch {
    out = null
  }
  decoded.set(raw, out)
  while (decoded.size > 6) decoded.delete(decoded.keys().next().value as string)
  return out
}

// ---------------------------------------------------------------- 小数学（3×3 按行存）

type Q = [number, number, number, number]
type M = number[]

function quatToMat(q: ArrayLike<number>): M {
  const x = q[0] as number
  const y = q[1] as number
  const z = q[2] as number
  const w = q[3] as number
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)
  ]
}

function matToQuat(m: M): Q {
  const m00 = m[0] as number
  const m11 = m[4] as number
  const m22 = m[8] as number
  const tr = m00 + m11 + m22
  let x: number
  let y: number
  let z: number
  let w: number
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2
    w = 0.25 * s
    x = ((m[7] as number) - (m[5] as number)) / s
    y = ((m[2] as number) - (m[6] as number)) / s
    z = ((m[3] as number) - (m[1] as number)) / s
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2
    w = ((m[7] as number) - (m[5] as number)) / s
    x = 0.25 * s
    y = ((m[1] as number) + (m[3] as number)) / s
    z = ((m[2] as number) + (m[6] as number)) / s
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2
    w = ((m[2] as number) - (m[6] as number)) / s
    x = ((m[1] as number) + (m[3] as number)) / s
    y = 0.25 * s
    z = ((m[5] as number) + (m[7] as number)) / s
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2
    w = ((m[3] as number) - (m[1] as number)) / s
    x = ((m[2] as number) + (m[6] as number)) / s
    y = ((m[5] as number) + (m[7] as number)) / s
    z = 0.25 * s
  }
  const n = Math.hypot(x, y, z, w) || 1
  return [x / n, y / n, z / n, w / n]
}

function mul(a: M, b: M): M {
  const o = new Array<number>(9).fill(0)
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      o[r * 3 + c] = (a[r * 3] as number) * (b[c] as number) + (a[r * 3 + 1] as number) * (b[3 + c] as number) + (a[r * 3 + 2] as number) * (b[6 + c] as number)
    }
  }
  return o
}

function tr(a: M): M {
  return [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]] as M
}

function mv(a: M, v: ArrayLike<number>): Vec3 {
  const x = v[0] as number
  const y = v[1] as number
  const z = v[2] as number
  return [
    (a[0] as number) * x + (a[1] as number) * y + (a[2] as number) * z,
    (a[3] as number) * x + (a[4] as number) * y + (a[5] as number) * z,
    (a[6] as number) * x + (a[7] as number) * y + (a[8] as number) * z
  ]
}

function slerp(a: ArrayLike<number>, b: ArrayLike<number>, t: number): Q {
  let bx = b[0] as number
  let by = b[1] as number
  let bz = b[2] as number
  let bw = b[3] as number
  const ax = a[0] as number
  const ay = a[1] as number
  const az = a[2] as number
  const aw = a[3] as number
  let d = ax * bx + ay * by + az * bz + aw * bw
  if (d < 0) {
    d = -d
    bx = -bx
    by = -by
    bz = -bz
    bw = -bw
  }
  let ka = 1 - t
  let kb = t
  if (d < 0.9995) {
    const th = Math.acos(Math.min(1, d))
    const s = Math.sin(th)
    ka = Math.sin((1 - t) * th) / s
    kb = Math.sin(t * th) / s
  }
  const out: Q = [ax * ka + bx * kb, ay * ka + by * kb, az * ka + bz * kb, aw * ka + bw * kb]
  const n = Math.hypot(...out) || 1
  return [out[0] / n, out[1] / n, out[2] / n, out[3] / n]
}

const S: M = [1, 0, 0, 0, -1, 0, 0, 0, -1]

/** 摄像机朝向（摄像机 → 世界）→ 旋转（度，YXZ 顺序，和 three.js 的 Euler 'YXZ' 一样，引擎渲染就按它摆摄像机） */
export function rotationToEulerYXZ(m: ArrayLike<number>): Vec3 {
  const m11 = m[0] as number
  const m13 = m[2] as number
  const m21 = m[3] as number
  const m22 = m[4] as number
  const m23 = m[5] as number
  const m31 = m[6] as number
  const m33 = m[8] as number
  const x = Math.asin(-Math.min(1, Math.max(-1, m23)))
  let y: number
  let z: number
  if (Math.abs(m23) < 0.9999999) {
    y = Math.atan2(m13, m33)
    z = Math.atan2(m21, m22)
  } else {
    y = Math.atan2(-m31, m11)
    z = 0
  }
  const D = 180 / Math.PI
  return [x * D, y * D, z * D]
}

// ---------------------------------------------------------------- 烤

/** Worker 解出来的原始结果（OpenCV 约定，分析帧像素；字段和 cvProtocol 的 CvCameraSolveResult 一样） */
export type CameraSolveRaw = {
  mode: CameraTrackMode
  /** 素材帧率（解码器从真实时间戳推出来的，和预览取帧同一个） */
  fps: number
  /** 第一帧的素材帧号；第 i 个分析帧 = 素材帧 first + i × step */
  first: number
  /** 隔几个素材帧分析一帧（高帧率素材 > 1；不给 = 1） */
  step?: number
  count: number
  /** 分析帧尺寸 */
  width: number
  height: number
  /** 素材画面尺寸（摆正后） */
  videoWidth: number
  videoHeight: number
  /** 焦距（分析帧像素） */
  focalPx: number
  /** 变焦镜头：每个分析帧的焦距（分析帧像素，count 个；解不出的帧是 NaN）。不给 = 整段一个 focalPx */
  focalsPx?: Float32Array
  /** count × 7：R（世界 → 摄像机）的四元数 x y z w + 摄像机中心；解不出的帧是 NaN */
  cams: Float32Array
  solved: Uint8Array
  /** n × 3（解算世界坐标） */
  points: Float32Array
  /** n × 3，0..255 */
  colors: Uint8Array
  rmsPx: number
  message: string
}

export type CameraBakeOptions = {
  /** 3D合成画面尺寸 */
  compWidth: number
  compHeight: number
  /** 片段第一帧（子时间线局部帧号） */
  start: number
  /** 从 start 开始每一帧取的素材时间（秒）；取不到的给 NaN（沿用相邻帧） */
  sourceTimes: number[]
  assetId: string
  clipSig: string
  /** 子时间线帧率（存进数据：平滑按秒算截止频率） */
  fps?: number
  /** 镜头畸变 k1（只显示） */
  k1?: number
}

/** 解算结果 → 节点里存的数据（逐帧烤好、换成 3D合成坐标） */
export function bakeCameraSolve(raw: CameraSolveRaw, opts: CameraBakeOptions): CameraTrackSolve {
  const n = raw.count
  const count = Math.max(1, opts.sourceTimes.length)
  // 每个分析帧：摄像机朝向（摄像机 → 世界，3D合成约定）的四元数 + 中心
  const quats: Array<Q | null> = []
  const centers: Array<Vec3 | null> = []
  for (let i = 0; i < n; i += 1) {
    const o = i * 7
    const q = [raw.cams[o], raw.cams[o + 1], raw.cams[o + 2], raw.cams[o + 3]] as number[]
    const c = [raw.cams[o + 4], raw.cams[o + 5], raw.cams[o + 6]] as number[]
    if (![...q, ...c].every(Number.isFinite)) {
      quats.push(null)
      centers.push(null)
      continue
    }
    const R = quatToMat(q)
    quats.push(matToQuat(mul(mul(S, tr(R)), S)))
    centers.push(mv(S, c))
  }
  // 解不出的分析帧沿用最近的（Worker 那边已经插过值，这里只兜底）
  const nearest = (i: number): number => {
    for (let d = 0; d < n; d += 1) {
      if (i - d >= 0 && quats[i - d]) return i - d
      if (i + d < n && quats[i + d]) return i + d
    }
    return -1
  }
  const pose = (a: number): { q: Q; c: Vec3 } | null => {
    const x = Math.min(n - 1, Math.max(0, a))
    const i0 = nearest(Math.floor(x))
    const i1 = nearest(Math.ceil(x))
    if (i0 < 0 || i1 < 0) return null
    const q0 = quats[i0] as Q
    const q1 = quats[i1] as Q
    const c0 = centers[i0] as Vec3
    const c1 = centers[i1] as Vec3
    const t = i1 === i0 ? 0 : Math.min(1, Math.max(0, (x - i0) / (i1 - i0)))
    return {
      q: slerp(q0, q1, t),
      c: [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t]
    }
  }
  // 每个局部帧对应的分析帧：素材时间 → 素材帧号用和预览取帧同一个式子（round(时间 × fps)，见 tracking.ts 文件头），
  // 拿到的就是画面上正显示的那一帧，不插值（插值会让快速摇镜头时摄像机落后半帧）；隔帧分析时那一帧没分析过才在两头之间插。
  // 取不到时间的沿用前一帧
  const step = raw.step && raw.step > 0 ? raw.step : 1
  const at: number[] = []
  let last = 0
  for (let k = 0; k < count; k += 1) {
    const time = opts.sourceTimes[k]
    if (typeof time === 'number' && Number.isFinite(time)) last = (Math.round(time * raw.fps) - raw.first) / step
    at.push(last)
  }
  const solvedAt = (a: number): number => {
    const i = Math.round(Math.min(n - 1, Math.max(0, a)))
    return raw.solved[i] ? 1 : 0
  }
  const ref = pose(at[0] ?? 0) ?? { q: [0, 0, 0, 1] as Q, c: [0, 0, 0] as Vec3 }
  const Mref = quatToMat(ref.q)
  const MrefT = tr(Mref)
  // 焦距：分析帧像素 → 画面像素（素材按长宽比放进画面）→ 毫米
  const W = Math.max(1, opts.compWidth)
  const H = Math.max(1, opts.compHeight)
  const vw = raw.videoWidth > 0 ? raw.videoWidth : raw.width
  const vh = raw.videoHeight > 0 ? raw.videoHeight : raw.height
  const fit = Math.min(W / vw, H / vh)
  const toMm = (px: number): number => ((px * (vw / Math.max(1, raw.width)) * fit) / W) * 36
  // 变焦：每个分析帧的焦距（解不出的帧在前后两个解出的之间按比例插，两头外面沿用端点）；参考帧的焦距定场景尺度
  const zoomPx = raw.focalsPx && raw.focalsPx.length === n ? fillGaps(raw.focalsPx) : null
  const focalPxAt = (a: number): number => {
    if (!zoomPx) return raw.focalPx
    const x = Math.min(n - 1, Math.max(0, a))
    const i0 = Math.floor(x)
    const i1 = Math.min(n - 1, i0 + 1)
    const t = x - i0
    return (zoomPx[i0] as number) * (1 - t) + (zoomPx[i1] as number) * t
  }
  const focalMm = toMm(focalPxAt(at[0] ?? 0))
  /** 默认摄像机距离（以画面宽为单位） */
  const D = focalMm / 36
  // 尺度：参考帧摄像机前面的点，中位深度 = D
  const local = (X: ArrayLike<number>): Vec3 => {
    const p = mv(S, X)
    return mv(MrefT, [p[0] - ref.c[0], p[1] - ref.c[1], p[2] - ref.c[2]])
  }
  const depths: number[] = []
  const np = Math.floor(raw.points.length / 3)
  for (let j = 0; j < np; j += 1) {
    const v = local(raw.points.subarray(j * 3, j * 3 + 3))
    if (-v[2] > 0) depths.push(-v[2])
  }
  depths.sort((a, b) => a - b)
  const medianDepth = depths.length ? (depths[Math.floor(depths.length / 2)] as number) : 0
  const s = medianDepth > 1e-9 ? D / medianDepth : 1
  const place = (v: Vec3): Vec3 => [v[0] * s, v[1] * s, v[2] * s + D]
  const cams = new Float32Array(count * 7)
  const solved = new Uint8Array(count)
  for (let k = 0; k < count; k += 1) {
    const a = at[k] as number
    const p = pose(a) ?? ref
    const M = mul(MrefT, quatToMat(p.q))
    const q = matToQuat(M)
    const c = place(mv(MrefT, [p.c[0] - ref.c[0], p.c[1] - ref.c[1], p.c[2] - ref.c[2]]))
    cams.set([q[0], q[1], q[2], q[3], c[0], c[1], c[2]], k * 7)
    solved[k] = solvedAt(a)
  }
  const points = new Float32Array(np * 3)
  for (let j = 0; j < np; j += 1) points.set(place(local(raw.points.subarray(j * 3, j * 3 + 3))), j * 3)
  let focals: Float32Array | undefined
  if (zoomPx) {
    focals = new Float32Array(count)
    for (let k = 0; k < count; k += 1) focals[k] = toMm(focalPxAt(at[k] as number))
  }
  return {
    v: 1,
    mode: raw.mode,
    start: Math.round(opts.start),
    count,
    focalMm,
    cams,
    solved,
    points,
    colors: Uint8Array.from(raw.colors.subarray(0, np * 3)),
    rms: raw.rmsPx,
    assetId: opts.assetId,
    clipSig: opts.clipSig,
    message: raw.message,
    ...(opts.fps && opts.fps > 0 ? { fps: opts.fps } : {}),
    ...(opts.k1 !== undefined && Number.isFinite(opts.k1) ? { k1: opts.k1 } : {}),
    ...(focals ? { focals } : {})
  }
}

/** 一列数里解不出的（NaN / ≤ 0）按前后两个好的线性插，两头外面沿用端点；一个好的都没有原样返回 */
function fillGaps(values: ArrayLike<number>): Float64Array {
  const n = values.length
  const out = Float64Array.from(values as ArrayLike<number>)
  const good: number[] = []
  for (let i = 0; i < n; i += 1) if (Number.isFinite(out[i] as number) && (out[i] as number) > 0) good.push(i)
  if (!good.length) return out
  let g = 0
  for (let i = 0; i < n; i += 1) {
    while (g + 1 < good.length && (good[g + 1] as number) <= i) g += 1
    const lo = good[g] as number
    if (i === lo) continue
    if (i < lo || g + 1 >= good.length) {
      out[i] = out[i < lo ? lo : (good[good.length - 1] as number)] as number
      continue
    }
    const hi = good[g + 1] as number
    const t = (i - lo) / (hi - lo)
    out[i] = (out[lo] as number) * (1 - t) + (out[hi] as number) * t
  }
  return out
}

/** 这一帧（子时间线局部帧号）的焦距（毫米）：变焦的跟踪按帧取，不变焦的就是 focalMm */
export function trackFocalAt(data: CameraTrackSolve, frame: number): number {
  if (!data.focals) return data.focalMm
  const k = Math.min(data.count - 1, Math.max(0, Math.round(frame) - data.start))
  return data.focals[k] as number
}

/**
 * 反转运动（跟踪物体）：摄像机固定在参考帧（data.start）不动，跟出来的运动算到物体上。
 * 物体坐标（= 跟踪数据坐标，「设为地面」对齐之后）里的点 X，这一帧在世界里的位置 = R·X + t，
 * R = M_ref·M_kᵀ、t = c_ref − R·c_k：固定的参考帧摄像机看它，和原来第 k 帧的摄像机看 X 一模一样。
 * 返回给变换3D 用的位置（毫米 = 画面像素）、旋转（度，YXZ），和视口点云用的四元数（x y z w）、平移（画面宽为单位）
 */
export function trackedObjectAt(
  data: CameraTrackSolve,
  frame: number,
  width: number,
  align?: TrackAlign | null
): { position: Vec3; rotation: Vec3; q: [number, number, number, number]; t: Vec3 } {
  const ref = trackedPoseAt(data, data.start, align)
  const cur = trackedPoseAt(data, frame, align)
  const R = mul(ref.M, tr(cur.M))
  const rc = mv(R, cur.center)
  const t: Vec3 = [ref.center[0] - rc[0], ref.center[1] - rc[1], ref.center[2] - rc[2]]
  return { position: [t[0] * width, t[1] * width, t[2] * width], rotation: rotationToEulerYXZ(R), q: matToQuat(R), t }
}

// ---------------------------------------------------------------- 用之前的处理：平滑摄像机、清理点云、接上用户点

/**
 * 原始跟踪数据（节点参数 solve）一直不改，这些处理都是取用时现算、按「数据对象 + 选项」缓存：
 * 关掉就复原，改参数随时重算；预览、导出、视口、右键动作拿到的是同一份（同一帧永远同一个结果）。
 */
export type TrackSmoothing = {
  /** 截止频率（Hz）：越低越平滑，比它快的抖动滤掉 */
  hz: number
  /** 强度：连着滤几遍（0 = 不滤；小数 = 最后一遍按比例混进去） */
  strength: number
  position: boolean
  rotation: boolean
  /** 变焦的跟踪：每帧焦距也滤（按对数滤：变焦是按比例变的）；不变焦的跟踪这一项不起作用 */
  focal?: boolean
}

export type TrackViewOptions = {
  smoothing: TrackSmoothing | null
  /** 清理点云：近邻个数、阈值（几个标准差），见 outlierKeepMask */
  clean: { neighbors: number; threshold: number } | null
  /** 用户在两帧上各点一下三角化出来的点（跟踪数据坐标，画面宽为单位，x y z 连着放），接在点云后面 */
  userPoints: number[]
}

/** 用户点在视口里的颜色（和素材颜色的点云区分开） */
export const USER_POINT_COLOR: readonly [number, number, number] = [255, 96, 48]

/**
 * 零相位低通：二阶 Butterworth（双线性变换、截止频率预畸变），正着滤一遍、倒着再滤一遍，不拖后也不超前。
 * 两头按端点做奇对称延拓（2·端点 − 镜像的点）再滤：直线走势穿过端点不变形，端点不会被拉偏。
 * fs = 采样率（帧率），hz = 截止频率（超过 0.45·fs 按 0.45·fs）；passes 可以是小数：整数部分整遍滤，
 * 剩下的和再滤一遍的结果按比例混（强度滑块是连续的）。少于 4 个点原样返回。
 */
export function lowpassZeroPhase(values: ArrayLike<number>, hz: number, fs: number, passes = 1): Float64Array {
  const n = values.length
  const out = Float64Array.from(values as ArrayLike<number>)
  if (n < 4 || !(hz > 0) || !(fs > 0) || !(passes > 0)) return out
  const fc = Math.min(hz, fs * 0.45)
  const K = Math.tan((Math.PI * fc) / fs)
  const K2 = K * K
  const norm = 1 / (1 + Math.SQRT2 * K + K2)
  const b0 = K2 * norm
  const b1 = 2 * b0
  const a1 = 2 * (K2 - 1) * norm
  const a2 = (1 - Math.SQRT2 * K + K2) * norm
  // 延拓几倍时间常数（fs / fc 帧）：滤波器从端点的稳态起步，到真数据时已经稳住
  const pad = Math.min(n - 1, Math.max(6, Math.ceil((3 * fs) / fc)))
  const run = (x: Float64Array): void => {
    // 直流增益是 1：从第一个值的稳态起步，开头不会有一个从 0 爬上来的坡
    let x1 = x[0] as number
    let x2 = x1
    let y1 = x1
    let y2 = x1
    for (let i = 0; i < x.length; i += 1) {
      const xi = x[i] as number
      const yi = b0 * xi + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2
      x2 = x1
      x1 = xi
      y2 = y1
      y1 = yi
      x[i] = yi
    }
  }
  const once = (seq: Float64Array): Float64Array => {
    const m = seq.length
    const ext = new Float64Array(m + 2 * pad)
    const s0 = seq[0] as number
    const s1 = seq[m - 1] as number
    for (let i = 0; i < pad; i += 1) {
      ext[i] = 2 * s0 - (seq[pad - i] as number)
      ext[pad + m + i] = 2 * s1 - (seq[m - 2 - i] as number)
    }
    ext.set(seq, pad)
    run(ext)
    ext.reverse()
    run(ext)
    ext.reverse()
    return ext.slice(pad, pad + m)
  }
  const whole = Math.floor(passes)
  const frac = passes - whole
  let cur: Float64Array = out
  for (let p = 0; p < whole; p += 1) cur = once(cur)
  if (frac > 1e-6) {
    const next = once(cur)
    for (let i = 0; i < n; i += 1) cur[i] = (cur[i] as number) * (1 - frac) + (next[i] as number) * frac
  }
  return cur
}

/** 平滑每帧的摄像机：位置三个分量各滤一遍；朝向的四元数先逐帧翻到和前一帧同一侧（q 和 −q 是同一个朝向），四个分量滤完再归一化 */
function smoothCams(data: CameraTrackSolve, s: TrackSmoothing): Float32Array {
  const n = data.count
  const src = data.cams
  const cams = Float32Array.from(src)
  if (n < 4) return cams
  const fs = data.fps && data.fps > 0 ? data.fps : 30
  const channel = (pick: (k: number) => number): Float64Array => {
    const ch = new Float64Array(n)
    for (let k = 0; k < n; k += 1) ch[k] = pick(k)
    return lowpassZeroPhase(ch, s.hz, fs, s.strength)
  }
  if (s.position) {
    for (let o = 4; o < 7; o += 1) {
      const f = channel((k) => src[k * 7 + o] as number)
      for (let k = 0; k < n; k += 1) cams[k * 7 + o] = f[k] as number
    }
  }
  if (s.rotation) {
    const q = new Float64Array(n * 4)
    for (let k = 0; k < n; k += 1) {
      let x = src[k * 7] as number
      let y = src[k * 7 + 1] as number
      let z = src[k * 7 + 2] as number
      let w = src[k * 7 + 3] as number
      if (k > 0 && x * (q[k * 4 - 4] as number) + y * (q[k * 4 - 3] as number) + z * (q[k * 4 - 2] as number) + w * (q[k * 4 - 1] as number) < 0) {
        x = -x
        y = -y
        z = -z
        w = -w
      }
      q[k * 4] = x
      q[k * 4 + 1] = y
      q[k * 4 + 2] = z
      q[k * 4 + 3] = w
    }
    const comps = [0, 1, 2, 3].map((c) => channel((k) => q[k * 4 + c] as number))
    for (let k = 0; k < n; k += 1) {
      const x = comps[0]?.[k] as number
      const y = comps[1]?.[k] as number
      const z = comps[2]?.[k] as number
      const w = comps[3]?.[k] as number
      const len = Math.hypot(x, y, z, w) || 1
      cams[k * 7] = x / len
      cams[k * 7 + 1] = y / len
      cams[k * 7 + 2] = z / len
      cams[k * 7 + 3] = w / len
    }
  }
  return cams
}

/**
 * 统计离群点：每个点到最近 k 个点的平均距离 d，全体 d 的均值 μ、标准差 σ，d > μ + threshold·σ 的算离群（PCL 的
 * StatisticalOutlierRemoval 同一个思路）。近邻用 k-d 树找（一万多个点几十毫秒）。返回每个点留不留（1 = 留）。
 */
export function outlierKeepMask(points: ArrayLike<number>, k: number, threshold: number): Uint8Array {
  const n = Math.floor(points.length / 3)
  const keep = new Uint8Array(n).fill(1)
  const kk = Math.max(1, Math.min(Math.round(k), n - 1))
  if (n < 4 || kk < 1) return keep
  const P = Float64Array.from(points as ArrayLike<number>)
  // ── 建树：按跨度最大的轴取中位数切开（就地排 idx，axis[mid] 记这一层按哪个轴切） ──
  const idx = new Int32Array(n)
  for (let i = 0; i < n; i += 1) idx[i] = i
  const axisAt = new Uint8Array(n)
  const coord = (i: number, a: number): number => P[i * 3 + a] as number
  const select = (lo: number, hi: number, nth: number, a: number): void => {
    // 快速选择：让 idx[nth] 成为 [lo, hi) 里按轴 a 的第 nth 小，左边都不大于它、右边都不小于它
    let l = lo
    let r = hi - 1
    while (r > l) {
      const pivot = coord(idx[(l + r) >> 1] as number, a)
      let i = l
      let j = r
      while (i <= j) {
        while (coord(idx[i] as number, a) < pivot) i += 1
        while (coord(idx[j] as number, a) > pivot) j -= 1
        if (i <= j) {
          const t = idx[i] as number
          idx[i] = idx[j] as number
          idx[j] = t
          i += 1
          j -= 1
        }
      }
      if (nth <= j) r = j
      else if (nth >= i) l = i
      else break
    }
  }
  const build = (lo: number, hi: number): void => {
    if (hi - lo <= 1) return
    let best = 0
    let spread = -1
    for (let a = 0; a < 3; a += 1) {
      let min = Infinity
      let max = -Infinity
      for (let i = lo; i < hi; i += 1) {
        const v = coord(idx[i] as number, a)
        if (v < min) min = v
        if (v > max) max = v
      }
      if (max - min > spread) {
        spread = max - min
        best = a
      }
    }
    const mid = (lo + hi) >> 1
    select(lo, hi, mid, best)
    axisAt[mid] = best
    build(lo, mid)
    build(mid + 1, hi)
  }
  build(0, n)
  // ── 每个点找 k 个近邻（大顶堆留最小的 k 个距离平方） ──
  const heap = new Float64Array(kk)
  let size = 0
  const push = (d: number): void => {
    if (size < kk) {
      let i = size
      size += 1
      heap[i] = d
      while (i > 0) {
        const p = (i - 1) >> 1
        if ((heap[p] as number) >= (heap[i] as number)) break
        const t = heap[p] as number
        heap[p] = heap[i] as number
        heap[i] = t
        i = p
      }
    } else if (d < (heap[0] as number)) {
      heap[0] = d
      let i = 0
      for (; ;) {
        const l = i * 2 + 1
        const r = l + 1
        let m = i
        if (l < size && (heap[l] as number) > (heap[m] as number)) m = l
        if (r < size && (heap[r] as number) > (heap[m] as number)) m = r
        if (m === i) break
        const t = heap[m] as number
        heap[m] = heap[i] as number
        heap[i] = t
        i = m
      }
    }
  }
  let qx = 0
  let qy = 0
  let qz = 0
  let self = -1
  const search = (lo: number, hi: number): void => {
    if (lo >= hi) return
    const mid = (lo + hi) >> 1
    const pi = idx[mid] as number
    if (pi !== self) {
      const dx = (P[pi * 3] as number) - qx
      const dy = (P[pi * 3 + 1] as number) - qy
      const dz = (P[pi * 3 + 2] as number) - qz
      push(dx * dx + dy * dy + dz * dz)
    }
    if (hi - lo === 1) return
    const a = axisAt[mid] as number
    const diff = (a === 0 ? qx : a === 1 ? qy : qz) - (P[pi * 3 + a] as number)
    const nearLo = diff < 0
    search(nearLo ? lo : mid + 1, nearLo ? mid : hi)
    if (size < kk || diff * diff < (heap[0] as number)) search(nearLo ? mid + 1 : lo, nearLo ? hi : mid)
  }
  const mean = new Float64Array(n)
  for (let i = 0; i < n; i += 1) {
    qx = P[i * 3] as number
    qy = P[i * 3 + 1] as number
    qz = P[i * 3 + 2] as number
    self = i
    size = 0
    search(0, n)
    let sum = 0
    for (let j = 0; j < size; j += 1) sum += Math.sqrt(heap[j] as number)
    mean[i] = size ? sum / size : 0
  }
  let mu = 0
  for (let i = 0; i < n; i += 1) mu += mean[i] as number
  mu /= n
  let v = 0
  for (let i = 0; i < n; i += 1) v += ((mean[i] as number) - mu) ** 2
  const sigma = Math.sqrt(v / n)
  const limit = mu + Math.max(0, threshold) * sigma
  for (let i = 0; i < n; i += 1) if ((mean[i] as number) > limit) keep[i] = 0
  return keep
}

const userPointCache = new Map<string, number[]>()

/** 节点参数 userPoints（JSON：[[x, y, z], …]，跟踪数据坐标）→ x y z 连着放；写坏了的点跳过 */
export function decodeUserPoints(raw: unknown): number[] {
  if (typeof raw !== 'string' || !raw) return []
  const hit = userPointCache.get(raw)
  if (hit) return hit
  const out: number[] = []
  try {
    const list = JSON.parse(raw) as unknown
    if (Array.isArray(list)) {
      for (const p of list) {
        if (Array.isArray(p) && p.length >= 3 && p.slice(0, 3).every((v) => typeof v === 'number' && Number.isFinite(v))) out.push(p[0], p[1], p[2])
      }
    }
  } catch {
    // 坏了就当没有
  }
  userPointCache.set(raw, out)
  while (userPointCache.size > 16) userPointCache.delete(userPointCache.keys().next().value as string)
  return out
}

export function encodeUserPoints(points: ArrayLike<number>): string {
  const list: number[][] = []
  for (let i = 0; i + 2 < points.length; i += 3) list.push([0, 1, 2].map((d) => Number((points[i + d] as number).toFixed(6))))
  return JSON.stringify(list)
}

/** 处理过的数据里，第几个点起是用户点（没处理过的数据 = 点数） */
export function userPointFrom(data: CameraTrackSolve): number {
  return data.userFrom ?? data.points.length / 3
}

const prepared = new WeakMap<CameraTrackSolve, Map<string, CameraTrackSolve>>()

/** 按选项处理跟踪数据（平滑摄像机、清理点云、接上用户点）；什么都不做就原样返回同一个对象 */
export function prepareCameraTrack(data: CameraTrackSolve, opts: TrackViewOptions): CameraTrackSolve {
  const sm = opts.smoothing
  const smoothFocals = Boolean(sm && sm.focal && data.focals && data.count >= 4)
  const s = sm && sm.strength > 0 && (sm.position || sm.rotation || smoothFocals) ? sm : null
  const c = opts.clean
  const user = opts.userPoints.length >= 3 ? opts.userPoints : []
  if (!s && !c && !user.length) return data
  const key = JSON.stringify([s, c, user])
  let byKey = prepared.get(data)
  if (!byKey) {
    byKey = new Map()
    prepared.set(data, byKey)
  }
  const hit = byKey.get(key)
  if (hit) return hit
  const cams = s && (s.position || s.rotation) ? smoothCams(data, s) : data.cams
  let focals = data.focals
  if (s && smoothFocals && data.focals) {
    const fs = data.fps && data.fps > 0 ? data.fps : 30
    const logs = lowpassZeroPhase(Array.from(data.focals, (v) => Math.log(v)), s.hz, fs, s.strength)
    focals = Float32Array.from(logs, (v) => Math.exp(v))
  }
  let points = data.points
  let colors = data.colors
  let removed = 0
  if (c) {
    const keep = outlierKeepMask(data.points, c.neighbors, c.threshold)
    let kept = 0
    for (let i = 0; i < keep.length; i += 1) kept += keep[i] as number
    removed = keep.length - kept
    if (removed) {
      points = new Float32Array(kept * 3)
      colors = new Uint8Array(kept * 3)
      let j = 0
      for (let i = 0; i < keep.length; i += 1) {
        if (!keep[i]) continue
        points.set(data.points.subarray(i * 3, i * 3 + 3), j * 3)
        colors.set(data.colors.subarray(i * 3, i * 3 + 3), j * 3)
        j += 1
      }
    }
  }
  const userFrom = points.length / 3
  if (user.length) {
    const n = Math.floor(user.length / 3)
    const p2 = new Float32Array(points.length + n * 3)
    const c2 = new Uint8Array(colors.length + n * 3)
    p2.set(points)
    c2.set(colors)
    for (let i = 0; i < n; i += 1) {
      p2.set([user[i * 3] as number, user[i * 3 + 1] as number, user[i * 3 + 2] as number], points.length + i * 3)
      c2.set(USER_POINT_COLOR, colors.length + i * 3)
    }
    points = p2
    colors = c2
  }
  const out: CameraTrackSolve = { ...data, cams, points, colors, userFrom, removed, ...(focals ? { focals } : {}) }
  byKey.set(key, out)
  while (byKey.size > 4) byKey.delete(byKey.keys().next().value as string)
  return out
}

// ---------------------------------------------------------------- 「设为地面」的对齐

/**
 * 「设为地面」存在节点参数 align 里的整体摆放：X' = R·X + t（X 是跟踪数据里的坐标，画面宽为单位）。
 * 摄像机、点云、路线一起套：摄像机位置 C' = R·C + t，朝向 M' = R·M。
 * 重新跟踪 / 清除时一起清掉（坐标系跟着跟踪数据走，换了数据就对不上了）。
 */
export type TrackAlign = {
  /** R 的四元数 x y z w */
  q: [number, number, number, number]
  t: Vec3
}

const aligns = new Map<string, TrackAlign | null>()

export function decodeTrackAlign(raw: unknown): TrackAlign | null {
  if (typeof raw !== 'string' || !raw) return null
  const hit = aligns.get(raw)
  if (hit !== undefined) return hit
  let out: TrackAlign | null = null
  try {
    const j = JSON.parse(raw) as { q?: unknown; t?: unknown }
    const q = Array.isArray(j.q) ? j.q.map(Number) : []
    const t = Array.isArray(j.t) ? j.t.map(Number) : []
    const n = Math.hypot(...q)
    if (q.length === 4 && t.length === 3 && [...q, ...t].every(Number.isFinite) && n > 1e-9) {
      out = { q: [q[0] / n, q[1] / n, q[2] / n, q[3] / n] as TrackAlign['q'], t: t as Vec3 }
    }
  } catch {
    out = null
  }
  aligns.set(raw, out)
  while (aligns.size > 16) aligns.delete(aligns.keys().next().value as string)
  return out
}

export function encodeTrackAlign(align: TrackAlign): string {
  const r = (v: number): number => Number(v.toFixed(7))
  return JSON.stringify({ q: align.q.map(r), t: align.t.map(r) })
}

/** 旋转矩阵（按行）+ 平移 → 对齐 */
export function trackAlignFrom(R: ArrayLike<number>, t: ArrayLike<number>): TrackAlign {
  return { q: matToQuat(Array.from(R)), t: [t[0] as number, t[1] as number, t[2] as number] }
}

/** 对齐的旋转矩阵（按行）；没有对齐 = 单位阵 */
export function trackAlignMatrix(align: TrackAlign | null | undefined): number[] {
  return align ? quatToMat(align.q) : [1, 0, 0, 0, 1, 0, 0, 0, 1]
}

/** 跟踪数据里的一个点 → 对齐之后（画面宽为单位） */
export function alignPoint(align: TrackAlign | null | undefined, v: ArrayLike<number>): Vec3 {
  if (!align) return [v[0] as number, v[1] as number, v[2] as number]
  const p = mv(quatToMat(align.q), v)
  return [p[0] + align.t[0], p[1] + align.t[1], p[2] + align.t[2]]
}

// ---------------------------------------------------------------- 取用

/** 这一帧（子时间线局部帧号）的摄像机，对齐之后：中心（画面宽为单位）、朝向矩阵（摄像机 → 世界，按行，看向 −Z） */
export function trackedPoseAt(data: CameraTrackSolve, frame: number, align?: TrackAlign | null): { center: Vec3; M: number[]; solved: boolean } {
  const k = Math.min(data.count - 1, Math.max(0, Math.round(frame) - data.start))
  const o = k * 7
  const c = data.cams
  let M = quatToMat([c[o] as number, c[o + 1] as number, c[o + 2] as number, c[o + 3] as number])
  let center: Vec3 = [c[o + 4] as number, c[o + 5] as number, c[o + 6] as number]
  if (align) {
    M = mul(quatToMat(align.q), M)
    center = alignPoint(align, center)
  }
  return { center, M, solved: data.solved[k] === 1 }
}

/** 这一帧（子时间线局部帧号）的摄像机：位置（毫米 = 画面像素）、旋转（度，YXZ） */
export function trackedCameraAt(
  data: CameraTrackSolve,
  frame: number,
  width: number,
  align?: TrackAlign | null
): { position: Vec3; rotation: Vec3; solved: boolean } {
  const pose = trackedPoseAt(data, frame, align)
  return {
    position: [pose.center[0] * width, pose.center[1] * width, pose.center[2] * width],
    rotation: rotationToEulerYXZ(pose.M),
    solved: pose.solved
  }
}

/** 摄像机走过的路线（每帧的位置，毫米，对齐之前）：视口里画一条线（对齐由线自己的变换套上） */
export function trackedPath(data: CameraTrackSolve, width: number): Float32Array {
  const out = new Float32Array(data.count * 3)
  for (let k = 0; k < data.count; k += 1) {
    out[k * 3] = (data.cams[k * 7 + 4] as number) * width
    out[k * 3 + 1] = (data.cams[k * 7 + 5] as number) * width
    out[k * 3 + 2] = (data.cams[k * 7 + 6] as number) * width
  }
  return out
}
