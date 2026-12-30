/**
 * 贴纸抠图：Vox2 图文片里的 sticker（物件贴纸）要是一张**抠好的**物件图，这里把「物件摆在纯色底 / 棋盘格假透明底上」
 * 的图抠成透明 PNG，并裁掉四周的留白。
 *
 * 为什么要有：用户截图里的美元、油桶、抽油机全是方方正正带白底 / 棋盘格的图 ——
 * 网上「免抠 PNG」站点的预览图常常是**画出来的棋盘格**（像素本身不透明），AI 出透明图偶尔也给一张白底。
 * 贴纸感全靠「物件抠出来、底下一个接触投影」，方块图一摆上去就不是这个风格了。
 * 留白也要裁：透明 PNG 四周常常空着一大圈，按宽度放上去物件就显得小。
 *
 * 做法（纯函数，不依赖 node / 浏览器；主进程 main/stickerCutout.ts 负责解码和落盘，自检脚本直接测这里）：
 * 1. 已经透明的（边缘一圈大半透明）：只裁留白；
 * 2. 看边缘一圈的颜色：一种颜色占大头（纯色底、白底带一点渐变），或者两种浅灰白交替（棋盘格），就是「好抠」的底；
 *    边缘五颜六色（实景照片、物件顶到边）→ 抠不了，交给调用方（按照片卡放）；
 * 3. 从边缘往里泛洪：和底色足够近的像素连成一片就是背景。先把候选区腐蚀几像素再泛洪、再长回来 ——
 *    物件边框上的细缝（钞票花边、栅栏）漏不进去，不会把物件里面的浅色部分一起挖掉；
 * 4. 图标类（前景几乎只有一种颜色，抽油机那种黑剪影）：被前景围住的、和底色一样的洞也挖掉 ——
 *    只挖镂空的（洞占剪影四分之一以上）；一块实色上的白字 / 白标是物件自己的白，不挖；
 * 5. 白底上的软影子（AI 出图、棚拍图底下那一摊灰）换成半透明的黑影：深色底上不再是一摊白；
 * 6. 只有贴着物件的那一圈按「离底色多近」给半透明，并按底色反解出原来的颜色（去白边）；底里其余地方全透明；
 *    物件这一侧的抗锯齿边也按「物件色 ↔ 底色」估透明度，深色底上不会有一圈浅色描边；
 * 7. 去掉离主体很远的小碎块（图库角落竖排的编号、小水印字）；
 * 8. 裁到不透明部分的外框，留一点余量。
 */

/** alpha 本来透明 / plain 纯色底 / checker 棋盘格假透明 / model 实景底交给物体分割模型（main/objectSegment.ts） */
export type StickerCutoutMethod = 'alpha' | 'plain' | 'checker' | 'model'

/** 主进程 media:cutoutSticker 的返回 */
export type StickerCutoutResult =
  | {
    ok: true
    /** 抠好 / 裁好的 PNG（工程缓存「抠像」分类里）；原图本来就透明、也没什么可裁的时候是原图路径 */
    path: string
    width: number
    height: number
    method: StickerCutoutMethod | 'algorithm'
    /** 给模型 / 用户看的一句话：怎么处理的 */
    note: string
    /** 用的哪个物体分割模型（method=model 时；id:字节数，模型换了缓存就作废） */
    model?: string
    cached?: boolean
  }
  | {
    ok: false
    /** complex = 背景是实景 / 花的，按颜色抠不了（模型也没抠成）；subject = 物件和底色太像，抠完什么都不剩；error = 读不了图 */
    reason: 'complex' | 'subject' | 'error'
    message: string
    /** 试过的物体分割模型（没有就是 'none'）：之后下载了模型，缓存的「抠不了」会作废重来 */
    model?: string
    cached?: boolean
  }

export type CutoutBox = { x: number; y: number; w: number; h: number }

