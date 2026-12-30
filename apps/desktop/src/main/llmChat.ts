import {
  deepseekModelAlias,
  FALLBACK_MODELS,
  isLocalProvider,
  kimiModelAlias,
  mimoModelAlias,
  modelsOfKind,
  providerConfigured,
  qwenOpenAiBase,
  type ApiProviderId,
  type ApiSettings
} from '../shared/apiSettings'
import type {
  AgentAudioPart,
  AgentChatMessage,
  AgentChatRequest,
  AgentChatResult,
  AgentCitation,
  AgentToolCall,
  AgentToolDef,
  AgentVideoPart
} from '../shared/agentChat'
import type { ThinkingEffort } from '../shared/thinking'
import { providerAcceptsAudio, providerAcceptsVideo } from '../shared/visionVideo'
import { parseToolArgs } from '../shared/toolArgs'
import { mainCount, mainLog } from './fileLog'
import { loadApiSettings } from './apiSettingsStore'
import { withModel } from './modelResources'
import { llamaDefaultModel, prepareLlama } from './llamaChat'

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '')
}

export function joinUrl(base: string, path: string): string {
  return `${trimSlash(base)}${path.startsWith('/') ? path : `/${path}`}`
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

export function summarizeError(status: number, body: string): string {
  const slice = body.replace(/\s+/g, ' ').trim().slice(0, 220)
  if (status === 401 || status === 403) return slice || '鉴权失败，请检查 API Key'
  if (status === 404) return slice || '接口不存在，请检查 Base URL 和模型 ID'
  if (status >= 500) return slice || `服务端错误 ${status}`
  return slice || `请求失败 ${status}`
}

/** 非流式请求的整体超时：没开思考（或别家）时 */
const CHAT_TIMEOUT_MS = 120_000
/** 非流式请求的整体超时：MiMo / DeepSeek 开着深度思考时 */
const CHAT_THINKING_TIMEOUT_MS = 300_000
/** 豆包非流式 + 深度思考：照《深度思考》的建议给 30 分钟 */
const DOUBAO_THINKING_TIMEOUT_MS = 1_800_000
/** 本机 llama 非流式 */
const LOCAL_CHAT_TIMEOUT_MS = 600_000

/**
 * 非流式对话请求（`agent:chat`：审片、听音频、镜头切分、B-roll 编排、故事板拆解、查资料）等多久算超时（毫秒）。
 *
 * 非流式请求在拿到整包回复之前没有任何「还活着」的信号（流式那边靠首字节 / 断档两个看门狗，
 * 见 llmChatStream），只能给一个总时长。原来一律 120 秒，而 MiMo / DeepSeek 默认开着深度思考：
 * 日志里 4 次审片 74–122 秒，其中 2 次撞上 120 秒白跑，钱照花、模型再原样重调一次。
 * - 这两家没显式关思考：300 秒（想得久的一次性调用也等得到结果）；
 * - 关了思考，或者别家（思考参数没接，按原来的口径）：120 秒；
 * - 请求体大（几百张截图、整段音频）再按上传量加时：每 50KB 加 1 秒、最多加 180 秒，和流式的首字节超时同一个口径。
 */
export function chatTimeoutMs(id: ApiProviderId, thinking: boolean | undefined, bodyChars: number, model = ''): number {
  const thinks = chatThinks(id, thinking, model)
  /**
   * 豆包《深度思考》：非流式 + 深度思考「推荐将 timeout 设置为 30 分钟以上」（lite 260428 的思考摘要还会拉长包间延迟）。
   * 别家照原来的 300 秒。
   */
  // 本机 llama：不花钱，显卡被别的程序（出图、配音）占着时一秒只出几个字，一次写十几镜分镜要好几分钟，给 10 分钟
  const base = id === 'llama' ? LOCAL_CHAT_TIMEOUT_MS : thinks ? (id === 'doubao' ? DOUBAO_THINKING_TIMEOUT_MS : CHAT_THINKING_TIMEOUT_MS) : CHAT_TIMEOUT_MS
  return base + Math.min(180_000, Math.floor(Math.max(0, bodyChars) / 50_000) * 1000)
}

/**
 * 这次非流式请求会不会想（超时口径、日志、超时提示都按它来）。
 *
 * MiMo / DeepSeek / 豆包 / Kimi K2.6 / MiniMax M3 默认开思考，显式关了才不想；
 * Kimi K3、K2.7 Code、MiniMax M2.x 的思考关不掉，怎么传都在想；千问非流式一律关（见 vendorThinking）。
 */
export function chatThinks(id: ApiProviderId, thinking: boolean | undefined, model = ''): boolean {
  const m = model.toLowerCase()
  if (id === 'kimi' && /^kimi-k(3|2\.7-code)/.test(m)) return true
  if (id === 'minimax' && m && !/^minimax-m3/.test(m)) return true
  if (id === 'mimo' || id === 'deepseek' || id === 'doubao' || id === 'kimi' || id === 'minimax') return thinking !== false
  return false
}

/** 非流式请求超时（AbortSignal.timeout 触发）。单独一类，好在 runAgentChat 里换成看得懂的中文 */
class ChatTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`模型 ${Math.round(timeoutMs / 1000)} 秒没有返回结果（请求超时）`)
    this.name = 'ChatTimeoutError'
  }
}

/**
 * fetch 被超时信号打断时抛的是 DOMException（TimeoutError；读响应体时可能是 AbortError）。
 * 按 name 认，不靠 instanceof：DOMException 是不是 Error 的子类各运行时不一样。
 */
function isAbortLike(error: unknown): boolean {
  const name = error && typeof error === 'object' ? (error as { name?: unknown }).name : undefined
  return name === 'TimeoutError' || name === 'AbortError'
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  /** 按请求体大小（字符数）给超时，见 chatTimeoutMs */
  timeoutFor: (bodyChars: number) => number
): Promise<{ status: number; json: unknown; text: string }> {
  const payload = JSON.stringify(body)
  const timeoutMs = timeoutFor(payload.length)
  let status = 0
  let text = ''
  try {
    // 超时信号同时管着读响应体：服务端回了头、正文迟迟不来也算超时
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: payload,
      signal: AbortSignal.timeout(timeoutMs)
    })
    status = response.status
    text = await response.text()
  } catch (error) {
    if (isAbortLike(error)) throw new ChatTimeoutError(timeoutMs)
    throw error
  }
  let json: unknown = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  return { status, json, text }
}

/** OpenAI 兼容路径的 Bearer：MiniMax 只有 Token Plan Key 的也能对话（两种 Key 是独立账户，见 providerConfigured） */
export function chatBearerKey(id: ApiProviderId, fields: Record<string, string>): string {
  if (id === 'minimax') return (fields.apiKey || fields.tokenPlanKey || '').trim()
  return fields.apiKey
}

/** Keep a bounded active set for OpenAI-compatible gateways. Search stays
 * available and a result of the latest search outranks system prompt examples. */
