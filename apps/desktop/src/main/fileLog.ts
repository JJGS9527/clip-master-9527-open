import { setSchemaLogSink } from '@kb/project-schema'
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  renameSync,
  statSync
} from 'node:fs'
import { appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, ipcMain, shell, type WebContents } from 'electron'
import { clampLogLine, redactLogText } from '../shared/logRedact'

let dir = ''
let file = ''
let buffer = ''
let timer: ReturnType<typeof setTimeout> | null = null
/**
 * 写盘串行链。原来每次 flush 各自 `appendFile`，高负载下两次写并发进行，
 * 后发的那块可能先落盘 —— 日志里的先后顺序就不可信了（排查竞态时最要命）。
 */
let writing: Promise<void> = Promise.resolve()

/** 单个日志文件的上限；超了就轮转成 preview.1.log，避免无限长下去没法看。 */
const MAX_LOG_BYTES = 8 * 1024 * 1024
/**
 * 保留几代历史（preview.1.log … preview.N.log）。
 * 只留一代时，一次崩溃前后的 debug 洪流（8MB 很快）能把上一次会话的现场整个挤掉。
 */
const KEEP_ROTATED = 3
/** 轮转失败（文件被别的程序以独占方式打开）且文件已经涨到这么大：换一个文件接着写，别让它无限长 */
const RUNAWAY_LOG_BYTES = MAX_LOG_BYTES * 4
let rotateFailures = 0
let redactedLines = 0
let clampedLines = 0

export type MainLogLevel = 'debug' | 'info' | 'warn' | 'error'

export type MainErrorRecord = {
  sig: string
  cat: string
  msg: string
  detail: string
  stack?: string
  count: number
  firstAt: number
  lastAt: number
}

export type MainSpanStat = {
  name: string
  count: number
  totalMs: number
  avgMs: number
  maxMs: number
  lastMs: number
  failures: number
}

/** 主进程侧的错误表与耗时表。渲染进程有 previewLog，主进程这边是对称的一套。 */
const mainErrors = new Map<string, MainErrorRecord>()
const mainSpans = new Map<string, MainSpanStat>()
const mainCounters = new Map<string, number>()

/**
 * 日志级别闸门。打点铺开之后 debug 量很大（协议请求、子进程输出、每次 IPC），
 * 排查时要全量，日常想清静就 `set KB_LOG_LEVEL=info`。
 * error/warn 永远不被拦 —— 它们是排查的起点。
 */
const LEVEL_RANK: Record<MainLogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 }

function envLevel(): MainLogLevel {
  const raw = (process.env.KB_LOG_LEVEL ?? '').trim().toLowerCase()
  if (raw === 'info' || raw === 'warn' || raw === 'error' || raw === 'debug') return raw
  return 'debug'
}

let minLevel: MainLogLevel = envLevel()

export function setMainLogLevel(level: MainLogLevel): void {
  minLevel = level
}

export function mainLogLevel(): MainLogLevel {
  return minLevel
}

/**
 * 额外的诊断分区。子模块（子进程表、HTTP 表…）自己注册，
 * mainDiagnostics() 统一拼出来 —— 避免 fileLog 反向依赖业务模块造成循环引用。
 */
const diagSections: Array<{ title: string; provider: () => string }> = []

export function registerDiagnosticsSection(title: string, provider: () => string): void {
  diagSections.push({ title, provider })
}

/** 节流打点的时间戳表。热路径（媒体协议、逐帧回调）用它，避免同一句话刷满文件。 */
const throttleAt = new Map<string, number>()
const throttleSkipped = new Map<string, number>()

function ensure(): void {
  if (file) return
  dir = join(app.getPath('userData'), 'logs')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  file = join(dir, 'preview.log')
}

/**
 * 写之前检查大小，超限就轮转：preview.log → .1 → .2 → .3（最老的那代被覆盖）。
 *
 * 轮转失败（Windows 上文件被别的程序独占打开时 rename 会失败）原来是空 catch：
 * 继续往原文件追加，文件无限长下去，而且谁都不知道。现在：
 * - 第一次失败在终端报一句，次数进诊断报告；
 * - 文件涨到 RUNAWAY_LOG_BYTES 还转不动，就换成 `preview-<pid>.log` 接着写（日志入口跟着换）。
 */
