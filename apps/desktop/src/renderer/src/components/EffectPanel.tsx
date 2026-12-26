import { clipDurationFrames, getTimeline } from '@kb/project-schema'
import {
  BASE_EFFECT_GROUPS,
  EFFECT_PANEL_GROUPS,
  FACE_MESH_IDS,
  KNOCKOUT_IDS,
  effectFontsReady,
  TRANSITION_CATEGORIES,
  allEffectAssets,
  allTransitionAssets,
  effectAssetById,
  effectPanelGroupOf,
  effectSupportsKeyframe,
  isPluginEffectId,
  pluginEffectOwner,
  pluginTransitionOwner,
  transitionAssetById,
  type EffectAssetDef,
  type EffectCategory,
  type EffectPanelGroupId,
  type TransitionCategory
} from '@kb/preview-engine'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { TRANS_DRAG_H, TRANS_DRAG_W, setTimelineDragGhost } from '../lib/assetThumb'
import { writeEffectDrag, writeTransitionDrag } from '../lib/dnd'
import { MOTION_GAP, keepMotionGridMetrics, motionGridMetrics, observeMotionGrid, type MotionGridMetrics } from '../lib/motionGrid'
import { cancelPoster, queuePoster, thumbContext } from '../lib/thumbPaint'
import {
  createTransitionPreviewCycle,
  ensureTransitionPreview,
  loadTransitionMaterials,
  paintTransitionPoster,
  warmTransitionPreviews
} from '../lib/transitionPreview'
import {
  ensureEffectPreview,
  loadEffectSources,
  loadFaceDemo,
  paintEffectPoster,
  startEffectPreviewLoop
} from '../lib/effectPreview'
import { playheadOf, useEditor } from '../store'
import { pickFavorites, useFavorites } from '../store/favoriteStore'
import { uiWarn } from '../lib/uiLog'
import { customDocInfo, customDocScopeLabel } from '../lib/customAssets'
import { customDocIdOf, customDocMenuItems } from '../lib/customDocMenu'
import { CategoryRail, FAVORITES_CATEGORY, FavStar } from './CategoryRail'
import { ContextMenu } from './ContextMenu'

const FALLBACK = motionGridMetrics(739)

/**
 * 效果封面的内存缓存（按 id + 画布尺寸）。
 *
 * 一张封面要跑好几遍整管线挑帧（paintEffectPoster），而切左栏分类、改搜索词时卡片会卸载重挂 ——
 * 原来每切一次分类，看得见的几十张封面全部从头再挑一遍。命中缓存就是一次 drawImage。
 * 自定义 / 插件效果会被改，不进缓存。上限按一屏多一点的量留（每张百来 KB），从最早用过的丢起。
 */
const POSTER_CACHE_MAX = 240
const posterCache = new Map<string, HTMLCanvasElement>()

function posterKey(id: string, w: number, h: number): string | null {
  const asset = effectAssetById(id)
  if (!asset || asset.category === 'custom' || isPluginEffectId(id)) return null
  return `${id}@${w}x${h}`
}

function readPoster(key: string): HTMLCanvasElement | null {
  const hit = posterCache.get(key)
  if (!hit) return null
  posterCache.delete(key)
  posterCache.set(key, hit)
  return hit
}

function writePoster(key: string, source: HTMLCanvasElement): void {
  const copy = document.createElement('canvas')
  copy.width = source.width
  copy.height = source.height
  const ctx = thumbContext(copy)
  if (!ctx) return
  ctx.drawImage(source, 0, 0)
  posterCache.set(key, copy)
  while (posterCache.size > POSTER_CACHE_MAX) {
    const oldest = posterCache.keys().next().value
    if (oldest === undefined) break
    posterCache.delete(oldest)
  }
}

/**
 * 效果缩略图：静态 = 真实素材的效果中间帧；鼠标悬停才播这个效果
 * （录好的小视频优先，没录好就用 canvas 现场按真实时间跑）。
 */
