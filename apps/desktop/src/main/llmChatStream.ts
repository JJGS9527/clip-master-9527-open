import { isLocalProvider, providerConfigured } from '../shared/apiSettings'
import { AGENT_PROVIDER } from '../shared/localAgents'
import { runLocalAgent } from './localAgentChat'
import type { AgentChatRequest, AgentToolCall } from '../shared/agentChat'
import type { AgentStreamEvent, AgentStreamRequest, AgentStreamResult } from '../shared/agentStream'
import { finishKind, isRetryableStatus, isTransientErrorText } from '../shared/agentStream'
import { mainCount, mainLog } from './fileLog'
import { loadApiSettings } from './apiSettingsStore'
import { withModel } from './modelResources'
import { prepareLlama } from './llamaChat'
import {
  capToolsFor,
  chatBearerKey,
  chatRoute,
  claudePayload,
  claudeTools,
  geminiContents,
  geminiTools,
  deepseekThinking,
  joinUrl,
  mimoThinking,
  vendorThinking,
  openaiMessages,
  openaiOutputLimit,
  openaiTools,
  resolveModel,
  stripImagesForTextModel,
  summarizeError,
  usageBrief,
  withMimoIdentity
} from './llmChat'

/**
 * 流式对话。
 *
 * 和 llmChat.ts 的 runAgentChat 相比只有一个区别：请求带 stream，边收边把增量
 * 推给渲染进程。三家协议的 SSE 帧格式完全不同，所以下面按 style 各写一套解析：
 *
 * - openai 兼容：`data: {choices:[{delta:{content|reasoning_content|tool_calls}}]}`，
 *   工具入参是**按 index 分片拼字符串**，必须自己累加，不能指望一帧给全。
 * - claude：事件名带语义（content_block_start / content_block_delta / …），
 *   工具入参走 input_json_delta.partial_json，同样要累加。
 * - gemini：`:streamGenerateContent?alt=sse`，functionCall 是整块给的，不用拼。
 *
 * 所有解析都必须容错：厂商网关经常插入心跳注释行、空 data、或者提前断流。
 */

/** 正在跑的流：streamId → AbortController。用户点「停止」就从这里取。 */
const running = new Map<string, AbortController>()

/**
 * 流的看门狗。
 *
 * fetch 只挂了用户的停止信号：网关卡住（连上了但一个字节都不回）或者流到一半断档不关连接时，
 * 这一轮会一直挂着，界面停在「正在处理…」，用户只能手动停止 —— 看起来就是「AI 自己不动了」。
 * 两个超时都按「这次失败是临时的」返回（retryable），由渲染进程的循环退避后重发。
 *
 * - 首字节：发出请求到收到第一段数据。开着深度思考的 MiMo 也是先流思考增量，
 *   实测首字节 1–20 秒，给 120 秒足够宽；
 * - 断档：两段数据之间的间隔（心跳注释行也算数据）。长思考 / 长参数都是持续在流的，90 秒没动静就是断了。
 */
const FIRST_BYTE_TIMEOUT_MS = 120_000
const IDLE_TIMEOUT_MS = 90_000

/** 网络异常的说明带上底层错误码（undici 的 `fetch failed` 本身看不出是断网、被重置还是 DNS 失败） */
function describeFetchError(error: unknown): string {
  if (!(error instanceof Error)) return '网络请求失败'
  const cause = (error as Error & { cause?: unknown }).cause
  const code =
    cause && typeof cause === 'object' && 'code' in cause && typeof (cause as { code?: unknown }).code === 'string'
      ? (cause as { code: string }).code
      : ''
  return code && !error.message.includes(code) ? `${error.message}（${code}）` : error.message
}

export function abortAgentStream(streamId: string): boolean {
  const controller = running.get(streamId)
  if (!controller) return false
  controller.abort()
  running.delete(streamId)
  mainLog('agent:stream', 'info', '已中断', { streamId })
  return true
}

