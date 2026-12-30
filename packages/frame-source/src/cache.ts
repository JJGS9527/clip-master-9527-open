/**
 * 解码帧缓存：按字节预算的 LRU，键是 `(文件, 解码档位, 帧号)`。
 *
 * 为什么必须有它：拖动播放头会反复要同一批帧，解码是最贵的一步。缓存把「拖回走过的区域」
 * 从一次 seek + 解码降成一次哈希查表。预读、往回拖时整组缓存的帧也都放在这里。
 *
 * 为什么按**字节**而不是条数：1080p 一帧 8.3MB、540p 一帧 2.1MB，按条数算会让高分辨率
 * 素材直接吃爆显存。预算按 RGBA 字节估，和实际显存占用同阶。
 */

export type CachedFrame = {
  /** 可以直接 drawImage / texImage2D 的画面。 */
  readonly image: CanvasImageSource
  /** 这一帧在**素材**里的帧号（不是时间线帧号）。 */
  readonly index: number
  /** 解码/缓存时的像素尺寸。 */
  readonly width: number
  readonly height: number
  /** 估算占用字节，用于预算淘汰。 */
  readonly bytes: number
}

export type FrameCacheStats = {
  /** 命中：没有解码也没有 seek。 */
  hits: number
  /** 未命中：需要解码。 */
  misses: number
  /** 因为超预算被淘汰的帧数。 */
  evicted: number
  /** 当前占用字节与条数。 */
  bytes: number
  entries: number
  /** 当前处于租约中（正在被某一次合成使用、不可淘汰）的条数。 */
  leased: number
}

/** 默认预算：256MB。1080p 约 30 帧、540p 约 120 帧。 */
const DEFAULT_BUDGET_BYTES = 256 * 1024 * 1024

/** 没有指明归属的租约记在这个名下（兼容老调用方式）。 */
const DEFAULT_OWNER = '*'

export class FrameCache {
  /**
   * `Map` 的插入顺序就是 LRU 顺序：命中时先 delete 再 set，把它挪到最新。
   * 这比维护一个单独的顺序数组省事，而且 JS 的 Map 保证插入顺序。
   */
  private readonly entries = new Map<string, CachedFrame>()
  /**
   * 「这一帧正在被用」：键 → 持有租约的使用方。**租约期内不许淘汰、不许 close。**
   *
   * 为什么必须有：`trim()` 会 `close()` 掉被淘汰的 `ImageBitmap`，而调用方手里
   * 可能正握着同一张图等着画。一次合成要取好几张帧（多轨 + 转场两侧），
   * 后取的那几张完全可以把先取的挤掉并关闭，于是画到一半发现图是空的。
   *
   * 为什么按**使用方**记：主预览和它的复合片段子引擎共用同一个池子。子引擎在主引擎
   * 这一帧的合成**中途**渲染自己那一帧，如果它开始取帧时把租约整个清掉，主引擎已经
   * 取到手、还没画的那几张就失去保护，被子引擎的取帧挤出去关掉 —— 主预览画出空层。
   * 按使用方记之后，各自只放自己的。
   */
  private readonly leased = new Map<string, Set<string>>()
  // 替换或删除缓存键时，旧帧可能还在另一个合成器手里。按位图保留当时的持有人。
  private readonly retired = new Map<CachedFrame, Set<string>>()
  private bytes = 0
  private hits = 0
  private misses = 0
  private evicted = 0

  constructor(private readonly budgetBytes: number = DEFAULT_BUDGET_BYTES) { }

  /** 字节预算（预读据此决定一次最多预读多少）。 */
  get budget(): number {
    return this.budgetBytes
  }

  get(key: string): CachedFrame | null {
    const found = this.entries.get(key)
    if (!found) {
      this.misses += 1
      return null
    }
    // 命中 → 挪到最新
    this.entries.delete(key)
    this.entries.set(key, found)
    this.hits += 1
    return found
  }

  /** 只看有没有，不算命中率、不动 LRU 顺序（给「要不要预取」这类判断用）。 */
  has(key: string): boolean {
    return this.entries.has(key)
  }

  /**
   * 取出条目并刷新 LRU，但**不计入命中/未命中**。
   *
   * 给「刚解码完、紧接着按 key 把它取回来」这种内部路径用：那次访问在语义上属于
   * 已经记过的那次未命中，再记一次命中会让命中率虚高，而命中率是判断「拖动为什么慢」
   * 的主要依据，不能失真。
   */
  peekQuiet(key: string): CachedFrame | null {
    const found = this.entries.get(key)
    if (!found) return null
    this.entries.delete(key)
    this.entries.set(key, found)
    return found
  }

