/**
 * 人物叙事 风格14「夹层大字」和风格15「纵深叠字」共用的前后分层画法：
 * - 人物轮廓：编排工具按抠像层逐张量好写进 sil（源画面按行的左右边）；没有时按脸框估。
 * - 身后大字按遮挡量挑位置：人挡住一部分、每个字仍认得出，看得出前后层次。
 * - 渐变 / 圆点 / 投影大字、拖影、背景虚化 / 黑白 / 压暗、取景（铺满 + 以脸为中心推近）和人像叠放、白闪。
 */
import { paintDrops, type Drop } from './editor19Drops'
import { originalFrame, type Eb3Tools } from './fxEb3'
import { clamp, clamp01, faceRect, isMatted, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { lockSmoothFace, lockSource, parseLockTrack, personFrame, type LockSample, type LockSource } from './editor19Lock'

// ── 人物轮廓 ────────────────────────────────────────────────────────

export const DEPTH_ROWS = 32
/** 源画面从上到下分 DEPTH_ROWS 条，每条人的最左 / 最右（源画面 0–1），没人 = null */
export type DepthRows = Array<[number, number] | null>
/** rows：典型轮廓（挑身后大字用）；wide：这一段里人到过的最宽轮廓（沿身叠字要避开它） */
export type DepthSil = { t: number; rows: DepthRows; wide?: DepthRows }

export function encodeSil(list: DepthSil[]): string {
  const n = (x: number): number => Math.round(clamp01(x) * 1000)
  const body = (rows: DepthRows): string => rows.map((r) => (r ? `${n(r[0])}-${n(r[1])}` : '_')).join(',')
  return list.map((s) => `${Math.round(s.t * 100) / 100}|${body(s.rows)}${s.wide ? `|${body(s.wide)}` : ''}`).join(';')
}
const silCache = new Map<string, DepthSil[]>()
export function parseSil(raw: string): DepthSil[] {
  if (!raw) return []
  let hit = silCache.get(raw)
  if (!hit) {
    hit = []
    for (const part of raw.split(';')) {
      const [at, body, wide] = part.split('|')
      const t = Number(at)
      if (!body || !Number.isFinite(t)) continue
      const read = (text: string): DepthRows => text.split(',').map((cell) => {
        const [a, b] = cell.split('-').map(Number)
        return Number.isFinite(a) && Number.isFinite(b) && b! > a! ? [a! / 1000, b! / 1000] : null
      })
      hit.push({ t, rows: read(body), ...(wide ? { wide: read(wide) } : {}) })
    }
    hit.sort((a, b) => a.t - b.t)
    if (silCache.size > 30) silCache.clear()
    silCache.set(raw, hit)
  }
  return hit
}
/** 离 t 最近的一张轮廓（超过 2 秒的不算数） */
export function silAt(list: DepthSil[], t: number, wide = false): DepthRows | null {
  let best: DepthSil | null = null
  for (const s of list) if (!best || Math.abs(s.t - t) < Math.abs(best.t - t)) best = s
  return best && Math.abs(best.t - t) <= 2 ? (wide ? best.wide ?? best.rows : best.rows) : null
}

// ── 只留人物 ────────────────────────────────────────────────────────

/**
 * 抠像模型常把深色家具（黑皮沙发）也抠进来，挡住身后的字。只留脸所在的那一块（对不上就取最大的一块），
 * 加上离身体很近的小块（分开的手）；再按身形收一道边：下巴以上左右各 1.55 个脸宽（头发、抬到脸边的手够用），
 * 往下逐渐放宽到肩膀和伸出的手臂。沙发靠背和人连成一块时靠这道边去掉。
 * alpha 是 w×h 的 0–255，face 按 0–1；返回要保留的格子。
 */
export function subjectMask(alpha: ArrayLike<number>, w: number, h: number, face: Box | null): Uint8Array {
  const n = w * h
  const label = new Int32Array(n)
  const area = [0]
  const sumX = [0]
  const sumY = [0]
  const stack: number[] = []
  let count = 0
  for (let p = 0; p < n; p++) {
    if (label[p] || alpha[p]! <= 127) continue
    count++
    area.push(0)
    sumX.push(0)
    sumY.push(0)
    label[p] = count
    stack.push(p)
    while (stack.length) {
      const q = stack.pop()!
      const x = q % w
      const y = (q - x) / w
      area[count]!++
      sumX[count]! += x
      sumY[count]! += y
      for (const r of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, y > 0 ? q - w : -1, y < h - 1 ? q + w : -1]) {
        if (r >= 0 && !label[r] && alpha[r]! > 127) {
          label[r] = count
          stack.push(r)
        }
      }
    }
  }
  const keep = new Uint8Array(n)
  if (!count) return keep
  let main = 0
  if (face) {
    const hits = new Map<number, number>()
    for (let y = Math.max(0, Math.floor(face.y * h)); y < Math.min(h, Math.ceil((face.y + face.h) * h)); y++)
      for (let x = Math.max(0, Math.floor(face.x * w)); x < Math.min(w, Math.ceil((face.x + face.w) * w)); x++) {
        const id = label[y * w + x]!
        if (id) hits.set(id, (hits.get(id) ?? 0) + 1)
      }
    let best = 0
    for (const [id, c] of hits) if (c > best) [main, best] = [id, c]
  }
  if (!main) for (let id = 1; id <= count; id++) if (!main || area[id]! > area[main]!) main = id
  const ok = new Uint8Array(count + 1)
  ok[main] = 1
  if (face) {
    const cx = (face.x + face.w / 2) * w
    const chin = (face.y + face.h) * h
    const fw = face.w * w
    const fh = Math.max(1, face.h * h)
    for (let id = 1; id <= count; id++) {
      if (id === main || area[id]! > area[main]! * 0.25) continue
      const half = fw * (1.2 + (Math.max(0, sumY[id]! / area[id]! - chin) / fh) * 1.4)
      if (Math.abs(sumX[id]! / area[id]! - cx) <= half) ok[id] = 1
    }
  }
  const cx = face ? (face.x + face.w / 2) * w : 0
  const chin = face ? (face.y + face.h) * h : 0
  const fw = face ? face.w * w : 0
  const fh = face ? Math.max(1, face.h * h) : 1
  for (let p = 0; p < n; p++) {
    if (!label[p] || !ok[label[p]!]) continue
    if (face) {
      const x = p % w
      const half = fw * (1.55 + Math.max(0, ((p - x) / w + 0.5 - chin) / fh) * 2)
      if (Math.abs(x + 0.5 - cx) > half) continue
    }
    keep[p] = 1
  }
  return keep
}
let probeCanvas: HTMLCanvasElement | null = null
let keepCanvas: HTMLCanvasElement | null = null
/** 原地擦掉人像层里不相干的块（face 是这块画布上的像素框） */
export function cleanPerson(person: HTMLCanvasElement, face: Box): void {
  if (typeof document === 'undefined') return
  const sw = 192
  const sh = Math.max(8, Math.round((sw * person.height) / Math.max(1, person.width)))
  probeCanvas ??= document.createElement('canvas')
  keepCanvas ??= document.createElement('canvas')
  for (const cv of [probeCanvas, keepCanvas]) {
    if (cv.width !== sw || cv.height !== sh) {
      cv.width = sw
      cv.height = sh
    }
  }
  const g = probeCanvas.getContext('2d', { willReadFrequently: true })
  const k = keepCanvas.getContext('2d')
  const p = person.getContext('2d')
  if (!g || !k || !p) return
  g.clearRect(0, 0, sw, sh)
  g.drawImage(person, 0, 0, sw, sh)
  const data = g.getImageData(0, 0, sw, sh).data
  const alpha = new Uint8Array(sw * sh)
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]!
  const keep = subjectMask(alpha, sw, sh, { x: face.x / person.width, y: face.y / person.height, w: face.w / person.width, h: face.h / person.height })
  const img = k.createImageData(sw, sh)
  // 往外扩一格，别吃掉头发的软边
  for (let y = 0; y < sh; y++)
    for (let x = 0; x < sw; x++) {
      let on = 0
      for (let dy = -1; dy <= 1 && !on; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx >= 0 && yy >= 0 && xx < sw && yy < sh && keep[yy * sw + xx]) {
            on = 1
            break
          }
        }
      img.data[(y * sw + x) * 4 + 3] = on ? 255 : 0
    }
  k.putImageData(img, 0, 0)
  p.save()
  p.setTransform(1, 0, 0, 1, 0, 0)
  p.globalCompositeOperation = 'destination-in'
  p.imageSmoothingEnabled = true
  p.imageSmoothingQuality = 'high'
  p.drawImage(keepCanvas, 0, 0, person.width, person.height)
  p.restore()
}

