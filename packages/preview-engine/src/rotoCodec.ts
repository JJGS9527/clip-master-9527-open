/**
 * 逐帧遮罩（SAM 2.1 视频分割「跟踪主体」的结果）的存储格式。纯数据、不碰 DOM：
 * 主进程（apps/desktop/src/main/sam）写，引擎读，自检（tmp-audit/track-check.cjs）在 Node 里直接跑。
 *
 * ## 为什么不存进效果参数
 *
 * 一帧遮罩十几 KB，十秒素材三百帧就是几 MB。放进参数会撑大工程文件、每一步撤销都复制一份。
 * 所以遮罩落在工程缓存的「抠像」目录里（一个 .kbroto 文件），参数里只记文件路径和签名。
 *
 * ## 单帧编码：alpha 的游程编码
 *
 * 遮罩绝大部分是整段的 0 / 255，只有边缘一两圈是半透明。按字节流：
 * - `0xxxxxxx`：一个半透明像素，alpha = 7 位值 × 255 / 127；
 * - `1 v L nnnnn`：一段长度 n 的纯色（v=0 透明 / v=1 不透明），n-1 的低 5 位在本字节；
 *   L=1 时后面跟一个 LEB128 变长整数，放 (n-1) >> 5。
 * 576×1024 的人像一帧一般 10~20 KB；空帧（主体出画）只有几个字节。
 *
 * ## 文件布局（小端）
 *
 * `'KBRM'` · u32 版本(1) · u32 头长度 · 头（UTF-8 JSON，RotoHeader） · 补齐到 4 字节 ·
 * u32 偏移表（count+1 项，相对数据区开头） · 数据区（逐帧游程编码首尾相接）。
 *
 * ## 时间怎么对上
 *
 * 头里存每一帧的**素材时间**（ffmpeg showinfo 读出来的真实 pts，不是按帧率算的），
 * 引擎拿当帧的素材时间（AppliedEffect.srcTime）找最近的一帧 —— 和预览取帧的 round(t×fps) 口径一致，
 * 隔帧分析的高帧率素材（60fps 按 30 分析）自然取到最近的那张遮罩。
 */

export const ROTO_EXT = '.kbroto'
const MAGIC = [0x4b, 0x42, 0x52, 0x4d] // K B R M

export type RotoBox = [number, number, number, number]

export type RotoHeader = {
  v: 1
  /** 遮罩像素尺寸（按素材比例，长边一般 1024） */
  w: number
  h: number
  count: number
  /** 每帧的素材时间（秒），递增 */
  times: number[]
  /** 每帧主体外框（源画面归一化 x0,y0,x1,y1）；主体不在画面里（遮挡 / 出画）为 null */
  boxes: Array<RotoBox | null>
  /** 每帧的「主体在不在」打分（SAM 的 object_score_logits，≤0 = 不在） */
  scores: number[]
  /** 画提示的那一帧在 times 里的下标 */
  ref: number
  /** 分析帧率（隔帧分析时比素材帧率低），只用来判断「当帧时间是不是超出了范围」 */
  fps: number
  /** 是对哪段素材算的（资产 id / 路径），换了素材就不能用 */
  asset?: string
  source?: string
  /** 生成这份遮罩的提示签名（和智能遮罩的 key 同一套） */
  key?: string
  /** 设备 / 耗时等，只给日志看 */
  meta?: Record<string, string | number | boolean>
}

export type RotoFile = {
  header: RotoHeader
  offsets: Uint32Array
  data: Uint8Array
}

// ── 单帧 ────────────────────────────────────────────────────────────

