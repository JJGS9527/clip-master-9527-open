import { createHmac } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, safeStorage } from 'electron'
import {
  API_PROVIDER_IDS,
  API_PROVIDERS,
  FALLBACK_MODELS,
  LOCAL_PROVIDER_IDS,
  SECRET_FIELD_KEYS,
  createDefaultApiSettings,
  emptyProviderConfig,
  expandLibRoot,
  LIB_ROOT_TOKEN,
  inferModelKind,
  isLocalProvider,
  mergeApiSettings,
  mergeLiveAndCatalog,
  normalizeModel,
  providerConfigured,
  qwenDashScopeBase,
  type ApiModelInfo,
  type ApiModelListResult,
  type ApiProviderId,
  type ApiSettings,
  type ApiTestResult
} from '../shared/apiSettings'
import { downloadLocalModel } from './localModelDownload'
import { listLocalModels, resolveLibRoot, testLocalProvider } from './localRuntime'
import type { LocalModelDownloadProgress } from '../shared/localModelPacks'
import { mainCount, mainError, mainLog, mainSpan, registerDiagnosticsSection } from './fileLog'
import { httpLogged } from './runLog'

type EncodedField = string | { enc: string }

type DiskSettings = {
  version: 1
  defaultProvider: ApiProviderId
  providers: Record<
    string,
    {
      enabled: boolean
      fields: Record<string, EncodedField>
      models?: ApiModelInfo[]
      modelsFetchedAt?: string
      modelsSource?: 'live' | 'catalog'
    }
  >
}

function settingsPath(): string {
  return join(app.getPath('userData'), 'api-settings.json')
}

let encryptionWarned = false
/** 本次会话里有多少个密钥字段解密失败。>0 表示用户的密钥实际已经丢了。 */
let decryptFailures = 0

function encodeSecret(value: string): EncodedField {
  if (!value) return ''
  if (!safeStorage.isEncryptionAvailable()) {
    if (!encryptionWarned) {
      encryptionWarned = true
      // 系统密钥链不可用时密钥是明文落盘的，这是安全相关的事实，必须留痕
      mainLog('apiSettings', 'warn', '系统加密不可用，API 密钥将以明文保存在 api-settings.json')
      mainCount('apiSettings.encryptionUnavailable')
    }
    return value
  }
  try {
    return { enc: safeStorage.encryptString(value).toString('base64') }
  } catch (error) {
    // 加密失败时退回明文，否则密钥直接丢；但必须让用户知道
    mainError('apiSettings', '密钥加密失败，退回明文保存', error)
    mainCount('apiSettings.encryptFailed')
    return value
  }
}

function decodeSecret(value: EncodedField | undefined, fieldKey?: string): string {
  if (!value) return ''
  if (typeof value === 'string') return value
  if (!value.enc) return ''
  try {
    return safeStorage.decryptString(Buffer.from(value.enc, 'base64'))
  } catch (error) {
    // 换机器/换系统账户后密钥链解不开旧密文 —— 用户看到的是「请先填写密钥」，
    // 明明填过。这条日志是唯一能说清真相的地方。
    decryptFailures += 1
    mainCount('apiSettings.decryptFailed')
    mainError('apiSettings', '密钥解密失败，该字段会被当成未填写', error, {
      字段: fieldKey,
      密文长度: value.enc.length,
      提示: '系统密钥链变了（换机器/换系统账户/重装系统），需要重新填写密钥'
    })
    return ''
  }
}

function toDisk(settings: ApiSettings): DiskSettings {
  const providers: DiskSettings['providers'] = {}
  for (const id of API_PROVIDER_IDS) {
    const config = settings.providers[id]
    const fields: Record<string, EncodedField> = {}
    for (const [key, value] of Object.entries(config.fields)) {
      fields[key] = SECRET_FIELD_KEYS.has(key) ? encodeSecret(value) : value
    }
    providers[id] = {
      enabled: config.enabled,
      fields,
      models: config.models,
      modelsFetchedAt: config.modelsFetchedAt,
      modelsSource: config.modelsSource
    }
  }
  return { version: 1, defaultProvider: settings.defaultProvider, providers }
}

