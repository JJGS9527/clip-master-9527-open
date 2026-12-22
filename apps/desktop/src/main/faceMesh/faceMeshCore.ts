/**
 * 五官识别（478 点人脸关键点）的纯函数部分：只依赖 JS 本身，worker 线程和自检脚本直接用。
 *
 * 跟踪方式照 MediaPipe Face Landmarker：
 * - 第一帧（或跟丢之后）用 YuNet 找脸框，框中心、长边 × 1.5 定一个方形裁剪框；
 * - 之后每帧用**上一帧的点**定裁剪框：两眼外角（33 → 263）定旋转、转正之后的外接框长边 × 1.5；
 * - 裁剪框里的画面双线性取样成 256 × 256（框伸出画面的部分补黑），送关键点网络，
 *   输出的 478 个点（裁剪图坐标）按同一个仿射换回原图；网络自带的「有没有脸」分数 < 0.5 就当跟丢。
 *
 * 坐标一律是「边坐标」：画面占 [0, W] × [0, H]，第 i 个像素的中心在 i + 0.5。除以宽高就是源画面归一化坐标，
 * 和引擎那边（fxFace.ts）的约定一致。
 *
 * 平滑：零相位的 One Euro（前后各跑一遍取平均，不滞后），截止频率随速度变 —— 慢的时候狠狠去抖
 * （大眼、瘦脸是局部放大，点抖 1 像素放大出来就是 2 像素），快的时候放开（转头、张嘴不拖影）。
 * 嘴唇和眼睛的点放得更开：说话、眨眼本来就快。
 */

export const MESH_INPUT = 256

export type Roi = { cx: number; cy: number; size: number; angle: number }

/** 裁剪图边坐标 (u, v) → 原图边坐标：x = a·u − b·v + tx，y = b·u + a·v + ty */
export function cropAffine(roi: Roi): [number, number, number, number] {
  const k = roi.size / MESH_INPUT
  const a = Math.cos(roi.angle) * k
  const b = Math.sin(roi.angle) * k
  const half = MESH_INPUT / 2
  return [a, b, roi.cx - a * half + b * half, roi.cy - b * half - a * half]
}

/** RGB24 帧（w × h）→ 关键点网络的输入（256 × 256 × 3，RGB，0–1，NHWC），双线性取样，框外补黑 */
export function sampleCrop(rgb: Uint8Array, w: number, h: number, roi: Roi, out: Float32Array): void {
  const [a, b, tx, ty] = cropAffine(roi)
  let o = 0
  for (let j = 0; j < MESH_INPUT; j += 1) {
    const v = j + 0.5
    for (let i = 0; i < MESH_INPUT; i += 1) {
      const u = i + 0.5
      // 边坐标 → 像素下标坐标（减半个像素）再双线性
      const x = a * u - b * v + tx - 0.5
      const y = b * u + a * v + ty - 0.5
      const x0 = Math.floor(x)
      const y0 = Math.floor(y)
      const fx = x - x0
      const fy = y - y0
      let r = 0
      let g = 0
      let bl = 0
      for (let dy = 0; dy < 2; dy += 1) {
        const yy = y0 + dy
        if (yy < 0 || yy >= h) continue
        const wy = dy ? fy : 1 - fy
        for (let dx = 0; dx < 2; dx += 1) {
          const xx = x0 + dx
          if (xx < 0 || xx >= w) continue
          const wt = wy * (dx ? fx : 1 - fx)
          const p = (yy * w + xx) * 3
          r += rgb[p] * wt
          g += rgb[p + 1] * wt
          bl += rgb[p + 2] * wt
        }
      }
      out[o] = r / 255
      out[o + 1] = g / 255
      out[o + 2] = bl / 255
      o += 3
    }
  }
}

/** 网络输出（478 × 3，裁剪图坐标）→ 原图边坐标（478 × 2） */
export function meshToFrame(raw: ArrayLike<number>, roi: Roi, out: Float32Array): void {
  const [a, b, tx, ty] = cropAffine(roi)
  for (let i = 0; i < 478; i += 1) {
    const u = Number(raw[i * 3])
    const v = Number(raw[i * 3 + 1])
    out[i * 2] = a * u - b * v + tx
    out[i * 2 + 1] = b * u + a * v + ty
  }
}

