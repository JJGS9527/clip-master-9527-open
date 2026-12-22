/**
 * 水果助手挂件的「拍照」：把 3D合成里那只卡通水果角色（character.ts）按一组参数、某一刻，渲染成一张透明底的小图。
 *
 * 桌面端的水果助手（components/FruitBuddyLayer.tsx）用它一次性拍出每只水果每个动作的一串帧（精灵条），
 * 之后在时间线、素材库、属性、预览、AI 对话这些窗口的角落里按帧播放 —— 和 3D合成里是同一只角色、同一套表情手势，
 * 只是不用每帧开 3D 渲染。
 *
 * 取景：脚底贴着画面下沿（留一点边），头顶上留出跳起来、举手欢呼的空；同一只水果所有动作用同一个取景，换动作不会跳。
 * 没有灯光 → 按中性的影棚光照（和 3D合成里没放灯时一样）。
 */
import type { Scene3dNode } from '@kb/project-schema'
import { characterAt } from './character'
import { fruitShape, type CharacterFruit } from './characterShape'
import { SENSOR_WIDTH_MM, type GroupDesc, type ModelDesc, type SceneDesc } from './evaluate'
import { disposeScene3dKey, renderScene3d } from './render'

export type FruitBuddyParams = Record<string, string | number | boolean>

/** 取景框（毫米，角色自己的坐标，脚底 y = 0 附近）：宽、高、画面中心的高度 */
export type FruitBuddyFrame = { w: number; h: number; cy: number }

/**
 * 粗估的取景框（按身体大小留出手、跳起来的空）。scale > 1 = 再往外放大几倍（先拍一张大的量出角色实际占多大用）。
 * 精确取景见桌面端 fruitBuddySprites：用这个放大的框拍几帧、量出不透明像素的范围，再收紧。
 */
export function fruitBuddyFrame(fruit: CharacterFruit, aspect: number, scale = 1): FruitBuddyFrame {
  const shape = fruitShape(fruit)
  // 身体最高处 + 果柄 / 叶子 / 萼片；头顶上再留出举手、跳起来的空；两边留出手（手是半径 62 的球，离身体 24）
  const top = Math.max(shape.rimY, shape.topY) + 46
  const reach = shape.maxRho + 150
  const needH = (top * 1.42 + 12) * scale
  const needW = reach * 2.08 * scale
  let h = needH
  let w = h * aspect
  if (w < needW) {
    w = needW
    h = w / aspect
  }
  // 脚底在画面下沿往上 3% 的地方（放大的框按同样比例往下多留，量的时候脚也在框里）
  return { w, h, cy: h / 2 - h * 0.03 - (scale > 1 ? needH * 0.1 : 0) }
}

/**
 * 渲染一帧：fruit 哪种水果、params 角色参数（表情 / 手势 / 跳 / 说话，和 3D合成「水果角色」节点的参数一样）、
 * timeSec 第几秒（呼吸、眨眼、说话、跳都按时间算）。out 的画布大小就是出图大小；frame 取景框（不给就按粗估的）。
 * 返回 false = 3D 渲染不可用。
 */
export function renderFruitBuddyFrame(
  out: CanvasRenderingContext2D,
  fruit: CharacterFruit,
  params: FruitBuddyParams,
  timeSec: number,
  key = `fruit-buddy-${fruit}`,
  frame?: FruitBuddyFrame
): boolean {
  const width = out.canvas.width
  const height = out.canvas.height
  if (width < 2 || height < 2) return false
  const node: Scene3dNode = { id: key, type: 'character', params: { castShadow: false, ...params, fruit } }
  let seq = 0
  const fps = 30
  const group = characterAt(node, timeSec * fps, { key: `${key}:c`, fps, seq: () => seq++ })
  const box = frame ?? fruitBuddyFrame(fruit, width / height)
  const focalMm = 85
  // 竖直方向刚好装下 box.h：tan(半角) = (h/2) / d，渲染那边 tan(半角) = (高/2) / (焦距 / 36 × 宽)
  const d = (box.h * (focalMm / SENSOR_WIDTH_MM) * width) / height
  // 微微俯视（摄像机比画面中心高 6%），看起来是站在窗口边上
  const desc: SceneDesc = {
    objects: [group],
    camera: { mode: 'target', position: [0, box.cy + box.h * 0.06, d], rotation: null, target: [0, box.cy, 0], focalMm, dof: null },
    atmosphere: null,
    render: { toneMapping: 'neutral', exposure: 1.05 }
  }
  return renderScene3d(key, desc, new Map(), new Map(), width, height, out)
}

