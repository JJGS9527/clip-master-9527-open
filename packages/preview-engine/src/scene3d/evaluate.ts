/**
 * 3D合成节点图求值：节点图 + 片段内帧号 → 这一帧要画什么（纯函数，不碰 three.js，也不碰画布）。
 *
 * 预览、导出、3D 视口都从这里拿；渲染只认这里给的描述 —— 同一帧永远是同一个描述。
 *
 * 结果是一棵图像树：接在「输出」上的那张图（ImageOp）。图来自素材输入（子时间线的一层）、纯色 / 渐变、文字、
 * 渲染3D（三维场景 + 摄像机），中间可以经过 2D 的合并、模糊、调色、遮罩（形状在 mask.ts）。渲染3D 里的场景又是一棵对象树：
 * 平面（贴一张图）、变换3D（一组对象一起动）、复制器（一张或几张图排成阵列）、
 * 曲线实例（接进来的对象沿一条曲线摆开，平面还能顺着曲线弯；曲线来自曲线节点，几何在 curve.ts）、
 * 平面分割（按形状把平面切成里外两块，各自能挪），由合并3D 收在一起。
 *
 * 单位：毫米 = 像素；角度：度，旋转顺序和 CSS / AE 一样是 Y → X → Z；Y 朝上，Z 朝向摄像机。
 * 叠放：离摄像机近的盖住远的；一样近时看插口 —— 合并3D / 变换3D 的「输入 1」在最上面（和节点区里从上往下排的顺序一致），
 * 复制器后面的实例盖住前面的。
 */
import { ATLAS_STYLE, type AtlasFrame } from './atlasData'
import { paramTrackAt } from '@kb/composition-graph'
import type { Scene3d, Scene3dNode } from '@kb/project-schema'
import {
  CAMERA_TRACK_DEFAULTS,
  decodeCameraTrack,
  decodeTrackAlign,
  decodeUserPoints,
  prepareCameraTrack,
  rotationToEulerYXZ,
  trackFocalAt,
  trackedCameraAt,
  trackedObjectAt,
  type CameraTrackSolve,
  type TrackViewOptions
} from './cameraTrack'
import {
  CURVE_DEFAULTS,
  CURVE_INSTANCE_DEFAULTS,
  CURVE_SHAPE_IDS,
  apply3,
  buildCurve,
  curveDefaults,
  curveFrameAt,
  curveInstanceSpacing,
  curvePlaneMatrix,
  curvePolyline,
  curveSpots,
  decodeCurvePoints,
  defaultFreePoints,
  eulerYXZMatrix,
  mul3,
  mulMat4,
  transformCurve,
  trsMatrix,
  type CurveAlign,
  type CurveBend,
  type CurvePath,
  type CurvePlane,
  type CurveShape,
  type CurveSpec,
  type Mat4
} from './curve'
import { characterAt } from './character'
import { TOON_DEFAULTS, type ToonPalette, type ToonSettings } from './toon'
import { RIG_DEFAULTS, rigPoseAt, type RigPose } from './rigPose'
import { TOON_CARD_DEFAULTS, toonCardKindOf, type ToonCardDesc } from './toonCard'
import { SCIENCE_DEFAULTS, type ScienceBoard } from './scienceBoard'
import { MASK_SHAPE_IDS, decodeMaskPath, maskShapeCenter, presetContours, type MaskShape, type MaskShapeKind } from './mask'
import { parseRotoRef, type RotoRef } from '../rotoCodec'
import { decodeTrack, mapQuad, maskKeyOf, parseQuad, quadToQuadMat, trackQuadOf, trackSampleAt, type Mat3, type Quad } from '../tracking'

/** 50mm 镜头配 36mm 宽底片（AE 同款口径）。默认摄像机距离 = 焦距 / 36 × 画面宽，z=0 平面和 2D 像素对齐 */
export const DEFAULT_FOCAL_MM = 50
export const SENSOR_WIDTH_MM = 36

export function defaultCameraDistance(width: number, focalMm: number = DEFAULT_FOCAL_MM): number {
  return (focalMm / SENSOR_WIDTH_MM) * width
}

export type Vec3 = [number, number, number]
/** fps：云层飘动、雨雪下落按秒算（不给按 30） */
export type EvalSize = { width: number; height: number; fps?: number }

// ── 参数默认值（界面上的参数表 scene3dGraph.ts 用的是同一份，属性面板显示的和画出来的才对得上） ──

export const PLANE_DEFAULTS = { scale: 100, opacity: 100, doubleSided: true, radius: 0, followCamera: false, followLayer: 'back' } as const
/** 变换3D：followTrack = 跟着摄像机跟踪（反转运动）跟出来的物体动 */
export const TRANSFORM3D_DEFAULTS = { followTrack: false } as const
export const SHADOW_DEFAULTS = { color: '#000000', opacity: 45, blur: 40, offsetX: 0, offsetY: 30, distance: 30 } as const
export const TEXT_DEFAULTS = {
  text: '标题文字',
  font: 'sans',
  size: 120,
  weight: 700,
  color: '#ffffff',
  align: 'center',
  lineHeight: 1.25,
  letterSpacing: 0,
  strokeWidth: 0,
  strokeColor: '#000000'
} as const
export const SOLID_DEFAULTS = { mode: 'solid', colorA: '#2f6bff', colorB: '#0b1020', angle: 180 } as const
export const MERGE2D_DEFAULTS = { blend: 'normal', opacity: 100, offsetX: 0, offsetY: 0, scale: 100 } as const

/**
 * 图层节点：几张图按图层叠起来，接在「图层 1」（in1）上的在最上面（和合并3D 的输入 1 在最上面一样）。
 * 每一层的设置存在节点参数里，按它接的插口号记：`in2_opacity` = 图层 2 的不透明度。排序 = 换插口号（设置跟着挪）
 */
export const LAYER_DEFAULTS = { visible: true, opacity: 100, blend: 'normal', offsetX: 0, offsetY: 0, scale: 100 } as const
export type LayerProp = keyof typeof LAYER_DEFAULTS
export const LAYER_PROPS = Object.keys(LAYER_DEFAULTS) as LayerProp[]

/**
 * AI 抠像（MODNet / BiRefNet，整段逐帧推理）、自定义抠像（SAM 2.1：在参考帧上框 / 点主体，再逐帧跟踪）：
 * 遮罩是对着素材算的（逐帧遮罩 .kbroto 按素材时间存），用的时候按素材输入的画面框贴回这张图上。
 * choke：收缩 / 扩展（%，−100..100，±100 ≈ 长边的 2%）；soften：羽化（像素）
 */
export const AI_MATTE_DEFAULTS = { model: 'auto', choke: 0, soften: 0, invert: false, view: 'image' } as const
export const CUSTOM_MATTE_DEFAULTS = { choke: 0, soften: 0, invert: false, view: 'image' } as const

/**
 * 2D 平面跟踪：在参考帧上框一块平面（四个角），OpenCV 逐帧跟着它（和剪辑页「平面跟踪」同一个跟踪器），
 * 然后把「贴图」口的图钉在这块平面上（over = 贴到素材上，pin = 只出贴好的图），或者只出这块的形状、打码、模糊。
 * expand：区域放大（%）；feather：边缘羽化（像素）；mosaic：马赛克格子大小（像素）；blur：模糊半径（像素）；smooth：前后几帧平均（压抖动）
 */
export const PLANAR_TRACK_DEFAULTS = {
  apply: 'over',
  fit: 'stretch',
  opacity: 100,
  feather: 0,
  expand: 100,
  mosaic: 24,
  blur: 24,
  tracker: 'perspective',
  smooth: 0
} as const

/** 第 n 层（接在 in{n} 上）的某项设置存在哪个参数里 */
export function layerParamKey(n: number, prop: LayerProp): string {
  return `in${n}_${prop}`
}

/** 参数名 → 第几层、哪一项；不是图层设置返回 null */
export function parseLayerParamKey(key: string): { n: number; prop: LayerProp } | null {
  const match = /^in(\d+)_(\w+)$/.exec(key)
  if (!match) return null
  const prop = match[2] as LayerProp
  return LAYER_PROPS.includes(prop) ? { n: Number(match[1]), prop } : null
}
export const BLUR_DEFAULTS = { radius: 12, edge: 'transparent' } as const
export const COLOR_DEFAULTS = { brightness: 100, contrast: 100, saturation: 100, hue: 0 } as const
/** 抠像：参数名、取值、算法和剪辑页「色度抠像」效果（effects.ts fx-chroma）一样，两边抠出来一样 */
export const KEY_DEFAULTS = {
  color: '#00ff00',
  similarity: 0.12,
  blend: 0.1,
  spill: 0.45,
  clipBlack: 0,
  clipWhite: 1,
  gamma: 1,
  invert: false,
  smooth: true,
  view: 'image'
} as const
/**
 * 遮罩形状（2D 遮罩、平面分割共用）：形状、多边形边数、星形角数 / 内径（%）、矩形圆角、中心（像素，相对图正中间，Y 往下）、
 * 自定义路径的缩放（%）、旋转（度，顺时针为正）、羽化、扩展（像素）。宽高默认见 maskDefaultSize
 */
export const MASK_SHAPE_DEFAULTS = {
  shape: 'ellipse',
  sides: 6,
  corners: 5,
  inner: 45,
  round: 0,
  centerX: 0,
  centerY: 0,
  scale: 100,
  rotation: 0,
  feather: 0,
  expand: 0
} as const
/** 2D 遮罩：浓度（%，100 = 形状外面全透明）、反转、显示（image = 遮好的画面，matte = 只看遮罩） */
export const MASK_DEFAULTS = { ...MASK_SHAPE_DEFAULTS, density: 100, invert: false, view: 'image' } as const
/** 平面分割：留下哪块（inside = 形状里面，outside = 形状外面，both = 两块都要，能分开挪） */
export const PLANE_SPLIT_DEFAULTS = { ...MASK_SHAPE_DEFAULTS, keep: 'inside' } as const
/**
 * 包裹吸附：mode = project（沿平面朝向投到模型上）/ nearest（吸到最近的表面）；direction = 投的方向（both 两边都找、back 往平面背后、front 往正面）；
 * offset = 离表面多远（毫米）；amount = 包上去多少（%，0 = 原地不动，打关键帧就是吸上去的动画）；detail = 平面长的那边切多少格；
 * miss = 投不到模型上的部分（hide 藏起来、keep 留在原地）
 */
export const WRAP_DEFAULTS = { mode: 'project', direction: 'both', offset: 1, amount: 100, detail: 64, miss: 'hide' } as const
/** 包裹的平面长的那边最多切多少格（另一边按宽高比，总共不超过 WRAP_MAX_CELLS 格） */
export const WRAP_MAX_DETAIL = 128
export const ORBIT_DEFAULTS = { azimuth: 0, elevation: 0 } as const
export const REPLICATOR_DEFAULTS = {
  layout: 'grid',
  columns: 3,
  rows: 3,
  count: 8,
  arc: 360,
  faceOut: true,
  cardScale: 30,
  opacity: 100,
  stagger: 0,
  staggerOrder: 'forward',
  seed: 1
} as const

/**
 * 模型节点的材质（导入时按文件里的材质填好；百分比的存百分比）。贴图走左边的纹理插口，参数在纹理节点上。
 * alphaMode：opaque = 不透明，blend = 半透明混合，mask = 按 alphaCutoff 镂空（和 glTF 一样）
 */
export const MODEL_DEFAULTS = {
  color: '#ffffff',
  metalness: 0,
  roughness: 50,
  emissive: '#000000',
  emissiveStrength: 100,
  opacity: 100,
  alphaMode: 'opaque',
  alphaCutoff: 50,
  doubleSided: false,
  flatShading: false,
  wireframe: false,
  vertexColors: true,
  castShadow: true,
  receiveShadow: true,
  normalStrength: 100,
  aoStrength: 100,
  /** 着色方式：auto = 跟着渲染3D 的风格（卡通 / 标准），standard = PBR，toon = 卡通（三渲二） */
  shading: 'auto',
  /** 卡通描边粗细（像素，按 1080 高）；-1 = 跟着渲染3D */
  outline: -1,
  /** 描边颜色；空 = 跟着渲染3D */
  outlineColor: '',
  /** 卡通渲染时白模 / 灰模自动上色：auto = 跟着渲染3D，on = 总是按名字配色，off = 用模型自己的颜色 */
  autoColor: 'auto'
} as const

/** 模型节点左边的纹理插口：插口 id → 材质里的哪张贴图 */
export const MODEL_TEXTURE_PORTS = [
  { id: 'baseColor', label: '基础色', slot: 'map' },
  { id: 'normal', label: '法线', slot: 'normalMap' },
  { id: 'roughness', label: '粗糙度', slot: 'roughnessMap' },
  { id: 'metallic', label: '金属度', slot: 'metalnessMap' },
  { id: 'emissive', label: '自发光', slot: 'emissiveMap' },
  { id: 'ao', label: '环境光遮蔽', slot: 'aoMap' },
  { id: 'alpha', label: '透明度', slot: 'alphaMap' }
] as const

/**
 * 纹理节点：source = file（一张图片文件）/ model（模型文件里自带的第 textureIndex 张图）；接了「画面」口就用那张图（视频也行）。
 * 平铺、偏移、旋转按 UV 算；flipY auto = 跟着模型格式走（glTF 不翻，OBJ / FBX 翻）
 */
export const TEXTURE_DEFAULTS = {
  source: 'file',
  repeatX: 1,
  repeatY: 1,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  wrap: 'repeat',
  flipY: 'auto',
  pixelated: false,
  uvChannel: 0,
  strength: 100
} as const

/** 空物体：视口里画成什么样（成片里不画）、多大（毫米） */
export const EMPTY_DEFAULTS = { display: 'axes', displaySize: 300 } as const

/**
 * 灯光：强度按 three.js 的物理单位（点光 / 聚光是坎德拉、按米算衰减；太阳光是勒克斯；面光是尼特），
 * 场景里 1 毫米 = 1 像素，渲染时换算成米。range = 照多远（毫米，0 = 不限）；angle = 聚光锥的张角（度），blend = 边缘软多少（%）
 */
export const LIGHT_DEFAULTS = {
  light: 'point',
  color: '#ffffff',
  groundColor: '#3a3226',
  range: 0,
  angle: 45,
  blend: 15,
  width: 1000,
  height: 1000,
  castShadow: true,
  shadowSoftness: 2
} as const
export const LIGHT_INTENSITY: Record<LightKind, number> = { point: 20, spot: 40, sun: 3, area: 10, ambient: 0.4, hemisphere: 1 }

/**
 * 天气大气：Preetham 天空（浑浊度、瑞利 / 米氏散射）、太阳（高度、方位，可以带一盏太阳光和投影）、天空环境光照、
 * 高度雾、雨雪。方位：0° = 太阳在镜头正前方（逆光），90° = 右边，180° = 在镜头背后（顺光）
 */
export const ATMOSPHERE_DEFAULTS = {
  sky: true,
  turbidity: 2.5,
  rayleigh: 1.5,
  mieCoefficient: 0.5,
  mieDirectionalG: 80,
  skyBrightness: 100,
  sunElevation: 35,
  sunAzimuth: 200,
  sunLight: true,
  sunIntensity: 3,
  sunColorAuto: true,
  sunColor: '#fff4e0',
  sunDisk: true,
  sunSize: 100,
  sunShadow: true,
  envLight: true,
  envIntensity: 100,
  groundColor: '#4a4a46',
  stars: false,
  starBrightness: 100,
  fog: false,
  fogVisibility: 2000,
  fogColorAuto: true,
  fogColor: '#c8d0da',
  fogHeight: 200,
  fogPlanes: false,
  precipitation: 'none',
  precipIntensity: 60,
  precipWind: 10,
  precipSpeed: 100,
  precipSize: 100,
  precipOpacity: 70
} as const

/**
 * 白色无缝影棚：纯色的底（或透明），地面只留投影（地面和背景是同一个颜色，融成一片、看不出地平线），
 * 影棚环境光（反射里映出柔光箱，和没打灯时的中性影棚一样），一盏投影的主光（方位同天气大气：0° = 镜头正前方逆光，180° = 镜头背后）。
 * 地面高度按毫米；投影柔和是投影贴图的模糊半径
 */
export const STUDIO_DEFAULTS = {
  backdrop: 'color',
  background: '#ffffff',
  floorY: 0,
  floorShadow: true,
  shadowOpacity: 34,
  shadowColor: '#2c3140',
  shadowSoftness: 6,
  contactShadow: 35,
  keyLight: true,
  keyIntensity: 1.4,
  keyColor: '#fff8ef',
  keyElevation: 64,
  keyAzimuth: 205,
  keyShadow: true,
  envIntensity: 100
} as const

/** 动态云层：覆盖率、密度、云底高度和厚度（米）、风速（米 / 秒）和风向（度，0 = 往镜头里飘）、云自己变化快慢 */
export const CLOUD_DEFAULTS = {
  cloudType: 'cumulus',
  coverage: 45,
  density: 60,
  altitude: 1500,
  thickness: 1200,
  scale: 100,
  windSpeed: 8,
  windDirection: 60,
  evolution: 30,
  detail: 60,
  brightness: 100,
  shadowColor: '#5d6878',
  opacity: 100,
  seed: 1
} as const
/** 一个渲染3D 最多几层云（多了只取前几层） */
export const CLOUD_LAYERS_MAX = 3

/** 文字拆分：按字 / 词 / 行拆；center = 每块都在原点（接曲线实例），keep = 保持原来的排版位置 */
export const TEXT_SPLIT_DEFAULTS = { mode: 'char', skipSpaces: true, layout: 'center', opacity: 100, doubleSided: true } as const
/** 一个文字拆分最多出这么多块（插口） */
export const TEXT_SPLIT_MAX = 200

/** 渲染3D：受光的模型、天空、云的色调映射和曝光（EV）。卡片（平面上的图）不受影响，照旧和 2D 逐像素一样 */
export const RENDER3D_DEFAULTS = {
  toneMapping: 'neutral',
  exposure: 0,
  /** standard = PBR（照片感）；toon = 卡通（三渲二：平涂两档明暗 + 墨线描边，见 toon.ts） */
  style: 'standard',
  toonShade: TOON_DEFAULTS.shade,
  toonShadeColor: TOON_DEFAULTS.shadeColor,
  toonEdge: TOON_DEFAULTS.edge * 100,
  toonSoft: TOON_DEFAULTS.soft * 100,
  toonOutline: TOON_DEFAULTS.outline,
  toonOutlineColor: TOON_DEFAULTS.outlineColor,
  toonLightAzimuth: TOON_DEFAULTS.lightAzimuth,
  toonLightElevation: TOON_DEFAULTS.lightElevation,
  toonShadows: TOON_DEFAULTS.shadows,
  toonAutoColor: TOON_DEFAULTS.autoColor,
  toonPalette: TOON_DEFAULTS.palette,
  toonSky: TOON_DEFAULTS.sky,
  toonSkyTop: TOON_DEFAULTS.skyTop,
  toonSkyHorizon: TOON_DEFAULTS.skyHorizon,
  toonSkyGround: TOON_DEFAULTS.skyGround
} as const

