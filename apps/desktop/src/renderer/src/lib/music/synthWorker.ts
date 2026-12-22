/**
 * 内置音色合成 Worker：把逐样本合成（钢琴一个根音几十个泛音 × 几秒）挪出主线程。
 * 和音效渲染 Worker（lib/sfx/renderWorker.ts）同一个写法：不引 webworker 类型库，只描述用到的两个成员。
 */
import { renderSynth, type SynthSpec } from './gmBank'

type Job = { id: number; spec: SynthSpec }

type WorkerScope = {
  onmessage: ((event: MessageEvent<Job>) => void) | null
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

const scope = self as unknown as WorkerScope

scope.onmessage = (event) => {
  const { id, spec } = event.data
  try {
    const data = renderSynth(spec)
    scope.postMessage({ id, ok: true, data }, [data.buffer])
  } catch (error) {
    scope.postMessage({ id, ok: false, message: error instanceof Error ? error.message : String(error) })
  }
}
