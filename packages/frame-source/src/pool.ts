/**
 * 对外的取帧入口：`frameAt(url, frameIndex, wantSize)`。
 *
 * 这是整条管线的门面，它给出的语义是引擎一直缺的那个：
 * **「给我这个文件的第 N 帧」，同步可判命中，未命中才 await。**
 *
 * 对比 `HTMLVideoElement` + `currentTime = 秒` + 漂移纠偏：
 * - 播放头是唯一坐标，帧号是它的纯函数，不累加、不漂移
 * - 拿不到就是拿不到（返回 null），绝不会悄悄给一张邻近的错帧
 * - 拖回走过的区域是哈希查表，不是 seek
 *
 * 这一层还负责把 WebCodecs 的能力用足（实测数据见 tmp-audit/decode-bench.*.json）：
 * - **一个文件可以有几个读取器**（各自一个硬件解码会话）：转场两侧、同一条素材剪成的
 *   前后两段、画中画，都是同一个文件在两个位置上同时要帧。只有一个读取器时它在两个位置
 *   之间来回 seek，原始 4K 素材一次 seek 要 300~500ms。
 * - **预读**（`setReadAhead`）：播放时引擎把接下来半秒多要用的帧按时间线顺序报上来，
 *   读取器空闲时就往前解，剪切点之后那一段也提前解好。正帧请求永远优先，预读在两帧之间让位。
 * - **只转换用得着的帧**：路上的帧解完就关，只有目标帧、预读目标、往回拖时那一组画面里
 *   时间线会取到的帧才转换成图片（转换和解码一样贵）。
 * - **往回拖整组缓存**：解码器只能向前读，往回挪一帧就是一次「从关键帧重解」。检测到在往回拖时，
 *   从这组画面的关键帧解到目标、把路上会用到的帧都留下，接下来往回挪就是查表。
 * - **关键帧感知的前滚 / 重开**：按容器索引里的关键帧位置决定前滚还是 seek。
 */

import { FrameCache, release, type CachedFrame, type FrameCacheStats } from './cache'
import {
  ROLL_FORWARD_FRAMES,
  clampIndex,
  frameBytes,
  frameKey,
  indexOfTimestamp,
  levelFor,
  onFrameGrid
} from './policy'
import { LevelReader, MediaHandle, type MediaFacts, type PullOptions, type PullStats } from './reader'

export type FrameSourceStats = FrameCacheStats & {
  /** 解出来的帧数（含路上解完就关掉的）。 */
  decoded: number
  /** 转换成图片进了缓存的帧数。 */
  converted: number
  /** 解了但没转换的帧数（不在时间线网格上 / 已在缓存 / 在保留范围之前）。 */
  skippedDecode: number
  /** 发生过多少次 seek（重开迭代器）。 */
  seeks: number
  /** 顺序前滚跨过的帧数总和。 */
  rolled: number
  /** 因为读取器上已有任务在跑而排过队的请求数。 */
  queued: number
  /** 排队等到之后发现帧已经在缓存里、一次解码都没做的请求数。 */
  lateHits: number
  /** 打开的文件数 / 读取器数。 */
  files: number
  readers: number
  /** 排到队头时已经作废、一帧都没解就放弃的请求数。 */
  abandoned: number
  /** 解到一半作废、在两帧之间停下的请求数（读取器位置保留给下一个请求）。 */
  abortedMid: number
  /** 因为没有空闲读取器而没有发起的预热次数。 */
  prefetchSkipped: number
  /** 预读转换进缓存的帧数。 */
  readAhead: number
  /** 预读被正帧请求打断（让位）的次数。 */
  yields: number
  /** 往回拖时按「整组画面」解码的次数。 */
  gopRuns: number
  /** 闲置超时被关掉的读取器数（见 IDLE_CLOSE_MS）。 */
  idleClosed: number
  /** 等解码器出帧的总时间 / 转换成图片的总时间（毫秒）。 */
  decodeWaitMs: number
  convertMs: number
}

export type FrameRequestOptions = {
  /**
   * 排到队头时再问一次「这个请求还有意义吗」。返回 true 就放弃，不解码、直接返回 null。
   * 由调用方按自己的「这一轮还算不算最新」来实现（引擎用的是 drawToken）。
   */
  stale?: () => boolean
  /** 时间线帧率：决定路上哪些帧值得顺手缓存（见 policy.onFrameGrid）。 */
  gridFps?: number
  /**
   * 租约归属。主预览和复合片段子引擎共用一个池子，各自只释放自己的租约
   * （见 FrameCache.leased 的说明）。
   */
  owner?: string
  /** 长距离前滚时隔多久留一张进度帧（见 PullOptions.progressMs）。导出不传。 */
  progressMs?: number
  /**
   * 这个请求属于哪一路画面（引擎传片段 id）。见 Slot.stream：
   * 同一个文件同时在两个位置上要帧（转场两侧、跳剪前后两段）时，各路有自己的读取器，
   * 谁也不把对方的读取器前滚走。
   */
  stream?: string
  /**
   * 同一时刻这个文件还有别的路也在要帧（转场两侧是同一个文件 / 同一个文件叠在两层上）。
   * 只有这时才给读取器上「独占」：跳剪的前后两段在时间上不重叠，前滚同一个读取器跨过去
   * 比另开一个从关键帧重解便宜得多，不能拦。
   */
  concurrent?: boolean
}

/**
 * 预读计划的一项：哪个文件、源时间第几秒。按时间线顺序给。
 * `stream` / `concurrent` 同 FrameRequestOptions。
 *
 * `warm`：提前「预热」一个还没开始的位置（典型是同一个文件上即将开始的转场入场侧）：
 * 只用空闲的、不在服务别的路的读取器，或者新开一个 —— 绝不把正在服务别的路的读取器
 * 前滚 / seek 过去。重开解码器的 400~800ms 就是这样提前在后台付掉的。
 */
export type ReadAheadItem = { url: string; seconds: number; stream?: string; concurrent?: boolean; warm?: boolean }

