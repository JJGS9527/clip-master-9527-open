import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { setScene3dLength } from '../../lib/scene3dActions'
import { useEditor } from '../../store'
import { useScene3d } from '../../store/scene3dStore'
import { formatClipTime, useScene3dCtx } from './context'

/** 「1.5」「00:05.00」「5:00.12」都认，换成帧数；认不出返回 null */
function parseLength(text: string, fps: number): number | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  const clock = /^(\d+):(\d{1,2})(?:\.(\d{1,2}))?$/.exec(trimmed)
  if (clock) {
    const [, mm, ss, ff] = clock
    return (Number(mm) * 60 + Number(ss)) * fps + Number(ff ?? 0)
  }
  const sec = Number.parseFloat(trimmed)
  return Number.isFinite(sec) && sec > 0 ? Math.round(sec * fps) : null
}

/** 总时长：点一下就能改 3D合成的长度（秒，或者 分:秒.帧） */
function LengthField({ timelineId, length, fps }: { timelineId: string; length: number; fps: number }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])
  if (!editing) {
    return (
      <button
        type="button"
        className="s3d-length"
        title="点一下改这个 3D合成的长度（时间线上用满整段的片段跟着变）"
        onClick={() => {
          setText((length / fps).toFixed(2))
          setEditing(true)
        }}
      >
        / {formatClipTime(length, fps)}
      </button>
    )
  }
  const done = (commit: boolean): void => {
    setEditing(false)
    if (!commit) return
    const frames = parseLength(text, fps)
    if (frames === null) {
      useEditor.getState().setStatus(`「${text}」不是时长：写秒数（比如 8 或 7.5），或者 分:秒.帧（比如 0:08.00）`)
      return
    }
    useEditor.getState().setStatus(setScene3dLength(timelineId, frames).message)
  }
  return (
    <span className="s3d-length-edit">
      /
      <input
        ref={inputRef}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => done(true)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') done(true)
          else if (event.key === 'Escape') done(false)
          else return
          event.preventDefault()
          event.stopPropagation()
        }}
      />
      秒
    </span>
  )
}

/** 视口和输出画面下面的传输条：片段内时间、跳头尾、逐帧、播放、拖动条 */
export function Transport() {
  const { length, fps, size, timelineId } = useScene3dCtx()
  const frame = useScene3d((s) => s.frame)
  const playing = useScene3d((s) => s.playing)
  const barRef = useRef<HTMLDivElement>(null)
  const last = Math.max(0, length - 1)
  const ui = useScene3d.getState
  const go = (target: number): void => {
    // 播放中跳转先停下（和剪辑页一样）
    if (ui().playing) ui().setPlaying(false)
    ui().setFrame(Math.max(0, Math.min(last, Math.round(target))))
  }
  const scrubTo = (clientX: number): void => {
    const rect = barRef.current?.getBoundingClientRect()
    if (!rect) return
    const t = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)))
    go(t * last)
  }
  // 拖动在 window 上跟：拖出这条细条也不断
  const onBarDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    scrubTo(event.clientX)
    const move = (e: PointerEvent): void => scrubTo(e.clientX)
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const progress = last > 0 ? Math.min(1, frame / last) : 0
  return (
    <div className="s3d-transport">
      <div ref={barRef} className="s3d-scrub" onPointerDown={onBarDown}>
        <span className="s3d-scrub-fill" style={{ width: `${progress * 100}%` }} />
        <span className="s3d-scrub-head" style={{ left: `${progress * 100}%` }} />
      </div>
      <div className="s3d-transport-row">
        <span className="s3d-time">
          {formatClipTime(frame, fps)} <LengthField timelineId={timelineId} length={length} fps={fps} />
        </span>
        <div className="s3d-transport-buttons">
          <button type="button" title="跳到开头（Shift+←）" onClick={() => go(0)}>
            ⏮
          </button>
          <button type="button" title="上一帧（←）" onClick={() => go(frame - 1)}>
            ◀
          </button>
          <button
            type="button"
            className="s3d-play"
            title={playing ? '暂停（空格）' : '播放（空格，播到头接着从头放）'}
            onClick={() => ui().setPlaying(!playing)}
          >
            {playing ? '❚❚' : '▶'}
          </button>
          <button type="button" title="下一帧（→）" onClick={() => go(frame + 1)}>
            ▶
          </button>
          <button type="button" title="跳到结尾（Shift+→）" onClick={() => go(last)}>
            ⏭
          </button>
        </div>
        <span className="s3d-transport-info">
          {size.width}×{size.height} · {Math.round(fps * 100) / 100} fps · 片段内时间
        </span>
      </div>
    </div>
  )
}
