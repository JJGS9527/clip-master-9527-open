/**
 * 3D合成节点图：节点类型表（插口、参数、分组）+ 改图的纯函数。
 *
 * 求值在 preview-engine/src/scene3d/evaluate.ts（预览、导出、视口共用）；这里只管界面要知道的东西：
 * 有哪些节点、插口什么类型、参数怎么显示，以及「加节点 / 连线 / 打关键帧」这些改动怎么落到数据上。
 * 参数默认值必须和 evaluate.ts 里的兜底值一致，否则属性面板显示的和画出来的对不上。
 */
import type { Scene3d, Scene3dGroupPort, Scene3dKey, Scene3dLink, Scene3dNode, Scene3dParam } from '@kb/project-schema'
import {
  ATLAS_MODELS, ATLAS_STYLE as GEO,
  AI_MATTE_DEFAULTS,
  ATMOSPHERE_DEFAULTS,
  BLEND_MODES,
  BLUR_DEFAULTS,
  CAMERA_TRACK_DEFAULTS,
  CHARACTER_DEFAULTS,
  CHARACTER_EMOTIONS,
  CHARACTER_FRUITS,
  REACTION_BALLS,
  REACTION_LOOKS,
  isReactionBall,
  FRUIT_LABELS,
  FRUIT_SPECS,
  CLOUD_DEFAULTS,
  COLOR_DEFAULTS,
  CUSTOM_MATTE_DEFAULTS,
  PLANAR_TRACK_DEFAULTS,
  CURVE_DEFAULTS,
  CURVE_INSTANCE_DEFAULTS,
  CURVE_INSTANCE_MAX,
  CURVE_SHAPE_IDS,
  DEFAULT_FOCAL_MM,
  EMPTY_DEFAULTS,
  KEY_DEFAULTS,
  LAYER_DEFAULTS,
  LAYER_PROPS,
  LIGHT_DEFAULTS,
  LIGHT_INTENSITY,
  MASK_DEFAULTS,
  MASK_SHAPE_DEFAULTS,
  MERGE2D_DEFAULTS,
  MODEL_DEFAULTS,
  MODEL_TEXTURE_PORTS,
  ORBIT_DEFAULTS,
  PLANE_DEFAULTS,
  PLANE_SPLIT_DEFAULTS,
  RENDER3D_DEFAULTS,
  REPLICATOR_DEFAULTS,
  RIG_DEFAULTS,
  FACE_EXPRESSIONS,
  TOON_KID_CLIPS,
  TOON_KID_FILE,
  XIAOJU_COLORS,
  XIAOJU_EMOTIONS,
  XIAOJU_FILE,
  XIAOJU_PRESET,
  SHADOW_DEFAULTS,
  SOLID_DEFAULTS,
  STUDIO_DEFAULTS,
  TEXT_DEFAULTS,
  TEXT_SPLIT_DEFAULTS,
  TEXTURE_DEFAULTS,
  TOON_CARD_DEFAULTS,
  SCIENCE_DEFAULTS,
  SCIENCE_DEMOS,
  TOON_CARD_KINDS,
  TIME_IN_KEY,
  TIME_OUT_KEY,
  TRANSFORM3D_DEFAULTS,
  WRAP_DEFAULTS,
  WRAP_MAX_DETAIL,
  boolOf,
  cameraModeOf,
  characterFaceDefaults,
  characterFruitOf,
  characterHasGesture,
  characterHopOf,
  characterUsesGestures,
  curveDefaults,
  curveInstanceSpacing,
  decodeCameraTrack,
  defaultCameraDistance,
  layerParamKey,
  lightKindOf,
  maskDefaultSize,
  maskShapeKindOf,
  numAt,
  parseLayerParamKey,
  replicatorSpacing,
  strOf,
  textSplitUnitsOf,
  timeRangeOf,
  type CurveShape,
  type LayerProp,
  type MaskShapeKind
} from '@kb/preview-engine'

export type PortType = 'image' | 'scene' | 'camera' | 'curve' | 'texture' | 'text'

export const PORT_TYPES: readonly PortType[] = ['image', 'scene', 'camera', 'curve', 'texture', 'text']
export const PORT_COLOR: Record<PortType, string> = {
  image: '#d4b13a',
  scene: '#3fb5a3',
  camera: '#a07ee0',
  curve: '#e0607e',
  texture: '#e08a3c',
  text: '#8fbf4a'
}
export const PORT_LABEL: Record<PortType, string> = { image: '图像', scene: '3D 场景', camera: '摄像机', curve: '曲线', texture: '纹理', text: '文字' }

export type NodeCategory = 'input' | '3d' | 'curve' | 'model' | 'character' | 'light' | 'camera' | 'render' | '2d' | 'output' | 'group'

export const CATEGORIES: ReadonlyArray<{ id: NodeCategory; label: string; color: string }> = [
  { id: 'input', label: '输入', color: '#3d9a5c' },
  { id: '3d', label: '3D', color: '#c27a2c' },
  { id: 'curve', label: '曲线', color: '#c2507a' },
  { id: 'model', label: '模型 / 纹理', color: '#a8794e' },
  { id: 'character', label: '角色', color: '#e8892b' },
  { id: 'light', label: '灯光 / 环境', color: '#c9a63a' },
  { id: 'camera', label: '摄像机', color: '#7d5fc9' },
  { id: 'render', label: '渲染', color: '#3d7fe0' },
  { id: '2d', label: '2D', color: '#3aa6b9' },
  { id: 'output', label: '输出', color: '#6d727a' },
  { id: 'group', label: '节点组', color: '#5d8f96' }
]

export function categoryColor(category: NodeCategory): string {
  return CATEGORIES.find((item) => item.id === category)?.color ?? '#6d727a'
}

export type PortDef = { id: string; label: string; type: PortType }

export type SizeCtx = { width: number; height: number }

type ParamBase = {
  key: string
  label: string
  /** 属性面板里的分组（「变换」「外观」…） */
  group: string
  /** 只在某些情况下显示（摄像机「自由旋转」时才有旋转、「对准目标点」时才有目标点） */
  visible?: (node: Scene3dNode) => boolean
}

export type NumberParam = ParamBase & {
  kind: 'number'
  unit?: string
  /** 拖动时每像素改多少 */
  step: number
  min?: number
  max?: number
  /** 写进工程时保留几位小数 */
  decimals: number
  default: number | ((node: Scene3dNode, size: SizeCtx, frame: number) => number)
  /** 不能打关键帧（跟踪设置、视口显示这类不随时间变的） */
  noKeys?: boolean
  /**
   * 界面上显示的是存的值取反（按 Blender 轴向显示的 Y = 存的 Z 取反，见 vec3）。
   * default 是存的值；这种参数不设 min / max（拖动、输入时按显示的值夹）
   */
  flip?: boolean
}
export type BoolParam = ParamBase & { kind: 'bool'; default: boolean }
export type SelectParam = ParamBase & {
  kind: 'select'
  options: ReadonlyArray<{ value: string; label: string }>
  default: string
}
/** 素材输入接的是子时间线里的哪一层 */
export type TrackParam = ParamBase & { kind: 'track' }
/** 颜色（#rrggbb）；默认值可以跟着节点别的参数变（水果角色的果皮颜色跟着选的水果） */
export type ColorParam = ParamBase & { kind: 'color'; default: string | ((node: Scene3dNode) => string) }
/** 多行文字 */
export type TextParam = ParamBase & { kind: 'text'; default: string }
/** 字体：内置字体（kb:xxx）或系统字体档位 */
export type FontParam = ParamBase & { kind: 'font'; default: string }
/** 本机的一个文件（模型、纹理图片）：存绝对路径，属性面板里点「选择…」挑 */
export type FileParam = ParamBase & {
  kind: 'file'
  default: string
  /** 选文件对话框的标题和筛选 */
  title: string
  filters: ReadonlyArray<{ name: string; extensions: string[] }>
  /** model = 模型文件（读进来列部件；.blend 先转换）；image = 图片 */
  role: 'model' | 'image'
}
/** 模型文件里的哪一块（下拉列出 fileKey 那个参数指的模型里的部件） */
export type ModelPartParam = ParamBase & { kind: 'modelPart'; fileKey: string }
/** 模型文件自带的第几张图（下拉列出 fileKey 那个参数指的模型里的贴图） */
export type ModelTextureParam = ParamBase & { kind: 'modelTexture'; fileKey: string }
export type ParamDef =
  | NumberParam
  | BoolParam
  | SelectParam
  | TrackParam
  | ColorParam
  | TextParam
  | FontParam
  | FileParam
  | ModelPartParam
  | ModelTextureParam

/** 添加菜单里同一种节点的几个现成样子（曲线：直线、圆环…），选了就带着这些参数加进来 */
export type NodeVariant = { id: string; label: string; desc: string; params: Record<string, Scene3dParam> }

export type NodeDef = {
  type: string
  label: string
  category: NodeCategory
  /** 添加菜单里那一句说明 */
  desc: string
  inputs: PortDef[]
  outputs: PortDef[]
  /** 输入能接很多条（合并3D）：插口名 in1、in2…，接上一个就多出一个空的（固定的输入口排在前面） */
  multiInput?: PortType
  /** 添加菜单里不列这个节点本身，列这几个样子 */
  variants?: NodeVariant[]
  params: ParamDef[]
  /** 整张图里只能有一个（输出） */
  unique?: boolean
  /** 属性面板里的补充说明 */
  note?: string
  /** 不在添加菜单里列（节点组：选中几个节点按 Ctrl+G 建） */
  hidden?: boolean
}

const MM = { unit: 'mm', step: 1, decimals: 1 } as const
const PX = { unit: 'px', step: 0.5, decimals: 1 } as const
const DEG = { unit: '°', step: 0.5, decimals: 2 } as const
const PCT = { unit: '%', step: 0.5, decimals: 1 } as const

/** AI 抠像 / 自定义抠像共用的边缘、查看参数（遮罩本身在属性面板的按钮里抠 / 选，不是参数） */
function matteEdgeParams(D: { choke: number; soften: number; invert: boolean; view: string }): ParamDef[] {
  return [
    { kind: 'number', key: 'choke', label: '收缩 / 扩展', group: '边缘', ...PCT, min: -100, max: 100, default: D.choke },
    { kind: 'number', key: 'soften', label: '羽化', group: '边缘', ...PX, min: 0, max: 200, default: D.soften },
    { kind: 'bool', key: 'invert', label: '反转（留背景）', group: '遮罩', default: D.invert },
    {
      kind: 'select',
      key: 'view',
      label: '显示',
      group: '查看',
      options: [
        { value: 'image', label: '抠好的画面' },
        { value: 'matte', label: '只看遮罩（白 = 留下）' }
      ],
      default: D.view
    }
  ]
}

const planarApplyOf = (node: Scene3dNode): string => strOf(node, 'apply', PLANAR_TRACK_DEFAULTS.apply)
const planarPins = (node: Scene3dNode): boolean => planarApplyOf(node) === 'over' || planarApplyOf(node) === 'pin'
const planarApplyIs =
  (apply: string) =>
    (node: Scene3dNode): boolean =>
      planarApplyOf(node) === apply

const isFree = (node: Scene3dNode): boolean => cameraModeOf(node) === 'free'
const notOrbit = (node: Scene3dNode): boolean => cameraModeOf(node) !== 'orbit'
const hasTarget = (node: Scene3dNode): boolean => cameraModeOf(node) !== 'free'
const isOrbit = (node: Scene3dNode): boolean => cameraModeOf(node) === 'orbit'
const dofOn = (node: Scene3dNode): boolean => boolOf(node, 'dof', false)
const focalKnown = (node: Scene3dNode): boolean => strOf(node, 'focalMode', CAMERA_TRACK_DEFAULTS.focalMode) === 'known'
const builtinSolver = (node: Scene3dNode): boolean => strOf(node, 'solver', CAMERA_TRACK_DEFAULTS.solver) === 'builtin'
const colmapSolver = (node: Scene3dNode): boolean => !builtinSolver(node)
const trackDofOn = (node: Scene3dNode): boolean => boolOf(node, 'dof', CAMERA_TRACK_DEFAULTS.dof)
const smoothOn = (node: Scene3dNode): boolean => boolOf(node, 'smooth', CAMERA_TRACK_DEFAULTS.smooth)
const cleanOn = (node: Scene3dNode): boolean => boolOf(node, 'cleanPoints', CAMERA_TRACK_DEFAULTS.cleanPoints)
const rotoOn = (node: Scene3dNode): boolean => boolOf(node, 'rotoMask', CAMERA_TRACK_DEFAULTS.rotoMask)
/**
 * 变焦：COLMAP 每帧单独一个相机，内置跟踪器只在原地摇（只转不移）时每帧解焦距；
 * 已知焦距和变焦互斥，变焦开着时不露「镜头焦距」
 */
const zoomOn = (node: Scene3dNode): boolean => boolOf(node, 'zoom', CAMERA_TRACK_DEFAULTS.zoom)
/** 跟踪数据里有每帧焦距（变焦跟出来的）：平滑焦距才有意义 */
const smoothFocalShown = (node: Scene3dNode): boolean => smoothOn(node) && Boolean(decodeCameraTrack(strOf(node, 'solve', ''))?.focals)

/** 摄像机跟踪的对焦距离默认值：默认摄像机距离（参考帧上点的中位深度缩放到的那个距离，和 evaluate.ts 一样） */
function trackFocusDefault(node: Scene3dNode, size: SizeCtx): number {
  const data = decodeCameraTrack(strOf(node, 'solve', ''))
  return defaultCameraDistance(size.width, data ? data.focalMm : DEFAULT_FOCAL_MM)
}
const pointsOn = (node: Scene3dNode): boolean => boolOf(node, 'showPoints', CAMERA_TRACK_DEFAULTS.showPoints)
const shadowOn = (node: Scene3dNode): boolean => boolOf(node, 'shadow', false)
const gradientOn = (node: Scene3dNode): boolean => strOf(node, 'mode', SOLID_DEFAULTS.mode) !== 'solid'
const linearOn = (node: Scene3dNode): boolean => strOf(node, 'mode', SOLID_DEFAULTS.mode) === 'linear'
const systemFont = (node: Scene3dNode): boolean => !strOf(node, 'font', TEXT_DEFAULTS.font).startsWith('kb:')
const layoutOf = (node: Scene3dNode): string => strOf(node, 'layout', REPLICATOR_DEFAULTS.layout)
const isGrid = (node: Scene3dNode): boolean => layoutOf(node) === 'grid'
const isCircle = (node: Scene3dNode): boolean => layoutOf(node) === 'circle'
const notGrid = (node: Scene3dNode): boolean => !isGrid(node)
const notCircle = (node: Scene3dNode): boolean => !isCircle(node)

/** 曲线节点现在是什么形状（不认识的按默认，和 evaluate.ts 的 curveSpecAt 一样） */
export function curveShapeOf(node: Scene3dNode | undefined): CurveShape {
  const raw = strOf(node, 'shape', CURVE_DEFAULTS.shape)
  return (CURVE_SHAPE_IDS as readonly string[]).includes(raw) ? (raw as CurveShape) : CURVE_DEFAULTS.shape
}
const shapeIs =
  (...shapes: CurveShape[]) =>
    (node: Scene3dNode): boolean =>
      shapes.includes(curveShapeOf(node))
const curveSized = (node: Scene3dNode, size: SizeCtx): ReturnType<typeof curveDefaults> => curveDefaults(curveShapeOf(node), size)
/** 纵向半径、螺旋终点半径不写就跟着半径走 */
const followRadius = (node: Scene3dNode, size: SizeCtx, frame: number): number => numAt(node, 'radius', frame, curveSized(node, size).radius)
const curveCornered = (node: Scene3dNode): boolean =>
  shapeIs('polygon', 'rect')(node) || (curveShapeOf(node) === 'free' && !boolOf(node, 'smooth', CURVE_DEFAULTS.smooth))

export const CURVE_SHAPE_OPTIONS: ReadonlyArray<{ value: CurveShape; label: string }> = [
  { value: 'line', label: '直线' },
  { value: 'arc', label: '圆弧' },
  { value: 'circle', label: '圆环' },
  { value: 'spiral', label: '螺旋' },
  { value: 'wave', label: '波浪' },
  { value: 'polygon', label: '多边形' },
  { value: 'rect', label: '矩形' },
  { value: 'free', label: '自由曲线' }
]

const distributeIs =
  (mode: string) =>
    (node: Scene3dNode): boolean =>
      strOf(node, 'distribute', CURVE_INSTANCE_DEFAULTS.distribute) === mode
const curveAligned = (node: Scene3dNode): boolean => strOf(node, 'align', CURVE_INSTANCE_DEFAULTS.align) !== 'none'
const curveBendOn = (node: Scene3dNode): boolean => curveAligned(node) && boolOf(node, 'bend', CURVE_INSTANCE_DEFAULTS.bend)

function focalAt(node: Scene3dNode, frame: number): number {
  return Math.max(1, numAt(node, 'focal', frame, DEFAULT_FOCAL_MM))
}

/** 摄像机没写位置 Z 时的默认距离：z=0 的平面正好铺满画面（和 evaluate.ts 一样） */
function cameraZ(node: Scene3dNode, size: SizeCtx, frame: number): number {
  return defaultCameraDistance(size.width, focalAt(node, frame))
}

/** 对焦距离的默认值：摄像机到目标点（对准 / 环绕）或到 z=0 平面（自由）的距离（和 evaluate.ts 一样） */
function focusDefault(node: Scene3dNode, size: SizeCtx, frame: number): number {
  const mode = cameraModeOf(node)
  if (mode === 'orbit') return Math.max(1, numAt(node, 'orbitRadius', frame, cameraZ(node, size, frame)))
  const z = numAt(node, 'positionZ', frame, cameraZ(node, size, frame))
  if (mode === 'free') return Math.max(1, z)
  const dx = numAt(node, 'positionX', frame, 0) - numAt(node, 'targetX', frame, 0)
  const dy = numAt(node, 'positionY', frame, 0) - numAt(node, 'targetY', frame, 0)
  const dz = z - numAt(node, 'targetZ', frame, 0)
  return Math.max(1, Math.hypot(dx, dy, dz))
}

/**
 * 界面上的轴（和 Blender 一样：X 往右、Y 往画面里、Z 朝上）↔ 工程里存的轴（three.js：X 往右、Y 朝上、Z 朝着看的人；
 * 渲染、摄像机跟踪、视口全按存的算）：显示的 X = 存的 X，显示的 Y = 存的 Z 取反，显示的 Z = 存的 Y。
 * 旋转按同一个换法（存的是 YXZ 欧拉角，换过来正好是 Blender 的「YXZ 欧拉」旋转模式）。只换显示，工程里的数不动
 */
const SHOWN_AXES = [
  { shown: 'X', stored: 'X', flip: false },
  { shown: 'Y', stored: 'Z', flip: true },
  { shown: 'Z', stored: 'Y', flip: false }
] as const

/** 一组 X / Y / Z 参数，按界面上的轴排（X、Y、Z），每个记着存在哪个键上 */
function vec3(prefix: string, label: string, group: string, extra: Partial<NumberParam> = {}): NumberParam[] {
  return SHOWN_AXES.map(({ shown, stored, flip }) => ({
    kind: 'number',
    key: `${prefix}${stored}`,
    label: `${label} ${shown}`,
    group,
    ...MM,
    default: 0,
    ...extra,
    ...(flip ? { flip: true } : {})
  })) as NumberParam[]
}

/** 位置 / 旋转 / 等比缩放（平面、变换3D、复制器的整体都一样，视口的操纵器和 G / R / S 改的就是它们） */
function transformParams(group: string, scaleLabel = '缩放'): ParamDef[] {
  return [
    ...vec3('position', '位置', group),
    ...vec3('rotation', '旋转', group, DEG),
    { kind: 'number', key: 'scale', label: scaleLabel, group, unit: '%', step: 0.5, min: 0, decimals: 2, default: 100 }
  ]
}

const followOn = (node: Scene3dNode): boolean => boolOf(node, 'followCamera', PLANE_DEFAULTS.followCamera)

/** 平面「跟随摄像机」时这些参数不起作用：藏起来（原来就有显示条件的，两个条件都要满足） */
function unlessFollow(params: ParamDef[]): ParamDef[] {
  return params.map((param) => {
    const own = param.visible
    return { ...param, visible: own ? (node: Scene3dNode) => !followOn(node) && own(node) : (node: Scene3dNode) => !followOn(node) }
  })
}

/** 平面和复制器共用的卡片参数：圆角、卡片投影 */
function cardParams(group: string): ParamDef[] {
  const S = SHADOW_DEFAULTS
  return [
    { kind: 'number', key: 'cornerRadius', label: '圆角', group, ...PX, min: 0, default: PLANE_DEFAULTS.radius },
    { kind: 'bool', key: 'shadow', label: '卡片投影', group: '卡片投影', default: false },
    { kind: 'color', key: 'shadowColor', label: '颜色', group: '卡片投影', default: S.color, visible: shadowOn },
    { kind: 'number', key: 'shadowOpacity', label: '不透明度', group: '卡片投影', ...PCT, min: 0, max: 100, default: S.opacity, visible: shadowOn },
    { kind: 'number', key: 'shadowBlur', label: '柔和度', group: '卡片投影', ...PX, min: 0, max: 400, default: S.blur, visible: shadowOn },
    { kind: 'number', key: 'shadowOffsetX', label: '偏移 X', group: '卡片投影', ...PX, default: S.offsetX, visible: shadowOn },
    { kind: 'number', key: 'shadowOffsetY', label: '偏移 Y', group: '卡片投影', ...PX, default: S.offsetY, visible: shadowOn },
    { kind: 'number', key: 'shadowDistance', label: '离卡片', group: '卡片投影', ...MM, min: 0, default: S.distance, visible: shadowOn }
  ]
}

// ── 遮罩形状（2D 遮罩、平面分割共用） ──

export const MASK_SHAPE_OPTIONS: ReadonlyArray<{ value: MaskShapeKind; label: string }> = [
  { value: 'rect', label: '矩形' },
  { value: 'ellipse', label: '椭圆' },
  { value: 'polygon', label: '多边形' },
  { value: 'star', label: '星形' },
  { value: 'heart', label: '心形' },
  { value: 'path', label: '自定义（钢笔）' }
]

const maskIs =
  (...kinds: MaskShapeKind[]) =>
    (node: Scene3dNode): boolean =>
      kinds.includes(maskShapeKindOf(node))
const maskPreset = (node: Scene3dNode): boolean => maskShapeKindOf(node) !== 'path'
const splitKeep = (node: Scene3dNode): string => strOf(node, 'keep', PLANE_SPLIT_DEFAULTS.keep)
const keepsInside = (node: Scene3dNode): boolean => splitKeep(node) !== 'outside'
const keepsOutside = (node: Scene3dNode): boolean => splitKeep(node) !== 'inside'
const wrapProjects = (node: Scene3dNode): boolean => strOf(node, 'mode', WRAP_DEFAULTS.mode) !== 'nearest'

/** 遮罩形状的参数：2D 遮罩、平面分割同一套键（属性面板、视口里的钢笔工具改的都是它们，钢笔的点存在 path 里） */
function maskShapeParams(): ParamDef[] {
  const D = MASK_SHAPE_DEFAULTS
  return [
    { kind: 'select', key: 'shape', label: '形状', group: '形状', options: MASK_SHAPE_OPTIONS, default: D.shape },
    { kind: 'number', key: 'sides', label: '边数', group: '形状', step: 0.05, min: 3, max: 64, decimals: 0, default: D.sides, visible: maskIs('polygon') },
    { kind: 'number', key: 'corners', label: '角数', group: '形状', step: 0.05, min: 3, max: 64, decimals: 0, default: D.corners, visible: maskIs('star') },
    { kind: 'number', key: 'inner', label: '内径', group: '形状', ...PCT, min: 1, max: 100, default: D.inner, visible: maskIs('star') },
    { kind: 'number', key: 'round', label: '圆角', group: '形状', ...PX, min: 0, default: D.round, visible: maskIs('rect') },
    { kind: 'number', key: 'centerX', label: '中心 X', group: '位置', ...PX, default: D.centerX },
    { kind: 'number', key: 'centerY', label: '中心 Y', group: '位置', ...PX, default: D.centerY },
    { kind: 'number', key: 'width', label: '宽', group: '位置', ...PX, min: 0, default: (_node, size) => maskDefaultSize(size), visible: maskPreset },
    { kind: 'number', key: 'height', label: '高', group: '位置', ...PX, min: 0, default: (_node, size) => maskDefaultSize(size), visible: maskPreset },
    { kind: 'number', key: 'scale', label: '缩放', group: '位置', unit: '%', step: 0.5, min: 0, decimals: 2, default: D.scale, visible: maskIs('path') },
    { kind: 'number', key: 'rotation', label: '旋转', group: '位置', ...DEG, default: D.rotation },
    { kind: 'number', key: 'feather', label: '羽化', group: '边缘', ...PX, min: 0, max: 1000, default: D.feather },
    { kind: 'number', key: 'expand', label: '扩展', group: '边缘', ...PX, min: -2000, max: 2000, default: D.expand }
  ]
}

/** 平面分割切出来的一块：位移 / 旋转（平面自己的方向，按 Blender 的轴显示）、缩放、不透明度 */
function pieceParams(side: 'in' | 'out', group: string, visible: (node: Scene3dNode) => boolean): ParamDef[] {
  return [
    ...vec3(`${side}Position`, '位移', group, { visible }),
    ...vec3(`${side}Rotation`, '旋转', group, { ...DEG, visible }),
    { kind: 'number', key: `${side}Scale`, label: '缩放', group, unit: '%', step: 0.5, min: 0, decimals: 2, default: 100, visible },
    { kind: 'number', key: `${side}Opacity`, label: '不透明度', group, ...PCT, min: 0, max: 100, default: 100, visible }
  ]
}

/** 按轴缩放（%）：界面上的 X / Y / Z（Blender 的轴）存在 scaleX / scaleZ / scaleY 上，不取反 */
function scale3Params(group: string): NumberParam[] {
  return SHOWN_AXES.map(({ shown, stored }) => ({
    kind: 'number',
    key: `scale${stored}`,
    label: `缩放 ${shown}`,
    group,
    unit: '%',
    step: 0.5,
    decimals: 2,
    default: 100
  })) as NumberParam[]
}

/** 模型、空物体：位置 / 旋转 / 整体缩放 + 按轴缩放 */
function objectTransformParams(group: string): ParamDef[] {
  return [
    ...vec3('position', '位置', group),
    ...vec3('rotation', '旋转', group, DEG),
    { kind: 'number', key: 'scale', label: '整体缩放', group, unit: '%', step: 0.5, min: 0, decimals: 2, default: 100 },
    ...scale3Params(group)
  ]
}

export const MODEL_FILE_FILTERS = [{ name: '3D 模型（glTF / Blender / FBX / OBJ）', extensions: ['glb', 'gltf', 'blend', 'fbx', 'obj'] }]
export const IMAGE_FILE_FILTERS = [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'tif', 'tiff', 'avif'] }]

const alphaMasked = (node: Scene3dNode): boolean => strOf(node, 'alphaMode', MODEL_DEFAULTS.alphaMode) === 'mask'
const textureFromFile = (node: Scene3dNode): boolean => strOf(node, 'source', TEXTURE_DEFAULTS.source) !== 'model'
const textureFromModel = (node: Scene3dNode): boolean => !textureFromFile(node)

type LightKindName = ReturnType<typeof lightKindOf>
const lightIs =
  (...kinds: LightKindName[]) =>
    (node: Scene3dNode): boolean =>
      kinds.includes(lightKindOf(node))
const lightPlaced = (node: Scene3dNode): boolean => !lightIs('ambient', 'hemisphere')(node)
const lightAimed = lightIs('spot', 'sun', 'area')
const lightShadowed = lightIs('point', 'spot', 'sun')
const lightShadowOn = (node: Scene3dNode): boolean => lightShadowed(node) && boolOf(node, 'castShadow', LIGHT_DEFAULTS.castShadow)

const atmo = <K extends keyof typeof ATMOSPHERE_DEFAULTS>(key: K): (typeof ATMOSPHERE_DEFAULTS)[K] => ATMOSPHERE_DEFAULTS[key]
const skyOn = (node: Scene3dNode): boolean => boolOf(node, 'sky', atmo('sky'))
const sunLightOn = (node: Scene3dNode): boolean => boolOf(node, 'sunLight', atmo('sunLight'))
const sunColorManual = (node: Scene3dNode): boolean => !boolOf(node, 'sunColorAuto', atmo('sunColorAuto'))
const sunDiskOn = (node: Scene3dNode): boolean => skyOn(node) && boolOf(node, 'sunDisk', atmo('sunDisk'))
const envOn = (node: Scene3dNode): boolean => boolOf(node, 'envLight', atmo('envLight'))
const starsOn = (node: Scene3dNode): boolean => skyOn(node) && boolOf(node, 'stars', atmo('stars'))
const fogOn = (node: Scene3dNode): boolean => boolOf(node, 'fog', atmo('fog'))
const fogColorManual = (node: Scene3dNode): boolean => fogOn(node) && !boolOf(node, 'fogColorAuto', atmo('fogColorAuto'))
const precipOn = (node: Scene3dNode): boolean => strOf(node, 'precipitation', atmo('precipitation')) !== 'none'

