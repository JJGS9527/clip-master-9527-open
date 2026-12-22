/**
 * AI 对口型推理线程用的两样东西：ffmpeg 读写帧（RGB24 管道，带背压）、MuseTalk 的四个 ONNX 会话（DirectML，不行就 CPU）。
 * 只用 Node 内置模块和 onnxruntime-node（跑在 worker 线程里，碰不到 Electron）。
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { cpus } from 'node:os'
import { join } from 'node:path'
import type { InferenceSession } from 'onnxruntime-node'

export type Ort = typeof import('onnxruntime-node')

/** 按固定帧率、固定尺寸读一段视频的 RGB24 帧 */
export type FrameReader = { next(): Promise<Buffer | null>; close(): void }

export function openReader(ffmpeg: string, file: string, startSec: number, durationSec: number, fps: number, W: number, H: number): FrameReader {
  const args = ['-v', 'error', '-ss', startSec.toFixed(4), '-i', file, '-t', durationSec.toFixed(4), '-an', '-sn', '-vf', `fps=${fps},scale=${W}:${H}:flags=bicubic`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']
  const p = spawn(ffmpeg, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  const size = W * H * 3
  let chunks: Buffer[] = []
  let have = 0
  let ended = false
  let failure = ''
  let wake: (() => void) | null = null
  const stderr: string[] = []
  p.stderr?.on('data', (d: Buffer) => {
    stderr.push(d.toString())
    if (stderr.length > 20) stderr.shift()
  })
  p.stdout?.on('data', (d: Buffer) => {
    chunks.push(d)
    have += d.length
    if (have >= size * 3) p.stdout?.pause()
    wake?.()
  })
  p.on('close', (code) => {
    ended = true
    if (code && code !== 255) failure = stderr.join('').trim().slice(-300) || `ffmpeg 退出码 ${code}`
    wake?.()
  })
  p.on('error', (e) => {
    ended = true
    failure = e.message
    wake?.()
  })
  return {
    async next(): Promise<Buffer | null> {
      while (have < size && !ended) await new Promise<void>((r) => (wake = r))
      wake = null
      if (have < size) {
        if (failure) throw new Error(`读画面失败：${failure}`)
        return null
      }
      const all = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks)
      const frame = Buffer.from(all.subarray(0, size))
      const rest = all.subarray(size)
      chunks = rest.length ? [rest] : []
      have = rest.length
      if (have < size * 3) p.stdout?.resume()
      return frame
    },
    close(): void {
      if (!ended) p.kill()
    }
  }
}

export type FrameWriter = { write(buf: Buffer): Promise<void>; end(): Promise<void>; kill(): void }

export function openWriter(ffmpeg: string, out: string, W: number, H: number, fps: number, encoderArgs: string[]): FrameWriter {
  const args = ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-', ...encoderArgs, '-an', '-movflags', '+faststart', out]
  const p: ChildProcess = spawn(ffmpeg, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true })
  const stderr: string[] = []
  p.stderr?.on('data', (d: Buffer) => {
    stderr.push(d.toString())
    if (stderr.length > 20) stderr.shift()
  })
  let exit: number | null | undefined
  let spawnError = ''
  const closed = new Promise<void>((resolve) => {
    p.on('close', (code) => {
      exit = code
      resolve()
    })
    p.on('error', (e) => {
      spawnError = e.message
      exit = -1
      resolve()
    })
  })
  p.stdin?.on('error', () => undefined)
  return {
    async write(buf: Buffer): Promise<void> {
      if (exit !== undefined) throw new Error(`编码器提前退出：${spawnError || stderr.join('').trim().slice(-300)}`)
      if (!p.stdin?.write(buf)) await new Promise<void>((r) => p.stdin?.once('drain', () => r()))
    },
    async end(): Promise<void> {
      p.stdin?.end()
      await closed
      if (exit !== 0) throw new Error(`编码失败：${spawnError || stderr.join('').trim().slice(-300) || `退出码 ${exit}`}`)
    },
    kill(): void {
      if (exit === undefined) p.kill()
    }
  }
}