/** 全部读取器（硬件解码会话）上限。 */
const MAX_READERS = 8
/** 同一个文件同一档位最多几个读取器。 */
const MAX_SLOTS_PER_SOURCE = 3
/** 同时打开的文件上限：每个文件有自己的字节缓存和容器索引，用完的要关。 */
const MAX_HANDLES = 16
/** 预读最多占缓存预算的比例：剩下的给当前帧、往回拖的整组缓存和拖动走过的区域。 */
const READ_AHEAD_SHARE = 0.35
/** 往回拖整组缓存最多占缓存预算的比例。 */
const GOP_KEEP_SHARE = 0.25
/**
 * 「在往回拖」的判定：上一次正帧请求在目标之后这么多帧以内。
 * 放得比较宽，是因为整组缓存之后中间的请求全是命中、到不了这里 —— 下一次真正到达读取器的
 * 请求离上一次可能隔着一整组画面（原始素材 2~4 秒）。
 */
const BACK_SCRUB_WINDOW = 600
/** 目标离读取器当前位置超过这么多帧才去查关键帧（近处一律前滚，查都不用查）。 */
const KEY_LOOKUP_DISTANCE = 8
/** 挑读取器时按前滚处理的最大距离；更远的交给关键帧判断决定前滚还是重开。 */
const ROLL_REACH = ROLL_FORWARD_FRAMES * 2
/** 一个读取器被正帧用过之后多少毫秒内算「正在服务某个画面」，不拿去给别的位置 seek。 */
const ACTIVE_MS = 400
/**
 * 一个读取器服务过「同时在要帧的某一路」之后多久之内，别的路不能把它拿走（前滚 / seek）。
 *
 * 实测（4K60 竖屏、关键帧间隔 4.5 秒、同一条素材两段之间 1 秒转场）：入场侧的第一张预读帧
 * 离出场侧读取器只有 60 帧，在 ROLL_REACH 之内，于是出场侧的读取器被前滚过去服务入场侧；
 * 出场侧下一帧只能另开读取器、从关键帧重解（每次 400~800ms）—— 两侧轮流抢，
 * 播放掉到 10 帧/秒。只在两路**同时**要帧时生效（见 FrameRequestOptions.concurrent）。
 * 窗口比 ACTIVE_MS 宽：预读按计划一帧一帧往前走，两次之间可能隔着一整轮合成。
 */
const STREAM_HOLD_MS = 800
/**
 * 读取器闲置多久就关掉（释放硬件解码会话和它预解好压着的样本）。兜底用 ——
 * 主要的回收在 `retainOnly`（换工程 / 换取源口径时，引擎把还要用的文件报上来，其余的立刻关）。
 *
 * 读取器停着不关的代价不是「占个位子」：mediabunny 的迭代器背后开着一个 VideoDecoder，
 * 还排着最多 8 张解好的帧（4K 一张 33MB 显存）。原来只有总数到 MAX_READERS 时才淘汰，
 * 于是切换取源口径 / 换工程之后，上一轮的读取器全都停在那里压着硬件解码器 ——
 * 实测先跑代理再跑原始 4K 素材，原始素材一次 seek 从 400ms 涨到 1.7 秒，播放掉到 12 帧/秒。
 * 取 10 秒：暂停一会儿再继续播放时，读取器还停在原位，不用重开。
 */
const IDLE_CLOSE_MS = 10_000
/** 没有指明归属的租约记在这个名下。 */
const DEFAULT_OWNER = '*'

type Level = { width: number; height: number }

type Slot = {
  id: number
  /** 文件 + 档位 */
  key: string
  url: string
  handle: MediaHandle
  level: Level
  reader: LevelReader
  /** 串行队列的尾巴（只记时序，不记结果） */
  tail: Promise<void>
  pending: number
  /** 排着的正帧请求数：> 0 时预读要在两帧之间让位 */
  realPending: number
  /** 排着的任务都跑完之后读取器会停在哪（挑读取器按它算前滚距离） */
  planned: number | null
  /** 上一次到达读取器的正帧请求的目标（判断「在往回拖」） */
  lastTarget: number | null
  lastUsedAt: number
  lastRealAt: number
  /**
   * 最近服务的是哪一路画面（null = 没有指明），以及它最近一次「和别的路同时要帧」是什么时候。
   * 见 STREAM_HOLD_MS。
   */
  stream: string | null
  contendedAt: number
}

type PlanItem = {
  url: string
  level: Level
  index: number
  key: string
  stream?: string
  concurrent?: boolean
  warm?: boolean
}

/**
 * 读取器 / 队列的键：一个 (文件, 解码档位) 一个。
 * 复用 `frameKey` 并把帧号固定成 -1，键的构造规则只有一处。
 */
function readerKey(url: string, level: Level): string {
  return frameKey(url, level, -1)
}

export class FrameSourcePool {
  private cache: FrameCache
  private readonly handles = new Map<string, Promise<MediaHandle | null>>()
  /** 已经打开好的文件（同步可读），按最近使用排序：Map 的插入顺序就是 LRU 顺序。 */
  private readonly openHandles = new Map<string, MediaHandle>()
  /**
   * 已探测完成的素材事实，**同步**可读，文件被关掉之后也留着。
   * 合成循环要在不 await 的前提下判断「这个素材能不能走新管线、它的帧率是多少」。
   */
  private readonly factsByUrl = new Map<string, MediaFacts>()
  /** 打开过但打不开的文件（见 openFailed） */
  private readonly failedOpen = new Set<string>()
  // 打开容器到拿到读取器之间也在使用文件。并行取多路分屏时，不能把刚打开的容器当成闲置文件。
  private readonly frameRequests = new Map<string, number>()
  private readonly slots = new Map<string, Slot[]>()
  private slotSeq = 0
  /** 正在解的正帧请求：同一帧被两个图层同时要（模糊背景 + 前景）时共用一次解码。 */
  private readonly realInflight = new Map<string, Promise<CachedFrame | null>>()
  /** 正在解的预读目标：正帧请求撞上它就等它，不另起一次解码。 */
  private readonly prefetchInflight = new Map<string, Promise<void>>()
  private plan: PlanItem[] = []
  private planKeys = new Set<string>()
  private planGen = 0
  private gridFps = 0
  private pumpScheduled = false
  /**
   * 第几代。`dispose()` 之后池子**还能接着用**（引擎切换取源口径时会清空重来，见
   * engine.setUseOriginalSources），所以不能用一个「已销毁」标记一刀切；
   * 清空之前发起、清空之后才回来的打开 / 预读按代数作废。
   */
  private epoch = 0
  private readonly primeQueue: string[] = []
  private primeActive = 0

