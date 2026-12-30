import { TRACK_SCROLL_STEP, trackAtOffset, trackOffsets, trackWindow } from '../lib/trackWindow'
import {
  canDetachClipAudio,
  canRelinkClipAudio,
  canRemoveTrack,
  clipDurationFrames,
  clipEndFrame,
  compoundParentOf,
  getTimeline,
  clipHiddenByTrackFx,
  isEffectChainAsset,
  trackGapSpans,
  trackLaneHeight,
  visualTrackKind,
  type Clip,
  type Project,
  type Timeline as TimelineModel,
  type TrackGapSpan,
  type TransitionAlign
} from '@kb/project-schema'
import { getTimelineDurationFrames, speedWindowsForTimeline } from '@kb/composition-graph'
import {
  LIVE_LIP_ID,
  listAttachedTransitions,
  transitionAssetById,
  transitionCapacityFrames,
  type AttachedTransition,
  type TransitionSlot
} from '@kb/preview-engine'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type UIEvent
} from 'react'
import { formatTimecode } from '../lib/time'
import { clampTimelineZoom, TIMELINE_ZOOM_MAX, TIMELINE_ZOOM_SLIDER_MIN } from '../lib/timelineZoom'
import { createTextThrottle, livePlayhead, publishPlayhead, subscribePlayheadPaint } from '../lib/playheadBus'
import {
  droppedFilePaths,
  readAssetId,
  readAssetRangeDrag,
  readEffectId,
  readExternalDrag,
  readLibraryDrag,
  readMotionId,
  readSfxId,
  readStickerId,
  readTransitionId
} from '../lib/dnd'
import { ensureExternalAssets } from '../lib/externalAssets'
import { historyGroup } from '../lib/history'
import { findSfxEntry, placeSfx } from '../lib/sfxPlace'
import { relinkSelectedAudioOrSound, unlinkSelectedAudioOrSound } from '../lib/motionSound'
import { fitMusicClip, restoreMusicFit } from '../lib/musicFit'
import { useSfx } from '../store/sfxStore'
import { captureImportTarget, ingestImported } from '../lib/ingestMedia'
import { isSubtitleFileAsset, placeSubtitleFile } from '../lib/subtitleFile'
import { isSynthesizedAsset, machineCutClip, synthesizedSkipMessage } from '../lib/machineCut'
import { collectSnapFrames, snapClipPlacement, snapFrame, snapThresholdFrames } from '../lib/timelineSnap'
import {
  createCompoundHere,
  dissolveCompoundClip,
  enterCompoundClip,
  exitCompoundTimeline,
  openCompoundClip
} from '../lib/timelineNav'
import { createEmptyScene3d, createScene3dFromSelection, isScene3dClip, openScene3dForClip } from '../lib/scene3dActions'
import { experimentalOffMessage, useExperimental } from '../lib/experimental'
import { clipProgressIsLengthBased, playheadOf, splitJoinNeighbors, useEditor, type TimelineTool } from '../store'
import { useShortcuts } from '../store/shortcutStore'
import { withShortcut } from '../lib/shortcuts/dispatcher'
import type { KeyOverrides } from '../lib/shortcuts/commands'
import { onTimelineCommand, type TimelineCommand } from '../lib/timelineCommands'
import { useFloatingMenu } from '../lib/floatingMenu'
import { sendCompositeFrameToChat } from '../lib/chatAttach'
import { useSettings } from '../store/settingsStore'
import { uiFail, uiThrottled } from '../lib/uiLog'
import { Ruler } from './Ruler'
import { TrackHead } from './TrackHead'
import { AudioClipLayers, volumeKeyframeAt } from './AudioClipLayers'
import { ClipThumbLayer } from './ClipThumbLayer'
import { BeatDetectDialog } from './BeatDetectDialog'
import { LipSyncDialog } from './LipSyncDialog'
import { SmartPauseDialog } from './SmartPauseDialog'
import { ColorInput } from './ColorInput'
import { toggleNarrationPanel, useNarration } from '../lib/narration'

/** 工具栏上的「机剪气口」按钮：先不显示（功能代码保留） */
const SHOW_MACHINE_CUT_BUTTON = false as boolean
const MARKER_COLORS = ['#fe2c55', '#ff9f0a', '#ffe14a', '#34d399', '#25f4ee', '#60a5fa', '#a78bfa', '#f472b6', '#ffffff']

/** 工具按钮的悬停说明：「选择：拖片段移动…」→「选择（V）：拖片段移动…」，键位跟着改键走 */
function toolTitle(hint: string, tool: TimelineTool, overrides: KeyOverrides): string {
  const cut = hint.indexOf('：')
  if (cut < 0) return withShortcut(hint, `tool.${tool}`, overrides)
  return withShortcut(hint.slice(0, cut), `tool.${tool}`, overrides) + hint.slice(cut)
}

/**
 * 缩放范围只认 lib/timelineZoom.ts（store 的 setPixelsPerFrame 也按它夹）。
 * 以前这里写 0.02、store 夹 0.2：滑块拖到最左被夹回、受控滑块弹回三分之一处，
 * 「适应时间线」算出来的值也被夹住，长时间线铺不满一屏。
 */
const ZOOM_MAX = TIMELINE_ZOOM_MAX

/**
 * 时间线工具栏上的工具。命名和职责对齐常规剪辑软件（参照 kdenlive 的工具栏）。
 *
 * 为什么要做成「工具」而不是一排按钮：剃刀、涟漪、滚动、滑移、滑动改的是**拖动的含义**，
 * 同一个手势（拖片段、拖片段两端）在不同工具下要做完全不同的事，没法用「点一下执行一次」
 * 的按钮表达 —— 那正是原来那个「分割」按钮的问题：它只是在播放头处反复切，
 * 而剃刀要的是「切在我指的地方」。
 *
 * 涟漪 / 滚动 / 滑动都只对**占轨道空间**的片段成立（它们的语义建立在「同轨首尾相接」之上），
 * 落到效果 / 贴纸 / 动效上时 store 会各自给出说明并拒绝 —— 见 clipOccupiesTrack。
 */
const TOOL_DEFS: Array<{
  key: TimelineTool
  /** 工具栏上的 aria-label / 提示标题 */
  label: string
  /** 鼠标悬停说明「名字：怎么用 + 会改变什么」。键位不写死在这里，显示时从命令目录现取（见 toolTitle） */
  hint: string
  icon: ReactNode
}> = [
    {
      key: 'select',
      label: '选择工具',
      hint: '选择：拖片段移动，拖两端裁剪，空白处框选',
      icon: (
        <path
          d="M4 2.5 12.5 8.6 8.6 9.2 10.4 13 8.8 13.7 7 9.9 4 12.3Z"
          fill="currentColor"
          stroke="none"
        />
      )
    },
    {
      key: 'razor',
      label: '剃刀工具',
      hint: '剃刀：光标处有分割参考线，点片段就在那儿切一刀；Shift+点 = 切开所有轨道',
      icon: (
        <>
          <path d="M2.5 4.5h7.5l3 3.5-3 3.5H2.5Z" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M6 2v12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeDasharray="2 1.6" />
        </>
      )
    },
    {
      key: 'ripple',
      label: '涟漪剪辑工具',
      hint: '涟漪：拖片段两端改长度，同轨后面的片段整体跟着走，不留空隙（时间线总长会变）',
      icon: (
        <>
          <rect x="2" y="5" width="5.5" height="6" rx="1" fill="currentColor" stroke="none" />
          <rect x="9.5" y="5" width="4.5" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <path d="M8.2 8h3.6m0 0-1.3-1.3M11.8 8l-1.3 1.3" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
        </>
      )
    },
    {
      key: 'roll',
      label: '滚动剪辑工具',
      hint: '滚动：拖两段紧贴的剪切点，一段的出点和另一段的入点同时走，两段总长不变',
      icon: (
        <>
          <path d="M8 2v12" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M6.4 5.6 4 8l2.4 2.4M9.6 5.6 12 8l-2.4 2.4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )
    },
    {
      key: 'slip',
      label: '滑移工具',
      hint: '滑移：拖片段里的内容，换「露出素材的哪一段」，片段位置和长度都不变',
      icon: (
        <>
          <rect x="2.5" y="4.5" width="11" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M5 8h6m0 0-1.5-1.5M11 8 9.5 9.5M5 8l1.5-1.5M5 8l1.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )
    },
    {
      key: 'slide',
      label: '滑动工具',
      hint: '滑动：拖片段换位置，前后邻居的出/入点跟着补偿，这几段的总长不变（和滑移互补）',
      icon: (
        <>
          {/* 两侧是被挤压/拉长的邻居，中间实心那块是被拖动的片段 */}
          <path d="M2 4.5v7M14 4.5v7" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <rect x="5.5" y="5" width="5" height="6" rx="1" fill="currentColor" stroke="none" />
          <path d="M3.2 8h1.6m0 0L3.9 6.9M4.8 8 3.9 9.1M12.8 8h-1.6m0 0 .9-1.1M11.2 8l.9 1.1" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
        </>
      )
    },
    {
      key: 'spacer',
      label: '整体推动工具',
      hint: '整体推动：按下位置之后的所有片段整体推开或拉回；按住 Ctrl 只推当前轨道',
      icon: (
        <>
          <path d="M3 2.5v11" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <rect x="8.5" y="5" width="5.5" height="6" rx="1" fill="currentColor" stroke="none" />
          <path d="M4.6 8h3.2m0 0L6.5 6.7M7.8 8 6.5 9.3" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
        </>
      )
    }
  ]

/**
 * 横向滚动位置写回 store 的节流间隔（ms）。
 *
 * timelineScrollX 是跨面板共享的响应式状态（关键帧窗口靠它和时间线对齐），写一次就会让
 * 整条时间线重渲染一遍。播放头连续跟随时滚动位置每帧都在动，逐帧写 store 等于把「播放头
 * 不进 React 状态」这件事白做了。所以标尺/轨头在 onLaneScroll 里即时命令式对齐，store 只
 * 按 ~20Hz 跟上，停下来时补一次收尾值。
 */
const SCROLL_PUSH_MS = 50
/**
 * 播放中（时间线跟着播放头连续滚动）写回 store 的间隔。
 *
 * 20Hz 意味着播放时整条时间线每秒重渲染 20 次（所有片段、胶片条、波形层的 vdom），
 * 正好和预览的合成抢主线程。播放时标尺 / 轨头照样在滚动事件里即时对齐，store 里的值
 * 只给关键帧窗口对齐时间轴、给标尺决定刻度范围用：4Hz 足够，标尺的 overscan（320px）
 * 兜得住这 250ms 的滞后（最高缩放下播放头每秒走几百像素）。停下来时照样补一次收尾值。
 */
const SCROLL_PUSH_PLAYING_MS = 250
/** 标尺刻度左右各多画这么宽：兜住 store 里 scrollX 的那点滞后，避免跟随时边缘缺刻度 */
const RULER_OVERSCAN = 320
/** 片段数到这么多才做横向虚拟化（见 Timeline 里的 cullFrames） */
const TIMELINE_CULL_MIN_CLIPS = 150
/** 虚拟化时可视区左右各多画几个可视宽度 */
const TIMELINE_CULL_OVERSCAN = 1.5
/**
 * 拖播放头时写回 store 的间隔（ms）。
 *
 * 拖动时播放头的显示（标尺五边形、竖线、时间码）和预览出图走的都是播放头总线，
 * 每一次 pointermove 都即时广播；store 只给那些要读「当前帧」的面板（属性、关键帧）
 * 按 10Hz 跟上，松手时补一次精确值。原来每个 pointermove 都写 store，于是每个 pointermove
 * 都是一轮订阅了播放头的面板重渲染。
 */
const SCRUB_COMMIT_MS = 100

/**
 * 拖动时指针进入可视区两侧这么宽的范围就开始自动滚动。
 * 取 28px：比片段裁剪把手（8px）宽不少，但又不会让"想把播放头放在靠右位置"变成一直在爬。
 */
const EDGE_ZONE = 28
/** 边缘自动滚动的速度上限（px/帧） */
const EDGE_SPEED_MAX = 30

/** 音频属性的时间线摘要：只列非默认项，避免每条片段都堆字 */
function audioSummary(clip: Clip): string {
  const audio = clip.audio
  if (!audio) return ''
  const parts: string[] = []
  const speed = audio.speed ?? 1
  const pitch = audio.pitch ?? 0
  const pan = audio.pan ?? 0
  if (Math.abs(speed - 1) > 0.005) parts.push(`${speed.toFixed(2).replace(/\.?0+$/, '')}x`)
  if (pitch !== 0) parts.push(`${pitch > 0 ? '+' : ''}${pitch}♯`)
  if (Math.abs(pan) >= 0.02) parts.push(`${pan < 0 ? '左' : '右'}${Math.round(Math.abs(pan) * 100)}%`)
  if ((audio.fadeInFrames ?? 0) > 0 || (audio.fadeOutFrames ?? 0) > 0) parts.push('淡')
  return parts.join(' ')
}

/**
 * 滑块 0~1000 ↔ 缩放（对数映射）。`floor` 是滑块最左端对应的缩放：
 * 平时是 TIMELINE_ZOOM_SLIDER_MIN；时间线长到「适应缩放」比它还小时就是适应缩放，
 * 保证滑块拖到最左一定能看到全部片段。
 */
function zoomToSlider(px: number, floor: number): number {
  const span = Math.log(ZOOM_MAX / floor)
  if (!(span > 0)) return 0
  return Math.min(1000, Math.max(0, (Math.log(Math.max(floor, px) / floor) / span) * 1000))
}

function sliderToZoom(value: number, floor: number): number {
  return floor * (ZOOM_MAX / floor) ** (Math.min(1000, Math.max(0, value)) / 1000)
}

function ZoomIcon({ plus }: { plus?: boolean }) {
  return (
    <svg className="tl-zoom-icon" viewBox="0 0 16 16" aria-hidden>
      <circle cx="7" cy="7" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10.2 10.2 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M5 7h4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      {plus ? <path d="M7 5v4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /> : null}
    </svg>
  )
}

/**
 * 播放头竖线。
 *
 * 这是「预览流畅度」改造的关键一环：位置**不走 React 状态**，而是订阅播放头总线后
 * 直接改 `transform: translate3d()`。
 *
 * 为什么不能继续用 `left`：改 left 会让浏览器重新计算布局（回流），整条时间线上
 * 所有轨道和片段都要重排；改 transform 只走合成器（GPU），完全不碰布局。
 * 播放时这个差别就是「流畅」和「卡」。
 *
 * 更新频率由 subscribePlayheadPaint 合并到每个动画帧最多一次。
 */
function PlayheadLayer({
  timelineId,
  pixelsPerFrame,
  className,
  style,
  children
}: {
  timelineId: string
  pixelsPerFrame: number
  className?: string
  style?: CSSProperties
  children?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  // 用 ref 携带最新的缩放比例，订阅只建立一次，避免缩放时反复解绑重绑
  const ppfRef = useRef(pixelsPerFrame)
  ppfRef.current = pixelsPerFrame
  const idRef = useRef(timelineId)
  idRef.current = timelineId

  useEffect(() => {
    return subscribePlayheadPaint(
      () => idRef.current,
      (frame) => {
        const el = ref.current
        if (el) el.style.transform = `translate3d(${frame * ppfRef.current}px,0,0)`
      }
    )
  }, [])

  // 缩放/切时间线时帧号没变但像素位置变了，要补画一次。
  // 总线里可能还没有这条时间线的记录（面板显示的不是当前活动时间线、或者刚打开工程还没播过），
  // 这时必须回落到 store 里的帧号，否则播放头会画在 0 上，和时间码、预览对不上。
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const frame = livePlayhead(timelineId, playheadOf(useEditor.getState(), timelineId))
    el.style.transform = `translate3d(${frame * pixelsPerFrame}px,0,0)`
  }, [pixelsPerFrame, timelineId])

  return (
    <div
      ref={ref}
      className={className ? `playhead ${className}` : 'playhead'}
      style={{ left: 0, willChange: 'transform', ...style }}
    >
      {children}
    </div>
  )
}

/**
 * 复合片段的层级路径：顶层时间线 › 复合片段 › …
 * 最后一项就是当前正在编辑的时间线。
 */
function timelineTrail(project: Project, timeline: TimelineModel): TimelineModel[] {
  const trail: TimelineModel[] = [timeline]
  const seen = new Set<string>([timeline.id])
  let current = timeline
  while (current.isCompound) {
    const parent = compoundParentOf(project, current.id)
    if (!parent || seen.has(parent.timeline.id)) break
    trail.unshift(parent.timeline)
    seen.add(parent.timeline.id)
    current = parent.timeline
  }
  return trail
}

export function Timeline({ timelineId }: { timelineId?: string }) {
  /**
   * 转场条上的名字（transitionAssetById）对插件转场查的是模块级注册表：插件装载完 / 启用 / 停用之后要跟着刷新，
   * 插件重载会敲 customAssetsRev。原来靠 App 跟着插件菜单变化重画停靠区顺带刷新。
   */
  const project = useEditor((s) => s.project)
  const epoch = useEditor((s) => s.projectEpoch)
  const timeline = project.timelines.find(t => t.id === (timelineId ?? project.activeTimelineId))
  // An obsolete tab cannot render, handle input or drop media on a different
  // timeline while the dock is being rebound after a project switch.
  if (!timeline) return null
  return <TimelineView key={epoch+'-'+timeline.id} project={project} timeline={timeline} epoch={epoch}/>
}