/** alpha（0~255，w×h）→ 游程字节。≤2 当透明、≥253 当不透明，免得边缘噪声把长段打碎。 */
export function encodeRotoFrame(alpha: ArrayLike<number>): Uint8Array {
  const n = alpha.length
  let out = new Uint8Array(Math.max(64, n >> 4))
  let len = 0
  const ensure = (extra: number): void => {
    if (len + extra <= out.length) return
    const next = new Uint8Array(Math.max(out.length * 2, len + extra + 64))
    next.set(out.subarray(0, len))
    out = next
  }
  let i = 0
  while (i < n) {
    const a = alpha[i]
    if (a <= 2 || a >= 253) {
      const v = a >= 253 ? 1 : 0
      let j = i + 1
      if (v) while (j < n && alpha[j] >= 253) j += 1
      else while (j < n && alpha[j] <= 2) j += 1
      const run = j - i - 1
      ensure(6)
      if (run < 32) {
        out[len++] = 0x80 | (v << 6) | run
      } else {
        out[len++] = 0x80 | (v << 6) | 0x20 | (run & 0x1f)
        let rest = run >>> 5
        do {
          let byte = rest & 0x7f
          rest >>>= 7
          if (rest) byte |= 0x80
          out[len++] = byte
        } while (rest)
      }
      i = j
      continue
    }
    ensure(1)
    out[len++] = Math.round((a * 127) / 255) & 0x7f
    i += 1
  }
  return out.slice(0, len)
}

/** 游程字节 → alpha（写进 out，长度必须正好是 w×h）。数据坏了返回 false（out 里内容作废）。 */
export function decodeRotoFrame(bytes: Uint8Array, out: Uint8Array | Uint8ClampedArray): boolean {
  const n = out.length
  let pos = 0
  let i = 0
  const m = bytes.length
  while (i < m) {
    const b = bytes[i++]
    if (b < 0x80) {
      if (pos >= n) return false
      out[pos++] = Math.round((b * 255) / 127)
      continue
    }
    let run = b & 0x1f
    if (b & 0x20) {
      let shift = 5
      let byte = 0
      do {
        if (i >= m || shift > 35) return false
        byte = bytes[i++]
        run += (byte & 0x7f) * 2 ** shift
        shift += 7
      } while (byte & 0x80)
    }
    const count = run + 1
    if (pos + count > n) return false
    out.fill(b & 0x40 ? 255 : 0, pos, pos + count)
    pos += count
  }
  return pos === n
}

// ── 文件 ────────────────────────────────────────────────────────────

/** 头 + 逐帧编码 → 整个文件的字节 */
export function buildRotoFile(header: RotoHeader, frames: Uint8Array[]): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify({ ...header, count: frames.length }))
  const headStart = 12
  const tableStart = Math.ceil((headStart + json.length) / 4) * 4
  const dataStart = tableStart + (frames.length + 1) * 4
  let total = dataStart
  for (const f of frames) total += f.length
  const buf = new Uint8Array(total)
  const view = new DataView(buf.buffer)
  buf.set(MAGIC, 0)
  view.setUint32(4, 1, true)
  view.setUint32(8, json.length, true)
  buf.set(json, headStart)
  let offset = 0
  for (let k = 0; k <= frames.length; k += 1) {
    view.setUint32(tableStart + k * 4, offset, true)
    if (k < frames.length) {
      buf.set(frames[k], dataStart + offset)
      offset += frames[k].length
    }
  }
  return buf
}

function validHeader(h: Partial<RotoHeader> | null): h is RotoHeader {
  if (!h || h.v !== 1) return false
  const { w, h: hh, count, times, boxes, scores } = h
  if (!Number.isInteger(w) || !Number.isInteger(hh) || (w as number) < 1 || (hh as number) < 1 || (w as number) * (hh as number) > 8_000_000) return false
  if (!Number.isInteger(count) || (count as number) < 1) return false
  if (!Array.isArray(times) || times.length !== count || !times.every((t) => typeof t === 'number' && Number.isFinite(t))) return false
  if (!Array.isArray(boxes) || boxes.length !== count) return false
  if (!Array.isArray(scores) || scores.length !== count) return false
  return true
}