function fromDisk(raw: DiskSettings): ApiSettings {
  const decoded: Partial<ApiSettings> = {
    version: 1,
    defaultProvider: raw.defaultProvider,
    providers: {} as ApiSettings['providers']
  }
  for (const id of API_PROVIDER_IDS) {
    const incoming = raw.providers?.[id]
    const fields: Record<string, string> = {}
    if (incoming?.fields) {
      for (const [key, value] of Object.entries(incoming.fields)) {
        fields[key] = SECRET_FIELD_KEYS.has(key)
          ? decodeSecret(value, `${id}.${key}`)
          : typeof value === 'string'
            ? value
            : ''
      }
    }
    decoded.providers![id] = {
      enabled: Boolean(incoming?.enabled),
      fields,
      models: incoming?.models ?? [],
      modelsFetchedAt: incoming?.modelsFetchedAt,
      modelsSource: incoming?.modelsSource
    }
  }
  return mergeApiSettings(decoded)
}

/**
 * 把本地引擎字段里的 `{LIB}` 占位符换成这台机器上真实的库根目录。
 *
 * 为什么必须在主进程做：`shared/apiSettings.ts` 的 `DEFAULT_FIELDS` 不是提示文案，
 * 而是**首次启动就会被当成实际值使用**的默认路径。原来它们是写死的
 * 开发机绝对路径，换一台机器就找不到对应的库，
 * 语音识别 / 抠像 / 出图 / 配乐全部不可用，而界面只说「模型找不到」。
 *
 * 现在默认值存成 `{LIB}\...`，由这里用 `resolveLibRoot()` 的结果展开。
 * 用户自己填过的绝对路径不含占位符，原样通过。
 *
 * 内存里展开，保存时把仍等于本机默认值的路径还原成占位符。
 */
function withLibRoot(settings: ApiSettings): ApiSettings {
  let libRoot = ''
  try {
    libRoot = resolveLibRoot()
  } catch (error) {
    mainError('apiSettings', '库根目录解析失败，本地引擎路径里的 {LIB} 无法展开', error)
    return settings
  }
  if (!libRoot) return settings
  const expanded: string[] = []
  const defaults = createDefaultApiSettings()
  const fellBack: Array<{ 厂商: string; 字段: string; 原路径: string; 改用: string }> = []
  for (const id of LOCAL_PROVIDER_IDS) {
    const config = settings.providers[id]
    if (!config) continue
    let next = expandLibRoot(config.fields, libRoot)
    /**
     * 存着的绝对路径在这台电脑上不存在（设置文件从别的电脑拷来、换了盘符、以前装在别处）：
     * 退回本机的默认位置（库根目录下），不然转写 / 配音 / 抠像会一直报「找不到」。
     * 只换「目录 / 可执行文件」这类字段；默认值本身也找不到可执行文件时不换（保留用户的，界面照样提示）。
     */
    const def = expandLibRoot(defaults.providers[id]?.fields ?? {}, libRoot)
    for (const [key, value] of Object.entries(next)) {
      if (!/(Dir|Path)$/.test(key) || typeof value !== 'string' || !value.trim()) continue
      if (!/^[a-zA-Z]:[\\/]|^\\\\/.test(value) || existsSync(value)) continue
      const want = def[key]
      if (!want || want === value || want.includes(LIB_ROOT_TOKEN)) continue
      if (/Path$/.test(key) && !existsSync(want)) continue
      if (next === config.fields) next = { ...next }
      next[key] = want
      fellBack.push({ 厂商: id, 字段: key, 原路径: value, 改用: want })
    }
    if (next !== config.fields) {
      config.fields = next
      expanded.push(id)
    }
  }
  if (fellBack.length) mainLog('apiSettings', 'warn', '存着的本机路径在这台电脑上不存在，已退回默认位置', { 库根目录: libRoot, 明细: fellBack })
  if (expanded.length) {
    mainLog('apiSettings', 'info', '本地引擎路径里的 {LIB} 已按本机库目录展开', {
      库根目录: libRoot,
      涉及厂商: expanded
    })
  }
  return settings
}

