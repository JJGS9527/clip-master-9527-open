/**
 * 送给模型的历史怎么裁、怎么修。
 *
 * 从 agentRun.ts 拆出来的纯函数：不碰 store、不碰 window，也不写日志（统计数字交回调用方去记），
 * 所以 tmp-audit 的自检台能直接打包进 Node 里跑 —— 这里的每一个坑（裁剪把前文全丢了、
 * 工具调用和结果配不上对导致整个会话 400）都是靠真实日志才发现的，得有回归检查兜住。
 */
import type { AgentChatMessage, AgentTextPart, AgentToolCall } from '../../../shared/agentChat'
import { FALLBACK_MODELS, modelsOfKind, type ApiProviderId, type ApiSettings } from '../../../shared/apiSettings'

/** 单条工具/系统结果超过这个长度就截断（转写、时间线快照可能很长） */
export const TOOL_CLIP = 3000
/** 送给模型的历史总字符预算（图片按每张固定成本计入，见 IMAGE_COST）。窗口大的模型见 historyBudgetFor */
export const HISTORY_BUDGET = 26000
/**
 * 大窗口模型（≥128K token，MiMo V2.6 全系是 1M）的历史预算。
 *
 * 2.6 万字是给 32K 窗口时代定的。日志里 MiMo 做一条六个场景的 MG 片，每条消息开头都在裁：
 * 「保留历史 50、丢弃历史 106」—— 前面定好的分镜、每个场景写到哪一步全被裁掉，
 * 模型接着「继续」时只能从头问、或者按记忆重写。1M 窗口下 6 万字（约 4 万 token）仍然很宽裕。
 */
export const LARGE_HISTORY_BUDGET = 60000
/** 窗口多大算「大」 */
const LARGE_CONTEXT_TOKENS = 128_000
/**
 * 文本附件（文档、代码、字幕、粘贴的长文本）单独一笔预算，从最新往回分。
 *
 * 不和 HISTORY_BUDGET 共用：一份两万字的稿子要是按正文计，最新一条消息就把预算吃光，
 * 前面聊的全被裁掉；下一轮它自己又会因为「太贵」被整条丢掉，模型接着问稿子里的事就答不上来。
 * 分开记账后，放得下的附件原样跟着历史走，放不下的只留一行「按路径重读」的提示。
 */
export const TEXT_BUDGET = 40000
/** 只保留最近这几条消息里的画面，更早的图片丢掉（太占 token） */
export const KEEP_IMAGE_TAIL = 4
/**
 * 一张图按多少字符计入预算。
 *
 * 以前按 base64 长度计：一张 720p JPEG 就有六七万字符，比整个预算（2.6 万）还大。
 * 结果是「最后一条消息带图」时，裁剪循环从第二条起就 break —— 用户往输入框里附一张合成帧，
 * 前面聊了半天的上下文全被裁掉，模型像失忆一样从头问。
 * 厂商对图片的计费和 base64 长短无关，是按分辨率切块、每张一千来个 token，
 * 所以这里按张计一个固定成本，和正文字数放在同一把尺子上比较。
 */
export const IMAGE_COST = 1500
/**
 * 视频 / 音频同理按条计固定成本。
 *
 * 按 base64 长度计的话，一段压好的视频就有几百万字符：只要上下文里有一条，每一轮都会触发
 * 「超预算 → 把更早的工具结果截到 3000 字」，转写、时间线快照全被截掉 —— 而截掉这些文字
 * 在一段视频面前根本腾不出地方。视频和音频本来就只留最近一条（KEEP_VIDEO_TAIL），体积另有上限。
 */
export const VIDEO_COST = 8000
export const AUDIO_COST = 4000
/**
 * 视频只保留最近这一条。
 *
 * 比图片更狠是因为量级差两个数量级：一张抽帧的 base64 是几万字符，
 * 一段压好的视频是**几百万**字符（5MB 视频 ≈ 700 万字符）。
 * 留两条就足以顶破任何上下文预算，而且这种爆是在「已经把视频传上去之后」
 * 才由服务端报出来的，白花一次上传。
 */
