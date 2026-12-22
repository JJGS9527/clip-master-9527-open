/**
 * 填色桶：在某张画上点一下 → 一块平涂（矢量轮廓，存进文档、放大不糊）。
 *
 * 1. 按参考层（默认所有可见层）把这张画画成一张工作图（约 160 万像素以内）；
 * 2. 和点击处颜色相近的像素连成一片，线稿是边界；没接上的口子先堵上再找区域
 *    （手绘线稿总有没接上的口子，不堵的话一桶倒出去整个画面都染了）。只在**线头**搭桥：
 *    每个没闭合的线头往 gap 范围内最近的别的线搭一小段 —— 不把所有线整体加粗，手指、尖角、窄缝照样填得进去；
 * 3. 再往线底下长 2 像素，平涂边缘藏在线稿下面（同一层里平涂本来就垫在线稿下）；
 * 4. 被这块整个包住、里面只有线的洞（嘴、眉毛、点点眼）也填上：之后擦线、换嘴型不露白；
 * 5. 描出轮廓（含洞）→ 去共线 → 道格拉斯-普克简化 → 换回文档坐标。
 */
import {
  animCelItems,
  animFrameStarts,
  animInstanceMatrix,
  animPart,
  animPartVariant,
  animTrackVariantAt,
  animUid,
  compactPts,
  type AnimDoc,
  type AnimFill,
  type AnimItem,
  type AnimMatrix
} from './animDoc'
import { animStrokeCenterline, renderAnimFrame } from './animPaint'

export type AnimFillOptions = {
  /** 参考哪些层找边界（默认所有可见层） */
  layerIds?: string[]
  /** 堵缺口（文档像素，默认 3；0 = 不堵） */
  gap?: number
  /** 颜色容差 0..255（默认 40） */
  tolerance?: number
  /** 工作图最多多少像素（越大越准、越慢） */
  maxPixels?: number
}

export type AnimFillResult =
  | { ok: true; item: AnimFill; areaRatio: number; touchesEdge: boolean; message: string }
  | { ok: false; message: string }

/** 方形膨胀（可分离的滑动窗口最大值，O(像素数)） */
function dilate(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return src.slice()
  const tmp = new Uint8Array(w * h)
  for (let y = 0; y < h; y += 1) {
    const row = y * w
    let count = 0
    for (let x = 0; x < Math.min(w, r); x += 1) count += src[row + x]
    for (let x = 0; x < w; x += 1) {
      if (x + r < w) count += src[row + x + r]
      if (x - r - 1 >= 0) count -= src[row + x - r - 1]
      tmp[row + x] = count > 0 ? 1 : 0
    }
  }
  const out = new Uint8Array(w * h)
  for (let x = 0; x < w; x += 1) {
    let count = 0
    for (let y = 0; y < Math.min(h, r); y += 1) count += tmp[y * w + x]
    for (let y = 0; y < h; y += 1) {
      if (y + r < h) count += tmp[(y + r) * w + x]
      if (y - r - 1 >= 0) count -= tmp[(y - r - 1) * w + x]
      out[y * w + x] = count > 0 ? 1 : 0
    }
  }
  return out
}

/** 道格拉斯-普克（开折线，首尾固定） */
function rdp(pts: Array<[number, number]>, eps: number): Array<[number, number]> {
  if (pts.length < 3) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = 1
  keep[pts.length - 1] = 1
  const stack: Array<[number, number]> = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number]
    const [ax, ay] = pts[a]
    const [bx, by] = pts[b]
    const dx = bx - ax
    const dy = by - ay
    const len = Math.hypot(dx, dy) || 1e-9
    let best = -1
    let far = eps
    for (let i = a + 1; i < b; i += 1) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len
      if (d > far) {
        far = d
        best = i
      }
    }
    if (best >= 0) {
      keep[best] = 1
      stack.push([a, best], [best, b])
    }
  }
  return pts.filter((_, i) => keep[i])
}

