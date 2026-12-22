import { useAgent } from '../store/agentStore'
import { AgentPanel } from './AgentPanel'
import { FloatFrame } from './FloatFrame'

/**
 * 对话窗口的浮窗形态。
 *
 * 拖拽与缩放的几何逻辑已经抽到 `FloatFrame`（原来在这里、CanvasFloat、MusicFloat、
 * StoryboardFloat 里各存了一份相同的拷贝）。这里只剩下「接哪个 store、装什么内容」。
 */
export function AgentFloat({
  host,
  onDock,
  onClose
}: {
  host: HTMLElement | null
  onDock: () => void
  onClose: () => void
}) {
  const rect = useAgent((state) => state.rect)
  const setRect = useAgent((state) => state.setRect)
  return (
    <FloatFrame
      host={host}
      rect={rect}
      setRect={setRect}
      title="对话"
      hint="拖标题栏移动 · 可停靠到其他窗口"
    >
      <AgentPanel mode="float" onDock={onDock} onClose={onClose} />
    </FloatFrame>
  )
}
