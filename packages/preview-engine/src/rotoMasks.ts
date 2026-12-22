/**
 * 智能抠像「跟踪主体」的逐帧遮罩（.kbroto，格式见 rotoCodec.ts）在引擎这一侧：
 * 按路径懒加载整个文件（kb-media fetch，一次读进来），按当帧素材时间解出那一帧的 alpha。
 *
 * - 预览：没加载完的帧先用参考帧的智能遮罩顶着，加载完通知重画（onRotoMasksChanged）；
 * - 导出：引擎的准备遍调 warmRoto 排进等待，settleSources 等 rotoPending() 全部落地再合成，
 *   所以成品里不会出现「前几帧没抠」。
 * - 加载失败（缓存被清了 / 文件坏了）记下来不再重试，面板提示重新跟踪。
 */
import { previewLog } from './previewLog'
import { decodeRotoFrame, parseRotoFile, rotoFrameBytes, rotoIndexAt, type RotoBox, type RotoFile } from './rotoCodec'

type Entry = { state: 'loading' | 'ready' | 'failed'; file?: RotoFile; promise?: Promise<boolean>; error?: string }

const files = new Map<string, Entry>()
const listeners = new Set<() => void>()
let resolver: ((path: string) => string) | null = null
/** 每读完 / 读失败一个文件加一（按帧缓存画面的地方据此判断要不要重画，见 engine.ts 的 3D合成） */
let version = 0

export function rotoMasksVersion(): number {
  return version
}

/** 路径 → 可 fetch 的地址（宿主注入，和花字图片同一个 kb-media 解析器） */
export function setRotoResolver(next: ((path: string) => string) | null): void {
  resolver = next
}

export function onRotoMasksChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notify(): void {
  version += 1
  for (const listener of listeners) {
    try {
      listener()
    } catch {
      // 监听方出错不影响别的
    }
  }
}

/**
 * 开始加载（已在加载就返回同一个 promise；已加载 / 已失败返回 null —— 没什么可等的）。
 * toUrl 不给就用 setRotoResolver 注入的。
 */
export function warmRoto(path: string, toUrl?: (path: string) => string): Promise<boolean> | null {
  if (!path) return null
  const hit = files.get(path)
  if (hit) return hit.state === 'loading' ? (hit.promise ?? null) : null
  const resolve = toUrl ?? resolver
  if (!resolve || typeof fetch !== 'function') return null
  const entry: Entry = { state: 'loading' }
  const startedAt = Date.now()
  entry.promise = (async () => {
    try {
      const res = await fetch(resolve(path))
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const file = parseRotoFile(await res.arrayBuffer())
      if (!file) throw new Error('遮罩文件格式不对')
      entry.state = 'ready'
      entry.file = file
      previewLog.info('roto', '智能抠像逐帧遮罩已加载', { path, 帧数: file.header.count, 尺寸: `${file.header.w}x${file.header.h}`, 毫秒: Date.now() - startedAt })
      return true
    } catch (error) {
      entry.state = 'failed'
      entry.error = error instanceof Error ? error.message : String(error)
      previewLog.warnOnce(`roto-fail:${path}`, 'roto', '智能抠像逐帧遮罩加载失败（缓存被清了？），这段抠像退回参考帧遮罩，需要重新跟踪', { path, detail: entry.error })
      return false
    } finally {
      delete entry.promise
      notify()
    }
  })()
  files.set(path, entry)
  // 一个文件十秒素材约 5 MB、一分钟 30 MB 上下：最多留 12 个
  if (files.size > 12) {
    // 只淘汰已经落地的旧文件（还在加载的留着，导出在等它）
    for (const [key, value] of files) {
      if (files.size <= 12) break
      if (value.state !== 'loading' && key !== path) files.delete(key)
    }
  }
  return entry.promise ?? null
}

/** 还在加载的（导出 settle 等它们） */
export function rotoPending(): Array<Promise<boolean>> {
  const out: Array<Promise<boolean>> = []
  for (const entry of files.values()) if (entry.state === 'loading' && entry.promise) out.push(entry.promise)
  return out
}

export type RotoLoadState = 'none' | 'loading' | 'ready' | 'failed'

export function rotoLoadState(path: string): RotoLoadState {
  return files.get(path)?.state ?? 'none'
}

