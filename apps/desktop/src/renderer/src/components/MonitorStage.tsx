import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

type MonitorStageProps = {
  aspect?: number
  children: ReactNode
}

export function MonitorStage({ aspect = 16 / 9, children }: MonitorStageProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  /**
   * 尺寸计算合并到一帧里做。
   *
   * flexlayout 开了 realtimeResize，窗口最大化 / 拖分隔条的过程中 ResizeObserver
   * 会每帧回调；原来每次回调都直接 setState，而 setState 又改的是 inline width/height，
   * 于是「读 clientWidth → 写 inline 尺寸 → 再读」在一帧内反复触发强制重排。
   * 这里做两件事：用 rAF 把连续回调压成一帧一次；算出来和上次一样就不 setState。
   */
  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return
    let raf = 0
    const recompute = (): void => {
      raf = 0
      /**
       * 要按内容盒算，不能直接用 clientWidth / clientHeight —— 它们含 padding（.monitor-stage 四周 10px），
       * 而画面所在的 .preview 只有内容盒那么大、还是 overflow:hidden。直接用的话，
       * 受限的那一边会大出 2×padding，居中后被两头各裁掉一截：竖屏工程的画面顶和底各少 10px，
       * 安全框、抖音界面这类贴边的辅助层也跟着被裁，看不出边上到底有没有被挡。
       */
      const style = getComputedStyle(el)
      const cw = el.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)
      const ch = el.clientHeight - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0)
      if (cw <= 0 || ch <= 0) return
      let w = cw
      let h = cw / aspect
      if (h > ch) {
        h = ch
        w = ch * aspect
      }
      const next = { w: Math.floor(w), h: Math.floor(h) }
      setSize((prev) => (prev.w === next.w && prev.h === next.h ? prev : next))
    }
    const schedule = (): void => {
      if (raf) return
      raf = requestAnimationFrame(recompute)
    }
    recompute()
    const observer = new ResizeObserver(schedule)
    observer.observe(el)
    return () => {
      if (raf) cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [aspect])

  return (
    <div className="monitor-stage" ref={stageRef}>
      <div className="preview">
        <div
          className="preview-frame"
          style={size.w > 0 ? { width: size.w, height: size.h } : { visibility: 'hidden' }}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
