/**
 * 时间线录屏（宣传展示 的 record_timeline）：一边剪一边把**时间线面板**（section.tl）录下来，录完进素材库，
 * 当对比宣传片下面那条「时间线」画面用。
 *
 * 复用「教程录屏」的那套主进程接口（tutorialPrepare 拿本窗口的录制源 + 推鼠标 / 内容区大小，tutorialBegin / Chunk / Finish 分块写盘、重封装），
 * 只是画布上只画时间线那一块：每一帧按 section.tl 在窗口里的位置从录制画面里裁出来（面板拖大拖小也跟着）。
 * - fit：片段的范围一变就点一下「适应时间线」，整条时间线一直铺满面板（像参考片那样一眼看到全部轨道）；
 * - 停止前可以让播放头从头扫到尾（sweepSec 秒），录像最后是一道播放头扫过整条时间线；
 * - 浮动控制条（教程录屏同款）上点停止 / 取消也认。
 */
import { clipEndFrame, getTimeline, type Asset } from '@kb/project-schema'
import { captureInfo, panelPixels, preferDetail, requireOriginalPreview, type CaptureInfo, type RecordingOptions } from './tutorialResolution'
import { previewLog } from '@kb/preview-engine'
import { useEditor } from '../store'
import { captureImportTarget, ingestImported } from './ingestMedia'
import { PANELS, revealTimeline, selectPanelTab } from '../layout/flexLayout'

type Cursor = { x: number; y: number; inside: boolean; frameW: number; frameH: number; contentW: number; contentH: number }
type Rect = { x: number; y: number; w: number; h: number }

type Session = {
  area: ScreenArea
  info: CaptureInfo
  capture: MediaStream
  output: MediaStream
  video: HTMLVideoElement
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  recorder: MediaRecorder
  fileId: string
  queue: Promise<void>
  timer: number
  cursor: Cursor | null
  unsub: Array<() => void>
  startedAt: number
  timelineId: string
  current: () => boolean
  fit: boolean
  lastExtent: number
  ending: boolean
  /** 画面体检：每隔几帧缩成小图看一眼亮度差，录到的一直是一整片纯色（窗口最小化 / 屏幕关了）就不入库 */
  tick: number
  samples: number
  spread: number
}

/**
 * mode：sync = 回放录制（剪完从 0 秒按 1 倍速播一遍，录屏和成片逐帧对得上）；process = 剪辑过程（剪的全程，宣传片里快放）。
 * offsetSec（sync）：录屏的第几秒是时间线的 0 秒（开录到播放头真正走起来之间那一小段），拼对比片时从这里起。
 */
export type TimelineRecording = {
  capture: CaptureInfo
  assetId: string
  name: string
  path: string
  durationSec: number
  timelineId: string
  startedAt: number
  mode: 'sync' | 'process'
  offsetSec: number
}

let session: Session | null = null
let starting = false
function stillRecording(value: Session): boolean {
  return session === value && !value.ending && value.current()
}
const recordings = new Map<string, Partial<Record<'sync' | 'process', TimelineRecording>>>()
let recordingEpoch = -1
function recordingsFor(tid: string) {
  const { projectEpoch, project } = useEditor.getState()
  if (recordingEpoch !== projectEpoch) {
    recordings.clear()
    recordingEpoch = projectEpoch
  }
  for (const id of recordings.keys()) {
    if (!project.timelines.some(t => t.id === id)) recordings.delete(id)
  }
  return recordings.get(tid)
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

export function timelineRecordingActive(): { timelineId: string; elapsedSec: number; capture: CaptureInfo } | null {
  return session ? { capture: session.info, timelineId: session.timelineId, elapsedSec: (performance.now() - session.startedAt) / 1000 } : null
}

/** 上一段录屏（不给 mode = 不管哪种模式的最后一段） */
export function lastTimelineRecording(mode?: 'sync' | 'process', timelineId = useEditor.getState().project.activeTimelineId): TimelineRecording | null {
  const pair = recordingsFor(timelineId)
  if (!pair) return null
  const choices = mode ? [pair[mode]] : [pair.process, pair.sync].sort((a,b) => (b?.startedAt ?? 0) - (a?.startedAt ?? 0))
  const assets = useEditor.getState().project.assets
  return choices.find(r => r && assets.some(a => a.id === r.assetId && a.path === r.path)) ?? null
}

function pickMime(): string {
  const list = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  return list.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ?? 'video/webm'
}

/** 录哪一块：默认时间线面板；record_screen 换成整个窗口 / 预览区 */
function timelinePanel(timelineId: string): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>(AREA_SEL.timeline)].find(el =>
    el.dataset.timelineId === timelineId && el.getClientRects().length !== 0 && getComputedStyle(el).visibility !== 'hidden')
}