  /** 只看不碰：不计命中、不动 LRU（给「附近有没有现成的帧」这类扫描用）。 */
  probe(key: string): CachedFrame | null {
    return this.entries.get(key) ?? null
  }

  /**
   * 标记这一帧「正在被用」，在这个使用方 `releaseLeases()` 之前不会被淘汰或关闭。
   *
   * 由取帧入口在**把帧交出去之前**调用 —— 交付和加租约之间不能有 await，
   * 否则中间就可能被挤掉。
   */
  lease(key: string, owner: string = DEFAULT_OWNER): void {
    let holders = this.leased.get(key)
    if (!holders) {
      holders = new Set()
      this.leased.set(key, holders)
    }
    holders.add(owner)
  }

  /**
   * 释放这个使用方的全部租约（不传 = 释放所有人的）。
   * 调用方在开始下一次合成时调（上一帧的图已经画完了）。
   */
  releaseLeases(owner?: string): void {
    if (owner === undefined) this.leased.clear()
    else for (const [key, holders] of this.leased) {
      if (holders.delete(owner) && !holders.size) this.leased.delete(key)
    }
    for (const [frame, holders] of this.retired) {
      if (owner !== undefined) holders.delete(owner)
      if (owner === undefined || !holders.size) {
        this.retired.delete(frame)
        release(frame)
      }
    }
    this.trim()
  }

  private retire(key: string, frame: CachedFrame): void {
    const owners = this.leased.get(key)
    this.leased.delete(key)
    if (owners?.size) this.retired.set(frame, owners)
    else release(frame)
  }

  private isLeased(key: string): boolean {
    return this.leased.has(key)
  }

  set(key: string, frame: CachedFrame, owner?: string | null): void {
    const prev = this.entries.get(key)
    if (prev) {
      this.bytes -= prev.bytes
      this.entries.delete(key)
      if (prev.image !== frame.image) this.retire(key, prev)
    }
    this.entries.set(key, frame)
    this.bytes += frame.bytes
    // 缓存里已有的帧可能全被占用。先保护本次要交付的帧，避免刚插入就被淘汰。
    if (owner != null) this.lease(key, owner)
    this.trim()
  }

  /**
   * 按 LRU 顺序淘汰到预算以内，**跳过租约中的条目**。
   *
   * 跳过而不是停下：最旧的那个恰好在租约里时，后面还有一大堆可淘汰的。
   */
  private trim(): void {
    if (this.bytes <= this.budgetBytes) return
    for (const key of [...this.entries.keys()]) {
      if (this.bytes <= this.budgetBytes) break
      // 留一条，避免把刚刚写进来的那张也扫掉
      if (this.entries.size <= 1) break
      if (this.isLeased(key)) continue
      const victim = this.entries.get(key)
      this.entries.delete(key)
      if (!victim) continue
      this.bytes -= victim.bytes
      this.evicted += 1
      release(victim)
    }
  }

  /** 丢掉某个文件的全部缓存（素材被替换 / 代理生成完毕时调用）。 */
  dropPath(path: string): number {
    const prefix = `${path}|`
    let dropped = 0
    for (const key of [...this.entries.keys()]) {
      if (!key.startsWith(prefix)) continue
      const victim = this.entries.get(key)
      this.entries.delete(key)
      if (victim) {
        this.bytes -= victim.bytes
        this.retire(key, victim)
      }
      dropped += 1
    }
    return dropped
  }

  clear(): void {
    // 整体销毁：这时候调用方也在拆，可以放心关掉全部资源
    for (const frame of this.entries.values()) release(frame)
    this.entries.clear()
    for (const frame of this.retired.keys()) release(frame)
    this.retired.clear()
    this.leased.clear()
    this.bytes = 0
  }

  stats(): FrameCacheStats {
    return {
      hits: this.hits,
      misses: this.misses,
      evicted: this.evicted,
      bytes: this.bytes,
      entries: this.entries.size,
      leased: this.leased.size
    }
  }
}

/**
 * 释放一帧占的资源。
 *
 * `ImageBitmap` 有显式的 `close()`，不调就得等 GC —— 而 GC 对显存的压力不敏感，
 * 高分辨率素材下很容易先 OOM。`OffscreenCanvas` / `HTMLCanvasElement` 没有 close，
 * 只能交给 GC，所以缓存条目优先用 ImageBitmap。
 */
export function release(frame: CachedFrame): void {
  const image = frame.image as { close?: () => void }
  if (typeof image.close === 'function') {
    try {
      image.close()
    } catch {
      /* 已经关过了：忽略。这里失败没有补救动作，也不该影响淘汰流程 */
    }
  }
}
