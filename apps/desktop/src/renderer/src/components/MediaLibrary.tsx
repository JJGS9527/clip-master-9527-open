/**
 * 素材页（工程窗口的「素材」页签）：带真正文件夹的素材库。
 *
 * 文件夹是虚拟的（存在工程里，和磁盘目录无关），可以多层嵌套：
 * - 面包屑导航 + 文件夹卡片，双击进入、Backspace 回上一级；
 * - 新建 / 改名（就地输入，F2）/ 删除（可选连同里面的子文件夹和素材一起删，或只删文件夹、内容移到上一级）/ 移动；
 * - 素材和文件夹都能拖进文件夹或面包屑；Ctrl 点选 / Shift 连选 / 空白处拖框框选后一起拖、一起移动；
 * - 多选的素材一起拖到时间线：按卡片顺序首尾相接排在落点那条轨上，整批算一步撤销（见 Timeline 的 placeAssetBatch）；
 * - 「导入」「导入文件夹」「从资源管理器拖进来」都放进当前打开的文件夹，导入目录会还原它的子文件夹；
 * - 搜索跨所有文件夹，结果标出所在路径。
 *
 * 数据和树形工具在 project-schema（folders.ts），增删改在 store（addAssetFolder / moveAssetFolders …）。
 * 当前打开的文件夹放在 store 的 libraryFolderId（界面状态，不进工程、不进撤销）。
 *
 * 3D合成页「素材」页签用的也是这个组件（同一份素材和文件夹），差别都走 props：双击做什么、哪些素材放不进去、
 * 当前文件夹记在哪（见 Scene3dLibrary）。不给 props 就是剪辑页原来的样子。
 */
import {
  childFolders,
  folderChain,
  folderPathLabel,
  folderSubtreeIds,
  isFolderInside,
  type Asset,
  type AssetFolder
} from '@kb/project-schema'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent
} from 'react'
import { appendAssetToTimeline } from '../lib/appendAsset'
import { splitVideoAsset } from '../lib/audioSplit'
import { ASSET_FILTERS, ASSET_KIND_LABEL } from '../lib/assetKind'
import { drawAssetThumb, loadAssetThumb, setTimelineDragGhost } from '../lib/assetThumb'
import { categoryForAsset, classifyPaths, saveFileAsAsset } from '../lib/assetSave'
import { droppedFilePaths, isFileDrag, isLibraryDrag, readLibraryDrag, writeAssetDrag, writeLibraryDrag } from '../lib/dnd'
import { historyGroup } from '../lib/history'
import { captureImportTarget, ingestImported, type ImportFolderActions } from '../lib/ingestMedia'
import { isSubtitleFileAsset } from '../lib/subtitleFile'
import { MOTION_GAP, keepMotionGridMetrics, motionGridMetrics, observeMotionGrid, type MotionGridMetrics } from '../lib/motionGrid'
import { formatTimecode } from '../lib/time'
import { uiAction, uiFail, uiWarn } from '../lib/uiLog'
import { useEditor } from '../store'
import type { StoragePlace } from '../../../shared/storage'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'
import { GsMotionDialog } from './GsMotionDialog'
import { importMotionPaths, MotionTemplatesDialog, type ImportNote } from './MotionTemplatesDialog'

const FALLBACK = motionGridMetrics(739)
/** 素材页列这些类型（动效 / 效果 / 贴纸 / 转场是内置库的东西，不算素材） */
const LIBRARY_KINDS = new Set<Asset['kind']>(['video', 'audio', 'image', 'compound'])
/**
 * 算不算素材页里的素材。字幕只列导入的字幕文件（.srt / .ass…）：
 * 时间线上每条字幕各自也是一个 subtitle 素材（kb-caption:），那些是时间线内容，列出来会刷屏。
 */
const isLibraryAsset = (asset: Asset): boolean => LIBRARY_KINDS.has(asset.kind) || isSubtitleFileAsset(asset)
const FILTERS = ASSET_FILTERS
type Filter = (typeof FILTERS)[number][0]
/** 框选时离滚动区上下边缘多近开始自动滚（px） */
const MARQUEE_EDGE = 28

/** base 在前、extra 里新的接在后面，去重 */
function union(base: string[], extra: string[]): string[] {
  const seen = new Set(base)
  return [...base, ...extra.filter((id) => !seen.has(id))]
}

function AssetThumb({ asset, thumbW, thumbH }: { asset: Asset; thumbW: number; thumbH: number }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const aspect = asset.width && asset.height ? asset.width / asset.height : 16 / 9
  const fitW = aspect >= thumbW / thumbH ? thumbW : thumbH * aspect
  const fitH = fitW / aspect
  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!host || !canvas || !ctx) return
    let cancelled = false
    let visible = false
    drawAssetThumb(ctx, asset, null)
    const run = (): void => {
      void loadAssetThumb(asset).then((bitmap) => {
        if (cancelled || !visible || !canvasRef.current) return
        const next = canvasRef.current.getContext('2d')
        if (next) drawAssetThumb(next, asset, bitmap)
      })
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting
        if (visible) run()
      },
      { threshold: 0.05 }
    )
    observer.observe(host)
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [asset.id, asset.kind, asset.path, asset.proxyPath, thumbH, thumbW, fitW, fitH])
  return (
    <div className="motion-thumb" ref={hostRef}>
      <canvas
        ref={canvasRef}
        className="motion-canvas"
        style={{ width: fitW, height: fitH }}
        width={Math.max(2, Math.round(fitW * 2))}
        height={Math.max(2, Math.round(fitH * 2))}
      />
    </div>
  )
}

/** 文件夹图标（和卡片缩略图同尺寸） */
function FolderIcon({ count, open }: { count: number; open: boolean }) {
  return (
    <div className="motion-thumb media-folder__icon">
      <svg viewBox="0 0 64 48" aria-hidden="true">
        <path d="M4 10a4 4 0 0 1 4-4h15l5 6h28a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" className="media-folder__back" />
        <path
          d={open ? 'M2 20a4 4 0 0 1 4-4h54a3 3 0 0 1 3 3.6l-3.4 19A4 4 0 0 1 55.7 42H8.3a4 4 0 0 1-3.9-3.3z' : 'M4 18a4 4 0 0 1 4-4h48a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z'}
          className="media-folder__front"
        />
      </svg>
      <span className="media-folder__count">{count}</span>
    </div>
  )
}

type MenuState =
  | { kind: 'asset'; x: number; y: number; assetId: string; place: StoragePlace | null }
  | { kind: 'folder'; x: number; y: number; folderId: string }
  | { kind: 'blank'; x: number; y: number }
  | { kind: 'move'; x: number; y: number; assets: string[]; folders: string[] }

