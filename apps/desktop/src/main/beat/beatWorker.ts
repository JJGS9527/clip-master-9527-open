/**
 * 节拍推理线程（主进程里的 worker_threads）：Beat This!（CPJKU，MIT）一首曲子 → 拍点 + 强拍。
 *
 * 为什么不在主线程跑：onnxruntime-node 的 session.run 是同步的原生调用，一块 30 秒要几百毫秒，
 * 一首 4 分钟的歌九块、加上频谱，就是几秒钟主进程卡住 —— 窗口拖不动、IPC 全堵（预览读素材的 kb-media 也走主进程）。
 *
 * 这里碰不到 Electron：模型路径由主线程传进来，按字节读进来再建会话（路径里有中文时原生库不一定认）。
 * 频谱、分块、后处理都在 beatDsp.ts（纯函数，和官方 Python 实现逐数比过）。
 */
import { readFileSync } from 'node:fs'
import { parentPort, workerData } from 'node:worker_threads'
import type { InferenceSession, Tensor } from 'onnxruntime-node'
import { logMelSpectrogram, minimalPeaks, N_MELS, predictFrames, tidyBeats } from './beatDsp'
import type { BeatJob, BeatWorkerData, BeatWorkerIn, BeatWorkerOut } from './beatProtocol'

const port = parentPort
const config = workerData as BeatWorkerData

function send(msg: BeatWorkerOut): void {
  port?.postMessage(msg)
}

type Ort = typeof import('onnxruntime-node')
type Engine = { ort: Ort; session: InferenceSession; input: string; beat: string; downbeat: string }

let enginePromise: Promise<Engine> | null = null

function engine(): Promise<Engine> {
  if (!enginePromise) {
    const startedAt = Date.now()
    enginePromise = (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ort = require('onnxruntime-node') as Ort
      const options: InferenceSession.SessionOptions = {
        executionProviders: ['cpu'],
        intraOpNumThreads: Math.max(1, config.threads),
        interOpNumThreads: 1,
        logSeverityLevel: 3
      }
      const session = await ort.InferenceSession.create(new Uint8Array(readFileSync(config.model)), options)
      const outs = session.outputNames
      const engine: Engine = {
        ort,
        session,
        input: session.inputNames[0] ?? 'spectrogram',
        beat: outs.includes('beat') ? 'beat' : outs[0],
        downbeat: outs.includes('downbeat') ? 'downbeat' : outs[1] ?? outs[0]
      }
      send({ t: 'ready', ms: Date.now() - startedAt, input: session.inputNames.join(','), output: outs.join(',') })
      return engine
    })()
    enginePromise.catch(() => {
      enginePromise = null
    })
  }
  return enginePromise
}

async function runBeat(job: BeatJob): Promise<void> {
  try {
    const e = await engine()
    const t0 = Date.now()
    const { data: spect, frames } = logMelSpectrogram(job.pcm)
    const t1 = Date.now()
    if (frames < 50) throw new Error(`音频太短（${(job.pcm.length / 22050).toFixed(2)} 秒），测不了节拍`)
    const logits = await predictFrames(spect, frames, async (input, len) => {
      const tensor = new e.ort.Tensor('float32', input, [1, len, N_MELS])
      const result = (await e.session.run({ [e.input]: tensor })) as Record<string, Tensor>
      const beat = result[e.beat]?.data as Float32Array | undefined
      const downbeat = result[e.downbeat]?.data as Float32Array | undefined
      if (!beat || !downbeat) throw new Error(`模型输出不对：${Object.keys(result).join(',')}`)
      // 输出是 [1, len]，直接拿底层数组（拷一份，别拿着原生缓冲区）
      return { beat: new Float32Array(beat), downbeat: new Float32Array(downbeat) }
    })
    const t2 = Date.now()
    const grid = tidyBeats(minimalPeaks(logits), logits)
    const t3 = Date.now()
    send({ t: 'done', id: job.id, grid, timing: { melMs: t1 - t0, netMs: t2 - t1, postMs: t3 - t2, chunks: logits.chunks, frames } })
  } catch (error) {
    send({ t: 'error', id: job.id, message: error instanceof Error ? error.message : String(error) })
  }
}

let chain: Promise<void> = Promise.resolve()

port?.on('message', (msg: BeatWorkerIn) => {
  if (msg.t === 'dispose') {
    void enginePromise?.then((e) => e.session.release()).catch(() => undefined)
    enginePromise = null
    return
  }
  if (msg.t === 'beat') chain = chain.then(() => runBeat(msg))
})
