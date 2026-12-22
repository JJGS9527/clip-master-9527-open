/**
 * 真实素材优先：AI 生成画面（generate_asset）是**最后一步**。
 *
 * 用户的原话：素材要尽量用真实的；真实素材获取不到、或者素材本身被水印等等大面积遮挡、根本没法用，才用 AI 生成。
 * 只写在提示词里不够 —— 技能正文、工具说明里到处写着「缺物件 generate_asset 出透明 PNG」「kind=image 的用 generate_asset 出图」，
 * 模型一缺画面就直接去生成。所以这条规矩落在代码里：AI 对话里调 generate_asset，要拿得出「这张画面搜过真实素材、为什么不能用」：
 *
 * - searchedQuery：这张画面在真实素材里搜过的检索词（search_web_media / find_footage / browse_web_channel 用过的那条）——
 *   程序在这个会话的消息里核对真的搜过（{@link findRealSearch}）；
 * - whyNotReal：为什么真实的不能用（搜不到 / 都不对题 / 被水印大面积挡住 / 别的原因用不了）；
 *   说「搜不到」而那次明明搜到了一堆候选，拦下（让模型说清楚是不对题还是被水印挡住）；
 *   搜索和生成在同一轮一起调的（还没看过结果），只认真的 0 条，说「不对题 / 被水印挡住」拦下；
 * - 例外：用户在对话里亲口要 AI 生成（{@link userAskedForAiImage}，或者 whyNotReal="user_asked" 带上用户原话 userQuote）。
 *
 * 不在 AI 对话里（没有 toolSession）不管 —— 那是程序自己或用户手动在调。纯函数，自检脚本直接测（tmp-audit/reel-style-check.cjs H 段）。
 */
import type { ToolDialogLine, ToolSession } from './toolSession'

/** 算「搜过真实素材」的工具 */
export const REAL_SEARCH_TOOLS: ReadonlySet<string> = new Set(['search_web_media', 'find_footage', 'browse_web_channel'])

export type WhyNotReal = 'not_found' | 'off_topic' | 'watermark' | 'unusable' | 'user_asked'
export const WHY_NOT_REAL: readonly WhyNotReal[] = ['not_found', 'off_topic', 'watermark', 'unusable', 'user_asked']
export const WHY_NOT_REAL_LABEL: Record<WhyNotReal, string> = {
  not_found: '真实素材搜不到',
  off_topic: '搜到的真实素材都不对题',
  watermark: '搜到的真实素材被水印 / 字幕 / 台标大面积挡住',
  unusable: '搜到的真实素材没法用（画质、年代、授权等）',
  user_asked: '用户亲口要 AI 生成'
}

/** 这个会话里的一次真实素材搜索（find_footage 按需求一条一条算） */
export type RealSearch = {
  tool: string
  /** 这次搜用到的检索词（query / queries / needs[].text / needs[].queries…） */
  queries: string[]
  /** 返回了几条候选（读不出来是 null） */
  candidates: number | null
  /**
   * 和正在执行的这次 generate_asset 在同一条助手消息里调的：模型决定生成的时候还没看过它的结果。
   * 这种只能证明「搜不到」（真的 0 条），证明不了「不对题 / 被水印挡住」。
   */
  sameTurn: boolean
}

function textList(value: unknown): string[] {
  if (typeof value === 'string') return value.trim() ? [value.trim()] : []
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim())
}

function parseArgs(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** 和 footageFinder 的 list 一个口径：数组逐条，字符串按逗号 / 顿号 / 分号 / 换行拆 */
function splitList(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,，、;；\n]+/) : []
  return [...new Set(raw.map((item) => String(item ?? '').trim()).filter(Boolean))]
}

/**
 * find_footage 每条需求的检索词。和 footageFinder.parseNeeds 一个口径（字符串也认、没字没词的跳过、最多 12 条）——
 * 结果里的「需求」就按这个顺序编号，第 k 条对第 k 条。
 */
