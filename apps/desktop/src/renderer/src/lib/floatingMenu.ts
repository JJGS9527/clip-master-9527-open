/**
 * 浮动菜单（右键菜单）定位。
 *
 * 之前时间线/关键帧的右键菜单都是死板的 `left: clientX; top: clientY`，也就是永远
 * 「左上角贴着光标往右下展开」。在窗口靠右、靠下的位置右键时，菜单下半截直接跑到可视区
 * 外面 —— 那些选项连滚动都碰不到，等于点不了。时间线本来就贴着窗口底部，这个问题在
 * 时间线上几乎是必然发生的。
 *
 * 这里按菜单**量出来的真实尺寸**决定展开方向，和系统右键菜单一样：
 * 默认右下 → 右边放不下就翻到光标左侧 → 下边放不下就翻到光标上方 →
 * 实在放不下就贴边，并给出 maxHeight 让菜单内部滚动，保证每一项都够得着。
 */
import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'

/** 菜单与窗口边缘之间留的安全距离 */
const EDGE = 8
/** 贴边后仍要保证的最小高度：比这个还矮就没法用了，宁可让它内部滚动 */
const MIN_HEIGHT = 120

export type MenuAnchor = {
  x: number
  y: number
  /**
   * 同一坐标换了另一个菜单时（先右键轨头、再在同一点右键片段）用来强制重新测量。
   * 不传也能用，只是那种巧合情况下会沿用上一次的摆放。
   */
  key?: string
}

export type MenuPlacement = { left: number; top: number; maxHeight: number }

/** 纯计算：给定光标、菜单自然尺寸和可视区尺寸，算出摆放位置。 */
export function placeFloatingMenu(
  anchor: { x: number; y: number },
  size: { width: number; height: number },
  viewport: { width: number; height: number }
): MenuPlacement {
  const maxHeight = Math.max(MIN_HEIGHT, viewport.height - EDGE * 2)
  const height = Math.min(size.height, maxHeight)
  const width = Math.min(size.width, Math.max(80, viewport.width - EDGE * 2))

  let left = anchor.x
  if (left + width > viewport.width - EDGE) {
    const flipped = anchor.x - width
    left = flipped >= EDGE ? flipped : viewport.width - EDGE - width
  }
  left = Math.max(EDGE, left)

  let top = anchor.y
  if (top + height > viewport.height - EDGE) {
    const flipped = anchor.y - height
    top = flipped >= EDGE ? flipped : viewport.height - EDGE - height
  }
  top = Math.max(EDGE, top)

  return { left: Math.round(left), top: Math.round(top), maxHeight }
}

/**
 * 把返回的 ref 挂在菜单根节点上、style 摊进它的 style 里，菜单就会自己躲开窗口边缘。
 *
 * 首帧还没量到尺寸，先按光标位置渲染但 `visibility: hidden`；useLayoutEffect 里量完
 * 立刻定位 —— 全在同一次绘制之前完成，所以看不到闪一下再跳过去。
 * 菜单内容变高（多选后多出一项之类）由 ResizeObserver 接住重新摆一次。
 */
export function useFloatingMenu<T extends HTMLElement>(
  anchor: MenuAnchor | null
): { ref: RefObject<T | null>; style: CSSProperties } {
  const ref = useRef<T | null>(null)
  const anchorRef = useRef(anchor)
  anchorRef.current = anchor
  const [placement, setPlacement] = useState<MenuPlacement | null>(null)

  const measure = useCallback((): void => {
    const el = ref.current
    const at = anchorRef.current
    if (!el || !at) return
    const rect = el.getBoundingClientRect()
    // 用「自然尺寸」算翻转：菜单已经被 maxHeight 夹过时 rect.height 是夹完的值，
    // 拿它去判断放不放得下会来回抖。
    const size = {
      width: Math.max(rect.width, el.scrollWidth),
      height: Math.max(rect.height, el.scrollHeight)
    }
    const next = placeFloatingMenu(at, size, { width: window.innerWidth, height: window.innerHeight })
    setPlacement((prev) =>
      prev && prev.left === next.left && prev.top === next.top && prev.maxHeight === next.maxHeight
        ? prev
        : next
    )
  }, [])

  useLayoutEffect(() => {
    if (!anchor) {
      setPlacement(null)
      return
    }
    measure()
    const el = ref.current
    const observer = el ? new ResizeObserver(() => measure()) : null
    if (el && observer) observer.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
    // anchor 每次渲染都是新对象，只能按字段进依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor?.x, anchor?.y, anchor?.key, measure])

  const style: CSSProperties = placement
    ? { left: placement.left, top: placement.top, maxHeight: placement.maxHeight, overflowY: 'auto' }
    : { left: anchor?.x ?? 0, top: anchor?.y ?? 0, visibility: 'hidden' }

  return { ref, style }
}
