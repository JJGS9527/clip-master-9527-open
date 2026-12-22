/**
 * 深度图的纯算法部分（不碰 worker / Electron，推理线程和自检脚本共用这一份）：
 * 模型输入尺寸、RGBA → 张量、逆深度 → 8 位近度，以及「按照片里的线贴齐深度」。
 *
 * ## 近度
 * 输出相对逆深度（大 = 近，天空 ≈ 0），按 99.5% 分位归一后取 log，最远的 3% 以下记 0，最近 255
 * （和 shared/depthMap.ts、预览引擎 growLayers.ts 的说明一致）。
 *
 * ## 为什么要按照片里的线贴齐（snapDepthToLines）
 * Depth Anything 在 518 短边上输出的深度是平滑的：物体边上是几像素宽的渐变，物体内部也有起伏。
 * 万物生长用全局阈值切这张平滑的深度场，切线就是等深线 —— 一辆车、一栋楼的深度跨过阈值就被横着切成两半，
 * 轮廓处的切线落在渐变里、和照片上真实的边错开几像素（放到 4K 上十几像素）。照片本身的线一点没用上。
 *
 * 做法：
 * 1. 照片缩到深度图大小 → Lab，算边缘强度（Sobel）；
 * 2. SLIC 超像素（颜色 + 近度 + 位置）：超像素的边贴着照片里的线；
 * 3. 相邻超像素按「交界线上的边缘强度 + 平均色差」从弱到强合并成区域。合并的前提是合起来的深度仍在一个平面上
 *    （三维里的一个平面，逆深度正好是图像坐标的仿射函数：地面、墙面、立面、车身侧面都是）。
 *    被一条明显的线隔开的、不在同一个面上的不合；
 * 4. 每个区域按相对误差加权、最小二乘拟合平面，去掉离群的像素（物体边上的渐变）再拟一次，拟合得好就用平面替换这块的深度；
 *    拟合不好（这块里的深度乱跳）的保留原值。
 * 结果：深度的跳变落在区域的边上，也就是照片里的线上；一个物体内部是一个平滑的面，不会被阈值切碎；面上的等深线是直线。
 */

export const DEPTH_SHORT = 518
export const DEPTH_LONG_MAX = 1036
/** 近度的下限：最远的 3% 以下记 0 */
const FLOOR = 0.03
const MEAN = [0.485, 0.456, 0.406]
const STD = [0.229, 0.224, 0.225]

/** 模型输入尺寸：短边 518、长边不超过 1036，两边都是 14 的倍数 */
export function modelSize(w: number, h: number): { mw: number; mh: number } {
  let s = DEPTH_SHORT / Math.min(w, h)
  if (Math.max(w, h) * s > DEPTH_LONG_MAX) s = DEPTH_LONG_MAX / Math.max(w, h)
  return { mw: Math.max(14, Math.round((w * s) / 14) * 14), mh: Math.max(14, Math.round((h * s) / 14) * 14) }
}

/** RGBA → [1, 3, mh, mw]（面积平均缩小 / 双线性放大），ImageNet 归一 */
export function toTensorData(rgba: Uint8Array, w: number, h: number, mw: number, mh: number): Float32Array {
  const out = new Float32Array(3 * mw * mh)
  const plane = mw * mh
  const fx = w / mw
  const fy = h / mh
  for (let y = 0; y < mh; y += 1) {
    const sy0 = y * fy
    const sy1 = Math.min(h, (y + 1) * fy)
    for (let x = 0; x < mw; x += 1) {
      const sx0 = x * fx
      const sx1 = Math.min(w, (x + 1) * fx)
      let r = 0
      let g = 0
      let b = 0
      let n = 0
      if (fx >= 1 && fy >= 1) {
        // 缩小：这一格覆盖的源像素取平均（按整像素近似）
        const ya = Math.floor(sy0)
        const yb = Math.max(ya + 1, Math.ceil(sy1))
        const xa = Math.floor(sx0)
        const xb = Math.max(xa + 1, Math.ceil(sx1))
        for (let yy = ya; yy < yb && yy < h; yy += 1) {
          for (let xx = xa; xx < xb && xx < w; xx += 1) {
            const i = (yy * w + xx) * 4
            r += rgba[i]
            g += rgba[i + 1]
            b += rgba[i + 2]
            n += 1
          }
        }
      } else {
        // 放大：双线性
        const cx = Math.min(w - 1, Math.max(0, (x + 0.5) * fx - 0.5))
        const cy = Math.min(h - 1, Math.max(0, (y + 0.5) * fy - 0.5))
        const x0 = Math.floor(cx)
        const y0 = Math.floor(cy)
        const x1 = Math.min(w - 1, x0 + 1)
        const y1 = Math.min(h - 1, y0 + 1)
        const ax = cx - x0
        const ay = cy - y0
        for (const [xx, yy, k] of [
          [x0, y0, (1 - ax) * (1 - ay)],
          [x1, y0, ax * (1 - ay)],
          [x0, y1, (1 - ax) * ay],
          [x1, y1, ax * ay]
        ] as const) {
          const i = (yy * w + xx) * 4
          r += rgba[i] * k
          g += rgba[i + 1] * k
          b += rgba[i + 2] * k
        }
        n = 1
      }
      const p = y * mw + x
      out[p] = (r / n / 255 - MEAN[0]) / STD[0]
      out[plane + p] = (g / n / 255 - MEAN[1]) / STD[1]
      out[2 * plane + p] = (b / n / 255 - MEAN[2]) / STD[2]
    }
  }
  return out
}

