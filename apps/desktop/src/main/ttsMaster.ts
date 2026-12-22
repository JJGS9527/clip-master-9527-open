/**
 * 配音的音质体检和修整（所有引擎合成完都过一遍，见 ttsService.ts 的 ttsGenerate）。
 *
 * 2026-11-29 用 tmp-audit/tts-quality/ 把本机能跑的引擎逐个测了一遍，问题都出在本地模型上：
 * - **VoxCPM2 克隆出来有「话筒破音」**：它把参考音频降到 16kHz 去学音色，出声时解码器自己补 48kHz 的高频，
 *   补出来的是一层毛刺 —— 元音帧里 5–12kHz 的能量是参考音频的 4–9 倍，s/x/c 的齿音也比原声尖一倍；
 *   峰值还贴着 0dB（-0.2 … -0.9）。换推理步数、引导系数都没稳定改善（种子之间的差别比参数大）。
 * - **VoxCPM2 音色设计的锚点有一半是闷的**：同一段描述换种子，有的有效带宽 6.8kHz，有的只有 3.5kHz（像电话音），
 *   闷的那个一旦存成锚点，之后整个系列都闷（锚点的质检在 ttsRobust.ts）。
 * - **参考音频太长**：VoxCPM2 超过 15 秒直接报错，Qwen3-TTS 给 17 秒会把参考原文念一遍；参考音频太轻（峰值 -12dB），
 *   VoxCPM2 补出来的毛刺翻倍。这两条在合成前修（prepareReference）。
 * - **CosyVoice3 / IndexTTS2 的输出音量跟着参考走**，比参考响 2–3dB：参考 -3dB 时 IndexTTS2 输出削波。也在合成前修。
 * Qwen3-TTS、CosyVoice3、IndexTTS2 的频谱和参考音频一致（没有毛刺），体检过，只会动峰值。
 *
 * 修法（masterTtsOutput）只在测出问题时才动，测量全部按「和参考音频比」，没有参考音频时按普通人声的上限：
 * 0. 句与句忽大忽小 → 逐句响度对齐（levelPhrases，所有引擎都过；唱歌不做）；
 * 1. 元音高频毛刺超标 → 4.5kHz 以上高架衰减，衰减量按超出的倍数算（-1.5 … -10dB）；
 * 2. 齿音比参考尖得多 → deesser；
 * 3. 峰值高过 -1.5dBFS → 整体降到 -2dBFS（纯增益，不压缩，不改动态）。
 * 本来就合格的输出原样返回，不重编码。
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { TtsRequest } from '../shared/tts'
import { transcribeAssetQueued } from './asrService'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { ttsDir, voiceBankDir } from './paths'

/** 分析用的采样率：够看到 12kHz，又比 48k 省一半算力 */
const SR = 32000
/** 16ms 一帧（2 的幂，方便 FFT） */
const N = 512

export type VoiceProfile = {
  sec: number
  peakDb: number
  rmsDb: number
  /** 只算有声帧（比峰值低 40dB 以内）的 RMS：段与段比响度用，不受首尾静音长短影响 */
  speechDb: number
  /** 元音帧（2kHz 以下占 80% 以上的响亮帧）里 5–12kHz 能量占比的中位数，% */
  vowelHF: number
  /** 辅音帧里 5–12kHz 能量占比的中位数，%（齿音尖不尖） */
  consHF: number
  /** 累计能量到 99.5% 的频率（Hz）：闷不闷 */
  bandwidth: number
  /** 句间停顿的中点（秒），截参考音频用 */
  pauses: number[]
}

const db = (v: number): number => 20 * Math.log10(Math.max(v, 1e-12))

let hann: Float64Array | null = null
let cosT: Float64Array | null = null
let sinT: Float64Array | null = null
/** 原地 FFT（基 2），re/im 长度 N */
function fft(re: Float64Array, im: Float64Array): void {
  if (!cosT || !sinT) {
    cosT = new Float64Array(N / 2)
    sinT = new Float64Array(N / 2)
    for (let i = 0; i < N / 2; i += 1) {
      cosT[i] = Math.cos((2 * Math.PI * i) / N)
      sinT[i] = -Math.sin((2 * Math.PI * i) / N)
    }
  }
  for (let i = 1, j = 0; i < N; i += 1) {
    let bit = N >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
        ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const step = N / len
    for (let i = 0; i < N; i += len) {
      for (let k = 0; k < len / 2; k += 1) {
        const wr = cosT[k * step]
        const wi = sinT[k * step]
        const a = i + k
        const b = a + len / 2
        const tr = re[b] * wr - im[b] * wi
        const ti = re[b] * wi + im[b] * wr
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
      }
    }
  }
}

