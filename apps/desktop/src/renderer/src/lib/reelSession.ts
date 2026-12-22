/**
 * Vox2 图文片的素材规矩。第五版改了：**图片、视频都能用**（见 {@link reelMediaPolicy}），找素材默认先找图片；
 * Vox2 第五版起视频素材默认放行；这个文件仍保留「在不在做 Vox2」和用户提到视频的识别，供搜索默认值、日志和旧会话兼容。
 *
 * 参考片里底和物件绝大多数是静图（真材质照片、抠好的透明 PNG），只有少数镜头是视频。
 * 可是通用的找素材工具（search_web_media / find_footage）默认找视频，系统提示词也一直在说「能用视频就用视频」——
 * 只靠技能正文叮嘱，模型一不留神就把一堆 B-roll 视频塞进图文片，成片变成「去色混剪」。
 *
 * 所以这条规矩落在代码里，分两半：
 * - {@link isReelSession}：这个会话是不是在做 Vox2（侧栏选了 koubo-reel-style，或最近一次 load_skill / 调的就是 Vox2 那几个工具）；
 * - {@link userAskedForVideo}：用户**亲口**说过要视频素材没有（一键任务的预置请求不算，见 agentStore 的 origin）。
 * 工具按 {@link reelMediaPolicy} 改默认值（不传 kind 先找图片，显式 kind:"video" 也放行）。
 *
 * 历史上这里曾拦掉没被点名的视频；第五版按用户要求放开了，{@link userAskedForVideo} 留着给日志和兼容旧会话。
 */
import { toolSession, type ToolDialogLine, type ToolSession } from './toolSession'

export const REEL_SKILL_SLUG = 'koubo-reel-style'

/** 这几个工具只有做 Vox2 图文片时才会调：调过就说明这一段在做 Vox2 */
export const REEL_MODE_TOOLS: ReadonlySet<string> = new Set([
  'reel_scene_reference',
  'make_reel_scene',
  'reel_style_reference',
  'plan_reel_style',
  'apply_reel_style'
])

function skillNameOf(rawArgs: string): string {
  try {
    const parsed = JSON.parse(rawArgs) as { name?: unknown }
    if (typeof parsed.name === 'string') return parsed.name.trim()
  } catch {
    // 参数不是完整 JSON（流式截断）：按文本认
  }
  return /"name"\s*:\s*"([^"]+)"/.exec(rawArgs)?.[1]?.trim() ?? ''
}

/**
 * 换了一种**做法**的主流程技能：加载了它们，说明这个会话不再在做 Vox2 图文片了。
 *
 * 只列这些，不是「除了 Vox2 都算」：做图文片中途加载字幕、包装、配乐、出素材、封面这类辅助技能是常事，
 * 那时候还在做 Vox2，不该把规矩撤掉。
 */
export const REEL_EXIT_SKILLS: ReadonlySet<string> = new Set([
  'koubo-visual-edit',
  'koubo-mg-video',
  'koubo-fullauto',
  'koubo-multi-timeline',
  'koubo-restructure',
  'koubo-wanggan',
  'finance-doc',
  'history-doc'
])

/**
 * 这个会话现在是不是在做 Vox2 图文片。
 *
 * 从最近往回看助手的工具调用，**最近的那个流程信号**说了算：
 * - 调过 Vox2 那几个工具、或 load_skill 了 koubo-reel-style → 是；
 * - load_skill 了换做法的主流程技能（{@link REEL_EXIT_SKILLS}）→ 不是；辅助技能跳过，接着往前看。
 * 一个信号都没有（一键任务刚开、模型还没 load_skill）才看侧栏选中的技能 ——
 * 侧栏的选择是全局的、换会话也不清，不能让它盖过这个会话自己的记录。
 */
export function isReelSession(session: ToolSession | undefined): boolean {
  if (!session) return false
  const messages = session.messages ?? []
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (!message || message.role !== 'assistant' || !message.toolCalls?.length) continue
    for (let k = message.toolCalls.length - 1; k >= 0; k -= 1) {
      const call = message.toolCalls[k]
      if (!call) continue
      if (REEL_MODE_TOOLS.has(call.name)) return true
      if (call.name !== 'load_skill') continue
      const skill = skillNameOf(call.arguments)
      if (skill === REEL_SKILL_SLUG) return true
      if (REEL_EXIT_SKILLS.has(skill)) return false
    }
  }
  return session.skillSlug === REEL_SKILL_SLUG
}

