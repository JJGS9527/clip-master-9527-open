/**
 * 时间线面板里「只有面板自己做得了」的命令。
 *
 * 适应缩放要量面板的可视宽度，加标记要用工具栏上选的标记颜色 —— 这些状态都在 Timeline 组件里。
 * 快捷键（或菜单）发命令，显示着当前时间线的那个面板接；一个都没接（时间线页签都关了）调用方拿到 false，
 * 自己在状态栏说一句，而不是按了没反应。
 */
export type TimelineCommand = 'fitZoom' | 'addMarker'

/** 返回 true = 接了（后面的面板不再收到） */
type Listener = (command: TimelineCommand) => boolean

const listeners = new Set<Listener>()

export function onTimelineCommand(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitTimelineCommand(command: TimelineCommand): boolean {
  for (const listener of [...listeners]) {
    if (listener(command)) return true
  }
  return false
}
