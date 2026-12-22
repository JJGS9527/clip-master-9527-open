import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import { basename } from 'node:path'
import {
  mainCount,
  mainError,
  mainLog,
  registerDiagnosticsSection,
  type MainLogLevel
} from './fileLog'

/**
 * 子进程与 HTTP 的统一打点。
 *
 * 为什么要这一层：项目里所有重活（ffmpeg 转码、whisper 转写、sd-cli 出图、audio.cpp 合成）
 * 都是 spawn 出去的原生程序，而原来的写法几乎都是
 *   `child.on('error', () => resolve([]))` / `resolve({ ok: false, ... })`
 * —— 退出码、命令行、stderr 全部被吞掉。用户看到的只有「失败了」，日志里一个字都没有。
 * 这里把每次子进程调用的完整现场（命令行、pid、退出码、信号、耗时、stderr 尾部）都记下来，
 * 并保留最近若干次的记录进诊断报告。
 */

/** 命令行里可能出现的密钥形状：--api-key xxx / token=xxx。日志不留原文。 */
const SECRET_ARG = /^(--?(?:api[-_]?key|token|secret|password|auth)|.*key=)/i

function redactArg(arg: string, previous: string | undefined): string {
  if (previous && SECRET_ARG.test(previous)) return `<redacted len=${arg.length}>`
  if (/^(sk-|hf_|ghp_)/i.test(arg)) return `<redacted len=${arg.length}>`
  // 超长参数（内嵌 prompt、base64）只留长度，否则一条日志能有几十 KB
  if (arg.length > 220) return `${arg.slice(0, 200)}…<+${arg.length - 200}>`
  return arg
}

/** 把参数数组整理成可读、可搜、不泄密的一行。 */
export function redactCommandArgs(args: readonly string[]): string[] {
  return args.map((arg, index) => redactArg(arg, args[index - 1]))
}

/** URL 里的 key/token 查询参数要抹掉（gemini 就是把 key 放 query 上的）。 */
export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url)
    for (const name of [...parsed.searchParams.keys()]) {
      if (/key|token|secret|sign|signature|password/i.test(name)) {
        parsed.searchParams.set(name, '<redacted>')
      }
    }
    return parsed.toString()
  } catch {
    return url.replace(/([?&](?:key|token|secret)=)[^&]+/gi, '$1<redacted>')
  }
}

export type ProcRunRecord = {
  cat: string
  command: string
  argsPreview: string
  pid: number | undefined
  code: number | null
  signal: string | null
  ms: number
  stdoutBytes: number
  stderrBytes: number
  timedOut: boolean
  spawnError: string
  at: number
}

/** 最近的子进程调用记录。诊断报告里直接能看到「上一次 ffmpeg 是怎么挂的」。 */
const procHistory: ProcRunRecord[] = []
const MAX_PROC_HISTORY = 40

function pushHistory(record: ProcRunRecord): void {
  procHistory.push(record)
  if (procHistory.length > MAX_PROC_HISTORY) procHistory.splice(0, procHistory.length - MAX_PROC_HISTORY)
}

export type RunLoggedOptions = {
  /** 工作目录、环境变量等直接透传给 spawn。 */
  spawn?: SpawnOptions
  /** 超时毫秒；到时 kill 并在日志里标 timedOut。0/省略表示不设超时。 */
  timeoutMs?: number
  /** 超过这个耗时就记一条 warn。默认 10s。 */
  slowMs?: number
  /** stdout 是否需要保留内容（大输出如 PCM 流传 false，只统计字节数）。默认 true。 */
  captureStdout?: boolean
  /** 每次拿到 stdout 数据块时回调（用于流式处理，不影响日志）。 */
  onStdout?: (chunk: Buffer) => void
  /** 每次拿到 stderr 数据块时回调（ffmpeg 进度就走这里）。 */
  onStderr?: (text: string) => void
  /**
   * 子进程创建成功后回调一次，交出句柄。
   *
   * 用途是**取消**：出图这类长任务要能中途停掉，而 runLogged 返回的是 Promise，
   * 拿不到句柄就没法 kill。调用方自己存着这个 child，用户点取消时 kill 即可 ——
   * 进程退出后 runLogged 照常 resolve（signal 字段能看出是被杀的），
   * 所以调用方不需要额外的清理路径。
   */
  onChild?: (child: ChildProcess) => void
  /**
   * 调用方主动取消的判断（kill 之前先把标记置上）。
   *
   * 返回 true 时进程失败只记 info：用户点「停止」不是故障，
   * 别让诊断报告里多一条假的「子进程失败」把真问题埋掉。
   */
  cancelled?: () => boolean
  /** 附加进日志的上下文（模型 id、素材路径…）。 */
  data?: Record<string, unknown>
  /** 非 0 退出码是否算错误。ffmpeg -version 这类探测传 false，只记 debug。 */
  failOnNonZero?: boolean
}