function median(values: number[]): number {
  if (!values.length) return 0
  const s = [...values].sort((x, y) => x - y)
  return s[Math.floor(s.length / 2)]
}

export async function decodeTtsPcm(path: string, rate = SR, filter?: string): Promise<Float32Array> {
  const tmp = join(ttsDir(), `_probe-${process.pid}-${Date.now()}-${Math.floor(Math.random() * 1e6)}.f32`)
  await mkdir(ttsDir(), { recursive: true })
  try {
    await runFfmpeg(['-y', '-v', 'error', '-i', path, '-vn', ...(filter ? ['-af', filter] : []), '-ac', '1', '-ar', String(rate), '-f', 'f32le', tmp], undefined, { 阶段: '配音解码' })
    const buf = await readFile(tmp)
    return new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4))
  } finally {
    await rm(tmp, { force: true })
  }
}

/** 测一段人声（算法和 tmp-audit/tts-quality/analyze.py 一致） */
export async function analyzeVoice(path: string): Promise<VoiceProfile | null> {
  let x: Float32Array
  try {
    x = await decodeTtsPcm(path)
  } catch (error) {
    mainError('ttsMaster', '配音音质体检解码失败', error, { path })
    return null
  }
  if (x.length < N * 4) return null
  if (!hann) {
    hann = new Float64Array(N)
    for (let i = 0; i < N; i += 1) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))
  }
  let peak = 0
  let sum = 0
  for (let i = 0; i < x.length; i += 1) {
    const a = Math.abs(x[i])
    if (a > peak) peak = a
    sum += x[i] * x[i]
  }
  const rms = Math.sqrt(sum / x.length)
  const bin = SR / N
  const b2k = Math.round(2000 / bin)
  const b5k = Math.round(5000 / bin)
  const b12k = Math.round(12000 / bin)
  const total = new Float64Array(N / 2)
  const vowel: number[] = []
  const cons: number[] = []
  const frameRms: number[] = []
  const re = new Float64Array(N)
  const im = new Float64Array(N)
  for (let k = 0; k + N <= x.length; k += N) {
    let e = 0
    for (let i = 0; i < N; i += 1) {
      const v = x[k + i]
      e += v * v
      re[i] = v * hann[i]
      im[i] = 0
    }
    const fr = Math.sqrt(e / N)
    frameRms.push(fr)
    fft(re, im)
    let t = 0
    let lo = 0
    let hi = 0
    for (let f = 0; f < N / 2; f += 1) {
      const p = re[f] * re[f] + im[f] * im[f]
      total[f] += p
      t += p
      if (f < b2k) lo += p
      else if (f >= b5k && f < b12k) hi += p
    }
    if (fr < rms * 0.7 || t <= 0) continue
      ; (lo / t > 0.8 ? vowel : cons).push((hi / t) * 100)
  }
  let all = 0
  for (const p of total) all += p
  let acc = 0
  let bandwidth = SR / 2
  for (let f = 0; f < N / 2; f += 1) {
    acc += total[f]
    if (acc >= all * 0.995) {
      bandwidth = f * bin
      break
    }
  }
  // 停顿：比峰值低 40dB 以下、连续 ≥ 0.2 秒的帧
  const quiet = peak * 0.01
  let activeSum = 0
  let activeN = 0
  for (const v of frameRms) {
    if (v < quiet) continue
    activeSum += v * v
    activeN += 1
  }
  const speechDb = db(activeN ? Math.sqrt(activeSum / activeN) : rms)
  const pauses: number[] = []
  const frameSec = N / SR
  let runStart = -1
  frameRms.forEach((v, i) => {
    if (v < quiet) {
      if (runStart < 0) runStart = i
    } else if (runStart >= 0) {
      if ((i - runStart) * frameSec >= 0.2 && runStart > 0) pauses.push(((runStart + i) / 2) * frameSec)
      runStart = -1
    }
  })
  return {
    sec: x.length / SR,
    peakDb: db(peak),
    rmsDb: db(rms),
    speechDb,
    vowelHF: median(vowel),
    consHF: median(cons),
    bandwidth,
    pauses
  }
}

