/**
 * 解码器本体：把「第 N 帧」变成一张可以直接画的图。
 *
 * 这一层取代 `HTMLVideoElement`。区别不在有没有硬件解码（`<video>` 内部也有），而在
 * **API 语义**：`<video>` 只能被告知一个秒数，然后由它自己决定落在哪一帧、什么时候落到；
 * 这里是 pull —— 不问就不出帧，问了就一定是第 N 帧。
 *
 * 结构：
 * - **一个文件一个 `MediaHandle`**：demux 与元数据只做一次（帧率是从真实时间戳推的，
 *   不信容器里写的那个数）。
 * - **一个读取器一个 `LevelReader`**：维护一个向前的样本迭代器（WebCodecs 硬解）与
 *   「下一帧是第几帧」。同一个文件可以有好几个读取器（池子按位置分配，见 pool.ts）。
 *
 * 为什么不再用 `CanvasSink`：它把**每一个**解出来的帧都画到画布上，而顺序前滚路上的帧
 * 大多用不着 —— 60fps 素材放 30fps 时间线只取偶数帧，跳剪跨过的空档一帧都不取，
 * 往前拖动的路上也只要终点那一帧。实测转换（画到画布 + 生成 ImageBitmap）的成本和
 * 解码同阶（4K 素材每帧 2~5ms），白转的那一半就是白白多花的一倍时间。
 * 现在拿的是原始样本（`VideoSampleSink`），只把真正要用的帧转换成图片，其余解完立刻关掉。
 * 转换本身仍然走 mediabunny 的 `drawWithFit`：容器里的旋转 / 翻转元数据照样被摆正。
 */

import {
  ALL_FORMATS,
  EncodedPacketSink,
  Input,
  UrlSource,
  VideoSampleSink,
  type InputVideoTrack,
  type VideoSample
} from 'mediabunny'
import { release, type CachedFrame } from './cache'
import { frameBytes, frameProbeSec, indexOfTimestamp, planAccess } from './policy'

/** 一个素材文件的事实，探测一次就记住。 */
export type MediaFacts = {
  /** 从真实帧时间戳推出来的帧率。容器里写的那个数不可靠，一律不用。 */
  fps: number
  /** 一共多少帧；容器没给足信息时为 null（这时越界只能靠解码到末尾发现）。 */
  frameCount: number | null
  /** 摆正之后的显示尺寸。 */
  width: number
  height: number
  durationSec: number
  /** 容器中首个有效媒体包的正偏移。时间线和缓存用从 0 开始的帧号。 */
  originSec?: number
  /** 这台机器能不能解这个编码。false 时调用方要退回旧路径。 */
  decodable: boolean
  /** 编码（avc / hevc / vp9 / av1…），诊断用。 */
  codec?: string | null
}

/**
 * 每个文件的字节缓存上限：用 mediabunny `UrlSource` 的默认值（64MB）。
 *
 * 同一个文件现在可能有几个读取器停在不同位置（转场两侧、跳剪前后两段、预读），
 * 缓存小了会互相把对方要的数据挤掉、反复重读。内存总量由同时打开的文件数上限兜住
 * （见 pool.ts 的 MAX_HANDLES），比原来「打开过的文件永远不关」要少。
 */
const SOURCE_CACHE_BYTES = 64 * 1024 * 1024

/** 打开一个素材文件并探测它的事实。同一个文件只该做一次。 */
export class MediaHandle {
  private keySink: EncodedPacketSink | null = null
  /** 目标帧 → 它之前（含）最近的关键帧。拖动时同一组画面会反复问，记下来。 */
  private readonly keyMemo = new Map<number, number | null>()

  private constructor(
    readonly url: string,
    readonly input: Input,
    readonly track: InputVideoTrack,
    readonly facts: MediaFacts
  ) { }

