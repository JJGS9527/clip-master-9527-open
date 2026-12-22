/**
 * COLMAP 重建结果（sparse/N 下的 cameras.bin / images.bin / points3D.bin）的读写，和换成跟踪数据（ColmapSolve）。
 * 纯函数，不碰 Electron：tmp-audit 的自检直接拿它读真实的 COLMAP 输出。
 *
 * 二进制格式（小端，COLMAP 4.2.1 src/colmap/scene/reconstruction_io_binary.cc）：
 *   cameras.bin   u64 个数；每个：u32 camera_id、i32 model、u64 宽、u64 高、f64 参数 × N（N 由 model 定）
 *   images.bin    u64 个数；每个：u32 image_id、f64 qw qx qy qz、f64 tx ty tz（摄像机 ← 世界）、u32 camera_id、
 *                 以 \0 结尾的文件名、u64 二维点数、（f64 x、f64 y、u64 point3D_id）× 二维点数
 *   points3D.bin  u64 个数；每个：u64 point3D_id、f64 x y z、u8 r g b、f64 误差、u64 轨迹长、（u32 image_id、u32 点序号）× 轨迹长
 * image_id 不是按文件名排的（特征提取多线程，谁先处理完谁先拿号），对帧一律按文件名。
 */
import type { ColmapSolve } from '../../shared/colmapTrack'

export type ColmapCamera = { id: number; model: number; width: number; height: number; params: number[] }

export type ColmapImage = {
  id: number
  /** 摄像机 ← 世界的旋转，w x y z */
  q: [number, number, number, number]
  t: [number, number, number]
  cameraId: number
  name: string
  /** 这张图上有几个二维点对上了三维点（撑着这一帧位姿的点数）。固定机位 / 三脚架摇镜头时每帧也会「解出来」，但只有零星几个点 */
  support: number
  /** 只在 readImages(…, true) 时有：这张图上的二维点（像素，左上角像素中心是 0.5）和它对应的三维点（-1 = 没有） */
  points2D?: { xy: Float64Array; ids: Float64Array }
}

export type ColmapPoints = {
  count: number
  ids: Float64Array
  xyz: Float64Array
  rgb: Uint8Array
  error: Float64Array
  trackLength: Uint32Array
}

/** 相机模型 → 参数个数（COLMAP 的 CameraModelId 顺序） */
const MODEL_PARAMS: Record<number, number> = { 0: 3, 1: 4, 2: 4, 3: 5, 4: 8, 5: 8, 6: 12, 7: 5, 8: 4, 9: 5, 10: 12, 11: 16 }
export const MODEL_SIMPLE_PINHOLE = 0
export const MODEL_SIMPLE_RADIAL = 2

class Reader {
  o = 0
  constructor(readonly b: Buffer) { }
  need(n: number): void {
    if (this.o + n > this.b.length) throw new Error('COLMAP 模型文件不完整（读到了文件末尾）')
  }
  u8(): number {
    this.need(1)
    return this.b.readUInt8(this.o++)
  }
  u32(): number {
    this.need(4)
    const v = this.b.readUInt32LE(this.o)
    this.o += 4
    return v
  }
  i32(): number {
    this.need(4)
    const v = this.b.readInt32LE(this.o)
    this.o += 4
    return v
  }
  u64(): number {
    this.need(8)
    const v = this.b.readBigUInt64LE(this.o)
    this.o += 8
    // point3D_id 的「没有」是 2^64-1：转成 -1
    return v === 0xffffffffffffffffn ? -1 : Number(v)
  }
  f64(): number {
    this.need(8)
    const v = this.b.readDoubleLE(this.o)
    this.o += 8
    return v
  }
  cstr(): string {
    const end = this.b.indexOf(0, this.o)
    if (end < 0) throw new Error('COLMAP 模型文件不完整（文件名没有结尾）')
    const s = this.b.toString('utf8', this.o, end)
    this.o = end + 1
    return s
  }
  skip(n: number): void {
    this.need(n)
    this.o += n
  }
}

