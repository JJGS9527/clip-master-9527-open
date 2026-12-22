/**
 * 逐帧五官点（478 点人脸关键点，MediaPipe Face Mesh V2 网络）的存储格式。纯数据、不碰 DOM：
 * 主进程（apps/desktop/src/main/faceMesh）写，引擎读，自检脚本在 Node 里直接跑。
 *
 * ## 为什么不存进效果参数
 *
 * 一帧 478 个点 × 2 个坐标，一分钟 30fps 的素材就是 86 万个数。放进参数会撑大工程文件、
 * 每一步撤销都复制一份。所以和智能抠像的逐帧遮罩（.kbroto）一样，落在工程缓存的「抠像」目录里
 * （一个 .kbface 文件），参数 mesh 里只记文件路径、素材和覆盖的素材时间。
 *
 * ## 文件布局（小端）
 *
 * `'KBFM'` · u32 版本(1) · u32 头长度 · 头（UTF-8 JSON，FaceMeshHeader） · 补齐到 4 字节 ·
 * Int16 坐标（count × points × 2，源画面归一化 × scale，可以略出 0..1：脸半出画时点在画外）·
 * Uint8 权重（count 项，0–255：这一帧找没找到脸，找不到的帧前后各有几帧渐变，效果不会一下子弹出来）。
 *
 * 坐标已经在主进程做过时间平滑（不然大眼、瘦脸这类局部变形会跟着关键点的抖动一起抖）。
 *
 * ## 时间怎么对上
 *
 * 头里存每一帧的**素材时间**（ffmpeg showinfo 读出来的真实 pts），引擎拿当帧的素材时间
 * （AppliedEffect.srcTime）在相邻两帧之间线性插值 —— 工程帧率和素材帧率不同时（25 / 30）也不跳。
 */

export const FACE_MESH_EXT = '.kbface'
/** 每帧的点数：468 个面网格点 + 10 个虹膜点 */
export const FACE_POINTS = 478
/** Int16 坐标的放大倍数：±2 的范围（脸半出画时点在画外），2560 像素宽的画面上精度约 0.16 像素 */
export const FACE_COORD_SCALE = 16384

const MAGIC = [0x4b, 0x42, 0x46, 0x4d] // K B F M

export type FaceMeshHeader = {
  v: 1
  count: number
  /** 每帧几个点（478） */
  points: number
  /** 坐标的放大倍数（FACE_COORD_SCALE） */
  scale: number
  /** 每帧的素材时间（秒），递增 */
  cuts?: number[]
  times: number[]
  /** 分析帧率（素材帧率；隔帧分析时更低），只用来判断两帧之间是不是断档 */
  fps: number
  /** 分析画面的像素尺寸（摆正之后） */
  w: number
  h: number
  /** 是对哪段素材算的（资产 id / 路径），换了素材就不能用 */
  asset?: string
  source?: string
  /** 耗时等，只给日志看 */
  meta?: Record<string, string | number | boolean>
}

export type FaceMeshFile = {
  header: FaceMeshHeader
  /** count × points × 2 */
  coords: Int16Array
  /** count 项，0–255 */
  weights: Uint8Array
}

export function buildFaceMeshFile(header: FaceMeshHeader, coords: Int16Array, weights: Uint8Array): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(header))
  const headLen = 12 + json.length
  const pad = (4 - (headLen % 4)) % 4
  const coordBytes = coords.length * 2
  const total = headLen + pad + coordBytes + weights.length
  const out = new Uint8Array(total)
  out.set(MAGIC, 0)
  const view = new DataView(out.buffer)
  view.setUint32(4, 1, true)
  view.setUint32(8, json.length, true)
  out.set(json, 12)
  let offset = headLen + pad
  for (let i = 0; i < coords.length; i += 1) {
    view.setInt16(offset, coords[i], true)
    offset += 2
  }
  out.set(weights, offset)
  return out
}

/** 解析整个文件。格式不对返回 null。 */
export function parseFaceMeshFile(input: ArrayBuffer | Uint8Array): FaceMeshFile | null {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (bytes.length < 16) return null
  for (let i = 0; i < 4; i += 1) if (bytes[i] !== MAGIC[i]) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(4, true) !== 1) return null
  const jsonLen = view.getUint32(8, true)
  if (12 + jsonLen > bytes.length) return null
  let header: FaceMeshHeader
  try {
    header = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + jsonLen))) as FaceMeshHeader
  } catch {
    return null
  }
  const count = Number(header?.count)
  const points = Number(header?.points)
  if (header?.v !== 1 || !Number.isInteger(count) || count < 1 || !Number.isInteger(points) || points < 1) return null
  if (!Array.isArray(header.times) || header.times.length !== count) return null
  if (!(Number(header.scale) > 0)) return null
  const headLen = 12 + jsonLen
  const start = headLen + ((4 - (headLen % 4)) % 4)
  const n = count * points * 2
  if (start + n * 2 + count > bytes.length) return null
  const coords = new Int16Array(n)
  for (let i = 0; i < n; i += 1) coords[i] = view.getInt16(start + i * 2, true)
  const weights = bytes.slice(start + n * 2, start + n * 2 + count)
  return { header, coords, weights }
}

