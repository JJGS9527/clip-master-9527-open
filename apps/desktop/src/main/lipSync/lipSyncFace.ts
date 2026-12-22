/**
 * AI 对口型 · 画面这一半（一）：五官点 → MuseTalk 的人脸框；把框里的脸裁成 256×256。
 *
 * 人脸框照 MuseTalk 1.5（preprocessing.py 的 get_landmark_and_bbox + inference.py 的 extra_margin）：
 *   左右 = 脸轮廓最左 / 最右；下 = 下巴 + 边距；上 = 鼻梁点 −（下巴 − 鼻梁点）。
 *   于是 256 图的上下分界正好在鼻子下半段：上半张脸当参考，下半张脸由模型重画。
 *   68 点里的 29 号在 MediaPipe 478 点里没有一模一样的点，取鼻根 168 → 鼻尖 4 的 2/3 处。
 * 坐标都用小数、逐帧框再做居中滑动平均：取整或不平滑，框每帧跳一两个像素，嘴就跟着抖。
 */

import { MESH_INPUT, cropAffine, type Roi } from '../faceMesh/faceMeshCore'

export const S = 256

const OVAL_ALL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]

export type FaceBox = { x1: number; y1: number; x2: number; y2: number; noseX: number; noseY: number }

export function boxFromPoints(pts: Float32Array, marginRatio: number): FaceBox {
  let minX = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const i of OVAL_ALL) {
    const x = pts[i * 2]
    const y = pts[i * 2 + 1]
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  const ax = pts[168 * 2]
  const ay = pts[168 * 2 + 1]
  const bx = pts[4 * 2]
  const by = pts[4 * 2 + 1]
  const noseY = ay + ((by - ay) * 2) / 3
  const noseX = ax + ((bx - ax) * 2) / 3
  const y1 = noseY - (maxY - noseY)
  const y2 = maxY + marginRatio * (maxY - y1)
  return { x1: minX, y1, x2: maxX, y2, noseX, noseY }
}

/** 逐帧的框，再做一遍居中滑动平均（离线处理，不会滞后）；没脸的帧是 null，不参与平均 */
export function boxesForTrack(frames: Array<Float32Array | null>, marginRatio: number, win: number): Array<FaceBox | null> {
  const raw = frames.map((p) => (p ? boxFromPoints(p, marginRatio) : null))
  const keys: Array<keyof FaceBox> = ['x1', 'y1', 'x2', 'y2', 'noseX', 'noseY']
  const r = Math.max(0, Math.floor(win / 2))
  return raw.map((b, i) => {
    if (!b) return null
    const o = { ...b }
    for (const k of keys) {
      let s = 0
      let c = 0
      for (let j = Math.max(0, i - r); j <= Math.min(raw.length - 1, i + r); j += 1) {
        const q = raw[j]
        if (!q) continue
        s += q[k]
        c += 1
      }
      o[k] = s / c
    }
    return o
  })
}

/**
 * 「原画面 + MuseTalk 重画的下半张脸」按五官识别的裁剪框（roi）取样成 478 点网络的输入（256×256×3，RGB，0–1，NHWC）：
 * 框（box）下半里的像素从生成图（256×256 平面 RGB，[-1, 1]，从 off 起）双线性取，其余取原画面。
 * 用来在生成的脸上再找一遍嘴唇轮廓（region = 'lips' 的遮罩），和 faceMeshCore.sampleCrop 同一套坐标约定。
 */
export function sampleGenCrop(rgb: Uint8Array, W: number, H: number, roi: Roi, box: FaceBox, gen: Float32Array, off: number, out: Float32Array): void {
  const [a, b, tx, ty] = cropAffine(roi)
  const sx = S / (box.x2 - box.x1)
  const sy = S / (box.y2 - box.y1)
  const yMid = (box.y1 + box.y2) / 2
  const plane = S * S
  let o = 0
  for (let j = 0; j < MESH_INPUT; j += 1) {
    const v = j + 0.5
    for (let i = 0; i < MESH_INPUT; i += 1) {
      const u = i + 0.5
      const x = a * u - b * v + tx
      const y = b * u + a * v + ty
      if (x >= box.x1 && x < box.x2 && y >= yMid && y < box.y2) {
        const gu = Math.min(S - 1.001, Math.max(0, (x - box.x1) * sx - 0.5))
        const gv = Math.min(S - 1.001, Math.max(0, (y - box.y1) * sy - 0.5))
        const iu = Math.floor(gu)
        const iv = Math.floor(gv)
        const du = gu - iu
        const dv = gv - iv
        const q = iv * S + iu
        for (let ch = 0; ch < 3; ch += 1) {
          const base = off + ch * plane
          const val = (gen[base + q] * (1 - du) + gen[base + q + 1] * du) * (1 - dv) + (gen[base + q + S] * (1 - du) + gen[base + q + S + 1] * du) * dv
          out[o + ch] = Math.min(1, Math.max(0, val / 2 + 0.5))
        }
      } else {
        const px = x - 0.5
        const py = y - 0.5
        const x0 = Math.floor(px)
        const y0 = Math.floor(py)
        const fx = px - x0
        const fy = py - y0
        let r = 0
        let g = 0
        let bl = 0
        for (let dy = 0; dy < 2; dy += 1) {
          const yy = y0 + dy
          if (yy < 0 || yy >= H) continue
          const wy = dy ? fy : 1 - fy
          for (let dx = 0; dx < 2; dx += 1) {
            const xx = x0 + dx
            if (xx < 0 || xx >= W) continue
            const wt = wy * (dx ? fx : 1 - fx)
            const p = (yy * W + xx) * 3
            r += rgb[p] * wt
            g += rgb[p + 1] * wt
            bl += rgb[p + 2] * wt
          }
        }
        out[o] = r / 255
        out[o + 1] = g / 255
        out[o + 2] = bl / 255
      }
      o += 3
    }
  }
}