/** 描出二值区域的全部轮廓（外轮廓顺时针、洞逆时针），顶点在像素角上 */
function traceLoops(mask: Uint8Array, w: number, h: number): Array<Array<[number, number]>> {
  const VW = w + 1
  const out1 = new Int32Array(VW * (h + 1)).fill(-1)
  const out2 = new Int32Array(VW * (h + 1)).fill(-1)
  const addEdge = (from: number, to: number): void => {
    if (out1[from] < 0) out1[from] = to
    else out2[from] = to
  }
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : mask[y * w + x])
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!mask[y * w + x]) continue
      if (!at(x, y - 1)) addEdge(y * VW + x, y * VW + x + 1)
      if (!at(x + 1, y)) addEdge(y * VW + x + 1, (y + 1) * VW + x + 1)
      if (!at(x, y + 1)) addEdge((y + 1) * VW + x + 1, (y + 1) * VW + x)
      if (!at(x - 1, y)) addEdge((y + 1) * VW + x, y * VW + x)
    }
  }
  const loops: Array<Array<[number, number]>> = []
  for (let start = 0; start < out1.length; start += 1) {
    while (out1[start] >= 0 || out2[start] >= 0) {
      const loop: Array<[number, number]> = []
      let cur = start
      let guard = 0
      do {
        loop.push([cur % VW, Math.floor(cur / VW)])
        let next = out1[cur]
        if (next >= 0) out1[cur] = -1
        else {
          next = out2[cur]
          out2[cur] = -1
        }
        if (next < 0) break
        cur = next
        guard += 1
      } while (cur !== start && guard < 4_000_000)
      if (loop.length >= 4) loops.push(loop)
    }
  }
  return loops
}

/** 去掉共线点（台阶轮廓上一条直边只留两端） */
function dropCollinear(loop: Array<[number, number]>): Array<[number, number]> {
  const n = loop.length
  const out: Array<[number, number]> = []
  for (let i = 0; i < n; i += 1) {
    const a = loop[(i - 1 + n) % n]
    const b = loop[i]
    const c = loop[(i + 1) % n]
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) out.push(b)
  }
  return out
}

function loopArea(loop: Array<[number, number]>): number {
  let s = 0
  for (let i = 0; i < loop.length; i += 1) {
    const a = loop[i]
    const b = loop[(i + 1) % loop.length]
    s += a[0] * b[1] - b[0] * a[1]
  }
  return Math.abs(s) / 2
}

/** 闭合轮廓简化：从离首点最远的点拆成两段各自 RDP */
function simplifyLoop(loop: Array<[number, number]>, eps: number): Array<[number, number]> {
  if (loop.length < 8) return loop
  let far = 0
  let best = 0
  for (let i = 1; i < loop.length; i += 1) {
    const d = Math.hypot(loop[i][0] - loop[0][0], loop[i][1] - loop[0][1])
    if (d > far) {
      far = d
      best = i
    }
  }
  const a = rdp(loop.slice(0, best + 1), eps)
  const b = rdp([...loop.slice(best), loop[0]], eps)
  return [...a.slice(0, -1), ...b.slice(0, -1)]
}

type End = { x: number; y: number; local: number[]; hw: number }

const mul = (m: AnimMatrix, n: AnimMatrix): AnimMatrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5]
]

/**
 * 参考层里所有没闭合的笔的两个线头（工作图坐标）：线头、线头附近的那一小段中线（排除自己用）、半笔宽。
 * 部件实例里的笔按实例矩阵换算（和画出来的一样）
 */
function strokeEnds(doc: AnimDoc, frameIndex: number, layerIds: string[] | undefined, s: number, reach: (hw: number) => number): End[] {
  const out: End[] = []
  const tick = animFrameStarts(doc)[frameIndex] ?? 0
  const only = layerIds ? new Set(layerIds) : null
  const piece = (flat: number[], fromEnd: boolean, limit: number): number[] => {
    const n = flat.length / 2
    const at = (i: number): [number, number] => (fromEnd ? [flat[(n - 1 - i) * 2], flat[(n - 1 - i) * 2 + 1]] : [flat[i * 2], flat[i * 2 + 1]])
    const local = [...at(0)]
    let acc = 0
    for (let i = 1; i < n && acc <= limit; i += 1) {
      const a = at(i - 1)
      const b = at(i)
      acc += Math.hypot(b[0] - a[0], b[1] - a[1])
      local.push(b[0], b[1])
    }
    return local
  }
  const visit = (items: AnimItem[], m: AnimMatrix, depth: number): void => {
    for (const item of items) {
      if (item.t === 's') {
        const c = animStrokeCenterline(item)
        if (c.closed) continue
        const k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))
        const hw = (item.w * k * s) / 2
        const flat: number[] = []
        for (const line of c.lines) {
          for (let i = 0; i + 1 < line.length; i += 2) flat.push((m[0] * line[i] + m[2] * line[i + 1] + m[4]) * s, (m[1] * line[i] + m[3] * line[i + 1] + m[5]) * s)
        }
        if (flat.length < 4) continue
        const limit = reach(hw)
        out.push({ x: flat[0], y: flat[1], local: piece(flat, false, limit), hw })
        out.push({ x: flat[flat.length - 2], y: flat[flat.length - 1], local: piece(flat, true, limit), hw })
      } else if (item.t === 'i' && depth < 4) {
        const part = animPart(doc, item.part)
        if (!part) continue
        visit(animPartVariant(part, animTrackVariantAt(doc, part.id, tick) ?? item.v).items, mul(m, animInstanceMatrix(item)), depth + 1)
      }
    }
  }
  for (const layer of doc.layers) {
    if (!layer.visible || (only && !only.has(layer.id))) continue
    visit(animCelItems(doc, frameIndex, layer), [1, 0, 0, 1, 0, 0], 0)
  }
  return out
}

