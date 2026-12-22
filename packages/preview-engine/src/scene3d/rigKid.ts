/**
 * 内置骨骼角色「简笔小人」（builtin:toon-kid）：大圆头、连续蒙皮的四肢、白手套、靴子、草帽，
 * 和参考里的手绘动画角色一个路子。程序生成的蒙皮网格（SkinnedMesh）+ 一套标准骨骼 + 一套内置动作（AnimationClip），
 * 和从 Blender 导出的带骨骼角色走同一条渲染路（rig.ts）：脸是贴图（faces.ts 画），不是建模的五官。
 *
 * 单位米，脸朝 +Z，Y 朝上，脚底在 y = 0。躯干和四肢用分段渐变权重，服饰跟随相应骨骼，
 * 按材质分成几块网格（皮肤、脸、衣服、裤子、四肢、手套、靴子、帽子、帽带、头发），颜色由节点参数给。
 *
 * 骨骼名（Blender 里照这个名字建骨骼，就能直接用这套内置动作；Blender 的 upperArm.L 导出 glb 后点会被去掉，变成 upperArmL，一样认）：
 * root → hips → spine → chest → neck → head；chest → upperArmL / R → foreArmL / R → handL / R；hips → thighL / R → shinL / R → footL / R。
 */
import { KID_GAIT } from './kidGait'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const TOON_KID_FILE = 'builtin:toon-kid'

type BoneName =
  | 'root'
  | 'hips'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'upperArmL'
  | 'foreArmL'
  | 'handL'
  | 'upperArmR'
  | 'foreArmR'
  | 'handR'
  | 'thighL'
  | 'shinL'
  | 'footL'
  | 'thighR'
  | 'shinR'
  | 'footR'

/** 骨头：父骨头、在世界里（绑定姿态）的位置 */
const BONES: Array<{ name: BoneName; parent: BoneName | null; at: [number, number, number] }> = [
  { name: 'root', parent: null, at: [0, 0, 0] },
  { name: 'hips', parent: 'root', at: [0, 0.52, 0] },
  { name: 'spine', parent: 'hips', at: [0, 0.62, 0] },
  { name: 'chest', parent: 'spine', at: [0, 0.8, 0] },
  { name: 'neck', parent: 'chest', at: [0, 0.92, 0] },
  { name: 'head', parent: 'neck', at: [0, 0.97, 0] },
  { name: 'upperArmL', parent: 'chest', at: [0.19, 0.89, 0] },
  { name: 'foreArmL', parent: 'upperArmL', at: [0.19, 0.66, 0] },
  { name: 'handL', parent: 'foreArmL', at: [0.19, 0.45, 0] },
  { name: 'upperArmR', parent: 'chest', at: [-0.19, 0.89, 0] },
  { name: 'foreArmR', parent: 'upperArmR', at: [-0.19, 0.66, 0] },
  { name: 'handR', parent: 'foreArmR', at: [-0.19, 0.45, 0] },
  { name: 'thighL', parent: 'hips', at: [0.075, 0.5, 0] },
  { name: 'shinL', parent: 'thighL', at: [0.075, 0.27, 0] },
  { name: 'footL', parent: 'shinL', at: [0.075, 0.05, 0] },
  { name: 'thighR', parent: 'hips', at: [-0.075, 0.5, 0] },
  { name: 'shinR', parent: 'thighR', at: [-0.075, 0.27, 0] },
  { name: 'footR', parent: 'shinR', at: [-0.075, 0.05, 0] }
]
const BONE_INDEX = new Map(BONES.map((b, i) => [b.name, i]))
const HEAD_C: [number, number, number] = [0, 1.22, 0]
const HEAD_R = 0.27

// ── 几何 ──

