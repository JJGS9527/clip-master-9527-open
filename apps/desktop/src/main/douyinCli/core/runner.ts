/**
 * 调官方 douyin-open-cli 的那一层（不依赖 electron，能在纯 Node 里配假 CLI 测，见 tmp-audit/douyin-open-cli/test）。
 *
 * - spawn(可执行文件, 参数数组)，不经过 shell：标题、路径里有空格、引号、# 都不用转义；
 * - 只认白名单里的子命令（发布、查作品、评论、搜索、账号）；永远不加 --debug-unsafe；
 * - 复杂参数写成无 BOM 的 UTF-8 临时 JSON，用 `--data @文件` 传，用完就删；
 * - **一次只跑一条**：CLI 在业务命令前会自动续期 token，两条命令同时续期可能把对方的新 token 顶掉；
 *   官方 Skill 也要求「一个任务固定一份安装、串行调用」。上传大视频时别的查询会排队（界面上显示在等什么）；
 * - stdout 是一个 JSON：{ ok, data, error: { code, message, retryable, details }, meta }；升级提示走 stderr，不当成失败。
 */
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DouyinCliError, DouyinCliResult } from '../../../shared/douyinCli'
import { safeJsonParse } from './extract'

export type CliExe = {
  /** 可执行文件 */
  cmd: string
  /** 放在业务参数前面的参数（测试时假 CLI 是 node 脚本：[脚本路径]） */
  prefix: string[]
  /** 额外的环境变量 */
  env?: Record<string, string>
}

export type CliRunOptions = {
  /** 默认 90 秒；上传视频要给足（40 分钟） */
  timeoutMs?: number
  signal?: AbortSignal
  /** 写成临时 JSON 用 --data @文件 传（和快捷参数互斥） */
  data?: Record<string, unknown>
  /**
   * 已经拼好的 JSON 原文（要带 19 位整数 ID 时用：JS 的数字放不下，JSON.stringify 会改掉末几位）。
   * 调用方负责拼对；这里只检查它是一个对象。和 data 二选一。
   */
  dataText?: string
  /** 界面上显示「正在做什么」 */
  label?: string
}

export type CliLog = (level: 'info' | 'warn' | 'error', message: string, extra?: Record<string, unknown>) => void

export type CliRunner = {
  run: <T = unknown>(args: string[], options?: CliRunOptions) => Promise<DouyinCliResult<T>>
  /** 正在跑的那一条（排队的不算） */
  current: () => { label: string; since: number } | null
  /** 排队等着的条数 */
  waiting: () => number
}

/** 允许的命令（前两段）。写操作另外标出来：必须带 --yes，取消 / 超时算「结果不确定」 */
const ALLOWED: ReadonlyMap<string, { write: boolean }> = new Map([
  ['auth status', { write: false }],
  ['auth login', { write: false }],
  ['auth logout', { write: false }],
  ['video list', { write: false }],
  ['video get', { write: false }],
  ['video text', { write: false }],
  ['video upload', { write: true }],
  ['video upload-image', { write: true }],
  ['video publish', { write: true }],
  ['comment list', { write: false }],
  ['comment reply-list', { write: false }],
  ['comment create', { write: true }],
  ['comment reply', { write: true }],
  ['search all', { write: false }],
  ['search video', { write: false }],
  ['search image-text', { write: false }],
  ['search users', { write: false }],
  ['user profile', { write: false }]
])

const FORBIDDEN_FLAGS = new Set(['--debug-unsafe', '--debug', '--key-dir'])

export function commandKey(args: readonly string[]): string {
  return args.slice(0, 2).join(' ')
}

export function isWriteCommand(args: readonly string[]): boolean {
  return ALLOWED.get(commandKey(args))?.write === true
}

const fail = (code: string, message: string, extra: Partial<DouyinCliError> = {}): DouyinCliResult<never> => ({ ok: false, error: { code, message, ...extra } })

