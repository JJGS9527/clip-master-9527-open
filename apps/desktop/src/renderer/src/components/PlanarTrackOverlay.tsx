import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactElement } from 'react'
import type { Clip } from '@kb/project-schema'
import {
  fxGeometryOf,
  mapQuad,
  outputToSource,
  quadValid,
  regionOf,
  sourceToOutput,
  trackMotionOf,
  type FxGeometry,
  type Quad
} from '@kb/preview-engine'
import { useEditor } from '../store'
import { detectFacesHere, effectValuesOf, pickFace, setRegionAt, startTracking, useTrackJobs } from '../lib/cv/trackJobs'

type Drag =
  | { kind: 'corner'; index: number }
  | { kind: 'move'; from: [number, number]; origin: Quad }
  | { kind: 'rect'; from: [number, number]; to: [number, number] }

const CORNER_LABELS = ['左上', '右上', '右下', '左下']

/** 点在不在多边形里（输出画布归一化坐标） */
function inside(pts: Array<[number, number]>, x: number, y: number): boolean {
  let hit = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi) hit = !hit
  }
  return hit
}

/**
 * 平面跟踪 / 人脸跟踪的区域编辑层（预览上，属性面板点「框选区域」进来）。
 *
 * - 空白处拖：画一个新框；拖四角：对齐屏幕、纸面、招牌的四个角（透视）；拖框里面：整体挪；
 * - 识别到的人脸画成绿框，点一下就用它（并开始跟踪）。
 *
 * 坐标全程换回**源画面**存（fxGeometryOf 记着这一帧画面怎么摆的）：片段被缩放 / 挪位 / 镜像也框得准。
 * 已经跟踪过时改区域不作废跟踪（换回参考帧坐标存），见 setRegionAt。
 */
