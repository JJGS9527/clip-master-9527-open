/**
 * 「钉到画面上」（CameraTracker 的 Pin）：摄像机视角里把平面的角拖到画面上对应的地方，平面自己摆好位置、朝向、大小。
 * 纯函数（不碰界面，three.js 只拿来做矩阵 / 四元数）：Levenberg–Marquardt 解平面的位姿，让钉住的角投到钉的位置。
 * 按钉了几个、在几帧上钉，解的东西不一样（一帧画面上远近和大小分不开，见 pinMode）：
 *   1 个                 → 只在画面里平移（沿这一帧摄像机的左右 / 上下，远近不变）；
 *   同一帧 2 个           → 平移 + 绕视线转 + 缩放；
 *   同一帧 3 个以上 / 不够 → 位置 + 朝向（大小不变）；
 *   两帧以上、4 个以上    → 位置 + 朝向 + 大小（摄像机挪过地方，远近解得出来）。
 * 「推远拉近」（depthSlide）绕摄像机中心整体缩放：画面上看着不变，远近和大小一起变 —— 一帧钉不出远近时手动定。
 *
 * 坐标：世界坐标（毫米 = 画面像素）。平面的位姿按世界算（中心、旋转四元数、等比缩放），最后换回父级里的参数；
 * 每个钉记下钉的那一帧的摄像机和父级矩阵（平面在动的组里时，各帧的父级不一样）。
 * 投影和渲染同一个针孔模型：焦距像素 = 焦距 mm / 36 × 画面宽，主点在画面中心，画面像素左上角原点、y 朝下。
 */
import * as THREE from 'three'

export type V3 = [number, number, number]
/** 4×4 矩阵，按列存（three.js Matrix4.elements） */
export type Mat4 = number[]
/** 钉的那一帧的摄像机：R 摄像机 → 世界（3×3 按行，看向 −Z）、中心 C（世界）、焦距 f（画面像素） */
export type PinCamera = { R: number[]; C: V3; f: number }
/** 一个钉：第 corner 个角（0 左上、1 右上、2 右下、3 左下）在第 frame 帧应该在画面的 (u, v) */
export type Pin = { corner: number; frame: number; u: number; v: number; cam: PinCamera; parent: Mat4 }
/** 平面在世界里的位姿：中心、旋转（四元数 x y z w）、等比缩放 */
export type WorldPose = { c: V3; q: [number, number, number, number]; s: number }
export type PinMode = 'move' | 'roll' | 'pose' | 'pose+scale'
export type LocalTransform = { position: V3; rotation: V3; scale: number }

const DEG = Math.PI / 180

/** 按钉的个数、帧数定解哪些量（见文件头） */
export function pinMode(pins: readonly Pin[]): PinMode {
  const frames = new Set(pins.map((pin) => pin.frame)).size
  if (pins.length <= 1) return 'move'
  if (frames === 1 && pins.length === 2) return 'roll'
  if (frames >= 2 && pins.length >= 4) return 'pose+scale'
  return 'pose'
}

export const PIN_MODE_LABEL: Record<PinMode, string> = {
  move: '只平移',
  roll: '平移 + 转 + 缩放',
  pose: '位置 + 朝向',
  'pose+scale': '位置 + 朝向 + 大小'
}

function poseMatrix(p: WorldPose): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(...p.c), new THREE.Quaternion(...p.q), new THREE.Vector3(p.s, p.s, p.s))
}

function decompose(m: THREE.Matrix4): { c: V3; q: [number, number, number, number]; s: number } {
  const c = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const s = new THREE.Vector3()
  m.decompose(c, q, s)
  return { c: [c.x, c.y, c.z], q: [q.x, q.y, q.z, q.w], s: (s.x + s.y + s.z) / 3 }
}

/** 父级里的参数（位置毫米、旋转度 YXZ、缩放 1 = 原大）→ 世界里的位姿 */
export function worldPoseOf(parent: Mat4, local: LocalTransform): WorldPose {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(local.rotation[0] * DEG, local.rotation[1] * DEG, local.rotation[2] * DEG, 'YXZ'))
  const L = new THREE.Matrix4().compose(new THREE.Vector3(...local.position), q, new THREE.Vector3(local.scale, local.scale, local.scale))
  return decompose(new THREE.Matrix4().fromArray(parent).multiply(L))
}

