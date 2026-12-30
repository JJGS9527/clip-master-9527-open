import type { AGENT_PROVIDER } from './localAgents'
import type { AgentChatRequest, AgentToolCall } from './agentChat'

/**
 * 流式对话的事件协议（主进程 → 渲染进程）。
 *
 * 为什么要有这一层：原来 `agent:chat` 是一次 invoke 等整段回复，模型思考 + 多轮工具
 * 全部跑完才有输出，用户看到的是「转圈很久，然后一屁股全出来」。真正的 AI 剪辑窗口必须
 * 边想边说、边调工具边报进度，所以把一次请求拆成一串事件推过来。
 *
 * 事件粒度参照 OpenChatCut 的 AgentEvent：正文增量、思考增量、工具入参增量分开，
 * UI 才能分别渲染「正在说」「正在想」「正在调用 xxx」。
 */
export type AgentStreamEvent =
  /** 模型开始产出可见正文（用来把「思考中…」切成「正在回答」） */
  | { type: 'text-start' }
  /** 可见正文增量 */
  | { type: 'text-delta'; delta: string }
  /** 思考/推理增量（DeepSeek reasoning_content、Claude thinking、Gemini thought） */
  | { type: 'thinking-delta'; delta: string }
  /** 模型开始拼一个工具调用（此时参数还没拼完） */
  | { type: 'tool-input-start'; index: number; id: string; name: string }
  /** 工具入参 JSON 的增量（逐字拼出来的，用来在 UI 上滚动显示） */
  | { type: 'tool-input-delta'; index: number; delta: string }
  /** 本次请求结束：给出完整正文、思考、以及拼好的工具调用 */
  | {
    type: 'message-done'
    content: string
    thinking: string
    toolCalls: AgentToolCall[]
    finishReason?: string
  }
  /** token 用量（能拿到就报，用来在 UI 上显示上下文占用） */
  | { type: 'usage'; inputTokens?: number; outputTokens?: number }
  /** 请求失败（HTTP 错误、鉴权失败、网络中断） */
  | { type: 'error'; message: string }
  /** 被用户中断 */
  | { type: 'aborted' }

/** IPC 上的封装：一个渲染进程可能同时开多个会话，用 streamId 区分。 */
export type AgentStreamPacket = {
  streamId: string
  event: AgentStreamEvent
}

export type AgentStreamRequest = Omit<AgentChatRequest, 'providerId'> & {
  providerId: AgentChatRequest['providerId'] | typeof AGENT_PROVIDER
  streamId: string
  /** 期望的最大输出 token，不传按厂商默认（见 main/llmChat.ts 的 openaiOutputLimit） */
  maxOutputTokens?: number
}

/** 流式请求的最终结果（invoke 的返回值，事件已经单独推过了）。 */
export type AgentStreamResult = {
  ok: boolean
  message: string
  content?: string
  thinking?: string
  /** 思考内容的加密原文（豆包 lite 260428 的 encrypted_content），跟着这条 assistant 消息原样回传 */
  thinkingEncrypted?: string
  /** MiniMax（reasoning_split=true）的 reasoning_details：服务端给的条目 + 完整思考文本，多轮工具调用要完整回传 */
  thinkingDetails?: Array<Record<string, unknown>>
  toolCalls?: AgentToolCall[]
  aborted?: boolean
  /**
   * 厂商给的结束原因（原样透传：openai 的 stop / length / tool_calls / content_filter，
   * claude 的 end_turn / max_tokens，gemini 的 STOP / MAX_TOKENS / SAFETY …）。
   *
   * 以前只放在 message-done 事件里，而渲染进程的循环不看那条事件 —— 于是「被内容安全过滤拦下」
   * 的一句套话被当成最终回复，「输出撞到上限被截断」的半截工具参数被当成正常调用执行。
   * 归一化见 {@link finishKind}。
   */
  finishReason?: string
  /**
   * 这次失败是临时性的（超时、断流、限流、5xx、空响应），隔几秒原样重发多半就好了。
   * 鉴权、参数错误这类重发多少次都一样的不标。
   */
  retryable?: boolean
  /** HTTP 失败时的状态码（排查用） */
  status?: number
}

/** 结束原因归成三类：正常结束 / 被内容安全过滤拦下 / 撞到输出上限被截断。 */
export type FinishKind = 'normal' | 'filtered' | 'length'

/**
 * 把各家的结束原因归一化。
 *
 * - 过滤：openai 兼容的 `content_filter`（MiMo 就是它）、gemini 的 `SAFETY` / `PROHIBITED_CONTENT` /
 *   `BLOCKLIST` / `SPII` / `RECITATION`、claude 的 `refusal`、部分国产网关的 `sensitive`；
 * - 截断：openai 的 `length`、claude 和 gemini 的 `max_tokens` / `MAX_TOKENS`。
 */
export function finishKind(reason: string | undefined): FinishKind {
  const value = (reason ?? '').trim().toLowerCase()
  if (!value) return 'normal'
  if (/content_filter|safety|prohibited|blocklist|spii|sensitive|refusal|recitation/.test(value)) return 'filtered'
  if (value === 'length' || value === 'max_tokens' || value === 'max_output_tokens') return 'length'
  return 'normal'
}

/**
 * 哪些 HTTP 状态值得自动重发：请求超时、限流、服务端临时故障（含网关 502/503/504、Claude 的 529 过载）。
 * 4xx 的参数 / 鉴权 / 余额错误重发多少次都一样，不重发。
 */
export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || (status >= 500 && status !== 501 && status !== 505)
}

/** 网络层 / 厂商流里报的错，代表「过一会儿再发多半就好了」的那些 */
const TRANSIENT_ERROR =
  /timed? ?out|timeout|超时|ECONNRESET|ECONNREFUSED|ECONNABORTED|ETIMEDOUT|EPIPE|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH|ENETDOWN|socket hang up|fetch failed|terminated|other side closed|UND_ERR|network ?error|rate.?limit|too many requests|overloaded|server (is )?busy|temporarily unavailable|service unavailable|bad gateway|服务繁忙|系统繁忙|限流|请稍后重试|稍后再试/i

export function isTransientErrorText(message: string | undefined): boolean {
  return Boolean(message && TRANSIENT_ERROR.test(message))
}

export const AGENT_STREAM_CHANNEL = 'agent:stream'
export const AGENT_STREAM_EVENT_CHANNEL = 'agent:streamEvent'
export const AGENT_STREAM_ABORT_CHANNEL = 'agent:streamAbort'
