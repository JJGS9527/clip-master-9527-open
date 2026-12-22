/**
 * 3D 视口的 three.js 部分：自由视角（透视 / 正交）、摄像机视角、网格地面、平面、摄像机画框、操纵器。
 *
 * 和输出画面的关系：平面怎么摆、摄像机在哪都来自同一份场景描述（evaluateScene3d 的主场景），
 * 卡片的材质、尺寸、圆角、投影面片用的是引擎导出的同一套函数（placeCard / placeShadow），
 * 贴图是输出引擎这一帧画好的那些画布，所以视口里看到的和成片是同一套东西；
 * 只是视口不算景深、多了辅助线。平面和成片一样按「画家算法」排先后（远的先画），再加深度遮挡（makeCardMesh 的两遍）：
 * 穿插的平面也挡得对。平面的描边平时也按深度被挡住，选中 / 高亮时画在最上面；
 * 别的辅助线（网格、曲线、摄像机画框）不测深度，永远画在上面。
 * 跟随摄像机的平面（摄像机跟踪的素材背景）挂在摄像机画框上、永远最先画：自由视角里它就是画框里那张图，摄像机视角里铺满画面。
 *
 * 场景按树建：变换3D、复制器是 THREE.Group，平面挂在下面 —— 操纵器拖一个组，组里的东西跟着动；
 * 参数存的是相对父级的值，所以 G / R / S 要用 frameOf 拿到父级的世界矩阵换算。
 * 曲线实例用的曲线画成一条粉色的线，挂在曲线实例那一层组下面、套着曲线节点自己的变换（一个 rig 组）：
 * 选中曲线节点时操纵器拖的就是这个 rig（改的是曲线节点的位置 / 旋转 / 缩放）；没接到任何地方的曲线选中时画在最外层。
 *
 * 只在 3D 页开着时存在（自己占一个 WebGL 上下文），关页就 dispose。
 */
import {
  LitRig,
  SENSOR_WIDTH_MM,
  cardOutline,
  disposeCardMesh,
  disposeLightView,
  disposeModelView,
  followRank,
  imageOwnerOf,
  makeCardLineMaterial,
  makeCardMaterial,
  makeCardMesh,
  makeLayerTexture,
  makeLightView,
  makeModelView,
  makeShadowMaterial,
  placeCard,
  placeShadow,
  setCardFog,
  setActiveToon,
  setModelTransform,
  setObjectTransform,
  setToonFrame,
  setTextureImage,
  shadowKeyOf,
  sortBentCard,
  syncLightView,
  syncModelView,
  trackedPath,
  type CameraDesc,
  type CameraTrackSolve,
  type CurveOverlay,
  type EmptyHelper,
  type LightDesc,
  type LightView,
  type ModelDesc,
  type ModelView,
  type TrackAlign,
  type GroupDesc,
  type PlaneDesc,
  type SceneDesc,
  type SceneObject
} from '@kb/preview-engine'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'

const DEG = Math.PI / 180
const COLOR_SELECTED = 0xff9d2e
const COLOR_HIGHLIGHT = 0xd9b26a
const COLOR_IDLE = 0x8b9098
/** 曲线的线（和节点区里曲线插口一个颜色） */
const COLOR_CURVE = 0xe0607e
const BACKGROUND = 0x1c1d20
/** 平面描边的四个角（单位正方形，网格按图的像素缩放） */
const UNIT_CORNERS = [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]

export type ViewName = 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom'
/** object = 模型、空物体、灯光 */
export type PickHit = { kind: 'plane' | 'camera' | 'object'; nodeId: string }

/**
 * 界面上的轴名按 Blender（X 往右、Y 往画面里、Z 朝上）；场景里是 three.js 的轴（Y 朝上、Z 朝着看的人）。
 * 这里是 Blender 的 +X / +Y / +Z 在场景里的方向（和属性面板的 SHOWN_AXES 一个换法）
 */
export const BLENDER_AXIS_DIR: Record<'x' | 'y' | 'z', [number, number, number]> = { x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0] }

const VIEW_DIRS: Record<ViewName, [number, number, number]> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  right: [1, 0, 0],
  left: [-1, 0, 0],
  // 正上 / 正下看时 OrbitControls 的「上」方向会退化，偏一点点
  top: [0, 1, 1e-4],
  bottom: [0, -1, 1e-4]
}

type ShadowView = { mesh: THREE.Mesh; material: THREE.ShaderMaterial; texture: THREE.Texture }

type PlaneView = {
  kind: 'plane'
  group: THREE.Group
  mesh: THREE.Mesh
  border: THREE.LineLoop
  /** 描边：平时被前面的卡片挡住（和卡片一样测深度），选中 / 高亮时画在最上面 */
  borderMaterial: THREE.ShaderMaterial
  material: THREE.ShaderMaterial
  texture: THREE.Texture
  shadow: ShadowView | null
  nodeId: string
  /** 平面上那张图是哪个节点出的（选中素材输入 / 文字时，用到它的平面描边高亮） */
  imageId: string
  /** 往上的变换3D / 复制器（选中组时，组里的平面描边高亮） */
  ancestors: string[]
  seq: number
  /** 跟随摄像机：挂在 plateAnchor 下；当背景的永远最先画、当前景的永远最后画 */
  follow: PlaneDesc['followCamera']
  /** 描边换成了弯卡片的轮廓（不弯了要换回四个角） */
  bentBorder: boolean
}

/** 组（变换3D / 复制器 / 空物体…）；空物体多一个辅助图形（坐标轴、方块…）和点选用的看不见的球 */
type GroupView = {
  kind: 'group'
  group: THREE.Group
  nodeId: string
  helper: THREE.Group | null
  helperSig: string
  pick: THREE.Mesh | null
}

/** 模型：网格 + 选中时的包围盒 */
type ModelVView = ModelView & { ancestors: string[]; box: THREE.Box3Helper | null; instance: boolean }

/** 灯：灯本身 + 视口里的图标（点光一个小球、聚光一个锥、太阳一根箭头、面光一个框） */
type LightVView = LightView & { helper: THREE.Group; helperSig: string; pick: THREE.Mesh; ancestors: string[]; instance: boolean }

type View = PlaneView | GroupView | ModelVView | LightVView

/** 一条曲线：rig 套着曲线节点的变换，线和控制点画在曲线局部坐标里 */
type CurveView = {
  rig: THREE.Group
  line: THREE.Line
  lineMaterial: THREE.LineBasicMaterial
  dots: THREE.Points
  dotsMaterial: THREE.PointsMaterial
  nodeId: string
  /** 用这条曲线的曲线实例（选中它时线浅色高亮）；没接的 = null */
  ownerId: string | null
  /** 线是按哪一版形状建的（一样就不重建） */
  sig: string
  overlay: CurveOverlay | null
}

function makeCurveView(): CurveView {
  const lineMaterial = new THREE.LineBasicMaterial({ color: COLOR_CURVE, transparent: true, opacity: 0.75, depthTest: false })
  const line = new THREE.Line(new THREE.BufferGeometry(), lineMaterial)
  line.renderOrder = 995
  line.frustumCulled = false
  const dotsMaterial = new THREE.PointsMaterial({ color: COLOR_SELECTED, size: 7, sizeAttenuation: false, depthTest: false, transparent: true })
  const dots = new THREE.Points(new THREE.BufferGeometry(), dotsMaterial)
  dots.renderOrder = 996
  dots.frustumCulled = false
  const rig = new THREE.Group()
  rig.rotation.order = 'YXZ'
  rig.add(line, dots)
  return { rig, line, lineMaterial, dots, dotsMaterial, nodeId: '', ownerId: null, sig: '', overlay: null }
}

function disposeCurveView(view: CurveView): void {
  view.rig.removeFromParent()
  view.line.geometry.dispose()
  view.lineMaterial.dispose()
  view.dots.geometry.dispose()
  view.dotsMaterial.dispose()
}

function makePlaneView(): PlaneView {
  const texture = makeLayerTexture()
  const material = makeCardMaterial(texture)
  material.uniforms.hasMap.value = 0
  const mesh = makeCardMesh(material)
  const corners = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.5, -0.5, 0),
    new THREE.Vector3(0.5, -0.5, 0),
    new THREE.Vector3(0.5, 0.5, 0),
    new THREE.Vector3(-0.5, 0.5, 0)
  ])
  const borderMaterial = makeCardLineMaterial(COLOR_IDLE, 0.8)
  const border = new THREE.LineLoop(corners, borderMaterial)
  border.renderOrder = 1000
  border.frustumCulled = false
  mesh.add(border)
  const group = new THREE.Group()
  group.rotation.order = 'YXZ'
  group.add(mesh)
  return {
    kind: 'plane',
    group,
    mesh,
    border,
    borderMaterial,
    material,
    texture,
    shadow: null,
    nodeId: '',
    imageId: '',
    ancestors: [],
    seq: 0,
    follow: false,
    bentBorder: false
  }
}

/** 描边换成弯卡片的轮廓（outline = null：换回单位正方形的四个角）；点数一样就原地改，不重建 */
function setBorder(view: PlaneView, outline: Float32Array | null): void {
  const data = outline ?? UNIT_CORNERS
  const attr = view.border.geometry.getAttribute('position') as THREE.BufferAttribute | undefined
  if (attr && attr.array.length === data.length) {
    ; (attr.array as Float32Array).set(data)
    attr.needsUpdate = true
  } else {
    view.border.geometry.dispose()
    view.border.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(Float32Array.from(data), 3))
  }
  view.border.geometry.boundingSphere = null
  view.bentBorder = Boolean(outline)
}

