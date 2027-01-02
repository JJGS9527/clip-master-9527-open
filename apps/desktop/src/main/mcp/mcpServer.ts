import { join } from 'node:path'
import { editorPanel, disconnectPanel } from './editor/openPanel'
import { registerLocalAccess } from './agentAccess'
import { timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { app, shell, type WebContents } from 'electron'
import { mainCount, mainError, mainLog, registerDiagnosticsSection } from '../fileLog'
import { handleLogged } from '../ipcLog'
import {
  CC_SWITCH_APPS,
  MCP_ENDPOINT_PATH,
  MCP_SERVER_KEY,
  MCP_STATUS_CHANNEL,
  buildMcpToolList,
  isMcpCallable,
  MCP_INTERNAL,
  MCP_OPEN_IN_FOLDER_TOOL,
  MCP_WAIT_JOB_TOOL,
  mcpErrorResult,
  mcpExtraToolsVersion,
  mcpInstructions,
  normalizeMcpSettings,
  onMcpExtraToolsChange,
  toMcpCallToolResult,
  type McpCallLog,
  type McpCatalog,
  type McpCallToolResult,
  type McpSettingsPatch,
  type McpStatus,
  type McpToolDescriptor,
  type McpToolMode
} from '../../shared/mcp'
import { bridgeInFlight, bridgeReady, bridgeWindow, callRenderer, onBridgeChange, registerMcpBridgeIpc } from './mcpBridge'
import {
  executeRequest,
  LEGACY_VERSIONS,
  prepareMessage,
  RPC_ERROR,
  type JsonRpcResponse,
  type McpBackend,
  type McpInternalResult
} from './mcpProtocol'
import { getStorageSettings, setStorageSettings } from './storageSettings'
import { exportAgentSkill } from './agentSkill'
import { isMcpConfigTarget, writeClientConfig } from './clientConfigs'
import { installDoubaoSkill } from './doubaoSkill'
import { mcpAppResources, openInFolder, readMcpAppResource, rememberExports } from './mcpApps'
import { detachJob, findJob, finishJob, jobLine, jobProgress, listJobs, onJobsChange, openJob, waitForJob, type McpJob } from './mcpJobs'
import { newMcpToken, readMcpConfig, writeMcpConfig } from './mcpSettings'
import { ensureStdioBridge, stdioInfo, writeConnectionFile } from './stdioBridge'

/**
 * MCP 服务：127.0.0.1 上的 Streamable HTTP 端点，让外部 IDE 的 Agent 调软件的剪辑工具。
 *
 * 安全（这个端口能改用户的工程、能触发导出和付费生成）：
 * - 只绑 127.0.0.1，局域网里别的机器连不上；
 * - 每个请求都要访问令牌（`Authorization: Bearer <令牌>`，比较用 timingSafeEqual）；
 * - 校验 Host 和 Origin：网页里的脚本借 DNS 重绑定打本机端口，Host 不会是 127.0.0.1 / localhost；
 * - 默认关着，用户在「设置 → MCP 接口」里打开，访问需要独立的本机令牌。
 */

const MAX_BODY_BYTES = 32 * 1024 * 1024
/** SSE 回包时的保活间隔：导出这类长调用几分钟不出一个字节，中间的代理 / 客户端可能以为断了 */
const KEEPALIVE_MS = 15_000
const RECENT_MAX = 30
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1'])

let server: Server | null = null
let listeningPort: number | null = null
let lastError: string | undefined
let startedAt: number | undefined
let totalCalls = 0
let failedCalls = 0
const recent: McpCallLog[] = []
/** 旧版协议靠 notifications/cancelled（带 requestId）取消，断开连接不算取消：按 id 记下在跑的调用 */
const legacyCalls = new Map<string, Set<AbortController>>()
/** 设置变更串行化：连点开关时别同时起两个 listen */
let applying: Promise<void> = Promise.resolve()

function serverVersion(): string {
  try {
    return app.getVersion()
  } catch {
    return '0.0.0'
  }
}

let toolCache: { mode: McpToolMode; version: number; tools: McpToolDescriptor[] } | null = null

function toolList(): McpToolDescriptor[] {
  const mode = readMcpConfig().settings.toolMode
  // 插件工具清单变了（装 / 卸 / 开关插件）也要重建
  const version = mcpExtraToolsVersion()
  if (!toolCache || toolCache.mode !== mode || toolCache.version !== version) toolCache = { mode, version, tools: buildMcpToolList(mode) }
  return toolCache.tools
}

/** 结果里第一段文字的 message（日志 / 最近调用里显示用） */
function briefOf(result: McpCallToolResult): string {
  const first = result.content.find((block) => block.type === 'text')
  if (!first || first.type !== 'text') return ''
  try {
    const parsed = JSON.parse(first.text) as { message?: unknown }
    if (typeof parsed.message === 'string') return parsed.message.slice(0, 160)
  } catch {
    // 不是 JSON（时间线快照、转写全文）：取开头
  }
  return first.text.slice(0, 80)
}

/**
 * 外部 AI 每一次工具调用的开始 / 结束（三维动效 风格21 的测评采集器 main/aiEval 用它判断：开始剪了没有、导出成了没有、多久没动静）。
 * 转后台的调用先报 detached，跑完时 recordCall 那头再报 end（tool 带「（后台）」）。
 */
/** bg：转后台的那次调用这时才跑完（开始和转后台时已经各报过一次） */
export type McpCallEvent = { phase: 'start' | 'end' | 'detached'; tool: string; at: number; client?: string; ok?: boolean; ms?: number; message?: string; result?: McpCallToolResult; bg?: boolean }
const callListeners = new Set<(event: McpCallEvent) => void>()
export function onMcpCallEvent(listener: (event: McpCallEvent) => void): () => void {
  callListeners.add(listener)
  return () => {
    callListeners.delete(listener)
  }
}
function emitCallEvent(event: McpCallEvent): void {
  for (const listener of callListeners) {
    try {
      listener(event)
    } catch {
      // 监听方自己的错不影响调用
    }
  }
}
/**
 * 每一条通过了令牌校验的请求（initialize、tools/list、tools/call…）：测评采集器重启豆包的连接器以后，
 * 看到 initialize / tools/list 进来就知道豆包真的连上了这一份剪辑高手9527开源版。agent 是请求头里的 User-Agent（命令行桥是 kb-mcp-stdio/1）。
 */
export type McpRequestEvent = { at: number; method: string; client?: string; agent?: string }
const requestListeners = new Set<(event: McpRequestEvent) => void>()
export function onMcpRequest(listener: (event: McpRequestEvent) => void): () => void {
  requestListeners.add(listener)
  return () => {
    requestListeners.delete(listener)
  }
}
function emitRequest(event: McpRequestEvent): void {
  for (const listener of requestListeners) {
    try {
      listener(event)
    } catch {
      // 监听方自己的错不影响请求
    }
  }
}

function recordCall(entry: McpCallLog): void {
  if (entry.tool.endsWith('（后台）')) emitCallEvent({ phase: 'end', tool: entry.tool.replace(/（后台）$/, ''), at: Date.now(), client: entry.client, ok: entry.ok, ms: entry.ms, message: entry.message, bg: true })
  totalCalls += 1
  if (!entry.ok) failedCalls += 1
  recent.unshift(entry)
  if (recent.length > RECENT_MAX) recent.length = RECENT_MAX
  emitStatus()
}

const DETACHED = Symbol('detached')

function jsonResult(value: unknown, isError = false): McpCallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value) }], ...(isError ? { isError: true } : {}) }
}