export function abortAllAgentStreams(): number {
  const count = running.size
  for (const controller of running.values()) controller.abort()
  running.clear()
  if (count) mainLog('agent:stream', 'info', '全部中断', { 数量: count })
  return count
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

type SseFrame = { event: string; data: string }

/**
 * 把字节流切成 SSE 帧。
 *
 * 手写而不用现成库：Electron 主进程的 fetch 返回 web ReadableStream，
 * 而 SSE 的规矩很少（空行分帧、`:` 开头是注释、字段名 `event`/`data`），
 * 自己解析比引一个依赖更可控，也方便处理厂商的不规范帧。
 */
async function* readSse(body: ReadableStream<Uint8Array>, onChunk?: () => void): AsyncGenerator<SseFrame> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let encoding: 'json' | 'sse' | undefined
  let eventName = ''
  let dataLines: string[] = []

  const flush = (): SseFrame | null => {
    if (!dataLines.length) {
      eventName = ''
      return null
    }
    const frame: SseFrame = { event: eventName || 'message', data: dataLines.join('\n') }
    eventName = ''
    dataLines = []
    return frame
  }

  try {
    for (; ;) {
      const { done, value } = await reader.read()
      if (done) break
      // 看门狗按「收到字节」续命，不按帧：心跳注释行不出帧，但说明连接还活着
      onChunk?.()
      buffer += decoder.decode(value, { stream: true })
      if (buffer.length > 32 * 1024 * 1024) throw Error('模型返回的单个数据包过大，已停止。')
      // Some gateways ignore stream:true or return a complete JSON even
      // under the event-stream MIME type. Inspect the first non-space byte.
      if (!encoding && buffer.trimStart()) encoding = /^[{[]/.test(buffer.trimStart()) ? 'json' : 'sse'
      if (encoding === 'json') continue
      // 统一换行，某些网关会发 \r\n
      buffer = buffer.replace(/\r\n/g, '\n')
      let newline = buffer.indexOf('\n')
      while (newline >= 0) {
        const line = buffer.slice(0, newline)
        buffer = buffer.slice(newline + 1)
        newline = buffer.indexOf('\n')
        if (!line) {
          const frame = flush()
          if (frame) yield frame
          continue
        }
        if (line.startsWith(':')) continue // 心跳注释
        const colon = line.indexOf(':')
        const field = colon < 0 ? line : line.slice(0, colon)
        let raw = colon < 0 ? '' : line.slice(colon + 1)
        if (raw.startsWith(' ')) raw = raw.slice(1)
        if (field === 'event') eventName = raw
        else if (field === 'data') dataLines.push(raw)
      }
    }
    buffer += decoder.decode()
    if (encoding === 'json') {
      let packets: unknown
      try { packets = JSON.parse(buffer) }
      catch {
        // NDJSON must consist entirely of complete packets. Never run a
        // partial tool payload from a disconnected gateway.
        try { packets = buffer.split(/\r?\n/).filter(s=>s.trim()).map(s=>JSON.parse(s)) }
        catch { throw Error('网关返回的 JSON 不完整，工具未执行。') }
      }
      for (const packet of Array.isArray(packets) ? packets : [packets]) yield {event:'message',data:JSON.stringify(packet)}
      return
    }
    if (buffer.trim()) {
      // 末尾没有空行收尾的残帧
      for (const line of buffer.split('\n')) {
        if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
      }
    }
    const tail = flush()
    if (tail) yield tail
  } finally {
    reader.releaseLock()
  }
}

/** 这段参数已经是一个完整的 JSON 对象了（再来的分片只能属于下一个调用） */
function completeJsonObject(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return false
  try {
    const value: unknown = JSON.parse(trimmed)
    return typeof value === 'object' && value !== null && !Array.isArray(value)
  } catch {
    return false
  }
}

/** 函数参数分片：标准是字符串；有的兼容网关直接给对象，转成 JSON 文本，别当成空参数丢掉 */
function argumentsText(value: unknown): string {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return ''
    }
  }
  return ''
}

type ToolSlot = {
  id: string
  /** 服务端给的 id（没给就是空）：用来认「同一个 index 上来了另一个调用」 */
  wireId: string
  gemini?: AgentToolCall['gemini']
  name: string
  args: string
  /** 建槽顺序：完成时按它排，工具按模型写出来的先后执行 */
  seq: number
}

