import { getTimeline } from '@kb/project-schema'
import {
  MOTION_ASSETS,
  MOTION_CATEGORIES,
  drawMotionAsset,
  motionAssetById,
  onMotionImagesChanged,
  type MotionCategory
} from '@kb/preview-engine'
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { fitRect } from '../lib/aspect'
import { enabledMotionAssets } from '../lib/motionAccess'
import { setTimelineDragGhost } from '../lib/assetThumb'
import { writeMotionDrag } from '../lib/dnd'
import { MOTION_GAP, keepMotionGridMetrics, motionGridMetrics, observeMotionGrid, type MotionGridMetrics } from '../lib/motionGrid'
import { cancelPoster, queuePoster, thumbContext, useStopHoverOnDrag } from '../lib/thumbPaint'
import { playheadOf, useEditor } from '../store'
import { pickFavorites, useFavorites } from '../store/favoriteStore'
import { customDocInfo, customDocScopeLabel } from '../lib/customAssets'
import { customDocMenuItems } from '../lib/customDocMenu'
import { CategoryRail, FAVORITES_CATEGORY, FavStar } from './CategoryRail'
import { ContextMenu } from './ContextMenu'

const FALLBACK = motionGridMetrics(739)

type MotionFilter = MotionCategory | 'all' | typeof FAVORITES_CATEGORY

function paintThumb(
  ctx: CanvasRenderingContext2D,
  id: string,
  aspect: number,
  progress: number
): void {
  const { width, height } = ctx.canvas
  ctx.fillStyle = '#14161a'
  ctx.fillRect(0, 0, width, height)
  const box = fitRect(width, height, aspect)
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  ctx.translate(box.x, box.y)
  if (motionAssetById(id)?.transparent) {
    const cell = Math.max(6, Math.round(Math.min(box.w, box.h) / 8))
    ctx.fillStyle = '#1c1f24'
    ctx.fillRect(0, 0, box.w, box.h)
    ctx.fillStyle = '#2a2e34'
    for (let y = 0; y < box.h; y += cell) {
      for (let x = 0; x < box.w; x += cell) {
        if ((((x / cell) | 0) + ((y / cell) | 0)) & 1) ctx.fillRect(x, y, cell, cell)
      }
    }
  }
  drawMotionAsset(ctx, id, progress, box.w, box.h, undefined, id.startsWith('e19-film-') ? { __filmPanel: true } : undefined)
  ctx.restore()
}

/** 静帧取动画的哪一刻：入场已经完成、出场还没开始（播放时原来也停在这一刻）。 */
const POSTER_PROGRESS = 0.72

/**
 * 缩略图：进入可视区才画一张静帧，鼠标悬停时才播放动画预览（和贴纸面板同一个做法）。
 *
 * 原来是每一张看得见的缩略图各自跑一个 requestAnimationFrame 循环、每一帧把整个动效完整重画一遍
 * （文字排版、图层、特效全套）。测速台的主线程采样：动效面板开着时，暂停 / 拖动播放头期间渲染主线程
 * 空闲 0%~2%，其中 48%~83% 花在这些缩略图上 —— 解码器的出帧回调排不上队，拖动预览、松手出帧
 * 都被拖慢好几倍（同一段素材松手要等 3~5 秒）。播放时循环是停的，所以表现是「播放流畅、一拖就卡」。
 *
 * `memo`：面板因为搜索框、收藏、右键菜单重渲染时，卡片不跟着重画。播放状态只在悬停的那一张里订阅
 * （原来从面板传 playing 进来，每次播放 / 暂停整面板几十张卡片全部重渲染）。
 */