function rotateIfNeeded(): void {
  if (!file || !existsSync(file)) return
  let size = 0
  try {
    size = statSync(file).size
  } catch {
    return
  }
  if (size < MAX_LOG_BYTES) return
  try {
    // Windows 上 renameSync 会覆盖已存在的目标，最老那代自然被挤掉
    for (let index = KEEP_ROTATED - 1; index >= 1; index -= 1) {
      const from = join(dir, `preview.${index}.log`)
      if (existsSync(from)) renameSync(from, join(dir, `preview.${index + 1}.log`))
    }
    renameSync(file, join(dir, 'preview.1.log'))
  } catch (error) {
    rotateFailures += 1
    if (rotateFailures === 1) console.error('[kb:log] 日志轮转失败（文件可能被别的程序占用），继续追加', error)
    if (size >= RUNAWAY_LOG_BYTES) {
      const fallback = join(dir, `preview-${process.pid}.log`)
      if (fallback !== file) {
        console.error(`[kb:log] 日志文件已经 ${(size / 1048576).toFixed(0)}MB 且转不动，改写到 ${fallback}`)
        file = fallback
      }
    }
  }
}

async function writeOut(): Promise<void> {
  if (!buffer) return
  const chunk = buffer
  buffer = ''
  ensure()
  rotateIfNeeded()
  try {
    await appendFile(file, chunk, 'utf8')
  } catch (error) {
    // 落盘失败至少在终端留一句，否则主进程日志会静默丢失
    console.error('[kb:log] 写日志失败', error)
  }
}

function flush(): Promise<void> {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  const run = writing.then(writeOut)
  writing = run.catch(() => undefined)
  return run
}

/**
 * 同步刷盘：进程马上要没了（exit 回调、未捕获异常）时用，异步链等不到。
 * 可能和一次在飞的异步写交错顺序，但比丢掉崩溃现场强。
 */
function flushSync(): void {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (!buffer) return
  const chunk = buffer
  buffer = ''
  try {
    ensure()
    appendFileSync(file, chunk, 'utf8')
  } catch (error) {
    console.error('[kb:log] 同步刷日志失败', error)
  }
}

/**
 * 所有日志行的唯一入口（主进程、preload、渲染进程转来的都走这里）：截断超长行 + 脱敏，然后进缓冲。
 */
function enqueue(raw: string): void {
  let line = raw
  if (line.length > 64 * 1024) {
    line = clampLogLine(line)
    clampedLines += 1
  }
  const safe = redactLogText(line)
  if (safe !== line) redactedLines += 1
  buffer += safe.endsWith('\n') ? safe : `${safe}\n`
  if (buffer.length > 24_000) {
    void flush()
    return
  }
  if (timer) return
  timer = setTimeout(() => {
    timer = null
    void flush()
  }, 400)
}

export function logLine(line: string): void {
  ensure()
  enqueue(line)
}

