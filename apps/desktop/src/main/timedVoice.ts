import { open, rm, type FileHandle } from 'node:fs/promises'
import type { TtsRequest, TtsResult } from '../shared/tts'
import { MAX_VOICE_TEMPO, planVoice, type VoiceTake } from '../shared/voiceTiming'
import { decodeTtsPcm, wavBytes, wavHeader } from './ttsMaster'

const RATE = 48000
const MS = RATE / 1000

/** 用短窗找两端底噪，不切句中换气。两侧保留余量，特别是轻辅音和句尾。 */
function edges(x: Float32Array): { first: number; last: number; peak: number; rms: number } {
  let peak = 0
  for (const v of x) peak = Math.max(peak, Math.abs(v))
  if (!Number.isFinite(peak) || peak < 0.001) throw new Error('没有检测到有效人声，请检查音色或参考音频。')
  const gate = Math.max(0.00035, peak * 0.0025)
  let first = -1
  let last = 0
  let sum = 0
  let samples = 0
  for (let i = 0; i < x.length; i += 5 * MS) {
    const end = Math.min(i + 5 * MS, x.length)
    let power = 0
    for (let k = i; k < end; k++) power += x[k] * x[k]
    if (power / (end - i) < gate * gate) continue
    if (first < 0) first = i
    last = end
    sum += power
    samples += end - i
  }
  if (first < 0 || samples < MS * 20) throw new Error('配音过短或只有杂音，请换一句完整的台词。')
  return { first, last, peak, rms: Math.sqrt(sum / samples) }
}

async function fit(path: string, available: number) {
  const raw = await decodeTtsPcm(path, RATE)
  const { first, last } = edges(raw)
  const left = Math.max(0, first - MS * 40)
  const right = Math.min(raw.length, last + MS * 70)
  const length = right - left
  const tooLong = () => new Error(
    '有声段约 ' + (length / RATE).toFixed(2) + ' 秒，只有 ' + (available / RATE).toFixed(2) +
    ' 秒可用。请精简台词或把结束时间至少推后 ' +
    (Math.max(1, Math.ceil((length / MAX_VOICE_TEMPO - available + MS * 30) / (MS * 10))) / 100).toFixed(2) +
    ' 秒。未截断语音，也没有占用下一段。'
  )
  let tempo = 1
  let pcm = raw.subarray(left, right)
  if (length > available) {
    if (length / available > MAX_VOICE_TEMPO) throw tooLong()
    // atempo 按音频块处理，末尾可能多出少量样本。按实测重算一次，不重调合成服务。
    tempo = Math.min(MAX_VOICE_TEMPO, (length + 12 * MS) / available)
    const stretch = (speed: number) => decodeTtsPcm(path, RATE,
      'aresample=48000,atrim=start_sample=' + left + ':end_sample=' + right + ',asetpts=PTS-STARTPTS,atempo=' + speed.toFixed(6))
    pcm = await stretch(tempo)
    if (pcm.length > available && tempo < MAX_VOICE_TEMPO) {
      tempo = Math.min(MAX_VOICE_TEMPO, tempo * (pcm.length + 8 * MS) / available)
      pcm = await stretch(tempo)
    }
    if (pcm.length > available) {
      if (edges(pcm).last + 12 * MS > available) throw tooLong()
      pcm = pcm.subarray(0, available)
    }
  }
  const voice = edges(pcm)
  // 小幅平衡同一音色的句间响度。保留情绪轻重和混音余量，不把每句拉到满幅。
  const gain = Math.min(0.79 / voice.peak, Math.max(0.63, Math.min(1.58, 0.112 / voice.rms)))
  for (let i = 0; i < pcm.length; i++) pcm[i] *= gain * Math.min(1, i / (MS * 3), (pcm.length - i - 1) / (MS * 6))
  return { pcm, first: voice.first, last: voice.last, tempo: Number(tempo.toFixed(4)), gainDb: Number((20 * Math.log10(gain)).toFixed(2)) }
}

async function writeAt(file: FileHandle, bytes: Buffer, offset: number): Promise<void> {
  let n = 0
  while (n < bytes.length) {
    const { bytesWritten } = await file.write(bytes, n, bytes.length - n, offset + n)
    if (!bytesWritten) throw new Error('配音文件写入失败，请检查磁盘空间。')
    n += bytesWritten
  }
}

/** 只在全稿完成时交给素材库。空白时段不发请求，分段结果不分别入轨。 */
export async function renderTimedVoice(
  request: TtsRequest,
  synth: (part: TtsRequest) => Promise<TtsResult>,
  outputPath: () => Promise<string>
): Promise<TtsResult> {
  const parsed = planVoice(request.text ?? '')
  if (!parsed.ok) return parsed
  const { rows, durationMs } = parsed.plan
  const takes: VoiceTake[] = []
  let used: TtsResult['used']
  let qc: TtsResult['qc']
  let line = 0
  let file: FileHandle | undefined
  let path = ''
  try {
    path = await outputPath()
    file = await open(path, 'wx')
    await file.truncate(44 + durationMs * MS * 2)
    await writeAt(file, wavHeader(durationMs * MS, RATE), 0)
    for (const row of rows) {
      if (!row.text) continue
      line = row.line
      const pitchShift = row.pitch ?? request.pitchShift
      const take = await synth({ ...request, timed: false, text: row.text, pitchShift })
      if (!take.ok || !take.path) throw new Error(take.message || '未生成语音。')
      if (pitchShift && take.used?.pitch !== pitchShift) throw new Error('未能应用指定音调，请检查引擎和 FFmpeg。')
      if (take.used && used && (take.used.model !== used.model || take.used.engine !== used.engine || take.used.voice !== used.voice)) {
        throw new Error('合成中途换了模型或音色，请指定同一个可用的音色。')
      }
      used ??= take.used
      if (take.qc) {
        qc ??= { segments: 0, retried: 0, bad: [], voice: take.qc.voice }
        qc.segments += take.qc.segments
        qc.retried += take.qc.retried
        qc.bad.push(...take.qc.bad)
      }
      const { pcm, first, last, tempo, gainDb } = await fit(take.path, (row.endMs - row.startMs) * MS)
      await writeAt(file, wavBytes(pcm, RATE).subarray(44), 44 + row.startMs * MS * 2)
      takes.push({
        ...row, pitch: take.used?.pitch ?? 0, tempo, gainDb,
        speechStartMs: row.startMs + Math.floor(first / MS),
        speechEndMs: row.startMs + Math.ceil(last / MS)
      })
    }
    await file.close()
    file = undefined
    if (used && takes.some((t) => t.pitch !== takes[0].pitch)) {
      used = { ...used, pitch: undefined, pitchVia: undefined, note: [used.note, '各段音调见配音时间表'].filter(Boolean).join('。') }
    }
    return { ok: true, path, durationSec: durationMs / 1000, timing: { takes, durationMs }, used, qc,
      message: '按时间合成了 ' + takes.length + ' 段，共 ' + durationMs / 1000 + ' 秒。' }
  } catch (error) {
    if (file) {
      await file.close().catch(() => undefined)
      await rm(path, { force: true }).catch(() => undefined)
    }
    return { ok: false, message: (line ? '配音稿第 ' + line + ' 行：' : '') + (error instanceof Error ? error.message : '按时间合成失败') }
  }
}
