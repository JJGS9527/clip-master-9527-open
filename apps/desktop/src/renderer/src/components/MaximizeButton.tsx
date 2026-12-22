import { useState, type ReactElement } from 'react'

/**
 * 弹窗 / 浮窗的「最大化 ↔ 默认大小」切换。
 *
 * 最大化只是换一种摆法（铺满宿主区域 / 整个窗口），不改窗口自己记着的位置和大小：
 * 还原时回到最大化之前的样子（没拖过就是打开时的默认大小）。
 * 状态按窗口记在内存里，本次运行内关掉再打开还是上次的摆法；重启软件回到默认大小。
 */
const remembered = new Map<string, boolean>()

export function useMaximized(key: string): [boolean, () => void] {
  const [maximized, setMaximized] = useState(() => remembered.get(key) ?? false)
  const toggle = (): void => {
    setMaximized((prev) => {
      const next = !prev
      remembered.set(key, next)
      return next
    })
  }
  return [maximized, toggle]
}

/** 标题栏右侧的切换按钮（□ = 最大化，❐ = 还原成默认大小） */
export function MaximizeButton({
  maximized,
  onToggle,
  className
}: {
  maximized: boolean
  onToggle: () => void
  className?: string
}): ReactElement {
  const label = maximized ? '还原为默认大小' : '最大化'
  return (
    <button
      type="button"
      className={`win-max${maximized ? ' is-on' : ''}${className ? ` ${className}` : ''}`}
      title={`${label}（双击标题栏也能切换）`}
      aria-label={label}
      aria-pressed={maximized}
      // 标题栏按下就开始拖窗口：按钮自己吃掉 pointerdown，别把点按钮变成拖窗口
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={onToggle}
    >
      {maximized ? (
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <rect x="1.5" y="3.5" width="7" height="7" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <path d="M3.5 3.5V1.5h7v7h-2" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      ) : (
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      )}
    </button>
  )
}
