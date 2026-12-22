/**
 * 贴图网格：仿射三角形渲染（Canvas 2D 唯一能做任意形变贴图的办法）、规则网格、四角透视（单应矩阵）。
 *
 * 每个三角形 = 源三角形到目标三角形的仿射变换 + 裁剪到（外扩 0.6px 的）目标三角形再 drawImage 源的包围盒。
 * 外扩是为了消除相邻三角形之间的抗锯齿缝；因此整张网格应先画进离屏面（α=1）再整体合成，
 * 不然重叠的那半像素会被半透明叠两次（space.ts 的 draw3D / drawWarped 就是这么做的）。
 *
 * 来源：99b §23（Pixi PlaneGeometry / 透视四边形、three 三角形细分建议，报告 08、23）。
 */

import type { Box, Pt } from './types'

/** 三角形每条边沿外法线平移 d：新顶点 = p + d·(n1+n2)/(1+n1·n2)，尖角处限制在 4d 以内 */
function inflateTriangle(a: Pt, b: Pt, c: Pt, d: number): [Pt, Pt, Pt] {
  const pts = [a, b, c]
  const normals: Pt[] = []
  for (let i = 0; i < 3; i += 1) {
    const p = pts[i]
    const q = pts[(i + 1) % 3]
    const r = pts[(i + 2) % 3]
    const ex = q.x - p.x
    const ey = q.y - p.y
    const l = Math.hypot(ex, ey) || 1
    let nx = ey / l
    let ny = -ex / l
    // 法线要背离第三个顶点
    if (nx * (r.x - p.x) + ny * (r.y - p.y) > 0) {
      nx = -nx
      ny = -ny
    }
    normals.push({ x: nx, y: ny })
  }
  const out = pts.map((p, i) => {
    // 顶点 i 连着边 i（i→i+1）和边 i−1（i−1→i）
    const n1 = normals[i]
    const n2 = normals[(i + 2) % 3]
    const k = 1 + n1.x * n2.x + n1.y * n2.y
    let ox = (n1.x + n2.x) / Math.max(1e-3, k)
    let oy = (n1.y + n2.y) / Math.max(1e-3, k)
    const len = Math.hypot(ox, oy)
    if (len > 4) {
      ox = (ox / len) * 4
      oy = (oy / len) * 4
    }
    return { x: p.x + ox * d, y: p.y + oy * d }
  })
  return [out[0], out[1], out[2]]
}

/** 把 img 上的三角形 s0s1s2 画到 d0d1d2（像素坐标，ctx 当前变换下） */
export function drawTriangle(ctx: CanvasRenderingContext2D, img: CanvasImageSource, s0: Pt, s1: Pt, s2: Pt, d0: Pt, d1: Pt, d2: Pt, inflate = 0.75): void {
  const s1x = s1.x - s0.x
  const s1y = s1.y - s0.y
  const s2x = s2.x - s0.x
  const s2y = s2.y - s0.y
  const den = s1x * s2y - s2x * s1y
  if (Math.abs(den) < 1e-9) return
  const d1x = d1.x - d0.x
  const d1y = d1.y - d0.y
  const d2x = d2.x - d0.x
  const d2y = d2.y - d0.y
  const a = (d1x * s2y - d2x * s1y) / den
  const b = (d1y * s2y - d2y * s1y) / den
  const c = (d2x * s1x - d1x * s2x) / den
  const d = (d2y * s1x - d1y * s2x) / den
  const e = d0.x - a * s0.x - c * s0.y
  const f = d0.y - b * s0.x - d * s0.y
  // 裁剪三角形的每条边向外平移 inflate 像素（真正的多边形外扩，而不是把顶点推离质心：
  // 条带模式的三角形又细又长，推顶点几乎不会让长边变宽，接缝仍会漏出细线）
  const q = inflateTriangle(d0, d1, d2, inflate)
  const q0 = q[0]
  const q1 = q[1]
  const q2 = q[2]
  const minX = Math.floor(Math.min(s0.x, s1.x, s2.x)) - 2
  const minY = Math.floor(Math.min(s0.y, s1.y, s2.y)) - 2
  const maxX = Math.ceil(Math.max(s0.x, s1.x, s2.x)) + 2
  const maxY = Math.ceil(Math.max(s0.y, s1.y, s2.y)) + 2
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(q0.x, q0.y)
  ctx.lineTo(q1.x, q1.y)
  ctx.lineTo(q2.x, q2.y)
  ctx.closePath()
  ctx.clip()
  ctx.transform(a, b, c, d, e, f)
  ctx.drawImage(img, minX, minY, maxX - minX, maxY - minY, minX, minY, maxX - minX, maxY - minY)
  ctx.restore()
}

/**
 * 规则网格：把 img 的 src 矩形切成 cols×rows 格，每个格点 (u,v)∈[0,1]² 经 map 映射到目标位置
 * （返回 null = 该点在镜头后面，涉及它的三角形跳过）。shade(u,v) 可给每格一个明暗（0 不变，>0 压暗）。
 */