function makeGroupView(): GroupView {
  const group = new THREE.Group()
  group.rotation.order = 'YXZ'
  return { kind: 'group', group, nodeId: '', helper: null, helperSig: '', pick: null }
}

function disposeObject(object: THREE.Object3D): void {
  object.removeFromParent()
  object.traverse((item) => {
    const mesh = item as THREE.Mesh
    mesh.geometry?.dispose?.()
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (Array.isArray(material)) material.forEach((entry) => entry.dispose())
    else material?.dispose?.()
  })
}

function helperLine(points: THREE.Vector3[], color: number): THREE.LineSegments {
  const line = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false })
  )
  line.renderOrder = 997
  line.frustumCulled = false
  return line
}

function circlePoints(r: number, axis: 'x' | 'y' | 'z', segments = 32): THREE.Vector3[] {
  const out: THREE.Vector3[] = []
  for (let i = 0; i < segments; i += 1) {
    for (const k of [i, i + 1]) {
      const a = (k / segments) * Math.PI * 2
      const c = Math.cos(a) * r
      const s = Math.sin(a) * r
      out.push(axis === 'x' ? new THREE.Vector3(0, c, s) : axis === 'y' ? new THREE.Vector3(c, 0, s) : new THREE.Vector3(c, s, 0))
    }
  }
  return out
}

/** 空物体在视口里的样子（按 Blender 的轴上色：X 红、Blender 的 Y（场景的 -Z）绿、Blender 的 Z（场景的 Y）蓝） */
function makeEmptyHelper(helper: EmptyHelper, color: number | null): THREE.Group {
  const group = new THREE.Group()
  const s = helper.size
  const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z)
  if (helper.display === 'axes' || helper.display === 'arrows') {
    const tip = helper.display === 'arrows' ? s * 0.12 : 0
    const axes: Array<[THREE.Vector3, number]> = [
      [v(1, 0, 0), 0xe5534b],
      [v(0, 0, -1), 0x57ab5a],
      [v(0, 1, 0), 0x539bf5]
    ]
    for (const [dir, hue] of axes) {
      const end = dir.clone().multiplyScalar(s)
      const points = [helper.display === 'axes' ? dir.clone().multiplyScalar(-s) : v(0, 0, 0), end]
      if (tip) {
        const side = Math.abs(dir.y) > 0.5 ? v(1, 0, 0) : v(0, 1, 0)
        const back = end.clone().addScaledVector(dir, -tip * 2)
        points.push(end, back.clone().addScaledVector(side, tip), end, back.clone().addScaledVector(side, -tip))
      }
      group.add(helperLine(points, color ?? hue))
    }
  } else if (helper.display === 'cube') {
    const h = s
    const c = [v(-h, -h, -h), v(h, -h, -h), v(h, h, -h), v(-h, h, -h), v(-h, -h, h), v(h, -h, h), v(h, h, h), v(-h, h, h)]
    const edges = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7]
    group.add(helperLine(edges.map((i) => c[i] as THREE.Vector3), color ?? 0xb0b4ba))
  } else if (helper.display === 'sphere') {
    group.add(helperLine([...circlePoints(s, 'x'), ...circlePoints(s, 'y'), ...circlePoints(s, 'z')], color ?? 0xb0b4ba))
  }
  return group
}

/** 灯在视口里的图标：朝 -Z 照（聚光的锥、太阳的箭头、面光的框和法线） */
function makeLightHelper(desc: LightDesc, color: number): THREE.Group {
  const group = new THREE.Group()
  const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z)
  const points: THREE.Vector3[] = []
  if (desc.light === 'point' || desc.light === 'ambient' || desc.light === 'hemisphere') {
    points.push(...circlePoints(60, 'x', 16), ...circlePoints(60, 'y', 16), ...circlePoints(60, 'z', 16))
    if (desc.light === 'point') {
      for (const d of [v(1, 0, 0), v(-1, 0, 0), v(0, 1, 0), v(0, -1, 0), v(0, 0, 1), v(0, 0, -1)]) points.push(d.clone().multiplyScalar(90), d.clone().multiplyScalar(150))
    }
  } else if (desc.light === 'spot') {
    const len = 500
    const r = Math.tan(((desc.angle / 2) * Math.PI) / 180) * len
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2
      points.push(v(0, 0, 0), v(Math.cos(a) * r, Math.sin(a) * r, -len))
    }
    const ring = circlePoints(r, 'z', 32).map((p) => p.setZ(-len))
    points.push(...ring)
  } else if (desc.light === 'sun') {
    points.push(...circlePoints(70, 'z', 16), v(0, 0, 0), v(0, 0, -700), v(0, 0, -700), v(40, 0, -600), v(0, 0, -700), v(-40, 0, -600))
  } else if (desc.light === 'area') {
    const w = desc.width / 2
    const h = desc.height / 2
    points.push(v(-w, -h, 0), v(w, -h, 0), v(w, -h, 0), v(w, h, 0), v(w, h, 0), v(-w, h, 0), v(-w, h, 0), v(-w, -h, 0), v(0, 0, 0), v(0, 0, -400))
  }
  group.add(helperLine(points, color))
  return group
}

function makePickBall(radius: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), new THREE.MeshBasicMaterial())
  mesh.visible = false
  return mesh
}

function disposeView(view: View): void {
  if (view.kind === 'model') {
    view.box?.dispose()
    view.box?.removeFromParent()
    disposeModelView(view)
    return
  }
  if (view.kind === 'light') {
    disposeObject(view.helper)
    disposeObject(view.pick)
    disposeLightView(view)
    return
  }
  view.group.removeFromParent()
  if (view.kind === 'group') {
    if (view.helper) disposeObject(view.helper)
    if (view.pick) disposeObject(view.pick)
    return
  }
  view.texture.dispose()
  disposeCardMesh(view.mesh)
  view.border.geometry.dispose()
  view.borderMaterial.dispose()
  if (view.shadow) {
    view.shadow.texture.dispose()
    view.shadow.material.dispose()
    view.shadow.mesh.geometry.dispose()
  }
}

/**
 * 地面网格：场景的 XZ 平面（Blender 的 XY 地面），小格 100mm、大格 1000mm，
 * X 轴红、Blender 的 Y 轴（场景里的 Z）绿，和 Blender 一样。永远画在最底下，不挡画面
 */
function makeGrid(): THREE.Group {
  const group = new THREE.Group()
  const minor = new THREE.GridHelper(20000, 200, 0x2a2c31, 0x2a2c31)
  const major = new THREE.GridHelper(20000, 20, 0x3a3d44, 0x3a3d44)
  for (const grid of [minor, major]) {
    const material = grid.material as THREE.Material
    material.depthTest = false
    material.transparent = true
    grid.renderOrder = -10
    group.add(grid)
  }
  const axis = (from: THREE.Vector3, to: THREE.Vector3, color: number): THREE.Line => {
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([from, to]),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7, depthTest: false })
    )
    line.renderOrder = -9
    return line
  }
  group.add(axis(new THREE.Vector3(-10000, 0, 0), new THREE.Vector3(10000, 0, 0), 0xe5534b))
  group.add(axis(new THREE.Vector3(0, 0, -10000), new THREE.Vector3(0, 0, 10000), 0x57ab5a))
  return group
}

/**
 * 摄像机画框：机身 + 从镜头到成片画框的四条线 + 画框 + 画框上方表示「上」的小三角。
 * 画框放在 z=0 平面铺满画面的那个距离上（焦距 / 36 × 画面宽），所以它就是「这一刻拍到的范围」。
 */
function rigGeometry(width: number, height: number, distance: number): THREE.BufferGeometry {
  const w = width / 2
  const h = height / 2
  const d = -distance
  const p = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z)
  const corners = [p(-w, -h, d), p(w, -h, d), p(w, h, d), p(-w, h, d)]
  const points: THREE.Vector3[] = []
  for (const corner of corners) points.push(p(0, 0, 0), corner)
  for (let i = 0; i < 4; i += 1) points.push(corners[i] as THREE.Vector3, corners[(i + 1) % 4] as THREE.Vector3)
  const gap = height * 0.03
  const tri = [p(-w * 0.18, h + gap, d), p(w * 0.18, h + gap, d), p(0, h + gap + w * 0.22, d)]
  for (let i = 0; i < 3; i += 1) points.push(tri[i] as THREE.Vector3, tri[(i + 1) % 3] as THREE.Vector3)
  // 机身：镜头后面一个小盒子
  const bw = 80
  const bh = 60
  const bz = 200
  const box = [p(-bw, -bh, 0), p(bw, -bh, 0), p(bw, bh, 0), p(-bw, bh, 0), p(-bw, -bh, bz), p(bw, -bh, bz), p(bw, bh, bz), p(-bw, bh, bz)]
  const edges = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7]
  for (const index of edges) points.push(box[index] as THREE.Vector3)
  return new THREE.BufferGeometry().setFromPoints(points)
}