/** 水果角色：加进来时站在画面中间偏下（原点在脚底） */
export const isXiaoju = (node: Scene3dNode): boolean => node.type === 'rig' && strOf(node, 'file', '').trim() === XIAOJU_FILE
const legacyRig = (node: Scene3dNode): boolean => !isXiaoju(node)
const CHARACTER_STAND_Y = -280
const characterHops = (node: Scene3dNode): boolean => characterHopOf(node) !== 'off'
const BALL = CHARACTER_DEFAULTS.ball
const glassesBall = (node: Scene3dNode): boolean => characterFruitOf(node) === 'glassesBall'
const roundCharacter = (node: Scene3dNode): boolean => glassesBall(node) || isReactionBall(characterFruitOf(node))
const markedCharacter = (node: Scene3dNode): boolean => ['surprisedBall', 'angryBall'].includes(characterFruitOf(node))
const visibleMark = (node: Scene3dNode): boolean => markedCharacter(node) && boolOf(node, 'reactionMark', true)
const visibleEyes = (node: Scene3dNode): boolean => {
  const fruit = characterFruitOf(node)
  if (!isReactionBall(fruit)) return true
  const open = node.params?.eyeOpen
  if (open !== undefined) return typeof open !== 'number' || open > 0
  return REACTION_LOOKS[fruit].eyeOpen > 0 || CHARACTER_EMOTIONS.some(({ key }) => {
    const value = node.params?.[key]
    return isAnimated(value) ? value.keys.some(k => k.value > 0) : typeof value === 'number' && value > 0
  })
}
const wearingGlasses = (node: Scene3dNode): boolean => glassesBall(node) && boolOf(node, 'glasses', BALL.glasses)
const characterHands = (node: Scene3dNode): boolean => !roundCharacter(node) || boolOf(node, 'ballHands', BALL.hands)
const characterGestures = (node: Scene3dNode): boolean => characterHands(node) && characterUsesGestures(node)
const ONE_HAND_GESTURES = ['wave', 'point', 'think'] as const
const characterOneHand = (node: Scene3dNode): boolean => characterHands(node) && ONE_HAND_GESTURES.some((g) => characterHasGesture(node, g))
const characterTyping = (node: Scene3dNode): boolean => characterHands(node) && characterHasGesture(node, 'type')
const studioOf = <K extends keyof typeof STUDIO_DEFAULTS>(key: K): (typeof STUDIO_DEFAULTS)[K] => STUDIO_DEFAULTS[key]
const studioBackdrop = (node: Scene3dNode): boolean => strOf(node, 'backdrop', studioOf('backdrop')) !== 'none'
const studioShadow = (node: Scene3dNode): boolean => boolOf(node, 'floorShadow', studioOf('floorShadow'))
const studioKey = (node: Scene3dNode): boolean => boolOf(node, 'keyLight', studioOf('keyLight'))
const characterLeaf = (node: Scene3dNode): boolean => !roundCharacter(node) && boolOf(node, 'leaf', CHARACTER_DEFAULTS.leaf)
const characterDefault = (key: 'smile' | 'eyeOpen' | 'lookX' | 'blush' | 'mouthOpen' | 'smirk' | 'winkAmount') =>
  (node: Scene3dNode, _size: SizeCtx, frame: number): number => characterFaceDefaults(node, frame)[key]
const characterPct = (key: string, label: string, group: string, min: number, max: number, fallback: NumberParam['default'], extra: Partial<NumberParam> = {}): NumberParam => ({
  kind: 'number',
  key,
  label,
  group,
  ...PCT,
  min,
  max,
  default: fallback,
  ...extra
})

/** 卡通渲染（三渲二）：模型 / 骨骼角色节点上单独改的几项（不改 = 跟着渲染3D 的设置） */
function toonNodeParams(group: string): ParamDef[] {
  return [
    {
      kind: 'select',
      key: 'shading',
      label: '着色方式',
      group,
      options: [
        { value: 'auto', label: '跟随渲染3D（风格选「卡通」就是卡通）' },
        { value: 'toon', label: '卡通（三渲二）' },
        { value: 'standard', label: '标准（PBR）' }
      ],
      default: MODEL_DEFAULTS.shading
    },
    { kind: 'number', key: 'outline', label: '描边粗细（-1 = 跟随渲染3D）', group, unit: 'px', step: 0.05, min: -1, max: 40, decimals: 1, default: MODEL_DEFAULTS.outline },
    { kind: 'color', key: 'outlineColor', label: '描边颜色（不改 = 跟随渲染3D）', group, default: RENDER3D_DEFAULTS.toonOutlineColor },
    {
      kind: 'select',
      key: 'autoColor',
      label: '白模自动上色',
      group,
      options: [
        { value: 'auto', label: '跟随渲染3D' },
        { value: 'on', label: '按名字配色（草、木、屋顶、皮肤、水…）' },
        { value: 'off', label: '用模型自己的颜色' }
      ],
      default: MODEL_DEFAULTS.autoColor
    }
  ]
}
const toonStyle = (node: Scene3dNode): boolean => strOf(node, 'style', RENDER3D_DEFAULTS.style) === 'toon'
const toonSkyOn = (node: Scene3dNode): boolean => toonStyle(node) && node.params?.toonSky === true

const WEIGHTS = [
  { value: '300', label: '细' },
  { value: '400', label: '常规' },
  { value: '500', label: '中等' },
  { value: '700', label: '粗' },
  { value: '900', label: '特粗' }
] as const

const geoNumber = (key: string, label: string, group: string, value: number, min: number, max: number, step = 1, decimals = 1, unit = ''): NumberParam =>
  ({ kind: 'number', key, label, group, default: value, min, max, step, decimals, unit })