/** 一帧里两只手、身体在出图上的位置（像素）：水果助手在精灵条上画道具（手机、麻将桌、拳套、浴缸…）用 */
export type FruitBuddyAnchors = {
  /** 画面左边那只、右边那只（x、y 是中心，r 是半径） */
  hands: Array<{ x: number; y: number; r: number }>
  /** 身体：中轴 x、头顶 y、脚底 y、最宽处半宽、身体中心 y */
  body: { cx: number; top: number; bottom: number; halfW: number; cy: number }
  /**
   * 角色自己的坐标（毫米：脚底中心是原点，y 朝上，+z 朝镜头；跟着转身、跳、晃一起动）→ 出图像素。
   * 返回的 z 是离摄像机多远（越大越远）：道具按它排前后、分身前身后。
   */
  project: (p: readonly number[]) => { x: number; y: number; z: number }
  /** 角色坐标里的尺寸：R 身体最宽处半径、C 身体中心高、top 头顶高、hands 两只手（和上面 hands 同一个顺序）、bend 弯的中轴（香蕉：这个高度中轴往 x 偏多少） */
  local: { R: number; C: number; top: number; hands: Array<{ p: [number, number, number]; r: number }>; bend: (y: number) => number }
  /** 身体中心离摄像机多远：道具上比它远的部分在身后 */
  depth: number
  /** 身体中心附近 1 毫米 ≈ 几像素（线条、小装饰按它定大小，大水果小水果比例一样） */
  pxPerMm: number
}

type Mat = number[]

const DEG3 = Math.PI / 180

/** 4×4 列主序：T · R(YXZ) · S */
function trs(p: readonly number[], r: readonly number[], s: readonly number[]): Mat {
  const [x, y, z] = r.map((v) => v * DEG3) as [number, number, number]
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z)
  // three.js Euler 'YXZ' 的旋转矩阵
  const m11 = cy * cz + sy * sx * sz, m12 = sy * sx * cz - cy * sz, m13 = sy * cx
  const m21 = cx * sz, m22 = cx * cz, m23 = -sx
  const m31 = cy * sx * sz - sy * cz, m32 = sy * sz + cy * sx * cz, m33 = cy * cx
  const [a, b, c] = s as [number, number, number]
  return [m11 * a, m21 * a, m31 * a, 0, m12 * b, m22 * b, m32 * b, 0, m13 * c, m23 * c, m33 * c, 0, p[0] as number, p[1] as number, p[2] as number, 1]
}

function mul(A: Mat, B: Mat): Mat {
  const o = new Array<number>(16).fill(0)
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) for (let k = 0; k < 4; k += 1) o[c * 4 + r] += (A[k * 4 + r] as number) * (B[c * 4 + k] as number)
  return o
}

const apply = (m: Mat, v: readonly number[]): [number, number, number] => [
  (m[0] as number) * (v[0] as number) + (m[4] as number) * (v[1] as number) + (m[8] as number) * (v[2] as number) + (m[12] as number),
  (m[1] as number) * (v[0] as number) + (m[5] as number) * (v[1] as number) + (m[9] as number) * (v[2] as number) + (m[13] as number),
  (m[2] as number) * (v[0] as number) + (m[6] as number) * (v[1] as number) + (m[10] as number) * (v[2] as number) + (m[14] as number)
]

/**
 * 算这一帧两只手、身体投到出图上在哪（和 renderFruitBuddyFrame 同一个摄像机、同一套角色参数）。
 * 不开 3D 渲染，只走一遍角色的对象树，很便宜。
 */