/** 给一块几何体挂上蒙皮（每个顶点：两根骨头 + 权重；w(y) 给第二根骨头的权重） */
function skin(g: THREE.BufferGeometry, a: BoneName, b: BoneName = a, w: (x: number, y: number, z: number) => number = () => 0): THREE.BufferGeometry {
  const geo = g
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const ia = BONE_INDEX.get(a) ?? 0
  const ib = BONE_INDEX.get(b) ?? ia
  for (let i = 0; i < pos.count; i += 1) {
    const k = Math.max(0, Math.min(1, w(pos.getX(i), pos.getY(i), pos.getZ(i))))
    idx[i * 4] = ia
    idx[i * 4 + 1] = ib
    wt[i * 4] = 1 - k
    wt[i * 4 + 1] = k
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
  return geo
}

type Shape = THREE.BufferGeometry
type Point = [number, number, number]
type Part = { fringe?: boolean; role: string; geo: Shape; transparent?: boolean; outfits?: string[] }

// 沿 Y 轴从下往上放样。轮廓共享环，弯曲时没有两段圆柱的端盖或描边缝。
function profile(x: number, rings: [number, number][], depth = 1, z = 0, n = 16): Shape {
  const geo = new THREE.LatheGeometry(rings.map(([y, r]) => new THREE.Vector2(r, y)), n)
  return geo.scale(1, 1, depth).translate(x, 0, z)
}

function oval(x: number, y: number, z: number, rx: number, ry: number, rz: number, tilt = 0): Shape {
  return new THREE.SphereGeometry(1, 16, 10).scale(rx, ry, rz).rotateZ(tilt).translate(x, y, z)
}

function cord(points: Point[], r: number): Shape {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 16, r, 8)
}

function shade(g: Shape, value: number): Shape {
  g.userData.tint = value
  return g
}

const smooth = (lo: number, hi: number, y: number): number => THREE.MathUtils.smoothstep(y, lo, hi)

