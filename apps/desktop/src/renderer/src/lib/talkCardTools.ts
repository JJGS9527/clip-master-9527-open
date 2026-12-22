/**
 * 卡片式口播（make_talk_cards）：口播 / 讲解类有人出镜的素材 → 一整张纹理底上的圆角卡片，
 * 人像放进卡片里的一个格（遮罩：圆 / 椭圆 / 圆角矩形 / 拱门，按人脸取景；或者抠像，人从形状上沿探出头），
 * 其余的格放重点句、关键词、要点清单、素材、演示动画，字幕在卡片自己的字幕格里。格与格互不重叠。
 *
 * 一条 fx-split-talk-card 效果条盖住整段口播；每一段（状态）用哪个版式、放什么写进隐藏参数 plan，
 * 状态之间的切换就是「占位变化」：旧内容淡出 → 人像格 / 字幕格移动变形到新位置 → 新内容进场。
 * 画面全在预览引擎里画（splitTalkCard.ts，几何在 talkCardLayout.ts），预览和导出同一条管线。
 *
 * 落时间线（一次写进去，一步撤销）：
 * - 效果条放在口播那条轨上面，素材 / 抠像人像在两者之间的轨上；效果条上面原有的画面照常叠在最上层（结果里点名）；
 * - 每段的时间按原话对齐（和 anchor_quote 同一套词级对齐），比原话早 0.3 秒开始换版式，内容在人像停稳后正好说到时进场；
 * - 字幕：这一段时间线上的字幕片段收进方案（文字和时间）后隐藏（还在时间线上，重做时恢复）；没有字幕片段就按转写断句；
 * - 素材：每个素材段在素材轨上交替摆（比这段多留一点给淡出），视频原声静音；视频比这段短就接着从入点再放；
 * - 人脸框：口播片段没标人脸时自动识别写到片段上（人像格按它取景）；
 * - 抠像（person:"cutout"）：MODNet / BiRefNet 把口播这一截抠成透明视频，放在口播上面一条轨（慢，按需开）。
 * 再调一次 = 整段重做：上一次放的素材 / 抠像片段删掉、隐藏的字幕恢复，再按新的方案放；效果条上手调过的样式参数保留。
 */
import {
  clipDurationFrames,
  clipEndFrame,
  clipStreamsForAsset,
  createId,
  getTimeline,
  mapTimeline,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Timeline,
  type Track
} from '@kb/project-schema'
import {
  FACE_SHAPES,
  TALK_CARD_ID,
  TALK_FONT_OPTIONS,
  TALK_GALLERY_MAX,
  TALK_MG_KINDS,
  TALK_REAL_TEXTURES,
  TALK_TEMPLATES,
  TALK_TEXTURE_OPTIONS,
  TALK_THEMES,
  TALK_TOPICS,
  TALK_TOPIC_KEYS,
  TALK_DECORS,
  TALK_DECOR_KEYS,
  TALK_BG_PATTERNS,
  TALK_FRAME_STYLES,
  TALK_GAP_STYLES,
  TALK_FREE_STYLES,
  TALK_BORDER_STYLES,
  talkDecor,
  cardFrame,
  compactEffectParams,
  decodeTalkCardPlan,
  effectAssetById,
  encodeTalkCardPlan,
  pickTemplates,
  previewLog,
  stateGeom,
  talkTemplate,
  type FaceShape,
  type TalkCardCue,
  type TalkCardKind,
  type TalkCardPart,
  type TalkCardPlan,
  type TalkCardState,
  type TalkMgKind,
  type TalkPartKind,
  type TalkPickHint,
  type TalkTopicKey
} from '@kb/preview-engine'
import { useEditor } from '../store'
import { installedModels } from '../../../shared/apiSettings'
import { applyMattingPreferPreset, withPresetMatteEffect } from './presetMatte'
import type { AgentToolResult } from './agentTools'
import { anchorContext, anchorQuotes, autoKeyword, sentencesOf, type Sentence } from './agentPlanTools'
import { projectDirFromFile } from './aiMatting'
import { ensureEffectAsset, laneAbove } from './colorSplitTools'
import { cvDetectFaces } from './cv/cvClient'
import { groupTranscriptPhrases } from './packaging'
import { clamp, fail, json, num, r2, str, type Raw } from './windowBeatKit'

export const TALK_CARD_TOOL_NAMES: ReadonlySet<string> = new Set(['make_talk_cards'])

/** 换版式比原话早多少秒开始：旧内容淡出、人像挪到位，新内容正好在说到那句时进场 */
const LEAD_SEC = 0.3
/** 一个版式至少停多久（再短切换动画会被压得看不清） */
const MIN_STATE_SEC = 1.2
/** 第一段离开头不到这么久就从开头算起；再远就在开头补一段人像大窗 */
const FIRST_SNAP_SEC = 1.5
/** 自动排版时一段至少说多久（几句短句并成一段） */
const AUTO_GROUP_SEC = 2.6

const KIND_ZH: Record<TalkCardKind, string> = { host: '人像大窗', sentence: '重点句', keywords: '关键词', list: '要点清单', media: '素材', mg: '演示动画' }
const MG_ZH: Record<TalkMgKind, string> = {
  steps: '步骤流程',
  counter: '数字滚动',
  bars: '柱状图',
  checklist: '打勾清单',
  compare: '对比',
  quote: '金句',
  timeline: '时间线',
  term: '名词解释',
  headline: '新闻标题卡',
  swatch: '色号色卡',
  tags: '单品价签',
  rating: '评分',
  ring: '百分比环',
  formula: '公式'
}
const MG_LIST = TALK_MG_KINDS.map((k) => `${k} ${MG_ZH[k]}`).join(' / ')
const SHAPE_ZH: Record<FaceShape, string> = { circle: '圆', oval: '椭圆', round: '圆角矩形', arch: '拱门' }
const KIND_ALIAS: Record<string, TalkCardKind> = {
  host: 'host',
  person: 'host',
  人像: 'host',
  sentence: 'sentence',
  重点句: 'sentence',
  关键句: 'sentence',
  keywords: 'keywords',
  keyword: 'keywords',
  关键词: 'keywords',
  list: 'list',
  清单: 'list',
  要点: 'list',
  media: 'media',
  素材: 'media',
  gallery: 'media',
  多图: 'media',
  mg: 'mg',
  动画: 'mg'
}

/** kind 直接写演示动画的名字（kind:"timeline"）也认：等于 kind:"mg" + mg:"timeline" */
const MG_ALIAS: Record<string, TalkMgKind> = {
  ...Object.fromEntries(TALK_MG_KINDS.map((k) => [k, k])),
  时间线: 'timeline',
  名词解释: 'term',
  新闻标题: 'headline',
  标题卡: 'headline',
  色号: 'swatch',
  色卡: 'swatch',
  价签: 'tags',
  价格: 'tags',
  评分: 'rating',
  百分比: 'ring',
  环形图: 'ring',
  公式: 'formula',
  步骤: 'steps',
  数字: 'counter',
  柱状图: 'bars',
  对比: 'compare',
  金句: 'quote'
}

/**
 * 色号 / 配色的名字 → 色值（swatch 没给 value 时按名字配；认不出的用主题里的几种粉棕色轮着顶上）。
 * 长的词先匹配（「雾霾蓝」先于「蓝」）。
 */
const COLOR_WORDS: Array<[string, string]> = (
  [
    ['豆沙', '#b5656b'],
    ['枫叶', '#b5462f'],
    ['番茄', '#d6402a'],
    ['正红', '#c8102e'],
    ['大红', '#d0161f'],
    ['姨妈', '#7b1f2b'],
    ['酒红', '#7a1f2e'],
    ['砖红', '#a4432f'],
    ['奶茶', '#c8a27c'],
    ['焦糖', '#a0612f'],
    ['玫瑰', '#c2456b'],
    ['珊瑚', '#f08070'],
    ['蜜桃', '#f4a28c'],
    ['裸色', '#d4a28c'],
    ['杏色', '#e9b98e'],
    ['驼色', '#b08457'],
    ['燕麦', '#d8c8b0'],
    ['奶白', '#f3ecdf'],
    ['米白', '#efe6d6'],
    ['藏青', '#1f2a44'],
    ['雾霾蓝', '#7d98b3'],
    ['克莱因蓝', '#002fa7'],
    ['橄榄', '#6b7a3a'],
    ['墨绿', '#2f4a3a'],
    ['卡其', '#b8a07e'],
    ['咖啡', '#6f4e37'],
    ['棕', '#8b5a2b'],
    ['粉', '#f2a1b3'],
    ['红', '#c8102e'],
    ['橙', '#e2661f'],
    ['黄', '#e8c547'],
    ['绿', '#4f8a5b'],
    ['蓝', '#3a73b5'],
    ['紫', '#8e5aa8'],
    ['黑', '#1c1c1e'],
    ['白', '#f8f8f6'],
    ['灰', '#9a9a9a']
  ] as Array<[string, string]>
).sort((a, b) => b[0].length - a[0].length)

const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

function colorOfName(name: string): string | null {
  for (const [word, hex] of COLOR_WORDS) if (name.includes(word)) return hex
  return null
}

const isPicture = (a: Asset): boolean => a.kind === 'video' || a.kind === 'image'

function assetByRef(project: Project, ref: string): Asset | undefined {
  return project.assets.find((a) => a.id === ref) ?? project.assets.find((a) => a.name === ref) ?? project.assets.find((a) => a.path === ref)
}

function wordsOf(v: unknown): string[] | undefined {
  const list = Array.isArray(v) ? v.map(str) : str(v) ? str(v).split(/[,，、|/；;\n]+/) : []
  const out = list.map((x) => x.trim()).filter(Boolean).slice(0, 8)
  return out.length ? out : undefined
}

// ── 中文数字（数字滚动要数得起来：「九十九元」→ 99元） ───────────────────

const CN_DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const CN_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }

function cnToNumber(s: string): number | null {
  let total = 0
  let section = 0
  let digit = -1
  for (const ch of s) {
    if (ch in CN_DIGIT) digit = CN_DIGIT[ch]
    else if (ch in CN_UNIT) {
      section += (digit < 0 ? 1 : digit) * CN_UNIT[ch]
      digit = -1
    } else if (ch === '万') {
      section += Math.max(0, digit)
      total += (section || 1) * 10000
      section = 0
      digit = -1
    } else return null
  }
  if (digit >= 0) section += digit
  const n = total + section
  return Number.isFinite(n) ? n : null
}

/** 数字滚动的值：有阿拉伯数字照原样；开头是中文数字的换成阿拉伯数字（后面的单位照留） */
function counterValue(v: string): string | null {
  const s = v.trim()
  if (!s) return null
  if (/\d/.test(s)) return s
  const m = /^([零〇一二两三四五六七八九十百千万]+)(.*)$/u.exec(s)
  const n = m ? cnToNumber(m[1]) : null
  return m && n !== null ? `${n}${m[2]}` : null
}

const MONEY_RE = /(\d+(?:\.\d+)?|[零〇一二两三四五六七八九十百千万]{1,8})\s*(万元|块钱|元|%|％|倍)/u

/** 一句话里的金额 / 百分比 / 倍数（自动排版放数字滚动） */
function moneyOf(text: string): string | null {
  const m = MONEY_RE.exec(text)
  if (!m) return null
  const n = /^\d/.test(m[1]) ? Number(m[1]) : cnToNumber(m[1])
  if (n === null || !Number.isFinite(n) || n <= 0) return null
  if (m[2] === '倍' && n < 2) return null
  const unit = m[2] === '块钱' ? '元' : m[2] === '％' ? '%' : m[2]
  return `${n}${unit}`
}