/** 把一个物体摆成场景描述里的摄像机姿态（对准 / 环绕用 lookAt，和成片渲染同一种算法） */
function poseLike(object: THREE.Object3D, cam: CameraDesc, scratch: THREE.PerspectiveCamera): void {
  object.position.set(cam.position[0], cam.position[1], cam.position[2])
  if (cam.target) {
    scratch.position.copy(object.position)
    scratch.up.set(0, 1, 0)
    scratch.lookAt(cam.target[0], cam.target[1], cam.target[2])
    object.quaternion.copy(scratch.quaternion)
  } else {
    const r = cam.rotation ?? [0, 0, 0]
    object.rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, 'YXZ')
  }
}

export type GizmoMode = 'translate' | 'rotate' | 'scale'

export type ObjectPose = {
  position: [number, number, number]
  /** 度，YXZ 顺序（和引擎一样） */
  rotation: [number, number, number]
  scale: [number, number, number]
}

export class ViewportScene {
  readonly canvas: HTMLCanvasElement
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly persp = new THREE.PerspectiveCamera(35, 1, 5, 5e6)
  readonly ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -5e6, 5e6)
  /** 摄像机视角用的相机：姿态跟场景摄像机，视角放大一点，让成片画框整个落在视口里 */
  readonly shot = new THREE.PerspectiveCamera(35, 1, 1, 5e6)
  readonly controls: OrbitControls
  readonly gizmo: TransformControls
  private readonly gizmoHelper: THREE.Object3D
  orthographic = false
  cameraView = false
  comp = { width: 1080, height: 1920 }
  /** 摄像机视角下成片画框在视口里的位置（CSS 像素），给遮幅用 */
  frame = { x: 0, y: 0, w: 0, h: 0 }
  cameraNodeId: string | null = null
  onRendered: (() => void) | null = null
  private width = 1
  private height = 1
  private orthoHalf = 1000
  /** 场景里的对象：按求值给的 key */
  private readonly views = new Map<string, View>()
  /** 曲线：曲线实例那一层的 key + `~curve`，没接的 `~loose:` + 曲线节点 id */
  private readonly curves = new Map<string, CurveView>()
  /** 节点 → 视口里能拿操纵器拖的那个物体（平面节点的平面、变换3D / 复制器的组；同一个节点出现几次取第一次） */
  private editable = new Map<string, THREE.Object3D>()
  private readonly rig = new THREE.Group()
  /**
   * 跟随摄像机的平面挂在这里：每次画之前摆成摄像机画框（rig）的姿态。不挂在 rig 下面 ——
   * 摄像机视角里 rig 是藏起来的，素材背景却要照样看得到
   */
  private readonly plateAnchor = new THREE.Group()
  private readonly rigLines: THREE.LineSegments
  private readonly rigMaterial: THREE.LineBasicMaterial
  private readonly rigPick: THREE.Mesh
  private rigKey = ''
  private camDesc: CameraDesc | null = null
  private raf = 0
  private disposed = false
  private readonly raycaster = new THREE.Raycaster()
  private readonly scratch = new THREE.PerspectiveCamera()
  private readonly grid: THREE.Group
  /** 摄像机跟踪的点云 / 路线（见 setTrackOverlay） */
  private trackPoints: THREE.Points | null = null
  private trackPath: THREE.Line | null = null
  private trackKey: CameraTrackSolve | null = null
  private trackWidth = 0
  /** 受光的部分（模型的灯光、环境光照、天空、云、雨雪），和成片同一套（lighting.ts / sky.ts） */
  private readonly lit: LitRig
  private lastDesc: SceneDesc | null = null
  /** 灯光节点：操纵器只能挪、转，不能缩放 */
  private lightNodes = new Set<string>()

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.setClearColor(BACKGROUND, 1)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.lit = new LitRig(this.renderer, this.scene)
    this.grid = makeGrid()
    this.scene.add(this.grid)

    this.rigMaterial = new THREE.LineBasicMaterial({ color: COLOR_IDLE, transparent: true, opacity: 0.9, depthTest: false })
    this.rigLines = new THREE.LineSegments(new THREE.BufferGeometry(), this.rigMaterial)
    this.rigLines.renderOrder = 1001
    this.rigLines.frustumCulled = false
    this.rigPick = new THREE.Mesh(new THREE.BoxGeometry(200, 160, 260), new THREE.MeshBasicMaterial())
    this.rigPick.position.set(0, 0, 100)
    this.rigPick.visible = false
    this.rig.rotation.order = 'YXZ'
    this.rig.add(this.rigLines, this.rigPick)
    this.rig.visible = false
    this.scene.add(this.rig)
    this.plateAnchor.visible = false
    this.scene.add(this.plateAnchor)

    this.controls = new OrbitControls(this.persp, canvas)
    // Blender 键位：中键转、Shift+中键平移（OrbitControls 里按住 Shift 的「转」就是平移）、滚轮缩放；左键留给选择和操纵器
    this.controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: null }
    this.controls.zoomToCursor = true
    this.controls.screenSpacePanning = true
    this.controls.addEventListener('change', () => this.requestRender())
    // 摄像机视角里一转视角就退出来（Blender 也是），从摄像机的位置接着转
    this.controls.addEventListener('start', () => this.leaveCameraView())
    canvas.addEventListener('pointerdown', this.onPointerCapture, { capture: true })

    this.gizmo = new TransformControls(this.persp, canvas)
    this.gizmo.setSize(0.85)
    // 操纵器按 Blender 的轴上色：场景的 Y（朝上）是 Blender 的 Z → 蓝，场景的 Z（朝着看的人）是 Blender 的 Y → 绿
    this.gizmo.setColors(0xff0000, 0x0000ff, 0x00ff00, 0xffff00)
    this.gizmoHelper = this.gizmo.getHelper()
    this.scene.add(this.gizmoHelper)
    this.gizmo.addEventListener('dragging-changed', (event) => {
      this.controls.enabled = !event.value
    })
    this.gizmo.addEventListener('change', () => this.requestRender())

    this.persp.position.set(2600, 1500, 4200)
    this.controls.target.set(0, 0, 500)
    this.controls.update()
  }

  /** 没有中键：Alt+左键 也能转视角 */
  private onPointerCapture = (event: PointerEvent): void => {
    this.controls.mouseButtons.LEFT = event.button === 0 && event.altKey ? THREE.MOUSE.ROTATE : null
  }

  freeCamera(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    return this.orthographic ? this.ortho : this.persp
  }

  activeCamera(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    return this.cameraView && this.camDesc ? this.shot : this.freeCamera()
  }

  setSize(width: number, height: number): void {
    this.width = Math.max(1, Math.round(width))
    this.height = Math.max(1, Math.round(height))
    this.renderer.setSize(this.width, this.height, false)
    this.persp.aspect = this.width / this.height
    this.persp.updateProjectionMatrix()
    this.updateOrtho()
    if (this.cameraView) this.poseShot()
    this.requestRender()
  }

  private updateOrtho(): void {
    const aspect = this.width / this.height
    this.ortho.left = -this.orthoHalf * aspect
    this.ortho.right = this.orthoHalf * aspect
    this.ortho.top = this.orthoHalf
    this.ortho.bottom = -this.orthoHalf
    this.ortho.updateProjectionMatrix()
  }

  /**
   * 把这一帧的场景描述同步进来。images = 输出引擎这一帧画好的图（图像节点 id → 画布，投影剪影的键以 `~shadow:` 开头）；
   * selected = 节点区选中的节点（选中的平面描边橙色；选中素材输入 / 文字 / 组时，相关的平面描边浅色高亮）。
   * upload = 图换新了（输出引擎刚画完一帧）：贴图重新上传。只是挪位置时不用传。
   * loose = 没接到场景里的曲线（选中的曲线节点）：画在最外层，也能拿操纵器拖。
   */
  sync(
    desc: SceneDesc | null,
    images: Map<string, HTMLCanvasElement>,
    selected: ReadonlySet<string>,
    upload: boolean,
    loose: readonly CurveOverlay[] = []
  ): void {
    if (this.disposed) return
    // 卡通渲染（三渲二）：视口和成片一样按这个场景的设置画模型
    setActiveToon(desc?.render?.toon)
    const live = new Set<string>()
    const liveCurves = new Set<string>()
    const editable = new Map<string, THREE.Object3D>()
    // 操纵器拖着的那个物体由操纵器摆，别用（慢半拍的）场景描述把它拽回去
    const held = this.gizmo.dragging ? this.gizmo.object : null
    this.lastDesc = desc
    this.lightNodes = new Set()
    const visit = (objects: readonly SceneObject[], parent: THREE.Object3D, ancestors: string[]): void => {
      for (const object of objects) {
        if (live.has(object.key)) continue
        live.add(object.key)
        if (object.kind === 'group') {
          this.syncGroup(object, parent, held, editable, selected, liveCurves, () => visit(object.children, this.groupOf(object.key), [...ancestors, object.nodeId]))
        } else if (object.kind === 'model') this.syncModel(object, parent, held, editable, images, selected, ancestors, upload)
        else if (object.kind === 'light') this.syncLight(object, parent, held, editable, selected, ancestors)
        else this.syncPlane(object, parent, held, editable, images, selected, ancestors, upload)
      }
    }
    visit(desc?.objects ?? [], this.scene, [])
    for (const overlay of loose) {
      // 已经画在某个曲线实例上的不再画一遍
      if (!editable.has(overlay.nodeId)) this.syncCurve(`~loose:${overlay.nodeId}`, overlay, this.scene, null, held, editable, selected, liveCurves)
    }
    for (const [key, view] of [...this.views]) {
      if (live.has(key)) continue
      if (this.gizmo.object === view.group) this.gizmo.detach()
      disposeView(view)
      this.views.delete(key)
    }
    for (const [key, view] of [...this.curves]) {
      if (liveCurves.has(key)) continue
      if (this.gizmo.object === view.rig) this.gizmo.detach()
      disposeCurveView(view)
      this.curves.delete(key)
    }
    this.editable = editable
    this.syncCamera(desc?.camera ?? null, selected, held === this.rig)
    this.requestRender()
  }

  private groupOf(key: string): THREE.Group {
    return (this.views.get(key) as GroupView).group
  }

  private syncGroup(
    object: GroupDesc,
    parent: THREE.Object3D,
    held: THREE.Object3D | null | undefined,
    editable: Map<string, THREE.Object3D>,
    selected: ReadonlySet<string>,
    liveCurves: Set<string>,
    children: () => void
  ): void {
    let view = this.views.get(object.key)
    if (view?.kind !== 'group') {
      if (view) disposeView(view)
      view = makeGroupView()
      this.views.set(object.key, view)
    }
    view.nodeId = object.nodeId
    if (view.group.parent !== parent) parent.add(view.group)
    if (held !== view.group) setModelTransform(view.group, object)
    if (object.role !== 'instance' && !editable.has(object.nodeId)) editable.set(object.nodeId, view.group)
    // 空物体：画成坐标轴 / 方块 / 球（成片里不画），挂一个看不见的球给点选
    const on = selected.has(object.nodeId)
    const sig = object.helper ? `${object.helper.display}|${object.helper.size}|${on ? 1 : 0}` : ''
    if (sig !== view.helperSig) {
      if (view.helper) disposeObject(view.helper)
      if (view.pick) disposeObject(view.pick)
      view.helper = null
      view.pick = null
      if (object.helper && object.helper.display !== 'none') {
        view.helper = makeEmptyHelper(object.helper, on ? COLOR_SELECTED : null)
        view.group.add(view.helper)
      }
      if (object.helper) {
        view.pick = makePickBall(Math.max(40, object.helper.size * 0.35))
        view.pick.userData.nodeId = object.nodeId
        view.group.add(view.pick)
      }
      view.helperSig = sig
    }
    // 曲线实例：它的曲线画在这一层里（曲线节点的变换是相对曲线实例的）
    if (object.curve) this.syncCurve(`${object.key}~curve`, object.curve, view.group, object.nodeId, held, editable, selected, liveCurves)
    children()
  }

  private syncModel(
    object: ModelDesc,
    parent: THREE.Object3D,
    held: THREE.Object3D | null | undefined,
    editable: Map<string, THREE.Object3D>,
    images: Map<string, HTMLCanvasElement>,
    selected: ReadonlySet<string>,
    ancestors: string[],
    upload: boolean
  ): void {
    let view = this.views.get(object.key)
    if (view?.kind !== 'model') {
      if (view) disposeView(view)
      view = { ...makeModelView(this.lit.uniforms), ancestors: [], box: null, instance: false }
      this.views.set(object.key, view)
    }
    view.ancestors = ancestors
    view.instance = object.instance
    if (view.group.parent !== parent) parent.add(view.group)
    const transform = held === view.group ? { position: view.group.position.clone(), quaternion: view.group.quaternion.clone(), scale: view.group.scale.clone() } : null
    syncModelView(view, object, images, upload)
    if (transform) {
      // 操纵器拖着它：位置姿态由操纵器摆
      view.group.position.copy(transform.position)
      view.group.quaternion.copy(transform.quaternion)
      view.group.scale.copy(transform.scale)
    }
    if (!object.instance && !editable.has(object.nodeId)) editable.set(object.nodeId, view.group)
    const on = selected.has(object.nodeId)
    const near = !on && ancestors.some((id) => selected.has(id))
    const geometry = view.mesh.geometry
    // 角色身上的小部件不各画一个框（选中时只框身体）
    if ((on || near) && !object.noBox && geometry.attributes.position) {
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      if (!view.box && geometry.boundingBox) {
        view.box = new THREE.Box3Helper(geometry.boundingBox.clone(), COLOR_SELECTED)
        const material = view.box.material as THREE.LineBasicMaterial
        material.depthTest = false
        material.transparent = true
        view.box.renderOrder = 998
        view.mesh.add(view.box)
      }
      if (view.box && geometry.boundingBox) {
        view.box.box.copy(geometry.boundingBox)
          ; (view.box.material as THREE.LineBasicMaterial).color.setHex(on ? COLOR_SELECTED : COLOR_HIGHLIGHT)
        view.box.visible = true
      }
    } else if (view.box) view.box.visible = false
  }

  private syncLight(
    object: LightDesc,
    parent: THREE.Object3D,
    held: THREE.Object3D | null | undefined,
    editable: Map<string, THREE.Object3D>,
    selected: ReadonlySet<string>,
    ancestors: string[]
  ): void {
    let view = this.views.get(object.key)
    if (view?.kind !== 'light' || view.lightKind !== object.light) {
      if (view) disposeView(view)
      const pick = makePickBall(90)
      view = { ...makeLightView(object.light), helper: new THREE.Group(), helperSig: '', pick, ancestors: [], instance: false }
      view.group.add(pick)
      view.group.add(view.helper)
      this.views.set(object.key, view)
    }
    view.ancestors = ancestors
    view.instance = object.instance
    if (view.group.parent !== parent) parent.add(view.group)
    const transform = held === view.group ? { position: view.group.position.clone(), quaternion: view.group.quaternion.clone() } : null
    syncLightView(view, object)
    if (transform) {
      view.group.position.copy(transform.position)
      view.group.quaternion.copy(transform.quaternion)
    }
    view.pick.userData.nodeId = object.nodeId
    this.lightNodes.add(object.nodeId)
    if (!object.instance && !editable.has(object.nodeId)) editable.set(object.nodeId, view.group)
    const on = selected.has(object.nodeId)
    const near = !on && ancestors.some((id) => selected.has(id))
    const sig = `${object.light}|${object.angle}|${object.width}|${object.height}|${on ? 1 : near ? 2 : 0}`
    if (sig !== view.helperSig) {
      disposeObject(view.helper)
      view.helper = makeLightHelper(object, on ? COLOR_SELECTED : near ? COLOR_HIGHLIGHT : 0xf2d06b)
      view.group.add(view.helper)
      view.helperSig = sig
    }
  }

  private syncCurve(
    key: string,
    overlay: CurveOverlay,
    parent: THREE.Object3D,
    ownerId: string | null,
    held: THREE.Object3D | null | undefined,
    editable: Map<string, THREE.Object3D>,
    selected: ReadonlySet<string>,
    live: Set<string>
  ): void {
    if (live.has(key)) return
    live.add(key)
    let view = this.curves.get(key)
    if (!view) {
      view = makeCurveView()
      this.curves.set(key, view)
    }
    view.nodeId = overlay.nodeId
    view.ownerId = ownerId
    view.overlay = overlay
    if (view.rig.parent !== parent) parent.add(view.rig)
    if (held !== view.rig) setObjectTransform(view.rig, overlay)
    if (view.sig !== overlay.sig) {
      view.sig = overlay.sig
      view.line.geometry.dispose()
      view.line.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(overlay.line, 3))
      view.dots.geometry.dispose()
      view.dots.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(overlay.controls, 3))
    }
    const on = selected.has(overlay.nodeId)
    const near = !on && ownerId !== null && selected.has(ownerId)
    view.lineMaterial.color.setHex(on ? COLOR_SELECTED : near ? COLOR_HIGHLIGHT : COLOR_CURVE)
    view.lineMaterial.opacity = on || near ? 1 : 0.75
    view.dots.visible = on
    view.dotsMaterial.size = 7 * this.renderer.getPixelRatio()
    if (!editable.has(overlay.nodeId)) editable.set(overlay.nodeId, view.rig)
  }

  private syncPlane(
    object: PlaneDesc,
    parent: THREE.Object3D,
    held: THREE.Object3D | null | undefined,
    editable: Map<string, THREE.Object3D>,
    images: Map<string, HTMLCanvasElement>,
    selected: ReadonlySet<string>,
    ancestors: string[],
    upload: boolean
  ): void {
    let view = this.views.get(object.key)
    if (view?.kind !== 'plane') {
      if (view) disposeView(view)
      view = makePlaneView()
      this.views.set(object.key, view)
    }
    view.nodeId = object.nodeId
    // 遮罩算做遮罩的那个节点：选中遮罩 / 平面分割时，用到它的平面（切出来的块）描边高亮
    view.imageId = imageOwnerOf(object.image)
    view.ancestors = ancestors
    view.seq = object.seq
    view.follow = object.followCamera
    view.mesh.userData.nodeId = object.nodeId
    // 跟随摄像机：挂在摄像机上（位置是摄像机坐标里的），不给操纵器拖（它的变换参数不起作用）
    const at = object.followCamera ? this.plateAnchor : parent
    if (view.group.parent !== at) at.add(view.group)
    if (!object.instance && !object.followCamera && !editable.has(object.nodeId)) editable.set(object.nodeId, view.group)
    const image = images.get(object.image.nodeId) ?? null
    const w = image?.width || this.comp.width
    const h = image?.height || this.comp.height
    placeCard(view.mesh, view.material, object, w, h)
    // 弯过的卡片：描边换成它弯好的轮廓（网格不再是单位正方形）
    const outline = cardOutline(view.mesh)
    if (outline) setBorder(view, outline)
    else if (view.bentBorder) setBorder(view, null)
    if (held !== view.group) setObjectTransform(view.group, object)
    if (image) {
      // 图换了尺寸（改画幅、改文字）时 setTextureImage 会重新分配显存，不然贴图停在旧图、被拉伸
      if (view.texture.image !== image || upload) setTextureImage(view.texture, image)
      view.material.uniforms.hasMap.value = 1
    } else {
      view.material.uniforms.hasMap.value = 0
    }
    // 卡片投影：和成片同一块面片、同一张剪影
    const shadowKey = shadowKeyOf(object)
    const shadowImage = shadowKey ? images.get(`~shadow:${shadowKey}`) : undefined
    if (object.shadow && image) {
      if (!view.shadow) {
        const texture = makeLayerTexture()
        const material = makeShadowMaterial(texture)
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
        mesh.frustumCulled = false
        view.group.add(mesh)
        view.shadow = { mesh, material, texture }
      }
      placeShadow(view.shadow.mesh, view.shadow.material, object, w, h)
      if (shadowImage) {
        if (view.shadow.texture.image !== shadowImage || upload) setTextureImage(view.shadow.texture, shadowImage)
        view.shadow.material.uniforms.hasMap.value = 1
      } else {
        view.shadow.material.uniforms.hasMap.value = 0
      }
      view.shadow.mesh.visible = true
    } else if (view.shadow) {
      view.shadow.mesh.visible = false
    }
    const on = selected.has(object.nodeId)
    // 选中包裹吸附：它包的那些平面也高亮
    const near = !on && (selected.has(view.imageId) || Boolean(object.wrap && selected.has(object.wrap.nodeId)) || ancestors.some((id) => selected.has(id)))
    const border = view.borderMaterial.uniforms
      ; (border.color.value as THREE.Color).setHex(on ? COLOR_SELECTED : near ? COLOR_HIGHLIGHT : COLOR_IDLE)
    border.opacity.value = on || near ? 1 : 0.5
    // 平时的描边被挡住的那段不画（不然后面的卡片一圈圈线透过来）；选中 / 高亮的永远看得见
    view.borderMaterial.depthTest = !(on || near)
  }

  private syncCamera(cam: CameraDesc | null, selected: ReadonlySet<string>, held: boolean): void {
    this.camDesc = cam
    this.rig.visible = Boolean(cam) && !this.cameraView
    if (!cam) {
      if (this.gizmo.object === this.rig) this.gizmo.detach()
      return
    }
    if (!held) poseLike(this.rig, cam, this.scratch)
    const key = `${cam.focalMm}|${this.comp.width}|${this.comp.height}`
    if (key !== this.rigKey) {
      this.rigKey = key
      this.rigLines.geometry.dispose()
      this.rigLines.geometry = rigGeometry(this.comp.width, this.comp.height, (cam.focalMm / SENSOR_WIDTH_MM) * this.comp.width)
    }
    const on = Boolean(this.cameraNodeId && selected.has(this.cameraNodeId))
    this.rigMaterial.color.setHex(on ? COLOR_SELECTED : COLOR_IDLE)
    if (this.cameraView) this.poseShot()
  }

  /** 摄像机视角：姿态和场景摄像机一样；视角按比例放大，让成片画框（留一圈边）整个落在视口里 */
  private poseShot(): void {
    const cam = this.camDesc
    if (!cam) return
    poseLike(this.shot, cam, this.scratch)
    const W = this.comp.width
    const H = this.comp.height
    const tanHalf = H / 2 / ((cam.focalMm / SENSOR_WIDTH_MM) * W)
    const compAspect = W / H
    const viewAspect = this.width / this.height
    const margin = 0.88
    const fh = viewAspect > compAspect ? margin * this.height : (margin * this.width) / compAspect
    const fw = fh * compAspect
    this.shot.fov = (2 * Math.atan(tanHalf * (this.height / fh))) / DEG
    this.shot.aspect = viewAspect
    this.shot.updateProjectionMatrix()
    this.shot.updateMatrixWorld(true)
    this.frame = { x: (this.width - fw) / 2, y: (this.height - fh) / 2, w: fw, h: fh }
  }

  requestRender(): void {
    if (this.raf || this.disposed) return
    this.raf = requestAnimationFrame(() => {
      this.raf = 0
      this.render()
    })
  }

  private planeViews(): PlaneView[] {
    const out: PlaneView[] = []
    for (const view of this.views.values()) if (view.kind === 'plane') out.push(view)
    return out
  }

  private modelViews(): ModelVView[] {
    const out: ModelVView[] = []
    for (const view of this.views.values()) if (view.kind === 'model') out.push(view)
    return out
  }

  private lightViews(): LightVView[] {
    const out: LightVView[] = []
    for (const view of this.views.values()) if (view.kind === 'light') out.push(view)
    return out
  }

  render(): void {
    if (this.disposed) return
    const camera = this.activeCamera()
    if (this.gizmo.camera !== camera) this.gizmo.camera = camera
    // 素材背景跟着摄像机画框走（画框可能刚被操纵器拖过）
    this.plateAnchor.position.copy(this.rig.position)
    this.plateAnchor.quaternion.copy(this.rig.quaternion)
    this.plateAnchor.visible = Boolean(this.camDesc)
    this.scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    // 受光的部分：灯、环境光照、天空、云（和成片一样，按这一帧的场景描述）
    const models = this.modelViews()
    const buffer = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    setToonFrame(buffer.x, buffer.y, this.lastDesc?.render?.toon?.light)
    if (this.lastDesc) this.lit.update(this.lastDesc, camera, buffer.x, buffer.y, models, this.lightViews())
    const fog = this.lit.cardFog.density > 0 ? this.lit.cardFog : null
    for (const view of this.planeViews()) setCardFog(view.material, fog)
    // 画家算法：跟随摄像机的素材背景最先画；其余离摄像机远的先画，一样远（差不到 0.01mm）按 seq，上面的后画；
    // 投影紧挨在它的卡片前面；排错了的（穿插的平面）靠深度挡住 —— 和成片渲染一致
    const point = new THREE.Vector3()
    const items = this.planeViews().map((view) => {
      point.setFromMatrixPosition(view.mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      return { view, distance: -point.z }
    })
    items.sort((a, b) => {
      const rank = followRank(a.view.follow) - followRank(b.view.follow)
      if (rank) return rank
      if (a.view.follow) return a.view.seq - b.view.seq
      return Math.abs(a.distance - b.distance) > 0.01 ? b.distance - a.distance : a.view.seq - b.view.seq
    })
    let order = 0
    for (const item of items) {
      if (item.view.shadow?.mesh.visible) item.view.shadow.mesh.renderOrder = order++
      item.view.mesh.renderOrder = order++
      // 弯过的卡片自己挡自己：按这个视角重排三角形（和成片一样）
      sortBentCard(item.view.mesh, camera)
    }
    const visibleModels = models.some((view) => view.mesh.visible)
    const sky = this.lit.sky
    if (!visibleModels && !this.lit.hasBackdrop && !sky.hasOverlay) {
      this.renderer.render(this.scene, camera)
      this.onRendered?.()
      return
    }
    // 有模型 / 天空时分几遍画：底色 → 天空和云 → 网格 → 跟随摄像机的背景 → 场景（不透明的模型、卡片…）→ 前景 → 雨雪。
    // 网格单独先画：它不测深度，放在场景那一遍里会盖在模型上
    const r = this.renderer
    const autoClear = r.autoClear
    r.autoClear = false
    try {
      r.setRenderTarget(null)
      r.setClearColor(BACKGROUND, 1)
      r.clear(true, true, true)
      this.lit.renderBackdrop(null, camera)
      const gridOn = this.grid.visible
      if (gridOn) {
        r.render(this.grid, camera)
        this.grid.visible = false
      }
      const plates: THREE.Mesh[] = []
      const overlays: THREE.Mesh[] = []
      for (const view of this.planeViews()) {
        if (view.follow === 'back') plates.push(view.mesh)
        else if (view.follow === 'front') overlays.push(view.mesh)
      }
      const keep = (meshes: THREE.Mesh[], on: boolean): boolean[] =>
        meshes.map((mesh) => {
          const was = mesh.visible
          mesh.visible = on && was
          return was
        })
      const restore = (meshes: THREE.Mesh[], was: boolean[]): void => meshes.forEach((mesh, i) => { mesh.visible = was[i] ?? true })
      const split = visibleModels && (plates.length || overlays.length) && this.plateAnchor.visible
      if (split && plates.length) {
        const front = keep(overlays, false)
        r.render(this.plateAnchor, camera)
        restore(overlays, front)
      }
      if (split) this.plateAnchor.visible = false
      r.render(this.scene, camera)
      if (split) this.plateAnchor.visible = true
      if (split && overlays.length) {
        const back = keep(plates, false)
        r.render(this.plateAnchor, camera)
        restore(plates, back)
      }
      this.grid.visible = gridOn
      sky.renderOverlay(null)
    } finally {
      r.autoClear = autoClear
    }
    this.onRendered?.()
  }

  /**
   * 点中了哪个平面 / 摄像机（屏幕上看到的那个）。复制器、曲线实例的实例算它们自己。
   * 和画的时候一样：跟随摄像机的前景永远在最上面、背景永远在最底下（各自后画的在上面）；
   * 场景里的平面有深度遮挡 —— 离得最近的那张，差不到 1 毫米的当一样远，后画的在上面
   */
  pick(clientX: number, clientY: number): PickHit | null {
    this.rayAt(clientX, clientY)
    if (this.rig.visible && this.cameraNodeId) {
      this.rig.updateMatrixWorld(true)
      if (this.raycaster.intersectObject(this.rigPick, false).length) return { kind: 'camera', nodeId: this.cameraNodeId }
    }
    this.scene.updateMatrixWorld()
    const viewOf = new Map<THREE.Object3D, PlaneView>()
    for (const view of this.planeViews()) viewOf.set(view.mesh, view)
    let best: PlaneView | null = null
    let bestRank = -1
    let bestOrder = -Infinity
    let nearest = Infinity
    let bestDistance = Infinity
    // 交点按远近排好了：同一档里第一个就是最近的
    for (const hit of this.raycaster.intersectObjects([...viewOf.keys()], false)) {
      const view = viewOf.get(hit.object)
      if (!view) continue
      const rank = followRank(view.follow)
      if (rank < bestRank) continue
      if (rank > bestRank) {
        bestRank = rank
        bestOrder = -Infinity
        nearest = hit.distance
      }
      // 场景里的平面：比最近那张远出 1 毫米以上的被它挡住了
      if (!view.follow && hit.distance > nearest + 1) continue
      if (hit.object.renderOrder > bestOrder) {
        bestOrder = hit.object.renderOrder
        best = view
        bestDistance = hit.distance
      }
    }
    // 模型（网格本身）、空物体和灯（看不见的点选球）：最近的那个
    const targets: THREE.Object3D[] = []
    const owner = new Map<THREE.Object3D, { nodeId: string; instance: boolean }>()
    for (const view of this.views.values()) {
      if (view.kind === 'model' && view.mesh.visible && view.mesh.geometry.attributes.position) {
        targets.push(view.mesh)
        owner.set(view.mesh, { nodeId: view.nodeId, instance: view.instance })
      } else if (view.kind === 'group' && view.pick) {
        targets.push(view.pick)
        owner.set(view.pick, { nodeId: view.nodeId, instance: false })
      } else if (view.kind === 'light') {
        targets.push(view.pick)
        owner.set(view.pick, { nodeId: view.nodeId, instance: view.instance })
      }
    }
    const objectHit = targets.length ? this.raycaster.intersectObjects(targets, false)[0] : undefined
    const hitOwner = objectHit ? owner.get(objectHit.object) : undefined
    // 跟随摄像机的前景（抠好的人物）永远在最上面；背景永远在最底下；场景里的平面和模型比远近
    if (best && (bestRank === 2 || !objectHit || (bestRank === 1 && bestDistance <= objectHit.distance + 1))) return { kind: 'plane', nodeId: best.nodeId }
    if (hitOwner) return { kind: 'object', nodeId: hitOwner.nodeId }
    return best ? { kind: 'plane', nodeId: best.nodeId } : null
  }

  private rayAt(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    const camera = this.activeCamera()
    camera.updateMatrixWorld()
    this.raycaster.setFromCamera(ndc, camera)
  }

  /** 从素材库拖进来的落点：视线和 z=0 平面的交点；平行或在背后就落在视图中心 */
  dropPoint(clientX: number, clientY: number): [number, number, number] {
    this.rayAt(clientX, clientY)
    const hit = new THREE.Vector3()
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
    if (this.raycaster.ray.intersectPlane(plane, hit) && hit.length() < 1e5) return [hit.x, hit.y, 0]
    return [this.controls.target.x, this.controls.target.y, 0]
  }

  /** 看全部（Home）/ 看选中（小键盘 .）：ids 为空 = 全部；选中组看组里的；选中的里面没有能看的就退回全部 */
  frameNodes(ids: ReadonlySet<string> | null): void {
    this.scene.updateMatrixWorld()
    const box = new THREE.Box3()
    let planes = 0
    for (const view of this.planeViews()) {
      // 素材背景贴在摄像机画框上，跟着摄像机算（下面 withCamera）
      if (view.follow) continue
      if (ids && !ids.has(view.nodeId) && !ids.has(view.imageId) && !view.ancestors.some((id) => ids.has(id))) continue
      box.expandByObject(view.mesh)
      planes += 1
    }
    // 模型、空物体、灯
    for (const view of this.views.values()) {
      if (view.kind === 'plane') continue
      const id = view.nodeId
      const ancestors = view.kind === 'group' ? [] : view.ancestors
      if (ids && !ids.has(id) && !ancestors.some((item) => ids.has(item))) continue
      if (view.kind === 'model') {
        if (!view.mesh.visible || !view.mesh.geometry.attributes.position) continue
        box.expandByObject(view.mesh)
        planes += 1
      } else if (view.kind === 'light' || (view.kind === 'group' && view.pick)) {
        const pick = view.kind === 'light' ? view.pick : (view.pick as THREE.Mesh)
        box.expandByObject(pick)
        planes += 1
      }
    }
    // 曲线也算（选中曲线 / 用它的曲线实例时看它）
    for (const view of this.curves.values()) {
      if (!view.rig.parent) continue
      if (ids && !ids.has(view.nodeId) && !(view.ownerId && ids.has(view.ownerId))) continue
      box.expandByObject(view.line)
      planes += 1
    }
    const withCamera = this.camDesc && (!ids || (this.cameraNodeId !== null && ids.has(this.cameraNodeId)))
    if (!planes && ids && !withCamera) {
      this.frameNodes(null)
      return
    }
    // 看全部时把摄像机跟踪的点云也框进来（每个轴取中间 90%：远处的山、天上的云几个点就能把范围撑到看不见）
    const cloud = ids ? null : this.trackCloudBox()
    if (cloud) box.union(cloud)
    // 一张平面都没有（空白新建）：按成片画框那么大一块算，不然只框住摄像机一个点，视角会贴到摄像机脸上
    if (!planes && !cloud) box.union(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(this.comp.width, this.comp.height, 10)))
    if (withCamera && this.camDesc) box.expandByPoint(new THREE.Vector3(...this.camDesc.position))
    this.fit(box)
  }

  /** 显示着的点云在世界里的范围（每个轴 5%～95%）；没有点云返回 null */
  private trackCloudBox(): THREE.Box3 | null {
    const points = this.trackPoints
    if (!points || !points.visible) return null
    const pos = points.geometry.getAttribute('position') as THREE.BufferAttribute
    if (pos.count < 4) return null
    points.updateMatrixWorld()
    const v = new THREE.Vector3()
    const xs: number[] = []
    const ys: number[] = []
    const zs: number[] = []
    const stride = Math.max(1, Math.floor(pos.count / 4000))
    for (let i = 0; i < pos.count; i += stride) {
      v.fromBufferAttribute(pos, i).applyMatrix4(points.matrixWorld)
      xs.push(v.x)
      ys.push(v.y)
      zs.push(v.z)
    }
    const lo = new THREE.Vector3()
    const hi = new THREE.Vector3()
      ;[xs, ys, zs].forEach((list, k) => {
        list.sort((a, b) => a - b)
        lo.setComponent(k, list[Math.floor(list.length * 0.05)] as number)
        hi.setComponent(k, list[Math.min(list.length - 1, Math.floor(list.length * 0.95))] as number)
      })
    return new THREE.Box3(lo, hi)
  }

  private fit(box: THREE.Box3): void {
    this.leaveCameraView()
    const center = box.getCenter(new THREE.Vector3())
    const radius = Math.max(60, box.getBoundingSphere(new THREE.Sphere()).radius)
    const camera = this.freeCamera()
    const dir = camera.position.clone().sub(this.controls.target)
    if (dir.lengthSq() < 1e-6) dir.set(0.55, 0.3, 1)
    dir.normalize()
    const halfV = (this.persp.fov * DEG) / 2
    const halfH = Math.atan(Math.tan(halfV) * this.persp.aspect)
    const distance = (radius / Math.sin(Math.min(halfV, halfH))) * 1.02
    this.controls.target.copy(center)
    camera.position.copy(center).addScaledVector(dir, distance)
    if (this.orthographic) {
      this.ortho.zoom = 1
      this.orthoHalf = radius * 1.05 * Math.max(1, 1 / Math.max(0.1, this.persp.aspect))
      this.updateOrtho()
    }
    this.controls.update()
    this.requestRender()
  }

  /** 小键盘 1 / 3 / 7（加 Ctrl 看反面）：绕当前中心转到正前 / 正右 / 正上看 */
  setView(name: ViewName): void {
    this.leaveCameraView()
    const camera = this.freeCamera()
    const target = this.controls.target
    const distance = Math.max(1, camera.position.distanceTo(target))
    const d = VIEW_DIRS[name]
    camera.position.set(target.x + d[0] * distance, target.y + d[1] * distance, target.z + d[2] * distance)
    this.controls.update()
    this.requestRender()
  }

  /** 小键盘 5：透视 / 正交切换，看到的大小保持不变 */
  toggleOrtho(): void {
    this.leaveCameraView()
    const target = this.controls.target
    const halfFov = (this.persp.fov * DEG) / 2
    if (!this.orthographic) {
      const distance = Math.max(1, this.persp.position.distanceTo(target))
      this.orthoHalf = distance * Math.tan(halfFov)
      this.ortho.zoom = 1
      this.ortho.position.copy(this.persp.position)
      this.ortho.quaternion.copy(this.persp.quaternion)
      this.orthographic = true
      this.updateOrtho()
      this.controls.object = this.ortho
    } else {
      const half = this.orthoHalf / Math.max(1e-6, this.ortho.zoom)
      const dir = this.ortho.position.clone().sub(target).normalize()
      this.persp.position.copy(target).addScaledVector(dir, half / Math.tan(halfFov))
      this.orthographic = false
      this.controls.object = this.persp
    }
    this.controls.update()
    this.requestRender()
  }

  /** 小键盘 0：从场景摄像机看出去（画框外压暗由界面那层画） */
  setCameraView(on: boolean): void {
    if (on === this.cameraView) return
    if (on) {
      if (!this.camDesc) return
      this.cameraView = true
      this.rig.visible = false
      this.poseShot()
    } else {
      this.leaveCameraView()
    }
    this.requestRender()
  }

  private leaveCameraView(): void {
    if (!this.cameraView) return
    this.cameraView = false
    this.rig.visible = Boolean(this.camDesc)
    const camera = this.freeCamera()
    camera.position.copy(this.shot.position)
    camera.quaternion.copy(this.shot.quaternion)
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.shot.quaternion)
    const distance = this.camDesc ? (this.camDesc.focalMm / SENSOR_WIDTH_MM) * this.comp.width : 1500
    this.controls.target.copy(this.shot.position).addScaledVector(forward, distance)
    if (this.orthographic) {
      this.ortho.zoom = 1
      this.orthoHalf = distance * Math.tan((this.persp.fov * DEG) / 2)
      this.updateOrtho()
    }
    this.controls.update()
  }

  /** 这个节点在视口里能不能拿操纵器拖（平面节点、变换3D、复制器的整体、曲线） */
  hasEditable(nodeId: string): boolean {
    return this.editable.has(nodeId)
  }

  /** 视口里画着几条曲线（自检用） */
  curveCount(): number {
    return this.curves.size
  }

  /**
   * 这条曲线在视口里的样子（编辑自由曲线的点用）：曲线局部坐标 → 世界的矩阵、求值给的曲线数据。
   * 同一条曲线画了几份时取操纵器拖的那一份；没画出来返回 null
   */
  curveInfo(nodeId: string): { world: THREE.Matrix4; overlay: CurveOverlay } | null {
    const rig = this.editable.get(nodeId)
    if (!rig) return null
    for (const view of this.curves.values()) {
      if (view.rig !== rig || !view.overlay) continue
      rig.updateWorldMatrix(true, false)
      return { world: rig.matrixWorld.clone(), overlay: view.overlay }
    }
    return null
  }

  /** 鼠标下的视线和一个面（过 point、法线 normal，世界坐标）的交点；平行、在背后、远得离谱返回 null */
  rayPlane(clientX: number, clientY: number, point: THREE.Vector3, normal: THREE.Vector3): THREE.Vector3 | null {
    this.rayAt(clientX, clientY)
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal.clone().normalize(), point)
    const hit = new THREE.Vector3()
    if (!this.raycaster.ray.intersectPlane(plane, hit)) return null
    return hit.distanceTo(point) < 1e6 ? hit : null
  }

  /**
   * 操纵器挂到这个节点对应的物体上（平面、组或摄像机）。摄像机不缩放；
   * 「对准 / 环绕目标点」时也不转（转向由目标点定）。
   */
  attach(nodeId: string | null, mode: GizmoMode): void {
    let object: THREE.Object3D | null = null
    let allowed: GizmoMode = mode
    const target = nodeId ? this.editable.get(nodeId) : undefined
    if (target) {
      object = target
      // 灯没有缩放
      if (nodeId && this.lightNodes.has(nodeId) && mode === 'scale') allowed = 'translate'
    } else if (nodeId && nodeId === this.cameraNodeId && this.rig.visible) {
      object = this.rig
      if (mode === 'scale' || (mode === 'rotate' && this.camDesc?.target)) allowed = 'translate'
    }
    if (!object) {
      if (this.gizmo.object) this.gizmo.detach()
      this.requestRender()
      return
    }
    if (this.gizmo.object !== object) this.gizmo.attach(object)
    if (this.gizmo.getMode() !== allowed) this.gizmo.setMode(allowed)
    this.gizmo.setSpace(allowed === 'scale' ? 'local' : 'world')
    this.requestRender()
  }

  /** 操纵器挂着的物体现在的姿态（相对父级：就是要写回参数的值） */
  heldPose(): ObjectPose | null {
    const object = this.gizmo.object
    if (!object) return null
    const euler = new THREE.Euler().setFromQuaternion(object.quaternion, 'YXZ')
    return {
      position: [object.position.x, object.position.y, object.position.z],
      rotation: [euler.x / DEG, euler.y / DEG, euler.z / DEG],
      scale: [object.scale.x, object.scale.y, object.scale.z]
    }
  }

  /**
   * G / R / S 要的：这个节点的物体现在的世界位置，和它父级的世界矩阵（参数是相对父级的，鼠标挪的是世界里的距离）。
   * 摄像机在最外层，父级就是单位矩阵。
   */
  frameOf(nodeId: string): { world: [number, number, number]; parent: THREE.Matrix4 } | null {
    const object = nodeId === this.cameraNodeId && this.camDesc ? this.rig : this.editable.get(nodeId)
    if (!object) return null
    object.updateWorldMatrix(true, false)
    const world = new THREE.Vector3().setFromMatrixPosition(object.matrixWorld)
    const parent = object.parent && object.parent !== this.scene ? object.parent.matrixWorld.clone() : new THREE.Matrix4()
    return { world: [world.x, world.y, world.z], parent }
  }

  /** 当前视角的姿态（Ctrl+Alt+小键盘 0：摄像机对齐当前视角） */
  viewPose(): { position: [number, number, number]; rotation: [number, number, number]; target: [number, number, number] } {
    const camera = this.activeCamera()
    const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ')
    const target = this.controls.target
    return {
      position: [camera.position.x, camera.position.y, camera.position.z],
      rotation: [euler.x / DEG, euler.y / DEG, euler.z / DEG],
      target: [target.x, target.y, target.z]
    }
  }

  /**
   * 摄像机视角里，视口上这一点落在成片画面的哪个像素（3D合成画面，左上角原点、y 朝下）：「加一个点」用。
   * 不在摄像机视角、点在画框外面返回 null（free = 画框外面也照算，「钉到画面上」拖到框外时用）
   */
  compPixelAt(clientX: number, clientY: number, free = false): { u: number; v: number } | null {
    if (!this.cameraView || !this.camDesc) return null
    const f = this.frame
    if (!(f.w > 0 && f.h > 0)) return null
    const rect = this.canvas.getBoundingClientRect()
    const x = (clientX - rect.left - f.x) / f.w
    const y = (clientY - rect.top - f.y) / f.h
    if (!free && !(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null
    return { u: x * this.comp.width, v: y * this.comp.height }
  }

  /** 成片画面像素 → 视口里的 CSS 像素（相对画布；摄像机视角里才有意义） */
  compToView(u: number, v: number): { x: number; y: number } {
    const f = this.frame
    return { x: f.x + (u / Math.max(1, this.comp.width)) * f.w, y: f.y + (v / Math.max(1, this.comp.height)) * f.h }
  }

  /**
   * 「钉到画面上」要的：平面父级的世界矩阵（按列存）、四个角在平面自己坐标里的位置（左上、右上、右下、左下，含图的宽高和锚点）、
   * 四个角现在在视口里的位置。不是平面（是组）、找不到返回 null
   */
  planeRig(nodeId: string): { parent: number[]; corners: Array<[number, number, number]>; screen: Array<{ x: number; y: number }> } | null {
    const object = this.editable.get(nodeId)
    if (!object) return null
    let view: PlaneView | null = null
    for (const item of this.views.values()) {
      if (item.kind === 'plane' && item.group === object) {
        view = item
        break
      }
    }
    if (!view) return null
    const card = view.mesh
    object.updateWorldMatrix(true, true)
    const parent = object.parent ? object.parent.matrixWorld.clone() : new THREE.Matrix4()
    card.updateMatrix()
    const local = card.matrix
    const unitCorners: Array<[number, number]> = [
      [-0.5, 0.5],
      [0.5, 0.5],
      [0.5, -0.5],
      [-0.5, -0.5]
    ]
    const corners = unitCorners.map(([x, y]) => new THREE.Vector3(x, y, 0).applyMatrix4(local).toArray() as [number, number, number])
    const screen = unitCorners.map(([x, y]) => {
      const p = new THREE.Vector3(x, y, 0).applyMatrix4(card.matrixWorld)
      return this.toScreen([p.x, p.y, p.z])
    })
    return { parent: parent.elements.slice(), corners, screen }
  }

  /** 摄像机视角里的场景摄像机：摄像机 → 世界的旋转（3×3 按行）、中心、焦距（成片画面像素）；不在摄像机视角返回 null */
  shotCamera(): { R: number[]; C: [number, number, number]; f: number } | null {
    if (!this.cameraView || !this.camDesc) return null
    this.shot.updateMatrixWorld(true)
    const e = this.shot.matrixWorld.elements
    // three 按列存：第 c 列第 r 行 = e[c * 4 + r]；只要旋转部分（摄像机没有缩放）
    const R = [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]] as number[]
    return { R, C: [e[12] as number, e[13] as number, e[14] as number], f: (this.camDesc.focalMm / SENSOR_WIDTH_MM) * this.comp.width }
  }

  /** 世界坐标 → 视口里的 CSS 像素；z = 投影后的深度（-1..1 在视锥里，> 1 是在摄像机背后或太远，这时 x / y 没有意义） */
  toScreen(point: [number, number, number]): { x: number; y: number; z: number } {
    const p = new THREE.Vector3(...point).project(this.activeCamera())
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height, z: p.z }
  }

  /** 在这个点的深度上，屏幕上 1 像素等于多少毫米（G 移动时把鼠标位移换成三维位移） */
  worldPerPixel(point: [number, number, number]): number {
    const camera = this.activeCamera()
    if (camera instanceof THREE.OrthographicCamera) return (camera.top - camera.bottom) / camera.zoom / this.height
    const p = new THREE.Vector3(...point).applyMatrix4(camera.matrixWorldInverse)
    return (2 * Math.max(1, -p.z) * Math.tan((camera.fov * DEG) / 2)) / this.height
  }

  /** 当前视角的右、上、朝前三个方向（世界坐标） */
  basis(): { right: THREE.Vector3; up: THREE.Vector3; forward: THREE.Vector3 } {
    const q = this.activeCamera().quaternion
    return {
      right: new THREE.Vector3(1, 0, 0).applyQuaternion(q),
      up: new THREE.Vector3(0, 1, 0).applyQuaternion(q),
      forward: new THREE.Vector3(0, 0, -1).applyQuaternion(q)
    }
  }

  /**
   * 右上角坐标轴小球：六个方向在屏幕上的投影（y 朝下），z 越大越靠近看的人。
   * axis 是 Blender 的轴名（Z 朝上、Y 往画面里，见 BLENDER_AXIS_DIR）
   */
  axisWidget(): Array<{ axis: 'x' | 'y' | 'z'; sign: 1 | -1; x: number; y: number; z: number }> {
    const inverse = this.activeCamera().quaternion.clone().invert()
    const out: Array<{ axis: 'x' | 'y' | 'z'; sign: 1 | -1; x: number; y: number; z: number }> = []
    for (const sign of [1, -1] as const) {
      for (const axis of ['x', 'y', 'z'] as const) {
        const v = new THREE.Vector3(...BLENDER_AXIS_DIR[axis]).multiplyScalar(sign).applyQuaternion(inverse)
        out.push({ axis, sign, x: v.x, y: -v.y, z: v.z })
      }
    }
    return out
  }

  setGridVisible(visible: boolean): void {
    this.grid.visible = visible
    this.requestRender()
  }

  /**
   * 摄像机跟踪的点云和摄像机路线（渲染3D 的摄像机口接的是摄像机跟踪节点时）。只在视口里画，成片里没有。
   * 数据（解码后的对象）和画面宽没变就不重建几何体，只改点大小 / 显隐。
   */
  setTrackOverlay(
    overlay: {
      data: CameraTrackSolve
      width: number
      showPoints: boolean
      pointSize: number
      showPath: boolean
      align: TrackAlign | null
      /** 反转运动（跟踪物体）：这一帧物体的运动（四元数 x y z w、平移以画面宽为单位，见 trackedObjectAt），点云跟着物体走 */
      motion?: { q: [number, number, number, number]; t: [number, number, number] } | null
    } | null
  ): void {
    if (this.disposed) return
    const key = overlay ? overlay.data : null
    if (this.trackKey !== key || this.trackWidth !== (overlay?.width ?? 0)) {
      this.trackKey = key
      this.trackWidth = overlay?.width ?? 0
      for (const object of [this.trackPoints, this.trackPath]) {
        if (!object) continue
        this.scene.remove(object)
        object.geometry.dispose()
          ; (object.material as THREE.Material).dispose()
      }
      this.trackPoints = null
      this.trackPath = null
      if (overlay) {
        const { data, width } = overlay
        const positions = new Float32Array(data.points.length)
        for (let i = 0; i < positions.length; i += 1) positions[i] = (data.points[i] as number) * width
        if (positions.length) {
          const geometry = new THREE.BufferGeometry()
          geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
          geometry.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(data.colors), 3, true))
          const material = new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, depthTest: false, transparent: true, opacity: 0.95 })
          this.trackPoints = new THREE.Points(geometry, material)
          this.trackPoints.renderOrder = 990
          this.trackPoints.frustumCulled = false
          this.scene.add(this.trackPoints)
        }
        if (data.count > 1) {
          const geometry = new THREE.BufferGeometry()
          geometry.setAttribute('position', new THREE.BufferAttribute(trackedPath(data, width), 3))
          const material = new THREE.LineBasicMaterial({ color: 0xa07ee0, transparent: true, opacity: 0.9, depthTest: false })
          this.trackPath = new THREE.Line(geometry, material)
          this.trackPath.renderOrder = 991
          this.trackPath.frustumCulled = false
          this.scene.add(this.trackPath)
        }
      }
    }
    if (this.trackPoints) {
      this.trackPoints.visible = Boolean(overlay?.showPoints)
        ; (this.trackPoints.material as THREE.PointsMaterial).size = Math.max(1, overlay?.pointSize ?? 3) * this.renderer.getPixelRatio()
    }
    // 反转运动时摄像机不动，它的路线没意义：不画
    const motion = overlay?.motion ?? null
    if (this.trackPath) this.trackPath.visible = Boolean(overlay?.showPath) && !motion
    // 「设为地面」的对齐、反转运动的物体运动：点云、路线整体套一个变换（几何体不用重建）。
    // 世界 = 运动 ∘ 对齐：Rm·(Ra·X + ta) + tm
    const align = overlay?.align ?? null
    const q = align ? new THREE.Quaternion(align.q[0], align.q[1], align.q[2], align.q[3]) : new THREE.Quaternion()
    const t = align ? new THREE.Vector3(align.t[0], align.t[1], align.t[2]).multiplyScalar(this.trackWidth) : new THREE.Vector3()
    if (motion) {
      const qm = new THREE.Quaternion(motion.q[0], motion.q[1], motion.q[2], motion.q[3])
      t.applyQuaternion(qm).add(new THREE.Vector3(motion.t[0], motion.t[1], motion.t[2]).multiplyScalar(this.trackWidth))
      q.premultiply(qm)
    }
    for (const object of [this.trackPoints, this.trackPath]) {
      if (!object) continue
      object.quaternion.copy(q)
      object.position.copy(t)
    }
    this.requestRender()
  }

  /**
   * 右键点云：屏幕上离光标最近（maxPx 以内）的那个点在跟踪数据里的序号；点云没显示、没点到返回 null。
   * 点是固定像素大小画的（不随远近缩放），所以按屏幕距离找，不用射线的世界距离阈值；差不多近时挑离视点近的。
   */
  pickTrackPoint(clientX: number, clientY: number, maxPx = 10): number | null {
    const points = this.trackPoints
    if (!points || !points.visible) return null
    const rect = this.canvas.getBoundingClientRect()
    const camera = this.activeCamera()
    camera.updateMatrixWorld()
    points.updateMatrixWorld()
    const m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(points.matrixWorld)
    const e = m.elements
    const pos = points.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = pos.array as Float32Array
    let best = -1
    let bestScore = Infinity
    const limit = maxPx * maxPx
    for (let i = 0; i < pos.count; i += 1) {
      const x = arr[i * 3] as number
      const y = arr[i * 3 + 1] as number
      const z = arr[i * 3 + 2] as number
      const w = (e[3] as number) * x + (e[7] as number) * y + (e[11] as number) * z + (e[15] as number)
      if (!(w > 1e-9)) continue
      const nx = ((e[0] as number) * x + (e[4] as number) * y + (e[8] as number) * z + (e[12] as number)) / w
      const ny = ((e[1] as number) * x + (e[5] as number) * y + (e[9] as number) * z + (e[13] as number)) / w
      const nz = ((e[2] as number) * x + (e[6] as number) * y + (e[10] as number) * z + (e[14] as number)) / w
      if (nz < -1 || nz > 1) continue
      const sx = rect.left + (nx * 0.5 + 0.5) * rect.width
      const sy = rect.top + (0.5 - ny * 0.5) * rect.height
      const d = (sx - clientX) ** 2 + (sy - clientY) ** 2
      if (d > limit) continue
      // 屏幕距离为主，深度（-1..1）只在差不多近时起作用
      const score = d + nz * 4
      if (score < bestScore) {
        bestScore = score
        best = i
      }
    }
    return best >= 0 ? best : null
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    if (this.raf) cancelAnimationFrame(this.raf)
    this.canvas.removeEventListener('pointerdown', this.onPointerCapture, { capture: true })
    this.gizmo.detach()
    this.scene.remove(this.gizmoHelper)
    this.gizmo.dispose()
    this.controls.dispose()
    for (const view of this.views.values()) disposeView(view)
    this.views.clear()
    for (const view of this.curves.values()) disposeCurveView(view)
    this.curves.clear()
    this.lit.dispose()
    this.scene.traverse((object) => {
      const item = object as THREE.Mesh
      item.geometry?.dispose?.()
      const material = item.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(material)) material.forEach((entry) => entry.dispose())
      else material?.dispose?.()
    })
    this.renderer.dispose()
    // 不等垃圾回收：WebGL 上下文总数有上限，进出 3D 页几次就会用完
    this.renderer.forceContextLoss()
  }
}
