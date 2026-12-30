/**
 * 对话主循环的「自救」策略：什么时候重发、什么时候顶回去、什么时候延长轮数、什么时候停下。
 *
 * 全是纯函数 / 纯状态，不碰 store、不碰 window，tmp-audit/agent-loop.cjs 直接打包进 Node 里验。
 *
 * 起因是一次真实的长任务（MiMo 做六个场景的 MG 片）里用户说「AI 老是自己停」，日志里停的原因有五种，
 * 没有一种是模型真的做完了：
 * 1. 回复被服务商的内容安全过滤拦下（finishReason=content_filter），60 字的套话被当成最终回复；
 * 2. 24 轮上限在任务中途用完；
 * 3. 输出撞到单条回复上限，半截工具参数被当成正常调用执行，报「不是合法 JSON」后模型原样重写一遍；
 * 4. 网关卡住 / 断流 / 限流，一次失败就整轮结束；
 * 5. 后面十几轮都没开思考，看图挑毛病、写四千 token 的场景代码全是「直接出手」。
 */
import type { AgentToolCall } from '../../../shared/agentChat'
import { isTransientErrorText } from '../../../shared/agentStream'

/** 场景没写 maxRounds 时一条用户消息最多跑几轮 */
export const DEFAULT_MAX_ROUNDS = 24
/** 轮数用完但还在推进时，每次延长多少轮 */
export const ROUND_EXTENSION = 30
/** 延长的硬上限：再多就该停下来让用户看一眼方向了 */
export const HARD_ROUND_CAP = 150
/** 「还在推进」看最近几轮 */
export const PROGRESS_WINDOW = 8
/** 同名同参的调用连着出现几次算原地打转 */
export const STALL_REPEAT = 3
/** 连续失败几次就停下来（且这串失败要跨至少两轮，见 LoopTracker.shouldHalt） */
export const MAX_CONSECUTIVE_FAILURES = 6
/** 被内容安全过滤拦下后连续自动重试几次 */
export const FILTER_RETRY_MAX = 2
/** 一轮用户消息里过滤重试的总次数上限（防止「过滤 → 好了 → 又过滤」来回拉锯） */
export const FILTER_RETRY_TOTAL = 4
/** 纯文字回复撞到输出上限时自动「接着写」几次 */
export const LENGTH_CONTINUE_MAX = 2
/** 临时失败的退避（毫秒）：第 1、2、3 次重试前各等多久 */
export const RETRY_BACKOFF_MS = [2000, 5000, 12000] as const
/** auto 思考模式下，连着这么多轮没想过就开一次（定期复盘） */
export const THINK_CHECKPOINT_ROUNDS = 6

/**
 * 只读、不改工程的工具（名字前缀）。「还在推进」只算成功的**非只读**调用：
 * 反复读时间线、反复看预览不叫推进。和 AgentPanel 判「上一轮有没有动过时间线」是同一份口径。
 */
export const READ_ONLY_TOOL =
  /^(read_|get_|list_|search_|describe_|load_skill|check_|inspect_|capture_preview|extract_clip_frames|preview_|mg_reference|motion_reference|anchor_quote|plan_|update_plan|creator_profile|web_search|web_media_setup|learn_|research_topic|research_brief|verify_facts|find_reference_videos|browse_web_channel|analyze_color_split)/

/**
 * 读完这些之后下一轮要想一想：技能 / 参考手册 / 场景代码 / 文档 / 转写 / 审片意见读进来了，
 * 接下来是「据此定方案」，不是照着计划机械执行。
 */
const THINK_AFTER_TOOL =
  /^(load_skill|search_skills|mg_reference|motion_reference|read_mg_scene|read_document|get_transcript|describe_capabilities|get_motion_doc|web_search|search_web_media|script_signals|review_video|independent_review|research_topic|research_brief|read_article|read_video|find_reference_videos|check_originality|verify_facts|check_cut_rhythm|analyze_color_split|list_external_assets)$/

// ─── 结束原因 ───

