/**
 * 口播的「画面设计」：逐句决定这一句画面上发生什么 —— 留在人脸上、推近、切素材、分屏、圆头像、
 * 人物抠出来字压在身后……然后整片一起看节奏（多久来一次画面变化、手法轮着用、素材占多少）。
 *
 * ## 为什么要有这一层
 *
 * 以前口播成片的流水线是「语音剪辑 → 字幕 → 定人脸 → 包装 → 自检」，画面这一维只有包装卡片和推镜：
 * 引擎里两百多种分屏、抠像、「文字在人物后方」都在，可没有任何一步去决定「这句该不该切素材、用哪种版式」，
 * 成片就是一条人脸从头讲到尾、偶尔弹个卡片 —— 用户原话：「还是很简单的拼接」。
 *
 * ## 分工（和 plan_packaging 一样）
 *
 * 代码做模型做不好的：按词级时间戳对时间、量节奏（多久没有画面变化）、轮换手法、控素材占比、
 * 按画幅挑版式、算头像 / 小窗放哪边。模型做代码做不好的：这句话「说的是什么」、该配什么画面、
 * 哪个素材对得上。所以这里只出一份**草案**（每句的手法 + 理由 + 缺什么素材），模型改完交给 apply_visual_edit 落地。
 *
 * 这个模块只读工程、只产出计划，不改任何东西（离线自检 tmp-audit/visual-edit-check.cjs 直接调它）。
 */

import { getTimeline, type Clip, type Project } from '@kb/project-schema'
import {
  anchorContext,
  autoKeyword,
  emphasisScore,
  guessRole,
  normalizeForMatch,
  selfIntroName,
  sentencesOf,
  shortText,
  type PackagingRole,
  type Sentence
} from './agentPlanTools'
import { formatTimecode } from './time'
import { assocMatch, associateZh, topicsInText, type AssocMatch, type ZhAssoc } from '../../../shared/footageLexicon'

type Ctx = ReturnType<typeof anchorContext>

type TechniqueInfo = {
  label: string
  /** 要不要一条素材（视频 / 图片） */
  material: boolean
  /** 要不要抠像（本机装了抠像模型才能用） */
  matting: boolean
  /** 画面上要不要看得到人（没有出镜画面的配音片用不了） */
  person: boolean
  min: number
  max: number
  /** 什么时候用（给模型 / 用户看的一句话） */
  use: string
}

/**
 * 手法表。时长是「一处」的合理区间（秒）：短于 min 观众看不清，长于 max 就成了换主画面。
 */
export const VISUAL_TECHNIQUES = {
  broll: {
    label: '整屏插入素材（切走）',
    material: true,
    matting: false,
    person: false,
    min: 1.5,
    max: 4.5,
    use: '说到具体的东西 / 场景 / 例子：说什么给什么，一镜 1.5–4 秒，切回人脸前至少留 1.5 秒'
  },
  pip: {
    label: '素材满屏 + 主播圆头像',
    material: true,
    matting: false,
    person: true,
    min: 2.8,
    max: 8,
    use: '素材要看久一点（演示、产品、截图讲解），人不能消失：主播缩成角落圆头像继续说'
  },
  split: {
    label: '半屏分屏（一半素材、一半人物）',
    material: true,
    matting: false,
    person: true,
    min: 2.8,
    max: 8,
    use: '对比 / 列举 / 边说边展示：竖屏上素材下人，横屏左人右素材；横版素材进竖屏优先用它'
  },
  window: {
    label: '人物满屏 + 素材小窗',
    material: true,
    matting: false,
    person: true,
    min: 2.5,
    max: 6,
    use: '顺带提一下的东西（产品图、网页、聊天截图）：小窗避开人头和字幕（人脸旁 / 头顶留白 / 下巴下方），人照常讲'
  },
  backdrop: {
    label: '人物抠出、站在素材前面',
    material: true,
    matting: true,
    person: true,
    min: 2.5,
    max: 6,
    use: '讲场景 / 地点 / 大环境：素材铺满当背景，人抠出来站在前面（像天气预报）'
  },
  text_behind: {
    label: '文字在人物后方（抠像）',
    material: false,
    matting: true,
    person: true,
    min: 1.8,
    max: 4,
    use: '开场钩子、章节标题、全片最重要的那个词：大字压在人物身后，头挡住一部分字'
  },
  spotlight: {
    label: '人物描边 + 背景压暗（抠像）',
    material: false,
    matting: true,
    person: true,
    min: 1.5,
    max: 3.5,
    use: '金句 / 结论 / 反转的那一句：背景压暗虚化、人物描一圈光，全片 1–2 次'
  },
  punch: {
    label: '推近强调',
    material: false,
    matting: false,
    person: true,
    min: 0.8,
    max: 3.5,
    use: '转折、提问、强调词、情绪点：切到近景（1.18–1.3 倍），说完回到原景别'
  },
  card: {
    label: '包装卡片（标题 / 数据 / 清单 / 人物条 / 关注）',
    material: false,
    matting: false,
    person: false,
    min: 1.2,
    max: 6,
    use: '数字、清单、自我介绍、号召、警告：交给包装组件（plan_packaging 那套），一屏一个'
  }
} as const satisfies Record<string, TechniqueInfo>

export type VisualTechnique = keyof typeof VISUAL_TECHNIQUES

export const VISUAL_TECHNIQUE_IDS = Object.keys(VISUAL_TECHNIQUES) as VisualTechnique[]

export function isVisualTechnique(value: unknown): value is VisualTechnique {
  return typeof value === 'string' && (VISUAL_TECHNIQUE_IDS as string[]).includes(value)
}

