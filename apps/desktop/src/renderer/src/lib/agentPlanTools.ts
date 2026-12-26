/**
 * 「引号锚定」的一组规划工具：模型说原话 + 语义，代码按词级时间戳算时间、挑组件、排密度。
 *
 * - anchor_quote：原话 → 时间线时间（剪过的片段、跨剪切点都能找；容忍标点和 ASR 错字）
 * - emphasize_keywords：批量给字幕设关键词强调（每条 ≤1 个，全片 ≤40%）
 * - style_subtitles：批量改字幕样式（可以直接套题材预设）
 * - plan_packaging：句子角色 → 包装组件 + 时间 + 避让 + 音效，产出可交给 batch_edit 的 ops
 * - plan_punch_ins：按规则挑推镜时机（倍率错开、间隔 ≥4 s、焦点对人脸）
 *
 * 为什么要这样分工（HyperFrames / video-use 的经验）：模型数时间戳很不准 —— 它会拿转写里的
 * 素材秒数直接当时间线秒数用，剪过几刀之后全错；而「这句话是结论、该放金句卡」这种判断代码做不了。
 * 所以模型只负责「哪句话 + 什么角色 + 什么文案」，时间和排布交给这里。
 *
 * 这个模块只读工程、只产出计划；真正改工程的是 agentTools 里的分支（字幕批量改走 store，
 * 包装 / 推镜交给 batch_edit 或逐个 add_* 工具，保持校验和撤销分组一致）。
 */

import { joinSpeech } from './speechWords'
import { clipEndFrame, getTimeline, type Asset, type Clip, type Project } from '@kb/project-schema'
import { BUILTIN_DOC_CATALOG, FONT_FACES, SUBTITLE_ANIM_PRESETS, isSplitEffect, mg, motionAssetById, motionControls, stickerAssetById, stickerControls } from '@kb/preview-engine'
import { SFX_ASSETS } from './sfxCatalog'
import { formatTimecode } from './time'
import { genrePreset, type GenrePreset } from './genrePresets'
import { keptWordPart } from './packaging'

// ── 词流：时间线上所有带转写的片段，按时间排好的一串词 ──

type Token = {
  text: string
  norm: string
  /** 时间线帧 */
  start: number
  end: number
  clipId: string
  assetId: string
  /** 词和前一个词之间的静音（毫秒，同一素材内才有意义） */
  gapMs: number
}

/** 匹配用的归一化：全角转半角、小写、去掉空白和标点符号 */
export function normalizeForMatch(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
}

function isSpeechClip(clip: Clip, asset: Asset | undefined): asset is Asset {
  if (!asset?.transcript?.words.length) return false
  if (asset.kind !== 'video' && asset.kind !== 'audio') return false
  return clip.hasAudio || clip.hasVideo
}

function buildStream(project: Project, opts: { clipId?: string; assetId?: string } = {}): Token[] {
  const timeline = getTimeline(project)
  const fps = project.fps
  const tokens: Token[] = []
  const seen = new Set<string>()
  for (const clip of timeline.clips) {
    if (opts.clipId && clip.id !== opts.clipId) continue
    const asset = project.assets.find((item) => item.id === clip.assetId)
    if (!isSpeechClip(clip, asset)) continue
    if (opts.assetId && asset.id !== opts.assetId) continue
    // 旁人说的（find_other_speakers 标成 other）不当口播内容：编排的原话锚点、句子都跳过
    const words = (asset.transcript?.words ?? []).filter((w) => w.speaker !== 'other')
    let prevEndMs = -1
    words.forEach((word, index) => {
      // 词有一半以上留在这段里才算（剪点切到词中间时，留下不到一半的那半个词不算），头尾修到片段边界
      const part = keptWordPart(word, clip, fps)
      if (!part) {
        prevEndMs = word.endMs
        return
      }
      const srcStart = Math.max(clip.inFrame, Math.min(clip.outFrame - 1, Math.round((part.startMs / 1000) * fps)))
      const srcEnd = Math.min(clip.outFrame, Math.max(srcStart + 1, Math.round((part.endMs / 1000) * fps)))
      const start = clip.startFrame + (srcStart - clip.inFrame)
      const end = clip.startFrame + (srcEnd - clip.inFrame)
      // 视频片段和它分离出去的音频片段会引用同一份转写：同一个词在同一时刻只算一次
      const key = `${asset.id}:${index}:${start}`
      if (seen.has(key)) return
      seen.add(key)
      tokens.push({
        text: word.word,
        norm: normalizeForMatch(word.word),
        start,
        end,
        clipId: clip.id,
        assetId: asset.id,
        gapMs: prevEndMs < 0 ? 0 : Math.max(0, word.startMs - prevEndMs)
      })
      prevEndMs = word.endMs
    })
  }
  tokens.sort((a, b) => a.start - b.start || a.clipId.localeCompare(b.clipId))
  return tokens
}

/**
 * 时间线上 [fromSec, toSec) 里说的每一个词（时间线秒，按时间排好）：动态文字（make_kinetic_scene）整段口播跟着词出字用。
 * gapMs = 和前一个词之间的静音（断句用）。没给范围 = 整条时间线。
 */
export function transcriptWords(
  project: Project,
  fromSec?: number,
  toSec?: number
): Array<{ text: string; startSec: number; endSec: number; gapMs: number }> {
  const fps = project.fps
  const lo = fromSec !== undefined ? fromSec * fps : -Infinity
  const hi = toSec !== undefined ? toSec * fps : Infinity
  return buildStream(project)
    .filter((t) => t.start >= lo - 1e-6 && t.start < hi)
    .map((t) => ({ text: t.text, startSec: t.start / fps, endSec: t.end / fps, gapMs: t.gapMs }))
}

type Stream = { tokens: Token[]; joined: string; charToken: number[] }

function indexStream(tokens: Token[]): Stream {
  const charToken: number[] = []
  let joined = ''
  tokens.forEach((token, index) => {
    joined += token.norm
    for (let i = 0; i < token.norm.length; i += 1) charToken.push(index)
  })
  return { tokens, joined, charToken }
}

type RawMatch = { from: number; to: number; distance: number }

/** 精确子串，找不到再做近似子串匹配（Sellers 算法：编辑距离，起点任意） */
function findMatches(stream: Stream, quote: string): { matches: RawMatch[]; qlen: number } {
  const q = normalizeForMatch(quote).slice(0, 80)
  const S = stream.joined
  if (q.length < 2 || !S.length) return { matches: [], qlen: q.length }
  const exact: RawMatch[] = []
  for (let pos = S.indexOf(q); pos >= 0 && exact.length < 20; pos = S.indexOf(q, pos + 1)) {
    exact.push({ from: stream.charToken[pos] ?? 0, to: stream.charToken[pos + q.length - 1] ?? 0, distance: 0 })
  }
  if (exact.length) return { matches: dedupe(exact), qlen: q.length }
  const m = q.length
  const n = S.length
  const limit = Math.max(1, Math.floor(m * 0.28))
  let prev = new Int32Array(n + 1)
  let prevStart = new Int32Array(n + 1)
  let cur = new Int32Array(n + 1)
  let curStart = new Int32Array(n + 1)
  for (let j = 0; j <= n; j += 1) prevStart[j] = j
  for (let i = 1; i <= m; i += 1) {
    cur[0] = i
    curStart[0] = 0
    const qc = q.charCodeAt(i - 1)
    for (let j = 1; j <= n; j += 1) {
      const diag = (prev[j - 1] ?? 0) + (qc === S.charCodeAt(j - 1) ? 0 : 1)
      const up = (prev[j] ?? 0) + 1
      const left = (cur[j - 1] ?? 0) + 1
      if (diag <= up && diag <= left) {
        cur[j] = diag
        curStart[j] = prevStart[j - 1] ?? 0
      } else if (up <= left) {
        cur[j] = up
        curStart[j] = prevStart[j] ?? 0
      } else {
        cur[j] = left
        curStart[j] = curStart[j - 1] ?? 0
      }
    }
    ;[prev, cur] = [cur, prev]
      ;[prevStart, curStart] = [curStart, prevStart]
  }
  const found: RawMatch[] = []
  for (let j = 1; j <= n; j += 1) {
    const d = prev[j] ?? m
    if (d > limit) continue
    // 只留局部最优（下一个位置更好就跳过）
    if (j < n && (prev[j + 1] ?? m) < d) continue
    const startChar = Math.min(n - 1, prevStart[j] ?? 0)
    found.push({ from: stream.charToken[startChar] ?? 0, to: stream.charToken[j - 1] ?? 0, distance: d })
  }
  found.sort((a, b) => a.distance - b.distance || a.from - b.from)
  return { matches: dedupe(found).slice(0, 8), qlen: m }
}

function dedupe(list: RawMatch[]): RawMatch[] {
  const out: RawMatch[] = []
  for (const item of list) {
    if (out.some((other) => item.from <= other.to && other.from <= item.to)) continue
    out.push(item)
  }
  return out.sort((a, b) => a.from - b.from)
}

export type Anchor = {
  quote: string
  /** 词流里实际对上的原文 */
  matched: string
  score: number
  startFrame: number
  endFrame: number
  /** 起点所在的片段（add_motion 的 clipId） */
  hostClipId: string
  /** 跨剪切点时分几段 */
  segments: Array<{ clipId: string; startFrame: number; endFrame: number }>
  /** 同一句话在别处还出现了几次 */
  others: number
  firstToken: number
  lastToken: number
}

export type AnchorOptions = {
  clipId?: string
  assetId?: string
  /** 只找这个时间线秒数之后的 */
  afterSec?: number
  /** 第几次出现（从 1 开始） */
  occurrence?: number
  /** 一组原话按顺序出现：后一句优先在前一句之后找 */
  sequential?: boolean
}

type AnchorContext = { project: Project; stream: Stream }