function distToPolyline(x: number, y: number, flat: number[]): number {
  let best = Infinity
  if (flat.length === 2) return Math.hypot(x - flat[0], y - flat[1])
  for (let i = 0; i + 3 < flat.length; i += 2) {
    const ax = flat[i]
    const ay = flat[i + 1]
    const dx = flat[i + 2] - ax
    const dy = flat[i + 3] - ay
    const len2 = dx * dx + dy * dy
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0
    best = Math.min(best, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)))
  }
  return best
}

export function animFloodFill(doc: AnimDoc, frameIndex: number, x: number, y: number, color: string, opts: AnimFillOptions = {}): AnimFillResult {
  if (!doc.frames[frameIndex]) return { ok: false, message: `没有第 ${frameIndex} 帧` }
  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return { ok: false, message: `点 (${Math.round(x)}, ${Math.round(y)}) 在画面外` }
  const s = Math.min(1, Math.sqrt((opts.maxPixels ?? 1_600_000) / (doc.width * doc.height)))
  const w = Math.max(8, Math.round(doc.width * s))
  const h = Math.max(8, Math.round(doc.height * s))
  const N = w * h
  const ref = renderAnimFrame(doc, frameIndex, w, h, { noBg: true, layerIds: opts.layerIds })
  const g = ref.getContext('2d', { willReadFrequently: true })
  if (!g) return { ok: false, message: '取不到画布' }
  const data = g.getImageData(0, 0, w, h).data
  const sx = Math.min(w - 1, Math.max(0, Math.floor(x * s)))
  const sy = Math.min(h - 1, Math.max(0, Math.floor(y * s)))
  const tol = Math.min(255, Math.max(0, opts.tolerance ?? 40))
  // 线头和别的线之间这么宽以内的口子都堵上（工作图像素）
  const gapPx = Math.min(24, Math.max(0, (opts.gap ?? 3) * 2 * s))
  const colorAt = (p: number): number[] => [data[p * 4], data[p * 4 + 1], data[p * 4 + 2], data[p * 4 + 3]]
  const differs = (p: number, seed: number[]): boolean =>
    seed[3] < 24
      ? data[p * 4 + 3] >= 64
      : Math.max(Math.abs(data[p * 4] - seed[0]), Math.abs(data[p * 4 + 1] - seed[1]), Math.abs(data[p * 4 + 2] - seed[2]), Math.abs(data[p * 4 + 3] - seed[3])) > tol
  let ends: End[] | null = null
  type Walls = { barrier: Uint8Array; wall: Uint8Array }
  /**
   * 边界：和种子颜色差得多的像素（种子是空白时，半透明以上的笔迹都算边界）。
   * 墙 = 边界 + 线头搭的桥：每个没闭合的线头往最近的别的线（或这笔自己远处的部分）搭一小段，堵上没接上的口子 ——
   * 只在线头搭，所以手指、尖角、窄缝这些本来就窄的地方照样填得进去
   */
  const wallsFor = (seed: number[]): Walls => {
    const barrier = new Uint8Array(N)
    for (let p = 0; p < N; p += 1) barrier[p] = differs(p, seed) ? 1 : 0
    const wall = barrier.slice()
    if (seed[3] >= 24 || gapPx <= 0) return { barrier, wall }
    ends = ends ?? strokeEnds(doc, frameIndex, opts.layerIds, s, (hw) => gapPx + hw * 2 + 3)
    for (const e of ends) {
      const R = gapPx + e.hw + 1
      let best = -1
      let bestD = Infinity
      for (let py = Math.max(0, Math.floor(e.y - R)); py <= Math.min(h - 1, Math.ceil(e.y + R)); py += 1) {
        for (let px = Math.max(0, Math.floor(e.x - R)); px <= Math.min(w - 1, Math.ceil(e.x + R)); px += 1) {
          const p = py * w + px
          if (!barrier[p]) continue
          const d = Math.hypot(px + 0.5 - e.x, py + 0.5 - e.y)
          if (d > R || d >= bestD) continue
          if (distToPolyline(px + 0.5, py + 0.5, e.local) <= e.hw + 1.5) continue
          best = p
          bestD = d
        }
      }
      if (best < 0) continue
      const bx = (best % w) + 0.5
      const by = Math.floor(best / w) + 0.5
      const half = Math.max(1.2, e.hw * 0.7)
      const dx = bx - e.x
      const dy = by - e.y
      const len2 = dx * dx + dy * dy || 1
      for (let py = Math.max(0, Math.floor(Math.min(e.y, by) - half - 1)); py <= Math.min(h - 1, Math.ceil(Math.max(e.y, by) + half + 1)); py += 1) {
        for (let px = Math.max(0, Math.floor(Math.min(e.x, bx) - half - 1)); px <= Math.min(w - 1, Math.ceil(Math.max(e.x, bx) + half + 1)); px += 1) {
          const t = Math.min(1, Math.max(0, ((px + 0.5 - e.x) * dx + (py + 0.5 - e.y) * dy) / len2))
          if (Math.hypot(px + 0.5 - (e.x + dx * t), py + 0.5 - (e.y + dy * t)) <= half) wall[py * w + px] = 1
        }
      }
    }
    return { barrier, wall }
  }
  /** 从 (cx, cy) 一圈圈往外找第一个满足条件的像素 */
  const nearest = (cx: number, cy: number, R: number, ok: (p: number) => boolean): number => {
    for (let d = 1; d <= R; d += 1) {
      for (let dy = -d; dy <= d; dy += 1) {
        for (let dx = -d; dx <= d; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue
          const px = cx + dx
          const py = cy + dy
          if (px >= 0 && py >= 0 && px < w && py < h && ok(py * w + px)) return py * w + px
        }
      }
    }
    return -1
  }
  const queue = new Int32Array(N)
  /** 四邻域连通块：从 start 出发，pass(p) 为真的像素都收进 mark；块里的像素序号留在 queue[0..返回值) */
  const grow = (start: number, mark: Uint8Array, pass: (p: number) => boolean): number => {
    let qh = 0
    let qt = 0
    mark[start] = 1
    queue[qt++] = start
    while (qh < qt) {
      const p = queue[qh++]
      const px = p % w
      if (px > 0 && !mark[p - 1] && pass(p - 1)) {
        mark[p - 1] = 1
        queue[qt++] = p - 1
      }
      if (px < w - 1 && !mark[p + 1] && pass(p + 1)) {
        mark[p + 1] = 1
        queue[qt++] = p + 1
      }
      if (p >= w && !mark[p - w] && pass(p - w)) {
        mark[p - w] = 1
        queue[qt++] = p - w
      }
      if (p + w < N && !mark[p + w] && pass(p + w)) {
        mark[p + w] = 1
        queue[qt++] = p + w
      }
    }
    return qt
  }
  const onEdge = (p: number): boolean => {
    const px = p % w
    return px === 0 || px === w - 1 || p < w || p >= N - w
  }
  type Region = Walls & { fill: Uint8Array; area: number; touchesEdge: boolean }
  /** 从 from 出发在墙外找连通区域；from 落在桥上时先就近挪到能走的像素 */
  const flood = (from: number, walls: Walls): Region | null => {
    const { wall } = walls
    const start = wall[from] ? nearest(from % w, Math.floor(from / w), Math.ceil(gapPx) + 4, (p) => !wall[p]) : from
    if (start < 0) return null
    const fill = new Uint8Array(N)
    const area = grow(start, fill, (p) => !wall[p])
    let touchesEdge = false
    for (let k = 0; k < area && !touchesEdge; k += 1) touchesEdge = onEdge(queue[k])
    return { ...walls, fill, area, touchesEdge }
  }
  const click = sy * w + sx
  const clickSeed = colorAt(click)
  // 只画线（去掉平涂）时哪些像素有墨：判断「点在线上」和「洞里只有线」用
  const lineMask = linePixels(doc, frameIndex, w, h, opts.layerIds)
  let region: Region | null = null
  if (clickSeed[3] >= 24 && lineMask[click]) {
    // 点在线上：线两边各找最近的一个不在线上的像素当种子，两边都试，
    // 优先封闭的那块（没碰到画面边缘的、小的）—— 点在嘴巴、眼睛这种小块的轮廓上时多半是想填里面
    const R = Math.ceil(gapPx) + 16
    const off = (p: number): boolean => !lineMask[p]
    const a = nearest(sx, sy, R, off)
    const b = a < 0 ? -1 : nearest(sx, sy, R, (p) => off(p) && ((p % w) - sx) * ((a % w) - sx) + (Math.floor(p / w) - sy) * (Math.floor(a / w) - sy) < 0)
    for (const seedAt of [a, b]) {
      if (seedAt < 0) continue
      const t = flood(seedAt, wallsFor(colorAt(seedAt)))
      if (!t) continue
      if (!region || (region.touchesEdge && !t.touchesEdge) || (region.touchesEdge === t.touchesEdge && t.area < region.area)) region = t
    }
  } else region = flood(click, wallsFor(clickSeed))
  if (!region) return { ok: false, message: '点在线稿上了（或者两条线挨得太近）：往要填的区域里面点一点' }
  const { fill, wall, barrier, area, touchesEdge } = region
  // 往线底下长 2 像素（线和桥底下都垫上）：平涂边缘藏在线下，不留白缝
  const out = fill.slice()
  const grown = dilate(fill, w, h, 2)
  for (let p = 0; p < N; p += 1) if (grown[p] && wall[p]) out[p] = 1
  // 整个被这块包住、里面只有线（没有别的空白区域、没有别的颜色块）的洞也填上：
  // 嘴、眉毛、点点眼底下垫着同一块颜色，之后擦掉 / 换嘴型不会露出白洞
  const hole = new Uint8Array(N)
  for (let p = 0; p < N; p += 1) {
    if (out[p] || hole[p]) continue
    const n = grow(p, hole, (q) => !out[q])
    let keep = true
    for (let k = 0; k < n && keep; k += 1) {
      const q = queue[k]
      if (onEdge(q) || !wall[q] || (barrier[q] && !lineMask[q])) keep = false
    }
    if (keep) for (let k = 0; k < n; k += 1) out[queue[k]] = 1
  }
  const loops = traceLoops(out, w, h)
    .map((loop) => simplifyLoop(dropCollinear(loop), 0.8))
    .filter((loop) => loop.length >= 3 && loopArea(loop) >= 3)
  if (!loops.length) return { ok: false, message: '没找到可以填的区域' }
  const paths = loops.map((loop) => {
    const flat: number[] = []
    for (const [px, py] of loop) flat.push(px / s, py / s)
    return compactPts(flat, 2)
  })
  const areaRatio = area / N
  const pct = `${(areaRatio * 100).toFixed(1)}%`
  const leak = touchesEdge && areaRatio > 0.5
  return {
    ok: true,
    item: { t: 'f', id: animUid('f'), c: color, paths },
    areaRatio,
    touchesEdge,
    message: leak
      ? `已填色，但这块区域碰到了画面边缘、占了 ${pct}：多半是线稿有缺口漏出去了（想填的是封闭区域的话，加大 gap 或先把缺口补一笔再填）`
      : `已填色（约占画面 ${pct}${touchesEdge ? '，碰到画面边缘' : ''}）`
  }
}

/** 只画线（去掉所有平涂，部件里的也去掉）时哪些像素有墨 */
function linePixels(doc: AnimDoc, frameIndex: number, w: number, h: number, layerIds?: string[]): Uint8Array {
  const strip = (items: AnimItem[]): AnimItem[] => items.filter((i) => i.t !== 'f')
  const frame = doc.frames[frameIndex]
  const linesOnly: AnimDoc = {
    ...doc,
    parts: doc.parts.map((p) => ({ ...p, variants: p.variants.map((v) => ({ ...v, items: strip(v.items) })) })),
    layers: doc.layers.map((l) => (l.shared ? { ...l, items: strip(l.items) } : l)),
    frames: doc.frames.map((f) => (f === frame ? { ...f, cels: Object.fromEntries(Object.entries(f.cels).map(([k, v]) => [k, strip(v)])) } : f))
  }
  const c = renderAnimFrame(linesOnly, frameIndex, w, h, { noBg: true, layerIds })
  const data = c.getContext('2d', { willReadFrequently: true })?.getImageData(0, 0, w, h).data
  const out = new Uint8Array(w * h)
  if (data) for (let p = 0; p < w * h; p += 1) out[p] = data[p * 4 + 3] >= 24 ? 1 : 0
  return out
}