/** 抽一帧（参考帧用） */
export function grabFrame(ffmpeg: string, file: string, timeSec: number, W: number, H: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const args = ['-v', 'error', '-ss', timeSec.toFixed(4), '-i', file, '-frames:v', '1', '-vf', `scale=${W}:${H}:flags=bicubic`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']
    const p = spawn(ffmpeg, args, { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
    const parts: Buffer[] = []
    p.stdout?.on('data', (d: Buffer) => parts.push(d))
    p.on('error', reject)
    p.on('close', () => {
      const buf = Buffer.concat(parts)
      if (buf.length >= W * H * 3) resolve(buf.subarray(0, W * H * 3))
      else reject(new Error('参考帧解不出来'))
    })
  })
}

export type MuseTalkEngine = {
  ort: Ort
  whisper: InferenceSession
  venc: InferenceSession
  vdec: InferenceSession
  unet: InferenceSession
  provider: 'dml' | 'cpu'
}

function sessionOptions(provider: 'dml' | 'cpu', deviceId: number): InferenceSession.SessionOptions {
  if (provider === 'dml') {
    return {
      executionProviders: [{ name: 'dml', deviceId } as unknown as 'dml'],
      graphOptimizationLevel: 'all',
      enableMemPattern: false,
      executionMode: 'sequential',
      logSeverityLevel: 3
    }
  }
  return { executionProviders: ['cpu'], graphOptimizationLevel: 'all', intraOpNumThreads: Math.max(2, Math.min(8, cpus().length - 1)), logSeverityLevel: 3 }
}

export async function releaseEngine(e: MuseTalkEngine | null): Promise<void> {
  if (!e) return
  for (const s of [e.whisper, e.venc, e.vdec, e.unet]) await s.release().catch(() => undefined)
}

async function openEngine(ort: Ort, dir: string, provider: 'dml' | 'cpu', deviceId: number): Promise<MuseTalkEngine> {
  const so = sessionOptions(provider, deviceId)
  const opened: InferenceSession[] = []
  const open = async (name: string): Promise<InferenceSession> => {
    const s = await ort.InferenceSession.create(join(dir, name), so)
    opened.push(s)
    return s
  }
  try {
    const whisper = await open('whisper_tiny_encoder_fp16.onnx')
    const venc = await open('vae_encoder_fp16.onnx')
    const vdec = await open('vae_decoder_fp16.onnx')
    const unet = await open('unet_int8.onnx')
    return { ort, whisper, venc, vdec, unet, provider }
  } catch (error) {
    for (const s of opened) await s.release().catch(() => undefined)
    throw error
  }
}

/** 建会话成功不代表能跑（驱动太旧 / 显存不够在第一次 run 才报）：UNet + 解码器空跑一帧 */
async function warmup(e: MuseTalkEngine): Promise<void> {
  const { ort } = e
  const lat = await e.unet.run({
    sample: new ort.Tensor('float32', new Float32Array(8 * 32 * 32), [1, 8, 32, 32]),
    audio: new ort.Tensor('float32', new Float32Array(50 * 384), [1, 50, 384])
  })
  await e.vdec.run({ [e.vdec.inputNames[0]]: new ort.Tensor('float32', lat[e.unet.outputNames[0]].data as Float32Array, [1, 4, 32, 32]) })
}

export async function createEngine(
  ort: Ort,
  dir: string,
  gpu: boolean,
  deviceId: number,
  log: (level: 'info' | 'warn', message: string, data?: Record<string, unknown>) => void
): Promise<MuseTalkEngine> {
  if (gpu) {
    let e: MuseTalkEngine | null = null
    try {
      e = await openEngine(ort, dir, 'dml', deviceId)
      await warmup(e)
      log('info', '对口型模型已建在 DirectML（显卡）上', { deviceId })
      return e
    } catch (error) {
      await releaseEngine(e)
      log('warn', 'DirectML 不可用，对口型改用 CPU（会慢很多）', { detail: error instanceof Error ? error.message : String(error) })
    }
  }
  const e = await openEngine(ort, dir, 'cpu', 0)
  log('info', '对口型模型已建在 CPU 上')
  return e
}
