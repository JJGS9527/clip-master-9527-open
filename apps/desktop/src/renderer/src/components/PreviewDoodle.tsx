import {
  applyMat3,
  fxGeometryOf,
  mat3Invert,
  outputToSource,
  paintDoodle,
  sourceToOutput,
  trackMotionOf,
  type FxGeometry,
  type Mat3
} from '@kb/preview-engine'
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { Clip } from '@kb/project-schema'
import { useEditor } from '../store'
import { undo as undoHistory } from '../lib/history'
import { uiWarn } from '../lib/uiLog'
import { detectFacesHere, effectValuesOf, pickFace, useSmartMatteSync, useTrackJobs } from '../lib/cv/trackJobs'
import { useSamModel } from '../lib/cv/samClient'

type Stroke = { color: string; brush?: string; points: Array<[number, number]> }

function parseStrokes(value: string): Stroke[] {
  if (!value) return []
  try {
    const parsed = JSON.parse(value) as Stroke[]
    if (!Array.isArray(parsed)) {
      uiWarn('doodle', '涂鸦数据不是数组，已按空处理', { 长度: value.length })
      return []
    }
    return parsed.filter((stroke) => stroke && Array.isArray(stroke.points) && stroke.points.length >= 2)
  } catch (error) {
    // 涂鸦/抠像提示笔画解析失败 → 画好的笔画凭空消失，原来完全静默
    uiWarn('doodle', '涂鸦数据解析失败，已画的笔画会丢失', {
      长度: value.length,
      开头: value.slice(0, 60),
      detail: error instanceof Error ? error.message : String(error)
    })
    return []
  }
}

type Role = 'fg' | 'bg'
type Tool = 'brush' | 'box'

const round5 = (v: number): number => Number(v.toFixed(5))

/**
 * 在预览窗口上直接涂鸦 / 画抠像提示；实时反馈用真正的笔刷算法。
 *
 * 自定义抠像（fx-brush-matte）的笔迹和框存**源画面坐标**、画在参考帧上：
 * 鼠标位置先按这一帧的摆放（fxGeometryOf）换回源画面，有跟踪时再按跟踪的逆变换换回参考帧 ——
 * 片段被缩放 / 挪位、或者在跟踪后的任意一帧上补笔，笔迹都落在画面内容上。
 * 其余效果（涂鸦、路径）照旧按整张输出画面归一化。
 */
