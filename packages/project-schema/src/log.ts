/**
 * 底层包的日志出口。
 *
 * project-schema / composition-graph / export-ffmpeg 都是 preview-engine 的**上游**，
 * 不能反过来 import previewLog（会形成循环依赖）。而且这几个包同时跑在主进程
 * （导出、打开工程）和渲染进程（时间线编辑），两边的日志设施还不一样。
 *
 * 所以这里只定义一个「日志插座」：包内部只管往里写，由两个进程各自在启动时
 * 接上自己的实现（渲染进程接 previewLog，主进程接 mainLog）。没接的时候是空操作，
 * 不影响这些包被单独使用。
 */

export type SchemaLogLevel = 'debug' | 'info' | 'warn' | 'error'

export type SchemaLogSink = (
  level: SchemaLogLevel,
  cat: string,
  msg: string,
  data?: Record<string, unknown>
) => void

let sink: SchemaLogSink | null = null
let muted = 0

/** 由宿主进程在启动时调用一次。传 null 可以摘掉。 */
export function setSchemaLogSink(next: SchemaLogSink | null): void {
  sink = next
}

/**
 * 同步跑一段不写日志的处理（保存前的「打开得了吗」自检：同一套解析每次保存都走一遍，
 * 它的「开始解析工程 / 解析完成」不该混进日志里，让人以为用户打开了工程）。
 */
export function withSchemaLogMuted<T>(run: () => T): T {
  muted += 1
  try {
    return run()
  } finally {
    muted -= 1
  }
}

export function schemaLog(
  level: SchemaLogLevel,
  cat: string,
  msg: string,
  data?: Record<string, unknown>
): void {
  if (!sink || muted > 0) return
  try {
    sink(level, cat, msg, data)
  } catch {
    // 日志本身出错绝不能影响数据处理
  }
}

const onceKeys = new Set<string>()

/**
 * 同一个 key 只记一次。
 * 这几个包里的很多判断在逐帧/逐片段循环里跑，全量记会把日志冲爆。
 */
export function schemaWarnOnce(
  key: string,
  cat: string,
  msg: string,
  data?: Record<string, unknown>
): void {
  if (onceKeys.has(key)) return
  onceKeys.add(key)
  schemaLog('warn', cat, msg, data)
}

/** 测试或换工程时重置一次性标记。 */
export function resetSchemaLogOnce(): void {
  onceKeys.clear()
}
