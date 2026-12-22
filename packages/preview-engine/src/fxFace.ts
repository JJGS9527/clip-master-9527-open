/**
 * 人脸分类（effects.ts 的 'face'）：美颜、搞怪变形、美妆。都靠逐帧 478 个五官点（faceMeshes.ts）：
 * 效果一上时间线就在后台识别（主进程推理线程，见 apps/desktop/src/main/faceMesh），
 * 结果存工程缓存，参数 mesh 记引用；预览和导出都按当帧素材时间取点。
 *
 * - 变形：一串「局部图元」，逐像素逆向映射（输出像素 → 去源画面哪里取）：
 *   缩放（椭圆区域里放大 / 缩小：眼睛、嘴、鼻子、整个头、整张脸）和推移（把一块往某个方向推：瘦脸、下巴、
 *   嘴角、眉毛、斗鸡眼）。衰减用 (1 − d²)² 或平台 + smoothstep，区域边上一阶连续，看不出接缝；
 *   缩放系数夹在 (−0.95, 0.9)（平台缩放 ±0.6 以内）、推移量不超过半径的 0.45，映射单调，画面不会折叠。
 *   嘴的变形范围按当帧的嘴宽、嘴高定，所以嘴张开时整块嘴跟着撑大（跟着说话动）。
 * - 调色：磨皮（保边的双边滤波，24 个采样点）、美白（对数曲线提亮）、红润、去黑眼圈（提眼下的暗部）、白牙。
 *   只作用在「皮肤遮罩」里：脸轮廓里挖掉眼睛 / 眉毛 / 嘴唇，再乘一个肤色判断（YCbCr），刘海、眼镜框不会被磨糊。
 * - 美妆：口红（保留唇纹明暗，换颜色）、腮红 / 眼影（正片叠底着色）、修容（两颊到下颌压暗）、
 *   高光（鼻梁 / 额头 / 下巴提亮）、亮眼（眼睛里提亮加对比）。每一种一块区域，按五官点画、羽化。
 *
 * 同一份「方案」（facePlan：图元 + 遮罩栅格 + 强度）给两条路用：GL（gl/glFace.ts，片元着色器）和
 * Canvas2D（applyFaceBox，逐像素阶段）。两边公式逐式一致，取样都是双线性（变形用最近邻会有锯齿，美颜受不了）。
 */
import { numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { faceMeshFor, type FaceMeshItem, type FaceMeshSample } from './faceMeshes'
import { lowerSample, FACE_H, FACE_W } from './lowerRig'
import { LIVE_LIP_ID, LIVE_LIP_PARAMS, lipPixel, lipPlan } from './fxLiveLips'

export type FaceEffectDef = { id: string; name: string; category: 'face'; durationFrames: number; params: MotionParamDef[] }

// ── 参数 ──────────────────────────────────────────────────────────────

type Group = MotionParamDef['group']
const R = (key: string, label: string, group: Group, min: number, max: number, step: number, def: number): MotionParamDef => ({
  key,
  label,
  type: 'range',
  group,
  min,
  max,
  step,
  default: def
})
const C = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'makeup', default: def })
/** 五官点的引用（识别完写进来，面板不显示） */
const MESH: MotionParamDef = { key: 'mesh', label: '五官点（自动识别生成）', type: 'text', group: 'text', default: '', hidden: true }

type Skin = { smooth: number; white: number; rosy: number; eyebag: number; teeth: number }
type BeautyShape = { slim: number; eye: number; noseSlim: number; chin: number; mouth: number; smile: number }
type FunShape = {
  eye: number
  eyeH: number
  cross: number
  brow: number
  mouthW: number
  mouthH: number
  smile: number
  tilt: number
  nose: number
  slim: number
  faceW: number
  faceH: number
  chin: number
  head: number
}
type Makeup = {
  lip: number
  lipColor: string
  blush: number
  blushColor: string
  shadow: number
  shadowColor: string
  contour: number
  highlight: number
  bright: number
}

const skinParams = (d: Skin): MotionParamDef[] => [
  R('smooth', '磨皮', 'skin', 0, 1, 0.01, d.smooth),
  R('white', '美白', 'skin', 0, 1, 0.01, d.white),
  R('rosy', '红润', 'skin', 0, 1, 0.01, d.rosy),
  R('eyebag', '去黑眼圈', 'skin', 0, 1, 0.01, d.eyebag),
  R('teeth', '白牙（张嘴时）', 'skin', 0, 1, 0.01, d.teeth)
]

const beautyShape = (d: BeautyShape): MotionParamDef[] => [
  R('slim', '瘦脸', 'shape', 0, 1, 0.01, d.slim),
  R('eye', '大眼', 'shape', 0, 1, 0.01, d.eye),
  R('noseSlim', '瘦鼻', 'shape', 0, 1, 0.01, d.noseSlim),
  R('chin', '下巴（短 ← → 长）', 'shape', -1, 1, 0.01, d.chin),
  R('mouth', '嘴型（小 ← → 大）', 'shape', -1, 1, 0.01, d.mouth),
  R('smile', '微笑唇（嘴角上扬）', 'shape', 0, 1, 0.01, d.smile)
]

/** 搞怪变形的滑块：前 7 个每款都有，后面的只在这一款用到时才露出来（不然一屏十几个滑块） */
const FUN_BASE: Array<[keyof FunShape, string, number]> = [
  ['eye', '眼睛（小 ← → 大）', -1],
  ['mouthW', '嘴宽（窄 ← → 宽）', -1],
  ['mouthH', '嘴高（扁 ← → 高）', -1],
  ['nose', '鼻子（小 ← → 大）', -1],
  ['slim', '下颌（宽 ← → 尖）', -1],
  ['chin', '下巴（短 ← → 长）', -1],
  ['head', '头（小 ← → 大）', -1]
]
const FUN_EXTRA: Array<[keyof FunShape, string, number]> = [
  ['eyeH', '眼睛高度（眯 ← → 睁）', -1],
  ['cross', '斗鸡眼', 0],
  ['brow', '眉毛（压低 ← → 上挑）', -1],
  ['smile', '嘴角（下垂 ← → 上扬）', -1],
  ['tilt', '歪嘴（左高 ← → 右高）', -1],
  ['faceW', '脸宽（窄 ← → 宽）', -1],
  ['faceH', '脸长（短 ← → 长）', -1]
]

const funShape = (d: Partial<FunShape>): MotionParamDef[] => [
  ...FUN_BASE.map(([key, label, min]) => R(key, label, 'shape', min, 1, 0.01, d[key] ?? 0)),
  ...FUN_EXTRA.filter(([key]) => d[key] !== undefined).map(([key, label, min]) => R(key, label, 'shape', min, 1, 0.01, d[key] ?? 0))
]

const makeupParams = (d: Partial<Makeup>): MotionParamDef[] => {
  const out: MotionParamDef[] = []
  if (d.lip !== undefined) out.push(R('lip', '口红', 'makeup', 0, 1, 0.01, d.lip), C('lipColor', '口红颜色', d.lipColor ?? '#C8233F'))
  if (d.blush !== undefined) out.push(R('blush', '腮红', 'makeup', 0, 1, 0.01, d.blush), C('blushColor', '腮红颜色', d.blushColor ?? '#FF6F8A'))
  if (d.shadow !== undefined) out.push(R('shadow', '眼影', 'makeup', 0, 1, 0.01, d.shadow), C('shadowColor', '眼影颜色', d.shadowColor ?? '#A8577A'))
  if (d.contour !== undefined) out.push(R('contour', '修容（两颊到下颌压暗）', 'makeup', 0, 1, 0.01, d.contour))
  if (d.highlight !== undefined) out.push(R('highlight', '高光（鼻梁 / 额头 / 下巴）', 'makeup', 0, 1, 0.01, d.highlight))
  if (d.bright !== undefined) out.push(R('bright', '亮眼', 'makeup', 0, 1, 0.01, d.bright))
  return out
}

const beauty = (id: string, name: string, skin: Skin, shape: BeautyShape): FaceEffectDef => ({
  id,
  name,
  category: 'face',
  durationFrames: 150,
  params: [...skinParams(skin), ...beautyShape(shape), MESH]
})