/** YuNet 的脸框（边坐标像素）→ 裁剪框：框中心、长边 × 1.5、不转（下一步用点细化一次就转正了） */
export function roiFromBox(x: number, y: number, w: number, h: number): Roi {
  return { cx: x + w / 2, cy: y + h / 2, size: 1.5 * Math.max(w, h), angle: 0 }
}

/** 上一帧的点 → 这一帧的裁剪框（MediaPipe 的 landmarks → ROI：眼线定旋转，转正后的外接框长边 × 1.5） */
export function roiFromPoints(pts: Float32Array): Roi {
  const angle = Math.atan2(pts[263 * 2 + 1] - pts[33 * 2 + 1], pts[263 * 2] - pts[33 * 2])
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  let u0 = Number.POSITIVE_INFINITY
  let u1 = Number.NEGATIVE_INFINITY
  let v0 = Number.POSITIVE_INFINITY
  let v1 = Number.NEGATIVE_INFINITY
  for (let i = 0; i < 478; i += 1) {
    const x = pts[i * 2]
    const y = pts[i * 2 + 1]
    const u = x * c + y * s
    const v = -x * s + y * c
    if (u < u0) u0 = u
    if (u > u1) u1 = u
    if (v < v0) v0 = v
    if (v > v1) v1 = v
  }
  const uc = (u0 + u1) / 2
  const vc = (v0 + v1) / 2
  return { cx: uc * c - vc * s, cy: uc * s + vc * c, size: 1.5 * Math.max(u1 - u0, v1 - v0), angle }
}

/** 点的外接框大小（像素）：太小（< 12）多半是认错 */
export function pointsExtent(pts: Float32Array): number {
  let x0 = Number.POSITIVE_INFINITY
  let x1 = Number.NEGATIVE_INFINITY
  let y0 = Number.POSITIVE_INFINITY
  let y1 = Number.NEGATIVE_INFINITY
  for (let i = 0; i < 478; i += 1) {
    x0 = Math.min(x0, pts[i * 2])
    x1 = Math.max(x1, pts[i * 2])
    y0 = Math.min(y0, pts[i * 2 + 1])
    y1 = Math.max(y1, pts[i * 2 + 1])
  }
  return Math.max(x1 - x0, y1 - y0)
}

export const sigmoid = (v: number): number => 1 / (1 + Math.exp(-v))

// ── 平滑 ──────────────────────────────────────────────────────────────

const LIP_POINTS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185, 78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
const EYE_POINTS = [
  33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398,
  468, 469, 470, 471, 472, 473, 474, 475, 476, 477
]

/** 每个点的 One Euro 参数：[最低截止频率 Hz, 速度系数（单位：脸宽 / 秒）] */
function pointParams(): Array<[number, number]> {
  const out: Array<[number, number]> = new Array(478).fill(null).map(() => [1.2, 3] as [number, number])
  for (const i of EYE_POINTS) out[i] = [2.5, 5]
  // 嘴唇放得最开：说话一张一合只有三四帧，平滑狠了「大嘴」就跟不上口型（实测 3 Hz 时张嘴峰值被压掉三成）
  for (const i of LIP_POINTS) out[i] = [6, 8]
  return out
}

const PARAMS = pointParams()

function alphaOf(cutoff: number, fps: number): number {
  const tau = 1 / (2 * Math.PI * cutoff)
  return 1 / (1 + tau * fps)
}

/** 一条序列做一遍 One Euro（正向），结果写进 out */
function euroPass(x: Float64Array, out: Float64Array, fps: number, minCutoff: number, beta: number, reverse: boolean): void {
  const n = x.length
  const aD = alphaOf(1, fps)
  let prev = x[reverse ? n - 1 : 0]
  let dPrev = 0
  for (let k = 0; k < n; k += 1) {
    const i = reverse ? n - 1 - k : k
    if (k === 0) {
      out[i] = prev
      continue
    }
    const d = (x[i] - prev) * fps
    dPrev += aD * (d - dPrev)
    const a = alphaOf(minCutoff + beta * Math.abs(dPrev), fps)
    prev += a * (x[i] - prev)
    out[i] = prev
  }
}