  /**
   * `known`：以前探测过的事实（文件被关掉后重新打开时）。传了就跳过帧率 / 时长探测 ——
   * 那两步要扫描几百个包的时间戳，是打开一个文件最贵的部分。
   */
  static async open(url: string, known?: MediaFacts | null): Promise<MediaHandle | null> {
    const input = new Input({
      formats: ALL_FORMATS,
      // UrlSource 走 fetch + Range，所以 4K 素材也是按需读，不会整个拉进内存。
      // kb-media 协议已经支持 206 / Content-Range（见 main/mediaProtocol.ts）。
      source: new UrlSource(url, { maxCacheSize: SOURCE_CACHE_BYTES })
    })
    try {
      const track = await input.getPrimaryVideoTrack()
      if (!track) {
        input.dispose()
        return null
      }
      if (known) return new MediaHandle(url, input, track, known)
      const decodable = await track.canDecode()
      /**
       * 帧率从真实时间戳推。容器里的 `nativeFps` 在可变帧率、错误封装、
       * 以及 30000/1001 这种分数帧率下都可能是错的，而帧号是我们唯一的坐标系 ——
       * 帧率错一点，整条时间线的取帧就会系统性偏移。
       */
      const metrics = await track.computeFrameRateMetrics()
      const fps = metrics.bestGuessFrameRate > 0 ? metrics.bestGuessFrameRate : 30
      // computeDuration 给出末包的结束时间戳。封装器可能让首帧从正数开始，
      // 同时调整寻址与回读的原点。音频先开始时保留其领先时间，负时间的预卷包不计入。
      const first = await track.getFirstTimestamp()
      const earliest = first > 0 ? await input.getFirstTimestamp().catch(() => 0) : 0
      const originSec = Number.isFinite(earliest) ? Math.max(0, Math.min(first, earliest)) : 0
      const durationSec = Math.max(0, (await track.computeDuration()) - originSec)
      /**
       * 帧数向上取整。向下取整会让「最后一帧」这个合法请求被 clamp 掉一帧，
       * 表现是片段结尾少一帧画面。
       */
      const frameCount = durationSec > 0 ? Math.max(1, Math.ceil(durationSec * fps - 1e-7)) : null
      return new MediaHandle(url, input, track, {
        fps,
        frameCount,
        width: await track.getDisplayWidth(),
        height: await track.getDisplayHeight(),
        durationSec,
        originSec,
        decodable,
        codec: await track.getCodec().catch(() => null)
      })
    } catch (error) {
      input.dispose()
      throw error
    }
  }

  /**
   * 第 `index` 帧之前（含）最近的关键帧是第几帧。查不到返回 null。
   *
   * 只读容器的索引（`metadataOnly`），不读包数据：MP4 是查样本表，WebM 是查 Cues，
   * 都是内存里的二分查找。用它决定「前滚还是重开」，以及往回拖时从哪里开始整组缓存。
   */
  async keyIndexAtOrBefore(index: number): Promise<number | null> {
    if (this.keyMemo.has(index)) return this.keyMemo.get(index) ?? null
    const fps = this.facts.fps
    let result: number | null = null
    try {
      this.keySink ??= new EncodedPacketSink(this.track)
      const packet = await this.keySink.getKeyPacket((this.facts.originSec ?? 0) + frameProbeSec(index, fps), { metadataOnly: true })
      result = packet ? indexOfTimestamp(packet.timestamp - (this.facts.originSec ?? 0), fps) : null
    } catch {
      result = null
    }
    if (this.keyMemo.size > 2048) this.keyMemo.clear()
    this.keyMemo.set(index, result)
    return result
  }

  dispose(): void {
    try {
      this.input.dispose()
    } catch {
      /* 已经关过了 */
    }
  }
}

/** 一次取帧的统计，交给上层记日志。 */
export type PullStats = {
  /** 解码了几帧（含路上不需要、解完就关掉的）。 */
  decoded: number
  /** 其中转换成图片进了缓存的。 */
  converted: number
  /** 解完直接关掉、没转换的（不在时间线网格上 / 已经在缓存里 / 在保留范围之前）。 */
  skipped: number
  seeked: boolean
  rolled: number
  /** 中途让位给更要紧的请求（预读被正帧打断）。 */
  yielded: boolean
  /** 等解码器出帧的时间（含解码与读文件）。 */
  waitMs: number
  /** 转换成图片的时间。 */
  convertMs: number
}

export type PullOptions = {
  /**
   * 从这一帧起（含）在路上顺手把「时间线会取到」的帧也转换并缓存。
   * 默认等于目标帧，也就是只缓存目标帧本身。往回拖时设成这组画面的关键帧，
   * 下一次往回挪就是查表。
   */
  keepFrom?: number
  /** 这一帧会不会被时间线取到。不传 = 每帧都会。 */
  onGrid?: (index: number) => boolean
  /** 这一帧已经在缓存里了吗：在的就不再转换。 */
  cached?: (index: number) => boolean
  /** 需要重开迭代器时从哪一帧开始（往回拖整组缓存时传关键帧）。默认从目标帧开始。 */
  seekFrom?: number
  /** 目标帧之前最近的关键帧（决定前滚还是重开）。不传就按固定阈值。 */
  keyIndex?: number | null
  /**
   * 有更要紧的请求在等 / 这个请求已经没人要了：返回 true 就在两帧之间停下，
   * 解码器位置仍然有效（下一个请求从这里接着往前解，路上的工作不白做）。
   */
  shouldYield?: () => boolean
  /** 素材已经替换，连第一张返回的帧也不应再交付。 */
  cancelled?: () => boolean
  /**
   * 长距离前滚时，每隔这么多毫秒把路上一张「时间线会取到」的帧也转换缓存（进度帧）。
   * 拖动 / 播放时画面可以先拿它顶上，而不是一直停在原地等解码器走到目标。导出不用。
   */
  progressMs?: number
}