const fun = (id: string, name: string, shape: Partial<FunShape>): FaceEffectDef => ({
  id,
  name,
  category: 'face',
  durationFrames: 150,
  params: [...funShape(shape), MESH]
})

const makeup = (id: string, name: string, d: Partial<Makeup>): FaceEffectDef => ({
  id,
  name,
  category: 'face',
  durationFrames: 150,
  params: [...makeupParams(d), MESH]
})

export const FACE_EFFECT_ASSETS: FaceEffectDef[] = [
  { id: LIVE_LIP_ID, name: '实时口型（声音驱动对口型）', category: 'face', durationFrames: 150, params: [...LIVE_LIP_PARAMS, MESH] },
  // ── 美颜 ──
  beauty(
    'fx-face-beauty',
    '美颜（磨皮 / 美白 / 瘦脸 / 大眼）',
    { smooth: 0.5, white: 0.3, rosy: 0.15, eyebag: 0.3, teeth: 0.3 },
    { slim: 0.3, eye: 0.25, noseSlim: 0.2, chin: 0, mouth: 0, smile: 0 }
  ),
  beauty(
    'fx-face-beauty-pro',
    '精致美颜（更强一档）',
    { smooth: 0.75, white: 0.45, rosy: 0.25, eyebag: 0.5, teeth: 0.5 },
    { slim: 0.5, eye: 0.45, noseSlim: 0.4, chin: 0.15, mouth: -0.1, smile: 0.2 }
  ),
  // ── 美妆 ──
  makeup('fx-face-makeup', '日常妆（口红 + 腮红 + 眼影 + 修容 + 高光 + 亮眼）', {
    lip: 0.5,
    blush: 0.45,
    shadow: 0.4,
    contour: 0.4,
    highlight: 0.4,
    bright: 0.35
  }),
  makeup('fx-face-lipstick', '口红', { lip: 0.7 }),
  makeup('fx-face-blush', '腮红', { blush: 0.6 }),
  makeup('fx-face-eyeshadow', '眼影', { shadow: 0.6 }),
  makeup('fx-face-contour', '修容', { contour: 0.6 }),
  makeup('fx-face-highlight', '高光（鼻梁 / 额头 / 下巴）', { highlight: 0.6 }),
  makeup('fx-face-brighteye', '亮眼', { bright: 0.6 }),
  // ── 搞怪变形 ──
  // 「大眼大嘴」照参考成片 v004 那组的夸张程度：眼睛约 1.6 倍、嘴横向撑开约 1.6 倍，嘴跟着说话张合
  fun('fx-face-bigeye-mouth', '大眼大嘴（嘴跟着说话张合）', { eye: 0.9, mouthW: 0.95, mouthH: 0.55 }),
  fun('fx-face-bigeye', '大眼萌', { eye: 0.6, mouthW: -0.15, mouthH: -0.15, nose: -0.2, slim: 0.35, chin: -0.25 }),
  fun('fx-face-bigmouth', '大嘴怪', { mouthW: 1, mouthH: 0.85 }),
  fun('fx-face-bighead', '大头', { head: 0.7 }),
  fun('fx-face-smallhead', '小头', { head: -0.6 }),
  fun('fx-face-alien', '外星人', { eye: 1, mouthW: -0.5, mouthH: -0.4, nose: -0.45, slim: 0.9, chin: 0.6, head: 0.3 }),
  fun('fx-face-tiny', '小五官', { eye: -0.55, mouthW: -0.6, mouthH: -0.5, nose: -0.5 }),
  fun('fx-face-chubby', '嘟嘟脸', { slim: -0.8, chin: -0.3, eye: 0.2 }),
  fun('fx-face-vface', 'V 脸', { slim: 0.9, chin: 0.45, faceW: -0.1 }),
  fun('fx-face-longface', '长脸', { faceH: 0.6, chin: 0.3 }),
  fun('fx-face-wideface', '宽脸', { faceW: 0.6, slim: -0.4 }),
  fun('fx-face-bignose', '大鼻子', { nose: 0.9 }),
  fun('fx-face-squint', '眯眯眼', { eyeH: -0.85, eye: -0.1 }),
  fun('fx-face-crosseye', '斗鸡眼', { cross: 1, eye: 0.2 }),
  fun('fx-face-smile', '嘴角上扬', { smile: 0.9, mouthW: 0.1 }),
  fun('fx-face-crooked', '歪嘴', { tilt: 0.9 }),
  fun('fx-face-browup', '眉毛上挑', { brow: 0.9 }),
  fun('fx-face-mirror-tall', '哈哈镜·拉长', { faceH: 0.9, faceW: -0.5 }),
  fun('fx-face-mirror-flat', '哈哈镜·压扁', { faceH: -0.6, faceW: 0.8 })
]

export const FACE_IDS: ReadonlySet<string> = new Set(FACE_EFFECT_ASSETS.map((item) => item.id))

// ── 五官点的下标（MediaPipe Face Mesh） ─────────────────────────────────

/** 脸轮廓，从额头正中顺时针一圈 */
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
const LIPS_OUT = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]
const LIPS_IN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
/** 人物自己的右眼（画面左边）/ 左眼 */
const EYE_R = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246]
const EYE_L = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398]
/** 下眼睑（外眼角 → 内眼角 / 内 → 外） */
const LID_R = [33, 7, 163, 144, 145, 153, 154, 155, 133]
const LID_L = [362, 382, 381, 380, 374, 373, 390, 249, 263]
/** 上眼睑（外眼角 → 内眼角） */
const UPPER_R = [33, 246, 161, 160, 159, 158, 157, 173, 133]
const UPPER_L = [263, 466, 388, 387, 386, 385, 384, 398, 362]
const BROW_R = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46]
const BROW_L = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]
/** 眉毛下沿（内 → 外） */
const BROW_LOW_R = [55, 65, 52, 53, 46]
const BROW_LOW_L = [285, 295, 282, 283, 276]
/** 鼻梁（两眼中间 → 鼻尖） */
const NOSE_BRIDGE = [168, 6, 197, 195, 5, 4]
/** 修容：脸两侧从颧骨到下颌（外轮廓上的点） */
const CONTOUR_R = [234, 93, 132, 58, 172]
const CONTOUR_L = [454, 323, 361, 288, 397]
/** 瘦脸往里推的点（脸颊下半到下颌）和各自的分量：下颌推得多、颧骨推得少，推出 V 脸 */
const SLIM_POINTS: Array<[number, number]> = [
  [93, 0.45],
  [58, 1],
  [172, 1],
  [136, 0.8],
  [323, 0.45],
  [288, 1],
  [397, 1],
  [365, 0.8]
]

// ── 方案 ──────────────────────────────────────────────────────────────

/**
 * 一个局部变形图元（box 像素，逆向映射）。
 * kind 0 = 缩放（kx / ky，正 = 放大，衰减 (1 − d²)²，中心放得最多）；
 * kind 1 = 推移（vx / vy）；
 * kind 2 = 平台缩放（d < d0 的范围里整块等比放大，d0 到 1 之间 smoothstep 过渡）—— 大头要整个头一样大，
 *          用 kind 0 的话脸中间放得多、头发边上几乎不动，看着像鱼眼。
 * 三种都满足「缩放系数在范围内时映射单调」：衰减函数不增、不超过 1，所以不会折叠
 * （平台缩放缩小时过渡段陡，系数要在 −0.6 以内）。
 */
export type FacePrim = {
  kind: 0 | 1 | 2
  cx: number
  cy: number
  rx: number
  ry: number
  /** 椭圆的朝向：u 轴 = (cs, sn)（脸的左右方向），v 轴 = (−sn, cs)（脸的上下方向） */
  cs: number
  sn: number
  kx: number
  ky: number
  vx: number
  vy: number
  /** kind 2 的平台半径（0–1，相对椭圆半径） */
  d0: number
}

/**
 * 遮罩栅格：box 像素里同一块矩形上的三张 RGBA（不透明，A 恒为 255；用不到的那张为 null）：
 * - skin：R 皮肤、G 牙齿、B 眼下；
 * - paint：R 嘴唇、G 腮红、B 眼影；
 * - light：R 修容、G 高光、B 眼睛（亮眼）。
 */
