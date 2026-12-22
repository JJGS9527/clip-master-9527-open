/**
 * AI 音乐窗口的「视频扒谱」页：把「音符往下落到键盘上」的钢琴卷帘视频（Rousseau / Synthesia 这一类）转成 MIDI。
 *
 * 左边是预览窗口：<video> 上叠一层 canvas。
 * - 标定后：画判定线、采样区、C 键位置，判定线可以直接拖。
 * - 识别中：画面跟着识别进度走，叠上这一帧的实时检测（黄框）和已经定下来的音（绿框）。
 * - 识别完：可以播放、逐帧走；当前帧里看得见的音符画成框（左手蓝 / 右手粉 / 未标记白），点选、Shift 点选、拖框选，
 *   再按 L / R 标左右手。
 * 右边是参数、结果和输出（打开到钢琴卷帘 / 导出 .mid）。
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { needsPianoCalibration, type PianoVideoLane } from '../../../shared/pianoVideo'
import { droppedFilePaths } from '../lib/dnd'
import { buildSong, HAND_COLORS, HAND_LABELS, frameAt, noteLabel, rollToScreenY, seekTimeOf, visibleBoxes, type NoteBox, type PvHand } from '../lib/pianoVideo'
import { RollTransport } from '../lib/music/songAudio'
import { uiFail } from '../lib/uiLog'
import { usePianoVideo } from '../store/pianoVideoStore'

const VIDEO_EXT = /\.(mp4|mov|mkv|webm|m4v|avi)$/i

/** 画布按设备像素比放大，坐标仍按 CSS 像素写 */
function fit(canvas: HTMLCanvasElement | null, w: number, h: number): CanvasRenderingContext2D | null {
  if (!canvas || w <= 0 || h <= 0) return null
  const dpr = window.devicePixelRatio || 1
  const W = Math.max(1, Math.round(w * dpr))
  const H = Math.max(1, Math.round(h * dpr))
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  canvas.style.width = `${w}px`
  canvas.style.height = `${h}px`
  const g = canvas.getContext('2d')
  g?.setTransform(dpr, 0, 0, dpr, 0, 0)
  return g
}

function capture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId)
  } catch {
    // 指针已经不在了（极少数时序）：手势照样能做
  }
}

function formatTime(sec: number): string {
  const cs = Math.max(0, Math.round(sec * 100))
  return `${Math.floor(cs / 6000)}:${((cs % 6000) / 100).toFixed(2).padStart(5, '0')}`
}

/** 视频内容在容器里的位置（object-fit: contain） */
function contentRect(w: number, h: number, W: number, H: number): { scale: number; ox: number; oy: number } {
  const scale = Math.min(w / Math.max(1, W), h / Math.max(1, H))
  return { scale, ox: (w - W * scale) / 2, oy: (h - H * scale) / 2 }
}

type StageApi = {
  goFrame: (k: number) => void
  step: (delta: number) => void
  toggle: () => void
  frame: () => number
  lastFrame: () => number
  selectVisible: () => void
}

type Drag =
  | { kind: 'hit'; pointerId: number }
  | { kind: 'marquee'; x0: number; y0: number; x1: number; y1: number; additive: boolean; base: number[] }

/** 切到别的页签再切回来（组件重新挂载）时回到原来那一帧 */
let rememberedFrame = 0

// ── 预览窗口 ─────────────────────────────────────────────────────────