/** 出现时间段（片段内帧号，[timeIn, timeOut)）：不写 = 从头到尾。关键帧时间线上的片段条改的就是它们 */
export const TIME_IN_KEY = 'timeIn'
export const TIME_OUT_KEY = 'timeOut'

/** 这个节点自己的出现时间段（不管它在哪个组里）；out = Infinity 表示到片段结束 */
export function timeRangeOf(node: Scene3dNode | undefined): { in: number; out: number } {
  const a = node?.params?.[TIME_IN_KEY]
  const b = node?.params?.[TIME_OUT_KEY]
  const lo = typeof a === 'number' && Number.isFinite(a) ? Math.max(0, Math.round(a)) : 0
  const hi = typeof b === 'number' && Number.isFinite(b) ? Math.max(lo + 1, Math.round(b)) : Number.POSITIVE_INFINITY
  return { in: lo, out: hi }
}

/** 遮罩形状默认的宽高：画面短边的一半（默认的椭圆是个圆，落在画面正中间） */
export function maskDefaultSize(size: EvalSize): number {
  return Math.round(Math.min(size.width, size.height) * 0.5)
}

/** 复制器默认的间距 / 圆环半径：跟画面尺寸走（默认 30% 大的卡片排 3×3 正好落在画面里） */
export function replicatorSpacing(size: EvalSize): { x: number; y: number; radius: number } {
  return { x: Math.round(size.width * 0.33), y: Math.round(size.height * 0.33), radius: Math.round(size.width * 0.8) }
}

/** 2D 合并的混合模式（value 存进工程，op 是画布的 globalCompositeOperation） */
export const BLEND_MODES = [
  { value: 'normal', label: '正常', op: 'source-over' },
  { value: 'multiply', label: '正片叠底', op: 'multiply' },
  { value: 'screen', label: '滤色', op: 'screen' },
  { value: 'overlay', label: '叠加', op: 'overlay' },
  { value: 'soft-light', label: '柔光', op: 'soft-light' },
  { value: 'hard-light', label: '强光', op: 'hard-light' },
  { value: 'darken', label: '变暗', op: 'darken' },
  { value: 'lighten', label: '变亮', op: 'lighten' },
  { value: 'color-dodge', label: '颜色减淡', op: 'color-dodge' },
  { value: 'color-burn', label: '颜色加深', op: 'color-burn' },
  { value: 'difference', label: '差值', op: 'difference' },
  { value: 'add', label: '相加', op: 'lighter' }
] as const

// ── 图像 ──

/** comp = 整幅画面那么大；media = 只要素材本身那一块（视频 / 图片按长宽比放进画面后的框，留边不要） */
export type InputFit = 'comp' | 'media'
export type InputOp = { kind: 'input'; nodeId: string; fit: InputFit }
export type GradientMode = 'solid' | 'linear' | 'radial'
export type SolidOp = {
  kind: 'solid'
  nodeId: string
  mode: GradientMode
  colorA: string
  colorB: string
  /** 线性渐变的方向，和 CSS 一样：0 = 往上，90 = 往右，180 = 往下 */
  angle: number
  width: number
  height: number
}
export type TextAlign = 'left' | 'center' | 'right'
export type TextStyle = {
  text: string
  /** fontKit 的档位（sans / serif / round / kai / mono），或 `kb:` + 内置字体 key（kb:heavy…） */
  font: string
  size: number
  weight: number
  color: string
  align: TextAlign
  /** 行距：相邻两行基线之间 = 字号 × 这个数 */
  lineHeight: number
  letterSpacing: number
  /** 描边粗细（往外描的像素数） */
  strokeWidth: number
  strokeColor: string
}
export type TextOp = { kind: 'text'; nodeId: string; style: TextStyle }
/** 卡通卡片（三渲二的 MG 小卡片，见 toonCard.ts）：一张刚好包住卡片的透明图 */
export type ToonCardOp = { kind: 'toonCard'; nodeId: string; card: ToonCardDesc }
export type Render3dOp = { kind: 'render3d'; nodeId: string; scene: SceneDesc }
export type Merge2dOp = {
  kind: 'merge2d'
  nodeId: string
  base: ImageOp | null
  top: ImageOp | null
  blend: string
  opacity: number
  /** 前景相对画面中心的偏移（像素，Y 向下为正，和 2D 画面一样） */
  offset: [number, number]
  scale: number
}
/** 图层节点里的一层（按中心对齐画进工程画面那么大的图里） */
export type LayerDesc = {
  /** 接在第几个插口上（in{slot}） */
  slot: number
  image: ImageOp
  /** 关着显示的层只在它通向渲染3D 时留着（视口要它的场景），合成时不画 */
  visible: boolean
  blend: string
  opacity: number
  /** 相对画面中心的偏移（像素，Y 向下为正） */
  offset: [number, number]
  scale: number
}
/** layers 从上到下：layers[0] 盖在最上面（画的时候倒着画） */
export type Layers2dOp = { kind: 'layers2d'; nodeId: string; layers: LayerDesc[] }
/**
 * AI 抠像 / 自定义抠像：按素材输入这一帧的素材时间取逐帧遮罩（roto）；自定义抠像还没跟踪时用参考帧上那一张（still，不跟着动）。
 * 遮罩铺在素材输入的画面框上（「整幅画面」时是素材按比例放进画面后的那个框），框外透明
 */
export type MatteOp = {
  kind: 'matte'
  nodeId: string
  source: ImageOp
  /** 遮罩是对哪个素材输入算的（按它的素材时间取帧、按它的画面框对齐）；找不到 = null（原样透过去） */
  footage: string | null
  roto: RotoRef | null
  /** 参考帧上的遮罩（自定义抠像，tracking.ts encodeMask 的串）；没有 = '' */
  still: string
  /** −1..1 */
  choke: number
  /** 羽化（像素） */
  soften: number
  invert: boolean
  /** true = 只看遮罩（白 = 留下） */
  view: boolean
}
export type PlanarApply = 'over' | 'pin' | 'matte' | 'mosaic' | 'blur'
export type PlanarFit = 'stretch' | 'contain' | 'cover'
/** 2D 平面跟踪：区域 = 参考帧上的四角经跟踪数据（参考帧 → 当帧的单应）换到这一帧，按素材输入的画面框换成像素 */
export type PlanarOp = {
  kind: 'planar'
  nodeId: string
  /** 被跟踪的素材（出的图和它一样大） */
  footage: ImageOp
  footageInput: string | null
  /** 钉到平面上的图（贴图 / 只出贴图时用） */
  pin: ImageOp | null
  apply: PlanarApply
  fit: PlanarFit
  opacity: number
  feather: number
  /** 区域放大倍数（1 = 原样） */
  expand: number
  mosaic: number
  blur: number
  /** 参考帧上的区域（源画面归一化，左上、右上、右下、左下）；还没框 = null */
  region: Quad | null
  /** tracking.ts encodeTrack 的串；还没跟踪 = '' */
  track: string
  /** 跟踪的是哪个素材（换了素材就对不上） */
  trackAsset: string
  smooth: number
}

/** 平面跟踪这一帧的状态：none = 还没跟踪（区域不动）；lost = 这一帧跟丢了（沿用相邻帧）；outside = 超出跟踪过的范围；mismatch = 素材换了 */
export type PlanarState = 'none' | 'tracked' | 'lost' | 'outside' | 'mismatch'

/**
 * 平面跟踪的区域在这一帧到了哪里（源画面归一化）：参考帧上的区域经「参考帧 → 当帧」的单应换过来。
 * H 给编辑层用：在别的帧上改区域时按 H 的逆换回参考帧（跟踪平面、再调表面，和剪辑页一样）。
 * srcTime / assetId = 被跟踪的素材这一帧的素材时间、资产 id（不知道就 null，区域按参考帧上的不动）
 */
export function planarMotionAt(
  region: Quad | null,
  track: string,
  trackAsset: string,
  srcTime: number | null,
  assetId: string | null,
  smooth = 0
): { quad: Quad | null; H: Mat3 | null; state: PlanarState } {
  if (!region) return { quad: null, H: null, state: 'none' }
  const data = track ? decodeTrack(track) : null
  if (!data || srcTime === null || !Number.isFinite(srcTime)) return { quad: region, H: null, state: 'none' }
  if (trackAsset && assetId && trackAsset !== assetId) return { quad: region, H: null, state: 'mismatch' }
  const sample = trackSampleAt(data, srcTime, smooth)
  const H = quadToQuadMat(trackQuadOf(data, data.ref - data.first), sample.quad)
  if (!H) return { quad: region, H: null, state: 'lost' }
  return { quad: mapQuad(H, region), H, state: sample.outside ? 'outside' : sample.lost ? 'lost' : 'tracked' }
}
export type BlurOp = { kind: 'blur'; nodeId: string; source: ImageOp | null; radius: number; edge: 'transparent' | 'extend' }
export type ColorOp = {
  kind: 'color'
  nodeId: string
  source: ImageOp | null
  /** 百分比（100 = 不变） */
  brightness: number
  contrast: number
  saturation: number
  /** 色相旋转（度） */
  hue: number
}
export type KeyOp = {
  kind: 'key'
  nodeId: string
  source: ImageOp | null
  /** 抠掉的颜色（0..1） */
  color: [number, number, number]
  similarity: number
  blend: number
  spill: number
  clipBlack: number
  clipWhite: number
  gamma: number
  invert: boolean
  /** 3×3 平滑（距离场先平均一下，边缘不毛） */
  smooth: boolean
  /** true = 只看遮罩（白 = 留下） */
  matte: boolean
}
/**
 * 遮罩：2D 遮罩节点（nodeId = 节点 id），或平面分割切出来的一块（nodeId = 分割节点 id ~ in / out ~ 原来那张图的 id，
 * 每张图每一块一个）。图的大小不变；没接图（source = null）时出遮罩本身：工程画面那么大，白色 = 留下
 */
export type MaskOp = {
  kind: 'mask'
  nodeId: string
  /** 哪个节点做的遮罩（2D 遮罩 / 平面分割）：视口高亮、钢笔工具按它找 */
  owner: string
  source: ImageOp | null
  /** 按形状遮；null = 不按形状（用 matte；两样都没有 = 还没画好，原样透过去） */
  shape: MaskShape | null
  /** 按这张图的透明度遮（平面分割接了遮罩口），和来源按中心对齐、一像素对一像素 */
  matte: ImageOp | null
  invert: boolean
  /** 浓度 0..1：遮掉的地方还留 1 - density */
  density: number
  /** true = 只看遮罩（白 = 留下、黑 = 遮掉） */
  view: boolean
}
type ScienceOp = { kind: 'scienceBoard'; nodeId: string; board: ScienceBoard; width: number; height: number }
export type ImageOp = InputOp | SolidOp | TextOp | ToonCardOp | ScienceOp | Render3dOp | Merge2dOp | Layers2dOp | BlurOp | ColorOp | KeyOp | MaskOp | MatteOp | PlanarOp

// ── 三维场景 ──

export type ShadowDesc = {
  color: string
  /** 0..1 */
  opacity: number
  /** 柔和度：模糊半径（图的像素） */
  blur: number
  /** 在卡片平面里的偏移（像素，Y 向下为正，和 2D 投影一样） */
  offset: [number, number]
  /** 投影在卡片背后多远（毫米，沿卡片自己的 -Z）：摄像机一动有视差，像卡片浮在上面 */
  distance: number
}

export type PlaneDesc = {
  kind: 'plane'
  /** 这一帧里独一无二的键：同一个节点在场景里出现几次就有几个（复制器的每个实例、接了两遍的平面） */
  key: string
  /** 哪个节点放的（平面节点；复制器的实例是复制器节点）：视口点选、高亮按它 */
  nodeId: string
  /** 复制器生成的实例：不能单独选中、拖动 */
  instance: boolean
  /** 平面上贴的图（平面大小 = 这张图的像素数，原大时和 2D 像素对齐） */
  image: ImageOp
  position: Vec3
  rotation: Vec3
  /** 1 = 原大 */
  scale: number
  /** 锚点：相对平面中心，-0.5..0.5（按平面宽高），平面绕它旋转、缩放 */
  anchor: [number, number]
  opacity: number
  doubleSided: boolean
  /** 圆角半径（图的像素） */
  radius: number
  shadow: ShadowDesc | null
  /** 一样远时谁在上面：越大越晚画（越在上面） */
  seq: number
  /**
   * 跟随摄像机（拍摄的素材用）：贴在这一帧摄像机正前方、铺满画面，摄像机怎么动它都正好对在画面上。
   * position / rotation / scale 是摄像机坐标里的（渲染和视口把它挂在摄像机上，不管外面套了几层变换3D）；不进景深、没有投影。
   * back = 当背景，永远最先画（在所有东西后面）；front = 当前景，永远最后画（抠好的人物挡在 3D 物体前面）；false = 不跟随。
   */
  followCamera: false | 'back' | 'front'
  /**
   * 曲线实例打开了「弯曲」：这张平面顺着曲线弯（渲染把它切成一条条，每个顶点按 curve.ts 的 bendPoint 算）。
   * 这时 position / rotation 是 0、scale 是 1，摆放全在 bend.local 里（平面 → 实例局部坐标）
   */
  bend?: CurveBend
  /**
   * 平面分割切出来的这一块又挪过：在平面自己的坐标里（像素 = 毫米，Y 朝上），从外到里（moves[0] 是最先切的那次）。
   * 渲染时套在平面网格上、平面自己的位置 / 旋转 / 缩放里面，投影跟着走。弯过的平面（bend）只切不挪
   */
  moves?: PieceMove[]
  /**
   * 包裹吸附：这张平面切成网格、每个顶点包到模型表面上（渲染按 surface.ts 算，成片、导出、3D 视口同一份）。
   * 平面自己的位置 / 旋转 / 缩放照旧（视口里照样能拖，拖着它在模型表面上滑）；平面分割挪过的块先挪再包
   */
  wrap?: PlaneWrap
}

/** 包裹的目标：一块模型和「模型节点的坐标（外层组，毫米）→ 包裹节点的坐标」；文件单位到毫米的 ×1000 渲染那边再乘 */
export type WrapTarget = { file: string; part: string; matrix: Mat4 }

export type PlaneWrap = {
  /** 哪个包裹节点包的（视口里选中它时高亮这些平面） */
  nodeId: string
  targets: WrapTarget[]
  /** 平面所在那一层（平面自己的位置 / 旋转 / 缩放外面）→ 包裹节点的坐标 */
  toWrap: Mat4
  mode: 'project' | 'nearest'
  direction: 'both' | 'back' | 'front'
  /** 毫米 */
  offset: number
  /** 0..1 */
  amount: number
  /** 平面长的那边切多少格 */
  detail: number
  miss: 'hide' | 'keep'
}

/**
 * 平面分割的一块挪了多少：绕 pivot（形状中心，相对平面中心的像素，Y 朝上）缩放、按 YXZ 转（度），再平移 offset（毫米）。
 * 都是平面自己的方向：offset 的 Z 是沿着平面的法线（往摄像机那边是正）
 */
export type PieceMove = { offset: Vec3; rotation: Vec3; scale: number; pivot: [number, number] }

export type GroupDesc = {
  kind: 'group'
  key: string
  nodeId: string
  /** transform = 变换3D / 空物体；array = 复制器 / 曲线实例的整体；instance = 每个实例自己那一层（不能单独选中） */
  role: 'transform' | 'array' | 'instance'
  position: Vec3
  rotation: Vec3
  scale: number
  /** 按轴的缩放（空物体；乘在 scale 上），不写 = 1 1 1 */
  scale3?: Vec3
  children: SceneObject[]
  /** 曲线实例的整体：它用的那条曲线（3D 视口画出来、能拖；成片里不画） */
  curve?: CurveOverlay
  /** 空物体：视口里画成什么样（成片里不画） */
  helper?: EmptyHelper
}

export type EmptyDisplay = 'axes' | 'cube' | 'sphere' | 'arrows' | 'none'
export type EmptyHelper = { display: EmptyDisplay; size: number }

/** 材质里的贴图位置（和 three.js 的 MeshStandardMaterial 一样） */
export type TextureSlot = 'map' | 'normalMap' | 'roughnessMap' | 'metalnessMap' | 'emissiveMap' | 'aoMap' | 'alphaMap'

export type TextureSource =
  | import('./reactionBall').ReactionInk
  | { kind: 'characterEye'; open: number; x: number; y: number; pupil: number; slant: number; shine: number; curve: number }
  | { kind: 'file'; path: string }
  /** 模型文件里自带的第 index 张图（glTF 的 textures 序号；OBJ / FBX 按材质里出现的先后） */
  | { kind: 'embedded'; file: string; index: number }
  /** 节点图里的一张图（素材输入、文字、纯色…）：每帧跟着变，视频就是动态纹理 */
  | { kind: 'image'; image: ImageOp }

export type TextureDesc = {
  /** 纹理节点 id */
  nodeId: string
  source: TextureSource
  repeat: [number, number]
  offset: [number, number]
  /** 度 */
  rotation: number
  wrap: 'repeat' | 'mirror' | 'clamp'
  flipY: 'auto' | 'on' | 'off'
  pixelated: boolean
  /** 用第几套 UV（0 / 1） */
  channel: number
  /** 1 = 100%：法线强度、环境光遮蔽强度、自发光强度乘上它 */
  strength: number
}

export type MaterialDesc = {
  color: string
  /** 0..1 */
  metalness: number
  roughness: number
  emissive: string
  emissiveIntensity: number
  opacity: number
  alphaMode: 'opaque' | 'blend' | 'mask'
  alphaCutoff: number
  doubleSided: boolean
  flatShading: boolean
  wireframe: boolean
  vertexColors: boolean
  normalScale: number
  aoIntensity: number
  maps: Partial<Record<TextureSlot, TextureDesc>>
  /** 着色方式（见 MODEL_DEFAULTS.shading）；不写 = auto */
  shading?: 'auto' | 'standard' | 'toon'
  /** 卡通描边（像素；< 0 = 跟着场景） */
  outline?: number
  outlineColor?: string
  autoColor?: 'auto' | 'on' | 'off'
}

