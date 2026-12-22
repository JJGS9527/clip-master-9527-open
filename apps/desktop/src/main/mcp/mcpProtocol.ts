/**
 * MCP 协议层：JSON-RPC 消息 → 校验 → 分发。纯逻辑，不碰 HTTP、不碰 Electron（HTTP 那一层见 mcpServer.ts）。
 *
 * 同时支持两代协议（规范里叫 dual-era）：
 * - **新版（2026-07-28 起）**：无状态，没有 initialize 握手；每个请求在 `_meta` 里带协议版本和客户端能力，
 *   HTTP 头里镜像 `MCP-Protocol-Version` / `Mcp-Method` / `Mcp-Name`，三者必须和正文一致；
 *   结果带 `resultType`，列表结果带缓存提示 `ttlMs` / `cacheScope`；必须实现 `server/discover`。
 * - **旧版（2024-11-05 ~ 2025-11-25）**：先 `initialize` 协商版本，之后的请求不带 `_meta` 版本。
 *   这里不发会话 id（规范允许服务端不用会话），所以旧版请求也是逐个独立处理的。
 *
 * 现在（2026 年底）各家 IDE 两代都有在用，只支持一代就会有一半客户端连不上。
 */
import type { McpCallToolResult, McpCatalog, McpToolDescriptor } from '../../shared/mcp'

export const MODERN_VERSIONS: readonly string[] = ['2026-07-28']
export const LEGACY_VERSIONS: readonly string[] = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
export const SUPPORTED_VERSIONS: readonly string[] = [...MODERN_VERSIONS, ...LEGACY_VERSIONS]
/** 不带 MCP-Protocol-Version 头的老客户端（2025-06-18 之前没有这个头）按 2025-03-26 处理，规范允许这样兜底 */
const HEADERLESS_LEGACY_VERSION = '2025-03-26'

const META_VERSION = 'io.modelcontextprotocol/protocolVersion'
const META_CAPABILITIES = 'io.modelcontextprotocol/clientCapabilities'
const META_CLIENT_INFO = 'io.modelcontextprotocol/clientInfo'
const META_SERVER_INFO = 'io.modelcontextprotocol/serverInfo'

export const RPC_ERROR = {
  PARSE: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL: -32603,
  HEADER_MISMATCH: -32020,
  UNSUPPORTED_VERSION: -32022,
  /** 规范里 resources/read 找不到资源的错误码 */
  RESOURCE_NOT_FOUND: -32002
} as const

/** 工具列表的缓存提示：设置里换了工具清单模式，最多一分钟后客户端就会重新拉 */
const LIST_TTL_MS = 60_000

export type RequestId = string | number

export type JsonRpcError = { code: number; message: string; data?: unknown }

export type JsonRpcResponse =
  | { jsonrpc: '2.0'; id: RequestId | null; result: Record<string, unknown> }
  | { jsonrpc: '2.0'; id: RequestId | null; error: JsonRpcError }

export type ServerIdentity = { name: string; title: string; version: string }

export type Era = 'modern' | 'legacy'

export type PreparedRequest = {
  type: 'request'
  era: Era
  version: string
  id: RequestId
  method: string
  params: Record<string, unknown>
  progressToken?: string | number
  clientName?: string
}

export type Prepared =
  /** HTTP 层直接按 status 回（body 是不带结果的 JSON-RPC 错误） */
  | { type: 'reject'; status: number; body: JsonRpcResponse }
  | { type: 'notification'; method: string; params: Record<string, unknown> }
  | PreparedRequest

export type CallContext = {
  signal: AbortSignal
  /** 执行中的进度（只有请求带了 progressToken、而且走 SSE 回包时才真的发出去） */
  onProgress: (message: string) => void
  clientName?: string
}

/** 提示词 / 资源的取数结果：ok=false 时 message 说明原因，notFound = 没有这个提示词 / 资源 */
export type McpInternalResult = { ok: true; data: Record<string, unknown> } | { ok: false; message: string; notFound?: boolean }

