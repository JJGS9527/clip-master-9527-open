import { create } from 'zustand'
import { clipEndFrame, getTimeline } from '@kb/project-schema'
import { playheadOf, toolEditor as useEditor } from '../store'
import { queueImportedTranscripts } from './asrQueue'
import { completeAssets } from './completeAsset'
import { historyGroup } from './history'
import { uiAction, uiFail, uiWarn } from './uiLog'

/**
 * 时间线工具栏「旁白」：用麦克风录一段旁白，录完放到时间线的音频轨上，同时进素材库。
 *
 * 流程：拿麦克风 →（倒数）→ 记下播放头 → 开录（可选同时播放时间线、播放时静音）→
 * 停止 → MediaRecorder 的 webm 解码成 PCM → 编码成单声道 16 位 wav →
 * 主进程写进资产目录「旁白录音」→ 导入成素材 → 放到起录时播放头所在的那一帧。
 *
 * 状态放在模块级 store 里：录的过程中把控制面板收起来，录音照样在继续，再打开面板能停。
 */

export type NarrationPhase = 'idle' | 'starting' | 'countdown' | 'recording' | 'saving' | 'done' | 'error'

export type NarrationOptions = {
  /** 麦克风 deviceId，空 = 系统默认 */
  deviceId: string
  /** 录到哪条音频轨；空 = 自动（找一条这段时间空着的配音轨，没有就新建） */
  trackId: string
  /** 开录前倒数 3 秒 */
  countdown: boolean
  /** 录音的同时从播放头开始播放时间线 */
  playTimeline: boolean
  /** 播放时间线时把预览静音（没戴耳机时时间线的声音会被麦克风录进去） */
  muteWhilePlaying: boolean
  /** 浏览器自带的降噪 */
  noiseSuppression: boolean
}

type NarrationState = {
  phase: NarrationPhase
  /** 倒数剩几秒 */
  countdownLeft: number
  elapsedMs: number
  /** 麦克风电平 0–1 */
  level: number
  message: string
  /** 控制面板开着没有（按钮在时间线工具栏上，面板挂在 App 上，所以开关放在这里） */
  panelOpen: boolean
  /** 面板是从哪条时间线的工具栏打开的：录到这条时间线上；空 = 当前时间线 */
  timelineId: string
}

export const useNarration = create<NarrationState>(() => ({
  phase: 'idle',
  countdownLeft: 0,
  elapsedMs: 0,
  level: 0,
  message: '',
  panelOpen: false,
  timelineId: ''
}))

/** 时间线工具栏「旁白」按钮：开 / 关面板。录音中换了一条时间线点，也只是把面板叫出来，不改正在录的目标 */
export function toggleNarrationPanel(timelineId: string): void {
  const state = useNarration.getState()
  if (state.panelOpen && (state.timelineId === timelineId || narrationBusy())) {
    useNarration.setState({ panelOpen: false })
    return
  }
  useNarration.setState(narrationBusy() ? { panelOpen: true } : { panelOpen: true, timelineId })
}

export function closeNarrationPanel(): void {
  useNarration.setState({ panelOpen: false })
}

/** 面板指向的时间线（被删了就退回当前时间线） */
export function narrationTimelineId(): string {
  const project = useEditor.getState().project
  const id = useNarration.getState().timelineId
  return project.timelines.some((item) => item.id === id) ? id : project.activeTimelineId
}

const OPTS_KEY = 'kb.narration.options'
const DEFAULT_OPTIONS: NarrationOptions = {
  deviceId: '',
  trackId: '',
  countdown: true,
  playTimeline: true,
  muteWhilePlaying: true,
  noiseSuppression: true
}

export function loadNarrationOptions(): NarrationOptions {
  try {
    const raw = localStorage.getItem(OPTS_KEY)
    if (!raw) return { ...DEFAULT_OPTIONS }
    const saved = JSON.parse(raw) as Partial<NarrationOptions>
    return {
      deviceId: typeof saved.deviceId === 'string' ? saved.deviceId : DEFAULT_OPTIONS.deviceId,
      trackId: typeof saved.trackId === 'string' ? saved.trackId : DEFAULT_OPTIONS.trackId,
      countdown: typeof saved.countdown === 'boolean' ? saved.countdown : DEFAULT_OPTIONS.countdown,
      playTimeline: typeof saved.playTimeline === 'boolean' ? saved.playTimeline : DEFAULT_OPTIONS.playTimeline,
      muteWhilePlaying:
        typeof saved.muteWhilePlaying === 'boolean' ? saved.muteWhilePlaying : DEFAULT_OPTIONS.muteWhilePlaying,
      noiseSuppression:
        typeof saved.noiseSuppression === 'boolean' ? saved.noiseSuppression : DEFAULT_OPTIONS.noiseSuppression
    }
  } catch {
    return { ...DEFAULT_OPTIONS }
  }
}

