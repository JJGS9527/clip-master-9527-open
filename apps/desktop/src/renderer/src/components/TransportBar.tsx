import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useEditor } from '../store'
import { ASPECT_AUTO, ASPECT_PRESETS, aspectKey, presetFromKey } from '../lib/aspect'
import { createTextThrottle, livePlayhead, subscribePlayheadPaint } from '../lib/playheadBus'
import { formatTimecode } from '../lib/time'
import { withShortcut } from '../lib/shortcuts/dispatcher'
import { useShortcuts } from '../store/shortcutStore'

type TransportBarProps = {
  /** 受控帧号（素材预览用，它有自己的时钟） */
  frame?: number
  /**
   * 时间线预览用：传时间线 id，时间码就从播放头总线**命令式**更新，
   * 这个组件在播放期间完全不重渲染。
   * 之前 frame 是响应式 prop，播放时 30fps 重渲染整条控制条（含比例下拉、音量弹层）。
   */
  liveTimelineId?: string
  duration: number
  fps: number
  playing: boolean
  volume: number
  onSeek: (frame: number) => void
  onPlay: (playing: boolean) => void
  onVolume: (volume: number) => void
  aspectWidth?: number
  aspectHeight?: number
  onAspect?: (width: number, height: number) => void
  includeAutoAspect?: boolean
  aspectValue?: string
  onAspectValue?: (value: string) => void
  /**
   * 紧跟在比例下拉框右边的额外控件。节目预览用它放「预览辅助」齿轮按钮；
   * 素材预览共用这条控制条但不传，所以那边不会多出这个按钮。
   */
  extraControls?: ReactNode
}

