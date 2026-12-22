/**
 * 人物显隐（personVanishTools.ts）算空景用的纯像素运算：不碰 DOM、不碰工程，单独拿出来好测。
 *
 * - medianPlate：每个像素在「这一帧这里没被挡住」的那些帧里按亮度取中位数那一帧的颜色；哪一帧都被挡着的是洞。
 * - pushPull：金字塔插值补洞（由粗到细用周围颜色抹平）。
 * - dilate / softMask：遮罩外扩、软边蒙版（SD 局部重绘用）。
 */

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

export const lumaOf = (d: ArrayLike<number>, i: number): number => (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8

/** 每个像素在「这里没有要去掉的人」的那些帧里，按亮度取中位数那一帧的颜色；哪一帧都被挡着的是洞 */
export function medianPlate(frames: Array<{ data: ArrayLike<number> }>, valid: Uint8Array[], w: number, h: number): { data: Uint8ClampedArray; hole: Uint8Array; holes: number } {
  const n = frames.length
  const lum = frames.map((f) => {
    const L = new Uint8Array(w * h)
    for (let p = 0; p < w * h; p += 1) L[p] = lumaOf(f.data, p * 4)
    return L
  })
  const out = new Uint8ClampedArray(w * h * 4)
  const hole = new Uint8Array(w * h)
  const idx = new Int32Array(n)
  const key = new Int32Array(n)
  let holes = 0
  for (let p = 0; p < w * h; p += 1) {
    let m = 0
    for (let k = 0; k < n; k += 1) {
      if (!valid[k][p]) continue
      const v = lum[k][p]
      let j = m
      while (j > 0 && key[j - 1] > v) {
        key[j] = key[j - 1]
        idx[j] = idx[j - 1]
        j -= 1
      }
      key[j] = v
      idx[j] = k
      m += 1
    }
    const i = p * 4
    out[i + 3] = 255
    if (!m) {
      hole[p] = 1
      holes += 1
      continue
    }
    const src = frames[idx[m >> 1]].data
    out[i] = src[i]
    out[i + 1] = src[i + 1]
    out[i + 2] = src[i + 2]
  }
  return { data: out, hole, holes }
}

/** 金字塔插值（push-pull）：洞用周围的颜色由粗到细抹平。小洞看不出来，大洞是一块糊 */
export function pushPull(src: Uint8ClampedArray, hole: Uint8Array, w: number, h: number): Uint8ClampedArray {
  type Lv = { w: number; h: number; c: Float32Array; a: Float32Array }
  const c0 = new Float32Array(w * h * 3)
  const a0 = new Float32Array(w * h)
  for (let p = 0; p < w * h; p += 1) {
    if (hole[p]) continue
    a0[p] = 1
    c0[p * 3] = src[p * 4]
    c0[p * 3 + 1] = src[p * 4 + 1]
    c0[p * 3 + 2] = src[p * 4 + 2]
  }
  const levels: Lv[] = [{ w, h, c: c0, a: a0 }]
  while (levels.length < 20) {
    const L = levels[levels.length - 1]
    if (L.w <= 1 && L.h <= 1) break
    const nw = Math.max(1, Math.ceil(L.w / 2))
    const nh = Math.max(1, Math.ceil(L.h / 2))
    const c = new Float32Array(nw * nh * 3)
    const a = new Float32Array(nw * nh)
    for (let y = 0; y < nh; y += 1) {
      for (let x = 0; x < nw; x += 1) {
        let sa = 0
        let sr = 0
        let sg = 0
        let sb = 0
        for (let dy = 0; dy < 2; dy += 1) {
          const sy = y * 2 + dy
          if (sy >= L.h) continue
          for (let dx = 0; dx < 2; dx += 1) {
            const sx = x * 2 + dx
            if (sx >= L.w) continue
            const q = sy * L.w + sx
            const wq = L.a[q]
            if (!wq) continue
            sa += wq
            sr += L.c[q * 3] * wq
            sg += L.c[q * 3 + 1] * wq
            sb += L.c[q * 3 + 2] * wq
          }
        }
        const p = y * nw + x
        if (sa > 0) {
          c[p * 3] = sr / sa
          c[p * 3 + 1] = sg / sa
          c[p * 3 + 2] = sb / sa
          a[p] = Math.min(1, sa)
        }
      }
    }
    levels.push({ w: nw, h: nh, c, a })
  }
  for (let l = levels.length - 2; l >= 0; l -= 1) {
    const L = levels[l]
    const U = levels[l + 1]
    for (let y = 0; y < L.h; y += 1) {
      const uy = clamp((y + 0.5) / 2 - 0.5, 0, U.h - 1)
      const y0 = Math.floor(uy)
      const y1 = Math.min(U.h - 1, y0 + 1)
      const fy = uy - y0
      for (let x = 0; x < L.w; x += 1) {
        const p = y * L.w + x
        const wa = L.a[p]
        if (wa >= 1) continue
        const ux = clamp((x + 0.5) / 2 - 0.5, 0, U.w - 1)
        const x0 = Math.floor(ux)
        const x1 = Math.min(U.w - 1, x0 + 1)
        const fx = ux - x0
        for (let ch = 0; ch < 3; ch += 1) {
          const top = U.c[(y0 * U.w + x0) * 3 + ch] * (1 - fx) + U.c[(y0 * U.w + x1) * 3 + ch] * fx
          const bot = U.c[(y1 * U.w + x0) * 3 + ch] * (1 - fx) + U.c[(y1 * U.w + x1) * 3 + ch] * fx
          L.c[p * 3 + ch] = L.c[p * 3 + ch] * wa + (top * (1 - fy) + bot * fy) * (1 - wa)
        }
        L.a[p] = 1
      }
    }
  }
  const out = new Uint8ClampedArray(src)
  for (let p = 0; p < w * h; p += 1) {
    if (!hole[p]) continue
    out[p * 4] = c0[p * 3]
    out[p * 4 + 1] = c0[p * 3 + 1]
    out[p * 4 + 2] = c0[p * 3 + 2]
    out[p * 4 + 3] = 255
  }
  return out
}

/** 盒式模糊一遍（行、列各一次滑窗） */
export function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  const n = 2 * r + 1
  for (let y = 0; y < h; y += 1) {
    const row = y * w
    let acc = 0
    for (let x = -r; x <= r; x += 1) acc += src[row + clamp(x, 0, w - 1)]
    for (let x = 0; x < w; x += 1) {
      tmp[row + x] = acc / n
      acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)]
    }
  }
  for (let x = 0; x < w; x += 1) {
    let acc = 0
    for (let y = -r; y <= r; y += 1) acc += tmp[clamp(y, 0, h - 1) * w + x]
    for (let y = 0; y < h; y += 1) {
      out[y * w + x] = acc / n
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]
    }
  }
  return out
}

/** 遮罩往外扩 r 像素（模糊后只要沾到一点就算） */
export function dilate(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r < 1) return mask
  const f = new Float32Array(w * h)
  for (let p = 0; p < w * h; p += 1) f[p] = mask[p]
  const b = boxBlur(f, w, h, r)
  const out = new Uint8Array(w * h)
  for (let p = 0; p < w * h; p += 1) out[p] = b[p] > 0.02 ? 1 : 0
  return out
}

/** 软边蒙版（0..1）：洞往外扩 r 再羽化，洞本身恒为 1 */
export function softMask(hole: Uint8Array, w: number, h: number, r: number): Float32Array {
  const grown = dilate(hole, w, h, r)
  const f = new Float32Array(w * h)
  for (let p = 0; p < w * h; p += 1) f[p] = grown[p]
  const soft = boxBlur(f, w, h, Math.max(1, Math.round(r / 2)))
  for (let p = 0; p < w * h; p += 1) if (hole[p]) soft[p] = 1
  return soft
}
