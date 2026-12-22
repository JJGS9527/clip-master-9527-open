/**
 * 动图（GIF）按时间取帧：时间线上的 GIF 片段按「片段内的源时间」播放，预览和导出走同一条路，画面逐帧一致。
 *
 * - 帧时长从 GIF 文件里直接读（gifTiming.ts，和浏览器 / FFmpeg 同一个口径）；
 * - 解码用 WebCodecs 的 ImageDecoder（Chromium 内置，给出的是已经按 disposal 合成好的整帧）；
 * - 循环播放：片段比动图长就一直循环。不看文件里写的循环次数 —— 不少 GIF 没写循环扩展，
 *   浏览器里只播一遍，放到时间线上就会停在最后一帧，不是想要的效果；
 * - 单帧 GIF、打不开的、太大的不走这里（返回 null），调用方照静帧画。
 *
 * 每个引擎（预览 / 导出 / 复合片段子引擎）各有一份：缓存的帧按字节预算淘汰，
 * 这一轮合成要用的帧钉住不许淘汰（淘汰会 close 掉 ImageBitmap，画到一半就成了空图）。
 */
import type { CachedFrame } from '@kb/frame-source'
import { GIF_DEFAULT_DELAY_MS, gifFrameAt, parseGifTiming, timingFromDurations, type GifTiming } from './gifTiming'
import { previewLog } from './previewLog'

/** 文件超过这个大小不逐帧解（整个读进内存解码太重），退回静帧 */
const MAX_FILE_BYTES = 96 * 1024 * 1024
/** 同时开着的解码器最多几个（每个都攥着一份文件数据）：再多就关掉最久没用的 */
const MAX_OPEN = 24
/** 默认帧缓存预算 */
const DEFAULT_BUDGET_BYTES = 160 * 1024 * 1024