const geoPoint = [
  geoNumber('lon','经度','地理坐标',GEO.lon,-180,180,.00001,7,'°'),
  geoNumber('lat','纬度','地理坐标',GEO.lat,-80,80,.00001,7,'°')
]
export const NODE_DEFS: readonly NodeDef[] = [
  {
    type: 'geoAtlas', label: '多尺度地图', category: '3d', desc: '从区域地图连续推到俯视 3D 沙盘',
    inputs: [], multiInput: 'scene', outputs: [{id:'scene',label:'3D 场景',type:'scene'}],
    params: [
      geoNumber('span','横向范围','镜头',GEO.span,100,100000,10,1,'米'),
      geoNumber('tilt','倾斜','镜头',0,0,55,.2,1,'°'), geoNumber('bearing','地图旋转','镜头',0,-360,360,.2,1,'°'),
      ...geoPoint,
      ...(['title','period','note','font'] as const).map((key,i) => ({kind:'text' as const,key,label:['地点标题','年代','说明','字体名称'][i],group:'题注',default:GEO[key]})),
      { kind:'bool',key:'hud',label:'标题与比例尺',group:'题注',default:true },
      { kind:'bool',key:'labels',label:'自动地名',group:'题注',default:true },
      geoNumber('labelSize','标注字号','题注',100,50,180,1,0,'%'),
      ...(['land','water','green','accent'] as const).map((key,i) => ({kind:'color' as const,key,label:['陆地','水域','植被','强调色'][i],group:'地图',default:GEO[key]})),
      { kind:'bool',key:'cleanNear',label:'沙盘近景淡出道路与楼房',group:'地图',default:GEO.cleanNear },
      geoNumber('shadow','模型投影','地图',GEO.shadow,0,180,1,0,'%'),
      geoNumber('texture','地表纹理','地图',GEO.texture,0,180,1,0,'%'),
      geoNumber('road','道路线宽','地图',100,0,300,1,0,'%'), geoNumber('building','建筑高度','地图',100,0,300,1,0,'%')
    ],
    note:'地图节点加载镜头所需的区域。只接地图模型，缩放按米打关键帧。跨出已下载区域时重新生成。'
  },
  {
    type:'geoMarker', label:'地图模型', category:'model', desc:'按经纬度放置角色、道具和地标，接入多尺度地图',
    inputs:[], outputs:[{id:'scene',label:'地图对象',type:'scene'}],
    params:[
      { kind:'select', key:'kind', label:'造型', group:'外观', default:'olive', options:ATLAS_MODELS.map(([value,label])=>({value,label})) },
      { kind:'color', key:'color', label:'标识色', group:'外观', default:'#427593' },
      { kind:'text', key:'text', label:'标注', group:'外观', default:'' },
      geoNumber('size','模型大小','外观',100,10,500,1,0,'%'),
      geoNumber('bearing','朝向','外观',0,-360,360,.5,1,'°'), ...geoPoint,
      geoNumber('lift','离地高度','地理坐标',0,0,1000,.1,2,'米'),
      geoNumber('minWidth','最小横向范围','可见范围',100,100,100000,10,0,'米'),
      geoNumber('maxWidth','最大横向范围','可见范围',100000,100,100000,10,0,'米')
    ],
    note:'接到多尺度地图的输入口。经纬度可以打关键帧，地图拉远后人物自动简化为小球。'
  },
  {
    type: 'input',
    label: '素材输入',
    category: 'input',
    desc: '子时间线里的一层画面，带着它上面的效果',
    inputs: [],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    params: [
      { kind: 'track', key: 'trackId', label: '画面层', group: '来源' },
      {
        kind: 'select',
        key: 'fit',
        label: '画面范围',
        group: '来源',
        options: [
          { value: 'comp', label: '整幅画面' },
          { value: 'media', label: '只要素材本身' }
        ],
        default: 'comp'
      }
    ],
    note:
      '从左边素材库拖进视口或节点区会自动建好这一层；要细剪这一层，在时间线上右键这个 3D合成片段 →「打开内部时间线」。' +
      '「只要素材本身」：视频 / 图片不铺满画面时，平面只有素材那么大（圆角、投影贴着素材的边）；片段上加了缩放、移动类效果时，超出原框的部分会被裁掉'
  },
  {
    type: 'text',
    label: '文字',
    category: 'input',
    desc: '一段文字出成图：字体、颜色、描边；文字口接「文字拆分」一个字一个字拆开',
    inputs: [],
    outputs: [
      { id: 'image', label: '图像', type: 'image' },
      { id: 'text', label: '文字', type: 'text' }
    ],
    params: [
      { kind: 'text', key: 'text', label: '文字', group: '内容', default: TEXT_DEFAULTS.text },
      { kind: 'font', key: 'font', label: '字体', group: '字体', default: TEXT_DEFAULTS.font },
      { kind: 'number', key: 'size', label: '字号', group: '字体', ...PX, min: 1, max: 2000, default: TEXT_DEFAULTS.size },
      { kind: 'select', key: 'weight', label: '粗细', group: '字体', options: WEIGHTS, default: String(TEXT_DEFAULTS.weight), visible: systemFont },
      { kind: 'color', key: 'color', label: '颜色', group: '字体', default: TEXT_DEFAULTS.color },
      {
        kind: 'select',
        key: 'align',
        label: '对齐',
        group: '排版',
        options: [
          { value: 'left', label: '左对齐' },
          { value: 'center', label: '居中' },
          { value: 'right', label: '右对齐' }
        ],
        default: TEXT_DEFAULTS.align
      },
      { kind: 'number', key: 'lineHeight', label: '行距（倍）', group: '排版', step: 0.01, min: 0.5, max: 5, decimals: 2, default: TEXT_DEFAULTS.lineHeight },
      { kind: 'number', key: 'letterSpacing', label: '字距', group: '排版', unit: 'px', step: 0.25, min: -200, max: 1000, decimals: 1, default: TEXT_DEFAULTS.letterSpacing },
      { kind: 'number', key: 'strokeWidth', label: '描边粗细', group: '描边', unit: 'px', step: 0.25, min: 0, max: 200, decimals: 1, default: TEXT_DEFAULTS.strokeWidth },
      { kind: 'color', key: 'strokeColor', label: '描边颜色', group: '描边', default: TEXT_DEFAULTS.strokeColor }
    ],
    note:
      '出的图刚好包住文字，接到平面上平面就这么大。内置字体随软件带，换台电脑也一样；系统字体档位跟着本机装的字体走。' +
      '「文字」口（绿色）接到「文字拆分」：一个字（或一个词、一行）一个输出口，每个口都是一张贴着这个字的平面，能分别接到曲线实例上'
  },
  {
    type: 'schoolBoard',
    label: '课堂手绘黑板',
    category: 'input',
    desc: '粉笔笔迹跟随进度。课堂工具把老师和粉笔手的轨迹与这里的进度一起生成。',
    inputs: [],
    outputs: [{id:'image',label:'板面',type:'image'}],
    params: [
      {kind:'select',key:'lesson',label:'板书',group:'内容',default:'a',options:[{value:'a',label:'两个苹果学加法'},{value:'r',label:'人字的由来'}]},
      {kind:'number',key:'progress',label:'手绘进度',group:'动画',...PCT,min:0,max:100,default:45},
      ...(['paper','ink','secondary','accent'] as const).map((key,i)=>({
        kind:'color' as const,key,label:['底色','粉笔','标记','重点'][i],group:'配色',default:['#12453f','#fffbe9','#87edce','#ffe074'][i]
      }))
    ]
  },
  {
    type: 'scienceBoard',
    label: '科普演示屏',
    category: 'input',
    desc: '黑框眼镜球风格 1 的动态演示，进度可以打关键帧。可接在平面或图层上。',
    inputs: [],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    params: [
      { kind: 'select', key: 'demo', label: '演示', group: '内容', default: SCIENCE_DEFAULTS.demo,
        options: SCIENCE_DEMOS.map(m => ({ value: m.id, label: m.label })) },
      ...(['title', 'left', 'right', 'font'] as const).map((key, i) => ({
        kind: 'text' as const, key, label: ['标题', '左标注', '右标注', '字体名称'][i], group: '内容', default: SCIENCE_DEFAULTS[key]
      })),
      { kind: 'number', key: 'distance', label: '单程光年', group: '内容', min: 1, max: 999, step: 1, decimals: 0, default: 10, visible: n => strOf(n, 'demo', '') === 'signal' },
      { kind: 'text', key: 'unit', label: '计时单位', group: '内容', default: '年', visible: n => strOf(n, 'demo', '') === 'signal' },
      { kind: 'number', key: 'progress', label: '演示进度', group: '动画', ...PCT, min: 0, max: 100, default: SCIENCE_DEFAULTS.progress },
      ...(['scale','fontScale','weight','density','glow'] as const).map((key, i) => ({
        kind: 'number' as const, key, label: ['图形大小','字号','线条粗细','星点密度','光晕亮度'][i], group: '外观',
        ...PCT, min: [30,40,20,0,0][i], max: [135,160,220,200,100][i], default: SCIENCE_DEFAULTS[key]
      })),
      ...(['offsetX','offsetY','angle'] as const).map((key, i) => ({
        kind: 'number' as const, key, label: ['图形水平偏移','图形垂直偏移','图形旋转'][i], group: '外观',
        min: [-800,-450,-180][i], max: [800,450,180][i], step: 1, decimals: 0, unit: i === 2 ? '°' : 'px', default: 0
      })),
      ...(['paper','ink','secondary','accent'] as const).map((key, i) => ({
        kind: 'color' as const, key, label: ['背景色','文字与高光','左侧强调色','右侧强调色'][i], group: '配色', default: SCIENCE_DEFAULTS[key]
      }))
    ]
  },
  {
    type: 'toonCard',
    label: '卡通卡片',
    category: 'input',
    desc: '三渲二风格的 MG 小卡片（平涂 + 墨线 + 硬投影）：大标题、章节、标签、知识卡、警告、建议、学科标签、对白气泡',
    inputs: [],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    params: [
      {
        kind: 'select',
        key: 'kind',
        label: '卡片',
        group: '内容',
        options: TOON_CARD_KINDS.map((k) => ({ value: k.id, label: k.label })),
        default: TOON_CARD_DEFAULTS.kind
      },
      { kind: 'text', key: 'text', label: '文字', group: '内容', default: TOON_CARD_DEFAULTS.text },
      { kind: 'text', key: 'sub', label: '小字（标签第二行、知识卡学科、标题上的飘带）', group: '内容', default: TOON_CARD_DEFAULTS.sub },
      { kind: 'text', key: 'big', label: '大数字（知识卡）', group: '内容', default: TOON_CARD_DEFAULTS.big, visible: (node) => strOf(node, 'kind', TOON_CARD_DEFAULTS.kind) === 'fact' },
      { kind: 'number', key: 'index', label: '序号（章节牌、进度条第几章）', group: '内容', step: 1, min: 0, max: 99, decimals: 0, default: TOON_CARD_DEFAULTS.index },
      { kind: 'number', key: 'reveal', label: '数字滚到（知识卡，打关键帧 0 → 100 就是数字滚上去）', group: '内容', ...PCT, min: 0, max: 100, default: TOON_CARD_DEFAULTS.reveal },
      {
        kind: 'select',
        key: 'tail',
        label: '尾巴（标签、气泡）',
        group: '内容',
        options: [
          { value: 'down', label: '朝下' },
          { value: 'left', label: '朝左' },
          { value: 'right', label: '朝右' },
          { value: 'none', label: '不要' }
        ],
        default: TOON_CARD_DEFAULTS.tail
      },
      { kind: 'number', key: 'size', label: '大小', group: '样子', ...PCT, min: 20, max: 400, default: TOON_CARD_DEFAULTS.size },
      { kind: 'color', key: 'accent', label: '强调色', group: '样子', default: TOON_CARD_DEFAULTS.accent },
      { kind: 'color', key: 'paper', label: '底色', group: '样子', default: TOON_CARD_DEFAULTS.paper },
      { kind: 'color', key: 'ink', label: '墨线', group: '样子', default: TOON_CARD_DEFAULTS.ink }
    ],
    note:
      '出的图刚好包住卡片（透明底）。接「平面」放进 3D：钉在场景里的标签、气泡（平面开「朝向摄像机」）；接「图层」叠在渲染3D 上面：屏幕上的标题、章节、知识卡。' +
      '弹出 / 移动的动画在平面或图层上打关键帧（缩放、不透明度、偏移）。墨线默认和卡通渲染的描边同一个颜色'
  },
  {
    type: 'solid',
    label: '纯色 / 渐变',
    category: 'input',
    desc: '背景板：纯色、线性或径向渐变',
    inputs: [],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    params: [
      {
        kind: 'select',
        key: 'mode',
        label: '填充',
        group: '填充',
        options: [
          { value: 'solid', label: '纯色' },
          { value: 'linear', label: '线性渐变' },
          { value: 'radial', label: '径向渐变' }
        ],
        default: SOLID_DEFAULTS.mode
      },
      { kind: 'color', key: 'colorA', label: '颜色', group: '填充', default: SOLID_DEFAULTS.colorA },
      { kind: 'color', key: 'colorB', label: '渐变到', group: '填充', default: SOLID_DEFAULTS.colorB, visible: gradientOn },
      { kind: 'number', key: 'angle', label: '角度', group: '填充', ...DEG, default: SOLID_DEFAULTS.angle, visible: linearOn },
      { kind: 'number', key: 'width', label: '宽', group: '尺寸', unit: 'px', step: 1, min: 1, max: 8192, decimals: 0, default: (_node, size) => size.width },
      { kind: 'number', key: 'height', label: '高', group: '尺寸', unit: 'px', step: 1, min: 1, max: 8192, decimals: 0, default: (_node, size) => size.height }
    ],
    note: '默认和工程画面一样大。接到「合并」的背景口当背景板，或者接到平面上当一块彩色卡片。角度和 CSS 一样：0° 往上、90° 往右、180° 往下'
  },
  {
    type: 'plane',
    label: '平面',
    category: '3d',
    desc: '把一张图摆进三维',
    inputs: [{ id: 'image', label: '图像', type: 'image' }],
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    params: [
      { kind: 'bool', key: 'followCamera', label: '跟随摄像机', group: '变换', default: PLANE_DEFAULTS.followCamera },
      {
        kind: 'select',
        key: 'followLayer',
        label: '叠放',
        group: '变换',
        options: [
          { value: 'back', label: '当背景（在所有东西后面）' },
          { value: 'front', label: '当前景（在所有东西前面）' }
        ],
        default: PLANE_DEFAULTS.followLayer,
        visible: followOn
      },
      ...unlessFollow([
        ...transformParams('变换'),
        { kind: 'number', key: 'anchorX', label: '锚点 X', group: '变换', step: 0.005, min: -0.5, max: 0.5, decimals: 3, default: 0 },
        { kind: 'number', key: 'anchorY', label: '锚点 Y', group: '变换', step: 0.005, min: -0.5, max: 0.5, decimals: 3, default: 0 }
      ]),
      { kind: 'number', key: 'opacity', label: '不透明度', group: '外观', ...PCT, min: 0, max: 100, default: PLANE_DEFAULTS.opacity },
      ...unlessFollow([{ kind: 'bool', key: 'doubleSided', label: '双面显示', group: '外观', default: PLANE_DEFAULTS.doubleSided }, ...cardParams('外观')])
    ],
    note:
      '坐标轴和 Blender 一样：X 往右、Y 往画面里、Z 朝上（旋转 Z = 原地左右转）。' +
      '「跟随摄像机」：这张图贴在摄像机上、铺满画面 —— 摄像机跟踪的素材就这样用，摄像机怎么动素材都正好对在画面上，放进来的卡片、文字跟着场景走。' +
      '「当背景」在所有东西后面（原素材）；「当前景」在所有东西前面：素材先过「抠像」只留下人物，人物就挡在 3D 物体前面' +
      '（摄像机跟踪的「一键接好」会替你打开：直接铺素材的当背景，隔着抠像的当前景）。打开后位置、旋转、缩放、投影都不起作用，' +
      '景深也不模糊它（焦点已经拍在素材里了）。' +
      '卡片投影是卡片背后一块柔和的暗影（不用灯光，和 2D 的投影一样是做出来的），跟着图里真正有画面的形状走；「离卡片」越大，摄像机一动视差越明显'
  },
  {
    type: 'replicator',
    label: '复制器',
    category: '3d',
    desc: '网格 / 圆环 / 直线阵列，可接多张图',
    inputs: [],
    multiInput: 'image',
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    params: [
      ...transformParams('整体', '整体缩放'),
      {
        kind: 'select',
        key: 'layout',
        label: '排列',
        group: '排列',
        options: [
          { value: 'grid', label: '网格' },
          { value: 'circle', label: '圆环' },
          { value: 'line', label: '直线' }
        ],
        default: REPLICATOR_DEFAULTS.layout
      },
      { kind: 'number', key: 'columns', label: '列数', group: '排列', step: 0.05, min: 1, max: 50, decimals: 0, default: REPLICATOR_DEFAULTS.columns, visible: isGrid },
      { kind: 'number', key: 'rows', label: '行数', group: '排列', step: 0.05, min: 1, max: 50, decimals: 0, default: REPLICATOR_DEFAULTS.rows, visible: isGrid },
      { kind: 'number', key: 'count', label: '数量', group: '排列', step: 0.05, min: 1, max: 200, decimals: 0, default: REPLICATOR_DEFAULTS.count, visible: notGrid },
      { kind: 'number', key: 'spacingX', label: '横向间距', group: '排列', ...MM, default: (_node, size) => replicatorSpacing(size).x, visible: notCircle },
      { kind: 'number', key: 'spacingY', label: '纵向间距', group: '排列', ...MM, default: (_node, size) => replicatorSpacing(size).y, visible: isGrid },
      { kind: 'number', key: 'ringRadius', label: '半径', group: '排列', ...MM, min: 0, default: (_node, size) => replicatorSpacing(size).radius, visible: isCircle },
      { kind: 'number', key: 'arc', label: '角度范围', group: '排列', ...DEG, min: 0, max: 360, default: REPLICATOR_DEFAULTS.arc, visible: isCircle },
      { kind: 'bool', key: 'faceOut', label: '朝外', group: '排列', default: REPLICATOR_DEFAULTS.faceOut, visible: isCircle },
      { kind: 'number', key: 'cardScale', label: '卡片大小', group: '卡片', unit: '%', step: 0.25, min: 0, decimals: 2, default: REPLICATOR_DEFAULTS.cardScale },
      { kind: 'number', key: 'opacity', label: '不透明度', group: '卡片', ...PCT, min: 0, max: 100, default: REPLICATOR_DEFAULTS.opacity },
      { kind: 'bool', key: 'doubleSided', label: '双面显示', group: '卡片', default: PLANE_DEFAULTS.doubleSided },
      ...cardParams('卡片'),
      { kind: 'number', key: 'stagger', label: '错开', group: '实例动画', unit: '帧', step: 0.1, min: 0, max: 600, decimals: 1, default: REPLICATOR_DEFAULTS.stagger },
      {
        kind: 'select',
        key: 'staggerOrder',
        label: '出场顺序',
        group: '实例动画',
        options: [
          { value: 'forward', label: '从第一个开始' },
          { value: 'reverse', label: '从最后一个开始' },
          { value: 'random', label: '随机' }
        ],
        default: REPLICATOR_DEFAULTS.staggerOrder
      },
      ...vec3('offsetPosition', '位移', '实例动画'),
      ...vec3('offsetRotation', '旋转', '实例动画', DEG),
      { kind: 'number', key: 'offsetScale', label: '缩放', group: '实例动画', unit: '%', step: 0.5, min: 0, decimals: 2, default: 100 },
      { kind: 'number', key: 'offsetOpacity', label: '不透明度', group: '实例动画', ...PCT, min: 0, max: 100, default: 100 },
      { kind: 'number', key: 'randomPosition', label: '随机位移', group: '随机', ...MM, min: 0, default: 0 },
      { kind: 'number', key: 'randomRotation', label: '随机旋转', group: '随机', ...DEG, min: 0, max: 180, default: 0 },
      { kind: 'number', key: 'randomScale', label: '随机缩放', group: '随机', ...PCT, min: 0, max: 100, default: 0 },
      { kind: 'number', key: 'seed', label: '种子', group: '随机', step: 0.05, min: 0, max: 99999, decimals: 0, default: REPLICATOR_DEFAULTS.seed }
    ],
    note:
      '接几张图就轮流用（第 1 张、第 2 张…再从头来），网格从左上角按行排。「实例动画」里的参数打了关键帧，每个实例都播这一段；' +
      '「错开」让后出场的晚几帧再播 —— 照片一张张飞进来：给位移 Y（远近）、不透明度各打两帧，再把错开设成 3～5 帧。随机偏移用固定种子，每次都一样'
  },
  {
    type: 'transform3d',
    label: '变换3D',
    category: '3d',
    desc: '一组对象一起移动旋转（父子关系）',
    inputs: [],
    multiInput: 'scene',
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    params: [
      ...transformParams('变换'),
      { kind: 'bool', key: 'followTrack', label: '跟着跟踪的物体动', group: '物体跟踪', default: TRANSFORM3D_DEFAULTS.followTrack }
    ],
    note:
      '接进来的对象都挂在它下面：它一动整组跟着动，组里每个对象自己的位置、旋转都是相对它的。和合并3D 一样，一样近时输入 1 在最上面。' +
      '「跟着跟踪的物体动」：渲染3D 的摄像机接的是摄像机跟踪、并且打开了「反转运动」时，这一组按跟出来的物体运动走（摄像机不动），' +
      '贴在跟踪物体上的卡片、文字放进这一组'
  },
  {
    type: 'planeSplit',
    label: '平面分割',
    category: '3d',
    desc: '按形状把平面切开：形状里面、外面两块各自能挪、能转（弹出来、拆开）',
    inputs: [
      { id: 'scene', label: '3D 场景', type: 'scene' },
      { id: 'mask', label: '遮罩', type: 'image' }
    ],
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    params: [
      {
        kind: 'select',
        key: 'keep',
        label: '留下',
        group: '分割',
        options: [
          { value: 'inside', label: '形状里面（裁成这个形状）' },
          { value: 'outside', label: '形状外面（挖掉这个形状）' },
          { value: 'both', label: '两块都要（能分开挪）' }
        ],
        default: PLANE_SPLIT_DEFAULTS.keep
      },
      ...maskShapeParams(),
      ...pieceParams('in', '里面这块', keepsInside),
      ...pieceParams('out', '外面这块', keepsOutside)
    ],
    note:
      '3D 场景口接平面（或一组平面、复制器），里面每张平面都按形状切开。形状的坐标是平面上那张图的像素，和「遮罩」节点一样：' +
      '中心 X / Y 相对图的正中间（Y 往下为正），旋转顺时针为正。「遮罩」口接了图（比如没接图的遮罩节点）就按那张图的透明度切，' +
      '和平面的中心对齐，这时下面的形状不起作用。两块的位移、旋转都按平面自己的方向（位移 Y 往负数调 = 往摄像机这边弹出来），' +
      '绕形状中心转、缩放，都能打关键帧；投影、景深、前后遮挡跟着切出来的形状走。曲线实例里打开了「弯曲」的平面只切不挪'
  },
  {
    type: 'wrap',
    label: '包裹吸附',
    category: '3d',
    desc: '把素材平面包到 3D 模型的表面上：沿平面朝向投上去，或者吸到最近的表面（像 Blender 的缩裹）',
    inputs: [
      { id: 'scene', label: '3D 场景', type: 'scene' },
      { id: 'target', label: '模型', type: 'scene' }
    ],
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    params: [
      {
        kind: 'select',
        key: 'mode',
        label: '包法',
        group: '包裹',
        options: [
          { value: 'project', label: '投射（沿平面朝向投到模型上）' },
          { value: 'nearest', label: '吸附（每个点吸到最近的表面）' }
        ],
        default: WRAP_DEFAULTS.mode
      },
      {
        kind: 'select',
        key: 'direction',
        label: '往哪边投',
        group: '包裹',
        options: [
          { value: 'both', label: '两边都找（取近的）' },
          { value: 'back', label: '只往平面背后' },
          { value: 'front', label: '只往平面正面' }
        ],
        default: WRAP_DEFAULTS.direction,
        visible: wrapProjects
      },
      {
        kind: 'select',
        key: 'miss',
        label: '投不到的部分',
        group: '包裹',
        options: [
          { value: 'hide', label: '藏起来（只留贴在模型上的）' },
          { value: 'keep', label: '留在原地' }
        ],
        default: WRAP_DEFAULTS.miss,
        visible: wrapProjects
      },
      { kind: 'number', key: 'amount', label: '包上去', group: '包裹', ...PCT, min: 0, max: 100, default: WRAP_DEFAULTS.amount },
      { kind: 'number', key: 'offset', label: '离表面', group: '包裹', ...MM, step: 0.1, min: -1000, default: WRAP_DEFAULTS.offset },
      { kind: 'number', key: 'detail', label: '细分', group: '网格', step: 0.2, min: 2, max: WRAP_MAX_DETAIL, decimals: 0, default: WRAP_DEFAULTS.detail, noKeys: true }
    ],
    note:
      '「3D 场景」口接要包的平面（或一组平面），「模型」口接模型（模型节点、导入的模型组都行）：平面切成网格、每个点包到模型表面上，' +
      '素材跟着模型的形状弯（贴在瓶子、球、墙角、脸上）。投射 = 每个点沿平面的朝向投到模型上，平面摆在模型前面、朝着它就行，投不到的部分藏起来；' +
      '吸附 = 每个点吸到离它最近的表面，适合平面已经摆得贴着模型的时候。离表面太小、模型面很弯时会被模型挡住一点，调大一点或者把细分调高。' +
      '平面照样能在视口里拖：拖着它在模型表面上滑；「包上去」打关键帧（0 → 100%）就是吸上去的动画。' +
      '模型口接的模型只当形状用、不出画面：要看得到模型，再把它接到合并3D 上。两边都按接进这个节点时的坐标对齐（一般都直接接合并3D）。' +
      '平面只按素材本身的样子贴（不受灯光影响）；模型的骨骼 / 形变动画不算（和模型节点一样按静止姿态）'
  },
  {
    type: 'merge3d',
    label: '合并3D',
    category: '3d',
    desc: '多个对象合成一个场景',
    inputs: [],
    multiInput: 'scene',
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    params: [],
    note: '接上一个输入就会多出一个空插口。离摄像机近的盖住远的；一样近时输入 1 在最上面，从素材库新放进来的都接在输入 1'
  },
  {
    type: 'empty',
    label: '空物体',
    category: '3d',
    desc: '不出画面的父级：接进来的物体都挂在它下面（父子级），视口里能点中、能拖',
    inputs: [],
    multiInput: 'scene',
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    params: [
      ...objectTransformParams('变换'),
      {
        kind: 'select',
        key: 'display',
        label: '视口里显示',
        group: '显示',
        options: [
          { value: 'axes', label: '坐标轴' },
          { value: 'arrows', label: '箭头' },
          { value: 'cube', label: '立方体' },
          { value: 'sphere', label: '球' },
          { value: 'none', label: '不显示' }
        ],
        default: EMPTY_DEFAULTS.display
      },
      { kind: 'number', key: 'displaySize', label: '显示大小', group: '显示', ...MM, min: 1, default: EMPTY_DEFAULTS.displaySize, noKeys: true }
    ],
    note:
      '和 Blender 的空物体一样：自己不出画面（成片里看不见），接进来的平面、模型、灯光、别的空物体都是它的子物体 —— 它一动、一转、一缩放，整组跟着走，' +
      '子物体自己的位置、旋转都是相对它的。视口里选中几个物体再按住 Shift 点空物体，按 Ctrl+P 设为父级（保持现在的位置）；Alt+P 清除父级'
  },
  {
    type: 'textSplit',
    label: '文字拆分',
    category: '3d',
    desc: '文字节点的文字口接进来，一个字（词 / 行）一个输出口，每个口接到曲线实例',
    inputs: [{ id: 'text', label: '文字', type: 'text' }],
    outputs: [],
    params: [
      {
        kind: 'select',
        key: 'mode',
        label: '拆成',
        group: '拆分',
        options: [
          { value: 'char', label: '一个字一块' },
          { value: 'word', label: '一个词一块' },
          { value: 'line', label: '一行一块' }
        ],
        default: TEXT_SPLIT_DEFAULTS.mode
      },
      { kind: 'bool', key: 'skipSpaces', label: '跳过空格', group: '拆分', default: TEXT_SPLIT_DEFAULTS.skipSpaces },
      {
        kind: 'select',
        key: 'layout',
        label: '每块放在',
        group: '拆分',
        options: [
          { value: 'center', label: '原点（接曲线实例、复制器）' },
          { value: 'keep', label: '原来排版的位置（逐字动画）' }
        ],
        default: TEXT_SPLIT_DEFAULTS.layout
      },
      { kind: 'number', key: 'opacity', label: '不透明度', group: '外观', ...PCT, min: 0, max: 100, default: TEXT_SPLIT_DEFAULTS.opacity },
      { kind: 'bool', key: 'doubleSided', label: '双面显示', group: '外观', default: TEXT_SPLIT_DEFAULTS.doubleSided }
    ],
    note:
      '文字节点的「文字」口接到这里，每个字（或词、行）一个输出口（c1、c2…，口上写着是哪个字），每个口出一张贴着这个字的平面（3D 场景）。' +
      '把输出口按顺序接到「曲线实例」的输入 1、2、3…，再把曲线实例的「数量」设成字数、「用哪个输入」选轮流，字就按顺序沿曲线排开；' +
      '属性面板里「一键接到曲线实例」替你接好。字体、字号、颜色在文字节点上改，拆出来的每一块跟着变'
  },
  {
    type: 'model',
    label: '模型',
    category: 'model',
    desc: '模型文件里的一块（glTF / Blender / FBX / OBJ），左边的纹理口接纹理节点',
    inputs: MODEL_TEXTURE_PORTS.map((port) => ({ id: port.id, label: port.label, type: 'texture' as const })),
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    params: [
      { kind: 'file', key: 'file', label: '模型文件', group: '模型', default: '', title: '选模型文件', filters: MODEL_FILE_FILTERS, role: 'model' },
      { kind: 'modelPart', key: 'part', label: '用哪一块', group: '模型', fileKey: 'file' },
      ...objectTransformParams('变换'),
      { kind: 'color', key: 'color', label: '基础色', group: '材质', default: MODEL_DEFAULTS.color },
      { kind: 'number', key: 'metalness', label: '金属度', group: '材质', ...PCT, min: 0, max: 100, default: MODEL_DEFAULTS.metalness },
      { kind: 'number', key: 'roughness', label: '粗糙度', group: '材质', ...PCT, min: 0, max: 100, default: MODEL_DEFAULTS.roughness },
      { kind: 'color', key: 'emissive', label: '自发光颜色', group: '材质', default: MODEL_DEFAULTS.emissive },
      { kind: 'number', key: 'emissiveStrength', label: '自发光强度', group: '材质', ...PCT, min: 0, max: 100000, default: MODEL_DEFAULTS.emissiveStrength },
      { kind: 'number', key: 'opacity', label: '不透明度', group: '材质', ...PCT, min: 0, max: 100, default: MODEL_DEFAULTS.opacity },
      {
        kind: 'select',
        key: 'alphaMode',
        label: '透明方式',
        group: '材质',
        options: [
          { value: 'opaque', label: '不透明' },
          { value: 'blend', label: '半透明（混合）' },
          { value: 'mask', label: '镂空（按透明度裁掉）' }
        ],
        default: MODEL_DEFAULTS.alphaMode
      },
      { kind: 'number', key: 'alphaCutoff', label: '镂空阈值', group: '材质', ...PCT, min: 0, max: 100, default: MODEL_DEFAULTS.alphaCutoff, visible: alphaMasked },
      { kind: 'number', key: 'normalStrength', label: '法线强度', group: '材质', ...PCT, min: 0, max: 1000, default: MODEL_DEFAULTS.normalStrength },
      { kind: 'number', key: 'aoStrength', label: '环境光遮蔽强度', group: '材质', ...PCT, min: 0, max: 1000, default: MODEL_DEFAULTS.aoStrength },
      { kind: 'bool', key: 'doubleSided', label: '双面', group: '材质', default: MODEL_DEFAULTS.doubleSided },
      { kind: 'bool', key: 'vertexColors', label: '用顶点色', group: '材质', default: MODEL_DEFAULTS.vertexColors },
      { kind: 'bool', key: 'flatShading', label: '平直着色（硬边）', group: '材质', default: MODEL_DEFAULTS.flatShading },
      { kind: 'bool', key: 'wireframe', label: '线框', group: '材质', default: MODEL_DEFAULTS.wireframe },
      ...toonNodeParams('卡通渲染'),
      { kind: 'bool', key: 'castShadow', label: '投射投影', group: '投影', default: MODEL_DEFAULTS.castShadow },
      { kind: 'bool', key: 'receiveShadow', label: '接受投影', group: '投影', default: MODEL_DEFAULTS.receiveShadow }
    ],
    note:
      '一个模型节点画模型文件里的一块（Blender 里的一个物体；一个物体用了几种材质时每种一块）。左边是纹理口：基础色、法线、粗糙度、金属度、自发光、环境光遮蔽、透明度，' +
      '各接一个纹理节点（平铺、偏移、旋转这些在纹理节点上调）；没接纹理的通道按这里的数值。位置、旋转、缩放按 Blender 的轴（Z 朝上），单位毫米（1 像素 = 1 毫米）。' +
      '从素材库「模型」页导入的模型已经按文件里的材质接好纹理；多个物体的模型导进来是一个节点组（双击进组改每一块）。' +
      '模型受光：要有灯光节点、天气大气（太阳和天空光），都没有时按一个中性的影棚光照着。骨骼 / 形变动画不播，按文件里的静止姿态（带骨骼的角色用「骨骼角色」节点）。' +
      '卡通渲染：渲染3D 的风格选「卡通」时，模型画成平涂两档明暗 + 一圈墨线（三渲二），白模 / 灰模按物体名、材质名自动配色；「卡通渲染」一组可以单独改这一块'
  },
  {
    type: 'texture',
    label: '纹理',
    category: 'model',
    desc: '一张贴图（图片文件、模型自带的图，或者接一个画面：视频也行），接到模型的纹理口',
    inputs: [{ id: 'image', label: '画面', type: 'image' }],
    outputs: [{ id: 'texture', label: '纹理', type: 'texture' }],
    params: [
      {
        kind: 'select',
        key: 'source',
        label: '来源',
        group: '来源',
        options: [
          { value: 'file', label: '图片文件' },
          { value: 'model', label: '模型自带的图' }
        ],
        default: TEXTURE_DEFAULTS.source
      },
      { kind: 'file', key: 'file', label: '图片', group: '来源', default: '', title: '选纹理图片', filters: IMAGE_FILE_FILTERS, role: 'image', visible: textureFromFile },
      { kind: 'file', key: 'modelFile', label: '模型文件', group: '来源', default: '', title: '选模型文件', filters: MODEL_FILE_FILTERS, role: 'model', visible: textureFromModel },
      { kind: 'modelTexture', key: 'textureIndex', label: '第几张图', group: '来源', fileKey: 'modelFile', visible: textureFromModel },
      { kind: 'number', key: 'repeatX', label: '平铺 X', group: '贴法', step: 0.01, decimals: 3, default: TEXTURE_DEFAULTS.repeatX },
      { kind: 'number', key: 'repeatY', label: '平铺 Y', group: '贴法', step: 0.01, decimals: 3, default: TEXTURE_DEFAULTS.repeatY },
      { kind: 'number', key: 'offsetX', label: '偏移 X', group: '贴法', step: 0.002, decimals: 4, default: TEXTURE_DEFAULTS.offsetX },
      { kind: 'number', key: 'offsetY', label: '偏移 Y', group: '贴法', step: 0.002, decimals: 4, default: TEXTURE_DEFAULTS.offsetY },
      { kind: 'number', key: 'rotation', label: '旋转', group: '贴法', ...DEG, default: TEXTURE_DEFAULTS.rotation },
      {
        kind: 'select',
        key: 'wrap',
        label: '超出范围',
        group: '贴法',
        options: [
          { value: 'repeat', label: '重复' },
          { value: 'mirror', label: '镜像重复' },
          { value: 'clamp', label: '拉伸边缘' }
        ],
        default: TEXTURE_DEFAULTS.wrap
      },
      {
        kind: 'select',
        key: 'flipY',
        label: '上下翻转',
        group: '贴法',
        options: [
          { value: 'auto', label: '自动（按模型格式）' },
          { value: 'on', label: '翻转' },
          { value: 'off', label: '不翻转' }
        ],
        default: TEXTURE_DEFAULTS.flipY
      },
      { kind: 'number', key: 'uvChannel', label: 'UV 通道', group: '贴法', step: 0.05, min: 0, max: 3, decimals: 0, default: TEXTURE_DEFAULTS.uvChannel, noKeys: true },
      { kind: 'bool', key: 'pixelated', label: '像素风（不平滑）', group: '贴法', default: TEXTURE_DEFAULTS.pixelated },
      { kind: 'number', key: 'strength', label: '强度', group: '强度', ...PCT, min: 0, max: 1000, default: TEXTURE_DEFAULTS.strength }
    ],
    note:
      '接到模型节点左边的哪个口，就是哪种贴图：基础色 / 自发光按颜色（sRGB）读，法线、粗糙度、金属度、环境光遮蔽、透明度按数值读。' +
      '粗糙度读图的绿色通道、金属度读蓝色通道（和 glTF 一样，Blender 导出的「金属度粗糙度」图同一张接两个口就对）。' +
      '「画面」口接了图（素材输入、文字、纯色…）就用这张图，视频素材就是一块会动的纹理。强度：法线强度、环境光遮蔽强度、自发光强度乘上它'
  },
  {
    type: 'character',
    label: '卡通角色',
    category: 'character',
    desc: '五个表情球和六种水果角色，支持表情、手势、跳跃和口播对口型',
    inputs: [],
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    variants: [
      { id: 'basic', label: '橘子', desc: '站着呼吸、自动眨眼；位置打关键帧它就一跳一跳地过去', params: { fruit: 'orange', positionY: CHARACTER_STAND_Y } },
      { id: 'apple', label: '苹果', desc: '红苹果：顶上一个果柄窝、一根果柄一片叶子', params: { fruit: 'apple', positionY: CHARACTER_STAND_Y } },
      { id: 'strawberry', label: '草莓', desc: '草莓：上宽下尖、一身小籽、顶着一圈绿萼片', params: { fruit: 'strawberry', positionY: CHARACTER_STAND_Y } },
      { id: 'tomato', label: '西红柿', desc: '西红柿：扁圆、亮亮的，顶上一朵星形的绿萼片', params: { fruit: 'tomato', positionY: CHARACTER_STAND_Y } },
      { id: 'banana', label: '香蕉', desc: '香蕉：高高的一根、弯向一边，带果柄和几块糖斑', params: { fruit: 'banana', positionY: CHARACTER_STAND_Y } },
      { id: 'dragonfruit', label: '火龙果', desc: '火龙果：粉色的蛋形，一身绿尖的鳞片', params: { fruit: 'dragonfruit', positionY: CHARACTER_STAND_Y } },
      {
        id: 'glassesBall',
        label: FRUIT_LABELS.glassesBall,
        desc: '红色表情球，戴立体黑框眼镜，半睁眼侧看、歪嘴笑。支持眨眼和口播对口型',
        params: { fruit: 'glassesBall', positionY: -300, rotationY: -8, idle: 35 }
      },
      ...REACTION_BALLS.map(id => ({
        id, label: FRUIT_LABELS[id],
        desc: { surprisedBall: '瞪大眼向右看，头旁有三道金黄惊叹线', angryBall: '压眉怒瞪，头旁冒出一朵白色怒气云', winkingBall: '单眼眨眼，歪着嘴露出粉色舌头', laughingBall: '双眼弯起，带着粉色腮红大笑' }[id],
        params: { fruit: id, positionY: -300, rotationY: REACTION_LOOKS[id].yaw, rotationZ: REACTION_LOOKS[id].roll, idle: 35 }
      })),
      {
        id: 'talk',
        label: '橘子 · 口播',
        desc: '一直在说话（嘴一张一合），两只手摊开讲',
        params: { fruit: 'orange', positionY: CHARACTER_STAND_Y, talk: 100, happy: 30, gesture: 'present', gestureAmount: 60 }
      },
      {
        id: 'presenter',
        label: '苹果 · 讲解员',
        desc: '一只手指着画面一侧，边指边说',
        params: { fruit: 'apple', positionY: CHARACTER_STAND_Y, talk: 100, smile: 35, gesture: 'point' }
      },
      { id: 'wave', label: '草莓 · 打招呼', desc: '笑眯眯地挥手', params: { fruit: 'strawberry', positionY: CHARACTER_STAND_Y, happy: 80, gesture: 'wave' } },
      {
        id: 'cheer',
        label: '橘子 · 原地蹦',
        desc: '开心地举着手一直蹦',
        params: { fruit: 'orange', positionY: CHARACTER_STAND_Y, hop: 'always', happy: 90, gesture: 'cheer' }
      }
    ],
    params: [
      {
        kind: 'select',
        key: 'fruit',
        label: '角色造型',
        group: '角色',
        options: CHARACTER_FRUITS.map((fruit) => ({ value: fruit, label: FRUIT_LABELS[fruit] })),
        default: CHARACTER_DEFAULTS.fruit
      },
      { kind: 'bool', key: 'glasses', label: '戴眼镜', group: '3D 眼镜', default: BALL.glasses, visible: glassesBall },
      { kind: 'color', key: 'frameColor', label: '镜框和镜腿颜色', group: '3D 眼镜', default: BALL.frameColor, visible: wearingGlasses },
      {
        kind: 'select', key: 'frameWeight', label: '镜框粗细', group: '3D 眼镜', default: BALL.frameWeight, visible: wearingGlasses,
        options: [{ value: 'thin', label: '细框' }, { value: 'regular', label: '标准' }, { value: 'bold', label: '粗框' }]
      },
      characterPct('frameHeight', '镜框高度', '3D 眼镜', 80, 125, BALL.frameHeight, { visible: wearingGlasses }),
      characterPct('frameY', '眼镜上下', '3D 眼镜', -30, 30, BALL.frameY, { unit: 'mm', visible: wearingGlasses }),
      characterPct('frameDepth', '眼镜前后', '3D 眼镜', -6, 24, BALL.frameDepth, { unit: 'mm', visible: wearingGlasses }),
      characterPct('frameRoughness', '镜框粗糙度', '3D 眼镜', 5, 100, BALL.frameRoughness, { visible: wearingGlasses }),
      ...objectTransformParams('变换'),
      {
        kind: 'select',
        key: 'hop',
        label: '怎么动',
        group: '跳跃',
        options: [
          { value: 'move', label: '移动时跳着走' },
          { value: 'always', label: '一直原地蹦' },
          { value: 'off', label: '不跳（平移）' }
        ],
        default: CHARACTER_DEFAULTS.hop
      },
      {
        kind: 'number',
        key: 'hopTime',
        label: '每跳时长',
        group: '跳跃',
        unit: 's',
        step: 0.01,
        min: 0.15,
        max: 3,
        decimals: 2,
        default: CHARACTER_DEFAULTS.hopTime,
        noKeys: true,
        visible: characterHops
      },
      characterPct('hopHeight', '跳多高（身高的）', '跳跃', 0, 400, CHARACTER_DEFAULTS.hopHeight, { visible: characterHops }),
      characterPct('squash', '弹性（压扁拉长）', '跳跃', 0, 300, CHARACTER_DEFAULTS.squash, { visible: characterHops }),
      characterPct('idle', '待机动作（呼吸、手晃）', '跳跃', 0, 300, CHARACTER_DEFAULTS.idle),
      ...CHARACTER_EMOTIONS.map((item) => characterPct(item.key, item.label, '表情', 0, 100, 0)),
      characterPct('smile', '嘴角（负数撇嘴）', '五官', -100, 100, characterDefault('smile')),
      characterPct('smirk', '笑时挑嘴角（左 / 右）', '五官', -100, 100, characterDefault('smirk'), { visible: glassesBall }),
      characterPct('mouthOpen', '张嘴', '五官', 0, 100, characterDefault('mouthOpen')),
      characterPct('winkAmount', '右眼眨眼幅度', '五官', 0, 100, characterDefault('winkAmount'), { visible: node => characterFruitOf(node) === 'winkingBall' }),
      { kind: 'bool', key: 'reactionMark', label: '显示头侧符号', group: '外观', default: true, visible: markedCharacter },
      characterPct('markScale', '符号大小', '外观', 10, 200, 100, { visible: visibleMark }),
      { kind: 'color', key: 'markColor', label: '符号颜色', group: '外观', default: node => characterFruitOf(node) === 'surprisedBall' ? '#ffbd00' : '#fffdf8', visible: visibleMark },
      characterPct('mouthWidth', '嘴宽', '五官', 30, 200, CHARACTER_DEFAULTS.mouthWidth),
      characterPct('talk', '说话（嘴自动一张一合）', '五官', 0, 100, CHARACTER_DEFAULTS.talk),
      characterPct('eyeOpen', '睁眼', '五官', 0, 100, characterDefault('eyeOpen')),
      characterPct('pupilSize', '瞳孔大小', '五官', 40, 170, BALL.pupilSize, { visible: node => roundCharacter(node) && visibleEyes(node) }),
      characterPct('lookX', '视线左右', '五官', -100, 100, characterDefault('lookX'), { visible: visibleEyes }),
      characterPct('lookY', '视线上下', '五官', -100, 100, CHARACTER_DEFAULTS.lookY, { visible: visibleEyes }),
      { kind: 'bool', key: 'autoBlink', label: '自动眨眼', group: '五官', default: CHARACTER_DEFAULTS.autoBlink, visible: visibleEyes },
      characterPct('blush', '腮红', '五官', 0, 100, characterDefault('blush')),
      { kind: 'bool', key: 'brows', label: '眉毛', group: '五官', default: CHARACTER_DEFAULTS.brows, visible: node => characterFruitOf(node) !== 'laughingBall' || visibleEyes(node) },
      { kind: 'bool', key: 'ballHands', label: '显示双手', group: '手势', default: BALL.hands, visible: roundCharacter },
      {
        kind: 'select',
        key: 'gesture',
        label: '手势',
        visible: characterHands,
        group: '手势',
        options: [
          { value: 'idle', label: '自然（手垂在两边）' },
          { value: 'wave', label: '挥手' },
          { value: 'point', label: '指向（讲解）' },
          { value: 'present', label: '摊手介绍' },
          { value: 'cheer', label: '举手欢呼' },
          { value: 'think', label: '托腮思考' },
          { value: 'phone', label: '看手机' },
          { value: 'read', label: '捧书看' },
          { value: 'mahjong', label: '摸牌（打麻将）' },
          { value: 'box', label: '拳击出拳' },
          { value: 'brawl', label: '抡拳打架' },
          { value: 'scrub', label: '搓头（洗澡）' },
          { value: 'clap', label: '鼓掌' },
          { value: 'type', label: '打字（敲键盘）' }
        ],
        default: CHARACTER_DEFAULTS.gesture
      },
      {
        kind: 'text',
        key: 'gestureTrack',
        label: '手势时间轴（「秒 手势」用 | 分开，写了就不看上面的「手势」）',
        group: '手势',
        default: CHARACTER_DEFAULTS.gestureTrack,
        visible: characterHands
      },
      characterPct('typeReach', '打字时手往前伸', '手势', 0, 600, CHARACTER_DEFAULTS.typeReach, { unit: 'mm', visible: characterTyping }),
      characterPct('typeDrop', '打字时手放低', '手势', -200, 300, CHARACTER_DEFAULTS.typeDrop, { unit: 'mm', visible: characterTyping }),
      {
        kind: 'select',
        key: 'gestureSide',
        label: '用哪只手',
        group: '手势',
        options: [
          { value: 'right', label: '画面右边那只' },
          { value: 'left', label: '画面左边那只' }
        ],
        default: CHARACTER_DEFAULTS.gestureSide,
        visible: characterOneHand
      },
      characterPct('gestureAmount', '手势幅度', '手势', 0, 100, CHARACTER_DEFAULTS.gestureAmount, { visible: characterGestures }),
      characterPct('gestureSpeed', '手势快慢', '手势', 0, 500, CHARACTER_DEFAULTS.gestureSpeed, { visible: characterGestures }),
      characterPct('handSize', '手的大小', '手势', 0, 300, CHARACTER_DEFAULTS.handSize, { visible: characterHands }),
      { kind: 'color', key: 'bodyColor', label: '身体颜色', group: '外观', default: (node) => FRUIT_SPECS[characterFruitOf(node)].colors.body },
      characterPct('ballRoughness', '球面粗糙度', '外观', 5, 100, FRUIT_SPECS.glassesBall.roughness * 100, { visible: roundCharacter }),
      characterPct('ballGrain', '球面细纹', '外观', 0, 100, BALL.grain, { visible: roundCharacter }),
      { kind: 'color', key: 'handColor', label: '手的颜色', group: '外观', default: (node) => FRUIT_SPECS[characterFruitOf(node)].colors.hand, visible: characterHands },
      { kind: 'bool', key: 'leaf', label: '叶子 / 萼片 / 果柄 / 鳞片', group: '外观', default: CHARACTER_DEFAULTS.leaf, visible: (node) => !roundCharacter(node) },
      {
        kind: 'color',
        key: 'leafColor',
        label: '叶子颜色',
        group: '外观',
        default: (node) => FRUIT_SPECS[characterFruitOf(node)].colors.leaf,
        visible: characterLeaf
      },
      { kind: 'bool', key: 'castShadow', label: '投射投影', group: '投影', default: CHARACTER_DEFAULTS.castShadow }
    ],
    note:
      '「角色造型」可选择五个表情球或六种水果，切换时保留动作和关键帧。原点在脚底。' +
      '红球的立体镜框和镜腿可在「3D 眼镜」里调整。绿色与紫色球可调头侧符号，黄色球可调单眼眨眼。球形角色打开「显示双手」后可使用手势。' +
      '让它走：在不同时间给「位置」打关键帧，它按「每跳时长」一跳一跳地赶过去，每一跳落在路线上（起跳前蹲一下、落地压扁再弹回，身体往前进的方向倾）。' +
      '表情：开心、惊讶、难过、生气（压眼皮、青筋、冒气）、大哭（><、流眼泪）、晕（转圈眼、头上绕星星）、爱心眼、星星眼、害羞（脸红、对手指）、' +
      '困（眼皮打架、冒 Z）、尴尬（流汗、挠头）、得意（半睁眼、歪嘴笑）、调皮（眨眼吐舌）、害怕（发抖）、无语（-_-、三道黑线），' +
      '每种 0–100 可以混着用、都能打关键帧；下面「表情」一排按钮在播放头这一帧切过去（自动记关键帧，前面 0.2 秒过渡）。' +
      '口播：点下面「按口播生成嘴型」，按口播的转写和音量把嘴型烘焙成「张嘴」「嘴宽」关键帧（3D合成里面放着口播就用它，没有就用片段在时间线上同一时段的口播）；' +
      '不需要对上声音时，把「说话」打到 100，嘴就按音节自动一张一合。' +
      '手势：挥手、指向（讲解时指着画面一侧，眼睛也跟着看过去）、摊手介绍、举手欢呼、托腮思考、鼓掌、打字（两只手伸到身前敲键盘），「手势幅度」打关键帧从垂手过渡过去。' +
      '一段时间换一种手势写「手势时间轴」：「0 idle | 1.2 wave | 4 present:left | 6.5 type」（秒 手势，:left / :right 选手），换的那一刻把「手势幅度」打到 0 就是先垂手再换。' +
      '受光和模型一样：有灯光、天气大气就按它们照，都没有时按中性的影棚光'
  },
  {
    type: 'rig',
    label: '骨骼角色',
    category: 'character',
    desc: '带骨骼的角色（内置小桔、简笔小人，或 Blender 导出的骨骼角色 glb / fbx）：动作按时间轴播，脸是画出来的表情（三渲二动画用）',
    inputs: [],
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    variants: [
      { id: 'kid', label: '简笔小人 · 站着', desc: '大圆头、火柴棍胳膊腿、草帽：站着呼吸、自动眨眼', params: { file: TOON_KID_FILE, scale: 30, positionY: -220, actions: '0 idle', expressions: '0 neutral' } },
      { id: 'xiaoju', label: '小桔 · 橘色夹克', desc: '偏分短发的讲解员，独立墨线表情、口型和骨骼动作', params: { ...XIAOJU_PRESET } },
      { id: 'talk', label: '简笔小人 · 口播', desc: '边说话边比划（嘴一张一合）', params: { file: TOON_KID_FILE, scale: 30, positionY: -220, actions: '0 talk', expressions: '0 happy', talk: 100 } },
      { id: 'panic', label: '简笔小人 · 惊慌', desc: '举着手乱挥、发抖，一脸害怕', params: { file: TOON_KID_FILE, scale: 30, positionY: -220, actions: '0 panic', expressions: '0 scared' } },
      { id: 'walk', label: '简笔小人 · 走路', desc: '沿面朝方向走，手排位置关键帧优先', params: { file: TOON_KID_FILE, scale: 30, positionX: -330, positionY: -220, rotationY: 78, actions: '0 walk | 3 idle', expressions: '0 neutral' } },
      { id: 'run', label: '简笔小人 · 跑步', desc: '加速跑过画面，收步站稳', params: { file: TOON_KID_FILE, scale: 30, positionX: -440, positionY: -220, rotationY: 82, actions: '0 run | 1.5 idle', expressions: '0 happy' } },
      { id: 'farmer', label: '农夫（胡子 + 草帽）', desc: '留着小胡子的农夫，背带裤', params: { file: TOON_KID_FILE, scale: 30, positionY: -220, actions: '0 idle', kidOutfit: 'farmer', mustache: true, shirtColor: '#e8d2a6', pantsColor: '#6b4a2f' } },
      { id: 'bald', label: '简笔小人 · 不戴帽子', desc: '光着头（露出头发）', params: { file: TOON_KID_FILE, scale: 30, positionY: -220, actions: '0 idle', hat: false } }
    ],
    params: [
      { kind: 'file', key: 'file', label: '角色（模型文件）', group: '角色', visible: legacyRig, default: RIG_DEFAULTS.file, title: '选带骨骼的角色（glb / gltf / fbx / blend）', filters: MODEL_FILE_FILTERS, role: 'model' },
      ...objectTransformParams('变换'),
      {
        kind: 'text',
        key: 'actions',
        label: '动作（时间轴：「秒 动作」用 | 分开）',
        group: '动作',
        default: RIG_DEFAULTS.actions
      },
      { kind: 'bool', key: 'autoTravel', label: '走跑跟随位移', group: '动作', visible: (node) => strOf(node, 'file', RIG_DEFAULTS.file) === TOON_KID_FILE, default: RIG_DEFAULTS.autoTravel },
      { kind: 'number', key: 'speed', label: '动作快慢', group: '动作', ...PCT, min: 0, max: 500, default: RIG_DEFAULTS.speed },
      { kind: 'number', key: 'fade', label: '换动作的过渡', group: '动作', unit: 's', step: 0.01, min: 0, max: 2, decimals: 2, default: RIG_DEFAULTS.fade, noKeys: true },
      {
        kind: 'text',
        key: 'expressions',
        label: '表情（时间轴：「秒 表情」用 | 分开）',
        group: '表情',
        visible: legacyRig,
        default: RIG_DEFAULTS.expressions
      },
      { kind: 'number', key: 'talk', label: '说话（嘴自动一张一合）', group: '表情', ...PCT, min: 0, max: 100, default: RIG_DEFAULTS.talk },
      { kind: 'number', key: 'mouthOpen', label: '张嘴（对口型用的关键帧）', group: '表情', ...PCT, min: 0, max: 100, default: 0 },
      { kind: 'bool', key: 'blink', label: '自动眨眼', group: '表情', default: RIG_DEFAULTS.blink },
      ...XIAOJU_EMOTIONS.map(({ key, label }) => characterPct(key, label, '小桔表情', 0, 100, 0, { visible: isXiaoju })),
      characterPct('juGazeX', '视线左右', '五官', -100, 100, 0, { visible: isXiaoju }),
      characterPct('juGazeY', '视线上下', '五官', -100, 100, 0, { visible: isXiaoju }),
      characterPct('juClosed', '闭眼', '五官', 0, 100, 0, { visible: isXiaoju }),
      characterPct('mouthWidth', '嘴宽', '五官', 30, 200, 100, { visible: isXiaoju }),
      characterPct('juStroke', '笔画粗细', '五官', 60, 160, 100, { visible: isXiaoju }),
      { kind: 'bool', key: 'juPin', label: '显示橘子发夹', group: '小桔外观', default: true, visible: isXiaoju },
      ...XIAOJU_COLORS.map(([role, label, base]): ColorParam => ({
        kind: 'color', key: 'ju_' + role, label, group: '小桔外观', default: base,
        visible: (node) => isXiaoju(node) && (role !== 'pin' || boolOf(node, 'juPin', true))
      })),
      {
        kind: 'select', key: 'kidOutfit', label: '角色服饰', group: '外观', default: 'plain',
        visible: (node) => strOf(node, 'file', RIG_DEFAULTS.file) === TOON_KID_FILE,
        options: [
          { value: 'plain', label: '日常' }, { value: 'farmer', label: '农夫 · 背带裤' },
          { value: 'kid', label: '小朋友 · 背包' }, { value: 'worker', label: '工人 · 反光条' },
          { value: 'doctor', label: '医生 · 听诊器' }
        ]
      },
      { kind: 'bool', key: 'mustache', label: '小胡子', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.mustache },
      { kind: 'bool', key: 'hat', label: '戴帽子', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.hat },
      { kind: 'bool', key: 'hair', label: '头发', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.hair },
      { kind: 'color', key: 'skinColor', label: '皮肤', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.skinColor },
      { kind: 'color', key: 'shirtColor', label: '上衣', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.shirtColor },
      { kind: 'color', key: 'pantsColor', label: '裤子', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.pantsColor },
      { kind: 'color', key: 'hatColor', label: '帽子', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.hatColor },
      { kind: 'color', key: 'hatBandColor', label: '帽带', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.hatBandColor },
      { kind: 'color', key: 'hairColor', label: '头发颜色', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.hairColor },
      { kind: 'color', key: 'bootColor', label: '靴子', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.bootColor },
      { kind: 'color', key: 'gloveColor', label: '手套', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.gloveColor },
      { kind: 'color', key: 'limbColor', label: '四肢', group: '外观', visible: legacyRig, default: RIG_DEFAULTS.limbColor },
      ...toonNodeParams('卡通渲染'),
      { kind: 'bool', key: 'flatShading', label: '平直着色（硬边）', group: '卡通渲染', default: false },
      { kind: 'bool', key: 'castShadow', label: '投射投影', group: '投影', default: true },
      { kind: 'bool', key: 'receiveShadow', label: '接受投影（帽檐落在脸上的影子）', group: '投影', default: false }
    ],
    note:
      '带骨骼的三维角色，脸不是建模的五官，是一张画出来的表情贴图（简笔画：小黑点眼睛、一笔眉毛、一条线的嘴），说话时嘴一张一合、自动眨眼。' +
      '内置「简笔小人」（大圆头、火柴棍胳膊腿、白手套、靴子、草帽），自带动作：' + TOON_KID_CLIPS.map((c) => `${c.id} ${c.label}`).join('、') + '。' +
      '动作 / 表情都是时间轴：「0 idle | 2.6 fallBack | 4.1 flail」= 0 秒站着、2.6 秒往后倒、4.1 秒扑腾（秒是片段里的时间，换动作时按「过渡」交叉淡入淡出）；' +
      '表情：' + FACE_EXPRESSIONS.map((e) => `${e.id} ${e.label}`).join('、') + '。' +
      'Blender 的骨骼角色：带骨架导出 glb（或选 .blend 自动转），动作用文件里 Action 的名字（「Armature|Walk」写 walk 就行）；' +
      '骨骼名和简笔小人一样（root、hips、spine、chest、neck、head、upperArm.L / foreArm.L / hand.L、thigh.L / shin.L / foot.L，右边 .R）时，文件里没有的动作借用内置那套；' +
      '名字里带 face / 脸 的网格或材质当「脸」贴表情图（脸那块的 uv 铺满 0–1，脸正中在贴图正中）。' +
      '缩放：内置小人 1.5 米高，缩放 100% = 1500 毫米（1500 像素）高，加进来默认 30%（画面里约 450 像素高）；原点在脚底'
  },
  {
    type: 'light',
    label: '灯光',
    category: 'light',
    desc: '点光、聚光、太阳光、面光、环境光、半球光（照亮模型，能投影）',
    inputs: [],
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    variants: [
      { id: 'point', label: '点光', desc: '灯光 · 一个点往四周照（灯泡）', params: { light: 'point', positionY: 1200, positionZ: 1500 } },
      { id: 'spot', label: '聚光', desc: '灯光 · 一束锥形的光（舞台追光、台灯）', params: { light: 'spot', positionY: 1500, positionZ: 2000, rotationX: -36.9 } },
      { id: 'sun', label: '太阳光', desc: '灯光 · 平行光（只看方向，不看远近）', params: { light: 'sun', positionY: 3000, positionZ: 2000, rotationX: -50, rotationY: 30 } },
      { id: 'area', label: '面光', desc: '灯光 · 一块发光的矩形（柔光箱、窗户）', params: { light: 'area', positionY: 1500, positionZ: 1500, rotationX: -45 } },
      { id: 'ambient', label: '环境光', desc: '灯光 · 到处一样亮的底光（没有方向、没有投影）', params: { light: 'ambient' } },
      { id: 'hemisphere', label: '半球光', desc: '灯光 · 天上一种颜色、地上一种颜色的底光（户外）', params: { light: 'hemisphere' } }
    ],
    params: [
      {
        kind: 'select',
        key: 'light',
        label: '类型',
        group: '灯光',
        options: [
          { value: 'point', label: '点光' },
          { value: 'spot', label: '聚光' },
          { value: 'sun', label: '太阳光（平行光）' },
          { value: 'area', label: '面光' },
          { value: 'ambient', label: '环境光' },
          { value: 'hemisphere', label: '半球光' }
        ],
        default: LIGHT_DEFAULTS.light
      },
      { kind: 'color', key: 'color', label: '颜色', group: '灯光', default: LIGHT_DEFAULTS.color },
      { kind: 'color', key: 'groundColor', label: '地面颜色', group: '灯光', default: LIGHT_DEFAULTS.groundColor, visible: lightIs('hemisphere') },
      {
        kind: 'number',
        key: 'intensity',
        label: '强度',
        group: '灯光',
        step: 0.05,
        min: 0,
        max: 1000000,
        decimals: 3,
        default: (node) => LIGHT_INTENSITY[lightKindOf(node)]
      },
      { kind: 'number', key: 'range', label: '照多远（0 = 不限）', group: '灯光', ...MM, min: 0, default: LIGHT_DEFAULTS.range, visible: lightIs('point', 'spot') },
      { kind: 'number', key: 'angle', label: '张角', group: '灯光', ...DEG, min: 1, max: 179, default: LIGHT_DEFAULTS.angle, visible: lightIs('spot') },
      { kind: 'number', key: 'blend', label: '边缘柔和', group: '灯光', ...PCT, min: 0, max: 100, default: LIGHT_DEFAULTS.blend, visible: lightIs('spot') },
      { kind: 'number', key: 'width', label: '宽', group: '灯光', ...MM, min: 1, default: LIGHT_DEFAULTS.width, visible: lightIs('area') },
      { kind: 'number', key: 'height', label: '高', group: '灯光', ...MM, min: 1, default: LIGHT_DEFAULTS.height, visible: lightIs('area') },
      ...vec3('position', '位置', '变换', { visible: lightPlaced }),
      ...vec3('rotation', '旋转', '变换', { ...DEG, visible: lightAimed }),
      { kind: 'bool', key: 'castShadow', label: '投影', group: '投影', default: LIGHT_DEFAULTS.castShadow, visible: lightShadowed },
      {
        kind: 'number',
        key: 'shadowSoftness',
        label: '投影柔和',
        group: '投影',
        step: 0.05,
        min: 0,
        max: 20,
        decimals: 2,
        default: LIGHT_DEFAULTS.shadowSoftness,
        visible: lightShadowOn
      }
    ],
    note:
      '灯光只照模型（平面上的图照旧原样显示，和 2D 一样）。旋转都是 0 时灯朝画面里照（和镜头看的方向一样），旋转 X 往负数调就往下照；聚光、面光、太阳光看旋转，点光只看位置。' +
      '强度用物理单位：点光 / 聚光是坎德拉（按米算远近衰减），太阳光是勒克斯，面光是尼特。灯放进空物体或导入的模型组里时，组整体缩小了灯的亮度不变。' +
      '也可以加「天气大气」：天空、太阳光、天空环境光一次给齐'
  },
  {
    type: 'atmosphere',
    label: '天气大气',
    category: 'light',
    desc: '天空、太阳（光和投影）、天空环境光、雾、雨雪：晴天 / 阴天 / 黄昏 / 夜晚…',
    inputs: [],
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    variants: [
      { id: 'clear', label: '晴天', desc: '天气大气 · 晴空、太阳高照', params: { turbidity: 2, rayleigh: 1.2, mieCoefficient: 0.4, sunElevation: 45 } },
      { id: 'cloudy', label: '多云', desc: '天气大气 · 天有点雾蒙蒙（再加一层「动态云层」）', params: { turbidity: 4.5, rayleigh: 1.8, mieCoefficient: 0.9, sunElevation: 38 } },
      {
        id: 'overcast',
        label: '阴天',
        desc: '天气大气 · 灰白的天、光很软、没有硬投影',
        params: { turbidity: 12, rayleigh: 3, mieCoefficient: 2.5, mieDirectionalG: 50, skyBrightness: 70, sunIntensity: 1.2, sunShadow: false, sunDisk: false, sunElevation: 40 }
      },
      {
        id: 'sunset',
        label: '黄昏',
        desc: '天气大气 · 太阳贴着地平线，天边一片橙红',
        params: { sunElevation: 4, sunAzimuth: 20, turbidity: 6, rayleigh: 2.5, mieCoefficient: 0.6, mieDirectionalG: 85 }
      },
      {
        id: 'night',
        label: '夜晚',
        desc: '天气大气 · 太阳落下去了，满天星星',
        params: { sunElevation: -12, stars: true, starBrightness: 120, sunLight: false, envIntensity: 60 }
      },
      {
        id: 'foggy',
        label: '雾天',
        desc: '天气大气 · 浓雾，远处的东西看不清',
        params: { turbidity: 12, rayleigh: 2, mieCoefficient: 3, mieDirectionalG: 60, fog: true, fogVisibility: 400, fogHeight: 120, sunIntensity: 1, sunShadow: false, skyBrightness: 85 }
      },
      {
        id: 'rain',
        label: '雨天',
        desc: '天气大气 · 阴天下雨（雨丝 + 薄雾）',
        params: {
          turbidity: 12,
          rayleigh: 3,
          mieCoefficient: 2.5,
          mieDirectionalG: 50,
          skyBrightness: 60,
          sunIntensity: 0.8,
          sunShadow: false,
          sunDisk: false,
          fog: true,
          fogVisibility: 1500,
          precipitation: 'rain',
          precipIntensity: 70
        }
      },
      {
        id: 'snow',
        label: '雪天',
        desc: '天气大气 · 下雪，地面发白',
        params: {
          turbidity: 9,
          rayleigh: 2.5,
          mieCoefficient: 2,
          skyBrightness: 85,
          sunIntensity: 1.2,
          sunShadow: false,
          sunDisk: false,
          groundColor: '#d8dde3',
          precipitation: 'snow',
          precipIntensity: 55
        }
      }
    ],
    params: [
      { kind: 'bool', key: 'sky', label: '画天空', group: '天空', default: atmo('sky') },
      { kind: 'number', key: 'turbidity', label: '浑浊度', group: '天空', step: 0.02, min: 1, max: 20, decimals: 2, default: atmo('turbidity') },
      { kind: 'number', key: 'rayleigh', label: '瑞利散射（蓝天）', group: '天空', step: 0.01, min: 0, max: 6, decimals: 2, default: atmo('rayleigh') },
      { kind: 'number', key: 'mieCoefficient', label: '米氏散射（雾气）', group: '天空', step: 0.01, min: 0, max: 10, decimals: 2, default: atmo('mieCoefficient') },
      { kind: 'number', key: 'mieDirectionalG', label: '日晕集中', group: '天空', ...PCT, min: 0, max: 99.9, default: atmo('mieDirectionalG') },
      { kind: 'number', key: 'skyBrightness', label: '天空亮度', group: '天空', ...PCT, min: 0, max: 1000, default: atmo('skyBrightness') },
      { kind: 'color', key: 'groundColor', label: '地平线以下', group: '天空', default: atmo('groundColor'), visible: skyOn },
      { kind: 'bool', key: 'stars', label: '星星（太阳落下后）', group: '天空', default: atmo('stars'), visible: skyOn },
      { kind: 'number', key: 'starBrightness', label: '星星亮度', group: '天空', ...PCT, min: 0, max: 1000, default: atmo('starBrightness'), visible: starsOn },
      { kind: 'number', key: 'sunElevation', label: '太阳高度', group: '太阳', ...DEG, min: -90, max: 90, default: atmo('sunElevation') },
      { kind: 'number', key: 'sunAzimuth', label: '太阳方位', group: '太阳', ...DEG, default: atmo('sunAzimuth') },
      { kind: 'bool', key: 'sunLight', label: '太阳光（照模型）', group: '太阳', default: atmo('sunLight') },
      { kind: 'number', key: 'sunIntensity', label: '太阳光强度', group: '太阳', step: 0.01, min: 0, max: 100, decimals: 2, default: atmo('sunIntensity'), visible: sunLightOn },
      { kind: 'bool', key: 'sunColorAuto', label: '光色跟着高度变', group: '太阳', default: atmo('sunColorAuto'), visible: sunLightOn },
      { kind: 'color', key: 'sunColor', label: '太阳光颜色', group: '太阳', default: atmo('sunColor'), visible: (node) => sunLightOn(node) && sunColorManual(node) },
      { kind: 'bool', key: 'sunShadow', label: '太阳投影', group: '太阳', default: atmo('sunShadow'), visible: sunLightOn },
      { kind: 'bool', key: 'sunDisk', label: '画出太阳', group: '太阳', default: atmo('sunDisk'), visible: skyOn },
      { kind: 'number', key: 'sunSize', label: '太阳大小', group: '太阳', ...PCT, min: 5, max: 3000, default: atmo('sunSize'), visible: sunDiskOn },
      { kind: 'bool', key: 'envLight', label: '天空环境光（照模型）', group: '环境光', default: atmo('envLight') },
      { kind: 'number', key: 'envIntensity', label: '环境光强度', group: '环境光', ...PCT, min: 0, max: 1000, default: atmo('envIntensity'), visible: envOn },
      { kind: 'bool', key: 'fog', label: '雾', group: '雾', default: atmo('fog') },
      { kind: 'number', key: 'fogVisibility', label: '能见度（米）', group: '雾', step: 1, min: 1, max: 100000, decimals: 0, default: atmo('fogVisibility'), visible: fogOn },
      { kind: 'number', key: 'fogHeight', label: '雾的厚度（米）', group: '雾', step: 1, min: 1, max: 100000, decimals: 0, default: atmo('fogHeight'), visible: fogOn },
      { kind: 'bool', key: 'fogColorAuto', label: '雾色跟着天空', group: '雾', default: atmo('fogColorAuto'), visible: fogOn },
      { kind: 'color', key: 'fogColor', label: '雾的颜色', group: '雾', default: atmo('fogColor'), visible: fogColorManual },
      { kind: 'bool', key: 'fogPlanes', label: '雾也盖住平面', group: '雾', default: atmo('fogPlanes'), visible: fogOn },
      {
        kind: 'select',
        key: 'precipitation',
        label: '降水',
        group: '雨雪',
        options: [
          { value: 'none', label: '无' },
          { value: 'rain', label: '下雨' },
          { value: 'snow', label: '下雪' }
        ],
        default: atmo('precipitation')
      },
      { kind: 'number', key: 'precipIntensity', label: '大小（密度）', group: '雨雪', ...PCT, min: 0, max: 100, default: atmo('precipIntensity'), visible: precipOn },
      { kind: 'number', key: 'precipWind', label: '风吹斜（度）', group: '雨雪', ...DEG, min: -80, max: 80, default: atmo('precipWind'), visible: precipOn },
      { kind: 'number', key: 'precipSpeed', label: '下落速度', group: '雨雪', ...PCT, min: 0, max: 1000, default: atmo('precipSpeed'), visible: precipOn },
      { kind: 'number', key: 'precipSize', label: '雨丝 / 雪花大小', group: '雨雪', ...PCT, min: 5, max: 1000, default: atmo('precipSize'), visible: precipOn },
      { kind: 'number', key: 'precipOpacity', label: '不透明度', group: '雨雪', ...PCT, min: 0, max: 100, default: atmo('precipOpacity'), visible: precipOn }
    ],
    note:
      '接进合并3D（和别的物体一样），一个场景只用最上面那个（合并3D 的输入号最小的）。天空按大气散射算（太阳越低越红、浑浊度越高越白），画在所有东西后面 —— 画了天空的 3D合成是不透明的，' +
      '想把天空换到实拍素材上就关掉「画天空」只留光照、雾、雨雪。太阳方位：0° = 太阳在镜头正前方（逆光），90° = 右边，180° = 在镜头背后（顺光）。' +
      '「太阳光」照模型、能投影；「天空环境光」让模型的暗面带上天空的颜色、反射里映出天空。雾按距离和高度变浓（米）；雨雪盖在画面最上面。' +
      '参数都能打关键帧：太阳高度打两帧就是日出日落'
  },
  {
    type: 'studio',
    label: '白色影棚',
    category: 'light',
    desc: '无缝影棚：纯白的底和地面融成一片，地上只留柔和的投影，带影棚环境光和一盏主光',
    inputs: [],
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    variants: [
      { id: 'white', label: '白色无缝', desc: '白色影棚 · 纯白地面和背景融成一片，投影柔和', params: {} },
      { id: 'warm', label: '暖白', desc: '白色影棚 · 米白的底、暖一点的主光', params: { background: '#f7f1e8', shadowColor: '#4a3a2c', keyColor: '#fff1dc' } },
      { id: 'cool', label: '浅灰', desc: '白色影棚 · 浅冷灰的底，投影深一点', params: { background: '#eceff3', shadowColor: '#1f2633', shadowOpacity: 42, keyColor: '#f4f8ff' } },
      { id: 'shadowOnly', label: '只留投影', desc: '白色影棚 · 透明底，只把投影叠到下面的画面上', params: { backdrop: 'none' } }
    ],
    params: [
      {
        kind: 'select',
        key: 'backdrop',
        label: '底',
        group: '背景',
        options: [
          { value: 'color', label: '纯色（地面和背景一个颜色）' },
          { value: 'none', label: '透明（只留投影）' }
        ],
        default: studioOf('backdrop')
      },
      { kind: 'color', key: 'background', label: '底色（地面、背景）', group: '背景', default: studioOf('background'), visible: studioBackdrop },
      { kind: 'number', key: 'floorY', label: '地面高度', group: '地面', ...MM, default: studioOf('floorY') },
      { kind: 'bool', key: 'floorShadow', label: '地面接投影', group: '地面', default: studioOf('floorShadow') },
      { kind: 'number', key: 'shadowOpacity', label: '投影浓度', group: '地面', ...PCT, min: 0, max: 100, default: studioOf('shadowOpacity'), visible: studioShadow },
      { kind: 'color', key: 'shadowColor', label: '投影颜色', group: '地面', default: studioOf('shadowColor'), visible: studioShadow },
      { kind: 'number', key: 'shadowSoftness', label: '投影柔和', group: '地面', step: 0.05, min: 0, max: 20, decimals: 2, default: studioOf('shadowSoftness'), visible: studioShadow },
      { kind: 'number', key: 'contactShadow', label: '贴地处投影更实', group: '地面', ...PCT, min: 0, max: 100, default: studioOf('contactShadow'), visible: studioShadow },
      { kind: 'bool', key: 'keyLight', label: '主光（照模型、投影）', group: '主光', default: studioOf('keyLight') },
      { kind: 'number', key: 'keyIntensity', label: '主光强度', group: '主光', step: 0.01, min: 0, max: 20, decimals: 2, default: studioOf('keyIntensity'), visible: studioKey },
      { kind: 'color', key: 'keyColor', label: '主光颜色', group: '主光', default: studioOf('keyColor'), visible: studioKey },
      { kind: 'number', key: 'keyElevation', label: '主光高度', group: '主光', ...DEG, min: 1, max: 90, default: studioOf('keyElevation'), visible: studioKey },
      { kind: 'number', key: 'keyAzimuth', label: '主光方位', group: '主光', ...DEG, default: studioOf('keyAzimuth'), visible: studioKey },
      { kind: 'bool', key: 'keyShadow', label: '主光投影', group: '主光', default: studioOf('keyShadow'), visible: studioKey },
      { kind: 'number', key: 'envIntensity', label: '影棚环境光', group: '环境光', ...PCT, min: 0, max: 1000, default: studioOf('envIntensity') }
    ],
    note:
      '接进合并3D，一个场景只用最上面那个。底色把整个画面铺满（地面和背景是同一个颜色，看不出地平线），地面本身不画，只画落在上面的投影 —— 「地面接投影」关掉就只剩底色。' +
      '地上的投影来自主光（模型身上的投影也是它）；「投影柔和」越大越散。主光方位和天气大气一样：0° = 镜头正前方（逆光），90° = 右边，180° = 镜头背后（顺光）。' +
      '「影棚环境光」是一圈柔光箱的反射（让模型的高光、反光好看），0 = 关掉。底选「透明」时整个 3D合成只留模型和投影，叠在下面轨道的画面上。' +
      '和天气大气一起用时，天空画在底色上面、天空的环境光优先'
  },
  {
    type: 'clouds',
    label: '动态云层',
    category: 'light',
    desc: '一层会飘、会变的体积云（积云 / 层云 / 卷云 / 暴风云）',
    inputs: [],
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    variants: [
      { id: 'cumulus', label: '积云', desc: '动态云层 · 一团团的白云（晴天）', params: { cloudType: 'cumulus' } },
      { id: 'stratus', label: '层云', desc: '动态云层 · 低低的一整片（阴天）', params: { cloudType: 'stratus', coverage: 80, density: 40, altitude: 800, thickness: 500, windSpeed: 5 } },
      { id: 'cirrus', label: '卷云', desc: '动态云层 · 高空丝状的薄云', params: { cloudType: 'cirrus', coverage: 55, density: 60, altitude: 8000, thickness: 300, windSpeed: 25 } },
      {
        id: 'storm',
        label: '暴风云',
        desc: '动态云层 · 又厚又暗的积雨云',
        params: { cloudType: 'storm', coverage: 72, density: 95, altitude: 900, thickness: 4500, brightness: 70, shadowColor: '#3a404c', windSpeed: 12 }
      }
    ],
    params: [
      {
        kind: 'select',
        key: 'cloudType',
        label: '云的类型',
        group: '云',
        options: [
          { value: 'cumulus', label: '积云（一团团）' },
          { value: 'stratus', label: '层云（一整片）' },
          { value: 'cirrus', label: '卷云（高空丝状）' },
          { value: 'storm', label: '暴风云（厚、暗）' }
        ],
        default: CLOUD_DEFAULTS.cloudType
      },
      { kind: 'number', key: 'coverage', label: '覆盖率', group: '云', ...PCT, min: 0, max: 100, default: CLOUD_DEFAULTS.coverage },
      { kind: 'number', key: 'density', label: '密度', group: '云', ...PCT, min: 0, max: 500, default: CLOUD_DEFAULTS.density },
      { kind: 'number', key: 'altitude', label: '云底高度（米）', group: '云', step: 2, min: 0, max: 20000, decimals: 0, default: CLOUD_DEFAULTS.altitude },
      { kind: 'number', key: 'thickness', label: '厚度（米）', group: '云', step: 2, min: 10, max: 15000, decimals: 0, default: CLOUD_DEFAULTS.thickness },
      { kind: 'number', key: 'scale', label: '云团大小', group: '云', ...PCT, min: 5, max: 2000, default: CLOUD_DEFAULTS.scale },
      { kind: 'number', key: 'detail', label: '边缘细节', group: '云', ...PCT, min: 0, max: 100, default: CLOUD_DEFAULTS.detail },
      { kind: 'number', key: 'seed', label: '种子', group: '云', step: 0.05, min: 0, max: 99999, decimals: 0, default: CLOUD_DEFAULTS.seed, noKeys: true },
      { kind: 'number', key: 'windSpeed', label: '风速（米 / 秒）', group: '动态', step: 0.1, min: 0, max: 300, decimals: 1, default: CLOUD_DEFAULTS.windSpeed },
      { kind: 'number', key: 'windDirection', label: '风向', group: '动态', ...DEG, default: CLOUD_DEFAULTS.windDirection },
      { kind: 'number', key: 'evolution', label: '自己变化快慢', group: '动态', ...PCT, min: 0, max: 1000, default: CLOUD_DEFAULTS.evolution },
      { kind: 'number', key: 'brightness', label: '亮度', group: '外观', ...PCT, min: 0, max: 500, default: CLOUD_DEFAULTS.brightness },
      { kind: 'color', key: 'shadowColor', label: '暗部颜色', group: '外观', default: CLOUD_DEFAULTS.shadowColor },
      { kind: 'number', key: 'opacity', label: '不透明度', group: '外观', ...PCT, min: 0, max: 100, default: CLOUD_DEFAULTS.opacity }
    ],
    note:
      '接进合并3D，一个场景最多叠三层（卷云在上、积云在中间…；多了只取最上面三层）。云是体积的：沿视线一层层算密度和自阴影，逆着太阳看边上会亮，摄像机动、云有远近视差。' +
      '高度、厚度按米（场景 1 毫米 = 1 像素，摄像机就在离地几米的地方）。风把整层云往风向那边吹（0° = 往镜头里飘），「自己变化」让云慢慢变形、聚散。' +
      '光照跟着天气大气的太阳走（没有天气大气时按一个下午的太阳）；没有天空时云按透明度盖在下面的画面上（给实拍素材加云）'
  },
  {
    type: 'group',
    label: '节点组',
    category: 'group',
    desc: '几个节点收成一个：双击进去改，Tab 进 / 出',
    inputs: [],
    outputs: [],
    params: [],
    hidden: true,
    note:
      '在节点区选中几个节点按 Ctrl+G 打组，Ctrl+Alt+G 解组；双击组（或选中按 Tab）进去改，Tab / Esc 出来，顶上的路径点哪一层回哪一层。' +
      '组外面看到的插口就是组里面接到外面的线；在组里面把插口拖到左右两边的「组输入 / 组输出」上，可以多露一个插口出来。' +
      '视口里：没进组时点中组里的任何东西，选中的是整个组（操纵器拖的是组里的「根」空物体）；进了组只能选组里的东西。' +
      '组的出现时间段（关键帧时间线上的片段条）管组里所有东西'
  },
  {
    type: 'curve',
    label: '曲线',
    category: 'curve',
    desc: '一条曲线：接到「曲线实例」上，沿着它摆东西',
    inputs: [],
    outputs: [{ id: 'curve', label: '曲线', type: 'curve' }],
    variants: [
      { id: 'line', label: '直线', desc: '曲线 · 横穿画面的一条直线', params: { shape: 'line', plane: 'xy' } },
      { id: 'arc', label: '圆弧', desc: '曲线 · 平躺在地面上的半圆，弧面朝着摄像机', params: { shape: 'arc', plane: 'xz' } },
      { id: 'circle', label: '圆环', desc: '曲线 · 平躺在地面上的圆（转盘、环绕一圈的卡片），也能拉成椭圆', params: { shape: 'circle', plane: 'xz' } },
      { id: 'spiral', label: '螺旋', desc: '曲线 · 一圈圈往上升的螺旋（高度设成 0 就是平面上的螺线）', params: { shape: 'spiral', plane: 'xz' } },
      { id: 'wave', label: '波浪', desc: '曲线 · 正弦波（给相位打关键帧就流动起来）', params: { shape: 'wave', plane: 'xy' } },
      { id: 'polygon', label: '多边形', desc: '曲线 · 正多边形 / 星形，可以倒圆角', params: { shape: 'polygon', plane: 'xy' } },
      { id: 'rect', label: '矩形', desc: '曲线 · 矩形 / 圆角矩形', params: { shape: 'rect', plane: 'xy' } },
      { id: 'free', label: '自由曲线', desc: '曲线 · 自己摆点：视口里按 Tab 拖点、点线加点', params: { shape: 'free', plane: 'xy' } }
    ],
    params: [
      { kind: 'select', key: 'shape', label: '形状', group: '形状', options: CURVE_SHAPE_OPTIONS, default: CURVE_DEFAULTS.shape },
      {
        kind: 'select',
        key: 'plane',
        label: '所在的面',
        group: '形状',
        options: [
          { value: 'xy', label: '画面（正对摄像机）' },
          { value: 'xz', label: '地面（平躺）' },
          { value: 'yz', label: '侧面（竖着，朝左右）' }
        ],
        default: CURVE_DEFAULTS.plane
      },
      { kind: 'bool', key: 'reverse', label: '反转方向', group: '形状', default: CURVE_DEFAULTS.reverse },
      { kind: 'number', key: 'length', label: '长度', group: '尺寸', ...MM, min: 0, default: (node, size) => curveSized(node, size).length, visible: shapeIs('line', 'wave') },
      {
        kind: 'number',
        key: 'radius',
        label: '半径',
        group: '尺寸',
        ...MM,
        min: 0,
        default: (node, size) => curveSized(node, size).radius,
        visible: shapeIs('arc', 'circle', 'spiral', 'polygon')
      },
      { kind: 'number', key: 'radiusY', label: '纵向半径', group: '尺寸', ...MM, min: 0, default: followRadius, visible: shapeIs('circle') },
      { kind: 'number', key: 'endRadius', label: '终点半径', group: '尺寸', ...MM, min: 0, default: followRadius, visible: shapeIs('spiral') },
      { kind: 'number', key: 'sweep', label: '张开角度', group: '尺寸', ...DEG, min: 0, max: 360, default: CURVE_DEFAULTS.sweep, visible: shapeIs('arc') },
      { kind: 'number', key: 'centerAngle', label: '弧的正中朝向', group: '尺寸', ...DEG, default: CURVE_DEFAULTS.centerAngle, visible: shapeIs('arc') },
      {
        kind: 'number',
        key: 'startAngle',
        label: '起点角度',
        group: '尺寸',
        ...DEG,
        default: (node, size) => curveSized(node, size).startAngle,
        visible: shapeIs('circle', 'spiral', 'polygon')
      },
      { kind: 'number', key: 'turns', label: '圈数', group: '尺寸', step: 0.01, min: 0, max: 50, decimals: 2, default: CURVE_DEFAULTS.turns, visible: shapeIs('spiral') },
      { kind: 'number', key: 'rise', label: '升高', group: '尺寸', ...MM, default: (node, size) => curveSized(node, size).rise, visible: shapeIs('spiral') },
      { kind: 'number', key: 'amplitude', label: '振幅', group: '尺寸', ...MM, default: (node, size) => curveSized(node, size).amplitude, visible: shapeIs('wave') },
      { kind: 'number', key: 'cycles', label: '周期数', group: '尺寸', step: 0.01, min: 0, max: 100, decimals: 2, default: CURVE_DEFAULTS.cycles, visible: shapeIs('wave') },
      { kind: 'number', key: 'phase', label: '相位', group: '尺寸', ...DEG, default: CURVE_DEFAULTS.phase, visible: shapeIs('wave') },
      { kind: 'number', key: 'sides', label: '边数', group: '尺寸', step: 0.05, min: 3, max: 64, decimals: 0, default: CURVE_DEFAULTS.sides, visible: shapeIs('polygon') },
      { kind: 'number', key: 'inner', label: '星形内角', group: '尺寸', ...PCT, min: 1, max: 100, default: CURVE_DEFAULTS.inner, visible: shapeIs('polygon') },
      { kind: 'number', key: 'rectWidth', label: '宽', group: '尺寸', ...MM, min: 0, default: (node, size) => curveSized(node, size).rectWidth, visible: shapeIs('rect') },
      { kind: 'number', key: 'rectHeight', label: '高', group: '尺寸', ...MM, min: 0, default: (node, size) => curveSized(node, size).rectHeight, visible: shapeIs('rect') },
      { kind: 'bool', key: 'smooth', label: '平滑', group: '尺寸', default: CURVE_DEFAULTS.smooth, visible: shapeIs('free') },
      { kind: 'bool', key: 'closed', label: '闭合', group: '尺寸', default: CURVE_DEFAULTS.closed, visible: shapeIs('free') },
      { kind: 'number', key: 'cornerRadius', label: '圆角', group: '尺寸', ...MM, min: 0, default: CURVE_DEFAULTS.cornerRadius, visible: curveCornered },
      ...transformParams('变换')
    ],
    note:
      '曲线本身不出画面：接到「曲线实例」的曲线口上，接进来的平面、文字就沿着它摆开。选中曲线时视口里看得到它（粉色的线），' +
      '能拿操纵器或 G / R / S 挪动、转动、缩放整条曲线。「所在的面」：画面 = 正对摄像机，地面 = 平躺（转盘那样），侧面 = 竖着朝左右（滚筒那样）。' +
      '曲线有方向（从起点走到终点），实例按这个方向排，「反转方向」倒过来走。自由曲线在视口里按 Tab 编辑点：拖点挪位置（Shift+拖沿着面的法线挪），' +
      '点线加点，Ctrl+点在末尾加点，右键 / Delete 删点；别的形状点「转成自由曲线」就能一个个点改'
  },
  {
    type: 'curveInstance',
    label: '曲线实例',
    category: 'curve',
    desc: '接进来的 3D 对象沿曲线摆开：跟着曲线转、平面还能顺着曲线弯',
    inputs: [{ id: 'curve', label: '曲线', type: 'curve' }],
    multiInput: 'scene',
    outputs: [{ id: 'scene', label: '3D 场景', type: 'scene' }],
    params: [
      ...transformParams('整体', '整体缩放'),
      {
        kind: 'select',
        key: 'distribute',
        label: '摆法',
        group: '分布',
        options: [
          { value: 'count', label: '按数量（均匀摆开）' },
          { value: 'spacing', label: '按间距' },
          { value: 'points', label: '放在控制点上' }
        ],
        default: CURVE_INSTANCE_DEFAULTS.distribute
      },
      {
        kind: 'number',
        key: 'count',
        label: '数量',
        group: '分布',
        step: 0.05,
        min: 1,
        max: CURVE_INSTANCE_MAX,
        decimals: 0,
        default: CURVE_INSTANCE_DEFAULTS.count,
        visible: distributeIs('count')
      },
      { kind: 'number', key: 'spacing', label: '间距', group: '分布', ...MM, min: 1, default: (_node, size) => curveInstanceSpacing(size), visible: distributeIs('spacing') },
      { kind: 'number', key: 'start', label: '起点', group: '分布', ...PCT, min: 0, max: 100, default: CURVE_INSTANCE_DEFAULTS.start },
      { kind: 'number', key: 'end', label: '终点', group: '分布', ...PCT, min: 0, max: 100, default: CURVE_INSTANCE_DEFAULTS.end },
      { kind: 'number', key: 'offset', label: '沿曲线偏移', group: '偏移', ...PCT, default: CURVE_INSTANCE_DEFAULTS.offset },
      { kind: 'bool', key: 'loop', label: '首尾循环', group: '偏移', default: CURVE_INSTANCE_DEFAULTS.loop },
      ...vec3('offsetPosition', '偏移', '偏移'),
      {
        kind: 'select',
        key: 'align',
        label: '朝向',
        group: '旋转',
        options: [
          { value: 'auto', label: '自动（画面里的贴着面，地面 / 侧面的立起来）' },
          { value: 'stand', label: '立在曲线上（转盘上的卡片那样）' },
          { value: 'flat', label: '贴着曲线所在的面（沿路径排的字那样）' },
          { value: 'none', label: '不转（只跟着曲线挪位置）' }
        ],
        default: CURVE_INSTANCE_DEFAULTS.align
      },
      { kind: 'number', key: 'roll', label: '绕曲线转', group: '旋转', ...DEG, default: CURVE_INSTANCE_DEFAULTS.roll, visible: curveAligned },
      ...vec3('offsetRotation', '自转', '旋转', DEG),
      { kind: 'bool', key: 'bend', label: '弯曲', group: '弯曲', default: CURVE_INSTANCE_DEFAULTS.bend, visible: curveAligned },
      { kind: 'number', key: 'bendAmount', label: '弯曲程度', group: '弯曲', ...PCT, min: 0, max: 100, default: CURVE_INSTANCE_DEFAULTS.bendAmount, visible: curveBendOn },
      { kind: 'number', key: 'instanceScale', label: '实例大小', group: '实例', unit: '%', step: 0.25, min: 0, decimals: 2, default: CURVE_INSTANCE_DEFAULTS.instanceScale },
      { kind: 'number', key: 'opacity', label: '不透明度', group: '实例', ...PCT, min: 0, max: 100, default: CURVE_INSTANCE_DEFAULTS.opacity },
      {
        kind: 'select',
        key: 'pick',
        label: '用哪个输入',
        group: '实例',
        options: [
          { value: 'cycle', label: '轮流（输入 1、2…再从头来）' },
          { value: 'random', label: '随机（按种子）' }
        ],
        default: CURVE_INSTANCE_DEFAULTS.pick
      },
      { kind: 'number', key: 'stagger', label: '错开', group: '实例动画', unit: '帧', step: 0.1, min: 0, max: 600, decimals: 1, default: CURVE_INSTANCE_DEFAULTS.stagger },
      {
        kind: 'select',
        key: 'staggerOrder',
        label: '出场顺序',
        group: '实例动画',
        options: [
          { value: 'forward', label: '从第一个开始' },
          { value: 'reverse', label: '从最后一个开始' },
          { value: 'random', label: '随机' }
        ],
        default: CURVE_INSTANCE_DEFAULTS.staggerOrder
      },
      { kind: 'number', key: 'offsetScale', label: '缩放', group: '实例动画', unit: '%', step: 0.5, min: 0, decimals: 2, default: 100 },
      { kind: 'number', key: 'offsetOpacity', label: '不透明度', group: '实例动画', ...PCT, min: 0, max: 100, default: 100 },
      { kind: 'number', key: 'randomPosition', label: '随机位移', group: '随机', ...MM, min: 0, default: 0 },
      { kind: 'number', key: 'randomRotation', label: '随机旋转', group: '随机', ...DEG, min: 0, max: 180, default: 0 },
      { kind: 'number', key: 'randomScale', label: '随机缩放', group: '随机', ...PCT, min: 0, max: 100, default: 0 },
      { kind: 'number', key: 'seed', label: '种子', group: '随机', step: 0.05, min: 0, max: 99999, decimals: 0, default: CURVE_INSTANCE_DEFAULTS.seed }
    ],
    note:
      '曲线口接一条曲线，输入口接平面、文字平面、变换3D 组都行（接几个就轮流用几个，也能随机挑）。每个实例的 X 顺着曲线走；' +
      '「立在曲线上」时 Z 朝曲线所在面的法线（地面上就是朝上）、正面（−Y）朝外，「贴着面」时正面（−Y）朝面的法线 —— 偏移、自转都按实例自己的这几个方向算。' +
      '「沿曲线偏移」让整排沿着曲线滑（闭合的曲线转圈；不闭合的打开「首尾循环」从另一头接回来，不然直着滑出去），打两帧关键帧就是传送带、转盘。' +
      '「弯曲」：平面顺着曲线弯过去 —— 平面横着的方向变成沿曲线走的距离，几张平面接在一起就是一面弧形屏、一圈圆柱。' +
      '偏移、自转、实例动画里的数字打了关键帧，每个实例都播这一段，「错开」让后出场的晚几帧再播（照片一张张沿着曲线滑进来）'
  },
  {
    type: 'camera',
    label: '摄像机',
    category: 'camera',
    desc: '焦距、位置、朝向（自由 / 对准 / 环绕）、景深',
    inputs: [],
    outputs: [{ id: 'camera', label: '摄像机', type: 'camera' }],
    params: [
      { kind: 'number', key: 'focal', label: '焦距', group: '镜头', unit: 'mm', step: 0.25, min: 1, max: 1000, decimals: 2, default: DEFAULT_FOCAL_MM },
      {
        kind: 'select',
        key: 'mode',
        label: '朝向',
        group: '位置与朝向',
        options: [
          { value: 'free', label: '自由旋转' },
          { value: 'target', label: '对准目标点' },
          { value: 'orbit', label: '环绕目标点' }
        ],
        default: 'free'
      },
      // 按界面上的轴排（见 SHOWN_AXES）：位置 Y 存在 positionZ 里、取反（默认摄像机在 y = −距离 的地方往 +Y 看）
      { kind: 'number', key: 'positionX', label: '位置 X', group: '位置与朝向', ...MM, default: 0, visible: notOrbit },
      { kind: 'number', key: 'positionZ', label: '位置 Y', group: '位置与朝向', ...MM, default: cameraZ, flip: true, visible: notOrbit },
      { kind: 'number', key: 'positionY', label: '位置 Z', group: '位置与朝向', ...MM, default: 0, visible: notOrbit },
      ...vec3('rotation', '旋转', '位置与朝向', { ...DEG, visible: isFree }),
      ...vec3('target', '目标', '位置与朝向', { visible: hasTarget }),
      { kind: 'number', key: 'orbitRadius', label: '半径', group: '位置与朝向', ...MM, min: 1, default: cameraZ, visible: isOrbit },
      { kind: 'number', key: 'azimuth', label: '水平角', group: '位置与朝向', ...DEG, default: ORBIT_DEFAULTS.azimuth, visible: isOrbit },
      { kind: 'number', key: 'elevation', label: '俯仰角', group: '位置与朝向', ...DEG, min: -89.9, max: 89.9, default: ORBIT_DEFAULTS.elevation, visible: isOrbit },
      { kind: 'bool', key: 'dof', label: '景深', group: '景深', default: false },
      { kind: 'number', key: 'focusDistance', label: '对焦距离', group: '景深', ...MM, min: 1, default: focusDefault, visible: dofOn },
      { kind: 'number', key: 'fStop', label: '光圈 f/', group: '景深', step: 0.05, min: 0.5, max: 64, decimals: 2, default: 2.8, visible: dofOn }
    ],
    note:
      '默认位置让 y=0 的平面正好铺满画面（和 2D 里像素对齐）。环绕目标点：转一圈只要给水平角打两帧（0° → 360°）。' +
      '景深只在输出画面和导出里算，3D 视口里不显示'
  },
  {
    type: 'cameraTrack',
    label: '摄像机跟踪',
    category: 'camera',
    desc: '点云跟踪视频里的镜头运动，解出每一帧的摄像机',
    inputs: [{ id: 'image', label: '素材', type: 'image' }],
    outputs: [{ id: 'camera', label: '摄像机', type: 'camera' }],
    params: [
      {
        kind: 'select',
        key: 'solver',
        label: '跟踪器',
        group: '跟踪设置',
        options: [
          { value: 'colmap', label: 'COLMAP（推荐：推拉、走动、航拍都能解）' },
          { value: 'builtin', label: '内置（快，只适合摇镜头 / 固定机位）' }
        ],
        default: CAMERA_TRACK_DEFAULTS.solver
      },
      {
        kind: 'select',
        key: 'quality',
        label: '精细度',
        group: '跟踪设置',
        options: [
          { value: 'fast', label: '快（先看个大概：长边 960，重建少两轮）' },
          { value: 'standard', label: '标准（长边 1280、每帧 2000 个特征点）' },
          { value: 'fine', label: '精细（长边 1600、每帧 4000 个特征点，慢一倍）' }
        ],
        default: CAMERA_TRACK_DEFAULTS.quality
      },
      { kind: 'bool', key: 'zoom', label: '镜头在变焦', group: '跟踪设置', default: CAMERA_TRACK_DEFAULTS.zoom },
      {
        kind: 'select',
        key: 'focalMode',
        label: '镜头焦距',
        group: '跟踪设置',
        options: [
          { value: 'auto', label: '自动估' },
          { value: 'known', label: '已知（填等效焦距）' }
        ],
        default: CAMERA_TRACK_DEFAULTS.focalMode,
        visible: (node) => !zoomOn(node)
      },
      {
        kind: 'number',
        key: 'focal35',
        label: '等效焦距',
        group: '跟踪设置',
        unit: 'mm',
        step: 0.25,
        min: 8,
        max: 400,
        decimals: 1,
        default: CAMERA_TRACK_DEFAULTS.focal35,
        noKeys: true,
        visible: (node) => focalKnown(node) && !zoomOn(node)
      },
      { kind: 'bool', key: 'excludePeople', label: '避开人物', group: '跟踪设置', default: CAMERA_TRACK_DEFAULTS.excludePeople },
      { kind: 'bool', key: 'rotoMask', label: '用抠像主体遮罩', group: '跟踪设置', default: CAMERA_TRACK_DEFAULTS.rotoMask },
      {
        kind: 'select',
        key: 'rotoMode',
        label: '抠像主体',
        group: '跟踪设置',
        options: [
          { value: 'exclude', label: '避开它（主体在动、背景不动）' },
          { value: 'only', label: '只跟它（跟踪这个物体，配合「反转运动」）' }
        ],
        default: CAMERA_TRACK_DEFAULTS.rotoMode,
        visible: rotoOn
      },
      { kind: 'bool', key: 'accurate', label: '精确（慢）', group: '跟踪设置', default: CAMERA_TRACK_DEFAULTS.accurate, visible: colmapSolver },
      { kind: 'bool', key: 'invert', label: '反转运动（跟踪物体）', group: '物体跟踪', default: CAMERA_TRACK_DEFAULTS.invert },
      { kind: 'bool', key: 'smooth', label: '平滑摄像机', group: '平滑', default: CAMERA_TRACK_DEFAULTS.smooth },
      {
        kind: 'number',
        key: 'smoothHz',
        label: '截止频率',
        group: '平滑',
        unit: 'Hz',
        step: 0.05,
        min: 0.5,
        max: 12,
        decimals: 2,
        default: CAMERA_TRACK_DEFAULTS.smoothHz,
        noKeys: true,
        visible: smoothOn
      },
      {
        kind: 'number',
        key: 'smoothStrength',
        label: '强度',
        group: '平滑',
        step: 0.02,
        min: 0,
        max: 6,
        decimals: 2,
        default: CAMERA_TRACK_DEFAULTS.smoothStrength,
        noKeys: true,
        visible: smoothOn
      },
      { kind: 'bool', key: 'smoothPosition', label: '平滑位置', group: '平滑', default: CAMERA_TRACK_DEFAULTS.smoothPosition, visible: smoothOn },
      { kind: 'bool', key: 'smoothRotation', label: '平滑旋转', group: '平滑', default: CAMERA_TRACK_DEFAULTS.smoothRotation, visible: smoothOn },
      { kind: 'bool', key: 'smoothFocal', label: '平滑焦距', group: '平滑', default: CAMERA_TRACK_DEFAULTS.smoothFocal, visible: smoothFocalShown },
      { kind: 'bool', key: 'dof', label: '景深', group: '景深', default: CAMERA_TRACK_DEFAULTS.dof },
      { kind: 'number', key: 'focusDistance', label: '对焦距离', group: '景深', ...MM, min: 1, default: trackFocusDefault, visible: trackDofOn },
      {
        kind: 'number',
        key: 'fStop',
        label: '光圈 f/',
        group: '景深',
        step: 0.05,
        min: 0.5,
        max: 64,
        decimals: 2,
        default: CAMERA_TRACK_DEFAULTS.fStop,
        visible: trackDofOn
      },
      { kind: 'bool', key: 'showPoints', label: '显示点云', group: '视口显示', default: CAMERA_TRACK_DEFAULTS.showPoints },
      {
        kind: 'number',
        key: 'pointSize',
        label: '点大小',
        group: '视口显示',
        unit: 'px',
        step: 0.05,
        min: 1,
        max: 12,
        decimals: 1,
        default: CAMERA_TRACK_DEFAULTS.pointSize,
        noKeys: true,
        visible: pointsOn
      },
      { kind: 'bool', key: 'showPath', label: '摄像机路线', group: '视口显示', default: CAMERA_TRACK_DEFAULTS.showPath },
      { kind: 'bool', key: 'cleanPoints', label: '清理离群点', group: '视口显示', default: CAMERA_TRACK_DEFAULTS.cleanPoints },
      {
        kind: 'number',
        key: 'cleanNeighbors',
        label: '邻域',
        group: '视口显示',
        unit: '个点',
        step: 0.2,
        min: 4,
        max: 64,
        decimals: 0,
        default: CAMERA_TRACK_DEFAULTS.cleanNeighbors,
        noKeys: true,
        visible: cleanOn
      },
      {
        kind: 'number',
        key: 'cleanThreshold',
        label: '阈值',
        group: '视口显示',
        unit: 'σ',
        step: 0.02,
        min: 0.5,
        max: 5,
        decimals: 2,
        default: CAMERA_TRACK_DEFAULTS.cleanThreshold,
        noKeys: true,
        visible: cleanOn
      }
    ],
    note:
      'COLMAP 跟踪和 Blender 里用的 AutoTracker 同一套流程：逐帧找 SIFT 特征点、前后帧匹配、GLOMAP 全局重建，解出每一帧摄像机在哪、朝哪，' +
      '同时得到场景里的三维点（视口里的彩色点云）；最后按针孔摄像机精修一遍（3D合成的渲染不带镜头畸变）。第一次用要下载 COLMAP 引擎（约 122 MB），' +
      '在 CPU 上跑，十几秒的素材要几分钟。用法：素材输入接到「素材」口，「摄像机」口接到渲染3D 的摄像机口，' +
      '铺这段素材的平面打开「跟随摄像机」（贴在摄像机上当背景，摄像机怎么动素材都正好对在画面上），点「开始跟踪」；「一键接好」把这几步一起做。' +
      '视口里在点云上右键：「在这里放平面」贴一块卡片到那片表面上、「设为地面」把那片表面摆成 z=0 的地面、' +
      '「对焦到这里」打开景深并对焦到那一点。跟踪数据按片段在内部时间线里的位置记，挪过、裁过素材要重新跟踪。' +
      '要有视差才解得出深度：三脚架摇镜头 COLMAP 解不了，会自动改用内置跟踪器（只解转动）。纯推进的镜头焦距估不准时，在「镜头焦距」里填已知的等效焦距。' +
      '「避开人物」按人脸把人身上那一条遮住；「用抠像主体遮罩」用内部时间线里「自定义抠像 · 智能」跟踪过的主体：默认避开它' +
      '（走动的人、车不是静止场景，会把摄像机带偏），也可以改成「只跟它」——只在主体上取点，跟踪的就是这个物体。' +
      '「镜头在变焦」：推拉变焦的镜头每帧单独解焦距（内置跟踪器只解原地摇的，又移动又变焦用 COLMAP；镜头只往前推、不横移也不转时，推近和变焦分不太开）。「精确」用 CPU 上更细的特征（慢几倍），难跟的素材再试。' +
      '「平滑摄像机」滤掉跟踪的细小抖动（原数据不改，关掉就复原）；平滑掉的是跟踪误差，真实的镜头晃动也会被抹平，贴的东西会跟画面错开，截止频率别调太低。' +
      '「反转运动」：机位不动、物体在动时（配合「只跟它」），摄像机固定在第一帧，运动算到物体上——打开「跟着跟踪的物体动」的变换3D 跟着物体走，' +
      '在点云上右键「在这里放平面」会自动放进这样一组。' +
      '「清理离群点」去掉点云里孤零零飘着的点。点云上缺点的地方，点「加一个点」在两帧里各点一下同一处，就补出一个三维点。' +
      '选中一张平面按 P（或右键菜单「钉到画面上」）：在摄像机视角里把它的角拖到画面上对应的地方，平面自己摆好位置和朝向（几帧上都钉过就连远近一起解）'
  },
  {
    type: 'render3d',
    label: '渲染3D',
    category: 'render',
    desc: '场景 + 摄像机 → 一张图（尺寸跟工程）',
    inputs: [
      { id: 'scene', label: '3D 场景', type: 'scene' },
      { id: 'camera', label: '摄像机', type: 'camera' }
    ],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    params: [
      {
        kind: 'select',
        key: 'style',
        label: '风格',
        group: '风格',
        options: [
          { value: 'standard', label: '标准（照片感，PBR）' },
          { value: 'toon', label: '卡通（三渲二：平涂两档明暗 + 墨线描边）' }
        ],
        default: RENDER3D_DEFAULTS.style
      },
      { kind: 'number', key: 'toonShade', label: '暗面压暗', group: '卡通渲染（三渲二）', ...PCT, min: 0, max: 100, default: RENDER3D_DEFAULTS.toonShade, visible: toonStyle },
      { kind: 'color', key: 'toonShadeColor', label: '暗面色调', group: '卡通渲染（三渲二）', default: RENDER3D_DEFAULTS.toonShadeColor, visible: toonStyle },
      { kind: 'number', key: 'toonEdge', label: '亮暗分界（越大暗面越多）', group: '卡通渲染（三渲二）', ...PCT, min: -100, max: 100, default: RENDER3D_DEFAULTS.toonEdge, visible: toonStyle },
      { kind: 'number', key: 'toonSoft', label: '分界软硬（0 = 一刀切）', group: '卡通渲染（三渲二）', ...PCT, min: 0, max: 50, default: RENDER3D_DEFAULTS.toonSoft, visible: toonStyle },
      { kind: 'number', key: 'toonOutline', label: '描边粗细', group: '卡通渲染（三渲二）', unit: 'px', step: 0.05, min: 0, max: 40, decimals: 1, default: RENDER3D_DEFAULTS.toonOutline, visible: toonStyle },
      { kind: 'color', key: 'toonOutlineColor', label: '描边颜色', group: '卡通渲染（三渲二）', default: RENDER3D_DEFAULTS.toonOutlineColor, visible: toonStyle },
      { kind: 'number', key: 'toonLightAzimuth', label: '主光方位（180° = 从镜头背后照，默认 215° 左前方）', group: '卡通渲染（三渲二）', ...DEG, default: RENDER3D_DEFAULTS.toonLightAzimuth, visible: toonStyle },
      { kind: 'number', key: 'toonLightElevation', label: '主光高度', group: '卡通渲染（三渲二）', ...DEG, min: -89, max: 90, default: RENDER3D_DEFAULTS.toonLightElevation, visible: toonStyle },
      { kind: 'bool', key: 'toonShadows', label: '投影（地上的影子）', group: '卡通渲染（三渲二）', default: RENDER3D_DEFAULTS.toonShadows, visible: toonStyle },
      { kind: 'bool', key: 'toonAutoColor', label: '白模自动上色', group: '卡通渲染（三渲二）', default: RENDER3D_DEFAULTS.toonAutoColor, visible: toonStyle },
      {
        kind: 'select',
        key: 'toonPalette',
        label: '自动上色的配色',
        group: '卡通渲染（三渲二）',
        options: [
          { value: 'warm', label: '暖调（麦田、红土，默认）' },
          { value: 'pastel', label: '粉彩（柔和）' },
          { value: 'vivid', label: '鲜艳' },
          { value: 'dusk', label: '黄昏（偏灰）' }
        ],
        default: RENDER3D_DEFAULTS.toonPalette,
        visible: toonStyle
      },
      { kind: 'bool', key: 'toonSky', label: '卡通天空（平涂渐变；关 = 透明底）', group: '卡通渲染（三渲二）', default: RENDER3D_DEFAULTS.toonSky, visible: toonStyle },
      { kind: 'color', key: 'toonSkyTop', label: '天顶', group: '卡通渲染（三渲二）', default: RENDER3D_DEFAULTS.toonSkyTop, visible: toonSkyOn },
      { kind: 'color', key: 'toonSkyHorizon', label: '地平线', group: '卡通渲染（三渲二）', default: RENDER3D_DEFAULTS.toonSkyHorizon, visible: toonSkyOn },
      { kind: 'color', key: 'toonSkyGround', label: '地平线以下', group: '卡通渲染（三渲二）', default: RENDER3D_DEFAULTS.toonSkyGround, visible: toonSkyOn },
      {
        kind: 'select',
        key: 'toneMapping',
        label: '色调映射',
        group: '受光的部分（模型、天空、云）',
        options: [
          { value: 'neutral', label: '中性（颜色最接近贴图）' },
          { value: 'aces', label: 'ACES（电影感，对比强）' },
          { value: 'agx', label: 'AgX（Blender 默认，高光柔和）' },
          { value: 'none', label: '不映射（超过 1 的直接截断）' }
        ],
        default: RENDER3D_DEFAULTS.toneMapping
      },
      { kind: 'number', key: 'exposure', label: '曝光（EV）', group: '受光的部分（模型、天空、云）', step: 0.01, min: -10, max: 10, decimals: 2, default: RENDER3D_DEFAULTS.exposure }
    ],
    note:
      '没接摄像机时用默认摄像机（50mm，正对画面）。没画到的地方是透明的：接到「合并」的前景上，背景接纯色 / 渐变或一层素材。' +
      '色调映射、曝光只管受光的东西（模型、天空、云）；平面上的图照旧和 2D 一模一样。' +
      '风格「卡通」= 三渲二：模型（包括 Blender 导进来的）画成平涂的两档明暗（亮面 = 模型的颜色，暗面 = 乘上暗面色调），外面一圈粗细固定的墨线，地上有主光的投影；不受灯光、色调映射影响（平涂色就是设定的颜色）'
  },
  {
    type: 'merge2d',
    label: '合并',
    category: '2d',
    desc: '两张图叠在一起（前景 + 背景），带混合模式',
    inputs: [
      { id: 'top', label: '前景', type: 'image' },
      { id: 'base', label: '背景', type: 'image' }
    ],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    params: [
      {
        kind: 'select',
        key: 'blend',
        label: '混合模式',
        group: '混合',
        options: BLEND_MODES.map((item) => ({ value: item.value, label: item.label })),
        default: MERGE2D_DEFAULTS.blend
      },
      { kind: 'number', key: 'opacity', label: '前景不透明度', group: '混合', ...PCT, min: 0, max: 100, default: MERGE2D_DEFAULTS.opacity },
      { kind: 'number', key: 'offsetX', label: '前景偏移 X', group: '前景位置', unit: 'px', step: 1, decimals: 1, default: MERGE2D_DEFAULTS.offsetX },
      { kind: 'number', key: 'offsetY', label: '前景偏移 Y', group: '前景位置', unit: 'px', step: 1, decimals: 1, default: MERGE2D_DEFAULTS.offsetY },
      { kind: 'number', key: 'scale', label: '前景缩放', group: '前景位置', unit: '%', step: 0.5, min: 0, decimals: 2, default: MERGE2D_DEFAULTS.scale }
    ],
    note: '出的图和工程画面一样大，两张图都按中心对齐。偏移 Y 往下为正（和 2D 画面一样）。要叠三张以上、随时调前后顺序，用「图层」节点（属性面板里「转成图层」一键换过去，画面不变）'
  },
  {
    type: 'layers2d',
    label: '图层',
    category: '2d',
    desc: '几张图按图层叠起来：图层 1 在最上面，属性面板里拖着排前后，每层有自己的显示、不透明度、混合模式',
    inputs: [],
    multiInput: 'image',
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    // 每一层的设置跟着层走（存成 in{n}_xxx，见 layerParamDefs），属性面板的「图层」列表里改
    params: [],
    note:
      '和 PS / 剪映的图层一样：接在「图层 1」上的盖在最上面，往下一层层垫在下面。把图（素材输入、文字、纯色、渲染3D、合并…）接到左边的插口上就多一层；' +
      '属性面板里拖住一层上下挪（或点 ↑ ↓）改前后顺序，每层的不透明度、偏移、缩放能打关键帧，跟着层一起挪。出的图和工程画面一样大，每层按中心对齐'
  },
  {
    type: 'blur',
    label: '模糊',
    category: '2d',
    desc: '高斯模糊',
    inputs: [{ id: 'image', label: '图像', type: 'image' }],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    params: [
      { kind: 'number', key: 'radius', label: '模糊半径', group: '模糊', ...PX, min: 0, max: 400, default: BLUR_DEFAULTS.radius },
      {
        kind: 'select',
        key: 'edge',
        label: '边缘',
        group: '模糊',
        options: [
          { value: 'transparent', label: '变透明（图大一圈）' },
          { value: 'extend', label: '往外延伸（整幅背景用）' }
        ],
        default: BLUR_DEFAULTS.edge
      }
    ],
    note: '文字、贴纸这类带透明的图用「变透明」；整幅的背景、视频用「往外延伸」，四边不会发暗'
  },
  {
    type: 'color',
    label: '调色',
    category: '2d',
    desc: '亮度、对比度、饱和度、色相',
    inputs: [{ id: 'image', label: '图像', type: 'image' }],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    params: [
      { kind: 'number', key: 'brightness', label: '亮度', group: '调色', ...PCT, min: 0, max: 500, default: COLOR_DEFAULTS.brightness },
      { kind: 'number', key: 'contrast', label: '对比度', group: '调色', ...PCT, min: 0, max: 500, default: COLOR_DEFAULTS.contrast },
      { kind: 'number', key: 'saturation', label: '饱和度', group: '调色', ...PCT, min: 0, max: 500, default: COLOR_DEFAULTS.saturation },
      { kind: 'number', key: 'hue', label: '色相', group: '调色', ...DEG, min: -360, max: 360, default: COLOR_DEFAULTS.hue }
    ]
  },
  {
    type: 'key',
    label: '抠像',
    category: '2d',
    desc: '绿幕 / 蓝幕抠色（和剪辑页「色度抠像」同一个算法）',
    inputs: [{ id: 'image', label: '图像', type: 'image' }],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    params: [
      { kind: 'color', key: 'color', label: '抠像色', group: '抠像', default: KEY_DEFAULTS.color },
      { kind: 'number', key: 'similarity', label: '相似度', group: '抠像', step: 0.002, min: 0.01, max: 1, decimals: 3, default: KEY_DEFAULTS.similarity },
      { kind: 'number', key: 'blend', label: '边缘融合', group: '抠像', step: 0.002, min: 0, max: 0.6, decimals: 3, default: KEY_DEFAULTS.blend },
      { kind: 'number', key: 'spill', label: '溢色抑制', group: '抠像', step: 0.004, min: 0, max: 1, decimals: 3, default: KEY_DEFAULTS.spill },
      { kind: 'number', key: 'clipBlack', label: '黑场裁切', group: '遮罩', step: 0.002, min: 0, max: 0.5, decimals: 3, default: KEY_DEFAULTS.clipBlack },
      { kind: 'number', key: 'clipWhite', label: '白场裁切', group: '遮罩', step: 0.002, min: 0.5, max: 1, decimals: 3, default: KEY_DEFAULTS.clipWhite },
      { kind: 'number', key: 'gamma', label: '遮罩伽马', group: '遮罩', step: 0.004, min: 0.4, max: 2.4, decimals: 3, default: KEY_DEFAULTS.gamma },
      { kind: 'bool', key: 'invert', label: '反转抠像', group: '遮罩', default: KEY_DEFAULTS.invert },
      { kind: 'bool', key: 'smooth', label: '3×3 平滑', group: '遮罩', default: KEY_DEFAULTS.smooth },
      {
        kind: 'select',
        key: 'view',
        label: '显示',
        group: '查看',
        options: [
          { value: 'image', label: '抠好的画面' },
          { value: 'matte', label: '只看遮罩（白 = 留下）' }
        ],
        default: KEY_DEFAULTS.view
      }
    ],
    note:
      '把抠像色点成幕布的颜色，相似度调到幕布刚好没了，边缘融合让边缘软一点；溢色抑制压掉人物边上、头发里反上来的绿光。' +
      '没有绿幕的素材用「AI 抠像」（自动抠人）或「自定义抠像」（自己框 / 点要留的主体）节点'
  },
  {
    type: 'aiMatte',
    label: 'AI 抠像',
    category: '2d',
    desc: '跟随 AI 剪辑设置抠出人物，或为该节点单独指定算法。',
    inputs: [{ id: 'image', label: '图像', type: 'image' }],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    params: [
      {
        kind: 'select',
        key: 'model',
        label: '模型',
        group: '抠像',
        options: [
          { value: 'auto', label: '跟随 AI 剪辑设置（默认）' },
          { value: 'custom', label: '自定义抠像（SAM 2.1）' },
          { value: 'algorithm', label: '纯算法抠像（无需模型）' },
          { value: 'modnet', label: 'MODNet（人像）' },
          { value: 'birefnet', label: 'BiRefNet（精细，人像 / 物体）' }
        ],
        default: AI_MATTE_DEFAULTS.model
      },
      ...matteEdgeParams(AI_MATTE_DEFAULTS)
    ],
    note:
      '接在素材输入后面（素材输入 → AI 抠像 → 平面），属性面板点「开始抠像」：默认使用「设置 → AI 剪辑」选定的方式，' +
      '抠好的遮罩存在工程缓存的「抠像」目录里，片段挪位置、变速都对得上；片段拉长了、换了素材要重新抠。没抠之前原样透过去。' +
      '模型在「设置 → API 配置 → AI 抠像」里装。中间可以隔着调色 / 模糊，但不能隔着合并（遮罩按素材的画面框对齐）'
  },
  {
    type: 'customMatte',
    label: '自定义抠像',
    category: '2d',
    desc: '自己框一下 / 点一下要留的主体（SAM 智能识别），再逐帧跟踪',
    inputs: [{ id: 'image', label: '图像', type: 'image' }],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    params: matteEdgeParams(CUSTOM_MATTE_DEFAULTS),
    note:
      '和剪辑页的「自定义抠像」同一套（SAM 2.1）：属性面板点「在视口里选主体」，在画面上拖一下框住要留的东西，点一下加「要」的点、Alt+点加「不要」的点，' +
      '停一下就识别出来；再点「跟踪整段」，每一帧重新分割（显卡加速，没有就用 CPU）。不跟踪也能用：参考帧上那一张遮罩不跟着动，适合固定机位。' +
      '人、动物、车、杯子…不管是不是人都能抠'
  },
  {
    type: 'planarTrack',
    label: '平面跟踪',
    category: '2d',
    desc: '框住画面里的一块平面（屏幕、墙、桌面…），逐帧跟着它动：贴图、打码、模糊',
    inputs: [
      { id: 'image', label: '素材', type: 'image' },
      { id: 'pin', label: '贴图', type: 'image' }
    ],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    variants: [
      { id: 'over', label: '平面跟踪 · 贴图', desc: '平面跟踪 · 把图钉在跟踪的平面上（换屏幕、换海报）', params: { apply: 'over' } },
      { id: 'mosaic', label: '平面跟踪 · 打码', desc: '平面跟踪 · 跟着打马赛克（车牌、logo）', params: { apply: 'mosaic' } },
      { id: 'blur', label: '平面跟踪 · 模糊', desc: '平面跟踪 · 跟着模糊一块', params: { apply: 'blur' } }
    ],
    params: [
      {
        kind: 'select',
        key: 'apply',
        label: '做什么',
        group: '平面',
        options: [
          { value: 'over', label: '贴图到素材上' },
          { value: 'pin', label: '只出贴好的图（透明底）' },
          { value: 'matte', label: '只出平面的形状（白色）' },
          { value: 'mosaic', label: '打码' },
          { value: 'blur', label: '模糊' }
        ],
        default: PLANAR_TRACK_DEFAULTS.apply
      },
      {
        kind: 'select',
        key: 'fit',
        label: '贴图摆法',
        group: '平面',
        options: [
          { value: 'stretch', label: '拉伸铺满四个角' },
          { value: 'contain', label: '完整放进去（留边）' },
          { value: 'cover', label: '铺满（裁掉多的）' }
        ],
        default: PLANAR_TRACK_DEFAULTS.fit,
        visible: planarPins
      },
      { kind: 'number', key: 'opacity', label: '不透明度', group: '平面', ...PCT, min: 0, max: 100, default: PLANAR_TRACK_DEFAULTS.opacity },
      { kind: 'number', key: 'expand', label: '区域放大', group: '平面', ...PCT, min: 5, max: 1000, default: PLANAR_TRACK_DEFAULTS.expand },
      { kind: 'number', key: 'feather', label: '羽化', group: '平面', ...PX, min: 0, max: 400, default: PLANAR_TRACK_DEFAULTS.feather },
      { kind: 'number', key: 'mosaic', label: '格子大小', group: '平面', ...PX, min: 2, max: 400, default: PLANAR_TRACK_DEFAULTS.mosaic, visible: planarApplyIs('mosaic') },
      { kind: 'number', key: 'blur', label: '模糊半径', group: '平面', ...PX, min: 0, max: 400, default: PLANAR_TRACK_DEFAULTS.blur, visible: planarApplyIs('blur') },
      {
        kind: 'select',
        key: 'tracker',
        label: '跟踪方式',
        group: '跟踪',
        options: [
          { value: 'perspective', label: '透视（四个角各自动）' },
          { value: 'affine', label: '仿射（平行四边形）' },
          { value: 'similarity', label: '位移 + 缩放 + 旋转' },
          { value: 'translation', label: '只跟位移' }
        ],
        default: PLANAR_TRACK_DEFAULTS.tracker
      },
      { kind: 'number', key: 'smooth', label: '平滑（前后几帧）', group: '跟踪', step: 0.05, min: 0, max: 30, decimals: 0, default: PLANAR_TRACK_DEFAULTS.smooth }
    ],
    note:
      '和剪辑页的「平面跟踪」同一个跟踪器（特征点光流 + 单应）：属性面板点「在视口里框平面」，把四个角拖到平面的四个角上（屏幕、海报、墙面…纹理越多越好跟），' +
      '再点「开始跟踪」，前后两个方向逐帧跟。跟完在哪一帧改四个角都行（改的是平面上的「表面」，不用重跟）；跟丢的帧沿用相邻帧（框变橙色）。' +
      '「素材」口接要跟踪的素材输入（中间隔着调色 / 抠像也行），「贴图」口接要贴上去的图（素材、文字、渲染3D…）；只出贴图 / 形状时出的图和素材一样大，再用合并 / 图层叠回去'
  },
  {
    type: 'mask',
    label: '遮罩',
    category: '2d',
    desc: '只留形状里面：矩形、椭圆、多边形、星形、心形，或者用钢笔自己画',
    inputs: [{ id: 'image', label: '图像', type: 'image' }],
    outputs: [{ id: 'image', label: '图像', type: 'image' }],
    variants: [
      { id: 'rect', label: '矩形遮罩', desc: '遮罩 · 矩形（可以倒圆角）', params: { shape: 'rect' } },
      { id: 'ellipse', label: '圆形遮罩', desc: '遮罩 · 圆（改宽高就是椭圆）', params: { shape: 'ellipse' } },
      { id: 'polygon', label: '多边形遮罩', desc: '遮罩 · 正多边形（改边数：三角形、菱形、六边形…）', params: { shape: 'polygon' } },
      { id: 'star', label: '星形遮罩', desc: '遮罩 · 星形（角数、内径可调）', params: { shape: 'star' } },
      { id: 'heart', label: '心形遮罩', desc: '遮罩 · 心形', params: { shape: 'heart' } },
      { id: 'path', label: '钢笔遮罩', desc: '遮罩 · 用钢笔自己画（和 PS 的钢笔一样：点出尖角、拖出曲线）', params: { shape: 'path' } }
    ],
    params: [
      ...maskShapeParams(),
      { kind: 'number', key: 'density', label: '浓度', group: '遮罩', ...PCT, min: 0, max: 100, default: MASK_DEFAULTS.density },
      { kind: 'bool', key: 'invert', label: '反转', group: '遮罩', default: MASK_DEFAULTS.invert },
      {
        kind: 'select',
        key: 'view',
        label: '显示',
        group: '查看',
        options: [
          { value: 'image', label: '遮好的画面' },
          { value: 'matte', label: '只看遮罩（白 = 留下）' }
        ],
        default: MASK_DEFAULTS.view
      }
    ],
    note:
      '接在图和用它的地方中间（素材输入 → 遮罩 → 平面），只留形状里面；「反转」只留外面，「浓度」是遮掉的地方遮多少（100% = 全透明）。' +
      '坐标是这张图的像素：中心 X / Y 相对图的正中间（Y 往下为正），旋转顺时针为正；羽化让边缘往里、往外各软大约这么多像素，扩展正数往外长、负数往里缩。' +
      '点「在视口里画形状」：视口换成正对这张图的画面，钢笔和 PS 一样点出尖角、拖出曲线，点回第一个点闭合；能画好几条，合在一起算。' +
      '要挖一个洞：再串一个遮罩、打开「反转」。没接图时出的是遮罩本身（工程画面大小，白色 = 留下），可以接到「平面分割」的遮罩口上'
  },
  {
    type: 'output',
    label: '输出',
    category: 'output',
    desc: '这个 3D合成片段最终的画面',
    inputs: [{ id: 'image', label: '图像', type: 'image' }],
    outputs: [],
    params: [],
    unique: true,
    note: '时间线上这个片段显示的就是接到这里的画面'
  }
]