/** 一块模型（模型文件里的一个网格；一个物体用了几种材质时每种一块） */
export type ModelDesc = {
  kind: 'model'
  key: string
  nodeId: string
  /** 曲线实例 / 复制出来的：不能单独选中、拖动 */
  instance: boolean
  /** 模型文件（本机绝对路径）和里面哪一块（见 models.ts 的部件编号；空 = 文件里第一块） */
  file: string
  part: string
  position: Vec3
  rotation: Vec3
  scale: number
  scale3: Vec3
  material: MaterialDesc
  castShadow: boolean
  receiveShadow: boolean
  seq: number
  /** 角色身上的小部件（眼睛、嘴、手…）：选中时视口不给它单独画包围盒（只有身体画一个） */
  noBox?: boolean
  /** 骨骼角色（rig 节点）：file 是带骨骼的模型（或 builtin:toon-*），这一帧的动作、表情（见 rigPose.ts）；有它时 part 不用 */
  rig?: RigPose
  atlas?: AtlasFrame
}

export type LightKind = 'point' | 'spot' | 'sun' | 'area' | 'ambient' | 'hemisphere'

export type LightDesc = {
  kind: 'light'
  key: string
  nodeId: string
  instance: boolean
  light: LightKind
  color: string
  /** 半球光的地面颜色 */
  groundColor: string
  intensity: number
  /** 毫米，0 = 不限 */
  range: number
  /** 聚光张角（度，整个锥）、边缘软多少（0..1） */
  angle: number
  blend: number
  /** 面光的宽高（毫米） */
  width: number
  height: number
  castShadow: boolean
  shadowSoftness: number
  /** 灯朝自己的 -Z 照（和 Blender 一样）；没有缩放 */
  position: Vec3
  rotation: Vec3
  scale: number
  seq: number
}

/** 天气大气（全局的：一个场景只用最上面那个，即合并3D 里插口号最小的） */
export type AtmosphereDesc = {
  nodeId: string
  sky: boolean
  turbidity: number
  rayleigh: number
  mieCoefficient: number
  mieDirectionalG: number
  brightness: number
  sun: {
    /** 指向太阳的单位向量（场景坐标） */
    direction: Vec3
    elevation: number
    azimuth: number
    light: boolean
    intensity: number
    color: string
    disk: boolean
    size: number
    shadow: boolean
  }
  env: { on: boolean; intensity: number }
  ground: string
  /** 星星亮度（0 = 不画；太阳落下去才看得见） */
  stars: number
  fog: { visibility: number; color: string | null; height: number; planes: boolean } | null
  precip: { kind: 'rain' | 'snow'; intensity: number; wind: number; speed: number; size: number; opacity: number } | null
}

/** 白色无缝影棚（全局的：一个场景只用最上面那个，和天气大气一样） */
export type StudioDesc = {
  nodeId: string
  /** 底色（#rrggbb）；null = 透明底（只留地面上的投影，叠在下面的轨道上） */
  background: string | null
  /** 地面高度（毫米） */
  floorY: number
  /** 地面上的投影（contact = 正上方压下来的那圈接触阴影的浓度 0..1）；null = 地面不接投影（只有底色） */
  shadow: { opacity: number; color: string; softness: number; contact: number } | null
  /** 主光；null = 不打主光（也就没有投影） */
  key: { direction: Vec3; intensity: number; color: string; shadow: boolean } | null
  /** 影棚环境光强度（1 = 100%） */
  env: number
}
export type CloudKind = 'cumulus' | 'stratus' | 'cirrus' | 'storm'

/** 一层动态云（米为单位；wind = 这一刻被风吹走了多远，evolve = 云自己变到哪了） */
export type CloudDesc = {
  nodeId: string
  type: CloudKind
  coverage: number
  density: number
  altitude: number
  thickness: number
  scale: number
  wind: [number, number]
  evolve: number
  detail: number
  brightness: number
  shadowColor: string
  opacity: number
  seed: number
}

export type ToneMapping = 'none' | 'aces' | 'agx' | 'neutral'
export type RenderSettings = { toneMapping: ToneMapping; exposure: number; toon?: ToonSettings }

/** 3D 视口画曲线、拖曲线要的：哪个曲线节点、它自己的变换、曲线局部坐标里的折线和控制点 */
export type CurveOverlay = {
  nodeId: string
  position: Vec3
  rotation: Vec3
  scale: number
  /** 折线（曲线局部坐标，xyz 连续存放）和每个点的弧长 */
  line: Float32Array
  lineS: Float32Array
  closed: boolean
  /** 控制点（曲线局部坐标，xyz 连续存放） */
  controls: Float32Array
  /** 自由曲线：存着的点（形状坐标，存的顺序）和它们在曲线上的弧长；别的形状是 null */
  free: Vec3[] | null
  freeS: number[] | null
  /** 形状坐标 → 曲线局部坐标的旋转（「所在的面」，3×3 行主序）：视口里拖点时换算回去 */
  base: number[]
  /** 全长（曲线局部坐标，没乘缩放） */
  length: number
  /** 形状参数的签名：一样就不用重建视口里的线 */
  sig: string
}

export type SceneObject = PlaneDesc | GroupDesc | ModelDesc | LightDesc

export type CameraMode = 'free' | 'target' | 'orbit'

export type CameraDesc = {
  mode: CameraMode
  position: Vec3
  /** 自由旋转时的旋转；对准 / 环绕目标点时为 null，用 target */
  rotation: Vec3 | null
  target: Vec3 | null
  focalMm: number
  dof: { focus: number; fStop: number } | null
  /** 摄像机来自「摄像机跟踪」节点（视口按它画点云和路线；摄像机由跟踪数据驱动，不能拖） */
  trackNodeId?: string
}

export type SceneDesc = {
  objects: SceneObject[]
  camera: CameraDesc
  /** 天气大气（天空、太阳、雾、雨雪）；没有 = 透明底、没有天空 */
  atmosphere?: AtmosphereDesc | null
  /** 白色无缝影棚（底色、地面投影、影棚环境光、主光）；没有 = 不画 */
  studio?: StudioDesc | null
  clouds?: CloudDesc[]
  render?: RenderSettings
  /** 这一帧在片段里的秒数（云飘、雨雪下落用） */
  time?: number
}

export type Scene3dFrame = {
  /** 接在输出上的那张图；null = 输出没接东西，这个 3D合成什么都不画 */
  root: ImageOp | null
  /** 用到的素材输入（去重）：引擎按它们去子时间线一层层出图 */
  inputs: InputOp[]
  /** 3D 视口显示哪个场景：从输出往上找到的第一个渲染3D（2D 合并先找前景、再找背景） */
  main: Render3dOp | null
  /** 求值时发现的问题（不认识的节点、接成一个圈…），给界面和日志用 */
  warnings: string[]
}

// ── 参数取值 ──

/** 数字参数在这一帧的值：写死的数字直接用，打了关键帧的按关键帧插值 */
export function numAt(node: Scene3dNode | undefined, key: string, frame: number, fallback: number): number {
  const value = node?.params?.[key]
  // 同一时长横跨每个数量级，面板和关键帧仍用米读写。
  if (node?.type === 'geoAtlas' && key === 'span' && typeof value === 'object' && value?.keys?.length) {
    const log = paramTrackAt(value.keys.map(k => ({ ...k, value: Math.log(Math.max(1, k.value)) })), frame)
    if (log !== null && Number.isFinite(log)) return Math.exp(log)
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (value && typeof value === 'object' && Array.isArray(value.keys)) {
    const at = paramTrackAt(value.keys, frame)
    if (at !== null && Number.isFinite(at)) return at
  }
  return fallback
}

export function boolOf(node: Scene3dNode | undefined, key: string, fallback: boolean): boolean {
  const value = node?.params?.[key]
  return typeof value === 'boolean' ? value : fallback
}

export function strOf(node: Scene3dNode | undefined, key: string, fallback: string): string {
  const value = node?.params?.[key]
  return typeof value === 'string' ? value : fallback
}

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const RGB_COLOR = /^rgba?\(\s*[\d.]+%?\s*[,\s]\s*[\d.]+%?\s*[,\s]\s*[\d.]+%?\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/i

/** 颜色参数：只认 #rgb / #rrggbb(aa) / rgb()，写坏了用默认色（画布收到坏颜色会悄悄沿用上一次的） */
export function colorOf(node: Scene3dNode | undefined, key: string, fallback: string): string {
  const value = strOf(node, key, '').trim()
  return HEX_COLOR.test(value) || RGB_COLOR.test(value) ? value : fallback
}

/** 颜色字符串 → 0..1 的 RGB（#rgb / #rrggbb(aa) / rgb()；认不出来按 fallback） */
export function rgbOf(color: string, fallback: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const v = color.trim()
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(v)
  if (hex) {
    const h = hex[1] as string
    const full = h.length <= 4 ? [...h.slice(0, 3)].map((c) => c + c).join('') : h.slice(0, 6)
    return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16) / 255) as [number, number, number]
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/i.exec(v)
  if (rgb) return [1, 2, 3].map((i) => Math.min(1, Math.max(0, Number(rgb[i]) / 255))) as [number, number, number]
  return fallback
}

export function cameraModeOf(node: Scene3dNode | undefined): CameraMode {
  const mode = strOf(node, 'mode', 'free')
  return mode === 'target' || mode === 'orbit' ? mode : 'free'
}

const RAD = Math.PI / 180
const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, value))
const clamp01 = (value: number): number => clamp(value, 0, 1)

function vec(node: Scene3dNode | undefined, prefix: string, frame: number, fallback: Vec3): Vec3 {
  return [
    numAt(node, `${prefix}X`, frame, fallback[0]),
    numAt(node, `${prefix}Y`, frame, fallback[1]),
    numAt(node, `${prefix}Z`, frame, fallback[2])
  ]
}

function transformAt(node: Scene3dNode, frame: number): { position: Vec3; rotation: Vec3; scale: number } {
  return {
    position: vec(node, 'position', frame, [0, 0, 0]),
    rotation: vec(node, 'rotation', frame, [0, 0, 0]),
    scale: Math.max(0, numAt(node, 'scale', frame, 100) / 100)
  }
}

/** 模型、空物体：位置 / 旋转 / 等比缩放之外还有按轴的缩放（%，存的是场景的轴） */
function objectTransformAt(node: Scene3dNode, frame: number): { position: Vec3; rotation: Vec3; scale: number; scale3: Vec3 } {
  const s = vec(node, 'scale', frame, [100, 100, 100])
  return { ...transformAt(node, frame), scale3: [Math.max(0, s[0] / 100), Math.max(0, s[1] / 100), Math.max(0, s[2] / 100)] }
}

// ── 文字拆分 ──

/** 拆出来的一块：文字、在第几行、从原文第几个字符开始 */
export type TextUnit = { text: string; line: number; start: number }

type WordSegmenter = { segment: (input: string) => Iterable<{ segment: string; index: number }> }
type SegmenterCtor = new (locale: string, options: { granularity: 'word' }) => WordSegmenter

/**
 * 一段文字按字 / 词 / 行拆开（文字拆分节点的每个输出口就是一块）。字按 Unicode 字符拆（表情、生僻字不会拆坏），
 * 词按浏览器的分词（中文按词典分，英文按单词），skipSpaces = 空格、空行不算一块
 */
export function splitTextUnits(text: string, mode: string, skipSpaces: boolean): TextUnit[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const out: TextUnit[] = []
  let offset = 0
  const Segmenter = (Intl as unknown as { Segmenter?: SegmenterCtor }).Segmenter
  lines.forEach((line, li) => {
    if (mode === 'line') {
      if (!skipSpaces || line.trim()) out.push({ text: line, line: li, start: offset })
    } else if (mode === 'word') {
      if (Segmenter) {
        for (const part of new Segmenter('zh', { granularity: 'word' }).segment(line)) {
          if (skipSpaces && !part.segment.trim()) continue
          out.push({ text: part.segment, line: li, start: offset + part.index })
        }
      } else {
        const re = /\S+|\s+/g
        for (let m = re.exec(line); m; m = re.exec(line)) {
          if (skipSpaces && !m[0].trim()) continue
          out.push({ text: m[0], line: li, start: offset + m.index })
        }
      }
    } else {
      let i = 0
      for (const ch of line) {
        if (!(skipSpaces && !ch.trim())) out.push({ text: ch, line: li, start: offset + i })
        i += ch.length
      }
    }
    offset += line.length + 1
  })
  return out.slice(0, TEXT_SPLIT_MAX)
}

/** 文字拆分节点要拆的那些块（textNode = 它的文字口接着的文字节点；没接返回空） */
export function textSplitUnitsOf(textNode: Scene3dNode | undefined, split: Scene3dNode | undefined): TextUnit[] {
  if (!textNode || textNode.type !== 'text') return []
  const D = TEXT_SPLIT_DEFAULTS
  return splitTextUnits(strOf(textNode, 'text', TEXT_DEFAULTS.text), strOf(split, 'mode', D.mode), boolOf(split, 'skipSpaces', D.skipSpaces))
}

/**
 * 每一块在原来那段文字里的中心（相对整段文字的中心，像素 = 毫米，Y 朝上）。真正的排版要量字（画布），
 * 由 compose.ts 登记进来；没登记（纯 Node 自检）时按字号估一个
 */
export type TextSplitLayout = (style: TextStyle, units: readonly TextUnit[]) => Array<[number, number]> | null
let splitLayout: TextSplitLayout | null = null

export function registerTextSplitLayout(layout: TextSplitLayout | null): void {
  splitLayout = layout
}

function approxSplitLayout(style: TextStyle, units: readonly TextUnit[]): Array<[number, number]> {
  const lines = style.text.replace(/\r\n?/g, '\n').split('\n')
  const width = (text: string): number => {
    let w = 0
    for (const ch of text) w += (/[\u2e80-\uffff]/.test(ch) ? 1 : 0.56) * style.size + style.letterSpacing
    return Math.max(0, w - style.letterSpacing)
  }
  const gap = style.size * style.lineHeight
  const total = gap * Math.max(0, lines.length - 1)
  const blockW = Math.max(0, ...lines.map(width))
  return units.map((unit) => {
    const line = lines[unit.line] ?? ''
    const lineStart = lines.slice(0, unit.line).reduce((sum, item) => sum + item.length + 1, 0)
    const before = line.slice(0, Math.max(0, unit.start - lineStart))
    const lw = width(line)
    const left = style.align === 'left' ? -blockW / 2 : style.align === 'right' ? blockW / 2 - lw : -lw / 2
    const x = left + width(before) + (before ? style.letterSpacing : 0) + width(unit.text) / 2
    return [x, total / 2 - unit.line * gap]
  })
}

export function textSplitPositions(style: TextStyle, units: readonly TextUnit[]): Array<[number, number]> {
  return (splitLayout ? splitLayout(style, units) : null) ?? approxSplitLayout(style, units)
}

// ── 灯光、天空、云 ──

const LIGHT_KINDS = new Set<string>(['point', 'spot', 'sun', 'area', 'ambient', 'hemisphere'])

export function lightKindOf(node: Scene3dNode | undefined): LightKind {
  const raw = strOf(node, 'light', LIGHT_DEFAULTS.light)
  return (LIGHT_KINDS.has(raw) ? raw : LIGHT_DEFAULTS.light) as LightKind
}

/** 太阳高度 → 光的颜色（低的时候偏暖、偏红）和强度系数（落到地平线下面就没了） */
export function sunTint(elevation: number): { color: [number, number, number]; scale: number } {
  const t = clamp01((elevation + 2) / 32)
  const warm: [number, number, number] = [1, 0.42, 0.18]
  const noon: [number, number, number] = [1, 0.97, 0.92]
  const k = t * t * (3 - 2 * t)
  const color: [number, number, number] = [0, 1, 2].map((i) => (warm[i] as number) + ((noon[i] as number) - (warm[i] as number)) * k) as [number, number, number]
  const up = clamp01((elevation + 3) / 13)
  return { color, scale: up * up * (3 - 2 * up) }
}

/** 指向太阳的方向：方位 0° = 镜头正前方（场景的 -Z），90° = 右（+X），180° = 镜头背后（+Z） */
export function sunDirection(elevation: number, azimuth: number): Vec3 {
  const el = elevation * RAD
  const az = azimuth * RAD
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]
}

function hexOf(rgb: [number, number, number]): string {
  return `#${rgb.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('')}`
}

