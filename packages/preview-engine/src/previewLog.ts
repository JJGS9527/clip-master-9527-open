export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export type LogEntry = {
  seq: number
  t: number
  cat: string
  level: LogLevel
  msg: string
  data?: Record<string, unknown>
}

/**
 * 聚合后的错误记录。同一个错误按「分类 + 消息 + 首行堆栈」去重计数 ——
 * 逐帧抛的错误不去重会瞬间冲掉整个环形缓冲，真正的首因反而看不见。
 */
export type ErrorRecord = {
  sig: string
  cat: string
  msg: string
  detail: string
  stack?: string
  count: number
  firstAt: number
  lastAt: number
  data?: Record<string, unknown>
}

/** 一段被计时的代码的统计。budgetMs 是预算，超了会单独计数。 */
export type SpanStat = {
  name: string
  count: number
  totalMs: number
  avgMs: number
  maxMs: number
  lastMs: number
  budgetMs: number
  overBudget: number
}

export type PreviewStats = {
  scrubbing: boolean
  scheduleScrub: number
  drawCalls: number
  cancelled: number
  /**
   * 这一会话里有多少个效果 pass 是在 WebGL 上跑的。
   *
   * 判断「GL 路径到底有没有生效」的直接依据：一直是 0 说明全在走 Canvas2D 的
   * getImageData 逐像素路径（要么没迁移这些效果，要么拿不到 WebGL2）。
   */
  glPasses: number
  paints: number
  skippedBlack: number
  seeksIssued: number
  seeksQueued: number
  seeksCompleted: number
  lastDrawMs: number
  avgDrawMs: number
  paintFps: number
  readyState: number
  seeking: boolean
  videoTime: number
  wantTime: number
  driftMs: number
  lastPaintReason: string
  lastSkipReason: string
  /** 转场合成本身的耗时（paintTransition 一次调用），用来把「合成慢」和「取帧不同步」分开看。 */
  transitionMs: number
  transitionAvgMs: number
  /** 最近一帧转场两侧的取帧来源：exact=时间对得上，stale=拿了不准的帧，none=画不出来。 */
  transitionOut: string
  transitionInn: string
  /**
   * 转场这一帧走到哪一步了。用来区分「压根没进转场路径」和「进了但取帧不准」——
   * 合成耗时为 0 时先看这一栏。
   */
  transitionState: string
  /** 转场期间累计有多少帧是拿不准的帧凑的 / 直接缺帧的。 */
  transitionStale: number
  transitionMissing: number
  /**
   * 顶层画面这一帧用的是哪一路解码器，以及它的时间准不准。
   * front-stale / spare-stale 出现就意味着画面和播放头错开了 —— 那就是回跳/抖动的现场。
   */
  topSource: string
  /** 累计有多少帧是拿「时间对不上的源」画的。 */
  topStale: number
  /** 累计捕获的错误 / 警告条数（去重前的总次数）。 */
  errorCount: number
  warnCount: number
  /** 最近一条错误的摘要，面板上直接能看到，不必翻日志。 */
  lastError: string
  lastErrorCat: string
  lastErrorAt: number
  /** 当前最慢的那段代码，以及它的耗时。 */
  slowSpan: string
  slowSpanMs: number
  /** 累计有多少次计时超出预算。 */
  spanOverBudget: number
  droppedLogs: number
  diagnose: string
  hwCanvas: string
  hwCompositor: string
  hwDecode: string
  hwNvenc: boolean
  hwDecodePreferred: string
}

const MAX_BUFFER = 1200
const MAX_LOGS_PER_SEC = 80
const DRAW_WINDOW = 24
const MAX_ERRORS = 120
/** 默认预算：16ms 是 60fps 的单帧预算，超了就说明这一段拖慢了出图。 */
const DEFAULT_BUDGET_MS = 16

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

function storageFlag(): boolean {
  try {
    const raw = localStorage.getItem('kb.debug.preview')
    if (raw === '0' || raw === 'false') return false
  } catch {
    /* ignore */
  }
  return true
}