function EffectThumb({
  id,
  thumbW,
  thumbH,
  active,
  rev
}: {
  id: string
  thumbW: number
  thumbH: number
  active: boolean
  /** 自定义 / 插件效果注册表的版本号：同一个 id 被重新定义 / 插件升级后封面要重挑（内置效果恒为 0） */
  rev: number
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  /** 视频**真的在播**了才盖住 canvas。只看 previewUrl 会在视频还没解码好时露出空白。 */
  const [videoLive, setVideoLive] = useState(false)
  /** 进入可视区才画封面。299 个效果全量画封面是启动/最大化卡顿的主因。 */
  const [visible, setVisible] = useState(false)

  // 第一次 getContext 就定成 CPU 画布（之后再传参数不生效）：悬停循环、录制兜底都复用这个上下文
  useEffect(() => {
    thumbContext(canvasRef.current)
  }, [])

  /**
   * 可视区门控。
   * 「视频效果」页默认 299 张卡，之前每张都在挂载时画一整帧 + 编一张 JPEG，
   * 而且依赖 thumbW/thumbH —— 窗口一最大化面板变宽，299 张全部重画重编码。
   * 只画看得见的那二十来张，这两处卡顿就都没了。
   */
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    if (typeof IntersectionObserver !== 'function') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        // 只关心「进入过视野」：出了视野不必把已经画好的封面擦掉
        for (const entry of entries) if (entry.isIntersecting) setVisible(true)
      },
      // 提前 200px 开始画，滚动时不至于看到空白格子
      { rootMargin: '200px' }
    )
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  // 静态封面 = 动画的中间帧。悬停时不画（那时有实时动画或视频在放）。
  useEffect(() => {
    if (!visible || active) return
    const canvas = canvasRef.current
    // CPU 画布：几百块 GPU 画布各占一个合成层，挑帧时的 getImageData 在 GPU 画布上还是同步回读（见 thumbContext）
    const ctx = thumbContext(canvas)
    if (!canvas || !ctx) return
    const key = posterKey(id, canvas.width, canvas.height)
    const hit = key ? readPoster(key) : null
    if (hit) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(hit, 0, 0)
      return
    }
    let alive = true
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    void loadEffectSources().then(async (srcs) => {
      // 人脸类（含跟踪里的人脸贴纸 / 多人打码）：等示例图识别完五官再画（没有脸就画示意图）
      if (FACE_MESH_IDS.has(id)) await loadFaceDemo()
      // 文字遮罩（现代字体）：等随包字体注册完再画封面
      if (KNOCKOUT_IDS.has(id)) await effectFontsReady()
      if (!alive) return
      // 这里刻意不再 canvas.toDataURL() 生成 <video poster>：
      // canvas 现在一直挂着、视频只是盖在它上面，封面本来就在，不需要再编一张 JPEG。
      // 去掉之后首次进面板少了 299 次同步 JPEG 编码。
      // 排进空闲回调：一屏几十张一起到期时不再在同一个任务里连着挑帧（每张要跑好几遍整管线）
      queuePoster(canvas, () => {
        if (!alive) return
        paintEffectPoster(ctx, id, srcs)
        if (key) writePoster(key, canvas)
      })
    })
    return () => {
      alive = false
      cancelPoster(canvas)
    }
  }, [visible, active, id, rev, thumbH, thumbW])

  // 悬停：去拿录好的小视频（命中缓存就立刻返回，没有就现场录 2 秒）
  useEffect(() => {
    if (!active) {
      setPreviewUrl(null)
      setVideoLive(false)
      return
    }
    let alive = true
    void ensureEffectPreview(id).then((url) => {
      if (alive && url) setPreviewUrl(url)
    })
    return () => {
      alive = false
    }
  }, [active, id])

  /**
   * 悬停时的实时动画。
   *
   * 这里的依赖是 videoLive 而**不是** previewUrl —— 这正是「悬停只闪一下」的修法：
   * 原来 previewUrl 一到手就立刻停掉 rAF 并把 canvas 从 DOM 卸掉，而视频往往还没解码好，
   * 于是动画只跑了几帧就断了；视频 play() 被拒时更是永远停在静态封面上。
   * 现在实时动画一直跑到视频真的播起来（onPlaying）才交班，播不起来就一直跑下去。
   *
   * 依赖里也刻意不放 thumbW/thumbH：悬停期间面板宽度有任何变化都会重启循环，
   * 表现同样是「动画断一下」。
   */
  useEffect(() => {
    if (!active || videoLive) return
    const canvas = canvasRef.current
    if (!canvas) return
    return startEffectPreviewLoop(id, canvas)
  }, [active, id, videoLive])

  return (
    <div className="motion-thumb" ref={hostRef}>
      {/* canvas 常驻：既是静态封面，也是悬停时的实时动画，还是视频播不起来时的兜底 */}
      <canvas
        ref={canvasRef}
        className="motion-canvas"
        width={thumbW * 2}
        height={thumbH * 2}
        style={{ opacity: videoLive ? 0 : 1 }}
      />
      {previewUrl && active ? (
        <video
          ref={videoRef}
          className="motion-video"
          src={previewUrl}
          loop
          muted
          playsInline
          preload="auto"
          autoPlay
          style={{ opacity: videoLive ? 1 : 0 }}
          onPlaying={() => setVideoLive(true)}
          onError={() => {
            // 视频坏了就退回实时动画，别让卡片定在静态图上
            uiWarn('effect', '效果预览小视频播放失败，退回实时动画', { id })
            setVideoLive(false)
            setPreviewUrl(null)
          }}
        />
      ) : null}
    </div>
  )
}

