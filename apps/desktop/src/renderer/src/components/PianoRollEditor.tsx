import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type Ref } from 'react'
import { activeSong, usePianoRoll } from '../store/pianoRollStore'
import {
  beatsPerBar,
  MAX_NOTES_PER_TRACK,
  MIN_DUR,
  inScale,
  normalizeNote,
  pitchName,
  snapBeats,
  snapFloor,
  snapTo,
  songBars,
  songBeats,
  tidy,
  withTrackNotes,
  type RollNote,
  type RollSong,
  type RollTrack
} from '../lib/music/song'
import { GM_DRUMS } from '../lib/music/soundfont'
import { auditionNote } from '../lib/music/songAudio'

/**
 * 钢琴卷帘的画布编辑区：标尺（小节号 + 循环区）、左侧琴键、中间的音符网格、底部的力度条。
 *
 * 画全用 canvas（几千个音也不卡），滚动用原生滚动条：网格上面盖一层透明的滚动容器，
 * 里面只有一个撑出内容尺寸的空 div —— 滚轮、触控板、滚动条都是浏览器自己的，
 * 画布按 scrollLeft / scrollTop 重画可见的那一块。
 *
 * 所有编辑都通过 store 的「手势」提交：拖动中只预览，松手才记一步撤销。
 */

const KEYS_W = 84
const RULER_H = 26
const VEL_H = 72
const BLACK = new Set([1, 3, 6, 8, 10])

type Pt = { vx: number; vy: number; x: number; y: number; beat: number; pitch: number }
type Hit = { note: RollNote; zone: 'body' | 'left' | 'right' }

type Drag =
  | { kind: 'create'; base: RollSong; trackId: string; noteId: string; start: number; pitch: number; vel: number; x0: number; moved: boolean }
  | {
    kind: 'move'
    base: RollSong
    trackId: string
    ids: Set<string>
    refStart: number
    refPitch: number
    anchorBeat: number
    anchorPitch: number
    minStart: number
    minPitch: number
    maxPitch: number
    lastPitch: number
    /** Ctrl + 拖：拖走的是复制出来的那份 */
    copy: boolean
    /** 被复制的原音（Ctrl 点了一下没拖开时，选区还给它们） */
    originals: string[]
    moved: boolean
  }
  | { kind: 'resize'; base: RollSong; trackId: string; ids: Set<string>; side: 'left' | 'right'; ref: RollNote }
  | { kind: 'marquee'; x0: number; y0: number; x1: number; y1: number; base: string[]; additive: boolean }
  | { kind: 'erase'; base: RollSong; trackId: string; erased: Set<string> }

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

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

/** 抓住指针（拖出元素外也能收到 move / up）。指针已经不在了（极少数时序）时会抛异常，吞掉：手势照样能做 */
function capture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId)
  } catch {
    // 忽略
  }
}

function activeTrackOf(song: RollSong, trackId: string): RollTrack | undefined {
  return song.tracks.find((t) => t.id === trackId) ?? song.tracks[0]
}

function drumLabel(pitch: number): string {
  const name = GM_DRUMS[pitch]
  return name ? `${pitch} ${name}` : pitchName(pitch)
}

function hitTest(track: RollTrack, x: number, y: number, ppb: number, rowH: number): Hit | null {
  const pitch = 127 - Math.floor(y / rowH)
  let found: Hit | null = null
  for (const n of track.notes) {
    if (n.pitch !== pitch) continue
    const x0 = n.start * ppb
    const x1 = (n.start + n.dur) * ppb
    if (x < x0 - 1 || x > x1 + 1) continue
    const w = x1 - x0
    const edge = Math.min(8, w / 3)
    // 后画的在上面：一直往后找，留最后一个
    found = { note: n, zone: x >= x1 - edge ? 'right' : w > 14 && x <= x0 + edge ? 'left' : 'body' }
  }
  return found
}

export type RollViewport = { fit: () => void; locate: (beat: number) => void }

function canDraw(track: RollTrack, count = 1): boolean {
  if (track.notes.length + count <= MAX_NOTES_PER_TRACK) return true
  usePianoRoll.setState({ message: `每条轨道最多 ${MAX_NOTES_PER_TRACK} 个音，请分到另一条轨道` })
  return false
}