export function capToolsFor(
  id: ApiProviderId,
  tools: AgentToolDef[] | undefined,
  messages: AgentChatMessage[],
  limit = 128
): AgentToolDef[] | undefined {
  if (!tools?.length || tools.length <= limit) return tools
  const names = new Set(tools.map(tool => tool.name))
  const keep = new Set<string>()
  const include = (name: string) => {
    if (keep.size < limit && names.has(name)) keep.add(name)
  }
  include('search_tools')
  for (const role of ['user','tool','assistant'] as const) {
    for (let i=messages.length-1;i>=0 && keep.size<limit;i--) {
      const m=messages[i]
      if (m.role!==role) continue
      for(const call of m.toolCalls??[]) include(call.name)
      for (const hit of m.content?.matchAll(/\b[a-zA-Z][a-zA-Z0-9_-]{2,63}\b/g)??[]) include(hit[0])
      if (role==='user' && m.content.trim()) break
    }
  }
  for (const tool of tools) include(tool.name)
  mainCount(id+'.toolsCapped')
  mainLog('agent:chat','info','按对话和工具查询结果保留本轮工具',{provider:id,offered:tools.length,kept:keep.size})
  return tools.filter(t=>keep.has(t.name))
}

export function openaiTools(tools?: AgentToolDef[]): unknown[] | undefined {
  if (!tools?.length) return undefined
  return tools.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters
    }
  }))
}

export function claudeTools(tools?: AgentToolDef[]): unknown[] | undefined {
  if (!tools?.length) return undefined
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: tool.parameters
  }))
}

export function geminiTools(tools?: AgentToolDef[]): unknown[] | undefined {
  if (!tools?.length) return undefined
  return [
    {
      functionDeclarations: tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters
      }))
    }
  ]
}

/**
 * 视频 content part 的写法**各家都不一样**，所以必须按厂商发。
 *
 * 逐家对照（依据 `库\模型api` 下各厂商官方文档）：
 * - **MiMo**：`fps` 与 `media_resolution` 和 `video_url` **同级**，挂在 content part 上。
 * - 豆包：`fps` 在 `video_url` **对象内部**（Chat API），Responses API 又是另一套
 *   平铺写法（`type: input_video`）。
 * - 千问：`fps` / `min_pixels` / `max_pixels` / `total_pixels` 同级，另有
 *   `type: "video"` 收图片列表当视频这一种额外形态。
 * - MiniMax：用 `video_url.detail`（low/default/high），没有 fps 同级写法。
 *
 * 所以不认识的厂商一律**不发视频**，而不是"按 MiMo 的格式试试看"。发错的后果是
 * 整个请求 400，或者更糟 —— 被服务端静默忽略，于是模型压根没看到画面却在
 * 一本正经地描述它，这种错比报错难查得多。
 */
function openaiVideoParts(id: ApiProviderId | undefined, videos: AgentVideoPart[]): unknown[] {
  if (!providerAcceptsVideo(id)) return []
  return videos.map((video) => ({
    type: 'video_url',
    video_url: { url: `data:${video.mime};base64,${video.data}` },
    fps: video.fps,
    media_resolution: video.resolution ?? 'default'
  }))
}

/**
 * 音频 content part。
 *
 * **形状和图片/视频不一样**，这是最容易抄错的地方：字段名是 `input_audio.data`
 * 而不是 `xxx_url.url`，而且公网 URL 和 base64 都塞进同一个 `data` 字段。
 * 照 `image_url` 的写法拼会被服务端拒掉。
 *
 * 只发给 MiMo，理由同视频：别家的音频 content part 各不相同（千问用
 * `input_audio: { data, format }` 带 format 字段、豆包又是另一套），
 * 没按各自文档接过的就不要假装能用 —— 发错要么 400，要么被静默忽略，
 * 后者更糟：模型没听到却在一本正经地描述音频内容。
 */
function openaiAudioParts(id: ApiProviderId | undefined, audios: AgentAudioPart[]): unknown[] {
  if (!providerAcceptsAudio(id)) return []
  return audios.map((audio) => ({
    type: 'input_audio',
    input_audio: { data: `data:${audio.mime};base64,${audio.data}` }
  }))
}

/**
 * 回传 assistant 的思考内容（`reasoning_content`）。
 *
 * MiMo 官方《首次调用 API》给的示例把它写成 assistant 消息的**同级字段**，
 * 和 `content` / `tool_calls` 并排：
 *
 * ```json
 * { "role": "assistant", "content": "…", "reasoning_content": "…" }
 * ```
 *
 * 为什么必须回传：《深度思考》写明「开了思考 + 历史里有工具调用 + 本条 assistant
 * 自身带工具调用」三者同时成立时，不回传会直接 400。而 MiMo 的对话模型**默认开思考**，
 * 工具调用又是这个软件的主线，所以这三条在正常使用里天天成立。
 *
 * 为什么只发给 MiMo 和 DeepSeek：这不是 OpenAI 标准字段。有的网关会因为不认识的字段直接 400，
 * 那种失败长相是「整个会话突然发不出去」，而报错完全指不到这里。别家要接就按各自文档来。
 *
 * ## DeepSeek 比 MiMo 更严
 *
 * 官方《思考模式》→「工具调用」：请求里只要带了 tools，之后所有请求都必须把这些 assistant
 * 消息的 `reasoning_content` 完整回传，**即使那一轮模型没真的调工具**，否则 400。
 * DeepSeek 默认开思考，对话主循环又永远带 tools，所以每条 assistant 消息都得有这个字段。
 *
 * 可历史里有两种 assistant 消息天然没有思考内容：关了思考的那几轮，以及上一轮对话留下来的
 * （会话存档只存正文和工具调用，见 agentStore 的 buildHistory）。缺的就补一句固定占位：
 * - 不带 tools 的请求，官方说这个字段会被忽略，补了无害；
 * - 占位是常量，同一条历史每轮发出去的字节不变，不会打穿 DeepSeek 的前缀硬盘缓存。
 */
const DEEPSEEK_REASONING_PLACEHOLDER = '（这一步的思考内容没有保留）'

/**
 * 还要回传思考内容的另外几家（各自官方文档）：
 * - **Kimi** K3 / K2.7 Code：Preserved Thinking 始终开着，每条历史 assistant 消息的 `reasoning_content`
 *   都要原样带回（《创建对话补全》「kimi-k2.7-code：keep 只接受 all」，K3 在线文档同）。缺的补同一句占位，理由同 DeepSeek。
 *   K2.6 默认 keep=null，服务端忽略历史思考，不发。
 * - **豆包** Seed 1.8 及之后（2.0 全系）：《深度思考》要求多轮 / 工具调用时**保留**历史的 `reasoning_content`；
 *   251228 之前的版本要剔除。没有就不补（文档说都不回传也不报错）。
 */
function vendorReasoning(
  id: ApiProviderId | undefined,
  model: string,
  reasoning: string | undefined,
  encrypted?: string
): Record<string, string> {
  const m = model.toLowerCase()
  if (id === 'kimi' && (/^kimi-k3/.test(m) || /^kimi-k2\.7-code/.test(m))) {
    return { reasoning_content: reasoning || DEEPSEEK_REASONING_PLACEHOLDER }
  }
  if (id === 'kimi' && reasoning) return {reasoning_content:reasoning}
  if (id === 'doubao' && (encrypted || /^doubao-seed-(2-0|1-8)/.test(m))) {
    /**
     * lite-260428 起默认只给思考摘要（reasoning_content）+ 加密原文（encrypted_content）。
     * 《深度思考》「回传思考内容」：两个都回传时以 encrypted_content 为准；多轮工具调用只回摘要会让推理效果下降。
     * 加密原文必须原样回传（改过一个字节就还原不了），所以这里只透传、不做任何处理。
     */
    return {
      ...(reasoning ? { reasoning_content: reasoning } : {}),
      ...(encrypted ? { encrypted_content: encrypted } : {})
    }
  }
  return {}
}