const profileCache = new Map<string, VoiceProfile | null>()
async function profileOf(path: string): Promise<VoiceProfile | null> {
  let key = path
  try {
    const s = await stat(path)
    key = `${path}|${s.size}|${s.mtimeMs}`
  } catch {
    return null
  }
  if (!profileCache.has(key)) profileCache.set(key, await analyzeVoice(path))
  return profileCache.get(key) ?? null
}

/** 闷不闷、有没有齿音：VoxCPM2 音色设计锚点的验收（ttsRobust.ts） */
export function soundsMuffled(p: VoiceProfile): boolean {
  return p.bandwidth < 5000 || p.consHF < 5
}

/** 元音高频毛刺的上限（%）：有参考按参考的 2.5 倍（至少 0.12），没有参考按普通人声 */
function fizzTarget(ref: VoiceProfile | null): number {
  return ref ? Math.max(ref.vowelHF * 2.5, 0.12) : 0.6
}

export type MasterResult = { path: string; note?: string; changed: boolean; detail?: Record<string, unknown> }

/** 16 位单声道 WAV */
export function wavHeader(samples: number, rate: number): Buffer {
  const out = Buffer.alloc(44)
  out.write('RIFF', 0, 'ascii')
  out.writeUInt32LE(36 + samples * 2, 4)
  out.write('WAVE', 8, 'ascii')
  out.write('fmt ', 12, 'ascii')
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20)
  out.writeUInt16LE(1, 22)
  out.writeUInt32LE(rate, 24)
  out.writeUInt32LE(rate * 2, 28)
  out.writeUInt16LE(2, 32)
  out.writeUInt16LE(16, 34)
  out.write('data', 36, 'ascii')
  out.writeUInt32LE(samples * 2, 40)
  return out
}

export function wavBytes(x: Float32Array, rate: number): Buffer {
  const out = Buffer.alloc(44 + x.length * 2)
  wavHeader(x.length, rate).copy(out)
  for (let i = 0; i < x.length; i += 1) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2)
  return out
}

/** 逐句响度对齐的参数（2026-11-29 和 ffmpeg 的 dynaudnorm / speechnorm / loudnorm / 压缩器比过，见 tmp-audit/tts-quality/leveler-compare.py） */
const LEVEL_RATE = 48000
/** 修正每句和中位数差距的多少：全拉平听着机械，正常说话本来有轻重 */
const LEVEL_AMOUNT = 0.75
/** 差不到这么多的句子不动 */
const LEVEL_DEADBAND_DB = 1
const LEVEL_MAX_DB = 6

/**
 * 逐句响度对齐（像 Waves Vocal Rider / Auphonic Leveler 那样推拉推子，只是按句来）：
 * 按停顿切句（比整段语音低 35dB、≥ 0.2 秒），每句的 RMS 往所有句的中位数拉 75%，差不到 1dB 的不动、最多 ±6dB，
 * 句内的轻重原样保留（不压缩）；增益在句间停顿里过渡，50ms 平滑。往上提时这句的峰值不能过 -1dB。
 * 实测（81 字三段试听）：句间最大差 CosyVoice3 5.8 → 约 1.5dB、VoxCPM2 4.1 → 约 1dB，压缩器只能到 2.7 / 2.0 而且把语气压平。
 * 返回 null = 不用动（不到两句、都在死区里）。
 */
