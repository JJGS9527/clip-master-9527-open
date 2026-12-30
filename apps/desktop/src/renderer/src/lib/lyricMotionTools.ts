/**
 * make_lyric_motion：歌词 MV / 文字快闪 / 口播大字。引擎是自研的 resources/mg/kit/lyric.js
 * （10 套中文审美主题 + 18 个版式 + 入场 / 停留 / 退场 / 运镜 / 装饰），做成一个 MG 场景
 * （之后 preview_mg_scene / render_mg_scene 照常用），这里负责：
 *
 * - 歌词从哪来、几点几秒唱：时间线上的字幕（歌曲转写出来的、导进来的）/ 带 [mm:ss.xx] 的 LRC /
 *   没有时间的歌词 —— 有转写或字幕时逐字对时（错字也对得上），都没有时按拍子自动排（不跟歌声，会说清楚）；
 * - 时间口径只有这一处：每句最后交给引擎的就是场景内的 t（起点）和 d（多长），引擎只在句内分镜时把切点吸到拍点上；
 * - 歌在哪：时间线上的音频片段（剪过头尾、变过速都按片段换算），解码一次算拍子网格和响度；
 * - 段落：空行 / 长停顿 / 重复的副歌自动分段（同一段用同一套版式，副歌第二次出现沿用第一次的镜头）；
 * - 主题：10 套中文主题，中文名或情绪词（「国风」「燃」「清冷」）都认；同一个种子 = 同一套随机，改歌词不换脸；
 * - 逐行指定：第几句用哪个版式 / 入场 / 停留 / 退场 / 运镜 / 装饰、切几个镜头；
 * - 返回逐行的镜头清单（中文部件名）+ 几张抽帧，渲染默认放回歌曲在时间线上的位置、无声（声音是时间线上那首歌）。
 */
import { getTimeline, type Asset, type Clip, type Project } from '@kb/project-schema'
import { previewLog } from '@kb/preview-engine'
import type { AgentImagePart } from '../../../shared/agentChat'
import type { MgSceneMeta } from '../../../shared/mgScene'
import {
  LYRIC_GROUP_ZH,
  LYRIC_THEMES,
  lyricMoodThemes,
  lyricPartName,
  lyricThemeDark,
  lyricThemeName,
  resolveLyricPart,
  resolveLyricTheme,
  type LyricGroup
} from '../../../shared/lyricCatalog'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { subtitleItems } from './agentPlanTools'
import {
  alignLyricsToTimed,
  analyzeSongSamples,
  buildLyricSource,
  cleanLyricText,
  escapeLyricMarkup,
  isInterludeRow,
  LYRIC_SCENE_HTML,
  parseLineMarks,
  parseLyricRows,
  sliceAnalysis,
  type SongAnalysis
} from './lyricMotion'

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined)
const r2 = (v: number): number => Math.round(v * 100) / 100
const r3 = (v: number): number => Math.round(v * 1000) / 1000
/** 上屏字数（标记字符不算） */
const vlenOf = (text: string): number => [...String(text ?? '').replace(/[\s*/|]/g, '')].length
const clock = (sec: number): string => `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, '0')}`

export type LyricMotionDeps = {
  /** mgSceneTools 的 render_mg_scene（同一条落位 / 导入路径） */
  render: (args: Raw) => Promise<AgentToolResult>
}

/** 存在场景参数里的工具层规格（改场景时没传的参数沿用这些） */
type LyricSpec = {
  source: 'subtitles' | 'lyrics'
  lyrics?: string
  subtitleTrackId?: string
  audioClipId?: string
  startSec?: number
  endSec?: number
  title?: string
  artist?: string
  theme?: string
  seed: number
  background: 'normal' | 'transparent' | 'green' | 'black'
  avoidCenter?: boolean
  centerDir?: 'tb' | 'lr'
  /** 动作帧率：12 一拍二（手绘感，默认）/ 8 一拍三 / 0 每帧都动 */
  koma?: number
  /** 镜头切得更碎（一句切更多镜） */
  dense?: boolean
  /** 字比歌声早出现几秒（默认 0.2；0 = 和歌声同时） */
  leadSec?: number
  /** 跟唱填色（卡拉OK）：false = 整支片子都不要 */
  fill?: boolean
  /** 背景层：点名一个（不传 = 按段落随机挑，和主题搭） */
  bg?: string
  /** 画框层（四角标记 / REC / 时间码 / 进度条）：false = 不要 */
  hud?: boolean
  lines?: Raw[]
  /** 场景第 0 秒在时间线上的位置（render 默认放这里） */
  timelineStartSec: number
}

/** 交给引擎的一行：时间就是最终时间（场景内秒） */
type EngineLine = {
  t: number
  d: number
  text: string
  part: number
  interlude?: boolean
  emph?: boolean
  hit?: boolean
  note?: string
  layout?: string
  enter?: string
  hold?: string
  exit?: string
  cam?: string
  trans?: string
  under?: string
  meta?: string
  decor?: string[]
  cuts?: number
  /** 这一句要不要跟唱填色 */
  fill?: boolean
  /** 字符衔接：和上一镜相同的字从旧位置滑到新位置、旧字下沉融掉（false = 这一句不要） */
  morph?: boolean
}

