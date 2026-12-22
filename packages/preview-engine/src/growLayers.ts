/**
 * 万物生长（fx-split-grow）的分层算法：深度图 → 景物块（近 → 远，天空最后）→ 每块什么时候升起、升多远。
 *
 * 纯算法，不碰 DOM：预览引擎（splitGrow.ts）、对话工具（growTools.ts）、自检脚本共用这一份，结果逐像素一样。
 * 原型和调参在 tmp-audit/beat-refs/C/grow_proto_lib.py（同一套步骤）。
 *
 * ## 深度图（主进程 depthService 写的 PNG，R 通道）
 * 8 位「近度」：Depth Anything V2 的相对逆深度按 99.5% 分位归一后取 log，最远的 3% 以下（天空、无穷远）记 0，最近记 255。
 * 取 log 是为了远处也分得开（逆深度在远处挤成一团）。
 * 写 PNG 之前深度已经按照片里的线贴齐（apps/desktop/src/main/depth/depthNearness.ts）：跳变落在照片的边上、物体内部是平滑的面，
 * 所以这里按全局阈值切，切线也沿着物体的轮廓走。这里只拿到近度、看不到照片，贴线只能在那边做。
 *
 * ## 参考片口径（tmp-audit/beat-refs/C，前 10 秒逐帧量）
 * - 每张照片从上一张上面「长出来」：近处的地面先从画面底边升上来，接着建筑、树一块块从近到远升起
 *   （远处的从近处的后面冒出来），天空最后从树后面升上来盖满；
 * - 每块的运动是平移：顶边从画面底边出发，三次缓出升到原位（拟合误差 ≤ 1.5 px）。
 *   用时随升起距离变长，约 0.22 + 0.45 × 距离 / 画面高 秒（地面约 0.3 秒，天空 0.6–0.7 秒）；
 * - 一张从开始到天空落定 1.0–1.3 秒，落定后停 0.25–0.5 秒再长下一张；块在动的时候有很重的竖向动态模糊。
 */

/** 一块景物。labels 里的值 = 它在 elems 里的下标 = 从近到远的名次（0 最近，天空排最后） */
export type GrowElem = {
  id: number
  /** 天空（近度 0、连着顶边） */
  sky: boolean
  /** 平均近度 0..255 */
  near: number
  /** 外接框（深度图像素，含两端） */
  x0: number
  y0: number
  x1: number
  y1: number
  /** 占整张的比例 */
  area: number
}

export type GrowLayers = { w: number; h: number; labels: Uint8Array; elems: GrowElem[] }

export type GrowLayerOpts = {
  /** 天空以外按远近分几带（2–6，默认 4） */
  bands?: number
  /** 小于整张这么大比例的块并进旁边的块（默认 0.6%） */
  minArea?: number
  /** 最多几块（默认 14，上限 16） */
  maxElems?: number
}

/** 参考片一张长出来的时长（秒）：块的用时按它缩放 */
export const GROW_REF_SEC = 1.15

const BINS = 48

function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v))
}

/**
 * 直方图分 k 类的最大类间方差（多阈值 Otsu，动态规划），返回 k − 1 个切点：类 i = [cut[i − 1], cut[i])。
 * 类可以是空的（等于少分一类）。
 */
export function otsuCuts(hist: ArrayLike<number>, k: number): number[] {
  const n = hist.length
  let tot = 0
  for (let i = 0; i < n; i += 1) tot += hist[i]
  if (k <= 1 || tot <= 0) return []
  const P = new Float64Array(n + 1)
  const S = new Float64Array(n + 1)
  for (let i = 0; i < n; i += 1) {
    const p = hist[i] / tot
    P[i + 1] = P[i] + p
    S[i + 1] = S[i] + p * i
  }
  const score = (a: number, b: number): number => {
    const w = P[b] - P[a]
    if (w <= 1e-12) return 0
    const m = S[b] - S[a]
    return (m * m) / w
  }
  const best: Float64Array[] = []
  const arg: Int32Array[] = []
  for (let c = 0; c <= k; c += 1) {
    best.push(new Float64Array(n + 1).fill(-Infinity))
    arg.push(new Int32Array(n + 1))
  }
  best[0][0] = 0
  for (let c = 1; c <= k; c += 1) {
    for (let b = c; b <= n; b += 1) {
      let bv = -Infinity
      let ba = c - 1
      for (let a = c - 1; a < b; a += 1) {
        const prev = best[c - 1][a]
        if (prev === -Infinity) continue
        const v = prev + score(a, b)
        if (v > bv) {
          bv = v
          ba = a
        }
      }
      best[c][b] = bv
      arg[c][b] = ba
    }
  }
  const starts: number[] = []
  let b = n
  for (let c = k; c >= 1; c -= 1) {
    const a = arg[c][b]
    starts.push(a)
    b = a
  }
  return starts.sort((x, y) => x - y).slice(1)
}