export function anchorContext(project: Project, opts: { clipId?: string; assetId?: string } = {}): AnchorContext {
  return { project, stream: indexStream(buildStream(project, opts)) }
}

export function anchorQuotes(
  ctx: AnchorContext,
  quotes: string[],
  opts: AnchorOptions = {}
): Array<Anchor | { quote: string; error: string }> {
  const { stream, project } = ctx
  const fps = project.fps
  const out: Array<Anchor | { quote: string; error: string }> = []
  let floor = opts.afterSec !== undefined ? Math.round(opts.afterSec * fps) : -1
  for (const quote of quotes) {
    if (!stream.tokens.length) {
      out.push({ quote, error: '时间线上没有带词级转写的口播片段：先 transcribe_media' })
      continue
    }
    const { matches, qlen } = findMatches(stream, quote)
    if (!matches.length) {
      out.push({ quote, error: qlen < 2 ? '原话太短（至少 2 个字）' : '转写里找不到这句话（换一种说法，或者给短一点、更有特征的原话）' })
      continue
    }
    let chosen: RawMatch | undefined
    if (opts.occurrence && opts.occurrence > 0) chosen = matches[opts.occurrence - 1]
    if (!chosen && floor >= 0) chosen = matches.find((item) => (stream.tokens[item.from]?.start ?? 0) >= floor)
    chosen = chosen ?? matches[0]
    if (!chosen) {
      out.push({ quote, error: '找不到' })
      continue
    }
    const first = stream.tokens[chosen.from]
    const last = stream.tokens[chosen.to]
    if (!first || !last) {
      out.push({ quote, error: '找不到' })
      continue
    }
    const segments: Anchor['segments'] = []
    for (let i = chosen.from; i <= chosen.to; i += 1) {
      const token = stream.tokens[i]
      if (!token) continue
      const tail = segments[segments.length - 1]
      if (tail && tail.clipId === token.clipId) tail.endFrame = Math.max(tail.endFrame, token.end)
      else segments.push({ clipId: token.clipId, startFrame: token.start, endFrame: token.end })
    }
    out.push({
      quote,
      matched: joinSpeech(stream.tokens.slice(chosen.from, chosen.to + 1).map((item) => item.text)),
      score: Math.max(0, 1 - chosen.distance / Math.max(1, qlen)),
      startFrame: first.start,
      endFrame: Math.max(first.start + 1, last.end),
      hostClipId: first.clipId,
      segments,
      others: matches.length - 1,
      firstToken: chosen.from,
      lastToken: chosen.to
    })
    if (opts.sequential) floor = first.start
  }
  return out
}

export function describeAnchor(anchor: Anchor | { quote: string; error: string }, fps: number): Record<string, unknown> {
  if ('error' in anchor) return { quote: anchor.quote, ok: false, message: anchor.error }
  return {
    quote: anchor.quote,
    ok: true,
    原文: anchor.matched,
    匹配: anchor.score >= 0.999 ? '精确' : `近似 ${Math.round(anchor.score * 100)}%`,
    start: formatTimecode(anchor.startFrame, fps),
    end: formatTimecode(anchor.endFrame, fps),
    startSec: Number((anchor.startFrame / fps).toFixed(2)),
    endSec: Number((anchor.endFrame / fps).toFixed(2)),
    startFrame: anchor.startFrame,
    endFrame: anchor.endFrame,
    hostClipId: anchor.hostClipId,
    ...(anchor.segments.length > 1 ? { 跨剪切点: anchor.segments.length } : {}),
    ...(anchor.others ? { 别处还出现: anchor.others, 提示: '要的是另一处就传 occurrence 或 afterSec' } : {})
  }
}

// ── 句子：词流按停顿 / 标点 / 长度切成句 ──

export type Sentence = { text: string; startFrame: number; endFrame: number; hostClipId: string; gapBeforeMs: number }