/**
 * 把一个样本转换成可缓存的 `ImageBitmap`：画到池化画布（摆正旋转 / 翻转、缩放到档位），
 * 再从画布取一份不可变的快照。
 *
 * 缩小超过两倍时走 mipmap 链（先画到 2^k 倍尺寸再逐级减半）：一次性双线性缩小四倍以上
 * 会跳过像素、出锯齿。`levelFor` 给出的档位总是素材尺寸的 1/2^k，所以只有素材比工程
 * 大四倍以上（4K 素材放进 540p 工程）才会走到这条路。
 */
class FrameConverter {
  private readonly canvases: Array<HTMLCanvasElement | OffscreenCanvas | null> = [null, null]
  private turn = 0
  private scratch: HTMLCanvasElement | OffscreenCanvas | null = null

  constructor(
    private readonly width: number,
    private readonly height: number,
    private readonly readback: boolean
  ) { }

  private make(width: number, height: number): HTMLCanvasElement | OffscreenCanvas {
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      return canvas
    }
    return new OffscreenCanvas(width, height)
  }

  private context(canvas: HTMLCanvasElement | OffscreenCanvas): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D {
    // alpha 必须开：抠像素材 / 透明 MG 场景是带透明通道的，不开会被压成黑底
    const ctx = canvas.getContext('2d', { alpha: true, willReadFrequently: this.readback }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
    if (!ctx) throw new Error('拿不到 2D 画布上下文，无法转换解码帧')
    return ctx
  }

  /**
   * 把样本画到池化画布上（同步），返回那块画布。调用方画完**立刻** close 样本，
   * 再对画布 `createImageBitmap` —— 样本对应的是硬件解码器的输出缓冲，多压一会儿解码器就得停下来等。
   *
   * 两块画布轮流用：`createImageBitmap(canvas)` 拿走的是快照，但快照生成之前
   * 下一帧就画上来的话会覆盖掉。轮换让「这一帧的快照」和「下一帧的绘制」落在不同的画布上。
   */
  draw(sample: VideoSample): HTMLCanvasElement | OffscreenCanvas {
    const slot = this.turn
    this.turn = (this.turn + 1) % this.canvases.length
    const canvas = (this.canvases[slot] ??= this.make(this.width, this.height))
    const ctx = this.context(canvas)
    const sw = sample.displayWidth
    const sh = sample.displayHeight
    let mip = 0
    if (2 * this.width < sw && 2 * this.height < sh) {
      mip = Math.floor(Math.log2(Math.min(sw / this.width, sh / this.height)))
    }
    ctx.imageSmoothingQuality = 'high'
    if (mip <= 0) {
      // copy：整块替换（含透明度），不用先清屏
      ctx.globalCompositeOperation = 'copy'
      sample.drawWithFit(ctx, { fit: 'fill' })
      ctx.globalCompositeOperation = 'source-over'
    } else {
      const big = { width: this.width * 2 ** mip, height: this.height * 2 ** mip }
      if (!this.scratch || this.scratch.width !== big.width || this.scratch.height !== big.height) {
        this.scratch = this.make(big.width, big.height)
      }
      const scratch = this.scratch
      const sctx = this.context(scratch)
      sctx.imageSmoothingQuality = 'high'
      sctx.globalCompositeOperation = 'copy'
      sample.drawWithFit(sctx, { fit: 'fill' })
      for (let level = mip; level > 1; level -= 1) {
        const lw = this.width * 2 ** level
        const lh = this.height * 2 ** level
        sctx.drawImage(scratch, 0, 0, lw, lh, 0, 0, lw / 2, lh / 2)
      }
      sctx.globalCompositeOperation = 'source-over'
      ctx.globalCompositeOperation = 'copy'
      ctx.drawImage(scratch, 0, 0, this.width * 2, this.height * 2, 0, 0, this.width, this.height)
      ctx.globalCompositeOperation = 'source-over'
    }
    return canvas
  }

  /**
   * 立刻释放画布的显存（把尺寸设成 0），不等 GC。
   *
   * 画布的显存不算在 JS 堆里，GC 感受不到压力，读取器一多一换（换工程、换取源口径、闲置回收）
   * 就会在 GPU 进程里越积越多 —— 实测整轮测速下来 GPU 进程涨到 2GB，硬件解码随之变慢到个位数帧率。
   */
  dispose(): void {
    for (const canvas of [...this.canvases, this.scratch]) {
      if (!canvas) continue
      canvas.width = 0
      canvas.height = 0
    }
    this.canvases.fill(null)
    this.scratch = null
  }
}