export type RunLoggedResult = {
  ok: boolean
  code: number | null
  signal: string | null
  stdout: string
  stderr: string
  stdoutBytes: number
  stderrBytes: number
  ms: number
  pid: number | undefined
  timedOut: boolean
  /** spawn 本身失败（exe 不存在、权限不足）时的原因；成功为空串。 */
  spawnError: string
}

/** stderr 里最有价值的是最后几行（真正的报错），前面通常是 banner。 */
function tail(text: string, lines = 6, maxChars = 900): string {
  const trimmed = text.replace(/\r/g, '').trimEnd()
  if (!trimmed) return ''
  const picked = trimmed.split('\n').slice(-lines).join(' | ')
  return picked.length > maxChars ? `…${picked.slice(-maxChars)}` : picked
}

/**
 * 结束一个子进程，连同它起的子孙进程。
 *
 * Windows 上 `child.kill()` 只结束这一个进程。yt-dlp 下一段视频时自己又起了 ffmpeg（PyInstaller 打包的 exe 本身也是两层进程），
 * 子孙进程继承了 stdout / stderr 管道：只杀父进程的话子孙照样跑、管道一直开着，'close' 就一直不来。
 * 2026-10-13 罗斯福那条片子：yt-dlp 超时被「强制结束」之后，这一步又等了 12 分钟（直到用户关软件），整个 AI 剪辑卡死在下载上；
 * 同一次运行里另一条超时的也多等了 142 秒。
 *
 * 所以 Windows 上用 `taskkill /T /F` 结束整棵进程树（必须在父进程还活着时发：父进程先死了就找不到它的子孙）；
 * taskkill 起不来或失败时退回 `child.kill()`。其它平台照旧 `child.kill()`。
 */
export function killTree(child: ChildProcess): void {
  const plain = (): void => {
    try {
      child.kill()
    } catch {
      // 已经退了
    }
  }
  if (process.platform !== 'win32' || !child.pid) {
    plain()
    return
  }
  try {
    const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    killer.on('error', plain)
    killer.on('exit', (code) => {
      if (code !== 0) plain()
    })
  } catch {
    plain()
  }
}

/** 超时强制结束之后最多再等多久：taskkill 也没杀掉（权限、进程卡在内核里）就不等了，别让调用方陪着卡死 */
const KILL_WATCH_MS = 10_000
/**
 * 进程已经退出、但 'close' 还没来时等多久（管道被它起的子孙进程占着）。
 * 正常退出时剩下的输出几毫秒就读完了，10 秒是给忙碌的主进程留的余量；被强制结束的只等 2 秒。
 */
const EXIT_GRACE_MS = 10_000
const EXIT_GRACE_KILLED_MS = 2_000

/**
 * spawn 一个子进程，全程打点后返回结果。**不抛异常** —— 失败信息在返回值里，
 * 这样调用方原有的「失败就降级」逻辑不用改结构，但日志里一定有现场。
 *
 * **一定会返回**：超时结束整棵进程树（killTree）；进程退了但管道被子孙占着时，等一小会儿就自己收尾，不再等 'close'。
 */
