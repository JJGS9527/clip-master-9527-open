import { existsSync, statSync } from 'node:fs'
import { basename } from 'node:path'
import { resolveBinaries } from './ffmpeg'
import { mainCount, mainLog, mainSpan } from './fileLog'
import { runLogged } from './runLog'
import { EMPTY_WAVEFORM, type WaveformData } from '../shared/waveform'

const cache = new Map<string, WaveformData>()
const cacheStats = { hits: 0, misses: 0 }

/** PCM 解码采样率。波形是按桶聚合的，8kHz 足够描述包络，再高只是白解码。 */
const SAMPLE_RATE = 8000

/** 实时口型按需解码 16 秒，左右各多取 10 个窗口，长片也不用先读完整条声音。
 * IPC 只返回每 20 ms 的两个特征。低频占比是圆唇的近似提示，不作音素识别。 */
export async function extractLipBands(filePath: string, block: number): Promise<number[]> {
  if (!Number.isSafeInteger(block) || block < 0 || typeof filePath !== 'string' || !existsSync(filePath)) return []
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return []
  const chunks: Buffer[] = []
  const result = await runLogged('waveform:lips', ffmpeg, [
    '-v', 'error', '-nostdin', '-ss', String(Math.max(0, block * 16 - 0.2)), '-i', filePath,
    '-t', block ? '16.4' : '16.2', '-map', '0:a:0', '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 's16le', '-'
  ], {
    timeoutMs: 15000, captureStdout: false, failOnNonZero: false,
    onStdout: chunk => { chunks.push(chunk) }
  })
  if (result.code !== 0 || !chunks.length) return []
  const pcm = Buffer.concat(chunks)
  const hop = SAMPLE_RATE / 50
  const bands: number[] = []
  if (!block) for (let i = 0; i < 10; i++) bands.push(-120, 0)
  let prev = 0
  for (let i = 0; i < pcm.length - 1; i += 2 * hop) {
    let power = 0, diff = 0
    for (let j = i; j < i + 2 * hop && j < pcm.length - 1; j += 2) {
      const x = pcm.readInt16LE(j) / 32768
      power += x * x
      diff += (x - prev) ** 2
      prev = x
    }
    const brightness = Math.sqrt(diff / Math.max(1e-10, power))
    bands.push(10 * Math.log10(Math.max(1e-12, power / hop)), Math.max(-1, Math.min(1, (0.58 - brightness) * 2.4)))
  }
  return bands
}

/**
 * 桶数上限。
 *
 * 原来是 2000，而 `machineCut` 按 40 桶/秒算，10 分钟素材要 24000 桶 ——
 * 被静默夹到 2000 之后每桶 0.3 秒，气口判定的精度直接掉一个数量级。
 * 24000 个 float 走 IPC 约 200KB，可以接受；再往上抬对显示已无意义
 * （屏幕上一个片段最多几千像素宽）。
 */
const MAX_BUCKETS = 24_000

/**
 * 抽取音频波形。
 *
 * 失败路径全部有明确日志 —— 原来清一色 `return []`，波形画不出来时界面上只是
 * 一条空轨道，日志里没有任何线索（文件没了？没 ffmpeg？超时？没有音轨？）。
 */
export async function extractWaveformDetail(filePath: string, buckets = 400): Promise<WaveformData> {
  if (!filePath) {
    mainLog('waveform', 'warn', '没有传文件路径，返回空波形')
    return EMPTY_WAVEFORM
  }
  if (!existsSync(filePath)) {
    mainCount('waveform.missingFile')
    mainLog('waveform', 'warn', '文件不存在，返回空波形', { path: filePath })
    return EMPTY_WAVEFORM
  }
  const count = Math.max(32, Math.min(MAX_BUCKETS, Math.round(buckets)))
  if (count !== Math.round(buckets)) {
    mainLog('waveform', 'debug', '采样桶数被夹到合法范围', { 请求: buckets, 实际: count })
  }
  let mtime = 0
  try {
    mtime = statSync(filePath).mtimeMs
  } catch (error) {
    // 拿不到 mtime 只影响缓存精度，不影响功能，但要留痕
    mainLog('waveform', 'debug', '读取 mtime 失败，缓存键退化', {
      path: filePath,
      detail: error instanceof Error ? error.message : String(error)
    })
    mtime = 0
  }
  const key = `${filePath}|${count}|${mtime}`
  const hit = cache.get(key)
  if (hit) {
    cacheStats.hits += 1
    mainCount('waveform.cacheHit')
    mainLog('waveform', 'debug', '命中缓存', { file: basename(filePath), buckets: count })
    return hit
  }
  cacheStats.misses += 1

  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) {
    mainCount('waveform.noFfmpeg')
    mainLog('waveform', 'warn', '没有 ffmpeg，波形无法生成', { path: filePath })
    return EMPTY_WAVEFORM
  }

  const data = await mainSpan(
    'waveform:extract',
    () => runFfmpegPeaks(ffmpeg, filePath, count),
    { slowMs: 15_000, data: { file: basename(filePath), buckets: count } }
  )
  if (data.peaks.length) {
    if (cache.size > 64) {
      const oldest = cache.keys().next().value
      if (oldest) cache.delete(oldest)
    }
    cache.set(key, data)
    const maxPeak = data.peaks.reduce((max, value) => (value > max ? value : max), 0)
    const maxRms = data.rms.reduce((max, value) => (value > max ? value : max), 0)
    mainLog('waveform', 'info', '波形生成完成', {
      file: basename(filePath),
      buckets: data.peaks.length,
      音频秒: Number(data.durationSec.toFixed(3)),
      每桶秒: Number((data.durationSec / data.peaks.length).toFixed(4)),
      峰值上限: Number(maxPeak.toFixed(3)),
      RMS上限: Number(maxRms.toFixed(3))
    })
    if (maxPeak <= 0.0001) {
      // 全 0 波形：可能是无声轨道，也可能是解码没出数据，两者用户都会觉得「波形没画出来」
      mainLog('waveform', 'warn', '波形全为 0，音轨可能是静音或解码没产出数据', {
        file: basename(filePath)
      })
      mainCount('waveform.allZero')
    }
  } else {
    mainCount('waveform.empty')
    mainLog('waveform', 'warn', '波形为空，时间线上会是一条空音轨', { path: filePath })
  }
  return data
}

