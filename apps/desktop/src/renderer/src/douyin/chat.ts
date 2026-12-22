/**
 * 抖音助手窗口自己的 AI 对话（不加载编辑器包，只用 window.desktop）：
 * 流式请求（agentChatStream）→ 模型要调工具就执行 → 结果喂回去 → 直到模型给出回复。
 *
 * 工具：抖音的 douyin_*（renderer/src/lib/douyinTools.ts，和 AI 剪辑同一份）、四个剪辑工具（由主进程转给主窗口执行）、
 * 转交给 AI 剪辑（ask_ai_editor）。模型用 AI 剪辑对话里选的那个（没选就按 API 配置挑）。
 * 对话存在本窗口的 localStorage（kb.douyinAssistant.chat.v1），只留最近的。
 */
import type { AgentChatMessage, AgentToolCall, AgentToolDef } from '../../../shared/agentChat'
import type { ApiProviderId } from '../../../shared/apiSettings'
import { ASK_AI_EDITOR_DEF, DOUYIN_TOOL_DEFS } from '../../../shared/douyinTools'
import { FROM_EDITOR_MARK, isEditorToolForAssistant, type DaState } from '../../../shared/douyinAssistant'
import { runDouyinTool } from '../lib/douyinTools'
import { pickModel } from '../lib/modelPick'

export type ChatItem =
  | { id: string; kind: 'user'; text: string; at: number; fromEditor?: boolean }
  | { id: string; kind: 'assistant'; text: string; at: number; streaming?: boolean; error?: boolean }
  | { id: string; kind: 'tool'; name: string; args: string; result?: string; at: number; running?: boolean }

export type ChatSnapshot = { items: ChatItem[]; running: boolean; model: string; status: string }

const KEY = 'kb.douyinAssistant.chat.v1'
const MAX_ROUNDS = 30
const MAX_HISTORY = 80

const uid = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export const SYSTEM_PROMPT = [
  '你是「抖音助手」，剪辑高手9527 软件里帮用户运营**他自己的**抖音号的助手。所有抖音操作都走抖音官方接口（douyin_* 工具）。',
  '能做：发布（只发抖音）、作品复盘、评论回复、抖音搜索。还能直接调四个剪辑工具：export_video（导出当前工程）、read_timeline（读时间线）、get_transcript（读字幕 / 转写）、list_assets（查素材库）；改视频、剪辑这类事用 ask_ai_editor 交给 AI 剪辑。',
  '',
  '规矩：',
  '1. 先 douyin_status。没登录就 douyin_login：二维码会显示在工具结果下面，你在回复里原样写提示语和《CLI 使用说明》链接，请用户扫码后回复「已确认」，再 douyin_login({check:true}) 核对。没核对成功不要说已登录。',
  '2. 发布：要有导出好的视频文件（用户给的路径、export_video 导出的、或者用户在「发布」页选的）。douyin_publish step:"plan" → 把方案原样给用户看（尤其是作品描述全文）→ 用户同意后 step:"confirm"（会弹确认框）。笼统的「帮我发」只授权你准备方案。' +
  '标题口语、有钩子，不编造视频里没有的事实、数字和承诺，不用「震惊」「必看」；话题 3–5 个，和内容相关。作品描述末尾的 AI 声明是程序按设置加的，不用你写。',
  '3. 作品复盘：douyin_my_videos 拿数据，挑表现最好和最差的几条 douyin_video 读文稿，对比点赞 / 评论 / 分享 / 收藏，说清楚哪类内容、开头、标题表现好，为什么，下一条拍什么（给 2–3 个具体选题）。只用官方返回的数据，没有的数据（比如播放量）就说没有，不要编。',
  '4. 评论：douyin_comments 拿真实评论 ID；挑出值得回的（提问、夸奖、建议、误解），用账号本人的口吻起草，每条不一样、不超过 100 字；投诉、隐私、法律、骂人的不代回，单独列出来给用户。' +
  'douyin_reply_comments step:"plan" 出清单 → 给用户看 → 用户同意后 step:"confirm"。一份最多 20 条，程序会一条条间隔发，出错就停。',
  '5. 搜索：douyin_search，只取需要的条数；视频结果里有文稿就直接用，不用再读。看同题材爆款时总结它们的开头、结构、标题套路，不要照抄。',
  '6. 回复用户说人话：不贴 JSON、token、内部 ID 堆；不说「CLI 返回 success」。结果不确定（超时、不知道发没发出去）就照实说，**不要自己重发**；只说「投稿已提交 / 回复已提交」，核对到了才说已发布。',
  `7. 消息开头是「${FROM_EDITOR_MARK}」时：是 AI 剪辑交来的事，用户不一定在看这个窗口 —— 方案照样要出，出完直接调 confirm（确认框会弹出来，用户亲手点了才算同意）；做完用几句话汇报结果（作品链接、要用户处理的事）。这时不要再转交回 AI 剪辑。`,
  '8. 不做批量营销、刷量刷评、导流、冒充他人或官方；不替用户回别人的私信（这个接口没有私信）。',
  '9. 抖音工具报「要登录」就 douyin_login；报「实验功能关着」就告诉用户到主窗口「设置 → 实验功能」打开「抖音助手」。'
].join('\n')