/**
 * 一个读取器：维护一个向前的样本迭代器和「下一帧是第几帧」。
 *
 * **契约：同一时刻只能有一个人在用它。** `pull()` 和 `dispose()` 都会改
 * `iterator` / `nextIndex`，并发进来就会互相抽走迭代器 —— 表现是
 * 「A VideoSample was garbage collected without first being closed」、seek 次数爆炸、
 * 以及返回的帧不是请求的那一帧。这个契约由 `FrameSourcePool` 的按读取器串行队列保证。
 */
export class LevelReader {
  private readonly sink: VideoSampleSink
  private readonly converter: FrameConverter
  private iterator: AsyncGenerator<VideoSample, void, unknown> | null = null
  /** 迭代器下一次吐出来的会是第几帧；null = 位置未知（还没开始 / 刚重开）。 */
  private nextIndex: number | null = null
  private closed = false

  constructor(
    private readonly handle: MediaHandle,
    readonly level: { width: number; height: number },
    readback = false
  ) {
    this.sink = new VideoSampleSink(handle.track)
    this.converter = new FrameConverter(level.width, level.height, readback)
  }

  /** 解码器现在停在哪（下一帧的帧号）。池子按它给请求挑读取器。 */
  get position(): number | null {
    return this.nextIndex
  }

  /** 转换成可缓存的图片，并**在等快照之前**就把样本关掉（见 FrameConverter.draw）。 */
  private async convertAndClose(sample: VideoSample, index: number, stats: PullStats): Promise<CachedFrame> {
    const at = performance.now()
    let canvas: HTMLCanvasElement | OffscreenCanvas
    try {
      canvas = this.converter.draw(sample)
    } finally {
      sample.close()
    }
    const image = await createImageBitmap(canvas)
    stats.convertMs += performance.now() - at
    stats.converted += 1
    return {
      image,
      index,
      width: this.level.width,
      height: this.level.height,
      bytes: frameBytes(this.level)
    }
  }

  /**
   * 流在目标帧之前就结束了：重新落到最后一张真实帧（`index`）上，把它按 `asIndex` 交出去。
   * 只在素材末尾发生（容器声明的时长比实际内容长），多一次 seek 无所谓 ——
   * 换来的是解码路上一帧都不用多压着（见 convertAndClose）。
   */
  private async grabTail(index: number, asIndex: number, stats: PullStats, cancelled: () => boolean): Promise<CachedFrame | null> {
    stats.seeked = true
    await this.restartAt(index)
    const iterator = this.iterator
    if (!iterator || cancelled()) return null
    const waitAt = performance.now()
    const step = await iterator.next()
    stats.waitMs += performance.now() - waitAt
    if (cancelled() || this.iterator !== iterator) {
      if (!step.done) step.value.close()
      return null
    }
    if (step.done) {
      this.iterator = null
      this.nextIndex = null
      return null
    }
    const sample = step.value
    this.nextIndex = indexOfTimestamp(sample.timestamp - (this.handle.facts.originSec ?? 0), this.handle.facts.fps) + 1
    stats.decoded += 1
    return this.convertAndClose(sample, asIndex, stats)
  }