// ── 自动排版用的句子规律 ──────────────────────────────────────────────

const ORD_RE = /第[一二三四五六七八九十\d]+[步点条个招种件次]/u
const CONTRAST_RE = /^(但是|可是|然而|其实|不过|结果|没想到|千万别|千万不要)/u
const CONCLUDE_RE = /^(所以|总之|总结一下|一句话|记住|说白了|本质上|最后)/u
const CTA_RE = /(关注|点赞|收藏|评论区|下期|转发|三连)/u
const INTRO_RE = /^(我是|大家好|哈喽|你好|嗨)/u

const clean = (s: string): string => s.replace(/\s+/g, '').replace(/[。！？!?；;…]+$/u, '').trim()

/** 卡片上放得下的一句：太长在逗号处截 */
function short(s: string, max = 24): string {
  const t = clean(s)
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const at = Math.max(cut.lastIndexOf('，'), cut.lastIndexOf(','), cut.lastIndexOf('、'))
  return at >= 6 ? cut.slice(0, at) : cut
}

function emphasize(text: string, word: string | undefined): string {
  if (!word || !text.includes(word) || text.includes('**')) return text
  return text.replace(word, `**${word}**`)
}

/** 「第一招，看手腕内侧的血管颜色。」→「看手腕内侧的血管颜色」 */
function listItemOf(s: string): string {
  const body = clean(s).replace(/^第[一二三四五六七八九十\d]+[步点条个招种件次][，,：:、\s]*/u, '')
  return (body.split(/[，,；;。]/u)[0] || body).slice(0, 14)
}

// ── 方案里的一段 ─────────────────────────────────────────────────────

/** 一格里放的内容（主内容格 / 第二格共用） */
type Content = {
  kind: TalkCardKind
  text?: string
  words?: string[]
  /** 素材格的第一张；extra = 多图素材格的其余几张（最多 TALK_GALLERY_MAX - 1） */
  asset?: Asset
  extra?: Asset[]
  inSec?: number
  fit?: 'cover' | 'contain'
  mg?: TalkMgKind
  value?: string
  label?: string
}

type Spec = Content & {
  /** 第几段（报告用；0 = 工具补的） */
  no: number
  quote?: string
  /** 时间线帧 */
  at?: number
  layout?: string
  shape?: FaceShape
  /** 第二格（两格版式：头像标题栏 / 新闻播报 / 双格 / 三明治）放的东西 */
  second?: Content & { kind: TalkPartKind }
  matched?: string
  note?: string
}

/** 素材格里的几张素材（第一张 + 多图的其余几张） */
const picturesOf = (c: Content | undefined): Asset[] => (c?.kind === 'media' && c.asset ? [c.asset, ...(c.extra ?? [])] : [])

/** "4.5,4,5" / "30、60、90" → 数字；空串、认不出的项不算（空的 value 不会变成一个 0） */
const numList = (v: string): number[] =>
  v
    .split(/[,，、|\s/]+/)
    .map((x) => x.trim().replace(/[%％分]$/u, ''))
    .filter(Boolean)
    .map(Number)
    .filter((x) => Number.isFinite(x))

/**
 * 一格里的内容（主内容 / 第二格）：kind + text / words / asset / assets / mg / value / label。
 * 有错就 bad(…) 并返回 null。allowQuote = 这一段给了 quote（重点句 / 金句可以不写 text，用原话）。
 */
function parseContent(o: Raw, project: Project, hostAssets: Set<string>, bad: (m: string) => void, opts: { allowQuote: boolean; second: boolean }): Content | null {
  const kindRaw = str(o.kind).toLowerCase()
  const words = wordsOf(o.words ?? o.keywords ?? o.items ?? o.labels)
  const text = str(o.text ?? o.title)
  const assetRefs = Array.isArray(o.assets) ? (o.assets as unknown[]).map(str).filter(Boolean) : []
  const assetRef = str(o.asset ?? o.assetId)
  const refs = [...new Set([...(assetRef ? [assetRef] : []), ...assetRefs])]
  let mgRaw = str(o.mg).toLowerCase()
  const value = str(o.value)
  let kind: TalkCardKind | undefined = kindRaw ? KIND_ALIAS[kindRaw] : undefined
  if (kindRaw && !kind && MG_ALIAS[kindRaw]) {
    kind = 'mg'
    mgRaw = MG_ALIAS[kindRaw]
  }
  if (kindRaw && !kind) {
    bad(`kind「${kindRaw}」不认识（host / sentence / keywords / list / media / mg，或者直接写演示动画名：${TALK_MG_KINDS.join(' / ')}）`)
    return null
  }
  if (!kind) kind = refs.length ? 'media' : mgRaw ? 'mg' : words?.length && !text ? 'keywords' : text || opts.allowQuote ? 'sentence' : 'host'
  if (opts.second && kind === 'host') {
    bad('第二格不能放人像大窗（host）')
    return null
  }
  const c: Content = { kind }
  if (typeof o.label === 'string') c.label = o.label.trim().slice(0, 20)
  switch (kind) {
    case 'host':
      break
    case 'sentence':
      if (!text && !opts.allowQuote) {
        bad('重点句要给 text（可以用 **字** 标强调）')
        return null
      }
      if (text) c.text = text
      if (words?.length) c.words = words.slice(0, 4)
      break
    case 'keywords':
      if (!words?.length) {
        bad('关键词要给 words（1–6 个词）')
        return null
      }
      c.words = words.slice(0, 6)
      break
    case 'list':
      if (!words?.length) {
        bad('要点清单要给 words（每条一项，最多 6 条）')
        return null
      }
      c.words = words.slice(0, 6)
      if (text) c.text = text
      break
    case 'media': {
      if (!refs.length) {
        bad('素材格要给 asset（素材 id，list_assets 查）；多图给 assets:[id, id, …]（2–4 张）')
        return null
      }
      if (refs.length > TALK_GALLERY_MAX) {
        bad(`多图素材格最多 ${TALK_GALLERY_MAX} 张（给了 ${refs.length} 张）`)
        return null
      }
      const pics: Asset[] = []
      for (const ref of refs) {
        const asset = assetByRef(project, ref)
        if (!asset) {
          bad(`素材库里没有「${ref}」（list_assets 查 id）`)
          return null
        }
        if (!isPicture(asset)) {
          bad(`「${asset.name}」是${asset.kind === 'audio' ? '音频' : asset.kind}，素材格要视频或图片`)
          return null
        }
        if (hostAssets.has(asset.id)) {
          bad(`「${asset.name}」就是口播本身：素材格放别的视频 / 图片`)
          return null
        }
        pics.push(asset)
      }
      c.asset = pics[0]
      if (pics.length > 1) c.extra = pics.slice(1)
      // 多图：words 是每张图左下角的小标签（「上妆前」「上妆后」）
      if (words?.length) c.words = words.slice(0, TALK_GALLERY_MAX)
      const inSec = num(o.inSec)
      if (inSec !== undefined) c.inSec = Math.max(0, inSec)
      if (o.fit === 'contain' || o.fit === 'cover') c.fit = o.fit
      if (text) c.text = text
      break
    }
    case 'mg': {
      let mg = TALK_MG_KINDS.find((x) => x === mgRaw) ?? MG_ALIAS[mgRaw]
      if (mgRaw && !mg) {
        bad(`mg「${mgRaw}」不认识（${MG_LIST}）`)
        return null
      }
      const guessed: TalkMgKind | undefined = mg ?? (value ? (/[,，、\s]/.test(value) ? 'bars' : 'counter') : words && words.length >= 2 ? 'steps' : text || opts.allowQuote ? 'quote' : undefined)
      if (!guessed) {
        bad(`演示动画要给 mg（${MG_LIST}）`)
        return null
      }
      mg = guessed
      c.mg = mg
      if (text) c.text = text
      if (words?.length) c.words = words.slice(0, 6)
      const fail1 = (m: string): null => {
        bad(m)
        return null
      }
      switch (mg) {
        case 'counter': {
          const v = counterValue(value)
          if (!v) return fail1('数字滚动要给 value（如 "99元"、"3倍"、"85%"）')
          c.value = v
          break
        }
        case 'bars': {
          const nums = numList(value)
          if (nums.length < 2) return fail1('柱状图要给 value（几根柱子的数，如 "30,60,90"），words 写柱子的名字')
          c.value = nums.join(',')
          break
        }
        case 'compare':
          if (!words || words.length < 2) return fail1('对比要给 words:["左边（不对的）","右边（对的）"]')
          break
        case 'steps':
        case 'checklist':
          if (!words || words.length < 2) return fail1(`${MG_ZH[mg]}要给 words（2–5 项）`)
          break
        case 'quote':
          if (!text && !opts.allowQuote) return fail1('金句要给 text')
          break
        case 'timeline': {
          if (!words || words.length < 2) return fail1('时间线要给 words（2–6 个事件，每个写「时间：事件」，如 "1969：阿波罗登月"；或者 value 单独给时间 "1957,1969,2024"）')
          if (value) c.value = value
          break
        }
        case 'term':
          if (!value && !words?.length) return fail1('名词解释要给 value（名词，如 "黑洞"），text 写解释，words 可以给英文名 / 拼音')
          if (!text) return fail1('名词解释要给 text（一两句解释）')
          if (value) c.value = value.slice(0, 20)
          break
        case 'headline':
          if (!text && !opts.allowQuote) return fail1('新闻标题卡要给 text（标题，可以用 **字** 标强调），value 写来源 / 日期（如 "新华社 · 11月4日"），words 写话题标签')
          if (value) c.value = value.slice(0, 30)
          break
        case 'swatch': {
          const hex = value
            .split(/[,，、|\s]+/)
            .map((x) => x.trim())
            .filter(Boolean)
          if (hex.some((x) => !HEX_RE.test(x))) return fail1('色号色卡的 value 要是色值（如 "#b5656b,#d6402a"），也可以不给、按 words 里的颜色名配')
          if (!words?.length && !hex.length) return fail1('色号色卡要给 words（色号名字：豆沙 / 枫叶 / 番茄…），value 可以给色值')
          // 没给色值的按名字配（认不出的用几种粉棕色轮着顶上），一个位置一个色值，不会错位
          const fallback = ['#c2456b', '#d9776a', '#b5838d', '#8e5572', '#e8a598', '#6d4c5c']
          const n = Math.min(6, Math.max(words?.length ?? 0, hex.length))
          c.value = Array.from({ length: n }, (_, i) => hex[i] ?? colorOfName(words?.[i] ?? '') ?? fallback[i % fallback.length]).join(',')
          break
        }
        case 'tags':
          if (!words?.length) return fail1('单品价签要给 words（单品名字），value 写价格（"199,259,399"）')
          if (value) c.value = value
          break
        case 'rating': {
          const nums = numList(value)
          if (!nums.length) return fail1('评分要给 value（一项 "4.8"；几项 "4.5,4,5"，words 写每项的名字），超过 5 分按 10 分制')
          c.value = nums.join(',')
          break
        }
        case 'ring': {
          const m = /(\d+(?:\.\d+)?)/.exec(value)
          if (!m) return fail1('百分比环要给 value（如 "85%"），text 写说明')
          c.value = value.includes('%') || value.includes('％') ? `${m[1]}%` : m[1]
          break
        }
        case 'formula':
          if (!words || words.length < 2) return fail1('公式要给 words（2–4 项，相加的那几样），text 写结果（如 words:["白衬衫","牛仔裤"], text:"通勤风"）')
          break
      }
      break
    }
  }
  return c
}