export function fruitBuddyAnchors(fruit: CharacterFruit, params: FruitBuddyParams, timeSec: number, width: number, height: number, frame?: FruitBuddyFrame, key = `fruit-buddy-${fruit}`): FruitBuddyAnchors {
  const node: Scene3dNode = { id: key, type: 'character', params: { castShadow: false, ...params, fruit } }
  let seq = 0
  const fps = 30
  const root = characterAt(node, timeSec * fps, { key: `${key}:c`, fps, seq: () => seq++ })
  const box = frame ?? fruitBuddyFrame(fruit, width / height)
  const focalMm = 85
  const d = (box.h * (focalMm / SENSOR_WIDTH_MM) * width) / height
  const cam = [0, box.cy + box.h * 0.06, d]
  const f0 = [0 - cam[0]!, box.cy - cam[1]!, 0 - cam[2]!]
  const fl = Math.hypot(f0[0]!, f0[1]!, f0[2]!)
  const fwd = f0.map((v) => v / fl)
  // right = fwd × up(0,1,0)；up' = right × fwd
  const right = [-fwd[2]!, 0, fwd[0]!]
  const rl = Math.hypot(right[0]!, right[2]!) || 1
  const rx = [right[0]! / rl, 0, right[2]! / rl]
  const up = [rx[1]! * fwd[2]! - rx[2]! * fwd[1]!, rx[2]! * fwd[0]! - rx[0]! * fwd[2]!, rx[0]! * fwd[1]! - rx[1]! * fwd[0]!]
  const k = width / 2 / (SENSOR_WIDTH_MM / 2 / focalMm)
  const project = (p: readonly number[]): { x: number; y: number; z: number } => {
    const v = [p[0]! - cam[0]!, p[1]! - cam[1]!, p[2]! - cam[2]!]
    const z = v[0]! * fwd[0]! + v[1]! * fwd[1]! + v[2]! * fwd[2]!
    const x = v[0]! * rx[0]! + v[1]! * rx[1]! + v[2]! * rx[2]!
    const y = v[0]! * up[0]! + v[1]! * up[1]! + v[2]! * up[2]!
    return { x: width / 2 + (x / z) * k, y: height / 2 - (y / z) * k, z }
  }
  const ofGroup = (g: { position: readonly number[]; rotation: readonly number[]; scale?: number; scale3?: readonly number[] }): Mat => {
    const s = g.scale ?? 1
    const s3 = g.scale3 ?? [1, 1, 1]
    return trs(g.position, g.rotation, [s * s3[0]!, s * s3[1]!, s * s3[2]!])
  }
  const rootM = ofGroup(root)
  const motion = root.children.find((c) => c.kind === 'group') as GroupDesc | undefined
  const motionM = motion ? mul(rootM, ofGroup(motion)) : rootM
  const shape = fruitShape(fruit)
  const found: Array<{ px: { x: number; y: number; r: number }; p: [number, number, number]; r: number }> = []
  for (const s of [-1, 1]) {
    const h = motion?.children.find((c) => c.kind === 'model' && c.key.endsWith(`/hand${s}`)) as ModelDesc | undefined
    if (!h) continue
    const at = apply(motionM, h.position)
    const c = project(at)
    const rMm = 62 * (h.scale3?.[0] ?? 1)
    const edge = project([at[0] + rMm, at[1], at[2]])
    found.push({ px: { x: c.x, y: c.y, r: Math.abs(edge.x - c.x) }, p: [h.position[0] as number, h.position[1] as number, h.position[2] as number], r: rMm })
  }
  found.sort((a, b) => a.px.x - b.px.x)
  const hands: FruitBuddyAnchors['hands'] = found.map((f) => f.px)
  const top = project(apply(motionM, [0, Math.max(shape.rimY, shape.topY), 0]))
  const bottom = project(apply(motionM, [0, 0, 0]))
  const mid = project(apply(motionM, [0, shape.C, 0]))
  const side = project(apply(motionM, [shape.maxRho, shape.C, 0]))
  const localProject = (p: readonly number[]): { x: number; y: number; z: number } => project(apply(motionM, p))
  const midL = localProject([shape.bendAt(shape.C), shape.C, 0])
  // 竖着量（转身时横向会缩短，竖向不变）
  const step = localProject([shape.bendAt(shape.C), shape.C + 100, 0])
  return {
    hands,
    body: { cx: mid.x, top: top.y, bottom: bottom.y, halfW: Math.abs(side.x - mid.x), cy: mid.y },
    project: localProject,
    local: { R: shape.maxRho, C: shape.C, top: Math.max(shape.rimY, shape.topY), hands: found.map((f) => ({ p: f.p, r: f.r })), bend: shape.bendAt },
    depth: midL.z,
    pxPerMm: Math.max(1e-4, Math.hypot(step.x - midL.x, step.y - midL.y) / 100)
  }
}

/** 拍完一只水果以后把它的 3D 场景缓存扔掉（精灵条已经拍好了，网格、材质不用留着） */
export function disposeFruitBuddy(fruit: CharacterFruit, key = `fruit-buddy-${fruit}`): void {
  disposeScene3dKey(key)
}
