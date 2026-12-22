import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent
} from 'react'
import { droppedFilePaths } from '../lib/dnd'
import {
  CANVAS_GEN_KINDS,
  CANVAS_NODE_SPECS,
  isStoryKind,
  linkedSlotsOf,
  missingSlotsOf,
  useCanvas,
  type CanvasNode,
  type CanvasSlotId
} from '../store/canvasStore'
import { useStoryboard } from '../store/storyboardStore'
import { useVideoGen } from '../store/videoGenStore'
import { InfiniteCanvasPanel } from './InfiniteCanvasPanel'
import { MaskNodeBody } from './MaskNodeBody'
import { CropNodeBody } from './CropNodeBody'
import { NodeControls } from './NodeControls'
import { StoryAssetBody, StoryScriptBody, StoryShotBody } from './StoryNodeParts'
import { VideoJobList, VideoNodeBody } from './VideoNodeParts'
import { useEditor } from '../store'
import { uiAction, uiFail } from '../lib/uiLog'
import { saveFileAsAsset } from '../lib/assetSave'
import { CAMERA_MOVE_INFO } from '../../../shared/storyboard'

/** 删掉整个故事板之前问一句：分镜图会一起删 */
async function confirmRemoveStoryboard(): Promise<boolean> {
  const choice = await window.desktop.confirmDialog({
    title: '删除故事板',
    message: '会删掉整个故事板：所有分镜、角色、场景和已经出的分镜图（已保存为资产的不删），原文也清掉。',
    detail: '画风和出图参数会留着。这一步不能撤销。',
    buttons: ['取消', '删除'],
    defaultId: 0,
    cancelId: 0,
    type: 'warning'
  })
  return choice === 1
}

const ZOOM_MIN = 0.15
const ZOOM_MAX = 4

/**
 * 历史轮播条里能显示多少个圆点，以及显示哪一段。
 *
 * 为什么要开窗：点的命中区是 18px（原来 7px 太难点），条子里还要留出
 * 左右箭头各 22px、计数约 40px、左右内边距 12px。节点越窄放得下的点越少，
 * 而**不能换行**（换行会把卡片撑高，用户明确要求高度不变）。
 * 所以按节点宽度算出容量，取以当前版为中心的一段。
 */
/**
 * 某个输入口在节点上的纵向位置，**按节点高度的比例**返回（0~1）。
 *
 * 端口圆点和连线终点都只从这一个函数取值 —— 两边各算一遍的话差几像素，
 * 看上去就像线没插进口里。多槽时均分：1 个居中，2 个落在 1/3 和 2/3。
 */
function slotAnchorRatio(kind: CanvasNode['kind'], slot: CanvasSlotId): number {
  const slots = CANVAS_NODE_SPECS[kind].slots
  const index = slots.findIndex((item) => item.id === slot)
  return (Math.max(0, index) + 1) / (slots.length + 1)
}

function dotWindowFor(index: number, total: number, nodeWidth: number): { start: number; end: number } {
  const DOT = 18 + 2 // 命中区 + gap
  const reserved = 22 * 2 + 40 + 12 // 两个箭头 + 计数 + 内边距
  const capacity = Math.max(3, Math.floor((nodeWidth - reserved) / DOT))
  if (total <= capacity) return { start: 0, end: total }
  // 以当前版为中心，并夹在两端（末尾那一窗口要贴着末尾，不能超出）
  const half = Math.floor(capacity / 2)
  const start = Math.max(0, Math.min(total - capacity, index - half))
  return { start, end: start + capacity }
}

