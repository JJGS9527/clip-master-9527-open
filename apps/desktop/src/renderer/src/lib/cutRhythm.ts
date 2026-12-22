/**
 * 切镜节奏体检（check_cut_rhythm 的算法部分，纯函数）。
 *
 * 把当前时间线按「每一帧最上层看得见的画面」切成镜头，量每分钟刀数、镜头时长分布、A-roll / B-roll 占比、回脸间隔，
 * 再把每个切点和台词对齐（贴句首 / 说话中 / 停顿 / 跳切切断了词），和 18 条参考片的题材基线比
 * （数字和 cutLanguageSkill.ts 的 cut-benchmarks 是同一份，分析脚本在 tmp-audit/ref-video/）。
 *
 * 口径和参考片的分析脚本一致（analyze_cuts.py / genre_report.py），「比参考片快多少」才有意义：
 * - 人声段 = 词间隔 ≤0.35 s 的并成一段；段首 / 段尾 0.35 s 以内算段首 / 段尾，段外 2 s 以内算停顿，再远算无人声；
 * - 贴句首 = 切点离最近的句首 ≤0.35 s；
 * - 回脸间隔 = 相邻两段人脸（连续的 A-roll 并成一段）的起点间隔。
 *
 * 镜头 = 画面真的变了：同一片段被上层切开后又露出来算两个镜头；同一素材、同一条轨、源帧连续的相邻片段（只是被分割过）不算切点。
 * A-roll = 说话的视频素材（转写里每分钟 ≥20 个词），人脸分屏（fx-split-head-* / fx-split-pip）盖着的 B-roll 也算人在画面里；
 * 画面素材都没有转写时按人不出镜算（TTS / 旁白配画面是最常见的情况），全部画面当 B-roll，不比人脸占比。
 *
 * 只依赖 project-schema（tmp-audit/cut-rhythm-check.cjs 离线跑）。
 */
import {
  audioSoloActive,
  clipEndFrame,
  clipIsPreviewHidden,
  getTimeline,
  isEffectChainAsset,
  trackGroup,
  trackPlaysAudio,
  type Asset,
  type Clip,
  type Project,
  type Timeline
} from '@kb/project-schema'
import { speechSyncIssues } from './speechVisualSync'

export const CUT_RHYTHM_STYLES = ['auto', 'podcast', 'history', 'review', 'voiceover', 'vlog', 'silent', 'tutorial'] as const
type Style = Exclude<(typeof CUT_RHYTHM_STYLES)[number], 'auto'>

type Range = readonly [number, number]

type Baseline = {
  label: string
  /** 每分钟刀数：低、高、中位 */
  cpm: readonly [number, number, number]
  /** 镜头时长中位（秒）：低、高、中位 */
  median: readonly [number, number, number]
  /** 短于 2 s 的镜头占镜头数 */
  under2: Range
  /** 超过 15 s 的镜头占时长 */
  over15: Range
  /** A-roll（人在画面里）占时长 */
  aTime?: Range
  /** 回脸间隔中位（秒） */
  faceGap?: Range
  /** 切点贴句首 ±0.35 s 的比例 */
  sentStart?: Range
  /** 切点落在说话中（人声段中间）的比例 */
  midSpeech?: Range
  /** 前 30 秒切几刀 */
  hook30?: Range
  /** 单镜超过这么长就列出来（秒）：人脸 / B-roll */
  longA: number
  longB: number
  /** 第一句话超过这个秒数才出现就提示 */
  firstWordSec: number
  note: string
}

/** 18 条参考片逐帧核验后的实测（视频参考分析/总览.md 的逐条数字取范围） */
const BASELINES: Record<Style, Baseline> = {
  podcast: {
    label: '访谈播客（4 条）',
    cpm: [1.8, 4.0, 2.9],
    median: [7.2, 12.5, 8.4],
    under2: [0.05, 0.16],
    over15: [0.75, 0.9],
    aTime: [0.99, 1],
    sentStart: [0.45, 0.6],
    midSpeech: [0.49, 0.61],
    hook30: [1, 6],
    longA: 180,
    longB: 15,
    firstWordSec: 2.5,
    note: '换人才切，问完画面先到 0.15–0.35 s；嘉宾回答单镜 17–45 s，内容在推进时 60 s 以上不切也正常；全景 5–9 s 透气'
  },
  history: {
    label: '历史访谈 + 史料图（1 条）',
    cpm: [2.0, 2.0, 2.0],
    median: [10, 10, 10],
    under2: [0.04, 0.04],
    over15: [0.87, 0.87],
    aTime: [0.96, 0.96],
    faceGap: [66, 66],
    sentStart: [0.45, 0.45],
    midSpeech: [0.5, 0.5],
    hook30: [1, 6],
    longA: 120,
    longB: 20,
    firstWordSec: 2.5,
    note: '说出人名 / 地名 / 器物才上史料图（全屏约 9 s、侧边卡约 11 s），其余时间给人'
  },
  review: {
    label: '数码评测（3 条）',
    cpm: [7.9, 8.2, 8.1],
    median: [5.5, 6.1, 6.0],
    under2: [0.05, 0.11],
    over15: [0.18, 0.31],
    aTime: [0.38, 0.55],
    faceGap: [34, 49],
    sentStart: [0.33, 0.47],
    midSpeech: [0.72, 0.82],
    hook30: [0, 4],
    longA: 30,
    longB: 12,
    firstWordSec: 2.5,
    note: '真人 10–15 s 是段落的门，中间 B-roll 走廊约 29 s、6 镜；说到能拍的东西在名词前 0.2–0.7 s 切 B-roll，判断句贴句首回脸'
  },
  // 人不出镜、旁白配画面：取评测片里有旁白的 B-roll 段（连续非人脸 ≥15 s、≥3 镜、人声覆盖 ≥40%；3 条共 919 s、158 镜，
  // tmp-audit/ref-video/voiceover_baseline.py）。口播 vlog 里的旁白段快得多（1.3–2.2 s 一镜），生活向 vlog 用 style=vlog
  voiceover: {
    label: '旁白配画面（评测片里有旁白的 B-roll 段，3 条共 15 分钟）',
    cpm: [8.3, 11.4, 8.3],
    median: [4.9, 5.6, 5.1],
    under2: [0.03, 0.23],
    over15: [0, 0.06],
    sentStart: [0.18, 0.27],
    midSpeech: [0.66, 0.78],
    longA: 60,
    longB: 15,
    firstWordSec: 2.5,
    note: '一个从句一镜（4.9–5.6 s），说到能拍的东西在名词前 0.2–0.7 s 换画面，刀多落在句中的词缝里；同一件事 2–4 镜换角度，换话题就换场景'
  },
  vlog: {
    label: '口播 / 旁白 vlog（6 条）',
    cpm: [18.1, 34.0, 22.2],
    median: [1.5, 2.8, 2.2],
    under2: [0.26, 0.72],
    over15: [0, 0.1],
    aTime: [0.18, 0.76],
    faceGap: [9, 25],
    sentStart: [0.06, 0.37],
    midSpeech: [0.14, 0.49],
    longA: 25,
    longB: 16,
    firstWordSec: 30,
    note: '对镜头说话一句一镜（1.8–5 s），刀在句首前 0–0.1 s；无台词的音乐蒙太奇 1–2 s 一镜；嘉宾讲专业内容 10–24 s 不切'
  },
  silent: {
    label: '无口播字幕 vlog（2 条）',
    cpm: [12.4, 13.7, 13.1],
    median: [3.8, 4.3, 4.1],
    under2: [0.08, 0.09],
    over15: [0, 0.07],
    aTime: [0.2, 0.24],
    faceGap: [26, 28],
    longA: 20,
    longB: 16,
    firstWordSec: Infinity,
    note: '一条字幕一个镜头 3–6 s，字幕起点和切点同帧或晚 0.4–0.7 s；做事的步骤 0.4–2 s 一刀，结果 / 享受的镜头 10–16 s'
  },
  tutorial: {
    label: '教程（2 条）',
    cpm: [5.8, 11.5, 8.6],
    median: [2.6, 4.3, 3.5],
    under2: [0.3, 0.37],
    over15: [0.35, 0.66],
    sentStart: [0.21, 0.41],
    midSpeech: [0.69, 0.94],
    longA: 120,
    longB: 60,
    firstWordSec: 2.5,
    note: '口播约 20 s 换一次画面，例子覆盖层 0.7–3.3 s；屏幕录制 10–40 s 一段，只删等待'
  }
}

