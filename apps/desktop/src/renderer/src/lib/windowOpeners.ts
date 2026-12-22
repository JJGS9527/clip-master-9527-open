/**
 * 从任意组件打开某个 AI 窗口（对话、动效设计、AI 音乐…）。
 *
 * 这些窗口的「打开」逻辑写在 App.tsx 里（隐藏 → 浮窗；停靠 → 选中页签；页签被关了 → 重新停靠），
 * 依赖 App 私有的 flexlayout Model 和宿主尺寸。其它组件（时间线右键、面板右键）想打开窗口，
 * 以前只能各自抄一份不完整的逻辑。这里由 App 把自己的打开函数登记进来，别处按名字调，
 * 行为和菜单栏完全一致。
 */

/** 「AI 视频」「AI 故事板」并进了 AI 画布（视频节点 / 故事板节点），要打开它们就打开 canvas */
export type WindowName = 'chat' | 'canvas' | 'music' | 'motionDesign' | 'handAnim' | 'cover'

const openers = new Map<WindowName, () => void>()

/** App 挂载时登记，返回注销函数。 */
export function registerWindowOpener(name: WindowName, open: () => void): () => void {
  openers.set(name, open)
  return () => {
    if (openers.get(name) === open) openers.delete(name)
  }
}

/** 打开某个窗口。App 还没登记（启动极早期）时返回 false，调用方自己决定怎么提示。 */
export function openWindow(name: WindowName): boolean {
  const open = openers.get(name)
  if (!open) return false
  open()
  return true
}