export function readCameras(buf: Buffer): ColmapCamera[] {
  const r = new Reader(buf)
  const n = r.u64()
  const out: ColmapCamera[] = []
  for (let i = 0; i < n; i += 1) {
    const id = r.u32()
    const model = r.i32()
    const width = r.u64()
    const height = r.u64()
    const count = MODEL_PARAMS[model]
    if (count === undefined) throw new Error(`不认识的 COLMAP 相机模型 ${model}`)
    const params: number[] = []
    for (let k = 0; k < count; k += 1) params.push(r.f64())
    out.push({ id, model, width, height, params })
  }
  return out
}

export function writeCameras(cams: ColmapCamera[]): Buffer {
  const size = 8 + cams.reduce((sum, cam) => sum + 24 + cam.params.length * 8, 0)
  const b = Buffer.alloc(size)
  let o = 0
  b.writeBigUInt64LE(BigInt(cams.length), o)
  o += 8
  for (const cam of cams) {
    if (MODEL_PARAMS[cam.model] !== cam.params.length) throw new Error(`相机模型 ${cam.model} 的参数个数不对（${cam.params.length}）`)
    b.writeUInt32LE(cam.id, o)
    b.writeInt32LE(cam.model, o + 4)
    b.writeBigUInt64LE(BigInt(cam.width), o + 8)
    b.writeBigUInt64LE(BigInt(cam.height), o + 16)
    o += 24
    for (const v of cam.params) {
      b.writeDoubleLE(v, o)
      o += 8
    }
  }
  return b
}

/** 带畸变的相机 → 同焦距、同主点的针孔相机（畸变丢掉） */
export function toSimplePinhole(cam: ColmapCamera): ColmapCamera {
  if (cam.model !== MODEL_SIMPLE_PINHOLE && cam.model !== MODEL_SIMPLE_RADIAL) throw new Error(`只支持 SIMPLE_PINHOLE / SIMPLE_RADIAL（这里是 ${cam.model}）`)
  return { ...cam, model: MODEL_SIMPLE_PINHOLE, params: cam.params.slice(0, 3) }
}

export function readImages(buf: Buffer, withPoints2D = false): ColmapImage[] {
  const r = new Reader(buf)
  const n = r.u64()
  const out: ColmapImage[] = []
  for (let i = 0; i < n; i += 1) {
    const id = r.u32()
    const q: [number, number, number, number] = [r.f64(), r.f64(), r.f64(), r.f64()]
    const t: [number, number, number] = [r.f64(), r.f64(), r.f64()]
    const cameraId = r.u32()
    const name = r.cstr()
    const np = r.u64()
    let points2D: ColmapImage['points2D']
    let support = 0
    if (withPoints2D) {
      const xy = new Float64Array(np * 2)
      const ids = new Float64Array(np)
      for (let k = 0; k < np; k += 1) {
        xy[k * 2] = r.f64()
        xy[k * 2 + 1] = r.f64()
        ids[k] = r.u64()
        if ((ids[k] as number) >= 0) support += 1
      }
      points2D = { xy, ids }
    } else {
      r.need(np * 24)
      // 只数对上了三维点的：point3D_id 的「没有」是 2^64-1（高低两半都是 0xffffffff），不用转 BigInt
      for (let k = 0, at = r.o + 16; k < np; k += 1, at += 24) {
        if (r.b.readUInt32LE(at) !== 0xffffffff || r.b.readUInt32LE(at + 4) !== 0xffffffff) support += 1
      }
      r.skip(np * 24)
    }
    out.push({ id, q, t, cameraId, name, support, points2D })
  }
  return out
}

export function readPoints3D(buf: Buffer): ColmapPoints {
  const r = new Reader(buf)
  const n = r.u64()
  const ids = new Float64Array(n)
  const xyz = new Float64Array(n * 3)
  const rgb = new Uint8Array(n * 3)
  const error = new Float64Array(n)
  const trackLength = new Uint32Array(n)
  for (let i = 0; i < n; i += 1) {
    ids[i] = r.u64()
    xyz[i * 3] = r.f64()
    xyz[i * 3 + 1] = r.f64()
    xyz[i * 3 + 2] = r.f64()
    rgb[i * 3] = r.u8()
    rgb[i * 3 + 1] = r.u8()
    rgb[i * 3 + 2] = r.u8()
    error[i] = r.f64()
    const len = r.u64()
    trackLength[i] = len
    r.skip(len * 8)
  }
  return { count: n, ids, xyz, rgb, error, trackLength }
}