// ── 小工具 ─────────────────────────────────────────────────────────────

const r1 = (v: number): number => Math.round(v * 10) / 10
const r2 = (v: number): number => Math.round(v * 100) / 100
const pct = (v: number): string => `${Math.round(v * 100)}%`
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)
const sorted = (xs: number[]): number[] => [...xs].sort((a, b) => a - b)
const short = (s: string, n = 24): string => (s.length > n ? `${s.slice(0, n)}…` : s)
const uniq = <T>(xs: T[]): T[] => [...new Set(xs)]

/** 线性插值分位数（和 numpy.percentile 默认口径一致），xs 已排好 */
function quantile(xs: number[], q: number): number {
  if (!xs.length) return 0
  const pos = (xs.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return xs[lo] + (xs[hi] - xs[lo]) * (pos - lo)
}

function rangeText(r: Range, unit = ''): string {
  return r[0] === r[1] ? `${r[0]}${unit}` : `${r[0]}–${r[1]}${unit}`
}

function rangePct(r: Range): string {
  return r[0] === r[1] ? pct(r[0]) : `${Math.round(r[0] * 100)}–${pct(r[1])}`
}

type Span = { start: number; end: number }

function mergeSpans(list: Span[], joinGap = 0.05): Span[] {
  const out: Span[] = []
  for (const s of [...list].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1]
    if (last && s.start <= last.end + joinGap) last.end = Math.max(last.end, s.end)
    else out.push({ start: s.start, end: s.end })
  }
  return out
}

function coveredSec(a: Span, list: Span[]): number {
  let total = 0
  for (const s of list) {
    if (s.start >= a.end) break
    total += Math.max(0, Math.min(a.end, s.end) - Math.max(a.start, s.start))
  }
  return total
}

// ── 镜头：每一帧最上层看得见的画面 ─────────────────────────────────────────

type Pic = { clip: Clip; asset: Asset; layer: number }
type Shot = { from: number; to: number; first: Pic; last: Pic; role: 'A' | 'B'; split: boolean }

function buildShots(timeline: Timeline, assets: Map<string, Asset>, fps: number): { shots: Array<Omit<Shot, 'role' | 'split'>>; gaps: Span[] } {
  const tracks = new Map(timeline.tracks.map((track, index) => [track.id, { track, index }]))
  const main = [...timeline.tracks].reverse().find((track) => trackGroup(track.kind) === 'video')
  type Live = Pic & { start: number; end: number }
  const pics: Live[] = []
  for (const clip of timeline.clips) {
    const entry = tracks.get(clip.trackId)
    const asset = assets.get(clip.assetId)
    if (!entry || !asset || trackGroup(entry.track.kind) !== 'video') continue
    if (!clip.hasVideo || clip.motion || clip.effect || clip.sticker || clip.subtitle || clip.transition) continue
    if (asset.kind !== 'video' && asset.kind !== 'image' && asset.kind !== 'compound') continue
    if (isEffectChainAsset(asset) || clipIsPreviewHidden(clip, entry.track, asset)) continue
    // 半透明叠层（纹理、氛围）不算换了画面
    if (typeof clip.opacity === 'number' && clip.opacity < 0.5) continue
    // 上层轨的透明视频（抠像人像、透明 MG）不挡下面的画面
    if (asset.alpha && entry.track.id !== main?.id) continue
    const end = clipEndFrame(clip)
    if (end <= clip.startFrame) continue
    pics.push({ clip, asset, layer: entry.index, start: clip.startFrame, end })
  }
  if (!pics.length) return { shots: [], gaps: [] }

  // 扫描线：相邻两个边界之间，最上层（轨道下标最小）的那个片段就是观众看到的画面
  const bounds = sorted(uniq(pics.flatMap((p) => [p.start, p.end])))
  const byStart = [...pics].sort((a, b) => a.start - b.start)
  const active: Live[] = []
  let next = 0
  const segs: Array<{ from: number; to: number; pic: Live | null }> = []
  for (let i = 0; i + 1 < bounds.length; i += 1) {
    const from = bounds[i]
    while (next < byStart.length && byStart[next].start <= from) active.push(byStart[next++])
    for (let j = active.length - 1; j >= 0; j -= 1) if (active[j].end <= from) active.splice(j, 1)
    let top: Live | null = null
    for (const p of active) if (!top || p.layer < top.layer || (p.layer === top.layer && p.start > top.start)) top = p
    segs.push({ from, to: bounds[i + 1], pic: top })
  }

  const srcAt = (p: Pic, frame: number): number => p.clip.inFrame + (frame - p.clip.startFrame)
  const continuous = (a: Pic, aEnd: number, b: Pic, bStart: number): boolean => {
    if (a.clip.id === b.clip.id) return true
    if (a.asset.id !== b.asset.id || a.clip.trackId !== b.clip.trackId) return false
    if (a.asset.kind === 'image') return true
    return Math.abs(srcAt(a, aEnd) - srcAt(b, bStart)) <= 1
  }
  const minGap = Math.max(1, Math.round(fps * 0.1))
  const out: Array<{ from: number; to: number; first: Pic; last: Pic }> = []
  const gaps: Span[] = []
  for (const seg of segs) {
    const prev = out[out.length - 1]
    if (!seg.pic) {
      // 一两帧的缝并进前一个镜头；更长的是真黑场
      if (prev && seg.to - seg.from < minGap) prev.to = seg.to
      else gaps.push({ start: seg.from / fps, end: seg.to / fps })
      continue
    }
    if (prev && prev.to === seg.from && continuous(prev.last, prev.to, seg.pic, seg.from)) {
      prev.to = seg.to
      prev.last = seg.pic
      continue
    }
    out.push({ from: seg.from, to: seg.to, first: seg.pic, last: seg.pic })
  }
  return { shots: out.map((s) => ({ from: s.from / fps, to: s.to / fps, first: s.first, last: s.last })), gaps }
}

