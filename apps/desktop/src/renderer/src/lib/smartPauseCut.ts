import type { Asset, Clip } from '@kb/project-schema'
import type { AgentChatMessage } from '../../../shared/agentChat'
import type { ApiSettings } from '../../../shared/apiSettings'
import { useEditor } from '../store'
import { useSettings } from '../store/settingsStore'
import { transcribeOne } from './asrQueue'
import { pickCapability, preferredFor } from './capabilityPick'
import {
  DEFAULT_CUT_DOCTRINE,
  breathKindFromDuration,
  breathKindFromPunctuation,
  hasAudibleContent,
  isNaturalPause,
  isPerformancePause,
  PACE_NATURAL_MAX,
  scanSilenceSpans,
  noiseFloorDb,
  silenceGates,
  type BreathKind,
  type CutDoctrine,
  type Pace,
  type SilenceSpan
} from './cutDoctrine'
import { isSynthesizedAsset, synthesizedSkipMessage } from './machineCut'
import { pickModel } from './modelPick'
import { detectRetakes, type RetakeCandidate, type RetakeToken } from './retakeDetect'
import { keepRangesFromRemoves } from './talkingCuts'
import { planPauseWindow, fitSpokenCut, assessSpeech, changePauseLength } from './pauseWindows'
import type { PauseWave } from '../../../shared/pauseAudio'
import { desktopCall, uiAction, uiFail, uiWarn } from './uiLog'

/**
 * AI 剪气口：和「机剪气口」（纯波形、不用 AI）并列的第二条路，每一步都能选。
 *
 * 做法综合了几个开源项目：
 * - 找停顿：波形 + 噪底自适应门限（auto-editor / 我们的机剪同一套）；背景音乐、环境声重的素材
 *   可以先分离人声再看波形（JumpCutter2 的做法）。
 * - 判断：每个停顿连同前后的原话交给大模型，判剪紧 / 留长一点 / 不动（强调、笑点、转折前的停顿要留）；
 *   不用 AI 时按标点和时长的本地规则判。
 * - 处理：剪到只留几帧（按逗号 / 句末 / 段落分级），或者像 Descript 的「缩短词间停顿」那样统一压到一个时长。
 * - 附带：逐字时间戳里的语气词（嗯、呃）和说错重来的那一遍（find_retakes 同一套规则）。
 *
 * 先出清单不改时间线，用户 / AI 勾选后再一次剪掉（一步撤销）。
 */

export type SmartPauseOptions = {
  /** 找停顿：原声波形 / 先分离人声再看波形（带背景音乐、噪音时用，要装分离模型） */
  detect: 'waveform' | 'vocals'
  /** 判断：AI 大模型（对话用的那个）/ 本地规则（标点 + 时长） */
  judge: 'ai' | 'rules'
  /** 处理：剪到只留几帧 / 统一压到 compressSec 秒 */
  mode: 'trim' | 'compress'
  /** 统一压到多少秒（mode = compress） */
  compressSec: number
  /** 多长的静默才算停顿（秒） */
  minPauseSec: number
  /** 句末停顿剪完留几帧（mode = trim；逗号约七成、段落约一倍半、句中卡顿约四成） */
  residualFrames: number
  /** 节奏挡位：多长的停顿算拖长（紧凑 / 自然 / 舒缓），不超过的都是正常换气、不剪 */
  pace: Pace
  /** 去掉语气词（嗯、呃、额…） */
  fillers: boolean
  /** 去掉说错重来的那一遍（只默认勾低风险的） */
  retakes: boolean
  /** 没转写时先转写（判断、语气词、重来都靠逐字时间） */
  autoTranscribe: boolean
  guardMs: number
  trimEdges: boolean
  keepExpression: boolean
}

export const DEFAULT_SMART_PAUSE_OPTIONS: SmartPauseOptions = {
  detect: 'waveform',
  judge: 'ai',
  mode: 'trim',
  compressSec: 0.35,
  minPauseSec: 0.4,
  residualFrames: DEFAULT_CUT_DOCTRINE.residualFrames.sentence,
  pace: 'natural',
  fillers: true,
  retakes: true,
  autoTranscribe: true,
  guardMs: 65,
  trimEdges: true,
  keepExpression: true
}

// v2（2026-12-07）：判定改成「只剪拖长的停顿」，留白默认从 4 帧改到 10 帧；旧键里存的 4 帧不再沿用
const OPTS_KEY = 'kb.smartPause.options.v2'