function describe(err: unknown): { detail: string; stack?: string } {
  if (err instanceof Error) return { detail: `${err.name}: ${err.message}`, stack: err.stack }
  if (typeof err === 'string') return { detail: err }
  if (err && typeof err === 'object') {
    const record = err as Record<string, unknown>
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

/** 结构化写一行主进程日志。格式和渲染进程保持一致，方便同一个文件里对照时间线。 */
export function mainLog(
  cat: string,
  level: MainLogLevel,
  msg: string,
  data?: Record<string, unknown>
): void {
  if (LEVEL_RANK[level] < LEVEL_RANK[minLevel]) return
  let extra = ''
  if (data) {
    try {
      extra = ` ${JSON.stringify(data, jsonSafe())}`
    } catch {
      extra = ' {不可序列化}'
    }
  }
  logLine(`${new Date().toISOString()} main [${level}] ${cat} ${msg}${extra}`)
  if (level === 'error') console.error(`[kb:${cat}] ${msg}`, data ?? '')
  else if (level === 'warn') console.warn(`[kb:${cat}] ${msg}`, data ?? '')
}

/**
 * JSON.stringify 的 replacer：循环引用、BigInt、Error、Buffer 都不能让序列化整体失败，
 * 否则一条日志的 data 全丢（最需要的那条往往就是它）。
 */
function jsonSafe(): (key: string, value: unknown) => unknown {
  const seen = new WeakSet<object>()
  return (_key, value) => {
    if (typeof value === 'bigint') return `${value}n`
    if (value instanceof Error) return `${value.name}: ${value.message}`
    if (value instanceof Map) return `<Map size=${value.size}>`
    if (value instanceof Set) return `<Set size=${value.size}>`
    if (typeof value === 'function') return '<function>'
    if (Buffer.isBuffer(value)) return `<Buffer ${value.length}B>`
    if (value instanceof Uint8Array) return `<Uint8Array ${value.length}B>`
    if (value && typeof value === 'object') {
      if (seen.has(value as object)) return '<circular>'
      seen.add(value as object)
    }
    return value
  }
}

/**
 * 同一个 key 在 everyMs 内只写一条，被压掉的次数会累进下一条日志里。
 * 给媒体协议、range 请求这类每秒几十次的路径用 —— 全量写会把真正的错误冲掉。
 */
export function mainLogThrottled(
  key: string,
  everyMs: number,
  cat: string,
  level: MainLogLevel,
  msg: string,
  data?: Record<string, unknown>
): void {
  const now = Date.now()
  const last = throttleAt.get(key) ?? 0
  if (now - last < everyMs) {
    throttleSkipped.set(key, (throttleSkipped.get(key) ?? 0) + 1)
    return
  }
  throttleAt.set(key, now)
  const skipped = throttleSkipped.get(key) ?? 0
  if (skipped) throttleSkipped.set(key, 0)
  mainLog(cat, level, msg, skipped ? { ...(data ?? {}), 期间压缩条数: skipped } : data)
}

/** 记一条主进程错误，同因去重计数。 */
export function mainError(
  cat: string,
  msg: string,
  err?: unknown,
  data?: Record<string, unknown>
): void {
  const { detail, stack } = err === undefined ? { detail: msg, stack: undefined } : describe(err)
  const head = stack ? stack.split('\n', 2)[1]?.trim() ?? '' : ''
  const sig = `${cat}|${msg}|${detail.slice(0, 120)}|${head.slice(0, 80)}`
  const now = Date.now()
  const found = mainErrors.get(sig)
  if (found) {
    found.count += 1
    found.lastAt = now
  } else {
    mainErrors.set(sig, { sig, cat, msg, detail, stack, count: 1, firstAt: now, lastAt: now })
    if (mainErrors.size > 200) {
      const oldest = mainErrors.keys().next().value
      if (oldest !== undefined) mainErrors.delete(oldest)
    }
    mainLog(cat, 'error', msg, { ...(data ?? {}), detail, stack })
    return
  }
  // 重复错误只累加，不再刷整条堆栈
  mainLog(cat, 'error', `${msg}（重复 ×${found.count}）`, { ...(data ?? {}), detail })
}

export function mainCount(name: string, delta = 1): void {
  mainCounters.set(name, (mainCounters.get(name) ?? 0) + delta)
}

export function mainCounterOf(name: string): number {
  return mainCounters.get(name) ?? 0
}

/**
 * 不变量检查。cond 为假时记一条错误并返回 false，调用方据此走降级分支。
 * 用来把「本不该发生」的状态（路径为空、时长为 0、模型没解析出来）暴露成日志里的一行，
 * 而不是让它悄悄产出错结果。
 */
export function mainInvariant(
  cond: unknown,
  cat: string,
  msg: string,
  data?: Record<string, unknown>
): boolean {
  if (cond) return true
  mainError(cat, `不变量被打破：${msg}`, undefined, data)
  return false
}

/** 手动刷盘。崩溃现场、导出诊断前调一次，避免丢掉缓冲里最后几百毫秒的日志。 */
export async function flushMainLog(): Promise<string> {
  await flush()
  return file
}

function recordSpan(name: string, ms: number, failed: boolean): void {
  let stat = mainSpans.get(name)
  if (!stat) {
    stat = { name, count: 0, totalMs: 0, avgMs: 0, maxMs: 0, lastMs: 0, failures: 0 }
    mainSpans.set(name, stat)
  }
  stat.count += 1
  stat.totalMs += ms
  stat.lastMs = ms
  stat.avgMs = stat.totalMs / stat.count
  if (ms > stat.maxMs) stat.maxMs = ms
  if (failed) stat.failures += 1
}

/**
 * 包一段主进程异步操作：计时 + 失败记录 + 慢操作告警。
 * 异常照原样抛出，不改变调用方的错误处理。
 */
export async function mainSpan<T>(
  name: string,
  fn: () => Promise<T>,
  options?: { slowMs?: number; data?: Record<string, unknown> }
): Promise<T> {
  const started = Date.now()
  try {
    const result = await fn()
    const ms = Date.now() - started
    recordSpan(name, ms, false)
    const slowMs = options?.slowMs ?? 2000
    if (ms > slowMs) {
      mainLog(name, 'warn', `慢操作 ${ms}ms（阈值 ${slowMs}ms）`, options?.data)
    }
    return result
  } catch (error) {
    const ms = Date.now() - started
    recordSpan(name, ms, true)
    // 耗时放进 data 而不是消息：消息是去重签名的一部分，带着毫秒数的话同一个错误每次都算「新错误」，整条堆栈反复刷屏
    mainError(name, '失败', error, { ...(options?.data ?? {}), ms })
    throw error
  }
}

/**
 * 包一段主进程同步操作：计时 + 失败记录。异常照原样抛出。
 * 给 resolve/scan 这类纯同步但可能很慢的路径用。
 */
export function mainMeasure<T>(
  name: string,
  fn: () => T,
  options?: { slowMs?: number; data?: Record<string, unknown> }
): T {
  const started = Date.now()
  try {
    const result = fn()
    const ms = Date.now() - started
    recordSpan(name, ms, false)
    const slowMs = options?.slowMs ?? 200
    if (ms > slowMs) mainLog(name, 'warn', `同步段慢 ${ms}ms（阈值 ${slowMs}ms）`, options?.data)
    return result
  } catch (error) {
    const ms = Date.now() - started
    recordSpan(name, ms, true)
    mainError(name, '同步段失败', error, { ...(options?.data ?? {}), ms })
    throw error
  }
}

/** 主进程诊断快照，随渲染进程的诊断一起导出。 */
export function mainDiagnostics(): string {
  const lines: string[] = []
  lines.push('==== 主进程诊断 ====')
  lines.push(`日志文件 ${file}`)
  lines.push(`日志级别 ${minLevel}（改 KB_LOG_LEVEL 环境变量可调）`)
  lines.push(
    `日志保留 当前 + ${KEEP_ROTATED} 代历史（每份 ${MAX_LOG_BYTES / 1048576}MB）  轮转失败 ${rotateFailures} 次  已脱敏 ${redactedLines} 行  超长截断 ${clampedLines} 行`
  )
  lines.push(`electron ${process.versions.electron} chrome ${process.versions.chrome} node ${process.versions.node}`)
  lines.push(`平台 ${process.platform} ${process.arch}`)
  const mem = process.memoryUsage()
  lines.push(
    `内存 rss=${(mem.rss / 1048576).toFixed(0)}MB heap=${(mem.heapUsed / 1048576).toFixed(0)}/${(mem.heapTotal / 1048576).toFixed(0)}MB`
  )
  lines.push(`运行时长 ${(process.uptime()).toFixed(0)}s`)
  lines.push('')
  lines.push('---- 主进程耗时 ----')
  const spans = [...mainSpans.values()].sort((a, b) => b.avgMs - a.avgMs)
  if (!spans.length) lines.push('（无记录）')
  for (const span of spans) {
    lines.push(
      `${span.name}  均${span.avgMs.toFixed(0)}ms  最大${span.maxMs.toFixed(0)}ms  末次${span.lastMs.toFixed(0)}ms  次数${span.count}  失败${span.failures}`
    )
  }
  lines.push('')
  lines.push('---- 主进程错误 ----')
  const errors = [...mainErrors.values()].sort((a, b) => b.lastAt - a.lastAt)
  if (!errors.length) lines.push('（无错误）')
  for (const err of errors.slice(0, 30)) {
    lines.push(`[${err.cat}] ${err.msg} ×${err.count}`)
    lines.push(`    ${err.detail}`)
    if (err.stack) {
      for (const frame of err.stack.split('\n').slice(1, 5)) lines.push(`    ${frame.trim()}`)
    }
  }
  lines.push('')
  lines.push('---- 主进程计数器 ----')
  if (!mainCounters.size) lines.push('（无）')
  for (const [name, value] of [...mainCounters.entries()].sort((a, b) => b[1] - a[1])) {
    lines.push(`${name} = ${value}`)
  }
  // 子模块注册的分区（子进程表、HTTP 表…）
  for (const section of diagSections) {
    lines.push('')
    lines.push(`---- ${section.title} ----`)
    try {
      lines.push(section.provider())
    } catch (error) {
      // 诊断本身不能抛：一个分区坏了不该让整份报告拿不到
      lines.push(`（该分区生成失败：${error instanceof Error ? error.message : String(error)}）`)
    }
  }
  lines.push('')
  lines.push('---- 主进程日志尾部 ----')
  // 主进程不留内存环形缓冲（直接写文件），所以报障时把文件尾部一起带上，
  // 否则拿到的报告里主进程只有统计、没有事件顺序。
  lines.push(tailLogFile(192 * 1024))
  return lines.join('\n')
}

/** 读日志文件的最后 maxBytes 字节。文件可能有几 MB，不能整个读进来。 */
function tailLogFile(maxBytes: number): string {
  if (!file) return '（日志文件尚未初始化）'
  let fd: number | null = null
  try {
    const size = statSync(file).size
    const length = Math.min(size, maxBytes)
    if (length <= 0) return '（日志文件为空）'
    const buffer = Buffer.allocUnsafe(length)
    fd = openSync(file, 'r')
    readSync(fd, buffer, 0, length, size - length)
    const text = buffer.toString('utf8')
    // 从截断处开始可能是半行，丢掉第一行
    const cut = size > length ? text.indexOf('\n') + 1 : 0
    return `（文件 ${(size / 1024).toFixed(0)}KB，此处为最后 ${(length / 1024).toFixed(0)}KB）\n${text.slice(cut)}`
  } catch (error) {
    return `（读取失败：${error instanceof Error ? error.message : String(error)}）`
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd)
      } catch {
        /* 关不掉也没别的办法，不能让诊断因此失败 */
      }
    }
  }
}