const MotionThumb = memo(function MotionThumb({
  id,
  thumbW,
  thumbH,
  aspect,
  rev
}: {
  id: string
  thumbW: number
  thumbH: number
  aspect: number
  /** 自定义动效注册表的版本号：动效被改过之后静帧要重画 */
  rev: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [hover, setHover] = useState(false)
  const animated = motionAssetById(id)?.animated !== false
  const poster = animated ? POSTER_PROGRESS : 0
  useStopHoverOnDrag(hover, setHover)

  // 看不见的不画：进入可视区（含上下 200px 预留）之后画一次就不再观察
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
    const ctx = thumbContext(canvas)
    if (!canvas || !ctx || !visible) return
    const paint = (): void => paintThumb(ctx, id, aspect, poster)
    queuePoster(canvas, paint)
    // 花字里的图片是异步加载的，到了之后补画一次静帧（原来每帧都在重画，这件事被掩盖了）
    const stop = onMotionImagesChanged(() => queuePoster(canvas, paint))
    return () => {
      stop()
      cancelPoster(canvas)
    }
  }, [aspect, id, poster, rev, thumbH, thumbW, visible])

  return (
    <div className="motion-thumb" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <canvas ref={canvasRef} className="motion-canvas" width={thumbW * 2} height={thumbH * 2} />
      {hover && animated ? <MotionHoverLoop canvas={canvasRef} id={id} aspect={aspect} poster={poster} /> : null}
    </div>
  )
})

/** 悬停时的动画预览：只有悬停的那一张挂着它，也只有它订阅播放状态（播放中不放，把主线程留给预览解码） */
function MotionHoverLoop({
  canvas: canvasRef,
  id,
  aspect,
  poster
}: {
  canvas: RefObject<HTMLCanvasElement | null>
  id: string
  aspect: number
  poster: number
}) {
  const playing = useEditor((s) => s.playing)
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = thumbContext(canvas)
    if (!canvas || !ctx || playing) return
    let raf = 0
    const started = performance.now()
    const tick = (now: number): void => {
      paintThumb(ctx, id, aspect, ((now - started) / 1600) % 1)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      paintThumb(ctx, id, aspect, poster)
    }
  }, [aspect, canvasRef, id, playing, poster])
  return null
}