export function loadSmartPauseOptions(): SmartPauseOptions {
  const base = { ...DEFAULT_SMART_PAUSE_OPTIONS, minPauseSec: useSettings.getState().ai.silenceSec || DEFAULT_SMART_PAUSE_OPTIONS.minPauseSec }
  try {
    const raw = localStorage.getItem(OPTS_KEY)
    return raw ? normalizeSmartPauseOptions({ ...base, ...(JSON.parse(raw) as Partial<SmartPauseOptions>) }) : base
  } catch {
    return base
  }
}

export function saveSmartPauseOptions(options: SmartPauseOptions): void {
  try {
    localStorage.setItem(OPTS_KEY, JSON.stringify(options))
  } catch {
    // 存不了就只在这次生效
  }
}

const clamp = (v: unknown, lo: number, hi: number, dflt: number): number => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt
}

/** 收敛外部（AI 工具 / localStorage）传来的选项：认不出的值回到默认 */
export function normalizeSmartPauseOptions(raw: Partial<Record<keyof SmartPauseOptions, unknown>>): SmartPauseOptions {
  const d = DEFAULT_SMART_PAUSE_OPTIONS
  return {
    detect: raw.detect === 'vocals' ? 'vocals' : 'waveform',
    judge: raw.judge === 'rules' ? 'rules' : 'ai',
    mode: raw.mode === 'compress' ? 'compress' : 'trim',
    compressSec: clamp(raw.compressSec, 0.1, 1.5, d.compressSec),
    minPauseSec: clamp(raw.minPauseSec, 0.15, 3, d.minPauseSec),
    residualFrames: Math.round(clamp(raw.residualFrames, 1, 20, d.residualFrames)),
    pace: raw.pace === 'tight' || raw.pace === 'relaxed' ? raw.pace : 'natural',
    fillers: typeof raw.fillers === 'boolean' ? raw.fillers : d.fillers,
    retakes: typeof raw.retakes === 'boolean' ? raw.retakes : d.retakes,
    autoTranscribe: typeof raw.autoTranscribe === 'boolean' ? raw.autoTranscribe : d.autoTranscribe,
    guardMs: Math.round(clamp(raw.guardMs, 20, 250, d.guardMs)),
    trimEdges: typeof raw.trimEdges === 'boolean' ? raw.trimEdges : d.trimEdges,
    keepExpression: typeof raw.keepExpression === 'boolean' ? raw.keepExpression : d.keepExpression
  }
}

/** 清单里的一项。时间都是**素材时间**毫秒（和 removeTalkingRanges 同一个时间域） */
export type SmartPauseItem = {
  id: number
  kind: 'pause' | 'filler' | 'retake'
  /** pause：剪紧 / 留长一点 / 不动；filler、retake：cut */
  action: 'cut' | 'loose' | 'keep'
  /** 勾上 = 应用时剪掉 */
  checked: boolean
  /** 这一项要剪掉的范围（action = keep 时是「如果要剪」的范围） */
  startMs: number
  endMs: number
  /** 停顿本身的起止（pause 才有），给界面显示原长 */
  spanMs?: { from: number; to: number }
  before: string
  after: string
  /** 删掉的原话（filler / retake） */
  text?: string
  reason: string
  /** 判断来源 */
  by: 'ai' | 'rules'
  risk?: 'low' | 'high'
  safeStartFrame?: number
  safeEndFrame?: number
  edge?: 'start' | 'end'
  originalFrames?: number
  keepFrames?: number
  waveform?: number[]
}

export type PauseTarget = { timelineId: string; clipId: string; epoch: number; signature: string; transcript: string }

export type SmartPauseAnalysis = {
  target?: PauseTarget
  analysisId?: string
  ok: boolean
  message: string
  clipId: string
  items: SmartPauseItem[]
  /** 实际用了什么（AI 失败退回规则时会写清楚） */
  used: { detect: SmartPauseOptions['detect']; judge: 'ai' | 'rules'; model?: string; transcript: boolean }
  /** 在正常换气范围内、没进清单的停顿个数 */
  natural?: number
  notes: string[]
}

export type SmartPauseProgress = (text: string) => void

// ── 文本 ─────────────────────────────────────────────────────────────────

type Word = { text: string; startMs: number; endMs: number }

const LATIN_END = /[A-Za-z0-9]$/
function joinWords(words: Word[]): string {
  let out = ''
  for (const w of words) out += out && LATIN_END.test(out) && /^[A-Za-z0-9]/.test(w.text) ? ` ${w.text}` : w.text
  return out
}

/** 停顿前面最近的一段话（够 maxChars 个字就停） */
function textBefore(words: Word[], ms: number, maxChars = 22): { text: string; last?: Word } {
  const picked: Word[] = []
  let chars = 0
  for (let i = words.length - 1; i >= 0; i -= 1) {
    const w = words[i]
    // 词的 endMs 常常已经探进停顿里，容 120ms（同 cutDoctrine.classifierFromWords）
    if (w.endMs > ms + 120) continue
    picked.unshift(w)
    chars += w.text.length
    if (chars >= maxChars) break
  }
  return { text: joinWords(picked), last: picked[picked.length - 1] }
}