/** 超时转后台时先回给客户端的那一份（不是失败：isError 不设） */
function backgroundResult(job: McpJob, sec: number): McpCallToolResult {
  return jsonResult({
    ok: true,
    running: true,
    ...jobLine(job),
    message:
      `「${job.tool}」还在软件里跑（已经 ${sec} 秒，你这边一次工具调用等不了太久，先回来说一声）。这不是失败：` +
      `调 wait_job({ "jobId": "${job.id}" }) 等它跑完拿结果，一次没等到就再调一次；期间不要重复调用它，也不用自己去找导出的文件。`
  })
}

/**
 * 要经界面执行的工具。超过「长任务转后台」秒数还没跑完：先回任务号，工具接着在软件里跑，跑完的结果留给 wait_job（见 mcpJobs.ts）。
 * 转后台之前客户端取消照旧是取消（通知界面停下）；转后台之后客户端那次调用已经结束，取消不再影响它。
 */
async function runForwarded(
  name: string,
  args: Record<string, unknown>,
  ctx: { signal: AbortSignal; clientName?: string; onProgress: (message: string) => void },
  shown: string,
  target: string
): Promise<{ result: McpCallToolResult; job?: McpJob }> {
  const settings = readMcpConfig().settings
  const job = openJob(shown, ctx.clientName)
  const controller = new AbortController()
  let detached = false
  const onClientAbort = (): void => {
    if (!detached) controller.abort()
  }
  if (ctx.signal.aborted) controller.abort()
  else ctx.signal.addEventListener('abort', onClientAbort, { once: true })
  const run = callRenderer(name, args, {
    signal: controller.signal,
    client: ctx.clientName,
    policy: { autoRun: settings.autoRun, autoSpend: settings.autoSpend },
    onProgress: (progress) => {
      jobProgress(job, progress.message)
      if (!detached) ctx.onProgress(progress.message)
    }
  }).then((reply) => {
    let result = reply.ok && reply.output ? toMcpCallToolResult(reply.output, target) : mcpErrorResult(reply.error ?? '执行失败（界面没有返回结果）')
    // 成片卡片要缩略帧、打开所在文件夹：只认这次经 MCP 导出的成片和导出目录里的视频，在这里记下来
    if (target === 'export_video') rememberExports(result)
    // app_status 由界面那边回（不排队），后台任务只有主进程知道：补在后面
    if (target === 'app_status') {
      const list = listJobs()
      if (list.length) result = { ...result, content: [...result.content, { type: 'text', text: JSON.stringify({ 后台任务: list.map((item) => ({ ...item, startedAt: new Date(item.startedAt).toISOString() })) }) }] }
    }
    return result
  })
  try {
    const limitMs = settings.longCallSec * 1000
    if (!limitMs) return { result: await run }
    let timer: NodeJS.Timeout | undefined
    const raced = await Promise.race([
      run,
      new Promise<typeof DETACHED>((resolve) => {
        timer = setTimeout(() => resolve(DETACHED), limitMs)
      })
    ])
    clearTimeout(timer)
    if (raced !== DETACHED) return { result: raced }
    detached = true
    detachJob(job)
    mainLog('mcp', 'info', '工具跑得久，转到后台（客户端用 wait_job 取结果）', { 工具: shown, 任务: job.id, 秒: settings.longCallSec, 客户端: ctx.clientName })
    void run.then((result) => {
      finishJob(job, result)
      const ok = !result.isError
      const ms = (job.finishedAt ?? Date.now()) - job.startedAt
      mainLog('mcp', ok ? 'info' : 'warn', ok ? '后台任务跑完' : '后台任务失败', { 工具: shown, 任务: job.id, ms, ...(ok ? {} : { message: briefOf(result) }) })
      recordCall({ at: job.startedAt, tool: `${shown}（后台）`, ok, ms, ...(ctx.clientName ? { client: ctx.clientName } : {}), message: briefOf(result) })
    })
    return { result: backgroundResult(job, settings.longCallSec), job }
  } finally {
    ctx.signal.removeEventListener('abort', onClientAbort)
  }
}

