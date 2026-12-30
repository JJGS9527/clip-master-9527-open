import { statSync } from 'node:fs'
import { basename } from 'node:path'
import { resolveBinaries } from './ffmpeg'
import { runLogged } from './runLog'
import { isMediaReadable } from './paths'
import type { PauseSamples, PauseWave } from '../shared/pauseAudio'

const cache = new Map<string, PauseWave>()
const pending = new Map<string, Promise<PauseWave>>()
const RATE = 16000
const MAX_WINDOWS = 540000

function source(file: string, from: number, to: number): string {
  if (typeof file !== 'string' || !isMediaReadable(file) ||
      !Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from || to - from > 86400) {
    throw new Error('请先导入素材并确认试听区间')
  }
  const stat = statSync(file)
  if (!stat.isFile()) throw new Error('找不到要读取的原声')
  return JSON.stringify([file, stat.size, stat.mtimeMs, from, to])
}

async function decode(file: string, from: number, to: number, rate: number, consume: (chunk: Buffer) => void) {
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) throw new Error('没有可用的音频解码器')
  const r = await runLogged('pause:decode', ffmpeg, [
    '-v','error','-nostdin','-ss',String(from),'-i',file,'-t',String(to-from),'-map','0:a:0',
    '-vn','-sn','-ac','1','-ar',String(rate),'-f','s16le','-'
  ], {
    timeoutMs: Math.min(600000, Math.max(20000, (to-from)*240)), captureStdout: false,
    failOnNonZero: false, onStdout: consume, data: { file: basename(file), from, to }
  })
  if (r.timedOut || r.code !== 0 || r.spawnError) throw new Error('读取原声失败，请检查素材是否有可用音轨')
}

// Keep only one pair of numbers per window. The full PCM for a multi-hour
// recording is never buffered in either Electron process.
async function analyze(file: string, from: number, to: number): Promise<PauseWave> {
  const hop = Math.max(RATE / 100, Math.ceil((to-from)*RATE / MAX_WINDOWS))
  const peaks: number[] = [], rms: number[] = []
  let pendingByte = -1, samples = 0, n = 0, max = 0, power = 0
  function flush() {
    if (!n) return
    peaks.push(max)
    rms.push(Math.sqrt(power / n))
    n = max = power = 0
  }
  function sample(value: number) {
    const x = value / 32768
    max = Math.max(max, Math.abs(x))
    power += x * x
    samples++
    if (++n === hop) flush()
  }
  await decode(file, from, to, RATE, chunk => {
    if (!chunk.length) return
    let i = 0
    if (pendingByte >= 0) {
      sample(pendingByte + (chunk.readInt8(0) << 8))
      pendingByte = -1
      i++
    }
    for (; i+1 < chunk.length; i+=2) sample(chunk.readInt16LE(i))
    if (i < chunk.length) pendingByte = chunk[i]
  })
  flush()
  if (!samples) throw new Error('这一段没有可分析的声音')
  return { peaks, rms, durationSec: samples / RATE, startSec: from, bucketSec: hop / RATE }
}

export function pauseWave(file: string, from: number, to: number): Promise<PauseWave> {
  const key = source(file, from, to)
  const hit = cache.get(key)
  if (hit) return Promise.resolve(hit)
  const existing = pending.get(key)
  if (existing) return existing
  const job = analyze(file, from, to).then(data => {
    cache.set(key, data)
    let total = Array.from(cache.values()).reduce((sum, x) => sum + x.peaks.length, 0)
    for (const [k, v] of cache) {
      if (cache.size <= 6 && total <= MAX_WINDOWS) break
      cache.delete(k)
      total -= v.peaks.length
    }
    return data
  }).finally(() => pending.delete(key))
  pending.set(key, job)
  return job
}

export async function pauseSamples(file: string, from: number, to: number): Promise<PauseSamples> {
  source(file, from, to)
  if (to - from > 25) throw new Error('单次试听范围过长')
  const rate = 48000
  const chunks: Buffer[] = []
  await decode(file, from, to, rate, buf => chunks.push(buf))
  const data = Buffer.concat(chunks)
  if (data.length < 2) throw new Error('这个位置没有可试听的声音')
  const pcm = new Float32Array(Math.floor(data.length / 2))
  for (let i = 0; i < pcm.length; i++) pcm[i] = data.readInt16LE(i * 2) / 32768
  return { rate, pcm }
}
