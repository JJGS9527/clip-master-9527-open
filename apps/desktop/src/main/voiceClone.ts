/**
 * 对话里「发一段音频来克隆音色」的音频整理（voice:prepareClone，AI 工具 clone_voice 调它）。
 *
 * 照 2026-11-29 手工给「群主」做音色的那套步骤，一次做完：
 * 1. 抽音轨（视频也行），转单声道 48kHz；
 * 2. 按停顿切句，逐句测峰值；
 * 3. 逐句对齐波峰：每句各自加减增益，让每句的最高峰都落在同一个电平（默认 -3dBFS），句间停顿里平滑过渡；
 * 4. 截到 12 秒以内、截在停顿上（VoxCPM2 参考音频上限 15 秒，Qwen3-TTS 给 17 秒会念出参考原文）；
 * 5. 转写截下来的这段；用户给了原文就从原文里找和转写最对得上的那一截当跟读文本（转写的错别字不带进去）；
 * 6. 体检：削波、底噪、闷不闷、太短，写成提醒。
 * 结果写在 userData/tts-voices/clone-work/，之后由渲染进程存进「我的音色」、拿各个模型试合成。
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { headScore, matchScore } from '../shared/ttsMatch'
import type { ClonePhrase, PrepareCloneRequest, PrepareCloneResult } from '../shared/voiceClone'
import { toSimplified } from '../shared/zhT2S'
import { transcribeAssetQueued } from './asrService'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { isMediaReadable, voiceBankDir } from './paths'
import { analyzeVoice, REF_MAX_SEC, soundsMuffled, wavBytes } from './ttsMaster'

const SR = 48000
const HOP = SR / 100

const db = (v: number): number => 20 * Math.log10(Math.max(v, 1e-12))

async function decode(path: string, start?: number, end?: number): Promise<Float32Array> {
  const dir = join(voiceBankDir(), 'clone-work')
  await mkdir(dir, { recursive: true })
  const tmp = join(dir, `_decode-${Date.now()}.f32`)
  const range = [...(start && start > 0 ? ['-ss', start.toFixed(3)] : []), ...(end && end > (start ?? 0) ? ['-to', end.toFixed(3)] : [])]
  try {
    // 最长读 10 分钟：克隆只要十几秒，别把一整集节目读进内存
    await runFfmpeg(['-y', '-v', 'error', ...range, '-i', path, '-vn', '-t', '600', '-ac', '1', '-ar', String(SR), '-f', 'f32le', tmp], undefined, { 阶段: '克隆音色抽音轨' })
    const buf = await readFile(tmp)
    return new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + Math.floor(buf.byteLength / 4) * 4))
  } finally {
    await rm(tmp, { force: true })
  }
}

/** 10ms 一帧的响度（dB） */
function frameDb(x: Float32Array): number[] {
  const out: number[] = []
  for (let k = 0; k + HOP <= x.length; k += HOP) {
    let e = 0
    for (let i = 0; i < HOP; i += 1) e += x[k + i] * x[k + i]
    out.push(db(Math.sqrt(e / HOP)))
  }
  return out
}

function percentile(values: number[], p: number): number {
  if (!values.length) return -120
  const s = [...values].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.max(0, Math.floor((s.length - 1) * p)))]
}

/** 按停顿切句：比语音（90 分位）低 35dB 以下、连续 ≥ 0.25 秒算停顿。返回 [起, 止) 帧号 */
function phrasesOf(fdb: number[]): { speech: Array<[number, number]>; level: number; silentFloor: number } {
  const level = percentile(fdb, 0.9)
  const quiet = level - 35
  const speech: Array<[number, number]> = []
  let i = 0
  const n = fdb.length
  while (i < n) {
    while (i < n && fdb[i] < quiet) i += 1
    if (i >= n) break
    let j = i
    // 一句：直到遇到 ≥ 25 帧的连续静音
    let silentRun = 0
    while (j < n) {
      if (fdb[j] < quiet) {
        silentRun += 1
        if (silentRun >= 25) break
      } else silentRun = 0
      j += 1
    }
    const end = j - silentRun
    if (end - i >= 8) speech.push([i, end])
    i = j
  }
  const silent = fdb.filter((v) => v < quiet)
  return { speech, level, silentFloor: silent.length > 20 ? percentile(silent, 0.5) : -120 }
}

/** 用户原文里和转写最对得上的那一截（从头开始、截在标点上） */
function bestPrefix(userText: string, heard: string): { text: string; score: number } {
  const cuts: number[] = []
  const chars = Array.from(userText)
  chars.forEach((ch, i) => {
    if (/[，。！？；、,.!?;：:]/.test(ch)) cuts.push(i + 1)
  })
  cuts.push(chars.length)
  let best = { text: userText, score: matchScore(userText, heard) }
  for (const c of cuts) {
    const t = chars.slice(0, c).join('').trim()
    if (!t) continue
    // 两头都要照顾：原文这一截被听到了多少（matchScore），转写里有多少能在这一截里找到（反过来算）
    const s = Math.min(matchScore(t, heard), matchScore(heard, t))
    if (s > best.score) best = { text: t, score: s }
  }
  return best
}

