/**
 * 软件教程的录制底座（宣传展示 风格47 的 AI 演示、实验功能「教程录屏」的后期放大模式共用）：
 *
 * - 原样录本窗口的内容区（不在录的时候放大：放大、平移、光标、波纹全在后期按轨迹做，能改、能重做，字也更清楚）；
 * - 同时记一份「录屏轨迹」（TutTrack）：光标怎么走、在哪点了、按了什么键、讲到哪一步、哪里要高亮、哪段被整屏卡片盖着，
 *   还有每一次操作看的是哪块（镜头规划用）。坐标都是内容区里的比例（= 页面视口的比例），时间是录屏的秒。
 *
 * 复用「教程录屏」的主进程接口：tutorialPrepare 拿本窗口的录制源（同时开浮动控制条、推鼠标位置和内容区大小），
 * tutorialBegin / Chunk / Finish 分块写盘、结束时重封装。
 */
import type { TutCursorSeg, TutFocus, TutHighlight, TutStep, TutTrack } from '@kb/preview-engine'
import { previewLog } from '@kb/preview-engine'
import { preferDetail, requireOriginalPreview, tutorialBitrate, tutorialSize, type TutorialQuality } from './tutorialResolution'

type Cursor = { x: number; y: number; inside: boolean; frameW: number; frameH: number; contentW: number; contentH: number }
type Rect = { x: number; y: number; w: number; h: number }

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const r3 = (v: number): number => Math.round(v * 1000) / 1000
const r4 = (v: number): number => Math.round(v * 10000) / 10000

// ── 轨迹 ─────────────────────────────────────────────────────────────

export class TrackLog {
  cur: TutCursorSeg[] = []
  pts: number[] = []
  clk: Array<[number, number, number, number]> = []
  hold: Array<[number, number]> = []
  keys: Array<[number, string]> = []
  hl: TutHighlight[] = []
  steps: TutStep[] = []
  cards: Array<[number, number]> = []
  pick: NonNullable<TutTrack['pick']> = []
  drag: NonNullable<TutTrack['drag']> = []
  focus: TutFocus[] = []
  /** 打字（音效用）：[t0, t1] */
  typing: Array<[number, number]> = []
  lessons: string[] = []
  /** 这一集从第几课开始（系列） */
  lesson0 = 1

  toTrack(o: { w: number; h: number; dur: number; cam: TutTrack['cam']; synthetic: boolean }): TutTrack {
    const seg = (s: TutCursorSeg): TutCursorSeg => ({ t0: r3(s.t0), t1: r3(s.t1), x0: r4(s.x0), y0: r4(s.y0), x1: r4(s.x1), y1: r4(s.y1), bx: r4(s.bx), by: r4(s.by), ...(s.e ? { e: s.e } : {}) })
    return {
      v: 1,
      w: o.w,
      h: o.h,
      dur: r3(o.dur),
      cam: o.cam,
      ...(o.synthetic ? { cur: this.cur.map(seg) } : { pts: this.pts.map((v, i) => (i % 3 === 0 ? r3(v) : r4(v))) }),
      clk: this.clk.map(([t, x, y, k]) => [r3(t), r4(x), r4(y), k]),
      ...(this.hold.length ? { hold: this.hold.map(([a, b]) => [r3(a), r3(b)] as [number, number]) } : {}),
      ...(this.keys.length ? { keys: this.keys.map(([t, k]) => [r3(t), k] as [number, string]) } : {}),
      ...(this.hl.length ? { hl: this.hl.map((h) => ({ ...h, t0: r3(h.t0), t1: r3(h.t1), x: r4(h.x), y: r4(h.y), w: r4(h.w), h: r4(h.h) })) } : {}),
      ...(this.steps.length ? { steps: this.steps.map((s) => ({ ...s, t0: r3(s.t0), t1: r3(s.t1) })) } : {}),
      ...(this.cards.length ? { cards: this.cards.map(([a, b]) => [r3(a), r3(b)] as [number, number]) } : {}),
      ...(this.pick.length ? { pick: this.pick } : {}),
      ...(this.drag.length ? { drag: this.drag } : {}),
      ...(this.lessons.length ? { lessons: this.lessons } : {}),
      ...(this.lesson0 > 1 ? { lesson0: this.lesson0 } : {})
    }
  }
}

