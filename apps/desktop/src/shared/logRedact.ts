/**
 * 日志脱敏：所有写进日志文件 / 诊断报告的文本，落盘前统一过一遍这里。
 *
 * 为什么要在「出口」统一做，而不是靠各个调用点自觉：
 * - 主进程 mainLog、preload 的 preloadLog、渲染进程的 previewLog 三条路最后都进同一个文件，
 *   原来只有 IPC 参数摘要（ipcLog）和子进程命令行（runLog）各自打码，`data` 里带出来的东西原样落盘；
 * - 报障时用户会把日志 / 诊断报告整份发出来，一条漏网的 API Key 或令牌就是实打实的损失。
 *
 * 覆盖的形状（都是「看得出是什么，但拿不到原文」）：
 * - `Authorization: Bearer xxx` / `Basic xxx`
 * - 各家平台的令牌前缀：sk- / hf_ / ghp_ / AKIA / LTAI / AIza …
 * - JSON / 键值对里名字像密钥的字段：apiKey、secret、password、token、cookie、resourceKey …
 * - URL 查询参数：key / token / sign / signature / X-Amz-Credential …
 *
 * 纯函数、不依赖 Node：主进程（fileLog 落盘前）和渲染进程（复制诊断报告前）共用。
 */

const REDACTED = '<redacted>'

/** 便宜的预检：一行里一个可疑字眼都没有就整行跳过（绝大多数日志行走这条路） */
const QUICK =
  /bearer|basic\s|sk-|hf_|gh[pousr]_|xox[baprs]-|AKIA|LTAI|AIza|key|token|secret|passw|auth|cookie|sign|sig=|credential|[0-9A-Z]{5}-[0-9A-Z]{5}|[0-9A-Z]{20}/i

/** Authorization 头的值 */
const AUTH_SCHEME = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi

/** 平台令牌：前缀留着（看得出是哪家的），后面全抹掉 */
const VENDOR_TOKEN =
  /\b(sk-(?:proj-|ant-|or-v1-)?|hf_|gh[pousr]_|xox[baprs]-|AIza)[A-Za-z0-9_-]{12,}|\b(AKIA|ASIA)[0-9A-Z]{16}\b|\b(LTAI)[0-9A-Za-z]{12,30}\b/g

/**
 * 名字像密钥的字段：`"apiKey":"xxx"`、`apiKey=xxx`、`--api-key=xxx`、`password: xxx`。
 *
 * 字段名允许任意前缀（`doubaoApiKey`、`adminSecret`），但必须**以这些词结尾**：
 * `keyword`、`secretary`、`tokens`、`maxTokens` 这类不会被误伤。
 */
const SECRET_FIELD =
  /("?)([A-Za-z0-9_.-]*?(?:api[-_]?key|apikey|access[-_]?key(?:[-_]?(?:id|secret))?|secret(?:[-_]?key)?|client[-_]?secret|password|passwd|access[-_]?token|refresh[-_]?token|id[-_]?token|auth[-_]?token|session[-_]?token|token|authorization|cookie|private[-_]?key|resource[-_]?key|license[-_]?key|admin[-_]?secret|卡密))\1(\s*[:=]\s*)("(?:[^"\\]|\\.)*"|'[^']*'|[^\s,&;{}[\])"']+)/gi

/**
 * URL 查询参数。
 * 长词（token / secret / signature…）允许任意前缀（`pageToken`、`X-Amz-Signature`）；
 * 短词（key / sign / code…）必须是整个名字或前面带分隔符（`api_key`、`x-sign`），免得 `monkey=` 这种被误伤。
 */
const SECRET_QUERY =
  /([?&](?:[A-Za-z0-9_.-]*?(?:token|secret|signature|credential|password|api[-_]?key|access[-_]?key(?:[-_]?id)?)|(?:[A-Za-z0-9_.-]*?[-_.])?(?:key|sign|sig|code|auth))=)[^&\s"'#]+/gi

/** 字段值打码：原来带引号的保留引号（JSON 还是合法的 JSON） */
function redactValue(value: string): string {
  if (value.startsWith('"')) return `"${REDACTED}"`
  if (value.startsWith("'")) return `'${REDACTED}'`
  // 已经打过码的（ipcLog 的 `<redacted len=N>`、布尔、空值）不动
  if (value.startsWith('<') || value === 'true' || value === 'false' || value === 'null' || value === 'undefined') return value
  return REDACTED
}

/**
 * 把一段日志文本里的密钥形状全部打码。没有可疑字眼时原样返回（同一个字符串引用，零分配）。
 */
export function redactLogText(text: string): string {
  if (!text || !QUICK.test(text)) return text
  let out = text
  out = out.replace(AUTH_SCHEME, (_m, scheme: string) => `${scheme} ${REDACTED}`)
  out = out.replace(VENDOR_TOKEN, (_m, a?: string, b?: string, c?: string) => `${a ?? b ?? c ?? ''}${REDACTED}`)
  out = out.replace(SECRET_FIELD, (_m, quote: string, name: string, sep: string, value: string) => `${quote}${name}${quote}${sep}${redactValue(value)}`)
  out = out.replace(SECRET_QUERY, (_m, head: string) => `${head}${REDACTED}`)
  // 用户可能把其他软件的密钥粘贴到对话里。只做保守的模式脱敏，不连接任何验证服务。
  return out.replace(/\b(?:[A-Z0-9]{1,6}-)?(?:[A-Z0-9]{5}-){3}[A-Z0-9]{5}\b|\b[A-HJKMNP-TV-Z0-9]{20,26}\b/g, REDACTED)
}

/** 单行日志的长度上限：再长的 data 也只留头部（base64 / 整份工程误入日志时不至于一行几 MB） */
export const MAX_LOG_LINE_CHARS = 64 * 1024

/** 截断超长行（保留结尾的换行） */
export function clampLogLine(line: string, max = MAX_LOG_LINE_CHARS): string {
  if (line.length <= max) return line
  const newline = line.endsWith('\n') ? '\n' : ''
  return `${line.slice(0, max)} …<截断，原长 ${line.length} 字符>${newline}`
}
