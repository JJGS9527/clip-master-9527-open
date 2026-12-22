/**
 * 角色主播的表演规划（水果 / 方块人共用）：按配音和文案，事先把每一帧要做的算好 —— 渲染时一帧一帧照着画，结果每次都一样。
 *
 * 1. 声音：配音文件解成 PCM，每帧一个响度（嘴张多大、头点不点）和「亮度」（高频多不多：i / s 咧嘴、o / u 收圆）；
 * 2. 嘴型：有逐字时间戳就一个字一张一合（和 3D合成「按口播对口型」同一套，见 characterLipsync.ts），没有就按响度开合；
 * 3. 句子：文案按标点断句，按字数对到逐字时间上（文案和读出来的对不上时按停顿断）；
 * 4. 表情 / 手势：每句按内容挑（打招呼挥手、提问托腮、举例摊手、「首先 / 第二」指一下、感叹举手、「但是 / 小心」流汗…），
 *    挥手、指向这种大动作隔开放，不会句句都比划；AI 也可以按秒点名（cues）。
 */
import { heuristicViseme, type Syllable } from './animLipsync'
import { mouthFromSyllables } from './characterLipsync'
import type { CharacterHostMood } from '../../../shared/characterHost'

export const HOST_EMOTIONS = ['neutral', 'happy', 'laugh', 'surprised', 'think', 'sad', 'shy', 'angry', 'proud', 'love', 'worry'] as const
export type HostEmotion = (typeof HOST_EMOTIONS)[number]
export const HOST_GESTURES = ['wave', 'point', 'present', 'think', 'cheer', 'clap', 'nod', 'shake', 'shrug', 'bow', 'heart'] as const
export type HostGesture = (typeof HOST_GESTURES)[number]

export type HostWord = { word: string; startMs: number; endMs: number }
export type HostSentence = { start: number; end: number; text: string }
/** 一段表情或手势：start..end 秒，weight 0..1（手势的动作幅度 / 表情的浓淡） */
export type HostCue = { start: number; end: number; emotion?: HostEmotion; gesture?: HostGesture; weight: number; side?: 'left' | 'right'; from: 'auto' | 'ai' }

export type HostVoice = {
  /** 每帧响度 0..1（按这段配音自己的音量归一） */
  level: Float32Array
  /** 每帧高频占比 0..1（0.3 左右是普通元音） */
  bright: Float32Array
  /** 每 10 毫秒一个 rms（对口型用） */
  env: Float32Array
  durationSec: number
}

export type HostPlan = {
  fps: number
  frames: number
  voice: HostVoice
  sentences: HostSentence[]
  cues: HostCue[]
  /** 每帧张嘴 0..100、嘴宽 30..200（%） */
  mouthOpen: Float32Array
  mouthWidth: Float32Array
  /** 对口型怎么来的 */
  mouthMode: 'transcript' | 'volume'
  /** 情绪基调：开心的底子有多浓（0..1） */
  baseHappy: number
}

// ── 声音 ──

/** 解码配音（单声道 PCM）。用 OfflineAudioContext：不出声、不占声卡 */
export async function decodeVoice(path: string): Promise<{ pcm: Float32Array; sampleRate: number; durationSec: number }> {
  const res = await fetch(window.desktop.toMediaUrl(path))
  if (!res.ok) throw new Error(`读不到配音文件（${res.status}）`)
  const bytes = await res.arrayBuffer()
  const ctx = new OfflineAudioContext(1, 1, 44100)
  const buf = await ctx.decodeAudioData(bytes.slice(0))
  const n = buf.length
  const pcm = new Float32Array(n)
  for (let c = 0; c < buf.numberOfChannels; c += 1) {
    const ch = buf.getChannelData(c)
    for (let i = 0; i < n; i += 1) pcm[i] += ch[i] / buf.numberOfChannels
  }
  return { pcm, sampleRate: buf.sampleRate, durationSec: buf.duration }
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))

