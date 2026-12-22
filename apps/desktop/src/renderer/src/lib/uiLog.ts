import { describeError, previewLog } from '@kb/preview-engine'
import { redactLogText } from '../../../shared/logRedact'

/**
 * 渲染进程的通用打点。底层还是 previewLog（同一个环形缓冲、同一份诊断报告、同一个日志文件），
 * 这里只是把「界面层反复要写的那几种打点」收成一句话，让调用点不至于每次都写五行。
 *
 * 为什么需要：项目里界面层的失败处理几乎清一色是
 *   `catch (error) { setStatus(error instanceof Error ? error.message : '失败') }`
 * —— 用户看到一行提示，堆栈当场丢掉。出问题时无法回答「到底是哪一步、什么参数、第几次」。
 */

/** 用户操作：点了什么、改了什么。排查时用来还原「用户做了哪一串动作才炸的」。 */
export function uiAction(cat: string, action: string, data?: Record<string, unknown>): void {
  previewLog.info(`ui:${cat}`, action, data)
  previewLog.count(`ui.${cat}.${action}`)
}

/** 界面细节打点，量大、可被限流丢弃，不影响排查主线。 */
export function uiDebug(cat: string, msg: string, data?: Record<string, unknown>): void {
  previewLog.debug(`ui:${cat}`, msg, data)
}

export function uiWarn(cat: string, msg: string, data?: Record<string, unknown>): void {
  previewLog.warn(`ui:${cat}`, msg, data)
}

/**
 * 记一条界面层失败，并返回适合显示给用户的一句话。
 * 用法：`setStatus(uiFail('export', '导出失败', error))`
 * —— 提示照旧给用户，堆栈同时进日志。
 */
export function uiFail(
  cat: string,
  msg: string,
  err?: unknown,
  data?: Record<string, unknown>
): string {
  previewLog.error(`ui:${cat}`, msg, err, data)
  previewLog.count(`ui.${cat}.failed`)
  if (err === undefined) return msg
  const { detail } = describeError(err)
  // 给用户看原始 message 更有用（"未找到 FFmpeg" 比 "导出失败" 有信息量）
  return err instanceof Error && err.message ? err.message : detail || msg
}

/**
 * 包一个同步事件处理函数。异常会被记录后**吞掉** ——
 * 界面事件里抛异常只会让这次点击静默失效，还可能把 React 树打挂；
 * 记下来 + 不扩散，是这里想要的行为。
 */
export function uiGuard<A extends unknown[]>(
  cat: string,
  label: string,
  fn: (...args: A) => void
): (...args: A) => void {
  return (...args: A) => {
    try {
      fn(...args)
    } catch (error) {
      uiFail(cat, `${label} 抛出异常`, error)
    }
  }
}

/** 包一个异步事件处理函数：计时 + 失败记录，异常同样不扩散。 */
export function uiGuardAsync<A extends unknown[]>(
  cat: string,
  label: string,
  fn: (...args: A) => Promise<void>
): (...args: A) => void {
  return (...args: A) => {
    const end = previewLog.span(`ui:${cat}.${label}`, 1000)
    void fn(...args)
      .catch((error: unknown) => {
        uiFail(cat, `${label} 异步失败`, error)
      })
      .finally(() => {
        end()
      })
  }
}

/**
 * 包一次 `window.desktop.*` 调用（也就是一次 IPC）。
 *
 * 主进程侧已经有 handleLogged 记录了，但渲染进程这边同样需要：
 * - 主进程 reject 时，渲染进程往往只 catch 后弹一句提示，因果链断在这里；
 * - 只有渲染进程知道「这次调用是哪个界面动作触发的」。
 */
