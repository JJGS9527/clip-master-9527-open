/**
 * 物体分割的前后处理（纯函数，不依赖 node / 浏览器）：贴纸抠图的「模型」档 —— 实景底、花底按颜色抠不了的物件图，
 * 用设置里下载过的通用分割模型抠（人民币平铺在桌上、油桶站在油田里那种）。
 * 主进程 main/objectSegment.ts 负责找模型、跑 ONNX；自检脚本直接测这里。
 *
 * 各家模型的口径（和训练时一致才抠得准；onnx-community 的 preprocessor_config.json / rembg 的写法）：
 * - BiRefNet（Lite / General）、BEN2：拉伸到 1024×1024，ImageNet 均值方差，输出是 logit → sigmoid；
 * - IS-Net（isnet-general-use）：1024×1024，x/255 − 0.5（方差 1），输出按最小 / 最大值拉到 0–1；
 * - U²-NetP：320×320，ImageNet 均值方差，输出按最小 / 最大值拉到 0–1。
 * 都是直接拉伸成正方形（不加黑边）—— 训练时就是这么喂的，加黑边反而会让模型把黑边当背景的一部分去「理解」。
 */

export type SegFamily = 'birefnet' | 'isnet' | 'u2net' | 'ben2'

/**
 * 按这个顺序找（设置 → AI 抠像里下载过哪个就用哪个）：通用物体模型优先，人像专用的不在里面（会把物件当背景）。
 * Lite 在前：CPU 上一张 1–3 秒，质量和 General 差得不多；U²-NetP 最小最糙，垫底。
 */
export const SEG_MODEL_ORDER = [
  'birefnet-lite-fp16',
  'birefnet-lite',
  'isnet-general',
  'isnet-general-q8',
  'birefnet-general-fp16',
  'birefnet-general-244',
  'ben2-fp16',
  'u2netp'
] as const

export const SEG_MODEL_NAMES: Record<string, string> = {
  'birefnet-lite-fp16': 'BiRefNet Lite',
  'birefnet-lite': 'BiRefNet Lite',
  'isnet-general': 'IS-Net',
  'isnet-general-q8': 'IS-Net Q8',
  'birefnet-general-fp16': 'BiRefNet General',
  'birefnet-general-244': 'BiRefNet General',
  'ben2-fp16': 'BEN2',
  u2netp: 'U²-NetP'
}

export function segFamily(id: string): SegFamily {
  const s = id.toLowerCase()
  if (s.startsWith('isnet')) return 'isnet'
  if (s.startsWith('u2net')) return 'u2net'
  if (s.startsWith('ben2')) return 'ben2'
  return 'birefnet'
}

export const segInputSize = (family: SegFamily): number => (family === 'u2net' ? 320 : 1024)

type Pixels = Uint8Array | Uint8ClampedArray

/** 双线性取一个像素的某个通道（坐标是源图的连续坐标，像素中心在 +0.5） */
function bilinear(px: Pixels, w: number, h: number, x: number, y: number, c: number): number {
  const fx = Math.min(w - 1, Math.max(0, x - 0.5))
  const fy = Math.min(h - 1, Math.max(0, y - 0.5))
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const x1 = Math.min(w - 1, x0 + 1)
  const y1 = Math.min(h - 1, y0 + 1)
  const tx = fx - x0
  const ty = fy - y0
  const a = px[(y0 * w + x0) * 4 + c] as number
  const b = px[(y0 * w + x1) * 4 + c] as number
  const d = px[(y1 * w + x0) * 4 + c] as number
  const e = px[(y1 * w + x1) * 4 + c] as number
  return (a * (1 - tx) + b * tx) * (1 - ty) + (d * (1 - tx) + e * tx) * ty
}

/**
 * RGBA → NCHW float32：拉伸到 size×size（缩小得多时先按格子求平均，不然一张 2048 的图缩到 320 全是锯齿），
 * 透明的像素按白底算（透明 PNG 的透明处 RGB 常常是黑的，模型会把它当成黑色背景里的东西）。
 */
