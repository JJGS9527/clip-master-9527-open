import { paramTrackAt, type ParamKeyframe } from '@kb/composition-graph'
import {
  effectAssetById,
  effectControls,
  effectIdFromPath,
  motionAssetById,
  motionControls,
  motionIdFromPath,
  stickerAssetById,
  stickerControls,
  stickerIdFromPath,
  type MotionParamDef
} from '@kb/preview-engine'
import { clipDurationFrames, type Clip, type Project } from '@kb/project-schema'
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { playheadOf, useEditor } from '../store'
import { useFloatingMenu } from '../lib/floatingMenu'
import { Ruler } from './Ruler'

const RULER_H = 30
const PAD_TOP = 12
const PAD_BOTTOM = 16

/**
 * 插值类型。和 `PARAM_EASES`（求值侧的合法集合）保持一致，
 * 说明文字写的是**实际的数学行为**，不是泛泛的「更自然」—— 用户要靠它判断选哪个。
 */
const EASE_ITEMS: Array<{ id: string; label: string; note: string }> = [
  { id: 'ease', label: '平滑（默认）', note: '两端慢中间快（smoothstep）' },
  { id: 'linear', label: '线性', note: '匀速，机械感' },
  { id: 'easeIn', label: '缓入（慢起）', note: '起步慢，越来越快' },
  { id: 'easeOut', label: '缓出（慢停）', note: '起步快，逐渐停住' },
  { id: 'hold', label: '阶跃（保持不变）', note: '保持不变，到下一个关键帧才跳' }
]

/** 找到某个参数的规格（用来拿 min/max/名称） */
function findSpec(clip: Clip, project: Project, key: string): MotionParamDef | undefined {
  const asset = project.assets.find((item) => item.id === clip.assetId)
  const effectId = clip.effect?.id ?? (asset ? effectIdFromPath(asset.path) : null)
  const effectDef = effectId ? effectAssetById(effectId) : undefined
  if (effectDef) {
    const hit = effectControls(effectDef).find((spec) => spec.key === key)
    if (hit) return hit
  }
  const stickerId = clip.sticker?.id ?? (asset ? stickerIdFromPath(asset.path) : null)
  const stickerDef = stickerId ? stickerAssetById(stickerId) : undefined
  if (stickerDef) {
    const hit = stickerControls(stickerDef).find((spec) => spec.key === key)
    if (hit) return hit
  }
  const motionId = clip.motion?.id ?? (asset ? motionIdFromPath(asset.path) : null)
  const motionDef = motionId ? motionAssetById(motionId) : undefined
  if (motionDef) {
    const hit = motionControls(motionDef).find((spec) => spec.key === key)
    if (hit) return hit
  }
  // 转场不在这里：它挂在两段画面的交接点上，不是片段，参数也不打关键帧
  return undefined
}

/**
 * 关键帧曲线窗口：把某一条参数轨道画成「帧 → 值」的曲线，和时间线共用缩放与横向滚动。
 * 在关键帧窗口点轨头（或菱形）切换要编辑的轨道；这里拖点可以同时改帧和值，双击空白加关键帧。
 */