/** 这些调用的参数不是合法 JSON：输出撞到上限时，最后一个调用通常只写了一半 */
export function truncatedCalls(calls: AgentToolCall[]): AgentToolCall[] {
  return calls.filter((call) => {
    try {
      JSON.parse(call.arguments || '{}')
      return false
    } catch {
      return true
    }
  })
}

/** 截断的参数换成的占位（合法 JSON，历史里不再背着半截代码） */
export function truncatedArgsStub(call: AgentToolCall): string {
  return JSON.stringify({ _截断: `参数写到第 ${call.arguments.length} 字被截断，没有执行` })
}

/** 截断的调用补的工具结果 */
export function truncatedResult(call: AgentToolCall): string {
  return JSON.stringify({
    ok: false,
    message: `参数被截断了（写到第 ${call.arguments.length} 字时这条回复超过了单条回复的输出上限），${call.name} 没有执行`
  })
}

export const FILTER_NUDGE =
  '上一条回复被服务商的内容安全过滤拦下了（不是你的错）。继续完成用户这次的要求（接着刚才那一步做，不扩大范围）；' +
  '涉及历史、地图、政治的内容用中性、客观的说法，不要复述敏感词。'

export const FILTER_HALT =
  '回复被内容安全过滤拦截，已自动重试 2 次（去掉了图片、提醒它换中性客观的说法）仍然不行。可以点「继续」再试，或换个说法。'

export function lengthArgsNudge(calls: AgentToolCall[]): string {
  const names = [...new Set(calls.map((call) => call.name))].join('、')
  return (
    `你上一条回复超出了单条回复的输出上限，${names} 的参数被截断了，没有执行。` +
    '把大段内容拆小再继续：场景代码拆进 files（每个文件单独写）、一次只写一个场景或其中一部分，' +
    '单次调用的参数控制在一万字以内；已经写好的部分不用重写。'
  )
}

export const LENGTH_CONTINUE_NUDGE = '继续（接着上一句写完，不要重复已经写过的内容）'

export const THINK_OVERFLOW_NUDGE =
  '上一条回复的思考过程太长，把单条回复的输出上限用完了，正文一个字都没来得及写。' +
  '不要再从头推演：直接调用下一个工具，或者先把结论写出来。'

// ─── 思考时长上限 ───

/**
 * 「自动」档下一轮深度思考最多想多久（毫秒）。超过就截停这条流，带着它想到的末尾一段、关掉思考重发这一轮。
 *
 * 为什么要有：MiMo 的思考只有开 / 关两档，没有预算参数。2026-10-12 一支 4 分钟历史片的日志：
 * 111 次请求合计 102 分钟，其中 84% 的输出 token 是思考；最长的一轮想了 2.8 万 token、9 分多钟，
 * 正文只有三百来字。
 *
 * 为什么从 90 秒改成 5 分钟、而且只管「自动」档（2026-10-21）：原来按原因分五档（第一轮 150 秒、
 * 读完资料 120 秒、复盘 60 秒、其余 90 秒，「每一步都思考」180 秒），截得太狠 —— 定方案、写场景代码这种
 * 正经要想的轮次也被拦腰截断，截停后关掉思考重发，前面想的大半作废，钱照样花了。现在：
 * - 用户点名「每轮思考」或 low / high / max（见 shared/thinking.ts）时**一律不截**：DeepSeek 的强度档位
 *   本身就是预算，MiMo 想多久是用户自己选的；单条回复的输出上限兜底（见 main/llmChat.ts 的 openaiOutputLimit）；
 * - 「自动」档只防跑飞：绝大多数轮次本来就在 90 秒内想完，5 分钟只截那种九分钟、两三万 token 的异常长考。
 */
export const THINK_AUTO_CAP_MS = 300_000

/** 这一次最多想多久（毫秒，0 = 不截停）。mode 是 thinkingModeOf 换算过的节奏，不是用户选的档位本身 */
export function thinkBudgetMs(mode: 'auto' | 'always' | 'off'): number {
  return mode === 'auto' ? THINK_AUTO_CAP_MS : 0
}