  private decoded = 0
  private converted = 0
  private skippedDecode = 0
  private seeks = 0
  private rolled = 0
  private queued = 0
  private lateHits = 0
  private abandoned = 0
  /** 解到一半发现没人要了、在两帧之间停下的正帧请求数 */
  private abortedMid = 0
  private prefetchSkipped = 0
  private readAhead = 0
  private yields = 0
  private gopRuns = 0
  private decodeWaitMs = 0
  private convertMs = 0
  /** 因为闲置而关掉的读取器数 */
  private idleClosed = 0
  private lastSweepAt = 0
  private sweepTimer = 0

  constructor(budgetBytes?: number, public readback = false) {
    this.cache = new FrameCache(budgetBytes)
  }

  /** 素材的事实（帧率、帧数、尺寸、能不能解）。探测一次就记住。 */
  async facts(url: string): Promise<MediaFacts | null> {
    const known = this.factsByUrl.get(url)
    if (known) return known
    const handle = await this.handle(url)
    return handle && this.openHandles.get(url) === handle ? handle.facts : null
  }

  /** 已经探测过的素材事实（同步，没探测过返回 null）。给合成循环做同步判断用。 */
  knownFacts(url: string): MediaFacts | null {
    return this.factsByUrl.get(url) ?? null
  }

  /**
   * 这个文件打开过、但根本打不开（容器坏了：转到一半的 MP4 没有索引之类）。同步。
   * 引擎据此把坏掉的代理换成原文件 —— 不然 knownFacts 一直是 null，每一帧都当「还没探测完」去走 `<video>`，
   * 而 `<video>` 也放不了这个文件，画面就停着（2026-12-11）。
   */
  openFailed(url: string): boolean {
    return this.failedOpen.has(url)
  }

  /**
   * 后台把这些文件先探测好（一次两个）。
   *
   * 合成循环对还没探测过的素材只能先走 `<video>` 那条老路（`pullable` 返回 false），
   * 那几帧要等 `<video>` 加载、seek，播放中撞上就是一次卡顿。工程一打开就把视频素材
   * 都探测掉，第一次播到 / 拖到它们时就直接走新解码器。
   */
  prime(urls: readonly string[]): void {
    for (const url of urls) {
      if (!url || this.factsByUrl.has(url) || this.handles.has(url) || this.primeQueue.includes(url)) continue
      this.primeQueue.push(url)
    }
    this.runPrime()
  }

  private runPrime(): void {
    while (this.primeActive < 2 && this.primeQueue.length) {
      const url = this.primeQueue.shift()!
      if (this.factsByUrl.has(url)) continue
      this.primeActive += 1
      void this.handle(url).finally(() => {
        this.primeActive -= 1
        this.runPrime()
      })
    }
  }

  /**
   * 缓存里有没有这一帧 —— **不触发任何解码**。命中就上租约交出去。
   */
  peek(
    url: string,
    frameIndex: number,
    want: { width: number; height: number },
    facts: MediaFacts,
    owner: string = DEFAULT_OWNER
  ): CachedFrame | null {
    const level = levelFor({ width: facts.width, height: facts.height }, want)
    const index = clampIndex(frameIndex, facts.frameCount)
    const key = frameKey(url, level, index)
    if (!this.cache.has(key)) return null
    const hit = this.cache.get(key)
    if (hit) this.cache.lease(key, owner)
    return hit
  }

  /** 按源时间（秒）同步查缓存。没探测过 / 不在缓存里返回 null，不触发解码。 */
  peekTime(url: string, seconds: number, want: { width: number; height: number }, owner?: string): CachedFrame | null {
    const facts = this.factsByUrl.get(url)
    if (!facts || !facts.decodable) return null
    return this.peek(url, indexOfTimestamp(seconds, facts.fps), want, facts, owner)
  }

  /**
   * 目标帧之前最近的一张现成的帧（不早于 `minSeconds`、最多往回找 `maxBack` 帧）。
   *
   * 播放中某一层的目标帧还没解出来时，引擎拿它顶一下：画面上这一层慢一两帧，
   * 别的层照常往前走，而不是整个画面停下来等这一层。导出 / 暂停 / 拖动都不用它。
   */
  nearestBefore(
    url: string,
    seconds: number,
    want: { width: number; height: number },
    minSeconds: number,
    maxBackSec: number,
    owner: string = DEFAULT_OWNER
  ): CachedFrame | null {
    const facts = this.factsByUrl.get(url)
    if (!facts || !facts.decodable || !Number.isFinite(minSeconds)) return null
    const level = levelFor({ width: facts.width, height: facts.height }, want)
    const index = clampIndex(indexOfTimestamp(seconds, facts.fps), facts.frameCount)
    const floor = Math.max(
      0,
      Math.ceil(minSeconds * facts.fps - 1e-6),
      index - Math.max(0, Math.round(maxBackSec * facts.fps))
    )
    for (let at = index - 1; at >= floor; at -= 1) {
      const key = frameKey(url, level, at)
      const found = this.cache.probe(key)
      if (!found) continue
      this.cache.lease(key, owner)
      return found
    }
    return null
  }

  /**
   * 释放某个使用方的全部租约。**调用方每开始一次新的合成就调一次。**
   * 不传 owner = 释放所有人的（老调用方式）。
   */
  releaseLeases(owner?: string): void {
    this.cache.releaseLeases(owner)
  }

  /**
   * 按**源时间（秒）**取帧。帧号必须按**素材自己的**帧率算 —— 30fps 工程里放一条 29.97 的素材，
   * 两个帧率混用会让取帧系统性偏移。这个换算只有 pool 知道素材真实帧率，所以放在这里。
   */
  async frameAtTime(
    url: string,
    seconds: number,
    want: { width: number; height: number },
    opts?: FrameRequestOptions
  ): Promise<CachedFrame | null> {
    const facts = this.factsByUrl.get(url) ?? (await this.facts(url))
    if (!facts || this.factsByUrl.get(url) !== facts) return null
    return this.frameAt(url, indexOfTimestamp(seconds, facts.fps), want, opts)
  }