/** 从 CLI 的输出里取 JSON：整段就是 JSON 最好；不是的话取最后一行以 { 开头的 */
export function parseCliStdout(stdout: string): Record<string, unknown> | null {
  const text = stdout.replace(/^\uFEFF/, '').trim()
  if (!text) return null
  try {
    const value = safeJsonParse(text)
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  } catch {
    // 往下按行找
  }
  const lines = text.split(/\r?\n/)
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i].trim()
    if (!line.startsWith('{')) continue
    try {
      const value = safeJsonParse(line)
      if (value && typeof value === 'object') return value as Record<string, unknown>
    } catch {
      // 继续往上找
    }
  }
  return null
}

const LOG_ID_KEYS = ['log_id', 'logid', 'LogID', 'LogId', 'logId', 'x_tt_logid']

/** 在返回里深找 LogID（排查时给抖音开放平台客服看的） */
export function findLogId(value: unknown, depth = 0): string | undefined {
  if (!value || typeof value !== 'object' || depth > 6) return undefined
  const obj = value as Record<string, unknown>
  for (const key of LOG_ID_KEYS) {
    const v = obj[key]
    if (typeof v === 'string' && v.trim()) return v.trim().slice(0, 80)
  }
  for (const v of Object.values(obj)) {
    const hit = findLogId(v, depth + 1)
    if (hit) return hit
  }
  return undefined
}

/** CLI 的 JSON → 统一结果 */
export function normalizeCliJson<T>(json: Record<string, unknown>): DouyinCliResult<T> {
  const logId = findLogId(json)
  if (json.ok === true) return { ok: true, data: (json.data ?? {}) as T, ...(logId ? { logId } : {}) }
  const err = (json.error && typeof json.error === 'object' ? json.error : {}) as Record<string, unknown>
  const error: DouyinCliError = {
    code: typeof err.code === 'string' && err.code ? err.code : 'COMMAND_FAILED',
    message: typeof err.message === 'string' && err.message ? err.message.slice(0, 2000) : '官方组件返回失败（没有说明原因）',
    ...(typeof err.retryable === 'boolean' ? { retryable: err.retryable } : {}),
    ...(err.details !== undefined ? { details: err.details } : {})
  }
  return { ok: false, error, ...(json.data !== undefined ? { data: json.data } : {}), ...(logId ? { logId } : {}) }
}