// Prefer the wire ID for interleaved parallel calls. Some gateways use
// string indices, reset every index to zero, repeat completed snapshots,
// or emit a placeholder object before the parameter deltas.
class ToolCallBuffer {
  private readonly byId = new Map<string, number>()
  private readonly slots = new Map<number, ToolSlot>()
  /** 服务端的 index → 实际槽位（另开格子之后，后续分片按这个归位） */
  private readonly route = new Map<number, number>()
  private seq = 0
  private spare = 10_000
  private readonly prefix = `call_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  private readonly emit: (event: AgentStreamEvent) => void

  constructor(emit: (event: AgentStreamEvent) => void) {
    this.emit = emit
  }

  private keyOf(index: number): number {
    return this.route.get(index) ?? index
  }

  private open(key: number, id: string, name: string, args: string): void {
    const slot: ToolSlot = { id: id || `${this.prefix}_${key}`, wireId: id, name, args, seq: this.seq++ }
    this.slots.set(key, slot)
    if (id) this.byId.set(id, key)
    this.emit({ type: 'tool-input-start', index: key, id: slot.id, name })
    if (args) this.emit({ type: 'tool-input-delta', index: key, delta: args })
  }

  /**
   * openai 兼容的一片 tool_calls：id / 工具名 / 参数片可能同时来、也可能分开来。
   * 判断「是不是新调用」要同时看这三样，所以不拆成 start + append 两步。
   */
  delta(index: number, id: string, name: string, args: string): void {
    const known = id ? this.byId.get(id) : undefined
    const key = known ?? this.keyOf(index)
    const slot = this.slots.get(key)
    if (!slot) {
      if (id || name || args) this.open(key, id, name, args)
      return
    }
    const complete = completeJsonObject(slot.args)
    const separateId = id && slot.wireId && id !== slot.wireId
    const looksLikeNew = (separateId && (complete || !slot.args.trim() ||
        (name && (name !== slot.name || args.trimStart().startsWith('{'))))) ||
      (!id && name && args && complete && slot.name && (name !== slot.name || slot.args.trim() !== '{}' && args !== slot.args))
    if (looksLikeNew) {
      const next = this.spare++
      this.route.set(index, next)
      this.open(next, id, name, args)
      return
    }
    if (id && !slot.wireId) {
      slot.wireId = id
      slot.id = id
      this.byId.set(id,key)
    }
    if (name && name !== slot.name) {
      // Function names can themselves arrive in several deltas.
      if (!slot.name || name.startsWith(slot.name)) slot.name = name
      else if (!slot.name.endsWith(name)) slot.name += name
    }
    if (!args) return
    const previous = slot.args
    const objectStart = args.trimStart().startsWith('{')
    if (complete && args === previous) return
    const replace = objectStart && (previous.trim() === '{}' || args.startsWith(previous))
    slot.args = replace ? args : previous + args
    const delta = slot.args.startsWith(previous) ? slot.args.slice(previous.length) : args
    if (delta) this.emit({ type: 'tool-input-delta', index: key, delta })
  }

  start(index: number, id: string, name: string): void {
    const key = this.keyOf(index)
    const existing = this.slots.get(key)
    if (existing) {
      if (id) {
        existing.id = id
        existing.wireId = id
      }
      if (name) existing.name = name
      return
    }
    this.open(key, id, name, '')
  }

  append(index: number, delta: string): void {
    if (!delta) return
    const key = this.keyOf(index)
    const slot = this.slots.get(key)
    if (!slot) {
      // 有些网关先发参数片再发工具名，先建槽位别丢数据
      this.open(key, '', '', delta)
      return
    }
    slot.args += delta
    this.emit({ type: 'tool-input-delta', index: key, delta })
  }

  /** 整块写入（gemini 的 functionCall 不分片） */
  whole(index: number, id: string, name: string, args: string, gemini?: AgentToolCall['gemini']): void {
    const key = this.keyOf(index)
    this.open(key, id, name, args)
    if (gemini) this.slots.get(key)!.gemini = gemini
  }

  get size(): number {
    return this.slots.size
  }

  finish(): AgentToolCall[] {
    return [...this.slots.values()]
      .sort((a, b) => a.seq - b.seq)
      .filter((slot) => slot.name)
      .map((slot) => ({
        id: slot.id,
        name: slot.name,
        // 空参数要给 `{}`，否则 JSON.parse 会炸
        arguments: slot.args.trim() || '{}',
        ...(slot.gemini ? {gemini:slot.gemini} : {})
      }))
  }
}

/** 正文/思考的收集器：负责第一次出正文时补一个 text-start。 */
class TextSink {
  private readonly emit: (event: AgentStreamEvent) => void
  private started = false
  text = ''
  thinking = ''

  constructor(emit: (event: AgentStreamEvent) => void) {
    this.emit = emit
  }

  pushText(delta: string): void {
    if (!delta) return
    if (!this.started) {
      this.started = true
      this.emit({ type: 'text-start' })
    }
    this.text += delta
    this.emit({ type: 'text-delta', delta })
  }

  pushThinking(delta: string): void {
    if (!delta) return
    this.thinking += delta
    this.emit({ type: 'thinking-delta', delta })
  }
}

/**
 * 「累计全文」和「增量」两种流都能收的通道（MiniMax 用）。
 *
 * MiniMax《OpenAI SDK》的官方流式示例里，`reasoning_details[].text` 和 `delta.content` **都按累计全文处理**
 * （`new = text[len(buffer):]`，最后打印 buffer 当完整回答）；而别的兼容网关是普通增量。
 * 原来只给思考做了差集、正文一律当增量追加 —— 服务端真按示例发累计全文时，正文会变成「你好！你好！我很好…」。
 *
 * 第二个非空分片到来时判一次：以已收全文开头（含完全相同的重发）= 累计全文，否则 = 增量；判完锁定，之后不再猜。
 */
class CumulativeChannel {
  private mode: 'unknown' | 'cumulative' | 'delta' = 'unknown'
  private soFar = ''

  /** 收一个分片，返回真正新增的那一段 */
  take(piece: string): string {
    if (!piece) return ''
    if (this.mode === 'unknown') {
      if (!this.soFar) {
        this.soFar = piece
        return piece
      }
      this.mode = piece.startsWith(this.soFar) ? 'cumulative' : 'delta'
    }
    if (this.mode === 'cumulative' && piece.startsWith(this.soFar)) {
      const added = piece.slice(this.soFar.length)
      this.soFar = piece
      return added
    }
    // 增量（或累计流里冒出一段对不上的：保守当增量接上，不丢字）
    this.soFar += piece
    return piece
  }
}

type StreamContext = {
  emit: (event: AgentStreamEvent) => void
  text: TextSink
  tools: ToolCallBuffer
  signal: AbortSignal
  /** openai 兼容流最后一帧带的 usage（思考 token、缓存命中都在里面） */
  usage?: Record<string, unknown>
  /** MiniMax reasoning_details 已收到的思考全文（它的分片可能是累计全文，要自己取差集） */
  reasoningSoFar?: string
  /**
   * MiniMax 的正文 / 思考通道（可能是累计全文，见 CumulativeChannel）；别家不设。
   * `detail` 是最近一帧 reasoning_details 第一条的元数据（type / id / format…），收尾时配上完整思考文本，跟着这条消息回传。
   */
  minimax?: { content: CumulativeChannel; thinking: CumulativeChannel; detail?: Record<string, unknown> }
  /** 思考内容的加密原文（豆包 lite 260428 的 encrypted_content），原样拼起来回传 */
  encrypted?: string
}

/** openai 兼容：一帧里可能同时有正文、推理、工具分片。 */
function consumeOpenAiFrame(frame: SseFrame, ctx: StreamContext): { finishReason?: string } | null {
  const payload = frame.data.trim()
  if (!payload || payload === '[DONE]') return payload === '[DONE]' ? {} : null
  let json: unknown
  try {
    json = JSON.parse(payload)
  } catch {
    return null
  }
  const root = asRecord(json)
  // 有些网关把错误也塞进 SSE 帧里
  const errorRecord = asRecord(root?.error)
  if (errorRecord) {
    throw new Error(str(errorRecord.message) || 'provider 在流里返回了错误')
  }
  const usage = asRecord(root?.usage)
  if (usage) {
    ctx.usage = usage
    ctx.emit({
      type: 'usage',
      inputTokens: typeof usage.prompt_tokens === 'number' ? usage.prompt_tokens : undefined,
      outputTokens: typeof usage.completion_tokens === 'number' ? usage.completion_tokens : undefined
    })
  }
  const choice = asRecord(asArray(root?.choices)[0])
  if (!choice) return null
  // Kimi 默认把用量放在最后一帧的 choices[0].usage 里（《创建对话补全》流式示例）；顶层那份（include_usage）优先
  const choiceUsage = asRecord(choice.usage)
  if (choiceUsage && !ctx.usage) {
    ctx.usage = choiceUsage
    ctx.emit({
      type: 'usage',
      inputTokens: typeof choiceUsage.prompt_tokens === 'number' ? choiceUsage.prompt_tokens : undefined,
      outputTokens: typeof choiceUsage.completion_tokens === 'number' ? choiceUsage.completion_tokens : undefined
    })
  }
  const delta = asRecord(choice.delta) ?? asRecord(choice.message)
  // 豆包 lite 260428 起：思考只给摘要，原文加密放在 encrypted_content（多轮工具调用要原样回传）
  const encrypted = delta ? str(delta.encrypted_content) : ''
  if (encrypted) ctx.encrypted = (ctx.encrypted ?? '') + encrypted
  if (delta && ctx.minimax) {
    /**
     * MiniMax（reasoning_split=true）：思考优先读官方示例里的 reasoning_details[].text，没有再读 reasoning_content；
     * 正文和思考都可能是累计全文，各走一个 CumulativeChannel 取真正新增的部分。
     */
    const detailItems = asArray(delta.reasoning_details)
    const details = detailItems.map((item) => str(asRecord(item)?.text)).join('')
    const firstDetail = asRecord(detailItems[0])
    if (firstDetail) ctx.minimax.detail = firstDetail
    const thought = details || str(delta.reasoning_content)
    if (thought) ctx.text.pushThinking(ctx.minimax.thinking.take(thought))
    ctx.text.pushText(ctx.minimax.content.take(str(delta.content)))
    consumeOpenAiToolDeltas(delta.tool_calls ?? (delta.function_call ? [{ function: delta.function_call }] : []), ctx)
  } else if (delta) {
    // 思考流：DeepSeek 用 reasoning_content，部分网关用 reasoning
    const reasoning = str(delta.reasoning_content) || str(delta.reasoning)
    if (reasoning) ctx.text.pushThinking(reasoning)
    else {
      /**
       * MiniMax（reasoning_split=true）把思考放在 reasoning_details[].text。
       * 官方流式示例把它当**累计全文**处理（new = text[len(buffer):]）——两种都兼容：
       * 新分片以已收到的全文开头就只取多出来的部分，否则当增量直接追加。
       */
      const details = asArray(delta.reasoning_details)
        .map((item) => str(asRecord(item)?.text))
        .join('')
      if (details) {
        const prev = ctx.reasoningSoFar ?? ''
        const cumulative = prev.length > 0 && details.startsWith(prev)
        ctx.text.pushThinking(cumulative ? details.slice(prev.length) : details)
        ctx.reasoningSoFar = cumulative ? details : prev + details
      }
    }
    ctx.text.pushText(str(delta.content))
    consumeOpenAiToolDeltas(delta.tool_calls ?? (delta.function_call ? [{ function: delta.function_call }] : []), ctx)
  }
  const finishReason = str(choice.finish_reason)
  return finishReason ? { finishReason } : null
}

/**
 * openai 兼容的 `delta.tool_calls`。
 * 没给 index 的按数组里的位置算（一帧里并排给了好几个调用时不能全挤到 0 号上），
 * 「同一个 index 上来了另一个调用」交给 ToolCallBuffer.delta 认。
 */
function consumeOpenAiToolDeltas(raw: unknown, ctx: StreamContext): void {
  const items = asArray(raw)
  items.forEach((item, position) => {
    const record = asRecord(item)
    if (!record) return
    const rawIndex = typeof record.index === 'string' && /^\d+$/.test(record.index) ? Number(record.index) : record.index
    const index = typeof rawIndex === 'number' && Number.isSafeInteger(rawIndex) && rawIndex >= 0 && rawIndex < 10000 ? rawIndex : position
    const fn = asRecord(record.function)
    ctx.tools.delta(index, str(record.id), str(fn?.name), argumentsText(fn?.arguments))
  })
}

/** claude：事件名本身带语义，工具入参走 input_json_delta。 */
function consumeClaudeFrame(frame: SseFrame, ctx: StreamContext): { finishReason?: string } | null {
  const payload = frame.data.trim()
  if (!payload) return null
  let json: unknown
  try {
    json = JSON.parse(payload)
  } catch {
    return null
  }
  const root = asRecord(json)
  if (!root) return null
  const type = str(root.type) || frame.event

  if (type === 'error') {
    const errorRecord = asRecord(root.error)
    throw new Error(str(errorRecord?.message) || 'Claude 在流里返回了错误')
  }
  if (type === 'message_start') {
    const usage = asRecord(asRecord(root.message)?.usage)
    if (usage) {
      ctx.emit({
        type: 'usage',
        inputTokens: typeof usage.input_tokens === 'number' ? usage.input_tokens : undefined
      })
    }
    return null
  }
  if (type === 'message' && Array.isArray(root.content)) {
    for (const item of root.content) {
      const block = asRecord(item)
      if (block?.type === 'text') ctx.text.pushText(str(block.text))
      if (block?.type === 'tool_use') ctx.tools.whole(ctx.tools.size, str(block.id), str(block.name), argumentsText(block.input) || '{}')
    }
    return {finishReason: str(root.stop_reason)}
  }
  if (type === 'content_block_start') {
    const index = typeof root.index === 'number' ? root.index : 0
    const block = asRecord(root.content_block)
    if (str(block?.type) === 'tool_use') {
      ctx.tools.start(index, str(block?.id), str(block?.name))
      const initial = asRecord(block?.input)
      if (initial && Object.keys(initial).length) ctx.tools.append(index, JSON.stringify(initial))
    }
    return null
  }
  if (type === 'content_block_delta') {
    const index = typeof root.index === 'number' ? root.index : 0
    const delta = asRecord(root.delta)
    const deltaType = str(delta?.type)
    if (deltaType === 'text_delta') ctx.text.pushText(str(delta?.text))
    else if (deltaType === 'thinking_delta') ctx.text.pushThinking(str(delta?.thinking))
    else if (deltaType === 'input_json_delta') ctx.tools.append(index, str(delta?.partial_json))
    return null
  }
  if (type === 'message_delta') {
    const usage = asRecord(root.usage)
    if (usage) {
      ctx.emit({
        type: 'usage',
        outputTokens: typeof usage.output_tokens === 'number' ? usage.output_tokens : undefined
      })
    }
    const stop = str(asRecord(root.delta)?.stop_reason)
    return stop ? { finishReason: stop } : null
  }
  if (type === 'message_stop') return {}
  return null
}

/** gemini：每帧是一个完整 candidate 片段，functionCall 整块给。 */
function consumeGeminiFrame(frame: SseFrame, ctx: StreamContext): { finishReason?: string } | null {
  const payload = frame.data.trim()
  if (!payload || payload === '[DONE]') return payload === '[DONE]' ? {} : null
  let json: unknown
  try {
    json = JSON.parse(payload)
  } catch {
    return null
  }
  const root = asRecord(json)
  const errorRecord = asRecord(root?.error)
  if (errorRecord) throw new Error(str(errorRecord.message) || 'Gemini 在流里返回了错误')
  const usage = asRecord(root?.usageMetadata)
  if (usage) {
    ctx.emit({
      type: 'usage',
      inputTokens: typeof usage.promptTokenCount === 'number' ? usage.promptTokenCount : undefined,
      outputTokens: typeof usage.candidatesTokenCount === 'number' ? usage.candidatesTokenCount : undefined
    })
  }
  const candidate = asRecord(asArray(root?.candidates)[0])
  if (!candidate) return null
  for (const part of asArray(asRecord(candidate.content)?.parts)) {
    const record = asRecord(part)
    if (!record) continue
    // thought=true 的 part 是思考内容，不能混进正文
    if (record.thought === true) {
      ctx.text.pushThinking(str(record.text))
      continue
    }
    ctx.text.pushText(str(record.text))
    const call = asRecord(record.functionCall)
    if (call && str(call.name)) {
      ctx.tools.whole(ctx.tools.size, str(call.id), str(call.name), JSON.stringify(call.args ?? {}), {
        id:str(call.id)||undefined, thoughtSignature:str(record.thoughtSignature)||undefined
      })
    }
  }
  const finish = str(candidate.finishReason)
  return finish ? { finishReason: finish } : null
}

/** 错误响应体里的 `error.type`（OpenAI 兼容格式；Kimi 用它区分限流和额度不足）。读不出来返回空串 */
function providerErrorType(raw: string): string {
  try {
    const root = asRecord(JSON.parse(raw))
    const error = asRecord(root?.error)
    return str(error?.type) || str(error?.code)
  } catch {
    return ''
  }
}

/** 建请求：把 llmChat 里那套 payload 构造复用过来，只多加 stream 开关。 */
type ApiStreamRequest = AgentStreamRequest & AgentChatRequest
async function buildRequest(input: ApiStreamRequest): Promise<
  | { ok: false; message: string }
  | {
    ok: true
    url: string
    headers: Record<string, string>
    body: unknown
    style: 'openai' | 'claude' | 'gemini'
    model: string
  }
> {
  const settings = await loadApiSettings()
  const id = input.providerId
  if (id === 'kling' || (isLocalProvider(id) && id !== 'llama')) {
    return { ok: false, message: '当前厂商不支持对话，请换成云端对话模型或本机 llama.cpp' }
  }
  const config = settings.providers[id]
  if (!providerConfigured(id, config)) {
    return { ok: false, message: id === 'llama' ? '请先在「API 配置 → llama.cpp」里填模型目录' : '请先在 API 设置里填好密钥并保存' }
  }
  // 本机 llama.cpp：先把 llama-server 起起来（或复用），请求按本地上下文瘦身（见 llamaChat.ts）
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
  const maxOutputTokens = input.maxOutputTokens && input.maxOutputTokens > 0 ? input.maxOutputTokens : 4096
  // 纯文本模型（vision:false）收到抓帧图片会整个请求 400：换成文字说明（见 stripImagesForTextModel）
  input = { ...input, messages: stripImagesForTextModel(input.messages, settings, id, model) }

  if (route.style === 'claude') {
    const packed = claudePayload(input.messages)
    return {
      ok: true,
      style: 'claude',
      model,
      url: joinUrl(route.base, '/v1/messages'),
      headers: {
        'x-api-key': fields.apiKey,
        'anthropic-version': fields.anthropicVersion || '2023-06-01'
      },
      body: {
        model,
        max_tokens: maxOutputTokens,
        stream: true,
        system: packed.system || undefined,
        messages: packed.messages,
        tools: claudeTools(input.tools)
      }
    }
  }

  if (route.style === 'gemini') {
    const packed = geminiContents(input.messages)
    const url = joinUrl(route.base, `/models/${encodeURIComponent(model)}:streamGenerateContent`)
    return {
      ok: true,
      style: 'gemini',
      model,
      url: `${url}?alt=sse&key=${encodeURIComponent(fields.apiKey)}`,
      headers: { 'x-goog-api-key': fields.apiKey },
      body: {
        systemInstruction: packed.system ? { parts: [{ text: packed.system }] } : undefined,
        contents: packed.contents,
        tools: geminiTools(input.tools),
        generationConfig: { maxOutputTokens }
      }
    }
  }

  const headers: Record<string, string> = { Authorization: `Bearer ${chatBearerKey(id, fields)}` }
  if (id === 'openai') {
    if (fields.organization) headers['OpenAI-Organization'] = fields.organization
    if (fields.project) headers['OpenAI-Project'] = fields.project
  }
  // Kimi 一次最多 128 个工具（见 capToolsFor），别家原样
  const tools = capToolsFor(id, input.tools, input.messages)
  return {
    ok: true,
    style: 'openai',
    model,
    url: joinUrl(route.base, '/chat/completions'),
    headers,
    body: {
      model,
      stream: true,
      // 有些兼容网关只在显式要求时才回 usage
      stream_options: { include_usage: true },
      // 字段名按厂商来：MiMo 认的是 max_completion_tokens，不是 max_tokens；DeepSeek 的 max 档上限更高
      ...openaiOutputLimit(id, input.maxOutputTokens, input.thinking === false ? undefined : input.thinkingEffort, model),
      // MiMo / DeepSeek 默认开着深度思考，显式传出来让开销可见、也可关；强度只有 DeepSeek 认
      ...mimoThinking(id, input.thinking),
      ...deepseekThinking(id, input.thinking, input.thinkingEffort),
      // 千问 / 豆包 / Kimi / MiniMax 各自的思考写法（见 llmChat 的 vendorThinking）；这里是流式，千问能开思考
      ...vendorThinking(id, model, input.thinking, input.thinkingEffort, { stream: true }),
      // MiMo 最前面垫官方推荐的系统提示词（身份 + 今天的日期），见 llmChat 的 withMimoIdentity
      messages: openaiMessages(withMimoIdentity(id, input.messages), id, model),
      tools: openaiTools(tools),
      tool_choice: tools?.length ? 'auto' : undefined,
      // 本机 llama.cpp：输出上限、Qwen3 思考开关
      ...localExtra
    }
  }
}

/** Only react to explicit schema rejections before any response has been
 * accepted. Keep tools and user intent intact. No token/quota/auth retries. */
function compatibleBody(raw:string, previous:string, input:ApiStreamRequest):string|undefined {
  if (!/unsupported|not (?:supported|allowed|available|permitted)|unknown (?:field|param)|unrecognized|extra (?:fields|inputs)|too many|at most|maximum|exceeds?|does not support|不支持|未知参数|最多|超出/i.test(raw)) return
  const body=JSON.parse(previous) as Record<string,unknown>
  let changed=false
  for (const optional of ['stream_options','parallel_tool_calls','tool_choice','thinking_budget','reasoning_effort']) {
    if (optional in body && raw.includes(optional)) {delete body[optional];changed=true}
  }
  if (!changed && body.stream === true && /\bstream(?:ing)?\b|流式/i.test(raw) && !/stream_options/i.test(raw)) {
    body.stream=false
    delete body.stream_options
    changed=true
  }
  if (!changed && Array.isArray(body.tools) && /tools?|functions?|工具/i.test(raw)) {
    const match=/(?:at most|maximum(?: (?:of|is))?|limit(?: is)?|最多|上限)\D{0,25}(\d{1,3})\b/i.exec(raw)
    const count=match ? Number(match[1]) : 0
    if (count>0 && count<body.tools.length) {
      body.tools=openaiTools(capToolsFor(input.providerId,input.tools,input.messages,count))
      changed=true
    }
  }
  if(changed)return JSON.stringify(body)
}

export async function runAgentChatStream(
  input: AgentStreamRequest,
  emit: (event: AgentStreamEvent) => void
): Promise<AgentStreamResult> {
  if (!input.streamId || running.has(input.streamId)) {
    const message = '对话请求标识缺失或正在使用中。'
    emit({ type: 'error', message })
    return { ok: false, message, retryable: false }
  }
  // Register before loading settings or preparing a local model. Stop must
  // work during startup, too. A later request may reuse a cancelled ID.
  const controller = new AbortController()
  running.set(input.streamId, controller)
  try {
    if (input.providerId === AGENT_PROVIDER) return await runLocalAgent(input, emit, controller.signal)
    const api = { ...input, providerId: input.providerId }
    if (api.providerId !== 'llama') return await runApiStream(api, emit, controller)
    try {
      return await withModel('llama', { model: api.modelId, signal: controller.signal },
        () => runApiStream(api, emit, controller))
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        emit({ type: 'aborted' })
        return { ok: false, aborted: true, message: '已停止' }
      }
      const message = error instanceof Error ? error.message : String(error)
      emit({ type: 'error', message })
      return { ok: false, message, retryable: false }
    }
  } finally {
    if (running.get(input.streamId) === controller) running.delete(input.streamId)
  }
}

async function runApiStream(input: ApiStreamRequest, emit: (event: AgentStreamEvent) => void, controller: AbortController): Promise<AgentStreamResult> {
  const built = await buildRequest(input)
  if (controller.signal.aborted) {
    emit({ type: 'aborted' })
    return {ok:false, aborted:true, message:'已停止'}
  }
  if (!built.ok) {
    emit({ type: 'error', message: built.message })
    return { ok: false, message: built.message }
  }

  const startedAt = Date.now()
  const text = new TextSink(emit)
  const tools = new ToolCallBuffer(emit)
  let finishReason: string | undefined
  let firstByteMs = 0

  /**
   * 看门狗（见 FIRST_BYTE_TIMEOUT_MS）。触发时记下是哪一种再 abort —— 和用户点停止共用同一个
   * controller，下面判「被中断」的分支都要先看 `stalled`，否则超时会被报成「已停止」。
   */
  let stalled: 'first-byte' | 'idle' | null = null
  let watchdog: ReturnType<typeof setTimeout> | null = null
  const arm = (ms: number, kind: 'first-byte' | 'idle'): void => {
    if (watchdog) clearTimeout(watchdog)
    watchdog = setTimeout(() => {
      stalled = kind
      controller.abort()
    }, ms)
  }
  const bodyText = JSON.stringify(built.body)
  /**
   * 首字节的计时从上传之前开始：带视频的请求体有几 MB，慢网络光上传就要几十秒，
   * 服务端读完视频也要时间。按请求体大小放宽（每 50KB 多给 1 秒，最多多给 3 分钟），
   * 免得把「还在传」误判成「卡住了」，再原样重传一遍。
   */
  const firstByteLimit = FIRST_BYTE_TIMEOUT_MS + Math.min(180_000, Math.floor(bodyText.length / 50_000) * 1000)
  arm(firstByteLimit, 'first-byte')
  // 用函数读：`stalled` 只在定时器回调里被改，直接写 if (stalled) 会被 TS 按初值 null 收窄
  const isStalled = (): boolean => stalled !== null
  const stalledResult = (): AgentStreamResult => {
    const message =
      stalled === 'first-byte'
        ? `模型 ${Math.round(firstByteLimit / 1000)} 秒没有返回任何内容（首字节超时）`
        : `流式输出中断：${IDLE_TIMEOUT_MS / 1000} 秒没有收到新数据`
    mainCount('agent.stream.timeout')
    mainLog('agent:stream', 'warn', '流式请求超时', {
      streamId: input.streamId,
      provider: input.providerId,
      model: built.model,
      类型: stalled,
      首字节ms: firstByteMs,
      ms: Date.now() - startedAt,
      已收字数: text.text.length,
      工具数: tools.size
    })
    emit({ type: 'error', message })
    return { ok: false, retryable: true, message, content: text.text, thinking: text.thinking }
  }

  mainLog('agent:stream', 'info', '流式请求开始', {
    streamId: input.streamId,
    provider: input.providerId,
    model: built.model,
    style: built.style,
    messages: input.messages.length,
    tools: input.tools?.length ?? 0,
    images: input.messages.reduce((sum, item) => sum + (item.images?.length ?? 0), 0)
  })

  try {
    const send = (body: string) => fetch(built.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...built.headers },
      body,
      signal: controller.signal
    })
    let request = bodyText
    let response = await send(request)
    let rejection = ''
    for (let attempt=0;attempt<2 && built.style==='openai' && (response.status===400 || response.status===422);attempt++) {
      rejection = await response.text().catch(()=>'')
      const adjusted = compatibleBody(rejection,request,input)
      if (!adjusted || controller.signal.aborted) break
      mainCount('agent.stream.compatibleRequest')
      request=adjusted
      rejection=''
      response=await send(request)
    }

    if (!response.ok) {
      const raw = rejection || await response.text().catch(() => '')
      const errorType = providerErrorType(raw)
      /**
       * 内容安全拦截按「被过滤」交回去：Kimi 是 HTTP 400 + error.type=content_filter（它的 finish_reason 里没有这一项，
       * 《错误说明》400 content_filter）。原来当普通失败、这一轮直接结束；交成 finishReason=content_filter，
       * 渲染进程那条「去图 / 换中性说法再发」的过滤重试才接得上（和 MiMo 走同一条路）。
       */
      if (response.status === 400 && /content_filter/i.test(errorType)) {
        mainCount('agent.stream.filtered400')
        mainLog('agent:stream', 'warn', '请求被内容安全拦下（HTTP 400 content_filter），按「被过滤」交给渲染进程重试', {
          streamId: input.streamId,
          provider: input.providerId,
          model: built.model
        })
        emit({ type: 'message-done', content: '', thinking: '', toolCalls: [], finishReason: 'content_filter' })
        return { ok: true, message: 'filtered', content: '', thinking: '', toolCalls: [], finishReason: 'content_filter' }
      }
      /**
       * 余额 / 额度不足也是 429（Kimi《错误说明》exceeded_current_quota_error：「账户额度不足」「余额不足，已停用」），
       * 但和限流不同，重试多少次都一样 —— 原来一律标可重试，白等三轮退避，最后给用户一段英文 JSON。
       */
      const quota = /exceeded_current_quota_error|insufficient_quota/i.test(errorType)
      const message = quota
        ? `账户余额 / 额度不足（${errorType}）：去${input.providerId === 'kimi' ? ' Kimi 开放平台' : '厂商控制台'}充值或检查额度后再试`
        : summarizeError(response.status, raw)
      mainCount('agent.stream.httpFailed')
      mainLog('agent:stream', 'warn', '流式请求被拒', {
        streamId: input.streamId,
        provider: input.providerId,
        model: built.model,
        status: response.status,
        message
      })
      emit({ type: 'error', message })
      // 限流 / 网关超时 / 5xx 标成可重发，渲染进程会退避后原样再发一次；额度不足重发没用
      return { ok: false, message, status: response.status, retryable: quota ? false : isRetryableStatus(response.status) }
    }
    if (!response.body) {
      const message = '服务端没有返回流（响应体为空），换非流式或检查网关是否支持 SSE'
      emit({ type: 'error', message })
      return { ok: false, message }
    }

    const ctx: StreamContext = {
      emit,
      text,
      tools,
      signal: controller.signal,
      ...(input.providerId === 'minimax' ? { minimax: { content: new CumulativeChannel(), thinking: new CumulativeChannel() } } : {})
    }
    const consume =
      built.style === 'claude'
        ? consumeClaudeFrame
        : built.style === 'gemini'
          ? consumeGeminiFrame
          : consumeOpenAiFrame

    for await (const frame of readSse(response.body, () => arm(IDLE_TIMEOUT_MS, 'idle'))) {
      if (controller.signal.aborted) break
      if (!firstByteMs) firstByteMs = Date.now() - startedAt
      const outcome = consume(frame, ctx)
      if (outcome?.finishReason) finishReason = outcome.finishReason
    }

    if (isStalled()) return stalledResult()
    if (controller.signal.aborted) {
      mainLog('agent:stream', 'info', '流被用户中断', {
        streamId: input.streamId,
        已收字数: text.text.length,
        工具数: tools.size,
        ms: Date.now() - startedAt
      })
      emit({ type: 'aborted' })
      return {
        ok: false,
        aborted: true,
        message: '已停止',
        content: text.text,
        thinking: text.thinking,
        toolCalls: tools.finish()
      }
    }

    const toolCalls = tools.finish()
    mainLog('agent:stream', 'info', '流式请求完成', {
      streamId: input.streamId,
      provider: input.providerId,
      model: built.model,
      首字节ms: firstByteMs,
      总ms: Date.now() - startedAt,
      正文字数: text.text.length,
      思考字数: text.thinking.length,
      工具调用: toolCalls.map((call) => call.name),
      finishReason,
      思考开关:
        input.providerId === 'mimo' || input.providerId === 'deepseek'
          ? input.thinking === false
            ? '关'
            : '开'
          : undefined,
      思考强度:
        input.providerId === 'deepseek' && input.thinking !== false ? (input.thinkingEffort ?? '默认 high') : undefined,
      ...usageBrief(ctx.usage)
    })
    // 一次都没吐出内容通常是「网关声明支持 SSE 但实际返回整包」，要能查到
    if (!text.text && !text.thinking && !toolCalls.length) {
      mainCount('agent.stream.empty')
      mainLog('agent:stream', 'warn', '流里什么都没有（可能网关不支持 SSE 或模型直接结束）', {
        streamId: input.streamId,
        finishReason
      })
      /**
       * 空响应按临时失败交回去（渲染进程会退避重发），不再当成「模型说完了」。
       * 以前返回 ok:true，循环把它当最终回复，这一轮就以「（模型没有输出内容）」收场 —— 用户看到的是 AI 自己停了。
       * 被过滤拦下的空回复例外：那不是网络问题，交给渲染进程的过滤重试去处理。
       */
      if (finishKind(finishReason) !== 'filtered') {
        const message = '模型这次什么都没返回（空响应），可能是网关临时故障或不支持流式'
        emit({ type: 'error', message })
        return { ok: false, retryable: true, message, finishReason }
      }
    }
    emit({
      type: 'message-done',
      content: text.text,
      thinking: text.thinking,
      toolCalls,
      finishReason
    })
    return {
      ok: true,
      message: 'ok',
      content: text.text,
      thinking: text.thinking,
      ...(ctx.encrypted ? { thinkingEncrypted: ctx.encrypted } : {}),
      // MiniMax：服务端给的条目元数据 + 拼完整的思考文本（流里可能是累计全文也可能是增量，text.thinking 已经是完整的）
      ...(ctx.minimax?.detail && text.thinking
        ? { thinkingDetails: [{ ...ctx.minimax.detail, text: text.thinking }] }
        : {}),
      toolCalls,
      finishReason
    }
  } catch (error) {
    // 看门狗掐断的也是 AbortError，先认出来，别报成「已停止」
    if (isStalled()) return stalledResult()
    const aborted = controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')
    if (aborted) {
      emit({ type: 'aborted' })
      return {
        ok: false,
        aborted: true,
        message: '已停止',
        content: text.text,
        thinking: text.thinking,
        toolCalls: tools.finish()
      }
    }
    mainCount('agent.stream.threw')
    const message = describeFetchError(error)
    // 断网、连接被重置、流被掐断（undici 报 terminated）、流里报限流 / 过载：都值得退避后重发
    const retryable = isTransientErrorText(message)
    mainLog('agent:stream', 'error', '流式请求异常', {
      streamId: input.streamId,
      provider: input.providerId,
      model: built.model,
      ms: Date.now() - startedAt,
      已收字数: text.text.length,
      message,
      可重试: retryable
    })
    emit({ type: 'error', message })
    return { ok: false, message, retryable, content: text.text, thinking: text.thinking }
  } finally {
    if (watchdog) clearTimeout(watchdog)
  }
}