export type CutoutOutcome = {
  kind: StickerCutoutMethod | 'complex' | 'empty'
  /** 认出来的底色（最多 3 个） */
  palette: Array<[number, number, number]>
  /** 边缘一圈里底色占多少 */
  borderShare: number
  /** 是不是单色图标（洞也挖掉的那种） */
  icon: boolean
  /** 挖掉了几个被围住的洞 */
  holes: number
  /** 单色图标里被围住的底色占剪影多少（不到 ICON_HOLE_SHARE 就当物件自己的白、不挖） */
  holeShare?: number
  /** 去掉了几块离主体很远的小碎块 */
  specks: number
  /** 白底上的软影子换成半透明黑影了没有 */
  shadow?: boolean
  /** 处理后透明像素的占比 */
  transparent: number
  /** 不透明部分的外框（含余量）；没有就是 null */
  box: CutoutBox | null
}

type Pixels = Uint8Array | Uint8ClampedArray

/** 离底色这么近（RGB 欧氏距离）就算底：完全透明 */
export const CUTOUT_T_LO = 10
/** 这么近以内都算底的候选；贴着物件那一圈在 LO–HI 之间按距离给半透明 */
export const CUTOUT_T_HI = 28
/** 边缘颜色聚类的半径 */
const CLUSTER_D = 22
/** 单色图标里被围住的底色占剪影这么多以上才当「镂空」挖掉（实色上的白字 / 白标不挖） */
const ICON_HOLE_SHARE = 0.25

const luma = (c: { r: number; g: number; b: number }): number => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b
const chroma = (c: { r: number; g: number; b: number }): number => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)
const dist3 = (a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }): number =>
  Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b)

type Cluster = { r: number; g: number; b: number; n: number }

/** 贪心聚类：每个颜色归到最近的那一簇（离得远就新开一簇，最多 16 簇） */
function clusterColors(px: Pixels, indices: ArrayLike<number>, count: number, maxSamples: number, radius: number): { clusters: Cluster[]; sampled: number } {
  const clusters: Cluster[] = []
  const stride = Math.max(1, Math.floor(count / maxSamples))
  let sampled = 0
  for (let k = 0; k < count; k += stride) {
    const o = (indices[k] as number) * 4
    if ((px[o + 3] as number) < 128) continue
    sampled += 1
    const r = px[o] as number
    const g = px[o + 1] as number
    const b = px[o + 2] as number
    let best = -1
    let bestD = Infinity
    for (let c = 0; c < clusters.length; c += 1) {
      const q = clusters[c] as Cluster
      const d = Math.hypot(r - q.r, g - q.g, b - q.b)
      if (d < bestD) {
        bestD = d
        best = c
      }
    }
    if (best >= 0 && (bestD <= radius || clusters.length >= 16)) {
      const q = clusters[best] as Cluster
      q.n += 1
      q.r += (r - q.r) / q.n
      q.g += (g - q.g) / q.n
      q.b += (b - q.b) / q.n
    } else clusters.push({ r, g, b, n: 1 })
  }
  clusters.sort((a, b) => b.n - a.n)
  return { clusters, sampled }
}