export function segPreprocess(rgba: Pixels, width: number, height: number, family: SegFamily): { data: Float32Array; size: number } {
  const size = segInputSize(family)
  const plane = size * size
  const out = new Float32Array(plane * 3)
  const imagenet = family !== 'isnet'
  const mean = imagenet ? [0.485, 0.456, 0.406] : [0.5, 0.5, 0.5]
  const std = imagenet ? [0.229, 0.224, 0.225] : [1, 1, 1]
  const sx = width / size
  const sy = height / size
  // 缩得多（一个目标像素盖住好几个源像素）就在格子里取 n×n 个点求平均
  const n = Math.max(1, Math.min(4, Math.round(Math.max(sx, sy))))
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0
      let g = 0
      let b = 0
      for (let j = 0; j < n; j += 1) {
        for (let i = 0; i < n; i += 1) {
          const px = (x + (i + 0.5) / n) * sx
          const py = (y + (j + 0.5) / n) * sy
          const a = bilinear(rgba, width, height, px, py, 3) / 255
          r += bilinear(rgba, width, height, px, py, 0) * a + 255 * (1 - a)
          g += bilinear(rgba, width, height, px, py, 1) * a + 255 * (1 - a)
          b += bilinear(rgba, width, height, px, py, 2) * a + 255 * (1 - a)
        }
      }
      const k = n * n * 255
      const o = y * size + x
      out[o] = (r / k - (mean[0] as number)) / (std[0] as number)
      out[plane + o] = (g / k - (mean[1] as number)) / (std[1] as number)
      out[plane * 2 + o] = (b / k - (mean[2] as number)) / (std[2] as number)
    }
  }
  return { data: out, size }
}

/** 模型输出 → 0–1 的遮罩：BiRefNet / BEN2 是 logit（已经在 0–1 里的就不再 sigmoid），IS-Net / U²-Net 按最小最大值拉开 */
export function segPostprocess(raw: ArrayLike<number>, family: SegFamily): Float32Array {
  const out = new Float32Array(raw.length)
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < raw.length; i += 1) {
    const v = raw[i] as number
    if (v < min) min = v
    if (v > max) max = v
  }
  if (family === 'birefnet' || family === 'ben2') {
    const logits = min < -0.01 || max > 1.01
    for (let i = 0; i < raw.length; i += 1) {
      const v = raw[i] as number
      out[i] = logits ? 1 / (1 + Math.exp(-v)) : Math.min(1, Math.max(0, v))
    }
    return out
  }
  const span = max - min
  for (let i = 0; i < raw.length; i += 1) out[i] = span > 1e-6 ? ((raw[i] as number) - min) / span : 0
  return out
}

/** 遮罩（mw×mh，0–1）双线性放回原图大小 → 0–255；很淡的一层（< 8）直接清掉，不留一层雾 */
export function segResizeMask(mask: ArrayLike<number>, mw: number, mh: number, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height)
  for (let y = 0; y < height; y += 1) {
    const fy = Math.min(mh - 1, Math.max(0, ((y + 0.5) * mh) / height - 0.5))
    const y0 = Math.floor(fy)
    const y1 = Math.min(mh - 1, y0 + 1)
    const ty = fy - y0
    for (let x = 0; x < width; x += 1) {
      const fx = Math.min(mw - 1, Math.max(0, ((x + 0.5) * mw) / width - 0.5))
      const x0 = Math.floor(fx)
      const x1 = Math.min(mw - 1, x0 + 1)
      const tx = fx - x0
      const v =
        ((mask[y0 * mw + x0] as number) * (1 - tx) + (mask[y0 * mw + x1] as number) * tx) * (1 - ty) +
        ((mask[y1 * mw + x0] as number) * (1 - tx) + (mask[y1 * mw + x1] as number) * tx) * ty
      const a = Math.round(Math.min(1, Math.max(0, v)) * 255)
      out[y * width + x] = a < 8 ? 0 : a
    }
  }
  return out
}

/**
 * 这张遮罩能不能用：
 * - 前景不到 1%：没找到物件（模型看不出主体）；
 * - 前景超过 96%，或者画面四条边大半都是前景：整张图都被当成了物件（满幅的风景 / 室内照片）—— 这种还是按照片卡放。
 */
export function segVerdict(
  alpha: ArrayLike<number>,
  width: number,
  height: number
): { ok: boolean; share: number; border: number; soft: number; reason?: 'empty' | 'full' | 'unsure' } {
  let fg = 0
  let soft = 0
  let any = 0
  for (let i = 0; i < alpha.length; i += 1) {
    const a = alpha[i] as number
    if (a >= 128) fg += 1
    if (a > 24) {
      any += 1
      if (a < 232) soft += 1
    }
  }
  const softShare = any ? soft / any : 0
  let edge = 0
  let edgeFg = 0
  const at = (x: number, y: number): void => {
    edge += 1
    if ((alpha[y * width + x] as number) >= 128) edgeFg += 1
  }
  for (let x = 0; x < width; x += 1) {
    at(x, 0)
    at(x, height - 1)
  }
  for (let y = 1; y < height - 1; y += 1) {
    at(0, y)
    at(width - 1, y)
  }
  const share = alpha.length ? fg / alpha.length : 0
  const border = edge ? edgeFg / edge : 0
  if (share < 0.01) return { ok: false, share, border, soft: softShare, reason: 'empty' }
  if (share > 0.96 || border > 0.6) return { ok: false, share, border, soft: softShare, reason: 'full' }
  /**
   * 拿不准：遮罩里大片是半透明的（实测：一张百元钞特写，模型只认出「100」、花和头像，纸面成了一片斑驳的半透明，56%；
   * 白底上的抽油机剪影 7%）。这种抠出来是个鬼影，不如按照片卡放。
   */
  if (softShare > SEG_SOFT_MAX) return { ok: false, share, border, soft: softShare, reason: 'unsure' }
  return { ok: true, share, border, soft: softShare }
}

