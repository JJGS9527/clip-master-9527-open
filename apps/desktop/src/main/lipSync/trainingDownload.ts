import { join } from 'node:path'
import { rm } from 'node:fs/promises'
import { downloadPackFile, fileComplete, sha256File } from './lipSyncDownload'
import { trainingPack } from './trainingPack'

export const downloadBytes = trainingPack.reduce((sum, f) => sum + f.bytes, 0)
export const installedBytes = trainingPack.reduce((sum, f) => sum + f.unpacked, 0)

export async function downloadTrainingPack(dir: string, signal: AbortSignal, report: (bytes: number, label: string) => void) {
  const transfer = { get cancelled() { return signal.aborted }, abort: signal }
  let have = 0
  for (const item of trainingPack) {
    signal.throwIfAborted()
    const f = { ...item, offset: 0 }
    const file = join(dir, f.name)
    const label = f.name.startsWith('python-') ? 'Python' : f.name.startsWith('torch-') ? 'PyTorch' : '训练依赖'
    if (!fileComplete(dir, f) || await sha256File(file) !== f.sha256) {
      await rm(file, { force: true })
      try {
        await downloadPackFile([f.url], dir, f, n => report(have + n, label), transfer, () => {}, 6,
          { chunk: 1024 * 1024, maxAttempts: 5 })
      } catch (err) {
        signal.throwIfAborted()
        throw Error(label + ' 下载或校验失败。检查网络和可用空间，再点开始即可续传。' +
          (err instanceof Error ? err.message.slice(-90) : ''))
      }
    }
    have += f.bytes
    report(have, label)
  }
}
