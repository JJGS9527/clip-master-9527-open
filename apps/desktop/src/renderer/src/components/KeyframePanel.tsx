import { paramTrackAt, type ParamKeyframe } from '@kb/composition-graph'
import {
  effectAssetById,
  objectControls,
  visualControls,
  effectControls,
  effectIdFromPath,
  motionAssetById,
  motionControls,
  motionIdFromPath,
  stickerAssetById,
  stickerControls,
  stickerIdFromPath
} from '@kb/preview-engine'
import { clipDurationFrames, getTimeline, type Clip, type Project } from '@kb/project-schema'
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { collectSnapFrames, snapFrame, snapThresholdFrames } from '../lib/timelineSnap'
import { playheadOf, useEditor } from '../store'
import { useFloatingMenu } from '../lib/floatingMenu'
import { Ruler } from './Ruler'

/** 和时间线 .tl-main 的第一行一致（第一列宽度在 .kf-main 里同样是 84px） */
const RULER_H = 30
const ROW_H = 22

/** 关键帧右键菜单里的插值类型（控制这个关键帧到下一个关键帧之间的过渡） */
const EASE_ITEMS: Array<{ value: string; label: string }> = [
  { value: 'ease', label: '平滑（默认）' },
  { value: 'linear', label: '线性' },
  { value: 'easeIn', label: '缓入（慢起）' },
  { value: 'easeOut', label: '缓出（慢停）' },
  { value: 'hold', label: '阶跃（保持不变）' }
]

/** 关键帧轨道行：自己片段的正常显示，全局预览时其它片段的行变暗 */
type KfRow = {
  rowKey: string
  /** 这一行属于哪个片段（变暗的行是别的片段） */
  clipId: string
  /** 参数名（秒表/关键帧窗口用的 key） */
  paramKey: string
  startFrame: number
  label: string
  keys: ParamKeyframe[]
  dim: boolean
}

function StepIcon({ dir }: { dir: -1 | 1 }) {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={dir < 0 ? 'M14 5 7 12l7 7V5Z' : 'M10 5l7 7-7 7V5Z'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function PreviewAllIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="12" cy="12" r="2.6" fill="currentColor" />
    </svg>
  )
}

function EditAllIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4 17.2V20h2.8l9.6-9.6-2.8-2.8L4 17.2Z"
        fill="currentColor"
      />
      <path d="M17.6 5.4 19.3 7.1a1.3 1.3 0 0 1 0 1.8l-1.2 1.2-2.8-2.8 1.2-1.2a1.3 1.3 0 0 1 1.1-.7Z" fill="currentColor" />
    </svg>
  )
}

/** 效果 / 动效 / 贴纸 / 转场参数的中文名，用来当轨道名 */
function paramLabels(clip: Clip, project: Project): Record<string, string> {
  const labels: Record<string, string> = {}
  const asset = project.assets.find((item) => item.id === clip.assetId)
  const effectId = clip.effect?.id ?? (asset ? effectIdFromPath(asset.path) : null)
  const effectDef = effectId ? effectAssetById(effectId) : undefined
  if (effectDef) for (const spec of effectControls(effectDef)) labels[spec.key] = spec.label
  const stickerId = clip.sticker?.id ?? (asset ? stickerIdFromPath(asset.path) : null)
  const stickerDef = stickerId ? stickerAssetById(stickerId) : undefined
  if (stickerDef) for (const spec of stickerControls(stickerDef)) labels[spec.key] = spec.label
  const motionId = clip.motion?.id ?? (asset ? motionIdFromPath(asset.path) : null)
  const motionDef = motionId ? motionAssetById(motionId) : undefined
  if (motionDef) for (const spec of motionControls(motionDef)) labels[spec.key] = spec.label
  for (const spec of [...objectControls(clip), ...visualControls(clip, asset)]) labels[spec.key] = spec.label
  return labels
}