function parseSections(list: unknown[], project: Project, fps: number, hostAssets: Set<string>, errors: string[]): Spec[] {
  const out: Spec[] = []
  list.forEach((item, k) => {
    const no = k + 1
    const o = item && typeof item === 'object' && !Array.isArray(item) ? (item as Raw) : null
    if (!o) {
      errors.push(`第 ${no} 段：要是一个对象（{ quote, kind, text / words / asset / mg … }）`)
      return
    }
    const bad = (m: string): void => {
      errors.push(`第 ${no} 段：${m}`)
    }
    const quote = str(o.quote)
    // 主内容的 title 字段留给第二格（标题栏）：主内容只读 text
    const main = parseContent({ ...o, title: undefined }, project, hostAssets, bad, { allowQuote: Boolean(quote), second: false })
    if (!main) return
    const spec: Spec = { no, ...main }
    if (quote) spec.quote = quote
    const atSec = num(o.atSec ?? o.startSec)
    if (atSec !== undefined) spec.at = Math.max(0, Math.round(atSec * fps))
    if (!quote && atSec === undefined && k > 0) return bad('要给 quote（这一段从哪句原话开始）或 atSec（时间线第几秒）')
    const layout = str(o.layout ?? o.template)
    if (layout) {
      if (!talkTemplate(layout)) return bad(`layout「${layout}」不认识，能用：${TALK_TEMPLATES.map((t) => t.id).join(' / ')}`)
      spec.layout = layout
    }
    const shape = str(o.shape).toLowerCase()
    if (shape) {
      const sh = FACE_SHAPES.find((x) => x === shape)
      if (!sh) return bad(`shape「${shape}」不认识（circle 圆 / oval 椭圆 / round 圆角矩形 / arch 拱门）`)
      spec.shape = sh
    }
    // 第二格：second:{…}（和主内容一样的字段）；只给 title = 标题栏放这句
    const secondRaw = o.second && typeof o.second === 'object' && !Array.isArray(o.second) ? (o.second as Raw) : null
    const title = str(o.title)
    if (secondRaw) {
      const sec = parseContent(secondRaw, project, hostAssets, (m) => bad(`第二格：${m}`), { allowQuote: false, second: true })
      if (!sec) return
      spec.second = sec as Content & { kind: TalkPartKind }
    } else if (title) spec.second = { kind: 'sentence', text: title.slice(0, 40) }
    if (spec.kind === 'host' && spec.second) return bad('人像大窗（host）没有第二格：second / title 去掉，或者换一种 kind')
    out.push(spec)
  })
  return out
}

/** 句子里的年份（「1969 年」「2019年」）：时政 / 科普 / 财经 / 讲解 / 数码的自动排版里成时间线 */
const YEAR_RE = /((?:1[5-9]|20)\d{2})\s*年/u
/** 下定义的句子（「黑洞是指……」）：科普 / 讲解 / 财经的自动排版里成名词解释 */
const DEF_RE = /^(.{2,8}?)(?:是指|指的是|简单来说就是|简单说就是|说白了就是|又称|也叫做|又叫做)[，,：:\s]*(.{4,})$/u
const TIMELINE_TOPICS: ReadonlySet<TalkTopicKey> = new Set(['news', 'science', 'finance', 'explain', 'tech'])
const TERM_TOPICS: ReadonlySet<TalkTopicKey> = new Set(['science', 'explain', 'finance', 'tech'])
const RING_TOPICS: ReadonlySet<TalkTopicKey> = new Set(['science', 'finance', 'news'])

/**
 * 没给 sections：按转写的句子自动排（钩子句 → 自我介绍放大窗 → 第几招成清单 → 金额成数字滚动 → 转折强调 → 结论金句 → 结尾引导放大窗）；
 * 题材模板再加几条：年份连着讲成时间线、下定义成名词解释、百分比成百分比环；时政 / 财经的素材段配新闻标题，科普 / 讲解 / 数码的素材段配标题栏
 */
function autoSpecs(sentences: Sentence[], fps: number, mats: Asset[], topic: TalkTopicKey = 'talk'): Spec[] {
  type Group = { start: number; end: number; items: Sentence[] }
  const groups: Group[] = []
  const minF = AUTO_GROUP_SEC * fps
  const useYears = TIMELINE_TOPICS.has(topic)
  const useTerms = TERM_TOPICS.has(topic)
  for (const s of sentences) {
    const cur = groups[groups.length - 1]
    const t = clean(s.text)
    const boundary =
      ORD_RE.test(t.slice(0, 6)) ||
      CONTRAST_RE.test(t) ||
      CONCLUDE_RE.test(t) ||
      CTA_RE.test(t) ||
      INTRO_RE.test(t) ||
      Boolean(moneyOf(t)) ||
      (useYears && YEAR_RE.test(t.slice(0, 10))) ||
      (useTerms && DEF_RE.test(t))
    if (!cur || boundary || cur.end - cur.start >= minF) groups.push({ start: s.startFrame, end: s.endFrame, items: [s] })
    else {
      cur.items.push(s)
      cur.end = s.endFrame
    }
  }
  // 太短的尾巴并到前一组
  const tail = groups[groups.length - 1]
  if (groups.length > 1 && tail && tail.end - tail.start < MIN_STATE_SEC * fps && !CTA_RE.test(tail.items.map((x) => x.text).join(''))) {
    const prev = groups[groups.length - 2]
    prev.items.push(...tail.items)
    prev.end = tail.end
    groups.pop()
  }
  const out: Spec[] = []
  const listItems: string[] = []
  const events: string[] = []
  let lastKind: TalkCardKind | null = null
  let sinceMedia = 0
  let matIdx = 0
  groups.forEach((g, i) => {
    const first = clean(g.items[0].text)
    const all = g.items.map((x) => clean(x.text)).join('，')
    const at = Math.max(0, g.start - Math.round(LEAD_SEC * fps))
    let spec: Spec
    const money = moneyOf(all)
    const year = useYears ? YEAR_RE.exec(first.slice(0, 10)) : null
    const def = useTerms ? DEF_RE.exec(first) : null
    if (!year) events.length = 0
    if (CTA_RE.test(all) && i >= groups.length - 2) spec = { no: i + 1, at, kind: 'host' }
    else if (INTRO_RE.test(first)) spec = { no: i + 1, at, kind: 'host' }
    else if (ORD_RE.test(first.slice(0, 6))) {
      listItems.push(listItemOf(first))
      spec = { no: i + 1, at, kind: 'list', words: listItems.slice(-5) }
    } else if (year) {
      // 连着讲年份：每讲一个时间点时间线多一个节点
      const what = short(first.replace(YEAR_RE, '').replace(/^[，,、：:\s]*/u, ''), 12) || short(first, 12)
      events.push(`${year[1]}：${what}`)
      spec = { no: i + 1, at, kind: 'mg', mg: 'timeline', words: events.slice(-5) }
    } else if (def) {
      spec = { no: i + 1, at, kind: 'mg', mg: 'term', value: def[1], text: short(def[2], 30) }
    } else if (money) {
      const said = g.items.find((x) => moneyOf(x.text))?.text ?? first
      spec = money.endsWith('%') && RING_TOPICS.has(topic) && Number.parseFloat(money) <= 100
        ? { no: i + 1, at, kind: 'mg', mg: 'ring', value: money, text: short(said) }
        : { no: i + 1, at, kind: 'mg', mg: 'counter', value: money, text: short(said) }
    } else if (CONCLUDE_RE.test(first)) {
      const body = short(first.replace(CONCLUDE_RE, '').replace(/^[，,：:\s]*(记住)?[，,：:\s]*/u, '')) || short(first)
      spec = { no: i + 1, at, kind: 'mg', mg: 'quote', text: body }
    } else if (mats.length && sinceMedia >= 2) {
      const asset = mats[matIdx % mats.length]
      matIdx += 1
      if (topic === 'news' || topic === 'finance') {
        // 新闻播报：上面素材、下面主播 + 这句当标题
        spec = { no: i + 1, at, kind: 'media', asset, second: { kind: 'sentence', text: emphasize(short(first, 20), autoKeyword(first)?.keyword) } }
      } else if (topic === 'science' || topic === 'explain' || topic === 'tech') {
        spec = { no: i + 1, at, kind: 'media', asset, second: { kind: 'sentence', text: short(first, 16) } }
      } else spec = { no: i + 1, at, kind: 'media', asset, text: short(first, 18) }
    } else if (CONTRAST_RE.test(first)) {
      const word = CONTRAST_RE.exec(first)?.[1]
      spec = { no: i + 1, at, kind: 'sentence', text: emphasize(short(first), word === '但是' || word === '可是' ? autoKeyword(first)?.keyword : word) }
    } else {
      const kws = [...new Set(g.items.map((x) => autoKeyword(x.text)?.keyword).filter((x): x is string => Boolean(x)))]
      if (lastKind === 'sentence' && kws.length >= 2) spec = { no: i + 1, at, kind: 'keywords', words: kws.slice(0, 4) }
      else spec = { no: i + 1, at, kind: 'sentence', text: emphasize(short(first), autoKeyword(first)?.keyword) }
    }
    sinceMedia = spec.kind === 'media' ? 0 : sinceMedia + 1
    lastKind = spec.kind
    out.push(spec)
  })
  return out
}

// ── 口播片段 ─────────────────────────────────────────────────────────

type Host = { trackId: string; clips: Clip[]; asset: Asset }

/**
 * 口播：clipId 点名 > 带转写的视频片段最多（按总时长）的那条轨；同一条轨上的画面片段都算（跳剪过的口播是一串片段）。
 * 上一次放的素材 / 抠像片段不算（skip）。
 */