function studioAt(node: Scene3dNode, frame: number): StudioDesc {
  const D = STUDIO_DEFAULTS
  const elevation = clamp(numAt(node, 'keyElevation', frame, D.keyElevation), 1, 90)
  const shadowOn = boolOf(node, 'floorShadow', D.floorShadow)
  const keyOn = boolOf(node, 'keyLight', D.keyLight)
  return {
    nodeId: node.id,
    background: strOf(node, 'backdrop', D.backdrop) === 'none' ? null : colorOf(node, 'background', D.background),
    floorY: numAt(node, 'floorY', frame, D.floorY),
    shadow: shadowOn
      ? {
        opacity: clamp01(numAt(node, 'shadowOpacity', frame, D.shadowOpacity) / 100),
        color: colorOf(node, 'shadowColor', D.shadowColor),
        softness: clamp(numAt(node, 'shadowSoftness', frame, D.shadowSoftness), 0, 20),
        contact: clamp01(numAt(node, 'contactShadow', frame, D.contactShadow) / 100)
      }
      : null,
    key: keyOn
      ? {
        direction: sunDirection(elevation, numAt(node, 'keyAzimuth', frame, D.keyAzimuth)),
        intensity: Math.max(0, numAt(node, 'keyIntensity', frame, D.keyIntensity)),
        color: colorOf(node, 'keyColor', D.keyColor),
        shadow: boolOf(node, 'keyShadow', D.keyShadow)
      }
      : null,
    env: Math.max(0, numAt(node, 'envIntensity', frame, D.envIntensity) / 100)
  }
}
function atmosphereAt(node: Scene3dNode, frame: number): AtmosphereDesc {
  const D = ATMOSPHERE_DEFAULTS
  const elevation = clamp(numAt(node, 'sunElevation', frame, D.sunElevation), -90, 90)
  const azimuth = numAt(node, 'sunAzimuth', frame, D.sunAzimuth)
  const tint = sunTint(elevation)
  const autoColor = boolOf(node, 'sunColorAuto', D.sunColorAuto)
  const precip = strOf(node, 'precipitation', D.precipitation)
  return {
    nodeId: node.id,
    sky: boolOf(node, 'sky', D.sky),
    turbidity: clamp(numAt(node, 'turbidity', frame, D.turbidity), 1, 20),
    rayleigh: clamp(numAt(node, 'rayleigh', frame, D.rayleigh), 0, 6),
    mieCoefficient: clamp(numAt(node, 'mieCoefficient', frame, D.mieCoefficient), 0, 10) / 100,
    mieDirectionalG: clamp(numAt(node, 'mieDirectionalG', frame, D.mieDirectionalG), 0, 99.9) / 100,
    brightness: Math.max(0, numAt(node, 'skyBrightness', frame, D.skyBrightness) / 100),
    sun: {
      direction: sunDirection(elevation, azimuth),
      elevation,
      azimuth,
      light: boolOf(node, 'sunLight', D.sunLight),
      intensity: Math.max(0, numAt(node, 'sunIntensity', frame, D.sunIntensity)) * tint.scale,
      color: autoColor ? hexOf(tint.color) : colorOf(node, 'sunColor', D.sunColor),
      disk: boolOf(node, 'sunDisk', D.sunDisk),
      size: Math.max(0, numAt(node, 'sunSize', frame, D.sunSize) / 100),
      shadow: boolOf(node, 'sunShadow', D.sunShadow)
    },
    env: { on: boolOf(node, 'envLight', D.envLight), intensity: Math.max(0, numAt(node, 'envIntensity', frame, D.envIntensity) / 100) },
    ground: colorOf(node, 'groundColor', D.groundColor),
    stars: boolOf(node, 'stars', D.stars) ? Math.max(0, numAt(node, 'starBrightness', frame, D.starBrightness) / 100) : 0,
    fog: boolOf(node, 'fog', D.fog)
      ? {
        visibility: Math.max(1, numAt(node, 'fogVisibility', frame, D.fogVisibility)),
        color: boolOf(node, 'fogColorAuto', D.fogColorAuto) ? null : colorOf(node, 'fogColor', D.fogColor),
        height: Math.max(1, numAt(node, 'fogHeight', frame, D.fogHeight)),
        planes: boolOf(node, 'fogPlanes', D.fogPlanes)
      }
      : null,
    precip:
      precip === 'rain' || precip === 'snow'
        ? {
          kind: precip,
          intensity: clamp01(numAt(node, 'precipIntensity', frame, D.precipIntensity) / 100),
          wind: clamp(numAt(node, 'precipWind', frame, D.precipWind), -80, 80),
          speed: Math.max(0, numAt(node, 'precipSpeed', frame, D.precipSpeed) / 100),
          size: Math.max(0.05, numAt(node, 'precipSize', frame, D.precipSize) / 100),
          opacity: clamp01(numAt(node, 'precipOpacity', frame, D.precipOpacity) / 100)
        }
        : null
  }
}

const CLOUD_KINDS = new Set<string>(['cumulus', 'stratus', 'cirrus', 'storm'])

/**
 * 一层云这一刻的样子。风和「自己变化」都按时间积分：参数打了关键帧（风突然变大）时位置不会跳 ——
 * 从 0 帧一帧帧加到这一帧（几百帧也就几百次取值）
 */
function cloudAt(node: Scene3dNode, frame: number, fps: number): CloudDesc {
  const D = CLOUD_DEFAULTS
  const raw = strOf(node, 'cloudType', D.cloudType)
  const type = (CLOUD_KINDS.has(raw) ? raw : D.cloudType) as CloudKind
  const animated = (key: string): boolean => {
    const value = node.params?.[key]
    return Boolean(value && typeof value === 'object')
  }
  let wx = 0
  let wz = 0
  let evolve = 0
  const dt = 1 / Math.max(1, fps)
  if (animated('windSpeed') || animated('windDirection') || animated('evolution')) {
    for (let f = 0; f < frame; f += 1) {
      const speed = numAt(node, 'windSpeed', f, D.windSpeed)
      const dir = numAt(node, 'windDirection', f, D.windDirection) * RAD
      wx += Math.sin(dir) * speed * dt
      wz += -Math.cos(dir) * speed * dt
      evolve += (numAt(node, 'evolution', f, D.evolution) / 100) * dt
    }
  } else {
    const t = frame * dt
    const speed = numAt(node, 'windSpeed', 0, D.windSpeed)
    const dir = numAt(node, 'windDirection', 0, D.windDirection) * RAD
    wx = Math.sin(dir) * speed * t
    wz = -Math.cos(dir) * speed * t
    evolve = (numAt(node, 'evolution', 0, D.evolution) / 100) * t
  }
  return {
    nodeId: node.id,
    type,
    coverage: clamp01(numAt(node, 'coverage', frame, D.coverage) / 100),
    density: Math.max(0, numAt(node, 'density', frame, D.density) / 100),
    altitude: Math.max(0, numAt(node, 'altitude', frame, D.altitude)),
    thickness: Math.max(10, numAt(node, 'thickness', frame, D.thickness)),
    scale: Math.max(0.05, numAt(node, 'scale', frame, D.scale) / 100),
    wind: [wx, wz],
    evolve,
    detail: clamp01(numAt(node, 'detail', frame, D.detail) / 100),
    brightness: Math.max(0, numAt(node, 'brightness', frame, D.brightness) / 100),
    shadowColor: colorOf(node, 'shadowColor', D.shadowColor),
    opacity: clamp01(numAt(node, 'opacity', frame, D.opacity) / 100),
    seed: Math.round(numAt(node, 'seed', frame, D.seed))
  }
}

function renderSettingsOf(node: Scene3dNode, frame: number): RenderSettings {
  const D = RENDER3D_DEFAULTS
  const raw = strOf(node, 'toneMapping', D.toneMapping)
  const toneMapping: ToneMapping = raw === 'none' || raw === 'aces' || raw === 'agx' ? raw : 'neutral'
  const pal = strOf(node, 'toonPalette', D.toonPalette)
  const palette: ToonPalette = pal === 'pastel' || pal === 'vivid' || pal === 'dusk' ? pal : 'warm'
  const toon: ToonSettings = {
    on: strOf(node, 'style', D.style) === 'toon',
    shade: clamp01(numAt(node, 'toonShade', frame, D.toonShade) / 100),
    shadeColor: colorOf(node, 'toonShadeColor', D.toonShadeColor),
    edge: clamp(numAt(node, 'toonEdge', frame, D.toonEdge) / 100, -1, 1),
    soft: clamp(numAt(node, 'toonSoft', frame, D.toonSoft) / 100, 0, 0.5),
    outline: clamp(numAt(node, 'toonOutline', frame, D.toonOutline), 0, 40),
    outlineColor: colorOf(node, 'toonOutlineColor', D.toonOutlineColor),
    light: sunDirection(clamp(numAt(node, 'toonLightElevation', frame, D.toonLightElevation), -89, 90), numAt(node, 'toonLightAzimuth', frame, D.toonLightAzimuth)),
    shadows: boolOf(node, 'toonShadows', D.toonShadows),
    autoColor: boolOf(node, 'toonAutoColor', D.toonAutoColor),
    palette,
    sky: boolOf(node, 'toonSky', D.toonSky)
      ? { top: colorOf(node, 'toonSkyTop', D.toonSkyTop), horizon: colorOf(node, 'toonSkyHorizon', D.toonSkyHorizon), ground: colorOf(node, 'toonSkyGround', D.toonSkyGround) }
      : null
  }
  return { toneMapping, exposure: clamp(numAt(node, 'exposure', frame, D.exposure), -10, 10), toon }
}

/** 卡通卡片节点这一帧的样子 */
export function toonCardAt(node: Scene3dNode | undefined, frame: number): ToonCardDesc {
  const D = TOON_CARD_DEFAULTS
  const tail = strOf(node, 'tail', D.tail)
  return {
    kind: toonCardKindOf(strOf(node, 'kind', D.kind)),
    text: strOf(node, 'text', D.text),
    sub: strOf(node, 'sub', D.sub),
    big: strOf(node, 'big', D.big),
    index: numAt(node, 'index', frame, D.index),
    accent: colorOf(node, 'accent', D.accent),
    paper: colorOf(node, 'paper', D.paper),
    ink: colorOf(node, 'ink', D.ink),
    size: Math.max(0.2, Math.min(4, numAt(node, 'size', frame, D.size) / 100)),
    reveal: clamp01(numAt(node, 'reveal', frame, D.reveal) / 100),
    tail: tail === 'none' || tail === 'left' || tail === 'right' ? tail : 'down'
  }
}

/** 文字节点这一帧的样式（素材库的文字预设画缩略图也用它） */
export function textStyleAt(node: Scene3dNode | undefined, frame: number): TextStyle {
  const D = TEXT_DEFAULTS
  const raw = node?.params?.weight
  const weight = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? D.weight), 10)
  const align = strOf(node, 'align', D.align)
  return {
    text: strOf(node, 'text', D.text),
    font: strOf(node, 'font', D.font) || D.font,
    size: clamp(numAt(node, 'size', frame, D.size), 1, 2000),
    weight: Number.isFinite(weight) ? clamp(weight, 100, 900) : D.weight,
    color: colorOf(node, 'color', D.color),
    align: align === 'left' || align === 'right' ? align : 'center',
    lineHeight: clamp(numAt(node, 'lineHeight', frame, D.lineHeight), 0.5, 5),
    letterSpacing: clamp(numAt(node, 'letterSpacing', frame, D.letterSpacing), -200, 1000),
    strokeWidth: clamp(numAt(node, 'strokeWidth', frame, D.strokeWidth), 0, 200),
    strokeColor: colorOf(node, 'strokeColor', D.strokeColor)
  }
}

function solidAt(node: Scene3dNode, frame: number, size: EvalSize): SolidOp {
  const D = SOLID_DEFAULTS
  const mode = strOf(node, 'mode', D.mode)
  return {
    kind: 'solid',
    nodeId: node.id,
    mode: mode === 'linear' || mode === 'radial' ? mode : 'solid',
    colorA: colorOf(node, 'colorA', D.colorA),
    colorB: colorOf(node, 'colorB', D.colorB),
    angle: numAt(node, 'angle', frame, D.angle),
    width: Math.round(clamp(numAt(node, 'width', frame, size.width), 1, 8192)),
    height: Math.round(clamp(numAt(node, 'height', frame, size.height), 1, 8192))
  }
}

const MASK_SHAPE_SET = new Set<string>(MASK_SHAPE_IDS)

/** 遮罩节点 / 平面分割现在是什么形状（不认识的按默认，属性面板和求值同一个） */
export function maskShapeKindOf(node: Scene3dNode | undefined): MaskShapeKind {
  const raw = strOf(node, 'shape', MASK_SHAPE_DEFAULTS.shape)
  return (MASK_SHAPE_SET.has(raw) ? raw : MASK_SHAPE_DEFAULTS.shape) as MaskShapeKind
}

/**
 * 遮罩节点 / 平面分割这一帧的形状：预设形状按宽高换成贝塞尔点，钢笔路径按存着的点（只留闭合的）。
 * 钢笔一条闭合的路径都还没有时返回 null：不遮（原样透过去）
 */
export function maskShapeAt(node: Scene3dNode | undefined, frame: number, size: EvalSize): MaskShape | null {
  const D = MASK_SHAPE_DEFAULTS
  const kind = maskShapeKindOf(node)
  const center: [number, number] = [numAt(node, 'centerX', frame, D.centerX), numAt(node, 'centerY', frame, D.centerY)]
  const rotation = numAt(node, 'rotation', frame, D.rotation)
  const feather = clamp(numAt(node, 'feather', frame, D.feather), 0, 1000)
  const expand = clamp(numAt(node, 'expand', frame, D.expand), -2000, 2000)
  if (kind === 'path') {
    const contours = decodeMaskPath(strOf(node, 'path', '')).filter((contour) => contour.closed && contour.points.length >= 2)
    if (!contours.length) return null
    return { kind, contours, center, rotation, scale: Math.max(0, numAt(node, 'scale', frame, D.scale) / 100), feather, expand }
  }
  const side = maskDefaultSize(size)
  const contours = presetContours(kind, Math.max(0, numAt(node, 'width', frame, side)), Math.max(0, numAt(node, 'height', frame, side)), {
    round: Math.max(0, numAt(node, 'round', frame, D.round)),
    sides: numAt(node, 'sides', frame, D.sides),
    corners: numAt(node, 'corners', frame, D.corners),
    inner: clamp(numAt(node, 'inner', frame, D.inner), 1, 100) / 100
  })
  return { kind, contours, center, rotation, scale: 1, feather, expand }
}

/** 平面 / 复制器共用的「卡片」参数：圆角、卡片投影 */
function cardAt(node: Scene3dNode, frame: number): { radius: number; shadow: ShadowDesc | null } {
  const S = SHADOW_DEFAULTS
  const radius = Math.max(0, numAt(node, 'cornerRadius', frame, PLANE_DEFAULTS.radius))
  const shadow: ShadowDesc | null = boolOf(node, 'shadow', false)
    ? {
      color: colorOf(node, 'shadowColor', S.color),
      opacity: clamp01(numAt(node, 'shadowOpacity', frame, S.opacity) / 100),
      blur: clamp(numAt(node, 'shadowBlur', frame, S.blur), 0, 400),
      offset: [numAt(node, 'shadowOffsetX', frame, S.offsetX), numAt(node, 'shadowOffsetY', frame, S.offsetY)],
      distance: Math.max(0, numAt(node, 'shadowDistance', frame, S.distance))
    }
    : null
  return { radius, shadow }
}

function cameraAt(node: Scene3dNode | undefined, frame: number, size: EvalSize): CameraDesc {
  const focalMm = Math.max(1, numAt(node, 'focal', frame, DEFAULT_FOCAL_MM))
  const distance = defaultCameraDistance(size.width, focalMm)
  const mode = cameraModeOf(node)
  let position: Vec3
  let target: Vec3 | null = null
  let rotation: Vec3 | null = null
  if (mode === 'orbit') {
    // 环绕：位置 = 目标点 + 半径 ×（水平角、俯仰角定的方向）；水平角 0、俯仰 0 = 正前方（+Z）
    target = vec(node, 'target', frame, [0, 0, 0])
    const radius = Math.max(1, numAt(node, 'orbitRadius', frame, distance))
    const az = numAt(node, 'azimuth', frame, ORBIT_DEFAULTS.azimuth) * RAD
    const el = clamp(numAt(node, 'elevation', frame, ORBIT_DEFAULTS.elevation), -89.9, 89.9) * RAD
    position = [
      target[0] + radius * Math.sin(az) * Math.cos(el),
      target[1] + radius * Math.sin(el),
      target[2] + radius * Math.cos(az) * Math.cos(el)
    ]
  } else {
    position = vec(node, 'position', frame, [0, 0, distance])
    if (mode === 'target') target = vec(node, 'target', frame, [0, 0, 0])
    else rotation = vec(node, 'rotation', frame, [0, 0, 0])
  }
  const along = target ? Math.hypot(position[0] - target[0], position[1] - target[1], position[2] - target[2]) : position[2]
  const dof = boolOf(node, 'dof', false)
    ? { focus: Math.max(1, numAt(node, 'focusDistance', frame, along)), fStop: Math.max(0.5, numAt(node, 'fStop', frame, 2.8)) }
    : null
  return { mode, position, rotation, target, focalMm, dof }
}

// ── 随机（复制器的随机偏移、随机出场顺序：固定种子，每次都一样） ──

function hashSeed(seed: number, salt: number): number {
  return (Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) + Math.imul((salt | 0) + 1, 0xc2b2ae35)) >>> 0
}

function mulberry32(start: number): () => number {
  let t = start >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/** 每个实例第几个出场（错开播放用）：正序 / 倒序 / 随机（固定种子） */
function staggerRanks(count: number, order: string, seed: number): number[] {
  const ranks = Array.from({ length: count }, (_, i) => i)
  if (order === 'reverse') return ranks.map((i) => count - 1 - i)
  if (order !== 'random') return ranks
  const sequence = [...ranks]
  const rnd = mulberry32(hashSeed(seed, 1_000_003))
  for (let i = count - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1))
    const a = sequence[i] as number
    sequence[i] = sequence[j] as number
    sequence[j] = a
  }
  sequence.forEach((instance, k) => {
    ranks[instance] = k
  })
  return ranks
}

// ── 曲线 ──

const CURVE_SHAPE_SET = new Set<string>(CURVE_SHAPE_IDS)

/** 曲线节点这一帧的形状参数（属性面板显示的默认值和这里一样） */
export function curveSpecAt(node: Scene3dNode | undefined, frame: number, size: EvalSize): CurveSpec {
  const D = CURVE_DEFAULTS
  const rawShape = strOf(node, 'shape', D.shape)
  const shape = (CURVE_SHAPE_SET.has(rawShape) ? rawShape : D.shape) as CurveShape
  const rawPlane = strOf(node, 'plane', D.plane)
  const plane: CurvePlane = rawPlane === 'xz' || rawPlane === 'yz' ? rawPlane : 'xy'
  const S = curveDefaults(shape, size)
  const radius = Math.max(0, numAt(node, 'radius', frame, S.radius))
  return {
    shape,
    plane,
    reverse: boolOf(node, 'reverse', D.reverse),
    length: Math.max(0, numAt(node, 'length', frame, S.length)),
    radius,
    radiusY: Math.max(0, numAt(node, 'radiusY', frame, radius)),
    sweep: clamp(numAt(node, 'sweep', frame, D.sweep), 0, 360),
    centerAngle: numAt(node, 'centerAngle', frame, D.centerAngle),
    startAngle: numAt(node, 'startAngle', frame, S.startAngle),
    endRadius: Math.max(0, numAt(node, 'endRadius', frame, radius)),
    turns: clamp(numAt(node, 'turns', frame, D.turns), 0, 50),
    rise: numAt(node, 'rise', frame, S.rise),
    amplitude: numAt(node, 'amplitude', frame, S.amplitude),
    cycles: clamp(numAt(node, 'cycles', frame, D.cycles), 0, 100),
    phase: numAt(node, 'phase', frame, D.phase),
    sides: Math.round(clamp(numAt(node, 'sides', frame, D.sides), 3, 64)),
    inner: clamp(numAt(node, 'inner', frame, D.inner), 1, 100),
    rectWidth: Math.max(0, numAt(node, 'rectWidth', frame, S.rectWidth)),
    rectHeight: Math.max(0, numAt(node, 'rectHeight', frame, S.rectHeight)),
    cornerRadius: Math.max(0, numAt(node, 'cornerRadius', frame, D.cornerRadius)),
    smooth: boolOf(node, 'smooth', D.smooth),
    closed: boolOf(node, 'closed', D.closed),
    points: shape === 'free' ? (decodeCurvePoints(strOf(node, 'points', '')) ?? defaultFreePoints(size)) : []
  }
}