function openaiReasoning(
  id: ApiProviderId | undefined,
  reasoning: string | undefined,
  model = '',
  encrypted?: string,
  details?: Array<Record<string, unknown>>
): Record<string, unknown> {
  if (id === 'deepseek') return { reasoning_content: reasoning || DEEPSEEK_REASONING_PLACEHOLDER }
  if (id === 'kimi' || id === 'doubao') return vendorReasoning(id, model, reasoning, encrypted)
  /**
   * MiniMax（reasoning_split=true）：《OpenAI SDK》「特别注意」—— 多轮 Function Call 要把完整的 assistant 消息加回历史，
   * 思考在 reasoning_details 里「同样需要完整保留」。回传的是服务端给的那条（元数据原样、文本是拼完整的全文）；
   * 没有就不发（上一轮会话留下的历史、非流式调用），不自己编一个格式出来。
   */
  if (id === 'minimax') return details?.length ? { reasoning_details: details } : {}
  if (id !== 'mimo' || !reasoning) return {}
  return { reasoning_content: reasoning }
}

/**
 * 选的对话模型**确定**不能看图（模型清单里显式标了 `vision: false`，比如 DeepSeek V4 Pro）时，把消息里的图片换成一句说明。
 *
 * AI 剪辑改完画面要 capture_preview 抓帧给模型核对，抓到的图以 user 消息带图的形式喂回去。
 * 纯文本模型收到图片会把**整个请求**拒掉（400），这一轮连同前面工具的结果一起作废，
 * 循环重试几次后停下 —— 用户看到的是「工具出错 / 请求失败」，而不是「这个模型看不了图」。
 * 换成文字说明后，模型照样能根据工具返回的文字（变化百分比、位置、时长）继续干活，并提醒用户换能看图的模型。
 * vision 不确定（undefined）的照常发图，不替用户下结论。
 */
export function stripImagesForTextModel(
  messages: AgentChatMessage[],
  settings: ApiSettings,
  id: ApiProviderId,
  model: string
): AgentChatMessage[] {
  const listed = settings.providers[id]?.models?.find((item) => item.id === model)
  const builtin = FALLBACK_MODELS[id]?.find((item) => item.id === model)
  if ((listed?.vision ?? builtin?.vision) !== false) return messages
  let dropped = 0
  const out = messages.map((item) => {
    if (!item.images?.length) return item
    dropped += item.images.length
    return {
      ...item,
      images: undefined,
      content:
        `${item.content || ''}\n（这里本来附了 ${item.images.length} 张画面，但当前模型 ${model} 不能看图，已省略。` +
        '请根据工具返回的文字信息判断；需要看画面才能确认的地方，在汇报里提醒用户换成能看图的模型核对。）'
    }
  })
  if (dropped) {
    mainCount('agent.images.droppedForTextModel')
    mainLog('agent:chat', 'warn', '当前模型不能看图，请求里的图片已换成文字说明', { provider: id, model, 张数: dropped })
  }
  return out
}

function historyArguments(raw: string): string {
  // Preserve the same arguments the editor actually ran. Invalid raw JSON
  // from a previous failed call can make a gateway reject the next request.
  const parsed = parseToolArgs(raw)
  if (!parsed.ok) return JSON.stringify({ _invalid: '上轮参数错误，未执行' })
  return parsed.fixes.length || !raw.trim() ? JSON.stringify(parsed.args) : raw
}

export function openaiMessages(messages: AgentChatMessage[], id?: ApiProviderId, model = ''): unknown[] {
  return messages.map((item) => {
    if (item.role === 'tool') {
      return {
        role: 'tool',
        tool_call_id: item.toolCallId,
        content: item.content
      }
    }
    if (item.role === 'assistant' && item.toolCalls?.length) {
      return {
        role: 'assistant',
        content: item.content || null,
        // 思考内容和 tool_calls 是同级字段，见 openaiReasoning 的说明
        ...openaiReasoning(id, item.reasoningContent, model, item.reasoningEncrypted, item.reasoningDetails),
        tool_calls: item.toolCalls.map((call, index) => ({
          // 千问《OpenAI兼容-Chat》Assistant Message.tool_calls.index 标的是「必选」；别家不认这个字段，只给千问发
          ...(id === 'qwen' ? { index } : {}),
          id: call.id,
          type: 'function',
          function: { name: call.name, arguments: historyArguments(call.arguments) }
        }))
      }
    }
    const videoParts = item.videos?.length ? openaiVideoParts(id, item.videos) : []
    const audioParts = item.audios?.length ? openaiAudioParts(id, item.audios) : []
    if (item.images?.length || videoParts.length || audioParts.length) {
      return {
        role: item.role,
        content: [
          {
            type: 'text',
            text:
              item.content ||
              (videoParts.length ? '请看这段视频。' : audioParts.length ? '请听这段音频。' : '请看这些抽帧。')
          },
          ...audioParts,
          /**
           * 视频放在图片之前、文字之后。MiMo 的官方示例里媒体 part 都排在文字之前，
           * 这里把文字放第一位是为了让"要做什么"先到位 —— 实测两种顺序都能工作，
           * 而文字在前时模型更少出现"先泛泛描述画面再回答问题"的跑偏。
           */
          ...videoParts,
          ...(item.images ?? []).map((image) => ({
            type: 'image_url',
            image_url: { url: `data:${image.mime};base64,${image.data}` }
          }))
        ]
      }
    }
    /**
     * 普通消息。assistant 的思考内容同样要带上 —— MiMo 官方示例里就有一条
     * **不带 tool_calls 却带 `reasoning_content`** 的 assistant 消息，
     * 说明这个字段不是工具调用专属。
     */
    if (item.role === 'assistant') {
      return {
        role: item.role,
        content: item.content,
        ...openaiReasoning(id, item.reasoningContent, model, item.reasoningEncrypted, item.reasoningDetails)
      }
    }
    return { role: item.role, content: item.content }
  })
}

export function claudePayload(messages: AgentChatMessage[]): { system: string; messages: unknown[] } {
  const system = messages
    .filter((item) => item.role === 'system')
    .map((item) => item.content)
    .join('\n\n')
  const converted: unknown[] = []
  let replies: unknown[] | undefined
  for (const item of messages) {
    if (item.role === 'system') continue
    if (item.role === 'tool') {
      if (!replies) {
        replies = []
        converted.push({ role: 'user', content:replies })
      }
      replies.push({ type:'tool_result', tool_use_id:item.toolCallId, content:item.content })
      continue
    }
    replies = undefined
    if (item.role === 'assistant' && item.toolCalls?.length) {
      const content: unknown[] = []
      if (item.content.trim()) content.push({ type: 'text', text: item.content })
      for (const call of item.toolCalls) {
        let input: unknown = {}
        try {
          input = JSON.parse(call.arguments || '{}')
        } catch {
          input = {}
        }
        content.push({ type: 'tool_use', id: call.id, name: call.name, input })
      }
      converted.push({ role: 'assistant', content })
      continue
    }
    if (item.images?.length) {
      converted.push({
        role: item.role,
        content: [
          ...item.images.map((image) => ({
            type: 'image',
            source: { type: 'base64', media_type: image.mime, data: image.data }
          })),
          { type: 'text', text: item.content || '请看这些抽帧。' }
        ]
      })
      continue
    }
    converted.push({ role: item.role, content: item.content })
  }
  return { system, messages: converted }
}