function textAfter(words: Word[], ms: number, maxChars = 22): string {
  const picked: Word[] = []
  let chars = 0
  for (const w of words) {
    if (w.startMs < ms - 120) continue
    picked.push(w)
    chars += w.text.length
    if (chars >= maxChars) break
  }
  return joinWords(picked)
}

// ── 波形（原声或分离出的人声）────────────────────────────────────────────

/** 同一份素材分离过一次就记下人声文件，再分析不用重跑（只在本次运行内） */
const vocalCache = new Map<string, string>()

async function vocalsPathFor(asset: Asset, progress: SmartPauseProgress): Promise<{ ok: true; path: string } | { ok: false; message: string }> {
  const cached = vocalCache.get(asset.path)
  if (cached) return { ok: true, path: cached }
  const picked = await pickCapability('separate')
  if (!picked.ok) {
    return { ok: false, message: `「先分离人声」要本地人声分离模型（htdemucs）：去「API 配置 → audio.cpp」下载后再试，或改用「原声波形」。${picked.message ? `（${picked.message}）` : ''}` }
  }
  progress('正在分离人声（长素材要一会儿）…')
  const result = await window.desktop.audioRun({ task: 'sep', audioPath: asset.path, modelId: picked.modelId })
  const paths = (result.outputs?.length ? result.outputs : result.path ? [result.path] : []).filter(Boolean)
  if (!result.ok || !paths.length) return { ok: false, message: `人声分离失败：${result.message || '没有产出文件'}` }
  const vocal = paths.find((p) => /vocal|voice|人声/i.test(p.split(/[\\/]/).pop() ?? '')) ?? paths[0]
  if (vocalCache.size >= 12) vocalCache.delete(vocalCache.keys().next().value!)
  vocalCache.set(asset.path, vocal)
  uiAction('smartPause', '已分离人声用来找停顿', { asset: asset.name, vocal })
  return { ok: true, path: vocal }
}

export function pauseTarget(clipId: string, timelineId?: string): PauseTarget | undefined {
  const { project, projectEpoch } = useEditor.getState()
  const timeline = project.timelines.find(t=>t.id===(timelineId??project.activeTimelineId))
  const clip = timeline?.clips.find(c=>c.id===clipId)
  const asset = clip && project.assets.find(a=>a.id===clip.assetId)
  if (!timeline || !clip || !asset) return
  const signature = JSON.stringify([project.fps, asset.id, asset.path, asset.durationFrames, clip.trackId,
    clip.startFrame, clip.inFrame, clip.outFrame, clip.hasAudio, clip.audio?.speed, clip.retimeSource])
  const t = asset.transcript
  return { timelineId:timeline.id, clipId, epoch:projectEpoch, signature,
    // Text or time corrections need not change the word count or creation time.
    transcript: t ? JSON.stringify([t.provider,t.modelId,t.createdAt,
      t.words.map(w=>[w.word,w.startMs,w.endMs])]) : '' }
}

export function samePauseTarget(target: PauseTarget, allowTranscription = false): boolean {
  const current = pauseTarget(target.clipId, target.timelineId)
  return !!current && current.epoch === target.epoch && current.signature === target.signature &&
    (allowTranscription || current.transcript === target.transcript)
}

async function readWaveform(path: string, from:number, to:number):Promise<PauseWave | string> {
  try {
    const data = await desktopCall('smartPause', 'pauseWave', () => window.desktop.pauseWave(path, from, to))
    if (!data.peaks.length) return '没有可用的声音'
    return data
  } catch (error) {
    return '读取原声失败，' + uiFail('smartPause','读取原声失败',error,{path,from,to})
  }
}

function waveBars(detail:PauseWave, startMs: number, endMs: number):number[] {
  const left = startMs/1000-.36, right = endMs/1000+.36
  const bars:number[]=[]
  for (let b=0;b<96;b++) {
    const from = Math.floor((left+(right-left)*b/96-detail.startSec)/detail.bucketSec)
    const to = Math.ceil((left+(right-left)*(b+1)/96-detail.startSec)/detail.bucketSec)
    let peak=0
    for(let i=Math.max(0,from);i<Math.min(to,detail.peaks.length);i++) peak=Math.max(peak,detail.peaks[i])
    bars.push(Math.round(Math.sqrt(peak)*100))
  }
  return bars
}