/**
 * 近度图 → 景物块。
 *
 * 1. 天空：近度 0、4 连通连到顶边的那一片（不到整张 1% 就当没有天空）；
 * 2. 天空以外的近度做直方图，多阈值 Otsu 分成 bands 带（0 最近）；
 * 3. 每带里 8 连通的一片是一块；太小的、超过 maxElems 的并进旁边的块（从留下的块往里长）；
 * 4. 按平均近度从近到远排，天空排最后。
 */
export function growLayersFromNearness(near: ArrayLike<number>, w: number, h: number, opts: GrowLayerOpts = {}): GrowLayers {
  const total = w * h
  const wantBands = Math.round(clamp(opts.bands ?? 4, 2, 6))
  const minArea = clamp(opts.minArea ?? 0.006, 0, 0.2)
  const maxElems = Math.round(clamp(opts.maxElems ?? 14, 2, 16))
  if (total <= 0) return { w, h, labels: new Uint8Array(0), elems: [] }

  // ① 天空
  const sky = new Uint8Array(total)
  const queue = new Int32Array(total)
  let qh = 0
  let qt = 0
  for (let x = 0; x < w; x += 1) {
    if (near[x] === 0) {
      sky[x] = 1
      queue[qt++] = x
    }
  }
  while (qh < qt) {
    const p = queue[qh++]
    const x = p % w
    const y = (p - x) / w
    if (x > 0 && !sky[p - 1] && near[p - 1] === 0) {
      sky[p - 1] = 1
      queue[qt++] = p - 1
    }
    if (x + 1 < w && !sky[p + 1] && near[p + 1] === 0) {
      sky[p + 1] = 1
      queue[qt++] = p + 1
    }
    if (y > 0 && !sky[p - w] && near[p - w] === 0) {
      sky[p - w] = 1
      queue[qt++] = p - w
    }
    if (y + 1 < h && !sky[p + w] && near[p + w] === 0) {
      sky[p + w] = 1
      queue[qt++] = p + w
    }
  }
  if (qt < total * 0.01) sky.fill(0)

  // ② 分带
  const hist = new Float64Array(BINS)
  for (let p = 0; p < total; p += 1) if (!sky[p]) hist[(near[p] * BINS) >> 8] += 1
  let filled = 0
  for (let i = 0; i < BINS; i += 1) if (hist[i] > 0) filled += 1
  const bands = Math.max(1, Math.min(wantBands, filled))
  const cuts = bands > 1 ? otsuCuts(hist, bands) : []
  const bandOfBin = new Uint8Array(BINS)
  for (let i = 0; i < BINS; i += 1) {
    let c = 0
    for (const cut of cuts) if (i >= cut) c += 1
    bandOfBin[i] = bands - 1 - c
  }
  const band = new Uint8Array(total)
  for (let p = 0; p < total; p += 1) band[p] = sky[p] ? bands : bandOfBin[(near[p] * BINS) >> 8]

  // ③ 每带的 8 连通块（并查集，两遍）
  const parent = new Int32Array(total)
  for (let p = 0; p < total; p += 1) parent[p] = p
  const find = (p: number): number => {
    let r = p
    while (parent[r] !== r) r = parent[r]
    while (parent[p] !== r) {
      const next = parent[p]
      parent[p] = r
      p = next
    }
    return r
  }
  const union = (a: number, b: number): void => {
    const ra = find(a)
    const rb = find(b)
    if (ra === rb) return
    if (ra < rb) parent[rb] = ra
    else parent[ra] = rb
  }
  for (let y = 0; y < h; y += 1) {
    const row = y * w
    for (let x = 0; x < w; x += 1) {
      const p = row + x
      const b = band[p]
      if (x > 0 && band[p - 1] === b) union(p, p - 1)
      if (y > 0) {
        const up = p - w
        if (band[up] === b) union(p, up)
        if (x > 0 && band[up - 1] === b) union(p, up - 1)
        if (x + 1 < w && band[up + 1] === b) union(p, up + 1)
      }
    }
  }
  const compOf = new Int32Array(total)
  const rootId = new Map<number, number>()
  const compArea: number[] = []
  const compBand: number[] = []
  for (let p = 0; p < total; p += 1) {
    const r = find(p)
    let id = rootId.get(r)
    if (id === undefined) {
      id = compArea.length
      rootId.set(r, id)
      compArea.push(0)
      compBand.push(band[p])
    }
    compOf[p] = id
    compArea[id] += 1
  }

  // ④ 留哪些块：大的在前，够大的、最多 maxElems 块（至少留一块）
  const byArea = compArea.map((_, i) => i).sort((a, b) => compArea[b] - compArea[a] || a - b)
  const keep = byArea.filter((c) => compArea[c] >= minArea * total).slice(0, maxElems)
  if (!keep.length) keep.push(byArea[0])
  const kept = new Int32Array(compArea.length).fill(-1)
  keep.forEach((c, k) => {
    kept[c] = k
  })
  const owner = new Int32Array(total)
  for (let p = 0; p < total; p += 1) owner[p] = kept[compOf[p]]
  // 没留下的像素：从挨着它们的留下的块往里长（多源 BFS，4 连通）
  qh = 0
  qt = 0
  for (let p = 0; p < total; p += 1) {
    if (owner[p] < 0) continue
    const x = p % w
    if ((x > 0 && owner[p - 1] < 0) || (x + 1 < w && owner[p + 1] < 0) || (p >= w && owner[p - w] < 0) || (p + w < total && owner[p + w] < 0)) {
      queue[qt++] = p
    }
  }
  while (qh < qt) {
    const p = queue[qh++]
    const o = owner[p]
    const x = p % w
    if (x > 0 && owner[p - 1] < 0) {
      owner[p - 1] = o
      queue[qt++] = p - 1
    }
    if (x + 1 < w && owner[p + 1] < 0) {
      owner[p + 1] = o
      queue[qt++] = p + 1
    }
    if (p >= w && owner[p - w] < 0) {
      owner[p - w] = o
      queue[qt++] = p - w
    }
    if (p + w < total && owner[p + w] < 0) {
      owner[p + w] = o
      queue[qt++] = p + w
    }
  }

  // ⑤ 每块的统计
  const n = keep.length
  const sum = new Float64Array(n)
  const cnt = new Float64Array(n)
  const bx0 = new Int32Array(n).fill(w)
  const by0 = new Int32Array(n).fill(h)
  const bx1 = new Int32Array(n).fill(-1)
  const by1 = new Int32Array(n).fill(-1)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const p = y * w + x
      const o = owner[p]
      if (o < 0) continue
      sum[o] += near[p]
      cnt[o] += 1
      if (x < bx0[o]) bx0[o] = x
      if (x > bx1[o]) bx1[o] = x
      if (y < by0[o]) by0[o] = y
      if (y > by1[o]) by1[o] = y
    }
  }
  const raw = keep
    .map((c, k) => ({
      k,
      sky: compBand[c] === bands,
      near: cnt[k] ? sum[k] / cnt[k] : 0,
      x0: bx0[k],
      y0: by0[k],
      x1: bx1[k],
      y1: by1[k],
      area: cnt[k] / total
    }))
    .filter((e) => e.x1 >= e.x0)
  // ⑥ 近 → 远，天空最后
  raw.sort((a, b) => Number(a.sky) - Number(b.sky) || b.near - a.near || b.area - a.area)
  const rank = new Int32Array(n).fill(255)
  raw.forEach((e, i) => {
    rank[e.k] = i
  })
  const labels = new Uint8Array(total)
  for (let p = 0; p < total; p += 1) labels[p] = owner[p] >= 0 ? rank[owner[p]] : 255
  const elems: GrowElem[] = raw.map((e, i) => ({
    id: i,
    sky: e.sky,
    near: Math.round(e.near * 10) / 10,
    x0: e.x0,
    y0: e.y0,
    x1: e.x1,
    y1: e.y1,
    area: Math.round(e.area * 10000) / 10000
  }))
  return { w, h, labels, elems }
}

