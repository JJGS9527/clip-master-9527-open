/**
 * 本机 llama.cpp 当对话模型时，请求要先「瘦身」才放得进本地模型的上下文。
 *
 * AI 剪辑每轮的固定开销：系统提示约 1.3 万 token、常用工具（约 80 个）的完整说明约 2.8 万 token；
 * 本地 Qwen3 的上下文只有 40960 —— 原样发过去，第一轮就超长被拒（或者把对话历史挤没）。所以：
 * - 工具：先保住这段对话里最近用到 / 点到名的，再按 LOCAL_FIRST（剪辑最常用的几十个）、再按原顺序补，
 *   直到占满工具预算；每个工具的说明只留第一句，参数说明截短（参数本身一个不少，模型照样能正确调用）；
 * - 历史：系统提示全留；放不下时从最早的对话开始整轮丢（助手的工具调用和它的工具结果一起丢，不会留下半截），
 *   再不够就把很长的工具结果截短；丢了多少在系统提示末尾说一句。
 * 云端厂商不走这里。
 */
import type { AgentChatMessage, AgentChatRequest, AgentToolDef } from '../shared/agentChat'
import { FALLBACK_MODELS, modelsOfKind, isInstalledModel, type ApiSettings } from '../shared/apiSettings'
import { mainLog } from './fileLog'
import { ensureLlamaServer } from './llamaServer'

/** 本地模型每轮一定带上的剪辑常用工具（按重要性排；不在这次请求的工具表里的忽略） */
const LOCAL_FIRST = [
  'load_skill',
  'search_tools',
  'search_skills',
  'update_plan',
  'read_timeline',
  'batch_edit',
  'split_clip',
  'trim_clip',
  'move_clip',
  'delete_clip',
  'set_playhead',
  'select_clip',
  'undo_edit',
  'describe_clip_timing',
  'set_clip_props',
  'list_assets',
  'import_media',
  'place_asset',
  'transcribe_media',
  'get_transcript',
  'auto_rough_cut',
  'apply_cut_ranges',
  'find_retakes',
  'add_subtitles_from_transcript',
  'add_subtitle',
  'edit_subtitle_text',
  'style_subtitles',
  'graphic_element',
  'timeline_elements',
  'set_packaging_params',
  'set_param_keyframes',
  'add_effect',
  'add_transition',
  'add_music_bed',
  'add_sfx',
  'generate_voiceover',
  'generate_asset',
  'capture_preview',
  'export_video',
  'check_environment'
]

/** 汉字为主的文本约 1.6 字一个 token，JSON（工具 schema、参数）约 2.9 字一个（Qwen3 分词器实测） */
const textTok = (s: string): number => Math.ceil(s.length / 1.6)
const jsonTok = (s: string): number => Math.ceil(s.length / 2.9)

function firstSentence(s: string, max: number): string {
  const t = String(s || '').trim()
  const i = t.search(/[。！？\n]/)
  const head = i > 0 ? t.slice(0, i + 1) : t
  return head.length > max ? `${head.slice(0, max)}…` : head
}

function compactSchema(p: unknown): unknown {
  if (!p || typeof p !== 'object') return p
  if (Array.isArray(p)) return p.map(compactSchema)
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
    if (k === 'description') out[k] = firstSentence(String(v), 60)
    else if (k === 'examples' || k === 'default') continue
    else out[k] = compactSchema(v)
  }
  return out
}

function compactTool(t: AgentToolDef): AgentToolDef {
  return { ...t, description: firstSentence(t.description, 160), parameters: compactSchema(t.parameters) as AgentToolDef['parameters'] }
}

function msgTok(m: AgentChatMessage): number {
  let n = 8 + textTok(m.content || '')
  for (const c of m.toolCalls ?? []) n += jsonTok(c.arguments || '') + 12
  n += (m.images?.length ?? 0) * 800
  return n
}

/** 挑工具：最近点到的 → LOCAL_FIRST → 其余按原顺序，压缩后放满预算为止。返回的顺序和原表一致（前缀缓存稳定） */
export function pickLocalTools(tools: AgentToolDef[] | undefined, messages: AgentChatMessage[], budgetTok: number): { tools: AgentToolDef[] | undefined; dropped: number } {
  if (!tools?.length) return { tools, dropped: 0 }
  const names = new Set(tools.map((t) => t.name))
  const recent: string[] = []
  for (const m of messages.slice(-12).reverse()) {
    for (const c of m.toolCalls ?? []) if (names.has(c.name)) recent.push(c.name)
    for (const hit of (m.content || '').matchAll(/[a-z][a-z0-9_]{2,63}/g)) if (names.has(hit[0])) recent.push(hit[0])
  }
  const order = [...new Set([...recent, ...LOCAL_FIRST.filter((n) => names.has(n)), ...tools.map((t) => t.name)])]
  const compact = new Map(tools.map((t) => [t.name, compactTool(t)]))
  const keep = new Set<string>()
  let used = 0
  for (const name of order) {
    const t = compact.get(name)!
    const cost = jsonTok(JSON.stringify({ name: t.name, description: t.description, parameters: t.parameters })) + 10
    if (used + cost > budgetTok) continue
    keep.add(name)
    used += cost
  }
  const out = tools.filter((t) => keep.has(t.name)).map((t) => compact.get(t.name)!)
  return { tools: out, dropped: tools.length - out.length }
}