/** 截停时长的说法：整分钟说「5 分钟」，否则说「90 秒」 */
export function thinkBudgetLabel(ms: number): string {
  const seconds = Math.round(ms / 1000)
  return seconds >= 60 && seconds % 60 === 0 ? `${seconds / 60} 分钟` : `${seconds} 秒`
}

/** 截停后重发时垫在末尾的那句话：把思考末尾一段带上，让不开思考的这一次接着它的思路直接动手 */
export function thinkBudgetNudge(thinking: string, seconds: number): string {
  const text = thinking.replace(/\s+\n/g, '\n').trim()
  const tail = text.length > 2400 ? `…${text.slice(-2400)}` : text
  return (
    `（系统提示）上一次深度思考超过 ${thinkBudgetLabel(seconds * 1000)}被截停了。下面是你已经想到的最后一段，接着它的思路**直接动手**：` +
    '给出工具调用（或结论），不要从头再推演；拿不准的地方先做一小步、看结果再定。' +
    (tail ? `\n——思考末尾——\n${tail}` : '')
  )
}

export function stallNudge(tool: string): string {
  return `你连续三次用同样的参数调用 ${tool}，结果不会变；换个办法，或者停下来说明卡在哪。`
}

// ─── 临时失败重试 ───

/** 第 attempt 次重试（从 0 数）前等多久；次数用完返回 null */
export function retryDelayMs(attempt: number): number | null {
  return attempt >= 0 && attempt < RETRY_BACKOFF_MS.length ? RETRY_BACKOFF_MS[attempt] ?? null : null
}

/** 这次请求失败值得原样重发吗（超时、断流、限流、5xx、空响应） */
export function isTransientResult(result: {
  ok: boolean
  aborted?: boolean
  retryable?: boolean
  message?: string
  status?: number
}): boolean {
  if (result.ok || result.aborted) return false
  if (result.retryable !== undefined) return result.retryable
  // 有状态码的听状态码的（主进程已经按状态码判过）；没有的（老主进程 / 网络层异常）再看错误文字
  return result.status === undefined && isTransientErrorText(result.message)
}