// ── 舞台：底图、人像层、脸的轨迹 ────────────────────────────────────

export type DepthStage = {
  W: number
  H: number
  S: number
  geo: LockSource
  base: HTMLCanvasElement | null
  person: HTMLCanvasElement | null
  /** 这一帧能把字放到人身后 */
  behind: boolean
  /** 本层就是透明的人像、下面没有原画：人要由效果自己画一次 */
  loose: boolean
  samples: LockSample[]
  sil: DepthSil[]
  t0: number
  stillFace: Box
  /** 全片脸的中位框：取景用它，镜头之间画面不跳 */
  home: Box
}

const mid = (a: number[]): number => {
  const s = [...a].sort((x, y) => x - y)
  return s[Math.floor(s.length / 2)] ?? 0
}
const medianBox = (list: Box[]): Box => ({ x: mid(list.map((f) => f.x)), y: mid(list.map((f) => f.y)), w: mid(list.map((f) => f.w)), h: mid(list.map((f) => f.h)) })

/** 要在动本层画面之前调：拿快照、原画和人像 */
export function depthStage(slot: string, work: HTMLCanvasElement, c: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb3Tools): DepthStage | null {
  const W = work.width
  const H = work.height
  const matted = isMatted(work, c, box, item)
  const snap = tools.snapshot(slot, work)
  if (!snap) return null
  const orig = matted ? originalFrame(tools, v, box, W, H) : null
  const person = matted ? (orig ? personFrame(tools, snap, orig, box, W, H) : snap) : personFrame(tools, strParam(v, '__person', ''), snap, box, W, H)
  const base = orig ?? (matted ? null : snap)
  const samples = parseLockTrack(strParam(v, 'track', ''))
  const still = faceRect(item, box, snap)
  const stillFace: Box = { x: (still.x - box.x) / Math.max(1, box.w), y: (still.y - box.y) / Math.max(1, box.h), w: still.w / Math.max(1, box.w), h: still.h / Math.max(1, box.h) }
  // 透明层单独用时人像就是快照本身，下面没有原画，一样可以清
  if (person && boolParam(v, 'keepMain', true)) {
    const at = numParam(v, 'trackBase', 0) + timeOf(item)
    const f = lockSmoothFace(samples, at, 0.15) ?? stillFace
    cleanPerson(person, { x: box.x + f.x * box.w, y: box.y + f.y * box.h, w: f.w * box.w, h: f.h * box.h })
  }
  return {
    W, H, S: Math.min(W, H),
    geo: lockSource(box, W, H),
    base,
    person,
    behind: Boolean(person && (base || matted)),
    loose: matted && !orig,
    samples,
    sil: parseSil(strParam(v, 'sil', '')),
    t0: numParam(v, 'trackBase', 0),
    stillFace,
    home: samples.length ? medianBox(samples) : stillFace
  }
}