// ── 用户有没有点名要视频 ─────────────────────────────────────────────

/** 一句话里断句的字符：中间隔着这些的不算一个说法（拼进正则字符类用，所以换行写成 \\n） */
const STOP = '，。！？；,.!?;\\n'
/** 同一套断句字符，逐字比对用（这里的换行是真换行） */
const STOP_CHARS: ReadonlySet<string> = new Set([...'，。！？；,.!?;\n'])

/**
 * 「要视频**素材**」的说法（每条都要带 g：同一句里可能说了好几处）。
 *
 * 在剪辑软件里「视频」多半说的是**成片**（「放到视频开头」「视频背景音乐小一点」「我要发视频号」），
 * 所以只认明确在说素材的：带素材 / 片段 / 镜头 / 当底这类词的，或者「动词 + 视频」后面不接成片那一套词的（见 OUTPUT_AFTER）。
 */
const VIDEO_ASKS: RegExp[] = [
  // 视频素材 / 视频片段 / 视频镜头 / 视频空镜 / 视频当底（「视频素材库」说的是库，不算）
  /视频(?:素材(?!库)|片段|镜头|空镜|b-?roll|当底|做底|作底)/gi,
  // 实拍素材 / 实拍片段 / 动态素材 / 实拍视频…
  /(?:实拍|动态)(?:素材(?!库)|片段|镜头|视频|影像)/g,
  // 用视频 / 要视频 / 放几段视频 / 加点视频 / 拿我的视频 / 用我素材库里的视频 / 换成视频 / 要动态的
  // 动词和「视频」之间最多隔 8 个字（括号里那段）；隔着「做成 / 剪个 / 一个…」、后面跟着「开头 / 号 / 标题…」的说的是成片
  new RegExp(`(?:用|要|拿|放|配|加|插|换成|换|选)([^${STOP}]{0,8}?)(?:实拍|视频|录像|影像|动态的)`, 'g'),
  // 「底 / 背景 / 素材 / 镜头」用（换成 / 改成）视频
  new RegExp(`(?:素材|底|背景图?|镜头|b-?roll|空镜)[^${STOP}]{0,6}?(?:用|要|换成|换|改成|改用)[^${STOP}]{0,4}?(?:视频|实拍|动态的?|录像|影像)`, 'gi'),
  // 视频也行 / 视频都可以 / 可以用视频 / 图片视频都行
  /视频(?:也|都)(?:行|可以|没问题|ok)/gi,
  /(?:可以|能|也可以)用(?:视频|实拍|动态)/g,
  /(?:图片|照片)(?:和|或|跟|、|\/)?(?:视频|实拍)(?:都|也)?(?:行|可以|用)/g,
  /\b(?:video (?:footage|clips?|materials?|b-?roll)|stock footage|b-?roll|use (?:the |some |real )?videos?|footage)\b/gi
]

/** 明确说不要视频 / 只要图片（后说的算：先说可以用视频、后来又说只用图片，就按只用图片） */
const VIDEO_REFUSALS: RegExp[] = [
  /(?:不要|不用|别用|不需要|不想要?|禁止|不能用)(?:再)?(?:用|放|加|找|配)?(?:任何)?(?:视频|实拍|动态素材|动态画面)/g,
  /(?:视频|实拍)(?:素材|片段)?就?(?:不要了?|不用了?|算了|免了)/g,
  /(?:只|全|都)(?:用|要|放|配)(?:图片|照片|静图)/g,
  /\b(?:no videos?|images? only|only images?|photos? only)\b/gi
]

/** 动词和「视频」中间隔着这些 = 说的是成片（「要把旁白做成视频」「用 Vox2 风格剪个视频」「要一个视频」「我要发视频号」），不是素材 */
const OUTPUT_GAP = /做成|剪成|生成|导出|输出|成片|做个|剪个|弄个|一个|一条|风格|发|到|在/
/** 「视频」后面跟着这些 = 说的是成片的某个部位 / 属性（「视频开头」「视频号」「视频的背景音乐」「视频标题」） */
const OUTPUT_AFTER = /^(?:的|里|中|上|下|开头|结尾|最后|中间|前面|后面|号|标题|封面|背景|音乐|画面|尺寸|比例|节奏|时长|风格|做成|剪成|模板|文案|字幕|配音)/