/** 元素在内容区里的比例框（页面视口 = 内容区） */
export function fracRect(el: Element): Rect {
  const r = el.getBoundingClientRect()
  const W = Math.max(1, window.innerWidth)
  const H = Math.max(1, window.innerHeight)
  return { x: clamp(r.left / W, 0, 1), y: clamp(r.top / H, 0, 1), w: clamp(r.width / W, 0, 1), h: clamp(r.height / H, 0, 1) }
}

// ── 录制 ─────────────────────────────────────────────────────────────

export type TutRecording = { path: string; w: number; h: number; dur: number }

function pickMime(audio = false): string {
  const list = audio ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  return list.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ?? 'video/webm'
}

/**
 * 录本窗口的内容区（原样，不放大）。start 之后 now() 是录屏的秒；stop 返回文件和画面大小。
 * 浮动控制条上点停止 / 取消会调 onCommand（由调用方决定怎么收尾）。
 */
export class TutRecorder {
  private capture: MediaStream | null = null
  private video: HTMLVideoElement | null = null
  private canvas: HTMLCanvasElement | null = null
  private ctx: CanvasRenderingContext2D | null = null
  private recorder: MediaRecorder | null = null
  private fileId = ''
  private queue: Promise<void> = Promise.resolve()
  private timer = 0
  private cursor: Cursor | null = null
  private unsub: Array<() => void> = []
  private startedAt = 0
  private tick = 0
  private samples = 0
  /** 一整片纯色的抽样次数（窗口被藏起来 / 最小化时录到的就是这样，常常只有第一帧是对的） */
  private blank = 0
  private probe: CanvasRenderingContext2D | null = null
  /** 手动录屏：每一帧顺手记下鼠标（主进程推来的位置） */
  onFrame: ((t: number, cursor: Cursor | null) => void) | null = null

  private pausedAt = 0
  private pausedMs = 0
  private barTimer = 0

  /**
   * audio：一起录进去的声音（麦克风）；countdown：开录前在浮动条上倒数几秒
   */
  constructor(private readonly opts: { name: string; fps?: number; quality?: TutorialQuality; audio?: MediaStreamTrack | null; countdown?: number; onCommand?: (cmd: 'pause' | 'resume' | 'stop' | 'cancel') => void }) { }

  /** 录屏的秒（暂停的那段不算） */
  now(): number {
    if (!this.startedAt) return 0
    return ((this.pausedAt || performance.now()) - this.startedAt - this.pausedMs) / 1000
  }

  get paused(): boolean {
    return this.pausedAt > 0
  }

  pause(): void {
    if (!this.startedAt || this.pausedAt) return
    if (this.recorder?.state === 'recording') this.recorder.pause()
    this.pausedAt = performance.now()
    void window.desktop.tutorialStatus({ phase: 'paused', elapsedMs: this.now() * 1000 }).catch(() => undefined)
  }

  resume(): void {
    if (!this.pausedAt) return
    this.pausedMs += performance.now() - this.pausedAt
    this.pausedAt = 0
    if (this.recorder?.state === 'paused') this.recorder.resume()
    void window.desktop.tutorialStatus({ phase: 'recording', elapsedMs: this.now() * 1000 }).catch(() => undefined)
  }

  private crop(): Rect {
    const v = this.video
    if (!v) return { x: 0, y: 0, w: 2, h: 2 }
    const vw = v.videoWidth
    const vh = v.videoHeight
    const c = this.cursor
    if (!c || c.contentW <= 0) return { x: 0, y: 0, w: vw, h: vh }
    // 录到的可能带系统标题栏：内容区在底下，左右铺满
    const s = vw / c.contentW
    const h = Math.min(vh, Math.round(c.contentH * s))
    return { x: 0, y: vh - h, w: vw, h }
  }

