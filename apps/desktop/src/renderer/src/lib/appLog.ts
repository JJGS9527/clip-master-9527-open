import { previewLog } from '@kb/preview-engine'
import { setSchemaLogSink } from '@kb/project-schema'

let hooked = false

/**
 * 渲染进程日志行里的来源标记：同一个日志文件里主进程是 `main`、preload 是 `preload`，
 * 渲染进程原来什么都不带（只有序号），多开窗口 / 自检台开着离屏窗口时分不清是谁写的。
 */
const SOURCE = `render${typeof location !== 'undefined' && location.hash ? `:${location.hash.slice(1, 24)}` : ''}`

/**
 * data 序列化不能抛：循环引用、BigInt、Error、二进制、DOM 节点都可能被随手塞进 data。
 * 原来是裸的 JSON.stringify —— 一抛就从 previewLog 的监听里冒回调用打点的业务代码，
 * 打一条日志反而把功能打断了。
 */
function safeJson(data: unknown): string {
  const seen = new WeakSet<object>()
  try {
    return JSON.stringify(data, (_key, value: unknown) => {
      if (typeof value === 'bigint') return `${value}n`
      if (value instanceof Error) return `${value.name}: ${value.message}`
      if (typeof value === 'function') return '<function>'
      if (value instanceof Map) return `<Map size=${value.size}>`
      if (value instanceof Set) return `<Set size=${value.size}>`
      if (ArrayBuffer.isView(value)) return `<${value.constructor?.name ?? 'TypedArray'} bytes=${value.byteLength}>`
      if (value instanceof ArrayBuffer) return `<ArrayBuffer bytes=${value.byteLength}>`
      if (typeof Node !== 'undefined' && value instanceof Node) return `<${value.nodeName}>`
      if (value && typeof value === 'object') {
        if (seen.has(value)) return '<circular>'
        seen.add(value)
      }
      return value
    })
  } catch {
    return '{不可序列化}'
  }
}

export function hookPreviewFileLog(): void {
  if (hooked) return
  hooked = true
  previewLog.onLine((entry) => {
    const extra = entry.data ? ` ${safeJson(entry.data)}` : ''
    try {
      // 来源和序号拼成一个词（`render#123`）：行格式仍是「时间 来源 [级别] 分类 消息」，tmp-audit/log-scan 的解析不用改
      window.desktop.appendLog(`${new Date().toISOString()} ${SOURCE}#${entry.seq} [${entry.level}] ${entry.cat} ${entry.msg}${extra}`)
    } catch {
      // preload 桥不在（离屏自检页 / 桥注入失败）：日志仍在 previewLog 的内存环里，诊断报告照样能导出
    }
  })
  // project-schema / composition-graph / export-ffmpeg 是 preview-engine 的上游，
  // 不能直接 import previewLog（会成环），只能在这里把它们的日志插座接上。
  // 不接的话这三个包里的所有打点都是空操作。
  setSchemaLogSink((level, cat, msg, data) => {
    previewLog.log(cat, level, msg, data)
  })
  previewLog.log('boot', 'info', 'preview-log-hooked', { enabled: previewLog.enabled, schemaSink: true, source: SOURCE })
}