  /** 这个 (文件, 档位) 有没有空闲的读取器（没有读取器也算空闲：预热会新建一个）。 */
  idle(url: string, want: { width: number; height: number }): boolean {
    const facts = this.factsByUrl.get(url)
    if (!facts) return false
    const list = this.slots.get(readerKey(url, levelFor({ width: facts.width, height: facts.height }, want))) ?? []
    return !list.length || list.some((slot) => slot.pending === 0)
  }

  /**
   * 预热一帧：解出来放进缓存，但**不等它**。没有空闲读取器就放弃（预热不许插队）。
   *
   * `keepPath`：路上「时间线会取到」的帧也留下（慢拖时下一次要的帧就在路上）。
   * 快扫时别开 —— 手一次跨十几帧，路上的帧没人要，转换是白干。
   */
  prefetchTime(
    url: string,
    seconds: number,
    want: { width: number; height: number },
    opts?: { keepPath?: boolean }
  ): void {
    const facts = this.factsByUrl.get(url)
    const handle = this.openHandles.get(url)
    if (!facts || !facts.decodable || !handle) {
      this.prefetchSkipped += 1
      return
    }
    const level = levelFor({ width: facts.width, height: facts.height }, want)
    const index = clampIndex(indexOfTimestamp(seconds, facts.fps), facts.frameCount)
    const key = frameKey(url, level, index)
    if (this.cache.has(key) || this.prefetchInflight.has(key) || this.realInflight.has(key)) return
    const slot = this.pickSlot(handle, level, index, 'prefetch')
    if (!slot || slot.pending > 0) {
      this.prefetchSkipped += 1
      return
    }
    this.startPrefetch(slot, { url, level, index, key }, false, Boolean(opts?.keepPath))
  }

  /**
   * 设置预读计划：接下来要用到的帧，按**时间线顺序**给（同一帧多次出现只算一次）。
   *
   * 每次调用整体替换上一份计划。计划里的帧由空闲的读取器按顺序往前解，
   * 总量按缓存预算的 READ_AHEAD_SHARE 截断（预读太多会把马上要用的帧挤出缓存）。
   * 传空数组 = 停止预读（暂停、拖动开始时）。
   */
  setReadAhead(items: readonly ReadAheadItem[], want: { width: number; height: number }, gridFps: number): void {
    if (gridFps > 0) this.gridFps = gridFps
    this.sweepIdle()
    const resolved: PlanItem[] = []
    const keys = new Set<string>()
    let bytes = 0
    const budget = this.cache.budget * READ_AHEAD_SHARE
    for (const item of items) {
      if (!Number.isFinite(item.seconds)) continue
      const facts = this.factsByUrl.get(item.url)
      if (!facts || !facts.decodable) continue
      const level = levelFor({ width: facts.width, height: facts.height }, want)
      const index = clampIndex(indexOfTimestamp(item.seconds, facts.fps), facts.frameCount)
      const key = frameKey(item.url, level, index)
      if (keys.has(key)) continue
      bytes += frameBytes(level)
      if (bytes > budget) break
      keys.add(key)
      resolved.push({ url: item.url, level, index, key, stream: item.stream, concurrent: item.concurrent, warm: item.warm })
    }
    /**
     * 计划里已经在缓存中的帧：刷新到 LRU 最新端（倒序刷，最快要用的那帧最新）。
     *
     * 不刷新的话，预读会跳过这些「已经有了」的帧一路往前解，新解出来的帧把它们按 LRU 挤掉 ——
     * 等播放头走到这里时帧已经没了，只能现场从关键帧重解。实测在同一份工程上第二次播放
     * （缓存里还留着第一次的帧）4K 素材从 29 帧/秒掉到 19 帧/秒、seek 从 1 次涨到 48 次。
     * 缓存只装得下几秒（工程分辨率的 4K 竖屏一帧 8MB，1GB 约 130 帧），这个问题在高分辨率下必现。
     */
    for (let i = resolved.length - 1; i >= 0; i -= 1) this.cache.peekQuiet(resolved[i].key)
    this.plan = resolved
    this.planKeys = keys
    this.planGen += 1
    if (resolved.length) this.schedulePump()
  }

  /**
   * 取这个文件的第 `frameIndex` 帧，按 `want` 决定解码/缓存档位。
   * 帧号会被夹到素材范围内 —— 片段被拉长到素材之外时，最诚实的画面是最后一帧。
   */
  async frameAt(
    url: string,
    frameIndex: number,
    want: { width: number; height: number },
    opts?: FrameRequestOptions
  ): Promise<CachedFrame | null> {
    this.frameRequests.set(url, (this.frameRequests.get(url) ?? 0) + 1)
    try {
      return await this.readFrame(url, frameIndex, want, opts)
    } finally {
      const remaining = (this.frameRequests.get(url) ?? 1) - 1
      if (remaining) this.frameRequests.set(url, remaining)
      else this.frameRequests.delete(url)
    }
  }