const DEF_BY_TYPE = new Map(NODE_DEFS.map((def) => [def.type, def]))

export function nodeDef(type: string): NodeDef | undefined {
  return DEF_BY_TYPE.get(type)
}

export function nodeLabel(node: Scene3dNode): string {
  const name = node.name?.trim()
  if (name) return name
  if (isXiaoju(node)) return '小桔'
  // 文字节点没起名时显示内容的第一行（「文字 · 标题」比一排「文字」好认）
  if (node.type === 'text') {
    const first = strOf(node, 'text', TEXT_DEFAULTS.text).split(/\r?\n/).find((line) => line.trim())?.trim() ?? ''
    return first ? `文字 · ${first.length > 8 ? `${first.slice(0, 8)}…` : first}` : '文字'
  }
  // 曲线没起名时带上形状（「曲线 · 圆环」）
  if (node.type === 'curve') {
    const shape = CURVE_SHAPE_OPTIONS.find((item) => item.value === curveShapeOf(node))
    return shape ? `曲线 · ${shape.label}` : '曲线'
  }
  // 遮罩也带上形状（「遮罩 · 心形」「遮罩 · 钢笔」）
  if (node.type === 'mask') {
    const kind = maskShapeKindOf(node)
    return `遮罩 · ${kind === 'path' ? '钢笔' : (MASK_SHAPE_OPTIONS.find((item) => item.value === kind)?.label ?? '')}`
  }
  // 灯光、云带上类型；模型没起名时带上文件名
  if (node.type === 'light') {
    const kind = nodeDef('light')?.variants?.find((item) => item.id === lightKindOf(node))
    return kind ? `灯光 · ${kind.label}` : '灯光'
  }
  if (node.type === 'clouds') {
    const kind = nodeDef('clouds')?.variants?.find((item) => item.id === strOf(node, 'cloudType', CLOUD_DEFAULTS.cloudType))
    return kind ? `云 · ${kind.label}` : '动态云层'
  }
  // 水果角色带上是哪种水果（「苹果角色」）
  if (node.type === 'character') return `${FRUIT_LABELS[characterFruitOf(node)]}角色`
  if (node.type === 'model') {
    const file = strOf(node, 'file', '').split(/[\\/]/).pop()
    return file ? `模型 · ${file.length > 10 ? `${file.slice(0, 10)}…` : file}` : '模型'
  }
  return nodeDef(node.type)?.label || node.type
}