export function analyzeVoice(pcm: Float32Array, sampleRate: number, fps: number, frames: number): HostVoice {
  const win = Math.max(1024, Math.round(sampleRate / fps))
  const db = new Float32Array(frames)
  const bright = new Float32Array(frames)
  for (let f = 0; f < frames; f += 1) {
    const center = Math.round(((f + 0.5) / fps) * sampleRate)
    const a = Math.max(1, center - (win >> 1))
    const b = Math.min(pcm.length, center + (win >> 1))
    let e = 0
    let d = 0
    for (let i = a; i < b; i += 1) {
      const x = pcm[i]
      const dx = x - pcm[i - 1]
      e += x * x
      d += dx * dx
    }
    const count = Math.max(1, b - a)
    const rms = Math.sqrt(e / count)
    db[f] = 20 * Math.log10(rms + 1e-9)
    // 一阶差分的能量 / 原信号能量 ≈ (2πf/sr)²：开方换回「等效频率」，元音一千赫左右、s 五千赫上下
    const feq = e > 1e-9 ? (Math.sqrt(d / e) * sampleRate) / (2 * Math.PI) : 1500
    bright[f] = clamp(0.1 + ((feq - 500) / 4500) * 0.8, 0, 1)
  }
  // 按这段配音自己的响度归一：说话的帧取 90 分位当「正常大声」，往下 30 dB 算闭嘴
  const voiced = Array.from(db)
    .filter((v) => v > -55)
    .sort((x, y) => x - y)
  const ref = voiced.length ? (voiced[Math.floor(voiced.length * 0.9)] ?? -20) : -20
  const level = new Float32Array(frames)
  for (let f = 0; f < frames; f += 1) level[f] = clamp((db[f] - (ref - 30)) / 30, 0, 1)
  const envN = Math.max(1, Math.ceil((frames / fps) * 100))
  const env = new Float32Array(envN)
  const step = sampleRate / 100
  for (let k = 0; k < envN; k += 1) {
    const a = Math.floor(k * step)
    const b = Math.min(pcm.length, Math.floor((k + 1) * step))
    let e = 0
    for (let i = a; i < b; i += 1) e += pcm[i] * pcm[i]
    env[k] = b > a ? Math.sqrt(e / (b - a)) : 0
  }
  return { level, bright, env, durationSec: frames / fps }
}

// ── 字 / 句 ──

/** 一个词拆成音节：汉字一字一个；拉丁字母按元音组数；数字一位一个；标点不算（和手绘动画对口型一样） */
function unitsOf(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/[\u3400-\u9fff\uf900-\ufaff]|[A-Za-z]+|\d/g)) {
    const t = m[0]
    if (/^[A-Za-z]+$/.test(t)) {
      const n = Math.max(1, (t.toLowerCase().match(/[aeiouy]+/g) ?? []).length)
      for (let i = 0; i < n; i += 1) out.push(t)
    } else out.push(t)
  }
  return out
}

/** 逐字时间（秒）：一个词的时间平均分给它的字 */
export function syllablesOf(words: HostWord[]): Syllable[] {
  const out: Syllable[] = []
  for (const w of words) {
    const s = w.startMs / 1000
    const e = Math.max(w.endMs / 1000, s + 0.05)
    const units = unitsOf(w.word)
    const step = (e - s) / Math.max(1, units.length)
    units.forEach((u, i) => out.push({ text: u, start: s + i * step, end: s + (i + 1) * step }))
  }
  return out.sort((a, b) => a.start - b.start)
}

const SENTENCE_END = /[。！？!?；;…\n]+/