/** 逆深度的 99.5% 分位（抽样，最多约 6 万个点） */
export function depthHi(depth: ArrayLike<number>): number {
  const step = Math.max(1, Math.floor(depth.length / 60000))
  const sample: number[] = []
  for (let i = 0; i < depth.length; i += step) sample.push(depth[i])
  sample.sort((a, b) => a - b)
  return sample[Math.min(sample.length - 1, Math.floor(sample.length * 0.995))] || 0
}

/** 双线性重采样（像素中心对齐） */
export function resampleBilinear(src: ArrayLike<number>, sw: number, sh: number, dw: number, dh: number): Float32Array {
  const out = new Float32Array(dw * dh)
  for (let y = 0; y < dh; y += 1) {
    const cy = Math.min(sh - 1, Math.max(0, ((y + 0.5) * sh) / dh - 0.5))
    const y0 = Math.floor(cy)
    const y1 = Math.min(sh - 1, y0 + 1)
    const ay = cy - y0
    for (let x = 0; x < dw; x += 1) {
      const cx = Math.min(sw - 1, Math.max(0, ((x + 0.5) * sw) / dw - 0.5))
      const x0 = Math.floor(cx)
      const x1 = Math.min(sw - 1, x0 + 1)
      const ax = cx - x0
      out[y * dw + x] = (src[y0 * sw + x0] * (1 - ax) + src[y0 * sw + x1] * ax) * (1 - ay) + (src[y1 * sw + x0] * (1 - ax) + src[y1 * sw + x1] * ax) * ay
    }
  }
  return out
}

/** 归一化逆深度（÷ 99.5% 分位）→ 8 位近度（log，最远 3% 以下记 0） */
export function nearnessOf(dn: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(dn.length)
  const lnFloor = Math.log(FLOOR)
  for (let p = 0; p < dn.length; p += 1) {
    const v = (Math.log(Math.max(dn[p], FLOOR)) - lnFloor) / -lnFloor
    out[p] = Math.round(Math.min(1, Math.max(0, v)) * 255)
  }
  return out
}

/** 同上，不取整（0..255 浮点，超像素用） */
function nearFloat(dn: ArrayLike<number>): Float32Array {
  const out = new Float32Array(dn.length)
  const lnFloor = Math.log(FLOOR)
  for (let p = 0; p < dn.length; p += 1) {
    const v = (Math.log(Math.max(dn[p], FLOOR)) - lnFloor) / -lnFloor
    out[p] = Math.min(1, Math.max(0, v)) * 255
  }
  return out
}

// ── 照片：缩到深度图大小 → Lab → 边缘强度 ───────────────────────────────

/** 一个方向上的重采样权重：缩小按覆盖面积（盒子），放大按双线性 */
function axisTaps(src: number, dst: number): { at: Int32Array; wt: Float32Array; start: Int32Array } {
  const at: number[] = []
  const wt: number[] = []
  const start = new Int32Array(dst + 1)
  const f = src / dst
  for (let i = 0; i < dst; i += 1) {
    start[i] = at.length
    if (f >= 1) {
      const a = i * f
      const b = Math.min(src, (i + 1) * f)
      for (let s = Math.floor(a); s < Math.ceil(b) && s < src; s += 1) {
        const cover = Math.min(b, s + 1) - Math.max(a, s)
        if (cover <= 1e-6) continue
        at.push(s)
        wt.push(cover / (b - a))
      }
    } else {
      const c = Math.min(src - 1, Math.max(0, (i + 0.5) * f - 0.5))
      const s0 = Math.floor(c)
      const s1 = Math.min(src - 1, s0 + 1)
      at.push(s0, s1)
      wt.push(1 - (c - s0), c - s0)
    }
  }
  start[dst] = at.length
  return { at: Int32Array.from(at), wt: Float32Array.from(wt), start }
}

const LIN = new Float32Array(256)
for (let i = 0; i < 256; i += 1) {
  const c = i / 255
  LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
const labF = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)