export function InfiniteCanvas({
  mode,
  onDock,
  onFloat,
  onClose
}: {
  mode?: 'float' | 'docked'
  onDock?: () => void
  onFloat?: () => void
  onClose?: () => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const minimapRef = useRef<HTMLDivElement>(null)
  const view = useCanvas((s) => s.view)
  const nodes = useCanvas((s) => s.nodes)
  const selectedId = useCanvas((s) => s.selectedId)
  /** 框选矩形（世界坐标） */
  const marqueeRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)

  /** 右键菜单：屏幕坐标 + 世界坐标（nodeId 有值时为节点菜单） */
  const [menu, setMenu] = useState<{ x: number; y: number; wx: number; wy: number; nodeId?: string } | null>(null)
  /**
   * 正在拖的那根接线（世界坐标），松手前画一条跟手的虚线。
   *
   * `mode` 是**固定端在哪一头**：'out' = 手上这头在找输入口（所以要把所有输入口点亮），
   * 'in' = 手上这头在找一个源节点。
   */
  const [linking, setLinking] = useState<{
    mode: 'out' | 'in'
    from: { x: number; y: number }
    to: { x: number; y: number }
  } | null>(null)
  /** 鼠标悬停在哪个节点上：控件条只在选中或悬停时出现，常显会把画布糊满 */
  const [hoverId, setHoverId] = useState<string | null>(null)
  const setView = useCanvas((s) => s.setView)
  const select = useCanvas((s) => s.select)
  const selectedIds = useCanvas((s) => s.selectedIds)
  const selectInRect = useCanvas((s) => s.selectInRect)
  const clearSelection = useCanvas((s) => s.clearSelection)
  const addNote = useCanvas((s) => s.addNote)
  const addImageNode = useCanvas((s) => s.addImageNode)
  const addMaskNode = useCanvas((s) => s.addMaskNode)
  const addUpscaleNode = useCanvas((s) => s.addUpscaleNode)
  const addDerivedNode = useCanvas((s) => s.addDerivedNode)

  const moveNode = useCanvas((s) => s.moveNode)
  const resizeNode = useCanvas((s) => s.resizeNode)
  const removeNode = useCanvas((s) => s.removeNode)
  const updateNode = useCanvas((s) => s.updateNode)
  const duplicateNode = useCanvas((s) => s.duplicateNode)
  const showHistory = useCanvas((s) => s.showHistory)
  const fitToImage = useCanvas((s) => s.fitToImage)
  const linkNodes = useCanvas((s) => s.linkNodes)
  const generate = useCanvas((s) => s.generate)
  const clear = useCanvas((s) => s.clear)
  const addVideoNode = useCanvas((s) => s.addVideoNode)
  const addStoryboard = useCanvas((s) => s.addStoryboard)
  const removeStoryboard = useCanvas((s) => s.removeStoryboard)
  const relayoutStoryboard = useCanvas((s) => s.relayoutStoryboard)
  const generateMany = useCanvas((s) => s.generateMany)
  const jobsOpen = useCanvas((s) => s.jobsOpen)
  const setJobsOpen = useCanvas((s) => s.setJobsOpen)
  const focusRequest = useCanvas((s) => s.focusRequest)
  const runningJobs = useVideoGen((s) => s.jobs.filter((job) => job.status === 'running').length)
  const hasStory = nodes.some((node) => node.kind === 'sbScript')
  const panRef = useRef<{ sx: number; sy: number; vx: number; vy: number } | null>(null)

  /**
   * 别处要求「把视图移到这些节点上」（新建故事板、AI 对话拆完故事板、视频任务里「定位节点」）：
   * 画布这边量得到舞台尺寸，在这里算缩放和平移。处理完把请求清掉，免得下次打开画布又跳一次。
   */
  useEffect(() => {
    if (!focusRequest) return
    const el = rootRef.current
    if (!el || !el.clientWidth || !el.clientHeight) return
    const picked = useCanvas.getState().nodes.filter((node) => focusRequest.ids.includes(node.id))
    useCanvas.setState({ focusRequest: null })
    if (!picked.length) return
    const minX = Math.min(...picked.map((node) => node.x))
    const minY = Math.min(...picked.map((node) => node.y))
    const maxX = Math.max(...picked.map((node) => node.x + node.w))
    const maxY = Math.max(...picked.map((node) => node.y + node.h))
    const zoom = Math.max(
      ZOOM_MIN,
      Math.min(1, Math.min(el.clientWidth / (maxX - minX + 160), el.clientHeight / (maxY - minY + 220)))
    )
    setView({
      zoom,
      x: el.clientWidth / 2 - ((minX + maxX) / 2) * zoom,
      y: el.clientHeight / 2 - ((minY + maxY) / 2) * zoom - 40
    })
  }, [focusRequest, setView])

  /** 清空画布：画布上有故事板时先确认（分镜图会一起删） */
  const clearCanvas = async (): Promise<void> => {
    if (useCanvas.getState().nodes.some((node) => node.kind === 'sbScript') && !(await confirmRemoveStoryboard())) return
    clear()
  }

  /** 视口左上角附近的世界坐标（工具条上新建的节点放这里） */
  const viewportOrigin = (dx: number, dy: number): { x: number; y: number } => ({
    x: -view.x / view.zoom + dx,
    y: -view.y / view.zoom + dy
  })

  /** 以某个出图节点为首帧，在它右边建视频节点；分镜节点顺手把动作和时长带上 */
  const videoFrom = (source: CanvasNode): void => {
    const shot =
      source.kind === 'sbShot' ? useStoryboard.getState().shots.find((item) => item.id === source.refId) : undefined
    addVideoNode(source.x + source.w + 48, source.y, {
      sourceId: source.id,
      slot: 'first',
      prompt: shot ? [shot.action.trim(), CAMERA_MOVE_INFO[shot.move].prompt].filter(Boolean).join(', ') : undefined,
      durationSec: shot ? Math.max(2, Math.round(shot.durationSec)) : undefined
    })
    uiAction('canvas', '从节点新建视频节点', { 源: source.id, kind: source.kind })
  }

  /**
   * 右键菜单的关闭。
   *
   * 原来只有点菜单项才会关 —— 点空白、滚轮缩放、按 Esc 菜单都赖在原地，
   * 而画布一平移它就指着另一个节点了，还挡着底下的东西。
   * 这里统一收口：菜单外的 pointerdown、滚轮、Esc 都关掉。
   * 打开菜单的那次 pointerdown 早于本监听注册（contextmenu 在 pointerdown 之后才派发），
   * 所以不会出现「刚弹出就自己关掉」。
   */
  useEffect(() => {
    if (!menu) return
    const closeOutside = (event: Event): void => {
      const target = event.target
      if (target instanceof Element && target.closest('.icv-menu')) return
      setMenu(null)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMenu(null)
    }
    window.addEventListener('pointerdown', closeOutside)
    window.addEventListener('wheel', closeOutside, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('wheel', closeOutside)
      window.removeEventListener('keydown', onKey)
    }
  }, [menu])

  const localPoint = useCallback((clientX: number, clientY: number): { x: number; y: number } => {
    const rect = rootRef.current?.getBoundingClientRect()
    return { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) }
  }, [])

  const toWorld = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } => {
      const p = localPoint(clientX, clientY)
      return { x: (p.x - view.x) / view.zoom, y: (p.y - view.y) / view.zoom }
    },
    [localPoint, view.x, view.y, view.zoom]
  )

  const onWheel = (event: ReactWheelEvent<HTMLDivElement>): void => {
    event.preventDefault()
    const p = localPoint(event.clientX, event.clientY)
    if (event.ctrlKey || event.metaKey || !event.shiftKey) {
      const factor = event.deltaY > 0 ? 1 / 1.12 : 1.12
      const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, view.zoom * factor))
      const next = {
        zoom,
        x: p.x - (p.x - view.x) * (zoom / view.zoom),
        y: p.y - (p.y - view.y) * (zoom / view.zoom)
      }
      setView(next)
      return
    }
    setView({ ...view, x: view.x - event.deltaY, y: view.y })
  }

  /** Shift + 左键拖拽 = 框选（世界坐标矩形），否则是平移 */
  const beginMarquee = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const start = toWorld(event.clientX, event.clientY)
    if (!event.shiftKey) return
    marqueeRef.current = { x0: start.x, y0: start.y, x1: start.x, y1: start.y }
    setMarquee(marqueeRef.current)
    const onMove = (move: globalThis.PointerEvent): void => {
      const box = marqueeRef.current
      if (!box) return
      const at = toWorld(move.clientX, move.clientY)
      marqueeRef.current = { ...box, x1: at.x, y1: at.y }
      setMarquee(marqueeRef.current)
    }
    const onUp = (): void => {
      const box = marqueeRef.current
      marqueeRef.current = null
      setMarquee(null)
      if (box) {
        const rect = {
          x: Math.min(box.x0, box.x1),
          y: Math.min(box.y0, box.y1),
          w: Math.abs(box.x1 - box.x0),
          h: Math.abs(box.y1 - box.y0)
        }
        if (rect.w > 4 || rect.h > 4) selectInRect(rect, event.ctrlKey || event.metaKey)
      }
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const beginPan = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 1 && event.button !== 0) return
    /**
     * 悬浮在画布上的那些控件（迷你地图、缩放条、右键菜单、多选工具条）都是
     * `.icv-stage` 的子节点，pointerdown 会**冒泡到这里**。
     * 不拦的话在迷你地图上拖动会同时跑两套拖拽：地图这边「把视口移到光标」、
     * 这边「按位移平移」，同一帧里互相覆盖 setView —— 画面就是来回闪。
     */
    /**
     * `.icv-edges` 也要拦：连线的命中区在那张 svg 上，不拦的话「点连线断开」
     * 会顺带把当前选中清掉、卡片跟着收起来 —— 用户只是想删一条线。
     */
    if (
      (event.target as HTMLElement).closest(
        '.icv-node, .icv-minimap, .icv-menu, .icv-sel-bar, .icv-film, .icv-edges'
      )
    ) {
      return
    }
    if (event.shiftKey) {
      event.preventDefault()
      beginMarquee(event)
      return
    }
    select(null)
    clearSelection()
    panRef.current = { sx: event.clientX, sy: event.clientY, vx: view.x, vy: view.y }
    const onMove = (move: globalThis.PointerEvent): void => {
      const pan = panRef.current
      if (!pan) return
      setView({ zoom: view.zoom, x: pan.vx + (move.clientX - pan.sx), y: pan.vy + (move.clientY - pan.sy) })
    }
    const onUp = (): void => {
      panRef.current = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  /**
   * 节点上的按下：**拖拽和选中分开**。
   *
   * 原来第一行就 select(node.id)，于是手一碰到节点、还没开始拖，
   * 底部卡片就展开了 —— 卡片一展开画布跟着重排，想挪个位置变得很烦。
   * 现在：移动超过阈值算拖拽（只挪位置，不动选中、卡片不展开）；
   * 没超过算点击（抬手时才选中）。已经选中的节点拖动时保持选中。
   */
  const beginNodeDrag = (event: ReactPointerEvent<HTMLElement>, node: CanvasNode): void => {
    if (event.button !== 0) return
    event.stopPropagation()
    // 节点上的控件（下拉、输入框、按钮、端口、视频）自己处理，不参与拖拽也不改选中
    if ((event.target as HTMLElement).closest('button, textarea, input, select, label, video, .icv-port')) return
    const sx = event.clientX
    const sy = event.clientY
    const ox = node.x
    const oy = node.y
    /** 超过这个位移（屏幕像素）就认定是拖拽而不是点击 */
    const DRAG_SLOP = 4
    let dragging = false
    const onMove = (move: globalThis.PointerEvent): void => {
      if (!dragging) {
        if (Math.abs(move.clientX - sx) < DRAG_SLOP && Math.abs(move.clientY - sy) < DRAG_SLOP) return
        dragging = true
      }
      moveNode(node.id, ox + (move.clientX - sx) / view.zoom, oy + (move.clientY - sy) / view.zoom)
    }
    const onUp = (): void => {
      // 没挪动 = 点击 → 这时才选中（卡片也只在这时展开）
      if (!dragging) select(node.id)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  /**
   * 落在节点身上（没精确落到某个口）时接哪个槽：
   * 第一个还空着的，全占满了就覆盖主槽。
   *
   * 为什么不强制必须落在端口上：端口只有 14px，在缩小的画布上几乎点不中；
   * 而「拖到节点上」的意图是明确的，挑一个空槽正是用户想要的结果。
   */
  const dropSlotFor = (targetId: string, sourceId?: string): CanvasSlotId | undefined => {
    /**
     * 必须读**实时**状态，不能用渲染时那份 nodes 快照。
     * 从已接线的输入口拽下来时会先断开，如果这里看的还是旧快照，
     * 那个槽在快照里仍然是「占着的」，把线原样放回去反而会落到另一个槽上。
     */
    const live = useCanvas.getState().nodes
    const target = live.find((item) => item.id === targetId)
    if (!target) return undefined
    const slots = CANVAS_NODE_SPECS[target.kind].slots
    if (!slots.length) return undefined
    /**
     * 只认某几种上游的口（分镜的「角色」「场景」）先按来源挑：角色节点拖到分镜身上就该进「角色」口，
     * 场景节点就进「场景」口，而不是一律塞第一个口再被拒。
     */
    const source = sourceId ? live.find((item) => item.id === sourceId) : undefined
    const fits = slots.filter((slot) => !slot.accepts || (source ? slot.accepts.includes(source.kind) : true))
    const pool = fits.length ? fits : slots
    // 多输入口永远算「还空着」：一个分镜可以有好几个出场角色
    return (pool.find((slot) => slot.multi || !target.inputs?.[slot.id]) ?? pool[0]).id
  }

  /**
   * 拖接线。两个方向都能拖：
   *
   * - **从输出口拖出**（mode 'out'）：固定端是这个节点的输出，松手时找落点的输入槽。
   * - **从空输入口拖出**（mode 'in'）：固定端是这个输入槽，松手时拿落点节点当源。
   *   反向拖是刚需 —— 「这个口缺图，从这里出发去找一张」比「记住要从源节点拖过来」自然得多。
   * - 从**已经接了线**的输入口拖出：先把那条线拆掉，然后当成「从原上游的输出口拖出」继续。
   *   手上等于抓着原来那根线的活头，落到别的口上就是改接，落空就是拔掉。
   *
   * 松手统一用 elementFromPoint 做命中测试（节点有缩放和层级，自己算矩形容易和实际渲染不一致）。
   */
  const beginLink = (
    event: ReactPointerEvent<HTMLElement>,
    anchor: 'out' | 'in',
    nodeId: string,
    slot?: CanvasSlotId
  ): void => {
    if (event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()
    let mode = anchor
    let fixedId = nodeId
    let fixedSlot = slot
    if (anchor === 'in' && slot) {
      // 多输入口（分镜的出场角色）上已经有好几条线：从口上拖出来是「再接一个」，不拆已有的线
      const existing = useCanvas.getState().nodes.find((item) => item.id === nodeId)?.inputs?.[slot]
      if (existing) {
        linkNodes(nodeId, slot, null)
        uiAction('canvas', '拽下接线', { 节点: nodeId, 槽: slot })
        mode = 'out'
        fixedId = existing
        fixedSlot = undefined
      }
    }
    const fixed = nodes.find((item) => item.id === fixedId)
    if (!fixed) return
    const start =
      mode === 'out'
        ? { x: fixed.x + fixed.w, y: fixed.y + fixed.h / 2 }
        : { x: fixed.x, y: fixed.y + fixed.h * slotAnchorRatio(fixed.kind, fixedSlot as CanvasSlotId) }
    setLinking({ mode, from: start, to: toWorld(event.clientX, event.clientY) })
    const onMove = (move: globalThis.PointerEvent): void => {
      setLinking({ mode, from: start, to: toWorld(move.clientX, move.clientY) })
    }
    const onUp = (up: globalThis.PointerEvent): void => {
      setLinking(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      const el = document.elementFromPoint(up.clientX, up.clientY) as HTMLElement | null
      /**
       * 端口现在**画在节点外面**（节点 overflow:hidden 会把圆点和槽名切掉），
       * 所以落在端口上时 closest('.icv-node') 是空的，得从端口自己的 data 上取节点 id。
       */
      const portEl = el?.closest('.icv-port') as HTMLElement | null
      const nodeEl = el?.closest('.icv-node') as HTMLElement | null
      const dropId = portEl?.dataset.nodeId ?? nodeEl?.dataset.nodeId
      if (!dropId) return
      const childId = mode === 'out' ? dropId : fixedId
      const sourceId = mode === 'out' ? fixedId : dropId
      const childSlot =
        mode === 'out'
          ? ((portEl?.dataset.slot as CanvasSlotId | undefined) ?? dropSlotFor(dropId, fixedId))
          : fixedSlot
      if (!childSlot) {
        const dropped = useCanvas.getState().nodes.find((item) => item.id === dropId)
        const label = CANVAS_NODE_SPECS[dropped?.kind ?? 'note'].label
        uiFail('canvas', `接线被拒绝：${label}节点没有输入口`)
        useEditor.getState().setStatus(`接线失败：${label}节点没有输入口`)
        return
      }
      const reason = linkNodes(childId, childSlot, sourceId)
      if (reason) {
        uiFail('canvas', `接线被拒绝：${reason}`)
        useEditor.getState().setStatus(`接线失败：${reason}`)
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  /**
   * 点连线 = 断开它。
   * 原来根本没有断开的入口 —— 只能把线重新接到别的节点上覆盖掉，
   * 或者把节点删了重建。「接错了想撤掉」这个再普通不过的动作以前无路可走。
   */
  const detachLink = (childId: string, slot: CanvasSlotId, fromId?: string): void => {
    // fromId：多输入口（分镜的出场角色）上断的是哪一条
    const reason = linkNodes(childId, slot, null, fromId)
    if (reason) {
      uiFail('canvas', `断开失败：${reason}`)
      return
    }
    uiAction('canvas', '断开接线', { 节点: childId, 槽: slot })
    useEditor.getState().setStatus('已断开这条连线')
  }

  const beginResize = (event: ReactPointerEvent<HTMLElement>, node: CanvasNode): void => {
    if (event.button !== 0) return
    event.stopPropagation()
    const sx = event.clientX
    const sy = event.clientY
    const ow = node.w
    const oh = node.h
    const onMove = (move: globalThis.PointerEvent): void => {
      resizeNode(node.id, ow + (move.clientX - sx) / view.zoom, oh + (move.clientY - sy) / view.zoom)
    }
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  /**
   * 迷你地图的换算只有这一处来源。
   *
   * 以前画点用写死的 180×120、命中测试用 getBoundingClientRect() ——
   * 边框算不算在内两边就差了 1~2px，拖动时「点到的位置」和「画出来的位置」
   * 对不齐，视口框会来回跳一两像素。这里统一用内容区尺寸（clientWidth/Height
   * 不含边框），拿不到元素时退回 CSS 里的尺寸减去两条 1px 边框。
   */
  const minimapMetrics = (): { bounds: { x: number; y: number; w: number; h: number }; scale: number } | null => {
    const bounds = nodeBounds()
    if (!bounds) return null
    const el = minimapRef.current
    // 兜底值 = CSS 里的 --icv-minimap-w × --icv-card-h（132×77）各减去两条 1px 边框
    const w = el?.clientWidth || 130
    const h = el?.clientHeight || 75
    return { bounds, scale: Math.min(w / bounds.w, h / bounds.h) }
  }

  /** 所有节点的包围盒（迷你地图与适配都用它） */
  const nodeBounds = (): { x: number; y: number; w: number; h: number } | null => {
    if (!nodes.length) return null
    const minX = Math.min(...nodes.map((node) => node.x))
    const minY = Math.min(...nodes.map((node) => node.y))
    const maxX = Math.max(...nodes.map((node) => node.x + node.w))
    const maxY = Math.max(...nodes.map((node) => node.y + node.h))
    return { x: minX - 40, y: minY - 40, w: maxX - minX + 80, h: maxY - minY + 80 }
  }

  /** 导入图片（右键菜单用）：走系统选文件，导入后按 360px 间距铺在视口中心 */
  const dropImages = async (): Promise<void> => {
    const fps = useEditor.getState().project.fps
    const raw = await window.desktop.importMedia(fps).catch((error: unknown) => {
      uiFail('canvas', '导入图片到画布失败', error)
      return null
    })
    if (!raw) return
    if (raw.assets.length) useEditor.getState().addAssets(raw.assets)
    const images = raw.assets.filter((asset) => asset.kind === 'image')
    uiAction('canvas', '导入图片到画布', {
      导入素材数: raw.assets.length,
      其中图片: images.length,
      失败: raw.errors.length
    })
    if (raw.assets.length && images.length === 0) {
      // 选了文件但没有一张是图片 → 画布上什么都不会出现
      uiFail('canvas', '导入的素材里没有图片，画布上不会新增节点', undefined, {
        实际类型: [...new Set(raw.assets.map((asset) => asset.kind))]
      })
    }
    const center = toWorld(
      (rootRef.current?.getBoundingClientRect().left ?? 0) + (rootRef.current?.clientWidth ?? 800) / 2,
      (rootRef.current?.getBoundingClientRect().top ?? 0) + (rootRef.current?.clientHeight ?? 600) / 2
    )
    let offset = 0
    raw.assets
      .filter((asset) => asset.kind === 'image')
      .forEach((asset) => {
        // 第四个参数是源文件路径：裁剪 / 放大 / 图生图全靠它，预览用代理、加工用原图
        addImageNode(
          window.desktop.toMediaUrl(asset.proxyPath ?? asset.path),
          center.x + offset,
          center.y,
          asset.path
        )
        offset += 360
      })
  }

  /** 以画布中心为基准缩放（右下缩放控件用） */
  const zoomBy = (factor: number): void => {
    const rect = rootRef.current?.getBoundingClientRect()
    const cx = (rect?.width ?? 800) / 2
    const cy = (rect?.height ?? 600) / 2
    const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, view.zoom * factor))
    if (Math.abs(zoom - view.zoom) < 0.0001) return
    setView({
      zoom,
      x: cx - (cx - view.x) * (zoom / view.zoom),
      y: cy - (cy - view.y) * (zoom / view.zoom)
    })
  }

  const fitView = (): void => {
    if (!nodes.length) {
      setView({ x: 0, y: 0, zoom: 0.85 })
      return
    }
    const rect = rootRef.current?.getBoundingClientRect()
    const minX = Math.min(...nodes.map((n) => n.x))
    const minY = Math.min(...nodes.map((n) => n.y))
    const maxX = Math.max(...nodes.map((n) => n.x + n.w))
    const maxY = Math.max(...nodes.map((n) => n.y + n.h))
    const pad = 60
    const w = maxX - minX + pad * 2
    const h = maxY - minY + pad * 2
    const zoom = Math.max(
      ZOOM_MIN,
      Math.min(ZOOM_MAX, Math.min((rect?.width ?? 800) / w, (rect?.height ?? 600) / h))
    )
    setView({ zoom, x: (rect?.width ?? 800) / 2 - (minX + (maxX - minX) / 2) * zoom, y: (rect?.height ?? 600) / 2 - (minY + (maxY - minY) / 2) * zoom })
  }

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    const paths = droppedFilePaths(event.dataTransfer)
    if (!paths.length) return
    event.preventDefault()
    event.stopPropagation()
    const at = toWorld(event.clientX, event.clientY)
    const fps = useEditor.getState().project.fps
    void (async () => {
      const raw = await window.desktop.importMediaPaths(paths, fps)
      if (raw.assets.length) useEditor.getState().addAssets(raw.assets)
      let offset = 0
      raw.assets
        .filter((asset) => asset.kind === 'image')
        .forEach((asset) => {
          addImageNode(
            window.desktop.toMediaUrl(asset.proxyPath ?? asset.path),
            at.x + offset,
            at.y,
            asset.proxyPath ?? asset.path
          )
          offset += 360
        })
    })()
  }

  return (
    // data-undo-domain：在画布里按 Ctrl+Z 撤销的是画布上的编辑（见 canvasStore 的 canvasUndo），不穿透到时间线
    <div className="icv" data-undo-domain="canvas">
      <div className="icv-toolbar">
        {/* 图像节点是唯一的生成单元：空节点 = 文生图的起点，选中后在下方卡片写提示词 */}
        <button
          type="button"
          className="btn"
          title="新建空图像节点：选中它、在下方卡片写提示词就能生成"
          onClick={() => addImageNode('', -view.x / view.zoom + 80, -view.y / view.zoom + 80)}
        >
          图像节点
        </button>
        <button type="button" className="btn" onClick={() => addNote(-view.x / view.zoom + 420, -view.y / view.zoom + 80)}>
          便签
        </button>
        {/* 原「AI 视频」窗口：视频节点接首帧 / 尾帧 / 参考图，云端生视频 */}
        <button
          type="button"
          className="btn"
          title="新建视频节点：左边接首帧 / 尾帧 / 参考图（都可选），在下方卡片里选模型、写描述（云端模型，或本机显卡下载好的 Wan / HunyuanVideo）"
          onClick={() => {
            const at = viewportOrigin(760, 80)
            addVideoNode(at.x, at.y)
          }}
        >
          视频节点
        </button>
        {/* 原「AI 故事板」窗口：剧本节点 + 角色 / 场景 / 分镜节点 */}
        <button
          type="button"
          className="btn"
          title={
            hasStory
              ? '画布上已经有故事板了：点一下定位过去'
              : '新建故事板：原文拆解成角色、场景、分镜，逐镜出图，排到时间线'
          }
          onClick={() => {
            const at = viewportOrigin(80, 80)
            addStoryboard(at.x, at.y)
          }}
        >
          故事板
        </button>
        <span className="icv-gap" />
        <button
          type="button"
          className={`btn${jobsOpen ? ' is-on' : ''}`}
          title="所有生视频任务（画布发起的、AI 对话发起的）：进度、成片、失败了接着取"
          onClick={() => setJobsOpen(!jobsOpen)}
        >
          视频任务{runningJobs ? `（${runningJobs} 在跑）` : ''}
        </button>
        {/* 视图控制全在这一行：原来画布右下角还浮着一块同样的控件，挡图又重复 */}
        <button type="button" className="btn" title="缩小" aria-label="缩小" onClick={() => zoomBy(1 / 1.25)}>
          −
        </button>
        <button type="button" className="btn" title="点一下回到 100%" onClick={() => setView({ ...view, zoom: 1 })}>
          {Math.round(view.zoom * 100)}%
        </button>
        <button type="button" className="btn" title="放大" aria-label="放大" onClick={() => zoomBy(1.25)}>
          ＋
        </button>
        <button type="button" className="btn" title="缩放到能看全所有节点" onClick={fitView}>
          适配
        </button>
        <button type="button" className="btn" onClick={() => void clearCanvas()} disabled={!nodes.length}>
          清空
        </button>
        {onClose || onDock || onFloat ? <span className="icv-sep" /> : null}
        {mode === 'float' && onDock ? (
          <button type="button" className="btn" onClick={onDock}>
            停靠
          </button>
        ) : null}
        {mode === 'docked' && onFloat ? (
          <button type="button" className="btn" onClick={onFloat}>
            弹出
          </button>
        ) : null}
        {onClose ? (
          <button type="button" className="btn" onClick={onClose}>
            关闭
          </button>
        ) : null}
      </div>
      <div className="icv-body">
        <div
          ref={rootRef}
          className="icv-stage"
          onWheel={onWheel}
          onPointerDown={beginPan}
          onDragOver={(event) => event.preventDefault()}
          onDrop={onDrop}
          onDoubleClick={(event) => {
            // 端口画在节点外面，双击它不算「双击空白」，否则会在端口上冒出一个新节点
            if ((event.target as HTMLElement).closest('.icv-node, .icv-port')) return
            const at = toWorld(event.clientX, event.clientY)
            // 双击空白建空图像节点：这是「我想生成点东西」的最短路径
            addImageNode('', at.x, at.y)
          }}
          onContextMenu={(event) => {
            event.preventDefault()
            const at = toWorld(event.clientX, event.clientY)
            const rect = rootRef.current?.getBoundingClientRect()
            // 点在节点上 → 节点菜单；点在空白处 → 画布菜单。
            // 端口画在节点外面，右键它也该算这个节点（否则会弹出画布菜单，很莫名）
            const onNode = (event.target as HTMLElement).closest('.icv-node') as HTMLElement | null
            const onPort = (event.target as HTMLElement).closest('.icv-port') as HTMLElement | null
            const nodeId = onNode?.dataset.nodeId ?? onPort?.dataset.nodeId
            if (nodeId) select(nodeId)
            setMenu({
              x: event.clientX - (rect?.left ?? 0),
              y: event.clientY - (rect?.top ?? 0),
              wx: at.x,
              wy: at.y,
              nodeId
            })
          }}
        >
          {/* 网格背景：跟随视口平移/缩放（两层点阵，粗线每 5 格） */}
          <div
            className="icv-grid"
            style={{
              backgroundSize: `${24 * view.zoom}px ${24 * view.zoom}px, ${24 * view.zoom}px ${24 * view.zoom}px, ${120 * view.zoom
                }px ${120 * view.zoom}px, ${120 * view.zoom}px ${120 * view.zoom}px`,
              backgroundPosition: `${view.x}px ${view.y}px`
            }}
          />
          <div
            /* 正在从输出口拖线时把所有输入口点亮：多槽之后「能往哪儿放」必须一眼看见 */
            className={`icv-world${linking?.mode === 'out' ? ' is-linking' : ''}`}
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
          >
            {marquee ? (
              <div
                className="icv-marquee"
                style={{
                  left: Math.min(marquee.x0, marquee.x1),
                  top: Math.min(marquee.y0, marquee.y1),
                  width: Math.abs(marquee.x1 - marquee.x0),
                  height: Math.abs(marquee.y1 - marquee.y0)
                }}
              />
            ) : null}
            <svg className="icv-edges" width={1} height={1}>
              {/**
               * 接线：**逐槽**画。一个节点可以同时接「控制图」和「输入图」，
               * 所以每条线的终点要落在它自己那个端口上，不能都指向节点中线 ——
               * 都指中线的话两条线重叠，根本看不出哪张图进了哪个通道。
               * 颜色也按槽分（输入青 / 控制琥珀 / 风格紫），对应引擎的三条通道。
               */}
              {nodes.flatMap((node) =>
                linkedSlotsOf(node).map(({ slot, sourceId }) => {
                  const src = nodes.find((item) => item.id === sourceId)
                  if (!src) return null
                  const x1 = src.x + src.w
                  const y1 = src.y + src.h / 2
                  const x2 = node.x
                  const y2 = node.y + node.h * slotAnchorRatio(node.kind, slot.id)
                  const mx = (x1 + x2) / 2
                  const d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
                  return (
                    // 多输入口（分镜的出场角色）一个口上好几条线：key 带上源节点
                    <g key={`${node.id}:${slot.id}:${sourceId}`} className={`icv-edge icv-edge--${slot.id}`}>
                      {/**
                       * 命中用的粗透明线。2px 的曲线用鼠标根本点不中，
                       * 所以底下铺一条 16px 宽、只在笔画上响应的透明线当点击区。
                       */}
                      <path className="icv-edge__hit" d={d} onClick={() => detachLink(node.id, slot.id, sourceId)}>
                        <title>{`${CANVAS_NODE_SPECS[src.kind].label} → ${CANVAS_NODE_SPECS[node.kind].label}·${slot.label}（点一下断开）`}</title>
                      </path>
                      <path className="icv-edge__line" d={d} />
                    </g>
                  )
                })
              )}
              {/**
               * 溯源线：这张图是哪个节点生成的（比如蒙版节点产出的那个图像节点）。
               * 画成很淡的虚线、不可点 —— 它不是接线，跟执行没关系，只是「哪来的」。
               * 已经有接线的那一对就不重复画。
               */}
              {nodes
                .filter(
                  (node) =>
                    node.sourceId && !linkedSlotsOf(node).some((link) => link.sourceId === node.sourceId)
                )
                .map((node) => {
                  const src = nodes.find((item) => item.id === node.sourceId)
                  if (!src) return null
                  const x1 = src.x + src.w
                  const y1 = src.y + src.h / 2
                  const x2 = node.x
                  const y2 = node.y + node.h / 2
                  const mx = (x1 + x2) / 2
                  return (
                    <path
                      key={`from:${node.id}`}
                      className="icv-edge__from"
                      d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                    >
                      <title>{`由${CANVAS_NODE_SPECS[src.kind].label}节点生成（出处，不是接线）`}</title>
                    </path>
                  )
                })}
              {/* 正在拖的接线：跟手的虚线，松手才真的接上 */}
              {linking ? (
                <path
                  d={`M ${linking.from.x} ${linking.from.y} C ${(linking.from.x + linking.to.x) / 2} ${linking.from.y}, ${(linking.from.x + linking.to.x) / 2
                    } ${linking.to.y}, ${linking.to.x} ${linking.to.y}`}
                  fill="none"
                  stroke="rgba(37,244,238,0.9)"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                />
              ) : null}
            </svg>
            {nodes.map((node) => {
              const history = node.history ?? []
              const historyIndex = node.historyIndex ?? history.length - 1
              const dotWindow = dotWindowFor(historyIndex, history.length, node.w)
              const spec = CANVAS_NODE_SPECS[node.kind]
              const missing = missingSlotsOf(node)
              return (
                <Fragment key={node.id}>
                  <div
                    className={`icv-node icv-node--${node.kind}${selectedId === node.id ? ' is-on' : ''}${node.status === 'running' ? ' is-running' : node.status === 'error' ? ' has-error' : ''
                      }`}
                    title={node.error ? `上次失败：${node.error}` : undefined}
                    style={{ left: node.x, top: node.y, width: node.w, height: node.h }}
                    data-node-id={node.id}
                    onPointerDown={(event) => beginNodeDrag(event, node)}
                    onPointerEnter={() => setHoverId(node.id)}
                    onPointerLeave={() => setHoverId((prev) => (prev === node.id ? null : prev))}
                  >
                    {node.kind === 'mask' ? (
                      <MaskNodeBody node={node} />
                    ) : node.kind === 'crop' && (!node.imageUrl || node.params?.cropEdit) && node.status !== 'running' ? (
                      <CropNodeBody node={node} />
                    ) : node.kind === 'video' ? (
                      <VideoNodeBody node={node} />
                    ) : node.kind === 'sbScript' ? (
                      <StoryScriptBody />
                    ) : node.kind === 'sbCharacter' || node.kind === 'sbScene' ? (
                      <StoryAssetBody node={node} onImageLoad={(w, h) => fitToImage(node.id, w, h)} />
                    ) : node.kind === 'sbShot' ? (
                      <StoryShotBody node={node} onImageLoad={(w, h) => fitToImage(node.id, w, h)} />
                    ) : node.kind !== 'note' ? (
                      /* 节点就是纯展示：图像 + 状态；参数一律在下方卡片编辑 */
                      <div className="icv-node__image">
                        {/**
                         * 生成中优先显示采样预览帧 —— 让人看着画面在成形，而不是盯一根进度条。
                         * 预览帧是 latent 投影出来的小图（几十像素），所以放大显示时
                         * 用 is-preview 关掉插值平滑，看起来才像「还没画完」而不是「糊了」。
                         * 不调 fitToImage：预览的尺寸不代表成品尺寸，不能拿它改节点比例。
                         */}
                        {node.status === 'running' && node.previewUrl ? (
                          <img className="is-preview" src={node.previewUrl} alt="" draggable={false} />
                        ) : node.imageUrl ? (
                          <img
                            src={node.imageUrl}
                            alt=""
                            draggable={false}
                            // 图一加载出来就把节点调成同样的长宽比，否则 768×1024 的图会在方节点里上下留黑边
                            onLoad={(event) =>
                              fitToImage(node.id, event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)
                            }
                          />
                        ) : (
                          <span className="icv-node__empty">
                            {node.kind === 'crop'
                              ? '裁剪节点 · 在节点下方选比例、大小、位置后点「裁剪」'
                              : node.kind === 'upscale'
                              ? `放大节点 · 选中后在卡片里选倍率并点「放大 ${node.params?.factor ?? 2}×」`
                              : node.kind === 'redraw'
                                ? '重绘节点 · 写提示词后整张重画上游那张图'
                                : node.kind === 'lora'
                                  ? 'LoRA 节点 · 在卡片里选 LoRA 文件并写提示词'
                                  : node.kind === 'style'
                                    ? '风格节点 · 以上游那张图为风格参考生成'
                                    : node.kind === 'preprocess'
                                      ? '线稿/边缘节点 · 在卡片里选方式后点「提取」'
                                      : node.kind === 'control'
                                        ? '构图控制节点 · 以上游那张控制图约束构图生成'
                                        : '空图像节点 · 选中后在下方卡片写提示词并生成'}
                          </span>
                        )}
                      </div>
                    ) : (
                      /* 便签 */
                      <div className="icv-node__brief">
                        {node.text?.trim() ? node.text.trim().slice(0, 90) : '（空便签，选中后在下方卡片写内容）'}
                        {node.text && node.text.length > 90 ? '…' : ''}
                      </div>
                    )}
                    {/* 必填的槽还空着就在画布上直接标红，并点名是哪个槽，不用等到点生成才报 */}
                    {missing.length ? (
                      <span className="icv-node__needin">
                        缺{missing.map((slot) => `「${slot.label}」`).join('')} ·
                        把图像节点的输出口拖到左边对应的口上
                      </span>
                    ) : null}
                    {/* 这个节点自己的模型和参数（LoRA / 倍率 / 线稿方式 / 强度 / 笔刷） */}
                    {selectedId === node.id || hoverId === node.id ? <NodeControls node={node} /> : null}
                    <i className="icv-node__resize" onPointerDown={(event) => beginResize(event, node)} />
                  </div>
                  {/**
                   * 端口层。**画在节点外面**，和历史轮播条一样 ——
                   * 节点自己是 overflow:hidden，放里面圆点会被切掉一半，槽名整条都看不见。
                   *
                   * 这一层本身 pointer-events:none（不然会挡住节点的拖拽和画布平移），
                   * 只有端口自己收事件。端口带 data-node-id / data-slot：松手时的命中测试
                   * 靠它认节点和槽，因为端口已经不是节点的子元素了。
                   */}
                  {node.kind !== 'note' ? (
                    <div
                      className="icv-ports"
                      style={{ left: node.x, top: node.y, width: node.w, height: node.h }}
                    >
                      {spec.slots.map((slot) => {
                        const linkedTo = slot.multi ? undefined : node.inputs?.[slot.id]
                        const multiCount = slot.multi ? node.multi?.[slot.id]?.length ?? 0 : 0
                        const upstream = linkedTo ? nodes.find((item) => item.id === linkedTo) : undefined
                        const accepts = slot.accepts?.map((kind) => CANVAS_NODE_SPECS[kind].label).join(' / ')
                        return (
                          <i
                            key={slot.id}
                            className={`icv-port icv-port--in icv-port--${slot.id}${linkedTo || multiCount ? ' is-linked' : slot.required ? ' is-required' : ''}`}
                            style={{ top: `${slotAnchorRatio(node.kind, slot.id) * 100}%` }}
                            data-node-id={node.id}
                            data-slot={slot.id}
                            title={
                              slot.multi
                                ? `${slot.label}：接了 ${multiCount} 个${accepts ? `${accepts}节点` : ''}（再拖一条线进来就多一个；点连线断开那一个）`
                                : upstream
                                  ? `${slot.label}：接的是${CANVAS_NODE_SPECS[upstream.kind].label}节点（从这里拖出来可以改接或拔掉）`
                                  : `${slot.label}${slot.required ? '（必填）' : '（可选）'}${accepts ? `，只接${accepts}节点` : ''}：从这里拖出去找一个源节点，或者把源节点的输出口拖过来`
                            }
                            onPointerDown={(event) => beginLink(event, 'in', node.id, slot.id)}
                          >
                            {/* 槽名写在口的左边：多个输入时光看圆点分不清哪个是控制图 */}
                            <em className="icv-port__tag">{slot.label}</em>
                          </i>
                        )
                      })}
                      {spec.canBeSource ? (
                        <i
                          className="icv-port icv-port--out"
                          data-node-id={node.id}
                          title="拖到另一个节点（或它的某个输入口）上，把这张图接成它的输入"
                          onPointerDown={(event) => beginLink(event, 'out', node.id)}
                        />
                      ) : null}
                    </div>
                  ) : null}
                  {/**
                   * 出图历史的轮播条，**挂在节点外面** —— 节点自己是 overflow:hidden，
                   * 放里面会被裁掉。结果写回节点后上一张不能就这么没了：
                   * 摇了七八张才挑中一张，这排点就是回头找它的地方。
                   * 只有两版以上才出现，一版时没什么可切的。
                   */}
                  {history.length > 1 ? (
                    <div
                      className="icv-film"
                      style={{ left: node.x, top: node.y + node.h + 6, width: node.w }}
                      // 别让它触发节点拖拽和画布平移
                      onPointerDown={(event) => event.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="icv-film__nav"
                        title="上一版"
                        aria-label="上一版"
                        disabled={historyIndex <= 0}
                        onClick={() => showHistory(node.id, historyIndex - 1)}
                      >
                        ‹
                      </button>
                      <div className="icv-film__dots">
                        {/**
                         * 只渲染当前位置附近的一窗口。
                         *
                         * 点的命中区放大到 18px 后，节点宽 320px 大概只排得下 9 个；
                         * 历史上限 20 版，全列出来必然换行，而换行会把这条卡片撑高
                         * （用户要求高度不变）。所以取以当前版为中心的一窗口，
                         * 两端用 … 表示还有别的，具体第几版由右边的 n/m 说清楚。
                         */}
                        {dotWindow.start > 0 ? <span className="icv-film__more">…</span> : null}
                        {history.slice(dotWindow.start, dotWindow.end).map((version, offset) => {
                          const index = dotWindow.start + offset
                          return (
                            <button
                              key={version.at}
                              type="button"
                              className={index === historyIndex ? 'is-on' : ''}
                              title={version.label ? `第 ${index + 1} 版：${version.label}` : `第 ${index + 1} 版`}
                              aria-label={`切到第 ${index + 1} 版`}
                              aria-current={index === historyIndex}
                              onClick={() => showHistory(node.id, index)}
                            />
                          )
                        })}
                        {dotWindow.end < history.length ? <span className="icv-film__more">…</span> : null}
                      </div>
                      <button
                        type="button"
                        className="icv-film__nav"
                        title="下一版"
                        aria-label="下一版"
                        disabled={historyIndex >= history.length - 1}
                        onClick={() => showHistory(node.id, historyIndex + 1)}
                      >
                        ›
                      </button>
                      <em>
                        {historyIndex + 1}/{history.length}
                      </em>
                    </div>
                  ) : null}
                </Fragment>
              )
            })}
          </div>
          {/* 迷你地图：▢=节点，方框=当前视口；点/拖地图即跳到对应位置 */}
          {nodes.length ? (
            <div
              ref={minimapRef}
              className="icv-minimap"
              title="迷你地图：点击或拖动可跳转视图"
              onPointerDown={(event) => {
                const el = event.currentTarget
                const jump = (clientX: number, clientY: number): void => {
                  const rect = el.getBoundingClientRect()
                  const stage = rootRef.current?.getBoundingClientRect()
                  const metrics = minimapMetrics()
                  if (!stage || !metrics) return
                  const { bounds, scale } = metrics
                  // clientLeft/Top = 边框宽度：子节点是相对内容区定位的，命中测试也得从内容区算
                  const wx = bounds.x + (clientX - rect.left - el.clientLeft) / scale
                  const wy = bounds.y + (clientY - rect.top - el.clientTop) / scale
                  setView({
                    zoom: view.zoom,
                    x: stage.width / 2 - wx * view.zoom,
                    y: stage.height / 2 - wy * view.zoom
                  })
                }
                event.preventDefault()
                // 不让它冒到 .icv-stage 的 beginPan：两套拖拽同时改视口就会来回闪
                event.stopPropagation()
                jump(event.clientX, event.clientY)
                // 指针捕获：拖出地图范围后事件还回到这个元素，松手一定收得到
                try {
                  el.setPointerCapture(event.pointerId)
                } catch {
                  /* 某些环境没有指针捕获，退回 window 监听即可 */
                }
                const move = (moveEvent: globalThis.PointerEvent): void => jump(moveEvent.clientX, moveEvent.clientY)
                const up = (): void => {
                  try {
                    el.releasePointerCapture(event.pointerId)
                  } catch {
                    /* 已经释放就无所谓 */
                  }
                  window.removeEventListener('pointermove', move)
                  window.removeEventListener('pointerup', up)
                }
                window.addEventListener('pointermove', move)
                window.addEventListener('pointerup', up)
              }}
            >
              {(() => {
                const stage = rootRef.current?.getBoundingClientRect()
                const metrics = minimapMetrics()
                if (!metrics || !stage) return null
                const { bounds, scale } = metrics
                return (
                  <>
                    {nodes.map((node) => (
                      <i
                        key={node.id}
                        className={node.id === selectedId ? 'is-on' : ''}
                        style={{
                          left: (node.x - bounds.x) * scale,
                          top: (node.y - bounds.y) * scale,
                          width: Math.max(3, node.w * scale),
                          height: Math.max(3, node.h * scale)
                        }}
                      />
                    ))}
                    <b
                      style={{
                        left: (-view.x / view.zoom - bounds.x) * scale,
                        top: (-view.y / view.zoom - bounds.y) * scale,
                        width: (stage.width / view.zoom) * scale,
                        height: (stage.height / view.zoom) * scale
                      }}
                    />
                  </>
                )
              })()}
            </div>
          ) : null
          }
          {/* 节点/画布的右键菜单 */}
          {
            menu ? (
              <div className="icv-menu" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()}>
                {menu.nodeId ? (
                  <>
                    {(() => {
                      const target = nodes.find((item) => item.id === menu.nodeId)
                      // 故事板节点是故事板数据的镜像，不能复制（多一镜去剧本节点上「新增分镜」）
                      if (!target || isStoryKind(target.kind)) return null
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            duplicateNode(menu.nodeId as string)
                            setMenu(null)
                          }}
                        >
                          复制节点
                        </button>
                      )
                    })()}
                    {(() => {
                      /** 故事板节点自己的动作：出图走故事板（一致性锚点、seed、抽卡都按故事板的规则） */
                      const target = nodes.find((item) => item.id === menu.nodeId)
                      if (!target || !isStoryKind(target.kind)) return null
                      const story = useStoryboard.getState()
                      if (target.kind === 'sbScript') {
                        return (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                void story.generateAll()
                                setMenu(null)
                              }}
                            >
                              全部生成（逐镜出图）
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenu(null)
                                void story.layoutToTimeline().then((message) => useEditor.getState().setStatus(message))
                              }}
                            >
                              排到时间线
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                relayoutStoryboard()
                                setMenu(null)
                              }}
                            >
                              整理故事板布局
                            </button>
                          </>
                        )
                      }
                      const refId = target.refId
                      if (!refId) return null
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            if (target.kind === 'sbShot') void story.generateShot(refId)
                            else if (target.kind === 'sbCharacter') void story.generateCharacterSheet(refId)
                            else void story.generateScenePlate(refId)
                            setMenu(null)
                          }}
                        >
                          {target.kind === 'sbShot' ? '生成这一镜' : target.kind === 'sbCharacter' ? '出定妆图' : '出定调图'}
                        </button>
                      )
                    })()}
                    {/**
                   * 加工动作都**派生新节点**，入口就放在节点菜单里。
                   * 放在下方卡片上的话，点一下画布上凭空多出个节点，
                   * 看不出它是从哪张图来的 —— 节点图的意义就没了。
                   */}
                    {(() => {
                      const target = nodes.find((item) => item.id === menu.nodeId)
                      /**
                       * 只要这个节点**能当输入**就允许派生，不要求它现在已经有图 ——
                       * 否则「图像 → 线稿 → 构图控制」这条链必须先跑完线稿才建得出下游，
                       * 等于不能先搭管线。真正需要图是执行的时候，那里会给出可行动的报错。
                       */
                      if (!target || !CANVAS_NODE_SPECS[target.kind].canBeSource) return null
                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const created = addUpscaleNode(menu.nodeId as string)
                              if (!created) uiFail('canvas', '这张图没有源文件，建不了放大节点')
                              setMenu(null)
                            }}
                          >
                            ⤢ 新建放大节点
                          </button>
                          <button
                            type="button"
                            title="按比例（16:9 / 9:16 / 1:1…）、大小、位置裁这张图，结果进素材库"
                            onClick={() => {
                              const created = addDerivedNode('crop', menu.nodeId as string)
                              if (!created) uiFail('canvas', '这张图没有源文件，建不了裁剪节点')
                              setMenu(null)
                            }}
                          >
                            ✂ 新建裁剪节点
                          </button>
                          {/* 蒙版是例外：要在底图上涂抹，没有图连界面都画不出来，所以仍要求先有图 */}
                          {target.kind === 'image' && target.imagePath ? (
                            <button
                              type="button"
                              onClick={() => {
                                const created = addMaskNode(menu.nodeId as string)
                                if (!created) uiFail('canvas', '这张图没有源文件，建不了蒙版节点')
                                setMenu(null)
                              }}
                            >
                              ✎ 新建蒙版节点（局部重绘）
                            </button>
                          ) : null}
                          <button
                            type="button"
                            title="整张重绘：原图留在这里不动，变体落在新节点里"
                            onClick={() => {
                              const created = addDerivedNode('redraw', menu.nodeId as string)
                              if (!created) uiFail('canvas', '这张图没有源文件，建不了重绘节点')
                              setMenu(null)
                            }}
                          >
                            ↻ 新建重绘节点
                          </button>
                          <button
                            type="button"
                            title="挂一个 LoRA 再生成（引擎会在提示词里注入 <lora:名:权重>）"
                            onClick={() => {
                              const created = addDerivedNode('lora', menu.nodeId as string)
                              if (!created) uiFail('canvas', '这张图没有源文件，建不了 LoRA 节点')
                              setMenu(null)
                            }}
                          >
                            ◈ 新建 LoRA 节点
                          </button>
                          <button
                            type="button"
                            title="拿这张图当风格参考生成新图（IP-Adapter，只支持 SD1.5 / SDXL 系主模型，缺的配套在节点上一键下载）"
                            onClick={() => {
                              const created = addDerivedNode('style', menu.nodeId as string)
                              if (!created) uiFail('canvas', '这张图没有源文件，建不了风格节点')
                              setMenu(null)
                            }}
                          >
                            ✦ 新建风格统一节点
                          </button>
                          <button
                            type="button"
                            title="提线稿 / 软边缘 / 线框（纯 ffmpeg 滤镜，不需要模型），或深度图（Depth Anything，26MB）"
                            onClick={() => {
                              const created = addDerivedNode('preprocess', menu.nodeId as string)
                              if (!created) uiFail('canvas', '这张图没有源文件，建不了预处理节点')
                              setMenu(null)
                            }}
                          >
                            ⌗ 新建线稿/边缘节点
                          </button>
                          <button
                            type="button"
                            title="拿这张图当构图控制图生成（ControlNet，只支持 SD1.5 系主模型；ControlNet 在节点上一键下载）"
                            onClick={() => {
                              const created = addDerivedNode('control', menu.nodeId as string)
                              if (!created) uiFail('canvas', '这张图没有源文件，建不了构图控制节点')
                              setMenu(null)
                            }}
                          >
                            ⊞ 新建构图控制节点
                          </button>
                          <button
                            type="button"
                            title="在右边建一个视频节点，这张图接进首帧（在视频节点上选模型确认后再生成：云端按秒计费，本机显卡不花钱）"
                            onClick={() => {
                              videoFrom(target)
                              setMenu(null)
                            }}
                          >
                            ▶ 新建视频节点（这张图当首帧）
                          </button>
                        </>
                      )
                    })()}
                    {/* 便签和放大节点不走出图，菜单里也别给它们「生成」 */}
                    {(() => {
                      const target = nodes.find((item) => item.id === menu.nodeId)
                      if (!target || !CANVAS_GEN_KINDS.includes(target.kind)) return null
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            void generate(menu.nodeId as string)
                            setMenu(null)
                          }}
                        >
                          生成 / 重绘
                        </button>
                      )
                    })()}
                    {(() => {
                      /**
                       * 保存为资产：出的图默认在工程缓存「AI图像」里，清缓存会没；
                       * 存成资产就复制到资产目录，节点改指向资产那份。
                       */
                      const target = nodes.find((item) => item.id === menu.nodeId)
                      if (!target?.imagePath) return null
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setMenu(null)
                            const node = target
                            const oldPath = node.imagePath as string
                            const story = isStoryKind(node.kind) && node.refId ? useStoryboard.getState() : null
                            void saveFileAsAsset(
                              oldPath,
                              story ? 'storyboard' : 'aiImage',
                              node.text?.trim().slice(0, 24) || undefined
                            )
                              .then((result) => {
                                if (!result.ok) {
                                  uiFail('canvas', `保存为资产失败：${result.message}`)
                                  return
                                }
                                if (result.path !== oldPath) {
                                  /**
                                   * 故事板节点的图以故事板为准：改故事板里的路径，同步会把节点上的镜像换过来。
                                   * 只改节点的话，下一次同步又会把它换回缓存里那份。
                                   */
                                  if (story && node.refId) {
                                    if (node.kind === 'sbShot') {
                                      const shot = story.shots.find((item) => item.id === node.refId)
                                      story.updateShot(node.refId, {
                                        imagePath: result.path,
                                        candidates: shot?.candidates?.map((item) => (item === oldPath ? result.path : item))
                                      })
                                    } else if (node.kind === 'sbCharacter') {
                                      story.updateCharacter(node.refId, { sheetPath: result.path })
                                    } else if (node.kind === 'sbScene') {
                                      story.updateScene(node.refId, { platePath: result.path })
                                    }
                                  } else {
                                    const url = window.desktop.toMediaUrl(result.path)
                                    updateNode(node.id, {
                                      imagePath: result.path,
                                      imageUrl: url,
                                      history: node.history?.map((item) =>
                                        item.path === oldPath ? { ...item, path: result.path, url } : item
                                      )
                                    })
                                  }
                                }
                                useEditor.getState().setStatus(result.message)
                              })
                              .catch((error: unknown) => uiFail('canvas', '保存为资产失败', error))
                          }}
                        >
                          保存为资产
                        </button>
                      )
                    })()}
                    <button
                      type="button"
                      onClick={() => {
                        const node = nodes.find((item) => item.id === menu.nodeId)
                        if (node) addNote(node.x, node.y + node.h + 12)
                        setMenu(null)
                      }}
                    >
                      在下方加便签
                    </button>
                    {(() => {
                      const target = nodes.find((item) => item.id === menu.nodeId)
                      // 剧本节点 = 整个故事板：删之前确认（分镜图会一起删）
                      if (target?.kind === 'sbScript') {
                        return (
                          <button
                            type="button"
                            className="is-danger"
                            onClick={() => {
                              setMenu(null)
                              void confirmRemoveStoryboard().then((ok) => {
                                if (ok) removeStoryboard()
                              })
                            }}
                          >
                            删除故事板
                          </button>
                        )
                      }
                      return (
                        <button
                          type="button"
                          className="is-danger"
                          title={
                            target && isStoryKind(target.kind)
                              ? '从故事板里删掉它（分镜连图一起删）'
                              : undefined
                          }
                          onClick={() => {
                            removeNode(menu.nodeId as string)
                            setMenu(null)
                          }}
                        >
                          {target?.kind === 'sbShot' ? '删除这一镜' : target && isStoryKind(target.kind) ? '从故事板删除' : '删除节点'}
                        </button>
                      )
                    })()}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        addImageNode('', menu.wx, menu.wy)
                        setMenu(null)
                      }}
                    >
                      新建图像节点
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        addNote(menu.wx, menu.wy)
                        setMenu(null)
                      }}
                    >
                      新建注释节点
                    </button>
                    <button
                      type="button"
                      title="生视频（云端或本机显卡）：左边接首帧 / 尾帧 / 参考图（都可选）"
                      onClick={() => {
                        addVideoNode(menu.wx, menu.wy)
                        setMenu(null)
                      }}
                    >
                      新建视频节点
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        addStoryboard(menu.wx, menu.wy)
                        setMenu(null)
                      }}
                    >
                      {hasStory ? '定位到故事板' : '新建故事板'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void dropImages()
                        setMenu(null)
                      }}
                    >
                      导入图片…
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        fitView()
                        setMenu(null)
                      }}
                    >
                      适配全部节点
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenu(null)
                        void clearCanvas()
                      }}
                    >
                      清空画布
                    </button>
                  </>
                )}
              </div>
            ) : null
          }
          {/* 缩放控件已经搬到顶部工具条，这里不再浮一块重复的挡着画面 */}
          {
            !nodes.length ? (
              <div className="icv-hint">
                双击空白新建图像节点 · 工具条「视频节点」云端生视频 ·「故事板」把原文拆成分镜 · 滚轮缩放 · 拖入图片文件 · 拖拽空白平移
              </div>
            ) : null
          }
        </div>
        {/* 多选工具条：框选（Shift+拖拽）或加选后出现 */}
        {selectedIds.length > 1 ? (
          <div className="icv-sel-bar">
            <span>已选 {selectedIds.length} 个</span>
            <button
              type="button"
              // 只对能出图的节点动手，别给便签/放大节点刷一堆「不能生成」的报错；视频节点按秒计费，不在批量里
              onClick={() => generateMany(selectedIds)}
              title="逐个生成选中的出图类节点（图像 / 蒙版 / 重绘 / LoRA / 风格，以及故事板的分镜 / 角色 / 场景）。视频节点按秒计费，要一个个点"
            >
              生成
            </button>
            <button type="button" onClick={() => selectedIds.forEach((id) => duplicateNode(id))}>
              复制
            </button>
            <button
              type="button"
              className="is-danger"
              onClick={() => {
                void (async () => {
                  const ids = [...selectedIds]
                  const withScript = nodes.some((node) => ids.includes(node.id) && node.kind === 'sbScript')
                  // 选中里有剧本节点 = 连整个故事板一起删：先确认；不删故事板的话剧本节点留着
                  const dropStory = withScript ? await confirmRemoveStoryboard() : false
                  for (const id of ids) {
                    const node = useCanvas.getState().nodes.find((item) => item.id === id)
                    if (!node || (node.kind === 'sbScript' && !dropStory)) continue
                    removeNode(id)
                  }
                  clearSelection()
                })()
              }}
            >
              删除
            </button>
            <button
              type="button"
              onClick={() => {
                const picked = nodes.filter((node) => selectedIds.includes(node.id))
                if (!picked.length) return
                const minX = Math.min(...picked.map((node) => node.x))
                const minY = Math.min(...picked.map((node) => node.y))
                const maxX = Math.max(...picked.map((node) => node.x + node.w))
                const maxY = Math.max(...picked.map((node) => node.y + node.h))
                const rect = rootRef.current?.getBoundingClientRect()
                const zoom = Math.max(
                  ZOOM_MIN,
                  Math.min(ZOOM_MAX, Math.min((rect?.width ?? 800) / (maxX - minX + 120), (rect?.height ?? 600) / (maxY - minY + 120)))
                )
                setView({
                  zoom,
                  x: (rect?.width ?? 800) / 2 - ((minX + maxX) / 2) * zoom,
                  y: (rect?.height ?? 600) / 2 - ((minY + maxY) / 2) * zoom
                })
              }}
            >
              适配所选
            </button>
            <button type="button" onClick={clearSelection}>
              取消选择
            </button>
          </div>
        ) : null}
        {/* 底部中间的提示词/参数卡片（选中节点时展开） */}
        <InfiniteCanvasPanel />
        {/* 视频任务抽屉（原「AI 视频」窗口右边那列任务表） */}
        {jobsOpen ? (
          <div className="icv-jobs" onPointerDown={(event) => event.stopPropagation()}>
            <div className="icv-jobs__head">
              <strong>视频任务</strong>
              <button type="button" className="btn" onClick={() => setJobsOpen(false)}>
                收起
              </button>
            </div>
            <VideoJobList
              onLocate={(nodeId) => {
                select(nodeId)
                useCanvas.getState().revealNodes([nodeId])
              }}
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}