export const KEEP_VIDEO_TAIL = 1
/**
 * 工具调用的参数计入预算时最多按多少字算。
 *
 * 以前参数根本不计：一次 write_mg_scene 的场景代码有一两万字，六个场景十几万字原样跟着历史走，
 * 预算却以为这几条消息「是空的」。按全长计又会反过来让一份代码挤掉所有前文，所以封个顶。
 */
export const ARGS_COST_CLIP = 4000
/** 老的工具调用参数超过这么长就换成一小段合法 JSON 的占位（场景代码、整份动效文档） */
export const ARGS_STUB_OVER = 6000
/** 最近这几条消息里的工具调用参数原样保留（模型可能正要接着改那份代码） */
export const KEEP_ARGS_TAIL = 6
/** 放不进剩余预算的消息压到多短再试一次（不再整段 break，见 trimHistory） */
export const SQUEEZE_CLIP = 400
/** 工具调用没有对应结果时补的那条结果（停止按钮打断了一批工具调用） */
export const INTERRUPTED_RESULT = '（已中断，未执行）'

/** 一条消息里的图片 / 视频 / 音频按预算口径折算成多少字符。 */
export function mediaCost(item: AgentChatMessage): number {
  return (
    (item.images?.length ?? 0) * IMAGE_COST +
    (item.videos?.length ?? 0) * VIDEO_COST +
    (item.audios?.length ?? 0) * AUDIO_COST
  )
}

/** 工具调用参数的预算口径（每个调用封顶 argsClip 字；传 Infinity 就按全长） */
export function argsCost(item: AgentChatMessage, argsClip = ARGS_COST_CLIP): number {
  let sum = 0
  for (const call of item.toolCalls ?? []) sum += call.name.length + Math.min(call.arguments.length, argsClip)
  return sum
}

/** 一条消息按预算口径算多少字：正文 + 媒体 + 工具调用参数 */
export function messageCost(item: AgentChatMessage, argsClip = ARGS_COST_CLIP): number {
  return (item.content?.length ?? 0) + mediaCost(item) + argsCost(item, argsClip)
}

/**
 * 老工具调用的大参数换成的占位：**必须是合法 JSON**（Claude / Gemini 发请求前会 JSON.parse 参数，
 * 不合法就退成空对象，模型会以为自己当时什么都没传），并且告诉模型原文去哪取回。
 */
export function argsStub(call: AgentToolCall): string {
  const kb = Math.max(1, Math.round(call.arguments.length / 1024))
  const hint = /mg_scene/.test(call.name)
    ? '（场景代码可用 read_mg_scene 取回）'
    : /motion_doc|motion_layer/.test(call.name)
      ? '（文档可用 get_motion_doc 取回）'
      : '（需要原文的话按工具结果重新读取）'
  return JSON.stringify({ _省略: `参数 ${kb}KB 已省略${hint}` })
}

