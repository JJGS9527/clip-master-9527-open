import { z } from 'zod'
import { clipEndFrame, clipDurationFrames, getTimeline, type Asset, type Clip, type Project, type Timeline } from '@kb/project-schema'
import { clipAudioSettings, clipAudioSourceFrame, speedMutesAudioAt, speedWindowsForTimeline } from '@kb/composition-graph'
import { groupTranscriptPhrases, wordsInClip } from '../packaging'
import { joinSpeech } from '../speechWords'
import { concepts } from '../visual/semanticRhythm'
import { audible, live, overlaps } from './evidence'
import type { Recipe } from './recipe'

const id = z.string().trim().min(1).max(180)
const short = z.string().trim().min(1).max(80)
const sec = z.number().finite().nonnegative()
const purpose = z.enum(['reveal', 'detail', 'contrast', 'proof', 'process', 'pause'])
export const filmArgs = z.object({
  skill: id, style: id, mode: z.enum(['plan', 'apply', 'review', 'remove']).default('plan'),
  clipId: id.optional(), startSec: sec.optional(), endSec: sec.optional(), dryRun: z.boolean().optional(),
  title: short.optional(), ending: short.optional(), byline: short.optional(),
  personIds: z.array(id).max(4).optional(),
  pace: z.number().min(0.65).max(1.6).default(1),
  accent: z.string().regex(/^#[\da-fA-F]{6}$/).optional(), font: z.enum(['sans','serif','mono','kai','round','cond','impact']).optional(),
  list: z.array(z.object({ label: short, note: z.string().trim().max(22).regex(/^[^|\n]*$/).optional(),
    icon: z.string().max(24).optional(), assetId: id.optional() }).strict()).min(2).max(6).optional(),
  cues: z.array(z.object({
    atSec: sec, text: short, purpose: purpose.optional()
  }).strict()).max(360).default([]),
  materials: z.array(z.object({
    assetId: id, atSec: sec.optional(), fromSec: sec.default(0), lengthSec: z.number().min(0.5).max(45).optional(),
    match: short.optional(), label: short.optional()
  }).strict()).max(300).default([]),
  beats: z.array(sec).max(8192).default([]),
  musicId: id.optional(), musicGain: z.number().min(0).max(0.6).default(0.105),
  autoMaterials: z.boolean().default(true), runId: id.optional(), replace: z.boolean().default(false)
}).strict()
export type Input = z.infer<typeof filmArgs>
type Purpose = z.infer<typeof purpose>
export type Cue = { a: number; b: number; text: string; label?: string; purpose?: Purpose; pinned?: boolean }
export type Material = { id: string; from: number; length: number; label?: string; at: number; cause: string; speed: number }
export type Shot = {
  a: number; b: number
  act: 'open' | 'body' | 'close'
  purpose: Purpose
  quote: string
  label: string
  material?: Material
}
export type Plan = {
  start: number; end: number; frameRate: number; host: Clip[]; shots: Shot[]; notes: string[]
  native: Clip[]; hasSubtitles: boolean; beats: number[]; audibleSpeech: boolean
}
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
const clean = (s: string) => s.replace(/\s+/gu, ' ').trim()
const simple = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
export function width(s: string): number {
  return Array.from(s).reduce((n, ch) => n + (/^[\x00-\x7F]$/.test(ch) ? /[ilI1 ,.:']/u.test(ch) ? 0.34 : 0.58 : 1), 0)
}
const visibleLabel = (s: string) => clean(s).replace(/[。，、；,;.!！：:]+$/u, '')
const stop = /^(?:you|your|ours?|that|there|but|and|for|why|will|this|how|their|they|when|need|want|have|could|from|it's|all|some|these|been|the|are|with|nothing|then|into|very|just|going|what|them|where|one|about|because|make|every|everything|something|would|were|more|which|most|should|like|don't|can't|who|not|also|than|only|somebody|actually|other|really|after|这里|那么|就是|可以|这个|然后|什么|这样|时候|看到|如果|所以|我们|他们|自己|大家|一种|不会|还有|怎么|因为|但是|其实|比如|一下|感觉|没有|一个|里面|觉得|知道|这些|为什么|需要|非常|现在)$/iu
const words = (s: string) => s.match(/[a-z][a-z0-9'’-]{2,}|\d+(?:[.,]\d+)?[%°℃万亿秒倍年]?/giu)?.filter(w => !stop.test(w)) ?? []

/** Never crop at an arbitrary character, invent figures or use example strings from the renderer. */
function labeler(cues: Cue[]) {
  const focus = concepts(cues.map(c => c.text))
  const counts = new Map<string, number>()
  for (const c of cues) for (const w of words(c.text)) counts.set(w.toLowerCase(), (counts.get(w.toLowerCase()) ?? 0) + 1)
  return (line: string, limit: number, avoid: ReadonlySet<string>) => {
    const text = visibleLabel(line)
    const valid = (w: string) => {
      const key = simple(w)
      return key && !avoid.has(key) && !stop.test(w) && width(w) <= limit
    }
    const chinese = focus(text)?.keyword
    const tokens = [...new Set(words(text))]
      .filter(valid)
      .sort((a, b) => Number(/^\d/.test(b)) - Number(/^\d/.test(a)) ||
        (counts.get(b.toLowerCase()) ?? 0) - (counts.get(a.toLowerCase()) ?? 0) || b.length - a.length)
    const phrase = text.split(/[。？！!?,，；;、]/u).map(visibleLabel).find(s =>
      s.length >= 3 && valid(s) && (/\p{Script=Han}/u.test(s) || !/\s(?:and|to|in|the|of|that|for|your|at|with)$/iu.test(s)))
    return (text.length >= 2 && valid(text) && text.length <= 16 ? text : '') ||
      (chinese && valid(chinese) && text.includes(chinese) ? chinese : '') || phrase || tokens[0] || ''
  }
}

function classify(text: string): Purpose {
  if (/[?？]|为什么|怎么办|多少|到底|会不会|\b(why|how|what if)\b/iu.test(text)) return 'reveal'
  if (/可是|其实|相反|反而|另一|对比|却|但是|不同|而是|\b(but|versus|instead|unlike|however|whereas)\b/iu.test(text)) return 'contrast'
  if (/首先|然后|第一|第二|下一|过程|再把|接着|因为|导致|变成|\b(first|because|step|start|then|next|turn into)\b/iu.test(text)) return 'process'
  if (/\d|百分之|倍|证据|结果|验证|举例|比如|实验|\b(for example|evidence|percent|result|test)\b/iu.test(text)) return 'proof'
  return text ? 'detail' : 'pause'
}

function spoken(tl: Timeline, project: Project, host: Clip[], start: number, end: number, tokens: Cue[]): Cue[] {
  const fps = project.fps
  const assets = new Map(project.assets.map(a => [a.id, a]))
  const speed = speedWindowsForTimeline(project, tl.id)
  const list: Cue[] = []
  for (const clip of host) {
    const asset = assets.get(clip.assetId)
    const transcript = asset?.transcript
    if (!asset || !transcript || !audible(tl, clip)) continue
    const window = speed.get(clip.id) ?? null
    const rate = clipAudioSettings(clip).speed
    const lo = Math.max(start, clip.startFrame)
    const hi = Math.min(end, clipEndFrame(clip))
    if (hi <= lo) continue
    // The UI/renderer maps time -> source. Invert that same mapping, including follow-speed ramps.
    const sourceAt = (f: number) => clipAudioSourceFrame(clip, f, window, rate, asset.durationFrames)
    const projectFrame = (ms: number) => {
      const target = ms / 1000 * fps
      let a = lo, b = hi
      while (a < b) {
        const mid = Math.floor((a + b) / 2)
        if (sourceAt(mid) < target) a = mid + 1
        else b = mid
      }
      return a
    }
    const range = { inFrame: sourceAt(lo), outFrame: sourceAt(hi) }
    const seq = wordsInClip(transcript.words.filter(w => w.speaker !== 'other'), range, fps)
    // A chosen cut may fall inside an ASR phrase. Keep separate, retimed words for the exact quote.
    const first = tokens.length
    for (const word of seq) {
      const text = word.word.trim()
      if (!text) continue
      const a = Math.min(hi - 1, projectFrame(word.startMs)), b = projectFrame(word.endMs)
      if (speedMutesAudioAt(window, Math.floor((a + b) / 2))) continue
      if (tokens.length > first && /^(?:[\p{P}]+|n?['’][a-z]+)$/iu.test(text)) {
        const prev = tokens[tokens.length - 1]
        prev.text += text
        prev.b = Math.max(prev.b, b)
      } else tokens.push({ a, b: Math.max(a + 1, b), text })
    }
    const cues = transcript.words.length
      ? groupTranscriptPhrases(seq, project.height > project.width ? 12 : 18, 4, transcript.segments)
      : (transcript.segments ?? []).filter(s => s.startMs >= range.inFrame * 1000 / fps && s.endMs <= range.outFrame * 1000 / fps)
    for (const c of cues) {
      const a = projectFrame(c.startMs)
      const b = projectFrame(c.endMs)
      if (b > a && clean(c.text) && !speedMutesAudioAt(window, Math.floor((a + b) / 2))) {
        const cue = { a, b, text: clean(c.text) }
        list.push(cue)
        if (!seq.length) tokens.push(cue)
      }
    }
  }
  return list.sort((a, b) => a.a - b.a)
}

function sourceCuts(tl: Timeline, project: Project, args: Input, recipe: Recipe) {
  const managed = new Set(tl.filmEdits?.flatMap(e => e.items.map(i => i.id)))
  const assets = new Map(project.assets.map(a => [a.id, a]))
  const fps = project.fps
  const from = Math.round((args.startSec ?? 0) * fps)
  const to = args.endSec === undefined ? Infinity : Math.round(args.endSec * fps)
  if (from >= to) throw Error('结束时间必须晚于开始时间')
  const rows = tl.clips.filter(c => {
    const a = assets.get(c.assetId)
    return !managed.has(c.id) && live(tl, c, a) && !!a && ['video', 'image', 'compound', 'audio'].includes(a.kind) &&
      overlaps(c, from, to) && clipDurationFrames(c) > 0
  })
  const receipt = tl.filmSources?.find(s => s.skill === recipe.slug && s.style === recipe.option.id)
  const native = (receipt?.clips ?? []).flatMap(source => {
    const clip = tl.clips.find(c => c.id === source.id && c.assetId === source.assetId)
    return live(tl, clip, clip && assets.get(clip.assetId)) && clip.hasVideo && clip.opacity > 0 && overlaps(clip, from, to) ? [clip] : []
  })
  let host: Clip[] = []
  if (args.clipId) {
    const c = rows.find(c => c.id === args.clipId)
    if (!c) throw Error('主片段不在当前时间线范围内，或它已被隐藏、静音或属于编排层')
    host = [c]
  } else {
    // A single contiguous lane carries speech. Do not transcribe inserts, SFX or a music bed twice.
    let best = -1
    for (const track of tl.tracks) {
      if (track.role === 'music' || track.role === 'sfx' || track.role === 'ambience') continue
      const row = rows.filter(c => c.trackId === track.id)
      const score = row.reduce((sum, c) => {
        const a = assets.get(c.assetId)
        const dur = Math.min(to, clipEndFrame(c)) - Math.max(from, c.startFrame)
        return sum + dur * (a?.transcript && audible(tl, c) ? 8 : c.hasVideo ? 2 : 0.8)
      }, 0)
      if (row.length && score > best) { best = score; host = row }
    }
  }
  host.sort((a, b) => a.startFrame - b.startFrame)
  // A 3D presenter can enter before the first spoken line and hold for
  // several seconds after it. Keep those frames even if the audio has ASR.
  const wholeScene = recipe.slug === 'glasses-ball' && !args.clipId && native.length > 0
  const coverage = wholeScene ? native : host.length ? host : native
  // An inserted opener has its own track. Prefix it only when it actually touches the selected run.
  const leading = recipe.profile.form === 'intro' && coverage.length ? native.filter(c =>
    clipEndFrame(c) >= coverage[0].startFrame - 1 && c.startFrame < coverage[0].startFrame) : []
  if (!coverage.length) throw Error('需要当前时间线上的可用主片段。请先放入原声或正片，或先用原生工具生成主体。')
  const start = Math.max(from, Math.min(...[...leading, ...coverage].map(c => c.startFrame)))
  const end = Math.min(to, Math.max(...coverage.map(clipEndFrame)))
  if (end - start < fps * 3) throw Error('整片至少需要 3 秒可见内容，更短的区间请单独使用该效果')
  if (to !== Infinity && to > end + 1) throw Error('结束时间超过主片段，请核对目标范围')
  return { start, end, host: wholeScene && host.length ? host : coverage, native: native.filter(c => overlaps(c, start, end)) }
}


/** Treat authored cut points as constraints, speech boundaries and drum hits as candidates.
 * Dynamic programming minimizes rapid returns and repeated durations between each pair of pins. */
function cuts(start: number, end: number, cues: Cue[], pins: number[], beats: number[], fps: number, rhythm: boolean, aim: number) {
  const span = end - start
  const hardMin = Math.max(1, Math.round(fps * (rhythm ? 0.55 : 0.92)))
  const hard = [...new Set([start, ...pins, end])].sort((a, b) => a - b)
  const seconds = (f: number) => (f / fps).toFixed(2)
  for (const [i, f] of hard.entries()) {
    if (f < start || f > end) throw Error('分镜 ' + seconds(f) + ' 秒超出选择范围 ' + seconds(start) + '–' + seconds(end) + ' 秒')
    if (i && f - hard[i - 1] < hardMin) throw Error('指定的分镜过密，' + seconds(hard[i - 1]) +
      ' 和 ' + seconds(f) + ' 秒之间需至少间隔 ' + hardMin + ' 帧。同期字幕与素材可用同一个时间点')
  }
  const candidates = new Map<number, number>()
  const add = (t: number, priority: number) => {
    if (t <= start || t >= end) return
    candidates.set(t, Math.max(priority, candidates.get(t) || 0))
  }
  const interval = clamp(aim * fps, hardMin * 1.2, span / 3)
  cues.forEach((c, i) => {
    const intent = classify(c.text)
    const gap = c.a - (cues[i - 1]?.b ?? c.a)
    const priority = (intent === 'detail' ? 0.34 : 0.84) + (gap > fps * 0.19 ? 0.4 : 0)
    add(c.a, priority)
  })
  beats.forEach((f, i) => add(f, rhythm ? i % 4 === 0 ? 1.42 : 0.96 : 0.25))
  const out = [start]
  for (let j = 1; j < hard.length; j++) {
    const a = hard[j - 1], b = hard[j]
    const count = Math.round((b - a) / interval)
    if (count > 4000) throw Error('本段过长，请按章节指定开始和结束时间')
    for (let n = 1; n < count; n++) add(a + Math.round((b - a) * n / count), 0.01)
    const points = [a, ...Array.from(candidates.keys()).filter(f => f > a && f < b).sort((x, y) => x - y), b]
    const scores = points.map(() => Infinity)
    const prev = points.map(() => -1)
    scores[0] = 0
    for (let i = 1; i < points.length; i++) {
      const weight = candidates.get(points[i]) ?? 0
      for (let k = i - 1; k >= 0; k--) {
        const d = points[i] - points[k]
        if (d > 2.35 * interval && k < i - 1) break
        if (d < hardMin) continue
        const goal = interval * (points[k] === start ? 0.78 : points[i] === end ? 1.13 : 1)
        const repeat = prev[k] >= 0 && Math.abs(points[k] - points[prev[k]] - d) < fps * 0.18
        const cost = scores[k] + ((d - goal) / goal) ** 2 * 3.1 + 0.37 - weight * 0.52 + (repeat && !rhythm ? 0.18 : 0)
        if (cost < scores[i]) { prev[i] = k; scores[i] = cost }
      }
    }
    const segment: number[] = []
    for (let idx = points.length - 1; idx > 0; idx = prev[idx]) segment.unshift(points[idx])
    out.push(...segment)
  }
  while (out.length < 4) {
    const gaps = out.slice(1).map((f, i) => f - out[i])
    const i = gaps.indexOf(Math.max(...gaps))
    if (gaps[i] < hardMin * 2) throw Error('给开场、展开和收束分别保留一段可读的时间')
    out.splice(i + 1, 0, Math.round((out[i] + out[i + 1]) / 2))
  }
  return out
}

function materialShot(asset: Asset, shot: Shot, fps: number, startSec: number, seconds: number | undefined,
  label: string | undefined, cause: string, slow: boolean): Material {
  if (!['image', 'video'].includes(asset.kind)) throw Error(asset.name + ' 不是图片或视频')
  const from = Math.round(startSec * fps)
  // Nominal 60p and 120p are also stored as 60000/1001 and 120000/1001.
  // Allow the standard fractional rate and a two-decimal metadata round-off,
  // but never qualify e.g. 50p as 60p for a 30 fps timeline.
  const speed = slow && asset.kind === 'video' && (asset.nativeFps ?? 0) + 0.005 >= fps * 2 * 1000 / 1001 ? 0.5 : 1
  const available = asset.kind === 'image' ? Infinity : Math.floor((asset.durationFrames - from) / speed)
  const requested = seconds === undefined ? Math.round(fps * (shot.purpose === 'process' ? 5.2 : 3.6)) : Math.round(seconds * fps)
  const length = Math.min(available, shot.b - shot.a, requested)
  if (length < fps * 0.45) throw Error('「' + asset.name + '」在选定入点后素材太短，请调整 fromSec')
  return { id: asset.id, from: asset.kind === 'image' ? 0 : from, length, at: shot.a, cause, label, speed }
}

type Candidate = { asset: Asset; description: string; from: number; duration?: number }
function candidatesFor(asset: Asset): Candidate[] {
  if (!['image', 'video'].includes(asset.kind) || asset.webSource?.rights === 'restricted') return []
  const v = asset.analysis?.visual
  const segments = asset.scenes?.scenes.filter(s => s.endMs - s.startMs > 950) ?? []
  if (segments.length) return segments.map(s => ({
    asset, description: s.summary, from: s.startMs / 1000, duration: (s.endMs - s.startMs) / 1000
  }))
  // Uninspected media is never matched on a generic filename (e.g. camera roll / exports).
  return v && (asset.kind === 'image' || asset.durationSec >= 1)
    ? [{ asset, from: 0, description: [v.description, ...(v.keywords ?? [])].join(' ') }] : []
}

function assignMaterials(shots: Shot[], args: Input, project: Project, host: Clip[], recipe: Recipe, notes: string[]) {
  const fps = project.fps
  const byId = new Map(project.assets.map(a => [a.id, a]))
  const used = new Set(host.map(c => c.assetId))
  const slow = recipe.slug === 'slowmo-vlog'
  const manual = args.materials
  const auto = args.autoMaterials && (recipe.signature.method === 'builtIn' || ['koubo-pc-window','koubo-motion-talk',
    'koubo-detail-show','koubo-outfit-show','koubo-talk-cards','koubo-visual-edit'].includes(recipe.slug))
  for (const m of manual) {
    const asset = byId.get(m.assetId)
    if (!asset) throw Error('找不到指定素材 ' + m.assetId)
    if (asset.webSource?.rights === 'restricted') throw Error('素材标记为受限，请换成可使用的版本')
    const at = m.atSec === undefined ? undefined : Math.round(m.atSec * fps)
    const match = simple(m.match ?? '')
    let shot = at !== undefined ? shots.find(s => s.a === at) :
      match ? shots.find(s => !s.material && simple(s.quote).includes(match)) :
      shots.find(s => s.act === 'body' && !s.material)
    if (!shot && at === undefined && !match) shot = shots.find(s => !s.material)
    if (!shot || shot.material) throw Error('「' + asset.name + '」没有唯一可用的分镜，请指定独立 atSec 或匹配原话')
    shot.material = materialShot(asset, shot, fps, m.fromSec, m.lengthSec, m.label, m.match || '指定素材', slow)
    if (m.label) shot.label = m.label
    used.add(m.assetId)
  }
  if (auto) {
    const pool = project.assets.flatMap(a => used.has(a.id) || a.mgScene ? [] : candidatesFor(a))
    for (const shot of shots) {
      if (shot.act !== 'body' || shot.material || shot.purpose === 'pause') continue
      const terms = [...new Set([shot.label, ...words(shot.quote)])]
        .map(simple).filter(k => k.length >= (/[a-z]/i.test(k) ? 4 : 2) && !stop.test(k) && !/^\d+$/.test(k))
      const best = pool.filter(c => !used.has(c.asset.id))
        .map(c => ({ c, matching: terms.filter(term => simple(c.description).includes(term)) }))
        .filter(({ matching }) => matching.length)
        .sort((a, b) => b.matching.length - a.matching.length || (b.c.asset.kind === 'video' ? 1 : 0) - (a.c.asset.kind === 'video' ? 1 : 0))[0]
      if (!best) continue
      const { asset, duration, from } = best.c
      shot.material = materialShot(asset, shot, fps, from, duration && Math.min(5, duration), undefined, '画面分析匹配 ' + best.matching.join('、'), slow)
      used.add(asset.id)
    }
  }
  const picked = shots.flatMap(s => s.material ? [s.material] : [])
  if (picked.some(m => byId.get(m.id)?.webSource?.rights === 'attribution')) notes.push('使用了需署名的素材，请核对来源信息')
  if (slow && !picked.some(m => m.speed < 1)) notes.push('需要至少两倍工程帧率的实拍素材，当前无法获得真实半速画面')
  if (recipe.signature.method === 'builtIn' && !picked.length && shots.length > 4 && host.length < 3) {
    notes.push('未匹配到已核实的补充镜头。请用 inspect_assets 检查素材或按镜头提供 materials')
  }
}


export function directFilm(project: Project, recipe: Recipe, args: Input): Plan {
  const tl = getTimeline(project)
  const fps = project.fps
  const { start, end, host, native } = sourceCuts(tl, project, args, recipe)
  const notes: string[] = []
  const assets = new Map(project.assets.map(a => [a.id, a]))
  // A subtitle's text belongs to its asset. clip.subtitle is only a style override
  // and is normally absent on captions inserted with the default style.
  const captions = new Set(tl.tracks.filter(t => t.kind === 'subtitle').map(t => t.id))
  const subs = tl.clips.filter(c => {
    if (!captions.has(c.trackId) || !c.hasVideo || !overlaps(c, start, end)) return false
    const a = assets.get(c.assetId)
    return a?.kind === 'subtitle' && a.name.trim() && live(tl, c, a)
  })
  const speech: Cue[] = []
  let cues = spoken(tl, project, host, start, end, speech)
  const audibleSpeech = cues.length > 0 || speech.length > 0
  speech.sort((a, b) => (a.a + a.b) - (b.a + b.b))
  if (!cues.length && subs.length) {
    const track = subs[0].trackId
    cues = subs.filter(c => c.trackId === track).map(c => ({
      a: Math.max(start, c.startFrame), b: Math.min(end, clipEndFrame(c)), text: assets.get(c.assetId)?.name ?? ''
    })).sort((a, b) => a.a - b.a)
  }
  const pinned = new Map<number, Input['cues'][number]>()
  for (const c of args.cues) {
    const at = Math.round(c.atSec * fps)
    if (at < start || at >= end || pinned.has(at)) throw Error('文案时间点重复或超出本段范围')
    pinned.set(at, c)
  }
  if (!cues.length && !args.cues.length) notes.push('没有可读转录，保留现场内容，不使用演示文案。可传 cues 或补做转录')
  const pinTimes = [...pinned.keys(), ...args.materials.flatMap(m => m.atSec === undefined ? [] : [Math.round(m.atSec * fps)])]
  const beatData = args.beats.length ? args.beats.map(t => Math.round(t * fps))
    : [...host, ...tl.clips.filter(c => tl.tracks.some(t => t.id === c.trackId && t.role === 'music') && audible(tl, c))]
      .flatMap(c => (c.markers ?? []).map(p => c.startFrame + p.frame))
  const beats = [...new Set(beatData.filter(f => f >= start && f < end))].sort((a, b) => a - b)
  const rhythm = recipe.profile.form === 'rhythm'
  if (rhythm && !beats.length) notes.push('尚未提供真实节拍，先用 detect_audio_anchors 检测并传 beats，避免机械等距切镜')
  const times = cuts(start, end, cues, pinTimes, beats, fps, rhythm, recipe.profile.interval / args.pace)
  const tag = labeler(cues)
  const used = new Set<string>()
  let tokenIndex = 0
  const shots: Shot[] = times.slice(0, -1).map((a, i) => {
    const b = times[i + 1]
    const act = i === 0 ? 'open' : i === times.length - 2 ? 'close' : 'body'
    const line = pinned.get(a)
    const startWord = tokenIndex
    while (tokenIndex < speech.length && speech[tokenIndex].a + speech[tokenIndex].b < 2 * b) tokenIndex++
    const text = speech.length
      ? joinSpeech(speech.slice(startWord, tokenIndex).map(t => t.text))
      : joinSpeech(cues.filter(c => c.a >= a && c.a < b).map(c => c.text))
    const quote = clean(text || (speech.length ? '' : line?.text ?? ''))
    const caption = (act === 'open' ? args.title : act === 'close' ? args.ending : undefined) || line?.text
    let label = caption ?? tag(quote, project.height > project.width ? 8 : 12, used)
    if (label && !caption && (used.has(simple(label)) || !simple(label))) label = ''
    if (label) used.add(simple(label))
    const intent = line?.purpose ?? (i === 0 ? 'reveal' : classify(quote))
    return { a, b, act, purpose: intent, quote, label }
  })
  assignMaterials(shots, args, project, host, recipe, notes)
  if (args.musicId && !assets.get(args.musicId)?.hasAudio) throw Error('指定配乐不存在或没有音频流')
  return { start, end, frameRate: fps, host, native, shots, notes, beats, audibleSpeech, hasSubtitles: !!subs.length }
}