  private draw(): void {
    const { video, canvas, ctx } = this
    if (!video || !canvas || !ctx || !video.videoWidth) return
    const r = this.crop()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(video, r.x, r.y, r.w, r.h, 0, 0, canvas.width, canvas.height)
    if (this.startedAt && !this.pausedAt) this.onFrame?.(this.now(), this.cursor)
    if (this.tick++ % 15 === 0) this.sample()
  }

  /** 检查真实采集帧里的节目监视器；只看中央区域，避免把周围工具栏算成画面。 */
  monitorHasImage(el: Element): boolean {
    if (!this.canvas || !this.probe || !window.innerWidth || !window.innerHeight) return false
    const b = el.getBoundingClientRect()
    const sx = this.canvas.width / window.innerWidth, sy = this.canvas.height / window.innerHeight
    if (b.width < 8 || b.height < 8) return false
    try {
      this.probe.drawImage(this.canvas, (b.left + b.width * .12) * sx, (b.top + b.height * .12) * sy,
        b.width * .76 * sx, b.height * .76 * sy, 0, 0, 48, 27)
      const pixels = this.probe.getImageData(0, 0, 48, 27).data
      let light = 0, dark = 0
      for (let i = 0; i < pixels.length; i += 4) {
        const value = ((pixels[i] ?? 0) + (pixels[i+1] ?? 0) + (pixels[i+2] ?? 0)) / 3
        if (value > 75) light++
        if (value < 210) dark++
      }
      return light > 12 && dark > 12
    } catch {
      return false
    }
  }