/** 属性值里的引号换掉，免得附件名把 <附件 name="…"> 的结构撑破 */
function attr(value: string): string {
  return value.replace(/"/g, "'").replace(/[\r\n]+/g, ' ')
}

/** 文本附件放不进上下文时留下的一行提示 */
function textStub(text: AgentTextPart): string {
  return `[附件「${text.name}」（${text.chars} 字）的内容已不在上下文里${text.path ? `，需要时用 read_document 重读：${text.path}` : '（是粘贴的文本，需要的话请用户再贴一次）'}]`
}

/**
 * 把文本附件折叠成正文里的 <附件> 块。
 *
 * 发给主进程的消息里只有 content：各家厂商的格式都不用认识文本附件这种东西。
 * 截断过的附件在块尾注明「原文多少字、后面怎么读」，模型才不会把半份稿子当全文。
 */
function foldTexts(item: AgentChatMessage): AgentChatMessage {
  if (!item.texts?.length) return item
  const blocks = item.texts.map((text) => {
    const partial = text.truncated || text.content.length < text.chars
    const tail = partial
      ? `\n…（原文共 ${text.chars} 字，这里只有前 ${text.content.length} 字${text.path ? `；后面的内容用 read_document 读：filePath=${text.path}，offset=${text.content.length}` : ''}）`
      : ''
    return `<附件 name="${attr(text.name)}"${text.path ? ` path="${attr(text.path)}"` : ''}>\n${text.content}${tail}\n</附件>`
  })
  const { texts: _texts, ...rest } = item
  return { ...rest, content: [item.content, ...blocks].filter(Boolean).join('\n\n') }
}

/**
 * 放不进剩余预算的一条消息压成短版：正文留开头、媒体摘掉、大参数换占位。
 * 工具调用的 id / 名字原样留着 —— 它和后面的 tool 结果是一对，拆了请求就不合法。
 */
function squeeze(item: AgentChatMessage): AgentChatMessage {
  const copy: AgentChatMessage = { ...item }
  const notes: string[] = []
  if (copy.images?.length || copy.videos?.length || copy.audios?.length) {
    notes.push('（图片 / 视频已省略）')
    delete copy.images
    delete copy.videos
    delete copy.audios
  }
  if (copy.content.length > SQUEEZE_CLIP) {
    const dropped = copy.content.length - SQUEEZE_CLIP
    copy.content = `${copy.content.slice(0, SQUEEZE_CLIP)}\n…（${copy.role === 'tool' ? '结果' : '这条消息'}太长，放不进上下文，已省略 ${dropped} 字${copy.role === 'tool' ? '；需要的话重新调用工具读取' : ''}）`
  }
  if (copy.toolCalls?.length) {
    copy.toolCalls = copy.toolCalls.map((call) =>
      call.arguments.length > SQUEEZE_CLIP ? { ...call, arguments: argsStub(call) } : call
    )
  }
  if (notes.length) copy.content = [copy.content, ...notes].filter(Boolean).join('\n')
  return copy
}

/**
 * 修工具调用 ↔ 工具结果的配对，保证发出去的请求合法。
 *
 * OpenAI 兼容协议的硬规矩：带 tool_calls 的 assistant 后面必须**紧跟**每个 id 对应的 tool 消息；
 * 反过来，tool 消息必须能找到声明它的那条 assistant。任何一边缺了，整个请求 400，
 * 而报错（tool_call_id not found / tool_calls must be followed by tool messages）完全指不到病因。
 *
 * - 结果缺了（停止按钮打断了一批调用、老存档）→ 补一条「（已中断，未执行）」，模型知道那一步没做；
 * - 结果找不到声明它的调用（裁剪窗口把 assistant 裁掉了、用户删过消息）→ 丢掉；
 * - 没有 toolCallId 的老式结果原样放行（老版本存档，删了反而丢信息）。
 */
export function repairToolPairs(messages: AgentChatMessage[]): {
  messages: AgentChatMessage[]
  orphanResults: number
  interruptedCalls: number
} {
  const out: AgentChatMessage[] = []
  let orphanResults = 0
  let interruptedCalls = 0
  let index = 0
  while (index < messages.length) {
    const item = messages[index] as AgentChatMessage
    index += 1
    if (item.role === 'tool') {
      // 能走到这里说明前面没有认领它的 assistant：孤儿
      if (item.toolCallId) orphanResults += 1
      else out.push(item)
      continue
    }
    out.push(item)
    if (item.role !== 'assistant' || !item.toolCalls?.length) continue
    const pending = new Map(item.toolCalls.map((call) => [call.id, call]))
    while (index < messages.length && messages[index]?.role === 'tool') {
      const result = messages[index] as AgentChatMessage
      index += 1
      if (!result.toolCallId) {
        out.push(result)
      } else if (pending.has(result.toolCallId)) {
        pending.delete(result.toolCallId)
        out.push(result)
      } else {
        // 重复的结果，或者是别的调用的：同样配不上
        orphanResults += 1
      }
    }
    for (const call of pending.values()) {
      out.push({ role: 'tool', name: call.name, toolCallId: call.id, content: INTERRUPTED_RESULT })
      interruptedCalls += 1
    }
  }
  return { messages: out, orphanResults, interruptedCalls }
}

export type TrimStats = {
  /** 保留了几条 */
  kept: number
  /** 因为预算用完整段丢掉了几条（更早的） */
  dropped: number
  /** 放不下、压成短版才留下来的几条 */
  squeezed: number
  /** 老工具调用的大参数换成占位的个数 */
  stubbedArgs: number
  /** 丢掉的孤立工具结果 */
  orphanResults: number
  /** 补上「已中断」结果的工具调用 */
  interruptedCalls: number
}

/**
 * 上下文裁剪：从最新往回取，控制字符预算。
 *
 * 和上一版的区别（都是日志里真实出现过的「裁完像失忆」）：
 * 1. 工具结果按**截断后**的长度计成本。以前按原长计，一条五万字的时间线快照明明只会带三千字，
 *    却按五万算，直接把预算打穿 —— 它之前的所有消息全被丢掉；
 * 2. 工具调用的参数也计成本（封顶 ARGS_COST_CLIP），老调用里超长的参数换成占位；
 * 3. 某条放不进剩余预算时**不再整段 break**：先把它压成短版再试，放得下就接着往前取，
 *    一条超长消息不再连坐它前面所有的小消息；
 * 4. 收尾修一遍工具调用 ↔ 结果的配对（见 repairToolPairs），停止按钮打断的那批调用不会让下一条消息 400。
 */
export function trimHistory(
  history: AgentChatMessage[],
  options: { budget?: number } = {}
): { messages: AgentChatMessage[]; stats: TrimStats } {
  const kept: AgentChatMessage[] = []
  let budget = options.budget ?? HISTORY_BUDGET
  let textBudget = TEXT_BUDGET
  let squeezed = 0
  let stubbedArgs = 0
  let dropped = 0
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const item = history[index]
    if (!item) continue
    const fromTail = history.length - index
    // 先把超出保留窗口的媒体摘掉再算成本：马上就要删掉的图不该再挤掉更早的正文
    let copy: AgentChatMessage = { ...item }
    if (copy.images && fromTail > KEEP_IMAGE_TAIL) delete copy.images
    if (copy.videos && fromTail > KEEP_VIDEO_TAIL) delete copy.videos
    // 音频和视频同档：一段 120 秒的音频 base64 约 130 万字符，留两条就顶破预算
    if (copy.audios && fromTail > KEEP_VIDEO_TAIL) delete copy.audios
    // 文本附件单独记账（见 TEXT_BUDGET）：放得下的原样带着，放不下的换成一行重读提示
    const stubs: string[] = []
    if (copy.texts?.length && kept.length === 0) {
      /**
       * 最新那条（用户刚发的）：每一份都要带上 —— 输入框里显示附上了，就得真的送到。
       * 草稿阶段已经限了总量；万一还是超了，按比例截每一份（块尾注明怎么读后面的），不整份丢。
       */
      const total = copy.texts.reduce((sum, text) => sum + text.content.length, 0)
      if (total > textBudget) {
        const ratio = textBudget / total
        copy.texts = copy.texts.map((text) => {
          const keep = Math.max(500, Math.floor(text.content.length * ratio))
          return keep < text.content.length ? { ...text, content: text.content.slice(0, keep), truncated: true } : text
        })
      }
      textBudget -= copy.texts.reduce((sum, text) => sum + text.content.length, 0)
    } else if (copy.texts?.length) {
      // 更早的消息：放得下的整份带着，放不下的换成一行「按路径重读」的提示
      const fit: AgentTextPart[] = []
      for (const text of copy.texts) {
        const size = text.content.length
        if (size <= textBudget) {
          fit.push(text)
          textBudget -= size
        } else stubs.push(textStub(text))
      }
      if (fit.length) copy.texts = fit
      else delete copy.texts
    }
    // 截断在计成本之前做：成本要按真正会发出去的长度算
    if (copy.role !== 'assistant' && copy.content.length > TOOL_CLIP) {
      copy.content = `${copy.content.slice(0, TOOL_CLIP)}\n…（结果过长，已截断 ${copy.content.length - TOOL_CLIP} 字）`
    }
    // 老工具调用的大参数（场景代码、整份文档）换成占位；最近几条原样留着，模型可能正要接着改
    if (copy.toolCalls?.length && fromTail > KEEP_ARGS_TAIL) {
      let changed = false
      const calls = copy.toolCalls.map((call) => {
        if (call.arguments.length <= ARGS_STUB_OVER) return call
        changed = true
        stubbedArgs += 1
        return { ...call, arguments: argsStub(call) }
      })
      if (changed) copy.toolCalls = calls
    }
    let cost = messageCost(copy)
    if (kept.length > 0 && cost > budget) {
      // 放不下：压成短版再试一次。还放不下才真的到头了（更早的都不要了）
      const small = squeeze(copy)
      const smallCost = messageCost(small)
      if (smallCost > budget) {
        dropped = index + 1
        break
      }
      copy = small
      cost = smallCost
      squeezed += 1
    }
    budget -= cost
    if (stubs.length) copy.content = [copy.content, ...stubs].filter(Boolean).join('\n')
    // 截断只作用在正文上；附件块在截断之后才拼进去，不会被切成三千字
    kept.unshift(foldTexts(copy))
  }
  // 历史不能以 tool 结果开头：那条 tool 对应的 assistant 工具调用已经被裁掉了，
  // OpenAI 会直接报 "tool call id not found"。
  let leading = 0
  while (kept.length > 0 && kept[0]?.role === 'tool') {
    kept.shift()
    leading += 1
  }
  // 更彻底的一道：配对修复。裁剪窗口、用户删消息、停止按钮打断、老版本存档都可能造成配不上，
  // 一条就能让整个会话发不出去，所以在这里兜死。
  const repaired = repairToolPairs(kept)
  return {
    messages: repaired.messages,
    stats: {
      kept: repaired.messages.length,
      dropped,
      squeezed,
      stubbedArgs,
      orphanResults: repaired.orphanResults + leading,
      interruptedCalls: repaired.interruptedCalls
    }
  }
}

