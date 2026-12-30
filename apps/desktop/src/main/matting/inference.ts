import { utilityProcess, type UtilityProcess } from 'electron'
import type { MatteRequest, MatteReply } from './protocol'
import workerEntry from './inferenceWorker?modulePath'

// The caller pulls a single frame at a time. A worker belongs to one job,
// so a cancelled or failed model cannot supply frames to the next one.
export class MatteInference {
  private readonly worker: UtilityProcess
  private pending?: { resolve: (reply: MatteReply) => void; reject: (error: Error) => void }
  private closed?: Error
  private readonly exit: Promise<void>
  private killed = false

  constructor() {
    // Native session creation cannot be interrupted safely by terminating a
    // Node thread. Isolate ORT so cancellation and OOM cannot kill the editor.
    this.worker = utilityProcess.fork(workerEntry, [], {serviceName: 'Video Matting'})
    this.exit = new Promise(resolve => this.worker.once('exit', () => resolve()))
    this.worker.on('message', (message: MatteReply) => {
      const current = this.pending
      this.pending = undefined
      if (message.task === 'error') current?.reject(new Error(message.message))
      else current?.resolve(message)
    })
    this.worker.on('error', type => this.fail(new Error('抠像进程错误 ' + type)))
    this.worker.on('exit', code => this.fail(new Error('抠像进程退出，退出码 ' + code)))
  }

  private fail(error: Error) {
    this.closed ??= error
    this.pending?.reject(error)
    this.pending = undefined
  }

  private async request(input: MatteRequest) {
    if (this.closed) throw this.closed
    if (this.pending) throw Error('请等待上一帧抠像完成')
    return new Promise<MatteReply>((resolve, reject) => {
      this.pending = {resolve, reject}
      try {
        this.worker.postMessage(input)
      } catch (e) {
        this.pending = undefined
        reject(e)
      }
    })
  }

  async open(modelPath: string, occlusion: boolean) {
    const info = await this.request({task:'init', modelPath, occlusion})
    if (info.task !== 'init') throw Error('无法获取抠像模型输入信息')
    return info
  }

  async run(rgb: Float32Array, side: number) {
    const result = await this.request({task:'run', rgb, side})
    if (result.task !== 'run') throw Error('未返回透明遮罩')
    return result.alpha
  }

  private stop() {
    if (!this.killed) {
      this.killed = true
      this.worker.kill()
    }
  }

  cancel() {
    this.fail(new Error('已取消抠像'))
    this.stop()
  }

  async release() {
    try {
      if (!this.closed) await this.request({task:'release'})
    } finally {
      this.stop()
      await this.exit
    }
  }
}