/** 世界里的位姿 → 父级里的参数 */
export function localParamsOf(parent: Mat4, pose: WorldPose): LocalTransform {
  const L = new THREE.Matrix4().fromArray(parent).invert().multiply(poseMatrix(pose))
  const d = decompose(L)
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(...d.q), 'YXZ')
  return { position: d.c, rotation: [e.x / DEG, e.y / DEG, e.z / DEG], scale: d.s }
}

/** 世界点投到这个摄像机的画面上（画面像素）；在摄像机背后返回 null */
export function projectPin(cam: PinCamera, X: V3, size: { width: number; height: number }): { u: number; v: number } | null {
  const d = [X[0] - cam.C[0], X[1] - cam.C[1], X[2] - cam.C[2]]
  const R = cam.R
  const xc = (R[0] as number) * (d[0] as number) + (R[3] as number) * (d[1] as number) + (R[6] as number) * (d[2] as number)
  const yc = (R[1] as number) * (d[0] as number) + (R[4] as number) * (d[1] as number) + (R[7] as number) * (d[2] as number)
  const zc = (R[2] as number) * (d[0] as number) + (R[5] as number) * (d[1] as number) + (R[8] as number) * (d[2] as number)
  if (!(zc < -1e-6)) return null
  return { u: size.width / 2 + (cam.f * xc) / -zc, v: size.height / 2 - (cam.f * yc) / -zc }
}

/** 推远拉近：绕摄像机中心整体缩放 k 倍（画面上看着不变） */
export function depthSlide(pose: WorldPose, center: V3, k: number): WorldPose {
  return {
    c: [center[0] + (pose.c[0] - center[0]) * k, center[1] + (pose.c[1] - center[1]) * k, center[2] + (pose.c[2] - center[2]) * k],
    q: pose.q,
    s: pose.s * k
  }
}

/** 小方阵解线性方程（部分主元高斯消元）；奇异返回 null */
function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i] as number])
  for (let col = 0; col < n; col += 1) {
    let piv = col
    for (let r = col + 1; r < n; r += 1) if (Math.abs((M[r] as number[])[col] as number) > Math.abs((M[piv] as number[])[col] as number)) piv = r
    const pr = M[piv] as number[]
    if (Math.abs(pr[col] as number) < 1e-300) return null
      ;[M[col], M[piv]] = [pr, M[col] as number[]]
    const row = M[col] as number[]
    for (let r = col + 1; r < n; r += 1) {
      const rr = M[r] as number[]
      const k = (rr[col] as number) / (row[col] as number)
      if (!k) continue
      for (let c = col; c <= n; c += 1) rr[c] = (rr[c] as number) - k * (row[c] as number)
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r -= 1) {
    const row = M[r] as number[]
    let s = row[n] as number
    for (let c = r + 1; c < n; c += 1) s -= (row[c] as number) * (x[c] as number)
    x[r] = s / (row[r] as number)
  }
  return x.every(Number.isFinite) ? x : null
}

export type PinSolve = { pose: WorldPose; rmsPx: number; mode: PinMode; iterations: number }

/**
 * 解位姿：从 base 出发，让每个钉的那个角（世界 = 那一帧的父级 · 参考父级⁻¹ · 平面位姿 · 角）投到钉的位置。
 * corners = 四个角在平面自己坐标里的位置（左上、右上、右下、左下，已经含图的宽高和锚点）；parentRef = 现在这一帧的父级矩阵
 */