/** 需要一条素材的手法 */
export const MATERIAL_TECHNIQUES: ReadonlySet<VisualTechnique> = new Set(
  VISUAL_TECHNIQUE_IDS.filter((id) => VISUAL_TECHNIQUES[id].material)
)
/** 要抠像的手法 */
export const MATTING_TECHNIQUES: ReadonlySet<VisualTechnique> = new Set(
  VISUAL_TECHNIQUE_IDS.filter((id) => VISUAL_TECHNIQUES[id].matting)
)

export type VisualIntensity = 'calm' | 'normal' | 'punchy'

/**
 * 节奏档（经验值，不是硬规定）：
 * - gap：没有任何画面变化最多忍多久（秒）—— 短视频口播普遍 3–6 秒一次画面事件，知识类可以放宽；
 * - share：素材类手法（切素材 / 分屏 / 头像 / 小窗）合计最多占多少时长 —— 口播的主角是人，
 *   超过一半观众就记不住是谁在讲了；
 * - punchGap：两次推近至少隔多久；matting：抠像类手法最多几处（又慢又抢戏）。
 */
export const VISUAL_RHYTHM: Record<VisualIntensity, { gap: number; share: number; punchGap: number; matting: number; label: string }> = {
  calm: { gap: 7, share: 0.25, punchGap: 8, matting: 1, label: '舒缓（知识、情感、访谈）' },
  normal: { gap: 5, share: 0.35, punchGap: 6, matting: 2, label: '标准（大多数口播）' },
  punchy: { gap: 3.5, share: 0.45, punchGap: 4.5, matting: 3, label: '紧凑（带货、热点、快节奏）' }
}

/** 素材库里一条能当 B-roll 的素材 */
export type MaterialInfo = {
  assetId: string
  name: string
  kind: 'video' | 'image'
  width?: number
  height?: number
  durationSec: number
  /** 画面描述（inspect_assets 看过的、detect_scenes 的镜头摘要） */
  description?: string
  /** 所在素材文件夹的名字（「美妆」「B_roll」）：只用来认题材，不当画面描述 */
  folder?: string
}

export type VisualPlanItem = {
  n: number
  technique: VisualTechnique
  label: string
  /** 落在哪句话上（转写原话） */
  quote: string
  startSec: number
  endSec: number
  /** 为什么在这里用它 */
  why: string
  /** text_behind 的大字、split 的标题、card 的文案 */
  text?: string
  /** card 用哪类组件 */
  role?: PackagingRole
  /** 素材 */
  assetId?: string
  /** 自动配上的素材和这句话有多像（0–1，按画面描述的字面重合 + 联想算） */
  match?: number
  /** 靠联想配上的：「口红 → 唇釉」「金融 → 交易所大厅」 */
  assoc?: string
  /** 还没配上素材：要什么画面 */
  need?: string
  /** 素材库里可能对得上的几条 */
  candidates?: LibraryCandidate[]
  /** 程序按画幅挑好的版式（效果 id） */
  layout?: string
  /** punch 的倍率 */
  scale?: number
}

export type VisualPlanInput = {
  intensity: VisualIntensity
  /** 抠像类手法能不能用（本机装了抠像模型、用户没关） */
  matting: boolean
  /** 素材库里能当 B-roll 的素材（不在主画面上的视频 / 图片） */
  materials: MaterialInfo[]
  /** 只用这些手法 */
  allow?: VisualTechnique[]
  /** 不用这些手法 */
  avoid?: VisualTechnique[]
  /** 只排这一段（时间线秒） */
  fromSec?: number
  toSec?: number
}

export type VisualPlanResult = {
  ok: boolean
  message?: string
  items: VisualPlanItem[]
  /** 逐句：这一句画面上是什么 */
  beats: Array<{ 时间: string; 原话: string; 线索?: string; 手法: string }>
  stats: {
    durationSec: number
    events: number
    /** 最长一段什么都没发生（只有人脸 + 字幕）的时长 */
    longestQuietSec: number
    /** 素材类手法占全片时长的百分比 */
    mediaSharePct: number
    techniques: Partial<Record<VisualTechnique, number>>
  }
  /** 剪切点之间交替景别（像双机位）：主画面剪了很多刀时建议开 */
  reframe: boolean
  notes: string[]
}

const round2 = (v: number): number => Math.round(v * 100) / 100
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

/** 这条片段是不是「有人出镜的画面」（主画面是视频，不是纯配音） */
function isPersonClip(project: Project, clipId: string): boolean {
  const clip = getTimeline(project).clips.find((item) => item.id === clipId)
  if (!clip?.hasVideo) return false
  return project.assets.find((asset) => asset.id === clip.assetId)?.kind === 'video'
}

/**
 * 画幅对应的版式。
 * - 圆头像：竖屏放左下（右侧是平台的点赞 / 评论栏），横屏放右下；
 * - 半屏：竖屏「上素材、下人物」，横屏「左人物、右素材」（人在左边，视线朝右看向素材）；
 * - 小窗：fx-split-pip（位置由执行时 windowPlace 按人脸框算：不压人头、不压字幕区）。
 */
export function layoutFor(technique: VisualTechnique, portrait: boolean): string | undefined {
  if (technique === 'pip') return portrait ? 'fx-split-head-bl' : 'fx-split-head-br'
  if (technique === 'split') return portrait ? 'fx-split-head-half-top' : 'fx-split-head-half-right'
  if (technique === 'window') return 'fx-split-pip'
  return undefined
}

// ── 素材和台词对不对得上：画面描述和台词的字面重合（中文按两字一组） ──

const STOP_GRAMS = new Set([
  '这个', '那个', '我们', '你们', '他们', '就是', '然后', '一个', '什么', '可以', '没有', '因为', '所以', '但是', '如果',
  '自己', '还是', '已经', '的话', '这样', '那样', '大家', '一下', '其实', '时候', '现在', '这种', '那种', '真的', '非常',
  '画面', '镜头', '素材', '特写', '近景', '中景', '全景', '远景', '人物', '适合', '用在', '色调', '光线',
  // inspect_assets 描述末尾的「关键词：」那一行
  '关键', '键词'
])