function resolveHost(args: Raw, project: Project, tl: Timeline, skip: Set<string>): Host | { error: string } {
  const assetOf = (c: Clip): Asset | undefined => project.assets.find((a) => a.id === c.assetId)
  const isTalk = (c: Clip): boolean => {
    const a = assetOf(c)
    return Boolean(a && c.hasVideo && isPicture(a) && !a.alpha && !skip.has(c.id) && !c.effect && !c.motion && !c.sticker)
  }
  const ref = str(args.clipId)
  let seed: Clip | undefined
  if (ref) {
    seed = tl.clips.find((c) => c.id === ref)
    if (!seed) return { error: `时间线上没有片段「${ref}」（read_timeline 查 id）` }
    if (!isTalk(seed)) return { error: `片段「${ref}」不是口播画面（要视频 / 图片片段）` }
  } else {
    const byTrack = new Map<string, number>()
    for (const c of tl.clips) {
      if (!isTalk(c) || !(assetOf(c)?.transcript?.words?.length ?? 0)) continue
      byTrack.set(c.trackId, (byTrack.get(c.trackId) ?? 0) + clipDurationFrames(c))
    }
    const bestTrack = [...byTrack.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    const pool = tl.clips.filter((c) => isTalk(c) && (!bestTrack || c.trackId === bestTrack))
    seed = bestTrack ? [...pool].sort((a, b) => a.startFrame - b.startFrame)[0] : [...pool].sort((a, b) => clipDurationFrames(b) - clipDurationFrames(a))[0]
    if (!seed) return { error: '时间线上没有口播画面：先把口播视频放上时间线（或者 clipId 点名）' }
  }
  const trackId = seed.trackId
  const clips = tl.clips.filter((c) => c.trackId === trackId && isTalk(c)).sort((a, b) => a.startFrame - b.startFrame)
  const asset = assetOf(seed) as Asset
  return { trackId, clips, asset }
}

// ── 上一次做的 ───────────────────────────────────────────────────────

type PrevRun = { fx: Clip; plan: TalkCardPlan | null }

function talkCardRuns(tl: Timeline): PrevRun[] {
  return tl.clips.filter((c) => c.effect?.id === TALK_CARD_ID).map((fx) => ({ fx, plan: decodeTalkCardPlan(fx.effect?.params?.plan) }))
}

const overlaps = (c: Clip, from: number, to: number): boolean => c.startFrame < to && from < clipEndFrame(c)

// ── 字幕 ─────────────────────────────────────────────────────────────

type CueSet = { cues: TalkCardCue[]; hide: string[]; from: 'subtitles' | 'transcript' | 'none'; track?: string }

/**
 * 字幕：时间线上这一段的字幕片段（字幕最多的那条字幕轨；中点落在这一段里的；用户自己隐藏的不算，
 * 上一次这个工具隐藏的照算）优先；没有就按转写断句（和 add_subtitles_from_transcript 同一套断句）。
 */
function collectCues(project: Project, tl: Timeline, host: Host, F0: number, F1: number, fps: number, prevHidden: Set<string>): CueSet {
  const assetOf = (c: Clip): Asset | undefined => project.assets.find((a) => a.id === c.assetId)
  const subTracks = tl.tracks.filter((t) => t.kind === 'subtitle')
  const inRange = (c: Clip): boolean => {
    const mid = (c.startFrame + clipEndFrame(c)) / 2
    return mid >= F0 && mid < F1
  }
  let best: { track: Track; clips: Clip[] } | null = null
  for (const track of subTracks) {
    const clips = tl.clips.filter((c) => c.trackId === track.id && (!c.hidden || prevHidden.has(c.id)) && assetOf(c)?.kind === 'subtitle' && inRange(c))
    if (clips.length && (!best || clips.length > best.clips.length)) best = { track, clips }
  }
  if (best) {
    const sorted = [...best.clips].sort((a, b) => a.startFrame - b.startFrame)
    const cues: TalkCardCue[] = []
    for (const c of sorted) {
      let text = (assetOf(c)?.name ?? '').trim()
      if (!text) continue
      const kw = c.subtitle?.params?.keyword
      if (typeof kw === 'string' && kw.trim()) text = emphasize(text, kw.trim())
      const a = Math.max(0, (c.startFrame - F0) / fps)
      const b = Math.min((F1 - F0) / fps, (clipEndFrame(c) - F0) / fps)
      if (b - a > 0.05) cues.push([a, b, text])
    }
    return { cues: cues.slice(0, 600), hide: sorted.map((c) => c.id), from: 'subtitles', track: best.track.name }
  }
  const out: TalkCardCue[] = []
  for (const clip of host.clips) {
    const asset = assetOf(clip)
    const words = asset?.transcript?.words ?? []
    if (!words.length) continue
    const inside = words.filter((w) => {
      const f = (w.startMs / 1000) * fps
      return f >= clip.inFrame && f < clip.outFrame
    })
    if (!inside.length) continue
    for (const p of groupTranscriptPhrases(inside, undefined, undefined, asset?.transcript?.segments)) {
      const a = clip.startFrame + (p.startMs / 1000) * fps - clip.inFrame
      const b = clip.startFrame + (p.endMs / 1000) * fps - clip.inFrame
      const lo = Math.max(a, F0, clip.startFrame)
      const hi = Math.min(b, F1, clipEndFrame(clip))
      if (hi - lo < 2 || !p.text.trim()) continue
      out.push([(lo - F0) / fps, (hi - F0) / fps, p.text.trim()])
    }
  }
  out.sort((x, y) => x[0] - y[0])
  // 两条之间的缝不到 0.3 秒就接上（不闪）
  for (let i = 0; i + 1 < out.length; i += 1) {
    const gap = out[i + 1][0] - out[i][1]
    if (gap > 0 && gap < 0.3) out[i][1] = out[i + 1][0]
  }
  return { cues: out.slice(0, 600), hide: [], from: out.length ? 'transcript' : 'none' }
}

// ── 人脸、抠像 ───────────────────────────────────────────────────────

type FaceBox = { x: number; y: number; w: number; h: number }
const r4 = (v: number): number => Math.round(v * 10000) / 10000
const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0

/** 这条片段里人脸在哪（源画面 0–1）：视频取 1 或 3 个时刻、取中位数；没认出来 null */
async function detectFace(asset: Asset, clip: Clip, fps: number, samples: number): Promise<FaceBox | null> {
  try {
    if (asset.kind === 'image') {
      const r = await window.desktop.detectFaces(asset.path)
      if (!r.ok || !r.faces.length) return null
      const f = [...r.faces].sort((a, b) => b.w * b.h - a.w * a.h)[0]
      return { x: r4(f.x), y: r4(f.y), w: r4(f.w), h: r4(f.h) }
    }
    const url = window.desktop.toMediaUrl(asset.path)
    const span = Math.max(1, clip.outFrame - clip.inFrame)
    const boxes: FaceBox[] = []
    for (const p of samples >= 3 ? [0.25, 0.5, 0.75] : [0.5]) {
      const faces = await cvDetectFaces(url, (clip.inFrame + span * p) / fps).catch(() => [])
      const f = faces.find((x) => x.score >= 0.6)
      if (f) boxes.push(f)
    }
    if (!boxes.length) return null
    return { x: r4(median(boxes.map((b) => b.x))), y: r4(median(boxes.map((b) => b.y))), w: r4(median(boxes.map((b) => b.w))), h: r4(median(boxes.map((b) => b.h))) }
  } catch {
    return null
  }
}

/** 本机能用的视频抠像：MODNet 优先（快），没有再用 BiRefNet；现扫一遍模型目录 */
async function mattingEffect(): Promise<'fx-modnet' | 'fx-birefnet' | null> {
  const listed = await window.desktop.listApiModels('matting').catch(() => null)
  const settings = listed?.models?.length ? null : await window.desktop.getApiSettings().catch(() => null)
  const models = listed?.models?.length ? listed.models : settings?.providers.matting?.models ?? []
  const ids = installedModels(models).map((m) => m.id.toLowerCase())
  if (ids.some((id) => id.includes('modnet'))) return 'fx-modnet'
  if (ids.some((id) => id.includes('birefnet'))) return 'fx-birefnet'
  // 没装模型：时间线上的角色主播自带透明版，照样能「抠」（见 presetMatte.ts）
  return withPresetMatteEffect(null)
}

/** 抠好的（按素材 + 入出点缓存）：同一次会话里重做不重抠 */
const matteCache = new Map<string, Asset>()

async function cutPerson(effectId: 'fx-modnet' | 'fx-birefnet', asset: Asset, inFrame: number, frames: number, fps: number): Promise<{ asset: Asset; cached: boolean } | { error: string }> {
  const key = `${effectId}|${asset.path}|${asset.kind === 'image' ? 0 : inFrame}|${asset.kind === 'image' ? 0 : frames}|${fps}`
  const hit = matteCache.get(key)
  if (hit) return { asset: hit, cached: true }
  if (asset.kind === 'image') {
    const r = await window.desktop.cutoutCoverImage({ path: asset.path, mode: 'person' }).catch((e: unknown) => ({ ok: false as const, message: String(e) }))
    if (!r.ok) return { error: 'message' in r ? String(r.message) : '人像抠图没做成' }
    const out: Asset = { id: createId('asset'), path: r.path, name: `${asset.name} 抠像`, kind: 'image', durationSec: asset.durationSec, durationFrames: asset.durationFrames, width: r.width, height: r.height, hasAudio: false, alpha: true }
    matteCache.set(key, out)
    return { asset: out, cached: false }
  }
  // 角色主播自带透明版的直接用透明版（人像模型认不出水果 / 方块人），其余照常跑模型（见 presetMatte.ts）
  const res = await applyMattingPreferPreset({
    effectId,
    sourcePath: asset.path,
    startSec: inFrame / fps,
    durationSec: frames / fps,
    fps,
    projectDir: projectDirFromFile(useEditor.getState().projectFilePath),
    sourceName: asset.name,
    hasAudio: false
  })
    .catch((e: unknown) => ({ ok: false, message: e instanceof Error ? e.message : String(e), asset: undefined }))
  if (!res.ok || !res.asset) return { error: res.message || '抠像没做成' }
  const a = res.asset
  const out: Asset = {
    id: createId('asset'),
    path: a.path,
    name: `${asset.name} 抠像`,
    kind: 'video',
    durationSec: a.durationSec,
    durationFrames: Math.max(1, Math.round(a.durationSec * fps)),
    ...(a.width ? { width: a.width } : {}),
    ...(a.height ? { height: a.height } : {}),
    ...(a.nativeFps ? { nativeFps: a.nativeFps } : {}),
    hasAudio: false,
    alpha: true
  }
  matteCache.set(key, out)
  while (matteCache.size > 24) matteCache.delete(matteCache.keys().next().value as string)
  return { asset: out, cached: false }
}

// ── 素材段 ───────────────────────────────────────────────────────────

type MatSeg = { start: number; end: number; inFrame: number; outFrame: number }
/** part = 放在主内容格（a）还是第二格（x）；idx = 素材格里的第几张（0 = 第一张，写进 m / mx；其余写进 g） */
type MatPlace = { state: number; part: 'a' | 'x'; idx: number; asset: Asset; start: number; end: number; segs: MatSeg[]; track: number; ids: string[]; note?: string }

/** 一个素材段摆成几段片段：图片一段；视频从入点放，比这段短就接着从入点再放 */
function matSegments(asset: Asset, start: number, end: number, inSec: number | undefined, fps: number): { segs: MatSeg[]; note?: string } {
  const len = Math.max(1, end - start)
  if (asset.kind === 'image') return { segs: [{ start, end, inFrame: 0, outFrame: len }] }
  const total = Math.max(1, asset.durationFrames || Math.round((asset.durationSec || 0) * fps))
  const inF = clamp(Math.round((inSec ?? 0) * fps), 0, Math.max(0, total - 1))
  const avail = Math.max(1, total - inF)
  if (avail >= len) return { segs: [{ start, end, inFrame: inF, outFrame: inF + len }] }
  const segs: MatSeg[] = []
  let at = start
  while (at < end && segs.length < 16) {
    const piece = Math.min(avail, end - at)
    segs.push({ start: at, end: at + piece, inFrame: inF, outFrame: inF + piece })
    at += piece
  }
  return { segs, note: `「${asset.name}」从 ${r2(inF / fps)} 秒起只有 ${r2(avail / fps)} 秒，比这一段（${r2(len / fps)} 秒）短：接着从入点再放了一遍` }
}

/** 素材段各占一条素材轨：按开始先后，放进第一条已经空出来的轨 */
function assignMatTracks(list: MatPlace[]): number {
  const busy: number[] = []
  for (const m of [...list].sort((a, b) => a.start - b.start)) {
    let t = busy.findIndex((until) => until <= m.start)
    if (t < 0) {
      busy.push(0)
      t = busy.length - 1
    }
    m.track = t
    busy[t] = m.end
  }
  return busy.length
}

function partText(s: Omit<TalkCardPart, 'k'> & { k: TalkCardKind }): string {
  const w = s.w ?? []
  switch (s.k) {
    case 'host':
      return '只有人像 + 字幕'
    case 'sentence':
      return `${s.tx ?? ''}${w.length ? `｜关键词：${w.join('、')}` : ''}`
    case 'keywords':
    case 'list':
      return w.join('、')
    case 'media': {
      const n = 1 + (s.g?.length ?? 0)
      return `${n > 1 ? `${n} 张素材` : '素材'}${w.length && n > 1 ? `（${w.join(' / ')}）` : ''}${s.tx ? ` + 说明「${s.tx}」` : ''}`
    }
    case 'mg':
      switch (s.mg) {
        case 'counter':
        case 'ring':
          return `${s.n ?? ''}${s.tx ? `（${s.tx}）` : ''}`
        case 'bars':
          return `${w.join('、')} = ${s.n ?? ''}`
        case 'quote':
        case 'headline':
          return `${s.tx ?? ''}${s.n ? `｜${s.n}` : ''}`
        case 'term':
          return `${s.n ?? w[0] ?? ''}：${s.tx ?? ''}`
        case 'swatch':
          return w.map((x, i) => `${x}${s.n?.split(',')[i] ? ` ${s.n.split(',')[i]}` : ''}`).join('、')
        case 'tags':
          return w.map((x, i) => `${x}${s.n?.split(/[,，、]/)[i] ? ` ¥${s.n.split(/[,，、]/)[i]}` : ''}`).join('、')
        case 'rating':
          return w.length ? w.map((x, i) => `${x} ${s.n?.split(',')[i] ?? ''}`).join('、') : `${s.n ?? ''} 分${s.tx ? `（${s.tx}）` : ''}`
        case 'formula':
          return `${w.join(' + ')}${s.tx ? ` = ${s.tx}` : ''}`
        case 'timeline':
          return w.join(' → ')
        default:
          return w.join(' → ')
      }
  }
}

function contentOf(s: TalkCardState): string {
  const main = partText(s)
  return s.x ? `${main}｜第二格：${s.x.k === 'mg' ? `${MG_ZH[s.x.mg ?? 'steps']} ` : ''}${partText(s.x)}` : main
}

// ── 主流程 ───────────────────────────────────────────────────────────

const THEME_KEYS = Object.keys(TALK_THEMES)
const TEXTURE_KEYS = TALK_TEXTURE_OPTIONS.map(([v]) => v)
const FONT_KEYS = TALK_FONT_OPTIONS.map(([v]) => v)

/** mode:"remove"：删掉卡片式口播（效果条 + 工具放的素材 / 抠像片段），隐藏的字幕恢复显示；给了 startSec / endSec 只删和这段重叠的 */
function removeTool(args: Raw): AgentToolResult {
  const project = useEditor.getState().project
  const timeline = getTimeline(project)
  const fps = Math.max(1, project.fps)
  const a = num(args.startSec)
  const b = num(args.endSec)
  const from = a !== undefined ? Math.round(a * fps) : -Infinity
  const to = b !== undefined ? Math.round(b * fps) : Infinity
  const runs = talkCardRuns(timeline).filter((r) => r.fx.startFrame < to && from < clipEndFrame(r.fx))
  if (!runs.length) return fail('时间线上没有卡片式口播（make_talk_cards 做的效果条）')
  const removeIds = new Set<string>()
  const restoreIds = new Set<string>()
  for (const r of runs) {
    removeIds.add(r.fx.id)
    for (const id of r.plan?.cl ?? []) removeIds.add(id)
    for (const id of r.plan?.hs ?? []) restoreIds.add(id)
  }
  let restored = 0
  const clips = timeline.clips
    .filter((c) => !removeIds.has(c.id))
    .map((c) => {
      if (!restoreIds.has(c.id) || !c.hidden) return c
      restored += 1
      const { hidden: _hidden, ...rest } = c
      return rest as Clip
    })
  useEditor.setState({ project: mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, clips })) })
  useEditor.getState().selectClip(null)
  previewLog.info('agent', '卡片式口播撤掉', { runs: runs.length, removed: removeIds.size, restored })
  return json({
    ok: true,
    message: `撤掉了 ${runs.length} 条卡片式口播：删掉效果条和工具放的 ${removeIds.size - runs.length} 段素材 / 抠像片段，${restored} 条字幕恢复显示`,
    抓帧: { timesSec: runs.map((r) => r2(r.fx.startFrame / fps + 1)), 看什么: '口播恢复整屏、字幕回到原来的位置' }
  })
}

