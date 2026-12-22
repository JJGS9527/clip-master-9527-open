/**
 * 深度图推理线程（主进程里的 worker_threads）：Depth Anything V2 Small，一张图 → 8 位近度图。
 *
 * 为什么不在主线程跑：onnxruntime-node 的 session.run 是同步的原生调用，一张 518 的图要一两秒，
 * 十几张照片就是十几秒主进程卡住 —— 窗口拖不动、IPC 全堵（预览读素材的 kb-media 也走主进程）。
 *
 * 这里碰不到 Electron：模型路径由主线程传进来，按字节读进来再建会话（路径里有中文时原生库不一定认）。
 *
 * 近度的算法在 depthNearness.ts（和 shared/depthMap.ts、预览引擎 growLayers.ts 的说明一致）：
 * 输入短边 518、长边不超过 1036，两边取 14 的倍数，ImageNet 归一；输出相对逆深度（大 = 近，天空 ≈ 0），
 * 重采样到 outW × outH，再按照片里的线贴齐（深度的跳变落在照片的边上，一个物体内部是一个平滑的面），
 * 最后按 99.5% 分位归一后取 log，最远的 3% 以下记 0，最近 255。
 */
import { readFileSync } from 'node:fs'
import { parentPort, workerData } from 'node:worker_threads'
import type { InferenceSession, Tensor } from 'onnxruntime-node'
import { modelSize, nearnessFromDepth, toTensorData } from './depthNearness'
import type { DepthJob, DepthWorkerData, DepthWorkerIn, DepthWorkerOut } from './depthProtocol'

const port = parentPort
const config = workerData as DepthWorkerData

function send(msg: DepthWorkerOut, transfer?: ArrayBuffer[]): void {
  port?.postMessage(msg, transfer)
}

type Ort = typeof import('onnxruntime-node')
type Engine = { ort: Ort; session: InferenceSession }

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
      send({ t: 'ready', ms: Date.now() - startedAt, input: session.inputNames.join(','), output: session.outputNames.join(',') })
      return { ort, session }
    })()
    enginePromise.catch(() => {
      enginePromise = null
    })
  }
  return enginePromise
}

async function runDepth(job: DepthJob): Promise<void> {
  const started = Date.now()
  try {
    const e = await engine()
    const { mw, mh } = modelSize(job.w, job.h)
    const input = new e.ort.Tensor('float32', toTensorData(job.rgba, job.w, job.h, mw, mh), [1, 3, mh, mw])
    const name = e.session.inputNames[0] ?? 'pixel_values'
    const result = (await e.session.run({ [name]: input })) as Record<string, Tensor>
    const outName = e.session.outputNames.includes('predicted_depth') ? 'predicted_depth' : e.session.outputNames[0]
    const tensor = result[outName]
    const data = tensor?.data as Float32Array | undefined
    if (!data || data.length < mw * mh) throw new Error(`模型输出不对：${outName} ${tensor?.dims?.join('x') ?? '?'}`)
    // 多出来的维度（[1, H, W] / [1, 1, H, W]）取最后一面
    const plane = data.length === mw * mh ? data : data.subarray(data.length - mw * mh)
    const inferMs = Date.now() - started
    const { near, snap } = nearnessFromDepth(plane, mw, mh, job.outW, job.outH, { rgba: job.rgba, w: job.w, h: job.h })
    send({ t: 'done', id: job.id, near, ms: Date.now() - started, inferMs, modelW: mw, modelH: mh, snap }, [near.buffer as ArrayBuffer])
  } catch (error) {
    send({ t: 'error', id: job.id, message: error instanceof Error ? error.message : String(error) })
  }
}

let chain: Promise<void> = Promise.resolve()

port?.on('message', (msg: DepthWorkerIn) => {
  if (msg.t === 'dispose') {
    void enginePromise?.then((e) => e.session.release()).catch(() => undefined)
    enginePromise = null
    return
  }
  if (msg.t === 'depth') chain = chain.then(() => runDepth(msg))
})