/**
 * 素材时间 → 用来插值的两帧和比例。超出范围（前后各留半帧）返回 null。
 * 只有一帧（图片素材）时任何时间都取这一帧。相邻两帧断档（中间有坏帧 / 可变帧率的空档）时取最近的一帧。
 */
export function faceMeshSpanAt(header: FaceMeshHeader, timeSec: number): { i0: number; i1: number; f: number } | null {
  const t = header.times
  const n = t.length
  if (!n) return null
  if (n === 1) return { i0: 0, i1: 0, f: 0 }
  const tol = 0.5 / Math.max(1, header.fps) + 1e-3
  if (!Number.isFinite(timeSec) || timeSec < t[0] - tol || timeSec > t[n - 1] + tol) return null
  if (timeSec <= t[0]) return { i0: 0, i1: 0, f: 0 }
  if (timeSec >= t[n - 1]) return { i0: n - 1, i1: n - 1, f: 0 }
  let lo = 0
  let hi = n - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (t[mid] <= timeSec) lo = mid
    else hi = mid
  }
  const gap = t[hi] - t[lo]
  if (gap <= 1e-6) return { i0: lo, i1: lo, f: 0 }
  if ((Array.isArray(header.cuts) && header.cuts.includes(hi)) || gap > 2.5 / Math.max(1, header.fps)) {
    const near = timeSec - t[lo] <= t[hi] - timeSec ? lo : hi
    return { i0: near, i1: near, f: 0 }
  }
  return { i0: lo, i1: hi, f: (timeSec - t[lo]) / gap }
}

// ── 效果参数里的引用 ─────────────────────────────────────────────────

/**
 * 效果参数 mesh 里存的一段：五官点文件在哪、对哪条素材算的、覆盖哪段素材时间。
 * 参数里是这种对象的数组（JSON）：一条效果条下面常常是同一条长素材剪成的很多段（口播的跳剪），
 * 每段用到的素材时间不连续，按素材分开算、各存一个文件。
 */
export type FaceMeshRef = {
  v: 1
  /** .kbface 文件的绝对路径（工程缓存里） */
  f: string
  /** 资产 id */
  a: string
  /** 帧数、素材时间范围（面板显示用，不用打开文件） */
  n: number
  t0: number
  t1: number
  /** 没找到脸的帧数 */
  lost?: number
}

const refsCache = new Map<string, FaceMeshRef[]>()

function cleanRef(raw: unknown): FaceMeshRef | null {
  const j = raw as Partial<FaceMeshRef> | null
  if (!j || j.v !== 1 || typeof j.f !== 'string' || !j.f || typeof j.a !== 'string') return null
  if (!Number.isFinite(j.n) || !Number.isFinite(j.t0) || !Number.isFinite(j.t1)) return null
  return { v: 1, f: j.f, a: j.a, n: Number(j.n), t0: Number(j.t0), t1: Number(j.t1), lost: Number.isFinite(j.lost) ? Number(j.lost) : 0 }
}

/** 参数 mesh → 引用列表（坏了 / 没有返回空数组） */
export function parseFaceMeshRefs(raw: unknown): FaceMeshRef[] {
  if (typeof raw !== 'string' || raw.length < 10) return []
  const hit = refsCache.get(raw)
  if (hit) return hit
  let out: FaceMeshRef[] = []
  try {
    const j = JSON.parse(raw) as unknown
    const list = Array.isArray(j) ? j : [j]
    out = list.map(cleanRef).filter((ref): ref is FaceMeshRef => ref !== null)
  } catch {
    out = []
  }
  if (refsCache.size > 32) refsCache.delete(refsCache.keys().next().value as string)
  refsCache.set(raw, out)
  return out
}

export function formatFaceMeshRefs(refs: FaceMeshRef[]): string {
  return JSON.stringify(refs.map((ref) => ({ ...ref, t0: Number(ref.t0.toFixed(4)), t1: Number(ref.t1.toFixed(4)) })))
}

/**
 * 这一帧该用哪一段：素材对得上、素材时间落在范围里（前后各放宽 0.05 秒）。
 * 只有一帧的（图片素材）不看时间。
 */
export function faceMeshRefAt(refs: FaceMeshRef[], assetId: string | undefined, srcTime: number | undefined): FaceMeshRef | null {
  for (const ref of refs) {
    if (assetId && ref.a && ref.a !== assetId) continue
    if (ref.n <= 1) return ref
    if (typeof srcTime !== 'number' || !Number.isFinite(srcTime)) continue
    if (srcTime >= ref.t0 - 0.05 && srcTime <= ref.t1 + 0.05) return ref
  }
  return null
}
