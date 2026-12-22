/**
 * 抠像边缘修整（MODNet / BiRefNet 抠像效果条上的「边缘收缩 / 边缘硬度 / 边缘羽化」，见 shared/matting.ts 的 MattingRefine）。
 * 只动 RGBA 里的 alpha，原地改。都是 0 时不调用（和原来一模一样）。
 * 纯函数、只依赖类型：自检 tmp-audit/matting-refine-test.mjs 直接打包它跑。
 */
import type { MattingRefine } from '../shared/matting'

/** 一行 / 一列上的滑动最小值（收缩）或最大值（外扩），半径 r（O(n·r)，r ≤ 10） */
function minMaxPass(src: Uint8Array, dst: Uint8Array, w: number, h: number, r: number, takeMin: boolean, horizontal: boolean): void {
  const lenA = horizontal ? h : w
  const lenB = horizontal ? w : h
  for (let a = 0; a < lenA; a += 1) {
    for (let b = 0; b < lenB; b += 1) {
      let v = takeMin ? 255 : 0
      const from = Math.max(0, b - r)
      const to = Math.min(lenB - 1, b + r)
      for (let k = from; k <= to; k += 1) {
        const at = horizontal ? a * w + k : k * w + a
        const x = src[at]
        if (takeMin ? x < v : x > v) v = x
      }
      dst[horizontal ? a * w + b : b * w + a] = v
    }
  }
}

/** 盒式模糊（滑动和），半径 r */
function boxPass(src: Float32Array, dst: Float32Array, w: number, h: number, r: number, horizontal: boolean): void {
  const lenA = horizontal ? h : w
  const lenB = horizontal ? w : h
  const at = (a: number, b: number): number => (horizontal ? a * w + b : b * w + a)
  for (let a = 0; a < lenA; a += 1) {
    let sum = 0
    let count = 0
    for (let k = 0; k <= Math.min(lenB - 1, r); k += 1) {
      sum += src[at(a, k)]
      count += 1
    }
    for (let b = 0; b < lenB; b += 1) {
      dst[at(a, b)] = sum / count
      const add = b + r + 1
      const drop = b - r
      if (add < lenB) {
        sum += src[at(a, add)]
        count += 1
      }
      if (drop >= 0) {
        sum -= src[at(a, drop)]
        count -= 1
      }
    }
  }
}

export function refineAlpha(rgba: Uint8Array | Uint8ClampedArray | Buffer, w: number, h: number, refine: MattingRefine | undefined): void {
  if (!refine || w <= 0 || h <= 0) return
  const choke = Math.round(Math.max(-10, Math.min(10, refine.choke ?? 0)))
  const hardness = Math.max(0, Math.min(1, refine.hardness ?? 0))
  const feather = Math.round(Math.max(0, Math.min(20, refine.feather ?? 0)))
  if (!choke && !hardness && !feather) return
  const n = w * h
  let alpha = new Uint8Array(n)
  for (let p = 0; p < n; p += 1) alpha[p] = rgba[p * 4 + 3]
  if (choke) {
    // 收缩 = 取邻域最小值（主体变小），外扩 = 取最大值；先横后竖（方形邻域）
    const tmp = new Uint8Array(n)
    const out = new Uint8Array(n)
    minMaxPass(alpha, tmp, w, h, Math.abs(choke), choke > 0, true)
    minMaxPass(tmp, out, w, h, Math.abs(choke), choke > 0, false)
    alpha = out
  }
  if (hardness) {
    // 以 50% 为界把半透明边往两头推：斜率 1 → 20
    const k = 1 + hardness * 19
    for (let p = 0; p < n; p += 1) {
      const v = (alpha[p] / 255 - 0.5) * k + 0.5
      alpha[p] = Math.round(Math.max(0, Math.min(1, v)) * 255)
    }
  }
  if (feather) {
    // 两遍盒式模糊（横 + 竖）做两次 ≈ 高斯羽化
    const a = Float32Array.from(alpha)
    const b = new Float32Array(n)
    for (let pass = 0; pass < 2; pass += 1) {
      boxPass(a, b, w, h, feather, true)
      boxPass(b, a, w, h, feather, false)
    }
    for (let p = 0; p < n; p += 1) alpha[p] = Math.round(Math.max(0, Math.min(255, a[p])))
  }
  for (let p = 0; p < n; p += 1) rgba[p * 4 + 3] = alpha[p]
}