/**
 * 这个模型的上下文窗口（token）。先查 API 配置里的模型清单（实扫 + 内置目录合并过的），
 * 再查内置目录；modelId 为空时按「默认对话模型」→ 清单第一个对话模型，和主进程 resolveModel 同一个顺序。
 * 查不到返回 undefined，调用方按厂商给默认值。
 */
export function contextTokensOf(
  settings: ApiSettings | null | undefined,
  providerId: string,
  modelId: string | undefined
): number | undefined {
  const id = providerId as ApiProviderId
  const config = settings?.providers?.[id]
  const requested = modelId?.trim() || config?.fields?.defaultModel?.trim() || ''
  for (const list of [config?.models ?? [], FALLBACK_MODELS[id] ?? []]) {
    const chat = modelsOfKind(list, 'chat')
    const hit = requested ? chat.find((model) => model.id === requested) : chat[0]
    if (hit?.contextTokens) return hit.contextTokens
  }
  return undefined
}

/**
 * 模型窗口没标注时按厂商给的历史预算。这几家当前在售的对话模型窗口都在 128K 以上
 * （MiMo / Gemini / DeepSeek 1M、Claude 200K、MiniMax 1M 级）；其余几家大多是 128K，但也有 32K 的老型号，取中间值。
 * DeepSeek 自 V4 起官方说 1M 上下文是所有官方服务的标配；走到这里多半是配置里还留着
 * deepseek-chat 之类的旧名（发请求时会换成 deepseek-flash，见 deepseekModelAlias）。
 */