  private async readFrame(
    url: string,
    frameIndex: number,
    want: { width: number; height: number },
    opts?: FrameRequestOptions
  ): Promise<CachedFrame | null> {
    const owner = opts?.owner ?? DEFAULT_OWNER
    this.sweepIdle()
    const handle = await this.handle(url)
    if (!handle || !handle.facts.decodable) return null
    // 同一路径也可能已换过代理，旧句柄的结果不能写进新工程。
    const active = (): boolean => this.openHandles.get(url) === handle
    if (!active()) return null
    const { facts } = handle
    const level = levelFor({ width: facts.width, height: facts.height }, want)
    const index = clampIndex(frameIndex, facts.frameCount)
    const key = frameKey(url, level, index)
    const hit = this.cache.get(key)
    if (hit) {
      this.cache.lease(key, owner)
      return hit
    }
    /**
     * 同一帧已经有人在解：跟着同一次解码等。
     * - 正帧请求（两个图层要同一帧：模糊背景 + 前景）
     * - 预读目标（播放稍微追上了预读）
     * 不跟的话第二个请求会被分到另一个读取器上、从关键帧重解一遍。
     */
    const sharedReal = this.realInflight.get(key)
    const sharedPrefetch = sharedReal ? undefined : this.prefetchInflight.get(key)
    if (sharedReal || sharedPrefetch) {
      let shared: CachedFrame | null = null
      if (sharedReal) shared = await sharedReal.catch(() => null)
      else if (sharedPrefetch) await sharedPrefetch.catch(() => undefined)
      if (!active()) return null
      const ready = this.cache.peekQuiet(key)
      if (ready) {
        this.lateHits += 1
        this.cache.lease(key, owner)
        return ready
      }
      if (shared) {
        this.cache.lease(frameKey(url, level, shared.index), owner)
        return shared
      }
      // 共用的那次被作废 / 让位了：自己再要一次（自己也作废了就算了）
      if (opts?.stale?.()) return null
    }
    const slot = this.pickSlot(handle, level, index, 'real', opts?.stream)!
    const job = this.enqueue(slot, true, index, async () => {
      if (!active()) return null
      /**
       * 排队期间前面的任务很可能已经顺手把这一帧解出来了（预读、整组缓存）。
       * 拿到读取器之后先复查一次，用 `peekQuiet`：这次访问属于上面已经记过的那次未命中。
       */
      const late = this.cache.peekQuiet(key)
      if (late) {
        this.lateHits += 1
        this.cache.lease(key, owner)
        return late
      }
      /**
       * 排到队头时先问一句「这一帧还有人要吗」。拖动时队列里排着的大多是播放头已经离开的位置，
       * 作废的请求返回 null，调用方本来就会因为 token 不符丢弃整轮结果。
       */
      if (opts?.stale?.()) {
        this.abandoned += 1
        return null
      }
      const startedAt = performance.now()
      const from = slot.reader.position
      const plan = await this.pullPlan(slot, index, opts?.gridFps ?? this.gridFps, true)
      /**
       * 解到一半没人要了（播放头已经走了）就在两帧之间停下。
       *
       * 拖动时一次请求可能要前滚上百帧（原始素材关键帧间隔 4~6 秒），原来只在排到队头时问一次，
       * 一旦开始就得走完 —— 播放头早就到别处了，解码器还在为旧位置干活，新位置排在后面。
       * 停下来不白干：读取器位置保留，下一个请求从这里接着往前解。导出不传 stale，永远走完。
       */
      if (!active()) return null
      plan.cancelled = () => !active()
      plan.shouldYield = opts?.stale
      if (opts?.progressMs) plan.progressMs = opts.progressMs
      slot.lastTarget = index
      const { frame, stats } = await slot.reader.pull(
        index,
        (decoded) => this.remember(slot, decoded, decoded.index >= index ? owner : null),
        plan
      )
      if (!active()) return null
      this.account(stats, false)
      if (stats.yielded) this.abortedMid += 1
      this.traceRun(slot, stats.yielded ? 'real-abort' : 'real', index, from, plan, stats, performance.now() - startedAt)
      /**
       * 再查一次缓存而不是直接用 `frame`：流提前结束时最后一帧**也**按请求的帧号记了一份，
       * 那一份才是这个 key 对应的资源。
       */
      const ready = this.cache.peekQuiet(key)
      if (ready) {
        this.cache.lease(key, owner)
        return ready
      }
      // 目标帧号恰好不存在（可变帧率的空档）：交出的是它后面那一帧，按那一帧自己的键上租约
      if (frame) this.cache.lease(frameKey(url, level, frame.index), owner)
      return frame
    }, opts?.stream, opts?.concurrent)
    this.realInflight.set(key, job)
    try {
      const result = await job
      return active() ? result : null
    } finally {
      if (this.realInflight.get(key) === job) this.realInflight.delete(key)
    }
  }

  private remember(slot: Slot, frame: CachedFrame, owner: string | null): void {
    const { url, level, handle } = slot
    if (this.openHandles.get(url) !== handle) {
      release(frame)
      return
    }
    const at = frameKey(url, level, frame.index)
    this.cache.set(at, frame, owner)
  }

  /**
   * 给一次 pull 定参数：要不要查关键帧、是不是在往回拖（要不要整组缓存）、路上哪些帧值得留。
   */
  private async pullPlan(slot: Slot, index: number, gridFps: number, real: boolean): Promise<PullOptions> {
    const { handle, url, level } = slot
    const fps = handle.facts.fps
    const pos = slot.reader.position
    const opts: PullOptions = {
      onGrid: gridFps > 0 ? (at: number) => onFrameGrid(at, fps, gridFps) : undefined,
      cached: (at: number) => this.cache.has(frameKey(url, level, at))
    }
    if (pos === null || index < pos || index - pos > KEY_LOOKUP_DISTANCE) {
      opts.keyIndex = await handle.keyIndexAtOrBefore(index)
    }
    /**
     * 往回拖：读取器已经在目标后面，而上一次正帧请求就在目标之后不远。
     * 从这组画面的关键帧起解，把路上时间线会取到的帧都转换缓存 —— 解码器只能向前读，
     * 不这样做的话往回挪的每一帧都是一次「从关键帧重解整组」。保留的帧数按预算截断。
     * 倒放播放走的也是这条路（每一帧都比上一帧靠前）。
     */
    const backward =
      real &&
      opts.keyIndex !== undefined &&
      opts.keyIndex !== null &&
      pos !== null &&
      index < pos &&
      slot.lastTarget !== null &&
      slot.lastTarget > index &&
      slot.lastTarget - index <= BACK_SCRUB_WINDOW
    if (backward) {
      const keyIndex = opts.keyIndex as number
      const maxKeep = Math.max(4, Math.floor((this.cache.budget * GOP_KEEP_SHARE) / frameBytes(level)))
      const stride = gridFps > 0 && fps > gridFps ? fps / gridFps : 1
      opts.seekFrom = keyIndex
      opts.keepFrom = Math.max(keyIndex, index - Math.floor(maxKeep * stride))
      this.gopRuns += 1
    }
    return opts
  }

  /**
   * 逐次取帧的跟踪回调（诊断用，平时不装）。
   * 每一次到达读取器的 pull 回报一条：哪个读取器、正帧还是预读、目标帧、读取器原来停在哪、
   * 前滚还是重开、解了几帧、转了几帧、等解码多久、转换多久。
   */
  private trace: ((entry: Record<string, unknown>) => void) | null = null

  setTrace(trace: ((entry: Record<string, unknown>) => void) | null): void {
    this.trace = trace
  }