export function nodeColor(node: Scene3dNode): string {
  const def = nodeDef(node.type)
  return def ? categoryColor(def.category) : '#6d727a'
}

// ── 节点组 ──

/**
 * 组外面看到的插口 id：「@里面的节点::里面的插口」。连线永远连在里面那个真的节点上（见 resolvePort），
 * 所以组只是节点区里的收纳，求值不用管它
 */
const GROUP_PORT_RE = /^@(.+)::(.+)$/

export function groupPortId(node: string, port: string): string {
  return `@${node}::${port}`
}

export function parseGroupPort(id: string): { node: string; port: string } | null {
  const match = GROUP_PORT_RE.exec(id)
  return match ? { node: match[1] as string, port: match[2] as string } : null
}

/** 节点组露出来的一个插口：组外面的样子 + 它其实是里面哪个节点的哪个插口 */
export type GroupPortDef = PortDef & { node: string; port: string; dir: 'in' | 'out' }

function nodeMap(graph: Scene3d): Map<string, Scene3dNode> {
  return new Map(graph.nodes.map((node) => [node.id, node]))
}

/** 节点在哪一层：所在的组 id，最外层是 null */
export function levelOf(node: Scene3dNode | undefined): string | null {
  return node?.group ?? null
}

/** 往外一层层的组（近的在前）；接成圈的数据只走到重复为止 */
export function ancestorsOf(graph: Scene3d, nodeId: string, byId = nodeMap(graph)): string[] {
  const out: string[] = []
  let current = byId.get(nodeId)?.group
  while (current && !out.includes(current)) {
    out.push(current)
    current = byId.get(current)?.group
  }
  return out
}