export async function prepareVoiceClone(request: PrepareCloneRequest): Promise<PrepareCloneResult> {
  const source = request.sourcePath?.trim() ?? ''
  if (!source || !existsSync(source)) return { ok: false, message: '音频文件不存在' }
  // 只收渲染进程本来就能读的文件（对话附件、素材库、随包的），不替它去读别处的文件
  if (!isMediaReadable(source)) return { ok: false, message: '这个文件不在可读范围里：把它附进对话（＋附件 / 拖进输入框）或导入素材库再试' }
  const target = Math.max(-12, Math.min(-1, Number.isFinite(request.targetPeakDb) ? Number(request.targetPeakDb) : -3))
  const maxSec = Math.max(3, Math.min(14, Number(request.maxSec) || REF_MAX_SEC))
  const levelPhrases = request.levelPhrases !== false
  let x: Float32Array
  try {
    x = await decode(source, request.startSec, request.endSec)
  } catch (error) {
    mainError('voiceClone', '抽音轨失败', error, { source })
    return { ok: false, message: `读不出声音：${error instanceof Error ? error.message : String(error)}` }
  }
  const sourceSec = x.length / SR
  if (sourceSec < 1) return { ok: false, message: '这个文件里没有能用的声音（不到 1 秒）' }
  let clipped = 0
  for (let i = 0; i < x.length; i += 1) if (Math.abs(x[i]) >= 0.999) clipped += 1
  const fdb = frameDb(x)
  const { speech, level, silentFloor } = phrasesOf(fdb)
  if (!speech.length) return { ok: false, message: '没找到说话的声音（整段都很轻）' }

  // 截取：从第一句开头往前留 0.1 秒，截到 maxSec 以内最后一个停顿的中点
  const startF = Math.max(0, speech[0][0] - 10)
  let endF = startF + Math.round(maxSec * 100)
  const ends = speech.map(([, e], k) => {
    const nextStart = speech[k + 1]?.[0] ?? Math.min(fdb.length, e + 30)
    return Math.round((e + nextStart) / 2)
  })
  const inRange = ends.filter((e) => e > startF + 300 && e <= endF)
  let hardCut = false
  if (inRange.length) endF = inRange[inRange.length - 1]
  else if (fdb.length <= endF) endF = ends[ends.length - 1]
  else hardCut = true
  endF = Math.min(endF, fdb.length)
  const used = speech.filter(([s]) => s >= startF && s < endF).map(([s, e]) => [s, Math.min(e, endF)] as [number, number])
  let y = x.slice(startF * HOP, endF * HOP)

  // 逐句对齐波峰
  const phrases: ClonePhrase[] = []
  const gains = new Float32Array(y.length).fill(1)
  const targetAmp = 10 ** (target / 20)
  if (levelPhrases && used.length) {
    // 句与句的分界放在两句之间停顿的中点；每句的增益在分界前后 60ms 余弦过渡
    const bounds = used.map(([s], k) => (k === 0 ? 0 : Math.round((used[k - 1][1] + s) / 2) - startF))
    bounds.push(endF - startF)
    const gainOf: number[] = []
    used.forEach(([s, e]) => {
      let peak = 0
      for (let i = (s - startF) * HOP; i < (e - startF) * HOP; i += 1) peak = Math.max(peak, Math.abs(y[i] ?? 0))
      // 最多提 18dB：再多就是在放大底噪
      const g = Math.min(10 ** (18 / 20), targetAmp / Math.max(peak, 1e-6))
      gainOf.push(g)
      phrases.push({ start: +(s / 100 + (request.startSec ?? 0)).toFixed(2), end: +(e / 100 + (request.startSec ?? 0)).toFixed(2), peakDb: +db(peak).toFixed(1), gainDb: +db(g).toFixed(1) })
    })
    const ramp = Math.round(0.06 * SR)
    for (let k = 0; k < used.length; k += 1) {
      const a = bounds[k] * HOP
      const b = bounds[k + 1] * HOP
      for (let i = a; i < b && i < gains.length; i += 1) gains[i] = gainOf[k]
    }
    for (let k = 1; k < used.length; k += 1) {
      const c = bounds[k] * HOP
      for (let i = -ramp; i < ramp; i += 1) {
        const at = c + i
        if (at < 0 || at >= gains.length) continue
        const t = (1 - Math.cos((Math.PI * (i + ramp)) / (2 * ramp))) / 2
        gains[at] = gainOf[k - 1] * (1 - t) + gainOf[k] * t
      }
    }
  } else {
    let peak = 0
    for (const v of y) peak = Math.max(peak, Math.abs(v))
    gains.fill(Math.min(10 ** (18 / 20), targetAmp / Math.max(peak, 1e-6)))
  }
  y = y.map((v, i) => v * gains[i])
  // 过渡区可能冒一点：整体压回目标峰值；首尾淡入 50ms、淡出 100ms（硬截的地方免得「咔」一声）
  let outPeak = 0
  for (const v of y) outPeak = Math.max(outPeak, Math.abs(v))
  if (outPeak > targetAmp) {
    const k = targetAmp / outPeak
    y = y.map((v) => v * k)
  }
  const fin = Math.round(0.05 * SR)
  const fout = Math.round(0.1 * SR)
  for (let i = 0; i < fin && i < y.length; i += 1) y[i] *= i / fin
  for (let i = 0; i < fout && i < y.length; i += 1) y[y.length - 1 - i] *= i / fout

  const dir = join(voiceBankDir(), 'clone-work')
  await mkdir(dir, { recursive: true })
  const out = join(dir, `clone-${Date.now()}.wav`)
  await writeFile(out, wavBytes(y, SR))
  const durationSec = y.length / SR

  // 转写 + 跟读文本
  let heard = ''
  try {
    const r = await transcribeAssetQueued({ assetId: `voiceclone-${Date.now()}`, filePath: out, force: true })
    heard = r.ok && r.transcript ? r.transcript.segments?.map((s) => s.text).join('') || r.transcript.words.map((w) => w.word).join('') : ''
  } catch (error) {
    mainError('voiceClone', '参考音频转写失败', error, { out })
  }
  const userText = request.referenceText?.trim() ?? ''
  heard = toSimplified(heard.trim())
  let text = heard
  let textFrom: PrepareCloneResult['textFrom'] = 'asr'
  const warnings: string[] = []
  if (userText) {
    const fromStart = !request.startSec || request.startSec <= 0.3
    const whole = matchScore(userText, heard)
    if (whole >= 0.8) {
      text = userText
      textFrom = 'user'
    } else if (fromStart && heard) {
      const best = bestPrefix(userText, heard)
      if (best.score >= 0.7) {
        text = best.text
        textFrom = best.text === userText ? 'user' : 'user-trimmed'
      } else warnings.push(`你给的原文和录音转写对不上（只对上 ${Math.round(whole * 100)}%），跟读文本用了转写：「${heard.slice(0, 40)}」。原文不对的话克隆会不像，检查一下`)
    } else if (!heard) {
      text = userText
      textFrom = 'user'
    }
    if (textFrom !== 'asr' && heard && headScore(text, heard) < 0.75) warnings.push('录音开头几个字和原文对不上，确认一下原文是从录音第一句开始的')
  }
  if (!text) warnings.push('没转写出文字，也没给原文：只能按无原文克隆，像不像要看模型')

  // 体检
  const prof = await analyzeVoice(out)
  if (durationSec < 3) warnings.push(`只用到 ${durationSec.toFixed(1)} 秒，偏短，克隆可能不像（3–12 秒最好）`)
  if (sourceSec > durationSec + 0.5) warnings.push(`原音频 ${sourceSec.toFixed(1)} 秒，克隆只用前 ${durationSec.toFixed(1)} 秒（截在停顿上）；想用别的段落给 startSec / endSec`)
  if (hardCut) warnings.push(`${maxSec} 秒内没找到停顿，只能硬截，结尾可能断在字中间`)
  if (clipped > 20) warnings.push(`原录音有 ${clipped} 个削波样本（录爆了），克隆会带破音：录的时候把输入音量调低一点`)
  // 停顿处是纯 0（做过降噪 / 噪声门、或者剪辑软件补的静音）时 dB 是 -240，按 -100 算，免得报出「底噪低 221dB」
  const noiseRel = Math.max(silentFloor, -100) - level
  if (silentFloor > -100 && noiseRel > -40) warnings.push(`底噪偏大（停顿处只比说话低 ${Math.round(-noiseRel)}dB），克隆会带噪音：换安静的地方、或先降噪再给`)
  if (prof && soundsMuffled(prof)) warnings.push(`声音发闷（有效带宽 ${Math.round(prof.bandwidth)}Hz、齿音很少），克隆出来也会闷：嘴离麦近一点、别隔着东西录`)
  if (levelPhrases && phrases.some((p) => p.gainDb > 12)) warnings.push('有的句子录得很轻（提了 12dB 以上），底噪也被一起放大了')

  mainCount('voiceClone.prepared')
  mainLog('voiceClone', 'info', '克隆参考音频已整理', { source, out, 秒: +durationSec.toFixed(2), 句数: phrases.length, 跟读文本来源: textFrom, 提醒: warnings.length })
  return {
    ok: true,
    message: `参考音频整理好了：${durationSec.toFixed(1)} 秒、${used.length} 句${levelPhrases ? `，每句最高峰都对齐到 ${target}dB` : `，峰值调到 ${target}dB`}`,
    path: out,
    durationSec: +durationSec.toFixed(2),
    text,
    heard,
    textFrom,
    report: {
      sourceSec: +sourceSec.toFixed(2),
      used: { start: +((startF / 100) + (request.startSec ?? 0)).toFixed(2), end: +((endF / 100) + (request.startSec ?? 0)).toFixed(2) },
      phrases,
      clippedSamples: clipped,
      noiseFloorDb: +noiseRel.toFixed(1),
      outPeakDb: +(prof?.peakDb ?? target).toFixed(2),
      outRmsDb: +(prof?.rmsDb ?? 0).toFixed(2),
      bandwidthHz: Math.round(prof?.bandwidth ?? 0),
      warnings
    }
  }
}
