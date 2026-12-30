/**
 * CLAP 独立推理进程：Xenova/larger_clap_general 的 audio_model.onnx / text_model.onnx，CPU 跑。
 *
 * 为什么不在主线程跑：onnxruntime-node 的 session.run 是同步的原生调用，一条音频要零点几秒，几百条就是几分钟主进程卡住。
 * 为什么用 CPU：CLAP 不大（音频 282 MB、文字 502 MB），CPU 一条零点几秒够用，不占显存，不和配音 / 出图 / 对话模型抢。
 *
 * 模型路径由主进程传进来，按字节读进来再建会话（路径里有中文时原生库不一定认）。
 * 音频和文字会话分别懒建：只搜索时不用加载音频那份，只建索引时不用加载文字那份。
 */
import { readFileSync } from 'node:fs'
import { parentPort, workerData } from 'node:worker_threads'
import type { InferenceSession, Tensor } from 'onnxruntime-node'
import { CLAP_FRAMES, CLAP_N_MELS } from './clapDsp'
import { createClapTokenizer, type ClapTokenizer } from './clapTokenizer'
import type { ClapAudioJob, ClapTextJob, ClapWorkerData, ClapWorkerIn, ClapWorkerOut } from './clapProtocol'

const port = parentPort
// 桌面应用隔离 ONNX 的原生模块。离线 Node 测试仍复用同一入口。
const ipc = port ? undefined : process.parentPort
let config = workerData as ClapWorkerData

function send(msg: ClapWorkerOut, transfer?: ArrayBuffer[]): void {
  if (ipc) ipc.postMessage(msg)
  else port?.postMessage(msg, transfer)
}

type Ort = typeof import('onnxruntime-node')
type Engine = { ort: Ort; session: InferenceSession }
const engines: Partial<Record<'audio' | 'text', Promise<Engine>>> = {}
let tokenizer: ClapTokenizer | null = null

function engine(which: 'audio' | 'text'): Promise<Engine> {
  let p = engines[which]
  if (!p) {
    const startedAt = Date.now()
    p = (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ort = require('onnxruntime-node') as Ort
      const options: InferenceSession.SessionOptions = {
        executionProviders: ['cpu'],
        intraOpNumThreads: Math.max(1, config.threads),
        interOpNumThreads: 1,
        logSeverityLevel: 3
      }
      const file = which === 'audio' ? config.audioModel : config.textModel
      const session = await ort.InferenceSession.create(new Uint8Array(readFileSync(file)), options)
      send({ t: 'ready', which, ms: Date.now() - startedAt, input: session.inputNames.join(','), output: session.outputNames.join(',') })
      return { ort, session }
    })()
    p.catch(() => {
      delete engines[which]
    })
    engines[which] = p
  }
  return p
}

function normalizeRows(data: Float32Array, dim: number): Float32Array {
  const out = new Float32Array(data.length)
  for (let r = 0; r < data.length / dim; r += 1) {
    let s = 0
    for (let i = 0; i < dim; i += 1) s += data[r * dim + i] ** 2
    const k = s > 0 ? 1 / Math.sqrt(s) : 0
    for (let i = 0; i < dim; i += 1) out[r * dim + i] = data[r * dim + i] * k
  }
  return out
}

function pickOutput(session: InferenceSession, result: Record<string, Tensor>, want: string): Tensor {
  const name = session.outputNames.includes(want) ? want : ''
  if (!name) throw new Error(`模型输出里没有 ${want}：${session.outputNames.join(',')}`)
  return result[name]
}

async function runAudio(job: ClapAudioJob): Promise<void> {
  const started = Date.now()
  try {
    const e = await engine('audio')
    if (!e.session.inputNames.includes('input_features')) throw new Error(`音频模型的输入不是 input_features：${e.session.inputNames.join(',')}`)
    if (job.features.length !== CLAP_FRAMES * CLAP_N_MELS) throw new Error(`特征长度不对：${job.features.length}`)
    const feeds: Record<string, Tensor> = { input_features: new e.ort.Tensor('float32', job.features, [1, 1, CLAP_FRAMES, CLAP_N_MELS]) }
    const result = (await e.session.run(feeds)) as Record<string, Tensor>
    const tensor = pickOutput(e.session, result, 'audio_embeds')
    const dim = Number(tensor.dims[tensor.dims.length - 1])
    const embeds = normalizeRows(tensor.data as Float32Array, dim)
    send({ t: 'done', id: job.id, embeds, dim, ms: Date.now() - started }, [embeds.buffer as ArrayBuffer])
  } catch (error) {
    send({ t: 'error', id: job.id, message: error instanceof Error ? error.message : String(error) })
  }
}