/** RGBA（w×h）→ dw×dh 的 Lab 三个平面（先在线性光里重采样再转 Lab） */
export function guideLab(rgba: Uint8Array, w: number, h: number, dw: number, dh: number): { L: Float32Array; A: Float32Array; B: Float32Array } {
  const tx = axisTaps(w, dw)
  const ty = axisTaps(h, dh)
  // 横向：h 行 × dw 列，线性光 RGB
  const rowR = new Float32Array(h * dw)
  const rowG = new Float32Array(h * dw)
  const rowB = new Float32Array(h * dw)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < dw; x += 1) {
      let r = 0
      let g = 0
      let b = 0
      for (let k = tx.start[x]; k < tx.start[x + 1]; k += 1) {
        const i = (y * w + tx.at[k]) * 4
        const q = tx.wt[k]
        r += LIN[rgba[i]] * q
        g += LIN[rgba[i + 1]] * q
        b += LIN[rgba[i + 2]] * q
      }
      const o = y * dw + x
      rowR[o] = r
      rowG[o] = g
      rowB[o] = b
    }
  }
  const N = dw * dh
  const L = new Float32Array(N)
  const A = new Float32Array(N)
  const B = new Float32Array(N)
  for (let y = 0; y < dh; y += 1) {
    for (let x = 0; x < dw; x += 1) {
      let r = 0
      let g = 0
      let b = 0
      for (let k = ty.start[y]; k < ty.start[y + 1]; k += 1) {
        const o = ty.at[k] * dw + x
        const q = ty.wt[k]
        r += rowR[o] * q
        g += rowG[o] * q
        b += rowB[o] * q
      }
      const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
      const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
      const fx = labF(X)
      const fy = labF(Y)
      const fz = labF(Z)
      const p = y * dw + x
      L[p] = 116 * fy - 16
      A[p] = 500 * (fx - fy)
      B[p] = 200 * (fy - fz)
    }
  }
  return { L, A, B }
}

/** [1, 2, 1] / 4 可分离模糊（压掉 JPEG 噪点，边界按就近取） */
function blur121(src: Float32Array, w: number, h: number): Float32Array {
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y += 1) {
    const row = y * w
    for (let x = 0; x < w; x += 1) {
      const l = src[row + Math.max(0, x - 1)]
      const r = src[row + Math.min(w - 1, x + 1)]
      tmp[row + x] = (l + 2 * src[row + x] + r) * 0.25
    }
  }
  for (let y = 0; y < h; y += 1) {
    const u = Math.max(0, y - 1) * w
    const d = Math.min(h - 1, y + 1) * w
    const row = y * w
    for (let x = 0; x < w; x += 1) out[row + x] = (tmp[u + x] + 2 * tmp[row + x] + tmp[d + x]) * 0.25
  }
  return out
}

/** 边缘强度：三个通道 Sobel 的合成模长 ÷ 4（一像素宽、色差 ΔE 的台阶 ≈ ΔE） */
function edgeStrength(L: Float32Array, A: Float32Array, B: Float32Array, w: number, h: number): Float32Array {
  const G = new Float32Array(w * h)
  for (let y = 0; y < h; y += 1) {
    const ym = Math.max(0, y - 1) * w
    const y0 = y * w
    const yp = Math.min(h - 1, y + 1) * w
    for (let x = 0; x < w; x += 1) {
      const xm = Math.max(0, x - 1)
      const xp = Math.min(w - 1, x + 1)
      let s = 0
      for (const C of [L, A, B]) {
        const gx = C[ym + xp] + 2 * C[y0 + xp] + C[yp + xp] - C[ym + xm] - 2 * C[y0 + xm] - C[yp + xm]
        const gy = C[yp + xm] + 2 * C[yp + x] + C[yp + xp] - C[ym + xm] - 2 * C[ym + x] - C[ym + xp]
        s += gx * gx + gy * gy
      }
      G[y0 + x] = Math.sqrt(s) / 4
    }
  }
  return G
}

// ── SLIC 超像素 ──────────────────────────────────────────────────────────

/**
 * SLIC：网格上撒种子（挪到 3×3 里边缘最弱的位置），在 2S × 2S 的窗口里按「颜色 + 近度 + 距离」归类，迭代几次；
 * 最后保证每块连通（碎片并进挨着的块）。返回每个像素的块号（0..R−1）。
 */