/** 把任意抛出物规整成「可读消息 + 堆栈」。字符串、对象、DOMException 都要能落到日志里。 */
export function describeError(err: unknown): { detail: string; stack?: string } {
  if (err instanceof Error) {
    return { detail: `${err.name}: ${err.message}`, stack: err.stack }
  }
  if (typeof err === 'string') return { detail: err }
  if (err && typeof err === 'object') {
    const record = err as Record<string, unknown>
    // DOMException / ErrorEvent / 各种 { message } 形状
    if (typeof record.message === 'string') {
      return {
        detail: `${typeof record.name === 'string' ? record.name : 'Object'}: ${record.message}`,
        stack: typeof record.stack === 'string' ? record.stack : undefined
      }
    }
    try {
      return { detail: JSON.stringify(err).slice(0, 400) }
    } catch {
      return { detail: Object.prototype.toString.call(err) }
    }
  }
  return { detail: String(err) }
}

class PreviewLogger {
  enabled = true
  seq = 0
  dropped = 0
  private windowStart = 0
  private windowCount = 0
  readonly buffer: LogEntry[] = []
  readonly stats: PreviewStats = this.emptyStats()
  /** 去重后的错误表，键是 signature。 */
  readonly errors = new Map<string, ErrorRecord>()
  /** 各段代码的耗时统计，键是 span 名。 */
  readonly spans = new Map<string, SpanStat>()
  /** 任意计数器：命中次数、退化次数、重试次数之类。 */
  readonly counters = new Map<string, number>()
  private drawSamples: number[] = []
  private transSamples: number[] = []
  private paintTimes: number[] = []
  private readonly listeners = new Set<(entry: LogEntry) => void>()
  private readonly statListeners = new Set<() => void>()

  constructor() {
    this.enabled = typeof localStorage === 'undefined' ? true : storageFlag()
  }

  private emptyStats(): PreviewStats {
    return {
      scrubbing: false,
      scheduleScrub: 0,
      glPasses: 0,
      drawCalls: 0,
      cancelled: 0,
      paints: 0,
      skippedBlack: 0,
      seeksIssued: 0,
      seeksQueued: 0,
      seeksCompleted: 0,
      lastDrawMs: 0,
      avgDrawMs: 0,
      paintFps: 0,
      readyState: 0,
      seeking: false,
      videoTime: 0,
      wantTime: 0,
      driftMs: 0,
      lastPaintReason: '',
      lastSkipReason: '',
      transitionMs: 0,
      transitionAvgMs: 0,
      transitionOut: '-',
      transitionInn: '-',
      transitionState: '未播到转场',
      transitionStale: 0,
      transitionMissing: 0,
      topSource: '-',
      topStale: 0,
      errorCount: 0,
      warnCount: 0,
      lastError: '',
      lastErrorCat: '',
      lastErrorAt: 0,
      slowSpan: '',
      slowSpanMs: 0,
      spanOverBudget: 0,
      droppedLogs: 0,
      diagnose: '就绪',
      hwCanvas: 'unknown',
      hwCompositor: 'unknown',
      hwDecode: 'unknown',
      hwNvenc: false,
      hwDecodePreferred: 'unknown'
    }
  }

  resetSession(): void {
    this.stats.scheduleScrub = 0
    this.stats.glPasses = 0
    this.stats.drawCalls = 0
    this.stats.cancelled = 0
    this.stats.paints = 0
    this.stats.skippedBlack = 0
    this.stats.seeksIssued = 0
    this.stats.seeksQueued = 0
    this.stats.seeksCompleted = 0
    this.stats.transitionStale = 0
    this.stats.transitionMissing = 0
    this.stats.topStale = 0
    this.stats.errorCount = 0
    this.stats.warnCount = 0
    this.stats.lastError = ''
    this.stats.lastErrorCat = ''
    this.stats.lastErrorAt = 0
    this.stats.slowSpan = ''
    this.stats.slowSpanMs = 0
    this.stats.spanOverBudget = 0
    this.drawSamples = []
    this.transSamples = []
    this.paintTimes = []
    this.errors.clear()
    this.spans.clear()
    this.counters.clear()
    this.onceKeys.clear()
    this.bumpStats()
  }