  private traceRun(slot: Slot, kind: string, target: number, from: number | null, plan: PullOptions, stats: PullStats, ms: number): void {
    if (!this.trace) return
    this.trace({
      t: Math.round(performance.now()),
      slot: slot.id,
      file: slot.url.slice(-24),
      kind,
      target,
      from,
      key: plan.keyIndex ?? null,
      keepFrom: plan.keepFrom ?? null,
      access: stats.seeked ? 'seek' : `roll${stats.rolled}`,
      decoded: stats.decoded,
      converted: stats.converted,
      yielded: stats.yielded,
      waitMs: Math.round(stats.waitMs),
      convertMs: Math.round(stats.convertMs),
      ms: Math.round(ms),
      slots: (this.slots.get(slot.key) ?? []).length
    })
  }

  private account(stats: PullStats, prefetch: boolean): void {
    this.decoded += stats.decoded
    this.converted += stats.converted
    this.skippedDecode += stats.skipped
    this.rolled += stats.rolled
    if (stats.seeked) this.seeks += 1
    if (stats.yielded) this.yields += 1
    if (prefetch) this.readAhead += stats.converted
    this.decodeWaitMs += stats.waitMs
    this.convertMs += stats.convertMs
  }

  /**
   * 给一个请求挑读取器。
   *
   * 1. 能前滚到的（停在目标之前不远）优先 —— 顺序解码最便宜；
   * 2. 要 seek 时：正帧请求优先用「上一次就在附近」的读取器（同一个人在拖，位置连续），
   *    其次用闲着、且没在服务别的画面的；都没有就新建（每个文件最多三个）；
   * 3. 预读要 seek 时绝不抢正在服务画面的读取器（那会让当前画面停下来等），没有可用的就先不预读。
   */
  private pickSlot(
    handle: MediaHandle,
    level: Level,
    index: number,
    kind: 'real' | 'prefetch' | 'warm',
    stream?: string
  ): Slot | null {
    const key = readerKey(handle.url, level)
    const list = this.slots.get(key) ?? []
    const now = performance.now()
    /**
     * 被别的路占着的读取器：拿走它就是让那一路下一帧从关键帧重解（见 STREAM_HOLD_MS）。
     * 正帧 / 预读只避开「同时要帧」的那一路；预热更保守 —— 别的路最近用过就不碰。
     */
    const heldByOther = (slot: Slot): boolean =>
      stream !== undefined &&
      slot.stream !== null &&
      slot.stream !== stream &&
      now - (kind === 'warm' ? slot.lastUsedAt : slot.contendedAt) < STREAM_HOLD_MS
    let roll: Slot | null = null
    let rollCost = Number.POSITIVE_INFINITY
    for (const slot of list) {
      if (heldByOther(slot)) continue
      const pos = slot.planned ?? slot.reader.position
      if (pos === null || index < pos || index - pos > ROLL_REACH) continue
      const cost = index - pos + slot.pending * 4
      if (cost < rollCost) {
        roll = slot
        rollCost = cost
      }
    }
    if (roll) return roll
    if (kind === 'real') {
      let near: Slot | null = null
      let nearGap = Number.POSITIVE_INFINITY
      for (const slot of list) {
        if (slot.lastTarget === null || heldByOther(slot)) continue
        const gap = Math.abs(slot.lastTarget - index)
        if (gap > BACK_SCRUB_WINDOW || gap >= nearGap) continue
        near = slot
        nearGap = gap
      }
      if (near) return near
    }
    let idle: Slot | null = null
    for (const slot of list) {
      if (slot.pending > 0 || heldByOther(slot)) continue
      if (now - slot.lastRealAt < ACTIVE_MS) continue
      if (!idle || slot.lastUsedAt < idle.lastUsedAt) idle = slot
    }
    if (idle) return idle
    if (list.length < MAX_SLOTS_PER_SOURCE) {
      const created = this.createSlot(handle, level, kind === 'real')
      if (created) return created
    }
    if (kind !== 'real') return null
    // 正帧请求必须有着落：挑排队最短的（尽量不碰别的路占着的）
    let least: Slot | null = null
    for (const slot of list) {
      const better =
        !least ||
        (heldByOther(least) && !heldByOther(slot)) ||
        (heldByOther(least) === heldByOther(slot) &&
          (slot.pending < least.pending || (slot.pending === least.pending && slot.lastUsedAt < least.lastUsedAt)))
      if (better) least = slot
    }
    return least ?? this.createSlot(handle, level, true)
  }

  /**
   * 只保留这些文件的读取器，其余空闲的立刻关掉（缓存的帧和探测过的事实都留着）。
   *
   * 引擎在换工程 / 换取源口径（代理 ↔ 原文件）时调用：旧口径的读取器每个都开着一个硬件解码会话，
   * 不关的话会和新口径抢硬件解码器（见 IDLE_CLOSE_MS 的实测）。正在跑任务的读取器排到它自己的
   * 队尾再关（removeSlot），不会把别人正在 await 的迭代器抽走。
   */
  retainOnly(urls: ReadonlySet<string>): void {
    for (const list of [...this.slots.values()]) {
      for (const slot of [...list]) {
        if (urls.has(slot.url)) continue
        this.removeSlot(slot)
        this.idleClosed += 1
      }
    }
  }

  /**
   * 关掉闲置超过 IDLE_CLOSE_MS 的读取器。挂在取帧 / 预读的入口上顺手做，
   * 另外留一个 1 秒一次的定时器兜底：工程切走之后可能再也没有请求进来。
   */
  private sweepIdle(): void {
    const now = performance.now()
    if (now - this.lastSweepAt < 500) return
    this.lastSweepAt = now
    for (const list of [...this.slots.values()]) {
      for (const slot of [...list]) {
        if (slot.pending > 0) continue
        if (now - slot.lastUsedAt < IDLE_CLOSE_MS) continue
        this.removeSlot(slot)
        this.idleClosed += 1
      }
    }
    // 连续快切时正帧允许短时超额，读取器退出后恢复文件数上限。
    this.evictHandles()
    this.armSweep()
  }

  private armSweep(): void {
    if (this.sweepTimer || typeof window === 'undefined') return
    if (![...this.slots.values()].some((list) => list.length)) return
    this.sweepTimer = window.setTimeout(() => {
      this.sweepTimer = 0
      this.lastSweepAt = 0
      this.sweepIdle()
    }, 1000)
  }

