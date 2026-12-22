import { useMotionDesign } from '../store/motionDesignStore'
import { FloatFrame } from './FloatFrame'
import { MotionDesignPanel } from './MotionDesignPanel'

/**
 * 动效设计窗口的浮窗形态。
 *
 * 最小尺寸比对话窗口大不少：里面是三栏（对话 / JSON / 预览），
 * 按对话窗口那个 480 宽来限制的话三栏会挤成三条缝。
 */
export function MotionDesignFloat({
  host,
  onDock,
  onClose
}: {
  host: HTMLElement | null
  onDock: () => void
  onClose: () => void
}) {
  const rect = useMotionDesign((state) => state.rect)
  const setRect = useMotionDesign((state) => state.setRect)
  return (
    <FloatFrame
      host={host}
      rect={rect}
      setRect={setRect}
      title="动效设计"
      hint="对话生成 · 可手改 JSON · 存为动效或贴纸"
      minWidth={900}
      minHeight={520}
    >
      <MotionDesignPanel mode="float" onDock={onDock} onClose={onClose} />
    </FloatFrame>
  )
}
