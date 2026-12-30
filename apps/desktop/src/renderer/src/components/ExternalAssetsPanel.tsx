import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import type { Asset, AssetKind } from '@kb/project-schema'
import {
  EXTERNAL_ASSET_LIMIT,
  EXTERNAL_ASSET_RENAMED,
  EXTERNAL_ASSET_TABS,
  EXTERNAL_AUDIO_ROLE,
  isExternalAssetTab,
  type ExternalAssetFile,
  type ExternalAssetGroup,
  type ExternalAssetListing,
  type ExternalAssetTab
} from '../../../shared/externalAssets'
import { captureImportTarget } from '../lib/ingestMedia'
import { appendAssetToTimeline } from '../lib/appendAsset'
import { drawAssetThumb, loadAssetThumb, setTimelineDragGhost, trimAssetThumbs } from '../lib/assetThumb'
import { writeExternalDrag } from '../lib/dnd'
import { ensureExternalAssets } from '../lib/externalAssets'
import type { MenuAnchor } from '../lib/floatingMenu'
import { MOTION_GAP, keepMotionGridMetrics, motionGridMetrics, observeMotionGrid, type MotionGridMetrics } from '../lib/motionGrid'
import { thumbContext, useStopHoverOnDrag } from '../lib/thumbPaint'
import { refreshExternalChannel } from '../lib/sfxChannel'
import { persistRead, persistWrite } from '../lib/storeLog'
import { desktopCall, uiAction, uiFail } from '../lib/uiLog'
import { useEditor } from '../store'
import { pickFavorites, useFavorites } from '../store/favoriteStore'
import { CategoryRail, FAVORITES_CATEGORY, FavStar, type RailItem } from './CategoryRail'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'
import { SfxMetaDialog } from './SfxMetaDialog'
import { SfxCaptionDialog, useCaptionReady, type CaptionFile } from './SfxCaptionDialog'
import { CAPTION_MENU_HINT } from '../../../shared/audioUnderstand'
import { ClapScore, SfxClapToggle, clapNote, clapOrdered, useClapSearch } from './SfxClapToggle'

const FALLBACK = motionGridMetrics(739)
const VIEW_KEY = 'kb.externalAssets.view.v1'
/** 下拉框里「未分类」（直接放在「视频」等根目录里的文件）的值：带个控制字符，不会和真实文件夹名撞上 */
const UNSORTED = '\u0000unsorted'
/** 分类列表里「全部」的 id（二级分类的 id 都带 sub: 前缀，撞不上） */
const ALL = 'all'
const SUB_PREFIX = 'sub:'
/** 一次先铺多少张卡片，再多点「再显示」：文件夹里成千上万个文件时一次全铺会卡 */
const PAGE = 240
/** 外部资产的缩略图最多留多少张在内存里（再多从最早用过的释放） */
const THUMB_KEEP = 400
const THUMB_PREFIX = 'ext:'

/** 切换项里文件的默认种类（缩略图、拖动幽灵图用）；动画里的 .gif 按图片算，见 fileKind */
const KIND: Record<ExternalAssetTab, AssetKind> = {
  视频: 'video',
  图像: 'image',
  音效: 'audio',
  音乐: 'audio',
  表情包: 'image',
  GIF: 'image',
  动画: 'video'
}

const isGif = (name: string): boolean => /\.gif$/i.test(name)
/** 能单击试听的切换项 */
const isAudioTab = (tab: ExternalAssetTab): boolean => KIND[tab] === 'audio'

function fileKind(tab: ExternalAssetTab, name: string): AssetKind {
  return KIND[tab] !== 'audio' && isGif(name) ? 'image' : KIND[tab]
}

/** 鼠标停在卡片上原地播放：视频用 <video>，动图用 <img>；静图、音频不用 */
function hoverPreview(tab: ExternalAssetTab, name: string): 'video' | 'gif' | null {
  if (isGif(name)) return 'gif'
  return fileKind(tab, name) === 'video' ? 'video' : null
}

/** 每个切换项各记一份：下拉框选的一级分类、左侧选的是收藏 / 全部 / 哪个二级 */
type TabView = { group: string; filter: string }
type SavedView = { tab: ExternalAssetTab; views: Partial<Record<ExternalAssetTab, TabView>> }

/** 存的切换项名字：老名字（「音频」）换成现在的（「音效」） */
function tabOf(value: unknown): ExternalAssetTab | null {
  const name = typeof value === 'string' ? (EXTERNAL_ASSET_RENAMED[value] ?? value) : value
  return isExternalAssetTab(name) ? name : null
}