export function rotoFileOf(path: string): RotoFile | null {
  const hit = files.get(path)
  return hit?.state === 'ready' ? (hit.file ?? null) : null
}

// ── 逐帧解码（带收缩 / 扩展），留最近几帧 ─────────────────────────────

export type RotoFrame = {
  /** 缓存 key（文件 + 帧号 + 收缩量） */
  key: string
  w: number
  h: number
  alpha: Uint8ClampedArray
  index: number
  box: RotoBox | null
  /** 主体在不在（SAM object score > 0） */
  present: boolean
}

const frameCache = new Map<string, RotoFrame>()

/** 盒式模糊一遍（行、列各一次滑窗），r 像素 */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  const n = 2 * r + 1
  for (let y = 0; y < h; y += 1) {
    const row = y * w
    let acc = 0
    for (let x = -r; x <= r; x += 1) acc += src[row + Math.min(w - 1, Math.max(0, x))]
    for (let x = 0; x < w; x += 1) {
      tmp[row + x] = acc / n
      acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)]
    }
  }
  for (let x = 0; x < w; x += 1) {
    let acc = 0
    for (let y = -r; y <= r; y += 1) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]
    for (let y = 0; y < h; y += 1) {
      out[y * w + x] = acc / n
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]
    }
  }
  return out
}

/**
 * 收缩 / 扩展遮罩（choke ∈ [-1, 1]，负 = 收缩、正 = 扩展，±1 ≈ 长边的 2%）。
 * 模糊再换阈值：盒式模糊后边缘是一段线性坡，阈值从 0.5 挪到 0.5∓0.4，边缘就往外 / 往里挪 0.8r；
 * 再按坡度拉回约 2 像素宽的软边。两遍盒式近似三角核，挪出来的边是圆的不是方的。
 */
export function chokeAlpha(alpha: Uint8ClampedArray, w: number, h: number, choke: number): Uint8ClampedArray {
  const c = Math.max(-1, Math.min(1, choke))
  if (Math.abs(c) < 0.01) return alpha
  const r = Math.max(1, Math.round(Math.abs(c) * Math.max(w, h) * 0.0125))
  const f = new Float32Array(w * h)
  for (let i = 0; i < f.length; i += 1) f[i] = alpha[i] / 255
  const b = boxBlur(boxBlur(f, w, h, r), w, h, r)
  const t = c > 0 ? 0.1 : 0.9
  const gain = Math.max(1, r * 1.2)
  const out = new Uint8ClampedArray(w * h)
  for (let i = 0; i < out.length; i += 1) out[i] = ((b[i] - t) * gain + 0.5) * 255
  return out
}

/**
 * 当帧（素材时间 srcTime）的遮罩。
 * - 'pending'：文件还在加载（预览先用参考帧遮罩顶着）；
 * - null：没有这一帧（超出跟踪范围 / 文件加载失败），调用方退回参考帧遮罩。
 */
export function rotoFrameAt(path: string, srcTime: number, choke = 0): RotoFrame | 'pending' | null {
  const entry = files.get(path)
  if (!entry || entry.state === 'loading') {
    if (!entry) warmRoto(path)
    return 'pending'
  }
  if (entry.state !== 'ready' || !entry.file) return null
  const file = entry.file
  const index = rotoIndexAt(file.header, srcTime)
  if (index < 0) return null
  const c = Math.round(Math.max(-1, Math.min(1, choke)) * 100) / 100
  const key = `${path}#${index}|${c}`
  const hit = frameCache.get(key)
  if (hit) return hit
  const { w, h } = file.header
  const alpha = new Uint8ClampedArray(w * h)
  if (!decodeRotoFrame(rotoFrameBytes(file, index), alpha)) {
    previewLog.warnOnce(`roto-frame:${path}#${index}`, 'roto', '逐帧遮罩有一帧解不开（文件损坏？）', { path, index })
    return null
  }
  const box = file.header.boxes[index] ?? null
  const frame: RotoFrame = {
    key,
    w,
    h,
    alpha: c ? chokeAlpha(alpha, w, h, c) : alpha,
    index,
    box,
    present: (file.header.scores[index] ?? 1) > 0 && box !== null
  }
  if (frameCache.size >= 6) frameCache.delete(frameCache.keys().next().value as string)
  frameCache.set(key, frame)
  return frame
}