export function saveNarrationOptions(options: NarrationOptions): void {
  try {
    localStorage.setItem(OPTS_KEY, JSON.stringify(options))
  } catch {
    // 存不了就只在这次会话里生效
  }
}

export function narrationBusy(): boolean {
  const phase = useNarration.getState().phase
  return phase === 'starting' || phase === 'countdown' || phase === 'recording' || phase === 'saving'
}

/** 一次录音的运行时资源 */
type Session = {
  stream: MediaStream
  recorder: MediaRecorder | null
  chunks: Blob[]
  audio: AudioContext
  analyser: AnalyserNode
  timer: number
  /** 起录时的时间线和播放头 */
  timelineId: string
  startFrame: number
  startedAt: number
  /** 是我们让时间线开始播放的（停的时候要停回去） */
  startedPlayback: boolean
  /** 静音前的预览音量；null = 没动过 */
  savedVolume: number | null
  options: NarrationOptions
  cancelled: boolean
  countdownTimer: number
}

let session: Session | null = null

function set(patch: Partial<NarrationState>): void {
  useNarration.setState(patch)
}

function pickMime(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
  return candidates.find((type) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) ?? ''
}

function stamp(date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}-${pad(
    date.getMinutes()
  )}-${pad(date.getSeconds())}`
}

/** 单声道 16 位 PCM wav（立体声麦克风先混成单声道：旁白不需要两路，文件小一半） */
function encodeMonoWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const dataBytes = samples.length * 2
  const bytes = new Uint8Array(44 + dataBytes)
  const view = new DataView(bytes.buffer)
  const ascii = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i))
  }
  ascii(0, 'RIFF')
  view.setUint32(4, 36 + dataBytes, true)
  ascii(8, 'WAVE')
  ascii(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  ascii(36, 'data')
  view.setUint32(40, dataBytes, true)
  let offset = 44
  for (let i = 0; i < samples.length; i += 1) {
    const v = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, Math.round(v < 0 ? v * 0x8000 : v * 0x7fff), true)
    offset += 2
  }
  return bytes
}

function mixDown(buffer: AudioBuffer): Float32Array {
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0)
  const out = new Float32Array(buffer.length)
  for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
    const data = buffer.getChannelData(ch)
    for (let i = 0; i < out.length; i += 1) out[i] += data[i]
  }
  const k = 1 / buffer.numberOfChannels
  for (let i = 0; i < out.length; i += 1) out[i] *= k
  return out
}

/** 把时间线播放 / 静音还原，关掉麦克风 */
function releaseSession(s: Session): void {
  window.clearInterval(s.timer)
  window.clearInterval(s.countdownTimer)
  for (const track of s.stream.getTracks()) track.stop()
  void s.audio.close().catch(() => undefined)
  const editor = useEditor.getState()
  if (s.startedPlayback && editor.playing) editor.setPlaying(false)
  if (s.savedVolume !== null) editor.setPreviewVolume(s.savedVolume)
}

function beginRecording(s: Session): void {
  const editor = useEditor.getState()
  // 起点按「真正开录那一刻」的播放头算：倒数期间用户还可能挪了播放头
  s.timelineId = narrationTimelineId()
  // 播放走的是当前时间线：要边播边录，先把录音的那条切成当前
  if (s.options.playTimeline && editor.project.activeTimelineId !== s.timelineId) editor.setActiveTimeline(s.timelineId)
  s.startFrame = playheadOf(useEditor.getState(), s.timelineId)
  const mimeType = pickMime()
  let recorder: MediaRecorder
  try {
    recorder = mimeType ? new MediaRecorder(s.stream, { mimeType }) : new MediaRecorder(s.stream)
  } catch (error) {
    releaseSession(s)
    session = null
    set({ phase: 'error', message: uiFail('narration', '这台机器上建不了录音器', error, { mimeType }) })
    return
  }
  s.recorder = recorder
  recorder.ondataavailable = (event) => {
    if (event.data.size) s.chunks.push(event.data)
  }
  recorder.start(1000)
  s.startedAt = performance.now()
  if (s.options.playTimeline) {
    if (s.options.muteWhilePlaying) {
      s.savedVolume = editor.previewVolume
      editor.setPreviewVolume(0)
    }
    if (!editor.playing) {
      editor.requestPlay(true)
      s.startedPlayback = true
    }
  }
  const meter = new Float32Array(s.analyser.fftSize)
  s.timer = window.setInterval(() => {
    s.analyser.getFloatTimeDomainData(meter)
    let peak = 0
    for (let i = 0; i < meter.length; i += 1) peak = Math.max(peak, Math.abs(meter[i]))
    set({ elapsedMs: performance.now() - s.startedAt, level: peak })
  }, 100)
  set({ phase: 'recording', elapsedMs: 0, level: 0, countdownLeft: 0, message: '' })
  uiAction('narration', '开始录旁白', {
    timelineId: s.timelineId,
    起点帧: s.startFrame,
    mimeType: recorder.mimeType,
    播放时间线: s.options.playTimeline,
    播放时静音: s.options.playTimeline && s.options.muteWhilePlaying
  })
}

export async function startNarration(options: NarrationOptions): Promise<void> {
  if (session || narrationBusy()) return
  if (!navigator.mediaDevices?.getUserMedia) {
    set({ phase: 'error', message: '这个环境拿不到麦克风' })
    return
  }
  set({ phase: 'starting', message: '正在打开麦克风…', elapsedMs: 0, level: 0 })
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: options.deviceId ? { exact: options.deviceId } : undefined,
        echoCancellation: true,
        noiseSuppression: options.noiseSuppression,
        autoGainControl: false,
        channelCount: 1
      }
    })
  } catch (error) {
    const name = error instanceof DOMException ? error.name : ''
    const hint =
      name === 'NotFoundError' || name === 'OverconstrainedError'
        ? '没找到选中的麦克风，插好后重选一次'
        : name === 'NotAllowedError'
          ? '麦克风权限被拒绝（Windows 设置 → 隐私 → 麦克风，允许桌面应用使用）'
          : name === 'NotReadableError'
            ? '麦克风被别的程序占用了'
            : '打不开麦克风'
    set({ phase: 'error', message: uiFail('narration', hint, error, { deviceId: options.deviceId || '默认' }) })
    return
  }
  const audio = new AudioContext()
  const analyser = audio.createAnalyser()
  analyser.fftSize = 1024
  audio.createMediaStreamSource(stream).connect(analyser)
  const s: Session = {
    stream,
    recorder: null,
    chunks: [],
    audio,
    analyser,
    timer: 0,
    timelineId: '',
    startFrame: 0,
    startedAt: 0,
    startedPlayback: false,
    savedVolume: null,
    options,
    cancelled: false,
    countdownTimer: 0
  }
  session = s
  if (!options.countdown) {
    beginRecording(s)
    return
  }
  let left = 3
  set({ phase: 'countdown', countdownLeft: left, message: '' })
  s.countdownTimer = window.setInterval(() => {
    if (session !== s) return
    left -= 1
    if (left > 0) {
      set({ countdownLeft: left })
      return
    }
    window.clearInterval(s.countdownTimer)
    beginRecording(s)
  }, 1000)
}

/** 放弃这一段（倒数中也能取消），不落盘 */
export function cancelNarration(): void {
  const s = session
  if (!s) return
  s.cancelled = true
  session = null
  try {
    if (s.recorder && s.recorder.state !== 'inactive') s.recorder.stop()
  } catch {
    // 停不了也无所谓，下面整条流都关掉
  }
  releaseSession(s)
  set({ phase: 'idle', level: 0, countdownLeft: 0, message: '已放弃这段录音' })
  uiAction('narration', '放弃旁白录音')
}

/** 停止并保存：落盘 → 进素材库 → 放到音频轨 */
export async function stopNarration(): Promise<void> {
  const s = session
  if (!s) return
  if (!s.recorder) {
    // 还在倒数就点了停止 = 取消
    cancelNarration()
    return
  }
  session = null
  const recorder = s.recorder
  const elapsedMs = performance.now() - s.startedAt
  set({ phase: 'saving', level: 0, message: '正在保存…' })
  await new Promise<void>((resolve) => {
    if (recorder.state === 'inactive') {
      resolve()
      return
    }
    recorder.onstop = () => resolve()
    recorder.stop()
  })
  releaseSession(s)
  try {
    const blob = new Blob(s.chunks, { type: recorder.mimeType || 'audio/webm' })
    if (!blob.size) throw new Error('没有录到数据')
    const decoder = new AudioContext()
    let decoded: AudioBuffer
    try {
      decoded = await decoder.decodeAudioData(await blob.arrayBuffer())
    } finally {
      void decoder.close().catch(() => undefined)
    }
    const wav = encodeMonoWav(mixDown(decoded), decoded.sampleRate)
    const written = await window.desktop.narrationSave(`旁白 ${stamp()}`, wav)
    if (!written.ok || !written.path) throw new Error(written.message || '写文件失败')
    const message = await placeNarration(written.path, s)
    set({ phase: 'done', message })
    uiAction('narration', '旁白录音已保存', { path: written.path, 秒: Number((elapsedMs / 1000).toFixed(1)) })
  } catch (error) {
    set({ phase: 'error', message: uiFail('narration', '旁白录音没保存成', error, { 录了秒: Math.round(elapsedMs / 1000) }) })
  }
}

/** 调用方选的轨能不能直接用：存在、是音频轨、没锁、这段时间空着 */
function usableTrack(trackId: string, timelineId: string, from: number, to: number): boolean {
  if (!trackId) return false
  const timeline = getTimeline(useEditor.getState().project, timelineId)
  const track = timeline.tracks.find((item) => item.id === trackId)
  if (!track || track.kind !== 'audio' || track.locked) return false
  return !timeline.clips.some((clip) => clip.trackId === trackId && clip.startFrame < to && from < clipEndFrame(clip))
}

async function placeNarration(path: string, s: Session): Promise<string> {
  const editor = useEditor.getState()
  const fps = editor.project.fps
  const raw = await window.desktop.importMediaPaths([path], fps)
  const assets = await completeAssets(raw.assets, fps)
  const asset = assets[0]
  if (!asset) return `录音已保存到 ${path}，但导入素材库失败：${raw.errors[0] ?? '未知原因'}`
  // 录的时候时间线被删了 / 换了工程：放到当前时间线
  const project = useEditor.getState().project
  const timelineId = project.timelines.some((item) => item.id === s.timelineId) ? s.timelineId : project.activeTimelineId
  const from = s.startFrame
  const to = from + Math.max(1, asset.durationFrames || Math.round(asset.durationSec * fps))
  let fallback = false
  let landed: { trackId: string; startFrame: number } | null = null
  historyGroup('录制旁白', () => {
    const state = useEditor.getState()
    state.addAssets(assets)
    let trackId = s.options.trackId
    if (!usableTrack(trackId, timelineId, from, to)) {
      fallback = Boolean(trackId)
      trackId = state.ensureAudioTrack('voice', from, to, timelineId)
    }
    if (!trackId) return
    const before = new Set(getTimeline(useEditor.getState().project, timelineId).clips.map((clip) => clip.id))
    state.addAssetToTrack(asset.id, trackId, from, timelineId)
    const created = getTimeline(useEditor.getState().project, timelineId).clips.find((clip) => !before.has(clip.id))
    if (created) {
      landed = { trackId, startFrame: created.startFrame }
      useEditor.getState().selectClip(created.id)
    }
  })
  queueImportedTranscripts(assets)
  const sec = asset.durationSec.toFixed(1)
  if (!landed) {
    uiWarn('narration', '旁白已入库但没放上时间线', { path, timelineId })
    return `旁白 ${sec} 秒已进素材库，但没能放到时间线上（没有可用的音频轨），可以从素材库拖上去`
  }
  const spot = landed as { trackId: string; startFrame: number }
  const trackName =
    getTimeline(useEditor.getState().project, timelineId).tracks.find((track) => track.id === spot.trackId)?.name ?? '音频轨'
  const note = fallback ? '（选的那条轨这段时间被占了，换了一条）' : ''
  return `已录好旁白 ${sec} 秒，放在「${trackName}」${note}，素材库里也有了`
}