export type MediaLibraryProps = {
  /** 双击素材卡片做什么（不给 = 放到当前时间线末尾） */
  onActivate?: (asset: Asset) => void
  /** 卡片提示里写的「双击做什么」 */
  activateHint?: string
  /** 这个素材在这里用不了的原因（卡片变暗、提示里写出来）；null = 能用 */
  unusableReason?: (asset: Asset) => string | null
  /** 当前打开的文件夹记在哪（不给 = 剪辑页那份 store.libraryFolderId） */
  folder?: { id: string | null; set: (id: string | null) => void }
  /** 显示「.motion 模板」按钮（剪辑页的视频模板；默认显示） */
  showMotionTemplates?: boolean
}

export function MediaLibrary({ onActivate, activateHint = '双击放到时间线', unusableReason, folder, showMotionTemplates = true }: MediaLibraryProps = {}) {
  const project = useEditor((s) => s.project)
  const selectedAssetId = useEditor((s) => s.selectedAssetId)
  const busy = useEditor((s) => s.busy)
  const editFolderId = useEditor((s) => s.libraryFolderId)
  const setEditFolder = useEditor((s) => s.setLibraryFolder)
  const libraryFolderId = folder ? folder.id : editFolderId
  const setLibraryFolder = folder ? folder.set : setEditFolder
  const selectAsset = useEditor((s) => s.selectAsset)
  const setStatus = useEditor((s) => s.setStatus)
  const setBusy = useEditor((s) => s.setBusy)

  const folders = useMemo(() => project.folders ?? [], [project.folders])
  // 打开的文件夹被删了 / 撤销掉了：当它是根目录
  const current = libraryFolderId && folders.some((folder) => folder.id === libraryFolderId) ? libraryFolderId : null
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [selAssets, setSelAssets] = useState<string[]>([])
  const [selFolders, setSelFolders] = useState<string[]>([])
  /**
   * Shift 连选的起点：`a:<素材 id>` 或 `f:<文件夹 id>`。
   * 文件夹和素材在网格里是同一串（文件夹在前），Shift 连选可以跨过去，和资源管理器一样。
   */
  const anchorRef = useRef<string | null>(null)
  /**
   * 「全不选」之后，store 里那个主选中（selectedAssetId）不该继续亮着：记下它，直到主选中换了人。
   * 不记的话点空白、框了个空，那张卡片还亮着，看上去就是「取消不掉」。
   */
  const [dimmedPrimary, setDimmedPrimary] = useState<string | null>(null)
  /** 框选矩形（DOM 直接改样式，不走 state：拖动时每帧都在变，走 state 会每帧重渲染整个网格） */
  const marqueeRef = useRef<HTMLDivElement>(null)
  /** 框选松手后浏览器会在公共祖先上补一个 click —— 不拦的话它会把刚框好的选择清掉 */
  const suppressClickRef = useRef(false)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const [menu, setMenu] = useState<MenuState | null>(null)
  /** 「.motion 模板」窗口：null = 关着；带 notes = 拖进来刚导入完，打开时把结果显示出来 */
  const [gsDialog, setGsDialog] = useState<string[] | null>(null)
  const [motionDialog, setMotionDialog] = useState<{ notes?: ImportNote[] } | null>(null)
  const [metrics, setMetrics] = useState<MotionGridMetrics>(FALLBACK)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    // 藏起来（宽 0）、没变都不更新，见 observeMotionGrid
    return observeMotionGrid(el, (next) => setMetrics(keepMotionGridMetrics(next)))
  }, [])

  // 换文件夹 / 换工程：清掉选择和改名状态
  useEffect(() => {
    setSelAssets([])
    setSelFolders([])
    setRenamingId(null)
    anchorRef.current = null
  }, [current, project.assets.length === 0])

  // 主选中换了人（导入了新素材、别处选了素材）：它该亮就亮
  useEffect(() => {
    setDimmedPrimary(null)
  }, [selectedAssetId])

  const searching = query.trim().length > 0
  const needle = query.trim().toLowerCase()

  /** 每个文件夹（含子文件夹）里有多少个素材 */
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    const byId = new Map(folders.map((folder) => [folder.id, folder]))
    for (const asset of project.assets) {
      if (!isLibraryAsset(asset) || !asset.folderId) continue
      const seen = new Set<string>()
      let cursor = byId.get(asset.folderId)
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id)
        map.set(cursor.id, (map.get(cursor.id) ?? 0) + 1)
        cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined
      }
    }
    return map
  }, [folders, project.assets])

  const visibleFolders = useMemo<AssetFolder[]>(() => {
    if (searching) return folders.filter((folder) => folder.name.toLowerCase().includes(needle))
    return childFolders(folders, current)
  }, [current, folders, needle, searching])

  const visibleAssets = useMemo(() => {
    return project.assets.filter((asset) => {
      if (!isLibraryAsset(asset)) return false
      if (filter !== 'all' && asset.kind !== filter) return false
      if (searching) return asset.name.toLowerCase().includes(needle)
      return (asset.folderId ?? null) === current
    })
  }, [current, filter, needle, project.assets, searching])

  const chain = folderChain(folders, current)

  // ---------------------------------------------------------------- 导入
  const folderActions = (targetFolderId: string | null): ImportFolderActions => ({
    // 每次都从 store 现读：一次导入里会连着建好几个文件夹
    get folders() {
      return useEditor.getState().project.folders ?? []
    },
    addAssetFolder: useEditor.getState().addAssetFolder,
    assignAssetsToFolder: useEditor.getState().assignAssetsToFolder,
    ensureAssetFolderPath: useEditor.getState().ensureAssetFolderPath,
    targetFolderId
  })

  const runImport = async (label: string, load: () => Promise<Parameters<typeof ingestImported>[0]>, target: string | null): Promise<void> => {
    const epoch = useEditor.getState().projectEpoch
    const current = captureImportTarget(undefined, undefined, target)
    uiAction('project', `素材面板：${label}`, { 目标文件夹: target ? folderPathLabel(folders, target) : '根目录' })
    try {
      setBusy(true)
      await ingestImported(await load(), project.fps, useEditor.getState().addAssets, setStatus, folderActions(target), current)
    } catch (error) {
      if (current()) setStatus(uiFail('project', `${label}失败`, error))
    } finally {
      if (useEditor.getState().projectEpoch === epoch) setBusy(false)
    }
  }
  const importFiles = (target: string | null): Promise<void> => runImport('导入素材', () => window.desktop.importMedia(project.fps), target)
  const importFolder = (target: string | null): Promise<void> => runImport('导入文件夹', () => window.desktop.importMediaFolder(project.fps), target)
  const importDropped = (data: DataTransfer, target: string | null): void => {
    const all = droppedFilePaths(data)
    if (!all.length) {
      uiWarn('project', '拖放到素材面板但没有可用文件路径')
      return
    }
    // .motion 模板不是素材：交给模板导入，导完打开「.motion 模板」窗口显示结果；其余照常当素材导入
    const motions = all.filter((p) => /\.motion$/i.test(p))
    const styles = all.filter(p => /\.gsmotion$/i.test(p))
    if (styles.length) setGsDialog(styles)
    const paths = all.filter((p) => !/\.(?:gs)?motion$/i.test(p))
    if (motions.length) {
      setStatus(`正在导入 ${motions.length} 个 .motion 模板…`)
      void importMotionPaths(motions).then((notes) => {
        setStatus(notes.every((n) => n.ok) ? `已导入 ${notes.length} 个 .motion 模板` : '.motion 模板有没导入成功的，详情见「.motion 模板」窗口')
        setMotionDialog({ notes })
      })
    }
    if (!paths.length) return
    // 路径里可能有目录（拖文件夹），主进程会递归展开并按目录分组
    void runImport('拖放导入', () => window.desktop.importMediaPaths(paths, project.fps), target)
  }

  // ---------------------------------------------------------------- 文件夹操作
  const openFolder = (id: string | null): void => {
    setQuery('')
    setLibraryFolder(id)
  }
  const createFolder = (parent: string | null): void => {
    const id = useEditor.getState().addAssetFolder('新建文件夹', parent)
    if (parent !== current) setLibraryFolder(parent)
    setSelFolders([id])
    setSelAssets([])
    setDimmedPrimary(selectedAssetId)
    anchorRef.current = `f:${id}`
    setRenamingId(id)
  }
  const commitRename = (id: string, name: string): void => {
    setRenamingId(null)
    useEditor.getState().renameAssetFolder(id, name)
  }
  /**
   * 删除文件夹：问一句「连里面的素材一起删」还是「只删文件夹（素材移到上一级）」。
   * 两种都不碰磁盘文件；时间线上正在用的素材不会被移除（移到上一级）。整批一步撤销。
   */
  const deleteFolders = async (ids: string[]): Promise<void> => {
    const list = ids.map((id) => folders.find((folder) => folder.id === id)).filter((folder): folder is AssetFolder => Boolean(folder))
    if (!list.length) return
    const { project: now } = useEditor.getState()
    const subtree = new Set<string>()
    for (const folder of list) for (const id of folderSubtreeIds(folders, folder.id)) subtree.add(id)
    const subFolders = [...subtree].filter((id) => !list.some((folder) => folder.id === id)).length
    const inside = now.assets.filter((asset) => asset.folderId && subtree.has(asset.folderId))
    const used = new Set(now.timelines.flatMap((timeline) => timeline.clips.map((clip) => clip.assetId)))
    const inUse = inside.filter((asset) => used.has(asset.id) || asset.kind === 'compound').length
    const what = list.length === 1 ? `文件夹「${list[0].name}」` : `这 ${list.length} 个文件夹`
    const ids2 = list.map((folder) => folder.id)
    // 空文件夹没什么可选的：删就是了
    if (!inside.length && !subFolders) {
      const choice = await window.desktop.confirmDialog({
        title: '删除文件夹',
        message: `删除${what}？`,
        detail: '文件夹是空的。可以撤销。',
        buttons: ['删除文件夹', '取消'],
        defaultId: 1,
        cancelId: 1,
        type: 'question'
      })
      if (choice !== 0) return
      useEditor.getState().removeAssetFoldersWithContents(ids2)
      setSelFolders([])
      return
    }
    const contents = [subFolders ? `${subFolders} 个子文件夹` : '', inside.length ? `${inside.length} 个素材` : ''].filter(Boolean).join('、')
    const choice = await window.desktop.confirmDialog({
      title: '删除文件夹',
      message: `删除${what}？里面有 ${contents}。`,
      detail:
        '「连同里面的素材一起删除」：子文件夹全部删掉，素材从素材库移除（磁盘上的文件不动）' +
        (inUse ? `；其中 ${inUse} 个正在时间线上使用，会保留下来、移到上一级` : '') +
        '。\n「只删文件夹」：里面的素材和子文件夹移到上一级。\n两种都可以撤销。',
      buttons: ['连同里面的素材一起删除', '只删文件夹（素材移到上一级）', '取消'],
      defaultId: 2,
      cancelId: 2,
      type: 'question'
    })
    if (choice === 0) {
      useEditor.getState().removeAssetFoldersWithContents(ids2)
    } else if (choice === 1) {
      historyGroup(list.length === 1 ? `删除素材文件夹「${list[0].name}」` : `删除 ${list.length} 个素材文件夹`, () => {
        for (const folder of list) useEditor.getState().removeAssetFolder(folder.id)
      })
    } else return
    setSelFolders([])
  }
  const removeFromLibrary = async (ids: string[]): Promise<void> => {
    if (!ids.length) return
    const choice = await window.desktop.confirmDialog({
      title: '从素材库移除',
      message: ids.length === 1 ? '从素材库移除这个素材？' : `从素材库移除这 ${ids.length} 个素材？`,
      detail: '只是从这个工程的素材库里拿掉，磁盘上的文件不动；正在时间线上使用的不会被移除。可以撤销。',
      buttons: ['移除', '取消'],
      defaultId: 1,
      cancelId: 1,
      type: 'question'
    })
    if (choice !== 0) return
    useEditor.getState().removeAssets(ids)
    setSelAssets([])
  }
  /** 把一批素材 / 文件夹移到 target（null = 根目录） */
  const moveItems = (assets: string[], movingFolders: string[], target: string | null): void => {
    const validFolders = movingFolders.filter((id) => id !== target && !(target && isFolderInside(folders, target, id)))
    if (movingFolders.length && validFolders.length < movingFolders.length) setStatus('不能把文件夹移到它自己或它的子文件夹里')
    if (validFolders.length) useEditor.getState().moveAssetFolders(validFolders, target)
    const movingAssets = assets.filter((id) => (project.assets.find((asset) => asset.id === id)?.folderId ?? null) !== target)
    if (movingAssets.length) useEditor.getState().assignAssetsToFolder(movingAssets, target)
  }

  // ---------------------------------------------------------------- 选择
  /** 网格里卡片的先后：文件夹在前、素材在后。Shift 连选按这个顺序取一段 */
  const orderKeys = [...visibleFolders.map((folder) => `f:${folder.id}`), ...visibleAssets.map((asset) => `a:${asset.id}`)]
  /**
   * 本地多选为空时，store 里的主选中（刚导入的那个、在别处点过的那个）也会亮着。
   * 亮着就得算选中 —— 不然 Ctrl 加选会把它丢掉，Delete 删不到它，拖动也不带它。
   */
  const fallbackId =
    selAssets.length === 0 &&
      selFolders.length === 0 &&
      selectedAssetId &&
      selectedAssetId !== dimmedPrimary &&
      visibleAssets.some((asset) => asset.id === selectedAssetId)
      ? selectedAssetId
      : null
  /** 眼睛看到的「选中的素材」 */
  const effectiveAssets = selAssets.length ? selAssets : fallbackId ? [fallbackId] : []
  const isAssetSelected = (id: string): boolean => (selAssets.length ? selAssets.includes(id) : fallbackId === id)
  const clearSelection = (): void => {
    setSelAssets([])
    setSelFolders([])
    setDimmedPrimary(selectedAssetId)
  }
  /** Shift 连选：从起点到这一张（按网格顺序，可以跨文件夹和素材）。additive = 还按着 Ctrl，追加到原有选择上 */
  const rangeSelect = (key: string, additive: boolean): void => {
    const anchor =
      anchorRef.current && orderKeys.includes(anchorRef.current) ? anchorRef.current : fallbackId ? `a:${fallbackId}` : key
    const a = orderKeys.indexOf(anchor)
    const b = orderKeys.indexOf(key)
    const range = orderKeys.slice(Math.min(a, b), Math.max(a, b) + 1)
    const rangeFolders = range.filter((item) => item.startsWith('f:')).map((item) => item.slice(2))
    const rangeAssets = range.filter((item) => item.startsWith('a:')).map((item) => item.slice(2))
    setSelFolders(additive ? union(selFolders, rangeFolders) : rangeFolders)
    setSelAssets(additive ? union(effectiveAssets, rangeAssets) : rangeAssets)
    // 起点不动：连着 Shift 点几下，都是从同一个起点量
    anchorRef.current = anchor
  }
  const clickAsset = (event: MouseEvent, asset: Asset): void => {
    const toggle = event.ctrlKey || event.metaKey
    if (event.shiftKey) {
      rangeSelect(`a:${asset.id}`, toggle)
      selectAsset(asset.id)
      return
    }
    anchorRef.current = `a:${asset.id}`
    if (toggle) {
      if (effectiveAssets.includes(asset.id)) {
        const rest = effectiveAssets.filter((id) => id !== asset.id)
        setSelAssets(rest)
        // 主选中跟到还选着的最后一个；一个素材都不剩了，就让主选中也别再亮着
        if (rest.length) selectAsset(rest[rest.length - 1])
        else setDimmedPrimary(selectedAssetId)
      } else {
        setSelAssets([...effectiveAssets, asset.id])
        selectAsset(asset.id)
      }
      return
    }
    setSelAssets([asset.id])
    setSelFolders([])
    selectAsset(asset.id)
  }
  const clickFolder = (event: MouseEvent, folder: AssetFolder): void => {
    const toggle = event.ctrlKey || event.metaKey
    if (event.shiftKey) {
      rangeSelect(`f:${folder.id}`, toggle)
      return
    }
    anchorRef.current = `f:${folder.id}`
    if (toggle) {
      // Ctrl 点文件夹时，那个亮着的主选中素材要留在选择里（先把它落成真正的选中）
      if (!selAssets.length && fallbackId) setSelAssets([fallbackId])
      setSelFolders((prev) => (prev.includes(folder.id) ? prev.filter((id) => id !== folder.id) : [...prev, folder.id]))
      return
    }
    setSelFolders([folder.id])
    setSelAssets([])
    setDimmedPrimary(selectedAssetId)
  }

  // ---------------------------------------------------------------- 框选
  /**
   * 在空白处按下拖动：拉出一个矩形，碰到的文件夹和素材都选中；按着 Ctrl / Shift 是在原有选择上追加。
   *
   * - 坐标用滚动内容坐标（clientY − 容器顶 + scrollTop），矩形也画在滚动内容里：
   *   框到一半滚动（滚轮，或者拖到上下边缘自动滚）时，起点跟着内容走，不会漂。
   * - 卡片位置在开框那一刻量一次：框的过程中只改选中样式、不改布局，没必要每一帧重新量几百张卡片。
   * - 选择只在「框住的卡片变了」时才 setState，矩形本身直接改 DOM 样式 —— 否则每一帧都重渲染整个网格。
   */
  const onScrollPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    suppressClickRef.current = false
    if (event.button !== 0 || renamingId) return
    const el = scrollRef.current
    if (!el) return
    if ((event.target as HTMLElement).closest('.motion-item, input, button')) return
    const box = el.getBoundingClientRect()
    // 按在滚动条上：那是在拖滚动条
    if (event.clientX - box.left - el.clientLeft >= el.clientWidth || event.clientY - box.top - el.clientTop >= el.clientHeight) {
      return
    }
    const additive = event.ctrlKey || event.metaKey || event.shiftKey
    const baseAssets = additive ? effectiveAssets : []
    const baseFolders = additive ? selFolders : []
    const assetOrder = visibleAssets.map((asset) => asset.id)
    const folderOrder = visibleFolders.map((folder) => folder.id)
    const primaryAtStart = selectedAssetId
    const toContent = (clientX: number, clientY: number): { x: number; y: number } => {
      const rect = el.getBoundingClientRect()
      return { x: clientX - rect.left - el.clientLeft + el.scrollLeft, y: clientY - rect.top - el.clientTop + el.scrollTop }
    }
    const start = toContent(event.clientX, event.clientY)
    const pointer = { x: event.clientX, y: event.clientY }
    let active = false
    let raf = 0
    let lastSig = ''
    let pickedAssets = baseAssets
    let cards: { key: string; left: number; top: number; right: number; bottom: number }[] = []

    const measure = (): void => {
      const rect = el.getBoundingClientRect()
      cards = Array.from(el.querySelectorAll<HTMLElement>('[data-sel-key]')).map((node) => {
        const r = node.getBoundingClientRect()
        const left = r.left - rect.left - el.clientLeft + el.scrollLeft
        const top = r.top - rect.top - el.clientTop + el.scrollTop
        return { key: node.dataset.selKey ?? '', left, top, right: left + r.width, bottom: top + r.height }
      })
    }
    const update = (): void => {
      const end = toContent(pointer.x, pointer.y)
      // 夹在内容范围里：拖出面板时矩形停在边上，不会把滚动区撑大
      const x1 = Math.max(0, Math.min(el.scrollWidth, end.x))
      const y1 = Math.max(0, Math.min(el.scrollHeight, end.y))
      const left = Math.min(start.x, x1)
      const right = Math.max(start.x, x1)
      const top = Math.min(start.y, y1)
      const bottom = Math.max(start.y, y1)
      const node = marqueeRef.current
      if (node) {
        node.style.display = 'block'
        node.style.left = `${left}px`
        node.style.top = `${top}px`
        node.style.width = `${right - left}px`
        node.style.height = `${bottom - top}px`
      }
      const hitAssets = new Set<string>()
      const hitFolders = new Set<string>()
      for (const card of cards) {
        if (card.right < left || card.left > right || card.bottom < top || card.top > bottom) continue
        if (card.key.startsWith('a:')) hitAssets.add(card.key.slice(2))
        else if (card.key.startsWith('f:')) hitFolders.add(card.key.slice(2))
      }
      const nextAssets = union(baseAssets, assetOrder.filter((id) => hitAssets.has(id)))
      const nextFolders = union(baseFolders, folderOrder.filter((id) => hitFolders.has(id)))
      const sig = `${nextAssets.join(',')}|${nextFolders.join(',')}`
      if (sig === lastSig) return
      lastSig = sig
      pickedAssets = nextAssets
      setSelAssets(nextAssets)
      setSelFolders(nextFolders)
    }
    /** 按住拖到上下边缘：自动滚，边滚边扩框 */
    const autoScroll = (): void => {
      raf = 0
      if (!active) return
      const rect = el.getBoundingClientRect()
      let dy = 0
      if (pointer.y < rect.top + MARQUEE_EDGE) dy = -Math.min(24, Math.ceil((rect.top + MARQUEE_EDGE - pointer.y) / 2))
      else if (pointer.y > rect.bottom - MARQUEE_EDGE) dy = Math.min(24, Math.ceil((pointer.y - (rect.bottom - MARQUEE_EDGE)) / 2))
      if (!dy) return
      const before = el.scrollTop
      el.scrollTop = before + dy
      if (el.scrollTop === before) return
      update()
      raf = requestAnimationFrame(autoScroll)
    }
    const onScroll = (): void => {
      if (active) update()
    }
    const move = (moveEvent: PointerEvent): void => {
      pointer.x = moveEvent.clientX
      pointer.y = moveEvent.clientY
      if (!active) {
        const now = toContent(moveEvent.clientX, moveEvent.clientY)
        if (Math.hypot(now.x - start.x, now.y - start.y) < 5) return
        active = true
        measure()
        // 重新框（不追加）：先让主选中别亮着，框了个空就是真的什么都没选
        if (!additive) setDimmedPrimary(primaryAtStart)
        el.focus({ preventScroll: true })
      }
      update()
      if (!raf) raf = requestAnimationFrame(autoScroll)
    }
    const finish = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      el.removeEventListener('scroll', onScroll)
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      if (!active) return
      active = false
      if (marqueeRef.current) marqueeRef.current.style.display = 'none'
      suppressClickRef.current = true
      // 主选中给框里新框到的第一个素材：素材预览、属性面板跟着它走（和单击一样）
      const first = pickedAssets.find((id) => !baseAssets.includes(id)) ?? pickedAssets[0]
      if (first) {
        selectAsset(first)
        anchorRef.current = `a:${first}`
      }
      uiAction('project', '素材面板：框选', { 素材: pickedAssets.length, 追加: additive })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    el.addEventListener('scroll', onScroll)
  }

  // ---------------------------------------------------------------- 拖放
  const startAssetDrag = (event: DragEvent<HTMLDivElement>, asset: Asset): void => {
    const inSelection = effectiveAssets.includes(asset.id)
    if (!inSelection) {
      // 拖一张没选中的卡片：只拖它，选择也换成它（和资源管理器一样），免得「看着选了别的、拖走的是这张」
      setSelAssets([asset.id])
      setSelFolders([])
      anchorRef.current = `a:${asset.id}`
      selectAsset(asset.id)
    }
    const picked = new Set(inSelection ? effectiveAssets : [asset.id])
    /**
     * 按卡片在素材页里的顺序排：放到时间线上从左到右就是你看到的顺序，而不是 Ctrl 点选的先后。
     * 只取当前看得见的 —— 选完再切类型筛选，被筛掉的那几个不该跟着进时间线。
     */
    const assets = visibleAssets.filter((item) => picked.has(item.id)).map((item) => item.id)
    const moving = inSelection ? selFolders : []
    // 单个素材的通道照写：AI 对话、封面这些只认一个素材的地方照常拿到「按住的那张」
    writeAssetDrag(event.dataTransfer, asset.id)
    writeLibraryDrag(event.dataTransfer, { assets, folders: moving }, true)
    const thumb = event.currentTarget.querySelector('canvas')
    setTimelineDragGhost(event.dataTransfer, {
      thumb: thumb instanceof HTMLCanvasElement ? thumb : null,
      kind: asset.kind,
      count: assets.length
    })
  }
  const startFolderDrag = (event: DragEvent<HTMLDivElement>, folder: AssetFolder): void => {
    const moving = selFolders.includes(folder.id) ? selFolders : [folder.id]
    const assets = selFolders.includes(folder.id) ? selAssets : []
    writeLibraryDrag(event.dataTransfer, { assets, folders: moving }, false)
  }
  /** 能放进 target 的拖动：素材页内部的拖动（移动）或系统文件（导入） */
  const overTarget = (event: DragEvent, target: string | null): void => {
    const library = isLibraryDrag(event.dataTransfer)
    if (!library && !isFileDrag(event.dataTransfer)) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = library ? 'move' : 'copy'
    const key = target ?? '__root__'
    if (dropTarget !== key) setDropTarget(key)
  }
  const dropOn = (event: DragEvent, target: string | null): void => {
    event.preventDefault()
    event.stopPropagation()
    setDropTarget(null)
    const payload = readLibraryDrag(event.dataTransfer)
    if (payload) {
      moveItems(payload.assets, payload.folders, target)
      return
    }
    if (isFileDrag(event.dataTransfer)) importDropped(event.dataTransfer, target)
  }

  // ---------------------------------------------------------------- 键盘
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (renamingId || (event.target instanceof HTMLInputElement)) return
    if (event.key === 'F2' && selFolders.length === 1) {
      event.preventDefault()
      setRenamingId(selFolders[0])
    } else if (event.key === 'Enter' && selFolders.length === 1) {
      event.preventDefault()
      openFolder(selFolders[0])
    } else if (event.key === 'Backspace' && !searching && current) {
      event.preventDefault()
      openFolder(chain.length > 1 ? chain[chain.length - 2].id : null)
    } else if (event.key === 'Delete') {
      event.preventDefault()
      if (selFolders.length) void deleteFolders(selFolders)
      else if (effectiveAssets.length) void removeFromLibrary(effectiveAssets)
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      setSelAssets(visibleAssets.map((asset) => asset.id))
      setSelFolders(visibleFolders.map((folder) => folder.id))
    }
  }

  // ---------------------------------------------------------------- 右键菜单
  const openAssetMenu = (event: MouseEvent, asset: Asset): void => {
    event.preventDefault()
    event.stopPropagation()
    if (!selAssets.includes(asset.id)) {
      setSelAssets([asset.id])
      setSelFolders([])
      anchorRef.current = `a:${asset.id}`
    }
    selectAsset(asset.id)
    setMenu({ kind: 'asset', x: event.clientX, y: event.clientY, assetId: asset.id, place: null })
    if (asset.path.startsWith('kb-')) return
    void classifyPaths([asset.path]).then((places) => {
      setMenu((prev) => (prev && prev.kind === 'asset' && prev.assetId === asset.id ? { ...prev, place: places.get(asset.path) ?? 'other' } : prev))
    })
  }
  const openFolderMenu = (event: MouseEvent, folder: AssetFolder): void => {
    event.preventDefault()
    event.stopPropagation()
    if (!selFolders.includes(folder.id)) {
      setSelFolders([folder.id])
      setSelAssets([])
      setDimmedPrimary(selectedAssetId)
      anchorRef.current = `f:${folder.id}`
    }
    setMenu({ kind: 'folder', x: event.clientX, y: event.clientY, folderId: folder.id })
  }

  const moveMenuItems = (state: Extract<MenuState, { kind: 'move' }>): ContextMenuItem[] => {
    const blocked = (target: string | null): boolean =>
      Boolean(target && state.folders.some((id) => id === target || isFolderInside(folders, target, id)))
    const items: ContextMenuItem[] = [
      { kind: 'title', label: `移动 ${state.assets.length + state.folders.length} 项到…` },
      { label: '素材库（根目录）', onClick: () => moveItems(state.assets, state.folders, null) }
    ]
    // 按树的顺序列出所有文件夹，缩进表示层级
    const walk = (parent: string | null, depth: number): void => {
      for (const folder of childFolders(folders, parent)) {
        items.push({
          label: `${'　'.repeat(depth + 1)}${folder.name}`,
          disabled: blocked(folder.id),
          title: blocked(folder.id) ? '不能移到它自己或它的子文件夹里' : folderPathLabel(folders, folder.id),
          onClick: () => moveItems(state.assets, state.folders, folder.id)
        })
        walk(folder.id, depth + 1)
      }
    }
    walk(null, 0)
    return items
  }

  /**
   * 复制文字到剪贴板，状态栏报一声。多选时一行一个。
   * 直接用 navigator.clipboard 写，不经过主进程（和 AI 对话里的「复制」同一种写法）。
   */
  const copyText = (lines: string[], what: string): void => {
    const text = lines.filter(Boolean).join('\n')
    if (!text) return
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        uiAction('project', `素材库：复制${what}`, { 条数: lines.length })
        setStatus(lines.length > 1 ? `已复制 ${lines.length} 个${what}` : `已复制${what}：${text}`)
      })
      .catch((error: unknown) => setStatus(uiFail('project', `复制${what}失败`, error)))
  }
  /** 菜单作用的素材：右键点在多选组里 = 整组（按素材页卡片顺序），否则就是点的这一个 */
  const menuAssets = (assetId: string): Asset[] => {
    const ids = selAssets.includes(assetId) && selAssets.length > 1 ? selAssets : [assetId]
    const order = new Map(visibleAssets.map((item, index) => [item.id, index]))
    return project.assets
      .filter((item) => ids.includes(item.id))
      .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
  }
  const stemOf = (name: string): string => name.replace(/\.[^.\\/]+$/, '') || name

  const menuItems = (): ContextMenuItem[] => {
    if (!menu) return []
    if (menu.kind === 'move') return moveMenuItems(menu)
    if (menu.kind === 'blank') {
      return [
        { label: '新建文件夹', onClick: () => createFolder(current) },
        { label: '导入素材…', disabled: busy, onClick: () => void importFiles(current) },
        { label: '导入文件夹…', disabled: busy, onClick: () => void importFolder(current) },
        { label: 'AI 剪辑风格（.GSmotion）…', onClick: () => setGsDialog([]) },
        { label: '导入 .motion 模板…', onClick: () => setMotionDialog({}) }
      ]
    }
    if (menu.kind === 'folder') {
      const folder = folders.find((item) => item.id === menu.folderId)
      if (!folder) return []
      const many = selFolders.length > 1 || selAssets.length > 0
      return [
        { kind: 'title', label: many ? `已选 ${selFolders.length + selAssets.length} 项` : folder.name },
        { label: '打开', disabled: many, onClick: () => openFolder(folder.id) },
        { label: '重命名（F2）', disabled: many, onClick: () => setRenamingId(folder.id) },
        {
          label: selFolders.length > 1 && selFolders.includes(folder.id) ? `复制 ${selFolders.length} 个文件夹名称` : '复制名称',
          onClick: () => {
            const ids = selFolders.length > 1 && selFolders.includes(folder.id) ? selFolders : [folder.id]
            copyText(
              folders.filter((item) => ids.includes(item.id)).map((item) => item.name),
              '文件夹名称'
            )
          }
        },
        { label: '新建子文件夹', disabled: many, onClick: () => createFolder(folder.id) },
        { label: '导入素材到这里…', disabled: busy || many, onClick: () => void importFiles(folder.id) },
        {
          label: '移动到…',
          onClick: () => setTimeout(() => setMenu({ kind: 'move', x: menu.x, y: menu.y, assets: selAssets, folders: selFolders.length ? selFolders : [folder.id] }), 0)
        },
        { kind: 'sep' },
        {
          label: selFolders.length > 1 ? `删除 ${selFolders.length} 个文件夹…` : '删除文件夹…',
          title: '可以选择连同里面的素材一起删除，或只删文件夹（素材移到上一级）；磁盘文件都不动',
          onClick: () => void deleteFolders(selFolders.length ? selFolders : [folder.id])
        }
      ]
    }
    const asset = project.assets.find((item) => item.id === menu.assetId)
    if (!asset) return []
    const many = selAssets.length > 1 || selFolders.length > 0
    const items: ContextMenuItem[] = [{ kind: 'title', label: many ? `已选 ${selAssets.length + selFolders.length} 项` : asset.name }]
    // 复制名称放最前面：最常用，而且内置素材（没有磁盘文件）也能复制
    const targets = menuAssets(asset.id)
    items.push({
      label: targets.length > 1 ? `复制 ${targets.length} 个素材名称` : '复制名称',
      title: '素材库里显示的名字（带扩展名）；多选时一行一个',
      onClick: () => copyText(targets.map((item) => item.name), '素材名称')
    })
    items.push({
      label: '复制名称（不含扩展名）',
      onClick: () => copyText(targets.map((item) => stemOf(item.name)), '素材名称')
    })
    if (targets.some((item) => !item.path.startsWith('kb-'))) {
      items.push({
        label: '复制文件路径',
        title: '磁盘上的完整路径；内置素材没有路径，会跳过',
        onClick: () => copyText(targets.filter((item) => !item.path.startsWith('kb-')).map((item) => item.path), '文件路径')
      })
    }
    // 视频的音画分离成新素材（时间线上的「分离音频」只是拆片段，这里是真的导出一个文件进素材库）
    if (!many && asset.kind === 'video' && !asset.path.startsWith('kb-')) {
      items.push({ kind: 'sep' })
      items.push({
        label: '分离音频（导出为音频素材）',
        disabled: busy || !asset.hasAudio,
        title: asset.hasAudio ? '把视频的音轨导出成一条音频素材，能当卡点音乐 / 配乐用' : '这个视频没有音轨',
        onClick: () => void splitVideoAsset(asset.id, 'audio').then((result) => setStatus(result.message))
      })
      items.push({
        label: '只要画面（生成无声视频）',
        disabled: busy || !asset.hasAudio,
        title: asset.hasAudio ? '生成一份去掉声音的视频素材（画面原样拷贝，不重新编码）' : '这个视频本来就没有声音',
        onClick: () => void splitVideoAsset(asset.id, 'silent').then((result) => setStatus(result.message))
      })
    }
    items.push({ kind: 'sep' })
    if (searching) {
      items.push({
        label: `打开所在文件夹（${asset.folderId ? folderPathLabel(folders, asset.folderId) : '根目录'}）`,
        disabled: many,
        onClick: () => openFolder(asset.folderId && folders.some((folder) => folder.id === asset.folderId) ? asset.folderId : null)
      })
    }
    items.push({
      label: '移动到…',
      onClick: () =>
        setTimeout(() => setMenu({ kind: 'move', x: menu.x, y: menu.y, assets: selAssets.length ? selAssets : [asset.id], folders: selFolders }), 0)
    })
    const used = project.timelines.some((timeline) => timeline.clips.some((clip) => (selAssets.length ? selAssets : [asset.id]).includes(clip.assetId)))
    items.push({
      label: many ? `从素材库移除 ${selAssets.length} 个素材` : '从素材库移除',
      title: used ? '时间线上正在用的不会被移除' : '只从这个工程的素材库里拿掉，磁盘文件不动',
      onClick: () => void removeFromLibrary(selAssets.length ? selAssets : [asset.id])
    })
    items.push({ kind: 'sep' })
    const virtual = asset.path.startsWith('kb-')
    if (virtual) {
      items.push({ label: '内置素材（没有磁盘文件）', disabled: true, onClick: () => undefined })
      return items
    }
    const category = categoryForAsset(asset)
    const place = menu.place
    items.push({
      label:
        place === 'asset'
          ? '已是资产（只能在资产目录里手动删除）'
          : place === null
            ? '保存为资产（正在查询…）'
            : category
              ? '保存为资产'
              : '保存为资产（这不是生成物）',
      disabled: many || place !== 'cache' || !category,
      title:
        place === 'cache'
          ? '复制到资产目录的对应分类里，工程改用资产那份；之后清理缓存也不会影响它'
          : place === 'other'
            ? '这个文件不在当前工程缓存里（导入的素材本来就在你自己的目录里）'
            : undefined,
      onClick: () => {
        if (!category) return
        const stem = asset.name.replace(/\.[^.]+$/, '')
        void saveFileAsAsset(asset.path, category, stem)
          .then((result) => setStatus(result.ok ? result.message : `保存为资产失败：${result.message}`))
          .catch((error: unknown) => setStatus(uiFail('project', '保存为资产失败', error)))
      }
    })
    items.push({
      label: '在资源管理器中显示',
      disabled: many,
      onClick: () => {
        void window.desktop.revealProjectFile(asset.path).then((ok) => {
          if (!ok) setStatus('文件不存在（可能已被清理或移走）')
        })
      }
    })
    return items
  }

  // ---------------------------------------------------------------- 渲染
  const crumb = (id: string | null, label: string, key: string) => (
    <button
      key={key}
      type="button"
      className={`media-lib__crumb${(id ?? null) === current && !searching ? ' is-current' : ''}${dropTarget === (id ?? '__root__') ? ' is-drop' : ''}`}
      onClick={() => openFolder(id)}
      onDragOver={(event) => overTarget(event, id)}
      onDragLeave={() => setDropTarget(null)}
      onDrop={(event) => dropOn(event, id)}
      title={id ? folderPathLabel(folders, id) : '素材库根目录'}
    >
      {label}
    </button>
  )
  const total = visibleFolders.length + visibleAssets.length
  const empty =
    project.assets.length === 0 && folders.length === 0
      ? '还没有素材。点「导入」或把视频文件 / 文件夹拖进这里。'
      : searching
        ? `没有找到「${query.trim()}」。`
        : filter !== 'all'
          ? '这个文件夹里没有这类素材。'
          : '这个文件夹是空的：把素材拖进来，或者右键「导入素材到这里」。'

  return (
    <div
      className="media-lib"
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
        <div className={showMotionTemplates ? 'asset-bar gs-library-bar' : 'asset-bar'}>
          <input
            className="asset-search"
            placeholder="搜索所有文件夹里的素材"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="button" className="btn btn--primary" onClick={() => void importFiles(current)} disabled={busy} title="导入到当前打开的文件夹">
            导入
          </button>
          {/* 分成两个按钮不是啰嗦：Windows 的系统对话框不支持同时选文件和目录 */}
          <button type="button" className="btn" onClick={() => void importFolder(current)} disabled={busy} title="选文件夹导入：在当前文件夹里建同名文件夹，子文件夹原样保留">
            导入文件夹
          </button>
          <button type="button" className="btn" onClick={() => createFolder(current)} title="在当前文件夹里新建文件夹">
            新建文件夹
          </button>
          {showMotionTemplates && <button type="button" className="btn" onClick={() => setGsDialog([])} title="导入、预览和应用 .GSmotion 风格包">AI 剪辑风格</button>}
          {showMotionTemplates ? (
            <button
              type="button"
              className="btn"
              onClick={() => setMotionDialog({})}
              title="导入 MotionGit 的 .motion 视频模板、查看导入过的模板、交给 AI 用模板出片（也可以把 .motion 文件直接拖进素材库）"
            >
              .motion 模板
            </button>
          ) : null}
        </div>
        <div className="asset-tabs">
          {FILTERS.map(([id, label]) => (
            <button type="button" key={id} className={`asset-tab${filter === id ? ' asset-tab--active' : ''}`} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="media-lib__crumbs">
          {!searching && current ? (
            <button
              type="button"
              className="media-lib__up"
              title="上一级（Backspace）"
              onClick={() => openFolder(chain.length > 1 ? chain[chain.length - 2].id : null)}
            >
              ↑
            </button>
          ) : null}
          {searching ? (
            <span className="media-lib__hint">搜索结果：所有文件夹（{total} 项）</span>
          ) : (
            <>
              {crumb(null, '素材库', 'root')}
              {chain.map((folder) => (
                <span key={folder.id} className="media-lib__crumb-wrap">
                  <span className="media-lib__sep">›</span>
                  {crumb(folder.id, folder.name, folder.id)}
                </span>
              ))}
              <span className="media-lib__hint">
                {visibleFolders.length ? `${visibleFolders.length} 个文件夹 · ` : ''}
                {visibleAssets.length} 个素材
              </span>
            </>
          )}
        </div>
      </div>
      <div
        className={`asset-scroll media-lib__scroll${dropTarget === (current ?? '__root__') && !searching ? ' is-drop' : ''}`}
        ref={scrollRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onScrollPointerDown}
        onClick={(event) => {
          // 框选刚松手：这个 click 是浏览器补的，不是「点空白取消选择」
          if (suppressClickRef.current) {
            suppressClickRef.current = false
            return
          }
          if (event.ctrlKey || event.metaKey || event.shiftKey) return
          if (event.target === event.currentTarget || (event.target instanceof HTMLElement && event.target.classList.contains('motion-grid'))) {
            clearSelection()
          }
        }}
        onContextMenu={(event) => {
          event.preventDefault()
          setMenu({ kind: 'blank', x: event.clientX, y: event.clientY })
        }}
        onDragOver={(event) => overTarget(event, searching ? null : current)}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) setDropTarget(null)
        }}
        onDrop={(event) => dropOn(event, searching ? null : current)}
      >
        {total === 0 ? (
          <p className="asset-note">{empty}</p>
        ) : (
          <div className="motion-grid">
            {visibleFolders.map((folder) => {
              const selected = selFolders.includes(folder.id)
              const path = searching ? folderPathLabel(folders, folder.parentId ?? null) : ''
              return (
                <div
                  key={folder.id}
                  data-sel-key={`f:${folder.id}`}
                  className={`motion-item media-folder${selected ? ' motion-item--selected' : ''}${dropTarget === folder.id ? ' is-drop' : ''}`}
                  draggable={renamingId !== folder.id}
                  title={`${folderPathLabel(folders, folder.id)} · ${counts.get(folder.id) ?? 0} 个素材（双击打开）`}
                  onClick={(event) => clickFolder(event, folder)}
                  onDoubleClick={() => renamingId !== folder.id && openFolder(folder.id)}
                  onContextMenu={(event) => openFolderMenu(event, folder)}
                  onDragStart={(event) => startFolderDrag(event, folder)}
                  onDragOver={(event) => overTarget(event, folder.id)}
                  onDragLeave={() => setDropTarget(null)}
                  onDrop={(event) => dropOn(event, folder.id)}
                >
                  <FolderIcon count={counts.get(folder.id) ?? 0} open={dropTarget === folder.id} />
                  {renamingId === folder.id ? (
                    <input
                      className="media-lib__rename"
                      defaultValue={folder.name}
                      autoFocus
                      onFocus={(event) => event.currentTarget.select()}
                      onClick={(event) => event.stopPropagation()}
                      onDoubleClick={(event) => event.stopPropagation()}
                      onBlur={(event) => commitRename(folder.id, event.currentTarget.value)}
                      onKeyDown={(event) => {
                        event.stopPropagation()
                        if (event.key === 'Enter') event.currentTarget.blur()
                        if (event.key === 'Escape') setRenamingId(null)
                      }}
                    />
                  ) : (
                    <span className="motion-item-name">{folder.name}</span>
                  )}
                  {path ? <span className="media-lib__path">{path}</span> : null}
                </div>
              )
            })}
            {visibleAssets.map((asset) => {
              const unusable = unusableReason?.(asset) ?? null
              return (
                <div
                  key={asset.id}
                  data-sel-key={`a:${asset.id}`}
                  className={`motion-item${isAssetSelected(asset.id) ? ' motion-item--selected' : ''}${unusable ? ' media-lib__card--unusable' : ''}`}
                  draggable
                  title={`${asset.name} · ${ASSET_KIND_LABEL[asset.kind]} · ${asset.kind === 'image' ? '静帧' : formatTimecode(asset.durationFrames, project.fps)}${asset.folderId ? ` · ${folderPathLabel(folders, asset.folderId)}` : ''
                    }${unusable ? `\n${unusable}` : `（${activateHint}）`}`}
                  onClick={(event) => clickAsset(event, asset)}
                  onDoubleClick={() => (onActivate ? onActivate(asset) : appendAssetToTimeline(asset.id))}
                  onDragStart={(event) => startAssetDrag(event, asset)}
                  onContextMenu={(event) => openAssetMenu(event, asset)}
                >
                  <AssetThumb asset={asset} thumbW={metrics.thumbW} thumbH={metrics.thumbH} />
                  <span className="motion-item-name">{asset.name}</span>
                  {searching ? <span className="media-lib__path">{asset.folderId ? folderPathLabel(folders, asset.folderId) : '根目录'}</span> : null}
                </div>
              )
            })}
          </div>
        )}
        {/* 框选矩形：位置和显隐由 onScrollPointerDown 直接改样式 */}
        <div ref={marqueeRef} className="media-lib__marquee" />
      </div>
      <ContextMenu
        anchor={menu ? { x: menu.x, y: menu.y, key: `${menu.kind}:${menu.kind === 'asset' ? `${menu.assetId}:${menu.place ?? '?'}` : menu.kind === 'folder' ? menu.folderId : ''}` } : null}
        items={menuItems()}
        onClose={() => setMenu(null)}
      />
      {gsDialog && <GsMotionDialog initial={gsDialog} onClose={() => setGsDialog(null)} />}
      {motionDialog ? <MotionTemplatesDialog initialNotes={motionDialog.notes} onClose={() => setMotionDialog(null)} /> : null}
    </div>
  )
}
