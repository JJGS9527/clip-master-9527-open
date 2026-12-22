/**
 * 抠像窗口里的遮罩运算（纯函数，不碰界面和 store；components/CoverMatteDialog.tsx 用）。
 * 遮罩都是 w×h、0..255（255 = 保留），按图片长边 1024 算（和 SAM 出的遮罩同一个尺寸）。
 */

/** 遮罩尺寸：按图片比例，长边 long（和 main/sam/samCore.maskSizeFor 同一个公式，SAM 出的遮罩就是这么大） */
export function matteMaskSize(aspect: number, long = 1024): { w: number; h: number } {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9
  if (a >= 1) return { w: long, h: Math.max(8, Math.round(long / a)) }
  return { w: Math.max(8, Math.round(long * a)), h: long }
}

/** 双线性重采样（SAM 把极端比例夹到 1:8 以内，出来的尺寸可能和窗口里的对不上） */
export function resampleMask(src: Uint8Array, sw: number, sh: number, dw: number, dh: number): Uint8Array {
  if (sw === dw && sh === dh) return src
  const out = new Uint8Array(dw * dh)
  const sx = sw / dw
  const sy = sh / dh
  for (let y = 0; y < dh; y += 1) {
    const fy = Math.max(0, (y + 0.5) * sy - 0.5)
    const y0 = Math.min(sh - 1, Math.floor(fy))
    const y1 = Math.min(sh - 1, y0 + 1)
    const wy = fy - y0
    for (let x = 0; x < dw; x += 1) {
      const fx = Math.max(0, (x + 0.5) * sx - 0.5)
      const x0 = Math.min(sw - 1, Math.floor(fx))
      const x1 = Math.min(sw - 1, x0 + 1)
      const wx = fx - x0
      const top = (src[y0 * sw + x0] as number) * (1 - wx) + (src[y0 * sw + x1] as number) * wx
      const bottom = (src[y1 * sw + x0] as number) * (1 - wx) + (src[y1 * sw + x1] as number) * wx
      out[y * dw + x] = Math.round(top * (1 - wy) + bottom * wy)
    }
  }
  return out
}

/**
 * 一维的滑动最大 / 最小值（van Herk / Gil-Werman：每个像素常数次比较，半径多大都一样快）。
 * 两头按「不影响结果」的值补齐（扩展补 0，收缩补 255），窗口永远是满长度。
 */
function morphLine(src: Uint8Array, dst: Uint8Array, off: number, stride: number, n: number, r: number, grow: boolean, buf: Uint8Array[]): void {
  const k = 2 * r + 1
  const len = n + 2 * r
  const line = buf[0] as Uint8Array
  const g = buf[1] as Uint8Array
  const hh = buf[2] as Uint8Array
  const pad = grow ? 0 : 255
  for (let i = 0; i < len; i += 1) {
    const j = i - r
    line[i] = j >= 0 && j < n ? (src[off + j * stride] as number) : pad
  }
  for (let i = 0; i < len; i += 1) {
    const v = line[i] as number
    if (i % k === 0) g[i] = v
    else {
      const p = g[i - 1] as number
      g[i] = grow ? (v > p ? v : p) : v < p ? v : p
    }
  }
  for (let i = len - 1; i >= 0; i -= 1) {
    const v = line[i] as number
    if (i === len - 1 || (i + 1) % k === 0) hh[i] = v
    else {
      const p = hh[i + 1] as number
      hh[i] = grow ? (v > p ? v : p) : v < p ? v : p
    }
  }
  for (let j = 0; j < n; j += 1) {
    const a = hh[j] as number
    const b = g[j + 2 * r] as number
    dst[off + j * stride] = grow ? (a > b ? a : b) : a < b ? a : b
  }
}

/** 扩展（r > 0）/ 收缩（r < 0）r 个像素：方形结构元，先横后竖 */
export function morphMask(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const rr = Math.round(Math.abs(r))
  if (!rr) return src
  const grow = r > 0
  const size = Math.max(w, h) + 2 * rr
  const buf = [new Uint8Array(size), new Uint8Array(size), new Uint8Array(size)]
  const tmp = new Uint8Array(w * h)
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y += 1) morphLine(src, tmp, y * w, 1, w, rr, grow, buf)
  for (let x = 0; x < w; x += 1) morphLine(tmp, out, x, w, h, rr, grow, buf)
  return out
}

/** 一遍盒式模糊（半径 r，边界按实际覆盖的像素数平均） */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y += 1) {
    const row = y * w
    let acc = 0
    for (let x = 0; x <= Math.min(w - 1, r); x += 1) acc += src[row + x] as number
    for (let x = 0; x < w; x += 1) {
      if (x > 0) {
        if (x + r < w) acc += src[row + x + r] as number
        if (x - r - 1 >= 0) acc -= src[row + x - r - 1] as number
      }
      tmp[row + x] = acc / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1)
    }
  }
  for (let x = 0; x < w; x += 1) {
    let acc = 0
    for (let y = 0; y <= Math.min(h - 1, r); y += 1) acc += tmp[y * w + x] as number
    for (let y = 0; y < h; y += 1) {
      if (y > 0) {
        if (y + r < h) acc += tmp[(y + r) * w + x] as number
        if (y - r - 1 >= 0) acc -= tmp[(y - r - 1) * w + x] as number
      }
      out[y * w + x] = acc / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1)
    }
  }
  return out
}