function cropOf(s: Pick<Session, 'area' | 'video' | 'cursor' | 'timelineId'>): Rect | null {
  const el = s.area === 'timeline' ? timelinePanel(s.timelineId) : document.querySelector<HTMLElement>(AREA_SEL[s.area])
  if (!el) return null
  const w = s.video.videoWidth, h = s.video.videoHeight
  const width = window.innerWidth, height = window.innerHeight
  const cw = s.cursor?.contentW || width, ch = s.cursor?.contentH || height
  const box = s.area === 'window' ? { left: 0, top: 0, width, height } : el.getBoundingClientRect()
  return panelPixels(box, { width, height }, w, h, w * ch / Math.max(1,cw))
}

function clipsExtent(timelineId: string): number {
  const tl = getTimeline(useEditor.getState().project, timelineId)
  return tl.clips.reduce((m, c) => Math.max(m, clipEndFrame(c)), 0) + tl.clips.length
}

/** 点一下时间线工具栏上的「适应时间线」 */
function fitTimeline(timelineId: string): void {
  const panel = timelinePanel(timelineId)
  if (!panel) return
  const btn = [...panel.querySelectorAll<HTMLButtonElement>('.tl-zoom-btn')].find((b) => (b.getAttribute('title') ?? '').startsWith('适应时间线'))
  btn?.click()
}

function draw(s: Session): void {
  if (!s.current()) {
    // Finish the recorded file, but never import it into a replacement project.
    if (!s.ending && session === s) void stopTimelineRecording({ sweepSec: 0 })
    return
  }
  const crop = cropOf(s)
  const { ctx, canvas } = s
  ctx.fillStyle = '#1b1c20'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (!crop) return
  const k = Math.min(1, canvas.width / crop.w, canvas.height / crop.h)
  const dw = crop.w * k
  const dh = crop.h * k
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(s.video, crop.x, crop.y, crop.w, crop.h, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh)
  if (s.fit) {
    const ext = clipsExtent(s.timelineId)
    if (ext !== s.lastExtent) {
      s.lastExtent = ext
      fitTimeline(s.timelineId)
    }
  }
  if (s.tick++ % 10 === 0) sampleSpread(s)
}

let probe: CanvasRenderingContext2D | null = null
/** 录制画布缩成 48×27 的小图，记下最亮和最暗的差（界面上有字、有面板，正常远大于 10） */
function sampleSpread(s: Session): void {
  try {
    if (!probe) {
      const c = document.createElement('canvas')
      c.width = 48
      c.height = 27
      probe = c.getContext('2d', { willReadFrequently: true })
    }
    if (!probe) return
    probe.drawImage(s.canvas, 0, 0, 48, 27)
    const d = probe.getImageData(0, 0, 48, 27).data
    let lo = 255
    let hi = 0
    for (let i = 0; i < d.length; i += 4) {
      const y = 0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0)
      if (y < lo) lo = y
      if (y > hi) hi = y
    }
    s.samples += 1
    s.spread = Math.max(s.spread, hi - lo)
  } catch {
    // 读不了像素就不体检
  }
}
/** 录到的一直是一整片纯色 */
const blankRecording = (s: Session): boolean => s.samples >= 3 && s.spread < 8

