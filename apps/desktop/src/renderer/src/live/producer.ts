import { Activity, EditorCapture, WindowStream, crop, picture, type Picture } from './capture'
import { Director, defaults, fit, type Box, type Feed, type LiveAudio, type LiveSettings, type Shot } from './director'
import { Mixer } from './mixer'

export class Producer {
  readonly mixer: Mixer
  private edit: BroadcastChannel
  private out: BroadcastChannel
  private director = new Director()
  private activity = new Activity()
  private editor = new EditorCapture()
  private dialog?: { stream: WindowStream; rect: Box; crop: HTMLCanvasElement; at: number; time: number }
  private frame?: Feed
  private cfg = defaults
  private timer = 0
  private received = 0
  private outgoing = 0
  private lastAck = 0
  private active = false
  private closed = false
  private version = 0
  private lastStatus = ''
  private pipe = false
  private pipeAudio = false
  private sending = false
  private lastDelivery?: Promise<void>
  private pixels = new Uint8Array()
  private asyncRead = typeof VideoFrame !== 'undefined'
  private pipeError = ''
  private size = 540
  constructor(
    key: string,
    private canvas: HTMLCanvasElement,
    private onStatus: (status: Status) => void,
    private lost: () => void
  ) {
    this.mixer = new Mixer(canvas)
    this.edit = new BroadcastChannel('edit-' + key)
    this.out = new BroadcastChannel('program-' + key)
    this.edit.onmessage = ({ data }: MessageEvent<Feed | LiveAudio>) => {
      if (data.kind === 'pcm') {
        if (
          this.pipeAudio &&
          !this.cfg.privacy &&
          Date.now() - data.at < 180 &&
          performance.now() - this.received < 1000
        )
          void window.desktop.aiLiveMedia('audio', data.rate, data.bytes).catch(() => {})
        return
      }
      if (data.kind !== 'feed') return
      this.frame?.image?.close()
      this.frame = data
      this.received = performance.now()
      if (data.image) this.edit.postMessage({ kind: 'ack' })
    }
    this.out.onmessage = ({ data }) => {
      this.lastAck = performance.now()
      this.active = data !== 'closed'
      this.outgoing = 0
    }
    void this.editor.start()
    this.timer = window.setInterval(() => this.tick(), 1000 / 24)
  }
  set(value: LiveSettings) {
    if (value.privacy && this.dialog) {
      this.dialog.at = -Infinity
      this.dialog.time = -1
    }
    if (value.privacy !== this.cfg.privacy || value.source !== this.cfg.source) {
      this.version++
      this.out.postMessage('clear')
      if (this.pipe) void window.desktop.aiLiveMedia('clear', 0, new Uint8Array()).catch(() => {})
      if (value.privacy) this.director.cancel()
    }
    if (value.source !== 'window') this.release()
    if (value.mode !== this.cfg.mode) {
      if (value.mode === 'review') this.replay()
      else if (this.frame?.reviewing) this.cancel()
    }
    this.cfg = value
    this.edit.postMessage({ kind: 'settings', value })
  }
  useWindow(stream: WindowStream, rect: Box) {
    this.release()
    this.dialog = { stream, rect, crop: document.createElement('canvas'), at: -Infinity, time: -1 }
    this.activity = new Activity()
  }
  release() {
    this.dialog?.stream.close()
    this.dialog = undefined
  }
  replay() {
    this.edit.postMessage({ kind: 'review' })
  }
  cancel() {
    this.director.cancel()
    this.edit.postMessage({ kind: 'stopReview' })
  }
  pipeState(connected: boolean, audio: boolean, size: number) {
    if (connected !== this.pipe || this.size !== size) this.version++
    this.pipe = connected
    const enabled = connected && audio
    if (this.pipeAudio !== enabled) {
      this.pipeAudio = enabled
      this.edit.postMessage({ kind: 'pipeAudio', enabled })
    }
    if (!connected) this.pipeError = ''
    this.size = size
    const width = connected || this.active ? size : 540
    if (width !== this.canvas.width) this.mixer.resize(width)
  }
  private async sendProgram() {
    if (this.sending || !this.pipe) return
    this.sending = true
    try {
      const canvas = this.canvas
      const { width, height } = canvas
      const generation = this.version
      const captured = performance.now()
      // Avoid forcing the compositor to synchronously read back every frame.
      // A source change, mask or disconnect invalidates a pending GPU copy.
      if (this.asyncRead) {
        let frame: VideoFrame | undefined
        try {
          frame = new VideoFrame(canvas, { timestamp: Math.round(performance.now() * 1000) })
          if (this.pixels.length !== width * height * 4) this.pixels = new Uint8Array(width * height * 4)
          await frame.copyTo(this.pixels, { format: 'RGBA' })
        } catch {
          this.asyncRead = false
        } finally {
          frame?.close()
        }
      }
      // Overlap one GPU copy with delivery of the previous frame. No frame FIFO.
      await this.lastDelivery
      if (this.closed || !this.pipe || generation !== this.version || performance.now() - captured > 450) return
      if (!this.asyncRead) {
        const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height)
        this.pixels = new Uint8Array(data.buffer)
      }
      this.lastDelivery = window.desktop
        .aiLiveMedia('video', width, this.pixels)
        .then((accepted) => {
          if (this.version === generation) this.pipeError = accepted ? '' : '伴侣暂未接收此帧'
        })
        .catch(() => {
          if (this.version === generation) this.pipeError = '发送画面失败，请重新连接伴侣。'
        })
    } catch {
      this.pipeError = '无法读取节目画面，请检查素材并重新连接伴侣。'
    } finally {
      this.sending = false
    }
  }
  async output(width: number) {
    this.active = await window.desktop.aiLiveOutput(width)
    this.version++
    this.mixer.resize(width || (this.pipe ? this.size : 540))
    this.lastAck = performance.now()
    this.outgoing = 0
  }
  private chat(screen: Picture | undefined, feed: Feed | undefined) {
    if (this.cfg.privacy) return
    if (this.cfg.source === 'internal' && screen && feed?.chat) return crop(screen, feed.chat, feed.width, feed.height)
    if (this.cfg.source !== 'window' || !this.dialog) return
    // Windows 在对话静止时偶尔短暂 mute。只缓冲裁下来的消息，不存整窗；
    // 流结束或尺寸改变立即销毁，超时也不再展示旧消息。
    const dialog = this.dialog
    const { stream, rect, crop: buffer } = dialog
    const live = stream.current()
    const v = stream.video
    if (stream.ended || (v.videoWidth && (v.videoWidth !== stream.w || v.videoHeight !== stream.h))) {
      this.release()
      this.lost()
      return
    }
    if (live && dialog.time !== v.currentTime) {
      const x = Math.ceil(rect.x * stream.w),
        y = Math.ceil(rect.y * stream.h)
      const w = Math.floor((rect.x + rect.w) * stream.w) - x,
        h = Math.floor((rect.y + rect.h) * stream.h) - y
      if (w < 1 || h < 1) return
      if (buffer.width !== w || buffer.height !== h) {
        buffer.width = w
        buffer.height = h
      }
      buffer.getContext('2d')!.drawImage(v, x, y, w, h, 0, 0, w, h)
      dialog.time = v.currentTime
      dialog.at = performance.now()
    }
    if (!live && performance.now() - dialog.at > 3100) return
    return dialog.at === -Infinity ? undefined : picture(buffer, buffer.width, buffer.height)
  }
  private tick() {
    const now = performance.now()
    if (this.active && now - this.lastAck > 9000) this.active = false
    const data = now - this.received < 5500 ? this.frame : undefined
    const raw = this.editor.current(),
      cfg = this.cfg
    // Chromium 标签页可能在两侧或上下填黑。先对齐编辑器内容区，避免越靠边的片段偏移越大。
    const screen =
      raw && data && data.width && data.height && !this.editor.fallback
        ? { media: raw.media, rect: fit({ x: 0, y: 0, w: data.width, h: data.height }, raw.rect) }
        : raw
    const chat = this.chat(screen, data)
    if (this.activity.update(chat, now)) this.director.change(now)
    const shot = data ? this.director.tick(now, data, cfg, !!chat, () => this.replay()) : 'edit'
    this.mixer.draw(now, cfg, shot, data, screen, chat)
    if (this.pipe) void this.sendProgram()
    const status: Status = {
      shot,
      active: this.active,
      ready: !!screen && !!data,
      chat: !!chat,
      serial: data?.serial ?? 0,
      fallback: this.editor.fallback,
      error: this.pipeError || data?.error || '',
      reviewing: !!data?.reviewing,
      playing: !!data?.playing
    }
    const next = JSON.stringify(status)
    if (next !== this.lastStatus) {
      this.lastStatus = next
      this.onStatus(status)
    }
    if (!this.active || (this.outgoing && now - this.outgoing < 900)) return
    this.outgoing = now
    const version = this.version
    void createImageBitmap(this.canvas)
      .then((img) => {
        try {
          if (!this.closed && this.version === version) this.out.postMessage(img)
        } finally {
          img.close()
        }
      })
      .catch(() => {
        this.outgoing = 0
      })
  }
  close() {
    this.closed = true
    this.pipe = false
    this.pipeAudio = false
    clearInterval(this.timer)
    this.frame?.image?.close()
    this.editor.close()
    this.release()
    this.edit.close()
    this.out.close()
  }
}
export type Status = {
  shot: Shot
  active: boolean
  ready: boolean
  chat: boolean
  serial: number
  fallback: boolean
  error: string
  reviewing: boolean
  playing: boolean
}