function footageNeedQueries(args: Record<string, unknown>): string[][] {
  const raw = Array.isArray(args.needs) ? args.needs : Array.isArray(args.items) ? args.items : []
  const out: string[][] = []
  for (const entry of raw) {
    const item: Record<string, unknown> =
      typeof entry === 'string' ? { text: entry } : entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {}
    const textValue = item.text ?? item.need ?? item.line ?? item.quote
    const text = typeof textValue === 'string' ? textValue.trim() : ''
    const queries = splitList(item.queries ?? item.query)
    if (!text && !queries.length) continue
    out.push([...new Set([...(text ? [text] : []), ...queries, ...splitList(item.keywords ?? item.strongKeywords)])])
    if (out.length >= 12) break
  }
  return out
}

/** 一次搜索调用用到的检索词（find_footage 是所有需求的合在一起） */
export function searchQueriesOf(tool: string, rawArgs: string): string[] {
  const args = parseArgs(rawArgs)
  if (!args) {
    // 参数被裁成占位、或流式截断：按文本把 "query":"…" 捞出来
    return [...rawArgs.matchAll(/"(?:query|text)"\s*:\s*"([^"]{1,200})"/g)].map((match) => (match[1] ?? '').trim()).filter(Boolean)
  }
  if (tool === 'find_footage') return footageNeedQueries(args).flat()
  return [...textList(args.query), ...textList(args.queries)]
}

/**
 * 这次搜索真的跑了没有、回来几条候选。
 *
 * 被拦下的（Vox2 里没点名要视频就搜视频）、参数错的不算搜过 —— 不然「搜视频被拦 → 0 条 → 说搜不到 → 生成」就绕过去了。
 * 「一条都没搜到」算搜过、0 条（断网时主进程也这么报，后面跟着各个源的失败原因：那时真实素材确实拿不到）。
 * browse_web_channel 只给 query 时列的是**频道**，不是素材，不算。find_footage 的候选按需求数（{@link footageRows}）。
 * 工具自己报错（「工具 X 失败：…」）也不算：宁可让模型再搜一次、或者去问用户，也不留一条「搜崩了就能生成」的路。
 */