/**
 * 主进程的未捕获异常兜底。装之前，主进程抛未捕获异常会直接让进程行为不可预期，
 * 而且日志里没有任何痕迹。
 */
function installProcessHooks(): void {
  process.on('uncaughtException', (error) => {
    mainError('uncaught', '主进程未捕获异常', error)
    // 同步写：进程状态已经不可信，异步链不一定还有机会跑
    flushSync()
  })
  process.on('unhandledRejection', (reason) => {
    mainError('unhandled-rejection', '主进程未处理的 Promise 拒绝', reason)
    void flush()
  })
  process.on('warning', (warning) => {
    mainLog('process-warning', 'warn', warning.name, { message: warning.message })
  })
  // 退出前把缓冲刷干净，否则最后几百毫秒的日志（往往是崩溃现场）会丢
  app.on('will-quit', () => {
    mainLog('boot', 'info', 'will-quit，刷新日志缓冲')
    void flush()
  })
  app.on('render-process-gone', (_event, contents, details) => {
    // 带上是哪个窗口：主窗口、抓网页的隐藏窗口、录屏控制条崩了，排查方向完全不同
    mainError('render-gone', `渲染进程退出：${details.reason}`, undefined, {
      exitCode: details.exitCode,
      窗口: describeContents(contents)
    })
    void flush()
  })
  app.on('child-process-gone', (_event, details) => {
    /**
     * GPU 进程掉线是「预览突然变黑 / 变卡」的常见首因。
     * Electron 38 已经不发 `gpu-process-crashed` 了（原来监听的那个事件），GPU 崩溃只走这里（type=GPU）。
     */
    const gpu = details.type === 'GPU'
    if (gpu) mainCount('gpu.crashed')
    mainError(gpu ? 'gpu-crash' : 'child-gone', `${gpu ? 'GPU 进程崩溃' : '子进程退出'}：${details.type}/${details.reason}`, undefined, {
      name: details.name,
      exitCode: details.exitCode,
      serviceName: details.serviceName,
      提示: gpu ? '预览可能变黑或退回软件绘制；频繁出现时检查显卡驱动 / 关闭硬件加速对照' : undefined
    })
    void flush()
  })
  app.on('gpu-info-update', () => {
    mainLogThrottled('gpu-info', 30_000, 'gpu', 'debug', 'GPU 信息更新')
  })
  app.on('before-quit', () => {
    mainLog('boot', 'info', 'before-quit', { uptimeSec: Number(process.uptime().toFixed(1)) })
  })
  app.on('quit', (_event, exitCode) => {
    mainLog('boot', 'info', 'quit', { exitCode })
    void flush()
  })
  // 进程被信号打断（终端 Ctrl+C、任务管理器结束）时也要留下最后一行
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      mainLog('boot', 'warn', `收到信号 ${signal}，准备退出`)
      void flush()
    })
  }
  process.on('exit', (code) => {
    /**
     * exit 回调里只能同步写，异步 flush 来不及。
     * 原来这里只同步落「进程退出」这一行，缓冲里最后不到 400ms 的日志（往往就是退出前的现场）被丢掉了。
     */
    flushSync()
    try {
      appendFileSync(file, `${new Date().toISOString()} main [info] boot 进程退出 code=${code}\n`, 'utf8')
    } catch {
      /* 退出阶段写不进去也没别的办法了 */
    }
  })
  installWebContentsWatch()
}