  private totalSlots(): number {
    let n = 0
    for (const list of this.slots.values()) n += list.length
    return n
  }

  /**
   * 新建一个读取器。总数到上限时先关掉最久没用、正闲着的那个；
   * 全都在忙时正帧请求照样新建（超一点上限也比不出画好），预读则放弃。
   */
  private createSlot(handle: MediaHandle, level: Level, force: boolean): Slot | null {
    if (this.totalSlots() >= MAX_READERS && !this.evictIdleSlot() && !force) return null
    const key = readerKey(handle.url, level)
    const now = performance.now()
    const slot: Slot = {
      id: ++this.slotSeq,
      key,
      url: handle.url,
      handle,
      level,
      reader: new LevelReader(handle, level, this.readback),
      tail: Promise.resolve(),
      pending: 0,
      realPending: 0,
      planned: null,
      lastTarget: null,
      lastUsedAt: now,
      lastRealAt: 0,
      stream: null,
      contendedAt: 0
    }
    const list = this.slots.get(key)
    if (list) list.push(slot)
    else this.slots.set(key, [slot])
    this.armSweep()
    return slot
  }

  /**
   * 关掉最久没用的一个空闲读取器。成功返回 true。
   *
   * 正在服务画面的（刚被正帧用过 / 刚做过预读）不关：它只是两帧之间恰好闲着，
   * 关掉的话下一帧就得新建解码器、从关键帧重解。
   */
  private evictIdleSlot(): boolean {
    const now = performance.now()
    let victim: Slot | null = null
    for (const list of this.slots.values()) {
      for (const slot of list) {
        if (slot.pending > 0) continue
        if (now - slot.lastRealAt < ACTIVE_MS * 2 || now - slot.lastUsedAt < ACTIVE_MS) continue
        if (!victim || slot.lastUsedAt < victim.lastUsedAt) victim = slot
      }
    }
    if (!victim) return false
    this.removeSlot(victim)
    return true
  }

  private removeSlot(slot: Slot): void {
    const list = this.slots.get(slot.key)
    if (list) {
      const at = list.indexOf(slot)
      if (at >= 0) list.splice(at, 1)
      if (!list.length) this.slots.delete(slot.key)
    }
    /**
     * 解码器持有硬件解码会话，必须显式关；但**必须排到它自己的队列尾部再关**：
     * 直接关会在别人正 `await iterator.next()` 的时候把迭代器抽走。
     */
    const reader = slot.reader
    slot.tail = slot.tail.then(() => reader.dispose()).catch(() => undefined)
  }

  /**
   * 把 `task` 排到这个读取器的队列尾部，保证同一个读取器上永远只有一个任务在跑。
   * 队列只记「上一个任务何时结束」，不记结果，也不让失败传染下一个。
   */
  private enqueue<T>(
    slot: Slot,
    real: boolean,
    target: number,
    task: () => Promise<T>,
    stream?: string,
    concurrent?: boolean
  ): Promise<T> {
    if (slot.pending > 0) this.queued += 1
    slot.pending += 1
    const now = performance.now()
    if (real) {
      slot.realPending += 1
      slot.lastRealAt = now
    }
    if (stream !== undefined) {
      slot.stream = stream
      if (concurrent) slot.contendedAt = now
    }
    slot.lastUsedAt = now
    slot.planned = target + 1
    const run = slot.tail.then(task, task)
    const done = (): void => {
      slot.pending -= 1
      if (real) slot.realPending -= 1
      slot.lastUsedAt = performance.now()
      if (slot.pending === 0) slot.planned = slot.reader.position
      this.schedulePump()
    }
    slot.tail = run.then(done, done)
    return run
  }

  /**
   * `keepPath`：路上「时间线会取到」的帧也转换缓存（拖动预热用）。
   *
   * 播放预读的计划里每一帧都单独列着，按顺序一帧一帧解，路上的帧本来就不会被要 —— 不留。
   * 拖动预热只报了一两个目标，而手的速度一变，下一次真正要的帧就落在路上；
   * 不留的话读取器已经越过它，正帧请求只能从关键帧重解（实测 1080p 拖动松手要多等 200ms）。
   */
  private startPrefetch(slot: Slot, item: PlanItem, fromPlan: boolean, keepPath = false): void {
    const gen = this.planGen
    const active = (): boolean => this.openHandles.get(item.url) === slot.handle
    const job = this.enqueue(slot, false, item.index, async () => {
      try {
        if (!active() || this.cache.has(item.key)) return
        // 计划已经换了、新计划里没有这一帧：不解了（播放头跳走了 / 暂停了）
        if (fromPlan && gen !== this.planGen && !this.planKeys.has(item.key)) return
        /**
         * 排到这里时已经有正帧请求在后面等：直接让开。
         * 两帧之间的让位（shouldYield）要先解出一帧才能生效，而预读的第一步常常是一次 seek
         * （原始素材几百毫秒），那段时间里正帧只能干等。
         */
        if (slot.realPending > 0) {
          this.yields += 1
          return
        }
        const startedAt = performance.now()
        const plan = await this.pullPlan(slot, item.index, this.gridFps, false)
        if (!active()) return
        plan.cancelled = () => !active()
        plan.shouldYield = () => slot.realPending > 0
        const pos = slot.reader.position
        if (keepPath && pos !== null && pos <= item.index) plan.keepFrom = pos
        const { stats } = await slot.reader.pull(
          item.index,
          (decoded) => this.remember(slot, decoded, null),
          plan
        )
        if (!active()) return
        this.account(stats, true)
        this.traceRun(slot, fromPlan ? 'ahead' : 'warm', item.index, pos, plan, stats, performance.now() - startedAt)
      } finally {
        if (this.prefetchInflight.get(item.key) === pending) this.prefetchInflight.delete(item.key)
      }
    }, item.stream, item.concurrent)
    const pending: Promise<void> = job.catch(() => undefined)
    this.prefetchInflight.set(item.key, pending)
  }

  private schedulePump(): void {
    if (this.pumpScheduled || !this.plan.length) return
    this.pumpScheduled = true
    queueMicrotask(() => this.pump())
  }