/** 遮罩里半透明的像素（在物件范围里）超过这么多就算模型拿不准 */
export const SEG_SOFT_MAX = 0.35

/**
 * 清掉离主体很远的碎渣（实测：黑油桶左边一片白色的半透明斑点，是背景里的反光被模型当成了一点点前景）：
 * 1. alpha ≥ 128 的像素按 4 邻接连成块，留下最大的那块和不小于它 2% 的块（两件物件并排都留得住），小碎块不要；
 * 2. 留下的块往外扩一圈（短边的 1%，至少 2 像素）当「保留区」：物件边上的半透明抗锯齿、发丝在区里，照留；
 * 3. 保留区外面的 alpha 全清零。
 * 原地改，返回去掉了几块。判断能不能用（segVerdict）要在这之前做 —— 不然拿不准的那种也会被「清干净」。
 */
export function segCleanup(alpha: Uint8Array, width: number, height: number): { removed: number; kept: number } {
  const N = width * height
  const label = new Int32Array(N).fill(-1)
  const areas: number[] = []
  const stack = new Int32Array(N)
  for (let i = 0; i < N; i += 1) {
    if (label[i] !== -1 || (alpha[i] as number) < 128) continue
    const id = areas.length
    let top = 0
    let area = 0
    stack[top++] = i
    label[i] = id
    while (top > 0) {
      const p = stack[--top] as number
      area += 1
      const x = p % width
      const y = (p - x) / width
      if (x > 0 && label[p - 1] === -1 && (alpha[p - 1] as number) >= 128) {
        label[p - 1] = id
        stack[top++] = p - 1
      }
      if (x < width - 1 && label[p + 1] === -1 && (alpha[p + 1] as number) >= 128) {
        label[p + 1] = id
        stack[top++] = p + 1
      }
      if (y > 0 && label[p - width] === -1 && (alpha[p - width] as number) >= 128) {
        label[p - width] = id
        stack[top++] = p - width
      }
      if (y < height - 1 && label[p + width] === -1 && (alpha[p + width] as number) >= 128) {
        label[p + width] = id
        stack[top++] = p + width
      }
    }
    areas.push(area)
  }
  if (!areas.length) return { removed: 0, kept: 0 }
  const largest = Math.max(...areas)
  const keepIds = new Set<number>()
  areas.forEach((a, id) => {
    if (a >= Math.max(largest * 0.02, 4)) keepIds.add(id)
  })
  // 保留区：留下的块往外扩 r（横竖各一遍「窗口里有没有」，前缀和 O(N)）
  const r = Math.max(2, Math.round(Math.min(width, height) * 0.01))
  const keep = new Uint8Array(N)
  for (let i = 0; i < N; i += 1) if ((label[i] as number) >= 0 && keepIds.has(label[i] as number)) keep[i] = 1
  const rowPass = new Uint8Array(N)
  const pre = new Int32Array(Math.max(width, height) + 1)
  for (let y = 0; y < height; y += 1) {
    pre[0] = 0
    for (let x = 0; x < width; x += 1) pre[x + 1] = (pre[x] as number) + (keep[y * width + x] as number)
    for (let x = 0; x < width; x += 1) {
      const a = Math.max(0, x - r)
      const b = Math.min(width, x + r + 1)
      if ((pre[b] as number) - (pre[a] as number) > 0) rowPass[y * width + x] = 1
    }
  }
  for (let x = 0; x < width; x += 1) {
    pre[0] = 0
    for (let y = 0; y < height; y += 1) pre[y + 1] = (pre[y] as number) + (rowPass[y * width + x] as number)
    for (let y = 0; y < height; y += 1) {
      const a = Math.max(0, y - r)
      const b = Math.min(height, y + r + 1)
      if ((pre[b] as number) - (pre[a] as number) === 0) alpha[y * width + x] = 0
    }
  }
  return { removed: areas.length - keepIds.size, kept: keepIds.size }
}