/** wait_job：主进程直接回（不进界面的执行队列，导出跑着时也立刻有响应） */
async function waitJobTool(args: Record<string, unknown>, signal: AbortSignal): Promise<McpCallToolResult> {
  const settings = readMcpConfig().settings
  const id = typeof args.jobId === 'string' ? args.jobId.trim() : ''
  if (!id) {
    const list = listJobs()
    return jsonResult({
      ok: true,
      后台任务: list.map((item) => ({ jobId: item.id, 工具: item.tool, 状态: item.done ? (item.ok ? '跑完了' : '跑完了（失败）') : '还在跑', ...(item.progress && !item.done ? { 进度: item.progress } : {}) })),
      message: list.length ? `有 ${list.length} 个后台任务：传 jobId 等某一个` : '现在没有后台任务'
    })
  }
  const job = findJob(id)
  if (!job) {
    return mcpErrorResult(`没有后台任务「${id}」：任务号写错了，或者跑完 30 分钟没人取已经丢掉（wait_job 不传参数、或 app_status 能看现在有哪些后台任务）`)
  }
  // 一次最多等多久：比「长任务转后台」少 5 秒（客户端的超时一般就在那附近），没设就 40 秒
  const cap = Math.max(50, settings.longCallSec)
  const fallback = settings.longCallSec ? Math.max(5, settings.longCallSec - 5) : 40
  const asked = Number(args.waitSec)
  const waitSec = Math.min(cap, Math.max(1, Number.isFinite(asked) && asked > 0 ? asked : fallback))
  await waitForJob(job, waitSec * 1000, signal)
  if (job.result) {
    const sec = Math.round(((job.finishedAt ?? Date.now()) - job.startedAt) / 1000)
    return { ...job.result, content: [...job.result.content, { type: 'text', text: `（后台任务 ${job.id}「${job.tool}」已跑完，用时 ${sec} 秒；上面是它的结果。）` }] }
  }
  return jsonResult({ ok: true, running: true, ...jobLine(job), message: `「${job.tool}」还在跑，再调 wait_job({ "jobId": "${job.id}" }) 接着等。` })
}