/** 嘴张开度（上下唇内侧 13–14 的距离 ÷ 脸宽 234–454），挑参考帧用 */
export function mouthGap(pts: Float32Array): number {
  const d = Math.hypot(pts[26] - pts[28], pts[27] - pts[29])
  const w = Math.hypot(pts[468] - pts[908], pts[469] - pts[909])
  return w > 0 ? d / w : 1
}

/**
 * 头的朝向（只拿来比两帧像不像，不是真角度）：
 * yaw 左右转 = 鼻尖在两颊（234 → 454）之间的位置，正脸约 0.5；pitch 点头 = 鼻尖低于两眼连线多少（按脸宽）；roll 歪头 = 两眼连线的角度（弧度）。
 */
export type HeadPose = { yaw: number; pitch: number; roll: number }

export function headPose(p: Float32Array): HeadPose {
  const lx = p[234 * 2]
  const ly = p[234 * 2 + 1]
  const rx = p[454 * 2]
  const ry = p[454 * 2 + 1]
  const fw = Math.max(1, Math.hypot(rx - lx, ry - ly))
  const roll = Math.atan2(p[263 * 2 + 1] - p[33 * 2 + 1], p[263 * 2] - p[33 * 2])
  const ex = (p[33 * 2] + p[263 * 2]) / 2
  const ey = (p[33 * 2 + 1] + p[263 * 2 + 1]) / 2
  const nx = p[4 * 2] - ex
  const ny = p[4 * 2 + 1] - ey
  return {
    yaw: (p[4 * 2] - lx) / Math.max(1, rx - lx),
    pitch: (-nx * Math.sin(roll) + ny * Math.cos(roll)) / fw,
    roll
  }
}

/** 两个朝向差几「格」：左右转 0.04、点头 0.04、歪头 4° 各算一格 */
const poseDist = (a: HeadPose, b: HeadPose): number => Math.hypot((a.yaw - b.yaw) / 0.04, (a.pitch - b.pitch) / 0.04, (a.roll - b.roll) / 0.07)

/**
 * 挑参考帧。MuseTalk 照参考帧画嘴：参考帧和这一帧头的角度差得多（头转过去了），画出来的嘴会往参考帧里嘴的位置偏、形状也是参考帧那个角度的。
 * 只用一张嘴闭得最紧的参考帧，正脸时没事，头一转嘴就歪到一边。
 *
 * 按头的朝向分格（见 poseDist），每格挑嘴闭得最紧、晃得最少的一帧当候选，只留停得够久的格（至少 5 帧），最多 maxRefs 张；
 * 每帧（朝向先做前后 ±7 帧平均）挑「朝向差的格数 + 嘴张开度 ÷ 0.02」最小的候选。换参考要比现在这张好 0.5 以上才换、
 * 换过 12 帧之内要好 2 以上才换，免得在两张之间来回跳。
 * 返回候选帧号和每帧用哪一张（帧号；没脸的帧是 −1）。
 */