export type McpBackend = {
  identity: ServerIdentity
  /** 每次握手时按当前设置拼（「自动执行」开关、长任务转后台的秒数会变） */
  instructions: () => string
  listTools: () => McpToolDescriptor[]
  isKnownTool: (name: string) => boolean
  callTool: (name: string, args: Record<string, unknown>, ctx: CallContext) => Promise<McpCallToolResult>
  /** 提示词 / 资源清单（技能、风格）；取不到（界面没开）时给 null，回空列表 */
  catalog: (ctx: CallContext) => Promise<McpCatalog | null>
  getPrompt: (name: string, args: Record<string, string>, ctx: CallContext) => Promise<McpInternalResult>
  readResource: (uri: string, ctx: CallContext) => Promise<McpInternalResult>
}

type JsonObject = Record<string, unknown>

function isRecord(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function errorResponse(id: RequestId | null, code: number, message: string, data?: unknown): JsonRpcResponse {
  return { jsonrpc: '2.0', id, error: data === undefined ? { code, message } : { code, message, data } }
}

function reject(status: number, id: RequestId | null, code: number, message: string, data?: unknown): Prepared {
  return { type: 'reject', status, body: errorResponse(id, code, message, data) }
}

/**
 * `Mcp-Name` / `Mcp-Param-*` 头的值：非 ASCII（中文工具名之类）按规范包成 `=?base64?…?=`。
 * 解不开就原样返回，让后面的比对去报不一致。
 */
export function decodeHeaderValue(value: string): string {
  const match = /^=\?base64\?(.*)\?=$/.exec(value)
  if (!match) return value
  try {
    return Buffer.from(match[1], 'base64').toString('utf8')
  } catch {
    return value
  }
}

function requestIdOf(value: unknown): RequestId | null {
  return typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)) ? value : null
}

/**
 * 校验一条消息，判出它是哪一代协议、是请求还是通知。
 * `header(name)` 取 HTTP 头（名字小写）。
 */
export function prepareMessage(body: unknown, header: (name: string) => string | undefined): Prepared {
  if (Array.isArray(body)) {
    // 批量请求只在 2025-03-26 里有过，之后的版本都删了；真实客户端基本不发
    return reject(400, null, RPC_ERROR.INVALID_REQUEST, '不支持 JSON-RPC 批量请求，请一条一条发')
  }
  if (!isRecord(body) || body.jsonrpc !== '2.0') {
    return reject(400, null, RPC_ERROR.INVALID_REQUEST, '不是合法的 JSON-RPC 2.0 消息')
  }
  const hasId = 'id' in body && body.id !== undefined
  const id = requestIdOf(body.id)
  if (typeof body.method !== 'string' || !body.method) {
    // 客户端发来的是响应：这个服务端从不向客户端发请求，收到响应说明对端出了错
    return reject(400, id, RPC_ERROR.INVALID_REQUEST, '这个服务端不接收 JSON-RPC 响应')
  }
  if (hasId && id === null) return reject(400, null, RPC_ERROR.INVALID_REQUEST, '请求 id 必须是字符串或数字')
  const method = body.method
  const params = isRecord(body.params) ? body.params : {}
  const meta = isRecord(params._meta) ? params._meta : {}
  const headerVersion = header('mcp-protocol-version')
  const metaVersion = typeof meta[META_VERSION] === 'string' ? (meta[META_VERSION] as string) : undefined
  const progressToken =
    typeof meta.progressToken === 'string' || typeof meta.progressToken === 'number' ? meta.progressToken : undefined

  // ── 新版：每个请求自带版本 ──
  if (metaVersion !== undefined) {
    if (!MODERN_VERSIONS.includes(metaVersion)) {
      return reject(400, id, RPC_ERROR.UNSUPPORTED_VERSION, `不支持协议版本 ${metaVersion}`, {
        supported: [...MODERN_VERSIONS],
        requested: metaVersion
      })
    }
    if (headerVersion !== metaVersion) {
      return reject(400, id, RPC_ERROR.HEADER_MISMATCH, 'MCP-Protocol-Version 头和 _meta 里的协议版本不一致')
    }
    if (!hasId) return { type: 'notification', method, params }
    const methodHeader = header('mcp-method')
    if (methodHeader !== method) return reject(400, id, RPC_ERROR.HEADER_MISMATCH, 'Mcp-Method 头缺失或和正文里的 method 不一致')
    if (method === 'tools/call' || method === 'prompts/get' || method === 'resources/read') {
      const expected = method === 'resources/read' ? params.uri : params.name
      const nameHeader = header('mcp-name')
      if (typeof expected !== 'string' || nameHeader === undefined || decodeHeaderValue(nameHeader) !== expected) {
        return reject(400, id, RPC_ERROR.HEADER_MISMATCH, 'Mcp-Name 头缺失或和正文不一致')
      }
    }
    if (!isRecord(meta[META_CAPABILITIES])) {
      return reject(400, id, RPC_ERROR.INVALID_PARAMS, `_meta 缺少必填的 ${META_CAPABILITIES}`)
    }
    const info = meta[META_CLIENT_INFO]
    return {
      type: 'request',
      era: 'modern',
      version: metaVersion,
      id: id as RequestId,
      method,
      params,
      progressToken,
      clientName: isRecord(info) && typeof info.name === 'string' ? info.name : undefined
    }
  }

  // ── 旧版：版本在 initialize 时协商过，之后的请求只在 HTTP 头里带 ──
  if (method !== 'initialize' && headerVersion !== undefined && !LEGACY_VERSIONS.includes(headerVersion)) {
    if (MODERN_VERSIONS.includes(headerVersion)) {
      return reject(400, id, RPC_ERROR.INVALID_PARAMS, `协议 ${headerVersion} 的请求必须在 _meta 里带 ${META_VERSION} 和 ${META_CAPABILITIES}`)
    }
    return reject(400, id, RPC_ERROR.UNSUPPORTED_VERSION, `不支持协议版本 ${headerVersion}`, {
      supported: [...SUPPORTED_VERSIONS],
      requested: headerVersion
    })
  }
  if (!hasId) return { type: 'notification', method, params }
  const clientInfo = method === 'initialize' && isRecord(params.clientInfo) ? params.clientInfo : undefined
  return {
    type: 'request',
    era: 'legacy',
    version: headerVersion ?? HEADERLESS_LEGACY_VERSION,
    id: id as RequestId,
    method,
    params,
    progressToken,
    clientName: clientInfo && typeof clientInfo.name === 'string' ? clientInfo.name : undefined
  }
}

