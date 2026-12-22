/**
 * 运动口播（make_motion_talk）：口播主画面（讲话的人）始终在画面里，每说到一个重点，主画面就靠遮罩
 * （矩形 / 圆角 / 圆 / 椭圆 / 胶囊 / 拱门）和移动缩放给重点词、句子、素材腾出位置：
 * - 分区：主画面在上 / 下 / 中间 / 左 / 右 / 圆形，其余的格放文字或素材，互不重叠；
 * - 叠加：素材 / 文字铺在下层，主画面是盖在最上层的圆形或矩形小窗；
 * - 混合：L 形、接缝圆窗、双窗、田字格、主画面垫底 + 素材小窗……
 * 30 种基础版式 + 20 种混合版式（几何在 packages/preview-engine/src/motionTalkLayout.ts，画法在 splitMotionTalk.ts）。
 *
 * 一条 fx-split-motion-talk 效果条盖住整段口播；每一段用哪个版式、放什么写进隐藏参数 plan。
 * 落时间线（一次写进去，一步撤销）：
 * - 效果条放在口播那条轨上面，素材片段在两者之间的轨上（视频原声静音，比这一段多留一点给淡出）；
 * - 每段按原话对时间（和 anchor_quote 同一套词级对齐），比原话早 0.3 秒开始换版式；
 * - 字幕：这一段时间线上的字幕片段收进方案后隐藏（重做 / mode:"remove" 时恢复）；没有字幕片段按转写断句；
 * - 人脸框：口播片段没标的自动识别（主画面窗口按它取景），每段再量一次（人会动）。
 * 再调一次 = 整段重做：上一次放的素材删掉、隐藏的字幕恢复；效果条上手调过的样式参数保留。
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
  MOTION_TALK_BG_OPTIONS,
  MOTION_TALK_BORDER_OPTIONS,
  MOTION_TALK_FONT_OPTIONS,
  MOTION_TALK_ID,
  MOTION_TALK_REVEAL_OPTIONS,
  MOTION_TALK_SUB_OPTIONS,
  MOTION_TALK_THEMES,
  MT_EASES,
  MT_FAMILIES,
  MT_LAYOUTS,
  MT_LOOKS,
  MT_MG_KINDS,
  MT_SHAPES,
  MT_SHAPE_NAMES,
  MT_TEMPLATES,
  compactEffectParams,
  decodeMotionTalkPlan,
  effectAssetById,
  encodeMotionTalkPlan,
  motionGeom,
  motionHoldOf,
  motionLayout,
  motionLook,
  motionPlaceParts,
  motionTemplate,
  pickMotionLayouts,
  previewLog,
  type MtCue,
  type MtFamily,
  type MtKind,
  type MtMgKind,
  type MtPickHint,
  type MtPlan,
  type MtShape,
  type MtState
} from '@kb/preview-engine'
import { useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { anchorContext, anchorQuotes, autoKeyword, sentencesOf, type Sentence } from './agentPlanTools'
import { ensureEffectAsset, laneAbove } from './colorSplitTools'
import { cvDetectFaces } from './cv/cvClient'
import { groupTranscriptPhrases } from './packaging'
import { clamp, fail, json, num, r2, str, type Raw } from './windowBeatKit'

export const MOTION_TALK_TOOL_NAMES: ReadonlySet<string> = new Set(['make_motion_talk'])

/** 换版式比原话早多少秒开始：旧内容淡出、主画面挪到位，新内容正好在说到那句时进场 */
const LEAD_SEC = 0.3
/** 一个版式至少停多久 */
const MIN_STATE_SEC = 1.2
/** 第一段离开头不到这么久就从开头算起；再远就在开头补一段全屏主画面 */
const FIRST_SNAP_SEC = 1.5
/** 自动排版时一段至少说多久（几句短句并成一段） */
const AUTO_GROUP_SEC = 2.4

const KIND_ZH: Record<MtKind, string> = { host: '全屏主画面', word: '重点词', sentence: '重点句', keywords: '关键词', list: '要点清单', media: '素材', mg: '演示动画' }
const MG_ZH: Record<MtMgKind, string> = { steps: '步骤流程', counter: '数字滚动', bars: '柱状图', checklist: '打勾清单', compare: '对比', quote: '金句' }
const FAMILY_ZH: Record<MtFamily, string> = Object.fromEntries(MT_FAMILIES.map(([k, v]) => [k, v])) as Record<MtFamily, string>
const KIND_ALIAS: Record<string, MtKind> = {
  host: 'host',
  person: 'host',
  full: 'host',
  人像: 'host',
  主画面: 'host',
  word: 'word',
  重点词: 'word',
  大字: 'word',
  sentence: 'sentence',
  重点句: 'sentence',
  句子: 'sentence',
  keywords: 'keywords',
  keyword: 'keywords',
  关键词: 'keywords',
  list: 'list',
  清单: 'list',
  要点: 'list',
  media: 'media',
  素材: 'media',
  mg: 'mg',
  动画: 'mg'
}
/** 风格（只用哪几组版式）：split = 分区四组，base = 除混合外全部 */
const STYLE_GROUPS: Record<string, MtFamily[]> = {
  all: [],
  split: ['stack', 'band', 'side', 'shape'],
  base: ['stack', 'band', 'side', 'shape', 'pip'],
  stack: ['stack'],
  band: ['band'],
  side: ['side'],
  shape: ['shape'],
  pip: ['pip'],
  mix: ['mix']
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

// ── 数字（数字滚动要数得起来：「九十九元」→ 99元） ───────────────────────

const CN_DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const CN_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }

function cnToNumber(s: string): number | null {
  let total = 0
  let section = 0
  let digit = -1
  for (const ch of s) {
    if (ch in CN_DIGIT) digit = CN_DIGIT[ch] as number
    else if (ch in CN_UNIT) {
      section += (digit < 0 ? 1 : digit) * (CN_UNIT[ch] as number)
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

function counterValue(v: string): string | null {
  const s = v.trim()
  if (!s) return null
  if (/\d/.test(s)) return s
  const m = /^([零〇一二两三四五六七八九十百千万]+)(.*)$/u.exec(s)
  const n = m ? cnToNumber(m[1] as string) : null
  return m && n !== null ? `${n}${m[2]}` : null
}

const MONEY_RE = /(\d+(?:\.\d+)?|[零〇一二两三四五六七八九十百千万]{1,8})\s*(万元|块钱|元|%|％|倍)/u

function moneyOf(text: string): string | null {
  const m = MONEY_RE.exec(text)
  if (!m) return null
  const n = /^\d/.test(m[1] as string) ? Number(m[1]) : cnToNumber(m[1] as string)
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

function short(s: string, max = 22): string {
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

function listItemOf(s: string): string {
  const body = clean(s).replace(/^第[一二三四五六七八九十\d]+[步点条个招种件次][，,：:、\s]*/u, '')
  return (body.split(/[，,；;。]/u)[0] || body).slice(0, 14)
}

// ── 方案里的一段 ─────────────────────────────────────────────────────

type Spec = {
  no: number
  quote?: string
  at?: number
  kind: MtKind
  text?: string
  words?: string[]
  /** 素材：k = media 是主内容；文字类带 asset = 文字 + 配图 */
  asset?: Asset
  inSec?: number
  fit?: 'cover' | 'contain'
  mg?: MtMgKind
  value?: string
  label?: string
  layout?: string
  shape?: MtShape
  matched?: string
  note?: string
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
    const kindRaw = str(o.kind).toLowerCase()
    const words = wordsOf(o.words ?? o.keywords ?? o.items)
    const text = str(o.text)
    const quote = str(o.quote)
    const assetRef = str(o.asset ?? o.assetId ?? o.image)
    let mgRaw = str(o.mg).toLowerCase()
    const value = str(o.value)
    // kind 直接写动画名（counter / bars / steps …）也认
    if (!mgRaw && MT_MG_KINDS.some((x) => x === kindRaw)) mgRaw = kindRaw
    let kind: MtKind | undefined = kindRaw ? (KIND_ALIAS[kindRaw] ?? (MT_MG_KINDS.some((x) => x === kindRaw) ? 'mg' : undefined)) : undefined
    if (kindRaw && !kind) return bad(`kind「${kindRaw}」不认识（host / word / sentence / keywords / list / media / mg）`)
    if (!kind) kind = mgRaw ? 'mg' : assetRef && !text && !words?.length ? 'media' : words?.length && !text ? 'keywords' : text || quote ? 'sentence' : assetRef ? 'media' : 'host'
    const spec: Spec = { no, kind }
    if (quote) spec.quote = quote
    const atSec = num(o.atSec ?? o.startSec)
    if (atSec !== undefined) spec.at = Math.max(0, Math.round(atSec * fps))
    if (!quote && atSec === undefined && k > 0) return bad('要给 quote（这一段从哪句原话开始）或 atSec（时间线第几秒）')
    if (typeof o.label === 'string' && o.label.trim()) spec.label = o.label.trim().slice(0, 20)
    const layoutRaw = str(o.layout ?? o.template)
    if (layoutRaw) {
      const l = motionLayout(layoutRaw)
      if (!l) return bad(`layout「${layoutRaw}」不认识：给版式 id 或编号 1–${MT_LAYOUTS.length}（mode:"layouts" 列出全部）`)
      spec.layout = l.id
    }
    const shape = str(o.shape).toLowerCase()
    if (shape) {
      const sh = MT_SHAPES.find((x) => x === shape)
      if (!sh) return bad(`shape「${shape}」不认识（${MT_SHAPES.map((x) => `${x} ${MT_SHAPE_NAMES[x]}`).join(' / ')}）`)
      spec.shape = sh
    }
    if (assetRef) {
      const asset = assetByRef(project, assetRef)
      if (!asset) return bad(`素材库里没有「${assetRef}」（list_assets 查 id）`)
      if (!isPicture(asset)) return bad(`「${asset.name}」是${asset.kind === 'audio' ? '音频' : asset.kind}，素材要视频或图片`)
      if (hostAssets.has(asset.id)) return bad(`「${asset.name}」就是口播本身：素材放别的视频 / 图片`)
      if (kind === 'host') return bad('host（全屏主画面）这一段不放素材；要放素材用 kind:"media"')
      spec.asset = asset
      const inSec = num(o.inSec)
      if (inSec !== undefined) spec.inSec = Math.max(0, inSec)
      if (o.fit === 'contain' || o.fit === 'cover') spec.fit = o.fit
    }
    switch (kind) {
      case 'host':
        break
      case 'word': {
        const w = text || words?.[0] || ''
        if (!w && !quote) return bad('重点词要给 text（一两个词，可以用 **字** 标强调）')
        if (w) spec.text = w.slice(0, 16)
        break
      }
      case 'sentence':
        if (!text && !quote) return bad('重点句要给 text（可以用 **字** 标强调）')
        if (text) spec.text = text
        if (words?.length) spec.words = words.slice(0, 4)
        break
      case 'keywords':
        if (!words?.length) return bad('关键词要给 words（1–6 个词；只给一个 = 重点词大字）')
        spec.words = words.slice(0, 6)
        break
      case 'list':
        if (!words?.length) return bad('要点清单要给 words（每条一项，最多 6 条）')
        spec.words = words.slice(0, 6)
        break
      case 'media':
        if (!spec.asset) return bad('素材段要给 asset（素材 id，list_assets 查）')
        if (text) spec.text = text
        if (words?.length) spec.words = words.slice(0, 4)
        break
      case 'mg': {
        let mg = MT_MG_KINDS.find((x) => x === mgRaw)
        if (mgRaw && !mg) return bad(`mg「${mgRaw}」不认识（steps 步骤 / counter 数字滚动 / bars 柱状图 / checklist 打勾清单 / compare 对比 / quote 金句）`)
        if (!mg) mg = value ? (/[,，、\s]/.test(value) ? 'bars' : 'counter') : words && words.length >= 2 ? 'steps' : text ? 'quote' : undefined
        if (!mg) return bad('演示动画要给 mg（steps / counter / bars / checklist / compare / quote）')
        spec.mg = mg
        if (text) spec.text = text
        if (words?.length) spec.words = words.slice(0, 6)
        if (mg === 'counter') {
          const v = counterValue(value)
          if (!v) return bad('数字滚动要给 value（如 "99元"、"3倍"、"85%"）')
          spec.value = v
        } else if (mg === 'bars') {
          const nums = value.split(/[,，、|\s]+/).map(Number).filter((x) => Number.isFinite(x))
          if (nums.length < 2) return bad('柱状图要给 value（几根柱子的数，如 "30,60,90"），words 写柱子的名字')
          spec.value = nums.join(',')
        } else if (mg === 'compare') {
          if (!words || words.length < 2) return bad('对比要给 words:["左边（不对的）","右边（对的）"]')
        } else if (mg === 'steps' || mg === 'checklist') {
          if (!words || words.length < 2) return bad(`${MG_ZH[mg]}要给 words（2–5 项）`)
        } else if (mg === 'quote' && !text && !quote) return bad('金句要给 text')
        break
      }
    }
    out.push(spec)
  })
  return out
}

/** 没给 sections：按转写的句子自动排（自我介绍 / 结尾引导全屏 → 第几招成清单 → 金额成数字滚动 → 转折强调 → 结论金句 → 穿插素材 / 重点词 / 关键词） */
function autoSpecs(sentences: Sentence[], fps: number, mats: Asset[]): Spec[] {
  type Group = { start: number; end: number; items: Sentence[] }
  const groups: Group[] = []
  const minF = AUTO_GROUP_SEC * fps
  for (const s of sentences) {
    const cur = groups[groups.length - 1]
    const t = clean(s.text)
    const boundary = ORD_RE.test(t.slice(0, 6)) || CONTRAST_RE.test(t) || CONCLUDE_RE.test(t) || CTA_RE.test(t) || INTRO_RE.test(t) || Boolean(moneyOf(t))
    if (!cur || boundary || cur.end - cur.start >= minF) groups.push({ start: s.startFrame, end: s.endFrame, items: [s] })
    else {
      cur.items.push(s)
      cur.end = s.endFrame
    }
  }
  const tail = groups[groups.length - 1]
  if (groups.length > 1 && tail && tail.end - tail.start < MIN_STATE_SEC * fps && !CTA_RE.test(tail.items.map((x) => x.text).join(''))) {
    const prev = groups[groups.length - 2] as Group
    prev.items.push(...tail.items)
    prev.end = tail.end
    groups.pop()
  }
  const out: Spec[] = []
  const listItems: string[] = []
  let lastKind: MtKind | null = null
  let sinceMedia = 0
  let matIdx = 0
  groups.forEach((g, i) => {
    const first = clean(g.items[0]?.text ?? '')
    const all = g.items.map((x) => clean(x.text)).join('，')
    const at = Math.max(0, g.start - Math.round(LEAD_SEC * fps))
    const no = i + 1
    let spec: Spec
    const money = moneyOf(all)
    const kw = autoKeyword(first)?.keyword
    if (CTA_RE.test(all) && i >= groups.length - 2) spec = { no, at, kind: 'host' }
    else if (INTRO_RE.test(first)) spec = { no, at, kind: 'host' }
    else if (ORD_RE.test(first.slice(0, 6))) {
      listItems.push(listItemOf(first))
      spec = { no, at, kind: 'list', words: listItems.slice(-5) }
    } else if (money) {
      const said = g.items.find((x) => moneyOf(x.text))?.text ?? first
      spec = { no, at, kind: 'mg', mg: 'counter', value: money, text: short(said) }
    } else if (CONCLUDE_RE.test(first)) {
      const body = short(first.replace(CONCLUDE_RE, '').replace(/^[，,：:\s]*(记住)?[，,：:\s]*/u, '')) || short(first)
      spec = { no, at, kind: 'mg', mg: 'quote', text: body }
    } else if (mats.length && sinceMedia >= 2) {
      spec = { no, at, kind: 'media', asset: mats[matIdx % mats.length], text: emphasize(short(first, 16), kw) }
      matIdx += 1
    } else if (CONTRAST_RE.test(first)) {
      const word = CONTRAST_RE.exec(first)?.[1]
      spec = { no, at, kind: 'sentence', text: emphasize(short(first), word === '但是' || word === '可是' ? kw : word) }
    } else {
      const kws = [...new Set(g.items.map((x) => autoKeyword(x.text)?.keyword).filter((x): x is string => Boolean(x)))]
      if (lastKind === 'sentence' && kws.length >= 2) spec = { no, at, kind: 'keywords', words: kws.slice(0, 4) }
      else if (lastKind !== 'word' && kw && kw.length <= 6 && i % 4 === 3) spec = { no, at, kind: 'word', text: kw }
      else spec = { no, at, kind: 'sentence', text: emphasize(short(first), kw) }
    }
    sinceMedia = spec.kind === 'media' ? 0 : sinceMedia + 1
    lastKind = spec.kind
    out.push(spec)
  })
  return out
}

// ── 口播片段 ─────────────────────────────────────────────────────────

type Host = { trackId: string; clips: Clip[]; asset: Asset }

/** 口播：clipId 点名 > 带转写的视频片段最多（按总时长）的那条轨；同一条轨上的画面片段都算。上一次放的素材不算（skip） */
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
  return { trackId, clips, asset: assetOf(seed) as Asset }
}

type PrevRun = { fx: Clip; plan: MtPlan | null }

function motionTalkRuns(tl: Timeline): PrevRun[] {
  return tl.clips.filter((c) => c.effect?.id === MOTION_TALK_ID).map((fx) => ({ fx, plan: decodeMotionTalkPlan(fx.effect?.params?.plan) }))
}

const overlaps = (c: Clip, from: number, to: number): boolean => c.startFrame < to && from < clipEndFrame(c)

// ── 字幕 ─────────────────────────────────────────────────────────────

type CueSet = { cues: MtCue[]; hide: string[]; from: 'subtitles' | 'transcript' | 'none'; track?: string }

/** 字幕：这一段的字幕片段（字幕最多的那条字幕轨；用户自己隐藏的不算，上一次这个工具隐藏的照算）优先；没有就按转写断句 */
function collectCues(project: Project, tl: Timeline, host: Host, F0: number, F1: number, fps: number, prevHidden: Set<string>): CueSet {
  const assetOf = (c: Clip): Asset | undefined => project.assets.find((a) => a.id === c.assetId)
  const inRange = (c: Clip): boolean => {
    const mid = (c.startFrame + clipEndFrame(c)) / 2
    return mid >= F0 && mid < F1
  }
  let best: { track: Track; clips: Clip[] } | null = null
  for (const track of tl.tracks.filter((t) => t.kind === 'subtitle')) {
    const clips = tl.clips.filter((c) => c.trackId === track.id && (!c.hidden || prevHidden.has(c.id)) && assetOf(c)?.kind === 'subtitle' && inRange(c))
    if (clips.length && (!best || clips.length > best.clips.length)) best = { track, clips }
  }
  if (best) {
    const sorted = [...best.clips].sort((a, b) => a.startFrame - b.startFrame)
    const cues: MtCue[] = []
    /**
     * 只隐藏真正画进方案的那些字幕片段。原来隐藏的是这一段的**全部**字幕、画的却只有前 600 条
     * （空字幕、短于 0.05 秒的也跳过了）：二十多分钟的长口播，第 601 条以后的字幕在成片里整个消失。
     */
    const used: string[] = []
    for (const c of sorted) {
      if (cues.length >= 600) break
      let text = (assetOf(c)?.name ?? '').trim()
      if (!text) continue
      const kw = c.subtitle?.params?.keyword
      if (typeof kw === 'string' && kw.trim()) text = emphasize(text, kw.trim())
      const a = Math.max(0, (c.startFrame - F0) / fps)
      const b = Math.min((F1 - F0) / fps, (clipEndFrame(c) - F0) / fps)
      if (b - a > 0.05) {
        cues.push([a, b, text])
        used.push(c.id)
      }
    }
    return { cues, hide: used, from: 'subtitles', track: best.track.name }
  }
  const out: MtCue[] = []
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
  for (let i = 0; i + 1 < out.length; i += 1) {
    const cur = out[i] as MtCue
    const next = out[i + 1] as MtCue
    const gap = next[0] - cur[1]
    if (gap > 0 && gap < 0.3) cur[1] = next[0]
  }
  return { cues: out.slice(0, 600), hide: [], from: out.length ? 'transcript' : 'none' }
}

// ── 人脸 ─────────────────────────────────────────────────────────────

type FaceBox = { x: number; y: number; w: number; h: number }
const r4 = (v: number): number => Math.round(v * 10000) / 10000
const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0
const medianBox = (boxes: FaceBox[]): FaceBox => ({ x: r4(median(boxes.map((b) => b.x))), y: r4(median(boxes.map((b) => b.y))), w: r4(median(boxes.map((b) => b.w))), h: r4(median(boxes.map((b) => b.h))) })

async function detectFace(asset: Asset, clip: Clip, fps: number, samples: number): Promise<FaceBox | null> {
  try {
    if (asset.kind === 'image') {
      const r = await window.desktop.detectFaces(asset.path)
      if (!r.ok || !r.faces.length) return null
      const f = [...r.faces].sort((a, b) => b.w * b.h - a.w * a.h)[0]
      return f ? { x: r4(f.x), y: r4(f.y), w: r4(f.w), h: r4(f.h) } : null
    }
    const url = window.desktop.toMediaUrl(asset.path)
    const span = Math.max(1, clip.outFrame - clip.inFrame)
    const boxes: FaceBox[] = []
    for (const p of samples >= 3 ? [0.25, 0.5, 0.75] : [0.5]) {
      const faces = await cvDetectFaces(url, (clip.inFrame + span * p) / fps).catch(() => [])
      const f = faces.find((x) => x.score >= 0.6)
      if (f) boxes.push(f)
    }
    return boxes.length ? medianBox(boxes) : null
  } catch {
    return null
  }
}

// ── 素材段 ───────────────────────────────────────────────────────────

type MatSeg = { start: number; end: number; inFrame: number; outFrame: number }
type MatPlace = { state: number; asset: Asset; start: number; end: number; segs: MatSeg[]; track: number; ids: string[] }

function matSegments(asset: Asset, start: number, end: number, inSec: number | undefined, fps: number): { segs: MatSeg[]; note?: string } {
  const len = Math.max(1, end - start)
  if (asset.kind === 'image') return { segs: [{ start, end, inFrame: 0, outFrame: len }] }
  const total = Math.max(1, asset.durationFrames || Math.round((asset.durationSec || 0) * fps))
  const inF = clamp(Math.round((inSec ?? 0) * fps), 0, Math.max(0, total - 1))
  const avail = Math.max(1, total - inF)
  if (avail >= len) return { segs: [{ start, end, inFrame: inF, outFrame: inF + len }] }
  const segs: MatSeg[] = []
  let at = start
  // 循环片段的上限按需要的次数算（封顶 64）：原来固定 16 段，0.2 秒的素材撑不满 5 秒，后面的素材格是空的、提示却说「再放了一遍」
  const cap = Math.min(64, Math.ceil(len / avail))
  while (at < end && segs.length < cap) {
    const piece = Math.min(avail, end - at)
    segs.push({ start: at, end: at + piece, inFrame: inF, outFrame: inF + piece })
    at += piece
  }
  const cut = at < end ? `（素材太短，循环 ${cap} 次后还差 ${r2((end - at) / fps)} 秒，那一截素材格是空的）` : ''
  return { segs, note: `「${asset.name}」从 ${r2(inF / fps)} 秒起只有 ${r2(avail / fps)} 秒，比这一段（${r2(len / fps)} 秒）短：接着从入点再放了一遍${cut}` }
}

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

function contentOf(s: MtState): string {
  const pic = s.m || s.k === 'media' ? '素材' : ''
  switch (s.k) {
    case 'host':
      return '只有主画面 + 字幕'
    case 'word':
      return `「${s.tx ?? ''}」${pic ? ' + 素材' : ''}`
    case 'sentence':
      return `${s.tx ?? ''}${s.w?.length ? `｜关键词：${s.w.join('、')}` : ''}${pic ? ' + 素材' : ''}`
    case 'keywords':
    case 'list':
      return `${(s.w ?? []).join('、')}${pic ? ' + 素材' : ''}`
    case 'media':
      return s.tx ? `素材 + 「${s.tx}」` : s.w?.length ? `素材 + ${s.w.join('、')}` : '素材'
    case 'mg':
      return s.mg === 'counter' ? `${s.n ?? ''}${s.tx ? `（${s.tx}）` : ''}` : s.mg === 'bars' ? `${(s.w ?? []).join('、')} = ${s.n ?? ''}` : s.mg === 'quote' ? s.tx ?? '' : (s.w ?? []).join(' → ')
  }
}

const THEME_KEYS = Object.keys(MOTION_TALK_THEMES)
const keysOf = (list: ReadonlyArray<readonly [string, string]>): string[] => list.map(([k]) => k)

/** mode:"styles"：列出样式（视觉）和模板（题材搭配），不改工程 */
function stylesTool(): AgentToolResult {
  return json({
    ok: true,
    visualEdit: false,
    message: `运动口播共 ${MT_LOOKS.length} 种样式、${MT_TEMPLATES.length} 套模板。样式管视觉（look），模板 = 一个题材的现成搭配（template：样式 + 优先轮的版式 + 移动节奏 + 进场方式）`,
    样式: MT_LOOKS.map((l) => ({ id: l.id, 名字: l.name, 分组: l.group, 什么感觉: l.note })),
    模板: MT_TEMPLATES.map((t) => ({
      id: t.id,
      名字: t.name,
      适合: t.scene,
      样式: `${motionLook(t.look)?.name ?? t.look}（${t.look}）`,
      节奏: `${t.ease === 'spring' ? '弹性' : t.ease === 'snap' ? '快进慢停' : '平滑'} · ${t.reveal === 'wipe' ? '遮罩擦出' : t.reveal === 'slide' ? '滑入' : t.reveal === 'zoom' ? '缩放弹出' : '淡入'} · 过渡 ${t.trans} 秒`,
      优先版式: t.layouts.join(' / ')
    }))
  })
}

/** mode:"layouts"：列出 50 个版式（编号、id、名字、分组、能装什么），不改工程 */
function layoutsTool(): AgentToolResult {
  const holdZh = (h: string): string => (h === 'mt' ? '素材 + 文字' : h === 'tt' ? '重点句 + 关键词' : '一份内容')
  return json({
    ok: true,
    visualEdit: false,
    message: `运动口播共 ${MT_LAYOUTS.length} 个版式：基础 1–30，混合 31–50。sections 里 layout 写 id 或编号`,
    版式: MT_LAYOUTS.map((l) => ({
      编号: l.no,
      id: l.id,
      名字: l.name,
      分组: FAMILY_ZH[l.family],
      层次: l.layer === 'split' ? '分区（互不重叠）' : l.layer === 'over' ? '叠加（主画面小窗在上层）' : '垫底（主画面整屏，内容叠在上面）',
      能装: l.holds.length ? l.holds.map(holdZh).join(' / ') : '只有主画面',
      画幅: l.orient === 'p' ? '竖屏优先' : l.orient === 'l' ? '横屏优先' : '横竖都行',
      主画面: MT_SHAPE_NAMES[l.host.shape]
    }))
  })
}

/** mode:"remove"：删掉运动口播（效果条 + 工具放的素材片段），隐藏的字幕恢复显示；给了 startSec / endSec 只删和这段重叠的 */
function removeTool(args: Raw): AgentToolResult {
  const project = useEditor.getState().project
  const timeline = getTimeline(project)
  const fps = Math.max(1, project.fps)
  const a = num(args.startSec)
  const b = num(args.endSec)
  const from = a !== undefined ? Math.round(a * fps) : -Infinity
  const to = b !== undefined ? Math.round(b * fps) : Infinity
  const runs = motionTalkRuns(timeline).filter((r) => r.fx.startFrame < to && from < clipEndFrame(r.fx))
  if (!runs.length) return fail('时间线上没有运动口播（make_motion_talk 做的效果条）')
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
  previewLog.info('agent', '运动口播撤掉', { runs: runs.length, removed: removeIds.size, restored })
  return json({
    ok: true,
    message: `撤掉了 ${runs.length} 条运动口播：删掉效果条和工具放的 ${removeIds.size - runs.length} 段素材片段，${restored} 条字幕恢复显示`,
    抓帧: { timesSec: runs.map((r) => r2(r.fx.startFrame / fps + 1)), 看什么: '口播恢复整屏、字幕回到原来的位置' }
  })
}

async function makeTool(args: Raw): Promise<AgentToolResult> {
  const mode = str(args.mode)
  if (mode === 'remove') return removeTool(args)
  if (mode === 'layouts') return layoutsTool()
  if (mode === 'styles') return stylesTool()
  const project0 = useEditor.getState().project
  const tl0 = getTimeline(project0)
  const fps = Math.max(1, project0.fps)
  const W = Math.max(16, project0.width)
  const H = Math.max(16, project0.height)
  const dryRun = args.dryRun === true
  const notes: string[] = []
  const errors: string[] = []

  // ① 上一次放的（不当口播、重做时删掉 / 恢复）
  const runs0 = motionTalkRuns(tl0)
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
  if (F1 - F0 < Math.round(2 * fps)) return fail(`这一段太短（${r2((F1 - F0) / fps)} 秒），运动口播至少 2 秒`)
  const host: Host = { ...host0, clips: host0.clips.filter((c) => overlaps(c, F0, F1)) }
  // 给的范围整个落在口播轨的空档里：原来 dryRun 照样出方案，真做时却报「口播片段在处理期间被删掉了」（原因说错了）
  if (!host.clips.length) return fail(`${r2(F0 / fps)}–${r2(F1 / fps)} 秒这一段口播轨上没有片段（落在空档里了），换个范围`)
  const hostAssets = new Set(host.clips.map((c) => c.assetId))
  const runs = runs0.filter((r) => overlaps(r.fx, F0, F1))
  const prevHidden = new Set(runs.flatMap((r) => r.plan?.hs ?? []))

  // ③ 样式参数
  const check = (key: string, allowed: string[], what: string): string => {
    const v = str(args[key])
    if (v && !allowed.includes(v)) errors.push(`${key}「${v}」不认识（${what}：${allowed.join(' / ')}）`)
    return allowed.includes(v) ? v : ''
  }
  const theme = check('theme', THEME_KEYS, '配色')
  const bg = check('bg', keysOf(MOTION_TALK_BG_OPTIONS), '底')
  const font = check('font', keysOf(MOTION_TALK_FONT_OPTIONS), '字体')
  const subStyle = check('subStyle', keysOf(MOTION_TALK_SUB_OPTIONS), '字幕样式')
  const ease = check('ease', keysOf(MT_EASES), '主画面移动节奏')
  const reveal = check('reveal', keysOf(MOTION_TALK_REVEAL_OPTIONS), '内容进场')
  const borderColor = check('borderColor', keysOf(MOTION_TALK_BORDER_OPTIONS), '小窗描边颜色')
  // 模板（题材搭配）和样式（视觉）：这一次给了的 > 效果条上原来的（重做时保留）；template:"none" = 不用模板
  const templateArg = check('template', ['none', ...MT_TEMPLATES.map((t) => t.id)], '模板')
  const lookArg = check('look', ['classic', ...MT_LOOKS.map((l) => l.id)], '样式')
  const prevParams = (runs[0]?.fx.effect?.params ?? {}) as Record<string, unknown>
  const prevTemplate = typeof prevParams.template === 'string' ? prevParams.template : ''
  const tpl = templateArg === 'none' ? undefined : motionTemplate(templateArg || prevTemplate)
  const prevLook = typeof prevParams.look === 'string' && prevParams.look !== 'auto' ? prevParams.look : ''
  const lookShown = motionLook(lookArg || (templateArg ? '' : prevLook) || tpl?.look)
  // 风格：只用哪几组版式（字符串或数组）
  const styleList = (Array.isArray(args.style) ? (args.style as unknown[]).map(str) : str(args.style) ? str(args.style).split(/[,，、|\s]+/) : []).filter(Boolean)
  const families = new Set<MtFamily>()
  for (const s of styleList) {
    const g = STYLE_GROUPS[s]
    if (!g) errors.push(`style「${s}」不认识（${Object.keys(STYLE_GROUPS).join(' / ')}）`)
    else g.forEach((f) => families.add(f))
  }
  const drawSubs = args.subtitles !== false
  const transSec = num(args.transSec)
  const prevTrans = num(runs[0]?.fx.effect?.params?.trans)
  // 过渡时长：这一次给的 > 这一次换的模板 > 效果条上原来的 > 模板 > 0.55 秒
  const trans = clamp(transSec ?? (templateArg && tpl ? tpl.trans : undefined) ?? prevTrans ?? tpl?.trans ?? 0.55, 0.2, 1.5)

  // ④ 每一段：sections 点名 / 按转写自动排
  let specs: Spec[]
  const sectionsArg = Array.isArray(args.sections) ? (args.sections as unknown[]) : null
  if (sectionsArg && sectionsArg.length) {
    specs = parseSections(sectionsArg, project0, fps, hostAssets, errors)
  } else {
    const ctx = anchorContext(project0)
    const assetOfClip = new Map(tl0.clips.map((c) => [c.id, c.assetId]))
    let sentences = sentencesOf(ctx).filter((s) => s.startFrame >= F0 - 1 && s.startFrame < F1 && hostAssets.has(assetOfClip.get(s.hostClipId) ?? ''))
    if (!sentences.length) {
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
    specs = autoSpecs(sentences, fps, mats)
    notes.push(`没给 sections：按转写的 ${sentences.length} 句自动排了 ${specs.length} 段（自我介绍 / 结尾引导全屏、第几招成清单、金额成数字滚动、转折强调、结论金句、穿插重点词 / 关键词${mats.length ? ' / 素材' : ''}）；要更准就给 sections`)
  }
  if (errors.length) return fail(`有 ${errors.length} 处问题，工程没动`, { 问题: errors.slice(0, 16) })

  // ⑤ 原话对时间（按说话顺序往后找）
  const actx = anchorContext(project0)
  let floor = F0 / fps - 0.05
  let lastAnchor = -1
  for (const s of specs) {
    if (!s.quote) continue
    if (s.at !== undefined && sectionsArg) continue
    const [hit] = anchorQuotes(actx, [s.quote], { afterSec: floor })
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
    if (s.kind === 'sentence' && !s.text) s.text = short(hit.matched, 26)
    if (s.kind === 'word' && !s.text) s.text = autoKeyword(hit.matched)?.keyword ?? short(hit.matched, 6)
    if (s.kind === 'mg' && s.mg === 'quote' && !s.text) s.text = short(hit.matched, 26)
    if (hit.score < 0.85) s.note = `原话是近似对上的（${Math.round(hit.score * 100)}%）：「${hit.matched}」`
  }
  if (errors.length) return fail(`有 ${errors.length} 段对不上时间，工程没动`, { 问题: errors.slice(0, 16), 提示: 'quote 用转写里的原话（get_transcript 看），短一点、有特征；或者改用 atSec' })

  // ⑥ 排时间：第一段从开头算，一个版式至少停 MIN_STATE_SEC 秒
  specs.sort((a, b) => (a.at ?? F0) - (b.at ?? F0))
  if (!specs.length || (specs[0]?.at ?? F0) - F0 > FIRST_SNAP_SEC * fps) specs.unshift({ no: 0, kind: 'host', at: F0, note: '开头到第一段之间补了一段全屏主画面' })
  else (specs[0] as Spec).at = F0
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

  // ⑦ 版式
  const MEDIA_MARK = '__media__'
  const hints: MtPickHint[] = specs.map((s) => ({
    hold: motionHoldOf({ k: s.kind, m: s.asset ? MEDIA_MARK : undefined, tx: s.text, w: s.words }),
    kind: s.kind,
    ...(s.layout ? { want: s.layout } : {}),
    ...(s.asset?.width && s.asset?.height ? { aspect: s.asset.width / s.asset.height } : {}),
    ...(s.words?.length ? { items: s.words.length } : {})
  }))
  const lyIds = pickMotionLayouts(hints, W, H, families.size ? [...families] : undefined, tpl?.layouts)
  const states: MtState[] = specs.map((s, i) => ({
    t: ((s.at as number) - F0) / fps,
    k: s.kind,
    ly: lyIds[i] ?? 'full',
    ...(s.label ? { lb: s.label } : {}),
    ...(s.text ? { tx: s.text } : {}),
    ...(s.words?.length ? { w: s.words } : {}),
    ...(s.fit ? { fit: s.fit } : {}),
    ...(s.mg ? { mg: s.mg } : {}),
    ...(s.value ? { n: s.value } : {}),
    ...(s.shape ? { sh: s.shape } : {})
  }))
  const totalSec = (F1 - F0) / fps
  const stateEndSec = (i: number): number => (i + 1 < states.length ? (states[i + 1] as MtState).t : totalSec)

  // 版式装不下的内容：提醒（不报错，画法会把文字改成素材下面的说明 / 关键词挤在句子下面）
  states.forEach((st, i) => {
    const probe = { ...st, ...(specs[i]?.asset ? { m: MEDIA_MARK } : {}) }
    const placed = motionPlaceParts(probe, motionGeom(W, H, probe))
    const l = motionLayout(st.ly)
    if (placed.dropped.length && l) {
      const what = placed.dropped.map((d) => (d === 'media' ? '素材' : d === 'chips' ? '关键词' : '文字')).join('、')
      notes.push(`第 ${i + 1} 段的版式「${l.no}. ${l.name}」放不下${what}，没画：换一个能装「素材 + 文字」的版式（mode:"layouts" 看「能装」）`)
    }
    if (placed.caption && l && specs[i]?.layout) notes.push(`第 ${i + 1} 段的版式「${l.no}. ${l.name}」只有一格：文字放成了素材下面的一行说明`)
    if (placed.empty > 0 && l && st.k !== 'host') notes.push(`第 ${i + 1} 段的版式「${l.no}. ${l.name}」是两格版式，这一段只有一份内容，有一格空着：补一份内容（素材段加 text / 文字段加 asset），或者换单格版式`)
  })

  // ⑧ 素材段（比这段多留一点给淡出）
  const tailF = Math.round((0.3 * trans + 0.1) * fps)
  const mats: MatPlace[] = []
  specs.forEach((s, i) => {
    if (!s.asset) return
    const start = F0 + Math.round((states[i] as MtState).t * fps)
    const end = Math.min(F1, F0 + Math.round(stateEndSec(i) * fps) + tailF)
    const placed = matSegments(s.asset, start, end, s.inSec, fps)
    mats.push({ state: i, asset: s.asset, start, end, segs: placed.segs, track: 0, ids: [] })
    if (placed.note) notes.push(placed.note)
  })
  const matTracks = assignMatTracks(mats)

  const cues0: CueSet = drawSubs ? collectCues(project0, tl0, host, F0, F1, fps, prevHidden) : { cues: [], hide: [], from: 'none' }
  const px = (r?: { w: number; h: number }): string | undefined => (r ? `${Math.round(r.w)}×${Math.round(r.h)}` : undefined)
  const perState = states.slice(0, 40).map((s, i) => {
    const spec = specs[i] as Spec
    const probe = { ...s, ...(spec.asset ? { m: MEDIA_MARK } : {}) }
    const g = motionGeom(W, H, probe)
    const placed = motionPlaceParts(probe, g)
    const l = g.layout
    return {
      第几段: i + 1,
      开始秒: r2(F0 / fps + s.t),
      停留秒: r2(stateEndSec(i) - s.t),
      放什么: s.k === 'mg' ? `${KIND_ZH.mg}·${MG_ZH[s.mg ?? 'steps']}` : KIND_ZH[s.k],
      内容: contentOf({ ...s, ...(spec.asset ? { m: MEDIA_MARK } : {}) }),
      版式: `${l.no}. ${l.name}（${l.id}，${FAMILY_ZH[l.family]}）`,
      主画面: `${MT_SHAPE_NAMES[g.host.shape]} ${px(g.host)}${l.layer === 'over' ? '，小窗盖在上层' : l.layer === 'under' ? '，整屏垫底' : ''}`,
      格子像素: {
        ...(placed.media ? { 素材格: placed.media.full ? '整屏' : px(placed.media) } : {}),
        ...(placed.text ? { 文字格: px(placed.text) } : {}),
        ...(placed.chips ? { 关键词格: px(placed.chips) } : {}),
        字幕: px(g.sub)
      },
      ...(spec.matched ? { 对上的原话: spec.matched } : {}),
      ...(spec.note ? { 提醒: spec.note } : {})
    }
  })
  const usedFamilies = [...new Set(states.map((s) => motionLayout(s.ly)?.family).filter((f): f is MtFamily => Boolean(f)))].map((f) => FAMILY_ZH[f])
  const styleLine = `${tpl ? `模板「${tpl.name}」（${tpl.id}），` : ''}样式「${lookArg === 'classic' ? '经典' : lookShown ? `${lookShown.group}·${lookShown.name}` : '经典'}」${lookShown && lookArg !== 'classic' ? `（${lookShown.id}）` : ''}`
  const subLine = !drawSubs
    ? '不画字幕（subtitles:false）：时间线上的字幕片段照常显示，可能压到文字或小窗'
    : cues0.from === 'subtitles'
      ? `${cues0.cues.length} 条，来自字幕轨「${cues0.track}」（这些字幕片段会隐藏，字画在每个版式的字幕位置）`
      : cues0.from === 'transcript'
        ? `${cues0.cues.length} 条，按转写断句（时间线上这一段没有字幕片段）`
        : '这一段没有字幕也没有转写：不画字幕'

  if (dryRun) {
    return json({
      ok: true,
      dryRun: true,
      message: `只是方案，工程没动：${states.length} 段、${r2(totalSec)} 秒（${r2(F0 / fps)}–${r2(F1 / fps)}），用到 ${usedFamilies.join(' / ')}`,
      样式: styleLine,
      画幅: `${W}×${H}`,
      口播: `${host.asset.name}（${host.clips.length} 段片段）`,
      字幕: subLine,
      每段: perState,
      ...(mats.length ? { 素材: mats.map((m) => ({ 第几段: m.state + 1, 素材: m.asset.name, 摆成: `${m.segs.length} 段片段` })) } : {}),
      ...(notes.length ? { 提醒: notes } : {})
    })
  }

  // ⑨ 人脸框：口播片段没标的识别一次
  const faceFor = new Map<string, FaceBox>()
  const assetOf0 = (c: Clip): Asset | undefined => project0.assets.find((a) => a.id === c.assetId)
  const missing = host.clips.filter((c) => !(c.face && c.face.w > 0 && c.face.h > 0))
  if (missing.length) {
    useEditor.getState().setStatus(`运动口播：识别人脸（${missing.length} 段）…`)
    const byAsset = new Map<string, FaceBox[]>()
    for (const c of missing.slice(0, 24)) {
      const a = assetOf0(c)
      if (!a) continue
      const f = await detectFace(a, c, fps, missing.length <= 8 ? 3 : 1)
      if (!f) continue
      faceFor.set(c.id, f)
      byAsset.set(a.id, [...(byAsset.get(a.id) ?? []), f])
    }
    for (const c of missing) {
      if (faceFor.has(c.id)) continue
      const same = byAsset.get(c.assetId)
      if (same?.length) faceFor.set(c.id, medianBox(same))
    }
    const nofaces = missing.filter((c) => !faceFor.has(c.id)).length
    if (nofaces) notes.push(`${nofaces} 段口播没认出人脸：主画面窗口按画面上部居中取景（要准就 set_clip_face 标一下再重做）`)
  }

  // ⑨b 每段自己的取景：在每段中间那条口播片段上量人脸框（长的段量三次取中位数）
  const stateFaces = new Map<number, { box: FaceBox; hostId: string }>()
  useEditor.getState().setStatus(`运动口播：每段取景（${states.length} 段）…`)
  for (let i = 0; i < states.length; i += 1) {
    if ((states[i] as MtState).k === 'host') continue
    const a0 = F0 + Math.round((states[i] as MtState).t * fps)
    const a1 = F0 + Math.round(stateEndSec(i) * fps)
    const midF = Math.round((a0 + a1) / 2)
    const clip = host.clips.find((c) => c.startFrame <= midF && midF < clipEndFrame(c))
    const a = clip ? assetOf0(clip) : undefined
    if (!clip || !a || a.kind !== 'video') continue
    // 角色主播的水果：窗口按片段上标的整只范围取景，不用每段量人脸（人脸检测认不出水果）
    if (clip.face?.body) continue
    const url = window.desktop.toMediaUrl(a.path)
    const boxes: FaceBox[] = []
    for (const p of a1 - a0 > 4 * fps ? [0.3, 0.5, 0.7] : [0.5]) {
      const f = clamp(Math.round(a0 + (a1 - a0) * p), clip.startFrame, clipEndFrame(clip) - 1)
      const faces = await cvDetectFaces(url, (clip.inFrame + (f - clip.startFrame)) / fps).catch(() => [])
      const face = faces.find((x) => x.score >= 0.6)
      if (face) boxes.push(face)
    }
    if (boxes.length) stateFaces.set(i, { box: medianBox(boxes), hostId: clip.id })
  }

  // ⑩ 改时间线（一次写进去，一步撤销）
  const project = useEditor.getState().project
  const timeline = getTimeline(project, tl0.id)
  const runsNow = motionTalkRuns(timeline).filter((r) => overlaps(r.fx, F0, F1))
  const removeIds = new Set<string>()
  const restoreIds = new Set<string>()
  for (const r of runsNow) {
    removeIds.add(r.fx.id)
    for (const id of r.plan?.cl ?? []) removeIds.add(id)
    for (const id of r.plan?.hs ?? []) restoreIds.add(id)
  }
  const hostNow = { ...host, clips: host.clips.filter((c) => timeline.clips.some((x) => x.id === c.id)) }
  if (!hostNow.clips.length) return fail('口播片段在处理期间被删掉了，没改工程')
  /**
   * 识别人脸那几步要等几秒到几十秒，期间用户可能动了工程。上面的方案（每段时间、素材片段、取景）
   * 都是按开始时那份工程算的：素材被删了，新片段就引用一个不存在的素材；口播被挪 / 裁过，版式时间和人脸框就对不上。
   * 这两种情况不写，让用户重做一次（重做很快，人脸框已经在缓存里）。
   */
  const missingAsset = mats.find((m) => !project.assets.some((a) => a.id === m.asset.id))
  if (missingAsset) return fail(`处理期间素材「${missingAsset.asset.name}」被删掉了，没改工程：再调一次 make_motion_talk`)
  const shifted = host.clips.some((c) => {
    const now = timeline.clips.find((x) => x.id === c.id)
    return Boolean(now && (now.startFrame !== c.startFrame || now.inFrame !== c.inFrame || now.outFrame !== c.outFrame))
  })
  if (shifted) return fail('处理期间口播片段被移动或裁剪过，方案的时间对不上了，没改工程：再调一次 make_motion_talk')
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
  /**
   * 角色主播的水果（主画面带着现成透明版、片段上标着整只的范围）：透明版放在主画面上面一条轨（逐帧对齐、静音）。
   * 窗口里画透明版、按窗口形状把整只（连垂着的手）装进去 —— 带背景的主画面要盖满窗口，
   * 上下分屏的横条、圆窗里只装得下一张脸；整屏的段还是画带背景的主画面。
   */
  const cutClips: Clip[] = []
  const fruitCuts = hostNow.clips
    .filter((c) => c.face?.body)
    .map((c) => {
      const a = project.assets.find((x) => x.id === c.assetId)
      const m = a?.matte ? project.assets.find((x) => x.id === a.matte?.assetId && x.kind === 'video' && x.path) : undefined
      return m ? { c, m } : null
    })
    .filter((x): x is { c: Clip; m: Asset } => x !== null)
  if (fruitCuts.length) {
    const up = laneAbove(tracks, clips, below, F0, F1)
    if (!up) return fail('角色透明版那条轨建不出来')
    tracks = up.tracks
    below = up.trackId
    for (const { c, m } of fruitCuts) {
      const start = Math.max(c.startFrame, F0)
      const end = Math.min(clipEndFrame(c), F1)
      const inFrame = c.inFrame + (start - c.startFrame)
      const outFrame = Math.min(m.durationFrames ?? Math.round(m.durationSec * fps), inFrame + (end - start))
      if (end - start < 1 || outFrame - inFrame < 1) continue
      const face = clips.find((x) => x.id === c.id)?.face ?? c.face
      cutClips.push({
        id: createId('clip'),
        assetId: m.id,
        trackId: up.trackId,
        startFrame: start,
        inFrame,
        outFrame,
        volume: 0,
        opacity: 1,
        ...clipStreamsForAsset(m),
        hasAudio: false,
        ...(face ? { face } : {})
      })
    }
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
  if (!fxLane) return fail('运动口播效果轨建不出来')
  tracks = fxLane.tracks
  const fxAsset = ensureEffectAsset(project.assets, MOTION_TALK_ID, fps)
  if (!fxAsset) return fail('预览引擎里没有运动口播效果（fx-split-motion-talk）')
  const assets = fxAsset.assets
  const added: Clip[] = [...cutClips]
  for (const m of mats) {
    for (const seg of m.segs) {
      const id = createId('clip')
      m.ids.push(id)
      added.push({
        id,
        assetId: m.asset.id,
        trackId: matTrackIds[m.track] as string,
        startFrame: seg.start,
        inFrame: seg.inFrame,
        outFrame: Math.max(seg.inFrame + 1, seg.outFrame),
        // 素材只看画面：视频原声静音
        volume: 0,
        opacity: 1,
        ...clipStreamsForAsset(m.asset)
      })
    }
    const st = states[m.state] as MtState
    states[m.state] = { ...st, m: m.ids[0], ...(m.ids.length > 1 ? { mx: m.ids.slice(1) } : {}) }
  }
  for (const [i, sf] of stateFaces) {
    if (!hostNow.clips.some((c) => c.id === sf.hostId)) continue
    states[i] = { ...(states[i] as MtState), fb: [sf.box.x, sf.box.y, sf.box.w, sf.box.h], fc: sf.hostId }
  }
  const plan: MtPlan = {
    v: 1,
    s: states,
    ...(cues.cues.length ? { c: cues.cues } : {}),
    h: hostNow.clips.map((c) => c.id),
    ...(cutClips.length ? { hc: cutClips.map((c) => c.id) } : {}),
    ...(hideIds.size ? { hs: [...hideIds] } : {}),
    ...(added.length ? { cl: added.map((c) => c.id) } : {})
  }
  // 效果条上手调过的样式参数保留（重做只换方案），这一次给了的覆盖
  const base: Record<string, string | number | boolean> = { ...((runsNow[0]?.fx.effect?.params ?? {}) as Record<string, string | number | boolean>) }
  delete base.plan
  // 换了模板：原来手调的视觉和节奏让给新模板（这一次另给了的照样覆盖）；换了样式：配色 / 字体 / 字幕 / 描边色让给新样式
  if (templateArg) for (const k of ['template', 'look', 'theme', 'font', 'subStyle', 'ease', 'reveal', 'bg', 'borderColor', 'trans']) delete base[k]
  if (lookArg) for (const k of ['theme', 'font', 'subStyle', 'borderColor']) delete base[k]
  const nums: Array<[string, number, number]> = [
    ['subScale', 0.6, 1.6],
    ['border', 0, 1],
    ['round', 0, 2.5],
    ['shadow', 0, 1],
    ['zoom', 0.5, 3],
    ['decor', 0, 1]
  ]
  const values: Record<string, string | number | boolean> = {
    ...base,
    plan: encodeMotionTalkPlan(plan),
    ...(templateArg && templateArg !== 'none' ? { template: templateArg } : {}),
    ...(lookArg ? { look: lookArg } : {}),
    ...(templateArg && tpl && transSec === undefined ? { trans } : {}),
    ...(theme ? { theme } : {}),
    ...(bg ? { bg } : {}),
    ...(font ? { font } : {}),
    ...(subStyle ? { subStyle } : {}),
    ...(ease ? { ease } : {}),
    ...(reveal ? { reveal } : {}),
    ...(borderColor ? { borderColor } : {}),
    ...(args.subtitles !== undefined ? { subtitles: drawSubs } : {}),
    ...(typeof args.divider === 'boolean' ? { divider: args.divider } : {}),
    ...(typeof args.push === 'boolean' ? { push: args.push } : {}),
    ...(typeof args.filmFx === 'boolean' ? { filmFx: args.filmFx } : {}),
    ...(typeof args.tone === 'boolean' ? { tone: args.tone } : {}),
    ...(transSec !== undefined ? { trans } : {}),
    ...Object.fromEntries(nums.filter(([k]) => num(args[k]) !== undefined).map(([k, lo, hi]) => [k, clamp(num(args[k]) as number, lo, hi)]))
  }
  const fxDef = effectAssetById(MOTION_TALK_ID)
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
    effect: { id: MOTION_TALK_ID, durationFrames: F1 - F0, params: fxDef ? compactEffectParams(fxDef, values) : values }
  }
  clips = [...clips, ...added, fxClip]
  useEditor.setState({
    project: { ...mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, tracks, clips })), assets }
  })
  useEditor.getState().selectClip(fxClip.id)
  useEditor.getState().setStatus(`运动口播：${states.length} 段版式已落到时间线`)

  // ⑪ 报告：轨道、上面 / 下面会互相影响的片段、抓帧时刻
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
  if (aboveClips.length) notes.push(`效果条上面还有 ${aboveClips.length} 段画面（${aboveClips.slice(0, 4).map(nameOf).join('、')}${aboveClips.length > 4 ? '…' : ''}）：会叠在最上层；不想要就删掉或挪到别处`)
  if (belowClips.length) notes.push(`口播下面的轨上这一段有 ${belowClips.length} 段画面（${belowClips.slice(0, 4).map(nameOf).join('、')}）：被运动口播盖住、不单独显示`)
  const leftSubs = drawSubs ? finalTl.clips.filter((c) => !c.hidden && finalTl.tracks.find((t) => t.id === c.trackId)?.kind === 'subtitle' && overlaps(c, F0, F1)).length : 0
  if (leftSubs) notes.push(`还有 ${leftSubs} 条字幕片段跨在这一段的边上没隐藏，会压在画面上（挪一下或删掉）`)
  const caps: number[] = []
  states.slice(0, 8).forEach((s, i) => {
    const dur = stateEndSec(i) - s.t
    caps.push(F0 / fps + s.t + Math.min(1.5, Math.max(0.6, dur * 0.6)))
  })
  if (states.length > 1) {
    const own = stateEndSec(1) - (states[1] as MtState).t
    const before = (states[1] as MtState).t - (states[0] as MtState).t
    const T = Math.max(0.12, Math.min(trans, own * 0.45, before * 0.6))
    caps.push(F0 / fps + (states[1] as MtState).t + T * 0.45)
  }
  const timesSec = [...new Set(caps.map((t) => r2(Math.min(F1 / fps - 0.5 / fps, t) + 0.5 / fps)))].sort((a, b) => a - b).slice(0, 10)
  previewLog.info('agent', '运动口播落地', { states: states.length, cues: cues.cues.length, mats: mats.length, hidden: hideIds.size, replaced: runsNow.length, sec: r2(totalSec) })
  return json({
    ok: true,
    message: `运动口播做好了：${states.length} 段、${r2(totalSec)} 秒（${r2(F0 / fps)}–${r2(F1 / fps)}），用到 ${usedFamilies.join(' / ')}${runsNow.length ? '（替换了上一次做的）' : ''}`,
    样式: styleLine,
    画幅: `${W}×${H}`,
    字幕: subLine.replace('会隐藏', `已隐藏 ${hideIds.size} 条`),
    每段: perState,
    轨道: {
      口播: trackName(host.trackId),
      ...(cutClips.length ? { 角色透明版: `${trackName(cutClips[0]?.trackId ?? '')}（窗口里画透明版，整只角色连手装进形状）` } : {}),
      ...(matTrackIds.length ? { 素材: matTrackIds.map(trackName).join(' / ') } : {}),
      运动口播效果: trackName(fxLane.trackId),
      说明: '素材片段是工具按每段的时间摆的，别手动挪；效果条上面轨道的东西照常叠在最上层'
    },
    抓帧: {
      timesSec,
      看什么: '主画面窗口和文字 / 素材有没有重叠（分区版式不该重叠，小窗不该压字）、人脸在不在窗口中间、字有没有出格、字幕在不在字幕位置、切换那一帧主画面是不是在挪 / 变形'
    },
    怎么改:
      '整段重做：再调 make_motion_talk（旧的先删掉、隐藏的字幕恢复，效果条上手调过的样式保留）；某段换版式：那一段给 layout（id 或编号 1–50，mode:"layouts" 列全部）；' +
      '主画面形状：shape；只用某几组版式：style（split / stack / band / side / shape / pip / mix / base）；换题材搭配：template，换视觉：look（mode:"styles" 列出全部）；' +
      '配色 / 底 / 字体 / 字幕样式 / 过渡 / 进场 / 描边 / 装饰强度：再调时给对应参数，' +
      '或者 set_packaging_params 改效果条（方案 plan 是工具写的，别手改）',
    ...(notes.length ? { 提醒: notes } : {})
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runMotionTalkTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!MOTION_TALK_TOOL_NAMES.has(name)) return null
  try {
    return await makeTool(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '运动口播失败', { tool: name, message })
    return fail(`运动口播没做成：${message}`)
  }
}