export function PlanarTrackOverlay({ clip }: { clip: Clip }): ReactElement | null {
  const active = useEditor((state) => state.doodleDrawClipId === clip.id)
  const setDoodleDraw = useEditor((state) => state.setDoodleDraw)
  const setPlaying = useEditor((state) => state.setPlaying)
  const status = useTrackJobs((state) => state.jobs[clip.id])
  const hostRef = useRef<HTMLDivElement>(null)
  const [geo, setGeo] = useState<FxGeometry | null>(() => fxGeometryOf(clip.id))
  const [drag, setDrag] = useState<Drag | null>(null)
  const [draft, setDraft] = useState<Quad | null>(null)

  useEffect(() => {
    if (active) setPlaying(false)
  }, [active, setPlaying])

  // 引擎每画一帧都会更新摆放；编辑层开着时逐帧看一眼（暂停时对象不变，不会触发重渲染）
  useEffect(() => {
    if (!active) return
    let raf = 0
    let last: FxGeometry | null = null
    const tick = (): void => {
      const g = fxGeometryOf(clip.id)
      if (g !== last) {
        last = g
        setGeo(g)
      }
      raf = window.requestAnimationFrame(tick)
    }
    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [active, clip.id])

  const values = useMemo(() => effectValuesOf(clip), [clip])
  /** 这一帧上的区域（源画面坐标）：参考帧区域经跟踪的单应搬过来 */
  const current = useMemo((): Quad | null => {
    if (!geo) return null
    const item = { id: clip.effect?.id ?? '', params: values, srcTime: geo.srcTime, targetAssetId: geo.targetAssetId }
    const motion = trackMotionOf(item, values)
    const base = regionOf(item, values)
    return motion.H ? mapQuad(motion.H, base) : base
  }, [clip.effect?.id, geo, values])

  if (!active) return null
  if (!geo) {
    return (
      <div className="track-overlay">
        <div className="track-hint">播放头不在这段效果上（或画面还没画出来）：把播放头移到要框选的那一帧</div>
      </div>
    )
  }
  const g = geo
  const quad = draft ?? current
  const toOut = (u: number, v: number): [number, number] => sourceToOutput(g, u, v)
  const pts: Array<[number, number]> = quad ? [0, 1, 2, 3].map((i) => toOut(quad[i * 2], quad[i * 2 + 1])) : []
  const facesHere =
    status?.faces && status.facesAt !== null && typeof g.srcTime === 'number' && Math.abs(status.facesAt - g.srcTime) < 0.02 ? status.faces : null

  const norm = (event: ReactPointerEvent | PointerEvent): [number, number] => {
    const rect = hostRef.current?.getBoundingClientRect()
    if (!rect) return [0, 0]
    return [(event.clientX - rect.left) / Math.max(1, rect.width), (event.clientY - rect.top) / Math.max(1, rect.height)]
  }
  const toSrc = (p: [number, number]): [number, number] | null => outputToSource(g, p[0], p[1])

  /** 输出画布上的四个点 → 源画面四边形 */
  const outQuad = (points: Array<[number, number]>): Quad | null => {
    const out: number[] = []
    for (const p of points) {
      const s = toSrc(p)
      if (!s) return null
      out.push(s[0], s[1])
    }
    return out as Quad
  }

  const onDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    const target = event.target as HTMLElement
    if (target.closest('button') || target.closest('.track-face')) return
    event.preventDefault()
    hostRef.current?.setPointerCapture(event.pointerId)
    const p = norm(event)
    const handle = target.dataset.corner
    if (handle !== undefined && quad) {
      setDrag({ kind: 'corner', index: Number(handle) })
      setDraft(quad)
      return
    }
    if (quad && pts.length === 4 && inside(pts, p[0], p[1])) {
      setDrag({ kind: 'move', from: p, origin: quad })
      setDraft(quad)
      return
    }
    setDrag({ kind: 'rect', from: p, to: p })
  }

  const onMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!drag) return
    const p = norm(event)
    if (drag.kind === 'corner' && draft) {
      const s = toSrc(p)
      if (!s) return
      const next = [...draft] as Quad
      next[drag.index * 2] = s[0]
      next[drag.index * 2 + 1] = s[1]
      setDraft(next)
      return
    }
    if (drag.kind === 'move') {
      const a = toSrc(drag.from)
      const b = toSrc(p)
      if (!a || !b) return
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      setDraft(drag.origin.map((v, i) => v + (i % 2 === 0 ? dx : dy)) as Quad)
      return
    }
    if (drag.kind === 'rect') {
      setDrag({ ...drag, to: p })
      const [x0, y0] = drag.from
      const [x1, y1] = p
      const q = outQuad([
        [Math.min(x0, x1), Math.min(y0, y1)],
        [Math.max(x0, x1), Math.min(y0, y1)],
        [Math.max(x0, x1), Math.max(y0, y1)],
        [Math.min(x0, x1), Math.max(y0, y1)]
      ])
      if (q) setDraft(q)
    }
  }

  const onUp = (): void => {
    const finished = draft
    const wasRect = drag?.kind === 'rect'
    setDrag(null)
    setDraft(null)
    if (!finished || typeof g.srcTime !== 'number') return
    // 拖得太小（误点）不算新框
    if (wasRect && drag?.kind === 'rect' && Math.hypot(drag.to[0] - drag.from[0], drag.to[1] - drag.from[1]) < 0.015) return
    if (!quadValid(finished)) return
    setRegionAt(clip.id, finished, g.srcTime)
  }

  const busy = status?.busy
  return (
    <div
      ref={hostRef}
      className={`track-overlay${drag?.kind === 'move' ? ' is-move' : ''}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <svg className="mesh-svg" viewBox="0 0 1 1" preserveAspectRatio="none">
        {pts.length === 4 ? (
          <polygon
            points={pts.map((p) => `${p[0]},${p[1]}`).join(' ')}
            fill="rgba(56,189,248,0.10)"
            stroke="rgba(56,189,248,0.95)"
            strokeWidth={1.5}
            strokeDasharray={draft ? '6 4' : undefined}
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </svg>
      {pts.map((p, index) => (
        <span
          key={CORNER_LABELS[index]}
          data-corner={index}
          className={`mesh-handle mesh-handle--corner${drag?.kind === 'corner' && drag.index === index ? ' is-drag' : ''}`}
          style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` }}
          title={`${CORNER_LABELS[index]}（拖到要跟踪的平面的角上）`}
        />
      ))}
      {facesHere?.map((face, index) => {
        const corners = [
          toOut(face.x, face.y),
          toOut(face.x + face.w, face.y),
          toOut(face.x + face.w, face.y + face.h),
          toOut(face.x, face.y + face.h)
        ]
        const xs = corners.map((c) => c[0])
        const ys = corners.map((c) => c[1])
        const left = Math.min(...xs)
        const top = Math.min(...ys)
        return (
          <div
            key={`${face.x}-${face.y}`}
            className="track-face"
            style={{ left: `${left * 100}%`, top: `${top * 100}%`, width: `${(Math.max(...xs) - left) * 100}%`, height: `${(Math.max(...ys) - top) * 100}%` }}
            title="用这张脸并开始跟踪"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation()
              pickFace(clip.id, face, { track: true })
            }}
          >
            <span>
              脸 {index + 1} · {Math.round(face.score * 100)}%
            </span>
          </div>
        )
      })}
      <div className="doodle-hud" onPointerDown={(event) => event.stopPropagation()}>
        <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => void detectFacesHere(clip.id)}>
          {busy === 'faces' ? '识别中…' : '识别人脸'}
        </button>
        <button type="button" className="btn btn--primary" disabled={Boolean(busy)} onClick={() => void startTracking(clip.id)}>
          {busy === 'track' ? '跟踪中…' : '开始跟踪'}
        </button>
        <span>{status?.message ?? '空白处拖框 · 拖四角对齐平面 · 拖框内整体移动'}</span>
        <button type="button" className="btn" onClick={() => setDoodleDraw(null)}>
          完成
        </button>
      </div>
    </div>
  )
}