export function adjustPause(item:SmartPauseItem, frames:number, fps:number):SmartPauseItem {
  if (item.kind!=='pause' || !item.originalFrames) return item
  const next = changePauseLength(item, frames, fps)
  return { ...next, checked:next.endMs-next.startMs>=40, action:next.endMs-next.startMs>=40?'cut':'keep' }
}

const JUDGE_PROMPT = [
  '你是口播短视频的剪辑师，现在逐个判断口播里的停顿（气口）怎么处理。剪气口是为了让说话流畅（不卡顿、不拖沓），不是为了把视频剪短。',
  '给你的都是已经比正常换气长的停顿（句中超过约 0.35 秒、逗号处超过约 0.45 秒、句与句之间超过约 0.7 秒）；正常换气已经提前排除，不用管。',
  '每个停顿给了：编号、停顿多少秒、停顿前说的话、停顿后说的话、标点提示。',
  '三种处理（剪完都会留下一口自然的气，不会剪到零）：',
  '- cut：剪到自然换气的长度。说到一半卡住、想词、拖长的空白，这些让人听着不流畅。',
  '- loose：剪短但留长一点。换话题 / 段落切换、反问之后、重要结论或数字说出来之前的蓄力、笑点 / 包袱之前的那一拍。',
  '- keep：完全不动。故意的停顿：欲言又止（省略号、破折号）、留给观众反应的笑点之后、情绪很重的地方。',
  '停在句子中间的长停顿多半是卡顿，选 cut；停在句号、问号后面的，看前后是不是换了话题，换了选 loose。',
  '只输出一个 JSON 对象，不要解释、不要代码块：{"items":[{"id":编号,"action":"cut|loose|keep","reason":"十个字以内的中文理由"}]}，每个编号都要有。'
].join('\n')

type Candidate = { id: number; span: SilenceSpan; kind: BreathKind; before: string; after: string; performance: boolean }

const KIND_HINT: Record<BreathKind, string> = {
  withinPhrase: '句中',
  comma: '逗号',
  sentence: '句末',
  paragraph: '段落',
  edge: '片段头尾'
}

type Verdict = { action: 'cut' | 'loose' | 'keep'; reason: string }

function parseVerdicts(content: string): Map<number, Verdict> {
  const out = new Map<number, Verdict>()
  const body = content.replace(/^```(?:json)?/i, '').replace(/```\s*$/, '').trim()
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start < 0 || end <= start) return out
  try {
    const parsed = JSON.parse(body.slice(start, end + 1)) as { items?: Array<{ id?: unknown; action?: unknown; reason?: unknown }> }
    for (const item of parsed.items ?? []) {
      const id = Number(item.id)
      const action = item.action === 'keep' || item.action === 'loose' ? item.action : item.action === 'cut' ? 'cut' : null
      if (!Number.isFinite(id) || !action) continue
      out.set(id, { action, reason: typeof item.reason === 'string' ? item.reason.slice(0, 40) : '' })
    }
  } catch {
    // 解析不了：调用方按规则兜底
  }
  return out
}

/** 分批问模型（一批 60 个），返回每个编号的判断；拿不到的编号由调用方按规则兜底 */
async function judgeWithAi(
  candidates: Candidate[],
  progress: SmartPauseProgress,
  signal?: AbortSignal
): Promise<{ ok: true; verdicts: Map<number, Verdict>; model: string } | { ok: false; message: string }> {
  let settings: ApiSettings | null = null
  try {
    settings = await window.desktop.getApiSettings()
  } catch (error) {
    uiFail('smartPause', '读不到 API 配置', error)
  }
  const pick = pickModel(settings, { prefer: preferredFor('chat') })
  if (!pick) return { ok: false, message: '没有可用的对话模型（去「API 配置」开一家并填好密钥），已改用本地规则判断' }
  const verdicts = new Map<number, Verdict>()
  const BATCH = 60
  for (let i = 0; i < candidates.length; i += BATCH) {
    if (signal?.aborted) return { ok: false, message: '已停止分析' }
    const batch = candidates.slice(i, i + BATCH)
    progress(`AI 判断停顿 ${Math.min(candidates.length, i + BATCH)}/${candidates.length}…`)
    const lines = batch.map((c) => ({
      id: c.id,
      秒: Number((c.span.toSec - c.span.fromSec).toFixed(2)),
      前: c.before || '（片头）',
      后: c.after || '（片尾）',
      提示: c.performance ? `${KIND_HINT[c.kind]}，上句以省略号 / 破折号结尾` : KIND_HINT[c.kind]
    }))
    const messages: AgentChatMessage[] = [
      { role: 'system', content: JUDGE_PROMPT },
      { role: 'user', content: JSON.stringify(lines) }
    ]
    const reply = await window.desktop.agentChat({ providerId: pick.providerId, modelId: pick.modelId, messages, jsonOutput: true, thinking: false })
    if (!reply.ok) {
      if (!verdicts.size) return { ok: false, message: `AI 判断失败（${reply.message}），已改用本地规则判断` }
      uiWarn('smartPause', 'AI 判断中途失败，剩下的按规则判', { 已判: verdicts.size, message: reply.message })
      break
    }
    const got = parseVerdicts(reply.content ?? '')
    if (!got.size) uiWarn('smartPause', 'AI 回复解析不出判断', { 回复前200字: (reply.content ?? '').slice(0, 200) })
    for (const [id, v] of got) if (batch.some(c => c.id === id)) verdicts.set(id, v)
  }
  if (!verdicts.size) return { ok: false, message: '模型没有返回有效判断，已按本地规则复核' }
  return { ok: true, verdicts, model: `${pick.providerId}/${pick.modelId}` }
}