export function PianoRollEditor({ viewport }: { viewport?: Ref<RollViewport> }) {
  const song = usePianoRoll((s) => s.songs.find((x) => x.id === s.activeId) ?? s.songs[0])
  const trackId = usePianoRoll((s) => s.trackId)
  const selection = usePianoRoll((s) => s.selection)
  const snap = usePianoRoll((s) => s.snap)
  const tool = usePianoRoll((s) => s.tool)
  const zoomX = usePianoRoll((s) => s.zoomX)
  const zoomY = usePianoRoll((s) => s.zoomY)
  const ghosts = usePianoRoll((s) => s.ghosts)
  const cursor = usePianoRoll((s) => s.cursor)
  const playing = usePianoRoll((s) => s.playing)

  const rootRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLCanvasElement>(null)
  const rulerRef = useRef<HTMLCanvasElement>(null)
  const keysRef = useRef<HTMLCanvasElement>(null)
  const velRef = useRef<HTMLCanvasElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const rulerDrag = useRef<{ beat0: number; x0: number; moved: boolean } | null>(null)
  const velDrag = useRef<{ lastX: number } | null>(null)
  const beforeDrag = useRef<{ songId: string; trackId: string; selection: string[]; brushDur: number; brushVel: number } | null>(null)
  const pressedKey = useRef<number | null>(null)
  const frame = useRef(0)
  const pendingScroll = useRef<{ x?: number; y?: number } | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  const track = activeTrackOf(song, trackId)
  const bars = songBars(song)
  const bpb = beatsPerBar(song)
  const contentW = Math.max(size.w + 1, Math.ceil((bars + 16) * bpb * zoomX))
  const contentH = 128 * zoomY

  // ── 画 ──

  const draw = useCallback(() => {
    frame.current = 0
    const scroller = scrollerRef.current
    if (!scroller) return
    const st = usePianoRoll.getState()
    const s = activeSong()
    const t = activeTrackOf(s, st.trackId)
    const w = scroller.clientWidth
    const h = scroller.clientHeight
    const sx = scroller.scrollLeft
    const sy = scroller.scrollTop
    const ppb = st.zoomX
    const rowH = st.zoomY
    const beatsBar = beatsPerBar(s)
    const barCount = songBars(s)
    const grid = snapBeats(st.snap, s)
    const selected = new Set(st.selection)
    const drums = Boolean(t?.drums)
    const top = clamp(127 - Math.floor(sy / rowH), 0, 127)
    const bottom = clamp(127 - Math.floor((sy + h) / rowH), 0, 127)
    const firstBeat = sx / ppb
    const lastBeat = (sx + w) / ppb

    // 网格
    const g = fit(gridRef.current, w, h)
    if (g) {
      for (let p = top; p >= bottom; p -= 1) {
        const y = (127 - p) * rowH - sy
        g.fillStyle = drums ? (p >= 35 && p <= 81 ? '#20242c' : '#16191e') : BLACK.has(p % 12) ? '#181b21' : '#1f232a'
        g.fillRect(0, y, w, rowH)
        if (!drums && s.key && !inScale(s.key, p)) {
          g.fillStyle = 'rgba(0,0,0,0.24)'
          g.fillRect(0, y, w, rowH)
        }
        g.fillStyle = !drums && p % 12 === 0 ? '#3a4150' : 'rgba(255,255,255,0.035)'
        g.fillRect(0, y + rowH - 1, w, 1)
      }
      // 曲尾之后压暗
      g.clearRect(0, Math.max(0, 128 * rowH - sy), w, h)
      const endX = barCount * beatsBar * ppb - sx
      if (endX < w) {
        g.fillStyle = 'rgba(0,0,0,0.3)'
        g.fillRect(Math.max(0, endX), 0, w - Math.max(0, endX), h)
      }
      // 循环区
      if (s.loop.on && s.loop.end > s.loop.start) {
        const x0 = s.loop.start * ppb - sx
        const x1 = s.loop.end * ppb - sx
        g.fillStyle = 'rgba(59,130,246,0.07)'
        g.fillRect(x0, 0, x1 - x0, h)
      }
      // 竖线：吸附格 → 拍 → 小节
      if (grid > 0 && grid < 1 && grid * ppb >= 6) {
        g.fillStyle = 'rgba(255,255,255,0.03)'
        for (let b = Math.floor(firstBeat / grid) * grid; b <= lastBeat; b += grid) g.fillRect(Math.round(b * ppb - sx), 0, 1, h)
      }
      if (ppb >= 8) {
        g.fillStyle = 'rgba(255,255,255,0.075)'
        for (let b = Math.floor(firstBeat); b <= lastBeat; b += 1) g.fillRect(Math.round(b * ppb - sx), 0, 1, h)
      }
      g.fillStyle = 'rgba(255,255,255,0.2)'
      for (let k = Math.floor(firstBeat / beatsBar); k * beatsBar <= lastBeat; k += 1) g.fillRect(Math.round(k * beatsBar * ppb - sx), 0, 1, h)

      const drawNote = (n: RollNote, color: string, mode: 'ghost' | 'normal' | 'selected', label: boolean): void => {
        const x = n.start * ppb - sx
        const y = (127 - n.pitch) * rowH - sy
        const nw = Math.max(2, n.dur * ppb - 1)
        const nh = Math.max(2, rowH - 1)
        if (x > w || x + nw < 0 || y > h || y + nh < 0) return
        if (mode === 'ghost') {
          g.globalAlpha = 0.22
          g.fillStyle = color
          g.fillRect(x, y + 1, nw, nh - 1)
          g.globalAlpha = 1
          return
        }
        g.globalAlpha = 0.5 + 0.5 * (n.vel / 127)
        g.fillStyle = color
        g.fillRect(x, y, nw, nh)
        g.globalAlpha = 1
        if (mode === 'selected') {
          g.fillStyle = 'rgba(255,255,255,0.28)'
          g.fillRect(x, y, nw, nh)
          g.strokeStyle = '#ffffff'
          g.lineWidth = 1.5
          g.strokeRect(x + 0.75, y + 0.75, nw - 1.5, nh - 1.5)
        } else {
          g.strokeStyle = 'rgba(0,0,0,0.45)'
          g.lineWidth = 1
          g.strokeRect(x + 0.5, y + 0.5, nw - 1, nh - 1)
        }
        if (label && nw > 26 && rowH >= 11) {
          g.fillStyle = 'rgba(8,10,14,0.85)'
          g.font = `${Math.min(11, rowH - 3)}px system-ui, sans-serif`
          g.textBaseline = 'middle'
          g.fillText(drums ? (GM_DRUMS[n.pitch] ?? pitchName(n.pitch)) : pitchName(n.pitch), x + 3, y + nh / 2 + 0.5, nw - 5)
        }
      }
      if (st.ghosts) {
        for (const other of s.tracks) {
          if (other.id === t?.id || other.mute) continue
          for (const n of other.notes) {
            if (n.start > lastBeat) break
            if (n.start + n.dur >= firstBeat) drawNote(n, other.color, 'ghost', false)
          }
        }
      }
      if (t) {
        for (const n of t.notes) {
          if (n.start > lastBeat) break
          if (n.start + n.dur >= firstBeat) drawNote(n, t.color, selected.has(n.id) ? 'selected' : 'normal', true)
        }
      }
      // 框选
      const d = drag.current
      if (d?.kind === 'marquee') {
        g.setLineDash([4, 3])
        g.strokeStyle = '#e2e8f0'
        g.lineWidth = 1
        g.strokeRect(Math.min(d.x0, d.x1) - sx + 0.5, Math.min(d.y0, d.y1) - sy + 0.5, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0))
        g.setLineDash([])
        g.fillStyle = 'rgba(226,232,240,0.06)'
        g.fillRect(Math.min(d.x0, d.x1) - sx, Math.min(d.y0, d.y1) - sy, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0))
      }
      // 播放起点
      const cx = st.cursor * ppb - sx
      if (cx >= -1 && cx <= w + 1) {
        g.fillStyle = st.playing ? 'rgba(245,158,11,0.35)' : '#f59e0b'
        g.fillRect(Math.round(cx), 0, 1, h)
      }
    }

    // 标尺
    const r = fit(rulerRef.current, w, RULER_H)
    if (r) {
      r.fillStyle = '#14171d'
      r.fillRect(0, 0, w, RULER_H)
      if (s.loop.end > s.loop.start) {
        const x0 = s.loop.start * ppb - sx
        const x1 = s.loop.end * ppb - sx
        r.fillStyle = s.loop.on ? 'rgba(59,130,246,0.55)' : 'rgba(148,163,184,0.2)'
        r.fillRect(x0, RULER_H - 7, x1 - x0, 7)
      }
      const barPx = beatsBar * ppb
      const every = barPx >= 34 ? 1 : barPx >= 17 ? 2 : barPx >= 8 ? 4 : 8
      r.font = '10px system-ui, sans-serif'
      r.textBaseline = 'top'
      for (let k = Math.max(0, Math.floor(sx / barPx)); k * barPx <= sx + w; k += 1) {
        const x = Math.round(k * barPx - sx)
        r.fillStyle = k < barCount ? '#4b5563' : '#2f343c'
        r.fillRect(x, 0, 1, RULER_H)
        if (k % every === 0) {
          r.fillStyle = k < barCount ? '#cbd5e1' : '#64748b'
          r.fillText(String(k + 1), x + 3, 3)
        }
        if (ppb >= 12) {
          r.fillStyle = '#394150'
          for (let b = 1; b < beatsBar; b += 1) r.fillRect(Math.round((k * beatsBar + b) * ppb - sx), RULER_H - 11, 1, 4)
        }
      }
      if (s.chords?.length) {
        r.fillStyle = '#7dd3fc'
        for (const mark of s.chords) {
          const x = mark.start * ppb - sx
          if (x > w) break
          const width = mark.beats * ppb - 27
          if (width >= 22 && x + width > 0) r.fillText(mark.symbol, x + 24, 3, width)
        }
      }
      const cx = st.cursor * ppb - sx
      r.fillStyle = '#f59e0b'
      r.beginPath()
      r.moveTo(cx - 5, RULER_H - 9)
      r.lineTo(cx + 5, RULER_H - 9)
      r.lineTo(cx, RULER_H - 2)
      r.closePath()
      r.fill()
    }

    // 琴键
    const k = fit(keysRef.current, KEYS_W, h)
    if (k) {
      k.fillStyle = '#0f1115'
      k.fillRect(0, 0, KEYS_W, h)
      k.textBaseline = 'middle'
      for (let p = top; p >= bottom; p -= 1) {
        const y = (127 - p) * rowH - sy
        const pressed = pressedKey.current === p
        if (drums) {
          k.fillStyle = pressed ? '#3b82f6' : p >= 35 && p <= 81 ? (p % 2 ? '#1f232b' : '#232830') : '#16191e'
          k.fillRect(0, y, KEYS_W, rowH - 1)
          if (rowH >= 9) {
            k.fillStyle = p >= 35 && p <= 81 ? '#cbd5e1' : '#64748b'
            k.font = `${Math.min(10, rowH - 2)}px system-ui, sans-serif`
            k.fillText(drumLabel(p), 4, y + rowH / 2, KEYS_W - 6)
          }
          continue
        }
        const black = BLACK.has(p % 12)
        k.fillStyle = pressed ? '#60a5fa' : '#dfe3ea'
        k.fillRect(0, y, KEYS_W, rowH)
        if (black) {
          k.fillStyle = pressed ? '#2563eb' : '#15171c'
          k.fillRect(0, y, KEYS_W * 0.6, rowH)
        }
        k.fillStyle = '#9aa1ad'
        k.fillRect(black ? KEYS_W * 0.6 : 0, y + rowH - 1, black ? KEYS_W * 0.4 : KEYS_W, 1)
        if (p % 12 === 0 && rowH >= 8) {
          k.fillStyle = '#374151'
          k.font = `${Math.min(10, rowH - 1)}px system-ui, sans-serif`
          k.fillText(pitchName(p), KEYS_W - 26, y + rowH / 2)
        }
      }
    }

    // 力度条
    const v = fit(velRef.current, w, VEL_H)
    if (v) {
      v.fillStyle = '#101318'
      v.fillRect(0, 0, w, VEL_H)
      v.fillStyle = 'rgba(255,255,255,0.05)'
      for (const level of [32, 64, 96]) v.fillRect(0, Math.round(VEL_H - 4 - (level / 127) * (VEL_H - 10)), w, 1)
      if (t) {
        const onlySelected = selected.size > 0
        for (const n of t.notes) {
          if (n.start > lastBeat) break
          const x = Math.round(n.start * ppb - sx)
          if (x < -4) continue
          const y = VEL_H - 4 - (n.vel / 127) * (VEL_H - 10)
          const on = selected.has(n.id)
          v.globalAlpha = onlySelected && !on ? 0.35 : 1
          v.fillStyle = on ? '#ffffff' : t.color
          v.fillRect(x, y, 2, VEL_H - 4 - y)
          v.beginPath()
          v.arc(x + 1, y, 3, 0, Math.PI * 2)
          v.fill()
        }
        v.globalAlpha = 1
      }
    }
  }, [])

  const requestDraw = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(draw)
  }, [draw])

  const rememberEdit = (): void => {
    const { activeId, trackId, selection, brushDur, brushVel } = usePianoRoll.getState()
    beforeDrag.current = { songId: activeId, trackId, selection, brushDur, brushVel }
  }
  const cancelEdit = useCallback(() => {
    if (!drag.current && !rulerDrag.current && !velDrag.current) return
    drag.current = null
    rulerDrag.current = null
    velDrag.current = null
    const st = usePianoRoll.getState()
    const previous = beforeDrag.current
    beforeDrag.current = null
    if (!previous || st.activeId !== previous.songId) return
    st.cancelGesture()
    if (st.trackId === previous.trackId) {
      usePianoRoll.setState({ selection: previous.selection, brushDur: previous.brushDur, brushVel: previous.brushVel })
    }
    requestDraw()
  }, [requestDraw])

  useEffect(
    () => () => {
      cancelEdit()
      cancelAnimationFrame(frame.current)
      /**
       * 必须归零。开发模式（start.bat → npm run dev）下 React StrictMode 会对同一个组件实例
       * 「挂载 → 模拟卸载 → 再挂载」，ref 跨过这一轮不会重置：只取消不归零的话，frame.current
       * 留着一个已经作废的帧号，requestDraw 以为还有一帧在排队、从此再也不排 ——
       * 标尺、琴键、网格、力度条一笔都不画，整个卷帘黑屏（生产构建没有这一轮，所以只在开发模式出现）。
       */
      frame.current = 0
    },
    [cancelEdit]
  )

  // 状态变了就重画
  useEffect(() => {
    requestDraw()
  }, [song, trackId, selection, snap, zoomX, zoomY, ghosts, cursor, playing, size, requestDraw])

  // 尺寸
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const measure = (): void => setSize({ w: scroller.clientWidth, h: scroller.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(scroller)
    return () => ro.disconnect()
  }, [])

  // 缩放之后按记下的锚点把滚动位置补回来（鼠标下的那一拍 / 那一行不动）
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    const pending = pendingScroll.current
    if (scroller && pending) {
      if (pending.x !== undefined) scroller.scrollLeft = Math.max(0, pending.x)
      if (pending.y !== undefined) scroller.scrollTop = Math.max(0, pending.y)
      pendingScroll.current = null
    }
    requestDraw()
  }, [zoomX, zoomY, requestDraw])

  useImperativeHandle(viewport, () => ({
    locate(beat) {
      const el = scrollerRef.current
      if (el) el.scrollLeft = Math.max(0, beat * zoomX - el.clientWidth * 0.12)
    },
    fit() {
      const el = scrollerRef.current
      if (!el || !el.clientWidth || !el.clientHeight) return
      const ids = new Set(selection)
      const notes = (track?.notes ?? []).filter((n) => !ids.size || ids.has(n.id))
      const from = ids.size && notes.length ? Math.min(...notes.map((n) => n.start)) : 0
      const to = ids.size && notes.length ? Math.max(...notes.map((n) => n.start + n.dur)) : songBeats(song)
      const high = notes.length ? Math.max(...notes.map((n) => n.pitch)) : 72
      const low = notes.length ? Math.min(...notes.map((n) => n.pitch)) : 48
      const x = clamp((el.clientWidth - 30) / Math.max(MIN_DUR, to - from), 6, 320)
      const y = clamp(Math.floor(el.clientHeight / (high - low + 5)), 6, 24)
      const offset = { x: Math.max(0, from * x - 15), y: Math.max(0, (127.5 - (high + low) / 2) * y - el.clientHeight / 2) }
      if (x === zoomX && y === zoomY) el.scrollTo(offset.x, offset.y)
      else {
        pendingScroll.current = offset
        usePianoRoll.getState().setZoom(x, y)
      }
    }
  }), [song, track, selection, zoomX, zoomY])

  // 换曲子 / 换轨道：竖向滚到这条轨道的音（没有音就是 C4 附近）
  const songId = song.id
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || !size.h) return
    const t = activeTrackOf(activeSong(), usePianoRoll.getState().trackId)
    const rowH = usePianoRoll.getState().zoomY
    const notes = t?.notes ?? []
    const visible = notes.some((n) => {
      const y = (127 - n.pitch) * rowH
      return y >= scroller.scrollTop && y <= scroller.scrollTop + scroller.clientHeight - rowH
    })
    if (visible && notes.length) return
    const center = notes.length ? notes.reduce((sum, n) => sum + n.pitch, 0) / notes.length : t?.drums ? 45 : 64
    scroller.scrollTop = Math.max(0, (127 - center) * rowH - scroller.clientHeight / 2)
    requestDraw()
    // 只在换曲子 / 换轨道 / 第一次量到尺寸时跑
  }, [songId, trackId, size.h > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  // 换曲子时横向回到开头
  useLayoutEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollLeft = 0
  }, [songId])

  // Ctrl + 滚轮横向缩放，Ctrl+Shift / Alt + 滚轮纵向缩放（鼠标下的位置不动）
  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent): void => {
      if (!e.ctrlKey && !e.altKey) return
      e.preventDefault()
      const st = usePianoRoll.getState()
      const rect = el.getBoundingClientRect()
      const factor = Math.exp(-(e.deltaY || e.deltaX) * 0.0015)
      if (e.ctrlKey && !e.shiftKey) {
        const vx = e.clientX - rect.left
        const beat = (vx + el.scrollLeft) / st.zoomX
        const next = clamp(st.zoomX * factor, 6, 320)
        pendingScroll.current = { x: beat * next - vx }
        st.setZoom(next, undefined)
      } else {
        const vy = e.clientY - rect.top
        const row = (vy + el.scrollTop) / st.zoomY
        const next = clamp(st.zoomY * factor, 6, 32)
        pendingScroll.current = { y: row * next - vy }
        st.setZoom(undefined, next)
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // 播放头：播放时每帧挪一下（不走 React），跟随模式下翻页
  useEffect(() => {
    const line = playheadRef.current
    if (!line) return
    if (!playing) {
      line.style.display = 'none'
      return
    }
    let raf = 0
    const tick = (): void => {
      const st = usePianoRoll.getState()
      const scroller = scrollerRef.current
      if (scroller) {
        const beat = st.position()
        const x = beat * st.zoomX
        const w = scroller.clientWidth
        if (st.follow && (x - scroller.scrollLeft > w * 0.92 || x < scroller.scrollLeft)) scroller.scrollLeft = Math.max(0, x - w * 0.08)
        const vx = x - scroller.scrollLeft
        line.style.display = vx >= 0 && vx <= w ? 'block' : 'none'
        line.style.transform = `translateX(${KEYS_W + vx}px)`
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  // ── 交互 ──

  const point = (e: { clientX: number; clientY: number }): Pt | null => {
    const scroller = scrollerRef.current
    if (!scroller) return null
    const rect = scroller.getBoundingClientRect()
    const vx = e.clientX - rect.left
    const vy = e.clientY - rect.top
    const x = vx + scroller.scrollLeft
    const y = vy + scroller.scrollTop
    const st = usePianoRoll.getState()
    return { vx, vy, x, y, beat: Math.max(0, x / st.zoomX), pitch: clamp(127 - Math.floor(y / st.zoomY), 0, 127) }
  }

  const listen = (t: RollTrack, pitch: number, vel = 100): void => {
    void auditionNote(t, pitch, vel, t.drums ? 0.6 : 0.35).catch(() => undefined)
  }

  /** 拖到边上时自动滚一点 */
  const edgeScroll = (pt: Pt): void => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const w = scroller.clientWidth
    const h = scroller.clientHeight
    if (pt.vx > w - 24) scroller.scrollLeft += 12
    else if (pt.vx < 24) scroller.scrollLeft = Math.max(0, scroller.scrollLeft - 12)
    if (pt.vy > h - 20) scroller.scrollTop += 10
    else if (pt.vy < 20) scroller.scrollTop = Math.max(0, scroller.scrollTop - 10)
  }

  const onGridDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    rootRef.current?.focus({ preventScroll: true })
    const scroller = scrollerRef.current
    const pt = point(e)
    if (!scroller || !pt) return
    // 点在滚动条上：交给浏览器
    if (pt.vx >= scroller.clientWidth || pt.vy >= scroller.clientHeight || pt.y >= contentH) return
    const st = usePianoRoll.getState()
    const s = activeSong()
    const t = activeTrackOf(s, st.trackId)
    if (!t) return
    rememberEdit()
    e.preventDefault()
    capture(scroller, e.pointerId)
    const grid = snapBeats(st.snap, s)

    // 右键：擦除（拖着连续擦）
    if (e.button === 2) {
      st.beginGesture()
      const hit = hitTest(t, pt.x, pt.y, st.zoomX, st.zoomY)
      const erased = new Set<string>(hit ? [hit.note.id] : [])
      drag.current = { kind: 'erase', base: s, trackId: t.id, erased }
      if (hit) st.previewGesture(withTrackNotes(s, t.id, (notes) => notes.filter((n) => !erased.has(n.id))))
      return
    }
    if (e.button !== 0) return

    const hit = hitTest(t, pt.x, pt.y, st.zoomX, st.zoomY)
    if (hit) {
      const already = st.selection.includes(hit.note.id)
      if (e.shiftKey) {
        // Shift 点音符：加进 / 移出选区，不拖
        st.setSelection(already ? st.selection.filter((id) => id !== hit.note.id) : [...st.selection, hit.note.id])
        drag.current = null
        return
      }
      const ids = already ? st.selection : [hit.note.id]
      if (!already) st.setSelection(ids)
      usePianoRoll.setState({ brushDur: hit.note.dur, brushVel: hit.note.vel })
      st.beginGesture()
      let base = s
      let moving = new Set(ids)
      if (hit.zone === 'body' && (e.ctrlKey || e.metaKey)) {
        if (!canDraw(t, ids.length)) {
          st.cancelGesture()
          return
        }
        // Ctrl + 拖：复制一份拖走，原来的留在原地
        const idSet = new Set(ids)
        const copies = t.notes.filter((n) => idSet.has(n.id)).map((n) => normalizeNote({ pitch: n.pitch, start: n.start, dur: n.dur, vel: n.vel })).filter((n): n is RollNote => n !== null)
        base = withTrackNotes(s, t.id, (notes) => [...notes, ...copies])
        moving = new Set(copies.map((n) => n.id))
        st.setSelection([...moving])
      }
      if (hit.zone === 'body') {
        const chosen = (base.tracks.find((x) => x.id === t.id)?.notes ?? []).filter((n) => moving.has(n.id))
        drag.current = {
          kind: 'move',
          base,
          trackId: t.id,
          ids: moving,
          refStart: hit.note.start,
          refPitch: hit.note.pitch,
          anchorBeat: pt.beat,
          anchorPitch: pt.pitch,
          minStart: chosen.reduce((m, n) => Math.min(m, n.start), Number.POSITIVE_INFINITY),
          minPitch: chosen.reduce((m, n) => Math.min(m, n.pitch), 127),
          maxPitch: chosen.reduce((m, n) => Math.max(m, n.pitch), 0),
          lastPitch: hit.note.pitch,
          copy: base !== s,
          originals: ids,
          moved: false
        }
        listen(t, hit.note.pitch, hit.note.vel)
      } else drag.current = { kind: 'resize', base, trackId: t.id, ids: moving, side: hit.zone, ref: hit.note }
      return
    }

    // 空白处：画笔 = 画一个音（往右拖决定长度）；选择工具或按着 Shift / Ctrl = 框选
    if (st.tool === 'draw' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      const start = grid > 0 ? snapFloor(pt.beat, grid) : tidy(pt.beat)
      if (!canDraw(t)) return
      const note = normalizeNote({ pitch: pt.pitch, start, dur: st.brushDur, vel: st.brushVel })
      if (!note) return
      st.beginGesture()
      st.previewGesture(withTrackNotes(s, t.id, (notes) => [...notes, note]))
      st.setSelection([note.id])
      drag.current = { kind: 'create', base: s, trackId: t.id, noteId: note.id, start, pitch: note.pitch, vel: note.vel, x0: pt.x, moved: false }
      listen(t, pt.pitch, note.vel)
      return
    }
    const additive = e.shiftKey || e.ctrlKey || e.metaKey
    drag.current = { kind: 'marquee', x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y, base: additive ? st.selection : [], additive }
    if (!additive) st.setSelection([])
  }

  const onGridMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const pt = point(e)
    const scroller = scrollerRef.current
    if (!pt || !scroller) return
    const st = usePianoRoll.getState()
    const d = drag.current
    if (!d) {
      // 悬停：边缘显示拉伸光标
      const t = activeTrackOf(activeSong(), st.trackId)
      const hit = t && pt.vx <= scroller.clientWidth && pt.vy <= scroller.clientHeight ? hitTest(t, pt.x, pt.y, st.zoomX, st.zoomY) : null
      scroller.style.cursor = hit ? (hit.zone === 'body' ? 'move' : 'ew-resize') : st.tool === 'draw' ? 'crosshair' : 'default'
      return
    }
    edgeScroll(pt)
    const s = activeSong()
    const grid = snapBeats(st.snap, s)
    switch (d.kind) {
      case 'create': {
        // 单击时的手抖不应把手工设置的画笔时值改回一格。
        if (!d.moved && Math.abs(pt.x - d.x0) < 4) break
        d.moved = true
        const minLen = grid > 0 ? grid : 1 / 16
        const end = grid > 0 ? snapTo(pt.beat, grid) : pt.beat
        const dur = tidy(clamp(end - d.start, minLen, 256))
        usePianoRoll.setState({ brushDur: dur })
        const note: RollNote = { id: d.noteId, pitch: d.pitch, start: d.start, dur, vel: d.vel }
        st.previewGesture(withTrackNotes(d.base, d.trackId, (notes) => [...notes, note]))
        break
      }
      case 'move': {
        const raw = pt.beat - d.anchorBeat
        const newRef = grid > 0 ? snapTo(d.refStart + raw, grid) : d.refStart + raw
        const dBeat = Math.max(-d.minStart, tidy(newRef - d.refStart))
        const dPitch = clamp(pt.pitch - d.anchorPitch, -d.minPitch, 127 - d.maxPitch)
        if (!dBeat && !dPitch && !d.moved) break
        d.moved = true
        st.previewGesture(withTrackNotes(d.base, d.trackId, (notes) => notes.map((n) => (d.ids.has(n.id) ? { ...n, start: tidy(n.start + dBeat), pitch: n.pitch + dPitch } : n))))
        const pitch = d.refPitch + dPitch
        if (pitch !== d.lastPitch) {
          d.lastPitch = pitch
          const t = activeTrackOf(s, d.trackId)
          if (t) listen(t, pitch, st.brushVel)
        }
        break
      }
      case 'resize': {
        const min = grid > 0 ? grid : 1 / 32
        if (d.side === 'right') {
          const end = grid > 0 ? snapTo(pt.beat, grid) : pt.beat
          const delta = end - (d.ref.start + d.ref.dur)
          st.previewGesture(withTrackNotes(d.base, d.trackId, (notes) => notes.map((n) => (d.ids.has(n.id) ? { ...n, dur: tidy(clamp(n.dur + delta, min, 256)) } : n))))
          usePianoRoll.setState({ brushDur: tidy(clamp(d.ref.dur + delta, min, 256)) })
        } else {
          const start = grid > 0 ? snapTo(pt.beat, grid) : pt.beat
          const delta = start - d.ref.start
          st.previewGesture(
            withTrackNotes(d.base, d.trackId, (notes) =>
              notes.map((n) => {
                if (!d.ids.has(n.id)) return n
                const end = n.start + n.dur
                const ns = clamp(n.start + delta, Math.max(0, end - 256), Math.max(0, end - min))
                return { ...n, start: tidy(ns), dur: tidy(end - ns) }
              })
            )
          )
        }
        break
      }
      case 'marquee': {
        d.x1 = pt.x
        d.y1 = pt.y
        const t = activeTrackOf(s, st.trackId)
        if (t) {
          const x0 = Math.min(d.x0, d.x1) / st.zoomX
          const x1 = Math.max(d.x0, d.x1) / st.zoomX
          const pTop = 127 - Math.floor(Math.min(d.y0, d.y1) / st.zoomY)
          const pBottom = 127 - Math.floor(Math.max(d.y0, d.y1) / st.zoomY)
          const inside = t.notes.filter((n) => n.pitch <= pTop && n.pitch >= pBottom && n.start < x1 && n.start + n.dur > x0).map((n) => n.id)
          st.setSelection(d.additive ? [...new Set([...d.base, ...inside])] : inside)
        }
        requestDraw()
        break
      }
      case 'erase': {
        const t = activeTrackOf(s, d.trackId)
        const hit = t ? hitTest(t, pt.x, pt.y, st.zoomX, st.zoomY) : null
        if (hit && !d.erased.has(hit.note.id)) {
          d.erased.add(hit.note.id)
          st.previewGesture(withTrackNotes(d.base, d.trackId, (notes) => notes.filter((n) => !d.erased.has(n.id))))
        }
        break
      }
    }
  }

  const onGridUp = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const d = drag.current
    drag.current = null
    beforeDrag.current = null
    const scroller = scrollerRef.current
    if (scroller?.hasPointerCapture(e.pointerId)) scroller.releasePointerCapture(e.pointerId)
    if (!d) return
    const st = usePianoRoll.getState()
    switch (d.kind) {
      case 'create':
        st.endGesture('画音符')
        break
      case 'move':
        if (!d.moved) {
          // 只是点了一下：什么都没改（Ctrl 点一下也不能在原地叠出一份看不见的副本）
          st.cancelGesture()
          if (d.copy) st.setSelection(d.originals)
          break
        }
        st.endGesture(d.copy ? '复制音符' : '移动音符')
        break
      case 'resize':
        st.endGesture('调整时长')
        break
      case 'erase':
        if (d.erased.size) st.endGesture(`删除 ${d.erased.size} 个音`)
        else st.cancelGesture()
        st.setSelection(st.selection.filter((id) => !d.erased.has(id)))
        break
      case 'marquee': {
        // 没拖开的「框选」= 在空白处点了一下：把播放起点放到这里
        if (Math.abs(d.x1 - d.x0) < 3 && Math.abs(d.y1 - d.y0) < 3 && !d.additive) {
          const grid = snapBeats(st.snap, activeSong())
          const beat = d.x0 / st.zoomX
          st.setCursor(grid > 0 ? snapFloor(beat, grid) : beat)
        }
        requestDraw()
        break
      }
    }
  }

  const onGridDoubleClick = (e: ReactMouseEvent<HTMLDivElement>): void => {
    // 选择工具下双击空白处画一个音（画笔工具单击就能画）
    const st = usePianoRoll.getState()
    if (st.tool !== 'select') return
    const pt = point(e)
    const s = activeSong()
    const t = activeTrackOf(s, st.trackId)
    if (!pt || !t || pt.y >= contentH || hitTest(t, pt.x, pt.y, st.zoomX, st.zoomY) || !canDraw(t)) return
    const grid = snapBeats(st.snap, s)
    const note = normalizeNote({ pitch: pt.pitch, start: grid > 0 ? snapFloor(pt.beat, grid) : pt.beat, dur: st.brushDur, vel: st.brushVel })
    if (!note) return
    st.apply('画音符', withTrackNotes(s, t.id, (notes) => [...notes, note]))
    st.setSelection([note.id])
    listen(t, pt.pitch, note.vel)
  }

  // 标尺：点 = 放播放起点（播放中就从那里接着播），拖 = 设循环区；双击开关循环
  const onRulerDown = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    rootRef.current?.focus({ preventScroll: true })
    const scroller = scrollerRef.current
    if (!scroller || e.button !== 0) return
    rememberEdit()
    capture(e.currentTarget, e.pointerId)
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left + scroller.scrollLeft
    rulerDrag.current = { beat0: x / usePianoRoll.getState().zoomX, x0: x, moved: false }
  }
  const onRulerMove = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const d = rulerDrag.current
    const scroller = scrollerRef.current
    if (!d || !scroller) return
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left + scroller.scrollLeft
    if (!d.moved && Math.abs(x - d.x0) < 5) return
    const st = usePianoRoll.getState()
    if (!d.moved) st.beginGesture()
    d.moved = true
    const s = activeSong()
    const grid = snapBeats(st.snap, s)
    const a = Math.max(0, snapTo(Math.min(d.beat0, x / st.zoomX), grid))
    const b = Math.min(songBeats(s), snapTo(Math.max(d.beat0, x / st.zoomX), grid))
    if (b - a >= Math.max(grid, 4 * MIN_DUR) - 1e-6) st.previewGesture({ ...s, loop: { on: true, start: a, end: b } })
  }
  const onRulerUp = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const d = rulerDrag.current
    rulerDrag.current = null
    beforeDrag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (!d) return
    const st = usePianoRoll.getState()
    if (d.moved) {
      st.endGesture('设循环区')
      return
    }
    const grid = snapBeats(st.snap, activeSong())
    const beat = grid > 0 ? snapTo(d.beat0, grid) : d.beat0
    st.setCursor(beat)
  }
  const onRulerDoubleClick = (): void => {
    usePianoRoll.getState().toggleLoop()
  }

  // 琴键：按下试听，按住上下滑动连着试听
  const keyAt = (e: { clientY: number }, el: HTMLElement): number => {
    const scroller = scrollerRef.current
    const y = e.clientY - el.getBoundingClientRect().top + (scroller?.scrollTop ?? 0)
    return clamp(127 - Math.floor(y / usePianoRoll.getState().zoomY), 0, 127)
  }
  const onKeysDown = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const t = activeTrackOf(activeSong(), usePianoRoll.getState().trackId)
    if (!t) return
    capture(e.currentTarget, e.pointerId)
    const pitch = keyAt(e, e.currentTarget)
    pressedKey.current = pitch
    listen(t, pitch)
    requestDraw()
  }
  const onKeysMove = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (pressedKey.current === null) return
    const pitch = keyAt(e, e.currentTarget)
    if (pitch === pressedKey.current) return
    pressedKey.current = pitch
    const t = activeTrackOf(activeSong(), usePianoRoll.getState().trackId)
    if (t) listen(t, pitch)
    requestDraw()
  }
  const onKeysUp = (): void => {
    pressedKey.current = null
    requestDraw()
  }

  // 力度条：按住拖动「刷」力度。有选中的音时只改选中的
  const paintVelocity = (x0: number, x1: number, y: number): void => {
    const st = usePianoRoll.getState()
    const s = activeSong()
    const t = activeTrackOf(s, st.trackId)
    const scroller = scrollerRef.current
    if (!t || !scroller) return
    const vel = Math.round(clamp(((VEL_H - 4 - y) / (VEL_H - 10)) * 127, 1, 127))
    const lo = Math.min(x0, x1) - 4
    const hi = Math.max(x0, x1) + 4
    const only = st.selection.length ? new Set(st.selection) : null
    let touched = false
    const next = withTrackNotes(s, t.id, (notes) =>
      notes.map((n) => {
        const x = n.start * st.zoomX - scroller.scrollLeft
        if (x < lo || x > hi || (only && !only.has(n.id)) || n.vel === vel) return n
        touched = true
        return { ...n, vel }
      })
    )
    if (touched) st.previewGesture(next)
    usePianoRoll.setState({ brushVel: vel })
  }
  const onVelDown = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    rootRef.current?.focus({ preventScroll: true })
    if (e.button !== 0) return
    capture(e.currentTarget, e.pointerId)
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    rememberEdit()
    usePianoRoll.getState().beginGesture()
    velDrag.current = { lastX: x }
    paintVelocity(x, x, e.clientY - rect.top)
  }
  const onVelMove = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const d = velDrag.current
    if (!d) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    paintVelocity(d.lastX, x, e.clientY - rect.top)
    d.lastX = x
  }
  const onVelUp = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (!velDrag.current) return
    velDrag.current = null
    beforeDrag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    usePianoRoll.getState().endGesture('改力度')
  }

  return (
    <div
      className="pr-editor"
      ref={rootRef}
      tabIndex={0}
      aria-label="钢琴卷帘编辑区"
      onKeyDown={(e) => {
        if (!drag.current && !rulerDrag.current && !velDrag.current) return
        if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z')) cancelEdit()
        e.stopPropagation()
      }}
    >
      <div className="pr-corner" title="Ctrl+滚轮 横向缩放 · Alt / Ctrl+Shift+滚轮 纵向缩放">
        {track?.drums ? '鼓件' : '音高'}
      </div>
      <canvas
        ref={rulerRef}
        className="pr-ruler"
        onPointerDown={onRulerDown}
        onPointerMove={onRulerMove}
        onPointerUp={onRulerUp}
        onPointerCancel={cancelEdit}
        onDoubleClick={onRulerDoubleClick}
      />
      <canvas ref={keysRef} className="pr-keys" onPointerDown={onKeysDown} onPointerMove={onKeysMove} onPointerUp={onKeysUp} onPointerCancel={onKeysUp} />
      <div className="pr-grid">
        <canvas ref={gridRef} className="pr-grid__canvas" />
        <div
          ref={scrollerRef}
          className={`pr-scroller${tool === 'select' ? ' is-select' : ''}`}
          data-ppb={zoomX}
          data-row={zoomY}
          onScroll={requestDraw}
          onPointerDown={onGridDown}
          onPointerMove={onGridMove}
          onPointerUp={onGridUp}
          onPointerCancel={cancelEdit}
          onDoubleClick={onGridDoubleClick}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="pr-spacer" style={{ width: contentW, height: contentH }} />
        </div>
        {!track ? <div className="pr-empty">还没有轨道：点左边的「＋ 轨道」，或者让右边的 AI 帮你写一首。</div> : null}
      </div>
      <div className="pr-vel-label" title="按住拖动刷力度；有选中的音时只改选中的">
        力度
      </div>
      <canvas ref={velRef} className="pr-vel" onPointerDown={onVelDown} onPointerMove={onVelMove} onPointerUp={onVelUp} onPointerCancel={cancelEdit} />
      <div ref={playheadRef} className="pr-playhead" />
    </div>
  )
}