function TimelineView({project,timeline,epoch}: { project: Project; timeline:TimelineModel; epoch:number }) {
  useEditor((s) => s.customAssetsRev)
  const selectedClipId = useEditor((s) => s.selectedClipId)
  const selectedTrackId = useEditor((s) => s.selectedTrackId)
  const pixelsPerFrame = useEditor((s) => s.pixelsPerFrame)
  const setPlayhead = useEditor((s) => s.setPlayhead)
  const setPlaying = useEditor((s) => s.setPlaying)
  const setScrubbing = useEditor((s) => s.setScrubbing)
  const setPixelsPerFrame = useEditor((s) => s.setPixelsPerFrame)
  // 导出按钮在导出/导入进行中要禁用，避免重复触发
  const busy = useEditor((s) => s.busy)
  const addTrack = useEditor((s) => s.addTrack)
  const ensureTracks = useEditor((s) => s.ensureTracks)
  const setActiveTimeline = useEditor((s) => s.setActiveTimeline)
  const selectClip = useEditor((s) => s.selectClip)
  const selectedClipIds = useEditor((s) => s.selectedClipIds)
  const selectClips = useEditor((s) => s.selectClips)
  const toggleClipSelection = useEditor((s) => s.toggleClipSelection)
  const selectTrack = useEditor((s) => s.selectTrack)
  const toggleTrack = useEditor((s) => s.toggleTrack)
  const addAssetToTrack = useEditor((s) => s.addAssetToTrack)
  const splitSelected = useEditor((s) => s.splitSelected)
  const timelineTool = useEditor((s) => s.timelineTool)
  const setTimelineTool = useEditor((s) => s.setTimelineTool)
  const splitClipAt = useEditor((s) => s.splitClipAt)
  const splitAllAtFrame = useEditor((s) => s.splitAllAtFrame)
  const toggleSelectedClipHidden = useEditor((s) => s.toggleSelectedClipHidden)
  const addMotionToTrack = useEditor((s) => s.addMotionToTrack)
  const addEffectToTrack = useEditor((s) => s.addEffectToTrack)
  const addStickerToTrack = useEditor((s) => s.addStickerToTrack)
  const addTransitionToTrack = useEditor((s) => s.addTransitionToTrack)
  const selectedTransition = useEditor((s) => s.selectedTransition)
  const selectTransition = useEditor((s) => s.selectTransition)
  const selectedGap = useEditor((s) => s.selectedGap)
  const selectGap = useEditor((s) => s.selectGap)
  const setTransitionDuration = useEditor((s) => s.setTransitionDuration)
  const setTransitionAlign = useEditor((s) => s.setTransitionAlign)
  const removeTransition = useEditor((s) => s.removeTransition)
  const addAssets = useEditor((s) => s.addAssets)
  const setBusy = useEditor((s) => s.setBusy)
  const setStatus = useEditor((s) => s.setStatus)
  /** 3D合成是实验功能：没开启时右键里「新建 / 进入 3D合成」灰掉 */
  const scene3dOn = useExperimental('scene3d')
  const deleteSelected = useEditor((s) => s.deleteSelected)
  const snapEnabled = useEditor((s) => s.snapEnabled)
  const setSnapEnabled = useEditor((s) => s.setSnapEnabled)
  const insertTrackBeside = useEditor((s) => s.insertTrackBeside)
  const deleteTrack = useEditor((s) => s.deleteTrack)
  const clearTrack = useEditor((s) => s.clearTrack)
  const copySelectedClips = useEditor((s) => s.copySelectedClips)
  const pasteClipboardAtPlayhead = useEditor((s) => s.pasteClipboardAtPlayhead)
  /** 剪贴板空的时候把粘贴项灰掉，比点了没反应好 */
  const hasClipboard = useEditor((s) => s.clipboard !== null)
  const addClipMarker = useEditor((s) => s.addClipMarker)
  const moveClipMarker = useEditor((s) => s.moveClipMarker)
  const removeClipMarker = useEditor((s) => s.removeClipMarker)
  const clearClipMarkers = useEditor((s) => s.clearClipMarkers)
  const resolvedId = timeline.id
  const ownsTimeline = () => {
    const live = useEditor.getState()
    return live.projectEpoch === epoch && live.project.timelines.some(t => t.id === resolvedId)
  }
  /**
   * 播放头**不再是响应式状态**。
   *
   * 之前这里 `useEditor((s) => playheadOf(s, resolvedId))`，播放时每帧都会让这个
   * 一千多行的组件整树重渲染（全部轨道、片段、波形、标记的 vdom 重建 + 用 left 定位
   * 触发回流），主线程被占满，预览引擎解码和合成就掉帧了。
   *
   * 现在：显示走 <PlayheadLayer> 命令式改 transform；需要「当前帧」的逻辑用
   * livePlayhead() 直接读总线（比 store 更实时，store 播放期间是 4Hz 同步的）。
   */
  const playheadNow = (): number => livePlayhead(resolvedId, playheadOf(useEditor.getState(), resolvedId))
  /**
   * 时间线面板的根元素。
   *
   * 留它是为了**把键盘焦点收进来**：全选（Ctrl+A）、删除这类全局快捷键要靠
   * `event.target` 判断「焦点在哪个面板」，而点一个不可聚焦的 div 时
   * `document.activeElement` 还停在 `<body>`（或上次点过的按钮）上 ——
   * 于是时间线上按 Ctrl+A 会被当成「没在任何面板里」，落到浏览器的文档级全选，
   * 只在 `user-select: text` 的地方（AI 对话区）显出高亮。那就是用户报的
   * 「在时间线全选，选中的却是对话里的文本」。
   */
  const rootRef = useRef<HTMLElement>(null)
  const timecodeRef = useRef<HTMLSpanElement>(null)
  const rulerRef = useRef<HTMLDivElement>(null)
  const headsRef = useRef<HTMLDivElement>(null)
  const lanesRef = useRef<HTMLDivElement>(null)
  /**
   * 轨道区的**内容层**（.tl-lanes，宽度是整条时间线）。
   *
   * 要单独留一个 ref 而不是复用 lanesRef：算「光标在第几帧」要用内容层的左边界，
   * 它跟着滚动一起移动，所以不用再去加 scrollLeft；而 lanesRef 是那个固定不动的滚动容器。
   * 剃刀参考线和剃刀落点都靠它。
   */
  const lanesContentRef = useRef<HTMLDivElement>(null)
  /** 剃刀参考线。位置命令式写 transform，不进 React 状态（光标一动就重渲染整条时间线太贵） */
  const razorRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    type: 'move' | 'in' | 'out' | 'ripple-in' | 'ripple-out' | 'roll' | 'slip' | 'slide' | 'spacer'
    clipId: string
    originX: number
    originStart: number
    originEnd: number
    originTrackId: string
    /** 一起拖动的片段（多选时是整组，单选时就它自己） */
    groupIds: string[]
    /** 滚动剪辑：这一刀在 clipId 的哪一侧 */
    rollEdge?: 'in' | 'out'
    /** 滚动剪辑：按下时那一刀的位置（帧）。之后每次都按「目标 - 当前刀位」算增量，自带纠偏 */
    originCut?: number
    /**
     * 滑移 / 涟漪入点 / 整体推动：已经实际应用了多少帧。
     *
     * 这三种拖动的锚点**不随操作移动**（滑移不动片段位置、涟漪入点钉住左边缘、
     * 整体推动的按下位置固定），所以没法像裁剪那样每次传「绝对目标帧」让 store 自己算增量 ——
     * 不记账就会把「相对按下位置的总位移」当成增量反复叠加，一次拖动走出十几倍的距离。
     * 每次都按工程里的真实变化回填，越界被夹住时也不会跑偏。
     */
    appliedShift?: number
  } | null>(null)
  /** 拖不动时只提示一次，避免每次 pointermove 都刷状态栏 */
  const dragBlockedRef = useRef('')
  /** 是否正在拖播放头。只有标尺会把它置起来 */
  const scrubRef = useRef(false)
  /**
   * 最近一次指针位置。边缘自动滚动是靠 rAF 自己跑的，没有事件可用，
   * 每帧要按「指针还停在哪」重新算，所以得把它记下来。
   */
  const pointerRef = useRef({ x: 0, y: 0 })
  const [addOpen, setAddOpen] = useState(false)
  const [menu, setMenu] = useState<
    /** frame：右键点下去的那一帧（「提取此处的合成帧」用），不做吸附 */
    | { kind: 'clip'; x: number; y: number; clipId: string; frame: number }
    | { kind: 'track'; x: number; y: number; trackId: string }
    | { kind: 'transition'; x: number; y: number; slot: TransitionSlot }
    /** 轨道区空白处右键。点在片段之间的空隙上时带着那段空隙（菜单里多出「删除空隙」两项） */
    | { kind: 'lane'; x: number; y: number; frame: number; gap?: { trackId: string } & TrackGapSpan }
    | null
  >(null)
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  // 横向滚动放在 store 里：关键帧窗口和时间线共用同一个位置，两条时间轴才对得齐
  const scrollX = useEditor((s) => s.timelineScrollX)
  const setScrollX = useEditor((s) => s.setTimelineScrollX)
  const [viewW, setViewW] = useState(800)
  const [viewH, setViewH] = useState(800)
  const [scrollBucket, setScrollBucket] = useState(0)
  const [markerColor, setMarkerColor] = useState('#fe2c55')
  // 工具栏「旁白」按钮录音中变红：只订阅「是不是在录」这一个布尔，计时刷新不会让时间线重渲染
  const narrationLive = useNarration((s) => s.phase === 'countdown' || s.phase === 'recording')
  // 按钮 / 右键菜单上的键位提示从命令目录现取；只在改键时触发重渲染
  const keyOverrides = useShortcuts((s) => s.overrides)
  const [selectedMarker, setSelectedMarker] = useState<{ clipId: string; index: number } | null>(null)
  const [machineCutBusy, setMachineCutBusy] = useState(false)
  const silenceSec = useSettings((s) => s.ai.silenceSec)
  const [beatClipId, setBeatClipId] = useState<string | null>(null)
  const [lipSyncClipId, setLipSyncClipId] = useState<string | null>(null)
  // 片段右键「AI 剪气口…」打开的清单弹窗
  const [smartPauseClipId, setSmartPauseClipId] = useState<string | null>(null)

  /**
   * 机剪气口：选中片段 → 按音频波形找静默段剪掉。
   * 这是**不依赖 AI** 的剪辑方式（AI 语境剪是另一条路：要转写 + 模型判断气口/口误/重复）。
   */
  const machineCutSelected = async (targetClipId?: string): Promise<void> => {
    if (machineCutBusy) return
    const clipId = targetClipId ?? selectedClipId
    if (!clipId) {
      setStatus('先选中一个片段，再点「机剪气口」')
      return
    }
    const found = timeline.clips.find((item) => item.id === clipId)
    if (!found) return
    const asset = project.assets.find((item) => item.id === found.assetId)
    if (!asset) {
      setStatus('找不到这段的素材')
      return
    }
    if (!asset.hasAudio) {
      setStatus('这段没有音频，机剪气口用不上')
      return
    }
    /**
     * 合成音频（TTS 配音 / AI 配乐 / AI 音效）直接挡在这里，不用等读完波形。
     * 原因见 machineCut.ts 的 isSynthesizedAsset：它们的停顿是内容，不是废料。
     */
    if (isSynthesizedAsset(asset)) {
      setStatus(synthesizedSkipMessage(asset))
      return
    }
    setMachineCutBusy(true)
    setStatus('机剪气口：正在读波形…')
    try {
      const result = await machineCutClip(
        found,
        asset.proxyPath ?? asset.path,
        asset.durationSec,
        {},
        asset
      )
      setStatus(result.message)
    } finally {
      setMachineCutBusy(false)
    }
  }

  const addMarkerAtPlayhead = (): void => {
    const clipId = useEditor.getState().selectedClipId
    const clip = clipId ? timeline.clips.find((item) => item.id === clipId) : null
    if (!clip) {
      setStatus('先选中一个音频片段再添加标记')
      return
    }
    if (!clip.hasAudio) {
      setStatus('该片段没有音频，无法添加标记')
      return
    }
    const frame = Math.min(clipEndFrame(clip) - 1, Math.max(clip.startFrame, playheadNow()))
    addClipMarker(clip.id, frame, markerColor)
    setStatus(`已在 ${formatTimecode(frame, project.fps)} 添加标记`)
  }

  const deleteSelectedMarker = (): void => {
    if (!selectedMarker) return
    removeClipMarker(selectedMarker.clipId, selectedMarker.index)
    setSelectedMarker(null)
    setStatus('已删除标记')
  }

  const clearSelectedMarkers = (): void => {
    const clipId = useEditor.getState().selectedClipId
    if (!clipId) {
      setStatus('先选中一个片段')
      return
    }
    clearClipMarkers(clipId)
    setSelectedMarker(null)
    setStatus('已清空该片段的全部标记')
  }

  // 复合片段层级：面包屑 + 「← 返回上级」
  const trail = useMemo(() => timelineTrail(project, timeline), [project, timeline])
  const insideCompound = Boolean(timeline.isCompound)
  const parentName = trail.length > 1 ? trail[trail.length - 2].name : ''
  /** 点面包屑上的某一层：连续退出到那一层。 */
  const jumpToTrail = (index: number): void => {
    let steps = trail.length - 1 - index
    let message = ''
    while (steps > 0) {
      const result = exitCompoundTimeline()
      message = result.message
      if (!result.ok) break
      steps -= 1
    }
    if (message) setStatus(message)
  }

  const duration = getTimelineDurationFrames(project, resolvedId)
  const width = Math.max(viewW, duration * pixelsPerFrame + 200, 800)
  /**
   * 渲染用的两张索引表。
   *
   * 原来每条轨道都要 `timeline.clips.filter(...)` 扫一遍全部片段，而且每条片段还要
   * `project.assets.find(...)` 线性找一次素材 —— 两层都是线性，合起来是
   * O(轨道数 × 片段数 × 素材数)。10 轨 × 200 片段 × 300 素材 = 每次重渲染六十万次比较，
   * 而时间线在滚动落定、选中变化、播放头写回 store 时都会重渲染，这正是「轨道一多就发卡」
   * 的来源之一。两张表把它降到 O(片段数 + 素材数)。
   */
  const assetById = useMemo(
    () => new Map(project.assets.map((asset) => [asset.id, asset])),
    [project.assets]
  )
  const clipsByTrack = useMemo(() => {
    const map = new Map<string, Clip[]>()
    for (const clip of timeline.clips) {
      const list = map.get(clip.trackId)
      if (list) list.push(clip)
      else map.set(clip.trackId, [clip])
    }
    return map
  }, [timeline.clips])
  const laneKinds = useMemo(
    () => timeline.tracks.map((track) => visualTrackKind(track, clipsByTrack.get(track.id) ?? [])),
    [clipsByTrack, timeline.tracks]
  )
  const offsets = useMemo(
    () => trackOffsets(timeline.tracks.map((track, i) => trackLaneHeight(laneKinds[i], track.audioFolded))),
    [laneKinds, timeline.tracks]
  )
  const offsetsRef = useRef(offsets)
  offsetsRef.current = offsets
  const lanesHeight = offsets[offsets.length - 1]
  // 轨头和内容共用同一高度表。可视区外不生成缩略图、波形和成千上万个交互节点。
  const rows = trackWindow(offsets, scrollBucket, viewH)
  const visibleTracks = timeline.tracks.slice(rows.start, rows.end)
  /**
   * 横向虚拟化：片段多时只画可视区左右各一段（帧号区间）里的片段。
   *
   * 2026-11 界面压测（tmp-audit/ui-stress.cjs，6 条轨 × 300 段）：拖播放头、播放时时间线跟着播放头滚动，
   * 每次滚动写回 store 都让整条时间线重渲染 —— 1800 个片段 div 全部重新比对、重设样式、重新排版，
   * 一次 60–200ms 的长任务，拖播放头时 150 次挪动有 145 帧超过 50ms，播放中界面每秒顿好几下。
   * 只画看得见的那一段之后，每次重渲染的片段数和工程长度无关。
   *
   * - 左右各留 1.5 个可视宽度：store 里的滚动位置有节流（停着 50ms、播放中 250ms），这段余量兜住滞后，滚动时边上不露空；
   * - 选中的、正在拖的片段永远画（拖到可视区外也不会被卸掉，拖动的命中和高亮都在它身上）；
   * - 片段少（< CULL_MIN_CLIPS）时全画：没有收益，也免得短工程上出现任何边界情况。
   */
  const cullFrames = useMemo(() => {
    if (timeline.clips.length < TIMELINE_CULL_MIN_CLIPS || viewW <= 0 || pixelsPerFrame <= 0) return null
    const pad = Math.max(viewW, 800) * TIMELINE_CULL_OVERSCAN
    return { from: (scrollX - pad) / pixelsPerFrame, to: (scrollX + viewW + pad) / pixelsPerFrame }
  }, [timeline.clips.length, viewW, scrollX, pixelsPerFrame])
  const keepVisible = useMemo(() => new Set(selectedClipIds), [selectedClipIds])
  const clipInView = (clip: Clip): boolean => {
    if (!cullFrames) return true
    if (clipEndFrame(clip) >= cullFrames.from && clip.startFrame <= cullFrames.to) return true
    // 选中的（含多选）、正在拖的那一组：拖出可视区也照画
    const drag = dragRef.current
    return clip.id === selectedClipId || keepVisible.has(clip.id) || drag?.clipId === clip.id || Boolean(drag?.groupIds?.includes(clip.id))
  }
  /**
   * 每条轨道上能点选、能删除的空隙：片段之间、轨道开头到第一条片段之间。
   * 最后一条片段之后的空白不在里面（那是时间线尾巴），点那里照旧是取消选择。
   */
  const gapsByTrack = useMemo(() => {
    const map = new Map<string, TrackGapSpan[]>()
    for (const track of timeline.tracks) {
      const clips = clipsByTrack.get(track.id)
      if (clips?.length) map.set(track.id, trackGapSpans({ ...timeline, clips }, track.id))
    }
    return map
  }, [timeline, clipsByTrack])
  /** 指针下面那段空隙（按未取整的帧位判，贴着片段边缘点也不会算错） */
  const gapAtClientX = (trackId: string, clientX: number): TrackGapSpan | null => {
    const content = lanesContentRef.current
    if (!content) return null
    const frame = (clientX - content.getBoundingClientRect().left) / pixelsPerFrame
    return gapsByTrack.get(trackId)?.find((gap) => frame >= gap.fromFrame && frame < gap.toFrame) ?? null
  }
  /**
   * 当前选中、而且在这条时间线上还对得上的空隙。
   * 选中态不进撤销快照，撤销 / 拖动之后可能已经对不上了 —— 对不上就不画高亮。
   */
  const liveGap =
    selectedGap && selectedGap.timelineId === resolvedId
      ? (gapsByTrack
        .get(selectedGap.trackId)
        ?.some((gap) => gap.fromFrame === selectedGap.fromFrame && gap.toFrame === selectedGap.toFrame)
        ? selectedGap
        : null)
      : null
  /**
   * 「哪段画面被哪个变速片段压住」。
   *
   * 波形要按像素列取样，而变速会改音频的取样位置（follow 模式）、甚至直接静音
   * （audioMode 默认就是 mute）。解析变速作用目标要扫全部片段，所以整条时间线算一次，
   * 再按 clipId 分发给各个波形层 —— 不能每个波形层各算一遍。
   * 没有变速片段时这个函数开销为零。
   */
  const speedWindows = useMemo(() => speedWindowsForTimeline(project, resolvedId), [project, resolvedId])

  const activate = (): void => {
    if (!ownsTimeline()) return
    setActiveTimeline(resolvedId)
    /**
     * 顺手把焦点收进面板里（见 `rootRef` 的说明）。
     *
     * 两个细节：
     * · 焦点已经在面板内部时不抢 —— 否则点轨头上的输入框会被立刻夺走焦点；
     * · `preventScroll` 必须传，不然浏览器会为了「让焦点元素可见」把时间线滚回顶部。
     */
    const host = rootRef.current
    if (host && !host.contains(document.activeElement)) host.focus({ preventScroll: true })
  }

  /**
   * 粘贴。播放头处被占时 action 自己会往上层轨道叠（状态栏文案也已写好），这里只兜住失败原因。
   */
  const pasteAtPlayhead = (): void => {
    const result = pasteClipboardAtPlayhead()
    if (!result.ok) setStatus(result.message)
  }

  /**
   * 标尺跟着轨道区横向滚动。
   *
   * 这里**故意不用 scrollLeft 同步** —— 原来就是 `rulerRef.scrollLeft = lanes.scrollLeft`，
   * 那正是「播放头上方五边形和下方红线错位」的根因：
   *   · 标尺容器 .tl-ruler-scroll 是 overflow:hidden，可视宽度是满的；
   *   · 轨道区 .tl-lanes-scroll 是 overflow:scroll，可视宽度永远被竖向滚动条吃掉
   *     --scrollbar-size 那么多；
   *   · 两者内容宽度是同一个 width，所以标尺能滚到的最大值比轨道区**小一个滚动条宽度**。
   * 于是一旦滚到接近最右端（播放到片尾几乎必然发生），浏览器把标尺的 scrollLeft 夹住，标尺整体
   * 相对轨道区右移十来像素：刻度、以及画在标尺里的播放头五边形，就和轨道区里的红线错开了。
   *
   * 改成直接平移标尺内容，不经过滚动系统，就没有「夹取」这回事，两层永远像素级对齐。
   * 平移用 transform，和播放头一样只走合成器，不触发回流。
   */
  const syncRulerScroll = (left: number): void => {
    const content = rulerRef.current?.firstElementChild as HTMLElement | null
    if (content) content.style.transform = `translate3d(${-left}px,0,0)`
  }

  /**
   * 轨头列跟着轨道区纵向滚动 —— 和标尺同一套机制（平移内容层），**不是** scrollTop 同步。
   *
   * 原来写的是 `headsRef.current.scrollTop = lanes.scrollTop`，那是「标尺横向错位」的纵向版：
   *   · 轨道区 .tl-lanes-scroll 是 overflow:scroll，底部恒被横向滚动条吃掉一条，
   *     所以它的 maxScrollTop 比内容高度多出这一条的高度；
   *   · 轨头列是 overflow:hidden，能滚到的最大值只有「内容高度 - 可视高度」。
   * 于是竖着滚到接近底部时浏览器把轨头的 scrollTop 夹住，轨头相对轨道整体偏移几像素 ——
   * 轨道一多（出现纵向滚动）就必然遇到，这就是「轨头和轨道有一点点错位」。
   *
   * 之前的对策是给轨头列补 `padding-bottom: var(--scrollbar-size)`，但那要求
   * 「横向滚动条真实高度恰好等于写死的 10px」。Chromium 里标准属性 `scrollbar-width: thin`
   * 优先于 `::-webkit-scrollbar { height }`，实际高度是系统细滚动条的尺寸（Windows 上约 11px），
   * 加上 1fr 行高和 DPI 缩放带来的亚像素，这个假设基本不成立，所以错位还在。
   *
   * 改成直接平移内容层就彻底绕开滚动系统：没有「夹取」这回事，也不再依赖滚动条尺寸。
   * 平移用 transform，只走合成器，不触发回流。
   */
  const syncHeadScroll = (top: number): void => {
    setScrollBucket(Math.max(0, Math.floor(top / TRACK_SCROLL_STEP)))
    const content = headsRef.current?.firstElementChild as HTMLElement | null
    if (content) content.style.transform = `translate3d(0,${-top}px,0)`
  }

  /** 滚动位置写回 store 的节流状态（见 SCROLL_PUSH_MS） */
  const scrollPushRef = useRef({ last: 0, timer: 0, pending: 0 })
  /** 最近一次由本组件写进 store 的值：scrollX 等于它就说明是自己的回声，不要再回写 DOM */
  const storePushRef = useRef(scrollX)

  const commitScrollX = (value: number): void => {
    const state = scrollPushRef.current
    if (state.timer) {
      window.clearTimeout(state.timer)
      state.timer = 0
    }
    state.pending = value
    state.last = performance.now()
    storePushRef.current = value
    setScrollX(value)
  }

  const pushScrollX = (value: number): void => {
    const state = scrollPushRef.current
    state.pending = value
    const interval = useEditor.getState().playing ? SCROLL_PUSH_PLAYING_MS : SCROLL_PUSH_MS
    const wait = interval - (performance.now() - state.last)
    if (wait <= 0) {
      commitScrollX(value)
      return
    }
    // 已经排了收尾写入就不用再排：定时器到点时用的是最新的 pending
    if (state.timer) return
    state.timer = window.setTimeout(() => {
      state.timer = 0
      commitScrollX(state.pending)
    }, wait)
  }

  useEffect(() => {
    const state = scrollPushRef.current
    return () => {
      if (state.timer) window.clearTimeout(state.timer)
    }
  }, [])

  /**
   * 「适应时间线」的缩放：整条时间线（所有片段的范围）刚好铺满可视宽度。
   * 右边留 24px + 24 帧余量，最后一个片段的尾巴不贴着边。
   */
  const fitZoomFor = (visibleWidth: number): number => {
    const visible = Math.max(200, visibleWidth)
    const target = Math.max(1, duration + 24)
    return clampTimelineZoom((visible - 24) / target)
  }
  const sliderFloor = Math.min(TIMELINE_ZOOM_SLIDER_MIN, fitZoomFor(viewW))

  // 适应时间线：把整条时间线（所有片段的范围）缩放到刚好铺满可视宽度
  const fitTimelineZoom = (): void => {
    const lanes = lanesRef.current
    setPixelsPerFrame(fitZoomFor(lanes ? lanes.clientWidth : viewW))
    commitScrollX(0)
    if (lanes) lanes.scrollLeft = 0
    syncRulerScroll(0)
  }

  /**
   * 快捷键里只有面板自己做得了的两件事：适应缩放要量这块面板的可视宽度，加标记要用工具栏上选的颜色。
   * 显示着当前时间线的面板接（同一条时间线开了两个页签，第一个接了就算）；
   * 适应缩放还要求面板看得见 —— 藏在别的页签后面时量出来的宽度是 0。
   */
  const timelineCommandRef = useRef<(command: TimelineCommand) => boolean>(() => false)
  timelineCommandRef.current = (command) => {
    if (useEditor.getState().project.activeTimelineId !== resolvedId) return false
    if (command === 'fitZoom') {
      if (!rootRef.current?.getClientRects().length) return false
      fitTimelineZoom()
      return true
    }
    addMarkerAtPlayhead()
    return true
  }
  useEffect(() => onTimelineCommand((command) => timelineCommandRef.current(command)), [])

  const acceptDrop = (event: { preventDefault: () => void; dataTransfer: DataTransfer }): void => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }

  const placeMotion = (trackId: string, frame: number, motionId: string): void => {
    const track = timeline.tracks.find((item) => item.id === trackId)
    if (!track || track.kind === 'audio' || track.kind === 'subtitle') {
      setStatus('动效请拖到视频轨')
      return
    }
    addMotionToTrack(motionId, trackId, frame, resolvedId)
  }

  const placeEffect = (trackId: string, frame: number, effectId: string): void => {
    const track = timeline.tracks.find((item) => item.id === trackId)
    if (!track || track.kind === 'audio' || track.kind === 'subtitle') {
      setStatus('视频效果请拖到视频轨')
      return
    }
    addEffectToTrack(effectId, trackId, frame, resolvedId)
  }

  const placeTransition = (trackId: string, frame: number, transitionId: string): void => {
    const track = timeline.tracks.find((item) => item.id === trackId)
    if (!track || track.kind === 'audio' || track.kind === 'subtitle') {
      setStatus('转场只能加在视频轨上两段画面的交接处')
      return
    }
    // 转场不是片段：addTransitionToTrack 会把落点吸附到最近的交接点再挂上去
    addTransitionToTrack(transitionId, trackId, frame, resolvedId)
  }

  const placeSticker = (trackId: string, frame: number, stickerId: string): void => {
    const track = timeline.tracks.find((item) => item.id === trackId)
    if (!track || track.kind === 'audio' || track.kind === 'subtitle') {
      setStatus('贴纸请拖到视频轨')
      return
    }
    addStickerToTrack(stickerId, trackId, frame, resolvedId)
  }

  /**
   * 放下一条音效。
   *
   * 落点轨道要挑一下：音效是纯音频，拖到视频轨/字幕轨上放不进去（`addAssetToTrack` 会拒绝）。
   * 与其报错，不如按「拖到哪条轨就用哪条，不是音频轨就自己找一条」处理 ——
   * 用户的意图是「在这个时间点加个音效」，轨道是次要的。
   */
  const dropSfx = (sfxId: string, trackId: string, frame: number): void => {
    const entry = findSfxEntry(sfxId)
    if (!entry) {
      setStatus('找不到这条音效（可能已被删除）')
      return
    }
    const track = timeline.tracks.find((item) => item.id === trackId)
    const audioTrack = track && (track.kind === 'audio' || track.kind === 'mixed') ? trackId : ''
    setStatus(`正在放入音效「${entry.name}」…`)
    void (async () => {
      try {
        setBusy(true)
        // 音量、随机强度、刚才试听的那一版 seed 都取音效面板的：听着合适拖进来就该是同一个声音
        const prefs = useSfx.getState()
        const result = await placeSfx(entry, {
          trackId: audioTrack,
          startFrame: frame,
          timelineId: resolvedId,
          volume: prefs.previewVolume,
          variation: prefs.variation,
          seed: prefs.previewSeeds[entry.id]
        })
        setStatus(result.message)
      } catch (error) {
        setStatus(uiFail('timeline', `音效「${entry.name}」放入失败`, error, { sfxId, frame }))
      } finally {
        if (useEditor.getState().projectEpoch === epoch) setBusy(false)
      }
    })()
  }

  /**
   * 素材页多选后一起拖进来的一批：从落点开始首尾相接排在这条轨上，整批算一步撤销。
   *
   * 顺序就是传进来的顺序（素材页卡片的顺序，拖的时候排好的）。逐个走 addAssetToTrack，
   * 和单个拖进来完全同一套规则：避让已有片段、图片默认 5 秒、音频放到画面轨会展开音频道……
   * 放不进这条轨的（比如画面素材拖到了音频轨、轨道锁了）跳过，后面的接着排，最后在状态栏说清楚。
   *
   * addAssetToTrack 没有返回值，放成功的标志是它把新片段设成了主选中：前后 selectedClipId 不一样就是放进去了。
   */
  const placeAssetBatch = (allIds: string[], trackId: string, frame: number): void => {
    // 字幕文件不是「一个片段」：各自按时间码展开成一串字幕，从落点开始（见 lib/subtitleFile）
    const byId = new Map(project.assets.map((asset) => [asset.id, asset]))
    const subtitleFiles = allIds.filter((id) => isSubtitleFileAsset(byId.get(id)))
    for (const id of subtitleFiles) void placeSubtitleFile(id, { startFrame: frame, trackId, timelineId: resolvedId })
    const assetIds = allIds.filter((id) => !subtitleFiles.includes(id))
    if (!assetIds.length) return
    const placed: string[] = []
    historyGroup(`放入 ${assetIds.length} 个素材`, () => {
      let at = frame
      for (const assetId of assetIds) {
        const before = useEditor.getState().selectedClipId
        addAssetToTrack(assetId, trackId, at, resolvedId)
        const after = useEditor.getState().selectedClipId
        if (!after || after === before) continue
        const clip = getTimeline(useEditor.getState().project, resolvedId).clips.find((item) => item.id === after)
        if (!clip) continue
        placed.push(clip.id)
        at = clipEndFrame(clip)
      }
    })
    // 一个都没放进去：状态栏留着 addAssetToTrack 给的原因（轨道锁定 / 类型不对），比一句「放入 0 个」有用
    if (!placed.length) return
    // 放进去的全选上（和粘贴一样），接着就能整体挪、整体删
    selectClips(placed)
    const skipped = assetIds.length - placed.length
    setStatus(
      skipped
        ? `已放入 ${placed.length} 个素材；${skipped} 个放不进这条轨道（比如画面素材放到了音频轨），已跳过`
        : `已放入 ${placed.length} 个素材`
    )
  }

  const dropOnTrack = (event: DragEvent<HTMLElement>, trackId: string, lane: HTMLElement): void => {
    event.preventDefault()
    if (!ownsTimeline()) return
    activate()
    const frame = frameFromEvent(event, lane)
    const sfxId = readSfxId(event.dataTransfer)
    if (sfxId) {
      dropSfx(sfxId, trackId, frame)
      return
    }
    const effectId = readEffectId(event.dataTransfer)
    if (effectId) {
      placeEffect(trackId, frame, effectId)
      return
    }
    const transitionId = readTransitionId(event.dataTransfer)
    if (transitionId) {
      placeTransition(trackId, frame, transitionId)
      return
    }
    const stickerId = readStickerId(event.dataTransfer)
    if (stickerId) {
      placeSticker(trackId, frame, stickerId)
      return
    }
    const motionId = readMotionId(event.dataTransfer)
    if (motionId) {
      placeMotion(trackId, frame, motionId)
      return
    }
    // 素材预览里拖过来的标记片段：按那一段放（入点 = 前一个标记，长度 = 两个标记之间）
    const range = readAssetRangeDrag(event.dataTransfer)
    if (range) {
      addAssetToTrack(range.assetId, trackId, frame, resolvedId, { inFrame: range.inFrame, durationFrames: range.durationFrames })
      return
    }
    // 素材页多选拖过来的一批（只拖了一个时照旧走下面的单个素材通道）
    const library = readLibraryDrag(event.dataTransfer)
    if (library && library.assets.length > 1) {
      placeAssetBatch(library.assets, trackId, frame)
      return
    }
    const assetId = readAssetId(event.dataTransfer)
    if (assetId) {
      if (isSubtitleFileAsset(project.assets.find((asset) => asset.id === assetId))) {
        void placeSubtitleFile(assetId, { startFrame: frame, trackId, timelineId: resolvedId })
        return
      }
      addAssetToTrack(assetId, trackId, frame, resolvedId)
      return
    }
    // 外部资产窗口拖来的文件：和系统文件一样先导入再放，只是同一路径导入过的直接复用（不重复入库）
    const external = readExternalDrag(event.dataTransfer)
    const paths = external.length ? [] : droppedFilePaths(event.dataTransfer)
    if (!external.length && !paths.length) return
    const current = captureImportTarget(resolvedId, trackId)
    void (async () => {
      try {
        setBusy(true)
        const imported = external.length
          ? await ensureExternalAssets(external, current)
          : await ingestImported(await window.desktop.importMediaPaths(paths, project.fps), project.fps,
            addAssets, setStatus, undefined, current)
        let at = frame
        for (const asset of imported) {
          if (!current()) return
          // 从资源管理器直接拖进来的 .srt / .ass：展开成字幕条，从落点开始
          if (isSubtitleFileAsset(asset)) {
            await placeSubtitleFile(asset.id, { startFrame: frame, trackId, timelineId: resolvedId })
            continue
          }
          // Inactive timelines deliberately don't change the foreground selection.
          const before = getTimeline(useEditor.getState().project, resolvedId).clips
          addAssetToTrack(asset.id, trackId, at, resolvedId)
          const clips = getTimeline(useEditor.getState().project, resolvedId).clips
          if (clips.length <= before.length) continue
          const last = clips.at(-1)
          const placed = last?.assetId === asset.id && !before.some(c => c.id === last.id) ? last
            : clips.find(c => c.assetId === asset.id && !before.some(old => old.id === c.id))
          if (placed) at = clipEndFrame(placed)
        }
      } catch (error) {
        if (current()) setStatus(uiFail('timeline', '拖入时间线的素材导入失败', error))
      } finally {
        if (useEditor.getState().projectEpoch === epoch) setBusy(false)
      }
    })()
  }

  const frameFromEvent = (event: { clientX: number }, lane: HTMLElement, snap = true) => {
    let frame = Math.max(0, Math.round((event.clientX - lane.getBoundingClientRect().left) / pixelsPerFrame))
    if (snap && snapEnabled) {
      const thresh = snapThresholdFrames(pixelsPerFrame, project.fps)
      frame = snapFrame(frame, collectSnapFrames(timeline.clips, [playheadNow()]), thresh)
    }
    return frame
  }

  /**
   * 轨道区可视范围（屏幕坐标）。
   *
   * 右边界用 `rect.left + clientWidth` 而不是 `rect.right`：.tl-lanes-scroll 是
   * overflow:scroll，rect.right 里含着那条竖向滚动条，用它会把播放头允许到滚动条底下去。
   */
  const lanesViewport = (): { left: number; right: number; scrollLeft: number } | null => {
    const el = lanesRef.current
    if (!el) return null
    const rect = el.getBoundingClientRect()
    return { left: rect.left, right: rect.left + el.clientWidth, scrollLeft: el.scrollLeft }
  }

  /**
   * 拖播放头时：屏幕 x → 帧。
   *
   * 两个关键点：
   * 1. **指针先夹进轨道区的可视范围**。不夹的话往左划过边界就到了左边 84px 的轨头列上，
   *    算出来的帧号落在可视区左侧（滚动位置 > 0 时更明显），播放头就"掉"到轨头那一侧去了；
   *    往右划出窗口同理。夹住之后越界只意味着"贴在边缘"，配合边缘自动滚动表现为时间线继续滚。
   * 2. **用轨道区的可视矩形 + scrollLeft 算**，不去读标尺那层的 rect —— 标尺是用 transform
   *    平移的，边缘自动滚动时它的 transform 和 scrollLeft 存在一帧的时序差，读它会抖。
   *
   * 缩放、吸附都从 store 现取，所以这个函数可以被「只注册一次」的全局监听安全复用。
   */
  const scrubFrameAt = (clientX: number): number => {
    const view = lanesViewport()
    if (!view) return 0
    const editor = useEditor.getState()
    const x = Math.min(Math.max(clientX, view.left), view.right)
    let frame = Math.max(0, Math.round((x - view.left + view.scrollLeft) / editor.pixelsPerFrame))
    if (editor.snapEnabled) {
      const tl = getTimeline(editor.project, resolvedId)
      frame = snapFrame(
        frame,
        collectSnapFrames(tl.clips),
        snapThresholdFrames(editor.pixelsPerFrame, editor.project.fps)
      )
    }
    return frame
  }

  const seekFromClientX = (clientX: number): void => {
    setPlayhead(scrubFrameAt(clientX), resolvedId)
  }

  const splitAtPlayhead = (): void => {
    if (snapEnabled && selectedClipId) {
      const clip = timeline.clips.find((item) => item.id === selectedClipId)
      const thresh = snapThresholdFrames(pixelsPerFrame, project.fps)
      const targets = clip
        ? [clip.startFrame, clipEndFrame(clip), ...collectSnapFrames(timeline.clips, [], selectedClipId)]
        : collectSnapFrames(timeline.clips)
      const at = playheadNow()
      const cut = snapFrame(at, targets, thresh)
      if (cut !== at) setPlayhead(cut, resolvedId)
    }
    splitSelected()
  }

  /** 在播放头把所有轨道上压着这一帧的片段一次切开（剃刀的「全轨」版本） */
  const splitAllAtPlayhead = (): void => {
    const result = splitAllAtFrame(playheadNow(), resolvedId)
    if (!result.ok) setStatus(result.message)
  }

  /**
   * 光标在第几帧。用轨道区**内容层**的左边界算，所以不用再加 scrollLeft。
   * 剃刀的参考线和落点共用它，保证「线画在哪就切在哪」。
   */
  const razorFrameAt = (clientX: number): number => {
    const content = lanesContentRef.current
    if (!content) return 0
    let frame = Math.max(0, Math.round((clientX - content.getBoundingClientRect().left) / pixelsPerFrame))
    if (snapEnabled) {
      frame = snapFrame(
        frame,
        collectSnapFrames(timeline.clips, [playheadNow()]),
        snapThresholdFrames(pixelsPerFrame, project.fps)
      )
    }
    return frame
  }

  /**
   * 画剃刀参考线。命令式改 transform，和播放头同一套做法 ——
   * 光标在时间线上移动是高频事件，走 React 状态会让整条时间线每帧重建一遍 vdom。
   * 传 null 表示光标离开轨道区，把线隐藏掉。
   */
  const paintRazorGuide = (clientX: number | null): void => {
    const el = razorRef.current
    if (!el) return
    if (clientX === null) {
      el.style.opacity = '0'
      return
    }
    el.style.opacity = '1'
    el.style.transform = `translate3d(${razorFrameAt(clientX) * pixelsPerFrame}px,0,0)`
  }

  /**
   * 剃刀落刀。
   *
   * - 点片段：只切这一条。
   * - Shift+点：切开所有轨道上压着这一帧的片段（和工具栏「全轨分割」同一个动作）。
   */
  const razorCut = (clientX: number, clipId: string | null, allTracks: boolean): void => {
    const frame = razorFrameAt(clientX)
    if (allTracks || !clipId) {
      const result = splitAllAtFrame(frame, resolvedId)
      if (!result.ok) setStatus(result.message)
      return
    }
    /**
     * 动效 / 效果 / 贴纸不能切：它们的画面进度是「(当前帧 - 片段起点) / 片段长度」算出来的，
     * 切成两半的结果是两半各自把整个动画播一遍 —— 时间线上看着切开了，画面上是动画突然重播。
     * 与其静默产出一个错的结果，不如直接说清楚（「全轨分割」出于同样的理由跳过它们）。
     */
    const target = timeline.clips.find((item) => item.id === clipId)
    if (target && clipProgressIsLengthBased(target)) {
      setStatus('动效/效果/贴纸是按片段长度生成动画的，切开会让动画各播一遍 —— 请改用两端裁剪')
      return
    }
    const result = splitClipAt(clipId, frame)
    if (!result.ok) setStatus(result.message)
  }

  /**
   * 整体推动：把按下位置**之后**开始的片段收成一组，横拖时整组前后移动。
   *
   * 组是在按下这一刻定下来的，之后不再重算 —— 边拖边重算的话，片段一旦越过锚点
   * 就会进出这个集合，表现为「拖到一半忽然少推了几条」。
   *
   * 按住 Ctrl 只推当前轨道（和 kdenlive 的 Ctrl 修饰键一致）。
   */
  const beginSpacerDrag = (clientX: number, trackId: string | null, currentTrackOnly: boolean): boolean => {
    const anchor = razorFrameAt(clientX)
    /**
     * 锁定轨上的片段要先剔掉。`moveClips` 遇到锁定轨是**整组拒绝**的 ——
     * 不过滤的话，只要某条锁定轨在锚点之后还有片段，整个推动就一步也走不了，
     * 而状态栏只会说「轨道已锁定」，看起来像工具坏了。
     */
    const locked = new Set(timeline.tracks.filter((track) => track.locked).map((track) => track.id))
    const picked = timeline.clips
      .filter((clip) => clip.startFrame >= anchor && !locked.has(clip.trackId))
      .filter((clip) => !currentTrackOnly || !trackId || clip.trackId === trackId)
    if (!picked.length) {
      setStatus(`${formatTimecode(anchor, project.fps)} 之后没有片段可推`)
      return false
    }
    const reference = picked.reduce((min, clip) => (clip.startFrame < min.startFrame ? clip : min), picked[0])
    dragBlockedRef.current = ''
    dragRef.current = {
      type: 'spacer',
      clipId: reference.id,
      originX: clientX,
      originStart: reference.startFrame,
      originEnd: clipEndFrame(reference),
      originTrackId: reference.trackId,
      groupIds: picked.map((clip) => clip.id),
      appliedShift: 0
    }
    setStatus(
      currentTrackOnly
        ? `整体推动：${formatTimecode(anchor, project.fps)} 之后本轨 ${picked.length} 个片段`
        : `整体推动：${formatTimecode(anchor, project.fps)} 之后 ${picked.length} 个片段`
    )
    return true
  }

  /**
   * 开始拖播放头。只有标尺（含上面的五边形）会调它 —— 轨道区里点一下不再动播放头，
   * 那边的空白拖动留给框选，否则同一次拖动既在定位播放头又在框选，两件事一起发生。
   */
  const beginScrub = (clientX: number, captureEl?: HTMLElement, pointerId?: number): void => {
    activate()
    setPlaying(false)
    setScrubbing(true)
    setMenu(null)
    scrubRef.current = true
    pointerRef.current.x = clientX
    if (captureEl && pointerId !== undefined) {
      try {
        captureEl.setPointerCapture(pointerId)
      } catch {
        /* capture is optional; window listeners still drive the drag */
      }
    }
    seekFromClientX(clientX)
  }

  const onLaneScroll = (event: UIEvent<HTMLDivElement>) => {
    const target = event.currentTarget
    // 标尺和轨头在这里就地对齐：这条路径要绝对即时，不能等 React 重渲染
    syncRulerScroll(target.scrollLeft)
    syncHeadScroll(target.scrollTop)
    pushScrollX(target.scrollLeft)
    // clientWidth 只在布局变化时才会变，别每次滚动都塞一次 state
    if (Math.abs(target.clientWidth - viewW) > 0.5) setViewW(target.clientWidth)
  }

  useEffect(() => {
    ensureTracks()
  }, [ensureTracks])

  /**
   * 缩放 / 横向滚动 / 刚切到剃刀之后，按「光标现在停在哪」重画一次参考线。
   *
   * 参考线的位置是**内容坐标**（跟着内容层一起滚），只在 pointermove 里写；
   * 用滚轮缩放或滚动时指针没动、没有 pointermove，线就会留在上一个帧号上，
   * 和光标分离 —— 而它指的就是「这一刀会落在哪」，错位等于骗人。
   * 光标不在轨道区里就直接藏掉，而不是画在一个用户没指的地方。
   */
  useEffect(() => {
    if (timelineTool !== 'razor') return
    const el = lanesRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const { x, y } = pointerRef.current
    const inside =
      x >= rect.left && x <= rect.left + el.clientWidth && y >= rect.top && y <= rect.top + el.clientHeight
    paintRazorGuide(inside ? x : null)
    // paintRazorGuide / pointerRef 只读 ref 与 store 现值，不需要进依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixelsPerFrame, scrollX, timelineTool])

  useEffect(() => {
    const el = lanesRef.current
    if (!el) return
    // 挂载这一下只量宽度、不广播滚动位置：此刻 DOM 还是 0，而 store 里可能存着上次的位置，
    // 广播出去就把它清掉了。位置的恢复交给下面那个 [scrollX] effect（它在本 effect 之后跑）。
    setViewW(el.clientWidth)
    setViewH(el.clientHeight || 800)
    syncRulerScroll(el.scrollLeft)
    syncHeadScroll(el.scrollTop)
    /**
     * 合并到一帧、值没变就不动。
     *
     * 窗口最大化时这个回调一帧里会来好几次（flexlayout 先按旧比例排一遍、贴合预览改完比例再排一遍），
     * 原来每次都 setViewW（整条时间线重渲染、重新裁剪可视片段、重画标尺）再加一次 store 写入
     * （所有订阅 store 的组件都要重跑选择器）—— 最大化那一下的卡顿有一大块在这里。
     * 藏在别的页签后面时宽度是 0，不拿它算（切回来时再量）。
     */
    let raf = 0
    const sync = (): void => {
      raf = 0
      const w = el.clientWidth
      if (el.clientHeight > 0) setViewH(el.clientHeight)
      if (w > 0) setViewW((prev) => (prev === w ? prev : w))
      // 布局一变浏览器可能把 scrollLeft 夹小，按 DOM 的真实值重新对齐并同步出去（没变就不写 store）
      if (Math.abs(el.scrollLeft - storePushRef.current) > 0.5) commitScrollX(el.scrollLeft)
      syncRulerScroll(el.scrollLeft)
    }
    const observer = new ResizeObserver(() => {
      // 标尺 / 轨头的对齐只是改 transform，当场就做，这一帧画出来就是对齐的
      syncRulerScroll(el.scrollLeft)
      // 纵向同理：增删轨道 / 折叠音频 / 窗口变化都可能让 scrollTop 被夹小，
      // 而被夹住时浏览器不派发 scroll 事件，不在这里补一次轨头就会残留偏移
      syncHeadScroll(el.scrollTop)
      if (!raf) raf = requestAnimationFrame(sync)
    })
    observer.observe(el)
    return () => {
      if (raf) cancelAnimationFrame(raf)
      observer.disconnect()
    }
    // commitScrollX / syncRulerScroll 只读 ref 和稳定的 store action，不需要进依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /**
   * 轨道总高变化（增删轨道、折叠/展开音频、切换时间线）之后补一次轨头对齐。
   *
   * 内容变矮时浏览器会把 scrollTop 夹小，而**被夹住时不派发 scroll 事件**；
   * ResizeObserver 盯的是滚动容器本身，它的尺寸没变也不会触发。不补这一下，
   * 删掉几条轨道后轨头就会一直偏着。
   */
  useEffect(() => {
    const el = lanesRef.current
    if (!el) return
    syncHeadScroll(el.scrollTop)
    // syncHeadScroll 只读 ref，不需要进依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lanesHeight])

  /**
   * 关键帧窗口等其它面板改了共用滚动位置时，这边跟着走。
   *
   * 关键是要**认得出自己的回声**：scrollX 的写入被节流了，跟随期间 store 里的值会比 DOM
   * 滞后一两拍，如果照着它回写 scrollLeft 就会把正在跟随的滚动一把拽回旧位置（表现是播放时
   * 时间线来回抽动）。所以只在 scrollX 不等于「我们上一次写进去的值」时才认为是外部改动。
   */
  useEffect(() => {
    const el = lanesRef.current
    if (!el) return
    if (scrollX !== storePushRef.current && Math.abs(el.scrollLeft - scrollX) > 0.5) {
      el.scrollLeft = scrollX
    }
    // scrollLeft 被浏览器夹住时不会派发 scroll 事件，这里按 DOM 的真实值补一次标尺对齐
    syncRulerScroll(el.scrollLeft)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollX])

  /**
   * 播放头自动跟随。
   *
   * 1. **订阅播放头总线**，不挂在响应式 playhead 上：跟随本身不需要组件重渲染，而且拿到的是
   *    最新帧号（store 播放期间只有 4Hz 同步，跟着它走会一顿一顿）。
   * 2. **不把 scrollX 放进依赖**。当前位置直接读 el.scrollLeft（DOM 才是滚动位置的真相），
   *    并且只写 DOM —— 让 onLaneScroll 统一把位置同步给标尺、轨头和关键帧面板，
   *    避免两条路径打架、互相激发。
   * 3. **用户自己在操作时绝不抢滚动**：拖播放头（scrubRef）、拖片段（dragRef）、
   *    框选（marquee）期间一律让位。
   * 4. **连续跟随，不是翻页**。原来的写法是「越过右边距就把播放头甩回左边距」，也就是整屏整屏
   *    地跳，画面一顿一顿的，和剪辑软件的手感完全不一样。现在播放头顶到右侧留白线之后就钉在
   *    那条线上，时间线在它下面匀速往左流。
   *    每帧写 scrollLeft 本身很便宜（只是滚动，不重排布局内容）；真正贵的是滚动位置写回 store
   *    带来的整树重渲染，那部分已经由 pushScrollX 节流掉了。
   *
   * 可视宽度用 viewW、内容宽度用 width（都是组件里已算好的 state / 派生值），
   * 避免在播放热路径上每帧读 clientWidth / scrollWidth 触发强制重排。
   */
  const followRef = useRef({ pixelsPerFrame, viewW, width, blocked: false })
  followRef.current = { pixelsPerFrame, viewW, width, blocked: Boolean(marquee) }
  useEffect(() => {
    return subscribePlayheadPaint(
      () => resolvedId,
      (frame) => {
        const el = lanesRef.current
        if (!el) return
        const { pixelsPerFrame: ppf, viewW: view, width: total, blocked } = followRef.current
        if (scrubRef.current || dragRef.current || blocked) return
        if (view <= 0) return
        const x = frame * ppf
        // 留白：让人能看到播放头**前面**即将到来的内容，而不是贴着边缘走。
        // 上限压到可视宽的 40%，否则左右两条留白线会交叉，跟随会左右抖。
        const pad = Math.min(Math.min(220, Math.max(48, view * 0.18)), view * 0.4)
        const left = el.scrollLeft
        let next = left
        if (x > left + view - pad) {
          // 往前播顶到右侧留白线：把播放头钉在这条线上，时间线连续往左流
          next = x - (view - pad)
        } else if (x < left + pad) {
          // 往回跳（点了前面的位置 / 跳到上一个卡点）：让播放头落在左侧留白线上
          next = x - pad
        } else {
          return
        }
        next = Math.max(0, Math.min(next, Math.max(0, total - view)))
        if (Math.abs(next - left) < 0.5) return
        el.scrollLeft = next
        /**
         * 标尺必须在**同一帧**跟上，不能等 onLaneScroll。
         *
         * 轨道区是原生滚动，改完 scrollLeft 这一帧合成时竖线就到了新位置；而 scroll 事件要到
         * 下一帧才派发，标尺（五边形所在的那层，靠 transform 平移）这一帧还停在旧位置上 ——
         * 五边形比竖线偏右「前进的帧数 × 每帧像素」。最大缩放 24px/帧，30fps 素材在 60Hz 屏上
         * 又是隔一帧才前进一次，于是错位帧和对齐帧交替出现，看起来就是五边形和竖线错开、
         * 甚至「两个五边形」。不是帧吸附的问题（两层用的是同一个取整后的帧号）。
         *
         * 读回 el.scrollLeft 而不是用 next：浏览器可能把小数滚动量取整到设备像素，
         * 标尺按读回的值平移才和轨道区严丝合缝。onLaneScroll 之后再同步一次是幂等的。
         */
        syncRulerScroll(el.scrollLeft)
        uiThrottled('tl-follow', 1000, 'timeline', '播放头跟随，时间线连续滚动', {
          播放头帧: frame,
          播放头x: Math.round(x),
          从: Math.round(left),
          到: Math.round(next),
          可视宽: Math.round(view),
          内容宽: Math.round(total),
          留白: Math.round(pad)
        })
      }
    )
  }, [resolvedId])

  // 时间码：命令式刷新，12fps 节流，暂停时强制刷一次收尾
  useEffect(() => {
    const throttle = createTextThrottle(80)
    const fps = project.fps
    const paint = (frame: number, force = false): void => {
      throttle(() => {
        if (timecodeRef.current) timecodeRef.current.textContent = formatTimecode(frame, fps)
      }, force)
    }
    const stop = subscribePlayheadPaint(
      () => resolvedId,
      (frame) => paint(frame)
    )
    paint(playheadNow(), true)
    return stop
    // playheadNow 是稳定闭包（只读 ref/常量），不需要进依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedId, project.fps])

  /**
   * 轨道空白处按下 = 取消选择，**不动播放头**。
   *
   * 之前这里会 beginScrub，于是在轨道区按住横拖就等于在拖播放头 —— 这既不是剪辑软件的习惯
   * （Premiere / Resolve / 剪映点轨道空白都不移动播放头），也和同一个位置上的框选打架：
   * onMarqueePointerDown 起了框选，而全局 pointermove 还在按 scrubRef 定位播放头，一次拖动
   * 同时干两件事。播放头统一只在标尺里拖。
   */
  const onLanePointerDown = (event: PointerEvent<HTMLDivElement>, trackId: string) => {
    if (event.button !== 0) return
    /**
     * 整体推动最先处理，而且**不排除片段**：这个工具的语义是「从我按下的这个时间点开始往后推」，
     * 按在片段上也算。片段的 onMouseDown 在 pointerdown 之后才跑（而且那边会对本工具直接早退），
     * 所以这里先把拖动建立起来不会被覆盖。
     *
     * 唯一要避开的是转场条：它的选中和两侧拖拽把手挂在 **mousedown** 上，而
     * `stopPropagation()` 只能拦住 mousedown —— pointerdown 照样会冒泡到这里。
     * 不避开的话，拖转场把手改时长的同时还在整体推动，一次拖动改两样东西。
     */
    if (timelineTool === 'spacer') {
      if ((event.target as HTMLElement).closest('.tl-trans')) return
      beginSpacerDrag(event.clientX, trackId, event.ctrlKey || event.metaKey)
      return
    }
    // 转场条不是 .clip，但它同样是「实体」：点它不能算点空白，否则刚选中的转场立刻被清掉
    if ((event.target as HTMLElement).closest('.clip, .tl-trans')) return
    // 剃刀落在空白处：什么都不切，也**不要清选中** —— 换刀具不该顺手取消用户的选择
    if (timelineTool === 'razor') return
    /**
     * 点在片段之间（或轨道开头）的空隙上 = 选中这段空隙，之后按 Del / 右键删掉它。
     * 最后一条片段之后的空白不是空隙，点那里照旧是取消选择。
     * 只在选择工具下选空隙：涟漪 / 滚动 / 滑移这些工具在空白处本来就什么都不做，别让它们多出一种选中态。
     */
    const gap = timelineTool === 'select' ? gapAtClientX(trackId, event.clientX) : null
    if (gap) {
      selectGap({ timelineId: resolvedId, trackId, fromFrame: gap.fromFrame, toFrame: gap.toFrame })
      return
    }
    selectClip(null)
  }

  /**
   * 空白处按住拖动 = 框选片段（拖动超过阈值才进入框选，避免影响原来的点击定位播放头）。
   * 命中判定直接用 DOM 的屏幕矩形，跨轨道也能框到。
   */
  const onMarqueePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    // 框选只属于选择工具：剃刀/整体推动在同一片空白上有自己的动作，两件事不能一起发生
    if (timelineTool !== 'select') return
    const target = event.target as HTMLElement
    // 转场条也要排除：不然拖它的两侧改时长时会同时起框选，框选又会把转场的选中清掉
    if (target.closest('.clip, .tl-trans, .tl-lane-head')) return
    const start = { x: event.clientX, y: event.clientY }
    let active = false
    const move = (e: globalThis.PointerEvent): void => {
      if (!active) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return
        active = true
      }
      setMarquee({ x0: start.x, y0: start.y, x1: e.clientX, y1: e.clientY })
      const left = Math.min(start.x, e.clientX)
      const right = Math.max(start.x, e.clientX)
      const top = Math.min(start.y, e.clientY)
      const bottom = Math.max(start.y, e.clientY)
      const ids: string[] = []
      lanesRef.current?.querySelectorAll<HTMLElement>('.clip[data-clip-id]').forEach((el) => {
        const rect = el.getBoundingClientRect()
        if (rect.right >= left && rect.left <= right && rect.bottom >= top && rect.top <= bottom) {
          const id = el.dataset.clipId
          if (id) ids.push(id)
        }
      })
      selectClips(ids)
    }
    const up = (): void => {
      setMarquee(null)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const onClipMouseDown = (
    event: MouseEvent<HTMLElement>,
    clipId: string,
    type: 'move' | 'in' | 'out'
  ) => {
    event.stopPropagation()
    activate()
    /**
     * 只接左键。右键由 `onClipContextMenu` 处理（它在 mousedown 之后触发）。
     *
     * 不挡的话右键会一路走完下面的逻辑：建起 `dragRef`（于是右键按住也能拖动片段）、
     * 剃刀工具下直接切一刀、以及在组外片段上把多选收敛掉。这些都不是右键该做的事。
     */
    if (event.button !== 0) return
    setMenu(null)
    const clip = timeline.clips.find((item) => item.id === clipId)
    if (!clip) return
    /**
     * 整体推动已经在 onLanePointerDown（pointerdown 先于 mousedown）里建立好了，
     * 这里必须原样让开，否则会被下面的「移动片段」拖动覆盖掉。
     */
    if (timelineTool === 'spacer') return
    // 剃刀：点一下就切，不进入任何拖动
    if (timelineTool === 'razor') {
      razorCut(event.clientX, clipId, event.shiftKey)
      return
    }
    /**
     * 涟漪 / 滚动 / 滑移：同一个手势换一种含义。
     *
     * 手势分工刻意和「拖哪儿」对应，不再额外加修饰键：
     * - 涟漪、滚动作用在**两端**（它们改的是剪辑点），拖片段中间仍然是移动；
     * - 滑移、滑动作用在**片段本身**（一个换内容、一个换位置），拖两端仍然是普通裁剪 ——
     *   留这个后门是为了不必为了微调一帧而反复切工具。
     */
    if ((timelineTool === 'ripple' || timelineTool === 'roll') && (type === 'in' || type === 'out')) {
      selectClip(clipId)
      setSelectedMarker(null)
      dragBlockedRef.current = ''
      dragRef.current = {
        type: timelineTool === 'ripple' ? (type === 'in' ? 'ripple-in' : 'ripple-out') : 'roll',
        clipId,
        originX: event.clientX,
        originStart: clip.startFrame,
        originEnd: clipEndFrame(clip),
        originTrackId: clip.trackId,
        groupIds: [clipId],
        rollEdge: type,
        originCut: type === 'in' ? clip.startFrame : clipEndFrame(clip),
        appliedShift: 0
      }
      return
    }
    if ((timelineTool === 'slip' || timelineTool === 'slide') && type === 'move') {
      selectClip(clipId)
      setSelectedMarker(null)
      dragBlockedRef.current = ''
      dragRef.current = {
        type: timelineTool,
        clipId,
        originX: event.clientX,
        originStart: clip.startFrame,
        originEnd: clipEndFrame(clip),
        originTrackId: clip.trackId,
        groupIds: [clipId],
        appliedShift: 0
      }
      return
    }
    // 多选：Ctrl/Cmd 点选加选或减选；Shift 按同轨道顺序连选；普通点击若已在多选组内则保留整组
    if (type === 'move' && (event.metaKey || event.ctrlKey)) {
      toggleClipSelection(clipId, true)
      return
    }
    if (type === 'move' && event.shiftKey) {
      const row = timeline.clips
        .filter((item) => item.trackId === clip.trackId)
        .sort((a, b) => a.startFrame - b.startFrame)
      const anchor = selectedClipIds.length
        ? row.findIndex((item) => item.id === selectedClipIds[0])
        : row.findIndex((item) => item.id === clipId)
      const target = row.findIndex((item) => item.id === clipId)
      if (anchor >= 0 && target >= 0) {
        const [from, to] = anchor <= target ? [anchor, target] : [target, anchor]
        selectClips(row.slice(from, to + 1).map((item) => item.id))
        return
      }
      selectClip(clipId)
      return
    }
    if (type === 'move' && selectedClipIds.length > 1 && selectedClipIds.includes(clipId)) {
      // 已在多选组里：保持整组选中，把点击项设为主选中，拖动时整组一起动
      const group = [clipId, ...selectedClipIds.filter((id) => id !== clipId)]
      selectClips(group)
      setSelectedMarker(null)
      dragBlockedRef.current = ''
      dragRef.current = {
        type,
        clipId,
        originX: event.clientX,
        originStart: clip.startFrame,
        originEnd: clipEndFrame(clip),
        originTrackId: clip.trackId,
        groupIds: group
      }
      return
    }
    selectClip(clipId)
    setSelectedMarker(null)
    // Alt + 点击音频片段：在点击位置添加一个音量关键帧（点在关键帧圆点上则交给拖动）
    const onEnvelopePoint = (event.target as HTMLElement).closest('.clip-envelope circle') !== null
    if (event.altKey && clip.hasAudio && type === 'move' && !onEnvelopePoint) {
      /**
       * 换算必须用 `.clip-audio-layer` 的 rect，不能用 `.clip` 的。
       *
       * 音频图层不是和片段同框的：音视频联动片段上它只有一半高、还整体下移了一半。
       * 按片段高度反推 value、再按图层高度画 y，两个换算不互逆 ——
       * 表现就是「节点还没拖就已经比光标低了一截」。
       * 这里和拖动共用 `volumeKeyframeAt`，保证只有一份换算。
       */
      const layerEl = (event.currentTarget as HTMLElement).querySelector('.clip-audio-layer')
      const rect = layerEl?.getBoundingClientRect()
      // 竖直方向落在音频区之外（联动片段的画面带、或折叠时压根没有图层）就不当新增处理，
      // 让它走正常的拖动 —— 夹到 0/2 会凭空造出一个 0% 或 200% 的节点，更莫名
      if (rect && event.clientY >= rect.top && event.clientY <= rect.bottom) {
        const point = volumeKeyframeAt(rect, event.clientX, event.clientY, clipDurationFrames(clip))
        useEditor.getState().addVolumeKeyframe(clipId, point.frame, point.value)
        return
      }
    }
    dragBlockedRef.current = ''
    dragRef.current = {
      type,
      clipId,
      originX: event.clientX,
      originStart: clip.startFrame,
      originEnd: clipEndFrame(clip),
      originTrackId: clip.trackId,
      groupIds: [clipId]
    }
  }

  const beginMarkerDrag = (
    event: MouseEvent<HTMLElement>,
    clipId: string,
    index: number,
    clipStartFrame: number,
    markerFrame: number
  ): void => {
    if (event.button !== 0) return
    /**
     * 只有选择工具下才拖标记。理由同音量关键帧圆点：这些 8px 的小方块浮在片段底边上，
     * 切到剃刀之后点中它就变成拖标记，而且下面 stopPropagation 了、剃刀连刀都不落。
     * 提前退出（**在 stopPropagation 之前**）让事件冒泡到 .clip，由当前工具接手。
     */
    if (timelineTool !== 'select') return
    event.stopPropagation()
    const startX = event.clientX
    const onMove = (move: globalThis.MouseEvent): void => {
      const delta = (move.clientX - startX) / pixelsPerFrame
      moveClipMarker(clipId, index, clipStartFrame + markerFrame + delta)
    }
    const onUp = (): void => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const onClipContextMenu = (event: MouseEvent<HTMLElement>, clipId: string) => {
    event.preventDefault()
    event.stopPropagation()
    activate()
    /**
     * 右键点在**已选中的**片段上 → 保住整组多选，只把它设为主选中。
     *
     * 原来这里无条件 `selectClip(clipId)`，而 `selectClip` 会把
     * `selectedClipIds` 直接覆盖成 `[clipId]`。于是「框选 5 段 → 右键 → 删除」
     * 只删掉 1 段：不是删除本身有问题（`deleteSelected` 优先读 `selectedClipIds`，
     * 支持批量），是弹菜单这一步先把多选打回了单选。按 Delete 键能删掉全部 ——
     * 因为那条路不经过右键。
     *
     * 点在组外的片段上仍然收敛成单选：那是「我要操作这一个」的明确意思
     * （和 `onClipMouseDown` 里同样的判断保持一致）。
     */
    if (selectedClipIds.length > 1 && selectedClipIds.includes(clipId)) {
      selectClips([clipId, ...selectedClipIds.filter((id) => id !== clipId)])
    } else {
      selectClip(clipId)
    }
    setMenu({ kind: 'clip', x: event.clientX, y: event.clientY, clipId, frame: frameAtClientX(event.clientX) })
  }

  /** 轨道区里某个横坐标对应的帧（不吸附：右键「此处」就该是指针正下方那一帧） */
  const frameAtClientX = (clientX: number): number => {
    const content = lanesContentRef.current
    if (!content) return playheadNow()
    return Math.max(0, Math.round((clientX - content.getBoundingClientRect().left) / pixelsPerFrame))
  }

  /** 轨道区空白处右键：提取合成帧、粘贴；点在空隙上时先选中它，菜单里多出「删除空隙」 */
  const onLanesContextMenu = (event: MouseEvent<HTMLElement>): void => {
    event.preventDefault()
    activate()
    const trackId = (event.target as HTMLElement).closest<HTMLElement>('.tl-lane[data-track-id]')?.dataset.trackId
    const span = trackId ? gapAtClientX(trackId, event.clientX) : null
    const gap = trackId && span ? { trackId, ...span } : undefined
    if (gap) selectGap({ timelineId: resolvedId, ...gap })
    setMenu({ kind: 'lane', x: event.clientX, y: event.clientY, frame: frameAtClientX(event.clientX), gap })
  }

  /**
   * 把某一帧的合成画面放进 AI 对话输入框。
   *
   * 渲染走离屏引擎（和导出同口径），不动播放头；几百毫秒到一两秒，期间状态栏先报一声。
   */
  const grabFrameToChat = (frame: number): void => {
    setMenu(null)
    setStatus(`正在渲染 ${formatTimecode(frame, project.fps)} 的合成画面…`)
    void sendCompositeFrameToChat({ timelineId: resolvedId, frame }).then(setStatus)
  }

  /** 右键菜单里「提取合成帧」那一组：播放头一项，指针位置和播放头不同时再多一项 */
  const frameMenuItems = (pointerFrame: number | null): ReactNode => {
    const head = playheadNow()
    return (
      <>
        <button
          type="button"
          className="tl-menu-item"
          title="把播放头这一帧完整合成后的画面（字幕、包装、分屏、调色都在）作为图片放进 AI 对话输入框"
          onClick={() => grabFrameToChat(head)}
        >
          提取合成帧到对话输入框（播放头 {formatTimecode(head, project.fps)}）
        </button>
        {pointerFrame !== null && pointerFrame !== head ? (
          <button
            type="button"
            className="tl-menu-item"
            title="取鼠标右键点下去那个位置的合成画面，不移动播放头"
            onClick={() => grabFrameToChat(pointerFrame)}
          >
            提取此处合成帧到对话输入框（{formatTimecode(pointerFrame, project.fps)}）
          </button>
        ) : null}
      </>
    )
  }

  /**
   * 拖转场的两侧改过渡长度。
   *
   * 横跨剪切点（center）时两边是对称的：往外拖 N 帧，总长加 2N —— 这样剪切点始终在正中间，
   * 和常规剪辑软件一致。落在某一侧（start / end）时就是一头固定、另一头跟着指针走。
   */
  const beginTransitionResize = (
    event: MouseEvent<HTMLElement>,
    item: AttachedTransition,
    side: 'left' | 'right'
  ): void => {
    event.preventDefault()
    event.stopPropagation()
    activate()
    selectTransition(item.slot)
    const startX = event.clientX
    const originFrames = item.transition.durationFrames
    const align: TransitionAlign = item.transition.align ?? 'center'
    const step = align === 'center' ? 2 : 1
    const dir = side === 'right' ? 1 : -1
    const onMove = (move: globalThis.MouseEvent): void => {
      const delta = Math.round((move.clientX - startX) / pixelsPerFrame)
      setTransitionDuration(item.slot, originFrames + delta * dir * step, resolvedId)
    }
    const onUp = (): void => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  /**
   * 每条轨道上已挂好的转场（含求出来的过渡窗口）。
   *
   * 转场不是片段，所以它不在 `timeline.clips` 里，画的位置也不是「用户摆的位置」，
   * 而是**实际参与过渡的那段帧区间** —— 素材余量不够时引擎会缩短过渡，
   * 时间线上就该照实显示，否则用户看到 0.6 秒的条、实际只过渡了 0.2 秒。
   */
  const transitionsByTrack = useMemo(() => {
    const map = new Map<string, AttachedTransition[]>()
    for (const item of listAttachedTransitions(timeline.clips, project.assets, project.fps)) {
      if(item.strip)continue
      const list = map.get(item.junction.trackId)
      if (list) list.push(item)
      else map.set(item.junction.trackId, [item])
    }
    return map
  }, [project.assets, project.fps, timeline.clips])

  const menuTransition = useMemo(() => {
    if (menu?.kind !== 'transition') return null
    return (
      transitionsByTrack
        .get(timeline.clips.find((clip) => clip.id === menu.slot.clipId)?.trackId ?? '')
        ?.find(
          (item) => item.slot.clipId === menu.slot.clipId && item.slot.edge === menu.slot.edge
        ) ?? null
    )
  }, [menu, timeline.clips, transitionsByTrack])

  useEffect(() => {
    const laneTrackId = (clientY: number): string | null => {
      const root = lanesRef.current
      const tracks = useEditor.getState().project.timelines.find(t => t.id === resolvedId)?.tracks ?? []
      if (!root || !tracks.length) return null
      const y = clientY - root.getBoundingClientRect().top - root.clientTop + root.scrollTop
      const index = trackAtOffset(offsetsRef.current, y)
      return tracks[index]?.id ?? null
    }
    /**
     * 拖播放头：总线即时广播（预览出图、播放头显示都跟它），store 按 SCRUB_COMMIT_MS 节流跟上，
     * 松手时（onUp）补一次精确值。
     */
    const scrubCommit = { last: 0, timer: 0, frame: -1 }
    const commitScrub = (): void => {
      if (scrubCommit.timer) {
        window.clearTimeout(scrubCommit.timer)
        scrubCommit.timer = 0
      }
      scrubCommit.last = performance.now()
      if (scrubCommit.frame >= 0 && ownsTimeline()) useEditor.getState().setPlayhead(scrubCommit.frame, resolvedId)
    }
    const scrubTo = (frame: number): void => {
      publishPlayhead(resolvedId, frame)
      scrubCommit.frame = frame
      const since = performance.now() - scrubCommit.last
      if (since >= SCRUB_COMMIT_MS) {
        commitScrub()
        return
      }
      if (!scrubCommit.timer) {
        scrubCommit.timer = window.setTimeout(() => {
          scrubCommit.timer = 0
          commitScrub()
        }, SCRUB_COMMIT_MS - since)
      }
    }
    /** 按「指针现在在哪」推进一次拖动。边缘自动滚动没有事件可用，也走这里 */
    const applyPointer = (clientX: number, clientY: number): void => {
      if (!ownsTimeline()) return
      const editor = useEditor.getState()
      if (scrubRef.current) {
        scrubTo(scrubFrameAt(clientX))
        return
      }
      const drag = dragRef.current
      if (!drag) return
      const tl = getTimeline(editor.project, resolvedId)
      const delta = Math.round((clientX - drag.originX) / editor.pixelsPerFrame)
      const thresh = snapThresholdFrames(editor.pixelsPerFrame, editor.project.fps)
      const targets = collectSnapFrames(tl.clips, [playheadOf(editor, resolvedId)], drag.clipId)
      if (drag.type === 'move') {
        const clip = tl.clips.find((item) => item.id === drag.clipId)
        if (!clip) return
        let start = drag.originStart + delta
        if (editor.snapEnabled) {
          start = snapClipPlacement(start, clipDurationFrames(clip), targets, thresh)
        }
        // moveClips 的位移是相对当前位置的：被挡住时组内相对关系不变，下一次会重新算
        const stepFrames = start - clip.startFrame
        const destTrackId = laneTrackId(clientY) ?? clip.trackId
        const fromIndex = tl.tracks.findIndex((item) => item.id === clip.trackId)
        const toIndex = tl.tracks.findIndex((item) => item.id === destTrackId)
        const trackDelta = fromIndex >= 0 && toIndex >= 0 ? toIndex - fromIndex : 0
        if (stepFrames === 0 && trackDelta === 0) return
        const result = editor.moveClips(drag.groupIds, stepFrames, trackDelta, resolvedId)
        if (result.ok) dragBlockedRef.current = ''
        else if (dragBlockedRef.current !== result.message) {
          dragBlockedRef.current = result.message
          editor.setStatus(result.message)
        }
        return
      }
      /**
       * 整体推动。
       *
       * `moveClips` 的位移是**相对当前位置**的，而这里手上的是「相对按下位置的总位移」，
       * 所以要记账：这一次只推 `想推的总量 - 已经推掉的量`。推完按参照片段的真实位置回填账本，
       * 被挡住（撞上锚点前面的片段）或被 0 帧夹住时账本就不会前进，松手前一直贴在极限位置上。
       */
      if (drag.type === 'spacer') {
        const wanted = delta
        const applied = drag.appliedShift ?? 0
        const step = wanted - applied
        if (step === 0) return
        const result = editor.moveClips(drag.groupIds, step, 0, resolvedId, '整体推动')
        const moved = getTimeline(useEditor.getState().project, resolvedId).clips.find(
          (item) => item.id === drag.clipId
        )
        drag.appliedShift = moved ? moved.startFrame - drag.originStart : applied
        if (result.ok) dragBlockedRef.current = ''
        else if (dragBlockedRef.current !== result.message) {
          dragBlockedRef.current = result.message
          editor.setStatus(result.message)
        }
        return
      }
      /**
       * 吸附，但先去掉 `exclude` 里那几帧。
       *
       * 涟漪 / 滚动 / 滑动动的都是一个**本身就是剪切点**的位置：这一刀的另一侧、或者紧贴的邻居，
       * 它们的端点正好等于当前位置，所以永远在吸附目标里。照直吸的后果是小幅拖动被吸回原处，
       * 而且操作一旦生效邻居跟着走、又在新位置上继续吸 —— 手感变成只能以吸附阈值为步长跳着走
       * （默认缩放下 5 帧，缩得很小时 15 帧），中间的值根本到不了。
       * 吸到**别的**轨道/别处的剪切点仍然有用，所以只摘掉当前这几帧，不是整个关掉吸附。
       */
      const snapAway = (frame: number, exclude: number[]): number => {
        if (!editor.snapEnabled) return Math.max(0, Math.round(frame))
        const skip = new Set(exclude)
        return snapFrame(frame, targets.filter((target) => !skip.has(target)), thresh)
      }
      /**
       * 涟漪出点：可以直接传「这一端应该落在哪一帧」的绝对值。
       * 片段末尾会跟着操作一起移动，所以 store 里算出来的位移天然就是剩下那一段增量，自带纠偏。
       */
      if (drag.type === 'ripple-out') {
        const current = tl.clips.find((item) => item.id === drag.clipId)
        if (!current) return
        const frame = snapAway(drag.originEnd + delta, [clipEndFrame(current)])
        const result = editor.rippleTrimClip(drag.clipId, 'out', frame, resolvedId)
        if (!result.ok && dragBlockedRef.current !== result.message) {
          dragBlockedRef.current = result.message
          editor.setStatus(result.message)
        }
        return
      }
      /**
       * 涟漪入点：左边缘**钉住不动**（涟漪的定义就是不在头上留空隙），改的是「从素材哪一帧开始」。
       * 锚点不动 ⇒ 没有可比对的绝对位置，只能靠账本传增量。
       */
      if (drag.type === 'ripple-in') {
        const before = tl.clips.find((item) => item.id === drag.clipId)
        if (!before) return
        const frame = snapAway(drag.originStart + delta, [before.startFrame])
        const wanted = frame - drag.originStart
        const applied = drag.appliedShift ?? 0
        const step = wanted - applied
        if (step === 0) return
        const result = editor.rippleTrimClip(drag.clipId, 'in', before.startFrame + step, resolvedId)
        const after = getTimeline(useEditor.getState().project, resolvedId).clips.find(
          (item) => item.id === drag.clipId
        )
        drag.appliedShift = applied + ((after?.inFrame ?? before.inFrame) - before.inFrame)
        if (!result.ok && dragBlockedRef.current !== result.message) {
          dragBlockedRef.current = result.message
          editor.setStatus(result.message)
        }
        return
      }
      /** 滚动剪辑：刀位跟着操作走，所以同样可以传绝对目标帧。 */
      if (drag.type === 'roll') {
        const current = tl.clips.find((item) => item.id === drag.clipId)
        if (!current) return
        const rollEdge = drag.rollEdge ?? 'out'
        const cut = rollEdge === 'in' ? current.startFrame : clipEndFrame(current)
        const frame = snapAway((drag.originCut ?? drag.originStart) + delta, [cut])
        const result = editor.rollEditAt(drag.clipId, rollEdge, frame, resolvedId)
        if (!result.ok && dragBlockedRef.current !== result.message) {
          dragBlockedRef.current = result.message
          editor.setStatus(result.message)
        }
        return
      }
      /**
       * 滑移：片段位置不动，所以也得记账。
       *
       * 方向按「抓住胶片往哪儿拖」来：往右拖 = 画面跟着往右走 = 露出的是素材里更早的内容，
       * 也就是入点出点一起**减小**。时间线上那条缩略图带会跟着光标走，手感和拖胶片一致。
       */
      if (drag.type === 'slip') {
        const wanted = -delta
        const applied = drag.appliedShift ?? 0
        const step = wanted - applied
        if (step === 0) return
        const before = tl.clips.find((item) => item.id === drag.clipId)
        if (!before) return
        const result = editor.slipClip(drag.clipId, step, resolvedId)
        const after = getTimeline(useEditor.getState().project, resolvedId).clips.find(
          (item) => item.id === drag.clipId
        )
        drag.appliedShift = applied + ((after?.inFrame ?? before.inFrame) - before.inFrame)
        if (!result.ok && dragBlockedRef.current !== result.message) {
          dragBlockedRef.current = result.message
          editor.setStatus(result.message)
        }
        return
      }
      /**
       * 滑动：片段位置会跟着操作走，所以**不需要**记账 ——
       * 「想去的绝对帧 - 它现在在的帧」天然就是剩下那一段增量，被两侧余量夹住时也自动收敛。
       */
      if (drag.type === 'slide') {
        const before = tl.clips.find((item) => item.id === drag.clipId)
        if (!before) return
        // 两侧邻居的端点都等于本段的首尾，两个都要摘掉，否则左右都被吸回原位
        const frame = snapAway(drag.originStart + delta, [before.startFrame, clipEndFrame(before)])
        const step = frame - before.startFrame
        if (step === 0) return
        const result = editor.slideClip(drag.clipId, step, resolvedId)
        if (!result.ok && dragBlockedRef.current !== result.message) {
          dragBlockedRef.current = result.message
          editor.setStatus(result.message)
        }
        return
      }
      if (drag.type === 'in') {
        let frame = drag.originStart + delta
        if (editor.snapEnabled) frame = snapFrame(frame, targets, thresh)
        editor.trimClip(drag.clipId, 'in', frame, resolvedId)
        return
      }
      let frame = drag.originEnd + delta
      if (editor.snapEnabled) frame = snapFrame(frame, targets, thresh)
      editor.trimClip(drag.clipId, 'out', frame, resolvedId)
    }

    /**
     * 边缘自动滚动。
     *
     * 拖到可视区边缘时，指针已经没地方去了 —— 原来这里什么都不做，于是「拖播放头到最右边
     * 想再往后走」只能先松手、手动滚、再抓一次。现在只要指针进了边缘 EDGE_ZONE，就每一帧
     * 把时间线往那个方向推一点，并按夹取后的指针位置重新推进拖动，播放头就贴着边缘一直走。
     *
     * 拖片段同样受用，但要**补偿锚点**：originX 是屏幕坐标，时间线滚了 shift 像素之后
     * 同一个屏幕 x 对应的帧多了 shift/ppf，不把 originX 反向平移的话片段会跟着滚动量一起飞。
     *
     * 滚动完立刻 syncRulerScroll：scroll 事件是异步派发的，而下一步就要按新的 scrollLeft
     * 算帧号，标尺得同一帧跟上，不然会看到标尺抖一下。
     */
    let edgeHandle = 0
    const edgeStep = (): void => {
      edgeHandle = 0
      const el = lanesRef.current
      if (!el || (!scrubRef.current && !dragRef.current)) return
      const view = lanesViewport()
      if (view) {
        const x = pointerRef.current.x
        // 越界深度：刚进入 EDGE_ZONE 时为 0，贴到边缘正好是 EDGE_ZONE，划出窗口还会更大
        const depth =
          x > view.right - EDGE_ZONE
            ? x - (view.right - EDGE_ZONE)
            : x < view.left + EDGE_ZONE
              ? x - (view.left + EDGE_ZONE)
              : 0
        if (depth !== 0) {
          // 线性加速：贴边约 12px/帧（≈700px/s），划出去继续加到 EDGE_SPEED_MAX
          const speed = Math.min(EDGE_SPEED_MAX, (Math.abs(depth) / EDGE_ZONE) * 12)
          const max = Math.max(0, el.scrollWidth - el.clientWidth)
          const before = view.scrollLeft
          el.scrollLeft = Math.max(0, Math.min(max, before + Math.sign(depth) * speed))
          const shift = el.scrollLeft - before
          if (shift !== 0) {
            syncRulerScroll(el.scrollLeft)
            if (dragRef.current) dragRef.current.originX -= shift
            applyPointer(pointerRef.current.x, pointerRef.current.y)
          }
        }
      }
      edgeHandle = requestAnimationFrame(edgeStep)
    }
    const stopEdgeScroll = (): void => {
      if (edgeHandle) {
        cancelAnimationFrame(edgeHandle)
        edgeHandle = 0
      }
    }

    const onMove = (event: globalThis.PointerEvent) => {
      pointerRef.current = { x: event.clientX, y: event.clientY }
      if (!scrubRef.current && !dragRef.current) return
      if (!edgeHandle) edgeHandle = requestAnimationFrame(edgeStep)
      applyPointer(event.clientX, event.clientY)
    }
    const onUp = () => {
      stopEdgeScroll()
      dragRef.current = null
      if (scrubRef.current) {
        // 松手：把最后的位置精确写进 store（拖动中 store 是节流跟上的），再结束拖动
        commitScrub()
        scrubCommit.frame = -1
        useEditor.getState().setScrubbing(false)
      }
      scrubRef.current = false
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      stopEdgeScroll()
      if (scrubCommit.timer) window.clearTimeout(scrubCommit.timer)
      if (scrubRef.current && useEditor.getState().projectEpoch === epoch) useEditor.getState().setScrubbing(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    // scrubFrameAt / lanesViewport / syncRulerScroll 只读 ref 和 store 现值，不需要进依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedId])

  /**
   * 右键菜单定位。
   *
   * 原来是直接 `left: menu.x; top: menu.y`，也就是不管在哪右键都「左上角对齐光标往右下展开」。
   * 时间线本来就贴着窗口底部，在靠下的轨道上右键时菜单下半截直接落到可视区外面，那些选项
   * 根本点不到。useFloatingMenu 会量出菜单真实尺寸再决定方向：放不下就翻到光标上方 / 左侧，
   * 实在放不下就贴边并让菜单内部滚动。
   */
  const menuAnchor = menu
    ? {
      x: menu.x,
      y: menu.y,
      key:
        menu.kind === 'clip'
          ? `clip:${menu.clipId}`
          : menu.kind === 'transition'
            ? `trans:${menu.slot.clipId}:${menu.slot.edge}`
            : menu.kind === 'lane'
              ? `lane:${menu.frame}:${menu.gap ? `${menu.gap.trackId}:${menu.gap.fromFrame}` : ''}`
              : `track:${menu.trackId}`
    }
    : null
  const { ref: menuRef, style: menuStyle } = useFloatingMenu<HTMLDivElement>(menuAnchor)

  useEffect(() => {
    if (!menu && !addOpen) return
    const close = () => {
      setMenu(null)
      setAddOpen(false)
    }
    // 菜单是 fixed 定位的，时间线一滚它就指着别的片段了，所以滚轮也一并关掉。
    // 菜单自己因为太高而内部滚动时不算，否则一滚就把自己关了。
    const onWheel = (event: WheelEvent): void => {
      if (menuRef.current?.contains(event.target as Node)) return
      close()
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('wheel', onWheel, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addOpen, menu])

  /** 右键点在空隙上：那段空隙、它所在的轨道、这条轨道上的全部空隙（「删除本轨道空隙」要报几处、多长） */
  const menuGap = menu?.kind === 'lane' ? (menu.gap ?? null) : null
  const menuGapLocked = Boolean(menuGap && timeline.tracks.find((track) => track.id === menuGap.trackId)?.locked)
  const menuGapSpans = menuGap ? (gapsByTrack.get(menuGap.trackId) ?? []) : []
  const gapSeconds = (frames: number): string => (frames / Math.max(1, project.fps)).toFixed(2)
  const menuClip = menu?.kind === 'clip' ? timeline.clips.find((clip) => clip.id === menu.clipId) : null
  const menuAsset = menuClip ? project.assets.find((asset) => asset.id === menuClip.assetId) : null
  const canUnlink = menuClip ? canDetachClipAudio(menuClip, menuAsset) || Boolean(menuClip.sound?.path && !menuClip.hasAudio) : false
  const canRelink = menuClip ? canRelinkClipAudio(menuClip, timeline.clips) : false
  /** 「移除分割」：同一条片段切出来、还紧挨着的前一段 / 后一段 */
  const menuJoin = menuClip ? splitJoinNeighbors(timeline.clips, menuClip.id) : { prev: null, next: null }
  const menuIsCompound = Boolean(menuAsset && menuAsset.kind === 'compound')
  /** 3D合成片段（复合片段 + 节点图）：双击 / 右键「进入」打开 3D合成页，「打开内部时间线」才进子时间线 */
  const menuIsScene3d = Boolean(menuClip && menuIsCompound && isScene3dClip(project, menuClip))
  const menuTrack = menu?.kind === 'track' ? timeline.tracks.find((track) => track.id === menu.trackId) : null
  const menuTrackHasClips = Boolean(menuTrack && timeline.clips.some((clip) => clip.trackId === menuTrack.id))
  const canDeleteMenuTrack = Boolean(
    menuTrack && !menuTrack.locked && canRemoveTrack(timeline.tracks, menuTrack.id)
  )

  // tabIndex=-1：能用代码聚焦、但不进 Tab 键序列（Tab 该在按钮之间走，不该停在整块面板上）
  return (
    <section className="tl" data-timeline-id={resolvedId} ref={rootRef} tabIndex={-1} onPointerDown={activate}>
      {marquee ? (
        <div
          className="tl-marquee"
          style={{
            left: Math.min(marquee.x0, marquee.x1),
            top: Math.min(marquee.y0, marquee.y1),
            width: Math.abs(marquee.x1 - marquee.x0),
            height: Math.abs(marquee.y1 - marquee.y0)
          }}
        />
      ) : null}
      <div className="tl-toolbar">
        {insideCompound ? (
          <button
            type="button"
            className="tl-btn tl-back"
            onClick={() => setStatus(exitCompoundTimeline().message)}
            title={`返回上一级时间线（${parentName}） · Ctrl+Shift+G`}
          >
            ← 返回上级
          </button>
        ) : null}
        {insideCompound ? (
          <nav className="tl-trail" title={trail.map((item) => item.name).join(' › ')}>
            {trail.map((item, index) => {
              const last = index === trail.length - 1
              return (
                <span key={item.id} className="tl-trail-part">
                  {index > 0 ? <i className="tl-trail-sep">›</i> : null}
                  {last ? (
                    <b className="tl-trail-current">{item.name}</b>
                  ) : (
                    <button
                      type="button"
                      className="tl-trail-link"
                      onClick={() => jumpToTrail(index)}
                      title={`回到 ${item.name}`}
                    >
                      {item.name}
                    </button>
                  )}
                </span>
              )
            })}
          </nav>
        ) : (
          <span className="tl-name" title={timeline.name}>
            {timeline.name}
          </span>
        )}
        <div className="tl-add" onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" className="tl-btn" onClick={() => setAddOpen((open) => !open)}>
            添加轨道 ▾
          </button>
          {addOpen ? (
            <div className="tl-add-menu">
              <button
                type="button"
                className="tl-menu-item"
                onClick={() => {
                  addTrack('video', resolvedId)
                  setAddOpen(false)
                }}
              >
                视频轨道
              </button>
              <button
                type="button"
                className="tl-menu-item"
                onClick={() => {
                  addTrack('audio', resolvedId)
                  setAddOpen(false)
                }}
              >
                音频轨道
              </button>
              <button
                type="button"
                className="tl-menu-item"
                onClick={() => {
                  addTrack('subtitle', resolvedId)
                  setAddOpen(false)
                }}
              >
                字幕轨道
              </button>
            </div>
          ) : null}
        </div>
        <span className="tl-sep" />
        {/*
          工具组（选择 / 剃刀 / 涟漪 / 滚动 / 滑移 / 整体推动）。
          单选语义用 role="radiogroup" + aria-checked 表达，键盘和读屏都能识别当前工具。
        */}
        <div
          className="tl-tools"
          role="group"
          aria-label="时间线工具"
          onPointerDown={(event) => event.stopPropagation()}
        >
          {TOOL_DEFS.map((tool) => (
            <button
              key={tool.key}
              type="button"
              /*
                用 aria-pressed 的「切换按钮组」而不是 radiogroup：
                radio 语义要求方向键能在组内移动焦点，这里没实现那套键盘导航，
                标成 radiogroup 反而是在骗读屏用户。切换按钮组只要求 Tab 能逐个到达，
                而这正是当前的行为。
              */
              aria-pressed={timelineTool === tool.key}
              aria-label={tool.label}
              className={`tl-tool-btn${timelineTool === tool.key ? ' is-on' : ''}`}
              title={toolTitle(tool.hint, tool.key, keyOverrides)}
              onClick={() => setTimelineTool(tool.key)}
            >
              <svg className="tl-tool-icon" viewBox="0 0 16 16" aria-hidden>
                {tool.icon}
              </svg>
            </button>
          ))}
        </div>
        <span className="tl-sep" />
        <button
          type="button"
          className="tl-btn"
          title={withShortcut('在播放头把选中片段切开', 'edit.split', keyOverrides)}
          onClick={splitAtPlayhead}
        >
          分割
        </button>
        <button
          type="button"
          className="tl-btn"
          title={withShortcut('在播放头把所有轨道上压着这一帧的片段一次切开', 'edit.splitAll', keyOverrides)}
          onClick={splitAllAtPlayhead}
        >
          全轨分割
        </button>
        {/* 「机剪气口」挪到了片段右键菜单，工具栏上不显示（不占位置）；要放回来把 SHOW_MACHINE_CUT_BUTTON 改成 true */}
        {SHOW_MACHINE_CUT_BUTTON ? (
          <button
            type="button"
            className="tl-btn"
            title={`选中一个片段后点它：按波形把超过 ${silenceSec}s 的静默段剪掉（不用 AI、不用转写）。阈值可在 设置 → AI 剪辑 里改。`}
            disabled={machineCutBusy || !selectedClipId}
            onClick={() => void machineCutSelected()}
          >
            {machineCutBusy ? '机剪中…' : '机剪气口'}
          </button>
        ) : null}
        <button
          type="button"
          className={`tl-btn${snapEnabled ? ' is-on' : ''}`}
          title={withShortcut('播放头、片段边缘和分割点互相吸附', 'timeline.snap', keyOverrides)}
          onClick={() => setSnapEnabled(!snapEnabled)}
        >
          吸附
        </button>
        <button
          type="button"
          className="tl-btn"
          disabled={!selectedClipId}
          title={withShortcut('把选中片段打包成复合片段并进入编辑', 'compound.create', keyOverrides)}
          onClick={() => setStatus(createCompoundHere().message)}
        >
          复合
        </button>
        <div className="tl-marker-tools" onPointerDown={(event) => event.stopPropagation()}>
          <select
            className="tl-marker-preset"
            value={MARKER_COLORS.includes(markerColor) ? markerColor : 'custom'}
            title="标记颜色预设"
            onChange={(event) => {
              if (event.target.value !== 'custom') setMarkerColor(event.target.value)
            }}
          >
            {MARKER_COLORS.map((color) => (
              <option key={color} value={color}>
                {`● ${color}`}
              </option>
            ))}
            {MARKER_COLORS.includes(markerColor) ? null : <option value="custom">{`● ${markerColor}`}</option>}
          </select>
          <ColorInput className="tl-marker-color" value={markerColor} title="自定义标记颜色" onChange={setMarkerColor} />
          <button
            type="button"
            className="tl-btn"
            title={withShortcut('在播放头位置给选中片段添加标记', 'edit.addMarker', keyOverrides)}
            onClick={addMarkerAtPlayhead}
          >
            标记
          </button>
        </div>
        <button
          type="button"
          className={`tl-btn${narrationLive ? ' is-on' : ''}`}
          title={
            narrationLive
              ? '正在录旁白：点开面板停止 / 放弃'
              : '旁白录音：用麦克风从播放头开始录，录完放到这条时间线的音频轨上，素材库里也有'
          }
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => toggleNarrationPanel(resolvedId)}
        >
          {narrationLive ? '● 旁白' : '旁白'}
        </button>
        {/* 时间码走命令式更新 + 12fps 节流：文字排版比改 transform 贵，30fps 刷没必要 */}
        <span className="tl-time" ref={timecodeRef}>
          {formatTimecode(playheadOf(useEditor.getState(), resolvedId), project.fps)}
        </span>
        <span className="tl-toolbar-spacer" />
        <div
          className="tl-zoom"
          onPointerDown={(event) => event.stopPropagation()}
          onWheel={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setPixelsPerFrame(pixelsPerFrame * (event.deltaY > 0 ? 1 / 1.18 : 1.18))
          }}
        >
          <button
            type="button"
            className="tl-zoom-btn"
            title={withShortcut('适应时间线：全部片段铺满可视区', 'timeline.zoomFit', keyOverrides)}
            onClick={fitTimelineZoom}
          >
            <svg className="tl-zoom-icon" viewBox="0 0 16 16" aria-hidden>
              <path
                d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className="tl-zoom-btn"
            title={withShortcut('缩小时间线', 'timeline.zoomOut', keyOverrides)}
            onClick={() => setPixelsPerFrame(pixelsPerFrame / 1.35)}
          >
            <ZoomIcon />
          </button>
          <input
            className="tl-zoom-slider"
            type="range"
            min="0"
            max="1000"
            step="1"
            value={zoomToSlider(pixelsPerFrame, sliderFloor)}
            onPointerDown={(event) => event.stopPropagation()}
            onChange={(event) => setPixelsPerFrame(sliderToZoom(Number(event.target.value), sliderFloor))}
          />
          <button
            type="button"
            className="tl-zoom-btn"
            title={withShortcut('放大时间线', 'timeline.zoomIn', keyOverrides)}
            onClick={() => setPixelsPerFrame(pixelsPerFrame * 1.35)}
          >
            <ZoomIcon plus />
          </button>
        </div>
        {/* 工具栏最右：导出。弹窗里可选编码器/码率，并勾选要导出的时间线（支持批量） */}
        <button
          type="button"
          className="tl-btn tl-export-btn"
          title={`${withShortcut('导出…', 'file.export', keyOverrides)}支持批量导出多条时间线`}
          disabled={busy}
          onClick={() => useEditor.getState().setExportOpen(true)}
        >
          <svg className="tl-export-icon" viewBox="0 0 16 16" aria-hidden>
            <path
              d="M8 10.5V2m0 0L5 5m3-3 3 3M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          导出
        </button>
      </div>
      <div className="tl-main">
        <div className="tl-corner">{project.fps}fps</div>
        <div
          className="tl-ruler-scroll"
          ref={rulerRef}
          onPointerDown={(event) => {
            if (event.button !== 0) return
            beginScrub(event.clientX, event.currentTarget, event.pointerId)
          }}
        >
          <div className="tl-ruler" style={{ width, height: 30 }}>
            {/*
              刻度左右各多画 RULER_OVERSCAN：store 里的 scrollX 是节流写入的，连续跟随时会
              比 DOM 滞后一两拍，没有这段余量的话右边缘会短暂缺一截刻度。
            */}
            <Ruler
              pxPerFrame={pixelsPerFrame}
              fps={project.fps}
              scrollX={Math.max(0, scrollX - RULER_OVERSCAN)}
              viewW={viewW + RULER_OVERSCAN * 2}
              contentEnd={Math.max(duration, width / pixelsPerFrame)}
            />
            <PlayheadLayer timelineId={resolvedId} pixelsPerFrame={pixelsPerFrame}>
              <div
                className="playhead-head"
                onPointerDown={(event) => {
                  event.stopPropagation()
                  if (event.button !== 0) return
                  beginScrub(event.clientX, event.currentTarget, event.pointerId)
                }}
              />
            </PlayheadLayer>
          </div>
        </div>
        <div className="tl-head-scroll" ref={headsRef}>
          {/*
            内容层。高度和右侧 .tl-lanes 取同一个 lanesHeight，纵向由 syncHeadScroll 平移
            （见那里的注释：不能用 scrollTop 同步，会被滚动条尺寸差夹出几像素错位）。
          */}
          <div className="tl-heads" style={{ height: lanesHeight, paddingTop: rows.top, boxSizing: 'border-box' }}>
            {visibleTracks.map((track, offset) => {
              const index = rows.start + offset
              const kind = laneKinds[index]
              return (
                <TrackHead
                  key={track.id}
                  track={track}
                  kind={kind}
                  selected={selectedTrackId === track.id}
                  height={trackLaneHeight(kind, track.audioFolded)}
                  onSelect={() => selectTrack(track.id)}
                  onToggle={(key) => toggleTrack(track.id, key, resolvedId)}
                  onContextMenu={(event) => {
                    activate()
                    setMenu({ kind: 'track', x: event.clientX, y: event.clientY, trackId: track.id })
                  }}
                />
              )
            })}
          </div>
        </div>
        <div
          className="tl-lanes-scroll"
          data-timeline-id={resolvedId}
          ref={lanesRef}
          /* 光标形状按工具走：CSS 里用 [data-tool=...] 选，省得给每条片段算一遍内联样式 */
          data-tool={timelineTool}
          onScroll={onLaneScroll}
          onPointerDown={onMarqueePointerDown}
          onPointerMove={(event) => paintRazorGuide(event.clientX)}
          onPointerLeave={() => paintRazorGuide(null)}
        >
          <div
            className="tl-lanes"
            ref={lanesContentRef}
            style={{ width, height: lanesHeight, paddingTop: rows.top, boxSizing: 'border-box' }}
            // 片段、转场自己的右键菜单都 stopPropagation 了，能冒泡到这里的只有空白处
            onContextMenu={onLanesContextMenu}
          >
            {visibleTracks.map((track, offset) => {
              const index = rows.start + offset
              const kind = laneKinds[index]
              const folded = kind === 'mixed' && Boolean(track.audioFolded)
              const laneH = trackLaneHeight(kind, track.audioFolded)
              return (
                <div
                  key={track.id}
                  data-track-id={track.id}
                  className={`tl-lane tl-lane--${kind}${folded ? ' tl-lane--folded' : ''}`}
                  style={{ width, height: laneH }}
                  onPointerDown={(event) => onLanePointerDown(event, track.id)}
                  onDragOver={acceptDrop}
                  onDrop={(event) => dropOnTrack(event, track.id, event.currentTarget)}
                >
                  {/* 选中的空隙：只画一块高亮，不接事件（点选、右键都由轨道按帧位判断） */}
                  {liveGap && liveGap.trackId === track.id ? (
                    <div
                      className="tl-gap-selected"
                      style={{
                        left: liveGap.fromFrame * pixelsPerFrame,
                        width: Math.max(2, (liveGap.toFrame - liveGap.fromFrame) * pixelsPerFrame)
                      }}
                    />
                  ) : null}
                  {(clipsByTrack.get(track.id) ?? [])
                    .filter((clip) => {
                      // 「隐」藏起来的效果 / 贴纸 / 动效不从轨道上拿掉（以前直接不画了，像被删了一样），按隐藏片段画成半透明
                      // 可视区外的不画（见 cullFrames）
                      return !(folded && !clip.hasVideo && clip.hasAudio) && clipInView(clip)
                    })
                    .map((clip) => {
                      const asset = assetById.get(clip.assetId)
                      const linked = clip.hasVideo && clip.hasAudio
                      /**
                       * 能画缩略图的只有真正有画面文件的素材（视频按时间抽帧，图片就是它自己，见 lib/filmstrip）。
                       * 动效/效果/贴纸/转场/字幕/复合片段抽不出帧，铺一层占位图只会变成噪点。
                       */
                      const hasThumb =
                        clip.hasVideo && (asset?.kind === 'video' || asset?.kind === 'image')
                      const clipClass = [
                        'clip',
                        asset?.kind === 'motion'
                          ? 'motion'
                          : asset?.kind === 'effect'
                            ? 'effect'
                            : asset?.kind === 'sticker'
                              ? 'sticker'
                              : asset?.kind === 'transition'
                                ? 'transition'
                                : asset?.kind === 'subtitle'
                                  ? 'subtitle'
                                  : asset?.kind === 'compound'
                                    ? isEffectChainAsset(asset)
                                      ? 'compound compound--fx'
                                      : 'compound'
                                    : linked
                                      ? 'clip--av'
                                      : clip.hasAudio
                                        ? 'audio'
                                        : 'video',
                        kind === 'mixed' && !folded && !linked && clip.hasVideo ? 'clip--on-mixed-video' : '',
                        kind === 'mixed' && !folded && !linked && clip.hasAudio ? 'clip--on-mixed-audio' : '',
                        clip.hidden || clipHiddenByTrackFx(track, asset) ? 'clip--hidden' : '',
                        selectedClipId === clip.id ? 'selected' : '',
                        selectedClipIds.includes(clip.id) && selectedClipId !== clip.id
                          ? 'selected-multi'
                          : ''
                      ]
                        .filter(Boolean)
                        .join(' ')
                      return (
                        <div
                          key={clip.id}
                          data-clip-id={clip.id}
                          className={clipClass}
                          style={{
                            left: clip.startFrame * pixelsPerFrame,
                            width: Math.max(16, clipDurationFrames(clip) * pixelsPerFrame)
                          }}
                          onMouseDown={(event) => onClipMouseDown(event, clip.id, 'move')}
                          title={
                            asset?.kind === 'compound'
                              ? isEffectChainAsset(asset)
                                ? `${asset.name} · 作用在下层画面上，链内自下而上叠加 · 双击进入编辑`
                                : isScene3dClip(project, clip)
                                  ? `${asset.name} · 3D合成 · 双击进入 3D合成页`
                                  : `${asset.name} · 双击进入编辑`
                              : (asset?.name ?? undefined)
                          }
                          onDoubleClick={() => {
                            if (asset?.kind === 'compound') setStatus(openCompoundClip(clip.id).message)
                          }}
                          onContextMenu={(event) => onClipContextMenu(event, clip.id)}
                          onDragOver={acceptDrop}
                          onDrop={(event) => {
                            const effectId = readEffectId(event.dataTransfer)
                            const stickerId = readStickerId(event.dataTransfer)
                            const motionId = readMotionId(event.dataTransfer)
                            const transitionId = readTransitionId(event.dataTransfer)
                            if (!effectId && !stickerId && !motionId && !transitionId) return
                            event.preventDefault()
                            event.stopPropagation()
                            activate()
                            const lane = event.currentTarget.parentElement
                            const frame = lane
                              ? frameFromEvent(event, lane)
                              : clip.startFrame
                            if (effectId) placeEffect(track.id, frame, effectId)
                            else if (transitionId) placeTransition(track.id, frame, transitionId)
                            else if (stickerId) placeSticker(track.id, frame, stickerId)
                            else if (motionId) placeMotion(track.id, frame, motionId)
                          }}
                        >
                          <span
                            className="handle left"
                            onMouseDown={(event) => onClipMouseDown(event, clip.id, 'in')}
                          />
                          {/*
                            缩略图条放在最前面：它靠 DOM 顺序待在波形层下面，
                            所以波形、音量曲线、标记、选中框都画在它之上，不用给谁调 z-index。
                            只给真正有画面的素材画（动效/效果/贴纸/字幕/复合片段抽不出帧，
                            铺一层占位图只会变成噪点）。
                          */}
                          {/*
                            音视频联动片段**展开时**上下分带，缩略图只占上半（下半是音频带 + 波形）；
                            折叠时音频带被 CSS 隐藏、片段占满整条轨道（见 .tl-lane--folded 的规则），
                            缩略图这时要铺满，否则只画半截、下半是空的。
                          */}
                          {hasThumb && asset ? (
                            <ClipThumbLayer
                              key={asset.id + ':' + (asset.proxyPath ?? asset.path)}
                              clip={clip}
                              asset={asset}
                              fps={Math.max(1, project.fps)}
                              style={linked && !folded ? { bottom: '50%' } : undefined}
                            />
                          ) : null}
                          {/*
                            折叠时不画波形和音量曲线：折叠就是「把音频细节收起来」，
                            44px 高里再叠一层波形 + 一条曲线只会糊在缩略图上。
                            要编辑音量就先展开（轨头的折叠按钮），展开后音频带独占下半，
                            波形和曲线都有完整高度。
                          */}
                          {clip.hasAudio && asset && !folded ? (
                            <AudioClipLayers
                              clip={clip}
                              // 复合片段没有单一音频文件，画不出波形，但音量曲线照样要能编辑
                              assetPath={asset.kind === 'compound' ? '' : asset.proxyPath ?? asset.path}
                              // 波形覆盖整条素材，要按素材时长决定采样密度、再按片段 in/out 切片
                              assetDurationFrames={asset.durationFrames}
                              fps={Math.max(1, project.fps)}
                              speed={speedWindows.get(clip.id) ?? null}
                              // 走到这里必然是展开态（上面的条件挡了折叠），联动片段占下半
                              style={linked ? { top: '50%' } : undefined}
                            />
                          ) : null}
                          {/* 联动片段的上下色带只做颜色区分，名字统一由 .clip-label 画在左上角 */}
                          {linked ? (
                            <>
                              <span className="clip-band clip-band--video" />
                              <span className="clip-band clip-band--audio" />
                            </>
                          ) : null}
                          {/*
                            名字必须是独立元素而不是裸文本：缩略图层是绝对定位的，
                            会盖在裸文本之上，只有成为可定位元素才能靠 z-index 压回最上面。
                          */}
                          <span className="clip-label">
                            {clip.element?.label ?? asset?.name ?? clip.id}
                            {clip.hasAudio && audioSummary(clip) ? (
                              <em className="clip-audio-badge"> {audioSummary(clip)}</em>
                            ) : null}
                            {/* 动效 / 贴纸自带的声音（clip.sound）：片段上没有波形，用一个小标记告诉用户它会响 */}
                            {!clip.hasAudio && clip.sound?.path ? (
                              <em className="clip-audio-badge" title="自带声音（动效文档里设计的音效）：跟着片段走；Ctrl+U 分离成音效片段，属性面板里能关掉">
                                {' '}♪{clip.volume !== undefined && clip.volume < 0.999 ? ` ${Math.round(clip.volume * 100)}%` : ''}
                              </em>
                            ) : null}
                          </span>
                          {(clip.markers ?? []).map((marker, index) => {
                            const markerSelected =
                              selectedMarker?.clipId === clip.id && selectedMarker.index === index
                            return (
                              <i
                                key={`${marker.frame}-${index}`}
                                className={`clip-marker${markerSelected ? ' is-on' : ''}`}
                                style={{ left: marker.frame * pixelsPerFrame, background: marker.color }}
                                title="点击选中 · 拖动移动"
                                onMouseDown={(event) => {
                                  setSelectedMarker({ clipId: clip.id, index })
                                  beginMarkerDrag(event, clip.id, index, clip.startFrame, marker.frame)
                                }}
                              />
                            )
                          })}
                          <span
                            className="handle right"
                            onMouseDown={(event) => onClipMouseDown(event, clip.id, 'out')}
                          />
                        </div>
                      )
                    })}
                  {/*
                    交接点转场：画在两个片段之间，压着剪切点，层级在片段之上。
                    它不是片段，所以不在上面那个 clips.map 里，也不占轨道空间。
                  */}
                  {(track.fxHidden ? [] : transitionsByTrack.get(track.id) ?? []).map((item) => {
                    const def = transitionAssetById(item.transition.id)
                    const name = def?.name ?? item.transition.id
                    const selected =
                      selectedTransition?.clipId === item.slot.clipId &&
                      selectedTransition.edge === item.slot.edge
                    const align = item.transition.align ?? 'center'
                    const fade = !item.junction.out || !item.junction.inn
                    // 解不出窗口（两侧片段太短）时退化成剪切点上的一个小标记，样式上点名
                    const window = item.plan?.window ?? {
                      startFrame: item.junction.cutFrame,
                      endFrame: item.junction.cutFrame
                    }
                    /**
                     * 条宽就是实际过渡的长度，但有个 22px 的下限：缩得很小或者压根解不出窗口时，
                     * 按真实宽度画出来只有几像素，用户既看不见也点不到 —— 那就成了「转场没加上」。
                     * 触底时以剪切点居中，避免整条压住某一侧的裁剪手柄。
                     */
                    const natural = (window.endFrame - window.startFrame) * pixelsPerFrame
                    const width = Math.max(22, natural)
                    const left =
                      natural >= width
                        ? window.startFrame * pixelsPerFrame
                        : ((window.startFrame + window.endFrame) / 2) * pixelsPerFrame - width / 2
                    // 太窄时名字只会变成一串省略号，占掉本来要留给拖拽把手的位置
                    const showName = width >= 56
                    const sec = item.plan
                      ? (item.plan.window.endFrame - item.plan.window.startFrame) /
                      Math.max(1, project.fps)
                      : 0
                    /**
                                     * 落位必须如实说：转场不改片段长度，所以余量不够时窗口会整体挪进
                                     * 可用余量里（`plan.shift`）。不写出来的话，用户看到一条没落在
                                     * 剪切点上的条子只能猜。
                                     */
                    const placement = item.plan
                      ? `剪切点前 ${Math.max(0, item.plan.cutFrame - item.plan.window.startFrame)} 帧 / 后 ${Math.max(0, item.plan.window.endFrame - item.plan.cutFrame)} 帧`
                      : ''
                    const title = item.plan
                      ? `${name} · ${sec.toFixed(2)} 秒 · ${fade
                        ? item.junction.out
                          ? '出场（淡向下层/黑场）'
                          : '进场（从下层/黑场来）'
                        : align === 'center'
                          ? '横跨剪切点'
                          : align === 'start'
                            ? '落在后一段开头'
                            : '落在前一段结尾'
                      }\n实际落位：${placement}${item.plan.shift !== 0
                        ? `（为了两侧都用真实帧，已整体${item.plan.shift < 0 ? '往左' : '往右'}挪 ${Math.abs(item.plan.shift)} 帧）`
                        : ''
                      }${item.plan.stalled ? '\n两侧余量都不够，过渡里有重复帧' : ''}\n拖两侧改时长 · 右键更多`
                      : `${name} · 两侧片段太短，做不出过渡`
                    return (
                      <div
                        key={`${item.slot.clipId}:${item.slot.edge}`}
                        className={[
                          'tl-trans',
                          selected ? 'is-selected' : '',
                          fade ? 'tl-trans--fade' : '',
                          !item.plan ? 'tl-trans--dead' : item.plan.stalled ? 'tl-trans--stalled' : ''
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        style={{ left, width }}
                        title={title}
                        role="button"
                        tabIndex={0}
                        aria-label={`转场 ${name}`}
                        aria-pressed={selected}
                        onMouseDown={(event) => {
                          event.stopPropagation()
                          activate()
                          selectTransition(item.slot)
                        }}
                        onKeyDown={(event) => {
                          // 键盘也要能选中、改时长、删除：这条小条是唯一的转场入口
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            selectTransition(item.slot)
                            return
                          }
                          if (event.key === 'Delete' || event.key === 'Backspace') {
                            event.preventDefault()
                            removeTransition(item.slot, resolvedId)
                            return
                          }
                          const step =
                            event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
                          if (!step) return
                          event.preventDefault()
                          setTransitionDuration(
                            item.slot,
                            item.transition.durationFrames + step * (event.shiftKey ? 5 : 1),
                            resolvedId
                          )
                        }}
                        onContextMenu={(event) => {
                          event.preventDefault()
                          event.stopPropagation()
                          activate()
                          selectTransition(item.slot)
                          setMenu({
                            kind: 'transition',
                            x: event.clientX,
                            y: event.clientY,
                            slot: item.slot
                          })
                        }}
                        onDragOver={acceptDrop}
                        onDrop={(event) => {
                          // 往已有转场上拖另一条转场 = 换预设，位置不动
                          const next = readTransitionId(event.dataTransfer)
                          if (!next) return
                          event.preventDefault()
                          event.stopPropagation()
                          activate()
                          useEditor.getState().attachTransition(next, item.slot, resolvedId)
                        }}
                      >
                        <span
                          className="tl-trans-grip left"
                          onMouseDown={(event) => beginTransitionResize(event, item, 'left')}
                        />
                        {showName ? <span className="tl-trans-name">{name}</span> : null}
                        <span
                          className="tl-trans-grip right"
                          onMouseDown={(event) => beginTransitionResize(event, item, 'right')}
                        />
                      </div>
                    )
                  })}
                </div>
              )
            })}
            {/*
              轨道区里的播放头**只是一条参考线**，不接鼠标（.playhead 是 pointer-events:none）。
              原来这里挂了个 13px 宽的 .playhead-hit 抓手，它的层级在片段之上，于是播放头附近
              有一条带子会吃掉点击：播放头停在片段边缘时连裁剪把手都抓不到。
              拖播放头统一走上面的标尺（点标尺任意位置定位，五边形随便抓）。
            */}
            <PlayheadLayer
              timelineId={resolvedId}
              pixelsPerFrame={pixelsPerFrame}
              className="playhead--lanes"
              style={{ height: '100%' }}
            />
            {/*
              剃刀参考线：只在剃刀工具下存在，位置由 paintRazorGuide 命令式写 transform。
              pointer-events:none（见 CSS），否则这条线会挡住它自己指着的那条片段，点不下去。
              初始 opacity:0 —— 切到剃刀但光标还没进轨道区时不该先画一条线在原点上。
            */}
            {timelineTool === 'razor' ? (
              <div className="tl-razor-guide" ref={razorRef} style={{ opacity: 0 }} />
            ) : null}
          </div>
        </div>
      </div>
      {menu?.kind === 'clip' ? (
        <div
          ref={menuRef}
          className="tl-menu"
          style={menuStyle}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {frameMenuItems(menu.frame)}
          <span className="tl-menu-sep" />
          {menuIsCompound ? (
            <>
              {menuIsScene3d ? (
                <>
                  <span className="tl-menu-wrap" title={scene3dOn ? undefined : experimentalOffMessage('scene3d')}>
                    <button
                      type="button"
                      className="tl-menu-item"
                      disabled={!scene3dOn}
                      onClick={() => {
                        setStatus(openScene3dForClip(menu.clipId).message)
                        setMenu(null)
                      }}
                    >
                      进入 3D合成（双击也可以）{scene3dOn ? '' : ' · 实验功能未开启'}
                    </button>
                  </span>
                  <button
                    type="button"
                    className="tl-menu-item"
                    onClick={() => {
                      setStatus(enterCompoundClip(menu.clipId).message)
                      setMenu(null)
                    }}
                  >
                    打开内部时间线（细剪每一层）
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="tl-menu-item"
                  onClick={() => {
                    setStatus(enterCompoundClip(menu.clipId).message)
                    setMenu(null)
                  }}
                >
                  进入复合片段（双击也可以）
                </button>
              )}
              <button
                type="button"
                className="tl-menu-item"
                onClick={() => {
                  setStatus(dissolveCompoundClip(menu.clipId).message)
                  setMenu(null)
                }}
              >
                解散复合片段
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="tl-menu-item"
                onClick={() => {
                  setStatus(createCompoundHere().message)
                  setMenu(null)
                }}
              >
                {selectedClipIds.length > 1
                  ? `建立复合片段（${selectedClipIds.length} 个片段）`
                  : '建立复合片段'}
              </button>
              <span
                className="tl-menu-wrap"
                title={
                  scene3dOn
                    ? '选中的片段收进一个 3D合成：每层画面一张平面，默认摄像机下和原来一样；建好直接打开 3D合成页'
                    : experimentalOffMessage('scene3d')
                }
              >
                <button
                  type="button"
                  className="tl-menu-item"
                  disabled={!scene3dOn}
                  onClick={() => {
                    setStatus(createScene3dFromSelection().message)
                    setMenu(null)
                  }}
                >
                  {selectedClipIds.length > 1 ? `新建 3D合成（${selectedClipIds.length} 个片段）` : '新建 3D合成'}
                  {scene3dOn ? '' : ' · 实验功能未开启'}
                </button>
              </span>
            </>
          )}
          {insideCompound ? (
            <button
              type="button"
              className="tl-menu-item"
              onClick={() => {
                setStatus(exitCompoundTimeline().message)
                setMenu(null)
              }}
            >
              ← 返回上级时间线
            </button>
          ) : null}
          <span className="tl-menu-sep" />
          <div className="tl-menu-row">
            <span>标记颜色</span>
            <ColorInput value={markerColor} onChange={setMarkerColor} />
          </div>
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              useEditor.getState().freezeFrameAtPlayhead(menu.clipId)
              setMenu(null)
            }}
          >
            画面定格（在播放头分割插入）
          </button>
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              addMarkerAtPlayhead()
              setMenu(null)
            }}
          >
            {withShortcut('在播放头加标记', 'edit.addMarker', keyOverrides)}
          </button>
          <button
            type="button"
            className="tl-menu-item"
            disabled={!selectedMarker}
            onClick={() => {
              deleteSelectedMarker()
              setMenu(null)
            }}
          >
            删除选中的标记
          </button>
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              clearSelectedMarkers()
              setMenu(null)
            }}
          >
            清空本片段标记
          </button>
          <button
            type="button"
            className="tl-menu-item"
            disabled={!canUnlink}
            onClick={() => {
              // 动效 / 贴纸自带的声音分离成音效片段；普通视频走原来的分离音频
              unlinkSelectedAudioOrSound()
              setMenu(null)
            }}
          >
            分离音频
          </button>
          <button
            type="button"
            className="tl-menu-item"
            disabled={!canRelink}
            onClick={() => {
              // 分离出去的动效声音走「收回来」；普通视频走原来的恢复音频
              relinkSelectedAudioOrSound()
              setMenu(null)
            }}
          >
            恢复音频
          </button>
          {menuClip?.hasVideo && menuAsset?.kind === 'video' ? (
            <>
              <button
                type="button"
                className="tl-menu-item"
                title="片段的声音去掉（已经分离出去的音频片段一起删），画面不动"
                onClick={() => {
                  const ids = selectedClipIds.includes(menu.clipId) ? selectedClipIds : [menu.clipId]
                  setMenu(null)
                  setStatus(useEditor.getState().keepClipStreams(ids, 'video', resolvedId).message)
                }}
              >
                只保留画面（去掉声音）
              </button>
              <button
                type="button"
                className="tl-menu-item"
                title="声音留在音频轨上，画面片段删掉"
                onClick={() => {
                  const ids = selectedClipIds.includes(menu.clipId) ? selectedClipIds : [menu.clipId]
                  setMenu(null)
                  setStatus(useEditor.getState().keepClipStreams(ids, 'audio', resolvedId).message)
                }}
              >
                只保留声音（删掉画面）
              </button>
              <button
                type="button"
                className="tl-menu-item"
                title="添加与这段画面等长的口型效果，选一条声音轨就能预览。首次使用会定位嘴唇，原片和声音保持不变。"
                onClick={() => {
                  setMenu(null)
                  const at = livePlayhead(resolvedId, playheadOf(useEditor.getState(), resolvedId))
                  if (at < menuClip.startFrame || at >= clipEndFrame(menuClip)) setPlayhead(menuClip.startFrame, resolvedId)
                  addEffectToTrack(LIVE_LIP_ID, menuClip.trackId, menuClip.startFrame, resolvedId, { durationFrames: clipDurationFrames(menuClip) })
                  void import('../layout/flexLayout').then(({ selectPanelTab }) => selectPanelTab('preview'))
                }}
              >
                实时口型（快速添加）
              </button>
              <button
                type="button"
                className="tl-menu-item"
                title="选择驱动音轨和本人模型，实时预览或离线生成"
                onClick={() => {
                  setLipSyncClipId(menu.clipId)
                  setMenu(null)
                }}
              >
                AI 对口型（实时预览 / 离线生成）…
              </button>
            </>
          ) : null}
          {menuClip?.hasAudio && menuAsset?.hasAudio ? (
            <span
              className="tl-menu-wrap"
              title={
                isSynthesizedAsset(menuAsset)
                  ? synthesizedSkipMessage(menuAsset)
                  : `按波形把这段里超过 ${silenceSec}s 的静默段剪掉（不用 AI、不用转写，可撤销）。阈值在 设置 → AI 剪辑 里改。`
              }
            >
              <button
                type="button"
                className="tl-menu-item"
                disabled={machineCutBusy || isSynthesizedAsset(menuAsset)}
                onClick={() => {
                  const clipId = menuClip.id
                  setMenu(null)
                  void machineCutSelected(clipId)
                }}
              >
                {machineCutBusy ? '机剪中…' : '机剪气口（剪掉静默段）'}
              </button>
            </span>
          ) : null}
          {menuClip?.hasAudio && menuAsset?.hasAudio ? (
            <span
              className="tl-menu-wrap"
              title={
                isSynthesizedAsset(menuAsset)
                  ? synthesizedSkipMessage(menuAsset)
                  : '选好方式（AI 判断 / 本地规则、剪紧 / 统一压短、去语气词 / 说错重来）先出清单，勾好再剪，可撤销'
              }
            >
              <button
                type="button"
                className="tl-menu-item"
                disabled={isSynthesizedAsset(menuAsset)}
                onClick={() => {
                  setSmartPauseClipId(menuClip.id)
                  setMenu(null)
                }}
              >
                AI 剪气口…
              </button>
            </span>
          ) : null}
          {menuClip?.hasAudio ? (
            <button
              type="button"
              className="tl-menu-item"
              onClick={() => {
                setBeatClipId(menuClip.id)
                setMenu(null)
              }}
            >
              音频节拍检测…
            </button>
          ) : null}
          {menuClip?.hasAudio && !menuClip.hasVideo && menuAsset?.kind === 'audio' ? (
            <button
              type="button"
              className="tl-menu-item"
              title="按节拍和小节线剪：太长删中段、太短重复中段，结尾落在画面最后一帧（原曲留在素材库，可撤销）"
              onClick={() => {
                const clipId = menuClip.id
                setMenu(null)
                void fitMusicClip(clipId, { timelineId: resolvedId }).then((result) => setStatus(result.message))
              }}
            >
              配乐适配到画面长度
            </button>
          ) : null}
          {menuAsset?.musicFit ? (
            <button
              type="button"
              className="tl-menu-item"
              onClick={() => {
                const clipId = menuClip?.id
                setMenu(null)
                if (clipId) void restoreMusicFit(clipId, resolvedId).then((result) => setStatus(result.message))
              }}
            >
              还原原曲（{menuAsset.musicFit.sourceName ?? '适配前'}）
            </button>
          ) : null}
          {menuClip ? (
            <button
              type="button"
              className="tl-menu-item"
              onClick={() => {
                toggleSelectedClipHidden(menuClip.id, resolvedId)
                setMenu(null)
              }}
            >
              {menuClip?.hidden ? '显示' : '隐藏'}
            </button>
          ) : null}
          <span className="tl-menu-sep" />
          {/*
            复制/粘贴也放进右键菜单，不只依赖 Ctrl+C / Ctrl+V。
            快捷键挂在 window 的 keydown 上，焦点落在某些子面板里时不一定拿得到；
            而右键菜单是确定可达的入口，顺带也让这个功能能被发现。
          */}
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              copySelectedClips()
              setMenu(null)
            }}
          >
            {withShortcut('复制片段', 'edit.copy', keyOverrides)}
          </button>
          <button
            type="button"
            className="tl-menu-item"
            disabled={!hasClipboard}
            onClick={() => {
              pasteAtPlayhead()
              setMenu(null)
            }}
          >
            {withShortcut('在播放头粘贴', 'edit.paste', keyOverrides)}
          </button>
          <span className="tl-menu-sep" />
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              splitAtPlayhead()
              setMenu(null)
            }}
          >
            在播放头分割（S）
          </button>
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              splitAllAtPlayhead()
              setMenu(null)
            }}
          >
            {withShortcut('全轨分割', 'edit.splitAll', keyOverrides)}
          </button>
          {/*
            移除分割：只认「同一条片段切出来 + 时间线上紧挨着 + 素材里也接得上」的相邻段。
            不满足时灰掉而不是藏起来，悬停说明为什么连不回去。
          */}
          <span
            className="tl-menu-wrap"
            title={
              menuJoin.prev || menuJoin.next
                ? '把切开的两段连回一条（分离出去的音频跟着连）；以前面那段的属性为准'
                : '只有同一条片段切出来、而且还紧挨着（中间没删过、没挪开）的两段才能连回去'
            }
          >
            <button
              type="button"
              className="tl-menu-item"
              disabled={!menuJoin.prev}
              onClick={() => {
                const clipId = menu.clipId
                setMenu(null)
                const result = useEditor.getState().joinSplitClips(clipId, 'prev', resolvedId)
                setStatus(result.message)
              }}
            >
              {withShortcut('移除分割（和前一段连接）', 'edit.joinPrev', keyOverrides)}
            </button>
          </span>
          <span className="tl-menu-wrap">
            <button
              type="button"
              className="tl-menu-item"
              disabled={!menuJoin.next}
              onClick={() => {
                const clipId = menu.clipId
                setMenu(null)
                const result = useEditor.getState().joinSplitClips(clipId, 'next', resolvedId)
                setStatus(result.message)
              }}
            >
              {withShortcut('移除分割（和后一段连接）', 'edit.joinNext', keyOverrides)}
            </button>
          </span>
          {menuJoin.prev && menuJoin.next ? (
            <button
              type="button"
              className="tl-menu-item"
              onClick={() => {
                const clipId = menu.clipId
                setMenu(null)
                setStatus(useEditor.getState().joinSplitClips(clipId, 'all', resolvedId).message)
              }}
            >
              移除这一串的全部分割
            </button>
          ) : null}
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              deleteSelected()
              setMenu(null)
            }}
          >
            {/* 把数量写出来：删之前就能看清这一下会删掉几段（多选右键曾被收敛成单选） */}
            {selectedClipIds.length > 1 ? `删除（${selectedClipIds.length} 个片段）` : '删除'}
          </button>
        </div>
      ) : null}
      {menu?.kind === 'transition' && menuTransition ? (
        <div
          ref={menuRef}
          className="tl-menu"
          style={menuStyle}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className="tl-menu-title">
            转场 · {transitionAssetById(menuTransition.transition.id)?.name ?? menuTransition.transition.id}
          </div>
          {menuTransition.junction.out && menuTransition.junction.inn
            ? (
              [
                { key: 'center', label: '横跨剪切点' },
                { key: 'start', label: '落在后一段开头' },
                { key: 'end', label: '落在前一段结尾' }
              ] as Array<{ key: TransitionAlign; label: string }>
            ).map((option) => (
              <button
                key={option.key}
                type="button"
                className="tl-menu-item"
                onClick={() => {
                  setTransitionAlign(menuTransition.slot, option.key, resolvedId)
                  setMenu(null)
                }}
              >
                {(menuTransition.transition.align ?? 'center') === option.key ? '● ' : '○ '}
                {option.label}
              </button>
            ))
            : null}
          {[0.3, 0.5, 1, 1.5].map((sec) => {
            const frames = Math.max(2, Math.round(sec * project.fps))
            const capacity = transitionCapacityFrames(
              menuTransition.junction,
              menuTransition.transition.align ?? 'center'
            )
            return (
              <button
                key={sec}
                type="button"
                className="tl-menu-item"
                disabled={frames > capacity}
                onClick={() => {
                  setTransitionDuration(menuTransition.slot, frames, resolvedId)
                  setMenu(null)
                }}
              >
                时长 {sec} 秒{frames > capacity ? '（片段太短）' : ''}
              </button>
            )
          })}
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              removeTransition(menuTransition.slot, resolvedId)
              setMenu(null)
            }}
          >
            删除转场
          </button>
        </div>
      ) : null}
      {menu?.kind === 'lane' ? (
        <div
          ref={menuRef}
          className="tl-menu"
          style={menuStyle}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {menuGap ? (
            <>
              <button
                type="button"
                className="tl-menu-item"
                disabled={menuGapLocked}
                title={
                  menuGapLocked
                    ? '轨道已锁定'
                    : '删掉这段空隙：本轨道后面的片段整体前移补上（分离出去的音频 / 源视频跟着一起走）'
                }
                onClick={() => {
                  setMenu(null)
                  useEditor.getState().deleteGap({ timelineId: resolvedId, ...menuGap })
                }}
              >
                {withShortcut(`删除选中空隙（${gapSeconds(menuGap.toFrame - menuGap.fromFrame)} 秒）`, 'edit.delete', keyOverrides)}
              </button>
              <button
                type="button"
                className="tl-menu-item"
                disabled={menuGapLocked}
                title={
                  menuGapLocked
                    ? '轨道已锁定'
                    : '删掉这条轨道上所有片段之间的空隙（含轨道开头那段），片段首尾相接；最后一条片段之后的空白不动'
                }
                onClick={() => {
                  setMenu(null)
                  useEditor.getState().closeTrackGaps(menuGap.trackId, resolvedId)
                }}
              >
                删除本轨道空隙（{menuGapSpans.length} 处，共 {gapSeconds(menuGapSpans.reduce((sum, gap) => sum + gap.toFrame - gap.fromFrame, 0))} 秒）
              </button>
              <span className="tl-menu-sep" />
            </>
          ) : null}
          {frameMenuItems(menu.frame)}
          <span className="tl-menu-sep" />
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              useEditor.getState().setPlayhead(menu.frame, resolvedId)
              setMenu(null)
            }}
          >
            播放头移到这里（{formatTimecode(menu.frame, project.fps)}）
          </button>
          <button
            type="button"
            className="tl-menu-item"
            title="在这里放一个空的 3D合成片段（5 秒），打开 3D合成页后从素材库把素材拖进视口"
            onClick={() => {
              setStatus(createEmptyScene3d(menu.frame).message)
              setMenu(null)
            }}
          >
            在这里新建 3D合成（空白，5 秒）
          </button>
          <button
            type="button"
            className="tl-menu-item"
            disabled={!hasClipboard}
            onClick={() => {
              pasteAtPlayhead()
              setMenu(null)
            }}
          >
            {withShortcut('在播放头粘贴', 'edit.paste', keyOverrides)}
          </button>
        </div>
      ) : null}
      {menu?.kind === 'track' && menuTrack ? (
        <div
          ref={menuRef}
          className="tl-menu"
          style={menuStyle}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {frameMenuItems(null)}
          <span className="tl-menu-sep" />
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              insertTrackBeside(menuTrack.id, 'above', resolvedId)
              setMenu(null)
            }}
          >
            在上方插入轨道
          </button>
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              insertTrackBeside(menuTrack.id, 'below', resolvedId)
              setMenu(null)
            }}
          >
            在下方插入轨道
          </button>
          <span className="tl-menu-sep" />
          {/* 在轨道空白处右键也能粘贴：落点规则一样（原轨道 + 播放头），不受这里点的是哪条轨影响 */}
          <button
            type="button"
            className="tl-menu-item"
            disabled={!hasClipboard}
            onClick={() => {
              pasteAtPlayhead()
              setMenu(null)
            }}
          >
            {withShortcut('在播放头粘贴', 'edit.paste', keyOverrides)}
          </button>
          <span className="tl-menu-sep" />
          <button
            type="button"
            className="tl-menu-item"
            disabled={!menuTrackHasClips || menuTrack.locked}
            onClick={() => {
              clearTrack(menuTrack.id, resolvedId)
              setMenu(null)
            }}
          >
            清理本轨片段
          </button>
          <button
            type="button"
            className="tl-menu-item"
            disabled={!canDeleteMenuTrack}
            onClick={() => {
              deleteTrack(menuTrack.id, resolvedId)
              setMenu(null)
            }}
          >
            删除轨道
          </button>
        </div>
      ) : null}
      <BeatDetectDialog clipId={beatClipId} onClose={() => setBeatClipId(null)} />
      <LipSyncDialog clipId={lipSyncClipId} onClose={() => setLipSyncClipId(null)} />
      {smartPauseClipId ? <SmartPauseDialog clipId={smartPauseClipId} onClose={() => setSmartPauseClipId(null)} /> : null}
    </section>
  )
}