/** 新版的结果：带 resultType 和服务端身份；列表类结果再带缓存提示 */
function finish(request: PreparedRequest, backend: McpBackend, result: JsonObject, cacheable = false): JsonRpcResponse {
  if (request.era === 'legacy') return { jsonrpc: '2.0', id: request.id, result }
  return {
    jsonrpc: '2.0',
    id: request.id,
    result: {
      ...result,
      ...(cacheable ? { ttlMs: LIST_TTL_MS, cacheScope: 'private' } : {}),
      resultType: 'complete',
      _meta: { [META_SERVER_INFO]: { name: backend.identity.name, version: backend.identity.version } }
    }
  }
}

/**
 * 能力声明。提示词 = 每个技能一条 + use_style（风格）；资源 = 技能工作流和引用 / 风格配方（kb-skill://）。
 * 工具清单变了（装 / 卸 / 开关插件、换清单模式）：旧版客户端开着 GET 推送流的，会收到 notifications/tools/list_changed（见 mcpServer.ts）；
 * 新版协议是无状态的，没有推送流，靠列表结果里的 ttlMs 过期重拉，所以那边不声明 listChanged。
 */
const BASE_CAPABILITIES = { prompts: { listChanged: false }, resources: { subscribe: false, listChanged: false } }
const LEGACY_CAPABILITIES = { tools: { listChanged: true }, ...BASE_CAPABILITIES }
const MODERN_CAPABILITIES = { tools: { listChanged: false }, ...BASE_CAPABILITIES }

function stringArgs(value: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!isRecord(value)) return out
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string') out[key] = item
    else if (typeof item === 'number' || typeof item === 'boolean') out[key] = String(item)
  }
  return out
}

/**
 * 执行一个已经校验过的请求。返回要回给客户端的 HTTP 状态和 JSON-RPC 响应。
 *
 * 新版协议里「没有这个方法」要回 404（客户端靠 404 + -32601 区分「方法不存在」和「这里不是 MCP 端点」）；
 * 旧版不能回 404 —— 旧版客户端把 404 理解成「会话过期」，会去重新 initialize 然后无限重试。
 */