export async function startTimelineRecording(opts: RecordingOptions & { fit?: boolean; name?: string; area?: ScreenArea; timelineId?: string } = {}): Promise<{ ok: boolean; message: string; capture?: CaptureInfo }> {
  if (starting || session) return { ok: false, message: '已经在录时间线了（先 record_timeline action:"stop"）' }
  const fps = opts.fps === 60 ? 60 : 30
  const area = opts.area ?? 'timeline'
  const project = useEditor.getState().project
  const timelineId = opts.timelineId ?? project.activeTimelineId
  const target = project.timelines.find(t => t.id === timelineId)
  if (!target) return { ok: false, message: '录屏目标时间线不存在' }
  const current = captureImportTarget(timelineId)
  let capture: MediaStream | null = null
  let output: MediaStream | undefined
  let id = ''
  let cursor: Cursor | null = null
  let off: (() => void) | undefined
  starting = true
  try {
    if (area === 'timeline' && !timelinePanel(timelineId)) {
      revealTimeline(target)
      await sleep(160)
    }
    if (!current()) return { ok: false, message: '准备录屏时工程或目标时间线已改变' }
    if (area === 'timeline' ? !timelinePanel(timelineId) : !document.querySelector(AREA_SEL[area])) return { ok: false, message: '界面上没有时间线面板（先回到剪辑页）' }
    const releasePreview = area === 'timeline' ? () => {} : requireOriginalPreview()
    off = releasePreview
    const unsubscribe = window.desktop.onTutorialCursor(c => {
      cursor = c
      if (session && session.capture === capture) session.cursor = c
    })
    off = () => { unsubscribe(); releasePreview() }
    const prep = await window.desktop.tutorialPrepare('window')
    if (!prep.ok) throw new Error(prep.message || '拿不到录制源')
    capture = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: prep.sourceId, maxFrameRate: fps, maxWidth: 3840, maxHeight: 2160 } }
    } as unknown as MediaStreamConstraints)
    preferDetail(capture)
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.srcObject = capture
    await video.play()
    for (let i = 0; i < 100 && !video.videoWidth; i += 1) await sleep(20)
    if (!video.videoWidth) throw new Error('录制画面一直没出来')
    for (let i = 0; i < 25 && !cursor; i++) await sleep(20)
    if (!current()) throw new Error('准备录屏时工程或目标时间线已改变')
    const crop = cropOf({area, video, cursor, timelineId})
    if (!crop) throw new Error('录制区域不可见或太小，请展开目标面板')
    const info = captureInfo(crop.w, crop.h, opts)
    const canvas = document.createElement('canvas')
    // 先定实际像素再创建输出流，避免首帧和编码器协商到默认的 300×150。
    canvas.width = info.width
    canvas.height = info.height
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('画布建不出来')
    const begun = await window.desktop.tutorialBegin(`${opts.name || '时间线录屏'}-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`)
    if (!begun.ok) throw new Error(begun.message)
    id = begun.id
    if (!current()) throw new Error('录屏目标已改变')
    output = canvas.captureStream(fps)
    preferDetail(output)
    const recorder = new MediaRecorder(output, { mimeType: pickMime(), videoBitsPerSecond: info.targetBitrate })
    const s: Session = {
      capture, area, info, output,
      video,
      canvas,
      ctx,
      recorder,
      fileId: begun.id,
      queue: Promise.resolve(),
      timer: 0,
      cursor,
      unsub: [off],
      startedAt: performance.now(),
      timelineId,
      current,
      fit: opts.fit !== false,
      lastExtent: -1,
      ending: false,
      tick: 0,
      samples: 0,
      spread: 0
    }
    session = s
    s.unsub.push(
      window.desktop.onTutorialCommand((cmd) => {
        if (cmd === 'stop') void stopTimelineRecording({ sweepSec: 0 })
        else if (cmd === 'cancel') void cancelTimelineRecording()
      })
    )
    recorder.ondataavailable = (event) => {
      if (!event.data?.size) return
      const blob = event.data
      s.queue = s.queue
        .then(async () => {
          await window.desktop.tutorialChunk(s.fileId, new Uint8Array(await blob.arrayBuffer()))
        })
        .catch((error: unknown) => previewLog.warn('agent', '时间线录屏写盘出错', { message: error instanceof Error ? error.message : String(error) }))
    }
    draw(s)
    s.timer = window.setInterval(() => draw(s), Math.round(1000 / fps))
    // 录屏的第 0 秒就是这一刻（同步模式靠它算录屏和时间线的对齐）
    s.startedAt = performance.now()
    recorder.start(1000)
    void window.desktop.tutorialStatus({ phase: 'recording', elapsedMs: 0 }).catch(() => undefined)
    previewLog.info('agent', '时间线录屏开始', { area, ...info })
    return { ok: true, capture: info, message: `开始录时间线（${canvas.width}×${canvas.height}）` }
  } catch (error) {
    if (!session) {
      off?.()
      output?.getTracks().forEach(t => t.stop())
      capture?.getTracks().forEach(t => t.stop())
    }
    if (id) await window.desktop.tutorialCancelFile(id).catch(() => false)
    await teardown()
    return { ok: false, message: `时间线录屏没开起来：${error instanceof Error ? error.message : String(error)}` }
  } finally { starting = false }
}

