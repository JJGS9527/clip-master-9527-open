// onnxruntime-node queues native synchronous work with setImmediate.
// Run the model out of process so playback, cancellation and file IPC remain live.
import { basename } from 'node:path'
import type { InferenceSession } from 'onnxruntime-node'
import type { MatteReply, MatteRequest } from './protocol'

const port = process.parentPort
let session: InferenceSession | undefined
function reply(message: MatteReply) {
  port.postMessage(message)
}

function firstTensor(output: Record<string, { data: Float32Array | number[]; dims?: readonly number[] }>): Float32Array {
  const preferred = ['alphas', 'output', 'output_image', 'pha', 'matte', 'mask']
  const keys = Object.keys(output)
  const key = preferred.find((name) => keys.includes(name)) ?? keys[0]
  const raw = output[key]?.data
  if (!raw) throw new Error('模型没有输出遮罩')
  const data = raw instanceof Float32Array ? raw : Float32Array.from(raw)
  const dims = output[key]?.dims
  if (dims && dims.length >= 2) {
    const h = Number(dims[dims.length - 2])
    const w = Number(dims[dims.length - 1])
    const plane = h * w
    if (plane > 0 && data.length >= plane && data.length % plane === 0 && data.length > plane) {
      return data.subarray(data.length - plane)
    }
  }
  return data
}

async function handle(request: MatteRequest): Promise<void> {
  if (request.task === 'release') {
    await session?.release()
    session = undefined
    reply({task: 'release'})
    return
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ort = require('onnxruntime-node') as typeof import('onnxruntime-node')
  if (request.task === 'init') {
    const {modelPath, occlusion} = request
    const lite = /^birefnet-lite-fp16\.onnx$/i.test(basename(modelPath))
    session = await ort.InferenceSession.create(modelPath, {
      executionProviders: ['cpu'],
      // CPU constant folding takes minutes on the Lite FP16 graph. Avoid
      // retaining an additional arena of large feature maps between frames.
      ...(lite ? {graphOptimizationLevel: 'disabled', enableCpuMemArena: false,
        enableMemPattern: false, intraOpNumThreads: 3, interOpNumThreads: 1}
        : occlusion ? {intraOpNumThreads: 4, interOpNumThreads: 1} : {})
    })
    const input = session.inputMetadata?.[0]
    if (input?.isTensor && input.type !== 'float32') throw Error('抠像需要输入类型为 float32 的模型')
    reply({ task: 'init', shape: input?.isTensor ? Array.from(input.shape) : [],
      inputNames: Array.from(session.inputNames), outputNames: Array.from(session.outputNames) })
    return
  }
  if (!session) throw Error('抠像模型尚未加载')
  const tensor = new ort.Tensor('float32', request.rgb, [1,3,request.side,request.side])
  const output = await session.run({[session.inputNames[0] ?? 'input']: tensor})
  try {
    // Copy only the selected plane. ORT owns the backing buffer.
    const alpha = firstTensor(output as Record<string, { data: Float32Array | number[]; dims?: readonly number[] }>)
    reply({task: 'run', alpha: new Float32Array(alpha)})
  } finally {
    for (const item of Object.values(output)) item.dispose()
    tensor.dispose()
  }
}

port.on('message', event => {
  void handle(event.data as MatteRequest).catch((error: unknown) => reply({task: 'error', message: error instanceof Error ? error.message : String(error)}))
})