/**
 * 转场缩略图：
 * - 不悬停 = 静态中间帧（前一段尾帧 + 后一段首帧，进度 0.5），不播；
 * - 悬停 = 真的播两段素材（前段从尾段往前放、后段从开头放，转场窗口内两边都在走），
 *   录好的 webm 优先，没录好就先用 canvas 实时播。
 */
function TransitionThumb({
  id,
  thumbW,
  thumbH,
  active
}: {
  id: string
  thumbW: number
  thumbH: number
  active: boolean
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  /** 和效果卡片一样进入可视区才画静帧：原来转场页一打开，所有转场卡片在同一刻全部画一遍 */
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    if (typeof IntersectionObserver !== 'function') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' }
    )
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    // 悬停结束时 canvas 是重新挂上的（播视频那会儿卸掉了），所以 previewUrl 也在依赖里
    if (active || !visible || previewUrl) return
    const canvas = canvasRef.current
    const ctx = thumbContext(canvas)
    if (!canvas || !ctx) return
    let alive = true
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    void loadTransitionMaterials().then((materials) => {
      if (!alive) return
      queuePoster(canvas, () => {
        if (alive) paintTransitionPoster(ctx, id, materials)
      })
    })
    return () => {
      alive = false
      cancelPoster(canvas)
    }
  }, [active, visible, previewUrl, id, thumbH, thumbW])

  useEffect(() => {
    if (!active) {
      setPreviewUrl(null)
      return
    }
    let alive = true
    void ensureTransitionPreview(id).then((url) => {
      if (alive && url) setPreviewUrl(url)
    })
    return () => {
      alive = false
    }
  }, [active, id])

  // 视频还没录好时，用 canvas 实时播（真实素材、真实时间，不是静帧）
  useEffect(() => {
    if (!active || previewUrl) return
    const canvas = canvasRef.current
    if (!canvas) return
    let cycle: Awaited<ReturnType<typeof createTransitionPreviewCycle>> = null
    let alive = true
    void (async () => {
      const next = await createTransitionPreviewCycle(id, canvas)
      if (!alive) {
        next?.end()
        return
      }
      cycle = next
      await next?.begin()
    })()
    return () => {
      alive = false
      cycle?.end()
    }
  }, [active, id, previewUrl, thumbH, thumbW])

  return (
    <div className="motion-thumb" ref={hostRef}>
      {previewUrl ? null : (
        <canvas ref={canvasRef} className="motion-canvas" width={thumbW * 2} height={thumbH * 2} />
      )}
      {previewUrl ? (
        <video className="motion-video" src={previewUrl} autoPlay loop muted playsInline />
      ) : null}
    </div>
  )
}

type CardActions = {
  onInsert: (id: string) => void
  onMenu: (menu: { x: number; y: number; id: string; name: string }) => void
}

/**
 * 一张效果卡片。悬停状态放在卡片自己身上，并且整张卡片 `memo`。
 *
 * 原来悬停的是哪张记在面板上（hoverEffectId）：鼠标每划过一张卡片，整个面板连同三百张卡片全部重渲染一遍，
 * 开始拖动那一下（pointerleave）又整面板来一遍，被拖的那张还顺手把封面重新挑了一遍帧。
 */