export function KeyframeCurvePanel() {
  // 值域和名字（findSpec）来自动效 / 效果 / 贴纸注册表：自制资产晚装载完、覆盖保存后要跟着刷新
  useEditor((s) => s.customAssetsRev)
  const project = useEditor((s) => s.project)
  const selectedClipId = useEditor((s) => s.selectedClipId)
  const focused = useEditor((s) => s.focusedParamTrack)
  const pixelsPerFrame = useEditor((s) => s.pixelsPerFrame)
  const scrollX = useEditor((s) => s.timelineScrollX)
  const setScrollX = useEditor((s) => s.setTimelineScrollX)
  const setPlayhead = useEditor((s) => s.setPlayhead)
  const setPlaying = useEditor((s) => s.setPlaying)
  const setScrubbing = useEditor((s) => s.setScrubbing)
  const addParamKeyframe = useEditor((s) => s.addParamKeyframe)
  const moveParamKeyframe = useEditor((s) => s.moveParamKeyframe)
  const removeParamKeyframe = useEditor((s) => s.removeParamKeyframe)
  const setParamKeyframeEase = useEditor((s) => s.setParamKeyframeEase)

  const lanesRef = useRef<HTMLDivElement>(null)
  const rulerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ from: number; lastFrame: number } | null>(null)
  const scrubRef = useRef<HTMLElement | null>(null)
  const [laneW, setLaneW] = useState(0)
  const [rulerW, setRulerW] = useState(0)
  const [boxH, setBoxH] = useState(160)
  const [menu, setMenu] = useState<{ x: number; y: number; frame: number; ease?: string } | null>(null)

  const clip =
    project.timelines.flatMap((item) => item.clips).find((item) => item.id === selectedClipId) ?? null
  const clipTimeline = clip
    ? project.timelines.find((item) => item.clips.some((entry) => entry.id === clip.id)) ?? null
    : null
  const timelineId = clipTimeline?.id ?? project.activeTimelineId
  const playhead = useEditor((s) => playheadOf(s, clipTimeline?.id ?? s.project.activeTimelineId))

  /**
   * 编辑的轨道：优先 store 里聚焦的那条（可能属于**别的片段**，全局预览时点到的），
   * 否则退回选中片段的第一条参数。
   */
  const target = useMemo(() => {
    if (!clip) return null
    const owner = focused
      ? project.timelines.flatMap((item) => item.clips).find((entry) => entry.id === focused.clipId) ?? clip
      : clip
    const tracks = owner.paramTracks ?? {}
    const fallbackKey = Object.keys(tracks).find((key) => (tracks[key]?.length ?? 0) > 0)
    const key = focused && tracks[focused.key]?.length ? focused.key : fallbackKey
    if (!key) return null
    return { clip: owner, key, keys: tracks[key] as ParamKeyframe[] }
  }, [clip, focused, project.timelines])

  const spec = target ? findSpec(target.clip, project, target.key) : undefined
  /** 值域：优先用参数自己的 min/max，取不到就按数值自动留边 */
  const range = useMemo(() => {
    const values = (target?.keys ?? []).map((keyframe) => keyframe.value)
    const specMin = typeof spec?.min === 'number' ? spec.min : undefined
    const specMax = typeof spec?.max === 'number' ? spec.max : undefined
    if (specMin !== undefined && specMax !== undefined && specMax > specMin) {
      return { min: specMin, max: specMax }
    }
    const lo = values.length ? Math.min(...values) : 0
    const hi = values.length ? Math.max(...values) : 1
    const pad = Math.max(0.01, (hi - lo) * 0.15)
    return { min: lo - pad, max: hi + pad }
  }, [spec, target])

  useEffect(() => {
    const lanes = lanesRef.current
    const ruler = rulerRef.current
    const box = boxRef.current
    if (!lanes && !ruler && !box) return
    const measure = (): void => {
      if (lanes) setLaneW(lanes.clientWidth)
      if (ruler) setRulerW(ruler.clientWidth)
      if (box) setBoxH(box.clientHeight)
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (lanes) observer.observe(lanes)
    if (ruler) observer.observe(ruler)
    if (box) observer.observe(box)
    return () => observer.disconnect()
  }, [clip?.id, target?.key])

  useEffect(() => {
    const lanes = lanesRef.current
    if (lanes && Math.abs(lanes.scrollLeft - scrollX) > 0.5) lanes.scrollLeft = scrollX
    const ruler = rulerRef.current
    if (ruler && Math.abs(ruler.scrollLeft - scrollX) > 0.5) ruler.scrollLeft = scrollX
  }, [scrollX])

  // 右键菜单按实测尺寸躲开窗口边缘（曲线面板贴着底部，靠下右键时原来会露到屏幕外）
  const { ref: menuRef, style: menuStyle } = useFloatingMenu<HTMLDivElement>(
    menu ? { x: menu.x, y: menu.y, key: String(menu.frame) } : null
  )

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

  const duration = target ? Math.max(1, clipDurationFrames(target.clip)) : 1
  const contentW = Math.max(
    laneW,
    (target ? target.clip.startFrame + duration : duration) * pixelsPerFrame + 200,
    1
  )
  const rulerW2 = Math.max(rulerW, laneW)
  const rulerContentW = Math.max(contentW, scrollX + rulerW2 + 40)
  const plotH = Math.max(20, boxH - PAD_TOP - PAD_BOTTOM)

  const xOf = (absFrame: number): number => absFrame * pixelsPerFrame
  const yOf = (value: number): number =>
    PAD_TOP + (1 - (value - range.min) / Math.max(1e-6, range.max - range.min)) * plotH

  const frameAtClientX = (clientX: number): number => {
    const content = contentRef.current
    if (!content) return 0
    return Math.max(0, Math.round((clientX - content.getBoundingClientRect().left) / pixelsPerFrame))
  }
  const valueAtClientY = (clientY: number): number => {
    const box = boxRef.current
    if (!box) return range.min
    const rect = box.getBoundingClientRect()
    const t = 1 - (clientY - rect.top - PAD_TOP) / Math.max(1, plotH)
    const value = range.min + t * (range.max - range.min)
    const step = typeof spec?.step === 'number' && spec.step > 0 ? spec.step : 0.001
    const decimals = Math.min(4, Math.max(0, (String(step).split('.')[1] ?? '').length))
    const snapped = Math.round(value / step) * step
    return Number(Math.min(Math.max(snapped, range.min), range.max).toFixed(decimals))
  }

  const beginScrub = (clientX: number, captureEl?: HTMLElement, pointerId?: number): void => {
    if (!clip) return
    setPlaying(false)
    setScrubbing(true)
    scrubRef.current = contentRef.current
    if (captureEl && pointerId !== undefined) {
      try {
        captureEl.setPointerCapture(pointerId)
      } catch {
        /* 忽略：window 监听仍然驱动拖动 */
      }
    }
    setPlayhead(frameAtClientX(clientX), timelineId)
    const move = (moveEvent: globalThis.PointerEvent): void => {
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

  /** 拖关键帧点：横向改帧、纵向改值 */
  const beginPointDrag = (
    event: ReactPointerEvent<HTMLSpanElement>,
    ownerId: string,
    ownerStart: number,
    key: string,
    keyframe: ParamKeyframe
  ): void => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    dragRef.current = { from: keyframe.frame, lastFrame: keyframe.frame }
    const move = (moveEvent: globalThis.PointerEvent): void => {
      const drag = dragRef.current
      if (!drag) return
      const frame = Math.max(0, frameAtClientX(moveEvent.clientX) - ownerStart)
      const value = valueAtClientY(moveEvent.clientY)
      // 帧变了就先搬位置，再改值（搬位置会重建关键帧对象）
      if (frame !== drag.lastFrame) {
        moveParamKeyframe(ownerId, key, drag.from, frame, timelineId)
        dragRef.current = { from: frame, lastFrame: frame }
      }
      addParamKeyframe(ownerId, key, frame, value, timelineId)
    }
    const up = (): void => {
      dragRef.current = null
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const path = useMemo(() => {
    if (!target || target.keys.length === 0) return ''
    const points: string[] = []
    const start = target.clip.startFrame
    const end = target.clip.startFrame + duration
    for (let frame = start; frame <= end; frame += 1) {
      const value = paramTrackAt(target.keys, frame - target.clip.startFrame)
      if (value === null) continue
      points.push(`${points.length === 0 ? 'M' : 'L'} ${xOf(frame).toFixed(2)} ${yOf(value).toFixed(2)}`)
    }
    return points.join(' ')
    // boxH 影响 yOf（值域映射到绘制区高度），必须一起作为依赖
  }, [boxH, duration, pixelsPerFrame, range.max, range.min, target])

  const easeLabels: Record<string, string> = {
    ease: '平滑',
    linear: '线性',
    easeIn: '缓入',
    easeOut: '缓出',
    hold: '阶跃'
  }

  return (
    <div className="panel-fill kf-panel">
      <div className="kf-head">
        <span className="kf-title" title={spec?.label ?? target?.key ?? ''}>
          {!clip
            ? '关键帧曲线'
            : !target
              ? '关键帧曲线 · 选中片段没有关键帧'
              : `关键帧曲线 · ${spec?.label ?? target.key}`}
        </span>
        {target ? (
          <span className="kf-sub">
            {`${target.keys.length} 点 · 值域 ${range.min.toFixed(2)}~${range.max.toFixed(2)}`}
          </span>
        ) : null}
      </div>
      {!clip || !target ? (
        <p className="hint">
          先在时间线选中一个有关键帧的片段；在关键帧窗口点一下参数轨头（或菱形），就能在这里编辑那条参数的曲线。
        </p>
      ) : (
        <div className="kf-main kc-main">
          <div className="kf-corner">{spec?.label ?? target.key}</div>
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
          <div className="kf-heads kc-axis">
            <div className="kc-axis-max">{range.max.toFixed(2)}</div>
            <div className="kc-axis-mid">{((range.max + range.min) / 2).toFixed(2)}</div>
            <div className="kc-axis-min">{range.min.toFixed(2)}</div>
          </div>
          <div
            className="kf-lanes-scroll"
            ref={lanesRef}
            onScroll={(event) => {
              if (rulerRef.current) rulerRef.current.scrollLeft = event.currentTarget.scrollLeft
              setScrollX(event.currentTarget.scrollLeft)
              setLaneW(event.currentTarget.clientWidth)
            }}
          >
            <div className="kf-content" ref={contentRef} style={{ width: contentW }}>
              <div className="kc-box" ref={boxRef}>
                <div className="kc-grid kc-grid--mid" style={{ top: yOf((range.max + range.min) / 2) }} />
                <div className="kc-grid kc-grid--base" style={{ top: yOf(0) }} />
                <svg className="kc-svg" width={contentW} height={boxH}>
                  <path className="kc-curve" d={path} />
                </svg>
                {target.keys.map((keyframe) => (
                  <span
                    key={keyframe.frame}
                    className={`kc-point${Math.round(playhead) === target.clip.startFrame + keyframe.frame ? ' is-current' : ''
                      }`}
                    style={{
                      left: xOf(target.clip.startFrame + keyframe.frame),
                      top: yOf(keyframe.value)
                    }}
                    title={`第 ${keyframe.frame} 帧（片段内）· 值 ${keyframe.value.toFixed(3)} · 插值 ${easeLabels[keyframe.ease ?? 'ease'] ?? '平滑'
                      }`}
                    onPointerDown={(event) =>
                      beginPointDrag(event, target.clip.id, target.clip.startFrame, target.key, keyframe)
                    }
                    onContextMenu={(event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      setMenu({
                        x: event.clientX,
                        y: event.clientY,
                        frame: keyframe.frame,
                        ease: keyframe.ease
                      })
                    }}
                  />
                ))}
                {/* 曲线区里的播放头只是参考线，不接鼠标；要拖它去上面的标尺（否则这条抓手会挡住线上的关键帧点） */}
                <div
                  className="playhead playhead--lanes"
                  style={{ left: playhead * pixelsPerFrame, height: '100%' }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      {menu && target ? (
        <div
          ref={menuRef}
          className="tl-menu kf-menu"
          style={menuStyle}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {/*
            插值类型要能在这里改。
            这个面板叫「关键帧曲线」，而决定曲线形状的就是插值类型 ——
            原来只能去关键帧窗口改，用户在曲线上看到形状不对却没法就地调整。
            菜单 state 里本来就带了 ease 字段，之前只是没接上。
          */}
          <div className="tl-menu-title">插值（到下一个关键帧）</div>
          {EASE_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`tl-menu-item kf-menu-item${(menu.ease ?? 'ease') === item.id ? ' is-checked' : ''}`}
              title={item.note}
              onClick={() => {
                // 存 undefined 表示默认平滑，JSON 里就不会多一个 "ease":"ease"
                setParamKeyframeEase(
                  target.clip.id,
                  target.key,
                  menu.frame,
                  item.id === 'ease' ? undefined : item.id,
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
              removeParamKeyframe(target.clip.id, target.key, menu.frame, timelineId)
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