export function PreviewDoodle({ clip, width, height }: { clip: Clip; width: number; height: number }) {
  const setEffectParam = useEditor((state) => state.setEffectParam)
  const setEffectParams = useEditor((state) => state.setEffectParams)
  const setPlaying = useEditor((state) => state.setPlaying)
  const drawClipId = useEditor((state) => state.doodleDrawClipId)
  const setDoodleDraw = useEditor((state) => state.setDoodleDraw)
  const active = drawClipId === clip.id
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef<Stroke | null>(null)
  const params = clip.effect?.params ?? {}
  const effectId = String(clip.effect?.id ?? '')
  const brushMatte = effectId === 'fx-brush-matte'
  const [role, setRole] = useState<Role>('fg')
  // 自定义抠像一进来先是「智能框选」：框一下就能出结果，笔是用来修的
  const [tool, setTool] = useState<Tool>(() => (brushMatte && params.useBox !== true && !String(params.strokes ?? '').includes('points') ? 'box' : 'brush'))
  const roleKey = role === 'fg' ? 'strokes' : 'bgStrokes'
  const strokesJson = String(params[roleKey] ?? '[]')
  const strokes = useMemo(() => parseStrokes(strokesJson), [strokesJson])
  const fgJson = String(params.strokes ?? '[]')
  const bgJson = String(params.bgStrokes ?? '[]')
  const fgCount = parseStrokes(fgJson).length
  const bgCount = parseStrokes(bgJson).length
  const color = String(params.color ?? '#ffe14a')
  const brush = String(params.brush ?? 'round')
  const pathMode = effectId !== 'fx-doodle' && !brushMatte
  const status = useTrackJobs((state) => state.jobs[clip.id])
  const samOn = useSamModel((state) => state.status?.installed === true)
  const [geo, setGeo] = useState<FxGeometry | null>(null)
  // 选中自定义抠像时：笔迹 / 框一变，停一下就重算智能遮罩
  useSmartMatteSync(brushMatte ? clip : null)

  useEffect(() => {
    if (active) setPlaying(false)
  }, [active, setPlaying])

  useEffect(() => {
    if (!active || !brushMatte) return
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
  }, [active, brushMatte, clip.id])

  /** 自定义抠像：参考帧 → 这一帧的单应（跟着跟踪走时）。没有跟踪 = null */
  const motionH = useMemo((): Mat3 | null => {
    if (!brushMatte || !geo) return null
    const values = effectValuesOf(clip)
    if (values.follow === false) return null
    const motion = trackMotionOf({ id: effectId, params: values, srcTime: geo.srcTime, targetAssetId: geo.targetAssetId }, values)
    return motion.state === 'tracked' || motion.state === 'lost' || motion.state === 'outside' ? motion.H : null
  }, [brushMatte, clip, effectId, geo])

  /** 输出画面归一化 → 参考帧源画面坐标（自定义抠像存的就是这个） */
  const outToRef = (p: [number, number]): [number, number] | null => {
    if (!geo) return null
    const s = outputToSource(geo, p[0], p[1])
    if (!s) return null
    if (!motionH) return s
    const inv = mat3Invert(motionH)
    return inv ? applyMat3(inv, s[0], s[1]) : s
  }
  /** 参考帧源画面坐标 → 输出画布像素（画已有笔迹 / 框的示意） */
  const refToCanvas = (canvas: HTMLCanvasElement, p: [number, number]): [number, number] | null => {
    if (!geo) return null
    const s = motionH ? applyMat3(motionH, p[0], p[1]) : p
    const [ox, oy] = sourceToOutput(geo, s[0], s[1])
    return [ox * canvas.width, oy * canvas.height]
  }
  /** 笔刷半径在输出画布上是多少像素（笔刷按源画面短边算） */
  const brushPx = (canvas: HTMLCanvasElement): number => {
    const radius = Number(params.brush ?? 0.03)
    if (!geo || !Number.isFinite(radius)) return 8
    const [a, b, c, d] = geo.m
    const scale = Math.sqrt(Math.abs(a * d - b * c)) * (canvas.width / Math.max(1, geo.destW))
    return Math.max(2, radius * Math.min(geo.map.box.w, geo.map.box.h) * scale)
  }

  /** 只画“正在画的这一笔/框”，已完成的由引擎渲染（自定义抠像另外淡淡地画出已有的笔迹和框）。 */
  const drawCurrent = (extra: Stroke | null): void => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (brushMatte) paintMatteHints(ctx, canvas)
    if (!extra) return
    if (brushMatte && tool === 'box' && extra.points.length >= 1) {
      const [sx, sy] = extra.points[0]
      const [cx, cy] = extra.points[extra.points.length - 1]
      ctx.save()
      ctx.setLineDash([10, 8])
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 2
      ctx.strokeRect(
        Math.min(sx, cx) * canvas.width,
        Math.min(sy, cy) * canvas.height,
        Math.abs(cx - sx) * canvas.width,
        Math.abs(cy - sy) * canvas.height
      )
      ctx.restore()
      return
    }
    if (brushMatte) {
      ctx.save()
      ctx.strokeStyle = role === 'fg' ? '#34d399' : '#f87171'
      // 原来读的是不存在的 brushPx 参数，永远 8 像素，和实际笔刷大小对不上
      ctx.lineWidth = brushPx(canvas) * 2
      ctx.globalAlpha = 0.75
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      extra.points.forEach(([nx, ny], i) => {
        const x = nx * canvas.width
        const y = ny * canvas.height
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.stroke()
      ctx.restore()
      return
    }
    if (pathMode) {
      ctx.save()
      ctx.strokeStyle = String(params.pathColor ?? '#38bdf8')
      ctx.lineWidth = Math.max(1, Number(params.pathWidth ?? 4))
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.setLineDash([10, 8])
      ctx.beginPath()
      extra.points.forEach(([nx, ny], i) => {
        const x = nx * canvas.width
        const y = ny * canvas.height
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.stroke()
      ctx.restore()
      return
    }
    paintDoodle(
      ctx,
      canvas.width,
      canvas.height,
      {
        id: 'fx-doodle',
        params: { ...params, strokes: JSON.stringify([extra]), bg: false } as never,
        progress: 1,
        time: 0,
        duration: 0
      },
      0
    )
  }

  /** 自定义抠像：已有的前景笔（绿）/ 背景笔（红）/ 框（虚线），跟着跟踪画在这一帧上 */
  const paintMatteHints = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void => {
    if (!geo) return
    const lineW = Math.max(2, brushPx(canvas) * 2)
    const drawList = (list: Stroke[], stroke: string): void => {
      ctx.save()
      ctx.strokeStyle = stroke
      ctx.globalAlpha = 0.35
      ctx.lineWidth = lineW
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      for (const s of list) {
        ctx.beginPath()
        s.points.forEach((p, i) => {
          const q = refToCanvas(canvas, p)
          if (!q) return
          if (i === 0) ctx.moveTo(q[0], q[1])
          else ctx.lineTo(q[0], q[1])
        })
        ctx.stroke()
      }
      ctx.restore()
    }
    drawList(parseStrokes(fgJson), '#34d399')
    drawList(parseStrokes(bgJson), '#f87171')
    if (params.useBox === true) {
      const x = Number(params.boxX ?? 0.2)
      const y = Number(params.boxY ?? 0.1)
      const w = Number(params.boxW ?? 0.6)
      const h = Number(params.boxH ?? 0.8)
      const corners = [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h]
      ].map((p) => refToCanvas(canvas, p as [number, number]))
      if (corners.every(Boolean)) {
        ctx.save()
        ctx.setLineDash([8, 6])
        ctx.strokeStyle = 'rgba(56,189,248,0.85)'
        ctx.lineWidth = 2
        ctx.beginPath()
        corners.forEach((c, i) => (i === 0 ? ctx.moveTo(c![0], c![1]) : ctx.lineTo(c![0], c![1])))
        ctx.closePath()
        ctx.stroke()
        ctx.restore()
      }
    }
  }

  useEffect(() => {
    drawCurrent(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, strokesJson, fgJson, bgJson, geo, motionH, params.useBox, params.boxX, params.boxY, params.boxW, params.boxH])

  const toNorm = (event: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const canvas = canvasRef.current as HTMLCanvasElement
    const rect = canvas.getBoundingClientRect()
    const w = canvas.clientWidth || rect.width || 1
    const h = canvas.clientHeight || rect.height || 1
    return [
      Math.min(1, Math.max(0, (event.clientX - rect.left - canvas.clientLeft) / w)),
      Math.min(1, Math.max(0, (event.clientY - rect.top - canvas.clientTop) / h))
    ]
  }

  /**
   * 自定义抠像没跟踪（平面跟踪）时：这一帧就是参考帧（智能分割按这一帧的画面算）。
   *
   * 已经在另一帧上点过 / 画过 / 框过：那些提示是对那一帧的画面说的，主体在这一帧上早挪了位置，
   * 原样搬过来只会分错。所以在别的帧上下笔 = 从这一帧重新选（旧提示一起清掉，一步撤销能回去）。
   */
  const refTimeNow = Number(params.refTime ?? -1)
  const hasPrompts = fgCount > 0 || bgCount > 0 || params.useBox === true
  const otherFrame =
    brushMatte && !motionH && hasPrompts && refTimeNow >= 0 && geo && typeof geo.srcTime === 'number' && Math.abs(geo.srcTime - refTimeNow) > 0.02
  const refPatch = (): Record<string, number | string | boolean> => {
    if (!brushMatte || motionH || !geo || typeof geo.srcTime !== 'number') return {}
    const at = { refTime: Number(geo.srcTime.toFixed(4)) }
    return otherFrame ? { ...at, strokes: '[]', bgStrokes: '[]', useBox: false } : at
  }

  const onDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    event.currentTarget.setPointerCapture(event.pointerId)
    drawingRef.current = { color, brush, points: [toNorm(event)] }
    drawCurrent(drawingRef.current)
  }

  const onMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const drawing = drawingRef.current
    if (!drawing) return
    drawing.points.push(toNorm(event))
    drawCurrent(drawing)
  }

  /** 自定义抠像：点一下（没拖动）= 一个提示点。SAM 点一下就能认出整个主体 */
  const addPoint = (p: [number, number], asRole: Role): void => {
    const q = outToRef(p)
    if (!q) {
      drawCurrent(null)
      return
    }
    const point: [number, number] = [round5(q[0]), round5(q[1])]
    const key = asRole === 'fg' ? 'strokes' : 'bgStrokes'
    const patch = refPatch()
    const base = typeof patch[key] === 'string' ? [] : parseStrokes(asRole === 'fg' ? fgJson : bgJson)
    setEffectParams(
      clip.id,
      { ...patch, [key]: JSON.stringify([...base, { color, points: [point, point] }]) },
      otherFrame ? '在这一帧重新选择主体' : asRole === 'fg' ? '点选主体' : '点选排除'
    )
    drawCurrent(null)
  }

  const onUp = (): void => {
    const drawing = drawingRef.current
    drawingRef.current = null
    if (!drawing) {
      drawCurrent(null)
      return
    }
    if (brushMatte) {
      if (!geo) {
        uiWarn('doodle', '自定义抠像：这一帧的画面摆放还没拿到，笔迹没记下（把播放头放在效果片段上再画）', { clipId: clip.id })
        drawCurrent(null)
        return
      }
      // 几乎没拖动：当成「点一下」（框选模式下点一下 = 前景点）
      const [sx0, sy0] = drawing.points[0]
      const moved = drawing.points.some(([x, y]) => Math.abs(x - sx0) > 0.006 || Math.abs(y - sy0) > 0.006)
      if (!moved) {
        addPoint(drawing.points[0], tool === 'box' ? 'fg' : role)
        return
      }
      if (tool === 'box') {
        const [sx, sy] = drawing.points[0]
        const [ex, ey] = drawing.points[drawing.points.length - 1]
        const corners = [
          [Math.min(sx, ex), Math.min(sy, ey)],
          [Math.max(sx, ex), Math.min(sy, ey)],
          [Math.max(sx, ex), Math.max(sy, ey)],
          [Math.min(sx, ex), Math.max(sy, ey)]
        ].map((p) => outToRef(p as [number, number]))
        if (corners.some((c) => !c)) return
        const xs = corners.map((c) => c![0])
        const ys = corners.map((c) => c![1])
        const x0 = Math.max(0, Math.min(...xs))
        const y0 = Math.max(0, Math.min(...ys))
        const x1 = Math.min(1, Math.max(...xs))
        const y1 = Math.min(1, Math.max(...ys))
        if (x1 - x0 < 0.01 || y1 - y0 < 0.01) {
          drawCurrent(null)
          return
        }
        setEffectParams(
          clip.id,
          {
            // 重新选择时 refPatch 带着「清掉旧框」，新框写在它后面
            ...refPatch(),
            useBox: true,
            boxX: Number(x0.toFixed(4)),
            boxY: Number(y0.toFixed(4)),
            boxW: Number((x1 - x0).toFixed(4)),
            boxH: Number((y1 - y0).toFixed(4))
          },
          otherFrame ? '在这一帧重新选择主体' : '智能框选'
        )
        drawCurrent(null)
        return
      }
      const points = drawing.points.map((p) => outToRef(p)).filter((p): p is [number, number] => Boolean(p)).map((p) => [round5(p[0]), round5(p[1])] as [number, number])
      if (points.length < 2) {
        drawCurrent(null)
        return
      }
      const patch = refPatch()
      const base = typeof patch[roleKey] === 'string' ? [] : strokes
      setEffectParams(
        clip.id,
        { ...patch, [roleKey]: JSON.stringify([...base, { color: drawing.color, points }]) },
        otherFrame ? '在这一帧重新选择主体' : role === 'fg' ? '画前景笔' : '画背景笔'
      )
      drawCurrent(null)
      return
    }
    // 涂鸦 / 路径：点一下不算一笔
    if (drawing.points.length < 2) {
      drawCurrent(null)
      return
    }
    setEffectParam(clip.id, roleKey, JSON.stringify([...strokes, drawing]))
    drawCurrent(null)
  }

  const undo = (): void => {
    // 自定义抠像：点 / 笔 / 框混着来，撤销的是「上一步」，交给全局撤销（自动重算的遮罩不进历史，不会挡在前面）
    if (brushMatte) {
      undoHistory()
      return
    }
    setEffectParam(clip.id, roleKey, JSON.stringify(strokes.slice(0, -1)))
  }

  const clear = (): void => {
    if (brushMatte) {
      setEffectParams(clip.id, { strokes: '[]', bgStrokes: '[]', useBox: false }, '清空选择')
      return
    }
    setEffectParam(clip.id, roleKey, '[]')
  }

  const findFace = async (): Promise<void> => {
    const faces = await detectFacesHere(clip.id)
    if (faces && faces.length) pickFace(clip.id, faces[0])
  }

  if (!active) return null

  const busy = status?.busy
  const boxOn = params.useBox === true
  return (
    <>
      <canvas
        ref={canvasRef}
        className="doodle-overlay"
        width={Math.max(1, width)}
        height={Math.max(1, height)}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <div className="doodle-hud">
        {brushMatte ? (
          <>
            <button
              type="button"
              className={`btn${tool === 'box' ? ' btn--primary' : ''}`}
              onClick={() => setTool('box')}
              title={samOn ? '在主体上点一下，或者拖一个框把主体框住：神经网络（SAM 2.1）认出整个主体' : '拖一个框把主体框住，OpenCV 按颜色和边缘把主体分出来'}
            >
              {samOn ? '点选 / 框选' : '智能框选'}
            </button>
            <button
              type="button"
              className={`btn${tool === 'brush' && role === 'fg' ? ' btn--primary' : ''}`}
              onClick={() => {
                setTool('brush')
                setRole('fg')
              }}
              title="点或涂在要保留的地方（漏掉的部分补一下）"
            >
              前景笔
            </button>
            <button
              type="button"
              className={`btn${tool === 'brush' && role === 'bg' ? ' btn--primary' : ''}`}
              onClick={() => {
                setTool('brush')
                setRole('bg')
              }}
              title="点或涂在不要的地方（多抠进来的部分点一下）"
            >
              背景笔
            </button>
            <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => void findFace()} title="找这一帧最大的一张脸，框住整个头部做智能分割">
              {busy === 'faces' ? '识别中…' : '识别人脸'}
            </button>
            <span>
              {busy === 'smart'
                ? status?.message ?? '智能识别中…'
                : status?.message && status.error
                  ? status.message
                  : otherFrame
                    ? `提示画在 ${refTimeNow.toFixed(2)}s 那一帧；在这一帧上点 / 画会从这一帧重新选`
                    : `前景 ${fgCount} 笔 · 背景 ${bgCount} 笔${boxOn ? ' · 已框选' : ''}`}
            </span>
          </>
        ) : (
          <span>
            {strokes.length} 笔 · {brush}
          </span>
        )}
        <button type="button" className="btn" onClick={undo} disabled={brushMatte ? !hasPrompts : !strokes.length} title={brushMatte ? '撤销上一步（点 / 笔 / 框）' : undefined}>
          撤销
        </button>
        <button type="button" className="btn" onClick={clear} disabled={brushMatte ? !hasPrompts : !strokes.length} title={brushMatte ? '清掉所有点、笔迹和框' : undefined}>
          清空
        </button>
        <button type="button" className="btn btn--primary" onClick={() => setDoodleDraw(null)}>
          退出
        </button>
      </div>
    </>
  )
}