async function refreshLocalModels(settings: ApiSettings): Promise<ApiSettings> {
  for (const id of LOCAL_PROVIDER_IDS) {
    try {
      const listed = await listLocalModels(id, settings.providers[id].fields)
      settings.providers[id].models = listed.models
      settings.providers[id].modelsFetchedAt = listed.fetchedAt
      settings.providers[id].modelsSource = listed.source
    } catch (error) {
      // 保留已存目录，扫描失败不影响加载 —— 但「模型列表为什么是旧的」要能查到
      mainCount('apiSettings.localScanFailed')
      mainError('apiSettings', '本地模型扫描失败，沿用上次的列表', error, { provider: id })
    }
  }
  return settings
}

export async function loadApiSettings(): Promise<ApiSettings> {
  const path = settingsPath()
  if (!existsSync(path)) {
    mainLog('apiSettings', 'info', '配置文件不存在，使用默认配置', { path })
    return refreshLocalModels(withLibRoot(createDefaultApiSettings()))
  }
  try {
    const text = await readFile(path, 'utf8')
    const raw = JSON.parse(text) as DiskSettings
    const settings = fromDisk(raw)
    const configured = API_PROVIDER_IDS.filter((id) =>
      providerConfigured(id, settings.providers[id])
    )
    mainLog('apiSettings', 'info', '配置已加载', {
      path,
      字节: text.length,
      默认厂商: settings.defaultProvider,
      已配置厂商: configured,
      解密失败字段数: decryptFailures
    })
    return refreshLocalModels(withLibRoot(settings))
  } catch (error) {
    // 这里退回默认配置意味着用户「所有 API 配置都不见了」。
    // 原来是静默的，用户只会以为软件把设置弄丢了，无从追查。
    mainCount('apiSettings.loadFailed')
    mainError('apiSettings', '配置文件损坏或不可读，已退回默认配置（用户会看到配置全部丢失）', error, {
      path
    })
    return refreshLocalModels(withLibRoot(createDefaultApiSettings()))
  }
}

export async function saveApiSettings(input: unknown): Promise<ApiSettings> {
  const settings = mergeApiSettings(input)
  const libRoot = resolveLibRoot()
  for (const id of LOCAL_PROVIDER_IDS) {
    const defaults = emptyProviderConfig(id).fields
    const expanded = expandLibRoot(defaults, libRoot)
    const fields = settings.providers[id].fields
    for (const [key, value] of Object.entries(defaults)) {
      if (value !== expanded[key] && fields[key] === expanded[key]) fields[key] = value
    }
  }
  const path = settingsPath()
  const body = JSON.stringify(toDisk(settings), null, 2)
  try {
    await writeFile(path, body, 'utf8')
    mainLog('apiSettings', 'info', '配置已保存', {
      path,
      字节: body.length,
      默认厂商: settings.defaultProvider,
      已启用厂商: API_PROVIDER_IDS.filter((id) => settings.providers[id].enabled)
    })
  } catch (error) {
    // 保存失败但函数照样返回 settings，界面会显示「已保存」——必须报出来
    mainCount('apiSettings.saveFailed')
    mainError('apiSettings', '配置写入失败，本次修改不会持久化', error, { path })
    throw error
  }
  return withLibRoot(settings)
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '')
}

function joinUrl(base: string, path: string): string {
  return `${trimSlash(base)}${path.startsWith('/') ? path : `/${path}`}`
}

function klingJwt(accessKey: string, secretKey: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const payload = Buffer.from(JSON.stringify({ iss: accessKey, exp: now + 1800, nbf: now - 5 })).toString('base64url')
  const sig = createHmac('sha256', secretKey).update(`${header}.${payload}`).digest('base64url')
  return `${header}.${payload}.${sig}`
}

/**
 * 统一走 httpLogged：URL、状态码、耗时、失败原因都会落盘（密钥自动脱敏）。
 * 网络层失败原来会以异常形式冒到最外层的 catch，只剩一句 message。
 */
async function fetchJson(
  url: string,
  headers: Record<string, string>,
  cat = 'apiSettings'
): Promise<{ status: number; body: string }> {
  const result = await httpLogged(cat, url, { method: 'GET', headers, timeoutMs: 60_000 })
  if (result.networkError) {
    // 保持原来的「抛异常」语义，但堆栈与上下文已经在 httpLogged 里记好了
    throw new Error(result.networkError)
  }
  return { status: result.status, body: result.text }
}