const PROVIDER_BUDGET: Partial<Record<ApiProviderId, number>> = {
  mimo: LARGE_HISTORY_BUDGET,
  gemini: LARGE_HISTORY_BUDGET,
  claude: LARGE_HISTORY_BUDGET,
  minimax: LARGE_HISTORY_BUDGET,
  deepseek: LARGE_HISTORY_BUDGET,
  openai: 40000,
  grok: 40000,
  qwen: 40000,
  doubao: 40000,
  kimi: 40000,
  glm: 40000
}

/**
 * 模型清单里没标窗口时按厂商估一个（token）。和上面 PROVIDER_BUDGET 同一份口径：
 * MiMo / Gemini / MiniMax / DeepSeek 是 1M 级，Claude 200K，其余几家当前在售的大多是 128K。
 */
const PROVIDER_WINDOW_GUESS: Partial<Record<ApiProviderId, number>> = {
  mimo: 1_000_000,
  gemini: 1_000_000,
  minimax: 1_000_000,
  deepseek: 1_000_000,
  claude: 200_000
}
const DEFAULT_WINDOW_GUESS = 128_000

/**
 * 这个模型的上下文窗口，查不到时按厂商估算（estimated = true，界面上要注明是估的）。
 * 输入框的上下文额度圈用它当分母。
 */