/** 已经由调用方自己挂好全套监听的 webContents（主窗口）：通用监听不再重复记 */
const primaryContents = new Set<number>()
/** 窗口用途标签（日志里认得出是哪个窗口） */
const contentsLabels = new Map<number, string>()

/** 主窗口创建后调用：它的加载失败 / 无响应 / 控制台报错由 index.ts 自己记（更详细），这里不重复 */
export function markPrimaryWebContents(contents: WebContents, label: string): void {
  primaryContents.add(contents.id)
  labelWebContents(contents, label)
}

/** 给窗口起个日志里用的名字（抓网页的隐藏窗口、录屏控制条…） */
export function labelWebContents(contents: WebContents, label: string): void {
  contentsLabels.set(contents.id, label)
  contents.once('destroyed', () => {
    contentsLabels.delete(contents.id)
    primaryContents.delete(contents.id)
  })
}

function describeContents(contents: WebContents | null | undefined): Record<string, unknown> {
  if (!contents) return {}
  let url = ''
  try {
    url = contents.isDestroyed() ? '(已销毁)' : contents.getURL().slice(0, 200)
  } catch {
    url = '(读不到)'
  }
  return { id: contents.id, 用途: contentsLabels.get(contents.id) ?? contents.getType(), url }
}

/**
 * 主窗口以外的窗口（抓网页的隐藏窗口、MCP 执行窗口、录屏控制条、插件页…）原来没有任何加载失败 /
 * 无响应 / preload 出错的记录 —— 那些窗口出问题时用户看到的是「某个功能没反应」，日志里一片空白。
 *
 * 用 web-contents-created 统一挂：主窗口在创建后立刻 markPrimaryWebContents，这里延后一拍再判断，
 * 主窗口就跳过（它在 index.ts 里有更详细的一套）。
 */