/** 文件字节 → 头 + 偏移表 + 数据区（不解帧，按需再解）。格式不对返回 null。 */
export function parseRotoFile(input: ArrayBuffer | Uint8Array): RotoFile | null {
  const buf = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (buf.length < 16) return null
  for (let k = 0; k < 4; k += 1) if (buf[k] !== MAGIC[k]) return null
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  if (view.getUint32(4, true) !== 1) return null
  const headLen = view.getUint32(8, true)
  if (12 + headLen > buf.length) return null
  let header: Partial<RotoHeader> | null = null
  try {
    header = JSON.parse(new TextDecoder().decode(buf.subarray(12, 12 + headLen))) as Partial<RotoHeader>
  } catch {
    return null
  }
  if (!validHeader(header)) return null
  const tableStart = Math.ceil((12 + headLen) / 4) * 4
  const dataStart = tableStart + (header.count + 1) * 4
  if (dataStart > buf.length) return null
  const offsets = new Uint32Array(header.count + 1)
  for (let k = 0; k <= header.count; k += 1) offsets[k] = view.getUint32(tableStart + k * 4, true)
  const data = buf.subarray(dataStart)
  for (let k = 0; k < header.count; k += 1) {
    if (offsets[k] > offsets[k + 1] || offsets[k + 1] > data.length) return null
  }
  return { header, offsets, data }
}

/** 第 k 帧的编码字节 */
export function rotoFrameBytes(file: RotoFile, k: number): Uint8Array {
  return file.data.subarray(file.offsets[k], file.offsets[k + 1])
}

/**
 * 素材时间 → 帧下标：取时间最近的一帧；超出覆盖范围半帧以上返回 -1（这一帧没分析过）。
 */
export function rotoIndexAt(header: RotoHeader, timeSec: number): number {
  const t = header.times
  if (!t.length || !Number.isFinite(timeSec)) return -1
  const tol = 0.5 / Math.max(1, header.fps) + 1e-3
  if (timeSec < t[0] - tol || timeSec > t[t.length - 1] + tol) return -1
  let lo = 0
  let hi = t.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (t[mid] < timeSec) lo = mid + 1
    else hi = mid
  }
  if (lo > 0 && Math.abs(t[lo - 1] - timeSec) <= Math.abs(t[lo] - timeSec)) lo -= 1
  return lo
}

// ── 效果参数里的引用 ─────────────────────────────────────────────────

/** 效果参数 roto 里存的东西：遮罩文件在哪、对哪段素材 / 哪组提示算的、覆盖哪段素材时间 */
export type RotoRef = {
  v: 1
  /** .kbroto 文件的绝对路径（工程缓存里） */
  f: string
  /** 资产 id */
  a: string
  /** 提示签名 */
  k: string
  /** 帧数、素材时间范围（面板显示用，不用打开文件） */
  n: number
  t0: number
  t1: number
  /** 主体不在画面里的帧数 */
  lost?: number
}

const refCache = new Map<string, RotoRef | null>()

export function parseRotoRef(raw: unknown): RotoRef | null {
  if (typeof raw !== 'string' || raw.length < 10) return null
  if (refCache.has(raw)) return refCache.get(raw) ?? null
  let out: RotoRef | null = null
  try {
    const j = JSON.parse(raw) as Partial<RotoRef>
    if (j.v === 1 && typeof j.f === 'string' && j.f && typeof j.a === 'string' && typeof j.k === 'string' && Number.isFinite(j.n) && Number.isFinite(j.t0) && Number.isFinite(j.t1)) {
      out = { v: 1, f: j.f, a: j.a, k: j.k, n: Number(j.n), t0: Number(j.t0), t1: Number(j.t1), lost: Number.isFinite(j.lost) ? Number(j.lost) : 0 }
    }
  } catch {
    out = null
  }
  if (refCache.size > 32) refCache.delete(refCache.keys().next().value as string)
  refCache.set(raw, out)
  return out
}

export function formatRotoRef(ref: RotoRef): string {
  return JSON.stringify({ ...ref, t0: Number(ref.t0.toFixed(4)), t1: Number(ref.t1.toFixed(4)) })
}

// ── base64（智能遮罩 v2 存进参数时用） ───────────────────────────────

export function bytesToBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x2000) s += String.fromCharCode(...bytes.subarray(i, i + 0x2000))
  return btoa(s)
}

export function base64ToBytes(text: string): Uint8Array | null {
  try {
    const s = atob(text)
    const out = new Uint8Array(s.length)
    for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i)
    return out
  } catch {
    return null
  }
}