/** [from, to]（效果秒）这一段里脸的中位框（源画面归一化） */
export function depthFace(st: DepthStage, from: number, to: number): Box {
  const part = st.samples.filter((s) => s.t >= st.t0 + from - 0.2 && s.t <= st.t0 + to + 0.2)
  if (part.length) return medianBox(part)
  return lockSmoothFace(st.samples, st.t0 + (from + to) / 2, 1) ?? st.stillFace
}

// ── 取景 ────────────────────────────────────────────────────────────

export type DepthView = { ox: number; oy: number; w: number; h: number; k: number }
/** 源画面归一化框 → 铺满画布（未放大未挪）后的像素框 */
const inPlate = (g: LockSource, n: Box): Box => ({
  x: (g.box.x + n.x * g.box.w - g.src.x) * g.cover,
  y: (g.box.y + n.y * g.box.h - g.src.y) * g.cover,
  w: n.w * g.box.w * g.cover,
  h: n.h * g.box.h * g.cover
})
/** 铺满画布（比画布宽时按全片脸居中裁），zoom > 1 时以脸为中心放大，任何时候不露边 */
export function depthView(st: DepthStage, zoom: number): DepthView {
  const { geo, W, H } = st
  const f = inPlate(geo, st.home)
  const fx = f.x + f.w / 2
  const fy = f.y + f.h / 2
  const ox1 = clamp(W / 2 - fx, W - geo.bw, 0)
  const oy1 = (H - geo.bh) / 2
  const w = geo.bw * zoom
  const h = geo.bh * zoom
  return { ox: clamp(ox1 + fx - fx * zoom, W - w, 0), oy: clamp(oy1 + fy - fy * zoom, H - h, 0), w, h, k: zoom }
}
export function viewBox(st: DepthStage, view: DepthView, n: Box): Box {
  const p = inPlate(st.geo, n)
  return { x: view.ox + p.x * view.k, y: view.oy + p.y * view.k, w: p.w * view.k, h: p.h * view.k }
}
export type ScreenRow = { y0: number; y1: number; l: number; r: number }
/** 轮廓换到画面坐标；没有量好的轮廓时按脸框估一个（头发 → 下巴 → 脖子 → 肩） */
export function screenRows(st: DepthStage, view: DepthView, rows: DepthRows | null, face: Box): ScreenRow[] {
  if (rows?.some(Boolean)) {
    const out: ScreenRow[] = []
    const n = rows.length
    rows.forEach((row, i) => {
      if (!row) return
      const b = viewBox(st, view, { x: row[0], y: i / n, w: row[1] - row[0], h: 1 / n })
      out.push({ y0: b.y, y1: b.y + b.h, l: b.x, r: b.x + b.w })
    })
    return out
  }
  const f = viewBox(st, view, face)
  const cx = f.x + f.w / 2
  const band = (from: number, to: number, half: number): ScreenRow => ({ y0: f.y + f.h * from, y1: f.y + f.h * to, l: cx - f.w * half, r: cx + f.w * half })
  return [band(-0.36, -0.12, 0.5), band(-0.12, 0.72, 0.72), band(0.72, 1.2, 0.52), band(1.2, 1.55, 1.05), { y0: f.y + f.h * 1.55, y1: st.H, l: cx - f.w * 1.75, r: cx + f.w * 1.75 }]
}
/** 矩形里被人挡住的比例 */
export function coverage(rows: ScreenRow[], x0: number, y0: number, x1: number, y1: number): number {
  if (x1 <= x0 || y1 <= y0) return 0
  let area = 0
  for (const r of rows) {
    const oy = Math.min(y1, r.y1) - Math.max(y0, r.y0)
    if (oy <= 0) continue
    const ox = Math.min(x1, r.r) - Math.max(x0, r.l)
    if (ox > 0) area += ox * oy
  }
  return area / ((x1 - x0) * (y1 - y0))
}