function slic(
  L: Float32Array,
  A: Float32Array,
  B: Float32Array,
  Q: Float32Array,
  G: Float32Array,
  w: number,
  h: number,
  S: number,
  opts: { compact: number; depthWeight: number; iters: number }
): { label: Int32Array; R: number } {
  const N = w * h
  const gx = Math.max(1, Math.round(w / S))
  const gy = Math.max(1, Math.round(h / S))
  const K = gx * gy
  const cL = new Float64Array(K)
  const cA = new Float64Array(K)
  const cB = new Float64Array(K)
  const cQ = new Float64Array(K)
  const cX = new Float64Array(K)
  const cY = new Float64Array(K)
  for (let j = 0; j < gy; j += 1) {
    for (let i = 0; i < gx; i += 1) {
      let x = Math.min(w - 1, Math.floor(((i + 0.5) * w) / gx))
      let y = Math.min(h - 1, Math.floor(((j + 0.5) * h) / gy))
      let best = G[y * w + x]
      const x0 = x
      const y0 = y
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x0 + dx
          const yy = y0 + dy
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          const g = G[yy * w + xx]
          if (g < best) {
            best = g
            x = xx
            y = yy
          }
        }
      const k = j * gx + i
      const p = y * w + x
      cL[k] = L[p]
      cA[k] = A[p]
      cB[k] = B[p]
      cQ[k] = Q[p]
      cX[k] = x
      cY[k] = y
    }
  }
  const label = new Int32Array(N).fill(-1)
  const dist = new Float64Array(N)
  const spatial = (opts.compact / S) ** 2
  const wq2 = opts.depthWeight * opts.depthWeight
  const sL = new Float64Array(K)
  const sA = new Float64Array(K)
  const sB = new Float64Array(K)
  const sQ = new Float64Array(K)
  const sX = new Float64Array(K)
  const sY = new Float64Array(K)
  const sN = new Float64Array(K)
  for (let it = 0; it < opts.iters; it += 1) {
    dist.fill(Infinity)
    for (let k = 0; k < K; k += 1) {
      const xa = Math.max(0, Math.floor(cX[k] - S))
      const xb = Math.min(w - 1, Math.ceil(cX[k] + S))
      const ya = Math.max(0, Math.floor(cY[k] - S))
      const yb = Math.min(h - 1, Math.ceil(cY[k] + S))
      const l = cL[k]
      const a = cA[k]
      const b = cB[k]
      const q = cQ[k]
      const kx = cX[k]
      const ky = cY[k]
      for (let y = ya; y <= yb; y += 1) {
        const dy = y - ky
        const row = y * w
        for (let x = xa; x <= xb; x += 1) {
          const p = row + x
          const dl = L[p] - l
          const da = A[p] - a
          const db = B[p] - b
          const dq = Q[p] - q
          const dx = x - kx
          const d = dl * dl + da * da + db * db + wq2 * dq * dq + spatial * (dx * dx + dy * dy)
          if (d < dist[p]) {
            dist[p] = d
            label[p] = k
          }
        }
      }
    }
    sL.fill(0)
    sA.fill(0)
    sB.fill(0)
    sQ.fill(0)
    sX.fill(0)
    sY.fill(0)
    sN.fill(0)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const p = y * w + x
        const k = label[p]
        if (k < 0) continue
        sL[k] += L[p]
        sA[k] += A[p]
        sB[k] += B[p]
        sQ[k] += Q[p]
        sX[k] += x
        sY[k] += y
        sN[k] += 1
      }
    }
    for (let k = 0; k < K; k += 1) {
      const n = sN[k]
      if (!n) continue
      cL[k] = sL[k] / n
      cA[k] = sA[k] / n
      cB[k] = sB[k] / n
      cQ[k] = sQ[k] / n
      cX[k] = sX[k] / n
      cY[k] = sY[k] / n
    }
  }
  // 连通：每个连通片一个新号；比 S²/4 小的碎片并进它左边 / 上边已经编好号的块
  const out = new Int32Array(N).fill(-1)
  const queue = new Int32Array(N)
  const minSize = Math.max(4, (S * S) >> 2)
  let R = 0
  for (let p0 = 0; p0 < N; p0 += 1) {
    if (out[p0] >= 0) continue
    const k = label[p0]
    const x0 = p0 % w
    let adj = -1
    if (x0 > 0 && out[p0 - 1] >= 0) adj = out[p0 - 1]
    else if (p0 >= w && out[p0 - w] >= 0) adj = out[p0 - w]
    let qh = 0
    let qt = 0
    queue[qt++] = p0
    out[p0] = R
    while (qh < qt) {
      const p = queue[qh++]
      const x = p % w
      if (x > 0 && out[p - 1] < 0 && label[p - 1] === k) {
        out[p - 1] = R
        queue[qt++] = p - 1
      }
      if (x + 1 < w && out[p + 1] < 0 && label[p + 1] === k) {
        out[p + 1] = R
        queue[qt++] = p + 1
      }
      if (p >= w && out[p - w] < 0 && label[p - w] === k) {
        out[p - w] = R
        queue[qt++] = p - w
      }
      if (p + w < N && out[p + w] < 0 && label[p + w] === k) {
        out[p + w] = R
        queue[qt++] = p + w
      }
    }
    if (qt < minSize && adj >= 0) {
      for (let i = 0; i < qt; i += 1) out[queue[i]] = adj
    } else {
      R += 1
    }
  }
  return { label: out, R }
}