const backend: McpBackend = {
  identity: { name: 'kb-clip-open-master', title: '剪辑高手9527开源版', version: serverVersion() },
  instructions: () => mcpInstructions(readMcpConfig().settings),
  listTools: toolList,
  isKnownTool: isMcpCallable,
  callTool: async (name, args, ctx) => {
    const started = Date.now()
    const wrapped = name === 'call_tool' && typeof args.name === 'string'
    const target = wrapped ? (args.name as string) : name
    const shown = wrapped ? `call_tool → ${target}` : name
    const inner = wrapped ? args.arguments : args
    const innerArgs = inner && typeof inner === 'object' && !Array.isArray(inner) ? (inner as Record<string, unknown>) : {}
    mainCount('mcp.call')
    emitCallEvent({ phase: 'start', tool: target, at: started, client: ctx.clientName })
    let result: McpCallToolResult
    let job: McpJob | undefined
    if (target.startsWith('account_') && !isMcpCallable(target)) {
      result = mcpErrorResult('账号管理未开启，请使用成片回复中的资料手动上传')
    } else if (target === 'open_editor_panel') {
      try {
        const panel = await editorPanel(bridgeWindow(), innerArgs)
        result = jsonResult(panel, !panel.ok)
      } catch (error) {
        result = jsonResult({ok:false, message:error instanceof Error ? error.message : '工作台启动失败'}, true)
      }
    } else if (target === 'get_storage_settings' || target === 'set_storage_settings') {
      try {
        if (target === 'set_storage_settings' && !innerArgs.dryRun && bridgeInFlight()) {
          throw new Error('有剪辑工具正在执行，请等任务完成再切换目录')
        }
        result = jsonResult(target === 'get_storage_settings' ? getStorageSettings() : setStorageSettings(innerArgs))
      } catch (error) {
        result = jsonResult({ ok: false, message: error instanceof Error ? error.message : String(error) }, true)
      }
    } else if (target === MCP_OPEN_IN_FOLDER_TOOL) {
      // 只开资源管理器、不碰工程：主进程直接做（成片卡片上的「打开所在文件夹」也走这里）
      result = await openInFolder(innerArgs)
    } else if (target === MCP_WAIT_JOB_TOOL) {
      result = await waitJobTool(innerArgs, ctx.signal)
    } else {
      const forwarded = await runForwarded(name, args, ctx, shown, target)
      result = forwarded.result
      job = forwarded.job
    }
    const ms = Date.now() - started
    const ok = !result.isError
    const message = briefOf(result)
    mainLog('mcp', ok ? 'info' : 'warn', ok ? '外部 Agent 调用工具完成' : '外部 Agent 调用工具失败', {
      工具: shown,
      客户端: ctx.clientName,
      ms,
      参数: Object.keys(innerArgs).slice(0, 12),
      图片: result.content.filter((block) => block.type === 'image').length,
      ...(job ? { 转后台: job.id } : {}),
      ...(ok ? {} : { message })
    })
    // 转后台的那次先不记（跑完时记一条「（后台）」），免得「最近调用」里一条成功一条又成功
    if (!job) recordCall({ at: started, tool: shown, ok, ms, ...(ctx.clientName ? { client: ctx.clientName } : {}), ...(message ? { message } : {}) })
    emitCallEvent({ phase: job ? 'detached' : 'end', tool: target, at: Date.now(), client: ctx.clientName, ok, ms, message, result: job ? undefined : result })
    return result
  },
  catalog: async (ctx) => {
    const got = await internal(MCP_INTERNAL.catalog, {}, ctx)
    const catalog = got.ok ? (got.data as unknown as McpCatalog) : null
    // 卡片资源（MCP Apps）在主进程：界面没开时也列得出来
    return {
      prompts: catalog?.prompts ?? [],
      resources: [...(catalog?.resources ?? []), ...mcpAppResources()],
      resourceTemplates: catalog?.resourceTemplates ?? []
    }
  },
  getPrompt: async (name, args, ctx) => {
    return internal(MCP_INTERNAL.prompt, { name, arguments: args }, ctx)
  },
  readResource: async (uri, ctx) => {
    // 卡片 HTML 和卡片用的封面图主进程直接回；其余（技能工作流、风格配方）在界面那边
    return (await readMcpAppResource(uri)) ?? internal(MCP_INTERNAL.resource, { uri }, ctx)
  }
}

/** 向界面要提示词 / 资源（不排队、不记进「最近调用」）。界面回的是 { ok, …数据 } 或 { ok:false, message, notFound } */
async function internal(name: string, args: Record<string, unknown>, ctx: { signal: AbortSignal; clientName?: string }): Promise<McpInternalResult> {
  const { autoRun, autoSpend } = readMcpConfig().settings
  const reply = await callRenderer(name, args, { signal: ctx.signal, client: ctx.clientName, policy: { autoRun, autoSpend } })
  if (!reply.ok || !reply.output) return { ok: false, message: reply.error ?? '界面没有返回结果' }
  try {
    const parsed = JSON.parse(reply.output.content) as Record<string, unknown>
    if (parsed.ok === false) {
      return { ok: false, message: typeof parsed.message === 'string' ? parsed.message : '没有取到', ...(parsed.notFound ? { notFound: true } : {}) }
    }
    const { ok: _ok, ...data } = parsed
    return { ok: true, data }
  } catch {
    return { ok: false, message: '界面返回的内容不是 JSON' }
  }
}

// ── 推送流（旧版协议的 GET 流：只用来发 notifications/tools/list_changed） ──

const pushStreams = new Set<ServerResponse>()

function broadcastToolsChanged(): void {
  toolCache = null
  if (!pushStreams.size) return
  const note = JSON.stringify({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' })
  for (const res of pushStreams) {
    if (!res.writableEnded && !res.destroyed) res.write(`event: message\ndata: ${note}\n\n`)
  }
  mainLog('mcp', 'info', '工具清单变了，已通知连着的客户端', { 推送流: pushStreams.size })
}

function openPushStream(req: IncomingMessage, res: ServerResponse): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
    Connection: 'keep-alive'
  })
  res.flushHeaders()
  pushStreams.add(res)
  const keepalive = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) res.write(': keepalive\n\n')
  }, KEEPALIVE_MS)
  const done = (): void => {
    clearInterval(keepalive)
    pushStreams.delete(res)
  }
  res.on('close', done)
  req.on('close', done)
}

// ── HTTP ────────────────────────────────────────────────────────────────

function header(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name]
  if (Array.isArray(value)) return value[0]
  return typeof value === 'string' ? value : undefined
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  if (res.headersSent) {
    res.end()
    return
  }
  const text = JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(text) })
  res.end(text)
}

function sendRpcError(res: ServerResponse, status: number, code: number, message: string): void {
  const body: JsonRpcResponse = { jsonrpc: '2.0', id: null, error: { code, message } }
  sendJson(res, status, body)
}

function sendPlain(res: ServerResponse, status: number, text: string, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...headers })
  res.end(text)
}

/** Host 必须是本机回环 + 正在监听的端口（防 DNS 重绑定：恶意网页的请求 Host 是它自己的域名） */
function hostAllowed(host: string | undefined): boolean {
  if (!host || listeningPort === null) return false
  try {
    const url = new URL(`http://${host}`)
    const port = url.port ? Number(url.port) : 80
    return LOOPBACK_HOSTS.has(url.hostname) && port === listeningPort
  } catch {
    return false
  }
}