function load(): { items: ChatItem[]; history: AgentChatMessage[] } {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { items?: ChatItem[]; history?: AgentChatMessage[] }
    return { items: Array.isArray(raw.items) ? raw.items.slice(-200) : [], history: Array.isArray(raw.history) ? raw.history.slice(-MAX_HISTORY) : [] }
  } catch {
    return { items: [], history: [] }
  }
}

/** 历史裁到最近的：从一条 user 消息开始，不留孤立的 tool 结果 */
function trimHistory(history: AgentChatMessage[]): AgentChatMessage[] {
  if (history.length <= MAX_HISTORY) return history
  let start = history.length - MAX_HISTORY
  while (start < history.length && history[start].role !== 'user') start += 1
  return history.slice(start)
}

const clip = (text: string, n: number): string => (text.length > n ? `${text.slice(0, n)}\n…（后面还有 ${text.length - n} 字，已截断）` : text)

export class DouyinChat {
  items: ChatItem[]
  private history: AgentChatMessage[]
  private running = false
  private abort: (() => void) | null = null
  private stopped = false
  private status = ''
  private listeners = new Set<() => void>()
  private stateRef: () => DaState | null

  constructor(stateRef: () => DaState | null) {
    const saved = load()
    this.items = saved.items.map((item) => (item.kind === 'assistant' && item.streaming ? { ...item, streaming: false } : item.kind === 'tool' && item.running ? { ...item, running: false, result: item.result ?? '（窗口关掉时还在跑）' } : item))
    this.history = saved.history
    this.stateRef = stateRef
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(): void {
    for (const fn of this.listeners) fn()
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify({ items: this.items.slice(-200), history: trimHistory(this.history) }))
    } catch {
      // 存不下就算了（太长）：下次打开从头开始
    }
  }

  snapshot(model: string): ChatSnapshot {
    return { items: this.items, running: this.running, model, status: this.status }
  }

  isRunning(): boolean {
    return this.running
  }

  clear(): void {
    if (this.running) return
    this.items = []
    this.history = []
    this.save()
    this.emit()
  }

  stop(): void {
    this.stopped = true
    this.abort?.()
  }

  private tools(fromEditor: boolean): AgentToolDef[] {
    const editor = this.stateRef()?.editor
    const editorTools = editor?.connected ? editor.editorTools.filter((t) => isEditorToolForAssistant(t.name)) : []
    return [...DOUYIN_TOOL_DEFS, ...editorTools, ...(fromEditor ? [] : [ASK_AI_EDITOR_DEF])]
  }

  private async model(): Promise<{ providerId: ApiProviderId; modelId: string; label: string } | null> {
    const settings = await window.desktop.getApiSettings().catch(() => null)
    const editor = this.stateRef()?.editor
    const prefer = editor?.connected && editor.providerId ? { providerId: editor.providerId, ...(editor.modelId ? { modelId: editor.modelId } : {}) } : null
    const pick = pickModel(settings, { prefer })
    return pick ? { providerId: pick.providerId, modelId: pick.modelId, label: `${pick.providerId} / ${pick.modelName || pick.modelId}` } : null
  }

  async modelLabel(): Promise<string> {
    return (await this.model())?.label ?? '（没有可用的对话模型：到主窗口「API配置」里启用一家）'
  }

  private setStatus(text: string): void {
    this.status = text
    this.emit()
  }

  private async runTool(call: AgentToolCall): Promise<string> {
    let args: Record<string, unknown> = {}
    try {
      const parsed = JSON.parse(call.arguments || '{}') as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) args = parsed as Record<string, unknown>
    } catch {
      return JSON.stringify({ ok: false, message: '工具参数不是合法 JSON，按说明重写一次' })
    }
    const douyin = await runDouyinTool(call.name, args, 'assistant')
    if (douyin) return douyin.content
    if (isEditorToolForAssistant(call.name)) {
      const editor = this.stateRef()?.editor
      if (!editor?.connected) return JSON.stringify({ ok: false, message: '主窗口（AI 剪辑）没连上：让用户回到主窗口，从菜单栏「抖音助手」重新打开这个窗口' })
      const r = await window.desktop.douyinAssistantEditorTool(call.name, JSON.stringify(args))
      return r.ok ? r.content : JSON.stringify({ ok: false, message: r.content })
    }
    return JSON.stringify({ ok: false, message: `没有这个工具：${call.name}` })
  }

  /** 发一条消息，跑完这一轮。返回最后的回复（转交任务用） */
  async send(text: string, options: { fromEditor?: boolean } = {}): Promise<{ ok: boolean; content: string }> {
    const body = text.trim()
    if (!body) return { ok: false, content: '没写内容' }
    if (this.running) return { ok: false, content: '抖音助手正在忙上一件事，等它做完再说' }
    const model = await this.model()
    if (!model) return { ok: false, content: '没有可用的对话模型：到主窗口「API配置」里启用一家并填好密钥' }
    this.running = true
    this.stopped = false
    const fromEditor = options.fromEditor === true
    this.items = [...this.items, { id: uid(), kind: 'user', text: body, at: Date.now(), ...(fromEditor ? { fromEditor: true } : {}) }]
    this.history.push({ role: 'user', content: body })
    this.save()
    this.emit()
    let final = ''
    let ok = true
    try {
      for (let round = 0; round < MAX_ROUNDS; round += 1) {
        if (this.stopped) throw new Error('已停止')
        const replyId = uid()
        this.items = [...this.items, { id: replyId, kind: 'assistant', text: '', at: Date.now(), streaming: true }]
        this.setStatus(round === 0 ? '正在想…' : '接着做…')
        const updateReply = (patch: Partial<Extract<ChatItem, { kind: 'assistant' }>>): void => {
          this.items = this.items.map((item) => (item.id === replyId && item.kind === 'assistant' ? { ...item, ...patch } : item))
          this.emit()
        }
        let streamed = ''
        const stream = window.desktop.agentChatStream(
          {
            streamId: uid(),
            providerId: model.providerId,
            modelId: model.modelId,
            messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...trimHistory(this.history)],
            tools: this.tools(fromEditor),
            thinking: false
          },
          (event) => {
            if (event.type === 'text-delta') {
              streamed += event.delta
              updateReply({ text: streamed })
            } else if (event.type === 'tool-input-start') this.setStatus(`准备调用 ${event.name}…`)
          }
        )
        this.abort = stream.abort
        const r = await stream.done
        this.abort = null
        if (r.aborted || this.stopped) throw new Error('已停止')
        if (!r.ok) {
          updateReply({ text: `模型请求失败：${r.message}`, streaming: false, error: true })
          ok = false
          final = `模型请求失败：${r.message}`
          break
        }
        const content = (r.content ?? streamed).trim()
        const calls = r.toolCalls ?? []
        this.history.push({ role: 'assistant', content, ...(calls.length ? { toolCalls: calls } : {}), ...(r.thinking ? { reasoningContent: r.thinking } : {}) })
        if (content) updateReply({ text: content, streaming: false })
        else this.items = this.items.filter((item) => item.id !== replyId)
        if (!calls.length) {
          final = content
          break
        }
        for (const call of calls) {
          const toolId = uid()
          this.items = [...this.items, { id: toolId, kind: 'tool', name: call.name, args: call.arguments, at: Date.now(), running: true }]
          this.setStatus(`正在 ${call.name}…`)
          const result = this.stopped ? JSON.stringify({ ok: false, message: '用户点了停止，没有执行' }) : await this.runTool(call)
          this.items = this.items.map((item) => (item.id === toolId && item.kind === 'tool' ? { ...item, result, running: false } : item))
          this.history.push({ role: 'tool', toolCallId: call.id, name: call.name, content: clip(result, 20_000) })
          this.save()
          this.emit()
        }
        if (round === MAX_ROUNDS - 1) {
          final = '这一轮的步数用完了，还没做完：再发一句「继续」接着做'
          this.items = [...this.items, { id: uid(), kind: 'assistant', text: final, at: Date.now() }]
        }
      }
    } catch (error) {
      ok = false
      final = error instanceof Error ? error.message : String(error)
      this.items = [...this.items.map((item) => (item.kind === 'assistant' && item.streaming ? { ...item, streaming: false } : item.kind === 'tool' && item.running ? { ...item, running: false, result: '（停止了）' } : item)), { id: uid(), kind: 'assistant', text: final === '已停止' ? '已停止。' : `出错了：${final}`, at: Date.now(), error: true }]
      // 停在工具调用中间：补上没执行的工具结果，保证历史里调用和结果一一配对
      let at = this.history.length - 1
      while (at >= 0 && this.history[at].role === 'tool') at -= 1
      const asked = at >= 0 ? this.history[at] : undefined
      if (asked?.role === 'assistant' && asked.toolCalls?.length) {
        const answered = new Set(this.history.slice(at + 1).map((m) => m.toolCallId))
        for (const call of asked.toolCalls) {
          if (!answered.has(call.id)) this.history.push({ role: 'tool', toolCallId: call.id, name: call.name, content: JSON.stringify({ ok: false, message: '用户停止了，没有执行' }) })
        }
      }
    } finally {
      this.running = false
      this.abort = null
      this.status = ''
      this.save()
      this.emit()
    }
    return { ok, content: final }
  }
}