export function createCliRunner(deps: { exe: () => CliExe | null; tmpDir: () => string; log?: CliLog }): CliRunner {
  const log: CliLog = deps.log ?? (() => undefined)
  let chain: Promise<unknown> = Promise.resolve()
  let running: { label: string; since: number } | null = null
  let queued = 0

  const once = async <T>(args: string[], options: CliRunOptions): Promise<DouyinCliResult<T>> => {
    const key = commandKey(args)
    const rule = ALLOWED.get(key)
    if (!rule) return fail('KB_NOT_ALLOWED', `不允许的命令：${key}`)
    if (args.some((a) => FORBIDDEN_FLAGS.has(a))) return fail('KB_NOT_ALLOWED', '不允许带调试参数')
    if (rule.write && !args.includes('--yes') && !args.includes('--dry-run')) return fail('KB_NOT_CONFIRMED', '写操作没带 --yes（用户确认之后才能加）')
    if (options.signal?.aborted) return fail('KB_CANCELED', '已取消，没有发出请求')
    const exe = deps.exe()
    if (!exe) return fail('KB_NOT_INSTALLED', '还没装抖音官方组件（douyin-open-cli）')
    let dataFile = ''
    const fullArgs = [...exe.prefix, ...args]
    // 工作目录必须存在：不存在时 spawn 报的是 ENOENT（看起来像「找不到组件」）
    const dir = deps.tmpDir()
    mkdirSync(dir, { recursive: true })
    if (options.data || options.dataText) {
      const body = options.dataText ?? JSON.stringify(options.data)
      if (!/^\s*\{[\s\S]*\}\s*$/.test(body)) return fail('KB_BAD_REQUEST', '请求参数不是一个 JSON 对象')
      dataFile = join(dir, `req-${randomUUID()}.json`)
      // 无 BOM 的 UTF-8（官方要求；PowerShell 5.1 的 UTF8 带 BOM 会被拒）
      writeFileSync(dataFile, body, { encoding: 'utf8' })
      fullArgs.push('--data', `@${dataFile}`)
    }
    const timeoutMs = Math.max(5000, options.timeoutMs ?? 90_000)
    const started = Date.now()
    try {
      return await new Promise<DouyinCliResult<T>>((resolve) => {
        let stdout = ''
        let stderr = ''
        let settled = false
        let spawnedAt = 0
        const child = spawn(exe.cmd, fullArgs, {
          windowsHide: true,
          env: { ...process.env, ...(exe.env ?? {}) },
          cwd: dir
        })
        const finish = (result: DouyinCliResult<T>): void => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          options.signal?.removeEventListener('abort', onAbort)
          resolve(result)
        }
        const kill = (): void => {
          try {
            child.kill()
          } catch {
            // 已经退出了
          }
        }
        const timer = setTimeout(() => {
          kill()
          log('warn', '官方组件超时，已结束', { 命令: key, 秒: Math.round(timeoutMs / 1000) })
          finish(
            fail(rule.write ? 'KB_TIMEOUT' : 'KB_TIMEOUT_READ', `官方组件 ${Math.round(timeoutMs / 1000)} 秒没返回（${key}）`, {
              retryable: !rule.write,
              details: { stage: 'timeout', elapsed_ms: Date.now() - started }
            })
          )
        }, timeoutMs)
        const onAbort = (): void => {
          kill()
          // 写命令已经在跑了：请求可能已经发出去，算「结果不确定」
          finish(rule.write && spawnedAt ? fail('KB_CANCELED_IN_FLIGHT', '已取消，但请求可能已经发出（结果不确定，先核对再决定要不要重做）') : fail('KB_CANCELED', '已取消'))
        }
        options.signal?.addEventListener('abort', onAbort, { once: true })
        child.on('spawn', () => {
          spawnedAt = Date.now()
        })
        child.stdout?.setEncoding('utf8')
        child.stderr?.setEncoding('utf8')
        child.stdout?.on('data', (chunk: string) => {
          if (stdout.length < 30_000_000) stdout += chunk
        })
        child.stderr?.on('data', (chunk: string) => {
          stderr = (stderr + chunk).slice(-8000)
        })
        child.on('error', (error) => {
          finish(fail('KB_SPAWN_FAILED', `启动不了官方组件：${error.message}`))
        })
        child.on('close', (code) => {
          const json = parseCliStdout(stdout)
          if (!json) {
            const tail = stderr.trim().split(/\r?\n/).slice(-3).join(' ').slice(0, 500)
            finish(fail('KB_BAD_OUTPUT', `官方组件没有返回结果（退出码 ${code ?? '?'}）${tail ? `：${tail}` : ''}`, { details: { exit_code: code } }))
            return
          }
          const result = normalizeCliJson<T>(json)
          log(result.ok ? 'info' : 'warn', result.ok ? '官方组件完成' : '官方组件返回失败', {
            命令: key,
            毫秒: Date.now() - started,
            ...(result.ok ? {} : { 错误码: result.error.code, 说明: result.error.message.slice(0, 200) }),
            ...(result.logId ? { LogID: result.logId } : {})
          })
          finish(result)
        })
      })
    } finally {
      if (dataFile) rmSync(dataFile, { force: true })
    }
  }

  return {
    run: <T = unknown>(args: string[], options: CliRunOptions = {}): Promise<DouyinCliResult<T>> => {
      queued += 1
      const job = chain.then(async () => {
        queued -= 1
        running = { label: options.label ?? commandKey(args), since: Date.now() }
        try {
          return await once<T>(args, options)
        } finally {
          running = null
        }
      })
      chain = job.catch(() => undefined)
      return job
    },
    current: () => running,
    waiting: () => queued
  }
}