const EffectCard = memo(function EffectCard({
  item,
  thumbW,
  thumbH,
  rev,
  onInsert,
  onMenu
}: {
  item: EffectAssetDef
  thumbW: number
  thumbH: number
  /**
   * 自定义资产的版本号：只给自定义 / 插件效果传（角标的「资产 / 缓存」、插件版本、封面都会变），
   * 内置的恒为 0、不跟着重渲染
   */
  rev: number
} & CardActions) {
  const [hover, setHover] = useState(false)
  const plugin = isPluginEffectId(item.id)
  const custom = !plugin && item.category === 'custom' ? customDocInfo(customDocIdOf(item.id)) : undefined
  return (
    <div
      className="motion-item"
      draggable
      title={effectAssetById(item.id)?.name ?? item.name}
      onDoubleClick={() => onInsert(item.id)}
      onContextMenu={(event) => {
        if (item.category !== 'custom' || plugin) return
        event.preventDefault()
        onMenu({ x: event.clientX, y: event.clientY, id: item.id, name: item.name })
      }}
      onDragStart={(event) => {
        writeEffectDrag(event.dataTransfer, item.id)
        // 底色同 .clip.effect，预览高度=片段高度，左边缘对齐光标
        const thumb = event.currentTarget.querySelector('canvas')
        setTimelineDragGhost(event.dataTransfer, {
          thumb: thumb instanceof HTMLCanvasElement ? thumb : null,
          label: '效果',
          color: '#0d9488'
        })
      }}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <EffectThumb id={item.id} thumbW={thumbW} thumbH={thumbH} active={hover} rev={rev} />
      <span className="motion-item-name">{item.name}</span>
      <FavStar scope="effect" id={item.id} name={item.name} />
      {plugin ? (
        <em className="custom-scope custom-scope--plugin" title={pluginBadgeTitle(item.id)}>
          插件
        </em>
      ) : item.category === 'custom' ? (
        <em className={`custom-scope custom-scope--${custom?.scope ?? 'temp'}`}>{customDocScopeLabel(custom?.scope)}</em>
      ) : null}
    </div>
  )
})

/** 一张转场卡片：同 EffectCard，悬停状态在卡片自己身上 */
const TransitionCard = memo(function TransitionCard({
  item,
  thumbW,
  thumbH,
  onInsert
}: { item: { id: string; name: string }; thumbW: number; thumbH: number; onInsert: (id: string) => void }) {
  const [hover, setHover] = useState(false)
  return (
    <div
      className="motion-item"
      draggable
      title={transitionAssetById(item.id)?.name ?? item.name}
      onDoubleClick={() => onInsert(item.id)}
      onDragStart={(event) => {
        writeTransitionDrag(event.dataTransfer, item.id)
        /**
         * 转场单独一套尺寸：它不是片段，落下去是压在**最近的剪切点**上的一个小条
         * （见 addTransitionToTrack 的吸附），所以按 .tl-trans 的尺寸画、
         * 而且热点居中 —— 用左边缘对齐光标会暗示「从这儿开始」，那是错的。
         */
        setTimelineDragGhost(event.dataTransfer, {
          label: '转场',
          color: '#d97706',
          width: TRANS_DRAG_W,
          height: TRANS_DRAG_H,
          anchor: 'center'
        })
      }}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <TransitionThumb id={item.id} thumbW={thumbW} thumbH={thumbH} active={hover} />
      <span className="motion-item-name">{item.name}</span>
      <FavStar scope="transition" id={item.id} name={item.name} />
      {isPluginEffectId(item.id) ? (
        <em className="custom-scope custom-scope--plugin" title={pluginTransitionBadgeTitle(item.id)}>
          插件
        </em>
      ) : null}
    </div>
  )
})

/**
 * 左栏：全部 / 基础效果 / 按作用分的各栏（见 preview-engine 的 effectGroups.ts）/ 自定义。
 * 按作用分只是面板上放哪一栏，效果自己的 category（关键帧、AI 的 add_color 用它）不变。
 */
type EffectFilter = 'all' | 'base' | 'custom' | 'plugin' | EffectPanelGroupId | typeof FAVORITES_CATEGORY

