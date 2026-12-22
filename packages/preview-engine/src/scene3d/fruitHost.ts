/**
 * 水果角色当口播主播（桌面端 make_character_talk）：取景 + 一帧一帧渲染成透明底的画面。
 *
 * 角色就是 3D合成里的那只水果（character.ts），参数（张嘴、嘴宽、表情、手势、转头）每帧由调用方按配音算好传进来；
 * 这里只管摄像机：按景别（特写 / 半身 / 全身）、画幅（横 / 竖 / 方）、左右偏移把角色摆进画面，
 * 并把「脸」在画面里的框算出来（0..1，和 clip.face 同一套），让按人脸取景的剪辑风格对得准。
 * 渲染共用 3D合成的那个 WebGL 渲染器（render.ts），不另开上下文；透明背景保留（没有灯光 = 中性影棚光）。
 */
import type { Scene3dNode } from '@kb/project-schema'
import { characterAt } from './character'
import { FRUIT_SPECS, fruitShape, type CharacterFruit } from './characterShape'
import { SENSOR_WIDTH_MM, type SceneDesc } from './evaluate'
import { disposeScene3dKey, renderScene3d } from './render'

export type FruitHostShot = 'close' | 'upper' | 'full'
type Vec3 = [number, number, number]

export type FruitHostCamera = {
  position: Vec3
  target: Vec3
  focalMm: number
  /** 脸在画面里的框（0..1，左上角起） */
  face: { x: number; y: number; w: number; h: number }
  /** 脚底中心在画面里的位置和身体宽度（0..1；画脚下影子用） */
  feet: { x: number; y: number; w: number }
  /** 身子本身（不算手）被画面左右边切掉了（竖屏特写）：按人像窗口取景时左右按铺满，不当成「伸出画的手」淡出 */
  sidesCut: boolean
}

const FOCAL = 50