// ── 平面拟合（加权最小二乘，充分统计量可以相加） ──────────────────────────

/** 每块 10 个和：Σω, Σωu, Σωv, Σωuu, Σωvv, Σωuv, Σωd, Σωud, Σωvd, Σωdd（ω = 1 / max(d, FLOOR)²，按相对误差拟合） */
const NS = 10

type Plane = { a: number; b: number; c: number; /** 加权均方误差（≈ 相对误差²） */ mse: number }

function planeOf(st: Float64Array, o: number): Plane {
  const S0 = st[o]
  if (!(S0 > 0)) return { a: 0, b: 0, c: 0, mse: Infinity }
  const Su = st[o + 1]
  const Sv = st[o + 2]
  const Suu = st[o + 3]
  const Svv = st[o + 4]
  const Suv = st[o + 5]
  const Sd = st[o + 6]
  const Sud = st[o + 7]
  const Svd = st[o + 8]
  const Sdd = st[o + 9]
  // 先减掉均值（数值稳），小块的斜率加一点点岭（≈ 0.3 像素的展开），免得奇异
  const mu = Su / S0
  const mv = Sv / S0
  const md = Sd / S0
  const ridge = S0 * 1e-7
  const cuu = Suu - Su * mu + ridge
  const cvv = Svv - Sv * mv + ridge
  const cuv = Suv - Su * mv
  const cud = Sud - Su * md
  const cvd = Svd - Sv * md
  const det = cuu * cvv - cuv * cuv
  let a = 0
  let b = 0
  if (Math.abs(det) > 1e-30) {
    a = (cud * cvv - cvd * cuv) / det
    b = (cvd * cuu - cud * cuv) / det
  }
  const c = md - a * mu - b * mv
  // SSE = Σω(d − a u − b v − c)²，按充分统计量展开（不用岭）
  const sse =
    Sdd - 2 * (a * Sud + b * Svd + c * Sd) + a * a * Suu + b * b * Svv + c * c * S0 + 2 * a * b * Suv + 2 * a * c * Su + 2 * b * c * Sv
  return { a, b, c, mse: Math.max(0, sse) / S0 }
}

// ── 主流程 ───────────────────────────────────────────────────────────────

export type SnapOpts = {
  /** 超像素边长（像素，默认按短边 / 40，8–16） */
  cell?: number
  /** SLIC 紧凑度（越大越方正，默认 10） */
  compact?: number
  /** SLIC 里近度（0..255）相对 Lab 的权重（默认 0.35） */
  depthWeight?: number
  /** 合并的代价上限（交界线边缘强度 + 0.5 × 平均色差，ΔE，默认 9） */
  mergeCost?: number
  /** 只有一个超像素大的碎块，上限再放宽这么多（按面积反比递减，默认 6） */
  mergeSmall?: number
  /** 合起来深度几乎一样（相对误差 RMS ≤ sameDepth）时上限再放宽这么多（默认 8） */
  mergeSameDepth?: number
  /** 「深度几乎一样」的相对误差（默认 0.04） */
  sameDepth?: number
  /** 合并后平面拟合的相对误差上限（RMS，默认 0.06） */
  mergeFit?: number
  /** 最后替换成平面的相对误差上限（去掉离群后，RMS，默认 0.09） */
  replaceFit?: number
  /** 区域里近度（0..255）的起伏不超过这么多、面积又够大，就当一个物体，整块取一个深度（默认 30） */
  objectRange?: number
  /** 当一个物体的最小面积（超像素个数，默认 3） */
  objectCells?: number
  /** 自检用：结果里带上每个像素的区域号 */
  debug?: boolean
}

export type SnapStats = { superpixels: number; regions: number; replaced: number; objects: number; ms: number }

/**
 * 按照片里的线贴齐深度（见文件头）。dn = 归一化逆深度（÷ 99.5% 分位），和照片同为 w×h；返回新的 dn 和统计。
 */
