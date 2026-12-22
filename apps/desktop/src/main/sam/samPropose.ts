/**
 * SAM 自动找物体（一张图里「有哪些完整的东西」）：在画面上撒一批前景点，每个点单独问一次解码器，
 * 留下模型自己有把握、阈值稍微挪一挪也不变形的遮罩，重复的只留一个。
 * 和官方 SamAutomaticMaskGenerator 是同一套思路（点网格 → 预测 IoU / 稳定度过滤 → NMS），做了两处取舍：
 *
 * - 这个导出的解码器一次只吃一个物体（input_points 第二维固定是 1），每个点要单独跑一次（显卡上十几毫秒，CPU 四五十毫秒），
 *   所以点不撒满：调用方给按优先级排好的点（颜色分析找到的区域中心在前、粗网格在后），这里按时间预算跑，跑不完就停；
 * - 点落在已经找到的小物体里面就不再问（再问一遍还是这个苹果），省下的预算给别的点。
 *
 * 只依赖 samCore（不碰 Electron / DOM）：推理线程（samWorker.ts）和自检脚本都直接用。
 */
import { promptArrays, resizeBilinear, type SamEngine, type VisionFeats } from './samCore'

export type ProposeOptions = {
  /** 遮罩尺寸（像素，和调用方的分析图一样大） */
  w: number
  h: number
  /** 前景点（源画面归一化），按优先级排 */
  points: Array<[number, number]>
  /** 解码的时间预算（毫秒）；到了就停，没问到的点不管 */
  budgetMs?: number
  /** 面积范围（占整张图） */
  minArea?: number
  maxArea?: number
  /** 模型自己估的 IoU 至少多少 */
  minIou?: number
  /** 稳定度：logit > +1 的面积 / logit > −1 的面积（阈值挪一挪遮罩不变形 = 边界清楚） */
  minStability?: number
  /** 两个遮罩 IoU 到这么多算重复，留质量高的 */
  nmsIou?: number
  /** 点落在已经找到的、面积不超过这么大的物体里面就跳过 */
  skipInsideArea?: number
  /** 最多留几个 */
  maxMasks?: number
}

export type Proposal = {
  /** 遮罩裁到外接框：左上角 (ox, oy)、cw×ch，1 = 物体 */
  ox: number
  oy: number
  cw: number
  ch: number
  m: Uint8Array
  area: number
  /** 外接框（归一化） */
  box: [number, number, number, number]
  /** 模型估的 IoU、稳定度、物体分（> 0 = 有东西） */
  iou: number
  stability: number
  score: number
  /** 问出这个物体的那个点（归一化） */
  point: [number, number]
}

export type ProposeStats = {
  /** 问了几个点、跳过几个（落在已找到的物体里）、没过关几个、时间到了没问的几个 */
  tried: number
  skipped: number
  rejected: number
  unasked: number
  kept: number
  ms: number
}

type Kept = {
  /** 整张 w×h 的遮罩（比 IoU 方便）；交出去之前裁到外接框 */
  mask: Uint8Array
  area: number
  box: [number, number, number, number]
  iou: number
  stability: number
  score: number
  point: [number, number]
  count: number
  bx: [number, number, number, number]
  quality: number
}

function cropOf(k: Kept, w: number): Proposal {
  const [x0, y0, x1, y1] = k.bx
  const cw = x1 - x0 + 1
  const ch = y1 - y0 + 1
  const m = new Uint8Array(cw * ch)
  for (let y = 0; y < ch; y += 1) m.set(k.mask.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + cw), y * cw)
  return { ox: x0, oy: y0, cw, ch, m, area: k.area, box: k.box, iou: k.iou, stability: k.stability, score: k.score, point: k.point }
}