export async function desktopCall<T>(
  cat: string,
  name: string,
  fn: () => Promise<T>,
  options?: { data?: Record<string, unknown>; slowMs?: number; summarize?: (result: T) => unknown }
): Promise<T> {
  const started = performance.now()
  previewLog.debug(`ipc:${cat}`, `调用 ${name}`, options?.data)
  previewLog.count(`ipc.${name}`)
  try {
    const result = await fn()
    const ms = performance.now() - started
    previewLog.record(`ipc:${name}`, ms, options?.slowMs ?? 2000)
    previewLog.debug(`ipc:${cat}`, `${name} 完成 ${ms.toFixed(0)}ms`, {
      ...(options?.data ?? {}),
      result: options?.summarize ? options.summarize(result) : summarizeIpcResult(result)
    })
    return result
  } catch (error) {
    const ms = performance.now() - started
    previewLog.count(`ipc.${name}.failed`)
    previewLog.error(`ipc:${cat}`, `${name} 失败（${ms.toFixed(0)}ms）`, error, {
      ...(options?.data ?? {}),
      提示: '主进程返回了 rejected promise，主进程日志里同一时刻有对应的 ipc: 记录'
    })
    throw error
  }
}

/** IPC 返回值摘要：只留状态字段和规模，绝不把整个 project / base64 写进日志。 */
function summarizeIpcResult(result: unknown): unknown {
  if (result === null || result === undefined) return result
  if (typeof result === 'string') return result.length > 160 ? `<string len=${result.length}>` : result
  if (typeof result === 'number' || typeof result === 'boolean') return result
  if (Array.isArray(result)) return `<array len=${result.length}>`
  if (typeof result === 'object') {
    const record = result as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const key of ['ok', 'ready', 'canceled', 'count', 'message', 'path', 'outputPath', 'error']) {
      if (key in record) {
        const value = record[key]
        out[key] = typeof value === 'string' && value.length > 160 ? `<string len=${value.length}>` : value
      }
    }
    if (Array.isArray(record.assets)) out.assets = record.assets.length
    if (Array.isArray(record.errors)) out.errors = record.errors.length
    if (!Object.keys(out).length) return `<object keys=${Object.keys(record).length}>`
    return out
  }
  return `<${typeof result}>`
}

const throttleAt = new Map<string, number>()

/** 热路径打点：同一个 key 在 everyMs 内只写一条。 */
export function uiThrottled(
  key: string,
  everyMs: number,
  cat: string,
  msg: string,
  data?: Record<string, unknown>
): void {
  const now = performance.now()
  const last = throttleAt.get(key) ?? -Infinity
  if (now - last < everyMs) return
  throttleAt.set(key, now)
  previewLog.debug(`ui:${cat}`, msg, data)
}

const onceKeys = new Set<string>()

/** 只写一次的打点。给「能力探测失败」「退化到兜底实现」这类一次性事实用。 */
export function uiOnce(
  key: string,
  cat: string,
  level: 'info' | 'warn',
  msg: string,
  data?: Record<string, unknown>
): void {
  if (onceKeys.has(key)) return
  onceKeys.add(key)
  if (level === 'warn') previewLog.warn(`ui:${cat}`, msg, data)
  else previewLog.info(`ui:${cat}`, msg, data)
}

/**
 * 额外的诊断段落。
 *
 * 用「注册」而不是直接 import：诊断要报告的东西（撤销栈、工程文件状态）本身就
 * 依赖 uiLog 打日志，直接 import 回来就是循环依赖。反过来让它们自报家门更干净，
 * 以后新增模块也不用改这个文件。
 */
type DiagnosticsSection = () => string

/**
 * 按 id 存：注册方多是「挂载时注册、卸载时清理」的模块，
 * 用数组会在开发时的热重载 / 面板反复挂载后让诊断报告出现好几份重复段落。
 */
const extraSections = new Map<string, DiagnosticsSection>()

export function registerDiagnosticsSection(id: string, section: DiagnosticsSection): void {
  extraSections.set(id, section)
}

export function unregisterDiagnosticsSection(id: string): void {
  extraSections.delete(id)
}

function renderExtraSections(): string[] {
  return [...extraSections.values()].map((section) => {
    try {
      return section()
    } catch (error) {
      // 某一段算不出来不能把整份诊断带崩 —— 报障时能拿到多少就要多少
      return `==== 诊断段落失败 ====\n${describeError(error).detail}`
    }
  })
}