async function levelPhrases(path: string, outFile: string): Promise<{ phrases: number; changed: number; maxDb: number } | null> {
  const x = await decodeTtsPcm(path, LEVEL_RATE)
  const hop = LEVEL_RATE / 100
  const n = Math.floor(x.length / hop)
  if (n < 50) return null
  const fdb: number[] = []
  for (let k = 0; k < n; k += 1) {
    let e = 0
    for (let i = k * hop; i < (k + 1) * hop; i += 1) e += x[i] * x[i]
    fdb.push(db(Math.sqrt(e / hop)))
  }
  const level = [...fdb].sort((a, b) => a - b)[Math.floor((n - 1) * 0.9)]
  const quiet = level - 35
  const phrases: Array<[number, number]> = []
  let i = 0
  while (i < n) {
    while (i < n && fdb[i] < quiet) i += 1
    if (i >= n) break
    let j = i
    let run = 0
    while (j < n) {
      run = fdb[j] < quiet ? run + 1 : 0
      if (run >= 20) break
      j += 1
    }
    const end = j - run
    if (end - i >= 10) phrases.push([i * hop, end * hop])
    i = j
  }
  if (phrases.length < 2) return null
  const rms = phrases.map(([a, b]) => {
    let e = 0
    for (let k = a; k < b; k += 1) e += x[k] * x[k]
    return db(Math.sqrt(e / (b - a)))
  })
  const sorted = [...rms].sort((a, b) => a - b)
  const target = sorted[Math.floor(sorted.length / 2)]
  const gains = phrases.map(([a, b], k) => {
    const dev = target - rms[k]
    if (Math.abs(dev) < LEVEL_DEADBAND_DB) return 0
    let g = Math.max(-LEVEL_MAX_DB, Math.min(LEVEL_MAX_DB, dev * LEVEL_AMOUNT))
    if (g > 0) {
      let peak = 0
      for (let s = a; s < b; s += 1) peak = Math.max(peak, Math.abs(x[s]))
      g = Math.min(g, Math.max(0, -1 - db(peak)))
    }
    return g
  })
  if (!gains.some((g) => Math.abs(g) >= 0.3)) return null
  // 增益曲线：句内恒定，句间线性过渡，再 50ms 平滑
  const curve = new Float32Array(x.length)
  const lin = gains.map((g) => 10 ** (g / 20))
  phrases.forEach(([a, b], k) => curve.fill(lin[k], a, b))
  curve.fill(lin[0], 0, phrases[0][0])
  curve.fill(lin[lin.length - 1], phrases[phrases.length - 1][1])
  for (let k = 0; k + 1 < phrases.length; k += 1) {
    const a = phrases[k][1]
    const b = phrases[k + 1][0]
    for (let s = a; s < b; s += 1) curve[s] = lin[k] + ((lin[k + 1] - lin[k]) * (s - a)) / Math.max(1, b - a)
  }
  const w = Math.round(0.05 * LEVEL_RATE)
  const smooth = new Float32Array(x.length)
  let acc = 0
  for (let s = 0; s < x.length; s += 1) {
    acc += curve[s]
    if (s >= w) acc -= curve[s - w]
    smooth[Math.max(0, s - (w >> 1))] = acc / Math.min(w, s + 1)
  }
  for (let s = x.length - (w >> 1); s < x.length; s += 1) smooth[s] = curve[s]
  const y = new Float32Array(x.length)
  for (let s = 0; s < x.length; s += 1) y[s] = x[s] * smooth[s]
  await writeFile(outFile, wavBytes(y, LEVEL_RATE))
  const used = gains.filter((g) => Math.abs(g) >= 0.3)
  return { phrases: phrases.length, changed: used.length, maxDb: Math.max(...used.map((g) => Math.abs(g))) }
}

/**
 * 合成结果的修整。reference：这次克隆用的参考音频（没有就按普通人声的上限判）。
 * 只在测出问题时生成新文件；任何一步失败都退回原文件（宁可不修，不能把配音弄丢）。
 */
