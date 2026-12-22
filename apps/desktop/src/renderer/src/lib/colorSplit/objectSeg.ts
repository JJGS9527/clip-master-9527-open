/**
 * 色彩分割的「按物体切」：用智能抠像（SAM 2.1，设置 → AI 抠像里下载）沿物体的真实轮廓切出**整个**物体。
 *
 * 颜色分割只认颜色：南瓜的受光面和背光面颜色差得多，就只分到半个；车身被高光切成几片，就只亮一片。
 * SAM 认的是「东西」：给它一个框（+ 框中间一个前景点），它返回框里那个完整物体的遮罩。
 * 三种用法：
 * - 分析时自动找物体（samObjectProposer）：颜色分析给一批点（区域中心 + 粗网格），SAM 一个个问，
 *   找到的完整物体（一个苹果、一扇窗、一盏灯笼）和颜色区域一起当候选；落地时按同一个点在原图上再切一遍（recutObject）；
 * - 模型自己框的物体（masks 里写 { object:"南瓜", box:[…] }）：框 → 整个物体的轮廓；
 * - 程序找的颜色区域：以区域为种子、框往外放大一圈问 SAM —— 区域是某个物体的一部分时，SAM 会把整个物体补全
 *   （半个南瓜 → 整个南瓜）；补出来的明显不对（大到吞了背景、没把原区域包进去）就不用，照旧用颜色区域。
 *
 * 没装 SAM 时什么都不做（返回 null），调用方保留原形状并在结果里提示一句。
 */
import type { ColorSplitShape } from '@kb/preview-engine'
import { polygonFromAlpha, type ObjectMask, type ObjectProposer } from './regions'

type Box = [number, number, number, number]

let readyMemo: { at: number; ok: boolean } | null = null

/** SAM 装没装（30 秒内的结果复用：一次落地要问很多遍） */
export async function samAvailable(): Promise<boolean> {
  if (readyMemo && Date.now() - readyMemo.at < 30_000) return readyMemo.ok
  let ok = false
  try {
    ok = (await window.desktop.samStatus()).installed
  } catch {
    ok = false
  }
  readyMemo = { at: Date.now(), ok }
  return ok
}

/** 一个形状在 w×h 网格上的栅格（扫描线；矩形 / 椭圆先转多边形） */
export function rasterShape(shape: ColorSplitShape, w: number, h: number): Uint8Array {
  const pts: Array<[number, number]> = []
  if (shape.t === 'poly') {
    for (let i = 0; i + 1 < shape.p.length; i += 2) pts.push([shape.p[i] * w, shape.p[i + 1] * h])
  } else {
    const [x0, y0, x1, y1] = shape.b
    const cx = ((x0 + x1) / 2) * w
    const cy = ((y0 + y1) / 2) * h
    const rw = ((x1 - x0) / 2) * w
    const rh = ((y1 - y0) / 2) * h
    const a = ((shape.a ?? 0) * Math.PI) / 180
    const local: Array<[number, number]> = []
    if (shape.t === 'ellipse') for (let k = 0; k < 40; k += 1) local.push([Math.cos((k / 40) * Math.PI * 2) * rw, Math.sin((k / 40) * Math.PI * 2) * rh])
    else local.push([-rw, -rh], [rw, -rh], [rw, rh], [-rw, rh])
    for (const [x, y] of local) pts.push([cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)])
  }
  const out = new Uint8Array(w * h)
  if (pts.length < 3) return out
  for (let y = 0; y < h; y += 1) {
    const yc = y + 0.5
    const xs: number[] = []
    for (let i = 0; i < pts.length; i += 1) {
      const [ax, ay] = pts[i]
      const [bx, by] = pts[(i + 1) % pts.length]
      if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax))
    }
    xs.sort((p, q) => p - q)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil(xs[k] - 0.5))
      const to = Math.min(w, Math.floor(xs[k + 1] + 0.5))
      for (let x = from; x < to; x += 1) out[y * w + x] = 1
    }
  }
  return out
}