  /**
   * 按计划顺序给空闲的读取器派预读任务（每个读取器一次一个），任务跑完会再来一轮。
   */
  private pump(): void {
    this.pumpScheduled = false
    for (const item of this.plan) {
      if (this.cache.has(item.key) || this.prefetchInflight.has(item.key) || this.realInflight.has(item.key)) continue
      const handle = this.openHandles.get(item.url)
      if (!handle) {
        // 文件被关掉了（超过同时打开的上限）：重新打开，好了再来一轮
        void this.handle(item.url).then((opened) => {
          // 正帧临时占满句柄时等下一次读取完毕再试，避免立即淘汰又重开。
          if (opened && this.openHandles.get(item.url) === opened) this.schedulePump()
        })
        continue
      }
      const slot = this.pickSlot(handle, item.level, item.index, item.warm ? 'warm' : 'prefetch', item.stream)
      if (!slot || slot.pending > 0) continue
      this.startPrefetch(slot, item, true)
    }
  }

  private async handle(url: string): Promise<MediaHandle | null> {
    const found = this.handles.get(url)
    if (found) {
      const open = this.openHandles.get(url)
      if (open) {
        // 刷新 LRU
        this.openHandles.delete(url)
        this.openHandles.set(url, open)
      }
      return found
    }
    /**
     * 存 Promise 而不是存结果：同一帧里多个图层请求同一个文件时，
     * 只会有一次 demux + 探测，其余都 await 同一个 Promise。
     */
    const epoch = this.epoch
    const opening: Promise<MediaHandle | null> = MediaHandle.open(url, this.factsByUrl.get(url))
      .then((handle) => {
        if (epoch !== this.epoch || this.handles.get(url) !== opening) {
          handle?.dispose()
          return null
        }
        if (!handle) {
          this.failedOpen.add(url)
          return null
        }
        this.factsByUrl.set(url, handle.facts)
        this.failedOpen.delete(url)
        this.openHandles.set(url, handle)
        this.evictHandles()
        return handle
      })
      .catch(() => {
        if (epoch === this.epoch && this.handles.get(url) === opening) this.failedOpen.add(url)
        return null
      })
    this.handles.set(url, opening)
    return opening
  }

  /** 打开的文件超过上限时，关掉最久没用、而且没有读取器的那些（事实留着，重开不用再探测）。 */
  private evictHandles(): void {
    if (this.openHandles.size <= MAX_HANDLES) return
    const busy = new Set(this.frameRequests.keys())
    for (const list of this.slots.values()) for (const slot of list) busy.add(slot.url)
    for (const [url, handle] of [...this.openHandles]) {
      if (this.openHandles.size <= MAX_HANDLES) break
      if (busy.has(url)) continue
      this.openHandles.delete(url)
      this.handles.delete(url)
      handle.dispose()
    }
  }

  /** 素材被替换 / 代理生成完毕：丢掉它的缓存、读取器和打开的文件。 */
  async drop(url: string): Promise<void> {
    // 在任何 await 之前解绑，马上重开同名素材时只等待新任务。
    const handle = this.openHandles.get(url)
    this.openHandles.delete(url)
    this.handles.delete(url)
    this.plan = this.plan.filter((item) => item.url !== url)
    this.planKeys = new Set(this.plan.map((item) => item.key))
    const queued = this.primeQueue.indexOf(url)
    if (queued >= 0) this.primeQueue.splice(queued, 1)
    const prefix = url + '|'
    for (const key of this.realInflight.keys()) if (key.startsWith(prefix)) this.realInflight.delete(key)
    for (const key of this.prefetchInflight.keys()) if (key.startsWith(prefix)) this.prefetchInflight.delete(key)
    this.cache.dropPath(url)
    this.factsByUrl.delete(url)
    this.failedOpen.delete(url)
    const waits: Array<Promise<void>> = []
    for (const [key, list] of [...this.slots]) {
      if (!key.startsWith(`${url}|`)) continue
      for (const slot of [...list]) {
        this.removeSlot(slot)
        waits.push(slot.tail)
      }
    }
    await Promise.all(waits)
    handle?.dispose()
  }

  /**
   * 清空：关掉全部读取器和文件、丢掉全部缓存与事实。**之后池子还能接着用**
   * （引擎切换代理 / 原始文件口径时就是这样用的）。
   */
  async dispose(): Promise<void> {
    /**
     * 状态**同步**清空，资源异步释放。
     *
     * 调用方（引擎）清空之后马上就会用新口径接着取帧，不会等这个 Promise。
     * 原来是「先 await 读取器关完、再清表」，清表那一步会把这段时间里新建的文件、
     * 新解的帧一起清掉 —— 新口径的第一批帧凭空消失。
     */
    this.epoch += 1
    if (this.sweepTimer) {
      window.clearTimeout(this.sweepTimer)
      this.sweepTimer = 0
    }
    this.plan = []
    this.planKeys = new Set()
    this.planGen += 1
    this.primeQueue.length = 0
    const slots = [...this.slots.values()].flat()
    this.slots.clear()
    const handles = [...this.openHandles.values()]
    this.openHandles.clear()
    this.handles.clear()
    this.factsByUrl.clear()
    this.failedOpen.clear()
    this.realInflight.clear()
    this.prefetchInflight.clear()
    const oldCache = this.cache
    this.cache = new FrameCache(oldCache.budget)
    const waits = slots.map((slot) => {
      const reader = slot.reader
      slot.tail = slot.tail.then(() => reader.dispose()).catch(() => undefined)
      return slot.tail
    })
    await Promise.all(waits)
    for (const handle of handles) handle.dispose()
    oldCache.clear()
  }

  stats(): FrameSourceStats {
    return {
      ...this.cache.stats(),
      decoded: this.decoded,
      converted: this.converted,
      skippedDecode: this.skippedDecode,
      seeks: this.seeks,
      rolled: this.rolled,
      queued: this.queued,
      lateHits: this.lateHits,
      files: this.openHandles.size,
      readers: this.totalSlots(),
      abandoned: this.abandoned,
      abortedMid: this.abortedMid,
      prefetchSkipped: this.prefetchSkipped,
      readAhead: this.readAhead,
      yields: this.yields,
      gopRuns: this.gopRuns,
      idleClosed: this.idleClosed,
      decodeWaitMs: Math.round(this.decodeWaitMs),
      convertMs: Math.round(this.convertMs)
    }
  }
}