export type FaceMask = {
  x: number
  y: number
  w: number
  h: number
  mw: number
  mh: number
  skin: Uint8ClampedArray | null
  paint: Uint8ClampedArray | null
  light: Uint8ClampedArray | null
}

export type Rgb = [number, number, number]

export type FacePlan = {
  prims: FacePrim[]
  /** 可能改到的像素范围（box 像素，含两端），Canvas2D 只扫这一块 */
  x0: number
  y0: number
  x1: number
  y1: number
  /** 调色强度（已乘这一帧的把握 weight）；sigma 是磨皮的颜色容差 */
  smooth: number
  sigma: number
  white: number
  rosy: number
  teeth: number
  eyebag: number
  /** 美妆强度（已乘 weight）和颜色（0–1） */
  lip: number
  lipColor: Rgb
  blush: number
  blushColor: Rgb
  shadow: number
  shadowColor: Rgb
  contour: number
  highlight: number
  bright: number
  /** 磨皮的 24 个采样偏移（box 像素，x0, y0, x1, y1, …） */
  taps: Float32Array
  /**
   * 磨皮只做到眉毛往上一点：[眉峰中点 x, y, 下方向 / 脸高 x, y]。
   * 额头那块常常盖着刘海（还常是染过的浅色，肤色判断分不开），磨了头发就糊成一片；
   * 美白、红润不受它管（整张脸要一个颜色，不然额头和脸颊之间看得出一条边）。
   */
  brow: [number, number, number, number]
  mask: FaceMask | null
}

export const FACE_MAX_PRIMS = 24
export const FACE_TAPS = 24

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

function hexRgb(raw: string, fallback: Rgb): Rgb {
  const s = raw.trim().replace('#', '')
  const full = s.length === 3 ? s.split('').map((ch) => ch + ch).join('') : s
  const v = Number.parseInt(full.slice(0, 6), 16)
  if (full.length < 6 || !Number.isFinite(v)) return fallback
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]
}

/**
 * 五官点 + 参数 → 这一帧的方案（box 像素）。点太少 / 脸太小 / 这一帧没找到脸返回 null（原样不动）。
 * flipX / flipY：画面被镜像过（Canvas2D 逐像素阶段之前的 fx-flipview）；GL 那条路不会有镜像。
 */