function PvStage({ apiRef }: { apiRef: { current: StageApi | null } }) {
  const path = usePianoVideo((s) => s.path)
  const phase = usePianoVideo((s) => s.phase)
  const cal = usePianoVideo((s) => s.calibration)
  const result = usePianoVideo((s) => s.result)
  const notes = usePianoVideo((s) => s.notes)
  const useSustain = usePianoVideo((s) => s.useSustain)
  const selected = usePianoVideo((s) => s.selected)
  const live = usePianoVideo((s) => s.live)
  const liveNotes = usePianoVideo((s) => s.liveNotes)

  const videoRef = useRef<HTMLVideoElement>(null)
  const screenRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stripRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [stripW, setStripW] = useState(0)
  const [frame, setFrameState] = useState(rememberedFrame)
  const frameRef = useRef(rememberedFrame)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [listenMidi, setListenMidi] = useState(false)
  const [preparingMidi, setPreparingMidi] = useState(false)
  const [videoError, setVideoError] = useState('')
  const drag = useRef<Drag | null>(null)
  const raf = useRef(0)
  /** 识别中的实时预览：最新一份快照 / 正在 seek 的那份 / 已经画上去的那份 */
  const liveTarget = useRef<typeof live>(null)
  const liveSeeking = useRef<typeof live>(null)
  const liveShown = useRef<typeof live>(null)
  const liveImage = useRef<HTMLCanvasElement | null>(null)

  const times = result?.frameTimes ?? []
  const fps = cal?.fps || 25
  const lastFrame = Math.max(0, (times.length || cal?.frameCount || Math.floor((cal?.duration ?? 0) * fps)) - 1)
  const reviewCal = result?.cal ?? cal
  const lanes = useMemo(() => new Map<number, PianoVideoLane>((reviewCal?.lanes ?? []).map((l) => [l.midi, l])), [reviewCal])
  const liveLanes = useMemo(() => new Map<number, PianoVideoLane>((cal?.lanes ?? []).map((l) => [l.midi, l])), [cal])
  const src = useMemo(() => (path ? window.desktop.toMediaUrl(path) : ''), [path])

  // 独立的试听通道，既不切换卷帘里正在编辑的曲子，也不把预览写入曲库。
  const comparing = listenMidi && phase === 'done' && notes.length > 0
  useEffect(() => setListenMidi(false), [path])
  useEffect(() => {
    setPreparingMidi(false)
    const video = videoRef.current
    if (!video || !comparing || muted) return
    const song = buildSong(notes, '扒谱试听', useSustain)
    if (!song) return
    const bps = song.bpm / 60
    const player = new RollTransport(() => song, state => setPreparingMidi(state.preparing))
    const stop = (): void => player.stop()
    const start = (): void => {
      if (video.paused || video.seeking || video.ended || video.readyState < 2) return
      void player.play(lead => (video.currentTime + lead) * bps).catch((error: unknown) => {
        setListenMidi(false)
        usePianoVideo.setState({ message: uiFail('pianoVideo', 'MIDI 试听失败', error) })
      })
    }
    const sync = (): void => {
      const beat = player.position()
      if (beat !== null && Math.abs(beat / bps - video.currentTime) > 0.12) start()
    }
    video.addEventListener('playing', start)
    video.addEventListener('waiting', stop)
    video.addEventListener('seeking', stop)
    video.addEventListener('pause', stop)
    video.addEventListener('timeupdate', sync)
    start()
    return () => {
      player.stop(false)
      video.removeEventListener('playing', start)
      video.removeEventListener('waiting', stop)
      video.removeEventListener('seeking', stop)
      video.removeEventListener('pause', stop)
      video.removeEventListener('timeupdate', sync)
    }
  }, [comparing, muted, notes, useSustain])

  const setFrame = useCallback((k: number) => {
    frameRef.current = k
    rememberedFrame = k
    setFrameState(k)
  }, [])

  // ── 画 ──

  const draw = useCallback(() => {
    raf.current = 0
    const s = usePianoVideo.getState()
    const g = fit(canvasRef.current, size.w, size.h)
    if (!g) return
    g.clearRect(0, 0, size.w, size.h)
    const c = s.calibration
    if (!c) return
    const { scale, ox, oy } = contentRect(size.w, size.h, c.width, c.height)
    const px = 1 / Math.max(1e-6, scale)
    g.save()
    g.translate(ox, oy)
    g.scale(scale, scale)

    // 下一次 seek 完成之前保留上一组画面和检测框，避免视频与 canvas 分别刷新时错帧。
    if (s.phase === 'scanning' && liveImage.current && liveShown.current) {
      g.drawImage(liveImage.current, 0, 0, c.width, c.height)
    }
    const showGuides = s.phase === 'ready' || s.phase === 'calibrating' || s.dirty
    if (showGuides) {
      // 采样区外压暗一点：一眼看出算法只看哪一条
      g.fillStyle = 'rgba(0,0,0,0.35)'
      g.fillRect(0, 0, c.width, c.scanTop)
      g.fillRect(0, c.scanBottom, c.width, c.hitY - c.scanBottom)
      g.strokeStyle = 'rgba(250,204,21,0.8)'
      g.lineWidth = px
      g.setLineDash([6 * px, 4 * px])
      g.strokeRect(0.5, c.scanTop, c.width - 1, c.scanBottom - c.scanTop)
      g.setLineDash([])
    }
    // 判定线 + 每个键的车道刻度 + C 键名
    g.strokeStyle = '#22d3ee'
    g.lineWidth = 2 * px
    g.beginPath()
    g.moveTo(0, c.hitY)
    g.lineTo(c.width, c.hitY)
    g.stroke()
    if (showGuides || s.phase === 'scanning') {
      g.font = `${11 * px}px system-ui, sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'top'
      for (const lane of c.lanes) {
        const half = lane.black ? c.blackHalf : c.whiteHalf
        g.fillStyle = lane.black ? 'rgba(34,211,238,0.55)' : 'rgba(34,211,238,0.9)'
        g.fillRect(lane.cx - half, c.hitY - (lane.black ? 10 : 6) * px, half * 2, 2 * px)
        if (lane.midi % 12 === 0) {
          g.fillStyle = 'rgba(8,10,14,0.75)'
          g.fillRect(lane.cx - 15 * px, c.hitY + 4 * px, 30 * px, 15 * px)
          g.fillStyle = '#a5f3fc'
          g.fillText(noteLabel(lane.midi), lane.cx, c.hitY + 5 * px)
        }
      }
    }

    const drawBox = (b: { x0: number; x1: number; y0: number; y1: number }, stroke: string, fill: string | null, width: number, label?: string): void => {
      if (fill) {
        g.fillStyle = fill
        g.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)
      }
      g.strokeStyle = stroke
      // 小窗口里短音只有几像素，框线要给音块本身留出空间。
      g.lineWidth = Math.min(width * px, Math.max(px * 0.8, Math.min(b.x1 - b.x0, b.y1 - b.y0) * 0.24))
      g.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)
      if (label && (b.y1 - b.y0) / px >= 14 && (b.x1 - b.x0) / px >= 16) {
        g.fillStyle = 'rgba(8,10,14,0.85)'
        g.font = `${10 * px}px system-ui, sans-serif`
        g.textAlign = 'center'
        g.textBaseline = 'bottom'
        g.fillText(label, (b.x0 + b.x1) / 2, b.y1 - 2 * px)
      }
    }

    if (s.phase === 'scanning') {
      const shown = liveShown.current
      if (shown) {
        // 已经定下来的音（绿）+ 这一帧的实时检测（黄）
        for (const n of s.liveNotes) {
          const lane = liveLanes.get(n.midi)
          if (!lane) continue
          const y1 = Math.min(c.hitY, rollToScreenY(n.rollStart, shown.scroll, c.hitY))
          const y0 = Math.max(0, rollToScreenY(n.rollEnd, shown.scroll, c.hitY))
          if (y1 <= y0) continue
          const half = lane.black ? c.blackHalf : c.whiteHalf
          drawBox({ x0: lane.cx - half, x1: lane.cx + half, y0, y1 }, '#4ade80', 'rgba(74,222,128,0.18)', 1.5)
        }
        const L = shown.live
        for (let i = 0; i + 2 < L.length; i += 3) {
          const lane = liveLanes.get(L[i])
          if (!lane) continue
          const y1 = rollToScreenY(L[i + 1], shown.scroll, c.hitY)
          const y0 = rollToScreenY(L[i + 2], shown.scroll, c.hitY)
          const half = lane.black ? c.blackHalf : c.whiteHalf
          const inset = Math.min(2 * px, half * 0.3)
          drawBox({ x0: lane.cx - half + inset, x1: lane.cx + half - inset, y0, y1 }, '#facc15', null, 1.5)
        }
      }
    } else if (s.result && reviewCal) {
      const k = Math.min(s.result.scroll.length - 1, Math.max(0, frameRef.current))
      const boxes = visibleBoxes(s.notes, lanes, s.result.cal, s.result.scroll[k] ?? 0)
      const sel = new Set(s.selected)
      for (const b of boxes) {
        const color = HAND_COLORS[b.note.hand ?? 'none']
        if (sel.has(b.note.id)) drawBox(b, '#ffffff', 'rgba(255,255,255,0.32)', 3, noteLabel(b.note.midi))
        else drawBox(b, color, b.note.hand ? `${color}40` : 'rgba(226,232,240,0.10)', 2, noteLabel(b.note.midi))
      }
    }

    const d = drag.current
    if (d?.kind === 'marquee') {
      g.setLineDash([5 * px, 4 * px])
      g.strokeStyle = '#e2e8f0'
      g.lineWidth = px
      g.strokeRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0))
      g.setLineDash([])
    }
    g.restore()
  }, [size, lanes, liveLanes, reviewCal])

  const requestDraw = useCallback(() => {
    if (!raf.current) raf.current = requestAnimationFrame(draw)
  }, [draw])

  useEffect(() => requestDraw(), [requestDraw, phase, cal, result, notes, selected, frame, liveNotes])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  // ── 时间轴缩略图：整首的音（按手上色）+ 播放头 ──

  const drawStrip = useCallback(() => {
    const canvas = stripRef.current
    const h = 40
    const g = fit(canvas, stripW, h)
    if (!g) return
    g.fillStyle = '#0b0d11'
    g.fillRect(0, 0, stripW, h)
    const s = usePianoVideo.getState()
    const c = s.calibration
    const duration = c?.duration || (s.result ? s.result.frameTimes[s.result.frameTimes.length - 1] : 0) || 1
    const lo = c?.lanes[0]?.midi ?? 21
    const hi = c?.lanes[c.lanes.length - 1]?.midi ?? 108
    const yOf = (midi: number): number => h - 3 - ((midi - lo) / Math.max(1, hi - lo)) * (h - 6)
    if (s.phase === 'scanning') {
      const lv = s.live
      if (lv && lv.time > 0) {
        g.fillStyle = 'rgba(59,130,246,0.12)'
        g.fillRect(0, 0, (lv.time / duration) * stripW, h)
        const pps = lv.scroll / Math.max(0.01, lv.time)
        g.fillStyle = '#4ade80'
        for (const n of s.liveNotes) g.fillRect((n.rollStart / Math.max(1, pps) / duration) * stripW, yOf(n.midi) - 1, 2, 2)
      }
      return
    }
    for (const n of s.notes) {
      g.fillStyle = HAND_COLORS[n.hand ?? 'none']
      const x = (n.start / duration) * stripW
      if (s.useSustain && n.sustainEnd && n.sustainEnd > n.end) {
        g.globalAlpha = 0.38
        g.fillRect((n.end / duration) * stripW, yOf(n.midi) - 1, ((n.sustainEnd - n.end) / duration) * stripW, 2)
        g.globalAlpha = 1
      }
      g.fillRect(x, yOf(n.midi) - 1, Math.max(1.5, ((n.end - n.start) / duration) * stripW), 2)
    }
    const t = s.result?.frameTimes[frameRef.current] ?? (videoRef.current?.currentTime ?? 0)
    g.fillStyle = '#ff4d4f'
    g.fillRect(Math.round((t / duration) * stripW), 0, 2, h)
  }, [stripW])

  useEffect(() => drawStrip(), [drawStrip, phase, notes, frame, liveNotes, result, useSustain])

  // ── 尺寸 ──

  useLayoutEffect(() => {
    const el = screenRef.current
    const strip = stripRef.current?.parentElement
    if (!el) return
    const measure = (): void => {
      setSize({ w: el.clientWidth, h: el.clientHeight })
      if (strip) setStripW(strip.clientWidth)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    if (strip) ro.observe(strip)
    return () => ro.disconnect()
  }, [])

  // ── 视频帧 ↔ 帧号 ──

  const syncFromVideo = useCallback(
    (mediaTime: number) => {
      const s = usePianoVideo.getState()
      const ts = s.result?.frameTimes ?? []
      // 还没识别（没有逐帧时间）时帧号只用来显示，按恒定帧率估
      const k = ts.length ? frameAt(ts, mediaTime) : Math.max(0, Math.floor(mediaTime * fps + 1e-6))
      if (k !== frameRef.current) setFrame(k)
      requestDraw()
    },
    [fps, requestDraw, setFrame]
  )

  // 播放中每出一帧回调一次（mediaTime = 这一帧的真实 pts），叠加层跟着画面走，不会差一帧
  useEffect(() => {
    const v = videoRef.current
    if (!v || !playing) return
    let handle = 0
    let stopped = false
    const onFrame = (_now: number, meta: VideoFrameCallbackMetadata): void => {
      if (stopped) return
      syncFromVideo(meta.mediaTime)
      handle = v.requestVideoFrameCallback(onFrame)
    }
    handle = v.requestVideoFrameCallback(onFrame)
    return () => {
      stopped = true
      v.cancelVideoFrameCallback(handle)
    }
  }, [playing, syncFromVideo])

  const pumpLive = useCallback(() => {
    const v = videoRef.current
    if (!v || liveSeeking.current || v.seeking || v.readyState < 1) return
    const target = liveTarget.current
    if (!target || target === liveShown.current) return
    liveSeeking.current = target
    v.currentTime = Math.max(0, target.time + 0.25 / fps)
  }, [fps])

  useEffect(() => {
    liveTarget.current = live
  }, [live])

  useEffect(() => {
    if (phase !== 'scanning') {
      liveTarget.current = null
      liveShown.current = null
      liveSeeking.current = null
      liveImage.current = null
      return
    }
    const v = videoRef.current
    if (v && !v.paused) v.pause()
    // 一个计时器只取最新进度。长 GOP 的 60fps 视频频繁 seek 会连带拖慢整首扫描。
    pumpLive()
    const timer = window.setInterval(pumpLive, 420)
    return () => window.clearInterval(timer)
  }, [phase, pumpLive])

  const onSeeked = (): void => {
    const v = videoRef.current
    if (!v) return
    if (liveSeeking.current && usePianoVideo.getState().phase === 'scanning') {
      if (v.seeking || v.readyState < 2 || !v.videoWidth) {
        liveSeeking.current = null
        return
      }
      const img = liveImage.current ?? document.createElement('canvas')
      const w = Math.min(v.videoWidth, 1280)
      const h = Math.max(1, Math.round(w * v.videoHeight / v.videoWidth))
      if (img.width !== w) img.width = w
      if (img.height !== h) img.height = h
      img.getContext('2d')?.drawImage(v, 0, 0, w, h)
      liveImage.current = img
      liveShown.current = liveSeeking.current
      liveSeeking.current = null
      setFrame(liveShown.current.frame)
      requestDraw()
      return
    }
    syncFromVideo(v.currentTime)
  }

  const goFrame = useCallback(
    (k: number) => {
      const v = videoRef.current
      if (!v || usePianoVideo.getState().phase === 'scanning') return
      if (!v.paused) v.pause()
      const target = Math.min(lastFrame, Math.max(0, Math.round(k)))
      setFrame(target)
      v.currentTime = seekTimeOf(usePianoVideo.getState().result?.frameTimes ?? [], target, fps)
      requestDraw()
    },
    [fps, lastFrame, requestDraw, setFrame]
  )

  const toggle = useCallback(() => {
    const v = videoRef.current
    if (!v || !src || usePianoVideo.getState().phase === 'scanning') return
    if (v.paused) {
      if (frameRef.current >= lastFrame) v.currentTime = seekTimeOf(usePianoVideo.getState().result?.frameTimes ?? [], 0, fps)
      void v.play().catch((error: unknown) => usePianoVideo.setState({ message: uiFail('pianoVideo', '播放失败', error) }))
    } else v.pause()
  }, [fps, lastFrame, src])

  const jumpToNote = useCallback(() => {
    const s = usePianoVideo.getState()
    const chosen = new Set(s.selected)
    const first = s.notes.find(n => chosen.has(n.id)) ?? s.notes[0]
    if (first && s.result) goFrame(frameAt(s.result.frameTimes, Math.max(0, first.start - 0.45)))
  }, [goFrame])

  // 扫描预览会走到片尾。首次成功从第一个音附近开始复核，重扫和取消回到操作前的位置。
  const beforeScan = useRef<{ frame: number; hadResult: boolean } | null>(null)
  useEffect(() => {
    if (phase === 'scanning') {
      beforeScan.current ??= { frame: frameRef.current, hadResult: Boolean(result) }
    } else if (beforeScan.current) {
      const previous = beforeScan.current
      beforeScan.current = null
      if (phase === 'done' && !previous.hadResult) jumpToNote()
      else if (phase === 'done' || phase === 'ready') goFrame(previous.frame)
    }
  }, [phase, result, jumpToNote, goFrame])

  /** 当前画面里看得见的音符框 */
  const currentBoxes = useCallback((): NoteBox[] => {
    const s = usePianoVideo.getState()
    if (!s.result || s.phase === 'scanning') return []
    const k = Math.min(s.result.scroll.length - 1, Math.max(0, frameRef.current))
    return visibleBoxes(s.notes, lanes, s.result.cal, s.result.scroll[k] ?? 0)
  }, [lanes])

  apiRef.current = {
    goFrame,
    step: (delta) => goFrame(frameRef.current + delta),
    toggle,
    frame: () => frameRef.current,
    lastFrame: () => lastFrame,
    selectVisible: () => {
      const ids = currentBoxes().map((b) => b.note.id)
      usePianoVideo.getState().setSelection(ids)
      usePianoVideo.setState({ message: ids.length ? `选中了当前画面里的 ${ids.length} 个音` : '当前画面里没有音符' })
    }
  }

  // 换了视频 / 刚标定完：停在有音符的那一刻，先让人看看标定对不对
  const previewSec = cal?.previewSec ?? 0
  const hasResult = Boolean(result)
  useEffect(() => {
    const v = videoRef.current
    if (!v || !src || hasResult || phase !== 'ready') return
    if (v.readyState >= 1) v.currentTime = previewSec
  }, [src, phase, previewSec, hasResult])

  // ── 指针 ──

  const toVideo = (e: ReactPointerEvent<HTMLElement>): { x: number; y: number; scale: number } | null => {
    const c = usePianoVideo.getState().calibration
    const el = screenRef.current
    if (!c || !el) return null
    const rect = el.getBoundingClientRect()
    const { scale, ox, oy } = contentRect(rect.width, rect.height, c.width, c.height)
    return { x: (e.clientX - rect.left - ox) / scale, y: (e.clientY - rect.top - oy) / scale, scale }
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    const pt = toVideo(e)
    const s = usePianoVideo.getState()
    const c = s.calibration
    if (!pt || !c || s.jobId) return
    screenRef.current?.focus({ preventScroll: true })
    // 判定线附近：拖判定线
    if (Math.abs(pt.y - c.hitY) * pt.scale <= 6) {
      capture(e.currentTarget, e.pointerId)
      drag.current = { kind: 'hit', pointerId: e.pointerId }
      return
    }
    if (s.phase !== 'done') return
    const hit = [...currentBoxes()].reverse().find((b) => pt.x >= b.x0 && pt.x <= b.x1 && pt.y >= b.y0 && pt.y <= b.y1)
    if (hit) {
      const id = hit.note.id
      if (e.shiftKey || e.ctrlKey || e.metaKey) s.setSelection(s.selected.includes(id) ? s.selected.filter((x) => x !== id) : [...s.selected, id])
      else s.setSelection([id])
      return
    }
    capture(e.currentTarget, e.pointerId)
    const additive = e.shiftKey || e.ctrlKey || e.metaKey
    drag.current = { kind: 'marquee', x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y, additive, base: additive ? s.selected : [] }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const pt = toVideo(e)
    const d = drag.current
    const c = usePianoVideo.getState().calibration
    if (!pt || !c) return
    if (!d) {
      const el = screenRef.current
      if (el) el.style.cursor = !usePianoVideo.getState().jobId && Math.abs(pt.y - c.hitY) * pt.scale <= 6 ? 'ns-resize' : 'default'
      return
    }
    if (d.kind === 'hit') {
      usePianoVideo.getState().patchCalibration({ hitY: pt.y })
      requestDraw()
      return
    }
    d.x1 = pt.x
    d.y1 = pt.y
    const x0 = Math.min(d.x0, d.x1)
    const x1 = Math.max(d.x0, d.x1)
    const y0 = Math.min(d.y0, d.y1)
    const y1 = Math.max(d.y0, d.y1)
    const ids = currentBoxes()
      .filter((b) => b.x1 >= x0 && b.x0 <= x1 && b.y1 >= y0 && b.y0 <= y1)
      .map((b) => b.note.id)
    usePianoVideo.getState().setSelection([...new Set([...d.base, ...ids])])
    requestDraw()
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const d = drag.current
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (d?.kind === 'marquee' && Math.abs(d.x1 - d.x0) < 3 && Math.abs(d.y1 - d.y0) < 3 && !d.additive) {
      // 在空白处点了一下：取消选择
      usePianoVideo.getState().setSelection([])
    }
    requestDraw()
  }

  // ── 时间轴缩略图：点 / 拖 = 跳到那个时刻 ──

  const stripDrag = useRef(false)
  const seekStrip = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const s = usePianoVideo.getState()
    const c = s.calibration
    if (!c || s.phase === 'scanning') return
    const rect = e.currentTarget.getBoundingClientRect()
    const t = ((e.clientX - rect.left) / Math.max(1, rect.width)) * (c.duration || 1)
    const ts = s.result?.frameTimes ?? []
    goFrame(ts.length ? frameAt(ts, t) : Math.round(t * fps))
  }

  const scanning = phase === 'scanning'
  const hasNotes = notes.length > 0 && phase === 'done'
  const curTime = times[frame] ?? frame / fps
  const totalTime = times[times.length - 1] ?? cal?.duration ?? 0

  return (
    <div className="pv-stage">
      <div
        ref={screenRef}
        className="pv-screen"
        tabIndex={-1}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {src ? (
          <video
            ref={videoRef}
            className="pv-video"
            src={src}
            preload="auto"
            muted={muted || comparing}
            playsInline
            onLoadedMetadata={(e) => {
              setVideoError('')
              const v = e.currentTarget
              const s = usePianoVideo.getState()
              if (!s.result && s.calibration) v.currentTime = s.calibration.previewSec
              else if (s.result) v.currentTime = seekTimeOf(s.result.frameTimes, frameRef.current, fps)
            }}
            onSeeked={onSeeked}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => setVideoError('视频读不出来：文件可能被移走或改名了，重新选一次')}
          />
        ) : (
          <div className="pv-empty">
            <p>把钢琴卷帘视频拖进来，或者点下面的按钮选一个。</p>
            <p className="pv-empty__hint">只支持「音符往下落到键盘上」的那一类（Rousseau / Synthesia 风格），键盘要横贯画面。</p>
            <button type="button" className="btn btn--primary" onClick={() => void usePianoVideo.getState().pickVideo()}>
              选视频…
            </button>
          </div>
        )}
        <canvas ref={canvasRef} className="pv-overlay" />
        {videoError ? <div className="pv-error">{videoError}</div> : null}
        {phase === 'calibrating' ? <div className="pv-badge">正在标定…</div> : null}
        {scanning ? <div className="pv-badge">识别中 · 黄框 = 这一帧看到的 · 绿框 = 已经定下来的音</div> : null}
      </div>
      <div className="pv-transport">
        <div className="pv-nav">
          <button type="button" className="btn btn--mini" disabled={!src || scanning} onClick={() => goFrame(0)} title="到开始（Home）">
            ⏮
          </button>
          <button type="button" className="btn btn--mini" disabled={!src || scanning} onClick={() => goFrame(frameRef.current - 1)} title="上一帧（←，Shift+← 退 10 帧）">
            ◀<span> 上一帧</span>
          </button>
          <button type="button" className={`btn btn--mini pv-play${playing ? ' is-on' : ''}`} disabled={!src || scanning} onClick={toggle} title="播放 / 暂停（空格）">
            {playing ? '⏸ 暂停' : '▶ 播放'}
          </button>
          <button type="button" className="btn btn--mini" disabled={!src || scanning} onClick={() => goFrame(frameRef.current + 1)} title="下一帧（→，Shift+→ 进 10 帧）">
            <span>下一帧 </span>▶
          </button>
          <button type="button" className="btn btn--mini" disabled={!src || scanning} onClick={() => goFrame(lastFrame)} title="到最后（End）">
            ⏭
          </button>
          <span className="pv-readout" title={`帧 ${frame + 1}/${lastFrame + 1} · ${formatTime(curTime)} / ${formatTime(totalTime)}`}>
            帧 {frame + 1}<span className="pv-frame-total">/{lastFrame + 1}</span> · {formatTime(curTime)}<span className="pv-time-total"> / {formatTime(totalTime)}</span>
          </span>
        </div>
        <div className="pv-monitor">
          {hasNotes ? (
            <>
              <button type="button" className="btn btn--mini" onClick={jumpToNote} title="定位到首个音或所选音之前 0.45 秒">
                {selected.length ? '到选中音' : '到首音'}
              </button>
              <div className="pv-compare" role="group" aria-label="对照试听">
                <button type="button" aria-pressed={!comparing && !muted} disabled={!cal?.hasAudio} onClick={() => { setMuted(false); setListenMidi(false) }} title="听视频原声">原声</button>
                <button type="button" aria-pressed={comparing && !muted} onClick={() => { setMuted(false); setListenMidi(true) }} title="跟随视频播放识别出的钢琴谱，播放中可以切回原声">{preparingMidi ? '载入…' : 'MIDI'}</button>
              </div>
            </>
          ) : null}
          <label className="pr-check" title="播放时静音（只看画面）">
            <input type="checkbox" checked={muted} onChange={(e) => setMuted(e.target.checked)} />
            静音
          </label>
        </div>
        <div className="pv-output">
          {/* 输出放在走带这一行：右栏参数多，窗口矮的时候要滚到底才看得到 */}
          <button
            type="button"
            className="btn btn--mini btn--primary"
            disabled={!hasNotes}
            onClick={() => usePianoVideo.getState().openInPianoRoll()}
            title="右手 / 左手 / 未标记各一条钢琴轨，打开到「钢琴卷帘」页继续编辑。120 BPM 记谱，音符保留原视频的真实时间（MIDI 第 0 秒 = 视频第 0 秒）"
          >
            打开到钢琴卷帘
          </button>
          <button
            type="button"
            className="btn btn--mini"
            disabled={!hasNotes}
            onClick={() => void usePianoVideo.getState().exportMidi()}
            title="存成标准 .mid 文件（120 BPM，保留原视频的真实时间；左右手各一轨）"
          >
            导出 MIDI
          </button>
        </div>
      </div>
      <div className="pv-strip">
        <canvas
          ref={stripRef}
          onPointerDown={(e) => {
            stripDrag.current = true
            capture(e.currentTarget, e.pointerId)
            seekStrip(e)
          }}
          onPointerMove={(e) => {
            if (stripDrag.current) seekStrip(e)
          }}
          onPointerUp={() => {
            stripDrag.current = false
          }}
          onPointerCancel={() => {
            stripDrag.current = false
          }}
          title="整首的音（按左右手上色），点或拖动跳到那个时刻"
        />
      </div>
    </div>
  )
}

// ── 右栏 ─────────────────────────────────────────────────────────────

const SPLIT_CHOICES = [36, 41, 43, 48, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 72]

function NumberField({ label, value, min, max, step = 1, title, disabled, onCommit }: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  title?: string
  disabled?: boolean
  onCommit: (v: number) => void
}) {
  const [text, setText] = useState(String(Math.round(value)))
  useEffect(() => setText(String(Math.round(value))), [value])
  const commit = (): void => {
    const v = Number(text)
    if (Number.isFinite(v)) onCommit(Math.min(max, Math.max(min, v)))
    else setText(String(Math.round(value)))
  }
  return (
    <label className="msc-field" title={title}>
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    </label>
  )
}

function PvSide() {
  const s = usePianoVideo()
  const cal = s.calibration
  const busy = Boolean(s.jobId)
  const counts = useMemo(() => {
    let L = 0
    let R = 0
    let sustain = 0
    for (const n of s.notes) {
      if ((n.sustainEnd ?? 0) > n.end) sustain++
      if (n.hand === 'L') L += 1
      else if (n.hand === 'R') R += 1
    }
    return { L, R, sustain, none: s.notes.length - L - R }
  }, [s.notes])
  const range = useMemo(() => {
    if (!s.notes.length) return ''
    let lo = 127
    let hi = 0
    for (const n of s.notes) {
      lo = Math.min(lo, n.midi)
      hi = Math.max(hi, n.midi)
    }
    return `${noteLabel(lo)} – ${noteLabel(hi)}`
  }, [s.notes])
  const pct = s.progress && s.progress.total > 0 ? Math.min(100, (s.progress.done / s.progress.total) * 100) : 0

  return (
    <aside className="pv-side">
      <div className="msc-pane__title">视频</div>
      <div className="pv-sec">
        <div className="pv-file" title={s.path}>
          {s.path ? s.name : '还没有选视频'}
        </div>
        {cal ? (
          <div className="pv-meta">
            {cal.width}×{cal.height} · {Math.round(cal.fps * 100) / 100} fps · {formatTime(cal.duration)} · {cal.hasAudio ? '有音轨' : '没有音轨'}
          </div>
        ) : null}
        <div className="pv-row">
          <button type="button" className="btn btn--mini" disabled={busy} onClick={() => void s.pickVideo()}>
            选视频…
          </button>
          <button type="button" className="btn btn--mini" disabled={busy || !s.path} onClick={() => void s.calibrate()} title="重新抽帧找判定线和琴键（手改的参数会丢掉）">
            重新标定
          </button>
          {s.phase === 'calibrating' ? (
            <button type="button" className="btn btn--mini" onClick={() => s.cancel()}>
              取消标定
            </button>
          ) : null}
        </div>
        {s.progress?.phase === 'calibrate' ? (
          <div className="vgn-progress" title={s.progress.message}>
            <i style={{ width: `${pct}%` }} />
            <span>{s.progress.message}</span>
          </div>
        ) : null}
      </div>

      {cal ? (
        <>
          <div className="msc-pane__title">标定</div>
          <div className="pv-sec">
            <div className="pv-meta">
              认出 {cal.lanes.length} 个琴键（{cal.blackKeys === 36 && cal.lanes.length === 88 ? '完整 88 键' : `${cal.blackKeys} 个黑键`}）· 白键宽 {cal.whiteWidth.toFixed(1)}px
              {cal.scrollPerFrame ? ` · 每帧下落约 ${cal.scrollPerFrame}px` : ''}
            </div>
            <NumberField label="判定线 y" value={cal.hitY} min={40} max={cal.height - 2} disabled={busy} title="键盘顶边（音符块到这里被键盘挡住）。也可以在画面上直接拖青色那条线" onCommit={(v) => s.patchCalibration({ hitY: v })} />
            <NumberField label="采样区上沿" value={cal.scanTop} min={0} max={cal.scanBottom - 20} disabled={busy} title="只看这条带子里的音符（黄色虚线框）" onCommit={(v) => s.patchCalibration({ scanTop: v })} />
            <NumberField label="采样区下沿" value={cal.scanBottom} min={cal.scanTop + 20} max={cal.hitY} disabled={busy} title="判定线上方留出击键闪光的高度，闪光会干扰识别" onCommit={(v) => s.patchCalibration({ scanBottom: v })} />
            <NumberField label="亮度阈值" value={cal.brightness} min={20} max={250} disabled={busy} title="音符像素：最亮的颜色通道要超过它。漏音就调低，背景被当成音符就调高" onCommit={(v) => s.patchCalibration({ brightness: v })} />
            <NumberField label="饱和度 %" value={cal.saturation} min={0} max={95} disabled={busy} title="白色音块可设为 0。调高可排除闪光、灰色参考线和标题文字" onCommit={(v) => s.patchCalibration({ saturation: v })} />
            <div className="msc-field" title="键名整体移八度（键盘没露全时八度是猜的）。已经识别出的音会跟着移，左右手标记保留">
              <span>八度</span>
              <div className="pv-row">
                <button type="button" className="btn btn--mini" disabled={busy} onClick={() => s.shiftOctave(-1)}>
                  −
                </button>
                <span className="pv-oct">{cal.octaveShift > 0 ? `+${cal.octaveShift}` : cal.octaveShift}</span>
                <button type="button" className="btn btn--mini" disabled={busy} onClick={() => s.shiftOctave(1)}>
                  ＋
                </button>
                <em className="pv-dim">最低 {noteLabel(cal.lanes[0]?.midi ?? 21)} · 最高 {noteLabel(cal.lanes[cal.lanes.length - 1]?.midi ?? 108)}</em>
              </div>
            </div>
            <label className="msc-check msc-check--flush" title="分析原声中的起音。长视频分段校正音画漂移，保留和弦内部的落键先后">
              <input type="checkbox" checked={s.useAudio} disabled={busy || !cal.hasAudio} onChange={(e) => s.setUseAudio(e.target.checked)} />
              <span>用音轨校时、辨连击、估力度和核对八度{cal.hasAudio ? '' : '（这条视频没有音轨）'}</span>
            </label>
            {needsPianoCalibration(cal) ? <div className="pv-warn-line">上次使用了旧版键位，下一次识别会自动更新标定。</div> : null}
            {cal.warnings.length ? (
              <ul className="pv-warn">
                {cal.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}
            <div className="pv-row">
              {s.phase === 'scanning' ? (
                <button type="button" className="btn" onClick={() => s.cancel()}>
                  取消识别
                </button>
              ) : (
                <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void s.transcribe()}>
                  {s.result ? '重新识别' : '开始识别'}
                </button>
              )}
            </div>
            {s.progress && s.progress.phase !== 'calibrate' ? (
              <div className="vgn-progress" title={s.progress.message}>
                <i style={{ width: `${pct}%` }} />
                <span>{s.progress.message}</span>
              </div>
            ) : null}
            {s.dirty && s.result ? <div className="pv-warn-line">参数改过了：点「重新识别」才会生效（现在画面上是上一次的结果）</div> : null}
          </div>
        </>
      ) : null}

      {s.result ? (
        <>
          <div className="msc-pane__title">结果</div>
          <div className="pv-sec">
            <div className="pv-meta">
              {s.notes.length} 个音 · {range} · {s.result.frameTimes.length} 帧（配准 {s.result.registered}）· 下落 {Math.round(s.result.pxPerSec)}px/s
            </div>
            {s.result.hidden ? <div className="pv-meta">跳过未检测到键盘的 {s.result.hidden} 帧</div> : null}
            <div className="pv-meta" title="音高核对比较原声中本音和相邻半音的谐波强度，和弦、延音会影响结果。可在预览下方切换原声和 MIDI 复听。">{s.result.audio.message}</div>
            {counts.sustain ? (
              <label className="msc-check msc-check--flush" title="估计松键后仍在响的时间，保留原始音块。只延长音符，不写入踏板指令。">
                <input type="checkbox" checked={s.useSustain} disabled={busy} onChange={e => s.setUseSustain(e.target.checked)} />
                <span>按原声估算延音（{counts.sustain} 个音）</span>
              </label>
            ) : null}
            {counts.sustain ? <div className="pv-meta">影响 MIDI 试听、导出和转入卷帘。关闭后恢复原音长。</div> : null}
          </div>

          <div className="msc-pane__title">左右手</div>
          <div className="pv-sec">
            <div className="pv-hands">
              <span style={{ color: HAND_COLORS.L }}>左手 {counts.L}</span>
              <span style={{ color: HAND_COLORS.R }}>右手 {counts.R}</span>
              <span style={{ color: HAND_COLORS.none }}>未标记 {counts.none}</span>
            </div>
            <div className="pv-row">
              <span className="pv-meta">已选 {s.selected.length} 个</span>
              <button type="button" className="btn btn--mini" disabled={busy || !s.canUndoHands} onClick={s.undoHands} title="撤销左右手标记（Ctrl+Z）">撤销</button>
              <button type="button" className="btn btn--mini" disabled={busy || !s.canRedoHands} onClick={s.redoHands} title="重做左右手标记（Ctrl+Y）">重做</button>
              <button type="button" className="btn btn--mini" disabled={busy || !counts.none} onClick={() => s.setSelection(s.notes.filter((n) => !n.hand).map((n) => n.id))}>选未标记</button>
            </div>
            <div className="pv-row">
              <button type="button" className="btn btn--mini pv-hand-l" disabled={!s.selected.length} onClick={() => s.markHand('L')} title="把选中的音标成左手（L）">
                标为左手 L
              </button>
              <button type="button" className="btn btn--mini pv-hand-r" disabled={!s.selected.length} onClick={() => s.markHand('R')} title="把选中的音标成右手（R）">
                标为右手 R
              </button>
              <button type="button" className="btn btn--mini" disabled={!s.selected.length} onClick={() => s.markHand(null)} title="清除选中音的标记（U）">
                清除 U
              </button>
            </div>
            <div className="msc-field" title="低于分界音的算左手，其余算右手。有选中的音时只分选中的">
              <span>分界音</span>
              <div className="pv-row">
                <select value={s.splitMidi} onChange={(e) => s.setSplitMidi(Number(e.target.value))}>
                  {SPLIT_CHOICES.map((m) => (
                    <option key={m} value={m}>
                      {noteLabel(m)}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn btn--mini" disabled={busy} onClick={() => s.autoSplit()}>
                  {s.selected.length ? '分选中的' : '全部按它分'}
                </button>
              </div>
            </div>
            <div className="pv-tip">
              点音符 = 选中 · Shift / Ctrl 点 = 加选或去掉 · 空白处拖 = 框选 · Ctrl+A = 选当前画面全部 · Esc = 取消选择 · ← → 逐帧 · 空格 播放
            </div>
            <div className="pv-tip">
              输出在预览下方：「打开到钢琴卷帘」/「导出 MIDI」。右手、左手、未标记各一轨，120 BPM 记谱，保留原视频的真实时间。
            </div>
          </div>
        </>
      ) : null}
    </aside>
  )
}

// ── 页面 ─────────────────────────────────────────────────────────────

export function PianoVideoMidiView() {
  const message = usePianoVideo((s) => s.message)
  const progress = usePianoVideo((s) => s.progress)
  const stageApi = useRef<StageApi | null>(null)
  const [dragOver, setDragOver] = useState(false)

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const target = e.target as HTMLElement
    if (target.closest('input,textarea,select')) return
    const api = stageApi.current
    const st = usePianoVideo.getState()
    let handled = true
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (e.shiftKey) st.redoHands()
      else st.undoHands()
    }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') st.redoHands()
    else if (e.key === ' ') { if (!e.repeat) api?.toggle() }
    else if (e.key === 'ArrowLeft') api?.step(e.shiftKey ? -10 : -1)
    else if (e.key === 'ArrowRight') api?.step(e.shiftKey ? 10 : 1)
    else if (e.key === 'Home') api?.goFrame(0)
    else if (e.key === 'End') api?.goFrame(api.lastFrame())
    else if (e.key === 'Escape') st.setSelection([])
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') api?.selectVisible()
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[lru]$/i.test(e.key)) {
      const key = e.key.toLowerCase()
      const hand: PvHand | null = key === 'l' ? 'L' : key === 'r' ? 'R' : null
      if (st.selected.length) st.markHand(hand)
    } else handled = false
    if (handled) {
      // 吞掉：别让空格 / 方向键 / 单字母键漏到背后的时间线去
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const onDrop = async (e: DragEvent<HTMLDivElement>): Promise<void> => {
    setDragOver(false)
    const paths = droppedFilePaths(e.dataTransfer).filter((p) => VIDEO_EXT.test(p))
    if (!paths.length) return
    e.preventDefault()
    e.stopPropagation()
    await usePianoVideo.getState().openVideo(paths[0])
  }

  return (
    <div
      className={`pv${dragOver ? ' is-drop' : ''}`}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onMouseDown={(e) => {
        // 点在空白处也把焦点收进来：空格、方向键归这个页面，而不是背后的时间线
        const target = e.target as HTMLElement
        if (!target.closest('input,textarea,select,button')) e.currentTarget.focus({ preventScroll: true })
      }}
      onDragOver={(e) => {
        if (![...e.dataTransfer.items].some((item) => item.kind === 'file')) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        setDragOver(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false)
      }}
      onDrop={(e) => void onDrop(e)}
    >
      <div className="pv-body">
        <PvStage apiRef={stageApi} />
        <PvSide />
      </div>
      <div className="pr-status">
        <span className={progress ? 'is-busy' : ''}>{progress?.message || message || '视频扒谱：把钢琴卷帘视频（音符往下落到键盘上）转成 MIDI'}</span>
        <span className="icv-gap" />
        <em>{`空格 播放 · ← → 逐帧 · L / R 标左右手 · ${HAND_LABELS.none}的音单独成一轨`}</em>
      </div>
      {dragOver ? <div className="pr-drop">松手打开这个视频</div> : null}
    </div>
  )
}