/** preload 桥接层的调用统计：哪些 IPC 通道被调过、哪些失败过。 */
function bridgeSection(): string {
  const lines: string[] = ['==== preload 桥接层 ====']
  try {
    const stats = window.desktop.getBridgeStats()
    const calls = Object.entries(stats.calls).sort((a, b) => b[1] - a[1])
    const failures = Object.entries(stats.failures).sort((a, b) => b[1] - a[1])
    lines.push(`通道数 ${calls.length}，失败通道数 ${failures.length}`)
    if (failures.length) {
      // 失败排在前面：这里出现的通道名能直接对上主进程日志里的 ipc: 记录
      lines.push('-- 失败 --')
      for (const [name, count] of failures) lines.push(`${name} 失败 ${count} 次`)
    }
    lines.push('-- 调用次数 --')
    if (!calls.length) lines.push('（无）')
    for (const [name, count] of calls.slice(0, 60)) lines.push(`${name} = ${count}`)
  } catch (error) {
    lines.push(`获取失败：${describeError(error).detail}（preload 可能没注入成功）`)
  }
  return lines.join('\n')
}

/**
 * 汇总一份「渲染进程 + preload + 主进程」的完整诊断文本。
 * 一键复制/报障走这一个入口，避免各处各拼一份、缺项不一致。
 *
 * header 用来插入调用方特有的上下文（比如 ErrorBoundary 的组件栈），
 * 放在最前面，因为看报障的人第一眼要看的是「哪里炸了」。
 */
export async function fullDiagnostics(logCount = 200, header?: string[]): Promise<string> {
  const parts: string[] = []
  if (header?.length) {
    parts.push(...header)
    parts.push('')
  }
  try {
    // 先让主进程把缓冲刷盘，否则最后几百毫秒（往往是崩溃现场）拿不到
    const path = await window.desktop.flushLog()
    parts.push(`日志文件：${path}`)
  } catch (error) {
    parts.push(`日志文件：获取失败（${describeError(error).detail}）`)
  }
  parts.push(`界面：${location.href}`)
  parts.push(`UA：${navigator.userAgent}`)
  parts.push('')
  parts.push(previewLog.dumpDiagnostics(logCount))
  parts.push('')
  for (const section of renderExtraSections()) {
    parts.push(section)
    parts.push('')
  }
  parts.push(bridgeSection())
  parts.push('')
  try {
    parts.push(await window.desktop.getMainDiagnostics())
  } catch (error) {
    parts.push(`==== 主进程诊断 ====\n获取失败：${describeError(error).detail}`)
  }
  return parts.join('\n')
}

/** 把诊断文本复制到剪贴板；剪贴板不可用时退回控制台，保证内容不丢。 */
export async function copyDiagnostics(logCount = 200, header?: string[]): Promise<boolean> {
  let text: string
  try {
    text = await fullDiagnostics(logCount, header)
  } catch (error) {
    // 诊断本身失败绝不能什么都拿不到，至少把渲染进程这半边导出来
    previewLog.error('diag', '汇总完整诊断失败，退回仅渲染进程部分', error)
    text = [...(header ?? []), '', previewLog.dumpDiagnostics(logCount)].join('\n')
  }
  /**
   * 诊断报告是要发给别人看的：渲染进程那半边（内存里的日志环、各分区摘要）没经过主进程落盘时的脱敏，
   * 这里整份再过一遍（主进程那半边已经脱敏过，再过一遍是幂等的）。
   */
  text = redactLogText(text)
  try {
    await navigator.clipboard.writeText(text)
    previewLog.info('diag', '诊断已复制到剪贴板', { chars: text.length })
    return true
  } catch (error) {
    previewLog.warn('diag', '剪贴板不可用，诊断内容已打到控制台', {
      detail: describeError(error).detail
    })
    console.info(text)
    return false
  }
}