/** 等一会儿；中途点了停止就提前返回 false */
export function sleep(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false)
      return
    }
    const onAbort = (): void => {
      clearTimeout(timer)
      resolve(false)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve(true)
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** 点了停止之后，再给正在跑的工具多久自己收尾（看停止信号的工具这点时间够它退出来） */
export const TOOL_STOP_GRACE_MS = 1500

/**
 * 等一个工具跑完；点了停止之后最多再等 graceMs，还没回来就不等了，返回 null（调用方补一条「已停止」的结果）。
 *
 * 大多数工具不看停止信号（它们在等主进程里的下载 / 渲染 / 合成），以前停止按钮只能干等工具自己跑完：
 * 2026-10-13 一条下载卡死，停止点了十几下都没反应，最后只能关软件。
 * 没等完的工具在后台可能还会跑完、改动工程（撤销照样能退回去）；fetch_web_media 这类自己看信号的会直接退出、不落轨。
 */
export function untilAborted<T>(run: Promise<T>, signal?: AbortSignal, graceMs = TOOL_STOP_GRACE_MS): Promise<T | null> {
  if (!signal) return run
  return new Promise<T | null>((resolve, reject) => {
    let grace: ReturnType<typeof setTimeout> | undefined
    const onAbort = (): void => {
      grace = setTimeout(() => resolve(null), graceMs)
    }
    const cleanup = (): void => {
      if (grace) clearTimeout(grace)
      signal.removeEventListener('abort', onAbort)
    }
    if (signal.aborted) onAbort()
    else signal.addEventListener('abort', onAbort, { once: true })
    run.then(
      (value) => {
        cleanup()
        resolve(value)
      },
      (error: unknown) => {
        cleanup()
        reject(error)
      }
    )
  })
}

// ─── 原地打转 / 推进 / 轮数 ───

/** 键按字母排序后序列化：模型两次调用时参数顺序不同也认得出是同一个调用 */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable(record[key])}`)
      .join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/** 同名同参的判定键 */
export function callKey(name: string, args: string): string {
  try {
    return `${name}:${stable(JSON.parse(args || '{}'))}`
  } catch {
    return `${name}:${args.trim()}`
  }
}

export type CallRecord = { round: number; name: string; key: string; ok: boolean; message: string }

/** 记下这一轮用户消息里的每一次工具调用，回答「在推进吗 / 在打转吗 / 该停吗」。 */
export class LoopTracker {
  readonly calls: CallRecord[] = []
  /** 已经提醒过的打转（同一串只提醒一次） */
  private nudgedStreak = -1

  record(round: number, name: string, args: string, ok: boolean, message = ''): void {
    this.calls.push({ round, name, key: callKey(name, args), ok, message })
  }

  /** 末尾连着失败了几次，以及这串失败跨了几轮 */
  failureStreak(): { count: number; rounds: number; last?: CallRecord } {
    let count = 0
    const rounds = new Set<number>()
    for (let i = this.calls.length - 1; i >= 0; i -= 1) {
      const call = this.calls[i] as CallRecord
      if (call.ok) break
      count += 1
      rounds.add(call.round)
    }
    return { count, rounds: rounds.size, last: this.calls[this.calls.length - 1] }
  }

  /** 末尾同一个调用（同名同参）连着出现了几次；streakStart 是这串从第几个调用开始的 */
  sameCallStreak(): { name: string; count: number; streakStart: number } {
    const last = this.calls[this.calls.length - 1]
    if (!last) return { name: '', count: 0, streakStart: -1 }
    let count = 0
    let index = this.calls.length - 1
    while (index >= 0 && this.calls[index]?.key === last.key) {
      count += 1
      index -= 1
    }
    return { name: last.name, count, streakStart: index + 1 }
  }

  /** 该提醒它原地打转了吗：返回工具名；同一串只提醒一次，换了调用再犯会再提醒 */
  takeStallNudge(): string | null {
    const streak = this.sameCallStreak()
    if (streak.count < STALL_REPEAT || streak.streakStart === this.nudgedStreak) return null
    this.nudgedStreak = streak.streakStart
    return streak.name
  }

  /** 最近 window 轮（round 之前）里成功的「会改东西」的调用次数 */
  progress(round: number, window = PROGRESS_WINDOW): number {
    return this.calls.filter((call) => call.round >= round - window && call.ok && !READ_ONLY_TOOL.test(call.name)).length
  }

  /** 在打转：同样的调用连着三次，或者末尾连着失败三次 */
  stalled(): boolean {
    return this.sameCallStreak().count >= STALL_REPEAT || this.failureStreak().count >= STALL_REPEAT
  }

  /**
   * 该停下来了：连续 MAX_CONSECUTIVE_FAILURES 次失败，而且跨了至少两轮。
   * 只在一轮里并发调了六个同样写错参数的工具不算 —— 模型看到六条报错，下一轮多半就改对了。
   */
  shouldHalt(): boolean {
    const streak = this.failureStreak()
    return streak.count >= MAX_CONSECUTIVE_FAILURES && streak.rounds >= 2
  }
}

/**
 * 轮数到上限了，要不要自动延长：最近 PROGRESS_WINDOW 轮里有成功的改动、没在打转、还没到硬上限，
 * 就再给 ROUND_EXTENSION 轮。返回新上限；不延长返回 null。
 */
export function extendRoundLimit(limit: number, round: number, tracker: LoopTracker): number | null {
  if (limit >= HARD_ROUND_CAP) return null
  if (tracker.stalled()) return null
  if (tracker.progress(round) < 1) return null
  return Math.min(limit + ROUND_EXTENSION, HARD_ROUND_CAP)
}

// ─── 深度思考（auto 模式） ───

/** 上一轮发生了什么（决定这一轮开不开思考） */
export type RoundDigest = {
  tools: string[]
  /** 有工具失败 */
  failed: boolean
  /** 工具回了图 / 视频（下一轮要看图挑毛病） */
  images: boolean
}

export type ThinkDecision = { think: boolean; reason: string }

/**
 * 这一轮开不开深度思考。
 *
 * auto 以前只在「第一轮 / 工具失败后 / 被顶回去核对画面」开，日志里后面十几轮全关：
 * 看渲染图挑毛病、读完参考手册写四千 token 的场景代码都是不想就写。现在多开这几种：
 * 看图之后、读完技能 / 参考 / 文档之后、连着 THINK_CHECKPOINT_ROUNDS 轮没想过（定期复盘）；
 * 上一轮只是 update_plan 这种小事就不开。
 */
export function decideThinking(input: {
  mode: 'auto' | 'always' | 'off'
  /** 从 0 数 */
  round: number
  last?: RoundDigest
  /** 循环刚补了一句要它重新想的提示（核对画面、原地打转、参数被截断） */
  nudged?: boolean
  /** 上一轮的思考把输出上限吃光了：这一轮别再想 */
  suppress?: boolean
  /** 距离上一次开思考过了几轮（这一轮算在内） */
  roundsSinceThink: number
}): ThinkDecision {
  if (input.mode === 'always') return { think: true, reason: '设置为每一步都思考' }
  if (input.mode === 'off') return { think: false, reason: '设置为不思考' }
  if (input.round === 0) return { think: true, reason: '定计划' }
  if (input.suppress) return { think: false, reason: '上一轮思考太长，先动手' }
  if (input.nudged) return { think: true, reason: '被顶回去重新想' }
  const last = input.last
  if (last?.failed) return { think: true, reason: '排错' }
  /**
   * find_footage 已经替它挑好了每条需求用哪一段、给了现成的 fetchItems，联系表只是让它扫一眼换掉不对题的：
   * 不用为这个专门想一轮（罗斯福第二次运行里每次搜索后各想一轮，光思考就 42 分钟）。没过定期复盘那一关照常想。
   */
  const footageOnly = Boolean(last?.tools.length) && Boolean(last?.tools.every((name) => name === 'find_footage'))
  if (last?.images && !footageOnly) return { think: true, reason: '看图核对' }
  if (last?.tools.some((name) => THINK_AFTER_TOOL.test(name))) return { think: true, reason: '读完资料定方案' }
  if (last?.tools.length && last.tools.every((name) => name === 'update_plan')) {
    return { think: false, reason: '上一轮只更新了计划' }
  }
  if (input.roundsSinceThink >= THINK_CHECKPOINT_ROUNDS) return { think: true, reason: '定期复盘' }
  return { think: false, reason: '照计划执行' }
}

// ─── 界面收尾 ───

/**
 * 这一轮（最后一条用户消息之后）有没有给用户看的正文回复（不带工具调用的 assistant 正文）。
 *
 * 以前 store 扫的是**整个会话**：前面随便哪一轮说过话就算「有」，于是这一轮一个字没说就结束时
 * 兜底回复永远补不上，界面上什么都没有 —— 用户看到的就是「AI 自己停了」。
 */
export function turnHasReply(
  messages: ReadonlyArray<{ role: string; content: string; toolCalls?: ReadonlyArray<unknown> }>
): boolean {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const item = messages[index]
    if (!item) continue
    if (item.role === 'user') return false
    if (item.role === 'assistant' && item.content.trim() && !item.toolCalls?.length) return true
  }
  return false
}

/** 收尾时要不要补一条兜底回复：只在正常结束、且这一轮没有任何正文时补（停止 / 报错 / 暂停都有自己的旁注） */
export function needsFallbackReply(
  result: { ok: boolean; aborted?: boolean; exhausted?: boolean; halted?: string; content: string },
  messages: ReadonlyArray<{ role: string; content: string; toolCalls?: ReadonlyArray<unknown> }>
): boolean {
  if (!result.ok || result.aborted || result.exhausted || result.halted) return false
  return Boolean(result.content.trim()) && !turnHasReply(messages)
}

/** 「继续」卡片的文案：老卡片存的是轮数（纯数字），新卡片直接存要显示的话 */
export function continueCardText(content: string): string {
  return /^\d+$/.test(content.trim()) ? `已连续执行 ${content.trim()} 轮工具，先停一下确认方向。` : content
}