const syntheticCache = new Map<string, Uint8Array>()

/**
 * 没有深度图时（手动加的效果条、面板缩略图）用的示意近度图：
 * 下面一片地面（越往下越近），中间两栋楼、一排树、远处一道山，上面是天空。长出来的样子和真照片一样有前后。
 */
export function syntheticNearness(w = 320, h = 180): Uint8Array {
  const key = `${w}x${h}`
  const hit = syntheticCache.get(key)
  if (hit) return hit
  const out = new Uint8Array(w * h)
  const trees = [0.08, 0.2, 0.44, 0.56, 0.9]
  for (let y = 0; y < h; y += 1) {
    const v = y / h
    for (let x = 0; x < w; x += 1) {
      const u = x / w
      let n = 0
      // 远山：起伏的顶边
      if (v > 0.5 - 0.06 * Math.sin(u * 7.1) - 0.03 * Math.sin(u * 17.3)) n = 40
      // 一排树（半圆）
      for (const cx of trees) {
        const dx = (u - cx) * (w / h)
        const dy = v - 0.6
        if (dx * dx + dy * dy < 0.012 && v < 0.64) n = Math.max(n, 80)
      }
      // 两栋楼
      if (u > 0.14 && u < 0.34 && v > 0.26 && v < 0.66) n = Math.max(n, 125)
      if (u > 0.62 && u < 0.8 && v > 0.34 && v < 0.66) n = Math.max(n, 105)
      // 地面
      if (v >= 0.64) n = Math.round(150 + 105 * ((v - 0.64) / 0.36))
      out[y * w + x] = n
    }
  }
  syntheticCache.set(key, out)
  return out
}