/** 紧挨在说法前面的否定（「不要用视频素材」「我没说要视频」「别用视频」） */
const NEGATION_BEFORE = /不要|不用|不需要|无需|别|没说|没让|禁止|避免|不想|不能|不准/
const NEGATION_BEFORE_EN = /\bno\b|\bnot\b|n't\b|\bwithout\b/i
/** 同一小句里说法后面跟着否定（「视频素材就不要了」「视频素材库里有的就别用了」） */
const NEGATION_AFTER = /不要|不用|别用|别放|不需要|算了|免了|不行/
/** 同一小句里说法前面是假设（「如果我给的是实拍素材，就改走…」）：说的是条件，不是要 */
const HYPOTHETICAL = /如果|假如|要是|万一|若是/

/** 一整句就是一个同意（回答助手「要不要换成视频素材」的追问）；「要快一点出」这种不算 */
const AFFIRM = /^(?:要|好|好的|可以|行|用|对|是|是的|嗯|嗯嗯|ok|okay|yes|sure|同意|没问题|就这样|按你说的|用吧|要吧|可以用|都行|行吧|好吧|换吧|换)[吧啊呀的哈呢嘛]*$/i
/** 助手那句追问得是在问视频**素材**（「第 3 镜要不要换成视频素材？」），不是随便提到成片视频 */
const VIDEO_MATERIAL_Q = /(?:视频|实拍|动态)(?:素材|片段|镜头|当底)|换成视频|用视频|视频当底|b-?roll/i
const QUESTION = /[?？]|要不要|是否|需不需要|行不行|可不可以|好不好|吗|还是/

type Stance = { at: number; ask: boolean; quote: string }

/** 说法所在那一小句（从前一个断句符到后一个断句符） */
function clauseAround(text: string, at: number, end: number): { before: string; after: string } {
  let start = at
  while (start > 0 && !STOP_CHARS.has(text[start - 1] as string)) start -= 1
  let stop = end
  while (stop < text.length && !STOP_CHARS.has(text[stop] as string)) stop += 1
  return { before: text.slice(start, at), after: text.slice(end, stop) }
}

function stancesOf(text: string): Stance[] {
  const out: Stance[] = []
  for (const pattern of VIDEO_ASKS) {
    pattern.lastIndex = 0
    for (const match of text.matchAll(pattern)) {
      const at = match.index ?? 0
      const end = at + match[0].length
      if (match[1] !== undefined && (OUTPUT_GAP.test(match[1]) || OUTPUT_AFTER.test(text.slice(end, end + 4)))) continue
      const clause = clauseAround(text, at, end)
      // 同一小句里往前看 5 个字，再带上说法自己的头两个字：「不要用视频」从「要」开始匹配时，否定词「不要」横跨在边界上；
      // 不跨小句：「不要图片，用视频」里的「不要」说的是图片
      const before = clause.before.slice(-5) + text.slice(at, at + 2)
      const beforeEn = clause.before.slice(-16)
      if (NEGATION_BEFORE.test(before) || NEGATION_BEFORE_EN.test(beforeEn) || NEGATION_AFTER.test(clause.after)) continue
      if (HYPOTHETICAL.test(clause.before)) continue
      out.push({ at, ask: true, quote: match[0] })
    }
  }
  for (const pattern of VIDEO_REFUSALS) {
    pattern.lastIndex = 0
    for (const match of text.matchAll(pattern)) out.push({ at: match.index ?? 0, ask: false, quote: match[0] })
  }
  return out.sort((left, right) => left.at - right.at)
}

/** 去掉附件索引行（「[附视频文件：…]」），剩下的才是用户打的字 */
function typedText(text: string): string {
  return text.replace(/\[附[^\]\n]*\]/g, ' ').trim()
}

/** 只看用户最近这几句：十几轮之前随口一句「可以用视频」不该一直管到最后 */
export const VIDEO_ASK_RECENT_TURNS = 8

/**
 * 用户在对话里有没有**点名**要视频素材（最近 {@link VIDEO_ASK_RECENT_TURNS} 句里，后说的算）。
 *
 * 认三种：
 * 1. 直接说的：「用视频素材」「这几段换成视频」「要动态的」「实拍片段也行」「b-roll」；
 *    前后带否定的不算（「别用视频」「我没说要视频」「视频素材就不要了」），假设句不算（「如果我给的是实拍素材…」）；
 * 2. 附了视频文件、又明说拿它当素材：「[附视频文件：a.mp4] 用这个做第二镜的底」；
 * 3. 助手刚问过要不要用视频素材，用户整句回「要」「可以」「好的」。
 * 说成片的不算：「做成视频」「放到视频开头」「视频背景音乐小一点」「我要发视频号」「用这个视频的风格」。
 */