// ── 身后大字挑位置 ──────────────────────────────────────────────────

export type DepthSpot = { x: number; y: number; k: number; cover: number; worst: number }
export type SpotQuery = {
  W: number
  H: number
  rows: ScreenRow[]
  face: Box
  /** 想让人挡住的比例；0 = 没有人像层，要躲开脸和身体 */
  cover: number
  /** 横向分成几格看每一格挡了多少（汉字按字数） */
  cells: number
  /** 字墨迹中心想放的高度 */
  preferY: number
  top: number
  bottom: number
  ks: number[]
  /** w h = 整块；cw = 从左起只按这一段算挡了多少（大字后面还接单位词时，单位词不算）；free = 块内要露出来的一角 */
  size: (k: number) => { w: number; h: number; cw?: number; free?: Box }
  /** 往哪一侧偏一点（-1 左、1 右） */
  side?: number
  /** 尾字也少挡：整块就是一个词、尾字认不出会读错时开 */
  guardTail?: boolean
}
const spotCache = new Map<string, DepthSpot | null>()
export function placeBehind(q: SpotQuery): DepthSpot | null {
  const sizes = q.ks.map((k) => q.size(k))
  const key = [q.W, q.H, q.cover, q.cells, Math.round(q.preferY), Math.round(q.top), Math.round(q.bottom), q.side ?? 0, q.guardTail ? 1 : 0,
  sizes.map((s) => `${Math.round(s.w)}x${Math.round(s.h)}/${Math.round(s.cw ?? s.w)}/${s.free ? Math.round(s.free.x) + ',' + Math.round(s.free.h) : ''}`).join(), q.rows.map((r) => `${Math.round(r.y0)},${Math.round(r.l)},${Math.round(r.r)}`).join(';')].join('|')
  if (spotCache.has(key)) return spotCache.get(key)!
  const { W, H, rows } = q
  const m = W * 0.025
  const fx = q.face.x + q.face.w / 2
  let best: (DepthSpot & { score: number }) | null = null
  for (let i = 0; i < q.ks.length; i++) {
    const k = q.ks[i]!
    const { w, h } = sizes[i]!
    const mass = Math.min(w, sizes[i]!.cw ?? w)
    const free = sizes[i]!.free
    if (w > W - 2 * m || h > H) continue
    const lo = Math.max(q.top, q.preferY - h * 1.35)
    const hi = Math.max(lo, Math.min(q.bottom - h, q.preferY + h * 0.6))
    for (const dx of [0, -0.08, 0.08, -0.16, 0.16, -0.24, 0.24, -0.32, 0.32]) {
      const x = clamp(fx + dx * W - w / 2, m, W - m - w)
      for (let y = lo; y <= hi + 0.5; y += H * 0.012) {
        const cover = coverage(rows, x, y, x + mass, y + h)
        let worst = 0
        const cell = mass / Math.max(1, q.cells)
        for (let j = 0; j < q.cells; j++) worst = Math.max(worst, coverage(rows, x + j * cell, y, x + (j + 1) * cell, y + h))
        let score = k * 1.6
        if (q.cover > 0) {
          score += 1 - Math.min(1, Math.abs(cover - q.cover) / q.cover)
          // 两个字的词，头整个压在一个字上会盖掉偏旁（「戏」只剩「戈」），让头跨在两字中间
          score -= Math.max(0, worst - (q.cells <= 2 ? 0.32 : 0.42)) * 8
          score -= Math.max(0, cover - Math.max(0.4, q.cover + 0.18)) * 4
          // 首字要认得出：人挡后面的字可以，挡开头不行
          score -= Math.max(0, coverage(rows, x, y, x + cell, y + h) - 0.25) * 4
          // 三个字以上时尾字也要认得出（下半截挡掉后「来」读成「夹」），要挡就挡中间的字
          if (q.guardTail && q.cells >= 3) score -= Math.max(0, coverage(rows, x + mass - cell, y, x + mass, y + h) - 0.25) * 4
        } else {
          score += cover < 0.02 ? 1 : -cover * 8
          score -= worst * 2
        }
        if (free) score -= Math.max(0, coverage(rows, x + free.x, y + free.y, x + free.x + free.w, y + free.y + free.h) - 0.12) * 0.8
        score -= (Math.abs(x + w / 2 - fx) / W) * 0.8
        score -= (Math.abs(y + h / 2 - q.preferY) / H) * 1.5
        if (q.side) score += (Math.sign(x + w / 2 - fx) === q.side ? 0.15 : 0)
        if (!best || score > best.score) best = { x, y, k, cover, worst, score }
      }
    }
  }
  const out = best ? { x: best.x, y: best.y, k: best.k, cover: best.cover, worst: best.worst } : null
  if (spotCache.size > 200) spotCache.clear()
  spotCache.set(key, out)
  return out
}
export const cellsOf = (text: string): number => {
  const cjk = (text.match(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/g) ?? []).length
  return cjk ? Array.from(text).length : Math.max(2, Math.ceil(text.length / 2))
}