function grams(text: string): Set<string> {
  const norm = normalizeForMatch(text)
  const out = new Set<string>()
  for (let i = 0; i + 1 < norm.length; i += 1) {
    const g = norm.slice(i, i + 2)
    if (!STOP_GRAMS.has(g) && !/^\d+$/.test(g)) out.add(g)
  }
  // 英文 / 数字词整词算一组（品牌、型号）
  for (const word of text.toLowerCase().match(/[a-z][a-z0-9]{1,}/g) ?? []) out.add(word)
  return out
}

/** 台词和素材描述的字面重合：hits = 共有几组（两字一组），score = 0–1 的余弦（只在素材有描述时有意义） */
export function matchDetail(quote: string, description: string): { score: number; hits: number } {
  const a = grams(quote)
  const b = grams(description)
  if (!a.size || !b.size) return { score: 0, hits: 0 }
  let hits = 0
  for (const g of a) if (b.has(g)) hits += 1
  return { score: hits / Math.sqrt(a.size * b.size), hits }
}

export function materialMatch(quote: string, description: string): number {
  return matchDetail(quote, description).score
}

/**
 * 「说什么给什么」够不够格：画面描述是一整句话（inspect_assets 写的），两字一组摊下来很多，
 * 余弦天然偏低 —— 「大部分钱花在了包装和广告上」对「商场里大牌化妆品的广告牌和精美包装盒」只有 0.13，
 * 但「广告」「包装」两个词都对上了。所以按「对上两个词」或「余弦够高」算。
 */
function strongMatch(detail: { score: number; hits: number }): boolean {
  return (detail.hits >= 2 && detail.score >= 0.11) || detail.score >= 0.25
}

// ── 联想：字面对不上、意思对得上（口红 ↔ 唇釉、金融 ↔ 交易所大厅、咖啡 ↔ 拉花），见 shared/footageLexicon.ts ──

export type LibraryCandidate = { assetId: string; name: string; 描述?: string; 像不像?: number; 联想?: string }

