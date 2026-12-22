import { getTimeline } from '@kb/project-schema'
import { STICKER_ASSETS, STICKER_CATEGORIES, allStickerAssets, paintStickerThumb, type StickerCategory } from '@kb/preview-engine'
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { setTimelineDragGhost } from '../lib/assetThumb'
import { writeStickerDrag } from '../lib/dnd'
import { useStopHoverOnDrag } from '../lib/thumbPaint'
import { MOTION_GAP, keepMotionGridMetrics, motionGridMetrics, observeMotionGrid, type MotionGridMetrics } from '../lib/motionGrid'
import { playheadOf, useEditor } from '../store'
import { pickFavorites, useFavorites } from '../store/favoriteStore'
import { customDocInfo, customDocScopeLabel } from '../lib/customAssets'
import { customDocMenuItems } from '../lib/customDocMenu'
import { CategoryRail, FAVORITES_CATEGORY, FavStar } from './CategoryRail'
import { ContextMenu } from './ContextMenu'

const FALLBACK = motionGridMetrics(739)
/** 一页铺多少张。上千张一次全铺会建上千块 2 倍分辨率画布，面板直接卡死 */
const PAGE = 120

/** 缩略图：进入可视区才画（看不见的没必要画），鼠标悬停时播放动作预览。 */
const StickerThumb = memo(function StickerThumb({
  id,
  thumbW,
  thumbH,
  rev
}: {
  id: string
  thumbW: number
  thumbH: number
  /** 自制贴纸注册表的版本号：同一个 id 被覆盖保存后静帧要重画（内置贴纸恒为 0） */
  rev: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [hover, setHover] = useState(false)
  // 拖动时 mouseleave 不来，悬停动画会一直跑到松手（见 useStopHoverOnDrag）
  useStopHoverOnDrag(hover, setHover)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' }
    )
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    // CPU 画布：GPU 画布每块都是独立合成层，上百块会拖慢每一帧的层化（见 MotionPanel 的 thumbContext）
    const ctx = canvas?.getContext('2d', { willReadFrequently: true })
    if (!canvas || !ctx || !visible) return
    paintStickerThumb(ctx, id, canvas.width, canvas.height)
  }, [id, rev, thumbH, thumbW, visible])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d', { willReadFrequently: true })
    if (!canvas || !ctx || !hover) return
    let raf = 0
    const started = performance.now()
    const tick = (now: number): void => {
      // 取片段中段（入场之后、出场之前）循环播放：看得到入场收尾和循环动作
      const cycle = ((now - started) / 3200) % 1
      paintStickerThumb(ctx, id, canvas.width, canvas.height, 0.12 + cycle * 0.72)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      paintStickerThumb(ctx, id, canvas.width, canvas.height)
    }
  }, [hover, id])

  return (
    <div className="motion-thumb" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <canvas ref={canvasRef} className="motion-canvas" width={thumbW * 2} height={thumbH * 2} />
    </div>
  )
})
type StickerFilter = StickerCategory | 'all' | typeof FAVORITES_CATEGORY