/** 带 Origin 的（浏览器发起的）只放行本机页面；命令行客户端一般不带 Origin */
function originAllowed(origin: string | undefined): boolean {
  if (origin === undefined) return true
  try {
    return LOOPBACK_HOSTS.has(new URL(origin).hostname)
  } catch {
    return false
  }
}

function tokenMatches(given: string): boolean {
  const expected = Buffer.from(readMcpConfig().token, 'utf8')
  const actual = Buffer.from(given, 'utf8')
  return expected.length > 0 && actual.length === expected.length && timingSafeEqual(actual, expected)
}

/** 首选 Authorization: Bearer；只能填 URL 的客户端可以用 ?token=（不推荐：URL 容易进日志） */
function authorized(req: IncomingMessage, url: URL): boolean {
  const auth = header(req, 'authorization') ?? ''
  const bearer = /^Bearer\s+(.+)$/i.exec(auth.trim())
  if (bearer) return tokenMatches(bearer[1].trim())
  const query = url.searchParams.get('token')
  return query ? tokenMatches(query) : false
}

function readBody(req: IncomingMessage): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let overflow = false
    req.on('data', (chunk: Buffer) => {
      if (overflow) return
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        overflow = true
        resolve(null)
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!overflow) resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', reject)
  })
}

function acceptsSse(req: IncomingMessage): boolean {
  return /text\/event-stream/i.test(header(req, 'accept') ?? '')
}

async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  if (url.pathname !== MCP_ENDPOINT_PATH && url.pathname !== `${MCP_ENDPOINT_PATH}/`) {
    sendPlain(res, 404, 'Not Found')
    return
  }
  if (!hostAllowed(header(req, 'host'))) {
    mainCount('mcp.http.badHost')
    sendPlain(res, 403, 'Forbidden: Host 不是本机地址')
    return
  }
  if (!originAllowed(header(req, 'origin'))) {
    mainCount('mcp.http.badOrigin')
    mainLog('mcp', 'warn', '拒绝了非本机 Origin 的请求', { origin: header(req, 'origin')?.slice(0, 120) })
    sendRpcError(res, 403, RPC_ERROR.INVALID_REQUEST, 'Origin 不被允许')
    return
  }
  if (!authorized(req, url)) {
    mainCount('mcp.http.unauthorized')
    res.setHeader('WWW-Authenticate', 'Bearer realm="kb-clip-open-master"')
    sendRpcError(res, 401, RPC_ERROR.INVALID_REQUEST, '缺少或错误的访问令牌：在剪辑高手9527开源版「设置 → MCP 接口」复制配置，令牌放进请求头 Authorization: Bearer <令牌>，或拼在地址后面 ?token=<令牌>')
    return
  }
  if (req.method === 'GET' && acceptsSse(req)) {
    // 旧版协议的推送流：只发 notifications/tools/list_changed（插件工具变了时）。新版协议没有 GET 流，带新版版本头的照旧回 405
    const version = header(req, 'mcp-protocol-version')
    if (!version || LEGACY_VERSIONS.includes(version)) {
      openPushStream(req, res)
      return
    }
  }
  if (req.method !== 'POST') {
    // 新版协议没有 GET 流 / DELETE 会话；旧版里不支持客户端结束会话，回 405 是允许的
    sendPlain(res, 405, 'Method Not Allowed', { Allow: 'GET, POST' })
    return
  }
  if (!/application\/json/i.test(header(req, 'content-type') ?? '')) {
    sendRpcError(res, 415, RPC_ERROR.INVALID_REQUEST, 'Content-Type 必须是 application/json')
    return
  }
  const raw = await readBody(req)
  if (raw === null) {
    sendRpcError(res, 413, RPC_ERROR.INVALID_REQUEST, `请求体超过 ${MAX_BODY_BYTES / 1048576} MB`)
    req.destroy()
    return
  }
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    sendRpcError(res, 400, RPC_ERROR.PARSE, 'Parse error：请求体不是合法 JSON')
    return
  }

  const prepared = prepareMessage(body, (name) => header(req, name))
  if (prepared.type === 'reject') {
    mainCount('mcp.http.rejected')
    mainLog('mcp', 'debug', '拒绝了一条 MCP 消息', { status: prepared.status, error: 'error' in prepared.body ? prepared.body.error.message : '' })
    sendJson(res, prepared.status, prepared.body)
    return
  }
  if (prepared.type === 'notification') {
    if (prepared.method === 'notifications/cancelled') {
      const id = prepared.params.requestId
      const key = typeof id === 'string' || typeof id === 'number' ? String(id) : ''
      for (const controller of legacyCalls.get(key) ?? []) controller.abort()
    }
    res.writeHead(202)
    res.end()
    return
  }

  const controller = new AbortController()
  const isCall = prepared.method === 'tools/call'
  const legacyKey = String(prepared.id)
  if (prepared.era === 'modern') {
    // 新版：关掉响应流就是取消这次请求
    res.on('close', () => {
      if (!res.writableFinished) controller.abort()
    })
  } else if (isCall) {
    const set = legacyCalls.get(legacyKey) ?? new Set<AbortController>()
    set.add(controller)
    legacyCalls.set(legacyKey, set)
  }
  const client = prepared.clientName ?? header(req, 'user-agent')?.split(/[\s/]/)[0]?.slice(0, 40)
  emitRequest({ at: Date.now(), method: prepared.method, ...(client ? { client } : {}), agent: header(req, 'user-agent')?.slice(0, 80) })

  try {
    if (isCall && acceptsSse(req)) {
      // SSE 回包：执行期间能推进度、发保活，长任务不会被客户端当成连接死了
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
        Connection: 'keep-alive'
      })
      res.flushHeaders()
      const write = (chunk: string): void => {
        if (!res.writableEnded && !res.destroyed) res.write(chunk)
      }
      const keepalive = setInterval(() => write(': keepalive\n\n'), KEEPALIVE_MS)
      let progress = 0
      let lastMessage = ''
      const token = prepared.progressToken
      try {
        const outcome = await executeRequest(prepared, backend, {
          signal: controller.signal,
          clientName: client,
          onProgress: (message) => {
            // 规范：只有请求带了 progressToken 才发进度；progress 每次都要比上一次大
            if (token === undefined || !message || message === lastMessage) return
            lastMessage = message
            progress += 1
            const note = { jsonrpc: '2.0', method: 'notifications/progress', params: { progressToken: token, progress, message } }
            write(`event: message\ndata: ${JSON.stringify(note)}\n\n`)
          }
        })
        // 新版：客户端取消之后不能再发任何消息
        if (!(prepared.era === 'modern' && controller.signal.aborted)) write(`event: message\ndata: ${JSON.stringify(outcome.body)}\n\n`)
      } finally {
        clearInterval(keepalive)
        if (!res.writableEnded) res.end()
      }
      return
    }
    const outcome = await executeRequest(prepared, backend, { signal: controller.signal, clientName: client, onProgress: () => undefined })
    if (prepared.era === 'modern' && controller.signal.aborted) {
      if (!res.writableEnded) res.end()
      return
    }
    sendJson(res, outcome.status, outcome.body)
  } finally {
    if (prepared.era === 'legacy' && isCall) {
      const set = legacyCalls.get(legacyKey)
      set?.delete(controller)
      if (set && !set.size) legacyCalls.delete(legacyKey)
    }
  }
}