// ---------------------------------------------------------------- 换成跟踪数据

type Q = [number, number, number, number]

/** 四元数（w x y z）→ 旋转矩阵（按行） */
export function quatWxyzToMat(q: ArrayLike<number>): number[] {
  const w = q[0] as number
  const x = q[1] as number
  const y = q[2] as number
  const z = q[3] as number
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
    2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
    2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)
  ]
}

/** 摄像机中心 C = −Rᵀ·t */
export function cameraCenter(q: ArrayLike<number>, t: ArrayLike<number>): [number, number, number] {
  const R = quatWxyzToMat(q)
  const tx = t[0] as number
  const ty = t[1] as number
  const tz = t[2] as number
  return [
    -((R[0] as number) * tx + (R[3] as number) * ty + (R[6] as number) * tz),
    -((R[1] as number) * tx + (R[4] as number) * ty + (R[7] as number) * tz),
    -((R[2] as number) * tx + (R[5] as number) * ty + (R[8] as number) * tz)
  ]
}

/** x y z w 顺序的球面插值（带符号连续） */
function slerpXyzw(a: Q, b: Q, u: number): Q {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
  const s = d < 0 ? -1 : 1
  d = Math.abs(d)
  let ka = 1 - u
  let kb = u * s
  if (d < 0.9995) {
    const th = Math.acos(Math.min(1, d))
    const sin = Math.sin(th)
    ka = Math.sin((1 - u) * th) / sin
    kb = (Math.sin(u * th) / sin) * s
  }
  const out: Q = [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb, a[3] * ka + b[3] * kb]
  const n = Math.hypot(...out) || 1
  return [out[0] / n, out[1] / n, out[2] / n, out[3] / n]
}

export type BuildSolveInput = {
  /** 精修后的针孔相机（SIMPLE_PINHOLE：f cx cy，抽帧像素） */
  camera: ColmapCamera
  images: ColmapImage[]
  points: ColmapPoints
  /** 图片文件名 → 第几个分析帧 */
  frameOf: Map<string, number>
  count: number
  first: number
  step: number
  fps: number
  videoWidth: number
  videoHeight: number
  /** 最多留多少个点（存在工程里：一万个点 base64 后约 200 KB） */
  maxPoints: number
  /** 点的平均重投影误差超过这个（抽帧像素）就不要 */
  maxPointError: number
  /** 一帧至少要有这么多个三维点撑着才算解出（少于这个的位姿靠不住，当没解出、按前后帧插值）；不给 = 不限 */
  minSupport?: number
  /** 变焦：每张图一个相机（camera_id → 相机），每帧焦距按它取，结果里带 focalsPx */
  cameras?: Map<number, ColmapCamera>
}

/** registered：真解出的帧（不算点太少的）；weak：COLMAP 给了位姿、但点太少当没解出的帧 */
export type BuildSolveOutput = { solve: ColmapSolve; registered: number; weak: number; meanError: number }

/**
 * COLMAP 结果 → 跟踪数据（OpenCV 约定，和内置求解器的 CameraSolveRaw 同一个格式）。
 * 没解出来（或点太少，见 minSupport）的帧按前后两帧插值（转角球面插值、位置线性），两头外面的沿用端点，solved 记 0。
 */
