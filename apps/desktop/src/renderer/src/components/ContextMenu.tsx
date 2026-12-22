import { useEffect, type ReactElement } from 'react'
import { useFloatingMenu, type MenuAnchor } from '../lib/floatingMenu'

export type ContextMenuItem =
  | { kind?: 'item'; label: string; onClick: () => void; disabled?: boolean; title?: string }
  | { kind: 'sep' }
  | { kind: 'title'; label: string }

/**
 * 通用右键菜单（样式和时间线菜单同一套 `.tl-menu`，定位走 useFloatingMenu 自动避边）。
 *
 * 菜单外按下、滚轮（菜单内部滚动除外）、Esc 都会关闭 —— 和时间线菜单的关闭口径一致。
 * 点菜单项时先关菜单再执行，异步动作不会让菜单悬在那里。
 */
export function ContextMenu({
  anchor,
  items,
  onClose
}: {
  anchor: MenuAnchor | null
  items: ContextMenuItem[]
  onClose: () => void
}): ReactElement | null {
  const { ref, style } = useFloatingMenu<HTMLDivElement>(anchor)

  useEffect(() => {
    if (!anchor) return
    const onPointer = (event: PointerEvent): void => {
      if (ref.current && event.target instanceof Node && ref.current.contains(event.target)) return
      onClose()
    }
    const onWheel = (event: WheelEvent): void => {
      if (ref.current && event.target instanceof Node && ref.current.contains(event.target)) return
      onClose()
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('wheel', onWheel, { capture: true, passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('wheel', onWheel, { capture: true })
      window.removeEventListener('keydown', onKey)
    }
  }, [anchor, onClose, ref])

  if (!anchor) return null
  return (
    <div ref={ref} className="tl-menu" style={style} onContextMenu={(event) => event.preventDefault()}>
      {items.map((item, index) => {
        if (item.kind === 'sep') return <span key={`sep-${index}`} className="tl-menu-sep" />
        if (item.kind === 'title') {
          return (
            <div key={`title-${index}`} className="tl-menu-title">
              {item.label}
            </div>
          )
        }
        return (
          <button
            key={`${item.label}-${index}`}
            type="button"
            className="tl-menu-item"
            disabled={item.disabled}
            title={item.title}
            onClick={() => {
              onClose()
              item.onClick()
            }}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