// ── 大字贴图 ────────────────────────────────────────────────────────

export type DepthInk = {
  family: string
  weight: number
  /** 斜切量（0 = 正体，约 0.2 = 斜体） */
  italic?: number
  fill: string
  /** 第二个颜色：和 fill 做渐变 */
  fill2?: string
  gradient?: 'v' | 'h'
  /** 水珠波点：dot = 暗部颜色，dots = 密度（0 = 不要） */
  dot?: string
  dots?: number
  dotSize?: number
  dropRefract?: number
  dropShine?: number
  dropShadow?: number
  /** 柔和暗投影 */
  shadow: number
}
export type DepthSprite = { canvas: HTMLCanvasElement; ox: number; oy: number; w: number; h: number; size: number; drops?: Drop[] }

const spriteCache = new Map<string, DepthSprite>()
let meter: CanvasRenderingContext2D | null = null
function measureCtx(): CanvasRenderingContext2D | null {
  if (meter || typeof document === 'undefined') return meter
  meter = document.createElement('canvas').getContext('2d')
  return meter
}
export const inkFont = (ink: Pick<DepthInk, 'family' | 'weight'>, size: number): string => `${ink.weight} ${Math.max(1, size).toFixed(1)}px ${ink.family}`
/** 墨迹框大小（不画） */
export function inkSize(text: string, size: number, ink: DepthInk): { w: number; h: number; left: number; asc: number } {
  const g = measureCtx()
  if (!g) return { w: Array.from(text).length * size, h: size, left: 0, asc: size * 0.85 }
  g.font = inkFont(ink, size)
  const m = g.measureText(text)
  const left = m.actualBoundingBoxLeft
  const asc = m.actualBoundingBoxAscent || size * 0.85
  const desc = m.actualBoundingBoxDescent || size * 0.05
  const wide = (m.actualBoundingBoxRight + left) || m.width
  return { w: wide + (ink.italic ?? 0) * (asc + desc), h: asc + desc, left, asc }
}
/** 缩到不超过 maxW 的字号 */
export function fitInk(text: string, size: number, ink: DepthInk, maxW: number): number {
  const w = inkSize(text, size, ink).w
  return w > maxW ? size * (maxW / w) : size
}
const seedOf = (s: string): number => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
export function depthSprite(text: string, size: number, ink: DepthInk): DepthSprite | null {
  if (!text || typeof document === 'undefined') return null
  const px = Math.round(size * 2) / 2
  const key = [text, px, ink.family, ink.weight, ink.italic ?? 0, ink.fill, ink.fill2 ?? '', ink.gradient ?? '', ink.dot ?? '', ink.dots ?? 0, ink.dotSize ?? 1, ink.dropRefract ?? 1, ink.dropShine ?? 1, ink.dropShadow ?? 0.6, ink.shadow].join('|')
  const hit = spriteCache.get(key)
  if (hit) return hit
  const m = inkSize(text, px, ink)
  const pad = Math.ceil(px * 0.28)
  const w = Math.ceil(m.w)
  const h = Math.ceil(m.h)
  const layer = document.createElement('canvas')
  layer.width = w + pad * 2
  layer.height = h + pad * 2
  const g = layer.getContext('2d')
  if (!g) return null
  const skew = ink.italic ?? 0
  g.font = inkFont(ink, px)
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#ffffff'
  // 斜切：基线以上往右倾
  g.setTransform(1, 0, -skew, 1, skew * (pad + h), 0)
  g.fillText(text, pad + m.left, pad + m.asc)
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-in'
  if (ink.fill2) {
    const grad = ink.gradient === 'h' ? g.createLinearGradient(pad, 0, pad + w, 0) : g.createLinearGradient(0, pad, 0, pad + h)
    grad.addColorStop(0, ink.fill)
    grad.addColorStop(1, ink.fill2)
    g.fillStyle = grad
  } else g.fillStyle = ink.fill
  g.fillRect(0, 0, layer.width, layer.height)
  g.globalCompositeOperation = 'source-over'
  const drops = ink.dot && (ink.dots ?? 0) > 0
    ? paintDrops(layer, { x: pad, y: pad, w, h }, px, seedOf(text), {
      top: ink.fill, bottom: ink.fill2 ?? ink.fill, horizontal: ink.gradient === 'h', shade: ink.dot,
      density: ink.dots ?? 0, size: ink.dotSize ?? 1, refract: ink.dropRefract ?? 1, shine: ink.dropShine ?? 1, shadow: ink.dropShadow ?? 0.6
    })
    : []
  const canvas = document.createElement('canvas')
  canvas.width = layer.width
  canvas.height = layer.height
  const out = canvas.getContext('2d')
  if (!out) return null
  if (ink.shadow > 0) {
    out.shadowColor = `rgba(0,0,0,${clamp01(0.18 + 0.42 * ink.shadow).toFixed(3)})`
    out.shadowBlur = px * (0.05 + 0.1 * ink.shadow)
    out.shadowOffsetY = px * 0.035
  }
  out.drawImage(layer, 0, 0)
  const made: DepthSprite = { canvas, ox: pad, oy: pad, w, h, size: px, drops }
  if (spriteCache.size > 160) spriteCache.clear()
  spriteCache.set(key, made)
  return made
}