type CurveShaped = { local: CurvePath; line: Float32Array; lineS: Float32Array; controls: Float32Array }
type CurvePlaced = { spec: CurveSpec; path: CurvePath; overlay: CurveOverlay }

/** 形状参数（签名）一样就不重算：不动的曲线播放时每帧都是同一份；动画的曲线每帧一份，留最近的几十份 */
const shapedCurves = new Map<string, CurveShaped>()
const placedCurves = new Map<string, CurvePath>()

function remember<T>(cache: Map<string, T>, key: string, make: () => T): T {
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const value = make()
  cache.set(key, value)
  if (cache.size > 48) cache.delete(cache.keys().next().value as string)
  return value
}

/** 曲线节点这一帧：形状参数、套上它自己的变换以后的曲线（曲线实例节点里的坐标）、视口要的线 */
function curvePlacedAt(node: Scene3dNode, frame: number, size: EvalSize): CurvePlaced {
  const spec = curveSpecAt(node, frame, size)
  const sig = JSON.stringify(spec)
  const base = curvePlaneMatrix(spec.plane)
  const shaped = remember(shapedCurves, sig, () => {
    const local = transformCurve(buildCurve(spec), base, 1, [0, 0, 0])
    const poly = curvePolyline(local)
    return { local, line: poly.points, lineS: poly.s, controls: Float32Array.from(local.controls.flat()) }
  })
  const t = transformAt(node, frame)
  const path = remember(placedCurves, `${sig}|${t.position.join(',')}|${t.rotation.join(',')}|${t.scale}`, () =>
    transformCurve(shaped.local, eulerYXZMatrix(t.rotation), t.scale, t.position)
  )
  const free = spec.shape === 'free'
  return {
    spec,
    path,
    overlay: {
      nodeId: node.id,
      ...t,
      line: shaped.line,
      lineS: shaped.lineS,
      closed: shaped.local.closed,
      controls: shaped.controls,
      free: free ? spec.points : null,
      freeS: free ? (shaped.local.pointS ?? null) : null,
      base,
      length: shaped.local.length,
      sig
    }
  }
}

/** 一个曲线节点在 3D 视口里画什么（没接到任何曲线实例上时，选中它照样画出来、能拖） */
export function curveOverlayOf(node: Scene3dNode, frame: number, size: EvalSize): CurveOverlay {
  return curvePlacedAt(node, frame, size).overlay
}

/** 场景里画着的这条曲线（同一条曲线接了几个曲线实例时取第一个）；没有返回 null */
export function curveOverlayIn(objects: readonly SceneObject[], nodeId: string): CurveOverlay | null {
  for (const object of objects) {
    if (object.kind !== 'group') continue
    if (object.curve?.nodeId === nodeId) return object.curve
    const hit = curveOverlayIn(object.children, nodeId)
    if (hit) return hit
  }
  return null
}

// ── 求值 ──

type Wire = { port: string; from: string; fromPort: string }
type GraphIndex = { nodes: Map<string, Scene3dNode>; into: Map<string, Wire[]> }
/** 接进来的一条线：上游节点和它的哪个输出口（文字拆分这种多输出的节点要知道是哪一块） */
type Upstream = { node: Scene3dNode; port: string }

function indexGraph(graph: Scene3d): GraphIndex {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]))
  const into = new Map<string, Wire[]>()
  for (const link of graph.links) {
    if (!nodes.has(link.from[0]) || !nodes.has(link.to[0])) continue
    let list = into.get(link.to[0])
    if (!list) into.set(link.to[0], (list = []))
    list.push({ port: link.to[1], from: link.from[0], fromPort: link.from[1] })
  }
  return { nodes, into }
}

/** 接在某个插口上的上游（一个插口只接一条线；数据里有重复时以最后一条为准） */
function upstreamWireOf(index: GraphIndex, nodeId: string, port: string): Upstream | undefined {
  const wires = index.into.get(nodeId)
  if (!wires) return undefined
  for (let i = wires.length - 1; i >= 0; i -= 1) {
    const wire = wires[i] as Wire
    if (wire.port !== port) continue
    const node = index.nodes.get(wire.from)
    return node ? { node, port: wire.fromPort } : undefined
  }
  return undefined
}

function upstreamOf(index: GraphIndex, nodeId: string, port: string): Scene3dNode | undefined {
  return upstreamWireOf(index, nodeId, port)?.node
}

/** 多输入节点接着的东西，带上插口号（in1 → 1；老数据里不带号的 in 算 0），按插口号从小到大 */
function numberedWires(index: GraphIndex, nodeId: string): Array<Upstream & { slot: number }> {
  const byNumber = new Map<number, Upstream>()
  for (const wire of index.into.get(nodeId) ?? []) {
    const match = /^in(\d*)$/.exec(wire.port)
    const node = index.nodes.get(wire.from)
    if (match && node) byNumber.set(match[1] ? Number(match[1]) : 0, { node, port: wire.fromPort })
  }
  return [...byNumber.entries()].sort((a, b) => a[0] - b[0]).map(([slot, wire]) => ({ ...wire, slot }))
}

/** 多输入节点（合并3D、变换3D、复制器、图层）接着的东西，按插口号从小到大 */
function multiWires(index: GraphIndex, nodeId: string): Upstream[] {
  return numberedWires(index, nodeId).map(({ node, port }) => ({ node, port }))
}

/**
 * 这张图往上通不通到一个渲染3D（和 mainRender / scene3dGraph 的 mainChain 走一样的路）：
 * 图层节点里关着显示的层，通到渲染3D 的还要留着（视口显示的就是它的场景），别的不求值、不解码
 */
function leadsToRender(index: GraphIndex, node: Scene3dNode | undefined, seen = new Set<string>()): boolean {
  if (!node || seen.has(node.id)) return false
  seen.add(node.id)
  switch (node.type) {
    case 'render3d':
      return true
    case 'merge2d':
      return leadsToRender(index, upstreamOf(index, node.id, 'top'), seen) || leadsToRender(index, upstreamOf(index, node.id, 'base'), seen)
    case 'layers2d':
      return multiInputs(index, node.id).some((up) => leadsToRender(index, up, seen))
    case 'planarTrack':
      return leadsToRender(index, upstreamOf(index, node.id, 'image'), seen) || leadsToRender(index, upstreamOf(index, node.id, 'pin'), seen)
    case 'blur':
    case 'color':
    case 'key':
    case 'mask':
    case 'aiMatte':
    case 'customMatte':
      return leadsToRender(index, upstreamOf(index, node.id, 'image'), seen)
    default:
      return false
  }
}

/** 图像不变形、只改像素的节点：素材的画面框在它们出的图里还在原处（往上找素材输入时能穿过去） */
const FOOTAGE_PASS = new Set(['key', 'color', 'blur', 'mask', 'aiMatte', 'customMatte', 'planarTrack'])

/** 从一个图像口往上（穿过抠像 / 调色 / 模糊 / 遮罩…）找到的素材输入节点 id；接的不是素材返回 null */
function footageOf(index: GraphIndex, nodeId: string, port: string): string | null {
  let current = upstreamOf(index, nodeId, port)
  const seen = new Set<string>()
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    if (current.type === 'input') return current.id
    if (!FOOTAGE_PASS.has(current.type)) return null
    current = upstreamOf(index, current.id, 'image')
  }
  return null
}

function multiInputs(index: GraphIndex, nodeId: string): Scene3dNode[] {
  return multiWires(index, nodeId).map((wire) => wire.node)
}

function labelOf(node: Scene3dNode): string {
  return node.name?.trim() || node.type
}