function readView(key: string): SavedView {
  const saved = persistRead<{ tab?: unknown; views?: unknown } | null>('externalAssets', key, null)
  const tab = tabOf(saved?.tab) ?? '视频'
  const views: SavedView['views'] = {}
  const raw = saved?.views && typeof saved.views === 'object' ? (saved.views as Record<string, unknown>) : {}
  for (const [name, value] of Object.entries(raw)) {
    const key = tabOf(name)
    const view = value as Partial<TabView> | undefined
    if (key && !views[key] && view && typeof view.group === 'string' && typeof view.filter === 'string') views[key] = { group: view.group, filter: view.filter }
  }
  return { tab, views }
}

function stem(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function groupCount(group: ExternalAssetGroup): number {
  return group.files.length + group.subs.reduce((sum, sub) => sum + sub.files.length, 0)
}

/** 缩略图只用得到素材的这几个字段（见 lib/assetThumb.ts）；id 带上修改时间，文件换了内容缩略图跟着换 */
function thumbAsset(file: ExternalAssetFile, kind: AssetKind): Asset {
  return { id: `${THUMB_PREFIX}${file.rel}@${file.mtimeMs}:${file.bytes}`, name: file.name, path: file.path, kind } as Asset
}

/**
 * 重新读到的清单里，没变的文件沿用上一次的对象；整份都没变就原样返回上一份。
 *
 * 每次切回程序（window focus）都会重读一遍文件夹：原来不管变没变都换一整份新对象，
 * 于是收藏、搜索、分页这些派生列表全部重算，一页两百多张卡片也全部重渲染、重取缩略图。
 * 多数时候文件夹根本没动，这一下就是白卡一次。
 */
function reconcileListing(prev: ExternalAssetListing | null, next: ExternalAssetListing): ExternalAssetListing {
  if (!prev || prev.tab !== next.tab) return next
  const old = new Map<string, ExternalAssetFile>()
  const collect = (list: ExternalAssetFile[]): void => {
    for (const file of list) old.set(file.rel, file)
  }
  collect(prev.loose)
  for (const group of prev.groups) {
    collect(group.files)
    for (const sub of group.subs) collect(sub.files)
  }
  let changed = prev.dir !== next.dir || prev.total !== next.total || prev.truncated !== next.truncated || prev.error !== next.error
  const keep = (list: ExternalAssetFile[], before: ExternalAssetFile[] | undefined): ExternalAssetFile[] => {
    const out = list.map((file) => {
      const hit = old.get(file.rel)
      return hit &&
        hit.mtimeMs === file.mtimeMs &&
        hit.bytes === file.bytes &&
        hit.path === file.path &&
        hit.name === file.name &&
        hit.title === file.title &&
        hit.description === file.description
        ? hit
        : file
    })
    if (before && before.length === out.length && out.every((file, index) => file === before[index])) return before
    changed = true
    return out
  }
  const loose = keep(next.loose, prev.loose)
  if (prev.groups.length !== next.groups.length) changed = true
  const groups = next.groups.map((group, index) => {
    const before = prev.groups[index]
    const same = before?.name === group.name
    const files = keep(group.files, same ? before.files : undefined)
    if (!same || before.subs.length !== group.subs.length) changed = true
    const subs = group.subs.map((sub, j) => {
      const prevSub = same ? before.subs[j] : undefined
      const subSame = prevSub?.name === sub.name
      const subFiles = keep(sub.files, subSame ? prevSub.files : undefined)
      if (!subSame) changed = true
      return subSame && prevSub && subFiles === prevSub.files ? prevSub : { ...sub, files: subFiles }
    })
    const subsSame = same && subs.every((sub, j) => sub === before.subs[j])
    return same && files === before.files && subsSame ? before : { ...group, files, subs }
  })
  return changed ? { ...next, loose, groups } : prev
}

/** 音频试听：同一时间只放一个，再点一下停 */
function useAudition(onError: (message: string) => void) {
  const ref = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const stop = useCallback((): void => {
    const el = ref.current
    ref.current = null
    if (el) {
      el.pause()
      el.removeAttribute('src')
      el.load()
    }
    setPlaying(null)
  }, [])
  const toggle = useCallback(
    (file: ExternalAssetFile): void => {
      if (ref.current && playing === file.rel) {
        stop()
        return
      }
      stop()
      const el = new Audio(window.desktop.toMediaUrl(file.path))
      el.volume = 0.85
      el.onended = () => {
        if (ref.current !== el) return
        ref.current = null
        setPlaying(null)
      }
      ref.current = el
      setPlaying(file.rel)
      void el.play().catch((error: unknown) => {
        if (ref.current !== el) return
        ref.current = null
        setPlaying(null)
        onError(uiFail('externalAssets', `「${file.name}」试听失败`, error, { path: file.path }))
      })
    },
    [onError, playing, stop]
  )
  useEffect(() => stop, [stop])
  return { playing, toggle, stop }
}

type CardProps = {
  file: ExternalAssetFile
  tab: ExternalAssetTab
  thumbW: number
  thumbH: number
  selected: boolean
  playing: boolean
  busy: boolean
  onClick: (file: ExternalAssetFile) => void
  onOpen: (file: ExternalAssetFile) => void
  onDragStart: (event: DragEvent<HTMLDivElement>, file: ExternalAssetFile) => void
  onMenu: (anchor: MenuAnchor, file: ExternalAssetFile) => void
  /** 「音效」页按声音搜索时和查询的相似度（听音模型 CLAP） */
  cos?: number
  /** 双击 / 拖动做什么（卡片提示里写）：不传 = 剪辑页的「双击接到时间线末尾 · 可拖到时间线」 */
  openHint?: string
  /** 放不进当前页面的原因（3D合成页）：有原因时卡片变暗，提示里写原因 */
  unusable?: string | null
}

/**
 * 一张卡片：滚进视野才生成缩略图（几千张同时生成会把解码排满）。
 * 视频 / 动画 / 动图鼠标停在卡片上时原地播放预览，音效 / 音乐单击试听。
 */
/**
 * 缩略图缓存瘦身攒一批再做：原来每出一张缩略图就把整个缓存的键过一遍（一页 240 张 = 240 遍）。
 */
let trimTimer = 0
function scheduleTrimThumbs(): void {
  if (trimTimer) return
  trimTimer = window.setTimeout(() => {
    trimTimer = 0
    trimAssetThumbs(THUMB_PREFIX, THUMB_KEEP)
  }, 600)
}

/**
 * `memo`：选中、试听、右键菜单这些面板级状态一变，原来整页 240 张卡片全部重渲染。
 * 现在只有 selected / playing / busy 真变了的那一两张重画；回调由面板经 ref 稳定下来。
 * `thumbW` / `thumbH` 拆开传而不是整个 metrics 对象，免得对象换了引用就整页重画。
 */
const ExternalCard = memo(function ExternalCard({ file, tab, thumbW, thumbH, selected, playing, busy, onClick, onOpen, onDragStart, onMenu, cos, openHint, unusable }: CardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [hover, setHover] = useState(false)
  const [live, setLive] = useState(false)
  const kind = fileKind(tab, file.name)
  const hoverKind = hoverPreview(tab, file.name)
  const audio = isAudioTab(tab)
  // 拖动时 mouseleave 不来：不停掉的话，悬停预览（原片 <video> 解码）会一直跑到松手
  useStopHoverOnDrag(hover, setHover)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new IntersectionObserver(
      (items) => {
        if (items.some((item) => item.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      // 和其它素材面板一样提前 200px：滚动时不至于先看到一排空格子
      { rootMargin: '200px' }
    )
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visible) return
    let cancelled = false
    const asset = thumbAsset(file, kind)
    void loadAssetThumb(asset).then((bitmap) => {
      // CPU 画布：一页两百多块 GPU 画布各占一个合成层（见 thumbContext）
      const ctx = thumbContext(canvasRef.current)
      if (!cancelled && ctx) drawAssetThumb(ctx, asset, bitmap)
      scheduleTrimThumbs()
    })
    return () => {
      cancelled = true
    }
  }, [file.rel, file.mtimeMs, file.bytes, file.path, file.name, kind, visible, thumbW, thumbH])

  const preview = hover && hoverKind ? window.desktop.toMediaUrl(file.path) : ''
  const open = openHint ?? '双击接到时间线末尾 · 可拖到时间线'
  const hint = unusable ? unusable : audio ? `单击试听 · ${open} · 右键更多` : `${open} · 右键更多`
  return (
    <div
      className={[
        'motion-item',
        'ext-item',
        selected ? 'motion-item--selected' : '',
        playing ? 'ext-item--playing' : '',
        busy ? 'ext-item--busy' : '',
        unusable ? 'media-lib__card--unusable' : ''
      ]
        .filter(Boolean)
        .join(' ')}
      draggable
      title={`${file.title ? `${file.title}\n` : ''}${file.description ? `${file.description}\n` : ''}${file.name}\n${file.rel}\n${formatBytes(file.bytes)}\n${hint}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => {
        setHover(false)
        setLive(false)
      }}
      onClick={() => onClick(file)}
      onDoubleClick={() => onOpen(file)}
      onDragStart={(event) => onDragStart(event, file)}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu({ x: event.clientX, y: event.clientY, key: file.rel }, file)
      }}
    >
      <div className="motion-thumb">
        <canvas ref={canvasRef} className="motion-canvas" width={thumbW * 2} height={thumbH * 2} />
        {preview && hoverKind === 'video' ? (
          <video
            className="ext-hover"
            src={preview}
            muted
            loop
            autoPlay
            playsInline
            preload="metadata"
            style={{ opacity: live ? 1 : 0 }}
            onPlaying={() => setLive(true)}
          />
        ) : null}
        {preview && hoverKind === 'gif' ? <img className="ext-hover" src={preview} alt="" draggable={false} style={{ opacity: live ? 1 : 0 }} onLoad={() => setLive(true)} /> : null}
        {audio ? (
          <span className="ext-item__play" aria-hidden="true">
            {playing ? '■' : '▶'}
          </span>
        ) : null}
      </div>
      <span className="motion-item-name">{file.title || stem(file.name)}</span>
      <FavStar scope="external" id={file.rel} name={file.name} />
      <ClapScore cos={cos} />
    </div>
  )
})

/**
 * 外部资产窗口：程序目录里「外部资产」文件夹的素材浏览器（规则见 shared/externalAssets.ts）。
 *
 * 第一行切换 视频 / 图像 / 音效 / 音乐 / 表情包 / GIF / 动画；下面左边一列：最上面是下拉框（一级文件夹，散放在根目录里的归「未分类」），
 * 下拉框下面是「★ 收藏」（这个切换项里跨所有一级、二级的收藏）、「全部」（这个一级文件夹里的所有文件）和二级文件夹；
 * 右边是文件卡片。双击接到时间线末尾、拖到时间线任意位置，都是先作为项目素材导入（原地引用，不复制）。
 * 音效 / 音乐双击时按切换项进音效轨 / 配乐轨（EXTERNAL_AUDIO_ROLE），不按时长猜。
 *
 * 3D合成页素材库的「外部资产」页签也是这个组件（同一份文件、同一份收藏），只换下面几个参数；不传参数就是剪辑页原来的样子。
 */
export type ExternalAssetsPanelProps = {
  /** 双击 / 右键第一项：文件先导入成项目素材，再交给它（3D 页 = 放进 3D 场景正中）。不传 = 接到时间线末尾 */
  onActivate?: (asset: Asset, tab: ExternalAssetTab) => void
  /** 右键菜单第一项的名字（和 onActivate 配套） */
  activateLabel?: string
  /** 卡片提示里「双击 / 拖动做什么」那一句 */
  activateHint?: string
  /** 这种文件放不进当前页面的原因：有原因时卡片变暗，提示里写原因，双击不放 */
  unusableReason?: (kind: AssetKind) => string | null
  /** 切换项 / 分类记在哪个键下：3D 页和剪辑页各记各的 */
  viewKey?: string
}

export function ExternalAssetsPanel({
  onActivate,
  activateLabel = '接到时间线末尾',
  activateHint,
  unusableReason,
  viewKey = VIEW_KEY
}: ExternalAssetsPanelProps = {}) {
  const [initial] = useState(() => readView(viewKey))
  const [tab, setTab] = useState<ExternalAssetTab>(initial.tab)
  const [views, setViews] = useState(initial.views)
  const [listing, setListing] = useState<ExternalAssetListing | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const [menu, setMenu] = useState<{ anchor: MenuAnchor; file: ExternalAssetFile } | null>(null)
  /** 右键「编辑名称和描述」正在改的音效 */
  const [editing, setEditing] = useState<ExternalAssetFile | null>(null)
  /** 右键「用 AI 写描述」：正在写的那几个音效 */
  const [captioning, setCaptioning] = useState<CaptionFile[] | null>(null)
  const [captionOk, refreshCaption] = useCaptionReady()
  /** 搜索框：搜的是这个切换项（视频 / 图像 / 表情包…）里所有文件夹的文件名和文件夹名，不限于左边选中的分类 */
  const [query, setQuery] = useState('')
  const [metrics, setMetrics] = useState<MotionGridMetrics>(FALLBACK)
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const requestSeq = useRef(0)
  const favIds = useFavorites((s) => s.lists.external)
  const toggleFavorite = useFavorites((s) => s.toggle)
  const setStatus = useEditor((s) => s.setStatus)
  const audition = useAudition(setStatus)

  useEffect(() => {
    persistWrite('externalAssets', viewKey, JSON.stringify({ tab, views }))
  }, [tab, views, viewKey])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    // 藏起来（宽 0）、没变都不更新，见 observeMotionGrid
    return observeMotionGrid(el, (next) => setMetrics(keepMotionGridMetrics(next)))
  }, [])

  const load = useCallback(async (which: ExternalAssetTab): Promise<void> => {
    const seq = ++requestSeq.current
    setLoading(true)
    try {
      const result = await desktopCall('externalAssets', 'externalAssetsList', () => window.desktop.externalAssetsList(which), {
        data: { tab: which },
        summarize: (value) => ({ 一级: value.groups.length, 文件: value.total, 截断: value.truncated })
      })
      // 「音效」页重读（改过标签、放了新文件）：AI 用的外部资产音效渠道清单跟着换，不用重启
      if (which === '音效') refreshExternalChannel(result)
      if (seq !== requestSeq.current) return
      // 没变的文件沿用旧对象、整份没变就不换（见 reconcileListing）
      setListing((prev) => reconcileListing(prev, result))
      setLoadError('')
    } catch (error) {
      if (seq !== requestSeq.current) return
      setLoadError(uiFail('externalAssets', `读取外部资产「${which}」失败`, error))
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(tab)
  }, [tab, load])

  /**
   * 切回程序时（多半是刚往文件夹里放了素材）自动重读；窗口藏在别的页签后面时不读。
   * 晚一点再读：切回来的那一下界面本来就在重画，同时扫一遍上万个文件的文件夹会叠在一起卡；
   * 几秒内来回切只读一次。
   */
  useEffect(() => {
    let timer = 0
    let last = 0
    const onFocus = (): void => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (!rootRef.current?.offsetParent) return
        if (performance.now() - last < 3000) return
        last = performance.now()
        void load(tab)
      }, 400)
    }
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [tab, load])

  const current = listing && listing.tab === tab ? listing : null

  const groupOptions = useMemo(() => {
    if (!current) return []
    const options = current.groups.map((item) => ({ value: item.name, label: item.name, count: groupCount(item) }))
    if (current.loose.length) options.push({ value: UNSORTED, label: '未分类', count: current.loose.length })
    return options
  }, [current])

  const saved = views[tab]
  const group = saved && groupOptions.some((option) => option.value === saved.group) ? saved.group : (groupOptions[0]?.value ?? '')
  const groupData = current && group !== UNSORTED ? (current.groups.find((item) => item.name === group) ?? null) : null

  const railItems = useMemo<RailItem[]>(() => {
    if (!current) return []
    if (group === UNSORTED) return [{ id: ALL, label: '全部', count: current.loose.length, title: `直接放在「${tab}」文件夹里、没进一级文件夹的文件` }]
    if (!groupData) return []
    return [
      { id: ALL, label: '全部', count: groupCount(groupData), title: `「${groupData.name}」里的所有文件（包括直接放在里面、没进二级文件夹的）` },
      ...groupData.subs.map((sub) => ({ id: `${SUB_PREFIX}${sub.name}`, label: sub.name, count: sub.files.length, title: sub.name }))
    ]
  }, [current, group, groupData, tab])

  const filter = saved && (saved.filter === FAVORITES_CATEGORY || railItems.some((item) => item.id === saved.filter)) ? saved.filter : ALL

  const tabFiles = useMemo(() => {
    if (!current) return []
    return [...current.loose, ...current.groups.flatMap((item) => [...item.files, ...item.subs.flatMap((sub) => sub.files)])]
  }, [current])

  const favorites = useMemo(() => {
    const prefix = `${tab}/`
    return pickFavorites(
      favIds.filter((id) => id.startsWith(prefix)),
      tabFiles,
      (file) => file.rel
    )
  }, [favIds, tab, tabFiles])

  /** 空格隔开的几个词都要出现（不分大小写），对的是相对路径：文件夹名也能搜到 */
  const terms = useMemo(() => query.trim().toLowerCase().split(/\s+/).filter(Boolean), [query])
  const searching = terms.length > 0

  // 「音效」页的「按声音」：搜索时按听音模型（CLAP）的相似度排这个切换项里所有文件（不再要求每个词都对上）
  const clapCandidates = useMemo(
    () => (tab === '音效' ? tabFiles.map((file) => ({ path: file.path, name: file.title || stem(file.name), description: file.description ?? '' })) : []),
    [tab, tabFiles]
  )
  const clap = useClapSearch(query, clapCandidates)
  const clapRows = useMemo(() => {
    if (tab !== '音效' || !searching) return null
    const textMatch = (file: ExternalAssetFile): boolean => {
      const hay = `${file.rel} ${file.title ?? ''} ${file.description ?? ''}`.toLowerCase()
      return terms.every((term) => hay.includes(term))
    }
    return clapOrdered(clap, tabFiles, (file) => file.path, textMatch)
    // clapOrdered 只读 clap.rank：按它重算，不按每次渲染都换的 clap 对象
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clap.rank, searching, tab, tabFiles, terms])
  const cosOf = useMemo(() => new Map((clapRows ?? []).map((row) => [row.item.rel, row.cos])), [clapRows])

  const files = useMemo<ExternalAssetFile[]>(() => {
    if (!current) return []
    if (clapRows) return clapRows.map((row) => row.item)
    if (searching) {
      return tabFiles.filter((file) => {
        // 音效还对文件自带的名称 / 描述标签
        const hay = `${file.rel} ${file.title ?? ''} ${file.description ?? ''}`.toLowerCase()
        return terms.every((term) => hay.includes(term))
      })
    }
    if (filter === FAVORITES_CATEGORY) return favorites
    if (group === UNSORTED) return current.loose
    if (!groupData) return []
    if (filter === ALL) return [...groupData.files, ...groupData.subs.flatMap((sub) => sub.files)]
    return groupData.subs.find((sub) => `${SUB_PREFIX}${sub.name}` === filter)?.files ?? []
  }, [clapRows, current, favorites, filter, group, groupData, searching, tabFiles, terms])

  // 换了分类 / 搜索词就从头铺
  useEffect(() => {
    setLimit(PAGE)
    scrollRef.current?.scrollTo({ top: 0 })
  }, [tab, group, filter, query])

  // 点左边的分类（或换一级文件夹）就是要看那个分类：搜索词清掉
  const setView = (next: Partial<TabView>): void => {
    setQuery('')
    setViews((prev) => ({ ...prev, [tab]: { group, filter, ...next } }))
  }

  const switchTab = (next: ExternalAssetTab): void => {
    if (next === tab) return
    audition.stop()
    setSelected(null)
    setMenu(null)
    setTab(next)
    uiAction('externalAssets', '切换', { tab: next })
  }

  const place = async (file: ExternalAssetFile): Promise<void> => {
    if (busy) return
    audition.stop()
    const unusable = unusableReason?.(fileKind(tab, file.name)) ?? null
    if (unusable) {
      setStatus(unusable)
      return
    }
    setBusy(file.rel)
    try {
      const timelineId = useEditor.getState().project.activeTimelineId
      const current = captureImportTarget(timelineId)
      const [asset] = await ensureExternalAssets([file.path], current)
      if (!current()) return
      if (asset && onActivate) onActivate(asset, tab)
      else if (asset && appendAssetToTimeline(asset.id, { timelineId, audioRole: EXTERNAL_AUDIO_ROLE[tab] })) setStatus(`已把「${asset.name}」接到时间线末尾`)
    } catch (error) {
      setStatus(uiFail('externalAssets', `「${file.name}」${onActivate ? activateLabel : '放到时间线'}失败`, error, { path: file.path }))
    } finally {
      setBusy(null)
    }
  }

  const importOnly = async (file: ExternalAssetFile): Promise<void> => {
    if (busy) return
    setBusy(file.rel)
    try {
      const [asset] = await ensureExternalAssets([file.path])
      if (asset) setStatus(`「${asset.name}」已在项目素材里（原地引用外部资产里的文件，不复制）`)
    } catch (error) {
      setStatus(uiFail('externalAssets', `「${file.name}」导入失败`, error, { path: file.path }))
    } finally {
      setBusy(null)
    }
  }

  const reveal = (file: ExternalAssetFile): void => {
    void desktopCall('externalAssets', 'externalAssetsReveal', () => window.desktop.externalAssetsReveal(file.path))
      .then((ok) => {
        if (!ok) setStatus('这个文件已经不在了：点「刷新」重新读取外部资产')
      })
      .catch((error: unknown) => setStatus(uiFail('externalAssets', '在资源管理器中显示失败', error)))
  }

  const openDir = (): void => {
    void desktopCall('externalAssets', 'externalAssetsOpenDir', () => window.desktop.externalAssetsOpenDir(tab))
      .then((problem) => {
        if (problem) setStatus(`打不开外部资产文件夹：${problem}`)
      })
      .catch((error: unknown) => setStatus(uiFail('externalAssets', '打开外部资产文件夹失败', error)))
  }

  const onCardClick = (file: ExternalAssetFile): void => {
    setSelected(file.rel)
    if (isAudioTab(tab)) audition.toggle(file)
  }

  const onDragStart = (event: DragEvent<HTMLDivElement>, file: ExternalAssetFile): void => {
    setSelected(file.rel)
    writeExternalDrag(event.dataTransfer, [file.path])
    const thumb = event.currentTarget.querySelector('canvas')
    setTimelineDragGhost(event.dataTransfer, { thumb: thumb instanceof HTMLCanvasElement ? thumb : null, kind: fileKind(tab, file.name) })
  }

  /**
   * 交给卡片的回调要稳定（卡片是 memo 的）：处理函数每次渲染都在变（读当前 tab / busy / 试听状态），经 ref 转一手。
   */
  const cardHandlers = useRef({ onCardClick, place, onDragStart })
  cardHandlers.current = { onCardClick, place, onDragStart }
  const cardClick = useCallback((file: ExternalAssetFile) => cardHandlers.current.onCardClick(file), [])
  const cardOpen = useCallback((file: ExternalAssetFile) => void cardHandlers.current.place(file), [])
  const cardDragStart = useCallback(
    (event: DragEvent<HTMLDivElement>, file: ExternalAssetFile) => cardHandlers.current.onDragStart(event, file),
    []
  )
  const cardMenu = useCallback(
    (anchor: MenuAnchor, file: ExternalAssetFile) => {
      refreshCaption()
      setMenu({ anchor, file })
    },
    [refreshCaption]
  )

  const startCaption = (list: ExternalAssetFile[]): void => {
    audition.stop()
    setCaptioning(list.map((item) => ({ path: item.path, fileName: item.name, title: item.title || stem(item.name), description: item.description ?? '' })))
  }

  const menuItems = (file: ExternalAssetFile): ContextMenuItem[] => {
    const favored = favIds.includes(file.rel)
    return [
      { kind: 'title', label: file.name },
      { label: activateLabel, onClick: () => void place(file), disabled: Boolean(busy) },
      { label: '导入到项目素材', onClick: () => void importOnly(file), disabled: Boolean(busy) },
      { kind: 'sep' },
      { label: favored ? '取消收藏' : '收藏', onClick: () => toggleFavorite('external', file.rel) },
      ...(tab === '音效'
        ? [
          {
            label: '编辑名称和描述',
            title: '写进音频文件自带的信息（不重新编码）',
            onClick: () => {
              audition.stop()
              setEditing(file)
            }
          },
          {
            label: '用 AI 写描述',
            title: captionOk ? '听一遍写描述，先给你看、可以改，确认后才写进文件' : CAPTION_MENU_HINT,
            disabled: !captionOk,
            onClick: () => startCaption([file])
          },
          ...(files.length > 1
            ? [
              {
                label: `用 AI 写描述（本页 ${files.length} 个）`,
                title: captionOk ? '给这个分类 / 搜索结果里显示着的音效都写描述，先给你看、可以改，确认后才写进文件' : CAPTION_MENU_HINT,
                disabled: !captionOk,
                onClick: () => startCaption(files)
              }
            ]
            : [])
        ]
        : []),
      { label: '在资源管理器中显示', onClick: () => reveal(file) }
    ]
  }

  const groupLabel = group === UNSORTED ? '未分类' : group
  const filterLabel =
    filter === FAVORITES_CATEGORY ? '★ 收藏' : filter === ALL ? '全部' : filter.startsWith(SUB_PREFIX) ? filter.slice(SUB_PREFIX.length) : filter
  const crumb = searching
    ? `${tab} › 搜索「${query.trim()}」（所有文件夹）`
    : filter === FAVORITES_CATEGORY
      ? `${tab} › ★ 收藏（所有分类）`
      : groupLabel
        ? `${tab} › ${groupLabel} › ${filterLabel}`
        : tab
  const shown = files.slice(0, limit)

  let note = ''
  if (loadError) note = `读不出外部资产：${loadError}`
  else if (!current) note = '正在读取外部资产…'
  else if (tab === '音效' && clap.active && (files.length || !clap.rank)) note = clapNote(clap)
  else if (searching && !files.length) {
    note = tabFiles.length
      ? `「${tab}」里没有文件名${tab === '音效' ? '、名称、描述' : ''}或文件夹名包含「${query.trim()}」的文件。几个词用空格隔开时要全部对上；也可以换到别的切换项再搜。`
      : `「${tab}」文件夹里还没有素材。`
  } else if (searching) note = ''
  else if (filter === FAVORITES_CATEGORY && !favorites.length) note = `「${tab}」里还没有收藏。鼠标移到卡片上，点左上角的 ☆ 收藏，再点一次取消。`
  else if (!tabFiles.length) {
    note = `「${tab}」文件夹里还没有素材。点「打开文件夹」，按「一级文件夹 \\ 二级文件夹 \\ 文件」放好，回到这里会自动刷新（也可以点「刷新」）。`
  } else if (!files.length) note = '这个分类里没有文件。'

  return (
    <div
      ref={rootRef}
      className="ext-panel"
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
      <div className="page-tabs" role="tablist" aria-label="外部资产类型">
        {EXTERNAL_ASSET_TABS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            className={`page-tab${tab === item ? ' page-tab--active' : ''}`}
            onClick={() => switchTab(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="asset-header ext-search">
        <div className="asset-bar">
          <input
            className="asset-search"
            type="search"
            placeholder={`搜索「${tab}」里所有文件夹的文件名${tab === '音效' ? ' / 名称 / 描述' : ''}（空格隔开多个词）`}
            aria-label={`搜索外部资产「${tab}」`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && query) {
                event.preventDefault()
                event.stopPropagation()
                setQuery('')
              }
            }}
          />
          {tab === '音效' ? <SfxClapToggle clap={clap} /> : null}
        </div>
      </div>
      <div className="asset-body">
        <div className="ext-side">
          <select
            className="ext-side__select"
            aria-label="一级分类"
            title="一级分类：外部资产里这个切换项下的文件夹；直接放在根目录里的文件在「未分类」"
            value={group}
            disabled={!groupOptions.length}
            onChange={(event) => setView({ group: event.target.value, filter: filter === FAVORITES_CATEGORY ? FAVORITES_CATEGORY : ALL })}
          >
            {groupOptions.length ? (
              groupOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}（{option.count}）
                </option>
              ))
            ) : (
              <option value="">（还没有分类）</option>
            )}
          </select>
          <CategoryRail label={`${tab}分类`} items={railItems} active={filter} favoriteCount={favorites.length} onSelect={(id) => setView({ filter: id })} />
        </div>
        <div className="ext-main">
          <div className="ext-bar">
            <span className="ext-bar__path" title={current?.dir ?? ''}>
              {crumb}
            </span>
            <span className="ext-bar__count">{current ? `${files.length} 个` : ''}</span>
            <button type="button" className="btn btn--mini" disabled={loading} onClick={() => void load(tab)} title="重新读取外部资产文件夹">
              {loading ? '读取中…' : '刷新'}
            </button>
            <button type="button" className="btn btn--mini" onClick={openDir} title={current?.dir ?? '在资源管理器里打开外部资产文件夹'}>
              打开文件夹
            </button>
          </div>
          <div className="asset-scroll" ref={scrollRef}>
            {note ? <p className="asset-note">{note}</p> : null}
            {current?.error ? <p className="asset-note ext-warn">{current.error}</p> : null}
            {current?.truncated ? (
              <p className="asset-note ext-warn">文件太多，只列出了前 {EXTERNAL_ASSET_LIMIT} 个：建议按一级 / 二级文件夹分开放。</p>
            ) : null}
            {shown.length ? (
              <div className="motion-grid">
                {shown.map((file) => (
                  <ExternalCard
                    key={file.rel}
                    file={file}
                    tab={tab}
                    thumbW={metrics.thumbW}
                    thumbH={metrics.thumbH}
                    selected={selected === file.rel}
                    playing={audition.playing === file.rel}
                    busy={busy === file.rel}
                    onClick={cardClick}
                    onOpen={cardOpen}
                    onDragStart={cardDragStart}
                    onMenu={cardMenu}
                    cos={cosOf.get(file.rel)}
                    openHint={activateHint}
                    unusable={unusableReason?.(fileKind(tab, file.name)) ?? null}
                  />
                ))}
              </div>
            ) : null}
            {files.length > shown.length ? (
              <button type="button" className="asset-tab ext-more" onClick={() => setLimit((value) => value + PAGE)}>
                再显示 {Math.min(PAGE, files.length - shown.length)} 个（还有 {files.length - shown.length} 个）
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <ContextMenu anchor={menu?.anchor ?? null} items={menu ? menuItems(menu.file) : []} onClose={() => setMenu(null)} />
      {editing ? (
        <SfxMetaDialog
          path={editing.path}
          fileName={editing.name}
          title={editing.title || stem(editing.name)}
          description={editing.description ?? ''}
          onClose={() => setEditing(null)}
          onSaved={(result) => {
            setEditing(null)
            setStatus(result.message)
            void load(tab)
          }}
        />
      ) : null}
      {captioning ? (
        <SfxCaptionDialog
          files={captioning}
          onClose={() => setCaptioning(null)}
          onSaved={(results) => {
            setStatus(`已把 AI 描述写进 ${results.length} 个文件`)
            void load(tab)
          }}
        />
      ) : null}
    </div>
  )
}
