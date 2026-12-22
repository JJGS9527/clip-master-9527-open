import { memo } from 'react'
import { buildTicks } from '../lib/rulerTicks'

/**
 * 时间标尺刻度。
 *
 * 用 memo 包起来：时间线只要重渲染就会走到这里重算一遍刻度，而缩放/滚动/可视宽度没变时
 * 刻度是完全一样的。props 全是原始值，浅比较就够。
 */
export const Ruler = memo(function Ruler({
  pxPerFrame,
  fps,
  scrollX,
  viewW,
  contentEnd
}: {
  pxPerFrame: number
  fps: number
  scrollX: number
  viewW: number
  contentEnd: number
}) {
  const totalWidth = Math.max(contentEnd * pxPerFrame, viewW, 1)
  const timelineFrames = Math.max(1, Math.round(totalWidth / pxPerFrame))
  const ticks = buildTicks(pxPerFrame, fps, scrollX, viewW, timelineFrames)
  return (
    <>
      {ticks.map((tick, index) => (
        <div
          key={index}
          className={`tl-tick ${tick.major ? 'tl-tick--major' : 'tl-tick--minor'}`}
          style={{ left: tick.x }}
        >
          {tick.label ? <span className="tl-tick-label">{tick.label}</span> : null}
          {tick.frameLabel ? <span className="tl-tick-frame">{tick.frameLabel}</span> : null}
        </div>
      ))}
    </>
  )
})