export function geminiContents(messages: AgentChatMessage[]): { system: string; contents: unknown[] } {
  const system = messages
    .filter((item) => item.role === 'system')
    .map((item) => item.content)
    .join('\n\n')
  const contents: unknown[] = []
  let pending: Map<string, AgentToolCall> | undefined
  let responses: unknown[] | undefined
  for (const item of messages) {
    if (item.role === 'system') continue
    if (item.role === 'tool') {
      const call = item.toolCallId ? pending?.get(item.toolCallId) : undefined
      if (!responses) {
        responses = []
        contents.push({role: 'user', parts:responses})
      }
      responses.push({functionResponse:{
        ...(call?.gemini?.id ? {id:call.gemini.id} : {}),
        name:call?.name || item.name || 'tool', response:{result:item.content}
      }})
      continue
    }
    responses = undefined
    pending = undefined
    if (item.role === 'assistant' && item.toolCalls?.length) {
      pending = new Map(item.toolCalls.map(call=>[call.id,call]))
      const parts: unknown[] = []
      if (item.content.trim()) parts.push({ text: item.content })
      for (const call of item.toolCalls) {
        let args: unknown = {}
        try {
          args = JSON.parse(call.arguments || '{}')
        } catch {
          args = {}
        }
        parts.push({
          functionCall: { ...(call.gemini?.id ? { id:call.gemini.id } : {}), name: call.name, args },
          ...(call.gemini?.thoughtSignature ? {thoughtSignature:call.gemini.thoughtSignature} : {})
        })
      }
      contents.push({ role: 'model', parts })
      continue
    }
    contents.push({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [
        ...((item.images ?? []).map((image) => ({
          inlineData: { mimeType: image.mime, data: image.data }
        }))),
        { text: item.content || '请看这些抽帧。' }
      ]
    })
  }
  return { system, contents }
}

function parseOpenAiToolCalls(raw: unknown): AgentToolCall[] {
  const calls: AgentToolCall[] = []
  for (const item of asArray(raw)) {
    const record = asRecord(item)
    if (!record) continue
    const fn = asRecord(record.function)
    const name = typeof fn?.name === 'string' ? fn.name : ''
    if (!name) continue
    // 有的兼容网关把 arguments 直接给成对象：转成 JSON 文本，别当成空参数（原来一律变 '{}'，工具报缺参数）
    const args = fn?.arguments
    calls.push({
      id: typeof record.id === 'string' && record.id ? record.id : `tool-${Date.now().toString(36)}-${calls.length + 1}`,
      name,
      arguments: typeof args === 'string' ? args : args && typeof args === 'object' ? JSON.stringify(args) : '{}'
    })
  }
  return calls
}

function parseClaudeToolCalls(content: unknown): { text: string; toolCalls: AgentToolCall[] } {
  let text = ''
  const toolCalls: AgentToolCall[] = []
  for (const item of asArray(content)) {
    const record = asRecord(item)
    if (!record) continue
    if (record.type === 'text' && typeof record.text === 'string') text += record.text
    if (record.type === 'tool_use' && typeof record.name === 'string') {
      toolCalls.push({
        id: typeof record.id === 'string' ? record.id : `tool-${toolCalls.length + 1}`,
        name: record.name,
        arguments: JSON.stringify(record.input ?? {})
      })
    }
  }
  return { text, toolCalls }
}

function parseGemini(json: unknown): { text: string; toolCalls: AgentToolCall[] } {
  const root = asRecord(json)
  const candidate = asRecord(asArray(root?.candidates)[0])
  const content = asRecord(candidate?.content)
  let text = ''
  const toolCalls: AgentToolCall[] = []
  for (const part of asArray(content?.parts)) {
    const record = asRecord(part)
    if (!record) continue
    if (typeof record.text === 'string' && !record.thought) text += record.text
    const call = asRecord(record.functionCall)
    if (call && typeof call.name === 'string') {
      toolCalls.push({
        id: typeof call.id==='string' && call.id ? call.id : 'tool-'+Date.now().toString(36)+'-'+(toolCalls.length+1),
        gemini: {
          id:typeof call.id==='string'?call.id:undefined,
          thoughtSignature:typeof record.thoughtSignature==='string'?record.thoughtSignature:undefined
        },
        name: call.name,
        arguments: JSON.stringify(call.args ?? {})
      })
    }
  }
  return { text, toolCalls }
}

export function chatRoute(
  id: ApiProviderId,
  fields: Record<string, string>
): { style: 'openai' | 'claude' | 'gemini'; base: string } {
  if (id === 'claude') {
    return { style: 'claude', base: fields.baseUrl || 'https://api.anthropic.com' }
  }
  if (id === 'gemini') {
    return { style: 'gemini', base: fields.baseUrl || 'https://generativelanguage.googleapis.com/v1beta' }
  }
  const base =
    id === 'qwen'
      ? fields.openaiBaseUrl || qwenOpenAiBase(fields.region || 'beijing', fields.workspaceId || '')
      : id === 'deepseek'
        ? fields.openaiBaseUrl || 'https://api.deepseek.com'
        : id === 'mimo'
          ? fields.openaiBaseUrl || 'https://api.xiaomimimo.com/v1'
          : id === 'minimax'
            ? fields.openaiBaseUrl || 'https://api.minimaxi.com/v1'
            : id === 'glm'
              ? fields.baseUrl || 'https://open.bigmodel.cn/api/paas/v4'
              : id === 'doubao'
                ? fields.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3'
                : fields.baseUrl || fields.openaiBaseUrl || ''
  return { style: 'openai', base }
}

/** OpenAI 兼容路径上不显式指定时的输出上限。 */
const DEFAULT_MAX_OUTPUT_TOKENS = 4096

/**
 * MiMo 的输出上限默认值。
 *
 * 4096 对 MiMo 不够用。官方《深度思考》明写 `max_completion_tokens`
 * **限制的是思考内容与最终回答的总长度**：思考过程长的时候，留给最终回答的
 * 空间会相应变少，所以要给足，否则回答会被截断。而这里要看图就只能用 Omni
 * 系列，它本身就会输出 `reasoning_content` —— 长素材上那段不短，
 * 4096 很容易被思考吃光，用户看到的是一句话说到一半就停了，
 * 而且这种截断不报错，看起来像模型自己没说完。
 *
 * 新版《模型列表》（库\模型api\mimo API\新，2026-09）：V2.6 Pro / Flash / Pro UltraSpeed
 * 最大输出都是 128K（老版本文档里 Flash 写的 64K，已经不对了），TPM 10M。
 *
 * 原来取 32K，搭配渲染进程 90 秒的思考截停一起用。截停改成只在「自动」档防跑飞、
 * 用户点名「每轮思考」时不截之后（见 agentLoopPolicy 的 THINK_AUTO_CAP_MS），32K 就成了
 * 长考的天花板：想了两三万 token，正文刚开头就撞上限。放到 64K：够长考加一份完整的方案或场景代码，
 * 一次请求顶天也只占 TPM 的 0.6%。这个值是封顶而不是预付，设大本身不额外花钱。
 */
const MIMO_MAX_OUTPUT_TOKENS = 65536

/**
 * DeepSeek 的输出上限默认值。
 *
 * 官方 API 参考：`max_tokens` 取值 1–384K（393216）；不传时非思考模式默认 8K，
 * 思考模式默认 64K（reasoning_effort=max 时 128K）。usage 里思维链 token 记在
 * completion_tokens 之下（completion_tokens_details.reasoning_tokens），而 max_tokens
 * 限的就是 completion，所以思考也吃这份额度。
 *
 * 原来这里和别家一样发 4096：默认开思考的 DeepSeek 很容易把它全花在思考上，
 * 回答断在半句（finish_reason=length），和 MiMo 当初的问题一样。
 * 取 64K，和官方思考模式不传时的默认值一致；强度 max 时取 128K，同样照官方默认
 * （max 档想得更长，还按 64K 封顶就等于把它压回 high）。这是封顶不是预付，设大不额外花钱。
 */