// ── 分析 ─────────────────────────────────────────────────────────────────

const RETAKE_ZH: Record<RetakeCandidate['kind'], string> = {
  retake: '整句重录',
  'inline-repeat': '句内重复',
  fork: '分叉重说',
  stutter: '卡壳',
  'stutter-en': '英文卡壳',
  'filler-run': '连串语气词',
  filler: '迟疑音'
}

function doctrineOf(options: SmartPauseOptions): CutDoctrine {
  const r = options.residualFrames
  return {
    ...DEFAULT_CUT_DOCTRINE,
    minSilenceSec: options.minPauseSec,
    naturalMaxSec: PACE_NATURAL_MAX[options.pace] ?? DEFAULT_CUT_DOCTRINE.naturalMaxSec,
    residualFrames: { ...DEFAULT_CUT_DOCTRINE.residualFrames, withinPhrase: Math.max(2, Math.round(r * 0.4)), comma: Math.max(2, Math.round(r * 0.7)), sentence: r, paragraph: Math.round(r * 1.4) }
  }
}

/**
 * 分析一个片段：找停顿 → 判断 → 算出每处要剪的范围，外加语气词 / 说错重来。**不改时间线。**
 */
export async function analyzeSmartPauses(
  clipId: string,
  rawOptions: SmartPauseOptions,
  progress: SmartPauseProgress = () => undefined,
  timelineId?: string,
  signal?: AbortSignal
): Promise<SmartPauseAnalysis> {
  const options = normalizeSmartPauseOptions(rawOptions)
  const notes: string[] = []
  const fail = (message: string): SmartPauseAnalysis => ({ ok: false, message, clipId, items: [], used: { detect: options.detect, judge: options.judge, transcript: false }, notes })
  const state = useEditor.getState()
  const fps = Math.max(1, state.project.fps)
  const target = pauseTarget(clipId, timelineId)
  if (!target) return fail('在指定时间线中找不到这个片段或素材')
  const timeline = state.project.timelines.find(t => t.id === target.timelineId)!
  const clip: Clip = timeline.clips.find(c => c.id === clipId)!
  const stale = () => signal?.aborted ? '已停止分析' : !samePauseTarget(target) ? '工程、转写或片段范围已改变，请重新分析' : ''
  if (timeline.tracks.find(t=>t.id===clip.trackId)?.locked) return fail('此轨道已锁定，请先解锁')
  if (clip.retimeSource || (clip.audio?.speed ?? 1) !== 1) return fail('这段已变速，须先在原速片段上剪气口，以免按错误的时间切掉人声')
  let asset = state.project.assets.find((a) => a.id === clip.assetId)
  if (!asset) return fail('找不到这段的素材')
  if (!asset.hasAudio || !clip.hasAudio) return fail('这段没有声音，剪不了气口')
  if (isSynthesizedAsset(asset)) return fail(synthesizedSkipMessage(asset))

  // 1. 逐字时间：AI 判断要上下文，语气词 / 重来要逐字
  if (!asset.transcript?.words.length && options.autoTranscribe) {
    progress('先转写（拿逐字时间）…')
    const msg = await transcribeOne(asset)
    if (signal?.aborted || !samePauseTarget(target,true)) return fail(stale() || '片段已改变')
    target.transcript = pauseTarget(clipId,target.timelineId)!.transcript
    asset = useEditor.getState().project.assets.find((a) => a.id === clip.assetId) ?? asset
    if (!asset.transcript?.words.length) notes.push(`转写没成功（${msg}），只按波形和停顿长度判断，语气词和说错重来这次查不了`)
  }
  const words: Word[] = (asset.transcript?.words ?? [])
    .map((w) => ({ text: w.word, startMs: w.startMs, endMs: w.endMs }))
    .filter((w) => Number.isFinite(w.startMs) && Number.isFinite(w.endMs))
    .sort((a, b) => a.startMs - b.startMs)
  const hasWords = words.length > 0
  if (stale()) return fail(stale())

  // 2. 波形（原声或人声）
  let wavePath = asset.path
  let detect = options.detect
  if (options.detect === 'vocals') {
    const vocals = await vocalsPathFor(asset, progress)
    if (vocals.ok) wavePath = vocals.path
    else {
      notes.push(`${vocals.message}（这次改用原声波形）`)
      detect = 'waveform'
    }
  }
  progress('读波形、找停顿…')
  if (stale()) return fail(stale())
  const inSec = clip.inFrame / fps
  const outSec = clip.outFrame / fps
  const frameSec = 1 / fps
  const doctrine = doctrineOf(options)
  let detail = await readWaveform(wavePath,inSec,outSec)
  if (typeof detail === 'string' && detect==='vocals') {
    notes.push('分离音轨不可用，改读原声')
    vocalCache.delete(asset.path)
    detect='waveform'
    detail=await readWaveform(asset.path,inSec,outSec)
  }
  if (typeof detail === 'string') return fail(detail)
  if (stale()) return fail(stale())
  const {rms,peaks,bucketSec,durationSec}=detail
  if (rms.length<4 || !peaks.some(p=>p>.0001)) return fail('这段是静音或太短，没有可分析的人声')
  const measured=noiseFloorDb(rms)
  // Ignore quantization residue in digital silence. The speech peak ceiling
  // also prevents a quiet recording from being classified as entirely silent.
  const floorDb = Math.max(-68,measured)
  const gates=silenceGates(floorDb,doctrine)
  const top=rms.reduce((a,b)=>Math.max(a,b),0)
  if (top < gates.enterAmp*4) {
    gates.enterAmp=top*.12
    gates.exitAmp=top*.08
  }
  const candidates: Candidate[] = []
  let natural = 0
  const punctuated = words.some((w) => breathKindFromPunctuation(w.text) !== undefined)
  const protectedSpans = new Set<number>()
  for (const raw of scanSilenceSpans(rms,bucketSec,gates)) {
    const span = { fromSec: inSec+raw.fromSec, toSec: Math.min(outSec,inSec+durationSec,inSec+raw.toSec) }
    const lenSec = span.toSec-span.fromSec
    if (lenSec+1e-8<options.minPauseSec) continue
    const head = span.fromSec-inSec<frameSec
    const tail = outSec-span.toSec<frameSec
    if (head && tail) return fail('片段内没有明确的人声，已保留整段')
    if (!options.trimEdges && (head || tail)) continue
    if (head) span.fromSec=inSec
    if (tail) span.toSec=outSec
    const prev = textBefore(words, span.fromSec * 1000)
    const after = textAfter(words, span.toSec * 1000)
    const kind: BreathKind = head || tail ? 'edge' :
      (breathKindFromPunctuation(prev.last?.text) ?? (punctuated && prev.last ? 'withinPhrase' : breathKindFromDuration(lenSec,doctrine)))
    if (options.mode!=='compress' && isNaturalPause(lenSec,kind,doctrine)) { natural++; continue }
    const id=candidates.length+1
    const pad = Math.max(.055,options.guardMs/1000)
    const inner = { fromSec:raw.fromSec+pad, toSec:raw.toSec-pad }
    if (inner.toSec>inner.fromSec && hasAudibleContent(peaks,bucketSec,inner,floorDb)) protectedSpans.add(id)
    candidates.push({id,span,kind,before:prev.text,after,performance:isPerformancePause(span,prev.last?.text)})
  }
  let judge: 'ai' | 'rules' = options.judge
  let model: string | undefined
  let verdicts = new Map<number, Verdict>()
  const askable = candidates.filter((c) => c.kind !== 'edge')
  if (judge === 'ai' && askable.length) {
    if (!hasWords) {
      notes.push('没有转写，AI 看不到停顿前后的话，这次按本地规则判断')
      judge = 'rules'
    } else {
      const res = await judgeWithAi(askable, progress, signal)
      if (stale()) return fail(stale())
      if (res.ok) {
        verdicts = res.verdicts
        model = res.model
        const missing = askable.length - askable.filter((c) => verdicts.has(c.id)).length
        if (missing) notes.push(`AI 漏判了 ${missing} 处，这几处按本地规则判断`)
      } else {
        notes.push(res.message)
        judge = 'rules'
      }
    }
  }

  if (!verdicts.size) judge = 'rules'
  const items: SmartPauseItem[] = []
  for (const c of candidates) {
    const sec = (c.span.toSec - c.span.fromSec).toFixed(2)
    const v = verdicts.get(c.id)
    let action: SmartPauseItem['action']
    let reason: string
    let by: 'ai' | 'rules' = 'rules'
    if (c.kind === 'edge') {
      action = 'cut'
      reason = '片段头尾的空白'
    } else if (v) {
      action = v.action
      reason = v.reason || (action === 'cut' ? '剪紧' : action === 'loose' ? '留长一点' : '保留')
      by = 'ai'
    } else if (c.performance && options.keepExpression) {
      action = 'keep'
      reason = '上句以省略号 / 破折号结尾，是表演停顿'
    } else {
      action = 'cut'
      reason = `${KIND_HINT[c.kind]}停顿`
    }
    const edge = c.kind==='edge' ? (c.span.fromSec===inSec?'start':'end') : undefined
    const base = c.kind!=='edge' && options.mode==='compress'
      ? Math.round(fps*options.compressSec) : doctrine.residualFrames[c.kind]
    const targetFrames = base + (action==='loose' ? Math.max(3,Math.round(fps*.24)) : 0)
    const minCut = Math.max(2,Math.round(fps*(options.pace==='tight'?.09:.15)))
    const range = planPauseWindow(c.span,fps,options.guardMs,targetFrames,minCut,edge)
    if (!range) { natural++; continue }
    const caution = protectedSpans.has(c.id) ? '停顿内有明显声音，请试听' :
      assessSpeech(words,range,options.guardMs)
    if (caution || (c.performance && options.keepExpression)) {
      action = 'keep'
      reason = caution || '保留强调或转折前的停顿'
      by = 'rules'
    }
    items.push({
      id: 0, kind: 'pause', action, checked: action!=='keep',
      ...range, spanMs:{from:Math.round(c.span.fromSec*1000),to:Math.round(c.span.toSec*1000)},
      before:c.before, after:c.after, reason:reason+'（原 '+sec+' 秒）', by,
      risk: caution?'high':'low'
    })
  }
  const protectedCount=items.filter(i=>i.risk==='high').length
  if (protectedCount) notes.push(protectedCount+' 处有声音或与逐字时间冲突，默认保留')
  if (hasWords && (options.fillers || options.retakes)) {
    const tokens: RetakeToken[] = []
    let prevEnd = -1
    for (const w of words) {
      const srcFrame = Math.round((w.startMs / 1000) * fps)
      if (srcFrame < clip.inFrame || srcFrame >= clip.outFrame) {
        prevEnd = w.endMs
        continue
      }
      tokens.push({ text: w.text, startMs: w.startMs, endMs: w.endMs, clipId: clip.id, tlStart: clip.startFrame + (srcFrame - clip.inFrame), gapMs: prevEnd < 0 ? 0 : Math.max(0, w.startMs - prevEnd) })
      prevEnd = w.endMs
    }
    for (const r of detectRetakes(tokens, { fps, fillers: options.fillers })) {
      const isFiller = r.kind === 'filler' || r.kind === 'filler-run'
      if (isFiller ? !options.fillers : !options.retakes) continue
      const first = tokens[r.from]
      const last = tokens[r.to]
      if (!first || !last) continue
      const fitted = fitSpokenCut(tokens, r.from, r.to, fps, clip.inFrame, clip.outFrame)
      if (!fitted) continue
      items.push({
        id: 0,
        kind: isFiller ? 'filler' : 'retake',
        action: 'cut',
        checked: r.risk === 'low' && !fitted.risk,
        startMs: fitted.startMs,
        endMs: fitted.endMs,
        before: joinWords(tokens.slice(Math.max(0, r.from - 8), r.from)),
        after: joinWords(tokens.slice(r.keepFrom, r.keepFrom + 10)),
        text: joinWords(tokens.slice(r.from, r.to + 1)),
        reason: `${RETAKE_ZH[r.kind]}：${r.why}`,
        by: 'rules',
        risk: fitted.risk ?? r.risk
      })
    }
  }

  items.sort((a, b) => a.startMs - b.startMs)
  items.forEach((item, index) => {
    item.id = index + 1
    item.waveform = waveBars(detail as PauseWave, item.spanMs?.from ?? item.startMs, item.spanMs?.to ?? item.endMs)
  })
  const pauses = items.filter((i) => i.kind === 'pause')
  uiAction('smartPause', 'AI 剪气口分析完成', {
    clipId,
    找停顿: detect,
    判断: judge,
    model,
    处理: options.mode,
    停顿: pauses.length,
    剪紧: pauses.filter((i) => i.action === 'cut').length,
    留长: pauses.filter((i) => i.action === 'loose').length,
    不动: pauses.filter((i) => i.action === 'keep').length,
    语气词: items.filter((i) => i.kind === 'filler').length,
    重来: items.filter((i) => i.kind === 'retake').length
  })
  return {
    ok: true,
    message: items.length
      ? `找到 ${items.length} 处要处理，默认勾了 ${items.filter((i) => i.checked).length} 处：${summarize(items.filter((i) => i.checked), clipId, target.timelineId)}；另有 ${natural} 处停顿是正常换气，不动`
      : `这段说话已经流畅：${natural} 处停顿都在正常换气范围内，没有拖长的空白、语气词和说错重来，不需要剪气口`,
    clipId, target, analysisId: crypto.randomUUID(),
    items,
    used: { detect, judge, model, transcript: hasWords },
    natural,
    notes
  }
}

