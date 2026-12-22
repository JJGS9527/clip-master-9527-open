/**
 * 歌词动效（文字 MV / 歌词快闪 / 口播大字，引擎是自研的 resources/mg/kit/lyric.js）的纯逻辑：
 * 歌词清洗与转义、段落切分、贴进来的歌词按转写逐字对时、歌曲的拍子 / 响度分析、给引擎的歌词源。
 * 不碰 store / IPC，Node 里能直接单测（tmp-audit/lyric-motion-check.cjs）。
 *
 * 段落切分的信号与参数、拍子 / 响度分析的算法参考了两个 MIT 项目的做法
 * （jizura-sync，Copyright (c) 2026 Saqoosha；JIZURA 字面，Copyright (c) 2026 hakoniwa），
 * 动画模板和排版是我们自己写的，见 resources/mg/kit/lyric.js。
 */

/** 一句带时间的歌词（秒，场景内时间） */
export type TimedLyric = { start: number; end?: number; text: string }

/** 歌词源里的标记字符（/ 手动分镜、*强调*、| 注释、行首 # 注释、行首 [ 时间标签）：从字幕 / 转写来的字要转义成全角，原样显示 */
export function escapeLyricMarkup(text: string): string {
  return String(text ?? '')
    .replace(/^#/, '＃')
    .replace(/^\[/, '［')
    .replace(/\|/g, '｜')
    .replace(/\*/g, '＊')
    .replace(/\//g, '／')
}

/**
 * 一句字幕 / 转写整理成能上屏的歌词：去掉句末的逗号句号（歌词动效里一个孤零零的「，」很难看），
 * 句中的逗号顿号换成空格（引擎按空格断语块），多余空白收成一个。问号叹号留着（「来得及吗？」）。
 */
export function cleanLyricText(text: string): string {
  return String(text ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[，,、；;。．：:]+(?=\S)/g, ' ')
    .replace(/[，,、；;。．：:…~～\s]+$/g, '')
    .replace(/^[，,、；;。．：:…\s]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const LRC_TAG = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g

export type LyricRow = { text: string; times: number[]; blank: boolean }

/**
 * 把用户 / 模型给的歌词按行拆开，读出每行的 LRC 时间标签（[mm:ss.xx]，可以有多个），空行保留（段落分隔）。
 * 行首 # 是注释（整行丢掉）；LRC 的元信息行（[ti:…][ar:…]）丢掉；
 * sung / timed 只按真正要上屏的歌词算 —— [间奏 8] 这种标记行没有时间标签，不该把整首歌判成「没有时间」。
 */
export function parseLyricRows(raw: string): { rows: LyricRow[]; timed: boolean; sung: number } {
  const rows: LyricRow[] = []
  let sung = 0
  let tagged = 0
  for (const line of String(raw ?? '').replace(/\r/g, '').split('\n')) {
    const s = line.trim()
    if (!s) {
      rows.push({ text: '', times: [], blank: true })
      continue
    }
    if (s.startsWith('#')) continue
    if (/^\[(ti|ar|al|by|offset|length):/i.test(s)) continue
    const times: number[] = []
    let rest = s
    let m: RegExpExecArray | null
    const lead = /^\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/
    while ((m = lead.exec(rest))) {
      times.push(Number(m[1]) * 60 + Number.parseFloat(m[2].replace(':', '.')))
      rest = rest.slice(m[0].length)
    }
    rest = rest.replace(LRC_TAG, '').trim()
    if (!rest) continue
    rows.push({ text: rest, times, blank: false })
    if (isInterludeRow(rest)) continue
    sung += 1
    if (times.length) tagged += 1
  }
  return { rows, timed: sung > 0 && tagged === sung, sung }
}

/** 一行是不是间奏标记（[间奏] / [间奏 8] / [interlude] / [間奏]…） */
export const isInterludeRow = (text: string): boolean => /^\[\s*(間奏|间奏|interlude|instrumental|inst|간주)(?:\s*[:：]?\s*\d+(?:\.\d+)?\s*(?:s|sec|秒|초)?)?\s*\]$/i.test(text.trim())

// ── 段落（统一感按段落挑一套版式 / 动作；一首歌不分段，整首就是一个样子）──────────────

const MAX_PART_LINES = 8
const MIN_PART_LINES = 3
const MIN_REPEAT_RUN = 2
const INTERLUDE = 4
const BLANK = 3
const PAUSE = 2
const REPEAT = 2
const LENGTH = 1

/**
 * breaks[i] = 第 i 句开始一个新段落。信号从强到弱：间奏 / 源里的空行、远长于这首歌平常行距的停顿、
 * 重复出现的一串句子（副歌）的前后；然后把不足 3 句的段落并进邻居（先拆弱的分界），超过 8 句的从最长的停顿处拆开。
 * 规则和参数照搬 jizura-sync（作者在 LRCLIB 的四首歌上调过）。
 */
export function partBreaks(sung: Array<{ t: number; text: string; blank?: boolean; interlude?: boolean }>): boolean[] {
  const n = sung.length
  const br = new Array<number>(n).fill(0)
  const set = (i: number, s: number): void => {
    if (i > 0 && i < n) br[i] = Math.max(br[i], s)
  }
  const iv = sung
    .slice(1)
    .map((r, i) => r.t - sung[i].t)
    .sort((a, b) => a - b)
  const gap = iv.length ? Math.max(4, 1.8 * iv[iv.length >> 1]) : Number.POSITIVE_INFINITY
  sung.forEach((s, i) => {
    if (s.interlude) set(i, INTERLUDE)
    if (s.blank) set(i, BLANK)
    if (i > 0 && s.t - sung[i - 1].t >= gap) set(i, PAUSE)
  })
  const norm = (t: string): string => t.replace(/[\s、。，．,.!！?？…・「」『』（）()"'“”‘’~〜ー―-]/g, '').toLowerCase()
  const first = new Map<string, number>()
  const rep = sung.map((s, i) => {
    const k = norm(s.text)
    if (k.length < 2) return -1
    const at = first.get(k)
    if (at !== undefined) return at
    first.set(k, i)
    return -1
  })
  for (let a = 0; a < n;) {
    if (rep[a] < 0) {
      a += 1
      continue
    }
    let b = a
    while (b + 1 < n && rep[b + 1] === rep[b] + 1) b += 1
    if (b - a + 1 >= MIN_REPEAT_RUN) {
      const len = b - a + 1
      for (const i of [a, b + 1, rep[a], rep[a] + len]) set(i, REPEAT)
    }
    a = b + 1
  }
  for (; ;) {
    const starts = [0, ...br.flatMap((s, i) => (s ? [i] : []))]
    let fixed = false
    for (let p = 0; p < starts.length && !fixed; p += 1) {
      const a = starts[p]
      const b = p + 1 < starts.length ? starts[p + 1] : n
      if (b - a >= MIN_PART_LINES) continue
      const before = a > 0 && br[a] < INTERLUDE ? br[a] : Number.POSITIVE_INFINITY
      const after = b < n && br[b] < INTERLUDE ? br[b] : Number.POSITIVE_INFINITY
      if (before === Number.POSITIVE_INFINITY && after === Number.POSITIVE_INFINITY) continue
      br[before <= after ? a : b] = 0
      fixed = true
    }
    if (!fixed) break
  }
  const split = (a: number, b: number): void => {
    if (b - a + 1 <= MAX_PART_LINES) return
    let k = -1
    let best = -1
    for (let j = a + MIN_PART_LINES; j <= b - MIN_PART_LINES + 1; j += 1) {
      const d = sung[j].t - sung[j - 1].t
      if (d > best) {
        best = d
        k = j
      }
    }
    if (k < 0) return
    br[k] = LENGTH
    split(a, k - 1)
    split(k, b)
  }
  let start = 0
  for (let i = 1; i <= n; i += 1) {
    if (i === n || br[i]) {
      split(start, i - 1)
      start = i
    }
  }
  return br.map(Boolean)
}

export type LyricSource = {
  /** 第 i 句是不是一个新段落的开头（统一感按段落挑一套模板） */
  partBreaks: boolean[]
  /** 要插的间奏（只有背景和装饰在动） */
  interludes: Array<{ t: number; d: number }>
  parts: number
}

/** 一行里的标记：*强调*、行尾 !、`歌词|注释` */
export function parseLineMarks(raw: string): { text: string; emph: boolean; hit: boolean; note?: string } {
  let s = String(raw ?? '').trim()
  let note: string | undefined
  const bar = s.indexOf('|')
  if (bar >= 0) {
    note = s.slice(bar + 1).trim() || undefined
    s = s.slice(0, bar).trim()
  }
  let hit = false
  if (/[!！]$/.test(s) && [...s].length > 1) {
    hit = true
    s = s.replace(/[!！]+$/, '').trim()
  }
  let emph = false
  s = s.replace(/\*([^*]+)\*/g, (_, w) => {
    emph = true
    return String(w)
  })
  return { text: s, emph, hit, ...(note ? { note } : {}) }
}

/**
 * 带时间的歌词 → 引擎的歌词源。
 * - 段落：没给 blank 时按 partBreaks 自动切（唱完到下一句开口空了 interludeSec 秒以上算一个段落信号）；
 * - 间奏：没歌词的空档（前奏、句间、尾奏）只要超过 fillerSec 就插一行 [间奏]，这一段只有背景、细线和装饰在动 ——
 *   不插的话那几秒画面上一个字都没有，渲染出来就是一张死图。有标题卡时标题占前面几秒，间奏从标题之后算。
 */
export function buildLyricSource(
  lines: Array<TimedLyric & { blank?: boolean }>,
  opts: { duration: number; interludeSec?: number; fillerSec?: number; title?: boolean } = { duration: 0 }
): LyricSource {
  const gapMin = opts.interludeSec ?? 6
  const fill = opts.fillerSec ?? 2.2
  const sorted = lines.filter((l) => l.text.trim()).sort((a, b) => a.start - b.start)
  const marks = sorted.map((l, i) => {
    const prev = sorted[i - 1]
    const silence = prev ? l.start - (prev.end ?? prev.start + 4) : 0
    return { t: l.start, text: l.text, blank: Boolean(l.blank), interlude: Boolean(prev && silence >= gapMin) }
  })
  const breaks = partBreaks(marks)
  const interludes: Array<{ t: number; d: number }> = []
  const first = sorted[0]
  // 前奏（有标题卡时标题占前面几秒）
  if (first) {
    const introAt = opts.title ? 4.3 : 0.25
    if (first.start - 0.15 - introAt >= fill) interludes.push({ t: introAt, d: first.start - 0.15 - introAt })
  }
  // 句间的空档
  sorted.forEach((l, i) => {
    const prev = sorted[i - 1]
    if (!prev) return
    const from = (prev.end ?? prev.start + 4) + 0.25
    if (l.start - 0.15 - from >= fill) interludes.push({ t: from, d: l.start - 0.15 - from })
  })
  // 尾奏
  const last = sorted[sorted.length - 1]
  if (last) {
    const from = (last.end ?? last.start + 4) + 0.4
    if (opts.duration - from >= fill) interludes.push({ t: from, d: opts.duration - from })
  }
  return { partBreaks: breaks.map((b, i) => (i === 0 ? false : b)), interludes, parts: 1 + breaks.filter((b, i) => b && i > 0).length }
}

// ── 贴进来的歌词按转写对时（逐字编辑距离对齐）────────────────────────────

const keepChar = (c: string): boolean => /[\p{L}\p{N}]/u.test(c)
const foldChar = (c: string): string => c.toLowerCase()

/**
 * 用户给的正确歌词（没有时间）× 转写（有时间、可能有错字）→ 每句的起止秒。
 * 两边都只留字母 / 数字 / 汉字（标点、空格不算），逐字做编辑距离对齐：对上的字拿转写里那个字的时间
 * （一个词 / 一条字幕里的字按时长平均分），一句的起点 = 这句第一个对上的字，终点 = 最后一个对上的字。
 * 一个字都没对上的句子按前后句插值；起点保证不倒退。返回每句对上的字占比（低于 0.3 的多半对错了地方）。
 */
export function alignLyricsToTimed(lines: string[], units: Array<{ text: string; start: number; end: number }>): Array<{ start: number; end: number; matched: number }> {
  const src: string[] = []
  const srcT: number[] = []
  const srcE: number[] = []
  for (const u of units) {
    const chars = [...String(u.text ?? '')].filter(keepChar).map(foldChar)
    if (!chars.length) continue
    const span = Math.max(0.05, u.end - u.start)
    chars.forEach((c, k) => {
      src.push(c)
      srcT.push(u.start + (span * k) / chars.length)
      srcE.push(u.start + (span * (k + 1)) / chars.length)
    })
  }
  const tgt: string[] = []
  const tgtLine: number[] = []
  lines.forEach((line, li) => {
    for (const c of [...String(line ?? '')].filter(keepChar).map(foldChar)) {
      tgt.push(c)
      tgtLine.push(li)
    }
  })
  const n = tgt.length
  const m = src.length
  const result = lines.map(() => ({ start: Number.NaN, end: Number.NaN, matched: 0 }))
  if (!n || !m || n * m > 12_000_000) return fillGaps(result, units)
  // dp 按行滚动算代价，方向另存（0 对角 1 上 2 左），回溯拿对齐
  const dir = new Uint8Array((n + 1) * (m + 1))
  let prev = new Int32Array(m + 1)
  let cur = new Int32Array(m + 1)
  // 转写的开头 / 结尾多出来的部分（前奏里的杂音、别的段落）不算错：两头免费跳过
  for (let j = 0; j <= m; j += 1) {
    prev[j] = 0
    dir[j] = 2
  }
  for (let i = 1; i <= n; i += 1) {
    cur[0] = i
    dir[i * (m + 1)] = 1
    const ti = tgt[i - 1]
    for (let j = 1; j <= m; j += 1) {
      const diag = prev[j - 1] + (ti === src[j - 1] ? 0 : 1)
      const up = prev[j] + 1
      const left = cur[j - 1] + 1
      let best = diag
      let d = 0
      if (up < best) {
        best = up
        d = 1
      }
      if (left < best) {
        best = left
        d = 2
      }
      cur[j] = best
      dir[i * (m + 1) + j] = d
    }
    const t = prev
    prev = cur
    cur = t
  }
  // 结尾免费：从最后一行代价最小的那一列开始回溯
  let j = 0
  let bestEnd = Number.POSITIVE_INFINITY
  for (let k = 0; k <= m; k += 1) {
    if (prev[k] < bestEnd) {
      bestEnd = prev[k]
      j = k
    }
  }
  let i = n
  const hit = new Array<number>(n).fill(-1)
  const exact = new Array<boolean>(n).fill(false)
  while (i > 0 && j >= 0) {
    const d = dir[i * (m + 1) + j]
    if (j === 0 || d === 1) {
      i -= 1
    } else if (d === 0) {
      hit[i - 1] = j - 1
      exact[i - 1] = tgt[i - 1] === src[j - 1]
      i -= 1
      j -= 1
    } else {
      j -= 1
    }
  }
  const count = lines.map(() => 0)
  const good = lines.map(() => 0)
  for (let k = 0; k < n; k += 1) {
    const li = tgtLine[k]
    count[li] += 1
    if (hit[k] < 0) continue
    // 替换（错字）也给时间，但起止优先用对上的字
    const r = result[li]
    const s = srcT[hit[k]]
    const e = srcE[hit[k]]
    if (exact[k]) good[li] += 1
    if (exact[k] || Number.isNaN(r.start)) {
      if (Number.isNaN(r.start) || s < r.start) r.start = s
    }
    if (Number.isNaN(r.end) || e > r.end) r.end = e
  }
  result.forEach((r, li) => {
    r.matched = count[li] ? Math.round((good[li] / count[li]) * 100) / 100 : 0
    if (r.matched < 0.15) {
      r.start = Number.NaN
      r.end = Number.NaN
    }
  })
  return fillGaps(result, units)
}

/** 没对上的句子：在前后对上的句子之间按字数均分；起点不倒退 */
function fillGaps(result: Array<{ start: number; end: number; matched: number }>, units: Array<{ start: number; end: number }>): Array<{ start: number; end: number; matched: number }> {
  const t0 = units.length ? Math.min(...units.map((u) => u.start)) : 0
  const t1 = units.length ? Math.max(...units.map((u) => u.end)) : t0 + result.length * 3
  const n = result.length
  for (let i = 0; i < n;) {
    if (!Number.isNaN(result[i].start)) {
      i += 1
      continue
    }
    let k = i
    while (k < n && Number.isNaN(result[k].start)) k += 1
    const from = i > 0 ? result[i - 1].end : t0
    const to = k < n ? result[k].start : t1
    const step = Math.max(0.4, (to - from) / (k - i + 1))
    for (let q = i; q < k; q += 1) {
      result[q].start = from + step * (q - i + 0.5)
      result[q].end = result[q].start + step * 0.9
    }
    i = k
  }
  for (let q = 1; q < n; q += 1) {
    if (result[q].start < result[q - 1].start + 0.3) result[q].start = result[q - 1].start + 0.3
    if (result[q].end < result[q].start + 0.3) result[q].end = result[q].start + 0.3
  }
  return result
}

// ── 歌曲分析：拍子网格 + 响度（JIZURA 10_audio.js 的算法，改成吃 PCM）─────────────

export type SongAnalysis = { duration: number; bpm: number; beats: number[]; energy: Float32Array; energyRate: number }

/** 单声道 PCM → BPM（70–180，偏向 125）、相位对齐的拍子网格、50 Hz 的归一化响度 */
export function analyzeSongSamples(mono: Float32Array, sampleRate: number): SongAnalysis {
  const rate = 50
  const hop = Math.max(1, Math.round(sampleRate / rate))
  const n = Math.floor(mono.length / hop)
  const duration = mono.length / sampleRate
  const energy = new Float32Array(n)
  const flux = new Float32Array(n)
  let prevHP = 0
  let prevX = 0
  for (let f = 0; f < n; f += 1) {
    let e = 0
    let eh = 0
    for (let i = f * hop, end = Math.min(mono.length, (f + 1) * hop); i < end; i += 1) {
      const x = mono[i]
      e += x * x
      const hp = 0.92 * (prevHP + x - prevX)
      prevHP = hp
      prevX = x
      eh += hp * hp
    }
    energy[f] = Math.sqrt(e / hop)
    flux[f] = Math.sqrt(eh / hop)
  }
  const onset = new Float32Array(n)
  for (let f = 1; f < n; f += 1) {
    const c = Math.log(1e-4 + flux[f])
    let m = 0
    let k = 0
    for (let j = Math.max(0, f - 4); j < f; j += 1) {
      m += Math.log(1e-4 + flux[j])
      k += 1
    }
    onset[f] = Math.max(0, c - m / Math.max(1, k))
  }
  const minLag = Math.round((rate * 60) / 180)
  const maxLag = Math.round((rate * 60) / 70)
  let best = 0
  let bestLag = Math.round(rate * 0.5)
  const scores: number[] = []
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let s = 0
    for (let f = lag; f < n; f += 1) s += onset[f] * onset[f - lag]
    const bpm = (60 * rate) / lag
    s *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 125) / 0.7, 2))
    scores[lag] = s
    if (s > best) {
      best = s
      bestLag = lag
    }
  }
  let lagF = bestLag
  const a = scores[bestLag - 1]
  const c = scores[bestLag + 1]
  if (a !== undefined && c !== undefined) {
    const b = scores[bestLag]
    const d = a - 2 * b + c
    if (d !== 0) lagF = bestLag + (0.5 * (a - c)) / d
  }
  const period = lagF / rate
  let bestPh = 0
  let bestPS = -1
  for (let ph = 0; ph < lagF; ph += 0.5) {
    let s = 0
    for (let t = ph; t < n; t += lagF) s += onset[Math.round(t)] || 0
    if (s > bestPS) {
      bestPS = s
      bestPh = ph
    }
  }
  const beats: number[] = []
  if (period > 0.2) for (let t = bestPh / rate; t < duration; t += period) beats.push(Math.round(t * 1e4) / 1e4)
  const sorted = Array.from(energy).sort((x, y) => x - y)
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || 1
  const energyN = new Float32Array(n)
  for (let f = 0; f < n; f += 1) energyN[f] = Math.min(1, energy[f] / p95)
  return { duration, bpm: Math.round((60 / period) * 10) / 10, beats, energy: energyN, energyRate: rate }
}

/**
 * 歌曲分析截成场景里的那一段：from = 场景第 0 秒对应歌曲文件里的第几秒，speed = 片段变速。
 * 拍子换成场景时间；响度按 50 Hz 截出来、保留两位小数（存进场景参数）。
 */
export function sliceAnalysis(an: SongAnalysis, from: number, duration: number, speed = 1): { duration: number; bpm: number; beats: number[]; energy: number[]; energyRate: number } {
  const sp = speed > 0 ? speed : 1
  const beats = an.beats.filter((b) => b >= from && b <= from + duration * sp).map((b) => Math.round(((b - from) / sp) * 1000) / 1000)
  const rate = an.energyRate
  const energy: number[] = []
  const frames = Math.ceil(duration * rate)
  for (let f = 0; f < frames; f += 1) {
    const src = Math.floor((from + (f / rate) * sp) * rate)
    energy.push(src >= 0 && src < an.energy.length ? Math.round(an.energy[src] * 100) / 100 : 0)
  }
  // 场景里 1 秒 = 歌曲里 speed 秒（片段音速只作用在音频流上），所以听起来的 BPM 是原速的 speed 倍
  return { duration, bpm: Math.round(an.bpm * sp * 10) / 10, beats, energy, energyRate: rate }
}

/** 场景页面：歌词动效引擎（resources/mg/kit/lyric.js），参数在 MG.params.lyric */
export const LYRIC_SCENE_HTML = ['<script src="kb-mg://lib/mg/kit/lyric.js"></script>', '<script>MGLyric.mount(MG.params.lyric)</script>', ''].join('\n')