export function contextWindowOf(
  settings: ApiSettings | null | undefined,
  providerId: string,
  modelId: string | undefined
): { tokens: number; estimated: boolean } {
  const known = contextTokensOf(settings, providerId, modelId)
  if (known) return { tokens: known, estimated: false }
  return { tokens: PROVIDER_WINDOW_GUESS[providerId as ApiProviderId] ?? DEFAULT_WINDOW_GUESS, estimated: true }
}

/** 这一轮的历史预算：知道窗口就按窗口，不知道按厂商，都不知道用老的保守值 */
export function historyBudgetFor(providerId: string, contextTokens?: number): number {
  if (contextTokens && contextTokens >= LARGE_CONTEXT_TOKENS) return LARGE_HISTORY_BUDGET
  if (contextTokens && contextTokens > 0) return HISTORY_BUDGET
  return PROVIDER_BUDGET[providerId as ApiProviderId] ?? HISTORY_BUDGET
}

/**
 * 被内容安全过滤拦下后重试前，把 fromIndex 起的消息里的图 / 视频 / 音频摘掉，正文补一句说明。
 * 返回摘掉了几条消息里的媒体（0 = 本来就没图，是文字触发的）。就地改 messages。
 */
export function stripMediaForRetry(messages: AgentChatMessage[], fromIndex: number): number {
  let stripped = 0
  for (let i = Math.max(0, fromIndex); i < messages.length; i += 1) {
    const item = messages[i]
    if (!item || item.role === 'system') continue
    if (!item.images?.length && !item.videos?.length && !item.audios?.length) continue
    const notes = [
      item.images?.length ? '（图片已省略）' : '',
      item.videos?.length ? '（视频已省略）' : '',
      item.audios?.length ? '（音频已省略）' : ''
    ].filter(Boolean)
    messages[i] = {
      ...item,
      images: undefined,
      videos: undefined,
      audios: undefined,
      content: [item.content, notes.join('')].filter(Boolean).join('\n')
    }
    stripped += 1
  }
  return stripped
}

/**
 * 第二次过滤重试时再退一步：fromIndex 起的长工具结果只留开头（触发过滤的往往是刚读进来的一大段原文）。
 * 返回压了几条。就地改 messages；工具调用 ↔ 结果的配对不动。
 */
export function compactToolResultsForRetry(messages: AgentChatMessage[], fromIndex: number, keep = 600): number {
  let compacted = 0
  for (let i = Math.max(0, fromIndex); i < messages.length; i += 1) {
    const item = messages[i]
    if (!item || item.role !== 'tool' || item.content.length <= keep) continue
    messages[i] = {
      ...item,
      content: `${item.content.slice(0, keep)}\n…（为避开内容安全过滤，这条结果后面 ${item.content.length - keep} 字先不发了；需要的话换个范围重新读）`
    }
    compacted += 1
  }
  return compacted
}
