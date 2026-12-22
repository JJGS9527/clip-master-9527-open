import { useEffect, type RefObject } from 'react'

/**
 * 浮窗里的滚轮不许「漏」到压在它下面的面板。
 *
 * Chromium（Electron 38 实测）有个怪癖：光标下这一串祖先里没有能滚的东西时
 * （画布、工具栏、标题栏……），它会把这次滚动交给屏幕上压在浮窗**下面**的滚动容器
 * （左侧素材列表、时间线），哪怕那个容器根本不是浮窗的祖先。
 * 表现就是「在浮窗里滚滚轮，左边的列表跟着滚」。
 *
 * React 的 onWheel 是 passive 的，在里面 preventDefault 不起作用，所以这里挂原生非 passive 监听：
 * 从光标下的元素往上到浮窗根，还有滚动容器能朝这个方向滚就照常放行，否则把浏览器的默认滚动吃掉。
 * 只吃默认滚动、不拦冒泡，React 的 onWheel（画布缩放之类）照样收得到。
 */
export function useContainWheel(ref: RefObject<HTMLElement | null>, active = true): void {
  useEffect(() => {
    const root = ref.current
    if (!active || !root) return
    const onWheel = (event: WheelEvent): void => {
      const target = event.target
      // 聚焦的数字框：Chromium 用滚轮加减数值，这次滚动它自己会吃掉
      if (target instanceof HTMLInputElement && target.type === 'number' && target === document.activeElement) return
      if (!canScrollWithin(target, root, event.deltaX, event.deltaY)) event.preventDefault()
    }
    root.addEventListener('wheel', onWheel, { passive: false })
    return () => root.removeEventListener('wheel', onWheel)
  }, [ref, active])
}

const SCROLLABLE = /auto|scroll|overlay/

/** 从 target 往上到 root（不含）之间，有没有滚动容器还能朝 (dx, dy) 这个方向滚 */
function canScrollWithin(target: EventTarget | null, root: HTMLElement, dx: number, dy: number): boolean {
  for (let el = target instanceof Element ? target : null; el && el !== root; el = el.parentElement) {
    if (dy !== 0 && el.scrollHeight > el.clientHeight + 1 && SCROLLABLE.test(getComputedStyle(el).overflowY)) {
      if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true
    }
    if (dx !== 0 && el.scrollWidth > el.clientWidth + 1 && SCROLLABLE.test(getComputedStyle(el).overflowX)) {
      if (dx > 0 ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : el.scrollLeft > 0) return true
    }
  }
  return false
}