export function runLogged(
  cat: string,
  command: string,
  args: readonly string[],
  options: RunLoggedOptions = {}
): Promise<RunLoggedResult> {
  const started = Date.now()
  const argsPreview = redactCommandArgs(args).join(' ')
  const captureStdout = options.captureStdout !== false
  const failOnNonZero = options.failOnNonZero !== false

  mainCount(`proc.${cat}.spawn`)
  mainLog(`proc:${cat}`, 'debug', '启动子进程', {
    exe: basename(command),
    command,
    args: argsPreview.length > 1200 ? `${argsPreview.slice(0, 1200)}…` : argsPreview,
    argc: args.length,
    cwd: options.spawn?.cwd ? String(options.spawn.cwd) : undefined,
    timeoutMs: options.timeoutMs,
    ...(options.data ?? {})
  })

  return new Promise<RunLoggedResult>((resolve) => {
    let child: ReturnType<typeof spawn>
    try {
      child = spawn(command, [...args], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        ...(options.spawn ?? {})
      })
    } catch (error) {
      // spawn 同步抛（命令为空、参数非法）也要留痕
      const ms = Date.now() - started
      const spawnError = error instanceof Error ? error.message : String(error)
      mainCount(`proc.${cat}.spawnError`)
      mainError(`proc:${cat}`, 'spawn 同步失败', error, { command, args: argsPreview })
      pushHistory({
        cat,
        command,
        argsPreview,
        pid: undefined,
        code: null,
        signal: null,
        ms,
        stdoutBytes: 0,
        stderrBytes: 0,
        timedOut: false,
        spawnError,
        at: started
      })
      resolve({
        ok: false,
        code: null,
        signal: null,
        stdout: '',
        stderr: '',
        stdoutBytes: 0,
        stderrBytes: 0,
        ms,
        pid: undefined,
        timedOut: false,
        spawnError
      })
      return
    }

    const stdoutChunks: Buffer[] = []
    let stdoutBytes = 0
    let stderr = ''
    let stderrBytes = 0
    let timedOut = false
    let spawnError = ''
    let settled = false

    mainLog(`proc:${cat}`, 'debug', '子进程已创建', { pid: child.pid, exe: basename(command) })
    // 交出句柄给调用方（取消用）。回调自己抛异常不能影响子进程的正常收尾
    try {
      options.onChild?.(child)
    } catch (error) {
      mainError(`proc:${cat}`, 'onChild 回调出错（已忽略，不影响子进程）', error, { pid: child.pid })
    }

    child.stdout?.on('data', (chunk: Buffer) => {
      stdoutBytes += chunk.length
      if (captureStdout) stdoutChunks.push(chunk)
      options.onStdout?.(chunk)
    })
    child.stdout?.on('error', (error) => {
      mainError(`proc:${cat}`, 'stdout 流出错', error, { pid: child.pid })
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      const text = String(chunk)
      stderrBytes += chunk.length
      // stderr 只保留尾部：ffmpeg 一次转码能刷出几 MB 进度行
      stderr = `${stderr}${text}`.slice(-8000)
      options.onStderr?.(text)
    })
    child.stderr?.on('error', (error) => {
      mainError(`proc:${cat}`, 'stderr 流出错', error, { pid: child.pid })
    })

    let killWatch: ReturnType<typeof setTimeout> | null = null
    let exitGrace: ReturnType<typeof setTimeout> | null = null
    /** 收到过 'exit'：进程本身已经没了（pid 可能已被系统分给别的进程，不能再拿它去 taskkill） */
    let exited = false
    /** 进程已经退出（或已被强制结束）、'close' 却迟迟不来：自己关掉这一头的管道收尾，不再等子孙进程 */
    const finishWithoutClose = (code: number | null, signal: string | null, why: string): void => {
      if (settled) return
      mainCount(`proc.${cat}.noClose`)
      mainLog(`proc:${cat}`, 'warn', why, { pid: child.pid, exe: basename(command), timedOut })
      child.stdout?.destroy()
      child.stderr?.destroy()
      finish(code, signal)
    }

    const timer =
      options.timeoutMs && options.timeoutMs > 0
        ? setTimeout(() => {
          timedOut = true
          mainCount(`proc.${cat}.timeout`)
          mainError(`proc:${cat}`, `子进程超时 ${options.timeoutMs}ms，强制结束（连同它起的子进程）`, undefined, {
            pid: child.pid,
            command,
            args: argsPreview,
            stderrTail: tail(stderr)
          })
          // 进程自己已经退了、只是管道还被子孙占着：没有能杀的了（pid 也可能已被复用），直接收尾
          if (exited) {
            finishWithoutClose(null, null, '超时时进程已经退出，输出管道还被它起的子进程占着，不再等')
            return
          }
          killTree(child)
          killWatch = setTimeout(() => finishWithoutClose(null, 'SIGKILL', `强制结束后 ${KILL_WATCH_MS / 1000} 秒还没退出，不再等它`), KILL_WATCH_MS)
        }, options.timeoutMs)
        : null

    const finish = (code: number | null, signal: string | null): void => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      if (killWatch) clearTimeout(killWatch)
      if (exitGrace) clearTimeout(exitGrace)
      const ms = Date.now() - started
      const stdout = captureStdout ? Buffer.concat(stdoutChunks).toString('utf8') : ''
      const ok = !spawnError && !timedOut && (code === 0 || !failOnNonZero)
      const detail = {
        pid: child.pid,
        exe: basename(command),
        code,
        signal,
        ms,
        stdoutBytes,
        stderrBytes,
        timedOut,
        ...(options.data ?? {})
      }
      if (ok) {
        mainCount(`proc.${cat}.ok`)
        mainLog(`proc:${cat}`, 'debug', '子进程结束', detail)
      } else if (options.cancelled?.() === true) {
        mainCount(`proc.${cat}.cancelled`)
        mainLog(`proc:${cat}`, 'info', '子进程已被调用方取消', detail)
      } else {
        mainCount(`proc.${cat}.failed`)
        mainError(`proc:${cat}`, `子进程失败（退出码 ${code}${signal ? ` 信号 ${signal}` : ''}）`, undefined, {
          ...detail,
          command,
          args: argsPreview,
          // 真正的报错几乎总在 stderr 尾部
          stderrTail: tail(stderr, 8),
          stdoutTail: captureStdout ? tail(stdout, 3) : '<未捕获>'
        })
      }
      const slowMs = options.slowMs ?? 10_000
      if (ok && ms > slowMs) {
        mainLog(`proc:${cat}`, 'warn', `子进程慢 ${ms}ms（阈值 ${slowMs}ms）`, detail)
      }
      pushHistory({
        cat,
        command,
        argsPreview,
        pid: child.pid,
        code,
        signal,
        ms,
        stdoutBytes,
        stderrBytes,
        timedOut,
        spawnError,
        at: started
      })
      resolve({
        ok,
        code,
        signal,
        stdout,
        stderr,
        stdoutBytes,
        stderrBytes,
        ms,
        pid: child.pid,
        timedOut,
        spawnError
      })
    }

    child.on('error', (error) => {
      // 最常见的是 ENOENT（exe 路径不对）。原来这里全被 resolve([]) 吞掉了。
      spawnError = error instanceof Error ? error.message : String(error)
      mainCount(`proc.${cat}.spawnError`)
      mainError(`proc:${cat}`, 'spawn 失败', error, {
        command,
        args: argsPreview,
        提示: /ENOENT/i.test(spawnError) ? '可执行文件路径不存在' : undefined
      })
      finish(null, null)
    })
    // 'exit' 先于 'close'：进程退了但管道还开着（被它起的子孙进程继承了）时，'close' 可能永远不来
    child.on('exit', (code, signal) => {
      exited = true
      if (settled || exitGrace) return
      exitGrace = setTimeout(
        () => finishWithoutClose(code, signal, '进程已退出，但输出管道还被它起的子进程占着，不再等'),
        timedOut ? EXIT_GRACE_KILLED_MS : EXIT_GRACE_MS
      )
    })
    child.on('close', (code, signal) => finish(code, signal))
  })
}