// ── 歌曲：解码一次、分析结果按文件缓存 ─────────────────────────────

const songCache = new Map<string, SongAnalysis>()

export async function analyzeSong(path: string): Promise<SongAnalysis> {
  const hit = songCache.get(path)
  if (hit) return hit
  const started = performance.now()
  const response = await fetch(window.desktop.toMediaUrl(path))
  if (!response.ok) throw new Error(`读不到歌曲文件（HTTP ${response.status}）`)
  const bytes = await response.arrayBuffer()
  const ctx = new OfflineAudioContext(1, 1, 44100)
  const audio = await ctx.decodeAudioData(bytes.slice(0))
  const mono = new Float32Array(audio.length)
  for (let c = 0; c < audio.numberOfChannels; c += 1) {
    const d = audio.getChannelData(c)
    for (let i = 0; i < d.length; i += 1) mono[i] += d[i] / audio.numberOfChannels
  }
  const result = analyzeSongSamples(mono, audio.sampleRate)
  previewLog.log('agent', 'info', '歌词动效：分析歌曲', { 秒: r2(result.duration), BPM: result.bpm, 拍: result.beats.length, ms: Math.round(performance.now() - started) })
  if (songCache.size > 6) songCache.clear()
  songCache.set(path, result)
  return result
}

export type SongRef = { clip: Clip; asset: Asset; startSec: number; endSec: number; inSec: number; speed: number }

/** 时间线上的歌：点名的片段，或者和范围重叠最多的那条音频片段 */
export function findSong(project: Project, wantClipId: string, range: { from?: number; to?: number }): SongRef | string | null {
  const fps = project.fps
  const tl = getTimeline(project)
  const ref = (clip: Clip): SongRef | null => {
    const asset = project.assets.find((a) => a.id === clip.assetId)
    if (!asset || !(asset.kind === 'audio' || (asset.kind === 'video' && asset.hasAudio && clip.hasAudio))) return null
    return {
      clip,
      asset,
      startSec: clip.startFrame / fps,
      endSec: (clip.startFrame + clip.outFrame - clip.inFrame) / fps,
      inSec: clip.inFrame / fps,
      speed: clip.audio?.speed && clip.audio.speed > 0 ? clip.audio.speed : 1
    }
  }
  if (wantClipId) {
    const clip = tl.clips.find((c) => c.id === wantClipId)
    if (!clip) return `时间线上没有片段 ${wantClipId}（read_timeline 查音频片段的 id）`
    return ref(clip) ?? `片段 ${wantClipId} 不是带声音的音频 / 视频`
  }
  const from = range.from ?? 0
  const to = range.to ?? Number.POSITIVE_INFINITY
  let best: SongRef | null = null
  let bestScore = 0
  for (const clip of tl.clips) {
    const r = ref(clip)
    if (!r || r.asset.kind !== 'audio') continue
    const overlap = Math.max(0, Math.min(to, r.endSec) - Math.max(from, r.startSec))
    if (overlap > bestScore) {
      best = r
      bestScore = overlap
    }
  }
  return best
}

export const songTitle = (asset: Asset): string =>
  asset.name
    .replace(/\.[a-z0-9]{2,4}$/i, '')
    .replace(/[（(【\[][^）)】\]]*[）)】\]]/g, '')
    .replace(/[_]+/g, ' ')
    .trim()
    .slice(0, 24)

// ── 没有时间可对时：按字数 + 拍子排一遍（不跟歌声，会在返回里说清楚）────────────

function autoTimeline(rows: Array<{ text: string; blank: boolean }>, bpm: number): { lines: EngineLine[]; total: number } {
  const beat = bpm > 0 ? 60 / bpm : 0
  const lines: EngineLine[] = []
  let t = 0.4
  let part = 0
  let blankBefore = false
  for (const row of rows) {
    if (row.blank) {
      blankBefore = true
      continue
    }
    if (blankBefore && lines.length) {
      part += 1
      t += beat ? beat * 2 : 0.8
    }
    blankBefore = false
    if (isInterludeRow(row.text)) {
      const secs = Math.max(1, Math.min(30, Number(/(\d+(?:\.\d+)?)/.exec(row.text)?.[1] ?? 4)))
      lines.push({ t: r3(t), d: r3(secs), text: '', part, interlude: true })
      t += secs
      continue
    }
    const marks = parseLineMarks(row.text)
    if (!marks.text) continue
    let d = Math.max(1.3, Math.min(5.2, 0.8 + vlenOf(marks.text) * 0.17))
    if (beat) d = Math.max(2, Math.round(d / beat)) * beat
    lines.push({
      t: r3(t),
      d: r3(d),
      text: marks.text,
      part,
      ...(marks.emph ? { emph: true } : {}),
      ...(marks.hit ? { hit: true } : {}),
      ...(marks.note ? { note: marks.note } : {})
    })
    t += d
  }
  return { lines, total: r3(t + 0.8) }
}