/** 断句：文案按标点断、按字数对到逐字时间上；对不上（读的和写的差太多）就按停顿断 */
export function sentencesOf(words: HostWord[], script: string): HostSentence[] {
  const syl = syllablesOf(words)
  if (!syl.length) return []
  const parts = script
    .split(SENTENCE_END)
    .map((s) => s.trim())
    .filter(Boolean)
  const counts = parts.map((p) => unitsOf(p).length)
  const total = counts.reduce((a, b) => a + b, 0)
  if (parts.length && total > 0 && Math.abs(total - syl.length) <= Math.max(3, syl.length * 0.08)) {
    const out: HostSentence[] = []
    let at = 0
    parts.forEach((text, i) => {
      const n = counts[i] ?? 0
      if (!n) return
      const a = Math.round((at / total) * syl.length)
      const b = Math.max(a + 1, Math.round(((at + n) / total) * syl.length))
      at += n
      const first = syl[Math.min(a, syl.length - 1)] as Syllable
      const last = syl[Math.min(b, syl.length) - 1] as Syllable
      out.push({ start: first.start, end: Math.max(first.start + 0.2, last.end), text })
    })
    return out
  }
  // 按停顿断（0.45 秒以上算一句结束）
  const out: HostSentence[] = []
  let cur: { start: number; end: number; text: string } | null = null
  for (const w of words) {
    const s = w.startMs / 1000
    const e = w.endMs / 1000
    if (cur && s - cur.end >= 0.45) {
      out.push(cur)
      cur = null
    }
    if (!cur) cur = { start: s, end: e, text: '' }
    cur.end = Math.max(cur.end, e)
    cur.text += w.word
    if (SENTENCE_END.test(w.word)) {
      out.push(cur)
      cur = null
    }
  }
  if (cur) out.push(cur)
  return out
}

// ── 表情 / 手势 ──

type Rule = { re: RegExp; emotion?: HostEmotion; gesture?: HostGesture; strong?: boolean }

/** 先写的先认。strong = 「少量手势」档也做 */
const RULES: Rule[] = [
  { re: /^(大家好|哈喽|嗨|你好|hello|hi\b)|欢迎(来到|收看|回来|大家)/i, emotion: 'happy', gesture: 'wave', strong: true },
  { re: /(下期|下次见|再见|拜拜|我们下|关注|点赞|三连|感谢观看|谢谢观看|就到这)/, emotion: 'happy', gesture: 'wave', strong: true },
  { re: /(谢谢|感谢)/, emotion: 'happy', gesture: 'bow' },
  { re: /(喜欢|爱上|心动|最爱|太可爱)/, emotion: 'love', gesture: 'heart' },
  { re: /(竟然|居然|没想到|震惊|天哪|天呐|真的假的|不可思议|吓一跳)/, emotion: 'surprised', gesture: 'shrug', strong: true },
  { re: /[？?]|(为什么|怎么|是不是|难道|如何|吗$|呢$|多少|哪)/, emotion: 'think', gesture: 'think', strong: true },
  { re: /[！!]|(太.{0,4}了|超级|厉害|神奇|惊人|绝了|搞定|成功|完美|爽)/, emotion: 'laugh', gesture: 'cheer', strong: true },
  { re: /(首先|第一|第二|第三|其次|接下来|最后|另外|一是|二是|三是|一方面)/, gesture: 'point' },
  { re: /(但是|可是|可惜|问题是|麻烦|坑|千万|小心|注意|别再|不要|错了|难)/, emotion: 'worry', gesture: 'shake' },
  { re: /\d+(\.\d+)?\s*(%|％|倍|万|亿|千|百|秒|分钟|小时|天|年|元|块)/, gesture: 'present' },
  { re: /(比如|例如|就是说|也就是|简单来说|换句话说|原理|因为|所以|关键|重点|记住|你看|看这)/, gesture: 'present' },
  { re: /(对吧|没错|是的|对不对|确实|当然)/, gesture: 'nod' },
  { re: /(哈哈|笑死|好玩|有趣)/, emotion: 'laugh' },
  { re: /(其实|秘密|偷偷|告诉你)/, emotion: 'proud' }
]

/** 手势做多久（秒） */
const GESTURE_SEC: Record<HostGesture, number> = { wave: 2.2, point: 1.8, present: 1.9, think: 2.6, cheer: 1.8, clap: 1.8, nod: 1.0, shake: 1.2, shrug: 1.5, bow: 1.8, heart: 2.2 }
/** 「手上的」手势（点头 / 摇头只动头，不占手） */
const HAND = new Set<HostGesture>(['wave', 'point', 'present', 'think', 'cheer', 'clap', 'shrug', 'bow', 'heart'])