/** 一块的出场：start = 开始升（秒，相对这张开始长），dur = 升多久，travel = 起点在原位下面多少像素 */
export type GrowTiming = { start: number; dur: number; travel: number }

export type GrowOrder = 'near' | 'far'

/**
 * 每块的出场时间（elems 已按近 → 远、天空最后排好）。
 *
 * - topPx[i]：这块的顶边在画面上的 y（像素）；起点 = 顶边落在画面底边下面一点，所以 travel = 画面高 − 顶边 + 2%；
 * - 用时：0.22 + 0.45 × travel / 画面高 秒（参考片拟合），整张时长比参考片长 / 短时按开方缩放（块还是快速升起、间隔拉开），再除以 speed；
 * - 开始：按出场名次等间隔排开，间隔取「每块都在 growSec 之内落定」的最大值（near = 近处先、天空最后；far 反过来）。
 */
export function growSchedule(topPx: number[], frameH: number, growSec: number, opts: { order?: GrowOrder; speed?: number } = {}): GrowTiming[] {
  const n = topPx.length
  if (!n) return []
  const H = Math.max(1, frameH)
  const g = Math.max(0.05, growSec)
  const speed = clamp(opts.speed ?? 1, 0.25, 4)
  const scale = clamp(Math.sqrt(g / GROW_REF_SEC), 0.7, 1.4)
  const travel = topPx.map((y) => Math.max(1, H - y + H * 0.02))
  const dur = travel.map((d) => (clamp(0.22 + 0.45 * (d / H), 0.25, 0.75) * scale) / speed)
  const rank = topPx.map((_, i) => (opts.order === 'far' ? n - 1 - i : i))
  let stagger = Infinity
  for (let i = 0; i < n; i += 1) if (rank[i] > 0) stagger = Math.min(stagger, (g - dur[i]) / rank[i])
  if (!Number.isFinite(stagger)) stagger = 0
  stagger = Math.max(0, stagger)
  return topPx.map((_, i) => {
    const start = rank[i] * stagger
    return { start, dur: Math.max(0.04, Math.min(dur[i], g - start)), travel: travel[i] }
  })
}

/** 这一块在 age 秒时离原位还有多远（像素，向下为正）：没开始 = null（不画），落定 = 0。三次缓出 */
export function growOffsetAt(t: GrowTiming, age: number): number | null {
  if (age < t.start) return null
  const u = (age - t.start) / Math.max(1e-6, t.dur)
  if (u >= 1) return 0
  const r = 1 - u
  return t.travel * r * r * r
}