// ── 听得见的台词（时间线秒） ─────────────────────────────────────────────

type Word = { text: string; start: number; end: number }

function heardWords(timeline: Timeline, assets: Map<string, Asset>, fps: number): Word[] {
  const tracks = new Map(timeline.tracks.map((track) => [track.id, track]))
  const solo = audioSoloActive(timeline.tracks, timeline.clips)
  const collect = (strict: boolean): Word[] => {
    const out: Word[] = []
    const seen = new Set<string>()
    for (const clip of timeline.clips) {
      const asset = assets.get(clip.assetId)
      const words = asset?.transcript?.words
      if (!asset || !words?.length || (asset.kind !== 'video' && asset.kind !== 'audio') || clip.hidden) continue
      if (strict && (!clip.hasAudio || !trackPlaysAudio(tracks.get(clip.trackId), solo) || (typeof clip.volume === 'number' && clip.volume <= 0.01))) continue
      if (!strict && !clip.hasAudio && !clip.hasVideo) continue
      words.forEach((w, index) => {
        const srcStart = (w.startMs / 1000) * fps
        if (srcStart < clip.inFrame || srcStart >= clip.outFrame) return
        const srcEnd = Math.min(clip.outFrame, Math.max(srcStart + 1, (w.endMs / 1000) * fps))
        const start = clip.startFrame + (srcStart - clip.inFrame)
        // 视频片段和它分离出去的音频片段引用同一份转写：同一个词同一时刻只算一次
        const key = `${asset.id}:${index}:${Math.round(start)}`
        if (seen.has(key)) return
        seen.add(key)
        out.push({ text: w.word, start: start / fps, end: (clip.startFrame + (srcEnd - clip.inFrame)) / fps })
      })
    }
    return out.sort((a, b) => a.start - b.start)
  }
  const strict = collect(true)
  return strict.length ? strict : collect(false)
}

function joinWords(words: Word[]): string {
  let out = ''
  for (const w of words) {
    const t = w.text.trim()
    if (!t) continue
    out += out && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(t) ? ` ${t}` : t
  }
  return out
}

/** 人声段：词间隔 ≤0.35 s 的并成一段（参考片脚本同一口径） */
function speechSpans(words: Array<{ start: number; end: number }>): Span[] {
  const out: Span[] = []
  for (const w of words) {
    const last = out[out.length - 1]
    if (last && w.start - last.end <= 0.35) last.end = Math.max(last.end, w.end)
    else out.push({ start: w.start, end: w.end })
  }
  return out
}