/** alpha > min 的像素外框（不含余量） */
export function alphaBox(px: Pixels, width: number, height: number, min = 16): CutoutBox | null {
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < height; y += 1) {
    const row = y * width
    for (let x = 0; x < width; x += 1) {
      if ((px[(row + x) * 4 + 3] as number) <= min) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

/** 外框四周加一点余量（按长边的比例，至少 2 像素），不超出图 */
export function padBox(box: CutoutBox, width: number, height: number, frac = 0.02): CutoutBox {
  const pad = Math.max(2, Math.round(Math.max(box.w, box.h) * frac))
  const x = Math.max(0, box.x - pad)
  const y = Math.max(0, box.y - pad)
  const x1 = Math.min(width, box.x + box.w + pad)
  const y1 = Math.min(height, box.y + box.h + pad)
  return { x, y, w: x1 - x, h: y1 - y }
}

/** 按外框裁出一块 RGBA */
export function cropPixels(px: Pixels, width: number, box: CutoutBox): Uint8Array {
  const out = new Uint8Array(box.w * box.h * 4)
  for (let y = 0; y < box.h; y += 1) {
    const from = ((box.y + y) * width + box.x) * 4
    out.set(px.subarray(from, from + box.w * 4), y * box.w * 4)
  }
  return out
}

/** 腐蚀 / 膨胀一张 0/1 图（正方形窗口，半径 r，可分离的两遍）。outside = 图外当成什么 */
function boxFilter(mask: Uint8Array, width: number, height: number, r: number, mode: 'min' | 'max', outside: 0 | 1): Uint8Array {
  if (r <= 0) return mask.slice()
  const tmp = new Uint8Array(mask.length)
  const out = new Uint8Array(mask.length)
  const want = mode === 'min' ? 1 : 0
  // 横向：窗口里「不是 want 的」个数 —— min 要一个都没有，max 要有一个是 1
  // bad = 窗口里「不是 want 的」个数：min（腐蚀）要一个都没有；max（膨胀，want=0）要至少有一个 1
  const pick = (bad: number): number => (mode === 'min' ? (bad === 0 ? 1 : 0) : bad > 0 ? 1 : 0)
  for (let y = 0; y < height; y += 1) {
    const row = y * width
    let bad = 0
    const at = (x: number): number => (x < 0 || x >= width ? outside : (mask[row + x] as number))
    for (let x = -r; x <= r; x += 1) if (at(x) !== want) bad += 1
    for (let x = 0; x < width; x += 1) {
      tmp[row + x] = pick(bad)
      if (at(x - r) !== want) bad -= 1
      if (at(x + r + 1) !== want) bad += 1
    }
  }
  for (let x = 0; x < width; x += 1) {
    let bad = 0
    const at = (y: number): number => (y < 0 || y >= height ? outside : (tmp[y * width + x] as number))
    for (let y = -r; y <= r; y += 1) if (at(y) !== want) bad += 1
    for (let y = 0; y < height; y += 1) {
      out[y * width + x] = pick(bad)
      if (at(y - r) !== want) bad -= 1
      if (at(y + r + 1) !== want) bad += 1
    }
  }
  return out
}

/**
 * 抠图本体：**原地**改 px（alpha 和去白边后的颜色），返回认出了什么、外框在哪。
 * kind = complex / empty 时 px 不动。
 */
export function cutoutPixels(px: Pixels, width: number, height: number): CutoutOutcome {
  const w = Math.round(width)
  const h = Math.round(height)
  const N = w * h
  const nothing = (kind: CutoutOutcome['kind'], extra?: Partial<CutoutOutcome>): CutoutOutcome => ({
    kind,
    palette: [],
    borderShare: 0,
    icon: false,
    holes: 0,
    specks: 0,
    transparent: 0,
    box: null,
    ...(extra ?? {})
  })
  if (w < 4 || h < 4 || px.length < N * 4) return nothing('complex')

  // ── 边缘一圈 ──
  const ring = Math.max(2, Math.round(Math.min(w, h) * 0.012))
  const borderIdx = new Int32Array(2 * ring * w + 2 * ring * Math.max(0, h - 2 * ring))
  let bn = 0
  for (let y = 0; y < h; y += 1) {
    if (y < ring || y >= h - ring) {
      for (let x = 0; x < w; x += 1) borderIdx[bn++] = y * w + x
    } else {
      for (let x = 0; x < ring; x += 1) borderIdx[bn++] = y * w + x
      for (let x = w - ring; x < w; x += 1) borderIdx[bn++] = y * w + x
    }
  }

  // ① 已经透明：边缘大半透明、整张有一定比例的透明像素 → 只裁留白
  let clear = 0
  for (let i = 0; i < N; i += 1) if ((px[i * 4 + 3] as number) < 250) clear += 1
  let borderClear = 0
  for (let k = 0; k < bn; k += 1) if ((px[(borderIdx[k] as number) * 4 + 3] as number) < 128) borderClear += 1
  if (clear / N >= 0.002 && borderClear / Math.max(1, bn) >= 0.5) {
    const box = alphaBox(px, w, h)
    return nothing(box ? 'alpha' : 'empty', { transparent: clear / N, box: box ? padBox(box, w, h) : null })
  }

  // ② 认底色
  const { clusters, sampled } = clusterColors(px, borderIdx, bn, 24000, CLUSTER_D)
  if (!sampled || !clusters.length) return nothing('complex')
  const share = (c: Cluster | undefined): number => (c ? c.n / sampled : 0)
  const light = (c: Cluster): boolean => luma(c) >= 150
  const neutral = (c: Cluster): boolean => chroma(c) <= 24
  const [c1, c2, c3] = clusters
  let kind: 'plain' | 'checker' | null = null
  let palette: Cluster[] = []
  if (c1 && c2 && light(c1) && light(c2) && neutral(c1) && neutral(c2) && share(c1) >= 0.15 && share(c2) >= 0.15 && share(c1) + share(c2) >= 0.8) {
    // 两种浅灰白差不多一样多：棋盘格（「免抠 PNG」预览图画出来的那种）
    kind = 'checker'
    palette = [c1, c2]
  } else if (c1 && share(c1) >= 0.8) {
    kind = 'plain'
    palette = [c1, ...(c2 && share(c2) >= 0.05 && neutral(c2) && dist3(c1, c2) <= 70 ? [c2] : [])]
  } else if (c1 && c2 && neutral(c1) && neutral(c2) && share(c1) + share(c2) >= 0.86 && dist3(c1, c2) <= 70) {
    // 白底带一点渐变 / 影子：两三档相近的灰白
    kind = 'plain'
    palette = [c1, c2, ...(c3 && neutral(c3) && share(c3) >= 0.03 && dist3(c1, c3) <= 70 ? [c3] : [])]
  }
  const borderShare = palette.reduce((sum, c) => sum + share(c), 0)
  if (!kind) return nothing('complex', { borderShare: share(c1) })
  const P = palette.map((c) => [c.r, c.g, c.b] as [number, number, number])

  // ③ 每个像素离最近的底色多远
  const near = new Uint8Array(N)
  const nearIdx = new Uint8Array(N)
  for (let i = 0; i < N; i += 1) {
    const o = i * 4
    if ((px[o + 3] as number) < 128) {
      near[i] = 0
      continue
    }
    let best = Infinity
    let bi = 0
    for (let c = 0; c < P.length; c += 1) {
      const q = P[c] as [number, number, number]
      const dr = (px[o] as number) - q[0]
      const dg = (px[o + 1] as number) - q[1]
      const db = (px[o + 2] as number) - q[2]
      const d2 = dr * dr + dg * dg + db * db
      if (d2 < best) {
        best = d2
        bi = c
      }
    }
    near[i] = Math.min(255, Math.round(Math.sqrt(best)))
    nearIdx[i] = bi
  }
  const cand = new Uint8Array(N)
  for (let i = 0; i < N; i += 1) cand[i] = (near[i] as number) <= CUTOUT_T_HI ? 1 : 0

  // ④ 腐蚀 → 从边缘泛洪 → 长回来（细缝漏不进物件里面）
  const r = Math.max(1, Math.round(Math.min(w, h) / 400))
  const eroded = boxFilter(cand, w, h, r, 'min', 1)
  const bg = new Uint8Array(N)
  const queue = new Int32Array(N)
  let head = 0
  let tail = 0
  for (let k = 0; k < bn; k += 1) {
    const i = borderIdx[k] as number
    if (eroded[i] && !bg[i]) {
      bg[i] = 1
      queue[tail++] = i
    }
  }
  const flood = (mask: Uint8Array): void => {
    while (head < tail) {
      const i = queue[head++] as number
      const x = i % w
      if (x > 0 && mask[i - 1] && !bg[i - 1]) {
        bg[i - 1] = 1
        queue[tail++] = i - 1
      }
      if (x < w - 1 && mask[i + 1] && !bg[i + 1]) {
        bg[i + 1] = 1
        queue[tail++] = i + 1
      }
      if (i >= w && mask[i - w] && !bg[i - w]) {
        bg[i - w] = 1
        queue[tail++] = i - w
      }
      if (i < N - w && mask[i + w] && !bg[i + w]) {
        bg[i + w] = 1
        queue[tail++] = i + w
      }
    }
  }
  flood(eroded)
  /** 8 邻域里有没有满足 test 的像素 */
  const touches = (i: number, test: (j: number) => boolean): boolean => {
    const x = i % w
    const y = (i / w) | 0
    for (let dy = -1; dy <= 1; dy += 1) {
      const yy = y + dy
      if (yy < 0 || yy >= h) continue
      for (let dx = -1; dx <= 1; dx += 1) {
        const xx = x + dx
        if ((dx || dy) && xx >= 0 && xx < w && test(yy * w + xx)) return true
      }
    }
    return false
  }
  // 长回来：从背景的边往候选区里走 r 步（8 邻域，和腐蚀的正方形窗口对得上）
  {
    const depth = new Uint8Array(N)
    head = 0
    tail = 0
    for (let i = 0; i < N; i += 1) {
      if (bg[i] || !cand[i]) continue
      if (touches(i, (j) => bg[j] === 1)) {
        depth[i] = 1
        queue[tail++] = i
      }
    }
    while (head < tail) {
      const i = queue[head++] as number
      const d = depth[i] as number
      if (d >= r) continue
      const x = i % w
      const y = (i / w) | 0
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy
        if (yy < 0 || yy >= h) continue
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx
          if (xx < 0 || xx >= w) continue
          const j = yy * w + xx
          if (bg[j] || !cand[j] || depth[j]) continue
          depth[j] = d + 1
          queue[tail++] = j
        }
      }
    }
    for (let k = 0; k < tail; k += 1) bg[queue[k] as number] = 1
  }

  // ⑤ 单色图标：前景几乎一种颜色、离底色很远 → 被它围住的底色洞也挖掉
  // 采样只看「不像底色」的前景：被围住的白洞本身也在前景里，算进去的话黑剪影永远凑不够 85%
  const fgIdx: number[] = []
  const fgStride = Math.max(1, Math.floor(N / 60000))
  for (let i = 0; i < N; i += fgStride) if (!bg[i] && (near[i] as number) > CUTOUT_T_HI) fgIdx.push(i)
  let icon = false
  if (fgIdx.length) {
    const { clusters: fgClusters, sampled: fgSampled } = clusterColors(px, fgIdx, fgIdx.length, 30000, 48)
    const top = fgClusters[0]
    if (top && fgSampled && top.n / fgSampled >= 0.85) {
      const far = Math.min(...palette.map((c) => dist3(top, c)))
      icon = far >= 90
    }
  }
  let holes = 0
  let holeShare = 0
  if (icon) {
    /**
     * 先量后挖：被围住的底色占整个剪影多少。镂空的图标（抽油机、铁塔、自行车：梁和梁之间全是缝）洞占一大截；
     * 一块实色上写着白字 / 白标（红色停车牌、可乐罐那种扁平图）洞只占一小截 —— 那是物件自己的白，挖了字就成了透明的。
     */
    let silhouette = 0
    for (let i = 0; i < N; i += 1) if (!bg[i]) silhouette += 1
    head = 0
    tail = 0
    let seeds = 0
    for (let i = 0; i < N; i += 1) {
      if (bg[i] || (near[i] as number) > CUTOUT_T_LO) continue
      seeds += 1
      bg[i] = 1
      queue[tail++] = i
      flood(cand)
    }
    holeShare = silhouette ? tail / silhouette : 0
    if (holeShare >= ICON_HOLE_SHARE) holes = seeds
    else for (let k = 0; k < tail; k += 1) bg[queue[k] as number] = 0
  }

  const lumAt = (i: number): number => {
    const o = i * 4
    return 0.299 * (px[o] as number) + 0.587 * (px[o + 1] as number) + 0.114 * (px[o + 2] as number)
  }
  const chromaAt = (i: number): number => {
    const o = i * 4
    const r = px[o] as number
    const g = px[o + 1] as number
    const b = px[o + 2] as number
    return Math.max(r, g, b) - Math.min(r, g, b)
  }

  /**
   * ⑥ 白底上的软影子（AI 出图、棚拍产品图底下那一摊灰）：从背景顺着「很平滑的浅灰」往里走，碰到物件的硬边就停。
   * 不处理的话影子是不透明的浅灰，放到深色底上就是物件站在一摊白水里。
   * 走过去的像素换成半透明的黑影（越深越不透明，最多 55%）—— 浅底上还是自然的影子，深底上几乎看不见。
   * 只看「一步一步亮度变化很小」的连续区域：物件的边是硬的（钞票纸边、电脑边一步就差十几），走不进去。
   * 棋盘格假透明底不做（那类图不带影子）；彩色底也不做。
   */
  const shadow = new Uint8Array(N)
  let shadowCount = 0
  const bgLight = palette[0] as Cluster
  if (kind === 'plain' && neutral(bgLight) && luma(bgLight) >= 200) {
    const bgL = luma(bgLight)
    /**
     * 影子像素：浅灰、几乎没颜色、四个方向都平滑（左右、上下的亮度差都很小）。
     * 最后这条挡住物件轮廓上那一圈抗锯齿边 —— 它们顺着轮廓一步一步变化也很小，不挡的话会沿着物件的边一路爬上去。
     */
    const smooth = (i: number): boolean => {
      const x = i % w
      const y = (i / w) | 0
      if (x < 1 || x >= w - 1 || y < 1 || y >= h - 1) return false
      return Math.abs(lumAt(i - 1) - lumAt(i + 1)) <= 8 && Math.abs(lumAt(i - w) - lumAt(i + w)) <= 8
    }
    const soft = (i: number): boolean => !bg[i] && !shadow[i] && chromaAt(i) <= 12 && lumAt(i) >= bgL - 110 && smooth(i)
    const nbOf = (i: number): number[] => {
      const x = i % w
      return [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]
    }
    // 一片一片地走（每片记下在 queue 里的起止和外框），走完再按位置挑：只认物件下半截往下的那几片
    const parts: Array<{ from: number; to: number; y0: number }> = []
    head = 0
    tail = 0
    for (let s = 0; s < N; s += 1) {
      if (!soft(s)) continue
      const ls = lumAt(s)
      // 起点：贴着背景、亮度和旁边的背景差得很少
      if (!nbOf(s).some((j) => j >= 0 && j < N && bg[j] && Math.abs(lumAt(j) - ls) <= 3)) continue
      const from = tail
      shadow[s] = 1
      queue[tail++] = s
      let y0 = (s / w) | 0
      while (head < tail) {
        const i = queue[head++] as number
        const li = lumAt(i)
        const yi = (i / w) | 0
        if (yi < y0) y0 = yi
        for (const j of nbOf(i)) {
          if (j < 0 || j >= N || !soft(j) || Math.abs(lumAt(j) - li) > 3) continue
          shadow[j] = 1
          queue[tail++] = j
        }
      }
      parts.push({ from, to: tail, y0 })
    }
    /**
     * 影子在物件**底下**：一片「影子」的最上沿高过物件中线的，多半是物件自己的浅色部分（白底上的浅色纸币边、
     * 白衣服的亮面）顺着平滑过渡走进去了 —— 不认，那片照旧不透明。
     */
    let top = h
    let bottom = -1
    for (let i = 0; i < N; i += 1) {
      if (bg[i] || shadow[i]) continue
      const y = (i / w) | 0
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
    const mid = bottom >= top ? top + (bottom - top) * 0.5 : h
    for (const part of parts) {
      if (part.y0 >= mid) {
        shadowCount += part.to - part.from
        continue
      }
      for (let k = part.from; k < part.to; k += 1) shadow[queue[k] as number] = 0
    }
  }

  // ⑦ alpha：底全透明，只有贴着物件的那一圈（2 像素内）按距离半透明
  const fg = new Uint8Array(N)
  for (let i = 0; i < N; i += 1) fg[i] = bg[i] || shadow[i] ? 0 : 1
  const nearFg = boxFilter(fg, w, h, 2, 'max', 0)
  const span = CUTOUT_T_HI - CUTOUT_T_LO
  for (let i = 0; i < N; i += 1) {
    if (!bg[i]) continue
    const o = i * 4
    const d = near[i] as number
    const a = nearFg[i] && d > CUTOUT_T_LO ? Math.round((255 * (d - CUTOUT_T_LO)) / span) : 0
    const alpha = Math.min(a, px[o + 3] as number)
    px[o + 3] = alpha
    if (alpha > 0 && alpha < 255) {
      // 去白边：观察到的颜色 = α·原色 + (1−α)·底色 → 反解原色
      const k = alpha / 255
      const q = P[nearIdx[i] as number] as [number, number, number]
      for (let c = 0; c < 3; c += 1) px[o + c] = Math.max(0, Math.min(255, Math.round(((px[o + c] as number) - (1 - k) * q[c]) / k)))
    }
  }

  /**
   * ⑧ 物件边上那一圈（贴着背景 2 像素内的前景）：它们是物件色和底色混出来的（抗锯齿），原样不透明的话
   * 深色底上会看到一圈浅色的描边。按「旁边最像物件的颜色 F」和底色 B 估一个透明度：
   * I = α·F + (1−α)·B → α = (I−B)·(F−B) / |F−B|²，再反解出原色。旁边的物件色本身就接近底色（浅色纸边）时不估。
   */
  const nearBg = boxFilter(bg, w, h, 2, 'max', 0)
  for (let i = 0; i < N; i += 1) {
    if (!fg[i] || !nearBg[i]) continue
    const x = i % w
    const y = (i / w) | 0
    let fj = -1
    let fd = -1
    for (let dy = -2; dy <= 2; dy += 1) {
      const yy = y + dy
      if (yy < 0 || yy >= h) continue
      for (let dx = -2; dx <= 2; dx += 1) {
        const xx = x + dx
        if (xx < 0 || xx >= w) continue
        const j = yy * w + xx
        if (fg[j] && (near[j] as number) > fd) {
          fd = near[j] as number
          fj = j
        }
      }
    }
    if (fj < 0 || fd <= CUTOUT_T_HI + 12) continue
    const o = i * 4
    const fo = fj * 4
    const q = P[nearIdx[i] as number] as [number, number, number]
    let dot = 0
    let len = 0
    for (let c = 0; c < 3; c += 1) {
      const v = (px[fo + c] as number) - q[c]
      dot += ((px[o + c] as number) - q[c]) * v
      len += v * v
    }
    if (len <= 0) continue
    const a = Math.max(0.02, Math.min(1, dot / len))
    if (a >= 0.97) continue
    px[o + 3] = Math.min(px[o + 3] as number, Math.round(a * 255))
    for (let c = 0; c < 3; c += 1) px[o + c] = Math.max(0, Math.min(255, Math.round(((px[o + c] as number) - (1 - a) * q[c]) / a)))
  }

  // 软影子换成半透明的黑影（见 ⑥）
  if (shadowCount) {
    const bgL = luma(bgLight)
    for (let i = 0; i < N; i += 1) {
      if (!shadow[i]) continue
      const o = i * 4
      const a = Math.max(0, Math.min(0.55, ((bgL - lumAt(i)) / bgL) * 1.4))
      px[o] = 0
      px[o + 1] = 0
      px[o + 2] = 0
      px[o + 3] = Math.min(px[o + 3] as number, Math.round(a * 255))
    }
  }

  // ⑨ 小碎块：离主体远的小块（图库编号、小水印字）、灰尘大小的点
  const label = new Int32Array(N).fill(-1)
  const comps: Array<{ n: number; x0: number; y0: number; x1: number; y1: number }> = []
  for (let s = 0; s < N; s += 1) {
    if (label[s] !== -1 || (px[s * 4 + 3] as number) < 128) continue
    const id = comps.length
    const comp = { n: 0, x0: w, y0: h, x1: -1, y1: -1 }
    head = 0
    tail = 0
    queue[tail++] = s
    label[s] = id
    while (head < tail) {
      const i = queue[head++] as number
      const x = i % w
      const y = (i / w) | 0
      comp.n += 1
      if (x < comp.x0) comp.x0 = x
      if (x > comp.x1) comp.x1 = x
      if (y < comp.y0) comp.y0 = y
      if (y > comp.y1) comp.y1 = y
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy
        if (yy < 0 || yy >= h) continue
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx
          if (xx < 0 || xx >= w) continue
          const j = yy * w + xx
          if (label[j] !== -1 || (px[j * 4 + 3] as number) < 128) continue
          label[j] = id
          queue[tail++] = j
        }
      }
    }
    comps.push(comp)
  }
  let specks = 0
  if (comps.length > 1) {
    const main = comps.reduce((best, c) => (c.n > best.n ? c : best), comps[0] as (typeof comps)[number])
    const farPx = 0.025 * Math.max(w, h)
    const drop = new Uint8Array(comps.length)
    comps.forEach((c, id) => {
      if (c === main) return
      const gap = Math.max(0, main.x0 - c.x1, c.x0 - main.x1, main.y0 - c.y1, c.y0 - main.y1)
      if (c.n < Math.max(8, 0.0002 * N) || (c.n < 0.02 * main.n && gap > farPx)) {
        drop[id] = 1
        specks += 1
      }
    })
    if (specks) {
      for (let i = 0; i < N; i += 1) if ((label[i] as number) >= 0 && drop[label[i] as number]) px[i * 4 + 3] = 0
    }
  }
  // 孤零零的半透明像素（周围没有实的）也清掉：碎块边上剩的一圈、底里的噪点（软影子本来就是半透明的，不算）
  for (let i = 0; i < N; i += 1) {
    const a = px[i * 4 + 3] as number
    if (a === 0 || a >= 128 || shadow[i]) continue
    if (!touches(i, (j) => (px[j * 4 + 3] as number) >= 128)) px[i * 4 + 3] = 0
  }

  let transparent = 0
  for (let i = 0; i < N; i += 1) if ((px[i * 4 + 3] as number) < 128) transparent += 1
  const share0 = transparent / N
  const box = alphaBox(px, w, h)
  const outcome: CutoutOutcome = {
    kind,
    palette: P,
    borderShare,
    icon,
    holes,
    ...(icon ? { holeShare: Math.round(holeShare * 1000) / 1000 } : {}),
    specks,
    // 只有一小撮像素的不算（白底上的噪点），要成片的才说「换成了半透明黑影」
    shadow: shadowCount > N * 0.002,
    transparent: share0,
    box: box ? padBox(box, w, h) : null
  }
  if (!box || share0 > 0.985) return { ...outcome, kind: 'empty' }
  return outcome
}

/** 抠图结果的一句话说明（给模型看） */
export function cutoutNote(outcome: CutoutOutcome, trimmed: boolean): string {
  const parts: string[] = []
  if (outcome.kind === 'alpha') parts.push('本来就是透明图')
  else if (outcome.kind === 'checker') parts.push('去掉了画出来的棋盘格假透明底')
  else if (outcome.kind === 'plain') parts.push('去掉了纯色 / 白底')
  if (outcome.icon && outcome.holes) parts.push('图标里被围住的底色也挖掉了')
  if (outcome.shadow) parts.push('底下的浅灰影子换成了半透明黑影')
  if (outcome.specks) parts.push('去掉了离主体很远的小字 / 碎点')
  if (trimmed) parts.push('裁掉了四周留白')
  return parts.join('，') || '没改'
}