export function facePlan(sample: FaceMeshSample, values: MotionValues, W: number, H: number, flipX = false, flipY = false): FacePlan | null {
  const weight = clamp(sample.weight, 0, 1)
  if (weight < 0.01 || sample.pts.length < 478 * 2 || W < 4 || H < 4) return null
  const src = sample.pts
  const xy = new Float64Array(478 * 2)
  for (let i = 0; i < 478; i += 1) {
    const u = flipX ? 1 - src[i * 2] : src[i * 2]
    const v = flipY ? 1 - src[i * 2 + 1] : src[i * 2 + 1]
    // 归一化坐标 → 像素下标坐标（像素 i 覆盖 [i, i+1)，中心在 i + 0.5）
    xy[i * 2] = u * W - 0.5
    xy[i * 2 + 1] = v * H - 0.5
  }
  const X = (i: number): number => xy[i * 2]
  const Y = (i: number): number => xy[i * 2 + 1]
  const dist = (a: number, b: number): number => Math.hypot(X(a) - X(b), Y(a) - Y(b))
  const faceW = dist(234, 454)
  const faceH = dist(10, 152)
  if (!(faceW > 8) || !(faceH > 8)) return null
  // 脸的上下方向：两眼外角中点 → 下巴；左右方向和它垂直（镜像过的画面也对）
  const emx = (X(33) + X(263)) / 2
  const emy = (Y(33) + Y(263)) / 2
  let dx = X(152) - emx
  let dy = Y(152) - emy
  const dl = Math.hypot(dx, dy)
  if (dl < 1e-6) {
    dx = 0
    dy = 1
  } else {
    dx /= dl
    dy /= dl
  }
  const cs = dy
  const sn = -dx

  const prims: FacePrim[] = []
  const scale = (cx: number, cy: number, rx: number, ry: number, kx: number, ky: number, d0 = -1): void => {
    if (Math.abs(kx) < 1e-4 && Math.abs(ky) < 1e-4) return
    if (!(rx > 0.5) || !(ry > 0.5)) return
    const lo = d0 >= 0 ? -0.6 : -0.95
    prims.push({
      kind: d0 >= 0 ? 2 : 0,
      cx,
      cy,
      rx,
      ry,
      cs,
      sn,
      kx: clamp(kx * weight, lo, 0.9),
      ky: clamp(ky * weight, lo, 0.9),
      vx: 0,
      vy: 0,
      d0: clamp(d0, 0, 0.95)
    })
  }
  /** 强度曲线：小的时候细（美颜的默认值在 0.25 上下），推到头时够夸张（搞怪变形），中间连续 */
  const curve = (v: number): number => v * (0.5 + 0.5 * Math.abs(v))
  /** 强度过了 from 之后，变形范围跟着放大到 1 + grow 倍（夸张的大眼、大嘴要更大的范围才撑得开） */
  const reach = (v: number, from: number, grow: number): number => 1 + grow * clamp((Math.abs(v) - from) / (1 - from), 0, 1)
  const push = (cx: number, cy: number, r: number, vx: number, vy: number): void => {
    let ax = vx * weight
    let ay = vy * weight
    const len = Math.hypot(ax, ay)
    if (len < 0.05 || !(r > 0.5)) return
    const cap = 0.45 * r
    if (len > cap) {
      ax *= cap / len
      ay *= cap / len
    }
    prims.push({ kind: 1, cx, cy, rx: r, ry: r, cs: 1, sn: 0, kx: 0, ky: 0, vx: ax, vy: ay, d0: 0 })
  }
  const num = (key: string): number => {
    const v = numParam(values, key, 0)
    return Number.isFinite(v) ? v : 0
  }

  // 1. 头：整个头（连头发）等比放大 / 缩小，脖子、肩膀在外圈被压一压 / 拉一拉。
  //    逆向映射按顺序套，先套它 = 正向最后做（五官先变、再整体放大）
  const head = clamp(num('head'), -1, 1)
  if (Math.abs(head) > 0.001) {
    const cx = (X(10) + X(152)) / 2 - dx * 0.17 * faceH
    const cy = (Y(10) + Y(152)) / 2 - dy * 0.17 * faceH
    const k = head > 0 ? head * 0.55 : head * 0.6
    scale(cx, cy, 1.5 * faceW, 1.3 * faceH, k, k, 0.45)
  }
  // 2. 脸宽 / 脸长（哈哈镜）：整张脸（连头发）横向 / 竖向拉伸
  const faceWk = clamp(num('faceW'), -1, 1)
  const faceHk = clamp(num('faceH'), -1, 1)
  if (Math.abs(faceWk) > 0.001 || Math.abs(faceHk) > 0.001) {
    const cx = (X(10) + X(152)) / 2 - dx * 0.08 * faceH
    const cy = (Y(10) + Y(152)) / 2 - dy * 0.08 * faceH
    scale(cx, cy, 1.25 * faceW, 1.15 * faceH, faceWk * 0.5, faceHk * 0.5, 0.35)
  }
  // 3. 瘦脸 / 嘟嘟脸：脸颊下半到下颌的点往中线推（中线 = 过两眼中间、沿上下方向）
  const slim = clamp(num('slim'), -1, 1)
  if (Math.abs(slim) > 0.001) {
    const lx = X(168)
    const ly = Y(168)
    for (const [idx, part] of SLIM_POINTS) {
      const px = X(idx)
      const py = Y(idx)
      const along = (px - lx) * dx + (py - ly) * dy
      const tx = lx + dx * along
      const ty = ly + dy * along
      push(px, py, 0.3 * faceW, (tx - px) * slim * 0.16 * part, (ty - py) * slim * 0.16 * part)
    }
  }
  // 4. 下巴：下巴尖沿上下方向推（正 = 拉长）
  const chin = clamp(num('chin'), -1, 1)
  if (Math.abs(chin) > 0.001) push(X(152), Y(152), 0.34 * faceW, dx * chin * 0.075 * faceH, dy * chin * 0.075 * faceH)
  // 5. 鼻子：瘦鼻（美颜，横向收窄为主）和鼻子大小（变形，等比）
  const nose = clamp(num('nose'), -1, 1)
  const noseSlim = clamp(num('noseSlim'), 0, 1)
  const nkx = nose * 0.5 - noseSlim * 0.38
  const nky = nose * 0.5 - noseSlim * 0.1
  if (Math.abs(nkx) > 0.001 || Math.abs(nky) > 0.001) {
    const wingX = (X(129) + X(358)) / 2
    const wingY = (Y(129) + Y(358)) / 2
    scale((X(1) + wingX) / 2, (Y(1) + wingY) / 2, 0.85 * dist(129, 358), 0.6 * dist(168, 2), nkx, nky)
  }
  // 6. 嘴：范围按当帧的嘴宽 / 嘴高定 —— 嘴张开时竖向范围跟着变大，整块嘴撑大还跟着说话动。
  //    推到头时嘴宽约 1.7 倍（参考成片里那种「大嘴」：横向撑得比竖向多）
  const mouth = clamp(num('mouth'), -1, 1)
  const mouthW = clamp(num('mouthW'), -1, 1)
  const mouthH = clamp(num('mouthH'), -1, 1)
  const mkx = 0.75 * curve(mouthW) + mouth * 0.35
  const mky = 0.75 * curve(mouthH) + mouth * 0.35
  const mwPx = dist(61, 291)
  const mcx = (X(61) + X(291)) / 2
  const mcy = (Y(61) + Y(291)) / 2
  if (Math.abs(mkx) > 0.001 || Math.abs(mky) > 0.001) {
    const mh = dist(0, 17)
    const rx = 0.95 * mwPx * reach(mouthW, 0.3, 0.8)
    const ry = Math.max(1.1 * mh, 0.5 * rx) * reach(mouthH, 0.3, 0.3)
    scale((X(61) + X(291) + X(0) + X(17)) / 4, (Y(61) + Y(291) + Y(0) + Y(17)) / 4, rx, ry, mkx, mky)
  }
  // 7. 嘴角：上扬 / 下垂（smile）、歪嘴（tilt：一边往上、一边往下）。上扬时嘴角顺带往外拉一点，笑得开
  const smile = clamp(num('smile'), -1, 1)
  const tilt = clamp(num('tilt'), -1, 1)
  if (Math.abs(smile) > 0.001 || Math.abs(tilt) > 0.001) {
    for (const [idx, side] of [
      [61, 1],
      [291, -1]
    ]) {
      const amt = smile + tilt * side
      let ox = X(idx) - mcx
      let oy = Y(idx) - mcy
      const ol = Math.hypot(ox, oy) || 1
      ox /= ol
      oy /= ol
      const out = Math.max(0, smile) * 0.03 * mwPx
      push(X(idx), Y(idx), 0.5 * mwPx, -dx * amt * 0.13 * mwPx + ox * out, -dy * amt * 0.13 * mwPx + oy * out)
    }
  }
  // 8. 眼睛：大小（eye）和高度（eyeH：负 = 眯眼）。中心取两眼角中点、往虹膜偏三成
  //    （只按虹膜的话，眼珠一转放大区域就跟着晃）。美颜默认 0.25 时中心放大约 1.1 倍；推到头时眼睛约 1.6 倍
  const eye = clamp(num('eye'), -1, 1)
  const eyeH = clamp(num('eyeH'), -1, 1)
  if (Math.abs(eye) > 0.001 || Math.abs(eyeH) > 0.001) {
    const ek = 0.7 * curve(eye)
    const eky = ek + 0.6 * curve(eyeH)
    const rf = reach(eye, 0.4, 0.6)
    for (const [a, b, iris] of [
      [33, 133, 468],
      [362, 263, 473]
    ]) {
      const ew = dist(a, b)
      const cx = (X(a) + X(b)) / 2
      const cy = (Y(a) + Y(b)) / 2
      scale(cx + (X(iris) - cx) * 0.3, cy + (Y(iris) - cy) * 0.3, 1.0 * ew * rf, 0.85 * ew * rf, ek, eky)
    }
  }
  // 9. 斗鸡眼：眼珠往内眼角推
  const cross = clamp(num('cross'), 0, 1)
  if (cross > 0.001) {
    for (const [iris, inner, a, b] of [
      [468, 133, 33, 133],
      [473, 362, 362, 263]
    ]) {
      const ew = dist(a, b)
      push(X(iris), Y(iris), 0.42 * ew, (X(inner) - X(iris)) * cross * 0.45, (Y(inner) - Y(iris)) * cross * 0.45)
    }
  }
  // 10. 眉毛：上挑（正）/ 压低（负），中心偏眉尾（挑的是眉峰到眉尾那段）
  const brow = clamp(num('brow'), -1, 1)
  if (Math.abs(brow) > 0.001) {
    for (const [mid, outer, a, b] of [
      [105, 70, 33, 133],
      [334, 300, 362, 263]
    ]) {
      const ew = dist(a, b)
      const cx = X(mid) + (X(outer) - X(mid)) * 0.35
      const cy = Y(mid) + (Y(outer) - Y(mid)) * 0.35
      push(cx, cy, 0.8 * ew, -dx * brow * 0.22 * ew, -dy * brow * 0.22 * ew)
    }
  }
  prims.length = Math.min(prims.length, FACE_MAX_PRIMS)

  // 调色 / 美妆
  const smoothRaw = clamp(num('smooth'), 0, 1)
  const smooth = smoothRaw * weight
  const white = clamp(num('white'), 0, 1) * weight
  const rosy = clamp(num('rosy'), 0, 1) * weight
  const teeth = clamp(num('teeth'), 0, 1) * weight
  const eyebag = clamp(num('eyebag'), 0, 1) * weight
  const lip = clamp(num('lip'), 0, 1) * weight
  const blush = clamp(num('blush'), 0, 1) * weight
  const shadow = clamp(num('shadow'), 0, 1) * weight
  const contour = clamp(num('contour'), 0, 1) * weight
  const highlight = clamp(num('highlight'), 0, 1) * weight
  const bright = clamp(num('bright'), 0, 1) * weight
  const on = (v: number): boolean => v > 0.002
  const skinOn = on(smooth) || on(white) || on(rosy) || on(teeth) || on(eyebag)
  const paintOn = on(lip) || on(blush) || on(shadow)
  const lightOn = on(contour) || on(highlight) || on(bright)
  if (!prims.length && !skinOn && !paintOn && !lightOn) return null
  const rs = clamp(0.022 * faceW, 1.2, 28)
  const taps = new Float32Array(FACE_TAPS * 2)
  for (let ring = 0; ring < 3; ring += 1) {
    const r = ((ring + 1) / 3) * rs
    for (let j = 0; j < 8; j += 1) {
      const a = (j * Math.PI) / 4 + (ring * Math.PI) / 8
      taps[(ring * 8 + j) * 2] = Math.cos(a) * r
      taps[(ring * 8 + j) * 2 + 1] = Math.sin(a) * r
    }
  }
  const mask =
    skinOn || paintOn || lightOn
      ? faceMasks(xy, faceW, dx, dy, { skin: skinOn, features: on(teeth) || on(eyebag), paint: paintOn, light: lightOn })
      : null

  // 处理范围：所有图元的外接框 + 遮罩框（推移图元再加上推移量）
  let x0 = Number.POSITIVE_INFINITY
  let y0 = Number.POSITIVE_INFINITY
  let x1 = Number.NEGATIVE_INFINITY
  let y1 = Number.NEGATIVE_INFINITY
  for (const p of prims) {
    const r = Math.max(p.rx, p.ry) + Math.hypot(p.vx, p.vy) + 2
    x0 = Math.min(x0, p.cx - r)
    y0 = Math.min(y0, p.cy - r)
    x1 = Math.max(x1, p.cx + r)
    y1 = Math.max(y1, p.cy + r)
  }
  if (mask) {
    x0 = Math.min(x0, mask.x)
    y0 = Math.min(y0, mask.y)
    x1 = Math.max(x1, mask.x + mask.w)
    y1 = Math.max(y1, mask.y + mask.h)
  }
  const browLine: [number, number, number, number] = [(X(105) + X(334)) / 2, (Y(105) + Y(334)) / 2, dx / faceH, dy / faceH]
  return {
    prims,
    brow: browLine,
    x0: clamp(Math.floor(x0), 0, W - 1),
    y0: clamp(Math.floor(y0), 0, H - 1),
    x1: clamp(Math.ceil(x1), 0, W - 1),
    y1: clamp(Math.ceil(y1), 0, H - 1),
    smooth,
    sigma: 0.05 + 0.09 * smoothRaw,
    white,
    rosy,
    teeth,
    eyebag,
    lip,
    lipColor: hexRgb(strParam(values, 'lipColor', '#C8233F'), [0.78, 0.14, 0.25]),
    blush,
    blushColor: hexRgb(strParam(values, 'blushColor', '#FF6F8A'), [1, 0.44, 0.54]),
    shadow,
    shadowColor: hexRgb(strParam(values, 'shadowColor', '#A8577A'), [0.66, 0.34, 0.48]),
    contour,
    highlight,
    bright,
    taps,
    mask
  }
}