/** 组里所有的节点（一层层往里，不含组自己） */
export function descendantsOf(graph: Scene3d, groupId: string): Set<string> {
  const out = new Set<string>()
  let frontier = [groupId]
  while (frontier.length) {
    const next: string[] = []
    for (const node of graph.nodes) {
      if (node.group && frontier.includes(node.group) && !out.has(node.id) && node.id !== groupId) {
        out.add(node.id)
        next.push(node.id)
      }
    }
    frontier = next
  }
  return out
}

/**
 * 在 level 这一层看，nodeId 显示成哪个节点：就在这一层的是它自己；在这一层的某个组里面的是那个组；
 * 不在这一层里（在外面）返回 null
 */
export function representativeAt(graph: Scene3d, nodeId: string, level: string | null, byId = nodeMap(graph)): string | null {
  let current = byId.get(nodeId)
  const seen = new Set<string>()
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    if ((current.group ?? null) === level) return current.id
    current = current.group ? byId.get(current.group) : undefined
  }
  return null
}

/** 一个节点在 level 这一层能不能选中（视口里点中的物体 → 选中谁）：不在这一层里的返回 null */
export function selectableAt(graph: Scene3d, nodeId: string, level: string | null): string | null {
  return representativeAt(graph, nodeId, level)
}

/** 组露出来的插口：先按组上记着的（ports），再补上跨组边界的连线（没记的也露出来，线不会凭空消失） */
export function groupPorts(graph: Scene3d, group: Scene3dNode): { ins: GroupPortDef[]; outs: GroupPortDef[] } {
  const inner = descendantsOf(graph, group.id)
  const byId = nodeMap(graph)
  const ins: GroupPortDef[] = []
  const outs: GroupPortDef[] = []
  const seen = new Set<string>()
  const add = (dir: 'in' | 'out', nodeId: string, port: string, label?: string): void => {
    const key = `${dir}|${nodeId}|${port}`
    if (seen.has(key) || !inner.has(nodeId)) return
    const node = byId.get(nodeId)
    if (!node) return
    const type = portTypeOf(graph, nodeId, port, dir)
    if (!type) return
    seen.add(key)
    const own = (dir === 'in' ? inputPorts(graph, node) : outputPorts(node, graph)).find((item) => item.id === port)
    const text = label ?? `${nodeLabel(node)} · ${own?.label ?? port}`
      ; (dir === 'in' ? ins : outs).push({ id: groupPortId(nodeId, port), label: text, type, node: nodeId, port, dir })
  }
  for (const port of group.ports ?? []) add(port.dir, port.node, port.port, port.label)
  for (const link of graph.links) {
    const fromIn = inner.has(link.from[0])
    const toIn = inner.has(link.to[0])
    if (fromIn && !toIn) add('out', link.from[0], link.from[1])
    else if (!fromIn && toIn) add('in', link.to[0], link.to[1])
  }
  return { ins, outs }
}

/** 插口引用换成真的节点插口：组外面的插口（@里面::插口）换成组里面的那个 */
export function resolvePort(graph: Scene3d, ref: PortRef): PortRef {
  const parsed = parseGroupPort(ref[1])
  if (!parsed) return ref
  const node = graph.nodes.find((item) => item.id === ref[0])
  return node?.type === 'group' ? [parsed.node, parsed.port] : ref
}

/** 操纵器拖组时拖的是哪个节点：组露出来的第一个 3D 场景输出口接的那个（导入的模型组是根空物体） */
export function groupRootOf(graph: Scene3d, groupId: string): string | null {
  const group = graph.nodes.find((node) => node.id === groupId)
  if (!group || group.type !== 'group') return null
  return groupPorts(graph, group).outs.find((port) => port.type === 'scene')?.node ?? null
}

/** 视口里选中这个节点时，操纵器 / G R S 改的是哪个节点（组 → 它的根；别的就是自己） */
export function editTargetOf(graph: Scene3d, nodeId: string | null): string | null {
  if (!nodeId) return null
  const node = graph.nodes.find((item) => item.id === nodeId)
  if (node?.type !== 'group') return nodeId
  const root = groupRootOf(graph, nodeId)
  return root ? (editTargetOf(graph, root) ?? root) : null
}

/**
 * 选中的节点打成一组（只收 level 这一层的；输出节点不收）。跨组边界的连线在组上露成插口。
 * 返回新组的 id（一个都收不了返回 null）
 */
export function createGroup(graph: Scene3d, ids: Iterable<string>, level: string | null, name?: string): { graph: Scene3d; id: string } | null {
  const pick = new Set(ids)
  const members = graph.nodes.filter((node) => pick.has(node.id) && (node.group ?? null) === level && !nodeDef(node.type)?.unique)
  if (!members.length) return null
  const id = uniqueNodeId(graph, 'group')
  const memberIds = new Set(members.map((node) => node.id))
  const inner = new Set(memberIds)
  for (const member of members) if (member.type === 'group') for (const inside of descendantsOf(graph, member.id)) inner.add(inside)
  const ports: Scene3dGroupPort[] = []
  const seen = new Set<string>()
  for (const link of graph.links) {
    const fromIn = inner.has(link.from[0])
    const toIn = inner.has(link.to[0])
    const port: Scene3dGroupPort | null = fromIn && !toIn ? { dir: 'out', node: link.from[0], port: link.from[1] } : !fromIn && toIn ? { dir: 'in', node: link.to[0], port: link.to[1] } : null
    if (!port) continue
    const key = `${port.dir}|${port.node}|${port.port}`
    if (seen.has(key)) continue
    seen.add(key)
    ports.push(port)
  }
  const xs = members.map((node) => node.x ?? 0)
  const ys = members.map((node) => node.y ?? 0)
  const count = graph.nodes.filter((node) => node.type === 'group').length + 1
  const group: Scene3dNode = {
    id,
    type: 'group',
    name: name ?? `节点组 ${count}`,
    x: Math.round(xs.reduce((a, b) => a + b, 0) / xs.length),
    y: Math.round(ys.reduce((a, b) => a + b, 0) / ys.length),
    ...(level ? { group: level } : {}),
    ...(ports.length ? { ports } : {})
  }
  const nodes = graph.nodes.map((node) => (memberIds.has(node.id) ? { ...node, group: id } : node))
  return { graph: { ...graph, nodes: [...nodes, group] }, id }
}

/** 解组：组里直接的节点挪到组所在的那一层，组本身删掉（连线都在真的节点上，不用动） */
export function ungroup(graph: Scene3d, groupId: string): Scene3d {
  const group = graph.nodes.find((node) => node.id === groupId && node.type === 'group')
  if (!group) return graph
  const children = graph.nodes.filter((node) => node.group === groupId)
  const cx = children.length ? children.reduce((sum, node) => sum + (node.x ?? 0), 0) / children.length : 0
  const cy = children.length ? children.reduce((sum, node) => sum + (node.y ?? 0), 0) / children.length : 0
  const dx = (group.x ?? 0) - cx
  const dy = (group.y ?? 0) - cy
  const nodes = graph.nodes
    .filter((node) => node.id !== groupId)
    .map((node) => {
      if (node.group !== groupId) return node
      const { group: _old, ...rest } = node
      const moved = { ...rest, x: Math.round((node.x ?? 0) + dx), y: Math.round((node.y ?? 0) + dy) }
      return group.group ? { ...moved, group: group.group } : moved
    })
  return { ...graph, nodes }
}

/** 在组上多露一个插口（在组里面把插口拖到「组输入 / 组输出」上） */
export function exposePort(graph: Scene3d, groupId: string, port: Scene3dGroupPort): Scene3d {
  return withNode(graph, groupId, (node) => {
    const list = node.ports ?? []
    const at = list.findIndex((item) => item.dir === port.dir && item.node === port.node && item.port === port.port)
    if (at < 0) return { ...node, ports: [...list, port] }
    // 已经露着：只补上 / 换掉口上的名字
    if (!port.label || list[at]?.label === port.label) return node
    return { ...node, ports: list.map((item, i) => (i === at ? { ...item, label: port.label } : item)) }
  })
}

/** 取消露出：组上去掉这个插口，经过它接到组外面的线一起断开 */
export function unexposePort(graph: Scene3d, groupId: string, dir: 'in' | 'out', nodeId: string, port: string): Scene3d {
  const inner = descendantsOf(graph, groupId)
  const links = graph.links.filter((link) => {
    if (dir === 'in') return !(link.to[0] === nodeId && link.to[1] === port && !inner.has(link.from[0]))
    return !(link.from[0] === nodeId && link.from[1] === port && !inner.has(link.to[0]))
  })
  const next = withNode({ ...graph, links }, groupId, (node) => {
    const list = (node.ports ?? []).filter((item) => !(item.dir === dir && item.node === nodeId && item.port === port))
    if (list.length === (node.ports ?? []).length) return node
    const { ports: _old, ...rest } = node
    return list.length ? { ...rest, ports: list } : rest
  })
  return next
}

// ── 出现时间段（关键帧时间线上的片段条） ──

/** 有出现时间段的节点（素材输入的时间跟着子时间线上的片段走） */
export const TIMED_TYPES: ReadonlySet<string> = new Set([
  'camera', 'cameraTrack', 'toonCard', 'merge3d', 'merge2d', 'layers2d',
  'render3d', 'blur', 'color', 'key', 'aiMatte', 'customMatte', 'planarTrack', 'mask', 'rig',
  'geoMarker', 'geoAtlas',
  'schoolBoard',
  'scienceBoard',
  'text',
  'solid',
  'plane',
  'replicator',
  'transform3d',
  'curveInstance',
  'planeSplit',
  'wrap',
  'empty',
  'textSplit',
  'model',
  'texture',
  'character',
  'light',
  'atmosphere',
  'studio',
  'clouds',
  'group'
])

/** 节点这一段在 [0, length] 里的起止帧（不写 = 整段） */
export function timeSpanOf(node: Scene3dNode, length: number): { start: number; end: number } {
  const range = timeRangeOf(node)
  const end = Number.isFinite(range.out) ? Math.min(length, range.out) : length
  return { start: Math.min(range.in, Math.max(0, end - 1)), end: Math.max(Math.min(range.in, end - 1) + 1, end) }
}

/** 改出现时间段：贴着片段头尾的不写（以后片段变长也跟着到底） */
export function setTimeSpan(graph: Scene3d, nodeId: string, start: number, end: number, length: number): Scene3d {
  const s = Math.max(0, Math.round(start))
  const e = Math.max(s + 1, Math.round(end))
  return withNode(graph, nodeId, (node) => {
    let next = setRaw(node, TIME_IN_KEY, s > 0 ? s : undefined)
    next = setRaw(next, TIME_OUT_KEY, e < length ? e : undefined)
    return next
  })
}