/** 插件效果卡片角标的悬停说明：来自哪个插件、哪个版本（插件不签名，一律标「未经验证」） */
function pluginBadgeTitle(id: string): string {
  const owner = pluginEffectOwner(id)
  return owner ? `第三方插件「${owner.pluginName}」${owner.version}（${owner.pluginId}），开发者未经验证` : '第三方插件'
}

function pluginTransitionBadgeTitle(id: string): string {
  const owner = pluginTransitionOwner(id)
  return owner ? `第三方插件「${owner.pluginName}」${owner.version}（${owner.pluginId}）的转场，开发者未经验证` : '第三方插件'
}

/** 这个效果在不在某一栏。插件效果既在自己分类的那一栏，也在「插件」栏 */
function inEffectFilter(item: EffectAssetDef, filter: EffectFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'plugin') return isPluginEffectId(item.id)
  return effectPanelGroupOf(item, effectSupportsKeyframe(item)) === filter
}

/** 各栏顶上的说明里，几类要多交代几句怎么用（其它栏用分组自己的一句话说明） */
const GROUP_USAGE: Partial<Record<EffectPanelGroupId, string>> = {
  'fg-eb1':
    '直接拖到口播片段上（效果条盖住要强调的那句）。人像窗口都按人脸取景，脸认偏了在属性面板标一下人脸，再按需要添加音效。',
  'fg-eb2':
    '口播排版：拖到口播片段上，效果条盖住这一版要停留的时间。先给口播片段加「AI 抠像」效果最好（人物压在版面上、带描边、头部出圈），没抠像会退成人像窗口。「画面」位是素材位：把 B-roll 图片 / 视频放在上面一条轨道、和效果条时间重叠就会填进去。调整效果条的入点和长度即可切换版式。',
  'fg-track':
    '框选区域再点「开始跟踪」的：平面 / 人脸跟踪、屏幕替换、跟踪绑定（贴纸 / 动效放在效果上方的轨道、时间落在效果条里就跟着物体走）、跟踪标注、放大镜、防抖。放上去自动识别五官的：人脸贴纸、说话气泡、多人打码、跟脸推近、横屏转竖屏、头部锁定运镜。',
  'fg-face':
    '拖到人物视频或照片上面那条轨，放上去就在后台逐帧识别五官（一分钟素材十几秒，进度在属性面板），识别完就跟着脸走，预览和导出一样。',
  'fg-textmask':
    '字里另一段画面、每个字一段画面：素材放在效果条上方的轨道。两段在同一条轨上、要下一段从字里出来，用转场窗口里的「文字遮罩」转场。',
  'fg-points':
    '并列句那几款：每个词的图从轨道来（图片 / 视频放到口播上方的轨道、和效果条重叠），没有素材的词用 emoji；属性里改「并列词」。',
  'fg-showcase': '最下层铺满口播；单卡用 V2，轮播 / 三卡按 V2→V3→V4 放素材。属性里可换插入方向、弹入、淡入。',
  'fg-cascade': '素材按 V2→V3→V4… 放在口播上方，和效果条重叠；每张卡错开一点时间推进来。',
  'fg-host': '口播放最下层，素材放在上方轨道和效果条重叠；属性里可调分区比例、圆角、留白。',
  'fg-beat': '卡点类效果按片段上的卡点标记（或「音频节拍检测」打的拍点）走；在 AI 对话里说「做几何块遮罩卡点 / 蒙版快切」会连素材、配乐一起排好。'
}
type TransitionFilter = TransitionCategory | 'all' | typeof FAVORITES_CATEGORY

