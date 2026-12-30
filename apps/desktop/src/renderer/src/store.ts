import { toolSession, type ToolSession } from './lib/toolSession'
import { planSubtitlePlacement, type SubtitleDestination } from './lib/subtitlePlacement'
import { applyElementParameterEdit as changeElementParameter, survivingElement } from './lib/elementParams'
import { bindGraphicDocument, registerGraphicDocument } from '@kb/preview-engine'
import { replaceStrip, separateTransitions, stripAt } from './lib/transitionStrips'
import { registerGsDesigns } from '@kb/preview-engine'
import {newLiveLip,matchingSpeaker,speakerParams} from './lib/liveLipDefaults'
import { tryExternalInsert } from './lib/externalInsert'
import { motionCreationHint, motionDisabledHint } from './lib/motionAccess'
import {
  canDetachClipAudio,
  canRestoreAudio,
  clearTrackClips,
  clipDurationFrames,
  clipEndFrame,
  clipMediaLimit,
  type PictureKey,
  clipConflictsLane,
  clipFitsTrack,
  clipStreamsForAsset,
  findOverlayTrackWithRoom,
  findEffectLaneForHost,
  inferAudioRole,
  isPassthroughAsset,
  compoundChildOfClip,
  compoundHostClips,
  compoundParentOf,
  compoundPath,
  compoundPlacementWouldRecurse,
  concedeTransitionHandles,
  conformProjectFps,
  createEmptyProject,
  createEmptyTimeline,
  createId,
  restoreTransitionHandles,
  transitionShortfall,
  normalizeFrameSize,
  measureFpsConform,
  findAudioTrackWithRoom,
  findDetachedAudioClips,
  sliceAudioFades,
  sliceVolumeKeyframes,
  findSourceVideoClip,
  folderPathLabel,
  folderSubtreeIds,
  getTimeline,
  isFolderInside,
  uniqueFolderName,
  insertTrackOfKind,
  insertTrackRelative,
  isEffectChainAsset,
  mapTimeline,
  neighborBounds,
  parseProject,
  removeTrackFromTimeline,
  removedSpansOf,
  resolveAudioLane,
  resolveUnoccupiedStart,
  syncCompoundAsset,
  syncTimelineTracks,
  trackGapSpans,
  trackGroup,
  unfoldMixedTrack,
  type Asset,
  type AssetAnalysis,
  type AssetScenes,
  type AssetTranscript,
  type Clip,
  type ClipTransitionEdge,
  type Project,
  type Timeline,
  type Track,
  type TrackKind,
  type TrackRole,
  type TransitionAlign,
  type TransitionConsumed,
  type TransitionEdgeRef
} from '@kb/project-schema'
import {
  describeParamTracks,
  shiftParamTracks,
  sliceRetimeSource,
  splitParamTracks,
  PARAM_EASES
} from '@kb/composition-graph'
import {
  compactEffectParams,
  compactMotionParams,
  CURSOR_FLEET_ID,
  compactStickerParams,
  compactTransitionParams,
  LIVE_LIP_ID,
  effectAssetById,
  effectIdFromPath,
  effectPath,
  pluginEffectOwner,
  motionAssetById,
  motionIdFromPath,
  motionPath,
  stickerAssetById,
  stickerIdFromPath,
  stickerPath,
  attachedTransition,
  findTransitionJunction,
  listTransitionJunctions,
  nearestTransitionJunction,
  sameTransitionSlot,
  transitionLostPartner,
  transitionSlotKey,
  transitionAssetById,
  transitionCapacityFrames,
  transitionDefaultFrames,
  transitionRoom,
  type MotionParamValue,
  type TransitionEdge,
  type TransitionJunction,
  type TransitionSlot,
  previewLog
} from '@kb/preview-engine'
import { create, useStore, type StoreApi } from 'zustand'
import type { GpuStatus } from '../../shared/gpu'
import { talkingRipple } from './lib/talkingRipple'
import { keepRangesFromRemoves } from './lib/talkingCuts'
import { livePlayhead, publishPlayhead, resetPlayheadBus } from './lib/playheadBus'
import { clampTimelineZoom } from './lib/timelineZoom'
import {
  beginHistoryGroup,
  endHistoryGroup,
  historyGroup,
  historyStep,
  installHistory,
  isUserInputNow,
  markHistory,
  rebaseHistory,
  recordRealSideEdit,
  resetHistory,
  skipNextHistory,
  type HistorySnapshot
} from './lib/history'
import { mattingConflict, pendingMattingAt, projectDirFromFile, type PendingMatting } from './lib/aiMatting'
import { skipNextDirty } from './lib/projectDirtyFlag'
import { isMattingEffectId, type MattingApplyResult } from '../../shared/matting'
import { projectShape, storeAction, storeFail, storeNoop, trackedSet } from './lib/storeLog'
import { useSettings } from './store/settingsStore'

/** 字幕设置里属于「样式」的键（清理/整轨应用用）。 */
const SUBTITLE_STYLE_KEYS = [
  'style',
  'color',
  'accentColor',
  'blockTextColor',
  'accentMode',
  'accentScale',
  'keyword',
  'strokeWidth',
  'strokeColor',
  'bgColor',
  'bgOpacity',
  'bgRadius',
  'bgPad',
  'shadowColor',
  'shadowBlur',
  'font',
  'weight',
  'italic',
  'letterSpacing',
  'lineHeight',
  'maxWidth',
  'align',
  'x',
  'scale',
  'secondText',
  'secondScale',
  'secondColor',
  'secondWeight',
  'secondGap',
  'secondDelay'
]

/**
 * 属于「动画」的键。
 *
 * 下面几个改字幕样式的 action 写的 `subtitle` 载荷都不带 durationFrames：字幕的时长就是片段本身，
 * 而 schema 里它是「可选的正整数」。以前这里一律写 0，改过字幕样式（或 AI 调过 style_subtitles / emphasize_keywords）
 * 的工程保存后就再也打不开（2026-10-13 罗斯福那份，连自动保存草稿一起）。
 */
const SUBTITLE_ANIM_KEYS = ['anim', 'ease', 'animSec', 'outSec', 'subStartOpacity', 'outMode', 'cursor', 'rollDim', 'rollBlur']

/**
 * 复合片段操作的统一返回值。
 * timelineId 是操作后应该显示的时间线（进入=子时间线，返回/解散=上级），
 * 界面据此把时间线面板切到对应层级。
 */
export type CompoundResult = {
  ok: boolean
  message: string
  clipId?: string
  timelineId?: string
  /** 操作前显示的时间线，界面用它找到要复用的那个时间线页签。 */
  fromTimelineId?: string
}

/** 片段剪贴板的内容。存快照而不是 id，理由见 EditorState.clipboard */
export type ClipClipboard = {
  clips: Clip[]
  /** 复制来源时间线（只用于提示文案，粘贴一律落到当前时间线） */
  timelineId: string
  /** 组内最左片段的起点。粘贴时整组按「播放头 - 这个值」平移，保持组内相对关系 */
  baseFrame: number
}

/**
 * 时间线工具（对齐常规剪辑软件的工具栏，命名参照 kdenlive 的 ProjectTool）。
 *
 * - `select` 选择：默认工具，拖片段移动、拖两端裁剪。
 * - `razor` 剃刀：光标处有一条分割参考线，点片段就在那儿切一刀。
 * - `ripple` 涟漪剪辑：拖片段两端改长度，同轨后面的片段整体跟着前后移动（时间线总长跟着变）。
 * - `roll` 滚动：拖两段之间的剪切点，一段的出点和另一段的入点同时动，两段总长不变。
 * - `slip` 滑移：拖片段内容，入点出点同步移动，片段在时间线上的位置和长度都不变。
 * - `slide` 滑动：拖片段位置，前后邻居的出/入点跟着补偿，这几段的总长不变。
 *   和滑移正好是一对：滑移换「露出哪一段内容」，滑动换「这一段放在哪」。
 * - `spacer` 整体推动：在轨道上横拖，把按下位置之后的所有片段整体推开或拉回（造/消空隙）。
 */
export type TimelineTool = 'select' | 'razor' | 'ripple' | 'roll' | 'slip' | 'slide' | 'spacer'

/** 时间线上选中的一段空隙，`[fromFrame, toFrame)`（范围见 project-schema 的 trackGapSpans） */
export type SelectedGap = { timelineId: string; trackId: string; fromFrame: number; toFrame: number }

type EditorState = {
  project: Project
  /**
   * 「换了工程」的计数器，只在 `setProject` 里递增。
   *
   * 预览层需要区分「换工程」（要重建媒体源）和「改了工程内容」（绝不能重建），
   * 而 `Project` 没有 id、`project` 引用每次编辑都会变，从数据上区分不出来。
   */
  projectEpoch: number
  playheads: Record<string, number>
  playing: boolean
  selectedClipId: string | null
  selectedAssetId: string | null
  selectedTrackId: string | null
  pixelsPerFrame: number
  /** 时间线的横向滚动位置：关键帧窗口和时间线共用，保证两条时间轴对齐 */
  timelineScrollX: number
  setTimelineScrollX: (value: number) => void
  /** 关键帧窗口的「全局关键帧预览」：关上只看选中片段，打开把同一时间线里所有片段的关键帧也显示出来（变暗、只读） */
  keyframePreviewAll: boolean
  setKeyframePreviewAll: (value: boolean) => void
  /** 「全局关键帧编辑」：其它片段的关键帧也能拖 / 删 / 加点（需要预览一起打开才看得见） */
  keyframeEditAll: boolean
  setKeyframeEditAll: (value: boolean) => void
  /** 关键帧曲线窗口当前编辑哪条参数轨道（在关键帧窗口点轨头/菱形切换） */
  focusedParamTrack: { clipId: string; key: string } | null
  setFocusedParamTrack: (value: { clipId: string; key: string } | null) => void
  snapEnabled: boolean
  previewVolume: number
  scrubbing: boolean
  gpu: GpuStatus | null
  status: string
  busy: boolean
  projectPage: 'media' | 'timelines' | 'templates' | 'covers'
  projectFilePath: string | null
  mattingPrompt: PendingMatting | null
  /**
   * 片段剪贴板。
   *
   * 存的是**片段快照**而不是 id：复制之后把原片段删掉、或者切到别的时间线，
   * 粘贴照样要能用。跨工程不保留（`setProject` 里会清）—— 快照里的 assetId
   * 在新工程里不存在，粘出来会是一条找不到素材的空片段。
   */
  clipboard: ClipClipboard | null
  /**
   * 当前时间线工具。见 TimelineTool。
   *
   * 放在 store 而不是 <Timeline> 的局部 state：全局快捷键（App 的 window keydown）要能切工具，
   * 而 <Timeline> 是布局渲染器实例化的，拿不到它的 setState。
   */
  timelineTool: TimelineTool
  setTimelineTool: (tool: TimelineTool) => void
  /**
   * 导出弹窗开关。
   *
   * 放在 store 而不是 App 的局部 state：时间线工具栏上的导出按钮也要能打开它，
   * 而 <Timeline> 是由布局渲染器实例化的，透传 prop 要穿过好几层跟导出无关的组件。
   */
  exportOpen: boolean
  setExportOpen: (open: boolean) => void
  /**
   * 开始页（新建工程 / 最近项目）开关。
   *
   * 和导出弹窗同理放在 store 里：菜单、空状态提示、启动逻辑都要能开它。
   */
  startupOpen: boolean
  setStartupOpen: (open: boolean) => void
  /**
   * 自定义资产（MotionDoc）注册表的版本号。
   *
   * 注册表是 preview-engine 里的模块级 Map，改它不会触发 React 重渲染 ——
   * 动效/贴纸面板的列表是 `useMemo` 算出来的，没有这个信号它们在保存新资产后
   * 不会刷新，用户会以为保存失败。装载/卸载后调 `bumpCustomAssets()` 递增，
   * 面板把它放进 `useMemo` 依赖里。
   */
  customAssetsRev: number
  bumpCustomAssets: () => void
  /**
   * 「刚存了一份自制资产」的定位信号：动效 / 贴纸 / 效果面板监听它，切到「自定义」页签。
   * 页签是面板的局部 state，保存方（动效设计窗口、AI 工具）够不着，只能靠这个信号。
   */
  customFocus: { kind: 'motion' | 'sticker' | 'effect'; id: string; rev: number } | null
  focusCustomAsset: (kind: 'motion' | 'sticker' | 'effect', id: string) => void
  setProject: (project: Project) => void
  setProjectPage: (page: 'media' | 'timelines' | 'templates' | 'covers') => void
  setProjectFilePath: (path: string | null) => void
  requestPlay: (playing: boolean) => void
  dismissMattingPrompt: () => void
  applyMattingResult: (pending: PendingMatting, asset: NonNullable<MattingApplyResult['asset']>, epoch?:number) => boolean
  restoreMatting: (clipId?: string) => void
  addMotionToTrack: (motionId: string, trackId: string, startFrame: number, timelineId?: string, opts?: { durationFrames?: number }) => void
  /**
   * @param opts.durationFrames 效果片段长度。不传按 5 秒。**要跟宿主等长时一定要传** ——
   *   落点是按这个长度判断占用的，先按 5 秒放、事后再拉长会拉进别的片段里
   * @param opts.params 初始参数
   */
  addEffectToTrack: (
    effectId: string,
    trackId: string,
    startFrame: number,
    timelineId?: string,
    opts?: { durationFrames?: number; params?: Record<string, number | string | boolean> }
  ) => void
  addStickerToTrack: (stickerId: string, trackId: string, startFrame: number, timelineId?: string, opts?: { durationFrames?: number }) => void
  /**
   * 在某条轨道上加转场：落点会被吸附到**最近的交接点**（两段画面之间的剪切点，
   * 或者一段画面的头/尾）。新转场生成独立片段并保留交接点关联。
   */
  addTransitionToTrack: (
    transitionId: string,
    trackId: string,
    startFrame: number,
    timelineId?: string
  ) => { ok: boolean; message: string; slot?: TransitionSlot; stripId?: string; durationFrames?: number }
  /** 把转场挂到指定交接点上（已有的会被替换）。返回真正挂上去的那个交接点。 */
  attachTransition: (
    transitionId: string,
    slot: TransitionSlot,
    timelineId?: string
  ) => { ok: boolean; message: string; slot?: TransitionSlot; stripId?: string; durationFrames?: number }
  removeTransition: (slot?: TransitionSlot | null, timelineId?: string) => void
  /** 改过渡长度（帧）。会被这个交接点的容量封顶。 */
  setTransitionDuration: (slot: TransitionSlot, durationFrames: number, timelineId?: string) => void
  /**
   * 用户显式发起：把两段各裁掉一点变成余量，让过渡窗口居中且两侧都用真实帧。
   * **会缩短时间线总长**（全轨 ripple），所以只有属性面板那个按钮会调它。
   * 余量本来就够时是空操作。删转场时按 `consumed` 原数还回去。
   */
  concedeTransitionRoom: (slot: TransitionSlot, timelineId?: string) => void
  /** 改对齐方式：横跨剪切点 / 全在后一段 / 全在前一段。 */
  setTransitionAlign: (slot: TransitionSlot, align: TransitionAlign, timelineId?: string) => void
  patchClip: (clipId: string, patch: Partial<Clip>, timelineId?: string) => void
  setMotionParam: (clipId: string, key: string, value: MotionParamValue, timelineId?: string) => void
  resetMotionParams: (clipId: string, timelineId?: string) => void
  setEffectParam: (clipId: string, key: string, value: MotionParamValue, timelineId?: string) => void
  /**
   * 一次改效果的好几个参数，算一步撤销（跟踪结果 = 区域 + 参考帧 + 跟踪数据 + 素材 id 要一起写，
   * 分四次写撤销时会停在「有区域没数据」这种半截状态）。不碰关键帧轨道：这些都是静态数据。
   */
  setEffectParams: (clipId: string, patch: Record<string, MotionParamValue>, label?: string, timelineId?: string) => void
  /** 秒表：建 / 删这个参数的关键帧轨道 */
  toggleParamKeyframe: (clipId: string, key: string, value: number, timelineId?: string) => void
  clearParamKeyframes: (clipId: string, key: string, timelineId?: string) => void
  /** 关键帧窗口用：按片段内相对帧增删改关键帧 */
  addParamKeyframe: (clipId: string, key: string, frame: number, value: number, timelineId?: string) => void
  moveParamKeyframe: (clipId: string, key: string, fromFrame: number, toFrame: number, timelineId?: string) => void
  removeParamKeyframe: (clipId: string, key: string, frame: number, timelineId?: string) => void
  /** 改某个关键帧的插值类型（控制它到下一个关键帧之间的过渡） */
  setParamKeyframeEase: (clipId: string, key: string, frame: number, ease: string | undefined, timelineId?: string) => void
  /** 一次性写入整条关键帧轨道（AI 用）：points 为片段内相对帧；空数组=删掉这条轨道 */
  setParamKeyframes: (
    clipId: string,
    key: string,
    points: Array<{ frame: number; value: number; ease?: string }>,
    timelineId?: string
  ) => void
  resetEffectParams: (clipId: string, timelineId?: string) => void
  setStickerParam: (clipId: string, key: string, value: MotionParamValue, timelineId?: string) => void
  resetStickerParams: (clipId: string, timelineId?: string) => void
  setSubtitleParam: (clipId: string, key: string, value: MotionParamValue, timelineId?: string) => void
  resetSubtitleParams: (clipId: string, timelineId?: string) => void
  setSubtitleText: (clipId: string, text: string) => void
  clearSubtitleTrack: (trackId: string | null, mode: 'all' | 'style' | 'anim') => void
  applySubtitleParamToTrack: (
    trackId: string | null,
    key: string,
    value: MotionParamValue
  ) => void
  applySubtitleParamsToClips: (clipIds: string[], patch: Record<string, MotionParamValue>, timelineId?: string) => void
  /** 批量：每条字幕各自一份参数补丁，一次提交（AI 批量设关键词这类「每条值不同」的改动用） */
  applySubtitleParamPatches: (patches: Array<{ clipId: string; patch: Record<string, MotionParamValue> }>) => void
  clearSubtitleParamsOnClips: (clipIds: string[], mode: 'all' | 'style' | 'anim') => void
  setTransitionParam: (slot: TransitionSlot, key: string, value: MotionParamValue, timelineId?: string) => void
  resetTransitionParams: (slot: TransitionSlot, timelineId?: string) => void
  setPlayhead: (frame: number, timelineId?: string) => void
  setPlaying: (playing: boolean) => void
  setPixelsPerFrame: (value: number) => void
  setSnapEnabled: (value: boolean) => void
  setPreviewVolume: (value: number) => void
  setScrubbing: (scrubbing: boolean) => void
  /** 改工程画幅。宽高会被收敛成偶数（导出用 yuv420p，奇数会被 ffmpeg 拒）。 */
  setProjectAspect: (width: number, height: number) => void
  setProjectName: (name: string) => void
  /** 改时间线帧率并等比重算所有帧号。调用前请先 measureFpsConform 弹确认。 */
  setProjectFps: (fps: number) => { ok: boolean; message: string }
  setGpu: (gpu: GpuStatus) => void
  setStatus: (status: string) => void
  setBusy: (busy: boolean) => void
  addAssets: (assets: Asset[]) => void
  /**
   * 回写预览代理路径（assetId → 代理文件路径）。
   * 只影响预览取流（engine 里所有取源都走 `sourceUrlOf`），导出仍读原始文件。
   */
  setAssetProxies: (map: Record<string, string>, alphaIds?: string[]) => void
  /**
   * 改素材预览里的标记（整份替换，会按时间排序）。进撤销；拖动时传同一个 coalesceKey，整段拖动算一步。
   */
  setAssetSourceMarkers: (
    assetId: string,
    markers: Array<{ id: string; sec: number }>,
    opts?: { label?: string; coalesceKey?: string }
  ) => void
  /**
   * 素材文件夹（可多层嵌套，数据见 project-schema folders.ts）：
   * 新建（parentId 不传 = 根目录，同一层重名自动加「(2)」）/ 改名 / 移动 / 删除。
   * removeAssetFolder 只删文件夹：里面的素材和子文件夹移到它的上一级；
   * removeAssetFoldersWithContents 连里面的子文件夹和素材一起删。
   */
  addAssetFolder: (name: string, parentId?: string | null) => string
  renameAssetFolder: (folderId: string, name: string) => void
  /** 把文件夹移到另一个文件夹下（parentId = null 表示移到根目录）；移进自己的子文件夹会被拒绝，返回 false */
  moveAssetFolders: (folderIds: string[], parentId: string | null) => boolean
  removeAssetFolder: (folderId: string) => void
  /**
   * 连同里面的东西一起删文件夹：子文件夹全删，里面的素材从素材库移除（不删磁盘文件）。
   * 时间线上正在用的素材、复合片段素材不移除，挪到被删文件夹的上一级。整批一步撤销。
   */
  removeAssetFoldersWithContents: (folderIds: string[]) => {
    folders: number
    removed: string[]
    kept: string[]
  }
  /** 按「A/B/C」路径逐级找文件夹，没有就建（导入目录还原子文件夹、AI 按路径放素材用） */
  ensureAssetFolderPath: (segments: string[], parentId?: string | null) => string | null
  /** 把素材放进文件夹（folderId = null 表示移到根目录） */
  assignAssetsToFolder: (assetIds: string[], folderId: string | null) => void
  /**
   * 从素材库移除素材（不删磁盘文件）。时间线上还在用的、复合片段素材不会被移除，
   * 返回实际移除的 id 和被跳过的 id。
   */
  removeAssets: (assetIds: string[]) => { removed: string[]; skipped: string[] }
  /** 素材页当前打开的文件夹（界面状态，不进工程、不进撤销）；null = 根目录 */
  libraryFolderId: string | null
  setLibraryFolder: (folderId: string | null) => void
  /** 按名字找时间线，没有就建一条（AI 按"文件夹 → 同名时间线"成对处理） */
  ensureTimelineByName: (name: string) => { id: string; name: string; created: boolean }
  patchAssetTranscript: (assetId: string, transcript: AssetTranscript) => void
  /** 镜头切分结果回填（detect_scenes）。和转写一样是后台分析产物，不占撤销步。 */
  patchAssetScenes: (assetId: string, scenes: AssetScenes) => void
  /**
   * 理解结论回填（inspect_assets 看画面、listen_audio 听声音，见 lib/assetAnalysis.ts）。整份替换，null = 删掉。
   * 同转写：后台分析产物，不占撤销步；但算工程改动，好让保存 / 自动保存把它写进存档。
   */
  patchAssetAnalysis: (assetId: string, analysis: AssetAnalysis | null) => void
  /**
   * 按「要删掉的时间范围」把一个片段剪成若干段（粗剪 / 机剪气口的唯一落地入口）。
   *
   * **一次原子写入**，不再分批。改成原子的原因见实现里的说明：分批的中间状态是
   * 「后面暂时是空的」，被撤销或切工程打断就留下**永久的空洞**。
   *
   * `ripple` 决定其它轨道跟不跟着走，默认 `'timeline'`（全轨）。
   */
  removeTalkingRanges: (
    clipId: string,
    ranges: Array<{ startMs: number; endMs: number; reason?: string }>,
    options?: RemoveTalkingOptions
  ) => Promise<{
    ok: boolean
    message: string
    removedMs: number
    keptClips: number
    /** 跟着位移/裁剪的其它轨道片段数 */
    rippled?: number
    /** 因为轨道锁定而没能跟随的片段数。它们现在和人声错位了，要让调用方知道 */
    lockedOut?: number
  }>
  selectAsset: (assetId: string | null) => void
  selectClip: (clipId: string | null) => void
  /**
   * 选中一条交接点转场。转场不是片段，所以它有自己的一份选中状态；
   * 选中转场会清掉片段选中，反之亦然（和常规剪辑软件一致）。
   */
  selectedTransition: TransitionSlot | null
  selectTransition: (slot: TransitionSlot | null) => void
  /**
   * 选中的轨道空隙：片段之间、或轨道开头到第一条片段之间的空白（最后一条片段之后的不算）。
   * 和片段 / 转场选中互斥。不进撤销快照 —— 用之前按当前时间线重新核对，对不上就当没选。
   */
  selectedGap: SelectedGap | null
  selectGap: (gap: SelectedGap | null) => void
  /** 删除一段空隙：它后面同轨的片段整体左移补上（联动的分离音频 / 源视频跟着走）。一步撤销 */
  deleteGap: (gap: SelectedGap) => { ok: boolean; message: string }
  /** 删除这条轨道上的全部空隙（含轨道开头那段），片段首尾相接。整批一步撤销 */
  closeTrackGaps: (trackId: string, timelineId?: string) => { ok: boolean; message: string; closed: number }
  /** 多选：Ctrl/Shift 点选、框选后的一组片段（第一项为“主选中”） */
  selectedClipIds: string[]
  selectClips: (clipIds: string[]) => void
  toggleClipSelection: (clipId: string, additive?: boolean) => void
  /**
   * 全选一条时间线上的片段（Ctrl+A）。锁定轨道上的片段跳过 ——
   * 它们不能删也不能拖，选进来只会让后续操作整批被拒。
   */
  selectAllClips: (timelineId?: string) => { count: number; skipped: number }
  doodleDrawClipId: string | null
  setDoodleDraw: (clipId: string | null) => void
  selectTrack: (trackId: string | null) => void
  toggleTrack: (
    trackId: string,
    key: 'audioFolded' | 'solo' | 'muted' | 'locked' | 'fxHidden',
    timelineId?: string
  ) => void
  /** 加一条轨道，返回新轨 id。`role` 只对音频轨有意义（配音/音效/配乐各占一条） */
  addTrack: (
    kind: 'video' | 'audio' | 'subtitle',
    timelineId?: string,
    role?: TrackRole
  ) => string
  /**
   * 标记一条音频轨的用途。
   *
   * 主要给「收养存量工程里没标记的轨」用 —— 不写回去的话每次落音频都会重新收养
   * 同一条轨，分轨就白做了（见 `ensureAudioLane`）。
   * 不进 history：这是元数据修正，不是用户的编辑动作。
   */
  setTrackRole: (trackId: string, role: TrackRole, timelineId?: string) => void
  /**
   * 按用途拿一条音频轨，没有就新建，返回轨道 id。
   *
   * **所有音频落轨都该走这里**（配音、音效、配乐、底噪），不要自己
   * `tracks.find(kind === 'audio')` —— 那样永远拿到 A1，于是所有音频挤在一条轨上、
   * 再被横向避让推到片子末尾。这是之前「9 个音效串在配音后面」的根因。
   *
   * @param fromFrame 这段音频要占的区间，用来判断同用途的轨是否已被占住
   */
  ensureAudioTrack: (
    role: TrackRole,
    fromFrame: number,
    toFrame: number,
    timelineId?: string
  ) => string
  insertTrackBeside: (trackId: string, where: 'above' | 'below', timelineId?: string) => void
  /**
   * 把一条画面片段的 [startFrame, endFrame) 这一段**复制**到一条新画面轨上（只要画面、不带声音），
   * 新轨紧贴在 aboveTrackId（默认原片段所在轨）的上方。入点跟着对齐：复制出来的那段和原片段逐帧一致。
   *
   * 抠像类手法都靠它：上层这份拿去抠像（人物），下层原片段不动（原背景 + 原声）——
   * 「文字在人物后方」「人物描边、背景压暗」「人物站在素材前面」都是这个三明治。
   * 直接抠原片段的话原背景就没了（抠像会把那一段整个换成透明素材）。
   */
  duplicateClipRange: (
    clipId: string,
    startFrame: number,
    endFrame: number,
    opts?: { aboveTrackId?: string; timelineId?: string }
  ) => { ok: true; clipId: string; trackId: string; startFrame: number; endFrame: number } | { ok: false; message: string }
  deleteTrack: (trackId: string, timelineId?: string) => void
  clearTrack: (trackId: string, timelineId?: string) => void
  ensureTracks: () => void
  /**
   * @param opts.durationFrames 落轨长度（帧）。不传 = 素材默认长度（视频 / 音频整段、图片 5 秒）。
   *   **避让判定也按这个长度算** —— 先按默认长度放再收短的话，长出来的那截会撞上下一段，被横向推走。
   *   视频 / 音频 / 复合片段最多到素材长度；图片、字幕、效果这类现算画面的最多 10 分钟。
   */
  addAssetToTrack: (
    assetId: string,
    trackId: string,
    startFrame: number,
    timelineId?: string,
    /**
     * @param opts.inFrame 从素材第几帧开始用（素材预览里的标记片段拖进来用）。不传 = 0。
     *   只对视频 / 音频这类按入出点取内容的素材有效；长度上限随之变成「素材剩下的长度」。
     */
    opts?: { durationFrames?: number; inFrame?: number }
  ) => void
  /**
   * 新建一条音频轨，把某个素材的一小段（通常是被剪掉的气口）平铺满指定范围，当底噪垫在最下面。
   *
   * 实现与动机见 action 本体的注释。要点：不生成新文件，靠「同一素材的同一小段重复 N 次」表达。
   */
  addRoomToneLayer: (input: {
    assetId: string
    /** 底噪取样区间（**源素材**帧） */
    inFrame: number
    outFrame: number
    /** 要铺满的时间线范围（帧） */
    fromFrame: number
    toFrame: number
    /** 音量，默认 1（按录下来的电平原样铺，底噪本来就在噪底上） */
    volume?: number
    timelineId?: string
  }) => { ok: boolean; message: string; trackId?: string; clipCount: number }
  /**
   * 给一条已粗剪的轨道套 J-cut：画面切点比音频切点**往后挪** `leadFrames` 帧，
   * 于是观众先听见下一句、后看见画面切换，两处跳变不再叠在一起。
   *
   * 多出来的画面从被剪掉的气口里借；借不到的接缝自动跳过并在 `skipped` 里说明原因。
   * 音频会被分离到一条独立音频轨（一个 Clip 只有一组 in/out，音画切点错开必须分轨）。
   *
   * 推导与代价见 action 本体的注释。
   */
  applyJCuts: (input: {
    /** 要处理的轨道（粗剪出来的那条口播轨） */
    trackId: string
    /** 声音比画面早多少帧，默认 4（约 130ms @30fps）。调大会出现可察觉的口型不同步 */
    leadFrames?: number
    /** 处理后每段至少还要多长（帧），默认 5 */
    minClipFrames?: number
    timelineId?: string
  }) => {
    ok: boolean
    message: string
    applied: number
    skipped: Array<{ seam: number; reason: string }>
    audioTrackId?: string
  }
  /** 复制当前选中的片段到剪贴板（不改工程，不占撤销步） */
  copySelectedClips: () => void
  /**
   * 在播放头处粘贴。
   *
   * 落点 = 原轨道 + 播放头。播放头处已经被占住时**自动往上层轨道叠**（先找同组已有的
   * 上层轨道，都占着就在原轨道上方插一条新轨），不再弹窗问用户。返回给调用方展示的提示语。
   */
  pasteClipboardAtPlayhead: () => { ok: boolean; message: string }
  moveClip: (clipId: string, startFrame: number, timelineId?: string, trackId?: string) => void
  /**
   * 整组移动：一次原子操作，保持组内相对位置。
   * 会自动带上分离出去的音频（或音频对应的视频），任一片段挤不进去就整组不动。
   *
   * @param label 覆盖历史标签。「整体推动」工具复用这个 action，但撤销菜单里得说清是哪件事。
   */
  moveClips: (
    clipIds: string[],
    deltaFrames: number,
    trackDelta: number,
    timelineId?: string,
    label?: string
  ) => { ok: boolean; message: string }
  trimClip: (clipId: string, edge: 'in' | 'out', nextFrame: number, timelineId?: string) => void
  /**
   * 涟漪裁剪：改这条片段的长度，同轨**后面**的片段整体跟着前后移动（时间线总长跟着变）。
   * 和 `trimClip` 的区别就是后面那一串跟不跟着走。
   */
  rippleTrimClip: (
    clipId: string,
    edge: 'in' | 'out',
    nextFrame: number,
    timelineId?: string
  ) => { ok: boolean; message: string }
  /**
   * 滚动剪辑：拖两段之间的剪切点。前一段的出点和后一段的入点同时动，
   * 两段的总长不变（时间线总长也不变）。`edge` 说的是 clipId 的哪一侧交接点。
   */
  rollEditAt: (
    clipId: string,
    edge: 'in' | 'out',
    nextCutFrame: number,
    timelineId?: string
  ) => { ok: boolean; message: string }
  /**
   * 滑移：只改片段引用的素材区间（入点出点同步平移），
   * 片段在时间线上的位置和长度都不动 —— 换的是「露出素材的哪一段」。
   */
  slipClip: (clipId: string, deltaFrames: number, timelineId?: string) => { ok: boolean; message: string }
  /**
   * 滑动：改片段在时间线上的位置，紧贴的前后邻居各自伸缩来补偿，
   * 这几段加起来的总长不变（时间线后面的内容一帧都不动）。
   * 片段自己的入点出点和长度都不变 —— 和滑移正好互补。
   */
  slideClip: (clipId: string, deltaFrames: number, timelineId?: string) => { ok: boolean; message: string }
  splitSelected: () => void
  /** 剃刀：在指定帧把所有轨道上压着这一帧的片段全部切开（锁定轨跳过），一步撤销。 */
  splitAllAtFrame: (frame: number, timelineId?: string) => { ok: boolean; message: string; count: number }
  splitClipAt: (clipId: string, frame: number) => { ok: boolean; message: string; leftId?: string; rightId?: string }
  /**
   * 移除分割：把同一条片段切出来、而且还首尾相接的相邻几段连回一条（分离出去的音频跟着连）。
   *
   * - `side: 'prev'` 和前一段连，`'next'` 和后一段连，`'all'` 把这一串能连的全部连起来；
   * - 只认 `splitOrigin` 相同 + 同轨首尾相接 + 素材里首尾相接的（见 schema 的 splitOrigin）；
   * - 一步撤销。连回去之后以最左边那段的属性为准。
   */
  joinSplitClips: (clipId: string, side: 'prev' | 'next' | 'all', timelineId?: string) => { ok: boolean; message: string; clipId?: string }
  /**
   * 在字幕轨上加一条字幕（没有字幕轨就顺手建一条）。
   *
   * `timelineId` 不传就落在当前时间线上。**批量/并发场景必须显式传**：
   * AI 的 `run_folders_auto` 会同时剪好几条时间线，每条都有 `await`，
   * 中间 `activeTimelineId` 早被别的分支改掉了 —— 不传就会把 A 文件夹的字幕
   * 落到 B 文件夹的时间线上，而且这种串线事后完全看不出是怎么来的。
   */
  addSubtitleClip: (input: {
    text: string
    startFrame: number
    durationFrames: number
    trackId?: string
    timelineId?: string
  }) => { ok: boolean; message: string; clipId?: string }
  /**
   * 一次落一批字幕（导入 SRT / VTT / ASS 字幕文件用）：一次写入、一步撤销。
   *
   * 和逐条 addSubtitleClip 的区别：几百上千条也只 set 一次；目标字幕轨在这段时间里
   * 已经有字幕时（`newTrackIfBusy`）另建一条字幕轨放，不和原有字幕互相避让、整串错位。
   * 重叠的字幕自动找空轨，明确指定轨道时严格校验，不移动原始时间。
   */
  addSubtitleClips: (
    cues: Array<{ text: string; sourceClipId?: string; startFrame: number; durationFrames: number }>,
    options?: SubtitleDestination
  ) => { ok: boolean; message: string; clipIds: string[]; trackId?: string; newTrack?: boolean }
  deleteClip: (clipId?: string) => { ok: boolean; message: string }
  unlinkSelectedAudio: () => void
  relinkSelectedAudio: () => void
  /**
   * 音画只留一样（一步撤销）：
   * - `video`：只要画面 —— 片段的声音关掉，已经分离出去的音频片段一起删掉；
   * - `audio`：只要声音 —— 声音分离到音频轨（已经分离过的直接用那条），画面片段删掉。
   * 锁定轨上的、本来就没有这条流的片段跳过。
   */
  keepClipStreams: (
    clipIds: string[],
    keep: 'video' | 'audio',
    timelineId?: string
  ) => { ok: boolean; message: string; changed: number; audioClipIds: string[] }
  setClipVolume: (clipId: string, volume: number, timelineId?: string) => void
  addVolumeKeyframe: (clipId: string, frame: number, value: number) => void
  moveVolumeKeyframe: (clipId: string, index: number, frame: number, value: number) => void
  removeVolumeKeyframe: (clipId: string, index: number) => void
  clearVolumeKeyframes: (clipId: string) => void
  addClipMarker: (clipId: string, absoluteFrame: number, color: string) => void
  moveClipMarker: (clipId: string, index: number, absoluteFrame: number) => void
  removeClipMarker: (clipId: string, index: number) => void
  clearClipMarkers: (clipId: string) => void
  toggleSelectedClipHidden: (clipId?: string, timelineId?: string) => void
  deleteSelected: () => void
  createTimeline: (name?: string) => Timeline
  /**
   * 套用视频模板：一次加进一批素材（素材页能看到的那几类放进新建的文件夹 folderName）和几条时间线
   * （主时间线 + 复合片段的子时间线），切到主时间线。一步撤销。
   * id 都由调用方换好（见 lib/videoTemplates.ts），已经在库里的素材 id 会被跳过（复用）。
   */
  insertTemplateContent: (input: {
    assets: Asset[]
    timelines: Timeline[]
    mainTimelineId: string
    folderName: string
    status?: string
    historyLabel?: string
  }) => { folderId: string | null; added: number }
  deleteTimeline: (timelineId: string) => boolean
  renameTimeline: (timelineId: string, name: string) => void
  setActiveTimeline: (timelineId: string) => void
  /** 复合片段：把选中片段（以及完整落在同一时间范围内的叠加片段）打包成子时间线。 */
  createCompoundFromSelection: (includeContained?: boolean) => CompoundResult
  /** 解散复合片段：把子时间线内容放回当前时间线。 */
  dissolveCompound: (clipId: string) => CompoundResult
  /** 进入复合片段（切到子时间线编辑）。 */
  enterCompound: (clipId: string) => CompoundResult
  /** 返回上级时间线。 */
  exitCompound: () => CompoundResult
  /** 画面定格：在播放头处分割并插入一段定格画面（右侧片段右移）。 */
  freezeFrameAtPlayhead: (clipId?: string) => void
  newProject: () => void
}

function emptyPlayheads(project: Project): Record<string, number> {
  return Object.fromEntries(project.timelines.map((timeline) => [timeline.id, 0]))
}

function nextTimelineName(project: Project): string {
  const used = new Set(project.timelines.map((timeline) => timeline.name))
  let index = project.timelines.length + 1
  while (used.has(`时间线 ${index}`)) index += 1
  return `时间线 ${index}`
}

/**
 * 涂鸦「在预览窗口中绘制」的授权态该不该保留。
 *
 * 规则只有一条：**授权态只在那条涂鸦片段仍被选中时有效**。
 *
 * 为什么必须自愈而不是靠调用方记得清：退出绘制的按钮长在该片段的属性面板上
 * （Inspector）和预览的绘制 HUD 上（PreviewDoodle），而这两处都只在**该片段被选中时**
 * 才渲染。用户一旦去点了别的片段，按钮就消失了，授权态却还开着 ——
 * 引擎会一直把这条涂鸦按 progress=1 画（`engine.ts` 的涂鸦扫描里那个
 * `doodleAuthoringClipId === clip.id` 分支），预览里永远是全量笔迹、看不到绘制动画，
 * 而导出是另一个引擎实例、authoring 为 null，于是**预览和成片方向相反**。
 * 更糟的是此时没有任何入口能把它关掉。
 *
 * 返回一个可以展开进 `set()` 的片段：不需要改动时返回空对象，避免无意义的状态写入。
 */
function doodleDrawAfter(
  state: { doodleDrawClipId: string | null },
  selectedIds: readonly string[]
): { doodleDrawClipId?: string | null } {
  const current = state.doodleDrawClipId
  if (!current) return {}
  return selectedIds.includes(current) ? {} : { doodleDrawClipId: null }
}

/** 已有动画曲线的滑块在播放头处写关键帧。位于片段外时定位到最近的可见帧。 */
/** One update for the inspector and set_clip_props. A keyed field edits the local playhead. */
export function visualPatch(clip: Clip, values: Partial<Record<PictureKey | 'clipOpacity', number>>, playhead: number): Partial<Clip> {
  const patch: Partial<Clip> = {}
  for (const key of Object.keys(values) as (PictureKey | 'clipOpacity')[]) {
    const value = values[key]
    if (typeof value !== 'number' || !Number.isFinite(value)) continue
    const tracks = animatedParamEdit({ ...clip, ...patch }, key, value, playhead)
    if (tracks) patch.paramTracks = tracks
    else if (key === 'clipOpacity') patch.opacity = value
    else patch.picture = { ...(patch.picture ?? clip.picture), [key]: value }
  }
  return patch
}

function animatedParamEdit(clip: Clip, key: string, value: MotionParamValue, playhead: number) {
  const track = clip.paramTracks?.[key]
  if (!track?.length || typeof value !== 'number') return
  const frame = Math.min(clipDurationFrames(clip) - 1, Math.max(0, Math.round(playhead - clip.startFrame)))
  const existing = track.find(point => point.frame === frame)
  const points = [...track.filter(point => point.frame !== frame), { ...existing, frame, value }]
  return { ...clip.paramTracks, [key]: points.sort((a, b) => a.frame - b.frame) }
}

function locateClip(
  project: Project,
  clipId: string,
  timelineId?: string
): { clip: Clip; timelineId: string } | null {
  const timelines = timelineId
    ? project.timelines.filter((timeline) => timeline.id === timelineId)
    : project.timelines
  for (const timeline of timelines) {
    const clip = timeline.clips.find((item) => item.id === clipId)
    if (clip) return { clip, timelineId: timeline.id }
  }
  // 找不到片段是几十个 action 的共同空操作出口（改参数、打关键帧、移动都会静默失败）。
  // 这里统一点名，「为什么我调了参数没反应」才有线索。
  storeNoop('editor', 'locateClip', '找不到该片段', {
    clipId,
    指定时间线: timelineId,
    候选时间线数: timelines.length,
    该时间线片段数: timelines.reduce((sum, item) => sum + item.clips.length, 0)
  })
  return null
}

function updateClip(project: Project, clipId: string, patch: Partial<Clip>, timelineId?: string): Project {
  const found = locateClip(project, clipId, timelineId)
  if (!found) return project
  return mapTimeline(project, found.timelineId, (timeline) => ({
    ...timeline,
    clips: timeline.clips.map((clip) => (clip.id === clipId ? { ...clip, ...patch } : clip))
  }))
}

/**
 * 「包装」片段（效果 / 动效 / 贴纸）该落到哪条轨 —— 请求的那条空着就用它，
 * 被占了就往**上**找一条空闲的画面轨，都没有就在请求轨上方新建一条。
 *
 * ## 为什么需要这一层
 *
 * 这三类片段在冲突判定里是「不占轨道空间」的（`isPassthroughAsset`）。
 * 这对**渲染**是对的 —— 它们本来就该压在画面上、可以和画面共存。
 * 但它让**落点**逻辑失了效：`resolveUnoccupiedStart` 不会把它们推开，
 * 于是十几个效果全部重叠糊在同一条轨的同一行上，点不中、拖不动，
 * 也没法靠上下位置调叠加顺序。
 *
 * 冲突判定说「能叠」，落点策略得说「别叠」。这个函数就是落点策略。
 *
 * ## 为什么必须往上而不是往下
 *
 * 效果只向下找它作用的画面层（见预览引擎的 `effectTargetIndex`）。
 * 轨道数组里越靠前越靠上，放到宿主下面就找不到目标，效果直接失效。
 *
 * @returns `tracks` 有值表示新建了轨道，调用方要把它一起写进同一个 `set`
 *   （这样「建轨 + 落片」只占一步撤销）
 */
function resolveFxLane(
  timeline: Timeline,
  requestedTrackId: string,
  fromFrame: number,
  toFrame: number
): { trackId: string; tracks?: Track[]; createdName?: string } {
  const from = Math.min(fromFrame, toFrame)
  const to = Math.max(fromFrame, toFrame)
  const busy = (trackId: string): boolean =>
    timeline.clips.some((clip) => {
      if (clip.trackId !== trackId) return false
      const end = clip.startFrame + Math.max(0, clip.outFrame - clip.inFrame)
      return clip.startFrame < to && from < end
    })

  // 请求的轨道在这段时间空着 → 就用它。这一步不能省，否则空轨也会被跳过、白开一条新轨
  if (!busy(requestedTrackId)) return { trackId: requestedTrackId }

  const upper = findOverlayTrackWithRoom(timeline, requestedTrackId, from, to)
  if (upper) return { trackId: upper.id }

  const inserted = insertTrackRelative(timeline.tracks, requestedTrackId, 'above')
  if (!inserted) return { trackId: requestedTrackId }
  return { trackId: inserted.track.id, tracks: inserted.tracks, createdName: inserted.track.name }
}

/**
 * **效果**（调色 / 变换 / 滤镜）的落点：和 `resolveFxLane` 的区别是它保证效果作用到宿主。
 *
 * `resolveFxLane` 被占时往上找第一条空轨，中间隔着动效标题也照样越过去 ——
 * 效果往下找目标时就先碰到标题，调色调到了字上、「变换」把标题挪出画面。
 * 这里改走 `findEffectLaneForHost`：只越过「这段时间里只有效果」的轨，
 * 碰到画面/动效就在它下面新建一条，让效果紧贴宿主。
 *
 * 请求的轨在这段时间空着（用户把效果直接拖到一条空轨上）时照旧用它 —— 那是明确的意图。
 */
function resolveEffectLane(
  project: Project,
  timeline: Timeline,
  requestedTrackId: string,
  fromFrame: number,
  toFrame: number
): { trackId: string; tracks?: Track[]; createdName?: string } {
  const from = Math.min(fromFrame, toFrame)
  const to = Math.max(fromFrame, toFrame)
  const busy = timeline.clips.some((clip) => {
    if (clip.trackId !== requestedTrackId) return false
    const end = clip.startFrame + Math.max(0, clip.outFrame - clip.inFrame)
    return clip.startFrame < to && from < end
  })
  if (!busy) return { trackId: requestedTrackId }
  const found = findEffectLaneForHost(timeline, requestedTrackId, from, to, assetLookup(project))
  if (!found) return resolveFxLane(timeline, requestedTrackId, from, to)
  if ('trackId' in found) return { trackId: found.trackId }
  const inserted = insertTrackRelative(timeline.tracks, found.insertAbove, 'above')
  if (!inserted) return { trackId: requestedTrackId }
  return { trackId: inserted.track.id, tracks: inserted.tracks, createdName: inserted.track.name }
}

export type RemoveTalkingOptions = {
  timelineId?: string
  strictSync?: boolean
  /**
   * 其它轨道跟不跟着走。
   *
   * - `'timeline'`（默认）：**全轨**跟随。被剪掉的时间在所有轨道上都消失，
   *   B-roll / BGM / 字幕 / 分离音频相对人声的位置保持不变。
   * - `'track'`：只动被剪片段所在的那条轨道（改造前的行为）。
   *   保留它是为了「只想修这一条轨、别碰我摆好的其它东西」这种明确意图。
   *
   * 为什么默认要全轨：`'track'` 模式下粗剪剪掉 8 秒，其它轨道一帧都不动，
   * 从剪点开始全部错位 8 秒 —— 这是「AI 剪辑到处是空隙、音画对不上」最直观的来源。
   */
  ripple?: 'track' | 'timeline'
  /** 保留段的最短帧数，传给 keepRangesFromRemoves 消灭碎片 */
  minClipFrames?: number
  /** 历史记录标签。不传就按「AI 粗剪（N 段）」 */
  label?: string
}

function isTrackLocked(project: Project, trackId: string, timelineId?: string): boolean {
  return Boolean(getTimeline(project, timelineId).tracks.find((track) => track.id === trackId)?.locked)
}

/**
 * 定位一条交接点转场：载体片段 + 交接点 + 已挂的转场。
 * 任何一环缺失都是空操作（片段被删、交接点没了、这一端本来就没转场），统一点名。
 */
function locateTransition(
  project: Project,
  slot: TransitionSlot,
  timelineId?: string
): {
  timelineId: string
  timeline: Timeline
  clip: Clip
  junction: TransitionJunction
  transition: ClipTransitionEdge
} | null {
  const found = locateClip(project, slot.clipId, timelineId)
  if (!found) return null
  const timeline = getTimeline(project, found.timelineId)
  const transition = attachedTransition(found.clip, slot.edge)
  if (!transition) {
    storeNoop('editor', 'locateTransition', '这个交接点上没有转场', slot)
    return null
  }
  const junction = findTransitionJunction(timeline.clips, project.assets, slot)
  if (!junction) {
    storeNoop('editor', 'locateTransition', '交接点已不存在（片段被挪走或删掉了）', slot)
    return null
  }
  if (timeline.tracks.find((track) => track.id === found.clip.trackId)?.locked) {
    storeNoop('editor', 'locateTransition', '轨道已锁定', slot)
    return null
  }
  return { timelineId: found.timelineId, timeline, clip: found.clip, junction, transition }
}

/**
 * 清掉已经不该存在的转场，两种情况：
 *
 * 1. **交接点没了**。一个剪切点最多挂一条转场，靠的是「入点交接只在前面没有紧邻画面时才成立」
 *    这条归属规则。把一段画面挪到贴住前一段之后，它的 `transitionIn` 就不再被枚举成交接点 ——
 *    时间线上画不出来、点不到、也改不了，只剩一份写进存档的死数据。
 * 2. **交叉过渡失去了另一半**。加在两段之间的转场（paired），在其中一段被删掉 / 挪走 / 裁开之后
 *    就没有意义了。这里跟常规剪辑软件一致直接删掉，而不是让它悄悄退化成「淡向下层画面 / 黑场」——
 *    那是在用户不知情的前提下改变成品画面。
 *
 * 会破坏邻接关系的编辑（移动、裁剪、删片段）之后各调一次。删掉的转场跟着那一步一起撤销。
 */
export function pruneOrphanTransitions(
  project: Project,
  timelineId: string
): { project: Project; lostPartner: number; dormant: number } {
  const timeline = getTimeline(project, timelineId)
  const junctions = listTransitionJunctions(timeline.clips, project.assets)
  const live = new Map(
    junctions.map((item) => [transitionSlotKey({ clipId: item.clipId, edge: item.edge }), item])
  )
  const detail: string[] = []
  let lostPartner = 0
  let dormant = 0
  const kill = (clip: Clip, edge: TransitionEdge): boolean => {
    const transition = attachedTransition(clip, edge)
    if (!transition) return false
    const junction = live.get(`${clip.id}:${edge}`)
    if (!junction) {
      dormant += 1
      detail.push(`${clip.id}:${edge}（交接点已不存在）`)
      return true
    }
    if (transitionLostPartner(junction, transition)) {
      lostPartner += 1
      detail.push(`${clip.id}:${edge}（${transition.id} 失去了另一半画面）`)
      return true
    }
    return false
  }
  const clips = timeline.clips.map((clip) => {
    const killIn = kill(clip, 'in')
    const killOut = kill(clip, 'out')
    if (!killIn && !killOut) return clip
    return {
      ...clip,
      transitionIn: killIn ? undefined : clip.transitionIn,
      transitionOut: killOut ? undefined : clip.transitionOut
    }
  })
  if (!detail.length) return { project, lostPartner, dormant }
  storeAction('editor', 'pruneOrphanTransitions', {
    失去另一半: lostPartner,
    交接点消失: dormant,
    明细: detail.slice(0, 8)
  })
  return {
    project: mapTimeline(project, timelineId, (item) => ({ ...item, clips })),
    lostPartner,
    dormant
  }
}

/** 被清掉的转场要在状态栏说一声，否则「我的转场怎么没了」无从解释。 */
function prunedTransitionNote(result: { lostPartner: number; dormant: number }): string {
  const total = result.lostPartner + result.dormant
  if (!total) return ''
  return result.lostPartner
    ? `，已删掉 ${result.lostPartner} 条失去另一半画面的转场（Ctrl+Z 可撤销）`
    : `，已清掉 ${total} 条失效的转场`
}

function writeTransition(
  project: Project,
  slot: TransitionSlot,
  value: ClipTransitionEdge,
  timelineId: string
): Project {
  return updateClip(
    project,
    slot.clipId,
    slot.edge === 'out' ? { transitionOut: value } : { transitionIn: value },
    timelineId
  )
}

/**
 * 这条转场为了让窗口居中、两侧都用真实帧，还需要两侧各让出多少帧。
 *
 * **只用于给 UI 算「要不要显示那个按钮」和「按下去会付什么代价」。**
 * 加转场 / 改时长 / 改对齐都不会自动调用它 —— 转场从此不碰任何片段的长度和位置。
 *
 * 背景：转场靠余量（handles）过渡，余量不够时求解器会把窗口整体滑进余量里
 * （见 `resolveJunctionPlan`），代价是窗口不再居中；真要居中就得让两段各让出一点
 * 变成余量，那会缩短时间线总长 —— 这是改变成品，必须由用户显式发起，
 * 不能是「拖了个转场进来」的副作用。
 */
function transitionConcessionNeed(
  project: Project,
  slot: TransitionSlot,
  timelineId?: string
): { need: TransitionConsumed; total: number } {
  const edit = locateTransition(project, slot, timelineId)
  if (!edit) return { need: { out: 0, inn: 0 }, total: 0 }
  const { junction, transition } = edit
  const need = transitionShortfall({
    wanted: transition.durationFrames,
    align: transition.align ?? 'center',
    fps: project.fps,
    out: junction.out,
    inn: junction.inn
  })
  return { need, total: Math.max(0, need.out) + Math.max(0, need.inn) }
}

/**
 * 加转场后的状态栏文案。
 *
 * 同轨片段不能重叠，过渡要靠两侧的素材余量（handles）。余量不够时引擎会自动缩短、
 * 或者靠定格硬撑，这两种情况必须说清楚，否则用户会以为转场坏了。
 */
function transitionStatusText(
  name: string,
  room: ReturnType<typeof transitionRoom> | null,
  fps: number
): string {
  if (!room) return `已加转场「${name}」`
  const sec = (room.effective / Math.max(1, fps)).toFixed(2)
  if (!room.bothSides) {
    return `已加转场「${name}」，这里只有一侧画面，做成 ${sec} 秒的进/出场`
  }
  if (room.stalled) {
    return `已加转场「${name}」，两侧都没有多余的源帧，已做成 ${sec} 秒过渡（其间有一侧会短暂定格；把左边片段的尾巴往回裁、右边片段的头往后裁各一点就完全顺滑了）`
  }
  if (room.effective < room.wanted) {
    return `已加转场「${name}」，素材余量只够 ${sec} 秒，已自动缩短（想更长就把两侧片段各裁掉一些）`
  }
  return `已加转场「${name}」，${sec} 秒`
}

function assetLookup(project: Project): (clip: Clip) => Asset | undefined {
  return (clip) => project.assets.find((asset) => asset.id === clip.assetId)
}

function unoccupiedStart(
  project: Project,
  timeline: Timeline,
  trackId: string,
  startFrame: number,
  durationFrames: number,
  ignoreClipId?: string,
  lane?: 'video' | 'audio'
): number {
  return resolveUnoccupiedStart(
    timeline.clips,
    trackId,
    startFrame,
    durationFrames,
    ignoreClipId,
    assetLookup(project),
    lane
  )
}

/**
 * 按用途拿一条音频轨，没有就新建。
 *
 * 这是所有音频落轨的**唯一**入口 —— 配音、音效、配乐都该走它，
 * 而不是各自 `tracks.find(kind === 'audio')`。那种写法永远命中 A1，
 * 是「音效全堆在配音末尾」的起点。
 *
 * 之所以放在 store 里而不是纯函数：新建轨道要改 state，而 `resolveAudioLane`
 * 是个只读的纯函数（在 project-schema 里）。这里把「查」和「建」缝起来。
 */
function ensureAudioLane(
  get: () => EditorState,
  role: TrackRole,
  fromFrame: number,
  toFrame: number,
  timelineId?: string
): string {
  const project = get().project
  const timeline = getTimeline(project, timelineId)
  const lookup = assetLookup(project)
  /**
   * 先给「没标记、但装的是什么一眼能看出来」的旧轨补上用途。
   *
   * 不补的话新建轨时的纵向排序（配音 → 音效 → 配乐）没有依据：一条装着 TTS 配音的
   * 旧 A1 会被当成「不知道是什么」，新建的音效轨可能被插到它上面去。
   */
  for (const track of timeline.tracks) {
    if (track.kind !== 'audio' || track.role) continue
    const clips = timeline.clips.filter((clip) => clip.trackId === track.id)
    if (!clips.length) continue
    const roles = new Set(clips.map((clip) => inferAudioRole(lookup(clip))))
    const only = roles.size === 1 ? [...roles][0] : undefined
    if (only) get().setTrackRole(track.id, only, timeline.id)
  }
  const fresh = getTimeline(get().project, timeline.id)
  const found = resolveAudioLane(fresh, role, fromFrame, toFrame, assetLookup(get().project))
  if (found) {
    /**
     * 收养一条没标记用途的旧轨时，要把 role 写上去。
     *
     * 不写的话下一次调用又会走「收养」分支、又收养同一条 —— 于是音效和配乐
     * 还是挤在一起，分轨等于没做。
     */
    if (found.role !== role) {
      get().setTrackRole(found.id, role, timeline.id)
    }
    return found.id
  }
  return get().addTrack('audio', timeline.id, role)
}

export function playheadOf(state: Pick<EditorState, 'project' | 'playheads'>, timelineId?: string): number {
  const id = timelineId ?? state.project.activeTimelineId
  return state.playheads[id] ?? 0
}

/**
 * 这条片段的画面进度是「按片段长度算」的吗？是的话**不能分割**。
 *
 * 动效 / 效果 / 贴纸的渲染进度在引擎里都是 `(当前帧 - 片段起点) / 片段长度`
 * （engine.ts 里动效、贴纸、效果三处各一份），和 `inFrame` / `outFrame` 无关。
 * 所以把这种片段切成两半的结果是：**两半各自从头到尾播一遍整个动画** ——
 * 时间线上看着是切开了，画面上是同一个动画突然重播，而且没有任何提示。
 *
 * 普通媒体、字幕、复合片段都不在此列：它们靠 in/out 取内容，切开是有意义的
 * （复合片段里的效果按子时间线自己的长度算进度，不受父片段分割影响）。
 */
export function clipProgressIsLengthBased(clip: Clip): boolean {
  return !clip.element && !clip.motion?.id.startsWith('gpu1-') && Boolean(clip.motion || clip.effect || clip.sticker || clip.transition)
}

/** 片段占的是视频层还是音频层。混合轨两层独立占位，三处都是这同一个三元式 */
function laneOf(clip: Clip): 'video' | 'audio' | undefined {
  if (clip.hasVideo && clip.hasAudio) return undefined
  return clip.hasAudio ? 'audio' : 'video'
}

/**
 * 这条片段占不占轨道空间。
 *
 * 效果 / 贴纸 / 动效 / 转场是「挂在别人身上」的，可以和画面叠在同一段时间上。
 * 涟漪、滚动、滑动三个工具的全部意义都建立在「同轨片段首尾相接、不能重叠」之上，
 * 对不占位的片段它们没有定义：一条贴纸的两端谁都不挨着，去改它的「邻居」
 * 等于凭空裁剪一段压根不相关的画面。
 */
function clipOccupiesTrack(clip: Clip, asset: Asset | undefined): boolean {
  return clipConflictsLane(clip, asset, laneOf(clip))
}

/**
 * 两条片段在**同一条轨道的同一行**上会不会画到一起（拖动 / 裁剪的重叠判定用）。
 *
 * `clipConflictsLane` 回答的是「渲染上能不能共存」—— 效果 / 贴纸 / 动效挂在别人身上工作，
 * 所以它说「永远不冲突」。可时间线是一行一行画的：同轨两条效果拖到一起，就是两块方条叠成一块，
 * 点不中、拖不动、看不出谁在上面。添加时 `resolveFxLane` 已经让它们「别叠」，拖动和裁剪以前没有，
 * 于是「拖着拖着就叠在一起」。这里按**行**判：
 * - 挂载型片段（效果 / 贴纸 / 动效 / 效果链复合）占的是画面那一行；
 * - 普通片段照旧按 `clipConflictsLane`（混合轨里画面行、声音行各自独立）；
 * - 两条只要落在同一行、时间相交就算撞。
 */
function rowOf(clip: Clip, asset: Asset | undefined): 'video' | 'audio' | undefined {
  return isPassthroughAsset(asset) || (!asset && (clip.effect || clip.sticker || clip.motion || clip.transition))
    ? 'video'
    : laneOf(clip)
}

function clipsShareRow(a: Clip, assetA: Asset | undefined, b: Clip, assetB: Asset | undefined): boolean {
  const rowA = rowOf(a, assetA)
  const rowB = rowOf(b, assetB)
  // 音画联动的片段（lane undefined）占整条轨的两行，和谁都同行
  if (rowA === undefined || rowB === undefined) return true
  return rowA === rowB
}

/** 时间区间相交（左闭右开） */
function spansOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd
}

/**
 * 裁剪时这一条两侧的边界：同轨、同一行上紧挨着的前后片段（挂载型也算）。
 * 已经和它叠着的片段不参与（它们既不在前也不在后），所以历史工程里本来就叠着的片段照样能裁，只是不会叠得更多。
 */
function rowNeighborBounds(clip: Clip, clips: Clip[], assetOf: (clip: Clip) => Asset | undefined): { prevEnd: number; nextStart: number } {
  const base = neighborBounds(clip, clips, assetOf)
  let { prevEnd, nextStart } = base
  const own = assetOf(clip)
  const start = clip.startFrame
  const end = clipEndFrame(clip)
  for (const other of clips) {
    if (other.id === clip.id || other.trackId !== clip.trackId) continue
    const otherAsset = assetOf(other)
    // 两边都是普通片段的情况 neighborBounds 已经算过，这里只补挂载型参与的那几对
    if (!isPassthroughAsset(own) && !isPassthroughAsset(otherAsset)) continue
    if (!clipsShareRow(clip, own, other, otherAsset)) continue
    const otherEnd = clipEndFrame(other)
    if (otherEnd <= start) prevEnd = Math.max(prevEnd, otherEnd)
    if (other.startFrame >= end) nextStart = Math.min(nextStart, other.startFrame)
  }
  // 挂载型片段自己被裁时，neighborBounds 会把同轨普通片段也算进来（它不认挂载型），这一步不受影响：
  // 普通片段占画面行，和挂载型同行，本来就该挡住
  return { prevEnd, nextStart }
}

// ── 移除分割 ────────────────────────────────────────────────────────────────

/**
 * a（左）和 b（右）能不能连回一条：同一条片段切出来的（splitOrigin 相同）、同一个素材、同一条轨、
 * 时间线上首尾相接、素材里也首尾相接（a 的出点 = b 的入点）、音画流和音速一致。
 *
 * 最后一条「素材里首尾相接」把两种情况挡在外面：中间那段被删了再把后一段拖过来接上
 * （时间线上相接，素材里断开）；以及两段本来就不连续的素材片段。
 */
function splitPairJoinable(a: Clip, b: Clip): boolean {
  return (
    Boolean(a.splitOrigin) &&
    a.id !== b.id &&
    a.splitOrigin === b.splitOrigin &&
    a.assetId === b.assetId &&
    a.trackId === b.trackId &&
    clipEndFrame(a) === b.startFrame &&
    a.outFrame === b.inFrame &&
    a.hasVideo === b.hasVideo &&
    a.hasAudio === b.hasAudio &&
    (a.audio?.speed ?? 1) === (b.audio?.speed ?? 1)
  )
}

/** 能和这一条连回去的前一段 / 后一段（右键菜单「移除分割」用） */
export function splitJoinNeighbors(clips: Clip[], clipId: string): { prev: Clip | null; next: Clip | null } {
  const clip = clips.find((item) => item.id === clipId)
  if (!clip?.splitOrigin) return { prev: null, next: null }
  return {
    prev: clips.find((item) => splitPairJoinable(item, clip)) ?? null,
    next: clips.find((item) => splitPairJoinable(clip, item)) ?? null
  }
}

/** 两段除了位置 / 关键帧 / 交接点之外的属性是不是一样（不一样就提醒一句：连回去以左段为准） */
function splitPairDiffers(a: Clip, b: Clip): boolean {
  const strip = (clip: Clip): string => {
    const {
      id: _id,
      startFrame: _start,
      inFrame: _in,
      outFrame: _out,
      markers: _markers,
      volumeKeyframes: _vk,
      paramTracks: _pt,
      transitionIn: _ti,
      transitionOut: _to,
      detachedFromClipId: _det,
      retimeSource: _retime,
      audio,
      ...rest
    } = clip
    const { fadeInFrames: _fi, fadeOutFrames: _fo, fadeInOffsetFrames: _fio, fadeOutOffsetFrames: _foo, ...audioRest } = audio ?? {}
    return JSON.stringify({ ...rest, audio: audioRest })
  }
  return strip(a) !== strip(b)
}

/**
 * 把切开的两段拼回一条：左段的属性为准，右段的标记 / 音量关键帧 / 参数关键帧平移回接在后面，
 * 出点、出点转场、淡出取右段的（它们本来就是属于原片段尾巴的）。
 * 切点上那一对边界关键帧（分割时两边各补了一个）合并成一个，保留右段那个（它带着原来那一段的插值方式）。
 */
function mergeSplitPair(a: Clip, b: Clip): Clip {
  const leftLen = clipDurationFrames(a)
  const markers = [...(a.markers ?? []), ...(b.markers ?? []).map((marker) => ({ ...marker, frame: marker.frame + leftLen }))]
  const volumeKeys = [
    ...(a.volumeKeyframes ?? []).filter((key) => key.frame < leftLen),
    ...(b.volumeKeyframes ?? []).map((key) => ({ ...key, frame: key.frame + leftLen }))
  ]
  let paramTracks: Clip['paramTracks'] = undefined
  const keys = new Set([...Object.keys(a.paramTracks ?? {}), ...Object.keys(b.paramTracks ?? {})])
  if (keys.size) {
    const out: NonNullable<Clip['paramTracks']> = {}
    for (const key of keys) {
      const left = (a.paramTracks?.[key] ?? []).filter((point) => point.frame < leftLen)
      const right = (b.paramTracks?.[key] ?? []).map((point) => ({ ...point, frame: point.frame + leftLen }))
      // 只有一边有关键帧：另一边原来就是静态值，照样拼（这一侧的曲线从边界点延续过去）
      const merged = [...left, ...right].sort((x, y) => x.frame - y.frame)
      if (merged.length) out[key] = merged
    }
    paramTracks = Object.keys(out).length ? out : undefined
  }
  const audio = a.audio || b.audio ? { ...(a.audio ?? {}), fadeOutFrames: b.audio?.fadeOutFrames, fadeOutOffsetFrames:b.audio?.fadeOutOffsetFrames } : undefined
  return {
    ...a,
    outFrame: b.outFrame,
    transitionOut: b.transitionOut,
    markers: markers.length ? markers : undefined,
    volumeKeyframes: volumeKeys.length ? volumeKeys : undefined,
    paramTracks,
    ...(audio ? { audio: audio as Clip['audio'] } : {})
  }
}

/**
 * 在片段列表里把 a、b 连成一条，连带它们的分离音频（或分离音频的画面）一起连。
 * 返回新的片段列表、连好之后那条的 id（= a.id），以及两段属性是否不同。
 */
function joinSplitPair(clips: Clip[], a: Clip, b: Clip): { clips: Clip[]; id: string; differs: boolean } {
  const replacePair = (list: Clip[], left: Clip, right: Clip, patch?: Partial<Clip>): Clip[] => {
    const merged = { ...mergeSplitPair(left, right), ...(patch ?? {}) }
    return list.filter((item) => item.id !== right.id).map((item) => (item.id === left.id ? merged : item))
  }
  let next = replacePair(clips, a, b)
  const differs = splitPairDiffers(a, b)
  // 连的是画面、音频分离出去了：两半各自的分离音频也连上（连不上的也改指向合并后的这条）
  if (a.hasVideo && !a.hasAudio) {
    const leftAudio = next.filter((item) => item.detachedFromClipId === a.id && item.hasAudio && !item.hasVideo)
    const rightAudio = next.filter((item) => item.detachedFromClipId === b.id && item.hasAudio && !item.hasVideo)
    for (const right of rightAudio) {
      const left = leftAudio.find((item) => splitPairJoinable(item, right))
      next = left
        ? replacePair(next, left, right, { detachedFromClipId: a.id })
        : next.map((item) => (item.id === right.id ? { ...item, detachedFromClipId: a.id } : item))
    }
  }
  // 连的是分离出去的音频：它们各自的画面也连上
  if (!a.hasVideo && a.hasAudio && a.detachedFromClipId && b.detachedFromClipId && a.detachedFromClipId !== b.detachedFromClipId) {
    const videoA = next.find((item) => item.id === a.detachedFromClipId)
    const videoB = next.find((item) => item.id === b.detachedFromClipId)
    if (videoA && videoB && splitPairJoinable(videoA, videoB)) {
      next = replacePair(next, videoA, videoB).map((item) =>
        item.detachedFromClipId === videoB.id ? { ...item, detachedFromClipId: videoA.id } : item
      )
    }
  }
  return { clips: next, id: a.id, differs }
}

/**
 * 重叠判定里怎么对待「挂在别人身上」的片段（效果 / 贴纸 / 动效 / 转场 / 效果链复合片段）。
 *
 * - `stack`：不占轨道空间，永远放得下。拖动就是这个口径 —— 用户手动把一条效果拖到
 *   另一条效果上，八成是**故意**要叠效果链（引擎也支持同一段画面上叠多轮效果）。
 * - `strict`：同轨道上两条挂载型片段的时间区间不许相交。粘贴用这个口径。
 *   粘贴没有「用户指定的落点」这回事（落点就是原位 + 播放头位移），一旦相交就会精确重合，
 *   时间线上看起来「粘贴的全都重复在一个位置」，而且之后按 id 的操作会命中错的那条。
 *
 * 两种口径下，「挂载型 ↔ 占位型」之间都不算冲突：一条特效压在画面上本来就是它的工作方式。
 */
type OverlayFitMode = 'stack' | 'strict'

/**
 * 一组片段能不能原样落下（不避让、不挪位）。
 *
 * 刻意**不用** `resolveUnoccupiedStart`：那个函数的语义是「找最近的空位」，撞上了会
 * 静默把片段挪到别处 —— 而粘贴需要的恰恰是「撞上了就告诉我」，好去问用户放哪儿。
 * `overlayMode: 'stack'` 时判据和 `moveClips` 的 collides 一致。
 */
function clipsFitAt(
  timeline: Timeline,
  incoming: Clip[],
  assetOf: (clip: Clip) => Asset | undefined,
  overlayMode: OverlayFitMode = 'stack'
): boolean {
  const incomingIds = new Set(incoming.map((clip) => clip.id))
  const others = timeline.clips.filter((clip) => !incomingIds.has(clip.id))
  for (let i = 0; i < incoming.length; i += 1) {
    const clip = incoming[i] as Clip
    const lane = laneOf(clip)
    const passthrough = !clipConflictsLane(clip, assetOf(clip), lane)
    // 效果/贴纸/动效/转场是「挂在别人身上」的，不占轨道空间；只有 strict 口径才查它们
    if (passthrough && overlayMode === 'stack') continue
    const start = clip.startFrame
    const end = clipEndFrame(clip)
    const overlaps = (other: Clip): boolean => {
      if (other.trackId !== clip.trackId) return false
      const otherPassthrough = !clipConflictsLane(other, assetOf(other), lane)
      /**
       * 只有「两条都挂载」或「两条都占位」才算撞在一起。
       *
       * 挂载型和占位型之间互不相干 —— 特效/贴纸/动效本来就是压在画面上工作的，
       * 把它们算成冲突的话，粘贴一条特效会被判定为「原位放不下」而一路抬到新轨道上，
       * 反而离它要作用的画面越来越远。
       */
      if (passthrough !== otherPassthrough) return false
      return start < clipEndFrame(other) && other.startFrame < end
    }
    if (others.some(overlaps)) return false
    /**
     * 这一批**自己之间**也要查。
     *
     * 只查「新片段 vs 已有片段」漏掉一种情况：这一批本身就叠在一起
     * （比如选中集陈旧、或者同一条片段被收了两次），那样会静默把几条片段
     * 摞在同一个位置写进工程 —— 时间线上看起来「粘贴的全都重复在一个位置」，
     * 而且因为没走到冲突分支，弹窗也不会出现。
     */
    for (let j = 0; j < i; j += 1) {
      if (overlaps(incoming[j] as Clip)) return false
    }
  }
  return true
}

/**
 * 「同一组里，这条轨道往上数第 step 条轨道」。
 *
 * 轨道数组的顺序就是屏幕上从上到下，所以「上层」= 下标更小。但**不能**直接 `index - step`：
 * 数组是「字幕组 → 视频组 → 音频组」拼起来的，越过组边界就会把一段音频塞到视频轨上、
 * 或者把画面塞进字幕轨，`clipFitsTrack` 未必都拦得住（纯音频落在混合轨上是合法的）。
 * 所以只在同组里数。
 */
function upperTrackInGroup(tracks: Track[], trackId: string, step: number): Track | null {
  const index = tracks.findIndex((track) => track.id === trackId)
  if (index < 0) return null
  const group = trackGroup((tracks[index] as Track).kind)
  let left = step
  for (let i = index - 1; i >= 0; i -= 1) {
    const candidate = tracks[i] as Track
    if (trackGroup(candidate.kind) !== group) continue
    left -= 1
    if (left === 0) return candidate
  }
  return null
}

/**
 * 播放头处放不下时，给这一组片段找上层轨道。
 *
 * 两步，顺序有意义：
 * 1. **先用同组已有的上层轨道**（由近到远）。不这么做的话，在同一个位置连按几次 Ctrl+V
 *    会每次都新插一条轨，十几次之后轨头列全是空轨。
 * 2. 已有的上层轨道都占着，才在**每条**涉及轨道的正上方各插一条新轨。
 *    刻意插在「原轨道正上方」而不是「整组最顶上」：这样粘出来的副本紧贴着源轨道，
 *    多选跨轨粘贴时组内的上下关系也照原样保留。
 *
 * 返回的 `tracks` 是要写回时间线的轨道数组（第 1 步里就是原数组），`remap` 是
 * 源轨道 id → 目标轨道 id。
 */
function resolveAboveTracks(
  timeline: Timeline,
  placed: Clip[],
  assetOf: (clip: Clip) => Asset | undefined,
  overlayMode: OverlayFitMode = 'stack'
): { tracks: Track[]; remap: Map<string, string>; created: number } | null {
  const sourceTrackIds = [...new Set(placed.map((clip) => clip.trackId))]
  const trackById = new Map(timeline.tracks.map((track) => [track.id, track]))
  for (let step = 1; step <= timeline.tracks.length; step += 1) {
    const remap = new Map<string, string>()
    let reachable = true
    for (const trackId of sourceTrackIds) {
      const dest = upperTrackInGroup(timeline.tracks, trackId, step)
      if (!dest || dest.locked) {
        reachable = false
        break
      }
      remap.set(trackId, dest.id)
    }
    if (!reachable) continue
    const lifted = placed.map((clip) => ({ ...clip, trackId: remap.get(clip.trackId) ?? clip.trackId }))
    const mismatch = lifted.some((clip) => {
      const dest = trackById.get(clip.trackId)
      return !dest || !clipFitsTrack(dest, clip, assetOf(clip))
    })
    if (mismatch) continue
    if (!clipsFitAt(timeline, lifted, assetOf, overlayMode)) continue
    return { tracks: timeline.tracks, remap, created: 0 }
  }
  /**
   * 现有上层轨道都放不下 —— 各插一条新轨。
   * 必须接住 `insertTrackRelative` 返回的数组再插下一条：它每次都会跑
   * `normalizeTrackLayout`（重排 + 重命名），拿旧数组接着插会丢掉上一次的结果。
   */
  let tracks = timeline.tracks
  const remap = new Map<string, string>()
  for (const trackId of sourceTrackIds) {
    const inserted = insertTrackRelative(tracks, trackId, 'above')
    if (!inserted) continue
    tracks = inserted.tracks
    remap.set(trackId, inserted.track.id)
  }
  if (!remap.size) return null
  return { tracks, remap, created: remap.size }
}

/**
 * 这条片段的出点最多能到哪一帧。
 *
 * 静帧和程序化素材没有「素材帧数」这回事 —— 画面是按片段长度现算出来的，
 * 所以可以随意拉长。普通媒体以素材时长封顶，已制作的延时或定格可以拉回原有出点。
 *
 * **字幕也在此列**。字幕的画面完全由 `paintSubtitleText` 按片段长度绘制
 * （engine.ts 里 `capTotal = clipDurationFrames(clip)`），素材上那个 `durationFrames`
 * 只是新建时的初始长度。把它当上限的后果很具体：一条字幕只能改短、**永远拉不长**，
 * 而字幕面板里也没有改时长的入口 —— 想让一句话多停一秒就完全没有办法。
 *
 * 裁剪、涟漪、滚动、滑动四处共用这一个上限，口径只有这一份。
 */
export function maxOutFrameOf(clip: Clip, asset: Asset, fps: number): number {
  const generated =
    asset.kind === 'image' ||
    asset.kind === 'motion' ||
    asset.kind === 'effect' ||
    asset.kind === 'sticker' ||
    asset.kind === 'subtitle'
  if (!generated) return clipMediaLimit(clip, asset)
  return Math.max(asset.durationFrames, clip.inFrame + Math.round(Math.max(1, fps) * 600))
}

function keepExtendedOut(clip: Clip, asset?: Asset): Pick<Clip, 'extendedOutFrame'> {
  if (asset?.kind !== 'video' || clip.outFrame <= Math.max(asset.durationFrames, clip.extendedOutFrame ?? 0)) return {}
  return { extendedOutFrame: clip.outFrame }
}

/**
 * 改一条片段引用的素材区间，并把「相对片段起点」的附属数据一起搬好。
 *
 * 标记、音量关键帧、参数关键帧的 frame 都是**相对片段起点**的，入点一动它们就必须整体平移，
 * 否则曲线相对画面内容漂移（一个本来在第 10 帧开始缩放的动画，头上裁掉 10 帧之后
 * 就变成「一进片段已经在缩放中途」）。`trimClip` 里逐字写过一遍，涟漪 / 滚动 / 滑移
 * 三个工具都要同一套处理，所以收在这里一处。
 *
 * **不碰 `startFrame`**：片段在时间线上的位置由各工具自己决定（滑移不动、滚动要动）。
 */
function retainElementRange(clip: Clip, asset?: Asset): Pick<Clip, 'element'> {
  if (!clip.element || clip.element.sampleRange || asset?.kind === 'video' || asset?.kind === 'audio') return {}
  return { element: { ...clip.element, sampleRange: [clip.inFrame, clip.outFrame] } }
}

function retimeClipEdges(clip: Clip, nextIn: number, nextOut: number, asset?: Asset): Clip {
  // 头部相对老位置往后挪了多少帧（裁掉头部为正，往前放出余量为负）
  const headShift = nextIn - clip.inFrame
  const nextDuration = Math.max(1, nextOut - nextIn)
  const markers = (clip.markers ?? [])
    .map((marker) => ({ ...marker, frame: marker.frame - headShift }))
    .filter((marker) => marker.frame >= 0 && marker.frame < nextDuration)
  const volumeKeyframes = sliceVolumeKeyframes(clip,headShift,nextDuration)
  return {
    ...clip,
    inFrame: nextIn,
    outFrame: nextOut,
    markers: markers.length ? markers : undefined,
    volumeKeyframes: volumeKeyframes.length ? volumeKeyframes : undefined,
    ...keepExtendedOut(clip, asset),
    ...retainElementRange(clip, asset),
    ...sliceRetimeSource(clip, headShift, nextDuration),
    paramTracks: shiftParamTracks(clip.paramTracks, headShift, nextDuration)
  }
}

/**
 * 「联动组」：这条片段 + 分离出去的音频（或音频对应的源视频）。
 *
 * `moveClips` / `copySelectedClips` / `splitClipAt` 都把这一对当整体处理，
 * 涟漪和滑移也必须一致 —— 只改视频那一半的话，画面裁短了声音没跟上，当场音画错位。
 */
function linkedClipGroup(clip: Clip, clips: Clip[]): Clip[] {
  const group = new Map<string, Clip>([[clip.id, clip]])
  for (const partner of findDetachedAudioClips(clip, clips)) group.set(partner.id, partner)
  const source = findSourceVideoClip(clip, clips)
  if (source) group.set(source.id, source)
  return [...group.values()]
}

/**
 * 滚动剪辑要用到的东西：这一刀两侧的片段，以及这一刀能左右移动的区间。
 *
 * `edge` 说的是 `clip` 的哪一侧：`out` 表示 clip 是这一刀的左边那段，`in` 表示它是右边那段。
 * 两侧必须**紧贴**（端点严格相等），中间有空隙就不存在一个共同的剪切点，返回 null。
 */
function rollBounds(
  clip: Clip,
  clips: Clip[],
  assetOf: (clip: Clip) => Asset | undefined,
  fps: number,
  edge: 'in' | 'out'
): { cut: number; left: Clip; right: Clip; low: number; high: number } | null {
  const lane = laneOf(clip)
  const cut = edge === 'out' ? clipEndFrame(clip) : clip.startFrame
  const sameTrack = clips.filter(
    (item) =>
      item.trackId === clip.trackId &&
      item.id !== clip.id &&
      // 效果/贴纸/动效不占轨道空间，也不构成剪切点
      clipConflictsLane(item, assetOf(item), lane)
  )
  const left = edge === 'out' ? clip : sameTrack.find((item) => clipEndFrame(item) === cut) ?? null
  const right = edge === 'out' ? sameTrack.find((item) => item.startFrame === cut) ?? null : clip
  if (!left || !right) return null
  const leftAsset = assetOf(left)
  if (!leftAsset) return null
  /**
   * 上下界由四件事一起决定：
   * 往右滚 = 左段加长（受左段素材余量限制）+ 右段缩短（至少留 1 帧）；
   * 往左滚 = 左段缩短（至少留 1 帧）+ 右段加长（受右段入点能退到 0 的限制）。
   */
  const high = Math.min(
    maxOutFrameOf(left, leftAsset, fps) - left.outFrame,
    clipDurationFrames(right) - 1
  )
  const low = Math.max(-(clipDurationFrames(left) - 1), -right.inFrame)
  return { cut, left, right, low, high }
}

/**
 * 滑动剪辑要用到的东西：紧贴的前后邻居，以及这条片段能左右移动的区间。
 *
 * 「紧贴」的定义是**端点严格相等**。中间有空隙就不算邻居 —— 那一侧的位移由空隙自己吸收，
 * 上限来自更远处那个片段（或时间线起点），这样滑动在「三段连排」和「片段之间有留白」
 * 两种摆法下都不会把别人挤掉。
 *
 * @param exclude 不参与邻居判定的片段（联动组的其它成员：它们和本段同步移动，不可能相撞）
 */
function slideBounds(
  clip: Clip,
  clips: Clip[],
  assetOf: (clip: Clip) => Asset | undefined,
  fps: number,
  exclude: Set<string>
): { prev: Clip | null; next: Clip | null; low: number; high: number } {
  const lane = laneOf(clip)
  const sameTrack = clips.filter(
    (item) =>
      item.trackId === clip.trackId &&
      item.id !== clip.id &&
      !exclude.has(item.id) &&
      // 效果/贴纸/动效不占轨道空间，也不构成交接点
      clipConflictsLane(item, assetOf(item), lane)
  )
  const end = clipEndFrame(clip)
  const prev = sameTrack.find((item) => clipEndFrame(item) === clip.startFrame) ?? null
  const next = sameTrack.find((item) => item.startFrame === end) ?? null

  // 起点不能滑到 0 之前
  let low = -clip.startFrame
  let high = Number.POSITIVE_INFINITY

  if (prev) {
    const prevAsset = assetOf(prev)
    // 往右滑 = 前一段要加长（受它的素材余量限制）；往左滑 = 前一段要缩短（至少留 1 帧）
    // 素材查不到（工程数据坏了）时按「一帧都加不长」处理：宁可滑不动，也不要把出点写到素材之外
    high = Math.min(high, prevAsset ? maxOutFrameOf(prev, prevAsset, fps) - prev.outFrame : 0)
    low = Math.max(low, -(clipDurationFrames(prev) - 1))
  } else {
    // 前面没有紧贴的片段：往左最多滑到前面那个片段的末尾，空隙自己变小
    let prevEnd = 0
    for (const item of sameTrack) {
      const itemEnd = clipEndFrame(item)
      if (itemEnd <= clip.startFrame) prevEnd = Math.max(prevEnd, itemEnd)
    }
    low = Math.max(low, prevEnd - clip.startFrame)
  }

  if (next) {
    // 往右滑 = 后一段要缩短（至少留 1 帧）；往左滑 = 后一段的入点要往前退（退到 0 为止）
    high = Math.min(high, clipDurationFrames(next) - 1)
    low = Math.max(low, -next.inFrame)
  } else {
    let nextStart = Number.POSITIVE_INFINITY
    for (const item of sameTrack) {
      if (item.startFrame >= end) nextStart = Math.min(nextStart, item.startFrame)
    }
    if (Number.isFinite(nextStart)) high = Math.min(high, nextStart - end)
  }
  return { prev, next, low, high }
}

/**
 * 造一条片段副本。哪些字段必须动，逐条说明：
 *
 * - `id`：必须新建。两条片段同 id 的话，之后任何按 id 的操作都会命中错的那条。
 * - `transitionIn` / `transitionOut`：必须清。它们描述的是「和同轨相邻片段的交接点」，
 *   副本的邻居不一样，照抄就是一条悬空的半截转场（`unlinkSelectedAudio` 和 `splitClip`
 *   出于同样的理由各自清掉了对应的那一端）。
 * - `transition`：老工程迁移遗留字段，新数据不再写入，一律丢掉。
 * - `detachedFromClipId`：指向「这段音频是从哪条视频分离出来的」。照抄会让副本音频和
 *   **原**视频被 `moveClips` 拉成一组一起移动 —— 之后拖任何一方都会带走不相干的原片段。
 *   同一批里有对应的视频副本就重映射到它，否则清掉。
 * - `markers` / `volumeKeyframes` / `paramTracks`：frame 都是相对片段起点的，值照抄；
 *   但必须**克隆数组** —— `{...clip}` 是浅拷贝，不克隆就是两条片段共享同一个数组对象，
 *   改一条的关键帧会同时改到另一条。
 */
function cloneClip(clip: Clip, idMap: Map<string, string>): Clip {
  const nextId = idMap.get(clip.id) ?? createId('clip')
  const paramTracks = clip.paramTracks
    ? Object.fromEntries(
      Object.entries(clip.paramTracks).map(([key, points]) => [key, points.map((point) => ({ ...point }))])
    )
    : undefined
  const detachedFrom = clip.detachedFromClipId ? idMap.get(clip.detachedFromClipId) : undefined
  return {
    ...clip,
    id: nextId,
    transitionStrip:clip.transitionStrip?{...clip.transitionStrip,anchorId:idMap.get(clip.transitionStrip.anchorId)??clip.transitionStrip.anchorId}:undefined,
    matteSource:clip.matteSource?{...clip.matteSource,effectClipId:idMap.get(clip.matteSource.effectClipId)??clip.matteSource.effectClipId}:undefined,
    markers: clip.markers ? clip.markers.map((marker) => ({ ...marker })) : undefined,
    volumeKeyframes: clip.volumeKeyframes ? clip.volumeKeyframes.map((key) => ({ ...key })) : undefined,
    paramTracks,
    audio: clip.audio ? { ...clip.audio } : undefined,
    motion: clip.motion ? { ...clip.motion, params: { ...clip.motion.params } } : undefined,
    effect: clip.effect ? { ...clip.effect, params: { ...clip.effect.params } } : undefined,
    sticker: clip.sticker ? { ...clip.sticker, params: { ...clip.sticker.params } } : undefined,
    transition: undefined,
    transitionIn: undefined,
    transitionOut: undefined,
    detachedFromClipId: detachedFrom
  }
}

const initialProject = createEmptyProject()

/** 正在试改（见 trialEdit）：action 读写的都是这份状态，不碰 store 本身 */
let trial: { state: EditorState } | null = null

export type TrialResult = {
  /** 试改出来的工程；action 没改工程（找不到片段、值没变、早退）是 null */
  project: Project | null
  /** 试改期间 store 被绕过 action 的路径直接改了（useEditor.setState）：那一下已经真写进去了 */
  leaked: boolean
}

/**
 * 试改：照常调 action（同一份代码、同一套校验），算出改完的工程，但**不写进 store** ——
 * 订阅者一个都不会被叫到：面板不重渲染、不记撤销、不标脏、不触发自动保存。
 *
 * 给取色拖动中的实时预览用（见 ColorInput）：取色弹窗和页面共用主线程，拖色板时每一下都写 store 的话，
 * 时间线、属性面板这些订阅整份工程的大组件每一下都整体重渲染，弹窗跟着一顿一顿的。
 * 拖动中只把试改出来的工程交给预览引擎画，弹窗关掉才真正调一次 action（一步撤销，撤回拖动之前）。
 *
 * 试改期间 action 里的 get() 读到的是试改中的状态，所以同一次 run 里连着调几个 action 也是累加的。
 * 嵌套调用不再另开试改（直接在外层那次里跑）。
 */
export function trialEdit(run: () => void): TrialResult {
  if (trial) {
    run()
    return { project: null, leaked: false }
  }
  const base = useEditor.getState()
  const session = { state: base }
  trial = session
  try {
    run()
  } finally {
    trial = null
  }
  const leaked = useEditor.getState().project !== base.project
  return { project: session.state.project !== base.project ? session.state.project : null, leaked }
}

/**
 * 剪辑前先出效果图（lib/preEdit/preEditSession.ts）：AI 的一次工具调用在试剪副本上真跑，跑的那几秒到几十秒里
 * store 里放的是试剪工程。这段时间另外留一份「真实这一侧」：
 * - 界面（用 useEditor(selector) 的组件）看到的是真实这一侧的工程和选中，不会闪出试剪内容；
 * - 用户这时在界面上的操作（正在派发鼠标 / 键盘 / 输入事件时的 get / set、useEditor.getState / setState）读写真实这一侧；
 * - 后台回写（转写、代理路径、镜头、素材理解）照常写进试剪副本（工具可能正等着用），另外记下来，换回真实工程后再对真实工程写一遍。
 * 换回时调用方用 endPreEditRealSide() 拿到真实这一侧，写回 store，再跑 replays。
 */
type RealSide = { state: EditorState; replays: Array<() => void> }
let realSide: RealSide | null = null
/** 这一下读写该走真实这一侧（试剪调用期间、正在处理用户输入） */
function userSide(): RealSide | null {
  return realSide && isUserInputNow() ? realSide : null
}
/** 换进试剪工程之前调：拍下真实这一侧（之后界面和用户操作都对着它） */
export function beginPreEditRealSide(): void {
  realSide = { state: editorStore.getState(), replays: [] }
}
/** 换回真实工程时调：返回真实这一侧（含试剪期间用户的操作）和要补写的后台回写 */
export function endPreEditRealSide(): RealSide | null {
  const side = realSide
  realSide = null
  return side
}
/** 后台回写的素材数据：试剪期间换回真实工程后再写一遍（素材在真实工程里还在才写） */
function alsoOnReal(assetIds: string[], replay: () => void): void {
  if (!realSide || isUserInputNow()) return
  realSide.replays.push(() => {
    const assets = editorStore.getState().project.assets
    if (assetIds.some((id) => assets.some((asset) => asset.id === id))) replay()
  })
}

// 只有工具入口读这个视图。React、自动保存和用户输入始终看到前台工程。
// 同步 action 内的 get/set 使用同一目标，await 期间不保留任何全局时间线切换。
let actionTarget: ToolSession | undefined
function insideTarget<T>(target: ToolSession | undefined, action: () => T): T {
  const outer = actionTarget
  actionTarget = target
  try {
    return action()
  } finally {
    actionTarget = outer
  }
}

const views = new WeakMap<Project, Map<string, Project>>()

function targetView(state: EditorState, target?: ToolSession): EditorState {
  if (!target) return state
  if (target.signal?.aborted) throw new DOMException('操作已停止', 'AbortError')
  if (target.projectEpoch !== undefined && target.projectEpoch !== state.projectEpoch) {
    throw new Error('工程已更换，已取消原工程的操作')
  }
  const id = target.timelineId
  if (!id) return state
  const project = state.project
  if (!project.timelines.some((t) => t.id === id)) throw new Error('对话绑定的时间线已删除，请重新选择')
  if (id === project.activeTimelineId) return state
  let byId = views.get(project)
  if (!byId) views.set(project, byId = new Map())
  let view = byId.get(id)
  if (!view) {
    view = { ...project, activeTimelineId: id }
    byId.set(id, view)
  }
  return {
    ...state, project: view, selectedClipId: null, selectedClipIds: [], selectedTrackId: null,
    selectedGap: null, selectedTransition: null, focusedParamTrack: null
  }
}

function targetPatch(
  raw: EditorState,
  target: ToolSession,
  change: Partial<EditorState> | ((state: EditorState) => Partial<EditorState>)
): Partial<EditorState> {
  const view = targetView(raw, target)
  const value = typeof change === 'function' ? change(view) : change
  if (value === view || value === raw) return {}
  const patch = { ...value }
  const foreground = raw.project.activeTimelineId
  const bound = target.timelineId
  const next = patch.project?.activeTimelineId
  const switched = !!bound && !!next && next !== bound
  if (patch.project && bound) {
    if (target.restrictTimeline) {
      for (const timeline of raw.project.timelines) {
        if (timeline.id === bound) continue
        const after = patch.project.timelines.find((t) => t.id === timeline.id)
        if (timeline !== after && (!after || JSON.stringify(timeline) !== JSON.stringify(after))) {
          throw new Error('此工作流只允许编辑自己的时间线')
        }
      }
      if (switched && raw.project.timelines.some((t) => t.id === next)) throw new Error('此工作流不能切到其他任务的时间线')
    }
    if (patch.project === view.project) patch.project = raw.project
    else if (!target.staging && patch.project.activeTimelineId !== foreground && patch.project.timelines.some((t) => t.id === foreground)) {
      patch.project = { ...patch.project, activeTimelineId: foreground }
    }
  }
  if (view !== raw || switched || target.restrictTimeline) {
    delete patch.selectedClipId
    delete patch.selectedClipIds
    delete patch.selectedTrackId
    delete patch.selectedTransition
    delete patch.selectedGap
    delete patch.focusedParamTrack
    delete patch.selectedAssetId
    delete patch.playing
  }
  if (switched && next) {
    target.timelineId = next
    target.onTimelineChange?.(next)
  }
  return patch
}

const editorStore = create<EditorState>((rawSet, rawGet) => {
  // 试改中（trialEdit）：action 读到的是试改中的那份状态；试剪期间用户的操作读真实这一侧
  const get: typeof rawGet = () => (trial ? trial.state : userSide() ? displayState() : targetView(rawGet(), actionTarget))
  // 所有状态变更都过一遍打点：变了哪些键、工程规模前后差异，全部进日志。
  // 语义信息（哪个用户动作、为什么空操作）由下面各 action 里的 storeAction/storeNoop 补。
  const logged = trackedSet<EditorState>('editor', rawSet, rawGet)
  const applyElementParameterEdit = (...args:Parameters<typeof changeElementParameter>):Partial<EditorState> => {
    const result=changeElementParameter(...args)
    if(!('project' in result)||!args[2].element?.node)return result
    const state=get()
    if(!state.selectedClipId&&!state.selectedClipIds.length)return result
    const old=getTimeline(args[0],args[1])
    const next=getTimeline(result.project,args[1])
    if(next.tracks===old.tracks&&next.clips.length===old.clips.length)return result
    const surviving=new Set(next.clips.map(c=>c.id))
    const removed=new Set(old.clips.filter(c=>c.element?.node?.group===args[2].element!.node!.group&&!surviving.has(c.id)).map(c=>c.id))
    if(!removed.size)return result
    const ids=state.selectedClipIds.filter(id=>!removed.has(id))
    const selected=state.selectedClipId
    if(!selected||!removed.has(selected))return {...result,selectedClipIds:ids}
    const replacement=survivingElement(next.clips,old.clips.find(c=>c.id===selected)!)?.id
    if(replacement&&!ids.includes(replacement))ids.push(replacement)
    return {...result,selectedClipIds:ids,selectedClipId:replacement??ids[0]??null}
  }
  /**
   * 选中片段和选中转场是互斥的两种状态，而设片段选中的地方有二十多处
   * （加素材、分割、删除、进出复合片段…都会顺手 `set({ selectedClipId })`）。
   * 逐个去清 selectedTransition 必然会漏，漏了的后果很具体：选中一条转场之后
   * 再拖一个素材进来，按 Del 删掉的是转场而不是刚落下的片段。
   * 所以在这里一次收口：任何一次把 selectedClipId 设成非空的写入，都同时清掉转场选中。
   * selectTransition / attachTransition 自己会把 selectedClipId 置空，方向相反、不冲突。
   */
  const set: typeof logged = (partial, replace?) => {
    if (trial) {
      // 试改：只改试改中的那份状态，store 和它的订阅者都不知道
      const current = trial.state
      const patch = typeof partial === 'function' ? (partial as (state: EditorState) => Partial<EditorState>)(current) : partial
      trial.state = replace ? (patch as EditorState) : { ...current, ...patch }
      return
    }
    const side = userSide()
    if (side) {
      // 试剪期间用户的操作：只改真实这一侧（和上面一样收口选中互斥），再让订阅的组件重读一次
      const patch = { ...(typeof partial === 'function' ? (partial as (state: EditorState) => Partial<EditorState>)(displayState()) : partial) }
      if ('selectedClipId' in patch && patch.selectedClipId && patch.selectedTransition === undefined) patch.selectedTransition = null
      if ((('selectedClipId' in patch && patch.selectedClipId) || ('selectedTransition' in patch && patch.selectedTransition)) && patch.selectedGap === undefined) patch.selectedGap = null
      rawSet(userPatch(side, patch))
      return
    }
    if (actionTarget) {
      const patch = targetPatch(rawGet(), actionTarget, partial)
      insideTarget(undefined, () => logged(patch))
      return
    }
    if (typeof partial === 'object' && partial !== null) {
      const next = partial as Partial<EditorState>
      // 选中空隙也和它们互斥：选了片段 / 转场，空隙的高亮就该灭（同样是二十多处写入，这里一次收口）
      const pickClip = 'selectedClipId' in next && Boolean(next.selectedClipId)
      const pickTransition = 'selectedTransition' in next && Boolean(next.selectedTransition)
      if (pickClip || pickTransition) {
        const patch: Partial<EditorState> = { ...next }
        if (pickClip && next.selectedTransition === undefined) patch.selectedTransition = null
        if (next.selectedGap === undefined) patch.selectedGap = null
        logged(patch as typeof partial, replace as never)
        return
      }
    }
    logged(partial, replace as never)
  }
  return {
    project: initialProject,
    projectEpoch: 0,
    playheads: emptyPlayheads(initialProject),
    playing: false,
    selectedClipId: null,
    selectedClipIds: [],
    selectedTransition: null,
    selectedGap: null,
    doodleDrawClipId: null,
    setDoodleDraw: (clipId) => set({ doodleDrawClipId: clipId }),
    selectedAssetId: null,
    selectedTrackId: null,
    pixelsPerFrame: 2,
    timelineScrollX: 0,
    keyframePreviewAll: false,
    keyframeEditAll: false,
    focusedParamTrack: null,
    snapEnabled: true,
    previewVolume: 1,
    scrubbing: false,
    gpu: null,
    status: '就绪',
    busy: false,
    projectPage: 'media',
    projectFilePath: null,
    mattingPrompt: null,
    clipboard: null,
    libraryFolderId: null,
    setLibraryFolder: (folderId) => set({ libraryFolderId: folderId }),
    timelineTool: 'select',
    setTimelineTool: (tool) => set({ timelineTool: tool }),
    exportOpen: false,
    setExportOpen: (open) => set({ exportOpen: open }),
    // 启动时是否弹开始页由设置决定，这里的初值只是「还没决定」，由 App 挂载后设定
    startupOpen: false,
    setStartupOpen: (open) => set({ startupOpen: open }),
    customAssetsRev: 0,
    bumpCustomAssets: () => set((state) => ({ customAssetsRev: state.customAssetsRev + 1 })),
    customFocus: null,
    focusCustomAsset: (kind, id) =>
      set((state) => ({ customFocus: { kind, id, rev: (state.customFocus?.rev ?? 0) + 1 } })),
    setProjectPage: (page) => set({ projectPage: page }),
    setProjectFilePath: (path) => set({ projectFilePath: path }),
    setProject: (project) => {
      let next: Project
      try {
        next = parseProject(project)
        registerGsDesigns(next)
      } catch (error) {
        // schema 校验失败会把异常抛给调用方，界面上往往只弹一句话。
        // 这里先把「传进来的工程长什么样」记下来，否则完全无从判断是哪一项不合法。
        storeFail('editor', 'setProject', error, { 传入工程: projectShape(project) })
        throw error
      }
      storeAction('editor', 'setProject', { 工程: projectShape(next), name: next.name })
      // 换成另一份工程后，旧工程的快照一文不值 —— 留着的话按一次 Ctrl+Z 就跳回上一个工程，
      // 那是数据丢失级别的意外。顺带吞掉「切换工程」这一步本身。
      resetHistory('打开/替换工程')
      /**
       * 播放头总线是模块级的，跨工程存活；而下面 `playheads` 是整表清零。
       * 不清总线就会分叉：`livePlayhead()` 返回上一份工程的帧号，
       * 起播点越界后被 `clock.play()` 静默拉回第 0 帧。
       */
      resetPlayheadBus()
      set((state) => ({
        project: next,
        playheads: emptyPlayheads(next),
        busy: false,
        selectedAssetId: null,
        selectedClipIds: [],
        selectedTransition: null,
        focusedParamTrack: null,
        selectedClipId: null,
        selectedTrackId: null,
        selectedGap: null,
        playing: false,
        mattingPrompt: null,
        /**
         * 剪贴板跨工程不保留：快照里的 assetId 在新工程里不存在，粘出来是一条
         * 找不到素材的空片段。
         */
        clipboard: null,
        // 素材页回到根目录：旧工程的文件夹 id 在新工程里不存在
        libraryFolderId: null,
        /**
         * 「换了工程」的显式信号。
         *
         * `Project` 没有 id 字段，而 `project` 引用每次编辑都会变，所以预览层没法
         * 从数据上区分「换工程」和「改了一个参数」—— 这两者要做的事正好相反：
         * 换工程必须重建媒体源，改参数绝不能重建（每次编辑都重建会让拖动卡死）。
         * 用一个只在这里递增的计数器把这件事讲清楚。
         */
        projectEpoch: state.projectEpoch + 1
      }))
    },
    setPlayhead: (frame, timelineId) => {
      const id = timelineId ?? get().project.activeTimelineId
      const next = Math.max(0, Math.floor(frame))
      // 先广播：播放头的显示走命令式绘制（不重渲染），这样跳转也是立刻响应的
      publishPlayhead(id, next)
      if (get().playheads[id] === next) return
      set((state) => ({
        playheads: { ...state.playheads, [id]: next }
      }))
    },
    setPlaying: (playing) => set({ playing }),
    requestPlay: (playing) => {
      if (!playing) {
        set({ playing: false })
        return
      }
      const state = get()
      const pending = pendingMattingAt(state.project, state.project.activeTimelineId, playheadOf(state))
      if (pending) {
        // 「按了空格不播」的唯一原因就是这里，必须能在日志里看到
        storeNoop('editor', 'requestPlay', '播放头上有未应用的抠像效果', {
          effectId: pending.effectId,
          effectName: pending.effectName,
          效果片段: pending.effectClip.id,
          目标片段: pending.targetClip.id,
          playhead: playheadOf(state)
        })
        set({
          playing: false,
          mattingPrompt: pending,
          status: `「${pending.effectName}」还没应用，先抠完再播放`
        })
        return
      }
      set({ playing: true, mattingPrompt: null })
    },
    dismissMattingPrompt: () => set({ mattingPrompt: null }),
    applyMattingResult: (pending, probed, epoch) => {
      const conflict = epoch!==undefined && epoch!==get().projectEpoch ? '工程已切换，未替换片段' : mattingConflict(get().project,pending)
      if (conflict) {
        set({status:conflict})
        return false
      }
      // 注意：磁盘上的抠像缓存文件不会随撤销删除，但工程数据可以完整回滚
      markHistory('应用 AI 抠像')
      const { project } = get()
      const durationFrames = Math.max(1, probed.durationFrames)
      const asset: Asset = {
        id: createId('asset'),
        path: probed.path,
        name: probed.name,
        kind: 'video',
        durationSec: probed.durationSec,
        durationFrames,
        width: probed.width,
        height: probed.height,
        nativeFps: probed.nativeFps,
        ...(probed.mattingMethod ? { mattingMethod: probed.mattingMethod } : {}),
        hasAudio: probed.hasAudio,
        /**
         * 抠像产物恒带透明通道。旧版主进程没回传这个字段，这里不看 probed.alpha、直接标上：
         * 漏标的后果是代理队列把它转成不透明代理，预览里背景抠不掉、描边也消失。
         */
        alpha: true
      }
      let next: Project = { ...project, assets: [...project.assets, asset] }
      const timelineId = pending.timelineId
      const clip = getTimeline(next, timelineId)?.clips.find(item => item.id === pending.targetClip.id)
      if (!clip) {
        set({ status: '找不到被抠像的片段' })
        return false
      }
      const tStart = clip.startFrame
      const tEnd = clipEndFrame(clip)
      const ovStart = pending.overlapStartFrame
      const ovEnd = pending.overlapEndFrame
      const beforeLen = Math.max(0, ovStart - tStart)
      const afterLen = Math.max(0, tEnd - ovEnd)
      const coveredLen = Math.max(1, ovEnd - ovStart)
      const coveredIn = clip.inFrame + (ovStart - tStart)
      const extraIds: string[] = []
      const segments: Clip[] = []
      // 与普通剪切共用相对时钟。移动入点时同步截取标记、淡入淡出、音量和参数关键帧。
      const part = (offset: number, length: number): Clip => ({
        ...retimeClipEdges(clip, clip.inFrame + offset, clip.inFrame + offset + length),
        audio: sliceAudioFades(clip, offset, length)
      })
      /**
       * 交接点转场只留在首尾两段。
       *
       * 这里把一条片段切成 before / covered / after 三段，三段首尾相接。照 `{ ...clip }`
       * 原样复制的话，原来挂在片段两端的转场会被复制到两个新造的内部剪切点上 ——
       * 用户做一次抠像，时间线上凭空多出两条真的会生效的过渡。
       */
      const headOnly = { transitionOut: undefined }
      const tailOnly = { transitionIn: undefined }
      const middleOnly = { transitionIn: undefined, transitionOut: undefined }
      const firstIsBefore = beforeLen > 0
      const lastIsAfter = afterLen > 0
      if (firstIsBefore) {
        const id = createId('clip')
        extraIds.push(id)
        segments.push({
          ...part(0, beforeLen),
          ...headOnly,
          id,
          startFrame: tStart
        })
      }
      // 覆盖段：换成抠像后的素材（复用原片段 id，便于选中/恢复）
      segments.push({
        ...part(beforeLen, coveredLen),
        ...(firstIsBefore && lastIsAfter
          ? middleOnly
          : firstIsBefore
            ? tailOnly
            : lastIsAfter
              ? headOnly
              : {}),
        id: clip.id,
        startFrame: ovStart,
        inFrame: 0,
        outFrame: Math.min(durationFrames, coveredLen),
        assetId: asset.id,
        matteSource: { effectClipId: pending.effectClip.id, mattedAssetId: asset.id, sourceAssetId: pending.targetClip.assetId, sourceInFrame: coveredIn },
        hasAudio: Boolean(clip.hasAudio && asset.hasAudio)
      })
      // 之后的部分：保持原素材
      if (lastIsAfter) {
        const id = createId('clip')
        extraIds.push(id)
        segments.push({
          ...part(beforeLen + coveredLen, afterLen),
          ...tailOnly,
          id,
          startFrame: ovEnd
        })
      }
      next = mapTimeline(next, timelineId, (timeline) =>
        syncTimelineTracks({
          ...timeline,
          clips: timeline.clips.flatMap((entry) => (entry.id === clip.id ? segments : [entry]))
        })
      )
      next = mapTimeline(next, timelineId, (timeline) => ({
        ...timeline,
        clips: timeline.clips.map(item => item.id === pending.effectClip.id && item.effect ? {
          ...item,
          effect: {
            ...item.effect,
            params: {
              ...item.effect.params,
              applied: true,
              mattedAssetId: asset.id,
              sourceAssetId: clip.assetId,
              sourceInFrame: coveredIn,
              sourceOutFrame: coveredIn + coveredLen,
              split: true,
              splitClipIds: JSON.stringify(extraIds),
              origStartFrame: tStart,
              origInFrame: clip.inFrame,
              origOutFrame: clip.outFrame,
              origHasAudio: clip.hasAudio
            }
          }
        } : item)
      }))
      set({
        project: next,
        selectedAssetId: asset.id,
        projectPage: 'media',
        mattingPrompt: null,
        status: `已分段抠像「${asset.name}」（只处理效果条覆盖的片段）`
      })
      return true
    },
    restoreMatting: (clipId) => {
      const state = get()
      const found = clipId
        ? locateClip(state.project, clipId)
        : state.selectedClipId
          ? locateClip(state.project, state.selectedClipId)
          : null
      if (!found) {
        set({ status: '先选中已抠像的片段或抠像效果条' })
        return
      }
      const timeline = getTimeline(state.project, found.timelineId)
      if (!timeline) return
      let effectClip = found.clip
      let targetClipId = ''
      let sourceAssetId = ''
      let mattedAssetId = ''
      if (isMattingEffectId(effectClip.effect?.id)) {
        const params = effectClip.effect?.params ?? {}
        if (!params.applied || !params.sourceAssetId) {
          set({ status: '该抠像效果还没有应用' })
          return
        }
        sourceAssetId = String(params.sourceAssetId)
        mattedAssetId = String(params.mattedAssetId ?? '')
        const target = timeline.clips.find((item) => item.assetId === mattedAssetId && item.matteSource?.effectClipId === effectClip.id)
          ?? timeline.clips.find((item) => item.assetId === mattedAssetId && item.id !== effectClip.id)
        if (!target) {
          set({ status: '找不到被抠像的片段' })
          return
        }
        targetClipId = target.id
      } else {
        const effect = timeline.clips.find(
          (item) =>
            isMattingEffectId(item.effect?.id) &&
            (!found.clip.matteSource || item.id === found.clip.matteSource.effectClipId) &&
            String(item.effect?.params?.mattedAssetId ?? '') === found.clip.assetId
        )
        if (!effect) {
          set({ status: '这个片段没有可恢复的抠像' })
          return
        }
        effectClip = effect
        mattedAssetId = found.clip.assetId
        sourceAssetId = String(effect.effect?.params?.sourceAssetId ?? '')
        targetClipId = found.clip.id
      }
      const source = state.project.assets.find((item) => item.id === sourceAssetId)
      if (!source) {
        set({ status: '原素材已被删除，无法恢复' })
        return
      }
      const params = effectClip.effect?.params ?? {}
      const splitIds: string[] = (() => {
        try {
          const parsed = JSON.parse(String(params.splitClipIds ?? '[]'))
          return Array.isArray(parsed) ? (parsed as string[]) : []
        } catch {
          return []
        }
      })()
      // 只还原这条效果关联的透明片段，不能合并或删除后来移动、替换、另行调整的左右段。
      const linked = timeline.clips.filter(entry => entry.assetId === mattedAssetId &&
        (entry.id === targetClipId || entry.matteSource?.effectClipId === effectClip.id))
      if (!linked.length || timeline.tracks.some(track => track.locked &&
        (track.id === effectClip.trackId || linked.some(entry => entry.trackId === track.id)))) {
        set({ status: '找不到可恢复的片段或所在轨道已锁定' })
        return
      }
      const restored = new Map<string, Clip>()
      for (const entry of linked) {
        const offset = entry.matteSource?.sourceInFrame ?? Number(params.sourceInFrame ?? 0)
        const start = Math.max(0, Number.isFinite(offset) ? offset : 0)
        restored.set(entry.id, {
          ...entry,
          assetId: source.id,
          matteSource: undefined,
          inFrame: start + entry.inFrame,
          outFrame: start + entry.outFrame,
          hasAudio: Boolean(source.hasAudio && (params.origHasAudio ?? entry.hasAudio))
        })
      }
      const siblings = timeline.clips.filter(entry => splitIds.includes(entry.id))
      const parts = [...siblings, ...restored.values()].sort((a, b) => a.startFrame - b.startFrame)
      const first = parts[0]
      const merge = Boolean(params.split) && linked.length === 1 && siblings.length > 0 &&
        siblings.length === splitIds.length && first.inFrame === Number(params.origInFrame) &&
        parts[parts.length - 1].outFrame === Number(params.origOutFrame) &&
        parts.every((part, i) => {
          if (part.assetId !== source.id || part.trackId !== first.trackId || part.matteSource) return false
          if (i === 0) return true
          const prev = parts[i - 1]
          return prev.outFrame === part.inFrame && clipEndFrame(prev) === part.startFrame &&
            !prev.transitionOut && !part.transitionIn && !splitPairDiffers(prev, part)
        })
      if (merge) restored.set(targetClipId, { ...parts.reduce(mergeSplitPair), id: targetClipId })
      markHistory('恢复抠像前素材')
      set({
        project: mapTimeline(state.project, found.timelineId, (item) =>
          syncTimelineTracks({
            ...item,
            clips: item.clips
              .filter(entry => !merge || !splitIds.includes(entry.id))
              .map(entry => {
                const original = restored.get(entry.id)
                if (original) return original
                if (entry.id !== effectClip.id || !entry.effect) return entry
                return {
                  ...entry,
                  effect: {
                    ...entry.effect,
                    params: { ...entry.effect.params, applied: false, mattedAssetId: '', split: false, splitClipIds: '[]' }
                  }
                }
              })
          })
        ),
        selectedClipId: targetClipId,
        status: `已恢复原素材「${source.name}」${merge ? '，分段已合并' : ''}。抠像效果条已保留，可调整后重新应用。`
      })
    },
    // 范围只认 lib/timelineZoom.ts 那一份（以前这里写死 0.2，和时间线滑块的 0.02 对不上）
    setPixelsPerFrame: (value) => set({ pixelsPerFrame: clampTimelineZoom(value) }),
    setSnapEnabled: (value) => set({ snapEnabled: value }),
    setPreviewVolume: (value) => set({ previewVolume: Math.min(1, Math.max(0, value)) }),
    setScrubbing: (scrubbing) => set({ scrubbing }),
    /**
     * 改工程画幅。
     *
     * 和改帧率不同，这个动作**不重算任何帧号**，所以是可逆的、无损的 ——
     * 改回去就还原。但它会改变取景：动效/贴纸/效果的位置参数是归一化坐标，
     * 换画幅后它们相对画面的位置不变、相对内容的位置会变，所以要提示用户复查。
     *
     * 宽高在这里收敛成偶数：导出用 yuv420p，奇数尺寸 ffmpeg 会直接拒绝，
     * 不在入口挡住就要等到导出最后一步才报错。
     */
    setProjectAspect: (width, height) => {
      const { project } = get()
      const w = normalizeFrameSize(width, project.width)
      const h = normalizeFrameSize(height, project.height)
      if (w === project.width && h === project.height) {
        storeNoop('editor', 'setProjectAspect', '画幅没有变化', { width: w, height: h })
        return
      }
      markHistory('修改画幅', { coalesceKey: 'projectAspect' })
      storeAction('editor', 'setProjectAspect', {
        从: `${project.width}×${project.height}`,
        到: `${w}×${h}`,
        请求值: `${width}×${height}`
      })
      set({
        project: { ...project, width: w, height: h },
        status: `画幅 ${w}×${h}`
      })
    },
    setProjectName: (name) => {
      const clean = name.trim()
      const { project } = get()
      if (!clean || clean === project.name) return
      markHistory('重命名工程', { coalesceKey: 'projectName', coalesceMs: 1500 })
      storeAction('editor', 'setProjectName', { 从: project.name, 到: clean })
      set({ project: { ...project, name: clean }, status: `工程已改名为「${clean}」` })
    },
    /**
     * 改时间线帧率。
     *
     * 不是单纯改一个数：工程里所有时间都是整数帧号，含义依赖 fps。
     * 这里走 conformProjectFps 把每个帧号、每个关键帧、每个卡点都按比例重算，
     * 播放头也要跟着走，否则改完播放头会指到别的时刻。
     *
     * 调用方（设置面板）负责先用 measureFpsConform 弹确认 —— 这个动作不可撤销地
     * 改写了整个工程的时间，必须让用户先看到影响面。
     */
    setProjectFps: (fps) => {
      const state = get()
      const from = Math.max(1, state.project.fps)
      const target = Math.max(1, fps)
      if (Math.abs(target - from) < 1e-9) {
        storeNoop('editor', 'setProjectFps', '帧率没有变化', { fps: target })
        return { ok: false, message: `已经是 ${target}fps 了` }
      }
      const impact = measureFpsConform(state.project, target)
      const next = conformProjectFps(state.project, target)
      const ratio = target / from
      // 播放头也是帧号，不跟着缩放就会指到别的时刻
      const playheads: Record<string, number> = {}
      for (const [id, frame] of Object.entries(state.playheads)) {
        playheads[id] = Math.max(0, Math.round(frame * ratio))
      }
      // 帧率变更会重算整个工程的帧号，正是最该能撤销的一步
      markHistory(`帧率 ${from} → ${target}`)
      storeAction('editor', 'setProjectFps', {
        从: from,
        到: target,
        片段: impact.clips,
        字幕片段: impact.subtitleClips,
        关键帧: impact.keyframes,
        卡点: impact.markers,
        需要取整: impact.rounded,
        会丢帧素材: impact.willDropFrames.length,
        会补帧素材: impact.willDuplicateFrames.length
      })
      set({
        project: next,
        playheads,
        playing: false,
        status: `时间线帧率 ${from} → ${target}fps，已重算 ${impact.clips} 个片段`
      })
      // 播放头是命令式绘制的，缩放后必须主动广播一次，不然界面上还停在旧位置
      for (const [id, frame] of Object.entries(playheads)) publishPlayhead(id, frame)
      return {
        ok: true,
        message: `时间线帧率已改为 ${target}fps（重算 ${impact.clips} 个片段、${impact.keyframes} 个关键帧）`
      }
    },
    setGpu: (gpu) => set({ gpu, status: gpu.message }),
    setStatus: (status) => set({ status }),
    setBusy: (busy) => set({ busy }),
    addAssets: (assets) => {
      markHistory(`导入 ${assets.length} 个素材`)
      set((state) => ({
        project: { ...state.project, assets: [...state.project.assets, ...assets] },
        selectedAssetId: assets[0]?.id ?? state.selectedAssetId,
        status: `已导入 ${assets.length} 个素材`
      }))
    },
    setAssetSourceMarkers: (assetId, markers, opts) => {
      const { project } = get()
      const asset = project.assets.find((item) => item.id === assetId)
      if (!asset) return
      const limit = Math.max(0, asset.durationSec)
      const clean = markers
        .filter((marker) => marker && typeof marker.id === 'string' && Number.isFinite(marker.sec))
        .map((marker) => ({ id: marker.id, sec: Math.max(0, Math.min(limit, marker.sec)) }))
        .sort((a, b) => a.sec - b.sec)
      const before = asset.sourceMarkers ?? []
      if (before.length === clean.length && before.every((item, index) => item.id === clean[index].id && item.sec === clean[index].sec)) return
      markHistory(opts?.label ?? '素材预览标记', opts?.coalesceKey ? { coalesceKey: opts.coalesceKey } : undefined)
      set({
        project: {
          ...project,
          assets: project.assets.map((item) =>
            item.id === assetId ? { ...item, sourceMarkers: clean.length ? clean : undefined } : item
          )
        }
      })
    },
    setAssetProxies: (proxies, alphaIds) => {
      alsoOnReal([...Object.keys(proxies), ...(alphaIds ?? [])], () => get().setAssetProxies(proxies, alphaIds))
      /**
       * alphaIds：主进程探测到源文件带透明通道的素材（多半是旧版抠像产物，存档里漏了 alpha 标记）。
       * 补上 alpha 并清掉代理路径 —— 引擎对 alpha 素材永远解原文件，透明区和描边才回得来。
       */
      const alpha = new Set(alphaIds ?? [])
      const map: Record<string, string> = { ...proxies }
      for (const id of alpha) map[id] = ''
      const ids = Object.keys(map)
      if (!ids.length) {
        storeNoop('editor', 'setAssetProxies', '没有要回写的代理路径')
        return
      }
      const { project } = get()
      /**
       * 空串 = 清掉这个素材的代理路径（代理没生成出来 / 缓存被清了）。
       *
       * 原来这里用 `map[asset.id] &&` 过滤，空串是假值，于是「清掉死路径」的回写一次都没生效：
       * 代理文件被删以后素材上还记着它，预览去读一个不存在的文件，整块黑屏。
       */
      const hit = project.assets.filter(
        (asset) =>
          asset.id in map && ((asset.proxyPath ?? '') !== map[asset.id] || (alpha.has(asset.id) && !asset.alpha))
      )
      if (!hit.length) {
        // 素材可能已经被删掉，或者代理路径没变（重复回写）
        storeNoop('editor', 'setAssetProxies', '这批代理路径没有对应到任何需要更新的素材', {
          请求数: ids.length,
          现有素材数: project.assets.length
        })
        return
      }
      storeAction('editor', 'setAssetProxies', {
        更新数: hit.length,
        素材: hit.slice(0, 8).map((asset) => asset.name),
        ...(alpha.size ? { 补标透明通道: hit.filter((asset) => alpha.has(asset.id)).map((asset) => asset.name) } : {}),
        说明: '预览改用代理取流，导出仍读原始文件'
      })
      // 代理转码是后台队列的产物，不是用户编辑：进了历史栈，用户按一次撤销
      // 撤掉的会是一个他压根没做过的动作（而且预览还会退化回原始素材）。
      // 同理也不该把工程标成「有未保存修改」—— 代理路径随时能重建，
      // 否则打开工程后什么都没做、关窗口也会被拦一下。
      // 历史里更早的快照同样补上（否则撤销一步代理路径就没了，预览退回原片，见 rebaseHistory）
      rebaseAssetsInHistory('代理路径', (asset) =>
        asset.id in map && ((asset.proxyPath ?? '') !== map[asset.id] || (alpha.has(asset.id) && !asset.alpha))
          ? { proxyPath: map[asset.id] || undefined, ...(alpha.has(asset.id) ? { alpha: true } : {}) }
          : null
      )
      skipNextHistory()
      skipNextDirty()
      set({
        project: {
          ...project,
          assets: project.assets.map((asset) =>
            asset.id in map
              ? { ...asset, proxyPath: map[asset.id] || undefined, ...(alpha.has(asset.id) ? { alpha: true } : {}) }
              : asset
          )
        }
      })
    },
    addAssetFolder: (name, parentId) => {
      const folders = get().project.folders ?? []
      // 上级不存在（被删了 / 脏数据）就建在根目录，别建出一个挂在空气上的文件夹
      const parent = parentId && folders.some((folder) => folder.id === parentId) ? parentId : null
      const id = createId('folder')
      const clean = uniqueFolderName(folders, parent, name.trim() || '新建文件夹')
      markHistory(`新建素材文件夹「${clean}」`)
      set((state) => ({
        project: {
          ...state.project,
          folders: [
            ...(state.project.folders ?? []),
            { id, name: clean, ...(parent ? { parentId: parent } : {}), createdAt: Date.now() }
          ]
        },
        status: `已新建素材文件夹「${clean}」`
      }))
      return id
    },
    renameAssetFolder: (folderId, name) => {
      const folders = get().project.folders ?? []
      const target = folders.find((folder) => folder.id === folderId)
      if (!target) {
        storeNoop('editor', 'renameAssetFolder', '文件夹不存在', { folderId })
        return
      }
      const wanted = name.trim()
      if (!wanted || wanted === target.name) return
      const clean = uniqueFolderName(folders, target.parentId ?? null, wanted, folderId)
      markHistory('文件夹改名', { coalesceKey: `folderName:${folderId}`, coalesceMs: 1500 })
      set((state) => ({
        project: {
          ...state.project,
          folders: (state.project.folders ?? []).map((folder) => (folder.id === folderId ? { ...folder, name: clean } : folder))
        },
        status: clean === wanted ? `文件夹已改名为「${clean}」` : `同一层已有「${wanted}」，改名为「${clean}」`
      }))
    },
    moveAssetFolders: (folderIds, parentId) => {
      const folders = get().project.folders ?? []
      const parent = parentId && folders.some((folder) => folder.id === parentId) ? parentId : null
      // 移进自己（或自己的子文件夹）会成环：整批拒绝，免得只挪了一半
      const moving = folderIds.filter((id) => folders.some((folder) => folder.id === id))
      if (!moving.length) return false
      if (parent && moving.some((id) => isFolderInside(folders, parent, id))) {
        set({ status: '不能把文件夹移到它自己或它的子文件夹里' })
        return false
      }
      const changed = moving.filter((id) => (folders.find((folder) => folder.id === id)?.parentId ?? null) !== parent)
      if (!changed.length) return true
      markHistory(changed.length > 1 ? `移动 ${changed.length} 个文件夹` : '移动文件夹')
      set((state) => {
        let list = state.project.folders ?? []
        for (const id of changed) {
          const folder = list.find((item) => item.id === id)
          if (!folder) continue
          // 目标层里重名就改名，和资源管理器一样
          const name = uniqueFolderName(list, parent, folder.name, id)
          list = list.map((item) => (item.id === id ? { ...item, name, parentId: parent ?? undefined } : item))
        }
        return {
          project: { ...state.project, folders: list },
          status: `已移到「${parent ? folderPathLabel(list, parent) : '素材库'}」`
        }
      })
      return true
    },
    removeAssetFolder: (folderId) => {
      const folders = get().project.folders ?? []
      const target = folders.find((folder) => folder.id === folderId)
      if (!target) {
        storeNoop('editor', 'removeAssetFolder', '文件夹不存在', { folderId })
        return
      }
      const parent = target.parentId ?? null
      markHistory(`删除素材文件夹「${target.name}」`)
      set((state) => {
        let list = (state.project.folders ?? []).filter((folder) => folder.id !== folderId)
        // 子文件夹挪到上一级（重名就改名）；素材也挪到上一级：删文件夹从不删素材
        for (const child of list.filter((folder) => folder.parentId === folderId)) {
          const name = uniqueFolderName(list, parent, child.name, child.id)
          list = list.map((item) => (item.id === child.id ? { ...item, name, parentId: parent ?? undefined } : item))
        }
        return {
          project: {
            ...state.project,
            folders: list,
            assets: state.project.assets.map((asset) =>
              asset.folderId === folderId ? { ...asset, folderId: parent ?? undefined } : asset
            )
          },
          libraryFolderId: state.libraryFolderId === folderId ? parent : state.libraryFolderId,
          status: `已删除文件夹「${target.name}」，里面的素材移到了上一级`
        }
      })
    },
    removeAssetFoldersWithContents: (folderIds) => {
      const { project } = get()
      const folders = project.folders ?? []
      const byId = new Map(folders.map((folder) => [folder.id, folder]))
      const wanted = [...new Set(folderIds)].filter((id) => byId.has(id))
      // 选中的文件夹互为上下级时只算最上面那个：子文件夹本来就在它的子树里
      const tops = wanted.filter((id) => !wanted.some((other) => other !== id && isFolderInside(folders, id, other)))
      if (!tops.length) {
        storeNoop('editor', 'removeAssetFoldersWithContents', '文件夹不存在', { folderIds })
        return { folders: 0, removed: [], kept: [] }
      }
      /** 要删的文件夹（含全部子孙）→ 它那棵子树的根的上一级。在用而留下来的素材挪到那里 */
      const fallback = new Map<string, string | null>()
      for (const top of tops) {
        const parent = byId.get(top)?.parentId ?? null
        for (const id of folderSubtreeIds(folders, top)) fallback.set(id, parent)
      }
      const used = new Set<string>()
      for (const timeline of project.timelines) for (const clip of timeline.clips) used.add(clip.assetId)
      for(const asset of project.assets)if(used.has(asset.id)){
        if(asset.graphic?.inputAssetId)used.add(asset.graphic.inputAssetId)
        if(asset.nativeScene?.sourceAssetId)used.add(asset.nativeScene.sourceAssetId)
        for(const input of asset.nativeScene?.inputs??[])used.add(input.id)
      }
      const removed: string[] = []
      const kept: string[] = []
      for (const asset of project.assets) {
        if (!asset.folderId || !fallback.has(asset.folderId)) continue
        // 和 removeAssets 同一口径：在用的删了片段就成了空片段，复合片段素材背后是一条子时间线
        if (used.has(asset.id) || asset.kind === 'compound') kept.push(asset.id)
        else removed.push(asset.id)
      }
      const gone = new Set(removed)
      const keep = new Set(kept)
      const firstName = byId.get(tops[0])?.name ?? ''
      markHistory(tops.length === 1 ? `删除素材文件夹「${firstName}」和里面的素材` : `删除 ${tops.length} 个素材文件夹和里面的素材`)
      set((state) => ({
        project: {
          ...state.project,
          folders: (state.project.folders ?? []).filter((folder) => !fallback.has(folder.id)),
          assets: state.project.assets
            .filter((asset) => !gone.has(asset.id))
            .map((asset) =>
              keep.has(asset.id) && asset.folderId
                ? { ...asset, folderId: fallback.get(asset.folderId) ?? undefined }
                : asset
            )
        },
        selectedAssetId: state.selectedAssetId && gone.has(state.selectedAssetId) ? null : state.selectedAssetId,
        // 正打开着的文件夹被删了：退到被删那棵子树的上一级
        libraryFolderId:
          state.libraryFolderId && fallback.has(state.libraryFolderId)
            ? (fallback.get(state.libraryFolderId) ?? null)
            : state.libraryFolderId,
        status:
          `已删除 ${fallback.size} 个文件夹，从素材库移除 ${removed.length} 个素材（磁盘文件没动）` +
          (kept.length ? `；${kept.length} 个素材正在时间线上使用，没有移除，已移到上一级` : '')
      }))
      return { folders: fallback.size, removed, kept }
    },
    ensureAssetFolderPath: (segments, parentId) => {
      const names = segments.map((item) => item.trim()).filter(Boolean)
      let cursor = parentId ?? null
      for (const name of names) {
        const folders = get().project.folders ?? []
        const existing = folders.find((folder) => (folder.parentId ?? null) === cursor && folder.name === name)
        cursor = existing ? existing.id : get().addAssetFolder(name, cursor)
      }
      return cursor
    },
    assignAssetsToFolder: (assetIds, folderId) => {
      const set2 = new Set(assetIds)
      const folders = get().project.folders ?? []
      const target = folderId && folders.some((folder) => folder.id === folderId) ? folderId : null
      markHistory(target ? '素材移入文件夹' : '素材移到根目录')
      set((state) => ({
        project: {
          ...state.project,
          assets: state.project.assets.map((asset) => (set2.has(asset.id) ? { ...asset, folderId: target ?? undefined } : asset))
        },
        status: target
          ? `已把 ${assetIds.length} 个素材放入「${folderPathLabel(folders, target)}」`
          : `已把 ${assetIds.length} 个素材移到素材库根目录`
      }))
    },
    removeAssets: (assetIds) => {
      const { project } = get()
      const used = new Set<string>()
      for (const timeline of project.timelines) for (const clip of timeline.clips) used.add(clip.assetId)
      for(const asset of project.assets)if(used.has(asset.id)){
        if(asset.graphic?.inputAssetId)used.add(asset.graphic.inputAssetId)
        if(asset.nativeScene?.sourceAssetId)used.add(asset.nativeScene.sourceAssetId)
        for(const input of asset.nativeScene?.inputs??[])used.add(input.id)
      }
      const wanted = new Set(assetIds)
      const removed: string[] = []
      const skipped: string[] = []
      for (const asset of project.assets) {
        if (!wanted.has(asset.id)) continue
        // 复合片段素材背后是一条子时间线；在用的素材删了片段就成了空片段（预览黑、导出报错）
        if (used.has(asset.id) || asset.kind === 'compound') skipped.push(asset.id)
        else removed.push(asset.id)
      }
      if (!removed.length) {
        set({ status: skipped.length ? '这些素材正在时间线上使用，没有移除' : '没有要移除的素材' })
        return { removed, skipped }
      }
      const gone = new Set(removed)
      markHistory(`从素材库移除 ${removed.length} 个素材`)
      set((state) => ({
        project: { ...state.project, assets: state.project.assets.filter((asset) => !gone.has(asset.id)) },
        selectedAssetId: state.selectedAssetId && gone.has(state.selectedAssetId) ? null : state.selectedAssetId,
        status: `已从素材库移除 ${removed.length} 个素材（磁盘文件没动）${skipped.length ? `，${skipped.length} 个正在时间线上使用，没有移除` : ''}`
      }))
      return { removed, skipped }
    },
    ensureTimelineByName: (name) => {
      const clean = name.trim()
      const existing = get().project.timelines.find((item) => item.name === clean)
      if (existing) return { id: existing.id, name: existing.name, created: false }
      const timeline = get().createTimeline(clean)
      return { id: timeline.id, name: timeline.name, created: true }
    },
    patchAssetTranscript: (assetId, transcript) => {
      alsoOnReal([assetId], () => get().patchAssetTranscript(assetId, transcript))
      // ASR 结果回填同样属于后台任务，不该占一步撤销；
      // 但历史里更早的快照要补上，否则撤销一步转写就没了（只能重跑 ASR）
      rebaseAssetsInHistory('词级转写', (asset) => (asset.id === assetId && asset.transcript !== transcript ? { transcript } : null))
      skipNextHistory()
      set((state) => ({
        project: {
          ...state.project,
          assets: state.project.assets.map((asset) =>
            asset.id === assetId ? { ...asset, transcript } : asset
          )
        },
        status: `「${state.project.assets.find((item) => item.id === assetId)?.name ?? '素材'}」词级转写完成`
      }))
    },
    patchAssetScenes: (assetId, scenes) => {
      alsoOnReal([assetId], () => get().patchAssetScenes(assetId, scenes))
      // 同转写：后台分析产物，不该占一步撤销（历史快照照样补上）
      rebaseAssetsInHistory('镜头切分', (asset) => (asset.id === assetId && asset.scenes !== scenes ? { scenes } : null))
      skipNextHistory()
      set((state) => ({
        project: {
          ...state.project,
          assets: state.project.assets.map((asset) =>
            asset.id === assetId ? { ...asset, scenes } : asset
          )
        },
        status: `「${state.project.assets.find((item) => item.id === assetId)?.name ?? '素材'}」识别出 ${scenes.scenes.length} 个镜头`
      }))
    },
    patchAssetAnalysis: (assetId, analysis) => {
      alsoOnReal([assetId], () => get().patchAssetAnalysis(assetId, analysis))
      // 看素材要几十秒，期间素材可能已经被删了：那就不必再换一次 project 引用（会无端标脏）
      if (!get().project.assets.some((asset) => asset.id === assetId)) return
      // 同转写：后台分析产物，不该占一步撤销（历史快照照样补上）
      rebaseAssetsInHistory('素材理解', (asset) =>
        asset.id === assetId && asset.analysis !== (analysis ?? undefined) ? { analysis: analysis ?? undefined } : null
      )
      skipNextHistory()
      set((state) => ({
        project: {
          ...state.project,
          // null 写成 undefined：存盘时 JSON.stringify 会把这个键整个略掉
          assets: state.project.assets.map((asset) => (asset.id === assetId ? { ...asset, analysis: analysis ?? undefined } : asset))
        }
      }))
    },
    removeTalkingRanges: async (clipId, ranges, options) => {
      const { project, playheads } = get()
      const targetId = options?.timelineId ?? project.activeTimelineId
      const found = locateClip(project, clipId, targetId)
      if (!found) return { ok: false, message: '找不到该片段', removedMs: 0, keptClips: 0 }
      const { clip, timelineId } = found
      if (isTrackLocked(project, clip.trackId, timelineId)) {
        return { ok: false, message: '轨道已锁定', removedMs: 0, keptClips: 0 }
      }
      const ripple = options?.ripple ?? 'timeline'
      const keeps = keepRangesFromRemoves(clip.inFrame, clip.outFrame, ranges, project.fps, {
        minClipFrames: options?.minClipFrames, bridgeMs:options?.strictSync ? 0 : undefined
      })
      if (!keeps.length && options?.strictSync) {
        return { ok: false, message: '这些切点会删除整段，请保留有效语音', removedMs: 0, keptClips: 0 }
      }
      const oldDur = clipDurationFrames(clip)
      const newDur = keeps.reduce((sum, item) => sum + (item.outFrame - item.inFrame), 0)
      const shrink = oldDur - newDur
      if (shrink <= 0) {
        return { ok: false, message: '这些范围不在片段内，没有剪掉内容', removedMs: 0, keptClips: 1 }
      }
      const timeline = getTimeline(project, timelineId)
      const result = talkingRipple(timeline, clip, keeps, project.assets, retimeClipEdges, ripple,
        playheads[timelineId] ?? 0, options?.strictSync)
      if (!result.ok) return { ok: false, message: result.message, removedMs: 0, keptClips: 0 }
      const { rippled, lockedOut, ids } = result
      const total = ids.length
      const spans = removedSpansOf(clip, keeps)
      const foreground = timelineId === project.activeTimelineId
      historyStep(options?.label ?? `AI 粗剪（${spans.length} 段）`)
      set({
        project: mapTimeline(project, timelineId, () => syncTimelineTracks(result.timeline)),
        playheads: { ...playheads, [timelineId]: result.head },
        ...(foreground ? {
          selectedClipId: ids[0] ?? null, selectedClipIds: ids.slice(0, 1),
          selectedTrackId: clip.trackId, playing: false
        } : {})
      })
      publishPlayhead(timelineId, result.head)
      const savedSec = (shrink / project.fps).toFixed(2)
      const parts = [`已剪掉 ${savedSec} 秒，保留 ${total} 段`]
      if (rippled) parts.push(`${rippled} 个其它轨道片段跟着调整`)
      if (lockedOut) parts.push(`${lockedOut} 个片段因轨道锁定没跟上（已和人声错位）`)
      const message = parts.join('；')
      set({ status: message })
      storeAction('removeTalkingRanges', '粗剪完成', {
        clipId: clip.id,
        段数: total,
        剪掉秒: Number(savedSec),
        ripple,
        被剪区间数: spans.length,
        连带调整: rippled,
        锁定跳过: lockedOut
      })
      return {
        ok: true,
        message,
        removedMs: Math.round((shrink / project.fps) * 1000),
        keptClips: total,
        rippled,
        lockedOut
      }
    },
    selectAsset: (assetId) => set({ selectedAssetId: assetId }),
    // 片段和转场是两种选中对象，互斥：选了一个就把另一个清掉，属性面板才不会同时挂两块
    selectClip: (clipId) =>
      set((state) => {
        if (!clipId) {
          return {
            selectedClipId: null,
            selectedClipIds: [],
            selectedTransition: null,
            selectedGap: null,
            ...doodleDrawAfter(state, [])
          }
        }
        const found = locateClip(state.project, clipId)
        return {
          selectedClipId: clipId,
          selectedClipIds: [clipId],
          selectedTransition: null,
          selectedGap: null,
          selectedTrackId: found?.clip.trackId ?? state.selectedTrackId,
          ...doodleDrawAfter(state, [clipId])
        }
      }),
    selectTransition: (slot) =>
      set((state) => {
        if (!slot) return { selectedTransition: null }
        const found = locateClip(state.project, slot.clipId)
        return {
          selectedTransition: slot,
          selectedClipId: null,
          selectedClipIds: [],
          selectedGap: null,
          selectedTrackId: found?.clip.trackId ?? state.selectedTrackId,
          ...doodleDrawAfter(state, [])
        }
      }),
    selectGap: (gap) =>
      set((state) => {
        if (!gap) return { selectedGap: null }
        return {
          selectedGap: { ...gap },
          selectedClipId: null,
          selectedClipIds: [],
          selectedTransition: null,
          selectedTrackId: gap.trackId,
          ...doodleDrawAfter(state, [])
        }
      }),
    deleteGap: (gap) => {
      const { project } = get()
      const timeline = project.timelines.find((item) => item.id === gap.timelineId)
      const current = timeline ? trackGapSpans(timeline, gap.trackId) : []
      // 选中之后时间线可能被改过（撤销、拖动、别处删了片段）：空隙对不上就不动，免得删错地方
      if (!timeline || !current.some((span) => span.fromFrame === gap.fromFrame && span.toFrame === gap.toFrame)) {
        storeNoop('editor', 'deleteGap', '选中的空隙已经不存在', { ...gap })
        const message = '这段空隙已经变了，请重新点选'
        set({ selectedGap: null, status: message })
        return { ok: false, message }
      }
      if (isTrackLocked(project, gap.trackId, timeline.id)) {
        const message = '轨道已锁定，不能删除空隙'
        set({ status: message })
        return { ok: false, message }
      }
      const length = gap.toFrame - gap.fromFrame
      const after = timeline.clips.filter((clip) => clip.trackId === gap.trackId && clip.startFrame >= gap.toFrame)
      const first = after.reduce<Clip | null>((best, clip) => (!best || clip.startFrame < best.startFrame ? clip : best), null)
      // 一组撤销：不让这次左移和紧接着的同组拖动（同一个合并键）并成一步
      const result = historyGroup('删除空隙', () =>
        get().moveClips(
          after.map((clip) => clip.id),
          -length,
          0,
          timeline.id,
          '删除空隙'
        )
      )
      if (!result.ok) {
        const message = `删除空隙失败：${result.message}`
        set({ status: message })
        return { ok: false, message }
      }
      // 联动的分离音频 / 源视频在更左边时，整组只能左移到它碰到 0 帧为止 —— 照实说
      const moved = first ? locateClip(get().project, first.id, timeline.id)?.clip : null
      const closed = moved && first ? first.startFrame - moved.startFrame : length
      const seconds = (closed / Math.max(1, project.fps)).toFixed(2)
      const note = result.message.includes('转场') ? result.message.replace(/^已移动.*?片段/, '') : ''
      const message =
        closed < length
          ? `空隙只缩短了 ${seconds} 秒：一起移动的联动片段已经到了 0 帧${note}`
          : `已删除 ${seconds} 秒空隙，后面的片段已前移${note}`
      set({ selectedGap: null, status: message })
      storeAction('editor', 'deleteGap', { ...gap, closedFrames: closed })
      return { ok: true, message }
    },
    closeTrackGaps: (trackId, timelineId) => {
      const { project } = get()
      const timeline = getTimeline(project, timelineId)
      const track = timeline.tracks.find((item) => item.id === trackId)
      if (!track) return { ok: false, message: '找不到这条轨道', closed: 0 }
      if (track.locked) {
        const message = '轨道已锁定，不能删除空隙'
        set({ status: message })
        return { ok: false, message, closed: 0 }
      }
      const spans = trackGapSpans(timeline, trackId)
      if (!spans.length) {
        const message = `「${track.name}」上没有空隙`
        set({ status: message })
        return { ok: false, message, closed: 0 }
      }
      let closed = 0
      let frames = 0
      const failures: string[] = []
      historyGroup(`删除「${track.name}」的全部空隙`, () => {
        /**
         * 从右往左一段段补：补右边的空隙只动它右边的片段，左边那些空隙的位置不变，
         * 所以事先算好的区间一直有效，不用每补一段重算一遍。
         */
        for (const span of [...spans].reverse()) {
          const now = getTimeline(get().project, timeline.id)
          const ids = now.clips
            .filter((clip) => clip.trackId === trackId && clip.startFrame >= span.toFrame)
            .map((clip) => clip.id)
          const result = get().moveClips(ids, -(span.toFrame - span.fromFrame), 0, timeline.id, '删除本轨道空隙')
          if (result.ok) {
            closed += 1
            frames += span.toFrame - span.fromFrame
          } else failures.push(result.message)
        }
      })
      const seconds = (frames / Math.max(1, project.fps)).toFixed(2)
      const message = closed
        ? `已删除「${track.name}」上 ${closed} 处空隙（共 ${seconds} 秒）` +
        (failures.length ? `；${failures.length} 处没删成：${failures[0]}` : '')
        : `「${track.name}」的空隙没删成：${failures[0] ?? '未知原因'}`
      set({ selectedGap: null, status: message })
      storeAction('editor', 'closeTrackGaps', { trackId, timelineId: timeline.id, closed, failed: failures.length })
      return { ok: closed > 0, message, closed }
    },
    selectClips: (clipIds) =>
      set((state) => {
        const ids = clipIds.slice()
        const primary = ids[0] ?? null
        const found = primary ? locateClip(state.project, primary) : null
        return {
          selectedClipIds: ids,
          selectedClipId: primary,
          selectedTransition: null,
          selectedGap: null,
          selectedTrackId: found?.clip.trackId ?? state.selectedTrackId,
          ...doodleDrawAfter(state, ids)
        }
      }),
    toggleClipSelection: (clipId, additive = true) =>
      set((state) => {
        const current = state.selectedClipIds.length
          ? state.selectedClipIds
          : state.selectedClipId
            ? [state.selectedClipId]
            : []
        let next: string[]
        if (!additive) {
          next = [clipId]
        } else if (current.includes(clipId)) {
          next = current.filter((id) => id !== clipId)
        } else {
          next = [...current, clipId]
        }
        const found = clipId ? locateClip(state.project, clipId) : null
        return {
          selectedClipIds: next,
          selectedClipId: next.length ? clipId : null,
          selectedGap: null,
          selectedTrackId: found?.clip.trackId ?? state.selectedTrackId,
          ...doodleDrawAfter(state, next)
        }
      }),
    selectAllClips: (timelineId) => {
      const { project } = get()
      /**
       * 从 `getTimeline().id` 取目标 id，不直接用入参 —— 入参失效时
       * `getTimeline` 会静默退回第一条，那样「查轨道」和「选片段」会落到两条时间线上。
       */
      const timeline = getTimeline(project, timelineId)
      const locked = new Set(timeline.tracks.filter((track) => track.locked).map((track) => track.id))
      const ids: string[] = []
      let skipped = 0
      for (const clip of timeline.clips) {
        if (locked.has(clip.trackId)) {
          skipped += 1
          continue
        }
        ids.push(clip.id)
      }
      if (!ids.length) {
        storeNoop('editor', 'selectAllClips', '没有可选中的片段', {
          timelineId: timeline.id,
          片段总数: timeline.clips.length,
          锁定轨上的: skipped
        })
        set({
          status: skipped
            ? `「${timeline.name}」上的 ${skipped} 个片段都在锁定轨上，先解锁`
            : `「${timeline.name}」上还没有片段`
        })
        return { count: 0, skipped }
      }
      storeAction('editor', 'selectAllClips', {
        timelineId: timeline.id,
        选中: ids.length,
        锁定跳过: skipped
      })
      // 选中不改工程，不会进撤销栈；这里只负责把选中集换掉
      get().selectClips(ids)
      set({
        status: `已选中「${timeline.name}」的 ${ids.length} 个片段${skipped ? `（锁定轨上的 ${skipped} 个跳过）` : ''}`
      })
      return { count: ids.length, skipped }
    },
    selectTrack: (trackId) => set({ selectedTrackId: trackId }),
    ensureTracks: () => {
      const { project } = get()
      const timelines = project.timelines.map((timeline) => syncTimelineTracks(timeline))
      /**
       * 什么都没补就别换 project 引用。
       *
       * 未保存标记按引用比较（projectFile.ts 的 isDirtyNow）：内容一样的新对象也算「改过」。
       * 时间线面板每次挂载都会调这里 —— 原来启动后什么都没做，空工程就成了「有未保存的修改」，
       * 关窗口必弹确认；重置布局、拖动时间线页签也一样。
       */
      if (timelines.every((timeline, index) => timeline === project.timelines[index])) return
      // 补齐缺失轨道属于数据自愈，不是用户动作
      skipNextHistory()
      set({ project: { ...project, timelines } })
    },
    /**
     * 加一条轨道，**返回新轨的 id**。
     *
     * 以前不返回，调用方只能事后猜：有的读 `selectedTrackId`、有的取
     * `tracks.filter(kind==='audio').at(-1)`。三处写法不一致，而且一旦
     * `insertTrackOfKind` 的插入位置变了，`at(-1)` 那种就悄悄拿错轨。
     * 直接返回省掉整类问题。
     *
     * @param role 音频轨的用途（配音/音效/配乐）。画面轨不用传。
     */
    addTrack: (kind, timelineId, role) => {
      const { project } = get()
      const targetId = timelineId ?? project.activeTimelineId
      const timeline = project.timelines.find(t => t.id === targetId)
      if (!timeline) return ''
      const inserted = insertTrackOfKind(timeline.tracks, kind as TrackKind, role)
      const label = kind === 'subtitle' ? '字幕轨道' : kind === 'audio' ? '音频轨道' : '视频轨道'
      markHistory(`添加${label}`)
      set({
        project: mapTimeline(project, targetId, (item) =>
          syncTimelineTracks({ ...item, tracks: inserted.tracks })
        ),
        ...(targetId === project.activeTimelineId ? { selectedTrackId: inserted.track.id } : {}),
        status: `已添加${label}`
      })
      return inserted.track.id
    },
    insertTrackBeside: (trackId, where, timelineId) => {
      const { project } = get()
      const targetId = timelineId ?? project.activeTimelineId
      const timeline = getTimeline(project, targetId)
      const inserted = insertTrackRelative(timeline.tracks, trackId, where)
      if (!inserted) {
        set({ status: '找不到该轨道' })
        return
      }
      markHistory('插入轨道')
      set({
        project: mapTimeline(project, targetId, (item) =>
          syncTimelineTracks({ ...item, tracks: inserted.tracks })
        ),
        selectedTrackId: inserted.track.id,
        status: where === 'above' ? '已在上方插入轨道' : '已在下方插入轨道'
      })
    },
    duplicateClipRange: (clipId, startFrame, endFrame, opts) => {
      const { project } = get()
      const located = locateClip(project, clipId, opts?.timelineId)
      if (!located) return { ok: false, message: '找不到这条片段' }
      const { clip, timelineId } = located
      if (!clip.hasVideo) return { ok: false, message: '这条片段没有画面' }
      const timeline = getTimeline(project, timelineId)
      const from = Math.max(clip.startFrame, Math.round(startFrame))
      const to = Math.min(clipEndFrame(clip), Math.round(endFrame))
      if (to - from < 1) return { ok: false, message: '要复制的范围不在这条片段里' }
      const anchorTrack = opts?.aboveTrackId ?? clip.trackId
      if (isTrackLocked(project, anchorTrack, timelineId)) return { ok: false, message: '轨道已锁定' }
      /**
       * 原片段这段时间吃着的效果（填满用的变换、推镜、校色层……）要**两份都有**。
       *
       * 新轨插在原片段正上方之后，原来压在原片段上的那些效果就隔着复制品了 —— 效果只往下找最近的画面，
       * 从此作用在复制品上，原片段反而光秃秃：推镜时背景不动、人在动，校色只调了人没调背景。
       * 所以先记下来，再在原片段和复制品之间垫一条效果轨，放一份裁到这段时间的副本给原片段。
       */
      const order = new Map(timeline.tracks.map((track, index) => [track.id, index]))
      const hostIndex = order.get(clip.trackId) ?? -1
      const lookup = assetLookup(project)
      // 效果往下找目标时只认画面层（动效 / 贴纸不同轨就不算，见引擎的 effectTargetIndex）
      const isPicture = (item: Clip): boolean => {
        if (!item.hasVideo || item.effect || item.motion || item.sticker || item.subtitle || item.transition) return false
        const kind = lookup(item)?.kind
        return kind === 'video' || kind === 'image' || kind === 'compound'
      }
      const inWindow = (item: Clip): boolean => item.startFrame < to && from < clipEndFrame(item)
      const targeting = timeline.clips.filter((item) => {
        if (!isPicture(clip) || !item.effect || item.transitionStrip || !inWindow(item) || item.hidden) return false
        const id = item.effect.id
        if (id.startsWith('fx-split-') || isMattingEffectId(id)) return false
        const at = order.get(item.trackId) ?? -1
        if (at < 0 || at >= hostIndex) return false
        return !timeline.clips.some((other) => {
          const between = order.get(other.trackId) ?? -1
          return between > at && between < hostIndex && isPicture(other) && inWindow(other) && other.startFrame < clipEndFrame(item) && item.startFrame < clipEndFrame(other)
        })
      })
      const inserted = insertTrackRelative(timeline.tracks, anchorTrack, 'above')
      if (!inserted) return { ok: false, message: '找不到参照轨道' }
      let tracks = inserted.tracks
      const mirrored: Clip[] = []
      if (targeting.length && anchorTrack === clip.trackId) {
        const lane = insertTrackRelative(tracks, clip.trackId, 'above')
        if (lane) {
          tracks = lane.tracks
          const mirroredGroups = new Map<string,string>()
          for (const effectClip of targeting) {
            const start = Math.max(from, effectClip.startFrame)
            const end = Math.min(to, clipEndFrame(effectClip))
            if (end - start < 1) continue
            const shift = start - effectClip.startFrame
            const begin=effectClip.inFrame+shift
            const copy=retimeClipEdges(cloneClip(effectClip,new Map()),begin,begin+end-start)
            const node=copy.element?.node
            if(node && copy.element){
              const group=mirroredGroups.get(node.group)??createId('group')
              mirroredGroups.set(node.group,group)
              copy.element={...copy.element,node:{...node,group}}
            }
            mirrored.push({...copy,trackId:lane.track.id,startFrame:start})
          }
        }
      }
      const inFrame = clip.inFrame + (from - clip.startFrame)
      // Keep payload, object identities, local keyframes and strip anchors
      // for visual overlays. A plain media reference loses every such edit.
      const overlay=clip.motion||clip.effect||clip.sticker||clip.subtitle||clip.element
      const copy: Clip = {
        ...(overlay?retimeClipEdges(cloneClip(clip,new Map()),inFrame,inFrame+to-from):{}),
        id: createId('clip'),
        assetId: clip.assetId,
        trackId: inserted.track.id,
        startFrame: from,
        inFrame,
        outFrame: inFrame + (to - from),
        volume: 0,
        opacity: clip.opacity,
        hasVideo: true,
        hasAudio: false,
        ...(clip.audio?.speed && clip.audio.speed !== 1 ? { audio: { ...clip.audio } } : {}),
        ...(clip.face ? { face: { ...clip.face } } : {})
      }
      markHistory('复制画面到上层轨')
      set({
        project: mapTimeline(project, timelineId, (item) =>
          syncTimelineTracks({ ...item, tracks, clips: [...item.clips, ...mirrored, copy] })
        ),
        selectedTrackId: inserted.track.id,
        status: '已把这一段画面复制到上层轨'
      })
      return { ok: true, clipId: copy.id, trackId: inserted.track.id, startFrame: from, endFrame: to }
    },
    deleteTrack: (trackId, timelineId) => {
      const { project, selectedClipId, selectedTrackId } = get()
      const targetId = timelineId ?? project.activeTimelineId
      const timeline = getTimeline(project, targetId)
      const track = timeline.tracks.find((item) => item.id === trackId)
      if (!track) {
        set({ status: '找不到该轨道' })
        return
      }
      if (track.locked) {
        set({ status: '轨道已锁定' })
        return
      }
      const next = removeTrackFromTimeline(timeline, trackId)
      if (!next) {
        set({ status: '至少保留一条同类型轨道' })
        return
      }
      markHistory(`删除${track.name}`)
      set({
        project: mapTimeline(project, targetId, () => next),
        selectedTrackId: selectedTrackId === trackId ? null : selectedTrackId,
        selectedClipId:
          selectedClipId && timeline.clips.some((clip) => clip.id === selectedClipId && clip.trackId === trackId)
            ? null
            : selectedClipId,
        status: `已删除${track.name}`
      })
    },
    clearTrack: (trackId, timelineId) => {
      const { project, selectedClipId } = get()
      const targetId = timelineId ?? project.activeTimelineId
      const timeline = getTimeline(project, targetId)
      const track = timeline.tracks.find((item) => item.id === trackId)
      if (!track) {
        set({ status: '找不到该轨道' })
        return
      }
      if (track.locked) {
        set({ status: '轨道已锁定' })
        return
      }
      if (!timeline.clips.some((clip) => clip.trackId === trackId)) {
        set({ status: '该轨道没有片段' })
        return
      }
      markHistory(`清空${track.name}`)
      set({
        project: mapTimeline(project, targetId, (item) => clearTrackClips(item, trackId)),
        selectedClipId:
          selectedClipId && timeline.clips.some((clip) => clip.id === selectedClipId && clip.trackId === trackId)
            ? null
            : selectedClipId,
        status: `已清理${track.name}上的片段`
      })
    },
    toggleTrack: (trackId, key, timelineId) => {
      markHistory('切换轨道开关')
      set((state) => {
        const targetId = timelineId ?? state.project.activeTimelineId
        const timeline = getTimeline(state.project, targetId)
        const current = timeline.tracks.find((track) => track.id === trackId)
        const nextValue = current ? !current[key] : false
        return {
          project: mapTimeline(state.project, targetId, (item) => ({
            ...item,
            tracks: item.tracks.map((track) =>
              track.id === trackId ? { ...track, [key]: !track[key] } : track
            )
          })),
          status:
            key === 'fxHidden'
              ? current?.kind === 'subtitle'
                ? nextValue
                  ? `已隐藏字幕轨 ${current.name}（预览和导出都不出这一轨的字幕）`
                  : `已显示字幕轨 ${current.name}`
                : nextValue
                  ? '已隐藏本轨效果、贴纸、动效'
                  : '已显示本轨效果、贴纸、动效'
              : state.status
        }
      })
    },
    setTrackRole: (trackId, role, timelineId) => {
      // 不 markHistory：标记用途是补元数据，不该占一步撤销
      set((state) => {
        const targetId = timelineId ?? state.project.activeTimelineId
        return {
          project: mapTimeline(state.project, targetId, (item) => ({
            ...item,
            tracks: item.tracks.map((track) => (track.id === trackId ? { ...track, role } : track))
          }))
        }
      })
    },
    ensureAudioTrack: (role, fromFrame, toFrame, timelineId) =>
      ensureAudioLane(get, role, fromFrame, toFrame, timelineId),
    addAssetToTrack: (assetId, trackId, startFrame, timelineId, opts) => {
      const { project } = get()
      const targetId = timelineId ?? project.activeTimelineId
      const timeline = project.timelines.find(t => t.id === targetId)
      if (!timeline) return
      const asset = project.assets.find((item) => item.id === assetId)
      const track = timeline.tracks.find((item) => item.id === trackId)
      if (!asset || !track) return
      if (track.locked) {
        set({ status: '轨道已锁定' })
        return
      }
      if (track.kind === 'subtitle' && asset.kind !== 'subtitle' && asset.kind !== 'image') {
        set({ status: '字幕轨只放字幕或图片' })
        return
      }
      /**
       * 导入的字幕文件（.srt / .ass…，path 是磁盘路径）不能当一个片段放：画面上显示的会是文件名。
       * 它要按时间码展开成一条条字幕（lib/subtitleFile 的 placeSubtitleFile，拖放 / 双击都走那里）。
       */
      if (asset.kind === 'subtitle' && !asset.path.startsWith('kb-')) {
        storeNoop('editor', 'addAssetToTrack', '字幕文件要展开成字幕条，不能当片段放', { assetId, path: asset.path })
        set({ status: '字幕文件要从素材库拖到时间线（或双击），会按时间码展开成一条条字幕' })
        return
      }
      if (
        (asset.kind === 'video' ||
          asset.kind === 'image' ||
          asset.kind === 'subtitle' ||
          asset.kind === 'motion' ||
          asset.kind === 'effect' ||
          asset.kind === 'sticker' ||
          asset.kind === 'transition' ||
          asset.kind === 'compound') &&
        track.kind === 'audio'
      ) {
        set({ status: '画面、复合片段、动效、视频效果和贴纸请放到视频轨' })
        return
      }
      // 复合片段不能放进它自己（或它的子孙）里面，否则渲染会无限递归
      if (compoundPlacementWouldRecurse(project, targetId, asset)) {
        set({ status: '不能把复合片段放进它自己里面' })
        return
      }
      // 转场不是素材、也不是片段：它挂在两段画面的交接点上，只能走 addTransitionToTrack
      if (asset.kind === 'transition') {
        storeNoop('editor', 'addAssetToTrack', '转场不能当素材放到轨道上', { assetId, path: asset.path })
        set({ status: '转场要加在两段画面的交接处，从转场库拖到交接点上' })
        return
      }
      const streams = clipStreamsForAsset(asset)
      const motionId = asset.kind === 'motion' ? motionIdFromPath(asset.path) : null
      const effectId = asset.kind === 'effect' ? effectIdFromPath(asset.path) : null
      const stickerId = asset.kind === 'sticker' ? stickerIdFromPath(asset.path) : null
      // 图像素材固定按静帧处理，避免历史工程里 1 帧的图片几乎不可见
      const mediaFrames =
        asset.kind === 'image' ? Math.max(asset.durationFrames, Math.round(project.fps * 5)) : asset.durationFrames
      const span = effectId ? Math.round(project.fps * 5) : mediaFrames
      const defaultOut = effectId ? Math.min(mediaFrames, Math.max(1, span)) : mediaFrames
      /**
       * 调用方指定了长度就按它放 —— 而且**按它判避让**。
       *
       * 以前只能「按默认长度放 → 再收短」：一条 6 秒的素材想放进 2.7 秒的空档，
       * 放的那一下就撞上了后面那段，被横向推到几十秒之外，收短已经来不及了（2026-10-14 的日志）。
       * 上限口径和 maxOutFrameOf 一致：现算画面的素材随便拉长，普通媒体以素材长度封顶。
       */
      const wanted = opts?.durationFrames
      const generated =
        asset.kind === 'image' ||
        asset.kind === 'motion' ||
        asset.kind === 'effect' ||
        asset.kind === 'sticker' ||
        asset.kind === 'subtitle'
      /**
       * 入点：只有按入出点取内容的素材（视频 / 音频 / 复合片段）才有意义。
       * 现算画面的素材（图片、动效…）进度按片段长度算，入点挪了也看不出区别，一律 0。
       */
      const inFrame =
        !generated && typeof opts?.inFrame === 'number' && Number.isFinite(opts.inFrame) && asset.durationFrames > 1
          ? Math.max(0, Math.min(asset.durationFrames - 1, Math.round(opts.inFrame)))
          : 0
      const cap = generated
        ? Math.max(asset.durationFrames, Math.round(Math.max(1, project.fps) * 600))
        : asset.durationFrames >= 1
          ? asset.durationFrames - inFrame
          : Number.POSITIVE_INFINITY
      const duration =
        typeof wanted === 'number' && Number.isFinite(wanted) && wanted >= 1
          ? Math.max(1, Math.min(cap, Math.round(wanted)))
          : inFrame > 0
            ? Math.max(1, Math.min(cap, defaultOut - inFrame))
            : defaultOut
      const outFrame = inFrame + duration
      const lane = streams.hasVideo && streams.hasAudio ? undefined : streams.hasAudio ? 'audio' : 'video'
      /**
       * 挂载型素材（效果 / 贴纸 / 动效 / 效果链复合片段）走**另一套落点**。
       *
       * 它们在冲突判定里「不占轨道空间」，所以 `unoccupiedStart` 对它们等于没有避让：
       * 从素材库把同一个效果拖三次到同一个位置，会得到三条完全重叠、点不中的片段。
       * 改走 `resolveFxLane`：同位置被占就往上层轨摆，没有空轨就新建一条。
       *
       * 普通画面/音频素材照旧用 `unoccupiedStart`（同轨横向避让），它们本来就占位。
       */
      const passthrough = isPassthroughAsset(asset)
      const at = passthrough
        ? Math.max(0, Math.round(startFrame))
        : unoccupiedStart(project, timeline, trackId, startFrame, duration, undefined, lane)
      const fxLane = passthrough
        ? effectId || isEffectChainAsset(asset)
          ? resolveEffectLane(project, timeline, trackId, at, at + Math.max(1, duration))
          : resolveFxLane(timeline, trackId, at, at + Math.max(1, duration))
        : { trackId, tracks: undefined as Track[] | undefined, createdName: undefined as string | undefined }
      const clip: Clip = {
        id: createId('clip'),
        assetId: asset.id,
        trackId: fxLane.trackId,
        startFrame: at,
        inFrame,
        outFrame,
        volume: 1,
        opacity: 1,
        ...streams,
        motion: motionId ? { id: motionId, durationFrames: asset.durationFrames, params: {} } : undefined,
        effect: effectId ? { id: effectId, durationFrames: asset.durationFrames, params: {} } : undefined,
        sticker: stickerId ? { id: stickerId, durationFrames: asset.durationFrames, params: {} } : undefined
      }
      markHistory(`放入「${asset.name}」`)
      const audioOnly = streams.hasAudio && !streams.hasVideo
      set({
        project: mapTimeline(project, timeline.id, (item) => {
          const synced = syncTimelineTracks({
            ...item,
            tracks: fxLane.tracks ?? item.tracks,
            clips: [...item.clips, clip]
          })
          /**
           * 纯音频落到视频轨/混合轨上时必须把音频层展开，否则「放进去了但看不见」。
           *
           * `syncTimelineTracks` 会因为这条轨上出现了 hasAudio 片段而把它翻成 mixed，
           * 并强制 `audioFolded: true`；而折叠状态下时间线不渲染纯音频片段。
           * 详见 unfoldMixedTrack 的说明。
           */
          return audioOnly ? unfoldMixedTrack(synced, trackId) : synced
        }),
        ...(targetId === project.activeTimelineId ? {
          selectedClipId: clip.id, selectedClipIds: [clip.id], selectedTrackId: fxLane.trackId
        } : {}),
        status: fxLane.createdName
          ? `已放入「${asset.name}」，并新建了叠加轨「${fxLane.createdName}」`
          : `已放入「${timeline.name}」：${asset.name}`
      })
    },
    /**
     * 铺一层底噪（room tone）。
     *
     * ## 为什么要垫底噪
     *
     * 每一刀都会在声音里造一个小缺口。缺口暴露得多了，听众就开始注意剪辑本身，
     * 而不是内容。人声之间掉到**数字绝对静音**，听感上比留一点气口更像「机器剪的」——
     * 真实空间永远有底噪，突然的绝对安静反而不自然。
     *
     * 常规做法是拍摄时单独录 30–60 秒空场音，剪的时候垫在缺口下面。
     * 但我们不需要额外录：**被剪掉的那些气口本身就是完美匹配的底噪** ——
     * 同一支麦、同一个房间、同一个增益，比任何素材库的「环境音」都准。
     *
     * ## 实现上为什么是平铺同一个素材，而不是导出一个音频文件
     *
     * 导出文件要走一次 ffmpeg、要管临时目录、要进素材库、还要处理循环点。
     * 而时间线本来就能表达「同一个素材的同一小段，重复 N 次」——
     * 平铺 N 个片段，每个片段的 in/out 都指向那段气口。零新文件、零新 IPC。
     *
     * 接缝不会咔嗒：导出时每个片段首尾各有 5ms 的等功率斜坡（见 audioMix 的 SEAM_RAMP_SEC），
     * 在底噪这个电平上完全听不出来。
     */
    addRoomToneLayer: (input) => {
      const { project } = get()
      const timelineId = input.timelineId ?? project.activeTimelineId
      const asset = project.assets.find((item) => item.id === input.assetId)
      if (!asset) return { ok: false, message: '找不到底噪取样用的素材', clipCount: 0 }
      if (!asset.hasAudio) return { ok: false, message: '这个素材没有音频，取不到底噪', clipCount: 0 }
      const toneIn = Math.max(0, Math.round(input.inFrame))
      const toneOut = Math.max(toneIn + 1, Math.round(input.outFrame))
      const toneFrames = toneOut - toneIn
      const fromFrame = Math.max(0, Math.round(input.fromFrame))
      const toFrame = Math.max(fromFrame + 1, Math.round(input.toFrame))
      const spanFrames = toFrame - fromFrame
      if (toneFrames < 2) return { ok: false, message: '底噪取样区间太短（不足 2 帧）', clipCount: 0 }
      /**
       * 片段数上限。
       *
       * 一段 0.3 秒的底噪要铺满 10 分钟需要 6000 个片段 —— 时间线会被彻底淹掉，
       * 而且每个片段都是一个接缝。与其铺出一条没人能编辑的轨道，不如直接拒绝并说明
       * 该怎么办（找一段更长的气口）。
       */
      const tiles = Math.ceil(spanFrames / toneFrames)
      if (tiles > 400) {
        return {
          ok: false,
          message: `这段底噪只有 ${toneFrames} 帧，铺满要 ${tiles} 个片段（上限 400）。挑一段更长的气口做取样，或者缩小铺设范围。`,
          clipCount: 0
        }
      }

      // 底噪轨放在最下面：它是垫底的，不参与 solo/mute 的日常操作。
      // 标记成 ambience，这样后续音效/配乐不会被塞到这条垫底轨上
      const trackId = get().addTrack('audio', timelineId, 'ambience')
      if (!trackId) return { ok: false, message: '新建底噪轨失败', clipCount: 0 }

      const streams = clipStreamsForAsset(asset)
      const volume = Math.max(0, Math.min(2, input.volume ?? 1))
      const clips: Clip[] = []
      let cursor = fromFrame
      while (cursor < toFrame) {
        // 最后一块按剩余长度截短，不要超出铺设范围
        const length = Math.min(toneFrames, toFrame - cursor)
        if (length < 2) break
        clips.push({
          id: createId('clip'),
          assetId: asset.id,
          trackId,
          startFrame: cursor,
          inFrame: toneIn,
          outFrame: toneIn + length,
          volume,
          opacity: 1,
          ...streams,
          // 画面层一定要关掉：取样来源往往是带画面的口播素材，
          // 不关的话这条「底噪轨」会把口播画面重复盖 N 次
          hasVideo: false,
          hasAudio: true
        })
        cursor += length
      }
      if (!clips.length) return { ok: false, message: '铺设范围太短，没有生成片段', clipCount: 0 }

      markHistory(`铺底噪（${clips.length} 段）`)
      set({
        project: mapTimeline(project, timelineId, (item) =>
          syncTimelineTracks({ ...item, clips: [...item.clips, ...clips] })
        ),
        status: `已铺底噪：${clips.length} 段，覆盖 ${((toFrame - fromFrame) / Math.max(1, project.fps)).toFixed(1)}s`
      })
      storeAction('editor', 'addRoomToneLayer', {
        素材: asset.name,
        取样帧: `${toneIn}–${toneOut}（${toneFrames} 帧）`,
        铺设帧: `${fromFrame}–${toFrame}`,
        片段数: clips.length,
        音量: volume
      })
      return { ok: true, message: `已铺 ${clips.length} 段底噪`, trackId, clipCount: clips.length }
    },
    /**
     * 给一条已粗剪的轨道套 J-cut：**声音先走，画面后跟**。
     *
     * ## 要解决什么
     *
     * 粗剪之后同一条轨上是 N 个首尾相接的段，音频和画面**切在同一帧**。
     * 于是每个接缝上「声音跳一下」和「画面跳一下」叠在一起，成了一个很明显的咔嚓。
     * 单机位口播尤其明显 —— 那是同一张脸上的跳切。
     *
     * J-cut 的手法是**把画面的那一跳挪开**：让上一个镜头多撑一会儿，盖住下一句话的开头。
     * 观众先听见新句子，过一两百毫秒才看见画面切换，两跳不再重合。
     *
     * ## 多出来的那几帧画面从哪来
     *
     * 从**被剪掉的那段静默**里来。这是这个手法能成立的关键：粗剪在每个接缝处
     * 都丢掉了一段源素材（气口），那段素材的画面还在文件里。所以只在
     * 「这个接缝确实剪掉了至少 lead 帧」的地方做 J-cut，别处跳过。
     *
     * ## 位移数学（逐接缝独立，所以某个接缝做不了不会影响别处）
     *
     * 记 `d_i` = 第 i 个接缝（第 i 段与第 i+1 段之间）画面往后挪多少帧：
     *
     * ```
     * 第 i 段：起点 += d_{i-1}，入点 += d_{i-1}，出点 += d_i
     * （d_{-1} = 0，d_{N-1} = 0）
     * ```
     *
     * 代入算一下末尾：`S_i + d_{i-1} + (out_i + d_i - in_i - d_{i-1})` = `S_{i+1} + d_i`
     * = 第 i+1 段的新起点。**画面轨仍然严格首尾相接，总长也不变。**
     *
     * 音频轨完全不动（原样保留 startFrame / in / out）—— 这是 J-cut 的定义：
     * 动的只有画面。
     *
     * ## 代价，必须告诉用户
     *
     * 单机位口播上，被盖住的那几帧里「听得见说话、看到的却是闭着嘴的上一段」。
     * lead 取 3–6 帧（100–200ms）时这点不同步几乎察觉不到，而且撐住的那几帧
     * 本来就是气口（嘴是闭着的），所以观感上是「还没开口就听见了」而不是「口型错了」。
     * 但 lead 调大就会明显，所以默认值给得很保守。
     */
    applyJCuts: (input) => {
      const { project } = get()
      const timelineId = input.timelineId ?? project.activeTimelineId
      const timeline = getTimeline(project, timelineId)
      const lead = Math.max(1, Math.round(input.leadFrames ?? 4))
      const minClip = Math.max(2, Math.round(input.minClipFrames ?? 5))
      const track = timeline.tracks.find((item) => item.id === input.trackId)
      if (!track) return { ok: false, message: '找不到这条轨道', applied: 0, skipped: [] }
      if (track.locked) return { ok: false, message: '轨道已锁定', applied: 0, skipped: [] }

      const segments = timeline.clips
        .filter((clip) => clip.trackId === track.id && clip.hasVideo && clip.hasAudio)
        .filter((clip) => clipDurationFrames(clip) > 0)
        .sort((a, b) => a.startFrame - b.startFrame)
      if (segments.length < 2) {
        return {
          ok: false,
          message: '这条轨上音画一体的片段不足 2 段，没有接缝可做 J-cut（先粗剪，或检查音频是不是已经分离过了）',
          applied: 0,
          skipped: []
        }
      }
      const asset = project.assets.find((item) => item.id === segments[0].assetId)
      if (!asset) return { ok: false, message: '找不到素材', applied: 0, skipped: [] }

      /**
       * 逐接缝算 `d_i`。
       *
       * 两个约束：
       * 1. 借得到画面 —— `out_i + lead` 不能越过下一段的入点（那才是「被剪掉的静默」的范围），
       *    也不能越过素材总长。
       * 2. 借完之后每一段都还够长（`L_i + d_i - d_{i-1} >= minClip`）。
       *    注意这一条要**顺序**算，因为它依赖上一个接缝的结果。
       */
      const shifts: number[] = new Array(segments.length).fill(0)
      const skipped: Array<{ seam: number; reason: string }> = []
      for (let index = 0; index < segments.length - 1; index += 1) {
        const current = segments[index] as Clip
        const next = segments[index + 1] as Clip
        const removedFrames = next.inFrame - current.outFrame
        if (removedFrames < lead) {
          skipped.push({
            seam: index,
            reason: `这个接缝只剪掉了 ${Math.max(0, removedFrames)} 帧，借不出 ${lead} 帧画面`
          })
          continue
        }
        if (current.outFrame + lead > asset.durationFrames) {
          skipped.push({ seam: index, reason: '已经到素材末尾，没有多余画面可撐' })
          continue
        }
        const previousShift = shifts[index - 1] ?? 0
        const lengthAfter = clipDurationFrames(current) + lead - previousShift
        if (lengthAfter < minClip) {
          skipped.push({ seam: index, reason: `这一段会短到 ${lengthAfter} 帧，不足 ${minClip} 帧` })
          continue
        }
        // 下一段的头会被吃掉 lead 帧，它也得还够长
        const nextLengthAfter = clipDurationFrames(next) - lead
        if (nextLengthAfter < minClip) {
          skipped.push({ seam: index, reason: `下一段会短到 ${nextLengthAfter} 帧，不足 ${minClip} 帧` })
          continue
        }
        shifts[index] = lead
      }
      const applied = shifts.filter((value) => value > 0).length
      if (!applied) {
        return {
          ok: false,
          message: `${segments.length - 1} 个接缝一个都做不了 J-cut：${skipped
            .slice(0, 3)
            .map((item) => item.reason)
            .join('；')}。气口被剪得太干净时会这样 —— 把 residualFrames 调大一点重剪，或者把 leadFrames 调小。`,
          applied: 0,
          skipped
        }
      }

      // 音频独立成轨：J-cut 的定义就是音画切点错开，而一个 Clip 只有一组 in/out
      const audioTrack = insertTrackOfKind(timeline.tracks, 'audio', 'voice')
      const audioClips: Clip[] = segments.map((clip) => ({
        ...clip,
        id: createId('clip'),
        trackId: audioTrack.track.id,
        hasVideo: false,
        hasAudio: true,
        motion: undefined,
        effect: undefined,
        sticker: undefined,
        transition: undefined,
        transitionIn: undefined,
        transitionOut: undefined,
        hidden: false,
        detachedFromClipId: clip.id
      }))

      const byId = new Map(segments.map((clip, index) => [clip.id, index]))
      markHistory(`J-cut（${applied} 处，声音先走 ${lead} 帧）`)
      set({
        project: mapTimeline(project, timelineId, (item) =>
          syncTimelineTracks({
            ...item,
            tracks: audioTrack.tracks,
            clips: [
              ...item.clips.map((clip) => {
                const index = byId.get(clip.id)
                if (index === undefined) return clip
                const inShift = shifts[index - 1] ?? 0
                const outShift = shifts[index] ?? 0
                return {
                  ...clip,
                  // 画面轨这一段整体后挪 inShift，出点后挪 outShift
                  startFrame: clip.startFrame + inShift,
                  inFrame: clip.inFrame + inShift,
                  outFrame: clip.outFrame + outShift,
                  // 音频已经搬到独立轨上了，画面这一份不再发声
                  hasAudio: false
                }
              }),
              ...audioClips
            ]
          })
        ),
        status: `已套 J-cut：${applied}/${segments.length - 1} 个接缝，声音先走 ${lead} 帧（音频已分离到「${audioTrack.track.name}」）`
      })
      storeAction('editor', 'applyJCuts', {
        轨道: track.name,
        段数: segments.length,
        接缝数: segments.length - 1,
        生效: applied,
        提前帧: lead,
        跳过: skipped.slice(0, 6)
      })
      return {
        ok: true,
        message: `${applied} 个接缝套上了 J-cut（声音先走 ${lead} 帧）`,
        applied,
        skipped,
        audioTrackId: audioTrack.track.id
      }
    },
    copySelectedClips: () => {
      const { project, selectedClipId, selectedClipIds } = get()
      /**
       * 多选集只在**确实包含主选中**的时候才用。
       *
       * `selectedClipIds` 会陈旧：有好几个 action（`addAssetToTrack`、`splitClipAt`…）
       * 只设 `selectedClipId` 就走了，没同步清多选集。那时候界面上高亮的是一条，
       * 而 `selectedClipIds` 里还留着上一次框选的好几条 —— 直接用它就会复制到
       * 用户压根没在看的片段，粘出来一堆莫名其妙的东西。
       */
      const multi = selectedClipId && selectedClipIds.includes(selectedClipId) ? selectedClipIds : []
      const ids = multi.length ? multi : selectedClipId ? [selectedClipId] : []
      if (!ids.length) {
        storeNoop('editor', 'copySelectedClips', '没有选中任何片段')
        set({ status: '先选中片段再复制' })
        return
      }
      const found = locateClip(project, ids[0])
      if (!found) return
      const timeline = getTimeline(project, found.timelineId)
      /**
       * 把「分离音频 ↔ 源视频」这一对一起收进来。
       *
       * `moveClips` / `splitClipAt` 都把这一对当整体处理，复制也必须一致 ——
       * 只复制视频那一半的话，副本会是一段没有声音的画面，而用户以为复制的是「这一段」。
       */
      const picked = new Map<string, Clip>()
      for (const id of ids) {
        const clip = timeline.clips.find((item) => item.id === id)
        if (!clip) continue
        picked.set(clip.id, clip)
        for (const partner of findDetachedAudioClips(clip, timeline.clips)) picked.set(partner.id, partner)
        const source = findSourceVideoClip(clip, timeline.clips)
        if (source) picked.set(source.id, source)
      }
      const clips = [...picked.values()]
      if (!clips.length) {
        storeNoop('editor', 'copySelectedClips', '选中的片段不在当前时间线里', { ids })
        return
      }
      const baseFrame = Math.min(...clips.map((clip) => clip.startFrame))
      storeAction('editor', 'copySelectedClips', {
        数量: clips.length,
        clipIds: clips.map((clip) => clip.id).slice(0, 8),
        起点: baseFrame
      })
      // 复制不动工程，天然不占撤销步（history 只快照 project 变更）
      set({
        clipboard: { clips, timelineId: found.timelineId, baseFrame },
        status: clips.length > 1 ? `已复制 ${clips.length} 个片段` : '已复制片段'
      })
    },
    pasteClipboardAtPlayhead: () => {
      const state = get()
      const { clipboard, project } = state
      if (!clipboard || !clipboard.clips.length) {
        storeNoop('editor', 'pasteClipboardAtPlayhead', '剪贴板是空的')
        return { ok: false, message: '剪贴板是空的，先复制片段' }
      }
      const timelineId = project.activeTimelineId
      const timeline = getTimeline(project, timelineId)
      const assetOf = assetLookup(project)
      /**
       * 播放头要从**总线**取，不是从 store 取。
       *
       * store 里的 `playheads` 在播放期间是 4Hz 同步的，直接读会落在几十毫秒前的位置上；
       * 总线是命令式绘制的那个真值（时间线上「在播放头分割」「加标记」用的也是它）。
       */
      const playhead = livePlayhead(timelineId, playheadOf(state, timelineId))
      const delta = playhead - clipboard.baseFrame

      /**
       * 落到**原轨道**上。轨道可能已经不在（换了时间线、轨道被删），那种情况直接拒绝
       * 而不是找一条「像样的」轨道 —— 猜错轨道比不粘贴更难收拾。
       */
      const idMap = new Map<string, string>()
      for (const clip of clipboard.clips) idMap.set(clip.id, createId('clip'))
      const missing: string[] = []
      const locked: string[] = []
      for (const clip of clipboard.clips) {
        const track = timeline.tracks.find((item) => item.id === clip.trackId)
        if (!track) {
          missing.push(clip.trackId)
          continue
        }
        if (track.locked) locked.push(track.name)
        if (!clipFitsTrack(track, clip, assetOf(clip))) missing.push(track.name)
      }
      if (missing.length) {
        storeNoop('editor', 'pasteClipboardAtPlayhead', '原轨道已不存在或放不进这种片段', {
          缺失: missing.slice(0, 6),
          timelineId
        })
        return { ok: false, message: '原来那条轨道不在了，先切回复制时的时间线' }
      }
      if (locked.length) {
        storeNoop('editor', 'pasteClipboardAtPlayhead', '目标轨道已锁定', { 轨道: locked })
        return { ok: false, message: `${locked[0]} 已锁定` }
      }
      // 复合片段不能粘进它自己（或它的子孙）里，否则渲染无限递归
      for (const clip of clipboard.clips) {
        const asset = assetOf(clip)
        if (asset && compoundPlacementWouldRecurse(project, timelineId, asset)) {
          storeNoop('editor', 'pasteClipboardAtPlayhead', '复合片段会递归', { assetId: asset.id })
          return { ok: false, message: '不能把复合片段粘进它自己里面' }
        }
      }

      // A complete copied scene is a separate instance. Individual object copies
      // intentionally stay in the source scene so its camera, masks and lights survive.
      const siblings = new Map<string, string>()
      for (const c of clipboard.clips) {
        const key = c.element?.node?.group
        if (key && !siblings.has(key)) siblings.set(key,createId('group'))
      }
      // A pasted title on a live book cover, for example, still needs that
      // cover and its camera. Across timelines or after the scene has ended,
      // give pasted elements their own recipe, including its parameter curves.
      if (clipboard.timelineId === timeline.id && siblings.size) {
        const ranges = new Map<string, {start:number; end:number}>()
        for (const c of clipboard.clips) {
          const key = c.element?.node?.group
          if (!key) continue
          const start = Math.max(0, c.startFrame + delta)
          const end = start + clipDurationFrames(c)
          const range = ranges.get(key)
          ranges.set(key, {start: Math.min(start, range?.start ?? start), end: Math.max(end, range?.end ?? end)})
        }
        for (const c of timeline.clips) {
          const key = c.element?.node?.group
          const range = key && ranges.get(key)
          if (key && range && !idMap.has(c.id) && c.startFrame < range.end && clipEndFrame(c) > range.start) {
            siblings.delete(key)
          }
        }
      }
      const placed = clipboard.clips.map((clip) => {
        const copy = cloneClip(clip, idMap)
        const node = copy.element?.node
        const group = node && siblings.get(node.group)
        if (node && group && copy.element) copy.element={...copy.element,node:{...node,group}}
        copy.startFrame = Math.max(0, clip.startFrame + delta)
        return copy
      })

      /**
       * 粘贴一律用 strict 口径：效果 / 贴纸 / 动效 / 转场 / 效果链复合片段虽然不占轨道空间，
       * 但把副本精确摞在原件上等于什么都没发生（只是多了一条看不见、选不中的片段）。
       * 这就是「复制粘贴动效、特效之后还是重复叠在一个位置」的根因。
       */
      if (clipsFitAt(timeline, placed, assetOf, 'strict')) {
        const audioOnly = placed.filter((clip) => clip.hasAudio && !clip.hasVideo)
        // 落点全部记下来：「粘贴到哪儿了」出问题时这一行就是证据
        storeAction('editor', 'pasteClipboardAtPlayhead', {
          数量: placed.length,
          播放头: playhead,
          位移: delta,
          落点: placed.map((clip) => `${clip.trackId.slice(-6)}@${clip.startFrame}`).slice(0, 8)
        })
        markHistory(placed.length > 1 ? `粘贴 ${placed.length} 个片段` : '粘贴片段')
        set({
          project: mapTimeline(project, timelineId, (item) => {
            let next = syncTimelineTracks({ ...item, clips: [...item.clips, ...placed] })
            // 纯音频落到视频/混合轨上要展开音频层，否则「粘进去了但看不见」
            for (const clip of audioOnly) next = unfoldMixedTrack(next, clip.trackId)
            return next
          }),
          selectedClipId: placed[0].id,
          selectedClipIds: placed.map((clip) => clip.id),
          selectedTrackId: placed[0].trackId,
          status: placed.length > 1 ? `已粘贴 ${placed.length} 个片段` : '已粘贴片段'
        })
        return { ok: true, message: placed.length > 1 ? `已粘贴 ${placed.length} 个片段` : '已粘贴片段' }
      }

      /**
       * 播放头处放不下 —— **自动往上层轨道叠**，不弹窗、也不在原轨道上避让。
       *
       * 这三种做法的差别值得写下来：
       * - 原轨道避让（`resolveUnoccupiedStart`）：片段会静默跑到最近的空位上，
       *   「我明明粘在这儿，它却跑到别处」。
       * - 弹窗问「上层轨道还是轨道末尾」：每次粘贴都被打断一下，而且粘贴是高频操作。
       * - 往上层叠（现在这个）：和「同一个时间点可以有多层画面」的直觉一致，
       *   也是在同一处连按 Ctrl+V 时唯一不会把片段堆成一摞的做法。
       *
       * 注意：**不能**退回「就地叠在一起」。那会在同一条轨道同一个位置摞出好几条片段，
       * 时间线上看起来「粘贴的全都重复在一个位置」，而且之后按 id 的操作会命中错的那条。
       */
      const above = resolveAboveTracks(timeline, placed, assetOf, 'strict')
      if (!above) {
        storeNoop('editor', 'pasteClipboardAtPlayhead', '播放头处放不下，也插不出上层轨道', {
          数量: placed.length,
          播放头: playhead
        })
        return { ok: false, message: '播放头位置放不下，也插不出上层轨道' }
      }
      const lifted = placed.map((clip) => ({
        ...clip,
        trackId: above.remap.get(clip.trackId) ?? clip.trackId
      }))
      /**
       * 新插的轨道是空的，正常必然放得下。真放不下只有一种可能：这一批**自己之间**就重叠
       * （复制时选中集里就有摞在一起的片段）。那种情况宁可不粘，也不能叠着写进工程。
       */
      if (above.created && !clipsFitAt(timeline, lifted, assetOf, 'strict')) {
        storeNoop('editor', 'pasteClipboardAtPlayhead', '上层新轨也放不下（这一批自身重叠）', {
          数量: lifted.length
        })
        return { ok: false, message: '这组片段自身就重叠，放不进一条新轨' }
      }
      const liftedAudioOnly = lifted.filter((clip) => clip.hasAudio && !clip.hasVideo)
      const destNames = [...new Set(lifted.map((clip) => clip.trackId))]
        .map((trackId) => above.tracks.find((track) => track.id === trackId)?.name)
        .filter(Boolean)
        .join('、')
      const message = above.created
        ? `播放头处被占，已在上方新建轨道并粘贴（${destNames}）`
        : `播放头处被占，已粘贴到上层轨道 ${destNames}`
      storeAction('editor', 'pasteClipboardAtPlayhead 上移到上层轨道', {
        数量: lifted.length,
        播放头: playhead,
        新建轨道: above.created,
        目标轨道: destNames,
        落点: lifted.map((clip) => `${clip.trackId.slice(-6)}@${clip.startFrame}`).slice(0, 8)
      })
      // 插轨和插片段必须在**同一次 set** 里，否则撤销要按两下
      markHistory(lifted.length > 1 ? `粘贴 ${lifted.length} 个片段到上层轨道` : '粘贴片段到上层轨道')
      set({
        project: mapTimeline(project, timelineId, (item) => {
          let next = syncTimelineTracks({
            ...item,
            tracks: above.tracks,
            clips: [...item.clips, ...lifted]
          })
          for (const clip of liftedAudioOnly) next = unfoldMixedTrack(next, clip.trackId)
          return next
        }),
        selectedClipId: lifted[0].id,
        selectedClipIds: lifted.map((clip) => clip.id),
        selectedTrackId: lifted[0].trackId,
        status: message
      })
      return { ok: true, message }
    },
    addMotionToTrack: (motionId, trackId, startFrame, timelineId, opts) => {
      const disabled = motionCreationHint(motionId)
      if (disabled) return set({ status: disabled })
      // 三维 MG 模板这类条目：由认领方渲染成视频再放（见 lib/externalInsert.ts）
      if (tryExternalInsert('motion', motionId, trackId, startFrame, timelineId)) return
      const { project } = get()
      const def = motionAssetById(motionId)
      if (!def) {
        set({ status: '找不到该动效素材' })
        return
      }
      const targetId = timelineId ?? project.activeTimelineId
      const timeline = getTimeline(project, targetId)
      const track = timeline.tracks.find((item) => item.id === trackId)
      if (!track || track.kind === 'audio' || track.kind === 'subtitle') {
        set({ status: '动效请拖到视频轨' })
        return
      }
      if (track.locked) {
        set({ status: '轨道已锁定' })
        return
      }
      const binding = bindGraphicDocument(project,def.id,'motion')
      const path = motionPath(binding.id)
      let nextProject = project
      let asset = project.assets.find((item) => item.path === path)
      if (!asset) {
        asset = {
          id: createId('asset'),
          path,
          ...(binding.embeddedDoc ? {embeddedDoc:binding.embeddedDoc} : {}),
          name: def.name,
          kind: 'motion',
          durationSec: def.durationFrames / project.fps,
          durationFrames: def.durationFrames,
          hasAudio: false
        }
        nextProject = { ...project, assets: [...project.assets, asset] }
      }
      // 落点避让：请求的轨被占了就往上找/建一条，避免十几个动效糊在同一行。见 resolveFxLane
      registerGraphicDocument(asset)
      const at = Math.max(0, Math.floor(startFrame))
      const requested = Math.round(Number(opts?.durationFrames))
      const frames = Number.isFinite(requested) && requested > 0 ? requested : asset.durationFrames
      const lane = resolveFxLane(timeline, trackId, at, at + frames)
      const clip: Clip = {
        id: createId('clip'),
        assetId: asset.id,
        trackId: lane.trackId,
        startFrame: at,
        inFrame: 0,
        outFrame: frames,
        volume: 1,
        opacity: 1,
        hasVideo: true,
        hasAudio: false,
        motion: { id: binding.id, durationFrames: def.durationFrames, params: {} }
      }
      markHistory(`放入动效「${def.name}」`)
      set({
        project: mapTimeline(nextProject, timeline.id, (item) =>
          syncTimelineTracks({
            ...item,
            tracks: lane.tracks ?? item.tracks,
            clips: [...item.clips, clip]
          })
        ),
        selectedClipId: clip.id,
        selectedTrackId: lane.trackId,
        status: lane.createdName
          ? `已放入动效「${def.name}」，并新建了叠加轨「${lane.createdName}」`
          : `已放入动效「${def.name}」`
      })
    },
    addEffectToTrack: (effectId, trackId, startFrame, timelineId, opts) => {
      if (tryExternalInsert('effect', effectId, trackId, startFrame, timelineId)) return
      const { project } = get()
      const def = effectAssetById(effectId)
      if (!def) {
        set({ status: '找不到该视频效果' })
        return
      }
      const targetId = timelineId ?? project.activeTimelineId
      const timeline = getTimeline(project, targetId)
      const track = timeline.tracks.find((item) => item.id === trackId)
      if (!track || track.kind === 'audio' || track.kind === 'subtitle') {
        set({ status: '视频效果请拖到视频轨' })
        return
      }
      if (track.locked) {
        set({ status: '轨道已锁定' })
        return
      }
      const binding = bindGraphicDocument(project,def.id,'effect')
      const path = effectPath(binding.id)
      let nextProject = project
      let asset = project.assets.find((item) => item.path === path)
      const span = Math.max(1, Math.round(project.fps * 5))
      const maxFrames = Math.max(span, Math.round(project.fps * 3600))
      // 插件效果：记下来自哪个插件、哪个版本（换一台没装这个插件的电脑打开工程，才知道缺的是谁）
      const owner = pluginEffectOwner(def.id)
      const plugin = owner ? { id: owner.pluginId, version: owner.version, name: owner.pluginName } : undefined
      if (!asset) {
        asset = {
          id: createId('asset'),
          path,
          ...(binding.embeddedDoc ? {embeddedDoc:binding.embeddedDoc} : {}),
          name: def.name,
          kind: 'effect',
          durationSec: maxFrames / project.fps,
          durationFrames: maxFrames,
          hasAudio: false,
          ...(plugin ? { plugin } : {})
        }
        nextProject = { ...project, assets: [...nextProject.assets, asset] }
      } else if (plugin && (asset.plugin?.version !== plugin.version || asset.plugin?.id !== plugin.id)) {
        // 插件升级过：素材上的版本跟着更新成这次放上去时的版本
        const updated = { ...asset, plugin }
        asset = updated
        nextProject = { ...project, assets: project.assets.map((item) => (item.id === updated.id ? updated : item)) }
      }
      // 落点避让：请求的轨被占了就找一条能让效果作用到宿主的轨。见 resolveEffectLane
      registerGraphicDocument(asset)
      const at = Math.max(0, Math.floor(startFrame))
      const wanted = Math.round(Number(opts?.durationFrames))
      const frames = Number.isFinite(wanted) && wanted > 0 ? Math.min(asset.durationFrames, wanted) : Math.min(asset.durationFrames, span)
      const lane = resolveEffectLane(nextProject, timeline, trackId, at, at + frames)
      const clip: Clip = {
        id: createId('clip'),
        assetId: asset.id,
        trackId: lane.trackId,
        startFrame: at,
        inFrame: 0,
        outFrame: frames,
        volume: 1,
        opacity: 1,
        hasVideo: true,
        hasAudio: false,
        effect: { id: binding.id, durationFrames: frames, params: {
          ...(def.id===LIVE_LIP_ID&&!opts?.params?.lipMode ? newLiveLip : {}), ...opts?.params
        } }
      }
      markHistory(`放入效果「${def.name}」`)
      const laneNote = lane.createdName ? `（新建了叠加轨「${lane.createdName}」）` : ''
      set({
        project: mapTimeline(nextProject, timeline.id, (item) =>
          syncTimelineTracks({
            ...item,
            tracks: lane.tracks ?? item.tracks,
            clips: [...item.clips, clip]
          })
        ),
        selectedClipId: clip.id,
        selectedTrackId: lane.trackId,
        status:
          isMattingEffectId(def.id)
            ? `已放入「${def.name}」${laneNote}。点播放会提示应用，抠完后用缓存素材预览，不会实时抠`
            : `已放入效果「${def.name}」${laneNote}。播放头要落在这段青色条上，才会作用到最近一条重叠的画面`
      })
      // 拖入和双击效果时也要按真实窗口分段。带参数的工具在整套版式落地后统一补量。
      if (!opts && /^fx-(?:eb[1237]|er[12]|e2[st]|e10h|e15|e17|e19|wg-|split-|tk-|sy-|reel-)/.test(def.id)) {
        void import('./lib/faceSpans').then(({ ensureHostFaceSpans }) => {
          const current = locateClip(get().project, clip.id, timeline.id)?.clip
          if (current?.effect?.id !== def.id) return
          return ensureHostFaceSpans(timeline.id, current.startFrame, clipEndFrame(current))
        }).catch(error => console.warn('人物窗补量失败', error))
      }
      // Auto-bind only new, unconfigured effects on a single recognised source.
      // Never select the user's most recent speaker for a different video.
      if(def.id===LIVE_LIP_ID&&!opts?.params&&typeof window!=='undefined'&&window.desktop?.lipStudio){
        void import('./lib/cv/faceMeshJobs').then(async({faceSpansOf})=>{
          const paths=()=>new Set(faceSpansOf(get().project,clip.id).map(s=>s.asset.path))
          const sources=paths()
          if(sources.size!==1)return
          const source=[...sources][0]
          const studio=await window.desktop.lipStudio({action:'status',source})
          const speaker=matchingSpeaker(studio)
          const now=locateClip(get().project,clip.id,timeline.id)?.clip
          const values=now?.effect?.params
          if(!speaker||!now?.effect||!values||values.lipMode!=='stream'||values.speakerId!==undefined)return
          const current=paths()
          if(current.size!==1||!current.has(source)||Object.keys(values).some(k=>!(k in newLiveLip)&&k!=='mesh'&&k!=='audioTrackId'))return
          const params={...speakerParams(studio,speaker),...values}
          set({project:updateClip(get().project,clip.id,{effect:{...now.effect,params}},timeline.id)})
        }).catch(()=>{ /* Keep the generic driver if model discovery is unavailable. */ })
      }
    },
    addStickerToTrack: (stickerId, trackId, startFrame, timelineId, opts) => {
      const { project } = get()
      const def = stickerAssetById(stickerId)
      if (!def) {
        set({ status: '找不到该贴纸' })
        return
      }
      const targetId = timelineId ?? project.activeTimelineId
      const timeline = getTimeline(project, targetId)
      const track = timeline.tracks.find((item) => item.id === trackId)
      if (!track || track.kind === 'audio' || track.kind === 'subtitle') {
        set({ status: '贴纸请拖到视频轨' })
        return
      }
      if (track.locked) {
        set({ status: '轨道已锁定' })
        return
      }
      const binding = bindGraphicDocument(project,def.id,'sticker')
      const path = stickerPath(binding.id)
      let nextProject = project
      let asset = project.assets.find((item) => item.path === path)
      if (!asset) {
        asset = {
          id: createId('asset'),
          path,
          ...(binding.embeddedDoc ? {embeddedDoc:binding.embeddedDoc} : {}),
          name: def.name,
          kind: 'sticker',
          durationSec: def.durationFrames / project.fps,
          durationFrames: def.durationFrames,
          hasAudio: false
        }
        nextProject = { ...project, assets: [...project.assets, asset] }
      }
      // 落点避让：请求的轨被占了就往上找/建一条。见 resolveFxLane
      registerGraphicDocument(asset)
      const at = Math.max(0, Math.floor(startFrame))
      const requested = Math.round(Number(opts?.durationFrames))
      const frames = Number.isFinite(requested) && requested > 0 ? requested : asset.durationFrames
      const lane = resolveFxLane(timeline, trackId, at, at + frames)
      const clip: Clip = {
        id: createId('clip'),
        assetId: asset.id,
        trackId: lane.trackId,
        startFrame: at,
        inFrame: 0,
        outFrame: frames,
        volume: 1,
        opacity: 1,
        hasVideo: true,
        hasAudio: false,
        sticker: { id: binding.id, durationFrames: def.durationFrames, params: {} }
      }
      markHistory(`放入贴纸「${def.name}」`)
      set({
        project: mapTimeline(nextProject, timeline.id, (item) =>
          syncTimelineTracks({
            ...item,
            tracks: lane.tracks ?? item.tracks,
            clips: [...item.clips, clip]
          })
        ),
        selectedClipId: clip.id,
        selectedTrackId: lane.trackId,
        status: lane.createdName
          ? `已放入贴纸「${def.name}」，并新建了叠加轨「${lane.createdName}」`
          : `已放入贴纸「${def.name}」`
      })
    },
    addTransitionToTrack: (transitionId, trackId, startFrame, timelineId) => {
      const { project } = get()
      const def = transitionAssetById(transitionId)
      if (!def) {
        storeNoop('editor', 'addTransitionToTrack', '转场 id 不存在', { transitionId })
        set({ status: '找不到该转场' })
        return { ok: false, message: '找不到该转场' }
      }
      const targetId = timelineId ?? project.activeTimelineId
      const timeline = getTimeline(project, targetId)
      const track = timeline.tracks.find((item) => item.id === trackId)
      if (!track || track.kind === 'audio' || track.kind === 'subtitle') {
        const message = '转场只能加在视频轨上两段画面的交接处'
        set({ status: message })
        return { ok: false, message }
      }
      if (track.locked) {
        set({ status: '轨道已锁定' })
        return { ok: false, message: '轨道已锁定' }
      }
      /**
       * 转场只能落在交接点上，所以这里不是「放一条片段」，而是先把落点吸附到最近的交接点。
       * 每段画面都有出点交接（和后一段的剪切点，或者结尾的淡出）和可能的入点交接（开头的淡入），
       * 所以落在任意一段画面上都能吸到那一段更近的那一头。
       */
      const junction = nearestTransitionJunction(timeline.clips, project.assets, trackId, startFrame)
      if (!junction) {
        storeNoop('editor', 'addTransitionToTrack', '这条轨道上没有画面，没有可挂转场的交接点', {
          trackId,
          startFrame
        })
        const message = '这条轨道上还没有画面，转场要加在两段画面之间'
        set({ status: message })
        return { ok: false, message }
      }
      /**
       * 落点离任何交接点都很远、而且压根没落在画面上（轨道空白处）时不猜。
       * 不设这个门槛的话，往一段很长的空白里拖一条转场会无声无息地吸到几十秒外的剪切点上。
       * 落在某段画面里是另一回事：那时最近的交接点必然是这一段的头或尾，吸过去是对的。
       */
      const inPicture = timeline.clips.some((clip) => {
        if (clip.trackId !== trackId || !clip.hasVideo) return false
        return startFrame >= clip.startFrame && startFrame < clipEndFrame(clip)
      })
      const gap = Math.abs(junction.cutFrame - startFrame)
      if (!inPicture && gap > Math.round(project.fps * 2)) {
        storeNoop('editor', 'addTransitionToTrack', '落点离最近的交接点太远，没有落下', {
          trackId,
          落点帧: startFrame,
          最近交接点帧: junction.cutFrame,
          差距帧: gap
        })
        const message = `这里离最近的画面交接有 ${(gap / Math.max(1, project.fps)).toFixed(1)} 秒，转场请拖到两段画面的交接处`
        set({ status: message })
        return { ok: false, message }
      }
      return get().attachTransition(
        transitionId,
        { clipId: junction.clipId, edge: junction.edge },
        timeline.id
      )
    },
    attachTransition: (transitionId, slot, timelineId) => {
      const { project } = get()
      const def = transitionAssetById(transitionId)
      if (!def) {
        storeNoop('editor', 'attachTransition', '转场 id 不存在', { transitionId })
        set({ status: '找不到该转场' })
        return { ok: false, message: '找不到该转场' }
      }
      const found = locateClip(project, slot.clipId, timelineId)
      if (!found) {
        const message = '找不到这个交接点所在的片段'
        set({ status: message })
        return { ok: false, message }
      }
      if (isTrackLocked(project, found.clip.trackId, found.timelineId)) {
        set({ status: '轨道已锁定' })
        return { ok: false, message: '轨道已锁定' }
      }
      const timeline = getTimeline(project, found.timelineId)
      const junction = findTransitionJunction(timeline.clips, project.assets, slot)
      if (!junction) {
        storeNoop('editor', 'attachTransition', '这个交接点已经不存在了', slot)
        const message = '这里已经不是一个交接点了（片段被挪走或删掉了）'
        set({ status: message })
        return { ok: false, message }
      }
      const previous = attachedTransition(found.clip, slot.edge)
      const existing = !previous && stripAt(project, timeline, slot)
      if (existing) {
        if (isTrackLocked(project, existing.trackId, found.timelineId)) {
          set({ status: '转场轨道已锁定' })
          return { ok: false, message: '转场轨道已锁定' }
        }
        const message = `已更新转场「${def.name}」`
        markHistory(message)
        set({
          project: replaceStrip(project, timeline, existing, def.id),
          selectedClipId: existing.id, selectedClipIds: [existing.id], selectedTransition: null,
          status: message
        })
        return { ok: true, message, slot, stripId: existing.id, durationFrames: clipDurationFrames(existing) }
      }
      const align = previous?.align ?? 'center'
      const capacity = transitionCapacityFrames(junction, align)
      const wanted = previous?.durationFrames ?? transitionDefaultFrames(def, project.fps)
      const durationFrames = Math.max(2, Math.min(capacity, wanted))
      const value: ClipTransitionEdge = {
        id: def.id,
        durationFrames,
        align,
        // 记下「这是两段之间的交叉过渡」：以后其中一段被删掉 / 挪走时要跟着删，
        // 而结尾的淡出本来就只有一侧，不该因为旁边没片段就消失
        ...(junction.out && junction.inn ? { paired: true } : {}),
        // 换转场预设时旧参数大多对不上（每个预设的参数表不同），直接清空更省心
        params: {}
      }
      markHistory(previous ? `换成转场「${def.name}」` : `加转场「${def.name}」`)
      /**
       * 只写这一条转场，**不动任何片段**。
       *
       * 余量不够时窗口会被 `resolveJunctionPlan` 整体滑进可用余量里（保长度、
       * 两侧仍是真实帧），代价是窗口不居中 —— 属性面板会如实说明，并给一个
       * 显式的「裁出余量让它居中」按钮。加转场本身绝不改片段长度或时间线总长。
       */
      const nextProject = updateClip(
        project,
        slot.clipId,
        slot.edge === 'out' ? { transitionOut: value } : { transitionIn: value },
        found.timelineId
      )
      const nextTimeline = getTimeline(nextProject, found.timelineId)
      const nextJunction = findTransitionJunction(nextTimeline.clips, nextProject.assets, slot)
      const room = nextJunction ? transitionRoom(nextJunction, value, project.fps) : null
      storeAction('editor', 'attachTransition', {
        转场: `${def.name}(${def.id})`,
        交接点: `${slot.clipId} 的${slot.edge === 'out' ? '出' : '入'}点`,
        剪切点帧: junction.cutFrame,
        两侧: `${junction.out?.clip.id ?? '(下层/黑场)'} → ${junction.inn?.clip.id ?? '(下层/黑场)'}`,
        时长帧: durationFrames,
        容量帧: capacity
      })
      const message = transitionStatusText(def.name, room, project.fps)
      // Keep legacy edge editing intact. A new transition gets a draggable clip by default.
      if (!previous) {
        const split = separateTransitions(nextProject, nextTimeline,
          target => target.clipId === slot.clipId && target.edge === slot.edge)
        const stripId = split.changes[0]?.elements[0]
        if (stripId) {
          set({
            project: split.project, selectedTransition: null, selectedClipId: stripId, selectedClipIds: [stripId],
            status: message
          })
          const strip = getTimeline(split.project, timeline.id).clips.find(c => c.id === stripId)
          return { ok: true, message, slot, stripId, durationFrames: strip ? clipDurationFrames(strip) : durationFrames }
        }
      }
      set({
        project: nextProject,
        selectedTransition: slot,
        selectedClipId: null,
        selectedClipIds: [],
        status: message
      })
      return { ok: true, message, slot, durationFrames }
    },
    removeTransition: (slot, timelineId) => {
      const state = get()
      const target = slot ?? state.selectedTransition
      if (!target) {
        storeNoop('editor', 'removeTransition', '没有指定也没有选中任何转场')
        set({ status: '先点选一条转场' })
        return
      }
      const found = locateClip(state.project, target.clipId, timelineId)
      if (!found) return
      if (!attachedTransition(found.clip, target.edge)) {
        storeNoop('editor', 'removeTransition', '这个交接点上没有转场', target)
        return
      }
      if (isTrackLocked(state.project, found.clip.trackId, found.timelineId)) {
        set({ status: '轨道已锁定' })
        return
      }
      /**
       * 删转场要把当初为了「真正重叠」让出的帧**还回去**，时间线恢复原长。
       * 必须在改动片段之前先把交接点问出来 —— 删掉转场之后 `locateTransition` 就找不到它了。
       */
      const edge = attachedTransition(found.clip, target.edge)
      const before = locateTransition(state.project, target, timelineId)
      const consumed = edge?.consumed
      markHistory('删除转场')
      let next = updateClip(
        state.project,
        target.clipId,
        target.edge === 'out' ? { transitionOut: undefined } : { transitionIn: undefined },
        found.timelineId
      )
      let restored = 0
      if (before && consumed && (consumed.out > 0 || consumed.inn > 0)) {
        const result = restoreTransitionHandles(
          next,
          before.timelineId,
          {
            outClipId: before.junction.out?.clip.id ?? null,
            innClipId: before.junction.inn?.clip.id ?? null,
            cutFrame: before.junction.cutFrame
          },
          consumed
        )
        next = result.project
        restored = result.total
      }
      set({
        project: next,
        selectedTransition: sameTransitionSlot(state.selectedTransition, target)
          ? null
          : state.selectedTransition,
        status: restored
          ? `已删除转场，已还回两段各自让出的 ${restored} 帧（总时长恢复 ${(restored / Math.max(1, state.project.fps)).toFixed(2)} 秒）`
          : '已删除转场'
      })
    },
    setTransitionDuration: (slot, durationFrames, timelineId) => {
      markHistory('调整转场时长', { coalesceKey: `transitionDuration:${slot.clipId}:${slot.edge}` })
      const { project } = get()
      const edit = locateTransition(project, slot, timelineId)
      if (!edit) return
      const capacity = transitionCapacityFrames(edit.junction, edit.transition.align ?? 'center')
      const next = Math.max(2, Math.min(capacity, Math.round(durationFrames)))
      if (next === edit.transition.durationFrames) return
      const value: ClipTransitionEdge = { ...edit.transition, durationFrames: next }
      const room = transitionRoom(edit.junction, value, project.fps)
      set({
        project: writeTransition(project, slot, value, edit.timelineId),
        status: `转场 ${(next / Math.max(1, project.fps)).toFixed(2)} 秒${room.effective < room.wanted ? `（素材余量只够 ${(room.effective / Math.max(1, project.fps)).toFixed(2)} 秒）` : ''
          }`
      })
    },
    setTransitionAlign: (slot, align, timelineId) => {
      markHistory('调整转场对齐')
      const { project } = get()
      const edit = locateTransition(project, slot, timelineId)
      if (!edit) return
      const capacity = transitionCapacityFrames(edit.junction, align)
      const value: ClipTransitionEdge = {
        ...edit.transition,
        align,
        durationFrames: Math.max(2, Math.min(capacity, edit.transition.durationFrames))
      }
      set({
        project: writeTransition(project, slot, value, edit.timelineId),
        status:
          align === 'center'
            ? '转场横跨剪切点'
            : align === 'start'
              ? '转场落在后一段开头'
              : '转场落在前一段结尾'
      })
    },
    concedeTransitionRoom: (slot, timelineId) => {
      /**
       * 用户显式发起的一次编辑：把两段各裁掉一点变成余量，让过渡窗口能居中，
       * 并且两侧都用真实帧。**会缩短时间线总长**，所以只能走这条明确的入口，
       * 绝不作为「加转场」的副作用。
       *
       * 实现就是对时间线区间 `[cut - need.out, cut + need.inn)` 做一次全轨 ripple 删除，
       * 让出的帧数记在 `consumed` 上，删转场时原数还回去。
       */
      const { project } = get()
      const edit = locateTransition(project, slot, timelineId)
      if (!edit) return
      const { need, total } = transitionConcessionNeed(project, slot, timelineId)
      if (total <= 0) {
        storeNoop('editor', 'concedeTransitionRoom', '余量本来就够，不需要裁', slot)
        set({ status: '两侧余量已经够了，过渡窗口本来就居中' })
        return
      }
      markHistory('裁出转场余量')
      const ref: TransitionEdgeRef = {
        outClipId: edit.junction.out?.clip.id ?? null,
        innClipId: edit.junction.inn?.clip.id ?? null,
        cutFrame: edit.junction.cutFrame
      }
      const rippled = concedeTransitionHandles(project, edit.timelineId, ref, need)
      // 累加：反复裁时只补差量，删转场时才能把总共让出的帧原数还回去
      const prev = edit.transition.consumed ?? { out: 0, inn: 0 }
      const next = writeTransition(
        rippled.project,
        slot,
        { ...edit.transition, consumed: { out: prev.out + need.out, inn: prev.inn + need.inn } },
        edit.timelineId
      )
      const sec = (rippled.total / Math.max(1, project.fps)).toFixed(2)
      const squeezed = rippled.squeezed.length
        ? `；有 ${rippled.squeezed.length} 个片段整段落在裁掉的区间里、已被压到最短`
        : ''
      set({
        project: next,
        status: `已裁出余量：左段让出 ${need.out} 帧、右段让出 ${need.inn} 帧，过渡窗口现在居中且两侧都是真实帧（总时长缩短 ${sec} 秒，Ctrl+Z 可撤销）${squeezed}`
      })
    },
    patchClip: (clipId, patch, timelineId) => {
      const found=locateClip(get().project,clipId,timelineId)
      if(!found)return
      if(isTrackLocked(get().project,found.clip.trackId,found.timelineId))return set({status:'轨道已锁定'})
      if(patch.audio&&found.clip.audio){
        const old=found.clip.audio
        const audio={...patch.audio}
        if(audio.fadeInFrames!==old.fadeInFrames)delete audio.fadeInOffsetFrames
        if(audio.fadeOutFrames!==old.fadeOutFrames)delete audio.fadeOutOffsetFrames
        patch={...patch,audio}
      }
      // patchClip 是很多面板的公共出口（拖动/改数值都会连续调），必须合并，
      // 否则拖一次滑块就能塞满整个历史栈。
      // 字段名要排序：同一次拖动里 patch 的键顺序可能变（{x,y} / {y,x}），不排序就会被拆成好几步
      markHistory('修改片段', { coalesceKey: `patchClip:${clipId}:${Object.keys(patch).sort().join(',')}` })
      set((state) => ({
        project: updateClip(state.project, clipId, patch, timelineId)
      }))
    },
    setMotionParam: (clipId, key, value, timelineId) => {
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      if (!found) return
      const asset = project.assets.find((item) => item.id === found.clip.assetId)
      const motionId = found.clip.motion?.id ?? (asset ? motionIdFromPath(asset.path) : null)
      const disabled = motionDisabledHint(motionId)
      if (disabled) return set({ status: disabled })
      const def = motionId ? motionAssetById(motionId) : undefined
      if (!motionId || !def) return
      if (motionId === CURSOR_FLEET_ID && def.ownParams?.some((p) => p.key === key && p.hidden)) return
      markHistory('调整动效参数', { coalesceKey: `motionParam:${clipId}:${key}` })
      const paramTracks = animatedParamEdit(found.clip, key, value, playheadOf(get(), found.timelineId))
      if (paramTracks) {
        set(applyElementParameterEdit(project, found.timelineId, found.clip, { paramTracks }))
        return
      }
      const params = compactMotionParams(def, { ...(found.clip.motion?.params ?? {}), [key]: value })
      set(applyElementParameterEdit(project, found.timelineId, found.clip, {
        motion: {
          id: motionId,
          durationFrames: found.clip.motion?.durationFrames ?? def.durationFrames,
          params
        }
      }))
    },
    resetMotionParams: (clipId, timelineId) => {
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      if (!found) return
      const asset = project.assets.find((item) => item.id === found.clip.assetId)
      const motionId = found.clip.motion?.id ?? (asset ? motionIdFromPath(asset.path) : null)
      const disabled = motionDisabledHint(motionId)
      if (disabled) return set({ status: disabled })
      const def = motionId ? motionAssetById(motionId) : undefined
      if (!motionId || !def) return
      markHistory('重置动效参数')
      // 工程快照和原片段坐标是片头的输入。重置只还原鼠标和运镜。
      const params = found.clip.element?.part ? Object.fromEntries(Object.entries(found.clip.motion?.params ?? {}).filter(([k]) =>
        ['plan','track','at','items','kind','title','head','sub','n','kicker','first'].includes(k))) : motionId === CURSOR_FLEET_ID
        ? Object.fromEntries(Object.entries(found.clip.motion?.params ?? {}).filter(([key]) => def.ownParams?.some((p) => p.key === key && p.hidden)))
        : {}
      set(applyElementParameterEdit(project, found.timelineId, found.clip, {
        motion: {
          id: motionId,
          durationFrames: found.clip.motion?.durationFrames ?? def.durationFrames,
          params
        }
      }))
    },
    setEffectParams: (clipId, patch, label, timelineId) => {
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      if (!found) return
      const asset = project.assets.find((item) => item.id === found.clip.assetId)
      const effectId = found.clip.effect?.id ?? (asset ? effectIdFromPath(asset.path) : null)
      const def = effectId ? effectAssetById(effectId) : undefined
      if (!effectId || !def) return
      markHistory(label ?? '调整效果参数')
      const params = compactEffectParams(def, { ...(found.clip.effect?.params ?? {}), ...patch })
      storeAction('editor', 'setEffectParams', { clipId, 效果: effectId, 参数: Object.keys(patch) })
      set(applyElementParameterEdit(get().project, found.timelineId, found.clip, {
        effect: {
          id: effectId,
          durationFrames: found.clip.effect?.durationFrames ?? def.durationFrames,
          params
        }
      }))
    },
    setEffectParam: (clipId, key, value, timelineId) => {
      markHistory('调整效果参数', { coalesceKey: `effectParam:${clipId}:${key}` })
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      if (!found) return
      const asset = project.assets.find((item) => item.id === found.clip.assetId)
      const effectId = found.clip.effect?.id ?? (asset ? effectIdFromPath(asset.path) : null)
      if(found.clip.transitionStrip&&found.clip.effect){
        const touched=animatedParamEdit(found.clip,key,value,playheadOf(get(),found.timelineId))
        const before=found.clip.effect
        const patch=touched?{paramTracks:touched}:{effect:{...before,params:{...before.params,[key]:value}}}
        set(applyElementParameterEdit(project, found.timelineId, found.clip, patch))
        return
      }
      const def = effectId ? effectAssetById(effectId) : undefined
      if (!effectId || !def) return
      const paramTracks = animatedParamEdit(found.clip, key, value, playheadOf(get(), found.timelineId))
      if (paramTracks) {
        set(applyElementParameterEdit(project, found.timelineId, found.clip, { paramTracks }))
        return
      }
      const params = compactEffectParams(def, { ...(found.clip.effect?.params ?? {}), [key]: value })
      set(applyElementParameterEdit(project, found.timelineId, found.clip, {
        effect: {
          id: effectId,
          durationFrames: found.clip.effect?.durationFrames ?? def.durationFrames,
          params
        }
      }))
    },
    /**
     * 秒表：参数没有关键帧 → 在播放头处建第一个（值用当前生效值，画面不跳）；
     * 已有关键帧 → 整条轨道删掉，回到静态值。
     */
    toggleParamKeyframe: (clipId, key, value, timelineId) => {
      markHistory('开关关键帧轨道')
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      if (!found) return
      const tracks = { ...(found.clip.paramTracks ?? {}) }
      const existing = tracks[key]
      if (existing && existing.length > 0) {
        delete tracks[key]
        storeAction('editor', 'toggleParamKeyframe.off', {
          clipId,
          参数: key,
          删掉的关键帧数: existing.length,
          说明: '整条轨道删掉，该参数回到静态值'
        })
      } else {
        const localFrame = Math.min(clipDurationFrames(found.clip)-1, Math.max(0, Math.round(playheadOf(get(), found.timelineId) - found.clip.startFrame)))
        tracks[key] = [{ frame: localFrame, value }]
        storeAction('editor', 'toggleParamKeyframe.on', {
          clipId,
          参数: key,
          片段内帧: localFrame,
          起始值: value,
          片段长度帧: clipDurationFrames(found.clip)
        })
      }
      set(applyElementParameterEdit(project, found.timelineId, found.clip, { paramTracks: Object.keys(tracks).length > 0 ? tracks : undefined }))
    },
    clearParamKeyframes: (clipId, key, timelineId) => {
      markHistory('清空关键帧')
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      if (!found?.clip.paramTracks?.[key]) return
      const tracks = { ...found.clip.paramTracks }
      delete tracks[key]
      set(applyElementParameterEdit(project, found.timelineId, found.clip, { paramTracks: Object.keys(tracks).length > 0 ? tracks : undefined }))
    },
    addParamKeyframe: (clipId, key, frame, value, timelineId) => {
      markHistory('添加关键帧', { coalesceKey: `addKf:${clipId}:${key}:${Math.round(frame)}` })
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      if (!found) return
      const at = Math.max(0, Math.round(frame))
      const track = found.clip.paramTracks?.[key] ?? []
      // 同上：覆盖已有关键帧时保留插值类型（曲线面板拖点走的就是这条路）
      const existing = track.find((item) => item.frame === at)
      const next = [
        ...track.filter((item) => item.frame !== at),
        { frame: at, value, ...(existing?.ease ? { ease: existing.ease } : {}) }
      ].sort((a, b) => a.frame - b.frame)
      storeAction('editor', 'addParamKeyframe', {
        clipId,
        参数: key,
        片段内帧: at,
        值: value,
        覆盖已有: Boolean(existing),
        原插值: existing?.ease ?? '(新建)',
        该参数关键帧数: next.length
      })
      set(applyElementParameterEdit(project, found.timelineId, found.clip, { paramTracks: { ...(found.clip.paramTracks ?? {}), [key]: next } }))
    },
    moveParamKeyframe: (clipId, key, fromFrame, toFrame, timelineId) => {
      // 拖关键帧时每移动一像素都会调一次，合并键不含帧号才能整段拖动算一步
      markHistory('移动关键帧', { coalesceKey: `moveKf:${clipId}:${key}` })
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      const track = found?.clip.paramTracks?.[key]
      if (!found || !track) return
      const from = Math.round(fromFrame)
      const to = Math.max(0, Math.round(toFrame))
      if (from === to) return
      const moved = track.find((item) => item.frame === from)
      if (!moved) return
      const next = [...track.filter((item) => item.frame !== from && item.frame !== to), { ...moved, frame: to }].sort(
        (a, b) => a.frame - b.frame
      )
      set(applyElementParameterEdit(project, found.timelineId, found.clip, { paramTracks: { ...(found.clip.paramTracks ?? {}), [key]: next } }))
    },
    removeParamKeyframe: (clipId, key, frame, timelineId) => {
      markHistory('删除关键帧')
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      const track = found?.clip.paramTracks?.[key]
      if (!found || !track) return
      const at = Math.round(frame)
      const next = track.filter((item) => item.frame !== at)
      const tracks = { ...(found.clip.paramTracks ?? {}) }
      if (next.length > 0) tracks[key] = next
      else delete tracks[key]
      set(applyElementParameterEdit(project, found.timelineId, found.clip, { paramTracks: Object.keys(tracks).length > 0 ? tracks : undefined }))
    },
    setParamKeyframeEase: (clipId, key, frame, ease, timelineId) => {
      markHistory('修改关键帧插值')
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      const track = found?.clip.paramTracks?.[key]
      if (!found || !track) return
      const at = Math.round(frame)
      if (!track.some((item) => item.frame === at)) {
        storeNoop('editor', 'setParamKeyframeEase', '这一帧上没有关键帧', {
          clipId,
          参数: key,
          片段内帧: at,
          现有帧: track.map((item) => item.frame).slice(0, 12)
        })
        return
      }
      /**
       * 插值类型要在合法集合内。
       *
       * schema 里 ease 是自由字符串（为了兼容以后新增的类型），所以非法值能存盘，
       * 运行时静默退化成默认平滑 —— 用户看到的是「我选了阶跃但没生效」。
       * 在写入口挡一次，问题就不会留到渲染时才暴露。
       */
      if (ease && !PARAM_EASES.includes(ease)) {
        storeFail('editor', 'setParamKeyframeEase', new Error(`未知插值类型 ${ease}`), {
          clipId,
          参数: key,
          可用: PARAM_EASES
        })
        return
      }
      const next = track.map((item) => {
        if (item.frame !== at) return item
        if (!ease) {
          const { ease: _drop, ...rest } = item
          return rest
        }
        return { ...item, ease }
      })
      storeAction('editor', 'setParamKeyframeEase', {
        clipId,
        参数: key,
        片段内帧: at,
        插值: ease ?? 'ease（默认平滑）',
        说明: '插值类型作用于「这个关键帧到下一个关键帧」之间'
      })
      set(applyElementParameterEdit(project, found.timelineId, found.clip, { paramTracks: { ...(found.clip.paramTracks ?? {}), [key]: next } }))
    },
    setParamKeyframes: (clipId, key, points, timelineId) => {
      markHistory('写入关键帧轨道')
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      if (!found) return
      const tracks = { ...(found.clip.paramTracks ?? {}) }
      const cleaned = points
        .filter((point) => Number.isFinite(point.frame) && Number.isFinite(point.value))
        .map((point) => ({
          frame: Math.max(0, Math.round(point.frame)),
          value: point.value,
          ...(point.ease ? { ease: point.ease } : {})
        }))
        .sort((a, b) => a.frame - b.frame)
        // 同一帧只留最后一个
        .filter((point, index, list) => index === list.length - 1 || list[index + 1]?.frame !== point.frame)
      // AI 写进来的插值类型也要校验：非法值会静默退化成平滑，不如当场报出来
      const badEases = [
        ...new Set(
          cleaned
            .map((point) => point.ease)
            .filter((item): item is string => typeof item === 'string' && !PARAM_EASES.includes(item))
        )
      ]
      if (badEases.length) {
        storeFail('editor', 'setParamKeyframes', new Error(`未知插值类型：${badEases.join('、')}`), {
          clipId,
          参数: key,
          可用: PARAM_EASES
        })
        return
      }
      if (cleaned.length > 0) tracks[key] = cleaned
      else delete tracks[key]
      const dropped = points.length - cleaned.length
      storeAction('editor', 'setParamKeyframes', {
        clipId,
        参数: key,
        传入点数: points.length,
        写入点数: cleaned.length,
        被丢弃: dropped,
        丢弃原因: dropped ? '非有限数值或同帧重复' : undefined,
        帧范围: cleaned.length ? `${cleaned[0].frame}-${cleaned[cleaned.length - 1].frame}` : '(清空)',
        片段长度帧: clipDurationFrames(found.clip),
        // 关键帧写到片段外面是「AI 打了关键帧但没效果」的常见原因
        超出片段的点: cleaned.filter((point) => point.frame > clipDurationFrames(found.clip)).length
      })
      set(applyElementParameterEdit(project, found.timelineId, found.clip, { paramTracks: Object.keys(tracks).length > 0 ? tracks : undefined }))
    },
    // 值没变不 set：zustand 的 set 不管新旧值都会通知全部订阅者，每个组件的选择器都要重跑一遍
    setTimelineScrollX: (value) => {
      const next = Math.max(0, value)
      if (get().timelineScrollX !== next) set({ timelineScrollX: next })
    },
    setKeyframePreviewAll: (value) => set({ keyframePreviewAll: value }),
    setKeyframeEditAll: (value) => set({ keyframeEditAll: value }),
    setFocusedParamTrack: (value) => set({ focusedParamTrack: value }),
    resetEffectParams: (clipId, timelineId) => {
      markHistory('重置效果参数')
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      if (!found) return
      if (found.clip.transitionStrip && found.clip.effect) {
        set(applyElementParameterEdit(project, found.timelineId, found.clip, {effect:{...found.clip.effect,params:{}}}))
        return
      }
      const asset = project.assets.find((item) => item.id === found.clip.assetId)
      const effectId = found.clip.effect?.id ?? (asset ? effectIdFromPath(asset.path) : null)
      const def = effectId ? effectAssetById(effectId) : undefined
      if (!effectId || !def) return
      set(applyElementParameterEdit(project, found.timelineId, found.clip, {
        effect: {
          id: effectId,
          durationFrames: found.clip.effect?.durationFrames ?? def.durationFrames,
          params: found.clip.element ? Object.fromEntries(Object.entries(found.clip.effect?.params ?? {}).filter(([k]) =>
            k===found.clip.element?.field || k.startsWith('__') || /^(beats|track|shots|plan|storyMode|storyScript|lectureMode|lectureScript|posterMode|posterScript|img\d*)$/.test(k))) : {}
        }
      }))
    },
    setStickerParam: (clipId, key, value, timelineId) => {
      markHistory('调整贴纸参数', { coalesceKey: `stickerParam:${clipId}:${key}` })
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      if (!found) return
      const asset = project.assets.find((item) => item.id === found.clip.assetId)
      const stickerId = found.clip.sticker?.id ?? (asset ? stickerIdFromPath(asset.path) : null)
      const def = stickerId ? stickerAssetById(stickerId) : undefined
      if (!stickerId || !def) return
      const paramTracks = animatedParamEdit(found.clip, key, value, playheadOf(get(), found.timelineId))
      if (paramTracks) {
        set(applyElementParameterEdit(project, found.timelineId, found.clip, { paramTracks }))
        return
      }
      const params = compactStickerParams(def, { ...(found.clip.sticker?.params ?? {}), [key]: value })
      set(applyElementParameterEdit(project, found.timelineId, found.clip, {
        sticker: {
          id: stickerId,
          durationFrames: found.clip.sticker?.durationFrames ?? def.durationFrames,
          params
        }
      }))
    },
    resetStickerParams: (clipId, timelineId) => {
      markHistory('重置贴纸参数')
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (found && getTimeline(project, found.timelineId).tracks.find(track => track.id === found.clip.trackId)?.locked) return set({ status: '轨道已锁定' })
      if (!found) return
      const asset = project.assets.find((item) => item.id === found.clip.assetId)
      const stickerId = found.clip.sticker?.id ?? (asset ? stickerIdFromPath(asset.path) : null)
      const def = stickerId ? stickerAssetById(stickerId) : undefined
      if (!stickerId || !def) return
      set(applyElementParameterEdit(project, found.timelineId, found.clip, {
        sticker: {
          id: stickerId,
          durationFrames: found.clip.sticker?.durationFrames ?? def.durationFrames,
          params: {}
        }
      }))
    },
    setSubtitleParam: (clipId, key, value, timelineId) => {
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (!found) return
      if (isTrackLocked(project, found.clip.trackId, found.timelineId)) return set({ status: '字幕轨已锁定' })
      markHistory('调整字幕样式', { coalesceKey: `subtitleParam:${clipId}:${key}` })
      const paramTracks = animatedParamEdit(found.clip, key, value, playheadOf(get(), found.timelineId))
      if (paramTracks) {
        set({ project: updateClip(project, clipId, { paramTracks }, found.timelineId) })
        return
      }
      set({
        project: updateClip(
          project,
          clipId,
          {
            subtitle: {
              id: found.clip.subtitle?.id ?? 'caption',
              params: { ...(found.clip.subtitle?.params ?? {}), [key]: value }
            }
          },
          found.timelineId
        )
      })
    },
    resetSubtitleParams: (clipId, timelineId) => {
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (!found) return
      if (isTrackLocked(project, found.clip.trackId, found.timelineId)) return set({ status: '字幕轨已锁定' })
      markHistory('重置字幕样式')
      set({
        project: updateClip(
          project,
          clipId,
          { subtitle: { id: found.clip.subtitle?.id ?? 'caption', params: {} } },
          found.timelineId
        )
      })
    },
    setSubtitleText: (clipId, text) => {
      const next = text.trim()
      if (!next) return set({ status: '字幕文案不能为空' })
      const { project } = get()
      const found = locateClip(project, clipId)
      if (!found) return
      if (isTrackLocked(project, found.clip.trackId, found.timelineId)) return set({ status: '字幕轨已锁定' })
      const old = project.assets.find(a => a.id === found.clip.assetId)
      if (!old || old.kind !== 'subtitle' || old.name === next) return
      markHistory('修改字幕文字', { coalesceKey: `subtitleText:${clipId}`, coalesceMs: 1500 })
      // Split, pasted and nested captions may still share a backing asset.
      // Fork it on first write, including an untouched copy on the clipboard.
      const shared = project.timelines.some(t => t.clips.some(c => c.id !== clipId && c.assetId === old.id)) ||
        get().clipboard?.clips.some(c => c.assetId === old.id)
      if (shared) {
        const asset:Asset = { ...old, name: next, id:createId('asset'), path:`kb-caption:${createId('cap')}` }
        const changed = mapTimeline({ ...project, assets:[...project.assets,asset] },found.timelineId,t => ({
          ...t, clips:t.clips.map(c => c.id === clipId ? {...c,assetId:asset.id} : c),
          filmEdits:t.filmEdits?.map(edit => edit.items.some(item => item.id === clipId) ? {
            ...edit, assets:[...new Set([...edit.assets,asset.id])],
            items:edit.items.map(item => item.id === clipId ? {...item,assetId:asset.id} : item)
          } : edit)
        }))
        set({project:changed,status:'已单独修改这条字幕'})
      } else {
        set({
          project: { ...project, assets:project.assets.map(a => a.id === old.id ? {...a,name:next} : a) },
          status: '已更新字幕文字'
        })
      }
    },
    clearSubtitleTrack: (trackId, mode) => {
      markHistory(mode === 'style' ? '清理整轨字幕样式' : mode === 'anim' ? '清理整轨字幕动画' : '清理整轨字幕样式与动画')
      const { project } = get()
      const timeline = getTimeline(project)
      const isTarget = (clip: Clip): boolean => {
        const asset = project.assets.find((item) => item.id === clip.assetId)
        if (!asset || asset.kind !== 'subtitle') return false
        if (trackId) return clip.trackId === trackId
        return timeline.tracks.some((track) => track.id === clip.trackId && track.kind === 'subtitle')
      }
      const touched = timeline.clips.filter(isTarget)
      if (!touched.length) {
        set({ status: '这条字幕轨上没有字幕' })
        return
      }
      const clips = timeline.clips.map((clip) => {
        if (!isTarget(clip)) return clip
        const params = { ...(clip.subtitle?.params ?? {}) } as Record<string, MotionParamValue>
        if (mode !== 'anim') {
          for (const key of SUBTITLE_STYLE_KEYS) delete params[key]
        }
        if (mode !== 'style') {
          for (const key of SUBTITLE_ANIM_KEYS) delete params[key]
        }
        return {
          ...clip,
          subtitle: { id: clip.subtitle?.id ?? 'caption', params }
        }
      })
      set({
        project: mapTimeline(project, timeline.id, (item) => ({ ...item, clips })),
        status:
          mode === 'all'
            ? `已清理 ${touched.length} 条字幕的样式与动画`
            : mode === 'style'
              ? `已清理 ${touched.length} 条字幕的样式`
              : `已清理 ${touched.length} 条字幕的动画`
      })
    },
    applySubtitleParamToTrack: (trackId, key, value) => {
      markHistory('整轨应用字幕设置', { coalesceKey: `subtitleTrackParam:${trackId ?? 'all'}:${key}` })
      const { project } = get()
      const timeline = getTimeline(project)
      const isTarget = (clip: Clip): boolean => {
        const asset = project.assets.find((item) => item.id === clip.assetId)
        if (!asset || asset.kind !== 'subtitle') return false
        if (trackId) return clip.trackId === trackId
        return timeline.tracks.some((track) => track.id === clip.trackId && track.kind === 'subtitle')
      }
      const touched = timeline.clips.filter(isTarget)
      if (!touched.length) {
        set({ status: '这条字幕轨上没有字幕' })
        return
      }
      const clips = timeline.clips.map((clip) => {
        if (!isTarget(clip)) return clip
        return {
          ...clip,
          subtitle: {
            id: clip.subtitle?.id ?? 'caption',
            params: { ...(clip.subtitle?.params ?? {}), [key]: value }
          }
        }
      })
      set({
        project: mapTimeline(project, timeline.id, (item) => ({ ...item, clips })),
        status: `已把该设置应用到 ${touched.length} 条字幕`
      })
    },
    /** 批量：只作用于指定的一组字幕片段（字幕文本页的批量标记用）。 */
    applySubtitleParamsToClips: (clipIds, patch, timelineId) => {
      const { project } = get()
      const timeline = project.timelines.find(t => t.id === (timelineId ?? project.activeTimelineId))
      if (!timeline) return
      const locked = new Set(timeline.tracks.filter(t => t.locked).map(t => t.id))
      const ids = new Set(clipIds)
      if (timeline.clips.some(c => ids.has(c.id) && locked.has(c.trackId))) {
        set({ status: '字幕轨已锁定，未修改样式' })
        return
      }
      markHistory(`批量更新 ${clipIds.length} 条字幕`)
      const touched = timeline.clips.filter((clip) => ids.has(clip.id))
      if (!touched.length) {
        set({ status: '没有选中字幕' })
        return
      }
      const clips = timeline.clips.map((clip) =>
        ids.has(clip.id)
          ? {
            ...clip,
            subtitle: {
              id: clip.subtitle?.id ?? 'caption',
              params: { ...(clip.subtitle?.params ?? {}), ...patch }
            }
          }
          : clip
      )
      set({
        project: mapTimeline(project, timeline.id, (item) => ({ ...item, clips })),
        status: `已更新 ${touched.length} 条字幕`
      })
    },
    applySubtitleParamPatches: (patches) => {
      if (!patches.length) return
      markHistory(`批量更新 ${patches.length} 条字幕`)
      const { project } = get()
      const timeline = getTimeline(project)
      const byId = new Map<string, Record<string, MotionParamValue>>()
      for (const item of patches) byId.set(item.clipId, { ...(byId.get(item.clipId) ?? {}), ...item.patch })
      let touched = 0
      const clips = timeline.clips.map((clip) => {
        const patch = byId.get(clip.id)
        if (!patch) return clip
        touched += 1
        return {
          ...clip,
          subtitle: {
            id: clip.subtitle?.id ?? 'caption',
            params: { ...(clip.subtitle?.params ?? {}), ...patch }
          }
        }
      })
      if (!touched) return
      set({
        project: mapTimeline(project, timeline.id, (item) => ({ ...item, clips })),
        status: `已更新 ${touched} 条字幕`
      })
    },
    clearSubtitleParamsOnClips: (clipIds, mode) => {
      markHistory(`批量清理 ${clipIds.length} 条字幕`)
      const { project } = get()
      const timeline = getTimeline(project)
      const ids = new Set(clipIds)
      const touched = timeline.clips.filter((clip) => ids.has(clip.id))
      if (!touched.length) {
        set({ status: '没有选中字幕' })
        return
      }
      const clips = timeline.clips.map((clip) => {
        if (!ids.has(clip.id)) return clip
        const params = { ...(clip.subtitle?.params ?? {}) } as Record<string, MotionParamValue>
        if (mode !== 'anim') {
          for (const key of SUBTITLE_STYLE_KEYS) delete params[key]
        }
        if (mode !== 'style') {
          for (const key of SUBTITLE_ANIM_KEYS) delete params[key]
        }
        return { ...clip, subtitle: { id: clip.subtitle?.id ?? 'caption', params } }
      })
      set({
        project: mapTimeline(project, timeline.id, (item) => ({ ...item, clips })),
        status: `已清理 ${touched.length} 条字幕`
      })
    },
    setTransitionParam: (slot, key, value, timelineId) => {
      markHistory('调整转场参数', {
        coalesceKey: `transitionParam:${slot.clipId}:${slot.edge}:${key}`
      })
      const { project } = get()
      const edit = locateTransition(project, slot, timelineId)
      if (!edit) return
      const def = transitionAssetById(edit.transition.id)
      if (!def) {
        storeNoop('editor', 'setTransitionParam', '转场预设不存在', { id: edit.transition.id })
        return
      }
      const params = compactTransitionParams(def, { ...(edit.transition.params ?? {}), [key]: value })
      set({
        project: writeTransition(project, slot, { ...edit.transition, params }, edit.timelineId)
      })
    },
    resetTransitionParams: (slot, timelineId) => {
      markHistory('重置转场参数')
      const { project } = get()
      const edit = locateTransition(project, slot, timelineId)
      if (!edit) return
      set({
        project: writeTransition(project, slot, { ...edit.transition, params: {} }, edit.timelineId)
      })
    },
    moveClip: (clipId, startFrame, timelineId, trackId) => {
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (!found) return
      const timeline = getTimeline(project, found.timelineId)
      const fromIndex = timeline.tracks.findIndex((item) => item.id === found.clip.trackId)
      const toIndex = trackId ? timeline.tracks.findIndex((item) => item.id === trackId) : fromIndex
      const trackDelta = fromIndex >= 0 && toIndex >= 0 ? toIndex - fromIndex : 0
      const result = get().moveClips(
        [clipId],
        Math.round(startFrame) - found.clip.startFrame,
        trackDelta,
        found.timelineId
      )
      if (!result.ok) set({ status: result.message })
    },
    moveClips: (clipIds, deltaFrames, trackDelta, timelineId, label) => {
      // 拖动时每帧都在调，合并键只含片段集合 —— 整段拖动算一步撤销
      markHistory(label ?? (clipIds.length > 1 ? `移动 ${clipIds.length} 个片段` : '移动片段'), {
        coalesceKey: `moveClips:${[...clipIds].sort().join(',')}`
      })
      const { project } = get()
      const targetId = timelineId ?? project.activeTimelineId
      const timeline = getTimeline(project, targetId)
      const byId = new Map(timeline.clips.map((clip) => [clip.id, clip]))
      // 联动：视频带上它分离出去的音频，音频带上它的源视频，否则一移动音画就错位
      // 音画联动保持时间同步。只让用户实际选中的片段移动轨道。
      const picked = new Set(clipIds)
      const moving = new Map<string, Clip>()
      for (const id of picked) {
        const clip = byId.get(id)
        if (!clip) continue
        moving.set(clip.id, clip)
        if (Math.round(deltaFrames) === 0) continue
        for (const partner of findDetachedAudioClips(clip, timeline.clips)) moving.set(partner.id, partner)
        const source = findSourceVideoClip(clip, timeline.clips)
        if (source) moving.set(source.id, source)
      }
      if (!moving.size) return { ok: false, message: '没有可移动的片段' }
      for (const clip of moving.values()) {
        if (isTrackLocked(project, clip.trackId, targetId)) return { ok: false, message: '轨道已锁定' }
      }
      // 整组一起动：起点不能被压到 0 之前，所以按组内最左边那条限幅
      const minStart = Math.min(...[...moving.values()].map((clip) => clip.startFrame))
      const delta = Math.max(Math.round(deltaFrames), -minStart)
      const trackIndex = new Map(timeline.tracks.map((track, index) => [track.id, index]))
      const assetOf = assetLookup(project)

      /** 按轨道位移解析目标轨；任一片段放不下就整组不换轨。 */
      const resolveTracks = (shift: number): Map<string, string> | null => {
        const out = new Map<string, string>()
        for (const clip of moving.values()) {
          if (!picked.has(clip.id)) continue
          const from = trackIndex.get(clip.trackId)
          if (from === undefined) return null
          const dest = timeline.tracks[from + shift]
          if (!dest || dest.locked) return null
          if (!clipFitsTrack(dest, clip, assetOf(clip))) return null
          out.set(clip.id, dest.id)
        }
        return out
      }

      /**
       * 和组外的片段撞不撞。撞了就整组不动，而不是被悄悄挪到别处去。
       *
       * 按「同一行」判（见 clipsShareRow）：效果 / 贴纸 / 动效以前在这里一律跳过，
       * 拖到另一条效果上、拖进一段画面里都放得下，时间线上就叠成一团。
       * 移动前就已经叠着的那一对不算（旧工程里可能本来就叠着），否则它会被卡死在原地拖不走 ——
       * 规则是「不许叠得更多」，不是「叠着的都不许动」。
       */
      const collides = (tracksOut: Map<string, string>): boolean => {
        const others = timeline.clips.filter((clip) => !moving.has(clip.id))
        for (const clip of moving.values()) {
          const destTrackId = tracksOut.get(clip.id) ?? clip.trackId
          const start = clip.startFrame + delta
          const end = start + clipDurationFrames(clip)
          const own = assetOf(clip)
          const hit = others.some((other) => {
            if (other.trackId !== destTrackId) return false
            const otherAsset = assetOf(other)
            if (!clipsShareRow(clip, own, other, otherAsset)) return false
            const otherEnd = clipEndFrame(other)
            if (!spansOverlap(start, end, other.startFrame, otherEnd)) return false
            // 原来就叠着的一对：只许越拖越开（相交的长度不增加），不许叠得更深
            if (other.trackId !== clip.trackId) return true
            const before = Math.min(clipEndFrame(clip), otherEnd) - Math.max(clip.startFrame, other.startFrame)
            const after = Math.min(end, otherEnd) - Math.max(start, other.startFrame)
            return before <= 0 || after > before
          })
          if (hit) return true
        }
        return false
      }

      let tracksOut = trackDelta === 0 ? new Map<string, string>() : resolveTracks(trackDelta)
      if (!tracksOut) tracksOut = new Map<string, string>()
      if (collides(tracksOut)) {
        // 换轨撞了就先退回原轨再试一次，横向也撞就真的挪不动
        if (tracksOut.size) {
          tracksOut = new Map<string, string>()
          if (collides(tracksOut)) return { ok: false, message: '这里放不下，被其它片段占住了' }
        } else {
          return { ok: false, message: '这里放不下，被其它片段占住了' }
        }
      }
      if (delta === 0 && tracksOut.size === 0) return { ok: true, message: '' }
      const destTracks = tracksOut
      const moved = mapTimeline(project, targetId, (item) => {
        let next = syncTimelineTracks({
          ...item,
          clips: item.clips.map((clip) =>
            moving.has(clip.id)
              ? { ...clip, startFrame: clip.startFrame + delta, trackId: destTracks.get(clip.id) ?? clip.trackId }
              : clip
          )
        })
        /**
         * 纯音频换轨到视频轨/混合轨上时要展开音频层，理由同 addAssetToTrack：
         * 折叠状态下时间线不渲染纯音频片段，不展开的话片段会当场「消失」。
         * 只处理真的换了轨的（没换轨说明它本来就看得见，否则也拖不动它）。
         */
        for (const clip of moving.values()) {
          if (clip.hasVideo || !clip.hasAudio) continue
          const dest = destTracks.get(clip.id)
          if (dest) next = unfoldMixedTrack(next, dest)
        }
        return next
      })
      // 移动会改变邻接关系：把一段从另一段旁边挪开，两段之间的转场就失去了另一半
      const pruned = pruneOrphanTransitions(moved, targetId)
      const note = prunedTransitionNote(pruned)
      set({
        project: pruned.project,
        ...(note ? { status: `${moving.size > 1 ? `已移动 ${moving.size} 个片段` : '已移动片段'}${note}` } : {})
      })
      return {
        ok: true,
        message: moving.size > 1 ? `已移动 ${moving.size} 个片段${note}` : note ? `已移动片段${note}` : ''
      }
    },
    trimClip: (clipId, edge, nextFrame, timelineId) => {
      markHistory(edge === 'in' ? '裁剪入点' : '裁剪出点', { coalesceKey: `trim:${clipId}:${edge}` })
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      const asset = found ? project.assets.find((item) => item.id === found.clip.assetId) : null
      if (!found || !asset) return
      if (isTrackLocked(project, found.clip.trackId, found.timelineId)) {
        set({ status: '轨道已锁定' })
        return
      }
      const timeline = getTimeline(project, found.timelineId)
      const { clip } = found
      // 挂载型（效果 / 贴纸 / 动效）也算邻居：以前裁剪时它们互相看不见，一拉边缘就叠进另一条里
      const { prevEnd, nextStart } = rowNeighborBounds(clip, timeline.clips, assetLookup(project))
      if (edge === 'in') {
        /**
         * 往前拉入点（加长片头）的上限。
         *
         * 以前只限了「不压前一段」，没限素材余量：入点钳到 0 了，起点却照样往前挪 ——
         * 一段从素材第 0 帧用起的视频往前拉 2 秒，结果是**整段往前错位 2 秒、尾巴也跟着缩回 2 秒**，
         * 图片更是一拉就整张往前跑（它的入点永远是 0）。
         * 现在：普通媒体最多拉到素材开头；图片 / 动效 / 字幕这类现算画面的往前拉就是加长，尾巴不动。
         */
        const generatedHead =
          asset.kind === 'image' ||
          asset.kind === 'motion' ||
          asset.kind === 'effect' ||
          asset.kind === 'sticker' ||
          asset.kind === 'subtitle'
        let nextStartFrame = Math.max(prevEnd, Math.min(nextFrame, clipEndFrame(clip) - 1))
        if (!generatedHead) nextStartFrame = Math.max(nextStartFrame, clip.startFrame - clip.inFrame)
        const delta = nextStartFrame - clip.startFrame
        let nextIn = clip.inFrame + delta
        let nextOutForHead = clip.outFrame
        if (nextIn < 0) {
          // 只有现算画面会走到这里：起点往前多出来的那截补在出点上，尾巴留在原处
          nextOutForHead = clip.outFrame - nextIn
          nextIn = 0
        }
        nextIn = Math.min(nextOutForHead - 1, nextIn)
        // 标记跟随内容：左裁 N 帧，标记整体左移 N 帧，超出片段范围的丢弃
        const nextDuration = Math.max(1, nextOutForHead - nextIn)
        const markers = (clip.markers ?? [])
          .map((marker) => ({ ...marker, frame: marker.frame - delta }))
          .filter((marker) => marker.frame >= 0 && marker.frame < nextDuration)
        // 音量关键帧和标记一样是相对片段起点的，左裁之后必须同样平移，
        // 否则整条音量曲线会相对内容漂移
        const keyframes = sliceVolumeKeyframes(clip,delta,nextDuration)
        /**
         * 参数关键帧同样是相对片段起点的，左裁之后必须一起平移。
         *
         * 漏了这一步的症状很具体：一个本来在第 10 帧开始缩放的动画，左裁 10 帧之后
         * 变成「一进片段就已经在缩放中途」—— 参数曲线相对画面内容整体漂移了。
         */
        const paramTracks = shiftParamTracks(clip.paramTracks, delta, nextDuration)
        storeAction('editor', 'trimClip.in', {
          clipId,
          左裁帧: delta,
          新起点: nextStartFrame,
          新长度帧: nextDuration,
          卡点: markers.length,
          音量关键帧: keyframes.length,
          参数关键帧: describeParamTracks(paramTracks)
        })
        // 左裁会改变邻接：头贴上前一段时入点交接消失，裁开前一段时那条交叉过渡失去另一半
        const trimmedIn = pruneOrphanTransitions(
          updateClip(
            project,
            clipId,
            {
              ...retainElementRange(clip, asset),
              ...sliceRetimeSource(clip, delta, nextDuration),
              startFrame: nextStartFrame,
              inFrame: nextIn,
              ...(nextOutForHead !== clip.outFrame ? { outFrame: nextOutForHead } : {}),
              markers: markers.length ? markers : undefined,
              volumeKeyframes: keyframes.length ? keyframes : undefined,
              paramTracks
            },
            found.timelineId
          ),
          found.timelineId
        )
        const noteIn = prunedTransitionNote(trimmedIn)
        set({
          project: trimmedIn.project,
          ...(noteIn ? { status: `已裁剪入点${noteIn}` } : {})
        })
        return
      }
      // 上限口径收在 maxOutFrameOf 一处：图片/动效/效果/贴纸/字幕的画面是按片段长度现算的，
      // 可以随意拉长；普通媒体仍以素材时长封顶。涟漪/滚动/滑动用的也是同一个函数。
      const maxOut = maxOutFrameOf(clip, asset, project.fps)
      const wantedOut = Math.max(clip.inFrame + 1, Math.min(maxOut, clip.inFrame + (nextFrame - clip.startFrame)))
      const wantedEnd = clip.startFrame + (wantedOut - clip.inFrame)
      const end = Number.isFinite(nextStart) ? Math.min(wantedEnd, nextStart) : wantedEnd
      const nextOut = Math.max(clip.inFrame + 1, Math.min(maxOut, clip.inFrame + (end - clip.startFrame)))
      const nextDuration = Math.max(1, nextOut - clip.inFrame)
      const markers = (clip.markers ?? []).filter((marker) => marker.frame < nextDuration)
      const keyframes = sliceVolumeKeyframes(clip,0,nextDuration)
      // 右裁只需裁掉片段外的关键帧（起点没动，不用平移）
      const paramTracks = shiftParamTracks(clip.paramTracks, 0, nextDuration)
      storeAction('editor', 'trimClip.out', {
        clipId,
        新出点: nextOut,
        新长度帧: nextDuration,
        卡点: markers.length,
        音量关键帧: keyframes.length,
        参数关键帧: describeParamTracks(paramTracks)
      })
      // 右裁把后一段裁开时，两段之间的转场就失去了另一半，跟着删掉
      const trimmedOut = pruneOrphanTransitions(
        updateClip(
          project,
          clipId,
          {
            ...keepExtendedOut(clip, asset),
            ...retainElementRange(clip, asset),
            ...sliceRetimeSource(clip, 0, nextDuration),
            outFrame: nextOut,
            markers: markers.length ? markers : undefined,
            volumeKeyframes: keyframes.length ? keyframes : undefined,
            paramTracks
          },
          found.timelineId
        ),
        found.timelineId
      )
      const noteOut = prunedTransitionNote(trimmedOut)
      set({
        project: trimmedOut.project,
        ...(noteOut ? { status: `已裁剪出点${noteOut}` } : {})
      })
    },
    /**
     * 涟漪裁剪。
     *
     * 和 `trimClip` 的唯一区别：同轨**后面**的片段整体跟着长度变化前后移动，
     * 所以不会留下空隙、也不会把后面的片段挤掉，代价是时间线总长跟着变。
     *
     * 两端的语义值得写清楚（和 Premiere / Resolve 一致）：
     * - 拖**出点**：片段起点不动，长度变 Δ，后面的片段整体移 Δ。
     * - 拖**入点**：片段起点**也不动**（这是涟漪的定义 —— 不能在头上留出空隙），
     *   改的是「从素材的哪一帧开始」，长度反向变 Δ，后面的片段整体移 Δ。
     *   界面上看就是左边缘钉住不动、右边缘和后面的片段一起走。
     *
     * 涟漪只作用在**这条片段所在的轨道**上（联动组里的分离音频轨一起），
     * 不去动其它轨道 —— 全轨涟漪会把没参与剪辑的画面/音乐一起推走，那属于「整体推动」工具。
     */
    rippleTrimClip: (clipId, edge, nextFrame, timelineId) => {
      markHistory(edge === 'in' ? '涟漪裁剪入点' : '涟漪裁剪出点', {
        coalesceKey: `ripple:${clipId}:${edge}`
      })
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (!found) return { ok: false, message: '找不到该片段' }
      const targetId = found.timelineId
      const timeline = getTimeline(project, targetId)
      const clip = found.clip
      const assetOf = assetLookup(project)
      const group = linkedClipGroup(clip, timeline.clips)
      for (const item of group) {
        if (isTrackLocked(project, item.trackId, targetId)) return { ok: false, message: '轨道已锁定' }
      }
      /**
       * 整组共用**同一个**边缘位移，并按组内最严的约束夹一次。
       * 各自夹的话，素材余量少的那一半会先到底，之后两半的长度就分叉了 —— 音画错位。
       */
      const wanted =
        edge === 'out'
          ? Math.round(nextFrame) - clipEndFrame(clip)
          : Math.round(nextFrame) - clip.startFrame
      let low = Number.NEGATIVE_INFINITY
      let high = Number.POSITIVE_INFINITY
      for (const item of group) {
        const asset = assetOf(item)
        if (!asset) return { ok: false, message: '找不到这段的素材' }
        const duration = clipDurationFrames(item)
        if (edge === 'out') {
          // 往右拉：受素材余量限制；往左收：至少留 1 帧
          high = Math.min(high, maxOutFrameOf(item, asset, project.fps) - item.outFrame)
          low = Math.max(low, -(duration - 1))
        } else {
          // 往右推入点：至少留 1 帧；往左放入点：受 inFrame 能退到 0 的限制
          high = Math.min(high, duration - 1)
          low = Math.max(low, -item.inFrame)
        }
      }
      const shift = Math.max(low, Math.min(high, wanted))
      // 长度变化：拖出点时同向，拖入点时反向（入点往后 = 片段变短）
      const delta = edge === 'out' ? shift : -shift
      if (delta === 0) {
        storeNoop('editor', 'rippleTrimClip', '已经到素材边界或长度没变', {
          clipId,
          edge,
          想移动: wanted,
          可移动区间: `${low}~${high}`
        })
        return { ok: true, message: '' }
      }
      /**
       * 后面的片段：按**原来**的结束位置判断，组内成员自己排除掉。
       *
       * 同一条轨上万一有两个组内成员（分离音频偶尔会落回同一条混合轨），取**较早**的那个结束点：
       * 取较晚的会漏掉夹在两者之间的片段，那条片段不动就会和涟漪过来的内容叠在一起。
       *
       * 不占轨道空间的片段（效果/贴纸/动效）**不登记边界**：它们本来就能和画面叠着，
       * 把一条贴纸拉长 10 帧却把后面的画面全推走 10 帧是完全没有道理的。
       * 这种情况下涟漪自动退化成普通裁剪 —— 用户拖的是贴纸的边，他要的就是贴纸变长。
       */
      const groupIds = new Set(group.map((item) => item.id))
      const trailing = new Map<string, number>()
      for (const item of group) {
        if (!clipOccupiesTrack(item, assetOf(item))) continue
        const end = clipEndFrame(item)
        const current = trailing.get(item.trackId)
        trailing.set(item.trackId, current === undefined ? end : Math.min(current, end))
      }
      const retimed = new Map<string, Clip>()
      for (const item of group) {
        const nextIn = edge === 'in' ? item.inFrame + shift : item.inFrame
        const nextOut = edge === 'out' ? item.outFrame + shift : item.outFrame
        retimed.set(item.id, retimeClipEdges(item, nextIn, nextOut, assetOf(item)))
      }
      storeAction('editor', 'rippleTrimClip', {
        clipId,
        edge,
        边缘位移: shift,
        长度变化: delta,
        联动片段: group.length,
        涉及轨道: [...trailing.keys()].length
      })
      const rippled = mapTimeline(project, targetId, (item) => ({
        ...item,
        clips: item.clips.map((entry) => {
          const next = retimed.get(entry.id)
          if (next) return next
          const boundary = trailing.get(entry.trackId)
          if (boundary === undefined) return entry
          if (groupIds.has(entry.id) || entry.startFrame < boundary) return entry
          return { ...entry, startFrame: Math.max(0, entry.startFrame + delta) }
        })
      }))
      // 裁剪 + 位移都会改变邻接关系，转场可能失去另一半
      const pruned = pruneOrphanTransitions(rippled, targetId)
      const note = prunedTransitionNote(pruned)
      const message = `涟漪${edge === 'in' ? '入点' : '出点'}${delta > 0 ? '加长' : '缩短'} ${Math.abs(delta)} 帧${note}`
      set({ project: pruned.project, status: message })
      return { ok: true, message }
    },
    /**
     * 滚动剪辑：拖两段之间的剪切点。
     *
     * 前一段的出点和后一段的入点同时往同一个方向走，两段的位置总和不变 ——
     * 时间线总长、后面所有片段的位置都不动，改的只是「这一刀切在哪」。
     * 前提是两段**紧贴**（中间没有空隙），否则就不存在一个共同的剪切点。
     */
    rollEditAt: (clipId, edge, nextCutFrame, timelineId) => {
      markHistory('滚动剪辑', { coalesceKey: `roll:${clipId}:${edge}` })
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (!found) return { ok: false, message: '找不到该片段' }
      const targetId = found.timelineId
      const timeline = getTimeline(project, targetId)
      const assetOf = assetLookup(project)
      const anchor = found.clip
      /**
       * 联动组要一起滚。只滚画面那一半的话，左段画面变长了而左段声音没变 ——
       * 从这一刀往后整段声音都错位，而且错位量正好是滚动量，排查起来很费劲。
       */
      if (!clipOccupiesTrack(anchor, assetOf(anchor))) {
        storeNoop('editor', 'rollEditAt', '这种片段不占轨道空间，没有剪切点', { clipId })
        return { ok: false, message: '效果/贴纸/动效不占轨道空间，没有可滚动的剪切点' }
      }
      const group = linkedClipGroup(anchor, timeline.clips)
      for (const item of group) {
        if (isTrackLocked(project, item.trackId, targetId)) return { ok: false, message: '轨道已锁定' }
      }
      const junctions = new Map<string, NonNullable<ReturnType<typeof rollBounds>>>()
      let low = Number.NEGATIVE_INFINITY
      let high = Number.POSITIVE_INFINITY
      for (const item of group) {
        const junction = rollBounds(item, timeline.clips, assetOf, project.fps, edge)
        if (!junction) {
          storeNoop('editor', 'rollEditAt', '这一端没有紧贴的另一段，构不成剪切点', {
            clipId: item.id,
            edge,
            联动组: group.length
          })
          // 组里任何一条没有对应的剪切点就整件事不做：只滚一半必然音画错位
          return {
            ok: false,
            message:
              group.length > 1
                ? '这一刀在音频那一侧不成立（两边的剪切点对不上），滚不了'
                : '滚动剪辑要拖两段紧贴的剪切点'
          }
        }
        junctions.set(item.id, junction)
        low = Math.max(low, junction.low)
        high = Math.min(high, junction.high)
      }
      const anchorJunction = junctions.get(anchor.id)
      if (!anchorJunction) return { ok: false, message: '滚动剪辑要拖两段紧贴的剪切点' }
      const delta = Math.max(low, Math.min(high, Math.round(nextCutFrame) - anchorJunction.cut))
      if (delta === 0) {
        storeNoop('editor', 'rollEditAt', '剪切点没动，或者两侧都没有余量了', {
          切点: anchorJunction.cut,
          可移动区间: `${low}~${high}`
        })
        return { ok: true, message: '' }
      }
      const patches = new Map<string, Clip>()
      for (const junction of junctions.values()) {
        patches.set(
          junction.left.id,
          retimeClipEdges(junction.left, junction.left.inFrame, junction.left.outFrame + delta, assetOf(junction.left))
        )
        patches.set(junction.right.id, {
          ...retimeClipEdges(junction.right, junction.right.inFrame + delta, junction.right.outFrame),
          startFrame: junction.cut + delta
        })
      }
      storeAction('editor', 'rollEditAt', {
        切点: anchorJunction.cut,
        位移: delta,
        联动组: group.length,
        受影响片段: patches.size,
        可移动区间: `${low}~${high}`
      })
      set({
        project: mapTimeline(project, targetId, (item) => ({
          ...item,
          clips: item.clips.map((entry) => patches.get(entry.id) ?? entry)
        })),
        status: `剪切点${delta > 0 ? '右移' : '左移'} ${Math.abs(delta)} 帧（两段总长不变）`
      })
      return { ok: true, message: `剪切点移动 ${delta} 帧` }
    },
    /**
     * 滑移：片段在时间线上的位置和长度都不动，换的是「露出素材的哪一段」。
     *
     * 只对有真实源帧的素材有意义。图片 / 动效 / 效果 / 贴纸是按片段进度程序化生成的，
     * 没有可滑移的内容，直接说明而不是假装滑了一下。
     */
    slipClip: (clipId, deltaFrames, timelineId) => {
      markHistory('滑移片段内容', { coalesceKey: `slip:${clipId}` })
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (!found) return { ok: false, message: '找不到该片段' }
      const targetId = found.timelineId
      const timeline = getTimeline(project, targetId)
      const assetOf = assetLookup(project)
      const group = linkedClipGroup(found.clip, timeline.clips)
      for (const item of group) {
        if (isTrackLocked(project, item.trackId, targetId)) return { ok: false, message: '轨道已锁定' }
      }
      let low = Number.NEGATIVE_INFINITY
      let high = Number.POSITIVE_INFINITY
      for (const item of group) {
        const asset = assetOf(item)
        if (!asset) return { ok: false, message: '找不到这段的素材' }
        if (
          asset.kind === 'image' ||
          asset.kind === 'motion' ||
          asset.kind === 'effect' ||
          asset.kind === 'sticker' ||
          asset.kind === 'subtitle'
        ) {
          storeNoop('editor', 'slipClip', '这种素材没有可滑移的内容', { clipId, 素材类型: asset.kind })
          return { ok: false, message: '这种素材是按片段长度生成的，没有可滑移的内容' }
        }
        // 入点不能退到 0 之前，出点不能越过素材末尾
        low = Math.max(low, -item.inFrame)
        high = Math.min(high, clipMediaLimit(item, asset) - item.outFrame)
      }
      const delta = Math.max(low, Math.min(high, Math.round(deltaFrames)))
      if (delta === 0) {
        storeNoop('editor', 'slipClip', '已经滑到素材的边界了', {
          clipId,
          想滑动: Math.round(deltaFrames),
          可滑动区间: `${low}~${high}`
        })
        return { ok: true, message: '' }
      }
      const slipped = new Map(
        group.map((item) => [item.id, retimeClipEdges(item, item.inFrame + delta, item.outFrame + delta, assetOf(item))])
      )
      storeAction('editor', 'slipClip', {
        clipId,
        位移: delta,
        联动片段: group.length,
        可滑动区间: `${low}~${high}`
      })
      set({
        project: mapTimeline(project, targetId, (item) => ({
          ...item,
          clips: item.clips.map((entry) => slipped.get(entry.id) ?? entry)
        })),
        status: `素材区间${delta > 0 ? '后移' : '前移'} ${Math.abs(delta)} 帧（片段位置和长度不变）`
      })
      return { ok: true, message: `已滑移 ${delta} 帧` }
    },
    /**
     * 滑动：片段整体换位置，紧贴的前后邻居各自伸缩把位移吃掉。
     *
     * 三段的总长不变，所以时间线后面的内容一帧都不动 —— 这正是它和「移动片段」的区别：
     * 普通移动会在原位置留一个洞、并可能撞上别人；滑动是在既有的剪辑结构里挪一段的位置。
     * 片段自己的入点出点完全不动（改的是邻居），和滑移刚好互补。
     *
     * 某一侧没有紧贴的邻居时，那一侧的位移由空隙吸收（上限来自更远处那个片段），
     * 两侧都没有邻居就退回提示：那种情况滑动和普通拖动没有区别，没必要换个工具做同一件事。
     */
    slideClip: (clipId, deltaFrames, timelineId) => {
      markHistory('滑动片段', { coalesceKey: `slide:${clipId}` })
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (!found) return { ok: false, message: '找不到该片段' }
      const targetId = found.timelineId
      const timeline = getTimeline(project, targetId)
      const assetOf = assetLookup(project)
      if (!clipOccupiesTrack(found.clip, assetOf(found.clip))) {
        storeNoop('editor', 'slideClip', '这种片段不占轨道空间，没有需要补偿的邻居', { clipId })
        return { ok: false, message: '效果/贴纸/动效不占轨道空间，直接用选择工具拖就行' }
      }
      const group = linkedClipGroup(found.clip, timeline.clips)
      const groupIds = new Set(group.map((item) => item.id))
      for (const item of group) {
        if (isTrackLocked(project, item.trackId, targetId)) return { ok: false, message: '轨道已锁定' }
      }
      /**
       * 联动组里每个成员各自找自己的邻居、各自算区间，最后取**交集**。
       * 分开算再取交集，是因为分离音频那一半的邻居和素材余量和视频那一半未必一样；
       * 各自夹的话两半会走出不同的距离 —— 当场音画错位。
       */
      let low = Number.NEGATIVE_INFINITY
      let high = Number.POSITIVE_INFINITY
      const bounds = new Map<string, ReturnType<typeof slideBounds>>()
      for (const item of group) {
        const edge = slideBounds(item, timeline.clips, assetOf, project.fps, groupIds)
        bounds.set(item.id, edge)
        low = Math.max(low, edge.low)
        high = Math.min(high, edge.high)
      }
      const anchor = bounds.get(found.clip.id)
      if (anchor && !anchor.prev && !anchor.next) {
        storeNoop('editor', 'slideClip', '前后都没有紧贴的片段', { clipId })
        return { ok: false, message: '这一段前后都没有紧贴的片段，直接用选择工具拖就行' }
      }
      // 要改的是邻居，邻居所在轨道锁了就整件事都不能做
      for (const edge of bounds.values()) {
        for (const neighbor of [edge.prev, edge.next]) {
          if (neighbor && isTrackLocked(project, neighbor.trackId, targetId)) {
            storeNoop('editor', 'slideClip', '相邻片段所在轨道已锁定', { clipId })
            return { ok: false, message: '相邻片段所在的轨道已锁定' }
          }
        }
      }
      const delta = Math.max(low, Math.min(high, Math.round(deltaFrames)))
      if (delta === 0) {
        storeNoop('editor', 'slideClip', '两侧邻居都没有余量了', {
          clipId,
          想滑动: Math.round(deltaFrames),
          可滑动区间: `${low}~${high}`
        })
        return { ok: true, message: '' }
      }
      /**
       * 一次算好所有补丁：本段只挪位置，前一段延长/缩短出点，后一段入点跟着走、起点同步右移
       * （它的**结束位置**必须保持不动，否则总长就变了）。
       */
      const patches = new Map<string, Clip>()
      for (const item of group) {
        const edge = bounds.get(item.id)
        if (!edge) continue
        patches.set(item.id, { ...item, startFrame: Math.max(0, item.startFrame + delta) })
        if (edge.prev) {
          patches.set(edge.prev.id, retimeClipEdges(edge.prev, edge.prev.inFrame, edge.prev.outFrame + delta, assetOf(edge.prev)))
        }
        if (edge.next) {
          patches.set(edge.next.id, {
            ...retimeClipEdges(edge.next, edge.next.inFrame + delta, edge.next.outFrame),
            startFrame: Math.max(0, edge.next.startFrame + delta)
          })
        }
      }
      storeAction('editor', 'slideClip', {
        clipId,
        位移: delta,
        联动片段: group.length,
        受影响片段: patches.size,
        可滑动区间: `${low}~${high}`
      })
      /**
       * 紧贴的两侧滑动后依然紧贴，所以正常不会产生孤立转场；
       * 但「原来有空隙、滑过去正好贴上了」这一种会让被贴上那一段的入点转场失效，
       * 所以还是过一遍。
       */
      const slid = pruneOrphanTransitions(
        mapTimeline(project, targetId, (item) => ({
          ...item,
          clips: item.clips.map((entry) => patches.get(entry.id) ?? entry)
        })),
        targetId
      )
      const note = prunedTransitionNote(slid)
      const message = `片段${delta > 0 ? '右移' : '左移'} ${Math.abs(delta)} 帧（前后邻居补偿，总长不变）${note}`
      set({ project: slid.project, status: message })
      return { ok: true, message }
    },
    splitSelected: () => {
      const state = get()
      const { selectedClipId } = state
      if (!selectedClipId) {
        storeNoop('editor', 'splitSelected', '没有选中任何片段')
        set({ status: '先点选一个片段再分割' })
        return
      }
      /**
       * 播放头要从**总线**取。store 里的 `playheads` 播放期间只有 4Hz 同步，
       * 边播边按 S 会切在几十毫秒前的位置上；而「全轨分割」走的是总线值 ——
       * 两个入口读不同的真值，同一时刻按下会切在不同的帧上。
       */
      const id = state.project.activeTimelineId
      get().splitClipAt(selectedClipId, livePlayhead(id, playheadOf(state, id)))
    },
    /**
     * 剃刀全轨分割：把所有轨道上压着这一帧的片段一次切开。
     *
     * 用 `historyStep` 而不是 `markHistory`：下面会对每条片段各调一次 `splitClipAt`
     * （各自 set 一次），不开分组的话十条片段就是十步撤销。
     *
     * 每轮都重新读一遍工程，因为 `splitClipAt` 会**连带**切开与视频联动的分离音频 ——
     * 那条音频也在候选名单里，不复查就会对一条已经被切成两半的片段再切一次
     * （切点落在左半段的边界上，静默失败并刷一条误导性的状态栏文案）。
     */
    splitAllAtFrame: (frame, timelineId) => {
      const cut = Math.max(0, Math.floor(frame))
      const state = get()
      const targetId = timelineId ?? state.project.activeTimelineId
      const timeline = getTimeline(state.project, targetId)
      const lockedTracks = new Set(
        timeline.tracks.filter((track) => track.locked).map((track) => track.id)
      )
      const candidates = timeline.clips.filter(
        (clip) =>
          !lockedTracks.has(clip.trackId) &&
          // 动效/效果/贴纸的进度按片段长度算，切开会让动画各播一遍，跳过它们
          !clipProgressIsLengthBased(clip) &&
          clip.startFrame < cut &&
          clipEndFrame(clip) > cut
      )
      if (!candidates.length) {
        storeNoop('editor', 'splitAllAtFrame', '这一帧上没有可分割的片段', { 切点: cut, timelineId: targetId })
        return { ok: false, message: '这一帧上没有可分割的片段', count: 0 }
      }
      storeAction('editor', 'splitAllAtFrame', {
        切点: cut,
        timelineId: targetId,
        候选: candidates.length,
        clipIds: candidates.map((clip) => clip.id).slice(0, 12)
      })
      historyStep(candidates.length > 1 ? `全轨分割（${candidates.length} 个片段）` : '分割片段')
      let count = 0
      for (const clip of candidates) {
        const fresh = getTimeline(get().project, targetId).clips.find((item) => item.id === clip.id)
        if (!fresh || fresh.startFrame >= cut || clipEndFrame(fresh) <= cut) continue
        if (get().splitClipAt(clip.id, cut).ok) count += 1
      }
      const message = count ? `已在 ${cut} 帧分割 ${count} 个片段` : '这一帧上没有可分割的片段'
      /**
       * `splitClipAt` 只设 `selectedClipId`，不碰多选集 —— 循环跑完之后多选集里留着的是
       * 分割**之前**那一批 id，其中有些已经不存在了。收敛成「就是最后切出来的这一条」，
       * 免得 Ctrl+C 之类按「多选集优先」取值的地方复制到一堆陈旧 id。
       */
      const primary = get().selectedClipId
      set({ status: message, selectedClipIds: primary ? [primary] : [] })
      return { ok: count > 0, message, count }
    },
    splitClipAt: (clipId, frame) => {
      const { project } = get()
      const found = locateClip(project, clipId)
      if (!found) {
        set({ status: '找不到该片段' })
        return { ok: false, message: '找不到该片段' }
      }
      const { clip, timelineId } = found
      if (isTrackLocked(project, clip.trackId, timelineId)) {
        storeNoop('editor', 'splitClipAt', '轨道已锁定', { clipId, trackId: clip.trackId })
        set({ status: '轨道已锁定' })
        return { ok: false, message: '轨道已锁定' }
      }
      const cut = Math.max(0, Math.floor(frame))
      const timeline=getTimeline(project,timelineId)
      const local = cut - clip.startFrame
      if (!Number.isFinite(local) || local <= 0 || local >= clipDurationFrames(clip)) {
        // 「按了 S 没分割」最常见的原因：播放头压在片段边界或根本不在片段上
        storeNoop('editor', 'splitClipAt', '切点不在片段内部', {
          clipId,
          切点帧: cut,
          片段起点: clip.startFrame,
          片段时长帧: clipDurationFrames(clip),
          片段内偏移: local
        })
        set({ status: '切点要落在片段内部' })
        return { ok: false, message: '切点要落在片段内部' }
      }
      const keepIdOnRight = Boolean(clip.transitionOut) && !clip.transitionIn
      const linked = clip.hasVideo && !clip.hasAudio ? findDetachedAudioClips(clip, timeline.clips) : []
      // A shortened audio clip may lie entirely on one side. Only the side with
      // the new video ID needs to be relinked. Reject edits to locked partners.
      if (linked.some(c => isTrackLocked(project,c.trackId,timelineId) &&
          (keepIdOnRight ? c.startFrame < cut : clipEndFrame(c) > cut))) {
        const message='关联音频所在轨道已锁定，不能同步分割'
        set({status:message})
        return {ok:false,message}
      }
      markHistory('分割片段')
      storeAction('editor', 'splitClipAt', {
        clipId,
        timelineId,
        切点帧: cut,
        片段内偏移: local,
        原时长帧: clipDurationFrames(clip)
      })
      // 标记按切点拆分并重映射：右半段的标记前移，保证仍对齐同一音频位置
      const leftMarkers = (clip.markers ?? []).filter((marker) => marker.frame < local)
      const rightMarkers = (clip.markers ?? [])
        .filter((marker) => marker.frame >= local)
        .map((marker) => ({ ...marker, frame: marker.frame - local }))
      /**
       * 音量关键帧与参数关键帧都要按切点拆开。
       *
       * 之前两半都是 `{ ...clip }` 浅拷贝，于是各自带了一份完整且未平移的轨道：
       * 左半段多出片段外的尾巴，右半段的 frame 还以旧起点为基准 ——
       * 表现就是「切一刀之后，后半段的参数动画又从头播了一遍」。
       */
      const sourceAsset = project.assets.find((asset) => asset.id === clip.assetId)
      const leftLength = local
      const rightLength = Math.max(1, clipDurationFrames(clip) - local)
      const splitTracks = splitParamTracks(clip.paramTracks, local, leftLength, rightLength)
      const leftVolume = sliceVolumeKeyframes(clip,0,leftLength)
      const rightVolume = sliceVolumeKeyframes(clip,local,rightLength)
      /**
       * 交接点转场跟着它所在的那一端走：
       * 入点转场留给左半段，出点转场跟到右半段（右半段的出点才是原来那个出点）。
       * 新切出来的这个交接点上没有转场 —— 分割就是加一个硬切。
       */
      /**
       * 谁继承原来的 clip id，直接决定「分割之后转场闪一下」会不会发生。
       *
       * 预览引擎的转场取帧基础设施**全部按 clip.id 索引**：额外解码器 `extraVideos`、
       * 已定位标记 `extraWanted` / `transitionLocked`、以及「某一侧暂时取不到源时保留上一帧」
       * 的 plate key（`engineId:clipId:edge`）。一旦携带转场的那一半换了 id，对引擎来说
       * 就是个全新的陌生片段：下一帧才现建 `<video>`，那时 currentTime 还是 0、
       * readyState 还没到 2，于是那一侧要么整侧不画、要么画成片段开头那一帧。
       * 预热（`prerollTransitions`）只往前看 1.2 秒且要求窗口还没开始，播放头已经在窗口
       * 附近时救不回来 —— 表现就是过渡闪一下。
       *
       * 所以出点带转场时把原 id 留给右半段。两端都带转场只能保一边，保左半段（现状）。
       */
      const leftId = keepIdOnRight ? createId('clip') : clip.id
      const rightId = keepIdOnRight ? clip.id : createId('clip')
      // 分割血缘：「移除分割」靠它确认两段出自同一条片段（切了几刀的一串共用同一个值）
      const splitOrigin = clip.splitOrigin ?? clip.id
      const left: Clip = {
        ...clip,
        id: leftId,
        splitOrigin,
        outFrame: clip.inFrame + local,
        markers: leftMarkers.length ? leftMarkers : undefined,
        audio: sliceAudioFades(clip,0,leftLength),
        volumeKeyframes: leftVolume.length ? leftVolume : undefined,
        ...keepExtendedOut(clip, sourceAsset),
        ...sliceRetimeSource(clip, 0, leftLength),
        paramTracks: splitTracks.left,
        transitionOut: undefined
      }
      const right: Clip = {
        ...clip,
        id: rightId,
        splitOrigin,
        startFrame: cut,
        inFrame: clip.inFrame + local,
        markers: rightMarkers.length ? rightMarkers : undefined,
        audio: sliceAudioFades(clip,local,rightLength),
        volumeKeyframes: rightVolume.length ? rightVolume : undefined,
        ...keepExtendedOut(clip, sourceAsset),
        ...sliceRetimeSource(clip, local, rightLength),
        paramTracks: splitTracks.right,
        transitionIn: undefined
      }
      storeAction('editor', 'splitClipAt.keyframes', {
        clipId,
        切点片段内偏移: local,
        左段: describeParamTracks(splitTracks.left) ?? '(无参数关键帧)',
        右段: describeParamTracks(splitTracks.right) ?? '(无参数关键帧)',
        左段音量关键帧: leftVolume.length,
        右段音量关键帧: rightVolume.length
      })
      set({
        project: mapTimeline(project, timelineId, (timeline) => {
          const replace = new Map<string, Clip[]>()
          replace.set(clip.id, [left, right])
          if (clip.hasVideo && !clip.hasAudio) {
            for (const audio of linked) {
              const audioLocal = cut - audio.startFrame
              if (audioLocal <= 0 || audioLocal >= clipDurationFrames(audio)) {
                const owner = audioLocal <= 0 ? right.id : left.id
                if (owner !== clip.id) replace.set(audio.id, [{ ...audio, detachedFromClipId: owner }])
                continue
              }
              const audioCut=audio.inFrame+audioLocal
              // 两半各自指回对应的画面半段：左半音频跟左半画面，右半音频跟右半画面。
              // 原 id 可能已经给了右半画面（见 keepIdOnRight），所以这里一律用 left.id / right.id。
              const audioOrigin = audio.splitOrigin ?? audio.id
              replace.set(audio.id, [
                {
                  ...retimeClipEdges(audio,audio.inFrame,audioCut),
                  splitOrigin: audioOrigin,
                  audio: sliceAudioFades(audio,0,audioLocal),
                  detachedFromClipId: left.id
                },
                {
                  ...retimeClipEdges(audio,audioCut,audio.outFrame),
                  id: createId('clip'),
                  splitOrigin: audioOrigin,
                  startFrame: cut,
                  audio: sliceAudioFades(audio,audioLocal,clipDurationFrames(audio)-audioLocal),
                  detachedFromClipId: right.id
                }
              ])
            }
          }
          return {
            ...timeline,
            clips: timeline.clips.flatMap((item) => replace.get(item.id) ?? [item])
          }
        }),
        selectedClipId: right.id,
        selectedClipIds: [right.id],
        status: '已分割片段'
      })
      return { ok: true, message: '已分割片段', leftId: left.id, rightId: right.id }
    },
    joinSplitClips: (clipId, side, timelineId) => {
      const { project } = get()
      const found = locateClip(project, clipId, timelineId)
      if (!found) return { ok: false, message: '找不到该片段' }
      const targetId = found.timelineId
      if (isTrackLocked(project, found.clip.trackId, targetId)) return { ok: false, message: '轨道已锁定' }
      let clips = getTimeline(project, targetId).clips
      let currentId = found.clip.id
      let joined = 0
      let differs = false
      const step = (dir: 'prev' | 'next'): boolean => {
        const current = clips.find((item) => item.id === currentId)
        if (!current) return false
        const { prev, next } = splitJoinNeighbors(clips, currentId)
        const partner = dir === 'prev' ? prev : next
        if (!partner) return false
        const result = dir === 'prev' ? joinSplitPair(clips, partner, current) : joinSplitPair(clips, current, partner)
        clips = result.clips
        currentId = result.id
        joined += 1
        differs = differs || result.differs
        return true
      }
      if (side === 'prev') step('prev')
      else if (side === 'next') step('next')
      else {
        // 一串里能连的全连上：先往前吃到头，再往后吃到头（上限防御：一条片段不会被切出上千段）
        for (let guard = 0; guard < 2000 && step('prev'); guard += 1) { /* 往前连 */ }
        for (let guard = 0; guard < 2000 && step('next'); guard += 1) { /* 往后连 */ }
      }
      if (!joined) {
        const message = found.clip.splitOrigin
          ? '这一侧没有能连回去的片段：要同一条片段切出来、并且前后还紧挨着、中间一帧没删'
          : '这条片段不是分割出来的（或者是更新之前切开的），没法确认能不能连回去'
        storeNoop('editor', 'joinSplitClips', message, { clipId, side })
        set({ status: message })
        return { ok: false, message }
      }
      // joinSplitPair computes new objects without touching the timeline.
      // Check the full change before committing, including both linked tracks.
      const source = getTimeline(project, targetId)
      const locked = new Set(source.tracks.filter(t => t.locked).map(t => t.id))
      if (locked.size) {
        const retained = new Set(clips)
        if (source.clips.some(c => locked.has(c.trackId) && !retained.has(c))) {
          const message = '关联片段所在轨道已锁定，不能同步移除分割'
          set({ status: message })
          return { ok: false, message }
        }
      }
      markHistory(joined > 1 ? `移除分割（${joined + 1} 段连成一条）` : '移除分割')
      const message = `已移除分割，${joined + 1} 段连回一条${differs ? '（几段各自改过的属性以最左边那段为准）' : ''}`
      storeAction('editor', 'joinSplitClips', { clipId, side, 连接次数: joined, 结果: currentId, 属性不同: differs })
      set({
        project: mapTimeline(project, targetId, (timeline) => ({ ...timeline, clips })),
        selectedClipId: currentId,
        selectedClipIds: [currentId],
        selectedTransition: null,
        status: message
      })
      return { ok: true, message, clipId: currentId }
    },
    addSubtitleClip: (input) => {
      const text = input.text.trim()
      if (!text) return { ok: false, message: '字幕文案不能为空' }
      const result = get().addSubtitleClips([input], {
        timelineId: input.timelineId, trackId: input.trackId, label: `添加字幕「${text.slice(0, 12)}」`
      })
      return result.ok
        ? { ok: true, clipId: result.clipIds[0], message: `已添加字幕「${text.slice(0, 24)}」` }
        : { ok: false, message: result.message }
    },

    addSubtitleClips: (input, options) => {
      const { project } = get()
      const plan = planSubtitlePlacement(project, input, options)
      if ('error' in plan) return { ok: false, message: plan.error, clipIds: [] }
      const { timeline, clips, newTracks } = plan
      const trackId = clips[0].trackId
      const background = timeline.id !== project.activeTimelineId
      const message = `已在「${timeline.name}」添加 ${clips.length} 条字幕${newTracks ? `（新增 ${newTracks} 条字幕轨）` : ''}`
      historyStep(options?.label ?? `添加 ${clips.length} 条字幕`)
      set({
        project: plan.project,
        ...(!background ? {
          selectedClipId: clips[0].id, selectedClipIds: [clips[0].id], selectedTrackId: trackId,
          selectedTransition: null, status: message
        } : {})
      })
      storeAction('editor', 'addSubtitleClips', { timelineId: timeline.id, trackId, count: clips.length, newTracks })
      return { ok: true, message, clipIds: clips.map(c => c.id), trackId, newTrack: newTracks > 0 }
    },

    deleteClip: (clipId) => {
      markHistory('删除片段')
      const id = clipId ?? get().selectedClipId
      if (!id) {
        storeNoop('editor', 'deleteClip', '没有指定也没有选中片段')
        return { ok: false, message: '没有可删除的片段' }
      }
      const found = locateClip(get().project, id)
      if (!found) return { ok: false, message: '找不到该片段' }
      if (isTrackLocked(get().project, found.clip.trackId, found.timelineId)) {
        storeNoop('editor', 'deleteClip', '轨道已锁定', { clipId: id, trackId: found.clip.trackId })
        return { ok: false, message: '轨道已锁定' }
      }
      storeAction('editor', 'deleteClip', {
        clipId: id,
        timelineId: found.timelineId,
        trackId: found.clip.trackId,
        assetId: found.clip.assetId
      })
      // 删掉一段之后，原来和它交叉过渡的那条转场就失去了另一半 → 跟着删
      const afterDelete = pruneOrphanTransitions(
        mapTimeline(get().project, found.timelineId, (timeline) =>
          syncTimelineTracks({
            ...timeline,
            clips: timeline.clips.filter((clip) => clip.id !== id)
          })
        ),
        found.timelineId
      )
      const message = `已删除片段${prunedTransitionNote(afterDelete)}`
      set({
        project: afterDelete.project,
        selectedClipId: get().selectedClipId === id ? null : get().selectedClipId,
        selectedClipIds: get().selectedClipIds.filter((item) => item !== id),
        // 删掉的正是那条涂鸦时，授权态要跟着撤（否则它指向一条已经不存在的片段）
        doodleDrawClipId: get().doodleDrawClipId === id ? null : get().doodleDrawClipId,
        status: message
      })
      return { ok: true, message }
    },
    unlinkSelectedAudio: () => {
      // 可能连带新建一条音频轨（insertTrackOfKind 与本体在同一次 set 里，但保险起见按一步算）
      historyStep('分离音频')
      const { project, selectedClipId } = get()
      const found = selectedClipId ? locateClip(project, selectedClipId) : null
      if (!found) {
        set({ status: '先点选一个音视频片段再分离音频' })
        return
      }
      const { clip, timelineId } = found
      if (isTrackLocked(project, clip.trackId, timelineId)) {
        set({ status: '轨道已锁定' })
        return
      }
      const asset = project.assets.find((item) => item.id === clip.assetId)
      if (!canDetachClipAudio(clip, asset)) {
        set({ status: '该片段没有可分离的音频' })
        return
      }
      const timeline = getTimeline(project, timelineId)
      const endFrame = clipEndFrame(clip)
      // MG 场景片段的声音是设计好的音效（+ 配乐），不是人声：放音效轨，没有空位就新建一条音效轨
      const soundOnly = Boolean(asset?.mgScene)
      const room = soundOnly
        ? findAudioTrackWithRoom({ ...timeline, tracks: timeline.tracks.filter((t) => t.role === 'sfx') }, clip.startFrame, endFrame, clip.id)
        : findAudioTrackWithRoom(timeline, clip.startFrame, endFrame, clip.id)
      const inserted = room
        ? { tracks: timeline.tracks, track: room }
        : insertTrackOfKind(timeline.tracks, 'audio', soundOnly ? 'sfx' : 'voice')
      const audioClip: Clip = {
        ...clip,
        id: createId('clip'),
        trackId: inserted.track.id,
        hasVideo: false,
        hasAudio: true,
        motion: undefined,
        effect: undefined,
        sticker: undefined,
        transition: undefined,
        // 转场是画面的事，分离出来的音频片段不该带着一份副本进存档
        transitionIn: undefined,
        transitionOut: undefined,
        hidden: false,
        detachedFromClipId: clip.id
      }
      set({
        project: mapTimeline(project, timelineId, (item) =>
          syncTimelineTracks({
            ...item,
            tracks: inserted.tracks,
            clips: item.clips.flatMap((entry) =>
              entry.id === clip.id ? [{ ...entry, hasAudio: false }, audioClip] : [entry]
            )
          })
        ),
        selectedClipId: clip.id,
        status: room ? '已分离音频到现有音频轨' : '已分离音频到新音频轨'
      })
    },
    keepClipStreams: (clipIds, keep, timelineId) => {
      const { project } = get()
      const targetId = timelineId ?? project.activeTimelineId
      const timeline = getTimeline(project, targetId)
      const locked = new Set(timeline.tracks.filter((track) => track.locked).map((track) => track.id))
      let tracks = timeline.tracks
      let clips = timeline.clips
      let changed = 0
      const audioClipIds: string[] = []
      for (const id of [...new Set(clipIds)]) {
        const clip = clips.find((item) => item.id === id)
        if (!clip || !clip.hasVideo || locked.has(clip.trackId)) continue
        const partners = findDetachedAudioClips(clip, clips).filter((item) => !item.hasVideo && item.hasAudio)
        if (keep === 'video') {
          if (!clip.hasAudio && !partners.length) continue
          const drop = new Set(partners.filter((item) => !locked.has(item.trackId)).map((item) => item.id))
          clips = clips.filter((item) => !drop.has(item.id)).map((item) => (item.id === clip.id ? { ...item, hasAudio: false } : item))
          changed += 1
          continue
        }
        // keep === 'audio'
        if (clip.hasAudio) {
          const asset = project.assets.find((item) => item.id === clip.assetId)
          if (!canDetachClipAudio(clip, asset)) continue
          const room = findAudioTrackWithRoom({ ...timeline, tracks, clips }, clip.startFrame, clipEndFrame(clip), clip.id)
          const inserted = room ? { tracks, track: room } : insertTrackOfKind(tracks, 'audio', 'voice')
          tracks = inserted.tracks
          const audioClip: Clip = {
            ...clip,
            id: createId('clip'),
            trackId: inserted.track.id,
            hasVideo: false,
            hasAudio: true,
            motion: undefined,
            effect: undefined,
            sticker: undefined,
            transition: undefined,
            transitionIn: undefined,
            transitionOut: undefined,
            hidden: false,
            detachedFromClipId: undefined
          }
          clips = [...clips.filter((item) => item.id !== clip.id), audioClip]
          audioClipIds.push(audioClip.id)
        } else {
          if (!partners.length) continue
          clips = clips
            .filter((item) => item.id !== clip.id)
            .map((item) => (partners.some((partner) => partner.id === item.id) ? { ...item, detachedFromClipId: undefined } : item))
          audioClipIds.push(...partners.map((item) => item.id))
        }
        changed += 1
      }
      if (!changed) {
        const message = keep === 'video' ? '选中的片段没有声音可去掉' : '选中的片段没有能单独留下的声音'
        set({ status: message })
        return { ok: false, message, changed: 0, audioClipIds: [] }
      }
      markHistory(keep === 'video' ? '只保留画面' : '只保留声音')
      const message =
        keep === 'video' ? `已去掉 ${changed} 个片段的声音（只保留画面）` : `已把 ${changed} 个片段的声音单独留在音频轨上，画面删掉了`
      const pruned = pruneOrphanTransitions(
        mapTimeline(project, targetId, (item) => syncTimelineTracks({ ...item, tracks, clips })),
        targetId
      )
      set({
        project: pruned.project,
        selectedClipId: keep === 'audio' ? (audioClipIds[0] ?? null) : get().selectedClipId,
        selectedClipIds: keep === 'audio' ? audioClipIds : get().selectedClipIds,
        status: message
      })
      return { ok: true, message, changed, audioClipIds }
    },
    relinkSelectedAudio: () => {
      markHistory('恢复音频')
      const { project, selectedClipId } = get()
      const found = selectedClipId ? locateClip(project, selectedClipId) : null
      if (!found) {
        set({ status: '先点选视频片段或已分离的音频片段' })
        return
      }
      const { clip, timelineId } = found
      const timeline = getTimeline(project, timelineId)
      const video = clip.hasVideo ? clip : findSourceVideoClip(clip, timeline.clips)
      if (!video) {
        set({ status: '找不到对应的视频片段' })
        return
      }
      const videoAsset = project.assets.find((item) => item.id === video.assetId)
      if (!canRestoreAudio(video, videoAsset, timeline.clips)) {
        set({ status: '该视频没有可复原的音频' })
        return
      }
      if (isTrackLocked(project, video.trackId, timelineId)) {
        set({ status: '轨道已锁定' })
        return
      }
      // 重新复原：重新启用视频片段的音频流；已分离的音频保持为独立片段，不删除、不合并
      set({
        project: mapTimeline(project, timelineId, (item) =>
          syncTimelineTracks({
            ...item,
            clips: item.clips.map((entry) => {
              if (entry.id === video.id) return { ...entry, hasAudio: true }
              if (entry.id === clip.id && !clip.hasVideo) return { ...entry, detachedFromClipId: undefined }
              return entry
            })
          })
        ),
        selectedClipId: video.id,
        status: '已重新复原音频'
      })
    },
    setClipVolume: (clipId, volume, timelineId) => {
      const found=locateClip(get().project,clipId,timelineId)
      if(!found||!Number.isFinite(volume))return
      if(isTrackLocked(get().project,found.clip.trackId,found.timelineId))return set({status:'轨道已锁定'})
      markHistory('调整音量', { coalesceKey: `clipVolume:${clipId}` })
      set({
        project: updateClip(get().project, clipId, { volume: Math.min(2, Math.max(0, volume)) }, timelineId)
      })
    },
    addVolumeKeyframe: (clipId, frame, value) => {
      markHistory('添加音量关键帧')
      const found = locateClip(get().project, clipId)
      if (!found) return
      if(isTrackLocked(get().project,found.clip.trackId,found.timelineId))return set({status:'轨道已锁定'})
      // value 必须夹到 0..2：schema 上是 `.min(0).max(2)`，越界值存进去之后
      // 下次打开工程 parseProject 会直接抛，等于这份工程打不开了。
      // moveVolumeKeyframe 一直是夹的，这里原来漏了。
      const key = {
        frame: Math.max(0, Math.round(frame)),
        value: Math.min(2, Math.max(0, value))
      }
      if(!Number.isFinite(frame)||!Number.isFinite(value))return
      key.frame=Math.min(clipDurationFrames(found.clip),key.frame)
      const keys = [...(found.clip.volumeKeyframes ?? []).filter(k=>k.frame!==key.frame), key].sort((a, b) => a.frame - b.frame)
      set({ project: updateClip(get().project, clipId, { volumeKeyframes: keys }, found.timelineId) })
    },
    moveVolumeKeyframe: (clipId, index, frame, value) => {
      markHistory('移动音量关键帧', { coalesceKey: `moveVolKf:${clipId}:${index}` })
      const found = locateClip(get().project, clipId)
      if (!found) return
      if(isTrackLocked(get().project,found.clip.trackId,found.timelineId))return set({status:'轨道已锁定'})
      const keys = [...(found.clip.volumeKeyframes ?? [])]
      if (index < 0 || index >= keys.length) return
      if(!Number.isFinite(frame)||!Number.isFinite(value))return
      keys[index] = { frame: Math.min(clipDurationFrames(found.clip),Math.max(0, Math.round(frame))), value: Math.min(2, Math.max(0, value)) }
      set({ project: updateClip(get().project, clipId, { volumeKeyframes: keys }, found.timelineId) })
    },
    removeVolumeKeyframe: (clipId, index) => {
      markHistory('删除音量关键帧')
      const found = locateClip(get().project, clipId)
      if (!found) return
      if(isTrackLocked(get().project,found.clip.trackId,found.timelineId))return set({status:'轨道已锁定'})
      const keys = [...(found.clip.volumeKeyframes ?? [])]
      if (index < 0 || index >= keys.length) return
      keys.splice(index, 1)
      set({
        project: updateClip(
          get().project,
          clipId,
          { volumeKeyframes: keys.length ? keys : undefined },
          found.timelineId
        )
      })
    },
    clearVolumeKeyframes: (clipId) => {
      markHistory('清空音量关键帧')
      const found = locateClip(get().project, clipId)
      if (!found) return
      if(isTrackLocked(get().project,found.clip.trackId,found.timelineId))return set({status:'轨道已锁定'})
      set({ project: updateClip(get().project, clipId, { volumeKeyframes: undefined }, found.timelineId) })
    },
    addClipMarker: (clipId, absoluteFrame, color) => {
      markHistory('添加卡点标记')
      const found = locateClip(get().project, clipId)
      if (!found) return
      if(isTrackLocked(get().project,found.clip.trackId,found.timelineId))return set({status:'轨道已锁定'})
      const relative = Math.min(Math.max(0, clipDurationFrames(found.clip) - 1), Math.max(0, Math.round(absoluteFrame - found.clip.startFrame)))
      const markers = [...(found.clip.markers ?? [])]
      const existing = markers.findIndex((marker) => marker.frame === relative)
      if (existing >= 0) markers[existing] = { frame: relative, color }
      else markers.push({ frame: relative, color })
      set({ project: updateClip(get().project, clipId, { markers }, found.timelineId) })
    },
    moveClipMarker: (clipId, index, absoluteFrame) => {
      markHistory('移动卡点标记', { coalesceKey: `moveMarker:${clipId}:${index}` })
      const found = locateClip(get().project, clipId)
      if (!found) return
      if(isTrackLocked(get().project,found.clip.trackId,found.timelineId))return set({status:'轨道已锁定'})
      const markers = [...(found.clip.markers ?? [])]
      if (index < 0 || index >= markers.length) return
      const relative = Math.min(Math.max(0, clipDurationFrames(found.clip) - 1), Math.max(0, Math.round(absoluteFrame - found.clip.startFrame)))
      const duplicate = markers.findIndex((marker, i) => i !== index && marker.frame === relative)
      const moving = { ...markers[index], frame: relative }
      if (duplicate >= 0) markers.splice(duplicate, 1)
      markers[index] = moving
      set({ project: updateClip(get().project, clipId, { markers }, found.timelineId) })
    },
    removeClipMarker: (clipId, index) => {
      markHistory('删除卡点标记')
      const found = locateClip(get().project, clipId)
      if (!found) return
      if(isTrackLocked(get().project,found.clip.trackId,found.timelineId))return set({status:'轨道已锁定'})
      const markers = [...(found.clip.markers ?? [])]
      if (index < 0 || index >= markers.length) return
      markers.splice(index, 1)
      set({
        project: updateClip(get().project, clipId, { markers: markers.length ? markers : undefined }, found.timelineId)
      })
    },
    clearClipMarkers: (clipId) => {
      markHistory('清空卡点标记')
      const found = locateClip(get().project, clipId)
      if (!found) return
      if(isTrackLocked(get().project,found.clip.trackId,found.timelineId))return set({status:'轨道已锁定'})
      set({ project: updateClip(get().project, clipId, { markers: undefined }, found.timelineId) })
    },
    toggleSelectedClipHidden: (clipId, targetId) => {
      const { project, selectedClipId } = get()
      const id = clipId ?? selectedClipId
      const found = id ? locateClip(project, id, targetId) : null
      if (!found) {
        set({ status: '先选中一个片段' })
        return
      }
      const { clip, timelineId } = found
      if (isTrackLocked(project, clip.trackId, timelineId)) {
        set({ status: '轨道已锁定' })
        return
      }
      const name = clip.element?.label || project.assets.find(item => item.id === clip.assetId)?.name || '片段'
      const hidden = !clip.hidden
      markHistory(hidden ? '隐藏片段' : '显示片段')
      set({
        project: mapTimeline(project, timelineId, (timeline) => ({
          ...timeline,
          clips: timeline.clips.map((item) => (item.id === clip.id ? { ...item, hidden } : item))
        })),
        status: hidden ? `已隐藏「${name}」，预览和导出时跳过此片段` : `已显示「${name}」`
      })
    },
    deleteSelected: () => {
      const { selectedClipId, selectedClipIds, selectedTransition, project } = get()
      /**
       * 选中的是一条交接点转场时，Del 删的是转场，不是片段（和常规剪辑软件一致）。
       * 要先确认它还在：载体片段可能已经被别的操作删掉了，那时候这份选中是陈的，
       * 不排掉的话按 Del 会变成什么都不发生。
       */
      const staleTransition =
        selectedTransition &&
        !project.timelines
          .flatMap((timeline) => timeline.clips)
          .some(
            (clip) =>
              clip.id === selectedTransition.clipId &&
              (selectedTransition.edge === 'out' ? clip.transitionOut : clip.transitionIn)
          )
      if (selectedTransition && !staleTransition) {
        get().removeTransition(selectedTransition)
        return
      }
      /**
       * 选中的是一段空隙：Del 删空隙（后面的片段前移补上）。
       * 空隙选中和片段选中互斥，所以走到这里时不会同时选着片段；deleteGap 自己会核对它还在不在。
       */
      const { selectedGap } = get()
      if (selectedGap && !selectedClipId && !selectedClipIds.length) {
        get().deleteGap(selectedGap)
        return
      }
      markHistory('删除选中片段')
      const ids = selectedClipIds.length ? selectedClipIds : selectedClipId ? [selectedClipId] : []
      if (!ids.length) {
        // 「按 Del 没反应」：其实是没选中东西，界面上没有任何提示
        storeNoop('editor', 'deleteSelected', '没有选中任何片段')
        return
      }
      /**
       * 逐条定位、逐条判锁、按时间线分组。
       *
       * 原来这里只看 `ids[0]`：拿它所在的时间线做一次 filter、拿它的轨道做一次锁判定。
       * 两个后果：
       * · 多选跨了轨道时，**其它轨道的锁被无视**（锁着的片段照样被删）；
       * · 多选跨了时间线时（框选不会，但 AI / 撤销恢复后的选中集会），
       *   只有第一条时间线上的被删，其余静默留下 —— 表现就是「删了但没删干净」。
       * 现在按时间线分组，每条各自 filter + 各自清理孤儿转场。
       */
      const byTimeline = new Map<string, string[]>()
      const lockedOut: string[] = []
      const missing: string[] = []
      for (const id of ids) {
        const found = locateClip(project, id)
        if (!found) {
          missing.push(id)
          continue
        }
        if (isTrackLocked(project, found.clip.trackId, found.timelineId)) {
          lockedOut.push(id)
          continue
        }
        const bucket = byTimeline.get(found.timelineId)
        if (bucket) bucket.push(id)
        else byTimeline.set(found.timelineId, [id])
      }
      const removable = [...byTimeline.values()].reduce((sum, list) => sum + list.length, 0)
      if (!removable) {
        storeNoop('editor', 'deleteSelected', '选中的片段都删不了', {
          数量: ids.length,
          锁定轨上的: lockedOut.length,
          找不到的: missing.length
        })
        set({
          status: lockedOut.length ? '选中的片段都在锁定轨上，先解锁' : '选中的片段已经不在工程里了'
        })
        return
      }
      storeAction('editor', 'deleteSelected', {
        数量: removable,
        clipIds: ids.slice(0, 8),
        时间线数: byTimeline.size,
        锁定跳过: lockedOut.length,
        已失效: missing.length
      })
      // 同上：删掉的片段如果是某条交叉过渡的一半，那条转场也没有意义了
      let next = project
      let lostPartner = 0
      let dormant = 0
      for (const [timelineId, list] of byTimeline) {
        const removeSet = new Set(list)
        const pruned = pruneOrphanTransitions(
          mapTimeline(next, timelineId, (timeline) =>
            syncTimelineTracks({
              ...timeline,
              clips: timeline.clips.filter((clip) => !removeSet.has(clip.id))
            })
          ),
          timelineId
        )
        next = pruned.project
        lostPartner += pruned.lostPartner
        dormant += pruned.dormant
      }
      const skipNote = lockedOut.length ? `（锁定轨上的 ${lockedOut.length} 个跳过）` : ''
      set({
        project: next,
        selectedClipId: null,
        selectedClipIds: [],
        status: `已删除 ${removable} 个片段${skipNote}${prunedTransitionNote({ lostPartner, dormant })}`
      })
    },
    createTimeline: (name) => {
      markHistory('新建时间线')
      const { project, playheads } = get()
      const timeline = createEmptyTimeline(name ?? nextTimelineName(project))
      set({
        project: {
          ...project,
          timelines: [...project.timelines, timeline],
          activeTimelineId: timeline.id
        },
        playheads: { ...playheads, [timeline.id]: 0 },
        selectedClipId: null,
        playing: false,
        status: `已新建 ${timeline.name}`
      })
      return timeline
    },
    insertTemplateContent: (input) => {
      const { project, playheads } = get()
      const known = new Set(project.assets.map((asset) => asset.id))
      const fresh = input.assets.filter((asset) => !known.has(asset.id))
      // 只有素材页列得出来的几类进文件夹；字幕、动效这类内部素材不归类（AI 按文件夹数素材时也不该数到它们）
      const shown = fresh.filter((asset) => asset.kind === 'video' || asset.kind === 'audio' || asset.kind === 'image' || asset.kind === 'compound')
      const folders = project.folders ?? []
      const folderId = shown.length ? createId('folder') : null
      const folderName = uniqueFolderName(folders, null, input.folderName)
      const inFolder = new Set(shown.map((asset) => asset.id))
      const timelineIds = new Set(project.timelines.map((timeline) => timeline.id))
      const timelines = input.timelines.filter((timeline) => !timelineIds.has(timeline.id))
      if (!timelines.some((timeline) => timeline.id === input.mainTimelineId)) {
        storeNoop('editor', 'insertTemplateContent', '主时间线 id 冲突或缺失', { mainTimelineId: input.mainTimelineId })
        return { folderId: null, added: 0 }
      }
      markHistory(input.historyLabel ?? `套用视频模板「${input.folderName}」`)
      set({
        project: {
          ...project,
          assets: [...project.assets, ...fresh.map((asset) => (folderId && inFolder.has(asset.id) ? { ...asset, folderId } : asset))],
          folders: folderId ? [...folders, { id: folderId, name: folderName, createdAt: Date.now() }] : project.folders,
          timelines: [...project.timelines, ...timelines],
          activeTimelineId: input.mainTimelineId
        },
        playheads: { ...playheads, ...Object.fromEntries(timelines.map((timeline) => [timeline.id, 0])) },
        selectedClipId: null,
        selectedClipIds: [],
        playing: false,
        status: input.status ?? `已套用视频模板「${input.folderName}」`
      })
      storeAction('editor', 'insertTemplateContent', {
        素材: fresh.length,
        复用素材: input.assets.length - fresh.length,
        时间线: timelines.length,
        文件夹: folderId ? folderName : '(无)'
      })
      return { folderId, added: fresh.length }
    },
    deleteTimeline: (timelineId) => {
      markHistory('删除时间线')
      const { project, playheads } = get()
      if (project.timelines.length <= 1) {
        set({ status: '至少保留一条时间线' })
        return false
      }
      const nextTimelines = project.timelines.filter((timeline) => timeline.id !== timelineId)
      if (nextTimelines.length === project.timelines.length) return false
      const { [timelineId]: _removed, ...restHeads } = playheads
      const activeTimelineId =
        project.activeTimelineId === timelineId ? nextTimelines[0].id : project.activeTimelineId
      set({
        project: { ...project, timelines: nextTimelines, activeTimelineId },
        playheads: restHeads,
        selectedClipId: null,
        playing: false,
        status: '已删除时间线'
      })
      return true
    },
    renameTimeline: (timelineId, name) => {
      markHistory('重命名时间线', { coalesceKey: `timelineName:${timelineId}`, coalesceMs: 1500 })
      const trimmed = name.trim()
      if (!trimmed) return
      set((state) => ({
        project: mapTimeline(state.project, timelineId, (timeline) => ({ ...timeline, name: trimmed }))
      }))
    },
    setActiveTimeline: (timelineId) => {
      const { project } = get()
      /**
       * 失效 id 要**纠正**，不能静默 return。
       *
       * 原来这里直接 return，于是 `activeTimelineId` 永远停在旧值上，谁也修不回来。
       * 而时间线面板是用 `getTimeline` 渲染的，它对失效 id 会退回 timelines[0] ——
       * 界面看起来一切正常（片段、波形都在），只有预览不跟手、播放从 0 开始，
       * 因为播放头写在一个 `activeTimelineId` 永远读不到的 key 上。
       * 页签绑的 id 存在 localStorage 里、和工程文件分开持久化，换工程后就会这样。
       */
      const exists = project.timelines.some((timeline) => timeline.id === timelineId)
      // Ignore late UI events from closed tabs when a valid active timeline still exists.
      if (!exists && project.timelines.some(t => t.id === project.activeTimelineId)) return
      const target = exists ? timelineId : getTimeline(project).id
      if (!exists) {
        storeAction('editor', 'setActiveTimeline 纠正失效时间线 id', {
          请求的: timelineId,
          纠正为: target,
          现有: project.timelines.map((timeline) => timeline.id)
        })
      }
      if (project.activeTimelineId !== target) {
        /**
         * 切页签只是「看哪一条」，不该占一步撤销 —— 否则撤销会先把视图跳回去，很迷惑。
         *
         * 标记只在真的要 set 时才置。原来写在函数开头：已经在这条时间线上时不 set，标记就悬空，
         * 会吃掉**同一个同步块里**紧跟着的那次真实编辑 —— 微任务自动作废救不了同步块内的事。
         * 时间线的 dropOnTrack 就是「先 activate() 再放素材」：拖进来的素材撤销不了，
         * 多选一起拖进来时第一个漏在撤销分组外面（撤销只撤掉后面几个）。
         * 点转场条换转场（activate 后立刻 attachTransition）也是同一个问题。
         */
        skipNextHistory()
        set({
          project: { ...project, activeTimelineId: target },
          selectedClipId: null,
          selectedTrackId: null,
          selectedTransition: null,
          focusedParamTrack: null,
          selectedClipIds: [],
          selectedGap: null,
          // 切时间线时选中被清空，涂鸦授权态也必须跟着清（见 doodleDrawAfter 的说明）
          doodleDrawClipId: null,
          playing: false
        })
      }
      /**
       * 当前时间线换了就补一次广播。
       *
       * 总线是模块级的、按 timelineId 分键，换工程时被 `resetPlayheadBus()` 清空过，
       * 所以新的这条很可能压根没有条目。而订阅方（播放头图层、预览）都是**命令式**绘制的，
       * 只在收到广播时才更新 —— 不补这一下，播放头会留在上一条时间线的位置上。
       * 这里放在 set 之后、且不管 set 有没有发生都执行：纠正回同一条 id 时也需要。
       */
      publishPlayhead(target, get().playheads[target] ?? 0)
    },
    createCompoundFromSelection: (includeContained = true) => {
      // 建复合片段会连带新建子时间线 + 新建 compound 素材 + 改写宿主时间线，多次 set 合成一步
      historyStep('建立复合片段')
      const state = get()
      const { project } = state
      const timeline = getTimeline(project)
      const ids = state.selectedClipIds.length
        ? state.selectedClipIds
        : state.selectedClipId
          ? [state.selectedClipId]
          : []
      const picked = ids
        .map((id) => timeline.clips.find((clip) => clip.id === id))
        .filter((clip): clip is Clip => Boolean(clip) && clipDurationFrames(clip as Clip) > 0)
      if (!picked.length) {
        // 选中的 id 可能存在但时长为 0（被过滤掉了），这两种情况要能区分
        storeNoop('editor', 'createCompound', '没有可用的选中片段', {
          选中id数: ids.length,
          时间线片段数: timeline.clips.length,
          提示: ids.length ? '选中的片段在当前时间线里找不到，或时长为 0' : '压根没选中'
        })
        return { ok: false, message: '先在时间线上选中片段（可按住 Ctrl 多选或框选）再建立复合片段' }
      }
      if (picked.some((clip) => isTrackLocked(project, clip.trackId, timeline.id))) {
        storeNoop('editor', 'createCompound', '选中片段里有锁定轨道', {
          数量: picked.length,
          锁定轨道: picked
            .filter((clip) => isTrackLocked(project, clip.trackId, timeline.id))
            .map((clip) => clip.trackId)
        })
        return { ok: false, message: '选中的片段里有锁定轨道，先解锁' }
      }
      storeAction('editor', 'createCompound', {
        片段数: picked.length,
        timelineId: timeline.id,
        clipIds: picked.map((clip) => clip.id).slice(0, 8)
      })
      const start = Math.min(...picked.map((clip) => clip.startFrame))
      const end = Math.max(...picked.map((clip) => clipEndFrame(clip)))
      const length = Math.max(1, end - start)
      // 只选一个片段时，把这段时间里「完整落在范围内」的叠加片段（效果 / 贴纸 / 字幕 / 配音）一起打包；
      // 跨出范围的片段留在上级，否则子时间线会出现负起点、长度也会和复合片段不一致
      const packed = new Map<string, Clip>(picked.map((clip) => [clip.id, clip]))
      if (includeContained && picked.length === 1) {
        for (const clip of timeline.clips) {
          if (packed.has(clip.id)) continue
          if (isTrackLocked(project, clip.trackId, timeline.id)) continue
          if (clipDurationFrames(clip) <= 0) continue
          if (clip.startFrame >= start && clipEndFrame(clip) <= end) packed.set(clip.id, clip)
        }
      }
      const inside = [...packed.values()]
      const remaining = timeline.clips.filter((clip) => !packed.has(clip.id))
      const childId = createId('tl')
      const compoundClipId = createId('clip')

      // 子时间线：沿用上级涉及到的轨道（保持层叠顺序与 id），片段整体平移到 0
      const usedTrackIds = new Set(inside.map((clip) => clip.trackId))
      let childTracks = timeline.tracks.filter((track) => usedTrackIds.has(track.id)).map((track) => ({ ...track }))
      if (!childTracks.some((track) => track.kind === 'video' || track.kind === 'mixed')) {
        childTracks = insertTrackOfKind(childTracks, 'video').tracks
      }
      if (!childTracks.some((track) => track.kind === 'audio')) {
        childTracks = insertTrackOfKind(childTracks, 'audio').tracks
      }
      const childClips = inside
        .map((clip) => ({ ...clip, startFrame: clip.startFrame - start }))
        .sort((a, b) => a.startFrame - b.startFrame)
      // 全是视频效果 → 这是一条「效果链」，它作用在下层画面上，链内自下而上叠加；
      // 只要里面有一段能出画面的素材，它就是一个独立画面层。
      const isEffectChain = inside.every(
        (clip) => project.assets.find((item) => item.id === clip.assetId)?.kind === 'effect'
      )
      // 动效 / 贴纸自带的声音（clip.sound）也算有声音，和 compound.ts 的推导一致
      const hasAudio = isEffectChain ? false : inside.some((clip) => clip.hasAudio || Boolean(clip.sound?.path))
      const childName = isEffectChain
        ? `效果链 ${project.timelines.filter((item) => item.isCompound).length + 1}`
        : `复合片段 ${project.timelines.filter((item) => item.isCompound).length + 1}`
      const child = syncTimelineTracks({
        id: childId,
        name: childName,
        tracks: childTracks,
        clips: childClips,
        isCompound: true,
        parentClipId: compoundClipId
      })

      // 复合片段落在哪条轨：优先打包片段里最上面的视频轨，占用了就换一条空的，都不空就新开一条
      const rangeFree = (trackId: string): boolean =>
        !remaining.some(
          (clip) => clip.trackId === trackId && clip.startFrame < end && clipEndFrame(clip) > start
        )
      const videoTracks = timeline.tracks.filter(
        (track) => (track.kind === 'video' || track.kind === 'mixed') && !track.locked
      )
      let parentTracks = timeline.tracks
      // 效果链不占轨道空间（和单个效果条一样能压在画面上），直接留在原来最上面那条效果轨；
      // 独立画面层要找一条这段时间没人用的轨道，避免和别的画面重叠。
      let hostTrackId = isEffectChain
        ? videoTracks.find((track) => usedTrackIds.has(track.id))?.id ?? videoTracks[0]?.id
        : videoTracks.find((track) => usedTrackIds.has(track.id) && rangeFree(track.id))?.id ??
        videoTracks.find((track) => rangeFree(track.id))?.id
      if (!hostTrackId) {
        const inserted = insertTrackOfKind(parentTracks, 'video')
        parentTracks = inserted.tracks
        hostTrackId = inserted.track.id
      }

      const asset: Asset = {
        id: createId('asset'),
        path: compoundPath(childId),
        name: child.name,
        kind: 'compound',
        durationSec: length / Math.max(1, project.fps),
        durationFrames: length,
        width: project.width,
        height: project.height,
        hasAudio,
        compoundRole: isEffectChain ? 'effect' : 'composition'
      }
      const compoundClip: Clip = {
        id: compoundClipId,
        assetId: asset.id,
        trackId: hostTrackId,
        startFrame: start,
        inFrame: 0,
        outFrame: length,
        volume: 1,
        opacity: 1,
        hasVideo: true,
        hasAudio
      }
      const mappedParent = mapTimeline(project, timeline.id, (item) =>
        syncTimelineTracks({ ...item, tracks: parentTracks, clips: [...remaining, compoundClip] })
      )
      set({
        project: {
          ...mappedParent,
          assets: [...project.assets, asset],
          // 注意：必须用 mappedParent.timelines（含父时间线的片段改动），不能再拿原始 project.timelines
          timelines: [...mappedParent.timelines, child],
          // 建立后直接进入子时间线：工具栏会立刻出现「← 返回上级」，方便马上加效果
          activeTimelineId: child.id
        },
        playheads: { ...state.playheads, [child.id]: 0 },
        selectedClipId: null,
        selectedClipIds: [],
        playing: false,
        status: isEffectChain
          ? `已建立${child.name}（${inside.length} 个效果，自下而上依次作用在下层画面上）· 完成后点「← 返回上级」`
          : `已建立${child.name}（${inside.length} 个片段）· 在这里加效果，完成后点「← 返回上级」`
      })
      return {
        ok: true,
        message: `已建立${child.name}`,
        clipId: compoundClipId,
        timelineId: child.id,
        fromTimelineId: timeline.id
      }
    },
    dissolveCompound: (clipId) => {
      const state = get()
      const { project } = state
      const found = locateClip(project, clipId)
      if (!found) return { ok: false, message: '找不到该片段' }
      markHistory('解散复合片段')
      const host = found.clip
      const asset = project.assets.find((item) => item.id === host.assetId)
      const child = compoundChildOfClip(project, host)
      if (!asset || asset.kind !== 'compound' || !child) {
        return { ok: false, message: '这不是复合片段' }
      }
      if (isTrackLocked(project, host.trackId, found.timelineId)) {
        return { ok: false, message: '轨道已锁定' }
      }
      const parentTimeline = getTimeline(project, found.timelineId)
      const remaining = parentTimeline.clips.filter((clip) => clip.id !== host.id)
      // 宿主片段可能被裁剪/移动过：子时间线的 0 帧对应上级的 offset，超出宿主可见范围的内容按裁剪丢弃
      const offset = host.startFrame - host.inFrame
      const visibleStart = host.startFrame
      const visibleEnd = clipEndFrame(host)

      // 子时间线里新增的轨道、或者上级同名轨已经被占用的情况，都新开一条同类型轨道
      let tracks = parentTimeline.tracks
      const trackRemap = new Map<string, string>()
      const trackFree = (trackId: string): boolean =>
        !remaining.some(
          (clip) =>
            clip.trackId === trackId && clip.startFrame < visibleEnd && clipEndFrame(clip) > visibleStart
        )
      for (const track of child.tracks) {
        if (!child.clips.some((clip) => clip.trackId === track.id)) continue
        const existing = tracks.find((item) => item.id === track.id)
        if (existing && !existing.locked && trackFree(existing.id)) {
          trackRemap.set(track.id, existing.id)
          continue
        }
        const group = trackGroup(track.kind)
        const inserted = insertTrackOfKind(tracks, group === 'audio' ? 'audio' : group === 'subtitle' ? 'subtitle' : 'video')
        tracks = inserted.tracks
        trackRemap.set(track.id, inserted.track.id)
      }

      const idMap = new Map<string, string>()
      const restored: Clip[] = []
      for (const clip of child.clips) {
        const absStart = clip.startFrame + offset
        const absEnd = absStart + clipDurationFrames(clip)
        const from = Math.max(absStart, visibleStart)
        const to = Math.min(absEnd, visibleEnd)
        if (to <= from) continue
        const trimHead = from - absStart
        const span = to - from
        const nextId = createId('clip')
        idMap.set(clip.id, nextId)
        const next: Clip = {
          ...clip,
          id: nextId,
          trackId: trackRemap.get(clip.trackId) ?? clip.trackId,
          startFrame: from,
          paramTracks: shiftParamTracks(clip.paramTracks, trimHead, span),
          inFrame: clip.inFrame + trimHead,
          outFrame: clip.inFrame + trimHead + span
        }
        if (clip.markers?.length) {
          const markers = clip.markers
            .map((marker) => ({ ...marker, frame: marker.frame - trimHead }))
            .filter((marker) => marker.frame >= 0 && marker.frame < span)
          next.markers = markers.length ? markers : undefined
        }
        if (clip.volumeKeyframes?.length) {
          const keys = sliceVolumeKeyframes(clip,trimHead,span)
          next.volumeKeyframes = keys.length ? keys : undefined
        }
        restored.push(next)
      }
      // 片段 id 重新生成过：把分离音频的关联、嵌套复合片段的上级记录一起改指过来
      const rewired = restored.map((clip) =>
        clip.detachedFromClipId && idMap.has(clip.detachedFromClipId)
          ? { ...clip, detachedFromClipId: idMap.get(clip.detachedFromClipId) }
          : clip
      )

      const otherHosts = compoundHostClips(project, child.id).filter((item) => item.clip.id !== host.id)
      const dropChild = otherHosts.length === 0
      let next: Project = mapTimeline(project, found.timelineId, (item) =>
        syncTimelineTracks({ ...item, tracks, clips: [...remaining, ...rewired] })
      )
      next = {
        ...next,
        timelines: next.timelines.map((item) =>
          item.isCompound && item.parentClipId && idMap.has(item.parentClipId)
            ? { ...item, parentClipId: idMap.get(item.parentClipId) }
            : item
        )
      }
      if (dropChild) {
        next = {
          ...next,
          timelines: next.timelines.filter((item) => item.id !== child.id),
          assets: next.assets.filter((item) => item.id !== asset.id)
        }
      }
      if (next.activeTimelineId === child.id && dropChild) {
        next = { ...next, activeTimelineId: found.timelineId }
      }
      const playheads = { ...state.playheads }
      if (dropChild) delete playheads[child.id]
      set({
        project: next,
        playheads,
        selectedClipId: rewired[0]?.id ?? null,
        selectedClipIds: rewired.map((clip) => clip.id),
        status: `已解散${child.name}（放回 ${rewired.length} 个片段）`
      })
      return { ok: true, message: `已解散${child.name}`, timelineId: found.timelineId }
    },
    enterCompound: (clipId) => {
      // 进入子时间线只是换视图，不是编辑
      skipNextHistory()
      const state = get()
      const { project } = state
      const found = locateClip(project, clipId)
      if (!found) return { ok: false, message: '找不到该片段' }
      const child = compoundChildOfClip(project, found.clip)
      if (!child) return { ok: false, message: '这不是复合片段' }
      if (project.activeTimelineId === child.id) {
        return { ok: true, message: `已经在 ${child.name}`, timelineId: child.id }
      }
      const from = getTimeline(project, found.timelineId)
      set({
        project: { ...project, activeTimelineId: child.id },
        playheads: { ...state.playheads, [child.id]: state.playheads[child.id] ?? 0 },
        selectedClipId: null,
        selectedClipIds: [],
        playing: false,
        status: `已进入${child.name} · 编辑完点「← 返回上级」回到 ${from.name}`
      })
      return {
        ok: true,
        message: `已进入${child.name}`,
        timelineId: child.id,
        fromTimelineId: found.timelineId
      }
    },
    exitCompound: () => {
      const { project } = get()
      const timeline = getTimeline(project)
      if (!timeline.isCompound) {
        set({ status: '已经在最外层时间线' })
        return { ok: false, message: '已经在最外层时间线' }
      }
      const parent = compoundParentOf(project, timeline.id)
      if (!parent) {
        set({ status: '找不到上级时间线（复合片段可能已被删除）' })
        return { ok: false, message: '找不到上级时间线' }
      }
      // 子时间线内容改过 → 回写复合素材的时长/音频标记，并顺延没裁剪过的宿主片段
      const synced = syncCompoundAsset(project, timeline.id)
      /**
       * 和 enterCompound 对称：单纯换视图不占一步撤销。
       * 原来返回上级一律记一步而进入不记 —— 撤销一次「返回」会重新钻进子时间线，而「进入」本身撤销不了。
       * 只有回写真的改了数据（时长 / 声音 / 宿主片段）才记一步，撤销时连同换视图一起回到返回之前。
       */
      if (synced === project) skipNextHistory()
      else markHistory('返回上级时间线（同步复合片段）')
      set({
        project: { ...synced, activeTimelineId: parent.timeline.id },
        selectedClipId: parent.clip.id,
        selectedClipIds: [parent.clip.id],
        playing: false,
        status: `已返回 ${parent.timeline.name}`
      })
      return {
        ok: true,
        message: `已返回 ${parent.timeline.name}`,
        clipId: parent.clip.id,
        timelineId: parent.timeline.id,
        fromTimelineId: timeline.id
      }
    },
    freezeFrameAtPlayhead: (clipId) => {
      const state = get()
      const { project } = state
      // 定格是「分割 → 抽帧落盘 → 建素材插入」三步，中间跨 await，
      // 所以用手动配对的分组（historyStep 的微任务会在第一个 await 前就关组）
      const targetId = clipId ?? state.selectedClipId
      if (!targetId) {
        storeNoop('editor', 'freezeFrame', '没有指定也没有选中片段')
        state.setStatus('先选中一个视频片段')
        return
      }
      const found = locateClip(project, targetId)
      if (!found) return
      const asset = project.assets.find((item) => item.id === found.clip.assetId)
      if (!asset || asset.kind !== 'video') {
        storeNoop('editor', 'freezeFrame', '片段不是视频', {
          clipId: targetId,
          assetId: found.clip.assetId,
          素材类型: asset?.kind ?? '(找不到素材)'
        })
        state.setStatus('只有视频片段可以做画面定格')
        return
      }
      const fps = Math.max(1, project.fps)
      const pf = playheadOf(state)
      const clip = found.clip
      const end = clipEndFrame(clip)
      if (pf <= clip.startFrame + 1 || pf >= end - 1) {
        storeNoop('editor', 'freezeFrame', '播放头不在片段中间', {
          clipId: targetId,
          播放头: pf,
          片段起点: clip.startFrame,
          片段终点: end
        })
        state.setStatus('把播放头放在片段中间再定格')
        return
      }
      storeAction('editor', 'freezeFrame', {
        clipId: targetId,
        assetId: asset.id,
        播放头: pf,
        源时间秒: Number(((clip.inFrame + (pf - clip.startFrame)) / fps).toFixed(3))
      })
      const srcSec = (clip.inFrame + (pf - clip.startFrame)) / fps
      // 与图像素材的默认时长保持一致（工程里图像默认 5 秒）
      const freezeFrames = Math.max(1, Math.round(fps * 5))
      state.setBusy(true)
      // 分割 + 插入定格是两次 set，开一组让它们合成一步撤销。
      // 组在 finally 里关，异常路径也不会漏（漏了会让后面所有编辑都并进这一步）
      beginHistoryGroup('画面定格')
      void (async () => {
        try {
          const frame = await window.desktop.extractFrames({
            assetId: asset.id,
            /**
             * 定格取帧必须读原始文件,不能用代理。
             *
             * 这一帧会被存成图片素材插进时间线,是**成品的一部分**,而不是预览辅助:
             * 用 540p 的代理抽出来,成品里这段定格会明显比前后的画面糊一档。
             * 而且下面的 `stillAsset` 登记的 width/height 抄的是原素材的值,
             * 用代理的话元数据和实际文件还会对不上。
             */
            filePath: asset.path,
            timestampsSec: [srcSec]
          })
          const first = frame.frames?.[0]
          if (!frame.ok || !first?.base64) {
            state.setStatus(frame.message || '取帧失败')
            return
          }
          const saved = await window.desktop.saveFrame({
            dataBase64: first.base64,
            name: '定格-' + asset.name,
            projectDir: projectDirFromFile(get().projectFilePath)
          })
          if (!saved.ok) {
            state.setStatus(saved.message)
            return
          }
          // 先按播放头分割（右侧成为独立片段）
          get().splitSelected()
          const now = get().project
          const timelineNow = getTimeline(now, found.timelineId)
          const stillAsset: Asset = {
            id: createId('asset'),
            path: saved.path,
            name: '定格 ' + asset.name,
            kind: 'image',
            durationSec: freezeFrames / fps,
            durationFrames: freezeFrames,
            width: asset.width,
            height: asset.height,
            hasAudio: false
          }
          const shifted = timelineNow.clips.map((item) =>
            item.trackId === clip.trackId && item.startFrame >= pf
              ? { ...item, startFrame: item.startFrame + freezeFrames }
              : item
          )
          const stillClip: Clip = {
            id: createId('clip'),
            assetId: stillAsset.id,
            trackId: clip.trackId,
            startFrame: pf,
            inFrame: 0,
            outFrame: freezeFrames,
            volume: 1,
            opacity: 1,
            hasVideo: true,
            hasAudio: false
          }
          set({
            project: {
              ...mapTimeline(now, found.timelineId, (timeline) => ({
                ...timeline,
                clips: [...shifted, stillClip]
              })),
              assets: [...now.assets, stillAsset]
            },
            selectedClipId: stillClip.id,
            selectedClipIds: [stillClip.id],
            busy: false,
            status: '已在播放头插入 ' + (freezeFrames / fps).toFixed(1) + ' 秒定格画面'
          })
        } catch (error) {
          // 定格走的是「抽帧 → 存文件 → 建素材」三步 IPC，任一步失败都在这里收口
          storeFail('editor', 'freezeFrame', error, { clipId: targetId, assetId: asset.id })
          set({
            busy: false,
            status: error instanceof Error ? error.message : '画面定格失败'
          })
        } finally {
          endHistoryGroup()
        }
      })()
    },
    newProject: () => {
      // 新建会丢掉当前所有编辑，记下丢了多大的工程 —— 误触时能确认损失
      // 空工程没有任何帧号要重算、也没有取景要复查，所以新建时直接采纳
      // 「设置 → 项目」里的默认帧率与默认画幅
      const { defaultFps, defaultWidth, defaultHeight } = useSettings.getState().timeline
      storeAction('editor', 'newProject', {
        被替换的工程: projectShape(get().project),
        新工程帧率: defaultFps,
        新工程画幅: `${defaultWidth}×${defaultHeight}`
      })
      const project = createEmptyProject('未命名工程', defaultFps, defaultWidth, defaultHeight)
      resetHistory('新建工程')
      // 和 setProject 同理：总线跨工程存活，不清就会把旧工程的播放头带进来
      resetPlayheadBus()
      set((state) => ({
        project,
        projectEpoch: state.projectEpoch + 1,
        busy: false,
        selectedClipIds: [],
        selectedTransition: null,
        selectedGap: null,
        focusedParamTrack: null,
        playheads: emptyPlayheads(project),
        selectedClipId: null,
        selectedTrackId: null,
        selectedAssetId: null,
        playing: false,
        projectFilePath: null,
        mattingPrompt: null,
        // 同 setProject：新工程里旧快照的 assetId 都不存在了
        clipboard: null,
        libraryFolderId: null,
        status: '已新建工程'
      }))
    }
  }
})

/** 试剪期间界面看到的状态：工程和选中取真实这一侧，其余（播放、状态栏…）照常（按两边的引用缓存，selector 拿到的值才稳定） */
const SIDE_KEYS = ['project', 'selectedClipId', 'selectedClipIds', 'selectedTrackId', 'selectedAssetId', 'selectedTransition', 'selectedGap', 'focusedParamTrack'] as const
let shown: { live: EditorState; side: EditorState; view: EditorState } | null = null
function displayState(): EditorState {
  const live = editorStore.getState()
  const side = realSide?.state
  if (!side) return live
  if (shown && shown.live === live && shown.side === side) return shown.view
  const view = { ...live } as Record<string, unknown>
  for (const key of SIDE_KEYS) view[key] = side[key]
  shown = { live, side, view: view as unknown as EditorState }
  return shown.view
}
/**
 * 试剪期间用户的一次写入：工程和选中只写真实这一侧（换回时整份写回 store），播放头两边都写（拖播放头马上看得到），
 * 其余界面状态（缩放、滚动、面板开关…）照常写进 store。返回要写进 store 的那部分（空对象也写：让订阅的组件重读一次）。
 */
function userPatch(side: RealSide, patch: Partial<EditorState>): Partial<EditorState> {
  const mine: Record<string, unknown> = {}
  const rest: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(patch)) {
    if ((SIDE_KEYS as readonly string[]).includes(key)) mine[key] = value
    else rest[key] = value
    if (key === 'playheads') mine[key] = value
  }
  // 用户改了真实这一侧的工程：记进真实的撤销栈（撤销 / 重做本身走 applying，不会再记）
  const before = 'project' in mine && mine.project !== side.state.project ? historySnapshotOf(displayState()) : null
  side.state = { ...side.state, ...(mine as Partial<EditorState>) }
  if (before) recordRealSideEdit(before)
  return rest as Partial<EditorState>
}
const displayApi: StoreApi<EditorState> = {
  getState: displayState,
  getInitialState: editorStore.getInitialState,
  setState: editorStore.setState,
  subscribe: editorStore.subscribe
}
function useEditorHook(): EditorState
function useEditorHook<U>(selector: (state: EditorState) => U): U
function useEditorHook<U>(selector?: (state: EditorState) => U): U | EditorState {
  return useStore(displayApi, (selector ?? ((state: EditorState) => state)) as (state: EditorState) => U | EditorState)
}
/**
 * 编辑器 store。组件里 useEditor(selector) 读的是界面该看到的状态（试剪期间是真实这一侧，见 beginPreEditRealSide）；
 * getState / setState 平时就是 store 本身，试剪期间在处理用户输入时改成真实这一侧。
 */
export const useEditor = Object.assign(useEditorHook, {
  getState: (): EditorState => (userSide() ? displayState() : editorStore.getState()),
  getInitialState: editorStore.getInitialState,
  setState: ((partial: Parameters<typeof editorStore.setState>[0], replace?: boolean) => {
    const side = userSide()
    if (!side) {
      editorStore.setState(partial as never, replace as never)
      return
    }
    const patch = typeof partial === 'function' ? partial(displayState()) : partial
    editorStore.setState(userPatch(side, patch))
  }) as typeof editorStore.setState,
  subscribe: editorStore.subscribe
}) as typeof editorStore

export const visibleEditorState = (): EditorState => displayState()

// 编辑命令保存的函数引用携带调用时的工程代次和停止信号，迟到的回写不落到新工程。
export function editorStateFor(target?: ToolSession, state = useEditor.getState()): EditorState {
  const view = targetView(state, target)
  if (!target) return view
  return new Proxy(view, {
    get(object, key) {
      const value = Reflect.get(object, key)
      if (typeof value !== 'function') return value
      return (...args: unknown[]) => {
        targetView(useEditor.getState(), target)
        return insideTarget(target, () => Reflect.apply(value, object, args))
      }
    }
  })
}

export function setEditorFor(target: ToolSession | undefined, partial: Partial<EditorState> | ((state: EditorState) => Partial<EditorState>)): void {
  if (!target) useEditor.setState(partial as never)
  else useEditor.setState(targetPatch(useEditor.getState(), target, partial))
}

export const toolEditor = {
  getState: (): EditorState => editorStateFor(toolSession()),
  setState: ((partial) => setEditorFor(toolSession(), partial)) as typeof useEditor.setState,
  subscribe: useEditor.subscribe,
  getInitialState: useEditor.getInitialState
}

/**
 * 后台回写素材上的派生数据（代理路径、转写、镜头、素材理解）时，把同样的补丁打进历史里的每份快照。
 * patchOf 返回 null = 这个素材在这份快照里不用改（没有这个素材 / 已经是这个值）。
 */
export function rebaseAssetsInHistory(reason: string, patchOf: (asset: Asset) => Partial<Asset> | null): void {
  rebaseHistory(reason, (project) => {
    let changed = false
    const assets = project.assets.map((asset) => {
      const patch = patchOf(asset)
      if (!patch) return asset
      changed = true
      return { ...asset, ...patch }
    })
    return changed ? { ...project, assets } : project
  })
}

function historySnapshotOf(state: EditorState): HistorySnapshot {
  return {
    project: state.project,
    playheads: state.playheads,
    selectedClipId: state.selectedClipId,
    selectedClipIds: state.selectedClipIds,
    selectedTrackId: state.selectedTrackId,
    selectedAssetId: state.selectedAssetId,
    selectedTransition: state.selectedTransition,
    focusedParamTrack: state.focusedParamTrack
  }
}

/**
 * 把撤销/重做接到 store 上。
 *
 * 用 subscribe 而不是包 `set`：subscribe 在**变更之后**触发并同时给到 prev 与 next，
 * prev 就是我们要压栈的「变更前快照」，一行判断就能覆盖所有改了工程的路径
 * （包括画布 / 音乐 / 分镜子 store 和 AI 工具绕过 action 面直接调过来的）。
 *
 * 恢复时用 `useEditor.setState` 而不是 `setProject`：后者会重新跑一遍 zod 校验
 * （几千个片段时不便宜）、还会把播放头和选中清零 —— 那恰恰是我们要一起回滚的东西。
 */
installHistory({
  snapshot: () => historySnapshotOf(useEditor.getState()),
  apply: (snapshot) => {
    const live = useEditor.getState()
    /**
     * 不在快照里、但记着工程里 id 的界面状态：撤销 / 重做之后可能指向已经不存在的东西。
     * - 素材页当前文件夹：撤销「新建文件夹」后还停在那个文件夹里，素材页一片空白、新导入的素材落进幽灵目录；
     * - 时间线上选中的空隙：撤销移动 / 删除后那段空隙已经不是那个样子，按 Del「删除空隙」会删错地方；
     * - 涂鸦授权的片段：片段被撤销掉之后画笔还认着它。
     */
    const folderAlive = !live.libraryFolderId || (snapshot.project.folders ?? []).some((folder) => folder.id === live.libraryFolderId)
    const doodleAlive = !live.doodleDrawClipId || Boolean(locateClip(snapshot.project, live.doodleDrawClipId))
    if (!folderAlive || !doodleAlive || live.selectedGap) {
      previewLog.debug('history', '撤销 / 重做后清理悬空的界面选中', {
        文件夹: folderAlive ? undefined : live.libraryFolderId,
        涂鸦片段: doodleAlive ? undefined : live.doodleDrawClipId,
        空隙: live.selectedGap ? '清掉' : undefined
      })
    }
    useEditor.setState({
      ...(folderAlive ? {} : { libraryFolderId: null }),
      ...(doodleAlive ? {} : { doodleDrawClipId: null }),
      selectedGap: null,
      project: snapshot.project,
      playheads: snapshot.playheads,
      selectedClipId: snapshot.selectedClipId,
      selectedClipIds: snapshot.selectedClipIds,
      selectedTrackId: snapshot.selectedTrackId,
      selectedAssetId: snapshot.selectedAssetId,
      /**
       * 转场选中和参数轨道焦点也要回滚。
       *
       * 它们记的都是 id（转场记 `{clipId, edge}`，焦点记 `{clipId, key}`），
       * 撤销掉对应的片段/转场/关键帧轨道之后，这两个引用就悬空了：属性面板还显示着
       * 参数但改不到任何东西，按 Del 删的是一条幽灵，关键帧曲线是一条拖不动的空线。
       *
       * 这里用 `setState` 而不是 store 的 `set` 包装，所以不会被「设片段选中就清转场
       * 选中」那条规则干扰 —— 快照里两者本来就是互斥且自洽的。
       */
      selectedTransition: snapshot.selectedTransition as EditorState['selectedTransition'],
      focusedParamTrack: snapshot.focusedParamTrack,
      // 撤销时停下播放：时间线结构可能整片变了，继续播会在错位的位置上取帧
      playing: false,
      mattingPrompt: null
      // 剪贴板刻意留着：撤销了粘贴还想再粘一次是常见操作
    })
    // 播放头是命令式绘制的（不走 React 重渲染），回滚后必须主动广播一次
    for (const [id, frame] of Object.entries(snapshot.playheads)) publishPlayhead(id, frame)
  },
  onProjectChange: (listener) =>
    useEditor.subscribe((state, prev) => {
      if (state.project === prev.project) return
      listener(historySnapshotOf(prev))
    })
})