function summarizeError(status: number, body: string): string {
  const slice = body.replace(/\s+/g, ' ').trim().slice(0, 180)
  if (status === 401 || status === 403) return slice || '鉴权失败，请检查密钥'
  if (status === 404) return slice || '接口不存在，请检查 Base URL'
  if (status >= 500) return slice || `服务端错误 ${status}`
  return slice || `请求失败 ${status}`
}

export async function testApiProvider(id: ApiProviderId, draft?: unknown): Promise<ApiTestResult> {
  const result = await mainSpan(
    `apiSettings:test:${id}`,
    () => testApiProviderInner(id, draft),
    { slowMs: 30_000, data: { provider: id } }
  )
  // 「测试连接」的结论用户经常只看弹窗，日志里必须有一份可回溯的
  mainLog('apiSettings:test', result.ok ? 'info' : 'warn', result.ok ? '连接测试通过' : '连接测试失败', {
    provider: id,
    使用草稿: Boolean(draft),
    message: result.message
  })
  if (!result.ok) mainCount(`apiSettings.test.${id}.failed`)
  return result
}

async function testApiProviderInner(id: ApiProviderId, draft?: unknown): Promise<ApiTestResult> {
  const settings = draft ? withLibRoot(mergeApiSettings(draft)) : await loadApiSettings()
  const config = settings.providers[id]
  const def = API_PROVIDERS.find((item) => item.id === id)
  if (!def) {
    mainLog('apiSettings:test', 'warn', '未知厂商 id', { provider: id })
    return { ok: false, message: '未知厂商' }
  }
  if (!providerConfigured(id, config)) {
    // 配了却提示没配 → 十有八九是上面的密钥解密失败，这里把两件事关联起来
    mainLog('apiSettings:test', 'warn', '厂商必填项不完整', {
      provider: id,
      本地厂商: isLocalProvider(id),
      本次会话解密失败数: decryptFailures,
      提示: decryptFailures > 0 ? '有密钥解密失败，很可能是密钥链失效导致的「假未填写」' : undefined
    })
    return { ok: false, message: isLocalProvider(id) ? '请先填写模型目录' : '请先填写必填密钥并保存' }
  }

  const fields = config.fields
  try {
    if (isLocalProvider(id)) {
      return testLocalProvider(id, fields)
    }

    if (id === 'kling') {
      const token = klingJwt(fields.accessKey, fields.secretKey)
      const url = joinUrl(fields.baseUrl || 'https://api-beijing.klingai.com', '/v1/videos/text2video')
      const { status, body } = await fetchJson(url, { Authorization: `Bearer ${token}` })
      if (status === 401 || status === 403) return { ok: false, message: summarizeError(status, body) }
      return { ok: true, message: '可灵 JWT 鉴权通过' }
    }

    if (id === 'claude') {
      const url = joinUrl(fields.baseUrl || 'https://api.anthropic.com', '/v1/models')
      const { status, body } = await fetchJson(url, {
        'x-api-key': fields.apiKey,
        'anthropic-version': fields.anthropicVersion || '2023-06-01'
      })
      if (!status.toString().startsWith('2')) return { ok: false, message: summarizeError(status, body) }
      return { ok: true, message: 'Claude 模型列表读取成功' }
    }

    if (id === 'gemini') {
      const url = `${joinUrl(fields.baseUrl || 'https://generativelanguage.googleapis.com/v1beta', '/models')}?pageSize=1`
      const { status, body } = await fetchJson(url, { 'x-goog-api-key': fields.apiKey })
      if (!status.toString().startsWith('2')) return { ok: false, message: summarizeError(status, body) }
      return { ok: true, message: 'Gemini 模型列表读取成功' }
    }

    // MiniMax 只填了 Token Plan Key 也算配好了（见 providerConfigured），测连通性用它
    const bearer = id === 'minimax' ? fields.apiKey || fields.tokenPlanKey || '' : fields.apiKey
    const modelsUrl =
      id === 'qwen'
        ? joinUrl(qwenDashScopeBase(fields.region || 'beijing', fields.workspaceId || ''), '/models?page_no=1&page_size=20')
        : id === 'deepseek'
          ? joinUrl(fields.openaiBaseUrl || 'https://api.deepseek.com', '/models')
          : id === 'mimo'
            ? joinUrl(fields.openaiBaseUrl || 'https://api.xiaomimimo.com/v1', '/models')
            : id === 'minimax'
              ? joinUrl(fields.openaiBaseUrl || 'https://api.minimaxi.com/v1', '/models')
              : id === 'glm'
                ? joinUrl(fields.baseUrl || 'https://open.bigmodel.cn/api/paas/v4', '/models')
                : id === 'doubao'
                  ? joinUrl(fields.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3', '/models')
                  : joinUrl(fields.baseUrl || fields.openaiBaseUrl || '', '/models')

    const headers: Record<string, string> = { Authorization: `Bearer ${bearer}` }
    if (id === 'openai') {
      if (fields.organization) headers['OpenAI-Organization'] = fields.organization
      if (fields.project) headers['OpenAI-Project'] = fields.project
    }

    const { status, body } = await fetchJson(modelsUrl, headers)
    if (!status.toString().startsWith('2')) return { ok: false, message: summarizeError(status, body) }
    return { ok: true, message: `${def.name} 连接成功` }
  } catch (error) {
    mainError('apiSettings:test', '连接测试抛出异常', error, { provider: id })
    return { ok: false, message: error instanceof Error ? error.message : '网络请求失败' }
  }
}

function pickStr(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function asRecordArray(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
}

function extractModels(json: unknown): ApiModelInfo[] {
  if (!json || typeof json !== 'object') return []
  const root = json as Record<string, unknown>
  const buckets = [
    asRecordArray(root.data),
    asRecordArray(root.models),
    asRecordArray(root.items),
    asRecordArray(root.result),
    asRecordArray((root.data as Record<string, unknown> | undefined)?.models),
    asRecordArray((root.data as Record<string, unknown> | undefined)?.items),
    asRecordArray((root.result as Record<string, unknown> | undefined)?.models)
  ]
  const seen = new Set<string>()
  const models: ApiModelInfo[] = []
  for (const bucket of buckets) {
    for (const item of bucket) {
      const raw = pickStr(item, ['id', 'model', 'model_id', 'modelId', 'model_name', 'name'])
      const id = raw.replace(/^models\//, '')
      if (!id || seen.has(id)) continue
      seen.add(id)
      models.push(
        normalizeModel({
          id,
          name: pickStr(item, ['display_name', 'displayName', 'name', 'title']) || id,
          kind: inferModelKind(id),
          ownedBy: pickStr(item, ['owned_by', 'ownedBy', 'provider', 'author']) || undefined
        })
      )
    }
  }
  return models
}

function catalogResult(id: ApiProviderId, message: string): ApiModelListResult {
  return {
    ok: true,
    message,
    source: 'catalog',
    fetchedAt: new Date().toISOString(),
    /**
     * 这里必须过 `normalizeModel`，原来是 `{ ...item }` 浅拷贝。
     *
     * 差别在 `vision` 这类**推断出来的**字段上：内置目录里不是每条都手工标了
     * 能不能看图，靠 `normalizeModel` 里的 `inferVision` 补。而这条路径是
     * 「没填密钥」「拉取失败回退」时的出口 —— 也就是相当常见的那条 ——
     * 浅拷贝会让推断整个跳过，于是同一个模型在「拉过在线列表」和「没拉过」
     * 两种状态下能力标记不一样，界面上的 👁 和红字提示跟着飘。
     */
    models: FALLBACK_MODELS[id].map((item) => normalizeModel(item))
  }
}

function withCatalog(id: ApiProviderId, live: ApiModelInfo[], liveNote: string): ApiModelListResult {
  const models = mergeLiveAndCatalog(live, FALLBACK_MODELS[id])
  const extra = models.length - live.length
  const message =
    extra > 0
      ? `${liveNote}，并补齐文档中的图像 / 视频 / 语音等 ${extra} 个模型，共 ${models.length} 个`
      : `${liveNote}，共 ${models.length} 个模型`
  return {
    ok: true,
    message,
    source: 'live',
    fetchedAt: new Date().toISOString(),
    models
  }
}

async function fetchClaudeModels(baseUrl: string, apiKey: string, version: string): Promise<ApiModelInfo[]> {
  const models: ApiModelInfo[] = []
  let after = ''
  for (let page = 0; page < 8; page += 1) {
    const url = joinUrl(baseUrl, `/v1/models?limit=100${after ? `&after_id=${encodeURIComponent(after)}` : ''}`)
    const { status, body } = await fetchJson(url, {
      'x-api-key': apiKey,
      'anthropic-version': version || '2023-06-01'
    })
    if (!status.toString().startsWith('2')) throw new Error(summarizeError(status, body))
    const json = JSON.parse(body) as { data?: unknown; has_more?: boolean; last_id?: string }
    const pageModels = extractModels(json)
    models.push(...pageModels)
    if (!json.has_more || !json.last_id) break
    after = json.last_id
  }
  return models
}

async function fetchQwenModels(baseUrl: string, apiKey: string): Promise<ApiModelInfo[]> {
  const models: ApiModelInfo[] = []
  for (let page = 1; page <= 20; page += 1) {
    const url = `${trimSlash(baseUrl)}/models?page_no=${page}&page_size=100`
    const { status, body } = await fetchJson(url, {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    })
    if (!status.toString().startsWith('2')) throw new Error(summarizeError(status, body))
    const json = JSON.parse(body) as unknown
    const pageModels = extractModels(json)
    models.push(...pageModels)
    if (pageModels.length < 100) break
  }
  return models
}

async function fetchGeminiModels(baseUrl: string, apiKey: string): Promise<ApiModelInfo[]> {
  const models: ApiModelInfo[] = []
  let pageToken = ''
  for (let page = 0; page < 20; page += 1) {
    const query = new URLSearchParams({ pageSize: '60' })
    if (pageToken) query.set('pageToken', pageToken)
    const url = `${joinUrl(baseUrl, '/models')}?${query.toString()}`
    const { status, body } = await fetchJson(url, { 'x-goog-api-key': apiKey })
    if (!status.toString().startsWith('2')) throw new Error(summarizeError(status, body))
    const json = JSON.parse(body) as { models?: unknown; nextPageToken?: string }
    models.push(...extractModels(json))
    if (!json.nextPageToken) break
    pageToken = json.nextPageToken
  }
  return models
}

export async function listApiModels(id: ApiProviderId, draft?: unknown): Promise<ApiModelListResult> {
  const settings = draft ? withLibRoot(mergeApiSettings(draft)) : await loadApiSettings()
  const config = settings.providers[id]
  const def = API_PROVIDERS.find((item) => item.id === id)
  if (!def) return { ok: false, message: '未知厂商', source: 'catalog', fetchedAt: '', models: [] }

  if (isLocalProvider(id)) {
    return listLocalModels(id, config.fields)
  }

  if (id === 'kling') {
    return catalogResult(id, '可灵没有公开的列出模型接口，已写入官网文档中的模型名')
  }

  if (!providerConfigured(id, config)) {
    return catalogResult(id, '未填写密钥，已载入官网文档目录。填好密钥后再拉取账号可用模型')
  }

  const fields = config.fields
  try {
    let models: ApiModelInfo[] = []
    if (id === 'claude') {
      models = await fetchClaudeModels(
        fields.baseUrl || 'https://api.anthropic.com',
        fields.apiKey,
        fields.anthropicVersion || '2023-06-01'
      )
    } else if (id === 'qwen') {
      models = await fetchQwenModels(qwenDashScopeBase(fields.region || 'beijing', fields.workspaceId || ''), fields.apiKey)
    } else if (id === 'gemini') {
      models = await fetchGeminiModels(
        fields.baseUrl || 'https://generativelanguage.googleapis.com/v1beta',
        fields.apiKey
      )
    } else {
      const modelsUrl =
        id === 'deepseek'
          ? joinUrl(fields.openaiBaseUrl || 'https://api.deepseek.com', '/models')
          : id === 'mimo'
            ? joinUrl(fields.openaiBaseUrl || 'https://api.xiaomimimo.com/v1', '/models')
            : id === 'minimax'
              ? joinUrl(fields.openaiBaseUrl || 'https://api.minimaxi.com/v1', '/models')
              : id === 'glm'
                ? joinUrl(fields.baseUrl || 'https://open.bigmodel.cn/api/paas/v4', '/models')
                : id === 'doubao'
                  ? joinUrl(fields.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3', '/models')
                  : joinUrl(fields.baseUrl || fields.openaiBaseUrl || '', '/models')
      const headers: Record<string, string> = {
        Authorization: `Bearer ${id === 'minimax' ? fields.apiKey || fields.tokenPlanKey || '' : fields.apiKey}`
      }
      if (id === 'openai') {
        if (fields.organization) headers['OpenAI-Organization'] = fields.organization
        if (fields.project) headers['OpenAI-Project'] = fields.project
      }
      const { status, body } = await fetchJson(modelsUrl, headers)
      if (!status.toString().startsWith('2')) {
        if (id === 'minimax') return catalogResult(id, `接口不可用，已回退官网目录：${summarizeError(status, body)}`)
        throw new Error(summarizeError(status, body))
      }
      models = extractModels(JSON.parse(body) as unknown)
    }

    if (id === 'grok') {
      const extraUrls = ['/image-generation-models', '/video-generation-models']
      for (const path of extraUrls) {
        const extraUrl = joinUrl(fields.baseUrl || 'https://api.x.ai/v1', path)
        const extra = await fetchJson(extraUrl, { Authorization: `Bearer ${fields.apiKey}` })
        if (extra.status.toString().startsWith('2')) {
          models.push(...extractModels(JSON.parse(extra.body) as unknown))
        }
      }
    }

    const unique = new Map<string, ApiModelInfo>()
    for (const model of models) unique.set(model.id, normalizeModel(model))
    const list = [...unique.values()]
    if (!list.length) {
      // 接口 2xx 但一个模型都没解析出来 → 通常是返回结构变了，extractModels 没覆盖
      mainCount('apiSettings.models.emptyLive')
      mainLog('apiSettings:models', 'warn', '接口返回成功但没解析出模型，已回退官网目录', {
        provider: id,
        原始条数: models.length
      })
      return catalogResult(id, `${def.name} 接口没有返回模型，已回退官网文档目录`)
    }
    mainLog('apiSettings:models', 'info', '模型列表已拉取', {
      provider: id,
      账号可见: list.length,
      前若干: list.slice(0, 12).map((item) => item.id)
    })
    return withCatalog(id, list, `已从官网接口拉取 ${list.length} 个账号可见模型`)
  } catch (error) {
    mainCount(`apiSettings.models.${id}.failed`)
    mainError('apiSettings:models', '拉取模型列表失败，已回退官网文档目录', error, { provider: id })
    const fallback = catalogResult(id, error instanceof Error ? error.message : '拉取失败')
    return { ...fallback, ok: false, message: `${fallback.message}，已回退官网文档目录` }
  }
}

registerDiagnosticsSection('API 配置', () => {
  const lines: string[] = []
  lines.push(`配置文件 ${settingsPath()} 存在=${existsSync(settingsPath())}`)
  lines.push(`系统加密可用=${safeStorage.isEncryptionAvailable()}  本次会话密钥解密失败=${decryptFailures}`)
  if (decryptFailures > 0) {
    lines.push('  ⚠ 有密钥解密失败：界面会显示「未填写密钥」，实际是密钥链失效，需要重新填写')
  }
  return lines.join('\n')
})

export async function downloadApiModel(
  id: ApiProviderId,
  modelId: string,
  draft?: unknown,
  onProgress?: (progress: LocalModelDownloadProgress) => void
) {
  const settings = draft ? withLibRoot(mergeApiSettings(draft)) : await loadApiSettings()
  if (!isLocalProvider(id)) {
    return { ok: false, message: '云端厂商不用本机下载', source: 'catalog' as const, fetchedAt: '', models: [] }
  }
  return downloadLocalModel(id, modelId, settings.providers[id].fields, onProgress)
}