export function userAskedForVideo(dialog: ReadonlyArray<ToolDialogLine>): { allowed: boolean; quote?: string } {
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
    if (userIndex <= userCount - VIDEO_ASK_RECENT_TURNS) continue
    const raw = line.text ?? ''
    const text = typedText(raw)
    const stances = stancesOf(text)
    if (stances.length) {
      const last = stances[stances.length - 1] as Stance
      allowed = last.ask
      quote = last.ask ? last.quote : undefined
      continue
    }
    if (/\[附视频文件[:：]/.test(raw) && /素材|片段|镜头|b-?roll|(?:当|做|作|镜的)(?:底|背景)/i.test(text)) {
      allowed = true
      quote = `${text.slice(0, 30)}（附了视频文件）`
      continue
    }
    const short = text.replace(/[\s。！!～~，,.]+/g, '')
    if (short && AFFIRM.test(short) && !/[不别没]/.test(short)) {
      const tail = lastAssistant.slice(-240)
      if (VIDEO_MATERIAL_Q.test(tail) && QUESTION.test(tail)) {
        allowed = true
        quote = `${short}（回答助手问的要不要换成视频素材）`
      }
    }
  }
  return { allowed, ...(quote ? { quote } : {}) }
}

// ── 给工具用 ─────────────────────────────────────────────────────────

export type ReelMediaPolicy = {
  /** 在不在 AI 对话的工具调用里（用户手动点按钮时不在，不按会话管） */
  inSession: boolean
  /** 这个会话在做 Vox2 图文片 */
  reel: boolean
  /** 视频素材是否可用（第五版起 Vox2 也是 true；字段保留给调用方兼容 / 未来显式禁用设置） */
  videoAllowed: boolean
  /** 用户原话里点名视频的那一句（只给日志 / 返回值看，不再作为门槛） */
  quote?: string
}

/**
 * 第五版起**视频素材放开了**（用户：「之前把视频素材给禁用了，现在也支持视频素材」）：Vox2 里视频能当底、当照片卡贴纸、放进设备屏幕里，
 * 不再要用户点名。reel 还在：找素材的工具在图文片会话里默认先找图片（物件要透明 PNG），模型要视频时传 kind:"video" 就行，不会被拦。
 * userAskedForVideo 照旧算（quote 留给日志 / 返回值看）。
 */
export function reelMediaPolicy(session: ToolSession | undefined = toolSession()): ReelMediaPolicy {
  if (!session) return { inSession: false, reel: false, videoAllowed: true }
  const asked = userAskedForVideo(session.dialog ?? [])
  return { inSession: true, reel: isReelSession(session), videoAllowed: true, ...(asked.quote ? { quote: asked.quote } : {}) }
}

/**
 * 素材库里这一条是不是「视频素材」（B-roll 那种），place_asset 在 Vox2 会话里按它拦。
 *
 * 不算的：MG 场景的渲染（图文片本身就是它）、复合片段、旁白 / 口播主素材（转写过的，或带声音的长片 ——
 * 图文片要逐词对齐旁白，主素材总要转写）。联网下的、AI 生成的视频一定算。
 */
export function isVideoMaterial(asset: {
  kind: string
  mgScene?: unknown
  compoundRole?: unknown
  transcript?: unknown
  webSource?: unknown
  synthesized?: string
  hasAudio?: boolean
  durationSec?: number
}): boolean {
  if (asset.kind !== 'video' || asset.mgScene || asset.compoundRole) return false
  if (asset.webSource || asset.synthesized === 'video') return true
  if (asset.transcript) return false
  return !(asset.hasAudio && (asset.durationSec ?? 0) >= 30)
}

/** 预留的统一拒绝说法。第五版的 reelMediaPolicy 默认放行视频，只有未来显式「只用图片」的会话设置才会走到这里。 */
export function reelVideoRefusal(what: string): { message: string; 怎么办: string } {
  return {
    message: `${what}：当前会话的视频素材策略没有放行`,
    怎么办: '这不是 Vox2 的默认行为（Vox2 已支持视频）。检查是否显式选择了「只用图片」；要保留限制就改用图片，否则取消该限制后重试。'
  }
}