const DEEPSEEK_MAX_OUTPUT_TOKENS = 65536
const DEEPSEEK_MAX_EFFORT_OUTPUT_TOKENS = 131072

/**
 * OpenAI 兼容路径上「输出长度上限」这一项该怎么发。
 *
 * 字段名各家并不统一，发错的后果还不一样：有的网关忽略不认识的字段
 * （于是回答被服务端默认值悄悄截断），有的直接回 400。
 *
 * - **MiMo 用 `max_completion_tokens`**，也就是 OpenAI 的新字段名。官方文档里
 *   `/v1/chat/completions` 的示例无一例外是它，curl 和 Python SDK 都一样；
 *   只有 Anthropic 兼容路径 `/anthropic/v1/messages` 才用 `max_tokens`。
 * - 其余 OpenAI 兼容厂商继续发 `max_tokens`。那是它们在用且已经跑通的写法，
 *   没必要为了 MiMo 一家去动别人。
 * - DeepSeek 也发 `max_tokens`（官方 API 参考的字段名），只是默认值换成
 *   {@link DEEPSEEK_MAX_OUTPUT_TOKENS}，强度 max 时换成 {@link DEEPSEEK_MAX_EFFORT_OUTPUT_TOKENS}。
 *
 * @param effort 这一次的思考强度（只在开思考时传）。目前只有 DeepSeek 的 max 档会改变默认上限。
 */
export function openaiOutputLimit(
  id: ApiProviderId,
  requested?: number,
  effort?: ThinkingEffort,
  model = ''
): Record<string, number> {
  const explicit = requested && requested > 0 ? requested : 0
  if (id === 'mimo') return { max_completion_tokens: explicit || MIMO_MAX_OUTPUT_TOKENS }
  if (id === 'deepseek') {
    return { max_tokens: explicit || (effort === 'max' ? DEEPSEEK_MAX_EFFORT_OUTPUT_TOKENS : DEEPSEEK_MAX_OUTPUT_TOKENS) }
  }
  /**
   * Kimi / MiniMax 的思考算在输出里：K3、K2.7 Code、MiniMax M2.x 都关不掉思考，
   * 4096 的默认值常常被思考吃光、回答断在半句。两家文档都建议用 max_completion_tokens（思考 + 回答总长），
   * Kimi 官方示例给的是 32K。千问 / 豆包的 max_tokens 只管回答、不含思维链，保持原写法。
   */
  if (id === 'kimi' || id === 'minimax') return { max_completion_tokens: explicit || VENDOR_THINKING_OUTPUT_TOKENS }
  /**
   * 豆包：《上下文管理》max_tokens 只限回答、不含思维链（思维链另有窗口），不传默认 4096 ——
   * 长工具参数 / 场景代码常常撞上限被截断。《模型列表》最大回答：2.0 是 128K、1.8 是 64K、1.6 是 32K，
   * Seed 系列一律放到 32K（三代都收）；1.5 及更老的型号上限更低，照旧不改。
   */
  if (id === 'doubao' && /^doubao-seed-(2-0|1-8|1-6)/i.test(model.trim())) {
    return { max_tokens: explicit || VENDOR_THINKING_OUTPUT_TOKENS }
  }
  return { max_tokens: explicit || DEFAULT_MAX_OUTPUT_TOKENS }
}

/** Kimi / MiniMax 不指定时的输出上限（思考 + 回答）；豆包 Seed 的回答上限也取这个 */
const VENDOR_THINKING_OUTPUT_TOKENS = 32768

/**
 * 千问里**只会思考**的型号（`…-thinking-2507`、`qwen3-vl-…-thinking`、QwQ / QVQ）：
 * 《错误码》「The value of the enable_thinking parameter is restricted to True」—— 传 false 直接 400，所以一个思考参数都不发。
 */
function qwenThinkingOnly(model: string): boolean {
  const m = model.toLowerCase()
  return /-thinking(-|$)/.test(m) || /^(qwq|qvq)/.test(m)
}

/** 千问：哪些模型认 enable_thinking / thinking_budget（《OpenAI兼容-Chat》字段表的适用模型） */
function qwenThinks(model: string): boolean {
  const m = model.toLowerCase()
  // `…-instruct-2507` 是不思考的那一半（《错误码》：传了会报 does not support enable_thinking），只会思考的另算
  if (qwenThinkingOnly(m) || /-instruct(-|$)/.test(m)) return false
  return /^(qwen3(\.\d+)?-(max|plus|flash)|qwen3\.\d+-\d+b|qwen3-\d+b|qwen3-vl|qwen3-omni-flash|qwen-(plus|flash|turbo))/.test(m)
}

/**
 * 千问 / 豆包 / Kimi / MiniMax 的深度思考参数（四家写法完全不同，逐家照官方文档）。
 *
 * - **千问**：`enable_thinking`（开关）+ `thinking_budget`（思考最多多少 token）。
 *   《OpenAI兼容-Chat》：思考模式 + 非流式会报 `enable_thinking must be set to false for non-streaming calls`，
 *   JSON 模式也不能和思考同用 —— 所以非流式 / 要 JSON 时一律关。强度换算成预算：low 2K、high 8K、max 不设（模型上限）。
 *   不认这两个字段的模型（VL、Coder…）什么都不发。
 * - **豆包**：`thinking.type` enabled / disabled + `reasoning_effort`（minimal / low / medium / high，默认 medium）。
 *   关思考时 effort 只能是 minimal（传别的会报错），所以关的时候干脆不带 effort；
 *   effort 只发给文档列了的模型（2.0 全系、1.8、1.6-251015），max 按 high 发。Seed Character 没有思考。
 * - **Kimi**：K3 没有 thinking 字段，用 `reasoning_effort` low / high / max（默认 max、关不掉 —— 「不思考」按 low 发）；
 *   K2.7 Code 始终思考（传 disabled 报错，什么都不发）；K2.6 `thinking.type` enabled / disabled。
 * - **MiniMax**：一律 `reasoning_split: true`，思考放进 reasoning_content，不再以 `<think>…</think>` 混在正文里
 *   （原来正文开头会带着一大段思考）。M3 用 `thinking.type` adaptive / disabled；M2.x 关不掉、传了也照样想，不发。
 *
 * @param opts.stream 流式请求（千问只有流式才能开思考）
 * @param opts.jsonOutput 要 JSON 输出（千问 JSON 模式不能和思考同用）
 */