export type CueOptions = {
  mood: CharacterHostMood
  /** auto = 按内容配手势；few = 只做打招呼 / 提问 / 感叹这些；none = 不比划（还会点头） */
  gestures: 'auto' | 'few' | 'none'
  /** AI 点名的：第几秒做什么（秒，配音开头算 0） */
  explicit: Array<{ sec: number; emotion?: HostEmotion; gesture?: HostGesture; holdSec?: number }>
}

export function planCues(sentences: HostSentence[], durationSec: number, opts: CueOptions): HostCue[] {
  const strength = opts.mood === 'excited' ? 1.15 : opts.mood === 'cheerful' ? 1 : opts.mood === 'calm' ? 0.75 : 0.55
  const minGap = opts.gestures === 'few' ? 4 : opts.mood === 'excited' ? 1 : 1.6
  const cues: HostCue[] = []
  let handFree = -Infinity
  let side: 'left' | 'right' = 'right'
  let plain = 0
  sentences.forEach((s, i) => {
    const text = s.text
    const last = i === sentences.length - 1
    const hits = RULES.filter((r) => r.re.test(text))
    // 第一句不是打招呼、最后一句不是告别：不硬塞挥手
    const emotion = hits.find((r) => r.emotion)?.emotion
    if (emotion) cues.push({ start: Math.max(0, s.start - 0.15), end: Math.min(durationSec, s.end + 0.3), emotion, weight: strength, from: 'auto' })
    else if (opts.mood !== 'serious' && i % 2 === 0) cues.push({ start: Math.max(0, s.start - 0.15), end: Math.min(durationSec, s.end + 0.2), emotion: 'happy', weight: 0.6 * strength, from: 'auto' })
    if (opts.gestures === 'none') {
      // 不比划：句首轻轻点一下头
      if (s.end - s.start > 1.2) cues.push({ start: s.start + 0.05, end: s.start + 1.05, gesture: 'nod', weight: 0.6 * strength, from: 'auto' })
      return
    }
    let rule = hits.find((r) => r.gesture && (opts.gestures === 'auto' || r.strong))
    if (!rule && opts.gestures === 'auto' && s.end - s.start > 1.8) {
      // 没认出内容的长句：隔两句摊一下手讲（像真人边说边比划）
      plain += 1
      if (plain % 2 === 1) rule = { re: /./, gesture: 'present' }
    }
    const g = rule?.gesture
    if (!g) return
    if (g === 'wave' && i > 0 && !last && !/^(大家好|哈喽|嗨|你好)/.test(text)) return
    const dur = Math.min(GESTURE_SEC[g], Math.max(1.1, (s.end - s.start) * 0.9 + 0.3))
    const start = g === 'wave' ? Math.max(0, s.start - 0.1) : s.start + 0.12
    if (HAND.has(g)) {
      if (start < handFree) return
      handFree = start + dur + minGap
    }
    if (g === 'point' || g === 'present') side = side === 'right' ? 'left' : 'right'
    cues.push({ start, end: Math.min(durationSec, start + dur), gesture: g, weight: strength, side, from: 'auto' })
  })
  // AI 点名的：同一段时间里自动配的手势让开
  for (const c of opts.explicit) {
    const start = clamp(c.sec, 0, durationSec)
    if (c.gesture) {
      const dur = c.holdSec ?? GESTURE_SEC[c.gesture]
      const end = Math.min(durationSec, start + dur)
      for (let k = cues.length - 1; k >= 0; k -= 1) {
        const o = cues[k] as HostCue
        if (o.gesture && o.from === 'auto' && o.start < end + 0.4 && o.end > start - 0.4) cues.splice(k, 1)
      }
      cues.push({ start, end, gesture: c.gesture, weight: 1, from: 'ai' })
    }
    if (c.emotion) cues.push({ start: Math.max(0, start - 0.1), end: Math.min(durationSec, start + (c.holdSec ?? 2.5)), emotion: c.emotion, weight: 1.1, from: 'ai' })
  }
  return cues.sort((a, b) => a.start - b.start)
}