export async function executeRequest(
  request: PreparedRequest,
  backend: McpBackend,
  ctx: CallContext
): Promise<{ status: number; body: JsonRpcResponse }> {
  const ok = (result: JsonObject, cacheable = false): { status: number; body: JsonRpcResponse } => ({
    status: 200,
    body: finish(request, backend, result, cacheable)
  })
  // 已经通过校验的请求出错按 JSON-RPC 惯例回 200 + error；规范硬性要求别的状态码的（版本、头不一致）在 prepareMessage 里就拦了
  const fail = (code: number, message: string, status = 200): { status: number; body: JsonRpcResponse } => ({
    status,
    body: errorResponse(request.id, code, message)
  })
  const { method, params } = request

  switch (method) {
    case 'initialize': {
      if (request.era === 'modern') return fail(RPC_ERROR.METHOD_NOT_FOUND, `协议 ${request.version} 没有 initialize，直接发请求即可`, 404)
      const requested = typeof params.protocolVersion === 'string' ? params.protocolVersion : ''
      // 客户端要的版本支持就照用，否则回我们支持的最新旧版，由客户端决定连不连
      const protocolVersion = LEGACY_VERSIONS.includes(requested) ? requested : LEGACY_VERSIONS[0]
      return ok({
        protocolVersion,
        capabilities: LEGACY_CAPABILITIES,
        serverInfo: { ...backend.identity },
        instructions: backend.instructions()
      })
    }
    case 'server/discover':
      return ok(
        { supportedVersions: [...SUPPORTED_VERSIONS], capabilities: MODERN_CAPABILITIES, instructions: backend.instructions() },
        true
      )
    case 'ping':
      return ok({})
    case 'tools/list':
      return ok({ tools: backend.listTools() }, true)
    case 'tools/call': {
      const name = typeof params.name === 'string' ? params.name : ''
      if (!name) return fail(RPC_ERROR.INVALID_PARAMS, 'tools/call 缺少 name')
      if (!backend.isKnownTool(name)) return fail(RPC_ERROR.INVALID_PARAMS, `没有这个工具：${name}（用 tools/list 看可用工具）`)
      const args = params.arguments === undefined || params.arguments === null ? {} : params.arguments
      if (!isRecord(args)) return fail(RPC_ERROR.INVALID_PARAMS, 'arguments 必须是对象')
      try {
        const result = await backend.callTool(name, args, ctx)
        return ok({ ...result })
      } catch (error) {
        return fail(RPC_ERROR.INTERNAL, `工具 ${name} 执行出错：${error instanceof Error ? error.message : String(error)}`)
      }
    }
    // 提示词 / 资源：内容在界面那边（技能和风格随插件变），界面没开时回空列表（比报错安静）
    case 'resources/list':
      return ok({ resources: (await backend.catalog(ctx))?.resources ?? [] }, true)
    case 'resources/templates/list':
      return ok({ resourceTemplates: (await backend.catalog(ctx))?.resourceTemplates ?? [] }, true)
    case 'prompts/list':
      return ok({ prompts: (await backend.catalog(ctx))?.prompts ?? [] }, true)
    case 'prompts/get': {
      const name = typeof params.name === 'string' ? params.name : ''
      if (!name) return fail(RPC_ERROR.INVALID_PARAMS, 'prompts/get 缺少 name')
      const got = await backend.getPrompt(name, stringArgs(params.arguments), ctx)
      return got.ok ? ok(got.data) : fail(got.notFound ? RPC_ERROR.INVALID_PARAMS : RPC_ERROR.INTERNAL, got.message)
    }
    case 'resources/read': {
      const uri = typeof params.uri === 'string' ? params.uri : ''
      if (!uri) return fail(RPC_ERROR.INVALID_PARAMS, 'resources/read 缺少 uri')
      const got = await backend.readResource(uri, ctx)
      return got.ok ? ok(got.data) : fail(got.notFound ? RPC_ERROR.RESOURCE_NOT_FOUND : RPC_ERROR.INTERNAL, got.message)
    }
    case 'logging/setLevel':
      return ok({})
    default:
      return fail(RPC_ERROR.METHOD_NOT_FOUND, `不支持的方法：${method}`, request.era === 'modern' ? 404 : 200)
  }
}