function searchOutcome(tool: string, content: string): { ran: boolean; candidates: number | null } {
  const failed = /"ok"\s*:\s*false/.test(content.slice(0, 80))
  if (tool === 'find_footage') return { ran: !failed || /"message"\s*:\s*"\d+ 条画面需求/.test(content.slice(0, 240)), candidates: null }
  if (tool === 'browse_web_channel' && /"频道"\s*:\s*\[/.test(content)) return { ran: false, candidates: null }
  if (failed) return /一条都没搜到/.test(content) ? { ran: true, candidates: 0 } : { ran: false, candidates: null }
  return { ran: true, candidates: content.match(/"编号"\s*:/g)?.length ?? null }
}

/**
 * find_footage 结果里每条需求：有几条候选（「没找到」= 0）、实际用的检索词（模型只写了一句话时是程序联想出来的）。
 * 结果被截断读不出来是 null。
 */
function footageRows(content: string | undefined): Array<{ candidates: number | null; queries: string[] }> | null {
  const parsed = content ? parseArgs(content) : null
  if (!parsed) return null
  const body = parsed.找素材 && typeof parsed.找素材 === 'object' ? (parsed.找素材 as Record<string, unknown>) : parsed
  if (!Array.isArray(body.需求)) return null
  const rows: Array<{ candidates: number | null; queries: string[] }> = []
  body.需求.forEach((row: unknown, position: number) => {
    if (!row || typeof row !== 'object') return
    const item = row as Record<string, unknown>
    const index = typeof item.编号 === 'number' && item.编号 >= 1 ? item.编号 - 1 : position
    rows[index] = {
      candidates: Array.isArray(item.候选) ? item.候选.length : '没找到' in item ? 0 : null,
      queries: textList(item.检索词)
    }
  })
  return rows
}

/** 这个会话里所有真的跑了的真实素材搜索（旧 → 新） */
export function realSearchesOf(session: ToolSession | undefined): RealSearch[] {
  const messages = session?.messages ?? []
  const results = new Map<string, string>()
  for (const message of messages) {
    if (message?.role === 'tool' && message.toolCallId) results.set(message.toolCallId, message.content ?? '')
  }
  // 正在执行的这次 generate_asset 在哪条助手消息里（agentRun 先把整条消息推进历史，再逐个执行里面的调用、逐个推结果）
  let currentTurn = -1
  messages.forEach((message, index) => {
    if (message?.role === 'assistant' && message.toolCalls?.some((call) => call?.name === 'generate_asset')) currentTurn = index
  })
  const out: RealSearch[] = []
  messages.forEach((message, index) => {
    if (message?.role !== 'assistant' || !message.toolCalls?.length) return
    const sameTurn = index === currentTurn
    for (const call of message.toolCalls) {
      if (!call || !REAL_SEARCH_TOOLS.has(call.name)) continue
      const content = results.get(call.id)
      // 同一条消息里排在 generate_asset 后面的还没执行；更早那几轮读不到结果的（历史被裁过）按搜过算、数不出
      if (content === undefined && sameTurn) continue
      const outcome = content === undefined ? { ran: true, candidates: null } : searchOutcome(call.name, content)
      if (!outcome.ran) continue
      const args = call.name === 'find_footage' ? parseArgs(call.arguments ?? '') : null
      const needs = args ? footageNeedQueries(args) : []
      if (needs.length) {
        const rows = footageRows(content)
        needs.forEach((queries, at) => {
          const row = rows?.[at]
          out.push({ tool: call.name, queries: [...new Set([...queries, ...(row?.queries ?? [])])], candidates: row?.candidates ?? null, sameTurn })
        })
        continue
      }
      const queries = searchQueriesOf(call.name, call.arguments ?? '')
      if (queries.length) out.push({ tool: call.name, queries, candidates: outcome.candidates, sameTurn })
    }
  })
  return out
}

const normQuery = (value: string): string =>
  value
    .toLowerCase()
    .replace(/["'“”‘’`「」『』]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** 两条检索词算不算同一次搜：一样，或者一条包含另一条（短的那条太短不算，「sky」顶不了任何检索） */
export function sameQuery(a: string, b: string): boolean {
  const x = normQuery(a)
  const y = normQuery(b)
  if (!x || !y) return false
  if (x === y) return true
  const [shorter, longer] = x.length <= y.length ? [x, y] : [y, x]
  const minLength = /[\u4e00-\u9fff]/.test(shorter) ? 2 : 5
  return shorter.length >= minLength && longer.includes(shorter)
}

export type RealSearchHit = RealSearch & { matched: string }

/** 在这个会话的搜索记录里找 searchedQuery 对应的那几次（新 → 旧） */
export function findRealSearches(session: ToolSession | undefined, searchedQuery: string): RealSearchHit[] {
  const searches = realSearchesOf(session)
  const hits: RealSearchHit[] = []
  for (let index = searches.length - 1; index >= 0; index -= 1) {
    const search = searches[index] as RealSearch
    const matched = search.queries.find((query) => sameQuery(query, searchedQuery))
    if (matched) hits.push({ ...search, matched })
  }
  return hits
}

/** 最近的那一次 */
export function findRealSearch(session: ToolSession | undefined, searchedQuery: string): RealSearchHit | null {
  return findRealSearches(session, searchedQuery)[0] ?? null
}

// ── 用户有没有亲口要 AI 生成 ──────────────────────────────────────────

const STOP_CHARS: ReadonlySet<string> = new Set([...'，。！？；,.!?;\n'])
/** 点名 AI 时的画面名词（「用 AI 生成素材」已经够明确） */
const IMAGE_NOUN = '(?:图|图片|照片|插画|插图|海报|背景|贴纸|图标|logo|头像|素材|画面|物件|壁纸|配图|png)'
/** 没点名 AI 时只认这些（「出个素材」「出几个画面」可能是去找，不一定是生成） */
const PICTURE_NOUN = '(?:图|图片|插画|插图|海报|背景图|贴纸|图标|logo|头像|壁纸|配图|png)'
const CLAUSE = '[^，。！？；,.!?;\\n]'

/** 「要 AI 出一张画面」的说法：都得带一个画面名词（「用 AI 生成字幕 / 配音」不算） */
const AI_ASKS: RegExp[] = [
  // 用 AI 生成 / AI 画 / 让模型出…一张图
  new RegExp(`(?:\\bai\\b|人工智能|模型|\\bqwen\\b|stable\\s*diffusion|\\bsd\\b)\\s*(?:来|帮我|给我)?(?:生成|画|出|做|绘制|作)${CLAUSE}{0,10}?${IMAGE_NOUN}`, 'gi'),
  // 生成一张 / 画一幅 / 出几张…图
  new RegExp(`(?:生成|画|绘制|画出|出)(?:一下)?(?:一张|一幅|一个|几张|两张|三张|一组|张|幅|个|些)${CLAUSE}{0,10}?${PICTURE_NOUN}`, 'gi'),
  // AI 出图 / AI 生图 / AI 绘图
  /\bai\s*(?:出图|生图|绘图|作图|画图)/gi
]

/** 明确不要 AI 生成：后说的算 */
const AI_REFUSALS: RegExp[] = [
  /(?:不要|不用|别用?|不准|禁止|尽量不要?|不想)(?:再)?(?:用)?\s*(?:ai|人工智能|模型)?\s*(?:生成|出图|画|生图)/gi,
  /(?:只|全|都)(?:用|要)(?:真实|实拍|网上|现成)(?:的)?(?:素材|图|图片|照片|画面)?/g,
  /\bai\s*(?:生成|出图)的?(?:就)?(?:不要了?|算了|别用)/gi
]

/**
 * 说法前面是这些（同一小句里）：是条件 / 否定，不是要 —— 「找不到才用 AI 生成」「如果真实素材获取不到…才使用 AI 生成素材」。
 * 「刚才 / 方才」里的「才」、「特别 / 区别 / 别的」里的「别」不算。
 */
const NOT_NOW = /如果|假如|要是|万一|只有|(?<![刚方])才|除非|实在|找不到|搜不到|获取不到|没有的话|不要|不用|(?<![特区类告分识性级个差鉴辨离])别(?![的人处])|禁止|不准|尽量不|没说|没让/

/** 一整句就是一个同意（回答助手「真实素材找不到，要不要用 AI 生成？」） */
const AFFIRM = /^(?:要|好|好的|可以|行|对|是|是的|嗯|嗯嗯|ok|okay|yes|sure|同意|没问题|生成吧|就生成|出吧|画吧|生成|用吧|行吧|好吧)[吧啊呀的哈呢嘛]*$/i
const AI_QUESTION = /\bai\s*(?:生成|出图|画)|generate_asset|生成一张|出一张|用生成的/i
const QUESTION = /[?？]|要不要|是否|需不需要|行不行|可不可以|好不好|吗|还是/

/** 只看用户最近这几句（和 reelSession 的视频规矩一个口径） */
export const AI_ASK_RECENT_TURNS = 8

function clauseBefore(text: string, at: number): string {
  let start = at
  while (start > 0 && !STOP_CHARS.has(text[start - 1] as string)) start -= 1
  return text.slice(start, at)
}

function clauseAfter(text: string, end: number): string {
  let stop = end
  while (stop < text.length && !STOP_CHARS.has(text[stop] as string)) stop += 1
  return text.slice(end, stop)
}

type Stance = { at: number; ask: boolean; quote: string }

function stancesOf(text: string): Stance[] {
  const out: Stance[] = []
  for (const pattern of AI_ASKS) {
    pattern.lastIndex = 0
    for (const match of text.matchAll(pattern)) {
      const at = match.index ?? 0
      const before = clauseBefore(text, at)
      if (NOT_NOW.test(before)) continue
      // 「生成一张图就别了」「AI 画的不要」
      if (/不要|不用|算了|别了|免了/.test(clauseAfter(text, at + match[0].length))) continue
      out.push({ at, ask: true, quote: match[0] })
    }
  }
  for (const pattern of AI_REFUSALS) {
    pattern.lastIndex = 0
    for (const match of text.matchAll(pattern)) out.push({ at: match.index ?? 0, ask: false, quote: match[0] })
  }
  return out.sort((left, right) => left.at - right.at)
}

/** 去掉附件索引行（「[附图1：…]」），剩下的才是用户打的字 */
function typedText(text: string): string {
  return text.replace(/\[附[^\]\n]*\]/g, ' ').trim()
}

/**
 * 用户在对话里有没有**亲口**要 AI 生成画面（最近 {@link AI_ASK_RECENT_TURNS} 句里，后说的算）。
 * 认：「用 AI 生成一张…图」「画一张海报」「AI 出图」；助手刚问过要不要用 AI 生成、用户整句回「可以」「生成吧」。
 * 不认：条件句（「找不到才用 AI 生成」——这正是这条规矩本身）、否定（「别用 AI 生成」）、不是画面的（「生成字幕」「生成配音」）。
 */
export function userAskedForAiImage(dialog: ReadonlyArray<ToolDialogLine>): { allowed: boolean; quote?: string } {
  let allowed = false
  let quote: string | undefined
  let lastAssistant = ''
  const userCount = dialog.filter((line) => line.role === 'user').length
  let userIndex = 0
  for (const line of dialog) {
    if (line.role === 'assistant') {
      if (line.text.trim()) lastAssistant = line.text
      continue
    }
    userIndex += 1
    if (userIndex <= userCount - AI_ASK_RECENT_TURNS) continue
    const text = typedText(line.text ?? '')
    const stances = stancesOf(text)
    if (stances.length) {
      const last = stances[stances.length - 1] as Stance
      allowed = last.ask
      quote = last.ask ? last.quote : undefined
      continue
    }
    const short = text.replace(/[\s。！!～~，,.]+/g, '')
    if (short && AFFIRM.test(short) && !/[不别没]/.test(short)) {
      const tail = lastAssistant.slice(-240)
      if (AI_QUESTION.test(tail) && QUESTION.test(tail)) {
        allowed = true
        quote = `${short}（回答助手问的要不要用 AI 生成）`
      }
    }
  }
  return { allowed, ...(quote ? { quote } : {}) }
}

/**
 * 模型给的 userQuote 是不是用户最近亲口说的、而且是在要 AI 生成：
 * 原样出现在最近几句用户的话里，带「AI / 生成 / 画 / 出图」，同一小句里没有条件和否定。
 * 比 {@link userAskedForAiImage} 宽（不要求画面名词），给分类器认不出的说法留一条路 —— 但话必须是用户的。
 */
export function quotedAiAsk(dialog: ReadonlyArray<ToolDialogLine>, quote: string): boolean {
  const wanted = quote.replace(/\s+/g, '').trim()
  if (wanted.length < 2 || !/ai|人工智能|生成|画|出图|生图|绘/i.test(wanted)) return false
  const users = dialog.filter((line) => line.role === 'user').slice(-AI_ASK_RECENT_TURNS)
  for (const line of users) {
    const text = typedText(line.text ?? '').replace(/\s+/g, '')
    const at = text.indexOf(wanted)
    if (at < 0) continue
    if (NOT_NOW.test(clauseBefore(text, at)) || NOT_NOW.test(wanted)) continue
    return true
  }
  return false
}

// ── generate_asset 的门控 ────────────────────────────────────────────

export type RealFirstVerdict =
  | { ok: true; basis: string; why?: WhyNotReal }
  | { ok: false; message: string; 怎么办: string; 这个会话搜过?: string[] }

const HOW_TO =
  '先找真实素材：素材库 list_assets / inspect_assets 看有没有现成的 → 联网 search_web_media({ query, kind:"image" 或 "video" })（几处一起用 find_footage）。' +
  '物件 / 贴纸也先搜真实照片：检索词加 png / transparent / 白底找现成的透明图（透明 PNG 入库会自动认成透明叠加层），或挑主体干净的照片。' +
  '看过搜索结果、换过英文关键词和 sources 还是不行（0 条、全不对题、画面被水印 / 字幕 / 台标大面积挡住）才调 generate_asset，' +
  '带上 searchedQuery（那次搜的检索词，原样抄）和 whyNotReal（not_found / off_topic / watermark / unusable），whyNote 写一句为什么。' +
  '用户亲口要 AI 生成的：whyNotReal 传 "user_asked"，userQuote 原样抄用户那句话。'

function refuse(message: string, session: ToolSession | undefined): RealFirstVerdict {
  const searched = realSearchesOf(session)
    .slice(-6)
    .map((search) => `${search.tool}：${search.queries.slice(0, 3).join(' / ')}${search.candidates === 0 ? '（0 条）' : search.candidates ? `（${search.candidates} 条）` : ''}`)
  return { ok: false, message, 怎么办: HOW_TO, ...(searched.length ? { 这个会话搜过: searched } : {}) }
}

export function normalizeWhy(value: unknown): WhyNotReal | undefined {
  const raw = typeof value === 'string' ? value.trim().toLowerCase().replace(/[\s-]+/g, '_') : ''
  return (WHY_NOT_REAL as readonly string[]).includes(raw) ? (raw as WhyNotReal) : undefined
}

/**
 * generate_asset 在 AI 对话里能不能出图。放行时 basis 写「为什么用 AI 生成」（进返回值，用户在对话里看得到）。
 */
export function realFirstCheck(
  session: ToolSession | undefined,
  args: { searchedQuery?: unknown; whyNotReal?: unknown; whyNote?: unknown; userQuote?: unknown }
): RealFirstVerdict {
  if (!session) return { ok: true, basis: '不在 AI 对话里（程序 / 用户手动调用）' }
  const dialog = session.dialog ?? []
  const asked = userAskedForAiImage(dialog)
  if (asked.allowed) return { ok: true, basis: `用户亲口要 AI 生成：「${asked.quote ?? ''}」`, why: 'user_asked' }
  const why = normalizeWhy(args.whyNotReal)
  const note = typeof args.whyNote === 'string' ? args.whyNote.trim().slice(0, 120) : ''
  if (why === 'user_asked') {
    const quote = typeof args.userQuote === 'string' ? args.userQuote.trim() : ''
    if (quote && quotedAiAsk(dialog, quote)) return { ok: true, basis: `用户亲口要 AI 生成：「${quote}」`, why }
    return refuse(
      quote
        ? `userQuote「${quote.slice(0, 40)}」不是用户最近亲口说的要 AI 生成的话（要原样抄用户的话；条件句「找不到才生成」不算）`
        : 'whyNotReal="user_asked" 要带 userQuote（原样抄用户要 AI 生成的那句话）',
      session
    )
  }
  const searchedQuery = typeof args.searchedQuery === 'string' ? args.searchedQuery.trim() : ''
  if (!searchedQuery) return refuse('真实素材优先：这张画面还没说搜过什么真实素材（缺 searchedQuery）', session)
  const hits = findRealSearches(session, searchedQuery)
  const latest = hits[0]
  if (!latest) return refuse(`真实素材优先：这个会话里没搜过「${searchedQuery.slice(0, 40)}」（searchedQuery 要原样抄那次搜索用的检索词）`, session)
  if (!why) return refuse(`搜过「${latest.matched}」，但没说真实素材为什么不能用（whyNotReal：not_found / off_topic / watermark / unusable）`, session)
  // 同一个词可能搜过好几次：有一次站得住就放行；都站不住，按最近那次说原因
  const good = hits.find((hit) => !hitProblem(hit, why))
  if (!good) return refuse(hitProblem(latest, why) as string, session)
  const found = good.candidates === 0 ? '，0 条' : good.candidates ? `，${good.candidates} 条都不能用` : ''
  return { ok: true, basis: `${WHY_NOT_REAL_LABEL[why]}（${good.tool} 搜过「${good.matched}」${found}）${note ? `：${note}` : ''}`, why }
}

/** 这次搜索撑不撑得住 whyNotReal 的说法；撑得住返回 null */
function hitProblem(hit: RealSearchHit, why: Exclude<WhyNotReal, 'user_asked'>): string | null {
  if (why === 'not_found') {
    if (hit.candidates === 0) return null
    if (hit.candidates && hit.candidates > 0) {
      return (
        `那次搜「${hit.matched}」返回了 ${hit.candidates} 条候选，不是「搜不到」：` +
        '看过联系表确实都不对题就写 off_topic、被水印 / 字幕大面积挡住就写 watermark，并在 whyNote 里写一句'
      )
    }
  }
  if (hit.sameTurn) {
    return (
      `搜「${hit.matched}」和这次 generate_asset 是同一轮一起调的：还没看过那次的结果，说不了「${WHY_NOT_REAL_LABEL[why]}」。` +
      '先看搜索结果（联系表），确实不能用再单独调 generate_asset'
    )
  }
  return null
}