function onRequest(req: IncomingMessage, res: ServerResponse): void {
  handleRequest(req, res).catch((error: unknown) => {
    mainError('mcp', '处理 MCP 请求时出错', error, { method: req.method, url: req.url?.split('?')[0] })
    if (!res.headersSent) sendRpcError(res, 500, RPC_ERROR.INTERNAL, '服务端内部错误')
    else if (!res.writableEnded) res.end()
  })
}

// ── 启停 ────────────────────────────────────────────────────────────────

function listen(port: number): Promise<void> {
  return new Promise((resolve) => {
    const next = createServer(onRequest)
    // 长调用的响应可能几十分钟才结束：关掉 Node 默认的整请求超时（请求体本身很快就读完）
    next.requestTimeout = 0
    next.headersTimeout = 30_000
    next.once('error', (error: NodeJS.ErrnoException) => {
      lastError =
        error.code === 'EADDRINUSE'
          ? `端口 ${port} 已被占用（可能开了两个剪辑高手9527开源版，或别的程序在用），换一个端口再开`
          : `启动失败：${error.message}`
      mainError('mcp', 'MCP 服务启动失败', error, { port })
      resolve()
    })
    next.listen(port, '127.0.0.1', () => {
      server = next
      listeningPort = port
      lastError = undefined
      startedAt = Date.now()
      next.on('error', (error) => mainError('mcp', 'MCP 服务运行中出错', error))
      mainLog('mcp', 'info', 'MCP 服务已启动', { url: `http://127.0.0.1:${port}${MCP_ENDPOINT_PATH}` })
      resolve()
    })
  })
}

function close(): Promise<void> {
  disconnectPanel()
  const current = server
  server = null
  listeningPort = null
  startedAt = undefined
  if (!current) return Promise.resolve()
  // 先撤销旧地址，避免切换端口或退出时仍把命令发到原端口。
  writeConnectionFile({ enabled: false })
  for (const res of pushStreams) if (!res.writableEnded) res.end()
  pushStreams.clear()
  return new Promise((resolve) => {
    current.close(() => resolve())
    // 挂着的长调用连接也断掉：不然关了开关端口还被占着
    current.closeAllConnections()
    mainLog('mcp', 'info', 'MCP 服务已停止')
  })
}

/** 只发布本进程确实已经监听的地址。端口被占用或关闭时，命令行桥应保持停用。 */
function syncStdioBridge(): void {
  const { settings, token } = readMcpConfig()
  if (settings.enabled && server?.listening && listeningPort === settings.port) {
    ensureStdioBridge()
    writeConnectionFile({ enabled: true, toolMode: settings.toolMode, url: `http://127.0.0.1:${settings.port}${MCP_ENDPOINT_PATH}`, token })
  } else {
    writeConnectionFile({ enabled: false })
  }
}

