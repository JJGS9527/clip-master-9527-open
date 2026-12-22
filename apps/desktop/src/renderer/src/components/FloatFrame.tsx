import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { useContainWheel } from '../lib/containWheel'
import { MaximizeButton, useMaximized } from './MaximizeButton'

/**
 * 可拖拽、可八向缩放、可最大化的浮窗外壳。
 *
 * ## 为什么有这个文件
 *
 * 项目里的「AI 窗口」都是 renderer 里的浮层（不是 `BrowserWindow`），
 * 而拖标题栏移动 + 八个把手缩放 + 限制在宿主矩形内这套几何逻辑，
 * 原来在 `AgentFloat` / `CanvasFloat` / `MusicFloat` / `StoryboardFloat` 里
 * **各存了一份几乎一样的拷贝**。再加一个窗口就是第五份。
 *
 * 所以把它抽出来。矩形从 props 进出，这一层不认识任何 store。
 * 现在菜单栏打开的浮窗（对话 / AI 画布 / AI 音乐 / 动效设计 / 手绘动画）都走这里，
 * 标题栏右边的「最大化 ↔ 默认大小」也只在这里写一次。
 */

export type FloatRect = { x: number; y: number; width: number; height: number }

type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

const EDGES: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

/** 把矩形收进宿主范围内，并保证不小于最小尺寸。 */
function clampRect(next: FloatRect, host: DOMRect, minW: number, minH: number): FloatRect {
  const width = Math.min(host.width, Math.max(minW, next.width))
  const height = Math.min(host.height, Math.max(minH, next.height))
  return {
    width,
    height,
    x: Math.min(Math.max(0, next.x), Math.max(0, host.width - width)),
    y: Math.min(Math.max(0, next.y), Math.max(0, host.height - height))
  }
}