  /** 画面体检：录到的一直是一整片纯色（窗口最小化 / 被挡住 / 锁屏）就当没录成 */
  private sample(): void {
    try {
      if (!this.probe) {
        const c = document.createElement('canvas')
        c.width = 48
        c.height = 27
        this.probe = c.getContext('2d', { willReadFrequently: true })
      }
      if (!this.probe || !this.canvas) return
      this.probe.drawImage(this.canvas, 0, 0, 48, 27)
      const d = this.probe.getImageData(0, 0, 48, 27).data
      let lo = 255
      let hi = 0
      for (let i = 0; i < d.length; i += 4) {
        const y = 0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0)
        if (y < lo) lo = y
        if (y > hi) hi = y
      }
      this.samples += 1
      if (hi - lo < 8) this.blank += 1
    } catch {
      // 读不了像素就不体检
    }
  }

  async start(): Promise<void> {
    const fps = this.opts.fps === 60 ? 60 : 30
    const prep = await window.desktop.tutorialPrepare('window')
    if (!prep.ok) throw new Error(prep.message || '拿不到录制源')
    this.unsub.push(
      requireOriginalPreview(),
      window.desktop.onTutorialCursor((c) => {
        this.cursor = c
      }),
      window.desktop.onTutorialCommand((cmd) => this.opts.onCommand?.(cmd))
    )
    this.capture = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: prep.sourceId, maxFrameRate: fps, maxWidth: 3840, maxHeight: 2160 } }
    } as unknown as MediaStreamConstraints)
    preferDetail(this.capture)
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.srcObject = this.capture
    await video.play()
    for (let i = 0; i < 100 && !video.videoWidth; i += 1) await sleep(20)
    if (!video.videoWidth) throw new Error('录制画面一直没出来')
    this.video = video
    for (let i = 0; i < 25 && !this.cursor; i += 1) await sleep(20)
    const r = this.crop()
    const size = tutorialSize(r.w, r.h, this.opts.quality)
    const canvas = document.createElement('canvas')
    canvas.width = size.w
    canvas.height = size.h
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('画布建不出来')
    this.canvas = canvas
    this.ctx = ctx
    // 倒数（显示在浮动条上；这时候已经在画，开录那一刻第一帧是好的）
    this.timer = window.setInterval(() => this.draw(), Math.round(1000 / fps))
    for (let n = Math.round(this.opts.countdown ?? 0); n > 0; n -= 1) {
      void window.desktop.tutorialStatus({ phase: 'countdown', elapsedMs: 0, countdown: n }).catch(() => undefined)
      await sleep(1000)
    }
    const begun = await window.desktop.tutorialBegin(`${this.opts.name}-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`)
    if (!begun.ok) throw new Error(begun.message)
    this.fileId = begun.id
    // 界面录像字多、边多：码率给足
    const bitrate = tutorialBitrate(canvas.width, canvas.height, fps)
    const audio = this.opts.audio ?? null
    const stream = new MediaStream([...canvas.captureStream(fps).getVideoTracks(), ...(audio ? [audio] : [])])
    preferDetail(stream)
    const recorder = new MediaRecorder(stream, { mimeType: pickMime(Boolean(audio)), videoBitsPerSecond: bitrate, ...(audio ? { audioBitsPerSecond: 160_000 } : {}) })
    recorder.ondataavailable = (event) => {
      if (!event.data?.size) return
      const blob = event.data
      this.queue = this.queue
        .then(async () => {
          await window.desktop.tutorialChunk(this.fileId, new Uint8Array(await blob.arrayBuffer()))
        })
        .catch((error: unknown) => previewLog.warn('agent', '教程录屏写盘出错', { message: error instanceof Error ? error.message : String(error) }))
    }
    this.recorder = recorder
    recorder.start(1000)
    this.startedAt = performance.now()
    void window.desktop.tutorialStatus({ phase: 'recording', elapsedMs: 0 }).catch(() => undefined)
    this.barTimer = window.setInterval(() => {
      void window.desktop.tutorialStatus({ phase: this.pausedAt ? 'paused' : 'recording', elapsedMs: Math.round(this.now() * 1000) }).catch(() => undefined)
    }, 500)
    previewLog.info('agent', '教程录屏开始', { 采集: `${video.videoWidth}x${video.videoHeight}`, 裁剪: `${r.w}x${r.h}`, bitrate, 画布: `${canvas.width}x${canvas.height}`, fps })
  }

  size(): { w: number; h: number } {
    return { w: this.canvas?.width ?? 1920, h: this.canvas?.height ?? 1080 }
  }

  private async stopRecorder(): Promise<void> {
    const rec = this.recorder
    if (!rec) return
    await new Promise<void>((resolve) => {
      if (rec.state === 'inactive') return resolve()
      rec.addEventListener('stop', () => resolve(), { once: true })
      try {
        rec.stop()
      } catch {
        resolve()
      }
    })
    await this.queue
  }

  private async teardown(): Promise<void> {
    window.clearInterval(this.timer)
    window.clearInterval(this.barTimer)
    for (const u of this.unsub) u()
    this.unsub = []
    this.recorder?.stream.getVideoTracks().forEach(t => t.stop())
    this.capture?.getTracks().forEach((t) => t.stop())
    if (this.video) this.video.srcObject = null
    await window.desktop.tutorialEnd().catch(() => undefined)
  }

  async stop(): Promise<TutRecording> {
    const dur = this.now()
    await this.stopRecorder()
    const { w, h } = this.size()
    await this.teardown()
    if (this.samples >= 3 && this.blank / this.samples > 0.5) {
      await window.desktop.tutorialCancelFile(this.fileId).catch(() => false)
      throw new Error('录到的画面大半是一整片纯色（软件窗口被最小化、被藏起来，或者屏幕关了 / 锁屏时会这样）：把软件窗口放在前台、屏幕亮着再录一次')
    }
    const r = await window.desktop.tutorialFinish(this.fileId)
    if (!r.ok || !r.path) throw new Error(`录屏没保存成：${r.message}`)
    return { path: r.path, w, h, dur }
  }

  async cancel(): Promise<void> {
    await this.stopRecorder()
    await this.teardown()
    if (this.fileId) await window.desktop.tutorialCancelFile(this.fileId).catch(() => false)
  }
}