// ── 遮罩栅格（Canvas2D 画多边形 + 模糊羽化，GL 和 Canvas2D 两条路共用这一份） ──────────────

let maskCanvas: HTMLCanvasElement | OffscreenCanvas | null = null

function maskSurface(w: number, h: number): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null {
  if (!maskCanvas) {
    if (typeof document !== 'undefined') maskCanvas = document.createElement('canvas')
    else if (typeof OffscreenCanvas !== 'undefined') maskCanvas = new OffscreenCanvas(w, h)
    else return null
  }
  if (maskCanvas.width !== w) maskCanvas.width = w
  if (maskCanvas.height !== h) maskCanvas.height = h
  return maskCanvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
}

const MASK_LONG = 256

type Need = { skin: boolean; features: boolean; paint: boolean; light: boolean }

/**
 * 三张遮罩用同一块矩形（脸轮廓外接框往外放 0.18 个脸宽），按需要画。
 * 画法：先铺黑，各区域用纯色多边形 + blur 羽化；同一张上的几个通道用 'lighter' 叠（互不影响），
 * 要挖掉的地方用黑色盖。画布始终不透明，getImageData 读回来的就是通道值（不会被预乘透明度改掉）。
 */
function faceMasks(xy: Float64Array, faceW: number, dx: number, dy: number, need: Need): FaceMask | null {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const i of OVAL) {
    minX = Math.min(minX, xy[i * 2])
    minY = Math.min(minY, xy[i * 2 + 1])
    maxX = Math.max(maxX, xy[i * 2])
    maxY = Math.max(maxY, xy[i * 2 + 1])
  }
  const pad = 0.18 * faceW
  const x = minX - pad
  const y = minY - pad
  const w = maxX - minX + pad * 2
  const h = maxY - minY + pad * 2
  if (!(w > 4) || !(h > 4)) return null
  const s = MASK_LONG / Math.max(w, h)
  const mw = Math.max(16, Math.round(w * s))
  const mh = Math.max(16, Math.round(h * s))
  const g = maskSurface(mw, mh)
  if (!g) return null
  const sx = mw / w
  const sy = mh / h
  const P = (i: number): [number, number] => [xy[i * 2], xy[i * 2 + 1]]
  const begin = (): void => {
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.filter = 'none'
    g.fillStyle = '#000'
    g.fillRect(0, 0, mw, mh)
    g.setTransform(sx, 0, 0, sy, -x * sx, -y * sy)
  }
  const read = (): Uint8ClampedArray | null => {
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.filter = 'none'
    try {
      return g.getImageData(0, 0, mw, mh).data
    } catch {
      return null
    }
  }
  const blur = (px: number): void => {
    g.filter = `blur(${Math.max(0.4, px * sx).toFixed(2)}px)`
  }
  const center = (list: number[]): [number, number] => {
    let cx = 0
    let cy = 0
    for (const i of list) {
      cx += xy[i * 2]
      cy += xy[i * 2 + 1]
    }
    return [cx / list.length, cy / list.length]
  }
  const pathOf = (pts: Array<[number, number]>): void => {
    g.beginPath()
    pts.forEach(([px, py], n) => {
      if (n === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    })
    g.closePath()
    g.fill()
  }
  const poly = (list: number[], k = 1): void => {
    const [cx, cy] = center(list)
    pathOf(list.map((i) => [cx + (xy[i * 2] - cx) * k, cy + (xy[i * 2 + 1] - cy) * k]))
  }
  const angle = Math.atan2(-dx, dy)

  let skin: Uint8ClampedArray | null = null
  if (need.skin) {
    begin()
    // R：皮肤 = 脸轮廓（略往里收，边上羽化），挖掉眼睛 / 眉毛 / 嘴唇
    blur(0.035 * faceW)
    g.fillStyle = '#f00'
    poly(OVAL, 0.97)
    blur(0.02 * faceW)
    g.fillStyle = '#000'
    poly(EYE_R, 1.55)
    poly(EYE_L, 1.55)
    poly(BROW_R, 1.3)
    poly(BROW_L, 1.3)
    poly(LIPS_OUT, 1.12)
    if (need.features) {
      g.globalCompositeOperation = 'lighter'
      // G：牙齿 = 内唇圈（嘴张开才有面积）
      const gap = Math.hypot(xy[13 * 2] - xy[14 * 2], xy[13 * 2 + 1] - xy[14 * 2 + 1])
      if (gap > 0.015 * faceW) {
        blur(0.008 * faceW)
        g.fillStyle = '#0f0'
        poly(LIPS_IN, 0.96)
      }
      // B：眼下 = 下眼睑往下的一条月牙（离睫毛留一点，免得把睫毛提灰）
      blur(0.03 * faceW)
      g.fillStyle = '#00f'
      for (const lid of [LID_R, LID_L]) {
        const [a0, a1] = P(lid[0])
        const [b0, b1] = P(lid[lid.length - 1])
        const ew = Math.hypot(a0 - b0, a1 - b1)
        const [cx] = center(lid)
        const pts: Array<[number, number]> = lid.map((i) => [xy[i * 2] + dx * 0.1 * ew, xy[i * 2 + 1] + dy * 0.1 * ew])
        for (let n = lid.length - 1; n >= 0; n -= 1) {
          const i = lid[n]
          pts.push([cx + (xy[i * 2] - cx) * 0.85 + dx * 0.5 * ew, xy[i * 2 + 1] + dy * 0.5 * ew])
        }
        pathOf(pts)
      }
    }
    skin = read()
  }

  let paint: Uint8ClampedArray | null = null
  if (need.paint) {
    begin()
    // R：嘴唇 = 外唇圈减内唇圈（张嘴时口红不涂到牙上）
    blur(0.006 * faceW)
    g.fillStyle = '#f00'
    poly(LIPS_OUT, 1)
    blur(0.004 * faceW)
    g.fillStyle = '#000'
    poly(LIPS_IN, 1)
    g.globalCompositeOperation = 'lighter'
    // G：腮红 = 两颊（苹果肌）各一个椭圆，羽化得很开
    blur(0.07 * faceW)
    g.fillStyle = '#0f0'
    for (const [a, b] of [
      [50, 205],
      [280, 425]
    ]) {
      const [ax, ay] = P(a)
      const [bx, by] = P(b)
      g.beginPath()
      g.ellipse(ax + (bx - ax) * 0.4, ay + (by - ay) * 0.4, 0.15 * faceW, 0.1 * faceW, angle, 0, Math.PI * 2)
      g.fill()
    }
    // B：眼影 = 上眼睑到眉毛下沿之间（靠眼睑的那大半），再把眼睛本身挖出来
    blur(0.03 * faceW)
    g.fillStyle = '#00f'
    for (const [upper, low, eyeList] of [
      [UPPER_R, BROW_LOW_R, EYE_R],
      [UPPER_L, BROW_LOW_L, EYE_L]
    ]) {
      const [ecx, ecy] = center(eyeList)
      const pts: Array<[number, number]> = upper.map((i) => P(i))
      for (const i of low) pts.push([ecx + (xy[i * 2] - ecx) * 0.85, ecy + (xy[i * 2 + 1] - ecy) * 0.85])
      pathOf(pts)
    }
    g.globalCompositeOperation = 'source-over'
    blur(0.006 * faceW)
    g.fillStyle = '#000'
    poly(EYE_R, 1.05)
    poly(EYE_L, 1.05)
    paint = read()
  }

  let light: Uint8ClampedArray | null = null
  if (need.light) {
    begin()
    // R：修容 = 脸两侧从颧骨到下颌的一条带（外轮廓往中线收 0.14 个脸宽）
    blur(0.05 * faceW)
    g.fillStyle = '#f00'
    const [lx, ly] = P(168)
    for (const side of [CONTOUR_R, CONTOUR_L]) {
      const outer = side.map((i) => P(i))
      const inner = outer.map(([px, py]): [number, number] => {
        const along = (px - lx) * dx + (py - ly) * dy
        const tx = lx + dx * along
        const ty = ly + dy * along
        const l = Math.hypot(tx - px, ty - py) || 1
        return [px + ((tx - px) / l) * 0.14 * faceW, py + ((ty - py) / l) * 0.14 * faceW]
      })
      pathOf([...outer, ...inner.reverse()])
    }
    g.globalCompositeOperation = 'lighter'
    // G：高光 = 鼻梁一条、额头中间、下巴尖
    blur(0.025 * faceW)
    g.strokeStyle = '#0f0'
    g.fillStyle = '#0f0'
    g.lineWidth = 0.045 * faceW
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.beginPath()
    NOSE_BRIDGE.forEach((i, n) => {
      const [px, py] = P(i)
      if (n === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    })
    g.stroke()
    for (const [a, b, t, rx, ry] of [
      [151, 9, 0.55, 0.08, 0.05],
      [175, 199, 0.3, 0.05, 0.035]
    ]) {
      const [ax, ay] = P(a)
      const [bx, by] = P(b)
      g.beginPath()
      g.ellipse(ax + (bx - ax) * t, ay + (by - ay) * t, rx * faceW, ry * faceW, angle, 0, Math.PI * 2)
      g.fill()
    }
    // B：眼睛里面（亮眼）
    blur(0.006 * faceW)
    g.fillStyle = '#00f'
    poly(EYE_R, 0.92)
    poly(EYE_L, 0.92)
    light = read()
  }

  if (!skin && !paint && !light) return null
  return { x, y, w, h, mw, mh, skin, paint, light }
}

// ── 逐像素（Canvas2D 这条路；GL 那条路的着色器逐式照抄这里） ──────────────────────────

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** 肤色的把握（0–1，输入 0–1 的 RGB）：YCbCr 的经典肤色范围放软边，再把很暗的（头发、阴影里的眉毛）去掉 */
export function faceSkinProb(r: number, g: number, b: number): number {
  const R8 = r * 255
  const G8 = g * 255
  const B8 = b * 255
  const y = 0.299 * R8 + 0.587 * G8 + 0.114 * B8
  const cb = 128 - 0.168736 * R8 - 0.331264 * G8 + 0.5 * B8
  const cr = 128 + 0.5 * R8 - 0.418688 * G8 - 0.081312 * B8
  return (
    smoothstep(130, 142, cr) *
    (1 - smoothstep(172, 185, cr)) *
    smoothstep(72, 85, cb) *
    (1 - smoothstep(128, 138, cb)) *
    smoothstep(35, 70, y)
  )
}

/** 双线性取样（像素下标坐标，钳到边上），结果 0–1 写进 out[0..3] */
function bilinear(src: Uint8ClampedArray, w: number, h: number, qx: number, qy: number, out: Float64Array, o = 0): void {
  let x0 = Math.floor(qx)
  let y0 = Math.floor(qy)
  const fx = qx - x0
  const fy = qy - y0
  let x1 = x0 + 1
  let y1 = y0 + 1
  if (x0 < 0) x0 = 0
  else if (x0 > w - 1) x0 = w - 1
  if (x1 < 0) x1 = 0
  else if (x1 > w - 1) x1 = w - 1
  if (y0 < 0) y0 = 0
  else if (y0 > h - 1) y0 = h - 1
  if (y1 < 0) y1 = 0
  else if (y1 > h - 1) y1 = h - 1
  const a = (y0 * w + x0) * 4
  const b = (y0 * w + x1) * 4
  const c = (y1 * w + x0) * 4
  const d = (y1 * w + x1) * 4
  const gx = 1 - fx
  const gy = 1 - fy
  for (let k = 0; k < 4; k += 1) {
    out[o + k] = ((src[a + k] * gx + src[b + k] * fx) * gy + (src[c + k] * gx + src[d + k] * fx) * fy) / 255
  }
}

/** 逆向映射：输出像素 → 源画面坐标（按图元顺序依次套），结果写进 out[0..1] */
export function faceWarpPoint(prims: FacePrim[], px: number, py: number, out: Float64Array): void {
  let x = px
  let y = py
  for (let i = 0; i < prims.length; i += 1) {
    const p = prims[i]
    const ddx = x - p.cx
    const ddy = y - p.cy
    let u = ddx * p.cs + ddy * p.sn
    let v = -ddx * p.sn + ddy * p.cs
    const uu = u / p.rx
    const vv = v / p.ry
    const d2 = uu * uu + vv * vv
    if (d2 >= 1) continue
    const f = p.kind === 2 ? 1 - smoothstep(p.d0, 1, Math.sqrt(d2)) : (1 - d2) * (1 - d2)
    if (p.kind === 1) {
      x -= p.vx * f
      y -= p.vy * f
    } else {
      u *= 1 - p.kx * f
      v *= 1 - p.ky * f
      x = p.cx + u * p.cs - v * p.sn
      y = p.cy + u * p.sn + v * p.cs
    }
  }
  out[0] = x
  out[1] = y
}

const luma3 = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b
const sat01 = (v: number): number => Math.min(1, Math.max(0, v))
/** 口红：唇的亮度是这个值时，涂出来正好是选的颜色（GL 着色器里同一个数） */
export const LIP_REF = 0.5

/**
 * 按方案处理 box 像素（RGBA，就地改）。只扫 plan 的范围；源像素先整块复制一份（变形要读没改过的）。
 */
export function renderFacePlan(data: Uint8ClampedArray, w: number, h: number, plan: FacePlan): void {
  const src = new Uint8ClampedArray(data)
  const q = new Float64Array(2)
  const px = new Float64Array(4)
  const tp = new Float64Array(4)
  const mk = new Float64Array(4)
  const mp = new Float64Array(4)
  const ml = new Float64Array(4)
  const { prims, mask, taps } = plan
  const twoSig2 = 2 * plan.sigma * plan.sigma
  for (let y = plan.y0; y <= plan.y1; y += 1) {
    for (let x = plan.x0; x <= plan.x1; x += 1) {
      faceWarpPoint(prims, x, y, q)
      const qx = q[0]
      const qy = q[1]
      bilinear(src, w, h, qx, qy, px)
      let r = px[0]
      let g = px[1]
      let b = px[2]
      const a = px[3]
      if (mask) {
        const mx = (qx - mask.x) / mask.w
        const my = (qy - mask.y) / mask.h
        if (mx >= 0 && my >= 0 && mx <= 1 && my <= 1) {
          const tx = mx * mask.mw - 0.5
          const ty = my * mask.mh - 0.5
          mk[0] = mk[1] = mk[2] = 0
          mp[0] = mp[1] = mp[2] = 0
          ml[0] = ml[1] = ml[2] = 0
          if (mask.skin) bilinear(mask.skin, mask.mw, mask.mh, tx, ty, mk)
          if (mask.paint) bilinear(mask.paint, mask.mw, mask.mh, tx, ty, mp)
          if (mask.light) bilinear(mask.light, mask.mw, mask.mh, tx, ty, ml)
          const mr = mk[0]
          const sp = faceSkinProb(px[0], px[1], px[2])
          // 腮红 / 眼影 / 修容 / 高光只上在皮肤上（盖在脸上的刘海、发丝不染色）；肤色把握到 0.4 就算全上
          const sg = smoothstep(0, 0.4, sp)
          if (mr > 0.003) {
            if (plan.smooth > 0) {
              const above = (qx - plan.brow[0]) * plan.brow[2] + (qy - plan.brow[1]) * plan.brow[3]
              const k = plan.smooth * mr * sp * smoothstep(-0.16, -0.02, above)
              if (k > 0.003) {
                let sr = r
                let sg = g
                let sb = b
                let ws = 1
                for (let i = 0; i < FACE_TAPS; i += 1) {
                  bilinear(src, w, h, qx + taps[i * 2], qy + taps[i * 2 + 1], tp)
                  const er = tp[0] - r
                  const eg = tp[1] - g
                  const eb = tp[2] - b
                  const wt = (i < 8 ? 0.9 : i < 16 ? 0.7 : 0.45) * Math.exp(-(er * er + eg * eg + eb * eb) / twoSig2)
                  sr += tp[0] * wt
                  sg += tp[1] * wt
                  sb += tp[2] * wt
                  ws += wt
                }
                const kk = k * 0.9
                r += (sr / ws - r) * kk
                g += (sg / ws - g) * kk
                b += (sb / ws - b) * kk
              }
            }
            const kw = plan.white * mr * sp
            if (kw > 0) {
              const kk = kw * 0.75
              r += (Math.log(1 + 3 * r) / Math.log(4) - r) * kk
              g += (Math.log(1 + 3 * g) / Math.log(4) - g) * kk
              b += (Math.log(1 + 3 * b) / Math.log(4) - b) * kk
            }
            const kr = plan.rosy * mr * sp
            if (kr > 0) {
              r = sat01(r + 0.06 * kr)
              g = sat01(g - 0.012 * kr)
              b = sat01(b + 0.012 * kr)
            }
          }
          // 美妆：修容 → 腮红 → 高光 → 眼影 → 口红 → 亮眼
          if (ml[0] > 0.003 && plan.contour > 0) {
            const k = plan.contour * ml[0] * 0.9 * sg
            r += (r * 0.76 - r) * k
            g += (g * 0.68 - g) * k
            b += (b * 0.62 - b) * k
          }
          if (mp[1] > 0.003 && plan.blush > 0) {
            const k = plan.blush * mp[1] * 0.55 * sg
            r += (sat01(r * plan.blushColor[0] * 1.15) - r) * k
            g += (sat01(g * plan.blushColor[1] * 1.15) - g) * k
            b += (sat01(b * plan.blushColor[2] * 1.15) - b) * k
          }
          if (ml[1] > 0.003 && plan.highlight > 0) {
            const k = plan.highlight * ml[1] * 0.9 * sg
            r += (1 - r) * 0.5 * k
            g += (1 - g) * 0.5 * k
            b += (1 - b) * 0.5 * k
          }
          if (mp[2] > 0.003 && plan.shadow > 0) {
            const k = plan.shadow * mp[2] * 0.8 * sg
            r += (sat01(r * plan.shadowColor[0]) - r) * k
            g += (sat01(g * plan.shadowColor[1]) - g) * k
            b += (sat01(b * plan.shadowColor[2]) - b) * k
          }
          if (mp[0] > 0.003 && plan.lip > 0) {
            // 口红：颜色 × 唇的明暗（以亮度 0.5 为「原色」）—— 唇纹、高光还在，整体落在选的颜色上
            const s = luma3(r, g, b) / LIP_REF
            const k = plan.lip * mp[0] * 0.85
            r += (sat01(plan.lipColor[0] * s) - r) * k
            g += (sat01(plan.lipColor[1] * s) - g) * k
            b += (sat01(plan.lipColor[2] * s) - b) * k
          }
          if (ml[2] > 0.003 && plan.bright > 0) {
            const k = plan.bright * ml[2] * 0.85
            r += (sat01((r - 0.5) * 1.3 + 0.57) - r) * k
            g += (sat01((g - 0.5) * 1.3 + 0.57) - g) * k
            b += (sat01((b - 0.5) * 1.3 + 0.57) - b) * k
          }
          if (mk[2] > 0.003 && plan.eyebag > 0) {
            const l = luma3(r, g, b)
            const kb = plan.eyebag * mk[2] * 0.22 * (1 - l)
            r += (1 - r) * kb
            g += (1 - g) * kb
            b += (1 - b) * kb
          }
          if (mk[1] > 0.003 && plan.teeth > 0) {
            const l = luma3(r, g, b)
            const mx2 = Math.max(r, g, b)
            const mn2 = Math.min(r, g, b)
            const sat = mx2 > 0 ? (mx2 - mn2) / mx2 : 0
            const tl = smoothstep(0.3, 0.55, l) * (1 - smoothstep(0.25, 0.55, sat))
            const kt = plan.teeth * mk[1] * tl * 0.85
            if (kt > 0) {
              r += (sat01(l * 1.06 - 0.01) - r) * kt
              g += (sat01(l * 1.06) - g) * kt
              b += (sat01(l * 1.06 + 0.03) - b) * kt
            }
          }
        }
      }
      const o = (y * w + x) * 4
      data[o] = r * 255
      data[o + 1] = g * 255
      data[o + 2] = b * 255
      data[o + 3] = a * 255
    }
  }
}

/** Canvas2D 逐像素阶段（effects.ts 的 applyPixels）：box 像素 RGBA，镜像标记来自 fx-flipview */
export function applyFaceBox(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  item: FaceMeshItem & { id?: string },
  values: MotionValues,
  mirror: { h: boolean; v: boolean }
): void {
  const sample = faceMeshFor(item, values)
  if (!sample || sample === 'pending') return
  if (item.id === LIVE_LIP_ID) {
    const p = lipPlan(sample, values, w, h, mirror.h, mirror.v)
    if (!p) return
    const r = 1.65 * p.width
    const x0 = Math.max(0, Math.floor(p.cx - r)), x1 = Math.min(w, Math.ceil(p.cx + r))
    const y0 = Math.max(0, Math.floor(p.cy - r)), y1 = Math.min(h, Math.ceil(p.cy + r))
    const rw = x1 - x0, rh = y1 - y0
    if (rw <= 0 || rh <= 0) return
    // 只备份口周的采样区，避免 4K 每帧多复制一整张图。
    const src = new Uint8ClampedArray(rw * rh * 4)
    for (let y = y0; y < y1; y++) src.set(data.subarray((y * w + x0) * 4, (y * w + x1) * 4), (y - y0) * rw * 4)
    const q = new Float64Array(7), px = new Float64Array(4), oral = new Float64Array(4), inset = new Float64Array(4)
    const low = new Float64Array(3), offsets = [[-1,0],[1,0],[0,-1],[0,1]]
    const texture = p.texture
    const generated=p.generatedFace?new Uint8ClampedArray(p.generatedFace.buffer,p.generatedFace.byteOffset,p.generatedFace.length):undefined
    const patch = texture ? new Uint8ClampedArray(texture.pixels.buffer, texture.pixels.byteOffset, texture.pixels.length) : undefined
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (!lipPixel(p, x, y, q)) continue
        bilinear(src, rw, rh, q[0] - x0, q[1] - y0, px)
        const i = (y * w + x) * 4
        for (let k = 0; k < 4; k++) data[i + k] = 255 * px[k] * (k < 3 ? q[2] : 1)
        if(q[6]){
          low.fill(0)
          for(const [dx,dy] of offsets){
            bilinear(src,rw,rh,q[0]-x0+dx,q[1]-y0+dy,oral)
            for(let c=0;c<3;c++)low[c]+=.25*oral[c]
          }
          for(let c=0;c<3;c++)data[i+c]+=255*.82*q[6]*Math.max(-.04,Math.min(.04,px[c]-low[c]))
        }
        if (q[5] && patch && texture) {
          bilinear(patch, texture.width, texture.height, q[3] * texture.width - 0.5, q[4] * texture.height - 0.5, oral)
          for (let k = 0; k < 3; k++) data[i + k] += (255 * oral[k] - data[i + k]) * q[5]
        }
        if (generated) {
          const dx=x-p.cx,dy=y-p.cy
          const gx=(dx*p.cs+dy*p.sn)*70/p.width+95.5,gy=(dy*p.cs-dx*p.sn)*p.sign*70/p.width+45.5
          if(gx>=0&&gx<FACE_W&&gy>=0&&gy<FACE_H&&data[i+3]){
            bilinear(generated,FACE_W,FACE_H,gx,gy,oral)
            if(p.oralInset){
              const edge=Math.min(48-Math.abs(gx-95.5),19-Math.abs(gy-48.5))
              if(edge>1){
                const t=Math.min(1,(edge-1)*.5), weight=t*t*(3-2*t)
                bilinear(generated,FACE_W,FACE_H+76,(gx-47.5)*2-.5,(gy-29.5)*2+FACE_H-.5,inset)
                for(let k=0;k<4;k++)oral[k]+=(inset[k]-oral[k])*weight
              }
            }
            const f=Math.max(0,Math.min(1,(oral[3]-.14)/.3))
            const limit=255*(.14+.32*f*f*(3-2*f))
            for(let k=0;k<3;k++)data[i+k]+=oral[3]*Math.max(-limit,Math.min(limit,255*oral[k]-data[i+k]))
          }
        } else if (p.render && p.residual) {
          const dx=x-p.cx,dy=y-p.cy
          lowerSample(p.residual,(dx*p.cs+dy*p.sn)/p.width,(dy*p.cs-dx*p.sn)*p.sign/p.width,FACE_W,FACE_H,q,0)
          for(let k=0;k<3;k++)data[i+k]+=(q[k]-128)*p.render*.25
        }
      }
    }
    return
  }
  const plan = facePlan(sample, values, w, h, mirror.h, mirror.v)
  if (plan) renderFacePlan(data, w, h, plan)
}

