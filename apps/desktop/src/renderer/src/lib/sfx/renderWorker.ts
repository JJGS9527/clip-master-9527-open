/**
 * 音效渲染 Worker：把「逐样本合成」这件重活挪出主线程。
 * 一次渲染几十到几百毫秒，放在主线程上，音效面板一打开几十张缩略图同时渲，界面会卡成幻灯片。
 *
 * 不引 webworker 的类型库（和 DOM 类型库同时开会互相冲突），只描述用到的两个成员。
 */
import { renderPreset, type SfxRenderOptions } from './engine'
import type { SfxPreset } from './types'

type Job = { id: number; preset: SfxPreset; options: SfxRenderOptions }

type WorkerScope = {
  onmessage: ((event: MessageEvent<Job>) => void) | null
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

const scope = self as unknown as WorkerScope

scope.onmessage = (event) => {
  const { id, preset, options } = event.data
  try {
    const res = renderPreset(preset, options)
    scope.postMessage({ id, ok: true, res }, [res.l.buffer, res.r.buffer])
  } catch (error) {
    scope.postMessage({ id, ok: false, message: error instanceof Error ? error.message : String(error) })
  }
}