async function makeTool(args: Raw): Promise<AgentToolResult> {
  if (str(args.mode) === 'remove') return removeTool(args)
  const project0 = useEditor.getState().project
  const tl0 = getTimeline(project0)
  const fps = Math.max(1, project0.fps)
  const W = Math.max(16, project0.width)
  const H = Math.max(16, project0.height)
  const dryRun = args.dryRun === true
  const notes: string[] = []
  const errors: string[] = []

  // ① 上一次放的（不当口播、重做时删掉 / 恢复）
  const runs0 = talkCardRuns(tl0)
  const placedBefore = new Set(runs0.flatMap((r) => r.plan?.cl ?? []))

  // ② 口播和范围
  const host0 = resolveHost(args, project0, tl0, placedBefore)
  if ('error' in host0) return fail(host0.error)
  const hostStart = Math.min(...host0.clips.map((c) => c.startFrame))
  const hostEnd = Math.max(...host0.clips.map(clipEndFrame))
  const startArg = num(args.startSec)
  const endArg = num(args.endSec)
  const F0 = startArg !== undefined ? clamp(Math.round(startArg * fps), hostStart, hostEnd - 1) : hostStart
  const F1 = endArg !== undefined ? clamp(Math.round(endArg * fps), F0 + 1, hostEnd) : hostEnd
  if (F1 - F0 < Math.round(2 * fps)) return fail(`这一段太短（${r2((F1 - F0) / fps)} 秒），卡片式口播至少 2 秒`)
  const host: Host = { ...host0, clips: host0.clips.filter((c) => overlaps(c, F0, F1)) }
  const hostAssets = new Set(host.clips.map((c) => c.assetId))
  const runs = runs0.filter((r) => overlaps(r.fx, F0, F1))
  const prevPlan = runs[0]?.plan ?? null
  const prevHidden = new Set(runs.flatMap((r) => r.plan?.hs ?? []))

  // ③ 样式参数（题材模板：这一次给的 > 效果条上的 > 口播）
  const topicArg = str(args.topic)
  if (topicArg && !TALK_TOPIC_KEYS.includes(topicArg as TalkTopicKey)) errors.push(`topic「${topicArg}」不认识（${TALK_TOPIC_KEYS.map((k) => `${k} ${TALK_TOPICS[k].name}`).join(' / ')}）`)
  const prevTopic = str(runs[0]?.fx.effect?.params?.topic)
  const topic: TalkTopicKey = (TALK_TOPIC_KEYS.includes(topicArg as TalkTopicKey) ? topicArg : TALK_TOPIC_KEYS.includes(prevTopic as TalkTopicKey) ? prevTopic : 'talk') as TalkTopicKey
  /** 这一次换了题材模板：效果条上旧的配色 / 纹理 / 字体 / 小标题样式不留（跟着新模板），这一次点名给的照用 */
  const topicChanged = Boolean(topicArg) && topicArg !== (prevTopic || 'talk')
  const theme = str(args.theme)
  if (theme && theme !== 'auto' && !THEME_KEYS.includes(theme)) errors.push(`theme「${theme}」不认识（auto 跟随题材模板 / ${THEME_KEYS.join(' / ')}）`)
  const texture = str(args.texture)
  if (texture && texture !== 'auto' && !TEXTURE_KEYS.includes(texture)) errors.push(`texture「${texture}」不认识（auto 跟随题材模板 / ${TEXTURE_KEYS.join(' / ')}）`)
  const font = str(args.font)
  if (font && font !== 'auto' && !FONT_KEYS.includes(font)) errors.push(`font「${font}」不认识（auto 跟随题材模板 / ${FONT_KEYS.join(' / ')}）`)
  const labelStyle = str(args.labelStyle)
  if (labelStyle && !['auto', 'line', 'block', 'tag', 'dot'].includes(labelStyle)) errors.push(`labelStyle「${labelStyle}」不认识（auto / line / block / tag / dot）`)
  // 装饰风格（37 套）+ 五项单独改：背景花纹 / 人像框花纹 / 间隙的线 / 空白处的小图形 / 卡片边框
  const decorArg = str(args.decor)
  if (decorArg && decorArg !== 'none' && !TALK_DECOR_KEYS.includes(decorArg)) errors.push(`decor「${decorArg}」不认识（none / ${TALK_DECORS.map((d) => `${d.key} ${d.name}`).join(' / ')}）`)
  const prevDecor = str(runs[0]?.fx.effect?.params?.decor) || 'none'
  const decorKey = decorArg && (decorArg === 'none' || TALK_DECOR_KEYS.includes(decorArg)) ? decorArg : prevDecor
  /** 这一次换了装饰风格：效果条上旧的配色 / 纹理 / 字体 / 五项单独改的都不留（跟着新风格），这一次点名的照用 */
  const decorChanged = Boolean(decorArg) && decorArg !== prevDecor
  /** 卡片外框跟着装饰风格（火花海报 = 海报版：上下留头带 / 脚带，格子小一圈） */
  const fr = cardFrame(W, H, talkDecor(decorKey).look ?? 'card')
  const DECOR_PARTS: Array<[string, readonly string[]]> = [
    ['bgPattern', TALK_BG_PATTERNS],
    ['frameStyle', TALK_FRAME_STYLES],
    ['gapStyle', TALK_GAP_STYLES],
    ['freeStyle', TALK_FREE_STYLES],
    ['borderStyle', TALK_BORDER_STYLES]
  ]
  const decorParts: Record<string, string> = {}
  for (const [k, list] of DECOR_PARTS) {
    const v = str(args[k])
    if (!v) continue
    if (v !== 'auto' && !list.includes(v)) errors.push(`${k}「${v}」不认识（auto / ${list.join(' / ')}）`)
    else decorParts[k] = v
  }
  const labels = str(args.labels)
  if (labels && !['zh', 'en', 'none'].includes(labels)) errors.push(`labels「${labels}」不认识（zh / en / none）`)
  const personArg = str(args.person)
  if (personArg && personArg !== 'window' && personArg !== 'cutout') errors.push(`person「${personArg}」不认识（window 遮罩窗口 / cutout 抠像）`)
  // 角色主播的水果（带现成透明版、片段上标着整只的范围）：默认抠像 —— 立刻好，整只装在形状里；遮罩窗口得按铺满取景，水果会偏大
  const characterHost = host.clips.some((c) => c.face?.body && project0.assets.find((a) => a.id === c.assetId)?.matte)
  const personWanted: 'window' | 'cutout' = personArg === 'cutout' || personArg === 'window' ? personArg : prevPlan?.pm ?? (characterHost ? 'cutout' : 'window')
  // 水果在遮罩窗口里只能按铺满取景（带背景的画面要盖满窗口），圆窗、横条里只装得下一张脸：一律用透明版整只装进形状
  const person: 'window' | 'cutout' = characterHost ? 'cutout' : personWanted
  if (characterHost && personArg === 'window') notes.push('角色主播的水果用透明版整只装进形状（遮罩窗口要按铺满取景，只装得下一张脸，身子和手看不见）')
  const drawSubs = args.subtitles !== false
  const transSec = num(args.transSec)
  // 过渡时长：这一次给的 > 效果条上手调过的（重做时保留）> 默认 0.6 秒；素材段多留的淡出时间按它算
  const prevTrans = num(runs[0]?.fx.effect?.params?.trans)
  const trans = clamp(transSec ?? prevTrans ?? 0.6, 0.2, 1.5)

  // ④ 每一段：sections 点名 / 按转写自动排
  let specs: Spec[]
  const sectionsArg = Array.isArray(args.sections) ? (args.sections as unknown[]) : null
  if (sectionsArg && sectionsArg.length) {
    specs = parseSections(sectionsArg, project0, fps, hostAssets, errors)
  } else {
    const ctx = anchorContext(project0)
    // 句子挂在哪条片段上取决于时间线上谁先出现（分离出去的音频片段也引用同一份转写）：按素材认，不按片段 id
    const assetOfClip = new Map(tl0.clips.map((c) => [c.id, c.assetId]))
    let sentences = sentencesOf(ctx).filter((s) => s.startFrame >= F0 - 1 && s.startFrame < F1 && hostAssets.has(assetOfClip.get(s.hostClipId) ?? ''))
    if (!sentences.length) {
      // 没有转写：拿这一段的字幕片段当句子
      const subs = collectCues(project0, tl0, host, F0, F1, fps, prevHidden)
      sentences = subs.cues.map(([a, b, t]) => ({ text: t.replace(/\*\*/g, ''), startFrame: F0 + Math.round(a * fps), endFrame: F0 + Math.round(b * fps), hostClipId: '', gapBeforeMs: 0 }))
    }
    if (!sentences.length) return fail('这一段口播没有转写也没有字幕，排不出每段放什么：先 transcribe_media，或者用 sections + atSec 指定每段的时间和内容')
    const matRefs = Array.isArray(args.materials) ? (args.materials as unknown[]).map(str).filter(Boolean) : []
    const mats: Asset[] = []
    for (const ref of matRefs) {
      const a = assetByRef(project0, ref)
      if (!a) errors.push(`materials 里的「${ref}」素材库里没有（list_assets 查 id）`)
      else if (!isPicture(a) || hostAssets.has(a.id)) errors.push(`materials 里的「${a.name}」不能当素材（要别的视频 / 图片）`)
      else mats.push(a)
    }
    specs = autoSpecs(sentences, fps, mats, topic)
    notes.push(
      `没给 sections：按转写的 ${sentences.length} 句自动排了 ${specs.length} 段（钩子句 / 自我介绍放大窗 / 第几招成清单 / 金额成数字滚动 / 转折强调 / 结论金句 / 结尾引导放大窗` +
      `${TIMELINE_TOPICS.has(topic) ? ' / 年份成时间线' : ''}${TERM_TOPICS.has(topic) ? ' / 下定义成名词解释' : ''}${RING_TOPICS.has(topic) ? ' / 百分比成百分比环' : ''}）；要更准就给 sections`
    )
  }
  if (errors.length) return fail(`有 ${errors.length} 处问题，工程没动`, { 问题: errors.slice(0, 16) })

  // ⑤ 原话对时间（按说话顺序往后找）
  const ctx = anchorContext(project0)
  let floor = F0 / fps - 0.05
  let lastAnchor = -1
  for (const s of specs) {
    if (!s.quote) continue
    if (s.at !== undefined && sectionsArg) continue
    const [hit] = anchorQuotes(ctx, [s.quote], { afterSec: floor })
    if (!hit || 'error' in hit) {
      errors.push(`第 ${s.no} 段原话「${s.quote}」：${hit && 'error' in hit ? hit.error : '找不到'}`)
      continue
    }
    if (hit.startFrame < F0 - 1 || hit.startFrame >= F1) {
      errors.push(`第 ${s.no} 段原话「${s.quote}」在 ${r2(hit.startFrame / fps)} 秒，不在这一段（${r2(F0 / fps)}–${r2(F1 / fps)} 秒）里`)
      continue
    }
    if (hit.startFrame < lastAnchor) {
      errors.push(`第 ${s.no} 段原话「${s.quote}」在上一段的原话前面：sections 按说话顺序排`)
      continue
    }
    lastAnchor = hit.startFrame
    floor = hit.startFrame / fps
    s.matched = hit.matched
    s.at = Math.max(F0, hit.startFrame - Math.round(LEAD_SEC * fps))
    if (s.kind === 'sentence' && !s.text) s.text = short(hit.matched, 28)
    if (s.kind === 'mg' && (s.mg === 'quote' || s.mg === 'headline') && !s.text) s.text = short(hit.matched, 28)
    if (hit.score < 0.85) s.note = `原话是近似对上的（${Math.round(hit.score * 100)}%）：「${hit.matched}」`
  }
  if (errors.length) return fail(`有 ${errors.length} 段对不上时间，工程没动`, { 问题: errors.slice(0, 16), 提示: 'quote 用转写里的原话（get_transcript 看），短一点、有特征；或者改用 atSec' })

  // ⑥ 排时间：第一段从开头算，一个版式至少停 MIN_STATE_SEC 秒
  specs.sort((a, b) => (a.at ?? F0) - (b.at ?? F0))
  if (!specs.length || (specs[0].at ?? F0) - F0 > FIRST_SNAP_SEC * fps) {
    specs.unshift({ no: 0, kind: 'host', at: F0, note: '开头到第一段之间补了一段人像大窗' })
  } else specs[0].at = F0
  const minF = Math.round(MIN_STATE_SEC * fps)
  const kept: Spec[] = []
  for (const s of specs) {
    const prev = kept[kept.length - 1]
    let at = Math.max(F0, s.at ?? F0)
    if (prev && at < (prev.at as number) + minF) {
      at = (prev.at as number) + minF
      notes.push(`第 ${s.no} 段离上一段太近，往后挪到 ${r2(at / fps)} 秒（一个版式至少停 ${MIN_STATE_SEC} 秒）`)
    }
    if (prev && at > F1 - minF) {
      notes.push(`第 ${s.no} 段太靠近结尾（${r2(at / fps)} 秒），没放`)
      continue
    }
    kept.push({ ...s, at })
  }
  specs = kept

  // ⑦ 版式（题材模板优先轮自己的那几个；有第二份内容的挑两格版式；时间线长、三四张多图的挑宽的大格）
  const hints: TalkPickHint[] = specs.map((s) => {
    const pics = picturesOf(s)
    const first = pics[0]
    const wide = (s.kind === 'mg' && s.mg === 'timeline' && (s.words?.length ?? 0) >= 4) || pics.length >= 3
    return {
      kind: s.kind,
      ...(s.layout ? { want: s.layout } : {}),
      ...(s.kind === 'sentence' && s.words?.length && !s.second ? { twoPart: true } : {}),
      ...(s.second ? { part: s.second.kind } : {}),
      ...(wide ? { wide: true } : {}),
      ...(pics.length === 1 && first?.width && first?.height ? { aspect: first.width / first.height } : {}),
      ...((s.kind === 'list' || s.kind === 'keywords') && s.words?.length ? { items: s.words.length } : {})
    }
  })
  const tplIds = pickTemplates(hints, fr.orient, W, H, topic)
  const twoIds = TALK_TEMPLATES.filter((t) => t.orient === fr.orient && t.b).map((t) => `${t.id} ${t.name}`).join('、')
  specs.forEach((s, i) => {
    const tpl = stateGeom(W, H, { k: s.kind, tp: tplIds[i] }, fr).tpl
    if (!tpl.b) {
      if (s.second) {
        notes.push(`第 ${s.no} 段给了第二格内容，但版式「${tpl.name}」只有一格，没画；要两格就给 layout（${twoIds}）`)
        // 不画就别落：原来第二格的素材照样摆进素材轨（多占一条轨、多一路解码），方案里也写着画面上根本没有的格子
        delete s.second
      }
      return
    }
    if (s.second || (s.kind === 'sentence' && s.words?.length)) return
    // 两格版式（多半是点名的 layout）没给第二格：双格把多图的最后一张挪过去，标题栏放这一段的原话
    if (!tpl.bTitle && s.extra?.length) {
      const k = s.extra.length
      const moved = s.extra[k - 1]
      const labels = s.words ?? []
      s.second = { kind: 'media', asset: moved, ...(labels[k] ? { label: labels[k] } : {}) }
      s.extra = s.extra.slice(0, -1)
      if (!s.extra.length) {
        delete s.extra
        if (labels[0] && s.label === undefined) s.label = labels[0]
        delete s.words
      }
      return
    }
    const said = s.kind === 'sentence' ? '' : short(s.matched ?? s.quote ?? s.text ?? '', tpl.bTitle ? 18 : 24)
    if (said) {
      s.second = { kind: 'sentence', text: said }
      s.note = `${s.note ? `${s.note}；` : ''}「${tpl.name}」的第二格没给内容，放了原话「${said}」（要换就给 title 或 second）`
    } else notes.push(`第 ${s.no} 段用了两格版式「${tpl.name}」，第二格空着：给 title（标题）或 second（第二格内容）`)
  })
  const partOf = (c: Content): Omit<TalkCardPart, 'k'> => ({
    ...(c.label !== undefined ? { lb: c.label } : {}),
    ...(c.text ? { tx: c.text } : {}),
    ...(c.words?.length ? { w: c.words } : {}),
    ...(c.fit ? { fit: c.fit } : {}),
    ...(c.mg ? { mg: c.mg } : {}),
    ...(c.value ? { n: c.value } : {})
  })
  const states: TalkCardState[] = specs.map((s, i) => ({
    t: ((s.at as number) - F0) / fps,
    k: s.kind,
    tp: tplIds[i],
    ...partOf(s),
    ...(s.second ? { x: { k: s.second.kind, ...partOf(s.second) } } : {}),
    ...(s.shape ? { sh: s.shape } : {})
  }))
  for (const s of specs) if (s.layout && talkTemplate(s.layout)?.orient !== fr.orient) notes.push(`第 ${s.no} 段的 layout「${s.layout}」是${talkTemplate(s.layout)?.orient === 'land' ? '横屏' : '竖屏'}版式，按画幅换成了对应的版式`)
  const totalSec = (F1 - F0) / fps
  const stateEndSec = (i: number): number => (i + 1 < states.length ? states[i + 1].t : totalSec)

  // ⑧ 素材段（帧号；比这段多留一点给淡出）：素材格的每一张（多图、第二格的素材）各自一串片段，同一时间的各占一条素材轨
  const tailF = Math.round((0.3 * trans + 0.1) * fps)
  const mats: MatPlace[] = []
  const synth: string[] = []
  specs.forEach((s, i) => {
    const start = F0 + Math.round(states[i].t * fps)
    const end = Math.min(F1, F0 + Math.round(stateEndSec(i) * fps) + tailF)
    const place = (c: Content | undefined, part: 'a' | 'x'): void => {
      picturesOf(c).forEach((asset, idx) => {
        const placed = matSegments(asset, start, end, idx === 0 ? c?.inSec : undefined, fps)
        mats.push({ state: i, part, idx, asset, start, end, segs: placed.segs, track: 0, ids: [], ...(placed.note ? { note: placed.note } : {}) })
        if (placed.note) notes.push(placed.note)
        if (asset.synthesized) synth.push(`第 ${s.no} 段「${asset.name}」`)
      })
    }
    place(s, 'a')
    place(s.second, 'x')
  })
  if (synth.length) notes.push(`${synth.join('、')} 是 AI 生成的画面，不是真实素材：能找到真实的（search_web_media / find_footage）就换掉；留着的话汇报时告诉用户哪几张是生成的`)
  const matTracks = assignMatTracks(mats)

  const cues0: CueSet = drawSubs ? collectCues(project0, tl0, host, F0, F1, fps, prevHidden) : { cues: [], hide: [], from: 'none' }
  const px = (r?: { w: number; h: number }): string | undefined => (r ? `${Math.round(r.w)}×${Math.round(r.h)}` : undefined)
  const perState = states.slice(0, 40).map((s, i) => {
    const g = stateGeom(W, H, s, fr)
    const spec = specs[i]
    return {
      第几段: i + 1,
      开始秒: r2(F0 / fps + s.t),
      停留秒: r2(stateEndSec(i) - s.t),
      放什么: s.k === 'mg' ? `${KIND_ZH.mg}·${MG_ZH[s.mg ?? 'steps']}` : KIND_ZH[s.k],
      内容: contentOf(s),
      版式: `${g.tpl.name}（${g.tpl.id}）`,
      人像: `${SHAPE_ZH[g.face.shape]} ${px(g.face)}`,
      格子像素: { 人像格: px(g.faceSlot), ...(g.a ? { 内容格: px(g.a) } : {}), ...(g.b ? { 第二格: px(g.b) } : {}), 字幕格: px(g.sub) },
      ...(spec.matched ? { 对上的原话: spec.matched } : {}),
      ...(spec.note ? { 提醒: spec.note } : {})
    }
  })
  const subLine =
    !drawSubs
      ? '不画字幕（subtitles:false）：时间线上的字幕片段照常显示，可能压到卡片'
      : cues0.from === 'subtitles'
        ? `${cues0.cues.length} 条，来自字幕轨「${cues0.track}」（这些字幕片段会隐藏，字画在卡片的字幕格里）`
        : cues0.from === 'transcript'
          ? `${cues0.cues.length} 条，按转写断句（时间线上这一段没有字幕片段）`
          : '这一段没有字幕也没有转写：字幕格空着'

  if (dryRun) {
    return json({
      ok: true,
      dryRun: true,
      message: `只是方案，工程没动：${states.length} 段版式、${r2(totalSec)} 秒（${r2(F0 / fps)}–${r2(F1 / fps)}），人像${person === 'cutout' ? '抠像' : '遮罩窗口'}`,
      题材模板: `${TALK_TOPICS[topic].name}（${topic}）：${TALK_TOPICS[topic].desc}`,
      装饰风格: decorKey === 'none' ? '不加装饰' : `${talkDecor(decorKey).name}（${decorKey}）：${talkDecor(decorKey).desc}`,
      画幅: `${W}×${H}（${fr.orient === 'land' ? '横屏 / 方形版式' : '竖屏版式'}）`,
      口播: `${host.asset.name}（${host.clips.length} 段片段）`,
      字幕: subLine,
      每段: perState,
      ...(mats.length ? { 素材: mats.map((m) => ({ 第几段: m.state + 1, 素材: m.asset.name, 摆成: `${m.segs.length} 段片段` })) } : {}),
      ...(notes.length ? { 提醒: notes } : {})
    })
  }

  // ⑨ 人脸框：口播片段没标的识别一次（同一个素材多段时每段取一个时刻）
  const faceFor = new Map<string, FaceBox>()
  const missing = host.clips.filter((c) => !(c.face && c.face.w > 0 && c.face.h > 0))
  if (missing.length) {
    useEditor.getState().setStatus(`卡片式口播：识别人脸（${missing.length} 段）…`)
    const assetOf = (c: Clip): Asset | undefined => project0.assets.find((a) => a.id === c.assetId)
    const byAsset = new Map<string, FaceBox[]>()
    for (const c of missing.slice(0, 24)) {
      const a = assetOf(c)
      if (!a) continue
      const f = await detectFace(a, c, fps, missing.length <= 8 ? 3 : 1)
      if (!f) continue
      faceFor.set(c.id, f)
      byAsset.set(a.id, [...(byAsset.get(a.id) ?? []), f])
    }
    // 没认出来的：同一个素材别的段认出来的取中位数
    for (const c of missing) {
      if (faceFor.has(c.id)) continue
      const same = byAsset.get(c.assetId)
      if (same?.length) faceFor.set(c.id, { x: median(same.map((b) => b.x)), y: median(same.map((b) => b.y)), w: median(same.map((b) => b.w)), h: median(same.map((b) => b.h)) })
    }
    const nofaces = missing.filter((c) => !faceFor.has(c.id)).length
    if (nofaces) notes.push(`${nofaces} 段口播没认出人脸：人像格按画面上部居中取景（要准就 set_clip_face 标一下再重做）`)
  }

  // ⑨b 每段自己的取景：人会动（化妆、比划、侧身），在每段中间那条口播片段上量人脸框（长的段量三次取中位数）
  const stateFaces = new Map<number, { box: FaceBox; hostId: string }>()
  {
    useEditor.getState().setStatus(`卡片式口播：每段取景（${states.length} 段）…`)
    const assetOf = (c: Clip): Asset | undefined => project0.assets.find((a) => a.id === c.assetId)
    for (let i = 0; i < states.length; i += 1) {
      const a0 = F0 + Math.round(states[i].t * fps)
      const a1 = F0 + Math.round(stateEndSec(i) * fps)
      const midF = Math.round((a0 + a1) / 2)
      const clip = host.clips.find((c) => c.startFrame <= midF && midF < clipEndFrame(c))
      const a = clip ? assetOf(clip) : undefined
      if (!clip || !a || a.kind !== 'video') continue
      // 角色主播的水果：片段上标着整只的范围，窗口按它整只装进去，不用每段量人脸（人脸检测认不出水果）
      if (clip.face?.body) continue
      const url = window.desktop.toMediaUrl(a.path)
      const boxes: FaceBox[] = []
      for (const p of a1 - a0 > 4 * fps ? [0.3, 0.5, 0.7] : [0.5]) {
        const f = clamp(Math.round(a0 + (a1 - a0) * p), clip.startFrame, clipEndFrame(clip) - 1)
        const faces = await cvDetectFaces(url, (clip.inFrame + (f - clip.startFrame)) / fps).catch(() => [])
        const face = faces.find((x) => x.score >= 0.6)
        if (face) boxes.push(face)
      }
      if (!boxes.length) continue
      stateFaces.set(i, { box: { x: r4(median(boxes.map((b) => b.x))), y: r4(median(boxes.map((b) => b.y))), w: r4(median(boxes.map((b) => b.w))), h: r4(median(boxes.map((b) => b.h))) }, hostId: clip.id })
    }
  }

  // ⑩ 抠像（只抠这一段里的那一截）
  const cutouts: Array<{ host: Clip; asset: Asset; start: number; end: number; fresh: boolean; id: string }> = []
  if (person === 'cutout') {
    const effectId = await mattingEffect()
    if (!effectId) return fail('本机没装视频抠像模型（MODNet / BiRefNet）：设置 → AI 模型 → 抠像 下载一个，或者 person:"window" 用遮罩窗口')
    const assetOf = (c: Clip): Asset | undefined => project0.assets.find((a) => a.id === c.assetId)
    let k = 0
    for (const c of host.clips) {
      k += 1
      const a = assetOf(c)
      if (!a) continue
      const start = Math.max(c.startFrame, F0)
      const end = Math.min(clipEndFrame(c), F1)
      if (end - start < 1) continue
      const inF = c.inFrame + (start - c.startFrame)
      useEditor.getState().setStatus(`卡片式口播：抠像 ${k}/${host.clips.length}（${r2((end - start) / fps)} 秒，比较慢）…`)
      const r = await cutPerson(effectId, a, inF, end - start, fps)
      if ('error' in r) return fail(`抠像没做成（第 ${k} 段口播）：${r.error}。工程没动；可以换 person:"window" 用遮罩窗口`)
      const inProject = useEditor.getState().project.assets.some((x) => x.id === r.asset.id)
      cutouts.push({ host: c, asset: r.asset, start, end, fresh: !inProject, id: createId('clip') })
    }
    if (!cutouts.length) return fail('这一段里没有能抠的口播画面')
  }

  // ⑪ 纹理目录（随包实拍纹理；读不到时效果用程序纸纹）
  const tex = await window.desktop.bundledTextures().catch(() => ({ dir: null as string | null, files: [] as string[] }))
  const prevTexture = topicChanged || decorChanged ? undefined : runs[0]?.fx.effect?.params?.texture
  const texOwn = texture || (typeof prevTexture === 'string' ? prevTexture : '')
  const texKey = texOwn && texOwn !== 'auto' ? texOwn : talkDecor(decorKey).texture || TALK_TOPICS[topic].texture
  if (!tex.dir && texKey in TALK_REAL_TEXTURES) notes.push('找不到随包纹理目录（resources/mg/textures）：实拍纹理用程序纸纹代替')

  // ⑫ 改时间线（一次写进去，一步撤销）
  const project = useEditor.getState().project
  const timeline = getTimeline(project, tl0.id)
  const runsNow = talkCardRuns(timeline).filter((r) => overlaps(r.fx, F0, F1))
  const removeIds = new Set<string>()
  const restoreIds = new Set<string>()
  for (const r of runsNow) {
    removeIds.add(r.fx.id)
    for (const id of r.plan?.cl ?? []) removeIds.add(id)
    for (const id of r.plan?.hs ?? []) restoreIds.add(id)
  }
  const hostNow = { ...host, clips: host.clips.filter((c) => timeline.clips.some((x) => x.id === c.id)) }
  if (!hostNow.clips.length) return fail('口播片段在处理期间被删掉了，没改工程')
  const cues: CueSet = drawSubs ? collectCues(project, timeline, hostNow, F0, F1, fps, restoreIds) : { cues: [], hide: [], from: 'none' }
  const hideIds = new Set(cues.hide)
  let clips: Clip[] = timeline.clips
    .filter((c) => !removeIds.has(c.id))
    .map((c) => {
      let next = c
      if (restoreIds.has(c.id) && next.hidden) {
        const { hidden: _hidden, ...rest } = next
        next = rest as Clip
      }
      const face = faceFor.get(c.id)
      if (face) next = { ...next, face }
      if (hideIds.has(c.id)) next = { ...next, hidden: true }
      return next
    })
  let tracks: Track[] = timeline.tracks
  if (!tracks.some((t) => t.id === host.trackId)) return fail('口播那条轨在处理期间被删掉了，没改工程')
  let below = host.trackId
  let cutTrackId = ''
  if (cutouts.length) {
    const up = laneAbove(tracks, clips, below, F0, F1)
    if (!up) return fail('抠像人像那条轨建不出来')
    tracks = up.tracks
    cutTrackId = up.trackId
    below = up.trackId
  }
  const matTrackIds: string[] = []
  for (let i = 0; i < matTracks; i += 1) {
    const up = laneAbove(tracks, clips, below, F0, F1)
    if (!up) return fail(`第 ${i + 1} 条素材轨建不出来`)
    tracks = up.tracks
    matTrackIds.push(up.trackId)
    below = up.trackId
  }
  const fxLane = laneAbove(tracks, clips, below, F0, F1)
  if (!fxLane) return fail('卡片效果轨建不出来')
  tracks = fxLane.tracks
  let assets = project.assets
  const fxAsset = ensureEffectAsset(assets, TALK_CARD_ID, fps)
  if (!fxAsset) return fail('预览引擎里没有卡片式口播效果（fx-split-talk-card）')
  assets = fxAsset.assets
  const added: Clip[] = []
  const personIds: string[] = []
  for (const c of cutouts) {
    if (c.fresh && !assets.some((a) => a.id === c.asset.id)) assets = [...assets, c.asset]
    const id = c.id
    personIds.push(id)
    const face = faceFor.get(c.host.id) ?? c.host.face
    added.push({
      id,
      assetId: c.asset.id,
      trackId: cutTrackId,
      startFrame: c.start,
      inFrame: 0,
      outFrame: Math.max(1, Math.min(c.end - c.start, c.asset.durationFrames || c.end - c.start)),
      volume: 0,
      opacity: 1,
      hasVideo: true,
      hasAudio: false,
      ...(face ? { face } : {})
    })
  }
  if (!cutouts.length) personIds.push(...hostNow.clips.map((c) => c.id))
  for (const m of mats) {
    for (const seg of m.segs) {
      const id = createId('clip')
      m.ids.push(id)
      added.push({
        id,
        assetId: m.asset.id,
        trackId: matTrackIds[m.track],
        startFrame: seg.start,
        inFrame: seg.inFrame,
        outFrame: Math.max(seg.inFrame + 1, seg.outFrame),
        // 素材格只看画面：视频原声静音
        volume: 0,
        opacity: 1,
        ...clipStreamsForAsset(m.asset)
      })
    }
    // 第一张写进 m / mx（视频短了接着放的几段），多图的其余几张按顺序写进 g；第二格的素材写进 x
    const write = <T extends { m?: string; mx?: string[]; g?: string[][] }>(p: T): T => {
      if (m.idx === 0) return { ...p, m: m.ids[0], ...(m.ids.length > 1 ? { mx: m.ids.slice(1) } : {}) }
      const g = [...(p.g ?? [])]
      g[m.idx - 1] = [...m.ids]
      return { ...p, g }
    }
    const st = states[m.state]
    states[m.state] = m.part === 'x' && st.x ? { ...st, x: write(st.x) } : write(st)
  }
  // 每段的取景：记下是对着哪条人像片段量的（抠像时画的是抠好的那条，几何和原片一样）
  const cutoutOf = new Map(cutouts.map((c) => [c.host.id, c.id]))
  for (const [i, sf] of stateFaces) {
    const fc = cutouts.length ? cutoutOf.get(sf.hostId) : sf.hostId
    if (!fc || !hostNow.clips.some((c) => c.id === sf.hostId)) continue
    states[i] = { ...states[i], fb: [sf.box.x, sf.box.y, sf.box.w, sf.box.h], fc }
  }
  const plan: TalkCardPlan = {
    v: 1,
    s: states,
    ...(cues.cues.length ? { c: cues.cues } : {}),
    h: personIds,
    ...(hideIds.size ? { hs: [...hideIds] } : {}),
    ...(added.length ? { cl: added.map((c) => c.id) } : {}),
    pm: cutouts.length ? 'cutout' : 'window'
  }
  // 效果条上手调过的样式参数保留（重做只换方案），这一次给了的覆盖
  const base: Record<string, string | number | boolean> = { ...((runsNow[0]?.fx.effect?.params ?? {}) as Record<string, string | number | boolean>) }
  delete base.plan
  delete base.texDir
  if (topicChanged || decorChanged) {
    // 换了题材模板 / 装饰风格：旧的配色 / 纹理 / 字体 / 小标题样式不留，跟着新模板走（这一次点名的下面照样写上）
    delete base.theme
    delete base.texture
    delete base.font
    if (topicChanged) delete base.labelStyle
  }
  if (decorChanged) for (const [k] of DECOR_PARTS) delete base[k]
  const values: Record<string, string | number | boolean> = {
    ...base,
    plan: encodeTalkCardPlan(plan),
    texDir: tex.dir ?? '',
    topic,
    decor: decorKey,
    ...decorParts,
    ...(theme ? { theme } : {}),
    ...(texture ? { texture } : {}),
    ...(font ? { font } : {}),
    ...(labelStyle ? { labelStyle } : {}),
    ...(labels ? { labels } : {}),
    ...(args.subtitles !== undefined ? { subtitles: drawSubs } : {}),
    ...(num(args.subScale) !== undefined ? { subScale: clamp(num(args.subScale) as number, 0.6, 1.6) } : {}),
    ...(typeof args.ruled === 'boolean' ? { ruled: args.ruled } : {}),
    ...(typeof args.tint === 'boolean' ? { tint: args.tint } : {}),
    ...(transSec !== undefined ? { trans } : {}),
    ...(num(args.shadow) !== undefined ? { shadow: clamp(num(args.shadow) as number, 0, 1) } : {}),
    ...(num(args.zoom) !== undefined ? { zoom: clamp(num(args.zoom) as number, 0.5, 3) } : {}),
    // 海报版（decor spark）头带 / 脚带上的字
    ...(str(args.posterTitle) ? { posterTitle: str(args.posterTitle).slice(0, 14) } : {}),
    ...(str(args.posterBadge) ? { posterBadge: str(args.posterBadge).slice(0, 10) } : {}),
    ...(str(args.posterFoot) ? { posterFoot: str(args.posterFoot).slice(0, 16) } : {}),
    ...(str(args.posterTags) ? { posterTags: str(args.posterTags).slice(0, 60) } : {})
  }
  const fxDef = effectAssetById(TALK_CARD_ID)
  const fxClip: Clip = {
    id: createId('clip'),
    assetId: fxAsset.asset.id,
    trackId: fxLane.trackId,
    startFrame: F0,
    inFrame: 0,
    outFrame: F1 - F0,
    volume: 1,
    opacity: 1,
    hasVideo: true,
    hasAudio: false,
    effect: { id: TALK_CARD_ID, durationFrames: F1 - F0, params: fxDef ? compactEffectParams(fxDef, values) : values }
  }
  clips = [...clips, ...added, fxClip]
  useEditor.setState({
    project: { ...mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, tracks, clips })), assets }
  })
  useEditor.getState().selectClip(fxClip.id)
  useEditor.getState().setStatus(`卡片式口播：${states.length} 段版式已落到时间线`)

  // ⑬ 报告：轨道、上面 / 下面会互相影响的片段、抓帧时刻
  const finalTl = getTimeline(useEditor.getState().project, timeline.id)
  const trackName = (id: string): string => finalTl.tracks.find((t) => t.id === id)?.name ?? id
  const idxOf = (id: string): number => finalTl.tracks.findIndex((t) => t.id === id)
  const fxIdx = idxOf(fxLane.trackId)
  const hostIdx = idxOf(host.trackId)
  const visualTrack = (id: string): boolean => {
    const t = finalTl.tracks.find((x) => x.id === id)
    return Boolean(t && t.kind !== 'audio' && t.kind !== 'subtitle')
  }
  const aboveClips = finalTl.clips.filter((c) => !c.hidden && c.hasVideo && overlaps(c, F0, F1) && visualTrack(c.trackId) && idxOf(c.trackId) >= 0 && idxOf(c.trackId) < fxIdx)
  const belowClips = finalTl.clips.filter((c) => !c.hidden && c.hasVideo && overlaps(c, F0, F1) && visualTrack(c.trackId) && idxOf(c.trackId) > hostIdx && !c.effect)
  const nameOf = (c: Clip): string => useEditor.getState().project.assets.find((a) => a.id === c.assetId)?.name ?? c.id
  if (aboveClips.length) notes.push(`效果条上面还有 ${aboveClips.length} 段画面（${aboveClips.slice(0, 4).map(nameOf).join('、')}${aboveClips.length > 4 ? '…' : ''}）：会叠在卡片上面；不想要就删掉或挪到别处`)
  if (belowClips.length) notes.push(`口播下面的轨上这一段有 ${belowClips.length} 段画面（${belowClips.slice(0, 4).map(nameOf).join('、')}）：被卡片盖住、不单独显示`)
  const leftSubs = drawSubs ? finalTl.clips.filter((c) => !c.hidden && finalTl.tracks.find((t) => t.id === c.trackId)?.kind === 'subtitle' && overlaps(c, F0, F1)).length : 0
  if (leftSubs) notes.push(`还有 ${leftSubs} 条字幕片段跨在这一段的边上没隐藏，会压在卡片上（挪一下或删掉）`)
  const caps: number[] = []
  states.slice(0, 8).forEach((s, i) => {
    const dur = stateEndSec(i) - s.t
    caps.push(F0 / fps + s.t + Math.min(1.5, Math.max(0.5, dur * 0.6)))
  })
  if (states.length > 1) {
    const own = stateEndSec(1) - states[1].t
    const before = states[1].t - states[0].t
    const T = Math.max(0.12, Math.min(trans, own * 0.45, before * 0.6))
    caps.push(F0 / fps + states[1].t + T * 0.45)
  }
  const timesSec = [...new Set(caps.map((t) => r2(Math.min(F1 / fps - 0.5 / fps, t) + 0.5 / fps)))].sort((a, b) => a - b).slice(0, 10)
  previewLog.info('agent', '卡片式口播落地', { states: states.length, cues: cues.cues.length, mats: mats.length, cutouts: cutouts.length, hidden: hideIds.size, replaced: runsNow.length, sec: r2(totalSec) })
  return json({
    ok: true,
    message:
      `卡片式口播做好了：${states.length} 段版式、${r2(totalSec)} 秒（${r2(F0 / fps)}–${r2(F1 / fps)}），` +
      (characterHost
        ? `角色${cutouts.length ? '抠像（现成透明版），整只装在形状里' : '遮罩窗口（整只装进窗口）'}`
        : `人像${cutouts.length ? '抠像（头从形状上沿探出来）' : '遮罩窗口（按人脸取景）'}`) +
      `${runsNow.length ? '（替换了上一次做的）' : ''}`,
    题材模板: `${TALK_TOPICS[topic].name}（${topic}）${topicChanged ? '：换了模板，配色 / 纹理 / 字体跟着新模板走' : ''}`,
    装饰风格:
      decorKey === 'none'
        ? '不加装饰'
        : `${talkDecor(decorKey).name}（${decorKey}）：${talkDecor(decorKey).desc}${decorChanged ? '；换了风格，配色 / 纹理 / 字体跟着风格走' : ''}。装饰只画在空白处：人像框在人像格里、间隙的线在格子之间、小图形在没有东西的地方、花纹在卡片外和卡片边框带`,
    画幅: `${W}×${H}（${fr.orient === 'land' ? '横屏 / 方形版式' : '竖屏版式'}）`,
    字幕: subLine.replace('会隐藏', `已隐藏 ${hideIds.size} 条`),
    每段: perState,
    轨道: {
      口播: trackName(host.trackId),
      ...(cutTrackId ? { 抠像人像: trackName(cutTrackId) } : {}),
      ...(matTrackIds.length ? { 素材: matTrackIds.map(trackName).join(' / ') } : {}),
      卡片效果: trackName(fxLane.trackId),
      说明: '素材 / 抠像片段是工具按每段的时间摆的，别手动挪；效果条上面轨道的东西照常叠在最上层'
    },
    抓帧: {
      timesSec,
      看什么: '格子之间有没有重叠、人脸在不在人像格中间（没被切掉）、重点句 / 关键词是不是都在自己的格里没出格、字幕在字幕格里、切换那一帧人像是不是在挪位置、纹理底和卡片看不看得出来'
    },
    怎么改:
      '整段重做：再调 make_talk_cards（旧的先删掉、隐藏的字幕恢复，效果条上手调过的样式保留）；某段换版式：那一段给 layout（' +
      `${TALK_TEMPLATES.filter((t) => t.orient === fr.orient).map((t) => `${t.id} ${t.name}`).join('、')}）；人像形状：shape；` +
      `换题材模板：再调时给 topic（${TALK_TOPIC_KEYS.map((k) => `${k} ${TALK_TOPICS[k].name}`).join(' / ')}）；` +
      `换装饰风格：decor（none 不加 / ${TALK_DECORS.map((d) => `${d.key} ${d.name}`).join(' / ')}），单项改 bgPattern / frameStyle / gapStyle / freeStyle / borderStyle；` +
      '配色 / 纹理 / 字体 / 小标题 / 字幕大小 / 过渡时长：再调时给 theme / texture / font / labels / labelStyle / subScale / transSec，或者 set_packaging_params 改效果条（方案 plan 是工具写的，别手改）',
    ...(notes.length ? { 提醒: notes } : {})
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runTalkCardTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!TALK_CARD_TOOL_NAMES.has(name)) return null
  try {
    return await makeTool(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '卡片式口播失败', { tool: name, message })
    return fail(`卡片式口播没做成：${message}`)
  }
}