/** 按当前设置启停（端口变了就换端口重开） */
export function applyMcpSettings(): Promise<void> {
  applying = applying.then(async () => {
    const { settings } = readMcpConfig()
    const wanted = settings.enabled ? settings.port : null
    if (wanted !== null && server && listeningPort === wanted) {
      syncStdioBridge()
      return
    }
    await close()
    if (wanted === null) lastError = undefined
    else await listen(wanted)
    syncStdioBridge()
    emitStatus()
  })
  return applying
}

export function stopMcpServer(): Promise<void> {
  applying = applying.then(() => close())
  return applying
}

// ── 状态 ────────────────────────────────────────────────────────────────

export function mcpStatus(includeToken: boolean): McpStatus {
  const { settings, token } = readMcpConfig()
  const port = listeningPort ?? settings.port
  return {
    settings,
    token: includeToken ? token : '',
    running: server !== null,
    url: `http://127.0.0.1:${port}${MCP_ENDPOINT_PATH}`,
    stdio: stdioInfo(),
    ...(lastError ? { error: lastError } : {}),
    ...(startedAt ? { startedAt } : {}),
    bridgeReady: bridgeReady(),
    inFlight: bridgeInFlight(),
    totalCalls,
    failedCalls,
    recent: recent.slice(),
    jobs: listJobs()
  }
}

let statusTimer: NodeJS.Timeout | null = null

/** 推给主窗口（设置页实时显示）。合并 200ms 内的多次变化；广播的那份不带令牌 */
function emitStatus(): void {
  if (statusTimer) return
  statusTimer = setTimeout(() => {
    statusTimer = null
    const window = bridgeWindow()
    if (window && !window.isDestroyed() && !window.webContents.isDestroyed() && !window.webContents.isCrashed()) {
      window.webContents.send(MCP_STATUS_CHANNEL, mcpStatus(false))
    }
  }, 200)
}

/** 令牌只给主窗口：联网素材那些加载外部网页的隐藏窗口没有 preload，但多防一层 */
function isMainWindow(sender: WebContents): boolean {
  return bridgeWindow()?.webContents === sender
}

async function activateAllTools(): Promise<void> {
  const current = readMcpConfig()
  if (!current.settings.enabled || current.settings.toolMode !== 'all') {
    const settings = { ...current.settings, enabled:true, toolMode:'all' as const }
    if (!writeMcpConfig({ settings, token:current.token })) {
      writeMcpConfig(current)
      throw Error('MCP 配置无法保存')
    }
  }
  await applyMcpSettings()
  if (current.settings.toolMode !== 'all') broadcastToolsChanged()
  emitStatus()
  mainLog('mcp','info','本机 Agent 请求启用全部工具', { running: !!server?.listening })
}