export function vendorThinking(
  id: ApiProviderId,
  model: string,
  thinking?: boolean,
  effort?: ThinkingEffort,
  opts: { stream?: boolean; jsonOutput?: boolean } = {}
): Record<string, unknown> {
  const m = model.trim().toLowerCase()
  if (id === 'qwen') {
    // 只会思考的型号：enable_thinking 只能是 true（默认就是），传 false 报 400 —— 什么都不发
    if (qwenThinkingOnly(m)) return {}
    if (!qwenThinks(m)) return {}
    if (thinking === false || !opts.stream || opts.jsonOutput) return { enable_thinking: false }
    const budget = effort === 'low' ? 2048 : effort === 'high' ? 8192 : 0
    return { enable_thinking: true, ...(budget ? { thinking_budget: budget } : {}) }
  }
  if (id === 'doubao') {
    if (/^doubao-seed-character/.test(m) || /^doubao-1-5-/.test(m)) return {}
    if (thinking === false) return { thinking: { type: 'disabled' } }
    const effortListed = /^doubao-seed-(2-0|1-8|1-6-251015)/.test(m)
    return {
      thinking: { type: 'enabled' },
      ...(effortListed && effort ? { reasoning_effort: effort === 'max' ? 'high' : effort } : {})
    }
  }
  if (id === 'kimi') {
    if (/^kimi-k3/.test(m)) {
      if (thinking === false) return { reasoning_effort: 'low' }
      return effort ? { reasoning_effort: effort } : {}
    }
    if (/^kimi-k2\.7-code/.test(m)) return {}
    return { thinking: { type: thinking === false ? 'disabled' : 'enabled' } }
  }
  if (id === 'minimax') {
    const split = { reasoning_split: true }
    if (/^minimax-m3/.test(m)) return { ...split, thinking: { type: thinking === false ? 'disabled' : 'adaptive' } }
    return split
  }
  return {}
}

/**
 * MiMo 的深度思考开关。
 *
 * ## 为什么要显式传
 *
 * MiMo 的五个对话模型**默认就开着思考**（官方《深度思考》的「默认状态」一节）。
 * 代价不是小数：官方结构化输出示例里，344 个输出 token 有 253 个花在思考上。
 * 不显式传就等于默认接受这份开销，而且读代码的人看不出这里有个开关。
 *
 * ## 关掉它的场景
 *
 * 对话主循环要留着 —— 界面上有思考块，用户看得见，而且剪辑决策（哪句是气口、
 * 这个效果该配多长）确实受益于推理。但工具内部那些「要结论不要过程」的一次性调用
 * （镜头切分读画面、B-roll 编排、动效文档解析）没必要为思考付钱。
 *
 * ## 顶层还是 extra_body
 *
 * 放**请求体顶层**。官方 curl 示例就是顶层；Python 示例里的 `extra_body`
 * 是 OpenAI SDK 转发非标准参数的机制，SDK 最终也会把它合并到顶层。
 * 这里是直接拼 HTTP body，所以造一个 `extra_body` 键反而会让服务端收到
 * 一个它不认识的字段。
 *
 * ## 为什么没有强度参数
 *
 * 新版《深度思考》（库\模型api\mimo API\新，2026-09）只有 `thinking.type` 一个开关，
 * 没有 DeepSeek 那种 `reasoning_effort`，所以这里不收强度；想多久只能靠渲染进程的档位控制
 * （「每轮思考」不截停，「自动」档 5 分钟防跑飞，见 agentLoopPolicy 的 THINK_AUTO_CAP_MS）。
 * 同一篇还写明：思考时 temperature / top_p 不能自定义，固定按 1.0 / 0.95 —— 本软件也不发这两项。
 *
 * @param thinking 传 `false` 显式关闭；不传或 `true` 走官方默认（开启）。
 */
export function mimoThinking(id: ApiProviderId, thinking?: boolean): Record<string, unknown> {
  if (id !== 'mimo') return {}
  return { thinking: { type: thinking === false ? 'disabled' : 'enabled' } }
}

/**
 * DeepSeek 的思考开关与强度（官方《思考模式》与 API 参考）。
 *
 * 和 MiMo 一样**默认开着**：`thinking.type` 默认 enabled，强度 `reasoning_effort` 默认 high。
 * 不显式传的话，工具内部那些传了 `thinking: false` 的一次性调用（盘点素材、独立复核）
 * 等于白传，DeepSeek 照样先想一大段再回答：慢，而且思考也按输出计费。
 * 对话主循环每轮算出来的开 / 关（agentRun 的 decideThinking）也要靠它才生效。
 *
 * 强度：`reasoning_effort` 取 low / high / max（官方把 minimal 当 low、medium / xhigh 当 high、
 * ultra 当 max，所以这三档就够了）。用户在输入框上点名了强度才带，「自动」「每轮思考」不带、用官方默认 high。
 * 关思考时不带强度：`thinking.type: disabled` 已经说清楚了，再带一个强度反而自相矛盾。
 *
 * 字段放请求体顶层，和 mimoThinking 一样：官方 curl / Node 示例都是顶层，
 * Python 示例里的 `extra_body` 只是 OpenAI SDK 转发非标准参数的写法。
 *
 * @param thinking 传 `false` 显式关闭；不传或 `true` 走官方默认（开启）。
 * @param effort 思考强度；不传用官方默认 high。
 */
export function deepseekThinking(
  id: ApiProviderId,
  thinking?: boolean,
  effort?: ThinkingEffort
): Record<string, unknown> {
  if (id !== 'deepseek') return {}
  if (thinking === false) return { thinking: { type: 'disabled' } }
  return { thinking: { type: 'enabled' }, ...(effort ? { reasoning_effort: effort } : {}) }
}

/**
 * MiMo 官方推荐的系统提示词（中文版），原文照抄。
 *
 * 出处：库\模型api\mimo API\新《首次调用 API》→「快速接入示例」：「强烈建议使用以下系统提示词，
 * 请从英文和中文版本中选择」。模型是带着这段身份和日期训练 / 调过的；不给的话它不知道今天几号
 * （查资料、写「截至 X 月 X 日」的稿子会按训练时的年份算），被问到是谁时也可能乱认成别家模型。
 *
 * 本软件自己的角色设定（「你是剪辑高手9527里的剪辑 AI」）照常排在它后面：问它是谁，
 * 它会说自己是 MiMo、在这里做剪辑助手 —— 这是实情，底层就是 MiMo。
 *
 * 日期只到天：同一天里这段一个字节都不变，不会打穿 MiMo 的前缀缓存；过了零点换一次。
 */