export type Put = { alpha?: number; sx?: number; sy?: number; rot?: number }
/** x, y = 墨迹左上角；缩放和旋转绕墨迹中心 */
export function putSprite(c: Ctx, sp: DepthSprite, x: number, y: number, o: Put = {}): void {
  const alpha = o.alpha ?? 1
  if (alpha <= 0.004) return
  c.save()
  c.globalAlpha *= Math.min(1, alpha)
  c.translate(x + sp.w / 2, y + sp.h / 2)
  if (o.rot) c.rotate(o.rot)
  if (o.sx !== undefined || o.sy !== undefined) c.scale(o.sx ?? 1, o.sy ?? 1)
  c.drawImage(sp.canvas, -sp.w / 2 - sp.ox, -sp.h / 2 - sp.oy)
  c.restore()
}
/** 拖影：在 (tx, ty) 方向上拖几份淡影，再画本体（拖得越长本体越淡） */
export function smearSprite(c: Ctx, sp: DepthSprite, flat: DepthSprite | null, x: number, y: number, tx: number, ty: number, o: Put = {}): void {
  const len = Math.hypot(tx, ty)
  const alpha = o.alpha ?? 1
  if (flat && len > sp.h * 0.06) {
    const n = Math.round(clamp(len / (sp.h * 0.055), 5, 18))
    for (let i = n; i >= 1; i--) putSprite(c, flat, x + (tx * i) / n, y + (ty * i) / n, { ...o, alpha: alpha * Math.min(0.42, 1.7 / n) })
  }
  putSprite(c, sp, x, y, { ...o, alpha: alpha * (1 - clamp(len / (sp.h * 1.7), 0, 0.65)) })
}