/** 这一帧要画什么。永远返回一个结果：输出没接东西时 root 为 null */
export function evaluateScene3d(graph: Scene3d, frame: number, size: EvalSize): Scene3dFrame {
  const index = indexGraph(graph)
  const warnings: string[] = []
  const warn = (text: string): void => {
    if (!warnings.includes(text)) warnings.push(text)
  }
  const images = new Map<string, ImageOp | null>()
  const visiting = new Set<string>()
  const inputs: InputOp[] = []
  const fps = Math.max(1, size.fps ?? 30)

  /**
   * 这一帧这个节点在不在：自己的出现时间段，加上它所在的每一层节点组的（组藏起来了，组里的东西都不在）。
   * 素材输入的时间就是子时间线上片段的位置，不另外看
   */
  const aliveMemo = new Map<string, boolean>()
  const alive = (node: Scene3dNode): boolean => {
    const hit = aliveMemo.get(node.id)
    if (hit !== undefined) return hit
    let ok = true
    const seen = new Set<string>()
    for (let current: Scene3dNode | undefined = node; current && !seen.has(current.id); current = current.group ? index.nodes.get(current.group) : undefined) {
      seen.add(current.id)
      if (current.hidden) { ok = false; break }
      if (current.type === 'input') continue
      const range = timeRangeOf(current)
      if (frame < range.in || frame >= range.out) {
        ok = false
        break
      }
    }
    aliveMemo.set(node.id, ok)
    return ok
  }

  const image = (node: Scene3dNode | undefined): ImageOp | null => {
    if (!node) return null
    if (images.has(node.id)) return images.get(node.id) ?? null
    if (!alive(node)) {
      // A disabled image adjustment passes the original through. Cache null
      // first so a broken cyclic graph cannot recurse through bypasses.
      images.set(node.id, null)
      if (['blur', 'color', 'key', 'aiMatte', 'customMatte', 'mask', 'planarTrack'].includes(node.type)) {
        const original = image(upstreamOf(index, node.id, 'image'))
        images.set(node.id, original)
        return original
      }
      return null
    }
    if (visiting.has(node.id)) {
      warn(`节点「${labelOf(node)}」接成了一个圈，跳过`)
      return null
    }
    visiting.add(node.id)
    let op: ImageOp | null = null
    try {
      op = imageOp(node)
    } finally {
      visiting.delete(node.id)
    }
    images.set(node.id, op)
    return op
  }

  const imageOp = (node: Scene3dNode): ImageOp | null => {
    switch (node.type) {
      case 'input': {
        const op: InputOp = { kind: 'input', nodeId: node.id, fit: strOf(node, 'fit', 'comp') === 'media' ? 'media' : 'comp' }
        inputs.push(op)
        return op
      }
      case 'solid':
        return solidAt(node, frame, size)
      case 'text':
        return { kind: 'text', nodeId: node.id, style: textStyleAt(node, frame) }
      case 'schoolBoard':
      case 'scienceBoard': {
        const d = SCIENCE_DEFAULTS
        const width = Math.max(1, Math.round(Math.min(size.width, size.height * 16 / 9)))
        const board = { ...d }
        for (const k of ['accent', 'secondary', 'paper', 'ink'] as const) board[k] = colorOf(node, k, d[k])
        for (const k of ['demo', 'title', 'left', 'right', 'font', 'unit'] as const) board[k] = strOf(node, k, d[k])
        for (const k of ['fontScale', 'scale', 'weight', 'density', 'progress', 'glow', 'angle', 'distance', 'offsetX', 'offsetY'] as const)
          board[k] = numAt(node, k, frame, d[k])
        if(node.type==='schoolBoard') {
          board.demo=strOf(node,'lesson','a')==='r'?'classRen':'classAdd'
          board.paper=colorOf(node,'paper','#12453f')
          board.accent=colorOf(node,'accent','#ffe074')
          board.secondary=colorOf(node,'secondary','#87edce')
          board.ink=colorOf(node,'ink','#fffbe9')
        }
        return { kind: 'scienceBoard', nodeId: node.id, board, width, height: Math.max(1, Math.round(width * 9 / 16)) }
      }
      case 'toonCard':
        return { kind: 'toonCard', nodeId: node.id, card: toonCardAt(node, frame) }
      case 'render3d':
        return { kind: 'render3d', nodeId: node.id, scene: sceneOf(node) }
      case 'merge2d': {
        const top = image(upstreamOf(index, node.id, 'top'))
        const base = image(upstreamOf(index, node.id, 'base'))
        if (!top && !base) return null
        const D = MERGE2D_DEFAULTS
        const blend = strOf(node, 'blend', D.blend)
        return {
          kind: 'merge2d',
          nodeId: node.id,
          base,
          top,
          blend: BLEND_MODES.some((item) => item.value === blend) ? blend : 'normal',
          opacity: clamp01(numAt(node, 'opacity', frame, D.opacity) / 100),
          offset: [numAt(node, 'offsetX', frame, D.offsetX), numAt(node, 'offsetY', frame, D.offsetY)],
          scale: Math.max(0, numAt(node, 'scale', frame, D.scale) / 100)
        }
      }
      case 'layers2d': {
        const D = LAYER_DEFAULTS
        const layers: LayerDesc[] = []
        for (const wire of numberedWires(index, node.id)) {
          const key = (prop: LayerProp): string => layerParamKey(wire.slot, prop)
          const opacity = clamp01(numAt(node, key('opacity'), frame, D.opacity) / 100)
          const scale = Math.max(0, numAt(node, key('scale'), frame, D.scale) / 100)
          const visible = boolOf(node, key('visible'), D.visible) && opacity > 0 && scale > 0
          // 看不见的层不求值（素材不解码）；通到渲染3D 的照样留着（视口要它的场景），只是不画
          if (!visible && !leadsToRender(index, wire.node)) continue
          const op = image(wire.node)
          if (!op) continue
          const blend = strOf(node, key('blend'), D.blend)
          layers.push({
            slot: wire.slot,
            image: op,
            visible,
            blend: BLEND_MODES.some((item) => item.value === blend) ? blend : 'normal',
            opacity,
            offset: [numAt(node, key('offsetX'), frame, D.offsetX), numAt(node, key('offsetY'), frame, D.offsetY)],
            scale
          })
        }
        if (!layers.length) return null
        return { kind: 'layers2d', nodeId: node.id, layers }
      }
      case 'aiMatte':
      case 'customMatte': {
        const source = image(upstreamOf(index, node.id, 'image'))
        if (!source) return null
        const D = node.type === 'aiMatte' ? AI_MATTE_DEFAULTS : CUSTOM_MATTE_DEFAULTS
        const still = node.type === 'customMatte' ? strOf(node, 'smartMask', '') : ''
        let roto = parseRotoRef(strOf(node, 'roto', ''))
        // 自定义抠像：逐帧遮罩是按某一组提示跟踪的；提示改过（参考帧遮罩的签名变了）就先用参考帧那一张
        if (roto && node.type === 'customMatte' && roto.k !== maskKeyOf(still)) roto = null
        // 还没抠（roto、still 都没有）：合成时原样透过去（和钢笔遮罩还没画完一样）；照样出一个 matte，视口编辑层要它记下的画面框
        return {
          kind: 'matte',
          nodeId: node.id,
          source,
          footage: footageOf(index, node.id, 'image'),
          roto,
          still,
          choke: clamp(numAt(node, 'choke', frame, D.choke) / 100, -1, 1),
          soften: clamp(numAt(node, 'soften', frame, D.soften), 0, 200),
          invert: boolOf(node, 'invert', D.invert),
          view: strOf(node, 'view', D.view) === 'matte'
        }
      }
      case 'planarTrack': {
        const footage = image(upstreamOf(index, node.id, 'image'))
        if (!footage) return null
        const D = PLANAR_TRACK_DEFAULTS
        const rawApply = strOf(node, 'apply', D.apply)
        const apply: PlanarApply = rawApply === 'pin' || rawApply === 'matte' || rawApply === 'mosaic' || rawApply === 'blur' ? rawApply : 'over'
        const rawFit = strOf(node, 'fit', D.fit)
        const pinNode = apply === 'over' || apply === 'pin' ? upstreamOf(index, node.id, 'pin') : undefined
        return {
          kind: 'planar',
          nodeId: node.id,
          footage,
          footageInput: footageOf(index, node.id, 'image'),
          pin: pinNode ? image(pinNode) : null,
          apply,
          fit: rawFit === 'contain' || rawFit === 'cover' ? rawFit : 'stretch',
          opacity: clamp01(numAt(node, 'opacity', frame, D.opacity) / 100),
          feather: clamp(numAt(node, 'feather', frame, D.feather), 0, 400),
          expand: clamp(numAt(node, 'expand', frame, D.expand) / 100, 0.05, 10),
          mosaic: clamp(numAt(node, 'mosaic', frame, D.mosaic), 2, 400),
          blur: clamp(numAt(node, 'blur', frame, D.blur), 0, 400),
          region: parseQuad(strOf(node, 'region', '')),
          track: strOf(node, 'track', ''),
          trackAsset: strOf(node, 'trackAsset', ''),
          smooth: clamp(Math.round(numAt(node, 'smooth', frame, D.smooth)), 0, 30)
        }
      }
      case 'blur': {
        const source = image(upstreamOf(index, node.id, 'image'))
        if (!source) return null
        return {
          kind: 'blur',
          nodeId: node.id,
          source,
          radius: clamp(numAt(node, 'radius', frame, BLUR_DEFAULTS.radius), 0, 400),
          edge: strOf(node, 'edge', BLUR_DEFAULTS.edge) === 'extend' ? 'extend' : 'transparent'
        }
      }
      case 'key': {
        const source = image(upstreamOf(index, node.id, 'image'))
        if (!source) return null
        const D = KEY_DEFAULTS
        return {
          kind: 'key',
          nodeId: node.id,
          source,
          color: rgbOf(colorOf(node, 'color', D.color), [0, 1, 0]),
          similarity: clamp(numAt(node, 'similarity', frame, D.similarity), 0.00001, 1),
          blend: Math.max(0, numAt(node, 'blend', frame, D.blend)),
          spill: clamp(numAt(node, 'spill', frame, D.spill), 0, 1),
          clipBlack: clamp(numAt(node, 'clipBlack', frame, D.clipBlack), 0, 0.49),
          clipWhite: clamp(numAt(node, 'clipWhite', frame, D.clipWhite), 0.5, 1),
          gamma: clamp(numAt(node, 'gamma', frame, D.gamma), 0.2, 3),
          invert: boolOf(node, 'invert', D.invert),
          smooth: boolOf(node, 'smooth', D.smooth),
          matte: strOf(node, 'view', D.view) === 'matte'
        }
      }
      case 'color': {
        const source = image(upstreamOf(index, node.id, 'image'))
        if (!source) return null
        const D = COLOR_DEFAULTS
        return {
          kind: 'color',
          nodeId: node.id,
          source,
          brightness: clamp(numAt(node, 'brightness', frame, D.brightness), 0, 500),
          contrast: clamp(numAt(node, 'contrast', frame, D.contrast), 0, 500),
          saturation: clamp(numAt(node, 'saturation', frame, D.saturation), 0, 500),
          hue: clamp(numAt(node, 'hue', frame, D.hue), -360, 360)
        }
      }
      case 'mask': {
        // 没接图：出遮罩本身（工程画面那么大）；钢笔还没画好：原样透过去（合成那边按 shape = null 处理）
        const source = image(upstreamOf(index, node.id, 'image'))
        const shape = maskShapeAt(node, frame, size)
        if (!source && !shape) return null
        const D = MASK_DEFAULTS
        return {
          kind: 'mask',
          nodeId: node.id,
          owner: node.id,
          source,
          shape,
          matte: null,
          invert: boolOf(node, 'invert', D.invert),
          density: clamp01(numAt(node, 'density', frame, D.density) / 100),
          view: strOf(node, 'view', D.view) === 'matte'
        }
      }
      default:
        warn(`「${labelOf(node)}」出的不是图像（或这一版还不认识「${node.type}」），跳过`)
        return null
    }
  }

  const sceneOf = (render: Scene3dNode): SceneDesc => {
    // 摄像机先算：跟随摄像机的平面要按它的焦距摆
    const linkedCamera = upstreamOf(index, render.id, 'camera')
    const cameraNode = linkedCamera && alive(linkedCamera) ? linkedCamera : undefined
    if (cameraNode && cameraNode.type !== 'camera' && cameraNode.type !== 'cameraTrack') warn(`渲染3D 的摄像机口接的是「${labelOf(cameraNode)}」，按默认摄像机算`)
    const camera =
      cameraNode?.type === 'cameraTrack' ? trackedCamera(cameraNode) : cameraAt(cameraNode?.type === 'camera' ? cameraNode : undefined, frame, size)
    // 反转运动（跟踪物体）：摄像机固定不动，打开「跟着跟踪的物体动」的变换3D 按跟出来的运动走
    const objectMotion = cameraNode?.type === 'cameraTrack' ? trackedObjectMotion(cameraNode) : null
    let followWarned = false
    const keys = new Set<string>()
    let seq = 0
    const keyOf = (base: string): string => {
      let key = base
      for (let n = 2; keys.has(key); n += 1) key = `${base}~${n}`
      keys.add(key)
      return key
    }
    /** 多输入从最后一个插口往前收：输入 1 最后收、seq 最大、一样远时在最上面 */
    const stackOf = (node: Scene3dNode): Upstream[] => multiWires(index, node.id).reverse()
    /**
     * 场景里碰到的天气大气、云层（按遍历的先后）。合并3D 是从最后一个输入往前走的（下面的先画），
     * 所以最后碰到的才是节点区里排在最上面的那个 —— 收齐了再倒过来挑（见 sceneOf 末尾）
     */
    const atmospheres: AtmosphereDesc[] = []
    const studios: StudioDesc[] = []
    const cloudLayers: CloudDesc[] = []

    const replicatorAt = (node: Scene3dNode, key: string): GroupDesc | null => {
      const sources = multiInputs(index, node.id)
        .map((source) => image(source))
        .filter((op): op is ImageOp => Boolean(op))
      if (!sources.length) return null
      const D = REPLICATOR_DEFAULTS
      const spacing = replicatorSpacing(size)
      const layout = strOf(node, 'layout', D.layout)
      const columns = Math.round(clamp(numAt(node, 'columns', frame, D.columns), 1, 50))
      const rows = Math.round(clamp(numAt(node, 'rows', frame, D.rows), 1, 50))
      const count = layout === 'grid' ? columns * rows : Math.round(clamp(numAt(node, 'count', frame, D.count), 1, 200))
      const sx = numAt(node, 'spacingX', frame, spacing.x)
      const sy = numAt(node, 'spacingY', frame, spacing.y)
      const radius = numAt(node, 'ringRadius', frame, spacing.radius)
      const arc = clamp(numAt(node, 'arc', frame, D.arc), 0, 360)
      const faceOut = boolOf(node, 'faceOut', D.faceOut)
      const cardScale = Math.max(0, numAt(node, 'cardScale', frame, D.cardScale) / 100)
      const baseOpacity = clamp01(numAt(node, 'opacity', frame, D.opacity) / 100)
      const doubleSided = boolOf(node, 'doubleSided', PLANE_DEFAULTS.doubleSided)
      const card = cardAt(node, frame)
      const stagger = Math.max(0, numAt(node, 'stagger', frame, D.stagger))
      const seed = Math.round(numAt(node, 'seed', frame, D.seed))
      const jitterPos = Math.max(0, numAt(node, 'randomPosition', frame, 0))
      const jitterRot = Math.max(0, numAt(node, 'randomRotation', frame, 0))
      const jitterScale = clamp(numAt(node, 'randomScale', frame, 0), 0, 100) / 100
      const ranks = staggerRanks(count, strOf(node, 'staggerOrder', D.staggerOrder), seed)
      // 圆环：转满一圈时均分（首尾不重合）；不满一圈时两头都放，以正前方为中心左右摊开
      const full = arc >= 359.999
      const step = full ? 360 / count : count > 1 ? arc / (count - 1) : 0
      const start = full ? 0 : -arc / 2
      const children: SceneObject[] = []
      for (let i = 0; i < count; i += 1) {
        let position: Vec3
        let turn = 0
        if (layout === 'circle') {
          const angle = start + i * step
          turn = faceOut ? angle : 0
          position = [radius * Math.sin(angle * RAD), 0, radius * Math.cos(angle * RAD)]
        } else if (layout === 'line') {
          position = [(i - (count - 1) / 2) * sx, 0, 0]
        } else {
          const c = i % columns
          const r = Math.floor(i / columns)
          position = [(c - (columns - 1) / 2) * sx, -(r - (rows - 1) / 2) * sy, 0]
        }
        const rnd = mulberry32(hashSeed(seed, i))
        const jitter = (amount: number): number => (rnd() * 2 - 1) * amount
        const jp: Vec3 = [jitter(jitterPos), jitter(jitterPos), jitter(jitterPos)]
        const jr: Vec3 = [jitter(jitterRot), jitter(jitterRot), jitter(jitterRot)]
        const js = Math.max(0, 1 + jitter(jitterScale))
        // 错开：第 k 个出场的实例晚 k × 错开帧数 播同一段「实例动画」
        const at = frame - (ranks[i] ?? i) * stagger
        const instanceKey = `${key}#${i}`
        children.push({
          kind: 'group',
          role: 'instance',
          key: instanceKey,
          nodeId: node.id,
          position: [position[0] + jp[0], position[1] + jp[1], position[2] + jp[2]],
          // Y→X→Z 顺序里 Y 在最外层：朝外的转角直接加在随机的 Y 上，和「先转朝外、再随机转」完全等价
          rotation: [jr[0], turn + jr[1], jr[2]],
          scale: 1,
          children: [
            {
              kind: 'plane',
              key: `${instanceKey}/card`,
              nodeId: node.id,
              instance: true,
              image: sources[i % sources.length] as ImageOp,
              position: vec(node, 'offsetPosition', at, [0, 0, 0]),
              rotation: vec(node, 'offsetRotation', at, [0, 0, 0]),
              scale: cardScale * js * Math.max(0, numAt(node, 'offsetScale', at, 100) / 100),
              anchor: [0, 0],
              opacity: baseOpacity * clamp01(numAt(node, 'offsetOpacity', at, 100) / 100),
              doubleSided,
              radius: card.radius,
              shadow: card.shadow,
              seq: seq++,
              followCamera: false
            }
          ]
        })
      }
      return { kind: 'group', role: 'array', key, nodeId: node.id, ...transformAt(node, frame), children }
    }

    /** 这一次求值里每条曲线只算一次（几个曲线实例共用一条曲线时） */
    const curves = new Map<string, CurvePlaced>()
    const curveOf = (node: Scene3dNode): CurvePlaced => {
      let hit = curves.get(node.id)
      if (!hit) curves.set(node.id, (hit = curvePlacedAt(node, frame, size)))
      return hit
    }

    /**
     * 实例里的对象都算曲线实例节点的（不能单独选中、拖动），不透明度乘上去；
     * 跟随摄像机的平面（贴在摄像机上铺满画面）放进实例没有意义，去掉
     */
    const asInstance = (objects: SceneObject[], nodeId: string, opacity: number, owner: Scene3dNode): SceneObject[] =>
      objects.flatMap((object): SceneObject[] => {
        if (object.kind === 'plane') {
          if (object.followCamera) {
            warn(`「${labelOf(owner)}」接进来的平面打开了「跟随摄像机」，不能当实例摆在曲线上，跳过`)
            return []
          }
          object.nodeId = nodeId
          object.instance = true
          object.opacity *= opacity
          return [object]
        }
        if (object.kind === 'model') {
          object.nodeId = nodeId
          object.instance = true
          object.material = { ...object.material, opacity: object.material.opacity * opacity }
          return [object]
        }
        if (object.kind === 'light') {
          object.nodeId = nodeId
          object.instance = true
          return [object]
        }
        object.nodeId = nodeId
        object.role = 'instance'
        // 套在里面的曲线实例：它的曲线不在视口里一份份画出来；空物体的辅助图形也不一份份画
        delete object.curve
        delete object.helper
        object.children = asInstance(object.children, nodeId, opacity, owner)
        return [object]
      })

    /** 只有平面（组里也只有平面）：弯曲时能整个弯；带着模型、灯光的按刚体摆 */
    const onlyPlanes = (object: SceneObject): boolean =>
      object.kind === 'plane' || (object.kind === 'group' && object.children.every(onlyPlanes))

    /** 弯曲：实例里的平面摊平成一层，每张带着「平面 → 实例局部坐标」的矩阵，顶点由渲染按曲线弯 */
    const bentPlanes = (objects: SceneObject[], parent: Mat4, bend: Omit<CurveBend, 'local'>, out: PlaneDesc[]): PlaneDesc[] => {
      for (const object of objects) {
        if (object.kind === 'model' || object.kind === 'light') continue
        const m = mulMat4(parent, trsMatrix(object.position, object.rotation, object.scale))
        if (object.kind === 'group') bentPlanes(object.children, m, bend, out)
        else out.push({ ...object, position: [0, 0, 0], rotation: [0, 0, 0], scale: 1, bend: { ...bend, local: m } })
      }
      return out
    }

    /**
     * 曲线实例：接进来的对象（输入 1、2…轮流，或随机挑）一个个摆到曲线上。
     * 实例的 X 顺着曲线走、Y / Z 按「朝向」定（见 curve.ts 的 curveBasis）；随机、实例动画的偏移都在这个标架里算。
     * 弯曲时实例里的平面顺着曲线弯：平面沿 X 方向的距离变成沿曲线走的弧长
     */
    const curveInstanceAt = (node: Scene3dNode, key: string, depth: number): GroupDesc | null => {
      const D = CURVE_INSTANCE_DEFAULTS
      const curveNode = upstreamOf(index, node.id, 'curve')
      if (!curveNode || curveNode.type !== 'curve') {
        warn(curveNode ? `「${labelOf(node)}」的曲线口接的不是曲线，什么都不摆` : `「${labelOf(node)}」的曲线口还没接曲线，什么都不摆`)
        return null
      }
      const curve = curveOf(curveNode)
      const group: GroupDesc = { kind: 'group', role: 'array', key, nodeId: node.id, ...transformAt(node, frame), children: [], curve: curve.overlay }
      // 还没接对象：曲线照样在视口里画出来
      const sources = multiWires(index, node.id)
      if (!sources.length) return group
      const path = curve.path
      const L = path.length
      const mode = strOf(node, 'distribute', D.distribute)
      const spots = curveSpots(path, {
        mode: mode === 'spacing' || mode === 'points' ? mode : 'count',
        count: numAt(node, 'count', frame, D.count),
        spacing: numAt(node, 'spacing', frame, curveInstanceSpacing(size)),
        start: numAt(node, 'start', frame, D.start),
        end: numAt(node, 'end', frame, D.end)
      })
      const rawAlign = strOf(node, 'align', D.align)
      // 自动：画面里的曲线贴着面摆（像沿路径排的字），地面 / 侧面的曲线立起来（像转盘上的卡片）
      const align: CurveAlign | 'none' =
        rawAlign === 'none' || rawAlign === 'stand' || rawAlign === 'flat' ? rawAlign : curve.spec.plane === 'xy' ? 'flat' : 'stand'
      const roll = numAt(node, 'roll', frame, D.roll)
      const bendAmount = align !== 'none' && boolOf(node, 'bend', D.bend) ? clamp01(numAt(node, 'bendAmount', frame, D.bendAmount) / 100) : 0
      // 闭合的曲线、打开「首尾循环」的：偏移出头的从另一头接回来；不然沿端点的切线直着出去
      const wrap = path.closed || boolOf(node, 'loop', D.loop)
      const instanceScale = Math.max(0, numAt(node, 'instanceScale', frame, D.instanceScale) / 100)
      const baseOpacity = clamp01(numAt(node, 'opacity', frame, D.opacity) / 100)
      const pickRandom = strOf(node, 'pick', D.pick) === 'random'
      const stagger = Math.max(0, numAt(node, 'stagger', frame, D.stagger))
      const seed = Math.round(numAt(node, 'seed', frame, D.seed))
      const jitterPos = Math.max(0, numAt(node, 'randomPosition', frame, 0))
      const jitterRot = Math.max(0, numAt(node, 'randomRotation', frame, 0))
      const jitterScale = clamp(numAt(node, 'randomScale', frame, 0), 0, 100) / 100
      const ranks = staggerRanks(spots.length, strOf(node, 'staggerOrder', D.staggerOrder), seed)
      spots.forEach((spot, i) => {
        // 随机数的取法和复制器一样（同一个种子，同样的偏移）
        const rnd = mulberry32(hashSeed(seed, i))
        const jitter = (amount: number): number => (rnd() * 2 - 1) * amount
        const jp: Vec3 = [jitter(jitterPos), jitter(jitterPos), jitter(jitterPos)]
        const jr: Vec3 = [jitter(jitterRot), jitter(jitterRot), jitter(jitterRot)]
        const js = Math.max(0, 1 + jitter(jitterScale))
        const pick = pickRandom ? Math.floor(mulberry32(hashSeed(seed, 2_000_003 + i))() * sources.length) : i % sources.length
        const source = sources[Math.min(sources.length - 1, pick)] as Upstream
        // 错开：第 k 个出场的晚 k × 错开帧数，播同一段偏移 / 实例动画（沿曲线偏移也一样，照片能一张张沿着曲线滑进来）
        const at = frame - (ranks[i] ?? i) * stagger
        const along = spot + (numAt(node, 'offset', at, D.offset) / 100) * L
        const s = wrap && L > 1e-9 ? ((along % L) + L) % L : along
        const opacity = baseOpacity * clamp01(numAt(node, 'offsetOpacity', at, 100) / 100)
        let objects = asInstance(objectsOf(source.node, `${key}#${i}/`, depth + 1, source.port), node.id, opacity, node)
        if (!objects.length) return
        const offPos = vec(node, 'offsetPosition', at, [0, 0, 0])
        const offRot = vec(node, 'offsetRotation', at, [0, 0, 0])
        const scale = instanceScale * js * Math.max(0, numAt(node, 'offsetScale', at, 100) / 100)
        const instanceKey = `${key}#${i}`
        if (bendAmount > 0 && align !== 'none') {
          // 实例局部坐标：随机位移、随机旋转、偏移、实例大小，平面摊平后各自带着到实例原点的矩阵
          const local = mulMat4(trsMatrix(jp, jr, 1), trsMatrix(offPos, offRot, scale))
          const bend = { path, s0: s, amount: bendAmount, align, roll }
          const bendable = objects.filter(onlyPlanes)
          group.children.push({
            kind: 'group',
            role: 'instance',
            key: instanceKey,
            nodeId: node.id,
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: 1,
            children: bentPlanes(bendable, local, bend, [])
          })
          // 模型、灯光弯不了：照刚体那样摆在曲线上
          objects = objects.filter((object) => !onlyPlanes(object))
          if (!objects.length) return
        }
        // 刚性：曲线上的标架 · 随机旋转 · 偏移的旋转乘成一次旋转（换回 YXZ），位置 = 曲线上的点 + 标架里的随机位移和偏移
        const f = curveFrameAt(path, s, align, roll, wrap)
        const R = [f.x[0], f.y[0], f.z[0], f.x[1], f.y[1], f.z[1], f.x[2], f.y[2], f.z[2]]
        const Rj = eulerYXZMatrix(jr)
        const turned = apply3(Rj, offPos)
        const p = apply3(R, [jp[0] + turned[0], jp[1] + turned[1], jp[2] + turned[2]])
        group.children.push({
          kind: 'group',
          role: 'instance',
          key: bendAmount > 0 && align !== 'none' ? `${instanceKey}!rigid` : instanceKey,
          nodeId: node.id,
          position: [f.p[0] + p[0], f.p[1] + p[1], f.p[2] + p[2]],
          rotation: rotationToEulerYXZ(mul3(mul3(R, Rj), eulerYXZMatrix(offRot))),
          scale,
          children: objects
        })
      })
      return group
    }

    /**
     * 平面分割：场景里每张平面按形状切成形状里面 / 外面两块（或只留一块），每块各自能挪、转、缩放、调不透明度。
     * 切是在图上做的（每块贴的是「原图 × 形状」），所以投影、景深、前后遮挡都跟着切出来的形状走。
     * 两块贴在一起时外面那块先画、里面那块后画（seq 多一点点），羽化的边上两边都是半透明的，叠的先后固定
     */
    const splitPlanes = (node: Scene3dNode, objects: SceneObject[], shape: MaskShape | null, matte: ImageOp | null): SceneObject[] => {
      const keep = strOf(node, 'keep', PLANE_SPLIT_DEFAULTS.keep)
      const center = shape ? maskShapeCenter(shape) : [0, 0]
      // 形状中心在图上是 Y 往下，平面自己的坐标 Y 朝上
      const pivot: [number, number] = [center[0] as number, -(center[1] as number)]
      const sides: Array<'in' | 'out'> = keep === 'both' ? ['out', 'in'] : keep === 'outside' ? ['out'] : ['in']
      const parts = sides.map((side) => {
        const offset = vec(node, `${side}Position`, frame, [0, 0, 0])
        const rotation = vec(node, `${side}Rotation`, frame, [0, 0, 0])
        const scale = Math.max(0, numAt(node, `${side}Scale`, frame, 100) / 100)
        const still = offset.every((v) => v === 0) && rotation.every((v) => v === 0) && scale === 1
        const move: PieceMove | null = still ? null : { offset, rotation, scale, pivot }
        return { side, move, opacity: clamp01(numAt(node, `${side}Opacity`, frame, 100) / 100), lift: side === 'in' ? 0.001 : 0 }
      })
      const masks = new Map<string, MaskOp>()
      const maskOf = (source: ImageOp, side: 'in' | 'out'): MaskOp => {
        const id = `${node.id}~${side}~${source.nodeId}`
        let op = masks.get(id)
        if (!op) {
          op = { kind: 'mask', nodeId: id, owner: node.id, source, shape, matte, invert: side === 'out', density: 1, view: false }
          masks.set(id, op)
        }
        return op
      }
      const cut = (list: SceneObject[]): SceneObject[] =>
        list.flatMap((object): SceneObject[] => {
          if (object.kind === 'group') return [{ ...object, children: cut(object.children) }]
          // 模型、灯光不是图，切不了：原样留着
          if (object.kind !== 'plane') return [object]
          return parts.map(({ side, move, opacity, lift }) => ({
            ...object,
            key: `${object.key}#${side}`,
            image: maskOf(object.image, side),
            opacity: object.opacity * opacity,
            seq: object.seq + lift,
            ...(move ? { moves: [...(object.moves ?? []), move] } : {})
          }))
        })
      return cut(objects)
    }

    /** 包裹吸附：场景里每张平面带上包裹的目标和参数（树的结构不变，每张平面记着它那一层到包裹节点坐标的矩阵） */
    const wrapPlanes = (node: Scene3dNode, objects: SceneObject[], targets: WrapTarget[]): SceneObject[] => {
      const D = WRAP_DEFAULTS
      const rawDirection = strOf(node, 'direction', D.direction)
      const params: Omit<PlaneWrap, 'toWrap'> = {
        nodeId: node.id,
        targets,
        mode: strOf(node, 'mode', D.mode) === 'nearest' ? 'nearest' : 'project',
        direction: rawDirection === 'back' || rawDirection === 'front' ? rawDirection : 'both',
        offset: clamp(numAt(node, 'offset', frame, D.offset), -1000, 100000),
        amount: clamp01(numAt(node, 'amount', frame, D.amount) / 100),
        detail: clamp(Math.round(numAt(node, 'detail', frame, D.detail)), 2, WRAP_MAX_DETAIL),
        miss: strOf(node, 'miss', D.miss) === 'keep' ? 'keep' : 'hide'
      }
      let skipped = false
      const visit = (list: SceneObject[], parent: Mat4): SceneObject[] =>
        list.map((object): SceneObject => {
          if (object.kind === 'group') return { ...object, children: visit(object.children, mulMat4(parent, objectMatrix(object))) }
          if (object.kind !== 'plane') return object
          // 跟随摄像机的挂在摄像机上、弯过的已经按曲线摆好：都不包
          if (object.followCamera || object.bend) {
            skipped = true
            return object
          }
          return { ...object, wrap: { ...params, toWrap: parent } }
        })
      const out = visit(objects, IDENTITY4)
      if (skipped) warn(`「${labelOf(node)}」：跟随摄像机的平面、曲线实例里弯过的平面不包裹（原样留着）`)
      return out
    }

    /** 纹理节点 → 贴图描述；没选图、接的画面这一帧没出图返回 null */
    const textureOf = (texture: Scene3dNode): TextureDesc | null => {
      if (texture.type !== 'texture') {
        warn(`模型的纹理口接的是「${labelOf(texture)}」，要接「纹理」节点`)
        return null
      }
      if (!alive(texture)) return null
      const D = TEXTURE_DEFAULTS
      let source: TextureSource | null = null
      const fed = upstreamOf(index, texture.id, 'image')
      if (fed) {
        const op = image(fed)
        if (op) source = { kind: 'image', image: op }
      } else if (strOf(texture, 'source', D.source) === 'model') {
        const file = strOf(texture, 'modelFile', '').trim()
        const at = Math.round(numAt(texture, 'textureIndex', 0, -1))
        if (file && at >= 0) source = { kind: 'embedded', file, index: at }
      } else {
        const path = strOf(texture, 'file', '').trim()
        if (path) source = { kind: 'file', path }
      }
      if (!source) return null
      const wrap = strOf(texture, 'wrap', D.wrap)
      const flipY = strOf(texture, 'flipY', D.flipY)
      return {
        nodeId: texture.id,
        source,
        repeat: [numAt(texture, 'repeatX', frame, D.repeatX), numAt(texture, 'repeatY', frame, D.repeatY)],
        offset: [numAt(texture, 'offsetX', frame, D.offsetX), numAt(texture, 'offsetY', frame, D.offsetY)],
        rotation: numAt(texture, 'rotation', frame, D.rotation),
        wrap: wrap === 'mirror' || wrap === 'clamp' ? wrap : 'repeat',
        flipY: flipY === 'on' || flipY === 'off' ? flipY : 'auto',
        pixelated: boolOf(texture, 'pixelated', D.pixelated),
        channel: Math.round(clamp(numAt(texture, 'uvChannel', 0, D.uvChannel), 0, 3)),
        strength: Math.max(0, numAt(texture, 'strength', frame, D.strength) / 100)
      } satisfies TextureDesc
    }

    const materialOf = (node: Scene3dNode): MaterialDesc => {
      const D = MODEL_DEFAULTS
      const maps: MaterialDesc['maps'] = {}
      for (const port of MODEL_TEXTURE_PORTS) {
        const fed = upstreamOf(index, node.id, port.id)
        if (!fed) continue
        const tex = textureOf(fed)
        if (tex) maps[port.slot] = tex
      }
      const mode = strOf(node, 'alphaMode', D.alphaMode)
      return {
        color: colorOf(node, 'color', D.color),
        metalness: clamp01(numAt(node, 'metalness', frame, D.metalness) / 100),
        roughness: clamp01(numAt(node, 'roughness', frame, D.roughness) / 100),
        emissive: colorOf(node, 'emissive', D.emissive),
        emissiveIntensity: Math.max(0, numAt(node, 'emissiveStrength', frame, D.emissiveStrength) / 100),
        opacity: clamp01(numAt(node, 'opacity', frame, D.opacity) / 100),
        alphaMode: mode === 'blend' || mode === 'mask' ? mode : 'opaque',
        alphaCutoff: clamp01(numAt(node, 'alphaCutoff', frame, D.alphaCutoff) / 100),
        doubleSided: boolOf(node, 'doubleSided', D.doubleSided),
        flatShading: boolOf(node, 'flatShading', D.flatShading),
        wireframe: boolOf(node, 'wireframe', D.wireframe),
        vertexColors: boolOf(node, 'vertexColors', D.vertexColors),
        normalScale: Math.max(0, numAt(node, 'normalStrength', frame, D.normalStrength) / 100) * (maps.normalMap?.strength ?? 1),
        aoIntensity: Math.max(0, numAt(node, 'aoStrength', frame, D.aoStrength) / 100) * (maps.aoMap?.strength ?? 1),
        maps,
        ...toonOf(node)
      }
    }

    /** 模型 / 骨骼角色节点上的卡通设置（着色方式、描边、自动上色） */
    const toonOf = (node: Scene3dNode): Pick<MaterialDesc, 'shading' | 'outline' | 'outlineColor' | 'autoColor'> => {
      const D = MODEL_DEFAULTS
      const sh = strOf(node, 'shading', D.shading)
      const ac = strOf(node, 'autoColor', D.autoColor)
      const oc = strOf(node, 'outlineColor', D.outlineColor).trim()
      return {
        shading: sh === 'standard' || sh === 'toon' ? sh : 'auto',
        outline: numAt(node, 'outline', frame, D.outline),
        outlineColor: /^#[0-9a-f]{6}$/i.test(oc) ? oc : '',
        autoColor: ac === 'on' || ac === 'off' ? ac : 'auto'
      }
    }

    /** 文字拆分的第 k 块（port = c1、c2…）：一张贴着这一块文字的平面 */
    const splitPieceOf = (node: Scene3dNode, port: string | undefined, path: string): SceneObject[] => {
      const fed = upstreamOf(index, node.id, 'text')
      if (!fed) {
        warn(`「${labelOf(node)}」的文字口还没接文字节点`)
        return []
      }
      if (fed.type !== 'text') {
        warn(`「${labelOf(node)}」的文字口要接「文字」节点的文字口`)
        return []
      }
      if (!alive(fed)) return []
      const units = textSplitUnitsOf(fed, node)
      const match = port ? /^c(\d+)$/.exec(port) : null
      const picks = match ? [Number(match[1]) - 1] : units.map((_, i) => i)
      const D = TEXT_SPLIT_DEFAULTS
      const style = textStyleAt(fed, frame)
      const keep = strOf(node, 'layout', D.layout) === 'keep'
      const spots = keep ? textSplitPositions(style, units) : null
      const opacity = clamp01(numAt(node, 'opacity', frame, D.opacity) / 100)
      const doubleSided = boolOf(node, 'doubleSided', D.doubleSided)
      const out: SceneObject[] = []
      for (const i of picks) {
        const unit = units[i]
        if (!unit) continue
        const at = spots?.[i] ?? [0, 0]
        out.push({
          kind: 'plane',
          key: keyOf(`${path}${node.id}#c${i + 1}`),
          nodeId: node.id,
          instance: true,
          image: { kind: 'text', nodeId: `${node.id}#c${i + 1}`, style: { ...style, text: unit.text, align: 'center' } },
          position: [at[0], at[1], 0],
          rotation: [0, 0, 0],
          scale: 1,
          anchor: [0, 0],
          opacity,
          doubleSided,
          radius: 0,
          shadow: null,
          seq: seq++,
          followCamera: false
        })
      }
      return out
    }

    const objectsOf = (node: Scene3dNode | undefined, path: string, depth: number, port?: string): SceneObject[] => {
      if (!node) return []
      if (depth > 24) {
        warn('3D 场景嵌套太深（超过 24 层），多出来的跳过')
        return []
      }
      if (visiting.has(node.id)) {
        warn(`节点「${labelOf(node)}」接成了一个圈，跳过`)
        return []
      }
      // 不在出现时间段里（或者所在的组不在）：这一帧场景里没有它，也没有它下面挂着的
      if (!alive(node)) return []
      visiting.add(node.id)
      try {
        switch (node.type) {
          case 'merge3d':
            return stackOf(node).flatMap((child) => objectsOf(child.node, path, depth + 1, child.port))
          case 'plane': {
            const img = image(upstreamOf(index, node.id, 'image'))
            if (!img) return []
            if (boolOf(node, 'followCamera', PLANE_DEFAULTS.followCamera)) {
              const layer = strOf(node, 'followLayer', PLANE_DEFAULTS.followLayer) === 'front' ? 'front' : 'back'
              // 摄像机坐标：正前方「焦距 / 36 × 画面宽」处、原大 —— 和 z=0 平面在默认摄像机下一样，正好铺满画面、和 2D 像素对齐
              return [
                {
                  kind: 'plane',
                  key: keyOf(`${path}${node.id}`),
                  nodeId: node.id,
                  instance: false,
                  image: img,
                  position: [0, 0, -defaultCameraDistance(size.width, camera.focalMm)],
                  rotation: [0, 0, 0],
                  scale: 1,
                  anchor: [0, 0],
                  opacity: clamp01(numAt(node, 'opacity', frame, PLANE_DEFAULTS.opacity) / 100),
                  doubleSided: true,
                  radius: 0,
                  shadow: null,
                  seq: seq++,
                  followCamera: layer
                }
              ]
            }
            const card = cardAt(node, frame)
            return [
              {
                kind: 'plane',
                key: keyOf(`${path}${node.id}`),
                nodeId: node.id,
                instance: false,
                image: img,
                position: vec(node, 'position', frame, [0, 0, 0]),
                rotation: vec(node, 'rotation', frame, [0, 0, 0]),
                scale: Math.max(0, numAt(node, 'scale', frame, PLANE_DEFAULTS.scale) / 100),
                anchor: [numAt(node, 'anchorX', frame, 0), numAt(node, 'anchorY', frame, 0)],
                opacity: clamp01(numAt(node, 'opacity', frame, PLANE_DEFAULTS.opacity) / 100),
                doubleSided: boolOf(node, 'doubleSided', PLANE_DEFAULTS.doubleSided),
                radius: card.radius,
                shadow: card.shadow,
                seq: seq++,
                followCamera: false
              }
            ]
          }
          case 'transform3d': {
            const key = keyOf(`${path}${node.id}`)
            const children = stackOf(node).flatMap((child) => objectsOf(child.node, `${key}/`, depth + 1, child.port))
            const group: GroupDesc = { kind: 'group', role: 'transform', key, nodeId: node.id, ...transformAt(node, frame), children }
            if (!boolOf(node, 'followTrack', TRANSFORM3D_DEFAULTS.followTrack)) return [group]
            if (!objectMotion) {
              if (!followWarned) {
                followWarned = true
                warn(`「${labelOf(node)}」打开了「跟着跟踪的物体动」：渲染3D 的摄像机要接摄像机跟踪、并且打开「反转运动」才会动`)
              }
              return [group]
            }
            // 外面再包一层（复制器实例那种不能单独选中的组）：跟出来的物体运动套在这个组自己的变换外面
            return [{ kind: 'group', role: 'instance', key: `${key}!track`, nodeId: node.id, ...objectMotion, scale: 1, children: [group] }]
          }
          case 'replicator': {
            const group = replicatorAt(node, keyOf(`${path}${node.id}`))
            return group ? [group] : []
          }
          case 'curveInstance': {
            const group = curveInstanceAt(node, keyOf(`${path}${node.id}`), depth)
            return group ? [group] : []
          }
          case 'planeSplit': {
            const up = upstreamWireOf(index, node.id, 'scene')
            const objects = objectsOf(up?.node, path, depth + 1, up?.port)
            if (!objects.length) return objects
            // 接了遮罩口：按那张图的透明度切；没接：按自己的形状。钢笔还没画好 / 遮罩口的图没出东西：原样不切
            const matteNode = upstreamOf(index, node.id, 'mask')
            const matte = matteNode ? image(matteNode) : null
            const shape = matteNode ? null : maskShapeAt(node, frame, size)
            if (!matte && !shape) return objects
            return splitPlanes(node, objects, shape, matte)
          }
          case 'wrap': {
            const up = upstreamWireOf(index, node.id, 'scene')
            const objects = objectsOf(up?.node, path, depth + 1, up?.port)
            if (!objects.length) return objects
            const target = upstreamWireOf(index, node.id, 'target')
            if (!target) {
              warn(`「${labelOf(node)}」的模型口还没接模型：平面原样不包`)
              return objects
            }
            // 目标只当形状用、不出画面：键另起一套前缀，和场景里真画出来的那份（同一个模型接了两处）分开
            const targets = wrapTargetsOf(objectsOf(target.node, `${path}${node.id}@/`, depth + 1, target.port), IDENTITY4, [])
            if (!targets.length) {
              warn(`「${labelOf(node)}」的模型口接的东西里没有模型：平面原样不包`)
              return objects
            }
            return wrapPlanes(node, objects, targets)
          }
          case 'empty': {
            // 空物体：一个不出画面的父级（视口里画成坐标轴 / 方块…，能点中、能拖），接进来的都挂在它下面
            const key = keyOf(`${path}${node.id}`)
            const children = stackOf(node).flatMap((child) => objectsOf(child.node, `${key}/`, depth + 1, child.port))
            const raw = strOf(node, 'display', EMPTY_DEFAULTS.display)
            const display: EmptyDisplay = raw === 'cube' || raw === 'sphere' || raw === 'arrows' || raw === 'none' ? raw : 'axes'
            return [
              {
                kind: 'group',
                role: 'transform',
                key,
                nodeId: node.id,
                ...objectTransformAt(node, frame),
                children,
                helper: { display, size: Math.max(1, numAt(node, 'displaySize', frame, EMPTY_DEFAULTS.displaySize)) }
              }
            ]
          }
          case 'geoAtlas': {
            const d = ATLAS_STYLE
            const items = multiInputs(index, node.id).filter(n => n.type === 'geoMarker' && alive(n))
            const source = strOf(node, 'data', '')
            if (!source) warn('多尺度地图还没有底图，请用地图演示的风格18下载镜头覆盖区域')
            return [{
              kind: 'model', key: keyOf(path + node.id), nodeId: node.id, instance: false, file: '', part: '',
              position: [0,0,0], rotation: [0,0,0], scale: .04, scale3: [1,1,1], material: materialOf(node),
              castShadow: false, receiveShadow: false, seq: seq++,
              atlas: {
                source, width: size.width, height: size.height, t: frame / fps,
                span: clamp(numAt(node,'span',frame,d.span),100,100000),
                lon: numAt(node,'lon',frame,d.lon), lat: clamp(numAt(node,'lat',frame,d.lat),-80,80),
                tilt: clamp(numAt(node,'tilt',frame,d.tilt),0,55), bearing: numAt(node,'bearing',frame,d.bearing),
                title: strOf(node,'title',d.title), period: strOf(node,'period',d.period), note: strOf(node,'note',d.note),
                font: strOf(node,'font',d.font), labelSize: numAt(node,'labelSize',frame,d.labelSize),
                land: colorOf(node,'land',d.land), water: colorOf(node,'water',d.water),
                green: colorOf(node,'green',d.green), accent: colorOf(node,'accent',d.accent),
                hud: boolOf(node,'hud',true), labels: boolOf(node,'labels',true),
                cleanNear: boolOf(node, 'cleanNear', d.cleanNear),
                shadow: clamp(numAt(node, 'shadow', frame, d.shadow), 0, 180),
                texture: clamp(numAt(node, 'texture', frame, d.texture), 0, 180),
                road: numAt(node,'road',frame,d.road), building: numAt(node,'building',frame,d.building),
                items: items.map(n => ({
                  id: n.id, kind: strOf(n,'kind','olive'), text: strOf(n,'text',''), color: colorOf(n,'color','#427593'),
                  lon: numAt(n,'lon',frame,d.lon), lat: numAt(n,'lat',frame,d.lat),
                  size: numAt(n,'size',frame,100), bearing: numAt(n,'bearing',frame,0), lift: numAt(n,'lift',frame,0),
                  minWidth: numAt(n,'minWidth',frame,100), maxWidth: numAt(n,'maxWidth',frame,100000)
                }))
              }
            }]
          }
          case 'geoMarker':
            warn('地图模型请接入多尺度地图节点')
            return []
          case 'model': {
            const file = strOf(node, 'file', '').trim()
            if (!file) {
              warn(`「${labelOf(node)}」还没选模型文件`)
              return []
            }
            return [
              {
                kind: 'model',
                key: keyOf(`${path}${node.id}`),
                nodeId: node.id,
                instance: false,
                file,
                part: strOf(node, 'part', ''),
                ...objectTransformAt(node, frame),
                material: materialOf(node),
                castShadow: boolOf(node, 'castShadow', MODEL_DEFAULTS.castShadow),
                receiveShadow: boolOf(node, 'receiveShadow', MODEL_DEFAULTS.receiveShadow),
                seq: seq++
              }
            ]
          }
          case 'rig': {
            // 骨骼角色：带骨骼的模型（Blender 导出的 glb，或内置的 builtin:toon-*），动作按时间轴播、脸是画上去的表情贴图（见 rigPose.ts / rig.ts）
            const file = strOf(node, 'file', RIG_DEFAULTS.file).trim() || RIG_DEFAULTS.file
            const rig = rigPoseAt(node, frame, fps)
            const transform = objectTransformAt(node, frame)
            if (rig.travel) {
              transform.position[0] += rig.travel.x
              transform.position[2] += rig.travel.z
            }
            return [
              {
                kind: 'model',
                key: keyOf(`${path}${node.id}`),
                nodeId: node.id,
                instance: false,
                file,
                part: '',
                ...transform,
                material: { ...materialOf(node), color: '#ffffff', maps: {} },
                castShadow: boolOf(node, 'castShadow', true),
                // 避免帽檐的影子遮住手绘表情。
                receiveShadow: boolOf(node, 'receiveShadow', false),
                seq: seq++,
                rig
              }
            ]
          }
          case 'character':
            // 卡通水果角色（橘子 / 苹果 / 草莓）：程序生成的一组模型块，跳、表情、手势按时间算（见 character.ts）
            return [characterAt(node, frame, { key: keyOf(`${path}${node.id}`), fps, seq: () => seq++ })]
          case 'light': {
            const kind = lightKindOf(node)
            const D = LIGHT_DEFAULTS
            return [
              {
                kind: 'light',
                key: keyOf(`${path}${node.id}`),
                nodeId: node.id,
                instance: false,
                light: kind,
                color: colorOf(node, 'color', D.color),
                groundColor: colorOf(node, 'groundColor', D.groundColor),
                intensity: Math.max(0, numAt(node, 'intensity', frame, LIGHT_INTENSITY[kind])),
                range: Math.max(0, numAt(node, 'range', frame, D.range)),
                angle: clamp(numAt(node, 'angle', frame, D.angle), 1, 179),
                blend: clamp01(numAt(node, 'blend', frame, D.blend) / 100),
                width: Math.max(1, numAt(node, 'width', frame, D.width)),
                height: Math.max(1, numAt(node, 'height', frame, D.height)),
                castShadow: boolOf(node, 'castShadow', D.castShadow),
                shadowSoftness: clamp(numAt(node, 'shadowSoftness', frame, D.shadowSoftness), 0, 20),
                position: vec(node, 'position', frame, [0, 0, 0]),
                rotation: vec(node, 'rotation', frame, [0, 0, 0]),
                scale: 1,
                seq: seq++
              }
            ]
          }
          case 'atmosphere': {
            if (!atmospheres.some((item) => item.nodeId === node.id)) atmospheres.push(atmosphereAt(node, frame))
            return []
          }
          case 'studio': {
            if (!studios.some((item) => item.nodeId === node.id)) studios.push(studioAt(node, frame))
            return []
          }
          case 'clouds': {
            if (!cloudLayers.some((item) => item.nodeId === node.id)) cloudLayers.push(cloudAt(node, frame, fps))
            return []
          }
          case 'textSplit':
            return splitPieceOf(node, port, path)
          case 'texture':
            warn(`「${labelOf(node)}」是纹理：接到模型节点左边的纹理口上`)
            return []
          case 'curve':
            warn(`「${labelOf(node)}」是曲线：接到「曲线实例」的曲线口上，沿着它摆东西`)
            return []
          default:
            warn(`「${labelOf(node)}」出的不是 3D 场景（或这一版还不认识「${node.type}」），跳过`)
            return []
        }
      } finally {
        visiting.delete(node.id)
      }
    }

    const root = upstreamWireOf(index, render.id, 'scene')
    const objects = objectsOf(root?.node, '', 0, root?.port)
    // 倒过来 = 节点区里从上往下的顺序：天气大气用最上面那个，云从上往下取前几层
    const atmosphereList = atmospheres.reverse()
    const atmosphere = atmosphereList[0] ?? null
    for (const extra of atmosphereList.slice(1)) {
      const unused = index.nodes.get(extra.nodeId)
      warn(`场景里有好几个天气大气，只用最上面那个（「${unused ? labelOf(unused) : extra.nodeId}」没用上）`)
    }
    const studioList = studios.reverse()
    const studio = studioList[0] ?? null
    for (const extra of studioList.slice(1)) {
      const unused = index.nodes.get(extra.nodeId)
      warn(`场景里有好几个白色影棚，只用最上面那个（「${unused ? labelOf(unused) : extra.nodeId}」没用上）`)
    }
    const cloudList = cloudLayers.reverse()
    if (cloudList.length > CLOUD_LAYERS_MAX) warn(`一个场景最多 ${CLOUD_LAYERS_MAX} 层云，多出来的（排在下面的）没画`)
    const clouds = cloudList.slice(0, CLOUD_LAYERS_MAX)
    return { objects, camera, atmosphere, studio, clouds, render: renderSettingsOf(render, frame), time: frame / fps }
  }

  /**
   * 摄像机跟踪：这一帧的摄像机来自跟踪数据（还没跟踪就是默认摄像机），「设为地面」的对齐套在上面。
   * 景深和摄像机节点同一套参数；对焦距离默认 = 默认摄像机距离（跟踪时参考帧上点的中位深度就缩放到这个距离）。
   */
  const trackedCamera = (node: Scene3dNode): CameraDesc => {
    const data = cameraTrackDataOf(node)
    // 对焦距离的默认值按参考帧的焦距（变焦的跟踪每帧焦距不一样，默认值不跟着跳）
    const refFocal = data ? data.focalMm : DEFAULT_FOCAL_MM
    const dof = boolOf(node, 'dof', CAMERA_TRACK_DEFAULTS.dof)
      ? {
        focus: Math.max(1, numAt(node, 'focusDistance', frame, defaultCameraDistance(size.width, refFocal))),
        fStop: Math.max(0.5, numAt(node, 'fStop', frame, CAMERA_TRACK_DEFAULTS.fStop))
      }
      : null
    if (!data) {
      const named = node.name?.trim()
      warn(`摄像机跟踪${named ? `「${named}」` : ''}还没跟踪（选中它，在属性面板里点「开始跟踪」），先按默认摄像机算`)
      return { ...cameraAt(undefined, frame, size), dof, trackNodeId: node.id }
    }
    // 反转运动：摄像机停在参考帧（第一帧），运动交给跟着物体的变换3D（见 trackedObjectMotion）
    const at = boolOf(node, 'invert', CAMERA_TRACK_DEFAULTS.invert) ? data.start : frame
    const pose = trackedCameraAt(data, at, size.width, decodeTrackAlign(strOf(node, 'align', '')))
    return { mode: 'free', position: pose.position, rotation: pose.rotation, target: null, focalMm: trackFocalAt(data, frame), dof, trackNodeId: node.id }
  }

  /** 反转运动打开着、有跟踪数据：这一帧物体的位置 / 旋转（给「跟着跟踪的物体动」的变换3D）；否则 null */
  const trackedObjectMotion = (node: Scene3dNode): { position: Vec3; rotation: Vec3 } | null => {
    if (!boolOf(node, 'invert', CAMERA_TRACK_DEFAULTS.invert)) return null
    const data = cameraTrackDataOf(node)
    if (!data) return null
    const motion = trackedObjectAt(data, frame, size.width, decodeTrackAlign(strOf(node, 'align', '')))
    return { position: motion.position, rotation: motion.rotation }
  }

  const output = graph.nodes.find((node) => node.type === 'output')
  const root = output ? image(upstreamOf(index, output.id, 'image')) : null
  return { root, inputs, main: mainRender(root), warnings }
}