export function solvePins(
  base: WorldPose,
  corners: readonly V3[],
  parentRef: Mat4,
  pins: readonly Pin[],
  size: { width: number; height: number }
): PinSolve {
  const mode = pinMode(pins)
  if (!pins.length) return { pose: base, rmsPx: 0, mode, iterations: 0 }
  const refInv = new THREE.Matrix4().fromArray(parentRef).invert()
  const toWorld = pins.map((pin) => new THREE.Matrix4().fromArray(pin.parent).multiply(refInv))
  const local = corners.map((c) => new THREE.Vector3(...c))
  // 最后一个钉的那一帧摄像机：平移、绕视线转按它的轴；平移量按平面离它的距离缩放（参数都是 0.1 量级，LM 好收敛）
  const ref = (pins[pins.length - 1] as Pin).cam
  const right = new THREE.Vector3(ref.R[0], ref.R[3], ref.R[6])
  const up = new THREE.Vector3(ref.R[1], ref.R[4], ref.R[7])
  const fwd = new THREE.Vector3(-(ref.R[2] as number), -(ref.R[5] as number), -(ref.R[8] as number))
  const c0 = new THREE.Vector3(...base.c)
  const dist = Math.max(1, c0.distanceTo(new THREE.Vector3(...ref.C)))
  const q0 = new THREE.Quaternion(...base.q)
  const n = mode === 'move' ? 2 : mode === 'roll' ? 4 : mode === 'pose' ? 6 : 7
  const poseAt = (x: number[]): WorldPose => {
    const c = c0.clone()
    let q = q0.clone()
    let s = base.s
    if (mode === 'move' || mode === 'roll') {
      c.addScaledVector(right, (x[0] as number) * dist).addScaledVector(up, (x[1] as number) * dist)
      if (mode === 'roll') {
        q = new THREE.Quaternion().setFromAxisAngle(fwd, x[2] as number).multiply(q)
        s *= Math.exp(x[3] as number)
      }
    } else {
      c.add(new THREE.Vector3(x[0] as number, x[1] as number, x[2] as number).multiplyScalar(dist))
      const w = new THREE.Vector3(x[3] as number, x[4] as number, x[5] as number)
      const angle = w.length()
      if (angle > 1e-12) q = new THREE.Quaternion().setFromAxisAngle(w.divideScalar(angle), angle).multiply(q)
      if (mode === 'pose+scale') s *= Math.exp(x[6] as number)
    }
    return { c: [c.x, c.y, c.z], q: [q.x, q.y, q.z, q.w], s }
  }
  const residuals = (x: number[]): number[] => {
    const W = poseMatrix(poseAt(x))
    const out: number[] = []
    pins.forEach((pin, j) => {
      const p = (local[pin.corner] as THREE.Vector3).clone().applyMatrix4(W).applyMatrix4(toWorld[j] as THREE.Matrix4)
      const uv = projectPin(pin.cam, [p.x, p.y, p.z], size)
      // 角跑到摄像机背后：给一个很大的误差把它推回来
      out.push(uv ? uv.u - pin.u : 1e4, uv ? uv.v - pin.v : 1e4)
    })
    return out
  }
  const cost = (r: number[]): number => r.reduce((sum, v) => sum + v * v, 0)
  let x = new Array<number>(n).fill(0)
  let r = residuals(x)
  let c = cost(r)
  let lambda = 1e-3
  let iterations = 0
  for (; iterations < 80; iterations += 1) {
    // 数值雅可比（中心差分）
    const h = 1e-6
    const J: number[][] = r.map(() => new Array<number>(n).fill(0))
    for (let k = 0; k < n; k += 1) {
      const xp = x.slice()
      const xm = x.slice()
      xp[k] = (xp[k] as number) + h
      xm[k] = (xm[k] as number) - h
      const rp = residuals(xp)
      const rm = residuals(xm)
      for (let i = 0; i < r.length; i += 1) (J[i] as number[])[k] = ((rp[i] as number) - (rm[i] as number)) / (2 * h)
    }
    const A: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0))
    const g = new Array<number>(n).fill(0)
    for (let i = 0; i < r.length; i += 1) {
      const Ji = J[i] as number[]
      for (let a = 0; a < n; a += 1) {
        g[a] = (g[a] as number) + (Ji[a] as number) * (r[i] as number)
        for (let b = 0; b < n; b += 1) (A[a] as number[])[b] = ((A[a] as number[])[b] as number) + (Ji[a] as number) * (Ji[b] as number)
      }
    }
    // 钉不够、有的量解不出来时（方程比未知数少）对角线是 0：加一点点保底，走最短的那一步
    const trace = A.reduce((sum, row, i) => sum + (row[i] as number), 0)
    const floor = Math.max(1e-12, (trace / n) * 1e-6)
    let improved = false
    let converged = false
    for (let tries = 0; tries < 12; tries += 1) {
      const Ad = A.map((row, i) => row.map((v, j) => (i === j ? v + lambda * (v + floor) : v)))
      const step = solveLinear(Ad, g.map((v) => -v))
      if (!step) {
        lambda *= 4
        continue
      }
      const xn = x.map((v, i) => v + (step[i] as number))
      const rn = residuals(xn)
      const cn = cost(rn)
      if (cn < c) {
        converged = c - cn < 1e-10 * (1 + c)
        x = xn
        r = rn
        c = cn
        lambda = Math.max(1e-9, lambda / 3)
        improved = true
        break
      }
      lambda *= 4
    }
    if (!improved || converged || c < 1e-10) break
  }
  return { pose: poseAt(x), rmsPx: Math.sqrt(c / Math.max(1, pins.length)), mode, iterations }
}