async function teardown(): Promise<void> {
  const s = session
  if (s) {
    window.clearInterval(s.timer)
    for (const u of s.unsub) u()
    s.output.getTracks().forEach(t => t.stop())
    s.capture.getTracks().forEach((t) => t.stop())
    s.video.srcObject = null
  }
  session = null
  await window.desktop.tutorialEnd().catch(() => undefined)
}

async function stopRecorder(s: Session): Promise<void> {
  await new Promise<void>((resolve) => {
    if (s.recorder.state === 'inactive') return resolve()
    s.recorder.addEventListener('stop', () => resolve(), { once: true })
    try {
      s.recorder.stop()
    } catch {
      resolve()
    }
  })
  await s.queue
}

/** 停止并保存：先让播放头从头扫到尾（sweepSec 秒，0 = 不扫），再收尾、进素材库 */
export async function stopTimelineRecording(
  opts: { sweepSec?: number; mode?: 'sync' | 'process'; offsetSec?: number; remember?: boolean } = {}
): Promise<{ ok: true; recording: TimelineRecording } | { ok: false; message: string }> {
  const s = session
  if (!s || s.ending) return { ok: false, message: '现在没有在录时间线' }
  s.ending = true
  const st = useEditor.getState()
  const sweep = clamp(opts.sweepSec ?? 3, 0, 20)
  if (sweep > 0 && s.current()) {
    fitTimeline(s.timelineId)
    await sleep(300)
    const end = Math.max(1, getTimeline(st.project, s.timelineId).clips.reduce((n,c) => Math.max(n, clipEndFrame(c)), 0))
    const t0 = performance.now()
    for (; ;) {
      if (!s.current()) break
      const u = (performance.now() - t0) / (sweep * 1000)
      useEditor.getState().setPlayhead(Math.round(clamp(u, 0, 1) * end), s.timelineId)
      if (u >= 1) break
      await sleep(33)
    }
    await sleep(400)
  } else await sleep(300)
  const durationSec = (performance.now() - s.startedAt) / 1000
  const timelineId = s.timelineId
  await stopRecorder(s)
  const fileId = s.fileId
  await teardown()
  if (blankRecording(s)) {
    await window.desktop.tutorialCancelFile(fileId).catch(() => false)
    previewLog.warn('agent', '录屏是一整片纯色，没入库', { 抽查: s.samples, 亮度差: Math.round(s.spread) })
    return { ok: false, message: '录到的画面一直是一整片纯色（软件窗口被最小化、被整个挡住，或者屏幕关了 / 锁屏时会这样），没有存进素材库：把软件窗口放在前台、屏幕亮着再录一次' }
  }
  const r = await window.desktop.tutorialFinish(fileId).catch((error: unknown) => ({ ok: false, path: '', message: String(error) }))
  if (!r.ok || !r.path) return { ok: false, message: `时间线录屏没保存成：${r.message}` }
  const changed = { ok: false as const, message: `录屏保存在 ${r.path}，目标工程或时间线已更换，未导入` }
  if (!s.current()) return changed
  const fps = useEditor.getState().project.fps
  const raw = await window.desktop.importMediaPaths([r.path], fps)
  let msg = ''
  const added: Asset[] = await ingestImported(raw, fps, useEditor.getState().addAssets, (text) => {
    msg = text
  }, undefined, s.current)
  if (!s.current()) return changed
  const asset = added[0]
  if (!asset) return { ok: false, message: `录屏保存在 ${r.path}，但没导进素材库：${msg}` }
  markOpaque(asset.id)
  const mode = opts.mode ?? 'process'
  const last: TimelineRecording = {
    capture: s.info,
    assetId: asset.id,
    name: asset.name,
    path: r.path,
    durationSec: asset.durationSec || durationSec,
    timelineId,
    startedAt: Date.now() - durationSec * 1000,
    mode,
    offsetSec: Math.max(0, opts.offsetSec ?? 0)
  }
  if (opts.remember !== false) recordings.set(timelineId, { ...recordingsFor(timelineId), [mode]: last })
  previewLog.info('agent', '时间线录屏保存', { path: r.path, 秒: Math.round(durationSec * 10) / 10 })
  return { ok: true, recording: last }
}