export function StickerPanel() {
  const addStickerToTrack = useEditor((s) => s.addStickerToTrack)
  const setStatus = useEditor((s) => s.setStatus)
  // 自定义贴纸存在模块级注册表里，改它不会触发重渲染；订阅版本号才能让列表跟着刷新
  const customRev = useEditor((s) => s.customAssetsRev)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<StickerFilter>('all')
  const favIds = useFavorites((s) => s.lists.sticker)
  const [sub, setSub] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [metrics, setMetrics] = useState<MotionGridMetrics>(FALLBACK)
  const [menu, setMenu] = useState<{ x: number; y: number; id: string; name: string } | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLDivElement>(null)
  const focus = useEditor((s) => s.customFocus)

  // 动效设计 / AI 刚存了一份自定义贴纸（或花字）：切到「自定义」分类
  useEffect(() => {
    if (focus && focus.kind === 'sticker') setFilter('custom')
  }, [focus])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    // 藏起来（宽 0）、没变都不更新，见 observeMotionGrid
    return observeMotionGrid(el, (next) => setMetrics(keepMotionGridMetrics(next)))
  }, [])

  const all = useMemo(() => {
    // customRev 只是刷新信号，不参与计算
    void customRev
    return allStickerAssets()
  }, [customRev])

  /** 左侧分类栏：每类多少张（只在清单变了时数一遍） */
  const railItems = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of all) counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
    return STICKER_CATEGORIES.map((item) => ({
      id: item.id,
      label: item.label,
      count: item.id === 'all' ? all.length : (counts.get(item.id) ?? 0)
    }))
  }, [all])

  /** 收藏里还在的那些（贴纸被删了之后，收藏记录留着也不显示、不计数） */
  const favorites = useMemo(() => pickFavorites(favIds, all, (item) => item.id), [all, favIds])

  const inCategory = useMemo(
    () =>
      filter === FAVORITES_CATEGORY ? favorites : all.filter((item) => filter === 'all' || item.category === filter),
    [all, favorites, filter]
  )

  /** 当前分类下的二级子类（贴纸写了 sub 才有），按出现顺序 */
  const subs = useMemo(() => {
    const out = new Map<string, number>()
    if (filter === 'all' || filter === FAVORITES_CATEGORY) return out
    for (const item of inCategory) if (item.sub) out.set(item.sub, (out.get(item.sub) ?? 0) + 1)
    return out.size > 1 ? out : new Map<string, number>()
  }, [filter, inCategory])

  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    return inCategory.filter((item) => {
      if (sub && item.sub !== sub) return false
      return (
        q === '' ||
        item.name.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q) ||
        item.id.includes(q) ||
        (item.icon ?? '').includes(q) ||
        (item.sub ?? '').includes(q) ||
        (item.keywords ?? '').toLowerCase().includes(q)
      )
    })
  }, [inCategory, query, sub])

  // 换分类 / 子类 / 搜索词时回到第一页，并滚回顶部
  useEffect(() => {
    setLimit(PAGE)
    scrollRef.current?.scrollTo({ top: 0 })
  }, [filter, sub, query])
  useEffect(() => {
    setSub('')
  }, [filter])

  // 滚到底自动加载下一页
  const hasMore = items.length > limit
  useEffect(() => {
    const el = moreRef.current
    const root = scrollRef.current
    if (!el || !root || !hasMore) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setLimit((value) => value + PAGE)
      },
      { root, rootMargin: '300px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore, limit])

  const shown = hasMore ? items.slice(0, limit) : items

  const insert = (id: string, startFrame?: number): void => {
    const state = useEditor.getState()
    const timeline = getTimeline(state.project)
    const track = timeline.tracks.find((item) => item.kind !== 'audio' && item.kind !== 'subtitle')
    if (!track) {
      setStatus('没有可放置贴纸的视频轨')
      return
    }
    addStickerToTrack(id, track.id, startFrame ?? playheadOf(state), timeline.id)
  }

  // 内置贴纸已删除（贴纸动画正在重新开发）：面板照常工作，只是这些分类都是空的
  const builtinEmpty = STICKER_ASSETS.length === 0

  const note =
    filter === FAVORITES_CATEGORY
      ? '收藏的贴纸（最近收藏的在前）。鼠标移到卡片上点左上角的 ☆ 收藏，再点一次取消。'
      : filter === 'custom'
        ? '这里放你自己做的贴纸。在菜单栏「动效设计」里和 AI 一起设计，存成贴纸就会出现在这一格。'
        : builtinEmpty
          ? '内置贴纸已清空，正在重新开发。现在能用的只有「自定义」里你在菜单栏「动效设计」中做的贴纸。'
          : '拖到视频轨叠在画面上，或双击放到播放头处。悬停可预览。'

  const empty =
    filter === FAVORITES_CATEGORY && query.trim() === ''
      ? '还没有收藏的贴纸。把鼠标移到任意贴纸卡片上，点左上角的 ☆ 就收进来了。'
      : filter === 'custom' && query.trim() === ''
        ? '还没有自制贴纸。打开菜单栏「动效设计」，描述你想要的图形，设计好后存为贴纸。'
        : builtinEmpty && query.trim() === ''
          ? filter === 'all'
            ? '现在还没有可用的贴纸。'
            : '这一类还没有贴纸。'
          : '没有匹配的贴纸。'

  return (
    <div
      className="asset-library"
      style={
        {
          '--motion-grid-gap': `${MOTION_GAP}px`,
          '--motion-cols': String(metrics.cols),
          '--motion-card-w': `${metrics.cardW}px`,
          '--motion-thumb-w': `${metrics.thumbW}px`,
          '--motion-thumb-h': `${metrics.thumbH}px`
        } as CSSProperties
      }
    >
      <div className="asset-header">
        <div className="asset-bar">
          <input
            className="asset-search"
            placeholder="搜索贴纸动画"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>
      <div className="asset-body">
        <CategoryRail
          label="贴纸分类"
          items={railItems}
          active={filter}
          favoriteCount={favorites.length}
          onSelect={(id) => setFilter(id as StickerFilter)}
        />
        <div className="asset-main">
          {subs.size > 0 ? (
            <div className="asset-subbar">
              <div className="asset-tabs asset-tabs--sub asset-tabs--capped">
                <button
                  type="button"
                  className={`asset-tab asset-tab--sub${sub === '' ? ' asset-tab--active' : ''}`}
                  onClick={() => setSub('')}
                >
                  全部 {inCategory.length}
                </button>
                {[...subs].map(([name, count]) => (
                  <button
                    type="button"
                    key={name}
                    className={`asset-tab asset-tab--sub${sub === name ? ' asset-tab--active' : ''}`}
                    onClick={() => setSub(name)}
                  >
                    {name} {count}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="asset-scroll" ref={scrollRef}>
            <p className="asset-note">{note}</p>
            {items.length === 0 ? (
              <p className="asset-note">{empty}</p>
            ) : (
              <div className="motion-grid">
                {shown.map((item) => (
                  <div
                    key={item.id}
                    className="motion-item"
                    draggable
                    title={item.note ? `${item.name}\n${item.note}` : item.name}
                    onDoubleClick={() => insert(item.id)}
                    onContextMenu={(event) => {
                      if (item.category !== 'custom') return
                      event.preventDefault()
                      setMenu({ x: event.clientX, y: event.clientY, id: item.id, name: item.name })
                    }}
                    onDragStart={(event) => {
                      writeStickerDrag(event.dataTransfer, item.id)
                      // 底色同 .clip.sticker，预览高度=片段高度，左边缘对齐光标
                      const thumb = event.currentTarget.querySelector('canvas')
                      setTimelineDragGhost(event.dataTransfer, {
                        thumb: thumb instanceof HTMLCanvasElement ? thumb : null,
                        label: '贴纸',
                        color: '#e11d48'
                      })
                    }}
                  >
                    <StickerThumb
                      id={item.id}
                      thumbW={metrics.thumbW}
                      thumbH={metrics.thumbH}
                      rev={item.category === 'custom' ? customRev : 0}
                    />
                    <span className="motion-item-name">{item.name}</span>
                    <FavStar scope="sticker" id={item.id} name={item.name} />
                    {item.category === 'custom' ? (
                      <em className={`custom-scope custom-scope--${customDocInfo(item.id)?.scope ?? 'temp'}`}>
                        {customDocScopeLabel(customDocInfo(item.id)?.scope)}
                      </em>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
            {hasMore && (
              <div ref={moreRef} className="asset-note" style={{ textAlign: 'center' }}>
                <button type="button" className="asset-tab" onClick={() => setLimit((value) => value + PAGE)}>
                  再显示 {Math.min(PAGE, items.length - limit)} 张（共 {items.length} 张）
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <ContextMenu
        anchor={menu ? { x: menu.x, y: menu.y, key: menu.id } : null}
        items={menu ? customDocMenuItems(menu.id, menu.name, setStatus) : []}
        onClose={() => setMenu(null)}
      />
    </div>
  )
}