const END_PUNCT = /[。！？!?；;…]$|[.?!]["”’)]*$/
const HAS_PUNCT = /[，。！？、；：,.!?;:]/

/** 句首：句末标点断句；转写没标点就按停顿（≥0.45 s）断；再长的句子 40 个字 / 词断一次 */
function sentenceStarts(words: Word[]): number[] {
  const punctuated = words.some((w) => HAS_PUNCT.test(w.text))
  const out: number[] = []
  let units = 0
  words.forEach((w, i) => {
    const prev = words[i - 1]
    const gap = prev ? w.start - prev.end : Infinity
    if (!prev || END_PUNCT.test(prev.text.trim()) || (!punctuated && gap >= 0.45) || gap >= 0.9 || units >= 40) {
      out.push(w.start)
      units = 0
    }
    const t = w.text.trim()
    units += /[A-Za-z]/.test(t) ? 1 : t.length
  })
  return out
}

type SpeechState = '段首' | '段尾' | '说话中' | '停顿' | '无人声'

function stateAt(t: number, spans: Span[]): SpeechState {
  let lo = 0
  let hi = spans.length - 1
  let j = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (spans[mid].start <= t) {
      j = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  if (j >= 0 && t <= spans[j].end) {
    if (t - spans[j].start < 0.35) return '段首'
    return spans[j].end - t < 0.35 ? '段尾' : '说话中'
  }
  const since = j >= 0 ? t - spans[j].end : Infinity
  const until = j + 1 < spans.length ? spans[j + 1].start - t : Infinity
  return Math.min(since, until) < 2 ? '停顿' : '无人声'
}

/** 离最近句首的偏移（正 = 切点在句首之后） */
function sentenceOffset(t: number, starts: number[]): number | null {
  if (!starts.length) return null
  let lo = 0
  let hi = starts.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (starts[mid] < t) lo = mid + 1
    else hi = mid
  }
  let best: number | null = null
  for (const k of [lo - 1, lo]) {
    if (k < 0 || k >= starts.length) continue
    const off = t - starts[k]
    if (best === null || Math.abs(off) < Math.abs(best)) best = off
  }
  return best
}

// ── 主流程 ─────────────────────────────────────────────────────────────

type CutKind = '跳切' | '推近 / 换景别' | '换机位' | '切走' | '回脸' | 'B-roll 之间'
type Cut = { t: number; kind: CutKind; prev: Shot; next: Shot; state: SpeechState | null; sentOff: number | null; midWord: string | null; transition: string | null }
type Issue = { 级别: string; 类型: string; 秒?: number; 说明: string; 怎么改: string; clipIds?: string[] }

export type CutRhythmOptions = {
  style?: string
  fromSec?: number
  toSec?: number
  longest?: number
  listCuts?: boolean
}

const SCREEN_REC = /录屏|屏幕录制|录制屏幕|screen ?(rec|cap)|screencast|obs[ _-]|capture/i
const HEAD_SPLIT = /^fx-split-(head-|pip$)/
const BLACK_OR_DISSOLVE = /^tr-(fade-black|flash-black|dissolve|morph-blur)$/
const FLASH_WHITE = /^tr-(flash-white|flash-double|fade-white)$/

export function analyzeCutRhythm(project: Project, opts: CutRhythmOptions = {}): Record<string, unknown> {
  const fps = Math.max(1, project.fps)
  const timeline = getTimeline(project)
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]))
  const built = buildShots(timeline, assets, fps)
  if (!built.shots.length) return { ok: false, message: `时间线「${timeline.name}」上没有画面片段（视频 / 图片），量不了切镜。` }

  // ── 角色：A-roll（说话的人）/ B-roll ──
  const talking = (asset: Asset): boolean =>
    asset.kind === 'video' && (asset.transcript?.words.length ?? 0) / Math.max(asset.durationSec / 60, 0.25) >= 20
  // 画面里没有带转写的说话视频：人不出镜（旁白 / 配音配画面，或者还没转写），全部画面按 B-roll 算
  const byTranscript = built.shots.some((s) => talking(s.first.asset))
  const headSpans = byTranscript
    ? mergeSpans(
      timeline.clips
        .filter((clip) => clip.effect && HEAD_SPLIT.test(clip.effect.id) && !clip.hidden)
        .map((clip) => ({ start: clip.startFrame / fps, end: clipEndFrame(clip) / fps }))
    )
    : []
  const allShots: Shot[] = built.shots.map((s) => {
    const own = byTranscript && talking(s.first.asset)
    const split = !own && headSpans.length > 0 && coveredSec({ start: s.from, end: s.to }, headSpans) >= 0.6 * (s.to - s.from)
    return { ...s, role: own || split ? 'A' : 'B', split }
  })
  const spanStart = allShots[0].from
  const spanEnd = allShots[allShots.length - 1].to

  // ── 范围 ──
  const clamp = (v: number): number => Math.min(spanEnd, Math.max(spanStart, v))
  const from = opts.fromSec !== undefined ? clamp(opts.fromSec) : spanStart
  const to = opts.toSec !== undefined ? clamp(opts.toSec) : spanEnd
  if (to - from < 1) return { ok: false, message: `范围太短（${r1(from)}–${r1(to)} 秒）：画面在 ${r1(spanStart)}–${r1(spanEnd)} 秒之间。` }
  const whole = from <= spanStart + 0.05 && to >= spanEnd - 0.05
  const shots = allShots
    .filter((s) => s.to > from + 1e-6 && s.from < to - 1e-6)
    .map((s) => ({ ...s, from: Math.max(s.from, from), to: Math.min(s.to, to) }))
  const dur = to - from

  // ── 台词 ──
  const words = heardWords(timeline, assets, fps)
  const subtitles = timeline.clips
    .filter((clip) => !clip.hidden && assets.get(clip.assetId)?.kind === 'subtitle')
    .map((clip) => ({ start: clip.startFrame / fps, end: clipEndFrame(clip) / fps, text: assets.get(clip.assetId)?.name ?? '' }))
    .sort((a, b) => a.start - b.start)
  const bySubtitle = words.length < 5 && subtitles.length >= 3
  const spans = bySubtitle ? speechSpans(subtitles) : speechSpans(words)
  const starts = bySubtitle ? subtitles.map((s) => s.start) : sentenceStarts(words)
  const hasSpeech = spans.length > 0
  const textIn = (a: number, b: number): string => joinWords(words.filter((w) => w.start >= a && w.start < b))

  // ── 素材形态 → 参照题材 ──
  const pictureSec = sum(allShots.map((s) => s.to - s.from))
  const aSecAll = sum(allShots.filter((s) => s.role === 'A').map((s) => s.to - s.from))
  const bShareAll = pictureSec > 0 ? 1 - aSecAll / pictureSec : 0
  const screenSec = sum(allShots.filter((s) => SCREEN_REC.test(s.first.asset.name)).map((s) => s.to - s.from))
  const aByAsset = new Map<string, number>()
  for (const s of allShots) if (s.role === 'A' && !s.split) aByAsset.set(s.first.asset.id, (aByAsset.get(s.first.asset.id) ?? 0) + s.to - s.from)
  const bigA = [...aByAsset.values()].filter((sec) => sec >= 0.15 * Math.max(aSecAll, 1e-6)).length
  let crossA = 0
  for (let i = 1; i < allShots.length; i += 1) {
    const a = allShots[i - 1]
    const b = allShots[i]
    if (a.role === 'A' && b.role === 'A' && !a.split && !b.split && a.last.asset.id !== b.first.asset.id) crossA += 1
  }
  let style: Style
  let why: string
  const asked = (CUT_RHYTHM_STYLES as readonly string[]).includes(opts.style ?? '') && opts.style !== 'auto' ? (opts.style as Style) : null
  if (asked) {
    style = asked
    why = '按调用时指定的 style'
  } else if (!hasSpeech || bySubtitle) {
    style = 'silent'
    why = bySubtitle ? '没有人声转写、有字幕：按字幕当旁白的无口播 vlog 算' : '没有人声转写也没有字幕：按无口播 vlog 算（转写之后再量一次更准）'
  } else if (pictureSec > 0 && screenSec / pictureSec >= 0.3) {
    style = 'tutorial'
    why = `屏幕录制素材占画面 ${pct(screenSec / pictureSec)}：按教程算`
  } else if (!byTranscript) {
    style = 'voiceover'
    why = '画面里没有说话的人，台词来自单独的旁白 / 配音轨：按评测片里有旁白的 B-roll 段算（生活向 vlog 的旁白传 style=vlog）'
  } else if (bigA >= 2 && crossA >= 6) {
    style = 'podcast'
    why = `${bigA} 个说话机位来回切了 ${crossA} 次：按访谈播客算`
  } else if (aByAsset.size >= 8) {
    style = 'vlog'
    why = `说话画面来自 ${aByAsset.size} 个不同的素材文件（边走边拍）：按口播 vlog 算`
  } else if (bShareAll >= 0.3) {
    style = 'review'
    why = `单机位口播 + B-roll（B-roll 占画面 ${pct(bShareAll)}）：按数码评测算`
  } else {
    style = 'vlog'
    why = `单机位口播、B-roll 很少（占 ${pct(bShareAll)}）：按口播 vlog 里对镜头说话的段落算`
  }
  const base = BASELINES[style]

  // ── 切点 ──
  const midWordCache = new Map<string, Array<{ word: string; startMs: number; endMs: number }>>()
  const midWordAt = (asset: Asset, srcFrame: number): string | null => {
    let list = midWordCache.get(asset.id)
    if (!list) {
      list = [...(asset.transcript?.words ?? [])].sort((a, b) => a.startMs - b.startMs)
      midWordCache.set(asset.id, list)
    }
    const ms = (srcFrame / fps) * 1000
    let lo = 0
    let hi = list.length - 1
    let j = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (list[mid].startMs <= ms) {
        j = mid
        lo = mid + 1
      } else hi = mid - 1
    }
    const w = j >= 0 ? list[j] : undefined
    // 两头各留 60 ms：ASR 的词边界本来就有误差，不在边上报
    return w && w.startMs + 60 < ms && ms < w.endMs - 60 ? w.word : null
  }
  // 这一刀有没有把听得见的声音一起切掉（多机位访谈的机位音轨通常是静音的，声音在另一条轨上连着，画面切在词中间不要紧）
  const trackOf = new Map(timeline.tracks.map((track) => [track.id, track]))
  const soloOn = audioSoloActive(timeline.tracks, timeline.clips)
  const audioCutAt = (assetId: string, frame: number): boolean =>
    timeline.clips.some(
      (clip) =>
        clip.assetId === assetId &&
        clip.hasAudio &&
        !clip.hidden &&
        !(typeof clip.volume === 'number' && clip.volume <= 0.01) &&
        trackPlaysAudio(trackOf.get(clip.trackId), soloOn) &&
        (Math.abs(clip.startFrame - frame) <= 2 || Math.abs(clipEndFrame(clip) - frame) <= 2)
    )
  const srcFrameAt = (p: Pic, sec: number): number => p.clip.inFrame + (sec * fps - p.clip.startFrame)
  const transitionAt = (prev: Shot, nextShot: Shot): string | null => {
    const out = prev.last.clip
    if (out.transitionOut?.id && Math.abs(clipEndFrame(out) / fps - prev.to) < 1.5 / fps) return out.transitionOut.id
    const inc = nextShot.first.clip
    if (inc.transitionIn?.id && Math.abs(inc.startFrame / fps - nextShot.from) < 1.5 / fps) return inc.transitionIn.id
    return null
  }

  const cuts: Cut[] = []
  for (let i = 1; i < shots.length; i += 1) {
    const prev = shots[i - 1]
    const nextShot = shots[i]
    const t = nextShot.from
    if (t <= from + 1e-6) continue
    const sameAsset = prev.last.asset.id === nextShot.first.asset.id
    const srcJump = Math.abs(srcFrameAt(prev.last, prev.to) - srcFrameAt(nextShot.first, nextShot.from)) > 1
    let kind: CutKind
    if (prev.role === 'A' && nextShot.role === 'A') kind = !sameAsset ? '换机位' : srcJump ? '跳切' : '推近 / 换景别'
    else if (prev.role === 'A') kind = '切走'
    else if (nextShot.role === 'A') kind = '回脸'
    else kind = 'B-roll 之间'
    let midWord: string | null = null
    if (kind === '跳切' || kind === '换机位') {
      const frame = Math.round(t * fps)
      if (audioCutAt(prev.last.asset.id, frame)) midWord = midWordAt(prev.last.asset, srcFrameAt(prev.last, prev.to))
      if (!midWord && audioCutAt(nextShot.first.asset.id, frame)) midWord = midWordAt(nextShot.first.asset, srcFrameAt(nextShot.first, nextShot.from))
    }
    cuts.push({
      t,
      kind,
      prev,
      next: nextShot,
      state: hasSpeech ? stateAt(t, spans) : null,
      sentOff: sentenceOffset(t, starts),
      midWord,
      transition: transitionAt(prev, nextShot)
    })
  }

  // ── 统计 ──
  const durs = shots.map((s) => s.to - s.from)
  const durSorted = sorted(durs)
  const total = Math.max(1e-6, sum(durs))
  const cpm = cuts.length / (dur / 60)
  const med = quantile(durSorted, 0.5)
  const mean = total / Math.max(1, durs.length)
  const under2 = durs.filter((d) => d < 2).length / Math.max(1, durs.length)
  const over15 = sum(durs.filter((d) => d > 15)) / total
  const aShots = shots.filter((s) => s.role === 'A')
  const bShots = shots.filter((s) => s.role === 'B')
  const aTime = sum(aShots.map((s) => s.to - s.from)) / total
  const blockStarts: number[] = []
  shots.forEach((s, i) => {
    if (s.role === 'A' && (i === 0 || shots[i - 1].role !== 'A')) blockStarts.push(s.from)
  })
  const faceGaps = sorted(blockStarts.slice(1).map((v, i) => v - blockStarts[i]))
  let bestRun = { n: 0, sec: 0, at: 0 }
  let run = { n: 0, sec: 0, at: 0 }
  for (const s of shots) {
    if (s.role !== 'B') {
      run = { n: 0, sec: 0, at: 0 }
      continue
    }
    if (!run.n) run.at = s.from
    run.n += 1
    run.sec += s.to - s.from
    if (run.sec > bestRun.sec) bestRun = { ...run }
  }
  const tally = <K extends string>(keys: K[]): Record<string, number> => {
    const out: Record<string, number> = {}
    for (const k of keys) out[k] = (out[k] ?? 0) + 1
    return out
  }
  const kinds = tally(cuts.map((c) => c.kind))
  const transitions = tally(cuts.flatMap((c) => (c.transition ? [c.transition] : [])))
  const std = Math.sqrt(sum(durs.map((d) => (d - mean) ** 2)) / Math.max(1, durs.length))
  const cv = mean > 0 ? std / mean : 0

  const roleBy = byTranscript
    ? 'A-roll = 说话的视频素材（有转写），人脸分屏盖着的 B-roll 也算；其余画面 = B-roll。没转写的机位会被算成 B-roll'
    : words.length
      ? '画面素材都没有转写、台词在单独的旁白 / 配音轨上：按人不出镜算，全部画面当 B-roll。如果主画面其实是人在说话（声音另录），先给那条视频 transcribe_media 再量'
      : '没有转写：分不出哪段是人在说话，全部画面当 B-roll，人脸占比和回脸间隔不比'

  const gapsIn = built.gaps.filter((g) => g.end > from && g.start < to)
  const summary: Record<string, unknown> = {
    时长秒: r1(dur),
    镜头数: shots.length,
    切点数: cuts.length,
    每分钟刀数: r1(cpm),
    镜头时长秒: { 中位: r2(med), 平均: r2(mean), P10: r2(quantile(durSorted, 0.1)), P90: r2(quantile(durSorted, 0.9)), 最短: r2(durSorted[0] ?? 0), 最长: r2(durSorted[durSorted.length - 1] ?? 0) },
    短于2秒的镜头: pct(under2),
    短于1秒的镜头数: durs.filter((d) => d < 1).length,
    超15秒镜头占时长: pct(over15),
    'A-roll': { 镜头: aShots.length, 中位秒: r2(quantile(sorted(aShots.map((s) => s.to - s.from)), 0.5)), 占时长: pct(aTime), ...(aShots.some((s) => s.split) ? { 其中人脸分屏: aShots.filter((s) => s.split).length } : {}) },
    'B-roll': { 镜头: bShots.length, 中位秒: r2(quantile(sorted(bShots.map((s) => s.to - s.from)), 0.5)), 占时长: pct(1 - aTime) },
    回脸间隔秒: faceGaps.length ? { 中位: r1(quantile(faceGaps, 0.5)), P90: r1(quantile(faceGaps, 0.9)) } : '—（人脸只有一段，或没有 B-roll）',
    ...(bestRun.n ? { '最长一串 B-roll': { 镜头: bestRun.n, 秒: r1(bestRun.sec), 起点秒: r1(bestRun.at) } } : {}),
    切点类型: kinds,
    ...(Object.keys(transitions).length ? { 转场: transitions } : {}),
    ...(gapsIn.length ? { 空画面: `${gapsIn.length} 处共 ${r1(sum(gapsIn.map((g) => g.end - g.start)))} s` } : {})
  }

  // 开场 30 秒（只在量整条时有意义）
  let hookCuts: number | null = null
  let firstWord: number | null = null
  const opening: Record<string, unknown> = {}
  if (whole) {
    hookCuts = cuts.filter((c) => c.t < spanStart + 30).length
    opening.切点 = hookCuts
    opening.镜头中位秒 = r2(quantile(sorted(shots.filter((s) => s.from < spanStart + 30).map((s) => Math.min(s.to, spanStart + 30) - s.from)), 0.5))
    const fw = words.find((w) => w.start >= spanStart - 0.05)
    if (fw) {
      firstWord = fw.start - spanStart
      opening.第一句话秒 = r1(firstWord)
    }
    if (base.hook30) opening.参照切点 = rangeText(base.hook30)
  }

  // 十等分节奏曲线
  const curve: Record<string, unknown> = {}
  if (dur >= 60) {
    const bin = dur / 10
    const counts = new Array<number>(10).fill(0)
    for (const c of cuts) counts[Math.min(9, Math.floor((c.t - from) / bin))] += 1
    curve.每段秒 = r1(bin)
    curve.每分钟刀数 = counts.map((n) => r1(n / (bin / 60)))
  }

  // 切点 × 台词
  let speech: Record<string, unknown> | string
  let sentShare: number | null = null
  let midShare: number | null = null
  if (!hasSpeech || !cuts.length) {
    speech = !hasSpeech ? '没有转写也没有字幕：先 transcribe_media，再量切点和台词的关系' : '范围里没有切点'
  } else {
    const states = tally(cuts.flatMap((c) => (c.state ? [c.state] : [])))
    const offs = cuts.flatMap((c) => (c.sentOff === null ? [] : [c.sentOff]))
    sentShare = offs.length ? offs.filter((o) => Math.abs(o) <= 0.35).length / offs.length : null
    midShare = (states['说话中'] ?? 0) / cuts.length
    const detail: Record<string, unknown> = {
      依据: bySubtitle ? '字幕（没有人声转写，字幕起点当句首）' : '词级转写（句末标点或停顿断句）',
      贴句首: sentShare === null ? '—' : pct(sentShare),
      其中画面先到: offs.length ? pct(offs.filter((o) => o < -0.05 && o >= -0.35).length / offs.length) : '—',
      人声位置: Object.fromEntries((['段首', '说话中', '段尾', '停顿', '无人声'] as const).map((k) => [k, pct((states[k] ?? 0) / cuts.length)])),
      切断词的刀: cuts.filter((c) => c.midWord).length
    }
    const subsIn = subtitles.filter((s) => s.start >= from && s.start < to)
    if ((bySubtitle || style === 'silent') && subsIn.length >= 3) {
      // 字幕起点和切点同帧，或晚 0.4–0.7 s（先给画面再出字）；范围起点也算一个镜头的开头
      const cutTimes = [from, ...cuts.map((c) => c.t)]
      const hit = subsIn.filter((s) => cutTimes.some((t) => s.start - t >= -0.1 && s.start - t <= 0.8)).length
      detail.字幕换条处有切点 = `${pct(hit / subsIn.length)}（参考片 75–82% 同帧，其余晚 0.4–0.7 s）`
    }
    speech = detail
  }

  // ── 和参照比 ──
  const compare = (name: string, value: number, ref: Range, kind: 'rate' | 'share', unit: string, words2: readonly [string, string], mid?: number): string => {
    const lo = kind === 'share' ? ref[0] - 0.08 : ref[0] * 0.8
    const hi = kind === 'share' ? ref[1] + 0.08 : ref[1] * 1.25
    const shown = kind === 'share' ? pct(value) : `${r1(value)}${unit}`
    const refShown = kind === 'share' ? rangePct(ref) : `${rangeText(ref, unit)}${mid !== undefined && ref[0] !== ref[1] ? `，中位 ${mid}${unit}` : ''}`
    return `${name} ${shown}（参照 ${refShown}）：${value < lo ? words2[0] : value > hi ? words2[1] : '和参照接近'}`
  }
  const vs: string[] = [
    compare('每分钟刀数', cpm, [base.cpm[0], base.cpm[1]], 'rate', '', ['比参照慢（刀少）', '比参照快（刀多）'], base.cpm[2]),
    compare('镜头中位', med, [base.median[0], base.median[1]], 'rate', ' s', ['镜头比参照短（偏碎）', '镜头比参照长（偏拖）'], base.median[2]),
    compare('短于 2 s 的镜头', under2, base.under2, 'share', '', ['碎镜头比参照少', '碎镜头比参照多']),
    compare('超 15 s 的镜头占时长', over15, base.over15, 'share', '', ['长镜头比参照少', '长镜头比参照多'])
  ]
  // 角色是按轨道猜的（没有转写）时，人脸占比和回脸间隔没意义，不比
  if (base.aTime && byTranscript) vs.push(compare('A-roll（人在画面里）占时长', aTime, base.aTime, 'share', '', ['人脸比参照少', '人脸比参照多']))
  if (base.faceGap && byTranscript && faceGaps.length) vs.push(compare('回脸间隔中位', quantile(faceGaps, 0.5), base.faceGap, 'rate', ' s', ['回脸比参照勤', '离开人脸比参照久']))
  if (base.sentStart && sentShare !== null && !bySubtitle) vs.push(compare('切点贴句首', sentShare, base.sentStart, 'share', '', ['贴句首的刀比参照少', '贴句首的刀比参照多']))
  if (base.midSpeech && midShare !== null && !bySubtitle) vs.push(compare('切点落在说话中', midShare, base.midSpeech, 'share', '', ['切在说话中的比参照少', '切在说话中的比参照多']))
  if (dur < 60) vs.push('这一段不到 1 分钟，每分钟刀数只能参考')

  // ── 问题 ──
  const issues: Issue[] = []
  const at = (s: number): string => `${r1(s)} 秒`

  const cutWords = cuts.filter((c) => c.midWord)
  if (cutWords.length) {
    issues.push({
      级别: 'P1',
      类型: '刀切断了词',
      秒: r2(cutWords[0].t),
      说明: `${cutWords.length} 处连声音一起切的刀（跳切 / 换说话素材）落在词中间：${cutWords.slice(0, 6).map((c) => `${at(c.t)}「${c.midWord}」`).join('、')}`,
      怎么改: '把这一刀挪到词前后的停顿里（trim_clip 收出点 / 入点，通常 0.1 s 以内）；剪重说的刀落在重复的连接词上（「所以 ‖ 所以」）',
      clipIds: uniq(cutWords.flatMap((c) => [c.prev.last.clip.id, c.next.first.clip.id])).slice(0, 12)
    })
  }

  if (hasSpeech && !bySubtitle) {
    const talkingShot = (s: Shot): boolean => coveredSec({ start: s.from, end: s.to }, spans) >= Math.min(0.3, 0.5 * (s.to - s.from))
    const flurries: Shot[][] = []
    let cur: Shot[] = []
    for (const s of shots) {
      if (s.to - s.from < 1 && talkingShot(s)) cur.push(s)
      else {
        if (cur.length >= 4) flurries.push(cur)
        cur = []
      }
    }
    if (cur.length >= 4) flurries.push(cur)
    if (flurries.length) {
      issues.push({
        级别: 'P2',
        类型: '说话段切得太碎',
        秒: r2(flurries[0][0].from),
        说明:
          `${flurries.length} 处说话时连着 ≥4 个不到 1 秒的镜头：${flurries.slice(0, 4).map((r) => `${r1(r[0].from)}–${r1(r[r.length - 1].to)} 秒 ${r.length} 镜`).join('、')}。` +
          '参考片说话段 2–5 s 一镜（口播 vlog 中位约 2.2 s），1 秒以内一刀只出现在无台词的音乐蒙太奇',
        怎么改: 'B-roll 一个从句一镜（3–6 s）：删掉多余的碎镜头或把相邻两段并成一段（delete_clip / trim_clip）；跳切太密就撤掉不必要的刀，一句话一个镜头',
        clipIds: uniq(flurries.flatMap((r) => r.map((s) => s.first.clip.id))).slice(0, 12)
      })
    }
  }

  // MG 场景（程序渲染的动画）里面自己有画面变化，长不算问题
  const longOnes = shots
    .filter((s) => !s.first.asset.mgScene && s.to - s.from > (s.role === 'A' ? base.longA : base.longB))
    .sort((a, b) => b.to - b.from - (a.to - a.from))
  if (longOnes.length) {
    const talk = style === 'podcast' || style === 'history'
    issues.push({
      级别: 'P2',
      类型: '单镜太长',
      秒: r2(longOnes[0].from),
      说明:
        `${longOnes.length} 个镜头超过参照上限（人脸 ${base.longA} s / B-roll ${base.longB} s）：` +
        longOnes
          .slice(0, 4)
          .map((s) => `${at(s.from)}起 ${r1(s.to - s.from)} s（${s.role === 'A' ? '人脸' : 'B-roll'}${textIn(s.from, s.to) ? `「${short(textIn(s.from, s.to), 14)}」` : ''}）`)
          .join('、'),
      怎么改: talk
        ? '访谈里内容在推进就不切；需要透气就在新论点句首前 0.1 s 切全景 / 推近一档（plan_punch_ins）5–9 s，句中再切回'
        : 'A-roll 在句首或名词处加一刀：说到能拍的东西切 B-roll（suggest_broll，入点在名词前 0.2–0.7 s），判断句回脸；B-roll 太长就换个角度或收短（trim_clip）',
      clipIds: uniq(longOnes.slice(0, 8).map((s) => s.first.clip.id))
    })
  }

  if (shots.length >= 12 && cv < 0.3) {
    issues.push({
      级别: 'P2',
      类型: '镜头长短太均匀',
      说明: `${shots.length} 个镜头几乎一样长（中位 ${r1(med)} s，变异系数 ${r2(cv)}）：像按固定秒数切。参考片的刀跟着句子和内容走，同一条片子里长短能差十几倍`,
      怎么改: '按台词重新定刀：判断、结果、享受的镜头留长，列举、步骤、蒙太奇切短；不要按固定秒数切'
    })
  }

  if (whole && firstWord !== null && firstWord > base.firstWordSec) {
    issues.push({
      级别: 'P2',
      类型: '开口太晚',
      秒: r2(spanStart),
      说明: `第一句话在第 ${r1(firstWord)} 秒才出现（参考片多在 0.3–2.5 s 内开口）`,
      怎么改: '开口前的空镜收到 2–3 s 以内（trim_clip），或先放一句台词再接空镜；有意做冷开场 / 预告蒙太奇的可以不管'
    })
  }

  if (whole && base.hook30 && hookCuts !== null && dur >= 60 && hookCuts > Math.max(6, base.hook30[1] * 2)) {
    issues.push({
      级别: 'P2',
      类型: '开场切得比参照快',
      秒: r2(spanStart),
      说明: `开场 30 秒切了 ${hookCuts} 刀（参照 ${rangeText(base.hook30)} 刀）：参考片前 30 秒多数不加速，只有预告蒙太奇（20–22 镜 × 约 1.1 s）是快的`,
      怎么改: '不是有意做预告蒙太奇的话，把开场的碎镜头并起来，第一句话一镜说完'
    })
  }

  const wrongTr = cuts.filter((c) => c.transition && BLACK_OR_DISSOLVE.test(c.transition) && (c.kind === '跳切' || c.kind === '推近 / 换景别'))
  if (wrongTr.length) {
    issues.push({
      级别: 'P2',
      类型: '同一段说话里用了黑场 / 叠化',
      秒: r2(wrongTr[0].t),
      说明: `${wrongTr.length} 处同一段说话的跳切上加了黑场 / 叠化（${wrongTr.slice(0, 4).map((c) => `${at(c.t)} ${c.transition}`).join('、')}）：参考片黑场只用来离开现场（进出广告、换天），叠化用在同一张图换状态、回忆`,
      怎么改: '同一段对话里改回硬切；想遮跳切就换一档裁切（推近 7–14%，plan_punch_ins）',
      clipIds: uniq(wrongTr.map((c) => c.prev.last.clip.id)).slice(0, 8)
    })
  }

  const flashes = cuts.filter((c) => c.transition && FLASH_WHITE.test(c.transition))
  if (flashes.length >= 3) {
    issues.push({
      级别: 'P2',
      类型: '闪白太多',
      秒: r2(flashes[0].t),
      说明: `闪白用了 ${flashes.length} 次（参考片全片一两次，只用在章节翻页）`,
      怎么改: '只留章节交接那一两处，其余改回硬切'
    })
  }

  // 判断句 / 问句被素材盖住、转折后素材没撤、长段人脸连报事实（和 review_video 同一套，见 speechVisualSync.ts）
  for (const issue of speechSyncIssues(project, timeline.id, fps)) {
    if (issue.atSec !== undefined && (issue.atSec < from - 1 || issue.atSec > to + 1)) continue
    issues.push({ 级别: issue.level, 类型: '台词和画面', ...(issue.atSec !== undefined ? { 秒: issue.atSec } : {}), 说明: issue.title, 怎么改: issue.how })
  }

  // ── 最长镜头 / 切点明细 ──
  const longestN = Math.max(0, Math.min(20, Math.round(opts.longest ?? 5)))
  const longest = [...shots]
    .sort((a, b) => b.to - b.from - (a.to - a.from))
    .slice(0, longestN)
    .map((s) => ({
      起点秒: r2(s.from),
      时长秒: r2(s.to - s.from),
      角色: s.role === 'A' ? (s.split ? '人脸分屏' : 'A-roll') : 'B-roll',
      素材: short(s.first.asset.name, 30),
      ...(textIn(s.from, s.to) ? { 台词: short(textIn(s.from, s.to), 30) } : {}),
      clipId: s.first.clip.id
    }))

  const MAX_CUTS = 150
  const cutList = opts.listCuts
    ? cuts.slice(0, MAX_CUTS).map((c) => {
      const before = joinWords(words.filter((w) => w.start < c.t && w.start >= c.t - 3))
      const after = joinWords(words.filter((w) => w.start >= c.t && w.start < c.t + 3))
      return {
        秒: r2(c.t),
        类型: c.kind,
        ...(c.state ? { 人声: c.state } : {}),
        ...(c.sentOff !== null && Math.abs(c.sentOff) <= 2 ? { 离句首: `${c.sentOff >= 0 ? '+' : ''}${r2(c.sentOff)} s` } : {}),
        ...(c.midWord ? { 切断词: c.midWord } : {}),
        ...(c.transition ? { 转场: c.transition } : {}),
        ...(before ? { 前: `…${before.slice(-10)}` } : {}),
        ...(after ? { 后: `${after.slice(0, 10)}…` } : {}),
        前镜头秒: r2(c.prev.to - c.prev.from),
        后镜头秒: r2(c.next.to - c.next.from)
      }
    })
    : undefined

  const notes = [
    '镜头 = 每一帧最上层看得见的画面；同一素材同一条轨、源帧连续的相邻片段不算切点。贴句首 = 切点离最近的句首 ≤0.35 s；回脸间隔 = 相邻两段人脸的起点间隔。',
    `参照数字来自 18 条参考片逐帧核验后的真切点（${base.label}）：${base.note}。`
  ]
  if (style === 'podcast' || style === 'history') notes.push('访谈题材的长镜头是正常的：review_video 的「画面太久没变化」按口播快节奏算，这类片子可以不管那一条。')
  const mgCount = shots.filter((s) => s.first.asset.mgScene).length
  if (mgCount) notes.push(`有 ${mgCount} 个镜头是 MG 场景（程序渲染的动画）：场景里面的画面变化量不到，按一个镜头算，所以刀数会偏少、镜头会偏长，「单镜太长」不报这类镜头。`)

  return {
    ok: true,
    时间线: timeline.name,
    范围: whole ? `${r1(from)}–${r1(to)} 秒（全片）` : `${r1(from)}–${r1(to)} 秒`,
    参照题材: `${style}：${base.label}（${why}）`,
    角色判定: roleBy,
    概况: summary,
    ...(Object.keys(opening).length ? { 开场30秒: opening } : {}),
    ...(Object.keys(curve).length ? { '节奏曲线（十等分）': curve } : {}),
    切点和台词: speech,
    和参照比: vs,
    问题: issues.length ? issues : '没有发现明显问题',
    最长镜头: longest,
    ...(cutList ? { 切点: cutList, ...(cuts.length > MAX_CUTS ? { 切点说明: `共 ${cuts.length} 个，只列前 ${MAX_CUTS} 个：用 fromSec / toSec 缩小范围` } : {}) } : {}),
    说明: notes,
    下一步: issues.length
      ? '按「问题」逐条改（切点规则见 load_skill(name="cut-language", ref="cut-triggers")），改完再调一次 check_cut_rhythm 对比；整体节奏要改十几刀以上先跟用户确认'
      : '节奏和参照接近；接着 review_video 做成片体检'
  }
}
