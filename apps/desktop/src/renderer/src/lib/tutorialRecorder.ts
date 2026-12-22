import { useSyncExternalStore } from 'react'
import { planTutCamera, TUT_WALLPAPERS } from '@kb/preview-engine'
import { getTimeline } from '@kb/project-schema'
import { useEditor } from '../store'
import { revealTimeline } from '../layout/flexLayout'
import { fracRect, TrackLog, TutRecorder } from './tutorialCapture'
import { nativeZoom, preferDetail, requireOriginalPreview, tutorialBitrate, tutorialSize, type TutorialQuality } from './tutorialResolution'
import { addTutTrack, importTutFile, placeTutMotion, playableRecording } from './tutorialTimeline'
import { markOpaque } from './timelineRecorder'

/**
 * 「教程（实验）」录屏：录软件界面（本窗口或本窗口所在的屏幕），画面跟着鼠标放大。
 *
 * 做法（参考 Recordly 的「自动放大 + 平滑光标」，只是这里边录边合成，录完就是成片）：
 * 1. 主进程给录制源 id（window.desktop.tutorialPrepare），同时每 16 毫秒推一次鼠标在录制画面里的比例坐标、
 *    打开一个浮动控制条（单独的小窗口，录本窗口时录不进去；录屏幕时开了防截屏）。
 * 2. getUserMedia 拿到桌面流，放进一个不显示的 video；每一帧按「虚拟摄像机」从里面裁一块画到画布上：
 *    摄像机的中心和放大倍数都是临界阻尼弹簧，跟着目标走，不抖、不过冲。
 *    - 目标中心：鼠标离开视野中间那一块（视野的 55%）才挪过去，小范围晃动不跟；
 *    - 目标倍数：auto = 点一下推近到 zoom 倍，holdSec 秒没再点 / 没按键就拉回 1 倍；always = 一直放大跟着鼠标；off = 不放大。
 *    再叠点击波纹、光标高亮圈。
 * 3. MediaRecorder 录画布（+ 麦克风 / 系统声音），每秒一块交给主进程写盘；勾了「保留原始录像」再录一份没放大的。
 * 4. 停止后主进程重封装（补时长和索引），这里把文件导进素材库。
 *
 * 方式 post（录完自动做后期，默认）：不在录的时候放大 —— 原样录本窗口的内容区（+ 麦克风），同时记下真实的鼠标轨迹、
 * 点击（点在哪个按钮上）、拖动、快捷键；停止后新建一条时间线：录屏 + 视频效果「软件教程镜头」（按点过的地方推近、平移、拉回）
 * + 动效「软件教程·画框与光标」（壁纸、圆角画框、点击波纹、光标光圈、按键提示）。放大的位置、倍数、壁纸都能在时间线上再改，
 * 和宣传展示 风格47（AI 自己演示）用同一套录制底座和元件（tutorialCapture.ts）。
 */

export type TutorialSource = 'window' | 'screen'
export type TutorialZoomMode = 'post' | 'auto' | 'always' | 'off'

export type TutorialOptions = {
  source: TutorialSource
  zoomMode: TutorialZoomMode
  /** 放大到几倍（1.2–3） */
  zoom: number
  /** 跟随有多「慢」：0 = 很跟手，1 = 很柔 */
  smooth: number
  /** auto：多少秒没点、没按键就拉回原大 */
  holdSec: number
  ripple: boolean
  halo: boolean
  mic: boolean
  micId: string
  systemAudio: boolean
  fps: 30 | 60
  quality: TutorialQuality
  postQuality?: TutorialQuality
  allowPostUpscale?: boolean
  keepRaw: boolean
  /** 成片另存一份 H.264 MP4（WebM 照样留着、照样进素材库；默认不转） */
  mp4: boolean
  /** 本窗口：只录内容区（不要系统标题栏） */
  cropTitle: boolean
  /** 开录前倒数几秒（0 = 不倒数） */
  countdown: number
  /** post：画框外的壁纸 */
  wallpaper: string
}

export const DEFAULT_TUTORIAL_OPTIONS: TutorialOptions = {
  source: 'window',
  zoomMode: 'post',
  zoom: 2,
  smooth: 0.5,
  holdSec: 2.5,
  ripple: true,
  halo: true,
  mic: false,
  micId: '',
  systemAudio: false,
  fps: 30,
  quality: '1080',
  postQuality: 'source',
  allowPostUpscale: false,
  keepRaw: false,
  mp4: false,
  cropTitle: true,
  countdown: 3,
  wallpaper: 'aurora'
}

const OPTIONS_KEY = 'kb.tutorial.options.v1'

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

export function loadTutorialOptions(): TutorialOptions {
  try {
    const raw = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? 'null') as Partial<TutorialOptions> | null
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_TUTORIAL_OPTIONS }
    const d = DEFAULT_TUTORIAL_OPTIONS
    const pick = <K extends keyof TutorialOptions>(key: K, ok: (v: unknown) => boolean): TutorialOptions[K] =>
      ok(raw[key]) ? (raw[key] as TutorialOptions[K]) : d[key]
    const bool = (v: unknown): boolean => typeof v === 'boolean'
    const num = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v)
    return {
      source: pick('source', (v) => v === 'window' || v === 'screen'),
      zoomMode: pick('zoomMode', (v) => v === 'post' || v === 'auto' || v === 'always' || v === 'off'),
      zoom: clamp(pick('zoom', num), 1.2, 3),
      smooth: clamp(pick('smooth', num), 0, 1),
      holdSec: clamp(pick('holdSec', num), 0.5, 10),
      ripple: pick('ripple', bool),
      halo: pick('halo', bool),
      mic: pick('mic', bool),
      micId: pick('micId', (v) => typeof v === 'string'),
      systemAudio: pick('systemAudio', bool),
      fps: pick('fps', (v) => v === 30 || v === 60),
      allowPostUpscale: pick('allowPostUpscale', bool),
      postQuality: pick('postQuality', (v) => v === 'source' || v === '1080' || v === '720'),
      quality: pick('quality', (v) => v === 'source' || v === '1080' || v === '720'),
      keepRaw: pick('keepRaw', bool),
      mp4: pick('mp4', bool),
      cropTitle: pick('cropTitle', bool),
      countdown: clamp(Math.round(pick('countdown', num)), 0, 10),
      wallpaper: pick('wallpaper', (v) => typeof v === 'string' && TUT_WALLPAPERS.some(([k]) => k === v))
    }
  } catch {
    return { ...DEFAULT_TUTORIAL_OPTIONS }
  }
}