function parts(): Part[] {
  const out: Part[] = []
  const add = (role: string, list: Shape[], outfits?: string[], fringe = false): void => {
    if (list.some((g) => g.userData.tint != null)) {
      for (const g of list) {
        const rgb = new Float32Array(g.getAttribute('position').count * 3)
        rgb.fill(g.userData.tint ?? 1)
        g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
      }
    }
    const geo = mergeGeometries(list, false)
    if (!geo) throw new Error('角色部件合并失败 ' + role)
    out.push({ role, geo, transparent: role === 'face', outfits, fringe })
  }
  const head = (g: Shape): Shape => skin(g, 'head')
  const torso = (g: Shape): Shape => skin(g, 'spine', 'chest', (_, y) => smooth(0.66, 0.78, y))
  const sides = [-1, 1] as const
  const skinParts = [head(new THREE.SphereGeometry(HEAD_R, 36, 24).translate(...HEAD_C)),
    skin(profile(0, [[0.88, 0.068], [0.965, 0.069], [1.025, 0.082]]), 'neck', 'head', (_, y) => smooth(0.93, 1.01, y))]
  // 发际线从额头沿太阳穴绕到后脑。贴头的发壳在帽檐下仍连续，刘海只在摘帽时露出。
  const cap = new THREE.SphereGeometry(0.276, 40, 16, 0, Math.PI * 2, 0, 1)
  const hp = cap.getAttribute('position')
  const uv = cap.getAttribute('uv')
  for (let i = 0; i < hp.count; i++) {
    const a = uv.getX(i) * Math.PI * 2
    const back = smooth(-0.92, 0.93, -Math.sin(a))
    const theta = (1 - uv.getY(i)) * (0.812 + 1.26 * back)
    hp.setXYZ(i, -0.276 * Math.cos(a) * Math.sin(theta), 0.276 * Math.cos(theta), 0.276 * Math.sin(a) * Math.sin(theta))
  }
  cap.computeVertexNormals()
  const hair = [head(cap.translate(...HEAD_C))]
  const fringe = [head(oval(-0.092, 1.406, 0.149, 0.119, 0.043, 0.058, 0.31)),
    head(oval(0.093, 1.419, 0.156, 0.098, 0.039, 0.048, -0.33))]
  const shirt = [torso(profile(0, [[0.54, 0], [0.55, 0.146], [0.612, 0.178], [0.71, 0.171],
    [0.82, 0.19], [0.875, 0.19], [0.913, 0.163], [0.944, 0.087], [0.95, 0]], 0.81, 0, 24)),
    shade(torso(profile(0, [[0.921, 0.087], [0.938, 0.114], [0.959, 0.098], [0.962, 0.056]], 0.92)), 0.58)]
  const pants = [skin(profile(0, [[0.419, 0], [0.431, 0.102], [0.475, 0.168], [0.54, 0.178],
    [0.599, 0.18], [0.603, 0.15], [0.61, 0]], 0.83, 0, 24), 'hips'),
    shade(skin(profile(0, [[0.569, 0.174], [0.574, 0.185], [0.608, 0.185], [0.615, 0.162]], 0.84, 0, 24), 'hips'), 0.63)]
  const limb: Shape[] = []
  const glove: Shape[] = []
  const boot: Shape[] = []
  const straps: Shape[] = []
  const vest: Shape[] = []
  const scope: Shape[] = []
  for (const s of sides) {
    const side = s > 0 ? 'L' : 'R'
    const arm: BoneName = `upperArm${side}`
    const lower: BoneName = `foreArm${side}`
    const hand: BoneName = `hand${side}`
    const thigh: BoneName = `thigh${side}`
    const shin: BoneName = `shin${side}`
    const foot: BoneName = `foot${side}`
    const x = s * 0.19
    const f = s * 0.075
    skinParts.push(head(oval(s * 0.261, 1.184, -0.016, 0.033, 0.048, 0.034)))
    hair.push(head(oval(s * 0.242, 1.28, -0.008, 0.031, 0.082, 0.085, s * 0.28)))

    // 肩窝跟胸，袖山绕同一肩轴旋转。填入肩窝的体积不随抬臂角度变化。
    shirt.push(skin(oval(s * 0.161, 0.881, 0, 0.082, 0.067, 0.079), 'chest'),
      skin(profile(x, [[0.75, 0], [0.75, 0.063], [0.79, 0.064], [0.865, 0.073],
        [0.892, 0.072], [0.922, 0.063], [0.945, 0.041], [0.954, 0]]), arm),
      shade(skin(profile(x, [[0.744, 0.049], [0.748, 0.068], [0.767, 0.068], [0.77, 0.06]]), arm), 0.64))
    // 手腕、脚踝都穿过各自的骨骼枢轴；肘膝五圈渐变权重，关节外侧加厚以保留弯曲体积。
    limb.push(skin(profile(x, [[0.417, 0], [0.428, 0.026], [0.45, 0.029], [0.476, 0.031], [0.557, 0.036],
      [0.624, 0.034], [0.645, 0.036], [0.66, 0.041], [0.675, 0.036], [0.696, 0.034],
      [0.79, 0.039], [0.89, 0.04], [0.899, 0]]), lower, arm, (_, y) => smooth(0.61, 0.71, y)))
    glove.push(skin(oval(x, 0.413, 0.008, 0.056, 0.066, 0.057), hand),
      skin(oval(x - s * 0.035, 0.432, 0.043, 0.029, 0.038, 0.029, s * 0.47), hand),
      shade(skin(profile(x, [[0.446, 0.04], [0.45, 0.054], [0.478, 0.053], [0.486, 0.044], [0.486, 0.022]]),
        hand, lower, (_, y) => smooth(0.444, 0.475, y)), 0.83))
    pants.push(skin(profile(f, [[0.377, 0], [0.38, 0.077], [0.42, 0.083], [0.49, 0.095],
      [0.528, 0.084], [0.562, 0.049], [0.57, 0]], 1.26), thigh),
      shade(skin(profile(f, [[0.368, 0.058], [0.373, 0.081], [0.397, 0.084], [0.401, 0.076]], 1.26), thigh), 0.73))
    limb.push(skin(profile(f, [[0.031, 0], [0.05, 0.036], [0.114, 0.037], [0.19, 0.044],
      [0.23, 0.041], [0.25, 0.042], [0.27, 0.046], [0.29, 0.042], [0.31, 0.041],
      [0.41, 0.05], [0.5, 0.052], [0.51, 0]]), shin, thigh, (_, y) => smooth(0.213, 0.327, y)))
    // 鞋跟、鞋面、鞋底围绕同一个踝点，脚底恰好落在 y=0。
    boot.push(skin(oval(f, 0.058, 0.049, 0.068, 0.049, 0.119), foot),
      skin(profile(f, [[0.031, 0.058], [0.073, 0.064], [0.116, 0.06], [0.128, 0.055], [0.128, 0.027]], 1.09), foot),
      shade(skin(profile(f, [[0, 0], [0, 0.059], [0.008, 0.069], [0.028, 0.071], [0.036, 0.064], [0.037, 0]], 1.77, 0.05), foot), 0.45),
      shade(skin(profile(f, [[0.102, 0.058], [0.106, 0.067], [0.131, 0.066], [0.136, 0.037]], 1.06), foot), 0.74))

    const u = s * 0.093
    straps.push(torso(cord([[u, 0.645, 0.114], [u, 0.791, 0.132], [u, 0.876, 0.136],
      [u, 0.921, 0.079], [u, 0.928, -0.04], [u, 0.858, -0.134], [u, 0.6, -0.123]], 0.022)))
    vest.push(torso(cord([[u, 0.6, 0.126], [u, 0.78, 0.131], [u, 0.875, 0.136], [u, 0.93, 0.055], [u, 0.922, -0.04]], 0.016)))
    scope.push(torso(cord([[s * 0.075, 0.95, 0], [s * 0.086, 0.909, 0.119], [s * 0.066, 0.816, 0.148], [0, 0.77, 0.153]], 0.01)))
  }
  add('skin', skinParts)
  add('face', [head(new THREE.SphereGeometry(HEAD_R * 1.012, 36, 22, Math.PI / 2 - 1.2, 2.4, 0.8, 1.6).translate(...HEAD_C))])
  add('hair', hair)
  add('hair', fringe, undefined, true)
  add('shirt', shirt)
  add('pants', pants)
  add('limb', limb)
  add('glove', glove)
  add('boot', boot)

  // 日常、农夫、学生、工人、医生。沿用材质槽，以便项目里原有的换色和显隐继续生效。
  const straw = ['plain', 'farmer', 'doctor']
  add('hat', [head(profile(0, [[1.403, 0.15], [1.417, 0.41], [1.43, 0.412], [1.448, 0.288],
    [1.45, 0.211], [1.54, 0.194], [1.582, 0.165], [1.59, 0.118], [1.578, 0]], 0.96, 0, 36))], straw)
  add('hatBand', [head(profile(0, [[1.45, 0.214], [1.493, 0.207]], 0.96, 0, 36)),
    head(new THREE.TorusGeometry(0.409, 0.008, 6, 36).rotateX(Math.PI / 2).scale(1, 1, 0.96).translate(0, 1.424, 0))], straw)
  straps.push(torso(profile(0, [[0.584, 0.183], [0.619, 0.185], [0.697, 0.178], [0.706, 0.167]], 0.85, 0, 24)))
  add('pants', straps, ['farmer'])
  add('glove', sides.map((s) => torso(oval(s * 0.09, 0.692, 0.146, 0.014, 0.014, 0.009))), ['farmer'])
  add('hat', [head(profile(0, [[1.346, 0.262], [1.411, 0.237], [1.476, 0.182], [1.511, 0.123], [1.53, 0]], 1, 0, 28)),
    head(oval(0, 1.356, 0.208, 0.232, 0.021, 0.17))], ['kid'])
  add('hatBand', [head(oval(0, 1.529, 0, 0.026, 0.018, 0.026)),
    head(oval(0, 1.416, 0.229, 0.046, 0.04, 0.015))], ['kid'])
  add('shirt', [torso(oval(0, 0.752, -0.16, 0.162, 0.181, 0.104))], ['kid'])
  add('pants', vest, ['kid'])
  add('hat', [head(profile(0, [[1.33, 0.269], [1.365, 0.274], [1.448, 0.235], [1.505, 0.148], [1.521, 0]], 1, 0, 32)),
    head(oval(0, 1.335, 0.047, 0.299, 0.02, 0.325)), head(oval(0, 1.433, 0, 0.045, 0.112, 0.21))], ['worker'])
  add('hatBand', [head(profile(0, [[1.351, 0.276], [1.378, 0.273]], 1, 0, 32))], ['worker'])
  add('glove', [...vest.map((g) => g.clone()), torso(profile(0, [[0.648, 0.18], [0.686, 0.178]], 0.85, 0, 24))], ['worker'])
  scope.push(torso(cord([[0, 0.77, 0.153], [0.02, 0.698, 0.152], [0.09, 0.719, 0.14]], 0.01)),
    torso(oval(0.093, 0.72, 0.143, 0.035, 0.035, 0.014)))
  add('limb', scope, ['doctor'])
  add('glove', [torso(oval(0.093, 0.72, 0.156, 0.024, 0.024, 0.011))], ['doctor'])
  return out
}