export type HttpLoggedResult = {
  ok: boolean
  status: number
  text: string
  json: unknown
  ms: number
  bytes: number
  /**
   * 响应头（键统一小写）。有些厂商把业务状态码放在头里
   * （火山 openspeech 的 x-api-status-code 就是），HTTP 200 也可能是失败。
   */
  headers: Record<string, string>
  /** 网络层异常（超时、DNS、连接被拒）的原因；HTTP 层错误看 status。 */
  networkError: string
}

function collectHeaders(response: Response): Record<string, string> {
  const out: Record<string, string> = {}
  response.headers.forEach((value, key) => {
    out[key.toLowerCase()] = value
  })
  return out
}

export type HttpRecord = {
  cat: string
  method: string
  url: string
  status: number
  ms: number
  bytes: number
  networkError: string
  at: number
}

const httpHistory: HttpRecord[] = []
const MAX_HTTP_HISTORY = 40

/**
 * 发一次 HTTP 请求并全程打点。**不抛异常**，失败信息在返回值里。
 * 云端 ASR/TTS/对话/出图全靠它，之前只有 llmChat 有零星日志，其它一律沉默。
 */
export async function httpLogged(
  cat: string,
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
  options: { slowMs?: number; data?: Record<string, unknown>; parseJson?: boolean } = {}
): Promise<HttpLoggedResult> {
  const started = Date.now()
  const method = (init.method ?? 'GET').toUpperCase()
  const safeUrl = redactUrl(url)
  const timeoutMs = init.timeoutMs ?? 120_000
  const bodyBytes =
    typeof init.body === 'string' ? init.body.length : init.body instanceof Uint8Array ? init.body.length : 0

  mainCount(`http.${cat}.request`)
  mainLog(`http:${cat}`, 'debug', `${method} 请求`, {
    url: safeUrl,
    bodyBytes,
    timeoutMs,
    ...(options.data ?? {})
  })

  try {
    const { timeoutMs: _drop, ...rest } = init
    void _drop
    const response = await fetch(url, {
      ...rest,
      // 调用方给了取消信号也照样要超时：两者谁先到算谁（原来给了 signal 就没有超时，挂死的连接永远不返回）
      signal: rest.signal ? AbortSignal.any([rest.signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs)
    })
    const text = await response.text()
    const headers = collectHeaders(response)
    const ms = Date.now() - started
    let json: unknown = null
    if (options.parseJson !== false && text) {
      try {
        json = JSON.parse(text)
      } catch {
        // 非 JSON 响应是常态（HTML 错误页），不算错误，但要能看出来
        json = null
      }
    }
    const record: HttpRecord = {
      cat,
      method,
      url: safeUrl,
      status: response.status,
      ms,
      bytes: text.length,
      networkError: '',
      at: started
    }
    httpHistory.push(record)
    if (httpHistory.length > MAX_HTTP_HISTORY) httpHistory.shift()

    const ok = response.ok
    const level: MainLogLevel = ok ? 'debug' : 'warn'
    if (!ok) mainCount(`http.${cat}.httpFailed`)
    mainLog(`http:${cat}`, level, `${method} ${response.status}`, {
      url: safeUrl,
      status: response.status,
      ms,
      bytes: text.length,
      // 非 2xx 时响应体就是唯一线索，务必留一段
      bodyPreview: ok ? undefined : text.replace(/\s+/g, ' ').trim().slice(0, 400),
      contentType: response.headers.get('content-type') ?? undefined,
      ...(options.data ?? {})
    })
    const slowMs = options.slowMs ?? 20_000
    if (ok && ms > slowMs) {
      mainLog(`http:${cat}`, 'warn', `请求慢 ${ms}ms（阈值 ${slowMs}ms）`, { url: safeUrl, bytes: text.length })
    }
    return { ok, status: response.status, text, json, ms, bytes: text.length, headers, networkError: '' }
  } catch (error) {
    const ms = Date.now() - started
    const networkError = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    mainCount(`http.${cat}.networkFailed`)
    mainError(`http:${cat}`, `${method} 网络层失败（${ms}ms）`, error, {
      url: safeUrl,
      timeoutMs,
      提示: /timeout|abort/i.test(networkError)
        ? '超时或被取消'
        : /ENOTFOUND|EAI_AGAIN|dns/i.test(networkError)
          ? 'DNS 解析失败，检查网络或 Base URL'
          : /ECONNREFUSED/i.test(networkError)
            ? '连接被拒，服务未启动或端口不对'
            : /certificate|SSL|TLS/i.test(networkError)
              ? '证书校验失败，可能是代理拦截'
              : undefined,
      ...(options.data ?? {})
    })
    httpHistory.push({
      cat,
      method,
      url: safeUrl,
      status: 0,
      ms,
      bytes: 0,
      networkError,
      at: started
    })
    if (httpHistory.length > MAX_HTTP_HISTORY) httpHistory.shift()
    return { ok: false, status: 0, text: '', json: null, ms, bytes: 0, headers: {}, networkError }
  }
}

export type HttpBinaryResult = {
  ok: boolean
  status: number
  /** 成功时的响应体；失败时为空 Buffer。 */
  body: Buffer
  /** 非 2xx 时把响应体当文本留一段，便于看服务端的错误说明。 */
  errorText: string
  ms: number
  contentType: string
  networkError: string
}

/**
 * 二进制响应版本（TTS 音频、生成的图片）。
 * 和 httpLogged 分开是因为这类响应不能当文本读 —— 但失败时服务端往往返回 JSON 错误，
 * 所以非 2xx 时仍会把响应体按文本留一段。
 */
export async function httpBinaryLogged(
  cat: string,
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
  options: { slowMs?: number; data?: Record<string, unknown> } = {}
): Promise<HttpBinaryResult> {
  const started = Date.now()
  const method = (init.method ?? 'GET').toUpperCase()
  const safeUrl = redactUrl(url)
  const timeoutMs = init.timeoutMs ?? 600_000
  const bodyBytes =
    typeof init.body === 'string' ? init.body.length : init.body instanceof Uint8Array ? init.body.length : 0

  mainCount(`http.${cat}.request`)
  mainLog(`http:${cat}`, 'debug', `${method} 请求（二进制响应）`, {
    url: safeUrl,
    bodyBytes,
    timeoutMs,
    ...(options.data ?? {})
  })

  try {
    const { timeoutMs: _ignored, ...rest } = init
    void _ignored
    const response = await fetch(url, {
      ...rest,
      signal: rest.signal ? AbortSignal.any([rest.signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs)
    })
    const ms = Date.now() - started
    const contentType = response.headers.get('content-type') ?? ''
    if (!response.ok) {
      const errorText = await response.text().catch(() => '')
      mainCount(`http.${cat}.httpFailed`)
      mainLog(`http:${cat}`, 'warn', `${method} ${response.status}`, {
        url: safeUrl,
        status: response.status,
        ms,
        contentType,
        bodyPreview: errorText.replace(/\s+/g, ' ').trim().slice(0, 400),
        ...(options.data ?? {})
      })
      httpHistory.push({ cat, method, url: safeUrl, status: response.status, ms, bytes: 0, networkError: '', at: started })
      if (httpHistory.length > MAX_HTTP_HISTORY) httpHistory.shift()
      return {
        ok: false,
        status: response.status,
        body: Buffer.alloc(0),
        errorText,
        ms,
        contentType,
        networkError: ''
      }
    }
    const body = Buffer.from(await response.arrayBuffer())
    mainLog(`http:${cat}`, 'debug', `${method} ${response.status}`, {
      url: safeUrl,
      status: response.status,
      ms,
      bytes: body.length,
      contentType,
      ...(options.data ?? {})
    })
    const slowMs = options.slowMs ?? 60_000
    if (ms > slowMs) {
      mainLog(`http:${cat}`, 'warn', `请求慢 ${ms}ms（阈值 ${slowMs}ms）`, { url: safeUrl, bytes: body.length })
    }
    httpHistory.push({
      cat,
      method,
      url: safeUrl,
      status: response.status,
      ms,
      bytes: body.length,
      networkError: '',
      at: started
    })
    if (httpHistory.length > MAX_HTTP_HISTORY) httpHistory.shift()
    return { ok: true, status: response.status, body, errorText: '', ms, contentType, networkError: '' }
  } catch (error) {
    const ms = Date.now() - started
    const networkError = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    mainCount(`http.${cat}.networkFailed`)
    mainError(`http:${cat}`, `${method} 网络层失败（${ms}ms）`, error, {
      url: safeUrl,
      timeoutMs,
      ...(options.data ?? {})
    })
    httpHistory.push({ cat, method, url: safeUrl, status: 0, ms, bytes: 0, networkError, at: started })
    if (httpHistory.length > MAX_HTTP_HISTORY) httpHistory.shift()
    return {
      ok: false,
      status: 0,
      body: Buffer.alloc(0),
      errorText: '',
      ms,
      contentType: '',
      networkError
    }
  }
}

function procSection(): string {
  if (!procHistory.length) return '（本次会话没有调用过子进程）'
  const lines: string[] = []
  for (const item of [...procHistory].reverse()) {
    const flag = item.spawnError
      ? `spawn失败 ${item.spawnError}`
      : item.timedOut
        ? '超时'
        : item.code === 0
          ? 'ok'
          : `退出码 ${item.code}${item.signal ? `/${item.signal}` : ''}`
    lines.push(
      `${new Date(item.at).toISOString()} [${item.cat}] ${basename(item.command)} ${flag} ${item.ms}ms out=${item.stdoutBytes}B err=${item.stderrBytes}B pid=${item.pid ?? '-'}`
    )
    lines.push(`    ${item.argsPreview.slice(0, 400)}`)
  }
  return lines.join('\n')
}

function httpSection(): string {
  if (!httpHistory.length) return '（本次会话没有发过 HTTP 请求）'
  return [...httpHistory]
    .reverse()
    .map(
      (item) =>
        `${new Date(item.at).toISOString()} [${item.cat}] ${item.method} ${item.networkError ? `网络失败 ${item.networkError}` : item.status} ${item.ms}ms ${item.bytes}B ${item.url.slice(0, 160)}`
    )
    .join('\n')
}

registerDiagnosticsSection('最近子进程调用', procSection)
registerDiagnosticsSection('最近 HTTP 请求', httpSection)