/** 形状的外接框和重心（归一化） */
function boxOfShape(shape: ColorSplitShape): Box {
  if (shape.t !== 'poly') return [...shape.b] as Box
  let x0 = 1
  let y0 = 1
  let x1 = 0
  let y1 = 0
  for (let i = 0; i + 1 < shape.p.length; i += 2) {
    x0 = Math.min(x0, shape.p[i])
    x1 = Math.max(x1, shape.p[i])
    y0 = Math.min(y0, shape.p[i + 1])
    y1 = Math.max(y1, shape.p[i + 1])
  }
  return [x0, y0, x1, y1]
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/** 形状里面的一个点（离重心最近的那个内部像素）：凹的多边形重心可能落在外面，前景点不能点到背景上 */
function interiorPoint(shape: ColorSplitShape): [number, number] | null {
  const S = 160
  const r = rasterShape(shape, S, S)
  let sx = 0
  let sy = 0
  let n = 0
  for (let i = 0; i < r.length; i += 1)
    if (r[i]) {
      sx += i % S
      sy += (i / S) | 0
      n += 1
    }
  if (!n) return null
  const cx = sx / n
  const cy = sy / n
  let best = -1
  let bestD = Infinity
  for (let i = 0; i < r.length; i += 1) {
    if (!r[i]) continue
    const d = (i % S - cx) ** 2 + (((i / S) | 0) - cy) ** 2
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best < 0 ? null : [((best % S) + 0.5) / S, (((best / S) | 0) + 0.5) / S]
}

/** 找物体的时间预算（毫秒，只算解码；显卡上大约够问八九十个点，CPU 上二三十个） */
const PROPOSE_BUDGET_MS = 1200

/**
 * 「画面里有哪些完整的东西」：颜色分析给的点 → 智能抠像一个个问 → 物体遮罩（分析图像素坐标）。
 * 给 regions.analyzeColorSplitImage 用；失败返回 null（照旧只用颜色分析）。
 */
export function samObjectProposer(path: string): ObjectProposer {
  return async (seeds, w, h) => {
    if (!seeds.length) return null
    let res: Awaited<ReturnType<typeof window.desktop.samPropose>>
    try {
      res = await window.desktop.samPropose({ path, time: 0, w, h, points: seeds, budgetMs: PROPOSE_BUDGET_MS })
    } catch {
      return null
    }
    if (!res.ok || res.w !== w || res.h !== h) return null
    const out: ObjectMask[] = []
    for (const p of res.proposals) {
      const n = p.cw * p.ch
      if (!(n > 0) || p.offset < 0 || p.offset + n > res.data.length) continue
      out.push({ ox: p.ox, oy: p.oy, w: p.cw, h: p.ch, m: res.data.subarray(p.offset, p.offset + n), iou: p.iou, stability: p.stability, point: p.point })
    }
    return out
  }
}

type SamCut = { shape: ColorSplitShape; area: number; alpha: Uint8Array; w: number; h: number }

async function samCut(path: string, aspect: number, box: Box | null, point: [number, number] | null): Promise<SamCut | null> {
  let result: Awaited<ReturnType<typeof window.desktop.samSegment>>
  try {
    result = await window.desktop.samSegment({
      path,
      time: 0,
      aspect,
      prompt: { box: box ? (box.map(clamp01) as Box) : null, points: point ? [{ x: clamp01(point[0]), y: clamp01(point[1]), label: 1 }] : [] },
      maskLong: 768
    })
  } catch {
    return null
  }
  if (!result.ok || result.score <= 0) return null
  const poly = polygonFromAlpha(result.alpha, result.w, result.h)
  return poly ? { ...poly, alpha: result.alpha, w: result.w, h: result.h } : null
}

/**
 * 模型框的一个物体 → 整个物体的轮廓。框太松（框里大半是别的）SAM 也只挑框里最像「一个东西」的那个。
 * 切出来的东西大半在框外（SAM 理解偏了）就不要。
 */
export async function cutObjectInBox(path: string, aspect: number, box: Box): Promise<ColorSplitShape | null> {
  const cut = await samCut(path, aspect, box, [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2])
  if (!cut) return null
  const inBox = rasterShape({ t: 'rect', b: box }, cut.w, cut.h)
  let inside = 0
  let total = 0
  for (let i = 0; i < cut.alpha.length; i += 1) {
    if (cut.alpha[i] < 128) continue
    total += 1
    if (inBox[i]) inside += 1
  }
  const boxArea = Math.max(1e-6, (box[2] - box[0]) * (box[3] - box[1]))
  if (!total || inside / total < 0.75 || cut.area < boxArea * 0.08) return null
  return cut.shape
}

/**
 * 颜色区域 → 它所属的整个物体（补全被光影切开的局部）。
 * 收下的条件：SAM 的结果把原区域包住了大半（≥ 75%）、比原区域大一点也行但别大太多（≤ 3.5 倍、≤ 画面 60%）；
 * 不满足就 null（原区域本来就是完整的东西，或者 SAM 理解偏了）。
 */
export async function completeRegion(path: string, aspect: number, shape: ColorSplitShape): Promise<ColorSplitShape | null> {
  const b = boxOfShape(shape)
  const bw = b[2] - b[0]
  const bh = b[3] - b[1]
  // 框往外放大六成：半个南瓜的框只有整个的一半宽，框太紧 SAM 就补不全
  const grow = 0.6
  const box: Box = [b[0] - bw * grow, b[1] - bh * grow, b[2] + bw * grow, b[3] + bh * grow]
  const cut = await samCut(path, aspect, box, interiorPoint(shape))
  if (!cut) return null
  const own = rasterShape(shape, cut.w, cut.h)
  let ownCount = 0
  let covered = 0
  for (let i = 0; i < own.length; i += 1) {
    if (!own[i]) continue
    ownCount += 1
    if (cut.alpha[i] >= 128) covered += 1
  }
  if (!ownCount) return null
  const ownArea = ownCount / own.length
  if (covered / ownCount < 0.75) return null
  if (cut.area > Math.min(0.6, ownArea * 3.5)) return null
  // 几乎一样大：原区域本来就完整，用 SAM 的边（更贴物体）
  return cut.area >= ownArea * 0.85 ? cut.shape : null
}

/**
 * 智能抠像找到的物体（分析时在 480 的分析图上找的）→ 在原图上按同一个点、贴着它的框再切一遍，边更准（768 + 导向滤波）。
 * 切出来和原来那块对不上（IoU < 0.75，SAM 这次理解成别的东西了）就 null，照用分析时的轮廓。
 */
export async function recutObject(path: string, aspect: number, seed: [number, number], shape: ColorSplitShape): Promise<ColorSplitShape | null> {
  const b = boxOfShape(shape)
  const padX = (b[2] - b[0]) * 0.05
  const padY = (b[3] - b[1]) * 0.05
  const cut = await samCut(path, aspect, [b[0] - padX, b[1] - padY, b[2] + padX, b[3] + padY], seed)
  if (!cut) return null
  const own = rasterShape(shape, cut.w, cut.h)
  let inter = 0
  let uni = 0
  for (let i = 0; i < own.length; i += 1) {
    const a = own[i] === 1
    const c = cut.alpha[i] >= 128
    if (a && c) inter += 1
    if (a || c) uni += 1
  }
  return uni > 0 && inter / uni >= 0.75 ? cut.shape : null
}
