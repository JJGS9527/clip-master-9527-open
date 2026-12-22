import { useAnimStudio } from '../../store/animStudioStore'
import { FloatFrame } from '../FloatFrame'
import { AnimStudioPanel } from './AnimStudioPanel'

/** 手绘动画窗口的浮窗形态（里面有画布 + 帧条 + 图层 + AI 对话，最小尺寸给大一点） */
export function AnimStudioFloat({ host, onDock, onClose }: { host: HTMLElement | null; onDock: () => void; onClose: () => void }) {
  const rect = useAnimStudio((state) => state.rect)
  const setRect = useAnimStudio((state) => state.setRect)
  return (
    <FloatFrame host={host} rect={rect} setRect={setRect} title="手绘动画" hint="AI 一笔一笔起稿 · 可手改 · 逐帧 · 放上时间线" minWidth={960} minHeight={560}>
      <AnimStudioPanel mode="float" onDock={onDock} onClose={onClose} />
    </FloatFrame>
  )
}