// ── 动作 ──

type Rot = [number, number, number]
type PoseFn = (t: number) => { bones: Partial<Record<BoneName, Rot>>; hips?: [number, number, number] }

const PI = Math.PI
const sin = Math.sin
const cos = Math.cos
const TAU = PI * 2

/** 内置动作：名字 → 时长（秒）、只播一次（播完停在最后）、每一刻的姿态（各骨头相对绑定姿态的 XYZ 欧拉角，弧度） */
// 支撑脚在角色坐标里匀速向后，抵消身体前进；腾空脚平滑收回。根据两段腿的真实长度反解髋膝角。
function gaitPose(mode: keyof typeof KID_GAIT, t: number): ReturnType<PoseFn> {
  const { stride, duration, contact } = KID_GAIT[mode]
  const run = mode === 'run'
  const phase = t / duration
  const s = cos(TAU * phase)
  const swing = (run ? 0.78 : 0.4) * s
  const hip = run ? 0.423 + 0.091 * sin(TAU * (phase - contact / 2)) ** 4 : 0.475 + 0.036 * (1 - s * s)
  const bones: ReturnType<PoseFn>['bones'] = {
    upperArmL: [swing, 0, 0.12], upperArmR: [-swing, 0, -0.12],
    foreArmL: [run ? -1.23 : -0.31, 0, 0], foreArmR: [run ? -1.23 : -0.31, 0, 0],
    spine: [run ? 0.18 : 0.035, 0, 0], chest: [0, 0.08 * s, 0], head: [run ? -0.14 : -0.03, -0.06 * s, 0]
  }
  for (const side of ['L', 'R'] as const) {
    const u = (phase + (side === 'L' ? 0 : 0.5)) % 1
    const v = Math.max(0, (u - contact) / (1 - contact))
    const lift = sin(Math.PI * v) ** 2
    const z = stride / 1000 * (contact / 2 - u + v * v * (3 - 2 * v))
    const h = hip - 0.07 - (run ? 0.165 : 0.085) * lift
    const knee = Math.acos(Math.min(1, Math.max(-1, (h * h + z * z - 0.23 ** 2 - 0.22 ** 2) / (2 * 0.23 * 0.22))))
    const thigh = -Math.atan2(z, h) - Math.atan2(0.22 * sin(knee), 0.23 + 0.22 * cos(knee))
    bones['thigh' + side as BoneName] = [thigh, 0, 0]
    bones['shin' + side as BoneName] = [knee, 0, 0]
    bones['foot' + side as BoneName] = [-thigh - knee + lift * (run ? 0.45 : 0.18), 0, 0]
  }
  return { hips: [0, hip, 0], bones }
}