export async function masterTtsOutput(path: string, reference?: string, options: { level?: boolean } = {}): Promise<MasterResult> {
  const first = await analyzeVoice(path)
  if (!first || first.sec < 0.5) return { path, changed: false }
  // 第 0 步：逐句响度对齐（唱歌不做：歌本来就有强弱）
  const dir = join(ttsDir(), 'mastered')
  await mkdir(dir, { recursive: true })
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`
  let source = path
  const fixes: string[] = []
  if (options.level !== false) {
    const leveledPath = join(dir, `ph-${stamp}.wav`)
    try {
      const r = await levelPhrases(path, leveledPath)
      if (r) {
        source = leveledPath
        fixes.push(`逐句响度对齐（${r.phrases} 句里调了 ${r.changed} 句，最多 ${r.maxDb.toFixed(1)}dB）`)
      }
    } catch (error) {
      mainError('ttsMaster', '逐句响度对齐失败，跳过这一步', error, { path })
      await rm(leveledPath, { force: true })
    }
  }
  const out = source === path ? first : ((await analyzeVoice(source)) ?? first)
  const ref = reference && existsSync(reference) ? await profileOf(reference) : null
  const filters: string[] = []
  const target = fizzTarget(ref)
  let shelf = 0
  if (out.vowelHF > target * 1.4) {
    shelf = Math.max(-10, Math.min(-1.5, 10 * Math.log10(target / out.vowelHF)))
    shelf = Math.round(shelf * 10) / 10
    filters.push(`highshelf=f=4500:g=${shelf}:t=q:w=0.7`)
    fixes.push(`压高频毛刺 ${shelf}dB`)
  }
  // 辅音帧不多，中位数会抖：Qwen3-TTS 同一段参考测出过 1.6 倍，VoxCPM2 在 1.9 倍上下，线画在 1.75
  const sibilant = ref ? out.consHF > Math.max(ref.consHF * 1.75, 60) : out.consHF > 85
  if (sibilant) {
    filters.push('deesser=i=0.4:m=0.5:f=0.5')
    fixes.push('去齿音')
  }
  const detail: Record<string, unknown> = {
    输出: { 峰值: +out.peakDb.toFixed(2), 元音高频: +out.vowelHF.toFixed(3), 齿音: +out.consHF.toFixed(1), 带宽: Math.round(out.bandwidth) },
    ...(ref ? { 参考: { 峰值: +ref.peakDb.toFixed(2), 元音高频: +ref.vowelHF.toFixed(3), 齿音: +ref.consHF.toFixed(1), 带宽: Math.round(ref.bandwidth) } } : {}),
    元音高频上限: +target.toFixed(3)
  }
  // 先估 EQ 之后的峰值：高架只会压高频，峰值基本不升；真正的数等 EQ 做完再测
  if (!filters.length && out.peakDb <= -1.5) {
    if (source === path) return { path, changed: false, detail }
    mainCount('ttsMaster.changed')
    mainLog('ttsMaster', 'info', '配音修整', { path, 处理: fixes, ...detail })
    return { path: source, changed: true, note: fixes.join('、'), detail }
  }
  let current = source
  try {
    if (filters.length) {
      const eq = join(dir, `eq-${stamp}.wav`)
      await runFfmpeg(['-y', '-v', 'error', '-i', current, '-vn', '-af', filters.join(','), '-c:a', 'pcm_s16le', eq], undefined, { 阶段: '配音修整', 处理: fixes.join('、') })
      if (current !== path) await rm(current, { force: true })
      current = eq
    }
    const after = current === source ? out : await analyzeVoice(current)
    if (after && after.peakDb > -1.5) {
      const gain = Math.round((-2 - after.peakDb) * 100) / 100
      const leveled = join(dir, `lv-${stamp}.wav`)
      await runFfmpeg(['-y', '-v', 'error', '-i', current, '-vn', '-af', `volume=${gain}dB`, '-c:a', 'pcm_s16le', leveled], undefined, { 阶段: '配音峰值回落', 增益: gain })
      if (current !== path) await rm(current, { force: true })
      current = leveled
      fixes.push(`峰值 ${after.peakDb.toFixed(1)} → -2dB`)
    }
  } catch (error) {
    mainCount('ttsMaster.failed')
    mainError('ttsMaster', '配音修整失败，按原样给出', error, { path, fixes })
    if (current !== path) await rm(current, { force: true })
    return { path, changed: false, detail }
  }
  mainCount('ttsMaster.changed')
  mainLog('ttsMaster', 'info', '配音修整', { path, 处理: fixes, ...detail })
  return { path: current, changed: true, note: fixes.join('、'), detail }
}

/**
 * 参考音频超过 REF_TRIM_ABOVE 秒才截，截到 REF_MAX_SEC 秒以内：VoxCPM2 编码器上限 15 秒，
 * Qwen3-TTS 给 17.5 秒会念出参考原文、12.4 秒的正常（随包的「群主」就是 12.4 秒，不该被截）。
 */
export const REF_MAX_SEC = 12
const REF_TRIM_ABOVE = 13.5
/**
 * 参考音频的音量（峰值 dBFS）：低于 min 提上来、高于 max 压下去，都调到 target。2026-11-29 实测：
 * - VoxCPM2 参考太轻（-12dB）时补出来的毛刺翻倍，要响一点；
 * - CosyVoice3、IndexTTS2 的输出音量跟着参考走（输出峰值 ≈ 参考峰值 + 2–3dB），参考在 -3dB 时
 *   IndexTTS2 输出贴到 0dB、出现削波（削掉的样本事后修不回来），所以参考压到 -6dB。
 */
function refLevelRule(model: string): { min: number; max: number; target: number } {
  if (/^(cosyvoice|index-tts)/i.test(model)) return { min: -12, max: -5, target: -6 }
  return { min: -6, max: 0, target: -3 }
}
const PREP_VERSION = 2

/**
 * 合成前整理参考音频（本地克隆模型用）：太长就在 12 秒内最后一个停顿处截断并重新转写原文，
 * 音量按模型调（refLevelRule）。整理结果按文件内容缓存在 userData/tts-voices/prepared/，同一段参考只做一次。
 */
export async function prepareReference(request: TtsRequest): Promise<{ request: TtsRequest; note?: string }> {
  const src = request.referencePath?.trim()
  if (!src || !existsSync(src)) return { request }
  const p = await profileOf(src)
  if (!p) return { request }
  const tooLong = p.sec > REF_TRIM_ABOVE
  const level = refLevelRule(request.model || '')
  const tooQuiet = p.peakDb < level.min
  const tooLoud = p.peakDb > level.max
  if (!tooLong && !tooQuiet && !tooLoud) return { request }
  const s = await stat(src)
  const key = createHash('sha1').update(`${PREP_VERSION}|${src}|${s.size}|${s.mtimeMs}|${level.target}`).digest('hex').slice(0, 16)
  const dir = join(voiceBankDir(), 'prepared')
  const wav = join(dir, `${key}.wav`)
  const meta = join(dir, `${key}.json`)
  type Meta = { text?: string; note: string }
  if (existsSync(wav) && existsSync(meta)) {
    try {
      const m = JSON.parse(await readFile(meta, 'utf8')) as Meta
      return { request: { ...request, referencePath: wav, referenceText: tooLong ? m.text || undefined : request.referenceText }, note: m.note }
    } catch {
      // 说明文件坏了就重做
    }
  }
  await mkdir(dir, { recursive: true })
  let cut = 0
  if (tooLong) {
    const inRange = p.pauses.filter((t) => t >= 3 && t <= REF_MAX_SEC)
    cut = inRange.length ? inRange[inRange.length - 1] : REF_MAX_SEC
  }
  const gain = tooQuiet || tooLoud ? Math.min(24, level.target - p.peakDb) : 0
  const af = [...(cut ? [`afade=t=out:st=${Math.max(0, cut - 0.08).toFixed(3)}:d=0.08`] : []), ...(gain ? [`volume=${gain.toFixed(2)}dB`] : [])]
  try {
    await runFfmpeg(
      ['-y', '-v', 'error', '-i', src, '-vn', ...(cut ? ['-t', cut.toFixed(3)] : []), ...(af.length ? ['-af', af.join(',')] : []), '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', wav],
      undefined,
      { 阶段: '整理参考音频', 截到: cut || undefined, 增益: gain || undefined }
    )
  } catch (error) {
    mainError('ttsMaster', '参考音频整理失败，用原文件', error, { src })
    return { request }
  }
  let text: string | undefined = request.referenceText
  if (tooLong) {
    // 截短了原文就对不上了：重新转写截下来的这段；转不出来就不给原文（模型按无原文克隆）
    text = undefined
    try {
      const r = await transcribeAssetQueued({ assetId: `ttsref-${key}`, filePath: wav, force: true })
      const heard = r.ok && r.transcript ? r.transcript.segments?.map((x) => x.text).join('') || r.transcript.words.map((w) => w.word).join('') : ''
      text = heard.trim() || undefined
    } catch (error) {
      mainError('ttsMaster', '截短后的参考音频转写失败，不带原文克隆', error, { wav })
    }
  }
  const parts = [
    ...(tooLong ? [`参考音频 ${p.sec.toFixed(1)} 秒太长，截到 ${cut.toFixed(1)} 秒${text ? '并重新转写了原文' : '（没转写出原文，按无原文克隆）'}`] : []),
    ...(tooQuiet ? [`参考音频偏轻（峰值 ${p.peakDb.toFixed(1)}dB），提到 ${level.target}dB`] : []),
    ...(tooLoud ? [`参考音频偏响（峰值 ${p.peakDb.toFixed(1)}dB，这个模型的输出会跟着贴顶），压到 ${level.target}dB`] : [])
  ]
  const note = parts.join('；')
  await writeFile(meta, JSON.stringify({ text, note, src }, null, 2), 'utf8')
  mainCount('ttsMaster.refPrepared')
  mainLog('ttsMaster', 'info', '参考音频已整理', { src, wav, 截到: cut || undefined, 增益: gain || undefined, 原文: text?.slice(0, 40) })
  return { request: { ...request, referencePath: wav, referenceText: text }, note }
}
