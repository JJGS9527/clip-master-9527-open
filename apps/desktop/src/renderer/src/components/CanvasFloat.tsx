import { useCanvas } from '../store/canvasStore'
import { FloatFrame } from './FloatFrame'
import { InfiniteCanvas } from './InfiniteCanvas'

/**
 * AI 画布的浮窗形态（通用 FloatFrame：拖标题栏移动 + 八向缩放 + 最大化 / 默认大小切换）。
 * 「停靠 / 关闭」在画布自己的工具条里，这里只把回调透传下去。
 */
export function CanvasFloat({
  host,
  onDock,
  onClose
}: {
  host: HTMLElement | null
  onDock: () => void
  onClose: () => void
}) {
  const rect = useCanvas((state) => state.rect)
  const setRect = useCanvas((state) => state.setRect)
  return (
    <FloatFrame
      host={host}
      rect={rect}
      setRect={setRect}
      title="AI 画布"
      hint="图像 / 视频 / 故事板节点 · 双击空白新建节点 · 滚轮缩放 · 可拖入图片"
      minWidth={560}
      minHeight={400}
      className="canvas-float"
      bodyClassName="canvas-float__body"
    >
      <InfiniteCanvas mode="float" onDock={onDock} onClose={onClose} />
    </FloatFrame>
  )
}