/** 羽化 r 个像素：两遍盒式模糊（近似高斯，边缘过渡大约 r 宽） */
export function featherMask(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const rr = Math.max(0, Math.round(r / 2))
  if (!rr) return src
  const f = new Float32Array(w * h)
  for (let i = 0; i < f.length; i += 1) f[i] = src[i] as number
  const blurred = boxBlur(boxBlur(f, w, h, rr), w, h, rr)
  const out = new Uint8Array(w * h)
  for (let i = 0; i < out.length; i += 1) out[i] = Math.round(blurred[i] as number)
  return out
}

/**
 * 魔棒 / 按颜色选：以 (sx, sy) 那一小块（3×3 平均）的颜色为准，颜色差在 tol 以内的像素选中（255），
 * 再往外 tol 的四分之一做软边（边上不是一刀切的锯齿）。
 * contiguous = 只选和点到的地方连在一起的（四邻接泛洪）；false = 整张图里颜色接近的全选（白底产品图一下去掉整片背景）。
 * rgba 是 w×h 的像素（窗口里按遮罩尺寸画的预览图），tol 是颜色差（0..255，按人眼对红绿蓝的敏感度加权）
 */
export function colorSelect(rgba: Uint8ClampedArray, w: number, h: number, sx: number, sy: number, tol: number, contiguous: boolean): Uint8Array {
  const n = w * h
  const out = new Uint8Array(n)
  if (rgba.length < n * 4) return out
  const x0 = Math.min(w - 1, Math.max(0, Math.round(sx)))
  const y0 = Math.min(h - 1, Math.max(0, Math.round(sy)))
  let r = 0
  let g = 0
  let b = 0
  let k = 0
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = x0 + dx
      const y = y0 + dy
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      const j = (y * w + x) * 4
      r += rgba[j] as number
      g += rgba[j + 1] as number
      b += rgba[j + 2] as number
      k += 1
    }
  }
  r /= k
  g /= k
  b /= k
  const thr = Math.max(1, tol)
  const soft = Math.max(2, thr * 0.25)
  const dist = (i: number): number => {
    const j = i * 4
    const dr = (rgba[j] as number) - r
    const dg = (rgba[j + 1] as number) - g
    const db = (rgba[j + 2] as number) - b
    return Math.sqrt((2 * dr * dr + 4 * dg * dg + 3 * db * db) / 9)
  }
  const edge = (d: number): number => (d <= thr ? 255 : d < thr + soft ? Math.round(255 * (1 - (d - thr) / soft)) : 0)
  if (!contiguous) {
    for (let i = 0; i < n; i += 1) out[i] = edge(dist(i))
    return out
  }
  const seen = new Uint8Array(n)
  const queue = new Int32Array(n)
  let head = 0
  let tail = 0
  const seed = y0 * w + x0
  seen[seed] = 1
  queue[tail++] = seed
  while (head < tail) {
    const i = queue[head++] as number
    out[i] = 255
    const x = i % w
    const y = (i - x) / w
    const visit = (j: number): void => {
      if (seen[j]) return
      seen[j] = 1
      const d = dist(j)
      if (d <= thr) queue[tail++] = j
      else if (d < thr + soft) out[j] = Math.max(out[j] as number, edge(d))
    }
    if (x > 0) visit(i - 1)
    if (x < w - 1) visit(i + 1)
    if (y > 0) visit(i - w)
    if (y < h - 1) visit(i + w)
  }
  return out
}

/**
 * 合成最终遮罩：max(主体, 保留笔) × (1 − 擦除笔) → 收缩 / 扩展 → 羽化。
 * subject 为 null = 整张保留；invert = 主体反过来（整张保留 → 整张去掉，「从空白开始」只留圈出来的部分）；
 * keep / remove 是笔迹 / 选区画布的 RGBA（只看透明度那一路）。
 */
export function composeMatte(input: {
  w: number
  h: number
  subject: Uint8Array | null
  invert?: boolean
  keep: Uint8ClampedArray | null
  remove: Uint8ClampedArray | null
  grow: number
  feather: number
}): Uint8Array {
  const { w, h, subject, keep, remove } = input
  const n = w * h
  let out: Uint8Array = new Uint8Array(n)
  for (let i = 0; i < n; i += 1) {
    let v = subject ? (subject[i] as number) : 255
    if (input.invert) v = 255 - v
    if (keep) {
      const k = keep[i * 4 + 3] as number
      if (k > v) v = k
    }
    if (remove) {
      const e = remove[i * 4 + 3] as number
      if (e) v = Math.round((v * (255 - e)) / 255)
    }
    out[i] = v
  }
  out = morphMask(out, w, h, input.grow)
  out = featherMask(out, w, h, input.feather)
  return out
}

/** 乘上原图自带的透明度（别人做的透明 PNG：透明的地方本来就没东西，窗口里照实显示） */
export function lockMask(mask: Uint8Array, lock: Uint8Array | null): Uint8Array {
  if (!lock || lock.length !== mask.length) return mask
  const out = new Uint8Array(mask.length)
  for (let i = 0; i < mask.length; i += 1) out[i] = Math.round(((mask[i] as number) * (lock[i] as number)) / 255)
  return out
}

/** 保留下来的部分占多少（≥128 算保留） */
export function maskShare(mask: Uint8Array): number {
  if (!mask.length) return 0
  let fg = 0
  for (let i = 0; i < mask.length; i += 1) if ((mask[i] as number) >= 128) fg += 1
  return fg / mask.length
}