  onLine(listener: (entry: LogEntry) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  onStats(listener: () => void): () => void {
    this.statListeners.add(listener)
    return () => this.statListeners.delete(listener)
  }

  log(cat: string, level: LogLevel, msg: string, data?: Record<string, unknown>): void {
    // error 永远不被开关和限流拦住：它是排查的起点，丢了就没得查了
    const critical = level === 'error'
    if (!this.enabled && !critical) return
    const now = nowMs()
    if (!critical) {
      if (now - this.windowStart > 1000) {
        this.windowStart = now
        this.windowCount = 0
      }
      if (this.windowCount >= MAX_LOGS_PER_SEC) {
        this.dropped += 1
        this.stats.droppedLogs = this.dropped
        return
      }
      this.windowCount += 1
    }
    const entry: LogEntry = {
      seq: ++this.seq,
      t: now,
      cat,
      level,
      msg,
      data
    }
    this.buffer.push(entry)
    if (this.buffer.length > MAX_BUFFER) this.buffer.splice(0, this.buffer.length - MAX_BUFFER)
    if (typeof console !== 'undefined') {
      const line = `[kb:${cat}] ${msg}`
      if (level === 'error') console.error(line, data ?? '')
      else if (level === 'warn') console.warn(line, data ?? '')
      else console.debug(line, data ?? '')
    }
    for (const listener of this.listeners) listener(entry)
  }

  debug(cat: string, msg: string, data?: Record<string, unknown>): void {
    this.log(cat, 'debug', msg, data)
  }

  info(cat: string, msg: string, data?: Record<string, unknown>): void {
    this.log(cat, 'info', msg, data)
  }

  warn(cat: string, msg: string, data?: Record<string, unknown>): void {
    this.stats.warnCount += 1
    this.log(cat, 'warn', msg, data)
    this.bumpStats()
  }

  /**
   * 记一条错误。err 可以是 Error、字符串、任意对象。
   * 同因错误会被合并计数，只保留首次和最近一次的时间 —— 逐帧抛的错误不至于冲掉缓冲。
   */
  error(cat: string, msg: string, err?: unknown, data?: Record<string, unknown>): void {
    const { detail, stack } = err === undefined ? { detail: msg, stack: undefined } : describeError(err)
    const headLine = stack ? stack.split('\n', 2)[1]?.trim() ?? '' : ''
    const sig = `${cat}|${msg}|${detail.slice(0, 120)}|${headLine.slice(0, 80)}`
    const now = nowMs()
    const found = this.errors.get(sig)
    if (found) {
      found.count += 1
      found.lastAt = now
      if (data) found.data = data
    } else {
      this.errors.set(sig, {
        sig,
        cat,
        msg,
        detail,
        stack,
        count: 1,
        firstAt: now,
        lastAt: now,
        data
      })
      // 超量时丢最早的，保证新错误总能进来
      if (this.errors.size > MAX_ERRORS) {
        const oldest = this.errors.keys().next().value
        if (oldest !== undefined) this.errors.delete(oldest)
      }
    }
    this.stats.errorCount += 1
    this.stats.lastError = `${msg} — ${detail}`.slice(0, 200)
    this.stats.lastErrorCat = cat
    this.stats.lastErrorAt = now
    // 首次出现才写整条日志（含堆栈），重复的只累加计数，避免刷屏
    if (!found) {
      this.log(cat, 'error', msg, { ...(data ?? {}), detail, stack })
    }
    this.bumpStats()
  }

  /**
   * 不变量检查。cond 为假时记一条错误并返回 false，调用方可以据此走降级分支。
   * 用来把「本不该发生」的数据状态暴露出来，而不是让它悄悄产生错画面。
   */
  invariant(cond: unknown, cat: string, msg: string, data?: Record<string, unknown>): boolean {
    if (cond) return true
    this.error(cat, `不变量被打破：${msg}`, undefined, data)
    return false
  }

  /** 计数器自增。用于统计降级、重试、命中率这类没有耗时概念的事件。 */
  count(name: string, delta = 1): void {
    this.counters.set(name, (this.counters.get(name) ?? 0) + delta)
  }

  private readonly onceKeys = new Set<string>()

  /**
   * 同一个 key 只警告一次，但计数照常累加。
   *
   * 专门给逐帧热路径上的「事实型」问题用：资产 id 查不到、素材缺失、能力不可用。
   * 这类问题会每帧重复触发，全量记录会瞬间冲掉环形缓冲，而只记一次 + 计数
   * 既能看到「发生了」也能看到「发生了多少次」。
   */
  warnOnce(key: string, cat: string, msg: string, data?: Record<string, unknown>): void {
    this.count(`once.${key}`)
    if (this.onceKeys.has(key)) return
    this.onceKeys.add(key)
    this.warn(cat, msg, data)
  }

  /**
   * 计数器快照，按值倒排。调试面板要把它列出来 —— 计数器是「降级发生了多少次」的
   * 唯一证据（比如 once.* 说明某个警告其实重复了上千次）。
   */
  counterEntries(count = 40, prefix?: string): Array<[string, number]> {
    const all = [...this.counters.entries()]
    const filtered = prefix ? all.filter(([name]) => name.startsWith(prefix)) : all
    return filtered.sort((a, b) => b[1] - a[1]).slice(0, count)
  }

  counterOf(name: string): number {
    return this.counters.get(name) ?? 0
  }

  private recordSpan(name: string, ms: number, budgetMs: number): void {
    let stat = this.spans.get(name)
    if (!stat) {
      stat = { name, count: 0, totalMs: 0, avgMs: 0, maxMs: 0, lastMs: 0, budgetMs, overBudget: 0 }
      this.spans.set(name, stat)
    }
    stat.count += 1
    stat.totalMs += ms
    stat.lastMs = ms
    stat.avgMs = stat.totalMs / stat.count
    if (ms > stat.maxMs) stat.maxMs = ms
    if (ms > budgetMs) {
      stat.overBudget += 1
      this.stats.spanOverBudget += 1
      // 只在超预算时更新「最慢」并通知面板，热路径上不做无谓的广播
      if (ms > this.stats.slowSpanMs) {
        this.stats.slowSpan = name
        this.stats.slowSpanMs = ms
      }
      this.bumpStats()
    }
  }

  /**
   * 直接记录一段已经量好的耗时。热路径（逐帧分段计时）用这个，
   * 省掉 span() 的闭包分配。
   */
  record(name: string, ms: number, budgetMs = DEFAULT_BUDGET_MS): void {
    this.recordSpan(name, ms, budgetMs)
  }

  /**
   * 开一段计时。返回的函数调用时结束计时并返回耗时。
   *
   * const end = previewLog.span('draw.composite')
   * ...
   * end()
   */
  span(name: string, budgetMs = DEFAULT_BUDGET_MS): () => number {
    const started = nowMs()
    return () => {
      const ms = nowMs() - started
      this.recordSpan(name, ms, budgetMs)
      return ms
    }
  }

  /** 包一段同步代码计时，异常也会被记录后原样抛出（不吞）。 */
  measure<T>(name: string, fn: () => T, budgetMs = DEFAULT_BUDGET_MS): T {
    const end = this.span(name, budgetMs)
    try {
      return fn()
    } catch (err) {
      this.error(name, '同步段抛出异常', err)
      throw err
    } finally {
      end()
    }
  }

  /** 包一段异步代码计时，异常也会被记录后原样抛出（不吞）。 */
  async measureAsync<T>(name: string, fn: () => Promise<T>, budgetMs = DEFAULT_BUDGET_MS): Promise<T> {
    const end = this.span(name, budgetMs)
    try {
      return await fn()
    } catch (err) {
      this.error(name, '异步段抛出异常', err)
      throw err
    } finally {
      end()
    }
  }

  markDraw(ms: number): void {
    this.stats.drawCalls += 1
    this.stats.lastDrawMs = ms
    this.drawSamples.push(ms)
    if (this.drawSamples.length > DRAW_WINDOW) this.drawSamples.shift()
    const sum = this.drawSamples.reduce((a, b) => a + b, 0)
    this.stats.avgDrawMs = sum / this.drawSamples.length
    this.bumpStats()
  }

  /**
   * 转场帧的专用打点。ms 只计 paintTransition 本身（合成成本），
   * out/inn 记两侧的取帧来源 + 各自吃到的效果轮数（形如 `exact+1轮`）——
   * 「不流畅」到底是合成太慢还是两侧取帧对不齐，靠这两组数区分；
   * 两侧轮数不一样则说明某一侧的效果没解析出来。
   */
  markTransition(ms: number, out: string, inn: string): void {
    this.stats.transitionMs = ms
    this.transSamples.push(ms)
    if (this.transSamples.length > DRAW_WINDOW) this.transSamples.shift()
    this.stats.transitionAvgMs =
      this.transSamples.reduce((a, b) => a + b, 0) / this.transSamples.length
    this.stats.transitionOut = out
    this.stats.transitionInn = inn
    for (const side of [out, inn]) {
      /**
       * 只比前缀：来源字符串后面会跟着效果轮数（`stale+2轮`）。
       * 原来这里是全等比较，于是只要某一侧吃到了效果，凑帧/缺帧就永远统计不到 ——
       * 恰好是「加了效果之后转场开始抽」这种场景下最需要的两个计数器。
       */
      if (side.startsWith('stale')) this.stats.transitionStale += 1
      else if (side.startsWith('none')) this.stats.transitionMissing += 1
    }
    this.bumpStats()
  }

  /** 顶层画面用了哪一路解码器；带 -stale 的说明这一帧画面和播放头错开了。 */
  setTopSource(source: string): void {
    if (source.endsWith('-stale')) this.stats.topStale += 1
    if (this.stats.topSource === source) return
    this.stats.topSource = source
    this.bumpStats()
  }

  /** 转场解析走到哪一步（每帧覆盖，只在有转场层压住当前帧时才更新）。 */
  setTransitionState(state: string): void {
    if (this.stats.transitionState === state) return
    this.stats.transitionState = state
    this.bumpStats()
  }

  markPaint(reason: string): void {
    this.stats.paints += 1
    this.stats.lastPaintReason = reason
    const now = nowMs()
    this.paintTimes.push(now)
    const cutoff = now - 1000
    while (this.paintTimes.length && this.paintTimes[0] < cutoff) this.paintTimes.shift()
    this.stats.paintFps = this.paintTimes.length
    this.bumpStats()
  }

  markSkipBlack(reason: string): void {
    this.stats.skippedBlack += 1
    this.stats.lastSkipReason = reason
    this.bumpStats()
  }

  markCancelled(): void {
    this.stats.cancelled += 1
    this.bumpStats()
  }

  setVideo(readyState: number, seeking: boolean, videoTime: number, wantTime: number): void {
    this.stats.readyState = readyState
    this.stats.seeking = seeking
    this.stats.videoTime = videoTime
    this.stats.wantTime = wantTime
    this.stats.driftMs = (videoTime - wantTime) * 1000
    this.stats.diagnose = this.diagnose()
    this.bumpStats()
  }

  setScrubbing(value: boolean): void {
    if (this.stats.scrubbing === value) return
    this.stats.scrubbing = value
    this.log('scrub', 'info', value ? 'scrub-start' : 'scrub-end')
    this.bumpStats()
  }

  setGpu(info: {
    canvas: string
    compositing: string
    videoDecode: string
    nvenc: boolean
    decodePreferred?: string
  }): void {
    this.stats.hwCanvas = info.canvas
    this.stats.hwCompositor = info.compositing
    this.stats.hwDecode = info.videoDecode
    this.stats.hwNvenc = info.nvenc
    if (info.decodePreferred) this.stats.hwDecodePreferred = info.decodePreferred
    this.log('gpu', 'info', 'status', info)
    this.bumpStats()
  }

  recent(count = 80): LogEntry[] {
    return this.buffer.slice(-count)
  }

  /** 最近出现过的错误，按最后一次出现时间倒排。 */
  recentErrors(count = 20): ErrorRecord[] {
    return [...this.errors.values()].sort((a, b) => b.lastAt - a.lastAt).slice(0, count)
  }

  /** 最耗时的若干段，按平均耗时倒排（默认只看有超预算记录的）。 */
  topSpans(count = 12, onlyOverBudget = false): SpanStat[] {
    return [...this.spans.values()]
      .filter((span) => (onlyOverBudget ? span.overBudget > 0 : true))
      .sort((a, b) => b.avgMs - a.avgMs)
      .slice(0, count)
  }

  dumpText(count = 200): string {
    return this.recent(count)
      .map((entry) => {
        const extra = entry.data ? ` ${JSON.stringify(entry.data)}` : ''
        return `${entry.seq.toString().padStart(5, '0')} +${entry.t.toFixed(1)} [${entry.level}] ${entry.cat} ${entry.msg}${extra}`
      })
      .join('\n')
  }

  /** 完整诊断报告：统计 + 耗时排行 + 错误表 + 计数器 + 最近日志。一键复制给人看的就是这个。 */
  dumpDiagnostics(logCount = 200): string {
    const s = this.stats
    const lines: string[] = []
    lines.push('==== 剪辑高手9527 预览诊断 ====')
    lines.push(`时间 ${new Date().toISOString()}`)
    lines.push(`诊断 ${s.diagnose}`)
    lines.push('')
    lines.push('---- 硬件 ----')
    lines.push(
      `canvas=${s.hwCanvas} compositing=${s.hwCompositor} decode=${s.hwDecode} preferred=${s.hwDecodePreferred} nvenc=${s.hwNvenc}`
    )
    lines.push('')
    lines.push('---- 绘制 ----')
    lines.push(
      `本帧 ${s.lastDrawMs.toFixed(1)}ms 均 ${s.avgDrawMs.toFixed(1)}ms 出图 ${s.paintFps}/s 调用 ${s.drawCalls} 出图数 ${s.paints} 取消 ${s.cancelled} 跳过黑帧 ${s.skippedBlack}`
    )
    lines.push(
      `readyState ${s.readyState} seeking ${s.seeking} 目标 ${s.wantTime.toFixed(3)}s 实际 ${s.videoTime.toFixed(3)}s 偏差 ${s.driftMs.toFixed(0)}ms`
    )
    lines.push(`出图原因 ${s.lastPaintReason || '-'} 跳过原因 ${s.lastSkipReason || '-'}`)
    lines.push('')
    lines.push('---- 顶层画面 / 转场 ----')
    lines.push(`顶层画面源 ${s.topSource} 错开帧数 ${s.topStale}`)
    lines.push(`转场状态 ${s.transitionState}`)
    lines.push(
      `转场合成 ${s.transitionMs.toFixed(1)}ms 均 ${s.transitionAvgMs.toFixed(1)}ms 取帧 出${s.transitionOut}/入${s.transitionInn} 凑帧 ${s.transitionStale} 缺帧 ${s.transitionMissing}`
    )
    lines.push('')
    lines.push('---- Seek ----')
    lines.push(
      `发出 ${s.seeksIssued} 排队 ${s.seeksQueued} 完成 ${s.seeksCompleted} 调度 ${s.scheduleScrub} 拖动中 ${s.scrubbing}`
    )
    lines.push('')
    lines.push('---- 效果后端 ----')
    lines.push(
      s.glPasses > 0
        ? `WebGL 效果 pass：${s.glPasses}（已生效）`
        : 'WebGL 效果 pass：0 —— 逐像素效果全在走 Canvas2D 的 getImageData 路径（未迁移或拿不到 WebGL2）'
    )
    /**
     * 一层画面走了哪条路。三者相加不等于总绘制层数 —— 没有效果的层根本不进这套判断。
     *
     * - 全 GL：整串效果都已迁移，GL 出图直接合到画布
     * - 混合：逐像素那一段交给 GL，遮罩/裁剪/混合模式这些留在 Canvas2D
     * - 后面几行是混合没能命中的原因，用来判断「要不要再迁几个效果到 GL」
     */
    const glFull = this.counterOf('gl.fullPass')
    const glHybrid = this.counterOf('gl.hybrid')
    lines.push(`路径：全 GL ${glFull} 层，混合（GL 逐像素 + Canvas2D 其余）${glHybrid} 层`)
    lines.push(
      `混合未命中：无逐像素效果 ${this.counterOf('gl.hybridNoPixelStage')}，` +
      `逐像素只迁了一半 ${this.counterOf('gl.hybridPixelStagePartial')}，` +
      `后缀含镜像/反射 ${this.counterOf('gl.hybridPreStageBlocked')}`
    )
    lines.push('')
    lines.push(`---- 耗时排行（超预算 ${s.spanOverBudget} 次，最慢 ${s.slowSpan} ${s.slowSpanMs.toFixed(1)}ms）----`)
    const spans = this.topSpans(20)
    if (!spans.length) lines.push('（无计时记录）')
    for (const span of spans) {
      lines.push(
        `${span.name}  均${span.avgMs.toFixed(2)}ms  最大${span.maxMs.toFixed(2)}ms  末次${span.lastMs.toFixed(2)}ms  次数${span.count}  超预算${span.overBudget}/${span.budgetMs}ms`
      )
    }
    lines.push('')
    lines.push(`---- 错误（累计 ${s.errorCount} 条，警告 ${s.warnCount} 条）----`)
    const errors = this.recentErrors(30)
    if (!errors.length) lines.push('（无错误）')
    for (const err of errors) {
      lines.push(`[${err.cat}] ${err.msg} ×${err.count}`)
      lines.push(`    ${err.detail}`)
      if (err.data) {
        try {
          lines.push(`    data=${JSON.stringify(err.data)}`)
        } catch {
          /* 数据无法序列化就跳过，不能让诊断本身抛错 */
        }
      }
      if (err.stack) {
        for (const frame of err.stack.split('\n').slice(1, 5)) lines.push(`    ${frame.trim()}`)
      }
    }
    lines.push('')
    lines.push('---- 计数器 ----')
    if (!this.counters.size) lines.push('（无）')
    for (const [name, value] of [...this.counters.entries()].sort((a, b) => b[1] - a[1])) {
      lines.push(`${name} = ${value}`)
    }
    lines.push('')
    lines.push(`---- 最近日志（丢弃 ${s.droppedLogs} 条）----`)
    lines.push(this.dumpText(logCount))
    return lines.join('\n')
  }

  private diagnose(): string {
    const s = this.stats
    // 错误优先：有异常就先说异常，性能问题往往是它的后果
    if (s.errorCount > 0 && nowMs() - s.lastErrorAt < 5000) {
      return `最近有错误（${s.lastErrorCat}）：${s.lastError}`
    }
    if (s.topStale > 8) {
      return `顶层画面有 ${s.topStale} 帧和播放头错开 —— 画面回跳/抖动的现场，看「顶层」那一行。`
    }
    if (s.transitionMissing > 2) {
      return `转场：有一侧取不到帧（${s.transitionMissing} 次），过渡里会闪。`
    }
    if (s.transitionStale > 6) {
      return `转场：两侧取帧对不齐，拿了不准的帧凑（${s.transitionStale} 次）—— 画面抖的主因在解码同步，不在合成。`
    }
    if (s.transitionAvgMs > 12) {
      return `转场：合成偏慢（均 ${s.transitionAvgMs.toFixed(1)}ms，只算 paintTransition）—— 瓶颈在绘制。`
    }
    if (s.seeksCompleted > 8 && s.paints < s.seeksCompleted * 0.35) {
      return '原因：seek 完成后没有出图，播放头在走、画面停在上一帧。'
    }
    if (s.avgDrawMs > 22) {
      const worst = this.topSpans(1, true)[0]
      const hint = worst ? `，最慢的一段是 ${worst.name}（均 ${worst.avgMs.toFixed(1)}ms）` : ''
      return `原因：绘制偏慢（均 ${s.avgDrawMs.toFixed(1)}ms，16ms 为 60fps 预算）${hint}。`
    }
    if (s.cancelled > s.paints && s.paints > 0) {
      return '原因：拖动太快，绘制任务互相取消，画面跟不上播放头。'
    }
    if (s.seeksQueued > s.seeksCompleted + 8) {
      return '原因：后台解码跟不上拖动，已丢掉中间目标只追最新帧。'
    }
    if (s.scrubbing) return '拖动中：seek 完成立即出图，后台继续追下一帧。'
    return '就绪'
  }

  private bumpStats(): void {
    this.stats.droppedLogs = this.dropped
    this.stats.diagnose = this.diagnose()
    for (const listener of this.statListeners) listener()
  }
}

export const previewLog = new PreviewLogger()