/** 淡入 a 秒、淡出 b 秒（t 秒在 [start, end] 里的分量 0..1） */
export function cueEnvelope(c: HostCue, t: number, a = 0.3, b = 0.4): number {
  if (t <= c.start || t >= c.end) return 0
  const s = (x: number): number => {
    const k = clamp(x, 0, 1)
    return k * k * (3 - 2 * k)
  }
  return Math.min(s((t - c.start) / a), s((c.end - t) / b))
}

// ── 嘴型 ──

function sampleKeys(keys: Array<{ frame: number; value: number }>, f: number, fallback: number): number {
  if (!keys.length) return fallback
  const first = keys[0] as { frame: number; value: number }
  if (f <= first.frame) return first.value
  let lo = 0
  let hi = keys.length - 1
  if (f >= (keys[hi] as { frame: number }).frame) return (keys[hi] as { value: number }).value
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if ((keys[mid] as { frame: number }).frame <= f) lo = mid
    else hi = mid
  }
  const a = keys[lo] as { frame: number; value: number }
  const b = keys[hi] as { frame: number; value: number }
  const k = (f - a.frame) / Math.max(1, b.frame - a.frame)
  const s = k * k * (3 - 2 * k)
  return a.value + (b.value - a.value) * s
}

export function planHost(input: { words: HostWord[]; script: string; voice: HostVoice; fps: number; frames: number; cue: CueOptions }): HostPlan {
  const { words, voice, fps, frames } = input
  const syl = syllablesOf(words)
  const mouthOpen = new Float32Array(frames)
  const mouthWidth = new Float32Array(frames).fill(100)
  let mode: HostPlan['mouthMode'] = 'volume'
  if (syl.length) {
    mode = 'transcript'
    const keys = mouthFromSyllables(syl, voice.env, 0, (sec) => Math.round(sec * fps), heuristicViseme)
    for (let f = 0; f < frames; f += 1) {
      mouthOpen[f] = sampleKeys(keys.open, f, 0)
      mouthWidth[f] = sampleKeys(keys.width, f, 100)
    }
  } else {
    for (let f = 0; f < frames; f += 1) mouthOpen[f] = 80 * Math.pow(voice.level[f] ?? 0, 0.8)
  }
  const sentences = sentencesOf(words, input.script)
  const cues = planCues(sentences, voice.durationSec, input.cue)
  const baseHappy = input.cue.mood === 'excited' ? 0.5 : input.cue.mood === 'cheerful' ? 0.32 : input.cue.mood === 'calm' ? 0.15 : 0
  return { fps, frames, voice, sentences, cues, mouthOpen, mouthWidth, mouthMode: mode, baseHappy }
}

/** 平滑噪声（几个正弦叠起来，-1..1） */
export function wobble(t: number, seed: number): number {
  return Math.sin(t * 0.61 + seed) * 0.5 + Math.sin(t * 1.37 + seed * 2.1) * 0.3 + Math.sin(t * 2.71 + seed * 3.7) * 0.2
}

/** 表演概要（返回给 AI 看） */
export function planSummary(plan: HostPlan): Record<string, unknown> {
  const count = (pick: (c: HostCue) => string | undefined): Record<string, number> => {
    const m: Record<string, number> = {}
    for (const c of plan.cues) {
      const k = pick(c)
      if (k) m[k] = (m[k] ?? 0) + 1
    }
    return m
  }
  return {
    句数: plan.sentences.length,
    对口型: plan.mouthMode === 'transcript' ? '按逐字时间一个字一张一合' : '按音量开合（没有逐字时间）',
    手势: count((c) => c.gesture),
    表情: count((c) => c.emotion),
    逐句: plan.sentences.slice(0, 12).map((s) => {
      const g = plan.cues.find((c) => c.gesture && c.start >= s.start - 0.2 && c.start < s.end)
      const e = plan.cues.find((c) => c.emotion && c.start >= s.start - 0.3 && c.start < s.end)
      return `${s.start.toFixed(1)}s ${s.text.slice(0, 14)}${g ? ` · ${g.gesture}` : ''}${e ? ` · ${e.emotion}` : ''}`
    })
  }
}
