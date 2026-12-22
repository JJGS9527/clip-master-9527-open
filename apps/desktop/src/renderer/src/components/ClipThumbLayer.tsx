import { clipDurationFrames, type Asset, type Clip } from '@kb/project-schema'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { filmstripCellRect, loadFilmstrip, type Filmstrip } from '../lib/filmstrip'
import { uiWarn } from '../lib/uiLog'

/** 取不到缩略图时最多再试几次 */
const RETRY_LIMIT = 3
/** 重试间隔基数（线性退避：1×、2×、3×） */
const RETRY_MS = 1500

/**
 * 时间线片段上的胶片条缩略图。
 *
 * 每一格画的是**片段里该位置对应的那一帧**。数据来自主进程一次性抽好的雪碧图
 * （整条素材一张网格图，落盘缓存），这里只负责按源时间换算格号再 blit。
 * 所以裁剪把手怎么拖、缩放条怎么拉，都不会触发重新抽帧。
 *
 * 不拉伸是这样保证的：网格里每格的宽高比就等于素材的宽高比（主进程用
 * `scale=cellW:cellH` 按探测到的尺寸算出来的），这里按「高度铺满、宽度 = 高度 × 格子比例」
 * 算瓦片宽度，整格 `drawImage` 进去既不变形也不裁切。
 */
type Props = {
  clip: Clip
  asset: Asset
  /** 工程帧率。片段的 in/out 是帧，要换算成素材里的秒才能对上网格的格号 */
  fps: number
  style?: CSSProperties
}

export function ClipThumbLayer({ clip, asset, fps, style }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [strip, setStrip] = useState<Filmstrip | null>(null)
  /**
   * 进过视口没有？
   *
   * 第一次要一条胶片会让主进程把整条素材顺序解码一遍（长素材几十秒）。
   * 时间线横向可以拉得很长，不做懒加载的话打开工程就会为屏幕外几十条片段一起排队。
   * 一旦可见过就不再复位 —— 主进程落盘、渲染端也有解码缓存，再次显示是免费的。
   */
  const [seen, setSeen] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = (): void => {
      const w = el.clientWidth
      const h = el.clientHeight
      // 尺寸没变就不 setState：缩放时 ResizeObserver 会连续触发，
      // 每次换新对象都会重设 canvas.width（等于清屏）并全量重画
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    }
    update()
    const resize = new ResizeObserver(update)
    resize.observe(el)
    // rootMargin 提前一屏开始准备，滚过去时图已经在了
    const intersect = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setSeen(true)
      },
      { rootMargin: '320px' }
    )
    intersect.observe(el)
    return () => {
      resize.disconnect()
      intersect.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!seen) return
    let alive = true
    let timer = 0
    /**
     * 依赖里只有 `asset`：一个素材一条胶片，和这条片段的裁剪、和缩放都无关。
     * 这是雪碧图方案最大的好处 —— 上一版按「片段源区间 + 缩放档位」取，
     * 拖一下裁剪把手或缩放条就得重抽一遍。
     */
    void loadFilmstrip(asset).then((next) => {
      if (!alive) return
      if (next) {
        setStrip(next)
        return
      }
      /**
       * 取不到，退避重试。最常见的原因是**代理文件还在转码队列里**
       * （取源优先用 proxyPath），过一会儿就好了。失败不缓存，所以重试是真的会重来。
       * 不重试的话这条片段整场会话都是空的：本 effect 的依赖在失败后不会再变。
       */
      if (attempt >= RETRY_LIMIT) {
        uiWarn('filmstrip', '片段缩略图取不到，已放弃重试', {
          素材: asset.name,
          kind: asset.kind,
          path: asset.path,
          proxy: asset.proxyPath,
          尝试次数: attempt + 1
        })
        return
      }
      timer = window.setTimeout(() => setAttempt((n) => n + 1), RETRY_MS * (attempt + 1))
    })
    return () => {
      alive = false
      if (timer) window.clearTimeout(timer)
    }
  }, [seen, asset, attempt])

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas) delete canvas.dataset.filmstripReady
    if (!canvas || size.w <= 0 || size.h <= 0) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const width = Math.max(1, Math.floor(size.w * dpr))
    const height = Math.max(1, Math.floor(size.h * dpr))
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, width, height)
    if (!strip || strip.cellW <= 0 || strip.cellH <= 0) return
    // 高度铺满 + 宽度按格子自身比例 ⇒ 等比，不拉伸
    const tileW = Math.max(1, Math.round((height * strip.cellW) / strip.cellH))
    const duration = Math.max(1, clipDurationFrames(clip))
    const safeFps = Math.max(1, fps)
    for (let x = 0; x < width; x += tileW) {
      // 这一块瓦片左边缘落在片段里的位置 → 素材时间 → 网格格号
      const local = (x / width) * duration
      const sourceSec = (clip.inFrame + local) / safeFps
      const { sx, sy } = filmstripCellRect(strip, sourceSec)
      // 最后一块画出界会被画布自动裁掉，看到的是这一帧的左半部分而不是被压扁的整帧
      ctx.drawImage(strip.bitmap, sx, sy, strip.cellW, strip.cellH, x, 0, tileW, height)
    }
    canvas.dataset.filmstripReady = 'true'
    // 格与格之间压一条暗线，看起来才像胶片条而不是一张糊掉的长图
    if (tileW < width) {
      ctx.fillStyle = 'rgba(0,0,0,0.38)'
      for (let x = tileW; x < width; x += tileW) ctx.fillRect(x, 0, 1, height)
    }
  }, [strip, size, clip, fps])

  return (
    <div ref={containerRef} className="clip-thumb-layer" style={style}>
      <canvas ref={canvasRef} className="clip-thumb" />
    </div>
  )
}