export function snapDepthToLines(
  dn: Float32Array,
  lab: { L: Float32Array; A: Float32Array; B: Float32Array },
  w: number,
  h: number,
  opts: SnapOpts = {}
): { dn: Float32Array; stats: SnapStats; region?: Int32Array; use?: Uint8Array } {
  const started = Date.now()
  const N = w * h
  const S = Math.round(opts.cell ?? Math.min(16, Math.max(8, Math.min(w, h) / 40)))
  const mergeCost = opts.mergeCost ?? 9
  const mergeSmall = opts.mergeSmall ?? 6
  const mergeSameDepth = opts.mergeSameDepth ?? 8
  const sameDepth2 = (opts.sameDepth ?? 0.04) ** 2
  const mergeFit2 = (opts.mergeFit ?? 0.06) ** 2
  const replaceFit2 = (opts.replaceFit ?? 0.09) ** 2
  const objectRange = opts.objectRange ?? 30
  const objectCells = opts.objectCells ?? 3
  const L = blur121(lab.L, w, h)
  const A = blur121(lab.A, w, h)
  const B = blur121(lab.B, w, h)
  const G = edgeStrength(L, A, B, w, h)
  const Q = nearFloat(dn)
  const { label, R } = slic(L, A, B, Q, G, w, h, S, { compact: opts.compact ?? 10, depthWeight: opts.depthWeight ?? 0.35, iters: 6 })

  // 每块：颜色均值、平面拟合的充分统计量
  const st = new Float64Array(R * NS)
  const cnt = new Float64Array(R)
  const cl = new Float64Array(R)
  const ca = new Float64Array(R)
  const cb = new Float64Array(R)
  /** 近度 0 的像素数（天空、无穷远） */
  const far = new Float64Array(R)
  const weight = new Float32Array(N)
  const U = new Float32Array(w)
  const V = new Float32Array(h)
  for (let x = 0; x < w; x += 1) U[x] = (x + 0.5) / w - 0.5
  for (let y = 0; y < h; y += 1) V[y] = (y + 0.5) / h - 0.5
  for (let y = 0; y < h; y += 1) {
    const v = V[y]
    for (let x = 0; x < w; x += 1) {
      const p = y * w + x
      const r = label[p]
      const u = U[x]
      const d = dn[p]
      const m = Math.max(d, FLOOR)
      const om = 1 / (m * m)
      weight[p] = om
      const o = r * NS
      st[o] += om
      st[o + 1] += om * u
      st[o + 2] += om * v
      st[o + 3] += om * u * u
      st[o + 4] += om * v * v
      st[o + 5] += om * u * v
      st[o + 6] += om * d
      st[o + 7] += om * u * d
      st[o + 8] += om * v * d
      st[o + 9] += om * d * d
      cnt[r] += 1
      cl[r] += L[p]
      ca[r] += A[p]
      cb[r] += B[p]
      if (Q[p] < 0.5) far[r] += 1
    }
  }

  // 相邻关系：交界的像素对数、边缘强度之和（取两边较大的那个）
  const adj: Array<Map<number, { n: number; s: number }>> = []
  for (let r = 0; r < R; r += 1) adj.push(new Map())
  const touch = (a: number, b: number, g: number): void => {
    let e = adj[a].get(b)
    if (!e) {
      e = { n: 0, s: 0 }
      adj[a].set(b, e)
      adj[b].set(a, e)
    }
    e.n += 1
    e.s += g
  }
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const p = y * w + x
      const a = label[p]
      if (x + 1 < w) {
        const b = label[p + 1]
        if (b !== a) touch(a, b, Math.max(G[p], G[p + 1]))
      }
      if (y + 1 < h) {
        const b = label[p + w]
        if (b !== a) touch(a, b, Math.max(G[p], G[p + w]))
      }
    }
  }

  // 合并：代价从小到大（小顶堆，过期的条目按版本号丢掉）
  const parent = new Int32Array(R)
  const ver = new Int32Array(R)
  for (let r = 0; r < R; r += 1) parent[r] = r
  const tmp = new Float64Array(NS)
  const cell = S * S
  /** 合并代价的上限：小块放宽一些（碎块先并掉），合起来深度几乎一样的再放宽（同一个物体上的高光、阴影、花纹） */
  const limitOf = (a: number, b: number, sameDepth: boolean): number =>
    mergeCost + (mergeSmall * cell) / Math.max(cell, Math.min(cnt[a], cnt[b])) + (sameDepth ? mergeSameDepth : 0)
  const maxLimit = mergeCost + mergeSmall + mergeSameDepth
  /** 合并代价：交界线上的边缘强度（照片里的线）+ 半个平均色差；怎么放宽都过不了的返回 Infinity */
  const costOf = (a: number, b: number, e: { n: number; s: number }): number => {
    const dl = cl[a] / cnt[a] - cl[b] / cnt[b]
    const da = ca[a] / cnt[a] - ca[b] / cnt[b]
    const db = cb[a] / cnt[a] - cb[b] / cnt[b]
    const c = e.s / e.n + 0.5 * Math.sqrt(dl * dl + da * da + db * db)
    return c <= maxLimit ? c : Infinity
  }
  const heapC: number[] = []
  const heapA: number[] = []
  const heapB: number[] = []
  const heapVa: number[] = []
  const heapVb: number[] = []
  let popped = { c: 0, a: 0, b: 0, va: 0, vb: 0 }
  const swap = (i: number, j: number): void => {
    ;[heapC[i], heapC[j]] = [heapC[j], heapC[i]]
      ;[heapA[i], heapA[j]] = [heapA[j], heapA[i]]
      ;[heapB[i], heapB[j]] = [heapB[j], heapB[i]]
      ;[heapVa[i], heapVa[j]] = [heapVa[j], heapVa[i]]
      ;[heapVb[i], heapVb[j]] = [heapVb[j], heapVb[i]]
  }
  const push = (c: number, a: number, b: number): void => {
    heapC.push(c)
    heapA.push(a)
    heapB.push(b)
    heapVa.push(ver[a])
    heapVb.push(ver[b])
    let i = heapC.length - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (heapC[up] <= heapC[i]) break
      swap(i, up)
      i = up
    }
  }
  const pop = (): number => {
    const last = heapC.length - 1
    swap(0, last)
    const c = heapC.pop() as number
    const a = heapA.pop() as number
    const b = heapB.pop() as number
    const va = heapVa.pop() as number
    const vb = heapVb.pop() as number
    let i = 0
    const n = heapC.length
    for (; ;) {
      const l = 2 * i + 1
      const r = l + 1
      let m = i
      if (l < n && heapC[l] < heapC[m]) m = l
      if (r < n && heapC[r] < heapC[m]) m = r
      if (m === i) break
      swap(i, m)
      i = m
    }
    popped = { c, a, b, va, vb }
    return c
  }
  for (let a = 0; a < R; a += 1)
    for (const [b, e] of adj[a]) {
      if (b <= a) continue
      const c = costOf(a, b, e)
      if (c < Infinity) push(c, a, b)
    }
  let regions = R
  while (heapC.length) {
    pop()
    const { a, b, va, vb } = popped
    if (parent[a] !== a || parent[b] !== b || ver[a] !== va || ver[b] !== vb) continue
    // 天空（大半近度 0）不和景物合：天空在上、远山在下，一个往下变近的「平面」也能把两者拟合进去
    if ((far[a] * 2 >= cnt[a]) !== (far[b] * 2 >= cnt[b])) continue
    // 合起来还在一个平面上才合
    const oa = a * NS
    const ob = b * NS
    for (let i = 0; i < NS; i += 1) tmp[i] = st[oa + i] + st[ob + i]
    if (planeOf(tmp, 0).mse > mergeFit2) continue
    // 代价过不过上限（合起来深度几乎是一个常数 = 同一个物体，放宽）
    const constMse = tmp[0] > 0 ? Math.max(0, tmp[9] / tmp[0] - (tmp[6] / tmp[0]) ** 2) : Infinity
    if (popped.c > limitOf(a, b, constMse <= sameDepth2)) continue
    // b 并进 a
    for (let i = 0; i < NS; i += 1) st[oa + i] = tmp[i]
    cnt[a] += cnt[b]
    cl[a] += cl[b]
    ca[a] += ca[b]
    cb[a] += cb[b]
    far[a] += far[b]
    parent[b] = a
    regions -= 1
    for (const [nb, e] of adj[b]) {
      if (nb === a) continue
      adj[nb].delete(b)
      const have = adj[a].get(nb)
      if (have) {
        have.n += e.n
        have.s += e.s
      } else {
        adj[a].set(nb, e)
        adj[nb].set(a, e)
      }
    }
    adj[a].delete(b)
    adj[b].clear()
    ver[a] += 1
    for (const [nb, e] of adj[a]) {
      const c = costOf(a, nb, e)
      if (c < Infinity) push(c, Math.min(a, nb), Math.max(a, nb))
    }
  }
  const rootOf = (r0: number): number => {
    let r = r0
    while (parent[r] !== r) r = parent[r]
    let x = r0
    while (parent[x] !== r) {
      const next = parent[x]
      parent[x] = r
      x = next
    }
    return r
  }
  const region = new Int32Array(N)
  for (let p = 0; p < N; p += 1) region[p] = rootOf(label[p])

  // 每个区域拟合平面 → 去掉离群（物体边上的渐变）再拟一次 → 拟合得好就替换
  const planes: Array<Plane | null> = new Array(R).fill(null)
  for (let r = 0; r < R; r += 1) if (parent[r] === r) planes[r] = planeOf(st, r * NS)
  const sse = new Float64Array(R)
  const sw = new Float64Array(R)
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const p = y * w + x
      const r = region[p]
      const pl = planes[r] as Plane
      const e = dn[p] - (pl.a * U[x] + pl.b * V[y] + pl.c)
      sse[r] += weight[p] * e * e
      sw[r] += weight[p]
    }
  const cut2 = new Float64Array(R)
  for (let r = 0; r < R; r += 1) if (sw[r] > 0) cut2[r] = Math.max(0.03 * 0.03, 6.25 * (sse[r] / sw[r]))
  const st2 = new Float64Array(R * NS)
  const inl = new Float64Array(R)
  const all = new Float64Array(R)
  for (let y = 0; y < h; y += 1) {
    const v = V[y]
    for (let x = 0; x < w; x += 1) {
      const p = y * w + x
      const r = region[p]
      const pl = planes[r] as Plane
      const u = U[x]
      const d = dn[p]
      const om = weight[p]
      all[r] += 1
      const e = d - (pl.a * u + pl.b * v + pl.c)
      if (om * e * e > cut2[r]) continue
      inl[r] += 1
      const o = r * NS
      st2[o] += om
      st2[o + 1] += om * u
      st2[o + 2] += om * v
      st2[o + 3] += om * u * u
      st2[o + 4] += om * v * v
      st2[o + 5] += om * u * v
      st2[o + 6] += om * d
      st2[o + 7] += om * u * d
      st2[o + 8] += om * v * d
      st2[o + 9] += om * d * d
    }
  }
  // 每个区域近度的分布（256 格直方图）：起伏小、面积够的当一个物体，整块取中位数（一个物体不会被阈值切成两半）
  const hist = new Int32Array(R * 256)
  for (let p = 0; p < N; p += 1) hist[region[p] * 256 + Math.round(Q[p])] += 1
  /** 0 = 保留原值，1 = 换成平面，2 = 整块一个深度 */
  const use = new Uint8Array(R)
  const flat = new Float32Array(R)
  let replaced = 0
  let objects = 0
  for (let r = 0; r < R; r += 1) {
    if (parent[r] !== r || !all[r]) continue
    const o = r * 256
    const n = all[r]
    let acc = 0
    let p10 = -1
    let p50 = -1
    let p90 = -1
    for (let q = 0; q < 256; q += 1) {
      acc += hist[o + q]
      if (p10 < 0 && acc >= n * 0.1) p10 = q
      if (p50 < 0 && acc >= n * 0.5) p50 = q
      if (p90 < 0 && acc >= n * 0.9) {
        p90 = q
        break
      }
    }
    if (n >= objectCells * cell && p90 - p10 <= objectRange) {
      use[r] = 2
      // 近度中位数 → 归一化逆深度（nearnessOf 的反函数）
      flat[r] = p50 <= 0 ? 0 : Math.exp((p50 / 255) * -Math.log(FLOOR) + Math.log(FLOOR))
      replaced += n
      objects += 1
      continue
    }
    const pl = planeOf(st2, r * NS)
    if (inl[r] / n >= 0.7 && pl.mse <= replaceFit2) {
      planes[r] = pl
      use[r] = 1
      replaced += n
    }
  }
  const out = new Float32Array(N)
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const p = y * w + x
      const r = region[p]
      if (use[r] === 2) out[p] = flat[r]
      else if (use[r] === 1) {
        const pl = planes[r] as Plane
        out[p] = Math.max(0, pl.a * U[x] + pl.b * V[y] + pl.c)
      } else out[p] = dn[p]
    }
  return {
    dn: out,
    stats: { superpixels: R, regions, replaced: Math.round((replaced / N) * 1000) / 1000, objects, ms: Date.now() - started },
    ...(opts.debug ? { region, use } : {})
  }
}

/**
 * 模型输出（mw×mh 的相对逆深度）→ outW×outH 的 8 位近度。
 * 给了照片（guide：解码好的 RGBA）就按照片里的线贴齐（snapDepthToLines）；没给就是平滑的深度（老做法）。
 */
export function nearnessFromDepth(
  depth: Float32Array,
  mw: number,
  mh: number,
  outW: number,
  outH: number,
  guide?: { rgba: Uint8Array; w: number; h: number },
  opts?: SnapOpts
): { near: Uint8Array; snap?: SnapStats; region?: Int32Array; use?: Uint8Array } {
  const hi = depthHi(depth)
  if (!(hi > 0)) return { near: new Uint8Array(outW * outH) }
  const dn = resampleBilinear(depth, mw, mh, outW, outH)
  for (let p = 0; p < dn.length; p += 1) dn[p] /= hi
  if (!guide) return { near: nearnessOf(dn) }
  const lab = guideLab(guide.rgba, guide.w, guide.h, outW, outH)
  const snapped = snapDepthToLines(dn, lab, outW, outH, opts)
  return { near: nearnessOf(snapped.dn), snap: snapped.stats, region: snapped.region, use: snapped.use }
}
