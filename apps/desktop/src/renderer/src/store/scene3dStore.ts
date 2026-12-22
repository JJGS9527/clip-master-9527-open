import type { Scene3d } from '@kb/project-schema'
import { create } from 'zustand'
import { persistRead, persistWrite, storeAction, trackedSet } from '../lib/storeLog'

/**
 * 3D合成页的界面状态（不进工程、不进撤销）。
 *
 * 工程里的东西（节点图、子时间线）都在 editor store；这里只放「现在在哪一页、看的是哪个 3D合成、
 * 选中了哪些节点、播放头在片段内第几帧」，以及拖动中的草稿和各栏宽度这类界面偏好。
 */

export type WorkspacePage = 'edit' | 'scene3d'

/** 正在编辑的 3D合成：带 scene3d 的那条子时间线，加上从哪个宿主片段进来的（找不到了也不要紧） */
export type Scene3dTarget = { childTimelineId: string; hostClipId: string | null }

/** 节点区的平移缩放：屏幕坐标 = 节点坐标 × zoom + (x, y) */
export type NodeView = { x: number; y: number; zoom: number }

/**
 * 拖动中的节点图（拖数值、拖操纵器、G/R/S、拖关键帧）。
 *
 * 拖动的每一下都写进工程的话：剪辑页的时间线 / 属性面板每秒跟着重渲染几十次，撤销栈也要靠合并窗口兜着。
 * 所以拖动时只改这份草稿（3D 页的画面都认它），松手才把结果写进工程，算一步撤销。
 */
export type Scene3dDraft = { timelineId: string; graph: Scene3d }

type Prefs = {
  outputVisible: boolean
  /** 输出画面那一栏的宽度（px） */
  outputWidth: number
  /** 关键帧时间线展开时节点区占底部的比例（0.2–0.8，默认一半） */
  keyframesRatio: number
  keyframesFilter: 'selected' | 'all'
  /** 自动关键帧：改参数时没有关键帧也自动记一帧 */
  autoKey: boolean
  libraryWidth: number
  propsWidth: number
  /** 下面节点区的高度（px） */
  nodeHeight: number
  /** 视口里操纵器的模式 */
  gizmoMode: 'translate' | 'rotate' | 'scale'
}

const PREFS_KEY = 'kb.scene3d.ui'

const DEFAULT_PREFS: Prefs = {
  outputVisible: true,
  outputWidth: 300,
  keyframesRatio: 0.5,
  keyframesFilter: 'all',
  autoKey: false,
  libraryWidth: 240,
  propsWidth: 260,
  nodeHeight: 320,
  gizmoMode: 'translate'
}

function loadPrefs(): Prefs {
  const raw = persistRead<Partial<Prefs>>('scene3d', PREFS_KEY, {})
  return { ...DEFAULT_PREFS, ...(raw && typeof raw === 'object' ? raw : {}) }
}

type Scene3dUiState = Prefs & {
  page: WorkspacePage
  /** 上次编辑的 3D合成（点「3D合成」页签回到它） */
  target: Scene3dTarget | null
  /** 选中的节点（节点区、视口共用）；active = 属性面板显示的那个 */
  selected: string[]
  active: string | null
  /** 片段内帧号（= 子时间线的帧号，关键帧也按它记） */
  frame: number
  playing: boolean
  keyframesOpen: boolean
  draft: Scene3dDraft | null
  /** 节点区视图，按子时间线分开记（这次运行内有效；离开 3D 页时顺手写回工程的 scene3d.view） */
  views: Record<string, NodeView>
  /**
   * 「加一个点」（三角化）：属性面板点按钮时记下给哪个摄像机跟踪节点加，视口接过去开始；
   * nonce 每次加一（同一个节点再点一次也重新开始），null = 没在请求
   */
  trackPointTool: { nodeId: string; nonce: number } | null
  /** 「钉到画面上」：属性面板点按钮时记下要钉哪张平面，视口接过去开始（同上） */
  pinTool: { nodeId: string; nonce: number } | null
  /** 「在视口里编辑点」：属性面板点按钮时记下编辑哪条自由曲线，视口接过去开始（同上） */
  curveTool: { nodeId: string; nonce: number } | null
  /**
   * 正在画哪个节点的遮罩形状（2D 遮罩 / 平面分割）：视口换成正对那张图的 2D 画面，钢笔、拖形状都在那里；
   * null = 没在画。属性面板的按钮、视口里的「完成」/ Esc 都改它
   */
  maskEdit: string | null
  /**
   * 节点区现在进到了哪个节点组（null = 最外层）。节点区只显示这一层，视口里只能选这一层的东西
   * （点中组里面的物体选中的是这一层上的那个组），关键帧时间线也只列这一层
   */
  groupLevel: string | null
  /** 「让节点区看到这几个节点」（导入模型这类一下子加了节点的）：节点区接过去平移过去；nonce 每次加一 */
  reveal: { ids: string[]; nonce: number } | null
  /**
   * 3D 页素材库当前打开的文件夹（null = 根目录）。素材和文件夹和剪辑页是同一份（工程里的 assets / folders），
   * 只有「现在看的是哪个文件夹」两边各记各的：在 3D 页里翻文件夹不会把剪辑页的素材库带走
   */
  libraryFolderId: string | null
  setLibraryFolder: (folderId: string | null) => void
  showPage: (page: WorkspacePage) => void
  requestReveal: (ids: string[]) => void
  /** 进组 / 出组（null = 回到最外层）；选中清空 */
  setGroupLevel: (level: string | null, select?: string[]) => void
  /** 打开某个 3D合成（切到 3D 页）。frame 不给就从 0 开始 */
  open: (target: Scene3dTarget, frame?: number) => void
  select: (ids: string[], active?: string | null) => void
  setFrame: (frame: number) => void
  setPlaying: (playing: boolean) => void
  setKeyframesOpen: (open: boolean) => void
  setDraft: (draft: Scene3dDraft | null) => void
  setView: (timelineId: string, view: NodeView) => void
  setPrefs: (patch: Partial<Prefs>) => void
  requestTrackPointTool: (nodeId: string | null) => void
  requestPinTool: (nodeId: string | null) => void
  requestCurveTool: (nodeId: string | null) => void
  setMaskEdit: (nodeId: string | null) => void
}

