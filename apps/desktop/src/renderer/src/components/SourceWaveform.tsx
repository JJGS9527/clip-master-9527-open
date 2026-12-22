import type { Asset } from '@kb/project-schema'
import { useEffect, useRef, useState, type DragEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { EMPTY_WAVEFORM, type WaveformData } from '../../../shared/waveform'
import { writeAssetRangeDrag } from '../lib/dnd'
import { formatTimecode } from '../lib/time'
import { bucketsFor, loadWaveform } from './AudioClipLayers'

export type SourceMarker = { id: string; sec: number }
/** 两两成对的标记片段：id 用前一个标记的 id */
export type SourceSegment = { id: string; a: SourceMarker; b: SourceMarker }

/** 按时间排好的标记两两配对：第 1、2 个一段，第 3、4 个一段……落单的最后一个不成段 */
export function segmentsOf(markers: readonly SourceMarker[]): SourceSegment[] {
  const sorted = [...markers].sort((x, y) => x.sec - y.sec)
  const out: SourceSegment[] = []
  for (let i = 0; i + 1 < sorted.length; i += 2) out.push({ id: sorted[i].id, a: sorted[i], b: sorted[i + 1] })
  return out
}

/** 波形条高度（像素）：开了波形，画面就让出这么高 */
export const SOURCE_WAVE_HEIGHT = 50

type Props = {
  asset: Asset
  frame: number
  durationFrames: number
  fps: number
  markers: readonly SourceMarker[]
  selectedMarker: string | null
  selectedSegment: string | null
  /** 定位（拖播放头 / 点空白处）；scrubbing=true 表示还在拖 */
  onSeek: (frame: number, scrubbing: boolean) => void
  onSelectMarker: (id: string | null) => void
  onSelectSegment: (id: string | null) => void
  /** 拖标记：done=false 拖动中（同一次拖动合成一步撤销），done=true 松手 */
  onMoveMarker: (id: string, sec: number, done: boolean) => void
  onContextMenu: (target: { kind: 'marker' | 'segment' | 'blank'; id?: string; frame: number }, x: number, y: number) => void
}

/**
 * 素材预览的波形条：画面和播放控件之间 50 像素高。
 *
 * 自上而下：标记（6×8 竖条，顶在最上面）→ 播放头竖线（20 像素）→ 倒过来的五边形（15 像素，尖朝上，在最下面）。
 * 两个标记之间是一段「标记片段」：点一下选中，按住拖到时间线上就放进那一段。
 *
 * 波形和时间线片段上的是同一份缓存（AudioClipLayers 的 loadWaveform，同一个文件、同样的桶数只解一次）。
 */
export function SourceWaveform({
  asset,
  frame,
  durationFrames,
  fps,
  markers,
  selectedMarker,
  selectedSegment,
  onSeek,
  onSelectMarker,
  onSelectSegment,
  onMoveMarker,
  onContextMenu
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [wave, setWave] = useState<WaveformData>(EMPTY_WAVEFORM)
  const [width, setWidth] = useState(0)
  const [loading, setLoading] = useState(false)
  const hasAudio = asset.hasAudio && (asset.kind === 'video' || asset.kind === 'audio')
  const path = asset.proxyPath ?? asset.path
  const duration = Math.max(1, durationFrames)

  useEffect(() => {
    let alive = true
    setWave(EMPTY_WAVEFORM)
    if (!hasAudio || !path || path.startsWith('kb-')) return
    setLoading(true)
    void loadWaveform(path, bucketsFor(asset.durationSec)).then((data) => {
      if (!alive) return
      setWave(data)
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [asset.durationSec, hasAudio, path])

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const update = (): void => setWidth((prev) => (Math.abs(prev - el.clientWidth) < 0.5 ? prev : el.clientWidth))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // 波形：一列一个物理像素，峰值当浅色轮廓、RMS 当实心主体（和时间线片段上的画法一致）
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || width <= 0) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const cols = Math.max(1, Math.floor(width * dpr))
    const height = Math.max(1, Math.floor(SOURCE_WAVE_HEIGHT * dpr))
    canvas.width = cols
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, cols, height)
    // 中线
    const mid = Math.round(height * 0.56)
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(0, mid, cols, Math.max(1, Math.round(dpr)))
    if (!wave.peaks.length || wave.durationSec <= 0) return
    const half = height * 0.4
    const bucketSec = wave.durationSec / wave.peaks.length
    const totalSec = duration / Math.max(1, fps)
    const peakH = new Float32Array(cols)
    const rmsH = new Float32Array(cols)
    for (let x = 0; x < cols; x += 1) {
      const s0 = (x / cols) * totalSec
      const s1 = ((x + 1) / cols) * totalSec
      if (s0 >= wave.durationSec) break
      const from = Math.max(0, Math.min(wave.peaks.length - 1, Math.floor(s0 / bucketSec)))
      const to = Math.max(from + 1, Math.min(wave.peaks.length, Math.ceil(s1 / bucketSec)))
      let peak = 0
      let sum = 0
      for (let b = from; b < to; b += 1) {
        if (wave.peaks[b] > peak) peak = wave.peaks[b]
        const r = wave.rms[b] ?? 0
        sum += r * r
      }
      peakH[x] = peak * half
      rmsH[x] = Math.min(peakH[x], Math.sqrt(sum / (to - from)) * half)
    }
    ctx.fillStyle = 'rgba(116,192,252,0.45)'
    for (let x = 0; x < cols; x += 1) {
      const h = Math.max(0.5, peakH[x])
      ctx.fillRect(x, mid - h, 1, h * 2)
    }
    ctx.fillStyle = 'rgba(116,192,252,0.95)'
    for (let x = 0; x < cols; x += 1) {
      const h = rmsH[x]
      if (h > 0) ctx.fillRect(x, mid - h, 1, h * 2)
    }
  }, [duration, fps, wave, width])

  const frameAt = (clientX: number): number => {
    const el = rootRef.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)))
    return Math.round(ratio * duration)
  }
  const pct = (value: number): string => `${Math.max(0, Math.min(100, (value / duration) * 100))}%`
  const frameOfSec = (sec: number): number => Math.round(sec * fps)

  /** 按住拖播放头（五边形或空白处都行），松手停在最后的位置 */
  const beginScrub = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    onSeek(frameAt(event.clientX), true)
    const move = (e: PointerEvent): void => onSeek(frameAt(e.clientX), true)
    const up = (e: PointerEvent): void => {
      onSeek(frameAt(e.clientX), false)
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      target.removeEventListener('pointercancel', up)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
    target.addEventListener('pointercancel', up)
  }

  /** 拖标记：选中它，横向跟着光标走（夹在素材范围内） */
  const beginMarkerDrag = (event: ReactPointerEvent<HTMLElement>, marker: SourceMarker): void => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    onSelectMarker(marker.id)
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    const originX = event.clientX
    let moved = false
    const secAt = (clientX: number): number => frameAt(clientX) / Math.max(1, fps)
    const move = (e: PointerEvent): void => {
      if (!moved && Math.abs(e.clientX - originX) < 2) return
      moved = true
      onMoveMarker(marker.id, secAt(e.clientX), false)
    }
    const up = (e: PointerEvent): void => {
      if (moved) onMoveMarker(marker.id, secAt(e.clientX), true)
      else onSeek(frameOfSec(marker.sec), false)
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      target.removeEventListener('pointercancel', up)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
    target.addEventListener('pointercancel', up)
  }

  const segments = segmentsOf(markers)

  const startSegmentDrag = (event: DragEvent<HTMLDivElement>, segment: SourceSegment): void => {
    const inFrame = frameOfSec(segment.a.sec)
    const outFrame = Math.max(inFrame + 1, frameOfSec(segment.b.sec))
    onSelectSegment(segment.id)
    writeAssetRangeDrag(event.dataTransfer, { assetId: asset.id, inFrame, durationFrames: outFrame - inFrame })
    event.dataTransfer.effectAllowed = 'copy'
  }

  const openMenu = (event: ReactMouseEvent, kind: 'marker' | 'segment' | 'blank', id?: string): void => {
    event.preventDefault()
    event.stopPropagation()
    if (kind === 'marker' && id) onSelectMarker(id)
    if (kind === 'segment' && id) onSelectSegment(id)
    onContextMenu({ kind, id, frame: frameAt(event.clientX) }, event.clientX, event.clientY)
  }

  return (
    <div
      ref={rootRef}
      className="src-wave"
      style={{ height: SOURCE_WAVE_HEIGHT }}
      onPointerDown={beginScrub}
      onContextMenu={(event) => openMenu(event, 'blank')}
      title={hasAudio ? undefined : '这个素材没有音频（标记照样能打）'}
    >
      <canvas ref={canvasRef} className="src-wave__canvas" />
      {!hasAudio ? <span className="src-wave__note">无音频</span> : loading && !wave.peaks.length ? <span className="src-wave__note">正在读取波形…</span> : null}
      {segments.map((segment) => {
        const from = frameOfSec(segment.a.sec)
        const to = frameOfSec(segment.b.sec)
        return (
          <div
            key={segment.id}
            className={`src-wave__seg${selectedSegment === segment.id ? ' is-selected' : ''}`}
            style={{ left: pct(from), width: `calc(${pct(to)} - ${pct(from)})` }}
            draggable
            title={`标记片段 ${formatTimecode(from, fps)} – ${formatTimecode(to, fps)}（${((to - from) / Math.max(1, fps)).toFixed(2)} 秒）：点一下选中，拖到时间线上放进这一段`}
            onPointerDown={(event) => {
              // 不起拖播放头：按住是要把这一段拖走（HTML5 拖放）
              if (event.button !== 0) return
              event.stopPropagation()
            }}
            onClick={(event) => {
              event.stopPropagation()
              onSelectSegment(segment.id)
              onSeek(frameAt(event.clientX), false)
            }}
            onDragStart={(event) => startSegmentDrag(event, segment)}
            onContextMenu={(event) => openMenu(event, 'segment', segment.id)}
          />
        )
      })}
      {markers.map((marker) => (
        <div
          key={marker.id}
          className={`src-wave__marker${selectedMarker === marker.id ? ' is-selected' : ''}`}
          style={{ left: pct(frameOfSec(marker.sec)) }}
          title={`标记 ${formatTimecode(frameOfSec(marker.sec), fps)}：拖动改位置，右键删除`}
          onPointerDown={(event) => beginMarkerDrag(event, marker)}
          onContextMenu={(event) => openMenu(event, 'marker', marker.id)}
        />
      ))}
      <div className="src-wave__playhead" style={{ left: pct(frame) }}>
        <div className="src-wave__playhead-line" />
        <div className="src-wave__playhead-head" onPointerDown={beginScrub} title="拖动定位" />
      </div>
    </div>
  )
}