export function FloatFrame({
  host,
  rect,
  setRect,
  title,
  hint,
  minWidth = 480,
  minHeight = 360,
  className,
  bodyClassName,
  onClose,
  onDock,
  zIndex,
  onActivate,
  children
}: {
  /** 用来算边界的宿主元素（浮窗被限制在它里面） */
  host: HTMLElement | null
  rect: FloatRect | null
  setRect: (rect: FloatRect) => void
  title: string
  hint?: string
  minWidth?: number
  minHeight?: number
  /** 外框上追加的类名（各窗口原来的 canvas-float / music-float 之类，样式照旧） */
  className?: string
  bodyClassName?: string
  /** 给了就在标题栏右边加一个 × 关闭按钮（插件窗口用；别的浮窗的关闭在面板自己的工具条里） */
  onClose?: () => void
  /** 给了就在标题栏加一个「停靠」按钮：把浮窗变成界面里的一个面板标签（插件窗口用） */
  onDock?: () => void
  /** 多个同类浮窗叠在一起时的前后（插件窗口用）；不给就用样式表里的 */
  zIndex?: number
  /** 在浮窗上按下鼠标（含标题栏）：把它提到最前 */
  onActivate?: () => void
  children: ReactNode
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  /**
   * 拖动过程中的实时矩形。
   *
   * 拖拽时**直接改 DOM style**，不走 setState —— 一次拖动有几百个 pointermove，
   * 每个都触发 React 重渲染会让浮窗跟不上鼠标（而主线程同时还在跑预览引擎）。
   * 松手时才提交一次到 store。
   */
  const liveRef = useRef<FloatRect | null>(rect)
  const dragRef = useRef<{ kind: 'move' | Edge; sx: number; sy: number; start: FloatRect } | null>(null)
  const unbindRef = useRef<(() => void) | null>(null)
  /**
   * 最大化：铺满宿主（停靠区）。只是换个摆法，store 里记的矩形不动 —— 还原时回到最大化之前的大小，
   * 宿主跟着主窗口变大变小时最大化的浮窗也一直铺满（用百分比，不用算出来的像素）。
   */
  const [maximized, toggleMaximized] = useMaximized(`float:${title}`)

  useEffect(() => {
    // 拖拽期间不要被外部的 rect 变化覆盖（否则手里的窗口会跳回去）
    if (!dragRef.current) liveRef.current = rect
  }, [rect])

  // 卸载时摘掉 window 上的监听，否则拖到一半关掉窗口会留下悬空监听
  useEffect(() => () => unbindRef.current?.(), [])

  // 在浮窗里滚滚轮，别让压在下面的列表 / 时间线跟着滚
  useContainWheel(frameRef, rect !== null)

  if (!rect) return null

  const shown = dragRef.current && liveRef.current ? liveRef.current : rect

  const applyFrame = (next: FloatRect): void => {
    liveRef.current = next
    const el = frameRef.current
    if (!el) return
    el.style.left = `${next.x}px`
    el.style.top = `${next.y}px`
    el.style.width = `${next.width}px`
    el.style.height = `${next.height}px`
  }

  const stopDrag = (): void => {
    unbindRef.current?.()
    unbindRef.current = null
    dragRef.current = null
    frameRef.current?.classList.remove('is-dragging')
    const next = liveRef.current
    if (next) setRect(next)
  }

  const begin = (kind: 'move' | Edge, event: PointerEvent<HTMLElement>): void => {
    // 最大化时不能拖也不能拉：要挪先还原（双击标题栏或点右上角按钮）
    if (maximized) return
    event.preventDefault()
    event.stopPropagation()
    const start = liveRef.current ?? rect
    if (!start || !host) return
    unbindRef.current?.()
    dragRef.current = { kind, sx: event.clientX, sy: event.clientY, start }
    // 拖动 / 缩放期间浮窗里的 iframe（插件页面）不接鼠标：不然鼠标一进 iframe，主窗口就收不到 pointermove，窗口卡住不动
    frameRef.current?.classList.add('is-dragging')
    // 再把指针捕获在按下的那个元素上：松手的位置在别的 iframe 上、窗口外面时也一定收得到 pointerup，
    // 不会出现「看着拖完了、其实还在拖」——那样新位置不会存下来，重启后窗口回到旧位置
    const grip = event.currentTarget
    try {
      grip.setPointerCapture(event.pointerId)
    } catch {
      // 指针已经松开了：照常靠 window 上的 pointerup 收尾
    }
    const onLost = (): void => {
      grip.removeEventListener('lostpointercapture', onLost)
      if (dragRef.current) stopDrag()
    }
    grip.addEventListener('lostpointercapture', onLost)

    const onMove = (moveEvent: globalThis.PointerEvent): void => {
      const drag = dragRef.current
      if (!drag || !host) return
      moveEvent.preventDefault()
      const bounds = host.getBoundingClientRect()
      const dx = moveEvent.clientX - drag.sx
      const dy = moveEvent.clientY - drag.sy
      const next = { ...drag.start }
      if (drag.kind === 'move') {
        next.x = drag.start.x + dx
        next.y = drag.start.y + dy
      } else {
        if (drag.kind.includes('e')) next.width = drag.start.width + dx
        if (drag.kind.includes('s')) next.height = drag.start.height + dy
        // 从左/上边拉的时候，位置和尺寸要一起变，否则窗口会往右下角跑
        if (drag.kind.includes('w')) {
          next.width = drag.start.width - dx
          next.x = drag.start.x + dx
        }
        if (drag.kind.includes('n')) {
          next.height = drag.start.height - dy
          next.y = drag.start.y + dy
        }
      }
      applyFrame(clampRect(next, bounds, minWidth, minHeight))
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stopDrag)
    window.addEventListener('pointercancel', stopDrag)
    unbindRef.current = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stopDrag)
      window.removeEventListener('pointercancel', stopDrag)
    }
  }

  return (
    <div
      ref={frameRef}
      className={`agent-float${className ? ` ${className}` : ''}${maximized ? ' is-max' : ''}`}
      style={{
        ...(maximized
          ? { left: 0, top: 0, width: '100%', height: '100%' }
          : { left: shown.x, top: shown.y, width: shown.width, height: shown.height }),
        ...(zIndex !== undefined ? { zIndex } : {})
      }}
      onPointerDownCapture={onActivate}
    >
      <div
        className="agent-float__title"
        onPointerDown={(event) => begin('move', event)}
        onDoubleClick={(event) => {
          // 双击标题栏切换最大化（标题栏上的按钮自己拦了双击，不会走到这里）
          if ((event.target as HTMLElement).closest('button')) return
          toggleMaximized()
        }}
      >
        <span>{title}</span>
        {hint ? <em>{hint}</em> : null}
        {onDock ? (
          <button
            type="button"
            className="win-max win-dock"
            title="停靠到界面里（变成一个面板标签，不再挡着时间线和预览）"
            onPointerDown={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
            onClick={onDock}
          >
            停靠
          </button>
        ) : null}
        <MaximizeButton maximized={maximized} onToggle={toggleMaximized} />
        {onClose ? (
          <button
            type="button"
            className="win-max win-close"
            title="关闭"
            aria-label="关闭"
            onPointerDown={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
            onClick={onClose}
          >
            ×
          </button>
        ) : null}
      </div>
      <div className={`agent-float__body${bodyClassName ? ` ${bodyClassName}` : ''}`}>{children}</div>
      {maximized
        ? null
        : EDGES.map((edge) => (
          <i
            key={edge}
            className={`agent-float__handle agent-float__handle--${edge}`}
            onPointerDown={(event) => begin(edge, event)}
          />
        ))}
    </div>
  )
}