export function registerMcpIpc(): void {
  const problem = (e: unknown) => mainError('mcp','本机 Agent 接入失败',e)
  try {
    const dispose = registerLocalAccess(join(app.getPath('userData'),'mcp'),'open',activateAllTools,problem)
    app.once('before-quit',dispose)
    ensureStdioBridge()
  } catch (e) { problem(e) }
  registerMcpBridgeIpc()
  onBridgeChange(emitStatus)
  onJobsChange(emitStatus)
  // 插件工具清单变了（装 / 卸 / 开关插件、命令的 AI 开关）：通知开着推送流的客户端重拉 tools/list
  onMcpExtraToolsChange(broadcastToolsChanged)
  handleLogged('mcp:status', (event) => mcpStatus(isMainWindow(event.sender)))
  handleLogged('mcp:save', async (event, patch: McpSettingsPatch) => {
    const current = readMcpConfig()
    const input = patch && typeof patch === 'object' ? patch : {}
    const settings = normalizeMcpSettings({ ...current.settings, ...input })
    writeMcpConfig({ settings, token: current.token })
    mainLog('mcp', 'info', '改了 MCP 设置', { ...settings })
    await applyMcpSettings()
    if (settings.toolMode !== current.settings.toolMode) broadcastToolsChanged()
    return mcpStatus(isMainWindow(event.sender))
  })
  /**
   * 「导入到 CC Switch」：拼 ccswitch:// 深链交给系统打开，CC Switch 弹确认框后把这条 MCP 写进它管的那几个工具。
   * 链接在主进程拼（令牌不用经过渲染进程），也不放宽 shell:open 只认 http(s) 的口径。
   */
  handleLogged('mcp:openCcSwitch', async (event) => {
    if (!isMainWindow(event.sender)) return { ok: false, message: '只能从主窗口发起' }
    const { settings, token } = readMcpConfig()
    if (!settings.enabled) return { ok: false, message: '先把 MCP 接口打开' }
    const tokenUrl = `http://127.0.0.1:${listeningPort ?? settings.port}${MCP_ENDPOINT_PATH}?token=${token}`
    const config = { mcpServers: { [MCP_SERVER_KEY]: { type: 'http', url: tokenUrl } } }
    const link =
      `ccswitch://v1/import?resource=mcp&apps=${CC_SWITCH_APPS.join(',')}` +
      `&config=${encodeURIComponent(Buffer.from(JSON.stringify(config), 'utf8').toString('base64'))}`
    try {
      await shell.openExternal(link)
      mainLog('mcp', 'info', '打开 CC Switch 导入 MCP', { apps: CC_SWITCH_APPS })
      return { ok: true, message: '已交给 CC Switch：在它弹出的确认框里点导入（提示「指向本机地址」是正常的）' }
    } catch (error) {
      mainLog('mcp', 'warn', '打不开 CC Switch 深链（多半没装 CC Switch）', { error: error instanceof Error ? error.message : String(error) })
      return { ok: false, message: '打不开 CC Switch：没装或者没注册 ccswitch:// 协议。可以复制上面的配置，在 CC Switch 的 MCP 页手动添加' }
    }
  })
  /**
   * 「装到豆包」：把「剪辑高手9527开源版」技能写进豆包电脑版工作模式的用户技能目录（见 doubaoSkill.ts）。
   * 连接器本身只能在豆包界面里建；技能里不写令牌。
   */
  handleLogged('mcp:installDoubaoSkill', (event) => {
    if (!isMainWindow(event.sender)) return { ok: false, message: '只能从主窗口发起' }
    const { settings } = readMcpConfig()
    const url = `http://127.0.0.1:${listeningPort ?? settings.port}${MCP_ENDPOINT_PATH}`
    const result = installDoubaoSkill(stdioInfo(), url)
    mainLog('mcp', result.ok ? 'info' : 'warn', '装豆包技能', { ok: result.ok, dirs: result.dirs, message: result.message })
    const hint = result.ok && !settings.enabled ? '（MCP 接口还没开：先在上面打开，豆包才连得上）' : ''
    return { ok: result.ok, message: `${result.message}${hint}` }
  })
  /**
   * 「一键写进配置」：Kimi Code / MiMo Code 这类只认配置文件的客户端（见 clientConfigs.ts）。
   * 写的是命令行方式，配置里没有令牌；桥脚本先写好（接口关着时桥会告诉客户端「没开」）。
   */
  handleLogged('mcp:writeClientConfig', (event, target: unknown) => {
    if (!isMainWindow(event.sender)) return { ok: false, message: '只能从主窗口发起' }
    if (!isMcpConfigTarget(target)) return { ok: false, message: '不认识这个客户端' }
    const { settings } = readMcpConfig()
    ensureStdioBridge()
    const result = writeClientConfig(target, stdioInfo())
    mainLog('mcp', result.ok ? 'info' : 'warn', '写客户端的 MCP 配置', { target, ok: result.ok, path: result.path, backup: result.backup, message: result.message })
    const hint = result.ok && !settings.enabled ? '（MCP 接口还没开：先在上面打开，它才连得上）' : ''
    return { ...result, message: `${result.message}${hint}` }
  })
  /**
   * 「导出技能包」：通用的「剪辑高手9527开源版」技能（agentSkill.ts）打成 zip 放进下载文件夹，在资源管理器里选中它，
   * 给千问办公、Kimi Work 这类能上传技能的软件用；本机装了千问办公 / Kimi Code 的顺手装进它们的技能目录。
   * 技能里不写令牌和本机路径（会被上传到别人的服务上）。
   */
  handleLogged('mcp:exportSkill', (event) => {
    if (!isMainWindow(event.sender)) return { ok: false, message: '只能从主窗口发起', dirs: [] }
    const { settings } = readMcpConfig()
    const url = `http://127.0.0.1:${listeningPort ?? settings.port}${MCP_ENDPOINT_PATH}`
    let downloads: string
    try {
      downloads = app.getPath('downloads')
    } catch {
      downloads = app.getPath('home')
    }
    const result = exportAgentSkill({ url, downloads })
    if (result.ok && result.zip) shell.showItemInFolder(result.zip)
    mainLog('mcp', result.ok ? 'info' : 'warn', '导出技能包', { ok: result.ok, zip: result.zip, dirs: result.dirs, message: result.message })
    const hint = result.ok && !settings.enabled ? '（MCP 接口还没开：先在上面打开，技能才用得上）' : ''
    return { ...result, message: `${result.message}${hint}` }
  })
  handleLogged('mcp:regenerateToken', (event) => {
    const current = readMcpConfig()
    writeMcpConfig({ settings: current.settings, token: newMcpToken() })
    mainLog('mcp', 'info', '重新生成了 MCP 访问令牌（旧令牌立即失效）')
    // 命令行方式的客户端不用改配置：桥每次请求都重读连接信息
    syncStdioBridge()
    emitStatus()
    return mcpStatus(isMainWindow(event.sender))
  })
  registerDiagnosticsSection('MCP 接口', () => {
    const status = mcpStatus(false)
    return [
      `开关=${status.settings.enabled} 运行中=${status.running} 地址=${status.url} 工具清单=${status.settings.toolMode}` +
      ` 自动执行=${status.settings.autoRun}${status.settings.autoSpend ? '（花钱也不问）' : ''} 长任务转后台=${status.settings.longCallSec || '关'}${status.settings.longCallSec ? '秒' : ''}`,
      `界面桥就绪=${status.bridgeReady} 在跑=${status.inFlight} 累计调用=${status.totalCalls} 失败=${status.failedCalls} 后台任务=${status.jobs?.length ?? 0}`,
      ...(status.error ? [`错误：${status.error}`] : []),
      ...status.recent.slice(0, 10).map((item) => `  ${new Date(item.at).toISOString()} ${item.ok ? 'ok ' : 'ERR'} ${item.tool} ${item.ms}ms ${item.client ?? ''} ${item.message ?? ''}`)
    ].join('\n')
  })
}