  /**
   * 把解码器移到 `target` 帧并返回那一帧；路上「要缓存的」帧都交给 `remember`。
   *
   * 返回 null 有两种：这个文件一帧都解不出来（容器坏了 / 编码不支持），
   * 或者中途让位了（`stats.yielded`）。
   * 流提前结束（容器声明的时长比实际长）时返回最后一张真实帧 —— 那是最诚实的答案。
   */
  async pull(
    target: number,
    remember: (frame: CachedFrame) => void,
    opts: PullOptions = {}
  ): Promise<{ frame: CachedFrame | null; stats: PullStats }> {
    const stats: PullStats = {
      decoded: 0,
      converted: 0,
      skipped: 0,
      seeked: false,
      rolled: 0,
      yielded: false,
      waitMs: 0,
      convertMs: 0
    }
    const cancelled = (): boolean => this.closed || Boolean(opts.cancelled?.())
    if (cancelled()) return { frame: null, stats }
    const fps = this.handle.facts.fps
    const access = planAccess(this.nextIndex, target, opts.keyIndex)
    if (access.kind === 'seek') {
      stats.seeked = true
      await this.restartAt(Math.min(target, opts.seekFrom ?? target))
    } else {
      stats.rolled = access.frames
    }
    const keepFrom = Math.min(target, opts.keepFrom ?? target)
    let result: CachedFrame | null = null
    let reached = Number.NEGATIVE_INFINITY
    let lastConvertAt = performance.now()
    for (; ;) {
      const iterator = this.iterator
      if (!iterator) break
      if (cancelled() || (stats.decoded > 0 && opts.shouldYield?.())) {
        stats.yielded = true
        break
      }
      const waitAt = performance.now()
      const step = await iterator.next()
      stats.waitMs += performance.now() - waitAt
      if (cancelled() || this.iterator !== iterator) {
        if (!step.done) step.value.close()
        stats.yielded = true
        break
      }
      if (step.done) {
        // 迭代到流末尾：迭代器已自行清理，位置作废
        this.iterator = null
        this.nextIndex = null
        break
      }
      const sample = step.value
      const index = indexOfTimestamp(sample.timestamp - (this.handle.facts.originSec ?? 0), fps)
      this.nextIndex = index + 1
      stats.decoded += 1
      reached = index
      const isTarget = index >= target
      const onGrid = opts.onGrid?.(index) ?? true
      /**
       * 路上的帧要不要留：
       * - 在保留范围里（往回拖整组缓存 / 拖动预热）、时间线会取到、还不在缓存里；
       * - 或者离上一次转换已经超过 `progressMs`（长距离前滚时隔一段留一张进度帧，
       *   画面可以先用它顶上，不必干等解码器走到目标）。
       */
      const wanted =
        isTarget ||
        (onGrid &&
          !(opts.cached?.(index) ?? false) &&
          (index >= keepFrom ||
            (opts.progressMs !== undefined && performance.now() - lastConvertAt >= opts.progressMs)))
      if (!wanted) {
        /**
         * 不要的帧**立刻**关掉，一帧都不压。
         *
         * 样本背后是硬件解码器的输出缓冲。mediabunny 自己已经排着最多 8 张解好的帧，
         * 这里再多压一张，解码器就拿不到空闲缓冲，只能「关一张、解一张」地走 ——
         * 实测从每帧 0.8ms 掉到 4.5~5.7ms。
         */
        sample.close()
        stats.skipped += 1
        continue
      }
      const frame = await this.convertAndClose(sample, index, stats)
      if (cancelled()) {
        release(frame)
        stats.yielded = true
        break
      }
      lastConvertAt = performance.now()
      remember(frame)
      if (isTarget) {
        result = frame
        break
      }
    }
    /**
     * 流在 target 之前就结束了（容器声明的时长比实际内容长，很常见）。
     * 最后一张真实帧就是答案，并且**按请求的帧号**也记一份 —— 这样停在素材末尾
     * 只花一次查表，不会每帧都重新 seek + 解码到末尾。
     */
    if (!result && !cancelled() && !stats.yielded && Number.isFinite(reached) && reached < target) {
      const tail = await this.grabTail(reached, target, stats, cancelled)
      if (tail && cancelled()) {
        release(tail)
        stats.yielded = true
      } else if (tail) {
        remember(tail)
        result = tail
      }
    }
    return { frame: result, stats }
  }

  private async restartAt(index: number): Promise<void> {
    await this.stopIterator()
    // 从这一帧的展示区间中部开始。mediabunny 内部会 seek 到不晚于它的关键帧再解到这里，
    // 起点之前的帧在解码器里解完就丢，不会交给我们
    if (this.closed) return
    this.iterator = this.sink.samples((this.handle.facts.originSec ?? 0) + frameProbeSec(index, this.handle.facts.fps))
    this.nextIndex = null
  }

  private async stopIterator(): Promise<void> {
    const iterator = this.iterator
    this.iterator = null
    this.nextIndex = null
    if (!iterator) return
    try {
      // 手动用完迭代器要 return()，否则内部解码器不会释放、预解码的样本也没人关
      await iterator.return()
    } catch {
      /* 已经结束的迭代器再 return 会抛，无所谓 */
    }
  }

  async dispose(): Promise<void> {
    this.closed = true
    await this.stopIterator()
    this.converter.dispose()
  }
}
