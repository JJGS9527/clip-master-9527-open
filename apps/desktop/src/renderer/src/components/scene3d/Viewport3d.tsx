import {
  CAMERA_TRACK_DEFAULTS,
  boolOf,
  curveInsertIndex,
  curveOverlayIn,
  curveOverlayOf,
  decodeCurvePoints,
  defaultCameraDistance,
  defaultFreePoints,
  editableObject,
  encodeCurvePoints,
  evaluateScene3d,
  flattenPlanes,
  numAt,
  onScene3dAssetsChanged,
  strOf,
  trackedObjectAt,
  type CurveOverlay,
  type SceneDesc,
  type SceneObject
} from '@kb/preview-engine'
import type { Scene3d, Scene3dNode } from '@kb/project-schema'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent
} from 'react'
import * as THREE from 'three'
import { useFloatingMenu } from '../../lib/floatingMenu'
import { beginDraft, cancelDraft, commitDraft, dropIntoScene3d, editGraph, isScene3dDrag, updateDraft } from '../../lib/scene3dActions'
import { dropModelFiles } from '../../lib/scene3dModel'
import {
  canParent,
  clampParam,
  clearParent,
  curveShapeOf,
  descendantsOf,
  editTargetOf,
  isAnimated,
  linkInto,
  mainChain,
  nodeDef,
  nodeLabel,
  numberParamOf,
  parentOf,
  parentTo,
  removeNodes,
  selectableAt,
  setParam,
  writeNumber
} from '../../lib/scene3dGraph'
import {
  PIN_MODE_LABEL,
  depthSlide,
  localParamsOf,
  solvePins,
  worldPoseOf,
  type Mat4,
  type Pin,
  type PinMode,
  type WorldPose
} from '../../lib/scene3dPin'
import {
  addTrackUserPoint,
  cameraTrackAlignOf,
  cameraTrackOf,
  clearTrackGround,
  focusAtTrackPoint,
  isUserTrackPoint,
  placePlaneAtTrackPoint,
  removeTrackUserPoint,
  setGroundAtTrackPoint,
  trackClicksNeeded,
  trackEpipolarLine,
  triangulateTrackPoint,
  type TrackClick
} from '../../lib/scene3dCameraTrack'
import { uiFail } from '../../lib/uiLog'
import { useEditor } from '../../store'
import { useScene3d } from '../../store/scene3dStore'
import { focusArea, typingInField, useScene3dCtx } from './context'
import { FootageEditor } from './FootageEditor'
import { MaskEditor } from './MaskEditor'
import { BLENDER_AXIS_DIR, ViewportScene, type GizmoMode, type ObjectPose, type ViewName } from './viewportScene'

const DEG = Math.PI / 180
type Vec3 = [number, number, number]
/** G / R 锁轴按的键、右上角坐标轴的轴名：都是 Blender 的轴（Z 朝上、Y 往画面里） */
type Axis = 'x' | 'y' | 'z'
type ModalOp = 'grab' | 'rotate' | 'scale'
/** 视口里能拖的东西：平面、组（变换3D / 复制器 / 曲线实例的整体）、物体（模型、空物体、灯：按轴缩放）、曲线、摄像机 */
type EditKind = 'plane' | 'group' | 'object' | 'curve' | 'camera'
type Pose = { position: Vec3; rotation: Vec3; scale: number }

/**
 * 编辑自由曲线的点（Tab）：拖点挪位置（Shift+拖沿着面的法线挪），点线上加点，Ctrl+点在末尾加点，右键 / Delete 删点；
 * Tab / Esc 退出。每一下都是一步撤销（拖动走草稿，松手写进工程）
 */
type CurveEdit = { nodeId: string; label: string; active: number | null }
/** 正在拖的点：按下时的点（世界坐标）、曲线所在面的法线、按下时全部的点 */
type CurveDrag = {
  index: number
  along: boolean
  start: { x: number; y: number }
  point: THREE.Vector3
  normal: THREE.Vector3
  points: Vec3[]
  moved: boolean
}

/** 自由曲线存着的点（形状坐标）；坏了 / 没写按默认的 S 弯（和求值一样） */
function freePointsOf(node: Scene3dNode | undefined, size: { width: number; height: number }): Vec3[] {
  return decodeCurvePoints(strOf(node, 'points', '')) ?? defaultFreePoints(size)
}

/** 形状坐标 → 世界（先按「所在的面」转成曲线局部坐标，再套视口里曲线那一层的世界矩阵） */
function curveShapeToWorld(info: { world: THREE.Matrix4; overlay: CurveOverlay }, p: Vec3): THREE.Vector3 {
  const b = info.overlay.base
  return new THREE.Vector3(
    (b[0] as number) * p[0] + (b[1] as number) * p[1] + (b[2] as number) * p[2],
    (b[3] as number) * p[0] + (b[4] as number) * p[1] + (b[5] as number) * p[2],
    (b[6] as number) * p[0] + (b[7] as number) * p[1] + (b[8] as number) * p[2]
  ).applyMatrix4(info.world)
}

/** 世界 → 形状坐标（上面反过来：所在的面是旋转，转置就是逆） */
function curveWorldToShape(info: { world: THREE.Matrix4; overlay: CurveOverlay }, w: THREE.Vector3): Vec3 {
  const l = w.clone().applyMatrix4(info.world.clone().invert())
  const b = info.overlay.base
  return [
    (b[0] as number) * l.x + (b[3] as number) * l.y + (b[6] as number) * l.z,
    (b[1] as number) * l.x + (b[4] as number) * l.y + (b[7] as number) * l.z,
    (b[2] as number) * l.x + (b[5] as number) * l.y + (b[8] as number) * l.z
  ]
}

/** 曲线所在面的法线（世界坐标，单位向量） */
function curveNormalOf(info: { world: THREE.Matrix4; overlay: CurveOverlay }): THREE.Vector3 {
  const b = info.overlay.base
  return new THREE.Vector3(b[2] as number, b[5] as number, b[8] as number).transformDirection(info.world)
}

/** 场景里画着几条曲线（曲线实例那一层带着的） */
function curvesIn(objects: readonly SceneObject[]): number {
  let n = 0
  for (const object of objects) {
    if (object.kind !== 'group') continue
    if (object.curve) n += 1
    n += curvesIn(object.children)
  }
  return n
}

/** G / R / S 进行中的变换（Blender 的「模态」操作：移鼠标就动，左键 / 回车确定，右键 / Esc 取消） */
type Modal = {
  op: ModalOp
  nodeId: string
  kind: EditKind
  /** 提示条和撤销记录里怎么称呼它（「平面 1」「复制器」「摄像机」） */
  label: string
  axis: Axis | null
  start: { x: number; y: number }
  mouse: { x: number; y: number }
  center: { x: number; y: number }
  /** 按下时的参数值（相对父级） */
  position: Vec3
  rotation: Vec3
  scale: number
  /** 按下时在世界里的位置、父级的世界矩阵：鼠标挪的是世界里的距离，写回去要换算成相对父级的 */
  world: Vec3
  parent: THREE.Matrix4
  /** 环绕目标点的摄像机：G 挪的是目标点（整个环绕跟着走） */
  orbitTarget: Vec3 | null
}

/**
 * 「加一个点」进行中：摄像机视角里在画面上点要加点的地方。完整跟踪要两帧各点一下（第二次在另一帧上点同一个东西），
 * 只转不移 / 固定机位点一下就够。右键 / Esc 取消
 */
type PointTool = { nodeId: string; needs: 1 | 2; first: TrackClick | null }

/**
 * 「钉到画面上」进行中（P）：摄像机视角里拖平面的角到画面上对应的地方，每动一下按所有的钉重解平面的位姿（scene3dPin.ts），
 * 结果写进草稿；回车写进工程（一步撤销），Esc 放弃。滚轮推远拉近，右键角去掉这一帧在它上面的钉
 */
type PinState = {
  nodeId: string
  label: string
  /** 四个角在平面自己坐标里的位置（左上、右上、右下、左下） */
  corners: Array<[number, number, number]>
  /** 开始时这一帧平面父级的世界矩阵：位姿按它换回父级里的参数 */
  parentRef: Mat4
  /** 解的起点（上一次松手 / 推远拉近之后的位姿） */
  base: WorldPose
  pose: WorldPose
  pins: Pin[]
  /** 正在拖第几个角 */
  drag: number | null
  rms: number
  mode: PinMode
}

const PIN_PARAMS = ['positionX', 'positionY', 'positionZ', 'rotationX', 'rotationY', 'rotationZ', 'scale'] as const

/** Blender 的轴在场景里的方向：按 Z 锁的是竖直方向（场景的 Y），按 Y 锁的是往画面里（场景的 −Z） */
const AXIS_VEC: Record<Axis, Vec3> = BLENDER_AXIS_DIR
const AXIS_COLOR: Record<Axis, string> = { x: '#e5534b', y: '#57ab5a', z: '#539bf5' }
const OP_LABEL: Record<ModalOp, string> = { grab: '移动', rotate: '旋转', scale: '缩放' }
const GIZMO_LABEL: Record<GizmoMode, string> = { translate: '移动', rotate: '旋转', scale: '缩放' }

/** 写一组数字参数（打了关键帧的在当前帧记关键帧，见 writeNumber），按各参数的精度取整 */
function writeMany(graph: Scene3d, nodeId: string, values: Record<string, number>, frame: number, autoKey: boolean): Scene3d {
  let next = graph
  const node = graph.nodes.find((item) => item.id === nodeId)
  for (const [key, value] of Object.entries(values)) {
    const def = numberParamOf(node, key)
    next = writeNumber(next, nodeId, key, def ? clampParam(def, value) : value, frame, autoKey)
  }
  return next
}

/** 小键盘数字（没有小键盘时主键盘的数字也认） */
function viewDigit(code: string): string | null {
  const match = /^(?:Numpad|Digit)(\d)$/.exec(code)
  return match ? (match[1] as string) : null
}

/** 场景里这个节点是哪一种可拖的东西（loose = 没接进场景、选中了画出来的曲线） */
function editKindOf(desc: SceneDesc | null, nodeId: string | null, cameraNodeId: string | null, loose: readonly CurveOverlay[] = []): EditKind | null {
  if (!nodeId) return null
  if (desc && nodeId === cameraNodeId) return 'camera'
  const object = desc ? editableObject(desc.objects, nodeId) : null
  if (object) {
    if (object.kind === 'plane') return 'plane'
    if (object.kind === 'model' || object.kind === 'light' || (object.kind === 'group' && object.helper)) return 'object'
    return 'group'
  }
  if ((desc && curveOverlayIn(desc.objects, nodeId)) || loose.some((item) => item.nodeId === nodeId)) return 'curve'
  return null
}

/** 按轴缩放（模型、空物体）：场景里的物体缩放 = 整体缩放 × 按轴缩放 */
function scale3Of(desc: SceneDesc | null, nodeId: string): Vec3 {
  const object = desc ? editableObject(desc.objects, nodeId) : null
  if (object && (object.kind === 'model' || object.kind === 'group') && object.scale3) return object.scale3
  return [1, 1, 1]
}

/** 能拖的平面 / 组 / 曲线现在的位置、旋转、缩放（相对父级，就是参数里的值） */
function editPoseOf(desc: SceneDesc | null, nodeId: string, loose: readonly CurveOverlay[]): Pose | null {
  const object = desc ? editableObject(desc.objects, nodeId) : null
  if (object) return object
  return (desc ? curveOverlayIn(desc.objects, nodeId) : null) ?? loose.find((item) => item.nodeId === nodeId) ?? null
}

