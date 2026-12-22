import { memo, useEffect, useRef } from 'react'
import { animDurationSec, animFrameAtTick, animTotalTicks, renderAnimFrame, type AnimFrame, type AnimLayer, type AnimPart } from '@kb/preview-engine'
import { useAnimStudio } from '../../store/animStudioStore'

const THUMB_H = 54

/**
 * 一张画的缩略图。只在这一帧、图层表、部件库、底色变了时重画 ——
 * 画一笔只换掉当前那一帧的对象，别的缩略图不动（几十帧也不卡）。
 */
const FrameThumb = memo(function FrameThumb({
  index,
  frame,
  layers,
  parts,
  bg,
  width,
  height
}: {
  index: number
  frame: AnimFrame
  layers: AnimLayer[]
  parts: AnimPart[]
  bg: string
  width: number
  height: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const doc = useAnimStudio.getState().doc
    const w = Math.max(8, Math.round((THUMB_H * width) / height))
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(THUMB_H * dpr)
    canvas.style.width = `${w}px`
    canvas.style.height = `${THUMB_H}px`
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!doc.frames[index]) return
    const img = renderAnimFrame({ ...doc, bg: bg || '#ffffff' }, index, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0)
  }, [index, frame, layers, parts, bg, width, height])
  return <canvas ref={ref} className="ans-frame__thumb" />
})

export function AnimFrames() {
  const doc = useAnimStudio((s) => s.doc)
  const current = useAnimStudio((s) => s.frame)
  const playing = useAnimStudio((s) => s.playing)
  const playTick = useAnimStudio((s) => s.playTick)
  const setFrame = useAnimStudio((s) => s.setFrame)
  const insertFrame = useAnimStudio((s) => s.insertFrame)
  const deleteFrame = useAnimStudio((s) => s.deleteFrame)
  const moveFrame = useAnimStudio((s) => s.moveFrame)
  const setHold = useAnimStudio((s) => s.setHold)
  const setPlaying = useAnimStudio((s) => s.setPlaying)
  const stripRef = useRef<HTMLDivElement>(null)
  const shown = playing ? animFrameAtTick(doc, playTick) : current

  // 当前帧（或播放到的那一帧）滚进可见区
  useEffect(() => {
    const node = stripRef.current?.querySelector<HTMLElement>(`[data-frame="${shown}"]`)
    node?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [shown])

  const ticks = animTotalTicks(doc)
  return (
    <div className="ans-frames">
      <div className="ans-frames__bar">
        <button type="button" className={`btn btn--mini${playing ? ' is-on' : ''}`} onClick={() => setPlaying(!playing)} title="播放 / 暂停（空格）">
          {playing ? '❚❚ 暂停' : '▶ 播放'}
        </button>
        <button type="button" className="btn btn--mini" onClick={() => insertFrame(current, 'blank')} title="在当前帧后面加一张空白画">
          ＋空白帧
        </button>
        <button type="button" className="btn btn--mini" onClick={() => insertFrame(current, 'duplicate')} title="复制当前帧（在它上面改，做下一张）">
          复制帧
        </button>
        <button type="button" className="btn btn--mini" onClick={() => deleteFrame(current)} title="删掉当前帧（只剩一帧时清空它）">
          删除帧
        </button>
        <button type="button" className="btn btn--mini" disabled={current <= 0} onClick={() => moveFrame(current, current - 1)} title="往前挪">
          ◀
        </button>
        <button type="button" className="btn btn--mini" disabled={current >= doc.frames.length - 1} onClick={() => moveFrame(current, current + 1)} title="往后挪">
          ▶
        </button>
        <span className="ans-frames__info">
          共 {doc.frames.length} 张 · {ticks} 拍 · {animDurationSec(doc).toFixed(2)} 秒 @ {doc.fps}fps
        </span>
      </div>
      <div className="ans-frames__strip" ref={stripRef}>
        {doc.frames.map((frame, index) => (
          <div
            key={frame.id}
            data-frame={index}
            className={`ans-frame${index === shown ? ' is-current' : ''}`}
            title={frame.note ? `分镜：${frame.note}` : undefined}
            onClick={() => {
              if (playing) setPlaying(false)
              setFrame(index)
            }}
          >
            <FrameThumb index={index} frame={frame} layers={doc.layers} parts={doc.parts} bg={doc.bg} width={doc.width} height={doc.height} />
            <div className="ans-frame__meta">
              <span>{index}</span>
              <label title="这张画停几拍（一拍二 = 2）">
                ×
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={frame.hold}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setHold(index, Number(e.target.value) || 1)}
                />
              </label>
            </div>
            {frame.note ? <div className="ans-frame__note">{frame.note}</div> : null}
          </div>
        ))}
      </div>
    </div>
  )
}