/**
 * 只要峰值的旧接口。
 *
 * `machineCut` 的静默判定只用峰值（门限是 `maxPeak * threshold`），保持原样即可；
 * 它和绘制共用同一份缓存，所以两边都要不会多解码一次。
 */
export async function extractWaveform(filePath: string, buckets = 400): Promise<number[]> {
  return (await extractWaveformDetail(filePath, buckets)).peaks
}

async function runFfmpegPeaks(ffmpeg: string, filePath: string, buckets: number): Promise<WaveformData> {
  const chunks: Buffer[] = []
  let total = 0
  const result = await runLogged(
    'waveform:pcm',
    ffmpeg,
    ['-v', 'error', '-i', filePath, '-vn', '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 's16le', '-'],
    {
      timeoutMs: 60_000,
      slowMs: 15_000,
      // PCM 流可能几十 MB，别放进日志缓冲，自己收集
      captureStdout: false,
      onStdout: (chunk) => {
        chunks.push(chunk)
        total += chunk.length
      },
      failOnNonZero: false,
      data: { file: basename(filePath), buckets }
    }
  )

  if (result.spawnError) {
    mainCount('waveform.spawnFailed')
    return EMPTY_WAVEFORM
  }
  if (result.timedOut) {
    mainCount('waveform.timeout')
    mainLog('waveform', 'warn', 'PCM 解码超时（60s），放弃波形', { file: basename(filePath) })
    return EMPTY_WAVEFORM
  }
  if (result.code !== 0) {
    // 最常见的是「文件没有音频流」，ffmpeg 会明确说出来
    mainCount('waveform.ffmpegFailed')
    mainLog('waveform', 'warn', 'PCM 解码失败', {
      file: basename(filePath),
      code: result.code,
      stderr: result.stderr.slice(-400)
    })
    return EMPTY_WAVEFORM
  }
  if (!total) {
    mainCount('waveform.noPcm')
    mainLog('waveform', 'warn', 'ffmpeg 成功但没有输出 PCM，文件很可能没有音轨', {
      file: basename(filePath),
      stderr: result.stderr.slice(-300)
    })
    return EMPTY_WAVEFORM
  }

  const buf = Buffer.concat(chunks)
  const samples = Math.floor(buf.length / 2)
  if (samples <= 0) {
    mainLog('waveform', 'warn', 'PCM 数据不足一个采样', { bytes: buf.length })
    return EMPTY_WAVEFORM
  }
  /**
   * 桶数比采样数还多就没意义了（每桶不足一个采样，后面的桶会是空的）。
   * 夹到采样数，让调用方拿到的桶数就是真实分辨率。
   */
  const count = Math.max(1, Math.min(buckets, samples))
  const peaks: number[] = new Array(count)
  const rms: number[] = new Array(count)
  /**
   * 桶边界按比例算，不用 `floor(samples / buckets)` 的固定步长。
   *
   * 固定步长会丢掉尾部最多 `buckets` 个采样，更麻烦的是「桶覆盖的时长」
   * 不再等于音频时长 —— 而调用方正是用 `durationSec / 桶数` 反算每桶秒数的，
   * 差值会在长素材上累积成可见的错位。按比例分配则每桶严格对应
   * `[i, i+1) * durationSec / count`。
   */
  for (let b = 0; b < count; b += 1) {
    const start = Math.floor((b * samples) / count)
    const end = Math.max(start + 1, Math.floor(((b + 1) * samples) / count))
    let peak = 0
    let sumSquares = 0
    for (let i = start; i < end; i += 1) {
      const value = buf.readInt16LE(i * 2) / 32768
      const abs = value < 0 ? -value : value
      if (abs > peak) peak = abs
      sumSquares += value * value
    }
    peaks[b] = peak > 1 ? 1 : peak
    const meanSquare = sumSquares / (end - start)
    const level = Math.sqrt(meanSquare)
    rms[b] = level > 1 ? 1 : level
  }
  const durationSec = samples / SAMPLE_RATE
  mainLog('waveform', 'debug', 'PCM 已降采样', {
    file: basename(filePath),
    pcm字节: buf.length,
    采样数: samples,
    音频秒: Number(durationSec.toFixed(3)),
    桶数: count,
    请求桶数: buckets
  })
  return { peaks, rms, durationSec }
}