let shine: HTMLCanvasElement | null = null
/** 一道光从左扫到右（只扫在字上），u 从 0 到 1；pose = 画这张字贴图时用的缩放和旋转 */
export function paintShine(c: Ctx, sp: DepthSprite, x: number, y: number, color: string, u: number, alpha: number, pose: Put = {}): void {
  if (u <= 0 || u >= 1 || typeof document === 'undefined') return
  shine ??= document.createElement('canvas')
  if (shine.width !== sp.canvas.width || shine.height !== sp.canvas.height) {
    shine.width = sp.canvas.width
    shine.height = sp.canvas.height
  }
  const g = shine.getContext('2d')
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, shine.width, shine.height)
  g.drawImage(sp.canvas, 0, 0)
  const center = sp.ox + (-0.3 + 1.6 * u) * sp.w
  const half = Math.max(8, sp.w * 0.22)
  const grad = g.createLinearGradient(center - half, 0, center + half, sp.size * 0.45)
  grad.addColorStop(0, 'rgba(255,255,255,0)')
  grad.addColorStop(0.5, color)
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = grad
  g.fillRect(0, 0, shine.width, shine.height)
  // 扫到水珠时里面反着闪一下：透镜里的光走向和字面上相反
  for (const d of sp.drops ?? []) {
    const off = (center - d.x) / half
    if (Math.abs(off) >= 1) continue
    // 水珠里的光带压淡，看得出它还是一颗水珠，只在聚光处亮
    g.globalCompositeOperation = 'destination-out'
    g.globalAlpha = 0.65
    g.beginPath()
    g.ellipse(d.x, d.y, d.rx, d.ry, 0, 0, Math.PI * 2)
    g.fill()
    g.globalCompositeOperation = 'source-over'
    const gx = d.x - off * d.rx * 0.5
    const gy = d.y + d.ry * 0.28
    const spark = g.createRadialGradient(gx, gy, 0, gx, gy, d.rx * 0.6)
    spark.addColorStop(0, color)
    spark.addColorStop(1, 'rgba(255,255,255,0)')
    g.globalAlpha = 1 - Math.abs(off)
    g.fillStyle = spark
    g.fillRect(gx - d.rx, gy - d.rx, d.rx * 2, d.rx * 2)
  }
  g.globalAlpha = 1
  putSprite(c, { ...sp, canvas: shine }, x, y, { ...pose, alpha: Math.min(1, alpha) * 0.85 })
}