export function MotionPanel() {
  const addMotionToTrack = useEditor((s) => s.addMotionToTrack)
  const setStatus = useEditor((s) => s.setStatus)
  const outputAspect = useEditor((s) => s.project.width / s.project.height)
  // 自定义动效存在模块级注册表里，改它不会触发重渲染；订阅版本号才能让列表跟着刷新
  const customRev = useEditor((s) => s.customAssetsRev)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<MotionFilter>('all')
  const favIds = useFavorites((s) => s.lists.motion)
  const [metrics, setMetrics] = useState<MotionGridMetrics>(FALLBACK)
  const [menu, setMenu] = useState<{ x: number; y: number; id: string; name: string } | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const focus = useEditor((s) => s.customFocus)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    // 藏起来（宽 0）、没变都不更新，见 observeMotionGrid
    return observeMotionGrid(el, (next) => setMetrics(keepMotionGridMetrics(next)))
  }, [])

  // 动效设计 / AI 刚存了一份自定义动效：切到「自定义」页签，用户一眼看到它
  useEffect(() => {
    if (focus && focus.kind === 'motion') setFilter('custom')
  }, [focus])

  const all = useMemo(() => {
    // customRev 只是刷新信号，不参与计算
    void customRev
    return enabledMotionAssets()
  }, [customRev])

  /** 左侧分类栏：每类多少个 */
  const railItems = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of all) counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
    return (
      MOTION_CATEGORIES.map((item) => ({
        id: item.id,
        label: item.label,
        count: item.id === 'all' ? all.length : (counts.get(item.id) ?? 0)
      }))
        // 还没有任何动效的内置分类不占分类栏（「全部」和「自定义」始终保留）
        .filter((item) => item.id === 'all' || item.id === 'custom' || item.count > 0)
    )
  }, [all])

  /** 收藏里还在的那些（自制动效被删了之后，收藏记录留着也不显示、不计数） */
  const favorites = useMemo(() => pickFavorites(favIds, all, (item) => item.id), [all, favIds])

  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    const base =
      filter === FAVORITES_CATEGORY ? favorites : all.filter((item) => filter === 'all' || item.category === filter)
    return base.filter((item) => q === '' || item.name.toLowerCase().includes(q) || item.id.includes(q))
  }, [all, favorites, filter, query])

  // 内置动效已删除、正在重新开发：面板照常工作，只是内置分类都是空的
  const builtinEmpty = MOTION_ASSETS.length === 0

  const insert = (id: string, startFrame?: number): void => {
    const state = useEditor.getState()
    const timeline = getTimeline(state.project)
    // 字幕轨也不是音频轨，但动效放不上去（addMotionToTrack 会拒绝）：和贴纸 / 视频效果面板一样跳过它
    const track = timeline.tracks.find((item) => item.kind !== 'audio' && item.kind !== 'subtitle')
    if (!track) {
      setStatus('没有可放置动效的画面轨')
      return
    }
    addMotionToTrack(id, track.id, startFrame ?? playheadOf(state), timeline.id)
  }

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
            placeholder="搜索动效素材"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>
      <div className="asset-body">
        <CategoryRail
          label="动效分类"
          items={railItems}
          active={filter}
          favoriteCount={favorites.length}
          onSelect={(id) => setFilter(id as MotionFilter)}
        />
        <div className="asset-scroll" ref={scrollRef}>
          <p className="asset-note">
            {filter === FAVORITES_CATEGORY
              ? '收藏的动效（最近收藏的在前）。鼠标移到卡片上点左上角的 ☆ 收藏，再点一次取消。'
              : filter === 'custom'
                ? '这里放你自己做的动效。在菜单栏「动效设计」里和 AI 一起设计，存成动效就会出现在这一格。'
                : filter === 'anim'
                  ? '菜单栏「手绘动画」里画的逐帧动画（AI 起稿、你来改），保存后出现在这里。拖到画面轨上，或在手绘动画窗口里点「放到时间线」。'
                  : builtinEmpty
                    ? '内置动效已清空，正在重新开发。现在能用的只有「自定义」里你在菜单栏「动效设计」中做的动效。'
                    : '拖到画面轨叠在画面上，或双击放到播放头处。'}
          </p>
          {items.length === 0 ? (
            <p className="asset-note">
              {filter === FAVORITES_CATEGORY && query.trim() === ''
                ? '还没有收藏的动效。把鼠标移到任意动效卡片上，点左上角的 ☆ 就收进来了。'
                : filter === 'custom' && query.trim() === ''
                  ? '还没有自制动效。打开菜单栏「动效设计」，描述你想要的效果，设计好后存为动效。'
                  : builtinEmpty && query.trim() === ''
                    ? filter === 'all'
                      ? '现在还没有可用的动效。'
                      : '这一类还没有动效。'
                    : '没有匹配的动效素材。'}
            </p>
          ) : (
            <div className="motion-grid">
              {items.map((item) => (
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
                    writeMotionDrag(event.dataTransfer, item.id)
                    // 预览按「落到轨道上是什么样」画：片段高度 + 左边缘对齐光标。
                    // 底色和时间线上动效片段的 .clip.motion 一致，一眼对应得上
                    const thumb = event.currentTarget.querySelector('canvas')
                    setTimelineDragGhost(event.dataTransfer, {
                      thumb: thumb instanceof HTMLCanvasElement ? thumb : null,
                      label: '动效',
                      color: '#7c3aed'
                    })
                  }}
                >
                  <MotionThumb
                    id={item.id}
                    thumbW={metrics.thumbW}
                    thumbH={metrics.thumbH}
                    aspect={outputAspect}
                    // 只有自制动效会被改：内置的不跟着版本号重画（每次换工程都会敲一次版本号）
                    rev={item.category === 'custom' || item.category === 'anim' ? customRev : 0}
                  />
                  <span className="motion-item-name">{item.name}</span>
                  <FavStar scope="motion" id={item.id} name={item.name} />
                  {item.category === 'custom' ? (
                    <em className={`custom-scope custom-scope--${customDocInfo(item.id)?.scope ?? 'temp'}`}>
                      {customDocScopeLabel(customDocInfo(item.id)?.scope)}
                    </em>
                  ) : null}
                </div>
              ))}
            </div>
          )}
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