// ── 缩略图（没有示例人脸时的示意图） ────────────────────────────────────

export function paintFaceThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (!FACE_IDS.has(id)) return false
  const def = FACE_EFFECT_ASSETS.find((item) => item.id === id)
  const v = (key: string): number => {
    const p = def?.params.find((item) => item.key === key)
    return typeof p?.default === 'number' ? p.default : 0
  }
  const col = (key: string, fallback: string): string => {
    const p = def?.params.find((item) => item.key === key)
    return typeof p?.default === 'string' ? p.default : fallback
  }
  const s = Math.min(width, height)
  const bg = ctx.createLinearGradient(0, 0, 0, height)
  bg.addColorStop(0, '#2a1f2f')
  bg.addColorStop(1, '#15171c')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)
  const cx = width / 2
  const cy = height * 0.52
  const head = 1 + v('head') * 0.45
  const fw = s * 0.27 * head * (1 - v('slim') * 0.12) * (1 + v('faceW') * 0.3)
  const fh = s * 0.34 * head * (1 + v('chin') * 0.08) * (1 + v('faceH') * 0.3)
  ctx.save()
  // 头发
  ctx.fillStyle = '#3b2a26'
  ctx.beginPath()
  ctx.ellipse(cx, cy - fh * 0.18, fw * 1.12, fh * 1.02, 0, Math.PI, 0)
  ctx.fill()
  // 脸
  ctx.fillStyle = id.startsWith('fx-face-beauty') ? '#ffe3d6' : '#f4c9ad'
  ctx.beginPath()
  ctx.ellipse(cx, cy, fw, fh, 0, 0, Math.PI * 2)
  ctx.fill()
  // 修容 / 腮红 / 高光
  if (v('contour') > 0) {
    ctx.fillStyle = 'rgba(120,70,50,0.35)'
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(cx + side * fw * 0.78, cy + fh * 0.25, fw * 0.18, fh * 0.4, side * 0.3, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  if (v('blush') > 0) {
    ctx.fillStyle = col('blushColor', '#FF6F8A')
    ctx.globalAlpha = 0.55
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(cx + side * fw * 0.5, cy + fh * 0.18, fw * 0.2, fh * 0.11, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
  if (v('highlight') > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'
    ctx.lineWidth = Math.max(2, s * 0.02)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx, cy - fh * 0.15)
    ctx.lineTo(cx, cy + fh * 0.1)
    ctx.stroke()
  }
  // 眼影
  const eyeY = cy - fh * 0.12 - v('brow') * 0
  if (v('shadow') > 0) {
    ctx.fillStyle = col('shadowColor', '#A8577A')
    ctx.globalAlpha = 0.7
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(cx + side * fw * 0.42, eyeY - s * 0.035, s * 0.07, s * 0.035, 0, Math.PI, 0)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
  // 眉毛
  ctx.strokeStyle = '#3b2a26'
  ctx.lineWidth = Math.max(1.5, s * 0.014)
  for (const side of [-1, 1]) {
    const lift = v('brow') * s * 0.04
    ctx.beginPath()
    ctx.moveTo(cx + side * fw * 0.24, eyeY - s * 0.07)
    ctx.lineTo(cx + side * fw * 0.6, eyeY - s * 0.07 - lift)
    ctx.stroke()
  }
  // 眼睛
  const er = s * 0.04 * (1 + v('eye') * 0.9)
  const erY = er * (1 + v('eyeH') * 0.7)
  ctx.fillStyle = '#fff'
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(cx + side * fw * 0.42, eyeY, er * 1.25, Math.max(1, erY), 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#2b1d18'
  for (const side of [-1, 1]) {
    const inward = -side * v('cross') * er * 0.6
    ctx.beginPath()
    ctx.arc(cx + side * fw * 0.42 + inward, eyeY + er * 0.05, Math.max(1, Math.min(er, erY) * 0.62), 0, Math.PI * 2)
    ctx.fill()
  }
  if (v('bright') > 0) {
    ctx.fillStyle = '#fff'
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(cx + side * fw * 0.42 + er * 0.25, eyeY - er * 0.25, Math.max(1, er * 0.22), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  // 鼻子
  ctx.strokeStyle = '#c98f74'
  ctx.lineWidth = Math.max(1, s * 0.012)
  const nr = s * 0.03 * (1 + v('nose') * 0.8 - v('noseSlim') * 0.3)
  if (v('nose') > 0.3) {
    // 大鼻子：画个鼻头，光一条弧看不出大
    ctx.fillStyle = '#e8b393'
    ctx.beginPath()
    ctx.ellipse(cx, cy + fh * 0.1, nr * 1.1, nr * 1.25, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.beginPath()
  ctx.arc(cx, cy + fh * 0.12, nr, 0.15 * Math.PI, 0.85 * Math.PI)
  ctx.stroke()
  // 嘴（嘴角上扬 / 歪嘴画成一条弧）
  const mw = s * 0.09 * (1 + (v('mouthW') + v('mouth')) * 0.8)
  const mh = s * 0.035 * (1 + (v('mouthH') + v('mouth')) * 1.2)
  const my = cy + fh * 0.45
  const lipColor = v('lip') > 0 ? col('lipColor', '#C8233F') : '#b8323f'
  if (Math.abs(v('smile')) > 0.2 || Math.abs(v('tilt')) > 0.2) {
    ctx.strokeStyle = lipColor
    ctx.lineWidth = Math.max(2, s * 0.025)
    ctx.lineCap = 'round'
    const up = v('smile') * s * 0.05
    const tl = v('tilt') * s * 0.04
    ctx.beginPath()
    ctx.moveTo(cx - mw, my - up - tl)
    ctx.quadraticCurveTo(cx, my + up * 0.8, cx + mw, my - up + tl)
    ctx.stroke()
  } else {
    ctx.fillStyle = lipColor
    ctx.beginPath()
    ctx.ellipse(cx, my, Math.max(2, mw), Math.max(1.5, mh), 0, 0, Math.PI * 2)
    ctx.fill()
  }
  // 美颜：亮光点
  if (id.startsWith('fx-face-beauty')) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    for (const [ox, oy, r] of [
      [0.62, -0.62, 0.05],
      [0.82, -0.36, 0.03],
      [-0.74, 0.5, 0.035]
    ]) {
      const x = cx + ox * fw * 1.5
      const y = cy + oy * fh * 1.2
      const rr = s * r
      ctx.beginPath()
      ctx.moveTo(x, y - rr)
      ctx.quadraticCurveTo(x, y, x + rr, y)
      ctx.quadraticCurveTo(x, y, x, y + rr)
      ctx.quadraticCurveTo(x, y, x - rr, y)
      ctx.quadraticCurveTo(x, y, x, y - rr)
      ctx.fill()
    }
  }
  ctx.restore()
  return true
}
