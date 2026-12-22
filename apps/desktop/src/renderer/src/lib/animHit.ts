/**
 * 手绘动画的点选 / 框选 / 整笔擦命中测试（文档坐标）。
 * 笔迹按「离中线的距离 < 半笔宽 + 容差」判，平涂按奇偶规则判点在不在里面。
 */
import { animInstanceMatrix, animItemBounds, animPart, animPartVariant, type AnimBounds, type AnimDoc, type AnimItem, type AnimMatrix } from '@kb/preview-engine'

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
}

function inLoops(paths: number[][], x: number, y: number): boolean {
  let inside = false
  for (const loop of paths) {
    const n = loop.length / 2
    for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
      const xi = loop[i * 2]
      const yi = loop[i * 2 + 1]
      const xj = loop[j * 2]
      const yj = loop[j * 2 + 1]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) inside = !inside
    }
  }
  return inside
}

function invert(m: AnimMatrix): AnimMatrix | null {
  const det = m[0] * m[3] - m[1] * m[2]
  if (Math.abs(det) < 1e-12) return null
  const a = m[3] / det
  const b = -m[1] / det
  const c = -m[2] / det
  const d = m[0] / det
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])]
}

/** 这一项有没有被 (x, y) 半径 r 的圆碰到；部件实例按它真画出来的笔迹 / 平涂判（换到部件本地坐标），不按包围盒 */
export function animItemHit(doc: AnimDoc, item: AnimItem, x: number, y: number, r: number, depth = 0): boolean {
  if (item.t === 's' || item.t === 'e') {
    const pts = item.pts
    const reach = item.w / 2 + r
    if (pts.length === 3) return Math.hypot(pts[0] - x, pts[1] - y) <= reach
    for (let i = 0; i + 5 < pts.length; i += 3) {
      if (segDist(x, y, pts[i], pts[i + 1], pts[i + 3], pts[i + 4]) <= reach) return true
    }
    return false
  }
  if (item.t === 'f') return inLoops(item.paths, x, y)
  const part = animPart(doc, item.part)
  const inv = invert(animInstanceMatrix(item))
  if (!part || !inv || depth > 3) return false
  const lx = inv[0] * x + inv[2] * y + inv[4]
  const ly = inv[1] * x + inv[3] * y + inv[5]
  const k = Math.sqrt(Math.abs(inv[0] * inv[3] - inv[1] * inv[2]))
  return animPartVariant(part, item.v).items.some((it) => it.t !== 'e' && animItemHit(doc, it, lx, ly, r * k, depth + 1))
}

/** 点到的那些项（从上往下：越后画的越靠前） */
export function animHitIds(doc: AnimDoc, items: AnimItem[], x: number, y: number, r: number): string[] {
  const out: string[] = []
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i]
    if (item.t === 'e') continue
    if (animItemHit(doc, item, x, y, r)) out.push(item.id)
  }
  return out
}

/** 线段 AB 和矩形相交（Liang–Barsky） */
function segInBox(ax: number, ay: number, bx: number, by: number, x0: number, y0: number, x1: number, y1: number): boolean {
  let t0 = 0
  let t1 = 1
  const p = [ax - bx, bx - ax, ay - by, by - ay]
  const q = [ax - x0, x1 - ax, ay - y0, y1 - ay]
  for (let i = 0; i < 4; i += 1) {
    if (p[i] === 0) {
      if (q[i] < 0) return false
      continue
    }
    const r = q[i] / p[i]
    if (p[i] < 0) {
      if (r > t1) return false
      if (r > t0) t0 = r
    } else {
      if (r < t0) return false
      if (r < t1) t1 = r
    }
  }
  return true
}

/**
 * 框选：真正碰到框的项 —— 笔迹看中线有没有穿过框，平涂看轮廓有没有进框（或框整个落在平涂里），
 * 部件实例要框住大半。不按包围盒判笔迹：框住一只手不该把旁边身体的长轮廓线也带上
 */
export function animBoxIds(doc: AnimDoc, items: AnimItem[], box: AnimBounds): string[] {
  const [x0, y0, x1, y1] = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])]
  return items
    .filter((item) => {
      if (item.t === 'e') return false
      const b = animItemBounds(doc, item)
      if (!b || b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) return false
      if (item.t === 's') {
        const p = item.pts
        if (p.length < 6) return true
        for (let i = 0; i + 5 < p.length; i += 3) if (segInBox(p[i], p[i + 1], p[i + 3], p[i + 4], x0, y0, x1, y1)) return true
        return false
      }
      if (item.t === 'f') {
        if (inLoops(item.paths, (x0 + x1) / 2, (y0 + y1) / 2)) return true
        for (const loop of item.paths) {
          const n = loop.length / 2
          for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
            if (segInBox(loop[j * 2], loop[j * 2 + 1], loop[i * 2], loop[i * 2 + 1], x0, y0, x1, y1)) return true
          }
        }
        return false
      }
      // 部件实例：框住它大半（≥ 60% 包围盒）才算 —— 框嘴的时候不该把整个头也带上
      const area = Math.max(1e-6, (b[2] - b[0]) * (b[3] - b[1]))
      const inter = Math.max(0, Math.min(b[2], x1) - Math.max(b[0], x0)) * Math.max(0, Math.min(b[3], y1) - Math.max(b[1], y0))
      return inter / area >= 0.6
    })
    .map((item) => item.id)
}