// ── 插口 ──

/** 文字拆分的输出口：接着的文字拆出来的每一块一个（c1、c2…，口上写着是哪个字） */
function textSplitOutputs(graph: Scene3d, node: Scene3dNode): PortDef[] {
  const link = graph.links.find((item) => item.to[0] === node.id && item.to[1] === 'text')
  const text = link ? graph.nodes.find((item) => item.id === link.from[0]) : undefined
  return textSplitUnitsOf(text, node).map((unit, i) => ({ id: `c${i + 1}`, label: `${i + 1} · ${unit.text}`, type: 'scene' as const }))
}

/** 节点的输入插口：固定的在前；多输入的（合并3D…）按已接的线现算，末尾多一个空的；节点组按露出来的 */
export function inputPorts(graph: Scene3d, node: Scene3dNode): PortDef[] {
  const def = nodeDef(node.type)
  if (!def) return []
  if (node.type === 'group') return groupPorts(graph, node).ins
  if (!def.multiInput) return def.inputs
  const used = new Set<number>()
  for (const link of graph.links) {
    if (link.to[0] !== node.id) continue
    const match = /^in(\d*)$/.exec(link.to[1])
    if (match) used.add(match[1] ? Number(match[1]) : 0)
  }
  const nums = [...used].sort((a, b) => a - b)
  const next = (nums.length ? (nums[nums.length - 1] as number) : 0) + 1
  const name = node.type === 'layers2d' ? '图层' : '输入'
  const multi = [...nums, next].map((n) => ({ id: n === 0 ? 'in' : `in${n}`, label: `${name} ${n || ''}`.trim(), type: def.multiInput as PortType }))
  return [...def.inputs, ...multi]
}

/** 节点的输出插口；文字拆分、节点组的随图变（要传 graph） */
export function outputPorts(node: Scene3dNode, graph?: Scene3d): PortDef[] {
  if (graph && node.type === 'textSplit') return textSplitOutputs(graph, node)
  if (graph && node.type === 'group') return groupPorts(graph, node).outs
  return nodeDef(node.type)?.outputs ?? []
}

export function portTypeOf(graph: Scene3d, nodeId: string, port: string, dir: 'in' | 'out'): PortType | null {
  const node = graph.nodes.find((item) => item.id === nodeId)
  if (!node) return null
  if (node.type === 'group') {
    const inner = parseGroupPort(port)
    return inner && inner.node !== nodeId ? portTypeOf(graph, inner.node, inner.port, dir) : null
  }
  const def = nodeDef(node.type)
  if (!def) return null
  if (dir === 'out') {
    if (node.type === 'textSplit') return /^c\d+$/.test(port) ? 'scene' : null
    return def.outputs.find((item) => item.id === port)?.type ?? null
  }
  if (def.multiInput && /^in\d*$/.test(port)) return def.multiInput
  return def.inputs.find((item) => item.id === port)?.type ?? null
}

// ── 参数值 ──

export type AnimatedParam = { keys: Scene3dKey[] }

export function isAnimated(value: Scene3dParam | undefined): value is AnimatedParam {
  return Boolean(value && typeof value === 'object' && Array.isArray((value as AnimatedParam).keys))
}

export function keysOf(node: Scene3dNode | undefined, key: string): Scene3dKey[] {
  const value = node?.params?.[key]
  return isAnimated(value) ? [...value.keys].sort((a, b) => a.frame - b.frame) : []
}

export function numberDefault(def: NumberParam, node: Scene3dNode, size: SizeCtx, frame: number): number {
  return typeof def.default === 'function' ? def.default(node, size, frame) : def.default
}

/** 数字参数在这一帧的值（打了关键帧的按关键帧插值），和 evaluate.ts 同一个函数 */
export function numberValue(def: NumberParam, node: Scene3dNode, size: SizeCtx, frame: number): number {
  return numAt(node, def.key, frame, numberDefault(def, node, size, frame))
}

/** 存的值 → 界面上显示的值（按 Blender 轴向显示的 Y 是存的 Z 取反，见 SHOWN_AXES） */
export function shownNumber(def: NumberParam, stored: number): number {
  return def.flip ? -stored : stored
}

/** 界面上输入 / 拖出来的值 → 写进工程的值 */
export function storedNumber(def: NumberParam, shown: number): number {
  return def.flip ? -shown : shown
}

export function colorDefault(def: ColorParam, node: Scene3dNode): string {
  return typeof def.default === 'function' ? def.default(node) : def.default
}

export function boolValue(def: BoolParam, node: Scene3dNode): boolean {
  return boolOf(node, def.key, def.default)
}

export function selectValue(def: SelectParam, node: Scene3dNode): string {
  return strOf(node, def.key, def.default)
}

export function numberParamOf(node: Scene3dNode | undefined, key: string): NumberParam | undefined {
  const def = node ? nodeDef(node.type) : undefined
  // 图层节点每一层的设置不在类型表里（跟着层走）：按参数名现拼（行名带上是第几层）
  const param = def?.params.find((item) => item.key === key) ?? (node?.type === 'layers2d' ? layerParamOf(key, true) : undefined)
  return param?.kind === 'number' ? param : undefined
}

/** 这个节点打了关键帧的参数（按类型表里的顺序；图层节点按层、层里按面板上的顺序） */
export function animatedKeys(node: Scene3dNode): string[] {
  const order = nodeDef(node.type)?.params.map((item) => item.key) ?? []
  const rank = (key: string): number => {
    const at = order.indexOf(key)
    if (at >= 0) return at
    const layer = node.type === 'layers2d' ? parseLayerParamKey(key) : null
    return layer ? 1000 + layer.n * 10 + LAYER_PROPS.indexOf(layer.prop) : 1e9
  }
  const keys = Object.keys(node.params ?? {}).filter((key) => isAnimated(node.params?.[key]))
  return keys.sort((a, b) => rank(a) - rank(b))
}

export function roundTo(value: number, decimals: number): number {
  const scale = 10 ** Math.max(0, Math.min(6, decimals))
  return Math.round(value * scale) / scale
}

export function clampParam(def: NumberParam, value: number): number {
  let out = Number.isFinite(value) ? value : 0
  if (def.min !== undefined) out = Math.max(def.min, out)
  if (def.max !== undefined) out = Math.min(def.max, out)
  return roundTo(out, def.decimals)
}

// ── 改图（全部是纯函数：给一份图，返回新的一份；没变就原样返回） ──

export function withNode(graph: Scene3d, nodeId: string, update: (node: Scene3dNode) => Scene3dNode): Scene3d {
  let changed = false
  const nodes = graph.nodes.map((node) => {
    if (node.id !== nodeId) return node
    const next = update(node)
    if (next !== node) changed = true
    return next
  })
  return changed ? { ...graph, nodes } : graph
}

function setRaw(node: Scene3dNode, key: string, value: Scene3dParam | undefined): Scene3dNode {
  const params = { ...(node.params ?? {}) }
  if (value === undefined) delete params[key]
  else params[key] = value
  return { ...node, params }
}

export function setParam(graph: Scene3d, nodeId: string, key: string, value: Scene3dParam | undefined): Scene3d {
  return withNode(graph, nodeId, (node) => setRaw(node, key, value))
}

function upsertKey(keys: Scene3dKey[], frame: number, value: number): Scene3dKey[] {
  const at = Math.max(0, Math.round(frame))
  const hit = keys.some((key) => key.frame === at)
  const next = hit ? keys.map((key) => (key.frame === at ? { ...key, value } : key)) : [...keys, { frame: at, value }]
  return next.sort((a, b) => a.frame - b.frame)
}

/**
 * 改一个数字参数（属性面板、视口拖动、G/R/S 都走这里）：
 * 打了关键帧的 → 在当前帧记 / 改一个关键帧；没打的 → 开着自动关键帧就记第一帧，不然直接改静态值。
 */
export function writeNumber(graph: Scene3d, nodeId: string, key: string, value: number, frame: number, autoKey: boolean): Scene3d {
  return withNode(graph, nodeId, (node) => {
    const current = node.params?.[key]
    if (isAnimated(current)) return setRaw(node, key, { keys: upsertKey(current.keys, frame, value) })
    if (autoKey) return setRaw(node, key, { keys: [{ frame: Math.max(0, Math.round(frame)), value }] })
    if (current === value) return node
    return setRaw(node, key, value)
  })
}

/** 点参数旁的菱形：这一帧有关键帧就删掉（删到一个不剩就变回静态值），没有就按当前值记一个 */
export function toggleKeyAt(graph: Scene3d, nodeId: string, key: string, frame: number, current: number): Scene3d {
  return withNode(graph, nodeId, (node) => {
    const raw = node.params?.[key]
    const at = Math.max(0, Math.round(frame))
    if (isAnimated(raw)) {
      if (raw.keys.some((item) => item.frame === at)) {
        const rest = raw.keys.filter((item) => item.frame !== at)
        return setRaw(node, key, rest.length ? { keys: rest } : current)
      }
      return setRaw(node, key, { keys: upsertKey(raw.keys, at, current) })
    }
    return setRaw(node, key, { keys: [{ frame: at, value: current }] })
  })
}

/**
 * 按角色自己的表情组，在 frame 这一帧切到一种表情（emotion = null 回到自然）：这一种记 100、别的记 0，
 * 前面 blend 帧处按原来的样子记一个关键帧（切换只花这么久，不会从上一个关键帧开始慢慢变）。
 * 没有表情动画时第 0 帧直接改静态值。回头补表情时衔接下一拍。
 */
export function setCharacterEmotion(graph: Scene3d, nodeId: string, emotion: string | null, frame: number, blend: number): Scene3d {
  const at = Math.max(0, Math.round(frame))
  return withNode(graph, nodeId, (node) => {
    const emotions = isXiaoju(node) ? XIAOJU_EMOTIONS : CHARACTER_EMOTIONS
    // 连续点选时，过渡最多退到前一个表情关键帧。各分量共用起点，避免删掉上一拍。
    const duration = Math.max(1, Math.round(blend))
    let from = Math.max(0, at - duration)
    let upcoming = Infinity
    for (const { key } of emotions) {
      const raw = node.params?.[key]
      if (!isAnimated(raw)) continue
      const current = numAt(node, key, at, 0)
      for (const k of raw.keys) {
        if (k.frame < at && k.frame > from) from = k.frame
        // 回到前面补表情，要在下一次变化前退出，否则会一直和后面的表情叠加。
        if (k.frame > at && k.frame < upcoming && k.value !== current) upcoming = k.frame
      }
    }
    let next = node
    for (const { key } of emotions) {
      const target = key === emotion ? 100 : 0
      const raw = node.params?.[key]
      const now = numAt(node, key, at, 0)
      const before = numAt(node, key, from, 0)
      if (Math.abs(before - target) < 1e-6 && Math.abs(now - target) < 1e-6) continue
      const animated = isAnimated(raw)
      if (at === 0 && !animated && !Number.isFinite(upcoming)) {
        next = setRaw(next, key, target)
        continue
      }
      let keys = animated ? raw.keys : []
      if (at > 0) keys = upsertKey(keys, from, before)
      keys = upsertKey(keys, at, target)
      if (Number.isFinite(upcoming)) {
        const hold = Math.max(at, upcoming - duration)
        // 对齐原来那段停顿的起点。保留下一拍的表情值及其后的自定义关键帧。
        if (hold > at) keys = upsertKey(keys, hold, target)
        keys = upsertKey(keys, upcoming, numAt(node, key, upcoming, 0))
      }
      next = setRaw(next, key, { keys })
    }
    return next
  })
}

/** 去掉一个参数的全部关键帧，停在 current 这个值上 */
export function clearKeys(graph: Scene3d, nodeId: string, key: string, current: number): Scene3d {
  return withNode(graph, nodeId, (node) => (isAnimated(node.params?.[key]) ? setRaw(node, key, current) : node))
}

/** 关键帧时间线里选中的一个关键帧 */
export type KeyRef = { node: string; param: string; frame: number }

export function keyRefId(ref: KeyRef): string {
  return `${ref.node}|${ref.param}|${ref.frame}`
}

function groupRefs(picks: KeyRef[]): Map<string, Map<string, Set<number>>> {
  const out = new Map<string, Map<string, Set<number>>>()
  for (const pick of picks) {
    let params = out.get(pick.node)
    if (!params) out.set(pick.node, (params = new Map()))
    let frames = params.get(pick.param)
    if (!frames) params.set(pick.param, (frames = new Set()))
    frames.add(pick.frame)
  }
  return out
}

/**
 * 一起挪几个关键帧（整组按同一个帧数平移，夹在 0..maxFrame 里，组内间距不变）。
 * 挪到的位置上原来有关键帧的，被挪过来的那个顶替掉。返回挪完之后的选中。
 */
export function moveKeys(graph: Scene3d, picks: KeyRef[], delta: number, maxFrame: number): { graph: Scene3d; moved: KeyRef[] } {
  if (!picks.length) return { graph, moved: picks }
  const lo = Math.min(...picks.map((pick) => pick.frame))
  const hi = Math.max(...picks.map((pick) => pick.frame))
  const d = Math.max(-lo, Math.min(Math.max(0, maxFrame) - hi, Math.round(delta)))
  if (d === 0) return { graph, moved: picks }
  const byNode = groupRefs(picks)
  const nodes = graph.nodes.map((node) => {
    const params = byNode.get(node.id)
    if (!params) return node
    let next = node
    for (const [param, frames] of params) {
      const raw = next.params?.[param]
      if (!isAnimated(raw)) continue
      const moving = raw.keys.filter((key) => frames.has(key.frame)).map((key) => ({ ...key, frame: key.frame + d }))
      const landed = new Set(moving.map((key) => key.frame))
      const staying = raw.keys.filter((key) => !frames.has(key.frame) && !landed.has(key.frame))
      next = setRaw(next, param, { keys: [...staying, ...moving].sort((a, b) => a.frame - b.frame) })
    }
    return next
  })
  return { graph: { ...graph, nodes }, moved: picks.map((pick) => ({ ...pick, frame: pick.frame + d })) }
}

/** 删几个关键帧；一个参数的关键帧删光了就停在被删的第一个关键帧的值上 */
export function deleteKeys(graph: Scene3d, picks: KeyRef[]): Scene3d {
  if (!picks.length) return graph
  const byNode = groupRefs(picks)
  const nodes = graph.nodes.map((node) => {
    const params = byNode.get(node.id)
    if (!params) return node
    let next = node
    for (const [param, frames] of params) {
      const raw = next.params?.[param]
      if (!isAnimated(raw)) continue
      const rest = raw.keys.filter((key) => !frames.has(key.frame))
      const fallback = raw.keys.find((key) => frames.has(key.frame))?.value ?? 0
      next = setRaw(next, param, rest.length ? { keys: rest } : fallback)
    }
    return next
  })
  return { ...graph, nodes }
}

/** 改几个关键帧的缓动（到下一个关键帧之间怎么过渡）。ease = 默认平滑时不写字段 */
export function setKeysEase(graph: Scene3d, picks: KeyRef[], ease: string): Scene3d {
  if (!picks.length) return graph
  const byNode = groupRefs(picks)
  const nodes = graph.nodes.map((node) => {
    const params = byNode.get(node.id)
    if (!params) return node
    let next = node
    for (const [param, frames] of params) {
      const raw = next.params?.[param]
      if (!isAnimated(raw)) continue
      const keys = raw.keys.map((key) => {
        if (!frames.has(key.frame)) return key
        const { ease: _old, ...rest } = key
        return ease === 'ease' ? rest : { ...rest, ease }
      })
      next = setRaw(next, param, { keys })
    }
    return next
  })
  return { ...graph, nodes }
}

/** 一组节点里全部关键帧所在的帧（去重、排好序）：上下方向键跳关键帧用 */
export function keyFrames(graph: Scene3d, nodeIds?: ReadonlySet<string>): number[] {
  const frames = new Set<number>()
  for (const node of graph.nodes) {
    if (nodeIds && !nodeIds.has(node.id)) continue
    for (const value of Object.values(node.params ?? {})) {
      if (isAnimated(value)) for (const key of value.keys) frames.add(key.frame)
    }
  }
  return [...frames].sort((a, b) => a - b)
}

// ── 节点 ──

const ID_PREFIX: Record<string, string> = {
  input: 'in',
  text: 'text',
  solid: 'solid',
  plane: 'pl',
  replicator: 'rep',
  curve: 'curve',
  curveInstance: 'oncurve',
  transform3d: 'group',
  merge3d: 'merge',
  camera: 'camera',
  cameraTrack: 'camtrack',
  render3d: 'render',
  merge2d: 'mix',
  layers2d: 'layers',
  aiMatte: 'aimatte',
  customMatte: 'matte',
  planarTrack: 'ptrack',
  blur: 'blur',
  color: 'grade',
  key: 'key',
  mask: 'mask',
  planeSplit: 'split',
  wrap: 'wrap',
  output: 'output',
  empty: 'empty',
  textSplit: 'chars',
  model: 'model',
  texture: 'tex',
  character: 'fruit',
  light: 'light',
  atmosphere: 'sky',
  clouds: 'cloud',
  group: 'grp'
}

export function uniqueNodeId(graph: Scene3d, type: string, taken?: Set<string>): string {
  const prefix = ID_PREFIX[type] ?? type
  const used = taken ?? new Set(graph.nodes.map((node) => node.id))
  for (let n = 1; ; n += 1) {
    const id = `${prefix}${n}`
    if (!used.has(id)) return id
  }
}

export function addNode(
  graph: Scene3d,
  type: string,
  x: number,
  y: number,
  extra?: { name?: string; params?: Scene3dNode['params']; group?: string | null }
): { graph: Scene3d; id: string } {
  const id = uniqueNodeId(graph, type)
  const node: Scene3dNode = { id, type, x: Math.round(x), y: Math.round(y) }
  if (extra?.name) node.name = extra.name
  if (extra?.params && Object.keys(extra.params).length) node.params = extra.params
  if (extra?.group) node.group = extra.group
  return { graph: { ...graph, nodes: [...graph.nodes, node] }, id }
}

/** 把几个节点放进 level 这一层（新加的节点跟着节点区当前进到的组走） */
export function placeInLevel(graph: Scene3d, ids: Iterable<string>, level: string | null): Scene3d {
  const pick = new Set(ids)
  if (!pick.size) return graph
  let changed = false
  const nodes = graph.nodes.map((node) => {
    if (!pick.has(node.id) || (node.group ?? null) === level) return node
    changed = true
    if (level) return { ...node, group: level }
    const { group: _old, ...rest } = node
    return rest
  })
  return changed ? { ...graph, nodes } : graph
}

/** 删节点，连带删掉接在它们身上的线；删节点组连组里的东西一起删 */
export function removeNodes(graph: Scene3d, ids: Iterable<string>): Scene3d {
  const drop = new Set(ids)
  for (const id of [...drop]) {
    const node = graph.nodes.find((item) => item.id === id)
    if (node?.type === 'group') for (const inside of descendantsOf(graph, id)) drop.add(inside)
  }
  if (!drop.size) return graph
  return {
    ...graph,
    nodes: graph.nodes.filter((node) => !drop.has(node.id)),
    links: graph.links.filter((link) => !drop.has(link.from[0]) && !drop.has(link.to[0]))
  }
}

export function moveNodes(graph: Scene3d, ids: ReadonlySet<string>, dx: number, dy: number): Scene3d {
  if (!ids.size || (dx === 0 && dy === 0)) return graph
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      ids.has(node.id) ? { ...node, x: Math.round((node.x ?? 0) + dx), y: Math.round((node.y ?? 0) + dy) } : node
    )
  }
}

export function renameNode(graph: Scene3d, id: string, name: string): Scene3d {
  const trimmed = name.trim()
  return withNode(graph, id, (node) => {
    if ((node.name ?? '') === trimmed) return node
    const { name: _old, ...rest } = node
    return trimmed ? { ...rest, name: trimmed } : rest
  })
}

// ── 连线 ──

export type PortRef = [string, string]

export function sameLink(a: Scene3dLink, b: Scene3dLink): boolean {
  return a.from[0] === b.from[0] && a.from[1] === b.from[1] && a.to[0] === b.to[0] && a.to[1] === b.to[1]
}

/** fromNode 是不是在 toNode 的下游（再从 fromNode 连到 toNode 就成环了） */
function reaches(graph: Scene3d, start: string, goal: string): boolean {
  const seen = new Set<string>()
  const queue = [start]
  while (queue.length) {
    const current = queue.shift() as string
    if (current === goal) return true
    if (seen.has(current)) continue
    seen.add(current)
    for (const link of graph.links) if (link.from[0] === current) queue.push(link.to[0])
  }
  return false
}

export function canConnect(graph: Scene3d, rawFrom: PortRef, rawTo: PortRef): { ok: true } | { ok: false; reason: string } {
  // 组外面的插口换成组里面真的那个
  const from = resolvePort(graph, rawFrom)
  const to = resolvePort(graph, rawTo)
  if (from[0] === to[0]) return { ok: false, reason: '不能连到自己身上' }
  const a = portTypeOf(graph, from[0], from[1], 'out')
  const b = portTypeOf(graph, to[0], to[1], 'in')
  if (!a || !b) return { ok: false, reason: '插口不存在' }
  if (a !== b) return { ok: false, reason: `类型对不上：${PORT_LABEL[a]} 接不到 ${PORT_LABEL[b]}` }
  if (reaches(graph, to[0], from[0])) return { ok: false, reason: '这样连会绕成一个圈' }
  return { ok: true }
}

/** 连一条线。输入插口只能接一条：原来接着的那条换掉（组外面的插口换成组里面真的那个） */
export function connect(graph: Scene3d, rawFrom: PortRef, rawTo: PortRef): Scene3d {
  const from = resolvePort(graph, rawFrom)
  const to = resolvePort(graph, rawTo)
  const links = graph.links.filter((link) => !(link.to[0] === to[0] && link.to[1] === to[1]))
  return { ...graph, links: [...links, { from: [from[0], from[1]], to: [to[0], to[1]] }] }
}

export function disconnect(graph: Scene3d, target: Scene3dLink): Scene3d {
  const links = graph.links.filter((link) => !sameLink(link, target))
  return links.length === graph.links.length ? graph : { ...graph, links }
}

export function linkInto(graph: Scene3d, nodeId: string, port: string): Scene3dLink | undefined {
  const [node, inner] = resolvePort(graph, [nodeId, port])
  return graph.links.find((link) => link.to[0] === node && link.to[1] === inner)
}

function upstreamNode(graph: Scene3d, nodeId: string, port: string): Scene3dNode | undefined {
  const link = linkInto(graph, nodeId, port)
  return link ? graph.nodes.find((node) => node.id === link.from[0]) : undefined
}

/**
 * 主链：输出往上找到的第一个渲染3D（2D 合并先找前景、再找背景，图层从图层 1 往下，模糊 / 调色往上穿 —— 和引擎 evaluate.ts 选视口场景的顺序一样），
 * 加上它的摄像机和场景口上的合并3D。视口显示的、新加平面接进去的都是这一条。
 */
export function mainChain(graph: Scene3d): {
  output?: Scene3dNode
  render?: Scene3dNode
  camera?: Scene3dNode
  merge?: Scene3dNode
} {
  const output = graph.nodes.find((node) => node.type === 'output')
  if (!output) return {}
  const seen = new Set<string>()
  const find = (node: Scene3dNode | undefined): Scene3dNode | undefined => {
    if (!node || seen.has(node.id)) return undefined
    seen.add(node.id)
    if (node.type === 'render3d') return node
    if (node.type === 'merge2d') return find(upstreamNode(graph, node.id, 'top')) ?? find(upstreamNode(graph, node.id, 'base'))
    if (node.type === 'layers2d') {
      for (const layer of layersOf(graph, node.id)) {
        const hit = find(layer.source)
        if (hit) return hit
      }
      return undefined
    }
    if (node.type === 'planarTrack') return find(upstreamNode(graph, node.id, 'image')) ?? find(upstreamNode(graph, node.id, 'pin'))
    if (['blur', 'color', 'key', 'mask', 'aiMatte', 'customMatte'].includes(node.type)) return find(upstreamNode(graph, node.id, 'image'))
    return undefined
  }
  const render = find(upstreamNode(graph, output.id, 'image'))
  if (!render) return { output }
  const camera = upstreamNode(graph, render.id, 'camera')
  const scene = upstreamNode(graph, render.id, 'scene')
  return {
    output,
    render,
    camera: camera?.type === 'camera' ? camera : undefined,
    merge: scene?.type === 'merge3d' ? scene : undefined
  }
}

/**
 * 接到多输入节点的「输入 1」（最上面），原来接着的按顺序往后挪一个号（顺带把空号补齐，叠放顺序不变）。
 * 合并3D、变换3D 里输入 1 在最上面，所以新放进来的东西一样远时盖在原来的上面 —— 和剪辑页里新轨道在上面一样。
 */
export function insertAtTop(graph: Scene3d, nodeId: string, from: PortRef): Scene3d {
  const existing = graph.links
    .map((link, index) => ({ link, index, match: link.to[0] === nodeId ? /^in(\d*)$/.exec(link.to[1]) : null }))
    .filter((item) => item.match)
    .sort((a, b) => Number(a.match?.[1] || 0) - Number(b.match?.[1] || 0))
  const renumber = new Map<number, string>()
  existing.forEach((item, order) => renumber.set(item.index, `in${order + 2}`))
  const links = graph.links.map((link, index) => {
    const port = renumber.get(index)
    return port ? { ...link, to: [nodeId, port] as [string, string] } : link
  })
  return { ...graph, links: [...links, { from: [from[0], from[1]], to: [nodeId, 'in1'] }] }
}

/** 把场景进、场景出的节点（平面分割）插在 sceneNodeId 后面：原来从它出去的场景线改从新节点出去，它再接到新节点的场景口 */
export function insertSceneAfter(graph: Scene3d, sceneNodeId: string, filterId: string): Scene3d {
  const links = graph.links.map((link) =>
    link.from[0] === sceneNodeId && link.from[1] === 'scene' ? { ...link, from: [filterId, 'scene'] as [string, string] } : link
  )
  return connect({ ...graph, links }, [sceneNodeId, 'scene'], [filterId, 'scene'])
}

/**
 * 新加的包裹吸附「模型」口该接哪个：选中的就是模型 → 它；一起选中的模型 / 空物体 / 变换3D（不是要包的那张平面）→ 第一个；
 * 都没有：图里最外层的模型（不挂在空物体、变换3D 下面的模型或装着模型的空物体）只有一个 → 它（导入的模型是一组时就是那个最外层的空物体）
 */
export function wrapTargetOf(graph: Scene3d, anchor: Scene3dNode | undefined, selected: readonly string[]): Scene3dNode | null {
  if (anchor?.type === 'model') return anchor
  const holders = new Set(['model', 'empty', 'transform3d'])
  for (const id of selected) {
    if (id === anchor?.id) continue
    const node = graph.nodes.find((item) => item.id === id)
    if (node && holders.has(node.type)) return node
  }
  const byId = new Map(graph.nodes.map((node) => [node.id, node]))
  const parentOf = (id: string): string | undefined =>
    graph.links.find((link) => link.from[0] === id && ['empty', 'transform3d'].includes(byId.get(link.to[0])?.type ?? ''))?.to[0]
  const roots = new Set<string>()
  for (const node of graph.nodes) {
    if (node.type !== 'model') continue
    let top = node.id
    const seen = new Set<string>([top])
    for (let up = parentOf(top); up && !seen.has(up); up = parentOf(up)) {
      seen.add(up)
      top = up
    }
    roots.add(top)
  }
  if (roots.size !== 1) return null
  return byId.get([...roots][0] as string) ?? null
}

/** 把图像进、图像出的节点（遮罩）插在平面的图像口前面：原来接在平面上的图改接到新节点，新节点再接到平面 */
export function insertImageBefore(graph: Scene3d, planeId: string, filterId: string): Scene3d {
  const existing = linkInto(graph, planeId, 'image')
  const next = existing ? connect(graph, [existing.from[0], existing.from[1]], [filterId, 'image']) : graph
  return connect(next, [filterId, 'image'], [planeId, 'image'])
}

/**
 * 把一个场景节点（新加的平面）接进主链的合并3D 的输入 1（最上面）。
 * 渲染3D 的场景口还空着 → 直接接上；接的不是合并3D → 中间插一个合并3D，原来的在输入 2、新的在输入 1。
 */
export function attachToScene(graph: Scene3d, sceneNodeId: string): Scene3d {
  const chain = mainChain(graph)
  if (!chain.render) return graph
  if (chain.merge) return insertAtTop(graph, chain.merge.id, [sceneNodeId, 'scene'])
  const existing = linkInto(graph, chain.render.id, 'scene')
  if (!existing) return connect(graph, [sceneNodeId, 'scene'], [chain.render.id, 'scene'])
  const x = (chain.render.x ?? 0) - 180
  const y = chain.render.y ?? 0
  const added = addNode(graph, 'merge3d', x, y)
  let next = connect(added.graph, [sceneNodeId, 'scene'], [added.id, 'in1'])
  next = connect(next, [existing.from[0], existing.from[1]], [added.id, 'in2'])
  return connect(next, [added.id, 'scene'], [chain.render.id, 'scene'])
}

// ── 摄像机跟踪 ──

/** 变换3D 自己的位置 / 旋转 / 缩放都是默认值（没挪、没转、没缩放、没打关键帧）：组里的坐标就是组外面的坐标 */
export function identityTransform(node: Scene3dNode): boolean {
  const p = node.params ?? {}
  const is = (key: string, value: number): boolean => p[key] === undefined || p[key] === value
  return ['positionX', 'positionY', 'positionZ', 'rotationX', 'rotationY', 'rotationZ'].every((key) => is(key, 0)) && is('scale', 100)
}

