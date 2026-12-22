import { useMusic } from '../store/musicStore'
import { FloatFrame } from './FloatFrame'
import { MusicPanel } from './MusicPanel'

/**
 * AI 音乐的浮窗外框（通用 FloatFrame：拖标题栏移动 + 八向缩放 + 最大化 / 默认大小切换）。
 *
 * 外框不管业务 —— 「停靠 / 关闭」在面板第一行工具条里，这里只把回调透传下去。
 */
export function MusicFloat({
  host,
  onDock,
  onClose
}: {
  host: HTMLElement | null
  onDock: () => void
  onClose: () => void
}) {
  const rect = useMusic((state) => state.rect)
  const setRect = useMusic((state) => state.setRect)
  return (
    <FloatFrame
      host={host}
      rect={rect}
      setRect={setRect}
      title="AI 音乐"
      hint="拖标题栏移动 · 列表里双击播放 · 播放器支持歌词 / 黑胶两种预览"
      minWidth={860}
      minHeight={520}
      className="music-float"
      bodyClassName="music-float__body"
    >
      <MusicPanel mode="float" onDock={onDock} onClose={onClose} />
    </FloatFrame>
  )
}