export function saveTutorialOptions(options: TutorialOptions): void {
  try {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(options))
  } catch {
    // 存不下就算了，下次用默认值
  }
}

// ── 状态（对话框、菜单按钮订阅） ─────────────────────────────────────

export type TutorialPhase = 'idle' | 'starting' | 'countdown' | 'recording' | 'paused' | 'saving' | 'done' | 'error'
export type TutorialStatus = { phase: TutorialPhase; elapsedMs: number; message: string; saved: string[]; warnings: string[] }

let status: TutorialStatus = { phase: 'idle', elapsedMs: 0, message: '', saved: [], warnings: [] }
const listeners = new Set<() => void>()

function setStatus(patch: Partial<TutorialStatus>): void {
  status = { ...status, ...patch }
  for (const l of listeners) l()
  // 停止以后浮动条就关了：保存、转 MP4、完成 / 出错这几步写到底下的状态栏，不用打开面板也看得到
  if (patch.message && (status.phase === 'saving' || status.phase === 'done' || status.phase === 'error')) {
    useEditor.getState().setStatus(`教程录屏：${patch.message}`)
  }
}

function subscribeStatus(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTutorialStatus(): TutorialStatus {
  return useSyncExternalStore(subscribeStatus, () => status)
}

export function tutorialBusy(): boolean {
  return status.phase === 'starting' || status.phase === 'countdown' || status.phase === 'recording' || status.phase === 'paused' || status.phase === 'saving'
}

// ── 虚拟摄像机 ───────────────────────────────────────────────────────

type Cursor = { x: number; y: number; inside: boolean; frameW: number; frameH: number; contentW: number; contentH: number }
type Rect = { x: number; y: number; w: number; h: number }

/**
 * 跟随鼠标的摄像机。坐标都是录制画面里的比例（0..1），视野 = 以 (cx, cy) 为中心、边长 1 / z 的一块。
 * 中心和倍数各是一个临界阻尼弹簧（ω 由 smooth 定：0 → 18，1 → 4），dt 大时分几步积分，不会飞。
 */
class FollowCamera {
  cx = 0.5
  cy = 0.5
  z = 1
  private vx = 0
  private vy = 0
  private vz = 0
  private tx = 0.5
  private ty = 0.5
  private lastActive = -Infinity

  constructor(private readonly o: TutorialOptions) { }

  /** 点了一下 / 按了键：auto 模式推近（点击的话目标直接对准点的地方） */
  activity(now: number, at?: { x: number; y: number }): void {
    this.lastActive = now
    if (at) {
      this.tx = at.x
      this.ty = at.y
    }
  }

  private targetZoom(now: number): number {
    if (this.o.zoomMode === 'off') return 1
    if (this.o.zoomMode === 'always') return this.o.zoom
    return now - this.lastActive < this.o.holdSec * 1000 ? this.o.zoom : 1
  }

  step(dtSec: number, now: number, cur: { x: number; y: number } | null): void {
    const tz = this.targetZoom(now)
    if (cur) {
      // 鼠标离开视野中间那一块才挪（视野半宽的 55%），小范围晃动不跟
      const inner = (0.5 / Math.max(1, this.z)) * 0.55
      if (Math.abs(cur.x - this.cx) > inner || this.z < 1.02) this.tx = cur.x
      if (Math.abs(cur.y - this.cy) > inner || this.z < 1.02) this.ty = cur.y
    }
    const hz = 0.5 / Math.max(1, tz)
    const tx = clamp(this.tx, hz, 1 - hz)
    const ty = clamp(this.ty, hz, 1 - hz)
    const omega = 4 + (1 - clamp(this.o.smooth, 0, 1)) * 14
    const steps = Math.max(1, Math.ceil(dtSec / (1 / 120)))
    const h = Math.min(0.25, dtSec) / steps
    for (let i = 0; i < steps; i += 1) {
      this.vx += (omega * omega * (tx - this.cx) - 2 * omega * this.vx) * h
      this.vy += (omega * omega * (ty - this.cy) - 2 * omega * this.vy) * h
      this.vz += (omega * omega * (tz - this.z) - 2 * omega * this.vz) * h
      this.cx += this.vx * h
      this.cy += this.vy * h
      this.z += this.vz * h
    }
    if (this.z < 1) {
      this.z = 1
      this.vz = Math.max(0, this.vz)
    }
    const half = 0.5 / this.z
    this.cx = clamp(this.cx, half, 1 - half)
    this.cy = clamp(this.cy, half, 1 - half)
  }

  view(): Rect {
    const s = 1 / this.z
    return { x: this.cx - s / 2, y: this.cy - s / 2, w: s, h: s }
  }
}

// ── 一次录制 ─────────────────────────────────────────────────────────

type Track = { id: string; recorder: MediaRecorder; queue: Promise<void>; label: string }

type Session = {
  opts: TutorialOptions
  capture: MediaStream
  mic: MediaStream | null
  audioCtx: AudioContext | null
  video: HTMLVideoElement
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  cam: FollowCamera
  cursor: Cursor | null
  clicks: Array<{ x: number; y: number; t: number }>
  tracks: Track[]
  timer: number
  barTimer: number
  lastTick: number
  startedAt: number
  pausedAt: number
  pausedMs: number
  recording: boolean
  ending: boolean
  unsub: Array<() => void>
  onSaved: (paths: string[]) => Promise<string | void>
}

let session: Session | null = null

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function elapsed(s: Session): number {
  if (!s.recording) return 0
  const now = s.pausedAt ? s.pausedAt : performance.now()
  return Math.max(0, now - s.startedAt - s.pausedMs)
}

function pickMime(): string {
  const list = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  return list.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ?? 'video/webm'
}

/** 本窗口的内容区在录制画面里的位置（录到的可能带系统标题栏：内容区在底下，左右居中） */
function contentRect(video: HTMLVideoElement, cur: Cursor | null): Rect {
  const vw = video.videoWidth
  const vh = video.videoHeight
  if (!cur || cur.contentW <= 0) return { x: 0, y: 0, w: vw, h: vh }
  const s = vw / cur.contentW
  const h = Math.min(vh, Math.round(cur.contentH * s))
  return { x: 0, y: vh - h, w: vw, h }
}

function cropOf(s: Session): Rect {
  const full = { x: 0, y: 0, w: s.video.videoWidth, h: s.video.videoHeight }
  if (s.opts.source !== 'window' || !s.opts.cropTitle) return full
  return contentRect(s.video, s.cursor)
}

/** 鼠标（主进程推来的比例坐标）→ 裁剪框里的比例坐标 */
function cursorInCrop(s: Session, crop: Rect): { x: number; y: number } | null {
  const c = s.cursor
  if (!c || !c.inside) return null
  if (s.opts.source === 'screen') return { x: c.x, y: c.y }
  const area = contentRect(s.video, c)
  const px = area.x + c.x * area.w
  const py = area.y + c.y * area.h
  return { x: (px - crop.x) / Math.max(1, crop.w), y: (py - crop.y) / Math.max(1, crop.h) }
}

function outputSize(crop: Rect, quality: TutorialQuality): { w: number; h: number } {
  return tutorialSize(crop.w, crop.h, quality)
}

function draw(s: Session, now: number): void {
  const { ctx, canvas, video, cam, opts } = s
  const W = canvas.width
  const H = canvas.height
  if (!video.videoWidth || !video.videoHeight) return
  const crop = cropOf(s)
  const dt = s.lastTick ? (now - s.lastTick) / 1000 : 1 / opts.fps
  s.lastTick = now
  const cur = cursorInCrop(s, crop)
  cam.step(dt, now, cur)
  const v = cam.view()
  // 画布大小开录时定了；窗口中途变了大小就按比例放进去（留黑边）
  const k = Math.min(W / crop.w, H / crop.h)
  const dw = crop.w * k
  const dh = crop.h * k
  const dx = (W - dw) / 2
  const dy = (H - dh) / 2
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(video, crop.x + v.x * crop.w, crop.y + v.y * crop.h, v.w * crop.w, v.h * crop.h, dx, dy, dw, dh)
  const toCanvas = (p: { x: number; y: number }): { x: number; y: number } => ({ x: dx + ((p.x - v.x) / v.w) * dw, y: dy + ((p.y - v.y) / v.h) * dh })
  const unit = Math.min(dw, dh) * Math.sqrt(cam.z)
  if (opts.halo && cur) {
    const p = toCanvas(cur)
    ctx.beginPath()
    ctx.arc(p.x, p.y, unit * 0.022, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255, 214, 10, 0.22)'
    ctx.fill()
    ctx.lineWidth = Math.max(1.5, unit * 0.0025)
    ctx.strokeStyle = 'rgba(255, 214, 10, 0.75)'
    ctx.stroke()
  }
  if (opts.ripple) {
    s.clicks = s.clicks.filter((c) => now - c.t < 550)
    for (const c of s.clicks) {
      const u = (now - c.t) / 550
      const p = toCanvas({ x: (c.x * s.video.videoWidth - crop.x) / crop.w, y: (c.y * s.video.videoHeight - crop.y) / crop.h })
      ctx.beginPath()
      ctx.arc(p.x, p.y, unit * (0.012 + 0.05 * (1 - (1 - u) ** 2)), 0, Math.PI * 2)
      ctx.lineWidth = Math.max(2, unit * 0.005) * (1 - u * 0.6)
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.9 * (1 - u)).toFixed(3)})`
      ctx.stroke()
      ctx.strokeStyle = `rgba(59, 130, 246, ${(0.7 * (1 - u)).toFixed(3)})`
      ctx.lineWidth *= 0.5
      ctx.stroke()
    }
  }
}

/** 点击：记下位置（录制画面的像素比例，跟裁剪无关），auto 模式推近 */
function onPointerDown(event: PointerEvent): void {
  const s = session
  if (!s || s.ending) return
  const now = performance.now()
  let at: { x: number; y: number } | null = null
  if (s.opts.source === 'window') {
    // 录本窗口：用事件自己的位置（比主进程推来的准）
    const area = contentRect(s.video, s.cursor)
    const nx = event.clientX / Math.max(1, window.innerWidth)
    const ny = event.clientY / Math.max(1, window.innerHeight)
    at = { x: (area.x + nx * area.w) / Math.max(1, s.video.videoWidth), y: (area.y + ny * area.h) / Math.max(1, s.video.videoHeight) }
  } else if (s.cursor?.inside) at = { x: s.cursor.x, y: s.cursor.y }
  if (!at) return
  s.clicks.push({ ...at, t: now })
  const crop = cropOf(s)
  s.cam.activity(now, { x: (at.x * s.video.videoWidth - crop.x) / Math.max(1, crop.w), y: (at.y * s.video.videoHeight - crop.y) / Math.max(1, crop.h) })
}

function onKeyDown(): void {
  if (session && !session.ending) session.cam.activity(performance.now())
}

async function openCapture(sourceId: string, opts: TutorialOptions, warnings: string[]): Promise<MediaStream> {
  const video = {
    mandatory: {
      chromeMediaSource: 'desktop',
      chromeMediaSourceId: sourceId,
      maxFrameRate: opts.fps,
      maxWidth: 3840,
      maxHeight: 2160
    }
  }
  if (opts.systemAudio) {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: 'desktop' } }, video } as unknown as MediaStreamConstraints)
    } catch {
      warnings.push(opts.source === 'window' ? '系统声音只能在录「整个屏幕」时一起录，这次没录系统声音' : '系统声音录不了（被系统拒绝），这次没录系统声音')
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio: false, video } as unknown as MediaStreamConstraints)
}

function startRecorder(s: Session, stream: MediaStream, id: string, label: string, bitrate: number): Track {
  preferDetail(stream)
  const recorder = new MediaRecorder(stream, { mimeType: pickMime(), videoBitsPerSecond: bitrate, audioBitsPerSecond: 160_000 })
  const track: Track = { id, recorder, queue: Promise.resolve(), label }
  recorder.ondataavailable = (event) => {
    if (!event.data || !event.data.size) return
    const blob = event.data
    // 按顺序一块块写：前一块写完再写下一块
    track.queue = track.queue.then(async () => {
      const buf = new Uint8Array(await blob.arrayBuffer())
      await window.desktop.tutorialChunk(id, buf)
    }).catch((error: unknown) => {
      status.warnings.push(`写入「${label}」时出错：${error instanceof Error ? error.message : String(error)}`)
    })
  }
  recorder.onerror = () => {
    if (!s.ending) void stopTutorial()
  }
  recorder.start(1000)
  return track
}

function stamp(): string {
  const d = new Date()
  const p = (v: number): string => String(v).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

/**
 * 开始录。onSaved 拿到保存好的文件（成片在前、原始录像在后），负责导进素材库，返回一句提示。
 */
export async function startTutorialRecording(opts: TutorialOptions, onSaved: (paths: string[]) => Promise<string | void>): Promise<void> {
  if (session || post || tutorialBusy()) return
  // 录完自动做后期：只认本窗口（录屏幕时点击的位置对不上画面）
  if (opts.zoomMode === 'post' && opts.source === 'window') return startPostRecording(opts)
  if (opts.zoomMode === 'post') opts = { ...opts, zoomMode: 'auto' }
  const warnings: string[] = []
  setStatus({ phase: 'starting', elapsedMs: 0, message: '正在准备录制源…', saved: [], warnings })
  let capture: MediaStream | null = null
  let mic: MediaStream | null = null
  try {
    const prep = await window.desktop.tutorialPrepare(opts.source)
    if (!prep.ok) throw new Error(prep.message || '拿不到录制源')
    capture = await openCapture(prep.sourceId, opts, warnings)
    preferDetail(capture)
    if (opts.mic) {
      try {
        mic = await navigator.mediaDevices.getUserMedia({ audio: opts.micId ? { deviceId: { exact: opts.micId } } : true, video: false })
      } catch {
        warnings.push('麦克风打不开（被占用或没有权限），这次没录麦克风')
      }
    }
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.srcObject = capture
    await video.play()
    for (let i = 0; i < 100 && !video.videoWidth; i += 1) await sleep(20)
    if (!video.videoWidth) throw new Error('录制画面一直没出来')
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('画布建不出来')
    const s: Session = {
      opts,
      capture,
      mic,
      audioCtx: null,
      video,
      canvas,
      ctx,
      cam: new FollowCamera(opts),
      cursor: null,
      clicks: [],
      tracks: [],
      timer: 0,
      barTimer: 0,
      lastTick: 0,
      startedAt: 0,
      pausedAt: 0,
      pausedMs: 0,
      recording: false,
      ending: false,
      unsub: [],
      onSaved
    }
    session = s
    s.unsub.push(
      requireOriginalPreview(),
      window.desktop.onTutorialCursor((c) => {
        s.cursor = c
      }),
      window.desktop.onTutorialCommand((cmd) => {
        if (cmd === 'pause') pauseTutorial()
        else if (cmd === 'resume') resumeTutorial()
        else if (cmd === 'stop') void stopTutorial()
        else if (cmd === 'cancel') void cancelTutorial()
      })
    )
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    s.unsub.push(() => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
    })
    // 画布大小按开录时的裁剪框（等一下鼠标推送，好知道内容区多大）
    for (let i = 0; i < 25 && !s.cursor; i += 1) await sleep(20)
    const size = outputSize(cropOf(s), opts.quality)
    canvas.width = size.w
    canvas.height = size.h
    // 合成循环用定时器（窗口被挡住、最小化时 requestAnimationFrame 会停；这个窗口没开后台节流）
    s.timer = window.setInterval(() => draw(s, performance.now()), Math.round(1000 / opts.fps))
    s.barTimer = window.setInterval(() => {
      if (!s.recording || s.ending) return
      const ms = elapsed(s)
      setStatus({ elapsedMs: ms })
      void window.desktop.tutorialStatus({ phase: s.pausedAt ? 'paused' : 'recording', elapsedMs: ms }).catch(() => undefined)
    }, 500)
    // 倒数（显示在浮动条上）
    for (let n = opts.countdown; n > 0; n -= 1) {
      if (s.ending) return
      setStatus({ phase: 'countdown', message: `${n} 秒后开始` })
      void window.desktop.tutorialStatus({ phase: 'countdown', elapsedMs: 0, countdown: n }).catch(() => undefined)
      await sleep(1000)
    }
    if (s.ending) return
    // 声音：麦克风和系统声音都有就混成一路
    const audioIn = [mic, capture].filter((m): m is MediaStream => Boolean(m && m.getAudioTracks().length))
    let audioTrack: MediaStreamTrack | null = null
    if (audioIn.length === 1) audioTrack = audioIn[0].getAudioTracks()[0]
    else if (audioIn.length > 1) {
      const ac = new AudioContext()
      const dest = ac.createMediaStreamDestination()
      for (const m of audioIn) ac.createMediaStreamSource(m).connect(dest)
      s.audioCtx = ac
      audioTrack = dest.stream.getAudioTracks()[0] ?? null
    }
    const name = `教程录屏-${stamp()}`
    const main = await window.desktop.tutorialBegin(name)
    if (!main.ok) throw new Error(main.message)
    if (s.ending) {
      // 文件刚开好就点了停止 / 取消
      await window.desktop.tutorialCancelFile(main.id).catch(() => false)
      return
    }
    const out = new MediaStream([...canvas.captureStream(opts.fps).getVideoTracks(), ...(audioTrack ? [audioTrack] : [])])
    const bitrate = tutorialBitrate(canvas.width, canvas.height, opts.fps)
    s.tracks.push(startRecorder(s, out, main.id, '成片', bitrate))
    if (opts.keepRaw) {
      const raw = await window.desktop.tutorialBegin(`${name}-原始`)
      if (raw.ok) {
        const rawStream = new MediaStream([...capture.getVideoTracks(), ...(audioTrack ? [audioTrack] : [])])
        s.tracks.push(startRecorder(s, rawStream, raw.id, '原始录像', tutorialBitrate(video.videoWidth, video.videoHeight, opts.fps)))
      } else warnings.push(`原始录像没开起来：${raw.message}`)
    }
    s.recording = true
    s.startedAt = performance.now()
    setStatus({ phase: 'recording', message: '正在录制', elapsedMs: 0 })
    void window.desktop.tutorialStatus({ phase: 'recording', elapsedMs: 0 }).catch(() => undefined)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await teardown()
    if (!session) {
      capture?.getTracks().forEach((t) => t.stop())
      mic?.getTracks().forEach((t) => t.stop())
    }
    setStatus({ phase: 'error', message: `没录成：${message}` })
  }
}

// ── 方式 post：原样录 + 记轨迹，录完自动做后期 ────────────────────────

type PostSession = {
  opts: TutorialOptions
  rec: TutRecorder
  log: TrackLog
  mic: MediaStream | null
  unsub: Array<() => void>
  ending: boolean
  started: boolean
  /** 按下的那一刻（松手时离得远 = 拖动） */
  down: { t: number; x: number; y: number; rect: Rect } | null
  lastMove: number
  /** 打字：这一串从哪开始、最后一次按键 */
  typing: { t0: number; last: number; rect: Rect } | null
  warnings: string[]
}

let post: PostSession | null = null

const fx = (e: { clientX: number; clientY: number }): { x: number; y: number } => ({
  x: clamp(e.clientX / Math.max(1, window.innerWidth), 0, 1),
  y: clamp(e.clientY / Math.max(1, window.innerHeight), 0, 1)
})

/** 点在了哪一块：按钮、片段、素材格、输入框……（太大的块按点击点周围一小块算） */
function targetRect(el: EventTarget | null, at: { x: number; y: number }): Rect {
  const near: Rect = { x: clamp(at.x - 0.11, 0, 0.78), y: clamp(at.y - 0.11, 0, 0.78), w: 0.22, h: 0.22 }
  if (!(el instanceof Element)) return near
  const hit = el.closest('button, [role="button"], input, textarea, select, label, a, .clip, [data-sel-key], .flexlayout__tab_button, .param-row, .field') ?? el
  const r = fracRect(hit)
  return r.w > 0.5 || r.h > 0.5 || r.w * r.h < 1e-5 ? near : r
}

const KEY_NAMES: Record<string, string> = { ' ': 'Space', Escape: 'Esc', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Delete: 'Delete', Backspace: 'Backspace', Enter: 'Enter', Tab: 'Tab' }

function onPostMove(event: PointerEvent): void {
  const s = post
  if (!s || !s.started || s.rec.paused) return
  const t = s.rec.now()
  if (t - s.lastMove < 1 / 30) return
  s.lastMove = t
  const p = fx(event)
  s.log.pts.push(t, p.x, p.y)
}

function onPostDown(event: PointerEvent): void {
  const s = post
  if (!s || !s.started || s.rec.paused) return
  const t = s.rec.now()
  const p = fx(event)
  s.log.clk.push([t, p.x, p.y, event.button === 2 ? 2 : 0])
  s.log.pts.push(t, p.x, p.y)
  s.down = { t, ...p, rect: targetRect(event.target, p) }
}

function onPostUp(event: PointerEvent): void {
  const s = post
  const d = s?.down
  if (!s || !d) return
  s.down = null
  const t = s.rec.now()
  const p = fx(event)
  const moved = Math.hypot(p.x - d.x, p.y - d.y)
  if (moved > 0.02 && t - d.t > 0.12) {
    // 拖动：按住到松手；镜头看起点和落点这一块
    s.log.hold.push([d.t, t])
    const end = targetRect(event.target, p)
    const x = Math.min(d.rect.x, end.x)
    const y = Math.min(d.rect.y, end.y)
    s.log.focus.push({ t0: d.t, t1: t + 0.6, x, y, w: Math.max(d.rect.x + d.rect.w, end.x + end.w) - x, h: Math.max(d.rect.y + d.rect.h, end.y + end.h) - y })
  } else s.log.focus.push({ t0: d.t, t1: t + 0.9, ...d.rect })
}

function onPostKey(event: KeyboardEvent): void {
  const s = post
  if (!s || !s.started || s.rec.paused || event.repeat) return
  const t = s.rec.now()
  const target = event.target instanceof Element ? event.target : null
  const editing = !!target?.closest('input, textarea, [contenteditable="true"]')
  const mod = event.ctrlKey || event.metaKey || event.altKey
  // 在输入框里打字：记成一串「打字」，镜头看着这个输入框
  if (editing && !mod && event.key.length === 1) {
    if (!s.typing || t - s.typing.last > 1.2) {
      if (s.typing) s.log.focus.push({ t0: s.typing.t0, t1: s.typing.last + 0.8, ...s.typing.rect })
      s.typing = { t0: t, last: t, rect: target ? targetRect(target, { x: 0.5, y: 0.5 }) : { x: 0.3, y: 0.3, w: 0.4, h: 0.4 } }
      s.log.typing.push([t, t])
    }
    s.typing.last = t
    const span = s.log.typing[s.log.typing.length - 1]
    if (span) span[1] = t
    return
  }
  // 快捷键 / 功能键：屏幕下方弹键帽
  const name = KEY_NAMES[event.key] ?? (event.key.length === 1 ? event.key.toUpperCase() : /^F\d{1,2}$/.test(event.key) ? event.key : '')
  if (!name || ['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return
  if (editing && !mod && ['Backspace', '←', '→', '↑', '↓', 'Tab'].includes(name)) return
  const label = [event.ctrlKey || event.metaKey ? 'Ctrl' : '', event.altKey ? 'Alt' : '', event.shiftKey && (mod || name.length > 1) ? 'Shift' : '', name].filter(Boolean).join('+')
  const last = s.log.keys[s.log.keys.length - 1]
  if (last && last[1] === label && t - last[0] < 0.35) return
  s.log.keys.push([t, label])
}

function closePost(s: PostSession): void {
  for (const u of s.unsub) u()
  s.unsub = []
  s.mic?.getTracks().forEach((t) => t.stop())
  if (post === s) post = null
}

async function startPostRecording(opts: TutorialOptions): Promise<void> {
  const warnings: string[] = []
  setStatus({ phase: 'starting', elapsedMs: 0, message: '正在准备录制源…', saved: [], warnings })
  let mic: MediaStream | null = null
  if (opts.mic) {
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: opts.micId ? { deviceId: { exact: opts.micId } } : true, video: false })
    } catch {
      warnings.push('麦克风打不开（被占用或没有权限），这次没录麦克风')
    }
  }
  const s: PostSession = {
    opts,
    rec: new TutRecorder({
      name: '教程录屏',
      quality: opts.postQuality ?? 'source',
      fps: opts.fps,
      audio: mic?.getAudioTracks()[0] ?? null,
      countdown: opts.countdown,
      onCommand: (cmd) => {
        if (cmd === 'pause') pauseTutorial()
        else if (cmd === 'resume') resumeTutorial()
        else if (cmd === 'stop') void stopTutorial()
        else if (cmd === 'cancel') void cancelTutorial()
      }
    }),
    log: new TrackLog(),
    mic,
    unsub: [],
    ending: false,
    started: false,
    down: null,
    lastMove: 0,
    typing: null,
    warnings
  }
  post = s
  window.addEventListener('pointermove', onPostMove, { capture: true, passive: true })
  window.addEventListener('pointerdown', onPostDown, true)
  window.addEventListener('pointerup', onPostUp, true)
  window.addEventListener('keydown', onPostKey, true)
  s.unsub.push(() => {
    window.removeEventListener('pointermove', onPostMove, true)
    window.removeEventListener('pointerdown', onPostDown, true)
    window.removeEventListener('pointerup', onPostUp, true)
    window.removeEventListener('keydown', onPostKey, true)
  })
  try {
    if (opts.countdown > 0) setStatus({ phase: 'countdown', message: `${opts.countdown} 秒后开始` })
    await s.rec.start()
    s.started = true
    if (s.ending) return
    const { w, h } = s.rec.size()
    setStatus({ phase: 'recording', message: `正在录制 ${w}×${h}（录完自动做后期）`, elapsedMs: 0 })
    const tick = window.setInterval(() => {
      if (post === s && !s.ending) setStatus({ elapsedMs: Math.round(s.rec.now() * 1000), phase: s.rec.paused ? 'paused' : 'recording' })
    }, 500)
    s.unsub.push(() => window.clearInterval(tick))
  } catch (error) {
    closePost(s)
    await s.rec.cancel().catch(() => undefined)
    setStatus({ phase: 'error', message: `没录成：${error instanceof Error ? error.message : String(error)}` })
  }
}

/**
 * 真鼠标的采样（每 1/30 秒一个点）手一抖就是一个小折角，光标光圈跟着抖：前后各两个点做加权平均（约 0.07 秒），
 * 点击那一刻的点不动（波纹要落在按下的位置）。
 */
function smoothPointer(log: TrackLog): void {
  const p = log.pts
  const n = Math.floor(p.length / 3)
  if (n < 5) return
  const clicks = log.clk.map((c) => c[0])
  const pinned = (t: number): boolean => clicks.some((c) => Math.abs(c - t) < 0.02)
  const out = p.slice()
  const w = [1, 2, 3, 2, 1]
  for (let i = 0; i < n; i += 1) {
    if (pinned(p[i * 3])) continue
    let sx = 0
    let sy = 0
    let sw = 0
    for (let k = -2; k <= 2; k += 1) {
      const j = i + k
      // 隔得太久的点（停了一会儿再动）不算进来，免得把停住的位置拖走
      if (j < 0 || j >= n || Math.abs(p[j * 3] - p[i * 3]) > 0.12) continue
      sx += p[j * 3 + 1] * w[k + 2]
      sy += p[j * 3 + 2] * w[k + 2]
      sw += w[k + 2]
    }
    out[i * 3 + 1] = sx / sw
    out[i * 3 + 2] = sy / sw
  }
  log.pts = out
}

/** 录好的文件 + 轨迹 → 新时间线：录屏 + 镜头效果 + 画框与光标 */
async function buildPostTimeline(s: PostSession, rec: { path: string; w: number; h: number; dur: number }): Promise<string> {
  const log = s.log
  if (s.typing) log.focus.push({ t0: s.typing.t0, t1: s.typing.last + 0.8, ...s.typing.rect })
  const fps = Math.max(1, useEditor.getState().project.fps)
  smoothPointer(log)
  const {width, height} = useEditor.getState().project
  const limit = nativeZoom(rec.w, rec.h, width, height)
  const maxZoom = Math.min(clamp(s.opts.zoom, 1.2, 3), s.opts.allowPostUpscale ? 3 : limit)
  if (maxZoom < s.opts.zoom) s.warnings.push(`录屏 ${rec.w}×${rec.h}，为保留文字细节，自动推近限制为 ${maxZoom.toFixed(2)} 倍。可在镜头效果里手动调整。`)
  const cam = planTutCamera(log.focus, { w: rec.w, h: rec.h, dur: rec.dur, maxZoom, output: { width, height }, strength: 1 })
  const track = JSON.stringify(log.toTrack({ w: rec.w, h: rec.h, dur: rec.dur, cam, synthetic: false }))
  const folder = useEditor.getState().ensureAssetFolderPath(['教程录屏'])
  setStatus({ phase: 'saving', message: '正在转成 MP4（预览更顺）…' })
  const film = await playableRecording(rec.path, s.opts.fps)
  if (film.note) s.warnings.push(film.note)
  const assetId = await importTutFile(film.path, folder)
  markOpaque(assetId)
  const name = `教程录屏-${stamp()}`
  const tl = useEditor.getState().createTimeline(name)
  useEditor.getState().setActiveTimeline(tl.id)
  revealTimeline({ id: tl.id, name: tl.name })
  const t0 = getTimeline(useEditor.getState().project, tl.id)
  const v1 = t0.tracks.find((t) => t.kind === 'video' || t.kind === 'mixed') ?? addTutTrack(tl.id, 'video')
  const before = new Set(t0.clips.map((c) => c.id))
  useEditor.getState().addAssetToTrack(assetId, v1.id, 0, tl.id)
  const clip = getTimeline(useEditor.getState().project, tl.id).clips.find((c) => !before.has(c.id))
  if (!clip) throw new Error('录屏没放上时间线')
  const D = (clip.outFrame - clip.inFrame) / fps
  useEditor.getState().addEffectToTrack('fx-eb6-tutcam', v1.id, 0, tl.id, { durationFrames: Math.round(D * fps), params: { track, at: 0 } })
  const frameTrack = addTutTrack(tl.id, 'video')
  placeTutMotion(tl.id, frameTrack.id, 'eb6t-frame', 0, D, { track, at: 0, wallpaper: s.opts.wallpaper, ripple: s.opts.ripple, halo: s.opts.halo, badge: false })
  return `新建了时间线「${name}」：录屏 ${Math.round(D)} 秒，${cam.length} 次推近 / 拉回，${log.clk.length} 次点击、${log.keys.length} 次按键；放大的位置在「软件教程镜头」效果里能改`
}

async function stopPost(s: PostSession): Promise<void> {
  if (s.ending) return
  s.ending = true
  const ms = Math.round(s.rec.now() * 1000)
  setStatus({ phase: 'saving', message: '正在保存录像…', elapsedMs: ms })
  closePost(s)
  if (!s.started) {
    // 还在倒数就点了停止：什么都没录
    await s.rec.cancel().catch(() => undefined)
    setStatus({ phase: 'idle', message: '还没开始录就停了，没有保存' })
    return
  }
  let rec: { path: string; w: number; h: number; dur: number }
  try {
    rec = await s.rec.stop()
  } catch (error) {
    setStatus({ phase: 'error', message: `录像没保存成：${error instanceof Error ? error.message : String(error)}`, warnings: s.warnings })
    return
  }
  setStatus({ phase: 'saving', message: '正在做后期（镜头、画框、点击波纹）…', elapsedMs: ms })
  try {
    const note = await buildPostTimeline(s, rec)
    setStatus({ phase: 'done', message: note, saved: [rec.path], warnings: s.warnings, elapsedMs: ms })
  } catch (error) {
    s.warnings.push(`后期没做成：${error instanceof Error ? error.message : String(error)}（录像已保存）`)
    setStatus({ phase: 'done', message: '录像已保存（后期没做成）', saved: [rec.path], warnings: s.warnings, elapsedMs: ms })
  }
}

export function pauseTutorial(): void {
  if (post) {
    if (!post.started || post.ending) return
    post.rec.pause()
    setStatus({ phase: 'paused', message: '已暂停' })
    return
  }
  const s = session
  if (!s || !s.recording || s.pausedAt || s.ending) return
  for (const t of s.tracks) if (t.recorder.state === 'recording') t.recorder.pause()
  s.pausedAt = performance.now()
  setStatus({ phase: 'paused', message: '已暂停' })
  void window.desktop.tutorialStatus({ phase: 'paused', elapsedMs: elapsed(s) }).catch(() => undefined)
}

export function resumeTutorial(): void {
  if (post) {
    if (!post.rec.paused || post.ending) return
    post.rec.resume()
    setStatus({ phase: 'recording', message: '正在录制（录完自动做后期）' })
    return
  }
  const s = session
  if (!s || !s.pausedAt || s.ending) return
  for (const t of s.tracks) if (t.recorder.state === 'paused') t.recorder.resume()
  s.pausedMs += performance.now() - s.pausedAt
  s.pausedAt = 0
  setStatus({ phase: 'recording', message: '正在录制' })
  void window.desktop.tutorialStatus({ phase: 'recording', elapsedMs: elapsed(s) }).catch(() => undefined)
}

async function stopRecorders(s: Session): Promise<void> {
  await Promise.all(
    s.tracks.map(
      (t) =>
        new Promise<void>((resolve) => {
          if (t.recorder.state === 'inactive') {
            resolve()
            return
          }
          t.recorder.addEventListener('stop', () => resolve(), { once: true })
          try {
            t.recorder.stop()
          } catch {
            resolve()
          }
        })
    )
  )
  // 最后一块 dataavailable 在 stop 之前派发，等它们都写完
  await Promise.all(s.tracks.map((t) => t.queue))
}

/** 收掉流、定时器、监听、浮动条（不管文件） */
async function teardown(): Promise<void> {
  const s = session
  if (s) {
    window.clearInterval(s.timer)
    window.clearInterval(s.barTimer)
    for (const u of s.unsub) u()
    s.capture.getTracks().forEach((t) => t.stop())
    s.mic?.getTracks().forEach((t) => t.stop())
    void s.audioCtx?.close().catch(() => undefined)
    s.video.srcObject = null
  }
  session = null
  await window.desktop.tutorialEnd().catch(() => undefined)
}

/** 停止并保存（成片 + 勾了的原始录像），导进素材库 */
export async function stopTutorial(): Promise<void> {
  if (post) return stopPost(post)
  const s = session
  if (!s || s.ending) return
  s.ending = true
  const ms = elapsed(s)
  setStatus({ phase: 'saving', message: '正在保存录像…', elapsedMs: ms })
  void window.desktop.tutorialStatus({ phase: 'saving', elapsedMs: ms }).catch(() => undefined)
  if (!s.recording) {
    // 还在倒数就点了停止：什么都没录
    await teardown()
    setStatus({ phase: 'idle', message: '还没开始录就停了，没有保存' })
    return
  }
  await stopRecorders(s)
  const tracks = s.tracks
  const onSaved = s.onSaved
  const opts = s.opts
  await teardown()
  const saved: string[] = []
  const warnings = [...status.warnings]
  let film = ''
  for (const t of tracks) {
    const r = await window.desktop.tutorialFinish(t.id).catch((error: unknown) => ({ ok: false, path: '', message: String(error) }))
    if (r.ok && r.path) {
      saved.push(r.path)
      if (t.label === '成片') film = r.path
    } else warnings.push(`「${t.label}」没保存成：${r.message}`)
    if (r.ok && r.message) warnings.push(r.message)
  }
  if (!saved.length) {
    setStatus({ phase: 'error', message: '录像没保存成', warnings })
    return
  }
  let note = ''
  try {
    note = (await onSaved(saved)) || ''
  } catch (error) {
    warnings.push(`导入素材库失败：${error instanceof Error ? error.message : String(error)}（文件已保存）`)
  }
  // 另存 MP4：只转成片（原始录像是留着以后重剪用的，WebM 就够）；MP4 不进素材库，素材库里用的还是 WebM
  const files = [...saved]
  if (opts.mp4 && film) {
    setStatus({ phase: 'saving', message: '正在另存 MP4…', elapsedMs: ms })
    const r = await window.desktop.tutorialToMp4(film, opts.fps).catch((error: unknown) => ({ ok: false, path: '', message: String(error), codec: undefined }))
    if (r.ok && r.path) {
      files.push(r.path)
      note = `${note || `已保存 ${saved.length} 个文件，导入了素材库`}；另存了一份 MP4（${r.codec ?? 'H.264'}）`
    } else warnings.push(r.message || '另存 MP4 没成功（WebM 照样能用）')
  }
  setStatus({ phase: 'done', message: note || `已保存 ${saved.length} 个文件，导入了素材库`, saved: files, warnings, elapsedMs: ms })
}

/** 不要这一段：停掉、删掉文件 */
export async function cancelTutorial(): Promise<void> {
  if (post) {
    const p = post
    if (p.ending) return
    p.ending = true
    closePost(p)
    await p.rec.cancel().catch(() => undefined)
    setStatus({ phase: 'idle', message: '已取消，这一段没有保存', elapsedMs: 0 })
    return
  }
  const s = session
  if (!s || s.ending) return
  s.ending = true
  if (s.recording) await stopRecorders(s)
  const ids = s.tracks.map((t) => t.id)
  await teardown()
  for (const id of ids) await window.desktop.tutorialCancelFile(id).catch(() => false)
  setStatus({ phase: 'idle', message: '已取消，这一段没有保存', elapsedMs: 0 })
}

/** 对话框关掉后把「完成 / 出错」的状态清回空闲 */
export function resetTutorialStatus(): void {
  if (!tutorialBusy()) setStatus({ phase: 'idle', message: '', saved: [], warnings: [], elapsedMs: 0 })
}