// ── 主流程 ────────────────────────────────────────────────────────

export async function makeLyricMotion(args: Raw, deps: LyricMotionDeps): Promise<AgentToolResult> {
  const state = useEditor.getState()
  const project = state.project
  const fps = project.fps
  const notes: string[] = []

  // 改场景：没传的参数沿用上一版
  const sceneId = str(args.sceneId)
  let prev: LyricSpec | null = null
  let prevMeta: MgSceneMeta | null = null
  if (sceneId) {
    const read = await window.desktop.mgSceneRead(sceneId)
    if (!read.ok) return fail(read.message)
    prevMeta = read.meta
    const p = (read.meta.params as Raw | undefined)?.lyricMotion
    if (!p || typeof p !== 'object') return fail(`场景 ${sceneId} 不是歌词动效场景（它是普通 MG 场景，用 write_mg_scene 改）`)
    prev = p as LyricSpec
  }
  const pick = <K extends keyof LyricSpec>(key: K, value: LyricSpec[K] | undefined): LyricSpec[K] | undefined => (value !== undefined ? value : prev ? prev[key] : undefined)

  const lyricsArg = typeof args.lyrics === 'string' && args.lyrics.trim() ? args.lyrics : undefined
  const sourceArg = args.source === 'subtitles' || args.source === 'lyrics' ? args.source : undefined
  const source: 'subtitles' | 'lyrics' = sourceArg ?? (lyricsArg ? 'lyrics' : prev?.source ?? 'subtitles')
  const lyricsText = source === 'lyrics' ? lyricsArg ?? prev?.lyrics ?? '' : ''
  if (source === 'lyrics' && !lyricsText.trim()) return fail('source=lyrics 要给 lyrics（每行一句；可以带 [mm:ss.xx] 时间；*词* 强调，行尾 ! 重拍，[间奏 8] 间奏，歌词|注释）')
  const startArg = pick('startSec', num(args.startSec))
  const endArg = pick('endSec', num(args.endSec))

  // ── 歌 ──
  const songFound = findSong(project, str(args.audioClipId) || prev?.audioClipId || '', { from: startArg, to: endArg })
  if (typeof songFound === 'string') return fail(songFound)
  const song = songFound

  // ── 字幕（source=subtitles，或者给对时用）──
  const trackId = str(args.subtitleTrackId) || prev?.subtitleTrackId || undefined
  const subs = subtitleItems(project, trackId ? { trackId } : {})
    .map((item) => ({ start: item.clip.startFrame / fps, end: (item.clip.startFrame + item.clip.outFrame - item.clip.inFrame) / fps, text: item.text }))
    .filter((s) => s.text.trim())

  // ── 场景在时间线上的范围 ──
  let S: number
  let E: number
  if (startArg !== undefined) S = Math.max(0, startArg)
  else if (song) S = song.startSec
  else if (source === 'subtitles' && subs.length) S = Math.max(0, subs[0].start - 0.4)
  else S = 0
  if (endArg !== undefined) E = endArg
  else if (song) E = song.endSec
  else if (source === 'subtitles' && subs.length) E = subs[subs.length - 1].end + 1
  else E = Number.NaN
  const inRange = subs.filter((s) => s.end > S + 0.05 && (Number.isNaN(E) || s.start < E - 0.05))

  // ── 歌词与时间（场景内秒）──
  /** interlude = 歌词里点名的间奏秒数（text 为空） */
  type Line = { start: number; end?: number; text: string; blank?: boolean; interlude?: number }
  let lines: Line[] = []
  let timed = true
  let timeSource = ''
  let autoRows: Array<{ text: string; blank: boolean }> = []
  /** 歌曲文件里的秒 → 场景内秒 */
  const songToScene = (a: number): number => (song ? song.startSec + (a - song.inSec) / song.speed - S : a)
  if (source === 'subtitles') {
    if (!inRange.length) {
      return fail(
        subs.length
          ? `${clock(S)}–${Number.isNaN(E) ? '结尾' : clock(E)} 这段时间里没有字幕（字幕在 ${clock(subs[0].start)}–${clock(subs[subs.length - 1].end)}）：调整 startSec / endSec，或直接给 lyrics`
          : '时间线上没有字幕可当歌词：给 lyrics（贴歌词，有转写会自动对时），或者先 transcribe_media 转写这首歌、add_subtitles_from_transcript 落成字幕'
      )
    }
    lines = inRange.map((s) => ({ start: Math.max(0, s.start - S), end: s.end - S, text: cleanLyricText(escapeLyricMarkup(s.text)) })).filter((l) => l.text)
    timeSource = `时间线字幕 ${lines.length} 句`
  } else {
    const parsed = parseLyricRows(lyricsText)
    if (!parsed.sung) return fail('lyrics 里没有歌词')
    if (parsed.timed) {
      // LRC：时间按歌曲文件算（有歌的时候），没有歌按场景起点算
      let blank = false
      for (const row of parsed.rows) {
        if (row.blank) {
          blank = true
          continue
        }
        const gap = isInterludeRow(row.text) ? Math.max(1, Math.min(60, Number(/(\d+(?:\.\d+)?)/.exec(row.text)?.[1] ?? 4))) : 0
        for (const t of row.times) {
          const start = Math.max(0, song ? songToScene(t) : t)
          // 带时间的 [间奏 8]：这一段只有背景在动，别把标记本身当歌词打上去
          if (gap) lines.push({ start, text: '', interlude: gap })
          else lines.push({ start, text: cleanLyricText(row.text), blank })
        }
        blank = false
      }
      lines.sort((a, b) => a.start - b.start)
      timeSource = `歌词里的 LRC 时间 ${lines.filter((l) => l.text).length} 句${song ? '（按歌曲文件时间换算到时间线）' : '（相对场景起点）'}`
    } else {
      // 没有时间：有转写（词级）或字幕就逐字对时
      const sung = parsed.rows.filter((r) => !r.blank && !isInterludeRow(r.text))
      const words = song?.asset.transcript?.words ?? []
      const units = words.length
        ? words
          .map((w) => ({ text: w.word, start: songToScene(w.startMs / 1000), end: songToScene(w.endMs / 1000) }))
          .filter((w) => w.end > 0 && (Number.isNaN(E) || w.start < E - S))
        : inRange.map((s) => ({ text: s.text, start: s.start - S, end: s.end - S }))
      if (units.length >= 3) {
        const aligned = alignLyricsToTimed(sung.map((r) => r.text), units)
        let k = 0
        let blank = false
        let good = 0
        for (const row of parsed.rows) {
          if (row.blank) {
            blank = true
            continue
          }
          if (isInterludeRow(row.text)) continue
          const a = aligned[k]
          k += 1
          if (a.matched >= 0.3) good += 1
          lines.push({ start: Math.max(0, a.start), end: a.end, text: cleanLyricText(row.text), blank })
          blank = false
        }
        timeSource = `贴的歌词按${words.length ? '歌曲转写（逐词）' : '时间线字幕'}逐字对时：${good}/${sung.length} 句对得上`
        if (good < sung.length * 0.6) notes.push(`只有 ${good}/${sung.length} 句和${words.length ? '转写' : '字幕'}对得上，时间可能不准：看抽帧里字和歌声对不对，不对就给 LRC 时间，或者让用户确认这是不是这首歌的歌词`)
      } else {
        timed = false
        autoRows = parsed.rows.map((r) => ({ text: r.blank ? '' : isInterludeRow(r.text) ? r.text : cleanLyricText(r.text), blank: r.blank })).filter((r) => r.blank || r.text)
        timeSource = '没有时间可对：按拍子自动排（不跟歌声）'
        notes.push(
          song
            ? `歌词没有时间、这首歌也没有转写，每句的时间是按字数和拍子估的，不会跟着歌声走。要对上：先 transcribe_media（assetId=${song.asset.id}）转写这首歌，再用同样的参数调一次（会逐字对时）；或者给带 [mm:ss.xx] 的 LRC`
            : '没有歌曲也没有时间：按字数和默认节奏排的。要跟音乐走，先把歌放上时间线（音频轨）再调'
        )
      }
    }
  }
  if (timed && !lines.some((l) => l.text)) return fail('整理完没有可用的歌词（全是标点？）')

  // ── 场景时长 ──
  let D: number
  if (!Number.isNaN(E)) D = E - S
  else if (timed) {
    const last = lines[lines.length - 1]
    D = (last.end ?? last.start + (last.interlude ?? 4)) + 1
  } else D = autoTimeline(autoRows, 0).total
  if (!timed && song) D = Math.min(D, song.endSec - S)
  D = r3(D)
  if (!(D >= 1)) return fail(`场景太短（${r2(D)} 秒）：检查 startSec / endSec`)
  if (D > 600) return fail(`这一段 ${Math.round(D)} 秒，单个场景最长 600 秒：用 startSec / endSec 分成两段（比如按段落 / 副歌分），各做一个场景`)
  if (timed) lines = lines.filter((l) => l.start < D - 0.3)

  // ── 拍子 / 响度 ──
  let analysis: SongAnalysis | null = null
  let audio: ReturnType<typeof sliceAnalysis> | null = null
  /** 场景第 0 秒对应歌曲文件里的第几秒 */
  const songOffset = song ? song.inSec + (S - song.startSec) * song.speed : 0
  if (song) {
    try {
      analysis = await analyzeSong(song.asset.path)
      audio = sliceAnalysis(analysis, songOffset, D, song.speed)
    } catch (error) {
      notes.push(`歌曲没分析成（${error instanceof Error ? error.message : String(error)}）：镜头切点不吸拍子`)
    }
  }

  // ── 歌词源：每行带最终时间（t 起点、d 多长，场景内秒）──
  let engineLines: EngineLine[] = []
  if (timed) {
    const sorted = lines.filter((l) => l.text).sort((a, b) => a.start - b.start)
    const named = lines.filter((l) => !l.text && l.interlude)
    const src = buildLyricSource(sorted, { duration: D, title: Boolean(str(args.title) || prev?.title || song) })
    let part = 0
    sorted.forEach((l, i) => {
      if (i > 0 && src.partBreaks[i]) part += 1
      const next = sorted[i + 1]
      const end = Math.min(l.end ?? l.start + 4, next ? next.start : D, D)
      const marks = parseLineMarks(l.text)
      if (!marks.text) return
      engineLines.push({
        t: r3(l.start),
        d: Math.max(0.35, r3(end - l.start)),
        text: marks.text,
        part,
        ...(marks.emph ? { emph: true } : {}),
        ...(marks.hit ? { hit: true } : {}),
        ...(marks.note ? { note: marks.note } : {})
      })
    })
    // 歌词里点名的间奏优先；自动看出来的空白段落和它重叠就不重复插
    const gaps = named.map((l) => ({ t: l.start, d: Math.min(l.interlude ?? 4, D - l.start) }))
    for (const gap of src.interludes) if (!gaps.some((g) => gap.t < g.t + g.d - 0.2 && g.t < gap.t + gap.d - 0.2)) gaps.push(gap)
    for (const gap of gaps) if (gap.d > 0.8) engineLines.push({ t: r3(gap.t), d: r3(gap.d), text: '', part, interlude: true })
    engineLines.sort((a, b) => a.t - b.t)
  } else {
    // 没时间：按字数 + BPM 排（拍子已经分析出来时按真实 BPM 对齐小节）
    const auto = autoTimeline(autoRows, audio?.bpm ?? 0)
    engineLines = auto.lines
    D = r3(Math.min(D, Math.max(1, auto.total)))
    if (analysis && song) audio = sliceAnalysis(analysis, songOffset, D, song.speed)
  }
  engineLines = engineLines.filter((l) => l.t < D - 0.2)
  const sungLines = engineLines.filter((l) => !l.interlude)
  if (!sungLines.length) return fail('整理完没有可用的歌词')
  /** 第 n 句（1 起）在 engineLines 里的下标 —— 引擎报告里的 cut.line 就是这个下标 */
  const lineIndex = engineLines.flatMap((l, i) => (l.interlude ? [] : [i]))
  const parts = 1 + Math.max(0, ...engineLines.map((l) => l.part))
  const interludes = engineLines.length - sungLines.length

  // ── 主题 / 种子 ──
  const themeArg = str(args.theme) || str(args.mood) || str(args.style)
  let theme = themeArg ? resolveLyricTheme(themeArg) : prev?.theme ?? null
  const moodHit = themeArg ? lyricMoodThemes(themeArg) : null
  if (themeArg && !theme) {
    return fail(`没有「${themeArg}」这个主题。可选：${LYRIC_THEMES.map((t) => `${t.name}（${t.key}）`).join('、')}；也可以直接说情绪，比如「国风」「燃」「清冷」「夜景」「可爱」「高级」`)
  }
  const bgArg = args.background === 'transparent' || args.background === 'green' || args.background === 'black' || args.background === 'normal' ? args.background : undefined
  const background = bgArg ?? prev?.background ?? 'normal'
  // 透明 / 绿幕 / 黑底是要叠到别的画面上的：浅底主题的字是深色，叠上去看不清 —— 换同情绪里的深底主题
  if (background !== 'normal' && theme && !lyricThemeDark(theme)) {
    const alt = (moodHit?.themes ?? []).find((k) => lyricThemeDark(k)) ?? 'inkWhite'
    notes.push(`「${lyricThemeName(theme)}」是浅底深字的主题，叠到画面上看不清，换成「${lyricThemeName(alt)}」（要坚持用就把 background 设回 normal）`)
    theme = alt
  }
  const seedArg = num(args.seed)
  const seed = seedArg !== undefined ? Math.abs(Math.round(seedArg)) % 2 ** 31 : args.reroll === true || !prev ? Math.floor(Math.random() * 2 ** 31) : prev.seed
  // 没点名主题时按种子挑一个（叠加模式只挑深底）
  const pool = LYRIC_THEMES.filter((t) => (background === 'normal' ? true : t.dark))
  const themeKey = theme ?? (moodHit?.themes ?? []).find((k) => pool.some((t) => t.key === k)) ?? pool[seed % pool.length].key
  const avoidCenter = pick('avoidCenter', bool(args.avoidCenter)) ?? false
  const centerDir = (args.centerDir === 'lr' || args.centerDir === 'tb' ? args.centerDir : prev?.centerDir) as 'tb' | 'lr' | undefined
  const kArg = num(args.koma)
  const koma = kArg === 0 || kArg === 8 || kArg === 12 ? kArg : prev?.koma ?? 12
  const dense = pick('dense', bool(args.dense)) ?? false
  /** 提前量：字比歌声早出现多少秒（眼睛要先读到才觉得同步；0 = 同时） */
  const leadSec = Math.max(0, Math.min(0.6, pick('leadSec', num(args.leadSec)) ?? 0.2))
  const fill = pick('fill', bool(args.fill)) ?? true
  const bgArg2 = str(args.bg)
  const bgKey = bgArg2 ? resolveLyricPart('bg', bgArg2) : prev?.bg ?? null
  if (bgArg2 && !bgKey) notes.push(`没有「${bgArg2}」这个背景（mg_reference topic=lyrics name=bg 查），这次按主题自动挑`)
  const showHud = pick('hud', bool(args.hud)) ?? true

  // ── 逐句指定 ──
  const linesIn = Array.isArray(args.lines) ? (args.lines as Raw[]) : prev?.lines ?? []
  const GROUP_ARGS: Array<Exclude<LyricGroup, 'decor' | 'bg'>> = ['layout', 'enter', 'hold', 'exit', 'cam', 'trans', 'under', 'meta']
  for (const item of linesIn) {
    const n = num(item.line)
    if (n === undefined || n < 1 || n > sungLines.length) {
      notes.push(`lines 里的 line=${String(item.line)} 不在 1–${sungLines.length} 里，没用上`)
      continue
    }
    const target = sungLines[n - 1]
    for (const group of GROUP_ARGS) {
      const want = item[group]
      if (want === undefined || want === '') continue
      const key = resolveLyricPart(group, want)
      if (key) target[group] = key
      else notes.push(`第 ${n} 句的 ${group}「${String(want)}」没有这个${LYRIC_GROUP_ZH[group]}（mg_reference topic=lyrics name=${group} 查）`)
    }
    if (item.decor !== undefined) {
      const list = (Array.isArray(item.decor) ? item.decor : [item.decor]).map((d) => resolveLyricPart('decor', d)).filter((d): d is string => Boolean(d))
      target.decor = list
    }
    const cuts = num(item.cuts)
    if (cuts !== undefined && cuts >= 1) target.cuts = Math.min(6, Math.round(cuts))
    if (item.emph === true) target.emph = true
    if (item.hit === true) target.hit = true
    if (item.fill === true || item.fill === false) target.fill = item.fill
    if (item.morph === true || item.morph === false) target.morph = item.morph
    if (typeof item.note === 'string' && item.note.trim()) target.note = item.note.trim()
  }

  // ── 场景参数 ──
  const width = prevMeta?.width ?? project.width
  const height = prevMeta?.height ?? project.height
  /**
   * 帧率：动作按一拍二 / 一拍三（每秒 12 / 8 张画）走时 24fps 就够，比 30fps 少渲染两成；
   * 点名每帧都动（koma 0）才跟工程帧率。
   */
  const sceneFps = koma === 0 ? Math.min(60, Math.max(24, fps)) : 24
  const transparent = background === 'transparent'
  const title = str(args.title) || prev?.title || (song && !transparent ? songTitle(song.asset) : '')
  const artist = str(args.artist) || prev?.artist || ''
  const lyric = {
    theme: themeKey,
    seed,
    koma,
    dense,
    lead: leadSec,
    ...(fill ? {} : { fill: false }),
    ...(showHud ? {} : { hud: false }),
    ...(bgKey ? { pool: { bg: [bgKey] } } : {}),
    background,
    avoidCenter,
    ...(centerDir ? { centerDir } : {}),
    title: transparent ? '' : title,
    artist: transparent ? '' : artist,
    ...(audio ? { beats: audio.beats, energy: audio.energy, energyRate: audio.energyRate, bpm: audio.bpm } : {}),
    lines: engineLines
  }
  const spec: LyricSpec = {
    source,
    ...(source === 'lyrics' ? { lyrics: lyricsText } : {}),
    ...(trackId ? { subtitleTrackId: trackId } : {}),
    ...(song ? { audioClipId: song.clip.id } : {}),
    ...(startArg !== undefined ? { startSec: startArg } : {}),
    ...(endArg !== undefined ? { endSec: endArg } : {}),
    ...(title ? { title } : {}),
    ...(artist ? { artist } : {}),
    theme: themeKey,
    seed,
    background,
    avoidCenter,
    ...(centerDir ? { centerDir } : {}),
    koma,
    dense,
    leadSec,
    ...(fill ? {} : { fill: false }),
    ...(showHud ? {} : { hud: false }),
    ...(bgKey ? { bg: bgKey } : {}),
    lines: linesIn,
    timelineStartSec: r2(S)
  }
  const name = str(args.name) || prevMeta?.name || `歌词动效·${title || sungLines[0]?.text.slice(0, 8) || '未命名'}`
  const saved = await window.desktop.mgSceneSave({
    id: sceneId || undefined,
    name,
    html: LYRIC_SCENE_HTML,
    duration: D,
    width,
    height,
    fps: sceneFps,
    transparent,
    seed: 20260927,
    params: { lyric, lyricMotion: spec },
    notes: `歌词动效（主题 ${lyricThemeName(themeKey)}）：${timeSource}`
  })
  if (!saved.ok) return fail(saved.message)
  const meta = saved.meta

  // ── 加载 + 抽帧：几句歌词入场之后的样子 ──
  const sample = (() => {
    const times: number[] = []
    const pool = sungLines.map((l, i) => ({ t: l.t, next: sungLines[i + 1]?.t ?? Math.min(D, l.t + l.d) }))
    const want = Math.min(6, Math.max(2, pool.length))
    if (pool.length) {
      for (let k = 0; k < want; k += 1) {
        const p = pool[Math.min(pool.length - 1, Math.round((k * (pool.length - 1)) / Math.max(1, want - 1)))]
        times.push(Math.min(D - 0.05, p.t + Math.min(1.1, Math.max(0.35, (p.next - p.t) * 0.4))))
      }
    } else for (let k = 0; k < 5; k += 1) times.push(((k + 0.5) / 5) * D)
    return [...new Set(times.map((t) => r2(Math.max(0, t))))].sort((a, b) => a - b)
  })()
  const probe = await window.desktop.mgSceneFrames({ id: meta.id, times: sample, maxSide: 640, format: 'jpeg' })
  if (!probe.ok) return fail(`场景已保存（${meta.id}），但加载失败：${probe.message}`, { sceneId: meta.id })
  const extra = (probe.info.extra ?? null) as Raw | null
  const errors = (probe.errors ?? []).slice(0, 6).map((e) => `[${e.kind}] ${e.message}`)
  const images: AgentImagePart[] = probe.images.map((im) => ({ mime: im.mime === 'image/png' ? 'image/png' : 'image/jpeg', data: im.data }))

  // ── 逐行镜头清单（引擎实际排出来的）──
  type CutRow = {
    line: number
    text: string
    start: number
    end: number
    layout: string
    enter: string
    hold: string
    exit: string
    cam: string
    decor: string[]
    bg?: string
    trans?: string
    under?: string
    meta?: string
    fill?: string
    emph?: boolean
    hit?: boolean
    interlude?: boolean
    /** 'pos' = 整句按位置滑过去；true = 只把和上一镜重复的字滑过去 */
    morph?: 'pos' | boolean | null
  }
  const cuts = (Array.isArray(extra?.cuts) ? (extra?.cuts as CutRow[]) : []).filter((c) => !c.interlude)
  const byLine = new Map<number, CutRow[]>()
  for (const c of cuts) byLine.set(c.line, [...(byLine.get(c.line) ?? []), c])
  const table = lineIndex.slice(0, 60).map((row, k) => {
    const cs = byLine.get(row) ?? []
    const ln = sungLines[k]
    return {
      句: k + 1,
      时间: clock(S + ln.t),
      歌词: ln.text,
      镜头:
        cs
          .map(
            (c) =>
              `「${c.text}」${lyricPartName('layout', c.layout)}｜${lyricPartName('enter', c.enter)}→${lyricPartName('exit', c.exit)}` +
              `${c.cam && c.cam !== 'still' ? `｜${lyricPartName('cam', c.cam)}` : ''}` +
              `${c.under ? `｜垫 ${lyricPartName('under', c.under)}` : ''}${c.meta ? `｜标 ${lyricPartName('meta', c.meta)}` : ''}` +
              `${c.fill ? '｜跟唱填色' : ''}${c.trans ? `｜转场 ${lyricPartName('trans', c.trans)}` : ''}` +
              `${c.morph ? `｜字符衔接${c.morph === 'pos' ? '（整句滑位）' : '（共字滑位）'}` : ''}${c.hit ? '｜重拍' : ''}`
          )
          .join(' / ') || '（这句没排进去：时间太靠后或和上一句挤在一起）'
    }
  })
  const used = (group: LyricGroup, keysOf: (c: CutRow) => Array<string | undefined>): string[] => {
    const count = new Map<string, number>()
    for (const c of cuts) for (const k of keysOf(c)) if (k && k !== 'none') count.set(k, (count.get(k) ?? 0) + 1)
    return [...count.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([k, n]) => `${lyricPartName(group, k)}×${n}`)
  }
  const themeInfo = LYRIC_THEMES.find((t) => t.key === String(extra?.theme ?? themeKey))
  const fontsUsed = Array.isArray(extra?.fonts) ? (extra?.fonts as string[]) : []
  // 少装了哪些开源中文字体（装上之后圆体 / 手写 / 毛笔几档才是真的不一样）
  let fontTip: string | undefined
  try {
    const have = new Set((await window.desktop.installedFontFiles()).map((f) => f.family))
    const wish = [
      ['Noto Sans SC', '思源黑体'],
      ['Noto Serif SC', '思源宋体'],
      ['LXGW WenKai', '霞鹜文楷'],
      ['ZCOOL QingKe HuangYou', '站酷庆科黄油体'],
      ['ZCOOL KuaiLe', '站酷快乐体'],
      ['ZCOOL XiaoWei', '站酷小薇'],
      ['Ma Shan Zheng', '马善政毛笔楷书']
    ].filter(([family]) => !have.has(family) && (!fontsUsed.length || fontsUsed.includes(family)))
    if (wish.length) fontTip = `这套主题点名的字体还没装：${wish.map((w) => w[1]).join('、')}。现在用程序自带的思源黑体 / 思源宋体代替；装上之后（设置 → 字体）标题 / 圆体 / 手写 / 毛笔几档字型才拉得开，重新渲染就生效`
  } catch {
    /* 读不到字体清单就不提示 */
  }
  previewLog.log('agent', 'info', '歌词动效', { id: meta.id, 句: sungLines.length, 镜头: cuts.length, 段落: parts, 主题: themeKey, 秒: D, 对时: timeSource })

  let renderResult: Raw | undefined
  if (args.render === true) {
    const res = await deps.render({ sceneId: meta.id, wait: args.wait === true })
    try {
      renderResult = JSON.parse(res.content) as Raw
    } catch {
      renderResult = { message: res.content }
    }
  }

  return {
    content: JSON.stringify({
      ok: true,
      sceneId: meta.id,
      message:
        `歌词动效场景「${meta.name}」v${meta.version}：${sungLines.length} 句、${parts} 段、${cuts.length} 个镜头${interludes ? `、${interludes} 段间奏` : ''}，` +
        `${clock(S)} 起 ${r2(D)} 秒（${meta.width}×${meta.height}，${sceneFps}fps${transparent ? '，透明叠加层' : background === 'green' ? '，绿幕' : background === 'black' ? '，黑底' : ''}）。抽了 ${images.length} 张图`,
      对时: timeSource,
      歌曲: song ? { clipId: song.clip.id, 名字: song.asset.name, ...(audio ? { BPM: audio.bpm, 拍子: audio.beats.length } : {}) } : '没有歌（时间线上没找到音频片段）',
      主题: themeInfo ? `${themeInfo.name}（${themeInfo.key}）：${themeInfo.desc}` : lyricThemeName(themeKey),
      种子: seed,
      提前量: leadSec ? `字比歌声早 ${leadSec} 秒出现（leadSec 可调，0 = 同时）` : '字和歌声同时出现（leadSec:0）',
      常用部件: cuts.length
        ? {
          版式: used('layout', (c) => [c.layout]),
          入场: used('enter', (c) => [c.enter]),
          停留: used('hold', (c) => [c.hold]),
          退场: used('exit', (c) => [c.exit]),
          运镜: used('cam', (c) => [c.cam]),
          装饰: used('decor', (c) => c.decor ?? []),
          背景: used('bg', (c) => [c.bg]),
          垫底: used('under', (c) => [c.under]),
          标注: used('meta', (c) => [c.meta]),
          转场: used('trans', (c) => [c.trans]),
          跟唱填色: `${cuts.filter((c) => c.fill).length} 镜`,
          字符衔接: `${cuts.filter((c) => c.morph).length} 镜（和上一镜相同的字滑过去，旧字下沉融掉）`,
          碎片动画: `${cuts.filter((c) => c.enter === 'assemble' || c.enter === 'strokeIn' || c.exit === 'explode' || c.exit === 'strokeFall').length} 镜（字拆成偏旁飞散 / 集合）`
        }
        : undefined,
      字体: fontsUsed.length ? fontsUsed : undefined,
      字体提示: fontTip,
      逐句: table,
      ...(lineIndex.length > 60 ? { 逐句省略: `后面还有 ${lineIndex.length - 60} 句` } : {}),
      提醒: notes.length ? notes : undefined,
      脚本报错: errors.length ? errors : undefined,
      渲染: renderResult,
      下一步: renderResult
        ? '渲染在后台跑（wait_mg_renders 取结果）；要改就再调 make_lyric_motion（同一个 sceneId）然后 render_mg_scene({ sceneId, place:"replace" })'
        : `看图满意了 render_mg_scene({ sceneId:"${meta.id}" })：自动放回时间线 ${clock(S)}、无声（声音就是时间线上那首歌），长歌传 wait:false 后台渲染。` +
        '要换：同一个 sceneId 再调 make_lyric_motion —— 换一套随机排法 reroll:true；换主题 theme:"国潮红"（或直接说情绪「燃」「清冷」）；' +
        '某句换版式 lines:[{ line:3, layout:"满版词云", enter:"分解集合", exit:"爆散", trans:"圆形揭开", morph:false }]；镜头切碎一点 dense:true；点名背景 bg:"声波"；' +
        '字再早一点 leadSec:0.3（觉得抢在歌声前面就调小 / 设 0）；不要跟唱填色 fill:false；' +
        '叠在口播画面上用 background:"transparent"（再加 avoidCenter:true 给人物让出中间）'
    }),
    images,
    visionPrompt:
      '逐张看这几帧歌词动效：① 字有没有出框、被裁、叠在一起读不出来 ② 字和背景（背景层一直在动）对比够不够 ③ 主题和歌的情绪合不合 ' +
      '④ 几帧之间版式有没有变化（全是一个样子就 reroll 或 dense）⑤ 透明叠加层叠在下面画面上会不会看不清。' +
      '不满意就同一个 sceneId 再调 make_lyric_motion（reroll:true 换排法，或 theme / bg / lines 指定），满意了 render_mg_scene'
  }
}