/**
 * 回放录制（同步模式）：剪好的那条时间线铺满面板，播放头放到 0 秒，开录，播放头按 1 倍速（墙钟）从头走到尾，停录。
 * 记下播放头开始走时录屏已经录了几秒（offsetSec），拼对比片时录屏从这里起，和成片逐帧对齐。
 */
export async function recordTimelinePlayback(timelineId?: string, options: RecordingOptions = {}): Promise<{ ok: true; recording: TimelineRecording } | { ok: false; message: string }> {
  if (session) return { ok: false, message: '已经在录时间线了（先 stop）' }
  const st = useEditor.getState()
  const tid = timelineId ?? st.project.activeTimelineId
  if (!st.project.timelines.some((t) => t.id === tid)) return { ok: false, message: `没有时间线「${tid}」` }
  if (st.project.activeTimelineId !== tid) st.setActiveTimeline(tid)
  st.requestPlay(false)
  const fps = Math.max(1, st.project.fps)
  const tl = getTimeline(useEditor.getState().project, tid)
  const end = tl.clips.reduce((m, c) => Math.max(m, clipEndFrame(c)), 0)
  if (end < 2) return { ok: false, message: '这条时间线是空的，没东西可播' }
  useEditor.getState().setPlayhead(0, tid)
  await sleep(200)
  if (st.projectEpoch !== useEditor.getState().projectEpoch) return { ok: false, message: '等待回放期间工程已切换' }
  const started = await startTimelineRecording({ ...options, fit: true, timelineId: tid })
  if (!started.ok) return { ok: false, message: started.message }
  const s = session as Session | null
  if (!s) return { ok: false, message: '录屏刚开就没了' }
  fitTimeline(tid)
  // 先录半秒静止画面（播放头在 0 秒）
  await sleep(600)
  /**
   * 播放头按墙钟走，不靠真播放：真播放时预览渲染跟不上（重效果、抠像），播放头会比 1 倍速慢，录屏和成片就对不齐了。
   * 录的只是时间线面板，播放头位置 = (现在 − 起点) × fps，录屏第 offset + t 秒的播放头就正好在时间线第 t 秒，不管预览画得多慢。
   */
  const t0 = performance.now()
  const offsetSec = (t0 - s.startedAt) / 1000
  for (; ;) {
    if (!stillRecording(s)) return { ok: false, message: '目标已改变或录制已结束' }
    const f = Math.min(end, Math.floor(((performance.now() - t0) / 1000) * fps))
    useEditor.getState().setPlayhead(f, tid)
    if (f >= end) break
    await sleep(15)
  }
  await sleep(400)
  if (!stillRecording(s)) return { ok: false, message: '录制已结束' }
  return stopTimelineRecording({ sweepSec: 0, mode: 'sync', offsetSec })
}

/**
 * 录屏是不透明画布录的，但 VP9 WebM 入库时会被当成「可能带透明通道」（alpha）；
 * 素材位不收透明视频（那是抠像层），这里明确改回不透明。
 */
export function markOpaque(assetId: string): void {
  const p = useEditor.getState().project
  if (!p.assets.some((a) => a.id === assetId && a.alpha)) return
  useEditor.setState({ project: { ...p, assets: p.assets.map((a) => (a.id === assetId ? { ...a, alpha: false } : a)) } })
}

export type ScreenArea = 'window' | 'timeline' | 'preview'
// 预览是节目监视器（素材监视器也叫 .monitor，要排除掉）
const AREA_SEL: Record<ScreenArea, string> = { window: 'body', timeline: 'section.tl', preview: '.monitor:has(#kb-preview-canvas)' }
const AREA_NAME: Record<ScreenArea, string> = { window: '软件录屏-整个窗口', timeline: '软件录屏-时间线', preview: '软件录屏-预览' }