// ── 底图、人像、闪白 ────────────────────────────────────────────────

export type DepthBg = 'none' | 'blur' | 'bw' | 'dim'
let small: HTMLCanvasElement | null = null
let tiny: HTMLCanvasElement | null = null
const sized = (cv: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement => {
  const out = cv ?? document.createElement('canvas')
  if (out.width !== w || out.height !== h) {
    out.width = w
    out.height = h
  }
  return out
}
/** 画底图；mode 只动背景（人像层后面单独叠原色的人），amount 0–1 可做渐变 */
export function depthPlate(c: Ctx, st: DepthStage, view: DepthView, mode: DepthBg, amount: number, blurK = 1): void {
  const { W, H, geo, base } = st
  c.clearRect(0, 0, W, H)
  if (!base) return
  const s = geo.src
  c.drawImage(base, s.x, s.y, s.w, s.h, view.ox, view.oy, view.w, view.h)
  if (mode === 'none' || amount <= 0.004 || !st.behind) return
  c.save()
  if (mode === 'blur' && typeof document !== 'undefined') {
    const f = clamp(0.11 / Math.max(0.25, blurK), 0.03, 0.4)
    small = sized(small, Math.max(8, Math.round(W * f * 2)), Math.max(8, Math.round(H * f * 2)))
    tiny = sized(tiny, Math.max(4, Math.round(W * f)), Math.max(4, Math.round(H * f)))
    const a = small.getContext('2d')
    const b = tiny.getContext('2d')
    if (a && b) {
      a.imageSmoothingQuality = 'high'
      b.imageSmoothingQuality = 'high'
      a.clearRect(0, 0, small.width, small.height)
      a.drawImage(c.canvas, 0, 0, W, H, 0, 0, small.width, small.height)
      b.clearRect(0, 0, tiny.width, tiny.height)
      b.drawImage(small, 0, 0, tiny.width, tiny.height)
      a.clearRect(0, 0, small.width, small.height)
      a.drawImage(tiny, 0, 0, small.width, small.height)
      c.globalAlpha = clamp01(amount)
      c.imageSmoothingQuality = 'high'
      c.drawImage(small, 0, 0, W, H)
    }
  } else if (mode === 'bw') {
    c.globalAlpha = clamp01(amount)
    c.globalCompositeOperation = 'saturation'
    c.fillStyle = '#808080'
    c.fillRect(0, 0, W, H)
  } else if (mode === 'dim') {
    c.globalAlpha = clamp01(amount) * 0.55
    c.fillStyle = '#000000'
    c.fillRect(0, 0, W, H)
  }
  c.restore()
}
export function depthPerson(c: Ctx, st: DepthStage, view: DepthView): void {
  if (!st.person) return
  const s = st.geo.src
  c.drawImage(st.person, s.x, s.y, s.w, s.h, view.ox, view.oy, view.w, view.h)
}
/** 白色过曝，u 从 0 走到 1 衰减 */
export function depthFlash(c: Ctx, W: number, H: number, u: number, strength: number, color: string): void {
  if (strength <= 0 || u < 0 || u >= 1) return
  c.save()
  c.globalCompositeOperation = 'screen'
  c.globalAlpha = clamp01(strength * (1 - u) ** 1.7)
  c.fillStyle = color
  c.fillRect(0, 0, W, H)
  c.restore()
}
/** 以 (cx, cy) 为中心放大画一遍（身后层跟推近走得慢一点，形成视差） */
export function withScale(c: Ctx, cx: number, cy: number, k: number, paint: () => void): void {
  if (Math.abs(k - 1) < 1e-4) return paint()
  c.save()
  c.translate(cx, cy)
  c.scale(k, k)
  c.translate(-cx, -cy)
  paint()
  c.restore()
}
export const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3
export const easeInOut = (t: number): number => {
  const x = clamp01(t)
  return x * x * (3 - 2 * x)
}