export function Viewport3d({ onToggleOutput }: { onToggleOutput: () => void }) {
  const ctx = useScene3dCtx()
  const { graph, timelineId, size, session } = ctx
  const frame = useScene3d((s) => s.frame)
  const selected = useScene3d((s) => s.selected)
  const selectedNode = useScene3d((s) => s.active)
  const level = useScene3d((s) => s.groupLevel)
  // 选中的是节点组：操纵器 / G R S / I 改的是组里的根（导入的模型组是根空物体）
  const active = useMemo(() => editTargetOf(graph, selectedNode), [graph, selectedNode])
  const gizmoMode = useScene3d((s) => s.gizmoMode)
  const outputVisible = useScene3d((s) => s.outputVisible)
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<ViewportScene | null>(null)
  const [failed, setFailed] = useState('')
  const [ortho, setOrtho] = useState(false)
  const [cameraView, setCameraView] = useState(false)
  const [grid, setGrid] = useState(true)
  const [modal, setModal] = useState<Modal | null>(null)
  const modalRef = useRef<Modal | null>(null)
  modalRef.current = modal
  const mouseRef = useRef({ x: 0, y: 0 })
  const axisRefs = useRef<Array<SVGGElement | null>>([])
  const axisLineRefs = useRef<Array<SVGLineElement | null>>([])
  const matteRef = useRef<SVGPathElement>(null)
  const matteFrameRef = useRef<SVGRectElement>(null)
  // 「加一个点」的叠加层：第一次点的地方 / 那条视线投到这一帧上（裁在画框里）
  const triLayerRef = useRef<SVGSVGElement>(null)
  const triClipRef = useRef<SVGRectElement>(null)
  const triLineRef = useRef<SVGPolylineElement>(null)
  const triMarkRef = useRef<SVGGElement>(null)
  const triClipId = `s3d-tri-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  // 「钉到画面上」的叠加层：四个角的把手、这一帧钉的位置（和角之间连一条线）
  const pinLayerRef = useRef<SVGSVGElement>(null)
  const pinHandleRefs = useRef<Array<SVGCircleElement | null>>([])
  const pinTargetRefs = useRef<Array<SVGGElement | null>>([])
  const pinLinkRefs = useRef<Array<SVGLineElement | null>>([])
  const pinOutlineRef = useRef<SVGPolygonElement>(null)

  // 视口显示的是主链上那个渲染3D 的场景（输出往上找到的第一个，见 evaluate.ts 的 main）
  const evaluated = useMemo(() => evaluateScene3d(graph, frame, size), [graph, frame, size])
  const desc: SceneDesc | null = evaluated.main?.scene ?? null
  // 跟随摄像机的素材背景有几张、一共几张平面、弯过的几张（自检看视口里有没有挂上）
  const scenePlanes = desc ? flattenPlanes(desc.objects) : []
  const plateCount = scenePlanes.filter((plane) => plane.followCamera).length
  const bentCount = scenePlanes.filter((plane) => plane.bend).length
  const wrappedCount = scenePlanes.filter((plane) => plane.wrap).length
  const chain = useMemo(() => mainChain(graph), [graph])
  const cameraNodeId = chain.camera?.id ?? null
  // 高亮：选中的节点，加上选中的组里的所有东西（选中一个模型组，整组都亮）
  const selectedSet = useMemo(() => {
    const out = new Set(selected)
    for (const id of selected) {
      if (graph.nodes.find((node) => node.id === id)?.type === 'group') for (const inside of descendantsOf(graph, id)) out.add(inside)
    }
    return out
  }, [selected, graph])
  // 选中的曲线还没接进主场景（没接曲线实例、或者曲线实例没接到渲染3D 上）：照样画出来、能拖
  const looseCurves = useMemo(() => {
    const out: CurveOverlay[] = []
    for (const id of selected) {
      const node = graph.nodes.find((item) => item.id === id)
      if (node?.type !== 'curve' || (desc && curveOverlayIn(desc.objects, id))) continue
      out.push(curveOverlayOf(node, frame, size))
    }
    return out
  }, [selected, graph, desc, frame, size])
  const curveCount = (desc ? curvesIn(desc.objects) : 0) + looseCurves.length

  // 同步用到的最新值放进 ref：输出引擎每画完一帧（贴图换新）就按最新的场景重同步
  const latest = useRef({ desc, selectedSet, graph, cameraNodeId, looseCurves })
  latest.current = { desc, selectedSet, graph, cameraNodeId, looseCurves }
  const syncNow = (upload: boolean): void => {
    const scene = sceneRef.current
    if (!scene) return
    const { desc: d, selectedSet: sel, looseCurves: loose } = latest.current
    scene.sync(d, session?.images() ?? new Map(), sel, upload, loose)
  }

  // ── 建 / 拆 three 场景 ──
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    /**
     * 画布每次挂载都新建，不能用 JSX 里那一个。
     *
     * 拆的时候会 forceContextLoss（WebGL 上下文总数有上限，不能等垃圾回收）。开发模式下 StrictMode 会把
     * 这个 effect 跑两遍：「建 → 拆 → 再建」，再建时拿到的还是同一块画布，getContext 返回的是那个已经丢掉的
     * 上下文，three 读显卡精度时直接报 Cannot read properties of null (reading 'precision')，视口一片白。
     */
    const canvas = document.createElement('canvas')
    canvas.className = 's3d-viewport-canvas'
    host.insertBefore(canvas, host.firstChild)
    framedRef.current = false
    let scene: ViewportScene
    try {
      scene = new ViewportScene(canvas)
    } catch (error) {
      canvas.remove()
      setFailed(uiFail('scene3d', '3D 视口建不起来（显卡上下文用完了，或没有 WebGL2）', error))
      return
    }
    setFailed('')
    sceneRef.current = scene
    scene.onRendered = () => paintOverlays(scene)
    const resize = (): void => {
      const rect = host.getBoundingClientRect()
      scene.setSize(rect.width, rect.height)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    return () => {
      observer.disconnect()
      sceneRef.current = null
      scene.dispose()
      canvas.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 画面尺寸 / 用哪台摄像机
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    scene.comp = { width: size.width, height: size.height }
    scene.cameraNodeId = cameraNodeId
  }, [size.width, size.height, cameraNodeId])

  // 场景变了（参数、帧、选中）：摆好平面和摄像机；贴图等输出引擎画完再换
  useEffect(() => {
    syncNow(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desc, selectedSet, session, looseCurves])

  useEffect(() => {
    if (!session) return
    return session.onPaint(() => syncNow(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session])

  // 模型 / 纹理图片读完了：重同步（几何体、贴图到了）
  useEffect(
    () =>
      onScene3dAssetsChanged(() => {
        syncNow(true)
        sceneRef.current?.requestRender()
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  // 摄像机跟踪：点云和摄像机路线（解码有缓存，数据没变就是同一个对象，视口不重建）
  const trackNodeId = desc?.camera.trackNodeId
  const trackNode = trackNodeId ? graph.nodes.find((node) => node.id === trackNodeId) : undefined
  const trackData = cameraTrackOf(trackNode)
  const showPoints = trackNode ? boolOf(trackNode, 'showPoints', CAMERA_TRACK_DEFAULTS.showPoints) : false
  const pointSize = trackNode ? numAt(trackNode, 'pointSize', 0, CAMERA_TRACK_DEFAULTS.pointSize) : CAMERA_TRACK_DEFAULTS.pointSize
  const showPath = trackNode ? boolOf(trackNode, 'showPath', CAMERA_TRACK_DEFAULTS.showPath) : false
  const trackAlign = cameraTrackAlignOf(trackNode)
  // 反转运动（跟踪物体）：点云跟着这一帧的物体运动走（摄像机不动）
  const inverted = trackNode ? boolOf(trackNode, 'invert', CAMERA_TRACK_DEFAULTS.invert) : false
  const trackMotion = useMemo(
    () => (inverted && trackData ? trackedObjectAt(trackData, frame, size.width, trackAlign) : null),
    [inverted, trackData, frame, size.width, trackAlign]
  )
  useEffect(() => {
    sceneRef.current?.setTrackOverlay(
      trackData ? { data: trackData, width: size.width, showPoints, pointSize, showPath, align: trackAlign, motion: trackMotion } : null
    )
  }, [trackData, size.width, showPoints, pointSize, showPath, trackAlign, trackMotion])

  // ── 加一个点：摄像机视角里在画面上点（完整跟踪两帧各点一下），三角化出一个三维点 ──
  const [pointTool, setPointTool] = useState<PointTool | null>(null)
  const pointToolRef = useRef<PointTool | null>(null)
  pointToolRef.current = pointTool
  const trackRef = useRef({ data: trackData, nodeId: trackNodeId, size })
  trackRef.current = { data: trackData, nodeId: trackNodeId, size }
  const setStatus = (text: string): void => useEditor.getState().setStatus(text)

  /** 开始加点；first = 右键菜单「从这里加一个点」时已经点下的那一下 */
  const startPointTool = (nodeId: string, first: TrackClick | null): void => {
    const scene = sceneRef.current
    const { data, nodeId: shown } = trackRef.current
    if (!scene) return
    if (nodeId !== shown) {
      setStatus('这个摄像机跟踪没接到渲染3D 的摄像机口，视口里看不到它跟出来的画面：先在它的属性里点「一键接好」')
      return
    }
    if (!data) {
      setStatus('还没有跟踪数据：先点「开始跟踪」')
      return
    }
    useScene3d.getState().setMaskEdit(null)
    if (modalRef.current) finishModal(false)
    if (curveEditRef.current) finishCurveEdit()
    setTrackMenu(null)
    if (!scene.cameraView) scene.setCameraView(true)
    setCameraView(scene.cameraView)
    if (!scene.cameraView) {
      setStatus('切不到摄像机视角（渲染3D 还没接摄像机）')
      return
    }
    const needs = trackClicksNeeded(data)
    if (first && needs === 1) {
      commitPoint(nodeId, first, null)
      return
    }
    setPointTool({ nodeId, needs, first })
    hostRef.current?.focus({ preventScroll: true })
  }
  const cancelPointTool = (): void => {
    if (!pointToolRef.current) return
    setPointTool(null)
    setStatus('已取消加点')
  }
  /** 算点、加进节点参数；没算成（两次点的不是同一个东西）时工具留着，第二下可以重点 */
  const commitPoint = (nodeId: string, a: TrackClick, b: TrackClick | null): void => {
    const { data, size: sz } = trackRef.current
    if (!data) return
    const res = triangulateTrackPoint(data, a, b, sz)
    if (!res.ok) {
      setStatus(res.message)
      return
    }
    const added = addTrackUserPoint(timelineId, nodeId, res.point)
    setStatus(added.ok ? `${added.message}${res.note ? `；${res.note}` : ''}` : added.message)
    if (added.ok) setPointTool(null)
  }
  /** 工具进行中左键点了一下 */
  const pointToolClick = (clientX: number, clientY: number): void => {
    const tool = pointToolRef.current
    const scene = sceneRef.current
    if (!tool || !scene) return
    if (!scene.cameraView) {
      scene.setCameraView(true)
      setCameraView(scene.cameraView)
      setStatus('加点要在摄像机视角里点：已经切回摄像机视角，再点一次')
      return
    }
    const comp = scene.compPixelAt(clientX, clientY)
    if (!comp) {
      setStatus('点在画框里面（压暗的地方不是画面）')
      return
    }
    const click: TrackClick = { frame: useScene3d.getState().frame, u: comp.u, v: comp.v }
    if (tool.needs === 1) {
      commitPoint(tool.nodeId, click, null)
      return
    }
    if (!tool.first) {
      setPointTool({ ...tool, first: click })
      setStatus(`第 ${click.frame} 帧点好了：换一帧（← / → 或拖时间条，摄像机挪开一段的），在同一个东西上再点一下`)
      return
    }
    if (click.frame === tool.first.frame) {
      // 同一帧上再点：当成重点第一下
      setPointTool({ ...tool, first: click })
      setStatus(`还在第 ${click.frame} 帧：改成点这里了。换一帧（← / → 或拖时间条），在同一个东西上再点一下`)
      return
    }
    commitPoint(tool.nodeId, tool.first, click)
  }
  // 属性面板「加一个点」：store 里记下请求，这里接过去
  const toolRequest = useScene3d((s) => s.trackPointTool)
  useEffect(() => {
    if (!toolRequest) return
    useScene3d.getState().requestTrackPointTool(null)
    startPointTool(toolRequest.nodeId, null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolRequest])
  // 跟踪数据没了（清除 / 换了接法）：工具跟着收起
  useEffect(() => {
    if (pointTool && (!trackData || trackNodeId !== pointTool.nodeId)) setPointTool(null)
  }, [pointTool, trackData, trackNodeId])
  // 工具状态变了：叠加层重画一遍
  useEffect(() => {
    sceneRef.current?.requestRender()
  }, [pointTool])

  // ── 钉到画面上（P）：拖平面的角到画面上对应的地方 ──
  const [pin, setPin] = useState<PinState | null>(null)
  const pinRef = useRef<PinState | null>(null)
  pinRef.current = pin

  const startPin = (nodeId: string | null): void => {
    const scene = sceneRef.current
    const d = latest.current.desc
    if (!scene || !nodeId || !d) return
    if (pinRef.current) return
    useScene3d.getState().setMaskEdit(null)
    if (pointToolRef.current) setPointTool(null)
    if (modalRef.current) finishModal(false)
    if (curveEditRef.current) finishCurveEdit()
    setTrackMenu(null)
    const picked = editableObject(d.objects, nodeId)
    if (!picked || picked.kind !== 'plane' || editKindOf(d, nodeId, latest.current.cameraNodeId) !== 'plane') {
      setStatus('「钉到画面上」要先选中一张平面')
      return
    }
    if (picked.followCamera) {
      setStatus('这张平面打开了「跟随摄像机」（贴在摄像机上铺满画面），位置不起作用，钉不了')
      return
    }
    const node = latest.current.graph.nodes.find((item) => item.id === nodeId)
    if (node && PIN_PARAMS.some((key) => isAnimated(node.params?.[key]))) {
      setStatus('这张平面的位置 / 旋转 / 缩放打了关键帧：钉出来的是整段一个位置，先清掉这几项的关键帧')
      return
    }
    if (!scene.cameraView) scene.setCameraView(true)
    setCameraView(scene.cameraView)
    if (!scene.cameraView) {
      setStatus('切不到摄像机视角（渲染3D 还没接摄像机）')
      return
    }
    const rig = scene.planeRig(nodeId)
    const object = editableObject(d.objects, nodeId)
    if (!rig || !object || object.kind !== 'plane') {
      setStatus('找不到这张平面（它在视口里吗？）')
      return
    }
    if (!beginDraft(timelineId)) return
    const base = worldPoseOf(rig.parent, { position: object.position, rotation: object.rotation, scale: object.scale })
    useScene3d.getState().select([nodeId], nodeId)
    setPin({ nodeId, label: node ? nodeLabel(node) : '平面', corners: rig.corners, parentRef: rig.parent, base, pose: base, pins: [], drag: null, rms: 0, mode: 'move' })
    hostRef.current?.focus({ preventScroll: true })
  }
  const finishPin = (confirm: boolean): void => {
    const p = pinRef.current
    if (!p) return
    setPin(null)
    if (confirm && p.pins.length) {
      commitDraft(`钉到画面上：${p.label}`)
      const frames = new Set(p.pins.map((item) => item.frame)).size
      setStatus(`「${p.label}」钉好了：${p.pins.length} 个钉（${frames} 帧），解的是${PIN_MODE_LABEL[p.mode]}，误差 ${p.rms.toFixed(1)} 像素`)
    } else {
      cancelDraft()
      setStatus(confirm ? '一个钉都没有，什么都没改' : '已取消钉到画面上')
    }
  }
  /** 按现在所有的钉从 base 重解，结果写进草稿 */
  const solvePinsNow = (state: PinState, base: WorldPose, pins: Pin[]): PinState => {
    const { size: sz } = trackRef.current
    const solved = pins.length ? solvePins(base, state.corners, state.parentRef, pins, sz) : { pose: base, rmsPx: 0, mode: 'move' as PinMode }
    const local = localParamsOf(state.parentRef, solved.pose)
    const values: Record<string, number> = {
      positionX: local.position[0],
      positionY: local.position[1],
      positionZ: local.position[2],
      rotationX: local.rotation[0],
      rotationY: local.rotation[1],
      rotationZ: local.rotation[2],
      scale: local.scale * 100
    }
    const at = useScene3d.getState().frame
    updateDraft((g) => writeMany(g, state.nodeId, values, at, false))
    return { ...state, base, pose: solved.pose, pins, rms: solved.rmsPx, mode: solved.mode }
  }
  /** 拖到 (clientX, clientY)：这一帧这个角的钉挪过去（没有就加一个），重解 */
  const movePin = (corner: number, clientX: number, clientY: number): void => {
    const p = pinRef.current
    const scene = sceneRef.current
    if (!p || !scene) return
    const comp = scene.compPixelAt(clientX, clientY, true)
    const cam = scene.shotCamera()
    const rig = scene.planeRig(p.nodeId)
    if (!comp || !cam || !rig) return
    const frame = useScene3d.getState().frame
    const next: Pin = { corner, frame, u: comp.u, v: comp.v, cam, parent: rig.parent }
    const pins = [...p.pins.filter((item) => !(item.corner === corner && item.frame === frame)), next]
    const solved = solvePinsNow(p, p.base, pins)
    pinRef.current = { ...solved, drag: corner }
    setPin(pinRef.current)
  }
  /** 视口里离光标最近的角（12 像素以内） */
  const pinCornerAt = (clientX: number, clientY: number): number | null => {
    const p = pinRef.current
    const scene = sceneRef.current
    const rect = hostRef.current?.getBoundingClientRect()
    if (!p || !scene || !rect) return null
    const rig = scene.planeRig(p.nodeId)
    if (!rig) return null
    let best: number | null = null
    let bestD = 12
    for (let i = 0; i < rig.screen.length; i += 1) {
      const pt = rig.screen[i] as { x: number; y: number }
      const d = Math.hypot(pt.x - (clientX - rect.left), pt.y - (clientY - rect.top))
      if (d <= bestD) {
        bestD = d
        best = i
      }
    }
    return best
  }
  /** 右键角：去掉这一帧在它上面的钉 */
  const dropPin = (corner: number): void => {
    const p = pinRef.current
    if (!p) return
    const frame = useScene3d.getState().frame
    const pins = p.pins.filter((item) => !(item.corner === corner && item.frame === frame))
    if (pins.length === p.pins.length) {
      setStatus('这个角在这一帧上没有钉')
      return
    }
    pinRef.current = solvePinsNow(p, p.pose, pins)
    setPin(pinRef.current)
  }
  // 拖角：窗口上收移动和松手（拖出视口也跟着）
  useEffect(() => {
    if (pin?.drag === null || pin?.drag === undefined) return
    const corner = pin.drag
    const onMove = (event: PointerEvent): void => movePin(corner, event.clientX, event.clientY)
    const onUp = (): void => {
      const p = pinRef.current
      if (!p) return
      pinRef.current = { ...p, drag: null, base: p.pose }
      setPin(pinRef.current)
    }
    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('pointerup', onUp, true)
    return () => {
      window.removeEventListener('pointermove', onMove, true)
      window.removeEventListener('pointerup', onUp, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin?.drag])
  // 滚轮 = 推远拉近（绕摄像机中心整体缩放，画面上看着不变）；捕获阶段拦下，视口不缩放
  useEffect(() => {
    const host = hostRef.current
    if (!pin || !host) return
    const onWheel = (event: WheelEvent): void => {
      const p = pinRef.current
      const cam = sceneRef.current?.shotCamera()
      if (!p || !cam) return
      event.preventDefault()
      event.stopPropagation()
      const k = Math.exp(-event.deltaY * 0.0015)
      pinRef.current = solvePinsNow(p, depthSlide(p.pose, cam.C, k), p.pins)
      setPin(pinRef.current)
    }
    host.addEventListener('wheel', onWheel, { capture: true, passive: false })
    return () => host.removeEventListener('wheel', onWheel, { capture: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin !== null])
  // 属性面板「钉到画面上」：store 里记下请求，这里接过去
  const pinRequest = useScene3d((s) => s.pinTool)
  useEffect(() => {
    if (!pinRequest) return
    useScene3d.getState().requestPinTool(null)
    startPin(pinRequest.nodeId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinRequest])
  // 平面没了（删掉 / 撤销掉）：工具收起
  useEffect(() => {
    if (pin && !graph.nodes.some((node) => node.id === pin.nodeId)) {
      setPin(null)
      cancelDraft()
    }
  }, [pin, graph])
  useEffect(() => {
    sceneRef.current?.requestRender()
  }, [pin])

  // ── 编辑自由曲线的点（Tab）：拖点、点线加点、Ctrl+点在末尾加点、右键 / Delete 删点 ──
  const [curveEdit, setCurveEdit] = useState<CurveEdit | null>(null)
  const curveEditRef = useRef<CurveEdit | null>(null)
  curveEditRef.current = curveEdit
  const curveDragRef = useRef<CurveDrag | null>(null)
  const curveLayerRef = useRef<SVGSVGElement>(null)
  const curveHandleRefs = useRef<Array<SVGCircleElement | null>>([])
  const curveNode = curveEdit ? graph.nodes.find((node) => node.id === curveEdit.nodeId) : undefined
  const curvePoints = curveNode ? freePointsOf(curveNode, size) : null

  /** nodeId = 曲线节点；曲线实例也行（编辑它曲线口上接的那条） */
  const startCurveEdit = (nodeId: string | null): void => {
    const g = latest.current.graph
    let node = g.nodes.find((item) => item.id === nodeId)
    if (node?.type === 'curveInstance') {
      const link = linkInto(g, node.id, 'curve')
      node = link ? g.nodes.find((item) => item.id === link.from[0]) : undefined
    }
    if (!node || node.type !== 'curve') {
      setStatus('编辑曲线的点：先选中一条曲线（或者用它的曲线实例）')
      return
    }
    if (curveShapeOf(node) !== 'free') {
      setStatus(`「${nodeLabel(node)}」不是自由曲线：先在属性面板里点「转成自由曲线」，再编辑它的点`)
      return
    }
    if (pointToolRef.current) setPointTool(null)
    if (pinRef.current) finishPin(false)
    if (modalRef.current) finishModal(false)
    useScene3d.getState().setMaskEdit(null)
    setTrackMenu(null)
    useScene3d.getState().select([node.id], node.id)
    setCurveEdit({ nodeId: node.id, label: nodeLabel(node), active: null })
    hostRef.current?.focus({ preventScroll: true })
  }
  const finishCurveEdit = (): void => {
    if (!curveEditRef.current) return
    if (curveDragRef.current) {
      curveDragRef.current = null
      cancelDraft()
    }
    setCurveEdit(null)
    setStatus('曲线的点编辑完了')
  }
  const curveInfoNow = (): { world: THREE.Matrix4; overlay: CurveOverlay } | null => {
    const edit = curveEditRef.current
    return edit ? (sceneRef.current?.curveInfo(edit.nodeId) ?? null) : null
  }
  const writeCurvePoints =
    (nodeId: string, points: Vec3[]) =>
      (g: Scene3d): Scene3d =>
        setParam(g, nodeId, 'points', encodeCurvePoints(points))
  const currentCurvePoints = (nodeId: string): Vec3[] =>
    freePointsOf(
      latest.current.graph.nodes.find((item) => item.id === nodeId),
      trackRef.current.size
    )
  /** 屏幕上离光标最近的点（9 像素以内）是第几个 */
  const curveHandleAt = (clientX: number, clientY: number): number | null => {
    const scene = sceneRef.current
    const info = curveInfoNow()
    const rect = hostRef.current?.getBoundingClientRect()
    if (!scene || !info?.overlay.free || !rect) return null
    let best: number | null = null
    let bestD = 9
    info.overlay.free.forEach((p, i) => {
      const w = curveShapeToWorld(info, p)
      const at = scene.toScreen([w.x, w.y, w.z])
      // 在摄像机背后的点投出来的位置是反的：不算
      if (!(at.z > -1 && at.z < 1)) return
      const d = Math.hypot(at.x - (clientX - rect.left), at.y - (clientY - rect.top))
      if (d <= bestD) {
        bestD = d
        best = i
      }
    })
    return best
  }
  /** 光标点在曲线的线上（7 像素以内）：那一处的弧长和世界坐标 */
  const curveLineAt = (clientX: number, clientY: number): { s: number; world: THREE.Vector3 } | null => {
    const scene = sceneRef.current
    const info = curveInfoNow()
    const rect = hostRef.current?.getBoundingClientRect()
    if (!scene || !info || !rect) return null
    const { line, lineS } = info.overlay
    const mx = clientX - rect.left
    const my = clientY - rect.top
    let best = 7
    let hit: { s: number; world: THREE.Vector3 } | null = null
    let prev: { x: number; y: number; w: THREE.Vector3 } | null = null
    for (let k = 0; k < lineS.length; k += 1) {
      const w = new THREE.Vector3(line[k * 3] as number, line[k * 3 + 1] as number, line[k * 3 + 2] as number).applyMatrix4(info.world)
      const at = scene.toScreen([w.x, w.y, w.z])
      // 在摄像机背后的那一段投出来是反的：断开，不拿来碰
      if (!(at.z > -1 && at.z < 1)) {
        prev = null
        continue
      }
      if (prev) {
        const vx = at.x - prev.x
        const vy = at.y - prev.y
        const l2 = vx * vx + vy * vy
        const t = l2 > 0 ? Math.min(1, Math.max(0, ((mx - prev.x) * vx + (my - prev.y) * vy) / l2)) : 0
        const d = Math.hypot(prev.x + t * vx - mx, prev.y + t * vy - my)
        if (d < best) {
          best = d
          const s0 = lineS[k - 1] as number
          hit = { s: s0 + t * ((lineS[k] as number) - s0), world: prev.w.clone().lerp(w, t) }
        }
      }
      prev = { x: at.x, y: at.y, w }
    }
    return hit
  }
  /** 按下了某个点：开始拖（Shift = 沿着曲线所在面的法线挪） */
  const startCurveDrag = (index: number, clientX: number, clientY: number, along: boolean): void => {
    const edit = curveEditRef.current
    const info = curveInfoNow()
    if (!edit || !info?.overlay.free) return
    const points = currentCurvePoints(edit.nodeId)
    const p = points[index]
    if (!p || !beginDraft(timelineId)) return
    curveDragRef.current = {
      index,
      along,
      start: { x: clientX, y: clientY },
      point: curveShapeToWorld(info, p),
      normal: curveNormalOf(info),
      points,
      moved: false
    }
    setCurveEdit({ ...edit, active: index })
  }
  const moveCurveDrag = (clientX: number, clientY: number): void => {
    const d = curveDragRef.current
    const edit = curveEditRef.current
    const scene = sceneRef.current
    const info = curveInfoNow()
    if (!d || !edit || !scene || !info) return
    let world: THREE.Vector3 | null
    if (d.along) {
      // 沿法线：把鼠标位移投到法线在屏幕上的方向上（和 G 锁轴一样）
      const p0 = scene.toScreen([d.point.x, d.point.y, d.point.z])
      const tip = d.point.clone().addScaledVector(d.normal, 100)
      const p1 = scene.toScreen([tip.x, tip.y, tip.z])
      const sx = p1.x - p0.x
      const sy = p1.y - p0.y
      const len = Math.hypot(sx, sy)
      const dx = clientX - d.start.x
      const dy = clientY - d.start.y
      const amount = len > 0.5 ? ((dx * sx + dy * sy) / len / len) * 100 : -dy * scene.worldPerPixel([d.point.x, d.point.y, d.point.z])
      world = d.point.clone().addScaledVector(d.normal, amount)
    } else {
      world = scene.rayPlane(clientX, clientY, d.point, d.normal)
    }
    if (!world) return
    const shape = curveWorldToShape(info, world)
    // 在面里挪：离开面的距离不变（免得一点点漂）
    if (!d.along) shape[2] = (d.points[d.index] as Vec3)[2]
    d.moved = true
    updateDraft(writeCurvePoints(edit.nodeId, d.points.map((p, i) => (i === d.index ? shape : p))))
  }
  const endCurveDrag = (commit: boolean): void => {
    const d = curveDragRef.current
    const edit = curveEditRef.current
    curveDragRef.current = null
    if (!d) return
    if (commit && d.moved && edit) commitDraft(`挪${edit.label}的第 ${d.index + 1} 个点`)
    else cancelDraft()
  }
  /** 点在线上：在这一处插一个点 */
  const insertCurvePoint = (hit: { s: number; world: THREE.Vector3 }): void => {
    const edit = curveEditRef.current
    const info = curveInfoNow()
    if (!edit || !info?.overlay.freeS) return
    const points = currentCurvePoints(edit.nodeId)
    const index = Math.min(points.length, curveInsertIndex(info.overlay.freeS, info.overlay.closed, hit.s))
    const shape = curveWorldToShape(info, hit.world)
    editGraph(timelineId, `${edit.label}加一个点`, writeCurvePoints(edit.nodeId, [...points.slice(0, index), shape, ...points.slice(index)]))
    setCurveEdit({ ...edit, active: index })
  }
  /** Ctrl+点空白处：在末尾接一个点（落在曲线所在的面上，和最后一个点一样离面多远） */
  const appendCurvePoint = (clientX: number, clientY: number): void => {
    const edit = curveEditRef.current
    const scene = sceneRef.current
    const info = curveInfoNow()
    if (!edit || !scene || !info) return
    const points = currentCurvePoints(edit.nodeId)
    const last = points[points.length - 1]
    if (!last) return
    const world = scene.rayPlane(clientX, clientY, curveShapeToWorld(info, last), curveNormalOf(info))
    if (!world) {
      setStatus('这个角度看过去点不到曲线所在的面上（视线和面平行），转一下视角再加')
      return
    }
    const shape = curveWorldToShape(info, world)
    shape[2] = last[2]
    editGraph(timelineId, `${edit.label}末尾加一个点`, writeCurvePoints(edit.nodeId, [...points, shape]))
    setCurveEdit({ ...edit, active: points.length })
  }
  const removeCurvePoint = (index: number): void => {
    const edit = curveEditRef.current
    if (!edit) return
    const points = currentCurvePoints(edit.nodeId)
    if (points.length <= 2) {
      setStatus('曲线至少要留 2 个点')
      return
    }
    editGraph(timelineId, `${edit.label}删掉第 ${index + 1} 个点`, writeCurvePoints(edit.nodeId, points.filter((_, i) => i !== index)))
    setCurveEdit({ ...edit, active: null })
  }
  // 拖点：窗口上收移动和松手（拖出视口也跟着）
  useEffect(() => {
    if (!curveEdit) return
    const onMove = (event: PointerEvent): void => {
      if (curveDragRef.current) moveCurveDrag(event.clientX, event.clientY)
    }
    const onUp = (): void => {
      if (curveDragRef.current) endCurveDrag(true)
    }
    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('pointerup', onUp, true)
    return () => {
      window.removeEventListener('pointermove', onMove, true)
      window.removeEventListener('pointerup', onUp, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curveEdit !== null])
  // 属性面板「在视口里编辑点」：store 里记下请求，这里接过去
  const curveRequest = useScene3d((s) => s.curveTool)
  useEffect(() => {
    if (!curveRequest) return
    useScene3d.getState().requestCurveTool(null)
    startCurveEdit(curveRequest.nodeId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curveRequest])
  // 曲线没了 / 不再是自由曲线（删掉、撤销、换了形状）：工具收起
  useEffect(() => {
    if (!curveEdit) return
    const node = graph.nodes.find((item) => item.id === curveEdit.nodeId)
    if (!node || curveShapeOf(node) !== 'free') {
      curveDragRef.current = null
      setCurveEdit(null)
    }
  }, [curveEdit, graph])
  useEffect(() => {
    sceneRef.current?.requestRender()
  }, [curveEdit, curvePoints?.length])

  // ── 点云上右键：在这里放平面 / 设为地面 / 对焦到这里 / 删掉手动加的点；摄像机视角里右键画面空白处：从这里加一个点 ──
  const [trackMenu, setTrackMenu] = useState<{ x: number; y: number; index: number | null; comp: { u: number; v: number } | null } | null>(null)
  const trackMenuPos = useFloatingMenu<HTMLDivElement>(
    trackMenu ? { x: trackMenu.x, y: trackMenu.y, key: `tp${trackMenu.index ?? `c${Math.round(trackMenu.x)},${Math.round(trackMenu.y)}`}` } : null
  )
  const onContextMenu = (event: ReactMouseEvent<HTMLDivElement>): void => {
    // G / R / S 进行中右键是取消（窗口上的捕获监听在管），这里不弹菜单
    if (modalRef.current) return
    event.preventDefault()
    if (pointToolRef.current) {
      cancelPointTool()
      return
    }
    // 钉到画面上：右键角去掉这一帧的钉，别处不弹菜单
    if (pinRef.current) {
      const corner = pinCornerAt(event.clientX, event.clientY)
      if (corner !== null) dropPin(corner)
      return
    }
    // 编辑曲线的点：右键点 = 删掉它，别处不弹菜单
    if (curveEditRef.current) {
      const index = curveHandleAt(event.clientX, event.clientY)
      if (index !== null) removeCurvePoint(index)
      return
    }
    const scene = sceneRef.current
    if (!scene || !trackNodeId || !trackData) return
    const index = scene.pickTrackPoint(event.clientX, event.clientY, 10)
    if (index === null) {
      const comp = scene.compPixelAt(event.clientX, event.clientY)
      if (comp) {
        setTrackMenu({ x: event.clientX, y: event.clientY, index: null, comp })
        return
      }
      if (showPoints && trackData.points.length) {
        setStatus('右键点在点云的点上：在这里放平面 / 设为地面 / 对焦到这里；摄像机视角里右键画面上没有点的地方：从这里加一个点')
      }
      setTrackMenu(null)
      return
    }
    setTrackMenu({ x: event.clientX, y: event.clientY, index, comp: null })
  }
  const startPointFromMenu = (): void => {
    const menu = trackMenu
    setTrackMenu(null)
    if (!menu?.comp || !trackNodeId) return
    const first: TrackClick = { frame: useScene3d.getState().frame, u: menu.comp.u, v: menu.comp.v }
    startPointTool(trackNodeId, first)
    if (trackData && trackClicksNeeded(trackData) === 2) {
      setStatus(`第 ${first.frame} 帧点好了：换一帧（← / → 或拖时间条，摄像机挪开一段的），在同一个东西上再点一下`)
    }
  }
  const removeUserPoint = (): void => {
    const menu = trackMenu
    setTrackMenu(null)
    if (!menu || menu.index === null || !trackNodeId) return
    setStatus(removeTrackUserPoint(timelineId, trackNodeId, menu.index).message)
  }
  const runTrackAction = (kind: 'plane' | 'ground' | 'focus'): void => {
    const menu = trackMenu
    setTrackMenu(null)
    if (!menu || menu.index === null || !trackNodeId) return
    const at = useScene3d.getState().frame
    const result =
      kind === 'plane'
        ? placePlaneAtTrackPoint(timelineId, trackNodeId, menu.index, at, size)
        : kind === 'ground'
          ? setGroundAtTrackPoint(timelineId, trackNodeId, menu.index)
          : focusAtTrackPoint(timelineId, trackNodeId, menu.index, at, size)
    useEditor.getState().setStatus(result.message)
    if (result.ok && kind === 'ground') {
      // 坐标整个换了：看全部
      requestAnimationFrame(() => sceneRef.current?.frameNodes(null))
    }
  }

  // 第一次有画面时看全部
  const framedRef = useRef(false)
  useEffect(() => {
    if (framedRef.current || !sceneRef.current || !desc) return
    framedRef.current = true
    syncNow(false)
    sceneRef.current.frameNodes(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desc])

  // ── 操纵器：挂在属性面板正在看的那个平面 / 组 / 曲线 / 摄像机上 ──
  const activeKind = useMemo(() => editKindOf(desc, active, cameraNodeId, looseCurves), [desc, active, cameraNodeId, looseCurves])
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    syncNow(false)
    // 加点 / 钉到画面上 / 编辑曲线的点进行中不挂操纵器（左键是点画面 / 拖角 / 拖点，别拖到东西）
    scene.attach(activeKind && !modal && !pointTool && !pin && !curveEdit ? active : null, gizmoMode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, activeKind, gizmoMode, modal, desc, pointTool, pin, curveEdit, looseCurves])

  const gizmoStart = useRef<{
    nodeId: string
    kind: EditKind
    mode: GizmoMode
    scale: number
    position: Vec3
    orbitTarget: Vec3 | null
  } | null>(null)
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const gizmo = scene.gizmo
    const onDown = (): void => {
      const nodeId = editTargetOf(latest.current.graph, useScene3d.getState().active)
      const { desc: d, cameraNodeId: cam, looseCurves: loose } = latest.current
      const kind = editKindOf(d, nodeId, cam, loose)
      if (!nodeId || !kind) return
      const pose = kind === 'camera' ? null : editPoseOf(d, nodeId, loose)
      if (kind === 'camera' ? !d : !pose) return
      gizmoStart.current = {
        nodeId,
        kind,
        mode: gizmo.getMode(),
        scale: pose?.scale ?? 1,
        position: pose ? pose.position : (d?.camera.position ?? [0, 0, 0]),
        orbitTarget: kind === 'camera' && d?.camera.mode === 'orbit' ? d.camera.target : null
      }
      beginDraft(timelineId)
    }
    const onChange = (): void => {
      const start = gizmoStart.current
      const pose: ObjectPose | null = scene.heldPose()
      if (!start || !pose || !gizmo.object) return
      const { frame: at, autoKey: auto } = useScene3d.getState()
      const values: Record<string, number> = {}
      if (start.mode === 'translate') {
        if (start.orbitTarget) {
          // 环绕目标点的摄像机：拖机身 = 整个环绕（目标点）跟着挪
          values.targetX = start.orbitTarget[0] + pose.position[0] - start.position[0]
          values.targetY = start.orbitTarget[1] + pose.position[1] - start.position[1]
          values.targetZ = start.orbitTarget[2] + pose.position[2] - start.position[2]
        } else {
          values.positionX = pose.position[0]
          values.positionY = pose.position[1]
          values.positionZ = pose.position[2]
        }
      } else if (start.mode === 'rotate') {
        values.rotationX = pose.rotation[0]
        values.rotationY = pose.rotation[1]
        values.rotationZ = pose.rotation[2]
      } else if (start.kind === 'object') {
        // 模型、空物体：按轴缩放（整体缩放不动，拖哪根轴改哪根；场景的轴 = 存的 scaleX / Y / Z）
        const uniform = Math.max(1e-6, start.scale)
        values.scaleX = (pose.scale[0] / uniform) * 100
        values.scaleY = (pose.scale[1] / uniform) * 100
        values.scaleZ = (pose.scale[2] / uniform) * 100
      } else if (start.kind !== 'camera') {
        // 只认等比缩放：拖了哪根轴就按那根轴的比例三轴一起缩
        const ratios = pose.scale.map((value) => value / Math.max(1e-6, start.scale))
        const pickRatio = ratios.reduce((best, value) => (Math.abs(value - 1) > Math.abs(best - 1) ? value : best), 1)
        const next = Math.max(0, start.scale * pickRatio)
        gizmo.object.scale.setScalar(Math.max(1e-4, next))
        values.scale = next * 100
      }
      updateDraft((g) => writeMany(g, start.nodeId, values, at, auto))
    }
    const onUp = (): void => {
      const start = gizmoStart.current
      gizmoStart.current = null
      if (!start) return
      const node = latest.current.graph.nodes.find((item) => item.id === start.nodeId)
      const what = start.kind === 'camera' ? '摄像机' : node ? nodeLabel(node) : '对象'
      commitDraft(`${start.mode === 'translate' ? '移动' : start.mode === 'rotate' ? '旋转' : '缩放'}${what}`)
    }
    gizmo.addEventListener('mouseDown', onDown)
    gizmo.addEventListener('objectChange', onChange)
    gizmo.addEventListener('mouseUp', onUp)
    return () => {
      gizmo.removeEventListener('mouseDown', onDown)
      gizmo.removeEventListener('objectChange', onChange)
      gizmo.removeEventListener('mouseUp', onUp)
    }
  }, [timelineId, failed])

  // ── 叠在画面上的东西：右上角坐标轴、摄像机视角的遮幅（每次视口重画后跟着摆） ──
  const paintOverlays = (scene: ViewportScene): void => {
    const dirs = scene.axisWidget()
    const order = dirs.map((item, index) => ({ item, index })).sort((a, b) => a.item.z - b.item.z)
    // 离看的人远的先画（SVG 按文档顺序叠）：每次按 z 重新排一遍子节点
    order.forEach(({ item, index }) => {
      const el = axisRefs.current[index]
      if (!el) return
      el.setAttribute('transform', `translate(${32 + item.x * 22} ${32 + item.y * 22})`)
      el.parentNode?.appendChild(el)
    })
    dirs.slice(0, 3).forEach((item, index) => {
      const line = axisLineRefs.current[index]
      if (!line) return
      line.setAttribute('x2', String(32 + item.x * 22))
      line.setAttribute('y2', String(32 + item.y * 22))
    })
    const matte = matteRef.current
    const frameEl = matteFrameRef.current
    if (matte && frameEl) {
      const on = scene.cameraView
      matte.style.display = on ? '' : 'none'
      frameEl.style.display = on ? '' : 'none'
      if (on) {
        const host = hostRef.current?.getBoundingClientRect()
        const w = host?.width ?? 0
        const h = host?.height ?? 0
        const f = scene.frame
        matte.setAttribute('d', `M0 0H${w}V${h}H0Z M${f.x} ${f.y}v${f.h}h${f.w}v${-f.h}Z`)
        frameEl.setAttribute('x', String(f.x))
        frameEl.setAttribute('y', String(f.y))
        frameEl.setAttribute('width', String(f.w))
        frameEl.setAttribute('height', String(f.h))
      }
    }
    paintPointTool(scene)
    paintPin(scene)
    paintCurve(scene)
  }

  /** 编辑曲线的点：每个点一个把手跟着曲线走（第一个点大一圈，选中的实心）。只用 ref（建场景时就挂给了视口的重画回调） */
  const paintCurve = (scene: ViewportScene): void => {
    const layer = curveLayerRef.current
    if (!layer) return
    const edit = curveEditRef.current
    const info = edit ? scene.curveInfo(edit.nodeId) : null
    const free = info?.overlay.free ?? null
    layer.style.display = info && free ? '' : 'none'
    if (!edit || !info || !free) return
    curveHandleRefs.current.forEach((el, i) => {
      if (!el) return
      const p = free[i]
      if (!p) {
        el.style.display = 'none'
        return
      }
      const w = curveShapeToWorld(info, p)
      const at = scene.toScreen([w.x, w.y, w.z])
      if (!(at.z > -1 && at.z < 1)) {
        el.style.display = 'none'
        return
      }
      el.style.display = ''
      el.setAttribute('cx', at.x.toFixed(1))
      el.setAttribute('cy', at.y.toFixed(1))
      el.setAttribute('class', `s3d-curve-handle${i === 0 ? ' first' : ''}${edit.active === i ? ' on' : ''}`)
    })
  }

  /** 钉到画面上：四个角的把手跟着平面走；这一帧的钉画成十字，和它的角之间连一条线（解得准时线几乎看不见） */
  const paintPin = (scene: ViewportScene): void => {
    const layer = pinLayerRef.current
    if (!layer) return
    const p = pinRef.current
    const rig = p && scene.cameraView ? scene.planeRig(p.nodeId) : null
    layer.style.display = rig ? '' : 'none'
    if (!p || !rig) return
    const frame = useScene3d.getState().frame
    pinOutlineRef.current?.setAttribute('points', rig.screen.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' '))
    for (let i = 0; i < 4; i += 1) {
      const pt = rig.screen[i] as { x: number; y: number }
      const handle = pinHandleRefs.current[i]
      const target = pinTargetRefs.current[i]
      const link = pinLinkRefs.current[i]
      const here = p.pins.find((item) => item.corner === i && item.frame === frame)
      const elsewhere = !here && p.pins.some((item) => item.corner === i)
      if (handle) {
        handle.setAttribute('cx', pt.x.toFixed(1))
        handle.setAttribute('cy', pt.y.toFixed(1))
        handle.setAttribute('class', `s3d-pin-handle${here ? ' pinned' : elsewhere ? ' pinned-other' : ''}${p.drag === i ? ' dragging' : ''}`)
      }
      if (target && link) {
        if (here) {
          const at = scene.compToView(here.u, here.v)
          target.style.display = ''
          target.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`)
          link.style.display = ''
          link.setAttribute('x1', pt.x.toFixed(1))
          link.setAttribute('y1', pt.y.toFixed(1))
          link.setAttribute('x2', at.x.toFixed(1))
          link.setAttribute('y2', at.y.toFixed(1))
        } else {
          target.style.display = 'none'
          link.style.display = 'none'
        }
      }
    }
  }

  /**
   * 加点的叠加层：同一帧上标出第一次点的地方；换了帧画出第一次点的那条视线投到这一帧上的样子（核线）——
   * 第二下点在这条线上才对得上。只用 ref（这个函数在建场景时就挂给了视口的重画回调）
   */
  const paintPointTool = (scene: ViewportScene): void => {
    const layer = triLayerRef.current
    const line = triLineRef.current
    const mark = triMarkRef.current
    const clip = triClipRef.current
    if (!layer || !line || !mark || !clip) return
    const tool = pointToolRef.current
    const { data, size: sz } = trackRef.current
    const on = Boolean(tool && data && scene.cameraView)
    layer.style.display = on ? '' : 'none'
    if (!on || !tool || !data) return
    const f = scene.frame
    clip.setAttribute('x', String(f.x))
    clip.setAttribute('y', String(f.y))
    clip.setAttribute('width', String(f.w))
    clip.setAttribute('height', String(f.h))
    const first = tool.first
    const at = useScene3d.getState().frame
    const toView = (u: number, v: number): string => `${(f.x + (u / sz.width) * f.w).toFixed(1)},${(f.y + (v / sz.height) * f.h).toFixed(1)}`
    if (first && at === first.frame) {
      mark.style.display = ''
      const [x, y] = toView(first.u, first.v).split(',')
      mark.setAttribute('transform', `translate(${x} ${y})`)
    } else mark.style.display = 'none'
    if (first && at !== first.frame && tool.needs === 2) {
      const pts = trackEpipolarLine(data, first, at, sz)
      line.style.display = pts.length >= 2 ? '' : 'none'
      line.setAttribute('points', pts.map((p) => toView(p.u, p.v)).join(' '))
    } else line.style.display = 'none'
  }

  const select = (nodeId: string | null, additive: boolean): void => {
    const ui = useScene3d.getState()
    if (!nodeId) {
      if (!additive) ui.select([], null)
      return
    }
    if (additive) {
      const has = ui.selected.includes(nodeId)
      ui.select(has ? ui.selected.filter((id) => id !== nodeId) : [...ui.selected, nodeId], has ? undefined : nodeId)
    } else {
      ui.select([nodeId], nodeId)
    }
  }

  // ── G / R / S ──
  const startModal = (op: ModalOp): void => {
    const scene = sceneRef.current
    const nodeId = editTargetOf(graph, useScene3d.getState().active)
    if (!scene || !nodeId) return
    const kind = editKindOf(desc, nodeId, cameraNodeId, looseCurves)
    if (!kind) {
      useEditor.getState().setStatus('先在视口或节点区选中一张平面、一个变换3D / 复制器 / 曲线实例、一条曲线，或者摄像机')
      return
    }
    const camera = desc?.camera ?? null
    if (kind === 'camera' && (op === 'scale' || !camera)) return
    if (kind === 'camera' && op === 'rotate' && camera?.target) {
      useEditor.getState().setStatus('摄像机现在对着目标点：转动方向请移动目标点，或在属性里改成「自由旋转」')
      return
    }
    const where = scene.frameOf(nodeId)
    if (!where) return
    const pose = kind === 'camera' ? null : editPoseOf(desc, nodeId, looseCurves)
    if (!pose && !camera) return
    const node = graph.nodes.find((item) => item.id === nodeId)
    if (!beginDraft(timelineId)) return
    setModal({
      op,
      nodeId,
      kind,
      label: kind === 'camera' ? '摄像机' : node ? nodeLabel(node) : '对象',
      axis: null,
      start: { ...mouseRef.current },
      mouse: { ...mouseRef.current },
      center: scene.toScreen(where.world),
      position: pose ? pose.position : (camera?.position ?? [0, 0, 0]),
      rotation: pose ? pose.rotation : (camera?.rotation ?? [0, 0, 0]),
      scale: pose?.scale ?? 1,
      world: where.world,
      parent: where.parent,
      orbitTarget: kind === 'camera' && camera?.mode === 'orbit' ? camera.target : null
    })
  }

  const applyModal = (m: Modal): void => {
    const scene = sceneRef.current
    if (!scene) return
    const dx = m.mouse.x - m.start.x
    const dy = m.mouse.y - m.start.y
    const values: Record<string, number> = {}
    if (m.op === 'grab') {
      // 先算世界里挪了多少，再换成相对父级的位置（组里的东西、复制器整体都对）
      const move = new THREE.Vector3()
      if (m.axis) {
        // 锁轴（世界坐标轴）：把鼠标位移投到这根轴在屏幕上的方向上
        const a = AXIS_VEC[m.axis]
        const p0 = scene.toScreen(m.world)
        const p1 = scene.toScreen([m.world[0] + a[0] * 100, m.world[1] + a[1] * 100, m.world[2] + a[2] * 100])
        const sx = p1.x - p0.x
        const sy = p1.y - p0.y
        const len = Math.hypot(sx, sy)
        const amount = len > 0.5 ? ((dx * sx + dy * sy) / len / len) * 100 : -dy * scene.worldPerPixel(m.world)
        move.set(a[0] * amount, a[1] * amount, a[2] * amount)
      } else {
        const wpp = scene.worldPerPixel(m.world)
        const { right, up } = scene.basis()
        move.copy(right.multiplyScalar(dx * wpp).add(up.multiplyScalar(-dy * wpp)))
      }
      if (m.orbitTarget) {
        values.targetX = m.orbitTarget[0] + move.x
        values.targetY = m.orbitTarget[1] + move.y
        values.targetZ = m.orbitTarget[2] + move.z
      } else {
        const local = new THREE.Vector3(...m.world).add(move).applyMatrix4(m.parent.clone().invert())
        values.positionX = local.x
        values.positionY = local.y
        values.positionZ = local.z
      }
    } else if (m.op === 'rotate') {
      const a0 = Math.atan2(m.start.y - m.center.y, m.start.x - m.center.x)
      const a1 = Math.atan2(m.mouse.y - m.center.y, m.mouse.x - m.center.x)
      const delta = a1 - a0
      const { forward } = scene.basis()
      // 屏幕上顺时针拖 = 绕「朝里」的方向正转；锁了轴就看那根轴朝里还是朝外
      const axis = m.axis ? new THREE.Vector3(...AXIS_VEC[m.axis]) : forward.clone()
      const sign = m.axis ? (axis.dot(forward) >= 0 ? 1 : -1) : 1
      const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(m.rotation[0] * DEG, m.rotation[1] * DEG, m.rotation[2] * DEG, 'YXZ'))
      const turn = new THREE.Quaternion().setFromAxisAngle(axis.normalize(), delta * sign)
      // 世界里的转动换到父级里：P⁻¹ · 转动 · P · 原来的朝向
      const parentQ = new THREE.Quaternion()
      m.parent.decompose(new THREE.Vector3(), parentQ, new THREE.Vector3())
      const q = parentQ.clone().invert().multiply(turn).multiply(parentQ).multiply(q0)
      const euler = new THREE.Euler().setFromQuaternion(q, 'YXZ')
      values.rotationX = euler.x / DEG
      values.rotationY = euler.y / DEG
      values.rotationZ = euler.z / DEG
    } else {
      const d0 = Math.max(4, Math.hypot(m.start.x - m.center.x, m.start.y - m.center.y))
      const d1 = Math.hypot(m.mouse.x - m.center.x, m.mouse.y - m.center.y)
      values.scale = m.scale * (d1 / d0) * 100
    }
    const { frame: at, autoKey: auto } = useScene3d.getState()
    updateDraft((g) => writeMany(g, m.nodeId, values, at, auto))
  }

  const finishModal = (confirm: boolean): void => {
    const m = modalRef.current
    if (!m) return
    setModal(null)
    if (confirm) commitDraft(`${OP_LABEL[m.op]}${m.label}`)
    else cancelDraft()
  }

  useEffect(() => {
    if (!modal) return
    const host = hostRef.current
    const onMove = (event: PointerEvent): void => {
      const rect = host?.getBoundingClientRect()
      if (!rect) return
      const m = modalRef.current
      if (!m) return
      const next = { ...m, mouse: { x: event.clientX - rect.left, y: event.clientY - rect.top } }
      mouseRef.current = next.mouse
      setModal(next)
      applyModal(next)
    }
    const onDown = (event: PointerEvent): void => {
      event.preventDefault()
      event.stopPropagation()
      finishModal(event.button === 0)
    }
    const onMenu = (event: MouseEvent): void => event.preventDefault()
    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('contextmenu', onMenu, true)
    return () => {
      window.removeEventListener('pointermove', onMove, true)
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('contextmenu', onMenu, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal !== null])

  // ── 鼠标：左键点选（拖操纵器、Alt+左键转视角时不算） ──
  const downRef = useRef<{ x: number; y: number; additive: boolean } | null>(null)
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    focusArea(event.currentTarget)
    if (event.button !== 2) setTrackMenu(null)
    const scene = sceneRef.current
    if (!scene || modalRef.current) return
    if (event.button !== 0 || event.altKey) return
    // 钉到画面上：左键按在角上就开始拖（别处什么都不做，不改选中）
    if (pinRef.current) {
      const corner = pinCornerAt(event.clientX, event.clientY)
      if (corner !== null) {
        event.preventDefault()
        pinRef.current = { ...pinRef.current, drag: corner }
        setPin(pinRef.current)
      }
      return
    }
    // 编辑曲线的点：按在点上就开始拖；别处先记下，松手时看是点在线上（加点）还是 Ctrl+点（末尾加点）
    if (curveEditRef.current) {
      const index = curveHandleAt(event.clientX, event.clientY)
      if (index !== null) {
        event.preventDefault()
        startCurveDrag(index, event.clientX, event.clientY, event.shiftKey)
        return
      }
      downRef.current = { x: event.clientX, y: event.clientY, additive: event.ctrlKey || event.metaKey }
      return
    }
    if (scene.gizmo.dragging || scene.gizmo.axis) return
    downRef.current = { x: event.clientX, y: event.clientY, additive: event.shiftKey || event.ctrlKey }
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const rect = hostRef.current?.getBoundingClientRect()
    if (rect) mouseRef.current = { x: event.clientX - rect.left, y: event.clientY - rect.top }
    // 焦点丢到 body 上了（弹出的菜单、对话框关掉）：鼠标在视口里一动就接回来
    if (document.activeElement === document.body) focusArea(event.currentTarget)
  }
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const down = downRef.current
    downRef.current = null
    const scene = sceneRef.current
    if (!down || !scene || event.button !== 0) return
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 4) return
    // 加点进行中：左键是在画面上点，不是选东西
    if (pointToolRef.current) {
      pointToolClick(event.clientX, event.clientY)
      return
    }
    // 编辑曲线的点：点在线上 = 在那儿加一个点；Ctrl+点空白处 = 末尾加一个；点空白处 = 不选点
    const edit = curveEditRef.current
    if (edit) {
      const hit = curveLineAt(event.clientX, event.clientY)
      if (hit) insertCurvePoint(hit)
      else if (down.additive) appendCurvePoint(event.clientX, event.clientY)
      else if (edit.active !== null) setCurveEdit({ ...edit, active: null })
      return
    }
    const hit = scene.pick(event.clientX, event.clientY)
    // 节点组：没进组时点中组里的东西，选中的是这一层上的那个组（整个模型）；进了组只能选组里的
    const target = hit ? (hit.kind === 'camera' ? hit.nodeId : selectableAt(graph, hit.nodeId, level)) : null
    if (hit && !target) {
      useEditor.getState().setStatus('点中的东西不在当前进到的节点组里：先出组（节点区按 Tab / Esc）再选')
      return
    }
    select(target, down.additive)
  }

  /**
   * Ctrl+P 设父级（Blender 一样）：选中的几个物体挂到「最后点的那个」（空物体 / 变换3D）下面，世界里的位置不变
   * （按这一帧换算成相对新父级的位置 / 旋转 / 缩放）；Alt+P 清除父级：从父级上摘下来，同样保持位置
   */
  const reparent = (clear: boolean): void => {
    const scene = sceneRef.current
    const ui = useScene3d.getState()
    if (!scene) return
    const parentId = clear ? null : editTargetOf(graph, ui.active)
    const parentNode = parentId ? graph.nodes.find((node) => node.id === parentId) : undefined
    if (!clear && !canParent(parentNode)) {
      useEditor.getState().setStatus('设父级：先选几个物体，再按住 Shift 点空物体（或变换3D），按 Ctrl+P')
      return
    }
    const children = ui.selected
      .filter((id) => id !== ui.active || clear)
      .map((id) => editTargetOf(graph, id))
      .filter((id): id is string => Boolean(id) && id !== parentId)
    if (!children.length) {
      useEditor.getState().setStatus(clear ? 'Alt+P：先选中要从父级上摘下来的物体' : '设父级：除了父级，还要再选至少一个物体')
      return
    }
    // 现在的世界姿态（这一帧）
    const worlds = new Map<string, THREE.Matrix4>()
    for (const id of children) {
      const where = scene.frameOf(id)
      const pose = editPoseOf(desc, id, looseCurves)
      if (!where || !pose) continue
      const s3 = scale3Of(desc, id)
      const local = new THREE.Matrix4().compose(
        new THREE.Vector3(...pose.position),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.rotation[0] * DEG, pose.rotation[1] * DEG, pose.rotation[2] * DEG, 'YXZ')),
        new THREE.Vector3(pose.scale * s3[0], pose.scale * s3[1], pose.scale * s3[2])
      )
      worlds.set(id, where.parent.clone().multiply(local))
    }
    const label = clear ? '清除父级' : `设父级「${parentNode ? nodeLabel(parentNode) : ''}」`
    const parentWorld = parentId ? scene.frameOf(parentId) : null
    const parentPose = parentId ? editPoseOf(desc, parentId, looseCurves) : null
    let moved: string[] = []
    editGraph(timelineId, label, (g) => {
      const result = clear ? clearParent(g, children) : parentTo(g, children, parentId as string)
      moved = result.moved
      let next = result.graph
      const { frame: at, autoKey: auto } = useScene3d.getState()
      for (const id of result.moved) {
        const world = worlds.get(id)
        if (!world) continue
        // 新父级的世界矩阵：设父级 = 那个空物体自己；清除父级 = 原来父级的父级（近似：原父级所在的那一层）
        let base = new THREE.Matrix4()
        if (!clear && parentWorld && parentPose) {
          const ps = scale3Of(desc, parentId as string)
          base = parentWorld.parent.clone().multiply(
            new THREE.Matrix4().compose(
              new THREE.Vector3(...parentPose.position),
              new THREE.Quaternion().setFromEuler(new THREE.Euler(parentPose.rotation[0] * DEG, parentPose.rotation[1] * DEG, parentPose.rotation[2] * DEG, 'YXZ')),
              new THREE.Vector3(parentPose.scale * ps[0], parentPose.scale * ps[1], parentPose.scale * ps[2])
            )
          )
        } else if (clear) {
          const oldParent = parentOf(g, id)
          const up = oldParent ? scene.frameOf(oldParent.id) : null
          if (up) base = up.parent.clone()
        }
        const local = base.clone().invert().multiply(world)
        const p = new THREE.Vector3()
        const q = new THREE.Quaternion()
        const s = new THREE.Vector3()
        local.decompose(p, q, s)
        const e = new THREE.Euler().setFromQuaternion(q, 'YXZ')
        const node = next.nodes.find((item) => item.id === id)
        if (!node) continue
        // 有关键帧的位置不换算（换了会把整段动画拽走）：只改连线
        const animated = ['positionX', 'positionY', 'positionZ', 'rotationX', 'rotationY', 'rotationZ', 'scale'].some((key) => isAnimated(node.params?.[key]))
        if (animated) continue
        const values: Record<string, number> = {
          positionX: p.x,
          positionY: p.y,
          positionZ: p.z,
          rotationX: e.x / DEG,
          rotationY: e.y / DEG,
          rotationZ: e.z / DEG
        }
        const pose = editPoseOf(desc, id, looseCurves)
        const uniform = Math.max(1e-6, pose?.scale ?? 1)
        if (node.type === 'model' || node.type === 'empty' || node.type === 'character') {
          values.scaleX = (s.x / uniform) * 100
          values.scaleY = (s.y / uniform) * 100
          values.scaleZ = (s.z / uniform) * 100
        } else if (node.type !== 'light') {
          values.scale = ((s.x + s.y + s.z) / 3) * 100
        }
        next = writeMany(next, id, values, at, auto)
      }
      return next
    })
    useEditor
      .getState()
      .setStatus(moved.length ? `${label}：${moved.length} 个物体（位置保持不变）` : clear ? '选中的物体没有父级' : '没挂上（父级不能挂到自己的子物体下面）')
  }

  // ── 按键（鼠标在视口里时） ──
  const insertKeys = (): void => {
    const nodeId = editTargetOf(graph, useScene3d.getState().active)
    const node = graph.nodes.find((item) => item.id === nodeId)
    if (!node) return
    const values: Record<string, number> = {}
    const at = useScene3d.getState().frame
    if (node.id === cameraNodeId && desc) {
      const cam = desc.camera
      if (cam.mode === 'orbit' && cam.target) {
        ;[values.targetX, values.targetY, values.targetZ] = cam.target
        values.orbitRadius = numAt(node, 'orbitRadius', at, defaultCameraDistance(size.width, cam.focalMm))
        values.azimuth = numAt(node, 'azimuth', at, 0)
        values.elevation = numAt(node, 'elevation', at, 0)
      } else {
        ;[values.positionX, values.positionY, values.positionZ] = cam.position
        if (cam.target) [values.targetX, values.targetY, values.targetZ] = cam.target
        else if (cam.rotation) [values.rotationX, values.rotationY, values.rotationZ] = cam.rotation
      }
    } else {
      const object = editPoseOf(desc, node.id, looseCurves)
      if (!object) {
        useEditor.getState().setStatus('按 I 记关键帧：先选中一张平面、一个变换3D / 复制器 / 曲线实例、一条曲线，或者摄像机')
        return
      }
      ;[values.positionX, values.positionY, values.positionZ] = object.position
        ;[values.rotationX, values.rotationY, values.rotationZ] = object.rotation
      values.scale = object.scale * 100
    }
    editGraph(timelineId, '记关键帧', (g) => writeMany(g, node.id, values, at, true))
  }

  /** Ctrl+Alt+小键盘 0：场景摄像机挪到当前视角（焦距不变；环绕模式换算成目标点 + 半径 + 两个角） */
  const alignCamera = (): void => {
    const scene = sceneRef.current
    if (!scene || !cameraNodeId) {
      useEditor.getState().setStatus('节点图里没有接到渲染3D 上的摄像机')
      return
    }
    const pose = scene.viewPose()
    const mode = desc?.camera.mode ?? 'free'
    const values: Record<string, number> = {}
    if (mode === 'orbit') {
      const t = pose.target
      const dx = pose.position[0] - t[0]
      const dy = pose.position[1] - t[1]
      const dz = pose.position[2] - t[2]
      const radius = Math.max(1, Math.hypot(dx, dy, dz))
        ;[values.targetX, values.targetY, values.targetZ] = t
      values.orbitRadius = radius
      values.azimuth = Math.atan2(dx, dz) / DEG
      values.elevation = Math.asin(Math.max(-1, Math.min(1, dy / radius))) / DEG
    } else {
      ;[values.positionX, values.positionY, values.positionZ] = pose.position
      if (mode === 'target') [values.targetX, values.targetY, values.targetZ] = pose.target
      else[values.rotationX, values.rotationY, values.rotationZ] = pose.rotation
    }
    const { frame: at, autoKey: auto } = useScene3d.getState()
    editGraph(timelineId, '摄像机对齐当前视角', (g) => writeMany(g, cameraNodeId, values, at, auto))
    scene.setCameraView(true)
    setCameraView(true)
  }

  const deleteSelected = (): void => {
    const ui = useScene3d.getState()
    const ids = ui.selected.filter((id) => !nodeDef(graph.nodes.find((node) => node.id === id)?.type ?? '')?.unique)
    if (!ids.length) return
    editGraph(timelineId, '删除节点', (g) => removeNodes(g, ids))
    ui.select([], null)
  }

  // ── 画遮罩形状（2D 遮罩 / 平面分割）、选主体（自定义抠像）、框平面（平面跟踪）：视口里盖一层正对那张图的 2D 画面
  //    （MaskEditor / FootageEditor），别的工具先收起 ──
  const maskEditId = useScene3d((s) => s.maskEdit)
  const maskEditNode = maskEditId ? graph.nodes.find((node) => node.id === maskEditId) : undefined
  const footageEditing = Boolean(maskEditNode && (maskEditNode.type === 'customMatte' || maskEditNode.type === 'planarTrack'))
  const maskEditing = Boolean(maskEditNode && (maskEditNode.type === 'mask' || maskEditNode.type === 'planeSplit' || footageEditing))
  useEffect(() => {
    if (!maskEditing) return
    if (modalRef.current) finishModal(false)
    if (pinRef.current) finishPin(false)
    if (curveEditRef.current) finishCurveEdit()
    if (pointToolRef.current) setPointTool(null)
    setTrackMenu(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maskEditing, maskEditId])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (typingInField(event)) return
    const scene = sceneRef.current
    if (!scene) return
    // 画遮罩形状时按键归它（它自己没处理的 ← → 空格这些照常交给 3D 页）
    if (maskEditing) return
    if (trackMenu && event.key === 'Escape') {
      setTrackMenu(null)
      event.preventDefault()
      return
    }
    // 加点进行中：Esc 取消；← → 换帧照常交给 3D 页；别的快捷键（G / R / S、删除…）先不响应
    if (pointToolRef.current) {
      if (event.key === 'Escape') {
        cancelPointTool()
        event.preventDefault()
        event.stopPropagation()
      }
      return
    }
    // 钉到画面上：回车完成、Esc 放弃；← → 换帧照常（换一帧再钉几个，远近也解得出来）
    if (pinRef.current) {
      if (event.key === 'Escape' || event.key === 'Enter') {
        finishPin(event.key === 'Enter')
        event.preventDefault()
        event.stopPropagation()
      }
      return
    }
    // 编辑曲线的点：Tab / Esc 退出，Delete 删选中的点；← → 换帧照常；别的快捷键先不响应
    const edit = curveEditRef.current
    if (edit) {
      if (event.key === 'Escape' || event.key === 'Tab') finishCurveEdit()
      else if ((event.key === 'Delete' || event.key === 'Backspace') && edit.active !== null) removeCurvePoint(edit.active)
      else return
      event.preventDefault()
      event.stopPropagation()
      return
    }
    const key = event.key.toLowerCase()
    if (modalRef.current) {
      if (event.key === 'Escape') finishModal(false)
      else if (event.key === 'Enter') finishModal(true)
      else if (key === 'x' || key === 'y' || key === 'z') {
        const m = modalRef.current
        const next = { ...m, axis: m.axis === key ? null : (key as Axis) }
        setModal(next)
        applyModal(next)
      } else return
      event.preventDefault()
      event.stopPropagation()
      return
    }
    const plain = !event.ctrlKey && !event.altKey && !event.metaKey
    const digit = viewDigit(event.code)
    if (digit === '0' && event.ctrlKey && event.altKey) alignCamera()
    else if (digit === '0' && plain) {
      const next = !scene.cameraView
      scene.setCameraView(next)
      setCameraView(scene.cameraView)
    } else if (digit === '1') {
      scene.setView(event.ctrlKey ? 'back' : 'front')
      setCameraView(false)
    } else if (digit === '3') {
      scene.setView(event.ctrlKey ? 'left' : 'right')
      setCameraView(false)
    } else if (digit === '7') {
      scene.setView(event.ctrlKey ? 'bottom' : 'top')
      setCameraView(false)
    } else if (digit === '5' && plain) {
      scene.toggleOrtho()
      setOrtho(scene.orthographic)
      setCameraView(false)
    } else if (event.code === 'NumpadDecimal' || (event.key === '.' && plain)) {
      scene.frameNodes(new Set(useScene3d.getState().selected))
      setCameraView(false)
    } else if (event.key === 'Home') {
      scene.frameNodes(null)
      setCameraView(false)
    } else if (plain && !event.shiftKey && (key === 'g' || key === 'r' || key === 's')) {
      startModal(key === 'g' ? 'grab' : key === 'r' ? 'rotate' : 'scale')
    } else if (event.ctrlKey && !event.altKey && !event.shiftKey && key === 'p') reparent(false)
    else if (event.altKey && !event.ctrlKey && !event.shiftKey && key === 'p') reparent(true)
    else if (plain && !event.shiftKey && key === 'p') startPin(editTargetOf(graph, useScene3d.getState().active))
    else if (plain && !event.shiftKey && event.key === 'Tab') startCurveEdit(editTargetOf(graph, useScene3d.getState().active))
    else if (plain && !event.shiftKey && key === 'i') insertKeys()
    else if (plain && (event.key === 'Delete' || (key === 'x' && !event.shiftKey))) deleteSelected()
    else if (event.shiftKey && key === 'a' && !event.ctrlKey) {
      const rect = hostRef.current?.getBoundingClientRect()
      ctx.openAddMenu?.({ clientX: (rect?.left ?? 0) + mouseRef.current.x, clientY: (rect?.top ?? 0) + mouseRef.current.y, from: 'viewport' })
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  // ── 从素材库拖进来（素材 / 动效 / 贴纸 / 文字）：在落点放一张平面，接在合并3D 的输入 1 ──
  const onDragOver = (event: DragEvent<HTMLDivElement>): void => {
    if (!isScene3dDrag(event.dataTransfer)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }
  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    const scene = sceneRef.current
    if (!scene || !isScene3dDrag(event.dataTransfer)) return
    event.preventDefault()
    // 从资源管理器拖进来的模型文件：导入（整体缩放到画面里、中心放在原点）
    if (dropModelFiles(timelineId, event.dataTransfer)) return
    const position = scene.dropPoint(event.clientX, event.clientY)
    const result = dropIntoScene3d(timelineId, event.dataTransfer, { kind: 'plane', position })
    if (result && !result.ok) useEditor.getState().setStatus(result.message)
  }

  const setView = (name: ViewName): void => {
    sceneRef.current?.setView(name)
    setCameraView(false)
  }
  // 点哪个小球就从那一头看过来（和 Blender 一样：−Y = 前视图、+Z = 顶视图、+X = 右视图）
  const AXIS_VIEW: Record<string, ViewName> = { 'x1': 'right', 'x-1': 'left', 'y1': 'back', 'y-1': 'front', 'z1': 'top', 'z-1': 'bottom' }
  const axisItems = useMemo(
    () => ([1, -1] as const).flatMap((sign) => (['x', 'y', 'z'] as const).map((axis) => ({ axis, sign }))),
    []
  )

  const modalText = modal
    ? (() => {
      const lock = modal.axis ? ` · 只沿 ${modal.axis.toUpperCase()} 轴` : ' · 按 X / Y / Z 锁轴'
      return `${OP_LABEL[modal.op]}${modal.label}${modal.op === 'scale' ? '' : lock} · 左键 / 回车确定，右键 / Esc 取消`
    })()
    : ''
  const pointToolText = pointTool
    ? pointTool.needs === 1
      ? '加一个点：在画面上点一下要加点的地方（这段镜头摄像机没挪地方，点一下就够）· 右键 / Esc 取消'
      : !pointTool.first
        ? '加一个点：在画面上点要加点的地方（墙角、斑点这种好认的）· 右键 / Esc 取消'
        : frame === pointTool.first.frame
          ? `加一个点：第 ${pointTool.first.frame} 帧点好了。换一帧（← / → 或拖时间条，摄像机挪开一段的），在同一个东西上再点一下 · 右键 / Esc 取消`
          : `加一个点：在第 ${pointTool.first.frame} 帧点过的那个东西上再点一下（它应该在橙色虚线上）· 右键 / Esc 取消`
    : ''
  const pinText = pin
    ? (() => {
      const frames = new Set(pin.pins.map((item) => item.frame)).size
      const state = pin.pins.length
        ? `已钉 ${pin.pins.length} 个（${frames} 帧）· 解：${PIN_MODE_LABEL[pin.mode]} · 误差 ${pin.rms.toFixed(1)} 像素`
        : '还没钉'
      return `钉到画面上「${pin.label}」：把角拖到画面上对应的地方（换一帧再钉几个，远近也解得出来）· 滚轮推远拉近 · 右键角去掉这一帧的钉 · 回车完成，Esc 放弃 · ${state}`
    })()
    : ''
  const curveText = curveEdit
    ? `编辑「${curveEdit.label}」的点（${curvePoints?.length ?? 0} 个）：拖点挪位置 · Shift+拖沿着面的法线挪 · 点线上加点 · Ctrl+点在末尾加点 · 右键 / Delete 删点 · Tab / Esc 退出`
    : ''
  const userPointCount = trackData ? trackData.points.length / 3 - (trackData.userFrom ?? trackData.points.length / 3) : 0
  const menuOnUserPoint = Boolean(trackMenu && trackMenu.index !== null && trackData && isUserTrackPoint(trackData, trackMenu.index))

  return (
    <section className="s3d-panel s3d-viewport">
      <header className="s3d-panel-head">
        <span className="s3d-panel-title">3D 视口</span>
        <span className="s3d-head-spacer" />
        <div className="s3d-seg" title="操纵器（也可以按 G / R / S）">
          {(['translate', 'rotate', 'scale'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={gizmoMode === mode ? 'on' : ''}
              onClick={() => useScene3d.getState().setPrefs({ gizmoMode: mode })}
            >
              {GIZMO_LABEL[mode]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`s3d-head-btn${ortho ? ' on' : ''}`}
          title="透视 / 正交（小键盘 5）"
          onClick={() => {
            sceneRef.current?.toggleOrtho()
            setOrtho(Boolean(sceneRef.current?.orthographic))
            setCameraView(false)
          }}
        >
          {ortho ? '正交' : '透视'}
        </button>
        <button
          type="button"
          className={`s3d-head-btn${cameraView ? ' on' : ''}`}
          title="从摄像机看（小键盘 0）"
          onClick={() => {
            const scene = sceneRef.current
            if (!scene) return
            scene.setCameraView(!scene.cameraView)
            setCameraView(scene.cameraView)
          }}
        >
          摄像机视角
        </button>
        <button
          type="button"
          className={`s3d-head-btn${grid ? ' on' : ''}`}
          title="地面网格"
          onClick={() => {
            sceneRef.current?.setGridVisible(!grid)
            setGrid(!grid)
          }}
        >
          网格
        </button>
        <button type="button" className={`s3d-head-btn s3d-output-toggle${outputVisible ? ' on' : ''}`} onClick={onToggleOutput}>
          <i className="s3d-output-icon" />
          输出画面
        </button>
      </header>
      <div
        ref={hostRef}
        className={`s3d-viewport-host${pointTool ? ' s3d-point-tool' : ''}${pin ? ' s3d-pin-tool' : ''}${curveEdit ? ' s3d-curve-tool' : ''}${maskEditing ? ' s3d-mask-tool' : ''}`}
        data-track-points={trackData && showPoints ? trackData.points.length / 3 : undefined}
        data-user-points={trackData ? userPointCount : undefined}
        data-point-tool={pointTool ? (pointTool.first ? 'second' : 'first') : undefined}
        data-pin={pin ? `${pin.pins.length}|${pin.mode}|${pin.rms.toFixed(2)}` : undefined}
        data-plates={plateCount || undefined}
        data-planes={scenePlanes.length || undefined}
        data-bent={bentCount || undefined}
        data-wrapped={wrappedCount || undefined}
        data-curves={curveCount || undefined}
        data-curve-edit={curveEdit ? `${curveEdit.nodeId}|${curvePoints?.length ?? 0}|${curveEdit.active ?? ''}` : undefined}
        tabIndex={-1}
        onPointerEnter={(event) => focusArea(event.currentTarget)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onContextMenu={onContextMenu}
        onKeyDown={onKeyDown}
        onDragOver={onDragOver}
        onDrop={onDrop}
      >
        {/* 画布由上面建场景的 effect 自己建、自己插在最前面（见那里的说明） */}
        <svg className="s3d-matte" width="100%" height="100%">
          <path ref={matteRef} fillRule="evenodd" style={{ display: 'none' }} />
          <rect ref={matteFrameRef} className="s3d-matte-frame" style={{ display: 'none' }} />
        </svg>
        <svg ref={triLayerRef} className="s3d-tri-layer" width="100%" height="100%" style={{ display: 'none' }}>
          <defs>
            <clipPath id={triClipId}>
              <rect ref={triClipRef} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${triClipId})`}>
            <polyline ref={triLineRef} className="s3d-tri-line" style={{ display: 'none' }} />
            <g ref={triMarkRef} className="s3d-tri-mark" style={{ display: 'none' }}>
              <circle r="7" />
              <line x1="-12" y1="0" x2="-4" y2="0" />
              <line x1="4" y1="0" x2="12" y2="0" />
              <line x1="0" y1="-12" x2="0" y2="-4" />
              <line x1="0" y1="4" x2="0" y2="12" />
            </g>
          </g>
        </svg>
        <svg ref={pinLayerRef} className="s3d-pin-layer" width="100%" height="100%" style={{ display: 'none' }}>
          <polygon ref={pinOutlineRef} className="s3d-pin-outline" />
          {[0, 1, 2, 3].map((i) => (
            <line
              key={`l${i}`}
              ref={(el) => {
                pinLinkRefs.current[i] = el
              }}
              className="s3d-pin-link"
              style={{ display: 'none' }}
            />
          ))}
          {[0, 1, 2, 3].map((i) => (
            <g
              key={`t${i}`}
              ref={(el) => {
                pinTargetRefs.current[i] = el
              }}
              className="s3d-pin-target"
              style={{ display: 'none' }}
            >
              <line x1="-8" y1="0" x2="8" y2="0" />
              <line x1="0" y1="-8" x2="0" y2="8" />
            </g>
          ))}
          {[0, 1, 2, 3].map((i) => (
            <circle
              key={`h${i}`}
              ref={(el) => {
                pinHandleRefs.current[i] = el
              }}
              className="s3d-pin-handle"
              r="7"
            />
          ))}
        </svg>
        <svg ref={curveLayerRef} className="s3d-curve-layer" width="100%" height="100%" style={{ display: 'none' }}>
          {(curvePoints ?? []).map((_, i) => (
            <circle
              key={i}
              ref={(el) => {
                curveHandleRefs.current[i] = el
              }}
              className="s3d-curve-handle"
              r="6"
            />
          ))}
        </svg>
        <svg className="s3d-axis" width="64" height="64" viewBox="0 0 64 64">
          <circle cx="32" cy="32" r="30" className="s3d-axis-bg" />
          {(['x', 'y', 'z'] as const).map((axis, index) => (
            <line
              key={axis}
              ref={(el) => {
                axisLineRefs.current[index] = el
              }}
              x1="32"
              y1="32"
              x2="32"
              y2="32"
              stroke={AXIS_COLOR[axis]}
              strokeWidth="2"
            />
          ))}
          {axisItems.map((item, index) => (
            <g
              key={`${item.axis}${item.sign}`}
              ref={(el) => {
                axisRefs.current[index] = el
              }}
              className="s3d-axis-dot"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => setView(AXIS_VIEW[`${item.axis}${item.sign}`] as ViewName)}
            >
              <title>{`从 ${item.sign > 0 ? '+' : '-'}${item.axis.toUpperCase()} 方向看`}</title>
              {item.sign > 0 ? (
                <>
                  <circle r="7" fill={AXIS_COLOR[item.axis]} />
                  <text textAnchor="middle" dy="3.2">
                    {item.axis.toUpperCase()}
                  </text>
                </>
              ) : (
                <circle r="5" fill="#232428" stroke={AXIS_COLOR[item.axis]} strokeWidth="1.5" />
              )}
            </g>
          ))}
        </svg>
        {maskEditing && maskEditId ? (
          footageEditing ? <FootageEditor key={maskEditId} nodeId={maskEditId} /> : <MaskEditor key={maskEditId} nodeId={maskEditId} />
        ) : null}
        {maskEditing ? null : modal ? (
          <div className="s3d-modal-hud">{modalText}</div>
        ) : pointTool ? (
          <div className="s3d-modal-hud">{pointToolText}</div>
        ) : pin ? (
          <div className="s3d-modal-hud">{pinText}</div>
        ) : curveEdit ? (
          <div className="s3d-modal-hud">{curveText}</div>
        ) : null}
        {failed ? <div className="s3d-viewport-fail">{failed}</div> : null}
        {trackMenu ? (
          <div
            ref={trackMenuPos.ref}
            className="tl-menu s3d-track-menu"
            style={trackMenuPos.style}
            onPointerDown={(event) => event.stopPropagation()}
            onContextMenu={(event) => {
              event.preventDefault()
              event.stopPropagation()
            }}
          >
            {trackMenu.index === null ? (
              <button
                type="button"
                className="tl-menu-item"
                title={
                  trackData && trackClicksNeeded(trackData) === 1
                    ? '在点中的地方加一个三维点（橙色）：这段镜头摄像机没挪地方，点一下就够。之后可以在它上面右键放平面 / 对焦。一步撤销'
                    : '在点中的地方加一个三维点（橙色）：再换一帧（摄像机挪开一段的）在同一个东西上点一下，两条视线交出远近。一步撤销'
                }
                onClick={startPointFromMenu}
              >
                从这里加一个点
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="tl-menu-item"
                  title="一张卡片贴到点中的那片表面上（路面、墙面）；周围不成面就正对摄像机。一步撤销"
                  onClick={() => runTrackAction('plane')}
                >
                  在这里放平面
                </button>
                <button
                  type="button"
                  className="tl-menu-item"
                  title="点中的那片面当地面：整个跟踪转到这片面是 z=0、法线朝上，点中的点在原点。一步撤销"
                  onClick={() => runTrackAction('ground')}
                >
                  设为地面
                </button>
                <button type="button" className="tl-menu-item" title="打开跟踪摄像机的景深，对焦到这一点（这一帧沿视线的距离）" onClick={() => runTrackAction('focus')}>
                  对焦到这里（景深）
                </button>
                {menuOnUserPoint ? (
                  <>
                    <span className="tl-menu-sep" />
                    <button type="button" className="tl-menu-item" title="删掉这个手动加的点（橙色）。一步撤销" onClick={removeUserPoint}>
                      删掉这个点
                    </button>
                  </>
                ) : null}
              </>
            )}
            {trackAlign ? (
              <>
                <span className="tl-menu-sep" />
                <button
                  type="button"
                  className="tl-menu-item"
                  onClick={() => {
                    setTrackMenu(null)
                    if (trackNodeId) clearTrackGround(timelineId, trackNodeId)
                  }}
                >
                  取消地面对齐
                </button>
              </>
            ) : null}
          </div>
        ) : null}
        <div className="s3d-viewport-hint">
          中键旋转 · Shift+中键平移 · 滚轮缩放 · 小键盘 0 摄像机视角 · 1 / 3 / 7 前右顶视图 · G / R / S 移动旋转缩放 · P 把平面钉到画面上 · Tab 编辑自由曲线的点 · I 记关键帧 · 选中和节点区联动
        </div>
      </div>
    </section>
  )
}