/** 两个遮罩的 IoU（先比外接框，不相交直接 0） */
function maskIou(a: Kept, b: Kept, w: number): number {
  const x0 = Math.max(a.bx[0], b.bx[0])
  const y0 = Math.max(a.bx[1], b.bx[1])
  const x1 = Math.min(a.bx[2], b.bx[2])
  const y1 = Math.min(a.bx[3], b.bx[3])
  if (x0 > x1 || y0 > y1) return 0
  let inter = 0
  for (let y = y0; y <= y1; y += 1) {
    const row = y * w
    for (let x = x0; x <= x1; x += 1) if (a.mask[row + x] && b.mask[row + x]) inter += 1
  }
  return inter / Math.max(1, a.count + b.count - inter)
}

export async function proposeObjects(engine: SamEngine, v: VisionFeats, opts: ProposeOptions): Promise<{ proposals: Proposal[]; stats: ProposeStats }> {
  const started = Date.now()
  const { w, h } = opts
  const N = w * h
  const budget = opts.budgetMs ?? 1500
  const minArea = opts.minArea ?? 0.002
  const maxArea = opts.maxArea ?? 0.6
  const minIou = opts.minIou ?? 0.7
  const minStability = opts.minStability ?? 0.88
  const nmsIou = opts.nmsIou ?? 0.7
  const skipInside = opts.skipInsideArea ?? 0.08
  const maxMasks = opts.maxMasks ?? 60
  const size = engine.c.image_size
  const stats: ProposeStats = { tried: 0, skipped: 0, rejected: 0, unasked: 0, kept: 0, ms: 0 }
  const kept: Kept[] = []
  const logits = new Float32Array(N)
  for (let k = 0; k < opts.points.length; k += 1) {
    if (Date.now() - started > budget) {
      stats.unasked = opts.points.length - k
      break
    }
    const [px, py] = opts.points[k]
    const sx = Math.min(w - 1, Math.max(0, Math.floor(px * w)))
    const sy = Math.min(h - 1, Math.max(0, Math.floor(py * h)))
    if (kept.some((m) => m.area <= skipInside && m.mask[sy * w + sx])) {
      stats.skipped += 1
      continue
    }
    stats.tried += 1
    const d = await engine.decode(v, v.feats2NoMem, promptArrays({ points: [{ x: px, y: py, label: 1 }] }, size))
    if (d.score <= 0 || d.iou < minIou) {
      stats.rejected += 1
      continue
    }
    // 256² 的 logits（拉伸成方形的坐标）直接缩放到 w×h 就是原比例
    resizeBilinear(d.lowRes, 256, 256, w, h, logits)
    let hi = 0
    let lo = 0
    let count = 0
    let x0 = w
    let y0 = h
    let x1 = -1
    let y1 = -1
    const mask = new Uint8Array(N)
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        const i = y * w + x
        const l = logits[i]
        if (l > 1) hi += 1
        if (l > -1) lo += 1
        if (l > 0) {
          mask[i] = 1
          count += 1
          if (x < x0) x0 = x
          if (x > x1) x1 = x
          if (y < y0) y0 = y
          if (y > y1) y1 = y
        }
      }
    const area = count / N
    const stability = lo > 0 ? hi / lo : 0
    // 点本身要在遮罩里（不在 = 模型认的是旁边别的东西）
    if (!count || !mask[sy * w + sx] || area < minArea || area > maxArea || stability < minStability) {
      stats.rejected += 1
      continue
    }
    const cand: Kept = {
      mask,
      area,
      box: [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h],
      iou: d.iou,
      stability,
      score: d.score,
      point: [px, py],
      count,
      bx: [x0, y0, x1, y1],
      quality: d.iou * stability
    }
    const dup = kept.findIndex((m) => maskIou(m, cand, w) >= nmsIou)
    if (dup >= 0) {
      if (kept[dup].quality < cand.quality) kept[dup] = cand
      else stats.rejected += 1
      continue
    }
    kept.push(cand)
  }
  kept.sort((a, b) => b.quality - a.quality)
  const proposals = kept.slice(0, maxMasks).map((k) => cropOf(k, w))
  stats.kept = proposals.length
  stats.ms = Date.now() - started
  return { proposals, stats }
}