export function buildSolve(input: BuildSolveInput): BuildSolveOutput {
  const { camera, count } = input
  const cams = new Float32Array(count * 7).fill(Number.NaN)
  const solved = new Uint8Array(count)
  const quats: Array<Q | null> = new Array(count).fill(null)
  const centers: Array<[number, number, number] | null> = new Array(count).fill(null)
  let registered = 0
  let weak = 0
  // 变焦：每帧焦距（解不出的帧留 NaN，烤的时候按前后帧插）
  const focals = input.cameras ? new Float32Array(count).fill(Number.NaN) : null
  for (const image of input.images) {
    const i = input.frameOf.get(image.name)
    if (i === undefined || i < 0 || i >= count || quats[i]) continue
    if (input.minSupport && image.support < input.minSupport) {
      weak += 1
      continue
    }
    const n = Math.hypot(...image.q) || 1
    const qn = image.q.map((v) => v / n) as Q
    quats[i] = [qn[1], qn[2], qn[3], qn[0]]
    centers[i] = cameraCenter(qn, image.t)
    solved[i] = 1
    registered += 1
    if (focals) {
      const f = input.cameras?.get(image.cameraId)?.params[0]
      if (typeof f === 'number' && Number.isFinite(f) && f > 0) focals[i] = f
    }
  }
  if (!registered) throw new Error(weak ? `COLMAP 解出的 ${weak} 帧都只有零星几个三维点，位姿靠不住` : 'COLMAP 一帧都没解出来')
  const known: number[] = []
  for (let i = 0; i < count; i += 1) if (quats[i]) known.push(i)
  let k = 0
  for (let i = 0; i < count; i += 1) {
    while (k + 1 < known.length && (known[k + 1] as number) <= i) k += 1
    let q: Q
    let c: [number, number, number]
    const lo = known[k] as number
    if (quats[i]) {
      q = quats[i] as Q
      c = centers[i] as [number, number, number]
    } else if (i < lo || k + 1 >= known.length) {
      // 两头外面：沿用最近的那一帧
      const at = i < lo ? lo : (known[known.length - 1] as number)
      q = quats[at] as Q
      c = centers[at] as [number, number, number]
    } else {
      const hi = known[k + 1] as number
      const u = (i - lo) / (hi - lo)
      q = slerpXyzw(quats[lo] as Q, quats[hi] as Q, u)
      const c0 = centers[lo] as [number, number, number]
      const c1 = centers[hi] as [number, number, number]
      c = [c0[0] + (c1[0] - c0[0]) * u, c0[1] + (c1[1] - c0[1]) * u, c0[2] + (c1[2] - c0[2]) * u]
    }
    cams.set([q[0], q[1], q[2], q[3], c[0], c[1], c[2]], i * 7)
  }
  // 点：误差太大的不要，多了按轨迹长（被多少帧看到）留最稳的
  const pts = input.points
  let sumErr = 0
  let sumLen = 0
  const keep: number[] = []
  for (let j = 0; j < pts.count; j += 1) {
    const err = pts.error[j] as number
    const len = pts.trackLength[j] as number
    if (Number.isFinite(err)) {
      sumErr += err * len
      sumLen += len
    }
    if (err <= input.maxPointError && len >= 2 && Number.isFinite(pts.xyz[j * 3] as number)) keep.push(j)
  }
  if (keep.length > input.maxPoints) {
    keep.sort((a, b) => (pts.trackLength[b] as number) - (pts.trackLength[a] as number) || (pts.error[a] as number) - (pts.error[b] as number))
    keep.length = input.maxPoints
    keep.sort((a, b) => a - b)
  }
  const points = new Float32Array(keep.length * 3)
  const colors = new Uint8Array(keep.length * 3)
  keep.forEach((j, n) => {
    points[n * 3] = pts.xyz[j * 3] as number
    points[n * 3 + 1] = pts.xyz[j * 3 + 1] as number
    points[n * 3 + 2] = pts.xyz[j * 3 + 2] as number
    colors[n * 3] = pts.rgb[j * 3] as number
    colors[n * 3 + 1] = pts.rgb[j * 3 + 1] as number
    colors[n * 3 + 2] = pts.rgb[j * 3 + 2] as number
  })
  const meanError = sumLen > 0 ? sumErr / sumLen : 0
  // 变焦：整段的焦距报中位数（只给人看；烤的时候每帧按 focalsPx 取）
  const goodFocals = focals ? Array.from(focals).filter((v) => Number.isFinite(v)).sort((a, b) => a - b) : []
  const solve: ColmapSolve = {
    mode: 'full',
    fps: input.fps,
    first: input.first,
    step: input.step,
    count,
    width: camera.width,
    height: camera.height,
    videoWidth: input.videoWidth,
    videoHeight: input.videoHeight,
    focalPx: goodFocals.length ? (goodFocals[Math.floor(goodFocals.length / 2)] as number) : (camera.params[0] as number),
    ...(focals && goodFocals.length ? { focalsPx: focals } : {}),
    cams,
    solved,
    points,
    colors,
    rmsPx: meanError,
    message: ''
  }
  return { solve, registered, weak, meanError }
}