/**
 * 软件录屏（record_screen）：录软件自己的一块界面 seconds 秒，进素材库当 B-roll。
 * - window 整个窗口 / timeline 时间线面板 / preview 预览画面；
 * - action：play = 从 fromSec 起播放（预览在放、播放头在走）；sweep = 播放头从 fromSec 匀速扫到 toSec（时间线一格格走过去，不靠真播放）；
 *   still = 不动（录界面本身，比如素材库、面板）。
 * 和 record_timeline 共用录制通道，但不改「上一段时间线录屏」（对比宣传片还用原来那段）。
 */
export async function recordScreenArea(opts: RecordingOptions & { area?: ScreenArea; seconds?: number; action?: 'play' | 'sweep' | 'still'; fromSec?: number; toSec?: number; timelineId?: string }): Promise<{ ok: true; recording: TimelineRecording } | { ok: false; message: string }> {
  if (session) return { ok: false, message: '已经在录了（先停掉上一段）' }
  const area: ScreenArea = opts.area && opts.area in AREA_SEL ? opts.area : 'window'
  const st = useEditor.getState()
  const tid = opts.timelineId ?? st.project.activeTimelineId
  const current = captureImportTarget(tid)
  if (!current()) return { ok: false, message: '录屏目标时间线不存在' }
  const sel = AREA_SEL[area]
  // 节目预览可能被素材监视器那一页盖着：先切到节目预览那一页
  if (area !== 'timeline' && !document.querySelector(AREA_SEL.preview)) {
    selectPanelTab(PANELS.preview)
    await sleep(500)
  }
  if (area !== 'timeline' && !document.querySelector(sel)) return { ok: false, message: `界面上没有「${area}」那一块（先回到剪辑页）` }
  const seconds = clamp(opts.seconds ?? 6, 1.5, 60)
  const action = opts.action ?? (area === 'timeline' ? 'sweep' : 'play')
  if (!current()) return { ok: false, message: '切换录屏面板时目标工程已改变' }
  if (useEditor.getState().project.activeTimelineId !== tid) st.setActiveTimeline(tid)
  const fps = Math.max(1, st.project.fps)
  const end = getTimeline(useEditor.getState().project, tid).clips.reduce((m, c) => Math.max(m, clipEndFrame(c)), 0)
  const from = clamp(Math.round((opts.fromSec ?? 0) * fps), 0, Math.max(0, end - 1))
  const to = clamp(Math.round((opts.toSec ?? (opts.fromSec ?? 0) + seconds) * fps), from + 1, Math.max(from + 1, end))
  st.requestPlay(false)
  useEditor.getState().setPlayhead(from, tid)
  await sleep(250)
  if (!current()) return { ok: false, message: '等待录屏期间目标工程已改变' }
  const started = await startTimelineRecording({ area, timelineId: tid, quality: opts.quality, fps: opts.fps, fit: area === 'timeline', name: AREA_NAME[area] })
  if (!started.ok) return { ok: false, message: started.message }
  const recording = session as Session | null
  if (!recording) return { ok: false, message: '录屏已结束' }
  try {
    if (area === 'timeline') fitTimeline(tid)
    await sleep(300)
    if (!stillRecording(recording)) return { ok: false, message: '目标已改变或录制已结束' }
    const t0 = performance.now()
    if (action === 'play') useEditor.getState().requestPlay(true)
    for (; ;) {
      if (!stillRecording(recording)) return { ok: false, message: '目标已改变或录制已结束' }
      const u = (performance.now() - t0) / (seconds * 1000)
      if (action === 'sweep') useEditor.getState().setPlayhead(Math.round(from + (to - from) * clamp(u, 0, 1)), tid)
      if (u >= 1) break
      await sleep(30)
    }
    return await stopTimelineRecording({ sweepSec: 0, mode: 'process', remember: false })
  } finally {
    if (action === 'play' && current() && useEditor.getState().project.activeTimelineId === tid && (!session || session === recording)) {
      useEditor.getState().requestPlay(false)
    }
  }
}

export async function cancelTimelineRecording(): Promise<boolean> {
  const s = session
  if (!s || s.ending) return false
  s.ending = true
  await stopRecorder(s)
  const id = s.fileId
  await teardown()
  await window.desktop.tutorialCancelFile(id).catch(() => false)
  return true
}