const CLIPS: Record<string, { dur: number; once?: boolean; cn: string; pose: PoseFn }> = {
  idle: {
    dur: 2.4,
    cn: '站着（呼吸）',
    pose: (t) => {
      const b = sin((t / 2.4) * TAU)
      return {
        bones: {
          chest: [0.02 * b, 0, 0],
          head: [0.02 * b, 0, 0.025 * sin((t / 2.4) * TAU + 1)],
          'upperArmL': [0, 0, 0.12 + 0.02 * b],
          'upperArmR': [0, 0, -0.12 - 0.02 * b],
          'foreArmL': [-0.12, 0, 0],
          'foreArmR': [-0.12, 0, 0]
        },
        hips: [0, 0.52, 0]
      }
    }
  },
  talk: {
    dur: 2.0,
    cn: '说话（手比划）',
    pose: (t) => {
      const p = (t / 2.0) * TAU
      return {
        bones: {
          head: [0.05 * sin(p * 2), 0.08 * sin(p), 0.03 * sin(p + 1)],
          chest: [0, 0.06 * sin(p), 0],
          'upperArmL': [-0.35 - 0.15 * sin(p), 0, 0.3 + 0.1 * sin(p * 2)],
          'foreArmL': [-0.9 - 0.35 * sin(p * 2 + 0.5), 0, 0],
          'upperArmR': [-0.25 - 0.1 * sin(p + 2), 0, -0.25],
          'foreArmR': [-0.6 - 0.3 * sin(p * 2 + 2), 0, 0]
        }
      }
    }
  },
  walk: { dur: KID_GAIT.walk.duration, cn: '走路', pose: (t) => gaitPose('walk', t) },
  run: { dur: KID_GAIT.run.duration, cn: '跑步', pose: (t) => gaitPose('run', t) },
  panic: {
    dur: 0.5,
    cn: '慌了（举手乱挥、发抖）',
    pose: (t) => {
      const p = (t / 0.5) * TAU
      return {
        bones: {
          'upperArmL': [-0.2 + 0.25 * sin(p * 2), 0, 2.25 + 0.186 * sin(p)],
          'upperArmR': [-0.2 + 0.25 * sin(p * 2 + 1), 0, -2.25 - 0.186 * sin(p + PI)],
          'foreArmL': [-0.3 + 0.3 * sin(p + 0.6), 0, 0.2],
          'foreArmR': [-0.3 + 0.3 * sin(p + 2.2), 0, -0.2],
          head: [-0.08, 0.15 * sin(p * 2), 0.1 * sin(p * 2 + 1)],
          chest: [0, 0, 0.05 * sin(p * 2)],
          'thighL': [-0.15, 0, 0.05],
          'thighR': [-0.15, 0, -0.05],
          'shinL': [0.3, 0, 0],
          'shinR': [0.3, 0, 0]
        },
        hips: [0.012 * sin(p * 4), 0.515 + 0.004 * sin(p * 4), 0]
      }
    }
  },
  scared: {
    dur: 0.4,
    cn: '害怕（缩成一团发抖）',
    pose: (t) => {
      const p = (t / 0.4) * TAU
      const j = 0.04 * sin(p * 3)
      return {
        bones: {
          spine: [0.3, 0, 0],
          head: [0.2 + j, 0, j],
          'upperArmL': [-1.4, 0, 0.5],
          'upperArmR': [-1.4, 0, -0.5],
          'foreArmL': [-1.6, 0, 0],
          'foreArmR': [-1.6, 0, 0],
          'thighL': [-0.5, 0, 0.1],
          'thighR': [-0.5, 0, -0.1],
          'shinL': [0.9, 0, 0],
          'shinR': [0.9, 0, 0],
          'footL': [-0.4, 0, 0],
          'footR': [-0.4, 0, 0]
        },
        hips: [0.008 * sin(p * 5), 0.477, 0]
      }
    }
  },
  wave: {
    dur: 1.0,
    cn: '挥手',
    pose: (t) => {
      const p = (t / 1.0) * TAU
      return {
        bones: {
          'upperArmR': [0, 0, -2.31],
          'foreArmR': [0, 0, -0.35 * sin(p * 2)],
          'upperArmL': [0, 0, 0.12],
          head: [0, 0, 0.08],
          chest: [0, 0, 0.04]
        }
      }
    }
  },
  point: {
    dur: 1.6,
    cn: '指向（讲解）',
    pose: (t) => {
      const b = sin((t / 1.6) * TAU)
      return {
        bones: {
          'upperArmR': [-1.35 + 0.04 * b, 0, -0.55],
          'foreArmR': [-0.15, 0, 0],
          'upperArmL': [0, 0, 0.18],
          'foreArmL': [-0.4, 0, 0],
          head: [0, -0.35, 0],
          chest: [0, -0.15, 0]
        }
      }
    }
  },
  shrug: {
    dur: 1.4,
    cn: '摊手（耸肩）',
    pose: (t) => {
      const k = sin(Math.min(1, t / 0.4) * (PI / 2))
      return {
        bones: {
          'upperArmL': [-0.3 * k, 0, 0.55 * k],
          'upperArmR': [-0.3 * k, 0, -0.55 * k],
          'foreArmL': [-1.2 * k, 0, 0.5 * k],
          'foreArmR': [-1.2 * k, 0, -0.5 * k],
          head: [0, 0, 0.18 * k],
          chest: [0, 0, 0]
        },
        hips: [0, 0.52, 0]
      }
    }
  },
  think: {
    dur: 2.4,
    cn: '托腮思考',
    pose: (t) => {
      const b = sin((t / 2.4) * TAU)
      return {
        bones: {
          'upperArmR': [-1, 0, 0.07],
          'foreArmR': [-1.95, 0, 0.38],
          'upperArmL': [-0.5, 0, 0.35],
          'foreArmL': [-1.6, 0.4, 0],
          head: [0.08, 0, 0.14 + 0.03 * b]
        }
      }
    }
  },
  cheer: {
    dur: 0.8,
    cn: '欢呼（举手蹦）',
    pose: (t) => {
      const p = (t / 0.8) * TAU
      const up = Math.abs(sin(p / 2))
      return {
        bones: {
          'upperArmL': [0, 0, 2.31 + 0.12 * sin(p)],
          'upperArmR': [0, 0, -2.31 - 0.12 * sin(p)],
          'foreArmL': [0, 0, 0.2],
          'foreArmR': [0, 0, -0.2],
          head: [-0.15, 0, 0],
          'thighL': [-0.2 * up, 0, 0],
          'thighR': [-0.2 * up, 0, 0],
          'shinL': [0.4 * up, 0, 0],
          'shinR': [0.4 * up, 0, 0]
        },
        hips: [0, 0.52 + 0.12 * up, 0]
      }
    }
  },
  dizzy: {
    dur: 1.6,
    cn: '晕乎乎（摇晃）',
    pose: (t) => {
      const p = (t / 1.6) * TAU
      return {
        bones: {
          head: [0.12 * sin(p), 0, 0.14 * cos(p)],
          spine: [0.04 * cos(p), 0, 0.1 * sin(p)],
          'upperArmL': [0, 0, 0.35 + 0.1 * sin(p)],
          'upperArmR': [0, 0, -0.35 - 0.1 * cos(p)],
          'foreArmL': [-0.3, 0, 0],
          'foreArmR': [-0.3, 0, 0],
          'thighL': [-0.1, 0, 0.05],
          'thighR': [-0.1, 0, -0.05],
          'shinL': [0.2, 0, 0],
          'shinR': [0.2, 0, 0],
          'footL': [-0.1, 0, 0],
          'footR': [-0.1, 0, 0]
        },
        hips: [0.03 * sin(p), 0.518, 0.02 * cos(p)]
      }
    }
  },
  phone: {
    dur: 1.4, cn: '打电话',
    pose: (t) => ({
      bones: {
        upperArmR: [-0.32, 0, -1.92], foreArmR: [0, 0, -1.8],
        upperArmL: [-0.65, 0, 0.3], foreArmL: [-0.54 + 0.28 * sin(t * TAU / 1.4), 0, 0],
        head: [0.025 * sin(t * TAU / 1.4), -0.07, 0.05]
      }
    })
  },
  stop: {
    dur: 1.1, cn: '拦住来人',
    pose: (t) => ({
      bones: {
        upperArmR: [-0.4, 0, -1.53], foreArmR: [-0.16, 0, -0.24], handR: [0, 0, -0.74],
        upperArmL: [-1.37, 0, 0.55], foreArmL: [-0.35, 0, 0.1],
        head: [0, 0.22 * sin(t * TAU / 1.1), 0], chest: [-0.07, 0, 0]
      }
    })
  },
  coverNose: {
    dur: 1.2,
    cn: '捂鼻子（另一只手扇臭味）',
    pose: (t) => {
      const p = (t / 1.2) * TAU
      return {
        bones: {
          'upperArmR': [-1.826, 0, 0.222],
          'foreArmR': [-0.618, 0, 0.248],
          'upperArmL': [-1.0, 0, 0.55 + 0.35 * sin(p * 2)],
          'foreArmL': [-0.9, 0, 0.2 * sin(p * 2)],
          spine: [-0.1, 0, 0],
          head: [0.16, -0.04, 0]
        }
      }
    }
  },
  fallBack: {
    dur: 1.0,
    once: true,
    cn: '往后倒（摔倒，只播一次）',
    pose: (t) => {
      const u = Math.min(1, t / 0.75)
      const e = u * u
      return {
        bones: {
          hips: [-1.45 * e, 0, 0],
          'upperArmL': [-0.4, 0, 2.4 * Math.min(1, u * 2)],
          'upperArmR': [-0.4, 0, -2.4 * Math.min(1, u * 2)],
          'foreArmL': [-0.4, 0, 0],
          'foreArmR': [-0.4, 0, 0],
          'thighL': [-1.1 * e, 0, 0.1],
          'thighR': [-0.8 * e, 0, -0.1],
          'shinL': [0.3 * e, 0, 0],
          'shinR': [0.6 * e, 0, 0],
          head: [0.35 * e, 0, 0]
        },
        hips: [0, 0.52 - 0.34 * e, -0.15 * e]
      }
    }
  },
  flail: {
    dur: 0.6,
    cn: '扑腾（掉进水里 / 坑里）',
    pose: (t) => {
      const p = (t / 0.6) * TAU
      return {
        bones: {
          'upperArmL': [-0.3 * sin(p), 0, 1.5 + 0.5 * sin(p)],
          'upperArmR': [-0.3 * sin(p + PI), 0, -1.5 - 0.5 * sin(p + PI)],
          'foreArmL': [-0.6 - 0.4 * sin(p + 1), 0, 0],
          'foreArmR': [-0.6 - 0.4 * sin(p + 2.5), 0, 0],
          head: [-0.1, 0.12 * sin(p), 0.1 * sin(p + 1)],
          chest: [0, 0, 0.06 * sin(p)]
        },
        hips: [0, 0.52 + 0.03 * sin(p * 2), 0]
      }
    }
  },
  jump: {
    dur: 0.9,
    cn: '原地跳',
    pose: (t) => {
      const u = (t / 0.9) % 1
      const flight = THREE.MathUtils.clamp((u - 0.18) / 0.64, 0, 1)
      const air = 4 * flight * (1 - flight)
      const crouch = sin(Math.min(1, Math.min(u, 1 - u) / 0.18) * PI)
      return {
        bones: {
          'thighL': [-0.5 * crouch - 0.2 * air, 0, 0],
          'thighR': [-0.5 * crouch - 0.2 * air, 0, 0],
          'shinL': [1.0 * crouch + 0.3 * air, 0, 0],
          'shinR': [1.0 * crouch + 0.3 * air, 0, 0],
          'upperArmL': [0, 0, 0.3 + 1.6 * air],
          'upperArmR': [0, 0, -0.3 - 1.6 * air]
        },
        hips: [0, 0.07 + 0.45 * cos(0.5 * crouch) + 0.35 * air, 0]
      }
    }
  },
  sitGround: {
    dur: 2.0,
    cn: '坐在地上',
    pose: (t) => {
      const b = sin((t / 2) * TAU)
      return {
        bones: {
          'thighL': [-1.61, 0, 0.15],
          'thighR': [-1.61, 0, -0.15],
          'shinL': [0.245, 0, 0],
          'shinR': [0.245, 0, 0],
          spine: [-0.1 + 0.02 * b, 0, 0],
          'upperArmL': [0.35, 0, 0.39],
          'upperArmR': [0.35, 0, -0.39]
        },
        hips: [0, 0.129, 0]
      }
    }
  }
}