/**
 * 主链场景里打开了「跟着跟踪的物体动」的变换3D（反转运动时贴在物体上的东西放进它）；没有返回 undefined。
 * plain = 只要自己没挪过的（组里的坐标就是跟踪的物体坐标，按跟踪点算出来的位置直接能用）
 */
export function followTrackGroupOf(graph: Scene3d, plain = false): Scene3dNode | undefined {
  const render = mainChain(graph).render
  if (!render) return undefined
  return graph.nodes.find(
    (node) =>
      node.type === 'transform3d' &&
      boolOf(node, 'followTrack', TRANSFORM3D_DEFAULTS.followTrack) &&
      (!plain || identityTransform(node)) &&
      reaches(graph, node.id, render.id)
  )
}

/** 只有一个图像输入、原样往下传画面的节点：往上找素材时穿过去 */
/** 往上找素材输入时能穿过去的节点（不改图的几何：素材画面框还在原处） */
const IMAGE_PASS = new Set(['key', 'color', 'blur', 'aiMatte', 'customMatte', 'planarTrack'])

/** 从一个图像输入口往上（穿过抠像 / 调色 / 模糊）找到的素材输入节点；接的不是素材返回 undefined */
export function footageInputOf(graph: Scene3d, nodeId: string, port = 'image'): Scene3dNode | undefined {
  let current = upstreamNode(graph, nodeId, port)
  const seen = new Set<string>()
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    if (current.type === 'input') return current
    if (!IMAGE_PASS.has(current.type)) return undefined
    current = upstreamNode(graph, current.id, 'image')
  }
  return undefined
}

/** 平面上贴的是哪个素材输入（往上穿过抠像 / 调色 / 模糊），中间隔没隔着抠像 */
function planeFootageOf(graph: Scene3d, planeId: string): { footage: Scene3dNode; keyed: boolean } | undefined {
  let current = upstreamNode(graph, planeId, 'image')
  let keyed = false
  const seen = new Set<string>()
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    if (current.type === 'input') return { footage: current, keyed }
    if (!IMAGE_PASS.has(current.type)) return undefined
    if (current.type === 'key') keyed = true
    current = upstreamNode(graph, current.id, 'image')
  }
  return undefined
}

/**
 * 跟踪的素材有没有跟着摄像机：主链场景里有一张打开「跟随摄像机」的平面贴着它（背景或抠好的前景），
 * 或者它接在输出那个「合并」的背景口上（以前「一键接好」的接法，成片一样对）
 */
function footageIsPlate(graph: Scene3d, footageId: string): boolean {
  const chain = mainChain(graph)
  if (!chain.render) return false
  const render = chain.render
  const locked = graph.nodes.some(
    (node) =>
      node.type === 'plane' &&
      boolOf(node, 'followCamera', PLANE_DEFAULTS.followCamera) &&
      planeFootageOf(graph, node.id)?.footage.id === footageId &&
      reaches(graph, node.id, render.id)
  )
  if (locked) return true
  const root = chain.output ? upstreamNode(graph, chain.output.id, 'image') : undefined
  return root?.type === 'merge2d' && footageInputOf(graph, root.id, 'base')?.id === footageId
}

/**
 * 摄像机跟踪节点接没接好：素材口有没有素材、主链渲染3D 的摄像机口是不是接的它、
 * 素材有没有当背景跟着摄像机（没有的话，摄像机一动素材就在画面里滑走）
 */
export function cameraTrackWiring(graph: Scene3d, trackId: string): { footage: boolean; camera: boolean; plate: boolean } {
  const render = mainChain(graph).render
  const footage = footageInputOf(graph, trackId)
  return {
    footage: Boolean(footage),
    camera: Boolean(render && linkInto(graph, render.id, 'camera')?.from[0] === trackId),
    plate: Boolean(footage && footageIsPlate(graph, footage.id))
  }
}

/**
 * 摄像机跟踪「一键接好」（一步改完，一步撤销）：
 *   1. 素材口接上 footageId（素材输入）；
 *   2. 主链渲染3D 的摄像机口接到跟踪节点（原来接的摄像机节点留着，只是不接了）；
 *   3. 铺这段素材的平面打开「跟随摄像机」：直接接（或隔着调色 / 模糊）的当背景 —— 素材贴在摄像机上，摄像机怎么动都正好对在画面上；
 *      隔着抠像的当前景 —— 抠出来的人物挡在 3D 物体前面。当背景的都不在主链场景里 → 第一张接回去；
 *      这段素材一张平面都没有 → 新加一张当背景接进主链的合并3D（只有抠像平面的不加：多半是绿幕，背景要换成 3D 场景）；
 *   4. 以前的接法（素材接在输出那个「合并」的背景口、平面断开）改过来：背景口断开，免得素材画两遍。
 * 已经打开「跟随摄像机」的平面不动（叠放是用户自己定的）。返回改了哪几处（一句一项）。
 */
export function wireCameraTrack(graph: Scene3d, trackId: string, footageId: string): { graph: Scene3d; changes: string[] } | { error: string } {
  const footage = graph.nodes.find((node) => node.id === footageId)
  if (!graph.nodes.some((node) => node.id === trackId) || !footage) return { error: '节点已经不在了' }
  const chain = mainChain(graph)
  if (!chain.output) return { error: '节点图里没有「输出」节点' }
  if (!chain.render) return { error: '从「输出」往上找不到渲染3D：先接好 渲染3D → 输出' }
  const render = chain.render
  const out = chain.output
  let g = graph
  const changes: string[] = []
  if (footageInputOf(g, trackId)?.id !== footageId) {
    g = connect(g, [footageId, 'image'], [trackId, 'image'])
    changes.push(`「${nodeLabel(footage)}」接到「素材」口`)
  }
  if (linkInto(g, render.id, 'camera')?.from[0] !== trackId) {
    g = connect(g, [trackId, 'camera'], [render.id, 'camera'])
    changes.push('摄像机口接到渲染3D')
  }
  const shown = g.nodes.flatMap((node) => {
    if (node.type !== 'plane') return []
    const via = planeFootageOf(g, node.id)
    return via && via.footage.id === footageId ? [{ node, keyed: via.keyed }] : []
  })
  const backs = shown.filter((item) => !item.keyed).map((item) => item.node)
  const fronts = shown.filter((item) => item.keyed).map((item) => item.node)
  const off = (node: Scene3dNode): boolean => !boolOf(node, 'followCamera', PLANE_DEFAULTS.followCamera)
  const backOn = backs.filter(off)
  for (const plane of backOn) {
    g = setParam(g, plane.id, 'followCamera', true)
    // 以前手动切过「当前景」又关掉的：回到默认的当背景
    if (strOf(plane, 'followLayer', PLANE_DEFAULTS.followLayer) !== 'back') g = setParam(g, plane.id, 'followLayer', undefined)
  }
  if (backOn.length) changes.push(`${backOn.map((node) => `「${nodeLabel(node)}」`).join('、')}打开了「跟随摄像机」：素材贴在摄像机上当背景`)
  const frontOn = fronts.filter(off)
  for (const plane of frontOn) {
    g = setParam(g, plane.id, 'followCamera', true)
    g = setParam(g, plane.id, 'followLayer', 'front')
  }
  if (frontOn.length) {
    changes.push(`${frontOn.map((node) => `「${nodeLabel(node)}」`).join('、')}打开了「跟随摄像机 · 当前景」：抠出来的部分挡在 3D 物体前面`)
  }
  if (!backs.some((plane) => reaches(g, plane.id, render.id))) {
    const back = backs[0]
    if (back) {
      g = attachToScene(g, back.id)
      changes.push(`「${nodeLabel(back)}」接回 3D 场景`)
    } else if (!fronts.length) {
      const added = addNode(g, 'plane', (footage.x ?? 0) + 150, footage.y ?? 0, { params: { followCamera: true } })
      g = connect(added.graph, [footageId, 'image'], [added.id, 'image'])
      g = attachToScene(g, added.id)
      changes.push(`加了一张跟随摄像机的平面铺「${nodeLabel(footage)}」当背景`)
    }
  }
  // 以前的接法：素材接在输出那个「合并」的背景口 —— 现在背景是 3D 场景里的平面了，断开免得画两遍
  const backInScene = backs.some((plane) => reaches(g, plane.id, render.id)) || (!backs.length && !fronts.length)
  const root = linkInto(g, out.id, 'image')
  const mix = root ? g.nodes.find((node) => node.id === root.from[0]) : undefined
  const base = mix?.type === 'merge2d' ? linkInto(g, mix.id, 'base') : undefined
  if (backInScene && mix && base && footageInputOf(g, mix.id, 'base')?.id === footageId && mainChain(g).render?.id === render.id) {
    g = disconnect(g, base)
    changes.push(`「${nodeLabel(mix)}」的背景口断开（素材改成 3D 场景里跟随摄像机的背景）`)
  }
  return { graph: g, changes }
}

// ── 复制粘贴 ──

export type NodeClipboard = { nodes: Scene3dNode[]; links: Scene3dLink[] }

/** 复制几个节点和它们之间的线（输出节点整张图只能有一个，不复制）；复制节点组连组里的东西一起复制 */
export function copyNodes(graph: Scene3d, ids: ReadonlySet<string>): NodeClipboard | null {
  const pick = new Set(ids)
  for (const id of ids) {
    const node = graph.nodes.find((item) => item.id === id)
    if (node?.type === 'group') for (const inside of descendantsOf(graph, id)) pick.add(inside)
  }
  const nodes = graph.nodes.filter((node) => pick.has(node.id) && !nodeDef(node.type)?.unique)
  if (!nodes.length) return null
  const kept = new Set(nodes.map((node) => node.id))
  const links = graph.links.filter((link) => kept.has(link.from[0]) && kept.has(link.to[0]))
  return JSON.parse(JSON.stringify({ nodes, links })) as NodeClipboard
}

/**
 * 粘贴：节点换新 id、挪 dx / dy；组里的节点跟着它的组（组也是一起复制的），最外面那一层放进 level（当前进到的组）
 */
export function pasteNodes(graph: Scene3d, clip: NodeClipboard, dx: number, dy: number, level: string | null = null): { graph: Scene3d; ids: string[] } {
  const taken = new Set(graph.nodes.map((node) => node.id))
  const remap = new Map<string, string>()
  for (const node of clip.nodes) {
    const id = uniqueNodeId(graph, node.type, taken)
    taken.add(id)
    remap.set(node.id, id)
  }
  const top: string[] = []
  const nodes: Scene3dNode[] = clip.nodes.map((node) => {
    const copy = JSON.parse(JSON.stringify(node)) as Scene3dNode
    const id = remap.get(node.id) as string
    const inner = node.group ? remap.get(node.group) : undefined
    const { group: _old, ...rest } = copy
    const placed: Scene3dNode = inner
      ? { ...rest, id, group: inner }
      : { ...rest, id, x: Math.round((node.x ?? 0) + dx), y: Math.round((node.y ?? 0) + dy), ...(level ? { group: level } : {}) }
    if (!inner) top.push(id)
    if (placed.ports) placed.ports = placed.ports.map((port) => ({ ...port, node: remap.get(port.node) ?? port.node }))
    return placed
  })
  const links: Scene3dLink[] = clip.links.map((link) => ({
    from: [remap.get(link.from[0]) ?? link.from[0], link.from[1]],
    to: [remap.get(link.to[0]) ?? link.to[0], link.to[1]]
  }))
  return { graph: { ...graph, nodes: [...graph.nodes, ...nodes], links: [...graph.links, ...links] }, ids: top }
}

// ── 节点区里的几何 ──

export const NODE_W = 116
const PORT_GAP = 14

export function nodeHeight(graph: Scene3d, node: Scene3dNode): number {
  const n = Math.max(inputPorts(graph, node).length, outputPorts(node, graph).length)
  return Math.max(40, n * PORT_GAP + 18)
}

// ── 父子级（视口里 Ctrl+P / Alt+P） ──

/** 能当父级的节点：接进来的东西挂在它下面 */
export function canParent(node: Scene3dNode | undefined): boolean {
  return node?.type === 'empty' || node?.type === 'transform3d'
}

/** 下一个空着的多输入插口（in1、in2…） */
function nextFreeInput(graph: Scene3d, nodeId: string): string {
  const used = new Set(graph.links.filter((link) => link.to[0] === nodeId).map((link) => link.to[1]))
  for (let n = 1; ; n += 1) if (!used.has(`in${n}`)) return `in${n}`
}

/**
 * 设父级：这几个节点原来从场景口接出去的线都断开，改接到 parentId 的空插口上（它们的位置换算由调用方另外写）。
 * 父级是它们自己的子孙（会接成圈）的跳过
 */
export function parentTo(graph: Scene3d, childIds: readonly string[], parentId: string): { graph: Scene3d; moved: string[] } {
  let g = graph
  const moved: string[] = []
  for (const childId of childIds) {
    if (childId === parentId || reaches(g, parentId, childId)) continue
    const out = outputPorts(g.nodes.find((node) => node.id === childId) ?? { id: '', type: '' }, g).find((port) => port.type === 'scene')
    if (!out) continue
    const ref = resolvePort(g, [childId, out.id])
    g = { ...g, links: g.links.filter((link) => !(link.from[0] === ref[0] && link.from[1] === ref[1])) }
    g = connect(g, ref, [parentId, nextFreeInput(g, parentId)])
    moved.push(childId)
  }
  return { graph: g, moved }
}

/** 这个节点现在的父级（场景口接进了哪个空物体 / 变换3D）；没有返回 undefined */
export function parentOf(graph: Scene3d, childId: string): Scene3dNode | undefined {
  const out = outputPorts(graph.nodes.find((node) => node.id === childId) ?? { id: '', type: '' }, graph).find((port) => port.type === 'scene')
  if (!out) return undefined
  const ref = resolvePort(graph, [childId, out.id])
  for (const link of graph.links) {
    if (link.from[0] !== ref[0] || link.from[1] !== ref[1]) continue
    const target = graph.nodes.find((node) => node.id === link.to[0])
    if (canParent(target)) return target
  }
  return undefined
}

/** 清除父级：从父级上摘下来，接到父级接着的地方（父级上一层的合并3D / 父级），找不到就接进主链的合并3D */
export function clearParent(graph: Scene3d, childIds: readonly string[]): { graph: Scene3d; moved: string[] } {
  let g = graph
  const moved: string[] = []
  for (const childId of childIds) {
    const parent = parentOf(g, childId)
    if (!parent) continue
    const out = outputPorts(g.nodes.find((node) => node.id === childId) ?? { id: '', type: '' }, g).find((port) => port.type === 'scene')
    if (!out) continue
    const ref = resolvePort(g, [childId, out.id])
    g = { ...g, links: g.links.filter((link) => !(link.from[0] === ref[0] && link.from[1] === ref[1] && link.to[0] === parent.id)) }
    const up = g.links.find((link) => link.from[0] === parent.id && link.from[1] === 'scene')
    const target = up ? g.nodes.find((node) => node.id === up.to[0]) : undefined
    if (target && nodeDef(target.type)?.multiInput === 'scene') g = connect(g, ref, [target.id, nextFreeInput(g, target.id)])
    else g = attachToScene(g, ref[0])
    moved.push(childId)
  }
  return { graph: g, moved }
}

// ── 文字拆分 ──

/**
 * 文字拆分「一键接到曲线实例」：每个输出口按顺序接到一个曲线实例的输入 1、2、3…，数量设成字数、按输入轮流。
 * 下游已经有曲线实例就用它（先把它原来的输入口都断开），没有就新加一个曲线实例 + 一条地面上的圆弧，接进主链的合并3D
 */
export function wireSplitToCurve(graph: Scene3d, splitId: string): { graph: Scene3d; curveInstanceId: string; count: number } | null {
  const split = graph.nodes.find((node) => node.id === splitId && node.type === 'textSplit')
  if (!split) return null
  const outs = textSplitOutputs(graph, split)
  if (!outs.length) return null
  let g = graph
  const existing = g.links.find((link) => link.from[0] === splitId && g.nodes.find((node) => node.id === link.to[0])?.type === 'curveInstance')
  let instanceId = existing?.to[0]
  if (instanceId) {
    const id = instanceId
    g = { ...g, links: g.links.filter((link) => !(link.to[0] === id && /^in\d*$/.test(link.to[1]))) }
  } else {
    const x = (split.x ?? 0) + 200
    const y = split.y ?? 0
    const curve = addNode(g, 'curve', x, y + 120, { params: { shape: 'arc', plane: 'xz' }, group: split.group ?? null })
    const instance = addNode(curve.graph, 'curveInstance', x + 180, y, { group: split.group ?? null })
    g = connect(instance.graph, [curve.id, 'curve'], [instance.id, 'curve'])
    g = attachToScene(g, instance.id)
    instanceId = instance.id
  }
  const id = instanceId
  outs.forEach((port, i) => {
    g = connect(g, [splitId, port.id], [id, `in${i + 1}`])
  })
  g = setParam(g, id, 'distribute', 'count')
  g = setParam(g, id, 'count', outs.length)
  g = setParam(g, id, 'pick', 'cycle')
  return { graph: g, curveInstanceId: id, count: outs.length }
}

// ── 图层（2D）：几张图按图层叠，图层 1（in1）在最上面；排序 = 换插口号，每层的设置跟着挪 ──

const LAYER_LABEL: Record<LayerProp, string> = { visible: '显示', opacity: '不透明度', blend: '混合模式', offsetX: '偏移 X', offsetY: '偏移 Y', scale: '缩放' }

/**
 * 第 n 层的设置（属性面板「图层」列表里那一层展开后的几行）。long = 行名带上是第几层（关键帧时间线用：「图层 2 · 不透明度」）
 */
export function layerParamDefs(n: number, long = false): ParamDef[] {
  const D = LAYER_DEFAULTS
  const group = `图层 ${n}`
  const label = (prop: LayerProp): string => (long ? `${group} · ${LAYER_LABEL[prop]}` : LAYER_LABEL[prop])
  const key = (prop: LayerProp): string => layerParamKey(n, prop)
  return [
    { kind: 'bool', key: key('visible'), label: label('visible'), group, default: D.visible },
    { kind: 'number', key: key('opacity'), label: label('opacity'), group, ...PCT, min: 0, max: 100, default: D.opacity },
    {
      kind: 'select',
      key: key('blend'),
      label: label('blend'),
      group,
      options: BLEND_MODES.map((item) => ({ value: item.value, label: item.label })),
      default: D.blend
    },
    { kind: 'number', key: key('offsetX'), label: label('offsetX'), group, unit: 'px', step: 1, decimals: 1, default: D.offsetX },
    { kind: 'number', key: key('offsetY'), label: label('offsetY'), group, unit: 'px', step: 1, decimals: 1, default: D.offsetY },
    { kind: 'number', key: key('scale'), label: label('scale'), group, unit: '%', step: 0.5, min: 0, decimals: 2, default: D.scale }
  ]
}

function layerParamOf(key: string, long: boolean): ParamDef | undefined {
  const parsed = parseLayerParamKey(key)
  return parsed ? layerParamDefs(parsed.n, long).find((def) => def.key === key) : undefined
}

export type LayerEntry = {
  /** 接在第几个插口上（in{slot}） */
  slot: number
  link: Scene3dLink
  /** 这一层的图是哪个节点出的 */
  source: Scene3dNode | undefined
}

/** 图层节点接着的各层，从上到下（图层 1 在前）；同一个口接了两条线（坏数据）时以后一条为准，和求值一样 */
export function layersOf(graph: Scene3d, nodeId: string): LayerEntry[] {
  const bySlot = new Map<number, LayerEntry>()
  for (const link of graph.links) {
    if (link.to[0] !== nodeId) continue
    const match = /^in(\d+)$/.exec(link.to[1])
    if (match) bySlot.set(Number(match[1]), { slot: Number(match[1]), link, source: graph.nodes.find((node) => node.id === link.from[0]) })
  }
  return [...bySlot.values()].sort((a, b) => a.slot - b.slot)
}

/** 组上露着的插口指的是 nodeId 的 from 口的，改指到 to（插口号换了 / 节点换了，组外面接着的线不断） */
function remapExposed(graph: Scene3d, map: (node: string, port: string) => PortRef | null): Scene3d {
  let changed = false
  const nodes = graph.nodes.map((node) => {
    if (node.type !== 'group' || !node.ports?.length) return node
    let touched = false
    const ports = node.ports.map((port) => {
      const to = map(port.node, port.port)
      if (!to || (to[0] === port.node && to[1] === port.port)) return port
      touched = true
      return { ...port, node: to[0], port: to[1] }
    })
    if (!touched) return node
    changed = true
    return { ...node, ports }
  })
  return changed ? { ...graph, nodes } : graph
}

/**
 * 按 order（各层现在的插口号，从上到下）重新排：插口号排成 1、2、3…，每层的设置（含关键帧）跟着层挪。
 * order 里没列的层按原来的先后跟在后面；已经没接线的层留下的设置一并清掉。没变返回原图
 */
export function reorderLayers(graph: Scene3d, nodeId: string, order: readonly number[]): Scene3d {
  const node = graph.nodes.find((item) => item.id === nodeId)
  if (!node || !nodeDef(node.type)?.multiInput) return graph
  const layers = layersOf(graph, nodeId)
  const slots = layers.map((entry) => entry.slot)
  const listed = order.filter((slot, i) => slots.includes(slot) && order.indexOf(slot) === i)
  const wanted = [...listed, ...slots.filter((slot) => !listed.includes(slot))]
  const renumber = new Map(wanted.map((slot, i) => [slot, i + 1]))
  const orphan = Object.keys(node.params ?? {}).some((key) => {
    const parsed = parseLayerParamKey(key)
    return parsed !== null && !renumber.has(parsed.n)
  })
  const stale = graph.links.some((link) => link.to[0] === nodeId && /^in\d+$/.test(link.to[1]) && !layers.some((entry) => entry.link === link))
  if (!orphan && !stale && wanted.every((slot, i) => slot === i + 1)) return graph
  const kept = new Set(layers.map((entry) => entry.link))
  const links = graph.links
    .filter((link) => !(link.to[0] === nodeId && /^in\d+$/.test(link.to[1]) && !kept.has(link)))
    .map((link) => {
      if (!kept.has(link)) return link
      const to = renumber.get(Number(link.to[1].slice(2))) as number
      return { from: link.from, to: [nodeId, `in${to}`] as PortRef }
    })
  const params: Record<string, Scene3dParam> = {}
  for (const [key, value] of Object.entries(node.params ?? {})) {
    const parsed = parseLayerParamKey(key)
    if (!parsed) params[key] = value
    else {
      const to = renumber.get(parsed.n)
      if (to !== undefined) params[layerParamKey(to, parsed.prop)] = value
    }
  }
  const nodes = graph.nodes.map((item) => (item.id === nodeId ? { ...item, params } : item))
  return remapExposed({ ...graph, nodes, links }, (owner, port) => {
    if (owner !== nodeId) return null
    const match = /^in(\d+)$/.exec(port)
    const to = match ? renumber.get(Number(match[1])) : undefined
    return to ? [nodeId, `in${to}`] : null
  })
}

/** 把从上往下数第 from 层挪到第 to 层（都从 0 数）；越界的夹到头尾 */
export function moveLayer(graph: Scene3d, nodeId: string, from: number, to: number): Scene3d {
  const slots = layersOf(graph, nodeId).map((entry) => entry.slot)
  if (from < 0 || from >= slots.length) return graph
  const target = Math.max(0, Math.min(slots.length - 1, Math.round(to)))
  if (target === from) return graph
  const order = [...slots]
  const [moved] = order.splice(from, 1)
  order.splice(target, 0, moved as number)
  return reorderLayers(graph, nodeId, order)
}

/** 去掉一层（断开那条线，设置也清掉），下面的层往上补 */
export function removeLayer(graph: Scene3d, nodeId: string, slot: number): Scene3d {
  const entry = layersOf(graph, nodeId).find((item) => item.slot === slot)
  if (!entry) return graph
  const g = { ...graph, links: graph.links.filter((link) => !(link.to[0] === nodeId && link.to[1] === `in${slot}`)) }
  return reorderLayers(g, nodeId, [])
}

/** 几张图接成新的层：top = 放在最上面（原来的往下挪），否则接在最下面。已经是这个节点的层的跳过 */
export function addLayers(graph: Scene3d, nodeId: string, sources: readonly PortRef[], where: 'top' | 'bottom' = 'bottom'): Scene3d {
  const node = graph.nodes.find((item) => item.id === nodeId)
  if (node?.type !== 'layers2d') return graph
  let g = reorderLayers(graph, nodeId, [])
  const existing = layersOf(g, nodeId)
  const fresh = sources.filter(
    (ref, i) =>
      !existing.some((entry) => entry.link.from[0] === ref[0] && entry.link.from[1] === ref[1]) &&
      sources.findIndex((other) => other[0] === ref[0] && other[1] === ref[1]) === i &&
      ref[0] !== nodeId &&
      !reaches(g, nodeId, ref[0])
  )
  if (!fresh.length) return g
  const count = existing.length
  if (where === 'top') {
    // 原来的层先挪到后面的插口号上（设置跟着挪），空出前面的
    const shift = fresh.length
    const links = g.links.map((link) => {
      const match = link.to[0] === nodeId ? /^in(\d+)$/.exec(link.to[1]) : null
      return match ? { from: link.from, to: [nodeId, `in${Number(match[1]) + shift}`] as PortRef } : link
    })
    const params: Record<string, Scene3dParam> = {}
    for (const [key, value] of Object.entries(g.nodes.find((item) => item.id === nodeId)?.params ?? {})) {
      const parsed = parseLayerParamKey(key)
      params[parsed ? layerParamKey(parsed.n + shift, parsed.prop) : key] = value
    }
    g = remapExposed(
      { ...g, links, nodes: g.nodes.map((item) => (item.id === nodeId ? { ...item, params } : item)) },
      (owner, port) => {
        const match = owner === nodeId ? /^in(\d+)$/.exec(port) : null
        return match ? [nodeId, `in${Number(match[1]) + shift}`] : null
      }
    )
    fresh.forEach((ref, i) => {
      g = { ...g, links: [...g.links, { from: ref, to: [nodeId, `in${i + 1}`] }] }
    })
    return g
  }
  fresh.forEach((ref, i) => {
    g = { ...g, links: [...g.links, { from: ref, to: [nodeId, `in${count + i + 1}`] }] }
  })
  return g
}

/**
 * 「合并」换成「图层」（画面不变，一步撤销）：前景当图层 1（带着它的混合模式、不透明度、偏移、缩放，关键帧也带着），背景当下面一层；
 * 背景接的又是一个只给它用的合并（同一层组里），就接着往下摊开 —— 一串合并变成一个图层节点。
 * 前景接的合并不摊开（那是整体带着不透明度 / 混合模式叠上去的，拆开画面会变）。返回新节点 id
 */
export function mergeToLayers(graph: Scene3d, mergeId: string): { graph: Scene3d; id: string; layers: number } | null {
  const merge = graph.nodes.find((node) => node.id === mergeId && node.type === 'merge2d')
  if (!merge) return null
  const level = merge.group ?? null
  const layers: Array<{ from: PortRef; params: Record<string, Scene3dParam> }> = []
  const absorbed: Scene3dNode[] = []
  // 摊开的合并上露在组外的口 → 新节点的哪个口
  const exposed = new Map<string, PortRef>()
  let current: Scene3dNode | undefined = merge
  while (current) {
    absorbed.push(current)
    const top = linkInto(graph, current.id, 'top')
    const base = linkInto(graph, current.id, 'base')
    if (top) {
      const params: Record<string, Scene3dParam> = {}
      for (const prop of ['blend', 'opacity', 'offsetX', 'offsetY', 'scale'] as const) {
        const value = current.params?.[prop]
        if (value !== undefined) params[prop] = value
      }
      layers.push({ from: top.from, params })
      exposed.set(`${current.id}|top`, [mergeId, `in${layers.length}`])
    }
    if (!base) break
    const below = graph.nodes.find((node) => node.id === base.from[0])
    const users = graph.links.filter((link) => link.from[0] === base.from[0] && link.from[1] === base.from[1])
    if (below?.type === 'merge2d' && users.length === 1 && (below.group ?? null) === level && !absorbed.includes(below)) {
      current = below
      continue
    }
    layers.push({ from: base.from, params: {} })
    exposed.set(`${current.id}|base`, [mergeId, `in${layers.length}`])
    break
  }
  if (!layers.length) return null
  const added = addNode(graph, 'layers2d', merge.x ?? 0, merge.y ?? 0, { group: level, ...(merge.name ? { name: merge.name } : {}) })
  const id = added.id
  let g = added.graph
  const params: Record<string, Scene3dParam> = {}
  layers.forEach((layer, i) => {
    for (const [prop, value] of Object.entries(layer.params)) params[layerParamKey(i + 1, prop as LayerProp)] = value
  })
  g = withNode(g, id, (node) => ({ ...node, params }))
  // 下游接着「合并」的线改从新节点出；摊开的合并一起删掉（它们之间的线、接进来的线跟着没了）
  const downstream = g.links.filter((link) => link.from[0] === mergeId).map((link) => ({ from: [id, 'image'] as PortRef, to: link.to }))
  g = removeNodes(g, absorbed.map((node) => node.id))
  g = { ...g, links: [...g.links, ...layers.map((layer, i) => ({ from: layer.from, to: [id, `in${i + 1}`] as PortRef })), ...downstream] }
  g = remapExposed(g, (owner, port) => {
    if (owner === mergeId && port === 'image') return [id, 'image']
    const hit = exposed.get(`${owner}|${port}`)
    return hit ? [id, hit[1]] : null
  })
  return { graph: g, id, layers: layers.length }
}

/** 第 index 个插口（共 count 个）相对节点顶边的高度 */
export function portOffsetY(index: number, count: number, height: number): number {
  return height / 2 + 4 + (index - (count - 1) / 2) * PORT_GAP
}