/** 屏幕上的点（0..1）：摄像机在 pos 看向 target（y 朝上），焦距按 36mm 底片宽算横向视角 */
function projector(pos: Vec3, target: Vec3, focalMm: number, aspect: number): (p: Vec3) => { x: number; y: number } {
  const f = norm(sub(target, pos))
  const r = norm(cross(f, [0, 1, 0]))
  const u = cross(r, f)
  const tanH = SENSOR_WIDTH_MM / 2 / focalMm
  const tanV = tanH / aspect
  return (p) => {
    const v = sub(p, pos)
    const z = dot(v, f)
    return { x: 0.5 + dot(v, r) / (z * tanH) / 2, y: 0.5 - dot(v, u) / (z * tanV) / 2 }
  }
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

/**
 * 取景。offsetX：角色往左右挪多少（占画面宽度的比例，-0.35..0.35；0 = 居中）。
 * - 全身：整只水果 + 举手、指向的手都在画面里，脚下留一点地面；
 * - 半身（默认，像真人口播的中景）：水果占画面高度的大半，下面一截出画，头顶留一点空；
 * - 特写：眉毛到嘴巴占满画面中间，两颊出一点画。
 * 竖屏时宽度先装满（手可能伸出画面一点），脸放在画面四成高的地方，下面留给字幕。
 */
export function fruitHostCamera(fruit: CharacterFruit, shot: FruitHostShot, width: number, height: number, offsetX = 0): FruitHostCamera {
  const shape = fruitShape(fruit)
  const face = FRUIT_SPECS[fruit].face
  const C = shape.C
  const R = shape.maxRho
  const top = Math.max(shape.rimY, shape.topY) + 40
  const eyeY = C + face.eyeY
  const aspect = width / height
  const tanH = SENSOR_WIDTH_MM / 2 / FOCAL
  const tanV = tanH / aspect
  const portrait = aspect < 0.9
  // 要装下的范围（角色坐标，毫米）和脸放在画面多高（从上往下的比例）
  let spanY: number
  let spanX: number
  let eyeAt: number
  if (shot === 'full') {
    // 全身（角色主播固定用这个）：整只 + 举起来的手（头顶上方约 180）+ 两边伸出去的手（身体外侧约 R + 260）都装进画面中间，
    // 高度只占画面的八成以内；横屏时宽度按画面中间那块正方形装（剪辑风格把它装进方 / 圆小窗时，两边切掉了手也还在）
    spanY = (top + 180 + 40) / 0.8
    const fitW = portrait ? 0.92 : Math.min(1, (0.92 * height) / width)
    spanX = ((R + 260) * 2) / fitW
    eyeAt = 0.5
  } else if (shot === 'close') {
    spanY = (face.browY - face.mouthY) * 2.6
    // 竖屏按宽装：身子两边稍微出画，转头时眼睛也不出框
    spanX = portrait ? R * 2 * 0.96 : (face.cheekX + 90) * 2
    eyeAt = portrait ? 0.42 : 0.44
  } else if (portrait) {
    // 竖屏半身：宽度先装满（身子占九成宽，手垂着时一半在画外），眼睛在画面中间 —— 水果没有下半身，
    // 放太高下面空一大块；放在中间偏下，头顶留给标题、脚下有影子，像站在台面上
    spanY = top * 1.05
    spanX = R * 2 * 1.12
    eyeAt = 0.5
  } else {
    spanY = top * 1.05
    // 横屏半身：两只手垂着的时候都在画面里（手在身体外侧约 R + 150 处）；指向、举手时伸出画面一点没关系
    spanX = (R + 130) * 2
    eyeAt = 0.38
  }
  const d = Math.max(spanY / 2 / tanV, spanX / 2 / tanH)
  const halfH = d * tanV
  const halfW = d * tanH
  // 眼睛在画面 eyeAt 高处（从上往下）：画面中心比眼睛低这么多
  // 全身：脚底（带影子）到举起的手之间放在画面正中
  let cy = shot === 'full' ? (top + 180 - 40) / 2 : eyeY - halfH * (1 - 2 * eyeAt)
  // 半身 / 全身：叶子、果柄不能顶出画面上沿（香蕉这种高个子横屏时会顶出去），上面留 3%；特写本来就切着头顶
  if (shot !== 'close') cy = Math.max(cy, Math.max(shape.rimY, shape.topY) + 110 + 0.06 * halfH - halfH)
  // 全身：脚底不能出画（下面至少留 6%）
  if (shot === 'full') cy = Math.min(cy, halfH * (1 - 0.12))
  const cx = -Math.max(-0.35, Math.min(0.35, offsetX)) * 2 * halfW
  // 微微俯视（摄像机比看的那一点高画面高度的 4%）
  const position: Vec3 = [cx, cy + 0.04 * 2 * halfH, d]
  const target: Vec3 = [cx, cy, 0]
  const project = projector(position, target, FOCAL, aspect)
  /**
   * 「脸」只框五官（眉毛到嘴、左右到眼睛外侧一点），不框整只水果：按人脸取景的风格默认脸下面还有肩膀、身子，
   * 框整只水果的话窗口下半截是空的；只框五官时，脸大约占身体宽度的四成多（和真人头和肩膀的比例差不多），
   * 五官下面那半只水果正好当「身子」。
   */
  const z = shape.surface(0, eyeY, 0).position[2]
  const bend = shape.bendAt(eyeY)
  const x0 = bend - (face.eyeX + 60)
  const x1 = bend + (face.eyeX + 60)
  const y0 = C + face.mouthY - 35
  const y1 = C + face.browY + 20
  const a = project([x0, y1, z])
  const b = project([x1, y0, z])
  const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
  const fx = clamp01(Math.min(a.x, b.x))
  const fy = clamp01(Math.min(a.y, b.y))
  const foot = project([shape.bendAt(0), 0, 0])
  const footR = project([shape.bendAt(0) + R, 0, 0])
  // 身子左右轮廓（按高度采样）落在画面里没有
  let left = Infinity
  let right = -Infinity
  const crown = Math.max(shape.rimY, shape.topY)
  for (let i = 0; i <= 16; i += 1) {
    const y = (crown * i) / 16
    const c = shape.bendAt(y)
    const w = shape.widthAt(y)
    left = Math.min(left, project([c - w, y, 0]).x)
    right = Math.max(right, project([c + w, y, 0]).x)
  }
  return {
    position,
    target,
    focalMm: FOCAL,
    face: { x: fx, y: fy, w: clamp01(Math.max(a.x, b.x)) - fx, h: clamp01(Math.max(a.y, b.y)) - fy },
    feet: { x: foot.x, y: foot.y, w: Math.abs(footR.x - foot.x) * 2 },
    sidesCut: left < 0.005 || right > 0.995
  }
}

/**
 * 渲染一帧（out 的画布大小就是出图大小）：params = 角色参数（和 3D合成「水果角色」节点一样），frame = 第几帧（按 fps 算时间），
 * key 整段不变（眨眼、待机的随机数按它定）。返回 false = 3D 渲染这一帧不可用（上下文丢了：等一下重试）。
 */
export function renderFruitHostFrame(
  out: CanvasRenderingContext2D,
  fruit: CharacterFruit,
  params: Record<string, string | number | boolean>,
  frame: number,
  fps: number,
  camera: FruitHostCamera,
  key: string
): boolean {
  const width = out.canvas.width
  const height = out.canvas.height
  if (width < 2 || height < 2) return false
  const node: Scene3dNode = { id: key, type: 'character', params: { castShadow: false, hop: 'off', talk: 0, ...params, fruit } }
  let seq = 0
  const group = characterAt(node, frame, { key: `${key}:c`, fps, seq: () => seq++ })
  const desc: SceneDesc = {
    objects: [group],
    camera: { mode: 'target', position: camera.position, rotation: null, target: camera.target, focalMm: camera.focalMm, dof: null },
    atmosphere: null,
    render: { toneMapping: 'neutral', exposure: 1.05 }
  }
  return renderScene3d(key, desc, new Map(), new Map(), width, height, out)
}

/** 整段渲完：把这只水果的 3D 场景缓存放掉 */
export function disposeFruitHost(key: string): void {
  disposeScene3dKey(key)
}