/** 摄像机跟踪节点的处理选项（平滑、清理点云、用户点）：整段素材一个值，不打关键帧（按第 0 帧读） */
export function trackViewOptionsOf(node: Scene3dNode | undefined): TrackViewOptions {
  const D = CAMERA_TRACK_DEFAULTS
  const smoothing = boolOf(node, 'smooth', D.smooth)
    ? {
      hz: clamp(numAt(node, 'smoothHz', 0, D.smoothHz), 0.1, 60),
      strength: clamp(numAt(node, 'smoothStrength', 0, D.smoothStrength), 0, 10),
      position: boolOf(node, 'smoothPosition', D.smoothPosition),
      rotation: boolOf(node, 'smoothRotation', D.smoothRotation),
      focal: boolOf(node, 'smoothFocal', D.smoothFocal)
    }
    : null
  const clean = boolOf(node, 'cleanPoints', D.cleanPoints)
    ? {
      neighbors: Math.round(clamp(numAt(node, 'cleanNeighbors', 0, D.cleanNeighbors), 2, 128)),
      threshold: clamp(numAt(node, 'cleanThreshold', 0, D.cleanThreshold), 0.1, 10)
    }
    : null
  return { smoothing, clean, userPoints: decodeUserPoints(strOf(node, 'userPoints', '')) }
}