/**
 * 勾上这些项**实际**能省多少秒：和应用时一样走 keepRangesFromRemoves（帧内缩取整、太短的保留段放弃那一刀），
 * 清单上显示的数字和剪完的结果才对得上。
 */
export type PauseEdit = { startMs: number; endMs: number; reason?: string }
export function pauseEdits(items: SmartPauseItem[], clipId: string, timelineId?: string) {
  const {project}=useEditor.getState()
  const fps=project.fps
  const clip=project.timelines.find(t=>t.id===(timelineId??project.activeTimelineId))?.clips.find(c=>c.id===clipId)
  const ranges:PauseEdit[]=[]
  if (!clip) return { ranges, savedSec:0 }
  const requests=items.filter(i=>i.checked && i.endMs>i.startMs).map(i=>({startMs:i.startMs,endMs:i.endMs}))
  if (!requests.length) return { ranges,savedSec:0 }
  const keeps=keepRangesFromRemoves(clip.inFrame,clip.outFrame,requests,fps,{bridgeMs:0})
  let cursor=clip.inFrame
  for (const keep of keeps) {
    if(keep.inFrame>cursor) ranges.push({startMs:cursor*1000/fps,endMs:keep.inFrame*1000/fps})
    cursor=Math.max(cursor,keep.outFrame)
  }
  if(cursor<clip.outFrame)ranges.push({startMs:cursor*1000/fps,endMs:clip.outFrame*1000/fps})
  const savedSec=ranges.reduce((sum,x)=>sum+x.endMs-x.startMs,0)/1000
  return { ranges,savedSec }
}