/**
 * 文字：Xenova 的 text_model.onnx 只有 input_ids 一个输入（没有 attention_mask），补了 <pad> 的位置也会被看进去，
 * 向量就变了（对齐脚本实测：补齐后和单条的余弦只有 0.37）。所以一批里按 token 个数分组，同长的一起跑，不补齐。
 */
async function runText(job: ClapTextJob): Promise<void> {
  const started = Date.now()
  try {
    const e = await engine('text')
    const names = e.session.inputNames
    if (!names.includes('input_ids')) throw new Error(`文字模型的输入不是 input_ids：${names.join(',')}`)
    if (!tokenizer) tokenizer = createClapTokenizer(readFileSync(config.vocab, 'utf8'), readFileSync(config.merges, 'utf8'))
    const rows = job.texts.map((t) => tokenizer!.encode(t))
    const groups = new Map<number, number[]>()
    rows.forEach((row, i) => groups.set(row.length, [...(groups.get(row.length) ?? []), i]))
    let dim = 0
    let embeds = new Float32Array(0)
    for (const [length, members] of groups) {
      const ids = BigInt64Array.from(members.flatMap((i) => rows[i]), (v) => BigInt(v))
      const dims = [members.length, length]
      const feeds: Record<string, Tensor> = { input_ids: new e.ort.Tensor('int64', ids, dims) }
      if (names.includes('attention_mask')) feeds.attention_mask = new e.ort.Tensor('int64', new BigInt64Array(ids.length).fill(1n), dims)
      const result = (await e.session.run(feeds)) as Record<string, Tensor>
      const tensor = pickOutput(e.session, result, 'text_embeds')
      const d = Number(tensor.dims[tensor.dims.length - 1])
      if (!dim) {
        dim = d
        embeds = new Float32Array(rows.length * dim)
      }
      const part = normalizeRows(tensor.data as Float32Array, d)
      members.forEach((row, k) => embeds.set(part.subarray(k * d, (k + 1) * d), row * d))
    }
    send({ t: 'done', id: job.id, embeds, dim, ms: Date.now() - started }, [embeds.buffer as ArrayBuffer])
  } catch (error) {
    send({ t: 'error', id: job.id, message: error instanceof Error ? error.message : String(error) })
  }
}

let chain: Promise<void> = Promise.resolve()
let disposing = false

async function dispose(): Promise<void> {
  // session.run 可能仍在原生代码中执行。必须等运行中的任务返回再释放，排队的任务直接跳过。
  await chain.catch(() => undefined)
  tokenizer = null
  const sessions = await Promise.allSettled(Object.values(engines))
  const releases = await Promise.allSettled(sessions.flatMap(result =>
    result.status === 'fulfilled' ? [result.value.session.release()] : []
  ))
  const failed = releases.find(result => result.status === 'rejected')
  if (failed) throw failed.reason
}

function receive(msg: ClapWorkerIn): void {
  if (disposing) return
  if (msg.t === 'init') {
    config = msg.config
    return
  }
  if (msg.t === 'dispose') {
    disposing = true
    void dispose().catch(error => {
      process.exitCode = 1
      send({ t: 'log', level: 'warn', message: '释放 CLAP 模型失败', data: { detail: String(error) } })
    }).finally(() => {
      port?.close()
      if (ipc) process.exit()
    })
    return
  }
  chain = chain.then(async () => {
    if (disposing) return
    if (msg.t === 'audio') await runAudio(msg)
    else await runText(msg)
  })
}

port?.on('message', receive)
ipc?.on('message', event => receive(event.data))