export const TOON_KID_CLIPS: ReadonlyArray<{ id: string; label: string; once: boolean; dur: number }> = Object.entries(CLIPS).map(([id, c]) => ({
  id,
  label: c.cn,
  once: Boolean(c.once),
  dur: c.dur
}))

const ALL_BONES = BONES.map((b) => b.name)

function buildClip(name: string): THREE.AnimationClip {
  const spec = CLIPS[name] as (typeof CLIPS)[string]
  const fps = name === 'run' ? 90 : 30
  const n = Math.max(2, Math.round(spec.dur * fps) + 1)
  const times = new Float32Array(n)
  const quats = new Map<BoneName, Float32Array>(ALL_BONES.map((b) => [b, new Float32Array(n * 4)]))
  const hipsPos = new Float32Array(n * 3)
  const e = new THREE.Euler()
  const q = new THREE.Quaternion()
  for (let i = 0; i < n; i += 1) {
    const t = (i / (n - 1)) * spec.dur
    times[i] = t
    const p = spec.pose(t)
    for (const bone of ALL_BONES) {
      const r = p.bones[bone] ?? [0, 0, 0]
      e.set(r[0], r[1], r[2], 'XYZ')
      q.setFromEuler(e)
      ;(quats.get(bone) as Float32Array).set([q.x, q.y, q.z, q.w], i * 4)
    }
    const h = p.hips ?? [0, 0.52, 0]
    // hips 是 root 的子骨头：位置相对 root（root 在原点）
    hipsPos.set(h, i * 3)
  }
  const tracks: THREE.KeyframeTrack[] = ALL_BONES.map((bone) => new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, quats.get(bone) as Float32Array))
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, hipsPos))
  const clip = new THREE.AnimationClip(name, spec.dur, tracks)
  clip.userData = { once: Boolean(spec.once), label: spec.cn }
  return clip
}