export function pickReferences(pts: Array<Float32Array | null>, maxRefs = 8): { refs: number[]; refOf: Int32Array } {
  const n = pts.length
  const raw = pts.map((p) => (p ? headPose(p) : null))
  const gap = pts.map((p) => (p ? mouthGap(p) : Infinity))
  const R = 7
  const pose = raw.map((q, i) => {
    if (!q) return null
    let yaw = 0
    let pitch = 0
    let roll = 0
    let c = 0
    for (let j = Math.max(0, i - R); j <= Math.min(n - 1, i + R); j += 1) {
      const o = raw[j]
      if (!o) continue
      yaw += o.yaw
      pitch += o.pitch
      roll += o.roll
      c += 1
    }
    return { yaw: yaw / c, pitch: pitch / c, roll: roll / c }
  })
  // 晃动：前后一帧鼻尖挪了多少（按脸宽）。晃得厉害的帧有拖影，不适合当参考
  const motion = pts.map((p, i) => {
    const a = pts[i - 1]
    const b = pts[i + 1]
    if (!p || !a || !b) return 1
    const fw = Math.max(1, Math.hypot(p[454 * 2] - p[234 * 2], p[454 * 2 + 1] - p[234 * 2 + 1]))
    return Math.hypot(b[8] - a[8], b[9] - a[9]) / fw
  })
  const cells = new Map<string, { count: number; best: number; score: number }>()
  raw.forEach((q, i) => {
    if (!q) return
    const key = `${Math.round(q.yaw / 0.04)},${Math.round(q.pitch / 0.04)},${Math.round(q.roll / 0.07)}`
    const score = gap[i] + motion[i] * 0.5
    const c = cells.get(key)
    if (!c) cells.set(key, { count: 1, best: i, score })
    else {
      c.count += 1
      if (score < c.score) {
        c.best = i
        c.score = score
      }
    }
  })
  const sorted = [...cells.values()].sort((a, b) => b.count - a.count)
  const kept = sorted.filter((c, k) => k === 0 || c.count >= 5).slice(0, Math.max(1, maxRefs))
  const refs = kept.map((c) => c.best)
  const refOf = new Int32Array(n).fill(-1)
  let cur = -1
  let since = 0
  for (let i = 0; i < n; i += 1) {
    const q = pose[i]
    since += 1
    if (!q) continue
    const cost = (r: number): number => poseDist(q, raw[r] as HeadPose) + gap[r] / 0.02
    let best = refs[0]
    let bestCost = cost(best)
    for (const r of refs) {
      const c = cost(r)
      if (c < bestCost) {
        best = r
        bestCost = c
      }
    }
    // 刚换过（不到 12 帧）的不再换，除非差得很多（> 2 格）
    const margin = since < 12 ? 2 : 0.5
    if (cur < 0 || bestCost < cost(cur) - margin) {
      if (best !== cur) since = 0
      cur = best
    }
    refOf[i] = cur
  }
  return { refs, refOf }
}

function cubic(t: number, w: Float64Array): void {
  const a = -0.5
  const t1 = t + 1
  const t2 = 1 - t
  const t3 = 2 - t
  w[0] = ((a * t1 - 5 * a) * t1 + 8 * a) * t1 - 4 * a
  w[1] = ((a + 2) * t - (a + 3)) * t * t + 1
  w[2] = ((a + 2) * t2 - (a + 3)) * t2 * t2 + 1
  w[3] = ((a * t3 - 5 * a) * t3 + 8 * a) * t3 - 4 * a
}

/**
 * 原画面（RGB24）里的框 → 256×256，写成 [-1, 1] 的平面 RGB：full 一份、masked 一份（下半 128 行置 −1，
 * 等于 MuseTalk 先乘半遮罩再 Normalize(0.5, 0.5)）。缩小超过 1.25 倍时多点平均（防锯齿），否则双三次。
 */
export function cropFace(rgb: Uint8Array, W: number, H: number, box: FaceBox, full: Float32Array, masked: Float32Array | null, off: number): void {
  const sx = (box.x2 - box.x1) / S
  const sy = (box.y2 - box.y1) / S
  const plane = S * S
  const ssx = Math.max(1, Math.ceil(sx - 0.25))
  const ssy = Math.max(1, Math.ceil(sy - 0.25))
  const wx = new Float64Array(4)
  const wy = new Float64Array(4)
  const k = ssx * ssy * 255
  for (let v = 0; v < S; v += 1) {
    for (let u = 0; u < S; u += 1) {
      let r = 0
      let g = 0
      let b = 0
      for (let jy = 0; jy < ssy; jy += 1) {
        for (let jx = 0; jx < ssx; jx += 1) {
          const fx = box.x1 + (u + (jx + 0.5) / ssx) * sx - 0.5
          const fy = box.y1 + (v + (jy + 0.5) / ssy) * sy - 0.5
          const ix = Math.floor(fx)
          const iy = Math.floor(fy)
          cubic(fx - ix, wx)
          cubic(fy - iy, wy)
          for (let m = 0; m < 4; m += 1) {
            const yy = Math.min(H - 1, Math.max(0, iy - 1 + m))
            let rr = 0
            let gg = 0
            let bb = 0
            for (let n = 0; n < 4; n += 1) {
              const xx = Math.min(W - 1, Math.max(0, ix - 1 + n))
              const p = (yy * W + xx) * 3
              rr += wx[n] * rgb[p]
              gg += wx[n] * rgb[p + 1]
              bb += wx[n] * rgb[p + 2]
            }
            r += wy[m] * rr
            g += wy[m] * gg
            b += wy[m] * bb
          }
        }
      }
      const R = Math.min(1, Math.max(0, r / k)) * 2 - 1
      const G = Math.min(1, Math.max(0, g / k)) * 2 - 1
      const B = Math.min(1, Math.max(0, b / k)) * 2 - 1
      const q = v * S + u
      full[off + q] = R
      full[off + plane + q] = G
      full[off + 2 * plane + q] = B
      if (masked) {
        const keep = v < S / 2
        masked[off + q] = keep ? R : -1
        masked[off + plane + q] = keep ? G : -1
        masked[off + 2 * plane + q] = keep ? B : -1
      }
    }
  }
}