export function savedSecOf(items:SmartPauseItem[],clipId:string,timelineId?:string):number {
  return pauseEdits(items,clipId,timelineId).savedSec
}

export function summarize(items: SmartPauseItem[], clipId: string, timelineId?: string): string {
  const pauses=items.filter(i=>i.kind==='pause').length
  const fillers=items.filter(i=>i.kind==='filler').length
  const retakes=items.filter(i=>i.kind==='retake').length
  const parts = [pauses&&pauses+' 处停顿',fillers&&fillers+' 个语气词',retakes&&retakes+' 处重说'].filter(Boolean)
  const {ranges,savedSec}=pauseEdits(items,clipId,timelineId)
  return ranges.length ? parts.join('、')+'，预计缩短 '+savedSec.toFixed(2)+' 秒' : '没有可自动剪切的区间'
}

export async function applySmartPauses(clipId:string,items:SmartPauseItem[],target?:PauseTarget):Promise<{
  ok:boolean; message:string; removedSec:number; cuts?:number; keptClips?:number
}> {
  const failed=(message:string)=>({ok:false,message,removedSec:0})
  if(!target || target.clipId!==clipId || !samePauseTarget(target)) return failed('片段、工程或转写已改变，请重新分析')
  const {ranges,savedSec}=pauseEdits(items,clipId,target.timelineId)
  if(!items.some(i=>i.checked))return {ok:true,message:'没有勾选要剪的区间',removedSec:0,cuts:0}
  if(!ranges.length)return failed('所选切点会留下过短片段，已保留原声')
  const result=await useEditor.getState().removeTalkingRanges(clipId,ranges,{
    timelineId:target.timelineId,strictSync:true,ripple:'timeline',label:'AI 剪气口（'+ranges.length+' 处）'
  })
  if(!result.ok)return failed(result.message)
  uiAction('smartPause','AI 剪气口已应用',{clipId,timelineId:target.timelineId,段数:ranges.length,剪掉秒:savedSec})
  const locked=result.lockedOut?'，另有 '+result.lockedOut+' 个锁定片段未移动':''
  return {ok:true,removedSec:savedSec,cuts:ranges.length,keptClips:result.keptClips,
    message:'已剪 '+ranges.length+' 处，缩短 '+savedSec.toFixed(2)+' 秒，保留 '+result.keptClips+' 段'+locked+'。可一步撤销'}
}