export function mimoIdentityPrompt(now: Date = new Date()): string {
  const date = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`
  const week = `星期${'日一二三四五六'[now.getDay()]}`
  return `你是MiMo（中文名称也是MiMo），是小米公司研发的AI智能助手。\n今天的日期：${date} ${week}，你的知识截止日期是2024年12月。`
}

/**
 * MiMo 的对话请求最前面垫一条官方推荐的系统提示词（见 {@link mimoIdentityPrompt}）；别家原样返回。
 *
 * 在主进程拼请求时加，而不是写进各个场景的提示词：流式对话（AI 剪辑、动效设计、手绘动画、AI 编曲）
 * 和一次性调用（审片、听音频、镜头切分、B-roll 编排、故事板拆解、查资料）都走这里，一处加全覆盖。
 * 不进会话历史，渲染进程那边的消息、上下文用量都不受影响。
 */
export function withMimoIdentity(
  id: ApiProviderId | undefined,
  messages: AgentChatMessage[],
  now: Date = new Date()
): AgentChatMessage[] {
  if (id !== 'mimo') return messages
  return [{ role: 'system', content: mimoIdentityPrompt(now) }, ...messages]
}

/**
 * 要求模型只输出合法 JSON（MiMo 的「结构化输出」）。
 *
 * 形状就是 `response_format: { type: 'json_object' }` —— 注意 MiMo **没有**
 * OpenAI 那套 `json_schema` / `strict` / `name`，别照 OpenAI 的写法拼。
 *
 * ## 它保证什么、不保证什么
 *
 * 官方说得很直白：这个模式**只保证语法合法的 JSON**，不保证字段、类型、层级
 * 和你想要的一致。结构仍然完全由提示词定义。所以它不能替代客户端的解析兜底和
 * 字段校验，只是省掉「模型在 JSON 外面加了一句解释」或「套了个代码块围栏」
 * 这类最常见的解析失败。
 *
 * 用在哪：`detect_scenes` 的镜头列表、`suggest_broll` 的编排建议 ——
 * 这两处的提示词本来就写着「只输出一个 JSON 对象，不要任何解释文字、
 * 不要代码块围栏」，正好是官方要求的配套条件。
 *
 * 为什么只对 MiMo：`response_format` 虽然是 OpenAI 标准参数，但各家对
 * `json_object` 的支持程度不一，有的模型不支持会直接 400。别家要开得各自验证过。
 *
 * DeepSeek 两个模型都支持 `json_object`，但这里故意不开：官方《JSON Output》明写
 * 这个模式下 API「有概率会返回空的 content」。镜头切分的提示词本来就要求只输出 JSON，
 * parseScenes 也容忍代码块围栏，开了反而多出「整批返回空、这批作废」的失败。
 */
export function mimoJsonOutput(id: ApiProviderId, jsonOutput?: boolean): Record<string, unknown> {
  if (id !== 'mimo' || !jsonOutput) return {}
  return { response_format: { type: 'json_object' } }
}

/**
 * MiMo 的联网搜索内置工具（官方《联网搜索》）。
 *
 * 形状和 function 工具不同：`{ type: 'web_search', max_keyword, force_search, limit, user_location }`，
 * 和自定义 function 可以放在同一个 `tools` 数组里混用。只走 OpenAI 兼容协议。
 *
 * `max_keyword` 必须给：一轮搜索会按它同时发起多个关键词，每个关键词都计一次插件费，
 * 不限的话一次口播选题调研就可能发出十几次搜索。
 */
export function mimoWebSearchTool(
  id: ApiProviderId,
  search: AgentChatRequest['webSearch']
): Record<string, unknown> | null {
  if (id !== 'mimo' || !search) return null
  const clampInt = (value: number | undefined, min: number, max: number, fallback: number): number =>
    Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? (value as number) : fallback)))
  const location = search.location
  return {
    type: 'web_search',
    max_keyword: clampInt(search.maxKeyword, 1, 5, 3),
    force_search: search.force === true,
    limit: clampInt(search.limit, 1, 10, 3),
    ...(location && (location.country || location.region || location.city)
      ? { user_location: { type: 'approximate', ...location } }
      : {})
  }
}

/** 解析联网搜索的引用来源（`message.annotations[]` 里 type=url_citation 的那些） */
export function parseCitations(raw: unknown): AgentCitation[] {
  const out: AgentCitation[] = []
  for (const item of asArray(raw)) {
    const record = asRecord(item)
    if (!record || (record.type && record.type !== 'url_citation')) continue
    const url = typeof record.url === 'string' ? record.url : ''
    if (!url) continue
    out.push({
      url,
      title: typeof record.title === 'string' ? record.title : url,
      summary: typeof record.summary === 'string' ? record.summary.slice(0, 400) : undefined,
      siteName: typeof record.site_name === 'string' ? record.site_name : undefined,
      publishTime: typeof record.publish_time === 'string' ? record.publish_time : undefined
    })
  }
  return out
}

/**
 * 把 usage 里对排查有用的几项摘出来写日志：输入/输出 token、**命中缓存的输入 token**、
 * **思考 token**、联网搜索次数。
 *
 * 思考 token 是「为什么这一轮这么慢」最直接的证据；缓存命中则说明 system 段
 * 有没有保持前缀稳定（每轮都变就一直打不中缓存，费用和首字延迟都会上去）。
 */
export function usageBrief(raw: unknown): Record<string, number> {
  const usage = asRecord(raw)
  if (!usage) return {}
  const out: Record<string, number> = {}
  const num = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined)
  const input = num(usage.prompt_tokens)
  const output = num(usage.completion_tokens)
  // Kimi 把命中缓存的 token 放在 usage 顶层（《创建对话补全》响应示例），别家在 prompt_tokens_details 里
  const cached = num(asRecord(usage.prompt_tokens_details)?.cached_tokens) ?? num(usage.cached_tokens)
  const reasoning = num(asRecord(usage.completion_tokens_details)?.reasoning_tokens)
  const search = num(asRecord(usage.web_search_usage)?.tool_usage)
  if (input !== undefined) out.输入token = input
  if (cached !== undefined) out.缓存命中token = cached
  if (output !== undefined) out.输出token = output
  if (reasoning !== undefined) out.思考token = reasoning
  if (search !== undefined) out.联网搜索次数 = search
  return out
}

export function resolveModel(settings: ApiSettings, id: ApiProviderId, requested?: string): string {
  const picked = resolveModelRaw(settings, id, requested)
  if (!picked) return picked
  // 这三家有已下线的旧模型名要换（见 mimoModelAlias / deepseekModelAlias / kimiModelAlias）
  const alias =
    id === 'mimo'
      ? mimoModelAlias(picked)
      : id === 'deepseek'
        ? deepseekModelAlias(picked)
        : id === 'kimi'
          ? kimiModelAlias(picked)
          : picked
  if (alias !== picked) {
    mainCount(`${id}.modelAliased`)
    mainLog('agent:chat', 'info', '模型已下线，自动换成替代型号', { provider: id, 原模型: picked, 替代: alias })
  }
  return alias
}

function resolveModelRaw(settings: ApiSettings, id: ApiProviderId, requested?: string): string {
  if (id === 'llama') return llamaDefaultModel(settings, requested)
  const config = settings.providers[id]
  const trimmed = requested?.trim()
  if (trimmed) return trimmed
  if (config.fields.defaultModel.trim()) return config.fields.defaultModel.trim()
  return modelsOfKind(config.models, 'chat')[0]?.id ?? ''
}

export async function runAgentChat(input: AgentChatRequest): Promise<AgentChatResult> {
  if (input.providerId !== 'llama') return chatOnce(input)
  return withModel('llama', { model: input.modelId }, () => chatOnce(input))
    .catch((error: unknown) => ({ ok: false, message: error instanceof Error ? error.message : String(error) }))
}

async function chatOnce(input: AgentChatRequest): Promise<AgentChatResult> {
  const settings = await loadApiSettings()
  const id = input.providerId
  if (id === 'kling' || (isLocalProvider(id) && id !== 'llama')) {
    return { ok: false, message: '当前厂商不支持对话，请换成云端对话模型或本机 llama.cpp' }
  }
  const config = settings.providers[id]
  if (!providerConfigured(id, config)) {
    return { ok: false, message: id === 'llama' ? '请先在「API 配置 → llama.cpp」里填模型目录' : '请先在 API 设置里填好密钥并保存' }
  }
  // 本机 llama.cpp：起服务 + 按本地上下文瘦身（见 llamaChat.ts）
  let localExtra: Record<string, unknown> = {}
  let fields = config.fields
  let model = id === 'llama' ? '' : resolveModel(settings, id, input.modelId)
  if (id === 'llama') {
    const local = await prepareLlama(settings, input)
    if (!local.ok) return { ok: false, message: local.message }
    model = local.model
    fields = { ...fields, baseUrl: local.base }
    input = { ...input, messages: local.messages, tools: local.tools }
    localExtra = local.extra
  }
  if (!model) return { ok: false, message: '请先选择对话模型' }

  const route = chatRoute(id, fields)
  if (!route.base) return { ok: false, message: '缺少 Base URL' }

  const startedAt = Date.now()
  /** 默认开思考的几家，不显式关就算开着（超时口径、日志、超时提示都按它来，见 chatThinks） */
  const thinks = chatThinks(id, input.thinking, model)
  const thinkingWired = ['mimo', 'deepseek', 'qwen', 'doubao', 'kimi', 'minimax'].includes(id)
  const timeoutFor = (bodyChars: number): number => chatTimeoutMs(id, input.thinking, bodyChars, model)
  mainLog('agent:chat', 'info', '对话请求', {
    provider: id,
    model,
    style: route.style,
    messages: input.messages.length,
    tools: input.tools?.length ?? 0,
    images: input.messages.reduce((sum, item) => sum + (item.images?.length ?? 0), 0),
    videos: input.messages.reduce((sum, item) => sum + (item.videos?.length ?? 0), 0),
    思考开关: thinkingWired ? (thinks ? '开' : '关') : undefined
  })

  try {
    if (route.style === 'claude') {
      const packed = claudePayload(input.messages)
      const { status, json, text } = await postJson(
        joinUrl(route.base, '/v1/messages'),
        {
          'x-api-key': fields.apiKey,
          'anthropic-version': fields.anthropicVersion || '2023-06-01'
        },
        {
          model,
          max_tokens: 4096,
          system: packed.system || undefined,
          messages: packed.messages,
          tools: claudeTools(input.tools)
        },
        timeoutFor
      )
      if (status < 200 || status >= 300) return chatFailure(id, model, status, text, startedAt)
      const parsed = parseClaudeToolCalls(asRecord(json)?.content)
      return {
        ok: true,
        message: 'ok',
        content: parsed.text,
        toolCalls: parsed.toolCalls
      }
    }

    if (route.style === 'gemini') {
      const packed = geminiContents(input.messages)
      const url = joinUrl(route.base, `/models/${encodeURIComponent(model)}:generateContent`)
      const { status, json, text } = await postJson(
        `${url}?key=${encodeURIComponent(fields.apiKey)}`,
        { 'x-goog-api-key': fields.apiKey },
        {
          systemInstruction: packed.system ? { parts: [{ text: packed.system }] } : undefined,
          contents: packed.contents,
          tools: geminiTools(input.tools),
          generationConfig: { maxOutputTokens: 4096 }
        },
        timeoutFor
      )
      if (status < 200 || status >= 300) return chatFailure(id, model, status, text, startedAt)
      const parsed = parseGemini(json)
      return { ok: true, message: 'ok', content: parsed.text, toolCalls: parsed.toolCalls }
    }

    const headers: Record<string, string> = { Authorization: `Bearer ${chatBearerKey(id, fields)}` }
    if (id === 'openai') {
      if (fields.organization) headers['OpenAI-Organization'] = fields.organization
      if (fields.project) headers['OpenAI-Project'] = fields.project
    }
    const functionTools = openaiTools(capToolsFor(id, input.tools, input.messages))
    const searchTool = mimoWebSearchTool(id, input.webSearch)
    const allTools = [...(functionTools ?? []), ...(searchTool ? [searchTool] : [])]
    const { status, json, text } = await postJson(
      joinUrl(route.base, '/chat/completions'),
      headers,
      {
        model,
        /**
         * 这里原来**一个输出上限都没发**（claude 和 gemini 两条分支都有，只有这条漏了），
         * 于是完全听服务端默认值。带思考的模型上这就是「回答莫名其妙断在半句」的来源。
         */
        ...openaiOutputLimit(id, undefined, input.thinking === false ? undefined : input.thinkingEffort, model),
        ...mimoThinking(id, input.thinking),
        ...deepseekThinking(id, input.thinking, input.thinkingEffort),
        // 千问 / 豆包 / Kimi / MiniMax：这里是非流式，千问会被强制关思考（非流式开思考直接 400）
        ...vendorThinking(id, model, input.thinking, input.thinkingEffort, { stream: false, jsonOutput: input.jsonOutput }),
        ...mimoJsonOutput(id, input.jsonOutput),
        // MiMo 最前面垫官方推荐的系统提示词（身份 + 今天的日期），见 withMimoIdentity
        messages: openaiMessages(withMimoIdentity(id, input.messages), id, model),
        tools: allTools.length ? allTools : undefined,
        tool_choice: allTools.length ? 'auto' : undefined,
        ...localExtra
      },
      timeoutFor
    )
    if (status < 200 || status >= 300) return chatFailure(id, model, status, text, startedAt)
    const root = asRecord(json)
    /**
     * MiniMax 的业务错误是 HTTP 200 + `base_resp.status_code ≠ 0`、choices 为空（1002 限流、1004 鉴权、1008 余额…）。
     * 原来照常当成功解析，返回一段空回答，调用方只会觉得模型「没说话」。
     */
    const bizStatus = asRecord(root?.base_resp)?.status_code
    if (typeof bizStatus === 'number' && bizStatus !== 0 && !asArray(root?.choices).length) {
      const bizMsg = String(asRecord(root?.base_resp)?.status_msg ?? '')
      return chatFailure(id, model, 200, `${bizStatus} ${bizMsg}`.trim(), startedAt)
    }
    const choice = asRecord(asArray(root?.choices)[0])
    const message = asRecord(choice?.message)
    const content = typeof message?.content === 'string' ? message.content : ''
    const citations = parseCitations(message?.annotations)
    mainLog('agent:chat', 'info', '对话完成', {
      provider: id,
      model,
      ms: Date.now() - startedAt,
      content: content.length,
      toolCalls: asArray((message as Record<string, unknown>)?.tool_calls).length,
      ...usageBrief(root?.usage),
      ...(searchTool ? { 联网引用: citations.length } : {})
    })
    return {
      ok: true,
      message: 'ok',
      content,
      toolCalls: parseOpenAiToolCalls(message?.tool_calls),
      ...(citations.length ? { citations } : {})
    }
  } catch (error) {
    if (error instanceof ChatTimeoutError) {
      mainCount('agent.chat.timeout')
      mainLog('agent:chat', 'warn', '对话请求超时', {
        provider: id,
        model,
        ms: Date.now() - startedAt,
        超时秒: Math.round(error.timeoutMs / 1000),
        思考开关: thinkingWired ? (thinks ? '开' : '关') : undefined
      })
      // 原来这里透出的是 undici 的英文「The operation was aborted due to timeout」，用户看不出是哪一步、为什么
      return { ok: false, message: thinks ? `${error.message}，这次开着深度思考，想得太久了` : error.message }
    }
    mainCount('agent.chat.threw')
    mainLog('agent:chat', 'error', '对话异常', {
      provider: id,
      model,
      ms: Date.now() - startedAt,
      message: error instanceof Error ? error.message : String(error)
    })
    return { ok: false, message: error instanceof Error ? error.message : '网络请求失败' }
  }
}

/** HTTP 非 2xx：统一记一条失败日志，别让 agent 挂掉时没线索 */
function chatFailure(
  provider: string,
  model: string,
  status: number,
  text: string,
  startedAt: number
): AgentChatResult {
  mainCount('agent.chat.httpFailed')
  const message = summarizeError(status, text)
  mainLog('agent:chat', 'warn', '对话被拒', {
    provider,
    model,
    status,
    ms: Date.now() - startedAt,
    message
  })
  return { ok: false, message }
}
