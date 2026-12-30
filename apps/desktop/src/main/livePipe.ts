import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { idlePipe, liveSizes, type LivePipeMedia, type LivePipeState } from '../shared/livePipe'

type Pending = { kind: LivePipeMedia | 'ping'; done: (ok: boolean) => void; deadline: number }

// Only the main process knows the executable path. The renderer passes tightly
// bounded media buffers, never executable names, command lines or host pipe IDs.
export class LivePipe {
  private child?: ChildProcessWithoutNullStreams
  private status = idlePipe()
  private queue: Pending[] = []
  private pulse?: ReturnType<typeof setInterval>
  private lastFrame = 0
  private lastWrite = 0
  constructor(readonly executable: string) {}

  state(): LivePipeState {
    if (this.status.phase === 'sending' && Date.now() - this.lastFrame > 1500) this.status.phase = 'connected'
    return { ...this.status }
  }
  private flush() {
    for (const item of this.queue.splice(0)) item.done(false)
  }
  stop(message = '') {
    const child = this.child
    this.child = undefined
    if (this.pulse) clearInterval(this.pulse)
    this.pulse = undefined
    this.flush()
    child?.kill()
    this.status = idlePipe()
    if (message) this.status = { ...this.status, phase: 'error', message }
    return this.state()
  }
  start(): LivePipeState {
    if (this.child) return this.state()
    const cwd = dirname(this.executable)
    if (process.platform !== 'win32' || !existsSync(this.executable) || !existsSync(join(cwd, 'PipeSDK.dll')))
      return this.stop('缺少 Windows x64 伴侣插件，请先构建或安装 PipeSDK 组件。')
    const child = (this.child = spawn(this.executable, ['--relay'], { cwd, windowsHide: true, stdio: 'pipe' }))
    this.status = { ...idlePipe(), phase: 'waiting' }
    const fail = (why: string) => {
      if (this.child === child) this.stop(why)
    }
    child.stdin.on('error', () => fail('本地管道已断开，请重新连接。'))
    child.once('error', () => fail('无法启动伴侣插件，请检查组件是否齐全。'))
    child.once('exit', (code) =>
      fail(
        code === 10
          ? '另一导播台正在使用此通道。'
          : code === 15
            ? '伴侣已断开，已停止传输。'
            : '本地插件已退出，请重新连接。'
      )
    )
    child.stderr.resume()
    const lines = createInterface({ input: child.stdout })
    lines.on('line', (line) => {
      if (this.child !== child) return
      if (line === 'waiting') {
        this.flush()
        this.status.phase = 'waiting'
      } else if (line === 'connected') {
        this.status.phase = 'connected'
      } else if (line === 'ok' || line === 'dropped') {
        const item = this.queue.shift()
        if (!item) return fail('本地通道应答异常，请重新连接。')
        if (line === 'dropped') this.status.dropped++
        else if (item.kind === 'video') {
          this.lastFrame = Date.now()
          this.status.video++
          this.status.phase = 'sending'
        } else if (item.kind === 'audio') this.status.audio++
        item.done(line === 'ok')
      }
    })
    this.pulse = setInterval(() => {
      const now = Date.now()
      if (this.queue.length && this.queue[0]!.deadline < now) return fail('本地插件响应超时，已停止传输。')
      if (this.online && !this.queue.length && now - this.lastWrite > 400) void this.write('ping', 0, new Uint8Array())
    }, 300)
    return this.state()
  }
  private get online() {
    return this.status.phase === 'connected' || this.status.phase === 'sending'
  }
  send(kind: LivePipeMedia, n: number, bytes: Uint8Array): Promise<boolean> {
    if (!(bytes instanceof Uint8Array) || !Number.isInteger(n)) return Promise.resolve(false)
    const length = bytes.byteLength
    const valid =
      kind === 'video'
        ? liveSizes.includes(n) && length === n * ((n * 16) / 9) * 4
        : kind === 'audio'
          ? (n === 44100 || n === 48000) && length > 0 && length <= 16384 && length % 4 === 0
          : kind === 'clear' && !length && n === 0
    if (!valid || !this.online || !this.child) return Promise.resolve(false)
    // Chromium batches worklet messages on a busy renderer. Allow up to
    // 160 ms of audio, but never queue another full-size video frame.
    if (this.queue.filter((p) => p.kind === kind).length >= (kind === 'audio' ? 8 : 1)) {
      this.status.dropped++
      return Promise.resolve(false)
    }
    return this.write(kind, n, bytes)
  }
  private write(kind: Pending['kind'], n: number, bytes: Uint8Array) {
    const stream = this.child!.stdin
    const header = Buffer.alloc(12)
    header.writeUInt32LE({ ping: 0, audio: 1, video: 2, clear: 3 }[kind], 0)
    header.writeUInt32LE(n, 4)
    header.writeUInt32LE(bytes.byteLength, 8)
    this.lastWrite = Date.now()
    return new Promise<boolean>((done) => {
      this.queue.push({ kind, done, deadline: this.lastWrite + 2500 })
      stream.write(header)
      if (bytes.byteLength) stream.write(bytes)
    })
  }
}