export const useScene3d = create<Scene3dUiState>((rawSet, get) => {
  const set = trackedSet<Scene3dUiState>('scene3d', rawSet, get)
  let toolNonce = 0
  return {
    ...loadPrefs(),
    page: 'edit',
    target: null,
    selected: [],
    active: null,
    frame: 0,
    playing: false,
    keyframesOpen: false,
    draft: null,
    views: {},
    trackPointTool: null,
    pinTool: null,
    curveTool: null,
    maskEdit: null,
    groupLevel: null,
    reveal: null,
    libraryFolderId: null,
    setLibraryFolder: (folderId) => {
      if (get().libraryFolderId !== folderId) set({ libraryFolderId: folderId })
    },
    requestReveal: (ids) => {
      toolNonce += 1
      rawSet({ reveal: ids.length ? { ids, nonce: toolNonce } : null })
    },
    setGroupLevel: (level, select) => {
      if (get().groupLevel === level && !select) return
      storeAction('scene3d', 'setGroupLevel', { level })
      const ids = select ?? []
      set({ groupLevel: level, selected: ids, active: ids[0] ?? null, draft: null })
    },
    showPage: (page) => {
      if (get().page === page) return
      storeAction('scene3d', 'showPage', { page })
      set({ page, playing: false, draft: null, maskEdit: null })
    },
    open: (target, frame) => {
      const same = get().target?.childTimelineId === target.childTimelineId
      storeAction('scene3d', 'open', { ...target, frame })
      set({
        page: 'scene3d',
        target,
        playing: false,
        draft: null,
        maskEdit: null,
        frame: Math.max(0, Math.round(frame ?? (same ? get().frame : 0))),
        ...(same ? {} : { selected: [], active: null, groupLevel: null })
      })
    },
    select: (ids, active) => {
      const unique = [...new Set(ids)]
      const nextActive = active === undefined ? (unique.includes(get().active ?? '') ? get().active : unique[0] ?? null) : active
      set({ selected: unique, active: nextActive })
    },
    // 播放头、草稿、节点区视图每秒变几十次：不走打点（会把日志冲掉），直接写
    setFrame: (frame) => {
      const next = Math.max(0, Math.round(frame))
      if (next !== get().frame) rawSet({ frame: next })
    },
    setPlaying: (playing) => {
      if (get().playing !== playing) set({ playing })
    },
    setKeyframesOpen: (keyframesOpen) => set({ keyframesOpen }),
    setDraft: (draft) => rawSet({ draft }),
    setView: (timelineId, view) => rawSet({ views: { ...get().views, [timelineId]: view } }),
    requestTrackPointTool: (nodeId) => {
      storeAction('scene3d', 'requestTrackPointTool', { nodeId })
      toolNonce += 1
      set({ trackPointTool: nodeId ? { nodeId, nonce: toolNonce } : null })
    },
    requestCurveTool: (nodeId) => {
      storeAction('scene3d', 'requestCurveTool', { nodeId })
      toolNonce += 1
      set({ curveTool: nodeId ? { nodeId, nonce: toolNonce } : null })
    },
    requestPinTool: (nodeId) => {
      storeAction('scene3d', 'requestPinTool', { nodeId })
      toolNonce += 1
      set({ pinTool: nodeId ? { nodeId, nonce: toolNonce } : null })
    },
    setMaskEdit: (nodeId) => {
      if (get().maskEdit === nodeId) return
      storeAction('scene3d', 'setMaskEdit', { nodeId })
      set({ maskEdit: nodeId })
    },
    setPrefs: (patch) => {
      set(patch)
      const state = get()
      const prefs: Prefs = {
        outputVisible: state.outputVisible,
        outputWidth: state.outputWidth,
        keyframesRatio: state.keyframesRatio,
        keyframesFilter: state.keyframesFilter,
        autoKey: state.autoKey,
        libraryWidth: state.libraryWidth,
        propsWidth: state.propsWidth,
        nodeHeight: state.nodeHeight,
        gizmoMode: state.gizmoMode
      }
      persistWrite('scene3d', PREFS_KEY, JSON.stringify(prefs))
    }
  }
})