function installWebContentsWatch(): void {
  app.on('web-contents-created', (_event, contents) => {
    setImmediate(() => {
      if (contents.isDestroyed() || primaryContents.has(contents.id)) return
      contents.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL, isMainFrame) => {
        // -3 = ERR_ABORTED：页面自己跳走 / 被我们中止，不是故障
        if (errorCode === -3 || !isMainFrame) return
        mainCount('window.secondaryLoadFailed')
        mainLogThrottled(`secondary-fail:${contents.id}`, 5000, 'window', 'warn', `附属窗口页面加载失败：${errorDescription}`, {
          errorCode,
          url: validatedURL.slice(0, 200),
          ...describeContents(contents)
        })
      })
      contents.on('preload-error', (_e, preloadPath, error) => {
        mainError('window', '附属窗口 preload 执行出错', error, { preloadPath, ...describeContents(contents) })
      })
      contents.on('unresponsive', () => {
        mainCount('window.secondaryUnresponsive')
        mainLog('window', 'warn', '附属窗口无响应', describeContents(contents))
      })
    })
  })
}

/**
 * 记录一次内存快照。长时间跑之后 rss 涨到几 GB 是「越用越卡」的直接证据，
 * 光看耗时排行看不出来。
 */
export function logMemory(cat: string, tag: string): void {
  const mem = process.memoryUsage()
  mainLog(cat, 'debug', `内存快照 ${tag}`, {
    rssMB: Math.round(mem.rss / 1048576),
    heapUsedMB: Math.round(mem.heapUsed / 1048576),
    heapTotalMB: Math.round(mem.heapTotal / 1048576),
    externalMB: Math.round(mem.external / 1048576),
    arrayBuffersMB: Math.round(mem.arrayBuffers / 1048576)
  })
}