/**
 * 摄像机跟踪节点用的跟踪数据：解出来再按节点参数处理过（平滑摄像机、清理点云、接上用户三角化的点）。
 * 还没跟踪返回 null。预览、导出、3D 视口、属性面板、点云右键都从这里拿，同一份参数永远同一个结果
 */
export function cameraTrackDataOf(node: Scene3dNode | undefined): CameraTrackSolve | null {
  const data = decodeCameraTrack(strOf(node, 'solve', ''))
  return data ? prepareCameraTrack(data, trackViewOptionsOf(node)) : null
}

/** 从一张图往上找第一个渲染3D：2D 合并先找前景、再找背景，图层从图层 1 往下，模糊 / 调色往上穿（和 scene3dGraph 的 mainChain 同一个顺序） */
function mainRender(op: ImageOp | null): Render3dOp | null {
  if (!op) return null
  if (op.kind === 'render3d') return op
  if (op.kind === 'merge2d') return mainRender(op.top) ?? mainRender(op.base)
  if (op.kind === 'layers2d') {
    // 图层 1 开始往下找（关着显示的层也算：视口照样显示它的场景）
    for (const layer of op.layers) {
      const hit = mainRender(layer.image)
      if (hit) return hit
    }
    return null
  }
  if (op.kind === 'blur' || op.kind === 'color' || op.kind === 'key' || op.kind === 'mask' || op.kind === 'matte') return mainRender(op.source)
  if (op.kind === 'planar') return mainRender(op.footage) ?? mainRender(op.pin)
  return null
}

/** 这张图用到的逐帧遮罩文件（AI 抠像 / 自定义抠像）：引擎先读进来，导出等读完再画 */
export function rotoFilesOf(op: ImageOp | null, out = new Set<string>()): Set<string> {
  if (!op) return out
  switch (op.kind) {
    case 'matte':
      if (op.roto) out.add(op.roto.f)
      return rotoFilesOf(op.source, out)
    case 'planar':
      rotoFilesOf(op.footage, out)
      return rotoFilesOf(op.pin, out)
    case 'merge2d':
      rotoFilesOf(op.top, out)
      return rotoFilesOf(op.base, out)
    case 'layers2d':
      for (const layer of op.layers) rotoFilesOf(layer.image, out)
      return out
    case 'blur':
    case 'color':
    case 'key':
      return rotoFilesOf(op.source, out)
    case 'mask':
      rotoFilesOf(op.source, out)
      return rotoFilesOf(op.matte, out)
    case 'render3d':
      for (const plane of flattenPlanes(op.scene.objects)) rotoFilesOf(plane.image, out)
      for (const source of textureImagesOf(op.scene.objects)) rotoFilesOf(source, out)
      return out
    default:
      return out
  }
}

/** 平面上这张图算哪个节点的：遮罩算做遮罩的那个节点（平面分割切出来的块算分割节点），别的就是出图的节点 */
export function imageOwnerOf(op: ImageOp): string {
  return op.kind === 'mask' ? op.owner : op.nodeId
}

// ── 给渲染和视口用的小工具 ──

const IDENTITY4: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** 一层组 / 一块模型自己的变换 → 4×4（列主序）：和渲染的 setModelTransform、setObjectTransform 一样（缩放最小 0.0001） */
export function objectMatrix(t: { position: Vec3; rotation: Vec3; scale: number; scale3?: Vec3 }): Mat4 {
  const R = eulerYXZMatrix(t.rotation)
  const s3 = t.scale3 ?? [1, 1, 1]
  const sx = Math.max(1e-4, t.scale * s3[0])
  const sy = Math.max(1e-4, t.scale * s3[1])
  const sz = Math.max(1e-4, t.scale * s3[2])
  return [
    (R[0] as number) * sx, (R[3] as number) * sx, (R[6] as number) * sx, 0,
    (R[1] as number) * sy, (R[4] as number) * sy, (R[7] as number) * sy, 0,
    (R[2] as number) * sz, (R[5] as number) * sz, (R[8] as number) * sz, 0,
    t.position[0], t.position[1], t.position[2], 1
  ]
}

/** 包裹的目标里的模型块（组一层层套上去；平面、灯光不算） */
function wrapTargetsOf(objects: readonly SceneObject[], parent: Mat4, out: WrapTarget[]): WrapTarget[] {
  for (const object of objects) {
    if (object.kind === 'group') wrapTargetsOf(object.children, mulMat4(parent, objectMatrix(object)), out)
    else if (object.kind === 'model') out.push({ file: object.file, part: object.part, matrix: mulMat4(parent, objectMatrix(object)) })
  }
  return out
}

/** 场景里的全部平面（按树的先后） */
export function flattenPlanes(objects: readonly SceneObject[], out: PlaneDesc[] = []): PlaneDesc[] {
  for (const object of objects) {
    if (object.kind === 'plane') out.push(object)
    else if (object.kind === 'group') flattenPlanes(object.children, out)
  }
  return out
}

/** 场景里的全部模型块（按树的先后） */
export function flattenModels(objects: readonly SceneObject[], out: ModelDesc[] = []): ModelDesc[] {
  for (const object of objects) {
    if (object.kind === 'model') out.push(object)
    else if (object.kind === 'group') flattenModels(object.children, out)
  }
  return out
}

/** 模型的贴图里用到的节点图画面（纹理节点接了「画面」口）：合成那边要先画好这些图 */
export function textureImagesOf(objects: readonly SceneObject[]): ImageOp[] {
  const out: ImageOp[] = []
  for (const model of flattenModels(objects)) {
    for (const map of Object.values(model.material.maps)) if (map?.source.kind === 'image') out.push(map.source.image)
  }
  return out
}

/** 场景用到的模型文件、图片文件（引擎先把它们读进来；导出时等读完再画） */
export function sceneFilesOf(desc: SceneDesc): { models: string[]; images: string[]; embedded: Array<{ file: string; index: number }>; rigs: string[] } {
  const models = new Set<string>()
  const images = new Set<string>()
  const rigs = new Set<string>()
  const embedded = new Map<string, { file: string; index: number }>()
  // 包裹吸附的目标模型只当形状、不出画面，照样要先读进来（导出时没读完就包不上）
  for (const plane of flattenPlanes(desc.objects)) for (const target of plane.wrap?.targets ?? []) models.add(target.file)
  for (const model of flattenModels(desc.objects)) {
    if (model.atlas) continue
    if (model.rig) {
      // 骨骼角色另外读（保留骨骼和动画，不拆成静止的部件）
      rigs.add(model.file)
      continue
    }
    models.add(model.file)
    for (const map of Object.values(model.material.maps)) {
      if (!map) continue
      if (map.source.kind === 'file') images.add(map.source.path)
      else if (map.source.kind === 'embedded') {
        models.add(map.source.file)
        embedded.set(`${map.source.file}#${map.source.index}`, { file: map.source.file, index: map.source.index })
      }
    }
  }
  return { models: [...models], images: [...images], embedded: [...embedded.values()], rigs: [...rigs] }
}

/** 视口里能拿操纵器拖的那个对象：平面节点的平面、变换3D / 复制器 / 空物体的那一层、模型、灯光（同一个节点出现几次取第一次） */
export function editableObject(objects: readonly SceneObject[], nodeId: string): SceneObject | null {
  for (const object of objects) {
    if (object.nodeId === nodeId) {
      if ((object.kind === 'plane' || object.kind === 'model' || object.kind === 'light') && !object.instance) return object
      if (object.kind === 'group' && object.role !== 'instance') return object
    }
    if (object.kind === 'group') {
      const hit = editableObject(object.children, nodeId)
      if (hit) return hit
    }
  }
  return null
}

/** 投影贴图比卡片每边多出多少像素（高斯模糊的尾巴约 2.5 倍半径） */
export function shadowPad(blur: number): number {
  return Math.ceil(Math.max(0, blur) * 2.5 + 2)
}

/** 投影贴图按多少比例缩小了画（越糊越小，省得每帧模糊一张整幅大图） */
export function shadowScale(blur: number): number {
  return Math.min(0.5, Math.max(0.125, 8 / Math.max(1, blur)))
}

/** 投影贴图的键：同一张图、同样的圆角和柔和度共用一张（复制器的实例常常就是这样） */
export function shadowKeyOf(plane: PlaneDesc): string | null {
  if (!plane.shadow) return null
  return `${plane.image.nodeId}|${Math.round(plane.radius * 100) / 100}|${Math.round(plane.shadow.blur * 100) / 100}`
}