/** 素材名去掉编号 / 分辨率 / 帧率这些噪声：「12286301_1080_1920_30fps.mp4」→ 空，「口红试色02.mp4」→「口红试色」 */
export function cleanAssetName(name: string): string {
  return String(name ?? '')
    .replace(/\.[a-z0-9]{2,4}$/i, '')
    .replace(/[_\-.()（）[\]【】]+/g, ' ')
    .replace(/\b(?:uhd|hd|fhd|4k|8k|\d+fps|\d{3,4}p)\b/gi, ' ')
    .replace(/\d+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export type LibraryScore = { detail: { score: number; hits: number }; assoc: AssocMatch; score: number }

/**
 * 台词 ↔ 素材的配对打分：字面重合（两字一组的余弦）+ 联想加分（点名的东西画面里有 +0.3、同题材 +0.12、只是同一类 +0.04）。
 * 同一份计划里同一句台词、同一条素材要比很多次，联想结果都缓存。没看过画面的素材按文件名 + 文件夹名认（只给候选，不自动配）。
 */
export function libraryMatcher(): (quote: string, m: MaterialInfo) => LibraryScore {
  const quoteAssoc = new Map<string, ZhAssoc[]>()
  const topicCache = new Map<string, Set<string>>()
  const assocOf = (quote: string): ZhAssoc[] => {
    let hit = quoteAssoc.get(quote)
    if (!hit) {
      hit = associateZh(quote)
      quoteAssoc.set(quote, hit)
    }
    return hit
  }
  const topicsOf = (m: MaterialInfo): Set<string> => {
    let hit = topicCache.get(m.assetId)
    if (!hit) {
      hit = topicsInText(`${m.description ?? ''} ${m.folder ?? ''} ${cleanAssetName(m.name)}`)
      topicCache.set(m.assetId, hit)
    }
    return hit
  }
  return (quote, m) => {
    const detail = matchDetail(quote, m.description ?? '')
    // 没看过画面的：拿文件名（去掉图库编号）对点名的东西，文件夹名认题材
    const assoc = assocMatch(assocOf(quote), m.description || cleanAssetName(m.name) || m.folder || '', topicsOf(m))
    const bonus = assoc.tier === 1 ? 0.3 : assoc.tier === 2 ? 0.12 : assoc.sameTopic ? 0.04 : 0
    return { detail, assoc, score: detail.score + bonus }
  }
}

function candidateOf(m: MaterialInfo, score: number, assoc: AssocMatch): LibraryCandidate {
  return {
    assetId: m.assetId,
    name: cut(m.name, 24),
    ...(m.description ? { 描述: cut(m.description, 40) } : {}),
    ...(score > 0 ? { 像不像: round2(Math.min(1, score)) } : {}),
    ...(assoc.tier && assoc.via ? { 联想: assoc.via } : {})
  }
}

/**
 * 给一段话（台词、画面需求、关键词）在素材库里挑最像的几条（suggest_broll 用）：
 * 字面重合 + 联想，没有任何关联的不列。
 */
export function rankLibrary(text: string, materials: readonly MaterialInfo[], limit = 3): LibraryCandidate[] {
  const match = libraryMatcher()
  return materials
    .map((m) => ({ m, ...match(text, m) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => candidateOf(entry.m, entry.score, entry.assoc))
}

/**
 * 开场大字：这一句里最有分量的 2–6 个字。
 *
 * 中文口播的钩子句，分量几乎都在**后半截的谓语**上（「你买的口红九成都 **选错了色号**」「90% 的人都 **刷错了牙**」），
 * 所以先按虚词（的 / 都 / 是 / 把 / 被…）把分句切开、取最后一段装得下的；数字、引号词、强调词这些
 * autoKeyword 认得出的线索优先。都不行才截尾巴 —— 截头会截出「你买的口红九」这种半句。
 */
export function hookWord(text: string): string {
  const key = autoKeyword(text)
  if (key && key.keyword.length >= 2 && key.keyword.length <= 6 && !/^\d+$/.test(key.keyword)) return key.keyword
  const clauses = text
    .replace(/[。！？!?…]+$/g, '')
    .split(/[，,、；;：:\s]/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 2)
  const fit = (part: string): boolean => part.length >= 2 && part.length <= 6
  // 最后一个分句往往是结论；分句本身就短就直接用
  for (const clause of [...clauses].reverse()) {
    if (fit(clause)) return clause
    // 从句尾往前，按虚词边界取「装得下的最长尾巴」：「口红九成都 | 选错 | 了色号」→「选错了色号」
    const pieces = clause.split(/[的地得都是把被就也还在了吗呢吧啊]/).map((part) => part.trim()).filter(Boolean)
    let best = ''
    for (const piece of [...pieces].reverse()) {
      const tail = clause.slice(clause.lastIndexOf(piece))
      if (tail.length > 6) break
      if (tail.length >= 2) best = tail
    }
    if (best) return best
  }
  const whole = clauses[clauses.length - 1] ?? text
  return whole.length <= 6 ? whole : whole.slice(-5)
}

/**
 * 卡片文案草稿。shortText 的基础上再收一刀：去掉句首的连接词（「但是千万别买…」→「千万别买…」），
 * 警告 / 金句卡最多 10 个字 —— 印章、警示条装不下一整句，装下了也读不完。
 */
function cardText(text: string, role: PackagingRole): string {
  const base = shortText(text.replace(/^(但是|可是|不过|然而|所以|其实|而且|那么)[，,、\s]*/, ''), role).replace(/…$/, '')
  if (role !== 'warning' && role !== 'conclusion') return base
  if (base.length <= 10) return base
  const clauses = base.split(/[，,；;：:]/).map((part) => part.trim()).filter((part) => part.length >= 2)
  return clauses.find((part) => part.length <= 10) ?? base.slice(0, 10)
}

/** 分屏 / 小窗标题：这一句的要点（≤10 字） */
function titleOf(text: string, role: PackagingRole | null): string {
  if (role === 'list') {
    const hit = /^(第[一二三四五六七八九十\d]+[步点条个招种件次]?|首先|其次|然后|最后)[，,、：:\s]*/.exec(text)
    const rest = hit ? text.slice(hit[0].length) : text
    const head = rest.split(/[，,。！？!?；;]/)[0]?.trim() ?? rest
    return cut(head || text, 10)
  }
  return cut(shortText(text, role ?? 'tag').replace(/…$/, ''), 10)
}

type Beat = {
  s: Sentence
  i: number
  start: number
  end: number
  dur: number
  role: PackagingRole | null
  emph: number
  why: string[]
  person: boolean
  item?: VisualPlanItem
  /** 被前一处合并进去了（同一处画面盖过这句） */
  covered?: number
}

export function planVisualEdit(ctx: Ctx, input: VisualPlanInput): VisualPlanResult {
  const { project } = ctx
  const fps = Math.max(1, project.fps)
  const portrait = project.height > project.width
  const rhythm = VISUAL_RHYTHM[input.intensity] ?? VISUAL_RHYTHM.normal
  const notes: string[] = []
  const empty = (message: string): VisualPlanResult => ({
    ok: false,
    message,
    items: [],
    beats: [],
    stats: { durationSec: 0, events: 0, longestQuietSec: 0, mediaSharePct: 0, techniques: {} },
    reframe: false,
    notes
  })

  const from = typeof input.fromSec === 'number' ? input.fromSec * fps : -Infinity
  const to = typeof input.toSec === 'number' ? input.toSec * fps : Infinity
  const sentences = sentencesOf(ctx).filter(
    (s) => s.endFrame - s.startFrame >= fps * 0.35 && s.endFrame > from && s.startFrame < to
  )
  if (!sentences.length) return empty('时间线上没有带词级转写的口播句子：先 transcribe_media（或 add_subtitles_from_transcript 之前那一步）')

  const allSentences = sentencesOf(ctx)
  const firstStart = allSentences[0]?.startFrame ?? sentences[0]!.startFrame
  const beats: Beat[] = sentences.map((s) => {
    const i = allSentences.findIndex((other) => other.startFrame === s.startFrame)
    const start = s.startFrame / fps
    const end = s.endFrame / fps
    const role = guessRole(s.text, i === 0 && s.startFrame - firstStart < 3 * fps)
    const { score, why } = emphasisScore(s.text, s.gapBeforeMs)
    return { s, i, start, end, dur: end - start, role, emph: score, why, person: isPersonClip(project, s.hostClipId) }
  })
  const person = beats.some((b) => b.person)
  const total = Math.max(0.1, (beats[beats.length - 1]!.end - beats[0]!.start))

  // 能用的手法
  const allowed = new Set<VisualTechnique>(input.allow?.length ? input.allow : VISUAL_TECHNIQUE_IDS)
  for (const id of input.avoid ?? []) allowed.delete(id)
  if (!input.matting) for (const id of MATTING_TECHNIQUES) allowed.delete(id)
  if (!person) {
    for (const id of VISUAL_TECHNIQUE_IDS) if (VISUAL_TECHNIQUES[id].person) allowed.delete(id)
    notes.push('主画面不是出镜的人（纯配音 / 图片），只排了切素材和包装：分屏、头像、推近、抠像都需要人在画面里。')
  }
  if (input.matting === false && !input.avoid?.some((id) => MATTING_TECHNIQUES.has(id))) {
    notes.push('抠像类手法（文字在人物后方、人物描边、人物站在素材前）没排：本机没装抠像模型，或者被关掉了。要用就先 install_model 装 modnet-preview（约 25 MB）。')
  }
  const hasLibrary = input.materials.length > 0
  const materialTechs = (['pip', 'split', 'window', 'broll'] as VisualTechnique[]).filter((id) => allowed.has(id))

  const items: VisualPlanItem[] = []
  let mediaSec = 0
  let mattingUsed = 0
  let lastMattingEnd = -Infinity
  let lastPunch = -Infinity
  const used: Partial<Record<VisualTechnique, number>> = {}
  let lastMaterialTech: VisualTechnique | null = null

  const assign = (b: Beat, technique: VisualTechnique, extra: Partial<VisualPlanItem> & { why: string }, span?: [number, number]): VisualPlanItem => {
    const info = VISUAL_TECHNIQUES[technique]
    let start = span ? span[0] : b.start
    let end = span ? span[1] : b.end
    // 素材类入场比开口早 0.1 秒（画面先到、话跟上），推近卡在第一个字上
    if (technique !== 'card') start = Math.max(0, start - (technique === 'punch' ? 0.03 : 0.1))
    end = Math.max(end, start + info.min)
    end = Math.min(end, start + info.max)
    const item: VisualPlanItem = {
      n: 0,
      technique,
      label: info.label,
      quote: b.s.text,
      startSec: round2(start),
      endSec: round2(end),
      ...extra
    }
    const layout = layoutFor(technique, portrait)
    if (layout) item.layout = layout
    b.item = item
    items.push(item)
    used[technique] = (used[technique] ?? 0) + 1
    if (info.material) {
      mediaSec += end - start
      lastMaterialTech = technique
    }
    if (info.matting) {
      mattingUsed += 1
      lastMattingEnd = end
    }
    if (technique === 'punch') lastPunch = start
    return item
  }

  /**
   * 素材类手法最多能延到哪（后面紧挨着、还没排东西的句子可以并进来）。
   * 节奏越紧凑并得越少：紧凑档一处最多到上限的 60%，换得勤；舒缓档可以一张图讲完一段。
   */
  const mergeScale = input.intensity === 'punchy' ? 0.6 : input.intensity === 'calm' ? 1 : 0.8
  const spanFrom = (index: number, maxSec: number): [number, number] => {
    const max = Math.max(VISUAL_TECHNIQUES.split.min, maxSec * mergeScale)
    const b = beats[index]!
    let end = b.end
    for (let k = index + 1; k < beats.length; k += 1) {
      const next = beats[k]!
      if (next.item || next.start - end > 0.6 || next.end - b.start > max) break
      // 下一句是号召 / 自我介绍 / 转折这类要留给人脸的，不并
      if (next.role === 'cta' || next.role === 'person' || next.role === 'contrast' || next.role === 'conclusion') break
      end = next.end
      next.covered = b.i
      if (end - b.start >= max * 0.75) break
    }
    return [b.start, end]
  }

  // ── 第一遍：有明确语义的句子（钩子、自我介绍、号召、数字、清单、警告、结论、转折、提问）──
  beats.forEach((b, index) => {
    if (b.item || b.covered !== undefined) return
    const isHook = b.i === 0 && b.s.startFrame - firstStart < 3 * fps
    if (isHook && !selfIntroName(b.s.text)) {
      if (allowed.has('text_behind') && b.dur >= 1.2) {
        assign(b, 'text_behind', { text: hookWord(b.s.text), why: '开场钩子：大字压在人物身后，第一眼就有信息、又不挡脸' })
      } else if (allowed.has('card')) {
        assign(b, 'card', { role: 'hook', text: cardText(b.s.text, 'hook'), why: '开场钩子大字' })
      }
      return
    }
    switch (b.role) {
      case 'person':
      case 'cta':
      case 'warning':
      case 'data':
      case 'price':
        if (allowed.has('card')) {
          const why =
            b.role === 'person' ? '自我介绍：人物身份条' : b.role === 'cta' ? '号召关注：关注卡' : b.role === 'warning' ? '避坑 / 警告：警示卡' : '带单位的数字：数据组件，数字单独放大'
          assign(b, 'card', { role: b.role, text: cardText(b.s.text, b.role), why })
        }
        return
      case 'list':
        if (hasLibrary && allowed.has('split') && mediaSec + b.dur <= rhythm.share * total) {
          assign(b, 'split', { text: titleOf(b.s.text, 'list'), why: '列举的这一条：半屏放对应画面 + 标题，人在另一半继续讲' }, spanFrom(index, VISUAL_TECHNIQUES.split.max))
        } else if (allowed.has('card')) {
          assign(b, 'card', { role: 'list', text: titleOf(b.s.text, 'list'), why: '列举：清单卡（一条一条出现）' })
        }
        return
      case 'conclusion':
        if (allowed.has('spotlight') && mattingUsed < rhythm.matting && b.start - lastMattingEnd >= 12 && b.dur >= 1.2) {
          assign(b, 'spotlight', { why: '结论 / 金句：背景压暗、人物描一圈光，把注意力全收到人和这句话上' })
        } else if (allowed.has('card')) {
          assign(b, 'card', { role: 'conclusion', text: cardText(b.s.text, 'conclusion'), why: '结论：金句卡' })
        }
        return
      case 'contrast':
      case 'question':
        if (allowed.has('punch') && b.start - lastPunch >= rhythm.punchGap) {
          assign(b, 'punch', { scale: b.role === 'contrast' ? 1.26 : 1.2, why: b.role === 'contrast' ? '转折：切近景，「但是」那一下要有力度' : '提问：推近，像是在当面问观众' })
        }
        return
      default:
        return
    }
  })

  // ── 「说什么给什么」：素材库里有画面描述和这句话对得上的，就在这句插（这是插素材最硬的理由，不等节奏空档）──
  const usedAssets = new Set<string>()
  const isLandscape = (m: MaterialInfo): boolean => (m.width ?? 16) >= (m.height ?? 9)
  const described = input.materials.filter((m) => m.description)
  const scoreOf = libraryMatcher()
  /**
   * 给一处素材类手法挑最像的那条：字面对得上，或者联想对得上（台词点名的东西画面里有 / 只提了题材、画面同题材）。
   * 「同一类但不是点名的那样东西」（口红 ↔ 化妆台）不自动配，留给后面列候选。
   */
  const matchMaterial = (item: VisualPlanItem): void => {
    const ranked = described
      .filter((m) => !usedAssets.has(m.assetId))
      .map((m) => {
        const { detail, assoc, score: raw } = scoreOf(item.quote, m)
        let direct = detail.score
        let score = raw
        // 竖屏工程：满屏类手法（切素材 / 头像 / 当背景）用竖版素材，半屏格子用横版素材；横屏反过来
        const wantLandscape = portrait ? item.technique === 'split' || item.technique === 'window' : item.technique !== 'split'
        if (isLandscape(m) !== wantLandscape) {
          direct *= 0.75
          score *= 0.75
        }
        if (m.kind === 'video') {
          direct *= 1.1
          score *= 1.1
        }
        return { m, score, direct, hits: detail.hits, assoc }
      })
      .sort((a, b) => b.score - a.score)
    const best = ranked.find((entry) => (entry.hits >= 2 && entry.direct >= 0.09) || entry.direct >= 0.18 || entry.assoc.tier > 0)
    if (!best) return
    item.assetId = best.m.assetId
    item.match = round2(Math.min(1, best.score))
    if (best.assoc.tier && best.assoc.via && !((best.hits >= 2 && best.direct >= 0.09) || best.direct >= 0.18)) item.assoc = best.assoc.via
    usedAssets.add(best.m.assetId)
  }
  // 第一遍排下的分屏（列举那几条）先挑素材 —— 不然下一句「血管偏蓝紫色」会先把手腕的素材拿走
  for (const item of items) if (VISUAL_TECHNIQUES[item.technique].material && !item.assetId) matchMaterial(item)
  if (described.length && materialTechs.length) {
    beats.forEach((b, index) => {
      if (b.item || b.covered !== undefined || b.dur < 1.2) return
      if (b.i === 0 || b.role === 'cta' || b.role === 'person' || b.role === 'question' || b.role === 'conclusion') return
      if (mediaSec + Math.min(b.dur, 4) > rhythm.share * total) return
      // 字面对得上（两个词 / 余弦够高），或者台词点名的那样东西画面里有（「口红」↔「唇釉涂在嘴唇上」）；只是同题材的不算
      const best = described
        .filter((m) => !usedAssets.has(m.assetId))
        .map((m) => {
          const scored = scoreOf(b.s.text, m)
          return { m, score: scored.detail.score, hits: scored.detail.hits, assoc: scored.assoc, rank: scored.detail.score + (scored.assoc.tier === 1 ? 0.3 : 0) }
        })
        .filter((entry) => strongMatch(entry) || entry.assoc.tier === 1)
        .sort((x, y) => y.rank - x.rank)[0]
      if (!best) return
      // 紧挨着上一处整屏级画面（< 1 秒）就不再切：连着两次换版式，观众来不及回到人脸上
      const prev = items.filter((item) => item.endSec <= b.start + 0.05).sort((x, y) => y.endSec - x.endSec)[0]
      if (prev && prev.technique !== 'card' && prev.technique !== 'punch' && b.start - prev.endSec < 1) return
      // 竖屏里横版素材满屏要裁掉三分之二：句子够长就用半屏，短句才硬切；横屏反过来
      const wrongShape = portrait ? isLandscape(best.m) : !isLandscape(best.m)
      const choice: VisualTechnique | undefined =
        wrongShape && b.dur >= 2.2 && allowed.has('split') && b.person
          ? 'split'
          : b.dur >= 3.2 && allowed.has('pip') && b.person && lastMaterialTech !== 'pip'
            ? 'pip'
            : allowed.has('broll')
              ? 'broll'
              : materialTechs.find((id) => id !== lastMaterialTech)
      if (!choice) return
      const span = choice === 'broll' ? undefined : spanFrom(index, VISUAL_TECHNIQUES[choice].max)
      const viaAssoc = !strongMatch(best) && best.assoc.via
      assign(
        b,
        choice,
        {
          why: viaAssoc
            ? `说到的东西素材库里有（「${cut(best.m.description ?? best.m.name, 18)}」，联想：${best.assoc.via}）：说什么给什么`
            : `说到的东西素材库里正好有（「${cut(best.m.description ?? best.m.name, 18)}」）：说什么给什么`,
          assetId: best.m.assetId,
          match: round2(Math.min(1, best.rank)),
          ...(viaAssoc ? { assoc: best.assoc.via } : {})
        },
        span
      )
      usedAssets.add(best.m.assetId)
    })
  }

  // ── 第二遍：补节奏 —— 太久没有画面变化的地方，按这句的长短和素材情况挑一种手法，轮着用 ──
  const pickMaterialTech = (dur: number): VisualTechnique | null => {
    const fits = materialTechs.filter((id) => dur >= VISUAL_TECHNIQUES[id].min * 0.8 || id === 'broll')
    if (!fits.length) return null
    // 长句给要看久一点的版式，短句切素材；上一处用过的往后排，用得少的往前排
    const ranked = [...fits].sort((a, b) => {
      const longA = dur >= 3 ? (a === 'broll' ? 1 : 0) : a === 'broll' ? 0 : 1
      const longB = dur >= 3 ? (b === 'broll' ? 1 : 0) : b === 'broll' ? 0 : 1
      return longA - longB || Number(a === lastMaterialTech) - Number(b === lastMaterialTech) || (used[a] ?? 0) - (used[b] ?? 0)
    })
    return ranked[0] ?? null
  }
  /**
   * 节奏按「上一处画面事件开始到这一句」算（起点到起点 ≥ gap），再要求上一处结束后至少回到人脸 breath 秒：
   * 只看「上一处结束到这句开始」的话，句子都是 3–5 秒长时每隔一句才轮得到一次，紧凑档和标准档排出来一模一样。
   */
  const breath = input.intensity === 'punchy' ? 0.6 : input.intensity === 'calm' ? 2.5 : 1.5
  let lastEventEnd = beats[0]!.start
  let lastEventStart = beats[0]!.start
  for (let index = 0; index < beats.length; index += 1) {
    const b = beats[index]!
    if (b.item) {
      lastEventEnd = Math.max(lastEventEnd, b.item.endSec)
      lastEventStart = Math.max(lastEventStart, b.item.startSec)
      continue
    }
    if (b.covered !== undefined) continue
    if (b.start - lastEventStart < rhythm.gap) continue
    // 号召、自我介绍留给人脸；太短的句子（< 1 秒）不值得切
    if (b.dur < 1 || b.role === 'cta' || b.role === 'person') continue
    // 上一处刚结束（还没回到人脸 breath 秒）就不再换版式，只能推近 —— 推近还是那张脸
    const rested = b.start - lastEventEnd >= breath
    const tech = !rested
      ? null
      : b.person && mediaSec + b.dur <= rhythm.share * total
        ? pickMaterialTech(b.dur)
        : !b.person && allowed.has('broll')
          ? 'broll'
          : null
    if (tech) {
      const span = tech === 'broll' ? undefined : spanFrom(index, VISUAL_TECHNIQUES[tech].max)
      const why =
        tech === 'broll'
          ? '说到具体的东西 / 例子：切到对应画面，说完回人脸'
          : tech === 'pip'
            ? '这段要看素材看久一点：素材铺满，主播缩成角落圆头像继续讲'
            : tech === 'split'
              ? '边说边展示：半屏素材 + 半屏人物'
              : '顺带一提的东西：人照常讲，旁边开一个素材小窗'
      const item = assign(b, tech, { why }, span)
      lastEventEnd = item.endSec
      lastEventStart = item.startSec
      continue
    }
    if (b.person && allowed.has('punch') && b.start - lastPunch >= rhythm.punchGap && b.dur >= 0.8) {
      const item = assign(b, 'punch', { scale: 1.18, why: `${round2(b.start - lastEventEnd)} 秒没有画面变化：这一句推近一档${b.why.length ? `（${b.why.join(' + ')}）` : ''}` })
      lastEventEnd = item.endSec
      lastEventStart = item.startSec
    }
  }

  // ── 素材：补节奏那几处也按画面描述配，配不上的列出要什么、素材库里有哪几条可能用得上 ──
  for (const item of items) {
    if (!VISUAL_TECHNIQUES[item.technique].material) continue
    if (!item.assetId) matchMaterial(item)
    if (item.assetId) continue
    // 候选：字面 + 联想（同一类的也列上，让模型看图定）；没看过画面的按文件名 / 文件夹名认
    const ranked = input.materials
      .filter((m) => !usedAssets.has(m.assetId))
      .map((m) => {
        const scored = scoreOf(item.quote, m)
        const literal = m.description ? scored.detail.score : materialMatch(item.quote, m.name)
        const score = (literal + (scored.score - scored.detail.score)) * (m.kind === 'video' ? 1.1 : 1)
        return { m, score, assoc: scored.assoc }
      })
      .sort((a, b) => b.score - a.score)
    item.need = `和「${cut(item.quote, 22)}」对得上的画面（视频优先）`
    const pool = ranked.filter((entry) => entry.score > 0).slice(0, 3)
    const list = pool.length ? pool : ranked.slice(0, 3)
    if (list.length) item.candidates = list.map((entry) => candidateOf(entry.m, entry.score, entry.assoc))
  }

  items.sort((a, b) => a.startSec - b.startSec)
  items.forEach((item, index) => {
    item.n = index + 1
  })

  // ── 节奏体检：最长一段「只有人脸 + 字幕」有多久 ──
  let longestQuiet = 0
  let cursor = beats[0]!.start
  for (const item of items) {
    longestQuiet = Math.max(longestQuiet, item.startSec - cursor)
    cursor = Math.max(cursor, item.endSec)
  }
  longestQuiet = Math.max(longestQuiet, beats[beats.length - 1]!.end - cursor)
  const missing = items.filter((item) => VISUAL_TECHNIQUES[item.technique].material && !item.assetId).length
  if (missing) {
    notes.push(
      hasLibrary
        ? input.materials.some((m) => m.description)
          ? `${missing} 处素材没自动配上（素材库里画面描述和台词对不上）：从 candidates 里挑，或 find_footage / search_web_media 联网找真实的；真实的找不到 / 不能用再 generate_asset。`
          : `${missing} 处要素材，素材库里的 ${input.materials.length} 条还没看过画面：先 inspect_assets 看一遍（只看一次，会记住描述），再重新 plan_visual_edit 就能按内容自动配。`
        : `${missing} 处要素材，素材库里没有可用的画面：先 find_footage / search_web_media 联网找真实的（比喻 / 概念也先搜一次对应的真实画面），` +
        '真实的搜不到或都被水印大面积挡住才 generate_asset 出图；也可以请用户导入自己的素材。'
    )
  }
  const aroll = getTimeline(project)
    .clips.filter((clip: Clip) => clip.hasVideo && beats.some((b) => b.s.hostClipId === clip.id))
    .sort((a: Clip, b: Clip) => a.startFrame - b.startFrame)
  const cuts = aroll.length
  const reframe = person && cuts >= 4 && input.intensity !== 'calm'
  if (reframe) notes.push(`主画面剪成了 ${cuts} 段：落地时剪切点之间交替一远一近两种景别（像双机位），跳剪就不生硬了（apply_visual_edit 默认开，reframe:false 关）。`)

  const lineOf = (b: Beat): VisualPlanResult['beats'][number] => {
    const covering = b.item ?? (b.covered !== undefined ? beats.find((other) => other.i === b.covered)?.item : undefined)
    return {
      时间: formatTimecode(b.s.startFrame, fps),
      原话: cut(b.s.text, 24),
      ...(b.role || b.why.length ? { 线索: [b.role, ...b.why].filter(Boolean).join(' / ') } : {}),
      手法: covering ? `${covering === b.item ? '' : '（续）'}#${covering.n} ${covering.label}` : '原画面'
    }
  }
  const lines = beats.map(lineOf)
  const techniques: Partial<Record<VisualTechnique, number>> = {}
  for (const item of items) techniques[item.technique] = (techniques[item.technique] ?? 0) + 1
  return {
    ok: true,
    items,
    beats: lines.length > 90 ? [...lines.slice(0, 80), { 时间: '…', 原话: `还有 ${lines.length - 80} 句没列（长视频建议用 fromSec / toSec 分段排）`, 手法: '' }] : lines,
    stats: {
      durationSec: round2(total),
      events: items.length,
      longestQuietSec: round2(longestQuiet),
      mediaSharePct: Math.round((mediaSec / total) * 100),
      techniques
    },
    reframe,
    notes
  }
}

/** 把一段时间（时间线秒）按句子找原话：执行时用来回报「这一处落在哪句上」 */
export function quoteAt(ctx: Ctx, startSec: number, endSec: number): string {
  const fps = Math.max(1, ctx.project.fps)
  const hit = sentencesOf(ctx).find((s) => s.startFrame / fps < endSec && startSec < s.endFrame / fps)
  return hit ? cut(hit.text, 24) : ''
}

/** 推近的取景焦点：人脸中心（没有人脸框按口播常见构图） */
export function faceFocus(face: Clip['face']): [number, number] {
  return face ? [round2(face.x + face.w / 2), round2(face.y + face.h * 0.45)] : [0.5, 0.36]
}

/** 推近时的偏移量（同 agentPlanTools.punchOffset，焦点放大后留在原位） */
export function focusOffset(scale: number, focus: [number, number]): { x: number; y: number } {
  return {
    x: Number(((focus[0] - 0.5) * (1 - scale)).toFixed(4)),
    y: Number(((focus[1] - 0.5) * (1 - scale)).toFixed(4))
  }
}

/** 素材格要多大才能把这条素材差不多完整装下（小窗用）：返回宽高（画面比例 0..1） */
export function windowSize(assetW: number, assetH: number, W: number, H: number, portrait: boolean): { w: number; h: number } {
  const aspect = assetW > 0 && assetH > 0 ? assetW / assetH : 16 / 9
  let w = portrait ? 0.46 : 0.34
  let h = (w * W) / aspect / H
  const maxH = portrait ? 0.3 : 0.42
  if (h > maxH) {
    h = maxH
    w = (h * H * aspect) / W
  }
  return { w: round2(clamp(w, 0.18, 0.6)), h: round2(clamp(h, 0.12, 0.6)) }
}

/**
 * 小窗开在哪（左上角，画面比例 0..1）：不压人头（人脸框往上放出头发、往下放出下巴脖子、左右各放一点），
 * 不压字幕区（竖屏下 26%、横屏下 20%）。人脸旁边放得下就放旁边、和人脸同高（像「他手边的东西」）；
 * 竖屏人脸居中旁边放不下，就去头顶留白或下巴下方；都挤就挑压得最少的位置。
 */
export function windowPlace(size: { w: number; h: number }, face: Clip['face'], portrait: boolean): { x: number; y: number } {
  // 没有人脸框按口播常见构图估一个
  const f = face ?? (portrait ? { x: 0.3, y: 0.24, w: 0.4, h: 0.24 } : { x: 0.38, y: 0.16, w: 0.24, h: 0.42 })
  const head = { l: f.x - f.w * 0.15, r: f.x + f.w * 1.15, t: f.y - f.h * 0.35, b: f.y + f.h * 1.1 }
  const captionTop = portrait ? 0.74 : 0.8
  const margin = 0.05
  const faceMidX = f.x + f.w / 2
  const faceMidY = f.y + f.h / 2
  const maxY = 1 - size.h - 0.04
  const xs = [margin, (1 - size.w) / 2, 1 - size.w - margin]
  const ys = [0.08, head.t - size.h - 0.03, faceMidY - size.h / 2, head.b + 0.03, captionTop - size.h - 0.02].map((y) => clamp(y, 0.06, maxY))
  const area = size.w * size.h
  const overlap = (x: number, y: number): number =>
    Math.max(0, Math.min(x + size.w, head.r) - Math.max(x, head.l)) * Math.max(0, Math.min(y + size.h, head.b) - Math.max(y, head.t))
  // 左右取舍只当平手时的偏好：人脸偏一侧就开在对侧，人脸居中就居中（头顶 / 下巴下方时左右对称更稳）
  const faceOff = faceMidX - 0.5
  const sideCost = (x: number): number => {
    const winOff = x + size.w / 2 - 0.5
    if (Math.abs(faceOff) < 0.08) return Math.abs(winOff) < 0.01 ? 0 : 0.03
    return Math.sign(winOff) === Math.sign(faceOff) ? 0.04 : 0
  }
  let best = { x: xs[2], y: ys[0], cost: Number.POSITIVE_INFINITY }
  for (const y of ys) {
    for (const x of xs) {
      const cost =
        (overlap(x, y) / area) * 10 + // 压到人头：重罚
        (Math.max(0, y + size.h - captionTop) / size.h) * 3 + // 压到字幕区
        Math.abs(y + size.h / 2 - faceMidY) * 0.5 + // 离人脸远一点点扣分（小窗和人物有关联）
        sideCost(x)
      if (cost < best.cost) best = { x, y, cost }
    }
  }
  return { x: round2(best.x), y: round2(best.y) }
}