/** 生成一份「简笔小人」：一个 Group（骨骼 + 几块蒙皮网格）+ 全部内置动作 */
export function buildToonKid(): { root: THREE.Group; clips: THREE.AnimationClip[] } {
  const root = new THREE.Group()
  root.name = 'toon-kid'
  const bones = new Map<BoneName, THREE.Bone>()
  for (const b of BONES) {
    const bone = new THREE.Bone()
    bone.name = b.name
    const parent = b.parent ? (BONES.find((x) => x.name === b.parent) as (typeof BONES)[number]) : null
    bone.position.set(b.at[0] - (parent?.at[0] ?? 0), b.at[1] - (parent?.at[1] ?? 0), b.at[2] - (parent?.at[2] ?? 0))
    bones.set(b.name, bone)
    if (b.parent) (bones.get(b.parent) as THREE.Bone).add(bone)
  }
  const rootBone = bones.get('root') as THREE.Bone
  root.add(rootBone)
  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(BONES.map((b) => bones.get(b.name) as THREE.Bone))
  for (const part of parts()) {
    part.geo.computeBoundingBox()
    part.geo.computeBoundingSphere()
    const material = new THREE.MeshBasicMaterial({ name: part.role, transparent: Boolean(part.transparent) })
    const mesh = new THREE.SkinnedMesh(part.geo, material)
    mesh.name = part.outfits ? part.role + '-' + part.outfits[0] : part.role
    if (part.fringe) {
      mesh.userData.fringe = true
      mesh.name = 'fringe'
    }
    if (part.outfits) mesh.userData.kidOutfits = part.outfits
    mesh.userData.role = part.role
    mesh.frustumCulled = false
    root.add(mesh)
    mesh.bind(skeleton)
  }
  return { root, clips: Object.keys(CLIPS).map((name) => buildClip(name)) }
}