export function TransportBar({
  frame,
  liveTimelineId,
  duration,
  fps,
  playing,
  volume,
  onSeek,
  onPlay,
  onVolume,
  aspectWidth,
  aspectHeight,
  onAspect,
  includeAutoAspect,
  aspectValue,
  onAspectValue,
  extraControls
}: TransportBarProps) {
  const [volOpen, setVolOpen] = useState(false)
  const volRef = useRef<HTMLDivElement>(null)
  const maxFrame = Math.max(0, duration)
  const keyOverrides = useShortcuts((s) => s.overrides)
  /**
   * 按钮提示里带上快捷键 —— 只在时间线预览上带：快捷键控制的是时间线，
   * 素材预览（它有自己的时钟）上的同一排按钮按空格是不管用的，写上反而误导。
   */
  const keyHint = (title: string, id: string): string =>
    liveTimelineId ? withShortcut(title, id, keyOverrides) : title
  const timecodeRef = useRef<HTMLButtonElement>(null)
  /** 当前帧的权威来源：受控模式用 prop，总线模式用总线 */
  const frameRef = useRef(frame ?? 0)
  const currentFrame = (): number =>
    liveTimelineId ? livePlayhead(liveTimelineId, frameRef.current) : frameRef.current

  // 受控模式：prop 变了直接画
  useEffect(() => {
    if (liveTimelineId) return
    frameRef.current = frame ?? 0
    if (timecodeRef.current) timecodeRef.current.textContent = formatTimecode(frameRef.current, fps)
  }, [frame, fps, liveTimelineId])

  // 总线模式：订阅 + rAF 合并 + 时间码文本 12fps 节流（文字排版比改 transform 贵得多）
  useEffect(() => {
    if (!liveTimelineId) return
    const throttle = createTextThrottle(80)
    const paint = (next: number, force = false): void => {
      frameRef.current = next
      throttle(() => {
        if (timecodeRef.current) timecodeRef.current.textContent = formatTimecode(next, fps)
      }, force)
    }
    const stop = subscribePlayheadPaint(
      () => liveTimelineId,
      (next) => paint(next)
    )
    paint(livePlayhead(liveTimelineId, frameRef.current), true)
    return stop
  }, [fps, liveTimelineId])

  // 暂停/换时间线时强制刷一次，避免节流把最后一次更新吃掉
  useEffect(() => {
    if (!playing && timecodeRef.current) {
      timecodeRef.current.textContent = formatTimecode(currentFrame(), fps)
    }
  })

  useEffect(() => {
    if (!volOpen) return
    const onDown = (event: globalThis.PointerEvent): void => {
      if (volRef.current && !volRef.current.contains(event.target as Node)) {
        setVolOpen(false)
      }
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [volOpen])

  const startScrub = (event: PointerEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    const originX = event.clientX
    const originFrame = currentFrame()
    const target = event.currentTarget
    const setScrubbing = useEditor.getState().setScrubbing
    setScrubbing(true)
    target.setPointerCapture(event.pointerId)
    const onMove = (move: globalThis.PointerEvent): void => {
      const next = originFrame + Math.round((move.clientX - originX) / 3)
      onSeek(Math.max(0, Math.min(maxFrame, next)))
    }
    const onUp = (): void => {
      setScrubbing(false)
      target.releasePointerCapture(event.pointerId)
      target.removeEventListener('pointermove', onMove)
      target.removeEventListener('pointerup', onUp)
    }
    target.addEventListener('pointermove', onMove)
    target.addEventListener('pointerup', onUp)
  }

  return (
    <div className="monitor-transport">
      <button
        ref={timecodeRef}
        type="button"
        className="tc tc--scrub"
        title="起始时间码，拖拽可滑动"
        onPointerDown={startScrub}
      >
        {formatTimecode(frame ?? 0, fps)}
      </button>
      <div className="transport-group">
        <button type="button" className="tl-btn" title={keyHint('到开始', 'play.start')} onClick={() => onSeek(0)}>
          |&lt;
        </button>
        <button type="button" className="tl-btn" title={keyHint('前一帧', 'play.prevFrame')} onClick={() => onSeek(currentFrame() - 1)}>
          ‹
        </button>
        <button
          type="button"
          className="tl-btn"
          title={keyHint(playing ? '暂停' : '播放', 'play.toggle')}
          onClick={() => onPlay(!playing)}
        >
          {playing ? '暂停' : '播放'}
        </button>
        <button type="button" className="tl-btn" title={keyHint('后一帧', 'play.nextFrame')} onClick={() => onSeek(currentFrame() + 1)}>
          ›
        </button>
        <button type="button" className="tl-btn" title="到最后" onClick={() => onSeek(maxFrame)}>
          &gt;|
        </button>
        <div className="vol-wrap" ref={volRef}>
          <button
            type="button"
            className="tl-btn"
            title="音量"
            onClick={() => setVolOpen((open) => !open)}
          >
            音量
          </button>
          {volOpen ? (
            <div className="vol-pop">
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={volume}
                onChange={(event) => onVolume(Number(event.target.value))}
                className="vol-slider"
              />
              <span>{Math.round(volume * 100)}</span>
            </div>
          ) : null}
        </div>
        {includeAutoAspect && onAspectValue ? (
          <select
            className="aspect-select"
            title="画幅比例（仅渲染区）"
            value={aspectValue ?? ASPECT_AUTO}
            onChange={(event) => onAspectValue(event.target.value)}
          >
            <option value={ASPECT_AUTO}>自动</option>
            {ASPECT_PRESETS.map((item) => (
              <option key={item.id} value={aspectKey(item.width, item.height)}>
                {item.label}
              </option>
            ))}
          </select>
        ) : onAspect && aspectWidth && aspectHeight ? (
          <select
            className="aspect-select"
            title="画幅比例"
            value={aspectKey(aspectWidth, aspectHeight)}
            onChange={(event) => {
              const preset = presetFromKey(event.target.value)
              if (preset) onAspect(preset.width, preset.height)
            }}
          >
            {ASPECT_PRESETS.some((item) => item.width === aspectWidth && item.height === aspectHeight) ? null : (
              <option value={aspectKey(aspectWidth, aspectHeight)}>
                {aspectWidth}×{aspectHeight}
              </option>
            )}
            {ASPECT_PRESETS.map((item) => (
              <option key={item.id} value={aspectKey(item.width, item.height)}>
                {item.label}
              </option>
            ))}
          </select>
        ) : null}
        {extraControls}
      </div>
      <span className="tc tc--end" title="时长">
        {formatTimecode(maxFrame, fps)}
      </span>
    </div>
  )
}