export function sentencesOf(ctx: AnchorContext): Sentence[] {
  const out: Sentence[] = []
  const tokens = ctx.stream.tokens
  let buf: Token[] = []
  const flush = (): void => {
    const first = buf[0]
    const last = buf[buf.length - 1]
    if (first && last) {
      const text = joinSpeech(buf.map((item) => item.text))
      if (normalizeForMatch(text).length >= 2) {
        out.push({ text, startFrame: first.start, endFrame: last.end, hostClipId: first.clipId, gapBeforeMs: first.gapMs })
      }
    }
    buf = []
  }
  for (const token of tokens) {
    const len = normalizeForMatch(buf.map((item) => item.text).join('')).length
    const prev = buf[buf.length - 1]
    const jump = prev && (token.clipId !== prev.clipId || token.start - prev.end > 2)
    const lineLimit = prev && /[a-z]/i.test(prev.text) ? 54 : 28
    if (buf.length && (token.gapMs >= 400 || (jump && token.gapMs >= 200) ||
      (len >= lineLimit && token.norm && !/^['’]/u.test(token.text)))) flush()
    buf.push(token)
    if ((/[。！？!?；;]$/.test(token.text) ||
      (/\.$/.test(token.text) && /[a-z]{2}/i.test(token.text + (prev?.text ?? '')))) && len >= 4) flush()
  }
  flush()
  return out
}

// ── 关键词 / 强调线索 ──

const MONEY_PERCENT = /[¥￥$]?\d+(?:\.\d+)?\s*(?:%|％|万元|亿元|万|亿|元|块|美元|刀)|百分之[零一二三四五六七八九十百千点两\d.]+/
const NUMBER_UNIT = /\d+(?:\.\d+)?\s*(?:倍|个|天|年|个月|月|周|小时|分钟|秒|次|步|点|件|款|斤|公斤|kg|cm|mm|米|岁|分|层|套|平|平米|㎡)/i
/**
 * 中文数字 + 单位；「分」歧义太大（百分之、分钟、分享）不收，「第 N 步」这种序数单独处理。
 * 单独的「一 / 两」+ 量词（一个坑、一次、两个人）在口语里基本是冠词，不是数据：必须是三以上、或者一百 / 两千这种带位数的才算
 *（「两倍」例外，倍数本身就是数据）。
 */
const CN_NUMBER_UNIT = /(?<![第一二三四五六七八九十百千万两])(?:(?:[二三四五六七八九十]|[一两][十百千万])[一二三四五六七八九十百千万两]*(?:倍|个|天|年|个月|周|小时|分钟|次|步|点|件|款|斤|岁|层|套)|两倍)/
const ORDINAL = /第[一二三四五六七八九十\d]+[步点条个招种件次]/
const QUOTED = /[「“"《【]([^」”"》】]{2,10})[」”"》】]/
const ACRONYM = /\b[A-Z][A-Z0-9]{1,}[a-z0-9]*\b/
const EMPHASIS = /(千万别|千万不要|一定要|必须|绝对|唯一|第一|最[好快便贵强重要大小多少难简单]|秘诀|关键|核心|免费|翻倍|暴涨|暴跌|踩雷|避坑)/
const CONTRAST_START = /^(但是|可是|然而|其实|不过|结果|没想到|千万别|千万不要)/
const CONCLUSION = /(所以|总之|总结|一句话|记住|结论|说白了|本质上)/

/** 从一条字幕里自动挑一个最值得强调的词（给不出来就返回 null） */
export function autoKeyword(text: string): { keyword: string; score: number; why: string } | null {
  const tries: Array<[RegExp, number, string]> = [
    [MONEY_PERCENT, 5, '金额 / 百分比'],
    [NUMBER_UNIT, 4, '数字 + 单位'],
    [CN_NUMBER_UNIT, 4, '数字 + 单位'],
    [ORDINAL, 3, '序号'],
    [QUOTED, 3, '引号里的词'],
    [EMPHASIS, 3, '强调词'],
    [ACRONYM, 2, '英文缩写 / 品牌']
  ]
  for (const [re, score, why] of tries) {
    const hit = re.exec(text)
    if (!hit) continue
    const keyword = (hit[1] ?? hit[0]).trim()
    if (keyword.length >= 1 && keyword.length <= 10) return { keyword, score, why }
  }
  return null
}

/**
 * 英文口播的强调线索。2026-12-06 豆包剪一条英文招聘口播：上面这几条全是中文的词，一句都对不上，
 * 推镜规划直接回「没有合适的推镜位置」。外语素材越来越多（人物聚焦 风格26 起的样片片源就是英文），补一份英文的。
 */
const EN_NUMBER =
  /(?:[$€£¥]\s?\d|\b\d[\d,.]*\s*(?:%|percent\b|k\b|m\b|million\b|billion\b|thousand\b|x\b|times\b|years?\b|months?\b|weeks?\b|days?\b|hours?\b|minutes?\b|dollars?\b|bucks\b|followers\b|subscribers\b|views\b)|\b(?:six|seven|eight|nine)-figure\b|\b(?:two|three|four|five|six|seven|eight|nine|ten|twenty|fifty|hundred|thousand|million|billion)\s+(?:times|percent|years|dollars|million|billion)\b)/i
const EN_CONTRAST_START = /^(?:but|however|actually|instead|yet|still|although|the truth is|here'?s the thing|the problem is)\b/i
const EN_CONCLUSION = /(?:^so\b|\bthat'?s why\b|\bin short\b|\bbottom line\b|\bthe point is\b|\bremember\b|\bwhich means\b|\bat the end of the day\b)/i
const EN_EMPHASIS = /\b(?:never|always|must|only|best|worst|most|biggest|huge|insane|crazy|secret|key|free|important|guaranteed|absolutely|incredible|number one)\b/i
const EN_QUESTION = /^(?:why|how|what if|what's|who)\b/i

/** 强调线索分（推镜 / 自动包装 / 画面设计挑时机用） */
export function emphasisScore(text: string, gapBeforeMs: number): { score: number; why: string[] } {
  const why: string[] = []
  let score = 0
  if (MONEY_PERCENT.test(text) || NUMBER_UNIT.test(text) || CN_NUMBER_UNIT.test(text) || EN_NUMBER.test(text)) {
    score += 3
    why.push('数字')
  }
  if (CONTRAST_START.test(text) || EN_CONTRAST_START.test(text)) {
    score += 3
    why.push('转折')
  }
  if (CONCLUSION.test(text) || EN_CONCLUSION.test(text)) {
    score += 2
    why.push('结论')
  }
  if (EMPHASIS.test(text) || EN_EMPHASIS.test(text)) {
    score += 2
    why.push('强调词')
  }
  if (/[？?]$|为什么|怎么|凭什么/.test(text) || EN_QUESTION.test(text)) {
    score += 1
    why.push('提问')
  }
  if (gapBeforeMs >= 400) {
    score += 1
    why.push('前面有停顿')
  }
  return { score, why }
}

// ── 字幕 ──

export type SubtitleItem = { clip: Clip; text: string }

export function subtitleItems(project: Project, filter: { clipIds?: string[]; trackId?: string } = {}): SubtitleItem[] {
  const timeline = getTimeline(project)
  const ids = filter.clipIds?.length ? new Set(filter.clipIds) : null
  const out: SubtitleItem[] = []
  for (const clip of timeline.clips) {
    const asset = project.assets.find((item) => item.id === clip.assetId)
    if (!asset || asset.kind !== 'subtitle') continue
    if (ids && !ids.has(clip.id)) continue
    if (filter.trackId && clip.trackId !== filter.trackId) continue
    out.push({ clip, text: asset.name })
  }
  return out.sort((a, b) => a.clip.startFrame - b.clip.startFrame)
}

export const SUBTITLE_STYLE_IDS = [
  'default', 'outline', 'bar', 'block', 'pop', 'shadow', 'gradient', 'neon', 'card', 'underline', 'minimal', 'vhs', 'pill', 'glass'
] as const
/** 和字幕窗口同一份注册表（preview-engine/subtitleAnims.ts），新增动画不用再改这里 */
export const SUBTITLE_ANIM_IDS: readonly string[] = SUBTITLE_ANIM_PRESETS.map((item) => item.id)
const ACCENT_MODES = ['color', 'scale', 'block', 'underline']
const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$/i

type ParamRule =
  | { kind: 'enum'; values: readonly string[] }
  | { kind: 'color' }
  | { kind: 'number'; min: number; max: number }
  | { kind: 'bool' }
  | { kind: 'text'; max: number }

const SUBTITLE_PARAM_RULES: Record<string, ParamRule> = {
  style: { kind: 'enum', values: SUBTITLE_STYLE_IDS },
  anim: { kind: 'enum', values: SUBTITLE_ANIM_IDS },
  accentMode: { kind: 'enum', values: ACCENT_MODES },
  ease: { kind: 'enum', values: ['ease', 'linear', 'easeIn', 'easeOut', 'easeInOut', 'easeOutBack', 'spring'] },
  outMode: { kind: 'enum', values: ['fade', 'none', 'same', 'reverse', 'cut'] },
  align: { kind: 'enum', values: ['left', 'center', 'right'] },
  font: { kind: 'enum', values: FONT_FACES.map((item) => item.key) },
  color: { kind: 'color' },
  accentColor: { kind: 'color' },
  blockTextColor: { kind:'color' },
  strokeColor: { kind: 'color' },
  bgColor: { kind: 'color' },
  glowColor: { kind: 'color' },
  shadowColor: { kind: 'color' },
  secondColor: { kind: 'color' },
  // 鼠标选中（selectHi）的选中框颜色
  selectColor: { kind: 'color' },
  strokeWidth: { kind: 'number', min: 0, max: 0.6 },
  weight: { kind: 'number', min: 100, max: 900 },
  y: { kind: 'number', min: 0.05, max: 0.95 },
  x: { kind: 'number', min: 0.05, max: 0.95 },
  scale: { kind: 'number', min: 0.4, max: 2.5 },
  accentScale: { kind: 'number', min: 1, max: 1.6 },
  bgOpacity: { kind: 'number', min: 0, max: 1 },
  bgRadius: { kind: 'number', min: 0, max: 1 },
  bgPad: { kind: 'number', min: 0, max: 1.5 },
  glow: { kind: 'number', min: 0, max: 1.5 },
  shadowY: { kind: 'number', min: 0, max: 0.4 },
  shadowBlur: { kind: 'number', min: 0, max: 1.5 },
  lineHeight: { kind: 'number', min: 0.9, max: 2 },
  letterSpacing: { kind: 'number', min: -0.1, max: 0.5 },
  maxWidth: { kind: 'number', min: 0.3, max: 1 },
  subStartOpacity: { kind: 'number', min: 0, max: 1 },
  animSec: { kind: 'number', min: 0.05, max: 2 },
  outSec: { kind: 'number', min: 0, max: 2 },
  italic: { kind: 'bool' },
  wordWrap: { kind: 'bool' },
  cursor: { kind: 'bool' }
}

export function validateSubtitleParams(raw: Record<string, unknown>): {
  patch: Record<string, string | number | boolean>
  rejected: string[]
  clamped: string[]
} {
  const patch: Record<string, string | number | boolean> = {}
  const rejected: string[] = []
  const clamped: string[] = []
  for (const [key, value] of Object.entries(raw)) {
    const rule = SUBTITLE_PARAM_RULES[key]
    if (!rule) {
      rejected.push(`${key}（不是字幕样式参数${key === 'keyword' ? '；关键词用 emphasize_keywords' : ''}）`)
      continue
    }
    if (rule.kind === 'enum') {
      if (typeof value === 'string' && rule.values.includes(value)) patch[key] = value
      else rejected.push(`${key}=${String(value)}（可选：${rule.values.join(' / ')}）`)
    } else if (rule.kind === 'color') {
      if (typeof value === 'string' && COLOR_RE.test(value.trim())) patch[key] = value.trim()
      else rejected.push(`${key}=${String(value)}（要 #RRGGBB 或 rgba()）`)
    } else if (rule.kind === 'number') {
      const n = typeof value === 'number' ? value : Number(value)
      if (!Number.isFinite(n)) {
        rejected.push(`${key}=${String(value)}（要数字）`)
        continue
      }
      const v = Math.min(rule.max, Math.max(rule.min, n))
      if (v !== n) clamped.push(`${key} ${n} → ${v}`)
      patch[key] = v
    } else if (rule.kind === 'bool') {
      patch[key] = value === true || value === 'true'
    }
  }
  return { patch, rejected, clamped }
}

/**
 * 题材预设里的字幕默认值。
 *
 * 字号（scale）和位置（y）只有填了才落 —— 引擎的字号 ratio 是按**画面高**算的，
 * 横屏 1080 高配出来的字比竖屏 1920 高小四成多，所以横屏题材必须自带这两个值，
 * 不能指望引擎默认。竖屏题材不填，继续走引擎默认（scale 1 / y 0.86）。
 */
export function genreSubtitlePatch(preset: GenrePreset): Record<string, string | number | boolean> {
  return {
    style: preset.subtitle.style,
    anim: preset.subtitle.anim,
    accentMode: preset.subtitle.accentMode,
    color: preset.subtitle.color,
    accentColor: preset.subtitle.accentColor,
    strokeColor: preset.subtitle.strokeColor,
    font: preset.fontKey.body,
    ...(preset.subtitle.scale ? { scale: preset.subtitle.scale } : {}),
    ...(preset.subtitle.y ? { y: preset.subtitle.y } : {})
  }
}

const KEYWORD_ACCENT_KEYS = ['accentMode', 'accentColor', 'accentScale','blockTextColor'] as const

/**
 * 已经用 emphasize_keywords 设过关键词的字幕在用的强调方式（每一项取用得最多的值）；一条都没设过返回 null。
 *
 * style_subtitles 套题材预设时拿它保住关键词强调：2026-10-22 那条片子里模型先用 emphasize_keywords 设了
 * 黄色变色强调（和卡片同色），审片说字幕太低，它调 style_subtitles({ genre, params:{ y } }) 只想挪高一点，
 * 整套预设重新套上，强调被换回了「教育」预设的红底块 —— 成片满屏红块就是这么来的。
 */
export function keywordAccentOf(items: SubtitleItem[]): Partial<Record<(typeof KEYWORD_ACCENT_KEYS)[number], string | number>> | null {
  const marked = items.filter((item) => {
    const keyword = item.clip.subtitle?.params?.keyword
    return typeof keyword === 'string' && keyword.trim().length > 0
  })
  if (!marked.length) return null
  const out: Partial<Record<(typeof KEYWORD_ACCENT_KEYS)[number], string | number>> = {}
  for (const key of KEYWORD_ACCENT_KEYS) {
    const counts = new Map<string | number, number>()
    for (const item of marked) {
      const value = item.clip.subtitle?.params?.[key]
      if (typeof value === 'string' || typeof value === 'number') counts.set(value, (counts.get(value) ?? 0) + 1)
    }
    let best: string | number | undefined
    let most = 0
    for (const [value, count] of counts) {
      if (count > most) {
        best = value
        most = count
      }
    }
    if (best !== undefined) out[key] = best
  }
  return Object.keys(out).length ? out : null
}

/**
 * 题材预设的字幕补丁里，哪些强调项要让位给已有的关键词强调：预设会改、params 没显式写、和已有的不一样。
 * 返回要保留的值（合进补丁里盖掉预设）和一句给模型看的说明；不用保留时返回 null。
 */
export function keepKeywordAccent(
  items: SubtitleItem[],
  presetPatch: Record<string, unknown>,
  explicit: Record<string, unknown>
): { keep: Record<string, string | number>; count: number; note: string } | null {
  const current = keywordAccentOf(items)
  if (!current) return null
  const keep: Record<string, string | number> = {}
  for (const key of KEYWORD_ACCENT_KEYS) {
    const value = current[key]
    if (value === undefined || !(key in presetPatch) || key in explicit || presetPatch[key] === value) continue
    keep[key] = value
  }
  if (!Object.keys(keep).length) return null
  const count = items.filter((item) => {
    const keyword = item.clip.subtitle?.params?.keyword
    return typeof keyword === 'string' && keyword.trim().length > 0
  }).length
  const desc = Object.entries(keep)
    .map(([key, value]) => `${key}=${value}`)
    .join('、')
  return {
    keep,
    count,
    note:
      `${count} 条字幕已经用 emphasize_keywords 设过关键词强调（${desc}），题材预设没有覆盖它，全片字幕都跟着这套强调走；` +
      '真要换强调方式就在 params 里写 accentMode / accentColor'
  }
}

export type KeywordPlan = { clipId: string; text: string; keyword: string; why: string; start: string }

/**
 * 给字幕挑强调词。
 * - keywords：模型给的候选（优先，按长度降序匹配）；auto：没命中候选时用规则挑（数字 / 金额 / 引号词 / 强调词）
 * - 每条最多 1 个；全片强调条数 ≤ maxRatio；连续强调不超过 2 条（避免满屏都在跳）
 */
import {concepts,weakFocus} from './visual/semanticRhythm'
export function planKeywords(
  items: SubtitleItem[],
  opts: { keywords: string[]; auto: boolean; maxRatio: number; replace: boolean; fps: number }
): { plan: KeywordPlan[]; skipped: number } {
  const keywords = [...new Set(opts.keywords.map((item) => item.trim()).filter(Boolean))].sort((a, b) => b.length - a.length)
  type Candidate = { index: number; keyword: string; score: number; why: string }
  const candidates: Candidate[] = []
  const idea=concepts(items.map(it=>it.text))
  items.forEach((item, index) => {
    const existing = String(item.clip.subtitle?.params?.keyword ?? '').trim()
    if (existing && !opts.replace) return
    const lower = item.text.toLowerCase()
    const given = keywords.find((key) => lower.includes(key.toLowerCase()))
    if (given) {
      candidates.push({ index, keyword: given, score: 10 + given.length / 10, why: '指定的关键词' })
      return
    }
    if (!opts.auto) return
    const raw=autoKeyword(item.text)
    const choice=idea(item.text)
    const auto=raw&&!weakFocus(raw.keyword)&&(!choice||raw.score>choice.score)?raw:choice
    if(auto)candidates.push({index,...auto})
  })
  const cap = Math.max(1, Math.floor(items.length * opts.maxRatio))
  const picked = new Set<number>()
  // 会形成「连续三条都在强调」的那一条不选（指定关键词除外）
  const tooDense = (i: number): boolean =>
    (picked.has(i - 1) && picked.has(i - 2)) || (picked.has(i - 1) && picked.has(i + 1)) || (picked.has(i + 1) && picked.has(i + 2))
  // On a long talk, fill the high points across the whole duration before
  // topping up. Sorting ties by transcript index alone exhausts the quota
  // in the first half. User-supplied exact matches remain first.
  const timelineFirst=items[0]?.clip.startFrame??0
  const timelineLength=Math.max(1,(items.at(-1)?.clip.startFrame??0)-timelineFirst+1)
  const sections=opts.auto&&items.length>=28?Math.min(cap,Math.ceil(timelineLength/(opts.fps*15))):1
  const rank=[...candidates].sort((a,b)=>b.score-a.score||a.index-b.index)
  const featured=new Set<number>()
  if(sections>1){
    const slots=new Set<number>()
    for(const c of rank){
      const bucket=Math.floor((items[c.index].clip.startFrame-timelineFirst)*sections/timelineLength)
      if(!slots.has(bucket))featured.add(c.index)
      slots.add(bucket)
    }
  }
  rank.sort((a,b)=>Number(b.score>=10)-Number(a.score>=10)||Number(featured.has(b.index))-Number(featured.has(a.index))||b.score-a.score||a.index-b.index)
  for (const candidate of rank) {
    if (picked.size >= cap) break
    if(candidate.score<10 && (tooDense(candidate.index)||candidates.some(x=>picked.has(x.index)&&
      (Math.abs(items[x.index].clip.startFrame-items[candidate.index].clip.startFrame)<opts.fps*3.1||
       x.keyword===candidate.keyword&&Math.abs(items[x.index].clip.startFrame-items[candidate.index].clip.startFrame)<opts.fps*26))))continue
    picked.add(candidate.index)
  }
  const plan = candidates
    .filter((item) => picked.has(item.index))
    .sort((a, b) => a.index - b.index)
    .map((item) => {
      const sub = items[item.index] as SubtitleItem
      return {
        clipId: sub.clip.id,
        text: sub.text,
        keyword: item.keyword,
        why: item.why,
        start: formatTimecode(sub.clip.startFrame, opts.fps)
      }
    })
  return { plan, skipped: candidates.length - plan.length }
}

// ── 宿主（说话的人）被整屏盖住的时段 ──

export type CoverSpan = { startFrame: number; endFrame: number; kind: 'broll' | 'split' }

/**
 * 宿主画面被盖住的时段（时间线帧，相邻 / 重叠的合并成一段）：上层轨道上的不透明素材（B-roll、图片；透明叠加层、
 * 宿主自己的复制品不算）和分屏效果。
 *
 * 2026-10-22 DeepSeek 那条片子里的两类毛病都出在这里：
 * - 推镜（fx-transform）按句子排，没看这句话是不是在 B-roll 下面 —— 效果作用于它下面的所有画面层，
 *   落在 B-roll 上面那条轨时把 B-roll 也猛推一下（39.2–39.57 s 素材抖了一下才切走），落在下面时白推，
 *   素材一结束只露出 0.5 秒推近的人脸又弹回去；
 * - 「不是平台」重砸卡比 B-roll 结束早 0.43 秒进场，砸在素材里陌生人的脸上，紧跟着就切走。
 */
export function hostCoverSpans(project: Project, hostClipId: string): CoverSpan[] {
  const timeline = getTimeline(project)
  const host = timeline.clips.find((clip) => clip.id === hostClipId)
  if (!host) return []
  const order = new Map(timeline.tracks.map((track, index) => [track.id, index]))
  // 轨道表里查不到（离线自检造的工程没写 tracks）就只认分屏，不猜素材在上还是在下
  const own = order.get(host.trackId)
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]))
  const hostEnd = clipEndFrame(host)
  const raw: CoverSpan[] = []
  for (const clip of timeline.clips) {
    if (clip.id === host.id || clip.hidden) continue
    const start = Math.max(host.startFrame, clip.startFrame)
    const end = Math.min(hostEnd, clipEndFrame(clip))
    if (end <= start) continue
    const lane = order.get(clip.trackId)
    if (clip.effect && isSplitEffect(clip.effect.id)) {
      // 分屏同一条轨也算（同轨时画面层排在效果前面，照样被收进格子）
      if (own === undefined || lane === undefined || lane <= own) raw.push({ startFrame: start, endFrame: end, kind: 'split' })
      continue
    }
    if (clip.motion || clip.effect || clip.sticker || own === undefined || lane === undefined || lane >= own) continue
    if (clip.opacity < 0.95 || clip.assetId === host.assetId) continue
    const asset = assets.get(clip.assetId)
    if (!asset || asset.alpha === true) continue
    if (asset.kind === 'image' || (asset.kind === 'video' && clip.hasVideo)) raw.push({ startFrame: start, endFrame: end, kind: 'broll' })
  }
  raw.sort((a, b) => a.startFrame - b.startFrame)
  const merged: CoverSpan[] = []
  for (const span of raw) {
    const last = merged[merged.length - 1]
    // 接缝处差一两帧的两段素材算连着（中间不会真露出人脸）
    if (last && span.startFrame <= last.endFrame + 1) {
      last.endFrame = Math.max(last.endFrame, span.endFrame)
      if (span.kind === 'split') last.kind = 'split'
    } else merged.push({ ...span })
  }
  return merged
}

/** 卡片进场 / 退场离画面切换不到这么久，就对齐到切点（秒） */
const CUT_SNAP_SEC = 0.8

/**
 * 大组件的进退场对齐画面切换：
 * - 进场落在素材的最后一小段里（素材还有 ≤0.8 s 就切回人脸）→ 等切回来那一刻再进，入场动画不砸在别人的画面上；
 * - 快结束时（剩 ≤0.8 s）素材切进来 → 收在切点上，不跨过切换拖一小截。
 * 跨得多的不动（卡片本来就该压在素材上，liftAboveCovers 会把它挪到素材上面）。
 */
export function snapToCuts(
  startFrame: number,
  endFrame: number,
  covers: CoverSpan[],
  fps: number,
  minFrames: number
): { startFrame: number; endFrame: number; note?: string } {
  const snap = Math.round(CUT_SNAP_SEC * fps)
  let start = startFrame
  let end = endFrame
  const notes: string[] = []
  const under = covers.find((span) => span.startFrame <= start && span.endFrame > start && span.endFrame - start <= snap)
  if (under) {
    const late = under.endFrame - start
    start = under.endFrame
    if (end - start < minFrames) end = start + minFrames
    notes.push(`进场挪到 ${(start / fps).toFixed(2)}s 切回人脸那一刻（原来会先在素材画面上出现 ${(late / fps).toFixed(2)} 秒，紧跟着就切走）`)
  }
  const into = covers.find((span) => span.startFrame > start && span.startFrame < end && end - span.startFrame <= snap && span.startFrame - start >= minFrames)
  if (into) {
    notes.push(`退场收在 ${(into.startFrame / fps).toFixed(2)}s 切去素材那一刻（原来会跨过切点多停 ${((end - into.startFrame) / fps).toFixed(2)} 秒）`)
    end = into.startFrame
  }
  return notes.length ? { startFrame: start, endFrame: end, note: notes.join('；') } : { startFrame: start, endFrame: end }
}

// ── 包装规划 ──

export const PACKAGING_ROLES = [
  'hook', 'question', 'data', 'list', 'step', 'contrast', 'conclusion', 'cta', 'product', 'price', 'warning', 'verdict',
  'person', 'chapter', 'quote', 'time-place', 'compare', 'timeline', 'news', 'chat', 'thought', 'mark', 'tag', 'disclaimer',
  'countdown', 'word', 'series'
] as const
export type PackagingRole = (typeof PACKAGING_ROLES)[number]

const ROLE_COMPONENTS: Record<PackagingRole, string[]> = {
  hook: ['kb-hook-title'],
  question: ['kb-question-card', 'kb-hook-title'],
  data: ['kb-big-number', 'kb-count-up', 'kb-bar-chart', 'kb-sparkline'],
  list: ['kb-checklist', 'kb-item-list', 'kb-step-card'],
  step: ['kb-step-card', 'kb-checklist'],
  contrast: ['kb-but-slam', 'kb-pros-cons'],
  conclusion: ['kb-golden-quote', 'kb-hook-title'],
  cta: ['kb-cta-end', 'kb-follow-pop'],
  product: ['kb-product-card', 'kb-callout-line'],
  price: ['kb-price-tag', 'kb-big-number'],
  warning: ['kb-risk-bar', 'kb-stamp'],
  verdict: ['kb-stamp', 'kb-rating'],
  person: ['kb-lower-third', 'kb-tag-pill'],
  chapter: ['kb-chapter-card', 'kb-progress-bar'],
  quote: ['kb-quote-card', 'kb-golden-quote'],
  'time-place': ['kb-date-stamp', 'kb-tag-pill'],
  compare: ['kb-before-after', 'kb-compare-table', 'kb-pros-cons'],
  timeline: ['kb-timeline', 'kb-step-card'],
  news: ['kb-news-flash', 'kb-quote-card'],
  chat: ['kb-chat-bubbles', 'kb-thought-bubble'],
  thought: ['kb-thought-bubble', 'kb-chat-bubbles'],
  mark: ['kb-mark-circle', 'kb-mark-arrow'],
  tag: ['kb-tag-pill', 'kb-lower-third'],
  disclaimer: ['kb-compliance-badge', 'kb-risk-bar'],
  countdown: ['kb-countdown-ring', 'kb-set-counter'],
  word: ['kb-word-card', 'kb-quote-card'],
  series: ['kb-column-badge', 'kb-chapter-card']
}

const ROLE_SFX: Partial<Record<PackagingRole, string>> = {
  hook: 'whoosh',
  question: 'question',
  data: 'data',
  list: 'click',
  step: 'click',
  contrast: 'shock',
  conclusion: 'ding',
  cta: 'like',
  product: 'sparkle',
  price: 'cash',
  warning: 'alarm',
  verdict: 'stamp',
  person: 'swipe',
  chapter: 'page',
  quote: 'page',
  'time-place': 'type',
  compare: 'whoosh',
  timeline: 'click',
  news: 'type',
  chat: 'notify',
  thought: 'bubble',
  mark: 'pop',
  countdown: 'tick',
  word: 'ding'
}

/** 每种角色的停留时长范围（秒） */
const ROLE_DURATION: Partial<Record<PackagingRole, [number, number]>> = {
  hook: [2, 3.5],
  question: [1.8, 3],
  data: [2, 3.5],
  list: [3, 6],
  step: [2, 4],
  contrast: [1.2, 2],
  conclusion: [2.5, 4.5],
  cta: [3, 6],
  person: [3, 5],
  chapter: [1.5, 2.5],
  quote: [3, 6],
  compare: [2.5, 5],
  timeline: [3, 6],
  news: [3, 5],
  chat: [2.5, 5],
  mark: [1.2, 2.5],
  tag: [1.5, 3],
  // 倒计时的时长由秒数参数决定，这里只是没给秒数时的兜底
  countdown: [3, 10],
  word: [3, 5],
  series: [5, 10]
}

/** 大组件（同屏只放一个）；角标 / 标签 / 圈注这类小件不占这个名额 */
const SMALL_ROLES = new Set<PackagingRole>(['tag', 'mark', 'disclaimer', 'time-place', 'person', 'series', 'countdown'])

export function isPackagingRole(value: unknown): value is PackagingRole {
  return typeof value === 'string' && (PACKAGING_ROLES as readonly string[]).includes(value)
}

/** 「我是 / 我叫 X」式自我介绍 → 名字（取到标点或 10 个字为止）；不是自我介绍返回 null */
export function selfIntroName(text: string): string | null {
  const hit = /^(?:大家好[，,、\s]*|哈喽[，,、\s]*|嗨[，,、\s]*)?(?:我是|我叫)([^，,。！？!?、\s]{1,10})/.exec(text.trim())
  if (!hit) return null
  const name = hit[1].replace(/(啊|呀|哦|呢)$/, '')
  // 「我是说」「我是觉得」不是自我介绍
  if (/^(说|觉得|想|在|不是|真的|因为|这样|那种)/.test(name)) return null
  return name || null
}

const CTA = /(关注|点赞|收藏|评论区|转发|下期|私信|三连)/

/** 按句子内容猜角色（没给 items 时的草稿） */
export function guessRole(text: string, isFirst: boolean): PackagingRole | null {
  // 自我介绍配人物条，哪怕是第一句（开场自报家门时放大字钩子反而不对）
  if (selfIntroName(text)) return 'person'
  if (isFirst) return 'hook'
  if (CTA.test(text)) return 'cta'
  if (/(千万别|千万不要|小心|注意|别买|踩雷|避坑|风险|危险)/.test(text)) return 'warning'
  if (/^(第[一二三四五六七八九十\d]+|首先|其次|然后|最后|一是|二是|三是)/.test(text)) return 'list'
  if (MONEY_PERCENT.test(text) && /(价格|多少钱|只要|才|元|块)/.test(text)) return 'price'
  if (MONEY_PERCENT.test(text) || NUMBER_UNIT.test(text) || CN_NUMBER_UNIT.test(text)) return 'data'
  if (CONTRAST_START.test(text)) return 'contrast'
  if (CONCLUSION.test(text)) return 'conclusion'
  if (/[？?]$|^为什么|^怎么/.test(text)) return 'question'
  return null
}

/** 组件的主文案：从句子里抽一段短的 */
export function shortText(text: string, role: PackagingRole): string {
  const clean = text.replace(/[，。！？、；：,.!?;:\s]+$/g, '').trim()
  if (role === 'person') {
    const name = selfIntroName(clean)
    if (name) return name
  }
  if (role === 'data' || role === 'price') {
    const hit = MONEY_PERCENT.exec(clean) ?? NUMBER_UNIT.exec(clean) ?? CN_NUMBER_UNIT.exec(clean)
    if (hit) return hit[0]
  }
  if (clean.length <= 14) return clean
  // 长句按分句挑一段装得下的，别硬截成「……讲第…」：号召取带「关注 / 点赞」的那一段，其余取最长的一段
  const clauses = clean.split(/[，,；;：:]/).map((part) => part.trim()).filter((part) => part.length >= 2 && part.length <= 14)
  if (role === 'cta') {
    const hit = clauses.find((part) => CTA.test(part))
    if (hit) return hit
  }
  const best = [...clauses].sort((a, b) => b.length - a.length)[0]
  return best && best.length >= 4 ? best : `${clean.slice(0, 13)}…`
}

export type PackagingItemInput = {
  quote: string
  role?: string
  text?: string
  text2?: string
  component?: string
  params?: Record<string, unknown>
  sfx?: string | false
  durationSec?: number
}

export type PackagingPlanEntry = {
  quote: string
  role: PackagingRole
  component: string
  kind: 'motion' | 'sticker'
  hostClipId: string
  startFrame: number
  endFrame: number
  params: Record<string, unknown>
  sfx?: string
  /** 组件自带入场音效（sounds），没另配 add_sfx */
  selfSound?: boolean
  why: string
  /** 还停在组件默认文案的文字参数（参数名 · 标签）：默认文案会原样出现在成片里，落地前要填或清空 */
  todo?: string[]
  /** 程序替它改了什么 / 要它留意什么（对齐切点、金句后半句并进主文案、文案和字幕重复…） */
  notes?: string[]
}

function componentKind(id: string): 'motion' | 'sticker' | null {
  if (motionAssetById(id)) return 'motion'
  if (stickerAssetById(id)) return 'sticker'
  return null
}

function controlsOf(kind: 'motion' | 'sticker', id: string): Array<{ key: string; label?: string; type?: string; default?: unknown }> {
  const motion = motionAssetById(id)
  const sticker = stickerAssetById(id)
  return kind === 'motion' && motion ? motionControls(motion) : sticker ? stickerControls(sticker) : []
}

function controlKeys(kind: 'motion' | 'sticker', id: string): Set<string> {
  return new Set(controlsOf(kind, id).map((item) => item.key))
}

/** 文字参数里没被填的（还是组件自带的示例文案） */
function defaultTextKeys(kind: 'motion' | 'sticker', id: string, params: Record<string, unknown>): string[] {
  return controlsOf(kind, id)
    .filter((item) => item.type === 'text' && params[item.key] === undefined && typeof item.default === 'string' && item.default.trim())
    .map((item) => `${item.key}（${item.label ?? item.key}）`)
}

function pickComponent(role: PackagingRole, preset: GenrePreset | undefined, recent: string[], favorites: ReadonlySet<string>): string | null {
  const options = ROLE_COMPONENTS[role].filter((id) => componentKind(id))
  if (!options.length) return null
  /**
   * 要用收藏时（对话里要求了，或设置里开了「AI 剪辑偏好 · 优先用收藏的内容」，见 favoritePrefs.ts）收藏的排最前，
   * 再是题材推荐的；同一组件相邻连用两次以上就换备选
   */
  const rank = (id: string): number => (favorites.has(id) ? 2 : 0) + (preset?.components.includes(id) ? 1 : 0)
  const ranked = [...options].sort((a, b) => rank(b) - rank(a))
  const tired = (id: string): boolean => recent.slice(-2).filter((item) => item === id).length >= 2
  return ranked.find((id) => !tired(id)) ?? ranked[0] ?? null
}

/**
 * 题材强调色能不能用在这个组件上（null = 保持组件默认色）。
 *
 * - 强调色本身有语义的（REC 红、警示黄、微信绿、快讯红、关注红、印章红）不换
 * - 画在浅色卡片上的，题材色和白底对比不到 3:1（浅黄、米白、纯白）不换 —— 换了卡上的字和色条就看不见了
 * 只动 accent：primary / bg 压在实拍画面上的对比没法保证（见 genrePresets 的说明）。
 */
export function genreAccentFor(id: string, preset: GenrePreset): string | null {
  return accentFor(id, preset.palette.accent)
}

/** 某个强调色能不能用在这个组件上（规则见 genreAccentFor）；builtinOnly = 只动内置 kb- 组件 */
export function accentFor(id: string, accent: string, builtinOnly = false): string | null {
  const info = BUILTIN_DOC_CATALOG.find((item) => item.id === id)
  if (builtinOnly && !info) return null
  if (info?.palette === 'fixed') return null
  // 财经时政动效（fin-*）每个都按用途配好了强调色，还分深 / 浅两种底板（见 finance-doc 技能的配色表）：
  // 一刀切换成题材色会把「原文引用」的红框换成米色，压在白纸上直接看不见。要换色由模型显式传 accent
  if (!info && motionAssetById(id)?.category === 'finance') return null
  if (info?.palette === 'light-card' && mg.color.contrast(accent, '#FFFFFF') < 3) return null
  return accent
}

/**
 * 没给题材时全片统一用的强调色：内置卡片组件最常见的默认强调色（暖黄，压在深色底板和实拍上都跳）。
 *
 * 不统一的后果见 2026-10-22 DeepSeek 那条片子：plan_packaging 没传 genre，每张卡用各自的默认色 ——
 * 钩子黄、转折红 #FF4D4F、金句米色 #E8D3A2、关注卡粉红 #FF4D6D，再加字幕的红底块，一条 70 秒的片子五种强调色。
 */
export const HOUSE_ACCENT = '#FFD23A'

/** 时间线上内置包装（kb-）已经显式用着的强调色，取用得最多的那个；补卡片时跟着前面那批走 */
export function timelineAccent(project: Project): string | null {
  const counts = new Map<string, number>()
  for (const clip of getTimeline(project).clips) {
    const id = clip.motion?.id ?? clip.sticker?.id
    if (!id?.startsWith('kb-')) continue
    if (BUILTIN_DOC_CATALOG.find((item) => item.id === id)?.palette === 'fixed') continue
    const value = (clip.motion?.params ?? clip.sticker?.params ?? {}).accent
    if (typeof value !== 'string' || !COLOR_RE.test(value.trim())) continue
    const key = value.trim().toUpperCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  let best: string | null = null
  let most = 0
  for (const [key, count] of counts) {
    if (count > most) {
      best = key
      most = count
    }
  }
  return best
}

/** 这次规划用的强调色：题材 > 时间线上已经在用的 > 统一默认色 */
export type PlanAccent = { color: string; from: 'genre' | 'timeline' | 'house' }

/** 文案 + 强调色填进组件参数（只填组件真的声明了的键） */
function fillParams(
  kind: 'motion' | 'sticker',
  id: string,
  input: { text?: string; text2?: string; params?: Record<string, unknown> },
  accent: PlanAccent
): Record<string, unknown> {
  const keys = controlKeys(kind, id)
  const out: Record<string, unknown> = {}
  if (input.text && keys.has('text')) out.text = input.text
  // text2 给了空字符串 = 明确不要副文案（不能退回组件的示例文案）
  if (input.text2 !== undefined && keys.has('text2')) out.text2 = input.text2
  // 题材色照旧作用于所有声明了强调色的组件；没给题材时只统一内置 kb- 组件（自定义动效的配色是作者定的）
  const color = accentFor(id, accent.color, accent.from !== 'genre')
  if (color && keys.has('accent')) out.accent = color
  // 模型显式给的参数最后写，盖掉上面的默认
  for (const [key, value] of Object.entries(input.params ?? {})) out[key] = value
  return out
}

/** 金句卡（kb-golden-quote）的 text2 是右下角一行小字署名；以 —— / - / · 开头的才像署名 */
const SIGNATURE_RE = /^[—–\-~·•]/

/** 卡片文案和这句原话（字幕）几乎一字不差：同屏会出现两遍同样的字 */
function echoesSubtitle(text: string, quote: string): boolean {
  const a = normalizeForMatch(text)
  const b = normalizeForMatch(quote)
  if (a.length < 6 || !b) return false
  return a === b || (b.includes(a) && a.length >= b.length * 0.8)
}

export type PackagingPlanResult = {
  plan: PackagingPlanEntry[]
  skipped: Array<{ quote: string; reason: string }>
  ops: Array<Record<string, unknown>>
  /** 没被覆盖的自我介绍 / 号召 / 数据句（见 packagingGaps） */
  gaps: PackagingGap[]
  /** 这批卡片统一用的强调色 */
  accent: PlanAccent
}

export function planPackaging(
  ctx: AnchorContext,
  input: {
    items: PackagingItemInput[]
    genre?: string
    density: 'light' | 'normal' | 'rich'
    withSfx: boolean
    auto: boolean
    /**
     * 要用收藏时收藏的动效 / 贴纸 id（调用方按「AI 剪辑偏好」给，见 favoritePrefs.ts）：同一种用途的备选里排最前。
     * 由调用方传进来，这个文件不读 store（离线自检 plan-tools-check 能直接跑）。
     */
    favorites?: ReadonlySet<string>
  }
): PackagingPlanResult {
  const { project } = ctx
  const fps = project.fps
  const preset = genrePreset(input.genre)
  const favorites = input.favorites ?? new Set<string>()
  const skipped: PackagingPlanResult['skipped'] = []
  const minSpacing = input.density === 'light' ? 6 : input.density === 'rich' ? 2.5 : 3.5
  const timelineEnd = Math.max(0, ...getTimeline(project).clips.map((clip) => clipEndFrame(clip)))
  // 全片一个强调色：题材色 > 前面已经摆上去的卡片在用的 > 统一默认色
  const inherited = preset ? null : timelineAccent(project)
  const accent: PlanAccent = preset
    ? { color: preset.palette.accent, from: 'genre' }
    : inherited
      ? { color: inherited, from: 'timeline' }
      : { color: HOUSE_ACCENT, from: 'house' }
  const coversOf = new Map<string, CoverSpan[]>()
  const coverSpans = (hostClipId: string): CoverSpan[] => {
    let spans = coversOf.get(hostClipId)
    if (!spans) {
      spans = hostCoverSpans(project, hostClipId)
      coversOf.set(hostClipId, spans)
    }
    return spans
  }

  // 1. 待规划的条目：模型给的，或者自动从句子里猜
  let items: PackagingItemInput[] = input.items
  if (!items.length && input.auto) {
    const sentences = sentencesOf(ctx)
    items = sentences.flatMap((sentence, index): PackagingItemInput[] => {
      const role = guessRole(sentence.text, index === 0 && sentence.startFrame < fps * 3)
      if (!role) return []
      const text = shortText(sentence.text, role)
      if (role !== 'person') return [{ quote: sentence.text, role, text }]
      // 人物条的副文案取名字后面那半句（「我是张三，一名健身教练」→「一名健身教练」）；没有就留空，不能露出组件的示例头衔
      const rest = sentence.text
        .slice(sentence.text.indexOf(text) + text.length)
        .replace(/^[，,、\s]+|[，,。！？!?\s]+$/g, '')
      return [{ quote: sentence.text, role, text, text2: rest.length >= 2 && rest.length <= 18 ? rest : '' }]
    })
  }

  // 2. 锚定时间（按顺序：后一句在前一句之后找）
  const anchors = anchorQuotes(
    ctx,
    items.map((item) => item.quote),
    { sequential: true }
  )

  // 3. 逐条定组件、时间、参数
  type Draft = PackagingPlanEntry & { priority: number; small: boolean }
  const drafts: Draft[] = []
  const recent: string[] = []
  items.forEach((item, index) => {
    let anchor = anchors[index]
    if ((!anchor || 'error' in anchor) && item.role === 'disclaimer') {
      // 免责 / 合规角标不跟某句话走（「不构成投资建议」本来就不在口播里）：挂在第一段口播上，从开头开始
      const first = ctx.stream.tokens[0]
      const host = getTimeline(project).clips.find((clip) => clip.id === first?.clipId) ?? getTimeline(project).clips.find((clip) => clip.hasVideo)
      if (host) {
        anchor = {
          quote: item.quote,
          matched: item.text || item.quote,
          score: 1,
          startFrame: host.startFrame,
          endFrame: host.startFrame + Math.round(3 * fps),
          hostClipId: host.id,
          segments: [],
          others: 0,
          firstToken: 0,
          lastToken: 0
        }
      }
    }
    if (!anchor || 'error' in anchor) {
      skipped.push({ quote: item.quote, reason: anchor && 'error' in anchor ? anchor.error : '找不到' })
      return
    }
    const role: PackagingRole = isPackagingRole(item.role) ? item.role : guessRole(anchor.matched, false) ?? 'tag'
    let component = item.component?.trim() || null
    if (component && !componentKind(component)) {
      skipped.push({ quote: item.quote, reason: `组件「${component}」不存在（list_packaging 查真实 id）` })
      return
    }
    component = component ?? pickComponent(role, preset, recent, favorites)
    if (!component) {
      skipped.push({ quote: item.quote, reason: `组件库里没有适合「${role}」的组件` })
      return
    }
    const kind = componentKind(component) as 'motion' | 'sticker'
    const [minDur, maxDur] = ROLE_DURATION[role] ?? [1.5, 4]
    const lead = Math.round(0.15 * fps)
    let startFrame = Math.max(0, anchor.startFrame - lead)
    let endFrame: number
    const givenSecs = Number(item.params?.secs)
    if (role === 'disclaimer') {
      // 免责 / 合规角标：从这句开始一直挂到片尾（财经、法律通常整片常驻）
      startFrame = Math.min(startFrame, Math.round(0.5 * fps))
      endFrame = Math.max(startFrame + Math.round(3 * fps), timelineEnd)
    } else if (component === 'kb-countdown-ring') {
      // 倒计时环按片段时长走完一圈、数字按 secs 秒数到 0：两者必须相等，否则环和数字对不上（没给 secs 用组件默认 10 秒）
      const secs = Number.isFinite(givenSecs) && givenSecs > 0 ? Math.min(120, givenSecs) : 10
      endFrame = startFrame + Math.round(secs * fps)
    } else {
      const wanted = typeof item.durationSec === 'number' ? item.durationSec : (anchor.endFrame - anchor.startFrame) / fps + 0.5
      /**
       * 读得完才算数：入场动画 + 每个字约 0.22 秒（中文短视频的常见阅读速度）。
       * 以前只按角色给范围，12 个字的结论卡也可能只停 1.2 秒，刚出现就走，看着就「赶」。
       * 模型显式给了 durationSec 就听它的。
       */
      const mainText = item.text?.trim() || shortText(anchor.matched, role)
      const chars = [...`${mainText}${item.text2 ?? ''}`.replace(/\s+/g, '')].length
      const readable = typeof item.durationSec === 'number' ? 0 : Math.min(6, 0.8 + chars * 0.22)
      const dur = Math.min(Math.max(maxDur, readable), Math.max(minDur, readable, wanted))
      endFrame = startFrame + Math.round(dur * fps)
    }
    const host = getTimeline(project).clips.find((clip) => clip.id === anchor.hostClipId)
    if (host && startFrame < host.startFrame) startFrame = host.startFrame
    const notes: string[] = []
    // 大组件的进退场对齐 B-roll / 分屏的切点（角标、免责这类常驻小件不管）
    if (!SMALL_ROLES.has(role) && role !== 'disclaimer' && component !== 'kb-countdown-ring') {
      const snapped = snapToCuts(startFrame, endFrame, coverSpans(anchor.hostClipId), fps, Math.round(minDur * fps))
      if (snapped.note) {
        startFrame = snapped.startFrame
        endFrame = snapped.endFrame
        notes.push(snapped.note)
      }
    }
    let text = item.text?.trim() || shortText(anchor.matched, role)
    let text2 = item.text2
    if (component === 'kb-golden-quote') {
      const second = (text2 ?? '').trim()
      if (second && !SIGNATURE_RE.test(second) && !text.includes(second)) {
        // 「选题决定天花板 / 剪辑决定完播率」这种对仗句，后半句塞进 text2 会变成右下角一行灰色小字
        text = `${text}\n${second}`
        text2 = ''
        notes.push(`「${second}」是金句的后半句，已并进主文案换行显示（金句卡的 text2 是右下角的小字署名，不是第二句）`)
      } else if (text2 === undefined) {
        // 不让组件的示例署名「—— 记住这句话」出现在成片里；要署名就显式给 text2
        text2 = ''
      }
    }
    if (!SMALL_ROLES.has(role) && echoesSubtitle(text, anchor.matched)) {
      notes.push('文案和这句原话（字幕）几乎一字不差，同屏会出现两遍同样的字：卡片提炼成关键词 / 数字 / 结构（4–8 字），原话留给字幕')
    }
    // 组件自带声音（入场的 pop / 嗖声在 sounds 里写好、放上时间线自动合成）时不再另配一条：
    // 两个声音叠在同一个入场上就是「杂乱」（2026-12-11 豆包剪的那条里每张卡片都叠了两层）。点名了 sfx 才照放
    const selfSound = Boolean((kind === 'motion' ? motionAssetById(component)?.sounds : stickerAssetById(component)?.sounds)?.length)
    const sfx =
      input.withSfx && item.sfx !== false && (typeof item.sfx === 'string' || !selfSound)
        ? (typeof item.sfx === 'string' ? item.sfx : ROLE_SFX[role])
        : undefined
    const params = fillParams(kind, component, { text, text2, params: item.params }, accent)
    const todo = defaultTextKeys(kind, component, params)
    drafts.push({
      quote: item.quote,
      role,
      component,
      kind,
      hostClipId: anchor.hostClipId,
      startFrame,
      endFrame,
      params,
      ...(sfx && SFX_ASSETS.some((entry) => entry.id === sfx) ? { sfx } : selfSound ? { selfSound: true } : {}),
      ...(todo.length ? { todo } : {}),
      ...(notes.length ? { notes } : {}),
      why: `「${anchor.matched.slice(0, 16)}」→ ${role}${favorites.has(component) ? '（收藏）' : ''}`,
      priority: input.items.length ? 10 : ({ hook: 9, cta: 8, data: 7, warning: 7, list: 6, contrast: 6, conclusion: 6, question: 5, price: 5 } as Record<string, number>)[role] ?? 3,
      small: SMALL_ROLES.has(role)
    })
    recent.push(component)
  })

  // 4a. 选：按优先级挑，大组件起点间隔 ≥ minSpacing（同屏只放一个大组件）
  const selected: Draft[] = []
  for (const draft of [...drafts].sort((a, b) => b.priority - a.priority || a.startFrame - b.startFrame)) {
    const clash = draft.small
      ? undefined
      : selected.find((other) => !other.small && Math.abs(other.startFrame - draft.startFrame) < minSpacing * fps)
    if (clash) {
      skipped.push({ quote: draft.quote, reason: `和「${clash.quote.slice(0, 12)}」离得太近（大组件起点间隔要 ≥${minSpacing}s）` })
      continue
    }
    selected.push(draft)
  }
  selected.sort((a, b) => a.startFrame - b.startFrame)
  // 4b. 排：前一个大组件还没结束、后一个就要出来时，把前一个提前收掉（留 0.2 s 空档）
  const gap = Math.round(0.2 * fps)
  const kept: Draft[] = []
  for (const draft of selected) {
    if (!draft.small) {
      const prev = [...kept].reverse().find((other) => !other.small)
      if (prev && prev.endFrame > draft.startFrame - gap) {
        const newEnd = draft.startFrame - gap
        if (newEnd - prev.startFrame >= Math.round(1.2 * fps)) prev.endFrame = newEnd
        else {
          skipped.push({ quote: draft.quote, reason: `和「${prev.quote.slice(0, 12)}」重叠` })
          continue
        }
      }
    }
    kept.push(draft)
  }

  // 5. 产出 batch_edit 的 ops
  const ops: Array<Record<string, unknown>> = []
  for (const entry of kept) {
    const host = getTimeline(project).clips.find((clip) => clip.id === entry.hostClipId)
    const offset = host ? (entry.startFrame - host.startFrame) / fps : entry.startFrame / fps
    const op: Record<string, unknown> = {
      op: entry.kind === 'motion' ? 'add_motion' : 'add_sticker',
      [entry.kind === 'motion' ? 'motionId' : 'stickerId']: entry.component,
      clipId: entry.hostClipId,
      startOffsetSeconds: Number(Math.max(0, offset).toFixed(2)),
      durationSeconds: Number(((entry.endFrame - entry.startFrame) / fps).toFixed(2))
    }
    if (Object.keys(entry.params).length) op.params = entry.params
    ops.push(op)
    if (entry.sfx) ops.push({ op: 'add_sfx', sfxId: entry.sfx, startSec: Number((entry.startFrame / fps).toFixed(2)), volume: 0.35 })
  }
  const plan = kept.map(({ priority: _p, small: _s, ...rest }) => rest)
  return { plan, skipped, ops, gaps: packagingGaps(ctx, plan), accent }
}

export type PackagingGap = { quote: string; time: string; role: 'person' | 'cta' | 'data'; suggest: string; why: string }

/**
 * 覆盖缺口：最容易漏配、又有专门组件的三类句子，既不在这次的方案里、时间线上那一刻也没有任何包装。
 *
 * 评审只核「摆上去的东西对不对」时，「该摆的东西在不在」永远没人查 —— 开场自报家门没配人物条、
 * 结尾「关注我」没有关注卡，是最常见的两种漏（思路参考开源口播 skill 的语义覆盖检查，只借思路）。
 * 数据句可能很多，只报最显眼的几句；这是提醒，不是每句都必须配。
 */
export function packagingGaps(ctx: AnchorContext, plan: Array<{ startFrame: number; endFrame: number; component?: string }>): PackagingGap[] {
  const fps = Math.max(1, ctx.project.fps)
  const timeline = getTimeline(ctx.project)
  const spans = [
    ...plan.map((entry) => ({ startFrame: entry.startFrame, endFrame: entry.endFrame, component: entry.component ?? '' })),
    ...timeline.clips
      .filter((clip) => clip.motion || clip.sticker)
      .map((clip) => ({ startFrame: clip.startFrame, endFrame: clipEndFrame(clip), component: clip.motion?.id ?? clip.sticker?.id ?? '' }))
  ]
  const pad = Math.round(0.3 * fps)
  const overlapping = (from: number, to: number): string[] =>
    spans.filter((span) => span.startFrame < to + pad && span.endFrame > from - pad).map((span) => span.component)
  // 覆盖要按用途算：开场大字压在自我介绍上，不等于有了人物条
  const PERSON = new Set([...ROLE_COMPONENTS.person, ...ROLE_COMPONENTS.tag])
  const CTA_SET = new Set(ROLE_COMPONENTS.cta)
  /** 字幕里设了关键词强调的时段（数字在字幕里被强调也算画面体现了） */
  const emphasized = timeline.clips
    .filter((clip) => clip.subtitle && typeof clip.subtitle.params?.keyword === 'string' && clip.subtitle.params.keyword)
    .map((clip) => ({ startFrame: clip.startFrame, endFrame: clipEndFrame(clip) }))
  const gaps: PackagingGap[] = []
  const dataGaps: Array<PackagingGap & { score: number }> = []
  for (const sentence of sentencesOf(ctx)) {
    const around = overlapping(sentence.startFrame, sentence.endFrame)
    const time = formatTimecode(sentence.startFrame, fps)
    const quote = sentence.text.length > 24 ? `${sentence.text.slice(0, 23)}…` : sentence.text
    const name = selfIntroName(sentence.text)
    if (name) {
      if (!around.some((id) => PERSON.has(id))) gaps.push({ quote, time, role: 'person', suggest: 'kb-lower-third', why: `自我介绍（${name}）没有人物身份条` })
      continue
    }
    if (CTA.test(sentence.text)) {
      if (!around.some((id) => CTA_SET.has(id))) {
        gaps.push({ quote, time, role: 'cta', suggest: 'kb-cta-end / kb-follow-pop', why: '号召关注 / 点赞 / 收藏，但画面上没有对应的关注卡或按钮' })
      }
      continue
    }
    if (around.length) continue
    if (emphasized.some((span) => span.startFrame < sentence.endFrame && span.endFrame > sentence.startFrame)) continue
    if (MONEY_PERCENT.test(sentence.text) || NUMBER_UNIT.test(sentence.text) || CN_NUMBER_UNIT.test(sentence.text)) {
      const { score } = emphasisScore(sentence.text, sentence.gapBeforeMs)
      dataGaps.push({ quote, time, role: 'data', suggest: 'kb-big-number / kb-count-up / 关键词强调', why: '带单位的数字只在口播里说了，画面没有体现', score })
    }
  }
  const topData = dataGaps.sort((a, b) => b.score - a.score).slice(0, 4).map(({ score: _s, ...rest }) => rest)
  return [...gaps, ...topData].slice(0, 10)
}

// ── 推镜规划 ──

export type PunchPlanEntry = {
  text: string
  hostClipId: string
  startFrame: number
  endFrame: number
  scale: number
  focus: [number, number]
  why: string
}

/** 这些效果本身就在推拉画面：同一时间段已有的话就不再叠推镜 */
const ZOOM_EFFECTS = new Set([
  'fx-transform', 'fx-kenburns', 'fx-zoomin', 'fx-zoomout', 'fx-push', 'fx-punchzoom', 'fx-beatzoom', 'fx-dynazoom',
  'fx-nudgezoom', 'fx-snapzoom', 'fx-crashzoom', 'fx-slowpush', 'fx-breathezoom', 'fx-focuspunch', 'fx-hitzoom',
  'fx-reel-focus', 'fx-reel-parallax'
])

const SCALE_STEPS = [0, 0.08, -0.03, 0.05, 0.02, 0.1, -0.02, 0.06]

export function planPunchIns(
  ctx: AnchorContext,
  input: {
    quotes: string[]
    scale: number
    maxPerMinute: number
    minGapSec: number
    style: 'cut' | 'smooth'
  }
): { plan: PunchPlanEntry[]; skipped: Array<{ text: string; reason: string }> } {
  const { project } = ctx
  const fps = project.fps
  const timeline = getTimeline(project)
  const skipped: Array<{ text: string; reason: string }> = []
  const base = Math.min(1.3, Math.max(1.12, input.scale))
  type Cand = { text: string; hostClipId: string; startFrame: number; endFrame: number; score: number; why: string }
  const cands: Cand[] = []
  if (input.quotes.length) {
    anchorQuotes(ctx, input.quotes, { sequential: true }).forEach((anchor) => {
      if ('error' in anchor) skipped.push({ text: anchor.quote, reason: anchor.error })
      else cands.push({ text: anchor.matched, hostClipId: anchor.hostClipId, startFrame: anchor.startFrame, endFrame: anchor.endFrame, score: 100, why: '指定的原话' })
    })
  }
  const zooms = timeline.clips.filter((clip) => clip.effect && ZOOM_EFFECTS.has(clip.effect.id))
  const total = Math.max(1, (Math.max(0, ...timeline.clips.map((clip) => clipEndFrame(clip))) / fps) / 60)
  const cap = Math.max(1, Math.round(input.maxPerMinute * total))
  if (!input.quotes.length) {
    const scored = sentencesOf(ctx)
      .slice(1) // 开头 3 秒交给钩子包装，不推
      .map((sentence) => ({ sentence, ...emphasisScore(sentence.text, sentence.gapBeforeMs) }))
    for (const { sentence, score, why } of scored) if (score >= 3) cands.push({ ...sentence, score, why: why.join(' + ') })
    /**
     * 强调线索太少（平铺直叙的讲法、线索词没覆盖到的语言）：按「有点线索 / 前面有停顿」补几处节奏推镜，
     * 别整条口播一处都不推（原来这种情况直接回「没有合适的推镜位置」）。补的分数低于真线索，挑的时候排在后面。
     */
    const want = Math.max(1, Math.round(cap * 0.5))
    if (cands.length < want) {
      const extra = scored
        .filter((item) => item.score < 3 && (item.score >= 1 || item.sentence.gapBeforeMs >= 250))
        .sort((a, b) => b.score - a.score || b.sentence.gapBeforeMs - a.sentence.gapBeforeMs)
      for (const item of extra) {
        if (cands.length >= want * 2) break
        cands.push({ ...item.sentence, score: 1 + item.score / 10, why: item.why.length ? `节奏补位（${item.why.join(' + ')}）` : '节奏补位（前面有停顿）' })
      }
    }
  }
  const chosen: Cand[] = []
  for (const cand of [...cands].sort((a, b) => b.score - a.score || a.startFrame - b.startFrame)) {
    if (chosen.length >= cap) {
      skipped.push({ text: cand.text, reason: `超过每分钟 ${input.maxPerMinute} 次的上限` })
      continue
    }
    if (chosen.some((other) => Math.abs(other.startFrame - cand.startFrame) < input.minGapSec * fps)) {
      skipped.push({ text: cand.text, reason: `离上一次推镜不到 ${input.minGapSec}s` })
      continue
    }
    const hold = Math.min(3.5, Math.max(0.8, (cand.endFrame - cand.startFrame) / fps + 0.3))
    let start = Math.max(0, cand.startFrame - 1)
    let end = start + Math.round(hold * fps)
    /**
     * 只推人看得见的那一段：这句话开头压在 B-roll / 分屏下面就从切回人脸那一刻推（从素材切回一个近景，正好接得上），
     * 推到一半素材切进来就收在切点上。剩下不到 0.8 秒就不推 —— 推镜是效果层、作用于它下面所有画面，
     * 跟素材时间重叠时要么白推，要么连 B-roll 一起猛推一下。
     */
    const covers = hostCoverSpans(project, cand.hostClipId)
    for (const span of covers) if (span.startFrame <= start && span.endFrame > start) start = span.endFrame
    for (const span of covers) if (span.startFrame > start && span.startFrame < end) end = span.startFrame
    if (end - start < Math.round(0.8 * fps)) {
      skipped.push({ text: cand.text, reason: '这句话大半压在 B-roll / 分屏下面（人不在画面上），推了看不见，还会连素材一起推' })
      continue
    }
    if (zooms.some((clip) => clip.startFrame < end && clipEndFrame(clip) > start)) {
      skipped.push({ text: cand.text, reason: '这里已经有推拉类效果了' })
      continue
    }
    chosen.push({ ...cand, startFrame: start, endFrame: end })
  }
  chosen.sort((a, b) => a.startFrame - b.startFrame)
  const topScore = Math.max(0, ...chosen.map((item) => item.score))
  let crashUsed = false
  const plan = chosen.map((cand, index) => {
    let scale = Number(Math.min(1.35, Math.max(1.15, base + (SCALE_STEPS[index % SCALE_STEPS.length] ?? 0))).toFixed(2))
    // 全片最强的那一下给一次「猛推」
    if (!crashUsed && cand.score === topScore && cand.score < 100 && chosen.length >= 3) {
      scale = 1.32
      crashUsed = true
    }
    const host = timeline.clips.find((clip) => clip.id === cand.hostClipId)
    const face = host?.face
    const focus: [number, number] = face
      ? [Number((face.x + face.w / 2).toFixed(3)), Number((face.y + face.h * 0.45).toFixed(3))]
      : [0.5, 0.42]
    return { text: cand.text, hostClipId: cand.hostClipId, startFrame: cand.startFrame, endFrame: cand.endFrame, scale, focus, why: cand.why }
  })
  // 相邻倍率一样的错开一点
  for (let i = 1; i < plan.length; i += 1) {
    const prev = plan[i - 1]
    const item = plan[i]
    if (prev && item && Math.abs(prev.scale - item.scale) < 0.015) item.scale = Number(Math.min(1.35, item.scale + 0.04).toFixed(2))
  }
  return { plan, skipped }
}

/** fx-transform 的偏移：让焦点在放大后停在原位（x/y 单位是画面宽高，缩放以画面中心为原点） */
export function punchOffset(scale: number, focus: [number, number]): { x: number; y: number } {
  return {
    x: Number(((focus[0] - 0.5) * (1 - scale)).toFixed(4)),
    y: Number(((focus[1] - 0.5) * (1 - scale)).toFixed(4))
  }
}