/** 可能会动的图：目前只认 GIF（单帧的打开之后按静帧处理） */
export function isAnimatedImagePath(path: string): boolean {
  return /\.gif$/i.test(path.split(/[?#]/)[0] ?? '')
}

type Opened = {
  decoder: ImageDecoder
  timing: GifTiming
  /** 这个文件的解码一个接一个排队：ImageDecoder 顺着解最快，也省得同一帧解两遍 */
  queue: Promise<unknown>
  lastUsed: number
  /** 最近一次给出去的那一帧的缓存键（播放中目标帧还没解好时先拿它顶着） */
  lastKey: string
}

type Entry =
  | { state: 'loading'; ready: Promise<Opened | null> }
  | { state: 'ready'; opened: Opened }
  /** 单帧 / 打不开 / 太大：按静帧画 */
  | { state: 'still' }

type Size = { width: number; height: number }

export class AnimatedImageStore {
  private readonly entries = new Map<string, Entry>()
  /** 解好的帧：键 `url|宽x高|帧号`，Map 的插入顺序就是 LRU 顺序 */
  private readonly cache = new Map<string, CachedFrame>()
  private readonly inflight = new Map<string, Promise<CachedFrame | null>>()
  private bytes = 0
  /** 这一轮合成要用的帧（beginFrame 时清空） */
  private pinned = new Set<string>()
  private useSeq = 0
  private disposed = false

  constructor(private readonly budgetBytes = DEFAULT_BUDGET_BYTES) { }

  /** 每轮合成开始时调：上一轮钉住的帧可以淘汰了 */
  beginFrame(): void {
    this.pinned = new Set()
  }

  /** 已经确定按静帧画（单帧 / 打不开 / 太大） */
  isStill(url: string): boolean {
    return this.entries.get(url)?.state === 'still'
  }

  /** 缓存里已经有 seconds 这一刻的帧就同步给（钉住），没有返回 null */
  peek(url: string, seconds: number, want: Size): CachedFrame | null {
    const entry = this.entries.get(url)
    if (entry?.state !== 'ready') return null
    const opened = entry.opened
    const key = this.keyOf(url, opened, gifFrameAt(opened.timing, seconds * 1000), want)
    const hit = this.cache.get(key)
    if (!hit) return null
    this.touch(key, hit)
    this.handOut(key, opened)
    return hit
  }

  /** 最近一次给出去的那一帧（同一个文件）：播放中目标帧还没解好时先拿它顶，免得闪回静帧 */
  standIn(url: string): CachedFrame | null {
    const entry = this.entries.get(url)
    if (entry?.state !== 'ready' || !entry.opened.lastKey) return null
    // 已经被淘汰（close 掉）的不在缓存里，不会给出去
    const frame = this.cache.get(entry.opened.lastKey)
    if (!frame) return null
    this.pinned.add(entry.opened.lastKey)
    return frame
  }

  /**
   * seconds（片段内的源时间，秒）这一刻该显示的帧，循环播放。want = 解码目标尺寸（等比缩进去，不放大）。
   * 返回 null = 不是动图（单帧 / 打不开 / 太大），调用方照静帧画。
   */
  async frameAt(url: string, seconds: number, want: Size): Promise<CachedFrame | null> {
    const opened = await this.open(url)
    if (!opened || this.disposed) return null
    const count = opened.timing.durations.length
    const index = gifFrameAt(opened.timing, seconds * 1000)
    const frame = await this.decode(url, opened, index, want)
    if (frame) this.handOut(this.keyOf(url, opened, index, want), opened)
    // 顺手把下一帧解上（播放中下一轮合成多半就要它）
    if (count > 1) void this.decode(url, opened, (index + 1) % count, want)
    return frame
  }

  /** 全部丢掉（换工程时调） */
  clear(): void {
    for (const entry of this.entries.values()) if (entry.state === 'ready') entry.opened.decoder.close()
    this.entries.clear()
    for (const frame of this.cache.values()) closeImage(frame)
    this.cache.clear()
    this.inflight.clear()
    this.pinned = new Set()
    this.bytes = 0
  }

  dispose(): void {
    this.disposed = true
    this.clear()
  }

  private keyOf(url: string, opened: Opened, index: number, want: Size): string {
    const size = fitSize(opened.timing, want)
    return `${url}|${size.width}x${size.height}|${index}`
  }

  private handOut(key: string, opened: Opened): void {
    this.pinned.add(key)
    opened.lastKey = key
    opened.lastUsed = ++this.useSeq
  }

  private touch(key: string, frame: CachedFrame): void {
    this.cache.delete(key)
    this.cache.set(key, frame)
  }

  private open(url: string): Promise<Opened | null> {
    const entry = this.entries.get(url)
    if (entry?.state === 'ready') return Promise.resolve(entry.opened)
    if (entry?.state === 'loading') return entry.ready
    if (entry?.state === 'still') return Promise.resolve(null)
    const ready = this.load(url)
    this.entries.set(url, { state: 'loading', ready })
    return ready
  }

  private async load(url: string): Promise<Opened | null> {
    const still = (reason: string, data?: Record<string, unknown>): null => {
      this.entries.set(url, { state: 'still' })
      if (reason) previewLog.warnOnce(`gif-still:${url}`, 'gif', reason, { url: url.length > 160 ? `${url.slice(0, 160)}…` : url, ...data })
      return null
    }
    try {
      if (typeof ImageDecoder === 'undefined') return still('这个环境没有 ImageDecoder，GIF 只显示第一帧')
      const response = await fetch(url)
      if (!response.ok) return still('GIF 读不出来，只显示第一帧', { status: response.status })
      const declared = Number(response.headers.get('content-length') ?? 0)
      if (declared > MAX_FILE_BYTES) return still('GIF 文件太大，不逐帧播放，只显示第一帧', { bytes: declared })
      const data = new Uint8Array(await response.arrayBuffer())
      if (data.byteLength > MAX_FILE_BYTES) return still('GIF 文件太大，不逐帧播放，只显示第一帧', { bytes: data.byteLength })
      const parsed = parseGifTiming(data)
      if (!parsed || parsed.width <= 0 || parsed.height <= 0) return still('GIF 文件头读不懂，只显示第一帧')
      // 单帧：不用开解码器
      if (parsed.durations.length <= 1) return still('')
      const decoder = new ImageDecoder({ data, type: 'image/gif' })
      await decoder.tracks.ready
      await decoder.completed
      const frameCount = decoder.tracks.selectedTrack?.frameCount ?? 0
      if (frameCount <= 1) {
        decoder.close()
        return still('')
      }
      // 以解码器认出来的帧数为准（文件截断时两边可能差一两帧）；帧时长按文件里写的
      const durations = Array.from({ length: frameCount }, (_, i) => parsed.durations[i] ?? GIF_DEFAULT_DELAY_MS)
      const opened: Opened = {
        decoder,
        timing: timingFromDurations(durations, parsed.width, parsed.height),
        queue: Promise.resolve(),
        lastUsed: ++this.useSeq,
        lastKey: ''
      }
      if (this.disposed) {
        decoder.close()
        return null
      }
      this.entries.set(url, { state: 'ready', opened })
      this.closeIdleDecoders()
      previewLog.count('gif.opened')
      return opened
    } catch (error) {
      return still('GIF 解码失败，只显示第一帧', { error: error instanceof Error ? error.message : String(error) })
    }
  }

  private decode(url: string, opened: Opened, index: number, want: Size): Promise<CachedFrame | null> {
    const size = fitSize(opened.timing, want)
    const key = `${url}|${size.width}x${size.height}|${index}`
    const hit = this.cache.get(key)
    if (hit) {
      this.touch(key, hit)
      return Promise.resolve(hit)
    }
    const pending = this.inflight.get(key)
    if (pending) return pending
    /** 排到时解码器还是不是这一个（换工程 / 关掉闲置解码器之后，排着的解码就作废） */
    const current = (): boolean => {
      const entry = this.entries.get(url)
      return !this.disposed && entry?.state === 'ready' && entry.opened === opened
    }
    const job = opened.queue
      .then(async (): Promise<CachedFrame | null> => {
        if (!current()) return null
        const result = await opened.decoder.decode({ frameIndex: index, completeFramesOnly: true })
        const source = result.image
        try {
          const scaled = size.width !== source.displayWidth || size.height !== source.displayHeight
          const image = await createImageBitmap(
            source,
            scaled ? { resizeWidth: size.width, resizeHeight: size.height, resizeQuality: 'high' } : undefined
          )
          const frame: CachedFrame = { image, index, width: image.width, height: image.height, bytes: image.width * image.height * 4 }
          if (!current()) {
            image.close()
            return null
          }
          this.remember(key, frame)
          previewLog.count('gif.decoded')
          return frame
        } finally {
          source.close()
        }
      })
      .catch((error: unknown) => {
        // 解码器已经被关掉（换工程 / 闲置回收）时解失败是预期的，不报
        if (current()) {
          previewLog.warnOnce(`gif-frame:${url}`, 'gif', 'GIF 有帧解不出来，这几帧照静帧画', {
            index,
            error: error instanceof Error ? error.message : String(error)
          })
        }
        return null
      })
      .finally(() => {
        this.inflight.delete(key)
      })
    opened.queue = job
    this.inflight.set(key, job)
    return job
  }

  private remember(key: string, frame: CachedFrame): void {
    const old = this.cache.get(key)
    if (old) {
      this.bytes -= old.bytes
      if (old !== frame) closeImage(old)
    }
    this.cache.set(key, frame)
    this.bytes += frame.bytes
    if (this.bytes <= this.budgetBytes) return
    for (const [oldKey, oldFrame] of this.cache) {
      if (this.bytes <= this.budgetBytes) break
      if (oldKey === key || this.pinned.has(oldKey)) continue
      this.cache.delete(oldKey)
      this.bytes -= oldFrame.bytes
      closeImage(oldFrame)
    }
  }

  /** 开着的解码器太多：关掉最久没用的（它们的帧一起丢掉，再用到时重新打开） */
  private closeIdleDecoders(): void {
    const ready = [...this.entries].filter((item): item is [string, { state: 'ready'; opened: Opened }] => item[1].state === 'ready')
    if (ready.length <= MAX_OPEN) return
    ready.sort((a, b) => a[1].opened.lastUsed - b[1].opened.lastUsed)
    for (const [url, entry] of ready.slice(0, ready.length - MAX_OPEN)) {
      const prefix = `${url}|`
      if ([...this.pinned].some((key) => key.startsWith(prefix))) continue
      entry.opened.decoder.close()
      this.entries.delete(url)
      for (const [key, frame] of this.cache) {
        if (!key.startsWith(prefix)) continue
        this.cache.delete(key)
        this.bytes -= frame.bytes
        closeImage(frame)
      }
    }
  }
}

/** 解码尺寸：原图等比缩进 want 里（不放大），宽高至少 1 */
function fitSize(timing: GifTiming, want: Size): Size {
  const scale = Math.min(1, want.width / timing.width, want.height / timing.height)
  return { width: Math.max(1, Math.round(timing.width * scale)), height: Math.max(1, Math.round(timing.height * scale)) }
}

function closeImage(frame: CachedFrame): void {
  const image = frame.image
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close()
}