/**
 * 关键帧窗口：一条和时间线**同构**的关键帧时间线。
 * 布局照搬时间线的 .tl-main（左 84px 轨头列 + 上 30px 标尺行），
 * 刻度用同一个 <Ruler>、同一份缩放（pixelsPerFrame）、同一份横向滚动（timelineScrollX），
 * 播放头样式与拖拽吸附逻辑也与时间线共用（.playhead + timelineSnap）。
 * 行 = **有关键帧的参数**，关键帧落在与主时间线相同的帧位置上。
 */
export function KeyframePanel() {
  // 行名（paramLabels）来自动效 / 效果 / 贴纸注册表：自制资产晚装载完、覆盖保存后要跟着刷新
  useEditor((s) => s.customAssetsRev)
  const project = useEditor((s) => s.project)
  const selectedClipId = useEditor((s) => s.selectedClipId)
  const pixelsPerFrame = useEditor((s) => s.pixelsPerFrame)
  const scrollX = useEditor((s) => s.timelineScrollX)
  const setScrollX = useEditor((s) => s.setTimelineScrollX)
  const snapEnabled = useEditor((s) => s.snapEnabled)
  const setPlayhead = useEditor((s) => s.setPlayhead)
  const setPlaying = useEditor((s) => s.setPlaying)
  const setScrubbing = useEditor((s) => s.setScrubbing)
  const addParamKeyframe = useEditor((s) => s.addParamKeyframe)
  const moveParamKeyframe = useEditor((s) => s.moveParamKeyframe)
  const removeParamKeyframe = useEditor((s) => s.removeParamKeyframe)
  const setParamKeyframeEase = useEditor((s) => s.setParamKeyframeEase)
  const previewAll = useEditor((s) => s.keyframePreviewAll)
  const setPreviewAll = useEditor((s) => s.setKeyframePreviewAll)
  const editAll = useEditor((s) => s.keyframeEditAll)
  const setEditAll = useEditor((s) => s.setKeyframeEditAll)
  const focusedTrack = useEditor((s) => s.focusedParamTrack)
  const setFocusedTrack = useEditor((s) => s.setFocusedParamTrack)
  const setStatus = useEditor((s) => s.setStatus)
  /** 是否显示其它片段的关键帧（预览或编辑任一打开都要显示） */
  const showOthers = previewAll || editAll

  const lanesRef = useRef<HTMLDivElement>(null)
  const headsRef = useRef<HTMLDivElement>(null)
  const rulerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ key: string; from: number } | null>(null)
  const scrubRef = useRef<HTMLElement | null>(null)
  const [laneW, setLaneW] = useState(0)
  const [rulerW, setRulerW] = useState(0)
  /** 关键帧右键菜单 */
  const [menu, setMenu] = useState<{
    x: number
    y: number
    clipId: string
    paramKey: string
    frame: number
    ease?: string
  } | null>(null)

  const clip =
    project.timelines.flatMap((item) => item.clips).find((item) => item.id === selectedClipId) ?? null
  const clipTimeline = clip
    ? project.timelines.find((item) => item.clips.some((entry) => entry.id === clip.id)) ?? null
    : null
  const timelineId = clipTimeline?.id ?? project.activeTimelineId
  // 面板要跟着播放头画竖线，所以这里订阅播放头（行数很少，代价可以忽略）
  const playhead = useEditor((s) => playheadOf(s, clipTimeline?.id ?? s.project.activeTimelineId))

  const labels = clip ? paramLabels(clip, project) : {}
  const timeline = getTimeline(project, timelineId)
  /**
   * 行 = 有关键帧的参数。打开「全局关键帧预览」时，把**同一时间线里其它片段**的关键帧
   * 也各占一行显示出来（变暗、只读），方便在做别的效果时对齐。
   */
  const rows = useMemo<KfRow[]>(() => {
    if (!clip) return []
    const own: KfRow[] = Object.entries(clip.paramTracks ?? {})
      .filter(([, keys]) => keys.length > 0)
      .map(([key, keys]) => ({
        rowKey: `${clip.id}:${key}`,
        clipId: clip.id,
        paramKey: key,
        startFrame: clip.startFrame,
        label: labels[key] ?? key,
        keys,
        dim: false
      }))
    own.sort((a, b) => a.label.localeCompare(b.label))
    if (!showOthers) return own
    const others: KfRow[] = []
    for (const item of timeline.clips) {
      if (item.id === clip.id || !item.paramTracks) continue
      const name = project.assets.find((entry) => entry.id === item.assetId)?.name ?? item.id
      const otherLabels = paramLabels(item, project)
      for (const [key, keys] of Object.entries(item.paramTracks)) {
        if (keys.length === 0) continue
        others.push({
          rowKey: `${item.id}:${key}`,
          clipId: item.id,
          paramKey: key,
          startFrame: item.startFrame,
          label: `${name} · ${otherLabels[key] ?? key}`,
          keys,
          dim: true
        })
      }
    }
    others.sort((a, b) => a.label.localeCompare(b.label))
    return [...own, ...others]
  }, [clip, labels, project, showOthers, timeline.clips])

  /** 上一 / 下一个关键帧：在**当前显示的所有关键帧**里跳（全局预览打开时包含其它片段） */
  const jumpKeyframe = (dir: -1 | 1): void => {
    const frames = new Set<number>()
    for (const row of rows) {
      for (const keyframe of row.keys) frames.add(row.startFrame + keyframe.frame)
    }
    const list = [...frames].sort((a, b) => a - b)
    const current = Math.round(playhead)
    const target =
      dir < 0 ? [...list].reverse().find((frame) => frame < current) : list.find((frame) => frame > current)
    if (target === undefined) {
      setStatus(dir < 0 ? '前面没有关键帧了' : '后面没有关键帧了')
      return
    }
    setPlaying(false)
    setPlayhead(target, timelineId)
  }

  /**
   * 轨道区、标尺各自量宽度：标尺要按自己的可视宽度画刻度（和时间线一样铺到右边缘）。
   * 依赖 clip / rows：面板初次挂载时这两块 DOM 还不存在（要选中片段且有关键帧才渲染），
   * 所以元素出现后必须重新量一次，否则 viewW 一直是 0，刻度只画一两个。
   */
  useEffect(() => {
    const lanes = lanesRef.current
    const ruler = rulerRef.current
    if (!lanes && !ruler) return
    const measure = (): void => {
      if (lanes) setLaneW(lanes.clientWidth)
      if (ruler) setRulerW(ruler.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (lanes) observer.observe(lanes)
    if (ruler) observer.observe(ruler)
    return () => observer.disconnect()
  }, [clip?.id, rows.length])

  // 横向滚动与主时间线共用同一个值：谁动了另一边都跟着对齐（相等时不动，避免互相触发）
  useEffect(() => {
    const lanes = lanesRef.current
    if (lanes && Math.abs(lanes.scrollLeft - scrollX) > 0.5) lanes.scrollLeft = scrollX
    const ruler = rulerRef.current
    if (ruler && Math.abs(ruler.scrollLeft - scrollX) > 0.5) ruler.scrollLeft = scrollX
  }, [scrollX])

  const duration = clip ? Math.max(1, clipDurationFrames(clip)) : 1
  const contentW = Math.max(laneW, (clip ? clip.startFrame + duration : duration) * pixelsPerFrame + 200, 1)
  const rulerW2 = Math.max(rulerW, laneW)
  // 标尺内容要够宽，才能把 scrollLeft 对齐到轨道区的位置，刻度也才能铺到右边缘
  const rulerContentW = Math.max(contentW, scrollX + rulerW2 + 40)

  // 右键菜单按实测尺寸躲开窗口边缘（关键帧窗口同样贴着底部，靠下右键时原来会露到屏幕外）
  const { ref: menuRef, style: menuStyle } = useFloatingMenu<HTMLDivElement>(
    menu ? { x: menu.x, y: menu.y, key: `${menu.clipId}:${menu.paramKey}:${menu.frame}` } : null
  )

  // 菜单：点外面或 Esc 关掉
  useEffect(() => {
    if (!menu) return
    const close = (): void => setMenu(null)
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMenu(null)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [menu])

  /**
   * 吸附目标 = 素材入出点/剪切点 + **当前显示的所有关键帧**（含全局预览时其它片段的），
   * 所以拖播放头、拖关键帧都会吸到看得见的那些关键帧上，方便对齐。
   */
  const snapTargets = (extra: number[] = []): number[] => {
    const targets = collectSnapFrames(getTimeline(project, timelineId).clips)
    for (const row of rows) {
      for (const keyframe of row.keys) targets.push(row.startFrame + keyframe.frame)
    }
    return [...targets, ...extra]
  }

  /**
   * 屏幕坐标 → 帧（含吸附）。exclude = 拖动关键帧时排除它自己，免得吸在自己身上。
   */
  const frameAtClientX = (clientX: number, exclude?: number): number => {
    const content = contentRef.current
    if (!content) return 0
    let frame = Math.max(0, Math.round((clientX - content.getBoundingClientRect().left) / pixelsPerFrame))
    if (snapEnabled) {
      frame = snapFrame(
        frame,
        snapTargets(exclude === undefined ? [] : [exclude]),
        snapThresholdFrames(pixelsPerFrame, project.fps)
      )
    }
    return frame
  }

  /** 和时间线完全一致的拖播放头逻辑：按下先跳、拖动持续跟随、松手结束 scrubbing */
  const beginScrub = (
    clientX: number,
    captureEl?: HTMLElement,
    pointerId?: number
  ): void => {
    if (!clip) return
    setPlaying(false)
    setScrubbing(true)
    scrubRef.current = contentRef.current
    if (captureEl && pointerId !== undefined) {
      try {
        captureEl.setPointerCapture(pointerId)
      } catch {
        /* 捕获失败也没关系，window 上的监听照样驱动拖动 */
      }
    }
    setPlayhead(frameAtClientX(clientX), timelineId)
    const move = (moveEvent: globalThis.PointerEvent): void => {
      if (!scrubRef.current) return
      setPlayhead(frameAtClientX(moveEvent.clientX), timelineId)
    }
    const up = (): void => {
      scrubRef.current = null
      setScrubbing(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  /**
   * 拖动关键帧。传的是**这一行所属的片段**（全局预览打开时也能直接编辑别的片段的关键帧），
   * 帧号是该片段内的相对帧。
   */
  const beginKeyframeDrag = (
    event: ReactPointerEvent<HTMLSpanElement>,
    ownerId: string,
    paramKey: string,
    startFrame: number,
    frame: number
  ): void => {
    // 只响应左键，右键要留给菜单（否则右键会先起一次拖动）
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    dragRef.current = { key: paramKey, from: frame }
    const move = (moveEvent: globalThis.PointerEvent): void => {
      const drag = dragRef.current
      if (!drag) return
      const target = Math.max(0, frameAtClientX(moveEvent.clientX, startFrame + drag.from) - startFrame)
      if (target === drag.from) return
      moveParamKeyframe(ownerId, drag.key, drag.from, target, timelineId)
      // 关键帧换位置后要跟着更新锚点，否则下一次移动找不到它，拖一下就“卡死”了
      dragRef.current = { key: drag.key, from: target }
    }
    const up = (): void => {
      dragRef.current = null
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <div className="panel-fill kf-panel">
      <div className="kf-head">
        <span className="kf-title">
          {clip
            ? `关键帧 · ${project.assets.find((item) => item.id === clip.assetId)?.name ?? clip.id}`
            : '关键帧'}
        </span>
        <div className="kf-toolbar">
          <button
            type="button"
            className="kf-tool"
            title="上一个关键帧（跳到播放头之前最近的关键帧）"
            disabled={rows.length === 0}
            onClick={() => jumpKeyframe(-1)}
          >
            <StepIcon dir={-1} />
          </button>
          <button
            type="button"
            className="kf-tool"
            title="下一个关键帧（跳到播放头之后最近的关键帧）"
            disabled={rows.length === 0}
            onClick={() => jumpKeyframe(1)}
          >
            <StepIcon dir={1} />
          </button>
          <button
            type="button"
            className={`kf-tool kf-tool--toggle${previewAll ? ' is-on' : ''}`}
            title={
              previewAll
                ? '全局关键帧预览：开（其它片段的关键帧变暗显示，只读）'
                : '全局关键帧预览：关（只显示当前选中片段的关键帧）'
            }
            onClick={() => {
              const next = !previewAll
              setPreviewAll(next)
              // 关掉预览就看不见别的片段了，编辑开关跟着关，避免“在编辑看不见的东西”
              if (!next) setEditAll(false)
            }}
          >
            <PreviewAllIcon />
          </button>
          <button
            type="button"
            className={`kf-tool kf-tool--toggle${editAll ? ' is-on' : ''}`}
            title={
              editAll
                ? '全局关键帧编辑：开（其它片段的关键帧也能拖 / 右键删 / 双击加点）'
                : '全局关键帧编辑：关（其它片段的关键帧只能看，不能改）'
            }
            onClick={() => {
              const next = !editAll
              setEditAll(next)
              // 编辑必须先看得见，所以打开编辑时自动把预览也打开
              if (next) setPreviewAll(true)
            }}
          >
            <EditAllIcon />
          </button>
        </div>
        <span className="kf-sub">
          {clip
            ? `${rows.reduce((sum, row) => sum + row.keys.length, 0)} 个关键帧`
            : '先在时间线选中一个片段'}
        </span>
      </div>
      {!clip ? (
        <p className="hint">选中片段后，这里会列出它的关键帧参数轨道。</p>
      ) : rows.length === 0 ? (
        <p className="hint">
          这个片段还没有关键帧。在属性里点参数后面的秒表（播放头放在要打点的位置），有关键帧的参数才会出现在这里。
        </p>
      ) : (
        <div className="kf-main">
          {/* 左上角：和时间线 .tl-corner 对应 */}
          <div className="kf-corner">参数</div>
          {/* 上：标尺（同一个 Ruler，同一个缩放） */}
          <div
            className="kf-ruler-scroll"
            ref={rulerRef}
            onPointerDown={(event) => {
              if (event.button !== 0) return
              beginScrub(event.clientX, event.currentTarget, event.pointerId)
            }}
          >
            <div className="tl-ruler" style={{ width: rulerContentW, height: RULER_H }}>
              <Ruler
                pxPerFrame={pixelsPerFrame}
                fps={project.fps}
                scrollX={scrollX}
                viewW={rulerW2}
                contentEnd={rulerContentW / Math.max(0.001, pixelsPerFrame)}
              />
              <div className="playhead" style={{ left: playhead * pixelsPerFrame }}>
                <div
                  className="playhead-head"
                  onPointerDown={(event) => {
                    event.stopPropagation()
                    if (event.button !== 0) return
                    beginScrub(event.clientX, event.currentTarget, event.pointerId)
                  }}
                />
              </div>
            </div>
          </div>
          {/* 左：参数名轨头列（宽度与时间线轨头一致） */}
          <div className="kf-heads" ref={headsRef}>
            {/* 内容层：纵向跟随靠平移它，理由见 Timeline.tsx 的 syncHeadScroll */}
            <div className="kf-heads-inner">
              {rows.map((row) => {
                const focusedRow = focusedTrack?.clipId === row.clipId && focusedTrack.key === row.paramKey
                return (
                  <div
                    className={`kf-head-row${row.dim ? ' is-dim' : ''}${focusedRow ? ' is-focused' : ''}`}
                    key={row.rowKey}
                    style={{ height: ROW_H }}
                    title={`${row.label}（点一下在关键帧曲线窗口编辑这条参数）`}
                    onClick={() => setFocusedTrack({ clipId: row.clipId, key: row.paramKey })}
                  >
                    {row.label}
                  </div>
                )
              })}
            </div>
          </div>
          {/* 右：关键帧轨道区 */}
          <div
            className="kf-lanes-scroll"
            ref={lanesRef}
            onScroll={(event) => {
              const target = event.currentTarget
              // 轨头列用平移跟随，不用 scrollTop：两列可滚范围差一条横向滚动条，会被夹出错位
              const headsInner = headsRef.current?.firstElementChild as HTMLElement | null
              if (headsInner) headsInner.style.transform = `translate3d(0,${-target.scrollTop}px,0)`
              if (rulerRef.current) rulerRef.current.scrollLeft = target.scrollLeft
              setScrollX(target.scrollLeft)
              setLaneW(target.clientWidth)
            }}
          >
            <div className="kf-content" ref={contentRef} style={{ width: contentW }}>
              {rows.map((row) => {
                // 其它片段的行：预览模式只读，编辑模式才能改
                const locked = row.dim && !editAll
                return (
                  <div
                    className={`kf-row${row.dim ? ' is-dim' : ''}`}
                    key={row.rowKey}
                    style={{ height: ROW_H }}
                    onPointerDown={(event) => {
                      if (event.button !== 0) return
                      beginScrub(event.clientX)
                    }}
                    onDoubleClick={(event) => {
                      if (locked) return
                      const frame = Math.max(0, frameAtClientX(event.clientX) - row.startFrame)
                      const value = paramTrackAt(row.keys, frame) ?? row.keys[0]?.value ?? 0
                      addParamKeyframe(row.clipId, row.paramKey, frame, value, timelineId)
                    }}
                    title={
                      row.dim && locked
                        ? `${row.label}（其它片段，只读预览；打开「全局关键帧编辑」后可拖改）`
                        : '双击空白处加关键帧；拖动菱形移动关键帧；右键菱形删除'
                    }
                  >
                    {row.keys.map((keyframe: ParamKeyframe) => (
                      <span
                        key={keyframe.frame}
                        className={`kf-dot${row.dim ? ' is-dim' : ''}${locked ? ' is-locked' : ''}${Math.round(playhead) === row.startFrame + keyframe.frame ? ' is-current' : ''
                          }`}
                        style={{ left: (row.startFrame + keyframe.frame) * pixelsPerFrame }}
                        title={`${row.dim ? `${row.label} · ` : ''}第 ${keyframe.frame} 帧（片段内）· 值 ${Number(
                          keyframe.value
                        ).toFixed(3)}`}
                        onPointerDown={
                          locked
                            ? undefined
                            : (event) => {
                              // 点一下也把曲线窗口切到这条参数
                              setFocusedTrack({ clipId: row.clipId, key: row.paramKey })
                              beginKeyframeDrag(event, row.clipId, row.paramKey, row.startFrame, keyframe.frame)
                            }
                        }
                        onContextMenu={
                          locked
                            ? undefined
                            : (event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              setMenu({
                                x: event.clientX,
                                y: event.clientY,
                                clipId: row.clipId,
                                paramKey: row.paramKey,
                                frame: keyframe.frame,
                                ease: keyframe.ease
                              })
                            }
                        }
                      />
                    ))}
                  </div>
                )
              })}
              {/* 关键帧行里的播放头只是参考线，不接鼠标；要拖它去上面的标尺（否则这条抓手会挡住播放头下的关键帧） */}
              <div
                className="playhead playhead--lanes"
                style={{ left: playhead * pixelsPerFrame, height: '100%' }}
              />
            </div>
          </div>
        </div>
      )}
      {/* 关键帧右键菜单：改插值类型 / 删除 */}
      {menu ? (
        <div
          ref={menuRef}
          className="tl-menu kf-menu"
          style={menuStyle}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className="tl-menu-title">插值（到下一个关键帧）</div>
          {EASE_ITEMS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`tl-menu-item kf-menu-item${(menu.ease ?? 'ease') === item.value ? ' is-checked' : ''
                }`}
              onClick={() => {
                // 平滑是默认值，存 undefined 让 JSON 保持干净
                setParamKeyframeEase(
                  menu.clipId,
                  menu.paramKey,
                  menu.frame,
                  item.value === 'ease' ? undefined : item.value,
                  timelineId
                )
                setMenu(null)
              }}
            >
              {item.label}
            </button>
          ))}
          <div className="tl-menu-sep" />
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              removeParamKeyframe(menu.clipId, menu.paramKey, menu.frame, timelineId)
              setMenu(null)
            }}
          >
            删除关键帧
          </button>
        </div>
      ) : null}
    </div>
  )
}