/**
 * 按「连着找到脸的一段」分段平滑（跨过跟丢的空档不平滑），就地改 frames（原图边坐标）。
 * 坐标先除以这一段的脸宽中位数，速度系数就和画面大小无关。
 */
export function smoothTrack(frames: Array<Float32Array | null>, fps: number): void {
  const n = frames.length
  let i = 0
  while (i < n) {
    if (!frames[i]) {
      i += 1
      continue
    }
    let j = i
    while (j + 1 < n && frames[j + 1]) j += 1
    const len = j - i + 1
    if (len >= 3) {
      const widths: number[] = []
      for (let k = i; k <= j; k += 1) {
        const p = frames[k] as Float32Array
        widths.push(Math.hypot(p[234 * 2] - p[454 * 2], p[234 * 2 + 1] - p[454 * 2 + 1]))
      }
      widths.sort((a, b) => a - b)
      const fw = Math.max(1, widths[widths.length >> 1])
      const x = new Float64Array(len)
      const fwd = new Float64Array(len)
      const bwd = new Float64Array(len)
      // 两遍各自在起跑的那几帧还没「热起来」（从第一帧的值出发，有滞后）：段首主要信倒着跑的那遍、段尾信正着跑的
      const wf = new Float64Array(len)
      const wb = new Float64Array(len)
      for (let k = 0; k < len; k += 1) {
        wf[k] = Math.min(1, (k + 1) / 8)
        wb[k] = Math.min(1, (len - k) / 8)
      }
      for (let c = 0; c < 478 * 2; c += 1) {
        const [minCutoff, beta] = PARAMS[c >> 1]
        for (let k = 0; k < len; k += 1) x[k] = (frames[i + k] as Float32Array)[c] / fw
        euroPass(x, fwd, fps, minCutoff, beta, false)
        euroPass(x, bwd, fps, minCutoff, beta, true)
        for (let k = 0; k < len; k += 1) (frames[i + k] as Float32Array)[c] = ((fwd[k] * wf[k] + bwd[k] * wb[k]) / (wf[k] + wb[k])) * fw
      }
    }
    i = j + 1
  }
}

/**
 * 每帧的权重（0–255）：找到脸 = 255，没找到 = 0；挨着没找到的那几帧按距离渐变（4 帧），
 * 效果不会在脸出画 / 被挡住的瞬间一下子弹出来、弹回去。
 */
export function trackWeights(ok: Uint8Array): Uint8Array {
  const n = ok.length
  const RAMP = 4
  const dist = new Float64Array(n).fill(Number.POSITIVE_INFINITY)
  let last = Number.NEGATIVE_INFINITY
  for (let i = 0; i < n; i += 1) {
    if (!ok[i]) last = i
    dist[i] = i - last
  }
  last = Number.POSITIVE_INFINITY
  for (let i = n - 1; i >= 0; i -= 1) {
    if (!ok[i]) last = i
    dist[i] = Math.min(dist[i], last - i)
  }
  const out = new Uint8Array(n)
  for (let i = 0; i < n; i += 1) out[i] = ok[i] ? Math.round(Math.min(1, dist[i] / RAMP) * 255) : 0
  return out
}

/** 跟丢的帧沿用最近一帧找到的点（权重是 0，点只是为了插值时不乱跳）。全都没找到返回 false */
export function holdLost(frames: Array<Float32Array | null>): frames is Float32Array[] {
  const n = frames.length
  let firstOk = -1
  for (let i = 0; i < n; i += 1) {
    if (frames[i]) {
      firstOk = i
      break
    }
  }
  if (firstOk < 0) return false
  for (let i = 0; i < firstOk; i += 1) frames[i] = frames[firstOk]
  for (let i = firstOk + 1; i < n; i += 1) if (!frames[i]) frames[i] = frames[i - 1]
  return true
}