export function drawMesh(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  src: Box,
  cols: number,
  rows: number,
  map: (u: number, v: number) => Pt | null,
  o: { inflate?: number; shade?: (u: number, v: number) => number } = {}
): void {
  const nx = Math.max(1, Math.round(cols))
  const ny = Math.max(1, Math.round(rows))
  const S: Pt[] = []
  const D: Array<Pt | null> = []
  for (let j = 0; j <= ny; j += 1) {
    for (let i = 0; i <= nx; i += 1) {
      const u = i / nx
      const v = j / ny
      S.push({ x: src.x + u * src.w, y: src.y + v * src.h })
      D.push(map(u, v))
    }
  }
  const at = (i: number, j: number): number => j * (nx + 1) + i
  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const a = at(i, j)
      const b = a + 1
      const c = at(i, j + 1)
      const d = c + 1
      const da = D[a]
      const db = D[b]
      const dc = D[c]
      const dd = D[d]
      if (da && db && dc) drawTriangle(ctx, img, S[a], S[b], S[c], da, db, dc, o.inflate)
      if (db && dd && dc) drawTriangle(ctx, img, S[b], S[d], S[c], db, dd, dc, o.inflate)
      const k = o.shade ? o.shade((i + 0.5) / nx, (j + 0.5) / ny) : 0
      if (k > 0.004 && da && db && dc && dd) {
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(da.x, da.y)
        ctx.lineTo(db.x, db.y)
        ctx.lineTo(dd.x, dd.y)
        ctx.lineTo(dc.x, dc.y)
        ctx.closePath()
        ctx.globalCompositeOperation = 'source-atop'
        ctx.fillStyle = `rgba(0,0,0,${Math.min(0.9, k).toFixed(3)})`
        ctx.fill()
        ctx.restore()
      }
    }
  }
}

type Quad = readonly [Pt, Pt, Pt, Pt]
type M3 = [number, number, number, number, number, number, number, number, number]

function adj(m: M3): M3 {
  return [
    m[4] * m[8] - m[5] * m[7],
    m[2] * m[7] - m[1] * m[8],
    m[1] * m[5] - m[2] * m[4],
    m[5] * m[6] - m[3] * m[8],
    m[0] * m[8] - m[2] * m[6],
    m[2] * m[3] - m[0] * m[5],
    m[3] * m[7] - m[4] * m[6],
    m[1] * m[6] - m[0] * m[7],
    m[0] * m[4] - m[1] * m[3]
  ]
}

function mul(a: M3, b: M3): M3 {
  const o = new Array(9).fill(0) as M3
  for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) for (let k = 0; k < 3; k += 1) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c]
  return o
}

/** 单位基：把 (1,0,0)(0,1,0)(0,0,1)(1,1,1) 映到四个点 */
function basis(q: Quad): M3 {
  const m: M3 = [q[0].x, q[1].x, q[2].x, q[0].y, q[1].y, q[2].y, 1, 1, 1]
  const a = adj(m)
  const l0 = a[0] * q[3].x + a[1] * q[3].y + a[2]
  const l1 = a[3] * q[3].x + a[4] * q[3].y + a[5]
  const l2 = a[6] * q[3].x + a[7] * q[3].y + a[8]
  return [m[0] * l0, m[1] * l1, m[2] * l2, m[3] * l0, m[4] * l1, m[5] * l2, m[6] * l0, m[7] * l1, m[8] * l2]
}

/** 单应矩阵 H：src 四边形 → dst 四边形（点序 TL TR BR BL） */
export function homography(src: Quad, dst: Quad): M3 {
  // basis 用的点序是 p1 p2 p3 + p4，这里按 TL TR BL + BR 排，避免三点共线
  const s: Quad = [src[0], src[1], src[3], src[2]]
  const d: Quad = [dst[0], dst[1], dst[3], dst[2]]
  return mul(basis(d), adj(basis(s)))
}

export function applyHomography(H: M3, x: number, y: number): Pt {
  const w = H[6] * x + H[7] * y + H[8]
  const iw = Math.abs(w) < 1e-12 ? 1e12 : 1 / w
  return { x: (H[0] * x + H[1] * y + H[2]) * iw, y: (H[3] * x + H[4] * y + H[5]) * iw }
}

/** 四角透视映射：单位方块 (u,v) → 四边形 corners（TL TR BR BL） */
export function cornerPinMap(corners: Quad): (u: number, v: number) => Pt {
  const unit: Quad = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 }
  ]
  const H = homography(unit, corners)
  return (u, v) => applyHomography(H, u, v)
}

/** 四边形是否凸且不自交（四角透视的前提） */
export function quadIsConvex(q: Quad): boolean {
  let sign = 0
  for (let i = 0; i < 4; i += 1) {
    const a = q[i]
    const b = q[(i + 1) % 4]
    const c = q[(i + 2) % 4]
    const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(cr) < 1e-9) continue
    if (sign === 0) sign = Math.sign(cr)
    else if (Math.sign(cr) !== sign) return false
  }
  return sign !== 0
}
