import type { DouyinDownloadMode, DouyinDownloadRequest, DouyinDownloadResult } from '../../../shared/douyinDownload'

type Step = { id: string; index: number; total: number; result?: DouyinDownloadResult }

/** 每条使用原来的下载通道及其超时、取消、格式检查，整批不受单次 IPC 超时限制。 */
export async function runDouyinBatch(
  input: { ids: string[]; directory: string; profileId: string; mode: DouyinDownloadMode },
  signal: AbortSignal,
  download: (request: DouyinDownloadRequest) => Promise<DouyinDownloadResult>,
  onStep: (step: Step) => void,
  pause = 1000
) {
  const { ids, ...options } = input
  const queue = [...new Set(ids)]
  let completed = 0, failed = 0, stop = ''
  for (const [index, id] of queue.entries()) {
    if (signal.aborted) break
    const step = { id, index, total: queue.length }
    onStep(step)
    let result: DouyinDownloadResult
    try {
      result = await download({ ...options, links: ['https://www.douyin.com/video/' + id] })
    } catch (e) {
      result = { ok: false, message: e instanceof Error ? e.message : '下载通道不可用', stopBatch: true }
    }
    if (!result.ok && result.canceled) { stop = '已取消'; break }
    onStep({ ...step, result })
    if (result.ok) completed++
    else {
      failed++
      if (result.stopBatch) { stop = result.message; break }
    }
    if (index < queue.length - 1 && !signal.aborted && pause) {
      await new Promise<void>(resolve => {
        const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve() }
        const timer = setTimeout(done, pause)
        signal.addEventListener('abort', done, { once: true })
      })
    }
  }
  return { completed, failed, pending: queue.length - completed - failed, stop: stop || (signal.aborted ? '已停止' : '') }
}