export function registerFileLog(): void {
  ensure()
  enqueue(`\n==== ${new Date().toISOString()} session start ====\n`)
  mainLog('boot', 'info', 'main-start', {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    v8: process.versions.v8,
    platform: `${process.platform} ${process.arch}`,
    userData: app.getPath('userData'),
    exe: process.execPath,
    cwd: process.cwd(),
    argv: process.argv.slice(1, 8),
    packaged: app.isPackaged,
    locale: app.getLocale(),
    logLevel: minLevel,
    // 这些环境变量直接决定引擎/素材能不能找到，排查「找不到 XX」时第一眼要看
    env: {
      KB_OPEN_LIB_ROOT: process.env.KB_OPEN_LIB_ROOT ?? '',
      KB_OPEN_TRANSITION_DIR: process.env.KB_OPEN_TRANSITION_DIR ?? '',
      KB_OPEN_EFFECT_DIR: process.env.KB_OPEN_EFFECT_DIR ?? '',
      FFMPEG_PATH: process.env.FFMPEG_PATH ?? '',
      FFPROBE_PATH: process.env.FFPROBE_PATH ?? '',
      ELECTRON_RENDERER_URL: process.env.ELECTRON_RENDERER_URL ?? ''
    }
  })
  logMemory('boot', '启动')
  // 主进程也会跑 project-schema / export-ffmpeg（打开工程、生成导出计划），
  // 这几个包只有一个日志插座，不接上的话它们所有打点都是空操作。
  setSchemaLogSink((level, cat, msg, data) => {
    mainLog(cat, level, msg, data)
  })
  installProcessHooks()
  // 每 60s 一条内存快照：「用久了变卡」这种问题只能靠时间线上的内存曲线看出来
  const memTimer = setInterval(() => logMemory('health', '定时'), 60_000)
  memTimer.unref?.()
  ipcMain.on('log:append', (_event, line: unknown) => {
    // 渲染进程 / preload 转来的整行：截断 + 脱敏都在 enqueue 里统一做
    if (typeof line === 'string' && line.length) enqueue(line)
  })
  ipcMain.handle('log:path', () => {
    ensure()
    return file
  })
  ipcMain.handle('log:open', async () => {
    ensure()
    await flush()
    return shell.showItemInFolder(file)
  })
  // 渲染进程一键导出诊断时，把主进程这半边也拼进去
  ipcMain.handle('log:mainDiagnostics', () => mainDiagnostics())
  ipcMain.handle('log:flush', async () => {
    await flush()
    return file
  })
}

export function logPath(): string {
  ensure()
  return file
}