export function EffectPanel() {
  const addEffectToTrack = useEditor((s) => s.addEffectToTrack)
  const addTransitionToTrack = useEditor((s) => s.addTransitionToTrack)
  const setStatus = useEditor((s) => s.setStatus)
  const customRev = useEditor((s) => s.customAssetsRev)
  const customFocus = useEditor((s) => s.customFocus)
  const [menu, setMenu] = useState<{ x: number; y: number; id: string; name: string } | null>(null)
  const [page, setPage] = useState<'effects' | 'transitions'>('effects')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<EffectFilter>('all')
  const [baseGroup, setBaseGroup] = useState<EffectCategory | 'all'>('all')
  const [trFilter, setTrFilter] = useState<TransitionFilter>('all')
  const favEffectIds = useFavorites((s) => s.lists.effect)
  const favTransitionIds = useFavorites((s) => s.lists.transition)
  // AI 刚定义了一个自定义分屏：切到「效果 → 自定义」，用户一眼看到它
  useEffect(() => {
    if (!customFocus || customFocus.kind !== 'effect') return
    setPage('effects')
    setFilter('custom')
  }, [customFocus])
  const [metrics, setMetrics] = useState<MotionGridMetrics>(FALLBACK)
  const scrollRef = useRef<HTMLDivElement>(null)

  /**
   * 网格尺寸测量同样合并到一帧，并且值没变就不 setState。
   * metrics 的 thumbW/thumbH 会流到每张 EffectThumb 的 canvas width/height 上，
   * 一变就是几百块位图重新分配 + 重画 —— 最大化时这是最重的一块，绝不能每帧触发。
   * 页签藏起来时量到的宽度是 0，也不能拿它算（见 observeMotionGrid）：切走再切回就是两遍整面板重画。
   */
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    return observeMotionGrid(el, (next) => setMetrics(keepMotionGridMetrics(next)))
  }, [page])

  const allEffects = useMemo(() => {
    // customRev 只是刷新信号：对话里新定义的分屏注册在模块级表里，不敲版本号列表不会重算
    void customRev
    return allEffectAssets()
  }, [customRev])
  // 转场同理：插件转场随插件重载登记（重载完会敲 customRev），内置的那份不变
  const allTransitions = useMemo(() => {
    void customRev
    return allTransitionAssets()
  }, [customRev])

  /** 收藏里还在的那些（自定义效果被删了之后，收藏记录留着也不显示、不计数） */
  const favoriteEffects = useMemo(
    () => pickFavorites(favEffectIds, allEffects, (item) => item.id),
    [allEffects, favEffectIds]
  )
  const favoriteTransitions = useMemo(
    () => pickFavorites(favTransitionIds, allTransitions, (item) => item.id),
    [allTransitions, favTransitionIds]
  )

  /** 左侧分类栏：效果页按作用分栏，转场页按转场分类，各自带数量 */
  const effectRail = useMemo(() => {
    const counts = new Map<string, number>()
    const pluginCount = allEffects.reduce((sum, asset) => sum + (isPluginEffectId(asset.id) ? 1 : 0), 0)
    for (const asset of allEffects) {
      const group = effectPanelGroupOf(asset, effectSupportsKeyframe(asset))
      counts.set(group, (counts.get(group) ?? 0) + 1)
    }
    return [
      { id: 'all', label: '全部', count: allEffects.length },
      { id: 'base', label: '基础效果', count: counts.get('base') ?? 0, title: '能打关键帧的静态参数类：变换、裁剪、遮罩、调色、滤镜、样式、抠像' },
      ...EFFECT_PANEL_GROUPS.map((group) => ({ id: group.id, label: group.label, count: counts.get(group.id) ?? 0, title: group.desc })),
      { id: 'custom', label: '自定义', count: counts.get('custom') ?? 0 },
      ...(pluginCount
        ? [{ id: 'plugin', label: '插件', count: pluginCount, title: '第三方插件提供的效果和 LUT（设置 → 插件 里管理）' }]
        : [])
    ]
  }, [allEffects])
  const transitionRail = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of allTransitions) counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
    const pluginCount = counts.get('plugin') ?? 0
    return [
      ...TRANSITION_CATEGORIES.map((item) => ({
        id: item.id,
        label: item.label,
        count: item.id === 'all' ? allTransitions.length : (counts.get(item.id) ?? 0)
      })),
      // 插件转场（gl-transitions 着色器）：装了才多一栏
      ...(pluginCount ? [{ id: 'plugin' as const, label: '插件', count: pluginCount }] : [])
    ]
  }, [allTransitions])

  const effectItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    const base =
      filter === FAVORITES_CATEGORY
        ? favoriteEffects
        : allEffects.filter((item) => {
          if (!inEffectFilter(item, filter)) return false
          // 「基础效果」里再用二级分类细分（画面 / 遮罩 / 调色 / 滤镜 / 样式 / 抠像）
          return !(filter === 'base' && baseGroup !== 'all' && item.category !== baseGroup)
        })
    return base.filter((item) => q === '' || item.name.toLowerCase().includes(q) || item.id.includes(q))
  }, [allEffects, baseGroup, favoriteEffects, filter, query])

  const transitionItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    const base =
      trFilter === FAVORITES_CATEGORY
        ? favoriteTransitions
        : allTransitions.filter((item) => trFilter === 'all' || item.category === trFilter)
    return base.filter((item) => q === '' || item.name.toLowerCase().includes(q) || item.id.includes(q))
  }, [allTransitions, favoriteTransitions, query, trFilter])

  const pickTrack = (frame: number) => {
    const state = useEditor.getState()
    const timeline = getTimeline(state.project)
    const videoTracks = timeline.tracks.filter((item) => item.kind !== 'audio' && item.kind !== 'subtitle')
    const selected = timeline.clips.find((clip) => clip.id === state.selectedClipId)
    const selectedTrack = selected ? videoTracks.find((item) => item.id === selected.trackId) : undefined
    let track = selectedTrack
    if (!track) {
      for (let i = videoTracks.length - 1; i >= 0; i -= 1) {
        const lane = videoTracks[i]
        const hit = timeline.clips.some((clip) => {
          if (clip.trackId !== lane.id) return false
          const asset = state.project.assets.find((item) => item.id === clip.assetId)
          if (!asset || asset.kind === 'effect' || asset.kind === 'sticker' || asset.kind === 'transition') {
            return false
          }
          const duration = clipDurationFrames(clip)
          return duration > 0 && frame >= clip.startFrame && frame < clip.startFrame + duration
        })
        if (hit) {
          track = lane
          break
        }
      }
    }
    return { timeline, track: track ?? videoTracks.at(-1) ?? videoTracks[0], frame }
  }

  const insertEffect = (id: string, startFrame?: number): void => {
    const state = useEditor.getState()
    const { timeline, track, frame } = pickTrack(startFrame ?? playheadOf(state))
    if (!track) {
      setStatus('没有可放置视频效果的视频轨')
      return
    }
    addEffectToTrack(id, track.id, frame, timeline.id)
  }

  const insertTransition = (id: string, startFrame?: number): void => {
    const state = useEditor.getState()
    const { timeline, track, frame } = pickTrack(startFrame ?? playheadOf(state))
    if (!track) {
      setStatus('没有可放置转场的视频轨')
      return
    }
    addTransitionToTrack(id, track.id, frame, timeline.id)
  }

  /**
   * 交给卡片的回调要稳定（卡片是 memo 的）：插入时现读 store，函数本身每次渲染都在变，经 ref 转一手。
   */
  const insertEffectRef = useRef(insertEffect)
  insertEffectRef.current = insertEffect
  const insertTransitionRef = useRef(insertTransition)
  insertTransitionRef.current = insertTransition
  const onInsertEffect = useCallback((id: string) => insertEffectRef.current(id), [])
  const onInsertTransition = useCallback((id: string) => insertTransitionRef.current(id), [])

  const items = page === 'effects' ? effectItems : transitionItems
  const onFavorites = page === 'effects' ? filter === FAVORITES_CATEGORY : trFilter === FAVORITES_CATEGORY

  /**
   * 转场页打开后，把排在前面的几条慢慢录好，悬停时就是秒播。
   * 晚 1.5 秒再开始：录制在主线程上跑，刚切到转场页、卡片静帧还在画的时候一起来就是一下卡顿；
   * 切走 / 改搜索词就取消。
   */
  useEffect(() => {
    if (page !== 'transitions') return
    const ids = transitionItems.slice(0, 10).map((item) => item.id)
    let stop: (() => void) | null = null
    const timer = window.setTimeout(() => {
      stop = warmTransitionPreviews(ids)
    }, 1500)
    return () => {
      window.clearTimeout(timer)
      stop?.()
    }
  }, [page, transitionItems])

  const effectGroup = EFFECT_PANEL_GROUPS.find((group) => group.id === filter)
  const note = onFavorites
    ? `收藏的${page === 'effects' ? '视频效果' : '转场'}（最近收藏的在前）。鼠标移到卡片上点左上角的 ☆ 收藏，再点一次取消。`
    : page === 'effects'
      ? filter === 'base'
        ? '基础效果：静态参数类（变换 / 裁剪 / 遮罩 / 调色 / 滤镜 / 样式 / 抠像），参数可以打关键帧随时间变化。拖到视频轨，播放头落在青色效果条上才看得到。'
        : filter === 'custom'
          ? '自定义效果：在 AI 对话里描述想要的分屏（几格、怎么排、谁是人脸格、怎么入场），AI 会把它定义出来放在这里。和内置分屏一样拖到重叠画面上用。'
          : effectGroup
            ? `${effectGroup.label}：${effectGroup.desc}${GROUP_USAGE[effectGroup.id] ? `${GROUP_USAGE[effectGroup.id]}` : ''}拖到视频轨，播放头落在青色效果条上才看得到。`
            : '按作用分栏：卡点、入场、运镜、光效、分屏、画中画、人物＋素材、清单、对比、金句、问答、片尾……左栏挑一类再找。拖到视频轨，播放头必须落在青色效果条上才看得到。'
      : '拖到时间线上两段画面的交接处（落点会自动吸附到最近的交接点），转场就挂在那个剪切点上，不占轨道空间。拖它的两侧改时长，右键改对齐方式。过渡靠两侧片段没用到的源帧，各裁掉一点会更顺滑。导出请用「完整合成」。'

  const empty = onFavorites && query.trim() === ''
    ? `还没有收藏的${page === 'effects' ? '视频效果' : '转场'}。把鼠标移到任意卡片上，点左上角的 ☆ 就收进来了。`
    : page === 'effects'
      ? filter === 'custom' && query.trim() === ''
        ? '还没有自定义效果。在 AI 对话里说「帮我定义一个……的分屏」即可。'
        : '没有匹配的视频效果。'
      : '没有匹配的转场。'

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
      <div className="page-tabs">
        <button
          type="button"
          className={`page-tab${page === 'effects' ? ' page-tab--active' : ''}`}
          onClick={() => setPage('effects')}
        >
          视频效果
        </button>
        <button
          type="button"
          className={`page-tab${page === 'transitions' ? ' page-tab--active' : ''}`}
          onClick={() => setPage('transitions')}
        >
          转场
        </button>
      </div>
      <div className="asset-header">
        <div className="asset-bar">
          <input
            className="asset-search"
            placeholder={page === 'effects' ? '搜索视频效果' : '搜索转场'}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>
      <div className="asset-body">
        {page === 'effects' ? (
          <CategoryRail
            key="effects"
            label="视频效果分类"
            items={effectRail}
            active={filter}
            favoriteCount={favoriteEffects.length}
            onSelect={(id) => {
              setFilter(id as EffectFilter)
              setBaseGroup('all')
            }}
          />
        ) : (
          <CategoryRail
            key="transitions"
            label="转场分类"
            items={transitionRail}
            active={trFilter}
            favoriteCount={favoriteTransitions.length}
            onSelect={(id) => setTrFilter(id as TransitionFilter)}
          />
        )}
        <div className="asset-main">
          {page === 'effects' && filter === 'base' ? (
            <div className="asset-subbar">
              <div className="asset-tabs asset-tabs--sub">
                {BASE_EFFECT_GROUPS.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`asset-tab asset-tab--sub${baseGroup === item.id ? ' asset-tab--active' : ''}`}
                    onClick={() => setBaseGroup(item.id as EffectCategory | 'all')}
                  >
                    {item.label}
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
                {page === 'effects'
                  ? effectItems.map((item) => (
                    <EffectCard
                      key={item.id}
                      item={item}
                      thumbW={metrics.thumbW}
                      thumbH={metrics.thumbH}
                      rev={item.category === 'custom' || isPluginEffectId(item.id) ? customRev : 0}
                      onInsert={onInsertEffect}
                      onMenu={setMenu}
                    />
                  ))
                  : transitionItems.map((item) => (
                    <TransitionCard
                      key={item.id}
                      item={item}
                      thumbW={metrics.thumbW}
                      thumbH={metrics.thumbH}
                      onInsert={onInsertTransition}
                    />
                  ))}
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