/** 历史放进预算：整轮丢最早的；还不够就截短工具结果 */
export function fitLocalHistory(messages: AgentChatMessage[], budgetTok: number): { messages: AgentChatMessage[]; dropped: number; trimmed: number } {
  const sys = messages.filter((m) => m.role === 'system')
  let rest = messages.filter((m) => m.role !== 'system')
  const sysTok = sys.reduce((a, m) => a + msgTok(m), 0)
  const total = (): number => sysTok + rest.reduce((a, m) => a + msgTok(m), 0)
  // 先把老的超长工具结果截短（最近 4 条不动）
  let trimmed = 0
  rest = rest.map((m, i) => {
    if (m.role !== 'tool' || i >= rest.length - 4 || (m.content || '').length <= 4000) return m
    trimmed++
    return { ...m, content: `${m.content.slice(0, 3000)}\n…（这段工具结果太长，为了放进本地模型的上下文截掉了后面 ${m.content.length - 3000} 字）` }
  })
  let dropped = 0
  // 整轮丢：从头起，丢到下一条 user 之前（保证不会留下没有调用的工具结果）；最后一条 user 之后的一律保留
  const lastUser = (): number => {
    for (let i = rest.length - 1; i >= 0; i--) if (rest[i].role === 'user') return i
    return 0
  }
  while (total() > budgetTok && lastUser() > 0) {
    let cut = 1
    while (cut < rest.length && rest[cut].role !== 'user') cut++
    if (cut > lastUser()) cut = lastUser()
    dropped += cut
    rest = rest.slice(cut)
  }
  // 还超：最后这轮里的工具结果也截短
  if (total() > budgetTok) {
    rest = rest.map((m) => {
      if (m.role !== 'tool' || (m.content || '').length <= 1500) return m
      trimmed++
      return { ...m, content: `${m.content.slice(0, 1200)}\n…（截短了，原文 ${m.content.length} 字）` }
    })
  }
  const note: AgentChatMessage[] = dropped
    ? [{ role: 'system', content: `（本机模型上下文有限：这段会话更早的 ${dropped} 条消息没有发给你。需要之前的结果时重新读取，比如 read_timeline。）` }]
    : []
  return { messages: [...sys, ...note, ...rest], dropped, trimmed }
}

/** 没指定模型时：设置里的默认 → 本机已装的第一个 → 目录里的第一个 */
export function llamaDefaultModel(settings: ApiSettings, requested?: string): string {
  const config = settings.providers.llama
  const want = requested?.trim() || config.fields.defaultModel?.trim()
  if (want) return want
  // 目录（FALLBACK_MODELS.llama）按推荐排：装了的里面挑最靠前的那个（12GB 卡上 8B 比 4B 好用得多）
  const chat = modelsOfKind(config.models, 'chat')
  const rank = (id: string): number => {
    const i = FALLBACK_MODELS.llama.findIndex((m) => m.id === id)
    return i < 0 ? 999 : i
  }
  const installed = chat.filter((m) => isInstalledModel(m)).sort((a, b) => rank(a.id) - rank(b.id))
  return (installed[0] ?? chat[0])?.id ?? ''
}

/**
 * 起服务（或复用）+ 按上下文瘦身。返回要发的 base / model / messages / tools，和请求体里额外的字段。
 */
export async function prepareLlama(
  settings: ApiSettings,
  input: Pick<AgentChatRequest, 'messages' | 'tools' | 'modelId' | 'thinking'> & { maxOutputTokens?: number }
): Promise<
  | { ok: false; message: string }
  | { ok: true; base: string; model: string; messages: AgentChatMessage[]; tools: AgentToolDef[] | undefined; extra: Record<string, unknown> }
> {
  const fields = settings.providers.llama.fields
  const model = llamaDefaultModel(settings, input.modelId)
  if (!model) return { ok: false, message: '还没选本地对话模型：在「API 配置 → llama.cpp」里下载一个' }
  const up = await ensureLlamaServer(fields, model)
  if (!up.ok) return { ok: false, message: up.message }
  const out = Math.min(input.maxOutputTokens && input.maxOutputTokens > 0 ? input.maxOutputTokens : 8192, Math.floor(up.ctx / 4))
  const budget = up.ctx - out - 600
  const toolBudget = Math.min(9000, Math.floor(budget * 0.25))
  const t = pickLocalTools(input.tools, input.messages, toolBudget)
  const toolTok = t.tools ? jsonTok(JSON.stringify(t.tools)) : 0
  const h = fitLocalHistory(input.messages, budget - toolTok)
  if (t.dropped || h.dropped || h.trimmed)
    mainLog('llama', 'info', '请求瘦身（放进本地模型上下文）', {
      上下文: up.ctx,
      工具: `${t.tools?.length ?? 0}/${input.tools?.length ?? 0}`,
      丢掉早期消息: h.dropped,
      截短工具结果: h.trimmed
    })
  // Qwen3 的深度思考：显式关掉才关（思考让工具调用更稳，但每轮多几秒）
  const extra: Record<string, unknown> = { max_tokens: out, chat_template_kwargs: { enable_thinking: input.thinking !== false } }
  return { ok: true, base: up.base, model: up.model, messages: h.messages, tools: t.tools, extra }
}
